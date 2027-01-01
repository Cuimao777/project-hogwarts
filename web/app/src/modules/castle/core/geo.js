// Fast geometry builder for the castle kit. Output matches the engine's 64-byte vertex layout.
// Conventions: front faces CCW, +Y up. Wall-local frames: x right, y up, +z out of the wall.
// UVs are metres. By default they are projected in output space with the gravity frame
//   T = normalize(cross(up, N)), B = cross(N, T)   (u along T, v along B).

export const TAU = Math.PI * 2;

// ---- material / group resolution (installed by materials.js) ----
let resolveMat = () => 0, resolveGroup = () => 0;
export function setResolvers(m, g) { resolveMat = m; resolveGroup = g; }
export const matId = (m) => (typeof m === 'number' ? m : resolveMat(m));
export const groupId = (g) => (g == null ? 0 : typeof g === 'number' ? g : resolveGroup(g));

const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
const s8 = (x) => ((x < -1 ? -127 : x > 1 ? 127 : Math.round(x * 127)) & 255);
export const pack4 = (a, b, c, d) => (u8(a) | (u8(b) << 8) | (u8(c) << 16) | (u8(d) << 24)) >>> 0;
export const TINT_SCALE = 0.8;

// ---- small vector helpers ----
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Stateless hash -> [0,1). Stable across LODs. */
export function hash(a, b = 0, c = 0) {
  let h = Math.imul((a * 1000) | 0, 0x27d4eb2d) ^ Math.imul((b * 1000) | 0, 0x165667b1) ^ Math.imul((c * 1000) | 0, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Gravity tangent frame for a normal. */
export function gravityFrame(nx, ny, nz, out = [0, 0, 0, 0, 0, 0]) {
  let tx, ty = 0, tz;
  const l = Math.sqrt(nx * nx + nz * nz);
  if (l > 0.08) { tx = nz / l; tz = -nx / l; } else { tx = 1; tz = 0; const d = nx; tx -= nx * d; ty = -ny * d; tz = -nz * d; const k = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= k; ty /= k; tz /= k; }
  out[0] = tx; out[1] = ty; out[2] = tz;
  out[3] = ny * tz - nz * ty; out[4] = nz * tx - nx * tz; out[5] = nx * ty - ny * tx;
  return out;
}
const FR = [0, 0, 0, 0, 0, 0];
const packT = (x, y, z, w) => (s8(x) | (s8(y) << 8) | (s8(z) << 16) | (s8(w) << 24)) >>> 0;

export class Geo {
  constructor(cap = 4096, lod = 0) {
    this.lod = lod;
    this.nv = 0; this.ni = 0;
    this._alloc(cap);
    this.I = new Uint32Array(cap * 3);
    // transform: columns X(0..2) Y(3..5) Z(6..8) T(9..11)
    this.M = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
    this.stack = [];
    this.flip = false;
    this.m = 0; this.grp = 0;
    this._t = [1, 1, 1]; this._soot = 0;
    this._ao = 1; this._grime = 0; this._wear = 0; this._damp = 0;
    this.u0 = 0; this.u1 = 0;
    this.uo = 0; this.vo = 0; // uv offset for auto projection
    this.raw = false; // raw colour mode (no tint scaling)
    this._packC(); this._packE();
    this.tan = 0;
    this.penStack = [];
  }
  _alloc(cap) {
    const b = new ArrayBuffer(cap * 64);
    if (this.buf) new Uint32Array(b).set(this.U.subarray(0, this.nv * 16));
    this.buf = b; this.F = new Float32Array(b); this.U = new Uint32Array(b); this.cap = cap;
  }
  get tris() { return this.ni / 3; }

  // ---------------- pen ----------------
  mat(m) { this.m = typeof m === 'number' ? m : resolveMat(m); return this; }
  group(g) { this.grp = groupId(g); return this; }
  _packC() { const k = this.raw ? 1 : TINT_SCALE, t = this._t; this.col = pack4(t[0] * k, t[1] * k, t[2] * k, 1 - this._soot); return this; }
  _packE() { this.ext = pack4(this._ao, this._grime, this._wear, this._damp); return this; }
  tint(r, g = r, b = r) { if (Array.isArray(r)) { this._t[0] = r[0]; this._t[1] = r[1]; this._t[2] = r[2]; } else { this._t[0] = r; this._t[1] = g; this._t[2] = b; } return this._packC(); }
  soot(v) { this._soot = v; return this._packC(); }
  ao(v) { this._ao = v; this.ext = ((this.ext & 0xffffff00) | u8(v)) >>> 0; return this; }
  grime(v) { this._grime = v; return this._packE(); }
  wear(v) { this._wear = v; return this._packE(); }
  damp(v) { this._damp = v; return this._packE(); }
  extra(ao = 1, grime = 0, wear = 0, damp = 0) { this._ao = ao; this._grime = grime; this._wear = wear; this._damp = damp; return this._packE(); }
  user(a = 0, b = 0) { this.u0 = a; this.u1 = b; return this; }
  uvOff(u = 0, v = 0) { this.uo = u; this.vo = v; return this; }
  save() { this.penStack.push([this.m, this.grp, this._t.slice(), this._soot, this._ao, this._grime, this._wear, this._damp, this.u0, this.u1, this.uo, this.vo]); return this; }
  restore() { const s = this.penStack.pop(); if (!s) return this; [this.m, this.grp, this._t, this._soot, this._ao, this._grime, this._wear, this._damp, this.u0, this.u1, this.uo, this.vo] = s; this._packC(); return this._packE(); }
  reset() { this.grp = 0; this._soot = 0; this.u0 = this.u1 = 0; this.uo = this.vo = 0; this.tint(1); return this.extra(); }

  // ---------------- transforms ----------------
  push() { this.stack.push(this.M.slice(), this.flip); return this; }
  pop() { this.flip = this.stack.pop(); this.M.set(this.stack.pop()); return this; }
  resetM() { this.M.set([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]); this.flip = false; this.stack.length = 0; return this; }
  /** Multiply current transform by basis (X,Y,Z axes) and origin. */
  apply(xx, xy, xz, yx, yy, yz, zx, zy, zz, tx, ty, tz) {
    const M = this.M, a = M[0], b = M[1], c = M[2], d = M[3], e = M[4], f = M[5], g = M[6], h = M[7], i = M[8];
    M[9] += a * tx + d * ty + g * tz; M[10] += b * tx + e * ty + h * tz; M[11] += c * tx + f * ty + i * tz;
    M[0] = a * xx + d * xy + g * xz; M[1] = b * xx + e * xy + h * xz; M[2] = c * xx + f * xy + i * xz;
    M[3] = a * yx + d * yy + g * yz; M[4] = b * yx + e * yy + h * yz; M[5] = c * yx + f * yy + i * yz;
    M[6] = a * zx + d * zy + g * zz; M[7] = b * zx + e * zy + h * zz; M[8] = c * zx + f * zy + i * zz;
    const det = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[3] * (M[1] * M[8] - M[2] * M[7]) + M[6] * (M[1] * M[5] - M[2] * M[4]);
    this.flip = det < 0;
    return this;
  }
  move(x, y, z) { const M = this.M; M[9] += M[0] * x + M[3] * y + M[6] * z; M[10] += M[1] * x + M[4] * y + M[7] * z; M[11] += M[2] * x + M[5] * y + M[8] * z; return this; }
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return this.apply(c, 0, -s, 0, 1, 0, s, 0, c, 0, 0, 0); }
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return this.apply(1, 0, 0, 0, c, s, 0, -s, c, 0, 0, 0); }
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return this.apply(c, s, 0, -s, c, 0, 0, 0, 1, 0, 0, 0); }
  scale(x, y = x, z = x) { return this.apply(x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0); }
  /** push + translate + yaw */
  at(x, y, z, yaw = 0) { this.push(); this.move(x, y, z); if (yaw) this.rotY(yaw); return this; }
  /** push a wall frame at (x,y,z) whose +Z faces horizontal direction (nx,nz). */
  wall(x, y, z, nx, nz) { this.push(); return this.apply(nz, 0, -nx, 0, 1, 0, nx, 0, nz, x, y, z); }
  /** push an arbitrary frame */
  frame(o, X, Y, Z) { this.push(); return this.apply(X[0], X[1], X[2], Y[0], Y[1], Y[2], Z[0], Z[1], Z[2], o[0], o[1], o[2]); }
  /** push a frame whose +Y runs from a to b. Returns length. */
  along(a, b, hint) {
    const d = sub(b, a), l = len(d) || 1e-6, Y = mul(d, 1 / l);
    let h = hint || (Math.abs(Y[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1]);
    let X = cross(Y, h); if (len(X) < 1e-5) X = cross(Y, [1, 0, 0]);
    X = norm(X); const Z = cross(X, Y);
    this.frame(a, X, Y, Z); return l;
  }
  /** local -> output */
  tp(x, y, z) { const M = this.M; return [M[0] * x + M[3] * y + M[6] * z + M[9], M[1] * x + M[4] * y + M[7] * z + M[10], M[2] * x + M[5] * y + M[8] * z + M[11]]; }
  td(x, y, z) { const M = this.M; return norm([M[0] * x + M[3] * y + M[6] * z, M[1] * x + M[4] * y + M[7] * z, M[2] * x + M[5] * y + M[8] * z]); }
  yaw() { return Math.atan2(this.M[6], this.M[8]); }
  /** column-major mat4 of the current transform */
  mat4() { const M = this.M; return new Float32Array([M[0], M[1], M[2], 0, M[3], M[4], M[5], 0, M[6], M[7], M[8], 0, M[9], M[10], M[11], 1]); }

  // ---------------- low level ----------------
  /** Raw vertex in output space. */
  vraw(x, y, z, nx, ny, nz, u, v) {
    if (this.nv >= this.cap) this._alloc(this.cap * 2);
    const i = this.nv++, o = i << 4, F = this.F, U = this.U;
    F[o] = x; F[o + 1] = y; F[o + 2] = z; U[o + 3] = ((this.m & 0xffff) | (this.grp << 16)) >>> 0;
    F[o + 4] = nx; F[o + 5] = ny; F[o + 6] = nz; U[o + 7] = this.ext;
    F[o + 8] = u; F[o + 9] = v; U[o + 10] = this.col; U[o + 11] = this.tan; U[o + 12] = 0; U[o + 13] = 0;
    F[o + 14] = this.u0; F[o + 15] = this.u1;
    return i;
  }
  /** Vertex in local space. If u is undefined, auto-project. */
  v(x, y, z, nx, ny, nz, u, v) {
    const M = this.M;
    const X = M[0] * x + M[3] * y + M[6] * z + M[9], Y = M[1] * x + M[4] * y + M[7] * z + M[10], Z = M[2] * x + M[5] * y + M[8] * z + M[11];
    let a = M[0] * nx + M[3] * ny + M[6] * nz, b = M[1] * nx + M[4] * ny + M[7] * nz, c = M[2] * nx + M[5] * ny + M[8] * nz;
    const l = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); a *= l; b *= l; c *= l;
    if (u === undefined) {
      gravityFrame(a, b, c, FR);
      u = X * FR[0] + Y * FR[1] + Z * FR[2] + this.uo; v = X * FR[3] + Y * FR[4] + Z * FR[5] + this.vo;
    }
    return this.vraw(X, Y, Z, a, b, c, u, v);
  }
  /** Set explicit tangent (local space) for following vertices; call tan(null) to clear. */
  tangent(x, y, z, w = 1) {
    if (x === null) { this.tan = 0; return this; }
    const t = this.td(x, y, z); this.tan = packT(t[0], t[1], t[2], this.flip ? -w : w); return this;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.I.length) { const n = new Uint32Array(this.I.length * 2); n.set(this.I); this.I = n; }
    const I = this.I, k = this.ni; I[k] = a;
    if (this.flip) { I[k + 1] = c; I[k + 2] = b; } else { I[k + 1] = b; I[k + 2] = c; }
    this.ni = k + 3;
  }
  qi(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // ---------------- faces ----------------
  /** Flat quad, auto uv projected with the face normal. */
  quad(p0, p1, p2, p3) {
    let ux = p2[0] - p0[0], uy = p2[1] - p0[1], uz = p2[2] - p0[2], vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-10) return this;
    nx /= l; ny /= l; nz /= l;
    const i = this.v(p0[0], p0[1], p0[2], nx, ny, nz);
    this.v(p1[0], p1[1], p1[2], nx, ny, nz); this.v(p2[0], p2[1], p2[2], nx, ny, nz); this.v(p3[0], p3[1], p3[2], nx, ny, nz);
    this.qi(i, i + 1, i + 2, i + 3); return this;
  }
  /** Quad with explicit uvs [[u,v]x4]; computes tangent. */
  quadUV(p0, p1, p2, p3, t0, t1, t2, t3) {
    const e1 = sub(p1, p0), e2 = sub(p3, p0);
    let n = cross(sub(p2, p0), sub(p3, p1)); const l = len(n); if (l < 1e-10) return this; n = mul(n, 1 / l);
    this._tanFrom(e1, e2, n, t1[0] - t0[0], t1[1] - t0[1], t3[0] - t0[0], t3[1] - t0[1]);
    const i = this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], t0[0], t0[1]);
    this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], t1[0], t1[1]); this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], t2[0], t2[1]); this.v(p3[0], p3[1], p3[2], n[0], n[1], n[2], t3[0], t3[1]);
    this.tan = 0; this.qi(i, i + 1, i + 2, i + 3); return this;
  }
  _tanFrom(e1, e2, n, s1, t1, s2, t2) {
    const det = s1 * t2 - s2 * t1; if (Math.abs(det) < 1e-12) { this.tan = 0; return; }
    const r = 1 / det;
    const T = [(t2 * e1[0] - t1 * e2[0]) * r, (t2 * e1[1] - t1 * e2[1]) * r, (t2 * e1[2] - t1 * e2[2]) * r];
    const B = [(s1 * e2[0] - s2 * e1[0]) * r, (s1 * e2[1] - s2 * e1[1]) * r, (s1 * e2[2] - s2 * e1[2]) * r];
    this.tangent(T[0], T[1], T[2], dot(cross(n, T), B) < 0 ? -1 : 1);
  }
  triangle(p0, p1, p2) {
    const n = cross(sub(p1, p0), sub(p2, p0)); const l = len(n); if (l < 1e-10) return this;
    const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l;
    const i = this.v(p0[0], p0[1], p0[2], nx, ny, nz); this.v(p1[0], p1[1], p1[2], nx, ny, nz); this.v(p2[0], p2[1], p2[2], nx, ny, nz);
    this.tri(i, i + 1, i + 2); return this;
  }
  /** Convex planar polygon (3D points, CCW). */
  poly(pts) {
    if (pts.length < 3) return this;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-10) return this; nx /= l; ny /= l; nz /= l;
    const base = this.nv;
    for (const p of pts) this.v(p[0], p[1], p[2], nx, ny, nz);
    for (let i = 1; i < pts.length - 1; i++) this.tri(base, base + i, base + i + 1);
    return this;
  }
  /** Axis-aligned (in local frame) rectangle in the XY plane facing +Z (or -Z if back). */
  rect(x0, y0, x1, y1, z = 0, back = false) {
    if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5) return this;
    const s = back ? -1 : 1;
    const i = this.v(x0, y0, z, 0, 0, s); this.v(x1, y0, z, 0, 0, s); this.v(x1, y1, z, 0, 0, s); this.v(x0, y1, z, 0, 0, s);
    if (back) this.qi(i, i + 3, i + 2, i + 1); else this.qi(i, i + 1, i + 2, i + 3);
    return this;
  }
  /** Horizontal rectangle facing up (or down). */
  floor(x0, z0, x1, z1, y, down = false) {
    const s = down ? -1 : 1;
    const i = this.v(x0, y, z1, 0, s, 0); this.v(x1, y, z1, 0, s, 0); this.v(x1, y, z0, 0, s, 0); this.v(x0, y, z0, 0, s, 0);
    if (down) this.qi(i, i + 3, i + 2, i + 1); else this.qi(i, i + 1, i + 2, i + 3);
    return this;
  }
  /** Fill a simple 2D polygon in local XY at depth z. */
  fill(pts, z = 0, back = false, uvf = null) {
    const T = triangulate(pts); const s = back ? -1 : 1, base = this.nv;
    for (const p of pts) { if (uvf) { const t = uvf(p[0], p[1]); this.v(p[0], p[1], z, 0, 0, s, t[0], t[1]); } else this.v(p[0], p[1], z, 0, 0, s); }
    for (let i = 0; i < T.length; i += 3) {
      const a = pts[T[i]], b = pts[T[i + 1]], c = pts[T[i + 2]];
      const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      if (ccw !== back) this.tri(base + T[i], base + T[i + 1], base + T[i + 2]); else this.tri(base + T[i], base + T[i + 2], base + T[i + 1]);
    }
    return this;
  }

  // ---------------- solids ----------------
  /** Box from min/max. skip: string of faces to omit ('x','X','y','Y','z','Z'). */
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    if (x1 < x0) { const t = x0; x0 = x1; x1 = t; } if (y1 < y0) { const t = y0; y0 = y1; y1 = t; } if (z1 < z0) { const t = z0; z0 = z1; z1 = t; }
    let i;
    if (!skip.includes('Z')) { i = this.v(x0, y0, z1, 0, 0, 1); this.v(x1, y0, z1, 0, 0, 1); this.v(x1, y1, z1, 0, 0, 1); this.v(x0, y1, z1, 0, 0, 1); this.qi(i, i + 1, i + 2, i + 3); }
    if (!skip.includes('z')) { i = this.v(x1, y0, z0, 0, 0, -1); this.v(x0, y0, z0, 0, 0, -1); this.v(x0, y1, z0, 0, 0, -1); this.v(x1, y1, z0, 0, 0, -1); this.qi(i, i + 1, i + 2, i + 3); }
    if (!skip.includes('X')) { i = this.v(x1, y0, z1, 1, 0, 0); this.v(x1, y0, z0, 1, 0, 0); this.v(x1, y1, z0, 1, 0, 0); this.v(x1, y1, z1, 1, 0, 0); this.qi(i, i + 1, i + 2, i + 3); }
    if (!skip.includes('x')) { i = this.v(x0, y0, z0, -1, 0, 0); this.v(x0, y0, z1, -1, 0, 0); this.v(x0, y1, z1, -1, 0, 0); this.v(x0, y1, z0, -1, 0, 0); this.qi(i, i + 1, i + 2, i + 3); }
    if (!skip.includes('Y')) { i = this.v(x0, y1, z1, 0, 1, 0); this.v(x1, y1, z1, 0, 1, 0); this.v(x1, y1, z0, 0, 1, 0); this.v(x0, y1, z0, 0, 1, 0); this.qi(i, i + 1, i + 2, i + 3); }
    if (!skip.includes('y')) { i = this.v(x0, y0, z0, 0, -1, 0); this.v(x1, y0, z0, 0, -1, 0); this.v(x1, y0, z1, 0, -1, 0); this.v(x0, y0, z1, 0, -1, 0); this.qi(i, i + 1, i + 2, i + 3); }
    return this;
  }
  /** Box centred in x,z with base at y. */
  block(cx, y, cz, sx, sy, sz, skip = '') { return this.box(cx - sx / 2, y, cz - sz / 2, cx + sx / 2, y + sy, cz + sz / 2, skip); }
  /** Chamfered box. Falls back to a plain box at lod>0 or tiny sizes. */
  cbox(x0, y0, z0, x1, y1, z1, c = 0.03, skip = '') {
    if (x1 < x0) { const t = x0; x0 = x1; x1 = t; } if (y1 < y0) { const t = y0; y0 = y1; y1 = t; } if (z1 < z0) { const t = z0; z0 = z1; z1 = t; }
    c = Math.min(c, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.3);
    if (this.lod > 0 || c < 0.004) return this.box(x0, y0, z0, x1, y1, z1, skip);
    const lo = [x0, y0, z0], hi = [x1, y1, z1], K = ['x', 'X', 'y', 'Y', 'z', 'Z'];
    const sk = (ax, s) => skip.includes(K[ax * 2 + (s > 0 ? 1 : 0)]);
    const ins = (ax, s) => (sk(ax, s) ? 0 : c);
    const P = (sx, sy, sz, ax) => { // corner point inset on all axes except ax
      const s = [sx, sy, sz], p = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const e = s[k] > 0 ? hi[k] : lo[k]; p[k] = k === ax ? e : e - s[k] * ins(k, s[k]); }
      return p;
    };
    const w0 = this._wear;
    // faces
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (sk(ax, s)) continue;
      const a = (ax + 1) % 3, b = (ax + 2) % 3;
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const t = [0, 0, 0]; t[ax] = s; t[a] = i; t[b] = j; return P(t[0], t[1], t[2], ax); });
      if (s > 0) this.quad(q[0], q[1], q[2], q[3]); else this.quad(q[3], q[2], q[1], q[0]);
    }
    this.wear(Math.min(1, w0 + 0.6));
    for (let ax = 0; ax < 3; ax++) {
      const a = (ax + 1) % 3, b = (ax + 2) % 3;
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        if (sk(a, i) || sk(b, j)) continue;
        const mk = (k, f) => { const t = [0, 0, 0]; t[ax] = k; t[a] = i; t[b] = j; return P(t[0], t[1], t[2], f); };
        const q = [mk(-1, a), mk(-1, b), mk(1, b), mk(1, a)];
        if (i * j > 0) this.quad(q[0], q[1], q[2], q[3]); else this.quad(q[3], q[2], q[1], q[0]);
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (sk(0, sx) || sk(1, sy) || sk(2, sz)) continue;
      const A = P(sx, sy, sz, 0), B = P(sx, sy, sz, 1), C = P(sx, sy, sz, 2);
      if (sx * sy * sz > 0) this.triangle(A, B, C); else this.triangle(A, C, B);
    }
    this.wear(w0);
    return this;
  }
  cblock(cx, y, cz, sx, sy, sz, c = 0.03, skip = '') { return this.cbox(cx - sx / 2, y, cz - sz / 2, cx + sx / 2, y + sy, cz + sz / 2, c, skip); }
  /** Beam between two points. */
  beam(a, b, w, h = w, o) {
    const l = this.along(a, b, o?.hint);
    if (o?.c) this.cbox(-w / 2, 0, -h / 2, w / 2, l, h / 2, o.c, o.skip || ''); else this.box(-w / 2, 0, -h / 2, w / 2, l, h / 2, o?.skip || '');
    return this.pop();
  }
  /** Frustum box: bottom rect (w0,d0) at y0 to top rect (w1,d1) at y1, centred at cx,cz (top offset oz). */
  taper(cx, cz, y0, y1, w0, d0, w1, d1, oz = 0, ox = 0, caps = 'Y') {
    const A = [cx - w0 / 2, y0, cz + d0 / 2], B = [cx + w0 / 2, y0, cz + d0 / 2], C = [cx + w0 / 2, y0, cz - d0 / 2], D = [cx - w0 / 2, y0, cz - d0 / 2];
    const tx = cx + ox, tz = cz + oz;
    if (w1 < 1e-4 && d1 < 1e-4) { const T = [tx, y1, tz]; this.triangle(A, B, T); this.triangle(B, C, T); this.triangle(C, D, T); this.triangle(D, A, T); }
    else {
      const a = [tx - w1 / 2, y1, tz + d1 / 2], b = [tx + w1 / 2, y1, tz + d1 / 2], c = [tx + w1 / 2, y1, tz - d1 / 2], d = [tx - w1 / 2, y1, tz - d1 / 2];
      this.quad(A, B, b, a); this.quad(B, C, c, b); this.quad(C, D, d, c); this.quad(D, A, a, d);
      if (caps.includes('Y')) this.quad(a, b, c, d);
    }
    if (caps.includes('y')) this.quad(D, C, B, A);
    return this;
  }

  /**
   * Extrude a 2D polygon in local XY from z0 to z1. o: {front=true, back=false, sides=true, smooth}
   */
  slab(pts, z0, z1, o = {}) {
    const P = area2(pts) < 0 ? pts.slice().reverse() : pts; // CCW
    if (o.front !== false) this.fill(P, z1);
    if (o.back) this.fill(P, z0, true);
    if (o.sides !== false) {
      const n = P.length;
      if (o.smooth) {
        const N = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
        const base = this.nv;
        for (let i = 0; i <= n; i++) { const p = P[i % n], q = N[i % n]; this.v(p[0], p[1], z0, q[0], q[1], 0); this.v(p[0], p[1], z1, q[0], q[1], 0); }
        for (let i = 0; i < n; i++) { const a = base + i * 2; this.qi(a, a + 2, a + 3, a + 1); }
      } else for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n];
        if (o.skipSide && o.skipSide(a, b)) continue;
        this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
      }
    }
    return this;
  }
  /** Extrude a side profile [[z,y],...] along X from x0 to x1 (e.g. corbels, buttresses). */
  slabX(pts, x0, x1, o = {}) {
    // map: profile (z,y) -> local frame where X'= -z? Build via frame: X' = +z? Use X'=(-z) so that Z'=+x keeps handedness.
    // frame: X' = (0,0,-1), Y'=(0,1,0), Z'=(1,0,0). Then slab z' = x.
    this.frame([0, 0, 0], [0, 0, -1], [0, 1, 0], [1, 0, 0]);
    this.slab(pts.map((p) => [-p[0], p[1]]), x0, x1, { back: true, ...o });
    return this.pop();
  }
  /** Vertical prism from a plan polygon [[x,z],...]. */
  prism(pts, y0, y1, o = {}) {
    this.frame([0, 0, 0], [1, 0, 0], [0, 0, -1], [0, 1, 0]);
    this.slab(pts.map((p) => [p[0], -p[1]]), y0, y1, { front: o.top !== false, back: !!o.bottom, smooth: o.smooth, skipSide: o.skipSide });
    return this.pop();
  }

  /**
   * Lathe around local Y. prof = [[r,y],...] bottom->top. Angle 0 at +Z, increasing toward +X (CCW from above).
   * o: {seg, x,y,z, a0, a1, flat, crease(deg), inward, uv:'arc'|'y', onRing(i,p)}
   */
  lathe(prof, o = {}) {
    const seg = o.seg || 16, a0 = o.a0 || 0, a1 = o.a1 ?? a0 + TAU, cx = o.x || 0, cy = o.y || 0, cz = o.z || 0;
    const sg = o.inward ? -1 : 1, n = prof.length;
    let maxR = 0.01; for (const p of prof) if (p[0] > maxR) maxR = p[0];
    const circ = (o.uvR || maxR);
    const SN = [], acc = [o.v0 || 0];
    for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy); SN.push(l < 1e-9 ? null : [dy / l, -dr / l]); acc.push(acc[i] + l); }
    const cr = Math.cos(((o.crease ?? 40) * Math.PI) / 180);
    const vn = (i, s) => { const a = SN[s], b = SN[s === i ? i - 1 : i]; if (!b || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    const cs = [], sn = [];
    for (let s = 0; s <= seg; s++) { const a = a0 + ((a1 - a0) * s) / seg; sn.push(Math.sin(a)); cs.push(Math.cos(a)); }
    const useY = o.uv === 'y';
    const yOff = useY ? this.M[10] + cy : 0;
    for (let i = 0; i < n - 1; i++) {
      if (!SN[i]) continue;
      const r0 = prof[i][0], y0 = prof[i][1], r1 = prof[i + 1][0], y1 = prof[i + 1][1];
      const v0 = useY ? y0 + yOff : acc[i], v1 = useY ? y1 + yOff : acc[i + 1];
      if (o.flat) {
        for (let s = 0; s < seg; s++) {
          const p0 = [cx + sn[s] * r0, cy + y0, cz + cs[s] * r0], p1 = [cx + sn[s + 1] * r0, cy + y0, cz + cs[s + 1] * r0], p2 = [cx + sn[s + 1] * r1, cy + y1, cz + cs[s + 1] * r1], p3 = [cx + sn[s] * r1, cy + y1, cz + cs[s] * r1];
          if (o.onRing) o.onRing(this, i, prof[i]);
          if (o.faceUV) {
            const w0 = 2 * r0 * Math.sin((a1 - a0) / seg / 2), w1 = 2 * r1 * Math.sin((a1 - a0) / seg / 2), uc = s * 7.31 + (o.u0 || 0);
            const sl = Math.hypot((r0 - r1) * Math.cos((a1 - a0) / seg / 2), y1 - y0);
            const vv0 = acc[i], vv1 = vv0 + sl;
            if (sg > 0) this.quadUV(p0, p1, p2, p3, [uc - w0 / 2, vv0], [uc + w0 / 2, vv0], [uc + w1 / 2, vv1], [uc - w1 / 2, vv1]);
            else this.quadUV(p1, p0, p3, p2, [uc - w0 / 2, vv0], [uc + w0 / 2, vv0], [uc + w1 / 2, vv1], [uc - w1 / 2, vv1]);
            continue;
          }
          if (sg > 0) { if (r1 < 1e-6) this.triangle(p0, p1, p2); else if (r0 < 1e-6) this.triangle(p0, p2, p3); else this.quad(p0, p1, p2, p3); }
          else { if (r1 < 1e-6) this.triangle(p1, p0, p2); else if (r0 < 1e-6) this.triangle(p0, p3, p2); else this.quad(p1, p0, p3, p2); }
        }
        continue;
      }
      const n0 = vn(i, i), n1 = vn(i + 1, i), base = this.nv;
      const horiz = Math.abs(SN[i][1]) > 0.97;
      for (let s = 0; s <= seg; s++) {
        const u = ((a1 - a0) * s / seg + a0) * circ * sg + (o.u0 || 0) + this.uo;
        if (o.onRing) o.onRing(this, i, prof[i]);
        if (horiz) this.v(cx + sn[s] * r0, cy + y0, cz + cs[s] * r0, sn[s] * n0[0] * sg, n0[1] * sg, cs[s] * n0[0] * sg);
        else this.v(cx + sn[s] * r0, cy + y0, cz + cs[s] * r0, sn[s] * n0[0] * sg, n0[1] * sg, cs[s] * n0[0] * sg, u, v0);
        if (o.onRing) o.onRing(this, i + 1, prof[i + 1]);
        if (horiz) this.v(cx + sn[s] * r1, cy + y1, cz + cs[s] * r1, sn[s] * n1[0] * sg, n1[1] * sg, cs[s] * n1[0] * sg);
        else this.v(cx + sn[s] * r1, cy + y1, cz + cs[s] * r1, sn[s] * n1[0] * sg, n1[1] * sg, cs[s] * n1[0] * sg, u, v1);
      }
      for (let s = 0; s < seg; s++) {
        const a = base + s * 2, b = a + 2;
        if (sg > 0) { if (r0 > 1e-6) this.tri(a, b, b + 1); if (r1 > 1e-6) this.tri(a, b + 1, a + 1); }
        else { if (r0 > 1e-6) this.tri(a, b + 1, b); if (r1 > 1e-6) this.tri(a, a + 1, b + 1); }
      }
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg = 12, o = {}) {
    const p = []; if (o.bottom) p.push([0, 0]); p.push([r0, 0], [r1, h]); if (o.top !== false && r1 > 1e-5) p.push([0, h]);
    return this.lathe(p, { seg, x, y, z, crease: 30, ...o });
  }
  cone(x, y, z, r, h, seg = 12, o = {}) { return this.lathe([[r, 0], [0, h]], { seg, x, y, z, ...o }); }
  ball(x, y, z, r, seg = 10, sy = 1) {
    const rings = Math.max(3, seg >> 1), p = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (Math.PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * r * sy]); }
    return this.lathe(p, { seg, x, y, z, crease: 89 });
  }
  /** Ellipsoid. */
  blob(x, y, z, rx, ry, rz, seg = 10) { this.push().move(x, y, z).scale(rx, ry, rz); this.ball(0, 0, 0, 1, seg); return this.pop(); }
  /** Disc in local XY facing +Z. */
  disc(cx, cy, z, r, seg = 16, back = false) {
    const s = back ? -1 : 1, c = this.v(cx, cy, z, 0, 0, s);
    for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU; this.v(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, 0, 0, s); }
    for (let i = 0; i < seg; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % seg); if (back) this.tri(c, b, a); else this.tri(c, a, b); }
    return this;
  }

  /** Tube along a 3D polyline. r: number | fn(t). */
  tube(path, r, seg = 6, o = {}) {
    const n = path.length; if (n < 2) return this;
    const R = typeof r === 'function' ? r : () => r;
    let T = norm(sub(path[1], path[0]));
    let N = norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    let total = 0; for (let i = 1; i < n; i++) total += dist(path[i], path[i - 1]);
    let acc = 0; const base = this.nv;
    for (let i = 0; i < n; i++) {
      if (i) acc += dist(path[i], path[i - 1]);
      T = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
      N = norm(mad(N, T, -dot(N, T)));
      const B = cross(T, N), t = total ? acc / total : 0, rr = R(t), p = path[i];
      if (o.onRing) o.onRing(this, t, i);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, c = Math.cos(a), q = Math.sin(a);
        const dx = N[0] * c + B[0] * q, dy = N[1] * c + B[1] * q, dz = N[2] * c + B[2] * q;
        this.v(p[0] + dx * rr, p[1] + dy * rr, p[2] + dz * rr, dx, dy, dz, (s / seg) * 0.5, acc);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * (seg + 1) + s, b = a + seg + 1; this.qi(a, a + 1, b + 1, b); }
    if (o.cap) {
      const p = path[n - 1], rr = R(1);
      if (rr > 1e-4) { const c = this.v(p[0] + T[0] * rr * 0.5, p[1] + T[1] * rr * 0.5, p[2] + T[2] * rr * 0.5, T[0], T[1], T[2]); const b = base + (n - 1) * (seg + 1); for (let s = 0; s < seg; s++) this.tri(b + s, b + s + 1, c); }
    }
    return this;
  }

  /** Parametric grid. fn(u,v,i,j)->[x,y,z]. Front = cross(du,dv). o:{flip, wrapU, uv(u,v,p), onV(g,u,v,p), skip(i,j)} */
  grid(nu, nv, fn, o = {}) {
    const W = nu + 1, H = nv + 1, P = new Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) P[j * W + i] = fn(i / nu, j / nv, i, j);
    const base = this.nv, sg = o.flip ? -1 : 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = P[j * W + i];
      let il = i - 1, ir = i + 1;
      if (o.wrapU) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { if (il < 0) il = 0; if (ir > nu) ir = nu; }
      const A = P[j * W + il], B = P[j * W + ir], C = P[Math.max(0, j - 1) * W + i], D = P[Math.min(nv, j + 1) * W + i];
      let n = cross(sub(B, A), sub(D, C));
      if (len(n) < 1e-9) { const jj = j === 0 ? 1 : j - 1; n = cross(sub(P[jj * W + ir], P[jj * W + il]), sub(D, C)); }
      n = norm(n);
      if (o.onV) o.onV(this, i / nu, j / nv, p, i, j);
      if (o.uv) { const t = o.uv(i / nu, j / nv, p, i, j); this.v(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg, t[0], t[1]); }
      else this.v(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip(i, j)) continue;
      const a = base + j * W + i;
      if (o.flip) this.qi(a, a + W, a + W + 1, a + 1); else this.qi(a, a + 1, a + W + 1, a + W);
    }
    return this;
  }

  /**
   * Sweep a 2D profile along a 2D path in local XY.
   * path: [[x,y],...]. prof: [[d,z],...] where d is offset to the LEFT of travel and z is depth.
   * For an outward-facing surface, order prof so that travelling along prof keeps the solid on the right
   * when viewed with d to the right and z up? Concretely: for a clockwise arch path (left jamb up, over, right jamb down)
   * left-of-travel points outward; list prof from inner/deep to outer/shallow... see sweep notes in arch.js.
   * o: {closed, crease, caps, miter}
   */
  sweep(path, prof, o = {}) {
    const n = path.length, m = prof.length; if (n < 2 || m < 2) return this;
    const closed = !!o.closed;
    // per-vertex left normals with mitre
    const NX = new Float64Array(n), NY = new Float64Array(n), S = new Float64Array(n);
    const dir = (i, j) => { const dx = path[j][0] - path[i][0], dy = path[j][1] - path[i][1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    for (let i = 0; i < n; i++) {
      const ip = i > 0 ? i - 1 : closed ? n - 1 : -1, inx = i < n - 1 ? i + 1 : closed ? 0 : -1;
      const a = ip >= 0 ? dir(ip, i) : null, b = inx >= 0 ? dir(i, inx) : null;
      let tx, ty, k = 1;
      if (a && b) { tx = a[0] + b[0]; ty = a[1] + b[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; k = 1 / Math.max(0.35, tx * a[0] + ty * a[1]); }
      else { const d = a || b; tx = d[0]; ty = d[1]; }
      NX[i] = -ty * k; NY[i] = tx * k;
      if (i) S[i] = S[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    }
    // profile segment normals: travelling +d with z up, outward normal = (-dz, dd) i.e. left of profile travel
    const PN = [], PA = [0];
    for (let j = 0; j < m - 1; j++) { const dd = prof[j + 1][0] - prof[j][0], dz = prof[j + 1][1] - prof[j][1], l = Math.hypot(dd, dz) || 1; PN.push([-dz / l, dd / l]); PA.push(PA[j] + l); }
    const cr = Math.cos(((o.crease ?? 50) * Math.PI) / 180);
    const pn = (j, s) => { const a = PN[s], b = PN[s === j ? j - 1 : j]; if (!b || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const cnt = closed ? n + 1 : n, total = closed ? S[n - 1] + Math.hypot(path[0][0] - path[n - 1][0], path[0][1] - path[n - 1][1]) : S[n - 1];
    const ao0 = this._ao;
    for (let j = 0; j < m - 1; j++) {
      const A = prof[j], B = prof[j + 1], na = pn(j, j), nb = pn(j + 1, j), base = this.nv;
      const aoA = A[2] ?? 1, aoB = B[2] ?? 1;
      for (let ii = 0; ii < cnt; ii++) {
        const i = ii % n, p = path[i], s = ii === n ? total : S[i];
        let nx = NX[i], ny = NY[i]; const l = Math.hypot(nx, ny) || 1, ux = nx / l, uy = ny / l;
        if (aoA !== 1 || aoB !== 1) this.ao(ao0 * aoA);
        this.v(p[0] + nx * A[0], p[1] + ny * A[0], A[1], ux * na[0], uy * na[0], na[1], s + this.uo, PA[j] + this.vo);
        if (aoA !== 1 || aoB !== 1) this.ao(ao0 * aoB);
        this.v(p[0] + nx * B[0], p[1] + ny * B[0], B[1], ux * nb[0], uy * nb[0], nb[1], s + this.uo, PA[j + 1] + this.vo);
      }
      for (let ii = 0; ii < cnt - 1; ii++) { const a = base + ii * 2; this.qi(a, a + 2, a + 3, a + 1); }
    }
    if (this._ao !== ao0) this.ao(ao0);
    if (o.caps && !closed) {
      for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
        const p = path[i], pts = prof.map((q) => [p[0] + NX[i] * q[0], p[1] + NY[i] * q[0], q[1]]);
        this.poly(sg > 0 ? pts.slice().reverse() : pts);
      }
    }
    return this;
  }

  /**
   * Sweep a horizontal moulding along a plan path [[x,z],...].
   * prof: [[out,y],...] listed bottom to top; `out` points to the RIGHT of travel when seen from above
   * (i.e. travelling +X, out = +Z). o:{closed, caps, crease}
   */
  run(path, prof, o = {}) {
    const n = path.length, m = prof.length; if (n < 2 || m < 2) return this;
    const closed = !!o.closed;
    const NX = [], NZ = [], S = [0];
    const dir = (i, j) => { const dx = path[j][0] - path[i][0], dz = path[j][1] - path[i][1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
    for (let i = 0; i < n; i++) {
      const ip = i > 0 ? i - 1 : closed ? n - 1 : -1, inx = i < n - 1 ? i + 1 : closed ? 0 : -1;
      const a = ip >= 0 ? dir(ip, i) : null, b = inx >= 0 ? dir(i, inx) : null;
      let tx, tz, k = 1;
      if (a && b) { tx = a[0] + b[0]; tz = a[1] + b[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; k = 1 / Math.max(0.4, tx * a[0] + tz * a[1]); }
      else { const d = a || b; tx = d[0]; tz = d[1]; }
      NX.push(-tz * k); NZ.push(tx * k);
      if (i) S.push(S[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    }
    const PN = [], PA = [0];
    for (let j = 0; j < m - 1; j++) { const dd = prof[j + 1][0] - prof[j][0], dy = prof[j + 1][1] - prof[j][1], l = Math.hypot(dd, dy) || 1; PN.push([dy / l, -dd / l]); PA.push(PA[j] + l); }
    const cr = Math.cos(((o.crease ?? 40) * Math.PI) / 180);
    const pn = (j, s) => { const a = PN[s], b = PN[s === j ? j - 1 : j]; if (!b || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const cnt = closed ? n + 1 : n, total = closed ? S[n - 1] + Math.hypot(path[0][0] - path[n - 1][0], path[0][1] - path[n - 1][1]) : S[n - 1];
    const ao0 = this._ao, yo = this.M[10];
    const smoothPath = o.smooth;
    for (let j = 0; j < m - 1; j++) {
      const A = prof[j], B = prof[j + 1], na = pn(j, j), nb = pn(j + 1, j);
      const aoA = A[2] ?? 1, aoB = B[2] ?? 1, hasAo = aoA !== 1 || aoB !== 1;
      const va = yo + prof[0][1] + PA[j], vb = yo + prof[0][1] + PA[j + 1];
      if (smoothPath) {
        const base = this.nv;
        for (let ii = 0; ii < cnt; ii++) {
          const i = ii % n, p = path[i], s = (ii === n ? total : S[i]) + this.uo, l = Math.hypot(NX[i], NZ[i]) || 1, ux = NX[i] / l, uz = NZ[i] / l;
          if (hasAo) this.ao(ao0 * aoA);
          this.v(p[0] + NX[i] * A[0], A[1], p[1] + NZ[i] * A[0], ux * na[0], na[1], uz * na[0], s, va);
          if (hasAo) this.ao(ao0 * aoB);
          this.v(p[0] + NX[i] * B[0], B[1], p[1] + NZ[i] * B[0], ux * nb[0], nb[1], uz * nb[0], s, vb);
        }
        for (let ii = 0; ii < cnt - 1; ii++) { const a = base + ii * 2; this.qi(a, a + 2, a + 3, a + 1); }
      } else {
        for (let ii = 0; ii < cnt - 1; ii++) {
          const i = ii % n, k = (ii + 1) % n, p = path[i], q = path[k], d = dir(i, k), ux = -d[1], uz = d[0];
          const s0 = S[i] + this.uo, s1 = (ii + 1 === n ? total : S[k]) + this.uo;
          if (hasAo) this.ao(ao0 * aoA);
          const a = this.v(p[0] + NX[i] * A[0], A[1], p[1] + NZ[i] * A[0], ux * na[0], na[1], uz * na[0], s0, va);
          this.v(q[0] + NX[k] * A[0], A[1], q[1] + NZ[k] * A[0], ux * na[0], na[1], uz * na[0], s1, va);
          if (hasAo) this.ao(ao0 * aoB);
          this.v(q[0] + NX[k] * B[0], B[1], q[1] + NZ[k] * B[0], ux * nb[0], nb[1], uz * nb[0], s1, vb);
          this.v(p[0] + NX[i] * B[0], B[1], p[1] + NZ[i] * B[0], ux * nb[0], nb[1], uz * nb[0], s0, vb);
          this.qi(a, a + 1, a + 2, a + 3);
        }
      }
    }
    if (this._ao !== ao0) this.ao(ao0);
    if (o.caps && !closed) {
      for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
        const p = path[i], pts = prof.map((q) => [p[0] + NX[i] * q[0], q[1], p[1] + NZ[i] * q[0]]);
        this.poly(sg > 0 ? pts.reverse() : pts);
      }
    }
    return this;
  }
  /** Moulding along local X on a wall (out = +Z). */
  mould(x0, x1, prof, o = {}) { return this.run([[x0, o.z || 0], [x1, o.z || 0]], prof, { caps: true, ...o }); }

  /** Append another Geo through the current transform. o:{mat, remap:Map, group, tint:[r,g,b]} */
  append(src, o = {}) {
    while (this.nv + src.nv > this.cap) this._alloc(this.cap * 2);
    const base = this.nv, M = this.M, F = this.F, U = this.U, SF = src.F, SU = src.U;
    U.set(SU.subarray(0, src.nv * 16), base * 16);
    const remap = o.remap, grp = o.group !== undefined ? groupId(o.group) : -1, tint = o.tint;
    const sx = Math.hypot(M[0], M[1], M[2]), sy = Math.hypot(M[3], M[4], M[5]), sz = Math.hypot(M[6], M[7], M[8]);
    const ix = 1 / (sx * sx || 1), iy = 1 / (sy * sy || 1), iz = 1 / (sz * sz || 1);
    for (let i = 0; i < src.nv; i++) {
      const s = i << 4, d = (base + i) << 4;
      const x = SF[s], y = SF[s + 1], z = SF[s + 2];
      F[d] = M[0] * x + M[3] * y + M[6] * z + M[9]; F[d + 1] = M[1] * x + M[4] * y + M[7] * z + M[10]; F[d + 2] = M[2] * x + M[5] * y + M[8] * z + M[11];
      const nx = SF[s + 4] * ix, ny = SF[s + 5] * iy, nz = SF[s + 6] * iz;
      const a = M[0] * nx + M[3] * ny + M[6] * nz, b = M[1] * nx + M[4] * ny + M[7] * nz, c = M[2] * nx + M[5] * ny + M[8] * nz, l = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
      F[d + 4] = a * l; F[d + 5] = b * l; F[d + 6] = c * l;
      U[d + 11] = 0;
      if (remap || grp >= 0 || o.mat !== undefined) {
        let mm = SU[s + 3] & 0xffff, gg = SU[s + 3] >>> 16;
        if (o.mat !== undefined) mm = o.mat; else if (remap && remap.has(mm)) mm = remap.get(mm);
        if (grp >= 0 && (gg || o.allGroups)) gg = grp;
        U[d + 3] = (mm | (gg << 16)) >>> 0;
      }
      if (tint) { const c0 = SU[s + 10]; U[d + 10] = (Math.min(255, (c0 & 255) * tint[0]) | (Math.min(255, ((c0 >> 8) & 255) * tint[1]) << 8) | (Math.min(255, ((c0 >> 16) & 255) * tint[2]) << 16) | (c0 & 0xff000000)) >>> 0; }
      if (o.user) { F[d + 14] = o.user[0]; F[d + 15] = o.user[1]; }
      if (o.uvShift) { F[d + 8] += o.uvShift[0]; F[d + 9] += o.uvShift[1]; }
    }
    this.nv += src.nv;
    while (this.ni + src.ni > this.I.length) { const n = new Uint32Array(this.I.length * 2); n.set(this.I); this.I = n; }
    const I = this.I, SI = src.I; let k = this.ni;
    if (this.flip) for (let i = 0; i < src.ni; i += 3) { I[k++] = base + SI[i]; I[k++] = base + SI[i + 2]; I[k++] = base + SI[i + 1]; }
    else for (let i = 0; i < src.ni; i++) I[k++] = base + SI[i];
    this.ni = k;
    return this;
  }

  /** Recompute smooth normals for geometry added since (v0,i0). */
  smoothNormals(v0 = 0, i0 = 0) {
    const F = this.F, I = this.I;
    for (let i = v0; i < this.nv; i++) { F[i * 16 + 4] = F[i * 16 + 5] = F[i * 16 + 6] = 0; }
    for (let i = i0; i < this.ni; i += 3) {
      const a = I[i] * 16, b = I[i + 1] * 16, c = I[i + 2] * 16;
      const ux = F[b] - F[a], uy = F[b + 1] - F[a + 1], uz = F[b + 2] - F[a + 2], vx = F[c] - F[a], vy = F[c + 1] - F[a + 1], vz = F[c + 2] - F[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      F[a + 4] += nx; F[a + 5] += ny; F[a + 6] += nz; F[b + 4] += nx; F[b + 5] += ny; F[b + 6] += nz; F[c + 4] += nx; F[c + 5] += ny; F[c + 6] += nz;
    }
    for (let i = v0; i < this.nv; i++) { const o = i * 16 + 4, l = Math.sqrt(F[o] ** 2 + F[o + 1] ** 2 + F[o + 2] ** 2); if (l > 0) { F[o] /= l; F[o + 1] /= l; F[o + 2] /= l; } else F[o + 1] = 1; }
    return this;
  }

  /** Choose a value by LOD. */
  L(a, b, c = b) { return this.lod === 0 ? a : this.lod === 1 ? b : c; }

  build() {
    const vc = this.nv, vertices = this.buf.slice(0, vc * 64), indices = this.I.slice(0, this.ni), f = this.F;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < vc; i++) { const o = i << 4, x = f[o], y = f[o + 1], z = f[o + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (!vc) x0 = y0 = z0 = x1 = y1 = z1 = 0;
    const center = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    let r2 = 0;
    for (let i = 0; i < vc; i++) { const o = i << 4, x = f[o] - center[0], y = f[o + 1] - center[1], z = f[o + 2] - center[2], d = x * x + y * y + z * z; if (d > r2) r2 = d; }
    return { vertices, indices, vertexCount: vc, bounds: { min: [x0, y0, z0], max: [x1, y1, z1], center, radius: Math.sqrt(r2) } };
  }
}

export function area2(p) { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const A = p[i], B = p[(i + 1) % n]; a += A[0] * B[1] - B[0] * A[1]; } return a / 2; }

/** Ear clipping for simple polygons. */
export function triangulate(poly) {
  const n = poly.length, out = [];
  if (n < 3) return out;
  const sg = area2(poly) > 0 ? 1 : -1;
  const cr = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg;
  // convex fast path
  let convex = true;
  for (let i = 0; i < n; i++) if (cr(poly[i], poly[(i + 1) % n], poly[(i + 2) % n]) < -1e-9) { convex = false; break; }
  if (convex) { for (let i = 1; i < n - 1; i++) out.push(0, i, i + 1); return out; }
  const V = []; for (let i = 0; i < n; i++) V.push(i);
  let guard = 0, i = 0, fails = 0;
  while (V.length > 3 && guard++ < n * n * 2) {
    const L = V.length; i %= L;
    const ia = V[(i + L - 1) % L], ib = V[i], ic = V[(i + 1) % L], a = poly[ia], b = poly[ib], c = poly[ic];
    const c0 = cr(a, b, c);
    let ok = c0 > 1e-10;
    if (Math.abs(c0) <= 1e-10) { V.splice(i, 1); fails = 0; continue; }
    if (ok) for (let k = 0; k < L; k++) {
      const ik = V[k]; if (ik === ia || ik === ib || ik === ic) continue;
      const p = poly[ik];
      if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
      if (cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0) { ok = false; break; }
    }
    if (ok) { out.push(ia, ib, ic); V.splice(i, 1); fails = 0; }
    else { i++; if (++fails > L) break; }
  }
  for (let k = 1; k < V.length - 1; k++) out.push(V[0], V[k], V[k + 1]);
  return out;
}
