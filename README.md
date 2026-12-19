# Libre Intelligent UI

An independent open-source alternative inspired by [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/). Not affiliated with or endorsed by OpenAI. MIT licensed, experimental, **not** wire-compatible with ChatGPT.

Render an interactive answer **before the model finishes writing it**. Move the slider halfway through the stream: the total changes and your selection stays put as the chart arrives. Guest JavaScript runs in a local QuickJS/Wasm worker, never as page JavaScript. No model vendor, API key, hosted script, or iframe required.

![Local playground showing an interactive trip budget](docs/playground.png)

## Run the playground

Node 24 and npm. Clone the repository, then:

```sh
npm ci
npm run dev
```

Open the printed loopback URL. Pick **Trip budget → Replay stream** and move Travelers before the end. Try the checklist or change the billing cycle in Compare plans. The playground replays local programs, not model calls. For a static build use `npm run demo` and serve `playground/dist` over HTTP.

## Install in a React 19 app

```sh
npm install https://github.com/tanabe1478/libre-intelligent-ui/releases/download/v0.1.0/libre-intelligent-ui-0.1.0.tgz
```

Or run `npm pack` here and `npm install /path/to/libre-intelligent-ui-0.1.0.tgz` in the consumer. This release does not require an npm registry publication.

```tsx
import { instructions, readFence } from 'libre-intelligent-ui';
import { LibreUI } from 'libre-intelligent-ui/react';
import 'libre-intelligent-ui/style.css';

export const modelInstructions = instructions(); // include in your model context

// Your Markdown parser supplies the raw fenced block including delimiters.
// id must identify the answer AND block, not the current source text.
export function AnswerBlock({ id, block, pending }: {
  id: string; block: string; pending: boolean;
}) {
  const revision = readFence(block, pending);
  return revision ? <LibreUI key={id} {...revision}/> : <pre>{block}</pre>;
}
```

Keep rendering prose with your usual Markdown renderer (raw HTML disabled). Only send assistant-authored top-level fences to `readFence`. Supply the **cumulative** source, not individual deltas. Set `pending=false` on completion. Use a new key for a replacement, retry, or a different answer. If the host remounts when a live reply becomes a saved message, keep `onSnapshot` values in memory per answer/block and pass back `restore` for that same answer only. Snapshots are untrusted and may contain sensitive content. Never use them to authorize an action.

Example model response:

````markdown
For three travelers the cost is $15. Adjust the group size below.

```libre-ui
function App() {
  const [n, set] = useState(3);
  return <box>
    <slider min={1} max={10} value={n} onChange={set}>Travelers</slider>
    <metric>$ {n*5}</metric>
    <button onClick={() => set(3)}>Reset</button>
  </box>;
}
```
````

`instructions('custom-fence')` and `readFence(raw, pending, ['custom-fence'])` support host aliases. `locale="ja"` translates the frame controls. Theme with `--liui-accent`, `--liui-border`, `--liui-bg` on an ancestor. Keep attribution and app approvals outside the generated view.

### Worker deployment

Vite production builds understand `new Worker(new URL(..., import.meta.url))`. For Vite dev in a consumer exclude `libre-intelligent-ui` from `optimizeDeps` so the worker resolves relative to the package, or copy `dist/worker.js` unchanged to your own static assets and pass a stable `workerFactory={() => new Worker('/assets/worker.js')}` (define the function once outside render). Serve same-origin JavaScript; the Wasm binary is embedded. Allow `worker-src 'self'` and `script-src 'self' 'wasm-unsafe-eval'` where applicable, including worker response headers. **Do not enable unsafe-eval.** No remote resource access is needed by the worker. Use a separate trusted security review before exposing to untrusted traffic.

## Format and limits

* Use one synchronous `function App()` with a direct JSX return. Hooks use fixed, unconditional order and JSON-serializable state. No React imports, fragments, async jobs, DOM, CSS, network, storage, tool calls or arbitrary actions. Keep rendering pure: revisions re-run initial program logic. Use stable positions, not reordered conditional hooks.
* `box`, `row`, `grid`, `card` contain elements. `title`, `text`, `caption`, `badge`, `metric` contain text. `button` takes `onClick`; `checkbox` takes `checked`; `slider` takes `min/max/step/value`; `select` takes string `options/value`. Inputs call `onChange(value)`, **not** a DOM event. `progress` takes `value/max`, `bars` uses `labels/values`, `table` uses `columns/rows`. Use plain text children for labels. See [runnable examples](playground/examples.js).
* `libre-intelligent-ui/compiler` exposes `compile(source, streaming)` for controlled environments. It tokenizes bounded cumulative source, temporarily closes open JSX and waits at incomplete expressions. It is not a resumable parser. Arbitrary JS structures may require a complete program. Never evaluate the returned JS in the host. The browser worker coalesces revisions, applies the latest valid state in a fresh VM and commits only validated frames. React reconciles stable siblings. `parseView` and `View` are framework-neutral; only the web renderer ships today.
* Caps: 16,000 UTF-16 code units of source and of serialized state, 48,000 for the view, 160 nodes, depth 12, 8 MiB QuickJS heap, 256 KiB guest stack. About 100 ms cooperative budget per evaluation plus a host worker deadline (5 s first request, then 1 s). Up to four active visible-first workers per module. These are not OS process memory limits. Long streams recompile at most roughly every 80 ms plus the final revision. No automatic remote fallback.
* On failure, keep the surrounding text, show a local error and allow a retry. Guest code can provide misleading information. This is defense in depth, not a security certification. The product integrating it owns model policies, data minimization, resource budgets and any real-world action.

## Verification and background

`npm test` builds and exercises compiler boundaries, state transfer, limits, schema and examples. `npm run e2e` builds the production playground and uses installed Chrome (`BROWSER_CHANNEL=msedge` for Edge) to verify early interaction, keyboard focus, state, narrow layout and error recovery. [Research and design rationale](docs/research.md) distinguishes published ideas from our implementation. [Third-party notices](NOTICE.md).
