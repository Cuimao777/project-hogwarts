// Geometry helpers for the Ravenclaw common room: fast sculpt grids, lofts, curves, stars.
import { v3, clamp, lerp, saturate, PI, TAU, spline, noise2 } from '../kit.js';

// cut off far tails: denormal results are very slow
export const G = (x, w) => { const q = (x * x) / (w * w); return q > 16 ? 0 : Math.exp(-q); };
export const G2 = (x, y, wx, wy) => { const q = (x * x) / (wx * wx) + (y * y) / (wy * wy); return q > 16 ? 0 : Math.exp(-q); };
export const smax = (a, b, k) => { const h = saturate(0.5 + (0.5 * (a - b)) / k); return lerp(b, a, h) + k * h * (1 - h); };
export const wrapA = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };

/** Monotone-ish cubic interpolation through a table of rows [[x, ...vals]]. Returns fn(x, out). */
export function curve(rows) {
  const n = rows.length, D = rows[0].length - 1;
  const X = rows.map((r) => r[0]);
  const M = rows.map((r, i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(n - 1, i + 1)], m = [];
    for (let d = 1; d <= D; d++) {
      let s = (b[d] - a[d]) / (b[0] - a[0] || 1);
      if (i > 0 && i < n - 1) { const s0 = (r[d] - a[d]) / (r[0] - a[0]), s1 = (b[d] - r[d]) / (b[0] - r[0]); if (s0 * s1 <= 0) s = 0; else s = clamp(s, -3 * Math.min(Math.abs(s0), Math.abs(s1)), 3 * Math.min(Math.abs(s0), Math.abs(s1))); }
      m.push(s);
    }
    return m;
  });
  const tmp = new Array(D).fill(0);
  return (x, out = tmp) => {
    if (x <= X[0]) { for (let d = 0; d < D; d++) out[d] = rows[0][d + 1]; return out; }
    if (x >= X[n - 1]) { for (let d = 0; d < D; d++) out[d] = rows[n - 1][d + 1]; return out; }
    let i = 0; while (X[i + 1] < x) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    for (let d = 0; d < D; d++) out[d] = h00 * rows[i][d + 1] + h10 * h * M[i][d] + h01 * rows[i + 1][d + 1] + h11 * h * M[i + 1][d];
    return out;
  };
}
export const curve1 = (rows) => { const c = curve(rows); return (x) => c(x)[0]; };

/** Dense lookup of a multi-channel curve. */
export function lut(rows, N = 256) {
  const c = curve(rows), x0 = rows[0][0], x1 = rows[rows.length - 1][0], D = rows[0].length - 1, T = new Float32Array((N + 1) * D), o = new Array(D);
  for (let i = 0; i <= N; i++) { c(lerp(x0, x1, i / N), o); for (let d = 0; d < D; d++) T[i * D + d] = o[d]; }
  return (x, out = o) => {
    let f = ((x - x0) / (x1 - x0)) * N; f = f < 0 ? 0 : f > N - 1e-4 ? N - 1e-4 : f;
    const i = f | 0, t = f - i, b = i * D;
    for (let d = 0; d < D; d++) out[d] = T[b + d] + (T[b + D + d] - T[b + d]) * t;
    return out;
  };
}

/**
 * Fast grid surface. fn(u, v, o) fills o.x,o.y,o.z and optionally o.ao, o.c (shade), o.dirt, o.wear, o.s, o.t (uv).
 * o: { wrap, face:[x,y,z]|fn(x,y,z), flip, uv:[su,sv], both, skip(i,j), cav (curvature occlusion gain), raw }
 * Default winding: normal = dU x dV.
 */
let SP = new Float32Array(3 * 4096), SA = new Float32Array(6 * 4096), SN = new Float32Array(3 * 4096), SW = new Float32Array(4096);
const GO = { x: 0, y: 0, z: 0, ao: 1, c: 1, dirt: 0, wear: 0, s: 0, t: 0, sway: 0 };
const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
export function grid(k, nu, nv, fn, opt = {}) {
  const W = nu + 1, N = W * (nv + 1);
  if (N > SW.length) { const n = N * 2; SP = new Float32Array(n * 3); SA = new Float32Array(n * 6); SN = new Float32Array(n * 3); SW = new Float32Array(n); }
  const P = SP, A = SA, Nm = SN; Nm.fill(0, 0, N * 3);
  let sway = false;
  const o = GO;
  const su = opt.uv ? opt.uv[0] : 1, sv = opt.uv ? opt.uv[1] : 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv;
    o.ao = 1; o.c = 1; o.dirt = 0; o.wear = 0; o.s = u * su; o.t = v * sv; o.sway = 0;
    fn(u, v, o, i, j);
    const q = j * W + i;
    P[q * 3] = o.x; P[q * 3 + 1] = o.y; P[q * 3 + 2] = o.z;
    const b = q * 6; A[b] = o.ao; A[b + 1] = o.c; A[b + 2] = o.dirt; A[b + 3] = o.wear; A[b + 4] = o.s; A[b + 5] = o.t;
    SW[q] = o.sway; if (o.sway) sway = true;
  }
  const wrap = !!opt.wrap;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = (j * W + i) * 3, b = a + 3, c = a + W * 3 + 3, d = a + W * 3;
    const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    Nm[a] += nx; Nm[a + 1] += ny; Nm[a + 2] += nz; Nm[b] += nx; Nm[b + 1] += ny; Nm[b + 2] += nz;
    Nm[c] += nx; Nm[c + 1] += ny; Nm[c + 2] += nz; Nm[d] += nx; Nm[d + 1] += ny; Nm[d + 2] += nz;
  }
  if (wrap) for (let j = 0; j <= nv; j++) { const a = j * W * 3, b = a + nu * 3; for (let e = 0; e < 3; e++) { const s = Nm[a + e] + Nm[b + e]; Nm[a + e] = Nm[b + e] = s; } }
  if (opt.poles) for (const j of [0, nv]) {
    const a = j * W * 3, b = a + ((nu >> 1) * 3);
    if (Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) < 1e-5) { let x = 0, y = 0, z = 0; for (let i = 0; i < nu; i++) { x += Nm[a + i * 3]; y += Nm[a + i * 3 + 1]; z += Nm[a + i * 3 + 2]; } for (let i = 0; i <= nu; i++) { Nm[a + i * 3] = x; Nm[a + i * 3 + 1] = y; Nm[a + i * 3 + 2] = z; } }
  }
  let sg = opt.flip ? -1 : 1;
  if (opt.face) {
    let acc = 0; const step = Math.max(1, (N / 23) | 0);
    for (let q = step >> 1; q < N; q += step) {
      const e = q * 3, h = typeof opt.face === 'function' ? opt.face(P[e], P[e + 1], P[e + 2]) : opt.face;
      const l = Math.hypot(Nm[e], Nm[e + 1], Nm[e + 2]) || 1;
      acc += (Nm[e] * h[0] + Nm[e + 1] * h[1] + Nm[e + 2] * h[2]) / l;
    }
    sg = acc < 0 ? -1 : 1;
  }
  for (let q = 0; q < N; q++) { const e = q * 3, l = (Math.hypot(Nm[e], Nm[e + 1], Nm[e + 2]) || 1) * sg; Nm[e] /= l; Nm[e + 1] /= l; Nm[e + 2] /= l; }
  if (opt.cav) {
    const r = opt.cavR || 2;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const e = (j * W + i) * 3; let acc = 0, cnt = 0;
      const il = wrap ? (i - r + nu) % nu : Math.max(0, i - r), ir = wrap ? (i + r) % nu : Math.min(nu, i + r);
      const nb = [j * W + il, j * W + ir, Math.max(0, j - r) * W + i, Math.min(nv, j + r) * W + i];
      for (const m of nb) { const f = m * 3, dx = P[f] - P[e], dy = P[f + 1] - P[e + 1], dz = P[f + 2] - P[e + 2], l = Math.hypot(dx, dy, dz); if (l > 1e-7) { acc += (dx * Nm[e] + dy * Nm[e + 1] + dz * Nm[e + 2]) / l; cnt++; } }
      if (cnt) { const cv = acc / cnt; A[(j * W + i) * 6] *= 1 - saturate(cv * opt.cav) * 0.6; if (opt.cavWear) A[(j * W + i) * 6 + 3] = Math.max(A[(j * W + i) * 6 + 3], saturate(-cv * opt.cavWear)); }
    }
  }
  const saved = k.save(), t0 = k.tint, ao0 = k._ao, w0 = k._wear, d0 = k._moss, s0 = k._wind, c0 = k._color;
  const uo = opt.raw ? 0 : k.uvOff[0], vo = opt.raw ? 0 : k.uvOff[1];
  const need = k.icount + nu * nv * (opt.both ? 12 : 6);
  if (need > k.idx.length) { const n = new Uint32Array(Math.max(need, k.idx.length * 2)); n.set(k.idx); k.idx = n; }
  const emit = (s) => {
    const base = k.vcount;
    let lc = 1; k._color = c0;
    for (let q = 0; q < N; q++) {
      const e = q * 3, b = q * 6, c = A[b + 1];
      const dd = A[b + 2] > d0 ? A[b + 2] : d0, ww = A[b + 3] > w0 ? A[b + 3] : w0;
      k._extra = (u8(ao0 * A[b]) | (u8(sway ? SW[q] : s0) << 8) | (u8(ww) << 16) | (u8(dd) << 24)) >>> 0;
      if (c !== lc) { lc = c; k._color = c === 1 ? c0 : (u8(t0[0] * c) | (u8(t0[1] * c) << 8) | (u8(t0[2] * c) << 16) | (u8(t0[3]) << 24)) >>> 0; }
      k.vertex(P[e], P[e + 1], P[e + 2], Nm[e] * s, Nm[e + 1] * s, Nm[e + 2] * s, A[b + 4] + uo, A[b + 5] + vo);
    }
    const flip = (sg * s < 0) !== !!k._flip, I = k.idx; let n = k.icount;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (opt.skip && opt.skip(i, j)) continue;
      const a = base + j * W + i, b = flip ? a + W : a + 1, c = a + W + 1, d = flip ? a + 1 : a + W;
      I[n++] = a; I[n++] = b; I[n++] = c; I[n++] = a; I[n++] = c; I[n++] = d;
    }
    k.icount = n;
  };
  emit(1); if (opt.both) emit(-1);
  k.load(saved);
}

/** Sampled path with parallel-transport frames. pts: control points. */
export function path(pts, n = 16, ref = [0, 0, 1], smooth = true) {
  const dense = smooth && pts.length > 2 ? spline(pts, 8) : pts;
  const acc = [0]; for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + v3.dist(dense[i], dense[i - 1]));
  const L = acc[acc.length - 1] || 1e-6, S = [];
  let seg = 0;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * L; while (seg < dense.length - 2 && acc[seg + 1] < d) seg++;
    S.push(v3.lerp(dense[seg], dense[seg + 1], saturate((d - acc[seg]) / (acc[seg + 1] - acc[seg] || 1))));
  }
  const F = []; let prev = ref;
  for (let i = 0; i <= n; i++) {
    const T = v3.norm(v3.sub(S[Math.min(n, i + 1)], S[Math.max(0, i - 1)]));
    let N = v3.mad(prev, T, -v3.dot(prev, T));
    if (v3.len(N) < 1e-4) N = v3.cross(T, Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    N = v3.norm(N); prev = N;
    F.push({ p: S[i], T, N, B: v3.cross(T, N) });
  }
  F.L = L;
  F.at = (t) => F[clamp(Math.round(t * n), 0, n)];
  return F;
}

/**
 * Lofted tube along a path. rad(t, a, o) -> r or [rb, rn] (half extents along B and N).
 * a = 0 points along N, a = PI/2 along B.
 */
export function loft(k, F, nu, rad, opt = {}) {
  const nv = F.length - 1;
  return grid(k, nu, nv, (u, v, o, i, j) => {
    const f = F[j], a = u * TAU + (opt.phase || 0);
    let r = rad(v, a, o, f), rb, rn;
    if (typeof r === 'number') rb = rn = r; else { rb = r[0]; rn = r[1]; }
    const ca = Math.cos(a) * rn, sa = Math.sin(a) * rb;
    o.x = f.p[0] + f.N[0] * ca + f.B[0] * sa; o.y = f.p[1] + f.N[1] * ca + f.B[1] * sa; o.z = f.p[2] + f.N[2] * ca + f.B[2] * sa;
    o.s = u * (opt.us || 0.3); o.t = v * F.L;
  }, { wrap: true, poles: true, ...opt, face: undefined, flip: !!opt.flip });
}
// Check winding: dU = d/da (cos a N + sin a B) = -sin a N + cos a B; dV = T. At a=0, dU=B=T x N. dU x dV = (T x N) x T = N. Outward. Good.

/** Rounded-end tube. */
export function limb(k, pts, r0, r1, o = {}) {
  const n = o.n || 10, F = path(pts, n, o.ref || [0, 0, 1]);
  const cap = o.cap ?? 0.12;
  return loft(k, F, o.seg || 10, (t, a, q, f) => {
    let r = o.r ? o.r(t) : lerp(r0, r1, t);
    let e = 1;
    if (o.cap0 !== false && t < cap) e = Math.sqrt(Math.max(0, 1 - (1 - t / cap) ** 2));
    if (o.cap1 !== false && t > 1 - cap) e = Math.sqrt(Math.max(0, 1 - (1 - (1 - t) / cap) ** 2));
    if (o.mod) r *= o.mod(t, a, q, f);
    if (o.ao) q.ao = o.ao(t, a);
    return Array.isArray(o.flat) ? [r * e * o.flat[0], r * e * o.flat[1]] : o.flat ? [r * e, r * e * o.flat] : r * e;
  }, o.g || {});
}

/** Star outline points. */
export function starPts(n, r, ri = 0.45, rot = 0, alt) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, rr = i % 2 ? r * ri : alt && (i / 2) % 2 ? r * alt : r; p.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return p;
}
/** Faceted relief star in local XY, raised toward +Z. */
export function star3(k, n, r, h, ri = 0.42, rot = PI / 2, alt) {
  const p = starPts(n, r, ri, rot, alt), m = p.length;
  for (let i = 0; i < m; i++) {
    const a = p[i], b = p[(i + 1) % m];
    // (b-a) x (c-a)
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = -a[0], vy = -a[1];
    let nx = uy * h, ny = -ux * h, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i0 = k.v(a[0], a[1], 0, nx, ny, nz, a[0], a[1]); k.v(b[0], b[1], 0, nx, ny, nz, b[0], b[1]); k.v(0, 0, h, nx, ny, nz, 0, 0);
    k.tri(i0, i0 + 1, i0 + 2);
  }
}
export function starFlat(k, n, r, ri = 0.42, rot = 0) {
  const p = starPts(n, r, ri, rot);
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; k.face([a[0], a[1], 0], [b[0], b[1], 0], [0, 0, 0], null, [0, 0, 1]); }
}

/** Flat band ring in XZ around origin. */
export function band(k, R, w, t, seg = 48, y = 0) {
  const e = Math.min(t, w) * 0.25;
  return k.lathe2(0, y, 0, [[R - t / 2, -w / 2 + e], [R, -w / 2], [R + t / 2, -w / 2 + e], [R + t / 2, w / 2 - e], [R, w / 2], [R - t / 2, w / 2 - e], [R - t / 2, -w / 2 + e]], { seg, crease: 70 });
}
/** Horizontal annulus (flat ring lying in XZ). */
export function annulus(k, r0, r1, t, seg = 48, y = 0) {
  return k.lathe2(0, y, 0, [[r0, -t / 2], [r1, -t / 2], [r1, t / 2], [r0, t / 2], [r0, -t / 2]], { seg, crease: 30 });
}

/** Resample a 2D polyline to n points by arc length. */
export function resample(pts, n) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = acc[acc.length - 1], out = []; let s = 0;
  for (let i = 0; i <= n; i++) { const d = (i / n) * L; while (s < pts.length - 2 && acc[s + 1] < d) s++; const t = saturate((d - acc[s]) / (acc[s + 1] - acc[s] || 1)); out.push(pts[s].map((v, q) => lerp(v, pts[s + 1][q], t))); }
  return out;
}

/** Irregular fold profile in [-1,1]: rounded crests, sharper troughs. */
export function fold(ph) {
  const s = Math.sin(ph);
  // broad crest, pinched valley
  return s > 0 ? Math.pow(s, 0.7) : -Math.pow(-s, 1.6) * 0.9;
}
/**
 * A set of irregular carved folds partitioning [x0,x1]. at(x) -> crest 0..1, and .amp holds that fold's weight.
 * cols(per) lists sample positions aligned with the folds.
 */
export function foldSet(n, x0, x1, R, o = {}) {
  const ws = []; let sum = 0;
  for (let i = 0; i < n; i++) { const w = R.range(o.w0 ?? 0.6, o.w1 ?? 1.5); ws.push(w); sum += w; }
  const E = [x0], F = []; let acc = x0;
  for (let i = 0; i < n; i++) { const w = (ws[i] / sum) * (x1 - x0); F.push({ c: acc + w / 2, w: w / 2, a: R.range(o.a0 ?? 0.6, o.a1 ?? 1.15), st: R() * (o.stagger ?? 0.3), ph: R() * 6.28, sk: R.range(-0.3, 0.3) }); acc += w; E.push(acc); }
  E[n] = x1;
  const span = x1 - x0, idx = new Uint16Array(512);
  for (let i = 0, j = 0; i < 512; i++) { const x = x0 + ((i + 0.5) / 512) * span; while (j < n - 1 && E[j + 1] < x) j++; idx[i] = j; }
  const S = {
    F, E, cur: F[0],
    at(x) {
      if (o.closed) { x = ((((x - x0) % span) + span) % span) + x0; } else x = clamp(x, x0, x1 - 1e-6);
      let j = idx[Math.min(511, (((x - x0) / span) * 512) | 0)];
      while (j > 0 && x < E[j]) j--; while (j < n - 1 && x > E[j + 1]) j++;
      const f = F[j]; S.cur = f;
      let q = (x - f.c) / f.w; q = clamp(q + f.sk * (1 - q * q), -1, 1);
      const r = 1 - q * q; return r <= 0 ? 0 : Math.sqrt(r) * (0.55 + 0.45 * r);
    },
    cols(per = 6) {
      const pat = per >= 6 ? [-1, -0.75, -0.42, 0, 0.42, 0.75] : per >= 5 ? [-1, -0.62, -0.2, 0.25, 0.65] : per >= 4 ? [-1, -0.55, 0, 0.55] : [-1, -0.3, 0.4];
      const out = []; for (const f of F) for (const q of pat) out.push(f.c + q * f.w);
      out.push(x1); return out;
    },
  };
  return S;
}
export const fbm = (x, y, s = 1) => noise2(x, y, s) + 0.5 * noise2(x * 2.1 + 7.3, y * 2.1 + 1.7, s + 1);
