import { createRuntime } from './runtime.js';
import { compile } from './compiler.js';
import { version, type Input, type Program } from './protocol.js';

declare const WASM_BASE64: string;
const runtime = WebAssembly.compile(Uint8Array.from(atob(WASM_BASE64), c => c.charCodeAt(0))).then(createRuntime);
type Request = { source: string; streaming: boolean; restore?: string } | { program: Program; restore?: string } | { event: Input };
// A session serializes requests. Never reflect guest exceptions across this boundary.
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const live = await runtime;
    if ('event' in data) self.postMessage(live.send(data.event) ?? {});
    else if ('program' in data) self.postMessage(live.install(data.program, data.restore) ?? {});
    else {
      const code = compile(data.source, data.streaming);
      self.postMessage(code ? live.install({ version, code, streaming: data.streaming }, data.restore) ?? {} : {});
    }
  } catch {
    self.postMessage('source' in data && data.streaming ? {} : { error: true });
  }
};
