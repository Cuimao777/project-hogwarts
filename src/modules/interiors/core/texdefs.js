// Baked texture layer table.
export const TEX = {
  ashlar: 0, rubble: 1, flags: 2, trim: 3, plaster: 4, wood: 5, planks: 6, parquet: 7, panel: 8, metal: 9,
  cloth: 10, leather: 11, marble: 12, brick: 13, books: 14, rug: 15, tapestry: 16, paper: 17, board: 18, straw: 19,
  rock: 20, tiles: 21, damask: 22, carving: 23, wicker: 24, leaves: 25, chart: 26, earth: 27, runes: 28, glass: 29,
  bark: 30, coffer: 31, bigashlar: 32, checker: 33, jars: 34, quilt: 35,
};
export const TEX_COUNT = 36;
// metres covered by one tile
export const TEX_SIZE = {
  ashlar: 4, rubble: 3.2, flags: 4.8, trim: 2, plaster: 4, wood: 1.2, planks: 2.4, parquet: 2.4, panel: 2.4, metal: 1,
  cloth: 0.5, leather: 0.6, marble: 3, brick: 2, books: 1.6, rug: 1, tapestry: 1, paper: 0.5, board: 1, straw: 1.5,
  rock: 5, tiles: 1.6, damask: 0.8, carving: 1.2, wicker: 0.4, leaves: 1, chart: 1, earth: 3, runes: 1.5, glass: 2,
  bark: 1.5, coffer: 2.4, bigashlar: 6, checker: 2.4, jars: 1.6, quilt: 1,
};
// layers whose rgb is a direct colour
export const TEX_DIRECT = new Set(['books', 'rug', 'tapestry', 'board', 'chart', 'glass', 'jars', 'tiles', 'paper']);

