import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { resourceCache, type Grants, type Action, type Resource } from './capabilities.js';

type Cache = ReturnType<typeof resourceCache>;
const Host = createContext<{ grants?: Grants; cache?: Cache; ja: boolean }>({ ja: false });
export function Provider({ grants, ja, children }: { grants?: Grants; ja: boolean; children: ReactNode }) {
  const [cache, set] = useState<Cache>();
  useEffect(() => {
    const next = resourceCache();
    set(next);
    return next.dispose;
  },[grants]);
  return <Host.Provider value={{ grants, cache, ja }}>{children}</Host.Provider>;
}

function Lookup({ resource, cache, ja }: { resource: Resource; cache: Cache; ja: boolean }) {
  const [result,set] = useState<{ resource: Resource; value: string }>();
  useEffect(() => {
    let active = true;
    cache.load(resource).then(value => {
      if (active) set({ resource,value });
    }, () => {
      if (active) set({ resource,value:ja ? '取得できませんでした' : 'Unavailable' });
    });
    return () => { active = false; };
  },[resource,cache,ja]);
  return <span role="status">{result?.resource === resource ? result.value : ja ? '取得中…' : 'Loading…'}</span>;
}

function Command({ action, ja }: { action: Action; ja: boolean }) {
  const pending = useRef<AbortController | null>(null);
  const [status,set] = useState('');
  useEffect(() => () => { pending.current?.abort(); pending.current = null; },[action]);
  async function invoke() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    set('…');
    try {
      await action.run(controller.signal);
      if (!controller.signal.aborted) set(ja ? '完了' : 'Done');
    } catch { if (!controller.signal.aborted) set(ja ? '失敗' : 'Failed'); }
    finally { if (pending.current === controller) pending.current = null; }
  }
  return <div className="liui-row"><button type="button" disabled={status === '…'} onClick={invoke}>{action.label}</button><small role="status">{status}</small></div>;
}

export function Slot({ name, kind }: { name: string; kind: 'action'|'resource' }) {
  const { grants, cache, ja } = useContext(Host);
  const action = grants?.actions?.get(name), resource = grants?.resources?.get(name);
  if (kind === 'action' && action) return <Command action={action} ja={ja}/>;
  if (kind === 'resource' && resource) return cache ? <Lookup resource={resource} cache={cache} ja={ja}/> : null;
  return <small>{ja ? '利用できません' : 'Not available'}</small>;
}
