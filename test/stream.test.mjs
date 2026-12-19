import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFence, documentInstructions, describeGrants } from 'libre-intelligent-ui';
import { createCompiler } from 'libre-intelligent-ui/compiler';
import { createRuntime } from 'libre-intelligent-ui/runtime';
import { applyUpdate } from 'libre-intelligent-ui/protocol';
import { resourceCache } from '../dist/capabilities.js';
const wasm = await WebAssembly.compile(await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm'))));

for (const [name, before, after] of [
  ['variable', 'function App(){const ui=(', ');return ui}'],
  ['early branch', 'function App(){if(false)return <text>Empty</text>;return ', '}'],
  ['helper', 'function label(n){return <text>{n}</text>} function App(){return ', '}'],
]) test(`interactive incomplete App with ${name}`, async () => {
  const runtime=await createRuntime(wasm);
  const c=createCompiler();
  const fragment = c.push(before + '<box><button onClick={()=>{}}>Add</button><text>{');
  const frame=applyUpdate(undefined,runtime.install(fragment).delta);
  assert.equal(frame.view.children[0].label,'Add');
  assert(runtime.send({revision:1,target:'root/#0'}));
  assert(runtime.install(c.push('1+2}</text></box>'+after,true)));
  runtime.close();
});

test('mixed Markdown streams closed blocks, local script state and later computations',async()=>{
  const {source,format}=readFence(documentInstructions().split('Example:\n')[1]);
  assert.equal(format,'document');
  const compiler=createCompiler(format);
  const runtime=await createRuntime(wasm);
  let frame,clicked=false,offset=0;
  const apply = result => { if(result)frame=applyUpdate(frame,result.delta); };
  for (const part of source.split(/(?<=\n)/)) {
    const program=compiler.push(part);
    assert(compiler.consumed>=offset);
    offset=compiler.consumed;
    if(!program) continue;
    apply(runtime.install(program));
    if(!clicked && frame.view.children.at(-1)?.kind==='slider') {
      apply(runtime.send({target:'root/#1',value:8,revision:frame.revision}));
      clicked=true;
    }
  }
  apply(runtime.install(compiler.push('',true)));
  assert(clicked);
  assert.deepEqual(frame.view.children.map(v=>v.kind),['title','slider','metric','divider','text']);
  assert.equal(frame.view.children[2].label,'40 USD');
  assert.equal(compiler.consumed,source.length);
  runtime.close();
});

test('only explicit script fences execute; all chunkings lower to the same document',()=>{
  const doc='## Hi\n~~~ui-script\nconst x=1;\n~~~\n<box><text>{x}</text></box>\n- `${x}`\n~~~js\nthrow Error()\n~~~\n';
  const expected=createCompiler('document').push(doc,true).code;
  for(let size=1;size<=doc.length;size++) {
    const c=createCompiler('document');
    for(let i=0;i<doc.length;i+=size)c.push(doc.slice(i,i+size));
    assert.equal(c.push('',true).code,expected);
  }
  assert.throws(()=>createCompiler('document').push('~~~ui-script\nconst x=',true));
});

test('resource grants deduplicate per session, cancel and never take a model payload', async()=>{
  const cache=resourceCache();
  let calls=0,signal;
  const read=async s=>{ calls++;signal=s;return 'local'; };
  assert.equal(await cache.load(read),'local');
  assert.equal(await cache.load(read),'local');
  assert.equal(calls,1);
  cache.dispose();
  assert(signal.aborted);
  await assert.rejects(cache.load(async()=> 'other'));
  assert.equal(describeGrants({}),'');
  assert.throws(()=>describeGrants({actions:new Map([['bad name',{}]])}));
});
