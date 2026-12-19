import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compile } from '../dist/compiler.js';
import { createRuntime } from '../dist/runtime.js';
import { applyUpdate, reconcile, resolveInput } from '../dist/protocol.js';
import { connect } from '../dist/session.js';
const wasm = await WebAssembly.compile(await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm'))));
const program = (source, streaming=false) => ({ version:1, code:compile(source,streaming), streaming });

for(const keyed of [true,false]) test(`rapid A/B deletion cannot remove C (keyed=${keyed})`,async()=>{
  const live = await createRuntime(wasm);
  const source = `function App(){const [names,set]=useState(['A','B','C']);return <box>{names.map(x=><button ${keyed?'key={x}':''} onClick={()=>set(names.filter(n=>n!==x))}>Remove {x}</button>)}</box>}`;
  const tasks = [];
  const port = { postMessage(message){tasks.push(message)}, terminate(){} };
  let frame;
  const session=connect(port, result=>{frame=result},()=>assert.fail('unexpected abort'));
  function flush(){while(tasks.length){const msg=tasks.shift();const data=msg.event?live.send(msg.event):live.install(program(msg.source));port.onmessage({data:data??{}})}}
  session.update({source,streaming:false});flush();
  const click = target=>session.send({revision:1,target:`root/${target}`});
  click(keyed?'$A':'#0'); click(keyed?'$B':'#1'); flush();
  assert.deepEqual(frame.view.children.map(x=>x.label),keyed?['Remove C']:['Remove B','Remove C']);
  assert.equal(live.send({revision:1,target:keyed?'root/$C':'root/#0'}),undefined);
  session.close(); live.close();
});

test('stream update commits state atomically and only changes the affected leaves',async()=>{
  const live=await createRuntime(wasm);
  const prefix=`function App(){const [n,set]=useState(2);return <box><title>Price</title><slider key="a/b" value={n} onChange={set}>Qty</slider>`;
  const first=live.install(program(prefix,true));
  let frame=applyUpdate(undefined,first.delta);
  const change=live.send({revision:1,target:'root/$a~1b',value:7});
  assert.equal(change.delta.patches.length,1);
  assert.equal(change.delta.patches[0].target,'root/$a~1b');
  frame=applyUpdate(frame,change.delta);
  assert.throws(()=>live.install(program(prefix+'<unknown>oops</unknown></box>}')));
  const end=live.install(program(prefix+'<metric>{n*5}</metric></box>}'));
  assert.deepEqual(end.delta.patches.map(x=>x.op),['order','set']);
  frame=applyUpdate(frame,end.delta);
  assert.equal(frame.view.children[2].label,'35');
  assert.equal(resolveInput(frame,{revision:3,target:'root/$a~1b',value:'7'}),undefined);
  assert.throws(()=>applyUpdate(frame,end.delta));
  assert.throws(()=>applyUpdate(frame,{version:1,base:3,revision:4,patches:[{op:'set',target:'unknown',view:frame.view}]}));
  live.close();
});

test('keyed reorder reuses nodes and rejects ambiguous siblings',()=>{
  const children=['X','Y'].map(key=>({kind:'text',label:key,key}));
  const before={view:{kind:'box',children},revision:1};
  const after={kind:'box',children:[...children].reverse()};
  const delta=reconcile(before,after);
  assert.deepEqual(delta.patches,[{op:'order',target:'root',children:['root/$Y','root/$X']}]);
  assert.deepEqual(applyUpdate(before,delta).view,after);
  assert.throws(()=>applyUpdate(undefined,reconcile(undefined,{kind:'box',children:[children[0],children[0]]})));
});
