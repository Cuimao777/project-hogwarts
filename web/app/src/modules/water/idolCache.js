// The idol's distance fields depend on nothing but their source: fetch them from ctx.cache or fill them in a worker
// while earlier modules load.
import { setIdolFields } from './idol.js';

let pending = null;
const valid = (d) => !!d && d.a instanceof Float32Array && d.b instanceof Float32Array && d.a.length > 1000 && d.b.length > 100;

function inWorker() {
  return new Promise((res, rej) => {
    let w;
    try { w = new Worker(new URL('./idolWorker.js', import.meta.url), { type: 'module' }); } catch (e) { rej(e); return; }
    w.onmessage = (e) => { w.terminate(); if (valid(e.data)) res(e.data); else rej(new Error(e.data?.error || 'idol worker')); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); rej(new Error('idol worker failed')); };
    w.postMessage(1);
  });
}

export function prepareIdol(ctx) {
  if (pending || typeof Worker === 'undefined' || ctx.params?.has?.('noworkers') || ctx.params?.get?.('lakebed') === '0') return;
  pending = (ctx.cache ? ctx.cache.get('idol', inWorker, { scope: ['modules/water/idol.js'], check: valid }) : inWorker()).catch(() => null);
}

export async function takeIdol() {
  const p = pending; pending = null;
  const d = p && (await p);
  if (d) setIdolFields([d.a, d.b]);
}
