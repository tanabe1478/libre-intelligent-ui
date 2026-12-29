// Run with path to installed Libre UI skill as first argument.
import fs from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
const skill = resolve(process.argv[2]);
const req = createRequire(resolve(skill, "package.json"));
const asset = (name) =>
  fs.readFileSync(req.resolve("libre-intelligent-ui/" + name));
const { build } = req("esbuild");
const result = await build({
  entryPoints: ["host.mjs"],
  alias: {
    "libre-intelligent-ui/react": req.resolve("libre-intelligent-ui/react"),
    react: resolve(skill, "node_modules", "react"),
    "react-dom/client": req.resolve("react-dom/client"),
  },
  bundle: true,
  write: false,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  supported: { "inline-script": false },
  logLevel: "silent",
});
const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${asset("style.css")}
body{margin:0;font:14px/1.6 system-ui,sans-serif;color:#212527;background:transparent}main{display:flow-root}.liui{margin:6px 0;--line:#dfe4e6}.liui-top{font-size:12px;color:#677274}.liui>div:not(.liui-top){max-height:none;overflow:visible}html.dark{color-scheme:dark}html.dark body{color:#eef1f4;--liui-accent:#68ccb7}html.dark .liui{--line:#465058}html.dark .liui-top{color:#b4bfc6}.liui label input[type=range]{min-width:80px}</style><main></main><script type="text/plain" id="worker">${gzipSync(asset("worker.js")).toString("base64")}</script><script>${result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script></html>`;
fs.writeFileSync(
  "frame.ts",
  "export const body=" + JSON.stringify(html) + ";\n",
);
