import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LibreUI } from '../dist/react.js';
import '../dist/style.css';
import './studio.css';
import { examples } from './examples.js';

const documentSample = `## Weekend pass
~~~ui-script
const [extra, set]=useState(false);
~~~
<toggle checked={extra} onChange={set}>Include breakfast</toggle>
<metric>{extra ? 45 : 35} USD</metric>
---
- Breakfast is $10 per person.
<resource name="venue"/>
<action name="save"/>`;
const grants = {
  resources:new Map([['venue', async signal => {
    await new Promise(resolve => setTimeout(resolve,350));
    signal.throwIfAborted();
    return 'Pickup: Visitor center';
  }]]),
  actions:new Map([['save',{label:'Bookmark demo', run:()=>{
    document.title='★ Libre Intelligent UI · Studio';
  }}]]),
};
function Studio() {
  const [draft, edit] = useState(Object.values(examples)[0]);
  const [format, mode] = useState('app');
  const [run, set] = useState({ id: 0, text: draft, length: draft.length, format });
  const streaming = run.length < run.text.length;
  function start(text, stream, next = format) {
    edit(text); mode(next);
    set({ text, format: next, length: stream ? 0 : text.length, id: run.id + 1 });
  }
  useEffect(() => {
    if (!streaming) return;
    const timer = setInterval(() => set(r => ({ ...r, length: Math.min(r.text.length, r.length + 12) })), 100);
    return () => clearInterval(timer);
  }, [streaming, run.id]);
  return <>
    <header><b>◈ Libre Intelligent UI</b><span>Playground · Local sandbox</span></header>
    <h1>From tokens to controls.</h1>
    <p>Replay a response and change a value before the last line arrives. No model or API key required.</p>
    <nav>{Object.entries(examples).map(([name, code]) => <button key={name} aria-pressed={draft === code} onClick={() => start(code, false, 'app')}>{name}</button>)}
      <button aria-pressed={format === 'document'} onClick={() => start(documentSample,false,'document')}>Mixed document</button></nav>
    <article><section><h2>01 / {format === 'app' ? 'Program' : 'Markdown + JSX'}</h2>
      <textarea aria-label="Program" spellCheck={false} maxLength={16000} value={draft} onChange={e => edit(e.target.value)}/>
      <nav><button className="primary" onClick={() => start(draft, true)}>Replay stream</button><button onClick={() => start(draft, false)}>Preview now</button></nav>
    </section><section><h2>02 / Answer · {streaming ? 'Streaming' : 'Complete'}</h2>
      <progress aria-label="Response progress" max={run.text.length || 1} value={run.length}/>
      <LibreUI key={run.id} grants={grants} format={run.format} source={run.text.slice(0,run.length)} streaming={streaming}/>
    </section></article>
  </>;
}
createRoot(document.getElementById('root')).render(<Studio/>);
