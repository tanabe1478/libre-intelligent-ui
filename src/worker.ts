import { createRuntime } from './runtime.js';
import { createCompiler } from './compiler.js';
import type { Input, Program } from './protocol.js';
import type { Revision } from './session.js';

declare const WASM_BASE64: string;
const wasm = WebAssembly.compile(Uint8Array.from(atob(WASM_BASE64), c => c.charCodeAt(0)));
let runtime: ReturnType<typeof createRuntime> | undefined;
const compilers = { app: createCompiler(), document: createCompiler('document') };
type Request = (Revision & { restore?: string }) | { program: Program; restore?: string; locale?: 'en'|'ja' } | { event: Input };
// A session serializes requests. Never reflect guest exceptions across this boundary.
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const locale = 'locale' in data && data.locale === 'ja' ? 'ja' : 'en';
    const live = await (runtime ??= wasm.then(module => createRuntime(module, locale)));
    if ('event' in data) self.postMessage(live.send(data.event) ?? {});
    else if ('program' in data) self.postMessage(live.install(data.program, data.restore) ?? {});
    else {
      const program = compilers[data.format ?? 'app'].update(data.source, data.streaming);
      self.postMessage(program ? live.install(program, data.restore) ?? {} : {});
    }
  } catch {
    self.postMessage('source' in data && data.streaming ? {} : { error: true });
  }
};
