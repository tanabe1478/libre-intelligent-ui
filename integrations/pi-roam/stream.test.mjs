import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const js = stripTypeScriptTypes(
  readFileSync(new URL("./libre-inline/mount.ts", import.meta.url), "utf8"),
).replaceAll("export function", "function");
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (msg) => console.log(msg.text().slice(0, 220)));
  const { body } = await import("./libre-inline/frame.ts");
  await p.route("http://inline.test/x/tanabe.libre-inline/figure-v2", (r) =>
    r.fulfill({
      contentType: "text/html",
      body,
      headers: {
        "Content-Security-Policy":
          "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'; sandbox allow-scripts; frame-ancestors 'self'",
      },
    }),
  );
  await p.route("http://inline.test/test-inline", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<article data-transcript-answer="note"><div data-transcript-markdown></div></article>',
    }),
  );
  await p.goto("http://inline.test/test-inline");
  await p.addScriptTag({ content: js });
  const path = "/x/tanabe.libre-inline/figure-v2";
  p.setDefaultTimeout(4000);
  await p.evaluate((path) => {
    window.shutdown = window.observe(path);
    const root = document.querySelector("div");
    window.add = function (src) {
      const d = document.createElement("div");
      d.dataset.codeSnippet = "";
      d.innerHTML = "<pre><code></code></pre>";
      d.querySelector("code").textContent = src;
      root.append(d);
      return d.querySelector("code");
    };
    add("function App(){return 1}");
    window.a = add(
      "// libre-ui\nfunction App(){const [n,set]=useState(2);return <box><slider min={1} max={10} value={n} onChange={set}>台数</slider><metric>{n}台</metric><te",
    );
  }, path);
  const first = p.frameLocator("iframe").first();
  const metric = first.locator(".liui-metric");
  console.log("incomplete", await metric.innerText());
  await first.locator("input").press("End");
  await first.getByText("10台", { exact: true }).waitFor();
  await p.evaluate(() => {
    a.textContent += "xt>追加済み</text></box>}";
    window.c = add(
      "// libre-ui\nfunction App(){const [s,inc]=useState(1);return <box><button onClick={()=>inc(s+1)}>増加</button><metric>{s}倍</metric></box>}",
    );
  });
  await first.getByText("追加済み", { exact: true }).waitFor();
  console.log("extended", await metric.innerText());
  const second = p.frameLocator("iframe").nth(1);
  await second.locator("button").filter({ hasText: "増加" }).click();
  await second.getByText("2倍", { exact: true }).waitFor();
  await p.evaluate((path) => {
    document.querySelector("article").dataset.transcriptAnswer = "final";
    window.dispose = window.mount(
      document.querySelector("div"),
      [a, c]
        .map((e) => "```libre-ui\n" + e.textContent + "\n```")
        .join("\n説明\n"),
      path,
    );
  }, path);
  await p.waitForTimeout(400);
  console.log(
    "final",
    await metric.innerText(),
    await second.locator(".liui-metric").innerText(),
    await p.locator("iframe").count(),
  );
  if (
    (await metric.innerText()) !== "10台" ||
    (await second.locator(".liui-metric").innerText()) !== "2倍" ||
    (await p.locator("iframe").count()) !== 2
  )
    throw Error("lost state");
  await p.evaluate(() => {
    dispose();
    shutdown();
  });
  console.log("cleanup", await p.locator("iframe").count());
} finally {
  await b.close();
}
