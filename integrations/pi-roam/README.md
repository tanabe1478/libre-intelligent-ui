# Libre UI in Pi Roam

Render up to eight independent figures between paragraphs of a Pi Roam answer. The inline plugin previews marked JSX as it streams, then reuses each mounted frame when the answer finishes. A separate HTML widget is still available on request.

From this directory, with Node.js 22+ and Bash, install into a **new** skill directory:

```sh
dest="$HOME/.config/pi/skills/libre-ui"
mkdir -p "$(dirname "$dest")" && mkdir "$dest" &&
  cp libre-ui/{SKILL.md,*.mjs,*.jsx,*.css,package*.json} "$dest/" &&
  (cd "$dest" && npm ci --ignore-scripts && node test.mjs)
```

## Install the inline plugin

After installing the skill above, run these commands from `integrations/pi-roam` (Bash). If upgrading an existing widget-only skill, update its `SKILL.md` first. The build uses the skill's installed dependencies. The generated `frame.ts` is not checked in.

```sh
dest="$HOME/.config/pi/skills/libre-ui"
plugin="$HOME/.config/pi/plugins/libre-inline"
(cd libre-inline && node generate.mjs "$dest") &&
  mkdir -p "$(dirname "$plugin")" && mkdir "$plugin" &&
  cp libre-inline/{README.md,plugin.json,*.ts,*.tsx,*.mjs} "$plugin/"
```

Apply plugins in Pi Roam and enable **Libre UI Inline** and user skills. The plugin uses the `pi.transcript` AnswerFoot extension and observes Pi Roam's code snippet markup (tested on Pi Roam 1.10.0). It serves a static sandboxed renderer, not conversation content. Each frame receives its own source via a message channel. State is local to the mounted figure, not saved across reloads.

Ask Pi for a slider-driven explanation. For live rendering, the assistant must start the fenced block with the literal comment shown below, because the transcript hides the language of unfinished blocks. Unmarked `libre-ui` and `libre-md` fences render at completion. Use top-level blocks outside quotes, lists and details.

````markdown
```libre-ui
// libre-ui
function App() {
  const [n,set] = useState(2);
  return <box><slider min={1} max={10} value={n} onChange={set}>Servers</slider><metric>{n*25} requests/s</metric></box>;
}
```
````

After generating the frame, run `node stream.test.mjs` here with Node 24+, Chrome and the repository's development dependencies installed. It simulates the transcript in a browser without a running Pi server. It checks interaction with incomplete JSX, appending controls, and retaining two independent values on completion.

## Optional separate widget
Enable user skills and HTML widgets in Pi Roam. In a new session ask “オートスケーリングをスライダーで説明して”. The Japanese demo starts at 20 requests/s per server. Reduce capacity below 10 to see throughput drop once all ten servers are in use.

To build a standalone example from the installed skill:

```sh
node "$dest/build.mjs" "$dest/autoscale.jsx" demo.html "$dest/autoscale.css"
```

Use a fresh output path. The builder writes the HTML and numbered transport chunks for Pi's file reader. The printed number is the chunk count. Pass `.md` for document mode or `.jsx` for a guest app. Only pass trusted local CSS as the optional third argument: it goes into the host, not the guest sandbox.

The lockfile pins the published Libre UI release. React and the compressed QuickJS worker are bundled locally. No CDN or host grants are needed at runtime. The widget needs a modern browser with `DecompressionStream`, WebAssembly and blob workers. Pi limits a widget to 2 MiB.
