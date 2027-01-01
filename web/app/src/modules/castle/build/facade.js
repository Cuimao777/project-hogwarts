// Facade surfaces (planar or cylindrical) parameterised by (u along, y up, d outward).
import { TAU, clamp } from '../core/geo.js';
import { spandrels } from '../kit/arch.js';

export class Facade {
  /** planar: {o:[x,z], n:[nx,nz], len} with o at u=0 (left end seen from outside). round: {c:[x,z], r, a0} */
  constructor(o) {
    Object.assign(this, o);
    this.holes = []; this.ops = []; this.used = [];
    if (this.r) { this.round = true; this.a0 ??= 0; this.len = TAU * this.r; this.closed = true; }
    else { this.t = [this.n[1], -this.n[0]]; }
    this.uoff = o.uoff || 0;
  }
  /** world position */
  P(u, y, d = 0) {
    if (this.round) { const a = this.a0 + u / this.r, R = this.r + d; return [this.c[0] + Math.sin(a) * R, y, this.c[1] + Math.cos(a) * R]; }
    return [this.o[0] + this.t[0] * u + this.n[0] * d, y, this.o[1] + this.t[1] * u + this.n[1] * d];
  }
  N(u) { if (this.round) { const a = this.a0 + u / this.r; return [Math.sin(a), Math.cos(a)]; } return this.n; }
  /** world -> [u, d] */
  locate(x, z) {
    if (this.round) { const dx = x - this.c[0], dz = z - this.c[1]; let a = Math.atan2(dx, dz) - this.a0; a = ((a % TAU) + TAU) % TAU; return [a * this.r, Math.hypot(dx, dz) - this.r]; }
    const dx = x - this.o[0], dz = z - this.o[1]; return [dx * this.t[0] + dz * this.t[1], dx * this.n[0] + dz * this.n[1]];
  }
  du(a, b) { let d = a - b; if (this.round) { d = ((d % this.len) + this.len) % this.len; if (d > this.len / 2) d -= this.len; } return d; }
  /** push a tangent frame at (u,y,d) */
  at(g, u, y, d = 0) { const p = this.P(u, y, d), n = this.N(u); return g.wall(p[0], p[1], p[2], n[0], n[1]); }
  /** signed sagitta: how far the curved wall falls behind the tangent plane at offset x */
  sag(x) { return this.round ? this.r - Math.sqrt(Math.max(0, this.r * this.r - x * x)) : 0; }

  addHole(u, y, op, data = {}) { const h = { x: u, y, op, ...data }; this.holes.push(h); return h; }
  /** mark a rectangle as taken by applied features */
  take(u0, y0, u1, y1) { this.used.push([u0, y0, u1, y1]); }
  /** is rect clear of holes and taken areas? */
  clear(u0, y0, u1, y1, pad = 0.3, ignoreUsed = false) {
    if (!this.round && (u0 < -1e-3 || u1 > this.len + 1e-3)) return false;
    const cu = (u0 + u1) / 2, hw = (u1 - u0) / 2;
    for (const h of this.holes) { const m = (h.margin ?? 0.3) + pad; if (h.y - m > y1 || h.y + h.op.h + m < y0) continue; if (Math.abs(this.du(h.x, cu)) < hw + h.op.w / 2 + m) return false; }
    if (!ignoreUsed) for (const q of this.used) { if (q[1] > y1 || q[3] < y0) continue; if (Math.abs(this.du((q[0] + q[2]) / 2, cu)) < hw + (q[2] - q[0]) / 2 + pad * 0.5) return false; }
    return true;
  }
  /** Is the wall exposed (not buried in a neighbour) at u,y? */
  ci(u) { return clamp(Math.floor((this.round ? ((u % this.len) + this.len) % this.len : u) / this.coverStep), 0, this.cover.length - 1); }
  exposed(u, y) { if (!this.cover) return true; const c = this.cover[this.ci(u)]; return !(y > c[0] && y < c[1]); }
  /** ground height just outside the wall */
  gnd(u) { return this.ground ? this.ground[this.ci(u)] : -1e9; }
  /** lowest visible y at u */
  foot(u) { const g = this.gnd(u); if (!this.cover) return g; const c = this.cover[this.ci(u)]; return c[0] <= g + 1 && c[1] > g ? c[1] : g; }
  exposedRect(u0, y0, u1, y1) { for (let i = 0; i <= 4; i++) { const u = u0 + ((u1 - u0) * i) / 4; if (!this.exposed(u, y0 + 0.2) || !this.exposed(u, y1 - 0.2) || !this.exposed(u, (y0 + y1) / 2)) return false; } return true; }

  // ---------------- meshing ----------------
  vert(g, u, y, d = 0) {
    const v = y + (this.voff || 0), uu = u + this.uoff;
    if (this.round) { const a = this.a0 + u / this.r, s = Math.sin(a), c = Math.cos(a), R = this.r + d; return g.vraw(this.c[0] + s * R, y, this.c[1] + c * R, s, 0, c, uu, v); }
    return g.vraw(this.o[0] + this.t[0] * u + this.n[0] * d, y, this.o[1] + this.t[1] * u + this.n[1] * d, this.n[0], 0, this.n[1], uu, v);
  }
  quad(g, u0, y0, u1, y1, d = 0) {
    if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return;
    const n = this.round ? Math.max(1, Math.ceil((u1 - u0) / this.segLen(g))) : 1;
    let a = this.vert(g, u0, y0, d), b = this.vert(g, u0, y1, d);
    for (let i = 1; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; const c = this.vert(g, u, y0, d), e = this.vert(g, u, y1, d); g.qi(a, c, e, b); a = c; b = e; }
  }
  segLen(g) { return (g.lod === 0 ? 1.3 : g.lod === 1 ? 2.6 : 4.5) * clamp(this.r / 8, 0.45, 1.3); }

  /** Emit wall surface over [u0,u1]x[y0,y1] minus holes. Geometry is in world space (g must be identity). */
  mesh(g, u0, y0, u1, y1, o = {}) {
    const d = o.d || 0;
    let H = [];
    for (const h of this.holes) {
      if (h.noCut || (o.filter && !o.filter(h))) continue;
      if (h.y >= y1 || h.y + h.op.h <= y0) continue;
      const xs = this.round ? [h.x, h.x - this.len, h.x + this.len] : [h.x];
      for (const x of xs) if (x + h.op.w / 2 > u0 && x - h.op.w / 2 < u1) H.push({ x, y: h.y, op: h.op, l: x - h.op.w / 2, r: x + h.op.w / 2, t: h.y + h.op.h });
    }
    // subtract covered spans too
    if (o.cutCover && this.cover) for (const c of this.coverSpans || []) if (c[3] > y0 && c[2] < y1) H.push({ l: c[0], r: c[1], y: c[2], t: c[3], x: (c[0] + c[1]) / 2, solid: true });
    if (!H.length) { this.quad(g, u0, y0, u1, y1, d); return; }
    const ys = [y0, y1]; for (const h of H) { if (h.y > y0) ys.push(h.y); if (h.t < y1) ys.push(h.t); }
    ys.sort((a, b) => a - b); H.sort((a, b) => a.l - b.l);
    let open = [];
    for (let j = 0; j < ys.length - 1; j++) {
      const a = ys[j], b = ys[j + 1]; if (b - a < 1e-4) continue;
      const mid = (a + b) / 2, next = []; let x = u0;
      const span = (l, r) => { if (r - l < 1e-4) return; for (let k = 0; k < open.length; k++) { const q = open[k]; if (q && Math.abs(q[0] - l) < 1e-4 && Math.abs(q[1] - r) < 1e-4) { q[3] = b; next.push(q); open[k] = null; return; } } next.push([l, r, a, b]); };
      for (const h of H) { if (h.y > mid || h.t < mid) continue; if (h.l > x) span(x, Math.min(h.l, u1)); if (h.r > x) x = h.r; if (x >= u1) break; }
      if (x < u1) span(x, u1);
      for (const q of open) if (q) this.quad(g, q[0], q[2], q[1], q[3], d);
      open = next;
    }
    for (const q of open) this.quad(g, q[0], q[2], q[1], q[3], d);
    const vf = (u, y) => this.vert(g, u, y, d);
    for (const h of H) {
      if (h.solid) continue;
      if (h.y >= y0 - 1e-3 && h.t <= y1 + 1e-3 && h.l >= u0 - 1e-3 && h.r <= u1 + 1e-3) spandrels(g, h.op, 0, h.x, h.y, vf);
      else if (!h.op.round && h.op.rise > 0) this.clipSpandrel(g, h, u0, y0, u1, y1, d);
    }
  }
  clipSpandrel(g, h, u0, y0, u1, y1, d) {
    // approximate with vertical strips
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = h.l + ((h.r - h.l) * i) / n, b = h.l + ((h.r - h.l) * (i + 1)) / n; if (b <= u0 || a >= u1) continue;
      const A = Math.max(a, u0), B = Math.min(b, u1), ta = Math.max(y0, h.y + h.op.topAt(A - h.x)), tb = Math.max(y0, h.y + h.op.topAt(B - h.x)), top = Math.min(y1, h.t);
      if (ta >= top && tb >= top) continue;
      const i0 = this.vert(g, A, Math.min(ta, top), d); this.vert(g, B, Math.min(tb, top), d); this.vert(g, B, top, d); this.vert(g, A, top, d); g.qi(i0, i0 + 1, i0 + 2, i0 + 3);
    }
  }

  /** Run a horizontal moulding profile along [u0,u1]. */
  mould(g, u0, u1, prof, o = {}) {
    if (u1 - u0 < 0.05) return;
    const d = o.d || 0;
    if (this.round) {
      const full = u1 - u0 >= this.len - 1e-3;
      const n = Math.max(full ? 8 : 1, Math.ceil(((u1 - u0) / this.r) * (g.lod === 0 ? 7 : g.lod === 1 ? 4 : 2.5) * clamp(this.r / 9, 0.6, 1.4)));
      const a0 = this.a0 + u0 / this.r, a1 = this.a0 + u1 / this.r;
      g.lathe(prof.map((p) => [Math.max(0.01, this.r + d + p[0]), p[1], p[2]]), { x: this.c[0], z: this.c[1], seg: n, a0, a1, uvR: this.r, onRing: prof.some((p) => p[2] !== undefined) ? ((q, i, p) => q.ao(p[2] ?? 1)) : undefined });
      g.ao(1);
      if (!full && o.caps !== false && g.lod < 2) for (const [u, s] of [[u0, -1], [u1, 1]]) { const pts = prof.map((p) => this.P(u, p[1], d + p[0])); g.poly(s > 0 ? pts.reverse() : pts); }
      return;
    }
    const A = this.P(u0, 0, d), B = this.P(u1, 0, d);
    g.run([[A[0], A[2]], [B[0], B[2]]], prof, { caps: o.caps ?? true });
  }
  /** Intervals of [u0,u1] at height band [y0,y1] not interrupted by holes or cover. */
  spans(u0, u1, y0, y1, o = {}) {
    const cuts = [];
    if (o.holes !== false) for (const h of this.holes) {
      if (o.skipHole && o.skipHole(h)) continue;
      const m = h.margin ?? 0.25; if (h.y - (o.below ?? 0.1) > y1 || h.y + h.op.h + m < y0) continue;
      for (const x of this.round ? [h.x, h.x - this.len, h.x + this.len] : [h.x]) cuts.push([x - h.op.w / 2 - m, x + h.op.w / 2 + m]);
    }
    if (o.cover !== false && this.cover) for (let i = 0; i < this.cover.length; i++) { const c = this.cover[i]; if (y0 > c[0] - 0.01 && y1 < c[1]) cuts.push([i * this.coverStep, (i + 1) * this.coverStep]); }
    if (o.cuts) cuts.push(...o.cuts);
    cuts.sort((a, b) => a[0] - b[0]);
    const out = []; let x = u0;
    for (const c of cuts) { if (c[1] <= x) continue; if (c[0] >= u1) break; if (c[0] > x + (o.min ?? 0.4)) out.push([x, c[0]]); x = Math.max(x, c[1]); }
    if (u1 > x + (o.min ?? 0.4)) out.push([x, u1]);
    return out;
  }
}

/** Facades around a rectangular footprint. Order: sides with outward normals. */
export function rectFacades(c, size, yaw, o = {}) {
  const hx = size[0] / 2, hz = size[1] / 2, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const W = (x, z) => [c[0] + x * cs + z * sn, c[1] - x * sn + z * cs], D = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
  // each: start corner (left seen from outside), normal, length
  const defs = [['s', [-hx, hz], [0, 1], size[0]], ['e', [hx, hz], [1, 0], size[1]], ['n', [hx, -hz], [0, -1], size[0]], ['w', [-hx, -hz], [-1, 0], size[1]]];
  return defs.map(([side, p, n, len], i) => new Facade({ side, i, o: W(...p), n: D(...n), len, ...o }));
}
export function polyFacades(c, r, n, phase) {
  // vertices at angle phase + k*TAU/n in (cos, sin) = (x, z) convention of the plan
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = phase + (k / n) * TAU, b = phase + ((k + 1) / n) * TAU, m = (a + b) / 2;
    const A = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], B = [c[0] + Math.cos(b) * r, c[1] + Math.sin(b) * r];
    const nx = Math.cos(m), nz = Math.sin(m), t = [nz, -nx];
    const fwd = (B[0] - A[0]) * t[0] + (B[1] - A[1]) * t[1] > 0;
    out.push(new Facade({ side: 'f' + k, i: k, o: fwd ? A : B, n: [nx, nz], len: Math.hypot(B[0] - A[0], B[1] - A[1]), poly: true }));
  }
  return out;
}
