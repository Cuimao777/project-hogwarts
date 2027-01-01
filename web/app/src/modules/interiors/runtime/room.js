// Room build context handed to every dressing function.
// All coordinates are in the room's local frame: origin on the floor at the plan centre, +Y up, axes aligned with the room.
// yaw: forward = (sin yaw, cos yaw). The same build function may run once "dry" (no geometry) to learn colliders and seats.
import { Geo, dryGeo, m4, rng, hashString, clamp, lerp, TAU, frameM } from '../core/geo.js';
import { FxGeo, SPRITE } from '../core/fx.js';
import * as G from '../layout/poly.js';
import { blockDist } from '../layout/links.js';

const DRY_FX = (() => { const g = dryGeo(); for (const k of Object.getOwnPropertyNames(FxGeo.prototype)) if (k !== 'constructor') g[k] = () => g; return g; })();
const WARM = [1.0, 0.58, 0.28];

export class Room {
  constructor(W, cell, o = {}) {
    const S = cell.S;
    this.W = W; this.cell = cell; this.S = S; this.id = S.id; this.room = S.room || {}; this.kind = S.kind; this.tags = S.tags || [];
    this.dry = !!o.dry; this.lod = o.lod || 0; this.slot = cell.slot;
    this.seed = hashString(S.id);
    this.rng = rng(this.seed);
    this.style = cell.style; this.look = cell.look;
    this.reroute = !!o.reroute; this.later = o.later || null;
    const F = S.F; this.F = F;
    this.M = m4.compose([S.cx, S.y, S.cz], S.yaw);
    if (this.dry) { this.g = dryGeo(); this.d = this.g; this.fx = DRY_FX; }
    else { this.g = o.g || new Geo(8192, { lod: this.lod }); this.d = o.d || new Geo(8192, { lod: this.lod }); this.fx = o.fx || new FxGeo(1024); }
    for (const g of new Set([this.g, this.d, this.fx])) { g.resetTransform(); g._setM(this.M.slice()); g.setRoom(cell.slot); g.group = 0; g.reset(); g.R = rng(this.seed + 17); g.lod = this.lod; }
    this.fx.group = 0;

    // extents
    const r = S.inner; this.x0 = r[0]; this.z0 = r[1]; this.x1 = r[2]; this.z1 = r[3];
    this.w = r[2] - r[0]; this.dp = r[3] - r[1]; this.h = S.h; this.cx = (r[0] + r[2]) / 2; this.cz = (r[1] + r[3]) / 2;
    this.round = S.shape === 'round' && !S.clipped; this.r = this.round ? S.r * (S.facets ? Math.cos(Math.PI / S.facets) : 1) : Math.min(this.w, this.dp) / 2;
    if (this.round) { this.cx = this.cz = 0; }
    this.rect = S.shape === 'rect' && !S.clipped;
    this.area = S.area; this.under = !!S.underground; this.named = !!S.named; this.hero = !!S.hero;
    this.long = this.w >= this.dp ? 'x' : 'z';

    const L2 = (p) => F.l(p[0], p[1]), D2 = (n) => F.ld(n[0], n[1]);
    this.doors = S.portals.filter((P) => !P.link.off).map((P) => { const p = L2(P.p), n = D2(P.n), i = L2(P.inner || [P.p[0] + P.n[0], P.p[1] + P.n[1]]); return { id: P.link.id, x: p[0], z: p[1], nx: n[0], nz: n[1], yaw: Math.atan2(n[0], n[1]), w: P.width, h: P.height, kind: P.kind, ix: i[0], iz: i[1], to: P.other?.id, secret: P.kind === 'secret' || !!P.link.secret, gate: !!P.gate, foreign: !!P.foreign, P }; });
    this.windows = (cell.windows || S.windows).map((w) => { const p = L2(w.p), n = D2(w.n); return { id: w.id, x: p[0], z: p[1], nx: n[0], nz: n[1], yaw: Math.atan2(n[0], n[1]), w: w.width, h: w.height, sill: w.sill, top: w.sill + w.height, shape: w.shape, see: w.see, open: w.open, depth: w.depth, src: w }; });
    this.stairs = (S.stairMouths || []).map((m) => { const p = L2(m.p); return { x: p[0], z: p[1], up: m.up, core: m.core, type: m.core?.type }; });
    this.obstacles = S.blocks.filter((b) => !b.furn).map((b) => (b.r !== undefined ? { x: L2(b.c)[0], z: L2(b.c)[1], r: b.r, core: b.core } : { poly: b.poly.map(L2), core: b.core }));
    this.slots = (cell.slots || []).map((s) => { const p = L2([s.pos[0], s.pos[2]]), n = D2([s.normal[0], s.normal[2]]); const base = s.anchor === 'base' || s.kind === 'armour'; const y = s.pos[1] - S.y; return { kind: s.kind, id: s.id, x: p[0], z: p[1], y, y0: base ? y : y - s.height / 2, y1: base ? y + s.height : y + s.height / 2, nx: n[0], nz: n[1], yaw: Math.atan2(n[0], n[1]), w: s.width, h: s.height }; });
    this.paths = (cell.paths0 || S.paths).map((pl) => pl.map(L2));
    this.nodes = S.nodes.map((id) => { const q = (cell.nodes0 && cell.nodes0[id]) || W.L.nav.getNode(id).pos; const p = L2([q[0], q[2]]); return { id, x: p[0], z: p[1] }; });
    this.ceilAt = cell.ceilAt || (() => this.h);
    this.walls = this._walls();

    // records
    this.rec = { cols: [], seats: [], spawns: [], lights: [], sprites: [], props: [], items: [], movers: [], views: [], nodes: {}, ups: [], anchors: [], emits: [], floors: [], ramps: [] };
    this.occ = []; // placed footprints (local)
    this.keep = []; // reserved zones
    this.fr = { x: 0, y: 0, z: 0, yaw: 0, c: 1, s: 0 };
    this._stack = [];
    this._n = 0;
    this.clear = o.clear ?? 0.75; // half width kept free along nav paths
    for (const d of this.doors) { const dep = Math.max(1.6, Math.min(2.6, d.w * 0.8)); this.reserve(d.x + d.nx * dep / 2, d.z + d.nz * dep / 2, d.w + 0.8, dep, d.yaw); }
    for (const s of this.stairs) this.reserve(s.x, s.z, 2.2, 2.2, 0);
    for (const s of this.slots) if (s.kind === 'armour') this.reserve(s.x, s.z, s.w + 0.3, 1.2, s.yaw);
    for (const s of this.slots) if (s.kind === 'door' || s.kind === 'tapestry') this.reserve(s.x + s.nx * 0.6, s.z + s.nz * 0.6, s.w, 1.2, s.yaw);
  }

  // ------------------------------------------------------------------ frames
  /** Run fn in a sub-frame. Geometry builders and all record calls follow. */
  at(x, y, z, yaw, fn) {
    if (typeof yaw === 'function') { fn = yaw; yaw = 0; }
    const f = this.fr, p = this.P(x, y, z), a = f.yaw + yaw;
    this._stack.push(f); this.fr = { x: p[0], y: p[1], z: p[2], yaw: a, c: Math.cos(a), s: Math.sin(a) };
    const M = m4.compose([x, y, z], yaw), gs = this._gs();
    for (const g of gs) g.push(M);
    try { return fn(this); } finally { for (const g of gs) g.pop(); this.fr = this._stack.pop(); }
  }
  _gs() { return this._g || (this._g = [...new Set([this.g, this.d, this.fx])]); }
  /** Frame on a wall feature (door/window/slot or {x,z,nx,nz}): +Z into the room, +X to the right when facing the wall. */
  onWall(o, fn, off = 0, y = 0) { return this.at(o.x + o.nx * off, y, o.z + o.nz * off, Math.atan2(o.nx, o.nz), fn); }
  /** Current-frame point -> room-local. */
  P(x, y, z) { const f = this.fr; return [f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c]; }
  Y(yaw = 0) { return this.fr.yaw + yaw; }
  /** Room-local -> world. */
  toWorld(x, y, z) { const p = this.F.w(x, z); return [p[0], this.S.y + y, p[1]]; }
  toLocal(p) { const q = this.F.l(p[0], p[2]); return [q[0], p[1] - this.S.y, q[1]]; }
  /** Current-frame point -> world. */
  W3(x, y, z) { const p = this.P(x, y, z); return this.toWorld(p[0], p[1], p[2]); }
  /** Yaw facing from (x,z) toward (tx,tz). */
  face(x, z, tx, tz) { return Math.atan2(tx - x, tz - z); }
  /** Independent random stream, stable across dry/wet runs. */
  sub(key) { return rng(this.seed ^ hashString(String(key))); }
  /** Geometry-only section, skipped in dry runs. Do not place colliders/seats/lights/props inside. */
  geo(fn, key) {
    if (this.dry) return;
    const seed = this.seed + 7919 * ++this._n + (key ? hashString(key) : 0);
    if (this.later) {
      const gs = this._gs(), fr = this.fr, st = gs.map((g) => [g._m, g._ident, g._flip, g.group, g._u0, g._u1]);
      this.later.push(() => {
        this.fr = fr;
        gs.forEach((g, i) => { [g._m, g._ident, g._flip, g.group, g._u0, g._u1] = st[i]; g._stack.length = 0; });
        this.rng = rng(seed); fn(this.g, this.rng);
      });
      return;
    }
    const keep = this.rng; this.rng = rng(seed); try { fn(this.g, this.rng); } finally { this.rng = keep; }
  }
  has(tag) { return this.tags.includes(tag); }

  // ------------------------------------------------------------------ walls
  _walls() {
    const S = this.S, out = [];
    if (this.round && !S.facets) {
      const n = Math.max(8, Math.round((TAU * this.r) / 2.5));
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, nx = -Math.cos(a), nz = -Math.sin(a); out.push(this._wall(Math.cos(a) * this.r, Math.sin(a) * this.r, nx, nz, (TAU * this.r) / n, i)); }
    } else for (const e of S.edges) {
      if (e.len < 0.8) continue;
      const m = this.F.l((e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2), n = this.F.ld(e.n[0], e.n[1]);
      out.push(this._wall(m[0], m[1], n[0], n[1], e.len, out.length));
    }
    return out;
  }
  _wall(x, z, nx, nz, len, i) {
    const tx = nz, tz = -nx, R = this;
    const w = { i, x, z, nx, nz, tx, tz, len, yaw: Math.atan2(nx, nz), doors: [], windows: [], slots: [], used: [] };
    const on = (o, tol = 0.6) => { const dx = o.x - x, dz = o.z - z, u = dx * tx + dz * tz, d = dx * nx + dz * nz; return Math.abs(d) < tol && Math.abs(u) < len / 2 + o.w / 2 && o.nx * nx + o.nz * nz > 0.7 ? u : null; };
    for (const [src, dst] of [[this.doors, w.doors], [this.windows, w.windows], [this.slots, w.slots]]) for (const o of src) { const u = on(o, o.kind === 'armour' ? 1.2 : 0.6); if (u !== null) { dst.push({ o, u, u0: u - o.w / 2, u1: u + o.w / 2 }); if (!o.wall) { o.wall = w; o.u = u; } } }
    /** Point at offset u along the wall and d into the room. */
    w.pt = (u, d = 0) => [x + tx * u + nx * d, z + tz * u + nz * d];
    /** Free intervals [u0,u1] along the wall for an object of height h. */
    w.free = (o = {}) => {
      const m = o.margin ?? 0.3, h = o.h ?? 2.2, y0 = o.y0 ?? 0, cuts = [];
      for (const d of w.doors) cuts.push([d.u0 - m - 0.2, d.u1 + m + 0.2]);
      for (const q of w.windows) if (!o.underWindows ? q.o.sill < h : q.o.sill < h - 0.05) cuts.push([q.u0 - m, q.u1 + m]);
      for (const q of w.slots) if (q.o.y0 < h && q.o.y1 > y0) cuts.push([q.u0 - m * 0.7, q.u1 + m * 0.7]);
      for (const q of w.used) cuts.push([q[0] - 0.1, q[1] + 0.1]);
      cuts.sort((a, b) => a[0] - b[0]);
      const res = []; let t = -len / 2 + (o.edge ?? 0.15); const end = len / 2 - (o.edge ?? 0.15);
      for (const [a, b] of cuts) { if (a > t + 0.05) res.push([t, Math.min(a, end)]); t = Math.max(t, b); if (t >= end) break; }
      if (end > t + 0.05) res.push([t, end]);
      return res.filter(([a, b]) => b - a > 0.05);
    };
    /** Find a spot of width `wd` and depth `dep`. Returns u or null and marks it used. */
    w.spot = (wd, dep = 0.5, o = {}) => {
      const iv = w.free(o).filter(([a, b]) => b - a >= wd);
      if (!iv.length) return null;
      const cands = [];
      for (const [a, b] of iv) { const s0 = a + wd / 2, s1 = b - wd / 2, n = Math.max(1, Math.ceil((s1 - s0) / 0.5)); for (let k = 0; k <= n; k++) cands.push(s0 + ((s1 - s0) * k) / n); }
      const pref = o.near ?? (o.center ? 0 : null);
      const sc = cands.map((u) => [pref !== null ? Math.abs(u - pref) : R.rng(), u]).sort((a, b) => a[0] - b[0]);
      for (const [, u] of sc) { const p = w.pt(u, dep / 2 + 0.02); if (dep > 0.05 && !R.fits(p[0], p[1], wd, dep, w.yaw, { wall: true, ...o })) continue; if (o.mark !== false) w.used.push([u - wd / 2, u + wd / 2]); return u; }
      return null;
    };
    /** Run fn in the wall frame at u. */
    w.at = (u, fn, d = 0, y = 0) => { const p = w.pt(u, d); return R.at(p[0], y, p[1], w.yaw, fn); };
    return w;
  }
  /** Wall facing a given inward direction, e.g. wallFacing(0,1) is the wall at -z. */
  wallFacing(nx, nz) { let b = null, s = -1; for (const w of this.walls) { const k = (w.nx * nx + w.nz * nz) * 100 + w.len * 0.1; if (k > s) { s = k; b = w; } } return b; }
  /** Point on a round wall at angle a (radians, x=cos, z=sin), as a wall feature. */
  ring(a, inset = 0) { const c = Math.cos(a), s = Math.sin(a), r = this.r - inset; return { x: c * r, z: s * r, nx: -c, nz: -s, yaw: Math.atan2(-c, -s) }; }
  /** Is angle a on a round wall clear of doors/windows/stairs? half = half width in metres. */
  ringFree(a, half = 0.5, h = 2.5, o = {}) {
    const near = (q, extra = 0) => { const b = Math.atan2(q.z, q.x), d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * this.r; return d < half + (q.w || 0) / 2 + extra; };
    for (const d of this.doors) if (near(d, 0.4)) return false;
    for (const w of this.windows) if (w.sill < h && near(w, 0.25)) return false;
    for (const s of this.slots) if (s.y0 < h && s.y1 > (o.y0 || 0) && near(s, 0.15)) return false;
    for (const b of this.obstacles) if (b.r && Math.hypot(Math.cos(a) * (this.r - 0.4) - b.x, Math.sin(a) * (this.r - 0.4) - b.z) < b.r + half) return false;
    for (const k of this._ringUsed || []) { const d = Math.abs(Math.atan2(Math.sin(a - k[0]), Math.cos(a - k[0]))) * this.r; if (d < half + k[1]) return false; }
    return true;
  }
  /** Find a free angle on a round wall near `a0`. */
  ringSpot(half, a0 = this.rng() * TAU, h = 2.5, o = {}) {
    for (let k = 0; k < 80; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (0.3 / this.r); if (this.ringFree(a, half, h, o)) { if (o.mark !== false) (this._ringUsed ||= []).push([a, half + 0.1]); return a; } }
    return null;
  }

  // ------------------------------------------------------------------ occupancy (room-local)
  _box(x, z, w, d, yaw = 0) { return { x, z, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), R: Math.hypot(w, d) / 2 }; }
  _bd(b, x, z) { const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.hw, lz = Math.abs(dx * b.s + dz * b.c) - b.hd; return lx > 0 || lz > 0 ? Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) : Math.max(lx, lz); }
  _hit(a, b, m = 0) {
    if (Math.hypot(a.x - b.x, a.z - b.z) > a.R + b.R + m) return false;
    for (const q of [a, b]) for (const [ax, az] of [[q.c, -q.s], [q.s, q.c]]) {
      const ra = a.hw * Math.abs(a.c * ax - a.s * az) + a.hd * Math.abs(a.s * ax + a.c * az), rb = b.hw * Math.abs(b.c * ax - b.s * az) + b.hd * Math.abs(b.s * ax + b.c * az);
      if (Math.abs((b.x - a.x) * ax + (b.z - a.z) * az) > ra + rb + m) return false;
    }
    return true;
  }
  /** Keep a footprint free of later furniture. */
  reserve(x, z, w, d, yaw = 0) { const p = this.fr ? this.P(x, 0, z) : [x, 0, z]; this.keep.push(this._box(p[0], p[2], w, d, (this.fr?.yaw || 0) + yaw)); }
  /** Mark a footprint occupied without a collider. */
  occupy(x, z, w, d, yaw = 0) { const p = this.P(x, 0, z); this.occ.push(this._box(p[0], p[2], w, d, this.Y(yaw))); }
  /** Distance inside the room boundary (positive inside). */
  inside(x, z) { const w = this.F.w(x, z); return -this.S.dist(w[0], w[1]); }
  /** Distance to the nearest nav path. */
  pathDist(x, z) { let m = Infinity; for (const pl of this.paths) for (let i = 1; i < pl.length; i++) { const d = G.segDist(x, z, pl[i - 1], pl[i]); if (d < m) m = d; } for (const n of this.nodes) m = Math.min(m, Math.hypot(n.x - x, n.z - z)); return m; }
  /** Can a w x d footprint stand at (x,z)? o: {gap, clear, wall, ignorePaths, ignoreKeep} */
  fits(x, z, w, d, yaw = 0, o = {}) {
    const p = this.P(x, 0, z), b = this._box(p[0], p[2], w, d, this.Y(yaw));
    const edge = o.wall ? -0.08 : o.edge ?? 0.1;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) { const lx = i * b.hw, lz = j * b.hd; if (this.inside(b.x + lx * b.c + lz * b.s, b.z - lx * b.s + lz * b.c) < edge) return false; }
    const wp = this.F.w(b.x, b.z);
    for (const ob of this.cell.blocks0) if (blockDist(ob, wp[0], wp[1]) < Math.min(b.hw, b.hd) + 0.3 || (blockDist(ob, wp[0], wp[1]) < b.R && this._corners(b).some((c) => { const q = this.F.w(c[0], c[1]); return blockDist(ob, q[0], q[1]) < 0.3; }))) return false;
    if (!o.ignoreKeep) for (const k of this.keep) if (this._hit(b, k)) return false;
    for (const k of this.occ) if (this._hit(b, k, o.gap ?? 0.05)) return false;
    if (!o.ignorePaths && !(this.reroute && !o.keepPaths)) {
      const cl = o.clear ?? this.clear;
      for (const pl of this.paths) for (let i = 1; i < pl.length; i++) {
        const a = pl[i - 1], c = pl[i]; if (G.segDist(b.x, b.z, a, c) > b.R + cl) continue;
        const n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.4);
        for (let k = 0; k <= n; k++) { const t = n ? k / n : 0; if (this._bd(b, lerp(a[0], c[0], t), lerp(a[1], c[1], t)) < cl) return false; }
      }
      for (const n of this.nodes) if (this._bd(b, n.x, n.z) < cl) return false;
    }
    return true;
  }
  _corners(b) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [b.x + i * b.hw * b.c + j * b.hd * b.s, b.z - i * b.hw * b.s + j * b.hd * b.c]); }
  /** Search outward from (x,z) for a free spot. Returns [x,z] or null. */
  find(x, z, w, d, yaw = 0, o = {}) {
    if (this.fits(x, z, w, d, yaw, o)) return [x, z];
    const max = o.max ?? 6, st = o.step ?? 0.6, a0 = this.rng() * TAU;
    for (let r = st; r <= max; r += st) { const n = Math.max(8, Math.round((r * TAU) / (st * 1.3))); for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.fits(px, pz, w, d, yaw, o)) return [px, pz]; } }
    return null;
  }
  /** Random free spot anywhere in the room. */
  anywhere(w, d, yaw = 0, o = {}) {
    const ex = this.round ? this.r : this.w / 2, ez = this.round ? this.r : this.dp / 2;
    for (let k = 0; k < (o.tries || 24); k++) { const x = this.cx + (this.rng() * 2 - 1) * ex, z = this.cz + (this.rng() * 2 - 1) * ez; if (this.fits(x, z, w, d, yaw, o)) return [x, z]; }
    return null;
  }

  // ------------------------------------------------------------------ records
  /** Box collider standing on y (default floor). */
  solid(x, z, w, d, h = 1, yaw = 0, o = {}) {
    const p = this.P(x, o.y || 0, z), a = this.Y(yaw);
    const c = { t: 'b', x: p[0], y: p[1], z: p[2], w, d, h, yaw: a, walk: o.walk ?? h < 1.3, force: !!o.force };
    this.rec.cols.push(c);
    if (o.occ !== false && p[1] < 1.5) this.occ.push(this._box(p[0], p[2], w, d, a));
    if (o.shadow !== false && !this.dry && (o.y || 0) < 0.05) this.fx.shadow(x, (o.y || 0) + 0.004, z, w * 0.92, d * 0.92, o.shadow ?? 0.45, Math.min(0.35, 0.12 + Math.min(w, d) * 0.2), yaw);
    return c;
  }
  /** Cylinder collider. */
  post(x, z, r, h = 1, o = {}) {
    const p = this.P(x, o.y || 0, z);
    const c = { t: 'c', x: p[0], y: p[1], z: p[2], r, h, walk: o.walk ?? h < 1.3, force: !!o.force };
    this.rec.cols.push(c);
    if (o.occ !== false && p[1] < 1.5) this.occ.push(this._box(p[0], p[2], r * 1.8, r * 1.8, 0));
    if (o.shadow !== false && !this.dry && (o.y || 0) < 0.05) this.fx.blob(x, 0.004, z, r * 1.35 + 0.1, o.shadow ?? 0.45);
    return c;
  }
  /** Walkable raised floor (dais, gallery) with top at y. */
  floor(x0, z0, x1, z1, y, o = {}) { const p = this.P((x0 + x1) / 2, y, (z0 + z1) / 2), th = o.th ?? Math.min(y, 0.4); this.rec.floors.push({ x: p[0], y: p[1], z: p[2], w: Math.abs(x1 - x0), d: Math.abs(z1 - z0), th, yaw: this.Y(0) }); if (o.occ !== false && y < 2.2) this.occ.push(this._box(p[0], p[2], Math.abs(x1 - x0), Math.abs(z1 - z0), this.Y(0))); }
  /** Walkable ramp from a to b ([x,y,z]). */
  ramp(a, b, w) { this.rec.ramps.push({ a: this.P(...a), b: this.P(...b), w }); }
  /** Seat for NPCs. kind: bench|chair|stool|sofa|bed|floor|stand. o: {height, teacher, staff, house} */
  seat(x, z, yaw = 0, kind = 'chair', o = {}) { const p = this.P(x, o.y || 0, z); this.rec.seats.push({ x: p[0], y: p[1], z: p[2], yaw: this.Y(yaw), kind, height: o.height ?? (kind === 'bed' ? 0.55 : kind === 'floor' ? 0.15 : kind === 'stand' ? 0 : 0.45), ...(o.teacher ? { teacher: true, role: 'teacher' } : {}), ...(o.staff ? { staff: true } : {}), ...(o.house ? { house: o.house } : {}) }); }
  spawn(x, z, yaw = 0, o = {}) { const p = this.P(x, o.y || 0, z); this.rec.spawns.push({ x: p[0], y: p[1], z: p[2], yaw: this.Y(yaw), ...(o.teacher ? { teacher: true } : {}) }); }
  /**
   * Point light. o: {color, i (intensity), r (radius), flicker, mode:'room'|'fire'|'always'|'day'|'night', min, size, dir, angle}
   * Typical: candle 1.5/4, lamp 6/7, torch 14/11, chandelier 30/16, hearth 25/12.
   */
  light(x, y, z, o = {}) {
    const p = this.P(x, y, z), i = o.i ?? 12;
    let dir = null; if (o.dir) { const f = this.fr; dir = [o.dir[0] * f.c + o.dir[2] * f.s, o.dir[1], -o.dir[0] * f.s + o.dir[2] * f.c]; }
    const l = { x: p[0], y: p[1], z: p[2], c: o.color || WARM, i, r: o.r ?? clamp(4 + i * 0.45, 3, 22), fl: o.flicker ?? 0.08, mode: o.mode || 'room', min: o.min ?? 0, size: o.size ?? clamp(0.15 + i * 0.012, 0.15, 1.2), dir, angle: o.angle || 45, vol: o.vol, far: o.far, keep: o.keep, on: 1, seed: (this.rec.lights.length * 7.13 + this.seed % 100) };
    this.rec.lights.push(l); return l;
  }
  /** Animated sprite. kind: candle|torch|halo|smoke|fire|sparkle|steam|orb|wisp. w = half width, h = height. */
  sprite(kind, x, y, z, w, h = w, o = {}) {
    const p = this.P(x, y, z);
    const s = { k: SPRITE[kind] || 1, x: p[0], y: p[1], z: p[2], w, h, i: o.i ?? 1, c: o.color || [1, 1, 1], a: o.a ?? 1, min: o.always ? 1 : o.min ?? 0, seed: ((this.rec.sprites.length * 0.618034 + (this.seed % 97) * 0.13) % 1), on: 1, light: o.light || null };
    this.rec.sprites.push(s); return s;
  }
  /** Instanced prop from the kit. o: {s (scale or [x,y,z]), tint:[r,g,b], rot:[rx,ry,rz], solid:false} */
  prop(name, x, y, z, yaw = 0, o = {}) {
    const def = this.W.kit.defs.get(name);
    if (!def) { this.W.warn('unknown prop ' + name); return null; }
    const p = this.P(x, y, z), s = o.s ?? 1, sc = typeof s === 'number' ? [s, s, s] : s;
    const it = { def, x: p[0], y: p[1], z: p[2], yaw: this.Y(yaw), rot: o.rot ? [o.rot[0], this.Y(yaw) + (o.rot[1] || 0), o.rot[2] || 0] : null, s: sc, tint: o.tint || null };
    this.rec.props.push(it);
    if (def.solid && o.solid !== false) {
      const so = { y, shadow: o.shadow ?? def.shadow };
      if (def.solid.r) this.post(x, z, def.solid.r * sc[0], def.solid.h * sc[1], so);
      else { const oz = (def.solid.z || 0) * sc[2]; this.solid(x + Math.sin(yaw) * oz, z + Math.cos(yaw) * oz, def.solid.w * sc[0], def.solid.d * sc[2], def.solid.h * sc[1], yaw, so); }
    }
    if (def.seat && o.seat !== false) for (const q of [].concat(def.seat)) { const c = Math.cos(yaw), sn = Math.sin(yaw), lx = (q.x || 0) * sc[0], lz = (q.z || 0) * sc[2]; this.seat(x + lx * c + lz * sn, z - lx * sn + lz * c, yaw + (q.yaw || 0), q.kind || 'chair', { y, height: (q.h ?? 0.45) * sc[1], ...(o.seatOpts || {}) }); }
    return it;
  }
  /** Make flames interactive. flames: sprite handles. o: {light, kind:'candle'|'torch', lit} */
  flame(flames, o = {}) {
    flames = [].concat(flames).filter(Boolean); if (!flames.length) return null;
    const c = [0, 0, 0]; for (const f of flames) { c[0] += f.x / flames.length; c[1] += f.y / flames.length; c[2] += f.z / flames.length; }
    const it = { type: 'flame', kind: o.kind || 'candle', x: c[0], y: c[1], z: c[2], flames, light: o.light || null, lit: o.lit, tags: o.tags || [] };
    this.rec.items.push(it); return it;
  }
  /** Levitatable object. (x,y,z) is where its base rests. o: {kind:'book'|'prop'|'seat', s, tint, solid} */
  movable(name, x, y, z, yaw = 0, o = {}) {
    const def = this.W.kit.defs.get(name); if (!def) { this.W.warn('unknown prop ' + name); return null; }
    const p = this.P(x, y, z); const it = { type: 'move', kind: o.kind || def.kind || 'prop', def, x: p[0], y: p[1], z: p[2], yaw: this.Y(yaw), s: o.s || 1, tint: o.tint || null, upright: !!o.upright };
    this.rec.items.push(it); return it;
  }
  /** Breakable object (jar, vase, bottle). */
  breakable(name, x, y, z, yaw = 0, o = {}) {
    const def = this.W.kit.defs.get(name); if (!def) { this.W.warn('unknown prop ' + name); return null; }
    const p = this.P(x, y, z); const it = { type: 'break', kind: 'breakable', def, x: p[0], y: p[1], z: p[2], yaw: this.Y(yaw), s: o.s || 1, tint: o.tint || null, color: o.color || def.color };
    this.rec.items.push(it); return it;
  }
  /**
   * Animated rigid part. build(g) models it around its own origin; it is placed at (x,y,z,yaw).
   * anim(t, dt, m) returns {x,y,z, rx,ry,rz, s} offsets in the part's frame (or a full local matrix in m.matrix).
   * o.key shares one mesh between movers. o.use(m, ctx) makes it interactive. Returns the mover handle.
   */
  mover(x, y, z, yaw, build, anim, o = {}) {
    const p = this.P(x, y, z);
    const m = { x: p[0], y: p[1], z: p[2], yaw: this.Y(yaw), build, anim, key: o.key || null, o, state: o.state || (o.id ? this.state('m:' + o.id, {}) : {}), t0: 0, on: o.on ?? true, k: 0, shadow: !!o.shadow };
    this.rec.movers.push(m);
    if (o.use) this.rec.items.push({ type: 'use', kind: o.kind || 'switch', x: p[0], y: p[1] + (o.useY ?? 0.5), z: p[2], prompt: o.prompt, fn: (c) => o.use(m, c, this.W), r: o.r || 0.6, state: m.state, actions: o.actions, tags: o.tags });
    return m;
  }
  /** Generic interactable. fn(ctx, state, W). */
  use(x, y, z, prompt, fn, o = {}) { const p = this.P(x, y, z); const it = { type: 'use', kind: o.kind || 'switch', x: p[0], y: p[1], z: p[2], prompt, fn: (c) => fn(c, it.state, this.W), r: o.r || 0.6, state: o.state || this.state('u:' + (o.id || this.rec.items.length), {}), actions: o.actions, tags: o.tags }; this.rec.items.push(it); return it; }
  /** Play a sound / spawn particles from an interaction. */
  sound(name, x, y, z, volume = 0.6) { this.W.ctx?.events.emit('audio:play', { name, position: this.W3(x, y, z), volume }); }
  /** Per-frame callback while the room is visible. fn(dt, t, W) */
  update(fn) { this.rec.ups.push(fn); }
  /** GPU particle emitter active while visible (same options as ctx.particles.createEmitter). */
  emit(x, y, z, o) { const p = this.P(x, y, z); this.rec.emits.push({ ...o, x: p[0], y: p[1], z: p[2] }); }
  /** Suggested camera. The first one becomes viewpoint 'int_<room>'. */
  view(pos, target, fov = 68, name) { this.rec.views.push({ pos: this.P(...pos), target: this.P(...target), fov, name }); }
  /** Move the room's main nav node (reroute rooms only). */
  node(x, z, i = 0) { const n = this.nodes[i]; if (n) { const p = this.P(x, 0, z); this.rec.nodes[n.id] = [p[0], p[2]]; } }
  /** Publish a plan anchor (e.g. tags ['perch']). */
  anchor(id, x, y, z, tags = [], yaw = 0) { const p = this.P(x, y, z); this.rec.anchors.push({ id, x: p[0], y: p[1], z: p[2], tags, yaw: this.Y(yaw) }); }
  /** Persistent per-room state shared across rebuilds (for movers and switches). */
  state(key, init = {}) { const s = (this.cell.mem ||= {}); return (s[key] ||= init); }
  /** Override lighting look for this room. */
  setLook(o) { Object.assign(this.look, o); this.cell.lookDirty = true; }

  // ------------------------------------------------------------------ small conveniences
  shadow(x, z, w, d, a = 0.45, yaw = 0, y = 0) { if (!this.dry) this.fx.shadow(x, y + 0.004, z, w, d, a, 0.25, yaw); }
  /** Additive glow on a surface; follows the room light unless o.always. */
  glow(x, y, z, r, n = [0, 1, 0], color = WARM, a = 0.3, o = {}) { if (!this.dry) this.fx.glow([x, y, z], r, n, color, a, o.always ? 0 : this.cell.gid, o.min ?? this.look.min ?? 0); }
  rug(x, z, w, d, yaw = 0, tint = [1, 1, 1], y = 0) {
    if (this.dry) return; const g = this.g;
    g.in(x, y, z, yaw, () => { g.m('rug').c(tint); const hw = w / 2, hd = d / 2; g.fit([-hw, 0.018, hd], [hw, 0.018, hd], [hw, 0.018, -hd], [-hw, 0.018, -hd], [0, 1, 0]); g.m('wool_brown').c(0.6).bx(-hw, 0, -hd, hw, 0.017, hd, 'yY'); g.c(1); });
  }
}
export { frameM };
