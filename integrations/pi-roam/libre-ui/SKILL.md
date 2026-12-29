---
name: libre-ui
description: Use for Libre Intelligent UI, interactive explanations, what-if simulations, calculators and slider-driven diagrams in Pi Roam (動かせる解説、スライダー、シミュレーター、対話型の図解). Embed one or more interactive diagrams inline between paragraphs of the final chat answer.
---

Default here: the tanabe.libre-inline Pi Roam plugin renders up to eight top-level, flush-left triple-backtick libre-ui fences in each assistant answer. Put each diagram directly after its explanation, followed by normal prose and further diagrams where useful. Each fence must contain a complete standalone function App() in the guest syntax below. Keep it concise and independently usable. Do not wrap in lists, quotes or details. No widget creation, new tab, or build tool for inline figures. For progressive rendering ALWAYS put the literal comment // libre-ui on the very first line inside every libre-ui fence, then function App() on the next line. Place interactive controls early, before slower explanations. Unmarked fences and libre-md render at completion only. State is local to each mounted figure. Use a separate widget only when requested, or when inline is unavailable and the user agrees.

Optional separate widget workflow: use the installed builder with a UTF-8 file example.jsx and optionally trusted local theme.css; do not insert untrusted CSS. See autoscale.jsx and autoscale.css.

Run via bash in the session folder (use fresh output names):

    node "$HOME/.config/pi/skills/libre-ui/build.mjs" example.jsx example.html [optional-theme.css]

The printed number is the chunk count N. Use codemode with that number (replace N and the name), not a single truncated read:

    let html='';for(let i=0;i<N;i++) html+=await tools.read({path:'example.html.'+i});
    const {widget}=await tools.pi__html_widgets__widget__make({name:'Example',html});
    text(widget);text(await tools.pi__things__workspace__open({thing:widget}));

Verify rendered main.innerText with widget frames/run if available. Remove only the temporary numbered chunks you created. Use the build script's classic worker for the sandbox. No CDN or network needed. Below is the upstream guest syntax guide; for inline answers use the fences; only for separate widgets supply just the function to the builder.

Use ordinary Markdown for simple answers. For comparisons, checklists or what-if questions where interaction helps, first give a useful text summary, then an automatically displayed fenced libre-ui block. No installation instructions. Write synchronous JS function App() returning one lowercase JSX tree. Define logic before return, useState(JSON value) in fixed order, stable key={item.id} for dynamic siblings, units and sensible defaults. Give button, checkbox, toggle, slider, select, progress, bars and table a nonempty plain text label in the user’s language between the tags. Do not self-close them. Examples: <progress value={1} max={3}>Completed</progress>, <bars labels={["A"]} values={[5]}>Cost</bars>, <table columns={["Name"]} rows={[["Ana"]]}>Members</table>. No imports, secrets, tools, network, DOM, HTML, style, approvals or external actions. State is temporary. Only these components:
box: vertical stack; row: wrapping row; grid: responsive columns; card: bordered group; text: plain text; title: heading; badge: short status; metric: large number; caption: secondary text; divider: separator; code: plain code sample; toggle: checked onChange(boolean); button: onClick(); checkbox: checked onChange(boolean); slider: min max step value onChange(number); select: options={arrayOfStrings} value onChange(string); progress: value max; bars: labels={strings} values={nonnegativeNumbers}; table: columns={strings} rows={arrayOfArraysOfStringsOrNumbers}.
```libre-ui
// libre-ui
function App(){const [n,set]=useState(2);return <box><slider min={1} max={10} value={n} onChange={set}>People</slider><metric>{n*5} USD</metric></box>}
```
