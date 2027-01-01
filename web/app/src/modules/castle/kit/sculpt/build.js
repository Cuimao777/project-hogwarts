// Parametric mesh builder used alongside the SDF modeller for thin or crisp carved parts.
import { sub, mad, dot, cross, len, norm, ortho, rotM, frameZ, resample, clamp, TAU, PI } from './util.js';
import { Frame } from './sdf.js';

export class Build {
  constructor(lod = 0) {
    this.lod = lod; this.P = []; this.N = []; this.I = []; this.A = []; // A: ao multiplier, grime, wear, damp
    this.F = new Frame(); this.stack = []; this.ao = 1; this.grime = 0; this.wear = 0; this.damp = 0;
  }
  L(a, b, c) { return this.lod === 0 ? a : this.lod === 1 ? b : c; }
  get nv() { return this.P.length / 3; }
  get nt() { return this.I.length / 3; }
  push(o = [0, 0, 0], opt = {}) {
    this.stack.push(this.F);
    const A = opt.axes || (opt.dir ? frameZ(opt.dir, opt.up || [0, 1, 0]) : opt.rot ? rotM(opt.rot[0] || 0, opt.rot[1] || 0, opt.rot[2] || 0) : undefined);
    this.F = this.F.child(o, A, opt.s || 1); return this;
  }
  pop() { this.F = this.stack.pop(); return this; }
  at(o, opt, fn) { if (typeof opt === 'function') { fn = opt; opt = {}; } this.push(o, opt); fn(this); return this.pop(); }
  v(x, y, z, ao = 1) {
    if (Array.isArray(x)) { ao = y ?? 1; z = x[2]; y = x[1]; x = x[0]; }
    const p = this.F.p(x, y, z), i = this.P.length / 3;
    this.P.push(p[0], p[1], p[2]); this.N.push(0, 0, 0); this.A.push(ao * this.ao, this.grime, this.wear, this.damp); return i;
  }
  t(a, b, c) { this.I.push(a, b, c); }
  q(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
  /** Accumulate smooth normals for triangles since i0. */
  smooth(i0, v0) {
    const P = this.P, N = this.N, I = this.I;
    for (let i = i0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
    }
    for (let i = v0 * 3; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 1e-20) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else N[i + 1] = 1; }
  }
  /** Flip triangles since i0 if their signed volume about c (world) is negative. */
  orient(i0, c) {
    const P = this.P, I = this.I; let vol = 0;
    for (let i = i0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3;
      const ax = P[a] - c[0], ay = P[a + 1] - c[1], az = P[a + 2] - c[2], bx = P[b] - c[0], by = P[b + 1] - c[1], bz = P[b + 2] - c[2], cx = P[d] - c[0], cy = P[d + 1] - c[1], cz = P[d + 2] - c[2];
      vol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (vol < 0) this.flip(i0);
  }
  flip(i0) { const I = this.I; for (let i = i0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }

  /**
   * Grid surface. fn(u,v,i,j) -> [x,y,z,ao?]. Front = du x dv.
   * o: {wrap (u wraps), flip, inside:[x,y,z] or out:[x,y,z] to orient, flat}
   */
  grid(nu, nv, fn, o = {}) {
    const v0 = this.nv, i0 = this.I.length, W = o.wrap ? nu : nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) { const p = fn(i / nu, j / nv, i, j); this.v(p[0], p[1], p[2], p[3] ?? 1); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip(i, j)) continue;
      const i1 = o.wrap ? (i + 1) % nu : i + 1, a = v0 + j * W + i, b = v0 + j * W + i1;
      if ((i + j) & 1) { this.t(a, b, a + W); this.t(b, b + W, a + W); } else this.q(a, b, b + W, a + W);
    }
    if (o.flip) this.flip(i0);
    if (o.inside) this.orient(i0, this.F.p(o.inside));
    if (o.face) this.face(i0, this.F.d(o.face));
    this.smooth(i0, v0);
    return v0;
  }
  face(i0, dir) {
    const P = this.P, I = this.I; let s = 0;
    for (let i = i0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      s += (uy * vz - uz * vy) * dir[0] + (uz * vx - ux * vz) * dir[1] + (ux * vy - uy * vx) * dir[2];
    }
    if (s < 0) this.flip(i0);
  }

  /**
   * Sweep along keys [[x,y,z,r,(r2)]]. r along side axis S, r2 along U.
   * o: {n, seg, side, sec(a,t)->[s,u,ao?], cap0, cap1, ao(t,a), twist, flat}
   */
  sweep(K, o = {}) {
    const n = o.n || (o.linear ? K.length - 1 : Math.max(2, (K.length - 1) * this.L(3, 2, 1)));
    const seg = o.seg || this.L(8, 5, 4);
    if (K.some((p) => p.length !== K[0].length || p.length > 4) && K.some((p) => p.length < 5)) K = K.map((p) => [p[0], p[1], p[2], p[3], p[4] ?? p[3] * (o.flat ?? 1)]);
    const pts = o.linear ? K : resample(K, n), m = pts.length - 1;
    const v0 = this.nv, i0 = this.I.length;
    let T = norm(sub(pts[1], pts[0]));
    let hint = o.side || (Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    if (Math.abs(dot(norm(hint), T)) > 0.98) hint = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
    let S = ortho(hint, T);
    const sec = o.sec;
    const ring = [];
    for (let j = 0; j <= m; j++) {
      const p = pts[j], t = j / m;
      T = norm(sub(pts[Math.min(m, j + 1)], pts[Math.max(0, j - 1)]));
      S = ortho(o.side && o.fixed ? o.side : S, T);
      const U = cross(T, S), r = Math.max(0, p[3] ?? 0.01), r2 = Math.max(0, p[4] ?? r * (o.flat ?? 1));
      const tw = (o.twist || 0) * t + (o.phase || 0);
      ring.push(this.nv);
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * TAU + tw;
        let s, u, ao = 1;
        if (sec) { const q = sec(a, t, i, j); s = q[0]; u = q[1]; ao = q[2] ?? 1; } else { s = Math.cos(a); u = Math.sin(a); }
        if (o.ao) ao *= o.ao(t, a);
        s *= r; u *= r2;
        this.v(p[0] + S[0] * s + U[0] * u, p[1] + S[1] * s + U[1] * u, p[2] + S[2] * s + U[2] * u, ao);
      }
      if (j === 0) ring.T0 = T; ring.T1 = T;
    }
    // S x U = T, so (i -> i+1) x (j -> j+1) points outward
    for (let j = 0; j < m; j++) for (let i = 0; i < seg; i++) { const a = ring[j] + i, b = ring[j] + ((i + 1) % seg); this.q(a, b, b + seg, a + seg); }
    const cap = (j, sg) => {
      const p = pts[j], r = Math.max(p[3] ?? 0, 0), c = mad(p, sg < 0 ? ring.T0 : ring.T1, sg * r * (o.capK ?? 0.6));
      const ci = this.v(c[0], c[1], c[2], o.ao ? o.ao(j / m, 0) : 1);
      for (let i = 0; i < seg; i++) { const a = ring[j] + i, b = ring[j] + ((i + 1) % seg); if (sg > 0) this.t(a, b, ci); else this.t(b, a, ci); }
    };
    if (o.cap0) cap(0, -1);
    if (o.cap1 !== false) cap(m, 1);
    this.smooth(i0, v0);
    return this;
  }
  /** Lathe around local Y. prof [[r,y,ao?]] bottom to top. */
  lathe(prof, seg, o = {}) {
    const v0 = this.nv, i0 = this.I.length, ph = o.phase || 0, sx = o.sx || 1, sz = o.sz || 1;
    if (o.hard) {
      for (let j = 0; j < prof.length - 1; j++) {
        const A = prof[j], B = prof[j + 1];
        this.grid(seg, 1, (u, v) => { const q = v ? B : A, a = u * TAU + ph; return [Math.sin(a) * q[0] * sx, q[1], Math.cos(a) * q[0] * sz, q[2] ?? 1]; }, { wrap: true });
      }
      return this;
    }
    for (const q of prof) for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU + ph, k = o.mod ? o.mod(a, q[1]) : 1; this.v(Math.sin(a) * q[0] * sx * k, q[1], Math.cos(a) * q[0] * sz * k, q[2] ?? 1); }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = v0 + j * seg + i, b = v0 + j * seg + ((i + 1) % seg); this.q(a, b, b + seg, a + seg); }
    this.smooth(i0, v0); return this;
  }
  ball(c, r, seg = 8, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    const rings = Math.max(3, Math.round(seg * 0.6));
    this.push(c, o);
    this.grid(seg, rings, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI, cb = Math.cos(b); return [Math.sin(a) * cb * r[0], Math.sin(b) * r[1], Math.cos(a) * cb * r[2], o.ao ?? 1]; }, { wrap: true });
    return this.pop();
  }
  /** Flat-shaded quad (local points, CCW). */
  quad(a, b, c, d, ao = 1) {
    const v0 = this.nv, i0 = this.I.length;
    this.v(a, ao); this.v(b, ao); this.v(c, ao); this.v(d, ao); this.q(v0, v0 + 1, v0 + 2, v0 + 3); this.smooth(i0, v0); return this;
  }
  /** Chamfered box centred at c with half extents h. */
  box(c, h, o = {}) {
    this.push(c, o);
    const ch = Math.min(o.c ?? Math.min(...h) * 0.2, Math.min(...h) * 0.9), v0 = this.nv, i0 = this.I.length;
    const P = (sx, sy, sz, ax) => { const s = [sx, sy, sz]; return [0, 1, 2].map((k) => s[k] * (k === ax ? h[k] : h[k] - ch)); };
    const emit = (pts) => {
      const w = pts.map((p) => this.F.p(p)), ctr = this.F.p(0, 0, 0);
      const n = cross(sub(w[1], w[0]), sub(w[2], w[0]));
      if (dot(n, sub(w[0], ctr)) < 0) pts = pts.slice().reverse();
      const b = this.nv; for (const p of pts) this.v(p, o.ao ?? 1);
      for (let i = 1; i < pts.length - 1; i++) this.t(b, b + i, b + i + 1);
    };
    const hard = o.soft ? false : true;
    const face = (pts) => { if (hard) { const a = this.nv, b = this.I.length; emit(pts); this.smooth(b, a); } else emit(pts); };
    const useC = ch > 0 && this.lod === 0;
    if (!useC) {
      const Q = (x, y, z) => [x * h[0], y * h[1], z * h[2]];
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const a = (ax + 1) % 3, b = (ax + 2) % 3; face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const t = [0, 0, 0]; t[ax] = s; t[a] = i; t[b] = j; return Q(...t); })); }
    } else {
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const a = (ax + 1) % 3, b = (ax + 2) % 3; face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const t = [0, 0, 0]; t[ax] = s; t[a] = i; t[b] = j; return P(t[0], t[1], t[2], ax); })); }
      const w0 = this.wear; this.wear = Math.max(w0, 0.6);
      for (let ax = 0; ax < 3; ax++) { const a = (ax + 1) % 3, b = (ax + 2) % 3;
        for (const i of [-1, 1]) for (const j of [-1, 1]) { const mk = (k, f) => { const t = [0, 0, 0]; t[ax] = k; t[a] = i; t[b] = j; return P(t[0], t[1], t[2], f); }; face([mk(-1, a), mk(-1, b), mk(1, b), mk(1, a)]); } }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face([P(x, y, z, 0), P(x, y, z, 1), P(x, y, z, 2)]);
      this.wear = w0;
    }
    if (!hard) this.smooth(i0, v0);
    return this.pop();
  }
  /**
   * Thick sheet. fn(u,v)->[x,y,z,ao?]; thick number or fn(u,v). Both sides + rim.
   */
  sheet(nu, nv, fn, thick, o = {}) {
    const W = nu + 1, G = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(fn(i / nu, j / nv));
    const at = (i, j) => G[clamp(j, 0, nv) * W + clamp(i, 0, nu)];
    const Nn = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let n = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
      if (len(n) < 1e-12) n = cross(sub(at(i + 1, j + (j < nv ? 1 : -1)), at(i - 1, j + (j < nv ? 1 : -1))), sub(at(i, j + 1), at(i, j - 1)));
      if (len(n) < 1e-12) n = o.n || [0, 0, 1];
      Nn.push(norm(n));
    }
    const th = typeof thick === 'function' ? thick : () => thick;
    const v0 = this.nv, i0 = this.I.length, cnt = W * (nv + 1);
    for (const sg of [1, -1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = j * W + i, p = G[k], n = Nn[k], t = th(i / nu, j / nv) * 0.5 * sg;
      this.v(p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t, (p[3] ?? 1) * (sg < 0 ? o.back ?? 1 : 1));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = v0 + j * W + i; this.q(a, a + 1, a + W + 1, a + W); this.q(a + cnt, a + W + cnt, a + W + 1 + cnt, a + 1 + cnt); }
    if (o.rim !== false) {
      const rim = (a, b) => this.q(b, a, a + cnt, b + cnt);
      for (let i = 0; i < nu; i++) { rim(v0 + i, v0 + i + 1); rim(v0 + nv * W + i + 1, v0 + nv * W + i); }
      for (let j = 0; j < nv; j++) { rim(v0 + (j + 1) * W, v0 + j * W); rim(v0 + j * W + nu, v0 + (j + 1) * W + nu); }
    }
    this.smooth(i0, v0); return this;
  }
  /** Extruded polygon in local XY between z0 and z1 with optional bevel. pts CCW or CW. */
  prism(pts, z0, z1, o = {}) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area < 0 ? pts.slice().reverse() : pts, n = P.length;
    let cx = 0, cy = 0; for (const p of P) { cx += p[0] / n; cy += p[1] / n; }
    const bev = o.bevel || 0, ins = o.inset ?? 0.9, dome = o.dome || 0;
    const Q = bev ? P.map((p) => [cx + (p[0] - cx) * ins, cy + (p[1] - cy) * ins]) : P;
    const zs = z1 - bev;
    // sides
    if (o.smooth) this.grid(n, 1, (u, v, i) => { const p = P[i % n]; return [p[0], p[1], v ? zs : z0]; }, { wrap: true });
    else for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], zs], [a[0], a[1], zs], o.sideAo ?? 0.9); }
    if (bev) this.grid(n, 1, (u, v, i) => { const p = (v ? Q : P)[i % n]; return [p[0], p[1], v ? z1 : zs]; }, { wrap: true });
    const capF = (R, z, sg, dm) => { const v0 = this.nv, i0 = this.I.length; const c = this.v(cx, cy, z + dm * sg); for (const p of R) this.v(p[0], p[1], z); for (let i = 0; i < n; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % n); if (sg > 0) this.t(c, a, b); else this.t(c, b, a); } this.smooth(i0, v0); };
    capF(Q, z1, 1, dome);
    if (o.back !== false) capF(P, z0, -1, 0);
    return this;
  }
  /** Append raw arrays (world space). */
  raw(P, N, I, A) {
    const b = this.nv;
    for (let i = 0; i < P.length; i++) { this.P.push(P[i]); this.N.push(N[i]); }
    for (let i = 0; i < I.length; i++) this.I.push(I[i] + b);
    if (A) for (let i = 0; i < A.length; i++) this.A.push(A[i]); else for (let i = 0; i < P.length / 3; i++) this.A.push(1, 0, 0, 0);
  }
}
