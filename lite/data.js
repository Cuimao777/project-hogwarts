// Supplies the terrain caches that the full build fetches from disk.
import { decodeTerrain, decodeCliffs } from './codec.js';
import { __liteLeafTile, leafMips, LEAF, LEAF_VERSION } from '../src/modules/terrain/veg/leafTex.js';
import { bilin } from '../src/modules/terrain/gen/grid.js';

const R = globalThis.__lite;
const DIR = 'src/modules/terrain/cache/';
const WORKER = new URL('./dataWorker.js', import.meta.url);
const pending = new Map();
export const timings = {};

function spawn() { try { return new Worker(WORKER); } catch { return null; } }

function decode(op, bytes) {
  const local = async () => (op === 'terrain' ? decodeTerrain : decodeCliffs)(await R.gunzip(bytes));
  const w = spawn();
  if (!w) return local();
  return new Promise((res, rej) => {
    const fallback = () => { w.terminate(); local().then(res, rej); };
    w.onmessage = (e) => { if (e.data.error) return fallback(); w.terminate(); res(e.data.out); };
    w.onerror = (e) => { e.preventDefault?.(); fallback(); };
    w.postMessage({ op, bytes, id: 0 });
  });
}

async function leaves({ n, gain }) {
  const cnt = Object.keys(LEAF).length, chains = new Array(cnt);
  let next = 0;
  const draw = (i) => leafMips(__liteLeafTile(i, n), n, gain);
  const lanes = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) >> 2));
  await Promise.all(Array.from({ length: lanes }, () => new Promise((res) => {
    const w = spawn(); if (!w) return res();
    let cur = -1;
    const go = () => { if (next >= cnt) { w.terminate(); return res(); } cur = next++; w.postMessage({ op: 'leaf', i: cur, n, gain, id: cur }); };
    const fail = () => { w.terminate(); if (cur >= 0 && !chains[cur]) chains[cur] = draw(cur); res(); };
    w.onmessage = (e) => { if (e.data.error) return fail(); chains[e.data.id] = e.data.out; go(); };
    w.onerror = (e) => { e.preventDefault?.(); fail(); };
    go();
  })));
  for (let i = 0; i < cnt; i++) chains[i] ||= draw(i);
  const out = { meta: { count: cnt, version: LEAF_VERSION, n } };
  chains[0].forEach((m, l) => { const d = new Uint8Array(m.length * cnt); chains.forEach((c, i) => d.set(c[l], i * m.length)); out['m' + l] = d; });
  return out;
}

let land = null;

/** Start background preparation. Call as early as possible. */
export function prepareData() {
  const cfg = R.config.data || {};
  const start = (file, fn) => {
    const t = performance.now();
    const p = fn().then((v) => { timings[file] = Math.round(performance.now() - t); return v; });
    p.catch(() => {});
    pending.set(DIR + file, p);
    return p;
  };
  if (cfg.terrain) start('terrain.bin', () => decode('terrain', R.blob('terrain')).then((d) => (land = d)));
  if (cfg.cliffs) start('cliffs.bin', () => decode('cliffs', R.blob('cliffs')));
  if (cfg.leaves) start('leaves.bin', () => leaves(cfg.leaves));
  R.hooks.cache = (url) => {
    const p = R.path(url), job = pending.get(p);
    if (!job) return null;
    pending.delete(p);
    return job;
  };
}

/**
 * The lite terrain omits the delta grids. Ground queries follow the embedded heights instead,
 * undoing the lock attenuation that src/world/terrain.js applies afterwards.
 */
export function hookTerrain(T) {
  const orig = T.setRefinement;
  T.setRefinement = function (fn) {
    if (fn || !land) return orig.call(T, fn);
    const L = land.meta.levels;
    const grid = (k) => { const g = L[k]; return { x0: g.x0, z0: g.z0, x1: g.x0 + g.size, z1: g.z0 + g.size, inv: (g.n - 1) / g.size, n: g.n, d: land[k + '.h'] }; };
    const mid = grid('mid'), far = grid('far');
    land = null;
    return orig.call(T, (x, z, h, info) => {
      const g = x > mid.x0 && z > mid.z0 && x < mid.x1 && z < mid.z1 ? mid : far;
      const H = bilin(g.d, g.n, (x - g.x0) * g.inv, (z - g.z0) * g.inv);
      const l = info ? info.lock : 0;
      if (l <= 0) return H;
      if (l >= 0.98) return h;
      return h + (H - h) / Math.max(0.25, 1 - l);
    });
  };
}
