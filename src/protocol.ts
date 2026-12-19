import { limit, parseView, type View, type Event } from './index.js';

export const version = 1;
export type Program = { version: 1; code: string; streaming: boolean };
export type Input = { revision: number; target: string; value?: Event['value'] };
export type Frame = { revision: number; view: View };
export type Patch =
  | { op: 'set'; target: string; view: View }
  | { op: 'order'; target: string; children: string[] };
export type Update = { version: 1; base: number; revision: number; patches: Patch[] };

// JSON Pointer escaping keeps arbitrary sibling keys distinct from positions.
export function childId(parent: string, node: View, index: number) {
  const key = node.key === undefined ? `#${index}` : '$' + node.key.replaceAll('~', '~0').replaceAll('/', '~1');
  return `${parent}/${key}`;
}
export function indexTree(root: View) {
  const nodes = new Map<string, View>();
  function visit(node: View, path: string) {
    nodes.set(path, node);
    if ('children' in node) node.children.forEach((child,i) => visit(child,childId(path,child,i)));
  }
  visit(root, 'root');
  return nodes;
}

/** A set carries a complete new subtree. An order reuses, moves or removes siblings. */
export function reconcile(old: Frame | undefined, view: View): Update {
  const patches: Patch[] = [];
  function diff(before: View | undefined, after: View, target: string) {
    if (before && before.kind === after.kind && before.key === after.key && 'children' in before && 'children' in after) {
      const prev = new Map(before.children.map((c,i) => [childId(target,c,i), c]));
      const children = after.children.map((c,i) => childId(target,c,i));
      if (children.length !== prev.size || [...prev.keys()].some((id,i) => children[i] !== id)) {
        patches.push({ op: 'order', target, children });
      }
      after.children.forEach((child,i) => diff(prev.get(children[i]), child, children[i]));
    } else if (JSON.stringify(before) !== JSON.stringify(after)) {
      patches.push({ op: 'set', target, view: after });
    }
  }
  diff(old?.view, view, 'root');
  const base = old?.revision ?? 0;
  return { version, base, revision: base + 1, patches };
}

/** Apply atomically, reject gaps and invalid paths, then validate the complete result. */
export function applyUpdate(frame: Frame | undefined, delta: Update): Frame {
  const base = frame?.revision ?? 0;
  if (delta.version !== version || delta.base !== base || delta.revision !== base + 1 || !Array.isArray(delta.patches) || delta.patches.length > limit.nodes) throw Error('Invalid revision');
  const prev = frame ? indexTree(frame.view) : new Map<string, View>();
  const changes = new Map<string, Patch>();
  for (const patch of delta.patches) {
    if (changes.has(patch.target) || (patch.op !== 'order' && patch.op !== 'set')) throw Error('Invalid patch');
    changes.set(patch.target,patch);
  }
  let budget: number = limit.nodes;
  function build(target: string, depth: number): View {
    if (--budget < 0 || depth > limit.depth) throw Error('Invalid tree');
    const change = changes.get(target);
    changes.delete(target);
    if (change?.op === 'set') return change.view;
    const node = prev.get(target);
    if (!node) throw Error('Missing target');
    if (!('children' in node)) {
      if (change) throw Error('Expected container');
      return node;
    }
    const order = change?.children ?? node.children.map((c,i) => childId(target,c,i));
    if (!Array.isArray(order) || order.length > limit.nodes) throw Error('Invalid order');
    const children = order.map((id,i) => {
      if (typeof id !== 'string' || !id.startsWith(target+'/')) throw Error('Bad parent');
      const child = build(id,depth+1);
      if (childId(target,child,i) !== id) throw Error('Invalid identity');
      return child;
    });
    return { ...node, children };
  }
  const result = build('root',0);
  if (changes.size) throw Error('Unreachable patch');
  return { revision: delta.revision, view: parseView(JSON.stringify(result)) };
}

// Guest callback indices are private to a single draw, never a public event address.
export function resolveInput(frame: Frame, input: Input): Event | undefined {
  if (input.revision !== frame.revision) return;
  const view = indexTree(frame.view).get(input.target);
  if (!view || !('id' in view)) return;
  const { value } = input;
  switch (view.kind) {
    case 'button': if (value !== undefined) return; break;
    case 'toggle': case 'checkbox': if (typeof value !== 'boolean') return; break;
    case 'slider': if (typeof value !== 'number' || !Number.isFinite(value) || value < view.min || value > view.max) return; break;
    case 'select': if (typeof value !== 'string' || !view.options.includes(value)) return; break;
  }
  return { id: view.id, value };
}
