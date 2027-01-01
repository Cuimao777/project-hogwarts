// Reusable carved motifs: horns, spikes, wings, leaves and heraldic outlines.
import { TAU, PI, sat, lerp, sub, mul, mad, dot, cross, len, dist, norm, mix, spline } from './util.js';

/** Tapered horn / claw / spike through points. */
export function horn(b, pts, r0, o = {}) {
  const n = pts.length, K = pts.map((p, i) => { const t = i / (n - 1); return [p[0], p[1], p[2], p[3] ?? r0 * Math.pow(1 - t, o.pow ?? 0.8) + r0 * 0.04]; });
  const rings = o.rings || 0;
  b.sweep(K, {
    n: o.n || b.L(Math.max(6, n * 3), Math.max(3, n), 2), seg: o.seg || b.L(7, 5, 3), side: o.side, flat: o.flat, twist: o.twist,
    sec: rings && b.lod === 0 ? (a, t) => { const k = 1 + 0.12 * Math.sin(t * rings * TAU) * (1 - t); return [Math.cos(a) * k, Math.sin(a) * k, 0.85 + (k - 1)]; } : o.sec,
    ao: (t) => lerp(o.ao0 ?? 0.8, 1, sat(t * 2)), capK: 0.5, cap0: o.cap0,
  });
}
export function spike(b, a, c, r, bend) {
  const m = mix(a, c, 0.5); if (bend) { m[0] += bend[0]; m[1] += bend[1]; m[2] += bend[2]; }
  horn(b, [a, m, c], r, { n: b.L(4, 2, 1), seg: b.L(5, 4, 3) });
}

/**
 * Bat / dragon wing. root, elbow, wrist, tips[] (outer to inner), attach (where membrane meets body).
 */
export function batWing(b, root, elbow, wrist, tips, attach, o = {}) {
  const r = o.r || 0.03, th = o.th || r * 0.6, sc = o.scallop ?? 0.22, bulge = o.bulge ?? 0.06;
  const nrm = norm(cross(sub(tips[0], wrist), sub(attach, wrist)));
  const N = o.n && dot(nrm, o.n) < 0 ? mul(nrm, -1) : nrm;
  horn(b, [[...root, r * 1.3], [...elbow, r], [...wrist, r * 0.85]], r, { cap0: true, n: b.L(6, 3, 2) });
  if (b.lod < 2) spike(b, wrist, mad(wrist, norm(sub(wrist, elbow)), r * 4), r * 0.7);
  const ends = [...tips, attach];
  const mid = (p, i) => { const m = mix(wrist, p, 0.5); return mad(m, N, bulge * 0.5); };
  for (let i = 0; i < tips.length; i++) {
    if (b.lod === 2 && i > 0) break;
    horn(b, [[...wrist, r * 0.7], [...mid(tips[i], i), r * 0.5], [...tips[i], r * 0.15]], r, { n: b.L(5, 3, 1), seg: b.L(5, 4, 3) });
  }
  const nu = b.L(5, 3, 1), nv = b.L(4, 2, 1);
  for (let i = 0; i < ends.length - 1; i++) {
    const A = ends[i], B = ends[i + 1], last = i === ends.length - 2;
    const mA = mid(A), mB = last ? mix(wrist, B, 0.5) : mid(B);
    const span = dist(A, B);
    b.sheet(nu, nv, (u, v) => {
      const qa = bezq(wrist, mA, A, v), qb = bezq(wrist, mB, B, v);
      let p = mix(qa, qb, u);
      const s = Math.sin(PI * u);
      p = mad(p, norm(sub(wrist, p)), s * sc * span * v * v);
      p = mad(p, N, -s * bulge * Math.sin(PI * Math.min(1, v * 0.8 + 0.1)) * 0.8);
      return [p[0], p[1], p[2], lerp(0.65, 1, sat(v * 1.3) * (0.6 + 0.4 * s))];
    }, (u, v) => th * (1.2 - 0.6 * v), { n: N, rim: b.lod === 0 });
  }
  // inner membrane wrist-elbow-root-attach
  b.sheet(b.L(4, 2, 1), b.L(3, 2, 1), (u, v) => {
    const top = u < 0.5 ? mix(wrist, elbow, u * 2) : mix(elbow, root, u * 2 - 1);
    const p = mix(top, mix(mix(wrist, attach, 0.999), attach, u), v);
    const q = mad(p, N, -bulge * 0.4 * Math.sin(PI * u) * Math.sin(PI * v));
    return [q[0], q[1], q[2], 0.75];
  }, th, { n: N, rim: false });
}
const bezq = (a, m, c, t) => { const k = sub(mul(m, 2), mix(a, c, 0.5)), u = 1 - t; return [0, 1, 2].map((i) => u * u * a[i] + 2 * u * t * k[i] + t * t * c[i]); };

/**
 * Feathered wing carved as one solid slab. Arm path [root, elbow, wrist, tip]; feathers run toward
 * down(t) for lenF(t). Flight feathers are shingled, coverts step over them, the trailing edge is scalloped.
 */
export function featherWing(b, arm, down, lenF, nrm, o = {}) {
  const r = o.r || 0.05, lod = b.lod, N0 = norm(nrm), bow = o.bow ?? 0.06, bend = o.bend ?? 0.12;
  const at = (t) => spline(arm, t);
  const frame = (t) => {
    const p = at(t), d = norm(down(t)), T = norm(sub(at(Math.min(1, t + 0.02)), at(Math.max(0, t - 0.02))));
    let n = cross(T, d); if (len(n) < 1e-3) n = N0; n = norm(n); if (dot(n, N0) < 0) n = mul(n, -1);
    return { p, d, T, n: norm(mix(n, N0, 0.4)), L: lenF(t) };
  };
  const mid = (F, v) => mad(mad(mad(F.p, F.d, F.L * v), F.T, bend * F.L * v * v), F.n, bow * F.L * Math.sin(v * PI));
  const core = (t, v) => r * (1 - 0.6 * t) * lerp(0.75, 0.16, Math.pow(sat(v), 0.7));
  if (lod === 2) {
    b.sheet(4, 1, (u, v) => { const q = mid(frame(u), v * 0.95); return [q[0], q[1], q[2], 0.9]; }, (u, v) => r * (1.3 - v), { n: N0 });
    return;
  }
  const n = lod ? Math.max(5, Math.round((o.n || 9) * 0.6)) : o.n || 9;
  const cols = lod ? [0, 0.8] : [0, 0.5, 0.9];
  const split = o.split ?? 0.2, cov = o.cov ?? 0.42;
  // rows: [v, lift, ao, scallop]
  const rows = lod ? [[0, 0.6, 0.9, 0], [cov, 1, 1, 0.5], [cov + 0.02, 0, 0.6, 0.5], [1, 0, 1, 1]]
    : [[0, 0.5, 0.85, 0], [cov * 0.5, 1, 1, 0.5], [cov * 0.5 + 0.012, 0.3, 0.6, 0.5], [cov, 1, 1, 0.6], [cov + 0.012, 0, 0.55, 0.6], [lerp(cov, 1, 0.5), 0.1, 0.95, 0.3], [1, 0, 1, 1]];
  const nc = cols.length, W = n * nc + 1, R = rows.length;
  const FR = [];
  for (let i = 0; i < W; i++) FR.push(frame(i === W - 1 ? 1 : (Math.floor(i / nc) + cols[i % nc]) / n));
  const G = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < W; i++) {
    const f = Math.min(n - 1, Math.floor(i / nc)), s = i === W - 1 ? 1 : cols[i % nc];
    const t = (f + s) / n, F = FR[i], [v0, lift, ao, sc] = rows[j];
    const tipShape = lod ? (s > 0 ? 0.8 : 0.2) : s === 0 ? 0 : s < 0.6 ? 1 : 0.55;
    const sp = split * lerp(0.7, 1.4, t);
    const v = v0 - sc * sp * (1 - tipShape) * (v0 > 0.99 ? 1 : 0.6);
    // shingle: each feather thickens across its width and steps down onto the next
    const edge = i === 0 || i === W - 1 ? 0.35 : 1;
    const k = r * (1 - 0.5 * t);
    const half = (core(t, v) + k * (0.45 * lift + 0.34 * Math.pow(s, 0.7) * (v0 > 0 ? 1 : 0.3))) * edge * (v0 > 0.99 ? 0.5 : 1);
    G.push([mid(F, v), F.n, half, ao * lerp(0.62, 1, sat(s * 1.8 + (v0 === 0 ? 1 : 0)))]);
  }
  const v0i = b.nv, i0 = b.I.length, cnt = W * R;
  for (const sg of [1, -1]) for (const [p, nn, h, ao] of G) b.v(p[0] + nn[0] * h * sg, p[1] + nn[1] * h * sg, p[2] + nn[2] * h * sg, ao);
  const F0 = frame(0.5), flip = dot(cross(F0.T, F0.d), F0.n) < 0;
  const Q = (a, c, d, e) => (flip ? b.q(a, e, d, c) : b.q(a, c, d, e));
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < W - 1; i++) { const a = v0i + j * W + i; Q(a, a + 1, a + W + 1, a + W); Q(a + cnt, a + W + cnt, a + W + 1 + cnt, a + 1 + cnt); }
  const rim = (a, c) => Q(c, a, a + cnt, c + cnt);
  for (let i = 0; i < W - 1; i++) { rim(v0i + i, v0i + i + 1); rim(v0i + (R - 1) * W + i + 1, v0i + (R - 1) * W + i); }
  for (let j = 0; j < R - 1; j++) { rim(v0i + (j + 1) * W, v0i + j * W); rim(v0i + j * W + W - 1, v0i + (j + 1) * W + W - 1); }
  b.smooth(i0, v0i);
  // rounded leading edge, dying into the outermost feather
  const K = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6, F = frame(t * 0.97); K.push([...mad(F.p, F.d, r * 0.3), r * (1.25 - 1.0 * t * t - 0.1 * t)]); }
  if (o.lead !== false) horn(b, K, r, { cap0: true, n: b.L(7, 4, 2), seg: b.L(6, 4, 3) });
}

/**
 * Carved lobed leaf growing from a along dir, facing nrm. Closed lens with a sunken midrib,
 * swelling lobes and a curling tip. o: {lobes, curl (+ toward nrm), bend (sideways), th, cup}
 */
export function leaf(b, a, dir, nrm, L, w, o = {}) {
  const T = norm(dir), S = norm(cross(T, nrm)), N = cross(S, T);
  const lobes = b.lod ? 0 : o.lobes ?? 3, curl = o.curl ?? 0.2, cup = o.cup ?? 0.3, bend = o.bend || 0, th = o.th ?? w * 0.16;
  const TS = [], WS = [];
  const env = (t) => Math.pow(Math.sin(PI * (0.1 + 0.9 * Math.pow(t, 0.85))), 0.75);
  if (lobes) {
    TS.push(0); WS.push(0.3);
    for (let i = 0; i < lobes; i++) {
      const t0 = 0.08 + (i / lobes) * 0.78, dt = 0.78 / lobes;
      TS.push(t0 + dt * 0.5); WS.push(env(t0 + dt * 0.45) * 1.08);
      TS.push(t0 + dt); WS.push(env(t0 + dt) * (i === lobes - 1 ? 0.8 : 0.74));
    }
    TS.push(1); WS.push(0.04);
  } else for (const t of b.lod === 2 ? [0, 0.5, 1] : [0, 0.35, 0.7, 1]) { TS.push(t); WS.push(t === 1 ? 0.05 : env(t)); }
  const K = TS.map((t, i) => {
    const ang = curl * t * t * 2.5, along = Math.abs(ang) > 1e-4 ? (Math.sin(ang) / ang) * t * L : t * L, out = Math.abs(ang) > 1e-4 ? ((1 - Math.cos(ang)) / ang) * t * L : 0;
    const p = mad(mad(mad(a, T, along), N, out), S, bend * L * t * t);
    return [p[0], p[1], p[2], w * 0.5 * WS[i], th * (1 - 0.6 * t)];
  });
  // sweep U = cross(T,S) = -N, so the front of the leaf is -u
  const c = cup * 2.2;
  const sec = b.lod ? [[1, 0, 0.85], [0, 0.8, 0.7], [-1, 0, 0.85], [0, -1, 1]]
    : [[1, -c, 0.95], [0, 0.9, 0.75], [-1, -c, 0.95], [-0.5, -c * 0.5 - 0.9, 1], [0, -0.5, 0.75], [0.5, -c * 0.5 - 0.9, 1]];
  b.sweep(K, { linear: true, seg: sec.length, side: S, fixed: true, capK: 0.2, cap0: o.cap0, sec: (an, t, i) => sec[i], ao: (t) => lerp(o.ao0 ?? 0.65, 1, sat(t * 1.8)) });
}

// ------------------------------------------------------------------ heraldry outlines
/** Heater shield outline, width w, height h, centred at origin-ish (top at h/2). */
export function shieldPts(w, h, n = 8) {
  const hw = w / 2, top = h / 2, P = [[-hw, top]];
  const drop = Math.min(h * 0.8, w * 0.85), ys = -h / 2 + drop;
  const R0 = (hw * hw + drop * drop) / (2 * hw), cx = -hw + R0, amax = Math.atan2(drop, cx);
  for (let i = 0; i <= n; i++) { const a = (i / n) * amax; P.push([cx - R0 * Math.cos(a), ys - R0 * Math.sin(a)]); }
  P[P.length - 1] = [0, -h / 2];
  const R = P.slice(0, -1).reverse().map((p) => [-p[0], p[1]]);
  return [...P, ...R];
}
export function starPts(r, n = 5, k = 0.45, rot = PI / 2) { const P = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i * PI) / n, rr = i & 1 ? r * k : r; P.push([Math.cos(a) * rr, Math.sin(a) * rr]); } return P; }
