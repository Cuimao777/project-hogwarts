// Shared creature anatomy for gargoyles, beasts and grotesques.
import { TAU, PI, sat, lerp, mad, cross, len, norm, ortho, spline } from './util.js';

export const X = (m, p) => [p[0] * m, ...p.slice(1)];
export const XM = (m, K) => K.map((p) => X(m, p));

export function fitter(o) {
  let T = null;
  return (R) => {
    const P = R.P;
    if (o.pre) o.pre(R);
    if (!T) {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { const v = P[i + c]; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; }
      T = o.fit(mn, mx);
    }
    const [s, t] = T, S = typeof s === 'number' ? [s, s, s] : s;
    for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) P[i + c] = P[i + c] * S[c] + t[c];
    if (o.after) o.after(R);
  };
}

/** Almond eye with lids, sitting on a surface point p looking along N. */
export function eye(b, p, r, N, o = {}) {
  N = norm(N);
  let up = ortho(o.up || [0, 1, 0], N);
  const S = cross(up, N);
  const roll = o.roll || 0;
  b.push(p, { axes: [S, up, N] });
  if (roll) b.push([0, 0, 0], { rot: [0, 0, roll] });
  const w = r * (o.w ?? 1.35), h = r * (o.open ?? 0.8), seg = o.seg || 10;
  b.grid(seg, seg > 6 ? 4 : 2, (u, v) => {
    const a = u * TAU, q = v * PI * 0.5, c = Math.cos(q);
    const almond = 1 - 0.25 * Math.abs(Math.cos(a));
    const pup = o.slit ? (Math.abs(Math.cos(a) * c) < 0.3 && v > 0.3 ? 1 : 0) : v > 0.7 ? 1 : 0;
    const e = v === 0 ? 1.45 : 1; return [Math.cos(a) * w * c * e, Math.sin(a) * h * c * e * (o.round ? 1 : almond + 0.1), v === 0 ? -r * 0.7 : Math.sin(q) * r * 0.7 - pup * r * 0.25 - r * 0.1, pup ? 0.3 : v === 0 ? 0.6 : v < 0.3 ? 0.8 : 0.95];
  }, { wrap: true });
  // lids
  const lid = (sg, th, lift) => {
    const K = [];
    const nl = seg > 6 ? 6 : 4; for (let i = 0; i <= nl; i++) { const t = i / nl, a = lerp(-0.1, PI + 0.1, t), s = Math.sin(PI * t); K.push([Math.cos(a) * w * 1.05, sg * Math.sin(a) * h * lift, s * r * 0.3 - r * 0.25 * (1 - s), r * th * 1.3 * (0.3 + 0.7 * s), r * th * (0.4 + 0.6 * s)]); }
    b.sweep(K, { linear: true, seg: seg > 6 ? 5 : 3, side: [0, 0, 1], ao: () => 0.9 });
  };
  lid(1, o.lidK ?? 0.34, 0.9); if (o.lower) lid(-1, 0.2, 1.05);
  if (roll) b.pop();
  b.pop();
}

export function teeth(b, K, n, dir, L, r, o = {}) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), p = spline(K, t);
    const big = o.fang !== undefined && Math.abs(t - o.fang) <= 0.5 / Math.max(1, n - 1);
    const l = L * (big ? (o.fk || 2.2) : (0.75 + 0.35 * Math.abs(Math.sin(i * 7.1 + 1))) * (o.taper ? lerp(1, o.taper, t) : 1)), d = norm(typeof dir === 'function' ? dir(t) : dir);
    const rr = r * (big ? 1.5 : 1);
    b.sweep([[...mad(p, d, -l * 0.25), rr], [...mad(mad(p, d, l * 0.5), o.bend || [0, 0, 0], l * 0.3), rr * 0.7], [...mad(mad(p, d, l), o.bend || [0, 0, 0], l), rr * 0.08]], { n: 2, seg: big ? 6 : 4, ao: (q) => 0.7 + 0.3 * q });
  }
}

/** Flame-shaped carved lock. */
export function tuft(b, a, dir, nrm, L, w, o = {}) {
  const D = norm(dir); let S = cross(D, nrm); if (len(S) < 1e-4) S = cross(D, [1, 0.1, 0]); S = norm(S);
  const N = cross(S, D), cv = o.curve ?? 0.25, lift = o.lift ?? 0.12, droop = o.droop || 0;
  const n = o.rows || b.L(5, 3, 1), K = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const sway = o.wave ? Math.sin(t * PI * 2) * cv * 0.5 : cv * t * t;
    let p = mad(mad(mad(a, D, L * t), S, L * sway), N, L * lift * Math.sin(Math.min(1, t * 1.1) * PI * 0.85) - L * (o.sink ?? 0.08) * (1 - t));
    p = [p[0], p[1] - droop * L * t * t, p[2]];
    const pr = t < 0.3 ? lerp(0.7, 1, t / 0.3) : Math.pow(Math.max(0, 1 - (t - 0.3) / 0.7), 0.8);
    K.push([p[0], p[1], p[2], w * 0.5 * Math.max(0.05, pr), w * (o.th ?? 0.32) * Math.max(0.08, 0.35 + 0.65 * pr) * (t > 0.95 ? 0.3 : 1)]);
  }
  const seg = o.seg || (b.lod ? 4 : 6);
  b.sweep(K, { linear: true, seg, side: S, fixed: true, capK: 0.3,
    sec: (an, t, i) => (seg === 6 ? [[1, -0.1, 0.62], [0.5, 0.8, 1], [0, 0.62, 0.72], [-0.5, 0.8, 1], [-1, -0.1, 0.62], [0, -0.8, 0.6]] : [[1, 0, 0.75], [0, 1, 1], [-1, 0, 0.75], [0, -0.8, 0.7]])[i],
    ao: (t) => lerp(o.ao0 ?? 0.62, 1, sat(t * 1.7)) });
}

/** Moulded rectangular plinth, open underneath. */
export function plinth(b, w, d, h, o = {}) {
  const z = o.z || 0, hw = w / 2, hd = d / 2;
  const P = b.lod === 2 ? [[0, 0, 0.8], [0, h, 1]] : b.lod ? [[0, 0, 0.8], [0, h * 0.6, 1], [h * 0.2, h, 1]]
    : [[0, 0, 0.7], [0, h * 0.5, 1], [h * 0.08, h * 0.6, 1], [h * 0.16, h * 0.62, 0.7], [h * 0.16, h * 0.86, 1], [h * 0.28, h, 1]];
  const C = (e, y, i) => { const sx = i === 0 || i === 3 ? -1 : 1, sz = i < 2 ? 1 : -1; return [sx * (hw - e), y, z + sz * (hd - e)]; };
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < 4; i++) {
    const [e0, y0, a0] = P[j], [e1, y1, a1] = P[j + 1], k = (i + 1) % 4;
    b.wear = j % 2 ? 0.6 : 0.1;
    b.grid(1, 1, (u, v) => [...C(v ? e1 : e0, v ? y1 : y0, u ? k : i), v ? a1 : a0]);
  }
  b.wear = 0.2;
  const e = P[P.length - 1][0];
  b.quad(C(e, h, 0), C(e, h, 1), C(e, h, 2), C(e, h, 3), 0.95);
  b.wear = 0;
}
