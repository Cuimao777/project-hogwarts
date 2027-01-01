// Materials and palettes for the filler pack.
import { defineMat, lerp, clamp } from '../../lib.js';

// Neutral bases that take per-instance or vertex tints.
export const WOOD0 = [0.34, 0.25, 0.17];
export const CLOTH0 = [0.62, 0.6, 0.57];
defineMat('filler_wood', 'wood', WOOD0, { rough: 0.55, wood: true, macro: 0.35 });
defineMat('filler_woodp', 'wood', WOOD0, { rough: 0.36, wood: true, macro: 0.25 });
defineMat('filler_woodr', 'wood', WOOD0, { rough: 0.8, wood: true, macro: 0.6 });
defineMat('filler_panel', 'panel', WOOD0, { rough: 0.5, macro: 0.3, size: 1.6 });
defineMat('filler_planks', 'planks', WOOD0, { rough: 0.75, wood: true, macro: 0.5, size: 1.6 });
defineMat('filler_cloth', 'cloth', CLOTH0, { rough: 0.95, sheen: 0.45 });
defineMat('filler_velvet', 'cloth', CLOTH0, { rough: 0.82, sheen: 0.9, size: 0.3 });
defineMat('filler_damask', 'damask', CLOTH0, { rough: 0.75, sheen: 0.6, size: 0.6 });
defineMat('filler_quilt', 'quilt', CLOTH0, { rough: 0.9, sheen: 0.4, size: 0.8 });
defineMat('filler_weave', 'cloth', CLOTH0, { rough: 0.97, sheen: 0.25, size: 1.1, macro: 0.5 });
defineMat('filler_leather', 'leather', [0.5, 0.46, 0.42], { rough: 0.5 });
defineMat('filler_paint', 'plaster', [0.7, 0.7, 0.7], { rough: 0.55, size: 0.9, bump: 0.25 }); // canvas for painted pictures
defineMat('filler_glaze', null, [0.7, 0.7, 0.68], { rough: 0.22 });
defineMat('filler_matte', 'trim', [0.7, 0.7, 0.7], { rough: 0.8, size: 0.8, bump: 0.4 });
defineMat('filler_leaf', 'leaves', [0.42, 0.42, 0.38], { rough: 0.7, trans: 0.35, size: 0.5 });

// Fixed materials.
defineMat('filler_brass', 'metal', [0.62, 0.44, 0.2], { rough: 0.38, metal: 1, size: 0.6, bump: 0.5 });
defineMat('filler_gilt', 'metal', [0.7, 0.5, 0.22], { rough: 0.4, metal: 0.9, size: 0.5, bump: 0.4 });
defineMat('filler_iron', 'metal', [0.09, 0.085, 0.08], { rough: 0.6, metal: 0.65, size: 0.7 });
defineMat('filler_copper', 'metal', [0.66, 0.36, 0.22], { rough: 0.38, metal: 1, size: 0.6, bump: 0.5 });
defineMat('filler_pewter', 'metal', [0.36, 0.36, 0.35], { rough: 0.45, metal: 0.9, size: 0.5 });
defineMat('filler_steel', 'metal', [0.42, 0.43, 0.44], { rough: 0.38, metal: 0.95, size: 0.6, bump: 0.4 });
defineMat('filler_verdigris', 'metal', [0.14, 0.22, 0.18], { rough: 0.6, metal: 0.5 });
defineMat('filler_marble', 'marble', [0.46, 0.44, 0.4], { mode: 'marble', color2: [0.26, 0.25, 0.24], rough: 0.3, size: 1.5 });
defineMat('filler_stone', 'trim', [0.3, 0.28, 0.25], { rough: 0.75, macro: 0.5, size: 1.2, bump: 0.5 });
defineMat('filler_chalk', null, [0.5, 0.5, 0.47], { rough: 0.95 });
defineMat('filler_ink', null, [0.05, 0.035, 0.025], { rough: 0.9 });
defineMat('filler_slate', 'trim', [0.035, 0.042, 0.04], { rough: 0.75, size: 1.5, bump: 0.3 });
defineMat('filler_ivory', null, [0.6, 0.55, 0.45], { rough: 0.35 });
defineMat('filler_crock', 'trim', [0.3, 0.25, 0.19], { rough: 0.45, size: 0.6, bump: 0.3 });
defineMat('filler_linen', 'cloth', [0.5, 0.47, 0.41], { rough: 0.95, sheen: 0.4 });
defineMat('filler_dust', 'cloth', [0.33, 0.31, 0.27], { rough: 0.97, sheen: 0.3, macro: 0.8, size: 0.8 });
defineMat('filler_canvas', 'cloth', [0.3, 0.26, 0.2], { rough: 0.95, sheen: 0.3, macro: 0.5 });
defineMat('filler_parch', 'plaster', [0.46, 0.37, 0.24], { rough: 0.85, size: 0.8, bump: 0.3 });
defineMat('filler_paper', 'paper', [0.8, 0.76, 0.7], { rough: 0.85 });
defineMat('filler_chart', 'chart', [0.78, 0.72, 0.64], { rough: 0.75 });
defineMat('filler_straw', 'straw', [0.28, 0.21, 0.11], { rough: 0.9, macro: 0.8 });
defineMat('filler_moss', 'earth', [0.05, 0.065, 0.025], { rough: 0.95, size: 1.6, macro: 1 });
defineMat('filler_char', 'bark', [0.03, 0.027, 0.025], { rough: 0.95, size: 0.8 });
defineMat('filler_ash', 'earth', [0.09, 0.085, 0.08], { rough: 1, size: 1.5 });
defineMat('filler_soil', 'earth', [0.07, 0.05, 0.035], { rough: 0.95, size: 1 });
defineMat('filler_puddle', null, [0.015, 0.016, 0.017], { rough: 0.07, spec: 0.6 });
defineMat('filler_water', null, [0.02, 0.04, 0.04], { rough: 0.06, spec: 0.7 });
defineMat('filler_glass', null, [0.1, 0.12, 0.11], { mode: 'glassT', rough: 0.05, opacity: 0.08, cls: 'transparent' });
defineMat('filler_jar', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.15, emit: 0.03, spec: 0.6 });
defineMat('filler_brew', null, [0.1, 0.1, 0.1], { mode: 'liquid', emit: 0.45, rough: 0.4, spec: 0.2 });
defineMat('filler_lamp', null, [0.35, 0.26, 0.18], { mode: 'glow', emit: 1.1, grouped: 1 });
defineMat('filler_shade', null, [0.4, 0.3, 0.2], { mode: 'glow', emit: 0.5, grouped: 1 });
defineMat('filler_wax', null, [0.42, 0.3, 0.17], { mode: 'glow', emit: 0.55, rough: 0.5, grouped: 1 });
defineMat('filler_ember', null, [0.1, 0.08, 0.06], { mode: 'glow', emit: 0.3, rough: 0.4 });
defineMat('filler_faint', null, [0.12, 0.12, 0.1], { mode: 'glow', emit: 0.12, rough: 0.6 });
defineMat('filler_glow', null, [0.1, 0.1, 0.1], { mode: 'glow', emit: 1.4 });
defineMat('filler_swirl', null, [0.1, 0.1, 0.1], { mode: 'swirl', emit: 0.6, rough: 0.15 });
defineMat('filler_coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.5, size: 0.6, rough: 0.9 });
defineMat('filler_sky', null, [0.008, 0.012, 0.03], { mode: 'stars', emit: 0.8 });
defineMat('filler_mirror', null, [0.22, 0.22, 0.21], { mode: 'mirror', rough: 0.12, metal: 1 });
defineMat('filler_globe', 'marble', [0.2, 0.24, 0.2], { mode: 'marble', color2: [0.42, 0.33, 0.18], rough: 0.35, size: 1.1 });
defineMat('filler_globe2', 'marble', [0.03, 0.05, 0.12], { mode: 'marble', color2: [0.5, 0.38, 0.18], rough: 0.3, size: 1.2 });
defineMat('filler_rooflight', null, [0.5, 0.5, 0.5], { mode: 'window', emit: 0.8 });

// Architecture variants.
const DW = (n, c) => defineMat('filler_wall_' + n, 'damask', c, { rough: 0.88, sheen: 0.15, size: 0.9, macro: 0.8, bump: 0.3 });
DW('green', [0.055, 0.075, 0.055]); DW('red', [0.12, 0.05, 0.04]); DW('blue', [0.05, 0.062, 0.095]); DW('gold', [0.19, 0.145, 0.085]); DW('teal', [0.05, 0.08, 0.08]);
defineMat('filler_brick', 'brick', [0.15, 0.09, 0.065], { rough: 0.9, macro: 0.9 });
defineMat('filler_panel_green', 'panel', [0.05, 0.075, 0.055], { rough: 0.5, macro: 0.4 });
defineMat('filler_panel_red', 'panel', [0.11, 0.04, 0.03], { rough: 0.45, macro: 0.4 });
defineMat('filler_panel_blue', 'panel', [0.045, 0.06, 0.09], { rough: 0.5, macro: 0.4 });
defineMat('filler_panel_honey', 'panel', [0.2, 0.12, 0.055], { rough: 0.5, macro: 0.4 });
defineMat('filler_panel_grey', 'panel', [0.12, 0.11, 0.1], { rough: 0.75, macro: 0.8 });
defineMat('filler_boards_honey', 'planks', [0.18, 0.11, 0.055], { rough: 0.6, macro: 0.8, wood: true });
defineMat('filler_boards_grey', 'planks', [0.11, 0.1, 0.09], { rough: 0.8, macro: 1, wood: true });
defineMat('filler_parquet_dark', 'parquet', [0.09, 0.055, 0.035], { rough: 0.5, macro: 0.7 });
defineMat('filler_parquet_light', 'parquet', [0.17, 0.11, 0.06], { rough: 0.5, macro: 0.7 });
defineMat('filler_checker', 'checker', [0.24, 0.215, 0.18], { mode: 'checker', color2: [0.1, 0.07, 0.055], rough: 0.45, macro: 0.6 });
defineMat('filler_checker2', 'checker', [0.22, 0.215, 0.2], { mode: 'checker', color2: [0.08, 0.085, 0.08], rough: 0.45, macro: 0.6 });
defineMat('filler_tiles', 'tiles', [0.36, 0.34, 0.32], { rough: 0.65, macro: 0.9 });
defineMat('filler_navy', 'plaster', [0.035, 0.042, 0.07], { rough: 0.85, macro: 0.8 });
defineMat('filler_inlay', 'marble', [0.025, 0.03, 0.045], { mode: 'marble', color2: [0.12, 0.12, 0.14], rough: 0.4, size: 2 });
defineMat('filler_sigil', null, [0.1, 0.1, 0.1], { mode: 'glow', emit: 0.45, rough: 0.6 });
defineMat('filler_ceil_red', 'plaster', [0.14, 0.05, 0.04], { rough: 0.85, macro: 0.6 });

// ------------------------------------------------------------------ helpers
export const mul = (c, k) => [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const grey = (c, t) => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return mix(c, [l, l, l], t); };
/** Tint that turns a neutral base into the wanted albedo. */
export const tintFor = (alb, base) => [clamp(alb[0] / base[0], 0.03, 1), clamp(alb[1] / base[1], 0.03, 1), clamp(alb[2] / base[2], 0.03, 1)];
export const wt = (alb) => tintFor(alb, WOOD0);
export const ct = (alb) => tintFor(alb, CLOTH0);

// Wood albedos.
export const WOODS = {
  oak: [0.13, 0.078, 0.042], dark: [0.07, 0.043, 0.026], light: [0.22, 0.145, 0.08], walnut: [0.095, 0.052, 0.03],
  mahogany: [0.13, 0.045, 0.026], honey: [0.28, 0.16, 0.06], pine: [0.3, 0.21, 0.12], ash: [0.24, 0.19, 0.13],
  grey: [0.14, 0.125, 0.105], raw: [0.2, 0.15, 0.1], ebony: [0.04, 0.03, 0.026], cherry: [0.17, 0.075, 0.04],
  green: [0.06, 0.1, 0.07], blue: [0.06, 0.08, 0.12], red: [0.16, 0.05, 0.035],
};

// Cloth albedos.
const K = {
  crimson: [0.24, 0.035, 0.03], oxblood: [0.15, 0.03, 0.03], rust: [0.28, 0.1, 0.04], ochre: [0.36, 0.23, 0.07], mustard: [0.32, 0.24, 0.06],
  forest: [0.04, 0.11, 0.06], moss: [0.1, 0.13, 0.05], sage: [0.16, 0.2, 0.14], teal: [0.04, 0.12, 0.13], navy: [0.035, 0.055, 0.13],
  indigo: [0.07, 0.07, 0.17], sky: [0.14, 0.2, 0.3], plum: [0.14, 0.05, 0.11], mauve: [0.22, 0.14, 0.18], rose: [0.32, 0.15, 0.14],
  umber: [0.14, 0.09, 0.055], cream: [0.46, 0.4, 0.3], charcoal: [0.05, 0.05, 0.055], slate: [0.12, 0.14, 0.16], olive: [0.17, 0.16, 0.06],
  bronze: [0.26, 0.16, 0.08], heather: [0.2, 0.12, 0.2],
};
export const CLOTH = K;

// Palettes: a primary, b secondary, c accent, woods, wall tint for plaster, damask wall, panel, rug tint.
const P = (name, a, b, c, woods, wall, damask, panel, rug, light) => ({ name, a: K[a], b: K[b], c: K[c], woods, wall, damask, panel, rug, light: light || [1, 0.6, 0.3] });
export const PALETTES = [
  P('ember', 'crimson', 'ochre', 'cream', ['walnut', 'dark', 'oak'], [0.8, 0.62, 0.52], 'filler_wall_red', 'panel_dark', [1, 0.95, 0.9]),
  P('oxblood', 'oxblood', 'bronze', 'umber', ['mahogany', 'dark', 'ebony'], [0.72, 0.6, 0.52], 'filler_wall_red', 'filler_panel_red', [0.85, 0.75, 0.7]),
  P('forest', 'forest', 'ochre', 'cream', ['oak', 'walnut', 'dark'], [0.6, 0.7, 0.58], 'filler_wall_green', 'filler_panel_green', [0.45, 0.95, 0.7]),
  P('moss', 'moss', 'rust', 'cream', ['oak', 'light', 'cherry'], [0.68, 0.7, 0.55], 'filler_wall_green', 'panel', [0.6, 0.95, 0.6]),
  P('midnight', 'navy', 'bronze', 'sky', ['walnut', 'dark', 'oak'], [0.58, 0.64, 0.76], 'filler_wall_blue', 'filler_panel_blue', [0.4, 0.7, 1], [1, 0.64, 0.36]),
  P('indigo', 'indigo', 'mustard', 'slate', ['dark', 'cherry', 'walnut'], [0.62, 0.62, 0.74], 'filler_wall_blue', 'panel_dark', [0.5, 0.65, 1]),
  P('harvest', 'mustard', 'umber', 'charcoal', ['honey', 'light', 'oak'], [0.85, 0.74, 0.52], 'filler_wall_gold', 'filler_panel_honey', [1, 1, 0.6]),
  P('teal', 'teal', 'ochre', 'cream', ['walnut', 'cherry', 'oak'], [0.56, 0.7, 0.68], 'filler_wall_teal', 'filler_panel_green', [0.4, 0.9, 0.95]),
  P('heather', 'plum', 'sage', 'cream', ['cherry', 'walnut', 'ash'], [0.74, 0.64, 0.7], 'filler_wall_red', 'panel', [0.8, 0.7, 0.95]),
  P('rose', 'rose', 'sage', 'cream', ['ash', 'light', 'honey'], [0.86, 0.7, 0.66], 'filler_wall_gold', 'filler_panel_honey', [1, 0.85, 0.9], [1, 0.62, 0.36]),
  P('autumn', 'rust', 'olive', 'cream', ['oak', 'cherry', 'light'], [0.84, 0.68, 0.5], 'filler_wall_gold', 'panel', [1, 0.9, 0.7]),
  P('slate', 'slate', 'rust', 'cream', ['grey', 'oak', 'dark'], [0.66, 0.68, 0.7], 'filler_wall_blue', 'filler_panel_grey', [0.6, 0.8, 0.95], [1, 0.66, 0.4]),
  P('sage', 'sage', 'mauve', 'cream', ['light', 'ash', 'oak'], [0.68, 0.74, 0.64], 'filler_wall_green', 'filler_panel_honey', [0.6, 0.95, 0.8], [1, 0.66, 0.4]),
  P('leather', 'umber', 'forest', 'ochre', ['dark', 'oak', 'walnut'], [0.76, 0.68, 0.56], 'filler_wall_green', 'panel_dark', [0.8, 0.85, 0.7]),
];
export const palByName = (n) => PALETTES.find((p) => p.name === n) || PALETTES[0];
// Duotone carpets: the stock rug's red channel drives a blend between two palette colours.
for (const p of PALETTES) {
  const field = grey(mul(p.a, 1.05), 0.05), dark = mul(mix(p.a, [0.02, 0.02, 0.03], 0.7), 0.7);
  const hi = field.map((v, i) => Math.max(0, dark[i] + (Math.max(v, dark[i] * 1.8 + 0.02) - dark[i]) / 0.2));
  p.carpet = 'filler_carpet_' + p.name;
  defineMat(p.carpet, 'rug', dark, { mode: 'marble', color2: hi, rough: 0.2, sheen: 0.3, fit: true });
  p.red = p.a[0] > p.a[1] * 1.8;
}

export const BOOKS = [[0.32, 0.08, 0.06], [0.1, 0.17, 0.11], [0.1, 0.12, 0.22], [0.3, 0.18, 0.09], [0.4, 0.3, 0.16], [0.17, 0.11, 0.08], [0.24, 0.1, 0.15], [0.12, 0.2, 0.2], [0.4, 0.2, 0.09]];
export const BREWS = [[0.2, 0.7, 0.28], [0.9, 0.45, 0.08], [0.12, 0.55, 0.55], [0.6, 0.68, 0.12], [0.85, 0.22, 0.08], [0.25, 0.42, 0.85], [0.85, 0.65, 0.25]];
export const GLASSWARE = [[0.2, 0.42, 0.22], [0.55, 0.3, 0.1], [0.18, 0.3, 0.45], [0.45, 0.12, 0.1], [0.4, 0.42, 0.18], [0.16, 0.36, 0.36], [0.5, 0.46, 0.36]];
export const GLAZES = [[0.3, 0.4, 0.62], [0.85, 0.8, 0.68], [0.35, 0.52, 0.4], [0.6, 0.3, 0.2], [0.7, 0.55, 0.3], [0.25, 0.4, 0.42], [0.45, 0.32, 0.25]];
export const GREENS = [[0.14, 0.26, 0.07], [0.1, 0.2, 0.08], [0.2, 0.28, 0.08], [0.12, 0.22, 0.12], [0.24, 0.26, 0.1]];
export const WARM = [1.0, 0.58, 0.28], CANDLE = [1.0, 0.62, 0.32], FIRE = [1.0, 0.48, 0.2], MOON = [0.45, 0.58, 1.0];
