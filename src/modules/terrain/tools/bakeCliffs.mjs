// Offline bake of sculpted cliff meshes. node tools/bakeCliffs.mjs [--q 0.5] [--only castle,gorge]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..'), mod = path.resolve(here, '..');
const imp = (p) => import(pathToFileURL(path.join(mod, p)).href);
const { pack, unpack } = await imp('cache.js');

async function env() {
  const { createWorld } = await import(pathToFileURL(path.join(root, 'src/world/index.js')).href);
  const { Grid } = await imp('gen/grid.js');
  const { makeRefinement } = await imp('refine.js');
  const W = createWorld({ emit() {} });
  const c = unpack(zlib.gunzipSync(fs.readFileSync(path.join(mod, 'cache/terrain.bin'))));
  const L = c.meta.levels, G = (l, k) => new Grid(L[l].x0, L[l].z0, L[l].size, L[l].n, c[l + '.' + k]);
  W.terrain.setRefinement(makeRefinement(G('mid', 'd'), G('far', 'd')));
  const near = G('near', 'h');
  const height = (x, z) => (near.inside(x, z, 50) ? near.at(x, z) : W.terrain.heightAt(x, z));
  return { ...W, T: W.terrain, height };
}

if (!isMainThread) {
  const E = await env();
  if (workerData.name === 'stacks') {
    const { stackMesh } = await imp('gen/stacks.js');
    parentPort.postMessage(E.plan.headland.stacks.map((st, i) => stackMesh(st, 50 + i, (0.3 + st.radius * 0.012) * (workerData.lod ? 2.6 : 1), workerData.lod ? 0.8 : 0.55)));
  } else {
  const { cliffRegions } = await imp('gen/regions.js');
  const { buildCliffRegion } = await imp('gen/cliffs.js');
  const R = cliffRegions(E.plan, E.T, workerData.q).find((r) => r.name === workerData.name);
  R.tile = R.tile || 64;
  if (workerData.lod) { R.s *= workerData.lod; R.fine = false; R.tile = R.tile / workerData.lod; if (R.detail) R.detail = { ...R.detail, s: R.detail.s * workerData.lod }; }
  let t = Date.now();
  const res = buildCliffRegion(R, { ...E, log: (s) => { console.log(`  ${s} (${((Date.now() - t) / 1000).toFixed(1)}s)`); t = Date.now(); } });
  parentPort.postMessage(res.chunks); }
} else {
  const args = process.argv.slice(2), arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const q = +arg('--q', 0.8), only = arg('--only', '');
  const E = await env();
  const { cliffRegions } = await imp('gen/regions.js');
  const names = [...cliffRegions(E.plan, E.T).map((r) => r.name), 'stacks'].filter((n) => !only || only.split(',').includes(n));
  const run = (name, lod) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { name, q, lod } }); w.once('message', res); w.once('error', rej); });
  const results = await Promise.all(names.map(async (n) => ({ n, hi: await run(n, 0), lo: await run(n, 2) })));
  const entries = [], meta = { chunks: [], v: 2 };
  let ci = 0, tris = 0;
  const enc = (ch) => {
    const nv = ch.pos.length / 3, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < ch.pos.length; i++) { const a = i % 3; mn[a] = Math.min(mn[a], ch.pos[i]); mx[a] = Math.max(mx[a], ch.pos[i]); }
    const P = new Uint16Array(nv * 3), N = new Int8Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) { const a = i % 3; P[i] = Math.round(((ch.pos[i] - mn[a]) / Math.max(1e-3, mx[a] - mn[a])) * 65535); N[i] = Math.round(ch.nrm[i] * 127); }
    const id = 'c' + ci++, big = nv > 65535;
    // delta-coded indices compress far better
    const I = big ? new Uint32Array(ch.idx.length) : new Uint16Array(ch.idx.length); let prev = 0;
    for (let i = 0; i < I.length; i++) { I[i] = ch.idx[i] - prev; prev = ch.idx[i]; }
    entries.push({ name: id + 'p', type: 'u16', data: P }, { name: id + 'n', type: 'raw', data: N }, { name: id + 'a', type: 'raw', data: ch.attr }, { name: id + 'b', type: 'raw', data: ch.attr2 }, { name: id + 'i', type: big ? 'u32' : 'u16', data: I });
    return { id, mn, mx, nv };
  };
  const file = path.join(mod, 'cache/cliffs.bin');
  if (only && fs.existsSync(file)) {
    // keep the regions that were not rebaked
    const old = unpack(new Uint8Array(zlib.gunzipSync(fs.readFileSync(file))));
    for (const ch of old.meta.chunks) {
      if (names.includes(ch.r)) continue;
      const copy = (e) => {
        if (!e) return null;
        const id = 'c' + ci++;
        for (const [k, type] of [['p', 'u16'], ['n', 'raw'], ['a', 'raw'], ['b', 'raw'], ['i', e.nv > 65535 ? 'u32' : 'u16']]) entries.push({ name: id + k, type, data: old[e.id + k] });
        return { ...e, id };
      };
      tris += old[ch.hi.id + 'i'].length / 3;
      meta.chunks.push({ r: ch.r, hi: copy(ch.hi), lo: copy(ch.lo) });
    }
  }
  for (const r of results) {
    const lo = new Map(r.lo.map((c) => [c.key, c]));
    for (const ch of r.hi) { tris += ch.idx.length / 3; const l = lo.get(ch.key); meta.chunks.push({ r: r.n, hi: enc(ch), lo: l ? enc(l) : null }); }
  }
  const buf = zlib.gzipSync(pack(entries, meta), { level: 9 });
  fs.writeFileSync(file, buf);
  console.log(`cliffs: ${tris} tris, ${(buf.length / 1048576).toFixed(1)} MB`);
}
