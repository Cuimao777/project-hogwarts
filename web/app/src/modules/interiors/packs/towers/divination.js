// The Divination classroom at the top of the North Tower.
import { candle, candles, candelabra, FIRE, corbel } from '../../lib.js';
import { TAU, PI, D2R, clamp, lerp, curve, smooth, opening, wrap, pol, p3, yawIn, yawOut, ringMap, coreInfo, arcMould, arcWall, arcSlab, annulus, onRing, atRing, chordR, turned, finial, ringV, hoop, discV, fitDisc, globe, limb, wrapMould, starPts, swag, tassel, roundCloth, cloth, bookStack, stampOf, put, mulc, fxAt, spriteI, pooled, LEATHERS, blade } from './util.js';
import { CHINTZ, JEWEL, CHINA, TABLE, LAMP_COLS, pillow, cushion, teacup, teapot, crystalBall, deck, cardSpread, scarfShade, hangingLamp, kettle, dresser } from './div_props.js';

const WOOD = 'oak_dark', MAH = 'mahogany', BRASS = 'towers_brass', GILT = 'towers_gilt';
const ROOF = { r: 7.9, eave: 4.3, top: 9.6 };
const roofY = (r) => ROOF.top - (ROOF.top - ROOF.eave) * Math.pow(clamp(r / ROOF.r, 0, 1), 1.15);
const divCeil = (x, z) => roofY(Math.hypot(x, z));
const CRIMSON = [0.36, 0.035, 0.04], WINE = [0.24, 0.03, 0.05], ROSE = [0.5, 0.12, 0.1], OCHRE = [0.55, 0.32, 0.1];
const LAMPC = [1.0, 0.36, 0.14];

// ------------------------------------------------------------------ roof & canopy
function buildRoof(R, phase) {
  R.geo((g, rnd) => {
    const N = 14;
    // boarded underside
    g.m('planks_dark').c(0.9, 0.75, 0.7);
    for (let i = 0; i < N; i++) {
      const a0 = phase + (i / N) * TAU, a1 = a0 + TAU / N;
      g.surf(2, 6, (u, v) => { const r = lerp(ROOF.r + 0.1, 0.3, v), a = lerp(a0, a1, u); return p3(a, r, roofY(r) + 0.05); }, { facing: [0, -1, 0], uv: (u, v, p) => [u * 3.5 * (1 - v * 0.9), v * 9], ao: (u, v) => 0.6 + 0.3 * Math.sin(u * PI) });
    }
    g.c(1);
    // wall plate
    g.m(WOOD); arcMould(g, ROOF.r + 0.02, 0, TAU, ROOF.eave - 0.3, [[0, 0], [0.3, 0], [0.34, 0.04], [0.34, 0.3], [0.3, 0.4], [0, 0.45]], 0.34, 0.45, { step: 0.8 });
    // principal rafters
    for (let i = 0; i < N; i++) {
      const a = phase + (i / N) * TAU;
      g.m(WOOD).jit(0.2);
      g.rib(curve(6, (t) => { const r = lerp(ROOF.r, 0.5, t); return p3(a, r, roofY(r) + 0.06); }), 0.24, 0.32, 'beam');
      // intermediate rafter
      const b = a + TAU / N / 2;
      g.rib(curve(4, (t) => { const r = lerp(ROOF.r, 3.2, t); return p3(b, r, roofY(r) + 0.06); }), 0.12, 0.16, 'beam');
      // curved brace and wall post
      onRing(g, a, ROOF.r - 0.02, 0, () => {
        g.sweep(curve(7, (t) => { const z = 1.5 * (1 - Math.cos(t * PI / 2)); return [0, lerp(ROOF.eave - 1.5, roofY(ROOF.r - 1.5) - 0.2, Math.sin(t * PI / 2)), z + 0.1]; }), [[-0.08, -0.1], [0.08, -0.1], [0.08, 0.1], [-0.08, 0.1]], { closed: true, side: [1, 0, 0] });
      });
    }
    g.c(1);
    // purlin rings
    for (const r of [5.6, 3.2]) { g.m(WOOD); for (let i = 0; i < N; i++) { const a = phase + (i / N) * TAU, b = a + TAU / N; g.bar(p3(a, r, roofY(r) - 0.12), p3(b, r, roofY(r) - 0.12), 0.18, 0.22, 0.02); } }
    // collar ties and king post
    const cy = roofY(3.2) - 0.3;
    for (let i = 0; i < 7; i++) { const a = phase + (i / 7) * TAU; g.bar(p3(a, 3.2, cy), p3(a, 0.2, cy), 0.16, 0.2, 0.02); g.bar(p3(a, 1.6, cy), p3(a, 0.15, cy + 1.3), 0.1, 0.12, 0.01); }
    g.lathe([[0, cy - 1.3], [0.12, cy - 1.1], [0.2, cy - 0.9], [0.12, cy - 0.7], [0.18, cy - 0.2], [0.18, ROOF.top]], { seg: 8 });
  }, 'roof');
}

/** Tented drapery: swags of cloth radiating from a central crown to the eaves. */
function buildCanopy(R, phase, skip) {
  const N = 14, rIn = 1.3, yIn = 5.6, rOut = 7.35, yOut = 3.95;
  R.geo((g, rnd) => {
    g.m(BRASS); hoop(g, 0, yIn, 0, rIn, 0.12, 0.05, 28); g.torus(0, yIn - 0.07, 0, rIn, 0.03, 28, 4);
    for (let i = 0; i < 6; i++) g.rod(p3((i / 6) * TAU, rIn, yIn), [0, roofY(3.2) - 1.2, 0], 0.012, 0.012, 4, false);
    for (let i = 0; i < N; i++) {
      const a0 = phase + (i / N) * TAU, a1 = a0 + TAU / N, am = (a0 + a1) / 2;
      const col = (i >> 1) % 2 ? [0.26, 0.025, 0.03] : [0.3, 0.07, 0.04];
      const sagK = 0.55 + rnd() * 0.25;
      g.m('towers_drape').c(col);
      // each gore is a swag spanning between two radial cords, billowing down in the middle
      const P = (u, v) => {
        const wdt = 0.5 + 0.5 * Math.sin(Math.min(1, v) * PI * 0.5) ** 1.2;
        const r = lerp(rIn, rOut, v), a = am + (u - 0.5) * (a1 - a0) * wdt;
        const base = lerp(yIn, yOut, Math.pow(v, 0.8)) - sagK * Math.sin(v * PI);
        const across = Math.sin(u * PI);
        const folds = 0.035 * Math.sin(u * PI * 10 + i) * across;
        return p3(a, r, base - (0.12 + 0.3 * v) * across * (0.4 + 0.6 * Math.sin(Math.min(1, v * 1.2) * PI * 0.5 + 0.3)) + folds);
      };
      if (!(skip && skip(am))) {
        if (i % 2 === 0) g.surf(16, 10, P, { facing: [0, -1, 0], twoSided: true, su: 2.5, sv: 6, ao: (u, v) => 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(u * PI * 10 + i)) * (0.6 + 0.4 * Math.sin(u * PI)) + 0.1 });
        // valance swag at the eave
        const A = p3(a0, rOut, yOut), B = p3(a1, rOut, yOut), L = Math.hypot(B[0] - A[0], B[2] - A[2]);
        g.in((A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2, yawIn(am), () => {
          g.m('towers_drape').c(i % 2 ? WINE : [0.28, 0.03, 0.035]);
          swag(g, -L / 2, L / 2, yOut + 0.02, 0.75, 0.05, { folds: 4, depth: 0.14, band: 0.6, twoSided: true, nu: 16, nv: 10 });
          g.m('towers_fringe').c(1);
          g.surf(16, 1, (u, v) => { const s = Math.pow(Math.sin(u * PI), 0.8); return [lerp(-L / 2, L / 2, u), yOut + 0.02 - 0.75 * s - 0.04 - (1 - v) * 0.1, 0.07 + 0.02 * s]; }, { facing: [0, 0, 1], twoSided: true, su: L, sv: 0.1 });
        });
      }
      // cord and tassel at each gather
      g.m('towers_fringe').c(0.8);
      if (i % 2 === 0 && !(skip && skip(am))) for (const u of [0, 1]) g.tube(curve(10, (v) => P(u, v)), 0.015, { seg: 4 });
      const q = p3(a0, rOut, yOut);
      g.rod(q, [q[0], q[1] - 0.5, q[2]], 0.012, 0.012, 4, false); tassel(g, q[0], q[1] - 0.5, q[2], 2.2);
      g.m(BRASS); g.ball(q[0], q[1], q[2], 0.06, 6);
      g.rod(q, p3(a0, ROOF.r - 0.3, ROOF.eave - 0.15), 0.015, 0.015, 4, false);
    }
    g.c(1);
  }, 'canopy');
  return { yIn, rIn };
}

// ------------------------------------------------------------------ curtains
function drawnCurtains(g, w, rnd, k) {
  const hw = w.ww / 2 + 0.45, top = ROOF.eave - 0.32, z = 0.32;
  const col = k % 2 ? [0.26, 0.025, 0.03] : [0.3, 0.035, 0.035];
  // backing so no daylight leaks around the folds; extends up behind the eave to cover the whole window
  g.m('velvet').c(mulc(col, 0.6)); g.vrect(-hw, 0, hw, w.y1 + 0.3, 0.16); g.c(1);
  g.m('towers_drape').c(col);
  const gap = k % 3 === 1 ? 0.05 : -0.04;
  cloth(g, -hw, -gap, 0.0, top, z, { folds: 7, amp: 0.07, ph: k, nv: 6, pool: 0.12 });
  cloth(g, gap, hw, 0.0, top, z + 0.02, { folds: 7, amp: 0.07, ph: k + 2, nv: 6, pool: 0.12 });
  // over-curtains tied back
  g.m(k % 2 ? 'towers_paisley' : 'towers_brocade').c(k % 2 ? [0.4, 0.16, 0.08] : [0.42, 0.26, 0.12]);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -hw - 0.25 : hw - 0.75, x1 = x0 + 1.0;
    cloth(g, x0, x1, 0.02, top, z + 0.16, { folds: 5, amp: 0.05, ph: k + s, nv: 10, anchor: s < 0 ? 0.1 : 0.9, gather: (v) => 0.35 + 0.65 * Math.min(1, Math.abs(v - 0.36) * (v > 0.36 ? 1.7 : 2.4)), pool: 0.08 });
  }
  g.c(1);
  for (const s of [-1, 1]) { const x = s * (hw + 0.25 - 0.27), y = top * 0.36; g.m('towers_fringe'); g.torus(x, y, z + 0.16, 0.17, 0.025, 12, 4); tassel(g, x - s * 0.15, y, z + 0.3, 1.8); }
  // pelmet
  g.m('towers_drape').c(WINE);
  const n = 3; for (let i = 0; i < n; i++) swag(g, lerp(-hw - 0.25, hw + 0.25, i / n), lerp(-hw - 0.25, hw + 0.25, (i + 1) / n), top + 0.05, 0.6, z + 0.26, { folds: 3, depth: 0.1, band: 0.55, nu: 10, nv: 8 });
  g.c(1);
  g.m(MAH); g.bmm(-hw - 0.3, top, 0.1, hw + 0.3, top + 0.14, z + 0.34, 0.02);
  g.m(GILT).c(0.8); g.bx(-hw - 0.3, top + 0.05, z + 0.34, hw + 0.3, top + 0.08, z + 0.35); g.c(1);
  for (let i = 0; i <= n; i++) tassel(g, lerp(-hw - 0.25, hw + 0.25, i / n), top - 0.02, z + 0.32, 1.6);
}

// ------------------------------------------------------------------ hearth
function hearth(R) {
  const w = 2.7, hw = w / 2, d = 0.85, h = 1.55, ow = 1.5, oh = 1.2;
  R.solid(0, d / 2, w + 0.2, d, 3, 0);
  R.solid(0, d + 0.25, w, 0.5, 0.3, 0, { walk: true, shadow: false });
  const kz = 0.62, ky = 0.5;
  R.geo((g, rnd) => {
    const pts = opening('segmental', ow, oh, 8, 0.3).map((p) => [p[0], p[1]]);
    // chimney breast
    g.m('brick').c(0.75, 0.65, 0.6);
    g.bx(-hw + 0.25, h, -0.3, hw - 0.25, 6.5, d - 0.3, 'yz');
    g.c(1);
    // surround body
    g.m('towers_stone').c(0.8, 0.7, 0.65);
    g.wallHole(-hw + 0.1, hw - 0.1, 0, h, pts, d - 0.05, {});
    for (const s of [-1, 1]) g.face([s * (hw - 0.1), 0, -0.3], [s * (hw - 0.1), 0, d - 0.05], [s * (hw - 0.1), h, d - 0.05], [s * (hw - 0.1), h, -0.3], [s, 0, 0]);
    g.c(1);
    // tiled slips
    g.m('tiles').c(0.42, 0.36, 0.34);
    const outer = pts.map((p) => [p[0] * 1.0 + Math.sign(p[0]) * 0.16 * Math.min(1, Math.abs(p[0]) / 0.3 + 0.0), p[1] + (p[1] > 0.5 ? 0.14 : 0)]);
    g.band(pts, outer, d - 0.06, d - 0.02, { back: false }); g.c(1);
    // firebox
    g.m('soot'); g.reveal(pts, d - 0.05, 0.1, { aoIn: 0.5 }); g.fill(pts, 0.1);
    // wooden mantel
    g.m(MAH);
    for (const s of [-1, 1]) {
      const x = s * (hw - 0.2);
      g.blk(x, 0, d, 0.36, 0.25, 0.22, 0.02, { skip: 'y' });
      g.blk(x, 0.25, d - 0.02, 0.28, h - 0.5, 0.14, 0.015);
      turned(g, x, 0.25, d + 0.06, h - 0.52, 0.06, 'col', 10);
      g.blk(x, h - 0.27, d + 0.02, 0.36, 0.27, 0.22, 0.02);
      g.in(x, h - 0.27, d + 0.05, 0, () => corbel(g, 0, 0, 0.16, 0.3, 0.14));
    }
    g.bmm(-hw + 0.3, h - 0.2, d - 0.06, hw - 0.3, h, d + 0.04, 0.015);
    g.m('towers_carved'); g.vrect(-0.8, h - 0.17, 0.8, h - 0.04, d + 0.045);
    g.m(MAH); wrapMould(g, hw, -0.2, d + 0.1, h - 0.04, 'ovolo', 0.08, 0.1);
    g.bmm(-hw - 0.1, h + 0.05, -0.2, hw + 0.1, h + 0.13, d + 0.2, 0.02);
    // mantel runner with fringe
    g.m('towers_velvet').c(0.22, 0.03, 0.04); g.bx(-hw + 0.1, h + 0.13, d - 0.25, hw - 0.1, h + 0.14, d + 0.215, 'y');
    cloth(g, -hw + 0.1, hw - 0.1, h - 0.02, h + 0.14, d + 0.215, { folds: 10, amp: 0.008, nv: 1, hem: (u) => -0.05 * Math.abs(Math.sin(u * PI * 6)) });
    g.c(1);
    // hearth slab and fender
    g.m('flags_dark'); g.bmm(-hw - 0.05, 0, 0.1, hw + 0.05, 0.05, d + 0.6, 0.015, { skip: 'y' });
    g.m(BRASS);
    const fpath = [[-hw + 0.25, 0.05, d + 0.12], [-hw + 0.25, 0.05, d + 0.45], [-hw + 0.4, 0.05, d + 0.52], [hw - 0.4, 0.05, d + 0.52], [hw - 0.25, 0.05, d + 0.45], [hw - 0.25, 0.05, d + 0.12]];
    g.sweep(fpath, [[-0.01, 0], [0.01, 0], [0.01, 0.14], [-0.01, 0.14]], { closed: true });
    g.tube(fpath.map((p) => [p[0], 0.24, p[2]]), 0.018, { seg: 6 });
    for (let i = 0; i <= 12; i++) g.cyl(lerp(-hw + 0.4, hw - 0.4, i / 12), 0.18, d + 0.52, 0.008, 0.008, 0.06, 4, 0);
    // grate, coals, logs
    g.m('towers_iron');
    for (let i = 0; i < 9; i++) { const x = lerp(-0.5, 0.5, i / 8); g.rod([x, 0.12, 0.68], [x, 0.36, 0.72], 0.012, 0.012, 4, false); }
    g.rod([-0.52, 0.34, 0.72], [0.52, 0.34, 0.72], 0.018, 0.018, 5); g.rod([-0.52, 0.14, 0.68], [0.52, 0.14, 0.68], 0.018, 0.018, 5);
    g.bx(-0.5, 0.12, 0.25, 0.5, 0.15, 0.68);
    for (const s of [-1, 1]) { g.cyl(s * 0.55, 0.05, 0.72, 0.025, 0.02, 0.45, 6); g.m(BRASS); g.ball(s * 0.55, 0.53, 0.72, 0.045, 8); g.m('towers_iron'); }
    g.m('coals'); g.ball(0, 0.2, 0.46, 0.45, 12, 0.3, 1.05, 0.5);
    g.m('bark').c(0.45); g.rod([-0.45, 0.3, 0.4], [0.4, 0.33, 0.55], 0.07, 0.06, 7); g.rod([-0.4, 0.34, 0.58], [0.42, 0.3, 0.36], 0.06, 0.065, 7); g.rod([-0.2, 0.4, 0.35], [0.3, 0.38, 0.5], 0.05, 0.05, 7); g.c(1);
    // crane for the kettle
    g.m('towers_iron');
    g.rod([-0.68, 0.3, 0.3], [-0.68, 1.15, 0.3], 0.02, 0.02, 6);
    g.rod([-0.68, 1.12, 0.3], [0.25, 1.12, kz + 0.05], 0.016, 0.016, 5);
    limb(g, [[-0.68, 0.8, 0.3], [-0.5, 1.0, 0.35], [-0.25, 1.12, 0.42]], 0.012, 0.012, 4, 3);
    g.rod([0.08, 1.12, kz], [0.08, ky + 0.53, kz], 0.01, 0.01, 4);
    // overmantel: celestial dial in a sunburst
    g.in(0, h + 1.15, d - 0.3, 0, () => {
      g.m(MAH); g.bmm(-0.95, -0.95, 0, 0.95, 0.95, 0.05, 0.02);
      g.m('towers_brocade').c(0.35, 0.08, 0.08); g.vrect(-0.85, -0.85, 0.85, 0.85, 0.055); g.c(1);
      g.m(GILT).c(0.9);
      for (let i = 0; i < 32; i++) g.in(0, 0, 0.07, [0, 0, (i / 32) * TAU], () => { const L = i % 2 ? 0.68 : 0.82; g.face([-0.035, 0.42, 0], [0.035, 0.42, 0], [0, L, 0.01], null, [0, 0, 1]); g.face([-0.035, 0.42, 0], [0, 0.42, 0.04], [0, L, 0.01], null, [-0.5, 0, 0.8]); });
      ringV(g, 0, 0, 0.1, 0.44, 0.05, 32, 6); g.c(1);
      g.m('chart').c(0.3, 0.24, 0.2); g.in(0, 0, 0.075, [PI / 2, 0, 0], () => fitDisc(g, 0, 0, 0, 0.42, 32, 0.46)); g.c(1);
      g.m(GILT).c(0.9); ringV(g, 0, 0, 0.085, 0.3, 0.01, 28, 3); ringV(g, 0, 0, 0.085, 0.16, 0.008, 20, 3);
      g.prism(starPts(8, 0.05, 0.13), 0.08, 0.1);
      for (let i = 0; i < 12; i++) g.in(0, 0, 0.085, [0, 0, (i / 12) * TAU], () => g.bx(-0.006, 0.31, 0, 0.006, 0.38, 0.01));
      g.c(1);
    });
    // fire irons and coal scuttle
    g.in(hw + 0.35, 0, d - 0.1, 0, () => {
      g.m('towers_copper'); g.lathe([[0, 0], [0.14, 0], [0.16, 0.05], [0.2, 0.3], [0.21, 0.36], [0.19, 0.36], [0.17, 0.28]], { seg: 14 });
      g.m('black'); g.ball(0, 0.28, 0, 0.17, 8, 0.4);
      g.m(BRASS); g.tube(curve(8, (t) => [Math.cos(t * PI) * 0.2, 0.34 + Math.sin(t * PI) * 0.18, 0]), 0.01, { seg: 4 });
    });
    g.in(-hw - 0.3, 0, d - 0.05, 0, () => {
      g.m(BRASS); g.lathe([[0.13, 0], [0.13, 0.03], [0.02, 0.06], [0.015, 0.75], [0.04, 0.78], [0, 0.84]], { seg: 8 });
      g.m('towers_iron'); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.rod([Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08], [Math.cos(a) * 0.08, 0.72, Math.sin(a) * 0.08], 0.008, 0.008, 4); }
      g.m(BRASS); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.ball(Math.cos(a) * 0.08, 0.74, Math.sin(a) * 0.08, 0.02, 6); g.rod([0, 0.7, 0], [Math.cos(a) * 0.08, 0.7, Math.sin(a) * 0.08], 0.008, 0.008, 3); }
    });
    R.fx.wallStain(0, h + 0.1, d + 0.0, 1.6, 0.5, 0.3);
    // mantel clutter
    const my = h + 0.14, d2 = R.d;
    put(d2, stampOf('dball0', (q) => crystalBall(q, 0.075, { seg: 10, cheap: true, col: [0.5, 0.55, 0.7] })), 0.55, my, d - 0.02, 0, 1.3);
    put(d2, stampOf('dpot0', (q) => teapot(q, { seg: 9, cheap: true, col: CHINA[0] })), -0.5, my, d - 0.02, 0.4, 1.1);
    // mantel clock
    d2.in(0, my, d - 0.05, 0, () => { d2.m(MAH); d2.prism([[-0.2, 0], [0.2, 0], [0.2, 0.12], ...curve(8, (t) => [Math.cos(t * PI) * 0.14, 0.14 + Math.sin(t * PI) * 0.16]), [-0.2, 0.12]], -0.07, 0.07, { bevel: 0.01 }); d2.m('parchment'); discV(d2, 0, 0.16, 0.073, 0.1, 16); d2.m(GILT); ringV(d2, 0, 0.16, 0.075, 0.105, 0.012, 16, 4); d2.m('black'); d2.bx(-0.004, 0.16, 0.075, 0.004, 0.24, 0.078); d2.bx(0, 0.156, 0.075, 0.06, 0.164, 0.078); });
    deck(d2, 0.85, my, d, 0.3, rnd, 1.5);
    // dried herb bundles hanging on the breast
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) herbs(d2, s * (hw - 0.3) + i * 0.08 * s, h + 2.0 - i * 0.1, d - 0.25, rnd, 0.8);
  }, 'hearth');

  const my = h + 0.14;
  candelabra(R, -1.05, my, d - 0.02, 0, { light: 4, r: 4.5 });
  candles(R, 1.1, my, d - 0.02, { light: false });
  R.breakable('vase', -0.78, my, d - 0.12, 0, { s: 0.55, tint: [0.8, 0.5, 0.5] });

  const fs = [R.sprite('fire', 0, 0.22, 0.4, 0.6, 0.85, { i: 1.4, min: 0.8 }), R.sprite('fire', 0.25, 0.22, 0.45, 0.4, 0.7, { i: 1.1, min: 0.8 }), R.sprite('fire', -0.28, 0.22, 0.45, 0.38, 0.65, { i: 1.1, min: 0.8 })];
  const l = R.light(0, 1.1, d + 1.6, { i: 40, r: 10, color: [1, 0.42, 0.15], flicker: 0.18, mode: 'fire', size: 0.7, keepR: true });
  R.glow(0, 0.04, d + 1.3, 2.6, [0, 1, 0], FIRE, 0.14, { min: 0.8 });
  R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
  R.emit(0, 0.4, 0.45, { rate: 4, velocity: [0, 0.8, 0.05], speed: 0.2, life: 1.2, size: 0.015, sizeEnd: 0.005, color: [1, 0.5, 0.15], alpha: 1, alphaEnd: 0, intensity: 3, radius: 0.3, turbulence: 0.4 });

  // the copper kettle
  const st = R.state('kettle', { boil: 0 });
  R.sprite('wisp', 0.08 + 0.38, ky + 0.31, kz, 0.1, 0.5, { i: 0.25, a: 0.6, color: [1, 0.85, 0.75], always: true });
  const fx = fxAt(R, 0.08, ky + 0.3, kz);
  R.mover(0.08, ky + 0.53, kz, 0, (g) => g.in(0, -0.53, 0, 0, () => kettle(g), 1.2), (t, dt) => {
    st.boil = Math.max(0, st.boil - dt * 0.2);
    const k = st.boil; return { rz: Math.sin(t * 1.3) * 0.015 + Math.sin(t * 40) * 0.02 * k, ry: Math.sin(t * 0.4) * 0.1 };
  }, { key: 'towers_kettle', id: 'kettle', useY: -0.25, r: 0.5, prompt: '烧水 Boil the kettle', use: () => { st.boil = 1; fx.sound('bubbles', 0.6); fx.burst('steam', [0.9, 0.85, 0.8], 0.4); fx.say('铜壶嘶嘶作响，喷出一大股蒸汽。', 'The copper kettle hisses and lets off a great plume of steam.'); } });
}

function herbs(g, x, y, z, rnd, s = 1) {
  put(g, stampOf('herbs' + ((rnd() * 3) | 0), (q, r) => {
    q.m('rope'); q.rod([0, 0, 0], [0, -0.15, 0], 0.006, 0.006, 3, false); q.torus(0, -0.17, 0, 0.025, 0.01, 6, 3);
    const col = r.pick([[0.3, 0.32, 0.16], [0.4, 0.33, 0.18], [0.32, 0.24, 0.3]]);
    q.m('foliage');
    for (let i = 0; i < 9; i++) { const a = i * 2.4, sp = 0.05 + r() * 0.08, L = 0.3 + r() * 0.15; q.c(mulc(col, 1.2 + r() * 0.6)); blade(q, [[Math.cos(a) * 0.01, -0.12, Math.sin(a) * 0.01], [Math.cos(a) * sp * 0.6, -0.12 - L * 0.5, Math.sin(a) * sp * 0.6], [Math.cos(a) * sp, -0.12 - L, Math.sin(a) * sp]], 0.03, [-Math.sin(a), 0, Math.cos(a)], { cupDir: [Math.cos(a), 0, Math.sin(a)] }); }
  }), x, y, z, rnd() * 6, s);
}

// ------------------------------------------------------------------ teacher's corner
function teacherChair(g) {
  // grand wingback in plum velvet with a fringed shawl over the back
  g.m(MAH); for (const sx of [-1, 1]) for (const sz of [-1, 1]) turned(g, sx * 0.33, 0, sz * 0.3, 0.16, 0.04, 'vase', 8);
  g.m('towers_velvet').c(0.12, 0.018, 0.04);
  g.soft(0, 0.27, 0, 0.84, 0.24, 0.78, 0.06, 0.01, 2);
  g.soft(0, 0.44, 0.06, 0.56, 0.14, 0.64, 0.06, 0.025, 2);
  g.in(0, 0.4, -0.32, [-0.14, 0, 0], () => {
    g.surf(20, 12, (u, v) => { const a = u * TAU, f = (q) => Math.sign(q) * Math.abs(q) ** 0.5, k = v > 0.75 ? Math.sqrt(Math.max(0, 1 - ((v - 0.75) / 0.25) ** 2)) : 1; const x = f(Math.cos(a)) * 0.42 * (0.3 + 0.7 * k); return [x, v * 1.05, -f(Math.sin(a)) * 0.11 * (0.3 + 0.7 * k) + 0.08 * (x / 0.42) ** 2]; }, { wrap: true, su: 1.8, sv: 1.05 });
    for (const s of [-1, 1]) g.in(s * 0.4, 0.55, 0.16, -s * 0.4, () => pillow(g, 0, 0, 0, 0.12, 0.6, 0.4, { nu: 12, nv: 8, e: 0.7, ev: 0.7 }));
    g.m(GILT); for (let j = 0; j < 4; j++) for (let i = -1; i <= 1; i++) if ((i + j) % 2 === 0) g.ball(i * 0.16, 0.3 + j * 0.15, 0.115 + 0.08 * ((i * 0.16) / 0.42) ** 2, 0.014, 5);
    // lace antimacassar
    g.m('towers_brocade').c(0.3, 0.2, 0.1);
    g.surf(8, 6, (u, v) => { const x = (u - 0.5) * 0.34 * (0.7 + 0.3 * Math.min(1, v * 3)), y = lerp(0.72, 1.0, v), k = Math.max(0, (y - 0.79) / 0.26); return [x, y, 0.125 - 0.07 * k * k + 0.08 * (x / 0.42) ** 2]; }, { facing: [0, 0, 1] });
    g.c(1);
  });
  g.m('towers_velvet').c(0.12, 0.018, 0.04);
  for (const s of [-1, 1]) { g.soft(s * 0.36, 0.5, 0.03, 0.16, 0.34, 0.74, 0.07, 0, 2); g.rod([s * 0.37, 0.68, -0.28], [s * 0.37, 0.68, 0.4], 0.095, 0.095, 10); }
  g.c(1);
  g.m('towers_brocade').c(0.4, 0.26, 0.1); g.in(-0.05, 0.68, -0.14, [1.25, 0.2, 0], () => cushion(g, 0.4, 0.14)); g.c(1);
}

function seerTable(R) {
  // larger draped table with the great crystal ball
  const r = 0.55, h = 0.72;
  R.post(0, 0, r, h);
  R.geo((g, rnd) => {
    g.m('towers_velvet').c(0.17, 0.025, 0.05); roundCloth(g, r, h, 0.66, { folds: 16, amp: 0.03, flare: 0.08 });
    g.m('towers_brocade').c(0.42, 0.27, 0.11); roundCloth(g, r + 0.015, h + 0.005, 0.12, { folds: 16, amp: 0.015, flare: 0.04, hem: (a) => 0.25 * Math.abs(Math.cos(a * 2.5)) ** 2 });
    g.c(1);
    for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; tassel(g, Math.cos(a) * (r + 0.07), h - 0.37, -Math.sin(a) * (r + 0.07), 0.9); }
    // stand: three gilt claws on a cushion
    g.m('towers_velvet').c(0.22, 0.025, 0.03); g.lathe([[0.2, h], [0.24, h + 0.04], [0.2, h + 0.08], [0, h + 0.07]], { seg: 16, smooth: true }); g.c(1);
    g.m(GILT);
    g.lathe([[0.14, h + 0.06], [0.15, h + 0.08], [0.08, h + 0.12], [0.1, h + 0.16], [0, h + 0.15]], { seg: 16 });
    for (let i = 0; i < 4; i++) g.in(0, h + 0.1, 0, (i / 4) * TAU + 0.4, () => limb(g, [[0, 0, 0.08], [0, 0.06, 0.14], [0, 0.15, 0.175], [0, 0.22, 0.165]], 0.02, 0.006, 5, 3));
    const d = R.d;
    cardSpread(d, 0.05, h + 0.012, 0.36, 0.1, rnd);
    deck(d, -0.36, h + 0.012, 0.12, 0.5, rnd, 1.4);
    d.in(0.36, h + 0.012, -0.12, 2, () => teacup(d, { col: CHINA[0] }), 1.2);
    d.in(-0.3, h + 0.012, -0.25, 0.5, () => teapot(d, { col: CHINA[0] }), 1.1);
  }, 'seertable');
  const by = h + 0.3, br = 0.16;
  const st = R.state('seer', { k: 0, n: 0 });
  let ph = 0;
  R.mover(0, by, 0, 0, (g) => {
    g.m('towers_orb');
    g.c(0.62, 0.58, 0.72); globe(g, 0, 0, 0, br, 28);
  }, (t, dt) => { st.k = Math.max(0, st.k - dt * 0.2); ph += dt * (0.3 + st.k * 3); return { ry: ph, y: st.k * 0.08 * Math.min(1, st.k * 4), s: 1 + st.k * 0.08 }; }, { key: 'towers_seerball' });
  const col = [0.85, 0.75, 0.95];
  const l = R.light(0, by + 0.5, 0, { i: 2.5, r: 4, color: col, mode: 'always', flicker: 0.05 });
  const halo = R.sprite('halo', 0, by, 0, 0.55, 0.55, { i: 0.25, color: col, always: true });
  const wisp = R.sprite('wisp', 0, by + 0.1, 0, 0.2, 0.8, { i: 0.05, color: col, always: true });
  const fx = fxAt(R, 0, by, 0);
  const fates = [['我看见了……一只不祥的大黑狗！', 'I see... a great black dog. The Grim, my dear!'], ['迷雾散开了。你会在意想不到的地方找到答案。', 'The mist clears. You will find your answer where you least expect it.'], ['小心红头发的陌生人。', 'Beware a red-haired stranger.'], ['你所惧怕的事，将在星期五发生。', 'That thing you dread will come to pass on Friday.'], ['天目今晚很疲惫……再来一杯茶吧。', 'The Inner Eye is weary tonight. Have another cup of tea.']];
  R.use(0, by, 0, '凝视水晶球 Gaze into the crystal ball', () => { st.k = 1; const f = fates[st.n++ % fates.length]; fx.sound('magic_chime', 0.6); fx.sound('ghost', 0.25); fx.burst('sparkle', col, 0.6, 0.1); fx.say(f[0], f[1]); }, { id: 'seer', r: 0.5 });
  R.update((dt, t, W) => { l.on = 1 + st.k * 3; spriteI(W, halo, 0.25 + st.k * 0.6); spriteI(W, wisp, 0.05 + st.k * 0.8); });
  candle(R, 0.3, h + 0.012, 0.25, { light: 2, r: 3.5 });
}

// ------------------------------------------------------------------ rugs
function rug(g, x, z, w, d, yaw, y, tint, mat = 'rug') {
  g.in(x, y, z, yaw, () => {
    g.m(mat).c(tint);
    // rug texture is 2:3 with the long side along v
    const [a, b] = w > d ? [d, w] : [w, d];
    g.in(0, 0, 0, w > d ? PI / 2 : 0, () => {
      g.fit([-a / 2, 0, b / 2], [a / 2, 0, b / 2], [a / 2, 0, -b / 2], [-a / 2, 0, -b / 2], [0, 1, 0]);
      g.m('towers_fringe').c(0.6, 0.5, 0.42);
      for (const s of [-1, 1]) g.face([-a / 2, -0.002, s * b / 2], [a / 2, -0.002, s * b / 2], [a / 2, -0.004, s * (b / 2 + 0.07)], [-a / 2, -0.004, s * (b / 2 + 0.07)], [0, 1, 0]);
    });
    g.c(1);
  });
}

// ------------------------------------------------------------------ main
export function buildDivination(R) {
  const map = ringMap(R), C = coreInfo(R);
  const coreA = C ? Math.atan2(C.z, C.x) : PI / 4;
  const hb = map.bayAt(coreA + 160.7 * D2R);
  const H = hb.a, YAW = yawIn(H); // stage frame: hearth toward -Z
  const cs = Math.cos(YAW), sn = Math.sin(YAW);
  const W2 = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
  const W3 = (x, y, z) => { const p = W2(x, z); return [p[0], y, p[1]]; };
  const toS = (x, z) => [x * cs - z * sn, x * sn + z * cs];
  const coreS = C ? toS(C.x, C.z) : [0, 99];
  const side = coreS[0] < 0 ? 1 : -1; // mirror so that +X is the open side near the entrance
  const X = (x) => x * side;

  const phase = H + PI / 14;
  buildRoof(R, phase);
  buildCanopy(R, phase, (a) => Math.abs(wrap(a - H)) < 0.2);

  // ---- walls: dado, curtains, dressers
  R.geo((g, rnd) => {
    g.m('panel_dark'); arcWall(g, R.r - 0.1, 0, TAU, 0, 1.0, { step: 0.8 });
    g.m(WOOD); arcMould(g, R.r - 0.09, 0, TAU, 0.95, 'dado', 0.07, 0.1, { step: 0.8 }); arcMould(g, R.r - 0.09, 0, TAU, 0, 'plinth', 0.06, 0.2, { step: 0.8 });
    annulus(g, R.r - 0.11, R.r, 1.04, { n: 60 });
    map.wins.forEach((w, k) => onRing(g, w.a, w.chord, 0, () => drawnCurtains(g, w, rnd, k)));
  }, 'walls');

  atRing(R, H, chordR(R.r, 2.9) - 0.05, 0, () => hearth(R));

  const nearCore = (x, z, m) => C && C.dist(x, z) < C.R + m;
  let di = 0;
  const lampSpots = [];
  for (const b of map.bays) {
    if (b === hb) continue;
    const p = pol(b.a, R.r - 0.6);
    if (nearCore(p[0], p[1], 1.6)) {
      // behind the stairwell: a hanging tapestry only
      R.geo((g) => onRing(g, b.a, chordR(R.r, 2.6), 1.3, () => { g.m('tapestry').c(1, 0.75, 0.7); g.surf(8, 4, (u, v) => [(u - 0.5) * 2.6, v * 2.2, 0.12 + 0.015 * Math.sin(u * 20)], { facing: [0, 0, 1], uv: (u, v) => [u, v] }); g.c(1).m(BRASS); g.rod([-1.45, 2.22, 0.12], [1.45, 2.22, 0.12], 0.02, 0.02, 6); }));
      continue;
    }
    const k = di++, w = 2.5, r = chordR(R.r - 0.1, w);
    atRing(R, b.a, r, 0, () => {
      R.solid(0, 0.24, w, 0.48, 2.4, 0);
      if (k === 3) {
        // a divan heaped with cushions under a draped alcove instead of a fifth dresser
        R.geo((g, rnd) => divan(g, rnd), 'divan');
        R.seat(-0.55, 0.5, 0, 'sofa', { height: 0.5 }); R.seat(0.55, 0.5, 0, 'sofa', { height: 0.5 });
        R.solid(0, 0.5, 2.3, 0.9, 0.5, 0);
      } else {
        R.geo((g, rnd) => dresser(g, w, 2.35, rnd, { seed: k, clearTop: k % 2 === 0 }), 'dresser' + k);
        if (k % 2 === 0) {
          R.prop('towers_tlamp' + (k % 4 ? 1 : 0), -0.85, 0.85, 0.25, 0);
          R.light(-0.6, 1.6, 0.9, { i: 6, r: 4.5, color: LAMPC, flicker: 0.04 });
          R.sprite('halo', -0.85, 1.17, 0.3, 0.45, 0.45, { i: 0.25, color: LAMPC });
          R.breakable('towers_teapot', -0.2, 0.85, 0.25, 0.3, { tint: CHINA[k % 5], s: 1.2 });
          R.breakable('towers_teacup', 0.2, 0.85, 0.3, 1, { tint: CHINA[1], s: 1.3 });
          R.breakable('towers_teacup', 0.42, 0.85, 0.22, 2, { tint: CHINA[0], s: 1.3 });
          R.breakable('jar', 0.85, 0.85, 0.22, 0, { tint: [0.5, 0.3, 0.15] });
          R.movable('book', 0.62, 0.85, 0.3, 0.2, { tint: LEATHERS[k] });
        } else {
          R.light(0, 3.0, 1.3, { i: 10, r: 5, color: LAMPC, flicker: 0.04, dir: [0, -0.8, -0.6], angle: 55 });
        }
        R.prop('towers_ball', 0.7, 2.47, 0.15, 0, { tint: [0.55, 0.5, 0.6] });
        R.breakable('vase', -0.75, 2.47, 0.15, 0, { s: 0.6, tint: [0.75, 0.55, 0.45] });
      }
    });
    // floor lamp beside alternate dressers
    const la = b.a + (k % 2 ? 1 : -1) * (1.75 / R.r), lp = pol(la, R.r - 0.75);
    if (!nearCore(lp[0], lp[1], 0.6)) lampSpots.push(lp);
  }

  // ---- stairwell dressing
  if (C) stairDress(R, C);

  // ---- seating
  const rnd = R.sub('seats');
  let ti = 0;
  const incense = [];
  R.at(0, 0, 0, YAW, () => {
    // rugs
    R.geo((g, r2) => {
      const T = [[1, 1, 1], [1, 1, 1], [1, 0.95, 0.9], [0.95, 0.9, 0.9], [0.85, 0.8, 0.8]], RM = ['towers_kilim4', 'towers_kilim', 'towers_kilim2', 'towers_kilim3', 'towers_kilim4'];
      const list = [[0, -4.6, 3.4, 2.4, 0.05], [0, -0.8, 2.0, 5.2, 0.02], [-3.6, -2.4, 3.0, 4.2, 0.5], [3.6, -2.4, 3.0, 4.2, -0.5], [-4.6, 1.6, 2.6, 3.6, -0.3], [4.4, 1.8, 2.8, 3.8, 0.35], [2.4, 4.6, 2.4, 3.2, 1.2], [-1.5, 1.6, 2.2, 3.0, 0.9]];
      list.forEach(([x, z, w, d, a], i) => rug(g, X(x), z, w, d, a * side, 0.006 + i * 0.0025, T[i % 5], RM[i % 5]));
    }, 'rugs');

    // teacher
    const tx = X(1.55), tz = -5.0;
    const tyaw = Math.atan2(-tx * 0.6, 4);
    R.at(tx, 0, tz, tyaw, () => {
      R.geo((g) => teacherChair(g), 'tchair');
      R.solid(0, 0, 0.85, 0.8, 1.2, 0);
      R.seat(0, 0.08, 0, 'chair', { height: 0.5, teacher: true });
      R.at(X(-0.15), 0, 1.15, 0, () => seerTable(R));
      R.prop('towers_flamp0', X(0.85), 0, -0.2, 0);
      R.light(X(0.85), 2.1, 0.3, { i: 6, r: 5, color: LAMPC, flicker: 0.04 });
      R.sprite('halo', X(0.85), 1.45, -0.2, 0.6, 0.6, { i: 0.25, color: LAMPC });
    });
    R.occupy(tx, tz + 0.6, 1.6, 2.6);
    // fireside: log basket, floor cushions, a tea trolley on the other side
    R.at(X(-1.9), 0, -5.3, X(0.6), () => {
      R.solid(0, 0, 0.9, 0.55, 0.9, 0);
      R.geo((g, r2) => teaTrolley(g, r2), 'trolley');
      R.breakable('towers_teacup', 0.25, 0.8, 0.1, 0, { tint: CHINA[2], s: 1.3 });
      R.breakable('bottle', -0.3, 0.8, -0.12, 0, { tint: [0.45, 0.15, 0.08] });
      candles(R, 0.28, 0.8, -0.13, { light: 3, r: 4 });
    });
    R.prop('towers_censer', X(-0.9), 0.05, -6.25, 0, { s: 1.3 });
    incense.push([X(-0.9), 0.4, -6.25]);

    // student clusters: [x, z, seats, openDir]
    const clusters = [
      [-2.7, -3.5, 'cpc'], [3.5, -2.9, 'cpc'],
      [-5.3, -2.0, 'pc'], [5.7, -0.9, 'cp'],
      [-2.45, -0.75, 'pcp'], [2.4, -0.1, 'cpp'],
      [-4.7, 1.3, 'cpc'], [4.9, 1.9, 'cpc'],
      [2.5, 3.7, 'pcp'],
    ];
    for (const [cx0, cz, kinds] of clusters) {
      const cx = X(cx0);
      const wp = W2(cx, cz);
      if (nearCore(wp[0], wp[1], 1.2)) continue;
      const k = ti++;
      // seats arranged on the side away from the teacher, so students half-face the front
      const toT = Math.atan2(tx - cx, tz - cz);
      const n = kinds.length;
      R.prop(k % 2 ? 'towers_teatable_b' : 'towers_teatable_a', cx, 0, cz, rnd() * TAU, { tint: JEWEL[(k * 3) % JEWEL.length] });
      const spread = n === 3 ? 1.75 : 1.9;
      const seatA = [];
      for (let i = 0; i < n; i++) {
        const a = toT + PI + (i - (n - 1) / 2) * spread + (rnd() - 0.5) * 0.2;
        const chair = kinds[i] === 'c', dist = chair ? 0.98 : 0.86;
        let sx = cx + Math.sin(a) * dist, sz = cz + Math.cos(a) * dist;
        const q = W2(sx, sz), rr = Math.hypot(q[0], q[1]);
        if (rr > R.r - 1.05 || nearCore(q[0], q[1], 0.6)) continue;
        const yaw = a + PI + (rnd() - 0.5) * 0.25;
        if (chair) R.prop(rnd() < 0.4 ? 'towers_chintz_b' : 'towers_chintz_a', sx, 0, sz, yaw, { tint: CHINTZ[(k + i * 2) % CHINTZ.length] });
        else R.prop(rnd() < 0.5 ? 'towers_pouf_a' : 'towers_pouf_b', sx, 0, sz, yaw, { tint: mulc(JEWEL[(k + i * 3 + 1) % JEWEL.length], 1.25) });
        seatA.push(a);
      }
      // table setting
      const ty = TABLE.h + 0.012;
      const kind = k % 3;
      if (kind !== 1) {
        R.prop('towers_ball', cx, ty, cz, rnd() * 6, { tint: [[0.5, 0.52, 0.68], [0.62, 0.5, 0.58], [0.5, 0.6, 0.6]][k % 3], s: 1.05 });
        if (k % 2 === 0) R.sprite('halo', cx, ty + 0.17, cz, 0.28, 0.28, { i: 0.18, color: [0.8, 0.75, 1], always: true });
      } else {
        R.prop('towers_teapot', cx + 0.05, ty, cz - 0.03, rnd() * 6, { tint: CHINA[k % 5], s: 1.15 });
        R.sprite('wisp', cx + 0.05, ty + 0.2, cz, 0.05, 0.3, { i: 0.12, a: 0.6, color: [1, 0.8, 0.7], always: true });
      }
      seatA.forEach((a, i) => {
        const px = cx + Math.sin(a + 0.25) * 0.29, pz = cz + Math.cos(a + 0.25) * 0.29;
        if (i === 0 && k % 3 === 1) R.breakable('towers_teacup', px, ty, pz, rnd() * 6, { tint: CHINA[(k + i) % 5], s: 1.25 });
        else R.prop('towers_teacup', px, ty, pz, rnd() * 6, { tint: CHINA[(k + i) % 5], s: 1.25 });
      });
      const fa = toT; // free side of the table
      const fx = cx + Math.sin(fa) * 0.27, fz = cz + Math.cos(fa) * 0.27;
      if (k % 3 === 0) candle(R, fx, ty, fz, { light: k % 2 ? false : 2, r: 3.5, bare: true });
      else if (k % 3 === 2) R.movable('book', fx, ty, fz, rnd() * 6, { tint: LEATHERS[k % 8] });
      else { R.prop('towers_censer', fx, ty, fz, 0, { s: 0.7 }); incense.push([fx, ty + 0.18, fz]); }
      R.geo((g, r2) => { const a = toT + 0.9 + (k % 2) * 3.5; if (kind === 1 || k % 2) cardSpread(R.d, cx + Math.sin(a) * 0.24, ty, cz + Math.cos(a) * 0.24, a + PI, r2); else deck(R.d, cx + Math.sin(a) * 0.27, ty, cz + Math.cos(a) * 0.27, a, r2); });
    }

    // incense haze
    incense.forEach(([x, y, z]) => {
      R.sprite('wisp', x, y, z, 0.18, 1.2, { i: 0.09, a: 0.8, color: [1, 0.6, 0.45], always: true });
      R.sprite('wisp', x, y + 0.5, z, 0.5, 1.8, { i: 0.04, a: 0.8, color: [1, 0.55, 0.4], always: true });
    });
    for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 1.5 + (i % 3) * 1.6; R.sprite('wisp', Math.cos(a) * r, 1.0 + (i % 2) * 0.7, Math.sin(a) * r - 0.8, 2.0, 2.8, { i: 0.04, a: 0.7, color: [1, 0.45, 0.3], always: true }); }
    R.geo(() => { R.fx.mist(0, 3.1, -0.5, 13, 13, [0.7, 0.35, 0.25], 0.2); R.fx.mist(0.5, 3.9, 0, 12, 12, [0.7, 0.3, 0.22], 0.18); });
    R.emit(0, 2.0, -0.5, { rate: 6, box: [5, 1.2, 5], velocity: [0.05, 0.03, 0.02], speed: 0.05, life: 8, size: 0.012, sizeEnd: 0.012, color: [1, 0.7, 0.5], alpha: 0.6, alphaEnd: 0, intensity: 1.2, fadeIn: 0.3, turbulence: 0.1 });

    // hanging lamps
    const hang = [[-2.7, -3.3, 2.45], [3.4, -2.8, 2.55], [-2.4, -0.7, 2.5], [2.4, -0.1, 2.6], [-4.6, 1.2, 2.45], [4.8, 1.9, 2.5], [2.5, 3.6, 2.6]];
    hang.forEach(([x0, z, y], i) => {
      const x = X(x0), wp = W2(x, z), top = divCeil(wp[0], wp[1]), col = i % 2 ? [1, 0.48, 0.2] : LAMPC;
      R.prop('towers_hlamp' + (i % 2), x, y, z, i * 1.7, { s: 1.1 });
      R.geo((g) => { g.m(BRASS); g.rod([x, y + 0.6, z], [x, top, z], 0.01, 0.01, 4, false); });
      R.sprite('halo', x, y + 0.15, z, 0.7, 0.7, { i: 0.3, color: LAMPC });
      R.light(x, y - 0.25, z, { i: 26, r: 4.5, color: col, flicker: 0.04, size: 0.3, dir: [0, -1, 0], angle: 58, vol: 0.5, keepR: true });
      if (i % 2 === 0) R.light(x, y + 0.5, z, { i: 2.5, r: 4, color: LAMPC, flicker: 0.04, size: 0.4 });
    });

    // scattered floor cushions and book piles near the edges
    const extras = [[-6.3, -0.2], [6.4, 1.0], [-6.2, -3.0], [0.9, 5.9], [-6.0, 3.3], [5.9, -3.0]];
    extras.forEach(([x0, z], i) => {
      const x = X(x0), wp = W2(x, z);
      if (nearCore(wp[0], wp[1], 0.8) || Math.hypot(x, z) > R.r - 0.9) return;
      if (!R.fits(x, z, 0.5, 0.5, 0, { gap: 0.3 })) return;
      if (i % 2) { R.geo((g, r2) => bookStack(R.d, x, 0.02, z, 6, 1.4, r2)); R.occupy(x, z, 0.4, 0.4); }
      else { R.prop('towers_cushion', x, 0.02, z, i, { tint: mulc(JEWEL[i], 1.3), s: 1.3 }); R.movable('towers_cushion', x + 0.05, 0.19, z, i + 0.7, { tint: mulc(JEWEL[i + 1], 1.3), s: 1.1 }); }
    });

    const m = C ? toS(R.stairs[0].x, R.stairs[0].z) : [0, 3];
    R.node(lerp(m[0], 0, 0.6) * 0.5, 0.6);
    R.spawn(X(0.3), -2.2, PI);
  });

  lampSpots.forEach((p, i) => {
    if (!R.fits(p[0], p[1], 0.4, 0.4, 0, { gap: 0.15 })) return;
    R.prop('towers_flamp' + (i % 2), p[0], 0, p[1], i);
    R.sprite('halo', p[0], 1.45, p[1], 0.6, 0.6, { i: 0.25, color: LAMPC });
    if (i < 4) R.light(p[0] * 0.92, 2.0, p[1] * 0.92, { i: 6, r: 5, color: LAMPC, flicker: 0.04 });
  });

  // central chandelier of scarved lamps
  R.geo((g, rnd) => {
    const y = 3.7;
    g.m(BRASS); g.rod([0, y + 0.6, 0], [0, roofY(3.2) - 1.5, 0], 0.02, 0.02, 5, false);
    hoop(g, 0, y + 0.5, 0, 1.0, 0.06, 0.03, 32);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.rod([0, y + 1.4, 0], p3(a, 1.0, y + 0.5), 0.01, 0.01, 4, false); const p = p3(a, 1.0, y - 0.25 - (i % 2) * 0.2); g.rod([p[0], p[1] + 0.55, p[2]], [p[0], y + 0.5, p[2]], 0.008, 0.008, 3, false); g.in(p[0], p[1], p[2], a, () => hangingLamp(g, i)); g.sag(p3(a, 1.0, y + 0.48), p3(a + TAU / 5, 1.0, y + 0.48), 0.25, 0.01, 8, 3); }
    g.in(0, y - 0.1, 0, 0, () => hangingLamp(g, 3), 1.3);
    // herb bundles and charms hung from the purlin
    for (let i = 0; i < 14; i++) { const a = phase + ((i + 0.5) / 14) * TAU; if (i % 2) continue; const p = p3(a + 0.1, 5.6, roofY(5.6) - 0.22); if (Math.abs(wrap(a - H)) < 0.3) continue; herbs(g, p[0], p[1], p[2], rnd, 1.3); }
  }, 'chand');
  R.sprite('halo', 0, 3.7, 0, 2.0, 2.0, { i: 0.12, color: LAMPC });
  R.light(0, 3.0, 0, { i: 7, r: 9, color: [1, 0.36, 0.18], flicker: 0.04, size: 0.8, vol: 0.6, keepR: true });
  R.light(0, 4.6, 0, { i: 6, r: 8, color: [1, 0.35, 0.2], flicker: 0.02, size: 0.8, keepR: true });

  // a sliver of daylight leaking through one curtain gap
  map.wins.forEach((w, k) => { if (k % 3 === 1) { const p = pol(w.a, R.r - 1.2); R.light(p[0], 2.4, p[1], { mode: 'day', i: 5, r: 6, color: [1, 0.45, 0.3], keep: true, flicker: 0, size: 1 }); } });

  // a slowly turning mobile of moons and stars
  R.mover(...W3(X(-1.3), 3.25, -2.3), 0, (g) => {
    g.m(GILT); g.torus(0, 0, 0, 0.5, 0.01, 24, 3); g.rod([-0.5, 0, 0], [0.5, 0, 0], 0.006, 0.006, 3, false); g.rod([0, 0, -0.5], [0, 0, 0.5], 0.006, 0.006, 3, false);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, L = 0.2 + ((i * 0.37) % 0.4), x = Math.cos(a) * 0.5, z = Math.sin(a) * 0.5; g.rod([x, 0, z], [x, -L, z], 0.003, 0.003, 3, false); g.in(x, -L - 0.07, z, -a, () => { if (i % 2) g.prism(starPts(5, 0.035, 0.08), -0.005, 0.005); else { const o = [...curve(8, (t) => [Math.cos(t * PI * 1.3 - 2) * 0.08, Math.sin(t * PI * 1.3 - 2) * 0.08]), ...curve(8, (t) => [0.03 + Math.cos((1 - t) * PI * 1.0 - 1.57 + 0.04) * 0.05, Math.sin((1 - t) * PI - 1.57) * 0.07])]; g.prism(o, -0.005, 0.005); } }); }
  }, (t) => ({ ry: t * 0.15, y: Math.sin(t * 0.8) * 0.02 }), { key: 'towers_mobile' });
  R.geo((g) => { const p = W3(X(-1.3), 3.25, -2.3); g.m(BRASS); g.rod(p, [p[0], divCeil(p[0], p[2]), p[2]], 0.006, 0.006, 3, false); });

  R.view(W3(X(0.1), 1.9, 2.9), W3(X(0.2), 1.5, -5), 78);
  R.view(W3(X(-0.6), 2.2, -3.4), W3(X(2.2), 1.0, 4.0), 78);
  R.view(W3(X(-0.6), 1.5, -2.6), W3(X(0.6), 1.1, -6.5), 62);
}

function teaTrolley(g, rnd) {
  g.m(MAH);
  for (const y of [0.25, 0.78]) { g.bb(0, y, 0, 0.9, 0.035, 0.52, 0.01); g.m(BRASS); for (const s of [-1, 1]) { g.rod([-0.44, y + 0.07, s * 0.25], [0.44, y + 0.07, s * 0.25], 0.008, 0.008, 4); } g.m(MAH); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { turned(g, sx * 0.42, 0.08, sz * 0.23, 0.8, 0.02, 'slim', 6); g.m(BRASS); g.ball(sx * 0.42, 0.05, sz * 0.23, 0.045, 6); g.m(MAH); }
  g.m('towers_china').c(1, 0.85, 0.85);
  // cake stand
  g.in(-0.02, 0.8, 0.05, 0, () => { for (const [y, r] of [[0, 0.15], [0.14, 0.11], [0.26, 0.07]]) g.lathe([[0, y], [r, y + 0.01], [r, y + 0.02], [0, y + 0.015]], { seg: 14 }); g.m(GILT); g.cyl(0, 0, 0, 0.008, 0.008, 0.34, 5); g.ball(0, 0.35, 0, 0.015, 6);
    for (let i = 0; i < 6; i++) { g.m('food').c(i % 2 ? [0.9, 0.6, 0.6] : [0.8, 0.6, 0.35]); const a = i * 1.047; g.cyl(Math.cos(a) * 0.1, 0.018, Math.sin(a) * 0.1, 0.025, 0.025, 0.035, 6); } for (let i = 0; i < 4; i++) { const a = i * 1.57; g.c(0.5, 0.3, 0.2); g.cyl(Math.cos(a) * 0.065, 0.158, Math.sin(a) * 0.065, 0.022, 0.022, 0.03, 6); } g.c(1); });
  for (let i = 0; i < 4; i++) g.in(-0.3 + i * 0.2, 0.27, (i % 2) * 0.15 - 0.07, i, () => teacup(g, { col: CHINA[i], tea: false, seg: 8 }), 1.2);
}

function divan(g, rnd) {
  g.m(MAH); g.bmm(-1.15, 0.1, 0.05, 1.15, 0.3, 0.95, 0.02);
  for (const sx of [-1, 1]) for (const z of [0.12, 0.88]) turned(g, sx * 1.08, 0, z, 0.12, 0.04, 'vase', 6);
  g.m('towers_velvet').c(0.25, 0.04, 0.05); g.soft(0, 0.4, 0.5, 2.3, 0.22, 0.92, 0.08, 0.03, 2);
  g.m('towers_fringe').c(1); g.bx(-1.15, 0.12, 0.955, 1.15, 0.3, 0.965);
  for (const s of [-1, 1]) { g.m('towers_brocade').c(0.6, 0.38, 0.15); g.rod([s * 1.0, 0.64, 0.12], [s * 1.0, 0.64, 0.9], 0.14, 0.14, 12); tassel(g, s * 1.0, 0.64, 0.92, 1); }
  for (let i = 0; i < 7; i++) { g.m(i % 2 ? 'towers_brocade' : 'velvet').c(mulc(JEWEL[i % 7], 1.3)); g.in(-0.75 + i * 0.25 + (rnd() - 0.5) * 0.1, 0.72 + (i % 2) * 0.05, 0.25 + (i % 2) * 0.12, [1.2 + rnd() * 0.3, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.4], () => cushion(g, 0.46, 0.16)); }
  g.c(1);
  // backdrop hanging and canopy
  g.m('tapestry').c(1, 0.8, 0.75); g.fitV(-1.2, 0.9, 1.2, 3.1, 0.06); g.c(1);
  g.m(MAH); g.bmm(-1.35, 3.2, 0, 1.35, 3.32, 0.9, 0.02);
  g.m('towers_drape').c(CRIMSON);
  for (const s of [-1, 1]) { cloth(g, s < 0 ? -1.4 : 0.7, s < 0 ? -0.7 : 1.4, 0, 3.22, 0.9, { folds: 4, amp: 0.05, nv: 8, anchor: s < 0 ? 0 : 1, gather: (v) => 0.3 + 0.7 * Math.min(1, Math.abs(v - 0.4) * 2), twoSided: true }); }
  swag(g, -1.35, 0, 3.25, 0.5, 0.95, { folds: 3, band: 0.45, nu: 10, nv: 8 }); swag(g, 0, 1.35, 3.25, 0.5, 0.95, { folds: 3, band: 0.45, nu: 10, nv: 8 });
  g.c(1); tassel(g, 0, 3.2, 1.0, 1.8);
  for (const s of [-1, 1]) tassel(g, s * 1.25, 1.3, 1.0, 1.6);
}

function stairDress(R, C) {
  const a0 = C.mouth + C.gap, a1 = C.mouth + TAU - C.gap;
  const inside = (p, m) => Math.hypot(p[0], p[2]) < R.r - m;
  const posts = [a0 + 0.03, a1 - 0.03].map((a) => C.P(a, C.R + 0.2, 0));
  { const q = C.P(C.mouth + PI * 0.8, C.R + 0.5, 3.0); if (inside(q, 0.3)) R.light(q[0], q[1], q[2], { i: 8, r: 6, color: LAMPC, flicker: 0.04, keepR: true }); }
  posts.forEach((p, i) => {
    R.post(p[0], p[2], 0.15, 2.6);
    R.sprite('halo', p[0], 2.75, p[2], 0.6, 0.6, { i: 0.28, color: LAMPC });
    if (i === 0) R.light(p[0] * 0.9, 2.4, p[2] * 0.9, { i: 6, r: 5.5, color: LAMPC });
  });
  R.geo((g) => {
    // timber curb like the rim of a great trapdoor
    g.m(WOOD); arcSlab(g, C.R + 0.0, C.R + 0.32, a0 - 0.05, a1 + 0.05, 0, 0.08, { cx: C.x, cz: C.z, outer: true, bottom: false, step: 0.4 });
    g.m(BRASS).c(0.8);
    const ring = []; for (let i = 0; i <= 36; i++) { const p = C.P(lerp(a0, a1, i / 36), C.R + 0.12, 1.03); if (inside(p, 0.25)) ring.push(p); }
    if (ring.length > 2) g.tube(ring, 0.03, { seg: 6 });
    g.c(1);
    // draped fabric swags hung on the guard rail
    const nseg = 7;
    for (let i = 0; i < nseg; i++) {
      const b0 = lerp(a0 + 0.1, a1 - 0.1, i / nseg), b1 = lerp(a0 + 0.1, a1 - 0.1, (i + 1) / nseg);
      const A = C.P(b0, C.R + 0.2, 0), B = C.P(b1, C.R + 0.2, 0); if (!inside(A, 0.4) || !inside(B, 0.4)) continue;
      const L = Math.hypot(B[0] - A[0], B[2] - A[2]);
      g.in((A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2, yawOut((b0 + b1) / 2), () => { g.m('towers_drape').c(i % 2 ? CRIMSON : WINE); swag(g, -L / 2, L / 2, 0.98, 0.5, 0.06, { folds: 3, depth: 0.06, band: 0.45, nu: 8, nv: 6, twoSided: true }); g.c(1); tassel(g, -L / 2, 0.98, 0.1, 1.3); });
    }
    // lamp posts flanking the way in
    for (const p of posts) {
      g.m(MAH); g.lathe([[0.16, 0], [0.16, 0.15], [0.1, 0.22], [0.08, 0.9], [0.11, 1.0], [0.07, 1.1], [0.05, 2.5], [0.09, 2.6]], { x: p[0], z: p[2], seg: 10 });
      g.in(p[0], 2.6, p[2], 0, () => scarfShade(g, 0.2, 0.26, LAMP_COLS[0][0], LAMP_COLS[0][1], { seg: 16, tail: 0.7 }));
      g.m(BRASS); finial(g, p[0], 2.87, p[2], 0.1, 0.025, 6);
    }
    // cap on the old newel
    g.m(BRASS); g.lathe([[C.r0 + 0.03, 1.0], [C.r0 + 0.06, 1.05], [C.r0 + 0.06, 1.12], [C.r0, 1.14]], { x: C.x, z: C.z, seg: 14 });
  }, 'stairwell');
}

export const divDef = pooled({
  style: { wall: 'towers_wall', trim: 'oak_dark', surround: 'oak_dark', reveal: 'oak_dark', floor: 'boards_dark', ceiling: 'custom', wallTop: 6.2, ceilAt: divCeil, cornice: false, plinth: false, dado: null, tint: [1, 1, 1], noShafts: true, plainWindows: true, glassTint: [0.5, 0.15, 0.1] },
  look: { min: 0.85, bounce: [0.06, 0.02, 0.012], day: 0.01, sun: 0, base: [0.006, 0.002, 0.002], fill: [0, 0, 0], haze: 0.03, topFall: 0.4, grime: 0.5 },
  reroute: true, fixtures: false,
  build: buildDivination,
}, 0.6, 2.0, 0.3);
