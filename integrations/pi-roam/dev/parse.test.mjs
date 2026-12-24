import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../parse.ts";
for (const k of ["ui", "chart", "mermaid"])
  test(k, () =>
    assert.deepEqual(parse(`本文\n\n[pi-${k}]: # '一\n二'\n`), [k, "一\n二"]),
  );
test("reject incomplete, non-terminal, unsupported and oversized definitions", () => {
  for (const s of [
    "[pi-ui]: # 'a",
    "[pi-ui]: # 'a'\nend",
    "[pi-html]: # 'a'",
    `[pi-ui]: # '${"a".repeat(16001)}'`,
  ])
    assert.equal(parse(s), null);
});
