---
name: libre-ui
description: Use for Libre Intelligent UI, interactive explanations, what-if simulations, calculators and slider-driven diagrams in Pi Roam (動かせる解説、スライダー、シミュレーター、対話型の図解). Creates a local Libre UI widget beside chat.
---

Use the installed 0.2.1 renderer in this directory. Give a short explanation and show a functioning Pi HTML widget. Markdown fences alone do not render in chat. For the autoscaling example see autoscale.jsx and autoscale.css. For a new example write a UTF-8 file e.g. example.jsx in the session folder, optionally a trusted local theme.css targeting .liui classes. Never inject user-provided raw CSS or script into the host. State is temporary, no external actions. Use the guest syntax below; .md files instead select Libre document mode.

Run via bash in the session folder (use fresh output names):

    node "$HOME/.config/pi/skills/libre-ui/build.mjs" example.jsx example.html [optional-theme.css]

The printed number is the chunk count N. Use codemode with that number (replace N and the name), not a single truncated read:

    let html='';for(let i=0;i<N;i++) html+=await tools.read({path:'example.html.'+i});
    const {widget}=await tools.pi__html_widgets__widget__make({name:'Example',html});
    text(widget);text(await tools.pi__things__workspace__open({thing:widget}));

Verify rendered main.innerText with widget frames/run if available. Remove only the temporary numbered chunks you created. Use the build script's classic worker for the sandbox. No CDN or network needed. Below is the upstream guest syntax guide; ignore its advice about emitting a fenced block, supply just the function to the builder.

Use ordinary Markdown for simple answers. For comparisons, checklists or what-if questions where interaction helps, first give a useful text summary, then an automatically displayed fenced libre-ui block. No installation instructions. Write synchronous JS function App() returning one lowercase JSX tree. Define logic before return, useState(JSON value) in fixed order, stable key={item.id} for dynamic siblings, units and sensible defaults. Give button, checkbox, toggle, slider, select, progress, bars and table a nonempty plain text label in the user’s language between the tags. Do not self-close them. Examples: <progress value={1} max={3}>Completed</progress>, <bars labels={["A"]} values={[5]}>Cost</bars>, <table columns={["Name"]} rows={[["Ana"]]}>Members</table>. No imports, secrets, tools, network, DOM, HTML, style, approvals or external actions. State is temporary. Only these components:
box: vertical stack; row: wrapping row; grid: responsive columns; card: bordered group; text: plain text; title: heading; badge: short status; metric: large number; caption: secondary text; divider: separator; code: plain code sample; toggle: checked onChange(boolean); button: onClick(); checkbox: checked onChange(boolean); slider: min max step value onChange(number); select: options={arrayOfStrings} value onChange(string); progress: value max; bars: labels={strings} values={nonnegativeNumbers}; table: columns={strings} rows={arrayOfArraysOfStringsOrNumbers}.
```libre-ui
function App(){const [n,set]=useState(2);return <box><slider min={1} max={10} value={n} onChange={set}>People</slider><metric>{n*5} USD</metric></box>}
```
