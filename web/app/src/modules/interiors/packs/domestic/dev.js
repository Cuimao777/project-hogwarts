// Domestic pack: the kitchens, their passages, the cellars and the way to Hufflepuff.
import './common.js';
import { installShader } from './shader.js';
import { registerFood } from './food.js';
import { registerWare } from './ware.js';
import { registerFixtures } from './fixtures.js';
import { registerPieces } from './pieces.js';
import { kitchens } from './kitchen.js';
import { passages, paintingDoor } from './passages.js';
import { cellars } from './cellars.js';
import { burrows, registerBurrow, preBurrow, setupBurrow, initDoors } from './burrow.js';

export default {
  kit(K) { registerFood(K); registerWare(K); registerFixtures(K); registerPieces(K); registerBurrow(K); },
  pre: preBurrow,
  setup: setupBurrow,
  async init(W, ctx) { initDoors(W); paintingDoor(W); try { await installShader(W, ctx); } catch (e) { console.warn('[domestic] shader', e); } },
  doors: { hufflepuff_barrels: { none: true, plain: true }, kitchen_door: { none: true } },
  rooms: { kitchens, ...passages, cellars, ...burrows },
};
