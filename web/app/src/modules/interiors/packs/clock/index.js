// Content pack `clock`: Owlery, clock room, belfry, Astronomy classroom and summit deck.
import './common.js';
import owlery from './owlery.js';
import clock_room, { onBell } from './clockroom.js';
import belfry, { hookBells } from './belfry.js';
import { registerAstro } from './astro.js';
import astronomy_classroom, { registerClass } from './classroom.js';
import astronomy_deck from './deck.js';

export default {
  kit(K) { registerAstro(K); registerClass(K); },
  init(W, ctx) { hookBells(W, ctx, onBell); },
  rooms: { owlery, clock_room, belfry, astronomy_classroom, astronomy_deck },
  cores: { west_tower: { tread: 'trim', soffit: 'rubble', newel: 'trim', rail: 'iron' } },
};
