// Cookware, storage, hanging provisions and tools.
import { MAT, C, PI, TAU, curve, hex, mul, mix, rev, lump, blob, ell, stick, limb, leaf, wob, ringV, zAxis, xAxis, turned, JAMS, CROCKS, cheap, ALIAS, stroke } from './common.js';
import { loaf, pie, fowl, apple, heap, wheel, pumpkin, cabbage, onion, carrot, leek, fish, hamJoint, basketG, boardG, bowlG, platter, jugG, eggG, tart, stack } from './food.js';

const lo = (g) => g.lod > 0;

// ------------------------------------------------------------------ cookware (base at y=0)
function handles(g, r, y, mat = MAT.brass, s = 1) {
  if (lo(g)) return;
  g.m(mat);
  for (const e of [-1, 1]) g.tube([[e * r * 0.97, y, -0.04 * s], [e * (r + 0.045 * s), y + 0.01, -0.035 * s], [e * (r + 0.045 * s), y + 0.01, 0.035 * s], [e * r * 0.97, y, 0.04 * s]], 0.009 * s, { seg: 3 });
}
export function potG(g, r, h, o = {}) {
  const mat = o.mat || MAT.copper, seg = o.seg || 14;
  g.m(mat).tintable(true);
  rev(g, lo(g) ? [[r * 0.95, 0], [r, h], [r * 0.94, h * 0.8]] : o.lid ? [[r * 0.93, 0], [r, r * 0.1], [r, h * 0.93], [r * 1.05, h]] : [[r * 0.93, 0], [r, r * 0.1], [r, h * 0.93], [r * 1.05, h], [r * 0.95, h], [r * 0.94, h * 0.75]], { seg, keep: true, crease: 50 });
  if (o.lid) rev(g, lo(g) ? [[r * 1.03, h], [0, h + r * 0.3]] : [[r * 1.04, h], [r * 0.7, h + r * 0.16], [0, h + r * 0.27]], { seg, keep: true, crease: 70 });
  g.tintable(false);
  if (o.lid) { g.m(MAT.brass); rev(g, [[r * 0.06, h + r * 0.25], [r * 0.05, h + r * 0.33], [r * 0.14, h + r * 0.38], [0, h + r * 0.44]], { seg: 6, keep: true }); }
  else if (o.fill) { g.m(MAT.soup).c(o.fill); g.disc(0, h * 0.85, 0, r * 0.95, seg); g.c(1); }
  else { g.m(MAT.tin).c(0.6); g.disc(0, h * 0.76, 0, r * 0.95, seg); g.c(1); }
  if (o.band && !lo(g)) { g.m(MAT.brass); rev(g, [[r * 1.012, h * 0.7], [r * 1.012, h * 0.8]], { seg, keep: true }); }
  if (o.long) longHandle(g, r, h * 0.8, r * 1.5);
  else handles(g, r, h * 0.78, o.hmat, r / 0.16);
}
function longHandle(g, r, y, L, mat = MAT.iron) {
  g.m(mat);
  g.along([r * 0.95, y, 0], [r + L, y + L * 0.18, 0], (len) => g.bx(-0.014, 0, -0.006, 0.014, len, 0.006, 'y'), [0, 1, 0]);
}
export function panG(g, r, o = {}) {
  const h = o.h || r * 0.35, seg = o.seg || 14;
  g.m(o.mat || MAT.copper).tintable(true);
  rev(g, [[0, -r * 0.04], [r * 0.6, -r * 0.02], [r * 0.82, r * 0.04], [r, h]], { seg, keep: true, crease: 70 });
  g.tintable(false);
  g.m(o.inner || MAT.tin).c(0.55); rev(g, [[r, h], [r * 0.78, h * 0.25], [0, h * 0.2]], { seg, keep: true }); g.c(1);
  longHandle(g, r * 0.95, h * 0.7, r * 1.4);
}
export function kettleG(g, s = 1, mat = MAT.copper) {
  g.in(0, 0, 0, 0, () => {
    g.m(mat).tintable(true);
    rev(g, [[0, 0], [0.1, 0], [0.13, 0.05], [0.125, 0.11], [0.08, 0.16], [0.06, 0.17], [0.05, 0.19], [0, 0.2]], { seg: 14, crease: 80 });
    limb(g, [[0.1, 0.06, 0], [0.16, 0.1, 0], [0.2, 0.17, 0]], 0.028, 0.012, 6, 2);
    g.tintable(false);
    g.m(MAT.brass); blob(g, 0, 0.21, 0, 0.018, [1, 1, 1]); g.c(1);
    g.m(MAT.iron); g.tube(curve(lo(g) ? 4 : 8, (t) => [0, 0.14 + Math.sin(t * PI) * 0.15, Math.cos(t * PI) * 0.1]), 0.008, { seg: 4 });
  }, s);
}
export function cauldronG(g, r = 0.3, o = {}) {
  const H = r * 1.5, b = o.legs === false ? 0 : r * 0.25, seg = o.seg || 14;
  g.m(o.mat || MAT.iron);
  const P = [[0, 0], [0.5, 0.05], [0.9, 0.25], [1, 0.5], [0.92, 0.75], [0.8, 0.9], [0.88, 0.97], [0.86, 1.02], [0.76, 0.98], [0.78, 0.8]].map(([a, c]) => [a * r, b + c * H]);
  rev(g, P, { seg, crease: 70, ao: (t) => (t > 0.85 ? 0.6 : 1) });
  if (o.legs !== false && !lo(g)) for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * r * 0.7, 0, Math.sin(a) * r * 0.7], [Math.cos(a) * r * 0.55, b + H * 0.2, Math.sin(a) * r * 0.55], r * 0.07, r * 0.11, 5, false); }
  if (!lo(g)) for (const e of [-1, 1]) ringV(g, e * r * 0.93, b + H * 0.85, 0, r * 0.14, r * 0.03, 8, 3, PI / 2);
  if (o.bail) g.tube(curve(lo(g) ? 5 : 10, (t) => [Math.cos(t * PI) * r * 0.9, b + H * 0.9 + Math.sin(t * PI) * r * 1.0, 0]), r * 0.035, { seg: 4 });
  g.m(o.fill ? MAT.soup : 'black').c(o.fill || [1, 1, 1]); g.disc(0, b + H * 0.86, 0, r * 0.8, seg); g.c(1);
  return b + H * 0.86;
}
/** Hang a long-handled item: its handle (+X) points up, its mouth faces +Z (or -Z when flipped). */
const HANG = (x, y, z, flip) => new Float32Array(flip ? [0, 1, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0, x, y, z, 1] : [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x, y, z, 1]);
export function hang(g, x, y, z, fn, flip) { g.push(HANG(x, y, z, flip)); fn(g); g.pop(); }

export function ladleG(g, L = 0.4, mat = MAT.copper) { // hangs from origin
  g.m(mat); g.bx(-0.008, -L, -0.004, 0.008, 0, 0.004, 'yY');
  rev(g, [[0, 0], [0.035, 0.01], [0.05, 0.045], [0.045, 0.045], [0, 0.012]], { y: -L - 0.04, z: 0.045, seg: 10, crease: 80 });
}
export function spoonG(g, L = 0.4) { // along +Y from origin (bowl at bottom)
  g.m(MAT.beech); g.rod([0, 0.06, 0], [0, L, 0], 0.01, 0.012, 5);
  ell(g, 0, 0.04, 0, 0.035, 0.05, 0.012, 8);
}
export function knifeG(g, s = 1, cleaver) { // blade along +X, edge at y=0, handle toward -X
  g.in(0, 0, 0, 0, () => {
    g.m(MAT.steel);
    if (cleaver) g.prism([[0, 0], [0.2, 0], [0.2, 0.11], [0, 0.11]], -0.003, 0.003);
    else g.prism([[0, 0], [0.14, 0], [0.21, 0.015], [0.25, 0.04], [0.14, 0.05], [0, 0.055]], -0.002, 0.002);
    g.m(MAT.oakd).bb(-0.065, cleaver ? 0.07 : 0.035, 0, 0.13, 0.028, 0.022, 0.006);
    g.m(MAT.brass).bx(-0.01, cleaver ? 0.055 : 0.02, -0.012, 0.005, cleaver ? 0.085 : 0.05, 0.012);
  }, s);
}
export function pinG(g, L = 0.3, r = 0.035) { // along X, centred
  g.m(MAT.beech);
  xAxis(g, -L / 2 - 0.12, 0, 0, () => rev(g, [[0, 0], [0.016, 0.01], [0.016, 0.11], [r, 0.12], [r, 0.12 + L], [0.016, 0.13 + L], [0.016, 0.23 + L], [0, 0.24 + L]], { seg: 10, keep: true, crease: 40 }));
}

// ------------------------------------------------------------------ storage
/** Cask standing on y=0. */
export function caskG(g, r = 0.35, h = 0.95, o = {}) {
  const seg = o.seg || 14, bulge = o.bulge ?? 0.16, R = (t) => r * (1 - bulge + bulge * Math.sin(t * PI));
  const n = lo(g) ? 3 : o.n || 4, P = curve(n, (t) => [R(t), t * h]);
  g.m(o.mat || MAT.cask).tintable(true);
  // staves with alternating tone
  rev(g, P, { seg, keep: true, crease: 80, col: lo(g) ? null : (t, a) => { const k = 0.78 + 0.22 * Math.abs(Math.sin(Math.floor((a / TAU) * seg + 0.5) * 12.9898)); return [k, k, k]; } });
  const e = R(0), ins = h * 0.04;
  g.c(0.8);
  rev(g, [[e, h], [e * 0.93, h], [e * 0.93, h - ins]], { seg, keep: true, crease: 30 });
  g.disc(0, h - ins, 0, e * 0.94, seg);
  if (o.bottom) { rev(g, [[e * 0.93, ins], [e * 0.93, 0], [e, 0]], { seg, keep: true, crease: 30 }); g.disc(0, ins, 0, e * 0.94, seg, -1); }
  g.c(1).tintable(false);
  if (!lo(g) && o.planks !== false) { // head joints
    g.m(MAT.oakd).c(0.5);
    const nj = o.joints || 4; for (let i = 0; i < nj; i++) { const x = ((i + 0.5 - nj / 2) / (nj / 2 + 0.2)) * e, l = Math.sqrt(Math.max(0, (e * 0.92) ** 2 - x * x)); g.hrect(x - 0.005, -l, x + 0.005, l, h - ins + 0.003); }
    g.c(1);
  }
  g.m(o.hoop || MAT.iron);
  const hs = o.hoops || (lo(g) ? [0.15, 0.85] : [0.1, 0.3, 0.7, 0.9]), w = h * 0.045;
  for (const t of hs) rev(g, [[R(t - 0.02) + 0.006, t * h - w / 2], [R(t + 0.02) + 0.006, t * h + w / 2]], { seg, keep: true });
}
/** Cask lying along Z, centred, head toward +Z. */
export function lyingCask(g, r, L, o = {}) {
  g.in(0, 0, -L / 2, [PI / 2, 0, 0], () => caskG(g, r, L, { bottom: true, ...o }));
  if (o.tap) {
    g.m(MAT.brass); const y = -r * 0.5, z = L / 2 - L * 0.04;
    g.rod([0, y, z - 0.01], [0, y, z + 0.12], 0.022, 0.018, 6); g.rod([0, y, z + 0.11], [0, y - 0.07, z + 0.12], 0.016, 0.013, 6); g.bx(-0.04, y + 0.03, z + 0.06, 0.04, y + 0.045, z + 0.075); g.bx(-0.008, y, z + 0.06, 0.008, y + 0.04, z + 0.075);
  }
  if (o.mark && !lo(g)) { // chalk tally
    g.m(MAT.chalk).c(0.22); const z = L / 2 - L * 0.04 + 0.006, t = r * 0.014;
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * r * 0.09; stroke(g, [[x, r * 0.12], [x + r * 0.02, r * 0.34 - (i % 2) * r * 0.03]], t * 1.6, z); }
    stroke(g, [[-r * 0.22, r * 0.15], [r * 0.22, r * 0.3]], t * 1.6, z + 0.001); stroke(g, [[-r * 0.25, 0], [r * 0.1, r * 0.02], [r * 0.24, -r * 0.01]], t * 1.4, z); g.c(1);
  }
  if (o.bung && !lo(g)) { g.m(MAT.oakd); zAxis(g, r * 0.3, -r * 0.25, L / 2 - L * 0.04, () => rev(g, [[r * 0.09, 0], [r * 0.08, r * 0.04], [0, r * 0.04]], { seg: 8, keep: true })); }
}
export function sackG(g, s = 1, mat = MAT.sacking, seed = 1) {
  g.in(0, 0, 0, 0, () => {
    g.m(mat).tintable(true);
    rev(g, [[0.16, 0], [0.25, 0.06], [0.27, 0.22], [0.24, 0.4], [0.15, 0.54], [0.06, 0.6], [0.07, 0.64], [0.11, 0.72], [0, 0.7]], { seg: 12, sz: 0.8, crease: 85, mod: (a, t) => 1 + 0.07 * wob(a, t * 3, seed) + (t > 0.6 ? 0.12 * Math.sin(a * 6) : 0), ao: (t) => 0.65 + 0.35 * Math.min(1, t * 3) });
    g.tintable(false);
    if (!lo(g)) { g.m('rope'); rev(g, [[0.068, 0.595], [0.068, 0.625]], { seg: 8, sz: 0.85, keep: true }); }
  }, s);
}
export function flatSack(g, x, y, z, yaw, s = 1, mat = MAT.sacking, seed = 0) {
  g.m(mat);
  lump(g, x, y, z, 0.4 * s, 0.15 * s, 0.26 * s, [0.7, 0.7, 0.7], [1, 1, 1], { nu: 12, nv: 5, flat: 0.7, sq: 0.6, amp: 0.06, yaw, seed, vary: 0.1 });
}
export function openSack(g, fill, s = 1, mat = MAT.sacking, kind) {
  g.in(0, 0, 0, 0, () => {
    g.m(mat);
    rev(g, [[0.18, 0], [0.26, 0.08], [0.27, 0.3], [0.24, 0.42], [0.28, 0.4], [0.29, 0.46], [0.26, 0.52], [0.22, 0.5], [0.21, 0.42]], { seg: 14, crease: 80, mod: (a, t) => 1 + 0.05 * wob(a, t * 2, 3), ao: (t) => 0.65 + 0.35 * Math.min(1, t * 3) });
    if (kind === 'heap') heap(g, 0, 0.44, 0, 0.22, 0.22, 0.14, 16, 0.04, fill);
    else { g.m(fill === 'flour' ? MAT.flour : MAT.soft); const c = fill === 'flour' ? [1, 1, 1] : fill; lump(g, 0, 0.44, 0, 0.225, 0.1, 0.225, mul(c, 0.8), c, { nu: 12, nv: 4, flat: 0.1, amp: 0.08 }); }
  }, s);
}
export function crateG(g, w, h, d, o = {}) {
  const t = 0.02; g.m(o.mat || MAT.raw);
  const hw = w / 2, hd = d / 2;
  if (lo(g)) { g.c(0.8).bx(-hw, 0, -hd, hw, h, hd, 'yY'); g.c(1); return; }
  for (const i of [-1, 1]) for (const j of [-1, 1]) g.c(0.75).bx(i * (hw - 0.025) - 0.025, 0, j * (hd - 0.025) - 0.025, i * (hw - 0.025) + 0.025, h, j * (hd - 0.025) + 0.025, 'y');
  const n = Math.max(2, Math.round(h / 0.13)), sh = h / n;
  for (let k = 0; k < n; k++) {
    const y0 = k * sh + 0.01, y1 = (k + 1) * sh - 0.015; g.jit(0.25);
    g.bx(-hw, y0, hd - t * 0.6, hw, y1, hd + 0.004); g.bx(-hw, y0, -hd - 0.004, hw, y1, -hd + t * 0.6);
    g.jit(0.25); g.bx(hw - t * 0.6, y0, -hd, hw + 0.004, y1, hd, 'zZ'); g.bx(-hw - 0.004, y0, -hd, -hw + t * 0.6, y1, hd, 'zZ');
  }
  g.c(0.5).hrect(-hw, -hd, hw, hd, 0.03); g.c(1);
  if (o.lid) { g.c(0.9).bx(-hw, h, -hd, hw, h + 0.02, hd); g.c(1); }
}
export function crockG(g, r, h, kind = 0) {
  g.m(MAT.crock).tintable(true);
  const P = kind === 0 ? [[0.7, 0], [0.95, 0.3], [1, 0.6], [0.8, 0.88], [0.85, 0.95], [0.8, 1]] : kind === 1 ? [[0.8, 0], [0.9, 0.1], [0.9, 0.85], [0.95, 0.9], [0.95, 1]] : [[0.6, 0], [1, 0.45], [0.85, 0.7], [0.35, 0.85], [0.4, 1]];
  rev(g, P.map(([a, b]) => [a * r, b * h]), { seg: 12, crease: 70, keep: true });
  g.tintable(false);
  if (kind === 2) { g.m(MAT.beech); rev(g, [[r * 0.28, h], [r * 0.32, h * 1.1], [0, h * 1.1]], { seg: 6, keep: true }); }
  else if (kind === 1) { g.m(MAT.oak); rev(g, [[r, h], [r, h * 1.06], [r * 0.3, h * 1.1], [r * 0.25, h * 1.2], [0, h * 1.2]], { seg: 10, keep: true }); }
  else { g.m(MAT.linen).c(0.8); rev(g, [[r * 0.95, h * 0.84], [r * 0.86, h * 0.93], [r * 0.88, h * 1.02], [0, h * 1.06]], { seg: 10, keep: true, mod: (a, t) => (t < 0.1 ? 1 + 0.08 * Math.sin(a * 5) : 1) }); g.c(1); }
}
export function jarG(g, r = 0.06, h = 0.16, cloth = [0.5, 0.1, 0.08]) {
  g.m(MAT.preserve).tintable(true);
  rev(g, [[r * 0.9, 0], [r, h * 0.08], [r, h * 0.8], [r * 0.8, h * 0.9]], { seg: 9, keep: true });
  g.tintable(false);
  g.m(MAT.cloth).c(cloth); rev(g, [[r * 1.05, h * 0.78], [r * 0.88, h * 0.9], [r * 0.92, h], [0, h * 1.04]], { seg: 9, keep: true });
  if (!lo(g)) { g.m('parchment').c(0.8); rev(g, [[r * 1.02, h * 0.3], [r * 1.02, h * 0.58]], { seg: 4, arc: 1.8, phase: -PI / 2 - 0.9, keep: true }); }
  g.c(1);
}
export function bottleG(g, s = 1, kind = 0) {
  g.in(0, 0, 0, 0, () => {
    g.m(MAT.glass).tintable(true);
    const P = kind === 0 ? [[0.04, 0], [0.041, 0.19], [0.016, 0.25], [0.015, 0.31]] : kind === 1 ? [[0.05, 0], [0.075, 0.07], [0.06, 0.14], [0.018, 0.2], [0.016, 0.3]] : [[0.045, 0], [0.048, 0.14], [0.02, 0.19], [0.018, 0.23]];
    rev(g, P, { seg: 8, keep: true, crease: 70 });
    g.tintable(false);
    const top = P[P.length - 1][1];
    g.m(kind === 1 ? 'wax' : MAT.beech).c(kind === 1 ? [0.5, 0.08, 0.06] : [0.8, 0.8, 0.8]); rev(g, [[0.019, top - 0.02], [0.017, top + 0.02], [0, top + 0.02]], { seg: 6, keep: true });
    if (!lo(g) && kind !== 1) { g.m('parchment').c(0.7); rev(g, [[0.043 + (kind ? 0.007 : 0), 0.06], [0.043 + (kind ? 0.007 : 0), 0.13]], { seg: 8, keep: true }); }
    g.c(1);
  }, s);
}

// ------------------------------------------------------------------ hanging provisions (origin at the hook, hanging down)
export function onionString(g, L = 0.8, c = C.onion, r = 0.045) {
  g.m('straw').c(0.8); g.rod([0, 0, 0], [0, -L, 0], 0.012, 0.012, 4, false); g.c(1);
  const n = Math.round(L / (r * 1.9));
  for (let i = 0; i < (lo(g) ? n / 2 : n); i++) {
    const t = (i + 0.5) / (lo(g) ? n / 2 : n), a = i * 2.4, y = -0.12 - t * (L - 0.12), d = r * 0.9;
    g.in(Math.cos(a) * d, y - r, Math.sin(a) * d, [Math.sin(a) * -0.6, 0, Math.cos(a) * 0.6], () => onion(g, 0, 0, 0, r * (0.85 + 0.2 * Math.sin(i * 3)), mul(c, 0.85 + 0.2 * Math.sin(i * 7)), 6));
  }
}
export function herbBunch(g, L = 0.4, c = [0.24, 0.27, 0.15]) {
  g.m('rope').bx(-0.02, -0.08, -0.02, 0.02, -0.05, 0.02);
  g.m(MAT.herb);
  rev(g, [[0, -L], [0.06, -L * 0.85], [0.075, -L * 0.6], [0.05, -L * 0.35], [0.02, -0.07], [0.03, 0]], { seg: 7, crease: 85, mod: (a, t) => 1 + 0.3 * wob(a * 2, t * 4, 1), col: (t) => mix(c, mul(c, 0.6), t) });
  if (!lo(g)) { g.m(MAT.leaf); for (let i = 0; i < 12; i++) { const a = i * 2.4; leaf(g, [0, -0.1, 0], [Math.cos(a) * 0.3, -1, Math.sin(a) * 0.3], L * (0.75 + 0.3 * Math.sin(i * 5)), 0.035, mul(c, 0.4), mul(c, 0.6), { n: 1, droop: 0 }); } g.c(1); }
}
export function sausageString(g, L = 0.7) {
  g.m(MAT.glaze);
  const n = 8;
  for (const s of [-1, 1]) for (let i = 0; i < n / 2 + 1; i++) {
    const t0 = i / 5, t1 = (i + 1) / 5, X = (t) => s * (0.02 + 0.07 * Math.sin(t * PI * 0.9));
    stick(g, [X(t0), -t0 * L, 0], [X(t1), -t1 * L, 0], 0.026, 0.026, hex('#6a3424'), hex('#4a2418'), { k: 1, seg: 5 });
  }
  g.m('rope').bx(-0.005, -0.03, -0.005, 0.005, 0.02, 0.005);
}
export function hangHam(g, s = 1) {
  g.m('rope').bx(-0.006, -0.12, -0.006, 0.006, 0, 0.006, 'yY');
  g.in(0, -0.1 - 0.27 * s, 0, [0, 0, PI / 2], () => hamJoint(g, 0, -0.1 * s, 0, s, 0, true));
}
export function gameBird(g, s = 1) { // pheasant hanging head down
  g.in(0, 0, 0, 0, () => {
    g.m('rope').bx(-0.005, -0.1, -0.005, 0.005, 0, 0.005, 'yY');
    g.m('feather');
    rev(g, [[0, -0.62], [0.03, -0.58], [0.025, -0.5], [0.07, -0.42], [0.09, -0.3], [0.06, -0.18], [0, -0.12]], { seg: 8, sz: 0.8, crease: 85, col: [hex('#2a4a3a'), hex('#2a4a3a'), hex('#d0c8b8'), hex('#8a4a24'), hex('#7a4a2a'), hex('#5a4030'), hex('#5a4030')], keep: true });
    g.c(hex('#7a5a3a')); for (const e of [-1, 1]) g.card([e * 0.01, -0.16, 0.03], [e * 0.05, -0.16, 0.03], [e * 0.16, -0.02, 0.06], [e * 0.13, 0.0, 0.06]);
    g.c(1);
  }, s);
}
export function salami(g) {
  g.m('rope').bx(-0.005, -0.08, -0.005, 0.005, 0, 0.005, 'yY');
  g.m(MAT.food); stick(g, [0, -0.07, 0], [0, -0.5, 0], 0.045, 0.045, hex('#5a2a20'), hex('#7a5a50'), { k: 3, seg: 6, band: 14 });
}

// ------------------------------------------------------------------ registry
export function registerWare(K) {
  const D = (n, size, f, o = {}) => { if (!ALIAS[n]) K.def('dom_' + n, (g, R) => { cheap(g, o.det || 0.9, () => f(g, R)); g.c(1); g.tintable(false); }, { size, cap: 128, cast: false, ...o }); };
  // cookware
  D('pot', [0.5, 0.3, 0.4], (g) => potG(g, 0.18, 0.22, { lid: true }), { dist: 45, kind: 'prop' });
  D('stockpot', [0.6, 0.5, 0.5], (g) => potG(g, 0.22, 0.36, { lid: true, band: true }), { dist: 50, kind: 'prop' });
  D('bigpot', [0.9, 0.6, 0.75], (g) => potG(g, 0.34, 0.42, { lid: true, band: true, seg: 16 }), { dist: 60 });
  D('openpot', [0.5, 0.26, 0.4], (g) => potG(g, 0.18, 0.22, {}), { dist: 40 });
  D('stewpot', [0.5, 0.26, 0.4], (g) => { potG(g, 0.18, 0.22, { fill: C.stew }); if (!lo(g)) { g.m(MAT.glaze); for (let i = 0; i < 9; i++) blob(g, Math.cos(i * 2.4) * 0.12 * ((i % 3) / 3 + 0.3), 0.19, Math.sin(i * 2.4) * 0.12 * ((i % 3) / 3 + 0.3), 0.022, [C.carrot, C.potato, C.roastD][i % 3], { seg: 5, sy: 0.6, open: true }); } }, { dist: 35 });
  D('souppot', [0.5, 0.26, 0.4], (g) => potG(g, 0.18, 0.22, { fill: C.soup }), { dist: 35 });
  D('saucepan', [0.6, 0.14, 0.28], (g) => potG(g, 0.13, 0.12, { long: true, lid: true }), { dist: 35 });
  D('pan', [0.6, 0.1, 0.34], (g) => panG(g, 0.16), { dist: 35, kind: 'prop' });
  D('kettle', [0.4, 0.36, 0.32], (g) => kettleG(g, 1.2), { dist: 40, kind: 'prop' });
  D('cauldron', [0.66, 0.56, 0.66], (g) => cauldronG(g, 0.3, { fill: C.stew }), { dist: 50, kind: 'prop' });
  D('cauldron_e', [0.66, 0.56, 0.66], (g) => cauldronG(g, 0.3, {}), { dist: 50 });
  D('hangcauldron', [0.66, 0.8, 0.66], (g) => g.in(0, -0.3 * 1.5 * 0.9 - 0.3, 0, 0, () => cauldronG(g, 0.3, { legs: false, bail: true, fill: C.soup })), { dist: 55 });
  D('mould', [0.24, 0.16, 0.24], (g) => { g.m(MAT.copper).tintable(true); rev(g, [[0.12, 0], [0.12, 0.01], [0.1, 0.02], [0.09, 0.1], [0.06, 0.14], [0, 0.15]], { seg: 16, mod: (a) => 1 + 0.08 * Math.cos(a * 8), crease: 80 }); }, { dist: 30 });
  // hanging cookware
  D('hpan', [0.36, 0.6, 0.1], (g) => hang(g, 0, -0.17 * 2.35, -0.03, () => panG(g, 0.17), true), { dist: 50, cap: 256 });
  D('hpan2', [0.36, 0.6, 0.1], (g) => hang(g, 0, -0.17 * 2.35, -0.03, () => panG(g, 0.17)), { dist: 50, cap: 256 });
  D('hsauce', [0.3, 0.55, 0.16], (g) => hang(g, 0, -0.14 * 2.45, -0.06, () => { g.m(MAT.copper).tintable(true); rev(g, [[0, -0.01], [0.1, -0.005], [0.135, 0.02], [0.14, 0.12]], { seg: 14, keep: true, crease: 70 }); g.tintable(false); g.m(MAT.tin).c(0.7).disc(0, 0.1, 0, 0.135, 10, -1); g.c(1); longHandle(g, 0.14, 0.1, 0.21); }, true), { dist: 50, cap: 256 });
  D('hlid', [0.4, 0.45, 0.1], (g) => { g.m(MAT.copper).tintable(true); zAxis(g, 0, -0.22, 0, () => rev(g, [[0.2, 0], [0.16, 0.025], [0.08, 0.05], [0, 0.055]], { seg: 16, crease: 70 })); g.tintable(false); g.m(MAT.brass); blob(g, 0, -0.22, 0.07, 0.025, [1, 1, 1]); }, { dist: 50, cap: 256 });
  D('hpot', [0.4, 0.4, 0.34], (g) => { g.in(0, -0.36, 0, 0, () => { potG(g, 0.15, 0.18, {}); g.m(MAT.iron); g.tube(curve(6, (t) => [Math.cos(t * PI) * 0.16, 0.15 + Math.sin(t * PI) * 0.21, 0]), 0.007, { seg: 3 }); }); }, { dist: 50 });
  D('hladle', [0.12, 0.5, 0.12], (g) => ladleG(g, 0.42), { dist: 30, cap: 256 });
  D('hutensils', [0.8, 0.5, 0.14], (g) => {
    for (let i = 0; i < 6; i++) g.in(-0.35 + i * 0.14, 0, 0, 0, () => {
      const L = 0.32 + (i % 3) * 0.05;
      if (i % 3 === 0) ladleG(g, L);
      else if (i % 3 === 1) { g.m(MAT.iron); g.bx(-0.007, -L, -0.004, 0.007, 0, 0.004, 'yY'); g.m(MAT.copper); zAxis(g, 0, -L - 0.05, 0, () => { g.disc(0, 0, 0, 0.06, 10); g.disc(0, -0.004, 0, 0.06, 10, -1); }); }
      else { g.m(MAT.beech); g.bx(-0.01, -L, -0.006, 0.01, 0, 0.006, 'yY'); ell(g, 0, -L - 0.04, 0, 0.035, 0.05, 0.012, 6); }
    });
  }, { dist: 35 });
  // mounds of pots
  D('potpile', [1.6, 1.1, 1.0], (g, R) => {
    const at = (x, y, z, rot, fn) => g.in(x, y, z, rot, fn);
    at(-0.4, 0, 0, 0.3, () => potG(g, 0.32, 0.4, { lid: true, band: true }));
    at(0.32, 0, -0.05, 1.2, () => potG(g, 0.28, 0.34, { lid: true, mat: MAT.brass }));
    at(0.0, 0, 0.36, 2, () => cauldronG(g, 0.2, { seg: 12 }));
    at(-0.38, 0.5, 0, 0.8, () => potG(g, 0.22, 0.26, { lid: true }));
    at(-0.36, 0.82, 0.02, 2, () => kettleG(g, 1.1));
    at(0.32, 0.43, -0.05, [0.1, 1, 0.1], () => potG(g, 0.18, 0.2, { lid: true }));
    at(0.6, 0, 0.28, 0.5, () => { for (let i = 0; i < 3; i++) g.in(0, i * 0.04, 0, 1.2 + i * 0.4, () => panG(g, 0.17 - i * 0.012, { seg: 12 })); });
    at(-0.05, 0.36, -0.2, [0.5, 0.4, 0], () => potG(g, 0.2, 0.22, { mat: MAT.brass }));
    void R;
  }, { det: 0.65, dist: 70, solid: { w: 1.5, d: 0.9, h: 0.9 } });
  D('potrow', [1.6, 0.5, 0.5], (g) => { // graduated battery for a shelf
    [[-0.56, 0.19, 0.3], [-0.12, 0.16, 0.24], [0.27, 0.135, 0.19], [0.6, 0.11, 0.15]].forEach(([x, r, h], i) => g.in(x, 0, 0, 0.3 * i, () => potG(g, r, h, { lid: true, band: i === 0, seg: 12 })));
  }, { det: 0.8, dist: 55 });
  D('potrow2', [1.6, 0.4, 0.45], (g) => {
    g.in(-0.6, 0, 0, 0.5, () => kettleG(g, 1.15));
    g.in(-0.2, 0, 0, 0.2, () => potG(g, 0.16, 0.16, { lid: true, mat: MAT.brass, seg: 14 }));
    g.in(0.2, 0, 0, 1, () => { for (let i = 0; i < 3; i++) g.in(0, i * 0.07, 0, i, () => potG(g, 0.15 - i * 0.025, 0.1, { seg: 12 })); });
    g.in(0.58, 0, 0, 0, () => { g.m(MAT.copper).tintable(true); rev(g, [[0.13, 0], [0.13, 0.01], [0.11, 0.02], [0.1, 0.14], [0.06, 0.2], [0, 0.21]], { seg: 16, mod: (a) => 1 + 0.08 * Math.cos(a * 8), crease: 80 }); g.tintable(false); });
  }, { det: 0.75, dist: 55 });

  // storage
  D('barrel', [0.72, 0.95, 0.72], (g) => caskG(g, 0.35, 0.95), { dist: 70, solid: { r: 0.34, h: 0.95 }, cap: 256 });
  D('keg', [0.5, 0.62, 0.5], (g) => caskG(g, 0.24, 0.62, { seg: 14 }), { dist: 50, kind: 'prop' });
  D('cask', [0.8, 0.8, 1.0], (g) => lyingCask(g, 0.4, 1.0, { mark: true, bung: true, seg: 16 }), { dist: 75, cap: 256 });
  D('casktap', [0.8, 0.8, 1.0], (g) => lyingCask(g, 0.4, 1.0, { tap: true, mark: true }), { dist: 75 });
  D('cask2', [0.8, 0.8, 1.0], (g) => lyingCask(g, 0.4, 1.0, { mat: MAT.oakd, hoops: [0.08, 0.2, 0.36, 0.64, 0.8, 0.92] }), { dist: 75, cap: 256 });
  D('sack', [0.56, 0.72, 0.46], (g) => sackG(g), { dist: 50, cap: 256 });
  D('sack2', [0.56, 0.72, 0.46], (g) => sackG(g, 1, MAT.sacking2, 4), { dist: 50 });
  D('flatsack', [0.8, 0.28, 0.52], (g) => { g.tintable(true); flatSack(g, 0, 0, 0, 0); }, { dist: 50, cap: 256 });
  D('sackpile', [1.7, 1.0, 1.1], (g, R) => {
    for (let l = 0; l < 4; l++) { const n = l < 2 ? 4 : l === 2 ? 3 : 1; for (let i = 0; i < n; i++) { const rot = l % 2; const x = rot ? (i - (n - 1) / 2) * 0.42 : (i % 2 - 0.5) * 0.8, z = rot ? 0 : (Math.floor(i / 2) - 0.5) * 0.5; flatSack(g, x * (l === 3 ? 0 : 1), l * 0.22, l === 3 ? 0 : z * (l === 2 ? 0 : 1), (rot ? PI / 2 : 0) + R.range(-0.15, 0.15), 1, (i + l) % 3 ? MAT.sacking : MAT.sacking2, i + l * 5); } }
  }, { det: 0.7, dist: 70, solid: { w: 1.6, d: 1.0, h: 0.9 } });
  D('floursack', [0.6, 0.6, 0.6], (g) => { openSack(g, 'flour', 1, MAT.sacking2); g.m(MAT.beech); g.in(0.05, 0.52, 0, [0.3, 0.5, -0.5], () => { g.rod([0, 0, 0], [0, 0.2, 0], 0.012, 0.012, 5); }); }, { dist: 40 });
  D('spudsack', [0.6, 0.6, 0.6], (g) => openSack(g, [C.spud, mul(C.spud, 0.8), mul(C.spud, 1.2)], 1, MAT.sacking, 'heap'), { det: 0.65, dist: 40 });
  D('onionsack', [0.6, 0.6, 0.6], (g) => openSack(g, [C.onion, C.redonion, mul(C.onion, 1.2)], 1, MAT.sacking, 'heap'), { det: 0.65, dist: 40 });
  D('grainsack', [0.6, 0.6, 0.6], (g) => openSack(g, hex('#b89a60')), { dist: 40 });
  const vegCrate = (n, fn) => D(n, [0.64, 0.5, 0.44], (g, R) => { crateG(g, 0.62, 0.32, 0.42); fn(g, R); }, { det: 0.65, dist: 45 });
  vegCrate('crate_apple', (g) => heap(g, 0, 0.24, 0, 0.3, 0.2, 0.16, 22, 0.042, [C.apple, C.apple, C.appleG, mix(C.apple, C.cheese, 0.4)], { mat: MAT.fruit }));
  vegCrate('crate_orange', (g) => heap(g, 0, 0.24, 0, 0.3, 0.2, 0.16, 22, 0.042, [C.orange, C.lemon, C.orange], { mat: MAT.fruit }));
  vegCrate('crate_spud', (g) => heap(g, 0, 0.24, 0, 0.3, 0.2, 0.15, 22, 0.04, [C.spud, mul(C.spud, 0.8), C.turnip], { sx: 1.25 }));
  vegCrate('crate_cabbage', (g) => { g.m(MAT.food); lump(g, 0, 0.1, 0, 0.28, 0.15, 0.18, C.leafD, C.leaf, { nu: 8, nv: 2 }); for (let i = 0; i < 5; i++) cabbage(g, i < 4 ? (i % 2 - 0.5) * 0.28 : 0, i < 4 ? 0.2 : 0.32, i < 4 ? (i < 2 ? -0.09 : 0.09) : 0, 0.1, i === 1); });
  vegCrate('crate_carrot', (g, R) => { g.m(MAT.food); lump(g, 0, 0.15, 0, 0.29, 0.14, 0.19, mul(C.carrot, 0.5), mul(C.carrot, 0.8), { nu: 8, nv: 2 }); if (!lo(g)) for (let i = 0; i < 10; i++) { const z = -0.16 + (i % 7) * 0.053, y = 0.3 + Math.floor(i / 7) * 0.035, x = -0.2 + R() * 0.1; carrot(g, [x, y, z], [x + 0.26, y + R() * 0.03, z + R.range(-0.04, 0.04)], 0.024, i % 2 === 0); } });
  vegCrate('crate_tomato', (g) => heap(g, 0, 0.24, 0, 0.3, 0.2, 0.12, 24, 0.038, [C.tomato, mul(C.tomato, 0.8), hex('#c85a20')], { mat: MAT.fruit, sy: 0.8 }));
  D('crate', [0.7, 0.6, 0.6], (g) => { crateG(g, 0.7, 0.58, 0.6, { lid: true }); g.m(MAT.planks).c(0.6).bx(-0.33, 0.02, -0.28, 0.33, 0.57, 0.28, 'y'); }, { dist: 60, solid: { w: 0.7, d: 0.6, h: 0.6 } });
  D('pumpkin', [0.6, 0.5, 0.6], (g) => pumpkin(g, 0, 0, 0, 0.28), { dist: 55 });
  D('pumpkins', [1.3, 0.8, 1.0], (g) => { pumpkin(g, -0.3, 0, 0, 0.32); pumpkin(g, 0.32, 0, 0.1, 0.26, hex('#b85a1c')); pumpkin(g, 0.05, 0, -0.3, 0.2, hex('#8a8a4a')); pumpkin(g, 0.0, 0.36, 0.02, 0.2, hex('#d08a30')); pumpkin(g, 0.0, 0, 0.36, 0.14, hex('#c8b080')); }, { det: 0.7, dist: 60, solid: { r: 0.55, h: 0.7 } });
  D('basket_apple', [0.6, 0.5, 0.6], (g) => { const y = basketG(g, 0, 0, 0, 0.28, 0.32); heap(g, 0, y, 0, 0.25, 0.25, 0.16, 20, 0.042, [C.apple, C.appleG, C.apple], { mat: MAT.fruit }); }, { det: 0.65, dist: 45 });
  D('basket_bread', [0.7, 0.8, 0.7], (g) => { const y = basketG(g, 0, 0, 0, 0.3, 0.4); g.m(MAT.crust); lump(g, 0, y - 0.05, 0, 0.27, 0.1, 0.27, C.crustD, C.crust, { nu: 8, nv: 2 }); for (let i = 0; i < 6; i++) g.in(Math.cos(i) * 0.12, y, Math.sin(i) * 0.12, [0, -i, 1.1 + (i % 2) * 0.2], () => loaf(g, 0.15, -0.04, 0, 1.3, 0, 1)); loaf(g, 0, y + 0.05, 0, 1.2, 0, 0); }, { det: 0.7, dist: 50 });
  D('basket_eggs', [0.4, 0.3, 0.4], (g) => { const y = basketG(g, 0, 0, 0, 0.18, 0.14); g.m('straw').disc(0, y, 0, 0.16, 10); for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 0.12 * Math.sqrt((i + 0.5) / 12); eggG(g, Math.cos(a) * d, y - 0.01 + (0.12 - d) * 0.4, Math.sin(a) * d, i % 3 ? C.eggB : C.egg, 1.2); } g.m(MAT.wicker); g.tube(curve(8, (t) => [Math.cos(t * PI) * 0.17, 0.13 + Math.sin(t * PI) * 0.2, 0]), 0.012, { seg: 4 }); }, { dist: 30 });
  D('wheel', [0.5, 0.18, 0.5], (g) => wheel(g, 0, 0, 0, 0.24, 0.17), { dist: 45, kind: 'prop' });
  D('wheels', [0.56, 0.7, 0.56], (g) => { for (let i = 0; i < 4; i++) wheel(g, Math.sin(i * 3) * 0.02, i * 0.17, Math.cos(i * 5) * 0.02, 0.26 - i * 0.015, 0.17, [C.rind, hex('#a86a2a'), hex('#9a3a24'), C.rind][i], C.cheese); }, { dist: 55, solid: { r: 0.27, h: 0.68 } });
  D('crock', [0.26, 0.32, 0.26], (g) => crockG(g, 0.12, 0.28, 0), { dist: 35, color: [0.5, 0.4, 0.3] });
  D('crock2', [0.22, 0.36, 0.22], (g) => crockG(g, 0.1, 0.28, 1), { dist: 35, color: [0.5, 0.4, 0.3] });
  D('flagon', [0.24, 0.4, 0.24], (g) => crockG(g, 0.12, 0.36, 2), { dist: 35, color: [0.5, 0.4, 0.3] });
  D('amphora', [0.6, 1.0, 0.6], (g) => { g.m(MAT.terra); rev(g, [[0.14, 0], [0.26, 0.3], [0.29, 0.55], [0.22, 0.8], [0.13, 0.9], [0.16, 0.98], [0.12, 0.98], [0.1, 0.85], [0, 0.85]], { seg: 16, crease: 75, ao: (t) => (t > 0.8 ? 0.4 : 1) }); for (const e of [-1, 1]) g.tube([[e * 0.14, 0.9, 0], [e * 0.26, 0.92, 0], [e * 0.27, 0.82, 0], [e * 0.23, 0.76, 0]], 0.02, { seg: 5 }); }, { dist: 55, solid: { r: 0.28, h: 1 }, color: [0.6, 0.3, 0.18] });
  D('jar', [0.13, 0.18, 0.13], (g) => jarG(g), { dist: 28, cap: 512 });
  D('jar2', [0.16, 0.26, 0.16], (g) => jarG(g, 0.075, 0.24, [0.6, 0.58, 0.5]), { dist: 28, cap: 512 });
  D('bottle', [0.09, 0.33, 0.09], (g) => bottleG(g), { dist: 28, cap: 512 });
  D('bottle2', [0.15, 0.32, 0.15], (g) => bottleG(g, 1, 1), { dist: 28, cap: 256 });
  D('bottle3', [0.1, 0.25, 0.1], (g) => bottleG(g, 1, 2), { dist: 28, cap: 256 });
  // shelf runs (1.2 m) to keep instance counts down
  D('jarrow', [1.2, 0.28, 0.2], (g, R) => { let x = -0.58; while (x < 0.5) { const r = R.range(0.05, 0.075), h = R.range(0.14, 0.26), c = mul(R.pick(JAMS), R.range(0.6, 1)); g.in(x + r, 0, R.range(-0.03, 0.03), R.range(-0.4, 0.4), () => { g.m(MAT.preserve).c(c); rev(g, [[r * 0.9, 0], [r, h * 0.1], [r, h * 0.8], [r * 0.8, h * 0.9]], { seg: 8, keep: true }); g.m(MAT.cloth).c(R.pick([[0.5, 0.1, 0.08], [0.7, 0.66, 0.58], [0.2, 0.25, 0.4]])); rev(g, [[r * 1.05, h * 0.78], [r * 0.9, h * 0.92], [r * 0.9, h], [0, h * 1.04]], { seg: 8, keep: true }); g.c(1); }); x += r * 2 + R.range(0.01, 0.06); } }, { dist: 50 });
  D('crockrow', [1.2, 0.36, 0.28], (g, R) => { let x = -0.58, i = 0; while (x < 0.42) { const r = R.range(0.08, 0.12), h = R.range(0.18, 0.3), c = R.pick(CROCKS); g.in(x + r, 0, 0, R() * 3, () => { g.c(c); const t = g.tintable; g.tintable = () => g; crockG(g, r, h, i % 3); g.tintable = t; g.c(1); }); x += r * 2 + 0.04; i++; } }, { dist: 50 });
  D('bottlerow', [1.2, 0.34, 0.16], (g, R) => { for (let i = 0; i < 10; i++) { if (R() < 0.1) continue; g.in(-0.54 + i * 0.12, 0, R.range(-0.02, 0.02), R() * 3, () => { g.c(mul(R.pick([[0.05, 0.12, 0.05], [0.14, 0.08, 0.03], [0.12, 0.03, 0.03], [0.3, 0.25, 0.08]]), 1)); const t = g.tintable; g.tintable = () => g; bottleG(g, R.range(0.9, 1.05), i % 4 === 3 ? 2 : 0); g.tintable = t; g.c(1); }); } }, { dist: 45 });
  D('loafrow', [1.2, 0.16, 0.4], (g, R) => { for (let i = 0; i < 5; i++) loaf(g, -0.48 + i * 0.24, 0, R.range(-0.03, 0.03), 1.05, R() * 3, i % 2 ? 0 : 3, R.range(0.8, 1.1)); }, { det: 0.7, dist: 45 });
  D('cheeserow', [1.2, 0.3, 0.44], (g) => { wheel(g, -0.36, 0, 0, 0.2, 0.14); wheel(g, -0.35, 0.14, 0.01, 0.16, 0.11, hex('#9a3a24')); wheel(g, 0.08, 0, 0, 0.2, 0.15, hex('#a86a2a')); wheel(g, 0.45, 0, 0, 0.14, 0.2, hex('#b8a888'), C.cream); }, { dist: 45 });
  D('platerow', [1.2, 0.32, 0.3], (g) => { // plates on edge for a dresser
    for (let i = 0; i < 4; i++) g.in(-0.45 + i * 0.3, 0.13, -0.05, [PI / 2 - 0.2, 0, 0], () => { g.m([MAT.gold, MAT.china, MAT.pewter, MAT.silver][i]); rev(g, [[0.14, 0.02], [0.1, 0.008], [0, 0.006]], { seg: 12, keep: true, crease: 30 }); if (i === 1 && !lo(g)) { g.m(MAT.china).c(0.15, 0.25, 0.55); rev(g, [[0.13, 0.019], [0.108, 0.013]], { seg: 14, keep: true }); rev(g, [[0.05, 0.01], [0, 0.01]], { seg: 8, keep: true }); g.c(1); } });
  }, { dist: 50 });
  D('jugrow', [1.2, 0.32, 0.25], (g, R) => { for (let i = 0; i < 5; i++) { const m = [MAT.copper, MAT.china, MAT.pewter, MAT.crock, MAT.brass][i]; jugG(g, -0.48 + i * 0.24, 0, 0, m, R.range(0.8, 1.05), R.range(-0.5, 0.5) + (i % 2) * PI, m === MAT.crock ? R.pick(CROCKS) : m === MAT.china ? [0.7, 0.78, 0.95] : null, true); } }, { dist: 45 });
  D('winestack', [1.2, 0.6, 0.34], (g) => { // bottles lying in a bin, necks out
    g.m('black').vrect(-0.6, 0, 0.6, 0.6, 0.0);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 12 - (j % 2); i++) {
      const x = -0.55 + i * 0.1 + (j % 2) * 0.05, y = 0.05 + j * 0.09;
      if (j === 5 && (i * 7) % 5 < 2) continue;
      g.in(x, y, -0.15, [PI / 2, 0, 0], () => { g.m(MAT.glass).c((i * 3 + j) % 5 ? [0.06, 0.12, 0.06] : [0.12, 0.09, 0.04]); rev(g, lo(g) ? [[0.042, 0.15], [0, 0.3]] : [[0.046, 0.18], [0.018, 0.25], [0.018, 0.28]], { seg: 6, keep: true, min: 4, crease: 80 }); if (!lo(g)) { g.m('wax').c((i + j * 3) % 4 ? [0.5, 0.08, 0.06] : [0.7, 0.5, 0.18]); rev(g, [[0.021, 0.275], [0.02, 0.31], [0, 0.315]], { seg: 4, keep: true }); } });
    }
    g.c(1);
  }, { dist: 40 });

  // hanging provisions
  D('onions', [0.2, 0.9, 0.2], (g) => onionString(g, 0.85), { dist: 50 });
  D('garlic', [0.16, 0.7, 0.16], (g) => onionString(g, 0.65, C.garlic, 0.035), { dist: 45 });
  D('herbs', [0.24, 0.45, 0.24], (g) => herbBunch(g), { dist: 40 });
  D('herbs2', [0.24, 0.5, 0.24], (g) => herbBunch(g, 0.48, [0.42, 0.36, 0.22]), { dist: 40 });
  D('chillies', [0.16, 0.7, 0.16], (g) => { g.m('rope').bx(-0.006, -0.6, -0.006, 0.006, 0, 0.006, 'yY'); g.m(MAT.glaze); for (let i = 0; i < (lo(g) ? 8 : 22); i++) { const a = i * 2.4, y = -0.08 - i * (lo(g) ? 0.07 : 0.026); stick(g, [0, y, 0], [Math.cos(a) * 0.07, y - 0.1, Math.sin(a) * 0.07], 0.016, 0.004, C.tomato, mul(C.tomato, 0.6), { k: 1, seg: 4 }); } }, { dist: 40 });
  D('sausagestr', [0.24, 0.75, 0.1], (g) => sausageString(g), { dist: 45 });
  D('hangham', [0.3, 0.7, 0.3], (g) => hangHam(g, 1.4), { dist: 55 });
  D('gamebird', [0.2, 0.7, 0.2], (g) => gameBird(g), { dist: 45 });
  D('salami', [0.3, 0.6, 0.12], (g) => { for (let i = -1; i <= 1; i++) g.in(i * 0.11, -Math.abs(i) * 0.06, 0, 0, () => salami(g)); g.m(MAT.oak).bx(-0.14, -0.07, -0.01, 0.14, -0.05, 0.01); g.bx(-0.005, -0.06, -0.005, 0.005, 0, 0.005); }, { dist: 45 });

  // prep work
  D('chopboard', [0.6, 0.12, 0.4], (g, R) => {
    const y = boardG(g, 0.56, 0.36);
    for (let i = 0; i < 3; i++) carrot(g, [-0.24, y + 0.02, -0.1 + i * 0.05], [-0.04, y + 0.02, -0.1 + i * 0.05 + 0.02], 0.02, i === 1);
    if (!lo(g)) { g.m(MAT.food).c(C.carrot); for (let i = 0; i < 12; i++) g.cyl(0.08 + R() * 0.15, y + (i > 8 ? 0.01 : 0), R.range(-0.1, 0.1), 0.018, 0.018, 0.01, 7); g.c(1); }
  }, { dist: 30 });
  D('chopboard2', [0.6, 0.16, 0.4], (g, R) => {
    const y = boardG(g, 0.56, 0.36);
    onion(g, -0.18, y, -0.06, 0.045); onion(g, -0.16, y, 0.07, 0.04, C.redonion); cabbage(g, 0.17, y, -0.07, 0.07);
    if (!lo(g)) { g.m(MAT.food); for (let i = 0; i < 14; i++) { g.c(i % 2 ? C.garlic : C.leafL); const x = R.range(-0.06, 0.1), z = R.range(0.0, 0.13); g.bx(x, y, z, x + 0.02, y + 0.015 + (i % 3) * 0.006, z + 0.02, 'y'); } g.c(1); }
  }, { dist: 30 });
  D('chopboard3', [0.6, 0.16, 0.4], (g) => {
    const y = boardG(g, 0.56, 0.36, 0, MAT.top);
    g.m(MAT.glaze); lump(g, -0.1, y, 0, 0.14, 0.07, 0.1, mul(C.raw, 0.6), mix(C.raw, C.fat, 0.15), { sq: 0.8, nu: 12 });
    lump(g, -0.1, y + 0.06, -0.01, 0.11, 0.04, 0.085, mix(C.raw, C.fat, 0.5), mul(C.fat, 0.85), { sq: 0.8, nu: 10, nv: 3, flat: 0.2, vary: 0.1 });
    for (let i = 0; i < 3; i++) { g.m(MAT.glaze); lump(g, 0.14, y + i * 0.025, (i - 1) * 0.05, 0.08, 0.016, 0.06, C.fat, C.raw, { nu: 8, nv: 2, yaw: i, vary: 0 }); }
  }, { dist: 30 });
  D('dough', [0.7, 0.16, 0.5], (g) => {
    g.m(MAT.flour).c(0.8); rev(g, [[0.3, 0.002], [0, 0.004]], { seg: 12, sx: 1.2, sz: 0.8, mod: (a) => 1 + 0.15 * wob(a, 0, 2) }); g.c(1);
    g.m(MAT.soft); lump(g, -0.12, 0, 0, 0.13, 0.08, 0.12, mul(C.dough, 0.8), C.dough, { nu: 12, flat: 0.4, vary: 0 });
    lump(g, 0.16, 0, 0.02, 0.16, 0.012, 0.14, C.dough, C.dough, { nu: 12, nv: 2, flat: 0.2, vary: 0, amp: 0.1 });
    for (let i = 0; i < 3; i++) lump(g, -0.2 + i * 0.1, 0, 0.17, 0.04, 0.03, 0.04, mul(C.dough, 0.8), C.dough, { nu: 7, nv: 3, vary: 0 });
  }, { dist: 30 });
  D('pin', [0.56, 0.08, 0.08], (g) => g.in(0, 0.035, 0, 0, () => pinG(g)), { dist: 25, kind: 'prop' });
  D('mixbowl', [0.4, 0.3, 0.4], (g) => { const y = bowlG(g, 0, 0, 0, 0.18, 0.15, MAT.crock, 0, { tint: [0.6, 0.5, 0.36] }); g.m(MAT.soft).c(C.mash); g.disc(0, y, 0, 0.165, 14); g.c(1); g.in(0.03, y - 0.03, 0, [0.2, 0, -0.6], () => spoonG(g, 0.36)); }, { dist: 30 });
  D('vegpile', [0.8, 0.3, 0.55], (g, R) => {
    cabbage(g, -0.22, 0, -0.05, 0.13); cabbage(g, 0.02, 0, -0.12, 0.11, true); pumpkin(g, 0.24, 0, -0.06, 0.13);
    for (let i = 0; i < 5; i++) carrot(g, [-0.25 + R() * 0.05, 0.02 + (i > 2 ? 0.03 : 0), 0.12 + (i % 3) * 0.04], [-0.02, 0.02 + (i > 2 ? 0.03 : 0), 0.1 + (i % 3) * 0.05], 0.022, i < 3);
    for (let i = 0; i < 3; i++) leek(g, [0.05, 0.025 + i * 0.01, 0.12 + i * 0.04], [0.4, 0.04, 0.1 + i * 0.06]);
    for (let i = 0; i < 4; i++) onion(g, -0.05 + i * 0.07, 0, 0.02 + (i % 2) * 0.03, 0.04, i % 2 ? C.onion : C.redonion);
  }, { det: 0.7, dist: 40 });
  D('tray_buns', [0.6, 0.1, 0.4], (g) => { g.m(MAT.iron).bx(-0.3, 0, -0.2, 0.3, 0.015, 0.2, 'y'); for (let i = 0; i < 12; i++) loaf(g, -0.21 + (i % 4) * 0.14, 0.015, -0.12 + Math.floor(i / 4) * 0.12, 1.05, i, 2); }, { dist: 30 });
  D('tray_tarts', [0.6, 0.08, 0.4], (g) => { g.m(MAT.tin).bx(-0.3, 0, -0.2, 0.3, 0.015, 0.2, 'y'); for (let i = 0; i < 8; i++) tart(g, -0.21 + (i % 4) * 0.14, 0.015, i < 4 ? -0.09 : 0.09, 0.055, i % 2 ? C.jam : C.lemon); }, { dist: 30 });
  D('tray_pies', [0.64, 0.14, 0.42], (g) => { g.m(MAT.iron).bx(-0.32, 0, -0.21, 0.32, 0.015, 0.21, 'y'); for (let i = 0; i < 6; i++) pie(g, -0.2 + (i % 3) * 0.2, 0.015, i < 3 ? -0.1 : 0.1, 0.085, 0.05, { seg: 10, deco: false }); }, { det: 0.65, dist: 35 });
  D('roastpan', [0.64, 0.26, 0.44], (g) => {
    g.m(MAT.copper); g.bx(-0.3, 0, -0.2, 0.3, 0.02, 0.2, 'y'); for (const s of [-1, 1]) { g.bx(-0.31, 0, s * 0.2 - 0.01, 0.31, 0.09, s * 0.2 + 0.01); g.bx(s * 0.3 - 0.01, 0, -0.2, s * 0.3 + 0.01, 0.09, 0.2); }
    g.m(MAT.soup).c(C.gravy).hrect(-0.29, -0.19, 0.29, 0.19, 0.05); g.c(1);
    fowl(g, -0.12, 0.04, 0, 1.0, 1.4); fowl(g, 0.13, 0.04, 0.01, 1.0, -1.6);
  }, { det: 0.7, dist: 40 });
  D('fishboard', [0.7, 0.14, 0.4], (g) => { const y = boardG(g, 0.66, 0.38, 0, MAT.marble); for (let i = 0; i < 4; i++) fish(g, (i % 2) * 0.04 - 0.02, y + (i === 3 ? 0.04 : 0), i === 3 ? 0 : -0.11 + i * 0.11, 0.5, (i % 2) * PI + 0.08, i === 3 ? hex('#a86a50') : C.fish); }, { dist: 35 });
  D('utensilcrock', [0.24, 0.5, 0.24], (g) => { g.m(MAT.crock).c(0.3, 0.2, 0.12); rev(g, [[0.08, 0], [0.1, 0.05], [0.1, 0.2], [0.09, 0.2], [0.085, 0.15], [0, 0.15]], { seg: 12, keep: true }); g.c(1); for (let i = 0; i < 4; i++) g.in(Math.cos(i * 1.6) * 0.04, 0.12, Math.sin(i * 1.6) * 0.04, [Math.sin(i * 1.6) * 0.25, 0, -Math.cos(i * 1.6) * 0.25], () => g.in(0, 0.36, 0, [PI, 0, 0], () => spoonG(g, 0.36))); }, { det: 0.65, dist: 30 });
  D('condiments', [0.4, 0.3, 0.2], (g) => {
    const cols = [[0.12, 0.12, 0.03], [0.12, 0.04, 0.02]];
    cols.forEach((c, i) => g.in(-0.12 + i * 0.11, 0, 0, i, () => { g.c(c); const t = g.tintable; g.tintable = () => g; bottleG(g, 0.9, i ? 2 : 0); g.tintable = t; g.c(1); }));
    g.m(MAT.beech); rev(g, [[0.025, 0], [0.02, 0.08], [0.028, 0.14], [0.015, 0.2], [0, 0.21]], { x: 0.1, seg: 8 });
    g.m(MAT.marble); rev(g, [[0.04, 0], [0.05, 0.05], [0.04, 0.05], [0, 0.03]], { x: 0.17, z: 0.06, seg: 8 });
  }, { dist: 25 });
  D('scales', [0.5, 0.4, 0.26], (g) => {
    g.m(MAT.iron).c(1); g.m('paint').c(0.25, 0.05, 0.04).bb(0, 0.05, 0, 0.4, 0.1, 0.16, 0.02); g.bb(0, 0.15, 0, 0.08, 0.12, 0.08, 0.01); g.c(1);
    g.m(MAT.brass).bx(-0.2, 0.2, -0.015, 0.2, 0.22, 0.015);
    for (const s of [-1, 1]) { g.bx(s * 0.16 - 0.01, 0.1, -0.01, s * 0.16 + 0.01, 0.24, 0.01); rev(g, [[0, 0.24], [0.1, 0.26], [0.12, 0.28], [0, 0.255]], { x: s * 0.16, seg: 12, keep: true }); }
    for (let i = 0; i < 3; i++) rev(g, [[0.03 - i * 0.006, 0], [0.03 - i * 0.006, 0.03], [0, 0.04]], { x: 0.13 + i * 0.05 - 0.02, y: 0.26, z: (i % 2) * 0.03, seg: 8 });
    apple(g, -0.16, 0.26, 0, 0.04, C.apple, false); apple(g, -0.13, 0.27, 0.05, 0.035, C.apple, false);
  }, { dist: 30 });
  D('cookbook', [0.44, 0.3, 0.3], (g) => {
    g.m(MAT.oak); g.in(0, 0.14, 0, [-0.9, 0, 0], () => { g.bb(0, 0, 0, 0.46, 0.02, 0.32, 0.005); g.m('leather').c(0.3, 0.1, 0.06).bx(-0.21, 0.01, -0.14, 0.21, 0.02, 0.14); g.c(1).m('pages').bx(-0.2, 0.02, -0.13, 0.2, 0.045, 0.13, 'yY'); g.m('paper').fit([-0.2, 0.046, 0.13], [0.2, 0.046, 0.13], [0.2, 0.046, -0.13], [-0.2, 0.046, -0.13], [0, 1, 0]); });
    g.m(MAT.oak).bx(-0.2, 0, -0.1, 0.2, 0.03, 0.12, 'y'); g.bx(-0.02, 0, -0.1, 0.02, 0.22, -0.07);
  }, { dist: 25 });
  D('towel', [0.3, 0.4, 0.06], (g) => { // draped over an edge at origin, hanging toward +Z
    g.m(MAT.cloth).tintable(true);
    g.surf(6, 4, (u, v) => [(u - 0.5) * 0.3, v < 0.25 ? 0.005 : -(v - 0.25) * 0.5, v < 0.25 ? -0.15 + v * 0.6 : 0.01 + Math.sin(u * 12) * 0.012 * v], { facing: [0, 0.5, 1], twoSided: true });
  }, { dist: 30 });
  // furniture bits
  D('stepstool', [0.5, 0.4, 0.45], (g) => { // house-elf step
    g.m(MAT.oak); g.bb(0, 0.38, -0.1, 0.46, 0.035, 0.24, 0.008); g.bb(0, 0.19, 0.12, 0.46, 0.035, 0.2, 0.008);
    for (const s of [-1, 1]) g.in(s * 0.2, 0, 0, -PI / 2, () => g.prism([[-0.22, 0], [-0.14, 0], [0, 0.1], [0.14, 0], [0.22, 0], [0.22, 0.18], [0.02, 0.18], [0.02, 0.37], [-0.22, 0.37]], -0.015, 0.015));
  }, { dist: 35, kind: 'seat' });
  D('stool', [0.36, 0.5, 0.36], (g) => { g.m(MAT.oak); rev(g, [[0, 0.45], [0.17, 0.45], [0.18, 0.47], [0.17, 0.5], [0, 0.5]], { seg: 12, keep: true }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17], [Math.cos(a) * 0.1, 0.46, Math.sin(a) * 0.1], 0.022, 0.026, 6, false); } if (!lo(g)) g.torus(0, 0.18, 0, 0.14, 0.012, 10, 3); }, { dist: 40, kind: 'seat', seat: { kind: 'stool', h: 0.5 } });
  D('bucket', [0.36, 0.45, 0.36], (g) => { g.m(MAT.raw); rev(g, [[0.13, 0], [0.17, 0.32], [0.155, 0.32], [0.13, 0.1], [0, 0.1]], { seg: 12, keep: true }); g.m(MAT.iron); for (const y of [0.07, 0.25]) rev(g, [[0.13 + y * 0.125 + 0.005, y], [0.13 + y * 0.125 + 0.008, y + 0.025]], { seg: 12, keep: true }); g.tube(curve(6, (t) => [Math.cos(t * PI) * 0.17, 0.3 + Math.sin(t * PI) * 0.14, 0]), 0.006, { seg: 3 }); g.m(MAT.water).disc(0, 0.26, 0, 0.155, 12); }, { dist: 35, kind: 'prop' });
  D('logs', [1.2, 0.8, 0.5], (g, R) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 7 - (j > 2 ? 2 : 0); i++) { const x = -0.52 + i * 0.17 + (j % 2) * 0.07, y = 0.085 + j * 0.16, r = 0.085 + R() * 0.012, z = R.range(-0.04, 0.04); const ph = R() * 3; const L = R.range(0.38, 0.48), sq = R.range(0.8, 1.1); g.in(x, y, z - 0.22, [PI / 2, 0, 0], () => { g.m('bark').c(0.8); rev(g, [[r, 0], [r, L]], { seg: 7, keep: true, phase: ph, sx: sq }); g.m(MAT.raw).c(R.range(0.35, 0.7)); rev(g, [[r * 0.92, L], [0, L + 0.004]], { seg: 7, keep: true, phase: ph, sx: sq }); }); } g.c(1); }, { dist: 50, solid: { w: 1.2, d: 0.5, h: 0.7 } });
  D('broom', [0.34, 1.5, 0.12], (g) => broomG(g), { dist: 40, kind: 'prop' });
  D('trolley', [1.1, 1.0, 0.65], (g) => {
    g.m(MAT.oak); g.bb(0, 0.85, 0, 1.0, 0.04, 0.6, 0.01); g.bb(0, 0.3, 0, 0.96, 0.03, 0.56, 0.008);
    for (const i of [-1, 1]) for (const j of [-1, 1]) { g.m(MAT.oak); turned(g, i * 0.45, 0.12, j * 0.25, 0.75, 0.025, 'col', 6); g.m(MAT.iron); zAxis(g, i * 0.42, 0.07, j * 0.25 - 0.02, () => g.cyl(0, 0, 0, 0.07, 0.07, 0.04, 10, 3)); }
    g.m(MAT.brass); g.rod([0.58, 0.95, -0.25], [0.58, 0.95, 0.25], 0.014, 0.014, 6); for (const j of [-1, 1]) g.rod([0.48, 0.85, j * 0.25], [0.58, 0.95, j * 0.25], 0.012, 0.012, 5);
    stack(g, -0.2, 0.315, 0, 0.14, 10, MAT.china); stack(g, 0.2, 0.315, 0.05, 0.14, 7, MAT.gold);
  }, { det: 0.65, dist: 50, solid: { w: 1.0, d: 0.6, h: 0.9 } });
  D('candles', [0.3, 0.32, 0.26], (g) => {
    g.m(MAT.pewter); rev(g, [[0.13, 0], [0.15, 0.015], [0.13, 0.012], [0, 0.01]], { seg: 12, keep: true });
    g.m('wax').c(0.85, 0.8, 0.7);
    for (const [x, z, h, r] of CANDLES) { rev(g, [[r * 1.3, 0.01], [r, 0.03], [r, h], [r * 0.7, h + 0.005], [0, h - 0.01]], { x, z, seg: 8, keep: true }); }
  }, { dist: 40 });
  D('lantern', [0.26, 0.5, 0.26], (g) => lanternG(g), { dist: 60 });
}
export const CANDLES = [[-0.05, 0.02, 0.26, 0.035], [0.06, 0.04, 0.18, 0.03], [0.01, -0.07, 0.12, 0.032]];

export function broomG(g) {
  g.m(MAT.beech).c(0.8).rod([0, 0.3, 0], [0, 1.5, 0], 0.016, 0.015, 6); g.c(1);
  g.m('straw'); rev(g, [[0, 0.02], [0.16, 0], [0.12, 0.2], [0.04, 0.38], [0.03, 0.42]], { seg: 10, sz: 0.4, keep: true, mod: (a) => 1 + 0.1 * Math.sin(a * 5) });
  g.m('wool_red'); rev(g, [[0.06, 0.32], [0.045, 0.37]], { seg: 8, sz: 0.5, keep: true });
}
/** Pierced copper lantern, base at 0, height 0.5. */
export function lanternG(g, mat = MAT.copper, glow = [1, 0.5, 0.18]) {
  g.m(mat);
  rev(g, [[0, -0.04], [0.04, -0.02], [0.11, 0.02], [0.12, 0.05], [0.1, 0.07]], { seg: 8, keep: true });
  rev(g, [[0.1, 0.3], [0.14, 0.31], [0.14, 0.33], [0.07, 0.4], [0.04, 0.42], [0.04, 0.46], [0, 0.48]], { seg: 8, keep: true });
  for (let i = 0; i < 8; i += lo(g) ? 2 : 1) { const a = (i / 8) * TAU, x = Math.cos(a) * 0.105, z = -Math.sin(a) * 0.105; g.bx(x - 0.008, 0.06, z - 0.008, x + 0.008, 0.31, z + 0.008, 'yY'); }
  if (!lo(g)) { rev(g, [[0.112, 0.18], [0.112, 0.195]], { seg: 8, keep: true }); ringV(g, 0, 0.51, 0, 0.035, 0.008, 8, 3); }
  g.m(MAT.lamp); rev(g, [[0.095, 0.07], [0.095, 0.16], [0.095, 0.3]], { seg: 8, keep: true, col: [mul(glow, 0.6), glow, mul(glow, 0.35)] }); g.c(1);
}
