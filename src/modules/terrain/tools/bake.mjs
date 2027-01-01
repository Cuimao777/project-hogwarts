// Offline bake of the refined heightfield and ecology fields.
// node src/modules/terrain/tools/bake.mjs [--quick] [--eco]   (--eco reuses baked heights)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const mod = path.resolve(here, '..');
const imp = (p) => import(pathToFileURL(p).href);
const { createWorld } = await imp(path.join(root, 'src/world/index.js'));

if (!isMainThread) {
  const { terrain: T } = createWorld({ emit() {} });
  const { L, j0, j1 } = workerData, cell = L.size / (L.n - 1), cnt = (j1 - j0) * L.n;
  const B = new Float32Array(cnt), K = new Float32Array(cnt), R = new Float32Array(cnt), info = {};
  for (let j = j0; j < j1; j++) for (let i = 0; i < L.n; i++) { const k = (j - j0) * L.n + i; B[k] = T.sample(L.x0 + i * cell, L.z0 + j * cell, info); K[k] = info.lock; R[k] = info.rock; }
  parentPort.postMessage({ B, K, R }, [B.buffer, K.buffer, R.buffer]);
} else await main();

async function samplePar(L, Grid) {
  const W = Math.max(2, Math.min(12, os.cpus().length - 2)), per = Math.ceil(L.n / W);
  const parts = await Promise.all(Array.from({ length: W }, (_, w) => new Promise((res, rej) => {
    const j0 = w * per, j1 = Math.min(L.n, j0 + per);
    const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { L, j0, j1 } });
    wk.once('message', (m) => res({ ...m, o: j0 * L.n })); wk.once('error', rej);
  })));
  const mk = (key) => { const g = new Grid(L.x0, L.z0, L.size, L.n); for (const p of parts) g.data.set(p[key], p.o); return g; };
  return { B: mk('B'), K: mk('K'), R: mk('R') };
}

async function main() {
  const { LEVELS, FIELDS, CACHE_VERSION } = await imp(path.join(mod, 'layout.js'));
  const { Grid } = await imp(path.join(mod, 'gen/grid.js'));
  const { generate, QUALITY } = await imp(path.join(mod, 'gen/pipeline.js'));
  const { buildFields, FIELD_NAMES } = await imp(path.join(mod, 'gen/fields.js'));
  const { pack, unpack, fingerprint } = await imp(path.join(mod, 'cache.js'));
  const { makeRefinement } = await imp(path.join(mod, 'refine.js'));
  const args = process.argv.slice(2);
  const outDir = path.join(mod, 'cache'), tmp = path.join(root, 'tmp/terrain');
  fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
  let t = Date.now(); const log = (s) => { console.log(`${s.padEnd(20)} ${((Date.now() - t) / 1000).toFixed(1)}s`); t = Date.now(); };
  const W = createWorld({ emit() {} });
  const rawFile = path.join(tmp, 'raw.bin');
  const G = (L, d) => new Grid(L.x0, L.z0, L.size, L.n, d);
  let raw;
  if (args.includes('--eco') && fs.existsSync(rawFile)) raw = unpack(fs.readFileSync(rawFile));
  else {
    const base = { far: await samplePar(LEVELS.far, Grid), mid: await samplePar(LEVELS.mid, Grid) }; log('sample base');
    const o = generate(W, LEVELS, args.includes('--quick') ? QUALITY.quick : QUALITY.full, (k) => base[k], log);
    const nb = await samplePar(LEVELS.near, Grid); log('sample near');
    const ref = makeRefinement(o.mid.delta, o.far.delta), near = nb.B.clone();
    for (let j = 0; j < near.n; j++) for (let i = 0; i < near.n; i++) { const k = j * near.n + i, b = nb.B.data[k]; near.data[k] = b + (ref(near.X(i), near.Z(j), b) - b) * (1 - nb.K.data[k]); }
    raw = { 'near.h': near.data, 'near.rock': nb.R.data, 'near.lock': nb.K.data };
    for (const l of ['mid', 'far']) {
      raw[l + '.h'] = o[l].H.data; raw[l + '.d'] = o[l].delta.data; raw[l + '.rock'] = o[l].base.R.data; raw[l + '.lock'] = o[l].base.K.data;
      for (const f of ['flow', 'curv', 'curvL', 'ao', 'sed']) raw[l + '.' + f] = o[l][f];
    }
    fs.writeFileSync(rawFile, pack(Object.entries(raw).map(([name, data]) => ({ name, data, type: 'f32' }))));
  }
  const entries = [];
  const q = { near: 0.01, mid: 0.04, far: 0.08 };
  for (const l of ['near', 'mid', 'far']) {
    const L = LEVELS[l];
    entries.push({ name: l + '.h', type: 'h16', n: L.n, data: raw[l + '.h'], step: q[l] });
    if (l !== 'near') entries.push({ name: l + '.d', type: 'h16', n: L.n, data: raw[l + '.d'], step: q[l] });
  }
  const fields = buildFields(W, raw, LEVELS, FIELDS, log);
  for (const l of ['mid', 'far']) for (const f of FIELD_NAMES) entries.push({ name: l + '.' + f, type: 'u8', n: FIELDS[l].n, data: fields[l][f] });
  entries.push({ name: 'near.rock', type: 'u8', n: LEVELS.near.n, data: raw['near.rock'] });
  const buf = zlib.gzipSync(pack(entries, { version: CACHE_VERSION, fingerprint: fingerprint(W.terrain), levels: LEVELS, fields: FIELDS }), { level: 9 });
  fs.writeFileSync(path.join(outDir, 'terrain.bin'), buf);
  log(`wrote ${(buf.length / 1048576).toFixed(1)} MB`);
}
