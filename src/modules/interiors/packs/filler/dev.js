// filler: procedural furnishing for every generated room in the castle.
import { defaultFixtures, genericDress } from '../../lib.js';
import './mats.js';
import { Ctx, COST, TINT } from './space.js';
import { kitFurniture } from './kit_furn.js';
import { kitTheme } from './kit_theme.js';
import { TRIS } from './costs.js';
import { planFor, kindOf, assignAll, resetPlans, styleHook, lookHook } from './plan.js';
import { lightRoom, lightCorridor, interactables, views } from './light.js';
import { classroom } from './classroom.js';
import { office, study, quarters } from './living.js';
import { store, cellar } from './stores.js';
import { disused, attic } from './decay.js';
import { gallery, corridor, landing, towerRoom } from './public.js';

const BUILD = { classroom, office, study, quarters, store, cellar, disused, attic, gallery, corridor, landing, tower_room: towerRoom };

function generic(R) {
  if (R.S.outdoor || R.area < 10) return;
  if (!kindOf(R.kind)) { genericDress(R); return; }
  const plan = planFor(R.S);
  const C = new Ctx(R, plan);
  R._filler = C;
  const b = BUILD[plan.kind];
  if (b) b(C);
}

function fixtures(R, custom) {
  const C = R._filler;
  if (custom || R.kind === 'passage' || !C) { defaultFixtures(R, custom); return; }
  if (C.kind === 'corridor') { lightCorridor(C); interactables(C, { flames: 0, moves: C.chance(0.7) ? 1 : 0, breaks: 1, flameLight: false }); }
  else { lightRoom(C); interactables(C, C.inter || {}); views(C); }
  if (R.rec.lights.length > 8) R.rec.lights.length = 8;
}

export default {
  kit(K) {
    kitFurniture(K); kitTheme(K);
    for (const k in TRIS) COST.set(k, TRIS[k]);
    for (const [n, t] of Object.entries({ book: 'bk', tome: 'bk', vase: 'z', jug: 'z', shards: 'z', jar: 'gl', bottle: 'gl', flask: 'gl', armchair: 'k', sofa: 'k', crystal_ball: 'm', orb_lamp: 'l', apple: 'p', owl: 'owl', teapot: 'z' })) TINT.set(n, t);
  },
  pre(W) { resetPlans(); assignAll(W.L.spaces.filter((S) => !W.builders.has(S.id))); },
  styleHook, lookHook, generic, fixtures,
};
