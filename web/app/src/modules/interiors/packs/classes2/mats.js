// Materials of the classes2 pack. Entries registered with custom() are upgraded by shader.js when available.
import { defineMat } from '../../lib.js';
import { custom } from './shader.js';
import { L } from './layers.js';

const M = (n, tex, col, o) => defineMat('classes2_' + n, tex, col, o);
const C = (n, mode, o) => custom('classes2_' + n, mode, o);

// ---- architecture: transfiguration & study
M('stone', 'ashlar', [0.215, 0.185, 0.15], { rough: 0.85, macro: 1 });
M('trim', 'trim', [0.27, 0.235, 0.19], { rough: 0.75, macro: 0.6 });
M('floor', 'planks', [0.125, 0.078, 0.045], { rough: 0.5, macro: 0.8, wood: true });
M('parquet', 'parquet', [0.085, 0.052, 0.032], { rough: 0.42, macro: 0.6 });
M('timber', 'wood', [0.105, 0.066, 0.038], { rough: 0.7, wood: true, macro: 0.5, size: 2.2 });
M('oak', 'wood', [0.14, 0.085, 0.045], { rough: 0.5, wood: true, macro: 0.3 });
M('oakd', 'wood', [0.07, 0.042, 0.025], { rough: 0.48, wood: true, macro: 0.3 });
M('walnut', 'wood', [0.085, 0.045, 0.026], { rough: 0.36, wood: true, macro: 0.3 });
M('roofb', 'planks', [0.10, 0.068, 0.045], { rough: 0.8, wood: true, macro: 0.6 });
M('greenwood', 'wood', [0.03, 0.06, 0.042], { rough: 0.5, wood: true, macro: 0.3 });
M('wallg', 'damask', [0.03, 0.052, 0.04], { rough: 0.9, sheen: 0.1, size: 0.8, macro: 0.6, bump: 0.4 });
M('hearthst', 'trim', [0.12, 0.105, 0.09], { rough: 0.8, macro: 0.6 });
M('ceilg', 'plaster', [0.05, 0.065, 0.05], { rough: 0.9, macro: 0.6 });
M('carvew', 'carving', [0.11, 0.065, 0.036], { rough: 0.45, size: 0.5 });
M('plaster', 'plaster', [0.30, 0.265, 0.215], { rough: 0.92, macro: 0.8 });

// ---- metals
M('brass', 'metal', [0.68, 0.48, 0.22], { rough: 0.36, metal: 0.88, size: 0.6, bump: 0.4 });
M('gilt', 'metal', [0.82, 0.58, 0.25], { rough: 0.36, metal: 0.85, size: 0.6, bump: 0.4 });
M('iron', 'metal', [0.09, 0.085, 0.08], { rough: 0.55, metal: 0.65 });
M('silver', 'metal', [0.75, 0.75, 0.74], { rough: 0.3, metal: 0.85, size: 0.5, bump: 0.3 });
M('pewter', 'metal', [0.42, 0.42, 0.41], { rough: 0.42, metal: 0.85, size: 0.5 });
M('bronze', 'metal', [0.45, 0.31, 0.17], { rough: 0.45, metal: 0.85, size: 0.8 });
M('verd', 'metal', [0.13, 0.2, 0.16], { rough: 0.6, metal: 0.5 });

// ---- textiles
M('cloth', 'cloth', [0.7, 0.7, 0.7], { rough: 0.92, sheen: 0.5 });
M('velvet', 'cloth', [0.6, 0.6, 0.6], { rough: 0.85, sheen: 0.45, size: 0.3 });
M('fringe', 'straw', [0.42, 0.3, 0.13], { rough: 0.75, size: 0.25, sheen: 0.4 });
const tartan = (n, layer, size, fb, o = {}) => { M(n, 'cloth', fb, { rough: 0.92, sheen: 0.35, size: 0.4, ...o }); C(n, 'tile', { p: [L[layer], 1 / size, 0], patch: { color: o.k || [0.85, 0.85, 0.85] } }); };
tartan('tartan', 'tartan_red', 0.42, [0.16, 0.03, 0.025], { k: [0.72, 0.72, 0.72] });
tartan('tartang', 'tartan_green', 0.42, [0.03, 0.07, 0.045], { k: [0.8, 0.8, 0.8] });
tartan('tartana', 'tartan_grey', 0.36, [0.1, 0.1, 0.1]);
tartan('tartanbig', 'tartan_red', 0.8, [0.16, 0.03, 0.025], { k: [0.75, 0.75, 0.75] });
tartan('tartangbig', 'tartan_green', 0.8, [0.03, 0.07, 0.045]);
tartan('tin', 'tartan_red', 0.16, [0.2, 0.03, 0.03], { rough: 0.35, sheen: 0, bump: 0.05, k: [1, 1, 1] });

// ---- painted art
M('board', null, [0.03, 0.036, 0.034], { rough: 0.85, spec: 0.3 }); C('board', 'art', { p: [420, 0, 0.03], patch: { color: [1, 1, 1] } });
M('paper', null, [0.5, 0.42, 0.3], { rough: 0.85, spec: 0.3 }); C('paper', 'art', { p: [700, 0, 0], patch: { color: [0.8, 0.8, 0.8] } });
M('paper2', null, [0.5, 0.42, 0.3], { rough: 0.85, spec: 0.3 }); C('paper2', 'art', { p: [1400, 0, 0], patch: { color: [0.8, 0.8, 0.8] } });
M('oil', null, [0.08, 0.07, 0.05], { rough: 0.4 }); C('oil', 'art', { p: [600, 0, 0.02], patch: { color: [0.75, 0.75, 0.75] } });
M('weave', 'cloth', [0.05, 0.08, 0.05], { rough: 0.95, sheen: 0.3, size: 0.5 }); C('weave', 'art', { p: [350, 0, 0], patch: { color: [0.8, 0.8, 0.8] } });
M('enamel', null, [0.4, 0.3, 0.25], { rough: 0.35 }); C('enamel', 'art', { p: [2500, 0, 0], patch: { color: [0.85, 0.85, 0.85] } });
M('wheel', null, [0.03, 0.05, 0.04], { rough: 0.5, metal: 0.2 }); C('wheel', 'art', { p: [300, 0, 0.08], patch: { color: [1, 1, 1] } });

// ---- small stuff
M('chalk', null, [0.55, 0.55, 0.52], { rough: 0.95 });
M('ink', null, [0.05, 0.035, 0.025], { rough: 0.9 });
M('china', null, [0.7, 0.69, 0.65], { rough: 0.16 });
M('skin', 'leather', [0.7, 0.7, 0.7], { rough: 0.6, size: 0.12, bump: 0.6 });
M('shell', 'leather', [0.7, 0.7, 0.7], { rough: 0.4, size: 0.2, bump: 0.5 });
M('fur', 'cloth', [0.6, 0.6, 0.6], { rough: 0.95, sheen: 0.5, size: 0.15 }); C('fur', 'fur', { p: [0, 0, 0] });
M('tabby', 'cloth', [0.6, 0.6, 0.6], { rough: 0.95, sheen: 0.5, size: 0.15 }); C('tabby', 'fur', { p: [0, 0, 1] });
M('plume', null, [0.7, 0.7, 0.7], { rough: 0.7, sheen: 0.4 });
M('eye', null, [0.01, 0.01, 0.01], { rough: 0.08, spec: 0.8 });
M('biscuit', 'rock', [0.36, 0.17, 0.06], { rough: 0.8, size: 0.15, bump: 0.4 });
M('glass', null, [0.25, 0.28, 0.28], { mode: 'glassT', rough: 0.05, opacity: 0.05, cls: 'transparent' });
M('lamp', null, [0.4, 0.3, 0.2], { mode: 'glow', emit: 1.4, grouped: 1, floorGlow: 0.5 });
M('shade', null, [0.2, 0.2, 0.15], { mode: 'glow', emit: 0.7, grouped: 1, floorGlow: 0.5, rough: 0.5 });
M('ember', null, [0, 0, 0], { mode: 'glow', emit: 1.2 });
M('dim', null, [0.1, 0.1, 0.1], { mode: 'glow', emit: 0.35 });
M('coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.5, size: 0.6, rough: 0.9 });
M('mirror', null, [0.7, 0.7, 0.68], { mode: 'mirror', rough: 0.06, metal: 1 }); C('mirror', 'mirror', { p: [0, 0, 1.0] });
M('magic', null, [0.5, 0.4, 0.2], { mode: 'glassT', rough: 0.1, opacity: 0.05, cls: 'transparent' }); C('magic', 'magic', { emit: 1.0, patch: { renderClass: 'additive', doubleSided: true, castShadow: false } });

// ---- runes
M('rstone', 'bigashlar', [0.13, 0.127, 0.124], { rough: 0.85, macro: 1, size: 5 });
M('rvault', 'ashlar', [0.15, 0.145, 0.14], { rough: 0.9, macro: 1, size: 2.8 });
M('rtrim', 'trim', [0.165, 0.16, 0.152], { rough: 0.78, macro: 0.7 });
M('rfloor', 'flags', [0.095, 0.092, 0.09], { rough: 0.55, macro: 1 });
M('rwood', 'wood', [0.075, 0.05, 0.033], { rough: 0.55, wood: true, macro: 0.4 });
M('rwoodtop', 'wood', [0.12, 0.08, 0.05], { rough: 0.55, wood: true, macro: 0.4 });
M('granite', 'rock', [0.12, 0.116, 0.11], { rough: 0.85, macro: 0.6, size: 2.2, bump: 0.5 }); C('granite', 'carve', { p: [400, 1, 0], patch: { params: [-1, 1, 32, 0] } });
M('slateb', 'trim', [0.09, 0.092, 0.095], { rough: 0.6, size: 1.5 });
M('clay', 'trim', [0.2, 0.13, 0.085], { rough: 0.85, size: 0.6, bump: 0.5 });
const GLOW = [1.0, 0.52, 0.17], GLOW2 = [0.5, 0.72, 0.75];
const carve = (n, tex, col, glow, gain, tpm, o = {}, proc = 0) => { M(n, tex, col, { rough: 0.82, size: 1.6, bump: 0.4, ...o }); C(n, 'carve', { p: [tpm, proc, gain], patch: { color2: glow, ...(proc ? { params: [-1, 1, 32, 0] } : {}) } }); };
carve('carve', 'rock', [0.125, 0.12, 0.114], GLOW, 1.0, 420, {}, 1);
carve('carvec', 'rock', [0.115, 0.117, 0.118], GLOW2, 0.75, 420, {}, 1);
carve('tablet', 'trim', [0.17, 0.16, 0.145], GLOW, 0.9, 900, { size: 1.0 }, 3);
carve('tabletc', 'trim', [0.22, 0.145, 0.095], GLOW, 0.8, 1500, { size: 0.8 }, 4);
carve('circle', 'trim', [0.075, 0.074, 0.072], GLOW, 0.8, 160, { size: 2.5, rough: 0.6 }, 0.8);
M('frieze', 'runes', [0.15, 0.145, 0.137], { rough: 0.8, size: 1.2 }); C('frieze', 'tilecarve', { p: [L.frieze, 1, 0.8], patch: { color2: GLOW } });
M('glyph', null, [0.3, 0.2, 0.1], { mode: 'glassT', rough: 0.5, opacity: 0.0, cls: 'transparent' }); C('glyph', 'glyph', { emit: 1.1, patch: { renderClass: 'additive', doubleSided: true, castShadow: false } });
M('rglow', null, [0.1, 0.08, 0.05], { mode: 'glow', emit: 1.3 });

// ---- forest
const wood = (n, tex, col, o = {}, kind = 0) => { M(n, tex, col, o); C(n, 'wood', { p: [kind, 0, 0], patch: kind ? { params: [-1, 1, 36, 0] } : {} }); };
M('moss', 'earth', [0.06, 0.09, 0.025], { rough: 0.95, size: 1.5, spec: 0.3 }); C('moss', 'ground', { patch: { color: [0.85, 0.85, 0.85] } });
wood('bark', 'bark', [0.1, 0.09, 0.078], { rough: 0.92, size: 1.6 }, 1);
wood('barkg', 'bark', [0.1, 0.097, 0.09], { rough: 0.8, size: 1.1, bump: 0.6 }, 2);
wood('rock', 'rock', [0.12, 0.118, 0.11], { rough: 0.85, size: 2.5 }, 3);
wood('fwood', 'wood', [0.16, 0.11, 0.07], { rough: 0.8, wood: true });
wood('fmatte', 'trim', [0.7, 0.7, 0.7], { rough: 0.7, size: 0.5, bump: 0.3 });
wood('fcloth', 'cloth', [0.6, 0.6, 0.6], { rough: 0.95, sheen: 0.3 });
wood('canopy', 'leaves', [0.05, 0.09, 0.025], { rough: 0.7, size: 1.6, trans: 0.3 });
M('rings', null, [0.25, 0.17, 0.1], { rough: 0.8 }); C('rings', 'art', { p: [1500, 1, 0], patch: { color: [0.46, 0.45, 0.43] } });
M('leaf', 'leaves', [0.07, 0.12, 0.03], { rough: 0.6, trans: 0.5, spec: 0.35 }); C('leaf', 'leaf', { patch: { color: [0.85, 0.9, 0.9], params: [-1, 1, 34, 0], renderClass: 'cutout', doubleSided: true, alphaCutoff: 0.45, castShadow: false } });
M('vista', null, [0.02, 0.03, 0.015], { rough: 1, spec: 0 }); C('vista', 'vista');
M('beam', null, [0.5, 0.5, 0.4], { mode: 'glassT', rough: 1, opacity: 0, cls: 'transparent' }); C('beam', 'beam', { emit: 0.022, patch: { renderClass: 'additive', doubleSided: true, castShadow: false } });
