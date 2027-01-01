// Slytherin common room: wall features and set pieces.
import { PROF, TURN, opening, archHead, offset2, spline, bez, PI, TAU } from '../kit.js';
import { cusps, corbel } from '../arch.js';
import * as P from '../props.js';
import { M, tube, serpent, serpentRelief, skull, beastSkull, chain, tufted } from './sly_geo.js';
import { books, goblet, decanter } from './sly_props.js';

/** Cushions for a window embrasure. Frame: origin on the wall line at seat height, +z into the room. */
export function windowSeat(k, v = 0) {
  const R = k.R, L = 3.5, d = 0.62, zc = -0.36;
  k.m(M.leather);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (L / 3);
    k.soft(x, 0.05, zc, L / 3 - 0.02, 0.11, d, 0.045, 0.018, { sub: 3, skip: 'y' });
    k.mark('seat', x, -0.4, zc + 0.12, { seat: 'bench', h: 0.51 });
  }
  // back pad
  k.tf(0, 0.33, -0.7, 0, () => tufted(k, 3.5, 0.4, 0.06, { pitch: 0.24, res: 3, buttons: false }));
  const pil = (x, mat, a, s = 0.44) => { k.m(mat); k.tf(x, 0.3, -0.52, [1.2, a, R.range(-0.15, 0.15)], () => k.pillow(0, 0, 0, s, 0.16, s)); };
  pil(-1.5, M.damask, 0.5); pil(1.52, M.velvet, -0.45);
  if (v % 2) pil(-1.1, M.silk, 0.2, 0.36); else pil(1.12, M.damask, -0.25, 0.38);
  if (v === 1 || v === 3) { // a folded throw
    k.m('wool', [0.12, 0.13, 0.13]); k.soft(v === 1 ? 0.6 : -0.6, 0.135, zc + 0.02, 0.46, 0.05, 0.4, 0.022, 0.01, { sub: 2, seg: 1 }); k.soft(v === 1 ? 0.61 : -0.59, 0.18, zc + 0.02, 0.44, 0.045, 0.38, 0.02, 0.01, { sub: 2, seg: 1 });
  }
  if (v === 2) books(k, 0.62, 0.11, zc, 2);
  if (v === 4) P.openBook(k, -0.6, 0.12, zc + 0.05, { rot: 0.5, color: '#1d3327' });
}

/** Mounted dragon skull on a carved plaque. Origin on the wall. */
export function mountedSkull(k, s = 1.3) {
  k.m(M.wood);
  const sh = [[0, -0.75], [0.35, -0.5], [0.55, -0.1], [0.55, 0.45], [0.3, 0.6], [0, 0.75], [-0.3, 0.6], [-0.55, 0.45], [-0.55, -0.1], [-0.35, -0.5]].map(([x, y]) => [x * s, y * s]);
  k.slab(sh, 0, 0.08, { bevel: 0.025 });
  k.m(M.woodC); k.poly(sh.map(([x, y]) => [x * 0.85, y * 0.85]), 0.085);
  k.m(M.silverD); k.tbar(sh.map(([x, y]) => [x * 0.88, y * 0.88]).reverse(), 0.03, 0.03, 0.08, { loop: true });
  const at = [0, -0.42 * s, 0.1 + 0.62 * s], rot = [0.6, 0, 0];
  beastSkull(k, ...at, s, rot);
  k.m(M.iron); k.tf(...at, rot, () => { k.rod([0, 0.15, -0.3], [0, 0.0, -0.75], 0.035, 6); k.m(M.brew); for (const e of [-1, 1]) k.ball(e * 0.11, 0.22, -0.14, 0.025, 1, 6); }, s);
  // plaque
  k.m(M.silverD); k.rb(0, -0.6 * s, 0.095, 0.22 * s, 0.06 * s, 0.015, 0.005);
}

/** Blind gothic niche built proud of the wall, holding skulls and candles. Origin at floor on wall. */
export function ossuary(k, o = {}) {
  const w = o.w || 2.2, h = o.h || 3.3, d = 0.42, y0 = 0.9;
  const out = opening(w, h - y0, 'rise', w * 0.62, 10).map(([x, y]) => [x, y + y0]);
  const outer = offset2(out, 0.28);
  // plinth
  k.m(M.hearthD, 1);
  k.blk(0, 0, d / 2, w + 0.7, y0 - 0.08, d + 0.06, 0.03);
  k.m(M.hearth, 0.9); k.rb(0, y0 - 0.04, d / 2 + 0.03, w + 0.82, 0.1, d + 0.14, 0.025);
  k.m(M.hearthC); for (let i = -1; i <= 1; i++) k.rb(i * (w / 3), 0.45, d + 0.035, w / 3 - 0.14, 0.5, 0.02, 0.008);
  // body around the niche
  k.m(M.hearthD, 1);
  const frameP = [...outer, ...out.slice().reverse()];
  k.slab(frameP, -0.05, d);
  k.m(M.marbleK); k.occ(0.6); k.poly(out, 0.08); k.pen();
  k.m(M.hearth); k.archMould(out, PROF.archSimple(0.8), d);
  cusps(k, 0, h - w * 0.62, w, w * 0.62, 0.06, 0.1, d - 0.12);
  // shelves
  const rows = [y0 + 0.01, y0 + 0.5, y0 + 1.0];
  rows.forEach((y, r) => {
    if (r) { k.m(M.trim, 0.9); k.rb(0, y - 0.025, 0.24, w, 0.05, 0.32, 0.01); }
    const n = r === 2 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.4;
      if ((i + r) % 2 === 1) { P.candle(k, x, y, 0.26, 0.12 + ((i * 7) % 3) * 0.05, 0.03, { pool: true, drips: 2 }); P.candle(k, x + 0.08, y, 0.3, 0.07, 0.022, { drips: 0, lit: i % 2 === 0 }); }
      else skull(k, x, y, 0.25, 1.3, k.R.range(-0.35, 0.35), { res: 16, tint: k.R.range(0.75, 1) });
    }
  });
  k.m(M.silver); k.tf(0, y0 + 1.62, 0.09, 0, () => serpentRelief(k, 0.7, { seg: 6, n: 70, thick: 1.3 }));
  k.mark('col', 0, 0, d / 2, { sx: w + 0.8, sy: h, sz: d + 0.1 });
}

/** Altar-like plinth bearing a great skull beneath a serpent. */
export function relic(k) {
  k.m(M.marbleK);
  k.blk(0, 0, 0, 1.9, 0.16, 1.0, 0.03);
  k.blk(0, 0.16, 0, 1.6, 0.7, 0.75, 0.02);
  k.m(M.marble); k.rb(0, 0.92, 0, 1.85, 0.12, 0.95, 0.025);
  k.m(M.silverD);
  for (const s of [1, -1]) k.tf(0, 0.5, s * 0.375, s > 0 ? 0 : PI, () => {
    k.tbar([[0, -0.25], [-0.68, -0.25], [-0.68, 0.25], [0.68, 0.25], [0.68, -0.25]], 0.03, 0.02, 0, { loop: true });
    for (const e of [-1, 1]) serpent(k, [[e * 0.6, -0.1, 0.01], [e * 0.45, 0.1, 0.01], [e * 0.3, -0.1, 0.01], [e * 0.16, 0.05, 0.01]], 0.025, { seg: 5, n: 24, up: [0, 0, 1], scales: 0, open: 0.3 });
    k.m(M.gem); k.ell(0, 0, 0.01, 0.05, 0.07, 0.03, 8); k.m(M.silverD);
  });
  k.m(M.velvet); k.soft(0, 1.02, 0, 1.5, 0.09, 0.7, 0.04, 0.015, { sub: 2, seg: 1 });
  k.tf(0.12, 1.06, 0.02, 1.05, () => {
    beastSkull(k, 0, 0, 0, 1.35, 0);
    k.m(M.brew); for (const e of [-1, 1]) k.ball(e * 0.11 * 1.35, 0.22 * 1.35, -0.14 * 1.35, 0.032, 1, 6);
  });
  k.mark('col', 0, 0, 0, { sx: 1.9, sy: 1.4, sz: 1.0 });
}

/** Salvaged anchor, green with age, leaning on the wall. */
export function anchor(k) {
  k.tf(0, 0.05, 0.55, [-0.22, 0, 0.12], () => {
    k.m('sly_verdigris');
    tube(k, [[0, 0.1, 0], [0, 1.0, 0], [0, 2.0, 0]], (t) => 0.075 - t * 0.03, { seg: 8, caps: true });
    for (const s of [-1, 1]) {
      tube(k, bez([0, 0.12, 0], [s * 0.35, 0.05, 0], [s * 0.7, 0.3, 0], [s * 0.72, 0.75, 0], 10), (t) => 0.07 - t * 0.035, { seg: 7 });
      k.slab([[s * 0.72, 0.95], [s * 0.9, 0.62], [s * 0.72, 0.68], [s * 0.55, 0.64]], -0.02, 0.02, { back: true, bevel: 0.01 });
    }
    k.ball(0, 0.12, 0, 0.1, 1, 8);
    k.tf(0, 2.15, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.15, 0.03, 16, 6));
    k.m('oak_old', 0.6); k.rb(0, 1.75, 0, 1.3, 0.13, 0.13, 0.03);
    k.m(M.iron); for (const x of [-0.5, -0.2, 0.2, 0.5]) k.rb(x, 1.75, 0, 0.04, 0.15, 0.15, 0.01);
  });
  k.m(M.iron);
  const pts = spline([[0.25, 0.04, 0.6], [0.6, 0.04, 0.8], [0.9, 0.04, 0.6], [0.7, 0.04, 0.35], [0.45, 0.05, 0.5], [0.6, 0.1, 0.65]], 4);
  for (let i = 0; i < pts.length - 1; i += 2) chain(k, pts[i], pts[Math.min(pts.length - 1, i + 2)], 0.09);
  k.mark('col', 0, 0, 0.35, { sx: 1.5, sy: 2, sz: 0.7 });
}

/** Ship's wheel mounted on the wall. */
export function shipsWheel(k, r = 0.6) {
  k.tf(0, 0, 0.12, 0, () => {
    k.m('oak_old', 0.7);
    k.tf(0, 0, 0, [PI / 2, 0, 0], () => { k.torus(0, 0, 0, r, 0.045, 32, 6, { sy: 1.2 }); k.cyl(0, -0.12, 0, 0.12, 0.12, 0.2, 14); k.m(M.silverD); k.torus(0, 0.05, 0, r, 0.012, 32, 3); k.ball(0, 0.09, 0, 0.07, 0.6, 10); });
    k.m('oak_old', 0.75);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.along([0, 0, 0], [Math.cos(a), Math.sin(a), 0], () => k.lathe2(0, 0.1, 0, [[0.03, 0], [0.04, r * 0.3], [0.025, r * 0.6], [0.03, r - 0.1], [0.025, r], [0.04, r + 0.1], [0.025, r + 0.2], [0, r + 0.22]], { seg: 6, crease: 70 })); }
  });
}

export function fireTools(k) {
  k.m(M.iron);
  k.lathe2(0, 0, 0, [[0.16, 0], [0.16, 0.02], [0.05, 0.05], [0.015, 0.08], [0.015, 0.8], [0, 0.82]], { seg: 10 });
  k.torus(0, 0.72, 0, 0.09, 0.01, 12, 4);
  k.m(M.silver); k.ball(0, 0.85, 0, 0.035, 1.3, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1;
    k.m(M.iron); k.rod([x, 0.1, z], [x, 0.75, z], 0.008, 4);
    if (i === 0) k.rb(x, 0.14, z, 0.1, 0.12, 0.01, 0.004);
    k.m(M.silver); k.ball(x, 0.78, z, 0.02, 1.4, 6);
  }
}

export function logBasket(k) {
  k.m(M.iron);
  k.lathe2(0, 0, 0, [[0, 0], [0.25, 0], [0.3, 0.3], [0.28, 0.3], [0.24, 0.03], [0, 0.03]], { seg: 14 });
  k.m('bark', 0.7);
  for (let i = 0; i < 6; i++) { const a = i * 2.4, r = i ? 0.13 : 0; tube(k, [[Math.cos(a) * r, 0.05, Math.sin(a) * r], [Math.cos(a) * r * 1.6, 0.5 + (i % 3) * 0.06, Math.sin(a) * r * 1.6]], 0.06, { seg: 7, caps: 'end' }); }
  k.mark('cyl', 0, 0, 0, { r: 0.3, h: 0.5 });
}

/** Silver tray with decanter. */
export function tray(k, x, y, z, rot = 0) {
  k.tf(x, y, z, rot, () => {
    P.plate(k, 0, 0, 0, 0.2, { mat: M.silver, sx: 1.4 });
    decanter(k, -0.08, 0.01, 0);
    goblet(k, 0.1, 0.01, 0.05);
  });
}

/** Small bubbling cauldron on a stand, for a potions corner. */
export function brewPot(k, x, y, z) {
  P.cauldron(k, x, y, z, 0.16, { mat: M.iron, brew: [0.1, 0.6, 0.3] });
  k.mark('halo', x, y + 0.3, z, { size: 0.6, color: [0.02, 0.08, 0.04] });
}

/** Longcase clock in dark wood and silver. */
export function clock(k) {
  k.m(M.wood); k.jitterUV();
  k.rb(0, 0.35, 0, 0.62, 0.7, 0.38, 0.015); k.rb(0, 0.05, 0, 0.68, 0.1, 0.42, 0.015);
  k.rb(0, 1.25, -0.02, 0.46, 1.1, 0.3, 0.012);
  k.rb(0, 2.1, 0, 0.62, 0.62, 0.38, 0.015); k.rb(0, 2.45, 0.01, 0.72, 0.08, 0.44, 0.02);
  k.slab([[-0.3, 2.49], ...archHead(0.6, 'ogee', 0.3, 6).map(([x, y]) => [x, y + 2.49]), [0.3, 2.49]].slice(1, -1), -0.15, 0.18, { bevel: 0.01 });
  k.m(M.woodC); k.rb(0, 0.38, 0.192, 0.44, 0.44, 0.015, 0.006);
  k.m('black'); k.rectXY(-0.13, 0.85, 0.13, 1.65, 0.132);
  k.m(M.silver); k.rod([0.03, 1.65, 0.14], [0.05, 1.1, 0.14], 0.006, 4); k.tf(0.05, 1.08, 0.14, [PI / 2, 0, 0], () => k.cyl(0, 0, 0, 0.07, 0.07, 0.01, 16));
  k.m('glass'); k.rectXY(-0.13, 0.85, 0.13, 1.65, 0.16);
  k.m(M.wood); for (const s of [-1, 1]) { k.turn(s * 0.27, 1.8, 0.2, 0.025, 0.6, TURN.post, 6); k.turn(s * 0.22, 0.7, 0.13, 0.022, 1.1, TURN.post, 6); }
  k.m('art_clock', 0.8); const c = k.vertex(0, 2.1, 0.195, 0, 0, 1, 0.5, 0.5);
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; k.vertex(Math.cos(a) * 0.2, 2.1 + Math.sin(a) * 0.2, 0.195, 0, 0, 1, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); }
  for (let i = 0; i < 24; i++) k.t(c, c + 1 + i, c + 2 + i);
  k.m(M.silver); k.tf(0, 2.1, 0.2, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.21, 0.015, 24, 4));
  for (const s of [-1, 0, 1]) k.turn(s * 0.32, s ? 2.49 : 2.77, 0.15, 0.03, 0.16, TURN.finial, 6);
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: 0.65, sy: 2.5, sz: 0.4 });
}

/** Velvet hanging with an embroidered serpent, for bare wall bays. Origin top centre. */
export function hanging(k, w, h) {
  k.tf(0, -h, 0, 0, () => P.tapestry(k, w, h, 'art_tap_green', { rodMat: M.silverD, z: 0.1 }));
}

export function satchel(k) {
  k.m(M.leatherK);
  k.soft(0, 0.14, 0, 0.38, 0.28, 0.13, 0.04, 0.015, { sub: 2, seg: 1 });
  k.soft(0, 0.2, 0.07, 0.39, 0.18, 0.03, 0.012, 0.005, { sub: 1, seg: 1 });
  k.m(M.silverD); for (const s of [-1, 1]) k.bx(s * 0.1, 0.14, 0.088, 0.03, 0.035, 0.01);
  k.m(M.leatherK); tube(k, spline([[-0.19, 0.22, 0], [-0.26, 0.05, 0.1], [-0.1, 0.01, 0.25], [0.15, 0.01, 0.22], [0.25, 0.06, 0.08], [0.19, 0.22, 0]], 4), (t) => [0.018, 0.004], { seg: 4 });
}

/** Wall bracket shelf with a skull, for narrow spots. */
export function skullShelf(k) {
  k.m(M.trimL, 0.9); corbel(k, 0.36, 0.34, 0.3, { n: 3 });
  skull(k, 0, 0, 0.16, 1.3, 0.2, { res: 16 });
}
