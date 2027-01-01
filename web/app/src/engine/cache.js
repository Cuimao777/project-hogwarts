// Persistent cache for procedurally generated data. Two tiers:
//   1. a pre-baked cache on disk (src/engine/baked/, built by src/engine/tools/bake-cache.mjs), valid on the first visit;
//   2. IndexedDB in the browser profile, filled by earlier visits.
// Entries are invalidated automatically when the content of any source file they depend on changes.
// Without the dev server's /__versions endpoint, or with ?nocache, every lookup simply runs the generator.
// A missing, stale or corrupt entry falls back to generation.
import { pack, unpack } from './pack.js';

let dbp = null, versions = null;
const stats = { hits: 0, misses: 0, savedMs: 0, baked: 0, rejected: 0 };
const scopes = new Map(), prefetched = new Map(), writes = new Set();
const BAKE_ROOT = new URL('/__cursor/assets/baked/', import.meta.url);
const baking = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('bake');

function open() {
  return (dbp ||= new Promise((res) => {
    try {
      const r = indexedDB.open('hogwarts-cache', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null);
    } catch { res(null); }
  }));
}
function req(mode, fn) {
  return open().then((db) => db && new Promise((res) => {
    try { const q = fn(db.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); } catch { res(undefined); }
  }));
}
export function loadVersions() {
  return (versions ||= fetch('/__versions', { cache: 'no-store' }).then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null)).catch(() => null));
}
export const cacheStats = stats;

/** Raw access for self-validating data (the pipeline manifest), usable without /__versions. */
export const rawStore = { get: (k) => req('readonly', (s) => s.get(k)), put: (k, v) => req('readwrite', (s) => s.put(v, k)), del: (k) => req('readwrite', (s) => s.delete(k)) };

export function scopeVersion(scope) {
  let p = scopes.get(scope);
  if (!p) {
    p = loadVersions().then(async (v) => {
      const B = v?.__baked; if (!B) return null;
      if (B.scopes && scope in B.scopes) return B.scopes[scope];
      try { const r = await fetch('/__versions?scope=' + encodeURIComponent(scope), { cache: 'no-store' }); return r.ok ? (await r.json()).hash || null : null; } catch { return null; }
    });
    scopes.set(scope, p);
  }
  return p;
}

export async function fetchBaked(entry) {
  try {
    const r = await fetch(new URL(entry.file, BAKE_ROOT));
    if (!r.ok) return undefined;
    return unpack(await r.arrayBuffer());
  } catch { return undefined; }
}
export async function writeBaked(id, v, data, { ms = 0, scope = '', meta = '' } = {}) {
  const q = new URLSearchParams({ id, v, ms: String(Math.round(ms)), scope, meta });
  const r = await fetch('/__bake?' + q, { method: 'POST', body: pack(data) });
  if (!r.ok) throw new Error('bake failed: ' + r.status);
}
let bakeOn = false;
const written = new Map();
export async function isBaking() { return (bakeOn = baking() && !!(await loadVersions())?.__baked?.write); }
/** Resolves once pending cache writes have finished. */
export async function flushCache() { while (writes.size) await Promise.allSettled([...writes]); }
const track = (p) => { const q = Promise.resolve(p).catch(() => {}).finally(() => writes.delete(q)); writes.add(q); return q; };

/**
 * Cache handle for one owner. get(key, make, {deps}) resolves to the stored value or runs make() and stores its result.
 * Values must be structured-cloneable (typed arrays, plain objects). `deps` lists other modules whose sources affect the result.
 * Optional: `scope` (paths under src/, hashed with everything they import) replaces the default owner + engine + world;
 * `sig` is folded into the version (hash of inputs); `check(data)` must return true for a stored value to be used;
 * `bake: false` keeps an entry out of the on-disk cache.
 */
export function createCache(owner, enabled = true) {
  const scopeOf = (o) => (o?.scope ? [].concat(o.scope).join(',') : '');
  const ver = async (o = {}) => {
    if (!enabled) return null;
    const v = await loadVersions(); if (!v || !v.core) return null;
    if (v.__baked?.write) bakeOn = baking();
    const sc = scopeOf(o);
    let base;
    if (sc && v.__baked) { base = await scopeVersion(sc); if (!base) return null; }
    else base = [v.core, v[owner] || '', ...(o.deps || []).map((d) => v[d] || '')].join('.');
    return o.sig !== undefined ? base + ':' + o.sig : base;
  };
  const id = (key) => `${owner}/${key}`;
  const ok = (d, o) => { if (!o?.check) return true; if (d === undefined) return false; try { return !!o.check(d); } catch { return false; } };

  const lookup = async (key, v, o) => {
    const k = id(key), B = (await loadVersions())?.__baked, e = B?.entries?.[k];
    if (bakeOn && written.has(k)) { const w = written.get(k); return w.v === v && ok(w.data, o) ? w : null; }
    const pre = prefetched.get(k); prefetched.delete(k);
    if (e && e.v === v && !(bakeOn && new URLSearchParams(location.search).get('bake') === 'fresh')) {
      const d = await (pre || fetchBaked(e));
      if (d !== undefined && ok(d, o)) { stats.baked++; return { data: d, ms: e.ms }; }
      stats.rejected++;
    }
    if (bakeOn) return null;
    const hit = await req('readonly', (s) => s.get(k));
    if (hit && hit.v === v) { if (ok(hit.data, o)) return hit; stats.rejected++; }
    return null;
  };
  const store = (key, v, data, ms, o = {}) => {
    // serialised before the caller can touch `data` again
    if (bakeOn) written.set(id(key), { v, data, ms });
    if (bakeOn) return o.bake === false ? null : writeBaked(id(key), v, data, { ms, scope: scopeOf(o) }).catch((e) => console.warn('[cache] cannot bake', id(key), e?.message));
    return req('readwrite', (s) => s.put({ v, data, ms: Math.round(ms) }, id(key)));
  };
  return {
    async get(key, make, o = {}) {
      const v = await ver(o);
      if (!v) return make();
      const hit = await lookup(key, v, o);
      if (hit) { stats.hits++; stats.savedMs += hit.ms || 0; return hit.data; }
      stats.misses++;
      const t = performance.now(), data = await make();
      track(store(key, v, data, performance.now() - t, o));
      return data;
    },
    async peek(key, o = {}) { const v = await ver(o); if (!v) return undefined; const hit = await lookup(key, v, o); if (hit) { stats.hits++; stats.savedMs += hit.ms || 0; } return hit ? hit.data : undefined; },
    async put(key, data, o = {}) { const v = await ver(o); if (v) await track(store(key, v, data, o.ms || 0, o)); },
    /** Start downloading a baked entry ahead of use. */
    async prefetch(key) {
      if (!enabled) return;
      const k = id(key), B = (await loadVersions())?.__baked, e = B?.entries?.[k];
      if (e && !B.write && !prefetched.has(k) && (!e.scope || String(e.v).startsWith(B.scopes?.[e.scope] || '?'))) prefetched.set(k, fetchBaked(e));
    },
    /** True when lookups can be served or stored. */
    async available() { return enabled && !!(await loadVersions())?.core; },
    clear: () => req('readwrite', (s) => s.clear()),
  };
}
