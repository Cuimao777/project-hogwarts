// Shared plumbing for the special pack: helix maths, kinematic carriers, standalone meshes, lights, player access.
import { Geo, m4, TAU, clamp, lerp, rng, SPRITE } from '../../lib.js';
import { helixY } from '../../layout/stairs.js';

export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const MOON = [0.55, 0.7, 1.0], AMBER = [1.0, 0.62, 0.3];

// ------------------------------------------------------------------ helix helpers
/** Parameter t of the turn of helix h nearest height y at (x,z), or null outside the annulus. */
export function helixT(h, x, z, y, pad = 0.05) {
  const dx = x - h.c[0], dz = z - h.c[1], r = Math.hypot(dx, dz);
  if (r > h.r1 + pad || r < h.r0 - 0.3) return null;
  const dir = Math.sign(h.sweep), sw = Math.abs(h.sweep);
  let a = ((Math.atan2(dz, dx) - h.a0) * dir) % TAU; if (a < 0) a += TAU;
  let best = null, bd = Infinity;
  for (let k = a; k <= sw + 1e-6; k += TAU) { const t = k / sw, d = Math.abs(helixY(h, t) - y); if (d < bd) { bd = d; best = t; } }
  return best;
}
export const hAng = (h, t) => h.a0 + h.sweep * t;
export const hPt = (h, t, r = (h.r0 + h.r1) / 2, dy = 0) => { const a = h.a0 + h.sweep * t; return [h.c[0] + Math.cos(a) * r, helixY(h, t) + dy, h.c[1] + Math.sin(a) * r]; };
export const polar = (c, a, r, y) => [c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r];
/** Like helixAt, with a per-turn filter fn(t, y) -> y | -Infinity. */
export function helixScan(h, x, z, maxY, fn) {
  const dx = x - h.c[0], dz = z - h.c[1], r = Math.hypot(dx, dz);
  if (r > h.r1 + 0.05 || r < h.r0 - 0.3) return -Infinity;
  const dir = Math.sign(h.sweep), sw = Math.abs(h.sweep);
  let a = ((Math.atan2(dz, dx) - h.a0) * dir) % TAU; if (a < 0) a += TAU;
  let best = -Infinity;
  for (let k = a; k <= sw + 1e-6; k += TAU) { const t = k / sw, y = fn(t, helixY(h, t)); if (y <= maxY && y > best) best = y; }
  return best;
}

// ------------------------------------------------------------------ kinematic carrier
/**
 * A dynamic collider whose top is an arbitrary function top(x, z). Its body sits far below so that it never
 * pushes anyone sideways; riders inherit its translation and its rotation about `center`.
 */
export function makeCarrier(W, center, radius, top, o = {}) {
  const C = W.C.world || W.C;
  if (!C._specialTop) {
    const t0 = C.topAt;
    C.topAt = function (c, x, z) { return c.topFn ? c.topFn(x, z) : t0.call(this, c, x, z); };
    C._specialTop = true;
  }
  const c = W.C.addCylinder([center[0], center[1] - 400, center[2]], radius, 0.1, { dynamic: true, tag: o.tag || 'int:carrier', enabled: o.enabled ?? true, surface: o.surface || 'stone' });
  c.topFn = top;
  const api = {
    c,
    get on() { return c.enabled; }, set on(v) { c.enabled = !!v; },
    /** Move the body (riders follow). */
    move(y, yaw) { W.C.move(c, [center[0], y - 400, center[2]], yaw); },
    /** Place without carrying. */
    jump(y, yaw) { c.center[1] = y - 400; c.yaw = yaw; c.delta[0] = c.delta[1] = c.delta[2] = 0; c.deltaYaw = 0; C._bounds(c); },
    /** Impart motion for this frame while the body stays put (conveyors). */
    push(dy, dyaw) { c.delta[1] += dy; c.deltaYaw += dyaw; C._moved = true; },
  };
  return api;
}

// ------------------------------------------------------------------ context
export function createKit(W) {
  const K = {
    W, L: W.L, nav: W.nav, C: W.C, ctx: W.ctx, clock: { weekday: 0, night: 0 },
    ticks: [], settles: [], tests: [], inits: [], testing: false, fake: null, time: 0, views: [],
    byKey: new Map(W.L.stairs.filter((s) => s.key).map((s) => [s.key, s])),
  };
  K.stair = (key) => { const st = K.byKey.get(key), f = st?.flights[0]; return f && f.core ? { st, f, core: f.core } : null; };
  K.world = () => K.override || K.ctx?.world || W.nav.context?.world || K.clock;
  K.cellOf = (S) => W.bySpace.get(S) || S?.vcell || null;
  K.coreCell = (core) => (core.space && W.bySpace.get(core.space)) || core.vcell || null;

  /** The walking player, or null. */
  K.player = () => {
    if (K.fake) return K.fake;
    const gp = K.ctx?.services.get('gameplay'), p = gp?.player;
    return p && p.active && p.state === 'walk' ? p : null;
  };
  K.eye = () => K.ctx?.camera.position || K.fake?.position || [0, -1e4, 0];
  K.near = (p, r) => { const e = K.eye(); return Math.abs(e[0] - p[0]) < r && Math.abs(e[2] - p[2]) < r && Math.abs(e[1] - p[1]) < r; };
  K.toast = (zh, en, secs = 3) => { K.lastToast = en; try { K.ctx?.services.get('gameplay')?.toast?.([zh, en], { secs }); } catch { /* optional */ } };
  K.sound = (name, position, volume = 0.6) => { if (K.ctx && K.near(position, 40)) K.ctx.events.emit('audio:play', { name, position, volume }); };
  K.burst = (kind, position, color) => { if (K.ctx?.services.has('magic')) K.ctx.events.emit('fx:burst', { kind, position, color }); };
  K.npcsNear = (p, r) => { try { return K.ctx?.services.get('npcs')?.query?.(p, r) || []; } catch { return []; } };
  K.edge = (id, on, state) => { if (id) W.nav.setEdgeEnabled(id, on, state || (on ? 'open' : 'closed')); };

  /** Static geometry merged into a cell's shell. fn(g, fx, cell) draws in world coordinates. */
  K.dress = (cell, fn) => {
    if (!cell) return;
    if (cell.core) { (cell.core.extra ||= []).push((g) => fn(g, null, cell)); return; }
    (cell.shellExtra ||= []).push((g, fx) => { g.resetTransform(); fn(g, fx, cell); });
  };
  K.dressCore = (core, fn) => (core.extra ||= []).push(fn);
  K.onCoreLights = (core, fn) => (core.lightHook = fn);

  /** Invisible blocker across a doorway. */
  K.blocker = (pos, dir, w, h, tag, d = 0.12) => W.C.addBox([pos[0], pos[1] + h / 2, pos[2]], [w / 2, h / 2, d], { yaw: Math.atan2(dir[0], dir[1]), tag: 'int:' + tag, walkable: false });

  K.tick = (dt) => { K.time += dt; for (let i = 0; i < K.ticks.length; i++) { try { K.ticks[i](dt); } catch (e) { W.fail('special tick', e); K.ticks.splice(i--, 1); } } };
  K.settle = () => { for (const f of K.settles) try { f(); } catch (e) { W.fail('special settle', e); } };

  // ---- live-only helpers (valid after init)
  K.mesh = (build, cell, o = {}) => {
    const ctx = K.ctx, g = new Geo(2048, { rng: rng(o.name || 'special') });
    build(g);
    if (!g.icount) return { set() {}, show() {}, glow() {}, batch: null };
    const n = o.count || 1, params = [cell?.slot || 0, o.glow !== undefined ? 1 : 0, o.glow || 0, 0];
    const opts = { name: 'int.special.' + (o.name || 'part'), layers: 'interior', castShadow: false, visible: false, boundsPadding: o.pad ?? 1, maxDistance: o.dist || 80, dynamic: true };
    const batch = n > 1 ? ctx.scene.addInstances(g, { ...opts, capacity: n, count: n }) : ctx.scene.add(g, { ...opts, params, matrix: o.matrix });
    if (n > 1) for (let i = 0; i < n; i++) batch.setParams(i, ...params);
    const cells = [].concat(o.cells || cell).filter(Boolean);
    const M = new Float32Array(16);
    const v = {
      batch, cells, want: true, shown: false, slot: params[0],
      set(m, i = 0) { batch.setMatrix(i, m); },
      at(p, rot = 0, s = 1, i = 0) { batch.setMatrix(i, m4.compose(p, rot, s, M)); },
      show(b) { v.want = !!b; v.sync(); },
      sync() { const on = v.want && cells.some((c) => c.res?.on); if (on !== v.shown) { v.shown = on; batch.visible = on; } },
      glow(k, i) { if (i === undefined) for (let j = 0; j < n; j++) batch.setParams(j, v.slot, 1, k, 0); else batch.setParams(i, v.slot, 1, k, 0); },
    };
    K.views.push(v);
    return v;
  };
  let seed = 1;
  K.light = (cell, p, o = {}) => {
    const host = { get level() { return cell.level; }, get zg() { return cell.zg; }, gate: () => !!cell.res?.on };
    const l = { wx: p[0], wy: p[1], wz: p[2], c: o.color || AMBER, i: o.i ?? 8, r: o.r ?? 8, fl: o.flicker ?? 0.05, mode: o.mode || 'always', min: o.min ?? 0.5, size: o.size ?? 0.3, on: o.on ?? 1, seed: (seed += 3.7), cell: host, far: o.far || 40, vol: o.vol };
    W.extraLights.push(l); return l;
  };
  K.sprite = (kind, cell, p, w, h = w, o = {}) => {
    const s = { k: SPRITE[kind] || 1, wx: p[0], wy: p[1], wz: p[2], w, h, i: o.i ?? 1, c: o.color || [1, 1, 1], a: o.a ?? 1, min: 1, seed: ((seed += 0.618) % 1), on: 1, force: o.on ?? 0, cell, host: cell, level: o.on ?? 0 };
    W.extraSprites.push(s); (K.sprites ||= []).push(s);
    s.set = (k) => { s.level = k; const f = s.host.res?.on ? k : 0; if (Math.abs(f - s.force) > 0.01 || (f === 0) !== (s.force === 0)) { s.force = f; W.R.writeSprite(s); } };
    s.move = (q) => { s.wx = q[0]; s.wy = q[1]; s.wz = q[2]; W.R.moveSprite(s); };
    s.force = 0;
    return s;
  };
  K.item = (o) => K.ctx.interact.register({ kind: 'switch', radius: 0.6, tags: [], state: {}, ...o, id: 'interiors.special.' + o.id });
  return K;
}

export function startKit(K, ctx) {
  const W = K.W;
  K.ctx = ctx;
  W.pre.add((dt) => K.tick(dt));
  W.settleFns.push(() => K.settle());
  for (const f of K.inits) try { f(ctx); } catch (e) { W.fail('special init', e); }
  const sync = () => { for (const v of K.views) v.sync(); for (const s of K.sprites || []) s.set(s.level); };
  W.R.hooks.show.push(sync); W.R.hooks.hide.push(sync);
  let n = 0;
  W.frameFns.push((dt) => { if (n++ % 20 === 0) sync(); if (dt <= 0 && K.idle) K.idle(); });
  sync();
}

/** Height of an opening outline at x. */
export function topAt(pts, x) { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && Math.abs(b[0] - a[0]) > 1e-6) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; }
