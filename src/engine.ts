import { QuickJS } from 'quickjs-wasi';
import { limit, parseView, type Event } from './index.js';

// Only evaluated inside QuickJS. No imports or host functions installed.
const guest = (ja: boolean) => `
'use strict';
let current, staged;
function prepare(create, saved) {
let hooks = JSON.parse(saved), callbacks = [], cursor = 0;
function useState(initial) {
  const slot = cursor++;
  if (slot >= hooks.length) hooks.push(typeof initial === 'function' ? initial() : initial);
  return [hooks[slot], next => { hooks[slot] = typeof next === 'function' ? next(hooks[slot]) : next; }];
}
function h(kind, props, ...parts) {
  const p = props || {};
  const key = p.key == null ? undefined : String(p.key);
  const children = parts.flat(Infinity).filter(c => c != null && typeof c !== 'boolean');
  if (['box','row','grid','card'].includes(kind)) {
    return {kind, key, children: children.map(c => typeof c === 'object' ? c : {kind:'text',label:String(c)})};
  }
  // Supply captions only for passive displays. Never invent a control's intent.
  let label = p.label ?? children.join('');
  if (typeof label === 'string' && label.length <= ${limit.text} && !label.trim()) {
    if (kind === 'progress') label = '${ja ? '進捗' : 'Progress'}';
    if (kind === 'sankey') label = '${ja ? '流れと割合' : 'Flow shares'}';
    if (kind === 'bars') label = '${ja ? '項目別の比較' : 'Comparison'}';
    if (kind === 'table') label = '${ja ? 'データ一覧' : 'Data'}';
  }
  const handler = kind === 'button' ? p.onClick : p.onChange;
  const id = typeof handler === 'function' ? callbacks.push(handler) - 1 : undefined;
  return {kind, key, id, name:p.name, label, checked:p.checked, min:p.min ?? 0,
    max:p.max ?? 100, step:p.step ?? 1, value:p.value, options:p.options, labels:p.labels,
    values:p.values, columns:p.columns, rows:p.rows};
}
const App = create(h, useState);
function draw(event) {
  if (event) callbacks[event.id](event.value);
  cursor = 0;
  callbacks = [];
  const tree = App();
  return JSON.stringify([JSON.stringify(tree), JSON.stringify(hooks)]);
}
staged = draw;
return draw();
}
`;

export async function createEngine(wasm: WebAssembly.Module, locale: 'en'|'ja' = 'en') {
  let deadline = Infinity;
  const vm = await QuickJS.create({ wasm, memoryLimit: 8 * 1024 * 1024, maxStackSize: 262144,
    interruptHandler: () => performance.now() >= deadline });
  function run(script: string) {
    deadline = performance.now() + 100;
    const result = vm.evalCode(script);
    try {
      if (!result.isString) throw Error('No result');
      const payload = result.toString();
      if (payload.length > 140000) throw Error('Oversized update');
      const pair = JSON.parse(payload);
      if (!Array.isArray(pair) || typeof pair[1] !== 'string' || pair[1].length > limit.state || !Array.isArray(JSON.parse(pair[1]))) throw Error('Bad state');
      parseView(pair[0]);
      return { json: pair[0] as string, state: pair[1] as string };
    } finally { result.dispose(); }
  }
  vm.evalCode(guest(locale === 'ja')).dispose();
  return {
    install(code: string, state = '[]') {
      if (state.length > limit.state || !Array.isArray(JSON.parse(state))) throw Error('Invalid state');
      const result = run(`prepare(function(h,useState){'use strict';\n${code}\n;return App;},${JSON.stringify(state)})`);
      // The previous closures remain active until the new tree passes validation.
      vm.evalCode('current = staged; staged = undefined;').dispose();
      return result;
    },
    send: (event: Event) => run(`current(${JSON.stringify(event)})`),
    close: () => vm.dispose(),
  };
}

export async function instantiate(wasm: WebAssembly.Module, code: string, state = '[]') {
  const engine = await createEngine(wasm);
  try { return { ...engine, initial: engine.install(code,state) }; }
  catch (error) { engine.close(); throw error; }
}
