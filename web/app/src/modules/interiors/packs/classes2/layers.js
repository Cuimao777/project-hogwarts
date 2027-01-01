// Registry of painted texture layers. Pure data so geometry code can address layers without a GPU.
// group: which room needs the layer (painted on demand).
export const ART_SIZE = 1024;
export const LAYERS = [
  // tartans (tileable)
  ['tartan_red', 'mcg'], ['tartan_green', 'mcg'], ['tartan_grey', 'mcg'],
  // transfiguration
  ['board_a', 'mcg'], ['board_b', 'mcg'], ['board_c', 'mcg'], ['board_d', 'mcg'],
  ['chart_a', 'mcg'], ['chart_b', 'mcg'], ['wheel', 'mcg'],
  ['paint_loch', 'mcg'], ['paint_glen', 'mcg'], ['smalls', 'mcg'], ['banner', 'mcg'], ['rug_mcg', 'mcg'],
  // runes
  ['stone_a', 'rune'], ['stone_b', 'rune'], ['stone_c', 'rune'], ['stone_d', 'rune'],
  ['tablet', 'rune'], ['tablet_b', 'rune'], ['frieze', 'rune'], ['circle', 'rune'],
  ['glyphs', 'rune'], ['script', 'rune'], ['rchart', 'rune'], ['rboard', 'rune'], ['rubbing', 'rune'],
  // forest
  ['leaves', 'wood'], ['ferns', 'wood'], ['floor', 'wood'], ['rings', 'wood'],
];
export const L = Object.fromEntries(LAYERS.map(([n], i) => [n, i]));

/** Sub-rectangles inside atlas layers: [layer, u0, v0, u1, v1] with v up (0 = bottom). */
const cell = (n, i, j, nx, ny, pad = 0.004) => [L[n], i / nx + pad, j / ny + pad, (i + 1) / nx - pad, (j + 1) / ny - pad];
export const full = (n) => [L[n], 0.002, 0.002, 0.998, 0.998];
export const SMALL = {
  clock: cell('smalls', 0, 1, 2, 2), tin: cell('smalls', 1, 1, 2, 2), match: cell('smalls', 0, 0, 4, 4), match2: cell('smalls', 1, 0, 4, 4),
  notice: cell('smalls', 0, 1, 4, 4), page: cell('smalls', 1, 1, 4, 4), cat: cell('smalls', 1, 0, 2, 2),
};
export const glyphCell = (i) => cell('glyphs', i % 6, 5 - (Math.floor(i / 6) % 6), 6, 6, 0.002);
export const SCRIPT = { a: cell('script', 0, 0, 2, 2), b: cell('script', 1, 0, 2, 2), c: cell('script', 0, 1, 2, 2), d: cell('script', 1, 1, 2, 2) };
export const RUB = { a: cell('rubbing', 0, 0, 2, 1), b: cell('rubbing', 1, 0, 2, 1) };
export const LEAF = { a: cell('leaves', 0, 1, 2, 2), b: cell('leaves', 1, 1, 2, 2), c: cell('leaves', 0, 0, 2, 2), d: cell('leaves', 1, 0, 2, 2) };
export const FERN = { fern: [L.ferns, 0.004, 0.004, 0.496, 0.996], grass: cell('ferns', 1, 1, 2, 2), ivy: cell('ferns', 1, 0, 2, 2) };
export const RINGS = { cut: cell('rings', 0, 0, 1, 1) };

/** Runtime state shared between the shader installer and builders. */
export const ART = { live: false, need: () => {}, set: () => {}, cfg: new Float32Array(16) };
