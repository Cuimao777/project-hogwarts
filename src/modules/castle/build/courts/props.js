// Instanced courtyard props. Each is modelled at the origin facing +Z, standing on y=0.
import { opening, PROF, circle, arc, curve } from '../../kit/arch.js';
import * as K from '../../kit/parts.js';
import { TAU, clamp, lerp, sat, hash, stone, gbox, gquad, wood, plank, lathe, polyBlock, discUp, rod, lump, leaf, quadN, triN, quad2, tri2, slabPoly, ngon, runLoop, vary } from './util.js';

import { M, hasCustom } from './mats.js';
import { G, clump, herb, HERBS, shrub, topiary, mass, tree, blade, spray, foliage } from './green.js';
export { clump, herb, HERBS, shrub };

// tints for the neutral paint material (base ~0.5 linear)
export const COL = {
  ...G,
  straw: [0.6, 0.47, 0.24], straw2: [0.48, 0.37, 0.19], sack: [0.4, 0.33, 0.23], rope: [0.4, 0.32, 0.2], canvas: [0.55, 0.5, 0.4],
  red: [0.4, 0.08, 0.06], green: [0.07, 0.19, 0.1], navy: [0.08, 0.11, 0.26], ochre: [0.58, 0.4, 0.1], leather: [0.2, 0.12, 0.07],
};
export const HOUSE = [COL.red, COL.green, COL.navy, COL.ochre];
export const paint = (g, c, k = 1) => g.mat(M(c === COL.straw || c === COL.straw2 ? 'straw' : 'paint')).tint(c[0] * k, c[1] * k, c[2] * k);

// ---------------------------------------------------------------- stone furniture
function blindPanel(g, w, h, z, kind = 'pointed') {
  if (g.lod) return;
  const op = opening(kind, w, h, 2);
  g.at(0, 0, z); const m = g.m; g.ao(0.6).tint(0.8).fill(op.path, 0.005).reset(); g.mat(m).sweep(op.path, [[0, 0.03, 0.75], [0.055, 0]]); g.pop();
}

function benchStone(g) { // 2.0 x 0.55, backless slab on carved legs
  g.mat('$trim');
  if (g.lod >= 2) { g.box(-1, 0.33, -0.27, 1, 0.46, 0.27); for (const s of [-0.65, 0.65]) g.box(s - 0.12, 0, -0.2, s + 0.12, 0.33, 0.2, 'yY'); return; }
  for (const s of [-0.65, 0.65]) {
    g.damp(0.4);
    if (g.lod === 0) g.slabX([[-0.24, -0.05], [0.24, -0.05], [0.24, 0.06], [0.12, 0.18], [0.23, 0.34], [-0.23, 0.34], [-0.12, 0.18], [-0.24, 0.06]], s - 0.11, s + 0.11);
    else g.box(s - 0.11, 0, -0.2, s + 0.11, 0.34, 0.2, 'yY');
  }
  g.damp(0).wear(0.4);
  g.cbox(-1.0, 0.34, -0.27, 1.0, 0.46, 0.27, 0.03);
  g.reset();
}
function benchBack(g) { // settle with back and arms
  g.mat('$trim');
  if (g.lod >= 2) { g.box(-1.1, 0, -0.3, 1.1, 0.46, 0.28, 'y'); g.box(-1.1, 0.46, -0.32, 1.1, 1.0, -0.18, 'y'); return; }
  g.mat('$wall'); gbox(g, -1.0, -0.05, -0.28, 1.0, 0.35, 0.2, { damp: 0.4 });
  g.mat('$trim').wear(0.4); g.mould(-1.05, 1.05, [[0.2, 0.35, 0.7], [0.3, 0.35], [0.3, 0.43], [0.27, 0.46], [-0.25, 0.46]], { caps: false }); g.wear(0);
  // back
  g.slab([[-1.1, 0.4], [1.1, 0.4], [1.1, 0.95], [0.5, 1.02], [0, 1.12], [-0.5, 1.02], [-1.1, 0.95]], -0.34, -0.22, { back: true });
  if (g.lod === 0) for (let i = -1; i <= 1; i++) { g.at(i * 0.62, 0.52, -0.22); blindPanel(g, 0.46, 0.38, 0); g.pop(); }
  for (const s of [-1, 1]) {
    g.slabX([[-0.34, -0.05], [0.3, -0.05], [0.3, 0.62], [0.24, 0.7], [0.05, 0.7], [-0.15, 0.8], [-0.22, 1.0], [-0.34, 1.0]], s * 1.12 - 0.08, s * 1.12 + 0.08);
    if (g.lod === 0) g.ball(s * 1.12, 0.74, 0.2, 0.07, 5);
  }
}
function benchWood(g) {
  for (const s of [-0.8, 0.8]) { plank(g, s - 0.05, -0.05, -0.22, s + 0.05, 0.4, -0.12); plank(g, s - 0.05, -0.05, 0.12, s + 0.05, 0.4, 0.22); if (!g.lod) plank(g, s - 0.04, 0.12, -0.2, s + 0.04, 0.2, 0.2); }
  plank(g, -1.0, 0.39, -0.24, 1.0, 0.46, -0.01, 'oak'); plank(g, -1.0, 0.39, 0.01, 1.0, 0.46, 0.24, 'oak');
  if (g.lod < 2) plank(g, -0.8, 0.13, -0.04, 0.8, 0.2, 0.04);
}

function planterBox(g, kind) { // 1.8 x 0.8 stone trough planter
  const hx = 0.9, hz = 0.4, h = 0.6;
  g.mat('$wall'); gbox(g, -hx + 0.04, 0.08, -hz + 0.04, hx - 0.04, h - 0.1, hz - 0.04, { damp: 0.4 });
  g.mat('$trim').damp(0.4); stone(g, -hx, -0.05, -hz, hx, 0.1, hz, 0.025); g.damp(0);
  const L = [[-hx + 0.02, hz - 0.02], [hx - 0.02, hz - 0.02], [hx - 0.02, -hz + 0.02], [-hx + 0.02, -hz + 0.02]];
  g.run(L, g.lod ? [[0, h - 0.12], [0.04, h], [-0.12, h], [-0.12, h - 0.1]] : [[-0.02, h - 0.14, 0.7], [0.05, h - 0.09], [0.03, h], [-0.12, h], [-0.13, h - 0.12, 0.6]], { closed: true });
  if (g.lod === 0) for (let i = -1; i <= 1; i += 2) { g.at(i * 0.42, 0.15, hz - 0.04); blindPanel(g, 0.62, 0.28, 0, 'tudor'); g.pop(); }
  g.mat(M('earth')).floor(-hx + 0.1, -hz + 0.1, hx - 0.1, hz - 0.1, h - 0.07);
  if (kind === 0) for (let i = -1; i <= 1; i++) mass(g, i * 0.52, h + 0.12, 0, 0.32, i ? 0.28 : 0.36, 0.3, G.box, i + 3, { lo: -0.6, mat: 'hedge', n: 9, size: 0.3 });
  else { mass(g, 0, h + 0.02, 0, 0.78, 0.18, 0.28, G.leaf, 5, { lo: -0.4, n: 8, size: 0.3 }); for (let i = 0; i < 3; i++) herb(g, ['lavender', 'marigold', 'daisy'][i], -0.52 + i * 0.52, h - 0.02, (i % 2 - 0.5) * 0.1, i * 7 + 1, 1.0); }
}
function urn(g, kind) {
  g.mat('$trim');
  g.damp(0.4); stone(g, -0.36, -0.05, -0.36, 0.36, 0.18, 0.36, 0.03); g.damp(0);
  stone(g, -0.28, 0.18, -0.28, 0.28, 0.5, 0.28, 0.025);
  lathe(g, [[0.24, 0.5], [0.22, 0.57], [0.12, 0.64], [0.12, 0.73], [0.34, 0.88], [0.46, 1.08, 1], [0.51, 1.12], [0.5, 1.18, 1], [0.41, 1.18], [0.4, 1.1]], 10);
  g.mat(M('earth')); discUp(g, 0, 1.12, 0, 0.42, 10);
  if (kind === 0) topiary(g, 0, 1.1, 0, 1.35, 4, G.yew, 1.05);
  else if (kind === 1) mass(g, 0, 1.42, 0, 0.42, 0.4, 0.42, G.box, 8, { lo: -0.7, mat: 'hedge', n: 16, far: true });
  else { mass(g, 0, 1.25, 0, 0.45, 0.22, 0.45, G.leaf, 3, { n: 10 }); herb(g, 'poppy', 0.1, 1.2, 0, 3, 1.1); herb(g, 'daisy', -0.18, 1.18, 0.12, 5, 0.9); }
}
function plinth(g) { // statue pedestal, top at 1.5
  g.mat('$trim');
  g.damp(0.4); stone(g, -0.8, -0.1, -0.8, 0.8, 0.2, 0.8, 0.04); g.damp(0.2); stone(g, -0.65, 0.2, -0.65, 0.65, 0.38, 0.65, 0.04); g.damp(0);
  g.mat('$wall').box(-0.52, 0.38, -0.52, 0.52, 1.25, 0.52, 'yY');
  g.mat('$trim');
  const sq = [[-0.52, 0.52], [0.52, 0.52], [0.52, -0.52], [-0.52, -0.52]];
  g.run(sq, g.lod ? [[0, 1.22], [0.14, 1.36], [0.14, 1.5]] : [[-0.02, 1.2, 0.7], [0.06, 1.26], [0.08, 1.32, 0.8], [0.15, 1.38], [0.15, 1.47], [0.11, 1.5]], { closed: true });
  g.floor(-0.64, -0.64, 0.64, 0.64, 1.5);
  if (g.lod === 0) for (let i = 0; i < 4; i++) { g.at(0, 0.5, 0, (i * TAU) / 4); g.move(0, 0, 0.52); blindPanel(g, 0.6, 0.6, 0, 'tudor'); g.pop(); g.at(0, 0, 0, (i * TAU) / 4); g.cyl(0.52, 0.38, 0.52, 0.06, 0.06, 0.85, 6, { top: false }); g.pop(); }
}
function bollard(g) {
  g.mat('$trim').damp(0.3);
  lathe(g, [[0.2, -0.1], [0.2, 0.15], [0.16, 0.2], [0.15, 0.7], [0.18, 0.74], [0.18, 0.8], [0.12, 0.86], [0.1, 0.95], [0, 1.02]], 8, { flat: false });
  g.damp(0);
}
function lampBase(g) { // stone pedestal carrying a wrought iron lantern standard
  g.mat('$trim').damp(0.25); polyBlock(g, 0.36, -0.1, 0.25, 8); g.damp(0);
  g.lathe([[0.27, 0.25], [0.22, 0.35], [0.2, 1.0]], { seg: 8, a0: Math.PI / 8, flat: true });
  g.lathe([[0.2, 1.0], [0.28, 1.1], [0.28, 1.18], [0.1, 1.27]], { seg: 8, a0: Math.PI / 8, flat: true });
  g.mat('iron');
  if (g.lod < 2) g.lathe([[0.11, 1.25], [0.07, 1.45], [0.09, 1.55], [0.05, 1.7], [0.04, 2.6], [0.08, 2.68], [0.04, 2.78]], { seg: g.L(6, 5) });
  else g.cyl(0, 1.25, 0, 0.06, 0.05, 1.55, 4, { top: false });
  if (g.lod === 0) {
    g.box(-0.3, 2.5, -0.018, 0.3, 2.535, 0.018);
    for (const s of [-1, 1]) g.tube(arc(0.14, 2.36, 0.12, -1.6, 3.6, 5).map((p) => [s * p[0], p[1], 0]), 0.012, 3);
  }
  K.lanternHead(g, 0, 3.1, 0, 1.1);
}
function crookLamp(g) { // rustic timber post with a hanging lantern
  g.mat('$trim').damp(0.4); stone(g, -0.25, -0.1, -0.25, 0.25, 0.35, 0.25, 0.04); g.damp(0);
  plank(g, -0.08, 0.3, -0.08, 0.08, 3.4, 0.08);
  plank(g, -0.05, 3.12, -0.2, 0.05, 3.22, 0.85);
  if (g.lod < 2) { wood(g, [0, 2.65, 0.05], [0, 3.14, 0.5], 0.07, 0.07); g.mat('iron').box(-0.01, 2.95, 0.74, 0.01, 3.12, 0.76, 'yY'); g.box(-0.09, 3.08, -0.09, 0.09, 3.26, 0.09); }
  g.mat('timber').taper(0, 0, 3.4, 3.52, 0.2, 0.2, 0, 0);
  K.lanternHead(g, 0, 2.62, 0.75, 0.9);
}
function fireBowl(g) { // stone pedestal for a brazier
  g.mat('$trim').damp(0.3); polyBlock(g, 0.85, -0.1, 0.18, 8, 0.04); g.damp(0);
  g.soot(0.25); polyBlock(g, 0.7, 0.18, 0.3, 8, 0.03); g.soot(0);
}

// ---------------------------------------------------------------- yard clutter
export function barrel(g, x = 0, y = 0, z = 0, s = 1) {
  const h = 0.95 * s, r = 0.3 * s, n = g.L(9, 7, 5);
  g.mat('oak');
  const P = g.lod ? [[r * 0.85, 0], [r, h * 0.5], [r * 0.85, h], [0, h - 0.03]] : [[r * 0.84, 0], [r * 0.98, h * 0.33], [r * 0.98, h * 0.67], [r * 0.84, h], [r * 0.76, h - 0.03], [0, h - 0.04]];
  g.lathe(P, { x, y, z, seg: n, uvR: 0.3 });
  if (g.lod < 2) { g.mat('iron'); for (const [f, k] of g.lod ? [[0.2, 0.95], [0.8, 0.95]] : [[0.16, 0.92], [0.5, 0.99], [0.84, 0.92]]) g.lathe([[r * k + 0.008, h * f - 0.025], [r * k + 0.008, h * f + 0.025]], { x, y, z, seg: n }); }
}
export function crate(g, x, y, z, w, h, d, yaw = 0) {
  g.at(x, y, z, yaw);
  const a = w / 2, b = d / 2;
  g.mat('timber').tint(1.15, 1.1, 1.0).box(-a + 0.02, 0.01, -b + 0.02, a - 0.02, h - 0.02, b - 0.02, 'y'); g.tint(1);
  if (g.lod === 0) {
    const e = 0.07;
    g.mat('timber');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * a - (sx > 0 ? e : 0), 0, sz * b - (sz > 0 ? e : 0), sx * a + (sx < 0 ? e : 0), h, sz * b + (sz < 0 ? e : 0), 'y' + (sx > 0 ? 'x' : 'X') + (sz > 0 ? 'z' : 'Z'));
    g.mat('timber_h');
    for (const yy of [0, h - e]) { const sk = yy ? 'xX' : 'xXy'; for (const sz of [-1, 1]) g.box(-a + e, yy, sz * (b - 0.03) - 0.035, a - e, yy + e, sz * (b - 0.03) + 0.035, sk + (sz > 0 ? 'z' : 'Z')); for (const sx of [-1, 1]) g.box(sx * (a - 0.03) - 0.035, yy, -b + e, sx * (a - 0.03) + 0.035, yy + e, b - e, (yy ? 'zZ' : 'zZy') + (sx > 0 ? 'x' : 'X')); }
    for (const sz of [-1, 1]) wood(g, [-a + e, e, sz * (b - 0.015)], [a - e, h - e, sz * (b - 0.015)], 0.03, 0.07, { open: true });
  }
  g.pop();
}
export function sack(g, x, y, z, s, seed, lying) {
  paint(g, COL.sack, 0.8 + hash(seed, 1) * 0.3);
  if (lying) lump(g, x, y + 0.14 * s, z, 0.42 * s, 0.17 * s, 0.27 * s, seed, { nu: g.L(7, 6, 4), nv: g.L(4, 3, 2), amp: 0.1, lo: -0.7 });
  else { lump(g, x, y + 0.3 * s, z, 0.26 * s, 0.34 * s, 0.22 * s, seed, { nu: g.L(7, 6, 4), nv: g.L(4, 3, 2), amp: 0.12, lo: -0.8 }); if (!g.lod) g.lathe([[0.06, 0], [0.04, 0.06], [0.1, 0.16], [0, 0.14]], { x, y: y + 0.6 * s, z, seg: 6 }); }
  g.tint(1);
}
export function bucket(g, x, y, z, s = 1, water = true) {
  const n = g.L(8, 6, 5);
  g.mat('oak').lathe([[0.13 * s, 0], [0.17 * s, 0.3 * s], [0.15 * s, 0.3 * s], [0.13 * s, 0.2 * s]], { x, y, z, seg: n });
  if (g.lod === 0) {
    g.mat('iron').lathe([[0.142 * s, 0.06 * s], [0.147 * s, 0.09 * s]], { x, y, z, seg: n }); g.lathe([[0.165 * s, 0.22 * s], [0.17 * s, 0.25 * s]], { x, y, z, seg: n });
    g.tube(arc(0, 0, 0.17 * s, 0, Math.PI, 6).map((p) => [x + p[0], y + 0.28 * s + p[1] * 0.8, z]), 0.008, 3);
  }
  if (water) { g.mat('pool'); discUp(g, x, y + 0.24 * s, z, 0.15 * s, n); }
}
function barrels(g) { barrel(g, -0.35, 0, 0); barrel(g, 0.33, 0, 0.1, 0.95); barrel(g, 0, 0, -0.55, 1.05); if (g.lod < 2) { g.push().move(0.9, 0.3, -0.5).rotY(0.5).rotZ(Math.PI / 2); barrel(g, 0, -0.45, 0, 0.95); g.pop(); } }
function crates(g) { crate(g, 0, 0, 0, 1.0, 0.8, 0.8); crate(g, 0.95, 0, 0.15, 0.7, 0.6, 0.7, 0.3); crate(g, 0.05, 0.8, 0, 0.7, 0.6, 0.6, -0.25); sack(g, -0.85, 0, 0.2, 1, 3); sack(g, -0.7, 0, -0.35, 0.9, 4, true); }
function sacks(g) { sack(g, 0, 0, 0, 1.1, 1, true); sack(g, 0.1, 0, 0.55, 1, 2, true); sack(g, 0.05, 0.28, 0.27, 1, 3, true); sack(g, 0.7, 0, 0.1, 1, 4); sack(g, -0.65, 0, 0.2, 0.95, 5); }
function woodpile(g) {
  const L = 2.4;
  for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) plank(g, s * L / 2 - 0.05, -0.1, z - 0.05, s * L / 2 + 0.05, 1.4, z + 0.05);
  if (g.lod) { g.mat('timber_h').box(-L / 2 + 0.05, 0, -0.35, L / 2 - 0.05, 1.15, 0.35, 'y'); return; }
  g.mat('timber').tint(0.5).box(-L / 2 + 0.1, 0, -0.3, L / 2 - 0.1, 0.95, 0.3, 'y');
  for (let r = 0; r < 5; r++) for (let i = 0; i < 10; i++) {
    const h = hash(r, i, 2), x = -L / 2 + 0.18 + i * 0.225 + (r % 2) * 0.1; if (x > L / 2 - 0.14 || (r === 4 && h < 0.35)) continue;
    const rad = 0.105 + h * 0.025, y = 0.12 + r * 0.215, l = 0.34 + hash(i, r, 5) * 0.08, top = r === 4;
    g.push().move(x, y, 0).rotX(Math.PI / 2).rotY(h * 3);
    g.mat('timber').tint(0.7 + h * 0.3).cyl(0, top ? -l : 0.28, 0, rad, rad, top ? l * 2 : l - 0.28, 5, { top: false });
    g.mat('oak').tint(1.1 + h * 0.15, 1.1, 1.0);
    const c = g.v(0, l, 0, 0, 1, 0); for (let k = 0; k < 5; k++) g.v(Math.sin((k / 5) * TAU) * rad, l, Math.cos((k / 5) * TAU) * rad, 0, 1, 0);
    for (let k = 1; k < 4; k++) g.tri(c + 1, c + 1 + k, c + 2 + k);
    if (top) { const d = g.v(0, -l, 0, 0, -1, 0); for (let k = 0; k < 5; k++) g.v(Math.sin((k / 5) * TAU) * rad, -l, Math.cos((k / 5) * TAU) * rad, 0, -1, 0); for (let k = 1; k < 4; k++) g.tri(d + 1, d + 2 + k, d + 1 + k); }
    g.pop();
  }
  g.tint(1);
}
function chopping(g) {
  g.mat('timber').cyl(0, -0.05, 0, 0.32, 0.28, 0.55, g.L(10, 6, 5), { top: false });
  g.mat('oak').tint(1.25, 1.2, 1.1); discUp(g, 0, 0.5, 0, 0.28, g.L(10, 6, 5)); g.tint(1);
  if (g.lod === 0) { wood(g, [0.02, 0.52, 0], [0.45, 1.05, 0.1], 0.04, 0.05, { mat: 'oak' }); g.mat('iron').slab([[-0.1, 0.46], [0.08, 0.48], [0.1, 0.6], [-0.06, 0.6]], -0.02, 0.02, { back: true }); for (let i = 0; i < 4; i++) { const a = i * 1.7; wood(g, [Math.cos(a) * 0.6, 0.06, Math.sin(a) * 0.6], [Math.cos(a + 0.5) * 0.75, 0.07, Math.sin(a + 0.5) * 0.75], 0.12, 0.1, { both: true }); } }
}
function trough(g) { // 2.4 x 0.8 stone water trough
  const hx = 1.2, hz = 0.42, h = 0.68;
  g.mat(M('basin')).tint(0.85).damp(0.3);
  for (const s of [-0.8, 0.8]) g.box(s - 0.18, -0.05, -0.34, s + 0.18, 0.16, 0.34, 'yY');
  g.damp(0.15);
  g.box(-hx + 0.01, 0.14, -hz + 0.01, hx - 0.01, 0.3, hz - 0.01);
  const L = [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]];
  g.run(L, g.lod ? [[0, 0.27], [0, h], [-0.12, h], [-0.12, 0.3]] : [[-0.01, 0.27], [0, h - 0.04], [-0.03, h], [-0.11, h], [-0.13, 0.3, 0.6]], { closed: true });
  g.reset();
  g.mat('pool').floor(-hx + 0.12, -hz + 0.12, hx - 0.12, hz - 0.12, h - 0.1);
  if (g.lod === 0) { g.mat('iron'); for (const s of [-0.5, 0.5]) g.tube(circle(0, 0, 0.06, 8).concat([[0, 0.06]]).map((p) => [s + p[0], 0.45 + p[1], hz + 0.02]), 0.012, 3); }
}
function wheel(g, x, y, z, r) { // wheel in the YZ plane
  g.push().move(x, y, z).rotZ(Math.PI / 2);
  const n = g.L(r < 0.4 ? 10 : 12, 10, 8);
  g.mat('oak').lathe([[r - 0.08, -0.04], [r, -0.04]], { seg: n }); g.lathe([[r, 0.04], [r - 0.08, 0.04], [r - 0.08, -0.04]], { seg: n });
  g.mat('iron').lathe([[r, -0.045], [r, 0.045]], { seg: n }); g.mat('oak');
  if (g.lod < 2) {
    g.mat('oak').cyl(0, -0.12, 0, 0.1, 0.1, 0.24, 6, { bottom: true });
    const k = g.lod ? 6 : 8;
    for (let i = 0; i < k; i++) { const a = (i / k) * TAU; wood(g, [Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08], [Math.sin(a) * (r - 0.06), 0, Math.cos(a) * (r - 0.06)], 0.04, 0.05, { mat: 'oak', open: true }); }
  } else { g.lathe([[r, 0], [0, 0]], { seg: n }); g.lathe([[0, 0], [r, 0]], { seg: n }); }
  g.pop();
}
function cart(g, load) { // two-wheeled cart, shafts toward +Z
  const y = 0.85;
  g.push().move(0, y, 0).rotX(0.1);
  g.mat('timber_h').box(-0.75, -0.06, -1.2, 0.75, 0.02, 1.2);
  for (const s of [-1, 1]) {
    wood(g, [s * 0.55, -0.1, -1.25], [s * 0.42, -0.12, 2.9], 0.09, 0.11, { both: true });
    for (let i = 0; i < (g.lod ? 1 : 3); i++) { const yy = 0.08 + i * 0.17; if (g.lod) plank(g, s * 0.75 - 0.03, 0.05, -1.2, s * 0.75 + 0.03, 0.5, 1.2); else plank(g, s * 0.75 - 0.025, yy, -1.2, s * 0.75 + 0.025, yy + 0.13, 1.2); }
    if (!g.lod) for (const z of [-1.15, 0, 1.15]) plank(g, s * 0.79 - 0.035, -0.05, z - 0.04, s * 0.79 + 0.035, 0.58, z + 0.04);
  }
  plank(g, -0.75, 0.05, 1.17, 0.75, 0.5, 1.22); plank(g, -0.75, 0.05, -1.22, 0.75, 0.3, -1.17);
  plank(g, -1.0, -0.2, -0.06, 1.0, -0.08, 0.06);
  wood(g, [0.3, -0.1, 1.6], [0.3, -0.72, 1.65], 0.07, 0.07);
  if (load === 0) { paint(g, COL.straw); lump(g, 0, 0.45, 0, 0.85, 0.6, 1.3, 3, { nu: g.L(10, 7, 5), nv: g.L(6, 4, 3), amp: 0.14, lo: -0.5 }); if (!g.lod) for (let i = 0; i < 24; i++) { const a = hash(i, 1) * TAU, e = hash(i, 2) * 1.4; const p = [Math.cos(a) * Math.cos(e) * 0.82, 0.45 + Math.sin(e) * 0.58, Math.sin(a) * Math.cos(e) * 1.27]; g.mat(M('bloom')).tint(0.5 * (0.8 + hash(i, 3) * 0.5), 0.4 * (0.8 + hash(i, 3) * 0.5), 0.2); blade(g, p, [Math.cos(a) * 0.7, -0.3 + hash(i, 4), Math.sin(a) * 0.7], [-Math.sin(a), 0, Math.cos(a)], 0.3, 0.03, 0.5); } g.tint(1); }
  else if (load === 1) { barrel(g, -0.35, 0.02, -0.6, 0.9); barrel(g, 0.33, 0.02, -0.5, 0.9); crate(g, 0, 0.02, 0.5, 0.9, 0.6, 0.7, 0.15); sack(g, 0.1, 0.62, 0.5, 0.9, 2, true); }
  else { sack(g, -0.3, 0.02, -0.6, 1, 1, true); sack(g, 0.3, 0.02, -0.1, 1, 2, true); sack(g, -0.25, 0.02, 0.5, 1, 3, true); sack(g, 0, 0.3, 0, 1, 4, true); }
  g.pop();
  wheel(g, -0.95, 0.68, 0, 0.68); wheel(g, 0.95, 0.68, 0, 0.68);
}
function barrow(g) {
  wheel(g, 0, 0.25, 0.6, 0.25);
  for (const s of [-1, 1]) { wood(g, [s * 0.1, 0.27, 0.65], [s * 0.32, 0.6, -0.9], 0.05, 0.06, { both: true }); wood(g, [s * 0.25, 0.5, -0.4], [s * 0.27, 0, -0.45], 0.05, 0.05); }
  g.push().move(0, 0.42, -0.1).rotX(0.2);
  g.mat('timber').taper(0, 0, 0, 0.3, 0.45, 0.7, 0.7, 1.0, 0, 0, 'y');
  g.mat(M('earth')).floor(-0.33, -0.48, 0.33, 0.48, 0.27);
  g.pop();
}
function hay(g) {
  const bale = (x, y, z, yaw, s) => { g.at(x, y, z, yaw); paint(g, COL.straw, 0.85 + hash(s, 1) * 0.25); stone(g, -0.5, 0, -0.28, 0.5, 0.42, 0.28, 0.07); if (!g.lod) { paint(g, COL.rope, 0.6); for (const k of [-0.25, 0.25]) g.box(k - 0.012, 0, -0.285, k + 0.012, 0.425, 0.285, 'yxX'); for (let i = 0; i < 8; i++) { const px = (hash(s, i, 1) - 0.5) * 1.0, pz = (hash(s, i, 2) - 0.5) * 0.56, a = hash(s, i, 3) * TAU; foliage(g, COL.straw, 0.8 + hash(s, i, 4) * 0.3, 'bloom'); blade(g, [px, 0.4, pz], [Math.cos(a), 0.15, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)], 0.2, 0.02, 0.3); } } g.pop(); };
  bale(0, 0, 0, 0, 1); bale(0.05, 0, 0.6, 0.08, 2); bale(1.08, 0, 0.2, 1.4, 3); bale(0.1, 0.42, 0.3, 0.3, 4);
  g.tint(1);
}
function hitch(g) { // hitching rail 3 m
  for (const s of [-1.4, 1.4]) { plank(g, s - 0.08, -0.2, -0.08, s + 0.08, 1.15, 0.08); g.mat('timber').taper(s, 0, 1.15, 1.25, 0.18, 0.18, 0, 0); }
  plank(g, -1.6, 0.95, -0.05, 1.6, 1.06, 0.05);
  if (!g.lod) { g.mat('iron'); for (const x of [-0.7, 0, 0.7]) g.tube(circle(x, 0.88, 0.06, 6).concat([[x, 0.94]]).map((p) => [p[0], p[1], 0.06]), 0.01, 3); bucket(g, 1.0, 0, 0.4); }
}
function table(g) { // trestle table with benches
  plank(g, -1.2, 0.72, -0.4, 1.2, 0.78, 0.4, 'oak');
  for (const s of [-0.85, 0.85]) { wood(g, [s, 0, -0.35], [s, 0.72, -0.05], 0.07, 0.08); wood(g, [s, 0, 0.35], [s, 0.72, 0.05], 0.07, 0.08); }
  plank(g, -0.85, 0.3, -0.04, 0.85, 0.38, 0.04);
  for (const z of [-0.75, 0.75]) { plank(g, -1.1, 0.4, z - 0.14, 1.1, 0.45, z + 0.14); for (const s of [-0.85, 0.85]) plank(g, s - 0.03, 0, z - 0.12, s + 0.03, 0.4, z + 0.12); }
  if (!g.lod) { g.mat('clay').lathe([[0.06, 0], [0.1, 0.1], [0.05, 0.22], [0.06, 0.27], [0, 0.25]], { x: 0.4, y: 0.78, z: 0.1, seg: 8 }); g.mat('leadwork'); for (const [x, z] of [[-0.5, 0.2], [-0.2, -0.2], [0.8, -0.15]]) g.cyl(x, 0.78, z, 0.045, 0.045, 0.12, 6); }
}
function cauldron(g) {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; wood(g, [Math.sin(a) * 0.9, -0.05, Math.cos(a) * 0.9], [Math.sin(a) * -0.08, 2.0, Math.cos(a) * -0.08], 0.07, 0.07); }
  g.mat('iron');
  lathe(g, [[0, 0.4], [0.25, 0.44], [0.4, 0.62, 1], [0.4, 0.8], [0.33, 0.95], [0.36, 1.0, 1], [0.31, 1.0], [0.3, 0.9]], 12);
  paint(g, [0.15, 0.3, 0.12]); discUp(g, 0, 0.92, 0, 0.31, 10); g.tint(1);
  g.mat('iron').box(-0.012, 1.2, -0.012, 0.012, 1.9, 0.012, 'yY');
  if (g.lod < 2) g.tube(arc(0, 1.0, 0.34, 0, Math.PI, 6).map((p) => [p[0], 1.0 + (p[1] - 1.0) * 0.65, 0]), 0.015, 3);
  g.mat('ember'); lump(g, 0, 0.02, 0, 0.35, 0.1, 0.35, 2, { nu: 7, nv: 2, lo: 0 });
  if (g.lod < 2) { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.mat('rock'); lump(g, Math.cos(a) * 0.5, 0.05, Math.sin(a) * 0.5, 0.13, 0.1, 0.11, i, { nu: 5, nv: 3, lo: -0.3 }); } for (let i = 0; i < 3; i++) { const a = i * 2.1; wood(g, [Math.cos(a) * 0.4, 0.06, Math.sin(a) * 0.4], [0, 0.2, 0], 0.08, 0.08); } }
}

// ---------------------------------------------------------------- training
function shield(g, x, y, z, s, col, col2) { // heater shield facing +Z
  const P = [[-0.3, 0.35], [0.3, 0.35], [0.3, 0.05], [0.22, -0.18], [0, -0.4], [-0.22, -0.18], [-0.3, 0.05]].map((p) => [x + p[0] * s, y + p[1] * s]);
  paint(g, col); g.slab(P, z - 0.03, z + 0.02, { back: true });
  if (g.lod < 2) { paint(g, col2); g.fill([[x - 0.3 * s, y + 0.12 * s], [x, y - 0.08 * s], [x + 0.3 * s, y + 0.12 * s], [x + 0.3 * s, y + 0.24 * s], [x, y + 0.04 * s], [x - 0.3 * s, y + 0.24 * s]], z + 0.025); }
  g.tint(1);
  if (!g.lod) { g.mat('iron').sweep([...P].reverse(), [[-0.025, z + 0.03], [0.01, z + 0.01]], { closed: true }); }
}
function quintain(g) {
  g.mat('$trim').damp(0.4); polyBlock(g, 0.6, -0.1, 0.25, 8, 0.04); g.damp(0); polyBlock(g, 0.4, 0.25, 0.45, 8, 0.04);
  g.mat('oak').cyl(0, 0.4, 0, 0.13, 0.1, 2.3, g.L(8, 6, 4));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; wood(g, [Math.sin(a) * 0.5, 0.22, Math.cos(a) * 0.5], [Math.sin(a) * 0.08, 1.0, Math.cos(a) * 0.08], 0.08, 0.08); }
  g.at(0, 2.35, 0, 0.5);
  plank(g, -1.5, -0.07, -0.07, 1.4, 0.07, 0.07, 'oak');
  g.mat('iron').cyl(0, -0.15, 0, 0.14, 0.14, 0.3, 8);
  plank(g, -1.25, -0.75, -0.04, -1.17, 0, 0.04);
  shield(g, -1.21, -0.75, 0.08, 1.25, COL.red, COL.ochre);
  g.mat('iron').box(1.29, -0.6, -0.012, 1.31, 0, 0.012, 'yY');
  paint(g, COL.sack); lump(g, 1.3, -0.85, 0, 0.24, 0.3, 0.24, 5, { amp: 0.1 }); g.tint(1);
  g.pop();
  g.mat('iron').cone(0, 2.7, 0, 0.1, 0.25, 6);
}
function dummy(g, v) { // straw pell
  for (const a of [0, Math.PI / 2]) { g.at(0, 0, 0, a + 0.4); plank(g, -0.6, 0, -0.07, 0.6, 0.12, 0.07); g.pop(); }
  plank(g, -0.07, 0, -0.07, 0.07, 1.9, 0.07);
  plank(g, -0.65, 1.38, -0.05, 0.65, 1.48, 0.05);
  paint(g, COL.sack, v ? 0.9 : 1.05); lump(g, 0, 1.2, 0, 0.27, 0.42, 0.2, v + 1, { amp: 0.08, nu: g.L(7, 6, 5), nv: g.L(5, 4, 3) });
  lump(g, 0, 1.78, 0, 0.15, 0.18, 0.15, v + 4, { amp: 0.06, nu: g.L(6, 5, 4), nv: g.L(4, 3, 3) });
  paint(g, HOUSE[v * 2 % 4], 0.9); g.lathe([[0.3, 0.85], [0.27, 1.2], [0.24, 1.45]], { seg: g.L(8, 6, 4) });
  if (!g.lod) { paint(g, COL.rope, 0.7); g.lathe([[0.285, 1.05], [0.285, 1.1]], { seg: 8 }); g.lathe([[0.1, 1.6], [0.1, 1.65]], { seg: 6 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { foliage(g, COL.straw, 0.9, 'bloom'); const a = i; blade(g, [s * 0.62, 1.43, 0], [s, Math.sin(a) * 0.5, Math.cos(a) * 0.5], [0, 1, 0], 0.18, 0.03, 0.2); } }
  g.tint(1);
  if (v) { g.mat('iron').lathe([[0.2, 1.82], [0.16, 1.86], [0.13, 1.96], [0, 2.02]], { seg: g.L(10, 6, 4) }); g.at(-0.5, 1.25, 0.12, -0.3); shield(g, 0, 0, 0, 0.9, COL.navy, COL.canvas); g.pop(); }
}
function target(g) { // archery butt on an easel
  const y = 1.25, r = 0.65;
  for (const s of [-1, 1]) wood(g, [s * 0.7, -0.05, 0.25], [s * 0.12, 2.15, -0.2], 0.08, 0.08);
  wood(g, [0, -0.05, -1.1], [0, 2.05, -0.2], 0.08, 0.08);
  plank(g, -0.6, 0.55, 0.08, 0.6, 0.63, 0.2);
  g.push().move(0, y, 0.12).rotX(Math.PI / 2 - 0.2);
  const n = g.L(18, 10, 8);
  paint(g, COL.straw); g.lathe([[0, -0.14], [r, -0.14], [r + 0.02, 0], [r, 0.14], [0, 0.14]], { seg: n });
  const rings = [[0.56, COL.white], [0.44, [0.06, 0.06, 0.06]], [0.32, COL.navy], [0.2, COL.red], [0.09, COL.gold]];
  rings.forEach(([rr, c], i) => { if (g.lod > 1 && i % 2) return; paint(g, c, 0.75); discUp(g, 0, 0.145 + i * 0.004, 0, rr, n); });
  g.tint(1);
  if (!g.lod) for (let i = 0; i < 4; i++) { const a = hash(i, 7) * TAU, d = 0.1 + hash(i, 8) * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d; wood(g, [x, 0.1, z], [x + 0.05, 0.75, z - 0.08], 0.012, 0.012, { mat: 'oak', open: true }); paint(g, i % 2 ? COL.white : COL.red); quad2(g, [x + 0.04, 0.6, z - 0.06], [x + 0.05, 0.74, z - 0.08], [x + 0.09, 0.74, z - 0.08], [x + 0.07, 0.62, z - 0.06]); }
  g.tint(1); g.pop();
}
function rack(g) { // weapon rack 2.2 m
  for (const s of [-1.05, 1.05]) { plank(g, s - 0.05, 0, -0.05, s + 0.05, 1.6, 0.05); plank(g, s - 0.05, 0, -0.4, s + 0.05, 0.1, 0.4); if (!g.lod) for (const k of [-1, 1]) wood(g, [s, 0.08, k * 0.35], [s, 0.5, 0], 0.05, 0.05); }
  plank(g, -1.15, 1.35, -0.04, 1.15, 1.45, 0.04); plank(g, -1.1, 0.2, 0.12, 1.1, 0.28, 0.2);
  const n = g.lod > 1 ? 3 : 7;
  for (let i = 0; i < n; i++) {
    const x = -0.85 + (i / (n - 1)) * 1.7, lean = (hash(i, 3) - 0.5) * 0.1, kind = i % 3;
    const a = [x, 0.05, 0.25], b = [x + lean, kind === 1 ? 1.75 : 2.3, -0.02 + (kind === 1 ? 0.06 : -0.06)];
    if (kind === 2) { // practice sword
      wood(g, [x, 0.3, 0.2], [x + lean, 1.3, 0.08], 0.06, 0.02, { mat: 'oak' }); wood(g, [x - 0.13, 1.3, 0.08], [x + 0.13, 1.3, 0.08], 0.04, 0.04); wood(g, [x + lean, 1.3, 0.08], [x + lean, 1.52, 0.05], 0.035, 0.035);
      continue;
    }
    wood(g, a, b, 0.035, 0.035, { mat: 'oak' });
    if (kind === 0 && g.lod < 2) { g.mat('iron'); const l = g.along(b, [b[0] + lean * 0.1, b[1] + 0.3, b[2] - 0.04]); g.lathe([[0.02, 0], [0.045, 0.1], [0, l]], { seg: 4, flat: true }); g.pop(); }
  }
  if (g.lod < 2) { g.push().move(0.6, 0.42, 0.42).rotX(-0.25); shield(g, 0, 0, 0, 1, COL.green, COL.canvas); g.pop(); }
}
function standard(g) { // banner pole; banner hangs from y=4.6 at z=0.12
  g.mat('$trim').damp(0.4); polyBlock(g, 0.45, -0.1, 0.35, 6, 0.04); g.damp(0); polyBlock(g, 0.3, 0.35, 0.6, 6);
  g.mat('oak').cyl(0, 0.5, 0, 0.07, 0.05, 4.6, g.L(8, 5, 4));
  plank(g, -0.65, 4.62, 0.04, 0.65, 4.68, 0.1, 'oak');
  g.mat('gilt').tint(0.8).ball(0, 5.15, 0, 0.09, 6); g.cone(0, 5.2, 0, 0.04, 0.3, 4); g.tint(1);
}
function pell(g) { g.mat('oak').cyl(0, -0.1, 0, 0.14, 0.12, 1.9, 8); if (!g.lod) { paint(g, COL.rope); g.lathe([[0.15, 1.0], [0.15, 1.4]], { seg: 8 }); g.tint(1); } g.mat('iron').cyl(0, 1.7, 0, 0.135, 0.135, 0.06, 8, { top: false }); }

// ---------------------------------------------------------------- garden
function pot(g, x, y, z, s, kind, seed) {
  g.mat('clay').tint(0.85 + hash(seed, 2) * 0.3);
  g.lathe(g.lod ? [[0.16 * s, 0], [0.24 * s, 0.36 * s], [0, 0.33 * s]] : [[0.15 * s, 0], [0.22 * s, 0.28 * s], [0.25 * s, 0.29 * s], [0.25 * s, 0.37 * s], [0.21 * s, 0.33 * s]], { x, y, z, seg: g.L(8, 6, 5) });
  g.tint(1);
  if (!g.lod) { g.mat(M('earth')); discUp(g, x, y + 0.335 * s, z, 0.215 * s, 8); }
  if (kind) herb(g, kind, x, y + 0.32 * s, z, seed, s * 0.9);
}
function pots(g) { pot(g, 0, 0, 0, 1.5, 'rosemary', 1); pot(g, 0.6, 0, 0.2, 1.1, 'marigold', 2); pot(g, 0.25, 0, 0.6, 0.9, 'sage', 3); pot(g, -0.5, 0, 0.35, 0.8, null, 4); }
function potting(g) {
  plank(g, -1.1, 0.82, -0.35, 1.1, 0.88, 0.35); plank(g, -1.0, 0.25, -0.3, 1.0, 0.29, 0.3);
  for (const x of [-1.0, 1.0]) { plank(g, x - 0.04, 0, 0.26, x + 0.04, 0.82, 0.34); plank(g, x - 0.04, 0, -0.34, x + 0.04, 1.7, -0.26); }
  plank(g, -1.05, 1.3, -0.36, 1.05, 1.34, -0.12); plank(g, -1.05, 1.62, -0.36, 1.05, 1.66, -0.12);
  if (g.lod < 2) { pot(g, -0.7, 0.88, 0.05, 0.7, 'fern', 1); pot(g, -0.3, 0.88, -0.1, 0.6, 'daisy', 2); pot(g, 0.6, 0.88, 0, 0.8, null, 3); pot(g, -0.5, 1.34, -0.24, 0.45, null, 4); pot(g, 0.3, 1.34, -0.24, 0.45, 'fern', 5); sack(g, -0.4, 0.29, 0, 0.8, 3, true); }
  if (!g.lod) { g.mat(M('earth')); lump(g, 0.15, 0.88, 0.1, 0.2, 0.07, 0.15, 2, { lo: 0, nu: 6, nv: 2 }); can(g, 1.4, 0, 0.2); }
}
function can(g, x, y, z) {
  g.mat('vane').tint(0.8);
  g.lathe([[0.13, 0], [0.12, 0.26], [0.06, 0.3], [0, 0.3]], { x, y, z, seg: 8 });
  g.tube([[x + 0.1, y + 0.06, z], [x + 0.25, y + 0.2, z], [x + 0.36, y + 0.34, z]], 0.02, 4);
  g.tube(arc(x - 0.05, y + 0.25, 0.14, 0.3, 3.6, 6).map((p) => [p[0], p[1], z]), 0.012, 3); g.tint(1);
}
function coldFrame(g) {
  g.mat('$wall'); gbox(g, -1.1, -0.05, -0.6, 1.1, 0.4, 0.6, { damp: 0.4 });
  g.mat('timber'); g.slabX([[-0.6, 0.4], [0.6, 0.4], [-0.6, 0.75]], -1.1, -1.05); g.slabX([[-0.6, 0.4], [0.6, 0.4], [-0.6, 0.75]], 1.05, 1.1); g.box(-1.1, 0.4, -0.6, 1.1, 0.75, -0.55, 'y');
  g.mat(M('earth')).floor(-1.05, -0.55, 1.05, 0.55, 0.3);
  for (let i = 0; i < 3; i++) {
    const x = -0.72 + i * 0.72;
    g.push().move(x, 0.75, -0.6).rotX(i === 1 ? -0.25 : 0.28);
    for (const s of [-0.34, 0.34]) plank(g, s - 0.025, 0, 0, s + 0.025, 0.04, 1.25, 'oak');
    for (const z of [0, 0.62, 1.23]) plank(g, -0.34, 0, z - 0.025, 0.34, 0.04, z + 0.025, 'oak');
    g.mat(M('pane')).floor(-0.32, 0.02, 0.32, 1.21, 0.02); g.floor(-0.32, 0.02, 0.32, 1.21, 0.015, true); g.tint(1);
    g.pop();
  }
  if (!g.lod) { wood(g, [0.2, 0.4, 0.55], [0.2, 1.02, 0.58], 0.03, 0.03); herb(g, 'cabbage', 0, 0.3, 0.1, 3, 0.8); herb(g, 'fern', -0.1, 0.3, -0.25, 4, 0.7); }
}
function obelisk(g) { // willow wigwam with climbers
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; wood(g, [Math.sin(a) * 0.45, -0.05, Math.cos(a) * 0.45], [Math.sin(a) * -0.06, 2.2, Math.cos(a) * -0.06], 0.03, 0.03); }
  if (g.lod < 2) for (const h of [0.5, 1.0, 1.5]) { const r = 0.45 * (1 - h / 2.0) + 0.01; paint(g, COL.rope, 0.7); g.lathe([[r, h], [r, h + 0.025]], { seg: 5 }); }
  clump(g, 0, 0, 0, 0.4, 0.6, COL.leaf, 3);
  if (g.lod === 0) for (let i = 0; i < 36; i++) { const h = 0.3 + hash(i, 1) * 1.5, a = h * 5 + hash(i, 2) * 2, r = 0.45 * (1 - h / 2.1) + 0.03; foliage(g, i % 6 ? G.leaf2 : G.rose, 0.7 + hash(i, 3) * 0.5, 'bloom'); blade(g, [Math.sin(a) * r, h, Math.cos(a) * r], [Math.sin(a) * 0.8, 0.3, Math.cos(a) * 0.8], [Math.cos(a), 0, -Math.sin(a)], 0.18, 0.08, 0.4); }
  else { foliage(g, G.leaf); g.cone(0, 0.3, 0, 0.35, 1.5, 5); }
  g.tint(1);
}
function birdbath(g) {
  g.mat('$trim'); lathe(g, [[0.35, -0.05], [0.35, 0.1], [0.2, 0.18], [0.13, 0.4], [0.17, 0.55], [0.12, 0.75], [0.3, 0.85], [0.5, 0.98, 1], [0.5, 1.03], [0.44, 1.03], [0.3, 0.95]], 10);
  g.mat('pool'); discUp(g, 0, 1.0, 0, 0.42, g.L(14, 8, 6));
}
function skep(g) { // bee skep on a stool
  plank(g, -0.35, 0.4, -0.35, 0.35, 0.46, 0.35); for (const [x, z] of [[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28]]) plank(g, x - 0.03, 0, z - 0.03, x + 0.03, 0.4, z + 0.03);
  paint(g, COL.straw, 0.9);
  const P = []; const n = g.lod ? 4 : 6; for (let i = 0; i <= n; i++) { const t = i / n, r = 0.3 * Math.sqrt(Math.max(0, 1 - t * t * 0.98)); if (!g.lod && i < n) P.push([r, t * 0.55], [r + 0.02, t * 0.55 + 0.045]); else P.push([i === n ? 0 : r, t * 0.55]); }
  g.lathe(P, { y: 0.46, seg: g.L(10, 7, 5) }); g.tint(1);
  g.mat('dark').rect(-0.05, 0.46, 0.05, 0.53, 0.325);
}

// ---------------------------------------------------------------- misc
function lectern(g) { // stone reading desk
  g.mat('$trim'); polyBlock(g, 0.4, -0.05, 0.15, 8); g.lathe([[0.16, 0.15], [0.12, 0.3], [0.12, 0.9], [0.2, 1.0]], { seg: 8, flat: true });
  g.push().move(0, 1.05, 0).rotX(0.35); g.cbox(-0.35, -0.04, -0.25, 0.35, 0.03, 0.25, 0.015); g.box(-0.35, 0.03, 0.22, 0.35, 0.08, 0.26); g.pop();
}
function telescope(g) {
  g.mat('$trim'); polyBlock(g, 0.4, -0.05, 0.2, 8);
  g.mat('bronze').lathe([[0.15, 0.2], [0.07, 0.4], [0.05, 1.2], [0.09, 1.3], [0, 1.32]], { seg: g.L(8, 6, 4) });
  g.push().move(0, 1.42, 0).rotX(Math.PI / 2 - 0.25);
  g.mat('brass').tint(0.75).lathe(g.lod ? [[0.05, -0.6], [0.1, 0.8], [0, 0.8]] : [[0, -0.7], [0.03, -0.7], [0.03, -0.55], [0.055, -0.55], [0.06, -0.2], [0.075, -0.2], [0.08, 0.3], [0.095, 0.3], [0.11, 0.85], [0.12, 0.86], [0.12, 0.92], [0.1, 0.92]], { seg: g.L(10, 6, 5) });
  g.tint(1); g.mat('dark'); discUp(g, 0, 0.9, 0, 0.1, 8);
  g.pop();
}
function armillary(g) {
  g.mat('$trim'); g.damp(0.3); polyBlock(g, 0.6, -0.05, 0.2, 8, 0.04); g.damp(0);
  lathe(g, [[0.4, 0.2], [0.3, 0.3], [0.2, 0.5], [0.24, 0.75], [0.16, 1.0], [0.3, 1.15, 1], [0.3, 1.22], [0, 1.22]], 8, { flat: true, min: 8 });
  g.mat('bronze');
  const R = 0.55, cy = 1.85, n = g.L(16, 12, 8);
  const hoop = (rx, rz, r = R, w = 0.02) => { g.push().move(0, cy, 0).rotZ(rz).rotX(rx); if (g.lod) g.lathe([[r, -w], [r, w]], { seg: n }); else g.lathe([[r - w, -w], [r + w, 0], [r - w, w], [r - w, -w]], { seg: n }); if (g.lod) g.lathe([[r, w], [r, -w]], { seg: n }); g.pop(); };
  hoop(Math.PI / 2, 0); hoop(Math.PI / 2, Math.PI / 2); hoop(0, 0.5, R * 0.95, 0.035); hoop(0, 0.1, R * 0.9);
  g.cyl(0, 1.2, 0, 0.04, 0.03, 0.15, 6);
  g.push().move(0, cy, 0).rotZ(0.5); g.cyl(0, -R - 0.15, 0, 0.015, 0.015, R * 2 + 0.3, 4); g.pop();
  g.mat('gilt').tint(0.8).ball(0, cy, 0, 0.1, 8); g.tint(1);
}
function noticeBoard(g) {
  for (const s of [-0.8, 0.8]) plank(g, s - 0.06, -0.1, -0.06, s + 0.06, 2.3, 0.06);
  g.mat('oak').box(-0.78, 0.9, -0.03, 0.78, 2.0, 0.03);
  g.mat('slate'); g.quad([-1.0, 2.15, 0.35], [1.0, 2.15, 0.35], [1.0, 2.45, 0], [-1.0, 2.45, 0]); g.quad([1.0, 2.15, -0.35], [-1.0, 2.15, -0.35], [-1.0, 2.45, 0], [1.0, 2.45, 0]);
  g.mat('timber'); g.quad([1.0, 2.13, 0.35], [-1.0, 2.13, 0.35], [-1.0, 2.42, 0], [1.0, 2.42, 0]); g.quad([-1.0, 2.13, -0.35], [1.0, 2.13, -0.35], [1.0, 2.42, 0], [-1.0, 2.42, 0]);
  if (!g.lod) for (let i = 0; i < 9; i++) { const x = -0.6 + (i % 5) * 0.3 + (hash(i, 1) - 0.5) * 0.1, y = 1.15 + Math.floor(i / 5) * 0.45 + hash(i, 2) * 0.1; g.push().move(x, y, 0.035 + i * 0.001).rotZ((hash(i, 3) - 0.5) * 0.3); paint(g, [0.75, 0.68, 0.52], 0.8 + hash(i, 4) * 0.3); g.rect(-0.11, -0.15, 0.11, 0.15, 0); g.pop(); }
  g.tint(1);
}
function mounting(g) { // mounting block
  g.mat('$trim').damp(0.3);
  for (let i = 0; i < 3; i++) stone(g, -0.6, -0.05, -0.6, 0.6, 0.22 * (i + 1), 0.6 - i * 0.38, 0.03);
  g.damp(0);
}
function anvil(g) {
  g.mat('timber').cyl(0, -0.05, 0, 0.3, 0.27, 0.55, 8);
  g.mat('iron'); g.taper(0, 0, 0.5, 0.68, 0.4, 0.3, 0.22, 0.14); g.box(-0.3, 0.68, -0.1, 0.25, 0.82, 0.1);
  g.push().move(0.25, 0.76, 0).rotZ(-Math.PI / 2); g.cone(0, 0, 0, 0.07, 0.3, 6); g.pop();
}
function grindstone(g) {
  for (const s of [-0.2, 0.2]) { plank(g, -0.6, 0.5, s - 0.04, 0.6, 0.6, s + 0.04); for (const x of [-0.5, 0.5]) plank(g, x - 0.04, 0, s - 0.04, x + 0.04, 0.5, s + 0.04); }
  g.push().move(0, 0.75, 0).rotX(Math.PI / 2); g.mat('carved').cyl(0, -0.07, 0, 0.4, 0.4, 0.14, g.L(16, 10, 6), { bottom: true }); g.mat('iron').cyl(0, -0.35, 0, 0.02, 0.02, 0.7, 4); g.pop();
}
function yewTree(g) { // small clipped yew in the ground
  wood(g, [0, -0.1, 0], [0, 0.8, 0], 0.22, 0.22, { open: true });
  topiary(g, 0, 0.25, 0, 3.2, 11, G.yew, 0.95);
}
function lollipop(g) { // clipped standard
  wood(g, [0, -0.1, 0], [0, 1.3, 0], 0.09, 0.09, { open: true });
  mass(g, 0, 1.65, 0, 0.55, 0.55, 0.55, G.box, 17, { lo: -1, mat: 'hedge', amp: 0.07, n: 22 });
}

function stall(g, v) { // market stall with a striped awning
  const hw = 1.5, hd = 0.9;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) plank(g, sx * hw - 0.06, -0.1, sz * hd - 0.06, sx * hw + 0.06, sz > 0 ? 2.2 : 2.8, sz * hd + 0.06);
  plank(g, -hw - 0.1, 0.85, 0.2, hw + 0.1, 0.92, hd + 0.15, 'oak');
  g.mat('timber').box(-hw, 0.1, hd - 0.05, hw, 0.85, hd, 'y');
  plank(g, -hw, 0.5, -hd, hw, 0.55, -hd + 0.5);
  plank(g, -hw - 0.15, 2.12, hd - 0.04, hw + 0.15, 2.2, hd + 0.04); plank(g, -hw - 0.15, 2.72, -hd - 0.04, hw + 0.15, 2.8, -hd + 0.04);
  const n = g.lod > 1 ? 2 : 8, c1 = HOUSE[v % 4], W = hw + 0.25;
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-W, W, i / n), x1 = lerp(-W, W, (i + 1) / n);
    paint(g, i % 2 ? COL.canvas : c1, 0.95);
    const A = [x0, 2.86, -hd - 0.15], B = [x1, 2.86, -hd - 0.15], C = [x1, 2.22, hd + 0.35], D = [x0, 2.22, hd + 0.35];
    const sag = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.06, (p[2] + q[2]) / 2];
    if (g.lod === 0) { const m0 = sag(A, D), m1 = sag(B, C); quad2(g, D, C, m1, m0); quad2(g, m0, m1, B, A); tri2(g, D, [x0 + (x1 - x0) / 2, 2.0, hd + 0.35], C); }
    else quad2(g, D, C, B, A);
  }
  g.tint(1);
  if (g.lod < 2) {
    for (let i = 0; i < 4; i++) {
      const x = -1.05 + i * 0.7;
      g.mat('timber').box(x - 0.28, 0.92, 0.4, x + 0.28, 1.05, 0.85, 'y');
      const c = [[0.5, 0.12, 0.06], [0.3, 0.35, 0.1], [0.6, 0.35, 0.08], [0.45, 0.36, 0.22]][(i + v) % 4];
      paint(g, c); lump(g, x, 1.05, 0.62, 0.25, 0.12, 0.2, i + v, { nu: 7, nv: 3, lo: 0, amp: 0.25 }); g.tint(1);
    }
    crate(g, -0.8, 0.55, -0.65, 0.6, 0.4, 0.4); sack(g, 0.7, 0.55, -0.65, 0.9, 3, true);
  }
}
function fence(g) { // 3 m post and rail
  for (const x of [-1.5, 0, 1.5]) { plank(g, x - 0.06, -0.2, -0.06, x + 0.06, 1.15, 0.06); if (!g.lod) g.mat('timber').taper(x, 0, 1.15, 1.22, 0.12, 0.12, 0, 0); }
  for (const y of [0.45, 0.95]) plank(g, -1.5, y, 0.06, 1.5, y + 0.1, 0.11);
}
function butt(g) { // earth and timber backstop for archery, 4 m
  g.mat(M('lawn'));
  g.grid(g.L(8, 4, 2), g.L(5, 3, 2), (u, v) => { const x = lerp(-2.6, 2.6, u), e = Math.sin(Math.min(1, Math.min(u, 1 - u) * 4) * Math.PI / 2); const z = lerp(0, -2.4, v), y = (v < 0.2 ? lerp(2.3, 2.4, v * 5) : lerp(2.4, -0.1, (v - 0.2) / 0.8)) * (0.3 + 0.7 * e); return [x, y, z * (0.5 + 0.5 * e)]; });
  g.mat('timber_h').box(-2.2, -0.1, -0.1, 2.2, 2.3, 0.05, 'y');
  for (const s of [-1, 1]) { g.mat(M('lawn')); triN(g, [s * 2.2, -0.1, 0], [s * 2.2, 2.3, 0], [s * 2.2, -0.1, -2.4], [s, 0, 0]); }
  if (g.lod < 2) for (const x of [-2.2, -0.75, 0.75, 2.2]) plank(g, x - 0.09, -0.2, 0, x + 0.09, 2.5, 0.18);
  if (g.lod === 0) for (let i = 0; i < 3; i++) { paint(g, COL.straw, 0.9 + i * 0.08); stone(g, -2 + i * 1.35, 0, 0.18, -0.75 + i * 1.35, 0.5, 0.7, 0.06); }
  g.tint(1);
}
function tilt(g) { // tilt barrier 6 m
  for (const x of [-3, 0, 3]) plank(g, x - 0.08, -0.2, -0.08, x + 0.08, 1.5, 0.08);
  plank(g, -3.1, 1.4, -0.07, 3.1, 1.52, 0.07);
  g.mat('timber').box(-3, 0.2, -0.03, 3, 1.4, 0.03, 'yY');
  const n = g.lod ? 2 : 8;
  for (let i = 0; i < n; i++) { paint(g, i % 2 ? COL.canvas : COL.red, 0.85); const x0 = -3 + (6 / n) * i, x1 = x0 + 6 / n; g.rect(x0, 0.7, x1, 1.38, 0.04); g.rect(x0, 0.7, x1, 1.38, -0.04, true); }
  g.tint(1);
}
function millstone(g) {
  g.push().move(0, 0.75, 0).rotX(Math.PI / 2 - 0.25);
  g.mat('carved').tint(0.85).lathe([[0.15, -0.12], [0.8, -0.12], [0.8, 0.12], [0.15, 0.12], [0.15, -0.12]], { seg: g.L(18, 10, 8) });
  g.tint(1); g.pop();
}
function logs(g) {
  for (const [x, y] of [[-0.45, 0.2], [0, 0.2], [0.45, 0.2], [-0.22, 0.55], [0.22, 0.55], [0, 0.9]]) {
    g.push().move(x, y, (hash(x, y) - 0.5) * 0.4).rotX(Math.PI / 2);
    g.mat('timber').tint(0.75).cyl(0, -1.4, 0, 0.21, 0.2, 2.8, g.L(7, 5, 4), { top: false });
    g.mat('oak').tint(1.2, 1.15, 1.05); discUp(g, 0, 1.4, 0, 0.2, g.L(7, 5, 4)); g.lathe([[0, -1.4], [0.21, -1.4]], { seg: g.L(7, 5, 4) });
    g.pop();
  }
  g.tint(1);
}

// ---------------------------------------------------------------- registry
// size: r or [hx,hz]; h: height; seats: [[x,z,yaw]]; off: [ox,oz] footprint centre offset
export const PROPS = {
  bench: { g: benchStone, s: [1.0, 0.3], h: 0.46, seats: [[-0.5, 0], [0.5, 0]] },
  settle: { g: benchBack, s: [1.2, 0.35], h: 1.0, col: 0.9, seats: [[-0.5, 0.05], [0.5, 0.05]] },
  wbench: { g: benchWood, s: [1.0, 0.25], h: 0.46, seats: [[-0.5, 0], [0.5, 0]] },
  planter: { g: (g) => planterBox(g, 0), s: [0.95, 0.45], h: 1.1, col: 0.6 },
  fplanter: { g: (g) => planterBox(g, 1), s: [0.95, 0.45], h: 1.0, col: 0.6 },
  urn: { g: (g) => urn(g, 0), r: 0.5, h: 2.6, col: 1.2 },
  urn2: { g: (g) => urn(g, 1), r: 0.5, h: 1.8, col: 1.2 },
  urn3: { g: (g) => urn(g, 2), r: 0.5, h: 1.6, col: 1.2 },
  plinth: { g: plinth, s: [0.8, 0.8], h: 4.2, col: 3.5, big: true },
  bollard: { g: bollard, r: 0.2, h: 1.0 },
  lamp: { g: lampBase, r: 0.38, h: 3.5, col: 3, cr: 0.28, light: [0, 3.1, 0] },
  crook: { g: crookLamp, r: 0.3, h: 3.5, col: 3, cr: 0.2, light: [0, 2.6, 0.75] },
  bowl: { g: fireBowl, r: 0.85, h: 2.2, col: 1.8, cr: 0.6 },
  barrel: { g: (g) => barrel(g), r: 0.32, h: 0.95, small: true },
  barrels: { g: barrels, r: 0.95, h: 1.0, cr: 0.75 },
  crate: { g: (g) => crate(g, 0, 0, 0, 0.9, 0.8, 0.8), s: [0.45, 0.4], h: 0.8, small: true },
  crates: { g: crates, s: [1.3, 0.65], h: 1.4 },
  sacks: { g: sacks, s: [0.95, 0.55], off: [0, 0.25], h: 0.7 },
  bucket: { g: (g) => bucket(g, 0, 0, 0, 1.2), r: 0.22, h: 0.4, small: true, nocol: true },
  woodpile: { g: woodpile, s: [1.25, 0.42], h: 1.4 },
  chop: { g: chopping, r: 0.5, h: 0.6, cr: 0.3 },
  trough: { g: trough, s: [1.2, 0.42], h: 0.7 },
  cart: { g: (g) => cart(g, 0), s: [1.1, 2.1], off: [0, 0.8], h: 2.0, big: true },
  cart2: { g: (g) => cart(g, 1), s: [1.1, 2.1], off: [0, 0.8], h: 1.8, big: true },
  cart3: { g: (g) => cart(g, 2), s: [1.1, 2.1], off: [0, 0.8], h: 1.5, big: true },
  barrow: { g: barrow, s: [0.4, 0.9], h: 0.8 },
  hay: { g: hay, s: [1.0, 0.65], off: [0.45, 0.3], h: 0.9 },
  hitch: { g: hitch, s: [1.6, 0.2], h: 1.2 },
  table: { g: table, s: [1.2, 0.9], h: 0.8, seats: [[-0.5, 0.75, Math.PI], [0.5, 0.75, Math.PI], [-0.5, -0.75, 0], [0.5, -0.75, 0]] },
  cauldron: { g: cauldron, r: 0.9, h: 2.0, cr: 0.6 },
  quintain: { g: quintain, r: 1.5, h: 2.9, cr: 0.5, big: true },
  dummy: { g: (g) => dummy(g, 0), r: 0.65, h: 2.0, cr: 0.3 },
  dummy2: { g: (g) => dummy(g, 1), r: 0.65, h: 2.0, cr: 0.3 },
  target: { g: target, s: [0.75, 0.7], off: [0, -0.4], h: 2.1 },
  rack: { g: rack, s: [1.15, 0.45], h: 2.4, col: 1.6 },
  standard: { g: standard, r: 0.45, h: 5.3, col: 3, cr: 0.3 },
  pell: { g: pell, r: 0.2, h: 1.8 },
  pots: { g: pots, r: 0.75, h: 1.0, cr: 0.5 },
  pot: { g: (g) => pot(g, 0, 0, 0, 1.6, 'lavender', 9), r: 0.4, h: 1.1, col: 0.6 },
  potting: { g: potting, s: [1.15, 0.4], h: 1.7 },
  coldframe: { g: coldFrame, s: [1.1, 0.65], h: 1.0, col: 0.7 },
  obelisk: { g: obelisk, r: 0.5, h: 2.2, cr: 0.35 },
  birdbath: { g: birdbath, r: 0.5, h: 1.05, cr: 0.35 },
  skep: { g: skep, r: 0.45, h: 1.0 },
  lectern: { g: lectern, r: 0.4, h: 1.2 },
  telescope: { g: telescope, r: 0.5, h: 1.8, cr: 0.3 },
  armillary: { g: armillary, r: 0.65, h: 2.5, cr: 0.5 },
  board: { g: noticeBoard, s: [1.0, 0.35], h: 2.4 },
  mounting: { g: mounting, s: [0.6, 0.6], h: 0.66 },
  anvil: { g: anvil, r: 0.45, h: 0.85, cr: 0.3 },
  grind: { g: grindstone, s: [0.6, 0.3], h: 1.15 },
  yew: { g: yewTree, r: 0.9, h: 3.5, cr: 0.5, green: true },
  shrub: { g: (g) => shrub(g, 0, 0, 0, 0.6, 1.0, 21, G.box), r: 0.6, h: 1.0, nocol: true, green: true },
  shrub2: { g: (g) => shrub(g, 0, 0, 0, 0.45, 0.75, 22, G.leaf), r: 0.45, h: 0.8, nocol: true, green: true },
  bush: { g: (g) => { mass(g, 0, 0.7, 0, 1.0, 0.85, 0.9, G.dark, 31, { n: 26 }); mass(g, 0.7, 0.45, 0.3, 0.6, 0.55, 0.6, G.leaf, 32, { n: 12 }); }, r: 1.1, h: 1.5, cr: 0.8, green: true },
  lolly: { g: lollipop, r: 0.55, h: 2.2, cr: 0.2, green: true },
  tree: { g: (g) => tree(g, 6.5, 3, [0.1, 0.16, 0.045]), r: 1.2, h: 6.5, cr: 0.3, big: true, green: true },
  tree2: { g: (g) => tree(g, 5.2, 8, [0.12, 0.18, 0.05], G.white), r: 1.0, h: 5.2, cr: 0.25, big: true, green: true },
  stall: { g: (g) => stall(g, 0), s: [1.7, 1.1], h: 2.9, big: true },
  stall2: { g: (g) => stall(g, 2), s: [1.7, 1.1], h: 2.9, big: true },
  fence: { g: fence, s: [1.5, 0.12], h: 1.2 },
  butt: { g: butt, s: [2.6, 1.5], off: [0, -0.85], h: 2.5, big: true },
  tilt: { g: tilt, s: [3.1, 0.12], h: 1.5 },
  millstone: { g: millstone, s: [0.8, 0.35], h: 1.5 },
  logs: { g: logs, s: [0.7, 1.5], h: 1.1 },
};
for (const k of HERBS) PROPS['h_' + k] = { g: (g) => herb(g, k, 0, 0, 0, k.length * 3.1), r: 0.3, h: 0.5, nocol: true, plant: true };

export function defProp(C, name) {
  const P = PROPS[name]; if (!P) throw new Error('no prop ' + name);
  const o = P.plant ? { dist: [28, 90], shadow: false } : P.green && P.big ? { dist: [70, 180, 500], shadowDist: 90 } : P.green ? { dist: [40, 110, 240], shadowDist: 50 } : P.small ? { dist: [30, 90], shadowDist: 30 } : P.big || P.h > 2.5 ? { dist: [45, 140, 450], shadowDist: 90 } : { dist: [35, 110, 260], shadowDist: 50 };
  return C.def('ct_' + name, (g) => { P.g(g); g.reset(); }, o);
}
