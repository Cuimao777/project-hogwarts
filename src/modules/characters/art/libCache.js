// The character mesh library is pure data: build it in a worker while earlier modules load, and keep it in ctx.cache.
import { buildLibrary } from './parts.js';
import { VSTRIDE } from './mesher.js';

let pending = null;

export function packLibrary(lib) {
  return { nv: lib.nv, ni: lib.ni, buf: lib.buf.slice(0, lib.nv * VSTRIDE * 4), idx: lib.idx.slice(0, lib.ni), parts: lib.parts, comboList: lib.comboList.slice() };
}
const valid = (d) => !!d && d.nv > 0 && d.buf instanceof ArrayBuffer && d.buf.byteLength === d.nv * VSTRIDE * 4 && d.idx instanceof Uint32Array && d.idx.length === d.ni && d.parts instanceof Map && d.parts.size > 0 && Array.isArray(d.comboList);

function inWorker() {
  return new Promise((res) => {
    let w;
    const end = (v) => { w?.terminate(); res(v); };
    try { w = new Worker(new URL('./libWorker.js', import.meta.url), { type: 'module' }); } catch { res(null); return; }
    w.onmessage = (e) => end(valid(e.data) ? e.data : null);
    w.onerror = (e) => { e.preventDefault?.(); end(null); };
    w.postMessage(1);
  });
}

/** Begin fetching or building the library. */
export function prepareLibrary(ctx) {
  if (pending || typeof Worker === 'undefined' || ctx.params?.has?.('noworkers')) return;
  const make = async () => (await inWorker()) || packLibrary(buildLibrary());
  pending = (ctx.cache ? ctx.cache.get('meshlib', make, { scope: ['modules/characters/art/libCache.js'], check: valid }) : make()).catch(() => null);
}

export async function loadLibrary(ctx) {
  if (!pending && ctx.cache) {
    const hit = await ctx.cache.peek?.('meshlib', { scope: ['modules/characters/art/libCache.js'], check: valid });
    if (hit) return hit;
  }
  const p = pending; pending = null;
  const d = p && (await p);
  return d || buildLibrary();
}
