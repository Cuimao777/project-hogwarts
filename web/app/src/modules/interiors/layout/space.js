// Space: the cleaned-up volume of one room (or a generated passage / stair core).
import * as G from './poly.js';

export const HERO = new Set(['library', 'restricted_section', 'headmaster_office', 'potions_classroom', 'dada_classroom', 'charms_classroom', 'transfiguration_classroom',
  'runes_classroom', 'divination_classroom', 'hospital_wing', 'kitchens', 'trophy_room', 'owlery', 'prefects_bathroom', 'staff_room', 'belfry', 'clock_room', 'ror_corridor', 'fat_lady_corridor']);

export class Space {
  constructor(o) {
    Object.assign(this, { kind: 'room', owner: 'core', tags: [], inset: [0, 0, 0, 0], prio: 50 }, o);
    this.F = G.makeFrame(this.cx, this.cz, this.yaw || 0);
    this.yaw = this.yaw || 0;
    this.portals = [];   // doorways on this space's boundary
    this.windows = [];
    this.holes = [];     // floor cut-outs (convex polys, world)
    this.ceilHoles = [];
    this.blocks = [];    // obstacles for routing/furniture: {poly} | {c, r}
    this.links = [];
    this.nodes = [];     // nav node ids inside
    this.paths = [];     // routed polylines inside (world 2D) [[x,z],...]
    this.parts = null;
    this.setBase();
  }
  setBase() {
    if (this.shape === 'round') {
      this.hx = this.hz = this.r;
      const n = this.facets || (this.r > 9 ? 32 : this.r > 6 ? 24 : 20);
      this.nseg = n;
      this.base = G.circlePoly(this.cx, this.cz, this.r, n, this.phase ?? (this.facets ? Math.PI / n : Math.PI / n));
      this.rect = [-this.r, -this.r, this.r, this.r];
    } else if (this.shape === 'rect') {
      const [a, b, c, d] = this.inset; // -x, -z, +x, +z
      this.rect = this.rect0 || [-this.hx + a, -this.hz + b, this.hx - c, this.hz - d];
      this.base = G.rectPoly(this.F, ...this.rect);
    }
    this.pieces = [this.base];
    this.clipped = false;
    this.refresh();
  }
  refresh() {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of this.pieces) { const q = G.bounds(p); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
    this.bb = b; this.area = G.totalArea(this.pieces);
    this._edges = null; this._inner = null;
  }
  get edges() { return (this._edges ||= G.boundary(this.pieces)); }
  get top() { return this.y + this.h; }
  get circ() { return this.kind === 'corridor' || this.kind === 'landing' || this.kind === 'passage' || this.kind === 'tower_room' || this.kind === 'stairwell'; }
  get isCore() { return this.owner === 'core'; }
  has(x, z) {
    const b = this.bb; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false;
    if (!this.clipped) {
      if (this.shape === 'round') return !this.facets ? (x - this.cx) ** 2 + (z - this.cz) ** 2 <= this.r * this.r : G.inside(this.base, x, z);
      if (this.shape === 'rect') { const l = this.F.l(x, z), r = this.rect; return l[0] >= r[0] && l[0] <= r[2] && l[1] >= r[1] && l[1] <= r[3]; }
    }
    return G.piecesInside(this.pieces, x, z, 1e-6);
  }
  /** Signed distance to the boundary (negative inside). */
  dist(x, z) {
    if (!this.clipped) {
      if (this.shape === 'round' && !this.facets) return Math.hypot(x - this.cx, z - this.cz) - this.r;
      if (this.shape === 'rect') {
        const l = this.F.l(x, z), r = this.rect, dx = Math.max(r[0] - l[0], l[0] - r[2]), dz = Math.max(r[1] - l[1], l[1] - r[3]);
        return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
      }
    }
    let m = Infinity; for (const e of this.edges) { const d = G.segDist(x, z, e.a, e.b); if (d < m) m = d; }
    return this.has(x, z) ? -m : m;
  }
  /** Nearest boundary point: {p, n (inward), e, t}. */
  nearestEdge(x, z) {
    if (!this.clipped && this.shape === 'round' && !this.facets) {
      let dx = x - this.cx, dz = z - this.cz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      return { p: [this.cx + dx * this.r, this.cz + dz * this.r], n: [-dx, -dz], e: null, t: 0, d: Math.abs(l - this.r) };
    }
    let best = null, bd = Infinity;
    for (const e of this.edges) { const c = G.closestOnSeg(x, z, e.a, e.b), d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; best = { p: [c[0], c[1]], n: e.n, e, t: c[2] * e.len, d }; } }
    return best;
  }
  /** Clamp a point inside with margin. */
  clampIn(x, z, m = 0.6) {
    if (!this.clipped && this.shape === 'rect') { const l = this.F.l(x, z), r = this.rect, mx = Math.min(m, (r[2] - r[0]) / 2), mz = Math.min(m, (r[3] - r[1]) / 2); return this.F.w(Math.max(r[0] + mx, Math.min(r[2] - mx, l[0])), Math.max(r[1] + mz, Math.min(r[3] - mz, l[1]))); }
    if (!this.clipped && this.shape === 'round') { const dx = x - this.cx, dz = z - this.cz, l = Math.hypot(dx, dz), R = Math.max(0, this.r * (this.facets ? 0.92 : 1) - m); return l <= R ? [x, z] : [this.cx + (dx / l) * R, this.cz + (dz / l) * R]; }
    if (this.dist(x, z) <= -m) return [x, z];
    const ne = this.nearestEdge(x, z);
    let p = [ne.p[0] + ne.n[0] * m, ne.p[1] + ne.n[1] * m];
    if (this.dist(p[0], p[1]) <= -m * 0.7) return p;
    // search nearby
    let best = null, bs = Infinity;
    for (const pc of this.pieces) {
      const c = G.centroid(pc);
      for (let k = 0; k <= 6; k++) { const t = k / 6, q = [p[0] + (c[0] - p[0]) * t, p[1] + (c[1] - p[1]) * t]; const d = this.dist(q[0], q[1]); if (d <= -m * 0.8) { const s = Math.hypot(q[0] - x, q[1] - z); if (s < bs) { bs = s; best = q; } break; } }
    }
    if (best) return best;
    const r = this.inner; return this.F.w((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
  }
  /** Largest inscribed local rectangle. */
  get inner() {
    if (this._inner) return this._inner;
    if (!this.clipped && this.shape === 'rect') return (this._inner = this.rect.slice());
    if (!this.clipped && this.shape === 'round') { const k = this.r * 0.7; return (this._inner = [-k, -k, k, k]); }
    const lb = this.localBounds();
    const cell = Math.max(0.4, Math.max(lb[2] - lb[0], lb[3] - lb[1]) / 80);
    return (this._inner = G.largestRect(lb[0], lb[1], lb[2], lb[3], cell, (x, z) => { const w = this.F.w(x, z); return this.has(w[0], w[1]); }));
  }
  localBounds() { let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of this.pieces) for (const q of p) { const l = this.F.l(q[0], q[1]); b[0] = Math.min(b[0], l[0]); b[1] = Math.min(b[1], l[1]); b[2] = Math.max(b[2], l[0]); b[3] = Math.max(b[3], l[1]); } return b; }
  /** Coarser outline used as a cutter. */
  cutter(gap = 0.4) {
    if (this.shape === 'round' && !this.clipped) { const n = this.facets || 16; const R = this.facets ? this.r : this.r / Math.cos(Math.PI / n); return G.circlePoly(this.cx, this.cz, R + gap / Math.cos(Math.PI / n), n, Math.PI / n); }
    return G.expand(this.base, gap);
  }
  cut(poly) {
    if (!G.overlapB(this.bb, G.bounds(poly))) return 0;
    const before = this.area, np = G.subtractAll(this.pieces, poly).filter((p) => G.area(p) > 0.02);
    const after = G.totalArea(np);
    if (before - after < 0.01) return 0;
    this.pieces = np; this.clipped = true; this.refresh();
    return before - after;
  }
  /** If a clipped rect space is well described by its inscribed rectangle, snap to it. */
  tryRectify(minKeep = 0.8) {
    if (!this.clipped || this.shape !== 'rect' || !this.pieces.length) return false;
    const r = this.inner, A = (r[2] - r[0]) * (r[3] - r[1]);
    if (A < this.area * minKeep) return false;
    // snap back to original edges when within a cell
    const o = this.rect, s = r.map((v, i) => (Math.abs(v - o[i]) < 0.05 ? o[i] : v));
    // grow each side outward while still inside
    const ok = (q) => { for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { if (i && i < 8 && j && j < 8) continue; const w = this.F.w(q[0] + 0.01 + ((q[2] - q[0] - 0.02) * i) / 8, q[1] + 0.01 + ((q[3] - q[1] - 0.02) * j) / 8); if (!G.piecesInside(this.pieces, w[0], w[1], 0.02)) return false; } return true; };
    for (let i = 0; i < 4; i++) { const dir = i < 2 ? -1 : 1; for (let st = 0.4; st > 0.04; st /= 2) for (let k = 0; k < 6; k++) { const q = s.slice(); q[i] += dir * st; if ((dir < 0 && q[i] < o[i]) || (dir > 0 && q[i] > o[i])) q[i] = o[i]; if (q[i] === s[i] || !ok(q)) break; s[i] = q[i]; } }
    this.rect = s; this.rect0 = s; this.base = G.rectPoly(this.F, ...s); this.pieces = [this.base]; this.clipped = false; this.trimmed = true; this.refresh();
    return true;
  }
  center2() { const r = this.inner; if (!this.clipped && this.shape === 'round') return [this.cx, this.cz]; return this.F.w((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); }
  w3(lx, ly, lz) { const p = this.F.w(lx, lz); return [p[0], this.y + ly, p[1]]; }
}

/** Spatial hash of spaces. */
export class SpaceIndex {
  constructor(cell = 16) { this.cell = cell; this.map = new Map(); }
  _k(i, j) { return (i + 2048) * 4096 + j + 2048; }
  add(s) { const c = this.cell, b = s.bb; s._cells = []; for (let i = Math.floor(b[0] / c); i <= Math.floor(b[2] / c); i++) for (let j = Math.floor(b[1] / c); j <= Math.floor(b[3] / c); j++) { const k = this._k(i, j); let l = this.map.get(k); if (!l) this.map.set(k, (l = [])); l.push(s); s._cells.push(k); } }
  remove(s) { for (const k of s._cells || []) { const l = this.map.get(k); const i = l.indexOf(s); if (i >= 0) l.splice(i, 1); } s._cells = []; }
  near(x, z) { return this.map.get(this._k(Math.floor(x / this.cell), Math.floor(z / this.cell))) || EMPTY; }
  at(x, y, z) { let best = null; for (const s of this.near(x, z)) if (!s.dead && y >= s.y - 0.3 && y <= s.y + s.h && s.has(x, z) && (!best || s.area < best.area)) best = s; return best; }
  query(bb, y0 = -Infinity, y1 = Infinity) {
    const c = this.cell, out = new Set();
    for (let i = Math.floor(bb[0] / c); i <= Math.floor(bb[2] / c); i++) for (let j = Math.floor(bb[1] / c); j <= Math.floor(bb[3] / c); j++) for (const s of this.map.get(this._k(i, j)) || []) if (!s.dead && s.y < y1 && s.y + s.h > y0 && G.overlapB(s.bb, bb)) out.add(s);
    return [...out];
  }
}
const EMPTY = [];
