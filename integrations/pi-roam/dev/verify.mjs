// Edge of the test: mock the host's component registry, not the plugin or its HTTP route.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import fs from "node:fs";
import assert from "node:assert/strict";
const origin = process.env.PI_ORIGIN || "http://127.0.0.1:8799";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
  throw Error("Local Pi only");
const web = fs
  .readFileSync("../web.tsx", "utf8")
  .replace(/^import .*@earendil-works.*$/gm, "")
  .replace(/export default defineFacet[\s\S]*$/, "");
const bundle = await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client';${web}
const root=createRoot(document.getElementById('test'));
window.draw=(key,markdown)=>root.render(<Foot answer={{key,markdown}} BuiltIn={()=> <div>Built-in footer</div>}/>);`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  alias: {},
  plugins: [
    {
      name: "parse",
      setup(b) {
        b.onResolve({ filter: /^\.\/parse\.ts$/ }, () => ({
          path: process.cwd() + "/../parse.ts",
        }));
      },
    },
  ],
  write: false,
  bundle: true,
  jsx: "automatic",
  minify: true,
});
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 660, height: 850 } });
  p.setDefaultTimeout(6500);
  // Replace only the root document in this isolated browser. Keep real response headers.
  await p.route(origin + "/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: '<!doctype html><meta charset=utf-8><div id="test"></div>',
    });
  });
  await p.goto(origin + "/");
  await p.evaluate(bundle.outputFiles[0].text);
  fs.mkdirSync("screenshots", { recursive: true });
  for (const [kind, s, sel] of [
    [
      "mermaid",
      `flowchart TD
A[あなた] --> B[Pi Roam]
B --> C[AIモデル]
B --> D[ツール]
D --> E[ファイル操作]
D --> F[図解]`,
      "svg",
    ],
    [
      "chart",
      '{"type":"bar","values":[30,45],"labels":["4月","5月"],"unit":"万円"}',
      "canvas",
    ],
    [
      "ui",
      "function App(){const [n,set]=useState(1);return <box><metric>{n}</metric><button onClick={()=>set(n+1)}>増やす</button></box>}",
      "button",
    ],
  ]) {
    await p.evaluate(
      ([kind, s]) => window.draw(kind, `説明\n\n[pi-${kind}]: # '${s}'`),
      [kind, s],
    );
    const f = p.frameLocator("iframe");
    await f
      .locator("main " + sel)
      .first()
      .waitFor();
    if (kind === "ui") {
      await f.getByText("増やす", { exact: true }).click();
      await f.getByText("2", { exact: true }).waitFor();
    }
    await p.getByText("Built-in footer").waitFor();
    await p.waitForTimeout(950);
    assert.equal(await p.locator("small").count(), 0);
    await p
      .locator("details")
      .screenshot({ path: "screenshots/" + kind + ".png" });
    console.log(kind, "ok");
  }
  await p.evaluate(() => window.draw("plain", "plain text"));
  await p.locator("iframe").waitFor({ state: "detached" });
} finally {
  await b.close();
}
