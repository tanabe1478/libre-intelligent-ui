import { readFile } from 'node:fs/promises';
import { createRuntime } from 'libre-intelligent-ui/runtime';
import { createCompiler } from 'libre-intelligent-ui/compiler';
import { applyUpdate } from 'libre-intelligent-ui/protocol';
import { examples } from '../playground/examples.js';
const wasm = await WebAssembly.compile(await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm'))));
const bytes = o => Buffer.byteLength(JSON.stringify(o));
const report = [];
const document = '## Price\n~~~ui-script\nconst [n,set]=useState(5);\n~~~\n<slider key="qty" value={n} onChange={set}>Qty</slider>\n<metric>{n*5}</metric>\n' + 'Additional information about the simulation.\n'.repeat(90);
for(const [name,source] of Object.entries({...examples,document})) {
  const samples = [];
  for(let i=0;i<12;i++) {
    const c = createCompiler(name==='document'?'document':'app');
    const vm = await createRuntime(wasm);
    let frame, full=0, patch=0, first=0, rejected=0;
    const start = performance.now();
    for(let pos=0;pos<source.length;pos+=32) {
      const end = Math.min(source.length,pos+32);
      const program = c.push(source.slice(pos,end),end===source.length);
      if(!program)continue;
      let change;
      try { change=vm.install(program); } catch(e) { if(!program.streaming)throw e; rejected++;continue; }
      if(!change)continue;
      frame=applyUpdate(frame,change.delta);
      if(!first && JSON.stringify(frame.view).includes('"id":')) first=end;
      full+=bytes(frame.view);patch+=bytes(change.delta);
    }
    const elapsed=performance.now()-start;
    vm.close();
    if(i>=2)samples.push({elapsed,first,full,patch,rejected});
  }
  samples.sort((a,b)=>a.elapsed-b.elapsed);
  const {elapsed,first,full,patch,rejected}=samples[4];
  report.push({name,chars:source.length,firstControlAt:first,medianMs:+elapsed.toFixed(2),maxMs:+samples.at(-1).elapsed.toFixed(2),fullBytes:full,deltaBytes:patch,rejected});
}
console.log('32-character chunks, 10 warm runs (compiler + VM + patch application; no transport, DOM or model)');
console.table(report);
