// Modelling kit on top of MeshBuilder: chamfered solids, hewn timber, sweeps, lofts, walls with openings, foliage.
import { MeshBuilder, triangulate } from '../../engine/geometry.js';
import { m4, v3, rng, noise2, clamp, lerp, smoothstep } from '../../engine/math.js';
import { M, AN } from './shading.js';
import { ATLAS } from './atlas.js';

export const TAU = Math.PI * 2;
const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
export const { add, sub, scale: mul, mad, dot, cross, len, dist, norm, lerp: mix3 } = v3;

export function spline(pts, n) {
  // Catmull-Rom resample to n+1 points
  const out = [], L = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * L, k = Math.min(Math.floor(f), L - 1), u = f - k;
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(L, k + 2)];
    out.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u)));
  }
  return out;
}
export const basis = (d) => { const a = Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]; const x = norm(cross(a, d)); return [x, cross(d, x)]; };

export class Geo extends MeshBuilder {
  constructor(lod = 0, cap = 4096, seed = 1) {
    super(cap);
    this.lod = lod; this.R = rng(seed); this.uo = 0; this.vo = 0; this.expo = 1;
    this.cr = 1; this.cg = 1; this.cb = 1;
  }
  get hi() { return this.lod === 0; }
  get lo() { return this.lod >= 2; }
  seg(n, min = 3) { return this.lod === 0 ? n : Math.max(min, Math.round(n * (this.lod === 1 ? 0.5 : 0.3))); }

  m(name) { const id = typeof name === 'number' ? name : M[name]; if (id === undefined) throw new Error('no material ' + name); this.mat = id; return this; }
  c(r = 1, g = r, b = r) { this.cr = r; this.cg = g; this.cb = b; this._color = (u8(r) | (u8(g) << 8) | (u8(b) << 16) | (u8(this.expo) << 24)) >>> 0; return this; }
  /** weather exposure 0..1 (0 = indoors / sheltered) */
  ex(e) { this.expo = e; return this.c(this.cr, this.cg, this.cb); }
  jit(a = 0.1, base = 0.9) { const v = base + (this.R() - 0.5) * 2 * a, w = (this.R() - 0.5) * a * 0.5; return this.c(v + w, v, v - w); }
  reset() { this.expo = 1; this.c(1); this.extra(1, 0, 0, 0); this._u0 = this._u1 = 0; this.group = 0; this.uo = this.vo = 0; return this; }
  anim(mode, prm = 0, x = 1, w = 1) { this._u0 = x; this._u1 = mode * 1000 + clamp(prm, 0, 990); this._wind = w; return this._packExtra(); }
  w(v) { this._wind = v; return this._packExtra(); }
  still() { this._u0 = this._u1 = 0; this._wind = 0; return this._packExtra(); }
  shift() { this.uo = this.R() * 10; this.vo = this.R() * 10; return this; }

  vertex(x, y, z, nx, ny, nz, u = 0, v = 0) {
    if (this.vcount >= this.cap) this._allocV(this.cap * 2);
    const i = this.vcount++, o = i << 4, f = this.f32, w = this.u32;
    if (!this._ident) {
      const m = this._m;
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = X; y = Y; z = Z;
      const a = m[0] * nx + m[4] * ny + m[8] * nz, b = m[1] * nx + m[5] * ny + m[9] * nz, c = m[2] * nx + m[6] * ny + m[10] * nz;
      const l = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); nx = a * l; ny = b * l; nz = c * l;
    }
    f[o] = x; f[o + 1] = y; f[o + 2] = z;
    w[o + 3] = (this.mat | (this.group << 16)) >>> 0;
    f[o + 4] = nx; f[o + 5] = ny; f[o + 6] = nz;
    w[o + 7] = this._extra; f[o + 8] = u; f[o + 9] = v;
    w[o + 10] = this._color; w[o + 11] = 0; w[o + 12] = this._bones; w[o + 13] = this._weights;
    f[o + 14] = this._u0; f[o + 15] = this._u1;
    this.vmat[i] = this.mat;
    return i;
  }
  V(p, n, u, v) { return this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], u, v); }

  /** transform a local point to output space */
  tp(x, y, z) { const m = this._m; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
  frame(o, X, Y, Z) { return this.push(new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, o[0], o[1], o[2], 1])); }
  /** push a frame whose +Y runs from a to b */
  along(a, b, up) {
    const Y = norm(sub(b, a)); let ref = up || (Math.abs(Y[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
    let X = cross(Y, ref); if (len(X) < 1e-4) X = cross(Y, [1, 0, 0]); X = norm(X);
    return this.frame(a, X, Y, cross(X, Y));
  }
  in(x, y, z, yaw, fn, s = 1) { this.push(m4.compose([x, y, z], yaw, s)); fn(this); return this.pop(); }

  // ---------- faces ----------
  /** quad with automatic metric UVs (u horizontal, v up the face) */
  q(a, b, c, d, swap = false) {
    let n = cross(sub(c, a), sub(d, b)); const l = len(n); if (l < 1e-10) return this; n = mul(n, 1 / l);
    let T = Math.abs(n[1]) > 0.98 ? [1, 0, 0] : norm([-n[2] * -1, 0, -n[0]]);
    if (Math.abs(n[1]) <= 0.98) T = norm(cross([0, 1, 0], n));
    let B = cross(n, T);
    if (swap) { const t = T; T = B; B = t; }
    const i = this.vcount, uo = this.uo, vo = this.vo;
    for (const p of [a, b, c, d]) this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], dot(p, T) + uo, dot(p, B) + vo);
    return this.quadIdx(i, i + 1, i + 2, i + 3);
  }
  /** quad forced to face direction `dir` */
  qo(a, b, c, d, dir, swap) { const n = cross(sub(c, a), sub(d, b)); return dot(n, dir) < 0 ? this.q(a, d, c, b, swap) : this.q(a, b, c, d, swap); }
  t3(a, b, c, dir) {
    let n = cross(sub(b, a), sub(c, a)); const l = len(n); if (l < 1e-10) return this; n = mul(n, 1 / l);
    if (dir && dot(n, dir) < 0) { const t = b; b = c; c = t; n = mul(n, -1); }
    const T = Math.abs(n[1]) > 0.98 ? [1, 0, 0] : norm(cross([0, 1, 0], n)), B = cross(n, T);
    const i = this.vcount;
    for (const p of [a, b, c]) this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], dot(p, T) + this.uo, dot(p, B) + this.vo);
    return this.tri(i, i + 1, i + 2);
  }
  quv(a, b, c, d, uv, n) {
    n = n || norm(cross(sub(c, a), sub(d, b)));
    const i = this.vcount;
    this.V(a, n, uv[0], uv[1]); this.V(b, n, uv[2], uv[3]); this.V(c, n, uv[4], uv[5]); this.V(d, n, uv[6], uv[7]);
    return this.quadIdx(i, i + 1, i + 2, i + 3);
  }

  /** axis box. o: number = chamfer, or {ch, skip, grain} */
  b(x0, y0, z0, x1, y1, z1, o) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    let ch = 0.025, skip = '', grain = false;
    if (typeof o === 'number') ch = o; else if (typeof o === 'string') skip = o; else if (o) { ch = o.ch ?? ch; skip = o.skip || ''; grain = !!o.grain; }
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0, mn = Math.min(sx, sy, sz);
    if (this.lod > 0 || mn < 0.05) ch = 0;
    ch = Math.min(ch, mn * 0.3);
    const uo = this.uo, vo = this.vo;
    // long axis for grain
    const la = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2;
    const lo = [x0, y0, z0], hi = [x1, y1, z1];
    const names = ['xX', 'yY', 'zZ'];
    const P = [0, 0, 0], N = [0, 0, 0];
    const faceAxes = (ax) => (ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1]);
    for (let ax = 0; ax < 3; ax++) for (let s = 0; s < 2; s++) {
      if (skip && skip.includes(names[ax][s])) continue;
      let [ua, va] = faceAxes(ax);
      const sg = s ? 1 : -1;
      let flipU = (ax === 0 && s) || (ax === 2 && !s) || (ax === 1 && s);
      let gu = ua, gv = va; if (grain && ua === la) { gu = va; gv = ua; }
      N[0] = N[1] = N[2] = 0; N[ax] = sg;
      const i = this.vcount;
      // winding
      const ccw = (ax === 1) ? !s : (ax === 0 ? !s : !!s);
      for (let k = 0; k < 4; k++) {
        const kk = ccw ? k : 3 - k;
        const cu = kk === 1 || kk === 2, cv = kk >= 2;
        P[ax] = s ? hi[ax] : lo[ax];
        P[ua] = cu ? hi[ua] - ch : lo[ua] + ch; P[va] = cv ? hi[va] - ch : lo[va] + ch;
        this.vertex(P[0], P[1], P[2], N[0], N[1], N[2], (flipU && gu === ua ? -P[gu] : P[gu]) + uo, P[gv] + vo);
      }
      this.quadIdx(i, i + 1, i + 2, i + 3);
    }
    if (ch <= 0) return this;
    const wear0 = this._wear; this._wear = Math.min(1, wear0 + 0.5); this._packExtra();
    const vert = (sa, sb, sc, ax) => { // corner signs per axis, which axis' face
      const S = [sa, sb, sc];
      for (let k = 0; k < 3; k++) { P[k] = k === ax ? (S[k] ? hi[k] : lo[k]) : (S[k] ? hi[k] - ch : lo[k] + ch); N[k] = k === ax ? (S[k] ? 1 : -1) * 0.8 + 0 : (S[k] ? 0.35 : -0.35); }
      const l = Math.hypot(N[0], N[1], N[2]);
      const g = grain ? la : 1, h2 = (g + 1) % 3;
      return this.vertex(P[0], P[1], P[2], N[0] / l, N[1] / l, N[2] / l, P[h2] + P[(g + 2) % 3] + uo, P[g] + vo);
    };
    const S = [0, 0, 0];
    for (let e = 0; e < 3; e++) { // edges parallel to axis e
      const a = (e + 1) % 3, b = (e + 2) % 3;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        if (skip && (skip.includes(names[a][i]) || skip.includes(names[b][j]))) continue;
        S[a] = i; S[b] = j;
        S[e] = 0; const v0 = vert(S[0], S[1], S[2], a), v1 = vert(S[0], S[1], S[2], b);
        S[e] = 1; const v2 = vert(S[0], S[1], S[2], b), v3_ = vert(S[0], S[1], S[2], a);
        if (i === j) this.quadIdx(v0, v1, v2, v3_); else this.quadIdx(v0, v3_, v2, v1);
      }
    }
    if (!skip) for (let i = 0; i < 8; i++) {
      const a = i & 1, b = (i >> 1) & 1, c = (i >> 2) & 1;
      const v0 = vert(a, b, c, 0), v1 = vert(a, b, c, 1), v2 = vert(a, b, c, 2);
      if ((a ^ b ^ c) === 1) this.tri(v0, v1, v2); else this.tri(v0, v2, v1);
    }
    this._wear = wear0; this._packExtra();
    return this;
  }
  /** centred box with base at y */
  bc(cx, y, cz, sx, sy, sz, o) { return this.b(cx - sx / 2, y, cz - sz / 2, cx + sx / 2, y + sy, cz + sz / 2, o); }

  /** timber between two points, grain along its length */
  beam(a, b, w, h = w, o) {
    const L = dist(a, b); if (L < 1e-5) return this;
    this.along(a, b, o?.up);
    const uo = this.uo, vo = this.vo; this.uo = (a[0] * 1.37 + a[2] * 0.71 + a[1]) % 7; this.vo = (a[2] * 2.1 + a[0]) % 5;
    if (o?.rough && this.lod === 0) this.hewn(L, w, h, o.rough);
    else this.b(-w / 2, 0, -h / 2, w / 2, L, h / 2, { ch: o?.ch ?? Math.min(0.03, w * 0.15), grain: true, skip: o?.skip });
    this.uo = uo; this.vo = vo;
    return this.pop();
  }
  /** irregular hand-hewn timber along +Y */
  hewn(L, w, h, amt = 1) {
    const n = clamp(Math.round(L / 0.8), 1, 8), c = Math.min(w, h) * 0.18, R = this.R;
    const hw = w / 2, hh = h / 2;
    const prof = [[hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c], [-hw + c, -hh], [hw - c, -hh]];
    const base = this.vcount, ph = R() * 10, K = 9;
    let per = [0]; for (let i = 1; i <= 8; i++) per.push(per[i - 1] + Math.hypot(prof[i % 8][0] - prof[i - 1][0], prof[i % 8][1] - prof[i - 1][1]));
    for (let j = 0; j <= n; j++) {
      const t = j / n, y = t * L, bend = Math.sin(t * Math.PI) * amt * 0.012 * Math.min(L, 4);
      const ox = Math.sin(ph) * bend, oz = Math.cos(ph * 1.3) * bend;
      for (let i = 0; i <= 8; i++) {
        const p = prof[i % 8], k = 1 + (noise2(i % 8 * 1.7 + ph, t * L * 1.5) * 0.12) * amt;
        const l = Math.hypot(p[0] / hw, p[1] / hh);
        const nx = (p[0] / hw) / l, nz = (p[1] / hh) / l;
        // blend toward face normal for crisper faces
        const fx = Math.abs(p[0]) === hw ? Math.sign(p[0]) : 0, fz = Math.abs(p[1]) === hh ? Math.sign(p[1]) : 0;
        const ax = nx * 0.5 + fx * 0.6, az = nz * 0.5 + fz * 0.6, al = Math.hypot(ax, az);
        this.vertex(p[0] * k + ox, y, p[1] * k + oz, ax / al, 0, az / al, per[i] + this.uo, y + this.vo);
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < 8; i++) { const a = base + j * K + i; this.quadIdx(a, a + K, a + K + 1, a + 1); }
    for (const [j, s] of [[0, -1], [n, 1]]) {
      const ci = this.vertex(0, j ? L : 0, 0, 0, s, 0, 0, 0);
      for (let i = 0; i < 8; i++) this.vertex(prof[i][0] * 0.95, j ? L : 0, prof[i][1] * 0.95, 0, s, 0, prof[i][0], prof[i][1]);
      for (let i = 0; i < 8; i++) { const a = ci + 1 + i, b = ci + 1 + ((i + 1) % 8); if (s > 0) this.tri(ci, b, a); else this.tri(ci, a, b); }
    }
    return this;
  }

  /** round member between points */
  rod(a, b, r0, r1 = r0, seg = 8, caps = false) {
    const L = dist(a, b); if (L < 1e-5) return this;
    this.along(a, b);
    const s = this.seg(seg, r0 < 0.05 ? 3 : 4);
    const prof = caps ? [[0, 0], [r0, 0], [r1, L], [0, L]] : [[r0, 0], [r1, L]];
    this.rev(prof, s);
    return this.pop();
  }

  /** surface of revolution around Y. prof [[r,y],...] bottom->top. */
  rev(prof, seg = 12, o = {}) {
    const n = prof.length, cx = o.x || 0, cy = o.y || 0, cz = o.z || 0, arc = o.arc ?? TAU, ph = o.ph || 0;
    const crease = Math.cos(((o.crease ?? 40) * Math.PI) / 180);
    const sn = [], acc = [0]; let maxR = 0.01;
    for (let i = 0; i < n; i++) { maxR = Math.max(maxR, prof[i][0]); if (i < n - 1) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); acc.push(acc[i] + l); } }
    const circ = maxR * arc, sx = o.sx || 1, sz = o.sz || 1;
    const vn = (i, s) => { const a = sn[s], b = sn[s === i ? i - 1 : i]; if (!b || a[0] * b[0] + a[1] * b[1] < crease) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    let prev = -1, prevShared = false;
    const ring = (i, nn) => {
      const base = this.vcount; if (o.ring) o.ring(i, prof[i]);
      for (let s = 0; s <= seg; s++) {
        const a = ph + (arc * s) / seg, c = Math.cos(a), z = -Math.sin(a);
        let r = prof[i][0]; if (o.rfn) r *= o.rfn(a, i / (n - 1), s % seg);
        if (o.flat) { /* handled below */ }
        this.vertex(cx + c * r * sx, cy + prof[i][1], cz + z * r * sz, c * nn[0], nn[1], z * nn[0], (circ * s) / seg + this.uo, acc[i] + this.vo);
      }
      return base;
    };
    if (o.flat) {
      for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) {
        if (o.ring) o.ring(i, prof[i]);
        const a0 = ph + (arc * s) / seg, a1 = ph + (arc * (s + 1)) / seg, P = (k, a) => [cx + Math.cos(a) * prof[k][0] * sx, cy + prof[k][1], cz - Math.sin(a) * prof[k][0] * sz];
        const w0 = (circ / seg), u0 = s * w0 + this.uo, k0 = prof[i][0] / maxR, k1 = prof[i + 1][0] / maxR;
        this.quv(P(i, a0), P(i, a1), P(i + 1, a1), P(i + 1, a0), [u0, acc[i], u0 + w0 * k0, acc[i], u0 + (w0 * (k0 + k1)) / 2, acc[i + 1], u0 + (w0 * (k0 - k1)) / 2, acc[i + 1]]);
      }
      return this;
    }
    for (let i = 0; i < n - 1; i++) {
      const n0 = vn(i, i), n1 = vn(i + 1, i);
      const r0 = prevShared ? prev : ring(i, n0), r1 = ring(i + 1, n1);
      for (let s = 0; s < seg; s++) {
        const a = r0 + s, b = r1 + s;
        if (prof[i][0] > 1e-6) this.tri(a, a + 1, b + 1);
        if (prof[i + 1][0] > 1e-6) this.tri(a, b + 1, b);
      }
      prev = r1; prevShared = i + 1 < n - 1 && sn[i][0] * sn[i + 1][0] + sn[i][1] * sn[i + 1][1] >= crease;
    }
    return this;
  }
  cyl(x, y, z, r, h, seg = 12, r1 = r) { return this.rev(r1 > 0 ? [[r, 0], [r1, h], [0, h]] : [[r, 0], [0, h]], this.seg(seg, 5), { x, y, z }); }
  ball(x, y, z, r, seg = 10, sy = 1, sx = 1, sz = 1) {
    const s = this.seg(seg, 5), rings = Math.max(3, s >> 1), p = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (Math.PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * r * sy]); }
    return this.rev(p, s, { x, y, z, crease: 80, sx, sz });
  }
  torus(x, y, z, R, r, seg = 16, sides = 6) {
    const p = []; const ss = this.seg(sides, 3);
    for (let i = 0; i <= ss; i++) { const a = -Math.PI / 2 + (i / ss) * TAU; p.push([R + Math.cos(a) * r, Math.sin(a) * r]); }
    return this.rev(p, this.seg(seg, 6), { x, y, z, crease: 100 });
  }

  /** tube along path. rad: number | fn(t, i). o: {seg, ring(t,i), rfn(a,t,i), cap, flat, sx, sy, up} */
  tube(path, rad, o = {}) {
    const n = path.length; if (n < 2) return this;
    const seg = o.seg || 6, R = typeof rad === 'function' ? rad : () => rad;
    const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + dist(path[i], path[i - 1]));
    const total = acc[n - 1] || 1;
    let T = norm(sub(path[1], path[0]));
    let N = o.up ? norm(mad(o.up, T, -dot(o.up, T))) : basis(T)[0];
    const base = this.vcount, r0 = Math.max(R(0, 0), 0.02), circ = o.circ || r0 * TAU;
    const sx = o.sx || 1, sy = o.sy || 1;
    let B;
    for (let i = 0; i < n; i++) {
      T = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
      N = norm(mad(N, T, -dot(N, T))); B = cross(T, N);
      const t = acc[i] / total, r = R(t, i), p = path[i];
      if (o.ring) o.ring(t, i, p);
      // taper slope for normals
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), slope = (R(acc[i0] / total, i0) - R(acc[i1] / total, i1)) / ((acc[i1] - acc[i0]) || 1);
      for (let s = 0; s <= seg; s++) {
        const a = ((s % seg) / seg) * TAU + (o.ph || 0), c = Math.cos(a), z = Math.sin(a);
        const k = o.rfn ? o.rfn(a, t, i) : 1;
        const dx = N[0] * c * sx + B[0] * z * sy, dy = N[1] * c * sx + B[1] * z * sy, dz = N[2] * c * sx + B[2] * z * sy;
        let nx = N[0] * c / sx + B[0] * z / sy + T[0] * slope, ny = N[1] * c / sx + B[1] * z / sy + T[1] * slope, nz = N[2] * c / sx + B[2] * z / sy + T[2] * slope;
        const l = 1 / (Math.hypot(nx, ny, nz) || 1);
        this.vertex(p[0] + dx * r * k, p[1] + dy * r * k, p[2] + dz * r * k, nx * l, ny * l, nz * l, (s / seg) * circ + this.uo, acc[i] + this.vo);
      }
    }
    const W = seg + 1;
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * W + s; this.quadIdx(a, a + 1, a + W + 1, a + W); }
    if (o.cap) {
      const p = path[n - 1], r = R(1, n - 1);
      if (r > 1e-4) { const ci = this.vertex(p[0] + T[0] * r * 0.3, p[1] + T[1] * r * 0.3, p[2] + T[2] * r * 0.3, T[0], T[1], T[2], 0, total); const a = base + (n - 1) * W; for (let s = 0; s < seg; s++) this.tri(a + s, a + s + 1, ci); }
    }
    if (o.rfn && o.renorm !== false) this.renorm(base, (this.icount - (n - 1) * seg * 6 - (o.cap && R(1, n - 1) > 1e-4 ? seg * 3 : 0)), n, W);
    return this;
  }
  renorm(base, ifrom, rows, W) {
    this.computeNormals(base, ifrom);
    const f = this.f32;
    for (let j = 0; j < rows; j++) { // weld seam
      const a = (base + j * W) * 16 + 4, b = (base + j * W + W - 1) * 16 + 4;
      const x = f[a] + f[b], y = f[a + 1] + f[b + 1], z = f[a + 2] + f[b + 2], l = Math.hypot(x, y, z) || 1;
      f[a] = f[b] = x / l; f[a + 1] = f[b + 1] = y / l; f[a + 2] = f[b + 2] = z / l;
    }
  }

  /** Sweep a 2D profile [[x,y],..] (x right, y up) along a path with hard or soft edges. Profile CCW seen looking along -path? */
  sweep(path, prof, o = {}) {
    const n = path.length, closed = o.closed ?? false, up = o.up || [0, 1, 0];
    const P = closed ? [...prof, prof[0]] : prof;
    const fr = []; let acc = 0;
    for (let i = 0; i < n; i++) {
      if (i) acc += dist(path[i], path[i - 1]);
      const T = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
      let X = cross(T, up); if (len(X) < 1e-4) X = [1, 0, 0]; X = norm(X);
      const Y = cross(X, T);
      let k = 1;
      if (o.miter && i > 0 && i < n - 1) { const t0 = norm(sub(path[i], path[i - 1])); k = 1 / Math.max(0.5, dot(t0, T)); }
      fr.push({ T, X, Y, acc, k, s: o.scale ? o.scale(i / (n - 1), i) : 1 });
    }
    const at = (i, p) => { const f = fr[i], q = path[i], x = p[0] * f.k * f.s, y = p[1] * f.s; return [q[0] + f.X[0] * x + f.Y[0] * y, q[1] + f.X[1] * x + f.Y[1] * y, q[2] + f.X[2] * x + f.Y[2] * y]; };
    let v = 0;
    for (let e = 0; e < P.length - 1; e++) {
      const a = P[e], b = P[e + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1e-6) continue;
      // outward normal for a CCW profile (x right, y up): (dy, -dx)
      const nx = dy / l, ny = -dx / l, base = this.vcount;
      for (let i = 0; i < n; i++) {
        const f = fr[i]; if (o.ring) o.ring(i / (n - 1), i);
        const N = [f.X[0] * nx + f.Y[0] * ny, f.X[1] * nx + f.Y[1] * ny, f.X[2] * nx + f.Y[2] * ny];
        if (o.grain) { this.V(at(i, a), N, v + this.uo, f.acc + this.vo); this.V(at(i, b), N, v + l + this.uo, f.acc + this.vo); }
        else { this.V(at(i, a), N, f.acc + this.uo, v + this.vo); this.V(at(i, b), N, f.acc + this.uo, v + l + this.vo); }
      }
      // X = T x up (right of travel). cross(b-a, T): for edge going +x, cross(X, T) = -Y ... determine winding
      for (let i = 0; i < n - 1; i++) { const k = base + i * 2; this.quadIdx(k, k + 2, k + 3, k + 1); }
      v += l;
    }
    if (o.caps) {
      const tris = triangulate(prof);
      for (const [i, s] of [[0, -1], [n - 1, 1]]) {
        const N = mul(fr[i].T, s), base = this.vcount;
        for (const p of prof) this.V(at(i, p), N, p[0], p[1]);
        for (let t = 0; t < tris.length; t += 3) {
          const A = at(i, prof[tris[t]]), B = at(i, prof[tris[t + 1]]), C = at(i, prof[tris[t + 2]]);
          if (dot(cross(sub(B, A), sub(C, A)), N) >= 0) this.tri(base + tris[t], base + tris[t + 1], base + tris[t + 2]); else this.tri(base + tris[t], base + tris[t + 2], base + tris[t + 1]);
        }
      }
    }
    return this;
  }

  /** Extrude polygon in local XY (facing +Z) from z0 to z1. */
  slab(poly, z0, z1, o = {}) {
    let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area < 0 ? poly.slice().reverse() : poly;
    const tris = triangulate(P);
    const cap = (z, s) => {
      const base = this.vcount;
      for (const p of P) this.vertex(p[0], p[1], z, 0, 0, s, (o.swap ? p[1] : p[0] * s) + this.uo, (o.swap ? p[0] : p[1]) + this.vo);
      for (let t = 0; t < tris.length; t += 3) {
        const a = P[tris[t]], b = P[tris[t + 1]], c = P[tris[t + 2]], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if ((cr > 0) === (s > 0)) this.tri(base + tris[t], base + tris[t + 1], base + tris[t + 2]); else this.tri(base + tris[t], base + tris[t + 2], base + tris[t + 1]);
      }
    };
    if (o.front !== false) cap(z1, 1);
    if (o.back !== false) cap(z0, -1);
    if (o.sides !== false) {
      let u = 0;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue;
        if (o.skipBelow !== undefined && a[1] <= o.skipBelow && b[1] <= o.skipBelow) continue;
        const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
        this.quv([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [u, z1, u, z0, u + l, z0, u + l, z1], n);
        u += l;
      }
    }
    return this;
  }
  /** vertical prism from XZ polygon */
  prism(poly, y0, y1, o = {}) { return this.extrude(poly, y0, y1, o); }

  /** parametric surface */
  surf(nu, nv, fn, o = {}) {
    const W = nu + 1, P = new Array(W * (nv + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P[j * W + i] = fn(i / nu, j / nv, i, j);
    const base = this.vcount, sg = o.flip ? -1 : 1;
    // metric uv by accumulation
    const U = new Float32Array(P.length), Vv = new Float32Array(P.length);
    if (!o.uv) {
      for (let j = 0; j <= nv; j++) for (let i = 1; i <= nu; i++) U[j * W + i] = U[j * W + i - 1] + dist(P[j * W + i], P[j * W + i - 1]);
      for (let i = 0; i <= nu; i++) for (let j = 1; j <= nv; j++) Vv[j * W + i] = Vv[(j - 1) * W + i] + dist(P[j * W + i], P[(j - 1) * W + i]);
    }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = P[j * W + i];
      let il = i - 1, ir = i + 1;
      if (o.wrap) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { il = Math.max(il, 0); ir = Math.min(ir, nu); }
      let du = sub(P[j * W + ir], P[j * W + il]); const dv = sub(P[Math.min(nv, j + 1) * W + i], P[Math.max(0, j - 1) * W + i]);
      if (len(du) < 1e-7) { const jj = j === 0 ? 1 : j - 1; du = sub(P[jj * W + ir], P[jj * W + il]); }
      let n = o.nfn ? o.nfn(i / nu, j / nv, p) : mul(norm(cross(du, dv)), sg);
      if (o.pv) o.pv(i / nu, j / nv, p, n);
      if (o.uv) { const t = o.uv(i / nu, j / nv, p); this.V(p, n, t[0], t[1]); } else this.V(p, n, U[j * W + i] + this.uo, Vv[j * W + i] + this.vo);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip(i, j)) continue;
      const a = base + j * W + i;
      if (o.flip) this.quadIdx(a, a + W, a + W + 1, a + 1); else this.quadIdx(a, a + 1, a + W + 1, a + W);
    }
    return this;
  }

  // ---------- atlas quads ----------
  /** rectangle in local XY facing +Z showing an atlas cell */
  decal(name, x0, y0, x1, y1, z = 0) {
    const A = ATLAS[name]; if (!A) throw new Error('no atlas cell ' + name);
    return this.quv([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [A.u0, A.v0, A.u1, A.v0, A.u1, A.v1, A.u0, A.v1], [0, 0, 1]);
  }
  /** foliage card centred at c, spanning right r and up u (half vectors). n = shading normal or fn */
  card(name, c, r, u, n, w0 = 0, w1 = w0) {
    const A = ATLAS[name];
    const pts = [mad(mad(c, r, -1), u, -1), mad(mad(c, r, 1), u, -1), mad(mad(c, r, 1), u, 1), mad(mad(c, r, -1), u, 1)];
    const uv = [A.u0, A.v0, A.u1, A.v0, A.u1, A.v1, A.u0, A.v1];
    const i = this.vcount, ao0 = this._ao;
    for (let k = 0; k < 4; k++) {
      const nn = typeof n === 'function' ? n(pts[k]) : n;
      this._wind = k < 2 ? w0 : w1; if (this.cardAO) this._ao = k < 2 ? ao0 * this.cardAO : ao0; this._packExtra();
      if (this.cardHook) this.cardHook(pts[k], k);
      this.V(pts[k], nn, uv[k * 2], uv[k * 2 + 1]);
    }
    this._ao = ao0; this._packExtra();
    return this.quadIdx(i, i + 1, i + 2, i + 3);
  }
  /** strip card following a path (top of the cell at path[0]) */
  ribbon(name, path, side, width, o = {}) {
    const A = ATLAS[name], n = path.length, base = this.vcount;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), p = path[i], s = typeof side === 'function' ? side(t, i) : side, w = (typeof width === 'function' ? width(t) : width) / 2;
      if (o.pv) o.pv(t, i, p);
      const nn = o.n ? o.n(t, p) : norm(cross(s, sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])));
      const v = o.up ? lerp(A.v0, A.v1, t) : lerp(A.v1, A.v0, t);
      this.vertex(p[0] - s[0] * w, p[1] - s[1] * w, p[2] - s[2] * w, nn[0], nn[1], nn[2], A.u0, v);
      this.vertex(p[0] + s[0] * w, p[1] + s[1] * w, p[2] + s[2] * w, nn[0], nn[1], nn[2], A.u1, v);
    }
    for (let i = 0; i < n - 1; i++) { const a = base + i * 2; this.quadIdx(a, a + 1, a + 3, a + 2); }
    return this;
  }
  /** solid curved leaf from base p, heading dir (horizontal-ish), length L, width W */
  leaf(p, yaw, pitch, L, W, o = {}) {
    const n = o.n || (this.lod ? 2 : 4), droop = o.droop ?? 0.8, fold = o.fold ?? 0.25, shape = o.shape || 0;
    const dx = Math.cos(yaw), dz = Math.sin(yaw), sx = -dz, sz = dx;
    const base = this.vcount; let x = p[0], y = p[1], z = p[2];
    const cols = this.lod || o.simple ? 2 : 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = pitch - droop * t;
      const ca = Math.cos(a), sa = Math.sin(a);
      let w = shape === 1 ? Math.sin(Math.PI * Math.pow(t, 0.6)) : shape === 2 ? (t < 0.1 ? 0.6 + t * 4 : Math.sqrt(Math.max(0, 1 - t * t)) ) : Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ;
      if (shape === 3) w = 1 - t * 0.9;
      w = Math.max(0.02, w) * W * 0.5;
      if (o.pv) o.pv(t, y);
      const nx = -dx * sa, ny = ca, nz = -dz * sa;
      const f = fold * w;
      if (cols === 3) {
        this.vertex(x - sx * w + nx * f, y + ny * f, z - sz * w + nz * f, nx + sx * 0.4, ny, nz + sz * 0.4, -1, t);
        this.vertex(x, y, z, nx, ny, nz, 0, t);
        this.vertex(x + sx * w + nx * f, y + ny * f, z + sz * w + nz * f, nx - sx * 0.4, ny, nz - sz * 0.4, 1, t);
      } else {
        this.vertex(x - sx * w, y, z - sz * w, nx, ny, nz, -1, t); this.vertex(x + sx * w, y, z + sz * w, nx, ny, nz, 1, t);
      }
      const st = L / n, a2 = pitch - droop * (t + 0.5 / n);
      x += dx * Math.cos(a2) * st; y += Math.sin(a2) * st; z += dz * Math.cos(a2) * st;
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < cols - 1; k++) { const a = base + i * cols + k; this.quadIdx(a, a + 1, a + cols + 1, a + cols); }
    return this;
  }

  /** window pane in local XY facing +Z */
  pane(x0, y0, x1, y1, z = 0) {
    const u0 = this._u0, u1 = this._u1, w = x1 - x0, h = y1 - y0;
    this._u0 = w; this._u1 = h;
    this.quv([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, w, 0, w, h, 0, h], [0, 0, 1]);
    this._u0 = u0; this._u1 = u1; return this;
  }

  // ---------- post processing in output space ----------
  warp(fn, from = 0) {
    const f = this.f32, p = [0, 0, 0];
    for (let i = from; i < this.vcount; i++) { const o = i << 4; p[0] = f[o]; p[1] = f[o + 1]; p[2] = f[o + 2]; fn(p, i); f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2]; }
    return this;
  }
  /** multiply AO of vertices since `from` by fn(x,y,z) */
  shade(fn, from = 0) {
    const f = this.f32, w = this.u32;
    for (let i = from; i < this.vcount; i++) { const o = i << 4, e = w[o + 7]; const k = fn(f[o], f[o + 1], f[o + 2], i); w[o + 7] = ((e & 0xffffff00) | clamp(((e & 255) * k) | 0, 0, 255)) >>> 0; }
    return this;
  }
  /** append another Geo under the current transform; opts {group, tint} */
  merge(g, o = {}) {
    const base = this.vcount;
    while (base + g.vcount > this.cap) this._allocV(this.cap * 2);
    this.u32.set(g.u32.subarray(0, g.vcount * 16), base * 16); this.vmat.set(g.vmat.subarray(0, g.vcount), base);
    const m = this._m, f = this.f32, w = this.u32;
    for (let i = 0; i < g.vcount; i++) {
      const k = (base + i) << 4, x = f[k], y = f[k + 1], z = f[k + 2], a = f[k + 4], b = f[k + 5], c = f[k + 6];
      f[k] = m[0] * x + m[4] * y + m[8] * z + m[12]; f[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; f[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c, nz = m[2] * a + m[6] * b + m[10] * c, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      f[k + 4] = nx * l; f[k + 5] = ny * l; f[k + 6] = nz * l;
      if (o.group !== undefined && (w[k + 3] >>> 16) === 0xffff) w[k + 3] = ((w[k + 3] & 0xffff) | (o.group << 16)) >>> 0;
    }
    this.vcount += g.vcount;
    while (this.icount + g.icount > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    const I = this.idx, J = g.idx; let c = this.icount;
    if (this._flip) for (let i = 0; i < g.icount; i += 3) { I[c++] = base + J[i]; I[c++] = base + J[i + 2]; I[c++] = base + J[i + 1]; }
    else for (let i = 0; i < g.icount; i++) I[c++] = base + J[i];
    this.icount = c;
    return this;
  }
}

export { m4, v3, rng, noise2, clamp, lerp, smoothstep, M, AN, ATLAS };
