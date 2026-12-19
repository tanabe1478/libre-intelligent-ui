import { createEngine } from './engine.js';
import { parseView } from './index.js';
import { reconcile, resolveInput, version, type Frame, type Input, type Program, type Update } from './protocol.js';

export type Commit = { delta: Update; state: string };

/** One isolated VM per answer. Only the host owns the committed state and revision. */
export async function createRuntime(wasm: WebAssembly.Module, locale: 'en'|'ja' = 'en') {
  const engine = await createEngine(wasm, locale);
  let frame: Frame | undefined;
  let state: string | undefined;
  let code: string | undefined;
  function commit(result: { json: string; state: string }): Commit {
    const view = parseView(result.json);
    const delta = reconcile(frame,view);
    frame = { revision: delta.revision, view };
    state = result.state;
    return { delta, state };
  }
  return {
    install(program: Program, restore?: string) {
      if (program.version !== version || typeof program.code !== 'string' || program.code.length > 128000) throw Error('Invalid program');
      if (program.code === code) return;
      const next = commit(engine.install(program.code, state ?? restore));
      code = program.code;
      return next;
    },
    send(input: Input) {
      const event = frame && resolveInput(frame,input);
      if (event) return commit(engine.send(event));
    },
    close: engine.close,
  };
}
