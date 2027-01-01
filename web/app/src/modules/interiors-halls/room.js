// Room runtime: local frames, geometry buckets, instancing, lights, flames, seats, colliders, interactables.
import { Kit, m4, v3, rng, clamp, lerp, saturate, smoothstep, TAU, PI, wallM } from './kit.js';
import { FLAME } from './fx.js';
import { stairInterfaces } from './iface.js';
import { computeBounds } from '../../engine/geometry.js';

export const WARM = [1.0, 0.56, 0.24];
export const FIRE = [1.0, 0.45, 0.16];
export const CANDLE = [1.0, 0.6, 0.28];

let uid = 0;

export class World {
  constructor(ctx, mats, fx) {
    this.ctx = ctx; this.mats = mats; this.fx = fx;
    this.rooms = []; this.byId = new Map();
    this.templates = new Map();
    this.pools = new Map(); // shared instance pools
    this.lights = []; this.movers = []; this.updaters = [];
    this.doors = new Map();
    this.stats = { tris: 0, verts: 0, instances: 0, flames: 0, interact: 0, seats: 0 };
    this.gain = 1;
    this.slots = [];
    for (const s of ['portraits', 'armour']) {
      try { const l = ctx.services.get(s)?.slots?.(); if (Array.isArray(l)) for (const q of l) this.slots.push({ kind: s === 'armour' ? 'armour' : 'portrait', ...q }); } catch (e) { /* optional */ }
    }
  }
  /** Cached template: fn(kit) builds geometry at the origin. */
  tpl(name, fn, o = {}) {
    let t = this.templates.get(name);
    if (t) return t;
    const k = new Kit(o.cap || 2048); k.R = rng(name); if (o.detail) k.detail = o.detail;
    fn(k);
    t = { name, kit: k, anchors: k.anchors, mesh: null, lods: null, o };
    if (o.lod) { const k2 = new Kit(512); k2.R = rng(name); k2.detail = 0.4; (o.lod === true ? fn : o.lod)(k2); t.lo = k2; }
    this.templates.set(name, t);
    return t;
  }
  tplMesh(t) {
    if (!t.mesh) {
      const sc = this.ctx.scene;
      t.bounds ||= computeBounds(t.kit.buf, t.kit.vcount);
      t.mesh = sc.createMesh(t.kit, { name: 'halls.' + t.name });
      this.stats.verts += t.kit.vcount; this.stats.tris += t.kit.triangleCount;
      t.lods = t.lo ? [{ mesh: t.mesh, distance: t.o.lodDist || 25 }, { mesh: sc.createMesh(t.lo, { name: 'halls.' + t.name + '.lo' }), distance: t.o.maxDist || 400 }] : t.mesh;
      if (!t.o.keep) { t.kit = null; t.lo = null; }
    }
    return t.lods;
  }
  pool(key, t, o) {
    let p = this.pools.get(key);
    if (!p) { p = { key, t, o, list: [], owners: [] }; this.pools.set(key, p); }
    return p;
  }
  flushPools() {
    for (const p of this.pools.values()) {
      if (p.batch || !p.list.length) continue;
      const o = p.o;
      p.batch = this.ctx.scene.addInstances(this.tplMesh(p.t), { name: 'halls.' + p.key, instances: p.list, layers: 'interior', castShadow: !!o.shadow, shadowDistance: o.shadowDist || 60, maxDistance: o.maxDist || p.t.o.maxDist || 300, dynamic: !!o.dynamic, shelter: false, boundsPadding: o.pad || 0 });
      this.stats.instances += p.list.length;
      p.list.forEach((it, i) => { const r = p.owners[i]; (r.poolRefs ||= []).push([p.batch, i]); if (it.ref) it.ref(p.batch, i); });
      if (p.single) p.owners[0].batches.push({ b: p.batch, tier: o.tier || 1 });
      else { for (const r of new Set(p.owners)) r.shared = true; (this.sharedPools ||= []).push(p); }
    }
  }
  /** Switch off shared pools none of whose rooms is in range. */
  syncPools() {
    if (!this.poolsDirty || !this.sharedPools) return;
    this.poolsDirty = false;
    for (const p of this.sharedPools) { let on = false; for (const r of p.owners) if (r.tierVis[1]) { on = true; break; } if (p.batch.visible !== on) p.batch.visible = on; }
  }
}

export class Room {
  constructor(W, plan, o = {}) {
    this.world = W; this.ctx = W.ctx; this.plan = plan; this.id = plan.id;
    this.R = rng('halls:' + plan.id);
    this.cx = plan.center[0]; this.y = plan.y; this.cz = plan.center[1]; this.yaw = plan.yaw || 0;
    this.c = Math.cos(this.yaw); this.s = Math.sin(this.yaw);
    this.hx = plan.size[0] / 2; this.hz = plan.size[1] / 2; this.h = plan.height; this.r = plan.radius || 0;
    this.round = plan.shape === 'round';
    this.house = plan.house;
    this.M = m4.compose([this.cx, this.y, this.cz], this.yaw);
    this.group = plan.lightGroup; this.gid = this.ctx.lights.groupId(this.group);
    this.slot = W.mats.allocRoom(this.gid);
    this.kits = {};
    this.batches = []; this.seats = []; this.spawns = []; this.lights = []; this.fxList = []; this.colliders = [];
    this.updaters = []; this.items = [];
    this.visible = true; this.tierVis = [true, true, true];
    this.range = o.range || [60, 40, 25]; // shell, furniture, detail visibility distance beyond bounds
    this.poolKey = o.pool || this.id;
    this.level = 1; this.levelFloor = o.floor ?? 0.0; this.levelFn = o.levelFn || null;
    this.look = { top: [0.05, 0.04, 0.032], bot: [0.03, 0.022, 0.016], glow: [1.0, 0.55, 0.25], glowK: 1.5, density: 0.35, day: 0.25, win: [0, 1], env: 1, ceil: 0.7, fill: 0.5, kind: 2, caustic: 0, ...(o.look || {}) };
    this.occupied = [];
    this.windows = this.ctx.plan.windowsOf(this.id).map((w) => this.winInfo(w));
    this.slots = W.slots.filter((q) => q.room === this.id).map((q) => ({ ...q, l: this.L(q.pos), n: this.Ld(q.normal || [0, 0, 1]) }));
    this.navSegs = this.collectNav();
    this.stairs = stairInterfaces(this);
    this.farLights = !!o.farLights; this.vWeight = o.vWeight || 1; this.kitCfg = {};
    if (!o.look?.win && this.windows.length) { let x = 0, z = 0; for (const w of this.windows) { x += w.n[0] * w.width; z += w.n[1] * w.width; } const l = Math.hypot(x, z); if (l > 0.5) this.look.win = [x / l, z / l]; }
    if (!this.windows.length && o.look?.day === undefined) this.look.day = 0.03;
    W.rooms.push(this); W.byId.set(this.id, this);
    W.mats.R(this.slot, 0, this.cx, this.y, this.cz, this.look.kind);
    W.mats.R(this.slot, 1, this.hx, this.h, this.hz, this.yaw);
  }
  // ---------- frames ----------
  W(x, y = 0, z = 0) { if (Array.isArray(x)) [x, y, z] = x; return [this.cx + x * this.c + z * this.s, this.y + y, this.cz - x * this.s + z * this.c]; }
  L(p) { const dx = p[0] - this.cx, dz = p[2] - this.cz; return [dx * this.c - dz * this.s, p[1] - this.y, dx * this.s + dz * this.c]; }
  Ld(d) { const x = d[0], z = d.length > 2 ? d[2] : d[1]; return [x * this.c - z * this.s, x * this.s + z * this.c]; }
  Wd(x, z) { return [x * this.c + z * this.s, -x * this.s + z * this.c]; }

  kit(name = 'shell') {
    let k = this.kits[name];
    if (!k) { k = this.kits[name] = new Kit(name === 'shell' ? 16384 : 8192); k.lightGroup(this.gid); k.push(this.M); k.R = rng(this.id + name); k.room = this; }
    return k;
  }
  get k() { return this.kit('shell'); }
  get f() { return this.kit('furn'); }
  get d() { return this.kit('detail'); }

  winInfo(w) {
    const l = this.L([w.pos[0], w.sill, w.pos[2]]), n = this.Ld(w.normal);
    // distance from outer face to the room boundary
    let depth = w.depth;
    if (this.round) depth = Math.hypot(l[0], l[2]) - this.r;
    else depth = Math.abs(n[0]) > Math.abs(n[1]) ? Math.abs(l[0]) - this.hx : Math.abs(l[2]) - this.hz;
    const inner = [l[0] - n[0] * depth, l[1], l[2] - n[1] * depth];
    return { w, id: w.id, outer: l, n, inner, depth, width: w.width, height: w.height, sill: l[1], shape: w.shape, ang: Math.atan2(inner[2], inner[0]), yaw: Math.atan2(-n[0], -n[1]) };
  }

  // ---------- navigation awareness ----------
  collectNav() {
    const nav = this.ctx.nav, segs = [];
    if (!nav) return segs;
    const seen = new Set();
    for (const [id, node] of nav.nodes) {
      if (node.room !== this.id) continue;
      for (const e of nav.adj.get(id) || []) {
        if (seen.has(e.id)) continue; seen.add(e.id);
        const pts = [nav.nodes.get(e.a).pos, ...(e.points || []), nav.nodes.get(e.b).pos].map((p) => this.L(p));
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          if (!e.enabled && e.disabledBy) continue;
          if (Math.abs(a[1]) > 1.5 && Math.abs(b[1]) > 1.5) continue;
          if (e.kind === 'spiral' && (Math.abs(a[1]) > 0.05 || Math.abs(b[1]) > 0.05)) continue;
          if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.05) continue;
          segs.push({ a, b, e, w: e.width || 2 });
        }
      }
    }
    return segs;
  }
  /** Replace the waypoints of a nav edge inside this room. pts = local [x,z] or [x,y,z] ordered from the room node outward. */
  reroute(edgeId, pts) {
    const nav = this.ctx.nav, e = nav?.getEdge(edgeId); if (!e) return false;
    const A = nav.getNode(e.a), fwd = A.room === this.id;
    const old = (e.points || []).slice(); if (!fwd) old.reverse();
    const outside = old.filter((p) => { const l = this.L(p); return this.inset(l[0], l[2]) < 0.3 || Math.abs(l[1]) > 0.2; });
    let mid = [...pts.map((p) => (p.length > 2 ? this.W(p) : this.W(p[0], 0, p[1]))), ...outside];
    if (!fwd) mid.reverse();
    nav.reconnect(edgeId, { points: mid, enabled: e.enabled });
    this.navSegs = this.collectNav();
    return true;
  }
  navDist(x, z) {
    let best = Infinity;
    for (const s of this.navSegs) {
      const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2], l = dx * dx + dz * dz;
      const t = clamp(((x - s.a[0]) * dx + (z - s.a[2]) * dz) / l, 0, 1);
      best = Math.min(best, Math.hypot(x - s.a[0] - dx * t, z - s.a[2] - dz * t));
    }
    return best;
  }
  /** distance inside the room boundary (positive inside) */
  inset(x, z) { return this.round ? this.r - Math.hypot(x, z) : Math.min(this.hx - Math.abs(x), this.hz - Math.abs(z)); }
  reserve(x, z, r) { this.occupied.push([x, z, r]); }
  /** plan anchor in local coords: {x,y,z,yaw,a} */
  anchor(id) { const a = this.ctx.plan.anchor(id); if (!a) return null; const l = this.L(a.pos); return { x: l[0], y: l[1], z: l[2], yaw: (a.yaw || 0) - this.yaw, a }; }
  free(x, z, r = 0.5, nav = 0.7) {
    if (this.inset(x, z) < r) return false;
    if (nav > 0 && this.navDist(x, z) < r + nav) return false;
    for (const o of this.occupied) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false;
    return true;
  }
  /** is a wall spot blocked by an enchanted slot? */
  slotHit(x, y, z, r = 0.5, h = 1) {
    for (const s of this.slots) {
      const cy = s.kind === 'armour' || s.anchor === 'base' ? s.l[1] + (s.height || 2) / 2 : s.l[1];
      if (Math.hypot(s.l[0] - x, s.l[2] - z) < (s.width || 1) / 2 + r && Math.abs(cy - y) < (s.height || 1) / 2 + h / 2) return true;
    }
    return false;
  }

  // ---------- gameplay data ----------
  seat(x, y, z, yaw, kind = 'chair', height = 0.45, house = this.house, extra) {
    const s = { pos: this.W(x, y, z), yaw: yaw + this.yaw, kind, height, ...extra };
    if (house) s.house = house;
    this.seats.push(s); return s;
  }
  spawn(x, y, z, yaw = 0) { this.spawns.push({ pos: this.W(x, y, z), yaw: yaw + this.yaw }); }
  /** box collider, base at y */
  col(x, y, z, sx, sy, sz, yaw = 0, o) { const c = this.ctx.collision.addBox(this.W(x, y + sy / 2, z), [sx / 2, sy / 2, sz / 2], { yaw: yaw + this.yaw, tag: 'halls:' + this.id, ...o }); this.colliders.push(c); return c; }
  colCyl(x, y, z, r, h, o) { const c = this.ctx.collision.addCylinder(this.W(x, y, z), r, h, { tag: 'halls:' + this.id, ...o }); this.colliders.push(c); return c; }
  colWall(x0, z0, x1, z1, y0, y1, t = 0.4) { const a = this.W(x0, 0, z0), b = this.W(x1, 0, z1); const c = this.ctx.collision.addWall([a[0], a[2]], [b[0], b[2]], this.y + y0, this.y + y1, t, { tag: 'halls:' + this.id }); this.colliders.push(c); return c; }
  floorCol(holes = []) {
    const C = this.ctx.collision, tag = 'halls:' + this.id;
    if (this.round) {
      if (!holes.length) { this.colliders.push(C.addCylinder([this.cx, this.y - 0.5, this.cz], this.r + 0.3, 0.5, { tag })); return; }
      // strips avoiding circular holes
      const n = 24, st = (this.r * 2) / n;
      for (let i = 0; i < n; i++) {
        const z = -this.r + (i + 0.5) * st, hw = Math.sqrt(Math.max(0, this.r * this.r - Math.max(0, Math.abs(z) - st / 2) ** 2)) + 0.2;
        let spans = [[-hw, hw]];
        for (const h of holes) { const dz = Math.abs(z - h.z); if (dz < h.r) { const c = Math.sqrt(h.r * h.r - dz * dz); spans = spans.flatMap(([a, b]) => [[a, Math.min(b, h.x - c)], [Math.max(a, h.x + c), b]]).filter(([a, b]) => b - a > 0.05); } }
        for (const [a, b] of spans) this.col((a + b) / 2, -0.5, z, b - a, 0.5, st + 0.01);
      }
    } else this.col(0, -0.5, 0, this.hx * 2 + 0.4, 0.5, this.hz * 2 + 0.4);
  }

  // ---------- lights & fx ----------
  /** o: {color, i, r, flicker, size, vol, always, day, min} */
  light(x, y, z, o = {}) { return this.lightW(this.W(x, y, z), o); }
  lightW(p, o = {}) {
    const l = { p: [...p], color: o.color || WARM, i: o.i ?? 6, r: o.r ?? 8, flicker: o.flicker ?? 0.06, size: o.size ?? 0.25, vol: o.vol ?? 0.5, seed: this.R() * 100, on: 1, mode: o.mode || 'room', room: this, k: 1 };
    this.lights.push(l); this.world.lights.push(l); return l;
  }
  fxW(kind, p, w, h, o = {}) {
    const e = { kind: FLAME[kind] ?? kind, p: [...p], w, h, d: o.d ?? w, yaw: o.yaw || 0, i: o.i ?? 1, flag: o.flag ?? 0, color: o.color || [1, 1, 1], seed: this.R() * 10, on: true };
    this.fxList.push(e); return e;
  }
  fx(kind, x, y, z, w, h, o) { return this.fxW(kind, this.W(x, y, z), w, h, o); }
  setFx(e, on) { e.on = on; if (e.batch) e.batch.setParams(e.idx, e.kind, e.seed, on ? e.i : 0, e.flag); }

  /** Turn anchors collected in a kit (world space) into runtime things. */
  consume(anchors, o = {}) {
    const out = { flames: [], lights: [] };
    for (const a of anchors) {
      const s = a.s || 1, p = a.p;
      switch (a.kind) {
        case 'flame': {
          const e = this.fxW('candle', p, 0.016 * s * (a.size || 1), 0.05 * s * (a.size || 1), { flag: a.flag ?? o.flag ?? 0, i: a.i ?? 1, color: a.color });
          out.flames.push(e);
          if (a.light) out.lights.push(this.lightW([p[0], p[1] + 0.08, p[2]], { i: a.light, r: a.r || 5, color: a.lc || CANDLE, size: 0.08, flicker: 0.08 }));
          break;
        }
        case 'torch': {
          const e = this.fxW('torch', p, 0.32 * s * (a.size || 1), 0.6 * s * (a.size || 1), { flag: a.flag ?? 3, color: a.color });
          out.flames.push(e);
          const l = this.lightW([p[0] + Math.sin(a.yaw) * 0.35, p[1] + 0.35, p[2] + Math.cos(a.yaw) * 0.35], { i: a.light ?? 14, r: a.r || 11, color: a.lc || FIRE, flicker: 0.16, size: 0.3, mode: 'torch' });
          out.lights.push(l);
          this.fxW('halo', [p[0], p[1] + 0.25, p[2]], 1.6, 1.6, { color: [0.10, 0.045, 0.015], flag: 3 });
          if (a.interact !== false) this.candleItem(p, [e], [l], 'torch');
          break;
        }
        case 'fire': {
          const w = (a.w || 1) * s, h = (a.h || 0.9) * s, d = (a.d || 0.4) * s;
          const e = this.fxW('fire', p, w, h, { d, yaw: a.yaw, flag: 3, i: a.i ?? 1, color: a.color });
          const em = this.fxW('embers', [p[0], p[1] + 0.1, p[2]], w * 0.8, h * 1.8, { d, yaw: a.yaw, flag: 3 });
          const sh = this.fxW('shimmer', [p[0], p[1] + h * 0.5, p[2]], w * 1.1, h * 1.6, { flag: 3 });
          const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), off = a.off ?? 0.7;
          const l = this.lightW([p[0] + fx * off, p[1] + Math.max(0.5, h * 0.7), p[2] + fz * off], { i: (a.light ?? 16) * 0.6, r: a.r || 10, color: a.lc || FIRE, flicker: 0.14, size: 0.8, mode: 'fire', vol: 0.4 });
          const l2 = this.lightW([p[0] + fx * 0.25, p[1] + h * 0.5, p[2] + fz * 0.25], { i: (a.light ?? 16) * 0.03, r: 2.2 * Math.max(1, w), color: a.lc || FIRE, flicker: 0.2, size: 0.4, mode: 'fire', vol: 0 });
          out.flames.push(e, em, sh); out.lights.push(l, l2);
          (this.fires ||= []).push({ p, e, l });
          break;
        }
        case 'light': out.lights.push(this.lightW(p, a)); break;
        case 'halo': this.fxW('halo', p, a.size * s, a.size * s, { color: a.color, flag: a.flag ?? 0, i: a.i ?? 1 }); break;
        case 'seat': { const q = { pos: [...p], yaw: a.yaw, kind: a.seat || 'chair', height: (a.h ?? 0.45) * s, ...(a.extra || {}) }; const hs = a.house ?? this.house; if (hs) q.house = hs; this.seats.push(q); break; }
        case 'col': this.colliders.push(this.ctx.collision.addBox([p[0], p[1] + (a.sy * s) / 2, p[2]], [(a.sx * s) / 2, (a.sy * s) / 2, (a.sz * s) / 2], { yaw: a.yaw, tag: 'halls:' + this.id })); break;
        case 'cyl': this.colliders.push(this.ctx.collision.addCylinder(p, a.r * s, a.h * s, { tag: 'halls:' + this.id })); break;
        case 'candles': break;
      }
    }
    return out;
  }
  /** Build with fn(kit) at a local transform and consume anchors; returns consumed handles. */
  build(kit, x, y, z, yaw, fn, s = 1) {
    const n0 = kit.anchors.length;
    kit.tf(x, y, z, yaw, fn, s);
    const got = kit.anchors.splice(n0);
    return this.consume(got);
  }
  /** Additive light shaft from local point a to b. o: {r0, r1, color, i, mode: 0 sun | 1 constant | 2 room level | 3 hall} */
  shaft(a, b, o = {}) {
    const W = this.world;
    const t = W.tpl('shaft', (k) => {
      k.m('shaft');
      for (const s of [1, 0.62]) k.surf(16, 4, (u, v) => { const an = u * TAU, r = s * lerp(0.6, 1, v); return [Math.cos(an) * r, v, Math.sin(an) * r]; }, { wrap: true, raw: true, uv: [1, 1], face: (p) => [p[0], 0, p[2]], pen: () => k.occ(s < 1 ? 0.8 : 0.6) });
    }, { maxDist: 160 });
    const A = this.W(a), B = this.W(b), d = v3.sub(B, A), L = v3.len(d), Y = v3.scale(d, 1 / L);
    const X = v3.norm(v3.cross(Y, Math.abs(Y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), Z = v3.cross(X, Y), r = o.r || 1, rx = (o.rx || r), rz = (o.rz || r);
    const M = new Float32Array([X[0] * rx, X[1] * rx, X[2] * rx, 0, d[0], d[1], d[2], 0, Z[0] * rz, Z[1] * rz, Z[2] * rz, 0, A[0], A[1], A[2], 1]);
    (this.shafts ||= []).push({ matrix: M, color: [...(o.color || [1, 1, 1]), 1], params: [o.mode ?? 0, (o.i ?? 0.1) * 2.5, this.R() * 10, 0] });
    this._shaftT = t;
  }
  /** Place a candle group and make it interactable. */
  candles(kit, x, y, z, yaw, fn, o = {}) {
    const r = this.build(kit, x, y, z, yaw, fn, o.s || 1);
    if (r.flames.length) {
      if (o.light && !r.lights.length) { const p = r.flames[0].p; r.lights.push(this.lightW([p[0], p[1] + 0.15, p[2]], { i: o.light, r: o.r || 5, color: CANDLE, size: 0.1, flicker: 0.07 })); }
      if (o.interact !== false) this.candleItem(r.flames[0].p, r.flames, r.lights);
    }
    return r;
  }

  // ---------- instancing ----------
  inst(t, x, y, z, yaw = 0, s = 1, o = {}) {
    if (typeof t === 'string') t = this.world.templates.get(t);
    const p = this.W(x, y, z), rot = Array.isArray(yaw) ? [yaw[0], yaw[1] + this.yaw, yaw[2]] : yaw + this.yaw;
    const shared = this.poolKey !== this.id;
    const key = `${o.pool || this.poolKey}/${t.name}${o.tag ? '/' + o.tag : ''}`;
    const pool = this.world.pool(key, t, { shadow: o.shadow ?? t.o.shadow, maxDist: o.maxDist, tier: o.tier ?? t.o.tier ?? 1, dynamic: o.dynamic, pad: o.pad });
    pool.single = !shared && !o.pool;
    const it = { position: p, rotation: rot, scale: s, color: o.color, lightGroup: this.gid, params: o.params, ref: o.ref };
    pool.list.push(it); pool.owners.push(this);
    if (t.anchors.length && o.anchors !== false) {
      const M = m4.compose(p, rot, s), sc = typeof s === 'number' ? s : s[1], ry = Array.isArray(rot) ? rot[1] : rot;
      return this.consume(t.anchors.map((a) => ({ ...a, p: m4.transformPoint(M, a.p), yaw: a.yaw + ry, s: a.s * sc })), o);
    }
    return null;
  }

  // ---------- interaction ----------
  item(def) {
    const it = this.ctx.interact.register({ room: this.id, id: `halls.${this.id}.${def.kind}.${uid++}`, ...def });
    this.items.push(it); this.world.stats.interact++; return it;
  }
  candleItem(p, flames, lights, kind = 'candle') {
    const state = { lit: true };
    const set = (on) => {
      if (state.lit === on) return false;
      state.lit = on; for (const f of flames) this.setFx(f, on); for (const l of lights) l.on = on ? 1 : 0;
      if (on) this.ctx.events.emit('audio:play', { name: 'ignite', position: p, volume: 0.5 });
      else this.ctx.particles.emit({ position: p, count: 6, speed: 0.1, velocity: [0, 0.3, 0], life: 1.6, size: 0.03, sizeEnd: 0.15, color: [0.5, 0.5, 0.5], alpha: 0.25, additive: false, shape: 'smoke' });
      it.prompt = on ? '熄灭 Extinguish' : '点燃 Light';
    };
    const it = this.item({ kind, position: [...p], radius: kind === 'torch' ? 0.4 : 0.25, state, prompt: '熄灭 Extinguish', tags: ['light'],
      actions: { ignite: () => set(true), extinguish: () => set(false), use: () => set(!state.lit) } });
    return it;
  }
  /**
   * Movable / breakable prop backed by an instance. t = template. o: {kind, s, color, radius, lift (centre height), breakable, prompt, tags}
   */
  movable(t, x, y, z, yaw = 0, o = {}) {
    if (typeof t === 'string') t = this.world.templates.get(t);
    const home = this.W(x, y, z), s = o.s || 1, lift = (o.lift ?? 0.1) * s;
    const P = { t, pos: [...home], home, q: yawQ(yaw + this.yaw), q0: yawQ(yaw + this.yaw), s, vel: [0, 0, 0], held: false, batch: null, idx: 0, room: this, lift, spin: 0 };
    P.apply = () => { if (P.batch) P.batch.setMatrix(P.idx, m4.fromQuat(P.pos, P.q, P.hidden ? 0.0001 : s)); };
    this.inst(t, x, y, z, yaw, s, { tag: 'mov', dynamic: true, color: o.color, anchors: false, ref: (b, i) => { P.batch = b; P.idx = i; } });
    const kind = o.kind || (o.breakable ? 'breakable' : 'prop');
    const state = { held: false }; if (o.breakable || kind === 'breakable') state.broken = false;
    const ctx = this.ctx;
    const centre = () => [P.pos[0], P.pos[1] + lift, P.pos[2]];
    const actions = {
      levitate: () => { if (state.broken) return false; P.held = state.held = true; P.vel = [0, 0, 0]; this.world.movers = this.world.movers.filter((m) => m !== P); if (kind === 'book') ctx.events.emit('audio:play', { name: 'book_fly', position: P.pos, volume: 0.5 }); },
      move: (c) => {
        if (!c.position) return false;
        P.pos[0] = c.position[0]; P.pos[1] = c.position[1] - lift; P.pos[2] = c.position[2];
        if (c.rotation && c.rotation.length === 4) P.q = [...c.rotation]; else if (typeof c.yaw === 'number') P.q = yawQ(c.yaw);
        P.apply();
      },
      release: (c) => { P.held = state.held = false; P.vel = c.velocity ? [...c.velocity] : [0, 0, 0]; if (!this.world.movers.includes(P)) this.world.movers.push(P); },
      repair: () => {
        state.broken = false; P.hidden = false; P.held = state.held = false; P.pos = [...home]; P.q = [...P.q0]; P.vel = [0, 0, 0];
        this.world.movers = this.world.movers.filter((m) => m !== P); P.apply();
        ctx.events.emit('audio:play', { name: 'repair', position: home, volume: 0.5 });
      },
    };
    if ('broken' in state) actions.break = () => {
      if (state.broken) return false;
      state.broken = true; P.hidden = true; P.held = state.held = false; P.apply();
      const c = centre();
      ctx.particles.emit({ position: c, count: 40, speed: 2.5, velocity: [0, 1.2, 0], life: 1.2, size: 0.025, sizeEnd: 0.015, color: o.shard || [0.7, 0.65, 0.6], alpha: 1, alphaEnd: 0.6, additive: false, gravity: 9, drag: 0.3, shape: 'flake', radius: 0.1 });
      ctx.particles.emit({ position: c, count: 8, speed: 0.6, life: 1.2, size: 0.1, sizeEnd: 0.4, color: [0.6, 0.55, 0.5], alpha: 0.2, additive: false, shape: 'smoke' });
      ctx.events.emit('audio:play', { name: 'shatter', position: c, volume: 0.8 });
      ctx.events.emit('fx:burst', { kind: 'dust', position: c });
    };
    if (kind === 'book') actions.use = () => { ctx.events.emit('audio:play', { name: 'page', position: P.pos, volume: 0.6 }); if (!P.held) { P.vel = [0, 2.2, 0]; P.spin = 6; if (!this.world.movers.includes(P)) this.world.movers.push(P); } };
    else if (o.use) actions.use = (c) => o.use(c, P);
    P.breakable = 'broken' in state; P.actions = actions;
    const bb = (t.bounds ||= computeBounds(t.kit.buf, t.kit.vcount));
    const halfExtents = [0, 1, 2].map((i) => Math.max(0.01, ((bb.max[i] - bb.min[i]) / 2) * s));
    P.item = this.item({ kind, position: centre, radius: (o.radius ?? 0.2) * Math.max(1, s * 0.8), state, actions, halfExtents, getRotation: () => [...P.q], home: [home[0], home[1] + lift, home[2]], tags: ['levitatable', ...(o.tags || [])], prompt: o.prompt || (kind === 'book' ? '翻阅 Read' : undefined) });
    return P;
  }
  seatItem(x, y, z, yaw, kind = 'chair', h = 0.45) {
    const s = this.seat(x, y, z, yaw, kind, h);
    this.item({ kind: 'seat', position: this.W(x, y + h, z), radius: 0.4, state: { seat: s }, prompt: '坐下 Sit', actions: { use: () => true } });
    return s;
  }

  // ---------- finalisation ----------
  finish(o = {}) {
    const sc = this.ctx.scene;
    const tiers = { shell: 0, furn: 1, detail: 2 };
    for (const [name, k] of Object.entries(this.kits)) {
      if (k.anchors.length) { this.consume(k.anchors); k.anchors.length = 0; }
      if (!k.icount) continue;
      const cfg = (this.kitCfg || {})[name] || {};
      const tier = cfg.tier ?? tiers[name] ?? 1;
      const b = sc.add(k, { name: `halls.${this.id}.${name}`, layers: cfg.layers || 'interior', castShadow: cfg.shadow ?? (name === 'shell' || (name === 'furn' && !!this.furnShadow)), shadowDistance: cfg.shadowDist ?? 120, lightGroup: this.gid, ...cfg.opts });
      this.world.stats.verts += k.vcount; this.world.stats.tris += k.triangleCount;
      this.batches.push({ b, tier });
    }
    this.kits = {};
    // fx batches
    const groups = {};
    for (const e of this.fxList) { const g = e.kind === 0 || e.kind === 4 ? 'one' : e.kind === 3 ? 'embers' : e.kind === 6 ? 'shimmer' : 'five'; (groups[g] ||= []).push(e); }
    for (const [g, list] of Object.entries(groups)) {
      const b = sc.addInstances(this.world.fx.meshes[g], {
        name: `halls.${this.id}.fx.${g}`, layers: 'interior', castShadow: false, boundsPadding: 1.5, lightGroup: this.gid, maxDistance: g === 'shimmer' ? 30 : 200, sortBias: g === 'shimmer' ? 1000 : 0,
        instances: list.map((e) => ({ position: e.p, rotation: e.yaw, scale: [e.w, e.h, Math.max(e.d, 0.01)], color: [...e.color, 1], params: [e.kind, e.seed, e.on ? e.i : 0, e.flag] })),
      });
      list.forEach((e, i) => { e.batch = b; e.idx = i; });
      this.world.stats.flames += list.length;
      this.batches.push({ b, tier: this.farLights ? 0 : 1 });
    }
    if (this.shafts) this.addBatch(sc.addInstances(this.world.tplMesh(this._shaftT), { name: `halls.${this.id}.shafts`, instances: this.shafts, layers: 'interior', castShadow: false, lightGroup: this.gid, maxDistance: 160 }), 1);
    if (!this.spawns.length) this.autoSpawns();
    // footstep surface for gameplay
    const surf = this.surface || (/^ravenclaw/.test(this.id) ? 'carpet' : /^(gryffindor|hufflepuff|hero_study)/.test(this.id) ? 'wood' : 'stone');
    for (const c of this.colliders) if (c && !c.surface && c.center && Math.abs(c.center[1] + ((c.half ? c.half[1] : c.halfHeight) || 0) - this.y) < 0.03) c.surface = surf;
    this.world.stats.seats += this.seats.length;
    this.built = true;
  }
  autoSpawns(n = 6) {
    const R = rng(this.id + 'spawn');
    if (this.free(0, 0, 0.4, 0)) this.spawn(0, 0, 0, 0);
    for (let i = 0; i < 200 && this.spawns.length < n; i++) {
      const x = R.range(-this.hx, this.hx) * 0.8, z = R.range(-this.hz, this.hz) * 0.8;
      if (this.free(x, z, 0.5, 0)) this.spawn(x, 0, z, Math.atan2(-x, -z));
    }
    if (!this.spawns.length) this.spawn(0, 0, 0, 0);
  }
  addBatch(b, tier = 1) { this.batches.push({ b, tier }); return b; }
  /** Show or hide a batch independently of streaming. */
  toggle(b, on) { const e = this.batches.find((q) => q.b === b); if (e) { e.off = !on; b.visible = on && this.tierVis[e.tier]; } else b.visible = on; }

  distTo(p) {
    const l = this.L(p);
    const dx = this.round ? Math.max(0, Math.hypot(l[0], l[2]) - this.r) : Math.hypot(Math.max(0, Math.abs(l[0]) - this.hx), Math.max(0, Math.abs(l[2]) - this.hz));
    const dy = Math.max(0, -l[1], l[1] - this.h);
    return Math.hypot(dx, dy * (this.vWeight || 1));
  }
  setVis(d) {
    for (let t = 0; t < 3; t++) {
      const v = d < this.range[t] + (this.tierVis[t] ? 4 : 0);
      if (v !== this.tierVis[t] || this._visDirty) {
        this.tierVis[t] = v;
        for (const e of this.batches) if (e.tier === t) e.b.visible = v && !e.off;
        if (t === 1 && this.shared && this.poolRefs) { for (const [b, i] of this.poolRefs) b.setVisible(i, v); this.world.poolsDirty = true; }
      }
    }
    this._visDirty = false;
    this.visible = this.tierVis[0];
  }
}

export const yawQ = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

export function updateMovers(W, dt) {
  if (!W.movers.length || dt <= 0) return;
  const C = W.ctx.collision;
  W.movers = W.movers.filter((P) => {
    if (P.held || P.hidden) return false;
    P.vel[1] -= 9.81 * dt;
    const prevY = P.pos[1];
    for (let i = 0; i < 3; i++) P.pos[i] += P.vel[i] * dt;
    // settle upright
    let yaw = 2 * Math.atan2(P.q[1], P.q[3]);
    if (P.spin) { yaw += P.spin * dt; P.spin *= Math.exp(-dt * 2); }
    P.q = yawQ(yaw);
    let g = C.groundHeight(P.pos[0], P.pos[2], Math.max(prevY, P.pos[1]) + 0.05);
    // small props also rest on their home surface
    if (Math.hypot(P.pos[0] - P.home[0], P.pos[2] - P.home[2]) < 0.25 && prevY >= P.home[1] - 0.02) g = Math.max(g, P.home[1]);
    if (!isFinite(g)) g = P.room.y;
    if (P.pos[1] <= g && P.vel[1] <= 0) {
      const impact = -P.vel[1];
      P.pos[1] = g; P.spin = 0; P.apply();
      if (P.breakable && impact > 7) { P.actions.break(); return false; }
      if (impact > 3) { P.vel = [P.vel[0] * 0.4, impact * 0.25, P.vel[2] * 0.4]; return true; }
      P.vel = [0, 0, 0]; return false;
    }
    P.apply(); return true;
  });
}
