import { oakBench, recordsChest, supplyCrate, wallChart } from './ward.js';
// The matron's office: walls of remedies around a well-ordered desk.
import { candle, candles, beamCeiling } from '../../lib.js';
import { M, mat, PI, HP, TAU, lerp, clamp, curve, smooth, qbez, memo, put, latheZ, ringZ, ringX, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, drawer, frame, mouldBox, rosette, scroll, opening, shift, archPts, topAt, light, flameAt, CANDLE, rng, art, artH, artDisc, framed, rug, curtain, swag, pillow, cover, folded, hung, label, cue, follow, sides, glaze, winLight, sealWindows, candleGroup, setSprite } from './common.js';
import { bottle, crock, remedyRow, REMEDY, CROCKS, BOOKS, book, bookStack, openBook, sheet, papers, scrollRoll, inkwell, cup, teapot, plate, bell, scales, mortar, hourglass, flowers, herbs, potted, tableLamp, deskLamp, lantern, basket, sideTable, tableG, stoolG, longcase, mantelClock, fireIrons, logBasket, coalScuttle, ewer, bowl, tray, bandage, chocolate, hangingRobe, tumbler } from './props.js';
import { hearth, panelling, bookcase, remedyCabinet, glazedDoor, spines, wallSconce, brassChandelier, hangLamp } from './fittings.js';
import { washstand, wardChair, screen, trolley, crutches } from './ward.js';

export function preMatron(W) { sealWindows(W, 'matron_office', (w) => { w.width = 2.4; w.height = 3.3; w.sill = 1.05; }); }

/** Pedestal desk; the sitter is at -z. */
export function pedestalDesk(g, w = 1.8, d = 0.9, h = 0.78, m = 'walnut', top = 'leather') {
  M(g, m);
  const pw = 0.48;
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 - pw / 2 - 0.04);
    g.bmm(cx - pw / 2 - 0.015, 0, -d / 2 + 0.03, cx + pw / 2 + 0.015, 0.08, d / 2 - 0.03, 0.012, { skip: 'y' });
    g.bmm(cx - pw / 2, 0.08, -d / 2 + 0.05, cx + pw / 2, h - 0.04, d / 2 - 0.05, 0.01);
    panel(g, cx, 0.4, pw - 0.06, 0.56, d / 2 - 0.05);
    g.in(cx + s * pw / 2, 0, 0, s * HP, () => panel(g, 0, 0.4, d - 0.18, 0.56, 0));
    g.in(cx, 0, -d / 2 + 0.05, PI, () => { for (let i = 0; i < 3; i++) drawer(g, 0, 0.2 + i * 0.2, pw - 0.06, 0.18, 0); });
  }
  const kw = w - 2 * pw - 0.08;
  g.bx(-kw / 2, 0.25, d / 2 - 0.12, kw / 2, h - 0.04, d / 2 - 0.08); panel(g, 0, 0.48, kw - 0.08, 0.4, d / 2 - 0.08);
  g.bx(-kw / 2, h - 0.16, -d / 2 + 0.05, kw / 2, h - 0.04, d / 2 - 0.1, 'Y');
  g.in(0, 0, -d / 2 + 0.05, PI, () => drawer(g, 0, h - 0.1, kw - 0.06, 0.09, 0));
  g.bmm(-w / 2, h - 0.045, -d / 2, w / 2, h, d / 2, 0.015);
  M(g, top, top === 'leather' ? [0.1, 0.22, 0.14] : 1); g.hrect(-w / 2 + 0.07, -d / 2 + 0.07, w / 2 - 0.07, d / 2 - 0.07, h + 0.002);
  M(g, 'gilt', 0.7); for (const s of [-1, 1]) { g.hrect(-w / 2 + 0.09, s * (d / 2 - 0.09) - 0.004, w / 2 - 0.09, s * (d / 2 - 0.09) + 0.004, h + 0.003); g.hrect(s * (w / 2 - 0.09) - 0.004, -d / 2 + 0.09, s * (w / 2 - 0.09) + 0.004, d / 2 - 0.09, h + 0.003); }
  g.c(1);
  return h;
}

/** Teaching skeleton on a stand. */
function skeleton(g) {
  M(g, 'walnut'); g.bcyl(0, 0, 0, 0.25, 0.05, 0.015, 16);
  M(g, 'brass'); g.rod([0, 0.05, -0.15], [0, 1.95, -0.15], 0.012, 0.012, 6); pipe(g, [[0, 1.95, -0.15], [0, 2.0, -0.05], [0, 1.9, 0]], 0.01, 5); g.rod([0, 1.9, 0], [0, 1.8, 0], 0.004, 0.004, 3, false);
  M(g, 'bone');
  const B = (a, b, r = 0.014) => { g.rod(a, b, r, r * 0.85, 5, false); blob(g, a[0], a[1], a[2], r * 1.5, 1, 1, 1, 5); blob(g, b[0], b[1], b[2], r * 1.4, 1, 1, 1, 5); };
  // skull
  g.ball(0, 1.71, -0.01, 0.085, 12, 1, 0.88, 1.08); g.soft(0, 1.64, 0.04, 0.1, 0.08, 0.09, 0.03, 0, 1); g.tube(curve(6, (t) => { const a = (t - 0.5) * 2.6; return [Math.sin(a) * 0.055, 1.585 + Math.abs(t - 0.5) * 0.04, 0.02 + Math.cos(a) * 0.065]; }), 0.012, { seg: 4 });
  g.m('black'); for (const s of [-1, 1]) blob(g, s * 0.03, 1.685, 0.075, 0.02, 1, 1, 0.5); blob(g, 0, 1.65, 0.088, 0.01, 1.4, 1, 0.5);
  M(g, 'bone');
  for (let i = 0; i < 16; i++) { const y = 1.58 - i * 0.037; blob(g, 0, y, -0.05 - Math.sin(i * 0.4) * 0.015, 0.022, 0.7, 1.1, 1, 5); }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const y = 1.47 - i * 0.035, w = 0.09 + Math.sin((i / 8) * 2.6 + 0.3) * 0.06; g.tube(curve(7, (t) => { const a = t * (i > 5 ? 2.2 : 2.9); return [s * Math.sin(a) * w, y - t * 0.07, -0.05 + (1 - Math.cos(a)) * 0.075]; }), 0.008, { seg: 3 }); }
  g.bb(0, 1.33, 0.1, 0.035, 0.16, 0.015, 0.005);
  for (const s of [-1, 1]) {
    B([s * 0.02, 1.49, 0.06], [s * 0.18, 1.5, -0.01], 0.01);
    blob(g, s * 0.1, 1.42, -0.08, 0.06, 1.2, 0.9, 0.25);
    B([s * 0.2, 1.47, -0.01], [s * 0.23, 1.18, -0.02], 0.016); B([s * 0.23, 1.16, -0.02], [s * 0.25, 0.92, 0.04], 0.01); B([s * 0.245, 1.16, 0.0], [s * 0.265, 0.92, 0.06], 0.008);
    for (let k = 0; k < 4; k++) g.rod([s * 0.255, 0.91, 0.03 + k * 0.012], [s * 0.26, 0.78 + Math.abs(k - 1.5) * 0.015, 0.04 + k * 0.018], 0.005, 0.004, 3, false);
    g.in(s * 0.08, 1.02, -0.02, [0.2, s * 0.5, s * 0.3], () => blob(g, 0, 0, 0, 0.08, 0.9, 1, 0.35, 8));
    g.tube(curve(5, (t) => [s * (0.1 - t * 0.1), 0.98 - Math.sin(t * 2) * 0.07, t * 0.07]), 0.013, { seg: 4 });
    B([s * 0.1, 0.96, 0], [s * 0.1, 0.55, 0.02], 0.02); B([s * 0.1, 0.52, 0.02], [s * 0.1, 0.14, 0], 0.017); B([s * 0.13, 0.5, 0.01], [s * 0.125, 0.15, -0.01], 0.008);
    g.soft(s * 0.1, 0.1, 0.06, 0.07, 0.04, 0.2, 0.015, 0, 1);
  }
}

/** Examination couch along X. */
function couch(g) {
  M(g, 'oak');
  for (const i of [-1, 1]) for (const j of [-1, 1]) turned(g, i * 0.85, 0, j * 0.28, 0.62, 0.03, 2);
  g.bb(0, 0.6, 0, 1.85, 0.08, 0.66, 0.012); g.bb(0, 0.2, 0, 1.7, 0.03, 0.04, 0.005);
  M(g, 'leather', [0.16, 0.26, 0.2]); g.soft(0.25, 0.69, 0, 1.35, 0.1, 0.64, 0.04, 0.01, 2);
  g.in(-0.42, 0.66, 0, [0, 0, -0.5], () => { g.soft(-0.3, 0.03, 0, 0.62, 0.1, 0.64, 0.04, 0.01, 2); M(g, 'oak'); g.bb(-0.3, -0.03, 0, 0.62, 0.03, 0.64, 0.01); });
  M(g, 'oak'); for (const j of [-1, 1]) g.bar([-0.8, 0.62, j * 0.25], [-0.75, 0.82, j * 0.25], 0.03);
  M(g, 'linen'); g.in(0.25, 0, 0, 0, () => g.in(0, 0, 0, HP, () => cover(g, 0.33, -0.6, 0.68, 0.745, { drop: 0.15, foot: 0.2, nu: 14, nv: 10, amp: 0.006 })));
  g.in(-0.68, 0.92, 0, [0, 0, -0.5], () => pillow(g, 0, 0, 0, 0.36, 0.12, 0.5));
  M(g, 'blanket', [0.5, 0.56, 0.48]); g.soft(0.7, 0.8, 0, 0.36, 0.08, 0.56, 0.035, 0.005, 1); g.c(1);
}

const FRIEZE = 4.05, TOPB = 5.0;

/** Moulded beam ceiling on carved corbels. */
function ceiling(R, g) {
  const { x0, x1, z0, z1, h } = R;
  M(g, 'lime', 0.9); g.ao(0.8); g.hrect(x0, z0, x1, z1, h, false); g.ao(1); g.c(1);
  const xs = [-5.35, -0.65], zs = [-1.5, 1.9];
  M(g, 'oak');
  for (const x of xs) {
    g.bmm(x - 0.14, h - 0.36, z0, x + 0.14, h, z1, 0.03); g.bx(x - 0.08, h - 0.4, z0, x + 0.08, h - 0.36, z1, 'Y');
    for (const [z, yaw] of [[z0, 0], [z1, PI]]) g.in(x, h - 0.4, z, yaw, () => {
      g.in(0, 0, 0, -HP, () => g.prism([[0, -0.55], [0.08, -0.55], [0.1, -0.42], [0.2, -0.34], [0.24, -0.2], [0.4, -0.1], [0.42, 0], [0, 0]], -0.11, 0.11, { bevel: 0.015 }));
      pendant(g, 0, -0.55, 0.05, 0.035, 6);
    });
  }
  for (const z of zs) { g.bmm(x0, h - 0.3, z - 0.12, x1, h, z + 0.12, 0.025); }
  M(g, 'oak2');
  for (let x = x0 + 0.55; x < x1 - 0.3; x += 0.62) { if (xs.some((b) => Math.abs(b - x) < 0.3)) continue; g.jit(0.2, 0.9); g.bx(x - 0.05, h - 0.13, z0, x + 0.05, h, z1, 'YzZ'); }
  M(g, 'gilt', 0.75); for (const x of xs) for (const z of zs) pendant(g, x, h - 0.4, z, 0.06, 8);
}

function shellDress(R, Sd, g) {
  ceiling(R, g);
  for (const S of Sd.list) S.g(g, 0, () => {
    for (const [a, b] of S.spans(0, 1.2, 0.28)) panelling(g, a, b, 0, 1.15, { mat: 'paints', pitch: 0.55 });
    // picture rail, panelled frieze and a deep cornice
    for (const [a, b] of S.spans(FRIEZE, TOPB, 0.35)) {
      M(g, 'oak'); g.mould(a, b, FRIEZE - 0.06, 'string', 0.05, 0.08);
      M(g, 'lime', 0.92); g.vrect(a, FRIEZE, b, TOPB, 0.008);
      const n = Math.max(1, Math.round((b - a) / 1.3)), w = (b - a) / n;
      for (let i = 0; i < n; i++) {
        const cx = a + (i + 0.5) * w;
        M(g, 'sage'); g.vrect(cx - w / 2 + 0.14, FRIEZE + 0.2, cx + w / 2 - 0.14, TOPB - 0.16, 0.012);
        M(g, 'lime'); frame(g, cx - w / 2 + 0.14, FRIEZE + 0.2, cx + w / 2 - 0.14, TOPB - 0.16, 0.04, 0.025, 0.008);
        if (w > 0.8) { M(g, 'lime', 0.95); rosette(g, cx, (FRIEZE + TOPB) / 2 + 0.02, 0.012, 0.11, 8); }
      }
    }
    M(g, 'lime'); g.mould(S.lo, S.hi, TOPB, 'cornice', 0.22, 0.4, 0, false);
    M(g, 'oak'); g.bx(S.lo, TOPB - 0.05, 0, S.hi, TOPB, 0.04, 'z');
  });
}

/** Wall-hung glazed cupboard, bottom at y. */
function wallCupboard(g, x0, x1, y0, y1, q, m = 'paints') {
  const d = 0.3;
  M(g, m, 0.7); g.ao(0.7); g.vrect(x0, y0, x1, y1, 0.02); g.ao(1); M(g, m);
  for (const x of [x0, x1 - 0.04]) g.bx(x, y0, 0, x + 0.04, y1, d, 'z');
  const n = Math.max(1, Math.round((y1 - y0) / 0.38)), sh = (y1 - y0) / n;
  for (let j = 0; j <= n; j++) g.bx(x0, y0 + j * sh - 0.03, 0, x1, y0 + j * sh, d, 'z');
  mouldBox(g, x0, 0, x1, d, y1, 'cornice', 0.07, 0.12, false); g.bx(x0, y1, 0, x1, y1 + 0.12, d, 'z');
  for (const x of [x0 + 0.1, x1 - 0.1]) g.in(x, y0 - 0.03, 0, -HP, () => g.prism([[0, -0.25], [0.04, -0.25], [0.1, -0.12], [0.24, -0.04], [0.26, 0], [0, 0]], -0.02, 0.02));
  for (let j = 0; j < n; j++) remedyRow(g, x0 + 0.06, x1 - 0.06, y0 + j * sh, d * 0.6, sh - 0.04, q, { glow: 0.3, dens: 0.95 });
  const nd = Math.max(1, Math.round((x1 - x0) / 0.55)), dw = (x1 - x0) / nd;
  for (let k = 0; k < nd; k++) glazedDoor(g, x0 + k * dw, x0 + (k + 1) * dw, y0, y1 - 0.03, d + 0.01, m, k % 2 ? -1 : 1, false);
}

function build(R) {
  const Sd = sides(R), win = R.windows[0];
  const wx = win ? win.x : -3;
  const STAFF = { staff: true };

  R.geo((g) => {
    shellDress(R, Sd, g);
    rug(g, wx, 2.3, 4.6, 3.6, 0, 'rug4');
    rug(g, 0.2, -0.9, 3.4, 2.8, HP, 'rug');
    rug(g, 0, -3.7, 1.6, 1.0, 0, 'rug3');
  });

  // ---- window with seat-height sill, herbs and curtains
  if (win) {
    glaze(R, win, 'leaded', { fn: (g, I) => {
      const iw = I.w * 0.9, ih = I.h * 0.97, z = -I.depth + 0.08, P = I.inner;
      M(g, 'htrim');
      for (const x of [-iw / 6, iw / 6]) { const t = topAt(P, x); g.bb(x, t / 2, z, 0.09, t, 0.14, 0.02); }
      g.bb(0, ih * 0.55, z, iw, 0.09, 0.14, 0.02);
      for (let i = -1; i <= 1; i++) g.sweep(shift(archPts('tudor', iw / 3, 0.5, 4, { sill: false }), i * iw / 3, ih * 0.55 - 0.36).map((p) => [p[0], p[1], z]), [[-0.05, -0.03], [0.05, -0.03], [0.05, 0.03], [-0.05, 0.03]], { closed: true, side: [0, 0, 1] });
      artDisc(g, 'rose', 0, ih * 0.76, -I.depth + 0.03, 0.26, 'art_glass2'); M(g, 'iron'); ringZ(g, 0, ih * 0.76, -I.depth + 0.04, 0.26, 0.015, 20, 4);
      M(g, 'htrim'); g.archMould(I.pts, 'archivolt', 0.2, 0.1);
      g.bmm(-I.w / 2 - 0.25, -0.1, -0.1, I.w / 2 + 0.25, 0.02, 0.28, 0.02);
      const q = rng('sill');
      for (let i = 0; i < 5; i++) potted(g, -0.9 + i * 0.45, 0.02, 0.02 + (i % 2) * 0.08, 0.42 + q() * 0.12, q, { k: i % 2 ? 2 : 0 });
    } });
    winLight(R, win, { day: 30, r: 11, d: 1.3, moon: 14, mr: 10, shaft: 0.4, run: 5, gobo: [1.2, 5], goboO: { n: 3, a: 0.7, y: 0.02 } });
    R.onWall(win, () => R.geo((g) => {
      const hw = win.w / 2 + 0.25, top = win.top + 0.3;
      M(g, 'brass'); g.rod([-hw - 0.5, top, 0.3], [hw + 0.5, top, 0.3], 0.02, 0.02, 6); for (const s of [-1, 1]) { blob(g, s * (hw + 0.53), top, 0.3, 0.045, 1, 1, 1, 8); g.rod([s * (hw + 0.3), top, 0], [s * (hw + 0.3), top, 0.3], 0.012, 0.012, 4, false); }
      M(g, 'wool', [0.2, 0.3, 0.23]);
      for (const s of [-1, 1]) { const a = s < 0 ? -hw - 0.45 : hw - 0.3; curtain(g, a, a + 0.75, 0.03, top, 0.3, { amp: 0.06, anchor: s < 0 ? 0 : 1, gather: (v) => 0.5 + 0.5 * Math.min(1, Math.abs(v - 0.3) * 2.4), sway: 0.15 }); }
      swag(g, -hw - 0.45, hw + 0.45, top + 0.05, 0.4, 0.35, 3); g.c(1);
      M(g, 'fringe'); for (const s of [-1, 1]) g.torus(s * (hw + 0.26), 0.03 + 0.3 * top, 0.3, 0.2, 0.015, 12, 4);
    }));
  }

  // ---- desk
  R.at(wx, 0, 2.75, PI, () => {
    R.solid(0, 0, 1.9, 0.95, 0.8);
    R.geo((g, q) => {
      const y = pedestalDesk(g, 1.9, 0.95, 0.78, 'walnut') + 0.003;
      g.in(0, y, 0, PI, () => { // now +z faces the sitter
        openBook(g, -0.02, 0, 0.14, 0.05, 1.2, BOOKS[0]);
        papers(g, -0.5, 0, 0.16, 5, q, 0.2); inkwell(g, 0.32, 0, -0.02, 2.5);
        // letter rack
        M(g, 'walnut'); g.in(-0.05, 0, -0.33, 0, () => { g.bb(0, 0.01, 0, 0.4, 0.02, 0.14, 0.005); for (let i = 0; i < 4; i++) { g.bx(-0.2 + i * 0.13, 0, -0.07, -0.19 + i * 0.13, 0.14, 0.07); if (i < 3) { g.m('parchment').c(0.8); for (let k = 0; k < 3; k++) g.bx(-0.17 + i * 0.13 + k * 0.03, 0.02, -0.06, -0.16 + i * 0.13 + k * 0.03, 0.12 + q() * 0.08, 0.06); M(g, 'walnut'); } } });
        const t = bookStack(g, 0.72, 0, -0.24, 4, q); hourglass(g, 0.72, t, -0.24);
        tray(g, -0.64, 0, -0.25, 0.36, 0.24, 0.1, 'pewter');
        for (let i = 0; i < 4; i++) bottle(g, -0.76 + i * 0.085, 0.01, -0.27 + (i % 2) * 0.06, [0, 3, 1, 5][i], REMEDY[i * 2 % 8], 0.85, { glow: i % 2, lab: i + 1 });
        cup(g, 0.42, 0, 0.28, 1); chocolate(g, 0.45, 0, 0.08, 1.2);
        deskLamp(g, 0.4, 0, -0.32, -0.3);
        // spectacles
        M(g, 'brass'); g.in(0.03, 0.045, 0.16, 0.3, () => { for (const s of [-1, 1]) g.torus(s * 0.035, 0, 0, 0.025, 0.003, 10, 3); });
      });
    });
    light(R, -0.4, 1.3, 0.15, 5, 5.5);
    R.prop('civic_ch_library', 0, 0, -0.85, 0.08, { tint: [0.1, 0.2, 0.13], seatOpts: STAFF }); R.shadow(0, -0.85, 0.5, 0.5, 0.35, 0.08, 0.012);
    candle(R, 0.33, 0.783, 0.1, { light: false });
    R.movable('tome', -0.74, 0.783, -0.2, 0.2, { tint: BOOKS[1], s: 0.7 });
    for (const s of [-1, 1]) { const x = s * 0.52, yaw = PI + s * 0.25; R.prop('civic_ch_splat', x, 0, 1.05, yaw, { tint: [0.14, 0.22, 0.16] }); R.shadow(x, 1.05, 0.48, 0.48, 0.35, yaw, 0.012); }
  });
  // records chest and a fern flanking the desk
  R.at(wx - 1.75, 0, 3.75, HP + 0.6, () => {
    R.solid(0, 0, 0.9, 0.52, 1.1);
    R.geo((g, q) => g.in(0, 0, -0.25, 0, () => { const y = recordsChest(g, 0.9, 1.1, 'walnut'); bookStack(g, -0.22, y, 0.25, 4, q); flowers(g, 0.2, y, 0.25, q, { s: 1.1 }); }));
  });
  R.geo((g, q) => { potted(g, wx + 1.55, 0, 3.9, 1.25, q, { k: 0, pot: 'glaze', pc: [0.55, 0.62, 0.72] }); });
  R.post(wx + 1.55, 3.9, 0.3, 0.8);

  // ---- west wall: the great remedy press
  Sd.w.at(-0.1, () => {
    const H = 3.45;
    R.solid(0, 0.3, 7.3, 0.6, 3.6);
    R.geo((g, q) => {
      for (let i = 0; i < 3; i++) {
        const x0 = -3.6 + i * 2.4 + 0.06, x1 = x0 + 2.28;
        remedyCabinet(g, x0, x1, H, q, { mat: 'oak', bay: 1.1, dcols: 3, drawers: 5, glazed: i !== 1, gothic: true, shelf: 0.36, row: { glow: 0.3, dens: 0.92 } });
        if (i !== 1) for (let k = 0; k < 5; k++) crock(g, x0 + 0.25 + k * 0.45, H + 0.17, 0.2, k % 2, CROCKS[(k + i) % 5], 1.5 + (k % 2) * 0.3);
      }
      M(g, 'oak'); for (const x of [-3.6, -1.2, 1.2, 3.6]) { g.bmm(x - 0.07, 0, 0, x + 0.07, H + 0.25, 0.5, 0.015, { skip: 'y' }); field(g, x - 0.04, 1.1, x + 0.04, H - 0.1, 0.5, 0.02, 0.012); finial(g, x, H + 0.25, 0.42, 0.05); }
      // pediment over the middle bay
      g.in(0, H - 3.0, 0, 0, () => {
        g.prism([[-1.15, 3.17], [1.15, 3.17], [0, 3.8]], 0.3, 0.38, { bevel: 0.02 });
        for (const s of [-1, 1]) g.bar([s * 1.2, 3.16, 0.4], [0, 3.82, 0.4], 0.07, 0.1, 0.01, [0, 0, 1]);
        artDisc(g, 'dial', 0, 3.42, 0.385, 0.18); M(g, 'gilt'); ringZ(g, 0, 3.42, 0.39, 0.185, 0.02, 20, 4);
        M(g, 'ink'); g.bar([0, 3.42, 0.395], [0.05, 3.55, 0.395], 0.012, 0.004, 0); g.bar([0, 3.42, 0.395], [-0.09, 3.39, 0.395], 0.014, 0.004, 0);
      });
      // rolling ladder rail
      M(g, 'brass'); g.rod([-3.5, 3.1, 0.56], [3.5, 3.1, 0.56], 0.015, 0.015, 6); for (const x of [-3.4, -1.2, 1.2, 3.4]) g.rod([x, 3.1, 0.36], [x, 3.1, 0.56], 0.012, 0.012, 4, false);
    });
    // sliding ladder
    const c = cue(R, 0, 1.5, 0.8);
    R.mover(-2.4, 0, 0.9, 0, (g) => g.in(0, 0, -0.9, 0, () => {
      M(g, 'oak2'); for (const s of [-1, 1]) g.bar([s * 0.22, 0.05, 1.2], [s * 0.22, 3.2, 0.58], 0.04, 0.07, 0.008);
      for (let i = 1; i < 11; i++) { const t = i / 11; g.bb(0, 0.05 + t * 3.15, lerp(1.2, 0.58, t), 0.44, 0.025, 0.09, 0.006); }
      M(g, 'brass'); for (const s of [-1, 1]) { ringX(g, s * 0.22, 0.05, 1.2, 0.04, 0.012, 10, 4); pipe(g, [[s * 0.22, 3.15, 0.6], [s * 0.22, 3.17, 0.54], [s * 0.22, 3.09, 0.54]], 0.012, 4, 2); }
    }), (t, dt, m) => ({ x: follow(m, m.state.k || 0, dt, 0.5) * 4.8 }), { id: 'ladder', pad: 6, useY: 1.3, r: 0.8, prompt: '推动梯子 Slide the ladder', use: (m) => { m.state.k = m.state.k ? 0 : 1; c.sound('creak', 0.5); } });
    light(R, -2.2, 2.8, 1.8, 9, 7.5); light(R, 2.2, 2.8, 1.8, 9, 7.5);
    R.spawn(0.4, 1.6, PI);
  });

  // ---- north wall: dispensary counter under a fitted dresser
  Sd.n.at(-3.9, () => {
    R.solid(0, 0.33, 4.4, 0.66, 1.0);
    R.geo((g, q) => {
      bookcase(g, -2.2, 2.2, 0.95, { mat: 'paints', topMat: 'marble', d: 0.52, base: 0.95, drawers: 3, dcols: 2, labels: true, bay: 1.1 });
      const y = 0.95;
      // fitted dresser back
      const a = -2.2, b = 1.0, top = 3.3;
      M(g, 'paints', 0.75); g.ao(0.75); g.vrect(a, y, b, top, 0.02); g.ao(1);
      M(g, 'marble2'); g.bx(a, y, 0.02, 2.2, y + 0.3, 0.04, 'zy');
      M(g, 'paints'); for (const x of [a + 0.03, -0.6, b - 0.03]) g.bmm(x - 0.03, y, 0, x + 0.03, top, 0.3, 0.008);
      for (let j = 0; j < 5; j++) {
        const sy = 1.5 + j * 0.45; M(g, 'paints'); g.bx(a, sy - 0.035, 0.02, b, sy, 0.3, 'z');
        if (j === 4) continue;
        for (const [xa, xb] of [[a + 0.07, -0.64], [-0.56, b - 0.07]]) {
          if (j === 3) for (let k = 0; k < 5; k++) crock(g, lerp(xa, xb, (k + 0.5) / 5), sy, 0.16, k % 2, CROCKS[(k + (xa > -1 ? 2 : 0)) % 5], 1.3);
          else remedyRow(g, xa, xb, sy, 0.17, 0.4, q, { glow: 0.35, dens: 0.95 });
        }
      }
      M(g, 'paints'); mouldBox(g, a, 0, b, 0.3, top, 'cornice', 0.08, 0.14, false); g.bx(a, top, 0, b, top + 0.14, 0.3, 'z');
      // utensils and a high shelf over the cauldron
      M(g, 'htrim2'); g.bx(b, y + 0.3, 0.02, 2.2, 1.75, 0.04, 'zy');
      M(g, 'iron'); g.rod([1.15, 2.05, 0.08], [2.1, 2.05, 0.08], 0.01, 0.01, 4); for (const x of [1.2, 2.05]) g.rod([x, 2.05, 0], [x, 2.05, 0.08], 0.008, 0.008, 4, false);
      for (let i = 0; i < 5; i++) { const x = 1.25 + i * 0.19; M(g, i % 2 ? 'copper' : 'pewter'); g.rod([x, 2.05, 0.09], [x, 1.84, 0.09], 0.007, 0.007, 4, false); latheZ(g, x, 1.8, 0.07, [[0, 0], [0.04, 0.015], [0.05, 0.04]], { seg: 10 }); }
      wallCupboard(g, 1.1, 2.15, 2.5, 3.3, q);
      scales(g, -1.55, y, 0.3, 0.15); mortar(g, -1.05, y, 0.28); mortar(g, -0.88, y, 0.2);
      bowl(g, -0.45, y, 0.3, 0.16, 'copper', 1, ['herb', [0.3, 0.4, 0.15]]);
      for (let i = 0; i < 6; i++) bottle(g, -0.12 + (i % 3) * 0.09, y, 0.2 + Math.floor(i / 3) * 0.1, 3, REMEDY[1], 1.1, { glow: true, lab: 2 });
      openBook(g, 0.62, y, 0.4, -0.15, 1, BOOKS[6]);
      for (let i = 0; i < 2; i++) bottle(g, -2.02 + i * 0.02, y, 0.18 + i * 0.24, 1, REMEDY[3 + i * 2], 1.5, { glow: true });
    });
    R.breakable('civic_flask', -0.75, 0.95, 0.52, 0, { tint: REMEDY[5] }); R.breakable('civic_remedy', 0.22, 0.95, 0.5, 0, { tint: REMEDY[0] }); R.breakable('civic_crock', -1.25, 0.95, 0.52, 0, { tint: CROCKS[1] });
    // self-stirring cauldron: the signature piece
    const st = R.state('stir', { k: 0.25 }), c = cue(R, 1.6, 1.3, 0.35);
    R.geo((g) => {
      g.in(1.6, 0.95, 0.35, 0, () => {
        M(g, 'iron'); g.lathe([[0.16, 0], [0.17, 0.02], [0.12, 0.05], [0.1, 0.12], [0.16, 0.14]], { seg: 12 });
        M(g, 'coals'); g.disc(0, 0.145, 0, 0.14, 12);
        M(g, 'pewter'); g.lathe([[0, 0.17], [0.12, 0.18], [0.22, 0.28], [0.23, 0.38], [0.19, 0.48], [0.21, 0.51], [0.195, 0.515], [0.18, 0.47], [0.2, 0.4]], { seg: 18, smooth: true });
        for (const s of [-1, 1]) ringZ(g, s * 0.235, 0.44, 0, 0.035, 0.008, 10, 4);
        M(g, 'brew', [0.35, 0.75, 0.55]); g.disc(0, 0.44, 0, 0.2, 18);
      });
    });
    R.mover(1.6, 1.39, 0.35, 0, (g) => { M(g, 'oak2'); g.in(0.09, 0, 0, [0, 0, -0.35], () => { g.rod([0, -0.1, 0], [0, 0.42, 0], 0.012, 0.01, 6); blob(g, 0, -0.08, 0, 0.035, 1.4, 1, 0.4); blob(g, 0, 0.43, 0, 0.016); }); },
      (t, dt, m) => { m.a = (m.a || 0) + dt * (1.5 + st.k * 9); st.k = Math.max(0.15, st.k - dt * 0.12); return { ry: m.a, y: Math.sin(t * 3) * 0.01 }; },
      { id: 'stir', useY: 0.2, r: 0.5, prompt: '搅拌生骨灵 Stir the Skele-Gro', use: () => { st.k = 1; c.sound('bubbles', 0.6); c.burst('magic', [0.4, 0.9, 0.6], 0.7); c.puff([0.6, 0.9, 0.7], 10, 0.6); c.toast('生骨灵熬好了。长骨头可是件苦差事', 'Skele-Gro is ready. Regrowing bones is nasty business'); } });
    R.sprite('wisp', 1.6, 1.42, 0.35, 0.22, 0.6, { color: [0.4, 0.9, 0.6], i: 0.3, a: 0.6, always: true });
    R.sprite('fire', 1.6, 1.08, 0.35, 0.12, 0.12, { i: 0.6, always: true });
    R.light(1.6, 1.7, 1.1, { i: 1.6, r: 4, color: [0.45, 0.9, 0.65], mode: 'always', flicker: 0.15, vol: 0.1 });
    light(R, -0.6, 2.9, 1.5, 8, 6.5);
    R.spawn(-0.6, 1.3, PI);
  });
  // deliveries stacked in the corner
  R.geo((g, q) => { supplyCrate(g, -6.75, 0, -4.45, 0.1, q, { lid: true }); supplyCrate(g, -6.72, 0.34, -4.45, -0.15, q, { k: 5, col: REMEDY[2] }); });
  R.solid(-6.75, -4.45, 0.65, 0.5, 0.7);

  // ---- east of the door: notice board over a waiting bench
  Sd.n.at(2.1, () => {
    R.solid(0, 0.3, 1.4, 0.42, 0.46);
    R.geo((g, q) => {
      framed(g, 'notice', 0, 1.85, 1.2, { frame: 'oak', z: 0.0 });
      framed(g, 'sign', 0, 3.1, 0.8, { frame: 'oak' });
      g.in(0, 0, 0.3, 0, () => { oakBench(g, 1.4, 'oak'); folded(g, 0.4, 0.455, 0, 0.36, 0.3, 3, 0.05, 'blanket', [0.45, 0.52, 0.6], q); });
    });
    R.seat(-0.3, 0.3, 0, 'bench', { height: 0.46 });
  });
  Sd.e.at(-3.6, () => {
    R.geo((g) => { M(g, 'oak'); g.bb(0, 1.9, 0.03, 1.4, 0.12, 0.04, 0.01); M(g, 'brass'); for (const x of [-0.5, 0, 0.5]) g.rod([x, 1.9, 0.04], [x, 1.95, 0.14], 0.012, 0.012, 5); hangingRobe(g, -0.5, 1.95, 0.06, [0.36, 0.08, 0.08], 1.3); hangingRobe(g, 0.02, 1.95, 0.08, [0.95, 0.95, 0.92], 1.1, 'linen'); hangingRobe(g, 0.5, 1.95, 0.06, [0.18, 0.24, 0.32], 1.2); framed(g, 'still', 0, 3.0, 0.9); });
  });

  // ---- east wall: hearth
  Sd.e.at(-0.9, () => {
    const F = hearth(R, { w: 2.3, h: 1.45, d: 0.55, mat: 'htrim2', slab: 'hflags', breastMat: 'sage', top: R.h, light: 16, r: 9, out: 1.1, over: (g, bw, y, bd) => {
      g.in(0, 0, bd, 0, () => { framed(g, 'land1', 0, y + 1.15, 1.5); M(g, 'lime'); frame(g, -bw + 0.2, FRIEZE + 0.2, bw - 0.2, TOPB - 0.16, 0.04, 0.025, 0); rosette(g, 0, (FRIEZE + TOPB) / 2 + 0.02, 0, 0.15, 8); });
      M(g, 'oak'); mouldBox(g, -bw, 0, bw, bd, FRIEZE - 0.06, 'string', 0.05, 0.08, false);
      M(g, 'lime'); mouldBox(g, -bw, 0, bw, bd, TOPB, 'cornice', 0.2, 0.4, false); g.bx(-bw, TOPB, 0, bw, R.h, bd, 'zy');
    } });
    R.geo((g, q) => { mantelClock(g, 0, F.y, F.z, 1.3); crock(g, -0.5, F.y, F.z, 0, CROCKS[1], 1.4); crock(g, 0.5, F.y, F.z, 0, CROCKS[1], 1.4); fireIrons(g, 1.45, 0.35); coalScuttle(g, -1.45, 0.4); });
    for (const s of [-1, 1]) candle(R, s * 0.9, F.y, F.z, { light: false });
    R.prop('kettle', 0.75, 0.05, 0.85, 0.6);
    R.prop('civic_wing', -1.15, 0, 2.5, Math.atan2(1.15, -1.7), { tint: [0.24, 0.08, 0.065], seatOpts: STAFF });
    R.prop('civic_wing', 1.2, 0, 2.6, Math.atan2(-1.2, -1.8), { tint: [0.1, 0.14, 0.12] });
    R.prop('civic_foot', -0.55, 0, 1.75, 0.6, { tint: [0.3, 0.22, 0.1] });
    R.geo((g, q) => { sideTable(g, 0.1, 3.15, 0.34, 0.6); teapot(g, 0.05, 0.6, 3.12, 1); cup(g, 0.25, 0.6, 3.25); cup(g, -0.08, 0.6, 3.3, 2); bookStack(g, 0.2, 0.6, 2.98, 2, q, 0.8); });
    R.post(0.1, 3.15, 0.32, 0.6);
  });

  // ---- examination corner
  Sd.e.at(2.55, () => {
    R.solid(0, 0.55, 1.9, 0.7, 0.8);
    R.geo((g, q) => {
      g.in(0, 0, 0.55, 0, () => couch(g));
      wallChart(g, 'anat', -0.1, 2.35, 0.95, 1.3);
      framed(g, 'herb1', -1.15, 2.2, 0.55, { frame: 'oak' }); framed(g, 'herb2', 0.95, 2.2, 0.55, { frame: 'oak' });
    });
    R.at(0.15, 0, 1.85, 0.12, () => { R.solid(0, 0, 1.6, 0.3, 1.85, 0, { shadow: 0.3 }); R.geo((g) => screen(g, 3, { fold: 0.5 })); });
  });
  // instrument cabinet and washstand on the south wall
  Sd.s.at(0.42, () => {
    R.solid(0, 0.27, 1.3, 0.54, 3.2);
    R.geo((g, q) => {
      remedyCabinet(g, -0.65, 0.65, 3.2, q, { mat: 'paints', back: 'lime', backTint: 0.9, bay: 0.65, glazed: true, gothic: true, drawers: 4, dcols: 2, row: { glow: 0.4, dens: 0.95, crocks: 0.3 } });
      for (let k = 0; k < 3; k++) crock(g, -0.4 + k * 0.4, 3.37, 0.2, k % 2, CROCKS[k + 1], 1.6);
    });
  });
  Sd.s.at(1.75, () => {
    R.solid(0, 0.3, 1.0, 0.56, 0.9);
    R.geo((g, q) => { washstand(g, 1.0, 'oak'); wallCupboard(g, -0.5, 0.5, 1.6, 2.75, q); wallChart(g, 'herb2', 0, 3.45, 0.5, 0.68); });
    R.breakable('civic_ewer', -0.4, 0.82, 0.42, 0.5, { s: 0.8 });
  });
  R.at(2.72, 0, 4.7, PI - 0.75, () => { R.post(0, 0, 0.28, 1.9); R.geo(() => skeleton(R.d)); });
  { const c = cue(R, 2.72, 1.6, 4.7); R.use(2.55, 1.5, 4.55, '查看骨架 Inspect the skeleton', () => { c.sound('knock', 0.4); c.toast('每根骨头都贴了标签。校医可不喜欢马虎', 'Every bone is labelled. The matron tolerates no sloppiness'); }, { id: 'skel', r: 0.5 }); }

  // ---- south-west: medical library
  Sd.s.at(-6.25, () => {
    R.solid(0, 0.25, 1.5, 0.5, 3.4);
    R.geo((g, q) => { bookcase(g, -0.75, 0.75, 3.4, { mat: 'oak', base: 0.85, bay: 0.75, R: q, glazed: false }); crock(g, -0.35, 3.57, 0.2, 1, CROCKS[1], 1.7); crock(g, 0.35, 3.57, 0.2, 1, CROCKS[1], 1.7); });
  });
  // longcase clock beside the window
  Sd.s.at(-0.72, () => {
    R.solid(0, 0.17, 0.56, 0.34, 2.3);
    R.geo((g) => g.in(0, 0, 0.06, 0, () => longcase(g, 'walnut', { noPend: true })));
    R.mover(0, 1.5, 0.2, 0, (g) => { M(g, 'brass'); g.rod([0, 0, 0], [0, -0.5, 0], 0.006, 0.006, 4, false); latheZ(g, 0, -0.52, -0.01, [[0, 0], [0.07, 0.005], [0.06, 0.02], [0, 0.025]], { seg: 14 }); }, (t) => ({ rz: Math.sin(t * PI) * 0.12 }), { key: 'civic_pend' });
  });

  // ---- central dispensing island
  const IX = -3.3, IZ = -1.5;
  R.at(IX, 0, IZ, 0, () => {
    const W = 2.3, D = 1.1, y = 0.9;
    R.solid(0, 0, W, D, y);
    R.geo((g, q) => {
      tableG(g, 0, 0, W, D, y, 'oak2', { shelf: true, drawers: 3, kind: 0, lr: 0.045, t: 0.06 });
      g.in(0, 0, 0, PI, () => { M(g, 'oak2'); for (let i = 0; i < 3; i++) drawer(g, (i - 1) * 0.66, y - 0.11, 0.62, 0.08, D / 2 - 0.08); });
      // raised spine shelf down the middle
      M(g, 'oak'); for (const s of [-1, 1]) turned(g, s * 0.7, y, 0, 0.36, 0.022, 1, 6);
      g.bb(0, y + 0.37, 0, 1.6, 0.03, 0.24, 0.008);
      remedyRow(g, -0.78, 0.78, y + 0.385, 0.0, 0.3, q, { glow: 0.4, dens: 0.9, crocks: 0.25 });
      // rack of phials
      g.in(-0.6, y, -0.32, 0.08, () => { M(g, 'oak'); g.bb(0, 0.01, 0, 0.6, 0.02, 0.12, 0.005); g.bb(0, 0.1, 0, 0.6, 0.015, 0.1, 0.004); for (const s of [-1, 1]) g.bb(s * 0.29, 0.07, 0, 0.02, 0.14, 0.1, 0.004); for (let i = 0; i < 7; i++) bottle(g, -0.24 + i * 0.08, 0.02, 0, 3, REMEDY[i], 1.15, { glow: true }); });
      // retort
      g.in(0.3, y, -0.32, 0, () => {
        M(g, 'iron'); g.bb(0, 0.01, 0, 0.2, 0.02, 0.14, 0.005); g.rod([-0.07, 0, 0], [-0.07, 0.5, 0], 0.007, 0.007, 4); g.torus(0.03, 0.2, 0, 0.06, 0.006, 10, 3); g.rod([-0.07, 0.2, 0], [-0.03, 0.2, 0], 0.006, 0.006, 3, false);
        M(g, 'potion', [0.7, 0.4, 0.12]); g.ball(0.03, 0.27, 0, 0.085, 12); g.tube(smooth([[0.03, 0.33, 0], [0.06, 0.42, 0], [0.2, 0.38, 0], [0.36, 0.2, 0]], 4), (t) => 0.025 - t * 0.017, { seg: 6 }); g.c(1);
        bottle(g, 0.37, 0, 0, 1, [0.7, 0.45, 0.15], 1, { glow: true });
      });
      scales(g, -0.05, y, -0.3, 0.1);
      mortar(g, -0.15, y, 0.32);
      M(g, 'oak'); g.bb(-0.65, y + 0.012, 0.32, 0.44, 0.024, 0.28, 0.006);
      for (let i = 0; i < 14; i++) { M(g, 'herb', [0.3 + q() * 0.2, 0.45, 0.15]); g.in(-0.78 + q() * 0.26, y + 0.03, 0.24 + q() * 0.16, q() * 6, () => g.card([-0.04, 0, 0], [0, 0.005, 0.015], [0.04, 0, 0], [0, 0.005, -0.015])); }
      g.c(1);
      for (let i = 0; i < 4; i++) bandage(g, 0.45 + i * 0.1, y, 0.36, 1.5 + i * 0.3);
      crock(g, 0.98, y, 0.3, 2, CROCKS[0]); crock(g, 0.98, y, 0.12, 0, CROCKS[3]); crock(g, -1.0, y, 0.0, 1, CROCKS[1], 1.2);
      openBook(g, 0.15, y, 0.33, 0.15, 0.9, BOOKS[1]);
      for (let i = 0; i < 5; i++) crock(g, -0.8 + i * 0.28, 0.213, 0.12 * (i % 2) - 0.1, i % 2, CROCKS[i], 1.7);
      basket(g, 0.72, 0.213, 0, 0.2, 0.25, 'linen');
      // herb rack overhead
      const ry = 3.0; M(g, 'oak');
      for (const s of [-1, 1]) { g.bb(0, ry, s * 0.3, 2.3, 0.05, 0.05, 0.01); g.bb(s * 1.1, ry, 0, 0.05, 0.05, 0.7, 0.01); }
      for (let i = -2; i <= 2; i++) g.rod([i * 0.42, ry, -0.3], [i * 0.42, ry, 0.3], 0.012, 0.012, 4, false);
      M(g, 'iron'); for (const i of [-1, 1]) for (const j of [-1, 1]) g.rod([i * 1.1, ry, j * 0.3], [i * 1.1, R.h, j * 0.3], 0.006, 0.006, 3, false);
      for (let i = 0; i < 18; i++) herbs(g, -1.0 + (i % 9) * 0.25, ry - 0.05, i < 9 ? -0.3 : 0.3, q, 0.38 + q() * 0.18);
    });
    R.movable('civic_stool', 0.4, 0, 0.95, 0);
    R.movable('cauldron', 1.6, 0, -0.25, 1, { s: 0.8 });
    R.spawn(-0.3, -1.05, 0);
  });

  brassChandelier(R, -1.5, 3.4, 0.9, { r: 0.6, tiers: 2, n: 8, light: 22, range: 11, top: R.h });
  hangLamp(R, IX, 3.75, IZ, { mat: 'brass', light: 10, r: 7, s: 0.9, top: R.h - 0.3 });
  Sd.e.at(2.55, () => wallSconce(R, -1.75, 2.1, 0, { light: 4, r: 6, use: true, out: 1.1, glow: 0.5 }));
  light(R, 0.6, 2.8, 3.4, 6, 6);

  R.view([1.7, 1.8, -3.9], [-3.6, 1.45, 2.4], 72);
  R.view([-5.5, 1.85, 2.9], [2.5, 1.25, -1.2], 72);
  R.view([-4.7, 1.65, -0.1], [-7.2, 1.8, 1.5], 65);
}

export const matronDef = {
  style: { wall: mat('sage'), trim: mat('htrim'), reveal: mat('lime'), floor: mat('hfloor'), ceiling: 'custom', dado: null, cornice: false, plinth: false, noTracery: true, plainWindows: true, winShape: 'tudor', winDepth: 0.5, tint: [1, 1, 1] },
  look: { min: 0.75, bounce: [0.045, 0.033, 0.024], day: 0.3, sun: 0, base: [0.008, 0.009, 0.013], grime: 0.25, haze: 0.003, topFall: 0.6 },
  reroute: true, fixtures: false, build,
};
