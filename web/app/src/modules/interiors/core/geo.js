// Geometry kit for interiors. `Geo` extends the engine MeshBuilder with bevelled solids, sweeps,
// mouldings, arches, vaults and cheap stamping. All coordinates are in the current transform.
// Front faces are CCW. UVs are in metres.
import { MeshBuilder, triangulate } from '../../../engine/geometry.js';
import { m4, v3, rng, hashString, clamp, lerp, smoothstep, TAU } from '../../../engine/math.js';
import { matId, matInfo } from './matdefs.js';

export { m4, v3, rng, hashString, clamp, lerp, smoothstep, TAU, triangulate };

const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);

/** Matrix for a frame whose local +Z points along horizontal normal (nx,nz); local +X = up x n. */
export function frameM(x, y, z, nx, nz) {
  const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
  return new Float32Array([nz, 0, -nx, 0, 0, 1, 0, 0, nx, 0, nz, 0, x, y, z, 1]);
}
/** Matrix whose local +Y runs from a to b. Returns [m, len]. */
export function alongM(a, b, upHint) {
  let yx = b[0] - a[0], yy = b[1] - a[1], yz = b[2] - a[2];
  const len = Math.hypot(yx, yy, yz) || 1e-6; yx /= len; yy /= len; yz /= len;
  let h = upHint || (Math.abs(yy) > 0.98 ? [0, 0, 1] : [0, 1, 0]);
  let x = v3.cross([yx, yy, yz], h); if (v3.len(x) < 1e-5) x = v3.cross([yx, yy, yz], [1, 0, 0]);
  x = v3.norm(x); const z = v3.cross(x, [yx, yy, yz]);
  return [new Float32Array([x[0], x[1], x[2], 0, yx, yy, yz, 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]), len];
}

// ------------------------------------------------------------------ 2D arch profiles
/**
 * Outline of an opening from bottom-left, over the top, to bottom-right. x in [-w/2,w/2], y in [0,h].
 * shape: round | gothic | lancet | tudor | segmental | flat | mullion | ogee | oculus | rose | shouldered
 */
export function archPts(shape, w, h, seg = 8, o = {}) {
  const hw = w / 2;
  if (shape === 'flat' || shape === 'mullion' || shape === 'rect') return [[-hw, 0], [-hw, h], [hw, h], [hw, 0]];
  if (shape === 'oculus' || shape === 'rose' || shape === 'circle') {
    const n = Math.max(12, seg * 3), out = [];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 - (i / n) * TAU; out.push([Math.cos(a) * hw, h / 2 + Math.sin(a) * (h / 2)]); }
    return out;
  }
  if (shape === 'shouldered') { const c = Math.min(w * 0.18, 0.3); return [[-hw, 0], [-hw, h - c], [-hw + c * 0.5, h - c * 0.8], [-hw + c * 0.8, h - c * 0.5], [-hw + c, h], [hw - c, h], [hw - c * 0.8, h - c * 0.5], [hw - c * 0.5, h - c * 0.8], [hw, h - c], [hw, 0]]; }
  const left = archHalf(shape, w, o.rise ?? null, seg, h);
  const rise = left[left.length - 1][1], spring = Math.max(0, h - rise);
  const pts = [];
  if (o.sill !== false && spring > 1e-4) pts.push([-hw, 0]);
  for (const p of left) pts.push([p[0], spring + p[1]]);
  for (let i = left.length - 2; i >= 0; i--) pts.push([-left[i][0], spring + left[i][1]]);
  if (o.sill !== false && spring > 1e-4) pts.push([hw, 0]);
  return pts;
}
/** Left half of an arch head from (-w/2, 0) to (0, rise). */
export function archHalf(shape, w, rise = null, seg = 8, maxH = Infinity) {
  const hw = w / 2, out = [];
  if (shape === 'segmental' || shape === 'ellipse') {
    const r = Math.min(rise ?? hw * 0.45, maxH);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI / 2; out.push([-hw * Math.cos(a), r * Math.sin(a)]); }
    return out;
  }
  if (shape === 'tudor') {
    const r = Math.min(rise ?? hw * 0.62, maxH);
    // four-centred approximation: tight haunch then shallow run to the apex
    const hr = Math.min(hw * 0.4, r * 0.8), n1 = Math.max(2, seg >> 1), a1 = 1.15;
    for (let i = 0; i <= n1; i++) { const a = (i / n1) * a1; out.push([-hw + hr - Math.cos(a) * hr, Math.sin(a) * hr]); }
    const [sx, sy] = out[out.length - 1];
    for (let i = 1; i <= seg - n1 + 1; i++) { const t = i / (seg - n1 + 1); out.push([sx * (1 - t), sy + (r - sy) * (t + 0.25 * t * (1 - t))]); }
    return out;
  }
  if (shape === 'ogee') {
    const r = Math.min(rise ?? hw * 1.5, maxH);
    for (let i = 0; i <= seg; i++) { const t = i / seg, s = 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(t, 0.8)); out.push([-hw * (1 - s), r * t]); }
    return out;
  }
  const pointed = { round: 0, gothic: 1, lancet: 1.7, pointed: 0.6, drop: 0.35 }[shape] ?? (typeof shape === 'number' ? shape : 1);
  let R = hw * (1 + pointed);
  let r0 = Math.sqrt(R * R - (R - hw) ** 2);
  const target = Math.min(rise ?? r0, maxH);
  if (rise != null && target > hw) { R = (hw * hw + target * target) / (2 * hw); r0 = target; }
  const cx = -hw + R, apex = Math.acos(clamp(-cx / R, -1, 1)), sy = target / r0;
  for (let i = 0; i <= seg; i++) { const a = Math.PI + (apex - Math.PI) * (i / seg); out.push([i === seg ? 0 : cx + Math.cos(a) * R, i === seg ? target : Math.sin(a) * R * sy]); }
  return out;
}
/** Height of an arch profile (0..1) at |t| in 0..1 where t=0 centre, t=1 springing. */
export function archFn(pointed = 1) {
  // returns f(t) with t in -1..1 -> 0..1
  const R = 1 + pointed, cx = R - 1, top = Math.sqrt(R * R - cx * cx);
  return (t) => { const x = Math.abs(t) + cx; return Math.sqrt(Math.max(0, R * R - x * x)) / top; };
}
/** Offset a 2D polyline (clockwise-ish arch order) outward by d. */
export function offset2(pts, d, closed = false) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    let a = pts[i > 0 ? i - 1 : closed ? n - 1 : 0], c = pts[i < n - 1 ? i + 1 : closed ? 0 : n - 1];
    let t0x = p[0] - a[0], t0y = p[1] - a[1], t1x = c[0] - p[0], t1y = c[1] - p[1];
    let l0 = Math.hypot(t0x, t0y), l1 = Math.hypot(t1x, t1y);
    if (l0 < 1e-9) { t0x = t1x; t0y = t1y; l0 = l1; } if (l1 < 1e-9) { t1x = t0x; t1y = t0y; l1 = l0; }
    l0 ||= 1; l1 ||= 1; t0x /= l0; t0y /= l0; t1x /= l1; t1y /= l1;
    let nx = -(t0y + t1y), ny = t0x + t1x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const k = 1 / Math.max(0.5, nx * -t0y + ny * t0x);
    out.push([p[0] + nx * d * k, p[1] + ny * d * k]);
  }
  return out;
}

// Moulding profiles: [out, up] in unit-ish metres, ordered so that travelling along +X with +Z out gives outward faces
// when listed bottom -> top.
export const PROFILES = {
  // skirting / plinth (height 1, depth 1 normalised) — scale when using
  plinth: [[1, 0], [1, 0.7], [0.8, 0.85], [0.4, 0.9], [0, 1]],
  cornice: [[0, 0], [0.25, 0.05], [0.3, 0.2], [0.45, 0.3], [0.7, 0.55], [0.95, 0.65], [1, 0.7], [1, 0.95], [0.95, 1], [0, 1]],
  string: [[0, 0], [0.6, 0.15], [1, 0.4], [1, 0.6], [0.7, 0.8], [0, 1]],
  torus: [[0, 0], [0.5, 0.07], [0.87, 0.25], [1, 0.5], [0.87, 0.75], [0.5, 0.93], [0, 1]],
  ovolo: [[0, 0], [0.3, 0.1], [0.7, 0.35], [0.95, 0.7], [1, 1], [0, 1]],
  cavetto: [[0, 0], [0.15, 0.05], [0.25, 0.35], [0.45, 0.62], [0.75, 0.8], [1, 0.85], [1, 1], [0, 1]],
  dado: [[0, 0], [0.5, 0.1], [0.6, 0.3], [1, 0.45], [1, 0.7], [0.8, 0.9], [0, 1]],
  chamfer: [[0, 0], [1, 0.3], [1, 0.7], [0, 1]],
  slab: [[0, 0], [0.9, 0], [1, 0.1], [1, 0.9], [0.9, 1], [0, 1]],
  // arch moulding: [outward from opening, depth out of wall]
  archivolt: [[0, -0.6], [0, 0.2], [0.08, 0.6], [0.2, 0.8], [0.32, 0.6], [0.38, 0.3], [0.5, 0.35], [0.62, 0.9], [0.75, 1], [0.88, 0.8], [1, 0.3], [1, 0]],
  archivoltS: [[0, -0.5], [0, 0.3], [0.2, 0.9], [0.45, 1], [0.7, 0.6], [1, 0.4], [1, 0]],
  // rib cross-section: [across -0.5..0.5, down 0..1]
  rib: [[-0.5, 0], [-0.5, 0.35], [-0.3, 0.5], [-0.28, 0.75], [-0.12, 1], [0.12, 1], [0.28, 0.75], [0.3, 0.5], [0.5, 0.35], [0.5, 0]],
  ribS: [[-0.5, 0], [-0.42, 0.6], [-0.18, 1], [0.18, 1], [0.42, 0.6], [0.5, 0]],
  beam: [[-0.5, 0], [-0.5, 0.85], [-0.38, 1], [0.38, 1], [0.5, 0.85], [0.5, 0]],
  rail: [[-0.3, 0], [-0.5, 0.3], [-0.5, 0.7], [-0.3, 1], [0.3, 1], [0.5, 0.7], [0.5, 0.3], [0.3, 0]],
};
export const scaleProf = (p, sx, sy, ox = 0, oy = 0) => (typeof p === 'string' ? PROFILES[p] : p).map(([a, b]) => [a * sx + ox, b * sy + oy]);

// ------------------------------------------------------------------ Geo
export class Geo extends MeshBuilder {
  constructor(cap = 4096, o = {}) {
    super(cap);
    this.lod = o.lod ?? 0;          // 0 full detail, 1 reduced, 2 minimal
    this.dry = !!o.dry;             // dry run: geometry calls are no-ops
    this.room = 0;
    this.grain = 'auto';            // wood grain direction for boxes
    this.uvOff = [0, 0];
    this.tint = [1, 1, 1];
    this.fx = o.fx || null;         // optional sibling builder for translucent fx
    this.R = o.rng || rng(7);
    this._isWood = false;
  }
  /** Select material by short name ('oak') or full name. */
  m(name) { const i = matInfo(name); this.mat = matId(name); this._isWood = !!i?.wood; this.matName = name; return this; }
  material(name) { return typeof name === 'number' ? ((this.mat = name), this) : this.m(name); }
  /** Vertex tint (multiplier 0..1). */
  c(r = 1, g = r, b = r, a = 1) { if (Array.isArray(r)) { a = g === r ? (r[3] ?? 1) : a; [r, g, b] = r; } this.tint = [r, g, b]; return this.color(r, g, b, a); }
  /** Random brightness jitter around the current or given tint. */
  jit(amt = 0.1, base = 1) { const k = (Array.isArray(base) ? 1 : base) * (1 - this.R() * amt); return Array.isArray(base) ? this.c(base[0] * k, base[1] * k, base[2] * k) : this.c(k); }
  /** Reset pen. */
  reset() { this.c(1); this.extra(1, 0, 0, 0); this.grain = 'auto'; this.uvOff = [0, 0]; return this; }
  setRoom(i, k = 0) { this.room = i; this._u0 = i; this._u1 = k; return this; }
  ao(v) { this._ao = v; this._extra = ((this._extra & 0xffffff00) | u8(v)) >>> 0; return this; }
  wind(v) { this._wind = v; return this._packExtra(); }
  wear(v) { this._wear = v; this._extra = ((this._extra & 0xff00ffff) | (u8(v) << 16)) >>> 0; return this; }
  moss(v) { this._moss = v; return this._packExtra(); }
  grime(v) { return this.moss(v); }
  /** Mark following vertices as receiving the per-instance tint (instanced props). */
  tintable(on = true) { this._u1 = on ? 1 : 0; return this; }
  /** Quad with 0..1 UVs for fitted textures (rug, tapestry, board, chart). Points: bottom-left, bottom-right, top-right, top-left. */
  fit(p0, p1, p2, p3, n, s = 1) { return this.face(p0, p1, p2, p3, n, [[0, 0], [s, 0], [s, s], [0, s]]); }
  /** Fitted rectangle in local XY. */
  fitV(x0, y0, x1, y1, z = 0, s = 1) { return this.fit([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], s); }
  /** One shelf row of the 'books' or 'jars' texture in local XY. */
  shelfRow(x0, x1, y0, h = 0.4, z = 0, row = 0, off = 0) { const v0 = (row & 3) * 0.4; return this.face([x0, y0, z], [x1, y0, z], [x1, y0 + h, z], [x0, y0 + h, z], [0, 0, 1], [[off, v0], [off + x1 - x0, v0], [off + x1 - x0, v0 + 0.4], [off, v0 + 0.4]]); }
  /** Rotate about local X / Z inside a scope. */
  rx(a, fn) { this.push(m4.compose([0, 0, 0], [a, 0, 0])); fn(this); return this.pop(); }
  rz(a, fn) { this.push(m4.compose([0, 0, 0], [0, 0, a])); fn(this); return this.pop(); }
  /** Full transform scope. */
  tf(pos, rot, fn, s = 1) { this.push(m4.compose(pos, rot, s)); fn(this); return this.pop(); }
  seg(n, min = 3) { return this.lod === 0 ? n : Math.max(min, Math.round(n * (this.lod === 1 ? 0.6 : 0.4))); }

  // ---- transforms
  xf(x, y, z) { const m = this._m; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
  xfDir(x, y, z) { const m = this._m; return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; }
  get yawNow() { return Math.atan2(this._m[8], this._m[10]); }
  /** in(x,y,z,yaw,fn,[scale]) */
  in(x, y, z, yaw, fn, s = 1) { if (typeof yaw === 'function') { fn = yaw; yaw = 0; } this.push(m4.compose([x, y, z], yaw, s)); fn(this); return this.pop(); }
  /** Frame on a wall: origin at (x,y,z), +Z along (nx,nz), +X to the right when facing the wall. */
  onWall(x, y, z, nx, nz, fn) { this.push(frameM(x, y, z, nx, nz)); fn(this); return this.pop(); }
  along(a, b, fn, up) { const [m, len] = alongM(a, b, up); this.push(m); fn(len, this); return this.pop(); }

  // ---- fast vertex
  vertex(x, y, z, nx, ny, nz, u = 0, v = 0) {
    if (this.vcount >= this.cap) this._allocV(this.cap * 2);
    const i = this.vcount++, o = i << 4, f = this.f32, w = this.u32;
    if (!this._ident) {
      const m = this._m;
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = X; y = Y; z = Z;
      const a = 1 / (m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1), b = 1 / (m[4] * m[4] + m[5] * m[5] + m[6] * m[6] || 1), c = 1 / (m[8] * m[8] + m[9] * m[9] + m[10] * m[10] || 1);
      const px = nx * a, py = ny * b, pz = nz * c;
      nx = m[0] * px + m[4] * py + m[8] * pz; ny = m[1] * px + m[5] * py + m[9] * pz; nz = m[2] * px + m[6] * py + m[10] * pz;
      const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l;
    }
    f[o] = x; f[o + 1] = y; f[o + 2] = z;
    w[o + 3] = ((this.mat & 0xffff) | ((this.group & 0xffff) << 16)) >>> 0;
    f[o + 4] = nx; f[o + 5] = ny; f[o + 6] = nz;
    w[o + 7] = this._extra;
    f[o + 8] = u + this.uvOff[0]; f[o + 9] = v + this.uvOff[1];
    w[o + 10] = this._color; w[o + 11] = 0; w[o + 12] = this._bones; w[o + 13] = this._weights;
    f[o + 14] = this._u0; f[o + 15] = this._u1;
    this.vmat[i] = this.mat;
    return i;
  }
  tri(a, b, c) {
    if (this.icount + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    const I = this.idx; let k = this.icount;
    I[k++] = a; if (this._flip) { I[k++] = c; I[k++] = b; } else { I[k++] = b; I[k++] = c; }
    this.icount = k; return this;
  }
  /** Set AO of an already emitted vertex. */
  vao(i, ao) { const o = (i << 4) + 7; this.u32[o] = ((this.u32[o] & 0xffffff00) | u8(ao)) >>> 0; }

  /** Quad with explicit normal; winding fixed automatically. */
  face(p0, p1, p2, p3, n, uv) {
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2], e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    let cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
    if (!n) { const l = Math.hypot(cx, cy, cz) || 1; n = [cx / l, cy / l, cz / l]; }
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    const P = p3 ? [p0, p1, p2, p3] : [p0, p1, p2];
    const base = this.vcount;
    for (let i = 0; i < P.length; i++) { const p = P[i], t = uv ? uv[i] : autoUV(p, n); this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1]); }
    if (flip) { this.tri(base, base + 2, base + 1); if (p3) this.tri(base, base + 3, base + 2); }
    else { this.tri(base, base + 1, base + 2); if (p3) this.tri(base, base + 2, base + 3); }
    return this;
  }
  /** Double-sided quad. */
  card(p0, p1, p2, p3, uv) {
    const n = v3.norm(v3.cross(v3.sub(p1, p0), v3.sub(p2, p0)));
    uv ||= [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.face(p0, p1, p2, p3, n, uv); return this.face(p0, p1, p2, p3, [-n[0], -n[1], -n[2]], uv);
  }
  /** Horizontal rectangle. up=true faces +Y. */
  hrect(x0, z0, x1, z1, y, up = true) { return this.face([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, up ? 1 : -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); }
  /** Vertical rectangle in local XY at z, facing +Z (dir=1) or -Z. */
  vrect(x0, y0, x1, y1, z = 0, dir = 1) { return this.face([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, dir], [[x0 * dir, y0], [x1 * dir, y0], [x1 * dir, y1], [x0 * dir, y1]]); }
  /** Subdivided vertical rect with per-vertex AO fn(x,y)->ao. */
  vgrid(x0, y0, x1, y1, z, nu, nv, aoFn, dir = 1) {
    const base = this.vcount, keep = this._ao;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const x = lerp(x0, x1, i / nu), y = lerp(y0, y1, j / nv);
      if (aoFn) this.ao(aoFn(x, y));
      this.vertex(x, y, z, 0, 0, dir, x * dir, y);
    }
    if (aoFn) this.ao(keep);
    const W = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * W + i; if (dir > 0) this.quadIdx(a, a + 1, a + W + 1, a + W); else this.quadIdx(a, a + W, a + W + 1, a + 1); }
    return this;
  }

  // ---- boxes
  _buv(axis, a, b, la, lb) { // returns swapped?
    if (!this._isWood) return false;
    const g = this.grain;
    if (g === 'auto') return la > lb; // want grain (v) along the longer side
    return g === axis[0];
  }
  /** Plain box from min/max with grain-aware UVs. skip: faces 'xXyYzZ'. */
  bx(x0, y0, z0, x1, y1, z1, skip = '') {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    const q = (k, ax, A, B, C, D, n, la, lb) => {
      if (skip && skip.includes(k)) return;
      const sw = this._buv(ax, 0, 0, la, lb);
      const ia = ax[0] === 'x' ? 0 : ax[0] === 'y' ? 1 : 2, ib = ax[1] === 'x' ? 0 : ax[1] === 'y' ? 1 : 2;
      const base = this.vcount;
      for (const p of [A, B, C, D]) { const u = p[ia], v = p[ib]; this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], sw ? v : u, sw ? u : v); }
      this.quadIdx(base, base + 1, base + 2, base + 3);
    };
    q('Z', 'xy', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], sx, sy);
    q('z', 'xy', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], sx, sy);
    q('X', 'zy', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], sz, sy);
    q('x', 'zy', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], sz, sy);
    q('Y', 'xz', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], sx, sz);
    q('y', 'xz', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], sx, sz);
    return this;
  }
  boxMinMax(x0, y0, z0, x1, y1, z1, skip = '') { return this.bx(x0, y0, z0, x1, y1, z1, skip); }
  /**
   * Bevelled box centred at (cx,cy,cz), size (sx,sy,sz), bevel r. 44 tris (or 12 at lod>0 for small parts).
   * o.soft: smooth the bevel normals (rounded look). o.skip: 'y' drops the bottom face.
   */
  bb(cx, cy, cz, sx, sy, sz, r = 0.01, o) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    r = Math.min(r, hx * 0.9, hy * 0.9, hz * 0.9);
    if (r <= 0 || (this.lod > 0 && (this.lod > 1 || Math.max(sx, sy, sz) < 0.6 || r < 0.012))) return this.bx(cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz, o?.skip || '');
    const H = [hx, hy, hz], C = [cx, cy, cz];
    const soft = o?.soft ?? 0.35, wear0 = this._wear, wear1 = Math.min(1, wear0 + (o?.wear ?? 0.35));
    const skipB = o?.skip?.includes('y');
    // grain axis
    let ga = this.grain === 'x' ? 0 : this.grain === 'y' ? 1 : this.grain === 'z' ? 2 : (sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2);
    const P = [0, 0, 0], N = [0, 0, 0];
    const emit = (fa, s, k) => { // vertex on face axis fa, signs s[3], k = blend toward diagonal
      for (let i = 0; i < 3; i++) { P[i] = C[i] + s[i] * (i === fa ? H[i] : H[i] - r); N[i] = i === fa ? s[i] : s[i] * k; }
      let ua, va;
      if (this._isWood) { va = ga !== fa ? ga : (fa + 1) % 3; ua = 3 - fa - va; }
      else if (fa === 1) { ua = 0; va = 2; } else { ua = fa === 0 ? 2 : 0; va = 1; }
      return this.vertex(P[0], P[1], P[2], N[0], N[1], N[2], P[ua], P[va]);
    };
    const S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const sg = [0, 0, 0];
    const quadO = (a, b, c, d, flip) => (flip ? this.quadIdx(a, d, c, b) : this.quadIdx(a, b, c, d));
    for (let fa = 0; fa < 3; fa++) for (const d of [-1, 1]) {
      if (skipB && fa === 1 && d < 0) continue;
      const a1 = (fa + 1) % 3, a2 = (fa + 2) % 3, base = this.vcount;
      for (const [i, j] of S) { sg[fa] = d; sg[a1] = i; sg[a2] = j; emit(fa, sg, 0); }
      quadO(base, base + 1, base + 2, base + 3, d < 0);
    }
    this.wear(wear1);
    for (let ea = 0; ea < 3; ea++) { // edge runs along ea
      const a1 = (ea + 1) % 3, a2 = (ea + 2) % 3;
      for (const [i, j] of S) {
        const base = this.vcount;
        sg[a1] = i; sg[a2] = j;
        sg[ea] = -1; emit(a1, sg, soft); emit(a2, sg, soft);
        sg[ea] = 1; emit(a2, sg, soft); emit(a1, sg, soft);
        quadO(base, base + 1, base + 2, base + 3, i * j < 0);
      }
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      sg[0] = i; sg[1] = j; sg[2] = k;
      const a = emit(0, sg, soft), b = emit(1, sg, soft), c = emit(2, sg, soft);
      if (i * j * k > 0) this.tri(a, b, c); else this.tri(a, c, b);
    }
    this.wear(wear0);
    return this;
  }
  /** Bevelled block with base at y. */
  blk(cx, y, cz, sx, sy, sz, r = 0.01, o) { return this.bb(cx, y + sy / 2, cz, sx, sy, sz, r, o); }
  /** Bevelled box from min/max. */
  bmm(x0, y0, z0, x1, y1, z1, r = 0.01, o) { return this.bb((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), r, o); }
  /** Soft rounded box (cushions, mattresses, upholstery). puff bulges faces. */
  soft(cx, cy, cz, sx, sy, sz, r = 0.05, puff = 0, n = 2) {
    if (this.lod > 1) return this.bx(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2);
    const H = [sx / 2, sy / 2, sz / 2], C = [cx, cy, cz];
    r = Math.min(r, H[0], H[1], H[2]);
    if (this.lod === 1) n = 1;
    const coords = (h) => { const a = []; for (let i = 0; i <= n; i++) a.push(-h + r * (1 - Math.cos((i / n) * Math.PI / 2)) ); if (puff && h - r > 0.05) a.push(0); for (let i = n; i >= 0; i--) a.push(h - r * (1 - Math.cos((i / n) * Math.PI / 2))); return a; };
    const cs = H.map(coords);
    for (let fa = 0; fa < 3; fa++) for (const d of [-1, 1]) {
      const a1 = (fa + 1) % 3, a2 = (fa + 2) % 3, A = cs[a1], B = cs[a2], base = this.vcount;
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const p = [0, 0, 0]; p[fa] = d * H[fa]; p[a1] = A[i]; p[a2] = B[j];
        const q = p.map((v, k) => clamp(v, -H[k] + r, H[k] - r));
        let nn = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; const l = Math.hypot(...nn) || 1; nn = nn.map((v) => v / l);
        let bulge = 0;
        if (puff) { const u = p[a1] / H[a1], v = p[a2] / H[a2]; bulge = puff * Math.max(0, (1 - u * u) * (1 - v * v)); }
        this.vertex(C[0] + q[0] + nn[0] * r + (fa === 0 ? d * bulge : 0), C[1] + q[1] + nn[1] * r + (fa === 1 ? d * bulge : 0), C[2] + q[2] + nn[2] * r + (fa === 2 ? d * bulge : 0), nn[0], nn[1], nn[2], p[a1], p[a2]);
      }
      const W = A.length;
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = base + j * W + i; if (d > 0) this.quadIdx(a, a + 1, a + W + 1, a + W); else this.quadIdx(a, a + W, a + W + 1, a + 1); }
    }
    return this;
  }
  /** Bevelled beam between two points. */
  bar(a, b, w, h = w, r = 0.008, up) { return this.along(a, b, (len) => { const g = this.grain; this.grain = 'y'; this.bb(0, len / 2, 0, w, len, h, r); this.grain = g; }, up); }
  /** Cylinder between two points. */
  rod(a, b, r0, r1 = r0, seg = 8, caps = true) { return this.along(a, b, (len) => this.cyl(0, 0, 0, r0, r1, len, seg, caps ? 3 : 0)); }

  // ---- round things
  /** Lathe with shared vertices. prof=[[r,y],...] bottom->top. o: {seg, x,y,z, crease, arc, phase, inward, ao:[..]|fn} */
  lathe(prof, o = {}) {
    const seg = this.seg(o.seg || 16, o.minSeg || 4), arc = o.arc ?? TAU, ph = o.phase || 0;
    const cx = o.x || 0, cy = o.y || 0, cz = o.z || 0, sgn = o.inward ? -1 : 1, n = prof.length;
    let maxR = 0.01; for (const p of prof) if (p[0] > maxR) maxR = p[0];
    const circ = maxR * arc;
    const sn = [], acc = [0];
    for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1e-6; sn.push([dy / l, -dr / l]); acc.push(acc[i] + l); }
    const crease = Math.cos(((o.crease ?? (o.flat ? 0 : o.smooth ? 85 : 40)) * Math.PI) / 180);
    const cs = [], ss = [];
    for (let s = 0; s <= seg; s++) { const a = ph + (arc * s) / seg; cs.push(Math.cos(a)); ss.push(-Math.sin(a)); }
    const ao0 = this._ao, rmod = o.rmod;
    const ring = (i, nr, ns) => {
      const base = this.vcount, [r, y] = prof[i];
      if (o.ao) this.ao(ao0 * (typeof o.ao === 'function' ? o.ao(i / (n - 1), r, y) : o.ao[i] ?? 1));
      for (let s = 0; s <= seg; s++) {
        const rr = rmod ? r * rmod(s / seg, i / (n - 1), y) : r;
        this.vertex(cx + cs[s] * rr, cy + y, cz + ss[s] * rr, cs[s] * nr * sgn, ns * sgn, ss[s] * nr * sgn, (circ * s) / seg, acc[i]);
      }
      return base;
    };
    const avg = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    let prev = -1;
    for (let i = 0; i < n - 1; i++) {
      const s = sn[i];
      let r0 = prev;
      if (r0 < 0) { const sm = i > 0 && sn[i - 1][0] * s[0] + sn[i - 1][1] * s[1] > crease; const nn = sm ? avg(sn[i - 1], s) : s; r0 = ring(i, nn[0], nn[1]); }
      const nx = sn[i + 1], sm1 = nx && nx[0] * s[0] + nx[1] * s[1] > crease;
      const n1 = sm1 ? avg(s, nx) : s, r1 = ring(i + 1, n1[0], n1[1]);
      prev = sm1 ? r1 : -1;
      const z0 = prof[i][0] < 1e-6, z1 = prof[i + 1][0] < 1e-6;
      for (let k = 0; k < seg; k++) {
        const a = r0 + k, b = a + 1, c = r1 + k + 1, d = r1 + k;
        if (sgn > 0) { if (!z0) this.tri(a, b, c); if (!z1) this.tri(a, c, d); } else { if (!z0) this.tri(a, c, b); if (!z1) this.tri(a, d, c); }
      }
    }
    if (o.ao) this.ao(ao0);
    return this;
  }
  /** Cylinder. caps bitmask 1=top 2=bottom. */
  cyl(x, y, z, r0, r1, h, seg = 12, caps = 1) {
    const p = []; if (caps & 2) p.push([0, 0]); p.push([r0, 0], [r1, h]); if ((caps & 1) && r1 > 1e-5) p.push([0, h]);
    return this.lathe(p, { seg, x, y, z, crease: 20 });
  }
  cylinder(x, y, z, r0, r1, h, seg = 16, o = {}) { return this.cyl(x, y, z, r0, r1, h, seg, (o.caps === false ? 0 : 1) | (o.capBottom ? 2 : 0)); }
  /** Bevelled cylinder. */
  bcyl(x, y, z, r, h, b = 0.01, seg = 16, bottom = false) { return this.lathe([...(bottom ? [[0, 0], [r - b, 0], [r, b]] : [[r, 0]]), [r, h - b], [r - b, h], [0, h]], { seg, x, y, z }); }
  ball(x, y, z, r, seg = 12, sy = 1, sx = 1, sz = 1) {
    const rings = Math.max(3, Math.round(this.seg(seg) / 2)), p = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (Math.PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * r * sy]); }
    if (sx !== 1 || sz !== 1) return this.in(x, y, z, 0, () => this.lathe(p, { seg, smooth: true }), [sx, 1, sz]);
    return this.lathe(p, { seg, x, y, z, smooth: true });
  }
  sphere(x, y, z, r, seg = 16, rings, sy = 1) { return this.ball(x, y, z, r, seg, sy); }
  /** Torus in the XZ plane. */
  torus(x, y, z, R, r, seg = 20, tseg = 6, arc = TAU, phase = 0) {
    const p = []; const ts = this.seg(tseg, 3);
    for (let i = 0; i <= ts; i++) { const a = -Math.PI / 2 + (i / ts) * TAU; p.push([R + Math.cos(a) * r, Math.sin(a) * r]); }
    return this.lathe(p, { seg, x, y, z, smooth: true, arc, phase });
  }
  /** Flat disc facing +Y (dir=1) or -Y. */
  disc(x, y, z, r, seg = 16, dir = 1) {
    seg = this.seg(seg, 6); const c = this.vertex(x, y, z, 0, dir, 0, 0, 0);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, px = Math.cos(a) * r, pz = -Math.sin(a) * r; this.vertex(x + px, y, z + pz, 0, dir, 0, px, pz); }
    for (let i = 0; i < seg; i++) dir > 0 ? this.tri(c, c + 1 + i, c + 2 + i) : this.tri(c, c + 2 + i, c + 1 + i);
    return this;
  }
  tube(path, radius, o = {}) { return super.tube(path, radius, { ...o, seg: this.seg(o.seg || 8, 3) }); }
  /** Catenary-ish hanging curve between a and b. */
  sag(a, b, drop, r, n = 10, seg = 5) { const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)]); } return this.tube(p, r, { seg }); }
  /** Chain of links between a and b. */
  chain(a, b, link = 0.08, drop = 0) {
    const L = v3.dist(a, b) + drop, n = Math.max(2, Math.round(L / (link * 0.8)));
    if (this.lod > 0 || n > 80) return drop ? this.sag(a, b, drop, link * 0.18, 8, 4) : this.rod(a, b, link * 0.16, link * 0.16, 4, false);
    const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
    for (let i = 0; i < n; i++) this.along(at(i / n), at((i + 1) / n), (len) => this.in(0, len / 2, 0, [Math.PI / 2, (i % 2) * Math.PI / 2, 0], () => this.torus(0, 0, 0, link * 0.3, link * 0.09, 6, 3), [1, 1, 1.6]));
    return this;
  }

  // ---- sweeps & extrusions
  /**
   * Sweep a 2D profile along a 3D path.
   * prof: [[s, t], ...]. s runs along `side`, t along `up`.
   * o.up: fixed up vector or array per point. o.side: fixed side vector (overrides up).
   * Faces point to the right of the profile direction when looking along the path? Use o.flip to invert; by default
   * normals face away from the profile centroid unless o.outward === false (then left-of-travel rule).
   * o.closed (profile closed), o.caps, o.crease (deg), o.scale fn(t)->k
   */
  sweep(path, prof, o = {}) {
    const n = path.length; if (n < 2) return this;
    let P = prof; if (o.closed) P = [...prof, prof[0]];
    const m = P.length;
    // orientation of profile
    let area = 0; for (let i = 0; i < m - 1; i++) area += P[i][0] * P[i + 1][1] - P[i + 1][0] * P[i][1];
    if (!o.closed) { let cx = 0, cy = 0; for (const p of P) { cx += p[0]; cy += p[1]; } cx /= m; cy /= m; if (o.center) [cx, cy] = o.center; area = 0; for (let i = 0; i < m - 1; i++) area += (P[i][0] - cx) * (P[i + 1][1] - cy) - (P[i + 1][0] - cx) * (P[i][1] - cy); }
    let sg = area >= 0 ? 1 : -1; if (o.flip) sg = -sg;
    const T = [], S = [], U = [], acc = [0];
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
      let t = v3.norm(v3.sub(b, a));
      if (o.loop && (i === 0 || i === n - 1)) t = v3.norm(v3.sub(path[1], path[n - 2]));
      T.push(t); if (i) acc.push(acc[i - 1] + v3.dist(path[i], path[i - 1]));
      let s, u;
      if (o.side) { s = Array.isArray(o.side[0]) ? o.side[i] : o.side; s = v3.norm(v3.mad(s, t, -v3.dot(s, t))); u = v3.cross(s, t); }
      else { u = o.up ? (Array.isArray(o.up[0]) ? o.up[i] : o.up) : [0, 1, 0]; if (Math.abs(v3.dot(u, t)) > 0.999) u = i ? U[i - 1] : [1, 0, 0]; s = v3.norm(v3.cross(t, u)); u = v3.cross(s, t); }
      S.push(s); U.push(u);
    }
    // mitre scale
    const K = path.map((p, i) => { if (i === 0 || i === n - 1 || o.mitre === false) return 1; const d = v3.norm(v3.sub(p, path[i - 1])); return 1 / Math.max(0.6, v3.dot(d, T[i])); });
    const en = [], pv = [0];
    for (let j = 0; j < m - 1; j++) { const dx = P[j + 1][0] - P[j][0], dy = P[j + 1][1] - P[j][1], l = Math.hypot(dx, dy) || 1e-6; en.push([(dy / l) * sg, (-dx / l) * sg]); pv.push(pv[j] + l); }
    const crease = Math.cos(((o.crease ?? 40) * Math.PI) / 180);
    const total = acc[n - 1] || 1;
    const col = (j, nn) => {
      const base = this.vcount;
      for (let i = 0; i < n; i++) {
        const k = (o.scale ? o.scale(acc[i] / total, i) : 1) * K[i], s = P[j][0] * k, t = P[j][1] * k, p = path[i], A = S[i], B = U[i];
        this.vertex(p[0] + A[0] * s + B[0] * t, p[1] + A[1] * s + B[1] * t, p[2] + A[2] * s + B[2] * t, A[0] * nn[0] + B[0] * nn[1], A[1] * nn[0] + B[1] * nn[1], A[2] * nn[0] + B[2] * nn[1], pv[j], acc[i]);
      }
      return base;
    };
    // winding: cross(S,U) = T. For CCW profile (sg>0), going along profile then along T: cross(dP, T) points outward.
    const avg = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    let prev = -1;
    for (let j = 0; j < m - 1; j++) {
      const e = en[j];
      const c0 = prev >= 0 ? prev : col(j, e);
      const nx = en[j + 1], sm = nx && nx[0] * e[0] + nx[1] * e[1] > crease;
      const c1 = col(j + 1, sm ? avg(e, nx) : e); prev = sm ? c1 : -1;
      for (let i = 0; i < n - 1; i++) { if (sg < 0) this.quadIdx(c0 + i, c1 + i, c1 + i + 1, c0 + i + 1); else this.quadIdx(c0 + i, c0 + i + 1, c1 + i + 1, c1 + i); }
    }
    if (o.caps) {
      const tris = triangulate(prof);
      for (const [i, d] of [[0, -1], [n - 1, 1]]) {
        const base = this.vcount, p = path[i], A = S[i], B = U[i], t = T[i];
        for (const [s, q] of prof) this.vertex(p[0] + A[0] * s + B[0] * q, p[1] + A[1] * s + B[1] * q, p[2] + A[2] * s + B[2] * q, t[0] * d, t[1] * d, t[2] * d, s, q);
        for (let k = 0; k < tris.length; k += 3) {
          const a = prof[tris[k]], b = prof[tris[k + 1]], c = prof[tris[k + 2]], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          if ((cr > 0) === (d < 0)) this.tri(base + tris[k], base + tris[k + 1], base + tris[k + 2]); else this.tri(base + tris[k], base + tris[k + 2], base + tris[k + 1]);
        }
      }
    }
    return this;
  }
  /**
   * Horizontal moulding on the local XY wall plane, running from x0 to x1 at height y. Profile [out(+Z), up(+Y)].
   * prof: name in PROFILES or array. depth/height scale named profiles.
   */
  mould(x0, x1, y, prof = 'string', depth = 0.1, height = 0.15, z = 0, caps = true) {
    let P = typeof prof === 'string' ? scaleProf(prof, depth, height) : prof;
    if (this.lod > 0 && P.length > 5) P = [P[0], [depth, height * 0.3], [depth, height * 0.75], P[P.length - 1]];
    // path along +X; side = +Z, up = cross(S,T) = +Y
    return this.sweep([[x0, y, z], [x1, y, z]], P, { side: [0, 0, 1], center: [-depth, height / 2], caps, crease: 50 });
  }
  /** Moulding following a horizontal polyline [[x,z],...]; profile projects to the right of travel (outward when travelling clockwise seen from above? check). */
  mouldPath(pts, y, prof = 'string', depth = 0.1, height = 0.15, o = {}) {
    const P = typeof prof === 'string' ? scaleProf(prof, depth, height) : prof;
    return this.sweep(pts.map((p) => [p[0], y, p[1]]), P, { up: [0, 1, 0], center: [-depth, height / 2], crease: 50, ...o });
  }
  /** Moulding around a 2D arch outline in local XY. Profile [outward, depth(+Z)]. */
  archMould(pts, prof = 'archivolt', width = 0.25, depth = 0.12, z = 0) {
    let P = typeof prof === 'string' ? scaleProf(prof, width, depth) : prof;
    if (this.lod > 0 && P.length > 6) P = scaleProf('archivoltS', width, depth);
    // travelling up the left jamb (+Y) with side=+Z: U = cross(S,T) = cross(+Z,+Y) = -X (outward)
    const Q = P.map(([a, b]) => [b, a]);
    return this.sweep(pts.map((p) => [p[0], p[1], z]), Q, { side: [0, 0, 1], center: [-depth, width / 2], crease: 50 });
  }
  /** Rib hanging below a 3D path. */
  rib(path, w = 0.2, d = 0.25, prof = 'rib', up = [0, 1, 0]) {
    const P = (typeof prof === 'string' ? PROFILES[this.lod > 0 && prof === 'rib' ? 'ribS' : prof] : prof).map(([a, b]) => [a * w, -b * d]);
    return this.sweep(path, P, { up, center: [0, -d * 0.3], crease: 50 });
  }
  /**
   * Extrude a 2D polygon [[x,y],...] in local XY from z0 to z1. o: {front=true, back=true, bevel, smooth}
   */
  prism(poly, z0, z1, o = {}) {
    let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area < 0 ? poly.slice().reverse() : poly, n = P.length, bev = this.lod ? 0 : o.bevel || 0;
    const tris = o.tris || triangulate(P);
    const F = bev ? offset2(P, bev, true) : P; // CCW poly: left normal points inward
    const cap = (Q, z, d) => { const base = this.vcount; for (const p of Q) this.vertex(p[0], p[1], z, 0, 0, d, p[0], p[1]); for (let i = 0; i < tris.length; i += 3) { const a = P[tris[i]], b = P[tris[i + 1]], c = P[tris[i + 2]], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if ((cr > 0) === (d > 0)) this.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]); else this.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]); } };
    if (o.front !== false) cap(F, z1, 1);
    if (o.back !== false) cap(P, z0, -1);
    let u = 0; const zf = z1 - bev;
    const en = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]; });
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], e = en[i]; if (e[2] < 1e-7) continue;
      let na = e, nb = e;
      if (o.smooth) { const pe = en[(i + n - 1) % n], ne = en[(i + 1) % n]; if (pe[0] * e[0] + pe[1] * e[1] > 0.7) na = [(pe[0] + e[0]) / 2, (pe[1] + e[1]) / 2]; if (ne[0] * e[0] + ne[1] * e[1] > 0.7) nb = [(ne[0] + e[0]) / 2, (ne[1] + e[1]) / 2]; }
      const k = this.vertex(a[0], a[1], z0, na[0], na[1], 0, u, z0);
      this.vertex(b[0], b[1], z0, nb[0], nb[1], 0, u + e[2], z0); this.vertex(b[0], b[1], zf, nb[0], nb[1], 0, u + e[2], zf); this.vertex(a[0], a[1], zf, na[0], na[1], 0, u, zf);
      this.quadIdx(k, k + 1, k + 2, k + 3);
      if (bev) { const c = F[i], d = F[(i + 1) % n]; this.face([a[0], a[1], zf], [b[0], b[1], zf], [d[0], d[1], z1], [c[0], c[1], z1], v3.norm([e[0], e[1], 1])); }
      u += e[2];
    }
    return this;
  }
  /** Extrude a footprint [[x,z],...] from y0 to y1. */
  slab(poly, y0, y1, o = {}) { this.push(m4.compose([0, 0, 0], [-Math.PI / 2, 0, 0])); this.prism(poly.map((p) => [p[0], -p[1]]), y0, y1, { front: o.top !== false, back: !!o.bottom, bevel: o.bevel, smooth: o.smooth }); return this.pop(); }
  /** Fill a convex/simple 2D polygon in local XY at z. */
  fill(poly, z = 0, dir = 1, uvf) {
    const tris = triangulate(poly), base = this.vcount;
    for (const p of poly) { const t = uvf ? uvf(p) : p; this.vertex(p[0], p[1], z, 0, 0, dir, t[0], t[1]); }
    for (let i = 0; i < tris.length; i += 3) { const a = poly[tris[i]], b = poly[tris[i + 1]], c = poly[tris[i + 2]], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if ((cr > 0) === (dir > 0)) this.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]); else this.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]); }
    return this;
  }
  /** Horizontal polygon fill [[x,z]]. */
  hfill(poly, y, up = true) {
    const tris = poly.length <= 4 ? (poly.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) : triangulate(poly), base = this.vcount;
    for (const p of poly) this.vertex(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0], p[1]);
    for (let i = 0; i < tris.length; i += 3) { const a = poly[tris[i]], b = poly[tris[i + 1]], c = poly[tris[i + 2]], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if ((cr < 0) === up) this.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]); else this.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]); }
    return this;
  }
  /**
   * Wall panel in local XY (facing +Z at z) spanning [x0,x1]x[y0,y1] with one arched opening.
   * pts: opening outline (bottom-left -> top -> bottom-right) already offset to its position.
   * o.depth: reveal depth going into -Z. o.back: also emit back face at z-depth.
   */
  wallHole(x0, x1, y0, y1, pts, z = 0, o = {}) {
    const L = pts[0][0], R = pts[pts.length - 1][0], B = pts[0][1];
    const dir = o.dir || 1;
    const rect = (a, b, c, d) => { if (c - a > 1e-4 && d - b > 1e-4) { if (o.ao) this.vgrid(a, b, c, d, z, Math.max(1, Math.ceil((c - a) / 2.5)), Math.max(1, Math.ceil((d - b) / 1.5)), o.ao, dir); else this.vrect(a, b, c, d, z, dir); } };
    rect(x0, y0, L, y1); rect(R, y0, x1, y1); rect(L, y0, R, B);
    const n = [0, 0, dir];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (b[0] - a[0] < 1e-5) continue;
      if (y1 - Math.min(a[1], b[1]) < 1e-4) continue;
      this.face([a[0], a[1], z], [b[0], b[1], z], [b[0], Math.max(y1, b[1]), z], [a[0], Math.max(y1, a[1]), z], n, [[a[0] * dir, a[1]], [b[0] * dir, b[1]], [b[0] * dir, y1], [a[0] * dir, y1]]);
    }
    if (o.depth) this.reveal(pts, z, z - o.depth * dir, o);
    return this;
  }
  /** Inner reveal surfaces of an opening from z0 to z1. o.splay widens toward z0; o.bottom adds sill. */
  reveal(pts, z0, z1, o = {}) {
    const inner = o.inner || pts; let u = 0; const ao0 = this._ao;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], c = inner[i + 1], d = inner[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      const A = [a[0], a[1], z0], B = [b[0], b[1], z0], C = [c[0], c[1], z1], D = [d[0], d[1], z1];
      let n = v3.norm(v3.cross(v3.sub(B, A), v3.sub(D, A)));
      const want = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      if (n[0] * want[0] + n[1] * want[1] < 0) n = v3.scale(n, -1);
      const k = this.vcount;
      this.face(A, B, C, D, n, [[z0, u], [z0, u + l], [z1, u + l], [z1, u]]);
      if (o.aoIn !== undefined) { this.vao(k + 2, ao0 * o.aoIn); this.vao(k + 3, ao0 * o.aoIn); }
      u += l;
    }
    if (o.bottom) { const a = pts[0], b = pts[pts.length - 1], c = inner[inner.length - 1], d = inner[0]; this.face([a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z1], [d[0], d[1], z1], [0, 1, 0]); }
    return this;
  }
  /** Solid band between two outlines (e.g. an arch ring) from z0 to z1. */
  band(inner, outer, z0, z1, o = {}) {
    for (let i = 0; i < inner.length - 1; i++) {
      const a = inner[i], b = inner[i + 1], c = outer[i + 1], d = outer[i];
      this.face([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1], [d[0], d[1], z1], [0, 0, 1]);
      if (o.back !== false) this.face([a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z0], [d[0], d[1], z0], [0, 0, -1]);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
      this.face([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], n);
      if (o.outer !== false) this.face([d[0], d[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], [d[0], d[1], z1], [-n[0], -n[1], 0]);
    }
    return this;
  }
  /** Parametric surface. fn(u,v)->[x,y,z]. o.toward: point or dir the normals should face. */
  surf(nu, nv, fn, o = {}) {
    const W = nu + 1, P = new Array(W * (nv + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P[j * W + i] = fn(i / nu, j / nv);
    const at = (i, j) => P[clamp(j, 0, nv) * W + (o.wrap ? (i + nu) % nu : clamp(i, 0, nu))];
    // decide flip from the middle
    let flip = !!o.flip;
    const mi = nu >> 1, mj = nv >> 1;
    const nrm = (i, j) => { let du = v3.sub(at(i + 1, j), at(i - 1, j)), dv = v3.sub(at(i, j + 1), at(i, j - 1)); let n = v3.cross(du, dv); if (v3.len(n) < 1e-10) { du = v3.sub(at(i + 1, j + (j < nv ? 1 : -1)), at(i - 1, j + (j < nv ? 1 : -1))); n = v3.cross(du, dv); } return v3.norm(n); };
    if (o.toward || o.facing) {
      let n = [0, 0, 0], p = at(mi, mj);
      for (const [a, b] of [[mi, mj], [nu >> 2, nv >> 2], [(nu * 3) >> 2, (nv * 3) >> 2], [1, 1]]) { const q = nrm(Math.min(a, nu), Math.min(b, nv)); if (v3.len(q) > 0.5) { n = q; p = at(Math.min(a, nu), Math.min(b, nv)); break; } }
      const want = o.facing || v3.sub(o.toward, p); flip = v3.dot(n, want) < 0;
    }
    let su = o.su, sv = o.sv;
    if (su === undefined) { su = 0; for (let i = 0; i < nu; i++) su += v3.dist(at(i, mj), at(i + 1, mj)); }
    if (sv === undefined) { sv = 0; for (let j = 0; j < nv; j++) sv += v3.dist(at(mi, j), at(mi, j + 1)); }
    const base = this.vcount, s = flip ? -1 : 1, ao0 = this._ao;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = P[j * W + i], n = nrm(i, j), u = i / nu, v = j / nv;
      if (o.ao) this.ao(ao0 * o.ao(u, v, p));
      if (o.onVertex) o.onVertex(this, u, v, p);
      const t = o.uv ? o.uv(u, v, p) : [u * su, v * sv];
      this.vertex(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, t[0], t[1]);
    }
    if (o.ao) this.ao(ao0);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = base + j * W + i;
      if (flip) this.quadIdx(a, a + W, a + W + 1, a + 1); else this.quadIdx(a, a + 1, a + W + 1, a + W);
    }
    if (o.twoSided) {
      const b2 = this.vcount, cnt = W * (nv + 1);
      while (b2 + cnt > this.cap) this._allocV(this.cap * 2);
      this.u32.copyWithin(b2 * 16, base * 16, (base + cnt) * 16); this.vmat.copyWithin(b2, base, base + cnt);
      for (let i = 0; i < cnt; i++) { const q = (b2 + i) << 4; this.f32[q + 4] *= -1; this.f32[q + 5] *= -1; this.f32[q + 6] *= -1; }
      this.vcount += cnt;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
        const a = b2 + j * W + i;
        if (!flip) this.quadIdx(a, a + W, a + W + 1, a + 1); else this.quadIdx(a, a + 1, a + W + 1, a + W);
      }
    }
    return this;
  }
  /** Hanging cloth in local XY from (x0,y1) to (x1,y0) with vertical folds. */
  drape(x0, x1, y0, y1, z = 0, o = {}) {
    const w = x1 - x0, folds = o.folds ?? Math.max(2, Math.round(w / 0.22)), amp = o.amp ?? 0.05, ph = o.phase ?? this.R() * 6;
    const nu = this.lod ? Math.max(2, folds) : folds * 4, nv = this.lod ? 1 : o.nv || 5;
    return this.surf(nu, nv, (u, v) => {
      const g = o.gather ? o.gather(v) : 1, cx = o.anchor ?? 0.5;
      const x = x0 + w * (cx + (u - cx) * g);
      const f = Math.sin(u * folds * TAU + ph) * 0.7 + Math.sin(u * folds * 2.7 * TAU * 0.5 + ph * 2) * 0.3;
      return [x, lerp(y0, y1, v) + (o.hem ? o.hem(u) * (1 - v) : 0), z + f * amp * (1.3 - 0.6 * v) / Math.max(0.5, g) + (o.bulge ? o.bulge * Math.sin(v * Math.PI) : 0)];
    }, { facing: [0, 0, 1], twoSided: o.twoSided ?? true, su: w, sv: y1 - y0, ao: (u) => 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(u * folds * TAU + ph)) });
  }

  // ---- stamping
  /** Append a prebuilt Geo with the current transform, overriding room id and multiplying tint. */
  stamp(src, tint) {
    const base = this.vcount, n = src.vcount;
    while (this.vcount + n > this.cap) this._allocV(this.cap * 2);
    this.u32.set(src.u32.subarray(0, n * 16), base * 16);
    this.vmat.set(src.vmat.subarray(0, n), base);
    const m = this._m, f = this.f32, w = this.u32, grp = (this.group & 0xffff) << 16;
    const t = tint || (this.tint[0] !== 1 || this.tint[1] !== 1 || this.tint[2] !== 1 ? this.tint : null);
    for (let i = 0; i < n; i++) {
      const o = (base + i) << 4, x = f[o], y = f[o + 1], z = f[o + 2], nx = f[o + 4], ny = f[o + 5], nz = f[o + 6];
      f[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; f[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; f[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const X = m[0] * nx + m[4] * ny + m[8] * nz, Y = m[1] * nx + m[5] * ny + m[9] * nz, Z = m[2] * nx + m[6] * ny + m[10] * nz, l = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1);
      f[o + 4] = X * l; f[o + 5] = Y * l; f[o + 6] = Z * l;
      w[o + 3] = ((w[o + 3] & 0xffff) | grp) >>> 0;
      if (t) { const c = w[o + 10]; w[o + 10] = (((c & 255) * t[0]) | ((((c >> 8) & 255) * t[1]) << 8) | ((((c >> 16) & 255) * t[2]) << 16) | (c & 0xff000000)) >>> 0; }
      f[o + 14] = this._u0; if (this._u1) f[o + 15] = this._u1;
    }
    this.vcount += n;
    while (this.icount + src.icount > this.idx.length) { const q = new Uint32Array(this.idx.length * 2); q.set(this.idx); this.idx = q; }
    const I = this.idx, S = src.idx; let k = this.icount;
    if (this._flip) for (let i = 0; i < src.icount; i += 3) { I[k++] = base + S[i]; I[k++] = base + S[i + 2]; I[k++] = base + S[i + 1]; }
    else for (let i = 0; i < src.icount; i++) I[k++] = base + S[i];
    this.icount = k;
    return this;
  }
  /** Multiply AO of vertices emitted since `from` by fn(x,y,z) in output space. */
  shadeAO(from, fn) { const f = this.f32, w = this.u32; for (let i = from; i < this.vcount; i++) { const o = i << 4; const k = fn(f[o], f[o + 1], f[o + 2]); const e = w[o + 7]; w[o + 7] = ((e & 0xffffff00) | (((e & 255) * clamp(k, 0, 1)) | 0)) >>> 0; } return this; }
}

function autoUV(p, n) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  if (ay >= ax && ay >= az) return [p[0], p[2]];
  return ax > az ? [p[2], p[1]] : [p[0], p[1]];
}

/** A builder that swallows all geometry (used for dry layout passes). */
export function dryGeo(o = {}) {
  const g = new Geo(16, { ...o, dry: true });
  const noop = function () { return g; };
  for (const k of ['tri', 'quadIdx', 'quad', 'triangle', 'polygon', 'face', 'card', 'hrect', 'vrect', 'vgrid', 'bx', 'boxMinMax', 'box', 'block', 'bb', 'blk', 'bmm', 'soft', 'bar', 'rod', 'beam', 'lathe', 'cyl', 'cylinder', 'cone', 'bcyl', 'ball', 'sphere', 'torus', 'disc', 'tube', 'sag', 'chain', 'sweep', 'mould', 'mouldPath', 'archMould', 'rib', 'prism', 'slab', 'fill', 'hfill', 'wallHole', 'reveal', 'band', 'surf', 'drape', 'stamp', 'shadeAO', 'extrude', 'grid', 'append', 'vao', 'computeNormals', 'displace', 'fit', 'fitV', 'shelfRow']) g[k] = noop;
  g.vertex = () => 0;
  g.fx = g;
  return g;
}

// ---- curve helpers
export const curve = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export const bez = (a, b, c, d, n = 10) => curve(n, (t) => { const s = 1 - t; return a.map((_, k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); });
export const qbez = (a, b, c, n = 8) => curve(n, (t) => { const s = 1 - t; return a.map((_, k) => s * s * a[k] + 2 * s * t * b[k] + t * t * c[k]); });
export const smooth = (pts, n = 6) => { const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let j = 0; j < n; j++) { const u = j / n; out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u))); } } out.push(pts[pts.length - 1]); return out; };
