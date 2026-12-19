import { limit } from './index.js';
import { applyUpdate, indexTree, resolveInput, type Frame, type Input } from './protocol.js';

export type Revision = { source: string; streaming: boolean; format?: 'app'|'document'; locale?: 'en'|'ja' };
export type Snapshot = Frame & { source: string; state: string };
export type Session = ReturnType<typeof connect>;

// Coalesce model updates, but give user events priority. No generated program
// or exception ever crosses back to the host. A host timeout also covers parsing.
export function connect(worker: Worker, commit: (next: Snapshot) => void, fail: () => void, previous?: Snapshot) {
  let closed = false, busy = false, first = true, source = '', last = 0;
  let pending: Revision | undefined;
  let frame: Frame | undefined;
  let events: Input[] = [];
  let deadline: ReturnType<typeof setTimeout>, throttle: ReturnType<typeof setTimeout>;
  function close() {
    closed = true;
    clearTimeout(deadline);
    clearTimeout(throttle);
    worker.terminate();
  }
  function abort() { if (!closed) { close(); fail(); } }
  function pump() {
    if (closed || busy) return;
    clearTimeout(throttle);
    const event = events.shift();
    if (!event && !pending) return;
    const wait = last + 80 - performance.now();
    if (!event && pending?.streaming && wait > 0) { throttle = setTimeout(pump, wait); return; }
    busy = true;
    deadline = setTimeout(abort, first ? 5000 : 1000);
    first = false;
    if (event) worker.postMessage({ event });
    else if (pending) {
      last = performance.now();
      source = pending.source;
      const restore = previous && source.startsWith(previous.source) ? previous.state : undefined;
      worker.postMessage({ ...pending, restore });
      pending = undefined;
    }
  }
  worker.onerror = abort;
  worker.onmessageerror = abort;
  worker.onmessage = ({ data }) => {
    if (closed) return;
    clearTimeout(deadline);
    busy = false;
    if (data.error) return abort();
    if (data.delta !== undefined) {
      try {
        if (typeof data.state !== 'string' || data.state.length > limit.state) throw Error();
        previous = undefined;
        const next = applyUpdate(frame,data.delta);
        if (frame && events.length) {
          // Only carry queued clicks across a render for an explicitly keyed,
          // still-identical control. Never reinterpret a positional click.
          const before = indexTree(frame.view), after = indexTree(next.view);
          const structural = data.delta.patches.some((patch: { op: string }) => patch.op === 'order');
          events = events.flatMap(input => {
            const a = before.get(input.target), b = after.get(input.target);
            if (!a || !b || !('id' in a) || !('id' in b) || a.kind !== b.kind || a.label !== b.label) return [];
            // Preserve the trailing value of a drag, not an event from a removed row.
            if (!a.key && !(a.kind === 'slider' && b.kind === 'slider' && !structural && a.id === b.id && a.min === b.min && a.max === b.max && a.step === b.step)) return [];
            const updated = { ...input, revision: next.revision };
            return resolveInput(next,updated) ? [updated] : [];
          });
        }
        frame = next;
        commit({ ...next, state: data.state, source });
      } catch { return abort(); }
    }
    pump();
  };
  return {
    close,
    update(revision: Revision) {
      if (revision.source.length > limit.source) return abort();
      pending = revision;
      pump();
    },
    send(event: Input) {
      if (closed || !frame || !resolveInput(frame,event)) return;
      const tail = events.at(-1);
      if (tail?.target === event.target && typeof event.value === 'number') events.pop();
      if (events.length < 32) events.push(event);
      pump();
    },
  };
}

// Do not instantiate a VM per historical answer. Reclaim offscreen slots on demand.
type Job = { visible: boolean; start(): void; stop(): void };
const running = new Set<Job>(), queue = new Set<Job>();
function drain() {
  for (const job of queue) {
    if (running.size >= 4) {
      const idle = [...running].find(x => !x.visible);
      if (!idle) break;
      idle.stop();
      running.delete(idle);
    }
    queue.delete(job);
    running.add(job);
    job.start();
  }
}
export function observe(node: Element, launch: (release: () => void) => () => void) {
  let disposed = false;
  const job: Job = { visible: false, start() { job.stop = launch(release); }, stop() {} };
  const observer = new IntersectionObserver(entries => {
    if (disposed) return;
    job.visible = entries.at(-1)!.isIntersecting;
    if (!job.visible) queue.delete(job);
    else if (!running.has(job)) queue.add(job);
    drain();
  });
  observer.observe(node);
  function release() {
    disposed = true;
    observer.disconnect();
    queue.delete(job);
    running.delete(job);
    drain();
  }
  return () => { job.stop(); release(); };
}
