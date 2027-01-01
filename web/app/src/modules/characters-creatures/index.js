// Creatures workstream: owls, the giant squid, ghosts and the wider ecosystem.
import { createCreatures, prepareCreatures } from './main.js';
import { warmTextures } from './core/textures.js';

export default {
  id: 'characters-creatures',
  order: 55,
  alwaysUpdate: true,
  async prepare(ctx) { try { return prepareCreatures(ctx); } catch { return null; } },
  warm(ctx) { ctx.gpu.claimLabels?.(ctx.id, 'creatures.'); warmTextures(ctx); },
  async init(ctx) { this.c = await createCreatures(ctx); },
  start() { return this.c?.start(); },
  update(dt) { this.c?.update(dt); },
};
