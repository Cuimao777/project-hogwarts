// Materials of the civic pack. Entries with a `pat` are upgraded by shader.js when the derived shader is live.
import { defineMat } from '../../lib.js';

/** name -> { id, p:[a,b,c], ovr } for the derived opaque shader, or { fx, p } for the translucent one. */
export const PAT = {};
const M = (n, tex, c, o = {}) => defineMat('civic_' + n, tex, c, o);
const P = (n, id, p, tex, c, o = {}, ovr) => { PAT['civic_' + n] = { id, p, ovr }; return M(n, tex, c, o); };
const F = (n, fx, p, c, o = {}) => { PAT['civic_' + n] = { fx, p }; return M(n, null, c, { mode: 'glassT', rough: 0.05, opacity: 0.2, cls: 'transparent', ...o }); };

// ---- shared metals & woods
M('gold', 'metal', [1.0, 0.72, 0.32], { rough: 0.3, metal: 0.85, size: 0.5, bump: 0.2 });
M('gilt', 'metal', [0.72, 0.5, 0.22], { rough: 0.4, metal: 0.85, size: 0.7, bump: 0.4 });
M('brass', 'metal', [0.66, 0.47, 0.22], { rough: 0.36, metal: 0.9, size: 0.5, bump: 0.35 });
M('iron', 'metal', [0.06, 0.058, 0.056], { rough: 0.5, metal: 0.6, size: 0.6, bump: 0.5 });
M('copper', 'metal', [0.7, 0.36, 0.22], { rough: 0.36, metal: 0.9, size: 0.6, bump: 0.4 });
M('pewter', 'metal', [0.42, 0.42, 0.41], { rough: 0.42, metal: 0.85, size: 0.5, bump: 0.3 });
M('silver', 'metal', [0.78, 0.78, 0.77], { rough: 0.28, metal: 0.9, size: 0.5, bump: 0.2 });
M('verdigris', 'metal', [0.13, 0.2, 0.16], { rough: 0.65, metal: 0.45 });
M('oldcopper', 'metal', [0.3, 0.17, 0.11], { rough: 0.55, metal: 0.75, size: 0.6 });
M('rust', 'metal', [0.1, 0.07, 0.055], { rough: 0.7, metal: 0.55 });

M('oak', 'wood', [0.12, 0.074, 0.04], { rough: 0.5, wood: true, macro: 0.35 });
M('oak2', 'wood', [0.16, 0.1, 0.055], { rough: 0.5, wood: true, macro: 0.35 });
M('walnut', 'wood', [0.085, 0.048, 0.027], { rough: 0.38, wood: true, macro: 0.3 });
M('dark', 'wood', [0.058, 0.035, 0.022], { rough: 0.45, wood: true, macro: 0.4 });
M('dark2', 'wood', [0.082, 0.05, 0.03], { rough: 0.42, wood: true, macro: 0.35 });
M('mahog', 'wood', [0.11, 0.04, 0.022], { rough: 0.34, wood: true, macro: 0.3 });
M('ebony', 'wood', [0.03, 0.025, 0.022], { rough: 0.36, wood: true, macro: 0.2 });
M('carve', 'carving', [0.075, 0.046, 0.027], { rough: 0.5, size: 0.5, bump: 0.6 });
M('carve_l', 'carving', [0.15, 0.095, 0.052], { rough: 0.55, size: 0.5, bump: 0.6 });
M('timber', 'wood', [0.13, 0.085, 0.05], { rough: 0.72, wood: true, macro: 0.6, size: 2.2 });
M('timber2', 'wood', [0.17, 0.115, 0.068], { rough: 0.7, wood: true, macro: 0.6, size: 2.0 });
M('boards', 'planks', [0.16, 0.115, 0.075], { rough: 0.8, wood: true, macro: 0.6, size: 3 });
M('cork', 'bark', [0.32, 0.22, 0.13], { rough: 0.9, size: 0.2 });

// ---- glows
M('lamp', null, [0.5, 0.42, 0.3], { mode: 'glow', emit: 1.8, grouped: 1, rough: 0.3 });
M('lampsoft', null, [0.45, 0.38, 0.28], { mode: 'glow', emit: 0.9, grouped: 1, rough: 0.4 });
M('shade', null, [0.3, 0.22, 0.14], { mode: 'glow', emit: 0.7, grouped: 1, rough: 0.7 });
M('ember', null, [0, 0, 0], { mode: 'glow', emit: 0.6 });
M('glow', null, [0.2, 0.2, 0.2], { mode: 'glow', emit: 2.0 });
M('coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 3, size: 0.6, rough: 0.9 });
M('brew', null, [0.1, 0.1, 0.1], { mode: 'liquid', emit: 0.4, rough: 0.4, spec: 0.3 });
P('potion', 50, [0.16, 0, 0], null, [0.2, 0.2, 0.2], { mode: 'glow', rough: 0.12, emit: 0.1, spec: 0.7 });
P('vial', 50, [0.015, 0, 0], null, [0.3, 0.3, 0.3], { mode: 'glow', rough: 0.1, emit: 0.02, spec: 0.8 });
M('gem', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.06, emit: 0.45, spec: 1 });
M('drop', null, [0.7, 0.7, 0.7], { mode: 'crystal', rough: 0.05, emit: 0.35, spec: 1 });
F('glass', 8, [0, 0, 0], [0.2, 0.23, 0.23], { opacity: 0.04 });
M('wax', null, [0.62, 0.55, 0.42], { rough: 0.5, trans: 0.4 });
M('ink', null, [0.03, 0.025, 0.02], { rough: 0.9 });
M('enamel', null, [0.62, 0.6, 0.55], { rough: 0.35 });
M('china', null, [0.66, 0.65, 0.61], { rough: 0.14 });
M('glaze', null, [0.7, 0.7, 0.7], { rough: 0.2 });
M('crock', 'trim', [0.5, 0.46, 0.4], { rough: 0.45, size: 0.4, bump: 0.3 });
M('soap', null, [0.7, 0.7, 0.7], { rough: 0.45, trans: 0.4 });
M('leaf', 'leaves', [0.5, 0.5, 0.5], { rough: 0.6, trans: 0.4, size: 0.5 });
M('herb', 'leaves', [0.42, 0.42, 0.38], { rough: 0.85, trans: 0.2, size: 0.4 });
M('petal', null, [0.7, 0.7, 0.7], { rough: 0.6, trans: 0.5, sheen: 0.4 });
M('sponge', 'rock', [0.45, 0.33, 0.16], { rough: 0.95, size: 0.25 });
M('choc', null, [0.06, 0.025, 0.012], { rough: 0.35 });
M('bone', 'trim', [0.5, 0.45, 0.36], { rough: 0.6, size: 0.5, bump: 0.4 });

// ---- textiles
M('linen', 'cloth', [0.66, 0.65, 0.61], { rough: 0.92, sheen: 0.4, size: 0.4 });
M('sheet', 'cloth', [0.62, 0.61, 0.57], { rough: 0.92, sheen: 0.35, size: 0.45 });
M('muslin', 'cloth', [0.74, 0.72, 0.67], { rough: 0.9, sheen: 0.3, size: 0.5, trans: 0.9 });
M('towel', 'cloth', [0.68, 0.67, 0.64], { rough: 1, sheen: 0.6, size: 0.25, bump: 1.6 });
M('wool', 'cloth', [0.6, 0.6, 0.6], { rough: 0.95, sheen: 0.4, size: 0.6 });
M('velvet', 'cloth', [0.6, 0.6, 0.6], { rough: 0.85, sheen: 0.6, size: 0.3 });
M('brocade', 'damask', [0.6, 0.6, 0.6], { rough: 0.7, sheen: 0.6, size: 0.6 });
M('leather', 'leather', [0.6, 0.56, 0.52], { rough: 0.48, size: 0.5 });
M('fringe', 'straw', [0.42, 0.3, 0.14], { rough: 0.75, size: 0.25, sheen: 0.4 });

// ---- hospital
M('lime', 'plaster', [0.46, 0.435, 0.39], { rough: 0.9, macro: 0.5 });
M('lime2', 'plaster', [0.4, 0.385, 0.35], { rough: 0.9, macro: 0.5 });
M('hstone', 'ashlar', [0.34, 0.315, 0.275], { rough: 0.85, macro: 0.7, size: 3.4 });
M('htrim', 'trim', [0.4, 0.37, 0.32], { rough: 0.72, macro: 0.4, bump: 0.5 });
M('hcarve', 'carving', [0.38, 0.35, 0.3], { rough: 0.8, macro: 0.4, size: 0.8 });
M('hfloor', 'planks', [0.15, 0.108, 0.074], { rough: 0.48, wood: true, macro: 0.6, size: 3.4, bump: 0.7 });
M('hflags', 'flags', [0.24, 0.22, 0.19], { rough: 0.5, macro: 0.8, size: 4 });
M('sage', 'plaster', [0.3, 0.33, 0.29], { rough: 0.9, macro: 0.5 });
M('paintw', 'wood', [0.46, 0.45, 0.41], { rough: 0.5, wood: true, macro: 0.2, bump: 0.3 });
M('htrim2', 'trim', [0.27, 0.25, 0.215], { rough: 0.75, macro: 0.4, bump: 0.5 });
M('paints', 'wood', [0.2, 0.25, 0.21], { rough: 0.5, wood: true, macro: 0.2, bump: 0.3 });
M('bediron', null, [0.05, 0.052, 0.05], { rough: 0.42, metal: 0.5 });

// ---- staff room
M('spanel', 'panel', [0.062, 0.037, 0.023], { rough: 0.45, macro: 0.35 });
M('sfloor', 'parquet', [0.065, 0.042, 0.027], { rough: 0.48, macro: 0.8 });
M('swall', 'damask', [0.055, 0.065, 0.048], { rough: 0.85, sheen: 0.2, size: 1.1, macro: 0.7 });
M('swall2', 'damask', [0.1, 0.035, 0.03], { rough: 0.85, sheen: 0.25, size: 1.1, macro: 0.6 });
M('sceil', 'plaster', [0.13, 0.11, 0.085], { rough: 0.9, macro: 0.8 });
M('sstone', 'trim', [0.11, 0.098, 0.083], { rough: 0.78, macro: 0.7 });
M('scarve', 'carving', [0.105, 0.093, 0.08], { rough: 0.8, macro: 0.6 });
M('sculpt', 'trim', [0.1, 0.095, 0.088], { rough: 0.82, macro: 0.7, size: 1.1, bump: 0.6 });
M('baize', 'cloth', [0.03, 0.08, 0.05], { rough: 0.9, sheen: 0.4 });

// ---- prefects' bath
M('marble', 'marble', [0.8, 0.79, 0.765], { mode: 'marble', color2: [0.55, 0.55, 0.56], rough: 0.24, size: 2.4 });
M('marble2', 'marble', [0.66, 0.645, 0.615], { mode: 'marble', color2: [0.45, 0.44, 0.43], rough: 0.3, size: 2.0 });
M('marbleg', 'marble', [0.06, 0.11, 0.1], { mode: 'marble', color2: [0.3, 0.36, 0.32], rough: 0.22, size: 2 });
M('marbles', 'marble', [0.34, 0.36, 0.36], { mode: 'marble', color2: [0.55, 0.55, 0.53], rough: 0.24, size: 2 });
M('marblek', 'marble', [0.03, 0.032, 0.036], { mode: 'marble', color2: [0.32, 0.3, 0.27], rough: 0.22, size: 2 });
M('marbler', 'marble', [0.24, 0.12, 0.09], { mode: 'marble', color2: [0.5, 0.42, 0.36], rough: 0.24, size: 2 });
M('bceil', 'plaster', [0.6, 0.585, 0.55], { rough: 0.85, macro: 0.4 });
M('bsky', 'plaster', [0.07, 0.12, 0.15], { rough: 0.85, macro: 0.6 });
M('bcarve', 'carving', [0.6, 0.58, 0.55], { rough: 0.4, size: 0.6, bump: 0.7 });
M('teak', 'wood', [0.2, 0.11, 0.05], { rough: 0.4, wood: true, macro: 0.3 });

// ---- derelict washroom
M('mstone', 'bigashlar', [0.13, 0.135, 0.13], { rough: 0.82, macro: 1, size: 4.4 });
M('mtrim', 'trim', [0.125, 0.132, 0.122], { rough: 0.75, macro: 0.8, size: 2.6 });
M('mvault', 'ashlar', [0.085, 0.09, 0.085], { rough: 0.9, macro: 1, size: 2.8 });
M('mwood', 'wood', [0.1, 0.085, 0.068], { rough: 0.8, wood: true, macro: 0.6 });
M('slime', 'earth', [0.04, 0.05, 0.025], { rough: 0.6, macro: 1, size: 1.2 });
M('still', null, [0.012, 0.016, 0.014], { rough: 0.06, spec: 0.6 });
M('rag', 'cloth', [0.2, 0.19, 0.16], { rough: 1, size: 0.4 });

// ====================================================================== patterned (see shader.js)
export const POOL = { hw: 3.0, hl: 8.0, r: 1.6, depth: 1.5 };
// 30 bath water
P('water', 30, [POOL.hw, POOL.hl, POOL.r], null, [0.03, 0.1, 0.11], { rough: 0.06, spec: 0.6 });
// 31 foam
P('foam', 31, [0, 0, 0], null, [0.72, 0.72, 0.72], { rough: 0.55, trans: 0.5, sheen: 0.5 });
// 32 marble slabs: [w, h, variant]
P('mslab', 32, [1.5, 0.9, 0], 'marble', [0.74, 0.73, 0.71], { mode: 'marble', color2: [0.5, 0.5, 0.51], rough: 0.28, size: 3 });
P('mfloor', 32, [1.2, 1.2, 1], 'checker', [0.66, 0.65, 0.625], { mode: 'checker', color2: [0.46, 0.46, 0.45], rough: 0.24, size: 4.8 }, { params: [12, 1 / 3] });
// 33 mosaic: [scale, variant]
P('mosaic', 33, [1, 0, 0], 'tiles', [0.6, 0.7, 0.7], { rough: 0.3 });
P('mosaic2', 33, [1, 1, 0], 'tiles', [0.7, 0.65, 0.55], { rough: 0.3 });
// 34 stained glass from atlas / 35 procedural leaded glass
P('art_glass', 34, [1.0, 0, 0], 'glass', [1, 1, 1], { mode: 'window', emit: 1.6, p: 1 });
P('art_glass2', 34, [0.6, 1, 0], 'glass', [1, 1, 1], { mode: 'window', emit: 1.3, p: 1 });
P('art', 36, [0, 0, 0], 'chart', [0.9, 0.88, 0.85], { rough: 0.6 });
P('art_oil', 36, [1, 0, 0], 'tapestry', [0.8, 0.8, 0.8], { rough: 0.45 });
P('art_cloth', 36, [2, 0, 0], 'tapestry', [0.9, 0.9, 0.9], { rough: 0.95, sheen: 0.3 });
P('leaded', 35, [0, 0, 0], null, [0.5, 0.5, 0.5], { mode: 'window', emit: 1 });
P('leaded2', 35, [1, 0, 0], null, [0.5, 0.5, 0.5], { mode: 'window', emit: 0.8 });
P('leaded3', 35, [2, 0, 0], null, [0.5, 0.5, 0.5], { mode: 'window', emit: 0.6 });
// 37 peeling paint over wood
P('peel', 37, [0.43, 0, 0], 'wood', [0.13, 0.17, 0.145], { rough: 0.7, wood: true, macro: 0.8 });
P('peel2', 37, [0.5, 0, 0], 'wood', [0.19, 0.19, 0.16], { rough: 0.7, wood: true, macro: 0.8 });
// 38 old glazed tiles
P('otile', 38, [0.2, 0.15, 0], 'checker', [0.2, 0.21, 0.185], { mode: 'checker', color2: [0.27, 0.28, 0.25], rough: 0.3, size: 0.8 });
// 39 wet stone floor
P('wfloor', 39, [1, 0, 0], 'flags', [0.085, 0.088, 0.082], { rough: 0.4, macro: 1, size: 4 });
// 40 foxed mirror
P('mirror', 40, [1, 0, 0], null, [0.55, 0.57, 0.55], { mode: 'mirror', rough: 0.2, metal: 1 });
P('mirror2', 40, [0.15, 0, 0], null, [0.75, 0.75, 0.73], { mode: 'mirror', rough: 0.06, metal: 1 });
// 41 grimy porcelain
P('china_old', 41, [1, 0, 0], null, [0.4, 0.39, 0.35], { rough: 0.25 });
// 42 woven patterns: variant
P('tartan', 42, [0, 0, 0], 'cloth', [0.5, 0.5, 0.5], { rough: 0.95, sheen: 0.4 });
P('ticking', 42, [1, 0, 0], 'cloth', [0.6, 0.6, 0.58], { rough: 0.95, sheen: 0.3 });
P('blanket', 42, [2, 0, 0], 'cloth', [0.6, 0.6, 0.6], { rough: 0.95, sheen: 0.4 });
P('towel2', 42, [3, 0, 0], 'cloth', [0.68, 0.67, 0.64], { rough: 1, sheen: 0.5, size: 0.25 });
// 43 rug
P('rug', 43, [0, 0, 0], 'cloth', [0.16, 0.04, 0.03], { rough: 0.95, sheen: 0.3 });
P('rug2', 43, [1, 0, 0], 'cloth', [0.05, 0.07, 0.1], { rough: 0.95, sheen: 0.3 });
P('rug3', 43, [2, 0, 0], 'cloth', [0.2, 0.2, 0.18], { rough: 0.95, sheen: 0.3 });
P('rug4', 43, [3, 0, 0], 'cloth', [0.06, 0.09, 0.06], { rough: 0.95, sheen: 0.3 });
// 44 lamplit shade
P('silk', 44, [0, 0, 0], null, [0.4, 0.3, 0.2], { mode: 'glow', emit: 1.0, grouped: 1, floorGlow: 0.3 });
// 45 damp plaster
P('dampwall', 45, [1, 0, 0], 'plaster', [0.16, 0.17, 0.145], { rough: 0.9, macro: 1 });
// 46 caustic-lit ceiling / painted vault
P('vaultp', 46, [1.5, 1.5, 0], 'plaster', [0.16, 0.25, 0.3], { rough: 0.85, macro: 0.6 });
// 47 jewels
P('jewel', 47, [0, 0, 0], null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.06, emit: 0.4, spec: 1 });
// 48 still puddle water in basins
P('basinw', 48, [0, 0, 0], null, [0.02, 0.03, 0.03], { rough: 0.06, spec: 0.6 });

// 49 polished bath gold: [env gain]
P('bgold', 49, [1.5, 0, 0], null, [1.0, 0.7, 0.28], { rough: 0.22, metal: 1 });
P('bgilt', 49, [1.1, 0, 0], null, [0.8, 0.57, 0.26], { rough: 0.38, metal: 1 });
// 51 inlaid roundel: [1/radius]
P('roundel', 51, [0.5, 0, 0], null, [0.6, 0.58, 0.55], { rough: 0.22 });

// ---- translucent
F('bubble', 1, [0, 0, 0], [0.6, 0.65, 0.7], { opacity: 0.06 });
F('jet', 2, [0, 0, 0], [0.3, 0.4, 0.45], { opacity: 0.3 });
F('steam', 3, [0, 0, 0], [0.5, 0.5, 0.5], { opacity: 0.0 });
F('gauze', 4, [0, 0, 0], [0.6, 0.58, 0.54], { opacity: 0.3 });
F('caustic', 5, [0, 0, 0], [0.5, 0.6, 0.6], { opacity: 0.0 });
F('gobo', 7, [0, 0, 0], [0.5, 0.5, 0.5], { opacity: 0.0 });
F('drip', 9, [0, 0, 0], [0.5, 0.5, 0.5], { opacity: 0.0 });
F('spill', 6, [0, 0, 0], [0.5, 0.5, 0.5], { opacity: 0.0 });
