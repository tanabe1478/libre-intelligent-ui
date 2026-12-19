import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';
import { createCompiler } from 'libre-intelligent-ui/compiler';
import { createRuntime } from 'libre-intelligent-ui/runtime';
import { applyUpdate } from 'libre-intelligent-ui/protocol';

const sdk=process.env.ANDROID_HOME, jdk=process.env.JAVA_HOME;
const serial=process.env.ANDROID_SERIAL;
if(!sdk || !jdk || !/^emulator-\d+$/.test(serial))throw Error('Set ANDROID_HOME, JAVA_HOME and ANDROID_SERIAL to a disposable emulator');
const tools=join(sdk,'build-tools','36.0.0');
const android=join(sdk,'platforms','android-36','android.jar');
const dir=resolve('.local/apk');
mkdirSync(join(dir,'classes'),{recursive:true});
const src=resolve('android');
const exec=(bin,...args)=>execFileSync(bin,args,{cwd:dir,encoding:'utf8',timeout:30000});
const java=(bin,...args)=>exec(join(jdk,'bin',bin),...args);
const adb=(...args)=>exec(join(sdk,'platform-tools','adb'),'-s',serial,...args).trim();
assert.equal(adb('shell','getprop','sys.boot_completed'),'1');
java('javac','-Xlint:-options','--release','8','-encoding','UTF-8','-classpath',android,'-d','classes',join(src,'src/org/libreui/LibreView.java'),join(src,'test/Main.java'));
const classes=readdirSync(join(dir,'classes'),{recursive:true}).filter(p=>p.endsWith('.class')).map(p=>join('classes',p));
java('java','-cp',join(tools,'lib/d8.jar'),'com.android.tools.r8.D8','--min-api','26','--lib',android,'--output','.',...classes);
exec(join(tools,'aapt2'),'link','-I',android,'--manifest',join(src,'test/AndroidManifest.xml'),'-o','base.apk');
java('jar','uf','base.apk','classes.dex');
exec(join(tools,'zipalign'),'-f','4','base.apk','test.apk');
if(!existsSync(join(dir,'test.p12')))java('keytool','-genkeypair','-keystore','test.p12','-storepass','android','-alias','test','-keyalg','RSA','-dname','CN=Emulator Test','-validity','10');
java('java','-jar',join(tools,'lib/apksigner.jar'),'sign','--ks','test.p12','--ks-pass','pass:android','test.apk');
const server=createServer();
server.listen(0,'127.0.0.1'); await once(server,'listening');
const runtime=await createRuntime(await WebAssembly.compile(readFileSync(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm')))));
let socket;
const timeout=setTimeout(()=>{server.close();socket?.destroy();throw Error('Emulator timed out');},60000);
try {
  adb('install','-r','test.apk');
  adb('reverse','tcp:23891',`tcp:${server.address().port}`);
  const connected=once(server,'connection');
  adb('shell','am','start','-W','-n','org.libreui.smoke/.Main');
  [socket]=await connected;
  const lines=createInterface({input:socket})[Symbol.asyncIterator]();
  const next=async()=> (await lines.next()).value;
  let frame;
  async function render(commit) {
    frame=applyUpdate(frame,commit.delta);
    socket.write(JSON.stringify(frame)+'\n');
    assert.equal(await next(),'ready');
  }
  function dump() {
    adb('shell','uiautomator','dump','/data/local/tmp/libre.xml');
    return adb('exec-out','cat','/data/local/tmp/libre.xml');
  }
  async function tap(label,target) {
    const xml=dump();
    const button=xml.split('<node ').find(n=>n.includes(`text="${label}"`) || n.includes(`content-desc="${label}"`));
    assert(button,`Missing ${label}`);
    const [,x,y,r,b]=button.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number);
    adb('shell','input','tap',String((x+r)>>1),String((y+b)>>1));
    const input=JSON.parse(await next());
    assert.equal(input.target,target);assert.equal(input.revision,frame.revision);
    await render(runtime.send(input));
  }
  const compiler=createCompiler('document');
  await render(runtime.install(compiler.push('## Native pass\n~~~ui-script\nconst [n,set]=useState(1);const [extra,toggle]=useState(false);\n~~~\n<button key="add" onClick={()=>set(n+1)}>Add traveler</button>\n')));
  await tap('Add traveler','root/$add');
  await render(runtime.install(compiler.push('<checkbox key="meal" checked={extra} onChange={toggle}>Breakfast</checkbox>\n<metric>{n*(extra?45:35)} USD</metric>\n<slider min={1} max={8} value={n} onChange={set}>People</slider>\n<card><bars labels={["Tickets","Breakfast"]} values={[n*35,extra?n*10:0]}>Breakdown · USD</bars></card>',true)));
  const xml=dump();
  assert.match(xml,/70 USD/);assert.match(xml,/android.widget.SeekBar/);assert.doesNotMatch(xml,/WebView/);
  await tap('Breakfast','root/$meal');
  assert.match(dump(),/90 USD/);
  await tap('People','root/#4');
  assert.match(dump(),/225 USD/);
  if(process.env.SCREENSHOT)writeFileSync(process.env.SCREENSHOT,execFileSync(join(sdk,'platform-tools','adb'),['-s',serial,'exec-out','screencap','-p'],{maxBuffer:16000000}));
  console.log('Android native round trip OK: streamed button → 70 USD → checkbox → 90 USD → SeekBar → 225 USD');
} finally {
  clearTimeout(timeout);socket?.destroy();server.close();runtime.close();
  adb('reverse','--remove','tcp:23891');adb('shell','rm','-f','/data/local/tmp/libre.xml');adb('uninstall','org.libreui.smoke');
}
