// The barrel recess and the earthy tunnels leading to Hufflepuff.
import { W_CASTLE } from '../../lib.js';
import { LIVE } from './shader.js';
import { MAT, C, PI, TAU, clamp, lerp, smoothstep, curve, v3, hex, mul, mix, rev, lump, blob, limb, leaf, ringV, zAxis, rod4, tmpl, put, hash, blobPoly, P, cue, AMBER } from './common.js';
import { lyingCask } from './ware.js';
import { candles, hangLamp } from './fixtures.js';
import { caskPyramid } from './pieces.js';
import { swingM } from './passages.js';

const lo = (g) => g.lod > 0;
const GREEN = [hex('#2a441c'), hex('#46692c'), hex('#6c8a40')];
const GLOW = [1, 0.66, 0.36];
const green = (k) => mix(GREEN[1], GREEN[2], hash(k));

// ------------------------------------------------------------------ plants & copper lamps
function fernG(g, s = 1, n = 11, y = 0) {
  g.m(MAT.leaf);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, up = 0.7 + (i % 4) * 0.4, L = s * (0.42 + 0.18 * hash(i));
    const dn = v3.norm([Math.cos(a), up, Math.sin(a)]), side = v3.norm([-dn[2], 0, dn[0]]);
    const at = (t) => [dn[0] * L * t, y + dn[1] * L * t - 0.5 * L * t * t, dn[2] * L * t];
    if (lo(g)) { leaf(g, [0, y, 0], [dn[0], dn[1], dn[2]], L, 0.09 * s, GREEN[0], GREEN[1], { droop: 0.5 }); continue; }
    g.c(GREEN[0]); g.tube(curve(5, at), 0.006, { seg: 3 });
    for (let k = 1; k < 9; k++) {
      const t = k / 9, p = at(t), l = 0.15 * s * Math.sin(t * PI * 0.85 + 0.25);
      for (const e of [-1, 1]) leaf(g, p, [side[0] * e + dn[0] * 0.7, 0.15, side[2] * e + dn[2] * 0.7], l, 0.03 * s, GREEN[0], mix(GREEN[1], GREEN[2], t * 0.8), { n: 1, droop: 0.25 });
    }
  }
  g.c(1);
}
/** Trailing ivy strand. flat keeps the leaves in the XY plane. */
function ivyG(g, L, seed, x = 0, y = 0, z = 0, flat = false) {
  g.m(MAT.leaf);
  const at = (t) => [x + Math.sin(t * 5 + seed) * 0.07, y - t * L, z + (flat ? 0.02 : Math.cos(t * 4 + seed) * 0.05)];
  if (!lo(g)) { g.c(GREEN[0]); g.tube(curve(6, at), 0.006, { seg: 3 }); }
  const n = Math.round(L / (lo(g) ? 0.14 : 0.07));
  for (let i = 0; i < n; i++) {
    const t = i / n, a = i * 2.4 + seed, p = at(t), k = (1 - t * 0.4) * (lo(g) ? 1.5 : 1), e = i % 2 ? 1 : -1;
    const d = flat ? [e * (0.5 + 0.6 * hash(i + seed)), -0.5 - 0.5 * hash(i * 3 + seed), 0.35] : [Math.cos(a), -0.7, Math.sin(a)];
    leaf(g, p, d, 0.11 * k, 0.045 * k, GREEN[0], green(i + seed), { n: flat ? 3 : 1, droop: 0.1, up: flat ? [e * 0.4, 0.5, 1] : [Math.cos(a), 0.6, Math.sin(a)] });
  }
  g.c(1);
}
function potG2(g, r, h, mat = MAT.terra) {
  g.m(mat); rev(g, [[r * 0.65, 0], [r * 0.95, h * 0.8], [r * 1.05, h * 0.82], [r * 1.05, h], [r * 0.92, h], [r * 0.9, h * 0.9]], { seg: 14, keep: true });
  g.m(MAT.earth2).disc(0, h * 0.9, 0, r * 0.92, 12);
  return h * 0.9;
}
function cactusG(g, s = 1, kind = 0) {
  const c0 = hex('#3a5a2c'), c1 = hex('#6a8a48');
  g.m(MAT.food);
  const rib = (a) => 1 + 0.1 * Math.cos(a * 8);
  if (kind === 0) {
    rev(g, [[0.05, 0], [0.06, 0.1], [0.058, 0.3], [0.04, 0.36], [0, 0.38]].map(([a, b]) => [a * s, b * s]), { seg: 16, mod: rib, col: (t) => mix(c0, c1, t), crease: 80 });
    for (const e of [-1, 1]) { g.c(c1); limb(g, [[0, 0.14 * s + e * 0.03 * s, 0], [e * 0.11 * s, 0.15 * s + e * 0.03 * s, 0], [e * 0.12 * s, 0.26 * s + e * 0.03 * s, 0]], 0.032 * s, 0.03 * s, 7, 3); blob(g, e * 0.12 * s, 0.26 * s + e * 0.03 * s, 0, 0.03 * s, c1, { seg: 6 }); g.c(1); }
    g.m(MAT.fruit); blob(g, 0, 0.39 * s, 0, 0.03 * s, hex('#d06080'), { sy: 0.6 });
  } else {
    rev(g, [[0.05, 0], [0.1, 0.05], [0.1, 0.1], [0.06, 0.15], [0, 0.16]].map(([a, b]) => [a * s, b * s]), { seg: 16, mod: rib, col: (t) => mix(c0, c1, t), crease: 80 });
    g.m(MAT.fruit); for (let i = 0; i < 4; i++) blob(g, Math.cos(i * 1.57) * 0.04 * s, 0.155 * s, Math.sin(i * 1.57) * 0.04 * s, 0.02 * s, C.lemon, { sy: 0.6 });
  }
  g.c(1);
}
/** Cluster of broad leaves over a mound. */
function tuft(g, x, y, z, r, n, len, w) {
  g.m(MAT.foliage); lump(g, x, y - r * 0.2, z, r * 0.8, r * 0.55, r * 0.8, [0.06, 0.11, 0.03], [0.1, 0.17, 0.05], { nu: 8, nv: 3, amp: 0.2 });
  g.m(MAT.leaf);
  const m = lo(g) ? Math.ceil(n / 3) : n;
  for (let i = 0; i < m; i++) {
    const a = i * 2.4, d = Math.sqrt((i + 0.5) / m), c = Math.cos(a), s = Math.sin(a), k = lo(g) ? 1.5 : 1;
    leaf(g, [x + c * r * d * 0.6, y + r * 0.45 * (1 - d), z + s * r * d * 0.6], [c * (0.4 + d), 1.1 - d, s * (0.4 + d)], len * k * (0.8 + 0.4 * hash(i)), w * k, GREEN[0], green(i * 3), { n: 2, droop: 0.3 });
  }
  g.c(1);
}
/** Round-bellied copper lamp, base at 0. */
function globeLampG(g) {
  g.m(MAT.copper);
  rev(g, [[0, -0.1], [0.025, -0.07], [0.015, -0.04], [0.06, -0.01], [0.1, 0.03], [0.11, 0.06]], { seg: 14, keep: true });
  rev(g, [[0.1, 0.25], [0.17, 0.25], [0.175, 0.27], [0.12, 0.31], [0.07, 0.37], [0.03, 0.41], [0.025, 0.46], [0, 0.48]], { seg: 14, keep: true, crease: 50 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a); g.tube(curve(4, (t) => { const r = 0.105 + 0.045 * Math.sin(t * PI); return [c * r, 0.05 + t * 0.21, s * r]; }), 0.009, { seg: 3 }); }
  rev(g, [[0.152, 0.15], [0.152, 0.165]], { seg: 14 });
  if (!lo(g)) ringV(g, 0, 0.5, 0, 0.03, 0.008, 8, 3);
  g.m(MAT.lamp); const k = [0.8, 0.33, 0.09];
  rev(g, [[0.1, 0.05], [0.135, 0.1], [0.145, 0.155], [0.135, 0.21], [0.1, 0.26]], { seg: 14, keep: true, crease: 80, col: [mul(k, 0.5), mul(k, 0.85), k, mul(k, 0.7), mul(k, 0.35)] });
}

export function registerBurrow(K) {
  const D = (n, size, f, o = {}) => K.def('dom_' + n, (g, R) => { f(g, R); g.c(1); g.tintable(false); }, { size, cap: 64, cast: false, dist: 45, ...o });
  D('fern', [0.9, 0.8, 0.9], (g) => { const y = potG2(g, 0.2, 0.32); fernG(g, 1.1, 12, y); });
  D('fern2', [0.7, 0.6, 0.7], (g) => { const y = potG2(g, 0.17, 0.24, MAT.copper); fernG(g, 0.85, 10, y); });
  D('cactus', [0.3, 0.5, 0.3], (g) => { const y = potG2(g, 0.09, 0.13); g.in(0, y, 0, 0, () => cactusG(g, 0.9, 0)); });
  D('cactus2', [0.25, 0.3, 0.25], (g) => { const y = potG2(g, 0.1, 0.11, MAT.copper); g.in(0, y, 0, 0, () => cactusG(g, 0.9, 1)); });
  D('leafy', [0.8, 1.3, 0.8], (g) => { // tall leafy plant
    const y = potG2(g, 0.22, 0.38, MAT.wicker);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, h = 0.25 + (i % 5) * 0.15, d = 0.08 + (i % 3) * 0.06, top = [Math.cos(a) * d, y + h, Math.sin(a) * d];
      g.m(MAT.leaf).c(GREEN[0]); if (!lo(g)) g.rod([0, y, 0], top, 0.01, 0.008, 3, false);
      leaf(g, top, [Math.cos(a), 0.45, Math.sin(a)], 0.34, 0.12, GREEN[0], green(i), { n: 3, droop: 0.4 });
    }
  });
  D('flowers', [0.5, 0.6, 0.5], (g) => {
    const y = potG2(g, 0.16, 0.26);
    tuft(g, 0, y, 0, 0.2, 16, 0.16, 0.05);
    g.m(MAT.fruit); for (let i = 0; i < 14; i++) { const a = i * 2.4 + 1, d = 0.2 * Math.sqrt((i + 0.5) / 14); blob(g, Math.cos(a) * d, y + 0.2 - d * 0.5, Math.sin(a) * d, 0.035, i % 3 ? C.lemon : hex('#e0a020'), { seg: 6, sy: 0.5, open: true }); }
  });
  D('hanger', [0.8, 1.4, 0.8], (g) => { // hanging copper planter, origin at the hook
    g.m(MAT.copper); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([0, 0, 0], [Math.cos(a) * 0.2, -0.45, Math.sin(a) * 0.2], 0.006, 0.006, 3, false); }
    rev(g, [[0, -0.66], [0.12, -0.62], [0.2, -0.52], [0.22, -0.45], [0.2, -0.45]], { seg: 14, keep: true, crease: 70 });
    tuft(g, 0, -0.48, 0, 0.22, 14, 0.2, 0.06);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ivyG(g, 0.3 + hash(i * 3) * 0.45, i, Math.cos(a) * 0.22, -0.44, Math.sin(a) * 0.22); }
  });
  D('ivy', [0.5, 1.2, 0.2], (g) => { for (let i = 0; i < 3; i++) ivyG(g, [0.9, 0.55, 0.7][i], i * 2.3, (i - 1) * 0.11, -i * 0.04, 0, true); }, { cap: 64 });
  D('globe', [0.35, 0.55, 0.35], (g) => globeLampG(g));
  D('shrooms', [0.4, 0.25, 0.4], (g) => {
    for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.04 + i * 0.025, h = 0.05 + hash(i) * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, r = 0.03 + hash(i + 4) * 0.03; g.m(MAT.soft).c(mul(C.cream, 0.8)); g.cyl(x, 0, z, 0.014, 0.011, h, 5, 0); g.c(1); rev(g, [[0, -0.005], [r, 0], [r * 0.8, r * 0.45], [r * 0.4, r * 0.75], [0, r * 0.8]], { x, y: h, z, seg: 8, keep: true, crease: 80, col: (t) => (t < 0.2 ? mul(C.cream, 0.6) : mix(hex('#b08048'), hex('#7a4a28'), t)) }); }
  });
  D('stone', [0.5, 0.3, 0.4], (g) => { g.m(MAT.pebble).tintable(true); lump(g, 0, -0.04, 0, 0.25, 0.15, 0.2, [0.6, 0.56, 0.52], [0.9, 0.86, 0.8], { nu: 14, nv: 6, amp: 0.12, flat: 0.6 }); }, { cap: 128 });
  D('bigcask', [1.3, 1.3, 1.4], (g) => lyingCask(g, 0.62, 1.4, { seg: 28, n: 6, joints: 6, bung: true, hoops: [0.06, 0.16, 0.3, 0.7, 0.84, 0.94] }), { dist: 50 });
  D('caskf', [0.8, 0.8, 1.0], (g) => lyingCask(g, 0.4, 1.0, { seg: 24, n: 5, joints: 5, bung: true }), { dist: 40 });
}

function globe(R, x, y, z, top, light, o = {}) {
  const s = o.s || 1.2;
  P(R, 'globe', x, y, z, 0, { s });
  R.geo((g) => { g.m(MAT.copper2).rod([x, y + 0.52 * s, z], [x, top + 0.15, z], 0.01, 0.01, 4, false); });
  R.sprite('halo', x, y + 0.16 * s, z, 0.8 * s, 1, { i: 0.14, color: GLOW });
  if (light) R.light(x, y - 0.25, z, { i: light, r: o.r || 6.5, color: GLOW, flicker: 0.04, vol: 0.1, size: 0.4 });
}

// ------------------------------------------------------------------ tunnel shell
const HW = 1.74, CROWN = 3.2, CY = 1.2, A0 = 0.5;
/** Cross-section: t 0..1 from the left foot over the crown to the right foot -> [across, up]. */
function section(t, flatL = 0, flatR = 0) {
  const side = t < 0.5 ? -1 : 1, u = t < 0.5 ? t * 2 : (1 - t) * 2; // u 0 foot .. 1 crown
  const a = lerp(-A0, PI / 2, u), f = side < 0 ? flatL : flatR;
  // f swells the shoulder outward around a doorway
  const e = lerp(1, 0.6, f), ca = Math.cos(a), sa = Math.sin(a);
  const w = lerp(HW, 1.8, f) * Math.pow(Math.max(ca, 0), a < 0 ? lerp(1, 0.3, f) : e);
  const y = u === 0 ? -0.05 : a < 0 ? CY + (sa / Math.sin(A0)) * CY : CY + Math.pow(sa, e) * (CROWN - CY);
  return [side * w, y];
}
const ceilOf = (z) => { const q = clamp(Math.abs(z) / HW, 0, 1); return CY + Math.sqrt(1 - q * q) * (CROWN - CY); };
/** Section parameter on the right-hand side (0.5..1) at height y. */
function tAt(y, f) { let a = 0.5, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (section(m, 0, f)[1] > y) a = m; else b = m; } return (a + b) / 2; }

function hoopPts(r, cy, n = 24, grow = 0) { const rr = r + grow, a0 = Math.asin(clamp(-cy / rr, -1, 1)); return curve(n, (t) => { const a = PI - a0 - (PI - 2 * a0) * t; return [Math.cos(a) * rr, Math.max(0, cy + Math.sin(a) * rr)]; }); }

/** Timber ring around a round doorway, wall frame. */
function doorRing(g, r, cy, o = {}) {
  const w = o.w || 0.22, d = o.d || 0.16;
  g.m(o.mat || MAT.honey2); g.band(hoopPts(r, cy, 32, -0.01), hoopPts(r, cy, 32, w), -0.08, d, { back: false });
  g.m(MAT.honey); g.archMould(hoopPts(r, cy, 32, 0.02), 'archivoltS', w - 0.04, 0.06, d);
  g.m(MAT.copper); const mid = hoopPts(r, cy, 32, w * 0.45); for (let i = 3; i < 30; i += 4) blob(g, mid[i][0], mid[i][1], d + 0.06, 0.025, [1, 1, 1], { seg: 6 }); g.c(1);
}

const noise = (s, t) => 0.06 * Math.sin(s * 1.1 + t * 7) + 0.04 * Math.sin(s * 2.3 - t * 13 + 1) + 0.02 * Math.sin(s * 4.7 + t * 23 + 2);
/** Point of the skin at station S and section parameter t. */
function skinPt(S, t, inset = 0) {
  const [w, y] = section(t, S.fl || 0, S.fr || 0);
  const f = w < 0 ? S.fl || 0 : S.fr || 0, bump = (S.calm ?? 1) * (1 - f) * smoothstep(0, 0.5, y) * noise(S.s, t) + inset;
  const l = Math.hypot(w, y - CY) || 1, ww = w - (w / l) * bump, yy = y - ((y - CY) / l) * bump;
  return [S.c[0] + S.n[0] * ww, S.c[1] + yy, S.c[2] + S.n[1] * ww, ww, yy];
}
function earthCol(g, s, t, y) {
  const v = 0.5 + 0.5 * Math.sin(s * 0.7 + t * 9) * Math.sin(s * 1.9 - t * 6 + 1), v2 = 0.5 + 0.5 * Math.sin(s * 3.1 + t * 21 + 2) * Math.sin(s * 1.3 - t * 17);
  const strata = 0.5 + 0.5 * Math.sin(y * 4.5 + Math.sin(s * 0.8) * 1.5);
  if (LIVE.surf) {
    const k = 0.82 + 0.18 * v;
    g.c(k, k, k); g.extra(0.65 + 0.35 * smoothstep(0, 1, y), 0, 0, smoothstep(1.1, 0.0, y) * (0.5 + 0.6 * v));
    return;
  }
  const mossy = smoothstep(1.0, 0.0, y) * (0.35 + 0.65 * v), k = 0.68 + 0.18 * v + 0.08 * v2 + 0.06 * strata;
  g.c(lerp(1, 0.6, mossy) * k, lerp(0.95, 0.85, mossy) * k * (0.96 + 0.04 * strata), lerp(0.9, 0.5, mossy) * k);
  g.ao(0.65 + 0.35 * smoothstep(0, 1, y));
}
/** Skin of a tunnel along a list of stations {c:[x,y,z], n:[nx,nz] (across), fl, fr, s}. */
function skin(g, st, skip = () => false, N = 28) {
  const M = st.length, base = g.vcount, pts = st.map((S) => Array.from({ length: N + 1 }, (_, j) => skinPt(S, j / N)));
  g.m(MAT.earth);
  for (let i = 0; i < M; i++) for (let j = 0; j <= N; j++) {
    const p = pts[i][j], a = pts[Math.max(0, i - 1)][j], b = pts[Math.min(M - 1, i + 1)][j], c = pts[i][Math.max(0, j - 1)], d = pts[i][Math.min(N, j + 1)];
    let n = v3.norm(v3.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]));
    const S = st[i], to = [S.c[0] - p[0], S.c[1] + CY - p[1], S.c[2] - p[2]];
    if (v3.dot(n, to) < 0) n = v3.scale(n, -1);
    earthCol(g, S.s, j / N, p[4]);
    g.vertex(p[0], p[1], p[2], n[0], n[1], n[2], S.s, (j / N) * 8.5);
  }
  g.reset();
  const j0 = N >> 2, p0 = pts[0][j0], p1 = pts[1][j0], p2 = pts[0][j0 + 1];
  const cr = v3.cross([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]);
  const flip = v3.dot(cr, [st[0].c[0] - p0[0], st[0].c[1] + CY - p0[1], st[0].c[2] - p0[2]]) < 0;
  const W = N + 1;
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < N; j++) {
    if (skip(i, j)) continue;
    const a = base + i * W + j, b = a + W, c = b + 1, d = a + 1;
    if (flip) g.quadIdx(a, d, c, b); else g.quadIdx(a, b, c, d);
  }
}
/**
 * Patch of skin around a doorway: radial strips from the ring out to the rectangle of grid cells it replaces.
 * Cells i0..i1, and the first K rows up from the foot on side h.s.
 */
function doorPatch(g, st, h, i0, i1, K, N, depth) {
  const T = (k) => (h.s < 0 ? k / N : 1 - k / N);
  const edge = []; // [x, t] around the rectangle: up the left, across the top, down the right
  for (let k = 0; k <= K; k++) edge.push([st[i0].c[0], k / N, st[i0]]);
  for (let i = i0 + 1; i < i1; i++) edge.push([st[i].c[0], K / N, st[i]]);
  for (let k = K; k >= 0; k--) edge.push([st[i1].c[0], k / N, st[i1]]);
  const rr = h.r + 0.12, a0 = Math.asin(-h.cy / rr);
  const M = edge.length - 1, rows = 5;
  // match each boundary point to an angle on the ring, by arc length so strips stay even
  const acc = [0]; for (let i = 1; i <= M; i++) acc.push(acc[i - 1] + Math.hypot(edge[i][0] - edge[i - 1][0], (edge[i][1] - edge[i - 1][1]) * 8.5));
  const station = (x) => { let i = i0; while (i < i1 - 1 && st[i + 1].c[0] < x) i++; const a = st[i], b = st[i + 1], t = clamp((x - a.c[0]) / (b.c[0] - a.c[0]), 0, 1); return { c: [x, 0, 0], n: [0, 1], s: lerp(a.s, b.s, t), fl: lerp(a.fl, b.fl, t), fr: lerp(a.fr, b.fr, t), calm: lerp(a.calm, b.calm, t) }; };
  const cols = edge.map((e, i) => { const a = lerp(PI - a0, a0, acc[i] / acc[M]); return { e, x: h.x + Math.cos(a) * rr, y: i === 0 || i === M ? -0.05 : Math.max(0, h.cy + Math.sin(a) * rr) }; });
  const sample = (u, v) => {
    const c = cols[Math.round(u * M)], [ex, ek, eS] = c.e, outer = skinPt(eS, T(ek * N));
    const x = lerp(c.x, ex, v), y = lerp(c.y, outer[1], v), S = v === 1 ? eS : station(x), f = h.s < 0 ? S.fl : S.fr;
    const t = v === 1 ? T(ek * N) : h.s < 0 ? 1 - tAt(y, f) : tAt(y, f);
    const p = v === 1 ? outer : skinPt(S, t);
    const k = smoothstep(0, 1, v), z = lerp(h.s * (1.8 - depth), p[2], k);
    return { p: [x, y, z], s: S.s, t };
  };
  g.m(MAT.earth);
  g.surf(M, rows, (u, v) => sample(u, v).p, { facing: [0, -0.3, -h.s], uv: (u, v) => { const q = sample(u, v); return [q.s, q.t * 8.5]; }, onVertex: (gg, u, v, p) => { const q = sample(u, v); earthCol(gg, q.s, q.t, p[1]); } });
  g.reset();
}
function floorStrip(g, st) {
  g.m(MAT.earth2);
  g.surf(8, st.length - 1, (u, v) => { const S = st[Math.round(v * (st.length - 1))], w = (u - 0.5) * 3.7; return [S.c[0] + S.n[0] * w, S.c[1] + 0.002, S.c[2] + S.n[1] * w]; },
    { facing: [0, 1, 0], uv: (u, v) => [(u - 0.5) * 3.7, st[Math.round(v * (st.length - 1))].s], onVertex: (gg, u) => { const k = 0.6 + 0.4 * Math.sin(u * PI), e = Math.abs(u - 0.5) * 2; gg.color(k, k, k); if (LIVE.surf) gg.extra(1, 0, 1 - smoothstep(0.2, 0.55, e), smoothstep(0.5, 0.85, e) * 0.9); } });
  g.reset();
}
/** Bent timber rib following the section. */
function ribAt(g, S, inset = 0.1, w = 0.22) {
  const path = curve(24, (t) => skinPt({ ...S, calm: 0 }, t).slice(0, 3));
  g.m(MAT.honey2);
  g.sweep(path, [[-w / 2, -0.2], [-w / 2, inset], [-w / 2 + 0.04, inset + 0.04], [w / 2 - 0.04, inset + 0.04], [w / 2, inset], [w / 2, -0.2]], { side: [S.n[1], 0, -S.n[0]], center: [0, -0.05], crease: 50 });
}

// ------------------------------------------------------------------ the sloping bend between the two tunnels
let BEND = null;
/** Move the climb out of the way of the dormitory door and into the bend. Called from pre(). */
export function preBurrow(W) {
  BEND = null;
  fixBarrelHole(W);
  const A = W.L.get('hufflepuff_passage'), B = W.L.get('hufflepuff_burrow');
  if (!A || !B) return;
  const l = A.links.find((q) => q.steps && q.steps.space === A && (q.A === B || q.B === B));
  if (!l) return;
  const s = l.steps, C = W.C.colliders ? W.C : W.C.world;
  if (!C?.colliders || !B.floorCol || !B.rect) return;
  const L = (p) => A.F.l(p[0], p[1]), Wd = (p) => A.F.w(p[0], p[1]);
  const end = L(s.landing[1]), mouth = L(s.landing[2]), pb = l.portals.find((p) => p.space === B), pa = l.portals.find((p) => p.space === A), dirB = A.F.ld(pb.n[0], pb.n[1]);
  const turn = Math.atan2(dirB[1], dirB[0]), sg = Math.sign(turn), th = Math.abs(turn);
  if (th < 0.2 || th > 2 || L(pb.p)[0] < end[0] - 0.5 || B.F.l(...pb.p)[0] > 0) return;
  const rise = s.y1 - s.y0;
  // intersection of the two axes
  const kI = -mouth[1] / dirB[1], I = [mouth[0] + dirB[0] * kI, 0];
  const Rc = 3.0, T = Rc * Math.tan(th / 2);
  let x0 = I[0] - T - 2.2;
  for (const P of A.portals) if (P.foreign) x0 = Math.max(x0, L(P.p)[0] + 0.85);
  x0 = Math.min(x0, I[0] - T - 0.2);
  const lead = I[0] - T - x0, arc = Rc * th, tail = 1.6, total = lead + arc + tail;
  const ctr = [I[0] - T, sg * Rc], E = [I[0] + dirB[0] * T, dirB[1] * T];
  const into = kI + T + tail; // how far past the burrow mouth the climb ends
  const at = (d) => {
    if (d <= lead) return { p: [x0 + d, 0], t: [1, 0] };
    if (d <= lead + arc) { const a = ((d - lead) / Rc) * sg, c = Math.cos(a), sn = Math.sin(a); return { p: [ctr[0] + sn * sg * Rc, ctr[1] - c * sg * Rc], t: [c, sn] }; }
    const e = d - lead - arc; return { p: [E[0] + dirB[0] * e, E[1] + dirB[1] * e], t: dirB };
  };
  const hOf = (d) => { const t = clamp(d / total, 0, 1); return rise * (t * 0.6 + 0.4 * t * t * (3 - 2 * t)); };
  // arc length of the nearest point on the centre line
  const along = (x, z) => {
    const rx = x - ctr[0], rz = (z - ctr[1]) * sg; // rz<0 toward the passage axis
    const a = Math.atan2(rx, -rz);
    if (rx <= 0) return { d: x - x0, off: Math.abs(z) };
    if (a <= th) return { d: lead + a * Rc, off: Math.abs(Math.hypot(rx, rz) - Rc) };
    const ex = x - E[0], ez = z - E[1];
    return { d: lead + arc + ex * dirB[0] + ez * dirB[1], off: Math.abs(-ex * dirB[1] + ez * dirB[0]) };
  };
  const hAt = (x, z) => { const q = along(x, z); return q.d < 0 || q.off > 2.4 || q.d > total + 0.6 ? -1 : hOf(q.d); };

  // retire the old flight
  const mid = [(s.lo[0] + s.hi[0]) / 2, (s.lo[1] + s.hi[1]) / 2];
  for (const c of [...C.colliders.values()]) if (c.tag === 'int:steps' && Math.hypot(c.center[0] - mid[0], c.center[2] - mid[1]) < 0.5) C.remove(c);
  const seen = new Set();
  for (const list of W.L.surf.cells.values()) for (const q of list) {
    if (seen.has(q)) continue; seen.add(q);
    const b = q.bb; if (b[2] - b[0] > 12 || b[3] - b[1] > 12) continue;
    const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
    if (Math.hypot(cx - s.landing[1][0], cz - s.landing[1][1]) < 3 && Math.abs(q.fn(cx, cz, 1e9) - s.y1) < 1e-3) q.on = false;
  }
  // the burrow floor starts where the climb ends
  const bx0 = B.F.l(...pb.p)[0] + into;
  W.C.remove(B.floorCol);
  B.floorCol = W.L.floorRect(B.F, [bx0, B.rect[1] - 0.3, B.rect[2] + 0.3, B.rect[3] + 0.3], B.y, 0.4, 'int:' + B.id);

  const N = Math.ceil(total / 0.3), st = [];
  for (let i = 0; i <= N; i++) { const d = (i / N) * total, q = at(d); st.push({ p: q.p, n: [-q.t[1], q.t[0]], acc: d, h: hOf(d) }); }
  const ws = st.flatMap((q) => [-2.5, 2.5].map((k) => Wd([q.p[0] + q.n[0] * k, q.p[1] + q.n[1] * k])));
  const bb = [Math.min(...ws.map((p) => p[0])) - 1, Math.min(...ws.map((p) => p[1])) - 1, Math.max(...ws.map((p) => p[0])) + 1, Math.max(...ws.map((p) => p[1])) + 1];
  W.L.surf.add(bb, (x, z) => { const q = L([x, z]); const h = hAt(q[0], q[1]); return h < 0 ? -Infinity : s.y0 + h; }, 'domestic_bend');
  // walls of the bend
  for (const e of [-1, 1]) for (let i = 0; i < N; i += 2) {
    const a = st[i], b = st[Math.min(N, i + 2)], k = 1.7 * e, A2 = [a.p[0] + a.n[0] * k, a.p[1] + a.n[1] * k], B2 = [b.p[0] + b.n[0] * k, b.p[1] + b.n[1] * k];
    if (B2[0] < end[0] - 0.3 && Math.abs(B2[1]) < 1.8 && Math.abs(A2[1]) < 1.8 && a.acc < lead) continue;
    W.L.colWall(Wd(A2), Wd(B2), s.y0 - 0.2, s.y1 + 3.4, 0.3, A.F.wd(-a.n[0] * e, -a.n[1] * e), 'int:hufflepuff_passage');
  }
  // navigation follows the new slope
  const yAt = (p) => { const q = L(p); const h = hAt(q[0], q[1]); return h < 0 ? s.y0 : s.y0 + h; };
  const last = Wd(st[N].p);
  const route = [pa.inner, ...[0, 0.25, 0.5, 0.75, 1].map((t) => (t === 1 ? last : Wd(at(t * total).p)))];
  l.pts = l.A === A ? route : route.slice().reverse();
  l.yAt = (p) => (p === last ? s.y1 : yAt(p));
  const rec = (A.legs || []).find((r) => r.eid === l.edge);
  if (rec) {
    rec.mid = l.pts.map((p) => [p[0], l.yAt(p), p[1]]);
    const e = W.nav.getEdge(l.edge);
    if (e) { const na = rec.legs.find((q) => q.side === 'a')?.n || 0, nb = rec.legs.find((q) => q.side === 'b')?.n || 0, old = e.points || []; const { id, length, a, b, ...rest } = e; W.nav.addEdge(a, b, { ...rest, id, points: [...old.slice(0, na), ...rec.mid, ...(nb ? old.slice(-nb) : [])] }); }
  }
  A.blocks = A.blocks.filter((b) => !b.steps);
  BEND = { st, x0, bx0, rise, hAt, link: l, s0: x0 };
  l.domSteps = s; delete l.steps; // we draw this climb ourselves
}
/** The stock wall cutter cannot follow an overhanging hoop: give it a plain arched outline. */
function fixBarrelHole(W) {
  const l = W.L.links.find((q) => q.id === 'hufflepuff_barrels' && !q.off);
  if (!l?.portals.length) return;
  const sp = W.doorSpec(l.portals[0]);
  if (sp.shape !== 'hoop') return;
  const r = sp.w / 2, cy = r - 0.12;
  sp.pts = [[-r, 0], ...curve(16, (t) => { const a = PI - t * PI; return [Math.cos(a) * r, cy + Math.sin(a) * r]; }), [r, 0]];
}
/** One lighting zone for both halves of the tunnel. */
export function setupBurrow(W) {
  const a = W.cell('hufflepuff_passage'), b = W.cell('hufflepuff_burrow');
  if (a && b) b.zone = a.zone;
}

function buildBend(g, fl, fr) {
  const n = BEND.st.length;
  const st = BEND.st.map((q, i) => { const k = 1 - smoothstep(0, 1.6, q.acc); return { c: [q.p[0], q.h, q.p[1]], n: q.n, s: BEND.x0 + q.acc, fl: fl * k, fr: fr * k, calm: Math.min(1, Math.min(i, n - 1 - i) / 4) * 0.7 }; });
  skin(g, st); floorStrip(g, st);
  // timber sleepers across the slope
  g.m(MAT.honey2);
  for (let i = 2; i < n - 1; i += 2) { const S = st[i]; g.in(S.c[0], S.c[1], S.c[2], Math.atan2(S.n[0], S.n[1]), () => { g.jit(0.25, 0.85); g.bmm(-0.07, -0.08, -1.2, 0.07, 0.025, 1.2, 0.015, { skip: 'y' }); }); }
  g.c(1);
  ribAt(g, st[Math.round(n * 0.45)]); ribAt(g, st[n - 1]);
}

// ------------------------------------------------------------------ tunnels
function tunnel(R, o) {
  const x0 = o.x0 ?? R.x0, x1 = o.x1 ?? R.x1, r = R.sub('tunnel'), so = o.so || 0;
  const side = R.doors.filter((d) => Math.abs(d.nz) > 0.9).map((d) => { const sp = R.W.doorSpec(d.P); return { d, x: d.x, s: Math.sign(d.z), r: sp.w / 2, cy: sp.w / 2 - 0.12 }; });
  const ends = R.doors.filter((d) => Math.abs(d.nx) > 0.9);
  const flat = (x, s) => { let f = 0; for (const q of side) if (q.s === s) f = Math.max(f, 1 - smoothstep(q.r * 0.8, q.r + 1.8, Math.abs(x - q.x))); return f; };
  const clear = (x, s, m) => !side.some((q) => q.s === s && Math.abs(x - q.x) < q.r + m);
  const clear2 = (x, m) => clear(x, -1, m) && clear(x, 1, m);
  // stations: across axis is +z, so t<0.5 is the -z side
  const n = Math.ceil((x1 - x0) / 0.35);
  const station = (x, calm = 1) => ({ c: [x, 0, 0], n: [0, 1], s: x + so, fl: flat(x, -1), fr: flat(x, 1), calm });
  const st = Array.from({ length: n + 1 }, (_, i) => { const x = lerp(x0, x1, i / n); return station(x, Math.min(o.open0 ? smoothstep(0, 1.5, x - x0) : 1, o.open1 ? smoothstep(0, 1.5, x1 - x) : 1)); });
  const N = 28, K = 11;
  for (const h of side) { h.i0 = 0; h.i1 = n; for (let i = 0; i <= n; i++) { if (st[i].c[0] <= h.x - h.r - 0.35) h.i0 = i; if (st[i].c[0] >= h.x + h.r + 0.35) { h.i1 = i; break; } } }
  const skip = (i, j) => side.some((h) => i >= h.i0 && i < h.i1 && (h.s < 0 ? j < K : j >= N - K));

  const ribs = [];
  for (let x = x0 + (o.rib0 ?? 1.5); x < x1 - 1.2; x += 0.25) if (clear2(x, 1.3) && (!ribs.length || x - ribs[ribs.length - 1] > 4.2)) ribs.push(x);
  const nearRib = (x, m) => ribs.some((b) => Math.abs(b - x) < m);

  R.geo((g, q) => {
    skin(g, st, skip, N);
    floorStrip(g, st.filter((_, i) => i % 3 === 0 || i === n));
    // stepping flags
    for (let x = x0 + 0.6; x < x1 - 0.5; x += q.range(0.62, 0.8)) {
      const z = Math.sin(x * 0.9) * 0.25 + q.range(-0.12, 0.12), poly = blobPoly(q.range(0.26, 0.36), q, 16, 0.85, 1.25, 0.22).map(([a, b]) => [x + a, z + b]);
      g.m(MAT.pebble).jit(0.3, 0.85); g.uvOff = [q() * 3, q() * 3]; g.slab(poly, -0.01, 0.022, { bevel: 0.015, smooth: true });
    }
    g.uvOff = [0, 0]; g.c(1);
    for (const x of ribs) ribAt(g, station(x));
    // doorways
    for (const h of side) {
      const pts = hoopPts(h.r, h.cy, 28);
      const D = 0.18;
      doorPatch(g, st, h, h.i0, h.i1, K, N, D - 0.05);
      g.in(h.x, 0, h.s * 1.8, h.s < 0 ? 0 : PI, () => {
        doorRing(g, h.r, h.cy, { d: D, w: 0.24 });
        g.m(MAT.honey2).hrect(-0.75, -0.3, 0.75, 0.3, 0.012);
        if (!W_CASTLE.halls) { g.m(MAT.cob).reveal(pts, 0, -0.8); g.m(MAT.honey2).hrect(-1, -0.8, 1, 0, 0.01); fallbackLeaf(g, h.r, h.cy, -0.75); }
      });
    }
    // end caps
    for (const [x, sg, open] of [[x0, 1, o.open0], [x1, -1, o.open1]]) {
      if (open) continue;
      const d = ends.find((e) => Math.abs(e.x - x) < 0.5);
      g.in(x, 0, 0, sg * PI / 2, () => {
        g.m(MAT.earth).c(0.85, 0.82, 0.76); if (LIVE.surf) g.c(0.9);
        if (!d) { g.vrect(-2, 0, 2, 3.6, 0); g.c(1); return; }
        const sp = R.W.doorSpec(d.P), rr = sp.w / 2, cy = rr - 0.12, pts = hoopPts(rr, cy, 28);
        panel(g, 2.0, 3.6, hoopPts(rr, cy, 28, 0.1), rr + 0.1, cy, 0.02); g.c(1);
        doorRing(g, rr, cy, { w: 0.28, d: 0.2 });
        g.m(MAT.honey2).hrect(-0.8, -0.4, 0.8, 0.35, 0.012);
        if (d.foreign) { g.m(MAT.honey2).reveal(hoopPts(rr, cy, 28, 0.02), 0.05, -0.5); if (!W_CASTLE.halls) fallbackLeaf(g, rr, cy, -0.3); }
        else g.m(MAT.oakd).reveal(pts, 0.02, -0.35);
      });
    }
    // stones bedded in clusters along the foot of the walls
    g.m(MAT.pebble);
    for (let x = x0 + 0.8; x < x1 - 0.8; x += q.range(2.0, 4.0)) {
      const s = q.sign(), t0 = q.range(0.05, 0.2);
      if (!clear(x, s, 1.2) || nearRib(x, 0.6)) continue;
      for (let i = 0; i < (LIVE.surf ? 0 : 4); i++) {
        const k = i ? q.range(0.05, 0.1) : q.range(0.12, 0.17), u = clamp(t0 + (i ? q.range(-0.05, 0.06) : 0), 0.03, 0.3), t = s < 0 ? u : 1 - u;
        const S = station(x + (i ? q.range(-0.45, 0.45) : 0)), p = skinPt(S, t, -k * 0.15), p2 = skinPt(S, t, 0.2);
        g.along(p.slice(0, 3), p2.slice(0, 3), () => lump(g, 0, -k * 0.35, 0, k * 1.3, k * 0.75, k, [0.5, 0.46, 0.42], [0.85, 0.8, 0.75], { nu: 10, nv: 4, amp: 0.14, flat: 0.3, seed: x + i }));
      }
    }
    g.c(1);
    if (o.extra) o.extra(g, st[n]);
  });

  // ---- dressing
  for (let x = x0 + (o.lamp0 ?? 2.2); x < x1 - 1.2; x += 4.6) {
    const xx = nearRib(x, 0.6) ? x + 1.0 : x;
    globe(R, xx, 2.3, 0, CROWN, 9, { s: 1.15 });
  }
  const plants = ['fern', 'leafy', 'flowers', 'fern2', 'fern'];
  const pot = (k, x, z, s = 1, a = 0) => { P(R, k, x, 0, z, a, { s }); if (!R.dry) R.fx.blob(x, 0, z, 0.35 * s, 0.5); };
  let i = o.seed || 0, poked = !o.puff;
  for (const s of [-1, 1]) {
    for (let x = x0 + (o.d0 ?? 1.2) + (s > 0 ? 1.4 : 0); x < x1 - 1.2; x += r.range(2.6, 3.8)) {
      if (nearRib(x, 0.8)) x += 1.0;
      if (!clear(x, s, 1.0) || x > x1 - 1.0 || (o.avoid && Math.abs(x - o.avoid[0]) < 1.2 && Math.sign(o.avoid[1]) === s)) continue;
      const yaw = s < 0 ? 0 : PI, kind = i++ % 4;
      R.at(x, 0, s * 1.8, yaw, () => {
        if (kind === 0 || kind === 2) { const k = r.pick(plants); pot(k, 0, 0.55, r.range(0.95, 1.2), r() * 6); if (r() < 0.7) pot(r.pick(['cactus', 'cactus2', 'flowers']), 0.6, 0.5, 1.3, r() * 6); }
        else if (kind === 1) plantShelf(R, r);
        else { P(R, 'shrooms', 0, 0, 0.42, r() * 6, { s: 1.5 });
          if (!poked) { poked = true; const q = cue(R, 0, 0.3, 0.42); R.use(0, 0.3, 0.45, '碰碰蘑菇 Touch the mushrooms', () => { q.sound('magic_chime', 0.3); q.puff([0.9, 0.75, 0.4], 8, 0.5); q.burst('sparkle', [1, 0.85, 0.4], 0.4); q.say('蘑菇喷出一小团金色的孢子，闻起来像刚烤好的面包。', 'The mushrooms puff out a little cloud of golden spores that smells of fresh bread.'); }, { id: 'shrooms', r: 0.5 }); } P(R, 'stone', 0.5, 0, 0.4, r() * 6, { s: 1.2, tint: [0.8, 0.8, 0.75] }); P(R, 'stone', -0.45, 0, 0.35, r() * 6, { s: 0.8 }); }
      });
      if (kind === 3 && clear2(x + 1.1, 0.5) && !nearRib(x + 1.1, 0.5)) { const z = s * 0.9; P(R, 'hanger', x + 1.1, ceilOf(z) + 0.08, z, r() * 6, { s: 0.9 }); }
    }
  }
  // ivy over each doorway and a pot beside some
  side.forEach((h, k) => {
    R.at(h.x, 0, h.s * 1.8, h.s < 0 ? 0 : PI, () => {
      for (const e of k % 3 === 2 ? [1] : [-1, 1]) { const a = e * 1.0; P(R, 'ivy', Math.sin(a) * (h.r + 0.22), h.cy + Math.cos(a) * (h.r + 0.3), 0.26, 0, { s: [0.9, 0.8 + ((k + e + 2) % 3) * 0.2, 1] }); }
      const e = k % 2 ? 1 : -1, x = h.x + (h.s < 0 ? e : -e) * (h.r + 0.7);
      if (x > x0 + 0.5 && x < x1 - 0.5) pot(k % 2 ? 'flowers' : 'fern2', e * (h.r + 0.7), 0.45, 1.0, k);
    });
  });
}
/** Flat panel around a round hole. */
function panel(g, hw, top, pts, r, cy, z, dir = 1) {
  const proj = (p) => { const dx = p[0], dy = p[1] - cy; const tx = Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : 1e9, ty = dy > 1e-6 ? (top - cy) / dy : dy < -1e-6 ? -cy / dy : 1e9; const t = Math.min(tx, ty); return [dx * t, cy + dy * t]; };
  const N = [0, 0, dir];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const A = i === 0 ? [-hw, 0] : proj(a), B = i === pts.length - 2 ? [hw, 0] : proj(b);
    g.face([a[0], a[1], z], [b[0], b[1], z], [B[0], B[1], z], [A[0], A[1], z], N);
    if (Math.abs(A[0] - B[0]) > 1e-4 && Math.abs(A[1] - B[1]) > 1e-4) { const cx = Math.abs(A[0]) > Math.abs(B[0]) ? A[0] : B[0], cyy = Math.max(A[1], B[1]); if (Math.abs(Math.abs(cx) - hw) < 1e-3 && Math.abs(cyy - top) < 1e-3) g.face([A[0], A[1], z], [B[0], B[1], z], [cx, cyy, z], null, N); }
  }
}
function fallbackLeaf(g, r, cy, z) {
  g.m(MAT.honey).fill(hoopPts(r, cy, 24), z);
  g.m(MAT.honey2); for (let i = -4; i <= 4; i++) { const x = i * r * 0.2, l = Math.sqrt(r * r - x * x); g.vrect(x - 0.01, Math.max(0, cy - l), x + 0.01, cy + l, z + 0.005); }
  g.m(MAT.copper); blob(g, 0, cy, z + 0.05, 0.07, [1, 1, 1]); g.c(1);
}
/** Curved wall shelf of small cacti. */
function plantShelf(R, r) {
  R.geo((g) => put(g, tmpl('pshelf', (q) => {
    q.m(MAT.honey);
    const arc = [[-0.6, -0.15], ...curve(10, (t) => { const a = lerp(-PI / 2, PI / 2, t); return [Math.sin(a) * 0.6, Math.cos(a) * 0.32]; }), [0.6, -0.15]];
    q.slab(arc, 1.2, 1.25, { bottom: true, bevel: 0.01 });
    for (const s of [-1, 1]) rod4(q, [s * 0.3, 0.95, -0.05], [s * 0.3, 1.2, 0.2], 0.04);
  }), 0, 0, 0.02));
  P(R, 'cactus', -0.28, 1.25, 0.15, r() * 3, { s: 0.9 }); P(R, 'cactus2', 0.05, 1.25, 0.18, 0, { s: 1.1 }); P(R, 'cactus', 0.32, 1.25, 0.14, 1, { s: 0.65 });
}
/** A cactus that dances when poked. */
function dancer(R, x, z) {
  const st = R.state('cactus', { k: 0, a: 0 }), q = cue(R, x, 1.2, z);
  R.post(x, z, 0.25, 0.9);
  R.geo((g) => { g.m(MAT.honey2); rev(g, [[0.22, 0], [0.2, 0.05], [0.07, 0.15], [0.06, 0.7], [0.24, 0.82], [0.24, 0.86], [0, 0.86]], { x, z, seg: 14 }); });
  R.mover(x, 0.86, z, 0, (g) => { const y = potG2(g, 0.14, 0.18, MAT.copper); g.in(0, y, 0, 0, () => cactusG(g, 1.4, 0)); }, (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.15); st.a += dt * st.k * 5; const a = 0.03 + st.k * 0.22;
    return { rz: Math.sin(t * 6) * a, rx: Math.cos(t * 4.5) * a * 0.6, y: Math.abs(Math.sin(t * 6)) * 0.08 * st.k, ry: st.a };
  }, { key: 'dom_dancer', id: 'cactus', useY: 0.4, r: 0.5, prompt: '逗逗仙人掌 Poke the cactus', use: () => { st.k = 1; q.sound('magic_chime', 0.4); q.burst('sparkle', [1, 0.85, 0.4], 0.5, 0.2); q.say('仙人掌高兴地扭起了舞。', 'The cactus wiggles into a delighted little dance.'); } });
}

function passage(R) {
  const x1 = BEND ? BEND.x0 : R.x1;
  tunnel(R, { x1, open1: true, avoid: [6.5, 1.2], extra: (g, S) => { if (BEND) buildBend(g, S.fl, S.fr); } });
  if (BEND) { const S = BEND.st[Math.round(BEND.st.length * 0.68)]; globe(R, S.p[0], S.h + 2.3, S.p[1], S.h + CROWN, 9, { s: 1.15 }); }
  dancer(R, 6.5, 1.2);
  R.view([-12.4, 1.65, 0.3], [0, 1.45, -0.1], 72);
  R.view([9.6, 1.65, 0.3], [17.5, 2.1, -0.4], 72);
}
function burrow(R) {
  const x0 = BEND ? BEND.bx0 : R.x0;
  tunnel(R, { x0, open0: true, seed: 1, puff: true, lamp0: 3.2, rib0: 4.0, d0: 2.0, so: BEND ? BEND.x0 + BEND.st[BEND.st.length - 1].acc - x0 : 0 });
  R.light(R.x1 - 1.5, 2.2, 0, { i: 6, r: 5, color: GLOW, flicker: 0.03, vol: 0.1 });
  R.view([x0 + 0.4, 1.65, -0.2], [8, 1.45, 0.2], 72);
}

// ------------------------------------------------------------------ barrel recess
const rTop = (z) => 3.0 + 1.45 * Math.sqrt(Math.max(0, 1 - (z / 3.05) ** 2));
function recess(R) {
  const d = R.doors.find((q) => q.kind === 'barrels'), r = R.sub('recess');
  const tint = () => { const v = r.range(0.6, 1); return [v, v * 0.95, v * 0.9]; };
  R.geo((g) => {
    g.m(MAT.cvault); g.surf(16, 3, (u, v) => { const z = lerp(-3.02, 3.02, u); return [lerp(-3.1, 3.0, v), rTop(z), z]; }, { facing: [0, -1, 0], ao: (u) => 0.6 + 0.4 * Math.sin(u * PI) });
    g.m(MAT.ctrim); for (const x of [0.2, 2.2]) g.rib(curve(16, (t) => { const z = lerp(-2.98, 2.98, t); return [x, rTop(z) + 0.03, z]; }), 0.35, 0.2, 'beam');
    for (const s of [-1, 1]) g.bmm(-3, 2.85, s * 3 - 0.12, 3, 3.05, s * 3 + 0.12, 0.02);
    R.fx.stain(0.5, 0.01, 0.3, 1.4, 0.4);
  });
  if (d) R.onWall(d, () => {
    const sp = R.W.doorSpec(d.P), rr = sp.w / 2, cy = rr - 0.12;
    // local +X runs toward -z in the room; the slanted wall reaches 2.4 m to the left and 2.27 m to the right
    const roomZ = (x, z) => R.P(x, 0, z)[2], ceil = (x, z) => rTop(roomZ(x, z));
    const xl = -3.0, xr = 2.5;
    // the great cask whose head is the door
    R.geo((g) => {
      const inner = hoopPts(rr, cy, 36), outer = hoopPts(rr, cy, 36, 0.14);
      g.m(MAT.cask); g.band(inner, outer, -0.05, 0.3, { back: false });
      g.m(MAT.oakd); g.reveal(inner, 0, -0.35);
      g.m(MAT.iron); g.band(hoopPts(rr, cy, 36, 0.13), hoopPts(rr, cy, 36, 0.17), 0.1, 0.22, { back: false });
      // stave joints on the rim
      g.m(MAT.oakd).c(0.4); for (let i = 1; i < 36; i += 2) { const a = inner[i], b = outer[i]; g.face([a[0] - 0.006, a[1], 0.303], [a[0] + 0.006, a[1], 0.303], [b[0] + 0.006, b[1], 0.303], [b[0] - 0.006, b[1], 0.303], [0, 0, 1]); } g.c(1);
      // boarded backing behind the stack
      g.m(MAT.plankd).c(0.6); panel(g, 3.4, 4.6, hoopPts(rr, cy, 28, 0.1), rr + 0.1, cy, 0.015); g.c(1);
      // cradle and gantry carrying the upper row
      g.m(MAT.oakd);
      for (const s of [-1, 1]) {
        g.prism([[s * 0.5, 0], [s * 1.15, 0], [s * 1.15, 0.75], [s * 1.02, 0.45], [s * 0.8, 0.15]], 0.02, 0.26, { bevel: 0.01 });
        for (const z of [0.35, 1.05]) g.bmm(s * 1.22 - 0.07, 0, z - 0.07, s * 1.22 + 0.07, 2.08, z + 0.07, 0.02, { skip: 'y' });
        for (const z of [0.35, 1.05]) { const e = s < 0 ? xl : xr; g.bmm(s * 1.22, 0.0, z - 0.07, e, 0.1, z + 0.07, 0.015, { skip: 'y' }); g.bmm(s * 1.22, 1.04, z - 0.07, e, 1.14, z + 0.07, 0.015); }
      }
      for (const z of [0.35, 1.05]) g.bmm(xl - 0.2, 2.04, z - 0.09, xr + 0.2, 2.2, z + 0.09, 0.02);
      for (const x of [-1.3, 0, 1.3]) for (const e of [-1, 1]) for (const z of [0.35, 1.05]) g.prism([[x + e * 0.25, 2.2], [x + e * 0.5, 2.2], [x + e * 0.5, 2.4]], z - 0.07, z + 0.07);
    });
    R.solid(-2.1, 0.7, 1.9, 1.4, 3.4); R.solid(1.85, 0.7, 1.4, 1.4, 3.4);
    const big = (x, y, s, z = 0.72) => P(R, 'bigcask', x, y, z, 0, { s, rot: [0, 0, r.range(-1.2, 1.2)], tint: tint() });
    const small = (x, y, s, z = 0.7, k = 'caskf') => P(R, k, x, y, z, 0, { s, rot: [0, 0, k === 'casktap' ? 0 : r.range(-1, 1)], tint: tint() });
    for (const s of [-1, 1]) {
      small(s * 1.78, 0.1 + 0.46, 1.18, 0.72, s < 0 ? 'casktap' : 'caskf');
      small(s * 1.76, 1.14 + 0.43, 1.1, 0.68);
    }
    for (const x of [-1.3, 0, 1.3]) big(x, 2.2 + 0.58, 1.0, 0.75 + r.range(-0.05, 0.08));
    // outer and top casks, sized to tuck under the vault
    const fit = (x, y, max) => { const room = Math.min(ceil(x, 0.3), ceil(x, 1.2)) - y - 0.05; return Math.min(max, room / 0.8); };
    { const k = fit(-2.4, 2.2, 1.1); if (k > 0.6) small(-2.4, 2.2 + 0.39 * k, k, 0.65); }
    { const k = fit(2.25, 2.2, 0.8); if (k > 0.6) small(2.25, 2.2 + 0.39 * k, k, 0.65); }
    small(-2.62, 0.1 + 0.36, 0.92, 0.6); small(-2.6, 1.14 + 0.36, 0.92, 0.6);
    // nest smaller casks in the valleys between the big ones
    const nest = (x, max) => { const y0 = 2.78; let k = max; const yOf = (q) => y0 + Math.sqrt(Math.max(0, (0.6 + 0.39 * q) ** 2 - 0.65 ** 2)); while (k > 0.6 && yOf(k) + 0.4 * k > Math.min(ceil(x, 0.3), ceil(x, 1.1)) - 0.04) k -= 0.05; if (k > 0.6) small(x, yOf(k), k, 0.7); };
    nest(-0.65, 1.25); nest(0.65, 1.25);
    { const k = fit(-2.0, 3.25, 0.8); if (k > 0.6) small(-2.02, 3.2 + 0.3 * k, k, 0.65); }
  });
  // stacks along the side walls
  R.at(1.55, 0, 3, PI, () => caskPyramid(R, 0, 0.6, 0, 3, { s: 1.0, tap: true, prop: 'caskf' }));
  R.at(1.2, 0, -3, 0, () => {
    caskPyramid(R, 0.2, 0.6, 0, 3, { rows: 2, prop: 'caskf' });
    P(R, 'barrel', -1.6, 0, 0.5, 0, { s: 1.1 }); candles(R, -1.65, 1.01, 0.6, {});
    R.breakable('dom_bottle2', -1.45, 1.01, 0.62, 0, { tint: [0.3, 0.2, 0.05] });
  });
  const q = cue(R, 1.55, 1.0, 1.8);
  R.use(1.55, 1.0, 1.9, '敲错一个桶 Tap the wrong barrel', () => { q.sound('knock', 0.7); q.sound('splash', 0.8); q.burst('splash', [0.8, 0.7, 0.4], 1.5, 0.6); q.say('哗啦！一股醋浇了你一身。看来不是这个桶。', 'Whoosh! A drenching of vinegar. Wrong barrel.'); }, { id: 'vinegar', r: 0.7 });
  hangLamp(R, 0.9, 3.05, -0.1, { prop: 'ironlamp', s: 1.2, light: 9, r: 6.5, color: AMBER, links: 0.4, vol: 0.1 });
  R.light(1.5, 1.6, -1.2, { i: 3, r: 5, color: AMBER, flicker: 0.1, vol: 0.05 });
  R.view([2.9, 1.7, 0.1], [-2.4, 1.75, -0.15], 75);
}

/** Bespoke cask head for the Hufflepuff entrance. */
export function initDoors(W) {
  if (!W.doors) return;
  const l = W.L.links.find((q) => q.id === 'hufflepuff_barrels' && !q.off);
  if (!l) return;
  const Pt = l.portals.find((p) => p.space.id === 'barrel_recess') || l.portals[0];
  if (!Pt?.twin) return;
  const spec = W.doorSpec(Pt); spec.leaf = true;
  const r = spec.w / 2, cy = r - 0.12, n = Pt.n;
  // hinge on one side, swinging back into the passage
  const dir = [-n[0], -n[1]];
  const leafDef = {
    key: 'domestic_barrel_door',
    motion: swingM(-r * 0.75, 1.65, 0.05),
    build(g) {
      const pts = hoopPts(r - 0.01, cy, 32);
      g.m(MAT.oakd).prism(pts, -0.05, 0.05);
      for (const f of [1, -1]) g.in(0, 0, 0, f > 0 ? 0 : PI, () => {
        const nb = 9, w = (2 * r) / nb, ext = (x) => Math.sqrt(Math.max(0, (r - 0.02) ** 2 - x * x));
        for (let i = 0; i < nb; i++) {
          const xa = -r + i * w + 0.03 * (i === 0) + 0.006, xb = -r + (i + 1) * w - 0.03 * (i === nb - 1) - 0.006, poly = [];
          for (let k = 0; k <= 3; k++) { const x = lerp(xa, xb, k / 3); poly.push([x, Math.max(0.01, cy - ext(x))]); }
          for (let k = 3; k >= 0; k--) { const x = lerp(xa, xb, k / 3); poly.push([x, cy + ext(x)]); }
          g.m(MAT.cask).jit(0.3); g.uvOff = [i * 0.37, i * 0.11]; g.prism(poly, 0.04, 0.07, { back: false });
        }
        g.uvOff = [0, 0]; g.c(1);
        g.m(MAT.oakd); for (const y of [cy - 0.45, cy + 0.45]) { const hw = Math.sqrt(r * r - 0.45 * 0.45) - 0.1; g.bmm(-hw, y - 0.06, 0.06, hw, y + 0.06, 0.11, 0.015); g.m(MAT.iron); for (let x = -hw + 0.1; x < hw; x += 0.25) g.bx(x - 0.015, y - 0.015, 0.11, x + 0.015, y + 0.015, 0.125, 'z'); g.m(MAT.oakd); }
        g.m(MAT.iron); g.band(hoopPts(r - 0.09, cy, 32), hoopPts(r - 0.02, cy, 32), 0.05, 0.09, { back: false });
        zAxis(g, 0.3, cy - 0.1, 0.07, () => { g.m(MAT.beech).c(0.6); rev(g, [[0.07, 0], [0.06, 0.04], [0, 0.04]], { seg: 12 }); g.c(1); });
        if (f < 0) { g.m(MAT.chalk).c(0.22); for (let i = 0; i < 5; i++) { const x = -0.35 + i * 0.07 + (i > 1 ? 0.08 : 0); g.vrect(x, cy + 0.05, x + 0.018, cy + 0.2, 0.075); } g.c(1); }
        else { g.m(MAT.brass); ringV(g, -0.5, cy, 0.1, 0.08, 0.015, 12, 4); }
      });
    },
  };
  W.doors.add({ id: l.id, pos: [Pt.p[0] + n[0] * 0.1, Pt.y ?? l.A.y, Pt.p[1] + n[1] * 0.1], dir, spec, style: 'barrel', leaf: leafDef, cell: W.bySpace.get(Pt.space), room: Pt.other.id, secret: true, prompt: '敲击酒桶 Tap the barrel', link: l, speed: 0.7 });
}

const TSTYLE = { wall: MAT.earth, trim: MAT.honey2, floor: 'none', walls: 'none', ceil: MAT.earth, ceiling: 'custom', ceilAt: (x, z) => ceilOf(z), plinth: false, cornice: false, shafts: false, dado: null, tint: [1, 1, 1] };
const TLOOK = { min: 0.8, bounce: [0.06, 0.04, 0.022], base: [0.006, 0.005, 0.004], fill: [0.004, 0.004, 0.003], haze: 0.003, topFall: 0.8, grime: 0.4, damp: 0.05, day: 0, sun: 0 };

export const burrows = {
  barrel_recess: { style: { wall: MAT.rubble, trim: MAT.ctrim, surround: MAT.oakd, floor: MAT.cfloor, ceil: MAT.cvault, ceiling: 'custom', wallTop: 4.5, ceilAt: (x, z) => rTop(z), plinth: false, cornice: false, shafts: false, dado: null, plainDoors: true, tint: [1, 1, 1] },
    look: { min: 0.7, bounce: [0.03, 0.02, 0.012], base: [0.004, 0.004, 0.005], fill: [0, 0, 0], haze: 0.004, topFall: 0.5, grime: 0.8, damp: 0.15, day: 0, sun: 0 }, reroute: true, fixtures: false, build: recess },
  hufflepuff_passage: { style: TSTYLE, look: TLOOK, reroute: false, fixtures: false, build: passage },
  hufflepuff_burrow: { style: TSTYLE, look: TLOOK, reroute: false, fixtures: false, build: burrow },
};
