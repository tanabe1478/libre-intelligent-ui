# Visual Answers for Pi Roam

Completed assistant answers can contain one diagram, chart or interactive control below the text. This experimental Pi Roam plugin (`tanabe.visual`) uses Mermaid, Apache ECharts and [Libre Intelligent UI](https://github.com/tanabe1478/libre-intelligent-ui). It builds from the React renderer, worker and CSS of this exact checkout. No streaming or saved control state yet.

| Mermaid | ECharts | Libre UI |
|---|---|---|
| ![Flow](docs/mermaid.png) | ![Bars](docs/chart.png) | ![Counter](docs/ui.png) |

Screenshots from the isolated answer-footer smoke test, not a signed-in chat.

## Install

Review the code first: Pi Roam plugins run trusted code. Build first (below), then add the absolute path to **integrations/pi-roam** in Plugins, not the repository root. Disable Visual Answers in Plugins to revert. Requires `pi.transcript` and `pi.harness`. Build artifacts are ignored by Git. Do not install from the unbuilt repository URL.

The worker adds a formatting guide to conversations. The web facet replaces `AnswerFoot` and includes the original footer. Another plugin replacing this same token may conflict. Append one of these Markdown reference definitions after a blank line at the end of an answer (no code fences or single quotes inside the payload):

```text
[pi-mermaid]: # 'flowchart TD
A[Request] --> B[Agent]'

[pi-chart]: # '{"type":"bar","labels":["A","B"],"values":[30,45],"unit":"kg"}'

[pi-ui]: # 'function App(){const [n,set]=useState(1);return <box><metric>{n}</metric><button onClick={()=>set(n+1)}>Add</button></box>}'
```

Use plain flowcharts or sequence diagrams, bar/line/pie charts, or a synchronous Libre UI App. Avoid sensitive data: source remains in the answer. The public renderer endpoint `/x/tanabe.visual/render/:kind` serves fixed library code without conversation data. The parent passes the payload to a sandboxed iframe by postMessage. No remote assets, host actions or storage grants. Treat model output as untrusted; not audited for hostile deployments.

## Develop

Run from the repository root using Node 24 and npm:

```sh
npm ci --ignore-scripts
npm ci --prefix integrations/pi-roam/dev --ignore-scripts
npm run build:pi-roam
npm run test:pi-roam
```

Edit the shared renderer in `src/` or the integration here. Repeat `npm run build:pi-roam` and apply changes in Pi Roam. The integration uses the root build directly, not a published Libre UI package. Chart dependencies stay in `dev/` and are not needed for ordinary Libre UI consumers. Generated `assets.ts` and `NOTICES.md` must stay with a deployed plugin. Run `npm test` at the root for core regressions.

With local Chrome and Pi running, `PI_ORIGIN=http://127.0.0.1:8799 npm --prefix integrations/pi-roam/dev run smoke` mounts the footer with a stub registry in a fresh browser context, retaining real page security headers and renderer routes. Tests three outputs, a button click and plain text. Check `dev/screenshots/` and verify a signed-in conversation separately.
