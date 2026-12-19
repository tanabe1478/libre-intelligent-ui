# Libre Intelligent UI

An independent open-source alternative inspired by [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/). Not affiliated with or endorsed by OpenAI. MIT licensed, experimental, **not** wire-compatible with ChatGPT.

Render an interactive answer **before the model finishes writing it**. Move the slider halfway through the stream: the total changes and your selection stays put as the chart arrives. Guest JavaScript runs in a local QuickJS/Wasm worker, never as page JavaScript. No model vendor, API key, hosted script, or iframe required.

![Local playground showing an interactive trip budget](https://raw.githubusercontent.com/tanabe1478/libre-intelligent-ui/main/docs/playground.png)

## Install

In an existing **React 19 + Vite** app, install the prebuilt [GitHub Release](https://github.com/tanabe1478/libre-intelligent-ui/releases/tag/v0.2.1) directly. No clone, GitHub login, local build or extra Wasm setup is needed.

```sh
npm install https://github.com/tanabe1478/libre-intelligent-ui/releases/download/v0.2.1/libre-intelligent-ui-0.2.1.tgz
```

This ESM package includes TypeScript declarations. React is an optional peer: only the React entry point needs it. The compiler, protocol and runtime work independently.

### First interactive answer

Paste this in `src/App.tsx` of a React 19 Vite app, then run `npm run dev`. Click **Add one**. The model-authored source is a string, not a component imported into your app.

```tsx
import { LibreUI } from 'libre-intelligent-ui/react';
import 'libre-intelligent-ui/style.css';

const source = `function App() {
  const [count, setCount] = useState(1);
  return <box>
    <metric>Count: {count}</metric>
    <button onClick={() => setCount(n => n + 1)}>Add one</button>
  </box>;
}`;

export default function App() {
  return <LibreUI source={source} />;
}
```

[Full entry point](examples/counter.tsx) · [Android native renderer](android/README.md) · [Runtime, protocol and host grants](docs/architecture.md) · [Releases and verification](docs/releases.md)

## Stream model responses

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

### Mixed document mode

Choose **Mixed document** in the playground. `documentInstructions()` describes `libre-md` to a model. `readFence` recognizes it by default and sets `format="document"`. Pass cumulative content to React or use `createCompiler('document').push(chunk, done)` for a delta stream. Markdown here is a deliberately small, line-based subset: headings, bullets, dividers, literal code blocks and plain paragraphs, not arbitrary MDX. Standalone JSX trees can span lines. Use `~~~ui-script` for closed JS declarations. For ordinary Markdown outside a widget, keep your existing parser.

````markdown
```libre-md
## Cost per group
~~~ui-script
const [n, set] = useState(2);
~~~
<slider key="people" min={1} max={8} value={n} onChange={set}>Travelers</slider>
<metric>{n * 5} USD</metric>
---
- Includes admission only.
```
````

### Worker deployment

Vite production builds understand `new Worker(new URL(..., import.meta.url))`. Vite 8 dev and production are tested without special configuration. If an older bundler rewrites the worker URL, exclude `libre-intelligent-ui` from Vite's `optimizeDeps` or copy `dist/worker.js` unchanged to your own static assets and pass a stable `workerFactory={() => new Worker('/assets/worker.js')}` (define the function once outside render). Serve same-origin JavaScript; the Wasm binary is embedded. Allow `worker-src 'self'` and `script-src 'self' 'wasm-unsafe-eval'` where applicable, including worker response headers. **Do not enable unsafe-eval.** No remote resource access is needed by the worker. Use a separate trusted security review before exposing to untrusted traffic.

## Format and limits

* Use one synchronous `function App()` with a direct JSX return. Hooks use fixed, unconditional order and JSON-serializable state. No React imports, fragments, async jobs, DOM, CSS, network, storage, tool calls or arbitrary actions. Keep rendering pure: revisions re-run initial program logic. Use stable positions, not reordered conditional hooks.
* `box`, `row`, `grid`, `card` contain elements. `title`, `text`, `caption`, `badge`, `metric` contain text. `button` takes `onClick`; `checkbox` takes `checked`; `slider` takes `min/max/step/value`; `select` takes string `options/value`. Inputs call `onChange(value)`, **not** a DOM event. `progress` takes `value/max`, `bars` uses `labels/values`, `table` uses `columns/rows`. Use plain text children for labels. See [runnable examples](playground/examples.js).
* Use `key={item.id}` for dynamic siblings. `toggle` is a switch; `code` and `divider` display static content. `action` and `resource` are denied unless the host grants a name. See [capabilities](docs/architecture.md#capabilities) before enabling any grants.
* Legacy App mode re-tokenizes cumulative source and can display direct returns, early branches and JSX variables. Arbitrary JS structures may require completion. Document mode reuses completed blocks. Never evaluate compiler output in the host. The worker keeps one QuickJS VM per session, stages program updates with JSON hook state and emits revisioned patches. React and Android consume validated frames.
* Caps: 16,000 UTF-16 code units of source and of serialized state, 48,000 for the view, 160 nodes, depth 12, 8 MiB QuickJS heap, 256 KiB guest stack. About 100 ms cooperative budget per evaluation plus a host worker deadline (5 s first request, then 1 s). Up to four active visible-first workers per module. These are not OS process memory limits. Long streams recompile at most roughly every 80 ms plus the final revision. No automatic remote fallback.
* On failure, keep the surrounding text, show a local error and allow a retry. Guest code can provide misleading information. This is defense in depth, not a security certification. The product integrating it owns model policies, data minimization, resource budgets and any real-world action.

## Run the playground from source

With Node 24 and npm:

```sh
git clone https://github.com/tanabe1478/libre-intelligent-ui.git
cd libre-intelligent-ui
npm ci
npm run dev
```

Open the printed loopback URL. Pick **Trip budget → Replay stream** and move Travelers before the end. The playground replays local programs, not model calls. For a static build use `npm run demo` and serve `playground/dist` over HTTP.

## Verification and background

`npm run bench` measures streaming; `npm run evaluate` checks example responses; `npm run android:smoke` requires a disposable emulator. `npm test` builds and exercises compiler boundaries, state transfer, limits, schema and examples. `npm run e2e` builds the production playground and uses installed Chrome (`BROWSER_CHANNEL=msedge` for Edge) to verify early interaction, keyboard focus, state, narrow layout and error recovery. [Research and design rationale](docs/research.md) distinguishes published ideas from our implementation. [Third-party notices](NOTICE.md).
