// Instanced props of the classes2 pack.
import { HP, TAU, c2, curve, turned, finial, panel, ringV, zAxis, bookStack, quill, sheet } from './util.js';
import * as B from './beasts.js';
import { wand, satchel, stiffChair, wingChair, openTome, paperStack } from './furn.js';
import { SMALL } from './layers.js';

export const DESK = { w: 2.0, d: 0.66, h: 0.78 };

/** Two-pupil desk; pupils sit at -Z facing +Z. */
function desk(g) {
  const { w, d, h } = DESK, hw = w / 2, hd = d / 2;
  g.m(c2('oak'));
  g.bb(0, h - 0.025, 0, w, 0.05, d, 0.014);
  g.m(c2('oakd'));
  g.bb(0, h + 0.03, hd - 0.02, w, 0.06, 0.03, 0.008); // back rail
  g.bx(-hw + 0.08, h - 0.2, -hd + 0.1, hw - 0.08, h - 0.18, hd - 0.06); // book shelf
  g.bx(-0.015, h - 0.2, -hd + 0.1, 0.015, h - 0.05, hd - 0.06);
  g.bb(0, h - 0.2, hd - 0.06, w - 0.14, 0.3, 0.03, 0.008); // modesty
  for (const s of [-1, 1]) {
    if (!g.lod) panel(g, s * 0.46, h - 0.21, hd - 0.045, 0.78, 0.2, 0.015);
    // shaped end standard
    g.in(s * (hw - 0.08), 0, 0, -HP, () => g.prism([[-0.3, 0], [-0.16, 0], [-0.08, 0.07], [0.08, 0.07], [0.16, 0], [0.3, 0], [0.3, 0.06], [0.2, 0.14], [0.16, 0.4], [0.2, 0.6], [0.29, h - 0.1], [0.29, h - 0.05], [-0.29, h - 0.05], [-0.29, h - 0.1], [-0.2, 0.6], [-0.16, 0.4], [-0.2, 0.14], [-0.3, 0.06]], -0.03, 0.03, { bevel: 0.01 }));
    if (!g.lod) { g.m(c2('brass')); g.in(s * (hw - 0.048), 0.38, 0, s * HP, () => zAxis(g, 0, 0, 0, () => g.lathe([[0.06, 0], [0.05, 0.01], [0, 0.02]], { seg: 10 }))); g.m(c2('oakd')); }
  }
  g.bb(0, 0.2, 0.05, w - 0.16, 0.06, 0.05, 0.01);
  // inkwell holes
  g.m(c2('brass')); for (const s of [-1, 1]) g.cyl(s * 0.5 + 0.36, h, hd - 0.1, 0.035, 0.035, 0.006, 8);
}

/** Pupil's chair with a tartan pad. */
function chair(g) {
  g.m(c2('oakd'));
  g.bb(0, 0.43, 0, 0.44, 0.04, 0.42, 0.012);
  for (const s of [-1, 1]) {
    turned(g, s * 0.19, 0, 0.18, 0.42, 0.022, 'leg', 6);
    g.bar([s * 0.19, 0, -0.2], [s * 0.19, 0.45, -0.18], 0.04, 0.04, 0.008); g.bar([s * 0.19, 0.44, -0.18], [s * 0.19, 0.98, -0.24], 0.04, 0.04, 0.008);
    g.bx(s * 0.19 - 0.012, 0.15, -0.19, s * 0.19 + 0.012, 0.175, 0.18);
    if (!g.lod) g.ball(s * 0.19, 1.0, -0.242, 0.026, 6);
  }
  g.bx(-0.19, 0.2, -0.012, 0.19, 0.225, 0.012);
  g.in(0, 0.7, -0.21, [-0.11, 0, 0], () => {
    g.bb(0, 0.2, 0, 0.4, 0.12, 0.03, 0.01); g.bb(0, -0.1, 0, 0.38, 0.04, 0.025, 0.006);
    for (const x of [-0.1, 0, 0.1]) g.bx(x - 0.02, -0.1, -0.01, x + 0.02, 0.15, 0.01, 'yY');
  });
  g.m(c2('tartan')); g.bb(0, 0.465, 0.01, 0.38, 0.035, 0.36, 0.015, { soft: 1 });
}

/** Domed birdcage. */
export function birdcage(g, r = 0.24, h = 0.62, mat = c2('brass'), n = 16) {
  const hs = h * 0.62;
  g.m(mat);
  g.lathe([[0, 0], [r + 0.02, 0], [r + 0.03, 0.02], [r + 0.01, 0.06], [r - 0.01, 0.06], [0, 0.05]], { seg: 16 });
  const nb = g.lod ? 8 : n;
  for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU, c = Math.cos(a), s = Math.sin(a); g.tube([[c * r, 0.05, s * r], ...curve(4, (t) => { const q = t * HP, rr = r * Math.cos(q) * (1 - 0.1 * t); return [c * rr, hs + (h - hs) * Math.sin(q), s * rr]; })], 0.004, { seg: 3 }); }
  for (const y of [hs, hs * 0.5]) g.torus(0, y, 0, r, 0.007, 16, 3);
  finial(g, 0, h - 0.01, 0, 0.08, 0.025, 6); ringV(g, 0, h + 0.1, 0, 0.035, 0.006, 10, 3);
  g.m(c2('oak')); g.rod([-r, h * 0.36, 0], [r, h * 0.36, 0], 0.01, 0.01, 5);
}
/** Box cage with bars, front +Z. */
export function boxCage(g, w, h, d, o = {}) {
  const hw = w / 2, hd = d / 2, W = o.wood || c2('oakd'), M = o.mat || c2('iron'), p = o.pitch || 0.07;
  g.m(W); g.bb(0, 0.03, 0, w + 0.04, 0.06, d + 0.04, 0.01); g.bb(0, h - 0.02, 0, w + 0.04, 0.04, d + 0.04, 0.01);
  for (const i of [-1, 1]) for (const j of [-1, 1]) g.bb(i * hw, h / 2, j * hd, 0.04, h, 0.04, 0.008);
  if (o.back !== false) g.bx(-hw, 0.05, -hd - 0.01, hw, h - 0.03, -hd + 0.01);
  g.m('straw').c(0.8); g.hrect(-hw + 0.02, -hd + 0.02, hw - 0.02, hd - 0.02, 0.065); g.c(1);
  g.m(M);
  const t = 0.005, nx = Math.round(w / (g.lod ? p * 2 : p)), nz = Math.round(d / (g.lod ? p * 2 : p));
  for (let i = 1; i < nx; i++) { const x = -hw + (w * i) / nx; g.bx(x - t, 0.06, hd - t, x + t, h - 0.04, hd + t, 'yY'); if (o.back === false) g.bx(x - t, 0.06, -hd - t, x + t, h - 0.04, -hd + t, 'yY'); }
  for (let i = 1; i < nz; i++) for (const s of [-1, 1]) { const z = -hd + (d * i) / nz; g.bx(s * hw - t, 0.06, z - t, s * hw + t, h - 0.04, z + t, 'yY'); }
  g.bx(-hw, h * 0.5 - 0.008, hd - 0.008, hw, h * 0.5 + 0.008, hd + 0.008);
  for (const s of [-1, 1]) g.bx(s * hw - 0.008, h * 0.5 - 0.008, -hd, s * hw + 0.008, h * 0.5 + 0.008, hd);
  g.m(c2('brass')); g.bb(hw * 0.3, h * 0.5, hd + 0.015, 0.05, 0.03, 0.015, 0.004);
}

export const HALF_PROPS = [];
export function registerKit(K) {
  const D = (n, size, f, o = {}) => K.def('c2_' + n, f, { size, ...o });
  D('desk', [DESK.w, 0.84, DESK.d], desk, { solid: { w: DESK.w, d: DESK.d, h: DESK.h } });
  D('chair', [0.46, 1.0, 0.46], chair, { seat: { kind: 'chair', h: 0.47 }, kind: 'seat' });
  D('stiff', [0.48, 1.24, 0.46], (g) => stiffChair(g), { seat: { kind: 'chair', h: 0.5 }, kind: 'seat' });
  D('wing', [0.9, 1.3, 0.9], (g) => wingChair(g), { seat: { kind: 'sofa', h: 0.5, z: 0.07 }, solid: { w: 0.85, d: 0.85, h: 1.0 } });
  D('wingg', [0.9, 1.3, 0.9], (g) => wingChair(g, c2('tartang')), { seat: { kind: 'sofa', h: 0.5, z: 0.07 }, solid: { w: 0.85, d: 0.85, h: 1.0 } });

  // lesson pieces, slightly oversized so they read across the room
  const halves = [['tortoisepot', 0], ['tortoisepot', 1], ['shellpot', 0], ['ratgoblet', 0], ['ratgoblet', 1], ['silvermouse', 0], ['snuffmouse', 0], ['snuffmouse', 1], ['matchlegs', 0], ['matchlegs', 1], ['pinhog', 0], ['pinhog', 1], ['cupmouse', 0], ['cupmouse', 1], ['beetlebutton', 0], ['slipper', 0], ['owlglass', 0]];
  HALF_PROPS.length = 0;
  halves.forEach(([n, k], i) => {
    const s = n === 'silvermouse' || n === 'beetlebutton' ? 2.0 : n === 'owlglass' || n === 'slipper' ? 1.0 : 1.35;
    const name = 'half' + i; HALF_PROPS.push('c2_' + name);
    D(name, [0.3, 0.25, 0.3], (g) => g.in(0, 0, 0, 0, () => B.HALVES[n](g, k), s), { kind: 'prop', dist: 30 });
  });
  D('teapot', [0.3, 0.25, 0.4], (g) => { g.tintable(true); B.teapotBody(g, [1, 1, 1], { band: false }); g.tintable(false); g.m(c2('gilt')); g.torus(0, 0.078, 0, 0.095, 0.004, 14, 3); }, { kind: 'breakable', color: [0.7, 0.75, 0.85] });
  D('teacup', [0.15, 0.08, 0.15], (g) => B.teacup(g, [0.95, 0.95, 0.92]), { kind: 'prop' });
  D('goblet', [0.12, 0.25, 0.12], (g) => g.in(0, 0, 0, 0, () => B.goblet(g), 1.15), { kind: 'prop' });
  D('matchbox', [0.1, 0.05, 0.16], (g) => g.in(0, 0, 0, 0, () => { B.matchbox(g, { open: 0.03 }); g.in(0.07, 0, 0, 0.4, () => B.matchStick(g, 0)); g.in(0.1, 0, 0.02, -0.3, () => B.matchStick(g, 0.6)); }, 1.3), { kind: 'prop' });
  D('matchstack', [0.3, 0.2, 0.2], (g, R) => { for (let i = 0; i < 9; i++) { const l = i < 4 ? 0 : i < 7 ? 1 : 2, j = i < 4 ? i : i < 7 ? i - 4 + 0.5 : i - 7 + 1; g.in((j - 1.5) * 0.075, l * 0.031, (R() - 0.5) * 0.01, (R() - 0.5) * 0.1, () => B.matchbox(g, { alt: i % 2 })); } });

  // creatures
  D('mouse', [0.1, 0.06, 0.16], (g) => g.in(0, 0, 0, 0, () => B.mouse(g), 1.3));
  D('mousew', [0.1, 0.06, 0.16], (g) => g.in(0, 0, 0, 0, () => B.mouse(g, [0.85, 0.82, 0.78]), 1.3));
  D('tortoise', [0.25, 0.15, 0.4], (g) => g.in(0, 0, 0, 0, () => B.tortoise(g), 1.2));
  D('hedgehog', [0.16, 0.12, 0.22], (g) => g.in(0, 0, 0, 0, () => B.hedgehog(g), 1.3));
  D('rabbit', [0.2, 0.35, 0.35], (g) => B.rabbit(g));
  D('rabbitb', [0.2, 0.35, 0.35], (g) => B.rabbit(g, [0.45, 0.33, 0.22]));
  D('owl', [0.25, 0.45, 0.25], (g) => B.owl(g));
  D('owlw', [0.25, 0.45, 0.25], (g) => B.owl(g, [0.85, 0.83, 0.8], { turn: 0.5 }));
  D('ferret', [0.15, 0.16, 0.5], (g) => B.ferret(g));
  D('pig', [0.14, 0.12, 0.26], (g) => g.in(0, 0, 0, 0, () => B.guineaPig(g), 1.1));
  D('snail', [0.06, 0.1, 0.14], (g) => g.in(0, 0, 0, 0, () => B.snail(g), 1.4));
  D('beetle', [0.1, 0.05, 0.12], (g) => g.in(0, 0, 0, 0, () => B.beetle(g), 1.6));
  D('cat', [0.3, 0.48, 0.35], (g) => B.cat(g, { turn: 0.3 }));

  const birds = [[[0.45, 0.3, 0.18], [0.8, 0.35, 0.15]], [[0.85, 0.7, 0.2], [0.9, 0.8, 0.35]], [[0.2, 0.4, 0.25], [0.75, 0.2, 0.12]], [[0.25, 0.32, 0.5], [0.7, 0.6, 0.5]]];
  birds.forEach(([a, b], i) => D('cage' + i, [0.5, 0.75, 0.5], (g) => { birdcage(g); g.in(-0.06, 0.62 * 0.36, 0, 0.5 + i, () => B.bird(g, a, b), 1.1); if (i % 2) g.in(0.1, 0.62 * 0.36, 0, -0.8, () => B.bird(g, b, a), 0.9); }, { dist: 40 }));
  D('cage', [0.5, 0.75, 0.5], (g) => birdcage(g), { kind: 'prop', dist: 40 });

  // desk clutter
  D('wand', [0.34, 0.03, 0.03], wand, { kind: 'prop' });
  D('quill', [0.1, 0.3, 0.1], (g) => quill(g, 0, 0, 0));
  D('satchel', [0.4, 0.3, 0.2], (g) => satchel(g), { kind: 'prop' });
  D('satchel2', [0.4, 0.3, 0.2], (g) => satchel(g, [0.55, 0.5, 0.5]), { kind: 'prop' });
  D('notes', [0.3, 0.01, 0.35], (g) => { sheet(g, 0, 0.003, 0, 0.1); sheet(g, 0.04, 0.007, 0.02, -0.25, 0.21, 0.28, SMALL.page); });
  D('stack', [0.3, 0.2, 0.35], (g) => bookStack(g, 0, 0, 0, 4, 1, 0.4));
  D('stack2', [0.3, 0.3, 0.35], (g) => bookStack(g, 0, 0, 0, 6, 1.05, 0.8));
  D('tome', [0.54, 0.07, 0.36], (g) => openTome(g));
  D('papers', [0.22, 0.05, 0.3], (g) => paperStack(g, 7));
  D('tray', [0.4, 0.04, 0.3], (g) => { g.m(c2('oak')); g.bb(0, 0.008, 0, 0.4, 0.016, 0.3, 0.005); for (const s of [-1, 1]) { g.bb(s * 0.195, 0.02, 0, 0.012, 0.03, 0.3, 0.004); g.bb(0, 0.02, s * 0.145, 0.4, 0.03, 0.012, 0.004); } g.m(c2('velvet')).c(0.08, 0.2, 0.12); g.hrect(-0.185, -0.135, 0.185, 0.135, 0.018); });
}
