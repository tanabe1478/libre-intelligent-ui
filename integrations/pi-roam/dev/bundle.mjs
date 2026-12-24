import fs from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
const read = (p) => fs.readFileSync(p, "utf8");
const out = (
  await build({
    entryPoints: ["render.jsx"],
    bundle: true,
    format: "iife",
    minify: true,
    write: false,
    define: { "import.meta.url": '"about:blank"' },
    plugins: [
      {
        name: "worker",
        setup(b) {
          b.onLoad({ filter: /worker\.js$/ }, (a) => ({
            contents: read(a.path),
            loader: "text",
          }));
        },
      },
    ],
  })
).outputFiles[0].text;
const scripts = {
  ui: out,
  mermaid: read("node_modules/mermaid/dist/mermaid.min.js"),
  chart: read("node_modules/echarts/dist/echarts.min.js"),
};
fs.writeFileSync(
  "../assets.ts",
  "export const css=" +
    JSON.stringify(read("../../../dist/style.css")) +
    ";export const assets=" +
    JSON.stringify(
      Object.fromEntries(
        Object.entries(scripts).map(([k, v]) => [
          k,
          gzipSync(v).toString("base64"),
        ]),
      ),
    ),
);
const rootFiles = ["LICENSE", "NOTICE.md", "docs/QuickJS-LICENSE", "dist/THIRD_PARTY.md",
  "node_modules/react/LICENSE", "node_modules/react-dom/LICENSE", "node_modules/scheduler/LICENSE"];
const notices = [
  ...rootFiles.map(n => [n, read("../../../" + n)]),
  ...["mermaid", "echarts", "zrender"].map(n => [n, read(`node_modules/${n}/LICENSE`)]),
];
fs.writeFileSync("../NOTICES.md", notices.map(([name, text]) => `## ${name}\n\n${text}\n`).join("\n"));
