// Courtyards: paving, cloisters and dressing for the seven castle courts.
import { Court } from './courts/site.js';
import { planCloisters, buildCloister } from './courts/cloister.js';
import { Dresser, emitItems, reconcile } from './courts/dress.js';
import { LAYOUTS } from './courts/layouts.js';
import './courts/layouts2.js';
import './courts/layouts3.js';
import { setupMaterials } from './courts/mats.js';
import * as PV from './courts/paving.js';

/** Fallback for any court without a hand-composed layout. */
const GENERIC = {
  lights: 4, pal: ['earlyEnglish', 'trim', 'slate', 'shaft'],
  plan(K, D) {
    D.around('bench', K.cx, K.cz, Math.max(7, K.R * 0.6), 6);
    D.around('lamp', K.cx, K.cz, Math.max(8, K.R * 0.7), 3, { ph: 0.5, search: 3 });
    D.alongWalls(['planter', 'bench'], 4);
  },
  pave(K, g) {
    PV.baseField(K, g, { mat: 'flags' });
    PV.perimeter(K, g);
    for (const s of K.spokes) if (s.len > 5) PV.walk(K, g, K.polar(s.a, 3.5), [s.x, s.z], 2.6);
    PV.medallion(K, g, 'octagon', 3.5);
  },
};

function guard(C, K, what, fn) {
  try { fn(); } catch (e) {
    if (C.strict) { e.message = `${K.id} ${what}: ${e.message}`; throw e; }
    console.error(`[castle] courts failed (${K.id} ${what}):`, e);
    (C.failures ||= []).push(`courts ${K.id} ${what}: ${e.message}`);
  }
}

export function plan(C) {
  const t0 = performance.now();
  const st = (C.courts = { list: [], timing: {} });
  setupMaterials(C);
  for (const c of C.plan.courtyards || []) {
    guard(C, c, 'plan', () => {
      let cfg = LAYOUTS[c.id] || { ...GENERIC, env: { r: c.radius * 1.8, terrain: true, wobble: 2 } };
      const t1 = performance.now();
      if (cfg.prep) cfg = { ...cfg, ...cfg.prep(C, c) };
      const K = new Court(C, c, cfg);
      if (cfg.cloisters) planCloisters(K, cfg.cloisters, cfg.runs || 1);
      const D = new Dresser(K);
      st.list.push(K);
      cfg.plan?.(K, D);
      K.ms = Math.round(performance.now() - t1);
    });
  }
  st.timing.plan = Math.round(performance.now() - t0);
}

export function build(C) {
  if (!C.courts) return;
  const t0 = performance.now();
  const foreign = C.colliders.slice();
  for (const K of C.courts.list) {
    const t1 = performance.now();
    guard(C, K, 'build', () => {
      reconcile(K, foreign);
      K.cfg.adapt?.(K);
      const pal = C.T.palette(...(K.cfg.pal || GENERIC.pal));
      C.each('court_' + K.id, (g, lod) => {
        guard(C, K, 'lod' + lod, () => {
          C.pal = pal;
          K.cfg.pave(K, g);
          g.resetM(); g.reset(); g.tan = 0;
          for (const c of K.cloisters) { buildCloister(K, c); g.resetM(); g.reset(); }
          C.pal = pal;
          emitItems(K);
        });
      }, { dists: [60, 200] });
    });
    K.bms = Math.round(performance.now() - t1);
  }
  C.courts.timing.build = Math.round(performance.now() - t0);
}
