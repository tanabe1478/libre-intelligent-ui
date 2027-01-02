# Libre Intelligent UI

**Turn a streaming model response into controls people can use before the answer is complete.**

In the trip planner below, the model suggests three travelers. Change that to four while the response is streaming. The total updates to **$372**, and the chart that arrives later uses your choice: **$180** for lodging and **$192** for rail tickets.

[Try the playground](#run-the-playground-from-source) · [Install](#install) · [Stream an answer](#stream-model-responses) · [See it in Dolphin](#in-a-chat-app-dolphin) · [Android](android/README.md)

![Trip budget in the local playground. The source initializes three travelers, but the rendered controls retain four, with a group total of $372 and $93 per person.](https://raw.githubusercontent.com/tanabe1478/libre-intelligent-ui/main/docs/playground.png)

The model supplies **text**, not a React component to import. A local QuickJS/Wasm worker evaluates the guest program. React renders validated controls and sends input changes back to the worker. The playground needs no model account, API key, hosted script or iframe.

| Choose | When you want | Example |
| --- | --- | --- |
| [`libre-ui`](#stream-model-responses) | One self-contained JSX answer with local state | A budget calculator, checklist or plan comparison |
| [`libre-md`](#mixed-document-mode) | Prose and controls that share state across blocks | A price explanation with optional extras |
| Ordinary Markdown | An answer that needs no interaction | A summary or a code sample |

**Experimental · MIT licensed.** Inspired by [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/). Independent, not affiliated with or endorsed by OpenAI, and not wire-compatible with ChatGPT.

## Install

For Sankey support (0.3.0), build this checkout with `npm ci && npm pack` and install the resulting archive. The older release below does not include Sankey.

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

[Pi Roam inline streaming plugin, skill and autoscaling example](integrations/pi-roam/README.md)

## Stream model responses

```tsx
import { instructions, documentInstructions, readFence } from 'libre-intelligent-ui';
import { LibreUI } from 'libre-intelligent-ui/react';
import 'libre-intelligent-ui/style.css';

// Include both formats in the model context, or use instructions() for JSX alone.
export const modelInstructions = [instructions(), documentInstructions()].join('\n\n');

// Your Markdown parser supplies the raw fenced block including delimiters.
// id must identify the answer AND block, not the current source text.
export function AnswerBlock({ id, block, pending }: {
  id: string; block: string; pending: boolean;
}) {
  const revision = readFence(block, pending);
  return revision ? <LibreUI key={id} {...revision}/> : <pre>{block}</pre>;
}
```

Three details keep the controls usable as the stream grows:

1. **Pass the complete block so far.** Send only assistant-authored, top-level fences to `readFence`. Keep raw HTML disabled in the surrounding Markdown renderer. Set `pending=false` when the stream ends.
2. **Keep the React key stable.** Identify the answer and the block, not the current source text. Give retries, replacements and different answers new keys.
3. **Handle remounts explicitly.** If a live answer remounts when saved, keep `onSnapshot` values in memory per answer and block. Pass `restore` only to that same block. Snapshots may contain sensitive data. Treat them as untrusted and never use them to authorize an action.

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

Select **Mixed document** in the playground and switch on **Include breakfast**. The price changes from $35 to $45. The pickup note and bookmark button in the screenshot are supplied by the demo host, not privileges of the generated code.

![Mixed document in the playground: Markdown and JSX source beside the rendered weekend pass with breakfast enabled, a 45 USD total and a host-provided pickup note.](https://raw.githubusercontent.com/tanabe1478/libre-intelligent-ui/main/docs/mixed-document.png)

This version works **without host grants**:

````markdown
```libre-md
## Weekend pass
~~~ui-script
const [extra, set] = useState(false);
~~~
<toggle checked={extra} onChange={set}>Include breakfast</toggle>
<metric>{extra ? 45 : 35} USD</metric>
---
- Breakfast is $10 per person.
```
````

`documentInstructions()` describes the format to a model. `readFence` recognizes it by default and sets `format="document"`. Pass cumulative content to React, or use `createCompiler('document').push(chunk, done)` for a delta stream. The Markdown subset supports headings, bullets, dividers, literal code blocks and plain paragraphs, not arbitrary MDX. Standalone JSX trees can span lines. Close each `~~~ui-script` block before using its declarations.

### Worker deployment

Vite production builds understand `new Worker(new URL(..., import.meta.url))`. Vite 8 dev and production are tested without special configuration. If an older bundler rewrites the worker URL, exclude `libre-intelligent-ui` from Vite's `optimizeDeps` or copy `dist/worker.js` unchanged to your own static assets and pass a stable `workerFactory={() => new Worker('/assets/worker.js')}` (define the function once outside render). Serve same-origin JavaScript; the Wasm binary is embedded. Allow `worker-src 'self'` and `script-src 'self' 'wasm-unsafe-eval'` where applicable, including worker response headers. **Do not enable unsafe-eval.** No remote resource access is needed by the worker. Use a separate trusted security review before exposing to untrusted traffic.

## Format and limits

* Use one synchronous `function App()` with a direct JSX return. Hooks use fixed, unconditional order and JSON-serializable state. No React imports, fragments, async jobs, DOM, CSS, network, storage, tool calls or arbitrary actions. Keep rendering pure: revisions re-run initial program logic. Use stable positions, not reordered conditional hooks.
* `box`, `row`, `grid`, `card` contain elements. `title`, `text`, `caption`, `badge`, `metric` contain text. `button` takes `onClick`; `checkbox` takes `checked`; `slider` takes `min/max/step/value`; `select` takes string `options/value`. Inputs call `onChange(value)`, **not** a DOM event. `progress` takes `value/max`, `bars` uses `labels/values`, `table` uses `columns/rows`. Use plain text children for labels. See [runnable examples](playground/examples.js).
* Use `key={item.id}` for dynamic siblings. `toggle` is a switch; `code` and `divider` display static content. `action` and `resource` are denied unless the host grants a name. See [capabilities](docs/architecture.md#capabilities) before enabling any grants.
* Legacy App mode re-tokenizes cumulative source and can display direct returns, early branches and JSX variables. Arbitrary JS structures may require completion. Document mode reuses completed blocks. Never evaluate compiler output in the host. The worker keeps one QuickJS VM per session, stages program updates with JSON hook state and emits revisioned patches. React and Android consume validated frames.
* Caps: 16,000 UTF-16 code units of source and of serialized state, 48,000 for the view, 160 nodes, depth 12, 8 MiB QuickJS heap, 256 KiB guest stack. About 100 ms cooperative budget per evaluation plus a host worker deadline (5 s first request, then 1 s). Up to four active visible-first workers per module. These are not OS process memory limits. Long streams recompile at most roughly every 80 ms plus the final revision. No automatic remote fallback.
* On failure, keep the surrounding text, show a local error and allow a retry. Guest code can provide misleading information. This is defense in depth, not a security certification. The product integrating it owns model policies, data minimization, resource budgets and any real-world action.

## In a chat app: Dolphin

[Dolphin](https://github.com/tanabe1478/dolphin) shows how a host can combine renderers in one reply. In this sample, **Take the train** changes the two totals in a `libre-md` block. The chart underneath is a separate breakdown of the train itinerary. It stays on that scenario even when the traveler switches to a car.

![A sample Dolphin answer with a Libre UI travel toggle and two totals above a separate Dolphin donut chart of rail and lodging costs.](https://raw.githubusercontent.com/tanabe1478/libre-intelligent-ui/main/docs/dolphin.png)

**Only the upper widget comes from this package.** Dolphin routes two additional JSON formats to its own renderers:

| Dolphin format | What the host adds |
| --- | --- |
| `dolphin-viz` | Charts, diagrams, searchable tables, editable schedules and expanded views |
| `dolphin-app` | Numeric simulations, SVG and Canvas scenes, playback and locally saved versions |

These are **not** aliases for `libre-ui`. To implement a similar split, dispatch on the fence name before calling `readFence`. See [Dolphin’s renderer](https://github.com/tanabe1478/dolphin/blob/b58c6a9b2a5402cf50e727a4ee6c42902ff5737a/ui/Markdown.tsx) and [desktop examples](https://github.com/tanabe1478/dolphin/blob/b58c6a9b2a5402cf50e727a4ee6c42902ff5737a/docs/desktop.md).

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

### Sankey flows (0.3.0)

```jsx
<sankey rows={[["Pay","Total","Needs","Rent",50], ["Pay","Total","Needs","Food",30], ["Bonus","Total","Future","Savings",20]]}>Budget · USD</sankey>
```

Each row represents one path: 2–4 stage labels (same depth for all rows, 1–80 characters each), then a finite nonnegative weight. Use up to 50 paths, in display order. Equal labels in the same stage merge; adjacent pairs aggregate. Supply each amount once, not subtotals. Zero weights hide that path. Percentages use the sum of all weights. In React, select a band or label to inspect its amount and highlight connected paths. Select again to clear. Android displays the weighted paths as text.
