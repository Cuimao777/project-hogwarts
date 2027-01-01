// Growth of every ivy site is a pure function of the site records: cache it, or grow it in workers on a miss.
import { growSite } from './ivyGrow.js';
import { cellOf, growPacked } from './ivyPack.js';
import { hashString } from '../../../engine/pack.js';

function apply(s, o) {
  const { pts, meta, ...rest } = o;
  Object.assign(s, rest);
  if (!meta) return;
  s.stems = [];
  for (let i = 0, k = 0; i < meta.length; i += 4) {
    const P = new Array(meta[i + 3]);
    for (let j = 0; j < P.length; j++, k += 2) P[j] = [pts[k], pts[k + 1]];
    s.stems.push({ pts: P, r0: meta[i], r1: meta[i + 1], depth: meta[i + 2] });
  }
}
const valid = (d, n) => Array.isArray(d) && d.length === n && d.every((o) => o && typeof o.area === 'number' && (!(o.area > 0.2) || (o.cov instanceof Float32Array && o.cov.length === o.gw * o.gh && o.thick?.length === o.cov.length && o.data?.length === o.cov.length * 4 && o.pts instanceof Float64Array && o.meta instanceof Float64Array && Array.isArray(o.twigs))));

function inWorkers(sites, cell) {
  const n = Math.max(1, Math.min(6, ((navigator.hardwareConcurrency || 4) >> 1), sites.length));
  const out = new Array(sites.length);
  // largest first, dealt round-robin
  const order = sites.map((s, i) => i).sort((a, b) => sites[b].w * sites[b].h - sites[a].w * sites[a].h);
  return Promise.all(Array.from({ length: n }, (_, w) => new Promise((res, rej) => {
    const ids = order.filter((_, i) => i % n === w);
    const wk = new Worker(new URL('./ivyWorker.js', import.meta.url), { type: 'module' });
    wk.onmessage = (e) => { wk.terminate(); if (!Array.isArray(e.data)) { rej(new Error(e.data?.error)); return; } ids.forEach((i, j) => (out[i] = e.data[j])); res(); };
    wk.onerror = (e) => { e.preventDefault?.(); wk.terminate(); rej(new Error('ivy worker failed')); };
    wk.postMessage({ cell, sites: ids.map((i) => sites[i]) });
  }))).then(() => out);
}

export async function growAll(ctx, sites, cell) {
  const local = () => { for (const s of sites) growSite(s, cellOf(s, cell)); };
  const workers = typeof Worker !== 'undefined' && !ctx.params?.has?.('noworkers');
  const cache = ctx.cache?.available && (await ctx.cache.available()) ? ctx.cache : null;
  if (!cache && !workers) return local();
  const make = async () => {
    if (workers) { try { const d = await inWorkers(sites, cell); if (valid(d, sites.length)) return d; } catch (e) { console.warn('[castle] ivy workers:', e?.message); } }
    return sites.map((s) => growPacked({ ...s }, cell));
  };
  let d;
  try { d = cache ? await cache.get('ivy', make, { scope: ['modules/castle/life/ivyPack.js'], sig: hashString(JSON.stringify([cell, sites])), check: (x) => valid(x, sites.length) }) : await make(); }
  catch (e) { console.warn('[castle] ivy cache:', e?.message); return local(); }
  sites.forEach((s, i) => apply(s, d[i]));
}
