import { defineFacet, plugin } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
const guide = `For human-facing explanations where it helps, automatically include one visual after a concise standalone explanation (unless plain text requested). Visual Answers renders a special Markdown reference definition after completion. Append a blank line then exactly this structure (no code fences):
[pi-mermaid]: # 'flowchart TD
A[Request] --> B[Agent]
B --> C[Result]'
Use the user's language for labels. No empty lines or single quotes inside. Mermaid flowcharts or sequence diagrams only, plain labels, no links, styling, directives or HTML. For numeric comparisons use instead [pi-chart]: # '{"type":"bar","labels":["A","B"],"values":[3,5],"unit":"kg"}' (bar/line/pie). For interactive calculators use [pi-ui]: # 'function App(){const [n,set]=useState(2);return <box><metric>{n*10}</metric><slider min={1} max={10} step={1} value={n} onChange={set}>Count</slider></box>}' (Libre UI: box,row,card,title,text,metric,button onClick,slider onChange(value), no imports, actions or HTML). Never put sensitive data in a visual.`;
export default defineFacet((_, self) => {
  self.contribute(HarnessPlugins, [
    defineExtension({
      name: plugin("tanabe.visual").id("guide"),
      sections: [{ key: "visual_answers", render: () => guide }],
    }),
  ]);
});
