// Instanced tableware and feast food for the Great Hall.
import { Kit, rng, v3, lerp, clamp, saturate, smoothstep, PI, TAU, bez, qbez, spline, noise2, hexLin } from '../kit.js';
import { TABLE_H } from './hall_layout.js';

const C = (h, k = 1.18) => hexLin(h).map((v) => Math.min(1, v * k));
const sc = (c, k) => c.map((v) => Math.min(1, v * k));
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const COL = {
  crust: C('#c08038'), crustD: C('#8e5220'), crustL: C('#dcaa60'), crumb: C('#ccb88c'),
  roast: C('#a85e28'), roastD: C('#7a3c18'), roastL: C('#c88440'), meat: C('#b06058'), ham: C('#c88478'),
  pea: C('#5f8a2a'), carrot: C('#d86a1a'), potato: C('#c8923e'), mash: C('#c8b48a'), leaf: C('#4a7a2a'),
  apple: C('#a8221a'), appleG: C('#8aa83a'), orange: C('#e0801a'), grape: C('#4a1a3a'), grapeG: C('#a8b850'), pear: C('#b8a040'),
  cheese: C('#e0b040'), cream: C('#d8ccb8'), choc: C('#4e2c1a'), jam: C('#8a1020'), jelly: C('#c01830'), jellyG: C('#3a9a40'),
  gravy: C('#5e3016'), soup: C('#c86a20'), egg: C('#dcd6c8'), yolk: C('#f0a018'), bacon: C('#a04a34'), sausage: C('#8e4a26'), pumpkin: C('#d8701a'),
};

const REMAP = { food: 'h_food', crust: 'h_crust', gloss: 'h_glaze', gold: 'h_gold', silver: 'h_silver', pewter: 'h_pewter' };
function defineFoodMats(M) {
  if (M.ids.has('h_food')) return;
  // x: 0..1 feast lift, 1..2 browning (see shader.js)
  M.define('h_food', 'organic', 0.12, [0.9, 0.9, 0.9], [0.68, 0.64, 0.6], 0.5, { mode: 'food', bump: 0.7, x: 1.25 });
  M.define('h_crust', 'organic', 0.14, [0.95, 0.9, 0.84], [0.62, 0.48, 0.36], 0.6, { mode: 'food', bump: 0.9, x: 1.8 });
  M.define('h_glaze', 'organic', 0.1, [0.92, 0.9, 0.88], [0.66, 0.58, 0.52], 0.32, { mode: 'food', bump: 0.5, val: 0.7, rv: 1.2, spec: 0.6, x: 1.7 });
  M.define('h_fruit', 'organic', 0.2, [0.9, 0.9, 0.9], [0.74, 0.72, 0.7], 0.28, { mode: 'food', bump: 0.12, val: 0.4, x: 0.8 });
  M.define('h_gold', 'hammered', 0.25, [0.95, 0.62, 0.2], [0.55, 0.34, 0.12], 0.28, { mode: 'metal', x: 0.3, bump: 0.25 });
  M.define('h_silver', 'hammered', 0.25, [0.8, 0.79, 0.77], [0.42, 0.4, 0.37], 0.27, { mode: 'metal', x: 0.35, bump: 0.25 });
  M.define('h_pewter', 'hammered', 0.3, [0.6, 0.6, 0.58], [0.35, 0.34, 0.33], 0.36, { mode: 'metal', x: 0.4, bump: 0.3 });
}
function remap(k) { const m = k.m.bind(k); k.m = (n, ...a) => m(REMAP[n] || n, ...a); return k; }

// ---------------------------------------------------------------- primitives
const isLo = (k) => k.detail < 0.6;
const S = (k, n) => (isLo(k) ? Math.max(5, Math.round(n * 0.45)) : n);

/** Lumpy rounded solid with a colour gradient from bottom (c0) to top (c1). */
function lump(k, x, y, z, rx, ry, rz, c0, c1 = c0, o = {}) {
  const lo = isLo(k), nu = o.nu ? (lo ? o.nu : Math.round(o.nu * 1.3)) : (lo ? 6 : 14), nv = o.nv ? (lo ? o.nv : o.nv + 1) : (lo ? 3 : 8), amp = o.amp ?? 0.08, seed = o.seed ?? x * 31 + z * 17;
  const flat = o.flat ?? 0.6, sq = o.sq || 1, yaw = o.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw);
  k.m(o.mat || 'food');
  const nz = (a, b) => noise2(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6 + b * 1.8, 3);
  k.surf(nu, nv, (u, v) => {
    const a = u * TAU, b = lerp(-PI / 2 * flat, PI / 2, v);
    let cb = Math.cos(b), sb = Math.sin(b);
    if (sq !== 1) { cb = Math.pow(Math.max(cb, 0), sq); sb = Math.sign(sb) * Math.pow(Math.abs(sb), sq); }
    const m = (v === 1 ? 1 : 1 + amp * nz(a, b)) * (o.mod ? o.mod(a, b) : 1);
    const px = Math.cos(a) * cb * rx * m, pz = Math.sin(a) * cb * rz * m;
    return [x + px * cs + pz * sn, y + ry * flat * 0.8 + sb * ry * (sb < 0 ? 0.8 / flat * flat : 1) * (1 + (m - 1) * 0.6), z - px * sn + pz * cs];
  }, { wrap: true, face: (p) => [p[0] - x, p[1] - y - ry * 0.4, p[2] - z], uv: [rx * 6, ry * 3],
    pen: (u, v) => { const n = lo ? 0 : nz(u * TAU + 3, v * 2); k.c(sc(mixc(c0, c1, saturate(v * 1.3 - 0.15 + n * 0.7)), 0.85 + 0.3 * (0.5 + 0.5 * noise2(u * 9 + seed, v * 5, 11)))); k.occ(lerp(0.65, 1, smoothstep(0, 0.5, v))); } });
}
/** Heap of small items filling a disc. */
function heap(k, x, y, z, rx, rz, h, n, r, cols, o = {}) {
  const R = k.R, lo = isLo(k);
  // core
  lump(k, x, y - h * 0.15, z, rx * 0.92, h * 0.75, rz * 0.92, sc(cols[0], 0.5), sc(cols[0], 0.75), { mat: o.mat || 'food', amp: 0.15, nu: lo ? 8 : 10, nv: lo ? 3 : 4, flat: 0.2 });
  if (lo) return;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * 0.95, hh = h * 0.62 * Math.sqrt(Math.max(0, 1 - d * d));
    const c = sc(R.pick(cols), R.range(0.8, 1.15)), s = r * R.range(0.8, 1.25);
    lump(k, x + Math.cos(a) * d * rx, y + hh - s * 0.3, z + Math.sin(a) * d * rz, s * (o.ex || 1), s * (o.ey || 0.85), s, sc(c, 0.6), c, { mat: o.mat || 'food', nu: o.nu || 6, nv: o.nv || 4, amp: o.amp ?? 0.12, yaw: R() * 3, seed: i * 1.7, sq: o.sq });
  }
}
function stick(k, a, b, r, c0, c1 = c0, o = {}) {
  const lo = isLo(k), m = v3.lerp(a, b, 0.5); m[1] += o.bend || 0;
  const P = lo ? [a, b] : [a, v3.lerp(a, m, 0.15), v3.lerp(a, m, 0.6), m, v3.lerp(m, b, 0.4), v3.lerp(m, b, 0.85), b];
  k.m(o.mat || 'gloss');
  k.pipe(P, lo ? r : (t) => r * (o.taper ? lerp(1, o.taper, t) : 1) * (0.35 + 0.65 * Math.pow(Math.sin(clamp(t, 0.02, 0.98) * PI), 0.3)), lo ? 4 : 9, { caps: true, pen: (t) => k.c(mixc(c0, c1, 0.5 + 0.5 * Math.sin(t * 9 + a[0] * 50))) });
}
function lathe(k, x, y, z, P, seg = 16, o = {}) { k.lathe2(x, y, z, P, { seg: S(k, seg), fixed: true, crease: 60, ...o }); }

// ---------------------------------------------------------------- tableware
function plate(k, x, y, z, r, mat, o = {}) {
  k.m(mat, o.tint || 1);
  const h = o.h || r * 0.13;
  const P = isLo(k) ? [[r * 0.7, 0], [r, h], [r * 0.72, h * 0.35], [0, h * 0.3]] : [[r * 0.62, 0], [r * 0.7, h * 0.2], [r * 0.78, h * 0.55], [r * 0.98, h * 0.9], [r, h], [r * 0.97, h * 1.05], [r * 0.8, h * 0.72], [r * 0.7, h * 0.32], [r * 0.4, h * 0.26], [0, h * 0.25]];
  lathe(k, x, y, z, P, o.seg || 24, { sx: o.sx || 1, sz: o.sz || 1, mod: o.mod });
  return y + h * 0.28;
}
function bowl(k, x, y, z, r, h, mat, foot = 0) {
  k.m(mat);
  const P = isLo(k) ? [[r * 0.4, 0], [r * 0.4, foot], [r * 0.9, foot + h * 0.5], [r, foot + h], [r * 0.9, foot + h * 0.7]]
    : [[r * 0.45, 0], [r * 0.46, 0.006], [foot ? r * 0.15 : r * 0.4, foot * 0.5 + 0.008], [r * 0.45, foot + 0.01], [r * 0.8, foot + h * 0.35], [r * 0.95, foot + h * 0.75], [r * 1.03, foot + h], [r * 0.97, foot + h], [r * 0.88, foot + h * 0.6]];
  lathe(k, x, y, z, P, 20);
  return y + foot + h * 0.7;
}
function board(k, w, d, y = 0) { k.m('oak', 1); k.rb(0, y + 0.012, 0, w, 0.024, d, 0.008); return y + 0.024; }

function goblet(k, mat, kind, fill) {
  k.m(mat);
  const lo = isLo(k);
  let P, top, fr;
  if (kind === 0) { P = [[0.034, 0], [0.035, 0.005], [0.018, 0.014], [0.008, 0.035], [0.007, 0.055], [0.014, 0.064], [0.007, 0.073], [0.01, 0.09], [0.03, 0.108], [0.039, 0.135], [0.041, 0.168], [0.038, 0.168], [0.035, 0.14]]; top = 0.15; fr = 0.036; }
  else if (kind === 1) { P = [[0.038, 0], [0.038, 0.008], [0.014, 0.025], [0.01, 0.05], [0.018, 0.06], [0.012, 0.07], [0.036, 0.085], [0.048, 0.11], [0.05, 0.14], [0.047, 0.14], [0.044, 0.12]]; top = 0.128; fr = 0.045; }
  else { P = [[0.032, 0], [0.033, 0.006], [0.02, 0.02], [0.012, 0.05], [0.014, 0.08], [0.026, 0.11], [0.032, 0.15], [0.036, 0.19], [0.033, 0.19], [0.03, 0.165]]; top = 0.172; fr = 0.031; }
  if (lo) { const r = fr + 0.004, h = top + 0.015; P = [[0.034, 0], [0.009, h * 0.25], [0.009, h * 0.5], [r, h * 0.72], [r, h], [0, h * 0.9]]; }
  lathe(k, 0, 0, 0, P, 16);
  if (!lo) {
    if (kind === 1) { k.m('gem', [0.8, 0.1, 0.1]); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.ball(Math.cos(a) * 0.047, 0.112, Math.sin(a) * 0.047, 0.006, 1, 5); } }
    k.m('h_fruit', fill); k.disc(0, top, 0, fr + 0.001, 14);
  }
}
function jug(k, mat, kind, tint) {
  k.m(mat, tint || 1);
  const lo = isLo(k);
  const P = kind === 0 ? [[0.05, 0], [0.056, 0.012], [0.046, 0.026], [0.074, 0.08], [0.082, 0.125], [0.07, 0.175], [0.044, 0.225], [0.042, 0.255], [0.058, 0.29], [0.054, 0.292], [0.038, 0.25], [0, 0.245]]
    : kind === 1 ? [[0.06, 0], [0.064, 0.015], [0.055, 0.03], [0.06, 0.07], [0.064, 0.11], [0.055, 0.17], [0.046, 0.22], [0.05, 0.25], [0.058, 0.3], [0.052, 0.3], [0.046, 0.27], [0, 0.265]]
      : [[0.045, 0], [0.05, 0.01], [0.03, 0.04], [0.06, 0.09], [0.07, 0.13], [0.055, 0.19], [0.025, 0.26], [0.022, 0.31], [0.04, 0.35], [0.036, 0.352], [0.018, 0.31], [0, 0.3]];
  const H = P[P.length - 3][1];
  lathe(k, 0, 0, 0, lo ? P.filter((_, i) => i % 2 === 0 || i === P.length - 1) : P, 18, { mod: lo ? null : (a, t, i) => (i >= P.length - 4 && i < P.length - 2 ? 1 + 0.4 * Math.pow(Math.max(0, Math.cos(a - PI)), 6) : 1) });
  k.pipe(bez([0.035, H * 0.9, 0], [0.15, H * 1.02, 0], [0.13, H * 0.5, 0], [0.06, H * 0.38, 0], lo ? 3 : 9), (t) => 0.011 - t * 0.004, lo ? 4 : 6);
  if (!lo) {
    const bands = kind === 0 ? [[0.083, 0.125], [0.045, 0.235]] : kind === 1 ? [[0.061, 0.07], [0.056, 0.17], [0.052, 0.25]] : [[0.071, 0.13], [0.026, 0.27]];
    for (const [r, y] of bands) k.torus(0, y, 0, r, 0.005, 18, 4);
    k.m('h_fruit', kind === 1 ? [0.7, 0.25, 0.03] : [0.2, 0.02, 0.03]); k.disc(0, H * 0.93, 0, kind === 2 ? 0.02 : 0.04, 12);
  }
}
function cutlery(k, mat, r) {
  if (isLo(k)) return;
  k.m(mat);
  for (const s of [-1, 1]) {
    const x = s * (r + 0.035);
    k.rb(x, 0.005, 0.05, 0.012, 0.008, 0.1, 0.003);
    if (s > 0) k.bx(x, 0.005, -0.05, 0.018, 0.003, 0.11);
    else { k.bx(x, 0.006, -0.02, 0.006, 0.004, 0.05); k.bx(x, 0.007, -0.055, 0.024, 0.003, 0.025); for (let i = -1; i <= 1; i++) k.bx(x + i * 0.009, 0.008, -0.085, 0.004, 0.003, 0.04); }
  }
}
function napkin(k, x, z, col) {
  if (isLo(k)) return;
  k.m('linen', col);
  k.tf(x, 0, z, 0.08, () => {
    k.pipe([[0, 0.016, -0.09], [0, 0.017, 0], [0, 0.016, 0.09]], (t) => 0.017 * (1 - 0.15 * Math.sin(t * PI)), 10, { caps: true });
    k.m('gold'); k.pipe([[0, 0.017, -0.012], [0, 0.017, 0.012]], 0.0175, 10);
  });
}
function tureen(k, mat) {
  k.m(mat);
  lathe(k, 0, 0, 0, [[0.07, 0], [0.075, 0.01], [0.05, 0.03], [0.12, 0.07], [0.15, 0.13], [0.14, 0.17], [0.15, 0.18], [0.12, 0.21], [0.06, 0.25], [0.02, 0.26], [0.03, 0.28], [0, 0.3]], 20, { sx: 1.3 });
  if (!isLo(k)) for (const s of [-1, 1]) k.pipe(bez([s * 0.18, 0.15, 0], [s * 0.27, 0.18, 0], [s * 0.26, 0.09, 0], [s * 0.17, 0.1, 0], 6), 0.01, 5);
}

// ---------------------------------------------------------------- food items
function fowl(k, x, y, z, s, yaw = 0) {
  const R = k.R, lo = isLo(k);
  k.tf(x, y, z, yaw, () => {
    lump(k, 0, 0, 0, 0.13, 0.085, 0.095, COL.roastD, COL.roastL, { mat: 'gloss', amp: 0.07, nu: lo ? 7 : 14, nv: lo ? 4 : 8, seed: R() * 9, mod: (a, b) => 1 + 0.08 * Math.cos(a * 2) });
    for (const e of [-1, 1]) {
      lump(k, 0.06, 0.03, e * 0.085, 0.065, 0.042, 0.04, COL.roastD, COL.roast, { mat: 'gloss', yaw: e * 0.3 });
      if (!lo) {
        stick(k, [0.1, 0.08, e * 0.09], [0.17, 0.12, e * 0.06], 0.022, COL.roast, COL.roastD, { taper: 0.6 });
        k.m('bone'); k.rod([0.165, 0.118, e * 0.062], [0.2, 0.135, e * 0.05], 0.008, 5); k.ball(0.2, 0.135, e * 0.05, 0.013, 1, 6);
        lump(k, -0.06, 0.04, e * 0.09, 0.05, 0.025, 0.022, COL.roastD, COL.roast, { mat: 'gloss', yaw: -e * 0.4 });
      }
    }
  }, s);
}
function loaf(k, x, y, z, s, yaw, kind = 0) {
  const lo = isLo(k);
  k.tf(x, y, z, yaw, () => {
    if (kind === 0) lump(k, 0, 0, 0, 0.1, 0.065, 0.1, COL.crust, COL.crustD, { mat: 'crust', amp: 0.06, nu: lo ? 7 : 16, nv: lo ? 3 : 8, flat: 0.4, mod: lo ? null : (a, b) => 1 - 0.08 * Math.pow(Math.abs(Math.cos(a * 2)), 12) * saturate(b) });
    else if (kind === 1) lump(k, 0, 0, 0, 0.2, 0.045, 0.05, COL.crust, COL.crustD, { mat: 'crust', amp: 0.05, nu: lo ? 6 : 16, nv: lo ? 3 : 6, flat: 0.5, sq: 0.8, mod: lo ? null : (a, b) => 1 - 0.1 * Math.pow(Math.abs(Math.sin(Math.cos(a) * 9)), 8) * saturate(b * 2) });
    else lump(k, 0, 0, 0, 0.045, 0.035, 0.045, COL.crust, COL.crustD, { mat: 'crust', amp: 0.08, flat: 0.4 });
  }, s);
}
function pie(k, x, y, z, r, h, o = {}) {
  const lo = isLo(k);
  k.m('crust');
  const P = lo ? [[r * 0.9, 0], [r, h], [r * 0.6, h * 1.15], [0, h * 1.2]] : [[r * 0.85, 0], [r * 0.95, h * 0.5], [r, h * 0.92], [r * 1.04, h], [r * 0.95, h * 1.08], [r * 0.85, h * 1.02], [r * 0.6, h * 1.15], [r * 0.3, h * 1.22], [0, h * 1.24]];
  lathe(k, x, y, z, P, 28, { crease: 80, mod: lo ? null : (a, t, i) => (i >= 2 && i <= 4 ? 1 + 0.03 * Math.sin(a * 14) : 1), pen: (i, t, a) => k.c(mixc(COL.crustL, COL.crustD, saturate(t * 0.9 + 0.2 * Math.sin(a * 5 + i)))) });
  if (!lo) {
    k.c(COL.crustD);
    if (o.lattice) for (let i = -2; i <= 2; i++) for (const d of [0, 1]) { const q = (i / 3) * r * 0.8, L = Math.sqrt(Math.max(0, (r * 0.82) ** 2 - q * q)); const pts = []; for (let j = 0; j <= 4; j++) { const w = lerp(-L, L, j / 4), rr = Math.hypot(w, q) / r; const yy = y + h * (1.24 - rr * rr * 0.3) + 0.004; pts.push(d ? [x + q, yy, z + w] : [x + w, yy, z + q]); } k.pipe(pts, r * 0.05, 4); }
    else { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.tf(x + Math.cos(a) * r * 0.45, y + h * 1.19, z + Math.sin(a) * r * 0.45, -a, () => k.ell(0, 0, 0, r * 0.16, r * 0.03, r * 0.08, 6)); } k.ball(x, y + h * 1.25, z, r * 0.1, 0.7, 6); }
  }
}
function apple(k, x, y, z, r, c) {
  const lo = isLo(k);
  lump(k, x, y, z, r, r * 0.9, r, sc(c, 0.7), mixc(c, COL.cheese, 0.25), { mat: 'h_fruit', amp: 0.03, flat: 1, nu: lo ? 5 : 10, nv: lo ? 3 : 7 });
  if (!lo) { k.m('bark'); k.rod([x, y + r * 1.6, z], [x + r * 0.15, y + r * 2.05, z], 0.003, 3); }
}
function grapes(k, x, y, z, c, dir = [1, -0.3, 0], n = 16) {
  const R = k.R;
  if (isLo(k)) { lump(k, x, y - 0.03, z, 0.06, 0.035, 0.04, c, c, { mat: 'h_fruit' }); return; }
  const d = v3.norm(dir);
  for (let i = 0; i < n; i++) {
    const t = i / n, sp = 0.035 * (1 - t * 0.7);
    const p = v3.mad([x, y, z], d, t * 0.13);
    k.m('h_fruit', sc(c, R.range(0.7, 1.3)));
    k.ball(p[0] + R.range(-sp, sp), p[1] + R.range(-sp, sp) * 0.7, p[2] + R.range(-sp, sp), 0.014, 1.15, 8, { rings: 5 });
  }
}
function garnish(k, rx, rz, y, n, cols, r = 0.025) {
  if (isLo(k)) return;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + k.R() * 0.3, c = k.R.pick(cols); lump(k, Math.cos(a) * rx, y, Math.sin(a) * rz, r * 1.2, r * 0.8, r, sc(c, 0.6), c, { nu: 6, nv: 4, yaw: a, seed: i, mat: 'gloss' }); }
}
function wedge(k, x, y, z, r, h, ang, yaw, c, side) {
  k.tf(x, y, z, yaw, () => {
    const pts = [[0, 0]]; for (let i = 0; i <= 5; i++) { const a = -ang / 2 + (ang * i) / 5; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    k.m('food', side || c); k.prism(pts, 0, h, { front: false });
    k.m('food', c); k.polyXZ(pts, h);
  });
}
function slice(k, x, y, z, rx, rz, yaw, c, rim, tilt = 0.25) {
  k.tf(x, y, z, [0, yaw, tilt], () => {
    k.m('food', rim); lathe(k, 0, 0, 0, [[rx, 0], [rx, 0.012]], 12, { sz: rz / rx });
    k.m('food', c); lathe(k, 0, 0, 0, [[rx, 0.012], [rx * 0.85, 0.014], [0, 0.014]], 12, { sz: rz / rx, pen: (i) => k.c(i === 0 ? rim : c) });
  });
}

// ---------------------------------------------------------------- centre dishes (long axis = x)
const DISHES = {
  turkey: (k) => { const y = plate(k, 0, 0, 0, 0.2, 'silver', { sx: 1.45, seg: 28 }); fowl(k, 0, y, 0, 1.25); garnish(k, 0.2, 0.125, y, 14, [COL.potato, COL.carrot, COL.leaf], 0.026); },
  chickens: (k) => { const y = plate(k, 0, 0, 0, 0.17, 'gold', { sx: 1.5 }); fowl(k, -0.1, y, 0, 0.8, 0.3); fowl(k, 0.1, y, 0.01, 0.8, 2.9); garnish(k, 0.19, 0.11, y, 10, [COL.leaf, COL.potato], 0.02); },
  beef: (k) => {
    const y = plate(k, 0, 0, 0, 0.18, 'silver', { sx: 1.5 });
    lump(k, -0.07, y, 0, 0.13, 0.09, 0.09, COL.roastD, COL.roast, { mat: 'gloss', sq: 0.7, amp: 0.08, nu: isLo(k) ? 7 : 14 });
    for (let i = 0; i < 4; i++) slice(k, 0.09 + i * 0.03, y + 0.01 + i * 0.008, 0, 0.06, 0.075, 0.1 * i, COL.meat, COL.roastD, 0.3);
    garnish(k, 0.2, 0.12, y, 10, [COL.crust, COL.leaf], 0.024);
  },
  ham: (k) => {
    const y = plate(k, 0, 0, 0, 0.18, 'gold', { sx: 1.4 });
    lump(k, -0.03, y, 0, 0.15, 0.1, 0.1, COL.roastD, C('#a04a20'), { mat: 'gloss', amp: 0.05, nu: isLo(k) ? 7 : 18, nv: isLo(k) ? 4 : 10, mod: (a, b) => (1 - 0.25 * Math.max(0, Math.cos(a))) * (isLo(k) ? 1 : 1 + 0.03 * Math.sin(a * 10 + b * 10)) });
    stick(k, [0.08, y + 0.08, 0], [0.2, y + 0.1, 0], 0.03, COL.roast, COL.roastD, { taper: 0.5 });
    k.m('linen'); k.tf(0.2, y + 0.1, 0, [0, 0, -PI / 2 + 0.15], () => lathe(k, 0, -0.02, 0, [[0.018, 0], [0.03, 0.05], [0, 0.05]], 10));
    garnish(k, 0.19, 0.125, y, 12, [COL.orange, COL.jam], 0.018);
  },
  pie: (k) => { const y = plate(k, 0, 0, 0, 0.19, 'pewter'); pie(k, 0, y, 0, 0.15, 0.08); },
  pies: (k) => { const y = plate(k, 0, 0, 0, 0.17, 'silver', { sx: 1.5 }); pie(k, -0.1, y, 0, 0.1, 0.06, { lattice: true }); pie(k, 0.11, y, 0.01, 0.1, 0.07); },
  bread: (k) => {
    const y = board(k, 0.5, 0.28);
    loaf(k, -0.12, y, 0.01, 1, 0.4, 0); loaf(k, 0.08, y, -0.06, 0.9, 0.1, 1); loaf(k, 0.1, y, 0.06, 0.8, -0.15, 1);
    for (let i = 0; i < 3; i++) loaf(k, 0.02 + i * 0.08, y + 0.06, 0.0 + (i % 2) * 0.02, 1, i, 2);
  },
  rolls: (k) => {
    k.m('wicker'); lathe(k, 0, 0, 0, [[0.1, 0], [0.15, 0.06], [0.16, 0.09], [0.15, 0.09], [0.13, 0.05], [0, 0.04]], 16, { sx: 1.3 });
    k.m('linen'); lathe(k, 0, 0.04, 0, [[0.13, 0], [0.17, 0.06], [0.12, 0.03], [0, 0.02]], 12, { sx: 1.3, mod: (a) => 1 + 0.08 * Math.sin(a * 5) });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; loaf(k, Math.cos(a) * 0.12, 0.06, Math.sin(a) * 0.08, 1.05, a, 2); }
    loaf(k, 0.03, 0.1, 0, 1.1, 1, 2); loaf(k, -0.05, 0.1, 0.01, 1, 2, 2);
  },
  potatoes: (k) => { const y = bowl(k, 0, 0, 0, 0.16, 0.09, 'silver'); heap(k, 0, y - 0.01, 0, 0.14, 0.14, 0.11, 22, 0.032, [COL.potato, COL.crust, COL.crustL], { mat: 'gloss', ex: 1.2 }); },
  peas: (k) => { const y = bowl(k, 0, 0, 0, 0.14, 0.08, 'gold'); heap(k, 0, y - 0.01, 0, 0.12, 0.12, 0.07, 60, 0.011, [COL.pea, C('#6f9a30')], { nu: 4, nv: 3, amp: 0 }); },
  carrots: (k) => {
    const y = bowl(k, 0, 0, 0, 0.15, 0.07, 'silver');
    lump(k, 0, y - 0.02, 0, 0.125, 0.05, 0.125, sc(COL.carrot, 0.5), sc(COL.carrot, 0.7), { mat: 'gloss', flat: 0.2 });
    if (isLo(k)) return;
    for (let i = 0; i < 22; i++) {
      const a = k.R() * TAU, d = Math.sqrt(k.R()) * 0.09, x = Math.cos(a) * d, z = Math.sin(a) * d, b = k.R() * TAU, L = 0.05;
      const yy = y + 0.045 - d * 0.3 + k.R() * 0.015, dx = Math.cos(b) * L, dz = Math.sin(b) * L;
      stick(k, [x - dx, yy, z - dz], [x + dx, yy + k.R.range(-0.01, 0.015), z + dz], 0.014, COL.carrot, C('#e08030'), { taper: 0.45 });
    }
  },
  mash: (k) => { const y = bowl(k, 0, 0, 0, 0.15, 0.09, 'pewter'); lump(k, 0, y - 0.02, 0, 0.13, 0.065, 0.13, sc(COL.mash, 0.75), COL.mash, { amp: 0.14, flat: 0.2, nu: isLo(k) ? 8 : 16, nv: isLo(k) ? 3 : 8, mod: (a, b) => 1 + 0.06 * Math.sin(a * 3 + b * 12) }); if (!isLo(k)) { k.m('h_fruit', COL.cheese); k.rb(0.01, y + 0.058, 0, 0.04, 0.015, 0.03, 0.005); } },
  fruit: (k) => {
    const y = bowl(k, 0, 0, 0, 0.17, 0.07, 'gold', 0.1);
    const cols = [COL.apple, COL.appleG, COL.orange, COL.apple, COL.pear];
    lump(k, 0, y - 0.02, 0, 0.13, 0.07, 0.13, sc(COL.apple, 0.5), sc(COL.orange, 0.6), { flat: 0.2 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; apple(k, Math.cos(a) * 0.11, y, Math.sin(a) * 0.11, 0.04, cols[i % 5]); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; apple(k, Math.cos(a) * 0.055, y + 0.055, Math.sin(a) * 0.055, 0.04, cols[(i + 2) % 5]); }
    apple(k, 0, y + 0.11, 0, 0.04, COL.apple);
    grapes(k, 0.1, y + 0.08, 0.08, COL.grape, [0.6, -0.6, 0.5]); grapes(k, -0.1, y + 0.08, -0.06, COL.grapeG, [-0.6, -0.6, -0.4]);
  },
  cheese: (k) => {
    const y = board(k, 0.42, 0.28);
    wedge(k, -0.12, y, 0, 0.12, 0.08, 4.6, PI, COL.cheese, COL.crustD);
    wedge(k, 0.06, y, -0.06, 0.11, 0.06, 0.7, 0.3, COL.cream, COL.crumb);
    wedge(k, 0.08, y, 0.07, 0.09, 0.05, 0.8, -0.4, C('#e8c870'), COL.jam);
    grapes(k, 0.0, y + 0.03, 0.08, COL.grape, [1, 0, 0.2], 12);
  },
  cake: (k) => {
    k.m('silver'); lathe(k, 0, 0, 0, [[0.07, 0], [0.02, 0.03], [0.02, 0.08], [0.16, 0.1], [0.16, 0.11], [0, 0.11]], 20);
    k.m('food', COL.cream); lathe(k, 0, 0.11, 0, [[0.12, 0], [0.125, 0.01], [0.12, 0.1], [0.11, 0.11], [0, 0.11]], 24);
    k.m('h_fruit', COL.jam); lathe(k, 0, 0.11, 0, [[0.123, 0.07], [0.124, 0.1], [0.112, 0.114], [0, 0.114]], 24, { mod: (a, t, i) => (i === 0 ? 1.005 : 1) });
    if (!isLo(k)) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.m('food', COL.cream); k.ball(Math.cos(a) * 0.09, 0.23, Math.sin(a) * 0.09, 0.016, 0.8, 6); k.m('h_fruit', COL.jam); k.ball(Math.cos(a) * 0.09, 0.25, Math.sin(a) * 0.09, 0.01, 1, 5); }
  },
  jelly: (k) => {
    const y = plate(k, 0, 0, 0, 0.16, 'silver', { sx: 1.5 });
    for (const [x, c] of [[-0.1, COL.jelly], [0.1, COL.jellyG]]) { k.m('h_fruit', c); lathe(k, x, y, 0, [[0.08, 0], [0.085, 0.02], [0.07, 0.06], [0.075, 0.08], [0.05, 0.13], [0.03, 0.15], [0, 0.155]], 24, { crease: 80, mod: (a) => 1 + 0.1 * Math.cos(a * 8) }); }
  },
  tarts: (k) => {
    const y = plate(k, 0, 0, 0, 0.17, 'gold', { sx: 1.5 });
    for (let i = 0; i < 7; i++) {
      const x = i < 4 ? -0.15 + i * 0.1 : -0.1 + (i - 4) * 0.1, z = i < 4 ? -0.05 : 0.055, c = [COL.jam, C('#d89a20'), COL.choc][i % 3];
      k.m('crust', COL.crust); lathe(k, x, y, z, [[0.03, 0], [0.042, 0.025], [0.036, 0.027]], 12);
      k.m('h_fruit', c); k.disc(x, y + 0.024, z, 0.037, isLo(k) ? 6 : 12);
    }
  },
  pudding: (k) => {
    const y = plate(k, 0, 0, 0, 0.17, 'silver');
    lump(k, 0, y, 0, 0.11, 0.12, 0.11, sc(COL.choc, 0.8), C('#5a3018'), { mat: 'crust', flat: 0.3, amp: 0.06, nu: isLo(k) ? 8 : 16 });
    lump(k, 0, y + 0.07, 0, 0.085, 0.085, 0.085, COL.cream, COL.cream, { mat: 'gloss', flat: 0.1, amp: 0.15, nu: isLo(k) ? 6 : 14, mod: (a, b) => 1 + 0.12 * Math.sin(a * 7) * (1 - b) });
    if (!isLo(k)) for (let i = 0; i < 3; i++) { k.m('h_fruit', COL.jelly); k.ball(Math.cos(i * 2) * 0.015, y + 0.17, Math.sin(i * 2) * 0.015, 0.012, 1, 6); }
  },
  sausages: (k) => {
    const y = plate(k, 0, 0, 0, 0.16, 'pewter', { sx: 1.5 });
    const n = isLo(k) ? 6 : 15;
    for (let i = 0; i < n; i++) { const L = i < 8 ? 0 : i < 13 ? 1 : 2, j = L === 0 ? i - 3.5 : L === 1 ? i - 10 : i - 13.5, x = j * 0.042; stick(k, [x, y + 0.018 + L * 0.03, -0.07], [x + k.R.range(-0.02, 0.02), y + 0.018 + L * 0.03, 0.07], 0.019, COL.sausage, COL.roastD, { bend: 0.005 }); }
  },
  stew: (k) => {
    const y = bowl(k, 0, 0, 0, 0.17, 0.12, 'copper', 0.02);
    k.m('h_fruit', COL.gravy); k.disc(0, y + 0.015, 0, 0.158, isLo(k) ? 8 : 20);
    if (!isLo(k)) { for (let i = 0; i < 14; i++) { const a = k.R() * 6, d = k.R() * 0.12, c = k.R.pick([COL.roastD, COL.carrot, COL.potato]); lump(k, Math.cos(a) * d, y + 0.005, Math.sin(a) * d, 0.02, 0.014, 0.018, c, c, { nu: 5, nv: 3, mat: 'gloss', sq: 0.6 }); } k.m('silver'); k.rod([0.05, y, 0], [0.2, y + 0.15, 0.05], 0.006, 4); }
  },
  fish: (k) => {
    const y = plate(k, 0, 0, 0, 0.15, 'silver', { sx: 1.8 });
    k.m('gloss');
    const P = []; for (let i = 0; i <= 10; i++) P.push([lerp(-0.2, 0.16, i / 10), y + 0.035, Math.sin(i / 3) * 0.01]);
    k.sweep([[0, -1], [-0.8, -0.5], [-1, 0], [-0.8, 0.5], [0, 1], [0.8, 0.5], [1, 0], [0.8, -0.5]], P, { closed: true, crease: 100, ref: [0, 1, 0], scale: (t) => { const s = 0.06 * Math.pow(Math.sin(clamp(t * 0.95 + 0.03, 0, 1) * PI), 0.6) * (1 - t * 0.5) + 0.008; return [s, s * 0.6]; }, pen: (t) => k.c(mixc(C('#c87858'), C('#d8a080'), 0.5 + 0.5 * Math.sin(t * 30))) });
    k.c(C('#8a6a58')); k.face([0.15, y + 0.035, 0], [0.23, y + 0.04, 0.06], [0.23, y + 0.04, -0.06], null, [0, 1, 0]);
    if (!isLo(k)) for (let i = 0; i < 4; i++) { k.m('h_fruit', C('#e8d040')); k.rcyl(-0.12 + i * 0.07, y + 0.068 - Math.abs(i - 1.2) * 0.006, 0, 0.022, 0.006, 0.002, 10); }
  },
  chops: (k) => {
    const y = plate(k, 0, 0, 0, 0.18, 'gold', { sx: 1.5 });
    const n = isLo(k) ? 5 : 11;
    for (let i = 0; i < n; i++) { const L = i < 7 ? 0 : 1, a = (i / 7) * TAU, x = Math.cos(a) * (L ? 0.07 : 0.15), z = Math.sin(a) * (L ? 0.04 : 0.08); lump(k, x, y + L * 0.035, z, 0.06, 0.022, 0.042, COL.roastD, COL.roast, { mat: 'gloss', yaw: a * 1.3, seed: i, sq: 0.7 }); if (!isLo(k)) { k.m('bone'); k.rod([x, y + L * 0.035 + 0.02, z], [x * 1.35, y + L * 0.035 + 0.03, z * 1.4], 0.007, 4); } }
  },
  greens: (k) => { const y = bowl(k, 0, 0, 0, 0.15, 0.09, 'pewter'); heap(k, 0, y - 0.01, 0, 0.13, 0.13, 0.1, 26, 0.026, [COL.leaf, C('#3a6a22'), C('#6a8a30')], { ex: 1.3, ey: 0.7, amp: 0.25 }); },
  yorkshires: (k) => {
    const y = plate(k, 0, 0, 0, 0.18, 'silver', { sx: 1.4 });
    for (let i = 0; i < 10; i++) { const L = i < 7 ? 0 : 1, a = (i / 7) * TAU + L, x = Math.cos(a) * (L ? 0.06 : 0.15), z = Math.sin(a) * (L ? 0.04 : 0.09); k.m('crust'); lathe(k, x, y + L * 0.05, z, [[0.03, 0], [0.046, 0.03], [0.05, 0.05], [0.038, 0.056], [0.024, 0.035], [0, 0.03]], 14, { crease: 80, mod: (q) => 1 + 0.12 * Math.sin(q * 5 + i), pen: (j) => k.c(j < 2 ? COL.crustL : j < 4 ? COL.crust : COL.crustL) }); }
  },
  trifle: (k) => {
    const y = bowl(k, 0, 0, 0, 0.15, 0.1, 'gold', 0.05);
    lump(k, 0, y, 0, 0.135, 0.07, 0.135, sc(COL.cream, 0.85), COL.cream, { flat: 0.2, amp: 0.1, nu: isLo(k) ? 8 : 14 });
    if (!isLo(k)) for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.03 + (i / 9) * 0.08; lump(k, Math.cos(a) * d, y + 0.075 - d * 0.4, Math.sin(a) * d, 0.016, 0.02, 0.016, COL.jam, COL.jelly, { mat: 'h_fruit', nu: 6, nv: 4 }); }
  },
  // breakfast
  eggs: (k) => {
    const y = plate(k, 0, 0, 0, 0.17, 'silver', { sx: 1.5 });
    for (let i = 0; i < 6; i++) { const x = -0.14 + (i % 3) * 0.1 + (i > 2 ? 0.05 : 0), z = i > 2 ? 0.05 : -0.05; lump(k, x, y, z, 0.05, 0.008, 0.045, COL.egg, COL.egg, { mat: 'gloss', amp: 0.15, flat: 0.2, seed: i }); lump(k, x, y + 0.006, z, 0.018, 0.014, 0.018, COL.yolk, COL.yolk, { mat: 'gloss', amp: 0, nu: 6, nv: 3, flat: 0.2 }); }
  },
  bacon: (k) => {
    const y = plate(k, 0, 0, 0, 0.16, 'gold', { sx: 1.5 });
    const n = isLo(k) ? 5 : 12;
    for (let i = 0; i < n; i++) { const x = -0.15 + (i % 8) * 0.042 + (i > 7 ? 0.06 : 0), yy = y + 0.006 + (i > 7 ? 0.015 : 0) + (i % 2) * 0.006; k.m('gloss'); k.surf(2, isLo(k) ? 2 : 8, (u, v) => [x + (u - 0.5) * 0.04 + Math.sin(v * 8 + i) * 0.006, yy + Math.sin(v * 12 + i) * 0.005, (v - 0.5) * 0.17], { face: [0, 1, 0], pen: (u) => k.c(u > 0.7 ? COL.ham : COL.bacon) }); }
  },
  toast: (k) => {
    const y = plate(k, 0, 0, 0, 0.16, 'silver', { sx: 1.4 });
    for (let s = 0; s < 3; s++) for (let i = 0; i < 5; i++) k.tf(-0.12 + s * 0.12, y + 0.008 + i * 0.016, (s % 2) * 0.02, i * 0.5 + s, () => { k.m('crust', COL.crustD); k.bx(0, 0, 0, 0.1, 0.014, 0.1, 'yY'); k.m('crust', COL.crustL); k.rectXZ(-0.05, -0.05, 0.05, 0.05, 0.007); });
  },
  porridge: (k) => { const y = bowl(k, 0, 0, 0, 0.15, 0.1, 'pewter'); lump(k, 0, y, 0, 0.135, 0.03, 0.135, sc(COL.crumb, 0.8), COL.crumb, { flat: 0.1, amp: 0.1 }); k.m('h_fruit', COL.yolk); k.disc(0.02, y + 0.034, 0.01, 0.04, 10); },
  pastries: (k) => {
    const y = plate(k, 0, 0, 0, 0.17, 'silver', { sx: 1.5 });
    for (let i = 0; i < 6; i++) k.tf(-0.13 + (i % 3) * 0.13, y + 0.025, i < 3 ? -0.05 : 0.05, i * 1.3, () => { k.m('crust'); const P = []; for (let j = 0; j <= 8; j++) { const a = lerp(-1.3, 1.3, j / 8); P.push([Math.sin(a) * 0.045, 0, Math.cos(a) * 0.045 - 0.03]); } k.pipe(P, (t) => 0.008 + 0.022 * Math.sin(t * PI) * (1 + 0.12 * Math.sin(t * 30)), isLo(k) ? 4 : 7, { pen: (t) => k.c(mixc(COL.crustL, COL.crustD, 0.5 + 0.5 * Math.sin(t * 30))) }); });
  },
};
const MAINS = ['turkey', 'chickens', 'beef', 'ham', 'pie', 'pies', 'stew', 'fish', 'sausages', 'chops', 'turkey', 'beef'];
const SIDES = ['bread', 'rolls', 'potatoes', 'peas', 'carrots', 'mash', 'cheese', 'potatoes', 'greens', 'yorkshires'];
const SWEETS = ['fruit', 'cake', 'jelly', 'tarts', 'pudding', 'trifle'];
const BREAKFAST = ['eggs', 'bacon', 'toast', 'porridge', 'pastries', 'sausages', 'fruit', 'rolls', 'bread', 'cheese'];

// ---------------------------------------------------------------- portions on dinner plates
const PORTIONS = [
  (k) => { for (let i = 0; i < 2; i++) slice(k, -0.02 + i * 0.03, 0.004 + i * 0.008, 0.01, 0.045, 0.035, i, COL.meat, COL.roastD, 0.15); heap(k, 0.04, 0, -0.04, 0.03, 0.03, 0.025, 8, 0.008, [COL.pea], { nu: 4, nv: 3 }); for (let i = 0; i < 3; i++) lump(k, -0.04 + i * 0.03, 0, -0.05 + (i % 2) * 0.015, 0.022, 0.018, 0.02, COL.crustD, COL.potato, { mat: 'gloss', nu: 6, nv: 4 }); },
  (k) => { lump(k, 0, 0, 0, 0.06, 0.03, 0.045, COL.roastD, COL.roastL, { mat: 'gloss' }); for (let i = 0; i < 3; i++) stick(k, [-0.05, 0.012, 0.05 + i * 0.012 - 0.01], [0.05, 0.014, 0.045 + i * 0.012 - 0.01], 0.009, COL.carrot, COL.carrot, { taper: 0.5 }); lump(k, 0.05, 0, -0.04, 0.03, 0.025, 0.03, sc(COL.mash, 0.8), COL.mash); },
  (k) => { pie(k, 0.01, 0, 0, 0.055, 0.035); heap(k, -0.04, 0, 0.04, 0.03, 0.03, 0.025, 8, 0.008, [COL.pea], { nu: 4, nv: 3 }); lump(k, -0.03, 0, -0.05, 0.03, 0.025, 0.028, sc(COL.mash, 0.8), COL.mash); },
  (k) => { lump(k, 0, 0, 0, 0.065, 0.025, 0.06, sc(COL.mash, 0.8), COL.mash); for (let i = 0; i < 3; i++) stick(k, [-0.05, 0.045, -0.03 + i * 0.03], [0.05, 0.045, -0.02 + i * 0.03], 0.014, COL.sausage, COL.roastD); k.m('h_fruit', COL.gravy); k.disc(0, 0.004, 0, 0.08, 12); },
  (k) => { for (let i = 0; i < 2; i++) lump(k, -0.02 + i * 0.04, i * 0.012, -0.01, 0.05, 0.02, 0.036, COL.roastD, COL.roast, { mat: 'gloss', yaw: i, sq: 0.7 }); heap(k, 0.0, 0, 0.055, 0.035, 0.025, 0.03, 6, 0.014, [COL.leaf], { amp: 0.2 }); heap(k, -0.05, 0, -0.04, 0.025, 0.025, 0.025, 5, 0.012, [COL.carrot]); },
  (k) => { loaf(k, -0.03, 0, 0, 0.9, 0, 2); wedge(k, 0.02, 0, -0.02, 0.06, 0.03, 0.8, 0.5, COL.cheese, COL.crustD); apple(k, 0.02, 0, 0.05, 0.025, COL.apple); },
];
const BPORTIONS = [
  (k) => { lump(k, -0.02, 0, 0, 0.045, 0.007, 0.04, COL.egg, COL.egg, { mat: 'gloss', amp: 0.15, flat: 0.2 }); lump(k, -0.02, 0.005, 0, 0.016, 0.012, 0.016, COL.yolk, COL.yolk, { mat: 'gloss', amp: 0, nu: 6, nv: 3, flat: 0.2 }); for (let i = 0; i < 2; i++) stick(k, [0.04 + i * 0.025, 0.013, -0.05], [0.04 + i * 0.025, 0.013, 0.05], 0.012, COL.sausage, COL.roastD); },
  (k) => { for (let i = 0; i < 2; i++) k.tf(-0.02 + i * 0.04, 0.008 + i * 0.012, 0, i * 0.6, () => { k.m('crust', COL.crustD); k.bx(0, 0, 0, 0.09, 0.013, 0.09, 'yY'); k.m('crust', COL.crustL); k.rectXZ(-0.045, -0.045, 0.045, 0.045, 0.0065); }); },
  (k) => { k.m('ceramic', 0.9); lathe(k, 0, 0, 0, [[0.03, 0], [0.07, 0.05], [0.065, 0.05]], 14); k.m('food', COL.crumb); k.disc(0, 0.042, 0, 0.064, 12); },
];

// ---------------------------------------------------------------- batching
export function buildTableware(room, W, seats, staff, lay) {
  const ctx = W.ctx, R = rng('hall-food');
  defineFoodMats(W.mats);
  const groups = new Map(); // key -> {t, list, set}
  const tpl = (name, fn, o = {}) => W.tpl('hall_' + name, (k) => { k.R = rng(name); fn(remap(k)); }, { lod: (k) => { k.R = rng(name); k.detail = 0.4; fn(remap(k)); }, lodDist: o.lod || 14, maxDist: o.max || 90 });
  const add = (set, t, x, y, z, yaw, s = 1, color) => {
    const key = set + '/' + t.name; let g = groups.get(key); if (!g) groups.set(key, (g = { t, set, list: [] }));
    g.list.push({ position: room.W(x, y, z), rotation: yaw, scale: s, color });
  };
  const T = {};
  const get = (n, fn, o) => (T[n] ||= tpl(n, fn, o));
  const setting = (m, v) => get(`set_${m}${v}`, (k) => { plate(k, 0, 0, 0, 0.135, m, { mod: v && !isLo(k) ? (a, t, i) => (i > 2 && i < 7 ? 1 + 0.02 * Math.sin(a * 12) : 1) : null }); cutlery(k, m === 'gold' ? 'gold' : 'silver', 0.135); if (v === 1) napkin(k, -0.25, 0, [1, 0.95, 0.85]); }, { lod: 10, max: 80 });
  const fills = [[0.22, 0.02, 0.03], [0.75, 0.3, 0.04], [0.5, 0.3, 0.08]];
  const gob = (m, v) => get(`gob_${m}${v}`, (k) => goblet(k, m, v, fills[v]), { lod: 9, max: 70 });
  const jugs = [get('jug0', (k) => jug(k, 'silver', 0)), get('jug1', (k) => jug(k, 'gold', 1)), get('jug2', (k) => jug(k, 'gold', 2)), get('jug3', (k) => jug(k, 'gold', 0)), get('jug4', (k) => jug(k, 'pewter', 1))];
  const dish = (n) => get('d_' + n, DISHES[n], { lod: 13, max: 100 });
  const portion = (i, b) => get((b ? 'bp' : 'p') + i, (b ? BPORTIONS : PORTIONS)[i], { lod: 9, max: 45 });
  const tur = get('tureen', (k) => tureen(k, 'silver'), { lod: 12 });
  const gravy = get('gravy', (k) => { const y = bowl(k, 0, 0, 0, 0.05, 0.06, 'silver', 0.015); k.m('h_fruit', COL.gravy); k.disc(0, y + 0.008, 0, 0.046, 10); }, { lod: 8, max: 30 });
  const salt = get('salt', (k) => { k.m('silver'); lathe(k, 0, 0, 0, [[0.02, 0], [0.022, 0.01], [0.014, 0.05], [0.016, 0.07], [0, 0.09]], 10); lathe(k, 0.05, 0, 0.01, [[0.02, 0], [0.022, 0.01], [0.014, 0.05], [0.016, 0.07], [0, 0.09]], 10); }, { lod: 6, max: 25 });
  const roll = get('roll', (k) => loaf(k, 0, 0, 0, 0.9, 0, 2), { lod: 8, max: 35 });
  const epergne = get('epergne', (k) => {
    k.m('gold'); lathe(k, 0, 0, 0, [[0.1, 0], [0.1, 0.015], [0.04, 0.05], [0.025, 0.12], [0.04, 0.15], [0.02, 0.18], [0.018, 0.4], [0.03, 0.42]], 16);
    const y = bowl(k, 0, 0.16, 0, 0.2, 0.06, 'gold'); const y2 = bowl(k, 0, 0.4, 0, 0.11, 0.05, 'gold');
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; apple(k, Math.cos(a) * 0.13, y, Math.sin(a) * 0.13, 0.04, [COL.apple, COL.orange, COL.appleG][i % 3]); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; apple(k, Math.cos(a) * 0.06, y2, Math.sin(a) * 0.06, 0.035, [COL.pear, COL.apple][i % 2]); }
    apple(k, 0, y2 + 0.05, 0, 0.035, COL.orange);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; grapes(k, Math.cos(a) * 0.17, y + 0.05, Math.sin(a) * 0.17, COL.grape, [Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4], 14); }
  }, { lod: 20, max: 110 });

  const Y = TABLE_H;
  const movable = [];
  // place settings
  for (const s of seats) {
    const m = s.metal, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = -fz, rz = fx; // right-hand side of the sitter
    const d = s.reach, px = s.x + fx * d + rx * R.range(-0.03, 0.03), pz = s.z + fz * d + rz * R.range(-0.03, 0.03), y = s.y;
    const yaw = s.yaw + PI + R.range(-0.12, 0.12);
    add('base', setting(m, R() < 0.4 ? 1 : 0), px, y, pz, yaw);
    const gx = px + rx * 0.2 + fx * 0.15, gz = pz + rz * 0.2 + fz * 0.15;
    if (s.interactive) movable.push({ x: gx, y, z: gz, m });
    else add('base', gob(R() < 0.8 ? m : 'silver', R.int(0, 2)), gx, y, gz, R() * 6, R.range(0.95, 1.1));
    if (R() < 0.92) add('dinner', portion(R.int(0, PORTIONS.length - 1)), px, y + 0.006, pz, R() * 6, R.range(1.0, 1.15));
    if (R() < 0.85) add('breakfast', portion(R.int(0, BPORTIONS.length - 1), true), px, y + 0.006, pz, R() * 6);
    if (R() < 0.3) add('dinner', roll, px - rx * 0.2 + fx * 0.16, y, pz - rz * 0.2 + fz * 0.16, R() * 6);
  }
  // centre line of each house table
  const BOWLS = ['potatoes', 'peas', 'carrots', 'greens', 'mash', 'stew', 'rolls', 'potatoes'];
  const LONG = ['turkey', 'chickens', 'beef', 'ham', 'pies', 'bread', 'chops', 'fish', 'sausages', 'yorkshires', 'cheese', 'tarts'];
  const ROUND = ['pie', 'fruit', 'cake', 'pudding', 'trifle', 'fruit'];
  const BSMALL = ['porridge', 'fruit', 'rolls', 'porridge', 'fruit'];
  const SEG = 8, GAP = 0.12;
  for (const t of lay.tables) {
    const sl = (t.z1 - t.z0 - GAP * (SEG - 1)) / SEG;
    let i = R.int(0, 5);
    for (let sg = 0; sg < SEG; sg++) {
      const za = t.z0 + sg * (sl + GAP), zb = za + sl;
      let z = za + (sg === 0 ? 0.45 : 0.2);
      const zEnd = zb - (sg === SEG - 1 ? 0.45 : 0.2);
      while (z < zEnd - 0.4) {
        const room4 = zEnd - z;
        const x = t.x + R.range(-0.025, 0.025), yaw = PI / 2 + R.range(-0.1, 0.1) + (R() < 0.5 ? PI : 0);
        const slot = i % 8, gap = R.range(0.05, 0.1);
        if ((slot === 3 || slot === 7) && room4 > 0.6) {
          add('base', R.pick(jugs), x - 0.1, Y, z + 0.12, R() * 6, R.range(1.05, 1.25));
          if (R() < 0.55) add('base', R.pick(jugs), x + 0.1, Y, z + 0.3, R() * 6, R.range(0.95, 1.15));
          else add('dinner', gravy, x + 0.1, Y, z + 0.3, 0, 1.5);
          add('base', salt, x - 0.12, Y, z + 0.34, R() * 6);
          z += 0.44 + gap;
        } else if (i % 19 === 9 && room4 > 0.6) { add('base', epergne, x, Y, z + 0.24, R() * 6, 1.1); z += 0.48 + gap; }
        else if (i % 23 === 5 && room4 > 0.7) { add('base', tur, x, Y, z + 0.28, yaw, 1.1); z += 0.56 + gap; }
        else {
          const kind = room4 < 0.7 ? 1 : slot === 0 || slot === 4 ? 0 : slot === 2 || slot === 6 ? 2 : 1;
          const n = kind === 0 ? R.pick(LONG) : kind === 2 ? R.pick(ROUND) : R.pick(room4 < 0.55 ? BOWLS.slice(0, 5) : BOWLS);
          const s = kind === 0 ? R.range(1.12, 1.25) : room4 < 0.55 ? 1.05 : R.range(1.1, 1.25);
          const hl = (kind === 0 ? 0.27 : n === 'rolls' ? 0.21 : 0.18) * s, zc = z + hl;
          add('dinner', dish(n), x, Y, zc, yaw, s);
          add('breakfast', dish(R.pick(kind === 0 ? BREAKFAST : BSMALL)), x, Y, zc, yaw + 0.1, kind === 0 ? R.range(1.05, 1.15) : R.range(1.0, 1.1));
          z += hl * 2 + gap;
        }
        i++;
      }
    }
  }
  // staff table
  if (staff) {
    let i = 0;
    for (let x = -staff.hw + 0.6; x < staff.hw - 0.5; x += 0.68, i++) {
      if (Math.abs(x) < 0.34) { add('base', epergne, 0, staff.y, staff.z, 0, 1.4); continue; }
      if (i % 5 === 2) { add('base', R.pick(jugs), x, staff.y, staff.z, R() * 6, 1.2); continue; }
      if (staff.skip?.(x)) continue;
      add('dinner', dish(R.pick(i % 2 ? MAINS : i % 4 ? SWEETS : SIDES)), x, staff.y, staff.z, R.range(-0.2, 0.2), 1.15);
      add('breakfast', dish(R.pick(BREAKFAST)), x, staff.y, staff.z, R.range(-0.2, 0.2), 1.15);
    }
  }

  const sets = { base: [], dinner: [], breakfast: [] };
  let count = 0;
  for (const [key, g] of groups) {
    const b = ctx.scene.addInstances(W.tplMesh(g.t), { name: 'halls.ware.' + key, instances: g.list, layers: 'interior', castShadow: false, shelter: false, lightGroup: room.gid, maxDistance: g.t.o.maxDist });
    room.addBatch(b, 1); sets[g.set].push(b); count += g.list.length;
  }
  W.stats.instances += count;
  let cur = null;
  const show = (meal) => {
    if (meal === cur) return; cur = meal;
    for (const b of sets.dinner) room.toggle(b, meal === 'dinner');
    for (const b of sets.breakfast) room.toggle(b, meal === 'breakfast');
  };
  show('none');
  return { show, movable, count, get meal() { return cur; } };
}
