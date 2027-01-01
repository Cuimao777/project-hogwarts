// Runs artwork painters in background workers and keeps their output in the engine's persistent cache.

import { hashString } from '../../engine/pack.js';

const jobs = new Map();
const queue = [];
let cache = null, defer = null, active = 0, limit = 4;
export const paintStats = { cached: 0, worker: 0, local: 0 };

const canWork = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof window !== 'undefined';
const cores = () => (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;

export function setupPaintJobs(ctx) {
  const c = ctx.cache;
  // cached pixels are stored deflated; without the needed hooks every job simply paints
  cache = c?.get && c.put && canWork() && typeof CompressionStream !== 'undefined' && !ctx.params?.has?.('nocache') ? c : null;
  defer = ctx.defer && !ctx.isCapture ? (fn) => ctx.defer(fn) : null;
  limit = Math.max(2, Math.min(4, Math.floor(cores() / 4)));
}

function pump() {
  while (active < limit && queue.length) { active++; queue.shift()().finally(() => { active--; pump(); }); }
}

/** One message to a fresh worker. Resolves to { out, ms } or null on failure. */
function inWorker(msg) {
  return new Promise((res) => {
    queue.push(() => new Promise((fin) => {
      let w, timer, over = false;
      const end = (v) => { if (over) return; over = true; clearTimeout(timer); w?.terminate(); res(v); fin(); };
      try { w = new Worker(new URL('./paintworker.js', import.meta.url), { type: 'module' }); } catch { end(null); return; }
      timer = setTimeout(() => end(null), 45000);
      w.onmessage = (e) => end(e.data.out ? e.data : null);
      w.onerror = (e) => { e.preventDefault?.(); end(null); };
      try { w.postMessage(msg); } catch { end(null); }
    }));
    pump();
  });
}

const valid = (v, n) => Array.isArray(v) && v.length === n && v.every((x) => x && (x.byteLength > 0 || x.rg?.byteLength > 0));
const MISS = { miss: true };
let usable = null;
// without the dev server's version endpoint the cache stores nothing
const probe = () => (usable ||= cache.available ? cache.available() : cache.get('paint2.probe', () => 1).then(() => cache.get('paint2.probe', () => 0)).then((v) => v === 1, () => false));

/**
 * Start a painting job once. `local` is the same exported function the worker calls in module `url`.
 * With `split` > 1 the calls are spread over that many workers; otherwise one worker runs them in order.
 */
export function startPaint(key, url, fn, local, calls = [[]], { split = 1 } = {}) {
  let j = jobs.get(key);
  if (j) return j;
  const ck = 'paint2.' + key;
  // invalidated by changes to the painter and what it imports, or to the calls made
  const at = String(url).indexOf('/modules/interiors-halls/');
  const dep = at < 0 ? {} : { scope: [decodeURIComponent(String(url).slice(at + 1).split(/[?#]/)[0]), 'modules/interiors-halls/paintworker.js'], sig: hashString(fn + JSON.stringify(calls)) };
  j = (async () => {
    let canStore = !!cache;
    if (cache) {
      let hit = null;
      // get() would store the raw pixels at once; look up first and store the packed copy later
      try { hit = await cache.get(ck, () => { throw MISS; }, dep); } catch (e) { if (e !== MISS) canStore = false; }
      if (hit) {
        const r = await inWorker({ unpack: hit });
        if (r && valid(r.out, calls.length)) { paintStats.cached++; return r.out; }
      }
    }
    let out = null, ms = 0;
    if (canWork()) {
      const parts = Array.from({ length: Math.max(1, Math.min(split, calls.length)) }, () => []);
      calls.forEach((c, i) => parts[i % parts.length].push(i));
      const got = await Promise.all(parts.map((p) => inWorker({ url, fn, calls: p.map((i) => calls[i]) })));
      if (got.every(Boolean)) { out = []; parts.forEach((p, k) => { ms += got[k].ms; p.forEach((i, n) => { out[i] = got[k].out[n]; }); }); }
    }
    if (valid(out, calls.length)) paintStats.worker++;
    else { paintStats.local++; const t = performance.now(); out = calls.map((c) => local(...c)); ms = performance.now() - t; }
    if (canStore) {
      const save = async () => { if (!(await probe())) return; const r = await inWorker({ pack: out }); if (r) await cache.put(ck, r.out, { ...dep, ms: Math.round(ms) }); };
      // in live play storing waits until the first frame is up
      if (defer) defer(save); else save().catch(() => {});
    }
    return out;
  })();
  j.catch(() => {});
  jobs.set(key, j);
  return j;
}

/** Take a job's result, starting the job if needed. The pixels are not retained here afterwards. */
export function takePaint(key, ...a) {
  const j = startPaint(key, ...a);
  jobs.delete(key);
  return j;
}

/** Forget jobs nobody took. */
export const dropPaint = () => jobs.clear();
