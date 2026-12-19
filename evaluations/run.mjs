import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
import { examples } from '../playground/examples.js';
import { readFence, documentInstructions } from 'libre-intelligent-ui';
import { createCompiler } from 'libre-intelligent-ui/compiler';
import { applyUpdate, indexTree } from 'libre-intelligent-ui/protocol';
import { createRuntime } from 'libre-intelligent-ui/runtime';

const defaults = [
  {name:'plain answer',answer:'The result is 42.',mode:'text',expected:'42'},
  {name:'comparison',answer:'Annual plans cost ten monthly payments.\n```libre-ui\n'+examples['Compare plans']+'\n```', mode:'ui',control:'select',value:'Annual',expected:'120'},
  {name:'simulation',answer:'Three travelers pay $324.\n```libre-ui\n'+examples['Trip budget']+'\n```',mode:'ui',control:'slider',value:4,expected:'$ 372'},
  {name:'task',answer:'Complete the three steps.\n```libre-ui\n'+examples['Launch checklist']+'\n```',mode:'ui',control:'checkbox',value:true,expected:'1 of 3 ready'},
  {name:'mixed',answer:'Each ticket costs $5.\n'+documentInstructions().split('Example:\n')[1],mode:'ui',control:'slider',value:7,expected:'35 USD'},
];

async function evaluate({name,answer,mode,control,value,expected}) {
  const pos=answer.search(/^```libre-(ui|md)\s*$/m);
  if(mode==='text') return {name,pass:pos<0 && answer.includes(expected)};
  const block=pos>=0 && readFence(answer.slice(pos));
  if(!block || !answer.slice(0,pos).trim()) return {name,pass:false,reason:'missing summary or complete UI'};
  const compiler=createCompiler(block.format);
  const vm=await createRuntime(await WebAssembly.compile(await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm')))));
  let frame, at=0;
  try {
    for(let i=0;i<block.source.length;i+=24) {
      const end=Math.min(i+24,block.source.length);
      const program=compiler.push(block.source.slice(i,end),end===block.source.length);
      if(!program)continue;
      let next;
      try { next=vm.install(program); } catch(e){ if(program.streaming)continue;throw e; }
      if(!next)continue;
      frame=applyUpdate(frame,next.delta);
      if(at)continue;
      const entry=[...indexTree(frame.view)].find(([,node])=>node.kind===control);
      if(!entry)continue;
      const changed=vm.send({revision:frame.revision,target:entry[0],value});
      if(!changed)throw Error('Invalid event');
      frame=applyUpdate(frame,changed.delta);
      at=end;
    }
    const early=at>0 && at<block.source.length;
    const correct=frame && [...indexTree(frame.view).values()].some(n=>'label' in n && (n.label===expected || n.rows?.flat().includes(expected)));
    return {name,pass:Boolean(early && correct),firstControl:at,total:block.source.length,correct};
  } finally { vm.close(); }
}
if(isMainThread) {
  const cases=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):defaults;
  if(!Array.isArray(cases)||!cases.length)throw Error('Expected a nonempty case list');
  const results=[];
  for(const sample of cases)results.push(await new Promise(resolve=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:sample});
    function end(result){ clearTimeout(timer); worker.terminate(); resolve(result); }
    const timer=setTimeout(()=>end({name:sample.name,pass:false,reason:'timeout'}),5000);
    worker.once('message',end);
    worker.once('error',()=>end({name:sample.name,pass:false,reason:'invalid response'}));
  }));
  console.table(results);
  if(results.some(x=>!x.pass))process.exitCode=1;
} else parentPort.postMessage(await evaluate(workerData));
