// Tower of Stairs: the great well and its moving staircases.
import './mats.js';
import { setupWell } from './setup.js';
import { initView } from './view.js';

export default {
  setup(W) { setupWell(W); },
  init(W, ctx) { initView(W, ctx); },
};
