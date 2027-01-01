// Hufflepuff burrow dormitory.
import { PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, bez, qbez, spline, arc2, circle2, opening, offset2 } from '../kit.js';
import { doorOutline, shiftP } from '../arch.js';
import * as P from '../props.js';
import { iBook, iGoblet, iJug, iVase, iChair, iStool } from '../common.js';
import * as K from './dorm_kit.js';
import { T, mul, tpl, dtpl, Frame, polar, inward, onWall, cylBand, ring, disc, D2R, wrapA } from './dorm_kit.js';
import { BED, huffFrame, huffBedding } from './dorm_beds.js';
import { roundWall, roundColliders } from './dorm_tower.js';

const B = BED.hufflepuff;
const WOOD = 'dorm_h_wood', WOOD2 = 'dorm_h_wood2', CU = 'dorm_copper';
const WARM = [1, 0.62, 0.3];

export const look = { top: [0.045, 0.034, 0.023], bot: [0.03, 0.021, 0.014], glow: [1.0, 0.62, 0.3], glowK: 1.1, density: 0.4, day: 0, fill: 0, ceil: 0.7, env: 1.1, base: 0.5 };
// a windowless burrow keeps its lamps lit all day
export const opts = () => ({ levelFn: (v, w) => Math.max(v, w.night > 0.5 ? 0.75 : 0.85) });

const SPRING = 2.35;
const ceilY = (R, H, r) => { const t = clamp(r / R, 0, 1); return SPRING + (H - SPRING) * Math.pow(Math.max(0, 1 - t * t), 0.55); };
const RIBS = 10;

function shell(k, R, H, out, hw) {
  const hole = { a: 0, y: 0, poly: out.map(([x, y]) => [x, y < 1e-4 ? -0.01 : y]) };
  k.m('dorm_h_wall');
  roundWall(k, R, SPRING + 0.05, [hole], { step: 0.6, vstep: 0.8, grime: 0.15 });
  // dome
  k.m('dorm_h_wall', 0.92);
  k.surf(48, 10, (u, v) => { const a = u * TAU, r = R * Math.cos(v * PI * 0.5); return [Math.cos(a) * r, ceilY(R, H, r), Math.sin(a) * r]; }, { wrap: true, face: [0, -1, 0], uv: (u, v, p) => [p[0] + p[1] * 0.3, p[2] + p[1] * 0.3], pen: (u, v) => k.occ(lerp(0.7, 1, v * 2)) });
  k.m('dorm_h_floor'); disc(k, R + 0.3, 0, 1, { seg: 40 });
  // light-tight backing
  k.m('black'); disc(k, R + 0.8, H + 0.3, -1, { seg: 20, rings: [0, 1] }); cylBand(k, R + 0.6, SPRING - 0.2, H + 0.3, 0, TAU, { seg: 20 });
  // wainscot
  const cut = (hw + 0.28) / R;
  k.m('panel_honey', 0.85); cylBand(k, R - 0.025, 0, 0.9, cut, TAU - cut, { rows: 2, pen: (a, y) => k.occ(lerp(0.7, 1, y)) });
  k.m(WOOD2);
  ring(k, R, 0.88, [[0, 0.02], [0.02, 0.07], [0.06, 0.08], [0.09, 0.05], [0.09, -0.01]], cut, TAU - cut);
  ring(k, R, 0, [[0, 0.06], [0.12, 0.06], [0.15, 0.02]], cut, TAU - cut);
  ring(k, R, SPRING - 0.12, [[0, 0], [0.03, 0.1], [0.06, 0.13], [0.2, 0.13], [0.26, 0.05]]);
  // bent timber ribs
  k.m(WOOD2);
  for (let i = 0; i < RIBS; i++) {
    const a = ((i + 0.5) / RIBS) * TAU, c = Math.cos(a), s = Math.sin(a);
    const pts = [];
    for (let j = 0; j <= 12; j++) { const r = lerp(R - 0.05, 0.5, 1 - Math.cos((j / 12) * PI * 0.5)); pts.push([c * r, ceilY(R, H, r) - 0.05, s * r]); }
    k.c(0.88 + k.R() * 0.12);
    k.sweep(PROF.rect(0.16, 0.14, 0.25), pts, { closed: true, crease: 60, refFn: () => [-s, 0, c] });
    k.tf(c * R, SPRING - 0.12, s * R, inward(a), () => k.tf(0, 0, 0, -PI / 2, () => k.slab([[0, 0], [0.14, 0], [0.13, -0.08], [0.06, -0.16], [0.03, -0.26], [0, -0.28]], -0.07, 0.07, { back: true })));
  }
  k.c(1);
  for (const r of [3.6, 2.0]) { const y = ceilY(R, H, r); k.lathe2(0, y - 0.12, 0, [[r - 0.08, 0.2], [r - 0.08, 0.03], [r - 0.05, 0], [r + 0.05, 0], [r + 0.08, 0.03], [r + 0.08, 0.2]], { seg: 40, crease: 50 }); }
  k.lathe2(0, H - 0.2, 0, [[0, 0.05], [0.3, 0.04], [0.55, 0], [0.62, 0.06], [0.62, 0.25]], { seg: 24, crease: 50 });
  k.m(CU); k.torus(0, H - 0.17, 0, 0.4, 0.025, 24, 5);
  // round door frame
  onWall(k, 0, R, 0, () => {
    k.m(WOOD);
    k.archMould(out, [[-0.01, -0.3], [-0.01, 0.08], [0.04, 0.14], [0.14, 0.16], [0.22, 0.12], [0.26, 0.04], [0.27, -0.1]], 0, { crease: 60 });
    k.m(CU); k.archMould(offset2(out, 0.27), [[0, -0.05], [0, 0.03], [0.03, 0.05], [0.06, 0.03], [0.06, -0.05]], 0);
    k.m('brass');
    for (let i = 2; i < out.length - 2; i += 3) { const p = offset2(out, 0.13)[i]; k.ball(p[0], p[1], 0.165, 0.02, 1, 6); }
  }, true);
}

// ------------------------------------------------------------------ copper lamps
const AMBER = [1, 0.5, 0.16];
/** Glowing glass with a hot core fading toward the fittings. */
function glowGlass(k, x, y, z, prof, seg = 14, hot = 0.45) {
  k.m('dorm_lamp');
  k.lathe2(x, y, z, prof, { seg, crease: 85, pen: (i, t) => { const g = 0.25 + 0.65 * Math.exp(-(((t - hot) / 0.35) ** 2)); k.c(AMBER[0] * g, AMBER[1] * g * (0.7 + 0.3 * g), AMBER[2] * g * g); } });
}
function tableLamp(k, on = true) {
  k.m(CU);
  k.lathe2(0, 0, 0, [[0, 0], [0.075, 0], [0.078, 0.012], [0.03, 0.035], [0.02, 0.07], [0.06, 0.1], [0.075, 0.14], [0.06, 0.18], [0.025, 0.2], [0.03, 0.23]], { seg: 14, crease: 60 });
  k.torus(0, 0.14, 0, 0.076, 0.005, 14, 3);
  const glass = [[0.03, 0], [0.07, 0.035], [0.082, 0.08], [0.072, 0.125], [0.04, 0.165]];
  if (on) glowGlass(k, 0, 0.225, 0, glass, 14); else { k.m('ceramic', T('#b8a888')); k.lathe2(0, 0.225, 0, glass, { seg: 14, crease: 80 }); }
  k.m(CU);
  // broad domed shade
  k.lathe2(0, 0.36, 0, [[0.135, -0.02], [0.14, -0.01], [0.12, 0.02], [0.07, 0.06], [0.03, 0.08], [0.022, 0.11], [0, 0.125]], { seg: 16, crease: 60 });
  k.lathe2(0, 0.36, 0, [[0.135, -0.02], [0.04, 0.03]], { seg: 16, inward: true });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a); k.pipe([[c * 0.03, 0.225, s * 0.03], [c * 0.088, 0.3, s * 0.088], [c * 0.07, 0.37, s * 0.07]], 0.005, 3); }
}
function pendant(k, drop) {
  // cluster of three copper lanterns on a hoop
  k.m(CU);
  k.rod([0, 0.3, 0], [0, drop, 0], 0.012, 5);
  k.torus(0, 0.3, 0, 0.5, 0.02, 28, 5);
  k.turn(0, 0.15, 0, 0.06, 0.5, [[0, 0], [0.6, 0.15], [1, 0.3], [0.4, 0.5], [0.5, 0.8], [0.2, 1]], 10);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU, [x, z] = polar(a, 0.5);
    k.m(CU); k.rod([x, 0.3, z], [0, 0.62, 0], 0.008, 4); k.rod([0, 0.3, 0], [x, 0.3, z], 0.01, 4);
    k.rod([x, 0.3, z], [x, 0.2, z], 0.008, 4);
    k.lathe2(x, 0.06, z, [[0.19, -0.02], [0.195, -0.005], [0.15, 0.04], [0.09, 0.1], [0.04, 0.14], [0, 0.16]], { seg: 16, crease: 60 });
    k.lathe2(x, 0.06, z, [[0.19, -0.02], [0.06, 0.04]], { seg: 16, inward: true });
    k.lathe2(x, -0.2, z, [[0, -0.04], [0.02, -0.01], [0.03, 0.01], [0.07, 0.05], [0.08, 0.07]], { seg: 12 });
    for (let j = 0; j < 6; j++) { const b = (j / 6) * TAU; k.pipe(arc2(0, -0.04, 0.118, -1.0, 1.1, 5, 0.125).map(([r, y]) => [x + Math.cos(b) * r, y, z + Math.sin(b) * r]), 0.006, 3); }
    glowGlass(k, x, -0.14, z, [[0.07, 0], [0.105, 0.05], [0.112, 0.1], [0.1, 0.16], [0.07, 0.22]], 14, 0.5);
    k.mark('halo', x, -0.04, z, { size: 0.9, color: [0.06, 0.032, 0.01] });
  }
}
function wallLamp(k) {
  k.m(CU);
  k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.13, 0], [0.12, 0.015], [0.06, 0.03], [0, 0.035]], { seg: 14 }));
  k.pipe(bez([0, -0.02, 0.02], [0, -0.2, 0.15], [0, -0.2, 0.25], [0, -0.14, 0.25], 6), 0.012, 5);
  k.tf(0, -0.16, 0.25, 0, () => tableLamp(k), 0.85);
}
/** Bunches of herbs hung upside down to dry. */
function herbs(k) {
  const R = k.R;
  const kinds = [['#6e7040', null], ['#6a6a50', '#7a6a9a'], ['#8a7a48', '#b89a40']];
  kinds.forEach(([leaf, bloom], i) => {
    const x = (i - 1) * 0.26, y = -0.1 - (i % 2) * 0.06, L = 0.36 + R() * 0.08;
    k.m('linen', 0.55); k.pipe([[x, 0.02, 0], [x, y - 0.04, 0]], 0.004, 3);
    k.cyl(x, y - 0.07, 0, 0.02, 0.02, 0.03, 6, 0);
    for (let j = 0; j < 12; j++) {
      const a = j * 2.4 + i, s = 0.03 + R() * 0.06, l = L * R.range(0.75, 1.1), c = Math.cos(a), d = Math.sin(a);
      const p0 = [x + c * 0.008, y + 0.03, d * 0.008], p1 = [x + c * 0.012, y - 0.06, d * 0.012], p2 = [x + c * s, y - l, d * s];
      k.m('matte', mul(leaf, 0.7)); k.pipe([p0, p1, p2], 0.003, 3);
      if (bloom) { k.m('matte', mul(bloom, R.range(0.8, 1.1))); k.along(v3.lerp(p1, p2, 0.65), v3.sub(p2, p1), () => k.lathe2(0, 0, 0, [[0.004, 0], [0.014, 0.03], [0.012, 0.08], [0, 0.12]], { seg: 5 })); }
      else {
        k.m('dorm_cloth');
        for (let q = 0; q < 4; q++) {
          const p = v3.lerp(p1, p2, 0.3 + q * 0.22), b = a + q * 2.1, e = [Math.cos(b), 0, Math.sin(b)];
          k.c(mul(leaf, R.range(0.75, 1.15)));
          const tip = [p[0] + e[0] * 0.04, p[1] - 0.06, p[2] + e[2] * 0.04], m = v3.lerp(p, tip, 0.5);
          k.face(p, [m[0] - e[2] * 0.016, m[1], m[2] + e[0] * 0.016], tip, [m[0] + e[2] * 0.016, m[1], m[2] - e[0] * 0.016], [e[0], 0.3, e[2]]);
        }
      }
    }
  });
}

function templates(W) {
  const t = {};
  t.frame = tpl(W, 'h_bed', huffFrame, { cap: 8192 });
  t.bed = [0, 1, 2].map((v) => tpl(W, 'h_bedding' + v, (k) => huffBedding(k, v), { cap: 8192 }));
  t.stand = tpl(W, 'h_stand', (k) => K.nightstand(k, { wood: WOOD, metal: CU, arch: 'round', w: 0.48, h: 0.62, d: 0.4 }));
  t.lamp = dtpl(W, 'h_lamp', (k) => tableLamp(k));
  t.lampOff = dtpl(W, 'h_lampoff', (k) => tableLamp(k, false));
  t.pendant = tpl(W, 'h_pendant', (k) => pendant(k, 1.0));
  t.wlamp = tpl(W, 'h_wlamp', wallLamp);
  t.clutter = [
    dtpl(W, 'h_cl0', (k) => K.stack(k, 0, 0, 0, 2, { s: 0.9, colors: ['#7a5a28', '#5a3a20', '#34504a', '#7a3020'] })),
    dtpl(W, 'h_cl1', (k) => P.plant(k, 0, 0, 0, { kind: 'cactus', s: 0.4 })),
    dtpl(W, 'h_cl2', (k) => { P.cup(k, 0, 0, 0.03, { color: '#c8a860' }); K.apple(k, 0.02, 0, -0.1); }),
    dtpl(W, 'h_cl3', (k) => P.plant(k, 0, 0, 0, { kind: 'flower', s: 0.45, flower: '#d8a830' })),
  ];
  t.chest = [0, 1].map((i) => tpl(W, 'h_chest' + i, (k) => K.trunk(k, { mat: i ? WOOD2 : 'leather_brown', band: i ? WOOD : WOOD2, metal: CU, w: 0.85, d: 0.42, h: 0.4, dome: 0.04 })));
  t.onChest = [
    dtpl(W, 'h_oc0', (k) => K.folded(k, 0, 0, 0, ['#b08a3a', '#3a3430', '#c8b898'], 0, 0.9)),
    dtpl(W, 'h_oc1', (k) => { k.m('wool', T('#8a5a2a')); k.soft(0, 0.04, 0, 0.7, 0.08, 0.34, 0.035, 0.015, { seg: 1, sub: 2 }); }),
  ];
  t.rugBig = tpl(W, 'h_rugBig', (k) => P.roundRug(k, 0, 0, 2.1, 'art_rug_braid', { seg: 48, tint: 0.8 }));
  t.rug = tpl(W, 'h_rug', (k) => k.tf(0, 0, 0, 0, () => P.roundRug(k, 0, 0, 0.6, 'art_rug_braid', { seg: 28, tint: [0.85, 0.8, 0.75] }), [0.75, 1, 1.3]));
  t.table = tpl(W, 'h_table', (k) => {
    // low round table
    k.m(WOOD); k.lathe2(0, 0.4, 0, [[0, 0], [0.5, 0], [0.53, 0.02], [0.53, 0.045], [0.51, 0.06], [0, 0.06]], { seg: 28, crease: 50 });
    k.m(WOOD2); for (let i = 0; i < 4; i++) { const [x, z] = polar(i * PI / 2 + 0.4, 0.36); k.turn(x, 0, z, 0.04, 0.4, TURN.baluster, 8); }
    k.disc(0, 0.14, 0, 0.36, 16); k.disc(0, 0.12, 0, 0.36, 16, -1);
    K.stack(k, 0.05, 0.14, 0, 2);
    P.teapot(k, -0.12, 0.46, -0.05, { color: '#b8862e' }); P.cup(k, 0.12, 0.46, 0.18, { color: '#d8c8a0' }); P.cup(k, -0.25, 0.46, 0.2, { color: '#d8c8a0' });
    K.fruitBowl(k, 0.2, 0.46, -0.15, CU, null);
    k.mark('cyl', 0, 0, 0, { r: 0.52, h: 0.46 });
  });
  t.pouf = ['#94742e', '#5e5a36', '#7e5230'].map((c, i) => tpl(W, 'h_pouf' + i, (k) => P.pouf(k, { mat: i === 1 ? 'wool' : 'dorm_upholstery', color: c })));
  t.dresser = tpl(W, 'h_dresser', (k) => {
    P.cabinet(k, 1.3, 0.85, { wood: WOOD, metal: CU, drawers: 3, d: 0.48 });
    // open hutch with crockery
    k.m(WOOD);
    for (const s of [-1, 1]) k.rb(s * 0.6, 1.4, -0.12, 0.04, 1.1, 0.24, 0.008);
    k.rb(0, 1.4, -0.23, 1.2, 1.1, 0.02, 0.004);
    for (const y of [1.25, 1.62, 1.96]) k.rb(0, y, -0.12, 1.26, 0.035, 0.26, 0.008);
    k.tf(0, 1.97, -0.02, 0, () => k.slab([[-0.66, 0], ...arc2(0, 0, 0.66, PI, 0, 10, 0.2), [0.66, 0]].slice(1, -1), -0.03, 0.02, { bevel: 0.008 }));
    for (let i = 0; i < 4; i++) k.tf(-0.42 + i * 0.28, 1.76, -0.17, [1.35, 0, 0], () => P.plate(k, 0, 0, 0, 0.12, { mat: 'ceramic', tint: T(i % 2 ? '#c8a050' : '#d8ccb0'), seg: 14 }));
    for (let i = 0; i < 3; i++) P.jug(k, -0.38 + i * 0.2, 1.268, -0.12, { mat: i === 1 ? CU : 'ceramic', tint: i === 1 ? 1 : T('#b89a68'), s: 0.7 });
    K.stack(k, 0.35, 1.268, -0.12, 3, { rot: 1.57, s: 0.8 });
    P.plant(k, -0.4, 0.85, 0.05, { kind: 'fern', s: 0.5 });
  });
  t.wash = tpl(W, 'h_wash', (k) => K.washstand(k, { wood: WOOD, metal: CU, top: WOOD2, china: '#d8c8a0', band: '#a8822e', towel: '#c8b080' }));
  t.shelf = [0, 1].map((i) => tpl(W, 'h_shelf' + i, (k) => {
    K.wallShelf(k, 1.0, 0.24, WOOD);
    if (i === 0) { P.plant(k, -0.3, 0, 0.12, { kind: 'cactus', s: 0.45, ball: true }); P.plant(k, 0.0, 0, 0.12, { kind: 'trail', s: 0.6, vines: 4, len: 0.8, mat: 'ceramic', color: '#c8a050' }); P.plant(k, 0.32, 0, 0.12, { kind: 'cactus', s: 0.45 }); }
    else { P.bookRow(k, -0.45, 0.1, 0, 0.2, { h: 0.25, d: 0.17, gaps: 0 }); P.plant(k, 0.3, 0, 0.12, { kind: 'fern', s: 0.45 }); }
  }));
  t.hang = tpl(W, 'h_hangplant', (k) => P.hangingPlant(k, 0, 0, 0, { mat: CU, r: 0.2, drop: 0.8, len: 0.75, vines: 7 }));
  t.arm = tpl(W, 'h_arm', (k) => K.armchair(k, { color: '#8a6a2c', pillow: '#4a3a2a', pillowMat: 'wool', wood: WOOD2 }));
  t.fern = tpl(W, 'h_fern', (k) => { P.plant(k, 0, 0, 0, { kind: 'broad', s: 1.1, mat: CU }); k.mark('cyl', 0, 0, 0, { r: 0.25, h: 0.8 }); });
  t.warmer = dtpl(W, 'h_warmer', (k) => K.hungWarmer(k, CU, 0.68));
  t.crest = tpl(W, 'h_crest', (k) => {
    // round framed crest
    k.m('art_crest_hufflepuff');
    const r = 0.36, c = k.vertex(0, 0, 0.03, 0, 0, 1, 0.5, 0.5);
    for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU; k.vertex(Math.cos(a) * r, Math.sin(a) * r, 0.03, 0, 0, 1, 0.5 + Math.cos(a) * 0.42, 0.5 + Math.sin(a) * 0.42); }
    for (let i = 0; i < 28; i++) k.t(c, c + 1 + i, c + 2 + i);
    k.m(WOOD2); k.tf(0, 0, 0.03, [PI / 2, 0, 0], () => k.torus(0, 0, 0, r + 0.02, 0.04, 28, 6));
    k.m(CU); k.tf(0, 0, 0.05, [PI / 2, 0, 0], () => k.torus(0, 0, 0, r - 0.01, 0.012, 28, 4));
  });
  t.pic = [0, 1].map((i) => dtpl(W, 'h_pic' + i, (k) => P.painting(k, 0.6, 0.45, i ? 'art_land2' : 'art_land1', { frameMat: WOOD2, frame: 0.05 })));
  t.pegs = tpl(W, 'h_pegs', (k) => K.pegRail(k, 0.9, WOOD2, [(q) => K.hangingRobe(q, 1.1, '#2c2926', '#a8822e'), (q) => K.hangScarf(q, '#c09a30', '#2a2622')]));
  t.basket = dtpl(W, 'h_basket', (k) => { K.basket(k, 0, 0, 0, 0.24, 0.34); k.m('wool', T('#a8822e')); k.blob(0, 0.33, 0, 0.2, 0.1, 0.2, 0.2, 3, 10); k.m('wool', T('#7a4a2a')); k.blob(0.08, 0.38, 0.05, 0.12, 0.08, 0.12, 0.2, 5, 8); });
  t.slippers = dtpl(W, 'h_slip', (k) => K.slippers(k, 0, 0, 0, '#a8822e'));
  t.boots = dtpl(W, 'boots', (k) => K.boots(k));
  t.candle = dtpl(W, 'h_candle', (k) => K.chamberstick(k, 0, 0, 0, CU));
  t.herbs = dtpl(W, 'h_herbs', herbs);
  return t;
}

export function build(room, W) {
  const R = room.R, year = room.plan.year || 1, rad = room.r, H = room.h;
  const D = (room.doorways || [])[0];
  const a0 = D ? Math.atan2(D.l[2], D.l[0]) : 0;
  const out = D ? doorOutline(D) : doorOutline({ shape: 'circle', w: 1.6, h: 2.1, d: {} });
  const hw = Math.max(...out.map((p) => Math.abs(p[0])));
  K.fabric(room, tpl(W, `h_fab_${Math.round(rad * 10)}_${Math.round(hw * 100)}`, (k) => shell(k, rad, H, out, hw), { cap: 16384 }), -a0);
  roundColliders(room, D ? [{ a: a0, half: (hw * 0.8) / rad }] : []);
  room.floorCol();
  const t = templates(W);
  const flip = year % 2 ? 1 : -1;
  const A = (deg) => a0 + deg * flip * D2R;
  const wall = (deg, inset = 0) => { const a = A(deg), [x, z] = polar(a, rad - inset); return new Frame(room, x, z, inward(a)); };

  // ---- centre
  const centred = K.clearCentre(room, 1.9);
  const [cx, cz] = centred ? [0, 0] : polar(A(180), 1.2);
  const C = new Frame(room, cx, cz, R() * 6);
  room.inst(t.rugBig, 0, 0, 0, R() * 6);
  C.inst(t.table); room.reserve(cx, cz, 0.7);
  iGoblet(room, ...C.at(-0.05, 0.46, -0.32), 'copper');
  [95, 180, 265].forEach((deg, i) => {
    const [x, z] = polar(A(deg + R.range(-12, 12)), 1.0 + R() * 0.1);
    room.inst(t.pouf[(i + year) % 3], cx + x, 0.01, cz + z, R() * 6, 0.9); room.reserve(cx + x, cz + z, 0.3);
  });
  room.inst(t.pendant, 0, H - 0.15 - 1.0 + 0.0, 0, R() * 3);
  room.light(0, H - 1.3, 0, { i: 7, r: 7.5, color: WARM, size: 0.9, flicker: 0.03, vol: 0.25 });

  // ---- beds, gathered in two pairs and a single
  // [bed angle, nightstand angle]
  const degs = [[62, 82], [102, 122], [180, 160], [258, 238], [298, 278]];
  degs.forEach(([deg, sd], i) => {
    const F = wall(deg, B.l / 2 + 0.3).sub(0, 0, R.range(-0.04, 0.04));
    F.inst(t.frame); F.inst(t.bed[(i + year) % 3]);
    F.reserve(0, -0.5, 0.75); F.reserve(0, 0.5, 0.75);
    if ((i + year) % 2 === 0 || i === 1) {
      const cf = F.sub(R.range(-0.04, 0.04), B.l / 2 + 0.36, R.range(-0.08, 0.08));
      cf.inst(t.chest[(i + year) % 2]); cf.reserve(0, 0, 0.45);
      if (i === 1) iBook(room, ...cf.at(0.1, 0.44, 0)); else if (R() < 0.6) cf.inst(t.onChest[i % 2], 0, 0.44, 0);
    }
    const S = wall(sd, 0.45);
    S.inst(t.stand); S.reserve(0, 0, 0.35);
    const on = i === 0 || i === 2 || i === 4 || (i + year) % 2 === 0;
    S.inst(on ? t.lamp : t.lampOff, -0.11, 0.62, -0.05, 0, 1.0);
    if (i === 3) K.litInst(S, t.candle, 0.12, 0.62, 0.05); else S.inst(t.clutter[(i + year) % 4], 0.12, 0.62, 0.05, R() * 3);
    if (i === 0 || i === 4) S.light(0, 1.3, 0.6, { i: 2.2, r: 4.5, color: WARM, size: 0.5, flicker: 0.03, vol: 0.2 });
    const Wf = wall(deg, 0.02);
    if (i === 2) Wf.inst(t.crest, 0, 1.8, 0.03, 0, 1.15);
    else if ((i + year) % 2) Wf.inst(t.shelf[i % 2], 0, 1.55, 0.02);
    else { Wf.inst(t.pic[(i + year) % 2], -0.15, 1.78, 0.03); Wf.inst(t.pic[(i + year + 1) % 2], 0.42, 1.66, 0.04, 0, 0.6); }
    // rug and slippers in the gap
    const side = Math.sign(sd - deg) * flip; // +x on the wall frame points toward increasing angle
    if (i === 0 || i === 2 || i === 4) {
      F.inst(t.rug, side * 1.05, 0.004, 0.35, 0.1 * side);
      if (R() < 0.8) F.inst(t.slippers, side * 0.95, 0.016, 0.45, R() * 6);
    }
  });

  // ---- furnishing in the wider gaps
  { const F = wall(140, 0.45); F.inst(t.wash); F.reserve(0, 0, 0.6); iJug(room, ...F.at(0.3, 0.8, 0.02)); }
  { const F = wall(210, 0.42); F.inst(t.dresser); F.reserve(0, 0, 0.75); iVase(room, ...F.at(0.35, 0.85, 0.1), 0.8); }
  wall(226, 0.6).inst(t.fern, 0, 0, 0, R() * 3);
  wall(38, 0.06).inst(t.pegs, 0, 1.7, 0);
  wall(38, 0.55).inst(t.boots, 0.1, 0, 0, 0.5);
  wall(38, 0.6).inst(t.basket, 0.6 * flip, 0, 0.1, R() * 3);
  { const F = wall(326, 0.75).sub(0, 0, 0.5 * flip); F.inst(t.arm); F.reserve(0, 0, 0.6); }
  wall(326, 0.04).inst(t.wlamp, 0, 1.8, 0);
  wall(157, 0.04).inst(t.warmer, 0, 2.14, 0.03, 0, 0.95);
  wall(240, 0.04).inst(t.warmer, 0, 2.14, 0.03, 0, 0.95);
  wall(122, 0.04).inst(t.wlamp, 0, 1.7, 0);
  wall(82, 0.04).inst(t.shelf[0], 0, 1.45, 0.02, 0, 0.8);
  wall(278, 0.04).inst(t.shelf[1], 0, 1.45, 0.02, 0, 0.8);
  wall(194, 0.5).inst(t.basket, 0, 0, 0, R() * 3);

  // hanging plants and herbs from the ring beams
  for (const [deg, r] of [[92, 3.6], [150, 3.6], [222, 3.6], [318, 3.6], [60, 2.0]]) { const [x, z] = polar(A(deg), r); room.inst(t.hang, x, ceilY(rad, H, r) - 0.1 - 0.8 * 0.9, z, R() * 6, 0.9); }
  for (const deg of [150, 250]) { const a = A(deg), [x, z] = polar(a, 2.0); room.inst(t.herbs, x, ceilY(rad, H, 2.0) - 0.12, z, inward(a)); }

  K.spawns(room, [[12, 2.8], [-18, 2.6], [140, 2.3], [215, 2.3], [82, 2.0], [278, 2.0]].map(([d, r]) => polar(A(d), r)));
}
