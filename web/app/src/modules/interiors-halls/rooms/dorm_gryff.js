// Gryffindor tower dormitory.
import { PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, bez, qbez, spline, arc2, circle2, opening, offset2, foil } from '../kit.js';
import { corbel, tracery, circleCW } from '../arch.js';
import * as P from '../props.js';
import { iBook, iGoblet, iJug, iVase, iChair, iStool } from '../common.js';
import * as K from './dorm_kit.js';
import { T, mul, tpl, dtpl, Frame, wallFrame, polar, inward, onWall, cylBand, ring, D2R, wrapA } from './dorm_kit.js';
import { BED, gryffFrame, gryffHang, gryffBedding } from './dorm_beds.js';
import { towerPlan, towerFabric } from './dorm_tower.js';

const B = BED.gryffindor;
const RED = '#5e1614', GOLD = '#8a6a38';

export const look = { top: [0.024, 0.018, 0.016], bot: [0.018, 0.012, 0.008], glow: [1.0, 0.55, 0.25], glowK: 0.8, density: 0.3, day: 0.3, winK: 0.9, fill: 0.4, ceil: 0.5, env: 0.9 };

// ------------------------------------------------------------------ fabric
const style = {
  key: 'g', house: 'gryffindor',
  wall: 'dorm_g_wall', floor: 'dorm_g_floor', ceil: 'dorm_g_ceil', trim: 'trim_warm', revealMat: 'trim_warm',
  drumMat: 'dorm_g_wall', drumIn: 'stone_warm', porchMat: 'dorm_g_trim', stepMat: 'dorm_g_trim', wallY0: 0.9,
  reveal: { sx: 0.22, st: 0.12, sb: 0 },
  // the common room draws the carpeted flight rising from it
  skipFlight: (other, W, f) => other === 'gryffindor_common' && !f.up && W.byId.has(other),
  doorShape: 'tudor', plaqueY: 0.56, porchH: 0.95, plaque: 'oak_dark', plaqueMetal: 'gold_old',
  ceilUV: (x, z) => [x * 0.7071 + z * 0.7071, z * 0.7071 - x * 0.7071],
  dress(k, plan, holes) {
    const { R, H } = plan;
    // oak wainscot
    k.m('panel'); cylBand(k, R - 0.03, 0, 1.0, 0, TAU, { rows: 2, v: 0, pen: (a, y) => k.occ(lerp(0.65, 1, y)) });
    k.m('oak_dark');
    ring(k, R, 0.98, [[0, 0.03], [0.02, 0.07], [0.07, 0.08], [0.1, 0.05], [0.1, -0.01]]);
    ring(k, R, 0, [[0, 0.07], [0.14, 0.07], [0.17, 0.02]]);
    // wall plate
    ring(k, R, H - 0.32, [[0, 0], [0.04, 0.16], [0.08, 0.2], [0.32, 0.2]]);
    // window surrounds
    for (const h of holes) onWall(k, h.a, R, h.y, () => {
      const hw = h.hw, top = h.top;
      k.m('trim_warm');
      k.archMould(h.G.inner, [[-0.02, -0.3], [-0.02, 0.06], [0.04, 0.1], [0.16, 0.1], [0.2, 0.04], [0.22, -0.05]], 0);
      // quoins
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const w = i % 2 ? 0.22 : 0.38; k.c(0.85 + k.R() * 0.15); k.rb(s * (hw + 0.2 + w / 2), 0.25 + i * 0.48, 0.02, w, 0.44, 0.08, 0.02, 1, 'z'); }
      k.c(1);
      // lintel and hood
      k.rb(0, top + 0.36, 0.04, hw * 2 + 0.9, 0.3, 0.14, 0.03, 1, 'z');
      k.course(-hw - 0.55, hw + 0.55, top + 0.5, [[0, 0], [0.03, 0.16], [0.1, 0.2], [0.14, 0.2], [0.18, 0]], 0, { caps: true });
      // deep sill
      k.rb(0, -0.07, 0.1, hw * 2 + 0.6, 0.14, 0.36, 0.025);
      for (const s of [-1, 1]) k.tf(s * (hw - 0.1), -0.14, 0, 0, () => corbel(k, 0.2, 0.25, 0.2, { n: 2, boss: false }));
    }, true);
    // ceiling: radial principals on the bay centres, ring purlins, joists
    const nb = plan.bays.length || 9, a0 = plan.bays[0]?.a ?? 0;
    const hub = 1.5, mid = 6.2, by = H - 0.2;
    k.m('oak_dark');
    const beam = PROF.rect(0.26, 0.36, 0.15);
    for (let i = 0; i < nb; i++) {
      const a = a0 + (i / nb) * TAU, c = Math.cos(a), s = Math.sin(a);
      let end = R;
      if (plan.s) for (let r = hub; r < R; r += 0.1) if (Math.hypot(c * r - plan.s.x, s * r - plan.s.z) < plan.drumR) { end = r + 0.1; break; }
      k.c(0.85 + k.R() * 0.15); k.jitterUV();
      k.sweep(beam, [[c * hub, by, s * hub], [c * end, by, s * end]], { closed: true, crease: 50 });
      if (end === R) {
        // curved brace and corbel
        const y0 = H - 1.45;
        k.sweep(PROF.rect(0.18, 0.2, 0.2), qbez([c * (R - 0.12), y0, s * (R - 0.12)], [c * (R - 0.2), by - 0.2, s * (R - 0.2)], [c * (R - 1.5), by - 0.12, s * (R - 1.5)], 7), { closed: true, crease: 60, refFn: () => [-s, 0, c] });
        k.keep(() => { k.m('trim_warm'); k.tf(c * R, y0 + 0.05, s * R, inward(a), () => corbel(k, 0.34, 0.45, 0.3, { n: 3 })); });
      }
      // secondary joists between principals
      for (const f of [1 / 3, 2 / 3]) {
        const b = a + (f / nb) * TAU, cb = Math.cos(b), sb = Math.sin(b);
        let e2 = R; if (plan.s) for (let r = mid; r < R; r += 0.2) if (Math.hypot(cb * r - plan.s.x, sb * r - plan.s.z) < plan.drumR) { e2 = r + 0.1; break; }
        k.bar([cb * mid, H - 0.1, sb * mid], [cb * e2, H - 0.1, sb * e2], 0.13, 0.2);
      }
      const b = a + (0.5 / nb) * TAU;
      k.bar([Math.cos(b) * hub, H - 0.1, Math.sin(b) * hub], [Math.cos(b) * mid, H - 0.1, Math.sin(b) * mid], 0.13, 0.2);
    }
    k.uvOff = [0, 0]; k.c(0.95);
    // polygonal purlin
    for (let i = 0; i < nb; i++) { const p = polar(a0 + (i / nb) * TAU, mid), q = polar(a0 + ((i + 1) / nb) * TAU, mid); k.bar([p[0], by + 0.03, p[1]], [q[0], by + 0.03, q[1]], 0.22, 0.3); }
    // hub ring
    k.lathe2(0, H - 0.5, 0, [[hub - 0.2, 0.5], [hub - 0.2, 0.08], [hub - 0.12, 0], [hub + 0.12, 0], [hub + 0.2, 0.08], [hub + 0.2, 0.5]], { seg: 36, crease: 40 });
    k.m('soot'); k.disc(0, H - 0.3, 0, hub - 0.2, 24, -1);
    k.m('dorm_brass');
    for (let i = 0; i < nb; i++) { const [x, z] = polar(a0 + (i / nb) * TAU, mid); k.lathe2(x, by - 0.3, z, [[0, 0], [0.08, 0.04], [0.13, 0.12], [0.1, 0.16]], { seg: 8, mod: (a) => 1 + 0.15 * Math.cos(a * 4) }); }
  },
  porch(k, out, pw, ph, side) {
    k.m('dorm_g_trim');
    k.archMould(out, PROF.arch(0.55), 0);
    k.courseAlong([[-pw, ph - 0.12, -side], [-pw, ph - 0.12, 0], [pw, ph - 0.12, 0], [pw, ph - 0.12, -side]], PROF.cornice(0.6), { side: 1 });
    for (const s of [-1, 1]) k.rb(s * (pw - 0.12), 0.2, 0.04, 0.3, 0.4, 0.16, 0.03, 1, 'y');
  },
  drumDress(k, plan, Ro, cutA) {
    const o = { out: true, x: plan.s.x, z: plan.s.z }, a0 = plan.s.a + cutA, a1 = plan.s.a + TAU - cutA;
    k.m('panel'); cylBand(k, Ro + 0.03, 0.3, 1.05, a0, a1, o);
    k.m('oak_dark'); ring(k, Ro, 1.02, [[0, 0.03], [0.02, 0.08], [0.07, 0.09], [0.1, 0.05], [0.1, -0.01]], a0, a1, o);
    k.m('trim_warm');
    ring(k, Ro, 3.45, PROF.string(1), a0, a1, o);
  },
};

// ------------------------------------------------------------------ hero: the stove
const FIRE_Y = 0.8;
function stove(k, H) {
  // round stepped hearth
  const from = k.vcount;
  k.m('flag_dark', 0.5);
  k.lathe2(0, 0, 0, [[1.3, 0], [1.3, 0.09], [1.26, 0.12], [0, 0.12]], { seg: 32, crease: 40 });
  k.m('brick', [0.42, 0.4, 0.4]);
  k.lathe2(0, 0.12, 0, [[0.95, 0], [0.95, 0.1], [0.92, 0.13], [0, 0.13]], { seg: 24, crease: 40 });
  k.m('dorm_castiron');
  // stout pedestal
  k.lathe2(0, 0.25, 0, [[0.5, 0], [0.5, 0.06], [0.4, 0.12], [0.3, 0.2], [0.28, 0.3], [0.36, 0.38]], { seg: 20, crease: 50, mod: (a, t) => 1 + 0.06 * Math.cos(a * 10) * Math.sin(t * PI) });
  // bowl
  k.lathe2(0, 0.6, 0, [[0.3, 0], [0.5, 0.08], [0.62, 0.2], [0.66, 0.28], [0.7, 0.3], [0.7, 0.35], [0.63, 0.35], [0.58, 0.25]], { seg: 28, crease: 50 });
  const fy = 0.95;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, c = Math.cos(a), s = Math.sin(a);
    k.pipe([[c * 0.66, fy, s * 0.66], [c * 0.7, fy + 0.12, s * 0.7], [c * 0.68, fy + 0.26, s * 0.68]], 0.016, 4);
  }
  k.torus(0, fy + 0.26, 0, 0.68, 0.024, 32, 5);
  // four heavy columns carrying the hood, with arched braces
  const hy = 2.1;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a);
    k.turn(c * 0.74, 0.9, s * 0.74, 0.045, hy - 0.9, [[1.3, 0], [1.3, 0.05], [0.9, 0.1], [1.2, 0.2], [0.8, 0.3], [0.75, 0.85], [1.1, 0.92], [1.3, 1]], 8);
    k.pipe(qbez([c * 0.4, 0.45, s * 0.4], [c * 0.75, 0.55, s * 0.75], [c * 0.74, 0.92, s * 0.74], 5), 0.035, 6);
    for (const e of [-1, 1]) { const b = a + e * 0.6; k.pipe(qbez([c * 0.74, hy - 0.4, s * 0.74], [c * 0.76, hy - 0.05, s * 0.76], [Math.cos(b) * 0.8, hy - 0.02, Math.sin(b) * 0.8], 5), 0.018, 4); }
  }
  // hood
  const hood = [[0.86, 0], [0.88, 0.04], [0.87, 0.2], [0.83, 0.22], [0.68, 0.4], [0.48, 0.66], [0.32, 0.95], [0.24, 1.2], [0.21, 1.35]];
  k.lathe2(0, hy, 0, hood, { seg: 32, crease: 50 });
  k.keep(() => { k.m('soot'); k.lathe2(0, hy, 0, [[0.84, 0], [0.81, 0.2], [0.66, 0.39], [0.46, 0.65], [0.3, 0.93], [0.2, 1.25]], { seg: 24, inward: true }); });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(hood.slice(3).map(([r, y]) => [c * (r + 0.01), hy + y, s * (r + 0.01)]), 0.018, 4); }
  const f0 = hy + 1.3;
  k.cyl(0, f0, 0, 0.2, 0.19, H - f0, 16, 0);
  for (let y = f0 + 0.15; y < H - 0.7; y += 0.6) k.lathe2(0, y, 0, [[0.2, 0], [0.23, 0.02], [0.23, 0.08], [0.2, 0.1]], { seg: 16 });
  k.lathe2(0, H - 0.8, 0, [[0.19, 0], [0.24, 0.15], [0.45, 0.38], [0.75, 0.5]], { seg: 20, crease: 60 });
  // aged brass trim
  k.m('bronze', 0.55);
  k.lathe2(0, hy + 0.07, 0, [[0.885, 0], [0.878, 0.08]], { seg: 32 });
  k.torus(0, 0.925, 0, 0.705, 0.012, 32, 4);
  k.torus(0, f0 + 0.03, 0, 0.22, 0.025, 16, 4);
  for (let i = 0; i < 16; i++) { const [x, z] = polar((i / 16) * TAU, 0.885); k.ball(x, hy + 0.11, z, 0.018, 1, 5); }
  // fender
  k.m('dorm_castiron');
  k.lathe2(0, 0.12, 0, [[1.12, 0], [1.12, 0.16], [1.1, 0.16], [1.1, 0]], { seg: 36, crease: 40 });
  k.m('bronze', 0.55); k.torus(0, 0.3, 0, 1.11, 0.02, 40, 5);
  // the light sits inside the cage, so hold back the surfaces nearest to it
  k.edit(from, (p, n, io) => { const d = Math.hypot(p[0], p[1] - 1.6, p[2]); const s = lerp(0.4, 1, smoothstep(0.7, 2.2, d)); io.r *= s; io.g *= s; io.b *= s; });
  // fire bed
  k.m('dorm_coal');
  k.surf(14, 6, (u, v) => { const a = u * TAU, r = v * 0.64; return [Math.cos(a) * r, fy + 0.02 + (1 - v * v) * 0.14 + noise2(Math.cos(a) * r * 8, Math.sin(a) * r * 8, 2) * 0.04, Math.sin(a) * r]; }, { face: [0, 1, 0], wrap: true, uv: [3, 0.7], pen: (u, v) => k.dirt(0.7 - v * 0.4) });
  k.m('dorm_ember');
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.3, c = Math.cos(a), s = Math.sin(a); k.pipe([[c * 0.5, fy + 0.1, s * 0.5], [c * 0.15, fy + 0.26, s * 0.15], [-c * 0.22, fy + 0.34, -s * 0.22 + 0.06]], (t) => 0.07 - t * 0.02, 6, { caps: true, pen: (t) => k.dirt(0.12 + 0.4 * t) }); }
  k.mark('cyl', 0, 0, 0, { r: 1.2, h: 2 });
}

function logBasket(k) {
  K.basket(k, 0, 0, 0, 0.3, 0.36);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, r = i ? 0.13 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, tilt = [Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25];
    k.along([x, 0.1, z], tilt, () => { k.m('bark'); k.cyl(0, 0, 0, 0.055, 0.05, 0.5, 7, 0); k.m('pine', 0.8); k.disc(0, 0.5, 0, 0.05, 7); });
  }
  k.mark('cyl', 0, 0, 0, { r: 0.3, h: 0.5 });
}
function fireTools(k) {
  k.m('dorm_iron'); k.cyl(0, 0, 0, 0.13, 0.11, 0.03, 10); k.rod([0, 0, 0], [0, 0.75, 0], 0.012, 5);
  k.torus(0, 0.68, 0, 0.08, 0.008, 10, 3);
  k.m('brass'); k.ball(0, 0.78, 0, 0.03, 1, 6);
  for (let i = 0; i < 3; i++) { const [x, z] = polar(i * 2.1, 0.08); k.m('dorm_iron'); k.rod([x, 0.08, z], [x, 0.7, z], 0.008, 4); k.m('brass'); k.ball(x, 0.73, z, 0.018, 1.3, 6); }
  k.m('dorm_iron'); k.rb(0.08, 0.14, 0, 0.01, 0.14, 0.1, 0.003);
}

/** Iron corona chandelier. Origin at ring. */
function corona(k, drop) {
  const r = 0.75;
  k.m('dorm_iron');
  k.lathe2(0, -0.06, 0, [[r - 0.015, 0], [r + 0.015, 0], [r + 0.015, 0.12], [r - 0.015, 0.12], [r - 0.015, 0]], { seg: 32, crease: 30 });
  k.torus(0, 0.35, 0, r * 0.5, 0.015, 20, 4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a);
    k.rod([c * r, 0.05, s * r], [0, 1.0, 0], 0.012, 4);
    k.pipe(qbez([0, -0.2, 0], [c * r * 0.6, -0.25, s * r * 0.6], [c * r, 0, s * r], 6), 0.014, 4);
  }
  k.rod([0, -0.3, 0], [0, drop, 0], 0.016, 5);
  k.turn(0, -0.5, 0, 0.06, 0.4, [[0, 0], [0.4, 0.2], [1, 0.5], [0.5, 0.7], [0.6, 1]], 8);
  k.ball(0, 1.0, 0, 0.05, 1, 8);
  for (let i = 0; i < 10; i++) {
    const [x, z] = polar((i / 10) * TAU, r);
    k.m('dorm_brass'); k.lathe2(x, 0.06, z, [[0.01, 0], [0.05, 0.025], [0.02, 0.03]], { seg: 6 });
    K.cheapCandle(k, x, 0.085, z, 0.14 + (i % 3) * 0.04, 0.018, { drips: 0, flame: 1.5 });
  }
}

function sconce(k) {
  k.m('dorm_iron');
  k.slab([[0, -0.2], [0.05, -0.08], [0.05, 0.1], [0, 0.18], [-0.05, 0.1], [-0.05, -0.08]], 0, 0.02, { bevel: 0.006 });
  for (const s of [-1, 1]) {
    k.m('dorm_iron');
    k.pipe(bez([0, -0.05, 0.02], [s * 0.05, -0.15, 0.2], [s * 0.16, -0.05, 0.2], [s * 0.16, 0.04, 0.2], 6), 0.01, 4);
    k.lathe2(s * 0.16, 0.04, 0.2, [[0.01, 0], [0.045, 0.02], [0.015, 0.025]], { seg: 8 });
    K.cheapCandle(k, s * 0.16, 0.06, 0.2, 0.15, 0.014);
  }
}

// ------------------------------------------------------------------ templates
function templates(W, H) {
  const t = {};
  t.frame = tpl(W, 'g_bed', gryffFrame, { shadow: true, cap: 16384 });
  t.hang = {}; for (const s of ['open', 'half', 'loose', 'closed']) t.hang[s] = tpl(W, 'g_hang_' + s, (k) => gryffHang(k, s), { shadow: true });
  t.bed = [0, 1, 2].map((v) => tpl(W, 'g_bedding' + v, (k) => gryffBedding(k, v)));
  t.trunk = [['#5a3a22', 'oak_dark'], ['#5a2620', 'leather_black'], ['#3e2c20', 'oak']].map(([c, b], i) => tpl(W, 'g_trunk' + i, (k) => K.trunk(k, { color: c, band: b, w: 0.95, metal: 'dorm_brass' })));
  t.stand = tpl(W, 'g_stand', (k) => K.nightstand(k, { wood: 'oak', arch: 'tudor', w: 0.52 }));
  t.candle = dtpl(W, 'g_candle', (k) => K.chamberstick(k, 0, 0, 0, 'brass'));
  t.candleOff = dtpl(W, 'g_candle_off', (k) => K.chamberstick(k, 0, 0, 0, 'brass', { lit: false, ch: 0.07 }));
  t.clutter = [
    dtpl(W, 'g_cl0', (k) => { K.stack(k, 0, 0, 0, 3); }),
    dtpl(W, 'g_cl1', (k) => { K.photo(k, 0, 0, -0.03, 0.3); P.tankard(k, 0.1, 0, 0.1); }),
    dtpl(W, 'g_cl2', (k) => { const y = K.book(k, 0, 0, 0, 0.17, 0.05, 0.24, 0.3); K.apple(k, 0, y, 0); P.scroll(k, 0.02, 0, 0.17, { rot: 0.2, l: 0.22 }); }),
    dtpl(W, 'g_cl3', (k) => { k.m('leather_red'); k.ball(0, 0.1, 0, 0.1, 1, 12); k.m('leather_brown'); k.torus(0, 0.1, 0, 0.1, 0.006, 14, 3); k.tf(0, 0.1, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.1, 0.006, 14, 3)); }),
  ];
  t.onTrunk = [
    dtpl(W, 'g_ot0', (k) => K.folded(k, 0, 0, 0, ['#2a2626', '#7a1a16', '#8a8478'])),
    dtpl(W, 'g_ot1', (k) => { K.stack(k, -0.1, 0, 0, 2, { rot: 1.4 }); K.scarf(k, [[0.13, 0.015, -0.15], [0.14, 0.018, 0.05], [0.13, -0.01, 0.24], [0.14, -0.1, 0.285], [0.15, -0.32, 0.29]], 0.15, '#6a1814', '#9a7a34'); }),
    dtpl(W, 'g_ot2', (k) => K.satchel(k, 0, 0, 0, 0.15)),
    dtpl(W, 'g_ot3', (k) => { P.owlCage(k, 0, 0, 0); }),
  ];
  t.boots = dtpl(W, 'boots', (k) => K.boots(k));
  t.slippers = dtpl(W, 'g_slip', (k) => K.slippers(k, 0, 0, 0, '#7a1a16'));
  t.rugA = tpl(W, 'g_rugA', (k) => K.rug(k, 1.0, 1.6, 'art_rug_red2', { tint: 0.8 }));
  t.rugB = tpl(W, 'g_rugB', (k) => K.rug(k, 1.0, 1.6, 'art_rug_warm', { tint: 0.75 }));
  t.rugBig = tpl(W, 'g_rugBig', (k) => P.roundRug(k, 0, 0, 3.5, 'art_rug_round_red', { seg: 56, tint: [0.42, 0.52, 0.56] }));
  t.rugMid = tpl(W, 'g_rugMid', (k) => K.rug(k, 3.0, 3.6, 'art_rug_red', { tint: 0.72 }));
  t.runner = tpl(W, 'g_runner', (k) => K.rug(k, 1.4, 2.8, 'art_runner', { rep: 2, tint: 0.7, fringe: false }));
  t.stove = tpl(W, 'g_stove', (k) => stove(k, H), { shadow: true, cap: 8192 });
  t.logs = tpl(W, 'g_logs', logBasket);
  t.tools = dtpl(W, 'g_tools', fireTools);
  t.arm = tpl(W, 'g_arm', (k) => K.armchair(k, { color: '#48201c', wing: true, pillow: '#76603c' }), { shadow: true });
  t.arm2 = tpl(W, 'g_arm2', (k) => K.armchair(k, { mat: 'leather_brown', pillow: '#7a1a16' }), { shadow: true });
  t.pouf = tpl(W, 'g_pouf', (k) => P.pouf(k, { color: '#5e4a2c' }));
  t.cush = [RED, '#7a6034', '#5a3a2a'].map((c, i) => tpl(W, 'g_cush' + i, (k) => { k.m(i === 1 ? 'brocade' : 'dorm_upholstery', T(c)); k.tf(0, 0.08, 0, 0, () => k.pillow(0, 0, 0, 0.62, 0.18, 0.62, { n: 6 })); k.mark('seat', 0, 0, 0, { seat: 'floor', h: 0.15 }); }));
  t.side = tpl(W, 'g_side', (k) => { K.sideTable(k, 0.32, 0.58, 'oak'); P.teapot(k, -0.08, 0.58, 0.02, { color: '#b8a890' }); P.cup(k, 0.12, 0.58, 0.1); });
  t.table = tpl(W, 'g_table', (k) => {
    P.table(k, 2.2, 1.05, { wood: 'oak', top: 'tabletop', stretch: true, h: 0.76 });
    const h = 0.76;
    P.openBook(k, -0.5, h, 0.22, { rot: 0.2 }); P.sheet(k, 0.45, h, -0.2, { rot: 2.8 }); P.sheet(k, 0.6, h + 0.003, -0.12, { rot: 3.4 });
    P.inkwell(k, 0.25, h, -0.05); P.scroll(k, -0.75, h, -0.25, { rot: 0.4 }); P.scroll(k, -0.7, h, -0.15, { rot: 0.7 });
    K.stack(k, 0.8, h, 0.25, 4); K.book(k, -0.1, h, -0.3, 0.18, 0.05, 0.26, 1.2, '#6a1e18');
    P.tankard(k, -0.85, h, 0.3);
  }, { shadow: true });
  t.chess = tpl(W, 'g_chess', (k) => { K.sideTable(k, 0.4, 0.62, 'walnut'); P.chessSet(k, 0, 0.62, 0); });
  t.cgroup = dtpl(W, 'g_cgroup', (k) => K.candleGroup(k, 0, 0, 0, 'brass', 3));
  t.chair = tpl(W, 'g_chair', (k) => K.chair(k, 'oak', '#5a1c18'));
  t.stool = tpl(W, 'g_stool', (k) => P.stool(k, { wood: 'oak' }));
  t.corona = tpl(W, 'g_corona', (k) => corona(k, H - 3.3));
  t.sconce = tpl(W, 'g_sconce', sconce);
  t.armoire = tpl(W, 'g_armoire', (k) => K.armoire(k, { wood: 'oak_dark', arch: 'tudor', w: 1.4, h: 2.25 }), { shadow: true });
  t.wash = tpl(W, 'g_wash', (k) => K.washstand(k, { wood: 'oak', band: '#7a2a20', towel: '#c8bca4' }));
  t.pegs = tpl(W, 'g_pegs', (k) => K.pegRail(k, 1.5, 'oak', [(q) => K.hangingRobe(q, 1.15), (q) => K.hangScarf(q, '#7a1612', '#b08a30'), null, (q) => K.hangingRobe(q, 1.05, '#24201e')]));
  t.tap = tpl(W, 'g_tap', (k) => P.tapestry(k, 2.6, 2.6, 'art_tap_red', { z: 0.1 }));
  t.banner = tpl(W, 'g_banner', (k) => { k.tf(0, 0, 0.14, 0, () => { P.banner(k, 0.9, 2.7, 'art_banner_gryffindor', { sway: 0.15, nu: 8, nv: 10, tail: 'v' }); k.m('iron'); for (const s of [-1, 1]) k.rod([s * 0.4, 0.01, 0], [s * 0.4, 0.01, -0.2], 0.012, 4); }); });
  t.crest = tpl(W, 'g_crest', (k) => { P.shield(k, 1.5, 'art_crest_gryffindor', { rim: 'gold_old' }); });
  t.curtains = tpl(W, 'g_curtains', (k) => winCurtains(k));
  t.seat = tpl(W, 'g_winseat', (k) => {
    // cushioned settle under a window
    k.m('oak'); k.jitterUV();
    k.rb(0, 0.2, 0.3, 2.2, 0.4, 0.55, 0.015, 1, 'y');
    for (let i = -1; i <= 1; i++) { k.m('oak', 0.85); k.rb(i * 0.7, 0.2, 0.58, 0.58, 0.26, 0.02, 0.01); }
    k.m('dorm_upholstery', T('#5a1c18')); k.soft(0, 0.45, 0.31, 2.16, 0.1, 0.54, 0.04, 0.015, { seg: 1, sub: 3 });
    k.m('brocade', T('#a07a38')); K.pillow(k, -0.8, 0.68, 0.16, 0.42, 0.16, 0.42, [1.25, 0.4, 0.1]);
    k.m('tartan'); K.pillow(k, 0.75, 0.68, 0.16, 0.42, 0.16, 0.42, [1.25, -0.3, -0.1]);
    for (const x of [-0.5, 0.5]) k.mark('seat', x, 0, 0.32, { seat: 'bench', h: 0.5 });
    k.mark('col', 0, 0, 0.3, { sx: 2.2, sy: 0.5, sz: 0.55 });
  });
  t.shelf = tpl(W, 'g_shelf', (k) => {
    K.wallShelf(k, 1.1, 0.26, 'oak');
    P.bookRow(k, -0.5, 0.05, 0, 0.22, { h: 0.26, d: 0.18, gaps: 0 });
    K.stack(k, 0.25, 0, 0.13, 2, { rot: 1.57, s: 0.85 });
    k.m('gold_old'); k.turn(0.45, 0, 0.13, 0.05, 0.2, [[0.8, 0], [0.8, 0.1], [0.2, 0.2], [0.2, 0.5], [1, 0.7], [1.1, 1], [0, 0.9]], 8);
  });
  t.posters = [
    dtpl(W, 'g_post0', (k) => { k.tf(0, 0, 0, [0, 0, 0.04], () => K.poster(k, 0.5, 0.7, { bg: '#c8b48a', fg: '#b0561e', fg2: '#3a2a20' })); k.tf(0.55, -0.12, 0, [0, 0, -0.06], () => K.poster(k, 0.36, 0.46, { art: 'art_notices', crop: [0.03, 0.72, 0.27, 0.96] })); }),
    dtpl(W, 'g_post1', (k) => { k.tf(-0.3, 0.1, 0, [0, 0, -0.08], () => K.pennant(k, 0.8, 0.32, '#7a1612', '#b08a30')); k.tf(0.05, -0.4, 0, [0, 0, 0.05], () => K.poster(k, 0.45, 0.4, { art: 'art_map' })); }),
    dtpl(W, 'g_post2', (k) => { K.poster(k, 0.46, 0.64, { bg: '#3a4a3a', fg: '#c8b48a', fg2: '#a8823c' }); k.tf(-0.5, 0.05, 0, [0, 0, 0.07], () => K.poster(k, 0.3, 0.4, { art: 'art_crest_gryffindor', crop: [0.1, 0, 0.9, 1] })); }),
  ];
  t.brooms = tpl(W, 'g_brooms', (k) => {
    k.m('oak'); k.rb(0, 1.3, 0.03, 1.0, 0.1, 0.05, 0.01); k.rb(0, 0.05, 0.2, 1.0, 0.1, 0.36, 0.015, 1, 'y');
    for (const x of [-0.3, 0, 0.3]) { k.m('oak'); for (const s of [-1, 1]) k.rod([x + s * 0.04, 1.3, 0.05], [x + s * 0.04, 1.32, 0.16], 0.012, 4); P.broom(k, [x, 0.1, 0.24], [x, 1.75, 0.1]); }
    k.mark('col', 0, 0, 0.2, { sx: 1, sy: 1.5, sz: 0.4 });
  });
  t.dresser = tpl(W, 'g_dresser', (k) => {
    P.cabinet(k, 1.6, 0.95, { wood: 'oak', drawers: 3, d: 0.55 });
    K.stack(k, -0.55, 0.95, 0, 4); K.fruitBowl(k, 0.1, 0.95, 0.02, 'ceramic', '#a89878');
    k.tf(0.55, 0.95, -0.05, 0.4, () => P.owlCage(k, 0, 0, 0));
  });
  t.warmer = dtpl(W, 'g_warmer', (k) => K.hungWarmer(k, 'dorm_brass'));
  t.notice = tpl(W, 'g_notice', (k) => P.painting(k, 1.1, 0.9, 'art_notices', { frameMat: 'oak_dark', frame: 0.06 }));
  t.settle = tpl(W, 'g_settle', (k) => {
    k.m('oak_dark'); k.jitterUV();
    k.rb(0, 0.4, 0, 1.7, 0.06, 0.5, 0.015);
    for (const s of [-1, 1]) { k.rb(s * 0.85, 0.55, 0, 0.06, 1.1, 0.52, 0.015, 1, 'y'); k.rb(s * 0.85, 0.68, 0.05, 0.09, 0.05, 0.6, 0.015); }
    k.rb(0, 0.8, -0.24, 1.7, 0.8, 0.05, 0.012); k.rb(0, 1.22, -0.24, 1.8, 0.07, 0.09, 0.02);
    k.rb(0, 0.25, 0.22, 1.66, 0.25, 0.04, 0.01);
    k.m('carved_wood', 0.8); for (let i = -1; i <= 1; i++) k.rb(i * 0.54, 0.85, -0.21, 0.44, 0.5, 0.02, 0.01);
    k.m('dorm_upholstery', T('#4e201c')); k.soft(0, 0.47, 0.02, 1.6, 0.09, 0.44, 0.04, 0.012, { seg: 1, sub: 2 });
    k.m('tartan'); K.pillow(k, 0.55, 0.7, -0.12, 0.4, 0.15, 0.4, [1.25, -0.3, 0]);
    for (const x of [-0.4, 0.4]) k.mark('seat', x, 0, 0.03, { seat: 'bench', h: 0.5 });
    k.mark('col', 0, 0, 0, { sx: 1.75, sy: 1.1, sz: 0.52 });
  }, { shadow: true });
  t.luggage = tpl(W, 'g_luggage', (k) => {
    const y = K.trunk(k, { color: '#4a3222', w: 1.0 });
    k.tf(0.05, y - 0.01, 0, 0.25, () => k.tf(0, 0, 0, 0, () => K.trunk(k, { color: '#6a4a2a', band: 'leather_black', col: false, metal: 'dorm_brass' }), 0.7));
    k.tf(-0.75, 0, 0.15, 0.5, () => K.satchel(k, 0, 0, 0));
    P.owlCage(k, 0.8, 0, -0.1);
    P.broom(k, [-0.6, 0.08, -0.4], [0.7, 0.1, -0.45]);
  });
  return t;
}

function winCurtains(k) {
  // origin on the wall at floor level; window spans y 1.3..4.2, half width ~1.33
  const hw = 1.3, top = 4.72, z = 0.32;
  for (const s of [-1, 1]) {
    k.tf(s * (hw + 0.4), 0.05, z, 0, () => {
      k.m('dorm_velvet', T('#561614'));
      const c = K.curtain(k, 0.95, top - 0.05, { dir: -s, tie: 0.36, pinch: 0.32, flare: 0.55, folds: 6, amp: 0.055, sway: 0.2, curve: 1.2 });
      K.tieBack(k, c, GOLD, { back: s * 0.12, r: 0.016, tassel: 1.3 });
      k.m('dorm_brass'); k.rod([s * 0.12, c.tieY + 0.01, 0], [s * 0.12, c.tieY + 0.01, -0.5], 0.012, 5); k.ball(s * 0.12, c.tieY + 0.01, 0.01, 0.03, 1, 6);
    });
  }
  k.m('dorm_iron'); k.rod([-hw - 0.6, top + 0.03, z], [hw + 0.6, top + 0.03, z], 0.022, 6);
  for (const s of [-1, 1]) k.rod([s * (hw + 0.3), top + 0.03, z], [s * (hw + 0.3), top + 0.03, -0.2], 0.015, 4);
  k.m('dorm_brass'); for (const s of [-1, 1]) k.ball(s * (hw + 0.64), top + 0.03, z, 0.05, 1, 8);
}

// ------------------------------------------------------------------ build
export function build(room, W) {
  const plan = towerPlan(room), R = room.R, year = room.plan.year || 1;
  towerFabric(room, W, plan, style);
  const t = templates(W, plan.H);
  const A = (deg) => plan.sa + deg * D2R;
  const centred = K.clearCentre(room, 3.0);

  // ---- centre: stove group
  const [cx, cz] = centred ? [0, 0] : polar(A(180), 2.4);
  const C = new Frame(room, cx, cz, inward(plan.sa) + PI); // +z faces the entrance
  C.inst(t.rugBig, 0, 0, 0, R() * 3);
  C.inst(t.stove, 0, 0, 0, 0.3);
  const fy = FIRE_Y + 0.3;
  C.fx('fire', 0, fy - 0.03, 0, 0.85, 0.75, { d: 0.7, flag: 3, i: 0.55, color: [1, 0.8, 0.65] });
  C.fx('fire', 0, fy - 0.03, 0, 0.8, 0.65, { d: 0.7, flag: 3, yaw: PI / 2, i: 0.4, color: [1, 0.8, 0.65] });
  C.fx('embers', 0, fy + 0.1, 0, 0.6, 0.9, { d: 0.6, flag: 3, i: 0.6 });
  C.fx('halo', 0, fy + 0.35, 0, 2.6, 2.6, { color: [0.05, 0.02, 0.006], flag: 3 });
  const fire = C.light(0, 1.6, 0, { i: 15, r: 12, color: [1, 0.48, 0.18], flicker: 0.12, size: 1.6, mode: 'fire', vol: 0.3 });
  K.dayDim(room, fire, 0.35);
  (room.fires ||= []).push({ p: room.W(cx, fy, cz), e: room.fxList[room.fxList.length - 4], l: fire });
  room.reserve(cx, cz, 1.5);

  const around = (deg, r) => { const a = deg * D2R; return [Math.sin(a) * r, Math.cos(a) * r, a + PI]; };
  // armchairs on the far side and flanks, leaving the approach open
  const flip = year % 2 ? 1 : -1;
  [[150, t.arm], [205, t.arm2], [95, t.arm]].forEach(([deg, tt], i) => {
    const [x, z, yaw] = around(deg * flip + R.range(-8, 8), 2.5 + R() * 0.2);
    C.inst(tt, x, 0, z, yaw + R.range(-0.2, 0.2)); C.reserve(x, z, 0.6);
  });
  { const [x, z] = around(178 * flip, 2.95); C.inst(t.side, x, 0, z, R() * 3); C.reserve(x, z, 0.35); const p = C.at(x + 0.05, 0.58, z - 0.15); iGoblet(room, ...p, 'pewter'); }
  { const [x, z, yaw] = around(-125 * flip, 2.4); C.inst(t.pouf, x, 0, z, yaw); C.reserve(x, z, 0.35); }
  { const [x, z, yaw] = around(-75 * flip, 2.5); C.inst(t.cush[year % 3], x, 0.01, z, yaw + 0.3); }
  { const [x, z] = around(122 * flip, 1.8); C.inst(t.logs, x, 0, z, R() * 3); }
  { const [x, z] = around(-98 * flip, 1.65); C.inst(t.tools, x, 0, z, R() * 3); }
  if (centred) { const [x, z] = polar(plan.sa, 5.05); room.inst(t.runner, x, 0.004, z, inward(plan.sa)); }

  // ---- beds around the wall
  const bays = plan.bays.filter((b) => { const [x, z] = polar(b.a, plan.R - 1.3); return plan.clear(x, z, 1.6); });
  // bays sorted by rel: roughly -165,-125,-85,-45, 35,75,115,155
  const byRel = (deg) => bays.reduce((m, b) => (Math.abs(wrapA(b.rel - deg * D2R)) < Math.abs(wrapA(m.rel - deg * D2R)) ? b : m), bays[0]);
  const used = new Set();
  const take = (deg) => { const b = byRel(deg * flip); if (!b || used.has(b)) return null; used.add(b); return b; };
  const pairBays = [75, 115, -85, -125, 155].map(take).filter(Boolean);
  const featBay = take(-165), entryBay = take(35), nookBay = take(-45);

  let bi = 0, lit = 0;
  const closedAt = R.int(0, 9), litAt = [1, 6];
  const placeBed = (F, sideFor) => {
    const i = bi++;
    F.inst(t.frame);
    const st = i === closedAt ? 'closed' : R.pick(['open', 'open', 'open', 'half', 'loose']);
    F.inst(t.hang[st]);
    F.inst(t.bed[(i + year) % 3]);
    const tf = F.sub(R.range(-0.06, 0.06), B.l / 2 + 0.42, R.range(-0.07, 0.07));
    tf.inst(t.trunk[R.int(0, 2)]);
    if (R() < 0.6) { const q = R.int(0, i % 4 === 0 ? 3 : 2), j = q === 1 ? 0.1 : 1; tf.inst(t.onTrunk[q], R.range(-0.15, 0.15) * j, 0.495, 0, R.range(-0.2, 0.2) * j); }
    F.reserve(0, -0.5, 0.9); F.reserve(0, 0.6, 0.9); F.reserve(0, 1.5, 0.6);
    // outer side
    const o = sideFor * (B.w / 2 + 0.62);
    if (R() < 0.75) F.inst(R() < 0.6 ? t.rugA : t.rugB, o, 0, 0.15, R.range(-0.08, 0.08));
    const q = R();
    if (q < 0.35) F.inst(t.boots, o * 0.95, 0.012, 0.75, R() * 6); else if (q < 0.6) F.inst(t.slippers, o * 0.9, 0.012, -0.1, R() * 6);
    return i;
  };
  const stand = (F, i) => {
    F.inst(t.stand); F.reserve(0, 0, 0.35);
    const on = litAt.includes(i) || R() < 0.3;
    if (on) { K.litInst(F, t.candle, -0.12, 0.66, 0.04, R() * 3, { interact: lit < 3 }); lit++; }
    else F.inst(t.candleOff, -0.12, 0.66, 0.04, R() * 3);
    if (i === 3) iBook(room, ...F.at(0.1, 0.66, 0.02)); else F.inst(t.clutter[(i + year) % 4], 0.1, 0.66, -0.02, R.range(-0.5, 0.5));
  };
  const inset = B.l / 2 + 0.4;
  for (const b of pairBays) {
    const W0 = wallFrame(room, b.a, 0);
    for (const s of [-1, 1]) {
      const F = W0.sub(s * 1.08, inset + 0.12, -s * 0.1);
      const i = placeBed(F, s);
      if (s < 0) stand(W0.sub(0, 0.42), i);
      
    }
    const q = R();
    if (q < 0.4) { W0.inst(t.shelf, 0, 1.4, 0.0); W0.inst(t.posters[R.int(0, 2)], R.range(-0.1, 0.1), 2.25, 0.03, 0, 0.8); }
    else if (q < 0.8) W0.inst(t.posters[R.int(0, 2)], 0, 1.7, 0.03, 0, 0.8);
    else W0.inst(t.crest, 0, 1.75, 0.02, 0, 0.6);
  }

  // ---- feature bay: tapestry over a dresser, flanked by banners
  if (featBay) {
    const F = wallFrame(room, featBay.a, 0);
    F.inst(t.tap, 0, 1.25, 0.08);
    F.inst(t.dresser, 0, 0, 0.5); F.reserve(0, 0.5, 0.9);
    for (const s of [-1, 1]) F.inst(t.banner, s * 1.85, 4.1, 0.16, 0, 0.8);
    const S = F.sub(-1.3, 1.6, 0.5); S.inst(t.arm2); S.reserve(0, 0, 0.6);
  }
  // ---- entry bay: washstand and pegs
  if (entryBay) {
    const F = wallFrame(room, entryBay.a, 0);
    const Wf = F.sub(-0.9, 0.36); Wf.inst(t.wash); Wf.reserve(0, 0, 0.6);
    iJug(room, ...Wf.at(0.3, 0.8, 0.02));
    F.inst(t.pegs, 1.0, 1.75, 0.1);
    F.inst(t.boots, 0.8, 0, 0.45, 0.4); F.inst(t.trunk[1], 1.3, 0, 0.55, -0.1); F.reserve(1.3, 0.55, 0.5);
  }
  // ---- nook bay: armoire and brooms
  if (nookBay) {
    const F = wallFrame(room, nookBay.a, 0);
    F.inst(t.armoire, -0.8, 0, 0.42); F.reserve(-0.8, 0.42, 0.8);
    F.inst(t.brooms, 1.1, 0, 0.08); F.reserve(1.1, 0.3, 0.5);
    F.inst(t.warmer, 0.25, 2.2, 0.05);
  }

  // ---- windows
  let wi = 0;
  for (const w of plan.wins) {
    const [x, z] = polar(w.ang, plan.R - 0.5);
    if (!plan.clear(x, z, 1.2)) continue;
    const F = wallFrame(room, w.ang, 0);
    F.inst(t.curtains);
    if ((wi + year) % 3 === 0) { F.inst(t.seat, 0, 0, 0.02); F.reserve(0, 0.3, 0.9); }
    // daylight shafts from the southern windows
    if (w.n[1] > 0.8) { const [ax, az] = polar(w.ang, plan.R - 0.2); K.sunShaft(room, [ax, 3.0, az], [ax, 0, az - 5.5], { r: 1.2, i: 0.03 }); }
    wi++;
  }

  // ---- midground: homework table and a games corner
  {
    const [x, z] = polar(A(100 * flip), 5.6);
    const F = new Frame(room, x, z, inward(A(100 * flip)) + 0.25 * flip);
    F.inst(t.rugMid, 0, 0, 0, PI / 2);
    F.inst(t.table); F.reserve(0, 0, 1.5);
    F.inst(t.chair, -0.55, 0, 0.78, PI + 0.15); F.inst(t.chair, 0.5, 0, -0.8, -0.2); F.inst(t.chair, -1.4, 0, 0.05, PI / 2 + 0.3);
    { const [px, pz] = F.p(0.55, 0.85); iChair(room, px, pz, F.yaw + PI - 0.35, 'oak', '#5a1c18'); }
    K.litInst(F, t.cgroup, 0.0, 0.76, 0.05, 0, { light: 3, r: 6, up: 0.6, size: 0.4, vol: 0.2 });
    iBook(room, ...F.at(-0.2, 0.76, 0.3));
    room.inst(t.corona, x, 3.3, z, R() * 3);
    room.light(x, 3.0, z, { i: 6.5, r: 9, color: [1, 0.6, 0.3], size: 1.0, flicker: 0.04, vol: 0.25 });
  }
  {
    const [x, z] = polar(A(-105 * flip), 5.4);
    const F = new Frame(room, x, z, inward(A(-105 * flip)) - 0.3 * flip);
    F.inst(t.rugMid, 0, 0, 0, PI / 2 + 0.2);
    if (year % 2) {
      F.inst(t.chess); F.inst(t.stool, 0.7, 0, 0.1); { const [px, pz] = F.p(-0.7, -0.05); iStool(room, px, pz, 'oak'); }
      F.inst(t.cush[0], 0.3, 0.01, 1.2, 2.8); F.inst(t.cush[1], -0.6, 0.01, 1.1, 3.4);
    } else {
      F.inst(t.arm, -0.9, 0, -0.5, 0.7); F.inst(t.chess, 0.3, 0, 0.1); F.inst(t.stool, 1.0, 0, 0.3);
      F.inst(t.cush[2], 0.2, 0.01, 1.1, 3.0);
    }
    F.reserve(0, 0, 1.5);
    room.inst(t.corona, x, 3.3, z, R() * 3);
    room.light(x, 3.0, z, { i: 6, r: 9, color: [1, 0.6, 0.3], size: 1.0, flicker: 0.04, vol: 0.25 });
  }

  // ---- a settle and luggage near the entrance
  {
    const a = A(-48 * flip), [x, z] = polar(a, 5.2), F = new Frame(room, x, z, inward(a) + 0.5 * flip);
    F.inst(t.settle); F.reserve(0, 0, 0.9);
    F.inst(t.trunk[2], 1.35, 0, 0.2, 1.2); F.inst(t.onTrunk[2], 1.35, 0.495, 0.2, 1.0); F.reserve(1.35, 0.2, 0.5);
    F.inst(t.rugB, 0, 0, 0.75, PI / 2);
  }
  {
    const a = A(50 * flip), [x, z] = polar(a, 5.0), F = new Frame(room, x, z, inward(a) - 0.6 * flip);
    F.inst(t.luggage); F.reserve(0, 0, 0.8);
  }

  // ---- stair turret dressing
  if (plan.porch) {
    const s = plan.s;
    for (const e of [-1, 1]) {
      const a = s.a + e * 0.95, [x, z] = [s.x + Math.cos(a) * plan.drumR, s.z + Math.sin(a) * plan.drumR];
      room.inst(t.sconce, x, 2.1, z, Math.atan2(Math.cos(a), Math.sin(a)));
    }
    const a = s.a + 1.6 * flip, x = s.x + Math.cos(a) * (plan.drumR + 0.02), z = s.z + Math.sin(a) * (plan.drumR + 0.02);
    room.inst(t.notice, x, 1.7, z, Math.atan2(Math.cos(a), Math.sin(a)));
  }

  K.spawns(room, [30, -30, 60, -60, 140, -140, 180].map((d) => polar(A(d), d === 180 ? 5.5 : Math.abs(d) < 90 ? 4.2 : 6.5)));
}
