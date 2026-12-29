import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Exercise the release worker with the same messages as the widget.
globalThis.self = globalThis;
let reply;
self.postMessage = (message) => {
  reply = message;
};
await import("libre-intelligent-ui/worker.js");
async function update(data, expected) {
  reply = undefined;
  await self.onmessage({ data });
  const labels = reply.delta.patches.map((p) => p.view?.label);
  for (const label of expected) assert.ok(labels.includes(label), label);
}
await update(
  {
    source: readFileSync(new URL("./autoscale.jsx", import.meta.url), "utf8"),
    locale: "ja",
    streaming: false,
  },
  [],
);
const view = reply.delta.patches[0].view;
assert.equal(view.children[5].children[1].children[1].label, "5台");
await update({ event: { revision: 1, target: "root/#2", value: 5 } }, [
  "50件/秒",
  "10台",
  "2.50倍",
]);
await update({ event: { revision: 2, target: "root/#10" } }, [
  "100件/秒",
  "4台",
  "1.00倍",
]);
