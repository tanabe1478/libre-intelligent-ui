import { Sankey } from './sankey.js';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Slot, Provider } from './slots.js';
import type { Grants } from './capabilities.js';
import type { View } from './index.js';
import { childId, type Frame, type Input } from './protocol.js';
import { connect, observe, type Session, type Snapshot } from './session.js';
export type { Snapshot } from './session.js';

export function Renderer({ view: v, send, revision, target = 'root' }: { view: View; send: (event: Input) => void; revision: number; target?: string }): ReactNode {
  switch (v.kind) {
    case 'row': case 'box': case 'card': case 'grid':
      return <div className={`liui-${v.kind}`}>{v.children.map((child, i) => <Renderer key={childId(target,child,i)} target={childId(target,child,i)} revision={revision} view={child} send={send}/>)}</div>;
    case 'resource': case 'action': return <Slot key={v.kind+':'+v.name} name={v.name} kind={v.kind}/>;
    case 'divider': return <hr/>;
    case 'code': return <pre><code>{v.label}</code></pre>;
    case 'title': return <strong className="liui-title">{v.label}</strong>;
    case 'text': case 'caption': case 'badge': case 'metric': return <span className={`liui-${v.kind}`}>{v.label}</span>;
    case 'button': return <button type="button" onClick={() => send({ revision, target })}>{v.label}</button>;
    case 'toggle': case 'checkbox': return <label><input type="checkbox" role={v.kind === 'toggle' ? 'switch' : undefined} checked={v.checked} onChange={e => send({ revision, target, value: e.currentTarget.checked })}/>{v.label}</label>;
    case 'slider': return <label>{v.label}<input type="range" min={v.min} max={v.max} step={v.step} value={v.value}
      onChange={e => send({ revision, target, value: e.currentTarget.valueAsNumber })}/><output>{v.value}</output></label>;
    case 'select': return <label>{v.label}<select value={v.value} onChange={e => send({ revision, target, value: e.currentTarget.value })}>
      {v.options.map((option, i) => <option key={i}>{option}</option>)}</select></label>;
    case 'progress': return <label>{v.label}<progress max={v.max} value={v.value}/></label>;
    case 'sankey': return <Sankey view={v}/>;
    case 'bars': return <figure><figcaption>{v.label}</figcaption>{v.labels.map((label, i) =>
      <label key={i}>{label}<progress max={Math.max(1, ...v.values)} value={v.values[i]}/><span>{v.values[i]}</span></label>)}</figure>;
    case 'table': return <div className="liui-scroll"><table><caption>{v.label}</caption><thead><tr>
      {v.columns.map((label, i) => <th scope="col" key={i}>{label}</th>)}</tr></thead><tbody>
      {v.rows.map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j}>{value}</td>)}</tr>)}</tbody></table></div>;
  }
}

const defaultWorker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
export type Props = {
  source: string; streaming?: boolean; locale?: 'en' | 'ja'; workerFactory?: () => Worker;
  format?: 'app'|'document'; grants?: Grants;
  restore?: Snapshot; onSnapshot?: (frame: Snapshot) => void;
};

/** Mount with a stable key per answer/block. Pass cumulative, append-only source. */
export function LibreUI({ source, streaming = false, format = 'app', locale = 'en', workerFactory = defaultWorker, restore, onSnapshot, grants }: Props) {
  const root = useRef<HTMLDivElement>(null), session = useRef<Session | null>(null);
  const latest = useRef({ source, streaming, onSnapshot });
  const snapshot = useRef(restore);
  const [status, setStatus] = useState<'loading'|'live'|'failed'|'paused'>('loading');
  const [generation, retry] = useState(0);
  const paused = status === 'paused';
  useEffect(() => {
    latest.current = { source, streaming, onSnapshot };
  }, [source, streaming, onSnapshot]);
  useEffect(() => { session.current?.update({ source, streaming, format, locale }); }, [source, streaming, format, locale]);
  const [frame, setFrame] = useState<Frame>();
  useEffect(() => {
    if (paused) return;
    return observe(root.current!, release => {
      function fail() { session.current = null; setStatus('failed'); release(); }
      try {
        const connection = connect(workerFactory(), frame => {
          snapshot.current = frame;
          setStatus('live');
          setFrame(frame);
          latest.current.onSnapshot?.(frame);
        }, fail, snapshot.current);
        session.current = connection;
        const { source, streaming } = latest.current;
        connection.update({ source, streaming, format, locale });
        return () => { connection.close(); session.current = null; setStatus(s => s === 'live' ? 'loading' : s); };
      } catch { fail(); return () => {}; }
    });
  }, [workerFactory, paused, generation, format, locale]);
  const ja = locale === 'ja';
  function reset() {
    snapshot.current = undefined;
    setFrame(undefined);
    if (paused || status === 'failed') { setStatus('loading'); retry(x => x + 1); }
    else setStatus('paused');
  }
  return <div className="liui" ref={root} lang={locale}>
    <div className="liui-top"><small>{ja ? 'AI 生成 UI · 回答内のみ' : 'AI-generated · local only'}</small>
      <button type="button" onClick={reset}>{paused ? (ja ? '再開' : 'Restart') : status === 'failed' ? (ja ? '再試行' : 'Retry') : (ja ? '停止してリセット' : 'Stop & reset')}</button></div>
    {status === 'failed' ? <small role="alert">{ja ? 'この UI を表示できませんでした。' : 'This interface could not be displayed.'}</small> : !paused && <>
      {status === 'loading' && <small role="status">{ja ? 'UI を準備中…' : 'Preparing interface…'}</small>}
      {frame && <div inert={status !== 'live'}><Provider grants={grants} ja={ja}><Renderer view={frame.view} revision={frame.revision} send={e => session.current?.send(e)}/></Provider></div>}
    </>}
    <details><summary>{ja ? 'コードを表示' : 'View source'}</summary><pre><code>{source}</code></pre></details>
  </div>;
}
