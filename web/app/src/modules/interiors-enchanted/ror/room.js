// Builder for one pocket room. Local frame: origin on the floor at the doorway, +Z leads into the room.
import { m4, v3, rng, clamp } from '../../../engine/math.js';
import { Geo } from '../kit/geo.js';

export const WARM = [1.0, 0.56, 0.24], CANDLE = [1.0, 0.62, 0.30], COOL = [0.55, 0.68, 1.0];

export class FxGeo extends Geo {
  constructor(mats) { super(mats, 2048); this.mat = mats.fx; this.count = 0; }
  _i(I, flag = 0) { this.extra(Math.sqrt(clamp(I / 32, 0, 1)), flag, 1, 0); }
  sprite(kind, p, sx, sy, col, I, { seed = Math.random(), flag = 0, range = 0 } = {}) {
    this.color(col[0], col[1], col[2], 1); this._i(I, flag); this.user(kind, seed);
    // keep the raw size in the normal channel: bypass transform scaling of normals
    const w = this._ident ? p : m4.transformPoint(this._m, p);
    const save = this._ident; this._ident = true;
    const b = this.vcount;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.vertex(w[0], w[1], w[2], sx, sy, range, x, y);
    this._ident = save;
    this.quadIdx(b, b + 1, b + 2, b + 3);
    if (kind === 4) this.count++;
    return this;
  }
  flame(p, w, h, I = 6, col = [1, 0.6, 0.3], big = 0) { return this.sprite(0, [p[0], p[1] + h * 0.5, p[2]], w, h * 0.5, col, I, { flag: big }); }
  glow(p, r, col, I = 0.5) { return this.sprite(1, p, r, r, col, I); }
  mote(p, r, col, I, range = 1, lit = false) { return this.sprite(4, p, r, r, col, I, { range, flag: lit ? 1 : 0 }); }
  /** quad sheet from a0-a1 (top) to b0-b1 (bottom) */
  shaft(a0, a1, b0, b1, col, I, kind = 2) {
    this.color(col[0], col[1], col[2], 1); this._i(I); this.user(kind, Math.random() * 10);
    return this.quad(a0, a1, b1, b0, [[-1, 0], [1, 0], [1, 1], [-1, 1]]);
  }
  /** volumetric-looking beam made of crossed sheets */
  beamFx(from, dir, len, w, h, col, I, n = 3, spread = 1.2) {
    const d = v3.norm(dir); let x = v3.cross(d, [0, 1, 0]); x = v3.len(x) < 0.01 ? [1, 0, 0] : v3.norm(x); const y = v3.cross(x, d);
    const to = v3.mad(from, d, len);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI, ax = v3.add(v3.scale(x, Math.cos(a) * w), v3.scale(y, Math.sin(a) * h));
      this.shaft(v3.mad(from, ax, -1), v3.mad(from, ax, 1), v3.mad(to, ax, -spread), v3.mad(to, ax, spread), col, I);
    }
    return this;
  }
  disc(kind, c, r, col, I, n = [0, 1, 0], seed) {
    this.color(col[0], col[1], col[2], 1); this._i(I); this.user(kind, seed ?? Math.random());
    const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : v3.norm(v3.cross([0, 1, 0], n)), b = v3.cross(n, t);
    const P = (u, v) => v3.add(c, v3.add(v3.scale(t, u * r), v3.scale(b, v * r)));
    return this.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
  }
}

export class Room {
  constructor(ctx, env, def) {
    Object.assign(this, { ctx, env, def, id: def.id });
    this.plan = ctx.plan.room(def.id);
    this.W = this.plan.size[0]; this.D = this.plan.size[1]; this.H = this.plan.height;
    this.origin = this.plan.portal.position.slice(); this.yaw = this.plan.portal.yaw;
    this.M = m4.compose(this.origin, this.yaw);
    this.mats = env.kit.ids.p;
    this.R = rng('ror:' + def.id);
    this.chunks = new Map(); this.chunk = def.chunk || 40;
    this.g = this.geo('main');
    this.fx = new FxGeo(this.mats);
    this.lights = []; this.cols = []; this.inst = new Map(); this.protos = new Map();
    this.batches = []; this.items = []; this.anims = []; this.seats = []; this.spawns = []; this.occ = []; this.dyn = []; this.movers = [];
    this.casters = []; this.extra = [];
    this.light = {};
    this.time = 0;
  }
  geo(key = 'main', o) {
    let g = this.chunks.get(key);
    if (!g) { g = new Geo(this.mats, 16384); g.opts = o || {}; this.chunks.set(key, g); }
    return g;
  }
  /** geometry chunk for a location, optionally a detail layer culled by distance */
  at(x, z, detail = 0) {
    const c = this.chunk, k = `${Math.floor(x / c)}_${Math.floor(z / c)}_${detail}`;
    return this.geo(k, detail ? { maxDistance: detail } : {});
  }
  w(p) { return m4.transformPoint(this.M, p); }
  wdir(d) { return m4.transformDir(this.M, d); }
  l(p) { const d = v3.sub(p, this.origin), c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c]; }

  // ---- lights
  lamp(p, i = 10, r = 10, c = WARM, o = {}) { const l = { p, i, r, c, ...o }; this.lights.push(l); return l; }

  // ---- collision (local)
  solid(cx, y0, cz, sx, sy, sz, yaw = 0, o = {}) { this.cols.push({ t: 'b', c: [cx, y0 + sy / 2, cz], h: [sx / 2, sy / 2, sz / 2], yaw, ...o }); if (y0 < 0.5 && !o.noOcc) this.occ.push({ x: cx, z: cz, hx: sx / 2, hz: sz / 2, yaw, h: sy }); }
  post(x, y0, z, r, h, o = {}) { this.cols.push({ t: 'c', c: [x, y0, z], r, h, ...o }); if (y0 < 0.5 && !o.noOcc) this.occ.push({ x, z, r, h }); }
  ramp(a, b, w) { this.cols.push({ t: 'r', a, b, w }); }
  shade(x, z, hx, hz, h = 1, yaw = 0) { this.occ.push({ x, z, hx, hz, yaw, h }); }

  // ---- instancing
  proto(name, build, o = {}) {
    if (!this.protos.has(name)) {
      const mk = (lod) => { const g = new Geo(this.mats, 1024); g.lod = lod; build(g, lod); return this.ctx.scene.createMesh(g, { name: `ench_${name}_${lod}` }); };
      const lods = o.lods ? o.lods.map((d, i) => ({ mesh: mk(i), distance: d })) : [{ mesh: mk(o.lod || 0), distance: o.dist || 1e9 }];
      this.protos.set(name, { name, lods, o, list: [] });
    }
    return this.protos.get(name);
  }
  put(name, pos, rot = 0, scale = 1, color) {
    const P = this.protos.get(name); if (!P) throw new Error('no proto ' + name);
    P.list.push({ m: m4.compose(pos, rot, scale), color });
  }
  putM(name, m, color) { this.protos.get(name).list.push({ m, color }); }

  /** A separately transformed object. Returns handle with set(pos, rot, scale). */
  mover(build, pos, rot = 0, o = {}) {
    let mesh = build;
    if (typeof build === 'function') { const g = o.fx ? new FxGeo(this.mats) : new Geo(this.mats, 1024); build(g); mesh = this.ctx.scene.createMesh(g, { name: 'ench_mover' }); }
    else if (typeof build === 'string') mesh = this.protos.get(build).lods[0].mesh;
    const h = { mesh, pos: pos.slice(), rot, scale: o.scale || 1, o, m: m4.create(), batch: null };
    h.apply = (local) => { m4.multiply(this.M, local || m4.compose(h.pos, h.rot, h.scale), h.m); if (h.batch) h.batch.setMatrix(0, h.m); };
    h.set = (p, r = h.rot, s = h.scale) => { h.pos = p; h.rot = r; h.scale = s; h.apply(); };
    h.fade = (k, boost = 0) => { h.fx = [k, boost]; h.batch?.setParams(0, k, boost); };
    h.vis = (on) => { h.hidden = !on; h.batch?.setVisible(0, on); };
    h.world = () => [h.m[12], h.m[13], h.m[14]];
    h.apply();
    this.movers.push(h);
    return h;
  }
  /** Instanced set of moving copies of a proto. */
  swarm(proto, n, o = {}) {
    const mesh = typeof proto === 'string' ? this.protos.get(proto).lods[0].mesh : proto;
    const M = m4.create(), L = m4.create();
    const s = { b: null, set: (i, p, r, sc = 1) => s.b.setMatrix(i, m4.multiply(this.M, m4.compose(p, r, sc, L), M)), setM: (i, m) => s.b.setMatrix(i, m4.multiply(this.M, m, M)) };
    (this.after ||= []).push((common) => { s.b = this.ctx.scene.addInstances(mesh, { ...common, name: 'ench_swarm', count: n, dynamic: true, boundsPadding: 1, ...o }); this.batches.push(s.b); s.init?.(s.b); });
    return s;
  }
  onSpell(fn) { (this.spellFns ||= []).push(fn); }
  anim(fn) { this.anims.push(fn); }
  item(o) { const it = { radius: 0.6, state: {}, tags: [], ...o, id: `enchanted.${this.def.short}.${o.id}`, room: this.id }; this.items.push(it); return it; }
  seat(x, z, yaw, kind = 'chair', height = 0.45, y = 0) { this.seats.push({ pos: this.w([x, y, z]), yaw: yaw + this.yaw, kind, height }); }

  // ---- finalize
  finish() {
    const { ctx, env } = this, L = this.light;
    const b0 = L.min || [-this.W / 2, 0, 0], b1 = L.max || [this.W / 2, this.H, this.D];
    const A = this.w(b0), B = this.w(b1);
    const min = [Math.min(A[0], B[0]), A[1], Math.min(A[2], B[2])], max = [Math.max(A[0], B[0]), B[1], Math.max(A[2], B[2])];
    const desc = { ...L, min, max, lights: this.lights.map((l) => ({ ...l, p: this.w(l.p), dir: l.dir && this.wdir(l.dir) })) };
    if (L.key) desc.key = { ...L.key, dir: this.wdir(L.key.dir) };
    if (L.fill) desc.fill = { ...L.fill, dir: this.wdir(L.fill.dir) };
    if (L.vol) { const a = this.w(L.vol.min || b0), b = this.w(L.vol.max || b1); desc.vol = { ...L.vol, min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])] }; }
    if (L.fog) desc.fog = { ...L.fog, base: min[1] + (L.fog.base || 0) };
    desc.occ = this.bakeOcc(min, max);
    this.rig = env.lighting.createRig(desc);
    this.rig.dyn = this.dyn;
    const common = { layers: 'portalOnly', castShadow: false, bindGroup: this.rig.bindGroup, visible: false };
    this.common = common;
    const casters = [];
    this.tris = 0;
    for (const [k, g] of this.chunks) {
      if (!g.icount) continue;
      const mesh = ctx.scene.createMesh(g, { name: `ench_${this.def.short}_${k}` });
      this.tris += mesh.triangleCount;
      this.batches.push(ctx.scene.add(mesh, { ...common, name: mesh.name, matrix: this.M, maxDistance: g.opts.maxDistance }));
      if (g.opts.cast !== false) casters.push({ mesh, matrices: [this.M] });
    }
    this.chunks.clear(); this.g = null;
    if (L.key && L.roof !== false) {
      // seal the roof so that no light slips through seams in the vaulting
      const o = this.occluder(), y = L.roof ?? this.H;
      o.box((b0[0] + b1[0]) / 2, y + 0.5, (b0[2] + b1[2]) / 2, b1[0] - b0[0] + 20, 1, b1[2] - b0[2] + 20);
    }
    for (const c of this.casters) { const mesh = ctx.scene.createMesh(c, { name: 'ench_caster' }); casters.push({ mesh, matrices: [this.M] }); this.extra.push(mesh); }
    for (const P of this.protos.values()) {
      if (!P.list.length) continue;
      const ms = P.list.map((i) => m4.multiply(this.M, i.m));
      this.batches.push(ctx.scene.addInstances(P.lods, { ...common, name: 'ench_i_' + P.name, instances: P.list.map((i, k) => ({ matrix: ms[k], color: i.color })), ...(P.o.batch || {}) }));
      if (P.o.cast !== false) casters.push({ mesh: P.lods[Math.min(1, P.lods.length - 1)].mesh, matrices: ms });
      this.tris += P.lods[0].mesh.triangleCount * P.list.length;
    }
    this.rig.bake(casters);
    for (const m of this.extra) m.destroy();
    if (this.fx.icount) this.batches.push(ctx.scene.add(this.fx, { ...common, name: 'ench_fx_' + this.def.short, matrix: this.M, boundsPadding: 4 }));
    this.particles = this.fx.count; this.fx = null;
    for (const h of this.movers) { h.batch = ctx.scene.add(h.mesh, { ...common, name: 'ench_mover', matrix: h.m, dynamic: true, boundsPadding: h.o.pad ?? 1, ...(h.o.batch || {}) }); this.batches.push(h.batch); if (h.fx) h.fade(...h.fx); if (h.hidden) h.vis(false); }
    for (const f of this.after || []) f(common);
    // colliders
    const C = ctx.collision, tag = 'enchanted:' + this.def.short;
    this.colliders = this.cols.map((c) => {
      const o = { tag, walkable: c.walk ?? true };
      if (c.t === 'b') return C.addBox(this.w(c.c), c.h, { ...o, yaw: this.yaw + c.yaw });
      if (c.t === 'c') return C.addCylinder(this.w(c.c), c.r, c.h, o);
      return C.addRamp(this.w(c.a), this.w(c.b), c.w, o);
    });
    if (!this.spawns.length) this.spawns.push({ pos: this.w([0, 0, 3]), yaw: this.yaw });
    this.built = true;
  }
  /** shadow-only occluder */
  occluder() { const g = new Geo(this.mats, 256); g.m('black'); this.casters.push(g); return g; }

  bakeOcc(min, max) {
    const sx = max[0] - min[0], sz = max[2] - min[2], res = clamp(Math.max(sx, sz) / 256, 0.1, 1);
    const w = Math.ceil(sx / res), h = Math.ceil(sz / res);
    const A = new Float32Array(w * h), Hh = new Float32Array(w * h);
    for (const o of this.occ) {
      const c = this.w([o.x, 0, o.z]), yaw = this.yaw + (o.yaw || 0), cs = Math.cos(yaw), sn = Math.sin(yaw);
      const R = (o.r || Math.hypot(o.hx, o.hz)) + 1.5, soft = clamp(0.25 + o.h * 0.35, 0.3, 1.5);
      const i0 = Math.max(0, Math.floor((c[0] - R - min[0]) / res)), i1 = Math.min(w - 1, Math.ceil((c[0] + R - min[0]) / res));
      const j0 = Math.max(0, Math.floor((c[2] - R - min[2]) / res)), j1 = Math.min(h - 1, Math.ceil((c[2] + R - min[2]) / res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = min[0] + (i + 0.5) * res - c[0], dz = min[2] + (j + 0.5) * res - c[2];
        let d;
        if (o.r) d = Math.hypot(dx, dz) - o.r;
        else { const lx = Math.abs(dx * cs - dz * sn) - o.hx, lz = Math.abs(dx * sn + dz * cs) - o.hz; d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0); }
        const v = (1 - clamp(d / soft, 0, 1)) * clamp(o.h / 0.8, 0.3, 1);
        const k = j * w + i; if (v * v > A[k]) { A[k] = v * v; Hh[k] = Math.min(1, o.h / 8); }
      }
    }
    const data = new Uint8Array(w * h * 4);
    for (let k = 0; k < w * h; k++) { data[k * 4] = A[k] * 255; data[k * 4 + 1] = Hh[k] * 255; }
    return { w, h, data };
  }

  show(on) {
    if (this.shown === on) return;
    this.shown = on;
    for (const b of this.batches) b.visible = on;
    if (on) for (const it of this.items) {
      const pos = typeof it.position === 'function' ? () => this.w(it.position()) : this.w(it.position);
      it.handle = this.ctx.interact.register({ ...it, position: pos });
      it.state = it.handle.state;
    } else for (const it of this.items) if (it.handle) { this.ctx.interact.unregister(it.handle); it.handle = null; }
  }
  update(dt, t) { this.time = t; for (const f of this.anims) f(dt, t); if (this.dyn.length) this.rig.update(); }
}
