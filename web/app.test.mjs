#!/usr/bin/env node
// Checks the Grok Build Apps build in web/app/.  node web/app.mjs && node web/app.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createSite } from './server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'app');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (m) => console.log('ok   ' + m);
const walk = (d = '') => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + e.name + '/') : [d + e.name]));
const files = walk(), assets = files.filter((f) => f.startsWith('__cursor/assets/')), shipped = files.filter((f) => !assets.includes(f));

assert.equal(JSON.parse(read('cursor-app.json')).assets, '__cursor/assets');
for (const f of assets) assert.match(f, /\.(bin|mp4|m4a)$/);
const gz = zlib.gzipSync(Buffer.concat(shipped.map((f) => fs.readFileSync(path.join(ROOT, f))))).length;
assert.ok(gz < 45 * 1048576, `upload is ${gz} bytes gzipped`);
ok(`${shipped.length} files, ${(gz / 1048576).toFixed(1)} MB gzipped; ${assets.length} large assets`);

const { server } = createSite({ root: ROOT });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const realFetch = globalThis.fetch;
try {
  for (const { source, destination } of JSON.parse(read('vercel.json')).rewrites) {
    assert.equal((await realFetch(base + source, { method: 'HEAD' })).status, 200);
    assert.ok(fs.existsSync(path.join(ROOT, destination)));
    assert.ok(read(source.slice(1) + '/index.html').includes(destination));
  }
  for (const m of read('play.html').matchAll(/(?:href|src)="\.\/([^"]+)"/g)) assert.ok(fs.existsSync(path.join(ROOT, m[1])), m[1]);
  for (const f of ['site.js', 'src/intro/intro.js', 'src/intro/loading.js']) {
    const u = /'(\/__cursor\/assets\/[^']+)'/.exec(read(f))[1];
    assert.equal((await realFetch(base + u, { headers: { range: 'bytes=0-99' } })).status, 206, u);
  }
  ok('pages, rewrites and media ranges');

  const play = read('play.html');
  assert.ok(!/modulepreload|type="module"/.test(play), 'play.html must not request modules before the service worker controls it');
  const version = /const V = '([0-9a-f]+)'/.exec(read('boot.js'))[1];
  const pack = JSON.parse(read(`pack/src-${version}.json`));
  for (const f of files.filter((f) => f.startsWith('src/') && /\.(js|json)$/.test(f))) assert.equal(pack['/' + f], read(f), f);
  ok(`${Object.keys(pack).length} source files in one pack`);

  // Run the page shim and the patched loaders against the server.
  const window = { fetch: (u, o) => realFetch(base + new URL(u, base).pathname, o) };
  vm.runInNewContext(read('src/hosted.js'), { window, location: { href: base + '/play' }, URL, Response, Promise, JSON });
  globalThis.fetch = window.fetch;
  const versions = await (await fetch('/__versions')).json();
  const entries = Object.values(versions.__baked.entries);
  assert.ok(entries.length > 0);
  assert.equal((await fetch('/__cursor/assets/baked/' + entries[0].file, { method: 'HEAD' })).status, 200);
  const engine = await import(pathToFileURL(path.join(ROOT, 'src/engine/cache.js')));
  for (const e of entries) assert.notEqual(await engine.fetchBaked(e), undefined, e.file);
  const terrain = await import(pathToFileURL(path.join(ROOT, 'src/modules/terrain/cache.js')));
  for (const n of ['terrain', 'cliffs', 'leaves']) {
    const u = new URL(`/src/modules/terrain/cache/${n}.bin`, base);
    terrain.prefetchCache(u);
    assert.ok((await terrain.fetchCache(u)).meta, n);
  }
  globalThis.fetch = async (u) => new Response(zlib.gunzipSync(Buffer.from(await (await realFetch(base + u)).arrayBuffer())));
  assert.ok((await terrain.fetchCache(new URL('/src/modules/terrain/cache/terrain.bin', base))).meta);
  ok(`${entries.length} engine caches and 3 terrain caches load from the assets folder`);
  console.log('all passed');
} finally { server.closeAllConnections(); server.close(); }
