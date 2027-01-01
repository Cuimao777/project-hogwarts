// Larger set pieces and clutter clusters shared by the kitchens and cellars.
import { LIVE, setFire } from './shader.js';
import { MAT, C, PI, TAU, clamp, lerp, curve, v3, hex, mul, mix, rev, lump, blob, ell, stick, limb, ringV, zAxis, xAxis, hoop, rod4, chain, hangRod, hook, tmpl, put, turned, wrapMould, frameRect, segArch, voussoirs, quoins, shift, patch, stroke, circ, ceilHere, P, cue, steam, ease, spriteI, fireSlot, FIRE, AMBER, WARM, HOUSE, COPPERS, CROCKS, JAMS, WINES } from './common.js';
import { dishGeo, runGeo, cakeTier, standG } from './food.js';
import { caskG, lyingCask, spoonG, crateG, lanternG } from './ware.js';
import { tableG, blockG, candles, chopper, stirrer, roller, whisker, simmer, hangLamp } from './fixtures.js';

const wood = (r) => { const v = r.range(0.72, 1); return [v, v * 0.96, v * 0.92]; };
const sub = (R, s) => R.sub(s + R.fr.x.toFixed(1) + ',' + R.fr.z.toFixed(1));
export const sizeOf = (R, n) => R.W.kit.defs.get('dom_' + n)?.size || [0.4, 0.3, 0.4];

// ------------------------------------------------------------------ clutter clusters (wall frame or free)
/** Group of standing barrels. */
export function barrels(R, x, z, n = 4, o = {}) {
  const r = sub(R, 'bar' + x + z), sp = [[0, 0], [0.74, 0.05], [0.36, 0.66], [-0.72, 0.08], [1.1, 0.7], [-0.38, 0.68], [1.48, 0.02]];
  R.at(x, 0, z, o.yaw || 0, () => {
    for (let i = 0; i < Math.min(n, sp.length); i++) {
      const [a, b] = sp[i], s = r.range(0.92, 1.08);
      P(R, 'barrel', a, 0, b, r() * 6, { s, tint: wood(r) });
      const top = 0.92 * s;
      if (i === 0 && o.candle) candles(R, a, top, b, { light: o.candle > 1 ? o.candle : 0 });
      else if (i === 1 && r() < 0.7) P(R, r.pick(['keg', 'wheel', 'crock', 'jug']), a, top, b, r() * 6, { tint: CROCKS[i] });
      else if (i === 3) P(R, 'keg', a + 0.02, top, b, r() * 6, { s: 0.9, tint: wood(r) });
    }
  });
}
/** Pyramid of lying casks on timber skids, heads toward +Z. */
export function caskPyramid(R, x, z, yaw, n = 3, o = {}) {
  const r = sub(R, 'pyr' + x + z), s = o.s || 1, p = 0.82 * s, R0 = 0.4 * s;
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, n * p, 1.0 * s, Math.min(2, (n * 0.7 + 0.2) * s), 0);
    R.geo((g) => {
      g.m(MAT.oakd);
      for (const e of [-1, 1]) g.bmm(-n * p / 2 - 0.1, 0, e * 0.28 * s - 0.07, n * p / 2 + 0.1, 0.12, e * 0.28 * s + 0.07, 0.015, { skip: 'y' });
      for (const e of [-1, 1]) for (const q of [-1, 1]) { const cx = e * (n * p / 2 - 0.08); g.prism([[cx - 0.1, 0.12], [cx + 0.1, 0.12], [cx + e * 0.1, 0.28]], q * 0.28 * s - 0.06, q * 0.28 * s + 0.06); }
    });
    const rows = o.rows || n;
    for (let j = 0; j < rows; j++) for (let i = 0; i < n - j; i++) {
      const k = j === 0 && i === 1 && o.tap ? 'casktap' : o.prop || 'cask';
      P(R, k, (i - (n - j - 1) / 2) * p, 0.08 + R0 + j * 0.7 * s, r.range(-0.05, 0.05), 0, { s, rot: [0, 0, k === 'casktap' ? 0 : r.range(-0.5, 0.5)], tint: wood(r) });
    }
  });
}
/** Heap of sacks. */
export function sacks(R, x, z, yaw = 0, o = {}) {
  const r = sub(R, 'sack' + x + z);
  R.at(x, 0, z, yaw, () => {
    P(R, 'sackpile', 0, 0, 0, r.range(-0.1, 0.1));
    const open = o.open || ['floursack', 'grainsack', 'spudsack', 'onionsack'];
    P(R, 'sack', -1.15, 0, -0.1, r() * 6, { s: 1.1, tint: wood(r) });
    P(R, 'sack2', -1.05, 0, 0.42, r() * 6);
    P(R, r.pick(open), 1.2, 0, 0.1, r() * 6);
    if (o.more !== false) P(R, r.pick(open), 0.5, 0, 0.85, r() * 6, { s: 0.95 });
    R.solid(-1.1, 0.15, 0.6, 1.0, 0.7, 0); R.post(1.2, 0.1, 0.28, 0.6);
  });
}
const VEG = ['crate_apple', 'crate_spud', 'crate_cabbage', 'crate_carrot', 'crate_apple', 'crate_spud'];
/** Stacked crates, open produce on top. */
export function crates(R, x, z, yaw = 0, o = {}) {
  const r = sub(R, 'cr' + x + z);
  R.at(x, 0, z, yaw, () => {
    P(R, 'crate', -0.4, 0, 0, r.range(-0.08, 0.08)); P(R, 'crate', 0.36, 0, 0.03, r.range(-0.08, 0.08));
    if (o.tall !== false) { P(R, 'crate', -0.38, 0.6, 0, r.range(-0.2, 0.2), { solid: false }); P(R, r.pick(VEG), -0.38, 1.2, 0, r.range(-0.3, 0.3)); }
    else P(R, r.pick(VEG), -0.4, 0.6, 0, r.range(-0.2, 0.2));
    P(R, r.pick(VEG), 0.36, 0.6, 0.03, r.range(-0.2, 0.2));
    P(R, r.pick(VEG), 1.08, 0, 0.1, 0.3); P(R, r.pick(['basket_apple', 'pumpkin', 'spudsack']), 0.2, 0, 0.68, r() * 6);
    R.solid(1.08, 0.1, 0.6, 0.45, 0.45, 0.3);
  });
}
/** Greengrocer's stepped stand of tilted crates. Wall frame. */
export function vegStand(R, w = 3.2) {
  const r = sub(R, 'veg'), n = Math.floor(w / 0.7);
  R.solid(0, 0.6, w, 1.2, 1.3, 0, { walk: false });
  const tiers = [[0.45, 0.95], [0.85, 0.6], [1.25, 0.27]];
  R.geo((g) => {
    g.m(MAT.raw);
    for (const [y, z] of tiers) g.in(0, y, z, [0.3, 0, 0], () => { g.bmm(-w / 2, -0.04, -0.24, w / 2, 0, 0.24, 0.01); g.bx(-w / 2, 0, 0.22, w / 2, 0.06, 0.25); });
    g.m(MAT.oak);
    for (let i = 0; i <= 2; i++) { const x = lerp(-w / 2 + 0.05, w / 2 - 0.05, i / 2); g.bx(x - 0.04, 0, 1.1, x + 0.04, 0.42, 1.18, 'y'); g.bx(x - 0.04, 0, 0.05, x + 0.04, 2.3, 0.13, 'y'); rod4(g, [x, 0.35, 1.14], [x, 1.3, 0.1], 0.06); }
    g.bx(-w / 2, 2.2, 0.05, w / 2, 2.3, 0.15); g.bx(-w / 2, 0.1, 1.12, w / 2, 0.18, 1.16);
  });
  tiers.forEach(([y, z], j) => { for (let i = 0; i < n; i++) { if (r() < 0.1) continue; P(R, VEG[(i + j * 2 + r.int(0, 1)) % 6], lerp(-w / 2, w / 2, (i + 0.5) / n), y, z, 0, { rot: [0.3, 0, 0] }); } });
  for (let i = 0; i < n * 1.5; i++) P(R, r.pick(['onions', 'garlic', 'herbs', 'chillies', 'herbs2']), lerp(-w / 2 + 0.2, w / 2 - 0.2, (i + 0.5) / (n * 1.5)), 2.2, 0.16, r() * 6, { s: 0.75 });
  R.seat(0, 1.8, PI, 'stand');
}
/** Wood store: stacked logs in a timber frame. Wall frame. */
export function woodStore(R, w = 3.6) {
  const n = Math.max(1, Math.round(w / 1.3)), bw = w / n;
  R.solid(0, 0.35, w, 0.7, 2, 0);
  R.geo((g) => {
    g.m(MAT.oakd);
    for (let i = 0; i <= n; i++) { const x = -w / 2 + i * bw; for (const z of [0.08, 0.62]) g.bmm(x - 0.05, 0, z - 0.05, x + 0.05, 2.2, z + 0.05, 0.012, { skip: 'y' }); }
    for (const z of [0.08, 0.62]) g.bmm(-w / 2 - 0.08, 2.2, z - 0.06, w / 2 + 0.08, 2.32, z + 0.06, 0.012);
    g.m(MAT.soot).vrect(-w / 2, 0, w / 2, 2.1, 0.03);
  });
  const r = sub(R, 'wood');
  for (let i = 0; i < n; i++) { const rows = 2 + (r() < 0.6 ? 1 : 0); for (let j = 0; j < rows; j++) P(R, 'logs', -w / 2 + (i + 0.5) * bw - 0.03, j * 0.66, 0.36, 0, { s: [(bw - 0.12) / 1.25, 1, 1], solid: false }); }
}

// ------------------------------------------------------------------ work furniture
export function workTable(R, x, z, yaw, L = 3, D = 1.2, h = 0.88, o = {}) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, L, D, h, 0);
    R.geo((g) => put(g, tmpl(`wt${L}_${D}_${h}_${o.top || ''}_${!!o.shelf}`, (q) => tableG(q, L, D, h, { shelf: o.shelf !== false, drawers: o.drawers, top: o.top })), 0, 0, 0));
    if (o.shelf !== false && o.under !== false) {
      const r = sub(R, 'under');
      for (let u = -L / 2 + 0.6; u < L / 2 - 0.5; u += r.range(0.7, 1.1)) { const k = r.pick(o.under || ['stockpot', 'pot', 'basket_apple', 'crate_spud', 'plates2', 'keg', 'bowls']); P(R, k, u, 0.21, r.range(-0.1, 0.1), r() * 6, { s: k === 'keg' ? 0.6 : k === 'stockpot' ? 0.85 : 1 }); }
    }
  });
  return h;
}
export function block(R, x, z, yaw = 0) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.4, 0.9, 0.88, 0);
    R.geo((g) => put(g, tmpl('block', (q) => blockG(q)), 0, 0, 0));
    chopper(R, -0.3, 0.88, 0.12, 0.1, { cleaver: true });
    P(R, 'ham', 0.35, 0.88, -0.15, 0.4, { s: 0.9 }); P(R, 'sausages', -0.35, 0.88, -0.25, 0, { s: 0.8 });
    P(R, 'bucket', 0.1, 0.19, 0, 0, { s: 0.75 });
    R.seat(-0.3, 0.95, PI, 'stand');
  });
}
/** Baker's cooling rack. */
export function coolRack(R, x, z, yaw = 0) {
  const r = sub(R, 'cool' + x + z), w = 1.5, d = 0.6, h = 2.0;
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, w, d, h, 0);
    R.geo((g) => put(g, tmpl('coolrack', (q) => {
      q.m(MAT.raw);
      for (const i of [-1, 1]) for (const j of [-1, 1]) q.bmm(i * w / 2 - 0.03, 0, j * d / 2 - 0.03, i * w / 2 + 0.03, h, j * d / 2 + 0.03, 0.008, { skip: 'y' });
      for (let k = 0; k < 6; k++) { const y = 0.3 + k * 0.32; for (let s = 0; s < 5; s++) { const zz = -0.24 + s * 0.12; q.bx(-w / 2, y - 0.025, zz - 0.04, w / 2, y, zz + 0.04); } }
      rod4(q, [-w / 2, 0.2, -d / 2], [w / 2, h - 0.1, -d / 2], 0.04, 0.02);
    }), 0, 0, 0));
    for (let k = 0; k < 6; k++) {
      const y = 0.3 + k * 0.32;
      if (k % 2 === 0) P(R, 'loafrow', 0, y, 0, r() < 0.5 ? 0 : PI, { s: 1.1 });
      else for (const s of [-1, 1]) if (r() < 0.85) P(R, r.pick(['tray_buns', 'tray_pies', 'tray_tarts']), s * 0.35, y, 0, r.range(-0.05, 0.05));
    }
  });
}
export function trolley(R, x, z, yaw, load) {
  const r = sub(R, 'tr' + x + z);
  R.at(x, 0, z, yaw, () => {
    P(R, 'trolley', 0, 0, 0, 0);
    const L = load || [r.pick(['cake2', 'pudding', 'trifle', 'cloche']), r.pick(['pie', 'jugs', 'rolls', 'plates'])];
    P(R, L[0], -0.22, 0.87, 0, r() * 3, { s: 0.95 }); P(R, L[1], 0.24, 0.87, 0.02, PI / 2 + r.range(-0.3, 0.3), { s: 0.9 });
  });
}

/** Fill a rectangular table area (local frame, long axis X) with a mix of props. */
export function spread(R, x0, x1, y, D, list, o = {}) {
  const r = o.r || sub(R, 'sp' + x0), s0 = o.s || 1.1, lanes = o.lanes || (D > 1.1 ? 2 : 1);
  for (let l = 0; l < lanes; l++) {
    const zc = (o.z || 0) + (lanes === 1 ? 0 : (l - (lanes - 1) / 2) * (D / lanes) * 0.95);
    let x = x0 + r() * 0.15 + (l % 2) * 0.2;
    while (x < x1 - 0.3) {
      const k = r.pick(list), s = s0 * r.range(0.92, 1.1), sz = sizeOf(R, k), w = sz[0] * s;
      if (x + w > x1) break;
      if (r() > (o.gap ?? 0.1)) P(R, k, x + w / 2, y, zc + r.range(-0.06, 0.06), (l % 2 ? PI : 0) + r.range(-0.25, 0.25) + (sz[0] - sz[2] < 0.05 ? r() * 3 : 0), { s });
      x += w + r.range(0.03, 0.12) + (o.space || 0);
    }
  }
}

// ------------------------------------------------------------------ wall dressing
/** Chalk menu board in an oak frame. */
export function menuBoard(g, x, y, w = 1.6, h = 1.1, r = g.R) {
  g.m(MAT.oak); frameRect(g, x - w / 2, y, x + w / 2, y + h, 0.02, 0.08, 0.06);
  g.m(MAT.slate).vrect(x - w / 2, y, x + w / 2, y + h, 0.03);
  g.m(MAT.oak).bmm(x - w / 2 - 0.05, y - 0.06, 0, x + w / 2 + 0.05, y - 0.02, 0.12, 0.01);
  g.m(MAT.chalk).c(0.75);
  const z = 0.036, line = (a, b, yy, t = 0.018) => { let u = a; while (u < b - 0.05) { const l = Math.min(b - u, r.range(0.06, 0.2)); g.vrect(u, yy, u + l, yy + t, z); u += l + 0.04; } };
  line(x - w * 0.25, x + w * 0.25, y + h - 0.16, 0.04); g.vrect(x - w * 0.3, y + h - 0.21, x + w * 0.3, y + h - 0.2, z);
  for (let c = 0; c < 2; c++) for (let i = 0; i < Math.floor((h - 0.35) / 0.11); i++) { const a = x - w / 2 + 0.14 + c * w * 0.48; line(a, a + w * r.range(0.25, 0.38), y + h - 0.34 - i * 0.11); }
  g.c(1);
}
/** Big round kitchen clock. */
export function clockG(g, x, y, rad = 0.6) {
  g.in(x, y, 0, 0, () => {
    zAxis(g, 0, 0, 0, () => {
      g.m(MAT.oakd); rev(g, [[rad * 1.18, 0], [rad * 1.18, 0.1], [rad * 1.1, 0.16], [rad, 0.14], [rad, 0.1]], { seg: 28 });
      g.m(MAT.brass); rev(g, [[rad * 1.04, 0.13], [rad * 1.02, 0.17], [rad * 0.98, 0.14]], { seg: 28 });
      g.m(MAT.soft).c(0.3, 0.26, 0.2); g.disc(0, 0.11, 0, rad, 28); g.c(1);
    });
    g.m('black');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a), k = i % 3 ? 0.8 : 0.72; stroke(g, [[c * rad * k, s * rad * k], [c * rad * 0.92, s * rad * 0.92]], rad * (i % 3 ? 0.04 : 0.08), 0.115); }
    stroke(g, [[0, 0], [rad * 0.1, rad * 0.72]], rad * 0.06, 0.12); stroke(g, [[0, 0], [rad * 0.45, -rad * 0.2]], rad * 0.09, 0.122);
    g.m(MAT.brass); blob(g, 0, 0, 0.13, rad * 0.07, [1, 1, 1]); g.c(1);
  });
}
/** Hogwarts-ish quartered crest in relief. */
export function crestG(g, x, y, z, s = 1) {
  g.in(x, y, z, 0, () => {
    const sh = [[0, -0.75], [0.35, -0.55], [0.55, -0.2], [0.6, 0.2], [0.6, 0.6], [-0.6, 0.6], [-0.6, 0.2], [-0.55, -0.2], [-0.35, -0.55]];
    g.m(MAT.brass); g.prism(sh, 0, 0.08, { bevel: 0.02, back: false });
    const k = 0.86;
    const cols = [HOUSE.gryffindor[0], HOUSE.slytherin[0], HOUSE.hufflepuff[0], HOUSE.ravenclaw[0]];
    const q = [[[-0.6, 0.6], [0, 0.6], [0, 0.05], [-0.58, 0.05], [-0.6, 0.2]], [[0, 0.6], [0.6, 0.6], [0.6, 0.2], [0.58, 0.05], [0, 0.05]], [[-0.58, 0.05], [0, 0.05], [0, -0.75], [-0.35, -0.55], [-0.55, -0.2]], [[0, 0.05], [0.58, 0.05], [0.55, -0.2], [0.35, -0.55], [0, -0.75]]];
    g.m('paint'); q.forEach((p, i) => { g.c(mul(cols[i], 0.8)); g.fill(p.map(([a, b]) => [a * k, b * k]), 0.085); });
    g.c(1).m(MAT.gold);
    g.bx(-0.025, -0.62, 0.08, 0.025, 0.52, 0.11, 'z'); g.bx(-0.5, 0.02, 0.08, 0.5, 0.07, 0.11, 'z');
    // H
    g.bx(-0.16, -0.2, 0.1, 0.16, 0.26, 0.12, 'z'); g.m('paint').c(0.05).vrect(-0.13, -0.17, 0.13, 0.23, 0.125); g.c(1).m(MAT.gold);
    g.vrect(-0.09, -0.12, -0.05, 0.18, 0.13); g.vrect(0.05, -0.12, 0.09, 0.18, 0.13); g.vrect(-0.05, 0.01, 0.05, 0.05, 0.13);
    for (const [a, b] of [[-0.28, 0.3], [0.28, 0.3], [-0.25, -0.22], [0.25, -0.22]]) blob(g, a, b, 0.1, 0.07, [1, 1, 1], { seg: 6 });
    g.c(1);
  }, s);
}
/** Small house pennant on a rod. */
export function pennantG(g, house, w = 0.7, h = 1.3) {
  const [a, b] = HOUSE[house];
  g.m(MAT.brass).rod([-w / 2 - 0.08, 0, 0], [w / 2 + 0.08, 0, 0], 0.015, 0.015, 6);
  const A = mul(a, 1.5), B = mul(b, 1.5), Y = (u, v) => -v * (h - 0.35 * Math.abs(u * 2 - 1)), Z = (u, v) => Math.sin(u * 9) * 0.015 * v;
  g.m(MAT.cloth).c(A);
  g.surf(6, 4, (u, v) => [(u - 0.5) * w, Y(u, v), Z(u, v)], { facing: [0, 0, 1], twoSided: true });
  g.c(B);
  for (const f of [-1, 1]) {
    const band = (u0, u1, v0, v1) => g.surf(u1 - u0 > 0.5 ? 6 : 1, 1, (s, t) => { const u = lerp(u0, u1, s), v = lerp(v0, v1, t); return [(u - 0.5) * w, Y(u, v), Z(u, v) + f * 0.012]; }, { facing: [0, 0, f] });
    band(0, 1, 0.9, 1); band(0, 1, 0.08, 0.14);
    g.fill([[0, -0.35], [0.16, -0.6], [0, -0.85], [-0.16, -0.6]], f * 0.03, f);
  }
  g.c(1);
}

// ------------------------------------------------------------------ great cauldron
/** Monumental copper stockpot on a brick fire ring, stirred by a giant paddle. */
export function greatPot(R, x, z) {
  const st = R.state('greatpot', { k: 0, a: 0 }), q = cue(R, x, 1.6, z), top = ceilHere(R, x, z);
  const rb = 1.35, yb = 0.55, rp = 1.05, hp = 0.95, ys = yb + hp * 0.86, slot = fireSlot(R);
  R.post(x, z, rb + 0.1, 1.6, { walk: false });
  R.at(x, 0, z, 0, () => {
    R.geo((g, r) => {
      // ring of brick paving set in the flags
      g.m(MAT.paver).c(0.9); rev(g, [[2.75, 0.012], [1.4, 0.012]], { seg: 48 }); g.c(1);
      g.m(MAT.trim).c(0.5); rev(g, [[2.95, 0.014], [2.75, 0.014]], { seg: 48 }); g.c(1);
      // octagonal brick furnace
      const oct = (rr) => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
      g.m(MAT.trim).c(0.6); g.slab(oct(rb + 0.25), 0, 0.1, { bevel: 0.03 }); g.c(1);
      g.m(MAT.brick); g.slab(oct(rb), 0.1, yb, {});
      g.m(MAT.trim).c(0.7); g.slab(oct(rb + 0.06), yb - 0.08, yb + 0.02, { bevel: 0.02 }); g.c(1);
      const ap = rb * Math.cos(PI / 12);
      for (let i = 0; i < 12; i += 2) {
        const a = ((i + 0.5) / 12) * TAU;
        g.in(Math.cos(a) * ap, 0.14, Math.sin(a) * ap, PI / 2 - a, () => {
          const pts = segArch(0.42, 0.3, 0.12, 6);
          g.m(MAT.firemouth).c(0.9, 1, 1); g.fill(pts, 0.01); g.c(1);
          g.m(MAT.iron); g.archMould(pts, 'archivoltS', 0.06, 0.04, 0);
          for (let k = -2; k <= 2; k++) g.bx(k * 0.08 - 0.012, 0, 0.01, k * 0.08 + 0.012, 0.27, 0.035, 'z');
          g.bx(-0.21, 0.1, 0.012, 0.21, 0.125, 0.036, 'z');
        });
      }
      // pot
      g.m(MAT.copper);
      rev(g, [[0.7, yb], [0.95, yb + 0.1], [rp, yb + 0.3], [rp, yb + hp - 0.08], [rp + 0.07, yb + hp - 0.02], [rp + 0.06, yb + hp + 0.04], [rp - 0.04, yb + hp + 0.03], [rp - 0.05, ys - 0.05]], { seg: 36, crease: 50, col: (t) => { const k = 0.55 + 0.45 * Math.min(1, t * 3); return [k, k, k]; } });
      g.m(MAT.brass);
      for (const y of [0.35, 0.7]) rev(g, [[rp + 0.015, yb + y], [rp + 0.015, yb + y + 0.07]], { seg: 36 });
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; blob(g, Math.cos(a) * (rp + 0.015), yb + 0.735, Math.sin(a) * (rp + 0.015), 0.022, [1, 1, 1], { seg: 4 }); }
      g.c(1);
      for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + PI / 4, () => { g.m(MAT.brass); g.tube([[-0.2, yb + 0.62, rp - 0.03], [-0.18, yb + 0.66, rp + 0.18], [0.18, yb + 0.66, rp + 0.18], [0.2, yb + 0.62, rp - 0.03]], 0.035, { seg: 6 }); });
      // tap
      g.in(0, yb + 0.3, 0, PI * 0.5, () => { g.m(MAT.brass); limb(g, [[0, 0, rp - 0.05], [0, 0, rp + 0.3], [0, -0.05, rp + 0.42], [0, -0.16, rp + 0.44]], 0.05, 0.035, 8, 3); g.bx(-0.1, 0.12, rp + 0.2, 0.1, 0.15, rp + 0.24); g.bx(-0.015, 0, rp + 0.2, 0.015, 0.13, rp + 0.23); });
      // stew
      g.m(MAT.soup).c(mix(C.stew, C.soup, 0.3)); g.disc(0, ys, 0, rp - 0.04, 32); g.c(1);
      g.m(MAT.glaze);
      for (let i = 0; i < 28; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.9; blob(g, Math.cos(a) * d, ys, Math.sin(a) * d, r.range(0.03, 0.06), r.pick([C.carrot, C.potato, C.roastD, C.pea]), { seg: 5, sy: 0.5, open: true }); }
      g.c(1);
      // copper canopy
      const cy = 3.3;
      g.m(MAT.hood);
      rev(g, [[1.45, cy], [1.45, cy + 0.25], [1.2, cy + 0.5], [0.7, cy + 1.0], [0.4, cy + 1.5], [0.36, cy + 1.8], [0.36, top + 0.3]], { seg: 28, crease: 50, col: (t) => { const k = 1 - t * 0.45; return [k, k, k]; } });
      g.m(MAT.soot); rev(g, [[0.3, cy + 1.5], [1.4, cy + 0.05], [1.45, cy]], { seg: 28 });
      g.m(MAT.brass).c(0.7); hoop(g, 0, cy + 0.12, 0, 1.47, 0.08, 0.03, 28); hoop(g, 0, cy + 1.8, 0, 0.4, 0.12, 0.05, 20);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); g.tube([[c * 1.46, cy + 0.25, s * 1.46], [c * 1.21, cy + 0.51, s * 1.21], [c * 0.71, cy + 1.01, s * 0.71], [c * 0.41, cy + 1.5, s * 0.41]], 0.02, { seg: 4 }); }
      g.c(1);
      // step for the cooks and a pail under the tap
      g.in(0, 0, 0, PI / 2 - 5.5, () => { g.m(MAT.oak); g.bmm(-0.4, 0.3, rb + 0.05, 0.4, 0.35, rb + 0.4, 0.01); g.bmm(-0.4, 0.14, rb + 0.38, 0.4, 0.19, rb + 0.68, 0.01); for (const s of [-1, 1]) g.bx(s * 0.36 - 0.025, 0, rb + 0.2, s * 0.36 + 0.025, 0.3, rb + 0.4, 'y'); for (const s of [-1, 1]) g.bx(s * 0.36 - 0.025, 0, rb + 0.4, s * 0.36 + 0.025, 0.14, rb + 0.66, 'y'); });
    });
    R.mover(0, ys, 0, 0, (g) => {
      g.m(MAT.iron).rod([0, 1.5, 0], [0, 3.2, 0], 0.03, 0.03, 6); g.rod([-0.5, 1.5, 0], [0.5, 1.5, 0], 0.03, 0.03, 6);
      g.m(MAT.brass); turned(g, 0, 1.4, 0, 0.25, 0.08, 'knob');
      for (const s of [-1, 1]) { g.m(MAT.oak); g.rod([s * 0.5, 1.55, 0], [s * 0.55, 0.2, 0], 0.035, 0.04, 8); g.bb(s * 0.56, 0.05, 0, 0.22, 0.5, 0.04, 0.015); }
    }, (t, dt) => { st.k = Math.max(0, st.k - dt * 0.2); st.a += dt * (0.9 + st.k * 5); return { ry: st.a, y: Math.sin(t * 1.7) * 0.03 }; }, { key: 'dom_paddle', pad: 2 });
    R.use(0, 1.5, 0, '搅一搅大汤锅 Stir the great stockpot', () => { st.k = 1; q.sound('bubbles', 0.8); q.puff([0.9, 0.8, 0.7], 18, 1.8); q.burst('steam', [1, 0.9, 0.8], 1.5); q.say('大汤锅咕嘟咕嘟地翻滚，飘出南瓜和迷迭香的香气。', 'The great stockpot rolls to a boil, smelling of pumpkin and rosemary.'); }, { id: 'greatpot', r: 1.4 });
    const sm = [steam(R, 0, ys, 0, 0.8, 1.9, 1.15, slot), steam(R, 0.4, ys, 0.3, 0.45, 1.6, 1, slot), steam(R, -0.4, ys, -0.2, 0.45, 1.7, 1, slot)].filter(Boolean);
    const base = sm.map((s) => s.i);
    R.update((dt, t, W) => { if (st.k > 0 || st.was) { sm.forEach((s, i) => spriteI(W, s, base[i] * (1 + st.k * 1.5))); if (LIVE.fx) setFire(slot, 1 + st.k * 1.5); st.was = st.k > 0; } });
    if (!LIVE.surf) for (let i = 0; i < 12; i += 4) { const a = ((i + 0.5) / 12) * TAU; R.sprite('fire', Math.cos(a) * 1.36, 0.14, Math.sin(a) * 1.36, 0.18, 0.3, { i: 0.4, always: true }); }
    // fuel and fixings close around the furnace
    const ring = (k, a, r, s = 1, y = 0.01) => P(R, k, Math.cos(a) * r, y, Math.sin(a) * r, PI / 2 - a + 0.3, { s, solid: false });
    ring('bucket', 0, 1.82, 1.2); ring('logs', 2.9, 1.95, 0.75); ring('crate_carrot', 4.3, 1.92); ring('crate_spud', 4.3, 1.92, 0.9, 0.34); ring('onionsack', 1.5, 1.92, 1.0); ring('bigpot', 3.6, 1.95, 0.75);
    for (const a of [2.9, 4.3, 5.5]) R.post(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0.38, 0.6);
    R.glow(0, 0.02, 0, 3.2, [0, 1, 0], FIRE, 0.1, { always: true });
    R.light(2.8, 2.2, -2.2, { i: 26, r: 8, color: [1, 0.56, 0.26], flicker: 0.1, mode: 'fire', size: 1.6, vol: 0.12 });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.2, k = ['hpot', 'hladle', 'herbs', 'hsauce', 'onions', 'herbs', 'garlic'][i % 7]; P(R, k, Math.cos(a) * 1.5, 3.3, Math.sin(a) * 1.5, PI / 2 - a, { s: 1.2, tint: k[0] === 'h' && k !== 'herbs' ? COPPERS[i % 3 ? 2 : 4] : undefined }); }
    for (const a of [0.6, 1.0, 2.2, 4.9]) R.seat(Math.cos(a) * 2.2, Math.sin(a) * 2.2, Math.atan2(-Math.cos(a), -Math.sin(a)), 'stand');
  });
}

// ------------------------------------------------------------------ round harvest table
/** Tiered round table heaped with a mountain of food. */
export function harvestTable(R, x, z, kind = 0) {
  const r = sub(R, 'harv' + x + z), R0 = 1.5, h = 0.85;
  R.post(x, z, R0, 1.4, { walk: false });
  R.at(x, 0, z, 0, () => {
    R.geo((g) => put(g, tmpl('harvest', (q) => {
      q.m(MAT.top); rev(q, [[0, h - 0.08], [R0 - 0.02, h - 0.08], [R0, h - 0.06], [R0, h - 0.02], [R0 - 0.02, h], [0, h]], { seg: 32, crease: 40 });
      q.m(MAT.oak); rev(q, [[R0 - 0.15, h - 0.22], [R0 - 0.15, h - 0.08]], { seg: 32 });
      rev(q, [[0.6, 0], [0.6, 0.1], [0.3, 0.2], [0.22, 0.4], [0.35, 0.6], [0.5, h - 0.08]], { seg: 16 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; turned(q, Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15, h - 0.08, 0.06, 'bal'); }
      q.m(MAT.top); rev(q, [[0.95, h], [0.95, h + 0.3], [1.0, h + 0.3], [1.0, h + 0.35], [0, h + 0.35]], { seg: 24, crease: 40 });
      q.m(MAT.oak).c(0.9); rev(q, [[0.955, h + 0.02], [0.955, h + 0.29]], { seg: 24 }); q.c(1);
      q.m(MAT.linen).c(0.75); rev(q, [[R0 + 0.03, h - 0.3], [R0 + 0.015, h + 0.005], [0.95, h + 0.006]], { seg: 48, crease: 50, mod: (a, t, i) => (i === 0 ? 1 + 0.015 * Math.sin(a * 24) : 1) }); q.c(1);
      q.m(MAT.cloth).c(0.4, 0.25, 0.07); rev(q, [[R0 + 0.034, h - 0.26], [R0 + 0.032, h - 0.22]], { seg: 48, mod: (a) => 1 + 0.013 * Math.sin(a * 24) }); q.c(1);
    }), 0, 0, 0));
    const outer = kind ? ['cake2', 'jelly', 'tarts', 'pudding', 'pastries', 'cake', 'fruit'] : ['turkey', 'ham', 'pies', 'cheese', 'bread', 'beef', 'rolls'];
    const n = 12;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; P(R, outer[i % outer.length], Math.cos(a) * 1.24, h + 0.006, Math.sin(a) * 1.24, -a - PI / 2, { s: 1.15 }); }
    const mid = kind ? ['fruit', 'cake2', 'pudding', 'jelly', 'cake'] : ['cheesetower', 'pieheap', 'fruit', 'potatoes', 'pies'];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3; P(R, mid[i % 5], Math.cos(a) * 0.72, h + 0.35, Math.sin(a) * 0.72, -a - PI / 2, { s: /tower|heap/.test(mid[i % 5]) ? 0.8 : 1.15 }); }
    if (kind) {
      // a towering celebration cake slowly turning
      R.mover(0, h + 0.35, 0, 0, (g) => {
        g.det = 0.75;
        const y = standG(g, 0, 0, 0, 0.45, 0.2, MAT.gold);
        let yy = y; const ic = [C.cream, hex('#d8b0a0'), C.cream, hex('#e0c890'), C.cream], dr = [C.jam, C.choc, C.treacle, C.jam, C.choc];
        for (let i = 0; i < 5; i++) { const rr = 0.4 - i * 0.065, hh = 0.24 - i * 0.02; cakeTier(g, 0, yy, 0, rr, hh, ic[i], dr[i], 1); yy += hh; }
        g.m(MAT.gold); turned(g, 0, yy, 0, 0.25, 0.05, 'finial');
      }, (t) => ({ ry: t * 0.25 }), { key: 'dom_bigcake' });
    } else P(R, 'fruitheap', 0, h + 0.35, 0, r() * 6, { s: 1.5 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; R.seat(Math.cos(a) * 2.05, Math.sin(a) * 2.05, Math.atan2(-Math.cos(a), -Math.sin(a)), 'stand'); }
  });
}

// ------------------------------------------------------------------ the feast bell
/** Gallows frame carrying the service bell. Returns nothing; `ring` is called on use. */
export function feastBell(R, x, z, yaw, st, onRing) {
  const q = cue(R, x, 2.4, z);
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.5, 0.6, 2.8, 0, { walk: false });
    R.geo((g) => {
      g.m(MAT.trim).c(0.8); g.bmm(-0.85, 0, -0.35, 0.85, 0.2, 0.35, 0.03, { skip: 'y' }); g.c(1);
      g.m(MAT.oakd);
      for (const s of [-1, 1]) { g.bmm(s * 0.6 - 0.08, 0.2, -0.08, s * 0.6 + 0.08, 3.0, 0.08, 0.015); rod4(g, [s * 0.6, 2.4, 0], [s * 0.25, 2.95, 0], 0.08); for (const e of [-1, 1]) rod4(g, [s * 0.6, 0.2, e * 0.3], [s * 0.6, 0.8, 0], 0.08); }
      g.bmm(-0.9, 2.95, -0.1, 0.9, 3.15, 0.1, 0.02);
      g.m(MAT.hood); g.prism([[-1.0, 3.15], [1.0, 3.15], [0, 3.6]], -0.2, 0.2, { bevel: 0.02 });
      g.m(MAT.brass); turned(g, 0, 3.58, 0, 0.3, 0.06, 'finial');
      // lectern shelf with the order book
      g.m(MAT.oak).bmm(-0.52, 0.95, -0.2, 0.52, 1.0, 0.25, 0.01);
    });
    P(R, 'cookbook', -0.15, 1.0, 0.02, 0);
    candles(R, 0.3, 1.0, 0.05, { light: 4, r: 5 });
    R.mover(0, 2.95, 0, 0, (g) => {
      g.m(MAT.oakd).bx(-0.3, -0.14, -0.06, 0.3, -0.02, 0.06);
      g.m(MAT.brass); rev(g, [[0.3, -0.75], [0.32, -0.72], [0.24, -0.6], [0.19, -0.4], [0.17, -0.22], [0.1, -0.15], [0, -0.14]], { seg: 20, crease: 60 });
      g.c(0.5); rev(g, [[0, -0.3], [0.15, -0.4], [0.28, -0.75], [0.3, -0.75]], { seg: 20 }); g.c(1);
      g.m(MAT.iron); g.rod([0, -0.3, 0], [0, -0.75, 0], 0.015, 0.015, 5); blob(g, 0, -0.78, 0, 0.05, [1, 1, 1]); g.c(1);
      g.m('wool_red').rod([0.28, -0.1, 0], [0.3, -1.7, 0.05], 0.014, 0.014, 5); g.m('wool_gold'); rev(g, [[0, -1.9], [0.04, -1.88], [0.03, -1.72], [0.015, -1.68]], { x: 0.3, z: 0.05, seg: 8 });
    }, (t) => { const e = t - (st.t0 ?? -99); return { rx: e < 6 ? Math.sin(e * 7) * 0.5 * Math.exp(-e * 0.7) : 0 }; }, { key: 'dom_bell' });
    R.use(0, 1.6, 0.2, '敲钟上菜 Ring up the feast', (c, s, W) => {
      const t = W.ctx?.clock?.time ?? 0;
      if (st.t0 !== undefined && t - st.t0 < 9) return;
      st.t0 = t; q.sound('bell', 0.9); q.sound('magic_chime', 0.7);
      q.say('铃声一响，满桌佳肴升上天花板，送往大礼堂！', 'The bell rings and the feast rises through the ceiling to the Great Hall!');
      onRing(W);
    }, { id: 'feast', r: 1.0 });
  });
}
/** A course of dishes that lifts through the vault when the bell rings. */
export function feastCourse(R, x, y, z, yaw, v, delay, st) {
  const sets = ['run_a', 'run_b', 'run_s', 'run_c'];
  const top = ceilHere(R, x, z) - y + 0.4;
  R.mover(x, y, z, yaw, (g) => {
    g.in(0, 0, 0, 0, () => runGeo(g, sets[v % 4], 0.8), [0.88, 1.1, 1.05]); g.c(1);
  }, (t) => {
    const e = t - (st.t0 ?? -99) - delay;
    if (e < 0 || e > 8) return { y: 0, s: 1 };
    if (e < 0.6) return { y: 0.15 * ease(e / 0.6), ry: Math.sin(e * 20) * 0.03 };
    if (e < 3.6) { const k = (e - 0.6) / 3; return { y: 0.15 + (top - 0.15) * k * k, ry: k * 2.5, s: k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1 }; }
    if (e < 6.5) return { y: 0, s: 0.001 };
    return { y: 0, s: Math.max(0.001, ease((e - 6.5) / 1.2)) };
  }, { key: 'dom_course' + (v % 4), pad: 8 });
}
/** Dishes ferrying themselves through the air along a path. */
export function flyingDish(R, x, y, z, yaw, len, name, ph = 0, o = {}) {
  const sp = o.speed || 0.12;
  R.mover(x, y, z, yaw, (g) => { g.det = 0.85; g.in(0, 0, 0, 0, () => dishGeo(g, name), 1.3); }, (t) => {
    const a = t * sp * TAU * 0.5 + ph;
    if (o.orbit) return { x: Math.cos(a) * len, z: Math.sin(a) * len, y: Math.sin(t * 1.3 + ph) * 0.12, ry: -a };
    return { x: Math.sin(a) * len, y: Math.sin(t * 1.4 + ph) * 0.1 + Math.cos(a) * 0.15, z: Math.cos(a) * (o.w || 0.3), ry: Math.sin(t * 0.5 + ph) * 0.6, rz: -Math.cos(a) * 0.06 };
  }, { key: 'dom_fly_' + name, pad: len + 1 });
}

/** Line of tea towels drying. */
export function towelLine(R, a, b, n = 6) {
  const r = sub(R, 'tw' + a[0] + a[2]), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  R.geo((g) => { g.m('rope').sag(a, b, 0.3, 0.01, 10, 4); });
  for (let i = 0; i < n; i++) {
    const t = (i + 0.7) / (n + 0.4), p = v3.lerp(a, b, t);
    P(R, 'teatowel', p[0], p[1] - 0.3 * 4 * t * (1 - t), p[2], yaw + r.range(-0.15, 0.15), { s: r.range(0.9, 1.15), tint: r.pick([[0.9, 0.86, 0.78], [0.85, 0.8, 0.7], [0.7, 0.75, 0.85], [0.9, 0.7, 0.6]]) });
  }
}

export function registerPieces(K) {
  const D = (n, size, f, o = {}) => K.def('dom_' + n, (g, R) => { f(g, R); g.c(1); g.tintable(false); }, { size, cap: 128, cast: false, ...o });
  // tea towel stamped with the crest, folded over a line
  D('teatowel', [0.45, 0.6, 0.1], (g) => {
    g.m(MAT.cloth).tintable(true);
    g.surf(6, 6, (u, v) => { const s = v * 2 - 1; return [(u - 0.5) * 0.45, -Math.abs(s) * 0.6 + 0.01, Math.sign(s) * (0.012 + Math.abs(s) * 0.03) + Math.sin(u * 10) * 0.012 * Math.abs(s)]; }, { facing: [0, 1, 0.2], twoSided: true });
    g.tintable(false);
    const cs = [HOUSE.gryffindor[0], HOUSE.slytherin[0], HOUSE.hufflepuff[0], HOUSE.ravenclaw[0]];
    g.m(MAT.cloth); cs.forEach((c, i) => { g.c(mul(c, 1.5)); const x = -0.06 + (i % 2) * 0.06, y = -0.3 - Math.floor(i / 2) * 0.07; g.vrect(x, y - 0.07, x + 0.06, y, 0.05); });
    g.c(0.5, 0.08, 0.06); g.vrect(-0.22, -0.56, 0.22, -0.53, 0.058);
  }, { dist: 40 });
}
