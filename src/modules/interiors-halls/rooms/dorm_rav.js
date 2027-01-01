// Ravenclaw tower dormitory.
import { PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, bez, qbez, spline, arc2, circle2, opening, offset2, foil } from '../kit.js';
import { corbel, capital, columnBase, circleCW } from '../arch.js';
import * as P from '../props.js';
import { iBook, iGoblet, iJug, iVase, iChair, iStool } from '../common.js';
import * as K from './dorm_kit.js';
import { T, mul, tpl, dtpl, Frame, wallFrame, polar, inward, onWall, cylBand, ring, disc, D2R, wrapA } from './dorm_kit.js';
import { BED, ravFrame, ravHang, ravBedding } from './dorm_beds.js';
import { towerPlan, towerFabric } from './dorm_tower.js';

const B = BED.ravenclaw;
const BRONZE = '#8a6a48', WOOD = 'dorm_r_wood';
const DOME_R = 6.4, SPRING = 4.75;

export const look = { top: [0.022, 0.025, 0.034], bot: [0.016, 0.015, 0.017], glow: [1.0, 0.72, 0.5], glowK: 0.85, density: 0.3, day: 0.36, winK: 1.0, fill: 0.45, ceil: 0.75, env: 1.0 };

const style = {
  key: 'r', house: 'ravenclaw',
  wall: 'dorm_r_wall', floor: 'dorm_r_floor', ceil: null, trim: 'trim_pale', revealMat: 'trim_pale',
  drumMat: 'dorm_r_wall', drumIn: 'stone_pale', porchMat: 'trim_pale', stepMat: 'trim_pale', wallY0: 0.8,
  reveal: { sx: 0.2, st: 0.15, sb: 0 },
  // the common room draws the full flight rising from it
  skipFlight: (other, W, f) => other === 'ravenclaw_common' && !f.up && W.byId.has(other),
  doorShape: 'gothic', plaqueY: 0.6, porchH: 0.95, doorAngle: 2.2, plaque: 'marble_dark', plaqueMetal: 'bronze', rail: 'bronze',
  dress(k, plan, holes) {
    const { R, H, s } = plan;
    const inDrum = (x, z, m = 0) => s && Math.hypot(x - s.x, z - s.z) < plan.drumR + m;
    // dado
    k.m('paint', T('#4a5262')); cylBand(k, R - 0.02, 0, 0.95, 0, TAU, { rows: 2, pen: (a, y) => k.occ(lerp(0.65, 1, y)) });
    k.m('trim_pale');
    ring(k, R, 0.93, [[0, 0.02], [0.03, 0.07], [0.08, 0.08], [0.12, -0.01]]);
    ring(k, R, 0, [[0, 0.06], [0.16, 0.06], [0.2, 0.01]]);
    ring(k, R, SPRING - 0.2, [[0, 0], [0.05, 0.06], [0.1, 0.08], [0.18, 0.18], [0.25, 0.22], [0.3, 0.22], [0.3, 0]]);
    // windows: slender shafts and archivolt
    for (const h of holes) onWall(k, h.a, R, h.y, () => {
      k.m('trim_pale');
      k.archMould(h.G.inner, [[-0.02, -0.3], [-0.02, 0.03], [0.03, 0.08], [0.08, 0.08], [0.1, 0.04], [0.14, 0.1], [0.2, 0.12], [0.24, 0.06], [0.26, -0.05]], 0);
      const spring = h.G.inner[1][1];
      for (const e of [-1, 1]) {
        const x = e * (h.hw + 0.36);
        k.m('purbeck', [0.8, 0.85, 1]); k.cyl(x, 0.12, 0.08, 0.05, 0.05, spring - 0.3, 8, 0);
        k.m('trim_pale'); k.lathe2(x, 0, 0.08, [[0.09, 0], [0.09, 0.06], [0.06, 0.12]], { seg: 8 }); k.lathe2(x, spring - 0.18, 0.08, [[0.05, 0], [0.07, 0.06], [0.1, 0.14], [0.1, 0.18], [0, 0.18]], { seg: 8 });
      }
      k.m('trim_pale'); k.rb(0, -0.06, 0.1, h.hw * 2 + 1.0, 0.12, 0.34, 0.02);
    }, true);
    // ceiling: coved outer band rising to a shallow star dome
    const top = H + 0.3, y0 = SPRING + 0.1;
    const cove = (t) => [lerp(R - 0.2, DOME_R, t), lerp(y0, H - 0.15, Math.sin(t * PI * 0.5))];
    k.m('dorm_r_stars');
    k.surf(72, 6, (u, v) => { const a = u * TAU, [r, y] = cove(v); return [Math.cos(a) * r, y, Math.sin(a) * r]; },
      { wrap: true, face: [0, -1, 0], uv: (u, v, p) => [p[0], p[2]], skip: (i, j) => { const a = ((i + 0.5) / 72) * TAU, [r] = cove((j + 0.5) / 6); return s && Math.hypot(Math.cos(a) * r - s.x, Math.sin(a) * r - s.z) < plan.drumR - 0.6; }, pen: (u, v) => k.occ(lerp(0.7, 1, v)) });
    const dome = (t) => lerp(H - 0.1, top, Math.cos(t * PI * 0.5) ** 0.8);
    k.m('art_dome', [0.72, 0.72, 0.7]);
    k.surf(64, 8, (u, v) => { const a = u * TAU, r = v * DOME_R; return [Math.cos(a) * r, dome(v), Math.sin(a) * r]; }, { wrap: true, raw: true, face: [0, -1, 0], uv: (u, v, p) => [0.5 + (p[0] / DOME_R) * 0.495, 0.5 + (p[2] / DOME_R) * 0.495] });
    k.m('trim_pale');
    k.lathe2(0, H - 0.32, 0, [[DOME_R - 0.15, 0.3], [DOME_R - 0.15, 0.12], [DOME_R - 0.05, 0.02], [DOME_R + 0.1, 0], [DOME_R + 0.2, 0.08], [DOME_R + 0.22, 0.3]], { seg: 64, crease: 40 });
    k.m('bronze'); k.torus(0, H - 0.31, 0, DOME_R + 0.03, 0.03, 64, 4);
    // ribs over the cove and wall shafts on bay centres
    const nb = plan.bays.length || 9, a0 = plan.bays[0]?.a ?? 0;
    for (let i = 0; i < nb * 2; i++) {
      const a = a0 + (i / (nb * 2)) * TAU, c = Math.cos(a), sn = Math.sin(a);
      const pts = [];
      for (let j = 0; j <= 6; j++) { const [r, y] = cove(j / 6); if (inDrum(c * r, sn * r, -0.1)) { pts.length = 0; continue; } pts.push([c * r, y, sn * r]); }
      if (pts.length < 2) continue;
      k.m('trim_pale');
      k.sweep(PROF.bar(i % 2 ? 0.12 : 0.2, 0.14), pts, { refFn: (q, p, Tn) => v3.norm(v3.cross(v3.cross(Tn, [0, -1, 0]), Tn)), inside: [0, 0.04] });
      k.m('bronze'); k.ball(c * (DOME_R + 0.05), H - 0.34, sn * (DOME_R + 0.05), 0.08, 0.7, 8);
    }
    // central boss
    k.m('bronze'); k.lathe2(0, top - 0.25, 0, [[0, 0], [0.1, 0.08], [0.3, 0.18], [0.5, 0.24], [0.55, 0.27]], { seg: 16, mod: (a) => 1 + 0.12 * Math.cos(a * 8) });
  },
  porch(k, out, pw, ph, side) {
    k.m('trim_pale');
    k.archMould(out, PROF.arch(0.5), 0);
    // gable over the porch
    k.slab([[-pw - 0.05, ph], [0, ph + 0.9], [pw + 0.05, ph]], -side - 0.4, 0.04);
    k.tbar([[-pw - 0.1, ph], [0, ph + 0.95], [pw + 0.1, ph]], 0.12, 0.12, 0.02);
    k.m('bronze');
    k.tf(0, ph + 0.35, 0.04, 0, () => { k.tbar(circleCW(0, 0, 0.22, 20), 0.03, 0.03, 0, { loop: true }); k.tbar(foil(0, 0, 0.19, 6, 0.3, 4), 0.02, 0.025, 0, { loop: true }); });
  },
  drumDress(k, plan, Ro, cutA) {
    const s = plan.s;
    k.m('trim_pale');
    for (let i = 1; i < 10; i++) {
      const a = s.a + cutA + ((TAU - 2 * cutA) * i) / 10, x = s.x + Math.cos(a) * (Ro + 0.03), z = s.z + Math.sin(a) * (Ro + 0.03);
      if (Math.hypot(x, z) > plan.R - 0.1) continue;
      k.cyl(x, 0.4, z, 0.06, 0.06, plan.H - 0.9, 8, 0);
      k.lathe2(x, plan.H - 0.75, z, [[0.06, 0], [0.1, 0.15], [0.12, 0.25]], { seg: 8 });
    }
    ring(k, Ro, 1.0, PROF.string(0.8), s.a + cutA, s.a + TAU - cutA, { out: true, x: s.x, z: s.z });
  },
};

// ------------------------------------------------------------------ centrepiece
function orreryTable(k) {
  // annular reading table
  const r0 = 0.75, r1 = 1.55, h = 0.78;
  k.m(WOOD);
  k.lathe2(0, h - 0.06, 0, [[r0, 0], [r1 - 0.02, 0], [r1, 0.02], [r1, 0.045], [r1 - 0.015, 0.06], [r0 + 0.015, 0.06], [r0, 0.045], [r0, 0]], { seg: 48, crease: 50 });
  k.lathe2(0, h - 0.18, 0, [[r1 - 0.12, 0], [r1 - 0.12, 0.12]], { seg: 40 });
  for (let i = 0; i < 6; i++) { const [x, z] = polar((i / 6) * TAU + 0.26, r1 - 0.2); k.turn(x, 0, z, 0.045, h - 0.17, TURN.leg, 8); }
  k.m('leather', T('#2e3444')); k.disc(0, h + 0.002, 0, r1 - 0.12, 48, 1, r0 + 0.12);
  k.m('bronze'); k.torus(0, h - 0.03, 0, r1 + 0.003, 0.008, 48, 3);
  // central drum of pigeonholes
  k.m(WOOD, 0.9); k.lathe2(0, 0, 0, [[r0 - 0.05, 0], [r0 - 0.05, 0.1], [r0 - 0.1, 0.14], [r0 - 0.1, 1.05], [r0, 1.1], [r0, 1.16], [0, 1.16]], { seg: 12, flat: true, fixed: true });
  k.m('paper', 0.85);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { if ((i * 7 + j * 3) % 4 === 0) continue; const a = ((i + 0.5) / 12) * TAU; const [x, z] = polar(a, r0 - 0.12); k.along([x, 0.88 + j * 0.1, z], [Math.cos(a), 0, Math.sin(a)], () => k.cyl(0, -0.05, 0, 0.03, 0.03, 0.12, 6)); }
  // armillary sphere on a turned stand
  const y = 1.16, ar = 0.58, sy = y + 0.45 + ar;
  k.m('bronze');
  k.turn(0, y, 0, 0.14, 0.6, [[2.4, 0], [2.4, 0.08], [1.4, 0.16], [0.7, 0.35], [1.1, 0.55], [0.5, 0.75], [0.45, 1]], 16);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, c = Math.cos(a), d = Math.sin(a); k.pipe(bez([c * 0.1, y + 0.3, d * 0.1], [c * 0.5, y + 0.3, d * 0.5], [c * 0.75, y + 0.7, d * 0.75], [c * 0.74, sy, d * 0.74], 8), 0.018, 5); }
  k.lathe2(0, sy - 0.02, 0, [[0.66, 0], [0.8, 0], [0.8, 0.03], [0.66, 0.03], [0.66, 0]], { seg: 48, crease: 40 });
  const band = (r, w, t = 0.012) => k.lathe2(0, -w / 2, 0, [[r, 0], [r + t, 0], [r + t, w], [r, w], [r, 0]], { seg: 40, crease: 40 });
  k.m('dorm_brass');
  k.tf(0, sy, 0, [PI / 2, 0.4, 0], () => band(ar + 0.03, 0.05, 0.016));
  k.tf(0, sy, 0, [0, 0.4, 0.5], () => {
    k.m('dorm_brass');
    band(ar, 0.035);
    k.tf(0, 0, 0, [PI / 2, 0, 0], () => band(ar - 0.01, 0.03));
    k.tf(0, 0, 0, [PI / 2, PI / 2, 0], () => band(ar - 0.01, 0.03));
    for (const e of [-1, 1]) k.tf(0, e * ar * 0.4, 0, 0, () => band(ar * 0.915, 0.025));
    k.m('bronze'); k.tf(0, 0, 0, [0.41, 0, 0], () => band(ar - 0.03, 0.12, 0.01));
    k.m('dorm_brass'); k.rod([0, -ar - 0.12, 0], [0, ar + 0.14, 0], 0.01, 5); k.ball(0, ar + 0.15, 0, 0.03, 1, 8);
  });
  k.m('dorm_lamp', [1, 0.6, 0.26]); k.ball(0, sy, 0, 0.11, 1, 14);
  k.mark('halo', 0, sy, 0, { size: 1.2, color: [0.07, 0.045, 0.02] });
  k.m('ceramic', T('#5a7090')); k.ball(0.3, sy + 0.12, 0.1, 0.05, 1, 10);
  k.m('ceramic', T('#a89878')); k.ball(-0.25, sy - 0.15, -0.2, 0.04, 1, 8);
  // study clutter around the ring
  const at = (a, r, fn, rot = 0) => { const [x, z] = polar(a, r); k.tf(x, h, z, Math.atan2(x, z) + rot, fn); };
  at(0.5, 1.2, () => P.openBook(k, 0, 0, 0, { rot: 0.1 }));
  at(1.4, 1.15, () => { P.sheet(k, 0, 0, 0, { mat: 'art_chart', w: 0.45, h: 0.45, rot: 0.3 }); P.inkwell(k, 0.3, 0, -0.1); });
  at(2.3, 1.1, () => K.stack(k, 0, 0, 0, 4));
  at(3.0, 1.2, () => { P.scroll(k, 0, 0, 0, { rot: 0.3, ribbon: '#2c4478' }); P.scroll(k, 0.05, 0, 0.08, { rot: 0.5, ribbon: '#8a6a40' }); });
  at(3.9, 1.2, () => P.openBook(k, 0, 0, 0, { rot: -0.2, w: 0.17, h: 0.24 }));
  at(4.7, 1.1, () => P.astrolabe(k, 0, 0, 0, 0.13));
  at(5.6, 1.2, () => { P.sheet(k, 0, 0, 0, { rot: 0.2 }); K.book(k, 0.25, 0, -0.05, 0.16, 0.04, 0.23, 0.5); });
  k.mark('cyl', 0, 0, 0, { r: r1, h: 1.2 });
}

/** Bronze corona with candles and a pair of celestial rings. */
function celestial(k, drop) {
  const r = 1.25;
  k.m('bronze');
  k.rod([0, -0.5, 0], [0, drop, 0], 0.018, 5);
  const band = (rr, w) => k.lathe2(0, -w / 2, 0, [[rr, 0], [rr + 0.015, 0], [rr + 0.015, w], [rr, w], [rr, 0]], { seg: 48, crease: 40 });
  band(r, 0.09);
  k.tf(0, 0, 0, [0.3, 0.4, 0], () => band(r * 0.82, 0.05));
  k.tf(0, 0, 0, [-0.3, -0.6, 0], () => band(r * 0.7, 0.04));
  for (let i = 0; i < 6; i++) { const [x, z] = polar((i / 6) * TAU, r); k.rod([x, 0.03, z], [0, 1.0, 0], 0.008, 4); k.pipe(qbez([0, -0.35, 0], [x * 0.6, -0.4, z * 0.6], [x, -0.02, z], 6), 0.012, 4); }
  k.turn(0, -0.75, 0, 0.08, 0.6, [[0, 0], [0.3, 0.2], [1, 0.5], [0.5, 0.7], [0.7, 0.85], [0.3, 1]], 10);
  k.ball(0, 1.0, 0, 0.05, 1, 8);
  for (let i = 0; i < 12; i++) {
    const [x, z] = polar((i / 12) * TAU + 0.26, r);
    k.m('dorm_brass'); k.lathe2(x, 0.045, z, [[0.01, 0], [0.05, 0.025], [0.02, 0.03]], { seg: 6 });
    K.cheapCandle(k, x, 0.07, z, 0.15 + (i % 3) * 0.03, 0.018, { drips: 0, flame: 1.6 });
  }
  k.mark('halo', 0, 0.2, 0, { size: 3.2, color: [0.04, 0.028, 0.015] });
}

function lamp(k, x = 0, y = 0, z = 0, on = true) {
  // bronze reading lamp with a pleated shade
  k.m('bronze');
  k.lathe2(x, y, z, [[0, 0], [0.07, 0], [0.07, 0.012], [0.02, 0.04], [0.012, 0.1], [0.02, 0.14], [0.01, 0.18], [0.01, 0.3]], { seg: 10, crease: 60 });
  if (on) k.m('dorm_lamp_soft', [1, 0.62, 0.3]); else k.m('cloth', T('#b8a888'));
  k.lathe2(x, y + 0.24, z, [[0.13, 0], [0.07, 0.15]], { seg: 16, mod: (a) => 1 + 0.04 * Math.cos(a * 8) });
  k.lathe2(x, y + 0.24, z, [[0.128, 0], [0.068, 0.15]], { seg: 16, inward: true });
  k.m('bronze'); k.torus(x, y + 0.24, z, 0.132, 0.005, 16, 3); k.ball(x, y + 0.41, z, 0.015, 1, 6);
}
function globePendant(k, drop) {
  // small bronze lantern
  k.m('bronze'); k.rod([0, 0.3, 0], [0, drop, 0], 0.008, 4);
  k.lathe2(0, 0.14, 0, [[0.17, 0], [0.17, 0.02], [0.08, 0.12], [0.03, 0.2], [0, 0.3]], { seg: 8, flat: true, fixed: true });
  k.lathe2(0, -0.3, 0, [[0, 0], [0.03, 0.06], [0.12, 0.12], [0.13, 0.15]], { seg: 8, flat: true, fixed: true });
  for (let i = 0; i < 8; i++) { const [x, z] = polar((i / 8) * TAU, 1); k.rod([x * 0.12, -0.16, z * 0.12], [x * 0.15, 0.15, z * 0.15], 0.008, 3); }
  k.torus(0, 0, 0, 0.26, 0.01, 24, 3); k.tf(0, 0, 0, [0.45, 0, 0], () => k.torus(0, 0, 0, 0.29, 0.008, 24, 3));
  k.m('dorm_lamp', [1, 0.64, 0.34]); k.lathe2(0, -0.16, 0, [[0.11, 0], [0.14, 0.3]], { seg: 8, flat: true, fixed: true });
  k.mark('halo', 0, 0, 0, { size: 1.4, color: [0.06, 0.04, 0.02] });
}
function bookcase(k, w, h, o = {}) {
  P.bookcase(k, w, h, { wood: WOOD, d: 0.34, ...o });
  k.m(WOOD);
  k.tf(0, h + 0.12, 0.3, 0, () => {
    const out = [[-w / 2, 0], ...spline([[-w / 2, 0.03], [-w * 0.25, 0.12], [0, 0.3], [w * 0.25, 0.12], [w / 2, 0.03]], 3), [w / 2, 0]];
    k.slab(out, -0.05, 0.02, { bevel: 0.01, back: true });
    k.m('bronze'); k.slab(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, r = i % 2 ? 0.035 : 0.09; return [Math.cos(a) * r, 0.13 + Math.sin(a) * r]; }), 0.02, 0.035);
  });
}
function floorScope(k) {
  k.m(WOOD);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.rod([Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38], [Math.cos(a) * 0.04, 1.15, Math.sin(a) * 0.04], 0.016, 6, 0.024); }
  k.m('brass'); k.lathe2(0, 1.1, 0, [[0.05, 0], [0.06, 0.04], [0.04, 0.1], [0.03, 0.18]], { seg: 10 });
  k.disc(0, 0.5, 0, 0.16, 3);
  k.tf(0, 1.33, 0, [PI / 2 - 0.55, 0, 0], () => {
    k.lathe2(0, -0.5, 0, [[0, 0], [0.02, 0], [0.02, 0.12], [0.036, 0.13], [0.04, 0.4], [0.05, 0.41], [0.056, 0.95], [0.066, 0.96], [0.066, 1.08], [0.058, 1.08], [0.058, 1.04]], { seg: 12 });
    k.m('leather', T('#2a3450')); k.cyl(0, -0.05, 0, 0.053, 0.057, 0.42, 12, 0);
    k.m('gloss', [0.05, 0.07, 0.1]); k.disc(0, 0.55, 0, 0.058, 12);
  });
  k.mark('cyl', 0, 0, 0, { r: 0.35, h: 1.5 });
}
function winDrapes(k) {
  const hw = 1.45, top = 4.6, z = 0.3;
  for (const s of [-1, 1]) k.tf(s * (hw + 0.4), 0.04, z, 0, () => {
    k.m('dorm_r_silk');
    const c = K.curtain(k, 0.85, top - 0.04, { dir: -s, tie: 0.38, pinch: 0.3, flare: 0.5, folds: 6, amp: 0.05, sway: 0.35, curve: 1.3 });
    K.tieBack(k, c, BRONZE, { back: s * 0.12, r: 0.014, tassel: 1.2 });
    k.m('bronze'); k.rod([s * 0.12, c.tieY + 0.01, 0], [s * 0.12, c.tieY + 0.01, -0.5], 0.01, 5); k.ball(s * 0.12, c.tieY + 0.01, 0.01, 0.028, 1, 6);
  });
  k.m('bronze'); k.rod([-hw - 0.65, top + 0.03, z], [hw + 0.65, top + 0.03, z], 0.02, 6);
  for (const s of [-1, 1]) { k.ball(s * (hw + 0.68), top + 0.03, z, 0.045, 1, 8); k.rod([s * (hw + 0.3), top + 0.03, z], [s * (hw + 0.3), top + 0.03, -0.25], 0.014, 4); }
}

function templates(W, H) {
  const t = {};
  t.frame = tpl(W, 'r_bed', ravFrame, { shadow: true, cap: 16384 });
  t.hang = {}; for (const s of ['open', 'half', 'loose']) t.hang[s] = tpl(W, 'r_hang_' + s, (k) => ravHang(k, s), { shadow: true });
  t.bed = [0, 1, 2].map((v) => tpl(W, 'r_bedding' + v, (k) => ravBedding(k, v), { cap: 8192 }));
  t.stand = tpl(W, 'r_stand', (k) => K.nightstand(k, { wood: WOOD, metal: 'bronze', arch: 'rise', top: 'marble', w: 0.52, legH: 0.16 }));
  t.lamp = dtpl(W, 'r_lamp', (k) => lamp(k));
  t.lampOff = dtpl(W, 'r_lampoff', (k) => lamp(k, 0, 0, 0, false));
  t.clutter = [
    dtpl(W, 'r_cl0', (k) => K.stack(k, 0, 0, 0, 4, { s: 0.9 })),
    dtpl(W, 'r_cl1', (k) => { const y = K.stack(k, 0, 0, 0, 2, { s: 0.9 }); K.spyglass(k, 0, y, 0, 0.4); }),
    dtpl(W, 'r_cl2', (k) => K.deskGlobe(k, 0, 0, 0, 0.09)),
    dtpl(W, 'r_cl3', (k) => k.tf(0, 0, 0, 0, () => K.smallScope(k, 0.7, { pitch: 0.5 }))),
  ];
  t.pile = [0, 1, 2].map((i) => dtpl(W, 'r_pile' + i, (k) => {
    K.stack(k, 0, 0, 0, 6 + i * 3, { s: 1.25 });
    if (i) K.stack(k, 0.3, 0, 0.08, 3 + i, { s: 1.1, rot: 0.6 });
    if (i === 2) { P.openBook(k, 0.05, 0, 0.4, { rot: 0.4 }); K.book(k, -0.28, 0, 0.1, 0.2, 0.05, 0.28, 1.1); }
  }));
  t.chest = tpl(W, 'r_chest', (k) => K.trunk(k, { mat: WOOD, band: 'leather_brown', metal: 'bronze', w: 0.95, dome: 0.02, h: 0.42 }));
  t.onChest = [
    dtpl(W, 'r_oc0', (k) => { K.stack(k, -0.2, 0, 0, 3); P.scroll(k, 0.2, 0, 0.05, { rot: 0.4, ribbon: '#2c4478' }); P.scroll(k, 0.22, 0, -0.05, { rot: 0.1 }); }),
    dtpl(W, 'r_oc1', (k) => K.folded(k, 0, 0, 0, ['#26365c', '#8a8c94', '#6a5a48'])),
    dtpl(W, 'r_oc2', (k) => { P.sheet(k, 0, 0, 0, { mat: 'art_chart', w: 0.4, h: 0.4, rot: 0.2 }); K.spyglass(k, 0.1, 0.01, 0.05, 1.0); }),
  ];
  t.case1 = tpl(W, 'r_case1', (k) => bookcase(k, 0.7, 2.3), { shadow: true });
  t.case2 = tpl(W, 'r_case2', (k) => bookcase(k, 2.0, 2.9), { shadow: true });
  t.lowcase = tpl(W, 'r_lowcase', (k) => { P.bookcase(k, 2.2, 1.0, { wood: WOOD, d: 0.36, shelves: 2 }); });
  t.desk = tpl(W, 'r_desk', (k) => {
    const h = K.writeTable(k, 1.3, 0.65, WOOD, { metal: 'bronze' });
    // hutch
    k.m(WOOD); for (const s of [-1, 1]) k.rb(s * 0.62, h + 0.2, -0.22, 0.03, 0.4, 0.2, 0.006);
    k.rb(0, h + 0.4, -0.22, 1.28, 0.03, 0.22, 0.006); k.rb(0, h + 0.2, -0.31, 1.24, 0.4, 0.02, 0.004);
    P.bookRow(k, -0.6, 0.1, h, -0.13, { h: 0.28, d: 0.16, gaps: 0 });
    P.openBook(k, -0.1, h, 0.12, { rot: 0.1, w: 0.16, h: 0.22 }); P.inkwell(k, 0.25, h, -0.05); P.sheet(k, 0.4, h, 0.15, { rot: -0.3 });
  });
  t.scope = dtpl(W, 'r_scope', (k) => K.smallScope(k, 1.15, { pitch: 0.5 }));
  t.fscope = tpl(W, 'r_fscope', floorScope);
  t.chair = tpl(W, 'r_chair', (k) => K.chair(k, WOOD, '#3c4862'));
  t.stool = tpl(W, 'r_stool', (k) => P.stool(k, { wood: WOOD, seat: '#3c4862' }));
  t.arm = tpl(W, 'r_arm', (k) => K.armchair(k, { color: '#3a4458', wing: true, pillow: '#8a7050', wood: WOOD }), { shadow: true });
  t.arm2 = tpl(W, 'r_arm2', (k) => K.armchair(k, { mat: 'leather_brown', pillow: '#3c4862', wood: WOOD }), { shadow: true });
  t.side = tpl(W, 'r_side', (k) => { K.sideTable(k, 0.3, 0.6, WOOD); K.stack(k, 0.08, 0.6, 0.05, 3); });
  t.centre = tpl(W, 'r_centre', orreryTable, { shadow: true, cap: 16384 });
  t.chand = tpl(W, 'r_chand', (k) => celestial(k, H + 0.3 - 3.95));
  t.pendant = tpl(W, 'r_pendant', (k) => globePendant(k, 2.4));
  t.rugBig = tpl(W, 'r_rugBig', (k) => P.roundRug(k, 0, 0, 3.8, 'art_rug_round_stars', { seg: 64, tint: [0.85, 0.82, 0.75] }));
  t.rug = tpl(W, 'r_rug', (k) => K.rug(k, 1.0, 1.6, 'art_rug_blue', { edge: '#1a2038' }));
  t.rugMid = tpl(W, 'r_rugMid', (k) => K.rug(k, 3.0, 3.4, 'art_rug_blue', { edge: '#1a2038' }));
  t.drapes = tpl(W, 'r_drapes', winDrapes);
  t.banner = tpl(W, 'r_banner', (k) => k.tf(0, 0, 0.14, 0, () => { P.banner(k, 0.9, 2.7, 'art_banner_ravenclaw', { sway: 0.2, nu: 8, nv: 10, tail: 'swallow', rodMat: 'bronze' }); k.m('bronze'); for (const s of [-1, 1]) k.rod([s * 0.4, 0.01, 0], [s * 0.4, 0.01, -0.2], 0.012, 4); }));
  t.charts = [0, 1].map((i) => dtpl(W, 'r_chart' + i, (k) => {
    if (i) P.painting(k, 0.7, 0.7, 'art_chart', { frameMat: WOOD, frame: 0.04 });
    else { k.tf(0, 0, 0, [0, 0, 0.03], () => K.poster(k, 0.55, 0.55, { art: 'art_chart' })); k.tf(0.1, -0.5, 0, [0, 0, -0.05], () => K.poster(k, 0.3, 0.36, { art: 'art_manuscript', crop: [0, 0.3, 0.8, 1] })); }
  }));
  t.globe = tpl(W, 'r_globe', (k) => P.globe(k, { r: 0.32, h: 0.95, wood: WOOD }));
  t.lectern = tpl(W, 'r_lectern', (k) => P.lectern(k, { wood: WOOD }));
  t.armil = dtpl(W, 'r_armil', (k) => { k.m('bronze'); k.turn(0, 0, 0, 0.04, 0.14, [[2.2, 0], [2, 0.15], [0.6, 0.4], [0.5, 1]], 10); P.armillary(k, 0, 0.32, 0, 0.17, { seg: 20 }); });
  t.wash = tpl(W, 'r_wash', (k) => K.washstand(k, { wood: WOOD, metal: 'bronze', band: '#3a5a8a', frame: 'bronze' }));
  t.armoire = tpl(W, 'r_armoire', (k) => K.armoire(k, { wood: WOOD, metal: 'bronze', arch: 'rise', w: 1.3, h: 2.2, finial: 'bronze' }), { shadow: true });
  t.cush = ['#3c4862', '#8a7050'].map((c, i) => tpl(W, 'r_cush' + i, (k) => { k.m('dorm_upholstery', T(c)); k.pillow(0, 0.08, 0, 0.6, 0.18, 0.6, { n: 6 }); k.mark('seat', 0, 0, 0, { seat: 'floor', h: 0.15 }); }));
  t.seat = tpl(W, 'r_winseat', (k) => {
    k.m(WOOD); k.rb(0, 0.21, 0.3, 2.3, 0.42, 0.52, 0.012, 1, 'y');
    k.keep(() => { k.occ(0.5); k.rectXY(-1.08, 0.06, 1.08, 0.36, 0.562); });
    P.bookRow(k, -1.05, 1.05, 0.06, 0.6, { h: 0.27, d: 0.05, gaps: 0.1 });
    k.m('dorm_upholstery', T('#44506a')); k.soft(0, 0.47, 0.31, 2.26, 0.1, 0.52, 0.04, 0.015, { seg: 1, sub: 3 });
    k.m('silk', T('#7a9cc0')); K.pillow(k, -0.85, 0.7, 0.16, 0.42, 0.16, 0.42, [1.25, 0.4, 0.1]);
    k.m('brocade', T('#8a6c48')); K.pillow(k, 0.8, 0.7, 0.16, 0.42, 0.16, 0.42, [1.25, -0.3, -0.1]);
    for (const x of [-0.45, 0.45]) k.mark('seat', x, 0, 0.32, { seat: 'bench', h: 0.52 });
    k.mark('col', 0, 0, 0.3, { sx: 2.3, sy: 0.5, sz: 0.55 });
  });
  t.candle = dtpl(W, 'r_candle', (k) => K.candlestick(k, 0, 0, 0, 'bronze', { h: 0.24 }));
  t.sconce = tpl(W, 'r_sconce', (k) => {
    k.m('bronze'); k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.08, 0], [0.07, 0.02], [0, 0.04]], { seg: 10 }));
    k.pipe(bez([0, 0, 0.02], [0, -0.15, 0.2], [0, -0.1, 0.28], [0, 0.02, 0.28], 6), 0.012, 5);
    k.lathe2(0, 0.02, 0.28, [[0.01, 0], [0.06, 0.04]], { seg: 10 });
    k.m('dorm_lamp', [1, 0.64, 0.34]); k.ball(0, 0.14, 0.28, 0.08, 1.25, 12); k.m('bronze'); k.lathe2(0, 0.22, 0.28, [[0.06, 0], [0.02, 0.06], [0, 0.1]], { seg: 10 });
  });
  t.ladder = tpl(W, 'r_ladder', (k) => P.ladder(k, 2.8, { wood: WOOD, lean: 0.22 }));
  t.slippers = dtpl(W, 'r_slip', (k) => K.slippers(k, 0, 0, 0, '#34486e'));
  return t;
}

export function build(room, W) {
  const plan = towerPlan(room), R = room.R, year = room.plan.year || 1;
  towerFabric(room, W, plan, style);
  const t = templates(W, plan.H);
  const A = (deg) => plan.sa + deg * D2R;
  const flip = year % 2 ? 1 : -1;
  const centred = K.clearCentre(room, 3.6);

  // ---- centre
  const [cx, cz] = centred ? [0, 0] : polar(A(180), 2.8);
  const C = new Frame(room, cx, cz, inward(plan.sa) + PI);
  C.inst(t.rugBig, 0, 0, 0, R() * 3);
  C.inst(t.centre, 0, 0, 0, R() * 6);
  room.reserve(cx, cz, 2.2);
  C.inst(t.chand, 0, 3.95, 0, R() * 3);
  C.light(0, 3.6, 0, { i: 11, r: 12, color: [1, 0.68, 0.42], size: 1.6, flicker: 0.03, vol: 0.3 });
  [70, 130, 200, 265].forEach((deg, i) => {
    const a = (deg + R.range(-10, 10)) * D2R, r = 1.95 + R() * 0.25, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (i === 1) { const [px, pz] = C.p(x, z); iChair(room, px, pz, C.yaw + a + PI + 0.3, WOOD, '#3c4862'); }
    else C.inst(t.chair, x, 0, z, a + PI + R.range(-0.35, 0.35));
  });
  { const a = 165 * D2R; C.inst(t.pile[1], Math.sin(a) * 2.3, 0.012, Math.cos(a) * 2.3, 1); }
  iBook(room, ...C.at(0.3, 0.782, 1.2));

  // ---- bays
  const bays = plan.bays.filter((b) => { const [x, z] = polar(b.a, plan.R - 1.3); return plan.clear(x, z, 1.6); });
  const byRel = (deg) => bays.reduce((m, b) => (Math.abs(wrapA(b.rel - deg * D2R)) < Math.abs(wrapA(m.rel - deg * D2R)) ? b : m), bays[0]);
  const used = new Set();
  const take = (deg) => { const b = byRel(deg * flip); if (!b || used.has(b)) return null; used.add(b); return b; };
  const pairs = [75, 115, -85, -125].map(take).filter(Boolean);
  const singles = [155, -165].map(take).filter(Boolean);
  const libBay = take(-45), washBay = take(35);

  let bi = 0;
  const inset = B.l / 2 + 0.45;
  const placeBed = (F, outer) => {
    const i = bi++;
    F.inst(t.frame); F.inst(t.hang[R.pick(['open', 'open', 'open', 'half', 'loose'])]); F.inst(t.bed[(i + year) % 3]);
    const cf = F.sub(R.range(-0.05, 0.05), B.l / 2 + 0.4, R.range(-0.06, 0.06));
    cf.inst(t.chest);
    if (i === 2) iBook(room, ...cf.at(0.1, 0.44, 0)); else if (R() < 0.7) cf.inst(t.onChest[R.int(0, 2)], 0, 0.44, 0, R.range(-0.15, 0.15));
    F.reserve(0, -0.5, 0.9); F.reserve(0, 0.6, 0.9); F.reserve(0, 1.5, 0.6);
    if (outer) {
      const o = outer * (B.w / 2 + 0.6);
      F.inst(t.rug, o, 0, 0.1, R.range(-0.06, 0.06));
      const q = R();
      if (q < 0.45) F.inst(t.pile[R.int(0, 1)], o, 0.012, -0.75, R() * 6); else if (q < 0.7) F.inst(t.slippers, o * 0.9, 0.012, 0.2, R() * 6);
    }
    return i;
  };
  const stand = (F, i, on) => {
    F.inst(t.stand); F.reserve(0, 0, 0.35);
    F.inst(on ? t.lamp : t.lampOff, -0.12, 0.673, -0.06);
    F.inst(t.clutter[(i + year) % 4], 0.12, 0.673, 0.05, R.range(-0.6, 0.6));
  };
  pairs.forEach((b, j) => {
    const W0 = wallFrame(room, b.a, 0);
    const withCase = (j + year) % 2 === 0;
    for (const s of [-1, 1]) placeBed(W0.sub(s * 1.1, inset + 0.1, -s * 0.1), s);
    if (withCase) { W0.inst(t.case1, 0, 0, 0.03); W0.inst(t.pile[0], 0.05, 0, 0.75, R() * 3); }
    else { stand(W0.sub(0, 0.4), bi, true); W0.inst(t.charts[j % 2], 0, 1.75, 0.02, 0, 0.9); }
  });
  singles.forEach((b, j) => {
    const W0 = wallFrame(room, b.a, 0), s = j ? -1 : 1;
    placeBed(W0.sub(-s * 0.75, inset, 0), 0);
    stand(W0.sub(s * 0.35, 0.4), bi + j, j === 0);
    const D = W0.sub(s * 1.35, 0.55, -s * 0.12);
    D.inst(t.desk); D.reserve(0, 0.3, 0.8);
    D.inst(t.chair, 0.05, 0, 0.62, PI + R.range(-0.3, 0.3));
    D.inst(j ? t.armil : t.scope, 0.38, 1.175, -0.22, PI + 0.6);
    W0.inst(t.charts[1], s * 1.35, 2.0, 0.1);
    W0.inst(t.rug, s * 0.4, 0, 1.9, 0.05);
  });
  if (libBay) {
    const F = wallFrame(room, libBay.a, 0);
    F.inst(t.case2, -0.6, 0, 0.12); F.reserve(-0.6, 0.3, 1.1);
    F.inst(t.ladder, -0.2, 0, 1.08, 0.05);
    F.inst(t.globe, 1.3, 0, 0.75, R() * 3); F.reserve(1.3, 0.75, 0.5);
    F.inst(t.pile[2], 0.75, 0, 1.3, 0.5);
  }
  if (washBay) {
    const F = wallFrame(room, washBay.a, 0);
    const Wf = F.sub(0.9, 0.38); Wf.inst(t.wash); Wf.reserve(0, 0, 0.6);
    iJug(room, ...Wf.at(0.3, 0.8, 0.02));
    F.inst(t.armoire, -0.9, 0, 0.42); F.reserve(-0.9, 0.42, 0.8);
  }

  // ---- windows
  let wi = 0;
  for (const w of plan.wins) {
    const [x, z] = polar(w.ang, plan.R - 0.5);
    if (!plan.clear(x, z, 1.2)) continue;
    const F = wallFrame(room, w.ang, 0);
    F.inst(t.drapes);
    const m = (wi + year) % 3;
    if (m === 0) {
      F.inst(t.lowcase, 0, 0, 0.06); F.reserve(0, 0.3, 0.8);
      F.inst(t.scope, R.range(-0.6, -0.2), 1.12, 0.26, PI + R.range(-0.5, 0.5));
      if (wi < 3) iVase(room, ...F.at(0.6, 1.12, 0.26), 0.8); else F.inst(t.clutter[2], 0.6, 1.12, 0.26);
    } else if (m === 1) { F.inst(t.seat, 0, 0, 0.04); F.reserve(0, 0.3, 0.9); }
    else { F.inst(t.fscope, R.range(-0.4, 0.4), 0, 1.0, PI + R.range(-0.4, 0.4)); F.reserve(0, 1.0, 0.5); F.inst(t.stool, 0.7, 0, 1.5); }
    if (w.n[1] > 0.8) { const [ax, az] = polar(w.ang, plan.R - 0.2); K.sunShaft(room, [ax, 3.0, az], [ax, 0, az - 5.5], { r: 1.3, i: 0.03 }); }
    wi++;
  }

  // ---- reading corners in the midground
  for (const sgn of [1, -1]) {
    const a = A(sgn * 100 * flip), [x, z] = polar(a, 5.9);
    const F = new Frame(room, x, z, inward(a) + 0.4 * sgn);
    F.inst(t.rugMid, 0, 0, 0, PI / 2);
    F.inst(t.arm, -0.95, 0, -0.3, 0.75 + R() * 0.2);
    F.inst(sgn > 0 ? t.arm2 : t.arm, 0.95, 0, -0.35, -0.7 - R() * 0.2);
    F.inst(t.side, 0, 0, -0.75);
    K.litInst(F, t.candle, -0.12, 0.6, -0.8, 0, {});
    F.inst(t.pile[sgn > 0 ? 2 : 1], 0.1, 0.012, 0.6, R() * 3);
    if (sgn < 0) F.inst(t.cush[year % 2], -0.8, 0.012, 0.9, 2.5); else F.inst(t.lectern, 1.6, 0, 0.9, -1.9);
    F.reserve(0, 0, 1.5);
    room.inst(t.pendant, x, 3.1, z, 0);
    room.light(x, 2.8, z, { i: 5.5, r: 8, color: [1, 0.66, 0.4], size: 0.9, flicker: 0.02, vol: 0.25 });
  }

  if (plan.porch) {
    const s = plan.s;
    for (const e of [-1, 1]) {
      const a = s.a + e * 1.0, c = Math.cos(a), d = Math.sin(a);
      room.inst(t.sconce, s.x + c * plan.drumR, 2.2, s.z + d * plan.drumR, Math.atan2(c, d));
      const b = s.a + e * 1.5, cb = Math.cos(b), db = Math.sin(b);
      room.inst(t.banner, s.x + cb * (plan.drumR + 0.08), 4.0, s.z + db * (plan.drumR + 0.08), Math.atan2(cb, db), 0.85);
    }
  }
  K.spawns(room, [25, -25, 60, -60, 140, -140, 180].map((d) => polar(A(d), Math.abs(d) < 90 ? 4.6 : 6.3)));
}
