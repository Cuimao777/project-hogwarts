// Procedural skinned-mesh builder. Parts are accumulated into one library and packed for the GPU.
import { norm, sub, cross, dot, add, mad, mul, len, clamp } from './util.js';
import { NBONES, K, S } from './rig.js';

// Vertex flags
export const F_HEAD = 1;      // morph channels are face morphs
export const F_SKIRT = 2;     // garment length / flare morph applies
export const F_HATCLIP = 4;   // hair that is squashed under a hat
export const F_NOBACK = 8;    // back face keeps front colour
export const F_FIXED = 16;    // colour comes from fixed table
export const F_SWAY = 32;

export const VSTRIDE = 16; // u32 per vertex (64 bytes)
export const LOD_RES = [0.86, 0.78, 0.8, 0.8];

const _f = new Float32Array(1), _u = new Uint32Array(_f.buffer);
export function f16(v) {
  _f[0] = v; const x = _u[0];
  const s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15; let m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return s; m = (m | 0x800000) >> (1 - e); return s | ((m + 0x1000) >> 13); }
  if (e >= 31) return s | 0x7bff;
  const r = s | (e << 10) | (m >> 13);
  return (m & 0x1000) ? r + 1 : r;
}
const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
const s8 = (x) => (Math.round(clamp(x, -1, 1) * 127)) & 255;
export const pk4 = (a, b, c, d) => ((a & 255) | ((b & 255) << 8) | ((c & 255) << 16) | ((d & 255) << 24)) >>> 0;

/** Skin weight accumulator. */
export class Weights {
  constructor() { this.w = new Float32Array(NBONES); this.used = []; }
  clear() { for (let i = 0; i < this.used.length; i++) this.w[this.used[i]] = 0; this.used.length = 0; return this; }
  add(b, w) { if (w <= 1e-4) return this; if (this.w[b] === 0) this.used.push(b); this.w[b] += w; return this; }
  scale(k) { for (const b of this.used) this.w[b] *= k; return this; }
  /** blend toward bone b by t */
  toward(b, t) { if (t <= 0) return this; if (t >= 1) { this.clear(); return this.add(b, 1); } this.normalize().scale(1 - t); return this.add(b, t); }
  normalize() { let s = 0; for (const b of this.used) s += this.w[b]; if (s > 0) for (const b of this.used) this.w[b] /= s; return this; }
  mixIn(other, t) {
    if (t <= 0) return this;
    this.normalize(); other.normalize();
    if (t >= 1) { this.clear(); for (const b of other.used) this.add(b, other.w[b]); return this; }
    this.scale(1 - t); for (const b of other.used) this.add(b, other.w[b] * t); return this;
  }
  pack(out) {
    const u = this.used;
    if (u.length > 1) u.sort((a, b) => this.w[b] - this.w[a]);
    let s = 0; const n = Math.min(4, u.length);
    for (let i = 0; i < n; i++) s += this.w[u[i]];
    if (s <= 0) { out[0] = 0; out[1] = 255; return; }
    let ids = 0, ws = 0, acc = 0; const q = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { q[i] = Math.round((this.w[u[i]] / s) * 255); acc += q[i]; }
    q[0] += 255 - acc;
    for (let i = 0; i < n; i++) if (q[i] > 0) { ids |= u[i] << (i * 8); ws |= q[i] << (i * 8); }
    out[0] = ids >>> 0; out[1] = ws >>> 0;
  }
}

export class Library {
  constructor() {
    this.cap = 65536; this.nv = 0;
    this.buf = new ArrayBuffer(this.cap * VSTRIDE * 4);
    this.f = new Float32Array(this.buf); this.u = new Uint32Array(this.buf);
    this.idx = new Uint32Array(1 << 18); this.ni = 0;
    this.parts = new Map();
    this.list = [];
    this.combos = new Map(); this.comboList = [];
  }
  combo(slot, kind, back, pat, noback) {
    const key = slot | (kind << 6) | (back << 11) | (pat << 17) | (noback << 23);
    let i = this.combos.get(key);
    if (i === undefined) { i = this.comboList.length; this.combos.set(key, i); this.comboList.push(key); }
    return i;
  }
  grow() {
    this.cap *= 2; const b = new ArrayBuffer(this.cap * VSTRIDE * 4);
    new Uint32Array(b).set(this.u); this.buf = b; this.f = new Float32Array(b); this.u = new Uint32Array(b);
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
}

/**
 * Builder for one part. State ("pen") applies to following vertices.
 * Per-vertex record filled by surface callbacks: o = {p:[x,y,z], u, v, ao, cav, a, b, sway, m:[4], w:Weights, t:[3]|null, n:[3]|null}
 */
export class Part {
  constructor(lib, name, lod) {
    this.lib = lib; this.name = name; this.lod = lod;
    this.v0 = lib.nv; this.i0 = lib.ni;
    this.slot = S.outer; this.back = -1; this.kind = K.cloth; this.flags = 0; this.pat = 0;
    this.skin = (w) => w.add(0, 1);
    this.xf = null; this.mirror = false;
    this.o = { p: [0, 0, 0], u: 0, v: 0, ao: 1, cav: 0.5, a: 0, b: 0, sway: 0, m: [0, 0, 0, 0], w: new Weights(), t: null, n: null, slot: -1, kind: -1, shade: 1, inf: [0, 0, 0] };
    this._pk = [0, 0];
    this.morph = null; // (o) => fills o.m
    this.aoFn = null;
  }
  /** choose resolution by lod */
  r(a, b, c, d) { return [a, b, c, d ?? c][this.lod]; }
  /** resolution scaled to the global budget of this LOD */
  q(n, min = 1) { return n <= min ? n : Math.max(min, Math.round(n * LOD_RES[this.lod])); }
  mat(slot, kind = K.cloth, back = -1, pat = 0) { this.slot = slot; this.kind = kind; this.back = back; this.pat = pat; return this; }
  bind(fn) { this.skin = typeof fn === 'number' ? (w) => w.add(fn, 1) : fn; return this; }
  flag(f) { this.flags = f; return this; }

  reset() {
    const o = this.o;
    o.ao = 1; o.cav = 0.5; o.a = 0; o.b = 0; o.sway = 0; o.m[0] = o.m[1] = o.m[2] = o.m[3] = 0; o.t = null; o.n = null; o.slot = -1; o.kind = -1; o.shade = 1; o.u = 0; o.v = 0; o.inf[0] = o.inf[1] = o.inf[2] = 0; o.c = 0; o.d = 0; o.m2 = 0;
    return o;
  }
  emit(o) {
    const L = this.lib; if (L.nv >= L.cap) L.grow();
    const i = L.nv++, q = i * VSTRIDE, f = L.f, u = L.u;
    let x = o.p[0], y = o.p[1], z = o.p[2];
    if (this.morph) this.morph(o);
    if (this.aoFn) o.ao *= this.aoFn(x, y, z, o);
    o.w.clear(); this.skin(o.w, x, y, z, o); o.w.pack(this._pk);
    let n = o.n, t = o.t;
    if (this.xf) { const P = this.xf(x, y, z, 1); x = P[0]; y = P[1]; z = P[2]; if (n) n = this.xf(n[0], n[1], n[2], 0); if (t) t = this.xf(t[0], t[1], t[2], 0); }
    f[q] = x; f[q + 1] = y; f[q + 2] = z;
    u[q + 3] = n ? pk4(s8(n[0]), s8(n[1]), s8(n[2]), 1) : 0;
    u[q + 4] = this._pk[0]; u[q + 5] = this._pk[1];
    f[q + 6] = o.u; f[q + 7] = o.v;
    u[q + 8] = t ? pk4(s8(t[0]), s8(t[1]), s8(t[2]), 1) : 0;
    const slot = o.slot >= 0 ? o.slot : this.slot, kind = o.kind >= 0 ? o.kind : this.kind;
    const back = this.back >= 0 ? this.back : slot;
    u[q + 9] = pk4(slot, kind, back, this.flags | (this.back >= 0 ? 0 : F_NOBACK));
    u[q + 10] = pk4(u8(o.ao), u8(o.cav), u8(o.a), u8(o.b));
    u[q + 11] = pk4(u8(o.m[0]), u8(o.m[1]), u8(o.m[2]), u8(o.m[3]));
    const ci = L.combo(slot, kind, back, this.pat, this.back >= 0 ? 0 : 1);
    u[q + 12] = (pk4(u8(o.sway), u8(o.shade * 0.5), 0, 0) | (ci << 16)) >>> 0;
    let ix = o.inf[0], iy = o.inf[1], iz = o.inf[2];
    if (this.xf) { const P = this.xf(ix, iy, iz, 0); ix = P[0]; iy = P[1]; iz = P[2]; }
    u[q + 13] = pk4(s8(ix / 0.12), s8(iy / 0.12), s8(iz / 0.12), s8(o.m2 || 0));
    f[q + 14] = o.c ?? 0; f[q + 15] = o.d ?? 0;
    return i;
  }
  tri(a, b, c) { if (this.mirror) this.lib.tri(a, c, b); else this.lib.tri(a, b, c); }

  /**
   * Parametric patch. fn(s, t, o, i, j) fills o.p (and optionally attributes).
   * Front face = cross(dP/ds, dP/dt). opts: wrap (s wraps), flip, us[], vs[] custom sample positions,
   * skip(i,j), uvS, uvT (uv scale when fn doesn't set uv), autoUV, weld (weld poles)
   */
  patch(nu, nv, fn, opts = {}) {
    nu = Math.max(1, Math.round(nu)); nv = Math.max(1, Math.round(nv));
    const us = opts.us, vs = opts.vs;
    if (us) nu = us.length - 1; if (vs) nv = vs.length - 1;
    const W = nu + 1, H = nv + 1, L = this.lib, base = L.nv, i0 = L.ni;
    const hasN = new Uint8Array(W * H), hasT = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const s = us ? us[i] : i / nu, t = vs ? vs[j] : j / nv;
      const o = this.reset();
      o.u = s * (opts.uvS ?? 1); o.v = t * (opts.uvT ?? 1);
      o.i = i; o.j = j;
      fn(s, t, o);
      if (o.n) hasN[j * W + i] = 1; if (o.t) hasT[j * W + i] = 1;
      this.emit(o);
    }
    const f = L.f;
    const P = (i, j, k) => f[(base + j * W + i) * VSTRIDE + k];
    // auto uv in metres
    if (opts.autoUV !== false && opts.uvS === undefined) {
      let acc = 0; const vacc = new Float32Array(H);
      const mid = W >> 1;
      for (let j = 1; j < H; j++) { acc += Math.hypot(P(mid, j, 0) - P(mid, j - 1, 0), P(mid, j, 1) - P(mid, j - 1, 1), P(mid, j, 2) - P(mid, j - 1, 2)); vacc[j] = acc; }
      let best = 0, bj = 0; const rowLen = new Float32Array(H);
      for (let j = 0; j < H; j++) { let a = 0; for (let i = 1; i < W; i++) a += Math.hypot(P(i, j, 0) - P(i - 1, j, 0), P(i, j, 1) - P(i - 1, j, 1), P(i, j, 2) - P(i - 1, j, 2)); rowLen[j] = a; if (a > best) { best = a; bj = j; } }
      const uacc = new Float32Array(W); let a = 0;
      for (let i = 1; i < W; i++) { a += Math.hypot(P(i, bj, 0) - P(i - 1, bj, 0), P(i, bj, 1) - P(i - 1, bj, 1), P(i, bj, 2) - P(i - 1, bj, 2)); uacc[i] = a; }
      const off = opts.uvOff || 0;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = (base + j * W + i) * VSTRIDE; f[q + 6] = uacc[i] + off; f[q + 7] = vacc[j] + off * 0.7; }
    }
    const flip = !!opts.flip;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (opts.skip && opts.skip(i, j)) continue;
      const a = base + j * W + i, b = a + 1, c = a + W + 1, d = a + W;
      // choose diagonal alternating for nicer shading
      if (flip) { this.tri(a, d, c); this.tri(a, c, b); }
      else if ((i + j) & 1) { this.tri(a, b, d); this.tri(b, c, d); }
      else { this.tri(a, b, c); this.tri(a, c, d); }
    }
    // normals
    const N = new Float32Array(W * H * 3), T = new Float32Array(W * H * 3);
    const I = L.idx;
    for (let k = i0; k < L.ni; k += 3) {
      const a = I[k] * VSTRIDE, b = I[k + 1] * VSTRIDE, c = I[k + 2] * VSTRIDE;
      const ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2], vx = f[c] - f[a], vy = f[c + 1] - f[a + 1], vz = f[c + 2] - f[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (let m = 0; m < 3; m++) { const q = (I[k + m] - base) * 3; N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    const weld = (list) => {
      let x = 0, y = 0, z = 0; for (const q of list) { x += N[q * 3]; y += N[q * 3 + 1]; z += N[q * 3 + 2]; }
      for (const q of list) { N[q * 3] = x; N[q * 3 + 1] = y; N[q * 3 + 2] = z; }
    };
    if (opts.wrap) for (let j = 0; j < H; j++) weld([j * W, j * W + nu]);
    if (opts.wrapV) for (let i = 0; i < W; i++) weld([i, nv * W + i]);
    for (const j of [0, nv]) {
      // collapsed pole row
      const d = Math.hypot(P(0, j, 0) - P(W >> 1, j, 0), P(0, j, 1) - P(W >> 1, j, 1), P(0, j, 2) - P(W >> 1, j, 2));
      if (d < 1e-5 || (opts.poles && opts.poles.includes(j ? 1 : 0))) weld(Array.from({ length: W }, (_, i) => j * W + i));
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const q = j * W + i, o = (base + q) * VSTRIDE;
      let nx = N[q * 3], ny = N[q * 3 + 1], nz = N[q * 3 + 2];
      let l = Math.hypot(nx, ny, nz);
      if (l < 1e-14) { nx = 0; ny = 1; nz = 0; l = 1; }
      nx /= l; ny /= l; nz /= l;
      if (!hasN[q]) L.u[o + 3] = pk4(s8(nx), s8(ny), s8(nz), 0);
      else if (opts.nBlend !== undefined) {
        const e = L.u[o + 3], g = (sh) => (((e >>> sh) & 255) << 24 >> 24) / 127, k = opts.nBlend;
        const m = norm([nx + (g(0) - nx) * k, ny + (g(8) - ny) * k, nz + (g(16) - nz) * k]);
        L.u[o + 3] = pk4(s8(m[0]), s8(m[1]), s8(m[2]), 0);
      }
      if (!hasT[q]) {
        let tx, ty, tz;
        if (opts.tanV) { const j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1); tx = P(i, j1, 0) - P(i, j0, 0); ty = P(i, j1, 1) - P(i, j0, 1); tz = P(i, j1, 2) - P(i, j0, 2); }
        else { const a = Math.max(0, i - 1), b = Math.min(nu, i + 1); tx = P(b, j, 0) - P(a, j, 0); ty = P(b, j, 1) - P(a, j, 1); tz = P(b, j, 2) - P(a, j, 2); }
        l = Math.hypot(tx, ty, tz);
        if (l < 1e-9) { // borrow from neighbour row
          const jj = j === 0 ? Math.min(nv, 1) : j - 1, a = Math.max(0, i - 1), b = Math.min(nu, i + 1);
          tx = P(b, jj, 0) - P(a, jj, 0); ty = P(b, jj, 1) - P(a, jj, 1); tz = P(b, jj, 2) - P(a, jj, 2); l = Math.hypot(tx, ty, tz) || 1;
        }
        L.u[o + 8] = pk4(s8(tx / l), s8(ty / l), s8(tz / l), 127);
      }
    }
    void T;
    return base;
  }

  /**
   * Tube along a path function path(t)->[x,y,z]. radius(t, ang) or number. Cross-section frame from `up` hint.
   * opts: {seg, rings, up, sx, sy (ellipse scale or fn), cap0, cap1, attr(t, ang, o), closed}
   */
  tube(path, radius, opts = {}) {
    let seg = opts.seg ?? this.r(10, 6, 4, 3), rings = opts.rings ?? this.r(8, 5, 3, 2);
    if (seg > 6) seg = this.q(seg, 6); if (rings > 4) rings = this.q(rings, 4);
    const R = typeof radius === 'function' ? radius : () => radius;
    const pts = [], fr = [];
    const n = rings;
    for (let j = 0; j <= n; j++) pts.push(path(j / n));
    let T0 = norm(sub(pts[1], pts[0]));
    let up = opts.up || (Math.abs(T0[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
    let N = norm(mad(up, T0, -dot(up, T0)));
    for (let j = 0; j <= n; j++) {
      const T = norm(sub(pts[Math.min(n, j + 1)], pts[Math.max(0, j - 1)]));
      if (opts.upFn) { const h = opts.upFn(j / n); N = norm(mad(h, T, -dot(h, T))); }
      else N = norm(mad(N, T, -dot(N, T)));
      fr.push([T, N, cross(T, N)]);
    }
    const vs = [];
    const cap0 = opts.cap0 ? 1 : 0, cap1 = opts.cap1 ? 1 : 0;
    const rows = [];
    if (cap0) rows.push([0, 0, -1]);
    for (let j = 0; j <= n; j++) rows.push([j, 1, 0]);
    if (cap1) rows.push([n, 0, 1]);
    for (let k = 0; k < rows.length; k++) vs.push(k);
    const SX = typeof opts.sx === 'function' ? opts.sx : () => opts.sx ?? 1;
    const SY = typeof opts.sy === 'function' ? opts.sy : () => opts.sy ?? 1;
    return this.patch(seg, rows.length - 1, (s, _t, o) => {
      const [j, k, capDir] = rows[o.j]; const t = j / n;
      const [T, Nn, Bn] = fr[j];
      const a = s * Math.PI * 2 + (opts.phase || 0);
      const r = R(t, a) * k;
      const c = Math.cos(a) * r * SX(t), d = Math.sin(a) * r * SY(t);
      const ext = capDir * (opts.capLen ?? 0.6) * R(t, 0);
      const p = pts[j];
      o.p = [p[0] + Nn[0] * c + Bn[0] * d + T[0] * ext, p[1] + Nn[1] * c + Bn[1] * d + T[1] * ext, p[2] + Nn[2] * c + Bn[2] * d + T[2] * ext];
      o.tt = t; o.ang = a;
      if (opts.tanV) o.t = T;
      if (opts.attr) opts.attr(t, a, o, fr[j]);
    }, { wrap: true, ...opts.popt, tanV: opts.tanV, autoUV: opts.autoUV, uvS: opts.uvS, uvT: opts.uvT });
  }

  /** Ellipsoid. attr(dir, o) may modify o.p. */
  blob(c, r, opts = {}) {
    let seg = opts.seg ?? this.r(12, 8, 6, 4), rings = opts.rings ?? this.r(8, 5, 4, 3);
    if (seg > 8) seg = this.q(seg, 8); if (rings > 5) rings = this.q(rings, 5);
    const ax = opts.ax || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    return this.patch(seg, rings, (s, t, o) => {
      const th = s * Math.PI * 2, ph = (t - 0.5) * Math.PI;
      const cp = (o.j === 0 || o.j === rings) ? 0 : Math.cos(ph);
      const d = [Math.sin(th) * cp, Math.sin(ph), Math.cos(th) * cp];
      let k = opts.shape ? opts.shape(d, o) : 1;
      const lx = d[0] * r[0] * k, ly = d[1] * r[1] * k, lz = d[2] * r[2] * k;
      o.p = [c[0] + ax[0][0] * lx + ax[1][0] * ly + ax[2][0] * lz, c[1] + ax[0][1] * lx + ax[1][1] * ly + ax[2][1] * lz, c[2] + ax[0][2] * lx + ax[1][2] * ly + ax[2][2] * lz];
      if (opts.attr) opts.attr(d, o);
    }, { wrap: true, ...(opts.popt || {}) });
  }

  /** Lathe around an axis. prof: [[r, h], ...] bottom->top. frame: {c, ax:[X,Y,Z]} */
  lathe(prof, opts = {}) {
    const seg = opts.seg ?? this.r(14, 8, 6, 4);
    const c = opts.c || [0, 0, 0], ax = opts.ax || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    return this.patch(seg, prof.length - 1, (s, t, o) => {
      const [r, h] = prof[o.j]; const a = s * Math.PI * 2 + (opts.phase || 0);
      const rr = opts.rfn ? r * opts.rfn(a, o.j / (prof.length - 1)) : r;
      const lx = Math.sin(a) * rr * (opts.sx || 1), lz = Math.cos(a) * rr * (opts.sz || 1);
      o.p = [c[0] + ax[0][0] * lx + ax[1][0] * h + ax[2][0] * lz, c[1] + ax[0][1] * lx + ax[1][1] * h + ax[2][1] * lz, c[2] + ax[0][2] * lx + ax[1][2] * h + ax[2][2] * lz];
      if (opts.attr) opts.attr(a, o.j / (prof.length - 1), o);
    }, { wrap: true, ...(opts.popt || {}) });
  }

  /** Box with optional bevel-less hard faces. c center, h half extents, ax frame. */
  box(c, h, opts = {}) {
    const ax = opts.ax || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const faces = [[0, 1, 2, 1], [0, 2, 1, -1], [1, 2, 0, 1], [1, 0, 2, -1], [2, 0, 1, 1], [2, 1, 0, -1]];
    const bev = opts.bevel || 0;
    faces.forEach(([n, a, b, sg], fi) => {
      if (opts.skip && opts.skip.includes(fi)) return;
      const k = bev ? [0, 0.5, 1] : [0, 1];
      const samp = bev ? [-1, -1 + 1e-3, 1 - 1e-3, 1] : null;
      void k;
      const L = (i, e) => { // coordinate along edge
        if (!bev) return i ? 1 : -1;
        return [-1, -1 + bev / e, 1 - bev / e, 1][i];
      };
      void samp;
      const m = bev ? 3 : 1;
      if (opts.face) opts.face(fi, this);
      this.patch(m, m, (s, t, o) => {
        const l = [0, 0, 0];
        let ca = L(o.i, h[a]), cb = L(o.j, h[b]);
        l[n] = sg * h[n]; l[a] = ca * h[a]; l[b] = cb * h[b];
        const nl = [0, 0, 0]; nl[n] = sg;
        if (bev) {
          const ea = o.i === 0 || o.i === 3, eb = o.j === 0 || o.j === 3;
          if (ea) { l[a] -= Math.sign(ca) * bev * 0.5; nl[a] = Math.sign(ca); }
          if (eb) { l[b] -= Math.sign(cb) * bev * 0.5; nl[b] = Math.sign(cb); }
          if (ea || eb) l[n] -= sg * bev * 0.5;
        }
        o.p = [0, 1, 2].map((q) => c[q] + ax[0][q] * l[0] + ax[1][q] * l[1] + ax[2][q] * l[2]);
        o.n = norm([0, 1, 2].map((q) => ax[0][q] * nl[0] + ax[1][q] * nl[1] + ax[2][q] * nl[2]));
        o.u = (ca * 0.5 + 0.5) * (opts.uv01 ? 1 : h[a] * 2); o.v = (cb * 0.5 + 0.5) * (opts.uv01 ? 1 : h[b] * 2);
        if (opts.attr) opts.attr(fi, l, o);
      }, { autoUV: false });
    });
  }

  finish() {
    const L = this.lib;
    const rec = { id: L.list.length, name: this.name, lod: this.lod, first: this.i0 / 3, count: (L.ni - this.i0) / 3, verts: L.nv - this.v0 };
    if (this.lod === 0) { // which bones this part touches
      const used = new Uint8Array(NBONES);
      for (let i = this.v0; i < L.nv; i++) { const ids = L.u[i * VSTRIDE + 4], ws = L.u[i * VSTRIDE + 5]; for (let s = 0; s < 32; s += 8) if ((ws >>> s) & 255) used[(ids >>> s) & 255] = 1; }
      rec.used = used;
    }
    L.list.push(rec);
    let e = L.parts.get(this.name); if (!e) L.parts.set(this.name, (e = []));
    e[this.lod] = rec;
    return rec;
  }
}
