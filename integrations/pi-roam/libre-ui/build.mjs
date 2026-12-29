import { build } from "esbuild";
import { readFileSync as read, writeFileSync as write } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
const [input, output, theme] = process.argv.slice(2);
const asset = (name) =>
  read(fileURLToPath(import.meta.resolve("libre-intelligent-ui/" + name)));
const data = JSON.stringify({
  source: read(input, "utf8"),
  format: input.endsWith(".md") ? "document" : "app",
}).replaceAll("<", "\\u003c");
const result = await build({
  entryPoints: [fileURLToPath(new URL("./host.mjs", import.meta.url))],
  bundle: true,
  write: false,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  supported: { "inline-script": false },
  logLevel: "silent",
});
const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${asset("style.css")}
body{font:14px/1.6 system-ui,sans-serif;color:#212527;background:#fff;margin:0 auto;padding:0 12px;max-width:690px}.liui>div:not(.liui-top){max-height:none;overflow:visible}.liui{--line:#dfe4e6}.liui-top{font-size:12px;color:#677274}${theme ? read(theme, "utf8") : ""}</style><main>読み込み中…</main><script type="application/json" id="guest">${data}</script><script type="text/plain" id="worker">${gzipSync(asset("worker.js")).toString("base64")}</script><script>${result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script></html>`;
if (Buffer.byteLength(html) > 2097152) throw Error("Widget too large");
write(output, html);
const chunks = html.match(/[\s\S]{1,30000}/gu);
chunks.forEach((s, i) => write(output + "." + i, s));
console.log(chunks.length);
