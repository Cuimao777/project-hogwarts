// Interior material table. Pure data so geometry code runs in node too.
// Colours are linear albedo. tex = baked layer; size = metres per tile (defaults per layer).
import { TEX, TEX_SIZE, TEX_DIRECT } from './texdefs.js';

export const MODE = { mod: 0, direct: 1, marble: 2, checker: 3, flat: 4, glow: 5, liquid: 6, window: 7, stars: 8, mirror: 9, crystal: 10, swirl: 11, coals: 12, glassT: 13, water: 14, leaf: 15 };

const D = {};
const def = (name, tex, color, o = {}) => { D[name] = { name, tex, color, ...o }; };

// ---- stone
def('stone', 'ashlar', [0.20, 0.18, 0.155], { rough: 0.85, macro: 1 });
def('stone_warm', 'ashlar', [0.23, 0.19, 0.145], { rough: 0.85, macro: 1 });
def('stone_pale', 'ashlar', [0.30, 0.275, 0.235], { rough: 0.8, macro: 0.8 });
def('stone_grey', 'ashlar', [0.17, 0.17, 0.165], { rough: 0.85, macro: 1 });
def('stone_dark', 'ashlar', [0.105, 0.10, 0.095], { rough: 0.8, macro: 1 });
def('stone_cold', 'ashlar', [0.14, 0.15, 0.16], { rough: 0.8, macro: 1 });
def('stone_big', 'bigashlar', [0.19, 0.172, 0.15], { rough: 0.88, macro: 1 });
def('stone_big_dark', 'bigashlar', [0.12, 0.112, 0.105], { rough: 0.85, macro: 1 });
def('rubble', 'rubble', [0.17, 0.155, 0.135], { rough: 0.9, macro: 1 });
def('rubble_dark', 'rubble', [0.10, 0.098, 0.092], { rough: 0.85, macro: 1 });
def('rubble_warm', 'rubble', [0.21, 0.175, 0.135], { rough: 0.9, macro: 1 });
def('trim', 'trim', [0.25, 0.228, 0.195], { rough: 0.75, macro: 0.6 });
def('trim_pale', 'trim', [0.36, 0.335, 0.29], { rough: 0.7, macro: 0.5 });
def('trim_dark', 'trim', [0.13, 0.125, 0.118], { rough: 0.7, macro: 0.6 });
def('trim_warm', 'trim', [0.28, 0.23, 0.17], { rough: 0.75, macro: 0.6 });
def('carving', 'carving', [0.24, 0.22, 0.19], { rough: 0.8, macro: 0.5 });
def('runestone', 'runes', [0.2, 0.195, 0.185], { rough: 0.85, macro: 0.5 });
def('rock', 'rock', [0.13, 0.12, 0.11], { rough: 0.85, macro: 1 });
def('rock_dark', 'rock', [0.075, 0.075, 0.075], { rough: 0.7, macro: 1 });
def('vault', 'ashlar', [0.21, 0.195, 0.17], { rough: 0.9, macro: 1, size: 2.6 });
def('brick', 'brick', [0.20, 0.085, 0.055], { rough: 0.9, macro: 0.8 });
def('soot', 'brick', [0.05, 0.04, 0.035], { rough: 0.95, macro: 0.5 });
// ---- floors
def('flags', 'flags', [0.17, 0.158, 0.142], { rough: 0.74, macro: 1 });
def('flags_warm', 'flags', [0.20, 0.172, 0.14], { rough: 0.72, macro: 1 });
def('flags_dark', 'flags', [0.095, 0.092, 0.09], { rough: 0.68, macro: 1 });
def('flags_pale', 'flags', [0.27, 0.25, 0.22], { rough: 0.5, macro: 0.8 });
def('flags_small', 'flags', [0.16, 0.15, 0.135], { rough: 0.76, macro: 1, size: 3 });
def('tiles', 'tiles', [1, 1, 1], { rough: 0.5, macro: 0.6 });
def('checker', 'checker', [0.42, 0.40, 0.36], { mode: 'checker', color2: [0.045, 0.045, 0.05], rough: 0.3, macro: 0.4 });
def('marble_floor', 'checker', [0.55, 0.53, 0.5], { mode: 'checker', color2: [0.36, 0.37, 0.38], rough: 0.22, macro: 0.2 });
def('boards', 'planks', [0.13, 0.08, 0.045], { rough: 0.66, macro: 0.8, wood: true });
def('boards_dark', 'planks', [0.075, 0.047, 0.03], { rough: 0.62, macro: 0.8, wood: true });
def('boards_worn', 'planks', [0.14, 0.115, 0.09], { rough: 0.75, macro: 1, wood: true });
def('parquet', 'parquet', [0.14, 0.08, 0.04], { rough: 0.38, macro: 0.6 });
def('earth', 'earth', [0.12, 0.09, 0.065], { rough: 0.95, macro: 1 });
def('straw', 'straw', [0.36, 0.27, 0.13], { rough: 0.75, macro: 0.6 });
def('moss', 'earth', [0.06, 0.09, 0.025], { rough: 0.95, macro: 1, size: 1.5 });
// ---- plaster & marble
def('plaster', 'plaster', [0.36, 0.325, 0.27], { rough: 0.92, macro: 0.8 });
def('plaster_white', 'plaster', [0.44, 0.42, 0.38], { rough: 0.9, macro: 0.5 });
def('plaster_ochre', 'plaster', [0.36, 0.27, 0.16], { rough: 0.92, macro: 0.8 });
def('plaster_grey', 'plaster', [0.25, 0.25, 0.24], { rough: 0.92, macro: 1 });
def('plaster_tint', 'plaster', [0.6, 0.58, 0.55], { rough: 0.9, macro: 0.6 });
def('marble', 'marble', [0.62, 0.60, 0.56], { mode: 'marble', color2: [0.25, 0.25, 0.26], rough: 0.2 });
def('marble_dark', 'marble', [0.03, 0.032, 0.035], { mode: 'marble', color2: [0.3, 0.29, 0.27], rough: 0.2 });
def('marble_green', 'marble', [0.03, 0.07, 0.05], { mode: 'marble', color2: [0.25, 0.32, 0.27], rough: 0.22 });
def('marble_red', 'marble', [0.16, 0.05, 0.035], { mode: 'marble', color2: [0.45, 0.36, 0.3], rough: 0.22 });
// ---- wood
const W = (n, c, r = 0.55, o = {}) => def(n, 'wood', c, { rough: r, wood: true, macro: 0.3, ...o });
W('oak', [0.115, 0.068, 0.036]); W('oak_dark', [0.062, 0.037, 0.022], 0.5); W('oak_light', [0.22, 0.145, 0.08], 0.6);
W('walnut', [0.085, 0.045, 0.025], 0.38); W('mahogany', [0.12, 0.04, 0.022], 0.32); W('ebony', [0.025, 0.02, 0.018], 0.35);
W('pine', [0.30, 0.20, 0.11], 0.65); W('honey', [0.28, 0.15, 0.055], 0.42); W('wood_grey', [0.15, 0.135, 0.115], 0.85);
W('wood_raw', [0.20, 0.15, 0.10], 0.8); W('wood_tint', [0.4, 0.36, 0.32], 0.55);
def('planks', 'planks', [0.12, 0.075, 0.042], { rough: 0.75, wood: true, macro: 0.5 });
def('planks_dark', 'planks', [0.065, 0.042, 0.027], { rough: 0.8, wood: true, macro: 0.5 });
def('planks_grey', 'planks', [0.14, 0.125, 0.105], { rough: 0.85, wood: true, macro: 0.8 });
def('panel', 'panel', [0.10, 0.058, 0.032], { rough: 0.48, macro: 0.4 });
def('panel_dark', 'panel', [0.058, 0.035, 0.022], { rough: 0.45, macro: 0.4 });
def('coffer', 'coffer', [0.10, 0.06, 0.034], { rough: 0.55, macro: 0.4 });
def('bark', 'bark', [0.11, 0.085, 0.065], { rough: 0.95 });
def('wicker', 'wicker', [0.30, 0.21, 0.11], { rough: 0.75 });
// ---- metal
const M = (n, c, r, o = {}) => def(n, 'metal', c, { rough: r, metal: 1, ...o });
M('iron', [0.07, 0.068, 0.066], 0.6, { metal: 0.7 }); M('iron_rust', [0.13, 0.085, 0.06], 0.7, { metal: 0.6 });
M('steel', [0.55, 0.56, 0.57], 0.3); M('brass', [0.78, 0.58, 0.28], 0.32); M('gold', [1.0, 0.74, 0.33], 0.24);
M('bronze', [0.55, 0.38, 0.22], 0.4); M('copper', [0.90, 0.52, 0.38], 0.3); M('silver', [0.90, 0.89, 0.86], 0.22);
M('pewter', [0.50, 0.50, 0.50], 0.42); M('lead', [0.25, 0.26, 0.28], 0.6, { metal: 0.7 });
// ---- textiles
const C = (n, c, o = {}) => def(n, 'cloth', c, { rough: 0.95, sheen: 0.5, ...o });
C('cloth', [0.75, 0.73, 0.70]); // tint with vertex colour
C('linen', [0.62, 0.60, 0.55]); C('canvas', [0.36, 0.32, 0.25]); C('burlap', [0.25, 0.19, 0.12], { size: 1.0 });
C('wool_red', [0.22, 0.03, 0.025]); C('wool_green', [0.04, 0.10, 0.055]); C('wool_blue', [0.035, 0.055, 0.13]); C('wool_gold', [0.38, 0.25, 0.06]);
C('wool_brown', [0.13, 0.085, 0.05]); C('cloth_black', [0.025, 0.024, 0.026]); C('dustsheet', [0.40, 0.38, 0.34]);
def('velvet', 'cloth', [0.6, 0.6, 0.6], { rough: 0.8, sheen: 1.0, size: 0.3 });
def('velvet_red', 'cloth', [0.20, 0.015, 0.02], { rough: 0.8, sheen: 1.0, size: 0.3 });
def('velvet_green', 'cloth', [0.02, 0.08, 0.04], { rough: 0.8, sheen: 1.0, size: 0.3 });
def('velvet_blue', 'cloth', [0.025, 0.035, 0.11], { rough: 0.8, sheen: 1.0, size: 0.3 });
def('damask', 'damask', [0.7, 0.7, 0.7], { rough: 0.75, sheen: 0.6 });
def('damask_red', 'damask', [0.24, 0.04, 0.035], { rough: 0.75, sheen: 0.6 });
def('damask_green', 'damask', [0.05, 0.12, 0.07], { rough: 0.75, sheen: 0.6 });
def('damask_gold', 'damask', [0.36, 0.25, 0.10], { rough: 0.7, sheen: 0.6 });
def('quilt', 'quilt', [0.7, 0.7, 0.7], { rough: 0.9, sheen: 0.4 });
def('rug', 'rug', [1, 1, 1], { rough: 0.95, sheen: 0.3, fit: true });
def('tapestry', 'tapestry', [1, 1, 1], { rough: 0.95, sheen: 0.3, fit: true });
def('rope', 'wicker', [0.28, 0.22, 0.14], { rough: 0.95, size: 0.15 });
// ---- leather, paper, books
def('leather', 'leather', [0.6, 0.55, 0.5], { rough: 0.5 });
def('leather_brown', 'leather', [0.12, 0.06, 0.03], { rough: 0.5 });
def('leather_red', 'leather', [0.16, 0.03, 0.02], { rough: 0.45 });
def('leather_green', 'leather', [0.03, 0.07, 0.04], { rough: 0.45 });
def('leather_black', 'leather', [0.03, 0.027, 0.025], { rough: 0.45 });
def('books', 'books', [1, 1, 1], { rough: 0.55 });
def('books_dark', 'books', [0.55, 0.5, 0.48], { rough: 0.6 });
def('jars', 'jars', [1, 1, 1], { rough: 0.2 });
def('paper', 'paper', [1, 1, 1], { rough: 0.85 });
def('parchment', 'plaster', [0.55, 0.45, 0.30], { rough: 0.85, size: 0.8, bump: 0.3 });
def('pages', 'cloth', [0.50, 0.43, 0.31], { rough: 0.9, size: 0.25, sheen: 0 });
def('board', 'board', [1, 1, 1], { rough: 0.8, fit: true });
def('slate', 'trim', [0.04, 0.045, 0.045], { rough: 0.7 });
def('chart', 'chart', [1, 1, 1], { rough: 0.7, fit: true });
// ---- misc
def('paint', null, [0.8, 0.8, 0.8], { rough: 0.6 });           // generic matte, tint with vertex colour
def('matte', 'trim', [0.8, 0.8, 0.8], { rough: 0.85, size: 0.7, bump: 0.4 });
def('gloss', null, [0.8, 0.8, 0.8], { rough: 0.18 });
def('ceramic', null, [0.75, 0.75, 0.72], { rough: 0.15 });
def('terracotta', 'trim', [0.32, 0.13, 0.07], { rough: 0.8, size: 0.6, bump: 0.5 });
def('porcelain', null, [0.72, 0.71, 0.68], { rough: 0.12 });
def('wax', null, [0.72, 0.64, 0.48], { rough: 0.45, trans: 0.6 });
def('bone', 'trim', [0.55, 0.50, 0.40], { rough: 0.6, size: 0.5, bump: 0.4 });
def('black', null, [0.012, 0.012, 0.012], { rough: 0.9 });
def('void', null, [0.0, 0.0, 0.0], { rough: 1, spec: 0 });
def('glass_dark', null, [0.02, 0.025, 0.025], { rough: 0.08, spec: 0.6 });
def('bottle', null, [0.5, 0.5, 0.5], { rough: 0.1, spec: 0.7, mode: 'crystal' }); // opaque glossy tinted glass
def('food', 'leather', [0.8, 0.8, 0.8], { rough: 0.5, size: 0.3, bump: 0.5 });
def('bread', 'rock', [0.36, 0.19, 0.07], { rough: 0.7, size: 0.5, bump: 0.3 });
def('leaves', 'leaves', [0.07, 0.13, 0.035], { rough: 0.55, trans: 0.4 });
def('foliage', 'leaves', [0.5, 0.5, 0.5], { rough: 0.55, trans: 0.4 });
def('fur', 'straw', [0.6, 0.6, 0.6], { rough: 0.95, size: 0.4, sheen: 0.6 });
def('feather', null, [0.7, 0.7, 0.7], { rough: 0.7, sheen: 0.5 });
def('dropping', 'plaster', [0.62, 0.61, 0.57], { rough: 0.8, size: 0.5 });
// ---- special
def('glow', null, [0, 0, 0], { mode: 'glow', emit: 3 });                 // emissive = vertex colour * 3, always on
def('glow_soft', null, [0, 0, 0], { mode: 'glow', emit: 1 });
def('glow_hot', null, [0, 0, 0], { mode: 'glow', emit: 8 });
def('lamp', null, [0.5, 0.4, 0.3], { mode: 'glow', emit: 3, grouped: 1 }); // follows the room light group
def('lamp_soft', null, [0.5, 0.4, 0.3], { mode: 'glow', emit: 1.2, grouped: 1 });
def('liquid', null, [0.1, 0.1, 0.1], { mode: 'liquid', emit: 1.5, rough: 0.1 });   // bubbling glowing surface
def('swirl', null, [0.1, 0.1, 0.1], { mode: 'swirl', emit: 1.5, rough: 0.1 });     // pensieve / orrery magic
def('coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 5, size: 0.6, rough: 0.9 });
def('window', null, [0.5, 0.5, 0.5], { mode: 'window', emit: 1 });                // fake daylight glazing
def('stained', 'glass', [1, 1, 1], { mode: 'window', emit: 1.6, p: 1 });
def('stars', null, [0.01, 0.015, 0.04], { mode: 'stars', emit: 1 });
def('mirror', null, [0.8, 0.8, 0.8], { mode: 'mirror', rough: 0.05, metal: 1 });
def('crystal', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.05, emit: 0.6, spec: 0.8 });
// translucent
def('glass', null, [0.6, 0.65, 0.65], { mode: 'glassT', rough: 0.05, opacity: 0.12, cls: 'transparent' });
def('glass_tint', null, [0.8, 0.8, 0.8], { mode: 'glassT', rough: 0.08, opacity: 0.35, cls: 'transparent' });
def('water', null, [0.05, 0.12, 0.13], { mode: 'water', rough: 0.05, opacity: 0.6, cls: 'transparent' });

function finish(d) {
  d.layer = d.tex ? TEX[d.tex] : -1;
  if (d.tex && d.layer === undefined) throw new Error('bad tex ' + d.tex);
  d.size ??= d.tex ? TEX_SIZE[d.tex] : 1;
  d.modeId = MODE[d.mode || (!d.tex ? 'flat' : TEX_DIRECT.has(d.tex) ? 'direct' : 'mod')];
  d.full = 'int_' + d.name;
}
for (const d of Object.values(D)) finish(d);
/** Add a material at load time (call from a pack's top level). Same options as the table above. */
export function defineMat(name, tex, color, o = {}) { if (D[name]) return D[name]; const d = (D[name] = { name, tex, color, ...o }); finish(d); MAT_NAMES.push(name); ids.delete(name); return d; }
export const MATS = D;
export const MAT_NAMES = Object.keys(D);

const ids = new Map();
let resolver = null;
export function setMatResolver(fn) { resolver = fn; ids.clear(); }
const norm = (n) => (n.startsWith('int_') ? n.slice(4) : n);
const missing = new Set();
export function matInfo(n) { return D[n] || D[norm(n)]; }
export function matId(n) {
  let i = ids.get(n);
  if (i !== undefined) return i;
  const d = matInfo(n);
  if (!resolver) { i = d ? MAT_NAMES.indexOf(d.name) + 1 : 0; if (!d && !missing.has(n)) { missing.add(n); console.warn('[interiors] unknown material', n); } }
  else if (d) i = resolver(d.full);
  else { if (!missing.has(n)) { missing.add(n); console.warn('[interiors] unknown material', n); } i = resolver('int_paint'); }
  ids.set(n, i);
  return i;
}
export const missingMats = missing;
