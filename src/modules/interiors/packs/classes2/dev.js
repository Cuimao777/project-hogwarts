// Content pack `classes2`: Transfiguration, the Deputy Head's study, Ancient Runes and Classroom Eleven.
import './mats.js';
import { installShader } from './shader.js';
import { registerKit } from './kit.js';
import transfiguration_classroom, { preTransfig } from './transfig.js';
import mcgonagall_study, { preStudy } from './study.js';
import runes_classroom, { preRunes } from './runes.js';
import { registerRuneKit } from './runekit.js';
import classroom_eleven from './forest.js';
import { registerWoodKit } from './woodkit.js';

export default {
  kit(K) { registerKit(K); registerRuneKit(K); registerWoodKit(K); },
  pre(W) { preTransfig(W); preStudy(W); preRunes(W); },
  async init(W, ctx) { try { await installShader(W, ctx); } catch (e) { console.warn('[classes2] shader', e); } },
  rooms: { transfiguration_classroom, mcgonagall_study, runes_classroom, classroom_eleven },
  doors: { door_316: { style: 'oak' }, door_54: { style: 'fine' }, door_488: { style: 'heavy' }, door_433: { style: 'oak' } },
};
