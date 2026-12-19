// Exercise the actual npm tarball in an unrelated application, never src/ or a workspace link.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer, build, preview } from 'vite';
import { chromium } from 'playwright-core';

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
if (!process.argv[2]) execFileSync(process.execPath,[process.env.npm_execpath,'pack','--silent'],{stdio:'inherit'});
const tarball = resolve(process.argv[2] ?? `${pkg.name}-${pkg.version}.tgz`);
const app = await mkdtemp(join(tmpdir(), 'libre-consumer-'));
const run = (...args) => execFileSync(process.execPath, args, { cwd: app, stdio: 'inherit' });
const npm = (...args) => run(process.env.npm_execpath, 'install', '--no-fund', '--no-audit', '--ignore-scripts', ...args);
let browser;
try {
  await writeFile(join(app,'package.json'), JSON.stringify({ private:true, type:'module' }));
  await writeFile(join(app,'index.html'), '<!doctype html><html lang="en"><title>Package test</title><div id="root"></div><script type="module" src="/main.tsx"></script></html>');
  npm(tarball);
  run('--input-type=module', '-e', `
    import { createRequire } from 'node:module';
    import { strict as assert } from 'node:assert';
    import { readFence } from 'libre-intelligent-ui';
    import { createCompiler } from 'libre-intelligent-ui/compiler';
    import { applyUpdate } from 'libre-intelligent-ui/protocol';
    import { createRuntime } from 'libre-intelligent-ui/runtime';
    import { readFile } from 'node:fs/promises';
    assert.throws(() => createRequire(import.meta.url).resolve('react'));
    const program = createCompiler('document').push('## Hello', true);
    const wasm = await WebAssembly.compile(await readFile(new URL(import.meta.resolve('quickjs-wasi/quickjs.wasm'))));
    const vm = await createRuntime(wasm);
    assert.equal(applyUpdate(undefined,vm.install(program).delta).view.children[0].label, 'Hello');
    vm.close();
  `);
  const lock = JSON.parse(await readFile('package-lock.json','utf8'));
  npm(...['react','react-dom','@types/react','@types/react-dom','typescript'].map(id=>`${id}@${lock.packages['node_modules/'+id].version}`));
  const installed = join(app, 'node_modules', pkg.name);
  const metadata = JSON.parse(await readFile(join(installed,'package.json'),'utf8'));
  assert.equal(metadata.name, pkg.name);
  assert.equal(metadata.version, pkg.version);
  await cp(join(installed,'examples/counter.tsx'),join(app,'main.tsx'));
  const require = createRequire(join(app,'package.json'));
  run(require.resolve('typescript/bin/tsc'), '--noEmit', '--strict', '--noUncheckedSideEffectImports', '--target','es2022','--module','esnext','--moduleResolution','bundler','--jsx','react-jsx','main.tsx');
  browser = await chromium.launch({ channel:process.env.BROWSER_CHANNEL || 'chrome', headless:true });
  for (const dev of [true,false]) {
    const config = { root:app, logLevel:'error', server:{host:'127.0.0.1',port:5190}, preview:{host:'127.0.0.1',port:4190} };
    if (!dev) await build(config);
    const server = dev ? await createServer(config) : await preview(config);
    try {
      if(dev) await server.listen();
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror',error=>console.error(error.message));
      page.on('response',response=>{if(response.status()>=400)console.error(response.status(),response.url())});
      await page.goto(server.resolvedUrls.local[0]);
      await page.getByRole('button',{name:'Add one'}).click();
      await page.getByText('Count: 2',{exact:true}).waitFor();
      await page.close();
      console.log(`Installed ${pkg.name}@${pkg.version}: Vite ${dev?'dev':'production'} OK`);
    } finally { await server.close(); }
  }
} finally {
  await browser?.close();
  await rm(app,{ recursive:true, force:true, maxRetries:5 });
}
