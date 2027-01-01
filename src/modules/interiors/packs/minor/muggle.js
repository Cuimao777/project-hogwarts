// The Muggle Studies classroom.
import { PI, HP, TAU, lerp, clamp, curve, smooth, sides, uOf, wallMap, stampAt, CANDLE, LAMPC, mul, ringV, circ, band, discZ, annulusY, ell, boss, limb, spindle, turned, finial, knob, fbox, panel, frameRect, wrapMould, bar2, fxAt, lines, eased, moverK, spriteI, motes, pooled, zAxis, xAxis, books, bookStack, flatBook, sheet, cloth, chain } from './common.js';
import { shell, timberCeiling, cornice, wainscotAll, doorSurrounds, windowSurrounds, windowLight, rug, runner } from './arch.js';
import { girandole, framed, chart, blackboard, drapes, bookcase, wallClock, candleGroup, noticeBoard, pinned } from './fittings.js';
import { tableG, benchG } from './props.js';
import { deskRows, platform, teacherDesk } from './classroom.js';
import { spinningGlobe } from './classes.js';
import { art, artQuad } from './shader.js';

const RED = [0.55, 0.05, 0.04], CREAM = [0.75, 0.68, 0.52], TEAL = [0.1, 0.35, 0.33], MUST = [0.7, 0.45, 0.08], BLUE = [0.1, 0.2, 0.45];
const BRIGHT = [[0.5, 0.09, 0.07], [0.1, 0.24, 0.45], [0.65, 0.46, 0.1], [0.14, 0.34, 0.18], [0.7, 0.68, 0.62], [0.65, 0.3, 0.1], [0.1, 0.1, 0.12]];
const en = (g, c) => g.m('minor_enamel').c(c), pl = (g, c) => g.m('minor_plastic').c(c), ch = (g) => g.m('minor_chrome').c(1);

// ------------------------------------------------------------------ small appliances (origin at base, front +Z)
const GADGETS = {
  toaster: [0.3, 0.22, (g, c) => { ch(g); g.soft(0, 0.11, 0, 0.28, 0.19, 0.16, 0.05, 0, 1); pl(g, [0.05, 0.05, 0.05]); g.bx(-0.13, 0, -0.07, 0.13, 0.025, 0.07, 'y'); for (const z of [-0.03, 0.03]) g.hrect(-0.08, z - 0.012, 0.08, z + 0.012, 0.207); g.bx(0.14, 0.1, -0.02, 0.17, 0.12, 0.02); g.m('bread').c(1); g.bx(-0.06, 0.18, 0.022, 0.06, 0.25, 0.038, 'y'); }],
  kettle: [0.24, 0.28, (g, c) => { en(g, c); g.lathe([[0.09, 0], [0.1, 0.03], [0.1, 0.12], [0.07, 0.2], [0.04, 0.22], [0, 0.22]], { seg: 14 }); g.rod([0.08, 0.08, 0], [0.16, 0.19, 0], 0.025, 0.012, 6); pl(g, [0.05, 0.05, 0.05]); limb(g, [[-0.06, 0.2, 0], [-0.03, 0.28, 0], [0.05, 0.27, 0], [0.07, 0.19, 0]], 0.012, 0.012, 5); g.ball(0, 0.23, 0, 0.015, 6); }],
  phone: [0.26, 0.16, (g, c) => { pl(g, c); g.in(0, 0, 0, HP, () => g.prism([[-0.11, 0], [0.11, 0], [0.11, 0.05], [0.02, 0.11], [-0.08, 0.11], [-0.11, 0.06]], -0.1, 0.1, { bevel: 0.015 })); limb(g, [[-0.13, 0.11, -0.04], [-0.08, 0.15, -0.04], [0.08, 0.15, -0.04], [0.13, 0.11, -0.04]], 0.022, 0.022, 6, 2, (t) => 0.018 + 0.016 * Math.pow(Math.abs(t - 0.5) * 2, 3)); g.in(0, 0.085, 0.07, [-0.65, 0, 0], () => { ch(g); discZ(g, 0, 0, 0.004, 0.045, 12); pl(g, [0.05, 0.05, 0.05]); for (let i = 0; i < 8; i++) { const a = i * 0.6; discZ(g, Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0.006, 0.007, 5); } }); }],
  radio: [0.4, 0.26, (g, c) => { g.m('minor_walnut').c(1); g.prism([[-0.19, 0], [0.19, 0], ...circ(0.11, 0.17, 0.08, 4, 0, HP), ...circ(-0.11, 0.17, 0.08, 4, HP, PI)], -0.09, 0.09, { bevel: 0.015 }); g.m('minor_cloth').c(0.6, 0.5, 0.35); g.vrect(-0.15, 0.1, 0.15, 0.21, 0.093); g.m('minor_lamplow').c(1, 0.7, 0.35); g.vrect(-0.08, 0.035, 0.08, 0.075, 0.093); pl(g, CREAM); for (const s of [-1, 1]) knob(g, s * 0.13, 0.055, 0.09, 0.02); }],
  iron: [0.24, 0.16, (g, c) => { g.in(0, 0, 0, 0, () => { ch(g); g.slab([[-0.1, -0.06], [0.04, -0.06], [0.13, 0], [0.04, 0.06], [-0.1, 0.06]], 0, 0.02, { bevel: 0.005 }); en(g, c); g.slab([[-0.09, -0.05], [0.03, -0.05], [0.1, 0], [0.03, 0.05], [-0.09, 0.05]], 0.02, 0.06, { bevel: 0.015 }); pl(g, [0.06, 0.06, 0.06]); limb(g, [[-0.07, 0.06, 0], [-0.07, 0.13, 0], [0.04, 0.13, 0], [0.06, 0.06, 0]], 0.014, 0.014, 5, 2); }); }],
  typewriter: [0.4, 0.22, (g, c) => { en(g, c); g.in(0, 0, 0, HP, () => g.prism([[-0.15, 0], [0.15, 0], [0.15, 0.05], [0.0, 0.1], [-0.05, 0.14], [-0.15, 0.14]], -0.17, 0.17, { bevel: 0.012 })); pl(g, [0.05, 0.05, 0.05]); g.rod([-0.21, 0.16, -0.1], [0.21, 0.16, -0.1], 0.025, 0.025, 8); pl(g, CREAM); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) g.bx(-0.13 + i * 0.03, 0.06 + r * 0.016, 0.11 - r * 0.04, -0.11 + i * 0.03, 0.075 + r * 0.016, 0.13 - r * 0.04, 'y'); g.m('minor_paper').c(1); g.face([-0.1, 0.17, -0.12], [0.1, 0.17, -0.12], [0.1, 0.3, -0.16], [-0.1, 0.3, -0.16], [0, 0.3, 1]); }],
  camera: [0.18, 0.12, (g) => { pl(g, [0.06, 0.06, 0.06]); g.blk(0, 0, 0, 0.15, 0.08, 0.05, 0.008); ch(g); g.blk(0, 0.075, 0, 0.15, 0.025, 0.05, 0.006); zAxis(g, 0, 0.045, 0.02, () => g.cyl(0, 0, 0, 0.03, 0.03, 0.05, 10)); g.m('glass_dark'); discZ(g, 0, 0.045, 0.072, 0.022, 10); }],
  duck: [0.14, 0.14, (g) => { pl(g, [0.9, 0.65, 0.05]); ell(g, 0, 0.045, 0, 0.055, 0.045, 0.07, 8); g.ball(0, 0.1, 0.03, 0.035, 8); pl(g, [0.9, 0.3, 0.03]); ell(g, 0, 0.095, 0.07, 0.02, 0.007, 0.02, 6); }],
  mixer: [0.3, 0.32, (g, c) => { en(g, c); g.blk(0, 0, 0, 0.26, 0.04, 0.16, 0.015); g.blk(-0.09, 0.04, 0, 0.07, 0.18, 0.1, 0.02); g.soft(0, 0.26, 0, 0.28, 0.1, 0.11, 0.045, 0, 1); ch(g); g.lathe([[0.04, 0.04], [0.08, 0.08], [0.09, 0.15], [0.085, 0.15], [0, 0.06]], { x: 0.05, seg: 12 }); g.rod([0.05, 0.22, 0], [0.05, 0.1, 0], 0.006, 0.006, 4); }],
  alarm: [0.16, 0.2, (g, c) => { en(g, c); zAxis(g, 0, 0.09, -0.03, () => g.cyl(0, 0, 0, 0.07, 0.07, 0.06, 14, 3)); pl(g, CREAM); discZ(g, 0, 0.09, 0.032, 0.058, 14); ch(g); for (const s of [-1, 1]) { g.ball(s * 0.045, 0.16, 0, 0.03, 8, 0.7); g.rod([s * 0.03, 0.04, 0], [s * 0.05, 0, 0], 0.006, 0.006, 4); } g.m('black'); g.vrect(-0.003, 0.09, 0.003, 0.135, 0.034); g.vrect(0, 0.087, 0.035, 0.093, 0.034); }],
  hairdryer: [0.24, 0.2, (g, c) => { pl(g, c); g.along([-0.1, 0.15, 0], [0.12, 0.15, 0], (l) => g.lathe([[0, 0], [0.045, 0.02], [0.05, 0.08], [0.03, l], [0, l]], { seg: 10 })); g.rod([-0.03, 0.13, 0], [-0.05, 0.0, 0], 0.02, 0.018, 6); }],
  lamp: [0.24, 0.4, (g, c) => { en(g, c); g.lathe([[0.08, 0], [0.08, 0.02], [0.02, 0.04]], { seg: 12 }); ch(g); g.rod([0, 0.03, 0], [-0.08, 0.22, 0], 0.008, 0.008, 4); g.rod([-0.08, 0.22, 0], [0.05, 0.36, 0], 0.008, 0.008, 4); en(g, c); g.in(0.08, 0.28, 0, [0, 0, -0.5], () => { g.lathe([[0.08, 0], [0.03, 0.1], [0, 0.11]], { seg: 12 }); g.m('minor_lamp').c(1, 0.8, 0.55); g.disc(0, 0.005, 0, 0.07, 10, -1); }); }],
  robot: [0.16, 0.26, (g, c) => { en(g, c); for (const s of [-1, 1]) { g.blk(s * 0.03, 0, 0, 0.04, 0.08, 0.05, 0.005); g.blk(s * 0.075, 0.09, 0, 0.025, 0.08, 0.03, 0.005); } g.blk(0, 0.08, 0, 0.12, 0.1, 0.07, 0.008); ch(g); g.blk(0, 0.185, 0, 0.08, 0.06, 0.06, 0.008); g.rod([0, 0.24, 0], [0, 0.28, 0], 0.004, 0.004, 3); pl(g, MUST); for (const s of [-1, 1]) g.bx(s * 0.02 - 0.01, 0.21, 0.03, s * 0.02 + 0.01, 0.225, 0.034); }],
  tins: [0.24, 0.2, (g, c) => { for (let i = 0; i < 3; i++) { const x = [-0.04, 0.04, 0][i], y = i === 2 ? 0.11 : 0; en(g, i === 1 ? CREAM : c); g.cyl(x, y, 0, 0.038, 0.038, 0.11, 10, 0); ch(g); g.disc(x, y + 0.11, 0, 0.038, 10); } }],
  plug: [0.3, 0.36, (g) => { // oversized teaching model of a plug
    g.m('minor_oak').c(1); g.blk(0, 0, 0, 0.3, 0.03, 0.14, 0.008); pl(g, [0.8, 0.8, 0.78]); g.soft(0, 0.2, 0, 0.26, 0.26, 0.1, 0.03, 0, 1); g.m('minor_brass').c(1); g.bb(0, 0.26, 0.09, 0.025, 0.045, 0.1, 0.003); for (const s of [-1, 1]) g.bb(s * 0.07, 0.14, 0.08, 0.04, 0.022, 0.08, 0.003); }],
};
const GNAMES = Object.keys(GADGETS);
function gadget(g, name, x, y, z, yaw = 0, c = RED, s = 1) { const k = BRIGHT.indexOf(c); stampAt(g, `gad${name}${k < 0 ? c.join() : k}`, (q) => GADGETS[name][2](q, c), x, y, z, yaw, s); }
function gadgetRow(g, xa, xb, y, h, d, r) {
  let x = xa + 0.03;
  while (x < xb - 0.2) {
    const n = r.pick(GNAMES), [w, gh] = GADGETS[n];
    if (gh > h - 0.03 || x + w > xb) { if (xb - x < 0.3) break; x += 0.1; continue; }
    gadget(g, n, x + w / 2, y, d * 0.55, (r() - 0.5) * 0.6, r.pick(BRIGHT));
    x += w + 0.06 + r() * 0.08;
  }
}

// ------------------------------------------------------------------ larger exhibits
function television(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 0.9, 0.6, 1.3, 0, { walk: false });
    R.geo((g) => {
      g.m('minor_walnut'); g.blk(0, 0.55, 0, 0.95, 0.72, 0.55, 0.04);
      for (const i of [-1, 1]) for (const j of [-1, 1]) g.rod([i * 0.42, 0, j * 0.26], [i * 0.36, 0.56, j * 0.2], 0.015, 0.03, 6);
      g.m('minor_cloth').c(0.4, 0.33, 0.22); g.vrect(0.24, 0.62, 0.42, 0.95, 0.278); g.c(1);
      pl(g, [0.08, 0.07, 0.06]); g.bb(-0.1, 0.91, 0.275, 0.66, 0.56, 0.02, 0.01);
      ch(g); for (const y of [1.15, 1.03]) knob(g, 0.33, y, 0.275, 0.035);
      pl(g, [0.05, 0.05, 0.05]); g.lathe([[0.1, 1.27], [0.08, 1.31], [0, 1.33]], { seg: 10 }); g.c(1);
      ch(g); for (const s of [-1, 1]) { g.rod([0, 1.32, 0], [s * 0.35, 1.95, -0.05], 0.006, 0.004, 4); g.ball(s * 0.35, 1.95, -0.05, 0.012, 5); }
      g.m('linen').c(0.8); g.hrect(-0.3, -0.2, 0.3, 0.2, 1.273); g.c(1);
      gadget(g, 'duck', 0.3, 1.27, 0.1, -0.5);
    });
    const st = R.state('tv', { on: true }), fx = fxAt(R, 0, 0.9, 0.3);
    const L = R.light(-0.1, 1.0, 0.9, { i: 3, r: 4.5, color: [0.6, 0.75, 1], mode: 'always', flicker: 0.15, vol: 0.1 });
    R.mover(-0.1, 0.91, 0.287, 0, (g) => { art(g, 'testcard'); g.surf(6, 6, (u, v) => [(u - 0.5) * 0.58, (v - 0.5) * 0.46, 0.03 * Math.sin(u * PI) * Math.sin(v * PI)], { facing: [0, 0, 1], uv: (u, v) => [u, v] }); }, (t, dt, m) => { const k = eased(m, st.on ? 1 : 0, dt, 4); moverK(m, k); L.on = k; return null; }, { key: 'minor_tv' });
    R.use(0, 0.95, 0.3, '开关电视机 Switch the television', (c, s) => { st.on = !st.on; fx.sound('tick', 0.7); if (st.on) fx.sound('lumos', 0.3, 1.5); lines(fx, s, [['屏幕上只有静止的彩条。麻瓜们管这叫“测试卡”。', 'Nothing but coloured bars. Muggles call it a "test card".'], ['没有插电，它居然也能亮——教授对此十分得意。', 'It works without being plugged in. The professor is terribly proud of that.']]); }, { id: 'tv', r: 0.6 });
  });
}
function bicycle(g, c = RED) {
  const R0 = 0.34;
  for (const x of [-0.52, 0.52]) {
    pl(g, [0.04, 0.04, 0.04]); ringV(g, x, R0, 0, R0 - 0.02, 0.022, 28, 5);
    ch(g); ringV(g, x, R0, 0, R0 - 0.045, 0.008, 28, 3);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.rod([x, R0, (i % 2 ? 1 : -1) * 0.03], [x + Math.cos(a) * 0.29, R0 + Math.sin(a) * 0.29, 0], 0.003, 0.003, 3, false); }
    g.rod([x, R0, -0.05], [x, R0, 0.05], 0.02, 0.02, 6);
  }
  const B = [-0.05, 0.3, 0], Sx = [-0.2, 0.82, 0], H1 = [0.36, 0.85, 0], H2 = [0.4, 0.7, 0];
  en(g, c);
  for (const [a, b] of [[B, Sx], [Sx, H1], [B, H2], [H1, H2]]) g.rod(a, b, 0.018, 0.018, 6);
  for (const s of [-0.05, 0.05]) { g.rod([-0.52, R0, s], [B[0], B[1], s * 0.6], 0.011, 0.011, 4); g.rod([-0.52, R0, s], [Sx[0], Sx[1] - 0.05, s * 0.4], 0.01, 0.01, 4); g.rod([0.52, R0, s], [H2[0], H2[1], s * 0.6], 0.013, 0.013, 4); }
  for (const x of [-0.52, 0.52]) g.sweep(circ(x, R0, R0 + 0.03, 10, 0.2, x < 0 ? PI : PI - 0.6).map((p) => [p[0], p[1], 0]), [[-0.03, 0], [0.03, 0], [0.03, 0.008], [-0.03, 0.008]], { closed: true, side: [0, 0, 1] });
  ch(g); g.rod(Sx, [-0.23, 0.93, 0], 0.012, 0.012, 5); g.rod(H1, [0.34, 1.0, 0], 0.013, 0.013, 5);
  limb(g, [[0.22, 1.02, -0.28], [0.34, 1.0, -0.15], [0.34, 1.0, 0.15], [0.22, 1.02, 0.28]], 0.012, 0.012, 5);
  ringV(g, B[0], B[1], 0.06, 0.09, 0.01, 14, 3); g.rod([B[0], B[1], 0.07], [B[0] + 0.1, B[1] - 0.12, 0.07], 0.01, 0.01, 4);
  g.ball(0.33, 1.03, 0.15, 0.025, 6);
  g.m('minor_leather').c(0.3, 0.15, 0.07); ell(g, -0.24, 0.95, 0, 0.14, 0.035, 0.09, 8); g.c(1);
  g.m('wicker'); g.bmm(0.42, 0.78, -0.17, 0.7, 0.98, 0.17, 0.02); g.ao(0.4).hrect(0.44, -0.15, 0.68, 0.15, 0.983); g.ao(1);
}
function phoneBox(R) {
  R.solid(0, 0, 1.0, 1.0, 2.5, 0, { walk: false });
  R.geo((g) => {
    en(g, [0.5, 0.03, 0.025]);
    g.blk(0, 0, 0, 1.0, 0.12, 1.0, 0.02, { skip: 'y' });
    for (const i of [-1, 1]) for (const j of [-1, 1]) g.blk(i * 0.43, 0.1, j * 0.43, 0.1, 2.1, 0.1, 0.015);
    g.blk(0, 2.15, 0, 1.02, 0.22, 1.02, 0.02);
    g.surf(8, 8, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1; return [a * 0.5, 2.37 + 0.16 * (1 - Math.max(a * a, b * b) * 0.7 - (a * a + b * b) * 0.15), b * 0.5]; }, { facing: [0, 1, 0] });
    for (let f = 0; f < 4; f++) g.in(0, 0, 0, f * HP, () => {
      en(g, [0.5, 0.03, 0.025]);
      g.bb(0, 0.27, 0.45, 0.8, 0.3, 0.05, 0.01); g.bb(0, 2.08, 0.45, 0.8, 0.14, 0.05, 0.01);
      for (const x of [-0.36, -0.2, 0.2, 0.36]) g.bx(x - 0.018, 0.4, 0.43, x + 0.018, 2.02, 0.47, 'yY');
      for (let r = 0; r <= 8; r++) g.bx(-0.38, 0.42 + r * 0.2 - 0.015, 0.432, 0.38, 0.42 + r * 0.2 + 0.015, 0.468, 'xX');
      g.prism(circ(0, 2.36, 0.4, 8, 0, PI, 0.12), 0.44, 0.5);
      g.m('minor_lamplow').c(1, 0.95, 0.85); g.vrect(-0.32, 2.2, 0.32, 2.32, 0.513);
      g.m('black').c(1); for (let i = 0; i < 9; i++) g.vrect(-0.26 + i * 0.06, 2.23, -0.225 + i * 0.06, 2.29, 0.516);
      g.m('minor_glass'); g.vrect(-0.38, 0.42, 0.38, 2.02, 0.45);
    });
    pl(g, [0.05, 0.05, 0.05]); g.bb(0, 1.4, -0.33, 0.25, 0.4, 0.15, 0.02); g.bb(-0.05, 1.45, -0.23, 0.06, 0.24, 0.05, 0.02); g.bb(0, 1.1, -0.3, 0.7, 0.03, 0.25, 0.005);
    g.m('minor_lamp').c(1, 0.85, 0.6); g.disc(0, 2.14, 0, 0.12, 10, -1); g.c(1);
  });
  const fx = fxAt(R, 0, 1.4, 0.5);
  R.use(0, 1.4, 0.5, '拿起听筒 Lift the receiver', (c, s) => { fx.sound('bell', 0.35, 2.2); lines(fx, s, [['听筒里传来嘟嘟声。据说麻瓜不用猫头鹰也能通话。', 'A dialling tone hums in the receiver. Muggles apparently manage without owls.'], ['“您拨打的号码是空号。”', '"The number you have dialled has not been recognised."']]); }, { id: 'phonebox', r: 0.7 });
}
function pillarBox(g) {
  en(g, [0.5, 0.03, 0.025]); g.lathe([[0.27, 0.15], [0.25, 0.2], [0.25, 1.3], [0.29, 1.33], [0.29, 1.38], [0.25, 1.42], [0.15, 1.5], [0, 1.52]], { seg: 20 });
  pl(g, [0.04, 0.04, 0.04]); g.lathe([[0.29, 0], [0.29, 0.15], [0.26, 0.17]], { seg: 20 }); g.bb(0, 1.15, 0.245, 0.26, 0.04, 0.03, 0.005);
  pl(g, CREAM); g.bb(0, 0.85, 0.248, 0.16, 0.2, 0.012, 0.003); g.c(1);
}
function fridge(g) {
  en(g, [0.45, 0.65, 0.6]); g.soft(0, 0.85, 0, 0.75, 1.6, 0.68, 0.1, 0, 2);
  pl(g, [0.1, 0.1, 0.1]); g.bx(-0.36, 1.15, 0.335, 0.36, 1.165, 0.345); g.bx(-0.3, 0, -0.28, 0.3, 0.08, 0.28, 'y');
  ch(g); g.bb(0.26, 1.3, 0.37, 0.04, 0.16, 0.04, 0.01); g.bb(0.26, 0.95, 0.37, 0.04, 0.22, 0.04, 0.01); g.bb(-0.1, 1.45, 0.343, 0.2, 0.03, 0.01, 0.003);
}
function washer(g) {
  en(g, [0.75, 0.75, 0.72]); g.blk(0, 0, 0, 0.62, 0.86, 0.6, 0.03, { skip: 'y' });
  ch(g); ringV(g, 0, 0.42, 0.31, 0.19, 0.03, 20, 5); knob(g, 0.18, 0.77, 0.3, 0.03); knob(g, 0.06, 0.77, 0.3, 0.025);
  g.m('glass_dark'); boss(g, 0, 0.42, 0.3, 0.17, 0.17, 0.05, 16);
  pl(g, [0.3, 0.3, 0.32]); g.vrect(-0.28, 0.72, 0.28, 0.82, 0.302); g.c(1);
}
function gramophone(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.0, 0.5, 1.0);
    R.geo((g) => {
      tableG(g, 1.1, 0.5, 0.75, 'minor_walnut', { drawers: 1 });
      g.m('minor_mahog'); g.blk(0, 0.75, 0, 0.42, 0.16, 0.42, 0.015);
      g.m('minor_brass'); limb(g, [[0.15, 0.9, -0.15], [0.18, 1.1, -0.22], [0.1, 1.25, -0.2]], 0.02, 0.03, 6);
      g.along([0.1, 1.25, -0.2], [-0.1, 1.6, 0.15], (l) => { const P = curve(8, (t) => [0.03 + 0.3 * Math.pow(t, 3), t * l]); const o = { seg: 20, rmod: (t, v) => 1 + 0.06 * v * Math.cos(t * TAU * 10) }; g.lathe(P, o); g.lathe(P, { ...o, inward: true }); });
      g.in(0.42, 0.75, -0.1, [-0.2, -0.3, 0], () => { g.m('minor_ink').bx(-0.15, 0, -0.01, 0.15, 0.3, 0); artQuad(g, 'record', -0.15, 0, 0.15, 0.3, 0.003); });
    });
    const st = R.state('gram', { on: true, a: 0 }), fx = fxAt(R, 0, 1.2, 0);
    R.mover(0, 0.915, 0.02, 0, (g) => { pl(g, [0.03, 0.03, 0.03]); g.cyl(0, 0, 0, 0.16, 0.16, 0.008, 20); pl(g, RED); g.disc(0, 0.01, 0, 0.055, 12); pl(g, CREAM); g.hrect(0.01, -0.01, 0.05, 0.01, 0.012); }, (t, dt) => { if (st.on) st.a += dt * 3.5; return { ry: st.a }; }, { key: 'minor_record' });
    R.use(0, 1.1, 0, '播放唱片 Play the record', (c, s) => { st.on = !st.on; fx.sound('tick', 0.5); if (st.on) fx.sound('magic_chime', 0.5, 0.9); fx.say(st.on ? '唱针落下，喇叭里飘出沙沙作响的老曲子。' : '唱片慢慢停了下来。', st.on ? 'The needle drops and a crackly old tune drifts from the horn.' : 'The record winds down to a stop.'); }, { id: 'gram', r: 0.6 });
  });
}
function modelRailway(R, x, z, yaw = 0) {
  R.at(x, 0, z, yaw, () => {
    const A = 0.95, B = 0.5, y = 0.85;
    R.solid(0, 0, 2.5, 1.55, 0.9);
    R.geo((g, r) => {
      tableG(g, 2.5, 1.55, y, 'minor_oak', { lr: 0.05 });
      g.m('moss').c(0.5, 0.52, 0.42); g.hrect(-1.22, -0.745, 1.22, 0.745, y + 0.004); g.c(1);
      g.m('minor_oakd'); for (const s of [-1, 1]) { g.bx(-1.25, y, s * 0.76 - 0.015, 1.25, y + 0.03, s * 0.76 + 0.015, 'y'); g.bx(s * 1.235 - 0.015, y, -0.75, s * 1.235 + 0.015, y + 0.03, 0.75, 'y'); }
      g.m('minor_walnut'); for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; g.in(Math.cos(a) * A, y + 0.008, Math.sin(a) * B, Math.atan2(-Math.sin(a) * A, Math.cos(a) * B), () => g.hrect(-0.06, -0.012, 0.06, 0.012, 0.004)); }
      g.m('minor_ash').c(0.6); g.surf(48, 1, (u, v) => { const a = u * TAU, k = v ? 0.07 : -0.07; return [Math.cos(a) * (A + k), y + 0.008, Math.sin(a) * (B + k)]; }, { facing: [0, 1, 0] });
      g.m('minor_steel').c(1); for (const k of [-0.035, 0.035]) g.tube(circ(0, 0, 1, 48).map((p) => [p[0] * (A + k), y + 0.02, p[1] * (B + k)]), 0.006, { seg: 3 });
      // hill, pond, cottages, station and trees
      g.m('moss').c(0.55, 0.6, 0.45); ell(g, -0.3, y, 0.05, 0.36, 0.17, 0.26, 14); ell(g, -0.12, y, -0.08, 0.22, 0.11, 0.18, 10);
      g.m('rock').c(0.8); ell(g, -0.36, y + 0.12, 0.06, 0.12, 0.08, 0.1, 8);
      g.m('minor_puddle').c(1); g.in(0.2, y + 0.008, 0.18, 0, () => g.disc(0, 0, 0, 0.12, 14), [1.4, 1, 0.8]);
      for (const [hx, hz, c, a] of [[0.35, -0.18, CREAM, 0.2], [0.58, 0.05, [0.55, 0.38, 0.28], -0.4], [1.08, 0.62, CREAM, 0.6], [0.12, -0.22, [0.6, 0.55, 0.45], 0.1]]) g.in(hx, y, hz, a, () => { pl(g, c); g.blk(0, 0, 0, 0.14, 0.1, 0.1, 0.005); pl(g, [0.3, 0.1, 0.07]); g.in(0, 0.1, 0, HP, () => g.prism([[-0.065, 0], [0.065, 0], [0, 0.07]], -0.08, 0.08)); g.blk(0.04, 0.12, 0.02, 0.02, 0.06, 0.02, 0.002); pl(g, [0.08, 0.08, 0.1]); g.vrect(-0.015, 0, 0.015, 0.06, 0.052); for (const s of [-0.045, 0.045]) g.vrect(s - 0.012, 0.05, s + 0.012, 0.075, 0.052); });
      pl(g, [0.4, 0.38, 0.35]); g.blk(0, y, -B - 0.14, 0.6, 0.03, 0.1, 0.004); pl(g, [0.4, 0.16, 0.1]); g.blk(0, y + 0.03, -B - 0.17, 0.3, 0.12, 0.08, 0.004); pl(g, [0.12, 0.13, 0.15]); g.blk(0, y + 0.15, -B - 0.15, 0.36, 0.015, 0.14, 0.003);
      for (let i = 0; i < 14; i++) { const inner = i > 9, tx = inner ? -0.6 + r() * 0.5 : (r() < 0.5 ? -1 : 1) * (0.98 + r() * 0.18), tz = inner ? -0.25 + r() * 0.5 : (r() < 0.5 ? -1 : 1) * (0.52 + r() * 0.16); if (tx > 0.9 && tz > 0.5) continue; const ty = inner ? y + 0.17 * Math.sqrt(Math.max(0, 1 - ((tx + 0.3) / 0.36) ** 2 - ((tz - 0.05) / 0.26) ** 2)) - 0.02 : y; g.m('minor_walnut').c(1).cyl(tx, ty, tz, 0.01, 0.01, 0.05, 4); g.m('minor_leaf').c(0.8 + r() * 0.2); if (i % 2) { g.cyl(tx, ty + 0.03, tz, 0.05, 0, 0.12, 7); g.cyl(tx, ty + 0.09, tz, 0.038, 0, 0.1, 7); } else ell(g, tx, ty + 0.09, tz, 0.05, 0.055, 0.05, 7); }
      g.c(1);
    });
    const st = R.state('train', { on: true, a: 0, v: 0.5 }), fx = fxAt(R, 0, 1.1, 0);
    R.update((dt) => { st.v += ((st.on ? 0.6 : 0) - st.v) * Math.min(1, dt * 1.5); st.a += st.v * dt; });
    const place = (off) => () => { const a = st.a - off, px = Math.cos(a) * A, pz = Math.sin(a) * B; return { x: px, z: pz, ry: Math.atan2(-Math.sin(a) * A, Math.cos(a) * B) }; };
    R.mover(0, y + 0.025, 0, 0, (g) => { en(g, RED); g.rod([0, 0.07, -0.08], [0, 0.07, 0.1], 0.035, 0.035, 10); g.blk(0, 0.03, -0.1, 0.09, 0.11, 0.07, 0.005); pl(g, [0.05, 0.05, 0.05]); g.blk(0, 0.015, 0, 0.08, 0.025, 0.26, 0.004); g.cyl(0, 0.09, 0.07, 0.014, 0.018, 0.06, 6); g.blk(0, 0.14, -0.1, 0.1, 0.012, 0.09, 0.003); }, place(0), { key: 'minor_loco', pad: 2 });
    for (let i = 1; i <= 3; i++) R.mover(0, y + 0.025, 0, 0, (g) => { en(g, [0.4, 0.06, 0.05]); g.blk(0, 0.03, 0, 0.09, 0.09, 0.24, 0.006); pl(g, CREAM); g.bx(-0.047, 0.075, -0.11, 0.047, 0.105, 0.11, 'yY'); pl(g, [0.1, 0.1, 0.1]); g.blk(0, 0.12, 0, 0.1, 0.015, 0.25, 0.005); g.blk(0, 0.01, 0, 0.07, 0.02, 0.2, 0.003); }, place(i * 0.36), { key: 'minor_coach', pad: 2 });
    R.use(0, 1.0, 0, '开动模型火车 Run the model train', (c, s) => { st.on = !st.on; if (st.on) { fx.sound('train_whistle', 0.35, 1.8); fx.burst('steam', [1, 1, 1], 0.3); } else fx.sound('tick', 0.5); lines(fx, s, [['小火车呜呜地绕着圈子。麻瓜管这叫“蒸汽机”。', 'The little engine puffs round and round. Muggles call it a "steam engine".']]); }, { id: 'train', r: 1.0 });
  });
}
function pendant(R, x, y, z, o = {}) {
  R.geo((g) => {
    g.m('black').rod([x, y + 0.2, z], [x, R.h, z], 0.006, 0.006, 3, false);
    stampAt(g, 'pendant', (q) => { en(q, [0.08, 0.25, 0.18]); const P = [[0.3, 0], [0.28, 0.04], [0.12, 0.16], [0.05, 0.2], [0.04, 0.26], [0, 0.26]]; q.lathe(P, { seg: 18 }); q.m('minor_lamplow').c(0.45, 0.37, 0.28); q.lathe(P.slice(0, 4), { seg: 18, inward: true }); q.m('minor_lamp').c(1, 0.85, 0.6); q.ball(0, 0.04, 0, 0.06, 8); }, x, y, z);
  });
  R.sprite('halo', x, y - 0.05, z, 0.6, 0.5, { i: 0.12, color: LAMPC });
  return R.light(x, y - 0.35, z, { i: o.light || 16, r: o.r || 9, color: [1, 0.74, 0.48], flicker: 0, size: 0.4 });
}
function trafficLight(g) {
  pl(g, [0.08, 0.08, 0.08]); g.cyl(0, 0, 0, 0.15, 0.12, 0.1, 10); g.cyl(0, 0.1, 0, 0.045, 0.045, 1.6, 8); g.blk(0, 1.6, 0, 0.3, 0.85, 0.22, 0.03);
  [[0.9, 0.08, 0.05], [0.9, 0.55, 0.05], [0.1, 0.8, 0.3]].forEach((c, i) => { g.m(i === 0 ? 'minor_glow' : 'minor_dim').c(c); boss(g, 0, 2.3 - i * 0.27, 0.11, 0.09, 0.09, 0.03, 12); pl(g, [0.08, 0.08, 0.08]); g.bb(0, 2.41 - i * 0.27, 0.17, 0.22, 0.015, 0.12, 0.003); });
  g.c(1);
}

function build(R) {
  const S = sides(R), M = { n: wallMap(R, S.n), s: wallMap(R, S.s), e: wallMap(R, S.e), w: wallMap(R, S.w) };
  const WOOD = 'minor_oak';
  timberCeiling(R, { axis: 'x', n: 4, bw: 0.26, bd: 0.34, mat: 'minor_oakd', boards: 'minor_plaster', tint: [0.8, 0.78, 0.72], brace: 0, joist: 0.8, moulded: true });
  cornice(R, { top: R.h - 0.28, h: 0.2, d: 0.12, mat: 'minor_plaster' });
  doorSurrounds(R, { mat: 'minor_trim', mw: 0.24 });
  windowSurrounds(R, { mat: 'minor_trim', mw: 0.22 });
  for (const w of R.windows) { drapes(R, w, { tint: [0.5, 0.32, 0.1], mat: 'minor_cloth', w: 0.6, top: 4.85, valance: false }); M.s.take(w.u - w.w / 2 - 0.8, w.u + w.w / 2 + 0.8); }

  // teaching wall: west
  M.w.take(-4.6, 4.6);
  S.w.at(0, () => {
    platform(R, 8.4, 2.3, 0.2, { mat: 'minor_oakd' });
    R.geo((g) => {
      blackboard(g, 'board_mug', -0.6, 2.2, 4.0, { mat: WOOD });
      chart(g, 'poster_plug', 2.75, 2.4, 1.1); chart(g, 'poster_bulb', -3.55, 2.4, 1.0);
      // panelling behind the platform and a picture rail hung with more posters
      g.m('minor_greenwood'); for (let i = 0; i < 12; i++) panel(g, -3.85 + i * 0.7, 0.62, 0.01, 0.64, 0.66, 0.02); g.mould(-4.2, 4.2, 0.98, 'dado', 0.07, 0.1);
      framed(g, 'poster_train', -3.0, 3.98, 0.68, { mat: WOOD, f: 0.05 }); framed(g, 'poster_phone', 1.9, 3.98, 0.68, { mat: WOOD, f: 0.05 }); framed(g, 'poster_bike', 3.3, 3.98, 0.68, { mat: WOOD, f: 0.05 });
      // a row of demonstration bulbs on a batten
      g.m(WOOD); g.bb(2.75, 1.4, 0.03, 1.6, 0.12, 0.05, 0.01);
      for (let i = 0; i < 5; i++) { const bx = 2.15 + i * 0.3; g.m('minor_brass').c(1); zAxis(g, bx, 1.4, 0.05, () => g.cyl(0, 0, 0, 0.025, 0.025, 0.05, 8)); g.m(i % 2 ? 'minor_lamplow' : 'minor_lamp').c(1, 0.75, 0.45); g.ball(bx, 1.4, 0.14, 0.05, 10); }
      g.c(1);
      // demonstration bench of wiring
      g.in(2.4, 0.2, 1.3, () => {
        tableG(g, 1.8, 0.7, 0.85, WOOD, { drawers: 2 });
        gadget(g, 'plug', -0.55, 0.85, -0.1, 0.3); gadget(g, 'toaster', 0.0, 0.85, 0.05, -0.2); gadget(g, 'lamp', 0.55, 0.85, -0.1, 2.6, TEAL, 1.3);
        pl(g, [0.05, 0.05, 0.05]); g.tube(smooth([[0.1, 0.86, -0.05], [0.3, 0.86, -0.25], [0.6, 0.86, -0.3], [0.95, 0.8, -0.3], [0.95, 0.1, -0.3], [1.3, 0.01, -0.6]], 4), 0.008, { seg: 4 }); g.c(1);
        for (let i = 0; i < 3; i++) { en(g, i % 2 ? MUST : [0.1, 0.1, 0.1]); g.cyl(0.3 + i * 0.07, 0.85, 0.22, 0.025, 0.025, 0.1, 8); } g.c(1);
      });
    });
    R.solid(2.4, 1.3, 1.8, 0.7, 0.85, 0, { y: 0.2 });
    wallClock(R, -0.6, 4.05, 0.35, { mat: 'minor_redwood' });
    teacherDesk(R, -2.2, 0.2, 1.45, 0, { mat: WOOD, tint: [0.5, 0.35, 0.08], light: 0, extra: () => { R.geo(() => { gadget(R.d, 'phone', 0.65, 0.783, 0.15, 2.8, RED); gadget(R.d, 'duck', -0.25, 0.783, 0.3, 0.4); gadget(R.d, 'lamp', 0.75, 0.783, -0.25, 2.5, MUST); }); R.light(0.6, 1.5, 0, { i: 4, r: 5, color: LAMPC, flicker: 0 }); } });
    R.light(0, 3.8, 3.2, { i: 12, r: 8, color: LAMPC, dir: [0, -0.5, -1], angle: 50, flicker: 0, vol: 0.1 });
    R.at(-0.3, 0, 3.7, 0, () => deskRows(R, [-3.2, -1.7, 1.7, 3.2], 4, { pitch: 1.4, bags: 0.2, kit: (R2, x, y, z, r, n) => { if (r() < 0.85) R2.prop('minor_kit' + ((r() * 4) | 0), x, y, z + 0.02, (r() - 0.5) * 0.2); if (n % 5 === 2) { const nm = ['duck', 'camera', 'alarm', 'robot', 'tins', 'phone'][(n / 5 | 0) % 6], c = r.pick(BRIGHT), a = r() * 2; R2.geo(() => gadget(R.d, nm, x + 0.2, y, z - 0.12, a, c, 0.8)); } } }));
  });

  // rear (east): exhibits
  const E = (z) => uOf(S.e, R.x1, z), Sx = (x) => uOf(S.s, x, R.z1), Nx = (x) => uOf(S.n, x, R.z0);
  S.e.at(E(-0.6), () => bookcase(R, 0, 4.4, 2.6, { mat: WOOD, base: 0.8, shelf: 0.45, d: 0.42, fill: (g, a, b, y, h, d, i, j, r) => { if ((i + j) % 4 === 3) { books(g, a, b, y, d - 0.08, 0.28, { rnd: r, cols: BRIGHT.map((c) => mul(c, 0.8)), fine: false }); return true; } gadgetRow(g, a, b, y, h, d, r); return true; } }));
  M.e.take(E(-0.6) - 2.3, E(-0.6) + 2.3, 0, 2.9);
  S.e.at(E(-0.6), () => R.geo((g) => chart(g, 'worldmap', 0, 3.85, 3.0)));
  S.e.at(E(-4.6), () => phoneBox(R), 0.65); M.e.take(E(-4.6) - 0.7, E(-4.6) + 0.7, 0, 3);
  S.e.at(E(3.0), () => { R.solid(-0.4, 0.45, 0.75, 0.7, 1.65, 0, { walk: false }); R.solid(0.45, 0.4, 0.62, 0.6, 0.86); R.geo((g) => { g.in(-0.4, 0, 0.45, () => fridge(g)); g.in(0.45, 0, 0.4, () => washer(g)); gadget(g, 'kettle', 0.35, 0.86, 0.4, 0.5, RED); gadget(g, 'tins', 0.6, 0.86, 0.5, 0, BLUE); }); });
  M.e.take(E(3.0) - 0.9, E(3.0) + 0.9, 0, 1.8);
  S.e.at(E(3.0), () => R.geo((g) => { framed(g, 'poster_train', -0.5, 2.9, 0.9, { mat: WOOD, f: 0.05 }); framed(g, 'poster_phone', 0.6, 2.9, 0.9, { mat: WOOD, f: 0.05 }); }));
  S.e.at(E(5.1), () => { R.solid(0, 0.4, 1.8, 0.5, 1.0); R.geo((g) => { g.in(0, 0, 0.48, [-0.1, 0, 0], () => bicycle(g)); framed(g, 'poster_bike', 0, 2.3, 0.9, { mat: WOOD, f: 0.05 }); }); });
  M.e.take(E(5.1) - 1, E(5.1) + 1, 0, 3);

  // south wall
  S.s.at(Sx(4.3), () => { television(R, 0, 0.6, -0.2); }); M.s.take(Sx(4.3) - 0.7, Sx(4.3) + 0.7, 0, 2.2);
  R.at(4.6, 0, 3.4, 0.2, () => { R.geo((g) => rug(g, 0, 0.6, 2.2, 2.6, HP, 'minor_rug3')); R.prop('minor_armchair', 0, 0, 0, 0.1, { tint: [0.55, 0.35, 0.12], seat: false }); });
  S.s.at(Sx(-4.5), () => {
    bookcase(R, 0, 2.6, 1.2, { mat: WOOD, shelf: 0.36, cols: BRIGHT.map((c) => mul(c, 0.6)), fine: false });
    R.geo((g) => { noticeBoard(g, -0.3, 2.6, 1.8, 1.1, { names: ['poster_plug', 'notice1', 'poster_bulb', 'poster_train', 'notice3'] }); framed(g, 'poster_train', 1.25, 2.6, 0.6, { mat: WOOD, f: 0.04 }); gadget(g, 'radio', -0.8, 1.34, 0.22, 0.1); gadget(g, 'typewriter', 0.0, 1.34, 0.22, -0.1, TEAL); gadget(g, 'mixer', 0.8, 1.34, 0.22, 0.3, CREAM); gadget(g, 'duck', 0.4, 1.34, 0.25, 0.5); });
  });
  M.s.take(Sx(-4.5) - 1.4, Sx(-4.5) + 1.6, 0, 3.3);
  S.s.at(Sx(4.5), () => R.geo((g) => { framed(g, 'landscape', 0, 3.0, 1.5, { mat: WOOD, f: 0.07 }); framed(g, 'record', -1.3, 2.8, 0.45, { mat: 'minor_ebony', f: 0.03 }); framed(g, 'poster_bulb', 1.3, 2.9, 0.55, { mat: WOOD, f: 0.04 }); }));
  // north wall
  S.n.at(Nx(3.6), () => { gramophone(R, 0, 0.4, 0); R.geo((g) => { framed(g, 'record', -0.5, 2.6, 0.6, { mat: 'minor_ebony', f: 0.04 }); framed(g, 'poster_train', 0.6, 2.7, 0.8, { mat: WOOD, f: 0.05 }); }); });
  M.n.take(Nx(3.6) - 1.1, Nx(3.6) + 1.1, 0, 3.4);
  S.n.at(Nx(-3.2), () => bookcase(R, 0, 3.4, 1.3, { mat: WOOD, cols: BRIGHT.map((c) => mul(c, 0.7)), fine: false }));
  S.n.at(Nx(-3.2), () => { R.geo((g, r) => { gadgetRow(g, -1.6, 1.0, 1.44, 0.5, 0.4, r); chart(g, 'poster_phone', -0.9, 3.0, 0.9); chart(g, 'poster_bike', 0.6, 3.0, 0.9); }); R.movable('book', 1.35, 1.44, 0.2, 0.3, { tint: [0.1, 0.3, 0.6] }); });
  M.n.take(Nx(-3.2) - 1.8, Nx(-3.2) + 1.8, 0, 3.8);

  modelRailway(R, 4.2, -1.3, HP);
  spinningGlobe(R, 2.9, 5.4, 'globe', 0.4, { id: 'm', lines: [['麻瓜的地图上，一座魔法学校也找不到。', 'Not a single school of magic appears on the Muggle map.']] });
  R.at(2.3, 0, -5.3, PI, () => { R.post(0, 0, 0.3, 1.5, { walk: false }); R.geo((g) => pillarBox(g)); });
  R.at(R.x0 + 0.6, 0, R.z0 + 0.6, 0.8, () => { R.post(0, 0, 0.2, 2.4, { walk: false }); R.geo((g) => trafficLight(g)); });
  R.breakable('vase', 5.0, 0, -5.4, 0); R.breakable('jar', -6.4, 0, 5.6, 0, { s: 1.6, tint: [0.6, 0.3, 0.1] });
  candleGroup(R, -6.5, 0.2, -3.7, { light: 0, n: 3 });
  R.movable('stool', 3.0, 0, -2.6, 0.4);
  // picture rail round the room
  R.geo((g) => { g.m('minor_oakd'); for (const w of R.walls) g.in(w.x, 0, w.z, w.yaw, () => { const map = wallMap(R, w); for (const [a, b] of map.spans(4.55, 4.65, { skip: ['used'], m: 0.3, min: 0.5 })) g.mould(a, b, 4.6, 'torus', 0.04, 0.06); }); });

  // bunting and a model aeroplane
  R.geo((g) => {
    for (const z of [-3.5, 3.9]) {
      const P = (t) => [lerp(R.x0 + 0.2, R.x1 - 0.2, t), 4.6 - 0.45 * Math.abs(Math.sin(t * PI * 2)), z];
      g.m('rope').c(1); g.tube(curve(24, P), 0.006, { seg: 3 });
      for (const t of [0, 0.5, 1]) { const p = P(t); g.rod(p, [p[0], R.h - 0.1, z], 0.006, 0.006, 3, false); }
      for (let i = 0; i < 40; i++) { const a = P(i / 40), b = P((i + 0.8) / 40), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.3, z]; g.m('minor_cloth').c(mul(BRIGHT[i % 6], 0.75)); g.face(a, b, m, null, [0, 0, 1]); g.face(a, b, m, null, [0, 0, -1]); }
    }
    g.c(1);
    g.m('black').rod([-0.6, 3.6, 0.3], [-0.6, R.h, 0.3], 0.004, 0.004, 3, false);
  });
  R.mover(-0.6, 3.5, 0.3, 0, (g) => { en(g, MUST); spindle(g, [0, 0, -0.5], [0, 0, 0.45], 0.08, 8, { peak: 0.7 }); for (const y of [-0.06, 0.14]) g.bb(0, y, 0.1, 1.2, 0.02, 0.22, 0.008); g.bb(0, 0.02, -0.42, 0.4, 0.015, 0.14, 0.005); g.bb(0, 0.1, -0.44, 0.015, 0.16, 0.12, 0.004); g.m('minor_walnut').c(1); for (const s of [-0.4, 0.4]) g.rod([s, -0.06, 0.1], [s, 0.14, 0.1], 0.01, 0.01, 4); g.bb(0, 0, 0.47, 0.03, 0.36, 0.01, 0.003); }, (t) => ({ ry: t * 0.25, rz: 0.15 * Math.sin(t * 0.7) }), { key: 'minor_plane' });

  wainscotAll(R, 1.15, { mat: 'minor_greenwood' });
  for (const [x, z] of [[-2.2, -2.4], [-2.2, 2.8], [1.0, -2.4], [1.0, 2.8]]) pendant(R, x, 3.5, z, { light: 14 });
  pendant(R, 4.2, 3.3, -1.3, { light: 10, r: 7 });
  windowLight(R, { day: 20, moon: 20, r: 12 });
  motes(R, 0, 2.5, 3, [5, 3, 4], { rate: 3 });

  R.node(2.6, -3.6);
  R.view([3.6, 2.2, 1.6], [-6, 1.6, -0.8], 72);
  R.view([-4.3, 2.3, 4.6], [6, 1.3, -2.0], 70);
  R.view([2.4, 1.9, 1.2], [6.9, 1.4, -2.2], 68);
}

export const muggleDef = pooled({
  style: shell({ wall: 'minor_sage', trim: 'minor_trim', floor: 'minor_boards', floorTint: [1, 0.95, 0.9], ceiling: 'custom', ceilAt: () => 5.05 }),
  look: { min: 0.8, bounce: [0.05, 0.038, 0.026], day: 0.28, base: [0.007, 0.008, 0.012], haze: 0.003, topFall: 0.65, grime: 0.3 },
  reroute: true, fixtures: false, build,
});
