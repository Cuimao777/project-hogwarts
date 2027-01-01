import { oakBench } from './ward.js';
import { supplyCrate, wallChart } from './ward.js';
// The hospital wing: a long limewashed ward under a hammerbeam roof.
import { candle, candles, candelabra, corbel, wallShaft } from '../../lib.js';
import { M, mat, PI, HP, TAU, lerp, clamp, smoothstep, v3, curve, bez, qbez, smooth, memo, put, latheZ, ringZ, ringX, discZ, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, drawer, frame, mouldBox, rosette, scroll, beamSweep, opening, shift, archPts, archHalf, offset2, topAt, light, flameAt, taper, CANDLE, AMBER, FIRE, MOON, DAY, rng, art, artH, artFill, artDisc, framed, tapestry, rug, curtain, swag, pillow, cover, folded, hung, cue, follow, sides, winInfo, glaze, winLight, sealWindows, candleGroup, spill, setSprite } from './common.js';
import { bottle, crock, remedyRow, REMEDY, CROCKS, BOOKS, book, bookStack, openBook, sheet, papers, inkwell, cup, teapot, bell, scales, mortar, hourglass, flowers, herbs, potted, tableLamp, lantern, candlestick, basket, sideTable, tableG, stoolG, longcase, mantelClock, fireIrons, logBasket, ewer, bowl, tray, bandage, hangingRobe, roundCloth } from './props.js';
import { hearth, panelling, bookcase, remedyCabinet, spines, wallSconce, hangLamp, chainV } from './fittings.js';
import { BED_H, bedGeo, LOCKER_H, lockerGeo, bedside, screen, trolley, washstand, wheelchair, crutches, wardChair } from './ward.js';

const ID = 'hospital_wing';
const H = 11.3, EAVE = 6.9, RIDGE = 11.2, CZ = 0.2, HALF = 5;
const BAY = 3.595, W0 = -11.38; // first window centre; trusses straddle the windows
const TRUSS = Array.from({ length: 10 }, (_, i) => W0 - BAY / 2 + i * BAY);
const WINS = Array.from({ length: 9 }, (_, i) => W0 + i * BAY);
const WIN = { w: 2.1, h: 4.75, sill: 1.55 };
const DISP = 4; // bay given over to the dispensary
const roofY = (z) => EAVE + (RIDGE - EAVE) * (1 - Math.min(1, Math.abs(z - CZ) / HALF));

export function preHospital(W) {
  const S = W.L.get(ID); if (!S) return;
  W.raise(ID, Math.min(H, W.headroom(ID, 14)));
  // The stretched see-through openings do not match the facade; reglaze the whole range on a regular rhythm.
  S.windows.length = 0;
  for (const x of WINS) W.addWindow(ID, x, S.inner[3], { w: WIN.w, h: WIN.h, sill: WIN.sill, shape: 'pointed', depth: 1.2 });
}

// ------------------------------------------------------------------ roof
function truss(g, end = false) {
  // local frame: x across the span (-5..5), y up, z along the hall
  const S = HALF, ry = (x) => EAVE + (RIDGE - EAVE) * (1 - Math.abs(x) / S);
  const hb = 1.55, hy = EAVE - 0.05, px = S - hb, cy = 9.55, cx = S * (1 - (cy - EAVE) / (RIDGE - EAVE));
  const T = 'timber', T2 = 'timber2';
  const sec = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const sw = (pts, w, h) => beamSweep(g, pts.map((p) => [p[0], p[1], 0]), w, h, [0, 0, 1], 0.12);
  for (const s of [-1, 1]) {
    const X = (d) => s * (S - d); // d from wall
    M(g, T);
    // principal rafter
    g.bar([X(-0.1), ry(S + 0.1) - 0.2, 0], [0, RIDGE - 0.2, 0], 0.36, 0.24, 0.03, [0, 0, 1]);
    // wall post
    g.bmm(Math.min(X(0), X(0.24)), 4.75, -0.14, Math.max(X(0), X(0.24)), hy, 0.14, 0.025);
    // hammerbeam
    g.bmm(Math.min(X(0), X(hb + 0.22)), hy - 0.17, -0.15, Math.max(X(0), X(hb + 0.22)), hy + 0.17, 0.15, 0.03);
    M(g, 'carve_l'); g.bmm(Math.min(X(hb + 0.22), X(hb + 0.3)), hy - 0.13, -0.12, Math.max(X(hb + 0.22), X(hb + 0.3)), hy + 0.13, 0.12, 0.03);
    M(g, T); pendant(g, X(hb), hy - 0.17, 0, 0.11, 8);
    M(g, 'gilt', 0.8); blob(g, X(hb), hy - 0.17 - 0.38, 0, 0.04);
    // lower arch brace
    M(g, T2);
    sw(curve(8, (t) => { const a = t * HP; return [X(0.2 + (hb - 0.25) * (1 - Math.cos(a))), lerp(5.0, hy - 0.2, Math.sin(a))]; }), 0.18, 0.2);
    // spandrel struts
    if (!g.lod) { g.bar([X(0.62), 6.15, 0], [X(0.62), hy - 0.15, 0], 0.1, 0.1, 0.01); g.bar([X(0.22), 6.3, 0], [X(0.6), 6.3, 0], 0.09, 0.09, 0.01); }
    // hammer post
    M(g, T); const top = ry(px) - 0.25;
    g.bmm(X(hb) - 0.12, hy + 0.15, -0.12, X(hb) + 0.12, top, 0.12, 0.025);
    g.bmm(X(hb) - 0.15, hy + 0.17, -0.15, X(hb) + 0.15, hy + 0.32, 0.15, 0.02);
    // struts in the outer triangle
    M(g, T2); for (const d of [0.55, 1.05]) g.bar([X(d), hy + 0.15, 0], [X(d), ry(S - d) - 0.3, 0], 0.1, 0.12, 0.012);
    // upper arch brace to the collar
    sw(curve(10, (t) => { const a = t * HP; const x0 = hb + 0.1; return [X(x0 + (S - x0) * (1 - Math.cos(a)) ), lerp(hy + 0.45, cy - 0.2, Math.pow(Math.sin(a), 0.85))]; }), 0.18, 0.22);
    // struts between brace and collar
    for (const k of [0.3, 0.55]) { const a = k * HP, d = hb + 0.1 + (S - hb - 0.1) * (1 - Math.cos(a)), y = lerp(hy + 0.45, cy - 0.2, Math.pow(Math.sin(a), 0.85)); const yt = Math.min(cy - 0.1, ry(S - d) - 0.3); if (yt - y > 0.2) g.bar([X(d), y, 0], [X(d), yt, 0], 0.09, 0.1, 0.01); }
    // above the collar
    g.bar([s * 0.9, cy + 0.1, 0], [s * 0.9, ry(0.9) - 0.3, 0], 0.1, 0.12, 0.01);
    // pegs
    if (!g.lod) { M(g, 'dark'); for (const [x, y] of [[X(hb), hy], [X(hb - 0.1), hy - 0.05], [X(0.12), 5.05], [s * (cx - 0.2), cy]]) g.bx(x - 0.02, y - 0.02, -0.16, x + 0.02, y + 0.02, 0.16); }
  }
  M(g, T);
  g.bmm(-cx - 0.1, cy - 0.14, -0.13, cx + 0.1, cy + 0.14, 0.13, 0.025);
  g.bmm(-0.11, cy + 0.1, -0.11, 0.11, RIDGE - 0.2, 0.11, 0.02);
  M(g, 'carve_l'); g.lathe([[0, -0.16], [0.12, -0.12], [0.17, -0.04], [0.15, 0.05]], { y: cy - 0.3, seg: 10, rmod: (t) => 1 + 0.12 * Math.cos(t * TAU * 5) });
  M(g, 'gilt', 0.8); blob(g, 0, cy - 0.47, 0, 0.05);
  void sec; void end;
}

function roof(R, g) {
  const x0 = R.x0, x1 = R.x1;
  // boarded slopes
  for (const s of [-1, 1]) {
    const zw = CZ + s * HALF, n = v3.norm([0, -HALF, -s * (RIDGE - EAVE)]);
    M(g, 'boards', 0.95);
    const L = Math.hypot(HALF, RIDGE - EAVE);
    g.surf(8, 2, (u, v) => [lerp(x0, x1, u), lerp(EAVE, RIDGE, v), lerp(zw, CZ, v)], { facing: n, uv: (u, v) => [v * L, u * (x1 - x0)], ao: (u, v) => 0.7 + 0.3 * v });
    // common rafters
    M(g, 'timber2');
    for (let x = x0 + 0.3; x < x1 - 0.1; x += 0.6) { g.jit(0.25, 0.9); g.along([x, EAVE - 0.06, zw], [x, RIDGE - 0.06, CZ], (len) => g.bx(-0.05, 0, -0.07, 0.05, len, 0.07, 'yY'), [0, 1, 0]); }
    // purlins
    M(g, 'timber');
    for (const t of [0.31, 0.62]) { const z = lerp(zw, CZ, t), y = lerp(EAVE, RIDGE, t) - 0.24; g.bmm(x0, y - 0.12, z - 0.1, x1, y + 0.12, z + 0.1, 0.02); }
    // wall plate and moulded cornice
    g.in(0, 0, zw, s > 0 ? PI : 0, () => {
      const a = s > 0 ? -x1 : x0, b = s > 0 ? -x0 : x1;
      g.mould(a, b, EAVE - 0.42, 'cornice', 0.2, 0.3, 0); g.bx(a, EAVE - 0.14, 0, b, EAVE + 0.1, 0.26, 'zY');
      M(g, 'carve_l'); g.vrect(a, EAVE - 0.13, b, EAVE - 0.01, 0.265);
      if (!g.lod) { M(g, 'gilt', 0.7); for (let x = a + 0.45; x < b; x += 0.9) g.bx(x - 0.04, EAVE - 0.11, 0.26, x + 0.04, EAVE - 0.03, 0.29, 'z'); }
    });
    // wind braces between trusses
    M(g, 'timber2');
    for (let i = 0; i < TRUSS.length - 1; i++) {
      const P = (x, t) => [x, lerp(EAVE, RIDGE, t) - 0.17, lerp(zw, CZ, t)];
      const a = TRUSS[i], b = TRUSS[i + 1], m = (a + b) / 2;
      for (const [p, q] of [[a, m], [b, m]]) g.sweep(curve(6, (t) => P(lerp(p, q, t * t * 0.6 + t * 0.4), lerp(0.06, 0.3, Math.sin(t * HP)))), [[-0.04, -0.06], [0.04, -0.06], [0.04, 0.06], [-0.04, 0.06]], { closed: true, side: n });
    }
  }
  M(g, 'timber'); g.bmm(x0, RIDGE - 0.4, CZ - 0.12, x1, RIDGE, CZ + 0.12, 0.02);
  const T = memo('htruss', (g) => truss(g));
  for (const x of TRUSS) put(g, T, x, 0, CZ, HP);
  // gable walls
  for (const [x, yaw] of [[x0, HP], [x1, -HP]]) g.in(x, 0, CZ, yaw, () => {
    M(g, 'lime'); g.fill([[-HALF, EAVE - 0.05], [HALF, EAVE - 0.05], [0, RIDGE + 0.05]], 0);
    M(g, 'timber'); g.bmm(-HALF, EAVE - 0.4, 0, HALF, EAVE - 0.05, 0.22, 0.03);
    for (const s of [-1, 1]) g.bar([s * HALF, EAVE - 0.1, 0.1], [0, RIDGE - 0.12, 0.1], 0.3, 0.2, 0.02, [0, 0, 1]);
  });
}

// ------------------------------------------------------------------ windows & walls
function traceryG(g, w, h, z, m = 'htrim') {
  const pts = opening('pointed', w, h, 7, h * 0.55), spring = pts[1][1], lw = w / 2, t = 0.09, d = 0.16;
  M(g, m);
  const bar = (P, k = 1) => g.sweep(P.map((p) => [p[0], p[1], z]), [[-d / 2, 0], [0, -t / 2 * k], [d / 2, 0], [0, t / 2 * k]], { closed: true, side: [0, 0, 1], crease: 20 });
  const subTop = spring + 0.55;
  g.bb(0, (spring - 0.1) / 2, z, t, spring - 0.1, d, 0.02);
  for (const s of [-1, 1]) {
    const sub = shift(archPts('gothic', lw, 1.2, 6, { sill: false, rise: 0.75 }), s * lw / 2, spring - 0.2);
    bar(sub);
  }
  // quatrefoil in the head
  const rr = Math.min(0.36, (h - subTop) * 0.36), cy = subTop + rr * 0.75;
  ringZ(g, 0, cy, z, rr, 0.045, 20, 5);
  if (!g.lod) for (let i = 0; i < 4; i++) { const a = i * HP + PI / 4; g.tube(curve(6, (q) => { const b = a + (q - 0.5) * 2.6; return [Math.cos(a) * rr * 0.45 + Math.cos(b) * rr * 0.42, cy + Math.sin(a) * rr * 0.45 + Math.sin(b) * rr * 0.42, z]; }), 0.022, { seg: 4 }); }
  // transom
  const ty = spring * 0.52;
  g.bb(0, ty, z, w, 0.1, d, 0.02);
  if (!g.lod) for (const s of [-1, 1]) bar(shift(archPts('tudor', lw, 0.5, 4, { sill: false }), s * lw / 2, ty - 0.36), 0.7);
  return { spring, ty, cy, rr, lw };
}

function windows(R) {
  R.windows.forEach((w, i) => {
    glaze(R, w, 'leaded', {
      fn: (g, I) => {
        const iw = I.w * 0.9, ih = I.h * 0.97, z = -I.depth + 0.1;
        g.in(0, 0.03, 0, 0, () => {
          const t = traceryG(g, iw, ih, z);
          // coloured roundel and a border of tinted quarries
          artDisc(g, 'rose', 0, t.cy, -I.depth + 0.03, t.rr, 'art_glass2', 20);
          M(g, 'iron');
          for (let y = 0.7; y < t.spring; y += 0.75) if (Math.abs(y - t.ty) > 0.2) g.bx(-iw / 2, y - 0.01, -I.depth + 0.03, iw / 2, y + 0.01, -I.depth + 0.05, 'z');
          g.c(1);
        });
        // surround
        M(g, 'htrim');
        g.archMould(I.pts, 'archivolt', 0.24, 0.12, 0);
        const hood = offset2(I.pts.slice(1, -1), 0.26);
        g.archMould([[hood[0][0], hood[0][1] - 0.35], ...hood, [hood[hood.length - 1][0], hood[hood.length - 1][1] - 0.35]], 'archivoltS', 0.1, 0.16, 0);
        for (const s of [-1, 1]) { pendant(g, s * (I.w / 2 + 0.31), hood[0][1] - 0.34, 0.08, 0.06, 6); wallShaft(g, s * (I.w / 2 - 0.02), 0, I.pts[1][1], 0.05, { z: -0.08 }); }
        g.bmm(-I.w / 2 - 0.3, -0.14, -0.1, I.w / 2 + 0.3, 0.0, 0.2, 0.025);
        g.mould(-I.w / 2 - 0.2, I.w / 2 + 0.2, -0.3, 'cavetto', 0.14, 0.16, 0);
      },
    });
    winLight(R, w, { day: i % 2 ? 0 : 40, r: 13, d: 1.8, moon: i % 2 ? 22 : 0, mr: 13, angle: 28, skew: 0.3, shaft: 0.45, run: 6.5, gobo: [1.6, 7.2, 1.6], goboO: { a: 0.9, n: 2, moon: 1 } });
  });
}

function walls(R, g, Sd) {
  // stone corbels under every truss
  for (const x of TRUSS) for (const S of [Sd.n, Sd.s]) S.g(g, x, () => {
    M(g, 'htrim');
    g.in(0, 4.78, 0, -HP, () => g.prism([[0, -0.6], [0.1, -0.6], [0.14, -0.45], [0.24, -0.36], [0.26, -0.2], [0.34, -0.12], [0.34, 0], [0, 0]], -0.19, 0.19, { bevel: 0.02 }));
    g.bb(0, 4.74, 0.19, 0.46, 0.1, 0.38, 0.02);
    M(g, 'hcarve'); blob(g, 0, 4.42, 0.24, 0.11, 1.2, 1, 0.7, 8);
  });
  // dado panelling in pale oak
  for (const S of Sd.list) S.g(g, 0, () => {
    for (const [a, b] of S.spans(0, 1.3, 0.3)) panelling(g, a, b, 0, 1.25, { mat: 'oak2', pitch: 0.6 });
  });
  // blind arcade on the corridor wall, answering the windows
  WINS.forEach((x, i) => {
    if (i === 0) return;
    Sd.n.g(g, x, () => {
      const w = 2.4, h = 4.2, y = 1.9, d = 0.14, pts = shift(opening('pointed', w, h, 7, h * 0.55), 0, y);
      if (i === DISP) { tapestry(g, 'tap2', 0, 3.55, 1.9, 2.5, 0.1); return; }
      M(g, 'lime'); g.wallHole(-BAY / 2, BAY / 2, y - 0.1, EAVE - 0.4, pts, d, { depth: d, aoIn: 0.75, bottom: true });
      if (i === 1 || i === DISP + 1) g.face([-BAY / 2, y - 0.1, 0], [-BAY / 2, y - 0.1, d], [-BAY / 2, EAVE - 0.4, d], [-BAY / 2, EAVE - 0.4, 0], [-1, 0, 0]);
      if (i === WINS.length - 1 || i === DISP - 1) g.face([BAY / 2, y - 0.1, 0], [BAY / 2, y - 0.1, d], [BAY / 2, EAVE - 0.4, d], [BAY / 2, EAVE - 0.4, 0], [1, 0, 0]);
      g.hrect(-BAY / 2, 0, BAY / 2, d, y - 0.1, false);
      M(g, 'sage'); g.ao(0.85); g.fill(pts, 0.01); g.ao(1);
      M(g, 'htrim'); g.archMould(pts, 'archivolt', 0.2, 0.1, d);
      g.bmm(-w / 2 - 0.25, y - 0.14, 0, w / 2 + 0.25, y, d + 0.12, 0.02);
      g.in(0, y, 0, 0, () => {
        const t = traceryG(g, w, h, 0.07);
        if (i % 2 === 1) { // memorial lights of stained glass
          for (const s of [-1, 1]) { const lw = t.lw - 0.08, y0 = 0.04, lh = t.spring - 0.2 + 0.72 - y0; const P = shift(archPts('gothic', lw, lh, 6, { rise: 0.72 }), s * t.lw / 2, y0); artFill(g, 'ward', P, [s * t.lw / 2 - lw / 2, y0, s * t.lw / 2 + lw / 2, y0 + lh], 0.02, 'art_glass2', 0.8); }
          artDisc(g, 'rose', 0, t.cy, 0.02, t.rr, 'art_glass2', 20);
        } else {
          for (const s of [-1, 1]) { M(g, 'lime2'); const lw = t.lw - 0.1; g.fill(shift(archPts('gothic', lw, t.spring + 0.5, 6, { rise: 0.7 }), s * t.lw / 2, 0.02), 0.02); M(g, 'htrim'); rosette(g, s * t.lw / 2, t.ty + 0.75, 0.02, 0.22, 8); }
          M(g, 'htrim'); rosette(g, 0, t.cy, 0.01, t.rr * 0.8, 6);
        }
      });
    });
  });
}

// ------------------------------------------------------------------ lamps
function wardLamp(R, x, y, z, o = {}) {
  const top = o.top ?? roofY(z) - 0.3;
  R.geo((g) => {
    put(g, memo('wlamp', (g) => {
      M(g, 'brass');
      g.lathe([[0, -0.5], [0.03, -0.45], [0.02, -0.4], [0.1, -0.33], [0.13, -0.26], [0.1, -0.2], [0.06, -0.17], [0.07, -0.14]], { seg: 12, crease: 60 });
      M(g, 'lamp', [1, 0.74, 0.45]); g.lathe([[0.06, -0.14], [0.1, -0.06], [0.1, 0.02], [0.05, 0.12], [0.04, 0.26]], { seg: 12, smooth: true });
      // opal shade
      M(g, 'silk', [0.85, 0.64, 0.42]);
      const P = [[0.3, 0.04], [0.27, 0.1], [0.17, 0.19], [0.08, 0.24]];
      g.lathe(P, { seg: 20, smooth: true }); g.lathe(P, { seg: 20, smooth: true, inward: true });
      M(g, 'brass'); g.torus(0, 0.04, 0, 0.3, 0.012, 20, 4); g.torus(0, -0.24, 0, 0.36, 0.014, 24, 4); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; gem(g, Math.cos(a) * 0.36, -0.29, Math.sin(a) * 0.36, 0.018, 2); }
      g.lathe([[0.09, 0.23], [0.1, 0.26], [0.04, 0.32], [0.03, 0.4]], { seg: 10 });
      for (let i = 0; i < 3; i++) g.in(0, 0, 0, i * 2.094, () => { pipe(g, [[0, -0.3, 0.1], [0, -0.36, 0.26], [0, -0.24, 0.36], [0, 0.2, 0.37], [0, 0.55, 0.2], [0, 0.85, 0]], 0.011, 4, 3); });
      blob(g, 0, 0.86, 0, 0.04, 1.3);
    }), x, y, z, 0, 0.85);
    M(g, 'iron'); chainV(g, x, y + 0.75, top, z, 0.013);
  });
  R.sprite('halo', x, y - 0.05, z, 1.0, 0.9, { i: 0.11, color: CANDLE });
  if (o.light !== 0) light(R, x, y - 0.3, z, o.light || 20, o.r || 11, { size: 0.4, color: [1, 0.66, 0.38], vol: 0.1 });
}

// ------------------------------------------------------------------ build
function build(R) {
  const Sd = sides(R), r = R.rng;
  R.geo((g) => { roof(R, g); walls(R, g, Sd); });
  windows(R);

  // ---- beds
  const PITCH = 2.4, X0 = -8.6, N = 11;
  const variants = [0, 1, 2, 0, 3, 1, 0, 4, 2, 1, 0];
  let bi = 0;
  const CHAIRS_AT = [1, 3, 7, 12, 15, 20]; // clear of screens, trolleys and the washstand
  for (const side of [-1, 1]) {
    const zw = side < 0 ? R.z0 : R.z1, yaw = side < 0 ? 0 : PI, zc = zw - side * 1.28;
    for (let i = 0; i < N; i++, bi++) {
      const x = X0 + i * PITCH + (side > 0 ? 0.3 : i === 4 ? -0.2 : i === 6 ? 0.2 : 0);
      if (side < 0 && i === 5) { // mid-ward dispensary break, centred in its bay
        Sd.n.at(WINS[DISP], () => {
          R.solid(0, 0.3, 2.6, 0.6, 2.9);
          R.geo((g, q) => {
            remedyCabinet(g, -1.3, 1.3, 2.85, q, { mat: 'oak2', glazed: false, bay: 0.87, row: { glow: 0.35 } });
            for (let k = 0; k < 6; k++) crock(g, -1.05 + k * 0.42, 3.02, 0.2, k % 2, CROCKS[k % 5], 1.4);
            supplyCrate(g, 1.0, 0, 1.05, -0.3, q, { k: 0, col: REMEDY[1] });
          });
          R.solid(1.0, 1.05, 0.6, 0.45, 0.4, -0.3);
          R.spawn(-0.4, 1.3, PI);
        });
        continue;
      }
      if (side > 0 && i === 8) {
        Sd.s.at(x - 0.2, () => {
          R.solid(0, 0.3, 1.9, 0.56, 0.9);
          R.geo((g, q) => { washstand(g, 1.9); g.in(-1.35, 0, 0.35, 0, () => basket(g, 0, 0, 0, 0.26, 0.5, 'linen')); });
          R.post(-1.35, 0.35, 0.28, 0.6);
          R.breakable('civic_ewer', 0.75, 0.82, 0.42, 1);
          R.spawn(0, 1.3, PI);
        });
        continue;
      }
      const v = variants[(i * 3 + (side > 0 ? 4 : 0)) % variants.length], kind = bi * 5 + (side > 0 ? 1 : 0);
      const jx = (r() - 0.5) * 0.06, ja = (r() - 0.5) * 0.03;
      R.at(x + jx, 0, zc, yaw + ja, () => {
        R.solid(0, 0, 1.0, 2.1, 0.7, 0, { shadow: 0.5 });
        R.seat(0, 0, 0, 'bed', { height: BED_H });
        R.geo((g) => put(g, bedGeo(v), 0, 0, 0));
        if (v === 3) R.geo((g) => { for (const s of [-1, 1]) g.in(0.68 + s * 0.07, 0, 0.2 + s * 0.03, 1.3 + s * 0.2, () => { M(g, 'wool', [0.4, 0.15, 0.12]); g.soft(0, 0.035, 0, 0.1, 0.07, 0.26, 0.03, 0, 1); }); g.c(1); });
      });
      // locker on the same hand of every bed
      const lx = x + (side < 0 ? 0.92 : -0.92), lz = zw - side * 0.36;
      if (!(side < 0 && i === 4)) R.at(lx, 0, lz, yaw, () => {
        R.solid(0, 0, 0.52, 0.46, LOCKER_H);
        R.geo((g, q) => { put(R.d, lockerGeo(bi % 4 === 3 ? 1 : 0), 0, 0, 0); bedside(R.d, q, kind); });
        const kk = kind % 6;
        if (kk === 1) candle(R, 0.17, LOCKER_H, 0.12, { light: bi % 12 < 6 ? 2.5 : false, r: 4.5 });
        else if (kk === 0) R.breakable('civic_remedy', 0.18, LOCKER_H, 0.13, 0, { tint: REMEDY[bi % 8] });
      });
      // visitor's chair now and then
      if (CHAIRS_AT.includes(bi)) {
        const cx = x + (side < 0 ? -0.95 : 0.95), cz = zc - side * 0.35, cy = (side < 0 ? HP : -HP) + (r() - 0.5) * 0.5;
        R.geo(() => put(R.d, wardChair(), cx, 0, cz, cy)); R.shadow(cx, cz, 0.45, 0.45, 0.35, cy);
        R.seat(cx, cz, cy, 'chair', { height: 0.46 });
      }
      if (i % 3 === 1) R.spawn(x + 0.9 * (side < 0 ? 1 : -1), zc - side * 0.5, side < 0 ? -HP : HP);
    }
  }

  // ---- privacy screens
  const scr = (x, z, yaw, n, o = {}) => {
    const fold = o.fold ?? 0.4, len = n * 0.62 * Math.cos(fold);
    R.at(x, 0, z, yaw, () => { R.solid(0, 0, len, 0.3, 1.85, 0, { shadow: 0.3 }); R.geo((g) => screen(g, n, { fold, ...o })); });
  };
  // between beds (running out from the wall)
  scr(X0 + 1 * PITCH + 1.55, R.z0 + 1.75, HP, 3, { fold: 0.3 });
  scr(X0 + 7 * PITCH + 1.55, R.z0 + 1.75, HP, 3, { fold: 0.3 });
  scr(X0 + 0.3 + 3 * PITCH - 1.55, R.z1 - 1.75, HP, 3, { fold: 0.3 });
  // one bed enclosed at the far end
  const ex = X0 + 10 * PITCH;
  scr(ex - 0.95, R.z0 + 1.5, HP, 4, { fold: 0.25 });
  scr(ex + 0.25, R.z0 + 2.95, 0.12, 3, { fold: 0.35 });
  // folded spare by the entrance
  scr(-10.3, R.z1 - 0.5, 0.1, 3, { fold: 1.0 });

  // ---- trolleys and odds in the aisle edges
  R.at(WINS[DISP] - 0.3, 0, R.z0 + 2.1, 0.25, () => { R.solid(0, 0, 0.85, 0.5, 0.95); R.geo((g, q) => trolley(R.d, q)); });
  R.at(X0 + 0.3 + 6 * PITCH - 1.45, 0, R.z1 - 1.9, HP + 0.15, () => { R.solid(0, 0, 0.85, 0.5, 0.95); R.geo((g, q) => trolley(R.d, q)); });
  R.geo(() => Sd.n.g(R.d, X0 + 6 * PITCH - 0.65, () => crutches(R.d, 0, 0.32)));

  entrance(R, Sd);
  farEnd(R, Sd);

  // ---- lamps down the ward
  for (let i = 0; i < 7; i++) {
    const x = TRUSS[1] + BAY / 2 + i * BAY, z = CZ;
    wardLamp(R, x, 3.7, z, { light: i % 2 ? 0 : 15, r: 10 });
  }
  // soft bounce into the roof so the timbers read
  for (const x of [-6, 5, 15]) { R.light(x, 5.5, CZ - 1, { i: 30, r: 14, mode: 'day', vol: 0, size: 1.2, flicker: 0 }); R.light(x, 6.5, CZ, { i: 4.5, r: 11, color: [1, 0.7, 0.45], vol: 0, size: 1.2, flicker: 0.02 }); }

  R.view([-11.2, 2.1, -1.6], [8, 3.3, 1.4], 72);
  R.view([19.5, 2.2, 2.6], [0, 2.6, -1.2], 70);
  R.view([-1.5, 1.5, -0.6], [1.5, 0.9, 4.2], 65);
}

// ------------------------------------------------------------------ entrance end
function entrance(R, Sd) {
  const d = R.doors[0];
  // overdoor and the silence board
  if (d) R.onWall(d, () => R.geo((g) => {
    M(g, 'htrim'); g.bmm(-1.0, 3.25, 0, 1.0, 3.37, 0.2, 0.02);
    framed(g, 'sign', 1.75, 1.75, 0.7, { z: 0.0, frame: 'oak' });
  }));
  // west wall: linen presses and the duty desk
  Sd.w.at(0.6, () => {
    R.solid(0, 0.32, 3.4, 0.64, 2.8);
    R.geo((g, q) => {
      bookcase(g, -1.7, 1.7, 2.8, { mat: 'oak2', d: 0.5, base: 0.9, bay: 1.13, shelf: 0.47, R: q, back: 'paints', backTint: 0.8, fill: (g, xa, xb, y, sh, dd, q, i, j) => {
        if ((i + j) % 4 === 3) { remedyRow(g, xa, xb, y, dd * 0.6, sh, q, { crocks: 0.6 }); return; }
        const n = 2; for (let k = 0; k < n; k++) { const cx = lerp(xa, xb, (k + 0.5) / n), c = 3 + q.int(0, 3); if ((i + j + k) % 3 === 0) { M(g, 'blanket', [[0.42, 0.5, 0.6], [0.5, 0.56, 0.48], [0.62, 0.56, 0.46]][(i + k) % 3]); for (let m = 0; m < 3; m++) g.bb(cx, y + 0.045 + m * 0.09, dd * 0.55, 0.42, 0.088, 0.34, 0.035, { soft: 0.8, skip: 'y' }); g.c(1); } else folded(g, cx, y, dd * 0.55, 0.4, 0.34, c + 1, 0.055, 'linen', 1, q); }
      } });
      for (let k = 0; k < 3; k++) basket(g, -1.1 + k * 1.1, 2.97, 0.28, 0.22, 0.26, k === 1 ? 'linen' : null);
    });
  });
  // rose window high in the west gable
  Sd.w.at(CZ, () => R.geo((g) => gableRose(g, 7.9, 1.25)));
  Sd.w.at(CZ, () => R.geo((g) => { tapestry(g, 'tap', 0, 3.75, 1.9, 2.5); }));

  // duty desk facing the door
  R.at(-11.6, 0, 2.3, PI + 0.0, () => {
    R.solid(0, 0, 1.7, 0.8, 0.8);
    R.geo((g, q) => {
      tableG(g, 0, 0, 1.7, 0.8, 0.78, 'oak2', { drawers: 0 });
      M(g, 'oak2'); g.bx(-0.75, 0.3, 0.3, 0.75, 0.72, 0.33); for (const s of [-1, 0, 1]) panel(g, s * 0.5, 0.5, 0.46, 0.36, 0.33);
      g.in(0, 0, 0, PI, () => { for (const s of [-1, 1]) drawer(g, s * 0.4, 0.685, 0.6, 0.08, 0.32); });
      const y = 0.78;
      // ledger on a slope
      g.in(-0.1, y, -0.08, PI, () => { M(g, 'walnut'); g.in(0, 0, 0, HP, () => g.prism([[-0.18, 0], [0.18, 0], [0.18, 0.1], [-0.18, 0.02]], -0.28, 0.28)); g.in(0, 0.065, 0, [0.22, 0, 0], () => openBook(g, 0, 0, 0, 0, 1.25, BOOKS[1])); });
      inkwell(g, 0.35, y, -0.1); papers(g, 0.55, y, 0.1, 4, q, 0.3); bookStack(g, -0.62, y, 0.15, 4, q);
      flowers(g, 0.68, y, 0.25, q, { s: 1 });
      bottle(g, -0.4, y, 0.28, 0, REMEDY[1], 1, { lab: 2 }); bottle(g, -0.3, y, 0.3, 2, REMEDY[4], 0.9, { lab: 5, glow: true });
    });
    R.geo(() => put(R.d, wardChair(), 0, 0, -0.75, 0.1));
    R.seat(0, -0.75, 0.1, 'chair', { height: 0.46, staff: true });
    candle(R, 0.3, 0.78, 0.25, { light: 4, r: 6 });
    // call bell
    const c = cue(R, 0.1, 0.9, 0.25);
    R.mover(0.1, 0.78, 0.27, 0, (g) => bell(g, 0, 0, 0), (t, dt, m) => { const s = m.state; s.k = Math.max(0, (s.k || 0) - dt * 0.8); return { y: s.k * 0.12, rz: Math.sin(t * 30) * 0.4 * s.k }; },
      { id: 'bell', useY: 0.1, r: 0.35, prompt: '摇铃 Ring for the matron', use: (m) => { m.state.k = 1; c.sound('bell', 0.5); c.toast('“躺好，别乱动！”——走廊那头传来校医的声音', '"Lie still and stop fidgeting!" calls the matron from down the ward'); } });
  });
  // wheelchair and bench by the door
  R.at(-11.9, 0, R.z0 + 0.75, 0.5, () => { R.solid(0, 0, 0.75, 0.9, 1); R.geo(() => wheelchair(R.d)); });
  Sd.n.at(-10.6, () => {
    R.geo((g) => { M(g, 'oak2'); g.bb(0, 1.75, 0.03, 0.9, 0.12, 0.04, 0.01); M(g, 'brass'); for (const x of [-0.3, 0, 0.3]) g.rod([x, 1.75, 0.04], [x, 1.8, 0.14], 0.012, 0.012, 5); hangingRobe(g, -0.3, 1.8, 0.06, [0.95, 0.95, 0.92], 1.1, 'linen'); hangingRobe(g, 0.3, 1.8, 0.06, [0.36, 0.09, 0.09], 1.25); });
  });
  R.geo((g) => rug(g, -12.9, -2.6, 1.8, 2.6, 0, 'rug3'));
  Sd.w.at(-2.5, () => { R.solid(0, 0.32, 1.8, 0.42, 0.46); R.geo((g, q) => g.in(0, 0, 0.32, 0, () => { oakBench(g, 1.8); folded(g, 0.55, 0.455, 0, 0.4, 0.32, 3, 0.06, 'blanket', [0.42, 0.5, 0.6], q); })); R.seat(-0.3, 0.32, 0, 'bench', { height: 0.46 }); });
  wardLamp(R, -12.2, 3.6, 0.6, { light: 14, r: 10 });
  R.movable('civic_stool', -13.6, 0, 3.6, 0.4);
  R.spawn(-11.5, 0.6, HP);
}

function gableRose(g, y, r) {
  M(g, 'htrim');
  const C = curve(32, (t) => [-Math.cos(t * TAU) * r, y + Math.sin(t * TAU) * r]);
  g.archMould(C, 'archivolt', 0.28, 0.16, 0.02);
  artDisc(g, 'rose', 0, y, 0.03, r + 0.02, 'art_glass', 32);
  M(g, 'htrim'); ringZ(g, 0, y, 0.08, r * 0.42, 0.04, 20, 5); ringZ(g, 0, y, 0.08, r * 0.8, 0.04, 28, 5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.bar([Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, 0.07], [Math.cos(a) * r, y + Math.sin(a) * r, 0.07], 0.05, 0.06, 0); }
}

// ------------------------------------------------------------------ far end: hearth and convalescent corner
function farEnd(R, Sd) {
  Sd.e.at(CZ, () => {
    const F = hearth(R, {
      w: 3.2, h: 1.75, d: 0.75, mat: 'htrim2', frieze: 'htrim2', slab: 'hflags', top: RIDGE, breastMat: 'hstone', bd: 0.5, inset: 0.3, light: 24, r: 13, out: 1.2,
      over: (g, bw, y, bd) => {
        M(g, 'htrim');
        mouldBox(g, -bw, 0, bw, bd, 4.6, 'string', 0.1, 0.2, false);
        mouldBox(g, -bw, 0, bw, bd, EAVE - 0.4, 'cornice', 0.16, 0.3, false);
        // great ward clock
        const cy = 3.35, cr = 0.72;
        g.in(0, cy, bd, 0, () => {
          M(g, 'oak'); latheZ(g, 0, 0, 0, [[cr + 0.16, 0], [cr + 0.16, 0.1], [cr + 0.1, 0.16], [cr, 0.16], [cr, 0.1]], { seg: 32 });
          M(g, 'gilt'); ringZ(g, 0, 0, 0.16, cr + 0.02, 0.03, 32, 5);
          artDisc(g, 'dial', 0, 0, 0.11, cr, 'art', 32);
          M(g, 'oak'); finial(g, 0, cr + 0.14, 0.08, 0.06); pendant(g, 0, -cr - 0.14, 0.08, 0.06);
          for (const s of [-1, 1]) scroll(g, s * (cr + 0.2), -0.3, 0.06, 0.16, 0.03, s, s > 0 ? PI : 0);
        });
        // carved arms above
        g.in(0, 5.75, bd, 0, () => { M(g, 'htrim'); frame(g, -0.55, -0.55, 0.55, 0.55, 0.14, 0.1, 0, 'archivolt'); art(g, 'crest', -0.55, -0.55, 0.55, 0.55, 0.02); });
      },
    });
    // moving clock hands
    const hands = (len, wdt, rate) => R.mover(0, 3.35, 0.5 + 0.13, 0, (g) => { M(g, 'iron'); g.prism([[-wdt, -0.12], [wdt, -0.12], [wdt * 0.6, len * 0.7], [wdt * 1.8, len * 0.78], [0, len], [-wdt * 1.8, len * 0.78], [-wdt * 0.6, len * 0.7]], 0, 0.012); latheZ(g, 0, 0, 0, [[0.04, 0], [0.03, 0.03], [0, 0.035]], { seg: 8 }); }, (t) => ({ rz: -t * rate - 1 - rate * 900 }));
    hands(0.58, 0.018, TAU / 3600); hands(0.4, 0.024, TAU / 43200);
    R.geo((g, q) => {
      for (const s of [-1, 1]) { crock(g, s * 0.55, F.y, 0.72, 1, CROCKS[1], 1.5); crock(g, s * 0.85, F.y, 0.75, 0, CROCKS[0], 1.3); }
      flowers(g, 0, F.y, 0.72, q, { s: 1.5, n: 11, vase: 'pewter', vc: 1 });
      fireIrons(g, 1.95, 0.5); logBasket(g, -2.05, 0.45, 0);
      rug(g, 0, 2.9, 3.6, 2.6, 0, 'rug3');
    });
    for (const s of [-1, 1]) candelabra(R, s * 1.3, F.y, 0.7, 0, { light: false });
    R.solid(-2.05, 0.45, 0.6, 0.5, 0.4);
    // armchairs by the fire
    for (const s of [-1, 1]) {
      const x = s * 1.35, z = 2.9, yaw = PI + s * 0.75;
      R.prop(s < 0 ? 'civic_wing' : 'civic_wingl', x, 0, z, yaw, { tint: s < 0 ? [0.13, 0.2, 0.18] : [0.3, 0.16, 0.1] });
    }
    R.prop('civic_foot', -0.75, 0, 2.2, 0.7, { tint: [0.3, 0.24, 0.14] });
    R.geo((g, q) => { sideTable(g, 0.1, 3.9, 0.32, 0.6, 'oak2'); teapot(g, 0.05, 0.6, 3.9, 0.5); cup(g, 0.25, 0.6, 4.0); cup(g, -0.05, 0.6, 4.05, 2); });
    R.post(0.1, 3.9, 0.3, 0.6);
  });
  // flanking: longcase clock and a second dispensary
  Sd.e.at(CZ - 3.3, () => {
    R.solid(0, 0.17, 0.56, 0.34, 2.3);
    R.geo((g) => { g.in(0, 0, 0.06, 0, () => longcase(g, 'oak', { noPend: true })); tapestry(g, 'tap', 0, 3.3, 1.6, 2.15, 0.1); });
    wallSconce(R, -0.85, 2.1, 0, { light: 5, r: 6, out: 1.0, glow: 0.6 });
    R.mover(0, 1.5, 0.2, 0, (g) => { M(g, 'brass'); g.rod([0, 0, 0], [0, -0.5, 0], 0.006, 0.006, 4, false); latheZ(g, 0, -0.52, -0.01, [[0, 0], [0.07, 0.005], [0.06, 0.02], [0, 0.025]], { seg: 14 }); }, (t) => ({ rz: Math.sin(t * PI) * 0.12 }));
  });
  Sd.e.at(CZ + 3.3, () => {
    R.solid(0, 0.25, 2.0, 0.5, 2.6);
    R.geo((g, q) => { remedyCabinet(g, -1.0, 1.0, 2.5, q, { mat: 'oak2', glazed: true, gothic: true, bay: 1.0 }); tapestry(g, 'tap2', 0, 3.3, 1.6, 2.15, 0.1); });
  });
  // timber posts and a moulded string dressing the end walls
  R.geo((g) => {
    for (const S of [Sd.e, Sd.w]) S.g(g, CZ, () => {
      for (const s of [-1, 1]) {
        const a = S === Sd.e ? 1.3 : 0, b = HALF;
        M(g, 'htrim'); if (S === Sd.e) g.mould(s < 0 ? -b : a, s < 0 ? -a : b, 2.95, 'string', 0.07, 0.12);
        M(g, 'timber'); g.bmm(s * 4.85 - 0.12, 1.3, 0, s * 4.85 + 0.12, EAVE - 0.4, 0.16, 0.02);
        beamSweep(g, curve(6, (t) => [s * (4.8 - 0.7 * (1 - Math.cos(t * HP))), lerp(EAVE - 1.2, EAVE - 0.45, Math.sin(t * HP)), 0.08]), 0.14, 0.12, [0, 0, 1]);
      }
    });
    // the bare stretch of the north wall past the arcade
    Sd.n.g(g, 20.75, () => { framed(g, 'land1', 0, 4.2, 1.9, { f: 0.13 }); });
    Sd.s.g(g, 20.7, () => { framed(g, 'land2', 0, 3.0, 1.9, { f: 0.13 }); });
    Sd.w.g(g, CZ, () => { wallChart(g, 'herb1', -3.3, 3.2, 1.0, 1.37); wallChart(g, 'anat', 2.6, 3.0, 1.2, 1.65); });
    Sd.n.g(g, -11.2, () => { tapestry(g, 'tap2', 0, 3.0, 1.6, 2.2, 0.1); });
  });
  // remedy still in the north-east corner: the signature brew
  Sd.n.at(20.5, () => {
    R.solid(0, 0.4, 2.6, 0.8, 0.95);
    const c = cue(R, 0.5, 1.4, 0.45), st = R.state('brew', { k: 0 });
    R.geo((g, q) => {
      tableG(g, 0, 0.42, 2.6, 0.75, 0.9, 'oak2', { shelf: true, square: true, t: 0.06 });
      M(g, 'marble'); g.bb(0, 0.91, 0.42, 2.62, 0.03, 0.77, 0.008);
      const y = 0.925;
      // copper alembic
      g.in(0.5, y, 0.42, 0, () => {
        M(g, 'iron'); for (let i = 0; i < 3; i++) g.rod([Math.cos(i * 2.09) * 0.2, 0, Math.sin(i * 2.09) * 0.2], [Math.cos(i * 2.09) * 0.15, 0.22, Math.sin(i * 2.09) * 0.15], 0.012, 0.012, 4); g.torus(0, 0.22, 0, 0.16, 0.012, 14, 4);
        M(g, 'copper'); g.lathe([[0, 0.16], [0.12, 0.18], [0.2, 0.28], [0.2, 0.38], [0.12, 0.48], [0.06, 0.52], [0.07, 0.54], [0.1, 0.62], [0.07, 0.7], [0.02, 0.76], [0, 0.77]], { seg: 16, smooth: true });
        pipe(g, [[0.06, 0.68, 0], [0.3, 0.66, 0], [0.45, 0.55, 0]], 0.018, 6);
        g.tube(curve(40, (t) => [0.5 + Math.cos(t * 25) * 0.07, 0.55 - t * 0.3, Math.sin(t * 25) * 0.07]), 0.012, { seg: 4 });
        M(g, 'brass'); g.lathe([[0.1, 0.2], [0.12, 0.22], [0.12, 0.5], [0.11, 0.5]], { x: 0.5, seg: 12 }); g.cyl(0.5, 0, 0, 0.03, 0.03, 0.2, 6);
      });
      bottle(g, 1.12, y, 0.5, 1, REMEDY[2], 1.2, { glow: true });
      scales(g, -0.3, y, 0.3, 0.1); mortar(g, -0.75, y, 0.5); openBook(g, -0.3, y, 0.6, 0.2, 0.9);
      remedyRow(g, -1.25, -0.6, y, 0.2, 0.34, q, { glow: 0.5 });
      for (let i = 0; i < 6; i++) crock(g, -1.0 + i * 0.4, 0.213, 0.42, i % 2, CROCKS[i % 5], 1.8);
      // drying rack of herbs carried on the table itself
      M(g, 'oak'); g.bb(0, 2.6, 0.35, 2.6, 0.06, 0.06, 0.01); g.bb(0, 2.6, 0.75, 2.6, 0.06, 0.06, 0.01);
      for (const s of [-1.25, 1.25]) { g.bb(s, 1.75, 0.1, 0.07, 1.7, 0.07, 0.01); g.bb(s, 2.6, 0.45, 0.06, 0.06, 0.8, 0.01); g.bar([s, 2.15, 0.12], [s, 2.58, 0.6], 0.05); }
      M(g, 'oak2'); g.bb(-0.55, 1.55, 0.2, 1.4, 0.035, 0.24, 0.008); remedyRow(g, -1.2, 0.12, 1.568, 0.2, 0.32, q, { glow: 0.4 });
      M(g, 'oak'); g.bb(0.15, 1.25, 0.1, 0.05, 0.65, 0.05, 0.008);
      for (let i = 0; i < 12; i++) herbs(g, -1.1 + (i % 6) * 0.42 + (i > 5 ? 0.15 : 0), 2.55, i > 5 ? 0.75 : 0.35, q, 0.36 + q() * 0.14);
    });
    R.sprite('fire', 0.5, 0.93, 0.42, 0.1, 0.16, { i: 0.7, always: true });
    const wisp = R.sprite('wisp', 0.5, 1.65, 0.42, 0.25, 1.0, { color: [0.6, 0.9, 0.7], i: 0.25, a: 0.6, always: true });
    const puff = R.sprite('steam', 0.5, 1.6, 0.42, 0.4, 1.4, { color: [1, 0.8, 0.7], i: 0.3, a: 0.5, always: true }); puff.on = 0;
    light(R, 0.3, 1.9, 1.2, 6, 6);
    R.use(0.5, 1.3, 0.5, '熬制提神剂 Brew Pepperup Potion', (cx, s, W) => { st.k = 6; c.sound('bubbles', 0.6); c.puff([0.9, 0.85, 0.8], 16, 0.8); c.burst('steam', [1, 0.8, 0.7]); c.toast('提神剂咕嘟作响——喝下去耳朵会冒好几个小时的烟', 'The Pepperup simmers. Steam will pour from your ears for hours'); setSprite(W, puff, 1); }, { id: 'brew', r: 0.6 });
    R.update((dt, t, W) => { if (st.k > 0) { st.k -= dt; if (st.k <= 0) setSprite(W, puff, 0); } });
    void wisp;
    R.breakable('civic_crock', -1.1, 0.925, 0.62, 0, { tint: CROCKS[1] });
    R.movable('cauldron', -1.8, 0, 0.55, 0.3);
    R.spawn(-0.3, 1.5, PI);
  });
  // reading corner under the last window
  Sd.s.at(20.6, () => {
    R.solid(0, 0.25, 2.2, 0.5, 1.0);
    R.geo((g, q) => { bookcase(g, -1.1, 1.1, 0.95, { mat: 'oak2', base: 0.12, R: q, shelf: 0.42 }); flowers(g, -0.7, 1.12, 0.22, q, { s: 1.2 }); bookStack(g, 0.6, 1.12, 0.22, 3, q); hourglass(g, 0.2, 1.12, 0.2); });
    R.movable('book', -0.2, 1.12, 0.22, 0.3, { tint: BOOKS[2] });
  });
  R.at(18.4, 0, 4.3, PI - 0.5, () => { R.prop('civic_rocker', 0, 0, 0, 0, { tint: [0.3, 0.36, 0.45] }); R.shadow(0, 0, 0.55, 0.8, 0.35); });
  R.geo((g, q) => { potted(g, 17.3, 0, 4.7, 1.2, q, { k: 0 }); });
  R.post(17.3, 4.7, 0.3, 0.8);
  // a pair of lamps either side keeps the clock in view
  wardLamp(R, 19.4, 3.9, CZ - 2.3, { light: 12, r: 9 });
  wardLamp(R, 19.4, 3.9, CZ + 2.3, { light: 10, r: 9 });
  R.spawn(18.2, CZ, HP);
}

export const hospitalDef = {
  style: { wall: mat('lime'), trim: mat('htrim'), reveal: mat('htrim'), floor: mat('hfloor'), ceiling: 'custom', wallTop: EAVE + 0.05, ceilAt: (x, z) => roofY(z), dado: null, cornice: false, plinth: false, shafts: false, noTracery: true, plainWindows: true, winShape: 'pointed', winDepth: 0.6, tint: [1, 1, 1] },
  look: { min: 0.6, bounce: [0.028, 0.021, 0.016], day: 0.42, sun: 0, base: [0.008, 0.011, 0.02], grime: 0.25, haze: 0.005, topFall: 0.75 },
  reroute: true, fixtures: false, build,
};
