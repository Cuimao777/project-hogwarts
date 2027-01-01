// Creature module host: shared renderer, registry, time-jump handling and the public `creatures` service.
import { CreatureRenderer } from './core/render.js';
import { Airspace } from './core/airspace.js';
import { Prewarm } from './core/prewarm.js';
import { frustumPlanes, sphereInFrustum } from '../../engine/math.js';

const SYSTEMS = [
  ['owls', () => import('./birds/index.js')],
  ['squid', () => import('./lake/squid.js')],
  ['ghosts', () => import('./ghosts/index.js')],
  ['birds', () => import('./birds/wild.js')],
  ['land', () => import('./land/index.js')],
  ['lake', () => import('./lake/index.js')],
];

const wanted = (ctx) => { const only = ctx.params.get('creatures')?.split(','); return SYSTEMS.filter(([name]) => !only || only.includes(name)); };

/** Runs alongside every other module's prepare: fetch sources and start building models. Creates no GPU resources. */
export function prepareCreatures(ctx) {
  const list = wanted(ctx), mods = {};
  for (const [name, load] of list) { mods[name] = load(); mods[name].catch(() => {}); }
  const PW = new Prewarm(ctx);
  try { PW.prefetch(list.map(([n]) => n)); } catch (e) { PW.fail(String(e)); }
  return { mods, PW };
}

export async function createCreatures(ctx) {
  const t0 = performance.now();
  const prep = ctx.prepared?.PW ? ctx.prepared : prepareCreatures(ctx);
  ctx.gpu.claimLabels?.(ctx.id, 'creatures.');
  const R = CreatureRenderer.begin(ctx);
  R.ready.catch(() => {});
  const air = new Airspace(ctx.plan, ctx.terrain);
  const planes = new Float32Array(24);
  const sys = {
    ctx, R, air, systems: [], kinds: new Map(), alias: {}, timing: {}, frame: 0, enabled: true,
    frustum: (x, y, z, r) => sphereInFrustum(planes, x, y, z, r),
    /** provider: { list() -> [id], get(id) -> info, spawn(o) -> id, remove(id), count() } */
    register(kind, prov, aliases = []) { sys.kinds.set(kind, prov); for (const a of aliases) sys.alias[a] = kind; prov.kind = kind; },
    owner: new Map(),
    camDist(x, y, z) { const c = ctx.camera.position; return Math.hypot(x - c[0], y - c[1], z - c[2]); },
    /** Where the observer is: the player in explore mode, otherwise the camera. */
    observer() { return ctx.camera.position; },
    sound(name, p, volume = 0.6, range = 80) {
      if (sys.camDist(p[0], p[1], p[2]) > range) return;
      const now = ctx.clock.time; sys._snd ||= {};
      if (now - (sys._snd[name] ?? -9) < 1.0 && now >= (sys._snd[name] ?? -9)) return;
      sys._snd[name] = now; ctx.events.emit('audio:play', { name, position: [p[0], p[1], p[2]], volume });
    },
  };
  const PW = (sys.prewarm = prep.PW);
  sys.breathe = () => new Promise((r) => setTimeout(r, 0));
  // Shader compiles and model builds overlap. Each system then waits its turn, so kinds and controls keep a fixed order.
  const list = wanted(ctx);
  let prev = Promise.resolve(), finished = 0;
  const made = await Promise.all(list.map(([name]) => {
    const t = performance.now(), before = prev; let waited = 0;
    let release; prev = new Promise((r) => (release = r));
    return (async () => {
      let s = null;
      try {
        const mod = await prep.mods[name];
        s = await mod.create(sys, async () => { const w = performance.now(); await before; waited = performance.now() - w; });
        if (s) { s.name = name; sys[name] = s; }
      } catch (e) { ctx.error(e); }
      sys.timing[name] = Math.round(performance.now() - t - waited);
      ctx.progress?.(++finished / list.length, name);
      await before; release();
      return s;
    })();
  }));
  try { await R.ready; } catch (e) { PW.stop(); throw e; }
  for (const s of made) if (s) sys.systems.push(s);
  R.flush();

  const resolve = (kind) => { const k = String(kind || '').toLowerCase().replace(/[\s-]+/g, '_'); return sys.kinds.get(k) || sys.kinds.get(sys.alias[k]) || sys.kinds.get(k.replace(/s$/, '')) || sys.kinds.get(sys.alias[k.replace(/s$/, '')]); };
  const spawned = new Map();
  const api = {
    count(kind) {
      if (kind) { const p = resolve(kind); return p ? p.count() : 0; }
      let n = 0; for (const p of sys.kinds.values()) if (!p.uncounted) n += p.count(); return n;
    },
    kinds: () => [...sys.kinds.keys()],
    counts() { const o = {}; for (const [k, p] of sys.kinds) o[k] = p.count(); return o; },
    list(kind) {
      if (kind) { const p = resolve(kind); return p ? p.list() : []; }
      const out = []; for (const p of sys.kinds.values()) if (!p.bulk) for (const id of p.list()) out.push(id); return out;
    },
    get(id) {
      const p = spawned.get(id) || sys.owner.get(id);
      if (p) return p.get(id) || null;
      for (const q of sys.kinds.values()) { const r = q.get(id); if (r) return r; }
      return null;
    },
    spawn(kind, o = {}) {
      if (kind && typeof kind === 'object') { o = kind; kind = o.kind; }
      const p = resolve(kind);
      if (!p || !p.spawn) { console.warn(`[creatures] unknown kind '${kind}'. Known: ${[...sys.kinds.keys()].join(', ')}`); return null; }
      const id = p.spawn({ ...o, kind: String(kind).toLowerCase() });
      if (id !== null && id !== undefined) { spawned.set(id, p); ctx.events.emit('creature:spawned', { id, kind: p.kind, position: o.position }); }
      return id ?? null;
    },
    remove(id) { const p = spawned.get(id); if (p?.remove) { spawned.delete(id); return p.remove(id) !== false; } for (const q of sys.kinds.values()) if (q.remove && q.get(id)) return q.remove(id) !== false; return false; },
    despawn(id) { return api.remove(id); },
    clear() { for (const id of [...spawned.keys()]) api.remove(id); },
    query(pos, r = 50, kind) {
      const out = [];
      for (const p of kind ? [resolve(kind)].filter(Boolean) : sys.kinds.values()) {
        if (p.bulk && !kind) continue;
        for (const id of p.list()) { const c = p.get(id); if (c?.position) { const d = Math.hypot(c.position[0] - pos[0], c.position[1] - pos[1], c.position[2] - pos[2]); if (d <= r) out.push({ ...c, distance: d }); } }
      }
      return out.sort((a, b) => a.distance - b.distance);
    },
    nearest(pos, kind) { return api.query(pos, 5000, kind)[0] || null; },
    settle() { for (const s of sys.systems) s.settle?.(); },
    /** Stop wild animals reacting to the observer (for staging shots). */
    setCalm(v = true) { sys.calm = !!v; },
    /** Change what a land animal is doing. Returns false for an unknown id or action, or an animal in flight. */
    act(id, action, seconds) { return !!sys.land?.command(id, action, seconds); },
    /** Keep resident land animals out of a circle until release() is called on the returned handle. */
    hide(o = {}) {
      o = o || {};
      const v = o.position ?? o.pos ?? ctx.camera.position;
      const p = Array.isArray(v) || ArrayBuffer.isView(v) ? (v.length === 2 ? [v[0], 0, v[1]] : [v[0], v[1], v[2]]) : [v.x, v.y || 0, v.z];
      const r = o.radius ?? o.r ?? 80;
      const kinds = o.kind === undefined || o.kind === null ? null : new Set([].concat(o.kind).map((k) => resolve(k)?.kind).filter(Boolean));
      if (sys.land?.hideZone && isFinite(p[0]) && isFinite(p[2])) return sys.land.hideZone(p, +r, kinds);
      return { count: 0, ids: [], active: false, release: () => false };
    },
    /** Resolves when the lazily built animal models are ready. Optional kinds are built first. */
    prewarm(kinds) {
      const keys = [];
      for (const k of kinds === undefined ? [] : [].concat(kinds)) { const p = resolve(k); for (const s of sys.systems) if (s.modelKeys) keys.push(...s.modelKeys(p ? p.kind : k)); }
      return PW.ready(keys);
    },
    /** Brightness of lake life seen through submerged windows (1 default, 0 plain lighting). */
    setGlassGain(v = 1) { sys.glassK = Math.max(0, +v || 0); },
    stats: () => ({ timing: sys.timing, loadMs: sys.loadMs, counts: api.counts(), drawn: R.herds.reduce((a, h) => a + h.n, 0), vertices: R.vcount, prewarm: PW.report(), ...Object.fromEntries(sys.systems.filter((s) => s.stats).map((s) => [s.name, s.stats()])) }),
    debug: sys,
  };
  sys.api = api;
  ctx.services.provide('creatures', api);
  ctx.events.on('creature:spawn', (e) => { if (e) { const id = api.spawn(e.kind || e.type, e); if (typeof e === 'object') e.id = id; } });
  ctx.events.on('creature:remove', (e) => api.remove(e?.id ?? e));
  ctx.stats('animals', () => api.count());
  ctx.events.on('terrain:changed', () => air.resetTerrain());

  let lastHour = ctx.world.hour, pending = false, seasonJump = false;
  ctx.events.on('time:set', () => { pending = true; });
  ctx.events.on('season:changed', () => { seasonJump = true; });

  const guard = (s, fn, ...a) => { if (s.dead || !s[fn]) return; try { s[fn](...a); } catch (e) { s.errs = (s.errs || 0) + 1; ctx.error(e); if (s.errs > 5) { s.dead = true; console.warn(`[creatures] ${s.name} disabled`); } } };

  sys.loadMs = Math.round(performance.now() - t0);
  return {
    sys,
    async start() {
      const t = performance.now();
      for (const s of sys.systems) guard(s, 'start');
      // install behind the loading screen whatever the workers have finished or are about to
      try { await PW.settle(1500); R.headroom(PW.left()); } catch (e) { ctx.error(e); }
      sys.timing.start = Math.round(performance.now() - t);
      lastHour = ctx.world.hour; pending = false;
      R.flush();
    },
    update(dt) {
      const W = ctx.world;
      let dh = Math.abs(W.hour - lastHour); dh = Math.min(dh, 24 - dh);
      const expect = W.dayLength > 0 ? (dt * 24) / W.dayLength : 0;
      if (dh > expect + (pending ? 0.2 : 0.5)) { for (const s of sys.systems) guard(s, 'settle'); seasonJump = false; }
      else if (seasonJump) { for (const s of sys.systems) guard(s, 'season'); }
      pending = false; seasonJump = false; lastHour = W.hour;
      sys.frame++;
      if (PW.done.length) PW.drain(ctx.isCapture ? Infinity : 2);
      if (dt > 0) for (const s of sys.systems) guard(s, 'update', dt);
      const cam = ctx.camera; cam.update(cam.aspect); frustumPlanes(cam.viewProj, planes);
      sys.sprites?.begin();
      for (const s of sys.systems) guard(s, 'render', dt);
      sys.sprites?.end();
      R.flush();
    },
  };
}
