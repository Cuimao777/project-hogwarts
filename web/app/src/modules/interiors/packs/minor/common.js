// Shared materials, palettes, modelling helpers and interaction glue for the `minor` pack.
import { Geo, TAU, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, hashString, scaleProf, PROFILES, defineMat, W_CASTLE, opening, shift, archPts, archHalf, archFn, offset2 } from '../../lib.js';

export { Geo, TAU, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, hashString, scaleProf, PROFILES, W_CASTLE, opening, shift, archPts, archHalf, archFn, offset2 };
export const PI = Math.PI, HP = Math.PI / 2;

// ------------------------------------------------------------------ materials
const M = defineMat;
// metals: reduced metalness keeps them readable in dim rooms when the pattern shader is absent
M('minor_gold', 'metal', [0.95, 0.68, 0.3], { rough: 0.3, metal: 0.85, size: 1.2, bump: 0.08 });
M('minor_silver', 'metal', [0.86, 0.87, 0.88], { rough: 0.28, metal: 0.85, size: 0.5, bump: 0.25 });
M('minor_gilt', 'metal', [0.74, 0.53, 0.24], { rough: 0.4, metal: 0.85, size: 0.6, bump: 0.4 });
M('minor_oldgilt', 'metal', [0.6, 0.41, 0.17], { rough: 0.42, metal: 0.85, size: 0.6, bump: 0.5 });
M('minor_inlay', 'metal', [0.4, 0.29, 0.14], { rough: 0.5, metal: 0.8, size: 0.6, bump: 0.3 });
M('minor_brass', 'metal', [0.66, 0.47, 0.22], { rough: 0.38, metal: 0.85, size: 0.6, bump: 0.4 });
M('minor_bronze', 'metal', [0.5, 0.33, 0.18], { rough: 0.42, metal: 0.85, size: 0.6, bump: 0.4 });
M('minor_copper', 'metal', [0.66, 0.34, 0.21], { rough: 0.38, metal: 0.85, size: 0.6, bump: 0.4 });
M('minor_steel', 'metal', [0.55, 0.56, 0.58], { rough: 0.34, metal: 0.85, size: 0.6, bump: 0.4 });
M('minor_pewter', 'metal', [0.36, 0.36, 0.35], { rough: 0.5, metal: 0.8, size: 0.5, bump: 0.5 });
M('minor_iron', 'metal', [0.09, 0.085, 0.08], { rough: 0.55, metal: 0.6, size: 0.8, bump: 0.6 });
M('minor_rust', 'metal', [0.12, 0.08, 0.058], { rough: 0.7, metal: 0.5, size: 0.8, bump: 0.7 });
M('minor_chrome', null, [0.7, 0.71, 0.72], { rough: 0.2, metal: 0.9 });
// woods
const Wd = (n, c, r = 0.45, o = {}) => M(n, 'wood', c, { rough: r, wood: true, macro: 0.35, ...o });
Wd('minor_walnut', [0.085, 0.048, 0.028], 0.36);
Wd('minor_mahog', [0.075, 0.036, 0.024], 0.36);
Wd('minor_oak', [0.12, 0.074, 0.04], 0.5);
Wd('minor_oakd', [0.062, 0.038, 0.024], 0.5);
Wd('minor_ebony', [0.03, 0.025, 0.023], 0.32);
Wd('minor_honey', [0.22, 0.13, 0.06], 0.42);
Wd('minor_dustwood', [0.12, 0.1, 0.08], 0.85, { macro: 0.8 });
Wd('minor_timber', [0.075, 0.05, 0.033], 0.75, { macro: 0.6, size: 2.2 });
Wd('minor_greenwood', [0.035, 0.06, 0.045], 0.45);
Wd('minor_redwood', [0.13, 0.025, 0.02], 0.4);
M('minor_carvewood', 'carving', [0.09, 0.052, 0.03], { rough: 0.45, size: 0.5, bump: 0.7 });
M('minor_carvegilt', 'carving', [0.7, 0.5, 0.22], { rough: 0.42, metal: 0.8, size: 0.45, bump: 0.8 });
M('minor_panel', 'panel', [0.075, 0.045, 0.027], { rough: 0.45, macro: 0.3 });
// stone
M('minor_stone', 'ashlar', [0.2, 0.175, 0.145], { rough: 0.85, macro: 1, size: 3.6 });
M('minor_trim', 'trim', [0.27, 0.24, 0.2], { rough: 0.75, macro: 0.6, bump: 0.6 });
M('minor_vault', 'ashlar', [0.2, 0.18, 0.155], { rough: 0.9, macro: 1, size: 2.4, bump: 0.7 });
M('minor_carve', 'carving', [0.24, 0.21, 0.175], { rough: 0.8, macro: 0.6, size: 0.6 });
M('minor_wstone', 'ashlar', [0.21, 0.16, 0.115], { rough: 0.85, macro: 1, size: 3.2 });
M('minor_wtrim', 'trim', [0.27, 0.205, 0.145], { rough: 0.75, macro: 0.6, bump: 0.6 });
M('minor_wcarve', 'carving', [0.25, 0.19, 0.135], { rough: 0.8, macro: 0.6, size: 0.55 });
M('minor_gstone', 'ashlar', [0.15, 0.145, 0.138], { rough: 0.85, macro: 1, size: 3.8 });
M('minor_gtrim', 'trim', [0.21, 0.2, 0.188], { rough: 0.75, macro: 0.6, bump: 0.6 });
M('minor_gvault', 'ashlar', [0.15, 0.145, 0.14], { rough: 0.9, macro: 1, size: 2.6, bump: 0.7 });
M('minor_dstone', 'bigashlar', [0.12, 0.115, 0.108], { rough: 0.85, macro: 1, size: 4.6 });
M('minor_dtrim', 'trim', [0.15, 0.143, 0.133], { rough: 0.8, macro: 0.8, bump: 0.7 });
M('minor_dvault', 'ashlar', [0.12, 0.116, 0.11], { rough: 0.9, macro: 1, size: 2.6 });
M('minor_rubble', 'rubble', [0.15, 0.135, 0.118], { rough: 0.9, macro: 1 });
M('minor_sculpt', 'trim', [0.26, 0.24, 0.21], { rough: 0.7, macro: 0.6, size: 1.0, bump: 0.3 });
// floors
M('minor_parquet', 'parquet', [0.085, 0.055, 0.036], { rough: 0.34, macro: 0.7 });
M('minor_flags', 'flags', [0.17, 0.155, 0.135], { rough: 0.55, macro: 1, size: 4.2 });
M('minor_wflags', 'flags', [0.16, 0.13, 0.1], { rough: 0.6, macro: 1, size: 4 });
M('minor_dflags', 'flags', [0.1, 0.097, 0.092], { rough: 0.62, macro: 1, size: 5 });
M('minor_boards', 'planks', [0.11, 0.07, 0.042], { rough: 0.6, macro: 0.8, wood: true });
M('minor_dboards', 'planks', [0.07, 0.047, 0.031], { rough: 0.62, macro: 0.8, wood: true });
M('minor_dustboards', 'planks', [0.12, 0.105, 0.09], { rough: 0.85, macro: 1, wood: true });
M('minor_checker', 'checker', [0.3, 0.28, 0.25], { mode: 'checker', color2: [0.06, 0.058, 0.058], rough: 0.32, macro: 0.5, size: 1.8 });
M('minor_marble', 'marble', [0.34, 0.32, 0.29], { mode: 'marble', color2: [0.24, 0.23, 0.22], rough: 0.3 });
M('minor_marbled', 'marble', [0.035, 0.036, 0.04], { mode: 'marble', color2: [0.22, 0.2, 0.17], rough: 0.28 });
M('minor_marbler', 'marble', [0.13, 0.04, 0.03], { mode: 'marble', color2: [0.36, 0.28, 0.22], rough: 0.28 });
M('minor_marbleg', 'marble', [0.03, 0.065, 0.05], { mode: 'marble', color2: [0.2, 0.26, 0.22], rough: 0.28 });
// plaster & wall coverings
M('minor_plaster', 'plaster', [0.3, 0.27, 0.22], { rough: 0.92, macro: 0.8 });
M('minor_ochre', 'plaster', [0.3, 0.22, 0.13], { rough: 0.92, macro: 0.9 });
M('minor_sage', 'plaster', [0.17, 0.2, 0.16], { rough: 0.92, macro: 0.8 });
M('minor_dingy', 'plaster', [0.17, 0.155, 0.12], { rough: 0.95, macro: 1.3 });
M('minor_oldplaster', 'plaster', [0.2, 0.195, 0.185], { rough: 0.95, macro: 1.3 });
M('minor_navy', 'plaster', [0.025, 0.035, 0.075], { rough: 0.85, macro: 0.7 });
M('minor_oxblood', 'plaster', [0.12, 0.035, 0.028], { rough: 0.85, macro: 0.7 });
M('minor_wallred', 'damask', [0.15, 0.03, 0.026], { rough: 0.8, sheen: 0.3, size: 1.0, macro: 0.5 });
M('minor_wallgreen', 'damask', [0.026, 0.044, 0.034], { rough: 0.8, sheen: 0.3, size: 1.0, macro: 0.5 });
M('minor_wallslate', 'damask', [0.026, 0.032, 0.052], { rough: 0.9, sheen: 0.1, size: 1.3, macro: 0.5 });
M('minor_wallblue', 'damask', [0.03, 0.04, 0.078], { rough: 0.8, sheen: 0.3, size: 1.0, macro: 0.5 });
// textiles
M('minor_velvet', 'cloth', [0.6, 0.6, 0.6], { rough: 0.85, sheen: 0.5, size: 0.3 });
M('minor_uphol', 'cloth', [0.42, 0.42, 0.42], { rough: 0.95, sheen: 0.15, size: 0.3, spec: 0.2 });
M('minor_hide', 'leather', [0.45, 0.42, 0.4], { rough: 0.6, size: 0.5 });
M('minor_cloth', 'cloth', [0.7, 0.7, 0.7], { rough: 0.9, sheen: 0.4, size: 0.5 });
M('minor_brocade', 'damask', [0.6, 0.6, 0.6], { rough: 0.7, sheen: 0.6, size: 0.5 });
M('minor_fringe', 'straw', [0.45, 0.32, 0.14], { rough: 0.7, size: 0.25, sheen: 0.5 });
M('minor_sheet', 'cloth', [0.24, 0.225, 0.2], { rough: 0.95, sheen: 0.25, size: 0.8, macro: 1 });
M('minor_baize', 'cloth', [0.03, 0.08, 0.05], { rough: 0.9, sheen: 0.4 });
M('minor_straw', 'straw', [0.26, 0.19, 0.095], { rough: 0.9, macro: 1 });
M('minor_strawbed', 'straw', [0.26, 0.19, 0.095], { rough: 0.9, macro: 1 });
M('minor_stalk', null, [0.3, 0.22, 0.11], { rough: 0.8, spec: 0.3 });
M('minor_fur', 'straw', [0.16, 0.12, 0.09], { rough: 0.95, size: 0.35, sheen: 0.5 });
M('minor_leather', 'leather', [0.6, 0.56, 0.52], { rough: 0.5, size: 0.5 });
M('minor_cork', 'bark', [0.26, 0.17, 0.1], { rough: 0.9, size: 0.3, bump: 0.5 });
// misc
M('minor_wax', null, [0.5, 0.43, 0.31], { rough: 0.5, trans: 0.4 });
M('minor_bone', 'trim', [0.3, 0.26, 0.19], { rough: 0.75, size: 0.5, bump: 0.6, macro: 0.8 });
M('minor_enamel', null, [0.7, 0.7, 0.7], { rough: 0.25 });
M('minor_plastic', null, [0.7, 0.7, 0.7], { rough: 0.4 });
M('minor_matte', 'trim', [0.7, 0.7, 0.7], { rough: 0.85, size: 0.6, bump: 0.3 });
M('minor_parch', 'plaster', [0.45, 0.37, 0.25], { rough: 0.85, size: 0.8, bump: 0.3 });
M('minor_paper', 'paper', [0.62, 0.57, 0.48], { rough: 0.85 });
M('minor_oldbooks', 'books', [0.6, 0.55, 0.5], { rough: 0.6 });
M('minor_slate', 'trim', [0.035, 0.042, 0.04], { rough: 0.8, size: 1.5 });
M('minor_chalk', null, [0.5, 0.5, 0.47], { rough: 0.95 });
M('minor_ink', null, [0.03, 0.022, 0.018], { rough: 0.8 });
M('minor_ash', 'plaster', [0.16, 0.155, 0.15], { rough: 1, size: 0.6 });
M('minor_puddle', null, [0.012, 0.013, 0.014], { rough: 0.08, spec: 0.5 });
M('minor_leaf', 'leaves', [0.06, 0.09, 0.03], { rough: 0.6, trans: 0.3, size: 0.6 });
M('minor_vine', 'bark', [0.05, 0.06, 0.035], { rough: 0.7, size: 0.6 });
// light & glass
M('minor_glass', null, [0.05, 0.06, 0.06], { mode: 'glassT', rough: 0.05, opacity: 0.015, cls: 'transparent' });
M('minor_glassedge', null, [0.1, 0.16, 0.15], { mode: 'glassT', rough: 0.05, opacity: 0.12, cls: 'transparent' });
M('minor_lamp', null, [0.4, 0.3, 0.2], { mode: 'glow', emit: 1.6, grouped: 1, floorGlow: 0.5, rough: 0.3 });
M('minor_lamplow', null, [0.3, 0.22, 0.15], { mode: 'glow', emit: 0.6, grouped: 1, floorGlow: 0.5, rough: 0.4 });
M('minor_glow', null, [0.1, 0.1, 0.1], { mode: 'glow', emit: 1.6 });
M('minor_dim', null, [0.15, 0.15, 0.15], { mode: 'glow', emit: 0.35, rough: 0.6 });
M('minor_gem', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.08, emit: 0.35, spec: 0.9 });
M('minor_coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.4, size: 0.6, rough: 0.9 });
M('minor_stars', null, [0.012, 0.015, 0.028], { mode: 'stars', emit: 0.22 });
M('minor_swirl', null, [0.1, 0.1, 0.1], { mode: 'swirl', emit: 0.8, rough: 0.1 });
// shader-driven (fallback looks)
M('minor_mirror', null, [0.6, 0.62, 0.66], { mode: 'mirror', rough: 0.05, metal: 1 });
M('minor_abyss', null, [0, 0, 0], { rough: 1, spec: 0 });
M('minor_screen', null, [0.02, 0.025, 0.03], { mode: 'glow', emit: 0.5, rough: 0.1 });
M('minor_runner', 'damask', [0.2, 0.035, 0.03], { rough: 0.95, sheen: 0.3, size: 1.0, bump: 0.3 });
M('minor_runner2', 'damask', [0.05, 0.06, 0.11], { rough: 0.95, sheen: 0.3, size: 1.0, bump: 0.3 });
M('minor_runner3', 'damask', [0.05, 0.09, 0.06], { rough: 0.95, sheen: 0.3, size: 1.0, bump: 0.3 });
M('minor_rug', 'rug', [0.8, 0.75, 0.7], { rough: 0.95, sheen: 0.3, fit: true });
M('minor_rug2', 'rug', [0.6, 0.7, 0.8], { rough: 0.95, sheen: 0.3, fit: true });
M('minor_rug3', 'rug', [0.75, 0.8, 0.65], { rough: 0.95, sheen: 0.3, fit: true });

// ------------------------------------------------------------------ palettes
export const AMBER = [1.0, 0.62, 0.32], CANDLE = [1.0, 0.62, 0.32], TORCH = [1.0, 0.55, 0.25], FIRE = [1.0, 0.48, 0.2];
export const LAMPC = [1.0, 0.72, 0.45], MOON = [0.45, 0.6, 1.0], GHOSTC = [0.55, 0.75, 1.0];
export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// tints over 0.6-base cloth
export const HOUSES = [
  { id: 'gryffindor', cloth: [0.36, 0.04, 0.03], charge: [0.75, 0.5, 0.14], metal: 'minor_gold', gem: [0.9, 0.08, 0.06] },
  { id: 'slytherin', cloth: [0.04, 0.17, 0.08], charge: [0.6, 0.62, 0.62], metal: 'minor_silver', gem: [0.08, 0.7, 0.3] },
  { id: 'ravenclaw', cloth: [0.05, 0.09, 0.26], charge: [0.6, 0.36, 0.14], metal: 'minor_bronze', gem: [0.12, 0.3, 1.0] },
  { id: 'hufflepuff', cloth: [0.62, 0.4, 0.07], charge: [0.04, 0.035, 0.03], metal: 'minor_bronze', gem: [1.0, 0.6, 0.08] },
];
export const SPINES = [[0.32, 0.07, 0.05], [0.2, 0.105, 0.05], [0.08, 0.15, 0.09], [0.08, 0.1, 0.2], [0.38, 0.25, 0.12], [0.13, 0.085, 0.06], [0.36, 0.13, 0.06], [0.42, 0.36, 0.26], [0.18, 0.16, 0.09], [0.22, 0.07, 0.1], [0.1, 0.15, 0.15]];
export const OLDSPINES = [[0.16, 0.1, 0.07], [0.2, 0.08, 0.06], [0.1, 0.12, 0.09], [0.24, 0.17, 0.1], [0.12, 0.1, 0.09], [0.3, 0.24, 0.16], [0.12, 0.11, 0.14]];

// ------------------------------------------------------------------ cached stamps
const cache = new Map();
export function tpl(key, fn, lod = 0) {
  const k = key + ':' + lod; let g = cache.get(k);
  if (!g) { g = new Geo(512, { lod, rng: rng(key) }); fn(g, g.R); cache.set(k, g); }
  return g;
}
export function put(g, src, x, y, z, rot = 0, s = 1, tint) {
  if (g.dry) return g;
  g.push(m4.compose([x, y, z], rot, s)); g.stamp(src, tint || [1, 1, 1]); return g.pop();
}
export const stampAt = (g, key, fn, x, y, z, rot = 0, s = 1, tint) => (g.dry ? g : put(g, tpl(key, fn, g.lod), x, y, z, rot, s, tint));

// ------------------------------------------------------------------ primitives
export const zAxis = (g, x, y, z, fn, s = 1) => g.in(x, y, z, [HP, 0, 0], fn, s);
export const xAxis = (g, x, y, z, fn, s = 1) => g.in(x, y, z, [0, 0, -HP], fn, s);
export const ringV = (g, x, y, z, R, r, seg = 16, tseg = 4, yaw = 0) => g.in(x, y, z, [HP, yaw, 0], () => g.torus(0, 0, 0, R, r, seg, tseg));
export function discZ(g, x, y, z, r, seg = 20, dir = 1) {
  seg = g.seg(seg, 6);
  const c = g.vertex(x, y, z, 0, 0, dir, x, y);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; g.vertex(px, py, z, 0, 0, dir, px, py); }
  for (let i = 0; i < seg; i++) dir > 0 ? g.tri(c, c + 1 + i, c + 2 + i) : g.tri(c, c + 2 + i, c + 1 + i);
  return g;
}
export function annulusZ(g, x, y, r0, r1, z, seg = 32, a0 = 0, a1 = TAU) {
  const b = g.vcount;
  for (let i = 0; i <= seg; i++) { const a = lerp(a0, a1, i / seg), c = Math.cos(a), s = Math.sin(a); g.vertex(x + c * r0, y + s * r0, z, 0, 0, 1, c * r0, s * r0); g.vertex(x + c * r1, y + s * r1, z, 0, 0, 1, c * r1, s * r1); }
  for (let i = 0; i < seg; i++) { const k = b + i * 2; g.quadIdx(k, k + 1, k + 3, k + 2); }
  return g;
}
export function annulusY(g, x, y, z, r0, r1, seg = 40, a0 = 0, a1 = TAU, dir = 1) {
  const b = g.vcount;
  for (let i = 0; i <= seg; i++) { const a = lerp(a0, a1, i / seg), c = Math.cos(a), s = Math.sin(a); g.vertex(x + c * r0, y, z + s * r0, 0, dir, 0, x + c * r0, z + s * r0); g.vertex(x + c * r1, y, z + s * r1, 0, dir, 0, x + c * r1, z + s * r1); }
  for (let i = 0; i < seg; i++) { const k = b + i * 2; if (dir > 0) g.quadIdx(k, k + 2, k + 3, k + 1); else g.quadIdx(k, k + 1, k + 3, k + 2); }
  return g;
}
export const band = (g, x, y, z, r, w, t, seg = 28) => g.lathe([[r - t, -w / 2], [r, -w / 2], [r, w / 2], [r - t, w / 2], [r - t, -w / 2]], { x, y, z, seg, crease: 30 });
export function stroke(g, pts, w, z = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
    g.face([a[0] - nx, a[1] - ny, z], [b[0] - nx, b[1] - ny, z], [b[0] + nx, b[1] + ny, z], [a[0] + nx, a[1] + ny, z], [0, 0, 1]);
  }
  return g;
}
export const circ = (cx, cy, r, n = 20, a0 = 0, a1 = TAU, ry = r) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
export function starPts(n, r0, r1, ph = HP, cx = 0, cy = 0) { const o = []; for (let i = 0; i < n * 2; i++) { const a = ph + (i / (n * 2)) * TAU, r = i % 2 ? r0 : r1; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export function starZ(g, x, y, z, r, n = 5, k = 0.42, rot = HP) {
  const c = g.vertex(x, y, z, 0, 0, 1, 0, 0), m = n * 2;
  for (let i = 0; i < m; i++) { const a = rot + (i / m) * TAU, rr = i % 2 ? r * k : r; g.vertex(x + Math.cos(a) * rr, y + Math.sin(a) * rr, z, 0, 0, 1, 0, 0); }
  for (let i = 0; i < m; i++) g.tri(c, c + 1 + i, c + 1 + ((i + 1) % m));
  return g;
}
/** Faceted star with raised centre. */
export function starRelief(g, x, y, z, r, n = 5, k = 0.42, h = r * 0.25, rot = HP) {
  const P = starPts(n, r * k, r, rot, x, y), c = [x, y, z + h];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; g.face(c, [a[0], a[1], z], [b[0], b[1], z], null); }
  return g;
}
const unitBall = (seg) => { const rings = Math.max(3, Math.round(seg / 2)), p = []; for (let i = 0; i <= rings; i++) { const a = -HP + (PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a), Math.sin(a)]); } return p; };
export function ell(g, x, y, z, rx, ry, rz, seg = 10, rot = 0) { return g.in(x, y, z, rot, () => g.lathe(unitBall(g.seg(seg, 4)), { seg, smooth: true }), [rx, ry, rz]); }
/** Half ellipsoid dome on the XY plane facing +Z. */
export function boss(g, x, y, z, rx, ry = rx, rz = rx * 0.5, seg = 10) {
  const n = Math.max(2, Math.round(g.seg(seg, 4) / 4)), p = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * HP; p.push([i === n ? 0 : Math.cos(a), Math.sin(a)]); }
  return g.in(x, y, z, [HP, 0, 0], () => g.lathe(p, { seg, smooth: true }), [rx, rz, ry]);
}
export function limb(g, pts, r0, r1 = r0, seg = 6, n = 3, rf) {
  const path = n > 1 && pts.length > 2 ? smooth(pts, g.lod ? 1 : n) : pts;
  return g.tube(path, rf || ((t) => lerp(r0, r1, t)), { seg });
}
/** Ellipsoid spanning a..b. */
export function spindle(g, a, b, r, seg = 8, o = {}) {
  return g.along(a, b, (len) => {
    const k = o.k || 5, pk = o.peak ?? 0.5;
    const prof = curve(k, (t) => { const q = t < pk ? (t / pk) * 0.5 : 0.5 + ((t - pk) / (1 - pk)) * 0.5; return [t === 0 || t === 1 ? 0 : Math.pow(Math.sin(q * PI), o.pow || 0.7) * r, t * len]; });
    if (o.sx || o.sz) g.in(0, 0, 0, 0, () => g.lathe(prof, { seg, smooth: true }), [o.sx || 1, 1, o.sz || 1]); else g.lathe(prof, { seg, smooth: true });
  }, o.up);
}
const TURN = {
  bal: [[1.2, 0], [1.2, 0.08], [0.8, 0.12], [1.35, 0.3], [1.1, 0.42], [0.6, 0.7], [0.75, 0.82], [1.1, 0.86], [0.8, 0.9], [1, 1]],
  leg: [[0.75, 0], [0.95, 0.06], [0.7, 0.12], [1.25, 0.42], [0.75, 0.68], [1.05, 0.74], [0.8, 0.8], [1.05, 0.86], [1.05, 1]],
  slim: [[0.7, 0], [0.9, 0.04], [0.6, 0.1], [0.8, 0.5], [1.3, 0.62], [0.8, 0.7], [1.2, 0.76], [0.9, 0.8], [1.1, 1]],
  col: [[1.5, 0], [1.5, 0.05], [1.1, 0.08], [1.3, 0.11], [1, 0.15], [0.9, 0.88], [1.2, 0.91], [1.05, 0.94], [1.5, 1]],
  finial: [[1, 0], [0.6, 0.15], [1.1, 0.35], [1, 0.5], [0.4, 0.65], [0.5, 0.75], [0, 1]],
  knob: [[0.5, 0], [0.5, 0.3], [1, 0.6], [0.8, 0.9], [0, 1]],
  vase: [[1.3, 0], [1.3, 0.05], [0.7, 0.12], [1.4, 0.35], [1.2, 0.5], [0.55, 0.72], [0.6, 0.9], [1.2, 1]],
  drop: [[0, 0], [0.5, 0.25], [0.4, 0.35], [1, 0.5], [1.1, 0.65], [0.6, 0.85], [1, 1]],
};
export function turned(g, x, y, z, h, r, kind = 'bal', seg = 8) {
  const K = TURN[kind];
  const P = g.lod && kind !== 'finial' && kind !== 'drop' && kind !== 'knob' ? [[r, 0], [r, h]] : K.map(([a, b]) => [a * r, b * h]);
  return g.lathe(P, { x, y, z, seg });
}
export const finial = (g, x, y, z, h = 0.2, r = 0.04, seg = 8) => turned(g, x, y, z, h, r, 'finial', seg);
export const knob = (g, x, y, z, r = 0.02) => zAxis(g, x, y, z, () => turned(g, 0, 0, 0, r * 1.6, r, 'knob', 6));
/** Spiral scroll in local XY. */
export function scroll(g, x, y, z, r, th, a0 = 0, dir = 1, turns = 1.3, seg = 5) {
  const n = g.lod ? 6 : 12;
  return g.tube(curve(n, (t) => { const a = a0 + dir * t * turns * TAU, rr = r * (1 - t * 0.8); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z]; }), (t) => th * (1 - t * 0.55), { seg });
}
/** Acanthus-like leaf on the XY plane. */
export function leaf(g, x, y, z, a, len, w, lift = len * 0.2, n = 4) {
  const c = Math.cos(a), s = Math.sin(a);
  return g.surf(2, g.lod ? 2 : n, (u, v) => { const q = u * 2 - 1, ww = w * Math.sin(Math.min(1, v * 0.92 + 0.08) * PI) * (1 + 0.18 * Math.sin(v * 14)); return [x + c * len * v - s * q * ww, y + s * len * v + c * q * ww, z + lift * Math.sin(v * PI * 0.8) + (1 - Math.abs(q)) * w * 0.35 * (1 - v * 0.5)]; }, { facing: [0, 0, 1], ao: (u, v) => 0.6 + 0.4 * v });
}
export function rosette(g, x, y, z, r, n = 8) {
  for (let i = 0; i < n; i++) leaf(g, x, y, z, (i / n) * TAU, r, r * 0.32, r * 0.25, 3);
  boss(g, x, y, z + r * 0.1, r * 0.3, r * 0.3, r * 0.3, 8);
}
export function pinnacle(g, x, y, z, h, w) {
  g.blk(x, y, z, w, h * 0.42, w, w * 0.08, { skip: 'y' });
  g.blk(x, y + h * 0.4, z, w * 1.25, h * 0.05, w * 1.25, w * 0.06);
  g.lathe([[w * 0.7, 0], [w * 0.55, h * 0.05], [w * 0.1, h * 0.46], [w * 0.24, h * 0.49], [0, h * 0.58]], { x, y: y + h * 0.44, z, seg: 4, phase: PI / 4, flat: true });
  if (!g.lod) for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const a = PI / 4 + i * HP, t = 0.3 + k * 0.3, rr = w * 0.55 * (1 - t); g.ball(x + Math.cos(a) * rr, y + h * (0.49 + t * 0.41), z + Math.sin(a) * rr, w * 0.13, 4); }
}

// ------------------------------------------------------------------ joinery
/** Box with chamfered front edges only. */
export function fbox(g, x0, y0, z0, x1, y1, z1, b = 0.01, skip = '') {
  if (g.dry) return g;
  b = Math.min(b, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.6);
  const zc = z1 - b, s = 0.7071, horiz = g._isWood && x1 - x0 > y1 - y0;
  const uv = (x, y) => (horiz ? [y, x] : [x, y]);
  const F = (p, n) => g.face(p[0], p[1], p[2], p[3], n, p.map((q) => (Math.abs(n[2]) > 0.5 ? uv(q[0], q[1]) : Math.abs(n[0]) > 0.5 ? [q[2], q[1]] : [q[2], q[0]])));
  F([[x0 + b, y0 + b, z1], [x1 - b, y0 + b, z1], [x1 - b, y1 - b, z1], [x0 + b, y1 - b, z1]], [0, 0, 1]);
  const w0 = g._wear; g.wear(Math.min(1, w0 + 0.3));
  F([[x0, y0, zc], [x1, y0, zc], [x1 - b, y0 + b, z1], [x0 + b, y0 + b, z1]], [0, -s, s]);
  F([[x0 + b, y1 - b, z1], [x1 - b, y1 - b, z1], [x1, y1, zc], [x0, y1, zc]], [0, s, s]);
  F([[x0, y0, zc], [x0 + b, y0 + b, z1], [x0 + b, y1 - b, z1], [x0, y1, zc]], [-s, 0, s]);
  F([[x1 - b, y0 + b, z1], [x1, y0, zc], [x1, y1, zc], [x1 - b, y1 - b, z1]], [s, 0, s]);
  g.wear(w0);
  if (!skip.includes('x')) F([[x0, y0, z0], [x0, y0, zc], [x0, y1, zc], [x0, y1, z0]], [-1, 0, 0]);
  if (!skip.includes('X')) F([[x1, y0, zc], [x1, y0, z0], [x1, y1, z0], [x1, y1, zc]], [1, 0, 0]);
  if (!skip.includes('Y')) F([[x0, y1, zc], [x1, y1, zc], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]);
  if (!skip.includes('y')) F([[x0, y0, z0], [x1, y0, z0], [x1, y0, zc], [x0, y0, zc]], [0, -1, 0]);
  return g;
}
/** Raised fielded panel on a +Z face. */
export function panel(g, cx, cy, z, w, h, d = 0.02) {
  const m = Math.min(0.06, w * 0.18, h * 0.18);
  frameRect(g, cx - w / 2 + m * 0.5, cy - h / 2 + m * 0.5, cx + w / 2 - m * 0.5, cy + h / 2 - m * 0.5, z, m * 0.5, d);
  if (w > m * 4 && h > m * 4) fbox(g, cx - w / 2 + m * 1.3, cy - h / 2 + m * 1.3, z, cx + w / 2 - m * 1.3, cy + h / 2 - m * 1.3, z + d, Math.min(d, 0.02) * 0.9, 'xXyY');
}
/** Moulded rectangular frame around the inner rect in XY. */
export function frameRect(g, x0, y0, x1, y1, z, w = 0.05, d = 0.03, rich = false) {
  const pts = [[x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z], [x0, y0, z]];
  const P = rich ? [[-0.01, 0], [d * 0.5, 0], [d * 0.6, w * 0.1], [d * 0.35, w * 0.22], [d * 0.5, w * 0.4], [d, w * 0.7], [d * 0.9, w * 0.88], [d * 0.5, w], [-0.01, w]] : [[0, 0], [d, w * 0.35], [d * 0.7, w * 0.8], [0, w]];
  return g.sweep(pts, P, { side: [0, 0, 1], center: [-d, w / 2], loop: true, crease: 50 });
}
/** Moulding wrapping the front and sides of a box. */
export function wrapMould(g, x0, x1, z0, z1, y, prof, d, h, all = false) {
  const pts = all ? [[x0, z0], [x0, z1], [x1, z1], [x1, z0], [x0, z0]] : [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
  return g.mouldPath(pts, y, prof, d, h, { loop: all });
}
/** Chamfered timber between points. */
export function timber(g, a, b, w, h = w, o = {}) {
  if (g.dry) return g;
  return g.along(a, b, (len) => {
    const hw = w / 2, hh = h / 2, c = Math.min(o.c ?? Math.min(w, h) * 0.14, hw * 0.5, hh * 0.5);
    const P = [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]];
    let u = g.R() * 3; const v0 = g.R() * 3, w0 = g._wear;
    for (let i = 0; i < 8; i++) {
      const p = P[i], q = P[(i + 1) % 8], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l;
      g.wear(i % 2 ? Math.min(1, w0 + 0.4) : w0);
      const k = g.vertex(p[0], 0, p[1], nx, 0, nz, u, v0);
      g.vertex(p[0], len, p[1], nx, 0, nz, u, v0 + len); g.vertex(q[0], len, q[1], nx, 0, nz, u + l, v0 + len); g.vertex(q[0], 0, q[1], nx, 0, nz, u + l, v0);
      g.quadIdx(k, k + 1, k + 2, k + 3); u += l;
    }
    g.wear(w0);
    if (o.caps !== false) for (const [y, s] of [[0, -1], [len, 1]]) { const k = g.vcount; for (const p of P) g.vertex(p[0], y, p[1], 0, s, 0, p[0], p[1]); for (let i = 1; i < 7; i++) s > 0 ? g.tri(k, k + i + 1, k + i) : g.tri(k, k + i, k + i + 1); }
  }, o.up);
}
export function brace(g, path, w, h, side) {
  const a = w / 2, b = h / 2, c = Math.min(a, b) * 0.3;
  return g.sweep(path, [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]], { closed: true, side, crease: 30 });
}
/** Flat bar swept along a 2D path in XY. */
export function bar2(g, pts, w, d, z = 0) {
  return g.sweep(pts.map((p) => [p[0], p[1], z]), [[-d / 2, -w / 2], [d / 2, -w / 2], [d / 2, w / 2], [-d / 2, w / 2]], { closed: true, side: [0, 0, 1], crease: 30 });
}
export function topAt(pts, x) {
  let y = 0;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); }
  return y;
}
export function halfAt(pts, y) {
  let w = 0;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) w = Math.max(w, Math.abs(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])))); }
  return w;
}
/** Heater shield outline, centred, clockwise from bottom. */
export function shieldPts(w, h, n = 6) {
  const hw = w / 2, top = h / 2, bot = -h / 2, sh = top - h * 0.3;
  const L = qbez([0, bot], [-hw, -h * 0.3], [-hw, sh], n);
  const left = [...L, [-hw, top]];
  return [...left, ...left.slice(1).reverse().map((p) => [-p[0], p[1]])];
}
export function chain(g, a, b, link = 0.1, drop = 0) {
  if (g.dry) return g;
  const L = v3.dist(a, b) + drop * 0.8, n = Math.max(2, Math.round(L / (link * 0.78)));
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  if (g.lod > 0 || n > 70) return drop ? g.sag(a, b, drop, link * 0.2, 8, 4) : g.rod(a, b, link * 0.2, link * 0.2, 4, false);
  const mat = g.matName || 'minor_iron';
  const src = tpl('link_' + mat, (q) => { q.m(mat); const p = []; for (let i = 0; i <= 8; i++) { const t = (i / 8) * TAU, c = Math.cos(t), s = Math.sin(t); p.push([c * 0.3, s * 0.4 + Math.sign(s) * 0.18 * Math.min(1, Math.abs(s) * 3), 0]); } q.tube(p, 0.1, { seg: 3 }); });
  for (let i = 0; i < n; i++) g.along(at(i / n), at((i + 1) / n), (len) => put(g, src, 0, len / 2, 0, (i % 2) * HP, link, g.tint));
  return g;
}
export function blobPoly(r, rnd, n = 14, sx = 1, sz = 1, wob = 0.3) {
  const p1 = rnd() * 6, p2 = rnd() * 6, p3 = rnd() * 6, out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 + wob * (0.55 * Math.sin(a * 2 + p1) + 0.3 * Math.sin(a * 3 + p2) + 0.2 * Math.sin(a * 5 + p3)); out.push([Math.cos(a) * r * k * sx, Math.sin(a) * r * k * sz]); }
  return out;
}
/** Flat fan from a centre. */
export function fanY(g, x, y, z, poly, dir = 1) {
  const c = g.vertex(x, y, z, 0, dir, 0, x, z);
  for (const p of poly) g.vertex(x + p[0], y, z + p[1], 0, dir, 0, x + p[0], z + p[1]);
  for (let i = 0; i < poly.length; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % poly.length); dir > 0 ? g.tri(c, b, a) : g.tri(c, a, b); }
  return g;
}
export function fanZ(g, x, y, z, poly, dir = 1) {
  const c = g.vertex(x, y, z, 0, 0, dir, x, y);
  for (const p of poly) g.vertex(x + p[0], y, z, 0, 0, dir, x + p[0], y + p[1]);
  for (let i = 0; i < poly.length; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % poly.length); dir > 0 ? g.tri(c, a, b) : g.tri(c, b, a); }
  return g;
}

// ------------------------------------------------------------------ cloth
export function cloth(g, x0, x1, y0, y1, z, o = {}) {
  const w = x1 - x0, folds = o.folds || Math.max(3, Math.round(w / 0.2)), amp = o.amp ?? 0.05, ph = o.ph ?? 1.7;
  const nu = g.lod ? folds * 2 : o.nu || folds * 4, nv = g.lod ? 2 : o.nv || 6;
  const F = (u, v) => Math.sin(u * folds * TAU + ph + v * 0.8) * 0.7 + Math.sin(u * folds * 1.63 * TAU + ph * 2.1) * 0.3;
  return g.surf(nu, nv, (u, v) => {
    const k = o.gather ? o.gather(v) : 1, an = o.anchor ?? 0.5;
    const x = x0 + w * (an + (u - an) * k) + (o.shift ? o.shift(v) : 0);
    const y = lerp(y0 + (o.hem ? o.hem(u) : 0), y1, v);
    return [x, y, z + F(u, v) * amp * (1.25 - 0.5 * v) / Math.max(0.55, k) + (o.bulge || 0) * Math.sin(v * PI)];
  }, { facing: [0, 0, 1], twoSided: !!o.twoSided, su: w * 1.3, sv: y1 - y0, uv: o.uv, ao: (u, v) => 0.6 + 0.4 * (0.5 + 0.5 * F(u, v)), onVertex: o.onVertex });
}
export function swag(g, x0, x1, y, drop, z, o = {}) {
  const w = x1 - x0, folds = o.folds || 4, depth = o.depth || 0.1, bnd = o.band || drop * 0.8;
  return g.surf(o.nu || Math.max(8, Math.round(w * 8)), folds * 3, (u, v) => {
    const sag = Math.pow(Math.sin(u * PI), 0.8);
    const top = y - (drop - bnd) * sag, bot = y - drop * sag - 0.04;
    const f = Math.sin(v * folds * TAU) * 0.5 + 0.5;
    return [lerp(x0, x1, u), lerp(bot, Math.max(top, bot + 0.03), v), z + (depth * Math.sin(v * PI * 0.9 + 0.15) + f * 0.03) * (0.25 + 0.75 * sag)];
  }, { facing: [0, 0, 1], twoSided: !!o.twoSided, su: w, sv: bnd, ao: (u, v) => 0.62 + 0.38 * (Math.sin(v * folds * TAU) * 0.5 + 0.5) });
}
export function tassel(g, x, y, z, s = 1, tint) {
  stampAt(g, 'tassel', (q) => { q.m('minor_fringe'); q.lathe([[0.035, -0.16], [0.03, -0.1], [0.014, -0.05], [0.022, -0.03], [0.012, -0.01], [0.004, 0]], { seg: 6, rmod: (t, v) => 1 + (v < 0.3 ? 0.15 * Math.sin(t * 40) : 0) }); }, x, y, z, 0, s, tint);
}

// ------------------------------------------------------------------ books & paper
export function books(g, x0, x1, y, z, hMax = 0.3, o = {}) {
  if (g.dry) return;
  const R = o.rnd || g.R, cols = o.cols || SPINES; let x = x0 + 0.005;
  while (x < x1 - 0.05) {
    const roll = R();
    if (roll < (o.stacks ?? 0.07) && x1 - x > 0.4) {
      let yy = y; const n = 2 + ((R() * 4) | 0), w = 0.2 + R() * 0.08;
      for (let i = 0; i < n && yy < y + hMax - 0.06; i++) { const t = 0.035 + R() * 0.03, ww = w - R() * 0.04, ox = x + 0.02 + R() * 0.03; g.m('minor_leather').c(mul(R.pick(cols), 0.8 + R() * 0.3)); g.bx(ox, yy, z - 0.18, ox + ww, yy + t - 0.003, z - R() * 0.02, 'yz'); yy += t; }
      x += w + 0.06; continue;
    }
    if (roll > 1 - (o.gaps ?? 0.025)) { x += 0.08 + R() * 0.15; continue; }
    const run = 1 + ((R() * (R() < 0.4 ? 7 : 2)) | 0), base = R.pick(cols), hh = hMax * (0.68 + R() * 0.32), tt = 0.028 + R() * 0.04, zf = z - R() * 0.035;
    for (let i = 0; i < run && x < x1 - 0.05; i++) {
      const t = Math.min(tt * (0.85 + R() * 0.3), x1 - x), h = hh * (0.96 + R() * 0.05), d = Math.min(0.24, h * 0.72);
      if (t < 0.015) break;
      g.m('minor_leather').c(mul(base, 0.75 + R() * 0.35));
      const a = x + 0.002, b = x + t - 0.002;
      g.bx(a, y, zf - d, b, y + h, zf, 'yz');
      if (o.fine !== false && t > 0.034 && !g.lod) { g.m('minor_gilt').c(0.75); g.vrect(a + 0.004, y + h * 0.8, b - 0.004, y + h * 0.84, zf + 0.002); if (R() < 0.5) g.vrect(a + 0.004, y + h * 0.14, b - 0.004, y + h * 0.17, zf + 0.002); }
      x += t;
    }
  }
  g.c(1);
}
export function flatBook(g, w, t, d, col) {
  g.m('minor_leather').c(col);
  g.bx(-w / 2, 0, -d / 2, w / 2, 0.006, d / 2, 'y'); g.bx(-w / 2, t - 0.006, -d / 2, w / 2, t, d / 2); g.bx(-w / 2, 0, -d / 2, -w / 2 + 0.012, t, d / 2, 'yY');
  g.m('pages').c(0.8).bx(-w / 2 + 0.012, 0.006, -d / 2 + 0.006, w / 2 - 0.006, t - 0.006, d / 2 - 0.006, 'yYx'); g.c(1);
}
export function bookStack(g, x, y, z, n = 4, s = 1, R = g.R, cols = SPINES) {
  let yy = y;
  for (let i = 0; i < n; i++) { const w = (0.18 + R() * 0.1) * s, d = w * 1.35, t = (0.035 + R() * 0.04) * s; g.in(x + (R() - 0.5) * 0.04, yy, z + (R() - 0.5) * 0.04, (R() - 0.5) * 1.2, () => flatBook(g, w, t, d, R.pick(cols))); yy += t; }
  return yy;
}
export function sheet(g, x, y, z, yaw, w = 0.21, d = 0.28, tint = [1, 1, 1], mat = 'minor_paper') {
  g.in(x, y, z, yaw, () => { g.m(mat).c(tint); g.face([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0.004, -d / 2], [-w / 2, 0.002, -d / 2], [0, 1, 0], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]); g.c(1); });
}
export function scrollG(g, x, y, z, yaw, len = 0.3, r = 0.028, tie = 'wool_red') {
  g.in(x, y + r, z, yaw, () => { g.m('minor_parch'); g.rod([-len / 2, 0, 0], [len / 2, 0, 0], r, r, 7); if (tie) g.m(tie).rod([-0.012, 0, 0], [0.012, 0, 0], r * 1.08, r * 1.08, 7, false); });
}
export function openBookG(g, w = 0.4, d = 0.28, col = SPINES[0]) {
  g.m('minor_leather').c(col).bx(-w / 2 - 0.01, 0, -d / 2 - 0.01, w / 2 + 0.01, 0.008, d / 2 + 0.01, 'y'); g.c(1);
  for (const s of [-1, 1]) {
    g.m('minor_paper').surf(4, 1, (u, v) => [s * u * w / 2, 0.02 + 0.025 * Math.sin(Math.min(1, u * 1.3) * 2.2), d / 2 - v * d], { facing: [0, 1, 0], uv: (u, v) => [(s > 0 ? u : 1 - u) * 0.5, v * 0.5] });
    g.m('pages').c(0.8).bx(Math.min(s * 0.02, s * w / 2), 0.008, -d / 2, Math.max(s * 0.02, s * w / 2), 0.025, d / 2, 'yY'); g.c(1);
  }
}

// ------------------------------------------------------------------ layout helpers
export const sides = (R) => ({ n: R.wallFacing(0, 1), s: R.wallFacing(0, -1), w: R.wallFacing(1, 0), e: R.wallFacing(-1, 0) });
export const uOf = (w, x, z) => (x - w.x) * w.tx + (z - w.z) * w.tz;
export const ceilHere = (R, x, z) => { const p = R.P(x, 0, z); return R.ceilAt(p[0], p[2]) - R.fr.y; };
export function cut(iv, cuts) {
  let res = iv.map((q) => q.slice());
  for (const [a, b] of cuts) { const nx = []; for (const [p, q] of res) { if (b <= p || a >= q) { nx.push([p, q]); continue; } if (a > p) nx.push([p, a]); if (b < q) nx.push([b, q]); } res = nx; }
  return res;
}
/** Window outline as the shell cuts it. */
export function winOutline(R, w) {
  let shape = R.style.winShape || w.shape;
  if (shape === 'gothic' && w.h / w.w < 1.35) shape = 'drop'; if (shape === 'lancet' && w.h / w.w < 2) shape = 'gothic';
  const grow = w.see && W_CASTLE.on ? 0.12 : 0;
  const ww = w.w + grow * 2, hh = Math.min(w.h + grow, R.h - w.sill - 0.05);
  const pts = opening(shape, ww, hh, 7, hh * (shape === 'lancet' ? 0.6 : 0.55));
  return { pts, w: ww, h: hh, spring: pts.length > 4 ? pts[1][1] : hh, shape };
}
/**
 * Occupancy of one wall in (u, y). Independent of whether the castle module is present, so layout is stable.
 */
export function wallMap(R, w) {
  if (w._map) return w._map;
  const items = [];
  for (const d of w.doors) {
    const spec = R.W.doorSpec(d.o.P), hw = Math.max(spec.w, d.o.w) / 2;
    items.push({ k: 'door', u0: d.u - hw, u1: d.u + hw, y0: -1, y1: spec.shape === 'open' ? 99 : spec.h, o: d.o, m: 0.3 });
  }
  for (const q of w.windows) { const hw = q.o.w / 2 + 0.12; items.push({ k: 'win', u0: q.u - hw, u1: q.u + hw, y0: q.o.sill - 0.1, y1: q.o.top + 0.12, o: q.o, m: 0.22 }); }
  for (const q of w.slots) items.push({ k: q.o.kind, u0: q.u0, u1: q.u1, y0: q.o.kind === 'armour' || q.o.kind === 'door' ? -1 : q.o.y0, y1: q.o.kind === 'door' ? 99 : q.o.y1, o: q.o, m: 0.15 });
  const map = {
    w, items, hl: w.len / 2,
    take(u0, u1, y0 = -1, y1 = 99, k = 'used') { items.push({ k, u0, u1, y0, y1, m: 0.05 }); return map; },
    free(u, half, y0, y1, o = {}) {
      if (u - half < -w.len / 2 + (o.edge ?? 0.05) || u + half > w.len / 2 - (o.edge ?? 0.05)) return false;
      for (const it of items) { if (o.skip && o.skip.includes(it.k)) continue; const m = o.m ?? it.m; if (u + half > it.u0 - m && u - half < it.u1 + m && y1 > it.y0 - (o.my ?? 0.1) && y0 < it.y1 + (o.my ?? 0.1)) return false; }
      return true;
    },
    spans(y0, y1, o = {}) {
      const cuts = [];
      for (const it of items) { if (o.skip && o.skip.includes(it.k)) continue; if (y1 > it.y0 - (o.my ?? 0.05) && y0 < it.y1 + (o.my ?? 0.05)) { const m = o.m ?? it.m; cuts.push([it.u0 - m, it.u1 + m]); } }
      const e = o.edge ?? 0;
      return cut([[o.from ?? -w.len / 2 + e, o.to ?? w.len / 2 - e]], cuts).filter(([a, b]) => b - a >= (o.min ?? 0.2));
    },
    /** Nearest free u to `u`. */
    near(u, half, y0, y1, o = {}) {
      for (let k = 0; k <= (o.max ?? 4) / 0.1; k++) for (const s of k ? [1, -1] : [1]) { const q = u + s * k * 0.1; if (map.free(q, half, y0, y1, o)) return q; }
      return null;
    },
    /** Lowest obstruction above y over the span. */
    above(u0, u1, y, m = 0.15, skip) { let t = 99; for (const it of items) if (!(skip && skip.includes(it.k)) && u1 > it.u0 - m && u0 < it.u1 + m && it.y1 > y) t = Math.min(t, it.y0); return t; },
  };
  return (w._map = map);
}

// ------------------------------------------------------------------ interaction glue
export function fxAt(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  return {
    p,
    sound(name, volume = 0.6, rate) { try { W.ctx?.events.emit('audio:play', rate ? { name, position: p, volume, rate } : { name, position: p, volume }); } catch (e) { /* optional */ } },
    burst(kind, color, scale = 1, dy = 0) {
      const ctx = W.ctx; if (!ctx) return; const q = [p[0], p[1] + dy, p[2]];
      try {
        if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position: q, color, scale });
        else if (kind === 'dust' || kind === 'smoke' || kind === 'steam' || kind === 'poof') ctx.particles?.emit({ position: q, count: 14, speed: 0.6 * scale, velocity: [0, 0.5, 0], life: 2.4, size: 0.25 * scale, sizeEnd: 1.0 * scale, color: color || [0.4, 0.37, 0.32], alpha: 0.3, alphaEnd: 0, intensity: 0.5, additive: 0.3, gravity: -0.2, drag: 1.2, shape: 'smoke', radius: 0.25 * scale, turbulence: 0.5 });
        else ctx.particles?.emit({ position: q, count: 40, speed: 1.0 * scale, velocity: [0, 0.8, 0], life: 1.8, size: 0.04, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], alphaEnd: 0, intensity: 2.5, gravity: -0.3, drag: 1.5, shape: 'spark', radius: 0.25 * scale });
      } catch (e) { /* optional */ }
    },
    emit(o) { try { W.ctx?.particles?.emit({ position: p, ...o }); } catch (e) { /* optional */ } },
    say(zh, en, secs = 5) { try { const ctx = W.ctx; if (ctx && !ctx.isCapture) ctx.services.get('gameplay')?.subtitle?.([zh, en], secs); } catch (e) { /* optional */ } },
    svc(n) { try { return W.ctx?.services.get(n) || null; } catch (e) { return null; } },
  };
}
/** Cycle through [zh,en] lines. */
export function lines(fx, st, L) { st.n = ((st.n ?? -1) + 1) % L.length; fx.say(L[st.n][0], L[st.n][1]); }
export function spriteI(W, s, i) { if (!s || Math.abs(s.i - i) < 0.01) return; s.i = i; W.R?.writeSprite(s); }
export function spriteMove(W, s, dx, dy, dz) { if (!s || s.wx === undefined) return; s.o ||= [s.wx, s.wy, s.wz]; s.wx = s.o[0] + dx; s.wy = s.o[1] + dy; s.wz = s.o[2] + dz; W.R?.moveSprite(s); }
export const follow = (cur, target, dt, k = 3) => cur + (target - cur) * (1 - Math.exp(-k * dt));
export const approach = (cur, target, dt, rate = 1) => cur + clamp(target - cur, -dt * rate, dt * rate);
/** Drive a mover's custom shader parameter. */
export function moverK(m, k) { if (m.batch && m.cell && (m._k === undefined || Math.abs(m._k - k) > 0.004)) { m._k = k; m.batch.setParams(0, m.cell.slot, 1, k, 0); } }
/** Eased 0..1 follower kept on an object. */
export function eased(o, target, dt, rate = 1.5) { if (o._e === undefined) o._e = target; o._e = approach(o._e, target, dt, rate); return ease(o._e); }

/** Floating dust motes. */
export function motes(R, x, y, z, box, o = {}) {
  R.emit(x, y, z, { rate: o.rate || 5, box, velocity: [0.03, 0.01, 0.02], speed: 0.05, life: 8, size: o.size || 0.013, sizeEnd: o.size || 0.013, color: o.color || [1, 0.85, 0.65], alpha: o.a ?? 0.5, alphaEnd: 0, intensity: o.i ?? 0.7, turbulence: 0.15, shape: 'glow', fadeIn: 0.25, maxDistance: 30 });
}

/** Tighten lights into distinct pools and tame volumetric fog. */
export function pooled(def, kr = 0.8, ki = 1.2, vol = 0.2) {
  const build = def.build;
  return { ...def, build(R) {
    const L = R.light;
    R.light = function (x, y, z, o = {}) {
      const i = o.i ?? 12, r = o.r ?? clamp(4 + i * 0.45, 3, 22);
      if (o.keepR || o.mode === 'day') return L.call(this, x, y, z, { vol, ...o });
      return L.call(this, x, y, z, { vol, ...o, i: i * ki, r: o.dir ? r : Math.max(Math.min(r, 2.6), r * kr) });
    };
    build(R);
  } };
}
