// Bakes carved sculpture off the main thread and hands each finished piece back as it arrives.
import { SCULPT_LISTS, sculptJob } from './sculptLists.js';

export const allSculptures = () => ['beast', 'garg', 'stat', 'relief', 'grot'].flatMap((k) => SCULPT_LISTS[k].map((_, i) => k + i));

/**
 * Start baking `names` (kit names) in module workers.
 * Returns { when(name, fn), all } where fn runs once that piece can be generated for free.
 */
export function bakeSculptures(names, o = {}) {
  const done = new Set(), wait = new Map();
  const jobs = names.map((n) => ({ n, ...sculptJob(n) })).filter((j) => j.kind);
  const known = new Set(jobs.map((j) => j.n));
  const count = Math.max(1, Math.min(o.workers || 6, (navigator.hardwareConcurrency || 4) - 2, jobs.length));
  const queue = jobs.slice();
  const call = (fn) => { try { fn(); } catch (e) { console.warn('[castle] sculpture failed:', e?.message); } };
  const all = new Promise((resolve) => {
    if (!jobs.length) return resolve();
    let live = 0, left = jobs.length;
    const finish = (j, lods) => {
      if (lods) SCULPT_LISTS[j.kind][j.i] = () => ({ bakeAll: () => lods });
      done.add(j.n);
      for (const fn of wait.get(j.n) || []) call(fn);
      wait.delete(j.n);
      if (--left === 0) resolve();
    };
    const fallback = () => { while (queue.length) finish(queue.shift(), null); };
    for (let w = 0; w < count; w++) {
      let wk;
      try { wk = new Worker(new URL('./sculptWorker.js', import.meta.url), { type: 'module' }); } catch { break; }
      live++;
      let cur = null;
      const next = () => { cur = queue.shift(); if (cur) wk.postMessage({ kind: cur.kind, i: cur.i }); else { wk.terminate(); live--; } };
      wk.onmessage = (e) => { const j = cur; if (e.data.error) console.warn('[castle] sculpture bake:', e.data.error); finish(j, e.data.lods || null); next(); };
      wk.onerror = (e) => { e.preventDefault?.(); wk.terminate(); live--; if (cur) finish(cur, null); cur = null; if (!live) fallback(); };
      next();
    }
    if (!live) fallback();
  });
  return {
    all,
    when(n, fn) {
      if (done.has(n) || !known.has(n)) return call(fn);
      if (!wait.has(n)) wait.set(n, []);
      wait.get(n).push(fn);
    },
  };
}
