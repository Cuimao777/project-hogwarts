// Furniture of the infirmary: iron beds, screens, bedside lockers, trolleys.
import { M, PI, HP, TAU, lerp, clamp, curve, smooth, memo, put, latheZ, ringZ, ringX, gem, blob, dome, pipe, turned, finial, knob, panel, drawer, pillow, cover, folded, roll, hung, curtain, art, artH, label, frame, scroll, mouldBox, rng } from './common.js';
import { bottle, crock, REMEDY, CROCKS, ewer, bowl, tumbler, tray, bandage, chocolate, flowers, book, bookStack, openBook, BOOKS, sheet, papers, bell, cup, basket, tableG, stoolG, inkwell, lantern, candlestick } from './props.js';

export const BED_H = 0.62;
const HW = 0.48, HL = 1.03;

function bedFrame(g) {
  M(g, 'bediron');
  for (const s of [-1, 1]) {
    const z = s * HL, h = s < 0 ? 1.12 : 0.86, arch = s < 0 ? 0.14 : 0.06;
    for (const x of [-HW, HW]) {
      g.cyl(x, 0.07, z, 0.02, 0.02, h - 0.07, 8, 0);
      g.cyl(x, 0.36, z, 0.028, 0.028, 0.08, 8, 3);
      // castor
      g.bx(x - 0.012, 0.04, z - 0.012, x + 0.012, 0.08, z + 0.012);
      g.in(x, 0.035, z + 0.02, [0, 0, HP], () => g.cyl(0, -0.012, 0, 0.035, 0.035, 0.024, 8, 3));
    }
    const top = (x) => h - 0.04 + arch * Math.cos((x / HW) * HP);
    g.tube(curve(10, (t) => { const x = lerp(-HW, HW, t); return [x, top(x), z]; }), 0.016, { seg: 6 });
    g.rod([-HW, 0.4, z], [HW, 0.4, z], 0.014, 0.014, 6, false);
    const lo = s < 0 ? 0.66 : 0.4;
    if (s < 0) g.rod([-HW, lo, z], [HW, lo, z], 0.011, 0.011, 5, false);
    for (let i = 1; i < 8; i++) {
      const x = -HW + (i * 2 * HW) / 8;
      g.rod([x, lo, z], [x, top(x), z], 0.007, 0.007, 4, false);
      if (!g.lod && i % 2 === 0) g.cyl(x, lerp(lo, top(x), 0.5), z, 0.014, 0.014, 0.03, 6, 3);
    }
    if (s < 0 && !g.lod) for (const q of [-1, 1]) scroll(g, q * 0.12, h - 0.06, z, 0.07, 0.006, q, q > 0 ? PI : 0, 1.1);
  }
  for (const x of [-0.44, 0.44]) g.bx(x - 0.015, 0.37, -HL, x + 0.015, 0.42, HL, 'zZ');
  g.bx(-0.44, 0.4, -HL, 0.44, 0.42, HL, 'xXzZ');
  M(g, 'brass');
  for (const s of [-1, 1]) for (const x of [-HW, HW]) { const h = s < 0 ? 1.12 : 0.86; g.lathe([[0.022, 0], [0.03, 0.01], [0.016, 0.025], [0.034, 0.05], [0.03, 0.075], [0, 0.09]], { x, y: h, z: s * HL, seg: 8, smooth: true }); }
}
const BLANKETS = [[0.42, 0.5, 0.6], [0.5, 0.56, 0.48], [0.62, 0.56, 0.46], [0.55, 0.42, 0.4]];

/** Iron hospital bed, head at -z. v selects the dressing. */
export function bedGeo(v) {
  return memo('bed' + v, (g, R) => {
    bedFrame(g);
    const bare = v === 5;
    if (bare) M(g, 'ticking', [0.35, 0.45, 0.65]); else M(g, 'sheet');
    g.soft(0, BED_H - 0.1, 0, 0.92, 0.2, 1.98, 0.06, 0.006, 2);
    g.c(1);
    if (bare) {
      folded(g, 0, BED_H, 0.55, 0.6, 0.4, 3, 0.05, 'linen');
      M(g, 'blanket', BLANKETS[0]); g.soft(0, BED_H + 0.04, 0.0, 0.62, 0.08, 0.42, 0.035, 0.005, 1); g.c(1);
      M(g, 'linen'); pillow(g, 0, BED_H + 0.06, -0.68, 0.66, 0.13, 0.4);
      return;
    }
    // pillows
    M(g, 'linen');
    g.in(0, BED_H + 0.07, -0.72, [0.12, 0.03 * v, 0], () => pillow(g, 0, 0, 0, 0.72, 0.17, 0.44, { ph: v, dent: v === 3 ? 0.35 : 0.08 }));
    if (v === 1 || v === 4) g.in(0.02, BED_H + 0.2, -0.84, [0.9, -0.08, 0.05], () => pillow(g, 0, 0, 0, 0.64, 0.14, 0.4, { ph: 2 }));
    // counterpane
    const z0 = v === 3 ? -0.15 : -0.42;
    M(g, 'linen', [0.97, 0.97, 0.95]);
    cover(g, 0.475, z0, 0.985, BED_H, { drop: 0.27, top: 0.012, amp: v === 3 ? 0.03 : 0.008, seed: v * 3, nu: 20, nv: 12, lift: v === 3 ? (x, z) => 0.03 * Math.max(0, Math.sin(x * 7 + z * 5)) * clamp((z - z0) * 3, 0, 1) * clamp((0.9 - z) * 3, 0, 1) : null });
    // turned-down sheet
    M(g, 'sheet');
    cover(g, 0.49, z0 - 0.04, z0 + 0.24, BED_H, { drop: 0.24, top: 0.024, amp: 0.006, seed: v, nu: 20, nv: 3, lift: (x, z) => 0.008 * Math.sin(((z - z0 + 0.04) / 0.28) * PI) });
    g.tube([[-0.45, BED_H + 0.02, z0 - 0.04], [0.45, BED_H + 0.02, z0 - 0.04]], 0.016, { seg: 6 });
    // foot blanket
    if (v !== 2) {
      M(g, 'blanket', BLANKETS[v % 4]);
      if (v === 4) { g.in(0, BED_H + 0.012, 0.68, 0.04, () => { g.soft(0, 0.035, 0, 0.7, 0.07, 0.4, 0.03, 0.004, 1); g.soft(0.01, 0.09, 0, 0.66, 0.05, 0.38, 0.022, 0.004, 1); }); }
      else cover(g, 0.495, 0.5, 0.96, BED_H, { drop: 0.24, top: 0.026, amp: 0.008, seed: v + 9, nu: 20, nv: 4, uv: (u, w) => [u * 1.5, w * 0.46 + 0.02] });
    }
    g.c(1);
    // chart at the foot
    if (v !== 4) {
      g.in(0.14, 0.64, HL + 0.03, [0.06, 0, 0], () => {
        M(g, 'oak2'); g.bb(0, 0, 0, 0.24, 0.32, 0.012, 0.004);
        g.m('paper').c(1); g.face([-0.1, -0.14, 0.008], [0.1, -0.14, 0.008], [0.1, 0.12, 0.008], [-0.1, 0.12, 0.008], [0, 0, 1], [[0, 0], [0.2, 0], [0.2, 0.26], [0, 0.26]]);
        M(g, 'brass'); g.bx(-0.05, 0.11, 0.006, 0.05, 0.15, 0.02); g.rod([0, 0.15, 0], [0, 0.26, -0.03], 0.004, 0.004, 3, false);
      });
    }
  });
}

/** Bedside locker, 0.5 x 0.78 x 0.45, front +z. */
export const LOCKER_H = 0.78;
export function lockerGeo(v) {
  return memo('locker' + v, (g) => {
    const m = 'paintw';
    M(g, m);
    for (const i of [-1, 1]) for (const j of [-1, 1]) g.bx(i * 0.22 - 0.02, 0, j * 0.19 - 0.02, i * 0.22 + 0.02, 0.14, j * 0.19 + 0.02, 'yY');
    g.bmm(-0.24, 0.12, -0.21, 0.24, LOCKER_H - 0.03, 0.21, 0.01);
    g.bx(-0.25, LOCKER_H, -0.225, 0.25, LOCKER_H + 0.1, -0.205, 'y');
    drawer(g, 0, 0.66, 0.42, 0.12, 0.21);
    if (v === 1) { g.c(0.5); g.vrect(-0.2, 0.18, 0.2, 0.56, 0.212); g.c(1); g.bx(-0.2, 0.36, 0.2, 0.2, 0.38, 0.215); folded(g, 0, 0.38, 0.16, 0.3, 0.14, 2, 0.05); M(g, 'china'); g.in(0, 0.18, 0.17, 0, () => g.lathe([[0.07, 0], [0.1, 0.06], [0.09, 0.12], [0.11, 0.14]], { seg: 10, smooth: true }), [1, 1, 0.6]); }
    else { panel(g, 0, 0.37, 0.42, 0.4, 0.21); M(g, 'brass'); knob(g, 0.15, 0.45, 0.228, 0.014); }
    M(g, 'marble'); g.bmm(-0.26, LOCKER_H - 0.03, -0.225, 0.26, LOCKER_H, 0.235, 0.008);
    // towel rail
    M(g, 'brass'); g.rod([0.29, 0.68, -0.15], [0.29, 0.68, 0.15], 0.008, 0.008, 4); for (const z of [-0.14, 0.14]) g.rod([0.24, 0.68, z], [0.29, 0.68, z], 0.006, 0.006, 4, false);
    if (v !== 1) g.in(0.29, 0.68, 0, HP, () => hung(g, 0, 0, 0, 0.22, 0.3, 0.22, 'towel2', [0.4, 0.55, 0.7], 0.012));
  });
}
/** Remedies and comforts on a locker top. */
export function bedside(g, R, kind) {
  const y = LOCKER_H, c = () => R.pick(REMEDY);
  switch (kind % 6) {
    case 0:
      tray(g, -0.04, y, 0.02, 0.3, 0.22, 0.1, 'pewter');
      bottle(g, -0.12, y + 0.01, -0.02, 0, c(), 0.9, { lab: R.int(0, 15) }); bottle(g, -0.03, y + 0.01, -0.03, 3, c(), 1, { glow: true, lab: R.int(0, 15) }); bottle(g, 0.05, y + 0.01, 0.0, 1, c(), 0.8, { glow: true });
      tumbler(g, 0.03, y + 0.01, 0.08); crock(g, 0.17, y, -0.1, 2, R.pick(CROCKS), 0.8);
      break;
    case 1:
      ewer(g, -0.1, y, -0.06, 0.5, 0.85); tumbler(g, 0.06, y, 0.06); bottle(g, 0.14, y, -0.08, 5, c(), 0.8, { lab: 1 }); chocolate(g, -0.05, y, 0.12, 1.2);
      break;
    case 2:
      flowers(g, -0.1, y, -0.08, R, { s: 0.9 }); bookStack(g, 0.1, y, 0.06, 2, R, 0.8); bottle(g, 0.15, y, -0.12, 3, c(), 1.1, { glow: true });
      break;
    case 3:
      for (let i = 0; i < 4; i++) bottle(g, -0.17 + i * 0.1, y, -0.12 + (i % 2) * 0.03, [0, 5, 2, 0][i], c(), 0.85 + R() * 0.2, { glow: i % 2, lab: R.int(0, 15) });
      bowl(g, -0.08, y, 0.08, 0.09, 'china', 1, ['brew', [0.5, 0.7, 0.4]]); bandage(g, 0.12, y, 0.08, 0.6); bandage(g, 0.13, y, 0.16, 0.2);
      break;
    case 4:
      bowl(g, -0.05, y, 0.02, 0.17, 'china', 1, ['basinw']); g.in(-0.05, y + 0.02, 0.02, 0, () => ewer(g, 0, 0, 0, 2, 0.8)); crock(g, 0.18, y, 0.12, 2, CROCKS[1], 0.8);
      break;
    default:
      // get-well gifts
      M(g, 'glaze', [0.45, 0.12, 0.1]); g.in(0.05, y, 0.05, 0.3, () => { g.bb(0, 0.03, 0, 0.2, 0.06, 0.14, 0.006); M(g, 'gilt'); g.bx(-0.012, 0, -0.072, 0.012, 0.062, 0.072); g.bx(-0.102, 0, -0.012, 0.102, 0.062, 0.012); });
      flowers(g, -0.13, y, -0.1, R, { s: 0.8, cols: [[0.9, 0.3, 0.3], [1, 0.9, 0.8]] });
      g.in(0.14, y, -0.12, -0.4, () => { g.m('parchment').c(1); for (const s of [-1, 1]) g.in(0, 0, 0, s * 0.5, () => g.card([0, 0, 0], [s * 0.1, 0, 0], [s * 0.1, 0.14, 0], [0, 0.14, 0])); });
      bottle(g, -0.15, y, 0.12, 4, c(), 0.8, { glow: true });
      for (let i = 0; i < 3; i++) { M(g, 'glaze', [[0.6, 0.1, 0.08], [0.5, 0.6, 0.15], [0.8, 0.45, 0.1]][i]); blob(g, 0.17 - (i % 2) * 0.05, y + 0.035, 0.16 - i * 0.03 + (i === 2 ? -0.02 : 0), 0.036); }
      g.c(1);
  }
}

/** Folding privacy screen of n leaves running along X, centred. Returns nothing. */
export function screen(g, n = 3, o = {}) {
  const w = o.w || 0.62, h = o.h || 1.85, fold = o.fold ?? 0.45, m = o.mat || 'oak2';
  const leaf = memo(`leaf${w}${h}${m}`, (g) => {
    M(g, m);
    for (const s of [-1, 1]) { g.bb(s * (w / 2 - 0.02), h / 2, 0, 0.04, h, 0.035, 0.008); finial(g, s * (w / 2 - 0.02), h, 0, 0.02, 6); g.bb(s * (w / 2 - 0.02), 0.02, 0, 0.05, 0.04, 0.16, 0.01); }
    g.bb(0, h - 0.06, 0, w - 0.06, 0.05, 0.03, 0.008); g.bb(0, 0.28, 0, w - 0.06, 0.05, 0.03, 0.008);
    g.tube(curve(8, (t) => [lerp(-w / 2 + 0.03, w / 2 - 0.03, t), h - 0.04 + Math.sin(t * PI) * 0.1, 0]), 0.014, { seg: 5 });
    M(g, 'brass'); g.rod([-w / 2 + 0.04, h - 0.14, 0], [w / 2 - 0.04, h - 0.14, 0], 0.007, 0.007, 4, false); g.rod([-w / 2 + 0.04, 0.36, 0], [w / 2 - 0.04, 0.36, 0], 0.007, 0.007, 4, false);
    M(g, 'muslin'); curtain(g, -w / 2 + 0.045, w / 2 - 0.045, 0.36, h - 0.14, 0, { folds: 6, amp: 0.014, nv: 3, sway: 0, gather: (v) => 1 - 0.04 * Math.sin(v * PI) });
  });
  // walk the zig-zag
  const pts = []; let x = 0, z = 0; const angs = [];
  for (let i = 0; i < n; i++) { const a = o.angs ? o.angs[i] : (i % 2 ? -fold : fold); angs.push(a); pts.push([x + Math.cos(a) * w / 2, z - Math.sin(a) * w / 2]); x += Math.cos(a) * w; z -= Math.sin(a) * w; }
  const ox = o.raw ? 0 : -x / 2, oz = o.raw ? 0 : -z / 2;
  pts.forEach((p, i) => put(g, leaf, p[0] + ox, 0, p[1] + oz, angs[i]));
  return { len: x, dz: z };
}

/** Dressing trolley. */
export function trolley(g, R) {
  M(g, 'bediron');
  const w = 0.8, d = 0.48;
  for (const i of [-1, 1]) for (const j of [-1, 1]) { g.cyl(i * w / 2, 0.08, j * d / 2, 0.013, 0.013, 0.86, 6, 0); g.in(i * w / 2, 0.045, j * d / 2, [HP, 0, 0], () => g.cyl(0, -0.012, 0, 0.045, 0.045, 0.024, 8, 3)); }
  g.tube(smooth([[w / 2, 0.9, -d / 2], [w / 2 + 0.1, 0.98, -d / 2 + 0.05], [w / 2 + 0.1, 0.98, d / 2 - 0.05], [w / 2, 0.9, d / 2]], 3), 0.012, { seg: 5 });
  M(g, 'enamel'); for (const y of [0.3, 0.88]) { g.bb(0, y, 0, w + 0.02, 0.025, d + 0.02, 0.008); }
  M(g, 'brass'); for (const s of [-1, 1]) { g.rod([-w / 2, 0.94, s * d / 2], [w / 2, 0.94, s * d / 2], 0.007, 0.007, 4, false); g.rod([s * w / 2, 0.94, -d / 2], [s * w / 2, 0.94, d / 2], 0.007, 0.007, 4, false); }
  const y = 0.893;
  for (let i = 0; i < 5; i++) bottle(g, -0.32 + i * 0.1, y, -0.14, i, R.pick(REMEDY), 0.9, { glow: i % 2 === 0, lab: i * 3 });
  bowl(g, 0.2, y, 0.08, 0.12, 'enamel', 1, ['basinw']);
  for (let i = 0; i < 3; i++) bandage(g, -0.28 + i * 0.1, y, 0.1, 1.4 + i * 0.2);
  crock(g, 0.0, y, 0.1, 2, CROCKS[0]);
  folded(g, -0.15, 0.313, 0, 0.36, 0.3, 4, 0.05); crock(g, 0.22, 0.313, -0.05, 1, CROCKS[1], 1.2); crock(g, 0.22, 0.313, 0.12, 0, CROCKS[2]);
}

/** Washstand with marble top and splashback, back at z=0. */
export function washstand(g, w = 1.2, m = 'oak2') {
  const d = 0.55, h = 0.82;
  M(g, m);
  for (const i of [-1, 1]) for (const z of [0.06, d - 0.06]) turned(g, i * (w / 2 - 0.06), 0, z, h - 0.03, 0.03, 2);
  g.bx(-w / 2 + 0.04, h - 0.18, 0.04, w / 2 - 0.04, h - 0.03, d - 0.04, 'Y');
  for (const s of [-1, 1]) drawer(g, s * w / 4.4, h - 0.105, w / 2.4, 0.11, d - 0.04);
  g.bb(0, 0.2, d / 2, w - 0.12, 0.025, d - 0.12, 0.006);
  M(g, 'marble'); g.bmm(-w / 2, h - 0.03, 0.02, w / 2, h, d, 0.01);
  g.prism([[-w / 2, h], [w / 2, h], [w / 2, h + 0.18], ...curve(8, (t) => [lerp(w * 0.3, -w * 0.3, t), h + 0.18 + Math.sin(t * PI) * 0.14]), [-w / 2, h + 0.18]], 0.02, 0.045);
  const n = w > 1.5 ? 2 : 1;
  for (let i = 0; i < n; i++) { const x = n === 1 ? -0.1 : (i - 0.5) * w * 0.5; bowl(g, x, h, 0.3, 0.2, 'china', 1, ['basinw']); ewer(g, x + 0.3, h, 0.2, 2.6, 1); }
  M(g, 'soap', [0.9, 0.85, 0.7]); g.bb(w / 2 - 0.12, h + 0.015, 0.42, 0.08, 0.03, 0.05, 0.012); g.c(1);
  folded(g, -w / 4, 0.213, d / 2, 0.36, 0.3, 3, 0.05, 'towel');
  M(g, 'brass'); g.rod([w / 2 + 0.06, h - 0.08, 0.1], [w / 2 + 0.06, h - 0.08, d - 0.08], 0.01, 0.01, 5); for (const z of [0.12, d - 0.1]) g.rod([w / 2 - 0.04, h - 0.08, z], [w / 2 + 0.06, h - 0.08, z], 0.008, 0.008, 4, false);
  g.in(w / 2 + 0.06, h - 0.08, 0.28, HP, () => hung(g, 0, 0, 0, 0.28, 0.4, 0.3, 'towel2', [0.5, 0.6, 0.75], 0.014));
  return h;
}

/** Wicker-and-wood invalid chair. */
export function wheelchair(g) {
  M(g, 'oak');
  g.bb(0, 0.45, 0, 0.52, 0.05, 0.5, 0.01);
  for (const s of [-1, 1]) {
    g.bar([s * 0.25, 0.3, 0.22], [s * 0.25, 0.68, 0.22], 0.035); g.bar([s * 0.25, 0.42, -0.22], [s * 0.25, 1.05, -0.32], 0.035);
    g.bb(s * 0.27, 0.69, 0.0, 0.05, 0.03, 0.55, 0.01);
    pipe(g, [[s * 0.25, 1.0, -0.31], [s * 0.25, 1.02, -0.45], [s * 0.25, 0.98, -0.52]], 0.016, 5);
    g.bar([s * 0.2, 0.44, 0.22], [s * 0.2, 0.14, 0.5], 0.03);
    g.in(s * 0.33, 0.36, -0.05, [0, 0, HP], () => { M(g, 'iron'); g.torus(0, 0, 0, 0.35, 0.015, 24, 4); M(g, 'oak'); g.torus(0, 0, 0, 0.325, 0.018, 24, 4); g.cyl(0, -0.04, 0, 0.04, 0.04, 0.08, 8, 3); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.rod([0, 0, 0], [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], 0.008, 0.008, 3, false); } });
  }
  g.bb(0, 0.13, 0.52, 0.46, 0.025, 0.2, 0.006);
  g.in(0, 0.1, 0.42, [0, 0, HP], () => { M(g, 'iron'); g.torus(0, 0, 0, 0.09, 0.015, 12, 4); });
  M(g, 'iron'); g.rod([0, 0.1, 0.42], [0, 0.44, 0.2], 0.015, 0.015, 4); g.rod([-0.33, 0.36, -0.05], [0.33, 0.36, -0.05], 0.012, 0.012, 4);
  g.m('wicker').c(1); g.in(0, 0.75, -0.27, [-0.16, 0, 0], () => g.bb(0, 0, 0, 0.48, 0.52, 0.025, 0.01));
  for (const s of [-1, 1]) g.bx(s * 0.26 - 0.01, 0.47, -0.22, s * 0.26 + 0.01, 0.67, 0.2);
  M(g, 'tartan', [0.7, 0.15, 0.12]); g.soft(0, 0.51, 0.02, 0.46, 0.08, 0.46, 0.035, 0.01, 1); g.c(1);
}
export function crutches(g, x, z) {
  g.in(x, 0, z, [-0.2, 0, 0.05], () => {
    for (const o of [0, 0.16]) g.in(o, 0, 0, [0, 0, o ? -0.06 : 0.03], () => {
      M(g, 'oak2'); g.rod([0, 0, 0], [0, 0.5, 0], 0.014, 0.014, 5);
      for (const s of [-1, 1]) pipe(g, [[0, 0.45, 0], [s * 0.05, 0.75, 0], [s * 0.06, 1.3, 0]], 0.012, 5, 2);
      g.rod([-0.055, 0.85, 0], [0.055, 0.85, 0], 0.013, 0.013, 5);
      M(g, 'leather', [0.3, 0.15, 0.08]); g.soft(0, 1.32, 0, 0.2, 0.05, 0.06, 0.02, 0, 1); g.c(1);
    });
  });
}
/** Simple rush-seated ward chair. */
export function wardChair() {
  return memo('wchair', (g) => {
    M(g, 'oak2');
    for (const i of [-1, 1]) { turned(g, i * 0.19, 0, 0.18, 0.44, 0.02, 1, 6); g.rod([i * 0.19, 0, -0.2], [i * 0.18, 0.95, -0.22], 0.018, 0.016, 6); blob(g, i * 0.18, 0.96, -0.22, 0.022); g.rod([i * 0.19, 0.18, -0.2], [i * 0.19, 0.18, 0.18], 0.01, 0.01, 4, false); }
    g.rod([-0.19, 0.22, 0.18], [0.19, 0.22, 0.18], 0.01, 0.01, 4, false);
    for (const y of [0.62, 0.74, 0.87]) g.surf(6, 1, (u, v) => [lerp(-0.18, 0.18, u), y + v * 0.07, -0.215 - Math.sin(u * PI) * 0.03], { twoSided: true, facing: [0, 0, 1] });
    g.m('straw').c(0.8); g.bb(0, 0.44, -0.01, 0.42, 0.04, 0.42, 0.012); g.c(1);
  });
}

/** Slatted supply crate of remedies, straw packed. */
export function supplyCrate(g, x, y, z, yaw, R, o = {}) {
  const w = o.w || 0.6, d = o.d || 0.42, h = o.h || 0.32;
  g.in(x, y, z, yaw, () => {
    M(g, 'oak2', 0.8); g.bx(-w / 2 + 0.02, 0.01, -d / 2 + 0.02, w / 2 - 0.02, 0.03, d / 2 - 0.02);
    for (const i of [-1, 1]) for (const j of [-1, 1]) g.bx(i * (w / 2 - 0.03) - 0.02, 0, j * (d / 2 - 0.03) - 0.02, i * (w / 2 - 0.03) + 0.02, h, j * (d / 2 - 0.03) + 0.02, 'y');
    for (let k = 0; k < 3; k++) {
      const y0 = 0.02 + k * (h / 3), y1 = y0 + h / 3 - 0.025; g.jit(0.25, 0.95);
      for (const s of [-1, 1]) { g.bx(-w / 2, y0, s * d / 2 - 0.008, w / 2, y1, s * d / 2 + 0.008); g.bx(s * w / 2 - 0.008, y0, -d / 2, s * w / 2 + 0.008, y1, d / 2); }
    }
    g.c(1);
    label(g, o.lab ?? R.int(0, 15), 0, h * 0.5, 0.16, 0.12, d / 2 + 0.011);
    if (o.lid) { M(g, 'oak2'); for (let k = 0; k < 3; k++) { g.jit(0.2); g.bx(-w / 2, h, -d / 2 + k * d / 3 + 0.004, w / 2, h + 0.018, -d / 2 + (k + 1) * d / 3 - 0.004); } g.c(1); return; }
    g.m('straw').c(0.75); g.surf(6, 4, (u, v) => [(u - 0.5) * (w - 0.03), h * 0.62 + 0.02 * Math.sin(u * 17 + v * 11), (v - 0.5) * (d - 0.03)], { facing: [0, 1, 0] }); g.c(1);
    const col = o.col || R.pick(REMEDY), k = o.k ?? R.pick([0, 1, 5, 6]), lab = R.int(0, 15);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { if (R() < 0.15) continue; bottle(g, (i - 1.5) * (w - 0.1) / 4, h * 0.5, (j - 0.5) * d * 0.42, k, col, 1.05, { lab, glow: !!o.glow, yaw: R() }); }
  });
}

/** Teaching chart hung between two rollers on the z=0 wall. y = centre. */
export function wallChart(g, name, x, y, w, h, z = 0.03) {
  art(g, name, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z, 'art', 0.9);
  M(g, 'walnut');
  for (const s of [-1, 1]) { g.rod([x - w / 2 - 0.04, y + s * h / 2, z + 0.005], [x + w / 2 + 0.04, y + s * h / 2, z + 0.005], 0.018, 0.018, 6); for (const e of [-1, 1]) blob(g, x + e * (w / 2 + 0.05), y + s * h / 2, z + 0.005, 0.026); }
  g.m('rope').c(0.8); for (const s of [-1, 1]) g.rod([x + s * w * 0.35, y + h / 2, z], [x, y + h / 2 + 0.25, 0.005], 0.004, 0.004, 3, false); g.c(1);
  M(g, 'brass'); knob(g, x, y + h / 2 + 0.25, 0, 0.015);
}

/** Plain oak bench along X. */
export function oakBench(g, len = 1.6, m = 'oak2') {
  M(g, m); g.bb(0, 0.43, 0, len, 0.05, 0.4, 0.012);
  for (const s of [-1, 1]) g.in(s * (len / 2 - 0.2), 0, 0, HP, () => g.prism([[-0.18, 0], [-0.08, 0], [0, 0.08], [0.08, 0], [0.18, 0], [0.14, 0.2], [0.16, 0.41], [-0.16, 0.41], [-0.14, 0.2]], -0.025, 0.025, { bevel: 0.008 }));
  g.bb(0, 0.22, 0, len - 0.3, 0.06, 0.04, 0.008);
}

/** Card-index chest of patient records, back at z=0. */
export function recordsChest(g, w = 0.9, h = 1.2, m = 'oak') {
  const d = 0.5;
  M(g, m); g.bmm(-w / 2 - 0.015, 0, 0, w / 2 + 0.015, 0.1, d + 0.015, 0.01, { skip: 'y' });
  g.bx(-w / 2, 0.1, 0, w / 2, h - 0.04, d, 'yY');
  g.bmm(-w / 2 - 0.03, h - 0.04, -0.02, w / 2 + 0.03, h, d + 0.03, 0.012);
  const nc = Math.max(2, Math.round(w / 0.22)), nr = Math.max(2, Math.round((h - 0.16) / 0.17)), cw = (w - 0.06) / nc, ch = (h - 0.18) / nr;
  for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
    const cx = -w / 2 + 0.03 + (i + 0.5) * cw, cy = 0.12 + (j + 0.5) * ch;
    M(g, m); g.jit(0.2); g.bb(cx, cy, d + 0.01, cw - 0.015, ch - 0.015, 0.02, 0.005);
    M(g, 'brass'); g.bx(cx - 0.04, cy + 0.005, d + 0.02, cx + 0.04, cy + 0.05, d + 0.024, 'z'); g.bx(cx - 0.03, cy - 0.04, d + 0.02, cx + 0.03, cy - 0.025, d + 0.035, 'z');
    g.m('parchment').c(0.75); g.vrect(cx - 0.032, cy + 0.012, cx + 0.032, cy + 0.043, d + 0.026);
  }
  g.c(1);
  return h;
}
