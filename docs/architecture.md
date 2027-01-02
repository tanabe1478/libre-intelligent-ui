# Libre 0.2 architecture

The [original review](research.md) records the design before implementation. This version separates compilation, sandboxed execution, reconciliation, and presentation without requiring a remote server.

```
model → createCompiler → Program v1 → createRuntime (QuickJS)
                                          ↓ reconcile
                                 Update {base,revision,patches}
                                          ↓ applyUpdate
                          Frame → React DOM / Android native View
                                          ↓ Input {revision,target,value?}
                                    runtime.send
```

## Using the layers separately

```js
import { createCompiler } from 'libre-intelligent-ui/compiler';
import { createRuntime } from 'libre-intelligent-ui/runtime';
import { applyUpdate } from 'libre-intelligent-ui/protocol';

// Run inside a disposable worker with an external time and memory budget.
// wasm is a precompiled WebAssembly.Module for quickjs-wasi/quickjs.wasm.
const compiler = createCompiler('document');
const runtime = await createRuntime(wasm);
let frame;
function accept(commit) {
  if (commit) frame = applyUpdate(frame, commit.delta);
  return frame;
}
function onChunk(chunk, done) {
  const program = compiler.push(chunk, done);
  if (!program) return frame;
  try { return accept(runtime.install(program)); }
  catch (error) { if (!done) return frame; throw error; }
}
function onInput(input) { return accept(runtime.send(input)); }
// runtime.close() when the answer is disposed.
```

* **Compiler.** `push` takes deltas; `update` takes cumulative source. A `Program` is `{version:1,code,streaming}`. This is executable guest code, not safe data to run in the host. The default worker accepts source or precompiled programs. Server compilation is optional. Document mode caches lowered complete blocks; only the open tail is reparsed. The complete guest function is still submitted on change. Legacy `compile` returns guest JS, not a protocol envelope. An incomplete expression has no speculative value. Incomplete frames that fail schema checks leave the previous view active.
* **State and lifecycle.** Keep one compiler, one runtime and one frame per answer block. Use a new session if the model replaces rather than appends to a reply. The runtime owns committed state separately from the source; a new program installs a fresh closure in the same VM and restores the latest JSON hook slots. Keep hooks unconditional and in order. The shared VM does not roll back global side effects, only staged hooks and callbacks: render must be pure. The host must discard the worker on a hard timeout. Never pass secrets to the guest or reuse a VM across users. Never trust a snapshot as authorization.
* **Display labels.** Give controls and data displays nonempty text children, e.g. `<progress value={2} max={3}>Completed</progress>`. The JSX guest supplies localized captions only for blank `progress`, `bars`, `sankey` and `table` labels, including old self-closing examples. The React worker takes its locale from `LibreUI`; standalone runtimes can use `createRuntime(wasm, 'ja')` (default `'en'`). Neither interactive controls nor invalid values get repaired. The frame validator still requires nonempty captions and validates the entire tree.
* **Patches.** `set` replaces a subtree. `order` replaces the list of direct child addresses, permitting insertion, removal and moves. Initial update base is zero. Apply in sequence; invalid or missing revisions need a fresh session, not a best-effort merge. An unchanged view can advance the revision with zero operations. Updates are computed against validated full guest trees. Snapshots travel separately for restoration; reported patch byte counts exclude snapshots and transport framing.
* **Identity.** Root address `root`, unkeyed sibling `/#0`, keyed sibling `/$foo` (escape `~` and `/` as `~0` and `~1`). Use immutable unique sibling keys, including on parent rows in dynamic collections. Positions are not identities across reorder. React `Renderer` now takes `revision` and sends `Input`, not a raw callback index. `resolveInput` rejects mismatched revisions, targets or types. The session may forward pending clicks only for surviving keyed controls with matching kind and label; ambiguous positional clicks are discarded. Consecutive slider values coalesce. Direct protocol consumers must supply the rendered revision. Applications must never interpret VM callback indices as host commands.

## Capabilities

No grants are enabled by default. Only a trusted host supplies these maps. Keep them stable, scope them to the current answer, and use fresh handlers on permission changes. The host controls action labels and destinations. Never grant destructive actions directly; use a separate confirmation surface outside model content.

```tsx
const grants = {
  resources: new Map([['schedule', async (signal: AbortSignal) => readPublicSchedule(signal)]]),
  actions: new Map([['review', {label: 'Review plan', run: () => openTrustedReview()}]])
};
// Include describeGrants(grants) in the instructions for this answer only.
<LibreUI source={source} grants={grants}/>
```

Model: `<resource name="schedule"/>` and `<action name="review"/>`. Neither receives a guest payload. An action runs only via the host-rendered button. Resource reads start automatically on display, so grant only safe, idempotent lookups with a host budget. Resource results are bounded text, never given to QuickJS. A per-answer cache deduplicates a lookup by handler; disposal aborts pending work. Action failures report generic status. Android renders these slots as unavailable. No raw network, HTML, shell or generic RPC API is provided to generated code.

## Reproducible evaluation

`npm run bench` measures 32-character chunks after two warmups. The ten-run median and maximum are CPU-path wall times, not an end-user latency guarantee. `firstControlAt` counts UTF-16 units. `rejected` counts invalid provisional frames (for instance a control before its label arrives). `fullBytes` and `deltaBytes` compare serialized views against protocol updates only.

`npm run evaluate` checks the shipped deterministic corpus. To evaluate captured outputs use `npm run evaluate -- responses.json`, a JSON array of cases:

```json
[{"name":"fact","mode":"text","answer":"The answer is 42.","expected":"42"},
 {"name":"counter","mode":"ui","answer":"One per person.\n```libre-ui\nfunction App(){const [n,set]=useState(1);return <box><slider value={n} onChange={set}>People</slider><text>{n} tickets</text></box>}\n```","control":"slider","value":4,"expected":"4 tickets"}]
```

Use a prose prefix and one final UI block. UI cases check that a control is available before completion at a 24-character cadence, interact during streaming, then check the final label or table cell. Each runs in a bounded-lifetime worker. This is a functional rubric, not a judgment of factual accuracy, taste, or general model quality. Review those separately. No external inference or telemetry.
