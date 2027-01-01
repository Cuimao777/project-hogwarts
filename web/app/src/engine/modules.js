// Module discovery, lifecycle and failure isolation.
import { reportError, reportWarning } from './errors.js';

/**
 * A module is src/modules/<id>/index.js with
 * export default { id?, order = 100, core = false, deps = [], async prepare(ctx), async init(ctx), start(ctx), update(dt, ctx), lateUpdate(dt, ctx), alwaysUpdate = false, dispose(ctx) }
 * `prepare` is optional and runs for every module at once, before any init. Use it for work that needs no other module
 * and creates no GPU resources (fetching, pure computation, starting workers). Its result arrives as ctx.prepared.
 * `warm(ctx)` is optional too: see below.
 */

const url = (id) => new URL(`../modules/${id}/index.js`, import.meta.url).href;

export async function discover(fallback) {
  try {
    const r = await fetch('/__modules', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) return await r.json();
  } catch {}
  return fallback;
}

/** Without a discovery endpoint, keep only the fallback modules that are actually present. */
async function present(ids) {
  const ok = await Promise.all(ids.map(async (id) => {
    try {
      let r = await fetch(url(id), { method: 'HEAD', cache: 'no-store' });
      if (r.status === 405 || r.status === 501) r = await fetch(url(id), { cache: 'no-store' });
      // single-page hosts answer unknown paths with their index page
      return r.ok && !(r.headers.get('content-type') || '').includes('text/html');
    } catch { return false; }
  }));
  return ids.filter((_, i) => ok[i]);
}

export class ModuleHost {
  constructor(engine) { this.engine = engine; this.mods = []; this.available = []; this.timing = { importMs: 0, prepareMs: 0, startMs: 0 }; }

  async load({ only, exclude = [], core = [], fallback = [] } = {}) {
    const E = this.engine, t00 = performance.now();
    const none = [];
    let found = await discover(none);
    if (found === none || !Array.isArray(found)) found = await present(fallback);
    this.available = found;
    // folders starting with '_' are hidden test modules, loadable only by naming them in ?modules=
    for (const id of only || []) if (id.startsWith('_') && /^_\w+$/.test(id)) this.available = [...this.available, id];
    let ids = this.available.filter((id) => !exclude.includes(id));
    if (only) {
      for (const id of only) if (!this.available.includes(id)) reportWarning('modules', `unknown module '${id}'. Available: ${this.available.join(', ')}`);
      ids = ids.filter((id) => only.includes(id) || core.includes(id));
    }
    E.onLoad?.({ phase: 'import', ids });
    const loaded = await Promise.all(ids.map(async (id) => {
      const rec = { id, state: 'loading', cpuMs: 0, initMs: 0, startMs: 0, errors: 0 };
      const t = performance.now();
      try {
        const ns = await import(`../modules/${id}/index.js`);
        rec.def = ns.default;
        if (!rec.def) throw new Error('index.js has no default export');
        rec.state = 'loaded';
      } catch (e) { rec.state = 'failed'; rec.error = String(e.message || e); reportError(id, e, 'while importing module'); }
      rec.importMs = performance.now() - t;
      E.onLoad?.({ phase: 'imported', id });
      return rec;
    }));
    // pull in hard deps of selected modules
    if (only) {
      for (let i = 0; i < loaded.length; i++) for (const d of loaded[i].def?.deps || []) {
        if (!loaded.some((m) => m.id === d) && this.available.includes(d) && !exclude.includes(d)) {
          const rec = { id: d, state: 'loaded', cpuMs: 0, initMs: 0, startMs: 0, errors: 0 };
          try { rec.def = (await import(`../modules/${d}/index.js`)).default; } catch (e) { rec.state = 'failed'; reportError(d, e); }
          loaded.push(rec);
        }
      }
    }
    this.timing.importMs = performance.now() - t00;
    // order: by `order`, but deps first
    loaded.sort((a, b) => (a.def?.order ?? 100) - (b.def?.order ?? 100) || a.id.localeCompare(b.id));
    const out = [], seen = new Set();
    const visit = (m) => { if (seen.has(m.id)) return; seen.add(m.id); for (const d of m.def?.deps || []) { const dm = loaded.find((x) => x.id === d); if (dm) visit(dm); } out.push(m); };
    loaded.forEach(visit);
    this.mods = out;
    E.onLoad?.({ phase: 'plan', ids: out.filter((m) => m.state !== 'failed').map((m) => m.id) });

    const t1 = performance.now();
    for (const m of this.mods) {
      if (m.state === 'failed' || typeof m.def.prepare !== 'function') continue;
      m.ctx = E.createContext(m.id);
      const t = performance.now();
      m.prep = Promise.resolve().then(() => m.def.prepare(m.ctx)).then((v) => { m.ctx.prepared = v; }, (e) => { m.prepError = e || new Error('prepare failed'); })
        .finally(() => { m.prepareMs = performance.now() - t; });
    }

    const checks = [];
    const early = !E.params?.has('noearly');
    // warm(ctx): optional, not awaited. Once the renderer is in place every later module may start independent
    // GPU work (texture bakes, kernel compiles) that its init picks up afterwards.
    let warmed = !early || !!E.params?.has('nowarm');
    const warm = () => {
      warmed = true;
      for (const m of this.mods) {
        if (m.state !== 'loaded' || typeof m.def.warm !== 'function') continue;
        m.ctx ||= E.createContext(m.id);
        E.gpu.owner = m.id;
        try { Promise.resolve(m.def.warm(m.ctx)).catch((e) => console.warn(`[${m.id}] warm-up skipped:`, e)); } catch (e) { console.warn(`[${m.id}] warm-up skipped:`, e); }
        E.gpu.owner = 'engine';
      }
    };
    for (const m of this.mods) {
      if (m.state === 'failed') continue;
      if (!warmed && (m.def.order ?? 100) > 0) warm();
      E.onProgress?.(`Loading ${m.id}`);
      E.onLoad?.({ phase: 'init', id: m.id });
      if (m.prep) { const t = performance.now(); await m.prep; this.timing.prepareMs += performance.now() - t; if (m.prepError) { this._fail(m, m.prepError, 'prepare'); continue; } }
      const c = await this._init(m);
      if (c) checks.push(c);
      E.onLoad?.({ phase: 'inited', id: m.id, ms: m.initMs });
      // compile what exists so far while the remaining modules build
      if (early && E.renderer?.prewarmBackground) { try { E.renderer.prewarmBackground(); } catch (e) { reportError('renderer', e); } }
    }
    if (this.background?.length && E.capture) await Promise.all(this.background);
    const t2 = performance.now();
    for (const m of this.mods) if (m.state === 'running' && m.def.start) {
      E.gpu.owner = m.id;
      const t = performance.now();
      try { await m.def.start(m.ctx); } catch (e) { this._fail(m, e, 'start'); }
      m.startMs = performance.now() - t;
      E.gpu.owner = 'engine';
    }
    this.timing.startMs = performance.now() - t2;
    await Promise.allSettled(checks);
  }

  async _init(m) {
    const gpu = this.engine.gpu;
    m.ctx ||= this.engine.createContext(m.id);
    gpu.owner = m.id;
    const t0 = performance.now();
    let check = null;
    try {
      const { error, checked } = await gpu.scoped(m.id, () => m.def.init?.(m.ctx), { defer: true });
      if (error) m.gpuError = error.message;
      if (checked) check = checked.then((e) => { if (e) m.gpuError = e.message; });
      m.state = 'running';
    } catch (e) { this._fail(m, e, 'init'); }
    m.initMs = performance.now() - t0;
    gpu.owner = 'engine';
    await new Promise((r) => setTimeout(r, 0));
    return check;
  }

  _fail(m, e, phase) {
    reportError(m.id, e, `module '${m.id}' failed during ${phase} and was disabled`);
    m.state = 'failed'; m.error = String(e?.message || e);
    this.engine.cleanupOwner(m.id);
  }

  _call(m, hook, dt) {
    const t0 = performance.now();
    this.engine.gpu.owner = m.id;
    try { m.def[hook](dt, m.ctx); m.errors = Math.max(0, m.errors - 0.01); }
    catch (e) {
      reportError(m.id, e, `in ${hook}()`);
      if (++m.errors > 5) { m.state = 'failed'; m.error = String(e?.message || e); reportError(m.id, `module '${m.id}' update disabled after repeated errors`); }
    }
    this.engine.gpu.owner = 'engine';
    return performance.now() - t0;
  }
  update(dt, hook = 'update') {
    for (const m of this.mods) {
      if (m.state !== 'running' || !m.def[hook]) continue;
      if (dt <= 0 && !m.def.alwaysUpdate) { if (hook === 'update') m.cpuMs *= 0.95; continue; }
      const ms = this._call(m, hook, dt);
      if (hook === 'update') m.cpuMs += (ms - m.cpuMs) * 0.1; else m.cpuMs += ms * 0.1;
      if (ms > (m.peakMs || 0)) m.peakMs = ms;
    }
  }
  get(id) { return this.mods.find((m) => m.id === id); }
  isRunning(id) { return this.get(id)?.state === 'running'; }
  list() { return this.mods.map((m) => ({ id: m.id, state: m.state, initMs: Math.round(m.initMs), startMs: Math.round(m.startMs || 0), cpuMs: +m.cpuMs.toFixed(3), peakMs: +(m.peakMs || 0).toFixed(1), error: m.error || m.gpuError })); }
}
