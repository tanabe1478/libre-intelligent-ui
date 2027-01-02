import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { documentInstructions, instructions, parseView, readFence } from 'libre-intelligent-ui';
import { compile } from 'libre-intelligent-ui/compiler';
import { instantiate } from '../dist/engine.js';
import { examples } from '../playground/examples.js';

test('Markdown opt-in, CRLF, partial closers and closed fence before answer completion', () => {
  const body = '```libre-ui\r\nabc';
  assert.equal(readFence(body),undefined);
  assert.equal(readFence('```js\nabc\n```',true),undefined);
  assert.deepEqual(readFence(body+'\r\n``',true),{source:'abc',streaming:true});
  assert.deepEqual(readFence(body+'\r\n```',true),{source:'abc',streaming:false});
});

const wasm = await WebAssembly.compile(await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm'))));
const start = (source, streaming = false, state) => instantiate(wasm, compile(source, streaming), state);

test('every token boundary can be submitted; unfinished callback never runs', () => {
  const source = `function App(){const [n,set]=useState(1);return (<box><title>Hello</title><button onClick={()=>set(n < 3 ? n+1 : 0)}>More</button><text>{[1,2].map(x=>x+n).join('>')}</text></box>)}`;
  for (let i=0;i<=source.length;i++) {
    const code = compile(source.slice(0,i),true);
    if (i < source.indexOf('<title>')) assert.equal(code,undefined);
    if (i >= source.indexOf('<button') && i < source.indexOf('More')) {
      assert.match(code,/Hello/);
      assert.doesNotMatch(code,/onClick/);
    }
  }
  assert.throws(()=>compile(source.slice(0,-1)));
  assert.throws(()=>compile('a'.repeat(16001),true));
});

test('a selection survives new siblings and final compilation; separate instances are isolated', async () => {
  const first = `function App(){const [n,set]=useState(1);return <box><slider max={5} value={n} onChange={set}>Count</slider>`;
  const full = first + '<metric>{n*100}</metric></box>}';
  const live = await start(first,true);
  const state = live.send({id:0,value:4}).state;
  live.close();
  for (const [saved,value] of [[state,4],[undefined,1]]) {
    const end = await start(full,false,saved);
    const tree = parseView(end.initial.json);
    assert.equal(tree.children[0].value,value);
    assert.equal(tree.children[1].label,String(value*100));
    end.close();
  }
});

test('no ambient host capabilities and no untrusted DOM properties',async()=>{
  const vm = await start(`function App(){return <text style={{}}>{[typeof window,typeof document,typeof fetch,typeof WebSocket,typeof process,typeof require,typeof postMessage,typeof globalThis.localStorage].join(',')}</text>}`);
  assert.deepEqual(parseView(vm.initial.json),{kind:'text',label:Array(8).fill('undefined').join(',')});
  vm.close();
  assert.deepEqual(parseView('{"kind":"text","label":"<i>","onClick":1,"style":{}}'),{kind:'text',label:'<i>'});
});

test('both generation formats teach nonempty labels and runnable passive displays',()=>{
  for (const prompt of [instructions(),documentInstructions()]) {
    for (const tag of ['progress','bars','sankey','table']) assert.match(prompt,new RegExp(`<${tag} [^>]+>[^<]+</${tag}>`));
  }
});

test('only passive displays get default captions; controls and invalid data still fail closed',async()=>{
  const vm = await start(`function App(){return <box><progress value={2}/><bars labels={['A']} values={[1]}/>
    <table columns={['A']} rows={[[1]]}> </table><progress value={1}>Custom</progress></box>}`);
  try { assert.deepEqual(parseView(vm.initial.json).children.map(x=>x.label),['Progress','Comparison','Data','Custom']); }
  finally { vm.close(); }
  for (const invalid of ['<button onClick={()=>{}}/>','<slider value={2} onChange={()=>{}}/>',
    '<progress value={-1}/>', '<bars labels={["A"]} values={[]}/>', '<table columns={["A"]} rows={[[1,2]]}/>']) {
    await assert.rejects(start(`function App(){return ${invalid}}`),/Invalid UI/);
  }
  assert.throws(()=>parseView('{"kind":"progress","label":"","value":1,"max":2}'),/Invalid UI/);
});

test('invalid data and resource overruns fail closed', async()=>{
  for(const raw of [{kind:'iframe',label:'x'}, {kind:'row',children:Array(160).fill({kind:'text',label:'x'})},
    {kind:'bars',label:'x',labels:['a'],values:[-1]}, {kind:'table',label:'x',columns:['x'],rows:[[1,2]]},
    {kind:'slider',label:'x',id:0,min:1,max:2,value:0,step:1}]) assert.throws(()=>parseView(JSON.stringify(raw)));
  await assert.rejects(start('function App(){while(true){}}'),/interrupt/i);
  await assert.rejects(start(`function App(){return <text>{'x'.repeat(16000000)}</text>}`));
});

for (const [name,source] of Object.entries({...examples, instructions:instructions().split('```libre-ui\n')[1].split('```')[0]})) {
  test(`runnable example: ${name}`,async()=>{
    const vm = await start(source);
    assert.ok(parseView(vm.initial.json).children.length);
    vm.close();
  });
}

test('sankey: weighted paths survive guest serialization; malformed or excessive data fails closed', async () => {
  const rows = [['Salary','Total','Living','Rent',70],['Bonus','Total','Savings','Bank',30]];
  const vm = await start(`function App(){return <sankey rows={${JSON.stringify(rows)}}>Budget</sankey>}`);
  try {
    assert.deepEqual(parseView(vm.initial.json), {kind:'sankey',label:'Budget',rows});
  } finally { vm.close(); }
  for (const bad of [[],[['A',1]],[['A','B',-1]],[['A','B','1']],[['A',' ',1]],
    [['A','B',1],['A','B','C',2]], [['A','B',1e308],['A','C',1e308]],Array(51).fill(['A','B',1])]) {
    assert.throws(()=>parseView(JSON.stringify({kind:'sankey',label:'Chart',rows:bad})),/Invalid UI/);
  }
});
