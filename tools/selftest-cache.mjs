// Checks for the startup cache (packing, invalidation, fallback) and the server's byte ranges.
// Run by `npm test`, or alone: node tools/selftest-cache.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pack, unpack } from '../src/engine/pack.js';
import { startServer, scopeHash, sourceVersions, BAKE_DIR } from './server.mjs';

export async function cacheChecks(check) {
  // ---- packing
  const shared = { a: [1, 2, 3] };
  const v = { f: new Float32Array([1.5, -2, NaN]), u: new Uint8Array([1, 2, 3]), ab: new Uint8Array([9, 8]).buffer, m: new Map([['k', shared], [shared, 1]]), s: new Set([1, 'x']),
    x: shared, y: [shared, undefined, -0, Infinity, null], n: Object.assign(Object.create(null), { q: 1 }) };
  v.self = v;
  const buf = pack(v), r = unpack(buf.slice().buffer);
  check(r.x === r.y[0] && r.m.get('k') === r.x && r.m.get(r.x) === 1 && r.self === r, 'pack keeps shared references');
  check(r.f instanceof Float32Array && r.f[1] === -2 && Number.isNaN(r.f[2]) && r.u[2] === 3 && new Uint8Array(r.ab)[1] === 8, 'pack keeps typed arrays');
  check(r.y[1] === undefined && Object.is(r.y[2], -0) && r.y[3] === Infinity && r.s.has('x') && Object.getPrototypeOf(r.n) === null, 'pack keeps special values');
  const throws = (fn) => { try { fn(); return false; } catch { return true; } };
  const bad = buf.slice(); bad[bad.length - 3] ^= 0xff; bad[20] ^= 1;
  check(throws(() => unpack(bad)) && throws(() => unpack(buf.slice(0, buf.length - 8))) && throws(() => unpack(new Uint8Array(64))), 'corrupt cache data is rejected');
  check(throws(() => pack({ f() {} })), 'pack refuses functions');

  // ---- invalidation
  const h1 = await scopeHash('engine/pack.js'), h2 = await scopeHash('engine/cache.js');
  check(h1 && h1 === (await scopeHash('engine/pack.js')) && h1 !== h2, 'scope hashes are stable');
  check((await scopeHash('../package.json')) === null && (await scopeHash('no/such/file.js')) === null, 'scope hashes stay inside src');
  const vers = await sourceVersions();
  check(vers.core && vers.__baked && vers.__baked.write === false, 'versions endpoint describes the baked cache');
  let total = 0;
  for (const [id, e] of Object.entries(vers.__baked.entries)) {
    const b = fs.readFileSync(path.join(BAKE_DIR, e.file)); total += b.length;
    try { unpack(new Uint8Array(b).buffer); } catch (err) { console.warn(`warning: baked cache entry ${id} is unusable (${err.message}); rebuild with node src/engine/tools/bake-cache.mjs`); }
  }
  check(total < 400 * 1048576, 'baked cache stays under 400 MB');

  // ---- client fallback: stale, corrupt and malformed entries regenerate
  const realFetch = globalThis.fetch;
  const good = pack({ n: 1 }), broken = pack({ n: 2 }); broken[broken.length - 1] ^= 0x55;
  const files = { 'good.bin': good, 'broken.bin': broken, 'odd.bin': pack({ z: 0 }) };
  const entries = { 't/good': { v: 'S', file: 'good.bin' }, 't/stale': { v: 'OLD', file: 'good.bin' }, 't/broken': { v: 'S', file: 'broken.bin' }, 't/odd': { v: 'S', file: 'odd.bin' }, 't/gone': { v: 'S', file: 'gone.bin' } };
  globalThis.fetch = async (u) => {
    const s = String(u);
    if (s.endsWith('/__versions')) return new Response(JSON.stringify({ core: 'C', __baked: { entries, scopes: { x: 'S' }, write: false } }), { headers: { 'content-type': 'application/json' } });
    const f = files[s.split('/').pop()];
    return f ? new Response(f) : new Response('', { status: 404 });
  };
  try {
    const { createCache } = await import('../src/engine/cache.js');
    const c = createCache('t'), o = { scope: 'x', check: (d) => d && d.n !== undefined };
    const get = async (k) => (await c.get(k, () => ({ n: 100 }), o)).n;
    check((await get('good')) === 1, 'valid baked entry is used');
    for (const k of ['stale', 'broken', 'odd', 'gone', 'absent']) check((await get(k)) === 100, `${k} cache entry falls back to generation`);
    check((await createCache('t', false).get('good', () => 7, o)) === 7, 'disabled cache generates');
  } finally { globalThis.fetch = realFetch; }

  // ---- server
  const srv = await startServer({ random: true });
  try {
    const u = srv.url + 'package.json', size = fs.statSync(new URL('../package.json', import.meta.url)).size;
    const a = await fetch(u, { headers: { range: 'bytes=2-9' } });
    check(a.status === 206 && (await a.arrayBuffer()).byteLength === 8 && a.headers.get('content-range') === `bytes 2-9/${size}`, 'range request');
    const b = await fetch(u, { headers: { range: 'bytes=-5' } });
    check(b.status === 206 && (await b.arrayBuffer()).byteLength === 5, 'suffix range request');
    const c = await fetch(u, { headers: { range: `bytes=${size + 10}-` } });
    check(c.status === 416, 'unsatisfiable range'); await c.arrayBuffer();
    const d = await fetch(srv.url + '__bake?id=x', { method: 'POST', body: 'x' });
    check(d.status === 404, 'cache writes are refused outside the bake tool'); await d.arrayBuffer();
  } finally { await srv.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let fails = 0;
  await cacheChecks((ok, m) => { if (!ok) { fails++; console.error('FAIL', m); } });
  console.log(fails ? `${fails} FAILED` : 'cache checks passed');
  process.exitCode = fails ? 1 : 0;
}
