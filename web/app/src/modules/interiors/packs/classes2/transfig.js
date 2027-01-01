// Transfiguration classroom: a long timber-roofed hall of orderly desks facing a wall of blackboards.
import { candle, candelabra, corbel, column } from '../../lib.js';
import { PI, HP, TAU, c2, AMBER, WARM, MOON, ART, clamp, lerp, curve, jit, limb, turned, finial, frame, panel, wrapMould, ringZ, discV, zAxis, artV, artDiscV, runnerX, books, bookStack, quill, opening, shift, stroke, circ, winOut, spans, fxAt, pooled, LEATHERS } from './util.js';
import { masterChair, sternDesk, oakTable, sideboard, bookPress, wainscot, painting, chart, banner, rug, pillarCandles, corona, wallSconce, floorCandelabrum, wand, spectacles, paperStack, lecternG, openTome } from './furn.js';
import { DESK, HALF_PROPS, boxCage } from './kit.js';
import * as B from './beasts.js';
import { morphPedestal } from './morph.js';

const X0 = -14.36, X1 = 14.36, Z0 = -5.3, Z1 = 5.7, CZ = 0.2, HW = 5.5, H = 9.6;
const PITCH = 3.8825, WX = [-7.29, -7.29 + PITCH, 0.475, 0.475 + PITCH, 8.24];
const TRUSS = [-9.23, -5.35, -1.47, 2.41, 6.29, 10.18];
const EAVE = 8.45;
const roofY = (x, z) => { const t = clamp(Math.abs(z - CZ) / HW, 0, 1); return EAVE + (H - EAVE - 0.05) * (1 - t * t * 0.85 - t * 0.15); };

export function preTransfig(W) {
  for (const x of [WX[1], WX[3]]) W.addWindow('transfiguration_classroom', x, Z1, { w: 2.0, h: 6.6, sill: 1.4, shape: 'round' });
}

// ------------------------------------------------------------------ roof
function roof(g) {
  const T = c2('timber');
  g.m(c2('roofb')).c(0.9);
  g.surf(16, 8, (u, v) => { const z = lerp(Z0, Z1, u), x = lerp(X0, X1, v); return [x, roofY(x, z), z]; }, { facing: [0, -1, 0], uv: (u, v, p) => [p[2], p[0]], ao: (u) => 0.65 + 0.3 * Math.sin(u * PI) });
  g.c(1).m(T);
  // purlins and rafters
  for (const k of [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]) { const z = CZ + k * HW, y = roofY(0, z); g.bmm(X0, y - 0.24, z - 0.1, X1, y + 0.02, z + 0.1, 0.02); }
  g.bmm(X0, H - 0.4, CZ - 0.14, X1, H, CZ + 0.14, 0.02);
  for (let x = X0 + 0.5; x < X1; x += 0.97) { g.jit(0.2, 0.85); g.rib(curve(8, (t) => { const z = lerp(Z0, Z1, t); return [x, roofY(x, z) + 0.01, z]; }), 0.1, 0.12, 'beam'); }
  g.c(1);
  // wall plates
  for (const s of [-1, 1]) { const z = CZ + s * HW; g.bmm(X0, EAVE - 0.3, Math.min(z, z - s * 0.22), X1, EAVE + 0.1, Math.max(z, z - s * 0.22), 0.02); }
  const sec = (w, d) => [[-w / 2, -d / 2 + 0.03], [-w / 2 + 0.03, -d / 2], [w / 2 - 0.03, -d / 2], [w / 2, -d / 2 + 0.03], [w / 2, d / 2 - 0.03], [w / 2 - 0.03, d / 2], [-w / 2 + 0.03, d / 2], [-w / 2, d / 2 - 0.03]];
  const beam = (pts, w = 0.26, d = 0.3) => g.sweep(pts, sec(w, d), { closed: true, side: [1, 0, 0], caps: true });
  const all = [X0 + 0.16, ...TRUSS, X1 - 0.16];
  for (const x of all) {
    const end = x < X0 + 1 || x > X1 - 1;
    g.m(T).jit(0.1);
    const P = (o, y) => [x, y, CZ + o];
    // principal rafter under the boards
    beam(curve(10, (t) => { const z = lerp(Z0 + 0.05, Z1 - 0.05, t); return [x, roofY(x, z) - 0.16, z]; }), 0.3, 0.34);
    if (end) continue;
    for (const s of [-1, 1]) {
      const w0 = s * (HW - 0.14), hb = s * (HW - 1.75);
      beam([P(w0, 4.9), P(w0, EAVE)], 0.3, 0.26);                       // wall post
      beam([P(s * HW, 6.55), P(hb - s * 0.1, 6.55)], 0.3, 0.34);        // hammerbeam
      beam(curve(8, (t) => { const a = t * HP; return P(w0 - s * 1.45 * (1 - Math.cos(a)), 5.0 + 1.45 * Math.sin(a)); }), 0.22, 0.24);
      beam([P(hb, 6.6), P(hb, roofY(x, CZ + hb) - 0.2)], 0.26, 0.26);   // hammer post
      // great arch brace
      beam(curve(10, (t) => { const a = t * HP; return P(hb * Math.cos(a) * (1 - 0.0) , 6.75 + 1.75 * Math.sin(a) * (1 - 0.12 * t) + 0.2 * t); }), 0.24, 0.3);
      // spandrel struts
      beam([P(s * (HW - 0.9), 6.7), P(s * (HW - 0.9), roofY(x, CZ + s * (HW - 0.9)) - 0.2)], 0.14, 0.14);
      beam([P(hb, 7.6), P(s * (HW - 0.9), 6.7)], 0.12, 0.12);
      beam([P(hb * 0.55, 8.2), P(hb * 0.55, roofY(x, CZ + hb * 0.55) - 0.2)], 0.14, 0.14);
      beam([P(hb, 8.0), P(hb * 0.55, 8.75)], 0.12, 0.12);
      // pendant
      g.m(T); turned(g, x, 5.85, CZ + hb, 0.55, 0.13, 'drop', 8);
      g.m(c2('gilt')).c(0.7); g.ball(x, 5.86, CZ + hb, 0.05, 6); g.c(1);
      // stone corbel
      g.m(c2('trim')); g.in(x, 0, CZ + s * HW, s > 0 ? PI : 0, () => { corbel(g, 0, 4.95, 0.46, 0.7, 0.36); g.blk(0, 4.9, 0.2, 0.5, 0.1, 0.42, 0.02); });
      g.m(T);
    }
    beam([P(-HW + 1.75, 8.72), P(HW - 1.75, 8.72)], 0.26, 0.26); // collar
    beam([P(0, 8.7), P(0, H - 0.2)], 0.24, 0.24);
    turned(g, x, 8.15, CZ, 0.5, 0.14, 'drop', 8);
    g.m(c2('gilt')).c(0.75); for (const e of [-1, 1]) g.in(x + e * 0.14, 8.72, CZ, e * HP, () => zAxis(g, 0, 0, 0, () => g.lathe([[0.16, 0], [0.12, 0.04], [0, 0.08]], { seg: 8, rmod: (t) => 1 + 0.2 * Math.cos(t * TAU * 4) }))); g.c(1);
  }
  g.c(1);
}

// ------------------------------------------------------------------ blackboards
function blackboard(g, x, y, w, h, art, z = 0.1) {
  g.m(c2('oakd')); g.bmm(x - w / 2 - 0.1, y - 0.1, z - 0.08, x + w / 2 + 0.1, y + h + 0.1, z, 0.015);
  frame(g, x - w / 2, y, x + w / 2, y + h, z, 0.12, 0.06);
  g.m(c2('board')); artV(g, art, x - w / 2, y, x + w / 2, y + h, z + 0.005);
  g.m(c2('oak')); g.bmm(x - w / 2 - 0.1, y - 0.16, z - 0.05, x + w / 2 + 0.1, y - 0.11, z + 0.16, 0.01); g.bmm(x - w / 2 - 0.1, y - 0.12, z + 0.14, x + w / 2 + 0.1, y - 0.08, z + 0.165, 0.005);
  g.m(c2('chalk')); for (let i = 0; i < 6; i++) { const cx = x - w * 0.4 + ((i * 0.37) % 0.8) * w; g.rod([cx, y - 0.1, z + 0.08], [cx + 0.08, y - 0.1, z + 0.1], 0.009, 0.009, 5); }
  g.m(c2('oak')); g.bb(x + w * 0.3, y - 0.075, z + 0.08, 0.16, 0.04, 0.07, 0.008); g.m('cloth_black'); g.bx(x + w * 0.3 - 0.08, y - 0.11, z + 0.045, x + w * 0.3 + 0.08, y - 0.095, z + 0.115);
}
// ------------------------------------------------------------------ the great mirror
function greatMirror(R) {
  const w = 2.5, h = 4.6, y0 = 0.55;
  R.solid(0, 0.3, w + 0.9, 0.6, 3);
  R.geo((g) => {
    const pts = shift(opening('round', w, h, 12), 0, y0);
    // plinth
    g.m(c2('oakd')); g.bmm(-w / 2 - 0.45, 0, 0, w / 2 + 0.45, 0.42, 0.5, 0.02, { skip: 'y' }); wrapMould(g, w / 2 + 0.45, 0, 0.5, 0.4, 'ovolo', 0.05, 0.1); g.bmm(-w / 2 - 0.45, 0.4, 0, w / 2 + 0.45, 0.5, 0.5, 0.01);
    for (let i = -1; i <= 1; i++) panel(g, i * 1.05, 0.21, 0.5, 0.9, 0.26, 0.02);
    g.m(c2('oakd')); g.prism(shift(opening('round', w + 0.3, h + 0.15, 12), 0, y0 - 0.06), 0, 0.12, { back: false });
    g.m(c2('mirror')).c(0.8); g.fill(pts, 0.13);
    g.m(c2('gilt')).c(0.85);
    g.archMould(pts, 'archivolt', 0.3, 0.16, 0.12);
    g.archMould(shift(opening('round', w - 0.02, h - 0.01, 12), 0, y0), [[0, 0], [0, 0.6], [0.5, 1], [1, 0.3]].map(([a, b]) => [a * 0.06 - 0.02, b * 0.06]), 0.06, 0.06, 0.13);
    g.bmm(-w / 2 - 0.3, y0 - 0.06, 0.1, w / 2 + 0.3, y0 + 0.02, 0.3, 0.02);
    // beading and crest
    const outer = shift(opening('round', w + 0.62, h + 0.31, 16), 0, y0);
    for (let i = 1; i < outer.length - 1; i += 1) g.ball(outer[i][0], outer[i][1], 0.16, 0.035, 6);
    for (const s of [-1, 1]) for (let y = y0 + 0.2; y < y0 + h - w / 2; y += 0.22) g.ball(s * (w / 2 + 0.31), y, 0.16, 0.035, 6);
    const cy = y0 + h + 0.3;
    for (const s of [-1, 1]) {
      limb(g, [[0, cy + 0.1, 0.18], [s * 0.4, cy + 0.25, 0.18], [s * 0.8, cy + 0.05, 0.18], [s * 0.95, cy - 0.2, 0.18], [s * 0.8, cy - 0.28, 0.18], [s * 0.72, cy - 0.15, 0.18]], 0.05, 0.025, 6, 4);
      limb(g, [[s * 0.1, cy + 0.05, 0.2], [s * 0.3, cy + 0.45, 0.2], [s * 0.15, cy + 0.6, 0.2]], 0.04, 0.02, 6, 4);
      // flanking pilasters with urns
      const px = s * (w / 2 + 0.36);
      g.m(c2('oakd')); g.blk(px, 0.5, 0.3, 0.2, 0.5, 0.2, 0.015); g.m(c2('gilt')).c(0.85); turned(g, px, 1.0, 0.3, 0.4, 0.08, 'vase', 10); finial(g, px, 1.4, 0.3, 0.2, 0.05);
    }
    zAxis(g, 0, cy + 0.22, 0.14, () => { g.lathe([[0.26, 0], [0.24, 0.06], [0.18, 0.08], [0, 0.1]], { seg: 20 }); });
    g.c(1).m(c2('greenwood')); discV(g, 0, cy + 0.22, 0.245, 0.17, 20);
    g.m(c2('gilt')); g.in(0, cy + 0.22, 0.25, 0, () => { stroke(g, [[0, -0.12], [0.11, 0.07], [-0.11, 0.07], [0, -0.12]], 0.02); stroke(g, circ(0, 0.01, 0.05, 14), 0.018); });
    finial(g, 0, cy + 0.45, 0.18, 0.4, 0.07, 8);
    g.c(1);
  });
  const fx = fxAt(R, 0, 1.8, 0.4);
  const lines = [['镜中的你衣领一丝不乱——镜子似乎很满意。', 'Your collar sits perfectly straight in the glass. The mirror seems satisfied.'], ['“变形术容不得半点马虎。”镜框上的刻字闪了一下。', '"Transfiguration tolerates no sloppiness." The engraving on the frame glints.'], ['有那么一瞬，镜子里蹲着一只虎斑猫。', 'For an instant, a tabby cat sits in the reflection.']];
  R.use(0, 1.6, 0.4, '照镜子 Look in the great mirror', (c, s) => { s.n = ((s.n ?? -1) + 1) % lines.length; fx.sound('magic_chime', 0.35); fx.burst('sparkle', [0.8, 0.9, 1], 0.6); fx.say(...lines[s.n]); }, { id: 'mirror', r: 1.0 });
}

// ------------------------------------------------------------------ menagerie
const STOCK = [['c2_rabbit', 'c2_rabbitb'], ['c2_mouse', 'c2_mousew', 'c2_mouse'], ['c2_hedgehog', 'c2_hedgehog'], ['c2_tortoise'], ['c2_ferret'], ['c2_pig', 'c2_pig'], ['c2_owl'], ['c2_mousew', 'c2_mouse', 'c2_mousew']];
/** Stacked hutches against a wall. */
function hutches(R, w, rows, key, o = {}) {
  const r = R.sub(key), d = 0.62, y0 = 0.7, ch = 0.62, n = Math.max(1, Math.round(w / 0.95)), cw = w / n;
  R.solid(0, d / 2 + 0.03, w, d + 0.06, y0 + rows * ch);
  R.geo((g) => {
    sideboard(g, -w / 2, w / 2, y0, d, { wood: c2('oakd'), drawers: true });
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) g.in(-w / 2 + (i + 0.5) * cw, y0 + j * ch, d / 2, 0, () => {
      boxCage(g, cw - 0.05, ch - 0.01, d - 0.06, { wood: c2('oak'), pitch: 0.075 });
      g.m('terracotta'); g.lathe([[0.05, 0.06], [0.07, 0.11], [0.06, 0.11], [0, 0.08]], { x: cw * 0.3, z: 0.12, seg: 8 });
    });
    g.m(c2('oakd')); const top = y0 + rows * ch; g.bmm(-w / 2 - 0.04, top, 0, w / 2 + 0.04, top + 0.06, d + 0.04, 0.015); wrapMould(g, w / 2 + 0.04, 0, d + 0.04, top + 0.04, 'cornice', 0.06, 0.1); g.bx(-w / 2 - 0.04, top + 0.06, 0, w / 2 + 0.04, top + 0.14, d + 0.04, 'y');
  });
  let k = o.k || 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const set = STOCK[k++ % STOCK.length], cx = -w / 2 + (i + 0.5) * cw;
    set.forEach((nm, q) => R.prop(nm, cx + (q - (set.length - 1) / 2) * 0.3 - 0.05 + jit(r, 0.04), y0 + j * ch + 0.065, d / 2 + jit(r, 0.08), jit(r, 1.3)));
  }
  return y0 + rows * ch + 0.14;
}
/** Tall domed aviary. */
function aviary(R, x, z) {
  const r = 0.85, y0 = 0.8, h = 2.6;
  R.post(x, z, r + 0.05, 3);
  const perches = [[0.3, 1.5, 0.2, 0.4], [-0.35, 2.0, -0.1, 2.0], [0.1, 2.5, -0.35, 1.2], [-0.2, 1.25, 0.4, 4], [0.35, 2.9, 0.15, 5.2]];
  R.geo((g) => g.in(x, 0, z, 0, () => {
    g.m(c2('oakd')); g.lathe([[r + 0.08, 0], [r + 0.08, 0.12], [r, 0.16], [r, y0 - 0.1], [r + 0.08, y0 - 0.05], [r + 0.08, y0], [0, y0]], { seg: 12, flat: true });
    g.m('straw').c(0.45).disc(0, y0 + 0.005, 0, r - 0.05, 16); g.c(1);
    g.m(c2('brass'));
    const N = 36, hs = y0 + h - r;
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, c = Math.cos(a), s = Math.sin(a), big = i % 6 === 0; g.tube([[c * r, y0, s * r], ...curve(6, (t) => [c * r * Math.cos(t * HP), hs + r * Math.sin(t * HP), s * r * Math.cos(t * HP)])], big ? 0.02 : 0.007, { seg: big ? 5 : 3 }); }
    for (const y of [y0 + 0.05, y0 + 0.9, hs]) g.torus(0, y, 0, r, 0.02, 36, 4);
    g.torus(0, hs + r * 0.7, 0, r * 0.71, 0.015, 28, 4);
    finial(g, 0, y0 + h - 0.03, 0, 0.5, 0.09, 8);
    g.m('bark'); limb(g, [[0, y0, 0], [0.05, 1.6, 0.03], [-0.04, 2.4, 0], [0, 3.0, 0]], 0.06, 0.025, 6);
    const cols = [[[0.8, 0.65, 0.2], [0.9, 0.8, 0.4]], [[0.2, 0.42, 0.25], [0.8, 0.25, 0.1]], [[0.25, 0.35, 0.6], [0.8, 0.6, 0.4]], [[0.7, 0.2, 0.12], [0.85, 0.5, 0.3]], [[0.85, 0.85, 0.8], [0.9, 0.9, 0.85]]];
    perches.forEach(([px, py, pz, a], i) => { g.m('bark'); limb(g, [[0, py - 0.25, 0], [px * 0.5, py - 0.08, pz * 0.5], [px * 1.3, py, pz * 1.3]], 0.025, 0.012, 5); g.in(px, py, pz, a, () => B.bird(g, ...cols[i]), 1.5); });
  }));
}
function hangingCage(R, x, y, z, i, s = 1.3) {
  const top = roofY(x, z);
  R.prop('c2_cage' + (i % 4), x, y, z, i * 1.7, { s });
  R.geo((g) => { g.m(c2('iron')); g.rod([x, y + 0.75 * s, z], [x, Math.min(top, 5.9), z], 0.008, 0.008, 4, false); });
}

/** Glazed cabinet of specimens. */
function specimenCase(R, w, key, o = {}) {
  const r = R.sub(key), h = o.h || 2.7, d = 0.55, b = 0.85, n = 4;
  R.solid(0, d / 2, w, d, h);
  const ys = Array.from({ length: n }, (_, i) => b + (i * (h - b)) / n);
  R.geo((g) => {
    sideboard(g, -w / 2, w / 2, b, d, { wood: c2('walnut') });
    g.m(c2('velvet')).c(0.05, 0.16, 0.1); g.vrect(-w / 2, b, w / 2, h, 0.03); g.c(1).m(c2('walnut'));
    const nb = Math.max(1, Math.round(w / 1.0));
    for (let i = 0; i <= nb; i++) { const x = -w / 2 + (w * i) / nb; g.bb(x, (b + h) / 2, d - 0.04, 0.06, h - b, 0.06, 0.01); g.bb(x, (b + h) / 2, 0.04, 0.06, h - b, 0.06, 0.01); }
    for (const y of ys.slice(1)) g.bb(0, y - 0.015, d / 2, w - 0.04, 0.03, d - 0.08, 0.006);
    g.bmm(-w / 2 - 0.04, h, 0, w / 2 + 0.04, h + 0.12, d + 0.02, 0.015); wrapMould(g, w / 2 + 0.04, 0, d + 0.02, h + 0.1, 'cornice', 0.08, 0.14); g.bx(-w / 2 - 0.04, h + 0.12, 0, w / 2 + 0.04, h + 0.24, d + 0.02, 'y');
    for (const s of [-1, 1]) finial(g, s * w / 2, h + 0.24, d - 0.05, 0.22, 0.04);
    for (const s of [-1, 1]) g.bx(s * w / 2 - 0.015, b, 0.05, s * w / 2 + 0.015, h, d - 0.05);
    for (let i = 0; i < nb; i++) { const x = -w / 2 + ((i + 0.5) * w) / nb; g.archMould(shift(opening('segmental', w / nb - 0.08, 0.3, 6, 0.2), x, h - 0.3), 'archivoltS', 0.03, 0.03, d - 0.05); }
  });
  ys.forEach((y, j) => { const m = Math.floor(w / 0.42); for (let i = 0; i < m; i++) { const x = -w / 2 + (i + 0.5) * (w / m); const nm = j === 3 ? (i % 2 ? 'c2_goblet' : 'c2_teapot') : HALF_PROPS[(i * 5 + j * 3 + (o.k || 0)) % 15]; R.prop(nm, x, y, d / 2, jit(r, 0.8) + (j % 2 ? 0.6 : -0.6), { s: 0.95, tint: nm === 'c2_teapot' ? r.pick(CHINA) : undefined }); } });
}
const CHINA = [[0.9, 0.9, 0.88], [0.45, 0.58, 0.85], [0.55, 0.78, 0.6], [0.9, 0.65, 0.6]];

// ------------------------------------------------------------------ build
function build(R) {
  if (!R.dry) ART.need('mcg');
  const rnd = R.sub('layout');
  const door = R.doors[0] || { x: -7.29, z: Z0, w: 1.6, h: 2.9 };
  const south = (x, fn) => R.at(x, 0, Z0, 0, fn);          // inner wall, local +x = +x
  const north = (x, fn) => R.at(x, 0, Z1, PI, fn);         // window wall, local +x = -x
  const east = (z, fn) => R.at(X1, 0, z, -HP, fn);         // front wall, local +x = +z
  const west = (z, fn) => R.at(X0, 0, z, HP, fn);          // back wall, local +x = -z

  // ================================================================ shell dressing
  const DH = 0.36, DX = 10.3;
  R.geo((g) => {
    roof(g);
    // wainscot
    const wo = R.windows.map((w) => ({ w, o: winOut(R, w) }));
    g.in(0, 0, Z0, 0, () => { for (const [a, b] of spans(X0, X1, [[door.x - 1.35, door.x + 1.35]])) wainscot(g, a, b, 1.5, { linen: true }); g.m(c2('trim')); for (const [a, b] of spans(X0, X1, [[-0.5, 1.45], [6.4, 10.05]])) g.mould(a, b, 4.55, 'string', 0.1, 0.16); });
    g.in(0, 0, Z1, PI, () => {
      wainscot(g, -X1, -X0, 1.05, { linen: true, pitch: 0.8 });
      const cuts = wo.map(({ w, o }) => [-w.x - o.w / 2 - 0.45, -w.x + o.w / 2 + 0.45]);
      g.m(c2('trim')); for (const [a, b] of spans(-X1, -X0, cuts)) g.mould(a, b, 4.55, 'string', 0.1, 0.16);
    });
    g.in(X0, 0, CZ, HP, () => { wainscot(g, -HW, HW, 1.5, { linen: true }); g.m(c2('trim')); g.mould(-HW, HW, 4.55, 'string', 0.1, 0.16); });
    // richer window surrounds
    for (const { w, o } of wo) g.in(w.x, 0, w.z, w.yaw, () => {
      g.m(c2('trim'));
      const pts = shift(opening(o.shape, o.w + 0.36, o.h + 0.18, 10, (o.h + 0.18) * 0.55), 0, o.sill);
      g.archMould(pts, 'archivolt', 0.26, 0.13, 0);
      for (const s of [-1, 1]) { column(g, s * (o.w / 2 + 0.3), o.sill, 0.14, 0.06, o.spring, { seg: 8, leaves: false, base: 0.2, cap: 0.22 }); }
      g.bmm(-o.w / 2 - 0.5, o.sill - 0.16, 0, o.w / 2 + 0.5, o.sill, 0.3, 0.025);
      g.prism([[-0.14, o.top + 0.12], [0.14, o.top + 0.12], [0.2, o.top + 0.5], [-0.2, o.top + 0.5]], 0, 0.18, { bevel: 0.02 });
    });
    // floor border inlay
    g.m(c2('oakd'));
    for (const s of [-1, 1]) g.hrect(X0 + 0.5, CZ + s * 4.6 - 0.06, DX, CZ + s * 4.6 + 0.06, 0.004);
  });

  // door surround
  R.at(door.x, 0, door.z, 0, () => {
    R.geo((g) => {
      g.m(c2('trim'));
      g.archMould(opening('round', door.w + 0.46, door.h + 0.23, 10, 0.95), 'archivolt', 0.3, 0.16, 0);
      for (const s of [-1, 1]) { g.blk(s * (door.w / 2 + 0.38), 0, 0.12, 0.42, 0.45, 0.26, 0.02, { skip: 'y' }); g.blk(s * (door.w / 2 + 0.38), door.h - 0.85, 0.12, 0.4, 0.14, 0.26, 0.02); }
      // carved cat over the door
      g.bmm(-0.3, door.h + 0.5, 0, 0.3, door.h + 0.62, 0.4, 0.02); corbel(g, 0, door.h + 0.5, 0.3, 0.3, 0.3);
      g.in(0, door.h + 0.62, 0.2, 0, () => B.cat(g, { mat: c2('trim') }), 1.5);
    });
    wallSconce(R, -1.75, 2.5, 0, { light: 9, r: 8 }); wallSconce(R, 1.75, 2.5, 0, {});
  });

  // ================================================================ teaching end
  R.floor(DX, Z0, X1, Z1, DH, { th: DH });
  R.ramp([DX - 0.7, 0, CZ], [DX, DH, CZ], 4.0);
  R.geo((g) => {
    g.m(c2('oakd')); g.bmm(DX, 0, Z0, X1, DH - 0.01, Z1, 0.02, { skip: 'y' });
    g.m(c2('parquet')); g.hrect(DX + 0.01, Z0, X1, Z1, DH);
    g.m(c2('oak')); g.bmm(DX - 0.04, DH - 0.05, Z0, DX + 0.1, DH + 0.005, Z1, 0.015);
    g.bmm(DX - 0.4, 0, CZ - 2, DX, DH / 2, CZ + 2, 0.02, { skip: 'y' });
    g.in(DX, 0, CZ, -HP, () => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) panel(g, s * (2.45 + i * 0.85), 0.16, 0, 0.7, 0.2, 0.015); });
    // tartan runner up the steps
    g.m(c2('tartanbig')).c(0.7);
    g.hrect(DX - 0.4, CZ - 1.2, DX, CZ + 1.2, DH / 2 + 0.006); g.hrect(DX - 0.04, CZ - 1.2, X1 - 0.6, CZ + 1.2, DH + 0.008);
    g.in(DX - 0.405, 0, CZ, -HP, () => g.vrect(-1.2, 0, 1.2, DH / 2, 0)); g.in(DX - 0.045, 0, CZ, -HP, () => g.vrect(-1.2, DH / 2, 1.2, DH, 0));
    g.c(1);
  });

  east(CZ, () => {
    // panelled frontispiece carrying three boards and the wheel of transmutation
    R.solid(0, 0.15, 11, 0.3, 4, 0, { shadow: false });
    R.geo((g) => {
      g.m(c2('oakd')); g.bx(-HW, DH, 0, HW, 4.3, 0.12, 'zy');
      g.in(0, 0, 0.12, 0, () => wainscot(g, -HW, HW, 0.95, { y0: DH, pitch: 0.9 }));
      g.m(c2('oakd')); g.mould(-HW, HW, 4.25, 'cornice', 0.22, 0.28, 0.1); g.bx(-HW, 4.25, 0, HW, 4.53, 0.12, 'zy');
      blackboard(g, 0, 1.55, 4.6, 2.3, 'board_a', 0.22);
      for (const s of [-1, 1]) { blackboard(g, s * 3.96, 2.35, 2.2, 1.1, s < 0 ? 'board_b' : 'board_c', 0.22); g.m(c2('oakd')); for (let k = 0; k < 3; k++) panel(g, s * 3.96 + (k - 1) * 0.75, 1.72, 0.12, 0.62, 0.6, 0.025); panel(g, s * 3.96, 3.88, 0.12, 2.2, 0.4, 0.025); }
      // pilasters
      g.m(c2('oakd'));
      for (const x of [-2.62, 2.62, -5.3, 5.3]) { g.bmm(x - 0.13, DH, 0.1, x + 0.13, 4.25, 0.3, 0.015); g.lathe([[0.08, 0], [0.06, 0.15], [0.06, 3.4], [0.1, 3.6], [0.1, 3.75]], { x, y: DH + 0.1, z: 0.3, seg: 8, arc: PI, phase: PI }); }
      // upper stage: stone aedicule with the great wheel
      const wy = 6.45, wr = 1.55;
      g.m(c2('trim'));
      const arch = shift(opening('round', 4.2, 3.75, 14), 0, 4.53);
      g.m(c2('greenwood')); g.fill(arch, 0.03);
      g.m(c2('trim')); g.archMould(arch, 'archivolt', 0.32, 0.2, 0);
      for (const s of [-1, 1]) { column(g, s * 2.65, 4.53, 0.25, 0.13, 2.6, { seg: 10 }); g.blk(s * 2.65, 7.13, 0.25, 0.5, 0.12, 0.5, 0.02); turned(g, s * 2.65, 7.25, 0.25, 0.5, 0.14, 'vase', 10); finial(g, s * 2.65, 7.75, 0.25, 0.3, 0.07); }
      g.in(0, wy, 0.05, 0, () => {
        g.m(c2('wheel')); artDiscV(g, 'wheel', 0, 0, 0.06, wr, 64);
        g.m(c2('gilt')).c(0.85); ringZ(g, wr - 0.02, wr + 0.14, 0, 0.16, 64, 0.04); ringZ(g, wr * 0.485, wr * 0.515, 0.05, 0.1, 48, 0.01);
        for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; g.in(Math.cos(a) * (wr + 0.14), Math.sin(a) * (wr + 0.14), 0.06, [0, 0, a - HP], () => g.lathe([[0.05, 0], [0, i % 2 ? 0.14 : 0.26]], { seg: 4 })); }
        zAxis(g, 0, 0, 0.06, () => g.lathe([[0.16, 0], [0.13, 0.06], [0, 0.12]], { seg: 16 }));
        g.c(1);
      });
      for (const s of [-1, 1]) banner(g, s * 4.05, 8.0, 1.5, 3.1, { art: 'banner', tail: 0.4 });
    });
    // slowly turning pointer ring over the wheel
    const o = { rz: 0 };
    R.mover(0, 6.45, 0.2, 0, (g) => {
      g.m(c2('gilt'));
      for (let i = 0; i < 2; i++) g.in(0, 0, 0, [0, 0, i * PI], () => { g.prism([[-0.03, 0.15], [0.03, 0.15], [0.02, 1.0], [0.09, 1.0], [0, 1.22], [-0.09, 1.0], [-0.02, 1.0]], -0.01, 0.01); });
      ringZ(g, 0.36, 0.39, -0.01, 0.015, 32);
    }, (t) => { o.rz = -t * 0.05; return o; }, { pad: 2 });
    R.light(0, 4.2, 4.0, { i: 22, r: 10, color: WARM, dir: [0, -0.35, -1], angle: 55, flicker: 0.02, vol: 0.05 });
    R.light(0, 5.0, 4.0, { i: 22, r: 9, color: WARM, dir: [0, 0.4, -1], angle: 38, flicker: 0.02, vol: 0.05 });
    // self-writing chalk
    R.mover(-1.2, 2.4, 0.26, 0, (g) => { g.m(c2('chalk')); g.in(0, 0, 0, [1.2, 0, 0.3], () => g.cyl(0, 0, 0, 0.012, 0.01, 0.1, 6, 3)); }, (t) => { const k = (t * 0.05) % 1, line = Math.floor(k * 5), u = (k * 5) % 1; return { x: -0.8 + u * 1.5 + Math.sin(t * 23) * 0.01, y: -0.1 - line * 0.12 + Math.sin(t * 17) * 0.025, z: 0.01 }; }, { pad: 2.5 });
  });

  // master's desk
  R.at(12.0, DH, CZ - 0.9, -HP, () => {
    R.solid(0, 0, 2.5, 1.1, 0.85, 0, { walk: false });
    R.geo((g) => {
      sternDesk(g, 2.5, 1.1);
      g.in(0.1, 0, -1.05, 0.12, () => masterChair(g, { up: c2('tartan') }));
      g.in(-0.15, 0.823, -0.12, PI, () => openTome(g, 1.1));
      g.in(0.35, 0.823, -0.3, 0.4, () => spectacles(g));
      quill(g, 0.3, 0.823, 0.05, 1);
      g.in(0.75, 0.823, -0.2, 0.05, () => paperStack(g, 10)); g.in(0.75, 0.823, 0.2, -0.04, () => paperStack(g, 6));
      g.in(-0.2, 0.823, 0.3, 0.2, () => wand(g));
      // neat row of confiscated oddities
      bookStack(g, -0.95, 0.823, -0.25, 5, 1, 0.1);
    });
    R.shadow(0, 0, 2.5, 1.1, 0.5, 0, 0.01);
    R.seat(0.1, -1.05, 0, 'chair', { height: 0.52, teacher: true });
    R.prop('c2_cat', -0.85, 0.823, 0.22, 0.5);
    R.prop('c2_half3', 0.35, 0.823, 0.32, 0.8);
    R.prop('hourglass', 1.08, 0.823, 0.3, 0, { s: 1.2 });
    candelabra(R, -0.55, 0.823, 0.38, 0, { light: 6, r: 7 });
    R.movable('tome', 1.05, 0.823, -0.3, 0.2, { tint: LEATHERS[1], s: 0.8 });
  });
  R.at(11.3, DH, CZ + 2.6, -HP - 0.3, () => {
    R.post(0, 0, 0.32, 1.2, { walk: false });
    R.geo((g) => { g.in(0, 0, 0, PI, () => { lecternG(g); g.in(0, 1.145, 0, [0.38, 0, 0], () => openTome(g, 1.05)); g.m(c2('tartan')); g.surf(2, 6, (u, v) => [(u - 0.5) * 0.4, lerp(1.2, 0.55, v), -0.25 - 0.02 - v * 0.02], { facing: [0, 0, -1], twoSided: true, su: 0.4, sv: 0.65 }); }); });
    R.spawn(0, -0.75, 0, { teacher: true });
  });
  // demonstration table of specimens on the dais
  R.at(13.3, DH, CZ + 3.6, -HP, () => {
    R.solid(0, 0, 2.2, 0.8, 0.85, 0, { walk: false });
    R.geo((g) => { oakTable(g, 2.2, 0.8, 0.85); g.m(c2('tartang')); runnerX(g, 1.1, 0.85, 0.4, 0.35); });
    R.prop('c2_cage1', -0.75, 0.855, 0, 0.3);
    R.prop('c2_half16', 0.0, 0.855, 0, 0.2, { s: 1.2 });
    R.prop('c2_half15', 0.6, 0.855, 0.05, -0.4);
    R.breakable('c2_teapot', 0.85, 0.855, -0.2, 1, { s: 1.2, tint: CHINA[1] });
  });
  R.at(13.4, DH, CZ - 3.9, -HP, () => {
    R.solid(0, 0, 1.8, 0.7, 0.85, 0, { walk: false });
    R.geo((g) => { oakTable(g, 1.8, 0.7, 0.85); g.m(c2('tartan')); runnerX(g, 0.9, 0.85, 0.36, 0.3); });
    R.prop('c2_matchstack', -0.5, 0.855, 0, 0.1, { s: 1.3 });
    for (let i = 0; i < 4; i++) R.prop('c2_goblet', 0.05 + i * 0.2, 0.855, (i % 2) * 0.15 - 0.07, 0);
    R.breakable('vase', 0.7, 0.855, 0.2, 0, { s: 0.6, tint: [0.3, 0.5, 0.38] });
  });
  for (const [f, k] of [[south, 0], [north, 1]]) f(12.3, () => R.geo((g) => {
    g.in(0, 0, 0.02, 0, () => { chart(g, 0, 3.3, 1.7, 1.7, k ? 'chart_b' : 'chart_a'); banner(g, 0, 7.8, 1.5, 2.9, { mat: k ? c2('tartangbig') : c2('tartanbig'), swallow: true }); });
  }));
  floorCandelabrum(R, DX + 0.45, CZ - 2.5, { y: DH, light: 10, r: 9 });
  floorCandelabrum(R, DX + 0.45, CZ + 2.5, { y: DH, light: false });

  // ================================================================ practice floor
  morphPedestal(R, 8.55, CZ, -HP + 0.5);

  // ================================================================ desks
  const ROWS = 8, RX0 = -5.9, RP = 1.72, BZ = 2.05;
  let n = 0;
  R.geo((g) => rug(g, -0.6, CZ, 14.6, 1.5, 0, { mat: c2('tartangbig'), edgeCol: [0.16, 0.04, 0.03], border: 0.14, tint: [0.8, 0.8, 0.8] }));
  for (let i = 0; i < ROWS; i++) for (const side of [-1, 1]) {
    const x = RX0 + i * RP, z = CZ + side * BZ;
    // each pair of rows shares a lesson
    const lesson = Math.floor(i / 2);
    R.at(x, 0, z, HP, () => {
      R.prop('c2_desk', 0, 0, 0, 0);
      for (const s of [-1, 1]) {
        const px = s * 0.5, y = DESK.h;
        R.prop('c2_chair', px + jit(rnd, 0.05), 0, -0.66 - rnd() * 0.1, jit(rnd, 0.12));
        if (!R.dry) R.fx.blob(px, 0, -0.68, 0.32, 0.35);
        const set = [[0, 1, 2, 12], [3, 4, 5, 6], [8, 9, 7, 14], [10, 11, 13, 3]][lesson];
        const nm = HALF_PROPS[set[(n + (s > 0 ? 1 : 0)) % 4]];
        const hx = px - s * 0.08, hz = 0.1;
        if (n % 3 === 0) R.prop('c2_tray', hx, y, hz, jit(rnd, 0.1));
        const hy = y + (n % 3 === 0 ? 0.018 : 0);
        if (n % 5 === 2) R.movable(nm, hx, hy, hz, PI + jit(rnd, 1.2)); else R.prop(nm, hx, hy, hz, PI + jit(rnd, 1.2));
        const q = rnd();
        const ox = px + s * 0.3;
        if (q < 0.4) R.prop('c2_notes', ox, y, -0.12, PI + jit(rnd, 0.3), { s: 0.9 });
        else if (q < 0.7) R.prop('book_open', ox - s * 0.02, y, -0.13, PI + jit(rnd, 0.3), { s: 0.8 });
        else R.movable('book', ox, y, -0.12, jit(rnd, 0.5), { tint: rnd.pick(LEATHERS) });
        if (rnd() < 0.75) R.prop('c2_wand', px - s * 0.05, y, -0.2, jit(rnd, 0.5));
        if (rnd() < 0.6) R.prop('c2_quill', px + 0.36, y + 0.005, 0.23, rnd() * 6);
        else R.prop('c2_matchbox', ox, y, 0.17, rnd() * 6);
        if (rnd() < 0.3) R.prop(rnd() < 0.5 ? 'c2_satchel' : 'c2_satchel2', px + s * 0.42, 0, -0.62, HP + jit(rnd, 0.4));
        n++;
      }
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) candle(R, 0, DESK.h, 0.2, { light: i % 4 === (side > 0 ? 1 : 0) || i % 4 === (side > 0 ? 3 : 2) ? 2.6 : false, r: 5 });
      else R.prop('c2_stack', 0, DESK.h, 0.12, HP + jit(rnd, 0.2), { s: 0.8 });
      // books on the shelf beneath
      if (rnd() < 0.7) R.prop('book', jit(rnd, 0.6), DESK.h - 0.18, 0.05, jit(rnd, 0.3), { tint: rnd.pick(LEATHERS) });
    });
  }

  // ================================================================ inner wall (z0)
  // bays between trusses: [-9.23,-5.35] door, [-5.35,-1.47], [-1.47,2.41], [2.41,6.29], [6.29,10.18]
  south(-3.41, () => {
    R.solid(0, 0.28, 3.0, 0.56, 3);
    R.geo((g) => { bookPress(g, -1.5, 1.5, 3.3, { bay: 1.0 }); banner(g, 0, 7.9, 1.6, 3.0, { mat: c2('tartanbig'), swallow: true }); });
  });
  south(0.47, () => {
    hutches(R, 3.0, 3, 'h1', { k: 0 });
    R.geo((g) => chart(g, 0, 3.75, 1.5, 1.5, 'chart_a'));
    R.geo((g) => { for (const s of [-1, 1]) banner(g, s * 1.25, 7.9, 0.8, 2.6, { mat: c2('tartangbig') }); });
    R.light(0, 2.6, 1.8, { i: 7, r: 6, color: WARM, flicker: 0.04 });
  });
  south(4.35, () => {
    R.geo((g) => { blackboard(g, 0, 1.75, 3.0, 1.5, 'board_d', 0.1); painting(g, 0, 6.3, 2.6, 1.95, 'paint_loch'); });
    R.at(0, 0, 0.45, 0, () => {
      R.solid(0, 0, 2.4, 0.6, 0.8);
      R.geo((g) => oakTable(g, 2.4, 0.6, 0.8));
      R.prop('c2_matchstack', -0.8, 0.8, 0, 0.2, { s: 1.3 }); R.prop('c2_stack2', 0.85, 0.8, 0, 0.3);
      R.movable('c2_half9', -0.2, 0.8, 0.05, 0.5); R.prop('c2_half8', 0.3, 0.8, -0.05, -0.6);
      R.breakable('jar', 0.55, 0.8, 0.15, 0, { tint: [0.3, 0.4, 0.3], s: 0.8 });
    });
  });
  south(8.235, () => { greatMirror(R); });
  for (const x of TRUSS) if (x > -6 && x < 10) south(x, () => wallSconce(R, 0, 3.75, 0.0, { n: 1, light: x === -1.47 || x === 6.29 ? 8 : 0, r: 8 }));

  // ================================================================ window wall
  for (const x of TRUSS) {
    north(x, () => {
      wallSconce(R, 0, 2.9, 0, { n: 1, light: x === 2.41 ? 6 : 0 });
    });
  }
  // low benches of practice pieces beneath the windows
  WX.forEach((x, i) => north(x, () => {
    if (i === 4) return;
    R.solid(0, 0.3, 2.2, 0.55, 0.8);
    R.geo((g) => { sideboard(g, -1.1, 1.1, 0.8, 0.55, { wood: c2('oak') }); g.m(i % 2 ? c2('tartan') : c2('tartang')); g.hrect(-0.9, 0.08, 0.9, 0.5, 0.804); g.vrect(-0.9, 0.62, 0.9, 0.804, 0.575); });
    const y = 0.805;
    if (i === 0) { R.prop('c2_cage0', -0.6, y, 0.3, 0); R.prop('c2_cage2', 0.6, y, 0.3, 1); R.prop('c2_tortoise', 0, y, 0.3, 1.2); }
    if (i === 1) { for (let k = 0; k < 5; k++) R.prop(k === 2 ? 'c2_half0' : 'c2_teapot', -0.8 + k * 0.4, y, 0.3, 1.2 + k * 0.3, k === 2 ? {} : { s: 1.25, tint: CHINA[k % 4] }); }
    if (i === 2) { R.prop('c2_stack2', -0.75, y, 0.3, 0.2); R.prop('c2_tome', -0.1, y, 0.3, 0.1); R.breakable('c2_teapot', 0.6, y, 0.3, 2, { s: 1.3, tint: CHINA[2] }); R.prop('c2_teacup', 0.9, y, 0.35, 0); }
    if (i === 3) { for (let k = 0; k < 6; k++) R.prop(k % 2 ? 'c2_goblet' : 'c2_half' + (3 + (k % 3 === 0 ? 1 : 0)), -0.85 + k * 0.34, y, 0.3, k, { s: 1.1 }); }
  }));

  // ================================================================ back of the room: menagerie
  west(CZ, () => {
    R.at(-2.9, 0, 0, 0, () => hutches(R, 3.6, 3, 'h2', { k: 3 }));
    R.at(2.9, 0, 0, 0, () => specimenCase(R, 3.4, 'sc1', { h: 2.8, k: 2 }));
    R.geo((g) => {
      chart(g, 0, 2.75, 1.7, 1.7, 'chart_b');
      painting(g, 0, 6.4, 3.4, 2.55, 'paint_glen', { f: 0.18 });
      for (const s of [-1, 1]) banner(g, s * 3.4, 7.9, 1.5, 3.0, { art: 'banner', tail: 0.4 });
    });
    R.at(0, 0, 0.4, 0, () => { R.solid(0, 0, 1.6, 0.6, 0.85); R.geo((g) => oakTable(g, 1.6, 0.6, 0.85)); });
    R.prop('c2_owlw', -0.45, 0.85, 0.4, 0.3, { s: 1.2 }); R.prop('c2_stack', 0.4, 0.85, 0.4, 0.5);
    pillarCandles(R, 0.0, 0.85, 0.45, {}); R.light(0, 2.2, 1.8, { i: 6, r: 7, color: AMBER, flicker: 0.08 });
    R.light(0, 5.5, 3.5, { i: 10, r: 8, color: WARM, dir: [0, 0.25, -1], angle: 50, flicker: 0.02, vol: 0.05 });
  });
  south(-11.6, () => {
    specimenCase(R, 3.0, 'sc2', { h: 2.8, k: 7 });
    R.geo((g) => { chart(g, -0.85, 6.2, 1.5, 1.5, 'chart_a'); chart(g, 0.95, 6.2, 1.5, 1.5, 'chart_b'); });
  });
  north(-11.8, () => {
    R.solid(0, 0.28, 3.4, 0.56, 3.4);
    R.geo((g) => { bookPress(g, -1.7, 1.7, 3.6, { bay: 1.13 }); banner(g, 0, 7.9, 1.7, 3.0, { mat: c2('tartanbig'), swallow: true }); });
  });
  aviary(R, -11.0, CZ + 1.6);
  R.light(-10.0, 3.2, CZ + 0.6, { i: 8, r: 7, color: WARM, flicker: 0.04 });
  // sorting table for the day's subjects
  R.at(-10.6, 0, CZ - 2.0, 0.0, () => {
    R.solid(0, 0, 2.2, 1.0, 0.85);
    R.geo((g) => {
      oakTable(g, 2.2, 1.0, 0.85);
      g.in(-0.55, 0.85, 0, 0.1, () => boxCage(g, 0.8, 0.5, 0.55, { back: false, wood: c2('oak') }));
      g.in(0.55, 0.85, -0.1, -0.15, () => boxCage(g, 0.6, 0.42, 0.45, { back: false, wood: c2('oak'), mat: c2('brass') }));
    });
    R.prop('c2_rabbit', -0.6, 0.915, 0, 0.8); R.prop('c2_hedgehog', 0.5, 0.915, -0.1, -0.5); R.prop('c2_hedgehog', 0.65, 0.915, -0.05, 2.5);
    R.prop('c2_mouse', 0.1, 0.85, 0.3, 1); R.movable('c2_cage', 0.05, 0.85, -0.22, 0, { s: 0.7 });
    R.prop('sack', 1.5, 0, 0.1, 0.4, { s: 0.8 });
  });
  R.movable('c2_chair', -8.9, 0, CZ - 3.6, 0.6);
  R.movable('stool', -12.6, 0, CZ - 1.2, 0);

  // ================================================================ overhead
  for (const x of [-3.41, 4.35]) for (const s of [-1, 1]) corona(R, x, 4.4, CZ + s * 2.3, roofY(x, CZ + s * 2.3), { r: 0.62, n: 10, tiers: 2, light: 17, range: 10 });
  corona(R, -11.2, 5.0, CZ - 0.6, roofY(-11.2, CZ - 0.6), { r: 0.8, n: 8, tiers: 1, light: 12, range: 10 });
  [[-1.47, 1], [-1.47, -1], [2.41, 1], [2.41, -1], [-9.23, 1], [10.18, -1]].forEach(([x, s], i) => hangingCage(R, x, 3.6 + (i % 3) * 0.3, CZ + s * 3.75, i, 1.2));

  // daylight and moonlight through the windows
  R.windows.forEach((w, i) => {
    if (i % 2 === 0 || w.x > 8) R.light(w.x, 4.5, w.z - 1.8, { mode: 'day', i: 20, r: 12, size: 2, flicker: 0, vol: 0.1 });
    if (!R.dry && (Math.abs(w.x - WX[1]) < 0.5 || Math.abs(w.x - WX[3]) < 0.5)) R.fx.shaft([w.x, 4.6, w.z], [0.8, 0, 0], [0, 2.6, 0], [2.2, -4.4, -7], { out: [0, 1], a: 0.22, layers: 4 });
  });
  for (const x of [WX[1], WX[3]]) R.light(x, 6, Z1 - 0.8, { mode: 'night', i: 16, r: 12, color: MOON, size: 1.2, flicker: 0, dir: [0.2, -0.8, -0.6], angle: 40, vol: 0.3 });
  R.emit(0, 3.5, 2, { rate: 6, box: [8, 2.5, 3], velocity: [0.03, 0.01, 0.02], speed: 0.05, life: 9, size: 0.012, color: [1, 0.9, 0.75], alpha: 0.5, intensity: 0.6, turbulence: 0.2, shape: 'glow', fadeIn: 2 });

  R.geo((g, r) => { for (let i = 0; i < 10; i++) R.fx.stain(lerp(X0 + 1, DX - 1, r()), 0, lerp(Z0 + 0.8, Z1 - 0.8, r()), 0.6 + r(), 0.18); });

  // nav
  R.nodes.forEach((nd, i) => R.node(i === 0 ? 0 : nd.x < 0 ? -7.6 : 7.6, i === 0 ? CZ : nd.x < 0 ? CZ : CZ - 2.2, i));
  R.view([-9.2, 2.9, CZ - 0.9], [10, 3.3, CZ + 0.3], 66);
  R.view([9.4, 2.5, CZ + 3.0], [-6, 1.8, CZ - 1.2], 70);
  R.view([5.6, 1.9, CZ + 1.6], [8.4, 2.2, Z0], 66);
  R.view([-7.6, 2.0, CZ - 0.8], [-13, 1.8, CZ + 0.8], 70);
}

export default pooled({
  style: { wall: c2('stone'), trim: c2('trim'), floor: c2('floor'), ceiling: 'custom', ceilAt: roofY, wallTop: H, dado: null, cornice: false, plinth: false, arch: 'round', doorArch: 'round', noShafts: true },
  look: { min: 0.8, bounce: [0.05, 0.033, 0.02], day: 0.22, base: [0.006, 0.007, 0.011], haze: 0.003, topFall: 0.55, grime: 0.35 },
  reroute: true, fixtures: false, build,
});
