export { describeGrants, type Grants } from './capabilities.js';
export const limit = { source: 16000, output: 48000, text: 4000, state: 16000, nodes: 160, depth: 12 } as const;
// Feed only top-level fenced blocks identified by the host Markdown parser.
export function readFence(block: string, streaming = false, languages = ['libre-ui', 'libre-md']) {
  const start = /^```([a-z][a-z0-9-]*)[ \t]*\r?\n/.exec(block);
  if (!start || !languages.includes(start[1])) return;
  const format = start[1] === 'libre-md' ? { format: 'document' as const } : {};
  const body = block.slice(start[0].length);
  const closing = /^ {0,3}```[ \t]*\r?$/m.exec(body);
  if (closing) {
    if (body.slice(closing.index + closing[0].length).trim()) return;
    return { ...format, source: body.slice(0, closing.index).replace(/\r?\n$/, ''), streaming: false };
  }
  if (streaming) return { ...format, source: body.replace(/\r?\n {0,3}`{0,2}$/, ''), streaming: true };
}

export const catalog = {
  box: 'vertical stack', row: 'wrapping row', grid: 'responsive columns', card: 'bordered group',
  text: 'plain text', title: 'heading', badge: 'short status', metric: 'large number', caption: 'secondary text',
  divider: 'separator', code: 'plain code sample', toggle: 'checked onChange(boolean)',
  action: 'host-granted name only', resource: 'host-granted name only',
  button: 'onClick()', checkbox: 'checked onChange(boolean)', slider: 'min max step value onChange(number)',
  select: 'options={arrayOfStrings} value onChange(string)', progress: 'value max',
  sankey: 'rows={weighted paths: 2–4 nonempty stage names then a nonnegative number, same length, up to 50 rows; same names merge per stage}',
  bars: 'labels={strings} values={nonnegativeNumbers}', table: 'columns={strings} rows={arrayOfArraysOfStringsOrNumbers}',
};
const labeling = 'Give button, checkbox, toggle, slider, select, progress, bars, sankey and table a nonempty plain text label in the user’s language between the tags. Do not self-close them. Examples: <progress value={1} max={3}>Completed</progress>, <bars labels={["A"]} values={[5]}>Cost</bars>, <sankey rows={[["Income","Rent",60],["Income","Other",40]]}>Budget</sankey>, <table columns={["Name"]} rows={[["Ana"]]}>Members</table>.';
export function instructions(fence = 'libre-ui') {
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(fence)) throw Error('Invalid fence');
  return `Use ordinary Markdown for simple answers. For comparisons, checklists or what-if questions where interaction helps, first give a useful text summary, then an automatically displayed fenced ${fence} block. No installation instructions. Write synchronous JS function App() returning one lowercase JSX tree. Define logic before return, useState(JSON value) in fixed order, stable key={item.id} for dynamic siblings, units and sensible defaults. ${labeling} No imports, secrets, tools, network, DOM, HTML, style, approvals or external actions. State is temporary. Only these components:\n${Object.entries(catalog).filter(([name]) => !['action','resource'].includes(name)).map(([k,v]) => `${k}: ${v}`).join('; ')}.\n\`\`\`${fence}\nfunction App(){const [n,set]=useState(2);return <box><slider min={1} max={10} value={n} onChange={set}>People</slider><metric>{n*5} USD</metric></box>}\n\`\`\``;
}
export function documentInstructions() {
  return `Prefer short Markdown. For prose interleaved with local interactive controls, use one fenced libre-md block. Inside it write one Markdown heading, paragraph, list item or JSX tree per line; put each state declaration before its first use in a closed ~~~ui-script block. Share useState in fixed order. No imports, HTML, external actions or network. Give changing siblings stable keys. ${labeling} Only use ${Object.keys(catalog).filter(k => !['action','resource'].includes(k)).join(', ')}. Example:\n\`\`\`libre-md\n## Estimated cost\n~~~ui-script\nconst [n,set]=useState(2);\n~~~\n<slider value={n} onChange={set}>People</slider>\n<metric>{n*5} USD</metric>\n---\n- Each ticket costs $5.\n\`\`\``;
}
export type Event = { id: number; value?: string | boolean | number };
export type View = { key?: string } & (
  | { kind: 'box'|'row'|'card'|'grid'; children: View[] }
  | { kind: 'text'|'title'|'caption'|'metric'|'badge'|'code'; label: string }
  | { kind: 'divider' }
  | { kind: 'action'|'resource'; name: string }
  | { kind: 'progress'; label: string; value: number; max: number }
  | { kind: 'button'; label: string; id: number }
  | { kind: 'checkbox'|'toggle'; label: string; id: number; checked: boolean }
  | { kind: 'slider'; label: string; id: number; value: number; min: number; max: number; step: number }
  | { kind: 'select'; label: string; id: number; options: string[]; value: string }
  | { kind: 'sankey'; label: string; rows: [...string[], number][] }
  | { kind: 'bars'; label: string; labels: string[]; values: number[] }
  | { kind: 'table'; label: string; columns: string[]; rows: string[][] });

function assert(ok: unknown): asserts ok { if (!ok) throw Error('Invalid UI'); }
function number(x: unknown): number { assert(typeof x === 'number' && Number.isFinite(x)); return x; }
function text(x: unknown): string { assert(typeof x === 'string' && x.length <= limit.text); return x; }
function list(x: unknown, max = 50): unknown[] { assert(Array.isArray(x) && x.length && x.length <= max); return x; }
/** Rebuild the allowlisted tree. Never spread input properties into host elements. */
export function parseView(json: string): View {
  assert(typeof json === 'string' && json.length <= limit.output);
  let budget: number = limit.nodes;
  function read(raw: unknown, depth: number): View {
    assert(raw && typeof raw === 'object' && --budget >= 0 && depth <= limit.depth);
    const p = raw as Record<string, unknown>;
    const view = attributes(p, depth);
    if (p.key !== undefined) {
      const key = text(p.key);
      assert(key.length > 0 && key.length <= 80);
      view.key = key;
    }
    return view;
  }
  function attributes(p: Record<string, unknown>, depth: number): View {
    const kind = p.kind;
    if (kind === 'box' || kind === 'row' || kind === 'card' || kind === 'grid') {
      assert(Array.isArray(p.children));
      const children = p.children.map(x => read(x, depth + 1));
      const keys = children.flatMap(child => child.key === undefined ? [] : [child.key]);
      assert(new Set(keys).size === keys.length);
      return { kind, children };
    }
    if (kind === 'divider') return { kind };
    if (kind === 'resource' || kind === 'action') {
      const name = text(p.name);
      assert(/^[a-z][a-z0-9_-]{0,39}$/.test(name));
      return { kind, name };
    }
    const label = text(p.label);
    if (kind === 'code' || kind === 'text' || kind === 'title' || kind === 'caption' || kind === 'badge' || kind === 'metric') return { kind, label };
    assert(label.trim());
    if (kind === 'sankey') {
      let width = 0, total = 0;
      const rows = list(p.rows).map((row): [...string[], number] => {
        assert(Array.isArray(row) && row.length >= 3 && row.length <= 5);
        width ||= row.length;
        assert(row.length === width);
        const weight = number(row.at(-1));
        total += weight;
        assert(weight >= 0 && Number.isFinite(total));
        const path = row.slice(0, -1).map(x => text(x).trim());
        assert(path.every(name => name.length && name.length <= 80));
        return [...path, weight];
      });
      return { kind, label, rows };
    }
    if (kind === 'table') {
      const columns = list(p.columns, 10).map(text);
      const rows = list(p.rows).map(row => {
        assert(Array.isArray(row) && row.length === columns.length);
        return row.map(x => typeof x === 'number' ? String(number(x)) : text(x));
      });
      return { kind, label, columns, rows };
    }
    if (kind === 'bars') {
      const labels = list(p.labels).map(text), values = list(p.values).map(number);
      assert(labels.length === values.length && values.every(x => x >= 0));
      return { kind, label, labels, values };
    }
    if (kind === 'progress') {
      const value = number(p.value), max = number(p.max);
      assert(max > 0 && value >= 0 && value <= max);
      return { kind, label, value, max };
    }
    const id = number(p.id);
    assert(Number.isInteger(id) && id >= 0 && id < limit.nodes);
    if (kind === 'button') return { kind, label, id };
    if (kind === 'checkbox' || kind === 'toggle') { assert(typeof p.checked === 'boolean'); return { kind, label, id, checked: p.checked }; }
    if (kind === 'select') {
      const options = list(p.options).map(text), value = text(p.value);
      assert(options.includes(value));
      return { kind, label, id, options, value };
    }
    assert(kind === 'slider');
    const min = number(p.min), max = number(p.max), step = number(p.step), value = number(p.value);
    assert(step > 0 && min < max && min <= value && value <= max);
    return { kind, label, id, min, max, step, value };
  }
  return read(JSON.parse(json), 0);
}
