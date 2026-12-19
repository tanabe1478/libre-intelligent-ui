import { QuickJS } from 'quickjs-wasi';
import { limit, parseView, type Event } from './index.js';

// Only evaluated inside QuickJS. No imports or host functions installed.
const guest = `
'use strict';
let hooks = [], callbacks = [], cursor = 0;
function useState(initial) {
  const slot = cursor++;
  if (slot >= hooks.length) hooks.push(typeof initial === 'function' ? initial() : initial);
  return [hooks[slot], next => { hooks[slot] = typeof next === 'function' ? next(hooks[slot]) : next; }];
}
function h(kind, props, ...parts) {
  const p = props || {};
  const children = parts.flat(Infinity).filter(c => c != null && typeof c !== 'boolean');
  if (['box','row','grid','card'].includes(kind)) {
    return {kind, children: children.map(c => typeof c === 'object' ? c : {kind:'text',label:String(c)})};
  }
  const handler = kind === 'button' ? p.onClick : p.onChange;
  const id = typeof handler === 'function' ? callbacks.push(handler) - 1 : undefined;
  return {kind, id, label:p.label ?? children.join(''), checked:p.checked, min:p.min ?? 0,
    max:p.max ?? 100, step:p.step ?? 1, value:p.value, options:p.options, labels:p.labels,
    values:p.values, columns:p.columns, rows:p.rows};
}
function draw(event) {
  if (event) callbacks[event.id](event.value);
  cursor = 0;
  callbacks = [];
  const tree = App();
  return JSON.stringify([JSON.stringify(tree), JSON.stringify(hooks)]);
}
`;

export async function instantiate(wasm: WebAssembly.Module, code: string, state = '[]') {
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
  try {
    const initial = run(`${guest}\nhooks=JSON.parse(${JSON.stringify(state)});\n${code}\n;draw()`);
    return { initial, send: (event: Event) => run(`draw(${JSON.stringify(event)})`), close: () => vm.dispose() };
  } catch (error) { vm.dispose(); throw error; }
}
