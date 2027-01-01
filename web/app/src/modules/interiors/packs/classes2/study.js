// The Deputy Head's study: an antechamber of school records behind a carved screen, then a panelled
// room of tartan, a great hearth and an unforgiving desk set before the tall window.
import { candle, candelabra, corbel, column } from '../../lib.js';
import { PI, HP, TAU, c2, WARM, MOON, ART, clamp, lerp, ease, curve, jit, st, ell, limb, loft, turned, finial, frame, panel, wrapMould, ringV, discV, zAxis, artV, artDiscV, artDiscH, cloth, runnerX, tassel, bookStack, scrollG, quill, opening, shift, stroke, winOut, spans, fxAt, approach, pooled, LEATHERS, archPts } from './util.js';
import { masterChair, sternDesk, oakTable, sideboard, bookPress, wainscot, painting, chart, banner, drapes, rug, pillarCandles, corona, wallSconce, floorCandelabrum, deskLamp, grandHearth, logBasket, wand, spectacles, paperStack, lecternG, openTome } from './furn.js';
import { HALF_PROPS } from './kit.js';
import * as B from './beasts.js';
import { SMALL } from './layers.js';

const X0 = -9.1, X1 = 9.5, Z0 = -6.45, Z1 = 6.45, H = 5.4, CEIL = 5.36;
const SX = -2.6, AZ = 1.6, AW = 3.0;       // screen position and its arch
const WZ = 1.83, WZ2 = -3.9;               // windows on the east wall
const HX = 1.9;                            // hearth on the south wall
const DX = 5.5;                            // desk

export function preStudy(W) {
  W.addWindow('mcgonagall_study', X1, WZ2, { w: 1.5, h: 3.2, sill: 1.1, shape: 'round' });
}

// ------------------------------------------------------------------ small pieces
function gingerNewt(g) {
  g.m(c2('biscuit'));
  loft(g, [[0, 0.006, -0.05, 0.002, 0.003], [-0.006, 0.006, -0.03, 0.005, 0.005], [0, 0.007, -0.01, 0.011, 0.007], [0, 0.007, 0.012, 0.011, 0.007], [0, 0.007, 0.022, 0.008, 0.006], [0, 0.007, 0.032, 0.011, 0.007], [0, 0.006, 0.042, 0.004, 0.004]], { seg: 6, n: 2 });
  for (const s of [-1, 1]) for (const z of [-0.012, 0.012]) limb(g, [[s * 0.008, 0.006, z], [s * 0.02, 0.006, z + 0.004], [s * 0.024, 0.005, z + 0.014]], 0.004, 0.003, 4, 1);
  g.c(0.7); for (let i = 0; i < 4; i++) g.bx(-0.002, 0.013, -0.014 + i * 0.008, 0.002, 0.0155, -0.011 + i * 0.008, 'y'); g.c(1);
}
const TIN_R = 0.15, TIN_H = 0.1;
function tinBody(g) {
  g.m(c2('tin')); g.lathe([[0, 0], [TIN_R - 0.004, 0], [TIN_R, 0.006], [TIN_R, TIN_H]], { seg: 28 });
  g.m(c2('gilt')); g.torus(0, 0.008, 0, TIN_R, 0.005, 28, 4); g.torus(0, TIN_H, 0, TIN_R, 0.004, 28, 4);
  g.m(c2('pewter')).c(0.8); g.lathe([[TIN_R - 0.004, TIN_H], [TIN_R - 0.006, 0.02], [0, 0.02]], { seg: 24 }); g.c(1);
  g.m('parchment').c(0.9); g.disc(0, 0.05, 0, TIN_R - 0.008, 20); g.c(1);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.05 + (i % 3) * 0.025 : 0; st(g, 'newt', gingerNewt, Math.cos(a) * r, 0.052 + (i % 3) * 0.011 + (i > 5 ? 0.012 : 0), Math.sin(a) * r, [0.12 * (i % 2), a * 1.7, 0.1], 1.15); }
}
function tinLid(g) {
  g.m(c2('tin')); g.lathe([[TIN_R + 0.006, -0.03], [TIN_R + 0.006, 0.008], [TIN_R, 0.016]], { seg: 28 });
  g.m(c2('gilt')); g.torus(0, -0.03, 0, TIN_R + 0.006, 0.004, 28, 4); g.torus(0, 0.014, 0, TIN_R + 0.002, 0.005, 28, 4);
  g.m(c2('enamel')); artDiscH(g, SMALL.tin, 0, 0.017, 0, TIN_R, 28);
  g.m(c2('pewter')).c(0.7); g.disc(0, 0.01, 0, TIN_R, 20, -1); g.lathe([[TIN_R + 0.003, 0.01], [TIN_R + 0.003, -0.03]], { seg: 20 }); g.c(1);
}
/** The tartan tin of Ginger Newts. Using it lifts the lid and offers a biscuit. */
function biscuitTin(R, x, y, z, yaw) {
  const S = 1.15, s = R.state('tin', { open: 0, k: 0, n: 0, hop: 0 });
  R.at(x, y, z, yaw, () => {
    R.geo(() => R.d.in(0, 0, 0, 0, () => tinBody(R.d), S));
    const o = { x: 0, y: 0, z: 0, rx: 0, rz: 0 };
    R.mover(0, TIN_H * S, 0, 0, (g) => g.in(0, 0, 0, 0, () => tinLid(g), S), (t) => {
      const e = ease(s.k);
      o.y = e * 0.24 + Math.sin(t * 2) * 0.008 * e; o.z = -e * 0.16; o.rx = e * 0.95; o.rz = Math.sin(t * 1.3) * 0.06 * e;
      return o;
    }, { pad: 1 });
    const b = { x: 0, y: 0, z: 0, ry: 0, rx: 0, s: 0.001 };
    R.mover(0, 0.08 * S, 0, 0, (g) => g.in(0, 0, 0, 0, () => gingerNewt(g), 1.6), (t) => {
      const e = ease(clamp((s.k - 0.4) / 0.6, 0, 1));
      b.s = e < 0.02 ? 0.001 : 1; b.y = e * 0.2 + Math.abs(Math.sin(t * 3)) * 0.03 * e; b.z = e * 0.22; b.ry = t * 1.2; b.rx = 0.5 * e;
      return b;
    }, { pad: 1 });
    R.update((dt) => { if (s.open) { s.hop += dt; if (s.hop > 9) s.open = 0; } s.k = approach(s.k, s.open, dt, 1.6); });
    const fx = fxAt(R, 0, 0.15, 0);
    const lines = [['“吃块饼干吧。”罐盖自己掀开，一只姜汁蝾螈饼干跳了出来。', '"Have a biscuit." The lid lifts by itself and a Ginger Newt hops out.'], ['饼干很脆，姜味很冲。蝾螈的尾巴似乎还摆了一下。', 'Crisp, with a fierce bite of ginger. The newt\'s tail may have twitched.'], ['“拿一块就够了。”——罐底仿佛写着这句话。', '"One will do." The words seem to be written on the bottom of the tin.']];
    const go = () => {
      if (s.open && s.k > 0.5) { s.open = 0; fx.sound('clink', 0.4); return; }
      s.open = 1; s.hop = 0; fx.sound('clink', 0.5); fx.sound('magic_chime', 0.25); fx.burst('sparkle', [1, 0.75, 0.4], 0.3);
      fx.say(...lines[s.n++ % lines.length], 4);
    };
    R.use(0, 0.12, 0, '拿块饼干 Have a biscuit', go, { id: 'tin', r: 0.35, state: s, actions: { hit: () => go() } });
  });
}

function witchHat(g, col = [0.03, 0.09, 0.055]) {
  g.m(c2('velvet')).c(col);
  g.lathe([[0.1, 0.02], [0.2, 0.0], [0.27, 0.015], [0.27, 0.025], [0.2, 0.015], [0.13, 0.04]], { seg: 20, smooth: true, rmod: (t) => 1 + 0.03 * Math.sin(t * TAU * 3) });
  loft(g, [[0, 0.03, 0, 0.135, 0.135], [0, 0.14, 0, 0.1, 0.1], [0.01, 0.26, -0.01, 0.065, 0.065], [0.03, 0.36, -0.03, 0.035, 0.035], [0.07, 0.42, -0.07, 0.004, 0.004]], { seg: 14, n: 3, up: [0, 0, 1] });
  g.m(c2('tartan')).c(1); g.lathe([[0.137, 0.04], [0.122, 0.085]], { seg: 20 });
  g.m(c2('gilt')); g.bb(0, 0.062, 0.132, 0.04, 0.04, 0.01, 0.004);
}
function coatStand(g) {
  g.m(c2('walnut'));
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => limb(g, [[0, 0.35, 0], [0, 0.15, 0.12], [0, 0.03, 0.3]], 0.03, 0.02, 6, 3));
  g.lathe([[0.03, 0.25], [0.05, 0.35], [0.028, 0.5], [0.025, 1.6], [0.045, 1.7], [0.025, 1.8], [0.04, 1.9], [0, 1.96]], { seg: 8 });
  for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + 0.4, () => { limb(g, [[0, 1.6, 0], [0, 1.6, 0.14], [0, 1.7, 0.2]], 0.014, 0.012, 5, 3); g.ball(0, 1.71, 0.2, 0.022, 6); });
  // emerald travelling cloak
  g.in(0, 0, 0, 0.4, () => {
    g.m(c2('velvet')).c(0.035, 0.11, 0.065);
    g.surf(16, 8, (u, v) => { const a = (u - 0.5) * 4.2, r = lerp(0.2, 0.05, Math.pow(v, 1.6)) * (1 + 0.12 * Math.sin(u * 30) * (1 - v)); return [Math.sin(a) * r, lerp(0.35, 1.68, v), 0.2 + Math.cos(a) * r * 0.6 + (1 - v) * 0.04]; }, { facing: [0, 0, 1], twoSided: true, ao: (u) => 0.7 + 0.3 * Math.sin(u * 30) });
    g.c(1);
  });
  // tartan scarf
  g.in(0, 0, 0, 0.4 + HP, () => {
    g.m(c2('tartan'));
    for (const s of [-1, 1]) g.surf(2, 8, (u, v) => [s * 0.05 + (u - 0.5) * 0.13, 1.68 - (1 - v) * (s > 0 ? 0.85 : 0.65), 0.2 + 0.05 * (1 - v) + Math.sin(v * 9 + s) * 0.015], { facing: [0, 0, 1], twoSided: true, su: 0.13, sv: 0.8 });
    g.m(c2('fringe')); for (const s of [-1, 1]) { const y = 1.68 - (s > 0 ? 0.85 : 0.65); for (let i = 0; i < 6; i++) g.bx(s * 0.05 - 0.06 + i * 0.022, y - 0.06, 0.248, s * 0.05 - 0.05 + i * 0.022, y, 0.252); }
  });
  g.in(0, 1.9, 0, [0.12, 0.5, 0.08], () => witchHat(g));
}

function longcase(R) {
  R.solid(0, 0.22, 0.7, 0.44, 2.6);
  R.geo((g) => {
    const W = c2('walnut'); g.m(W);
    g.bmm(-0.34, 0, 0.02, 0.34, 0.14, 0.42, 0.015, { skip: 'y' }); g.bmm(-0.31, 0.14, 0.02, 0.31, 0.72, 0.39, 0.012);
    panel(g, 0, 0.43, 0.39, 0.44, 0.42, 0.02);
    wrapMould(g, 0.31, 0.02, 0.39, 0.72, 'ovolo', 0.03, 0.06); g.bmm(-0.31, 0.72, 0.02, 0.31, 0.8, 0.39, 0.01);
    g.bmm(-0.24, 0.8, 0.02, 0.24, 1.9, 0.16, 0.01);
    for (const s of [-1, 1]) { g.bmm(s * 0.24 - 0.03, 0.8, 0.1, s * 0.24 + 0.03, 1.9, 0.32, 0.008); turned(g, s * 0.25, 0.8, 0.32, 1.1, 0.025, 'col', 8); }
    g.bmm(-0.24, 0.8, 0.28, 0.24, 0.95, 0.32, 0.008); g.bmm(-0.24, 1.78, 0.28, 0.24, 1.9, 0.32, 0.008);
    for (const s of [-1, 1]) g.bmm(s * 0.19 - 0.04, 0.95, 0.28, s * 0.19 + 0.04, 1.78, 0.32, 0.008);
    g.m(c2('velvet')).c(0.2, 0.03, 0.03); g.vrect(-0.2, 0.9, 0.2, 1.85, 0.165); g.c(1);
    g.m(c2('brass')); for (const s of [-1, 1]) { g.cyl(s * 0.1, 1.3 + s * 0.1, 0.2, 0.025, 0.025, 0.16, 8, 3); g.rod([s * 0.1, 1.5, 0.2], [s * 0.1, 1.85, 0.2], 0.003, 0.003, 3, false); }
    g.m(W); wrapMould(g, 0.26, 0.02, 0.33, 1.88, 'ovolo', 0.05, 0.08); g.bmm(-0.31, 1.94, 0.02, 0.31, 2.0, 0.38, 0.01);
    g.bmm(-0.28, 2.0, 0.02, 0.28, 2.56, 0.33, 0.01);
    for (const s of [-1, 1]) { g.m(c2('brass')); turned(g, s * 0.27, 2.0, 0.35, 0.56, 0.018, 'col', 6); }
    g.m(c2('enamel')); artV(g, SMALL.clock, -0.22, 2.06, 0.22, 2.5, 0.335);
    g.m(c2('gilt')); frame(g, -0.22, 2.06, 0.22, 2.5, 0.33, 0.03, 0.02);
    g.m(c2('iron')); g.in(0, 2.28, 0.345, 0, () => { g.rz(-1.1, () => g.prism([[-0.008, 0], [0.008, 0], [0, 0.17]], 0, 0.004)); g.rz(1.9, () => g.prism([[-0.01, 0], [0.01, 0], [0, 0.11]], 0.004, 0.008)); });
    g.m(W); g.prism(shift(archPts('round', 0.56, 0.2, 8, { sill: false }), 0, 2.56), 0.02, 0.33);
    g.m(c2('gilt')); g.archMould(shift(archPts('round', 0.56, 0.2, 8, { sill: false }), 0, 2.56), 'archivoltS', 0.05, 0.05, 0.33);
    finial(g, 0, 2.79, 0.2, 0.2, 0.04); for (const s of [-1, 1]) finial(g, s * 0.28, 2.56, 0.3, 0.16, 0.03);
  });
  const o = { rz: 0 };
  R.mover(0, 1.8, 0.24, 0, (g) => { g.m(c2('brass')); g.rod([0, 0, 0], [0, -0.62, 0], 0.006, 0.006, 4); zAxis(g, 0, -0.66, -0.01, () => g.lathe([[0, 0], [0.09, 0.01], [0.08, 0.02], [0, 0.03]], { seg: 16 })); }, (t) => { o.rz = Math.sin(t * PI) * 0.09; return o; }, { pad: 1 });
  const fx = fxAt(R, 0, 2.2, 0.4);
  R.use(0, 1.6, 0.4, '查看座钟 Check the longcase clock', () => { fx.sound('bell', 0.4); fx.say('座钟分秒不差。迟到在这间办公室里是不可想象的。', 'The clock is exact to the second. Lateness is unthinkable in this office.'); }, { id: 'clock', r: 0.5 });
}

function mantelClock(g) {
  g.m(c2('walnut')); g.bmm(-0.22, 0, -0.08, 0.22, 0.05, 0.08, 0.01);
  g.prism([[-0.19, 0.05], [0.19, 0.05], [0.17, 0.14], [0.13, 0.3], ...curve(8, (t) => [Math.cos(t * PI) * 0.13, 0.3 + Math.sin(t * PI) * 0.13]).slice(1), [-0.17, 0.14]], -0.06, 0.06, { bevel: 0.01 });
  g.m(c2('enamel')); artDiscV(g, SMALL.clock, 0, 0.28, 0.063, 0.1, 24);
  g.m(c2('gilt')); ringV(g, 0, 0.28, 0.066, 0.103, 0.01, 24, 4); finial(g, 0, 0.42, 0, 0.08, 0.02);
  g.m(c2('iron')); g.in(0, 0.28, 0.068, 0, () => { stroke(g, [[0, 0], [0.05, 0.05]], 0.008); stroke(g, [[0, 0], [-0.02, 0.08]], 0.006); });
}

/** Round tripod table. */
function roundTable(g, r = 0.4, h = 0.68, W = c2('walnut')) {
  g.m(W);
  g.lathe([[0, h - 0.04], [r - 0.02, h - 0.04], [r, h - 0.025], [r, h - 0.01], [r - 0.015, h], [0, h]], { seg: 28 });
  g.lathe([[r * 0.7, h - 0.1], [r * 0.7, h - 0.04]], { seg: 20 });
  turned(g, 0, 0.16, 0, h - 0.24, 0.045, 'vase', 10);
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { limb(g, [[0, 0.24, 0], [0, 0.2, r * 0.4], [0, 0.08, r * 0.65], [0, 0.03, r * 0.8]], 0.035, 0.022, 6, 3); g.ball(0, 0.03, r * 0.8, 0.032, 6); });
}
/** Cloth thrown over a round table. */
function tableCloth(g, r, h, drop, mat = c2('tartan')) {
  g.m(mat);
  const N = 40;
  g.surf(N, 6, (u, v) => {
    const a = u * TAU, sq = 1 + 0.28 * Math.pow(Math.abs(Math.cos(a * 2)), 3);
    const t = clamp((v - 0.4) / 0.6, 0, 1), rr = v < 0.4 ? (v / 0.4) * r : r + 0.012 + t * 0.05 + Math.sin(a * 14) * 0.018 * t;
    return [Math.cos(a) * Math.max(rr, 0.001), h + 0.006 - t * drop * sq, Math.sin(a) * Math.max(rr, 0.001)];
  }, { facing: [0, 1, 0], uv: (u, v, p) => { const a = u * TAU, q = v < 0.4 ? (v / 0.4) * r : r + ((v - 0.4) / 0.6) * drop; return [Math.cos(a) * q, Math.sin(a) * q]; }, twoSided: true });
}

function settee(g, w = 2.1, mat = c2('tartang')) {
  const hw = w / 2;
  g.m(c2('walnut'));
  for (const x of [-hw + 0.1, 0, hw - 0.1]) for (const z of [-0.32, 0.32]) turned(g, x, 0, z, 0.18, 0.035, 'vase');
  g.m(mat).c(0.9);
  g.soft(0, 0.28, 0, w, 0.22, 0.82, 0.05, 0, 2);
  for (const s of [-1, 1]) g.soft(s * (hw - 0.18) / 2, 0.45, 0.08, hw - 0.2, 0.14, 0.66, 0.05, 0.02, 2);
  g.in(0, 0.7, -0.34, [-0.12, 0, 0], () => { g.soft(0, 0, 0, w - 0.1, 0.7, 0.18, 0.08, 0.03, 2); ell(g, 0, 0.33, 0, hw * 0.6, 0.1, 0.08, 12); });
  for (const s of [-1, 1]) { g.soft(s * (hw - 0.08), 0.5, 0.02, 0.16, 0.3, 0.8, 0.05, 0, 2); g.rod([s * (hw - 0.07), 0.66, -0.36], [s * (hw - 0.07), 0.66, 0.43], 0.1, 0.1, 10); }
  g.m(c2('tartan')).c(0.9);
  for (const s of [-1, 1]) g.in(s * (hw - 0.42), 0.68, -0.14, [-0.3, -s * 0.35, s * 0.1], () => g.soft(0, 0, 0, 0.42, 0.4, 0.1, 0.05, 0.04, 2));
  g.c(1);
}
function footstool(g, mat = c2('tartan')) {
  g.m(c2('walnut')); for (const i of [-1, 1]) for (const j of [-1, 1]) turned(g, i * 0.24, 0, j * 0.16, 0.2, 0.03, 'vase', 6);
  g.m(mat); g.soft(0, 0.28, 0, 0.62, 0.18, 0.46, 0.06, 0.02, 2);
  g.m(c2('fringe')); g.bx(-0.312, 0.2, -0.232, 0.312, 0.225, 0.232, 'yY');
}
/** Folded tartan throw draped over a chair arm (runs along local z). */
function throwOver(g, mat = c2('tartana')) {
  g.m(mat);
  g.surf(10, 4, (u, v) => { const a = (u - 0.5) * 2, k = Math.abs(a); const x = k < 0.3 ? (a / 0.3) * 0.1 : Math.sign(a) * (0.1 + (k - 0.3) * 0.06); const y = k < 0.3 ? 0.1 - (k / 0.3) ** 2 * 0.06 : 0.04 - (k - 0.3) * 0.6; return [x + Math.sin(v * 10) * 0.012 * k, y, (v - 0.5) * 0.45]; }, { facing: [0, 1, 0], twoSided: true, su: 1.0, sv: 0.45 });
}

function chessTable(g) {
  roundTable(g, 0.5, 0.74);
  const y = 0.74, c = 0.055;
  g.m(c2('oakd')); g.bb(0, y + 0.015, 0, 0.52, 0.03, 0.52, 0.008);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.m('gloss').c((i + j) % 2 ? [0.6, 0.52, 0.38] : [0.06, 0.035, 0.025]); g.hrect((i - 4) * c, (j - 4) * c, (i - 3) * c, (j - 3) * c, y + 0.032); }
  const piece = (i, j, k, white) => {
    g.m('gloss').c(white ? [0.7, 0.66, 0.58] : [0.04, 0.035, 0.035]);
    const h = [0.05, 0.07, 0.08, 0.1, 0.115][k], x = (i - 3.5) * c, z = (j - 3.5) * c, yy = y + 0.032;
    g.lathe([[0.018, 0], [0.018, 0.008], [0.009, 0.018], [0.007, h * 0.7], [0.013, h * 0.75], [0.008, h * 0.8], [0.012, h * 0.9], [0, h]], { x, y: yy, z, seg: 6 });
    if (k === 4) { g.bx(x - 0.002, yy + h - 0.005, z - 0.002, x + 0.002, yy + h + 0.018, z + 0.002); g.bx(x - 0.008, yy + h + 0.006, z - 0.002, x + 0.008, yy + h + 0.01, z + 0.002); }
  };
  for (const [i, j, k] of [[0, 0, 1], [4, 0, 4], [3, 2, 3], [5, 2, 2], [2, 1, 2], [0, 1, 0], [1, 1, 0], [3, 3, 0], [4, 3, 0], [6, 1, 0], [7, 2, 0], [6, 0, 1]]) piece(i, j, k, true);
  for (const [i, j, k] of [[0, 7, 1], [6, 7, 4], [2, 5, 2], [5, 5, 2], [3, 6, 3], [0, 6, 0], [1, 6, 0], [4, 4, 0], [3, 5, 0], [6, 6, 0], [7, 6, 0], [5, 7, 1]]) piece(i, j, k, false);
  g.c(0.5).m('matte'); for (let i = 0; i < 6; i++) g.bb(0.3 + (i % 3) * 0.03, y + 0.008, -0.1 + i * 0.03, 0.02, 0.014, 0.016, 0.004);
  g.c(1);
}

function broom(g) {
  g.m(c2('walnut')); limb(g, [[0, 0.3, 0], [0.01, 0.9, 0], [-0.01, 1.5, 0.01], [0.02, 1.65, 0.03]], 0.02, 0.015, 6, 3);
  g.m('straw').c(0.4, 0.32, 0.25); g.lathe([[0.1, 0], [0.09, 0.15], [0.06, 0.35], [0.03, 0.45]], { seg: 10, rmod: (t) => 1 + 0.08 * Math.sin(t * TAU * 9) });
  g.m(c2('brass')).c(1); g.torus(0, 0.4, 0, 0.045, 0.01, 10, 3); g.torus(0, 0.3, 0, 0.068, 0.008, 10, 3);
}

/** Cabinet of many small labelled drawers for pupil records. */
function records(g, x0, x1, h = 2.2, d = 0.5) {
  const W = c2('oakd'); g.m(W);
  g.bmm(x0, 0, 0, x1, 0.12, d + 0.02, 0.012, { skip: 'y' }); g.bmm(x0 + 0.01, 0.1, 0, x1 - 0.01, h, d - 0.02, 0.01);
  g.bmm(x0 - 0.04, h, 0, x1 + 0.04, h + 0.08, d + 0.05, 0.015); wrapMould(g, (x1 - x0) / 2, 0, d, h - 0.06, 'ovolo', 0.04, 0.06, false, (x0 + x1) / 2);
  const nx = Math.max(1, Math.round((x1 - x0) / 0.36)), ny = Math.round((h - 0.25) / 0.26), cw = (x1 - x0 - 0.08) / nx, ch = (h - 0.25) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) st(g, 'drawer' + cw.toFixed(2) + ch.toFixed(2), (q) => {
    q.m(c2('oak')); q.bb(0, 0, 0, cw - 0.025, ch - 0.025, 0.03, 0.008);
    q.m(c2('brass')); q.bx(-0.06, 0.02, 0.015, 0.06, 0.07, 0.02, 'z'); q.bx(-0.04, -0.06, 0.015, 0.04, -0.045, 0.04, 'z');
    q.m('parchment'); q.vrect(-0.05, 0.028, 0.05, 0.062, 0.021);
  }, x0 + 0.04 + (i + 0.5) * cw, 0.15 + (j + 0.5) * ch, d - 0.01, 0, 1, [0.8 + g.R() * 0.2, 0.8 + g.R() * 0.1, 0.8]);
}
/** Pigeonholes stuffed with scrolls. */
function pigeonholes(g, x0, x1, y0, y1, d = 0.36) {
  const W = c2('oakd'), nx = Math.max(1, Math.round((x1 - x0) / 0.3)), ny = Math.max(1, Math.round((y1 - y0) / 0.26)), cw = (x1 - x0) / nx, ch = (y1 - y0) / ny;
  g.m(W).c(0.55); g.vrect(x0, y0, x1, y1, 0.02); g.c(1);
  for (let i = 0; i <= nx; i++) g.bx(x0 + i * cw - 0.012, y0, 0.02, x0 + i * cw + 0.012, y1, d, 'z');
  for (let j = 0; j <= ny; j++) g.bx(x0, y0 + j * ch - 0.012, 0.02, x1, y0 + j * ch + 0.012, d, 'z');
  const ties = ['wool_red', 'wool_green', 'wool_blue', 'wool_gold'];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = x0 + (i + 0.5) * cw, y = y0 + j * ch + 0.012, tie = ties[(i + (j >> 1)) % 4], k = (g.R() * 4) | 0;
    if (k === 3) { g.in(x, y, d - 0.16, 0, () => { g.m('parchment'); for (let q = 0; q < 4; q++) { g.jit(0.2); g.bx(-cw * 0.4, q * 0.025, -0.13, cw * 0.4, q * 0.025 + 0.022, 0.13 - (q % 2) * 0.01, 'yz'); } g.c(1); }); continue; }
    st(g, 'holes' + k + tie, (q) => {
      const P = [[[-0.07, 0], [0, 0], [0.07, 0], [-0.035, 0.058], [0.035, 0.058], [0, 0.116]], [[-0.06, 0], [0.01, 0], [0.08, 0], [-0.025, 0.058]], [[-0.04, 0], [0.04, 0], [0, 0.058]]][k];
      for (const [a, b] of P) { q.m('parchment').jit(0.25); const z = 0.1 + q.R() * 0.05; q.rod([a, b + 0.033, -0.16], [a, b + 0.033, z], 0.033, 0.033, 7); q.m(tie).c(1); q.rod([a, b + 0.033, z - 0.07], [a, b + 0.033, z - 0.05], 0.036, 0.036, 7, false); q.m('parchment').c(0.5); discV(q, a, b + 0.033, z + 0.002, 0.016, 6); }
    }, x, y, d - 0.16);
  }
}

function noticeBoard(g, w, h) {
  g.m(c2('oakd')); g.bb(0, 0, 0.02, w + 0.1, h + 0.1, 0.04, 0.01); frame(g, -w / 2, -h / 2, w / 2, h / 2, 0.04, 0.07, 0.04);
  g.m(c2('velvet')).c(0.06, 0.14, 0.09); g.vrect(-w / 2, -h / 2, w / 2, h / 2, 0.042); g.c(1);
  const nx = Math.round(w / 0.36), ny = Math.round(h / 0.42);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = -w / 2 + (i + 0.5) * (w / nx), y = -h / 2 + (j + 0.5) * (h / ny);
    g.in(x, y, 0.046, [0, 0, jit(g.R, 0.03)], () => {
      if ((i + j) % 2) { g.m(c2('paper2')); artV(g, SMALL.notice, -0.13, -0.16, 0.13, 0.16, 0); } else { g.m('paper'); g.fitV(-0.12, -0.16, 0.12, 0.16, 0, 0.5); }
      g.m('gloss').c(0.5, 0.04, 0.03); discV(g, 0, 0.14, 0.004, 0.014, 8); g.c(1);
    });
  }
}

/** Targe with crossed broadswords. */
function targe(g) {
  for (const s of [-1, 1]) g.in(0, 0, 0.04, [0, 0, s * 0.75], () => {
    g.m('steel'); g.prism([[-0.03, -0.45], [0.03, -0.45], [0.025, 0.7], [0, 0.82], [-0.025, 0.7]], -0.005, 0.005);
    g.m(c2('brass')); g.bb(0, -0.46, 0, 0.26, 0.03, 0.03, 0.008); g.ball(0, -0.7, 0, 0.035, 8);
    for (let i = -1; i <= 1; i++) limb(g, [[i * 0.06, -0.46, 0.01], [i * 0.07, -0.56, 0.07], [0, -0.67, 0.02]], 0.008, 0.008, 4, 3);
    g.m('leather_brown'); g.cyl(0, -0.67, 0, 0.018, 0.018, 0.2, 6);
  });
  zAxis(g, 0, 0, 0.07, () => {
    g.m('leather_brown'); g.lathe([[0, 0], [0.36, 0], [0.36, 0.03], [0.25, 0.06], [0, 0.08]], { seg: 28 });
    g.m(c2('brass')); g.torus(0, 0.02, 0, 0.36, 0.018, 28, 4); g.torus(0, 0.062, 0, 0.24, 0.01, 24, 3); g.lathe([[0.1, 0.07], [0.08, 0.11], [0.02, 0.14], [0, 0.24]], { seg: 14 });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.ball(Math.cos(a) * 0.3, 0.045, Math.sin(a) * 0.3, 0.016, 5); }
  });
}

function owlPerch(g) {
  g.m(c2('walnut')); g.lathe([[0.26, 0], [0.26, 0.04], [0.1, 0.1], [0.05, 0.2], [0.03, 0.4], [0.05, 0.7], [0.028, 0.8], [0.028, 1.45]], { seg: 10 });
  g.rod([-0.3, 1.45, 0], [0.3, 1.45, 0], 0.025, 0.025, 8);
  g.m(c2('brass')); for (const s of [-1, 1]) g.ball(s * 0.32, 1.45, 0, 0.035, 6);
  g.lathe([[0, 1.2], [0.2, 1.2], [0.22, 1.23], [0, 1.215]], { seg: 14 });
}

function ladder(g, h, lean) {
  g.m(c2('oak'));
  for (const s of [-1, 1]) g.bar([s * 0.24, 0, lean], [s * 0.24, h, 0], 0.05, 0.07, 0.01);
  for (let y = 0.3; y < h - 0.1; y += 0.3) g.rod([-0.24, y, lean * (1 - y / h)], [0.24, y, lean * (1 - y / h)], 0.018, 0.018, 6);
  g.m(c2('brass')); for (const s of [-1, 1]) g.in(s * 0.24, 0.05, lean, [0, 0, HP], () => g.cyl(0, -0.015, 0, 0.05, 0.05, 0.03, 10, 3));
}

/** Heavier, taller version of the stern desk with a gallery and claw feet. */
function headDesk(g, w, d) {
  sternDesk(g, w, d, { wood: c2('walnut'), inlay: 'leather_green' });
  const hw = w / 2, hd = d / 2;
  g.m(c2('walnut'));
  // low moulded upstand along the front edge
  g.bb(0, 0.85, hd - 0.01, w - 0.06, 0.06, 0.05, 0.015);
  for (const s of [-1, 1]) { g.bb(s * (hw - 0.03), 0.87, hd - 0.01, 0.09, 0.1, 0.09, 0.015); finial(g, s * (hw - 0.03), 0.92, hd - 0.01, 0.12, 0.03); }
  // heavy corner pilasters
  for (const s of [-1, 1]) { g.bb(s * (hw - 0.02), 0.4, hd - 0.02, 0.12, 0.72, 0.12, 0.015); g.bb(s * (hw - 0.02), 0.07, hd - 0.02, 0.16, 0.14, 0.16, 0.02); g.bb(s * (hw - 0.02), 0.72, hd - 0.02, 0.15, 0.06, 0.15, 0.015); }
  // inkwell stand
  g.in(0.55, 0.823, 0.2, PI, () => {
    g.m('marble_dark'); g.bb(0, 0.015, 0, 0.34, 0.03, 0.16, 0.008);
    for (const s of [-1, 1]) { g.m(s < 0 ? 'glass_dark' : 'gloss').c(s < 0 ? [1, 1, 1] : [0.3, 0.02, 0.02]); g.bb(s * 0.09, 0.065, 0, 0.07, 0.07, 0.07, 0.01); g.m(c2('brass')).c(1); g.lathe([[0.03, 0.1], [0.03, 0.115], [0.01, 0.125], [0, 0.14]], { x: s * 0.09, seg: 8 }); }
  });
}

function paperTray(g) {
  g.m(c2('walnut'));
  for (let i = 0; i < 3; i++) { const y = i * 0.09; g.bb(0, y + 0.008, 0, 0.28, 0.016, 0.36, 0.004); for (const s of [-1, 1]) g.bb(s * 0.135, y + 0.03, 0, 0.012, 0.05, 0.36, 0.004); g.bb(0, y + 0.03, -0.175, 0.28, 0.05, 0.012, 0.004); g.in(0, y + 0.016, 0, 0, () => paperStack(g, 3 + i)); }
  g.m(c2('brass')); for (const i of [-1, 1]) for (const j of [-1, 1]) g.cyl(i * 0.135, 0, j * 0.17, 0.006, 0.006, 0.24, 4);
}

function thistleVase(g) {
  g.m(c2('pewter')); g.lathe([[0.06, 0], [0.07, 0.02], [0.05, 0.05], [0.1, 0.14], [0.08, 0.24], [0.05, 0.28], [0.07, 0.32], [0.06, 0.32], [0, 0.28]], { seg: 14 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.06 + (i % 3) * 0.06, h = 0.5 + ((i * 7) % 5) * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r;
    g.m('matte').c(0.12, 0.17, 0.1); limb(g, [[x * 0.2, 0.28, z * 0.2], [x * 0.6, (0.3 + h) / 2, z * 0.6], [x, h, z]], 0.006, 0.005, 4, 2);
    g.c(0.16, 0.2, 0.12); ell(g, x, h, z, 0.028, 0.03, 0.028, 6);
    g.m(c2('cloth')).c(0.35, 0.16, 0.32); g.lathe([[0.015, h + 0.015], [0.035, h + 0.07], [0, h + 0.075]], { x, z, seg: 7 });
  }
  g.c(1);
}

function heatherPot(g) {
  g.m('terracotta').c(0.8); g.lathe([[0.2, 0], [0.28, 0.4], [0.31, 0.42], [0.31, 0.48], [0.27, 0.48], [0, 0.44]], { seg: 14 }); g.c(1);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.05 + 0.3 * Math.sqrt(i / 26), h = 0.95 - r * 0.7 + g.R() * 0.15, x = Math.cos(a) * r, z = Math.sin(a) * r;
    g.m('matte').c(0.08, 0.12, 0.05); limb(g, [[x * 0.5, 0.44, z * 0.5], [x, h, z]], 0.03, 0.02, 4, 1);
    g.m(c2('cloth')).jit(0.3, [0.42, 0.24, 0.38]); g.rod([x * 0.85, h - 0.18, z * 0.85], [x * 1.05, h + 0.04, z * 1.05], 0.035, 0.01, 5);
  }
  g.c(1);
}

// ------------------------------------------------------------------ architecture
function ceiling(g) {
  const W = c2('oakd');
  g.m(c2('ceilg')).ao(0.7); g.hrect(X0, Z0, X1, Z1, CEIL, false); g.ao(1);
  const grid = (x0, x1, nx, nz) => {
    const bx = (x1 - x0) / nx, bz = (Z1 - Z0) / nz, dep = 0.3, bw = 0.13;
    g.m(W);
    for (let i = 0; i <= nx; i++) { const x = x0 + i * bx; g.bmm(Math.max(x0, x - bw), CEIL - dep, Z0, Math.min(x1, x + bw), CEIL, Z1, 0.03); }
    for (let j = 0; j <= nz; j++) { const z = Z0 + j * bz; g.bmm(x0, CEIL - dep + 0.01, Math.max(Z0, z - bw), x1, CEIL, Math.min(Z1, z + bw), 0.03); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = x0 + (i + 0.5) * bx, cz = Z0 + (j + 0.5) * bz;
      st(g, 'coffer' + bx.toFixed(2), (q) => {
        const hx = bx / 2 - bw, hz = bz / 2 - bw;
        q.m(c2('oak'));
        for (const s of [-1, 1]) { q.bx(-hx, -0.08, s * hz - (s > 0 ? 0.08 : 0), hx, 0, s * hz + (s < 0 ? 0.08 : 0), 'Y'); q.bx(s * hx - (s > 0 ? 0.08 : 0), -0.08, -hz, s * hx + (s < 0 ? 0.08 : 0), 0, hz, 'Y'); }
        const e = 0.22; q.c(0.8); for (const s of [-1, 1]) { q.bx(-hx + e, -0.03, s * (hz - e) - 0.03, hx - e, 0, s * (hz - e) + 0.03, 'Y'); q.bx(s * (hx - e) - 0.03, -0.03, -hz + e, s * (hx - e) + 0.03, 0, hz - e, 'Y'); }
        q.m(c2('gilt')).c(0.55); q.lathe([[0, -0.07], [0.05, -0.06], [0.09, -0.03], [0.15, -0.02], [0.17, 0]], { seg: 16, rmod: (t) => 1 + 0.12 * Math.cos(t * TAU * 8) });
      }, cx, CEIL, cz);
    }
    g.m(c2('gilt')).c(0.5);
    for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) g.lathe([[0, -0.14], [0.05, -0.1], [0.04, -0.06], [0.12, -0.02], [0.13, 0.01]], { x: x0 + i * bx, y: CEIL - dep, z: Z0 + j * bz, seg: 8 });
    g.c(1);
  };
  grid(SX, X1, 6, 6); grid(X0, SX, 3, 6);
}

/** Carved timber screen between antechamber and study. Frame: runs along local x, centred on the arch. */
function screen(g, a, b) {
  const W = c2('oakd'), hw = AW / 2, ah = 3.9, top = CEIL, t = 0.16;
  const arch = opening('tudor', AW, ah, 10, 1.1);
  g.m(W);
  g.wallHole(a, b, 0, top, arch, t); g.wallHole(a, b, 0, top, arch, -t, { dir: -1 }); g.reveal(arch, t, -t);
  for (const f of [0, PI]) g.in(0, 0, 0, f, () => {
    const [p, q] = f ? [-b, -a] : [a, b];
    g.m(W); g.archMould(arch, 'archivolt', 0.28, 0.14, t);
    g.in(0, 0, t, 0, () => {
      for (const [u0, u1] of [[p, -hw - 0.5], [hw + 0.5, q]]) {
        wainscot(g, u0, u1, 1.5, { linen: true });
        // upper blind tracery
        const n = Math.max(1, Math.round((u1 - u0) / 0.8)), w = (u1 - u0) / n;
        for (let i = 0; i < n; i++) st(g, 'trac' + w.toFixed(2), (k) => {
          const pts = shift(opening('gothic', w - 0.16, 2.5, 6), 0, 1.8);
          k.m(c2('wallg')); k.fill(pts, 0.01);
          k.m(W); k.archMould(pts, 'archivoltS', 0.07, 0.06, 0);
          k.bb(0, 2.75, 0.03, 0.04, 1.9, 0.04, 0.008);
          ringV(k, 0, 3.9, 0.03, 0.13, 0.02, 14, 4);
          for (const s of [-1, 1]) k.archMould(shift(archPts('gothic', (w - 0.2) / 2, 0.4, 4, { sill: false }), s * (w - 0.2) / 4, 3.45), 'archivoltS', 0.03, 0.04, 0);
        }, u0 + (i + 0.5) * w, 0, 0);
        g.m(W); g.mould(u0, u1, 4.45, 'string', 0.08, 0.12);
      }
      g.m(W); g.mould(p, q, top - 0.62, 'cornice', 0.2, 0.3);
      g.m(c2('carvew')); g.vrect(p, top - 0.8, q, top - 0.62, 0.012);
      g.m(W);
      for (const s of [-1, 1]) { const x = s * (hw + 0.38); g.blk(x, 0, 0.1, 0.3, 0.5, 0.24, 0.02, { skip: 'y' }); column(g, x, 0.5, 0.12, 0.08, ah - 1.6, { seg: 10, plinth: false }); g.blk(x, ah - 1.1, 0.12, 0.3, 0.12, 0.28, 0.02); finial(g, x, ah - 0.98, 0.12, 0.5, 0.07); }
      g.m(c2('gilt')).c(0.8); zAxis(g, 0, ah + 0.42, 0, () => g.lathe([[0.2, 0], [0.18, 0.05], [0.1, 0.08], [0, 0.1]], { seg: 16, rmod: (k) => 1 + 0.1 * Math.cos(k * TAU * 8) })); g.c(1);
    });
  });
  // tied-back tartan portières
  g.m(c2('brass')); g.rod([-hw, ah - 0.75, 0], [hw, ah - 0.75, 0], 0.025, 0.025, 6);
  for (const s of [-1, 1]) {
    g.m(c2('tartanbig')).c(0.85);
    const x0 = s < 0 ? -hw : hw - 0.75;
    cloth(g, x0, x0 + 0.75, 0.03, ah - 0.75, 0, { folds: 5, amp: 0.06, nv: 10, anchor: s < 0 ? 0 : 1, gather: (v) => 0.35 + 0.65 * Math.min(1, Math.abs(v - 0.4) * (v > 0.4 ? 1.7 : 2.2)), twoSided: true, ph: s });
    g.c(1).m(c2('fringe')); g.torus(s * (hw - 0.14), 0.03 + 0.4 * (ah - 0.78), 0, 0.16, 0.022, 12, 4); tassel(g, s * (hw - 0.3), 0.03 + 0.4 * (ah - 0.78), 0.05, 1.4);
  }
}

function pilaster(g, x, h = CEIL - 0.3) {
  st(g, 'spil', (q) => {
    q.m(c2('oakd')); q.bmm(x * 0 - 0.16, 0, 0, 0.16, h, 0.12, 0.015, { skip: 'y' }); q.bmm(-0.2, 0, 0, 0.2, 0.4, 0.17, 0.02, { skip: 'y' });
    q.bmm(-0.2, 1.42, 0, 0.2, 1.6, 0.17, 0.02); q.bmm(-0.21, h - 0.25, 0, 0.21, h, 0.2, 0.02);
    for (const k of [-1, 0, 1]) q.bb(k * 0.08, (1.7 + h - 0.35) / 2, 0.125, 0.04, h - 2.15, 0.03, 0.012);
    q.m(c2('gilt')).c(0.7); q.bx(-0.17, h - 0.3, 0, 0.17, h - 0.26, 0.14, 'z');
  }, x, 0, 0);
}

// ------------------------------------------------------------------ build
function build(R) {
  if (!R.dry) ART.need('mcg');
  const door = R.doors[0] || { x: X0, z: 1.33, w: 1.6, h: 2.9 };
  const south = (x, fn) => R.at(x, 0, Z0, 0, fn), north = (x, fn) => R.at(x, 0, Z1, PI, fn), east = (z, fn) => R.at(X1, 0, z, -HP, fn), west = (z, fn) => R.at(X0, 0, z, HP, fn);
  const wins = R.windows.map((w) => ({ w, o: winOut(R, w) }));

  // ================================================================ shell
  R.geo((g) => {
    ceiling(g);
    const wall = (a, b, cuts, topCuts = []) => {
      for (const [p, q] of spans(a, b, cuts)) wainscot(g, p, q, 1.5, { pitch: 0.8 });
      g.m(c2('oakd'));
      for (const [p, q] of spans(a, b, topCuts)) { g.mould(p, q, CEIL - 0.62, 'cornice', 0.2, 0.32); g.m(c2('carvew')); g.vrect(p, CEIL - 0.8, q, CEIL - 0.62, 0.012); g.m(c2('gilt')).c(0.6); g.mould(p, q, CEIL - 0.84, 'torus', 0.03, 0.04); g.c(1).m(c2('oakd')); }
    };
    g.in(0, 0, Z0, 0, () => { wall(X0, SX, []); wall(SX, X1, [[HX - 1.7, HX + 1.7]], [[HX - 1.6, HX + 1.6]]); });
    g.in(0, 0, Z1, PI, () => { wall(-SX, -X0, []); wall(-X1, -SX, []); });
    g.in(X0, 0, 0, HP, () => wall(-Z1, -Z0, [[-door.z - 1.2, -door.z + 1.2]]));
    g.in(X1, 0, 0, -HP, () => {
      const cuts = wins.map(({ w, o }) => [w.z - o.w / 2 - 0.3, w.z + o.w / 2 + 0.3]);
      wall(Z0, Z1, cuts, cuts);
      for (const [p, q] of cuts) wainscot(g, p, q, 0.95, { pitch: 0.8 });
    });
    for (const x of [5.0, 7.1]) g.in(x, 0, Z0, 0, () => pilaster(g, 0));
    for (const x of [2.3, 7.1]) g.in(x, 0, Z1, PI, () => pilaster(g, 0));
    g.in(SX, 0, AZ, HP, () => screen(g, -(Z1 - AZ), AZ - Z0));
    // floor border
    g.m(c2('oakd'));
    for (const [a, b, c, d] of [[SX + 0.9, Z0 + 0.9, X1 - 0.9, Z0 + 1.02], [SX + 0.9, Z1 - 1.02, X1 - 0.9, Z1 - 0.9], [SX + 0.9, Z0 + 0.9, SX + 1.02, Z1 - 0.9], [X1 - 1.02, Z0 + 0.9, X1 - 0.9, Z1 - 0.9]]) g.hrect(a, b, c, d, 0.004);
  });
  R.solid(SX, (Z0 + AZ - AW / 2) / 2, 0.5, AZ - AW / 2 - Z0, 4);
  R.solid(SX, (Z1 + AZ + AW / 2) / 2, 0.5, Z1 - AZ - AW / 2, 4);

  // ================================================================ windows
  for (const { w, o } of wins) R.onWall(w, () => {
    const main = w.z > 0;
    R.geo((g) => {
      g.m(c2('oakd'));
      g.archMould(shift(opening('round', o.w + 0.1, Math.min(o.h + 0.05, CEIL - o.sill - 0.12), 12), 0, o.sill), 'archivoltS', 0.1, 0.08, 0.02);
      drapes(g, o, { w: main ? 0.7 : 0.45, top: Math.min(o.top + 0.1, CEIL - 0.42), z: 0.26, mat: main ? c2('tartanbig') : c2('tartangbig'), tint: [1, 1, 1], tie: 1.5 });
    });
    R.light(0, 3.2, 1.6, { mode: 'day', i: main ? 22 : 14, r: 10, size: 1.8, flicker: 0, vol: 0.15 });
    R.light(0, 4.2, 0.6, { mode: 'night', i: main ? 14 : 9, r: 10, color: MOON, size: 1, flicker: 0, dir: [0.1, -0.8, 0.6], angle: 40, vol: 0.2 });
  });

  // ================================================================ the desk
  R.geo((g) => { rug(g, DX - 1.2, WZ - 0.1, 6.6, 4.4, 0, { art: 'rug_mcg' }); });
  R.at(DX, 0, WZ, -HP, () => {
    const w = 2.7, d = 1.2, y = 0.823;
    R.solid(0, 0, w + 0.1, d + 0.1, 0.9, 0, { walk: false });
    R.geo((g) => {
      headDesk(g, w, d);
      g.in(0, 0, -1.15, 0, () => masterChair(g, { wood: c2('walnut'), up: c2('tartan'), h: 1.8, tint: [0.8, 0.8, 0.8] }), [1.15, 1, 1.05]);
      g.in(-0.05, y, -0.22, PI, () => { openTome(g, 1.05); });
      g.in(0.42, y, -0.36, PI + 0.3, () => spectacles(g));
      g.in(-0.55, y, -0.3, PI + 0.02, () => paperStack(g, 12));
      g.in(-0.95, y, 0.22, PI, () => paperTray(g));
      g.in(0.25, y, -0.05, 0.5, () => wand(g));
      quill(g, 0.62, y + 0.06, 0.2, 2);
      // wax seal and bell
      g.m(c2('brass')); g.lathe([[0.05, 0], [0.045, 0.02], [0.025, 0.06], [0.01, 0.07], [0.015, 0.1], [0, 0.12]], { x: -0.3, y, z: 0.3, seg: 10 });
      g.m('wool_red'); g.cyl(-0.15, y, 0.33, 0.01, 0.01, 0.1, 6);
      g.in(1.05, y, -0.25, 0.0, () => { for (let i = 0; i < 4; i++) scrollG(g, 0, (i > 2 ? 0.05 : 0), (i > 2 ? 0 : (i - 1) * 0.06), 0, 0.3, 0.028, 'wool_green'); });
      // framed cat
      g.in(0.95, y, 0.3, PI - 0.5, () => g.in(0, 0.13, 0, [-0.15, 0, 0], () => painting(g, 0, 0, 0.16, 0.18, SMALL.cat, { f: 0.025 })));
    });
    R.seat(0, -1.15, 0, 'chair', { height: 0.52, staff: true });
    biscuitTin(R, 0.15, y, 0.24, 0.2);
    deskLamp(R, -0.62, y, 0.12, PI + 0.3, { light: 4, r: 5 });
    candelabra(R, 1.12, y, 0.08, HP, { light: 5, r: 7 });
    R.movable('tome', -1.05, y, -0.3, 0.1, { tint: LEATHERS[1], s: 0.85 });
    R.prop('hourglass', -0.5, y, 0.36, 0);
    for (const s of [-1, 1]) { R.prop('c2_stiff', s * 0.62, 0, 1.45, PI); if (!R.dry) R.fx.blob(s * 0.62, 0.015, 1.45, 0.36, 0.4); }
    // a self-marking quill
    const q = { x: 0, y: 0, z: 0, rz: 0 };
    R.mover(-0.55, y + 0.08, -0.3, 0, (g) => g.in(0, 0, 0, [0.3, 0, -0.35], () => { g.m('feather').c(0.6, 0.08, 0.06); g.surf(2, 6, (u, v) => [(u - 0.5) * 0.04 * Math.sin(Math.min(1, v + 0.05) * PI), 0.06 + v * 0.2, v * v * 0.03], { twoSided: true, facing: [0, 0, 1] }); g.rod([0, 0, 0], [0, 0.1, 0], 0.002, 0.002, 3, false); }),
      (t) => { const k = (t * 0.25) % 1, l = Math.floor(t * 0.25) % 6; q.x = 0.07 - k * 0.14; q.z = 0.1 - l * 0.035; q.y = Math.abs(Math.sin(t * 9)) * 0.008; q.rz = Math.sin(t * 9) * 0.08; return q; });
  });
  R.light(DX - 1.2, 3.6, WZ, { i: 8, r: 7, color: WARM, dir: [0.35, -1, 0], angle: 45, flicker: 0.02, vol: 0.05 });

  // behind the desk: owl perch and a credenza
  R.at(8.5, 0, WZ + 2.6, -HP - 0.4, () => {
    R.post(0, 0, 0.28, 1.5); R.geo((g) => owlPerch(g));
    R.prop('c2_owl', 0.05, 1.47, 0, 0.3, { s: 1.15 }); R.anchor('c2_study_perch', 0, 1.47, 0, ['perch']);
  });
  east(5.15, () => R.geo((g) => banner(g, 0, 4.3, 1.1, 2.2, { art: 'banner', tail: 0.3 })));
  east(-1.3, () => {
    R.solid(0, 0.28, 1.3, 0.56, 1);
    R.geo((g) => { sideboard(g, -0.65, 0.65, 0.95, 0.52, { wood: c2('walnut'), drawers: true }); g.in(-0.38, 0.95, 0.26, 0, () => thistleVase(g)); painting(g, 0, 2.5, 0.8, 0.9, SMALL.cat, { f: 0.09 }); bookStack(g, 0.38, 0.95, 0.26, 4, 1, 0.1); });
    pillarCandles(R, 0.05, 0.95, 0.28, { light: 4 });
  });

  // ================================================================ hearth
  south(HX, () => {
    const hh = grandHearth(R, { w: 3.3, h: 1.7, d: 0.8, top: CEIL, light: 16, r: 11, stone: c2('hearthst'), carve: [0.45, 0.43, 0.4], over: (g, bw, y0, bd, top) => {
      painting(g, 0, (y0 + top) / 2 - 0.05, 1.9, 1.42, 'paint_glen', { z: bd + 0.01, f: 0.13 });
      g.m(c2('gilt')).c(0.8); for (const s of [-1, 1]) g.in(0, (y0 + top) / 2 + 0.95, bd + 0.02, 0, () => limb(g, [[0, 0, 0.02], [s * 0.3, 0.08, 0.02], [s * 0.6, 0, 0.02], [s * 0.7, -0.08, 0.02]], 0.03, 0.015, 5, 3));
      g.c(1);
    } });
    R.geo((g) => { g.in(0, hh.top, 0.75, 0, () => mantelClock(g)); g.in(0.55, hh.top, 0.78, -0.3, () => g.in(0, 0.14, 0, [-0.12, 0, 0], () => painting(g, 0, 0, 0.18, 0.2, SMALL.cat, { f: 0.025 }))); g.in(-1.65 - 0.55, 0, 0.45, 0, () => logBasket(g)); });
    R.post(-2.2, 0.45, 0.33, 0.6);
    R.prop('trophy', -0.6, hh.top, 0.78, 0, { s: 0.8 });
    for (const s of [-1, 1]) candle(R, s * 1.25, hh.top, 0.82, { light: s > 0 ? 4 : false, r: 6 });
    R.light(0, 2.6, 3.0, { i: 7, r: 6, color: WARM, dir: [0, 0.3, -1], angle: 35, flicker: 0.02, vol: 0.03 });
    // seating
    R.geo((g) => rug(g, 0, 3.3, 5.2, 3.4, 0, { mat: c2('tartanbig'), edgeCol: [0.04, 0.07, 0.05], tint: [0.62, 0.62, 0.62], border: 0.3 }));
    R.prop('c2_wingg', -1.75, 0, 2.75, HP + 0.55);
    R.prop('c2_wingg', 1.75, 0, 2.75, -HP - 0.55);
    R.geo((g) => {
      g.in(0, 0, 3.0, 0, () => { roundTable(g, 0.48, 0.5); tableCloth(g, 0.48, 0.5, 0.16); });
      g.in(-0.75, 0, 1.95, 0.5, () => footstool(g));
      g.in(1.75, 0, 2.75, -HP - 0.55, () => g.in(0.37, 0.67, 0.12, 0, () => throwOver(g)));
      // tea things
      g.in(-0.12, 0.508, 0.0 + 3.05, 0.6, () => B.teapotBody(g, [0.92, 0.92, 0.9], { seg: 18 }), 1.25);
      g.in(0.18, 0.508, 2.9, 0, () => { g.m(c2('china')); g.lathe([[0, 0], [0.08, 0], [0.13, 0.015], [0, 0.01]], { seg: 16 }); for (let i = 0; i < 4; i++) st(g, 'newt', gingerNewt, Math.cos(i * 1.6) * 0.045, 0.012, Math.sin(i * 1.6) * 0.045, i * 1.6 + 1.2, 1.1); });
    });
    R.post(0, 3.0, 0.5, 0.55); R.solid(-0.75, 1.95, 0.6, 0.45, 0.4, 0.5);
    R.prop('c2_teacup', 0.15, 0.508, 3.25, 0.4); R.prop('c2_teacup', -0.2, 0.508, 2.75, 2.4);
    R.sprite('steam', -0.02, 0.7, 3.17, 0.06, 0.3, { i: 0.3, a: 0.4, always: true });
    R.at(0, 0, 4.75, PI, () => {
      R.solid(0, 0, 2.2, 0.85, 0.9, 0, { walk: false }); R.geo((g) => { settee(g, 2.2); g.in(0, 0, -0.72, 0, () => { oakTable(g, 1.8, 0.4, 0.74, { wood: c2('walnut') }); g.in(0, 0.74, 0, 0, () => thistleVase(g), 0.9); bookStack(g, -0.6, 0.74, 0, 3, 0.9, 0.2); }); });
      R.solid(0, -0.72, 1.8, 0.4, 0.75, 0, { walk: false });
      R.movable('c2_goblet', 0.55, 0.74, -0.72, 0); R.prop('c2_half0', 0.3, 0.74, -0.7, 2.6, { s: 0.9 });
      for (const s of [-1, 1]) R.seat(s * 0.45, 0.1, 0, 'sofa', { height: 0.52 });
    });
    // cat basket by the fire
    R.at(1.0, 0, 1.75, 0, () => {
      R.geo((g) => { g.m('wicker'); g.lathe([[0, 0.01], [0.3, 0.01], [0.36, 0.16], [0.33, 0.17], [0.28, 0.06], [0, 0.06]], { seg: 16 }); g.torus(0, 0.165, 0, 0.345, 0.025, 16, 4); g.m(c2('tartan')); g.lathe([[0.3, 0.06], [0.3, 0.1], [0.2, 0.14], [0, 0.15]], { seg: 16, smooth: true }); });
      const o = { ry: 0, s: [1, 1, 1] };
      R.mover(0, 0.14, 0, 2.6, (g) => B.cat(g, { turn: -0.4 }), (t) => { o.ry = Math.sin(t * 0.3) * 0.25; o.s[1] = 1 + Math.sin(t * 2) * 0.01; return o; });
      const fx = fxAt(R, 0, 0.4, 0);
      R.use(0, 0.4, 0, '摸摸虎斑猫 Pet the tabby cat', () => { fx.sound('cat', 0.5); fx.say('虎斑猫用一种非常不赞成的眼神看着你。你收回了手。', 'The tabby gives you a look of deep disapproval. You withdraw your hand.'); }, { id: 'cat', r: 0.4 });
    });
    // side table with a lamp-candle
    R.at(-2.75, 0, 3.3, 0, () => { R.post(0, 0, 0.3, 0.7); R.geo((g) => roundTable(g, 0.3, 0.66)); pillarCandles(R, 0.05, 0.66, 0, { light: 3.5, s: 0.8 }); R.movable('book', -0.12, 0.66, 0.1, 0.5, { tint: LEATHERS[0] }); });
  });

  // walls flanking the hearth
  south(-1.2, () => {
    R.geo((g) => g.in(0, 3.0, 0.03, 0, () => targe(g)));
    R.at(-0.2, 0, 0.35, 0, () => { R.solid(0, 0, 1.3, 0.5, 0.9); R.geo((g) => { g.in(0, 0, -0.3, 0, () => sideboard(g, -0.65, 0.65, 0.9, 0.5, { wood: c2('walnut') })); g.in(0.35, 0.9, 0, 0, () => thistleVase(g), 0.8); }); });
    R.prop('trophy_silver', -0.6, 0.9, 0.35, 0); R.prop('trophy', -0.25, 0.9, 0.3, 0, { s: 0.75 });
  });
  south(6.05, () => {
    // broom rack and house cup trophies
    R.geo((g) => {
      g.m(c2('walnut')); g.bb(0, 2.9, 0.05, 1.5, 1.9, 0.06, 0.015); frame(g, -0.68, 2.02, 0.68, 3.78, 0.08, 0.07, 0.04);
      g.m(c2('velvet')).c(0.12, 0.03, 0.025); g.vrect(-0.68, 2.02, 0.68, 3.78, 0.085); g.c(1);
      for (const s of [-1, 1]) g.in(s * 0.5, 2.15, 0.16 + (s > 0 ? 0.05 : 0), [0, 0, s * 0.6], () => broom(g));
      g.m(c2('gilt')); zAxis(g, 0, 3.45, 0.09, () => g.lathe([[0.16, 0], [0.14, 0.03], [0, 0.06]], { seg: 16 }));
      g.ball(0, 2.3, 0.2, 0.09, 10);
    });
    R.prop('chest', 0, 0, 0.45, 0, { s: 1.1 });
  });
  south(8.25, () => {
    R.solid(0, 0.28, 1.7, 0.56, 2.6);
    const ys = [0.9, 1.45, 2.0];
    R.geo((g) => {
      sideboard(g, -0.85, 0.85, 0.9, 0.52, { wood: c2('walnut') });
      g.m(c2('velvet')).c(0.22, 0.03, 0.03); g.vrect(-0.85, 0.9, 0.85, 2.65, 0.03); g.c(1).m(c2('walnut'));
      for (const s of [-1, 1]) { g.bb(s * 0.83, 1.78, 0.25, 0.05, 1.76, 0.5, 0.01); turned(g, s * 0.83, 0.9, 0.5, 1.75, 0.03, 'col'); }
      for (const y of ys.slice(1)) g.bb(0, y - 0.015, 0.25, 1.64, 0.03, 0.44, 0.006);
      g.bmm(-0.9, 2.65, 0, 0.9, 2.8, 0.56, 0.015); wrapMould(g, 0.9, 0, 0.56, 2.78, 'cornice', 0.08, 0.14); g.bx(-0.9, 2.8, 0, 0.9, 2.92, 0.56, 'y');
      g.prism(shift(archPts('segmental', 1.2, 0.3, 8, { sill: false }), 0, 2.92), 0.4, 0.48, { bevel: 0.01 });
      g.m(c2('walnut')); g.bb(0, 1.78, 0.5, 0.03, 1.75, 0.03, 0.005);
    });
    ['trophy', 'trophy_silver', 'trophy'].forEach((n, i) => R.prop(n, (i - 1) * 0.5, ys[0], 0.26, i, { s: i === 1 ? 1 : 0.85 }));
    [0, 3, 15].forEach((k, i) => R.prop(HALF_PROPS[k], (i - 1) * 0.5, ys[1], 0.26, 0.5 - i * 0.5, { s: 1.1 }));
    [10, 6, 16].forEach((k, i) => R.prop(HALF_PROPS[k], (i - 1) * 0.5, ys[2], 0.26, -0.4 + i * 0.4, { s: 1.1 }));
    R.light(0, 2.6, 2.0, { i: 4, r: 5, color: WARM, flicker: 0.03 });
  });

  // ================================================================ chess corner by the second window
  R.at(7.4, 0, WZ2, 0, () => {
    R.post(0, 0, 0.5, 0.8); R.geo((g) => { rug(g, 0, 0, 3.0, 2.6, 0, { mat: c2('tartangbig'), tint: [0.8, 0.8, 0.8] }); chessTable(g); });
    R.prop('c2_stiff', -0.95, 0, 0, HP); R.prop('c2_stiff', 0.95, 0, 0.05, -HP + 0.15);
    const fx = fxAt(R, 0, 0.9, 0);
    R.use(0, 0.85, 0, '下一盘巫师棋 Play wizard chess', (c, s) => { fx.sound('clink', 0.5); fx.burst('dust', [0.7, 0.65, 0.6], 0.3); s.n = (s.n || 0) + 1; if (s.n % 2) fx.say('你的骑士被对方的王后砸成了碎片。这盘棋显然有人精心布置过。', 'The enemy queen smashes your knight to pieces. Someone has clearly prepared this position.'); else fx.say('白方的国王叹了口气，自己躺倒认输。', 'The white king sighs and topples over in surrender.'); }, { id: 'chess', r: 0.5 });
  });
  floorCandelabrum(R, 4.6, -5.6, { light: 6, r: 7 });

  // ================================================================ library wall
  north(-0.1, () => {
    R.solid(0, 0.3, 4.3, 0.6, 4);
    R.geo((g) => {
      bookPress(g, -2.15, 2.15, 3.9, { wood: c2('walnut'), bay: 1.07, crest: false, onShelf: (q, xa, xb, y, h, d, i, j) => {
        if (i === 1 && j === 1) { q.in((xa + xb) / 2, y, d / 2, 0.5, () => B.HALVES.tortoisepot(q, 0), 1.3); q.in(xa + 0.15, y, d / 2, 0, () => B.goblet(q, c2('gilt'))); q.in(xb - 0.15, y, d / 2, 0, () => B.goblet(q)); return true; }
        if (i === 2 && j === 2) { q.in((xa + xb) / 2, y, d / 2, 0.3, () => B.cat(q, { mat: c2('bronze') }), 0.7); return true; }
        return false;
      } });
      });
  });
  north(4.7, () => {
    R.solid(0, 0.3, 4.3, 0.6, 4);
    R.solid(-1.5, 0.9, 0.55, 0.6, 1.5, 0, { shadow: false });
    R.geo((g) => { g.m(c2('brass')); g.rod([-2.1, 3.3, 0.5], [2.1, 3.3, 0.5], 0.015, 0.015, 6); for (const x of [-2, 0, 2]) g.rod([x, 3.3, 0.42], [x, 3.3, 0.5], 0.012, 0.012, 4); g.in(-1.5, 0, 0.52, 0, () => ladder(g, 3.35, 0.6)); });
    R.geo((g) => bookPress(g, -2.15, 2.15, 3.9, { wood: c2('walnut'), bay: 1.07, crest: false, onShelf: (q, xa, xb, y, h, d, i, j) => {
      if (i === 2 && j === 1) { q.in((xa + xb) / 2, y, d / 2, -0.4, () => B.HALVES.owlglass(q, 0), 0.75); return true; }
      if ((i === 0 && j === 0) || (i === 3 && j === 2)) { for (let k = 0; k < 3; k++) bookStack(q, lerp(xa, xb, (k + 0.5) / 3), y, d / 2, 3 + k, 0.9, 0.3); return true; }
      return false;
    } }));
  });
  north(8.25, () => {
    R.geo((g) => { chart(g, 0, 2.9, 1.5, 1.5, 'chart_b'); });
    R.solid(0, 0.3, 1.6, 0.6, 0.9);
    R.geo((g) => sideboard(g, -0.8, 0.8, 0.9, 0.55, { wood: c2('walnut'), drawers: true }));
    R.prop('c2_cage3', -0.4, 0.9, 0.3, 0.5); R.prop('scales', 0.35, 0.9, 0.3, 0.2);
  });
  for (const x of [2.3, 7.1]) north(x, () => wallSconce(R, 0, 2.5, 0.13, { n: 1, light: x === 2.3 ? 9 : 6, r: 8 }));
  south(5.0, () => wallSconce(R, 0, 2.5, 0.13, { n: 1 }));
  south(7.1, () => wallSconce(R, 0, 2.5, 0.13, { n: 1 }));

  // reading table in front of the shelves
  R.at(0.6, 0, 4.75, 0, () => {
    R.solid(0, 0, 2.4, 1.0, 0.85);
    R.geo((g) => { oakTable(g, 2.4, 1.0, 0.8, { wood: c2('walnut') }); g.m(c2('tartang')); runnerX(g, 1.2, 0.8, 0.42, 0.3); g.in(-0.3, 0.806, -0.05, PI + 0.1, () => openTome(g, 1.2, [SMALL.page, SMALL.notice])); bookStack(g, 0.85, 0.806, 0.15, 5, 1, 0.3); bookStack(g, -0.95, 0.806, 0.2, 3, 1, 0.3); });
    deskLamp(R, 0.3, 0.806, 0.25, PI, { light: 2.5, r: 4.5 });
    R.movable('tome', 0.45, 0.806, -0.25, -0.3, { tint: LEATHERS[3], s: 0.8 });
    R.movable('book', -0.85, 0.806, -0.25, 0.4, { tint: LEATHERS[2] });
    R.prop('c2_stiff', -0.3, 0, -0.9, 0.1);
  });
  R.prop('globe', 3.2, 0, 5.2, 0.5);

  // banners on the study side of the screen
  R.at(SX + 0.2, 0, AZ, HP, () => {
    R.geo((g) => {
      g.m(c2('oakd')); g.bmm(3.3, 1.7, 0, 6.3, 4.3, 0.08, 0.015); frame(g, 3.4, 1.8, 6.2, 4.2, 0.08, 0.08, 0.05);
      painting(g, 4.8, 3.0, 2.2, 1.65, 'paint_loch', { z: 0.08 });
      banner(g, -3.4, 4.3, 1.2, 2.4, { art: 'banner', tail: 0.35 });
    });
    wallSconce(R, -2.3, 2.4, 0.02, { light: 7 }); wallSconce(R, 2.6, 2.4, 0.02, { light: 6 });
    R.at(4.8, 0, 0.55, 0, () => {
      R.solid(0, 0, 2.6, 0.7, 0.85); R.geo((g) => { oakTable(g, 2.6, 0.7, 0.85, { wood: c2('walnut') }); g.m(c2('tartan')).c(0.8); runnerX(g, 1.3, 0.85, 0.36, 0.3); g.c(1); g.in(0, 0.855, 0, 0, () => thistleVase(g), 1.3); g.in(-0.75, 0.855, 0, 0.1, () => openTome(g, 1)); });
      R.breakable('c2_teapot', 0.7, 0.855, 0, 1, { s: 1.3, tint: [0.55, 0.78, 0.6] }); R.prop('c2_teacup', 1.0, 0.855, 0.1, 0); R.prop('c2_papers', 0.4, 0.855, -0.1, 0.3);
    });
    R.prop('c2_wing', 6.75, 0, 0.75, -0.3); R.at(2.9, 0, 0.6, 0, () => { R.post(0, 0, 0.3, 0.7); R.geo((g) => { roundTable(g, 0.32, 0.7); }); candelabra(R, 0, 0.7, 0, 0, { light: false }); });
  });

  corona(R, 3.2, 3.95, 1.07, CEIL - 0.3, { r: 0.6, n: 10, tiers: 1, light: 16, range: 11 });
  corona(R, 5.9, 3.9, -3.2, CEIL - 0.3, { r: 0.55, n: 8, tiers: 1, light: 8, range: 8 });

  // ================================================================ antechamber
  west(door.z, () => {
    R.geo((g) => {
      g.m(c2('oakd')); g.archMould(opening('round', door.w + 0.44, door.h + 0.22, 10, 1.0), 'archivolt', 0.26, 0.14, 0);
      g.bmm(-1.4, 3.45, 0, 1.4, 3.6, 0.3, 0.02); g.mould(-1.4, 1.4, 3.6, 'cornice', 0.36, 0.14);
      for (const s of [-1, 1]) { g.blk(s * 1.25, 0, 0.12, 0.26, 3.45, 0.24, 0.02, { skip: 'y' }); corbel(g, s * 1.0, 3.45, 0.16, 0.3, 0.26); }
      g.in(0, 3.74, 0.16, 0, () => B.cat(g, { mat: c2('bronze') }), 1.3);
    });
    wallSconce(R, -1.8, 2.4, 0, { light: 8 }); wallSconce(R, 1.8, 2.4, 0, {});
  });
  R.geo((g) => rug(g, -5.85, AZ - 0.1, 5.6, 1.8, 0, { mat: c2('tartangbig'), edgeCol: [0.14, 0.04, 0.03], border: 0.14, tint: [0.75, 0.75, 0.75] }));
  // waiting corner (north)
  west(4.6, () => {
    R.geo((g) => g.in(0, 2.6, 0.03, 0, () => noticeBoard(g, 1.8, 1.25)));
    R.at(0, 0, 0.4, 0, () => {
      R.solid(0, 0, 1.9, 0.5, 0.9, 0, { walk: false });
      R.geo((g) => { g.m(c2('oakd')); g.bb(0, 0.43, 0, 1.9, 0.06, 0.46, 0.012); g.bb(0, 0.8, -0.22, 1.9, 0.7, 0.05, 0.012); for (let i = -1; i <= 1; i++) panel(g, i * 0.6, 0.82, -0.195, 0.5, 0.45, 0.02); for (const s of [-1, 1]) { g.bb(s * 0.93, 0.35, 0, 0.07, 0.7, 0.5, 0.012); finial(g, s * 0.93, 1.15, -0.22, 0.14, 0.035); g.bb(s * 0.93, 0.9, -0.22, 0.07, 0.5, 0.07, 0.01); } g.m(c2('tartan')); g.soft(0, 0.49, 0.02, 1.76, 0.07, 0.4, 0.03, 0.01, 1); });
      for (const s of [-1, 1]) R.seat(s * 0.45, 0.02, 0, 'bench', { height: 0.52 });
    });
  });
  north(-6.6, () => longcase(R));
  north(-4.4, () => {
    R.geo((g) => banner(g, 0, 4.3, 1.3, 2.6, { art: 'banner', tail: 0.35 }));
    R.solid(0, 0.3, 1.8, 0.6, 0.9);
    R.geo((g) => { sideboard(g, -0.9, 0.9, 0.9, 0.55, { wood: c2('walnut') }); g.m(c2('tartan')); g.hrect(-0.6, 0.1, 0.6, 0.575, 0.904); g.vrect(-0.6, 0.7, 0.6, 0.904, 0.575); });
    R.breakable('vase', -0.55, 0.905, 0.3, 0, { tint: [0.25, 0.42, 0.32], s: 0.9 });
    R.prop('c2_stack', 0.5, 0.905, 0.3, 0.2);
    candelabra(R, 0, 0.905, 0.3, 0, { light: 5, r: 7 });
  });
  R.at(-8.2, 0, 5.9, 0.8, () => { R.post(0, 0, 0.3, 1.9); R.geo((g) => coatStand(g)); });
  R.at(-5.6, 0, 4.0, 0, () => { R.post(0, 0, 0.45, 0.8); R.geo((g) => { roundTable(g, 0.45, 0.78); g.in(0, 0.78, 0, 0, () => thistleVase(g), 1.4); }); });
  R.at(-3.4, 0, 3.9, 0, () => { R.post(0, 0, 0.32, 1); R.geo((g) => heatherPot(g)); });
  // records (south)
  west(-3.9, () => { R.solid(0, 0.28, 3.6, 0.56, 2.3); R.geo((g) => { records(g, -1.8, 1.8, 2.3); chart(g, 0, 3.4, 1.4, 1.4, 'chart_a'); }); });
  south(-5.9, () => {
    R.solid(0, 0.3, 4.4, 0.6, 3);
    R.geo((g) => { sideboard(g, -2.2, 2.2, 0.9, 0.55, { drawers: true }); pigeonholes(g, -2.15, 2.15, 0.92, 3.2); g.m(c2('oakd')); g.bmm(-2.25, 3.2, 0, 2.25, 3.32, 0.42, 0.015); wrapMould(g, 2.25, 0, 0.42, 3.3, 'cornice', 0.08, 0.14); g.bx(-2.25, 3.32, 0, 2.25, 3.44, 0.42, 'y'); });
  });
  R.at(SX - 0.2, 0, -3.4, -HP, () => { R.solid(0, 0.28, 4.0, 0.56, 3); R.geo((g) => bookPress(g, -2, 2, 3.2, { bay: 1.0, cols: [[0.3, 0.06, 0.05], [0.08, 0.15, 0.09], [0.08, 0.1, 0.2], [0.4, 0.3, 0.1]] })); });
  R.at(-6.0, 0, -2.9, 0, () => {
    R.solid(0, 0, 2.4, 1.1, 0.85);
    R.geo((g) => {
      rug(g, 0, 0, 4.0, 2.8, 0, { mat: c2('tartangbig'), tint: [0.8, 0.8, 0.8], edgeCol: [0.14, 0.04, 0.03] });
      oakTable(g, 2.4, 1.1, 0.82, { wood: c2('oakd') });
      for (let i = 0; i < 4; i++) g.in(-0.85 + i * 0.3, 0.82, -0.25, 0, () => paperStack(g, 5 + i * 3));
      for (let i = 0; i < 9; i++) scrollG(g, 0.75 + (i % 3) * 0.01, 0.82 + (i < 4 ? 0 : i < 7 ? 1 : 2) * 0.05, -0.3 + (i < 4 ? i : i < 7 ? i - 3.5 : i - 6) * 0.06, 0, 0.32, 0.028, ['wool_red', 'wool_green', 'wool_blue', 'wool_gold'][i % 4]);
      g.in(-0.4, 0.82, 0.25, 0.1, () => openTome(g, 1.1)); quill(g, 0.05, 0.82, 0.3, 1);
      g.in(0.4, 0.82, 0.25, 0, () => paperTray(g));
    });
    pillarCandles(R, 0.3, 0.82, -0.25, { light: 5, r: 6 });
    R.movable('scroll', 0.85, 0.82, 0.3, 1.2); R.movable('tome', -0.95, 0.82, 0.25, 0.3, { tint: LEATHERS[0], s: 0.8 });
    R.prop('c2_stiff', -0.4, 0, 1.0, PI);
  });
  R.at(-7.9, 0, -0.6, HP + 0.3, () => { R.post(0, 0, 0.32, 1.2); R.geo((g) => { lecternG(g, c2('walnut')); g.in(0, 1.145, 0, [0.38, 0, 0], () => openTome(g, 1.05)); }); });
  corona(R, -5.85, 3.9, AZ, CEIL - 0.3, { r: 0.6, n: 8, tiers: 1, light: 13, range: 9 });
  corona(R, -5.85, 3.9, -3.2, CEIL - 0.3, { r: 0.5, n: 6, tiers: 1, light: 9, range: 8 });

  R.emit(6.5, 2.5, 1.5, { rate: 4, box: [2, 1.5, 2], velocity: [0.02, 0.01, 0.02], speed: 0.04, life: 9, size: 0.01, color: [1, 0.9, 0.75], alpha: 0.5, intensity: 0.6, turbulence: 0.2, shape: 'glow', fadeIn: 2 });

  R.node(0.5, AZ, 0);
  R.view([-2.1, 2.1, 2.3], [6.0, 1.75, -1.0], 76);
  R.view([5.6, 1.9, 0.2], [1.4, 1.4, Z0], 70);
  R.view([3.0, 1.8, 3.9], [DX + 0.3, 1.05, WZ - 0.2], 62);
  R.view([-4.2, 2.0, 1.6], [-7.6, 1.3, -4.5], 74);
}

export default pooled({
  style: { wall: c2('wallg'), trim: c2('trim'), floor: c2('parquet'), ceiling: 'custom', ceilAt: () => CEIL - 0.3, wallTop: H, dado: null, cornice: false, plinth: false, arch: 'round', doorArch: 'round', reveal: c2('trim') },
  look: { min: 0.8, bounce: [0.05, 0.034, 0.021], day: 0.2, base: [0.007, 0.008, 0.011], haze: 0.002, topFall: 0.7, grime: 0.25 },
  reroute: true, fixtures: false, build,
});
