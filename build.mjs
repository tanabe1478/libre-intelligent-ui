import { build } from 'esbuild';
import { readFile, copyFile, writeFile } from 'node:fs/promises';
const binary = await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm')));
const bundle = await build({ entryPoints: ['src/worker.ts'], bundle: true, platform: 'browser', format: 'iife', minify: true,
  metafile: true, outfile: 'dist/worker.js', define: { WASM_BASE64: JSON.stringify(binary.toString('base64')) } });
await copyFile('src/style.css', 'dist/style.css');
await writeFile('dist/style.css.d.ts', 'export {};\n');
const deps = new Set([...Object.keys(bundle.metafile.inputs).map(file => file.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean)]);
let notices = '';
for (const dep of [...deps].sort()) {
  const dir = `node_modules/${dep}`;
  const { readdir } = await import('node:fs/promises');
  const file = (await readdir(dir)).find(name => /^licen[cs]e(\.|$)/i.test(name));
  if (!file) throw Error(`Missing license: ${dep}`);
  notices += `\n## ${dep}\n\n` + await readFile(`${dir}/${file}`, 'utf8') + '\n';
}
await writeFile('dist/THIRD_PARTY.md', notices);
