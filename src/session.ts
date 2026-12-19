import { limit, parseView, type Event, type View } from './index.js';

export type Revision = { source: string; streaming: boolean };
export type Snapshot = { source: string; state: string; view: View };
export type Session = ReturnType<typeof connect>;

// Coalesce model updates, but give user events priority. No generated program
// or exception ever crosses back to the host. A host timeout also covers parsing.
export function connect(worker: Worker, commit: (next: Snapshot) => void, fail: () => void, previous?: Snapshot) {
  let closed = false, busy = false, first = true, source = '', last = 0;
  let pending: Revision | undefined;
  const events: Event[] = [];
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
    if (data.json !== undefined) {
      try {
        if (typeof data.state !== 'string' || data.state.length > limit.state) throw Error();
        previous = undefined;
        commit({ view: parseView(data.json), state: data.state, source });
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
    send(event: Event) {
      const tail = events.at(-1);
      if (tail?.id === event.id && typeof event.value === 'number') events.pop();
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
