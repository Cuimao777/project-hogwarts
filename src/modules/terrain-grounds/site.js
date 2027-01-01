// Shared build context: site frames, chunked static geometry, instanced props, colliders, lights, smoke sources.
import { Geo, m4, rng, clamp, lerp, smoothstep } from './geo.js';
import { grounded } from './shading.js';

export class Frame {
  constructor(S, x, y, z, yaw = 0) { this.S = S; this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  wx(lx, lz) { return this.x + lx * this.c + lz * this.s; }
  wz(lx, lz) { return this.z - lx * this.s + lz * this.c; }
  w(lx, ly, lz) { return [this.wx(lx, lz), this.y + ly, this.wz(lx, lz)]; }
  w2(lx, lz) { return [this.wx(lx, lz), this.wz(lx, lz)]; }
  l(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
  /** terrain height in local coords */
  g(lx, lz) { return this.S.H(this.wx(lx, lz), this.wz(lx, lz)) - this.y; }
  dir(lx, lz) { return [lx * this.c + lz * this.s, 0, -lx * this.s + lz * this.c]; }
  sub(lx, ly, lz, yaw = 0) { return new Frame(this.S, this.wx(lx, lz), this.y + ly, this.wz(lx, lz), this.yaw + yaw); }
  range(hx, hz, cx = 0, cz = 0, n = 4) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const h = this.g(cx - hx + (2 * hx * i) / n, cz - hz + (2 * hz * j) / n); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return [lo, hi];
  }
  apply(g) { return g.push(m4.compose([this.x, this.y, this.z], this.yaw)); }
  // colliders in local space
  box(cx, cy, cz, hx, hy, hz, yaw = 0, o) { return this.S.col(this.S.ctx.collision.addBox(this.w(cx, cy, cz), [hx, hy, hz], { yaw: this.yaw + yaw, tag: this.tag || 'grounds', ...o })); }
  solid(x0, y0, z0, x1, y1, z1, o) { return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2, 0, o); }
  cyl(x, y, z, r, h, o) { return this.S.col(this.S.ctx.collision.addCylinder(this.w(x, y, z), r, h, { tag: this.tag || 'grounds', ...o })); }
  ramp(a, b, w, o) { return this.S.col(this.S.ctx.collision.addRamp(this.w(...a), this.w(...b), w, { tag: this.tag || 'grounds', ...o })); }
  wall(x0, z0, x1, z1, y0, y1, t = 0.4, o) { return this.S.col(this.S.ctx.collision.addWall(this.w2(x0, z0), this.w2(x1, z1), this.y + y0, this.y + y1, t, { tag: this.tag || 'grounds', ...o })); }
}

// structures whose walkable surfaces are timber, for footstep sounds
const TIMBER = /^grounds:(stand|terrace|jetty|boatshed|broomshed|changing|pottingshed|shack|signalbox|shelter)$/;

export class Site {
  constructor(ctx) {
    this.ctx = ctx; this.T = ctx.terrain; this.plan = ctx.plan;
    this.chunks = new Map(); this.props = new Map(); this.propDefs = new Map();
    this.lights = []; this.glows = []; this.smokes = []; this.places = {}; this.seats = [];
    this.colliders = 0; this.tris = 0; this.verts = 0; this.buildings = 0; this.batches = [];
    this.updaters = []; this.settlers = []; this.occupied = []; this.views = {};
    this.groups = new Map();
    this.R = rng('grounds-site');
    this._buildPathIndex();
  }
  H(x, z) { return this.T.heightAt(x, z); }
  /** height that stays on top of a coarsely tessellated terrain mesh; for draped surfaces */
  Hd(x, z) {
    const h = this.T.heightAt(x, z);
    if (this._coarse === undefined) this._coarse = !this.ctx.services?.get?.('landscape')?.treesNear;
    if (!this._coarse || (Math.abs(x - 64) < 380 && Math.abs(z + 64) < 380)) return h;
    const C = 8, i = Math.floor(x / C) * C, j = Math.floor(z / C) * C, u = (x - i) / C, v = (z - j) / C;
    const a = this._hc(i, j), b = this._hc(i + C, j), c = this._hc(i, j + C), e = this._hc(i + C, j + C);
    const q = v >= u ? a + (e - c) * u + (c - a) * v : a + (b - a) * u + (e - b) * v;
    return Math.max(h, q);
  }
  _hc(x, z) { const m = (this._hcache ||= new Map()), k = x * 100003 + z; let h = m.get(k); if (h === undefined) { h = this.T.heightAt(x, z); m.set(k, h); } return h; }
  frame(x, z, yaw = 0, y) { return new Frame(this, x, y ?? this.H(x, z), z, yaw); }
  col(c) { this.colliders++; if (c && !c.surface && TIMBER.test(c.tag || '')) c.surface = 'wood'; return c; }

  // ---- path / nav clearance ----
  _buildPathIndex() {
    this.pidx = new Map(); const C = (this.pc = 32);
    const addSeg = (ax, az, bx, bz, hw, id) => {
      const s = { ax, az, bx, bz, dx: bx - ax, dz: bz - az, hw, id }; s.l2 = s.dx * s.dx + s.dz * s.dz || 1e-9;
      const r = hw + 12;
      for (let i = Math.floor((Math.min(ax, bx) - r) / C); i <= Math.floor((Math.max(ax, bx) + r) / C); i++) for (let j = Math.floor((Math.min(az, bz) - r) / C); j <= Math.floor((Math.max(az, bz) + r) / C); j++) {
        const k = i * 10007 + j; let l = this.pidx.get(k); if (!l) this.pidx.set(k, (l = [])); l.push(s);
      }
    };
    this.addClear = (pts, hw, id) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; addSeg(a[0], a[a.length - 1], b[0], b[b.length - 1], hw, id); } };
    for (const p of this.plan.paths) this.addClear(p.samples, p.width / 2, p.id);
  }
  /** distance from (x,z) to the nearest path edge (negative inside); 12 if none near */
  clear(x, z, ignore) {
    const l = this.pidx.get(Math.floor(x / this.pc) * 10007 + Math.floor(z / this.pc)); let best = 12;
    if (l) for (const s of l) {
      if (s.id === ignore) continue;
      let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) - s.hw; if (d < best) best = d;
    }
    return best;
  }
  occupy(x, z, r) { this.occupied.push([x, z, r]); }
  free(x, z, r = 1) { for (const o of this.occupied) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false; return true; }
  /** true when no tree trunk of the landscape team stands within r */
  noTree(x, z, r = 2) {
    if (this._land === undefined) this._land = this.ctx.services?.get?.('landscape') || null;
    if (!this._land?.treesNear) return true;
    try { return this._land.treesNear([x, z], r, { limit: 1 }).length === 0; } catch { return true; }
  }
  /** approximate number of tree crowns crossing the sight line a->b */
  treesBetween(a, b) {
    this.noTree(a[0], a[2], 0); const L = this._land; if (!L?.treesNear) return 0;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]); let n = 0;
    try {
      const T = L.treesNear([(a[0] + b[0]) / 2, (a[2] + b[2]) / 2], len / 2 + 20, { limit: 1500, shrubs: len < 80 });
      for (const t of T) {
        const p = t.position || t.pos; if (!p) continue;
        const u = clamp(((p[0] - a[0]) * (b[0] - a[0]) + (p[2] - a[2]) * (b[2] - a[2])) / (len * len || 1), 0, 1);
        const x = a[0] + (b[0] - a[0]) * u, z = a[2] + (b[2] - a[2]) * u, y = a[1] + (b[1] - a[1]) * u;
        if (Math.hypot(p[0] - x, p[2] - z) < (t.crownRadius || 5) + 2 + (1 - u) * len * 0.08 && y < p[1] + (t.height || 15) + 2) n += u < 0.5 ? 3 : 1;
      }
    } catch { return 0; }
    return n;
  }
  anchor(id, pos, yaw, tags, o = {}) { const k = 'grounds_' + id; if (this.plan.extend?.anchor && !this.plan.anchors?.[k]) this.plan.extend.anchor(k, { pos, yaw, tags, ...o }); }
  perch(pos, yaw = 0) { this._np = (this._np || 0) + 1; if (this._np <= 40) this.anchor('perch' + this._np, pos, yaw, ['perch', 'facing']); }
  berth(pos, yaw, tie) { const l = (this.api.berths ||= []); l.push({ id: 'grounds_berth' + l.length, position: pos, pos, yaw, tie }); }

  // ---- light groups ----
  group(name, kind = 'lamp', o = {}) {
    const full = 'grounds:' + name;
    let g = this.groups.get(full);
    if (!g) { const rec = this.ctx.lights.group(full, { intensity: 0 }); g = { name: full, id: rec.id, rec, kind, seed: (this.groups.size * 0.618034) % 1, ...o }; this.groups.set(full, g); }
    return g.id;
  }

  // ---- static geometry ----
  /**
   * Build a static object with LODs. fn(g, lod) draws in the frame's local space (or world if F is null).
   * Only lod 0 should register colliders/lights (guard with g.hi).
   */
  build(name, F, fn, o = {}) {
    const dists = o.lods || [120, 500, 4000];
    const lods = [];
    for (let l = 0; l < dists.length; l++) {
      const g = new Geo(o.lodMap ? o.lodMap[l] : l, l ? 4096 : 16384, name);
      g.F = F; g.first = l === 0;
      fn(g, g.lod);
      if (!g.icount) { if (l === 0) return null; break; }
      if (o.ground !== false) this.groundify(g, F);
      lods.push({ mesh: this.mesh(g, `${name}.${l}`), distance: dists[l] });
    }
    const b = this.ctx.scene.add(lods, { name: 'grounds.' + name, position: F ? [F.x, F.y, F.z] : [0, 0, 0], rotation: F ? F.yaw : 0, shadowDistance: o.shadow ?? 900, ...o.opts });
    this.batches.push(b);
    return b;
  }
  mesh(g, name) { this.tris += g.icount / 3; this.verts += g.vcount; return this.ctx.scene.createMesh(g, { name: 'grounds.' + name }); }

  /** write height-above-terrain into user.x of grounded materials */
  groundify(g, F) {
    const f = g.f32, cache = new Map();
    for (let i = 0; i < g.vcount; i++) {
      if (!grounded.has(g.vmat[i])) continue;
      const o = i << 4; if (f[o + 14] !== 0 || f[o + 15] !== 0) continue;
      let x = f[o], y = f[o + 1], z = f[o + 2];
      if (F) { const wx = F.wx(x, z), wz = F.wz(x, z); x = wx; z = wz; y += F.y; }
      const k = Math.round(x * 0.5) * 100003 + Math.round(z * 0.5);
      let h = cache.get(k); if (h === undefined) { h = this.T.heightAt(Math.round(x * 0.5) * 2, Math.round(z * 0.5) * 2); cache.set(k, h); }
      f[o + 14] = 100 + clamp(y - h, -20, 60);
    }
  }

  /** Chunked world-space geometry for scattered static items. fn(g) called per LOD. */
  chunk(x, z, fn, kind = 'misc') {
    const C = kind === 'far' ? 256 : 128, key = `${kind}:${Math.floor(x / C)},${Math.floor(z / C)}`;
    let c = this.chunks.get(key);
    if (!c) { c = { kind, key, ox: (Math.floor(x / C) + 0.5) * C, oz: (Math.floor(z / C) + 0.5) * C, g: [0, 1, 2].map((l) => new Geo(l, 2048, key)) }; c.oy = Math.round(this.H(c.ox, c.oz)); for (const g of c.g) { g.push(m4.compose([-c.ox, -c.oy, -c.oz])); } this.chunks.set(key, c); }
    const n = kind === 'small' ? 2 : 3;
    for (let l = 0; l < n; l++) { const g = c.g[l]; g.reset(); g.first = l === 0; g.R = rng(Math.floor(x * 73 + z * 131)); fn(g, l); }
  }
  flushChunks() {
    const D = { misc: [90, 350, 2500], small: [60, 260], far: [200, 800, 6000] };
    for (const c of this.chunks.values()) {
      const F = new Frame(this, c.ox, c.oy, c.oz, 0), lods = [];
      c.g.forEach((g, l) => { if (g.icount) { this.groundify(g, F); lods.push({ mesh: this.mesh(g, c.key + l), distance: D[c.kind][l] }); } });
      if (lods.length) this.batches.push(this.ctx.scene.add(lods, { name: 'grounds.chunk.' + c.key, position: [c.ox, c.oy, c.oz], shadowDistance: c.kind === 'small' ? 150 : 500, layers: c.kind === 'small' ? 'noReflect' : 'default' }));
    }
    this.chunks.clear();
  }

  // ---- instanced props ----
  defProp(name, fn, o = {}) { this.propDefs.set(name, { fn, o }); }
  prop(name, x, y, z, yaw = 0, s = 1, o) {
    let l = this.props.get(name); if (!l) { if (!this.propDefs.has(name)) throw new Error('no prop ' + name); this.props.set(name, (l = [])); }
    const it = { position: [x, y, z], rotation: yaw, scale: s, ...o }; l.push(it);
    const d = this.propDefs.get(name).o;
    if (d.col && !(o && o.nocol)) { const k = typeof s === 'number' ? s : s[1]; const yw = typeof yaw === 'number' ? yaw : yaw[1];
      if (d.col.length === 2) this.col(this.ctx.collision.addCylinder([x, y - 0.5, z], d.col[0] * k, d.col[1] * k + 0.5, { tag: 'grounds:prop' }));
      else this.col(this.ctx.collision.addBox([x, y + d.col[1] * k * 0.5, z], [d.col[0] * k, d.col[1] * k * 0.5, d.col[2] * k], { yaw: yw, tag: 'grounds:prop' })); }
    return it;
  }
  /** prop resting on terrain */
  put(name, x, z, yaw = 0, s = 1, o) { return this.prop(name, x, this.H(x, z) - (o?.sink ?? 0.03), z, yaw, s, o); }
  fput(F, name, lx, lz, yaw = 0, s = 1, o) { return this.put(name, F.wx(lx, lz), F.wz(lx, lz), F.yaw + yaw, s, o); }
  fprop(F, name, lx, ly, lz, yaw = 0, s = 1, o) { const p = F.w(lx, ly, lz); return this.prop(name, p[0], p[1], p[2], F.yaw + yaw, s, o); }
  flushProps() {
    for (const [name, list] of this.props) {
      const { fn, o } = this.propDefs.get(name), D = o.lods || [40, 160, 500];
      const lods = [];
      for (let l = 0; l < D.length; l++) { const g = new Geo(l, 1024, name); fn(g, l); if (!g.icount) break; if (o.ground) { for (let i = 0; i < g.vcount; i++) if (grounded.has(g.vmat[i]) && g.f32[i * 16 + 14] === 0 && g.f32[i * 16 + 15] === 0) g.f32[i * 16 + 14] = 100 + g.f32[i * 16 + 1]; } lods.push({ mesh: this.mesh(g, name + l), distance: D[l] }); }
      if (!lods.length) continue;
      const b = this.ctx.scene.addInstances(lods, { name: 'grounds.' + name, instances: list, shadowDistance: o.shadow ?? Math.min(D[D.length - 1], 200), castShadow: o.cast ?? true, layers: o.layers || (D[D.length - 1] < 700 ? 'noReflect' : 'default'), boundsPadding: o.pad || 0, ...(o.opts || {}) });
      this.propDefs.get(name).batch = b; this.batches.push(b);
    }
  }

  // ---- lights, glows, smoke ----
  /** p world pos. o: {i, r, color, group, flicker, glow} */
  light(p, o = {}) {
    const L = { x: p[0], y: p[1], z: p[2], i: o.i ?? 14, r: o.r ?? 12, c: o.color || [1.0, 0.56, 0.24], g: o.group ?? this.group('lamps'), fl: o.flicker ?? 0.08, seed: this.lights.length * 1.7, far: o.far ?? 450 };
    if (L.i > 0) this.lights.push(L);
    if (o.glow !== 0) this.glows.push({ x: p[0], y: p[1], z: p[2], s: o.glow ?? 1, c: L.c, g: L.g, k: o.glowK ?? 1 });
    return L;
  }
  smoke(p, o = {}) { this.smokes.push({ x: p[0], y: p[1], z: p[2], s: o.s ?? 1, k: o.k ?? 1, dark: o.dark ?? 0.3, seed: (this.smokes.length * 0.731 + 0.37) % 1 }); }

  place(id, name, pos, o = {}) {
    const base = this.plan.grounds[id] || {};
    this.places[id] = { ...base, id, name: name || base.name || id, kind: o.kind || base.kind || 'landmark', position: pos, pos, center: base.center || [pos[0], pos[2]], y: pos[1], ...o };
    return this.places[id];
  }
  view(id, position, target, fov = 55, o = {}) {
    const g = this.H(position[0], position[2]); if (position[1] < g + 1.2 && !o.raw) position = [position[0], g + 1.7, position[2]];
    this.views[id] = { position, target, fov, ...o }; this.ctx.addViewpoint('grounds_' + id, this.views[id]);
  }
  seat(pos, yaw, kind = 'bench', height = 0.45) { this.seats.push({ pos, yaw, kind, height }); }

  /** Move an ext: nav node and reroute its outdoor link. */
  renav(id, pos, via = [], to) {
    const nav = this.ctx.nav, n = nav.getNode(id); if (!n) return;
    n.pos = [...pos];
    for (const e of [...(nav.adj.get(id) || [])]) {
      if (e.kind !== 'outdoor') continue;
      const other = to || (e.a === id ? e.b : e.a);
      nav.removeEdge(e.id);
      nav.addEdge(id, other, { kind: 'outdoor', points: via, width: 2 });
      break;
    }
  }
  drape(pts) { return pts.map((p) => [p[0], this.H(p[0], p[p.length - 1]), p[p.length - 1]]); }
}
