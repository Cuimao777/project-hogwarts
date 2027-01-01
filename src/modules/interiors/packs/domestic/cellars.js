// The castle cellars: vaulted stores of wine, ale and provisions.
import { MAT, PI, TAU, lerp, mul, curve, rev, blob, zAxis, rod4, tmpl, put, turned, leaf, P, cue, AMBER, JAMS, WINES, CROCKS } from './common.js';
import { respondG } from './karch.js';
import { candles, hangLamp, torch, caskRack, provPole, shelves } from './fixtures.js';
import { barrels, caskPyramid, sacks, crates, workTable, menuBoard } from './pieces.js';
import { lyingCask, bottleG } from './ware.js';
import { gobletG } from './food.js';
import { vaultGrid } from './vault.js';

const X0 = -12.6, X1 = 13, Z0 = -13, Z1 = 13;
// pier lines straddle the axis and the doorway
const GX = [-12.6, -7.6, -2.6, 2.6, 7.8, 13];
const GZ = [-13, -7.6, -2.4, 3.6, 10.4, 13];
const V = vaultGrid('cellar', { xs: GX, zs: GZ, ys: 3.0, rise: 2.9 });
const mid = (a, i) => (a[i] + a[i + 1]) / 2;
const wood = (r) => { const v = r.range(0.55, 1); return [v, v * 0.95, v * 0.9]; };

function pierG(g) {
  const h = V.ys, w = 0.42;
  g.m(MAT.ctrim).c(0.8); g.bmm(-w - 0.12, 0, -w - 0.12, w + 0.12, 0.35, w + 0.12, 0.03, { skip: 'y' }); g.c(1);
  const oct = (r) => { const c = r * 0.3; return [[-r + c, -r], [r - c, -r], [r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c]]; };
  for (let i = 0; i < 4; i++) { g.jit(0.18); g.slab(oct(w - (i % 2) * 0.01), lerp(0.35, h - 0.45, i / 4), lerp(0.35, h - 0.45, (i + 1) / 4) - 0.01, { bevel: 0.02, top: false }); }
  g.c(1);
  g.bmm(-w - 0.04, h - 0.46, -w - 0.04, w + 0.04, h - 0.36, w + 0.04, 0.02);
  g.bmm(-w - 0.1, h - 0.36, -w - 0.1, w + 0.1, h - 0.2, w + 0.1, 0.03);
  g.bmm(-w - 0.18, h - 0.2, -w - 0.18, w + 0.18, h + 0.1, w + 0.18, 0.03);
}

/** Masonry wine bins filling an arch. Wall frame. */
function wineBins(R, w = 4.2, h = 3.0) {
  const r = R.sub('bins' + R.fr.x + R.fr.z), d = 0.55, nc = Math.round(w / 1.4), cw = w / nc, nr = Math.floor((h - 0.3) / 0.72);
  R.solid(0, d / 2, w, d, h);
  R.geo((g) => {
    g.m(MAT.soot).c(0.5).vrect(-w / 2, 0.3, w / 2, 0.3 + nr * 0.72, 0.02); g.c(1);
    g.m(MAT.ctrim);
    g.bmm(-w / 2 - 0.08, 0, 0, w / 2 + 0.08, 0.3, d + 0.04, 0.02, { skip: 'y' });
    for (let i = 0; i <= nc; i++) { const x = -w / 2 + i * cw; g.bmm(x - 0.07, 0.3, 0, x + 0.07, 0.3 + nr * 0.72, d, 0.015, { skip: 'y' }); }
    for (let j = 1; j <= nr; j++) { const y = 0.3 + j * 0.72; g.jit(0.15); g.bmm(-w / 2 - 0.08, y - 0.1, 0, w / 2 + 0.08, y, d + 0.02, 0.015); }
    g.c(1);
    g.m(MAT.chalk).c(0.3); for (let i = 0; i < nc; i++) for (let j = 1; j <= nr; j++) { const x = -w / 2 + (i + 0.5) * cw, y = 0.3 + j * 0.72 - 0.06; g.vrect(x - 0.15, y, x + 0.05 + ((i * 7 + j) % 3) * 0.06, y + 0.02, d + 0.025); }
    g.c(1);
  });
  for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
    const x = -w / 2 + (i + 0.5) * cw, y = 0.3 + j * 0.72, s = Math.min(1.05, (cw - 0.16) / 1.2);
    if (r() < 0.12) { for (let k = 0; k < 4; k++) P(R, k % 2 ? 'bottle' : 'bottle2', x - 0.4 + k * 0.26, y, 0.3, r() * 6, { tint: mul(r.pick(WINES), 2) }); continue; }
    P(R, 'winestack', x, y, 0.25, 0, { s: [s, r() < 0.25 ? 0.6 : 1, 1] });
  }
}

/** The great tun: a giant cask on a stone cradle. Wall frame. */
function greatTun(R) {
  const rad = 1.55, L = 3.0, cy = 2.15, cz = 1.75;
  R.solid(0, 1.7, 3.3, 3.4, 3.7);
  R.geo((g) => {
    g.m(MAT.ctrim);
    for (const z of [cz - 0.9, cz + 0.9]) { g.prism([[-1.5, 0], [1.5, 0], [1.4, 1.3], [1.0, 1.0], [0.5, 0.72], [0, 0.62], [-0.5, 0.72], [-1.0, 1.0], [-1.4, 1.3]], z - 0.25, z + 0.25, { bevel: 0.03 }); }
    g.in(0, cy, cz, 0, () => {
      lyingCask(g, rad, L, { seg: 40, n: 8, bulge: 0.14, hoops: [0.05, 0.12, 0.22, 0.34, 0.66, 0.78, 0.88, 0.95], planks: false });
      const zf = L / 2 - L * 0.04, e = rad * 0.86 * 0.93;
      g.m(MAT.oakd).c(0.5); for (let i = -5; i <= 5; i++) { const x = (i / 5.6) * e, l = Math.sqrt(e * e - x * x); g.vrect(x - 0.008, -l, x + 0.008, l, zf + 0.004); } g.c(1);
      g.m(MAT.oakd); for (const y of [-0.6, 0.65]) { const l = Math.sqrt(e * e - y * y) - 0.05; g.bmm(-l, y - 0.07, zf, l, y + 0.07, zf + 0.08, 0.015); g.m(MAT.iron); for (let x = -l + 0.15; x < l; x += 0.3) g.bx(x - 0.02, y - 0.02, zf + 0.08, x + 0.02, y + 0.02, zf + 0.1, 'z'); g.m(MAT.oakd); }
      zAxis(g, 0, 0, zf, () => { g.m(MAT.iron); rev(g, [[e * 0.99, 0.0], [e * 0.99, 0.03], [e * 0.94, 0.03], [e * 0.94, 0]], { seg: 40 }); });
      // carved vine around the roundel
      g.m(MAT.oak); for (const s of [-1, 1]) { const vine = curve(10, (t) => [s * (0.45 + t * 0.55), 0.05 + Math.sin(t * 7) * 0.12, zf + 0.03]); g.tube(vine, 0.018, { seg: 4 }); for (let i = 1; i < 10; i += 2) leaf(g, vine[i], [s * 0.5, i % 4 === 1 ? 1 : -1, 0], 0.16, 0.07, [0.9, 0.9, 0.9], [1, 1, 1], { n: 1, droop: 0, up: [0, 0, 1] }); }
      g.c(1);
      // carved roundel
      zAxis(g, 0, 0.05, zf, () => { g.m(MAT.oak); rev(g, [[0.42, 0], [0.42, 0.06], [0.36, 0.09], [0.32, 0.05], [0, 0.05]], { seg: 24 }); });
      g.m(MAT.brass); for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) blob(g, (i - row / 2) * 0.1, -0.12 + row * 0.09, zf + 0.08, 0.052, [1, 1, 1], { seg: 8, fine: true }); g.c(1); g.rod([0, 0.18, zf + 0.08], [0.04, 0.32, zf + 0.08], 0.015, 0.012, 5);
      // great brass tap
      g.m(MAT.brass); g.rod([0, -0.85, zf], [0, -0.85, zf + 0.4], 0.07, 0.055, 10); g.rod([0, -0.85, zf + 0.38], [0, -1.05, zf + 0.42], 0.05, 0.04, 8); g.bx(-0.14, -0.7, zf + 0.22, 0.14, -0.66, zf + 0.26); g.bx(-0.02, -0.85, zf + 0.22, 0.02, -0.68, zf + 0.26);
      zAxis(g, 0, -0.85, zf, () => rev(g, [[0.14, 0], [0.12, 0.05], [0.07, 0.06]], { seg: 12 }));
    });
    // ladder
    g.m(MAT.raw); g.in(1.75, 0, cz + 0.6, [0, 0, 0.12], () => { for (const s of [-1, 1]) g.bx(-0.03, 0, s * 0.22 - 0.03, 0.03, 3.2, s * 0.22 + 0.03); for (let y = 0.3; y < 3.1; y += 0.32) g.bx(-0.02, y, -0.22, 0.02, y + 0.04, 0.22); });
  });
  P(R, 'bucket', 0, 0, cz + L / 2 + 0.4, 0, { s: 1.3 });
  for (const s of [-1, 1]) { P(R, 'keg', s * 1.2, 0, cz + L / 2 + 0.35, s); }
  candles(R, -1.2, 0.6, cz + L / 2 + 0.35, { light: 4, r: 5 });
  const q = cue(R, 0, 1.2, cz + L / 2 + 0.4);
  R.use(0, 1.3, cz + L / 2 + 0.3, '拧开大酒桶 Draw from the great tun', () => { q.sound('splash', 0.5); q.burst('splash', [0.8, 0.5, 0.15], 0.6); q.say('龙头里涌出一股甜香的黄油啤酒。', 'A sweet stream of butterbeer gushes from the tap.'); }, { id: 'tun', r: 0.8 });
}

/** Back-to-back cask stillages down the middle of an aisle. */
function doubleRack(R, x, z, yaw, n, tiers = 2) {
  R.at(x, 0, z, yaw, () => { caskRack(R, n, tiers, { k: 'a', taps: 0.3 }); R.at(0, 0, 0, PI, () => caskRack(R, n, tiers, { k: 'b', taps: 0.3 })); });
}

function tasting(R, x, z) {
  R.post(x, z, 0.75, 1.0);
  R.at(x, 0, z, 0, () => {
    R.geo((g) => {
      g.m(MAT.oak); rev(g, [[0, 0.9], [0.78, 0.9], [0.8, 0.93], [0.78, 0.97], [0, 0.97]], { seg: 24 });
      g.m(MAT.brass); rev(g, [[0.805, 0.92], [0.805, 0.95]], { seg: 24 });
      for (let i = 0; i < 5; i++) gobletG(g, Math.cos(i * 1.3) * 0.5, 0.97, Math.sin(i * 1.3) * 0.5, i % 2 ? MAT.silver : MAT.pewter, [0.25, 0.02, 0.03], 1.1);
    });
    P(R, 'barrel', 0, 0, 0, 0, { s: [1.2, 0.98, 1.2], solid: false });
    candles(R, 0, 0.97, 0, { light: 5, r: 6, s: 1.2 });
    P(R, 'cheese', 0.35, 0.97, -0.3, 0.8, { s: 0.9 });
    R.breakable('dom_bottle', -0.4, 0.97, 0.25, 0, { tint: [0.05, 0.1, 0.04], s: 1.1 });
    R.breakable('dom_bottle2', -0.3, 0.97, -0.35, 0, { tint: [0.25, 0.12, 0.03], s: 1.1 });
    P(R, 'cookbook', 0.3, 0.97, 0.4, 0.6, { s: 0.8 });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; P(R, 'stool', Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  });
}

/** A bottle drifting from the bins to the tasting table and back. */
function flyingBottle(R, x, y, z, len, yaw, ph) {
  R.mover(x, y, z, yaw, (g) => { g.c(0.04, 0.09, 0.04); bottleG(g, 1.3, 0); g.tintable(false); }, (t) => { const a = t * 0.25 + ph; return { x: Math.sin(a) * len, y: Math.sin(t * 1.5 + ph) * 0.12, rz: -Math.cos(a) * 0.5, ry: t }; }, { key: 'dom_flybottle', pad: len + 1 });
}

/** Screw press for apples and grapes. */
function press(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.9, 1.4, 2.4, 0, { walk: false });
    R.geo((g) => {
      g.m(MAT.oakd);
      g.bmm(-0.95, 0, -0.6, 0.95, 0.35, 0.6, 0.03, { skip: 'y' });
      for (const s of [-1, 1]) { g.bmm(s * 0.78 - 0.1, 0.3, -0.1, s * 0.78 + 0.1, 2.3, 0.1, 0.02); for (const e of [-1, 1]) rod4(g, [s * 0.78, 0.35, e * 0.5], [s * 0.78, 1.1, e * 0.08], 0.08); }
      g.bmm(-1.0, 2.1, -0.16, 1.0, 2.4, 0.16, 0.03);
      g.m(MAT.iron); for (const s of [-1, 1]) g.bx(s * 0.78 - 0.12, 2.08, -0.17, s * 0.78 + 0.12, 2.42, 0.17);
      // slatted basket
      g.m(MAT.raw);
      for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; g.in(Math.cos(a) * 0.5, 0.4, Math.sin(a) * 0.5, -a, () => { g.jit(0.25); g.bx(-0.02, 0, -0.055, 0.02, 0.75, 0.055, 'y'); }); }
      g.c(1).m(MAT.iron); for (const y of [0.5, 0.8, 1.05]) rev(g, [[0.53, y], [0.53, y + 0.05]], { seg: 22 });
      g.m(MAT.oak); rev(g, [[0.6, 0.35], [0.62, 0.42], [0.55, 0.42], [0, 0.4]], { seg: 22 }); g.bx(-0.08, 0.36, 0.55, 0.08, 0.42, 0.85);
      rev(g, [[0.46, 1.0], [0.46, 1.1], [0, 1.1]], { seg: 18 }); g.bmm(-0.3, 1.1, -0.12, 0.3, 1.25, 0.12, 0.02);
      // screw
      g.m(MAT.iron); rev(g, curve(24, (t) => [0.06 + (Math.round(t * 24) % 2) * 0.02, 1.25 + t * 1.3]), { seg: 8, keep: true });
      g.rod([-0.6, 1.6, 0], [0.6, 1.6, 0], 0.025, 0.025, 6); turned(g, 0, 2.55, 0, 0.15, 0.07, 'knob');
    });
    P(R, 'bucket', 0, 0, 1.0, 0, { s: 1.1 });
    P(R, 'basket_apple', 1.35, 0, 0.3, 0, { s: 1.2 }); P(R, 'crate_apple', -1.4, 0, 0.2, 0.4); P(R, 'crate_apple', -1.4, 0.36, 0.2, 0.1);
    R.post(1.35, 0.3, 0.32, 0.5); R.solid(-1.4, 0.2, 0.6, 0.45, 0.7, 0.3);
  });
}

function build(R) {
  const r = R.sub('cellar');
  // ---- structure
  const piers = [];
  for (let i = 1; i < GX.length - 1; i++) for (let j = 1; j < GZ.length - 1; j++) piers.push([GX[i], GZ[j], i, j]);
  for (const [x, z] of piers) R.post(x, z, 0.5, 3, { force: true, walk: false });
  R.geo((g) => {
    V.build(g, { web: MAT.cvault, rib: MAT.ctrim, aw: 0.7, ad: 0.4, rw: 0.2, n: 5 });
    const p = tmpl('cpier', pierG), rs = tmpl('cresp', (q) => respondG(q, 0.8, 0.3, V.ys, MAT.ctrim));
    for (const [x, z] of piers) put(g, p, x, 0, z);
    for (let i = 1; i < GX.length - 1; i++) { put(g, rs, GX[i], 0, Z0, 0); put(g, rs, GX[i], 0, Z1, PI); }
    for (let j = 1; j < GZ.length - 1; j++) { put(g, rs, X0, 0, GZ[j], PI / 2); put(g, rs, X1, 0, GZ[j], -PI / 2); }
    // drainage channel down the middle
    g.m(MAT.ctrim).c(0.6); for (const s of [-1, 1]) g.hrect(s * 1.2 - 0.12, Z0, s * 1.2 + 0.12, Z1, 0.006); g.c(1);
    const q = g.R; for (let i = 0; i < 30; i++) R.fx.stain(q.range(X0 + 1, X1 - 1), 0.01, q.range(Z0 + 1, Z1 - 1), q.range(0.7, 2), q.range(0.25, 0.5));
    // cobwebs tucked into the corners
    for (const [x, z, sx, sz] of [[X0, Z0, 1, 1], [X1, Z0, -1, 1], [X1, Z1, -1, -1], [X0, Z1, 1, -1]]) { R.fx.web([x + sx * 0.03, 3.4, z + sz * 0.03], [sx, 0, 0], [0, -1, 0], 1.0, 0.35); R.fx.web([x + sx * 0.03, 3.4, z + sz * 0.03], [0, 0, sz], [0, -1, 0], 1.0, 0.35); }
    for (const [x, z, i, j] of piers) if ((i * 3 + j) % 4 === 0) R.fx.web([x + 0.43, V.ys - 0.45, z], [1, 0, 0], [0, -1, 0], 0.5, 0.3);
  });
  const W = (x, z, yaw, fn) => R.at(x, 0, z, yaw, fn);
  const N = (i, fn) => W(mid(GX, i), Z0, 0, fn), S = (i, fn) => W(mid(GX, i), Z1, PI, fn), E = (j, fn) => W(X1, mid(GZ, j), -PI / 2, fn), Wst = (j, fn) => W(X0, mid(GZ, j), PI / 2, fn);

  // ---- wine end (north and east)
  N(2, () => greatTun(R));
  N(1, () => wineBins(R, 3.9, 3.2)); N(3, () => wineBins(R, 3.9, 3.2));
  N(0, () => caskRack(R, 3, 3, { gap: 0.3 })); N(4, () => caskRack(R, 3, 3, { gap: 0.3 }));
  E(0, () => caskRack(R, 4, 3, { gap: 0.25 })); E(1, () => wineBins(R, 3.9, 3.2)); E(2, () => caskRack(R, 4, 3, { gap: 0.25 }));
  E(3, () => shelves(R, -2.6, 2.6, { h: 3.0, kind: 'cheese', mat: MAT.raw, low: ['keg', 'sack'], texAbove: 2.2 }));
  E(4, () => { P(R, 'amphora', -0.5, 0, 0.45, 0, { s: 1.3 }); P(R, 'amphora', 0.3, 0, 0.45, 1, { s: 1.2 }); P(R, 'amphora', -0.1, 0, 1.1, 2); });

  // ---- provision end (south and west)
  S(0, () => sacks(R, 0, 0.8, 0, { more: false })); S(1, () => shelves(R, -1.9, 1.9, { h: 3.0, mat: MAT.raw, texAbove: 2.2 }));
  S(2, () => { caskPyramid(R, 0, 0.8, 0, 4, { rows: 3, tap: true }); });
  S(3, () => shelves(R, -1.9, 1.9, { h: 3.0, kind: ['jarrow', 'crockrow', 'jarrow'], mat: MAT.raw, texAbove: 2.2 }));
  S(4, () => { crates(R, -0.4, 0.6, 0); });
  Wst(0, () => caskRack(R, 4, 2)); Wst(1, () => { barrels(R, -0.8, 0.55, 5, { candle: 1 }); barrels(R, 1.2, 1.6, 2); });
  Wst(2, () => shelves(R, -2.3, 2.3, { h: 3.0, mat: MAT.raw, texAbove: 2.2 }));
  Wst(4, () => { P(R, 'sackpile', 0, 0, 0.65, 0); });
  // cellarer's desk by the door
  W(X0, 4.85, PI / 2, () => {
    P(R, 'barrel', 0, 0, 0.5, 0); P(R, 'cookbook', 0, 0.92, 0.5, 0.3, { s: 0.9 });
  });
  W(X0, 9.3, PI / 2, () => { P(R, 'keg', 0, 0, 0.4, 0, { s: 1.2 }); R.post(0, 0.4, 0.3, 0.75); R.breakable('dom_crock', 0, 0.72, 0.4, 0, { tint: CROCKS[1], s: 1.3 }); });
  W(-7.6 - 0.42, 3.6, -PI / 2, () => R.geo((g) => menuBoard(g, 0, 1.3, 0.8, 0.8)));

  // ---- racks between the piers
  doubleRack(R, -7.6, mid(GZ, 1), PI / 2, 3); doubleRack(R, -7.6, mid(GZ, 2), PI / 2, 4);
  doubleRack(R, 7.8, mid(GZ, 1), PI / 2, 3); doubleRack(R, 7.8, mid(GZ, 2), PI / 2, 4); doubleRack(R, 7.8, mid(GZ, 3), PI / 2, 4);
  doubleRack(R, mid(GX, 1), -7.6, 0, 3); doubleRack(R, mid(GX, 3), -7.6, 0, 3);
  doubleRack(R, mid(GX, 1), 10.4, 0, 3, 2);
  R.at(-2.6, 0, mid(GZ, 2), PI / 2, () => caskRack(R, 3, 1, { taps: 0.5 }));
  R.at(-2.6, 0, mid(GZ, 1), PI / 2, () => caskRack(R, 3, 1, { taps: 0.5 }));
  R.at(2.6, 0, mid(GZ, 1), -PI / 2, () => caskRack(R, 3, 1, { taps: 0.6 }));

  // ---- tasting corner and loose stores
  tasting(R, 0, -5.0);
  flyingBottle(R, -1.5, 2.2, -6.4, 1.6, 0.3, 0); flyingBottle(R, 4.0, 2.3, -4.6, 1.4, PI / 2, 2);
  caskPyramid(R, 4.8, 1.0, -PI / 2, 3, { tap: true });
  sacks(R, -4.8, 0.9, PI / 2, { more: false });
  press(R, -5.2, 6.4, 1.9);
  crates(R, -5.1, -5.0, 0.3);
  barrels(R, 4.6, -5.4, 3, { candle: 1 });
  workTable(R, 4.8, 7.0, PI / 2, 2.6, 1.1, 0.9, { under: ['keg', 'crate_spud'] });
  R.at(4.8, 0, 7.0, PI / 2, () => {
    P(R, 'cheesetower', -0.7, 0.9, 0, 0.3); P(R, 'wheels', 0.2, 0.9, -0.15, 0, { s: 0.8, solid: false }); P(R, 'cheese', 0.85, 0.9, 0.2, 0.2, { s: 1.2 });
    R.movable('dom_wheel', 0.8, 0.9, -0.25, 0, { s: 0.8 });
    for (let i = 0; i < 3; i++) R.breakable('dom_jar', -0.1 + i * 0.18, 0.9, 0.38, 0, { tint: JAMS[i], s: 1.3 });
  });
  provPole(R, [2.6, 3.3, 4.3], [2.6, 3.3, 9.9], { step: 0.65, s: 0.8, set: ['hangham', 'salami', 'sausagestr', 'hangham', 'onions'] });
  provPole(R, [-7.1, 3.3, 10.4], [-3.1, 3.3, 10.4], { step: 0.55, set: ['onions', 'garlic', 'herbs', 'hangham'] });
  provPole(R, [8.3, 3.3, 3.6], [12.6, 3.3, 3.6], { step: 0.6, set: ['hangham', 'salami', 'garlic'] });
  P(R, 'cask', 3.4, 0.4, 11.6, 0.7, { tint: wood(r) }); R.post(3.4, 11.6, 0.5, 0.8);
  P(R, 'keg', 4.3, 0, 11.9, 1); R.post(4.3, 11.9, 0.25, 0.6);
  P(R, 'pumpkins', -10.4, 0, 1.6, 1); barrels(R, 10.6, 11.6, 3, { yaw: 2.5 });
  P(R, 'wheels', 10.6, 0, 6.0, 0, { s: 1.3 }); P(R, 'wheels', 10.4, 0, 6.9, 1); P(R, 'wheels', 10.7, 0, 8.2, 2, { s: 1.1 });
  P(R, 'cask', -10.6, 0.4, -9.6, 0.4, { tint: wood(r) }); R.post(-10.6, -9.6, 0.5, 0.8);
  P(R, 'trolley', 1.9, 0, 1.8, 1.4); R.at(1.9, 0, 1.8, 1.4, () => { P(R, 'bottlerow', 0, 0.87, 0, 0, { s: 0.75 }); });

  // loose stores between the piers of the near bay
  barrels(R, -2.6, 5.0, 2, { yaw: -PI / 2, candle: 1 });
  P(R, 'keg', -3.2, 0, 6.1, 0.5); R.post(-3.2, 6.1, 0.25, 0.6);
  P(R, 'crate', 2.6, 0, 5.0, 0.15); P(R, 'crate_apple', 2.6, 0.6, 5.0, 1.3); P(R, 'crate_spud', 2.65, 0, 5.8, 1.5); R.solid(2.65, 5.8, 0.45, 0.62, 0.45);
  P(R, 'sack', 2.6, 0, 8.6, 1, { s: 1.1 }); P(R, 'onionsack', 2.5, 0, 9.2, 2); R.solid(2.55, 8.9, 0.6, 1.2, 0.7);
  P(R, 'amphora', -2.6, 0, 9.2, 0.5, { s: 1.1 });

  // ---- light
  const lamps = [[0, -4.6, 12], [0, 0.7, 11], [0, 6.4, 11], [-5.2, 6.4, 10], [10.4, 7.0, 9], [10.4, -5.0, 8], [-10.1, -5.0, 8], [-10.1, 7.0, 10], [-10.1, 0.7, 9], [-10.1, -10.3, 8], [-5.1, -5.0, 10], [5.2, -5.0, 10], [4.8, 7.0, 11], [10.4, 0.7, 10], [10.4, -10.3, 8], [-5.1, 11.4, 8], [5.2, -10.3, 9], [-5.1, -10.3, 9]];
  for (const [x, z, l] of lamps) hangLamp(R, x, 3.1, z, { prop: 'ironlamp', s: 1.3, light: l * 1.3, r: 7, color: AMBER, links: 0.6, halo: 0.12, vol: 0.15 });
  for (const s of [-1, 1]) torch(R, X0, 2.2, 7 + s * 1.6, PI / 2, { light: s > 0 ? 10 : 0, r: 7 });
  R.light(0.8, 3.8, -7.6, { i: 14, r: 7, color: AMBER, flicker: 0.08, vol: 0.15, size: 0.8 });
  R.geo(() => R.fx.mist(0, 0.25, 0, 24, 24, [0.7, 0.6, 0.5], 0.12));

  R.nodes.forEach((n, i) => { if (n.z < -8) R.node(0, -7.4, i); });
  R.view([-0.6, 1.75, 9.4], [0.3, 2.0, -12], 70);
  R.view([-11.2, 1.8, 7.6], [4, 1.6, 2], 72);
  R.view([0.5, 1.9, -1.6], [-0.2, 2.0, -11], 70);
}

export const cellars = {
  style: { wall: MAT.rubble, trim: MAT.ctrim, floor: MAT.cfloor, ceil: MAT.cvault, ceiling: 'custom', wallTop: 6, ceilAt: V.at, cornice: false, plinth: false, shafts: false, dado: null, tint: [1, 1, 1] },
  look: { min: 0.7, bounce: [0.016, 0.01, 0.006], base: [0.004, 0.005, 0.007], fill: [0.002, 0.003, 0.005], haze: 0.01, topFall: 0.35, grime: 1, damp: 0.35, day: 0, sun: 0 },
  reroute: true, fixtures: false, build,
};
