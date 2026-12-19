import { instantiate } from './engine.js';
import { compile } from './compiler.js';
import type { Event } from './index.js';

declare const WASM_BASE64: string;
const wasm = WebAssembly.compile(Uint8Array.from(atob(WASM_BASE64), c => c.charCodeAt(0)));
let live: Awaited<ReturnType<typeof instantiate>> | undefined;
let program = '', state = '[]';
// Host sends exactly one request at a time. Commit revisions only after a valid first frame.
self.onmessage = async ({ data }: MessageEvent<{ source: string; streaming: boolean; restore?: string } | { event: Event }>) => {
  try {
    if ('event' in data) {
      if (!live) throw Error('No program');
      const result = live.send(data.event);
      state = result.state;
      self.postMessage(result);
      return;
    }
    const code = compile(data.source, data.streaming);
    if (!code || program === code) { self.postMessage({}); return; }
    const next = await instantiate(await wasm, code, data.restore ?? state);
    live?.close();
    live = next;
    program = code;
    state = next.initial.state;
    self.postMessage(next.initial);
  } catch {
    self.postMessage('source' in data && data.streaming ? {} : { error: true });
  }
};
