// SDF modeller for carved stone. Primitives are recorded in the current frame and rasterised into a grid.
import { add, sub, mul, mad, dot, cross, len, norm, mix, ortho, rotM, frameZ, resample, smin, smax, fbm } from './util.js';

const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** Frame: origin o, axes A=[X,Y,Z], uniform scale s. */
export class Frame {
  constructor(o = [0, 0, 0], A = I3, s = 1) { this.o = o; this.A = A; this.s = s; this.id = o[0] === 0 && o[1] === 0 && o[2] === 0 && A === I3 && s === 1; }
  p(x, y, z) { if (Array.isArray(x)) { z = x[2]; y = x[1]; x = x[0]; } const [X, Y, Z] = this.A, s = this.s, o = this.o; return [o[0] + (X[0] * x + Y[0] * y + Z[0] * z) * s, o[1] + (X[1] * x + Y[1] * y + Z[1] * z) * s, o[2] + (X[2] * x + Y[2] * y + Z[2] * z) * s]; }
  d(x, y, z) { if (Array.isArray(x)) { z = x[2]; y = x[1]; x = x[0]; } const [X, Y, Z] = this.A; return [X[0] * x + Y[0] * y + Z[0] * z, X[1] * x + Y[1] * y + Z[1] * z, X[2] * x + Y[2] * y + Z[2] * z]; }
  child(o, A = I3, s = 1) { return new Frame(this.p(o), [this.d(A[0]), this.d(A[1]), this.d(A[2])], this.s * s); }
}

function axesOf(o) {
  if (!o) return I3;
  if (o.axes) return o.axes;
  if (o.dir) return frameZ(o.dir, o.up || [0, 1, 0]);
  if (o.rot) return rotM(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0);
  return I3;
}
const boxOf = (c, A, r) => {
  const e = [0, 1, 2].map((i) => Math.abs(A[0][i]) * r[0] + Math.abs(A[1][i]) * r[1] + Math.abs(A[2][i]) * r[2]);
  return [sub(c, e), add(c, e)];
};

// ------------------------------------------------------------------ primitive evaluators (world space)
function fEll(c, A, r) {
  const cx = c[0], cy = c[1], cz = c[2], rx = r[0], ry = r[1], rz = r[2];
  if (Math.abs(rx - ry) < 1e-9 && Math.abs(rx - rz) < 1e-9) return (x, y, z) => { x -= cx; y -= cy; z -= cz; return Math.sqrt(x * x + y * y + z * z) - rx; };
  const ax = A[0][0] / rx, ay = A[0][1] / rx, az = A[0][2] / rx, bx = A[1][0] / ry, by = A[1][1] / ry, bz = A[1][2] / ry, dx = A[2][0] / rz, dy = A[2][1] / rz, dz = A[2][2] / rz;
  const ix = 1 / rx, iy = 1 / ry, iz = 1 / rz, rm = Math.min(rx, ry, rz);
  return (x, y, z) => {
    x -= cx; y -= cy; z -= cz;
    const u = x * ax + y * ay + z * az, v = x * bx + y * by + z * bz, w = x * dx + y * dy + z * dz;
    const k0 = Math.sqrt(u * u + v * v + w * w), a = u * ix, b = v * iy, d = w * iz, k1 = Math.sqrt(a * a + b * b + d * d);
    return k1 < 1e-9 ? -rm : (k0 * (k0 - 1)) / k1;
  };
}
function fCone(a, b, ra, rb) {
  const ax = a[0], ay = a[1], az = a[2], bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az, il = 1 / (bx * bx + by * by + bz * bz || 1e-12), dr = rb - ra;
  return (x, y, z) => {
    x -= ax; y -= ay; z -= az;
    let h = (x * bx + y * by + z * bz) * il; h = h < 0 ? 0 : h > 1 ? 1 : h;
    x -= bx * h; y -= by * h; z -= bz * h;
    return Math.sqrt(x * x + y * y + z * z) - (ra + dr * h);
  };
}
/** Flattened / squared cone. S,U cross-section axes; sx,sy scales; sq in 0..1 squares the section. */
function fConeF(a, b, ra, rb, S, U, sx, sy, sq = 0) {
  const ba = sub(b, a), L = len(ba) || 1e-6, T = mul(ba, 1 / L), dr = rb - ra;
  const ax = a[0], ay = a[1], az = a[2], tx = T[0], ty = T[1], tz = T[2];
  const s0 = S[0] / sx, s1 = S[1] / sx, s2 = S[2] / sx, u0 = U[0] / sy, u1 = U[1] / sy, u2 = U[2] / sy, m = Math.min(1, sx, sy);
  if (sq <= 0) return (x, y, z) => {
    x -= ax; y -= ay; z -= az;
    const t = x * tx + y * ty + z * tz, h = t < 0 ? 0 : t > L ? 1 : t / L;
    const s = x * s0 + y * s1 + z * s2, u = x * u0 + y * u1 + z * u2, w = t - h * L;
    return (Math.sqrt(s * s + u * u + w * w) - (ra + dr * h)) * m;
  };
  return (x, y, z) => {
    x -= ax; y -= ay; z -= az;
    const t = x * tx + y * ty + z * tz, h = t < 0 ? 0 : t > L ? 1 : t / L;
    const s = x * s0 + y * s1 + z * s2, u = x * u0 + y * u1 + z * u2, w = t - h * L;
    const s2_ = s * s, u2_ = u * u, w2 = w * w;
    const l2 = Math.sqrt(s2_ + u2_ + w2), l4 = Math.sqrt(Math.sqrt(s2_ * s2_ + u2_ * u2_ + w2 * w2));
    return (l2 + (l4 - l2) * sq - (ra + dr * h)) * m;
  };
}
function fBox(c, A, r, rd) {
  const cx = c[0], cy = c[1], cz = c[2], [X, Y, Z] = A, hx = r[0] - rd, hy = r[1] - rd, hz = r[2] - rd;
  const ax = X[0], ay = X[1], az = X[2], bx = Y[0], by = Y[1], bz = Y[2], dx = Z[0], dy = Z[1], dz = Z[2];
  return (x, y, z) => {
    x -= cx; y -= cy; z -= cz;
    const u = Math.abs(x * ax + y * ay + z * az) - hx, v = Math.abs(x * bx + y * by + z * bz) - hy, w = Math.abs(x * dx + y * dy + z * dz) - hz;
    const pu = u > 0 ? u : 0, pv = v > 0 ? v : 0, pw = w > 0 ? w : 0, m = u > v ? (u > w ? u : w) : v > w ? v : w;
    return Math.sqrt(pu * pu + pv * pv + pw * pw) + (m < 0 ? m : 0) - rd;
  };
}
/** Superellipsoid-ish blend between ellipsoid and box (sq 0..1). */
function fSq(c, A, r, sq) {
  const cx = c[0], cy = c[1], cz = c[2], rx = r[0], ry = r[1], rz = r[2], rm = Math.min(rx, ry, rz);
  const ax = A[0][0] / rx, ay = A[0][1] / rx, az = A[0][2] / rx, bx = A[1][0] / ry, by = A[1][1] / ry, bz = A[1][2] / ry, dx = A[2][0] / rz, dy = A[2][1] / rz, dz = A[2][2] / rz;
  return (x, y, z) => {
    x -= cx; y -= cy; z -= cz;
    const u = x * ax + y * ay + z * az, v = x * bx + y * by + z * bz, w = x * dx + y * dy + z * dz;
    const uu = u * u, vv = v * v, ww = w * w;
    const l2 = Math.sqrt(uu + vv + ww), l4 = Math.sqrt(Math.sqrt(uu * uu + vv * vv + ww * ww));
    const l = l2 + (l4 - l2) * sq;
    if (l2 < 1e-6) return -rm;
    // approximate metric scale along this direction
    const g = Math.sqrt(uu / (rx * rx) + vv / (ry * ry) + ww / (rz * rz));
    return ((l - 1) * l2) / g;
  };
}

/** 2D polygon signed distance, baked to a small grid for speed. */
export function poly2(pts, res = 96, pad = 0.15) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const ext = Math.max(x1 - x0, y1 - y0), m = ext * pad; x0 -= m; y0 -= m; x1 += m; y1 += m;
  const h = Math.max(x1 - x0, y1 - y0) / res, nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1;
  const G = new Float32Array(nx * ny), n = pts.length;
  const E = new Float64Array(n * 5);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1]; E.set([a[0], a[1], ex, ey, 1 / (ex * ex + ey * ey || 1e-12)], i * 5); }
  for (let j = 0; j < ny; j++) {
    const y = y0 + j * h;
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * h; let d = 1e18, s = 1;
      for (let e = 0; e < n * 5; e += 5) {
        const wx = x - E[e], wy = y - E[e + 1], ex = E[e + 2], ey = E[e + 3];
        let t = (wx * ex + wy * ey) * E[e + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = wx - ex * t, qy = wy - ey * t, q = qx * qx + qy * qy; if (q < d) d = q;
        const c1 = wy >= 0, c2 = wy < ey, c3 = ex * wy > ey * wx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
      }
      G[j * nx + i] = s * Math.sqrt(d);
    }
  }
  const ih = 1 / h;
  const f = (x, y) => {
    let fx = (x - x0) * ih, fy = (y - y0) * ih, ex = 0, ey = 0;
    if (fx < 0) { ex = -fx; fx = 0; } else if (fx > nx - 1.001) { ex = fx - nx + 1.001; fx = nx - 1.001; }
    if (fy < 0) { ey = -fy; fy = 0; } else if (fy > ny - 1.001) { ey = fy - ny + 1.001; fy = ny - 1.001; }
    const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, o = j * nx + i;
    const a = G[o] + (G[o + 1] - G[o]) * u, b = G[o + nx] + (G[o + nx + 1] - G[o + nx]) * u;
    const d = a + (b - a) * v;
    return ex || ey ? d + Math.sqrt(ex * ex + ey * ey) * h : d;
  };
  f.bounds = [x0 + m, y0 + m, x1 - m, y1 - m];
  return f;
}

// ------------------------------------------------------------------ modeller
export class Sculpt {
  constructor(k = 0.03) {
    this.root = { kids: [], k: 0, op: 0 };
    this.cur = this.root; this.k = k;
    this.F = new Frame(); this.stack = [];
    this.paints = [];
  }
  // ---- frames
  push(o = [0, 0, 0], opt = {}) {
    this.stack.push(this.F);
    this.F = this.F.child(o, axesOf(opt), opt.s || 1); return this;
  }
  pop() { this.F = this.stack.pop(); return this; }
  at(o, opt, fn) { if (typeof opt === 'function') { fn = opt; opt = {}; } this.push(o, opt); fn(this); return this.pop(); }
  both(fn) { fn(1); fn(-1); return this; }
  W(p) { return this.F.p(p); }

  _op(f, min, max, o = {}, r = 0.05) {
    const s = this.F.s, op = o.op === 'sub' || o.sub ? 1 : o.op === 'int' ? 2 : o.op === 'disp' ? 3 : 0;
    const k = (o.k ?? this.k) * s;
    const n = { f, min, max, k, op, r, noSkip: o.noSkip };
    this.cur.kids.push(n); return this;
  }
  _ax(o) { const A = axesOf(o); return this.F.id ? A : [this.F.d(A[0]), this.F.d(A[1]), this.F.d(A[2])]; }

  /** Group: children combine among themselves, then with the parent. */
  group(o, fn) {
    if (typeof o === 'function') { fn = o; o = {}; }
    const s = this.F.s, prev = this.cur, k0 = this.k;
    const g = { kids: [], k: (o.k ?? this.k) * s, op: o.op === 'sub' || o.sub ? 1 : o.op === 'int' ? 2 : 0 };
    this.cur = g; if (o.ik !== undefined) this.k = o.ik;
    fn(this);
    this.cur = prev; this.k = k0;
    if (finishGroup(g)) prev.kids.push(g);
    return this;
  }

  ball(c, r, o) { const C = this.F.p(c), R = r * this.F.s; return this._op(fEll(C, I3, [R, R, R]), [C[0] - R, C[1] - R, C[2] - R], [C[0] + R, C[1] + R, C[2] + R], o, R); }
  ell(c, r, o = {}) {
    if (typeof r === 'number') return this.ball(c, r, o);
    const C = this.F.p(c), A = this._ax(o), R = mul(r, this.F.s), [mn, mx] = boxOf(C, A, R);
    return this._op(o.sq ? fSq(C, A, R, o.sq) : fEll(C, A, R), mn, mx, o, Math.min(...R));
  }
  /** Ellipsoid spanning a->b with cross radii rx, ry. */
  limb(a, b, rx, ry = rx, o = {}) {
    const d = sub(b, a), L = len(d);
    return this.ell(mix(a, b, 0.5), [rx, ry, L / 2 + (o.ext ?? 0)], { ...o, dir: d });
  }
  box(c, half, o = {}) {
    const C = this.F.p(c), A = this._ax(o), R = mul(half, this.F.s), [mn, mx] = boxOf(C, A, R);
    const rd = Math.min((o.r ?? 0.01) * this.F.s, Math.min(...R));
    return this._op(fBox(C, A, R, rd), mn, mx, o, Math.min(...R));
  }
  _cone(a, b, ra, rb, o) {
    const A = this.F.p(a), B = this.F.p(b), s = this.F.s; let Ra = ra * s, Rb = rb * s;
    if (o.flat || o.sq) {
      const [sx, sy] = o.flat || [1, 1];
      const T = norm(sub(B, A));
      let hint = this.F.d(o.side || [1, 0, 0]);
      if (Math.abs(dot(hint, T)) > 0.97) hint = this.F.d(Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
      const S = ortho(hint, T), U = cross(T, S);
      const e = [0, 1, 2].map((i) => Math.hypot(S[i] * sx, U[i] * sy, T[i]) * (o.sq ? 1.15 : 1));
      const min = [0, 1, 2].map((i) => Math.min(A[i] - e[i] * Ra, B[i] - e[i] * Rb)), max = [0, 1, 2].map((i) => Math.max(A[i] + e[i] * Ra, B[i] + e[i] * Rb));
      return { f: fConeF(A, B, Ra, Rb, S, U, sx, sy, o.sq || 0), min, max, r: Math.max(Ra, Rb) * Math.min(sx, sy) };
    }
    return { f: fCone(A, B, Ra, Rb), min: [0, 1, 2].map((i) => Math.min(A[i] - Ra, B[i] - Rb)), max: [0, 1, 2].map((i) => Math.max(A[i] + Ra, B[i] + Rb)), r: Math.max(Ra, Rb) };
  }
  cone(a, b, ra, rb = ra, o = {}) { const c = this._cone(a, b, ra, rb, o); return this._op(c.f, c.min, c.max, o, c.r); }
  /** Smooth tube through [[x,y,z,r,(sx,sy)]]. o.flat=[sx,sy], o.side, o.n segments. */
  tube(K, o = {}) {
    const n = o.n || Math.max(2, (K.length - 1) * (o.sub_ || 3));
    const pts = o.linear ? K : resample(K, n);
    const g = { kids: [], k: (o.k ?? this.k) * this.F.s, op: o.op === 'sub' || o.sub ? 1 : 0 };
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      let oo = o;
      if (A.length > 4) oo = { ...o, flat: [(A[4] + B[4]) / 2, ((A[5] ?? 1) + (B[5] ?? 1)) / 2] };
      const c = this._cone(A, B, Math.max(1e-4, A[3]), Math.max(1e-4, B[3]), oo);
      c.k = 0; c.op = 0; g.kids.push(c);
    }
    if (finishGroup(g)) this.cur.kids.push(g);
    return this;
  }
  /** Tube with elliptical section: keys [[x,y,z,halfW,halfH]]. */
  sweepE(K, o = {}) {
    return this.tube(K.map((k) => { const r = Math.min(k[3], k[4]); return [k[0], k[1], k[2], r, k[3] / r, k[4] / r]; }), { side: [1, 0, 0], ...o });
  }
  /** Cylinder / frustum along local Y from c (base) with height h. */
  cyl(c, r0, r1, h, o = {}) {
    const C = this.F.p(c), A = this._ax(o), s = this.F.s, R0 = r0 * s, R1 = r1 * s, H = h * s, rd = (o.r ?? 0.005) * s;
    const mid = mad(C, A[1], H / 2), rm = Math.max(R0, R1), [mn, mx] = boxOf(mid, A, [rm, H / 2, rm]);
    const [X, Y, Z] = A, sl = (R1 - R0) / H, cs = 1 / Math.sqrt(1 + sl * sl);
    return this._op((x, y, z) => {
      x -= C[0]; y -= C[1]; z -= C[2];
      const u = x * X[0] + y * X[1] + z * X[2], v = x * Y[0] + y * Y[1] + z * Y[2], w = x * Z[0] + y * Z[1] + z * Z[2];
      const t = v < 0 ? 0 : v > H ? 1 : v / H;
      const a = (Math.sqrt(u * u + w * w) - (R0 + (R1 - R0) * t)) * cs + rd, b = Math.abs(v - H / 2) - H / 2 + rd;
      const pa = a > 0 ? a : 0, pb = b > 0 ? b : 0;
      return Math.sqrt(pa * pa + pb * pb) + Math.min(Math.max(a, b), 0) - rd;
    }, mn, mx, o, rm);
  }
  /** Wrap a local-space function into world space. */
  _wrap(f) {
    const F = this.F; if (F.id) return f;
    const [X, Y, Z] = F.A, [ox, oy, oz] = F.o, s = F.s, is = 1 / s;
    const a0 = X[0] * is, a1 = X[1] * is, a2 = X[2] * is, b0 = Y[0] * is, b1 = Y[1] * is, b2 = Y[2] * is, c0 = Z[0] * is, c1 = Z[1] * is, c2 = Z[2] * is;
    return (x, y, z) => { x -= ox; y -= oy; z -= oz; return f(x * a0 + y * a1 + z * a2, x * b0 + y * b1 + z * b2, x * c0 + y * c1 + z * c2) * s; };
  }
  _wbox(min, max) {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) { const p = this.F.p(i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]); for (let c = 0; c < 3; c++) { if (p[c] < mn[c]) mn[c] = p[c]; if (p[c] > mx[c]) mx[c] = p[c]; } }
    return [mn, mx];
  }
  /** Custom local SDF. */
  fn(f, min, max, o = {}) { const [mn, mx] = this._wbox(min, max); return this._op(this._wrap(f), mn, mx, { noSkip: true, ...o }, (o.size || 0.05) * this.F.s); }
  /** Displacement: adds f(x,y,z) to the field inside the box (positive carves in). */
  disp(f, min, max, amp = 0.02) {
    const [mn, mx] = this._wbox(min, max);
    this.cur.kids.push({ f: this._wrap(f), min: mn, max: mx, k: amp * this.F.s, op: 3, r: 1 }); return this;
  }
  /** Keep the side opposite n (n points to the removed side). */
  clip(p, n, o = {}) {
    const P = this.F.p(p), N = norm(this.F.d(n)), d0 = dot(P, N);
    const b = this.bounds(this.cur);
    return this._op((x, y, z) => x * N[0] + y * N[1] + z * N[2] - d0, b.min, b.max, { k: 0, ...o, op: 'int' });
  }
  /** Paint extra occlusion / grime in a sphere (world via frame). */
  paint(c, r, o = {}) { this.paints.push({ c: this.F.p(c), r: r * this.F.s, ao: o.ao ?? 1, grime: o.grime || 0, damp: o.damp || 0, wear: o.wear || 0 }); return this; }

  // ---- evaluation
  bounds(g = this.root) {
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (const p of g.kids) if (p.op === 0) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p.min[i] - p.k * 0.25); max[i] = Math.max(max[i], p.max[i] + p.k * 0.25); }
    return { min, max };
  }
  eval(x, y, z) { return evalNode(this.root, x, y, z); }
  /** Find the surface along a ray in the current frame; returns local point. */
  hit(from, dir, maxD = 2) {
    const A = this.F.p(from), D = norm(this.F.d(dir)); let t = 0; const md = maxD * this.F.s;
    for (let i = 0; i < 160 && t < md; i++) { const e = this.eval(A[0] + D[0] * t, A[1] + D[1] * t, A[2] + D[2] * t); if (e < 1e-4) break; t += Math.max(e * 0.7, md / 400); }
    const l = norm(dir); return mad(from, l, Math.min(t, md) / this.F.s);
  }

  voxelize(h, o = {}) {
    const H = Array.isArray(h) ? h : [h, h, h], hm = Math.max(...H);
    const B = o.bounds || this.bounds();
    const band = o.band || hm * 3;
    const org = B.min.map((v, i) => v - 2.5 * H[i]);
    const n = [0, 1, 2].map((i) => Math.ceil((B.max[i] - org[i]) / H[i] + 2.5) + 1);
    const G = { D: new Float32Array(n[0] * n[1] * n[2]).fill(band), o: org, h: H, nx: n[0], ny: n[1], nz: n[2], band, hm };
    rasterGroup(G, this.root, G.D, [0, 0, 0], n);
    // seal the border
    const { D, nx, ny, nz } = G;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const r = (k * ny + j) * nx;
      if (k === 0 || j === 0 || k === nz - 1 || j === ny - 1) D.fill(band, r, r + nx); else { D[r] = band; D[r + nx - 1] = band; }
    }
    return G;
  }
}

function finishGroup(g) {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; let r = 0, any = false;
  for (const p of g.kids) if (p.op === 0) { any = true; r = Math.max(r, p.r); for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p.min[i] - p.k * 0.25); max[i] = Math.max(max[i], p.max[i] + p.k * 0.25); } }
  g.min = min; g.max = max; g.r = r; return any;
}

function evalNode(g, x, y, z) {
  let d = 1;
  for (const p of g.kids) {
    const m = p.k + 0.05;
    const ox = Math.max(p.min[0] - x, x - p.max[0]), oy = Math.max(p.min[1] - y, y - p.max[1]), oz = Math.max(p.min[2] - z, z - p.max[2]);
    const ob = Math.max(ox, oy, oz);
    if (ob > m) { if (p.op === 0 && ob < d) d = ob; continue; }
    const e = p.kids ? evalNode(p, x, y, z) : p.f(x, y, z);
    if (p.op === 0) d = smin(d, e, p.k); else if (p.op === 1) d = smax(d, -e, p.k); else if (p.op === 2) d = smax(d, e, p.k); else d += e;
  }
  return d;
}

function range(G, p, m, base, dim, out) {
  for (let i = 0; i < 3; i++) {
    out[i] = Math.max(base[i], Math.floor((p.min[i] - m - G.o[i]) / G.h[i]));
    out[i + 3] = Math.min(base[i] + dim[i] - 1, Math.ceil((p.max[i] + m - G.o[i]) / G.h[i]));
    if (out[i] > out[i + 3]) return false;
  }
  return true;
}

function rasterGroup(G, g, D, base, dim) {
  const [hx, hy, hz] = G.h, [ox, oy, oz] = G.o, sx = dim[0], sxy = dim[0] * dim[1], R = [0, 0, 0, 0, 0, 0];
  for (const p of g.kids) {
    const k = p.k, op = p.op;
    const m = op === 2 ? 1e9 : k + G.band;
    if (!range(G, p, m, base, dim, R)) continue;
    const ik = k > 0 ? 0.25 / k : 0;
    if (p.kids) {
      const b2 = [R[0], R[1], R[2]], d2 = [R[3] - R[0] + 1, R[4] - R[1] + 1, R[5] - R[2] + 1];
      const T = new Float32Array(d2[0] * d2[1] * d2[2]).fill(G.band + k);
      rasterGroup(G, p, T, b2, d2);
      let t = 0;
      for (let c = R[2]; c <= R[5]; c++) for (let b = R[1]; b <= R[4]; b++) {
        let idx = (c - base[2]) * sxy + (b - base[1]) * sx + (R[0] - base[0]);
        for (let a = R[0]; a <= R[3]; a++, idx++, t++) {
          let e = T[t], d = D[idx];
          if (op === 0) { const df = d - e, ad = df < 0 ? -df : df, mn = df < 0 ? d : e; D[idx] = ad < k ? mn - (k - ad) * (k - ad) * ik : mn; }
          else { if (op === 1) e = -e; const df = d - e, ad = df < 0 ? -df : df, mxv = df > 0 ? d : e; D[idx] = ad < k ? mxv + (k - ad) * (k - ad) * ik : mxv; }
        }
      }
      continue;
    }
    const far = G.band + 2 * k + hx;
    const f = p.f, x0 = ox + R[0] * hx, deep = -(p.r * 1.5 + k), jump = p.noSkip ? 0 : 0.6 / hx;
    for (let c = R[2]; c <= R[5]; c++) {
      const z = oz + c * hz;
      for (let b = R[1]; b <= R[4]; b++) {
        const y = oy + b * hy;
        let idx = (c - base[2]) * sxy + (b - base[1]) * sx + (R[0] - base[0]), x = x0;
        const end = idx + (R[3] - R[0]);
        if (op === 0) {
          // far outside the primitive, stride over cells that cannot be affected
          if (k > 0) for (; idx <= end; idx++, x += hx) { const d = D[idx]; if (d < deep) continue; const e = f(x, y, z), df = d - e; if (df >= k) D[idx] = e; else if (df > -k) { const q = k - (df < 0 ? -df : df); D[idx] = (df < 0 ? d : e) - q * q * ik; } else if (e > far) { const s = ((e - far) * jump) | 0; idx += s; x += s * hx; } }
          else for (; idx <= end; idx++, x += hx) { const d = D[idx]; if (d < deep) continue; const e = f(x, y, z); if (e < d) D[idx] = e; else if (e > far) { const s = ((e - far) * jump) | 0; idx += s; x += s * hx; } }
        } else if (op === 1) {
          for (; idx <= end; idx++, x += hx) { const d = D[idx]; if (d >= G.band) continue; const e = -f(x, y, z), df = e - d; if (df >= k) D[idx] = e; else if (df > -k) { const q = k - (df < 0 ? -df : df); D[idx] = (df > 0 ? e : d) + q * q * ik; } }
        } else if (op === 2) {
          for (; idx <= end; idx++, x += hx) { const d = D[idx]; if (d >= G.band) continue; const e = f(x, y, z), df = e - d; if (df >= k) D[idx] = e; else if (df > -k) { const q = k - (df < 0 ? -df : df); D[idx] = (df > 0 ? e : d) + q * q * ik; } }
        } else {
          const lim = k * 2 + G.hm * 2;
          for (; idx <= end; idx++, x += hx) { const d = D[idx]; if (d > lim || d < -lim) continue; D[idx] = d + f(x, y, z); }
        }
      }
    }
  }
}

export function sample(G, x, y, z) {
  let fx = (x - G.o[0]) / G.h[0], fy = (y - G.o[1]) / G.h[1], fz = (z - G.o[2]) / G.h[2];
  const nx = G.nx, ny = G.ny, nz = G.nz;
  if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return G.band;
  const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, D = G.D, s = nx * ny, a = k * s + j * nx + i;
  const c00 = D[a] + (D[a + 1] - D[a]) * u, c10 = D[a + nx] + (D[a + nx + 1] - D[a + nx]) * u;
  const c01 = D[a + s] + (D[a + s + 1] - D[a + s]) * u, c11 = D[a + s + nx] + (D[a + s + nx + 1] - D[a + s + nx]) * u;
  const c0 = c00 + (c10 - c00) * v, c1 = c01 + (c11 - c01) * v;
  return c0 + (c1 - c0) * w;
}

/** Weathering displacement over the whole grid near the surface. */
export function weather(G, amp, freq, seed = 0) {
  const { D, o, h, nx, ny, nz } = G, lim = amp * 2 + G.hm * 1.5;
  let idx = 0;
  for (let k = 1; k < nz - 1; k++) { const z = (o[2] + k * h[2]) * freq + seed * 3.1;
    for (let j = 1; j < ny - 1; j++) { const y = (o[1] + j * h[1]) * freq + seed * 1.3; idx = (k * ny + j) * nx + 1;
      for (let i = 1; i < nx - 1; i++, idx++) { const d = D[idx]; if (d > lim || d < -lim) continue; const x = (o[0] + i * h[0]) * freq + seed; D[idx] = d + fbm(x, y, z) * amp; } } }
}
