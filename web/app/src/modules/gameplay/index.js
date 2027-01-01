// Gameplay, UI and debug workstream. Provides the `gameplay` service.
// See docs/status/gameplay.md for the key map and public API.
import { createGame } from './app.js';

export default {
  id: 'gameplay',
  order: 90,
  deps: ['gameplay-audio'],
  alwaysUpdate: true,
  async init(ctx) {
    this.game = await createGame(ctx);
    ctx.services.provide('gameplay', this.game.api);
  },
  update(dt) { this.game.frame(dt); },
  lateUpdate() { this.game.late(); },
};
