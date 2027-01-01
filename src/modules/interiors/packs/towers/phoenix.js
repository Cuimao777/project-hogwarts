// A perched phoenix, modelled in four animated parts. Origin between the feet, facing +Z.
import { TAU, PI, clamp, lerp, smoothstep, curve, smooth, v3, limb, mixc, mulc } from './util.js';

const STOPS = [[0.12, 0.01, 0.008], [0.27, 0.02, 0.01], [0.42, 0.05, 0.012], [0.6, 0.17, 0.02], [0.8, 0.45, 0.07]];
const ramp = (t) => { const f = clamp(t, 0, 1) * 3.999, i = Math.floor(f); return mixc(STOPS[i], STOPS[i + 1], f - i); };
const jit = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

/** Lofted volume along a spine in the YZ plane. keys: [y, z, rx, rz]. u=0 is the front. */
function loft(keys, sub = 4) {
  const K = smooth(keys, sub), n = K.length - 1;
  const fr = K.map((k, i) => {
    const a = K[Math.max(0, i - 1)], b = K[Math.min(n, i + 1)];
    let ty = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l;
    return [k[0], k[1], Math.max(0.0008, k[2]), Math.max(0.0008, k[3]), -tz, ty];
  });
  const F = (v) => { const f = clamp(v, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i; return fr[i].map((q, j) => lerp(q, fr[i + 1][j], t)); };
  const at = (u, v, grow = 0) => { const [y, z, rx, rz, ny, nz] = F(v), a = u * TAU, c = Math.cos(a), s = Math.sin(a); return [s * (rx + grow), y + ny * c * (rz + grow), z + nz * c * (rz + grow)]; };
  const nrm = (u, v) => { const f = F(v), a = u * TAU, c = Math.cos(a); return v3.norm([Math.sin(a), f[4] * c, f[5] * c]); };
  const tan = (u) => { const a = u * TAU; return [Math.cos(a), 0, -Math.sin(a)]; };
  const draw = (g, col, nu = 20, su = 0.8, sv = 0.6) => g.surf(nu, n, (u, v) => at(u, v), { wrap: true, su, sv, onVertex: (q, u, v) => q.c(col(u, v)) });
  return { at, nrm, tan, draw };
}
const frontness = (u) => Math.cos(u * TAU);

/** One feather: a gently ridged vane along `path`. */
function feather(g, path, w, side, out, c0, c1, o = {}) {
  const P = o.raw ? path : smooth(path, o.sub || 2), n = P.length - 1;
  const wf = o.wf || ((t) => Math.min(1, 0.4 + t * 2.5) * Math.sqrt(Math.max(0, 1 - t ** 4)) * 0.98 + 0.02);
  const fr = P.map((p, i) => {
    const T = v3.norm(v3.sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)]));
    const S = v3.norm(v3.sub(side, v3.scale(T, v3.dot(side, T))));
    let N = v3.cross(S, T); if (v3.dot(N, out) < 0) N = v3.scale(N, -1);
    return { p, S, N };
  });
  const ridge = o.ridge ?? 0.12;
  g.surf(2, n, (u, v) => {
    const f = fr[Math.round(v * n)], k = wf(v) * w, s = (u - 0.5) * 2 * k;
    return v3.mad(v3.mad(f.p, f.S, s), f.N, u === 0.5 ? 0 : -ridge * k);
  }, { facing: out, twoSided: o.two ?? true, su: w * 2, sv: v3.dist(P[0], P[n]), onVertex: (q, u, v) => { const c = ramp(lerp(c0, c1, o.ease ? v * v : v)); q.c(mulc(c, (u === 0.5 ? 1.05 : 0.85) * (0.8 + 0.2 * Math.min(1, v * 2.5)))); } });
}

export const NECK = [0, 0.36, 0.1], SHOULDER = [0.095, 0.33, 0.05];

// Body leans forward like a perched raptor, breast full and low.
const TORSO = [[0.07, -0.27, 0.004, 0.004], [0.085, -0.22, 0.05, 0.035], [0.12, -0.14, 0.095, 0.08], [0.18, -0.05, 0.125, 0.12], [0.25, 0.03, 0.13, 0.135], [0.32, 0.085, 0.11, 0.115], [0.37, 0.105, 0.075, 0.078], [0.41, 0.11, 0.004, 0.004]];
const bodyTone = (u, v) => 0.1 + 0.32 * smoothstep(-0.5, 1, frontness(u)) * smoothstep(0.3, 0.85, v) + 0.06 * v;

export function body(g) {
  g.m('towers_plume');
  const T = loft(TORSO, 5);
  T.draw(g, (u, v) => ramp(bodyTone(u, v)), 24, 0.8, 0.6);
  // a few soft contour feathers breaking the silhouette on breast and rump
  let id = 0;
  for (let row = 0; row < 4; row++) {
    const v = 0.84 - row * 0.12, n = 16;
    for (let i = 0; i < n; i++) {
      const j = jit(id++), u = (i + (row % 2) * 0.5 + (j - 0.5) * 0.4) / n, c = bodyTone(u, v) + (j - 0.5) * 0.05;
      feather(g, [T.at(u, v, -0.008), T.at(u, v - 0.08, 0.004), T.at(u, v - 0.16 - j * 0.03, 0.007)], 0.03, T.tan(u), T.nrm(u, v - 0.08), c, c + 0.08, { two: false, ridge: 0.06 });
    }
  }
  for (const s of [-1, 1]) g.in(s * 0.06, 0, 0, 0, () => loft([[0.085, 0.0, 0.012, 0.012], [0.11, -0.01, 0.032, 0.036], [0.16, -0.02, 0.052, 0.06], [0.21, -0.02, 0.04, 0.05]], 3).draw(g, (u, v) => ramp(0.2 + 0.1 * v), 10, 0.3, 0.15));

  // tail: long slender streamers fanning out, each curving its own way
  const spoon = (t) => (0.3 + 0.3 * Math.sin(t * PI) + 0.8 * Math.exp(-(((t - 0.85) / 0.09) ** 2))) * (t > 0.9 ? Math.sqrt(Math.max(0, (1 - t) / 0.1)) : 1) + 0.02;
  const tails = 11;
  for (let i = 0; i < tails; i++) {
    const k = (i - (tails - 1) / 2) / ((tails - 1) / 2), ak = Math.abs(k), j = jit(i + 40), j2 = jit(i + 70);
    const L = 1.1 - ak * 0.55 + (j - 0.5) * 0.15, x = k * 0.03, wob = (j2 - 0.5) * 0.12, lay = (i % 3) * 0.03;
    const path = smooth([[x, 0.1, -0.2], [x * 2, 0.07, -0.38 - lay], [x * 4.5 + wob, -L * 0.2, -0.52 - lay + ak * 0.08], [x * 6.5 + wob * 0.5, -L * 0.6, -0.52 - lay + ak * 0.14], [x * 8 - wob, -L, -0.4 + ak * 0.16]], 5);
    feather(g, path, 0.04 - ak * 0.008, v3.norm([1, 0.2 * k, k * 0.8 + wob * 3]), [0, 0.3, -1], 0.18, 1.0, { raw: true, wf: spoon, ridge: 0.2, ease: true });
  }
  for (let i = -3; i <= 3; i++) {
    const k = i / 3, L = 0.36 - Math.abs(k) * 0.1;
    feather(g, [[k * 0.03, 0.15, -0.14], [k * 0.07, 0.12, -0.32], [k * 0.12, 0.1 - L * 0.45, -0.48], [k * 0.16, 0.1 - L, -0.55]], 0.03, v3.norm([1, 0, k * 0.5]), [0, 0.6, -1], 0.12, 0.55, { sub: 3 });
  }
  g.c(1);
  g.m('towers_gilt').c(0.7, 0.6, 0.5);
  for (const s of [-1, 1]) {
    const x = s * 0.06;
    g.rod([x, 0.11, -0.01], [x, 0.03, 0], 0.012, 0.01, 6);
    for (const k of [-1, 0, 1]) limb(g, [[x, 0.032, 0], [x + k * 0.02, 0.03, 0.03], [x + k * 0.024, 0.0, 0.04], [x + k * 0.024, -0.022, 0.026]], 0.009, 0.003, 4, 2);
    limb(g, [[x, 0.032, 0], [x, 0.024, -0.034], [x, -0.015, -0.032]], 0.009, 0.003, 4, 2);
  }
  g.c(1);
}

export function head(g) {
  g.m('towers_plume');
  // slender S-curved neck and a neat raptor skull
  const H = loft([[-0.07, -0.03, 0.07, 0.07], [0.0, 0.0, 0.072, 0.074], [0.06, 0.025, 0.05, 0.052], [0.13, 0.03, 0.038, 0.041], [0.19, 0.03, 0.036, 0.04], [0.235, 0.05, 0.046, 0.052], [0.255, 0.09, 0.048, 0.052], [0.255, 0.13, 0.036, 0.04], [0.25, 0.158, 0.02, 0.024], [0.248, 0.168, 0.004, 0.004]], 4);
  H.draw(g, (u, v) => ramp(0.45 - 0.25 * smoothstep(0.1, 0.7, v) + 0.1 * Math.max(0, frontness(u)) * (1 - v)), 18, 0.35, 0.4);
  // golden hackles over the shoulders
  let id = 100;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) {
    const j = jit(id++), u = (i + row * 0.5 + j * 0.3) / 14, v = 0.42 - row * 0.1;
    const c = 0.45 - row * 0.06 + (j - 0.5) * 0.1;
    feather(g, [H.at(u, v, -0.005), H.at(u, v - 0.1, 0.004), H.at(u, Math.max(0, v - 0.2 - j * 0.04), 0.01 + row * 0.004)], 0.017, H.tan(u), H.nrm(u, v - 0.1), c - 0.15, c + 0.15, { two: false, ridge: 0.08, wf: (t) => Math.sin(Math.min(1, t * 0.9 + 0.1) * PI) * 0.9 + 0.1 * (1 - t) + 0.02 });
  }
  // crest: three long swept plumes and two short
  for (let i = -2; i <= 2; i++) {
    const ak = Math.abs(i), L = 0.27 - ak * 0.05;
    feather(g, smooth([[i * 0.008, 0.295, 0.1], [i * 0.018, 0.35 - ak * 0.012, 0.06], [i * 0.03, 0.37 - ak * 0.03, -0.02], [i * 0.045, 0.34 - ak * 0.035, 0.1 - L - 0.05]], 4), 0.013, v3.norm([1, 0.6, 0]), [0, 1, 0], 0.3, 1, { raw: true, wf: (t) => 0.22 * (1 - t) + 1.1 * Math.exp(-(((t - 0.8) / 0.14) ** 2)) + 0.03 });
  }
  g.c(1);
  g.m('towers_gilt');
  loft([[0.25, 0.14, 0.02, 0.026], [0.252, 0.17, 0.017, 0.023], [0.248, 0.2, 0.011, 0.016], [0.236, 0.22, 0.005, 0.009], [0.22, 0.225, 0.001, 0.001]], 3).draw(g, () => [0.85, 0.75, 0.6], 10);
  g.c(1);
  g.m('black'); for (const s of [-1, 1]) g.ball(s * 0.039, 0.266, 0.118, 0.011, 8);
  g.m('glow_soft').c(1, 0.55, 0.1); for (const s of [-1, 1]) g.ball(s * 0.046, 0.267, 0.121, 0.006, 6); g.c(1);
}

/** Folded wing wrapping the flank; origin at the shoulder. */
export function wing(g, s) {
  g.m('towers_plume');
  const out = [s, 0, 0];
  const T = loft(TORSO, 5);
  const loc = (p) => [p[0] - s * SHOULDER[0], p[1] - SHOULDER[1], p[2] - SHOULDER[2]];
  // point on the flank: a in -1 (back) .. 1 (belly), b in 0 (shoulder) .. 1 (tip)
  const W = (a, b, lift = 0) => {
    const v = lerp(0.74, 0.08, Math.min(b, 0.8) / 0.8);
    const spreadA = 0.13 * Math.sin(Math.min(1, b * 1.2 + 0.2) * PI) ** 0.7 + 0.02;
    const u = s * (0.25 - a * spreadA + 0.06 * b);
    const thick = 0.022 * Math.sin(Math.min(1, b * 1.4 + 0.1) * PI) * (1 - 0.6 * a * a);
    let p = T.at(u, v, 0.004 + thick + lift);
    if (b > 0.8) { const e = (b - 0.8) * 0.9; p = [p[0] * (1 - e), p[1] - e * 0.45, p[2] - e]; }
    return loc(p);
  };
  const N = (a, b) => T.nrm(s * (0.25 - a * 0.1), lerp(0.74, 0.08, Math.min(b, 0.8) / 0.8));
  const across = v3.norm([0, -0.7, 0.7]);
  g.surf(8, 12, (u, v) => W(u * 2 - 1, v * 0.8, -0.002), { facing: out, twoSided: true, onVertex: (q, u, v) => q.c(ramp(0.3 - 0.2 * v)) });
  let id = 200 + s;
  for (let i = 0; i < 9; i++) {
    const t = i / 8, a = lerp(0.95, -0.85, t), b0 = 0.32 + t * 0.04, b1 = 1.05 - t * 0.28, lift = 0.004 + t * 0.0025;
    feather(g, curve(7, (k) => W(a * (1 - k * 0.3), lerp(b0, b1, k), lift)), 0.03, across, out, 0.1, 0.95 - t * 0.3, { raw: true, ease: true, wf: (k) => Math.min(1, 0.5 + k * 3) * Math.sqrt(Math.max(0, 1 - k ** 6)) + 0.02 });
  }
  for (let row = 2; row >= 0; row--) {
    const n = 6, b0 = 0.04 + row * 0.11, L = 0.2 + row * 0.06;
    for (let i = 0; i < n; i++) {
      const j = jit(id++), a = lerp(-0.9, 0.9, (i + (row % 2) * 0.5) / n), lift = 0.022 - row * 0.004;
      const c = 0.4 - row * 0.08 + (j - 0.5) * 0.06;
      feather(g, [W(a, b0, lift - 0.016), W(a, b0 + L * 0.5, lift - 0.004), W(a, b0 + L + j * 0.03, lift)], 0.03, across, N(a, b0), c - 0.12, c + 0.1, { two: false, ridge: 0.08 });
    }
  }
  g.c(1);
}
