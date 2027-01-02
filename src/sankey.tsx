import { useState } from 'react';
import type { View } from './index.js';

type Chart = Extract<View, { kind: 'sankey' }>;
type Item = { key: string; name: string; value: number; paths: number[]; color: string };
type Node = Item & { stage: number; x: number; y: number; height: number; incoming: number; outgoing: number };
type Band = Item & { from: Node; to: Node };
const palette = ['#4698d2', '#e39749', '#40af88', '#d66e78', '#8c85d3', '#2aa7b3', '#c17bad', '#93aa52'];
const percent = (n: number) => (n > 0 && n < 0.0005 ? '<0.1%' : `${(n * 100).toFixed(1)}%`);

// Aggregate adjacent pairs, retaining the original paths for selection across merges.
function layout(rows: Chart['rows']) {
  const count = rows[0].length - 1;
  const stages = Array.from({ length: count }, () => new Map<string, Node>());
  const bands = new Map<string, Band>();
  let total = 0;
  rows.forEach((row, index) => {
    const value = Number(row[count]);
    if (!value) return;
    total += value;
    let prev: Node | undefined;
    for (let stage = 0; stage < count; stage++) {
      const name = String(row[stage]),
        col = stages[stage];
      let node = col.get(name);
      if (!node) {
        node = {
          key: JSON.stringify([stage, name]),
          name,
          stage,
          color: palette[col.size % palette.length],
          paths: [],
          value: 0,
          x: 0,
          y: 0,
          height: 0,
          incoming: 0,
          outgoing: 0,
        };
        col.set(name, node);
      }
      node.value += value;
      node.paths.push(index);
      if (prev) {
        const key = JSON.stringify([prev.key, node.key]);
        let band = bands.get(key);
        if (!band) {
          band = {
            key,
            from: prev,
            to: node,
            name: `${prev.name} → ${name}`,
            value: 0,
            paths: [],
            color: node.color,
          };
          bands.set(key, band);
        }
        band.value += value;
        band.paths.push(index);
      }
      prev = node;
    }
  });
  const columns = stages.map((col) => Array.from(col.values()));
  const hub = count === 4 && columns[1].length === 1;
  const xs = count === 2 ? [23, 71] : count === 3 ? [20, 59, 71] : hub ? [19, 25, 60, 71] : [18, 39, 61, 72];
  const height = Math.max(216, Math.max(...columns.map((c) => c.length)) * 46 + 50);
  // One common scale keeps the same amount equally thick across all stages.
  // Reserve a separate label slot even for very small flows.
  const slot = (n: Node, scale: number) => Math.max(40, (n.value / total) * scale + 8);
  let low = 0,
    high = height - 8;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (columns.every((col) => col.reduce((sum, n) => sum + slot(n, mid), 0) <= height)) low = mid;
    else high = mid;
  }
  columns.forEach((col, i) => {
    let top = (height - col.reduce((sum, n) => sum + slot(n, low), 0)) / 2;
    for (const n of col) {
      n.x = xs[i];
      n.height = (n.value / total) * low;
      n.y = top + (slot(n, low) - n.height) / 2;
      top += slot(n, low);
      if (hub && i === 1) n.color = '#93a9bf';
    }
  });
  const links = [...bands.values()]
    .sort((a, b) => a.from.y - b.from.y || a.to.y - b.to.y)
    .map((b) => {
      const { from: f, to: t } = b,
        x = f.x,
        z = t.x,
        mid = (x + z) / 2;
      const a = f.y + f.outgoing,
        c = t.y + t.incoming,
        h = (b.value / total) * low;
      f.outgoing += h;
      t.incoming += h;
      const d = `M${x} ${a} C${mid} ${a} ${mid} ${c} ${z} ${c} v${h} C${mid} ${c + h} ${mid} ${a + h} ${x} ${a + h}Z`;
      return { ...b, color: hub && t.stage === 1 ? f.color : t.color, d };
    });
  return { nodes: columns.flat(), links, total, height, hub, xs };
}

export function Sankey({ view }: { view: Chart }) {
  const { nodes, links, total, height, hub, xs } = layout(view.rows);
  const [key, setKey] = useState('');
  const active: Item | undefined = nodes.find((n) => n.key === key) ?? links.find((b) => b.key === key);
  const select = (item: Item) => setKey(active === item ? '' : item.key);
  const related = (item: Item) => !active || item.paths.some((i) => active.paths.includes(i));
  const describe = (item: Item) =>
    `${item.name} · ${item.value.toLocaleString(undefined, { maximumSignificantDigits: 8 })} · ${percent(item.value / total)}`;
  return (
    <figure className="liui-sankey">
      <figcaption>{view.label}</figcaption>
      <div className="liui-flow-readout" role="status">
        {active
          ? describe(active)
          : `Σ ${total.toLocaleString(undefined, { maximumSignificantDigits: 8 })} · ${total ? '100%' : '—'}`}
      </div>
      {total > 0 && (
        <div className="liui-flow-wrap">
          <div
            className="liui-flow"
            style={{
              height,
              marginTop: hub ? Math.max(0, 40 - Math.min(nodes[0].y, nodes.find((n) => n.stage === 1)!.y)) : 0,
            }}
          >
            <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-label={view.label}>
              {links.map((b) => (
                <path
                  key={b.key}
                  d={b.d}
                  fill={b.color}
                  opacity={active === b ? 0.92 : related(b) ? 0.46 : 0.09}
                  tabIndex={0}
                  role="button"
                  aria-label={describe(b)}
                  aria-pressed={active === b}
                  onClick={() => select(b)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      select(b);
                    }
                  }}
                >
                  <title>{describe(b)}</title>
                </path>
              ))}
            </svg>
            {nodes.map((n) => {
              const last = n.stage === xs.length - 1,
                above = hub && n.stage === 1;
              const width = last ? 100 - n.x : n.x - (xs[n.stage - 1] ?? 0);
              return (
                <div key={n.key} style={{ opacity: related(n) ? 1 : 0.36 }}>
                  <span
                    className="liui-flow-mark"
                    style={{ left: n.x + '%', top: n.y, height: Math.max(2, n.height), background: n.color }}
                    onClick={() => select(n)}
                  />
                  <button
                    type="button"
                    aria-label={describe(n)}
                    title={describe(n)}
                    aria-pressed={active === n}
                    onClick={() => select(n)}
                    style={{
                      left: n.x + '%',
                      transform: above ? 'translateX(-50%)' : last ? undefined : 'translateX(-100%)',
                      width: 'max-content',
                      maxWidth: (above ? 20 : width) + '%',
                      top: above ? Math.min(n.y, nodes[0].y) - 39 : n.y + n.height / 2 - 19,
                      textAlign: above ? 'center' : last ? 'left' : 'right',
                      paddingLeft: last ? 9 : 2,
                      paddingRight: last || above ? 2 : 9,
                    }}
                  >
                    <b>{n.name}</b>
                    <span>{percent(n.value / total)}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </figure>
  );
}
