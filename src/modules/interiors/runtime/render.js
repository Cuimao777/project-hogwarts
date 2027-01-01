// Streaming, culling, instancing and lighting of built cells.
import { m4, clamp, smoothstep, Geo } from '../core/geo.js';
import { Visibility, shut } from './visibility.js';
import { occluderSteps } from './occluder.js';
import { prepMesh, prepMeshSteps } from './meshprep.js';

const _m = new Float32Array(16);

export function toMesh(ctx, g, name) {
  if (!g || !g.icount) return null;
  return ctx.scene.createMesh(g.icount > 6000 && g.buf ? prepMesh(g) : g, { name });
}
const OCC = { name: 'int.occ', layers: 'interior', visible: false, shadowOnly: true, doubleSided: true, castShadow: true, shadowDistance: 100 };
const drain = (it) => { let r; while (!(r = it.next()).done); return r.value; };

export class Renderer {
  constructor(W, ctx, mats, fx) {
    this.W = W; this.ctx = ctx; this.mats = mats; this.fxs = fx;
    this.live = new Set();   // cells with GPU resources
    this.vis = [];           // visible cells
    this.queue = [];
    this.pools = new Map();
    this.budget = ctx.isCapture ? 1e9 : 5;
    this.range = 55; this.outRange = 70; this.maxLive = 140;
    this.gain = 1.25; this.force = ctx.params.has('intlight') ? +ctx.params.get('intlight') : null;
    this.last = [1e9, 0, 0]; this.tick = 0; this.dirty = true; this.cur = null;
    this.nLights = 0; this.nSprites = 0; this.tris = 0;
    this.time = 0; this.selTick = 0; this.lingering = 0; this.ahead = []; this.pre = []; this.job = null; this.rest = 1; this.prebuilt = 0; this.occJobs = [];
    this.defer = !ctx.isCapture || ctx.params.has('intprefetch');
    this.legacy = ctx.params.has('intlegacy'); this.fullShadows = ctx.params.has('intfullshadow');
    this.prefetch = !this.legacy && (!ctx.isCapture || ctx.params.has('intprefetch')) && !ctx.params.has('intnoprefetch');
    this.only = ctx.params.get('intonly')?.split(',') || null;
    this.spriteCap = 6000;
    this.sprites = ctx.scene.addInstances(fx.spriteMesh, { name: 'int.sprites', capacity: this.spriteCap, count: 0, dynamic: true, castShadow: false, boundsPadding: 3, layers: 'interior', maxDistance: 160 });
    this.spriteList = [];
    this.lightFns = [];
    this.movers = new Set();
    this.hooks = { show: [], hide: [], drop: [] };
    for (const c of W.cells) this.initCell(c);
    ctx.lights.addProvider((w) => this.writeLights(w));
    // shadow-only lids keep sunlight out of sealed rooms (and out of the volumetric fog inside them)
    const bx = ctx.mesh(32); bx.material('int_stone'); bx.box(0, 0.5, 0, 1, 1, 1);
    this.lids = ctx.scene.addInstances(bx, { name: 'int.lids', capacity: 512, count: 0, dynamic: true, shadowOnly: true, castShadow: true, doubleSided: true });
    this.occMat = ctx.materials.id('int_stone');
    const pg = new Geo(16); pg.m('void').card([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0]);
    this.plugs = ctx.scene.addInstances(pg, { name: 'int.plugs', capacity: 96, count: 0, dynamic: true, castShadow: false, layers: 'interior' });
  }

  initCell(c) {
    const L = this.ctx.lights, S = c.S;
    c.src = S.lightGroup ? L.group(S.lightGroup) : null;
    // private group per zone carries the zone id for leak-free lighting
    c.zg = L.group('int:z' + c.zone).id; this.mats.setZone(c.zg, c.zone);
    c.gid = c.src ? c.src.id : 0;
    c.level = 0;
    this.writeLook(c);
  }
  writeLook(c) {
    const S = c.S, l = c.look, lb = S.localBounds ? S.localBounds() : [-5, -5, 5, 5];
    const ctr = S.F.w((lb[0] + lb[2]) / 2, (lb[1] + lb[3]) / 2);
    this.mats.setRoom(c.slot, { ...l, center: ctr, y: S.y, h: S.h, half: [(lb[2] - lb[0]) / 2, (lb[3] - lb[1]) / 2], yaw: S.yaw, group: c.gid || c.zg, zone: l.zone ?? c.zone, min: this.force ?? l.min, gain: this.force != null ? 0 : l.gain ?? 1 });
    c.lookDirty = false;
  }
  levelOf(c) {
    if (this.force != null) return this.force;
    const g = c.src ? (c.src.enabled ? c.src.intensity : 0) : 1;
    return Math.max(c.look.min || 0, g * (c.look.gain ?? 1));
  }

  // ---------------------------------------------------------------- residency
  realize(c) {
    if (c.res) return c.res;
    const job = c.job || (c.job = this._realize(c, false));
    try { return drain(job); } finally { c.job = null; this.jobs?.delete(c); }
  }
  /** Advance a background build by up to ms. Returns true when finished. */
  step(c, ms) {
    if (!c.job) { c.job = this._realize(c, true); (this.jobs ||= new Set()).add(c); }
    const job = c.job, t0 = performance.now();
    for (;;) { if (job.next().done) { c.job = null; this.jobs.delete(c); return true; } if (performance.now() - t0 > ms) return false; }
  }
  *prep(g, name, sliced) {
    if (!g || !g.icount) return null;
    if (!sliced || g.icount < 60000) return toMesh(this.ctx, g, name);
    const geo = yield* prepMeshSteps(g);
    return this.ctx.scene.createMesh(geo, { name });
  }
  *_realize(c, sliced) {
    const t0 = performance.now(), ctx = this.ctx;
    const b = sliced && c.def ? yield* this.W.buildSteps(c, 0, true) : this.W.build(c, 0);
    c.buildMs = performance.now() - t0;
    if (sliced) yield;
    const res = { rec: b.rec, batches: [], meshes: [], tris: 0, on: false, emitters: [] };
    const add = (m, name, o) => { if (!m) return null; res.meshes.push(m); res.tris += m.triangleCount; const bt = ctx.scene.add(m, { name, layers: 'interior', visible: false, ...o }); res.batches.push(bt); return bt; };
    const sun = c.look.sun > 0;
    res.shell = add(yield* this.prep(b.shell, 'int.' + c.id, sliced), 'int.' + c.id, { castShadow: false, shelter: false });
    if (sun && res.shell) {
      if (sliced) yield;
      let occ = res.meshes[0];
      if (!this.fullShadows && c.def?.shadows !== 'full' && b.shell.icount >= 90000) {
        const job = occluderSteps(b.shell, c.S, b.shellIdx || 0, (id) => { const m = ctx.materials.list[id]; return !m || !m.castShadow; }, { mat: this.occMat });
        // needed right now: cast with the full mesh for a moment and swap the proxy in later
        if (!sliced && this.defer) res.occJob = job;
        else {
          let geo = null; try { geo = yield* job; } catch (e) { this.W.warn('occluder ' + c.id + ': ' + e.message); }
          if (geo) { occ = ctx.scene.createMesh(geo, { name: 'int.occ.' + c.id }); res.meshes.push(occ); res.occStats = geo.stats; }
        }
      }
      const bt = (res.occ = ctx.scene.add(occ, OCC));
      res.batches.push(bt);
      if (res.occJob) this.occJobs.push(c);
    }
    b.shell = null;
    if (sliced) yield;
    res.detail = add(yield* this.prep(b.detail, 'int.' + c.id + '.d', sliced), 'int.' + c.id + '.d', { castShadow: sun && c.hero, shadowDistance: 30, shelter: false });
    res.fx = add(toMesh(ctx, b.fx, 'int.' + c.id + '.fx'), 'int.' + c.id + '.fx', { castShadow: false });
    b.detail = b.fx = null;
    for (const m of b.rec.movers) { const fresh = !(m.key && this.moverMeshes?.has(m.key)); this.makeMover(c, res, m); if (sliced && fresh) yield; }
    if (sliced) {
      // have the instanced props ready before the room is shown
      const seen = new Map();
      for (const it of b.rec.props) if (!this.pools.has(it.def)) seen.set(it.def, (seen.get(it.def) || 0) + 1);
      for (const [def, n] of seen) if (!this.pools.has(def)) { try { this.pool(def, n); } catch (e) { /* reported when shown */ } yield; }
      for (const it of b.rec.items) if (it.def && !this.pools.has(it.def)) { try { this.pool(it.def); } catch (e) { /* reported when shown */ } yield; }
    }
    c.res = res;
    this.live.add(c); this.tris += res.tris;
    if (c.lookDirty) this.writeLook(c);
    return res;
  }
  drop(c) {
    const r = c.res; if (!r) return;
    this.setOn(c, false);
    for (const h of this.hooks.drop) h(c, r);
    for (const b of r.batches) b.remove();
    for (const m of r.meshes) m.destroy();
    this.tris -= r.tris; c.res = null; this.live.delete(c);
  }
  setOn(c, on) {
    const r = c.res; if (!r || r.on === on) return;
    r.on = on;
    for (const b of r.batches) b.visible = on;
    if (on) { for (const e of r.rec.emits) r.emitters.push(this.ctx.particles.createEmitter({ maxDistance: 60, ...e, position: [e.wx, e.wy, e.wz] })); for (const h of this.hooks.show) h(c, r); }
    else { for (const e of r.emitters) e.remove(); r.emitters = []; for (const h of this.hooks.hide) h(c, r); }
    this.dirty = true;
  }

  // ---------------------------------------------------------------- movers
  makeMover(c, res, m) {
    let mesh;
    const key = m.key;
    this.moverMeshes ||= new Map();
    if (key && this.moverMeshes.has(key)) mesh = this.moverMeshes.get(key);
    else {
      const g = new Geo(2048); try { m.build(g); } catch (e) { this.W.fail('mover ' + c.id, e); }
      mesh = toMesh(this.ctx, g, 'int.mover'); if (!mesh) return;
      if (key) this.moverMeshes.set(key, mesh); else res.meshes.push(mesh);
    }
    res.tris += mesh.triangleCount;
    m.base = m4.compose([m.wx, m.wy, m.wz], m.wyaw);
    m.batch = this.ctx.scene.add(mesh, { name: 'int.mover', matrix: m.base, params: [c.slot, 0, 0, 0], dynamic: false, shelter: false, layers: 'interior', castShadow: m.shadow, visible: false, boundsPadding: m.o.pad || 1 });
    m.cell = c; res.batches.push(m.batch);
    m.place = (o) => { if (!o) return; const L = o.matrix || m4.compose([o.x || 0, o.y || 0, o.z || 0], [o.rx || 0, o.ry || 0, o.rz || 0], o.s ?? 1, _m); m.batch.setMatrix(0, m4.multiply(m.base, L, m._w || (m._w = new Float32Array(16)))); };
    m.setVisible = (v) => m.batch.setVisible(0, v);
    if (m.anim) { try { m.place(m.anim(this.ctx.clock.time, 0, m)); } catch (e) { this.W.fail('anim ' + c.id, e); m.anim = null; } }
  }

  // ---------------------------------------------------------------- instanced props
  pool(def, need = 0) {
    let p = this.pools.get(def);
    if (p) return p;
    const K = this.W.kit, hi = K.geo(def.name, 0);
    let lods = hi;
    if (hi.icount > 1500) { const lo = K.geo(def.name, 1); if (lo.icount && lo.icount < hi.icount * 0.8) lods = [{ mesh: hi, distance: Math.min(18, def.dist * 0.4) }, { mesh: lo, distance: def.dist }]; }
    let cap = Math.min(def.cap, 16); while (cap < need * 1.5) cap *= 2;
    p = { def, cap, n: 0, lods, batch: null, list: [] };
    p.batch = this.ctx.scene.addInstances(lods, this.poolOpts(p));
    p.lods = p.batch.lods; p.cast = p.batch.castShadow;
    this.pools.set(def, p);
    return p;
  }
  // static bounds let the engine reject whole pools per view before issuing draws
  poolOpts(p) { return { name: 'int.p.' + p.def.name, capacity: p.cap, count: 0, dynamic: false, shelter: false, layers: 'interior', maxDistance: p.def.dist, castShadow: p.def.cast, shadowDistance: 30, boundsPadding: 0.5 }; }
  grow(p, n) {
    if (n <= p.cap) return;
    p.batch.remove(); p.cap = Math.max(Math.ceil(n * 1.5), p.cap * 2);
    p.batch = this.ctx.scene.addInstances(p.lods, this.poolOpts(p));
  }
  /** Place one prop instance; returns nothing. */
  putProp(p, it) {
    const i = p.n++, b = p.batch;
    if (it.M) b.setMatrix(i, it.M);
    else if (it.rot) b.setMatrix(i, m4.compose([it.wx, it.wy, it.wz], [it.rot[0], it.rot[1] + it.cell.S.yaw, it.rot[2]], it.s, _m));
    else if (it.s[0] === it.s[2]) b.setTRS(i, it.wx, it.wy, it.wz, it.wyaw, it.s[0], it.s[1]);
    else b.setMatrix(i, m4.compose([it.wx, it.wy, it.wz], it.wyaw, it.s, _m));
    const t = it.tint;
    if (t) { b.setColor(i, Math.max(t[0], 0.02), Math.max(t[1], 0.02), Math.max(t[2], 0.02), 1); b.setParams(i, it.cell.slot, 0, 0, 1); }
    else { b.setColor(i, 1, 1, 1, 1); b.setParams(i, it.cell.slot, 0, 0, 0); }
    it.pi = i; it.pool = p;
  }
  rebuildInstances() {
    for (const p of this.pools.values()) { p.n = 0; p.list.length = 0; }
    const push = (it, c) => { if (it.hidden) { it.pool = null; return; } it.cell = c; (this.pools.get(it.def) || this.pool(it.def, 16)).list.push(it); };
    for (const c of this.vis) { const r = c.res.rec; for (const it of r.props) push(it, c); for (const it of r.items) if (it.inst) for (const q of it.inst) push(q, c); }
    for (const it of this.W.looseProps || []) push(it, it.cell);
    for (const p of this.pools.values()) {
      this.grow(p, p.list.length);
      let lit = false;
      for (const it of p.list) { this.putProp(p, it); if (!lit && !(it.cell?.look?.sun <= 0)) lit = true; }
      p.batch.setCount(p.n);
      // props in sealed rooms have no sunlight to block
      if (p.cast && p.n && p.batch.castShadow !== lit) { p.batch.castShadow = lit; this.ctx.scene._writeBatch?.(p.batch); }
    }
    // sprites
    let n = 0; const S = this.sprites; this.spriteList.length = 0;
    const put = (s, c) => {
      if (n >= this.spriteCap) return;
      _m.fill(0); _m[0] = s.w; _m[5] = s.h; _m[10] = s.w; _m[12] = s.wx; _m[13] = s.wy; _m[14] = s.wz; _m[15] = 1;
      S.setMatrix(n, _m); S.setColor(n, s.c[0], s.c[1], s.c[2], s.a);
      s.cell = c; s.si = n; this.spriteList.push(s); this.writeSprite(s); n++;
    };
    for (const s of this.W.extraSprites) put(s, s.cell);
    for (const c of this.vis) for (const s of c.res.rec.sprites) put(s, c);
    S.setCount(n); this.nSprites = n;
  }
  writeSprite(s) {
    if (s.si === undefined || this.spriteList[s.si] !== s) return;
    const lv = s.force != null ? s.force : Math.max(s.min, s.cell ? s.cell.level : 1) * s.on;
    s.lv = lv;
    this.sprites.setParams(s.si, s.k, s.seed, lv > 0.02 ? s.i : 0, lv);
  }
  moveSprite(s) { if (s.si !== undefined && this.spriteList[s.si] === s) this.sprites.setPosition(s.si, s.wx, s.wy, s.wz); }

  // ---------------------------------------------------------------- lights
  writeLights(w) {
    const t = this.ctx.clock.time, d = w.d, cam = this.focus(), world = this.ctx.world;
    let n = 0; const max = 420;
    // rooms seen through their windows from outside stay lit for as long as they are drawn
    const reach = this.outside ? Math.max(70, this.outRange * 2 + 20) : 70;
    const day = world.daylight, E = world.env;
    const one = (l, c) => {
      if (l.on <= 0 || n >= max) return;
      let k;
      switch (l.mode) {
        case 'always': k = 1; break;
        case 'fire': k = Math.max(c.level, 0.6); break;
        case 'day': k = day * (1 - (world.weather.overcast || 0) * 0.4); break;
        case 'night': k = world.night; break;
        default: k = Math.max(c.level, l.min);
      }
      if (l.force != null) k = l.force;
      k *= l.i * l.on * this.gain;
      if (k < 0.02) return;
      const dx = l.wx - cam[0], dy = l.wy - cam[1], dz = l.wz - cam[2], far = (l.far || reach) + l.r;
      const dd = dx * dx + dy * dy + dz * dz; if (dd > far * far) return;
      if (l.fl) { const s = l.seed; k *= 1 + l.fl * (Math.sin(t * 11 + s) * 0.5 + Math.sin(t * 23.7 + s * 1.3) * 0.3 + Math.sin(t * 5.3 + s * 2.1) * 0.4); }
      const i0 = w.n; if (i0 >= 16000) return;
      let col = l.c;
      if (l.mode === 'day' && !l.keep) col = this.dayCol;
      w.push(l.wx, l.wy, l.wz, l.r, col[0] * k, col[1] * k, col[2] * k, l.size, l.vol ?? 0.5);
      const o = i0 * 16; d[o + 13] = l.zg ?? c.zg;
      if (l.wdir) { const a = (l.angle * Math.PI) / 180, q = Math.hypot(l.wdir[0], l.wdir[1], l.wdir[2]) || 1; d[o + 8] = l.wdir[0] / q; d[o + 9] = l.wdir[1] / q; d[o + 10] = l.wdir[2] / q; d[o + 11] = Math.cos(a); d[o + 12] = Math.cos(a * 0.5); }
      n++;
    };
    if (E?.skyHorizon) { const s = [0, 1, 2].map((i) => E.skyHorizon[i] + E.skyZenith[i] + (E.lightIsMoon ? 0 : E.lightColor[i] * 0.08)), m = Math.max(...s, 1e-3); this.dayCol = s.map((v) => v / m); } else this.dayCol = [0.8, 0.9, 1];
    const cur = this.cur?.res?.on ? this.cur : null;
    if (cur) { const L = cur.res.rec.lights; for (let i = 0; i < L.length; i++) one(L[i], cur); }
    for (const l of this.W.extraLights) if (!l.cell.gate || l.cell.gate()) one(l, l.cell);
    for (const c of this.vis) { if (c === cur) continue; if (n > 240) break; const L = c.res.rec.lights; for (let i = 0; i < L.length; i++) one(L[i], c); }
    this.nLights = n;
  }

  // ---------------------------------------------------------------- visibility
  distTo(c, p) {
    const S = c.S, b = S.bb;
    const dx = Math.max(b[0] - p[0], 0, p[0] - b[2]), dz = Math.max(b[1] - p[2], 0, p[2] - b[3]), dy = Math.max(S.y - p[1], 0, p[1] - S.y - S.h);
    return Math.hypot(dx, dy, dz);
  }
  locate(p) {
    const L = this.W.L;
    let S = L.index.at(p[0], p[1], p[2]);
    if (S) return this.byCell(S);
    for (const c of this.W.cells) if (c.S.virtualCore && this.distTo(c, p) === 0 && c.S.has(p[0], p[2])) return c;
    // in a doorway or wall thickness
    let best = null, bd = 1.2;
    for (const s of L.index.near(p[0], p[2])) { if (s.dead || p[1] < s.y - 0.5 || p[1] > s.y + s.h + 0.3) continue; const d = s.dist(p[0], p[2]); if (d < bd) { bd = d; best = s; } }
    if (best) return this.byCell(best);
    // climbing an open spiral through the void between two storeys
    if (!this.spans) {
      this.spans = [];
      for (const c of this.W.cells) for (const k of c.cores || []) if (k.range && k.core.c) this.spans.push({ c, x: k.core.c[0], z: k.core.c[1], r: k.core.R + 1.5, y0: k.range[0], y1: k.range[1] + 2.5 });
    }
    for (const s of this.spans) if (p[1] > s.y0 && p[1] < s.y1 && Math.abs(p[0] - s.x) < s.r && Math.abs(p[2] - s.z) < s.r && Math.hypot(p[0] - s.x, p[2] - s.z) < s.r) return s.c;
    return null;
  }
  byCell(S) { return this.W.bySpace.get(S) || S.vcell || (S.external ? (S.ext ||= { S, ext: true, nb: this.extNb(S), c: [S.cx, S.y, S.cz] }) : null); }
  extNb(S) {
    const out = new Set();
    for (const l of S.links) { if (l.off) continue; const o = this.W.bySpace.get(l.A === S ? l.B : l.A); if (o) out.add(o); }
    for (const f of S.stairLinks || []) { const o = this.W.bySpace.get(f.A === S ? f.B : f.A); if (o) out.add(o); for (const c of this.W.cells) if (c.core && c.core === f.core) out.add(c); }
    return out;
  }

  get portal() {
    if (!this._vis && !this.noPortal) try { this._vis = new Visibility(this.W, (S) => this.byCell(S)); } catch (e) { this.portalFailed(e); }
    return this._vis || null;
  }
  portalFailed(e) { this.W.fail('visibility', e); this._vis = null; this.noPortal = true; this.legacy = true; }

  select(p) {
    const want = new Map(); // cell -> priority
    const cur = (this.cur = this.locate(p));
    const add = (c, d) => { if (c.ext || c.noStream) return; if (this.only && !this.only.some((o) => c.id.startsWith(o))) return; const v = want.get(c); if (v === undefined || d < v) want.set(c, d); };
    this.ahead = []; this.outside = !(cur && !cur.S.outdoor);
    if (cur && !cur.S.outdoor) {
      const V = this.legacy ? null : this.portal;
      if (!V) this.selectLegacy(p, cur, add, want);
      else if (!(cur.ext && cur.id && this.selectors?.length)) {
        try { V.select(p, cur, this.range, add); } catch (e) { this.portalFailed(e); want.clear(); return this.select(p); }
        this.ahead = V.ahead;
        // standing in a doorway or where volumes overlap: whatever touches the eye is drawn
        for (const S of this.W.L.index.near(p[0], p[2])) {
          if (S.dead || S === cur.S || p[1] < S.y - 0.5 || p[1] > S.y + S.h + 0.3) continue;
          const c = this.W.bySpace.get(S); if (!c || want.has(c)) continue;
          if (S.dist(p[0], p[2]) < 0.6) add(c, 2);
        }
      } else if (this.prefetch) { const out = this.portal.select(p, cur, 30, () => {}); this.ahead = [...out, ...this.portal.ahead].sort((a, b) => a[1] - b[1]); }
    } else {
      if (cur) add(cur, 0);
      const cand = [];
      for (const c of this.W.cells) {
        if (!c.see) continue;
        const d = this.distTo(c, p), lim = c.hero ? this.outRange * 1.8 : this.outRange;
        if (d > lim) continue;
        // only rooms whose windows face the camera
        if (d > 8 && !c.S.outdoor && !c.S.exposed && c.windows.length && !c.windows.some((w) => w.see && (p[0] - w.p[0]) * -w.n[0] + (p[2] - w.p[1]) * -w.n[1] > -1)) continue;
        cand.push([d * (c.hero ? 0.5 : 1), c]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      for (const [d, c] of cand.slice(0, 28)) { add(c, d); if (d < 25) for (const n of c.nb) if (this.distTo(n, p) < 40) add(n, d + 15); }
    }
    for (const c of this.pinned || []) add(c, 0);
    for (const f of this.selectors || []) f(p, cur, add, want);
    return want;
  }

  selectLegacy(p, cur, add, want) {
    {
      // flood through openings
      const seen = new Map([[cur, 0]]), q = [[cur, 0, 0]];
      const R = this.range;
      while (q.length) {
        q.sort((a, b) => a[1] - b[1]);
        const [c, cost, hops] = q.shift();
        add(c, cost);
        for (const n of c.nb) {
          const d = this.distTo(n, p); if (d > R) continue;
          const pass = n.S.kind === 'passage' || n.S.circ || n.core;
          let step = (pass ? 4 : 14) + (c.S.kind === 'passage' || c.core ? -2 : 0);
          if (!c.core && !n.core && !c.ext && Math.abs(n.S.y - c.S.y) > 3) step += 16;
          if (n.core && !c.core) step += 6;
          const nc = Math.max(d, cost + step);
          const lim = n.hero || c.hero ? R : R * 0.7;
          if (nc > lim + (hops < 1 ? 30 : 0) || hops > 6) continue;
          if (!pass && hops >= 2 && d > 22) continue;
          // closed rooms behind closed rooms are rarely visible
          if (!c.ext && hops >= 1 && !c.S.circ && !c.core && c.S.kind !== 'passage' && !c.hero) continue;
          if (nc < (seen.get(n) ?? Infinity)) { seen.set(n, nc); q.push([n, nc, hops + 1]); }
        }
      }
      // immediate surroundings on the same storey, so that turning a corner never shows a void
      for (const c of this.W.cells) { if (Math.abs(c.S.y - cur.S.y) > 3 && !c.core) continue; const d = this.distTo(c, p); if (d < 4) add(c, 20 + d); }
      if (want.size > 48) { const keep = [...want].sort((a, b) => a[1] - b[1]).slice(0, 48); want.clear(); for (const [c, d] of keep) want.set(c, d); }
    }
  }

  /** A door started to open or finished closing. */
  doorChanged(d, opening) {
    const p = this.focus();
    const dist = Math.hypot(d.pos[0] - p[0], d.pos[1] - p[1], d.pos[2] - p[2]);
    if (dist > this.range + 10 || (d.gate && !d.gate.solid)) return;
    this.reselect = true;
    if (opening && dist < 30 && d.sides?.some((c) => c.res?.on)) this.urgent = true;
  }

  /** Door leaves are drawn only beside drawn cells; a dark card closes the gap behind shut leaves whose far side is hidden. */
  syncDoors(p) {
    const D = this.W.doors; if (!D) return;
    const V = this.portal; if (!V) { if (this.noPortal) for (const d of D.list) if (d.shown === false) { d.shown = true; for (const lf of d.v.leaves) lf.batch.setVisible(d.vi, true); } this.plugs.setCount(0); return; }
    if (V.nDoors !== D.list.length) V.bindDoors();
    const on = (c) => (c.ext ? true : !!c.res?.on);
    let n = 0;
    for (const d of D.list) {
      if (!d.v) continue;
      const S = d.sides;
      let vis = true;
      if (S && !d.o.exterior && !this.legacy) { vis = false; for (const c of S) if (on(c)) { vis = true; break; } }
      if (vis !== (d.shown ?? true)) { d.shown = vis; for (const lf of d.v.leaves) lf.batch.setVisible(d.vi, vis); }
      const g = d.gate;
      if (vis && g && g.solid && shut(d) && n < 96 && !this.legacy) {
        const a = on(g.a), b = on(g.b);
        if (a === b || Math.abs(d.pos[0] - p[0]) > 70 || Math.abs(d.pos[2] - p[2]) > 70) continue;
        // push the card toward the hidden side
        const s = ((a ? 1 : -1) * (g.nx * d.dir[0] + g.nz * d.dir[1])) > 0 ? 1 : -1, own = !!d.o.leaf, grow = own ? -0.04 : 0.16;
        const off = (own ? (s < 0 ? 0.4 : 0.2) : d.style === 'books' ? 0.24 : d.style === 'stone' || d.style === 'panel' ? 0.16 : 0.1) * s;
        const near = a ? g.a : g.b;
        this.plugs.setMatrix(n, m4.compose([d.pos[0] + d.dir[0] * off, d.pos[1] - (own ? -0.02 : 0.05), d.pos[2] + d.dir[1] * off], d.yaw, [d.w + grow, d.h + (own ? -0.06 : 0.15), 1], _m));
        this.plugs.setParams(n, near.slot || 0, 0, 0, 0); n++;
      }
    }
    this.plugs.setCount(n);
  }

  updateLids(p) {
    let n = 0;
    if (this.cur && !this.cur.S.outdoor) for (const c of this.W.cells) {
      if (n >= 512) break;
      if (c.look.sun > 0 || c.S.outdoor || c.noLid) continue;
      if (this.distTo(c, p) > 45) continue;
      const S = c.S;
      if (!c.lidM) { const lb = S.localBounds ? S.localBounds() : [-6, -6, 6, 6], q = S.F.w((lb[0] + lb[2]) / 2, (lb[1] + lb[3]) / 2); c.lidM = m4.compose([q[0], S.y - 0.5, q[1]], S.yaw, [lb[2] - lb[0] + 0.8, S.h + 1.0, lb[3] - lb[1] + 0.8]); }
      this.lids.setMatrix(n++, c.lidM);
    }
    this.lids.setCount(n);
  }
  focus() { return this.ctx.services.get('requirement')?.viewFocus || this.ctx.camera.position; }
  update(dt, force) {
    const p = this.focus();
    const moved = Math.hypot(p[0] - this.last[0], p[1] - this.last[1], p[2] - this.last[2]);
    this.tick++; this.time += dt > 0 ? dt : 1 / 60;
    const jump = moved > 12;
    let crossed = false;
    if (!force && !jump && moved > 0.05 && this.cur && !this.cur.ext && this.cur.S.has && (!this.cur.S.has(p[0], p[2]) || p[1] > this.cur.S.y + this.cur.S.h || p[1] < this.cur.S.y - 0.3)) { const c = this.locate(p); crossed = !!c && c !== this.cur; }
    if (force || jump || crossed || (moved > 0.6 && this.tick - this.selTick >= 3) || this.reselect || (this.lingering && this.time > this.lingering)) {
      const urgent = this.urgent;
      this.reselect = false; this.urgent = false; this.last = [p[0], p[1], p[2]]; this.selTick = this.tick;
      const want = this.select(p);
      this.want = want;
      this.lingering = 0;
      for (const c of this.live) if (!want.has(c) && c.res.on) {
        // linger briefly so that cells at the edge of a sightline do not flicker
        if (jump || force || this.time - (c.seenT || 0) > 1.5 || this.distTo(c, p) > this.range + 20) this.setOn(c, false);
        else this.lingering = Math.max(this.lingering, (c.seenT || 0) + 1.55);
      }
      this.queue = [...want].filter(([c]) => !c.res).sort((a, b) => a[1] - b[1]);
      for (const c of want.keys()) if (c.res) { this.setOn(c, true); c.seen = this.tick; c.seenT = this.time; }
      if (jump || force) this.flush(this.ctx.isCapture ? 1e9 : 400, this.ctx.isCapture ? 1e9 : 30);
      else if (this.queue.length) {
        if (this.ctx.isCapture && !this.defer) this.flush(1e9);
        else if (this.defer) this.flush(urgent ? 24 : 10, urgent ? 30 : 8, true);
        else this.flush(urgent ? 120 : 40, urgent ? 30 : 8);
      }
      this.planAhead(p);
      this.doorsDirty = true;
    }
    if (this.queue.length) { if (this.defer) this.workQueue(); else this.flush(this.budget); }
    else if (this.occJobs.length) this.workOcc();
    else if (this.pre.length && this.prefetch) this.workAhead();
    if (this.live.size > this.maxLive && this.tick % 30 === 0) {
      const old = [...this.live].filter((c) => !c.res.on && !this.want?.has(c)).sort((a, b) => (a.keepT || a.seenT || 0) - (b.keepT || b.seenT || 0));
      for (const c of old.slice(0, this.live.size - this.maxLive)) this.drop(c);
    }
    if (this.dirty) {
      this.dirty = false;
      this.vis = [...this.live].filter((c) => c.res.on).sort((a, b) => this.distTo(a, p) - this.distTo(b, p));
      for (const c of this.vis) c.level = this.levelOf(c);
      this.rebuildInstances();
      this.updateLids(p);
      this.doorsDirty = true;
    }
    if (this.doorsDirty) { this.doorsDirty = false; this.syncDoors(p); }
    // levels
    if (this.tick % 10 === 0 || force || jump) for (const c of this.vis) {
      if (c.lookDirty) this.writeLook(c);
      const lv = this.levelOf(c);
      if (Math.abs(lv - c.level) > 0.01) { c.level = lv; for (const s of c.res.rec.sprites) this.writeSprite(s); }
    }
    const t = this.ctx.clock.time;
    for (const c of this.vis) {
      const r = c.res.rec;
      if (r.movers.length && this.distTo(c, p) < 60) for (const m of r.movers) if (m.anim && m.batch) { try { m.place(m.anim(t, dt, m)); } catch (e) { this.W.fail('anim ' + c.id, e); m.anim = null; } }
      for (let i = 0; i < r.ups.length; i++) { try { r.ups[i](dt, t, this.W); } catch (e) { this.W.fail('update ' + c.id, e); r.ups.splice(i--, 1); } }
    }
    this.mats.flush();
  }
  flush(ms, maxPri = 1e9, gentle = false) {
    const t0 = performance.now();
    while (this.queue.length && this.queue[0][1] <= maxPri) {
      // heavy rooms arrive a few frames late rather than stalling, unless we stand in them
      if (gentle && this.queue[0][0].def && this.queue[0][0] !== this.cur && this.distTo(this.queue[0][0], this.last) > 2.5) break;
      const [c] = this.queue.shift();
      try { this.realize(c); this.setOn(c, true); c.seen = this.tick; c.seenT = this.time; } catch (e) { this.W.fail('realize ' + c.id, e); c.noStream = true; }
      if (performance.now() - t0 > ms) break;
    }
  }
  /** Background share of the visible queue, sliced across frames. */
  workQueue() {
    const t0 = performance.now(), budget = this.queue[0][1] < 30 ? Math.max(this.budget, 7) : this.budget;
    while (this.queue.length) {
      const c = this.queue[0][0];
      try {
        if (!c.res && !this.step(c, Math.max(0, budget - (performance.now() - t0)))) return;
        this.setOn(c, true); c.seen = this.tick; c.seenT = this.time;
      } catch (e) { this.W.fail('realize ' + c.id, e); c.noStream = true; c.job = null; }
      this.queue.shift();
      if (performance.now() - t0 > budget) return;
    }
  }
  workOcc() {
    const c = this.occJobs[0], r = c.res, t0 = performance.now();
    if (!r?.occJob) { this.occJobs.shift(); return; }
    try {
      let s; do s = r.occJob.next(); while (!s.done && performance.now() - t0 < 3);
      if (!s.done) return;
      if (s.value) {
        const m = this.ctx.scene.createMesh(s.value, { name: 'int.occ.' + c.id }), old = r.occ;
        r.meshes.push(m); r.occStats = s.value.stats;
        r.occ = this.ctx.scene.add(m, { ...OCC, visible: r.on });
        r.batches[r.batches.indexOf(old)] = r.occ; old.remove();
      }
    } catch (e) { this.W.warn('occluder ' + c.id + ': ' + e.message); }
    r.occJob = null; this.occJobs.shift();
  }
  /** Choose cells to build ahead of need: what lies just out of sight, then nearby hero rooms. */
  planAhead(p) {
    if (!this.prefetch) return;
    const list = [], seen = new Set();
    const take = (c, d) => { if (seen.has(c) || c.ext || c.noStream || this.want.has(c)) return; if (this.only && !this.only.some((o) => c.id.startsWith(o))) return; seen.add(c); c.keepT = this.time; if (!c.res) list.push([c, d]); };
    let n = 0;
    for (const [c, d] of this.ahead) { if (c.def || c.hero) take(c, d - 8); else if (d < 28 && n < 10) { n++; take(c, d); } }
    const inside = this.cur && !this.cur.S.outdoor;
    if (inside) {
      const far = [];
      for (const c of (this.heroes ||= this.W.cells.filter((q) => q.def && q.hero))) {
        const d = this.distTo(c, p) + Math.max(0, Math.abs(c.S.y - p[1]) - 4) * 2.5;
        if (d < 60) far.push([c, d]);
      }
      far.sort((a, b) => a[1] - b[1]);
      for (const [c, d] of far.slice(0, 8)) take(c, 20 + d * 0.6);
    }
    list.sort((a, b) => a[1] - b[1]);
    this.pre = list.slice(0, 16).map((q) => q[0]);
    if (this.job && !this.job.res && !this.pre.includes(this.job)) this.pre.unshift(this.job);
    // half-built cells are finished off rather than left dangling
    if (this.jobs) for (const c of this.jobs) { if (c.res || c.noStream) this.jobs.delete(c); else if (!this.want.has(c) && !this.pre.includes(c)) this.pre.unshift(c); }
  }
  workAhead() {
    if (this.live.size >= this.maxLive + 20) { this.pre.length = 0; return; }
    if (!this.job && this.time < this.rest) return;
    const c = this.job && !this.job.res ? this.job : this.pre.find((q) => !q.res && !q.noStream);
    if (!c) { this.pre.length = 0; this.job = null; return; }
    this.job = c;
    const t0 = performance.now();
    try {
      if (this.step(c, 3)) { c.seenT = this.time; c.keepT = this.time; this.job = null; this.prebuilt++; }
    } catch (e) { this.W.fail('realize ' + c.id, e); c.noStream = true; c.job = null; this.job = null; }
    // spread the cost: rest in proportion to what was just spent
    const spent = performance.now() - t0;
    if (spent > 8) this.cool = (this.cool || 0) + spent;
    if (!this.job) { this.rest = this.time + Math.min(0.8, 0.05 + (this.cool || 0) / 200); this.cool = 0; }
  }
  setForce(v) { this.force = v; for (const c of this.W.cells) this.mats.setLevel(c.slot, v ?? c.look.min ?? 0, v != null ? 0 : c.look.gain ?? 1); for (const c of this.vis) { c.level = this.levelOf(c); for (const s of c.res.rec.sprites) this.writeSprite(s); } this.mats.flush(); }
}
