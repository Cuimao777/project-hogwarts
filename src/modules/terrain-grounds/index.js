import { createGrounds } from './main.js';
let G = null;
export default {
  id: 'terrain-grounds',
  order: 15,
  alwaysUpdate: true,
  async init(ctx) { G = await createGrounds(ctx); },
  start() { G?.start(); },
  update(dt) { G?.update(dt); },
};
