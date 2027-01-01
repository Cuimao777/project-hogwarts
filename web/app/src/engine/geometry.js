// CPU mesh builder. Produces interleaved vertex data consumable by renderer.createMesh().
import { m4, v3 } from './math.js';

export const VERTEX_STRIDE = 64; // bytes
export const VERTEX_LAYOUT = {
  arrayStride: VERTEX_STRIDE,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },  // position
    { shaderLocation: 1, offset: 12, format: 'uint32' },    // material | lightGroup << 16
    { shaderLocation: 2, offset: 16, format: 'float32x3' }, // normal
    { shaderLocation: 3, offset: 28, format: 'unorm8x4' },  // ao, wind, wear, moss
    { shaderLocation: 4, offset: 32, format: 'float32x2' }, // uv
    { shaderLocation: 5, offset: 40, format: 'unorm8x4' },  // color
    { shaderLocation: 6, offset: 44, format: 'snorm8x4' },  // tangent
    { shaderLocation: 7, offset: 48, format: 'uint8x4' },   // bones
    { shaderLocation: 8, offset: 52, format: 'unorm8x4' },  // weights
    { shaderLocation: 9, offset: 56, format: 'float32x2' }, // user
  ],
};

const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
const s8 = (x) => ((Math.round(Math.max(-1, Math.min(1, x)) * 127)) & 255);
const pack4 = (a, b, c, d) => (u8(a) | (u8(b) << 8) | (u8(c) << 16) | (u8(d) << 24)) >>> 0;

let materialResolver = (m) => (typeof m === 'number' ? m : 0);
let groupResolver = (g) => (typeof g === 'number' ? g : 0);
export function setGeometryResolvers(mat, grp) { materialResolver = mat; groupResolver = grp; }

/**
 * MeshBuilder accumulates triangles with a current "pen" state (material, color, ...).
 * Front faces are counter-clockwise. UVs are in meters by default.
 */
export class MeshBuilder {
  constructor(capacity = 1024) {
    this.vcount = 0; this.icount = 0;
    this._allocV(capacity);
    this.idx = new Uint32Array(capacity * 2);
    this.vmat = new Uint16Array(capacity); // material per vertex (for splitting)
    this._m = m4.create(); this._stack = []; this._ident = true; this._flip = false;
    this.mat = 0; this.group = 0;
    this._color = 0xffffffff; this._extra = pack4(1, 0, 0, 0);
    this._ao = 1; this._wind = 0; this._wear = 0; this._moss = 0;
    this._bones = 0; this._weights = 0; this._u0 = 0; this._u1 = 0;
    this.uvScale = 1;
    this.hasTangents = false;
  }
  _allocV(cap) {
    const buf = new ArrayBuffer(cap * VERTEX_STRIDE);
    if (this.buf) new Uint8Array(buf).set(new Uint8Array(this.buf, 0, this.vcount * VERTEX_STRIDE));
    this.buf = buf; this.f32 = new Float32Array(buf); this.u32 = new Uint32Array(buf); this.cap = cap;
    if (this.vmat) { const n = new Uint16Array(cap); n.set(this.vmat); this.vmat = n; }
  }

  // ---------- state ----------
  material(m) { this.mat = materialResolver(m); return this; }
  lightGroup(g) { this.group = g == null ? 0 : groupResolver(g); return this; }
  color(r, g = r, b = r, a = 1) {
    if (Array.isArray(r)) [r, g, b, a = 1] = r;
    this._color = pack4(r, g, b, a); return this;
  }
  _packExtra() { this._extra = pack4(this._ao, this._wind, this._wear, this._moss); return this; }
  ao(v) { this._ao = v; return this; }
  wind(v) { this._wind = v; return this; }
  wear(v) { this._wear = v; return this; }
  moss(v) { this._moss = v; return this; }
  extra(ao = 1, wind = 0, wear = 0, moss = 0) { this._ao = ao; this._wind = wind; this._wear = wear; this._moss = moss; return this._packExtra(); }
  user(a = 0, b = 0) { this._u0 = a; this._u1 = b; return this; }
  /** Rigid bind to one bone, or blend: bone(i0, i1, w1) or skin([i..4],[w..4]). bone(null) disables. */
  bone(i0, i1 = 0, w1 = 0) {
    if (i0 == null) { this._bones = 0; this._weights = 0; return this; }
    this._bones = ((i0 & 255) | ((i1 & 255) << 8)) >>> 0;
    const b = u8(w1); this._weights = ((255 - b) | (b << 8)) >>> 0; return this;
  }
  skin(ids, ws) {
    this._bones = ((ids[0] || 0) | ((ids[1] || 0) << 8) | ((ids[2] || 0) << 16) | ((ids[3] || 0) << 24)) >>> 0;
    this._weights = pack4(ws[0] || 0, ws[1] || 0, ws[2] || 0, ws[3] || 0); return this;
  }

  // ---------- transforms ----------
  push(m) { this._stack.push([this._m, this._ident, this._flip]); this._setM(m ? m4.multiply(this._m, m) : this._m.slice()); return this; }
  pop() { const s = this._stack.pop(); if (s) [this._m, this._ident, this._flip] = s; return this; }
  _setM(m) {
    this._m = m; this._ident = false;
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    this._flip = det < 0;
  }
  transform(pos, rot = 0, scale = 1) { this._setM(m4.multiply(this._m, m4.compose(pos, rot, scale))); return this; }
  translate(x, y, z) { return this.transform([x, y, z]); }
  rotateY(a) { return this.transform([0, 0, 0], a); }
  rotateX(a) { return this.transform([0, 0, 0], [a, 0, 0]); }
  rotateZ(a) { return this.transform([0, 0, 0], [0, 0, a]); }
  scale(x, y = x, z = x) { return this.transform([0, 0, 0], 0, [x, y, z]); }
  /** Run fn inside a pushed transform. */
  at(pos, rot, fn, scale = 1) {
    if (typeof rot === 'function') { fn = rot; rot = 0; }
    this.push(m4.compose(pos, rot, scale)); fn(this); return this.pop();
  }
  resetTransform() { this._m = m4.create(); this._ident = true; this._flip = false; this._stack.length = 0; return this; }

  // ---------- low level ----------
  vertex(x, y, z, nx, ny, nz, u = 0, v = 0) {
    if (this.vcount >= this.cap) this._allocV(this.cap * 2);
    const i = this.vcount++, o = i * 16, f = this.f32, w = this.u32;
    if (!this._ident) {
      const m = this._m;
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = X; y = Y; z = Z;
      // normal via inverse scale along columns (correct for TRS without shear)
      const a = 1 / (m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1), b = 1 / (m[4] * m[4] + m[5] * m[5] + m[6] * m[6] || 1), c = 1 / (m[8] * m[8] + m[9] * m[9] + m[10] * m[10] || 1);
      const px = nx * a, py = ny * b, pz = nz * c;
      nx = m[0] * px + m[4] * py + m[8] * pz; ny = m[1] * px + m[5] * py + m[9] * pz; nz = m[2] * px + m[6] * py + m[10] * pz;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    f[o] = x; f[o + 1] = y; f[o + 2] = z;
    w[o + 3] = ((this.mat & 0xffff) | ((this.group & 0xffff) << 16)) >>> 0;
    f[o + 4] = nx; f[o + 5] = ny; f[o + 6] = nz;
    w[o + 7] = this._extra;
    f[o + 8] = u * this.uvScale; f[o + 9] = v * this.uvScale;
    w[o + 10] = this._color; w[o + 11] = 0; w[o + 12] = this._bones; w[o + 13] = this._weights;
    f[o + 14] = this._u0; f[o + 15] = this._u1;
    this.vmat[i] = this.mat;
    return i;
  }
  setTangent(i, x, y, z, w = 1) {
    if (!this._ident) { const t = v3.norm(m4.transformDir(this._m, [x, y, z])); x = t[0]; y = t[1]; z = t[2]; }
    this.u32[i * 16 + 11] = (s8(x) | (s8(y) << 8) | (s8(z) << 16) | (s8(w) << 24)) >>> 0;
    return this;
  }
  tri(a, b, c) {
    if (this.icount + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    const I = this.idx;
    I[this.icount++] = a;
    if (this._flip) { I[this.icount++] = c; I[this.icount++] = b; } else { I[this.icount++] = b; I[this.icount++] = c; }
    return this;
  }
  quadIdx(a, b, c, d) { this.tri(a, b, c); return this.tri(a, c, d); }

  /** Flat quad p0..p3 counter-clockwise (p0 bottom-left, p1 bottom-right, p2 top-right, p3 top-left). */
  quad(p0, p1, p2, p3, uvs) {
    const e1 = v3.sub(p1, p0), e2 = v3.sub(p3, p0);
    let n = v3.cross(e1, e2);
    if (v3.len(n) < 1e-12) n = v3.cross(v3.sub(p2, p1), v3.sub(p3, p1));
    n = v3.norm(n);
    if (!uvs) {
      const w = v3.len(e1), h = v3.len(e2), w2 = v3.dist(p3, p2);
      const off = (w - w2) / 2;
      uvs = [[0, 0], [w, 0], [off + w2, h], [off, h]];
    }
    const a = this.vertex(p0[0], p0[1], p0[2], n[0], n[1], n[2], uvs[0][0], uvs[0][1]);
    this.vertex(p1[0], p1[1], p1[2], n[0], n[1], n[2], uvs[1][0], uvs[1][1]);
    this.vertex(p2[0], p2[1], p2[2], n[0], n[1], n[2], uvs[2][0], uvs[2][1]);
    this.vertex(p3[0], p3[1], p3[2], n[0], n[1], n[2], uvs[3][0], uvs[3][1]);
    return this.quadIdx(a, a + 1, a + 2, a + 3);
  }
  triangle(p0, p1, p2, uvs) {
    const e1 = v3.sub(p1, p0), e2 = v3.sub(p2, p0);
    const n = v3.norm(v3.cross(e1, e2));
    if (!uvs) { const t = v3.norm(e1), b = v3.cross(n, t); uvs = [[0, 0], [v3.len(e1), 0], [v3.dot(e2, t), v3.dot(e2, b)]]; }
    const a = this.vertex(p0[0], p0[1], p0[2], n[0], n[1], n[2], uvs[0][0], uvs[0][1]);
    this.vertex(p1[0], p1[1], p1[2], n[0], n[1], n[2], uvs[1][0], uvs[1][1]);
    this.vertex(p2[0], p2[1], p2[2], n[0], n[1], n[2], uvs[2][0], uvs[2][1]);
    return this.tri(a, a + 1, a + 2);
  }
  /** Convex planar polygon (fan). */
  polygon(pts) {
    const n = v3.norm(v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0])));
    const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : v3.norm(v3.cross([0, 1, 0], n));
    const b = v3.cross(n, t);
    const base = this.vcount;
    for (const p of pts) this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], v3.dot(p, t), v3.dot(p, b));
    for (let i = 1; i < pts.length - 1; i++) this.tri(base, base + i, base + i + 1);
    return this;
  }

  // ---------- primitives ----------
  /** Box centered at (cx,cy,cz) with size (sx,sy,sz). opts.skip = string containing faces to skip: 'x','X','y','Y','z','Z' (lowercase = negative side). */
  box(cx, cy, cz, sx, sy, sz, skip = '') {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    return this.boxMinMax(x0, y0, z0, x1, y1, z1, skip);
  }
  boxMinMax(x0, y0, z0, x1, y1, z1, skip = '') {
    const q = (k, a, b, c, d, u0, u1, v0, v1) => { if (!skip.includes(k)) this.quad(a, b, c, d, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); };
    q('Z', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x0, x1, y0, y1);
    q('z', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], -x1, -x0, y0, y1);
    q('X', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], -z1, -z0, y0, y1);
    q('x', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z0, z1, y0, y1);
    q('Y', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], x0, x1, -z1, -z0);
    q('y', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], x0, x1, z0, z1);
    return this;
  }
  /** Box with its base at y. */
  block(cx, y, cz, sx, sy, sz, skip = '') { return this.box(cx, y + sy / 2, cz, sx, sy, sz, skip); }

  /** Beam/box between two points with cross-section w x h. */
  beam(a, b, w, h = w) {
    const d = v3.sub(b, a), len = v3.len(d);
    if (len < 1e-6) return this;
    const z = v3.scale(d, 1 / len);
    const up = Math.abs(z[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
    const x = v3.norm(v3.cross(up, z)), y = v3.cross(z, x);
    const c = v3.lerp(a, b, 0.5);
    const m = new Float32Array([x[0], x[1], x[2], 0, z[0], z[1], z[2], 0, -y[0], -y[1], -y[2], 0, c[0], c[1], c[2], 1]);
    this.push(m); this.box(0, 0, 0, w, len, h); return this.pop();
  }

  /**
   * Surface of revolution around Y. profile = [[r, y], ...] bottom to top (outward normals when going up).
   * opts: { seg, flat, smooth (along profile), phase, arc, inward, caps }
   */
  lathe(profile, opts = {}) {
    const seg = opts.seg || 16, arc = opts.arc ?? Math.PI * 2, ph = opts.phase || 0;
    const cx = opts.x || 0, cy = opts.y || 0, cz = opts.z || 0;
    const sgn = opts.inward ? -1 : 1;
    const n = profile.length;
    const maxR = Math.max(...profile.map((p) => p[0]), 0.01);
    const circ = maxR * arc;
    const segN = [], vacc = [0];
    for (let i = 0; i < n - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1;
      segN.push([dy / l, -dr / l]); vacc.push(vacc[i] + l);
    }
    const crease = Math.cos(((opts.crease ?? (opts.smooth ? 80 : 35)) * Math.PI) / 180);
    const vn = (i, s) => {
      const o = s === i ? i - 1 : i;
      const a = segN[s], b = segN[o];
      if (!b || opts.flat || a[0] * b[0] + a[1] * b[1] < crease) return a;
      const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
    };
    for (let i = 0; i < n - 1; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
      if (r0 === r1 && y0 === y1) continue;
      if (opts.onRing) opts.onRing(this, i, profile[i]);
      const n0 = vn(i, i), n1 = vn(i + 1, i);
      if (opts.flat) {
        for (let s = 0; s < seg; s++) {
          const a0 = ph + (arc * s) / seg, a1 = ph + (arc * (s + 1)) / seg;
          const P = (r, y, a) => [cx + Math.cos(a) * r, cy + y, cz - Math.sin(a) * r];
          const p = [P(r0, y0, a0), P(r0, y0, a1), P(r1, y1, a1), P(r1, y1, a0)];
          const w0 = (r0 * arc) / seg, w1 = (r1 * arc) / seg, uo = s * ((circ / seg));
          const uv = [[uo, vacc[i]], [uo + w0, vacc[i]], [uo + (w0 + w1) / 2, vacc[i + 1]], [uo + (w0 - w1) / 2, vacc[i + 1]]];
          if (sgn < 0) { p.reverse(); uv.reverse(); }
          if (r1 < 1e-6 && sgn > 0) this.triangle(p[0], p[1], p[2], uv);
          else if (r0 < 1e-6 && sgn > 0) this.triangle(p[0], p[2], p[3], [uv[0], uv[2], uv[3]]);
          else this.quad(p[0], p[1], p[2], p[3], uv);
        }
        continue;
      }
      const base = this.vcount;
      for (let s = 0; s <= seg; s++) {
        const a = ph + (arc * s) / seg, c = Math.cos(a), sn = -Math.sin(a), u = (circ * s) / seg;
        if (opts.onRing) opts.onRing(this, i, profile[i]);
        this.vertex(cx + c * r0, cy + y0, cz + sn * r0, c * n0[0] * sgn, n0[1] * sgn, sn * n0[0] * sgn, u, vacc[i]);
        if (opts.onRing) opts.onRing(this, i + 1, profile[i + 1]);
        this.vertex(cx + c * r1, cy + y1, cz + sn * r1, c * n1[0] * sgn, n1[1] * sgn, sn * n1[0] * sgn, u, vacc[i + 1]);
      }
      for (let s = 0; s < seg; s++) {
        const a = base + s * 2, b = a + 2;
        if (sgn > 0) { if (r0 > 1e-6) this.tri(a, b, b + 1); if (r1 > 1e-6) this.tri(a, b + 1, a + 1); }
        else { if (r0 > 1e-6) this.tri(a, b + 1, b); if (r1 > 1e-6) this.tri(a, a + 1, b + 1); }
      }
    }
    return this;
  }
  /** Cylinder / cone frustum with base at (x,y,z). */
  cylinder(x, y, z, r0, r1, h, seg = 16, opts = {}) {
    const prof = [];
    if (opts.capBottom) prof.push([0, 0]);
    prof.push([r0, 0], [r1, h]);
    if (opts.caps !== false && r1 > 1e-6) prof.push([0, h]);
    return this.lathe(prof, { seg, x, y, z, crease: 30, ...opts });
  }
  cone(x, y, z, r, h, seg = 16, opts = {}) { return this.lathe([[r, 0], [0, h]], { seg, x, y, z, ...opts }); }
  sphere(x, y, z, r, seg = 16, rings = Math.max(4, seg >> 1), sy = 1) {
    const prof = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (Math.PI * i) / rings; prof.push([Math.max(0, Math.cos(a) * r) * (i === 0 || i === rings ? 0 : 1), Math.sin(a) * r * sy]); }
    return this.lathe(prof, { seg, x, y, z, smooth: true });
  }

  /** Extrude a 2D polygon [[x,z],...] (any winding) from y0 to y1. Caps assume convex unless opts.capTris given. */
  extrude(poly, y0, y1, opts = {}) {
    let area = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    // Want CCW seen from above (+Y): in (x,z) that is negative shoelace area.
    const P = area > 0 ? poly.slice().reverse() : poly;
    let u = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-9) continue;
      const q = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
      const uv = [[u, y0], [u + l, y0], [u + l, y1], [u, y1]];
      if (opts.inward) this.quad(q[1], q[0], q[3], q[2], [uv[1], uv[0], uv[3], uv[2]]); else this.quad(q[0], q[1], q[2], q[3], uv);
      u += l;
    }
    const cap = (y, up) => {
      const tris = triangulate(P);
      const base = this.vcount;
      for (const p of P) this.vertex(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0], p[1]);
      for (let i = 0; i < tris.length; i += 3) {
        const a = P[tris[i]], b = P[tris[i + 1]], c = P[tris[i + 2]];
        const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); // >0 => faces -Y
        if ((cr < 0) === up) this.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
        else this.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
      }
    };
    if (opts.top !== false) cap(y1, !opts.inward);
    if (opts.bottom) cap(y0, !!opts.inward);
    return this;
  }

  /** Tube along a 3D path. radius: number | (t)=>number. opts: {seg, caps, onRing(b,t)} */
  tube(path, radius, opts = {}) {
    const seg = opts.seg || 8, n = path.length;
    const R = typeof radius === 'function' ? radius : () => radius;
    let T = v3.norm(v3.sub(path[1], path[0]));
    let N = v3.norm(v3.cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    let acc = 0; const base = this.vcount;
    const total = path.reduce((s, p, i) => (i ? s + v3.dist(p, path[i - 1]) : 0), 0) || 1;
    const r0 = Math.max(R(0), 0.01);
    for (let i = 0; i < n; i++) {
      if (i) acc += v3.dist(path[i], path[i - 1]);
      T = v3.norm(v3.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
      N = v3.norm(v3.mad(N, T, -v3.dot(N, T)));
      const B = v3.cross(T, N), t = acc / total, r = R(t);
      if (opts.onRing) opts.onRing(this, t, i);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const d = [N[0] * c + B[0] * sn, N[1] * c + B[1] * sn, N[2] * c + B[2] * sn];
        this.vertex(path[i][0] + d[0] * r, path[i][1] + d[1] * r, path[i][2] + d[2] * r, d[0], d[1], d[2], (s / seg) * r0 * 6.283, acc);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) {
      const a = base + i * (seg + 1) + s, b = a + seg + 1;
      this.quadIdx(a, a + 1, b + 1, b);
    }
    return this;
  }

  /**
   * Parametric grid surface. fn(u,v,i,j) -> [x,y,z] for u,v in 0..1. Normals computed from the grid.
   * Front face is on the side of cross(dP/du, dP/dv). opts: {uvScale:[su,sv], flip, onVertex(b,u,v,p), wrapU}
   */
  grid(nu, nv, fn, opts = {}) {
    const W = nu + 1, H = nv + 1, P = new Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) P[j * W + i] = fn(i / nu, j / nv, i, j);
    const base = this.vcount, su = opts.uvScale?.[0] ?? 1, sv = opts.uvScale?.[1] ?? 1, sg = opts.flip ? -1 : 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = P[j * W + i];
      let il = i - 1, ir = i + 1;
      if (opts.wrapU) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { il = Math.max(il, 0); ir = Math.min(ir, nu); }
      const du = v3.sub(P[j * W + ir], P[j * W + il]);
      const dv = v3.sub(P[Math.min(nv, j + 1) * W + i], P[Math.max(0, j - 1) * W + i]);
      const n = v3.norm(v3.cross(du, dv));
      if (opts.onVertex) opts.onVertex(this, i / nu, j / nv, p);
      const uv = opts.uv ? opts.uv(i / nu, j / nv, p) : [(i / nu) * su, (j / nv) * sv];
      this.vertex(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg, uv[0], uv[1]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (opts.skip && opts.skip(i, j)) continue;
      const a = base + j * W + i;
      if (opts.flip) this.quadIdx(a, a + W, a + W + 1, a + 1); else this.quadIdx(a, a + 1, a + W + 1, a + W);
    }
    return this;
  }

  /** Gable roof: ridge along local X, footprint sx (length) by sz (width), eaves at y. */
  gableRoof(cx, y, cz, sx, sz, h, overhang = 0.4, gableMat = null) {
    const x0 = cx - sx / 2 - overhang, x1 = cx + sx / 2 + overhang, z0 = cz - sz / 2 - overhang, z1 = cz + sz / 2 + overhang;
    const ye = y - (overhang * h) / (sz / 2), yr = y + h, sl = Math.hypot(sz / 2 + overhang, yr - ye);
    const uv = [[x0, 0], [x1, 0], [x1, sl], [x0, sl]];
    this.quad([x0, ye, z1], [x1, ye, z1], [x1, yr, cz], [x0, yr, cz], uv);
    this.quad([x1, ye, z0], [x0, ye, z0], [x0, yr, cz], [x1, yr, cz], uv);
    if (overhang > 0) { // underside
      this.quad([x1, ye, z1], [x0, ye, z1], [x0, yr, cz], [x1, yr, cz], uv);
      this.quad([x0, ye, z0], [x1, ye, z0], [x1, yr, cz], [x0, yr, cz], uv);
    }
    if (gableMat !== false) {
      const prev = this.mat; if (gableMat != null) this.material(gableMat);
      const a = cx - sx / 2, b = cx + sx / 2, c = cz - sz / 2, d = cz + sz / 2;
      this.triangle([b, y, d], [b, y, c], [b, yr, cz], [[-d, y], [-c, y], [-cz, yr]]);
      this.triangle([a, y, c], [a, y, d], [a, yr, cz], [[c, y], [d, y], [cz, yr]]);
      this.mat = prev;
    }
    return this;
  }
  /** Hipped roof over sx * sz. ridge = fraction of the long side kept as ridge (0 = pyramid). */
  hipRoof(cx, y, cz, sx, sz, h, overhang = 0.4) {
    const hx = sx / 2 + overhang, hz = sz / 2 + overhang, ye = y - (overhang * h) / (Math.min(sx, sz) / 2), yr = y + h;
    const rx = Math.max(0, hx - hz), rz = Math.max(0, hz - hx);
    const A = [cx - hx, ye, cz + hz], B = [cx + hx, ye, cz + hz], C = [cx + hx, ye, cz - hz], D = [cx - hx, ye, cz - hz];
    const R0 = [cx - rx, yr, cz + rz], R1 = [cx + rx, yr, cz + rz], R2 = [cx + rx, yr, cz - rz], R3 = [cx - rx, yr, cz - rz];
    const face = (p, q, r, s) => { if (v3.dist(r, s) < 1e-4) this.triangle(p, q, r); else this.quad(p, q, r, s); };
    face(A, B, R1, R0); face(B, C, R2, R1); face(C, D, R3, R2); face(D, A, R0, R3);
    if (overhang > 0) this.quad(D, C, B, A);
    return this;
  }

  /** Append another builder's geometry using the current transform. */
  append(other) {
    const base = this.vcount;
    while (this.vcount + other.vcount > this.cap) this._allocV(this.cap * 2);
    this.u32.set(other.u32.subarray(0, other.vcount * 16), base * 16);
    this.vmat.set(other.vmat.subarray(0, other.vcount), base);
    if (!this._ident) {
      const m = this._m, f = this.f32;
      for (let i = 0; i < other.vcount; i++) {
        const o = (base + i) * 16, x = f[o], y = f[o + 1], z = f[o + 2], nx = f[o + 4], ny = f[o + 5], nz = f[o + 6];
        f[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; f[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; f[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        const a = m[0] * nx + m[4] * ny + m[8] * nz, b = m[1] * nx + m[5] * ny + m[9] * nz, c = m[2] * nx + m[6] * ny + m[10] * nz, l = Math.hypot(a, b, c) || 1;
        f[o + 4] = a / l; f[o + 5] = b / l; f[o + 6] = c / l;
        this.u32[o + 11] = 0;
      }
    }
    this.vcount += other.vcount;
    for (let i = 0; i < other.icount; i += 3) this.tri(base + other.idx[i], base + other.idx[i + 1], base + other.idx[i + 2]);
    return this;
  }

  /** Recompute smooth normals for vertices [from..] (welds nothing; shared vertices become smooth). */
  computeNormals(from = 0, ifrom = 0) {
    const f = this.f32, I = this.idx;
    for (let i = from; i < this.vcount; i++) { f[i * 16 + 4] = f[i * 16 + 5] = f[i * 16 + 6] = 0; }
    for (let i = ifrom; i < this.icount; i += 3) {
      const a = I[i] * 16, b = I[i + 1] * 16, c = I[i + 2] * 16;
      const ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2], vx = f[c] - f[a], vy = f[c + 1] - f[a + 1], vz = f[c + 2] - f[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) { f[o + 4] += nx; f[o + 5] += ny; f[o + 6] += nz; }
    }
    for (let i = from; i < this.vcount; i++) {
      const o = i * 16 + 4, l = Math.hypot(f[o], f[o + 1], f[o + 2]) || 1;
      f[o] /= l; f[o + 1] /= l; f[o + 2] /= l;
    }
    return this;
  }

  /** Apply fn(p, i, api) to modify positions of vertices added since `from` (in builder output space). */
  displace(fn, from = 0) {
    const f = this.f32, p = [0, 0, 0], n = [0, 0, 0];
    for (let i = from; i < this.vcount; i++) {
      const o = i * 16; p[0] = f[o]; p[1] = f[o + 1]; p[2] = f[o + 2]; n[0] = f[o + 4]; n[1] = f[o + 5]; n[2] = f[o + 6];
      const r = fn(p, n, i) || p; f[o] = r[0]; f[o + 1] = r[1]; f[o + 2] = r[2];
    }
    return this;
  }

  get triangleCount() { return this.icount / 3; }

  /** Finalize into plain geometry {vertices: ArrayBuffer, indices: Uint32Array, vertexCount, bounds, vmat}. */
  build() {
    const vc = this.vcount;
    const vertices = this.buf.slice(0, vc * VERTEX_STRIDE);
    const indices = this.idx.slice(0, this.icount);
    computeTangents(vertices, indices, vc);
    return { vertices, indices, vertexCount: vc, bounds: computeBounds(vertices, vc), vmat: this.vmat.slice(0, vc) };
  }
}

export function computeBounds(vertices, vc) {
  const f = new Float32Array(vertices);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vc; i++) for (let k = 0; k < 3; k++) { const v = f[i * 16 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  if (!vc) { min.fill(0); max.fill(0); }
  const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  let r2 = 0;
  for (let i = 0; i < vc; i++) { const x = f[i * 16] - center[0], y = f[i * 16 + 1] - center[1], z = f[i * 16 + 2] - center[2]; r2 = Math.max(r2, x * x + y * y + z * z); }
  return { min, max, center, radius: Math.sqrt(r2) };
}

export function computeTangents(vertices, I, vc) {
  const f = new Float32Array(vertices), w = new Uint32Array(vertices);
  const T = new Float32Array(vc * 3), S = new Float32Array(vc);
  for (let i = 0; i < I.length; i += 3) {
    const ia = I[i], ib = I[i + 1], ic = I[i + 2], a = ia * 16, b = ib * 16, c = ic * 16;
    const e1x = f[b] - f[a], e1y = f[b + 1] - f[a + 1], e1z = f[b + 2] - f[a + 2];
    const e2x = f[c] - f[a], e2y = f[c + 1] - f[a + 1], e2z = f[c + 2] - f[a + 2];
    const s1 = f[b + 8] - f[a + 8], t1 = f[b + 9] - f[a + 9], s2 = f[c + 8] - f[a + 8], t2 = f[c + 9] - f[a + 9];
    const det = s1 * t2 - s2 * t1;
    if (Math.abs(det) < 1e-12) continue;
    const r = 1 / det;
    let tx = (t2 * e1x - t1 * e2x) * r, ty = (t2 * e1y - t1 * e2y) * r, tz = (t2 * e1z - t1 * e2z) * r;
    const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    const bx = (s1 * e2x - s2 * e1x) * r, by = (s1 * e2y - s2 * e1y) * r, bz = (s1 * e2z - s2 * e1z) * r;
    // handedness: sign(dot(cross(n,t), b))
    const nx = f[a + 4], ny = f[a + 5], nz = f[a + 6];
    const sg = (ny * tz - nz * ty) * bx + (nz * tx - nx * tz) * by + (nx * ty - ny * tx) * bz < 0 ? -1 : 1;
    T[ia * 3] += tx; T[ia * 3 + 1] += ty; T[ia * 3 + 2] += tz; S[ia] += sg;
    T[ib * 3] += tx; T[ib * 3 + 1] += ty; T[ib * 3 + 2] += tz; S[ib] += sg;
    T[ic * 3] += tx; T[ic * 3 + 1] += ty; T[ic * 3 + 2] += tz; S[ic] += sg;
  }
  for (let i = 0; i < vc; i++) {
    const o = i * 16;
    if (w[o + 11] !== 0) continue;
    const nx = f[o + 4], ny = f[o + 5], nz = f[o + 6];
    let tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
    const d = nx * tx + ny * ty + nz * tz; tx -= nx * d; ty -= ny * d; tz -= nz * d;
    let l = Math.hypot(tx, ty, tz);
    if (l < 1e-6) { if (Math.abs(ny) < 0.99) { tx = nz; ty = 0; tz = -nx; } else { tx = 1; ty = 0; tz = 0; } l = Math.hypot(tx, ty, tz) || 1; }
    w[o + 11] = (s8(tx / l) | (s8(ty / l) << 8) | (s8(tz / l) << 16) | (s8(S[i] < 0 ? -1 : 1) << 24)) >>> 0;
  }
}

/** Ear-clipping triangulation of a simple 2D polygon. Returns flat index array. */
export function triangulate(poly) {
  const n = poly.length, out = [];
  if (n < 3) return out;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  const V = [...Array(n).keys()];
  const cr = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg;
  let guard = 0;
  while (V.length > 3 && guard++ < n * n) {
    let clipped = false;
    for (let i = 0; i < V.length; i++) {
      const ia = V[(i + V.length - 1) % V.length], ib = V[i], ic = V[(i + 1) % V.length];
      const a = poly[ia], b = poly[ib], c = poly[ic];
      if (cr(a, b, c) <= 1e-10) continue;
      let inside = false;
      for (const k of V) {
        if (k === ia || k === ib || k === ic) continue;
        const p = poly[k];
        if (cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0) { inside = true; break; }
      }
      if (inside) continue;
      out.push(ia, ib, ic); V.splice(i, 1); clipped = true; break;
    }
    if (!clipped) break;
  }
  for (let i = 1; i < V.length - 1; i++) out.push(V[0], V[i], V[i + 1]);
  return out;
}

/** Points of a pointed (Gothic) arch outline in 2D, from bottom-left over the apex to bottom-right. */
export function gothicArch(width, height, { pointed = 1.0, seg = 8, sill = true } = {}) {
  // pointed: 1 = equilateral, 0 = round, >1 lancet
  const hw = width / 2;
  const R = hw * (1 + pointed); // radius of each arc
  const cx = -hw + R;           // center of left arc
  const apexA = Math.acos(Math.max(-1, Math.min(1, -cx / R)));
  const rise = Math.sqrt(Math.max(0, R * R - cx * cx));
  const spring = Math.max(0, height - rise);
  const left = [];
  for (let i = 0; i <= seg; i++) { const a = Math.PI + (apexA - Math.PI) * (i / seg); left.push([cx + Math.cos(a) * R, spring + Math.sin(a) * R]); }
  const pts = [];
  if (sill) pts.push([-hw, 0]);
  pts.push(...left);
  for (let i = seg - 1; i >= 0; i--) pts.push([-left[i][0], left[i][1]]);
  if (sill) pts.push([hw, 0]);
  return pts;
}
