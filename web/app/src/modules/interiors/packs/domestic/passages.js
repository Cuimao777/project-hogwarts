// The bright stone way down to the kitchens.
import { corbel, wallShaft } from '../../lib.js';
import { MAT, C, PI, TAU, lerp, clamp, curve, m4, hex, mul, mix, rev, ell, blob, leaf, zAxis, tmpl, put, turned, wrapMould, frameRect, segArch, voussoirs, quoins, shift, cut, hash, P, cue, CROCKS } from './common.js';
import { torch, hangLamp, candles } from './fixtures.js';
import { vaultGrid } from './vault.js';
import { apple, grapes, pear } from './food.js';

const LIGHT = [1, 0.72, 0.46];
const STYLE = { wall: MAT.pale, trim: MAT.paletrim, floor: MAT.palefloor, ceil: MAT.palevault, ceiling: 'custom', cornice: false, plinth: true, shafts: false, dado: null, tint: [1, 1, 1], arch: 'round', doorArch: 'round' };
const LOOK = { min: 0.9, bounce: [0.17, 0.12, 0.075], base: [0.01, 0.009, 0.008], fill: [0.025, 0.019, 0.013], haze: 0.001, topFall: 0.8, grime: 0.25, damp: 0, day: 0, sun: 0 };
const TORCH = { light: 13, r: 9, color: LIGHT, out: 1.4, vol: 0.08, stain: false, halo: 0.12 };

// ------------------------------------------------------------------ shared bits
/** Arch lining an open doorway. Wall frame, opening centred. */
function archway(g, w, h, rise, top, depth = 0.3, mat = MAT.paletrim, wall = MAT.pale) {
  const loc = segArch(w, h, rise, 16), e = w / 2 + 0.36;
  g.m(wall); g.wallHole(-e, e, 0, top, loc, depth, {});
  g.wallHole(-e, e, 0, top, loc, -0.02, { dir: -1 });
  for (const s of [-1, 1]) g.face([s * e, 0, 0], [s * e, 0, depth], [s * e, top, depth], [s * e, top, 0], [s, 0, 0]);
  g.m(mat); g.reveal(loc, depth, -0.02, { aoIn: 0.85 });
  voussoirs(g, segArch(w, h, rise, 15), 0, 0, depth, 0.3, 0.06);
  quoins(g, 0, w / 2, 0, h - rise, depth, 0.05, 0.24, 0.5);
  for (const s of [-1, 1]) { g.bmm(s > 0 ? w / 2 - 0.04 : -e - 0.04, h - rise - 0.08, -0.02, s > 0 ? e + 0.04 : -w / 2 + 0.04, h - rise + 0.08, depth + 0.1, 0.02); g.bmm(s > 0 ? w / 2 - 0.03 : -e - 0.04, 0, 0, s > 0 ? e + 0.04 : -w / 2 + 0.03, 0.35, depth + 0.1, 0.02, { skip: 'y' }); }
}
function benchG(g, L = 2.2) {
  g.m(MAT.oak);
  g.bmm(-L / 2, 0.42, 0.08, L / 2, 0.48, 0.52, 0.015);
  for (const x of [-L / 2 + 0.25, L / 2 - 0.25]) g.in(x, 0, 0.3, -PI / 2, () => g.prism([[-0.2, 0], [-0.08, 0], [0, 0.1], [0.08, 0], [0.2, 0], [0.12, 0.25], [0.18, 0.42], [-0.18, 0.42], [-0.12, 0.25]], -0.04, 0.04, { bevel: 0.01 }));
  g.bx(-L / 2 + 0.25, 0.18, 0.27, L / 2 - 0.25, 0.25, 0.33);
}
function bench(R, L = 2.2) {
  R.solid(0, 0.3, L, 0.46, 0.48);
  R.geo((g) => put(g, tmpl('bench' + L, (q) => benchG(q, L)), 0, 0, 0));
  for (const s of [-1, 1]) R.seat(s * L * 0.25, 0.32, 0, 'bench', { height: 0.48 });
}
/** Side table with a bowl of fruit. */
function console_(R, o = {}) {
  R.solid(0, 0.32, 1.6, 0.55, 0.9);
  R.geo((g) => put(g, tmpl('console', (q) => {
    q.m(MAT.oak); q.bmm(-0.8, 0.84, 0.06, 0.8, 0.9, 0.6, 0.015); q.bx(-0.74, 0.72, 0.1, 0.74, 0.84, 0.54, 'Y'); q.bx(-0.72, 0.18, 0.13, 0.72, 0.21, 0.5);
    for (const x of [-0.7, 0.7]) for (const z of [0.13, 0.5]) turned(q, x, 0, z, 0.84, 0.035, 'bal', 8);
    q.m(MAT.brass); for (const x of [-0.35, 0.35]) blob(q, x, 0.78, 0.55, 0.02, [1, 1, 1]); q.c(1);
  }), 0, 0, 0));
  P(R, o.top || 'fruit', 0, 0.9, 0.33, 0.5, { s: o.s || 1.25 });
  candles(R, -0.55, 0.9, 0.33, { light: o.light || 0, r: 5 });
  if (o.jar) R.breakable('dom_crock', 0.55, 0.9, 0.33, 0, { tint: CROCKS[o.jar % 6], s: 1.0 }); else P(R, 'jug', 0.55, 0.9, 0.33, 2, { s: 1.1 });
  P(R, 'basket_apple', 0.2, 0.21, 0.32, 0, { s: 0.7 });
}
/** Blind niche holding a great urn of fruit. */
function niche(R, o = {}) {
  const w = o.w || 1.8, h = o.h || 3.0, d = 0.5, e = w / 2 + 0.35, top = h + 0.4;
  R.solid(0, d / 2, w + 0.7, d, top);
  R.geo((g) => {
    const loc = segArch(w, h - 0.9, w / 2, 14), pts = shift(loc, 0, 0.9);
    g.m(MAT.pale); g.wallHole(-e, e, 0, top, pts, d, {});
    for (const s of [-1, 1]) g.face([s * e, 0, 0], [s * e, 0, d], [s * e, top, d], [s * e, top, 0], [s, 0, 0]);
    g.m(MAT.palecarve).c(0.85).ao(0.75).fill(pts, 0.02); g.ao(1).c(1);
    g.m(MAT.paletrim); g.reveal(pts, d, 0.02, { bottom: true, aoIn: 0.75 });
    voussoirs(g, loc, 0, 0.9, d, 0.26, 0.05);
    quoins(g, 0, w / 2, 0.9, h - w / 2, d, 0.04, 0.2, 0.4);
    g.bmm(-e - 0.05, 0.8, 0, e + 0.05, 0.9, d + 0.14, 0.02);
    wrapMould(g, e, 0, d, 0.68, 'ovolo', 0.1, 0.12);
    wrapMould(g, e, 0, d, top, 'cornice', 0.16, 0.22); g.hrect(-e - 0.15, 0, e + 0.15, d + 0.15, top + 0.22);
    wrapMould(g, e, 0, d, 0, 'plinth', 0.08, 0.3);
    // recessed panel below the sill
    g.m(MAT.palecarve).c(0.85).vrect(-w / 2 + 0.1, 0.4, w / 2 - 0.1, 0.6, d + 0.005); g.c(1);
  });
  if (o.fill) o.fill(); else P(R, 'fruitheap', 0, 0.9, 0.36, 0.4, { s: 1.25 });
}
/** Carved swag of fruit and leaves hung on a wall. */
function swagG(g, w = 1.6) {
  g.m(MAT.paletrim);
  for (const s of [-1, 1]) zAxis(g, s * w / 2, 0, 0, () => rev(g, [[0.13, 0], [0.13, 0.05], [0.09, 0.08], [0.05, 0.12], [0, 0.13]], { seg: 12, mod: (a, t, i) => (i < 2 ? 1 + 0.08 * Math.cos(a * 6) : 1) }));
  const at = (t) => [lerp(-w / 2, w / 2, t), -0.42 * 4 * t * (1 - t), 0.08];
  g.m(MAT.foliage).c(0.08, 0.13, 0.04); g.tube(curve(12, at), (t) => 0.03 + 0.07 * Math.sin(t * PI), { seg: 7 }); g.c(1);
  g.m(MAT.leaf);
  for (let i = 0; i < 46; i++) {
    const t = (i + 0.5) / 46, p = at(t), dir = t < 0.5 ? 1 : -1, a = (hash(i) - 0.5) * 2.4, k = 0.7 + 0.5 * Math.sin(t * PI);
    leaf(g, [p[0], p[1], p[2] + 0.02], [dir * Math.cos(a), Math.sin(a), 0.25], 0.2 * k, 0.05 * k, C.leafD, mix(C.leaf, C.leafL, hash(i + 9) * 0.6), { n: 1, droop: 0, up: [0, 0, 1] });
  }
  g.c(1);
  const cols = [C.apple, C.orange, C.lemon, C.appleG, C.plum];
  for (let i = 1; i < 12; i++) { const t = i / 12, p = at(t), k = Math.sin(t * PI); if (i % 4 === 2) pear(g, p[0], p[1] - 0.1, 0.16, 1.3); else apple(g, p[0], p[1] - 0.08 + (i % 2) * 0.07, 0.16, 0.045 + 0.03 * k, cols[i % 5], true); }
  for (const s of [-1, 1]) { grapes(g, s * w / 2, -0.1, 0.1, C.grape, [0, -1, 0], 14, 1.8); g.m(MAT.leaf); for (let i = 0; i < 3; i++) leaf(g, [s * w / 2, -0.05, 0.08], [s * (i - 1) * 0.5, -1, 0.1], 0.3, 0.05, C.leafD, C.leaf, { n: 2, droop: 0, up: [0, 0, 1] }); g.c(1); }
  grapes(g, 0, -0.5, 0.12, C.grapeG, [0, -1, 0], 14, 1.8);
}
const swag = (g, x, y, w = 1.6) => put(g, tmpl('swag' + w, (q) => swagG(q, w)), x, y, 0);

/** Blind arcading below the dado rail. */
function dado(g, a, b) {
  g.m(MAT.paletrim); g.mould(a, b, 1.08, 'dado', 0.1, 0.12);
  const n = Math.floor((b - a) / 0.75); if (n < 1) return;
  const w = (b - a) / n;
  const T = tmpl('arc' + w.toFixed(2), (q) => {
    const aw = w - 0.16, pts = shift(segArch(aw, 0.66, aw / 2, 8), 0, 0.36);
    q.m(MAT.paletrim).c(0.95); q.wallHole(-w / 2, w / 2, 0.3, 1.09, pts, 0.06, { depth: 0.05, aoIn: 0.75 });
    q.m(MAT.pale).c(0.8).ao(0.8).fill(pts, 0.012); q.ao(1).c(1);
    q.m(MAT.paletrim); q.archMould(pts, 'archivoltS', 0.045, 0.025, 0.06);
  });
  for (let i = 0; i < n; i++) put(g, T, a + (i + 0.5) * w, 0, 0);
  g.m(MAT.paletrim); for (const [x, s] of [[a, -1], [b, 1]]) g.face([x, 0.3, 0], [x, 0.3, 0.06], [x, 1.09, 0.06], [x, 1.09, 0], [s, 0, 0]);
}
/** Inlaid compass rose on the floor. */
function roundel(g, x, z, r) {
  g.m(MAT.paleband).disc(x, 0.008, z, r, 40);
  g.m(MAT.quarry).disc(x, 0.01, z, r * 0.86, 40);
  g.m(MAT.brass).c(0.75); rev(g, [[r * 0.88, 0.012], [r * 0.85, 0.012]], { x, z, seg: 40 }); g.c(1);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, L = (i % 2 ? 0.45 : i % 4 ? 0.62 : 0.8) * r, wd = 0.11 * r, c = Math.cos(a), s = Math.sin(a), y = 0.013 + (i % 2 ? 0 : 0.001);
    g.m(MAT.paletrim).c(0.6); g.face([x, y, z], [x + c * L, y, z + s * L], [x + c * L * 0.35 - s * wd, y, z + s * L * 0.35 + c * wd], null, [0, 1, 0]);
    g.m(MAT.paleband).c(0.7); g.face([x, y, z], [x + c * L, y, z + s * L], [x + c * L * 0.35 + s * wd, y, z + s * L * 0.35 - c * wd], null, [0, 1, 0]);
  }
  g.c(1).m(MAT.brass).disc(x, 0.016, z, r * 0.08, 12);
}

// ------------------------------------------------------------------ corridor
const CZ = [-27, -21.8, -14.8, -9.2, -3.2, 1.5, 6.7, 11.0, 15.3, 19.3, 27];
const CV = vaultGrid('corr', { xs: [-3, 3], zs: CZ, ys: 3.75, rise: 1.7 });

function corridor(R) {
  const nearSlot = (x, z, m) => R.slots.some((s) => Math.sign(s.x) === Math.sign(x) && Math.abs(s.z - z) < s.w / 2 + m);
  const nearDoor = (x, z, m) => R.doors.some((d) => Math.abs(d.x - x) < 0.5 && Math.abs(d.z - z) < d.w / 2 + m);
  const free = (x, z, m) => !nearSlot(x, z, m) && !nearDoor(x, z, m + 0.2);
  const on = (x, z, fn) => R.at(x, 0, z, x < 0 ? PI / 2 : -PI / 2, fn);

  // furniture in the bays without paintings
  const used = [];
  const place = (x, z, half, fn, tall) => { if (!free(x, z, half)) return false; used.push({ x, z, half, tall }); on(x, z, fn); return true; };
  place(-3, -24.4, 1.2, () => bench(R));
  place(3, -24.4, 1.0, () => console_(R, { jar: 2 }));
  place(3, -18.3, 1.4, () => niche(R), true);
  place(3, -12, 1.4, () => niche(R, { w: 2.0, fill: () => { P(R, 'breadheap', 0, 0.9, 0.36, 0, { s: 1.2 }); for (const s of [-1, 1]) P(R, 'jug', s * 0.78, 0.9, 0.34, s, { s: 1.3 }); } }), true);
  place(-3, -6.2, 1.2, () => bench(R));
  place(-3, -0.85, 1.0, () => console_(R, { top: 'cheesetower', jar: 4, s: 0.9 }));
  place(-3, 4.1, 1.4, () => niche(R, { fill: () => { P(R, 'epergne', 0, 0.9, 0.36, 0, { s: 1.35 }); } }), true);
  place(3, 8.85, 1.2, () => bench(R));
  place(-3, 8.85, 1.0, () => { P(R, 'barrel', -0.4, 0, 0.48, 0); P(R, 'barrel', 0.4, 0, 0.52, 1, { s: 0.95 }); R.movable('dom_wheel', -0.4, 0.92, 0.48, 0); P(R, 'crate_apple', 0.4, 0.87, 0.52, 0.2); });
  place(3, 13.15, 1.0, () => console_(R, { top: 'cake', jar: 1, s: 1.1 }));
  place(-3, 13.15, 1.2, () => { P(R, 'amphora', -0.6, 0, 0.45, 0, { s: 1.2 }); P(R, 'amphora', 0.1, 0, 0.48, 1); P(R, 'pumpkins', 0.95, 0, 0.6, 0, { s: 0.8 }); });
  place(-3, 17.3, 1.0, () => { P(R, 'crate', -0.3, 0, 0.42, 0.1); P(R, 'crate_apple', -0.3, 0.6, 0.42, -0.1); P(R, 'sack', 0.5, 0, 0.4, 1); R.post(0.5, 0.4, 0.26, 0.7); R.breakable('dom_bottle2', 0.45, 0.0, 0.9, 0, { tint: [0.1, 0.2, 0.08], s: 1.3 }); });
  place(3, 23.1, 1.2, () => bench(R));
  place(3, -0.85, 0.8, () => { P(R, 'basket_bread', -0.3, 0, 0.5, 0, { s: 1.3 }); P(R, 'basket_apple', 0.5, 0, 0.45, 0, { s: 1.2 }); R.solid(0.08, 0.47, 1.5, 0.7, 0.6); });
  place(-3, -19.8, 1.0, () => console_(R, { top: 'fruit', jar: 5 }));

  // torches: one per bay, alternating, never over a painting or a niche
  const torches = [];
  for (let j = 0; j < CZ.length - 1; j++) {
    const a = CZ[j], b = CZ[j + 1], c = (a + b) / 2;
    for (const x of j % 2 ? [3, -3] : [-3, 3]) {
      const z = [a + 0.7, b - 0.7, c].find((q) => free(x, q, 0.55) && !used.some((u) => u.tall && u.x === x && Math.abs(u.z - q) < u.half + 0.2) && !(x > 0 && Math.abs(q + 5) < 1.8));
      if (z === undefined) continue;
      torches.push([x, z]);
      break;
    }
  }

  R.geo((g) => {
    CV.build(g, { web: MAT.palevault, rib: MAT.paletrim, boss: MAT.brass, aw: 0.45, ad: 0.28, skip: (side) => side === 'z0' });
    for (let j = 1; j < CZ.length - 1; j++) for (const x of [-3, 3]) g.in(x, 0, CZ[j], x < 0 ? PI / 2 : -PI / 2, () => {
      g.m(MAT.paletrim);
      if (free(x, CZ[j], 0.25)) { wallShaft(g, 0, 0, CV.ys, 0.16, { triple: true }); g.bmm(-0.3, CV.ys - 0.08, 0, 0.3, CV.ys + 0.08, 0.3, 0.02); }
      else if (!nearSlot(x, CZ[j], 0.3)) corbel(g, 0, CV.ys, 0.45, 0.55, 0.3);
    });
    // dado rail and blind arcading, kept below the paintings
    for (const x of [-3, 3]) g.in(x, 0, 0, x < 0 ? PI / 2 : -PI / 2, () => {
      const sg = x < 0 ? -1 : 1;
      const cuts = R.doors.filter((d) => Math.abs(d.x - x) < 0.5).map((d) => [sg * d.z - d.w / 2 - 0.3, sg * d.z + d.w / 2 + 0.3]);
      for (let j = 1; j < CZ.length - 1; j++) if (free(x, CZ[j], 0.25)) cuts.push([sg * CZ[j] - 0.36, sg * CZ[j] + 0.36]);
      for (const u of used) if (u.tall && u.x === x) cuts.push([sg * u.z - 1.2, sg * u.z + 1.2]);
      for (const [a, b] of cut([[-26.9, 26.9]], cuts)) if (b - a > 0.6) dado(g, a, b);
    });
    // floor borders and a roundel at each crossing
    g.m(MAT.paleband);
    for (const s of [-1, 1]) g.hrect(s * 1.7 - 0.12, -27, s * 1.7 + 0.12, 27, 0.006);
    for (let j = 1; j < CZ.length - 1; j++) g.hrect(-1.58, CZ[j] - 0.1, 1.58, CZ[j] + 0.1, 0.006);
    for (const z of [-12, 23.1, 4.1]) roundel(g, 0, z, 1.3);
    // garlands high on the plain stretches
    for (const u of used) {
      if (u.tall) continue;
      const t = torches.find(([x, z]) => x === u.x && Math.abs(z - u.z) < 1.6);
      const z = t ? u.z + Math.sign(u.z - t[1] || 1) * Math.max(0, 1.5 - Math.abs(u.z - t[1])) : u.z, w = t ? 1.5 : 1.8;
      if (!free(u.x, z, w / 2 + 0.2) || CZ.some((c) => Math.abs(c - z) < w / 2 + 0.3)) continue;
      g.in(u.x, 0, z, u.x < 0 ? PI / 2 : -PI / 2, () => swag(g, 0, 3.6, w));
    }
  });

  // archways into the lobby and the barrel recess
  for (const d of R.doors) if (d.kind === 'open') R.onWall(d, () => {
    const rec = d.to === 'barrel_recess';
    R.geo((g) => archway(g, 4.6, rec ? 4.0 : 4.5, 1.5, 5.5, 0.25));
    for (const s of [-1, 1]) R.solid(s * 2.48, 0.12, 0.36, 0.25, 3, 0, { shadow: false });
  });

  for (const [x, z] of torches) on(x, z, () => torch(R, 0, 2.2, 0, 0, TORCH));
  for (let j = 0; j < CZ.length - 1; j++) {
    const c = (CZ[j] + CZ[j + 1]) / 2;
    if (j % 2 === 1) hangLamp(R, 0, 3.8, c, { s: 1.4, light: 10, r: 9, color: LIGHT, links: 0.4, vol: 0.08 });
  }
  // a soft light for each group of paintings
  const groups = [];
  for (const s of R.slots) { const gp = groups.find((q) => Math.sign(q.x) === Math.sign(s.x) && Math.abs(q.z - s.z) < 3); if (gp) { gp.z = (gp.z + s.z) / 2; } else groups.push({ x: s.x, z: s.z }); }
  for (const gp of groups) R.light(gp.x * 0.4, 3.3, gp.z, { i: 6, r: 5.5, color: LIGHT, flicker: 0.03, vol: 0.05, size: 0.6 });

  // end wall
  R.at(0, 0, 27, PI, () => {
    niche(R, { w: 2.6, h: 3.5, fill: () => {
      P(R, 'fruitheap', 0, 0.9, 0.4, 0, { s: 1.45 });
      for (const s of [-1, 1]) candles(R, s * 0.95, 0.9, 0.34, { s: 1.4 });
      const q = cue(R, 0, 1.6, 0.7);
      R.use(0, 1.5, 0.6, '拿个苹果 Take an apple', () => { q.sound('magic_chime', 0.4); q.burst('sparkle', [1, 0.8, 0.5], 0.6); q.say('你刚拿走一个苹果，果盘里又冒出一个。', 'No sooner do you take an apple than another appears in the bowl.'); }, { id: 'apple', r: 0.8 });
    } });
    for (const s of [-1, 1]) torch(R, s * 2.3, 2.2, 0, 0, { ...TORCH, light: 0 });
    R.light(0, 3.0, 2.0, { i: 12, r: 7, color: LIGHT, flicker: 0.05, vol: 0.08 });
  });

  R.view([0.2, 1.8, -24.5], [-0.6, 2.1, -6], 70);
  R.view([0.2, 1.8, 10.6], [0.4, 2.1, 27], 70);
}

// ------------------------------------------------------------------ lobby
const LV = vaultGrid('lobby', { xs: [-3, 3], zs: [-3, 3], ys: 3.4, rise: 1.55 });
function lobby(R) {
  R.geo((g) => {
    LV.build(g, { web: MAT.palevault, rib: MAT.paletrim, boss: MAT.brass, skip: (s) => s === 'x1' });
    g.m(MAT.paletrim);
    for (const s of [-1, 1]) g.in(-3, 0, s * 3, s < 0 ? 0 : PI, () => corbel(g, s < 0 ? 0.25 : -0.25, LV.ys, 0.4, 0.5, 0.3));
    roundel(g, 0.4, 0, 1.5);
    for (const s of [-1, 1]) g.in(0, 0, s * 3, s < 0 ? 0 : PI, () => { dado(g, -2.9, 2.9); swag(g, 0.6 * -s, 3.5, 2.2); });
    // carved hood over the painting
    g.in(-3, 0, 0, PI / 2, () => {
      g.m(MAT.paletrim);
      const pts = shift(segArch(3.2, 0.7, 0.7, 14), 0, 3.55);
      g.archMould(pts, 'archivolt', 0.2, 0.14, 0);
      g.m(MAT.palecarve).c(0.85).fill(pts, 0.02); g.c(1);
      g.m(MAT.paletrim).bmm(-1.9, 3.42, 0, 1.9, 3.56, 0.22, 0.02);
      for (const s of [-1, 1]) corbel(g, s * 1.75, 3.42, 0.25, 0.35, 0.18);
      // carved pear
      g.m(MAT.paletrim); g.in(0, 3.57, 0.1, 0, () => { rev(g, [[0, 0], [0.03, 0.008], [0.04, 0.035], [0.03, 0.065], [0.018, 0.095], [0, 0.11]], { seg: 14, crease: 89 }); g.rod([0, 0.105, 0], [0.006, 0.13, 0], 0.004, 0.003, 5); }, [4.2, 4.2, 2.6]);
      g.m(MAT.leaf); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) leaf(g, [s * (0.2 + i * 0.17), 3.62 + (i % 2) * 0.05, 0.05], [s, 0.5 - i * 0.08, 0.1], 0.24, 0.06, C.leafD, C.leaf, { n: 2, droop: 0, up: [0, 0, 1] });
      g.c(1);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) apple(g, s * (0.35 + i * 0.3), 3.57, 0.1, 0.06 - i * 0.008, [C.apple, C.orange, C.appleG][i]);
    });
  });
  // the painting swings out into the lobby: keep its sweep clear
  for (const s of [-1, 1]) torch(R, -3, 2.1, s * 2.35, PI / 2, { ...TORCH, light: 8, r: 6, out: 1.3 });
  R.at(0.9, 0, -3, 0, () => bench(R, 2.2));
  R.at(0.9, 0, 3, PI, () => console_(R, { jar: 2, light: 4 }));
  P(R, 'amphora', 2.35, 0, 2.55, 0, { s: 1.0 }); P(R, 'basket_apple', 2.45, 0, -2.55, 0, { s: 1.1 });
  hangLamp(R, -0.4, 3.6, 0, { s: 1.3, light: 10, r: 7, color: LIGHT, links: 0.3, vol: 0.08 });
  R.view([2.7, 1.7, 0.9], [-3, 1.85, -0.1], 72);
}

// ------------------------------------------------------------------ foot of the stair
const footTop = (z) => 4.55 + 0.42 * Math.sin(clamp((z - 0.3) / 3.3, 0, 1) * PI);
function stairFoot(R) {
  R.geo((g) => {
    // shallow barrel across the landing
    g.m(MAT.palevault); g.surf(10, 4, (u, v) => { const z = lerp(0.3, 3.6, u); return [lerp(-4, 4, v), footTop(z), z]; }, { facing: [0, -1, 0] });
    g.m(MAT.pale); for (const s of [-1, 1]) g.in(s * 4, 0, 1.95, -s * PI / 2, () => g.fill([[-1.65, 4.5], ...curve(10, (t) => [lerp(-1.65, 1.65, t), footTop(lerp(0.3, 3.6, t)) + 0.02]), [1.65, 4.5]], 0.01));
    g.m(MAT.paletrim);
    for (const x of [-3.85, 2.1, 3.85]) g.rib(curve(10, (t) => { const z = lerp(0.32, 3.58, t); return [x, footTop(z) + 0.02, z]; }), 0.3, 0.18, 'beam');
    for (const [z, a] of [[0.3, 0], [3.6, PI]]) g.in(2.1, 0, z, a, () => { wallShaft(g, 0, 0, 4.45, 0.12); });
    g.in(0, 0, 0.3, 0, () => dado(g, 2.35, 3.4)); g.in(0, 0, 3.6, PI, () => dado(g, -3.4, -2.35));
    g.m(MAT.paleband).hrect(-2.4, 0.3, -2.2, 3.6, 0.006); g.hrect(0.2, 0.3, 0.4, 3.6, 0.006);
  });
  R.at(4, 0, 1.95, -PI / 2, () => niche(R, { w: 1.5, h: 3.0 }));
  R.at(2.9, 0, 0.3, 0, () => torch(R, 0, 2.2, 0, 0, { ...TORCH, light: 5, r: 6, out: 1.6 }));
  R.at(2.9, 0, 3.6, PI, () => { torch(R, 0, 2.2, 0, 0, { ...TORCH, light: 0 }); P(R, 'basket_apple', 0, 0, 0.45, 0, { s: 1.2 }); R.post(0, 0.45, 0.32, 0.5); });
  R.at(1.35, 0, 0.3, 0, () => torch(R, 0, 2.2, 0, 0, { ...TORCH, light: 9, r: 7, out: 1.3 }));
  R.at(-3.4, 0, 0.3, 0, () => { P(R, 'amphora', 0, 0, 0.42, 0, { s: 1.0 }); });
  R.at(-4, 0, 2.1, PI / 2, () => { R.geo((g) => { swag(g, 0, 3.3, 1.6); dado(g, -1.4, 1.4); }); });
  R.view([-3.0, 1.7, 2.7], [3, 1.9, 1.6], 75);
}

// ------------------------------------------------------------------ the fruit-bowl painting
/** Low-relief still life on the face of the kitchen door. Faces +Z. */
function stillLife(g, w, h) {
  const hw = w / 2 - 0.2, y0 = 0.2, y1 = h - 0.2, z = 0.062;
  const lo = g.lod > 0;
  g.m(MAT.canvas);
  // dark varnished ground with a warm pool of light
  g.surf(lo ? 4 : 12, lo ? 4 : 14, (u, v) => [lerp(-hw, hw, u), lerp(y0, y1, v), z], { facing: [0, 0, 1], onVertex: (q, u, v) => {
    const d = Math.hypot((u - 0.42) * 1.3, v - 0.55), k = clamp(1 - d * 1.7, 0, 1), n = 0.9 + 0.2 * hash(Math.floor(u * 12) * 7 + Math.floor(v * 14));
    const c = mix([0.03, 0.022, 0.014], [0.26, 0.18, 0.09], k * k); q.color(c[0] * n, c[1] * n, c[2] * n);
  } });
  // curtain at the left
  g.surf(lo ? 4 : 14, 8, (u, v) => { const edge = 0.6 - 0.38 * Math.sin(v * PI * 0.9); return [lerp(-hw, -hw + edge, u), lerp(y0 + 0.6, y1, v), z + 0.004 + 0.012 * (0.5 + 0.5 * Math.sin(u * 22 + v * 2))]; }, { facing: [0, 0, 1], onVertex: (q, u, v) => { const k = 0.5 + 0.5 * Math.sin(u * 22 + v * 2); q.color(0.06 + 0.14 * k, 0.012 + 0.025 * k, 0.01 + 0.015 * k); } });
  // table and cloth
  const ty = 0.85;
  g.surf(6, 4, (u, v) => [lerp(-hw, hw, u), lerp(y0, ty, v), z + 0.006], { facing: [0, 0, 1], onVertex: (q, u, v) => { const k = (0.35 + 0.65 * v) * (1 - u * 0.5); q.color(0.16 * k, 0.09 * k, 0.045 * k); } });
  g.surf(lo ? 4 : 16, 5, (u, v) => [lerp(-hw + 0.05, hw - 0.2 - 0.15 * (1 - v), u), lerp(y0 + 0.12 + 0.1 * Math.sin(u * 7) + 0.1 * u, ty + 0.06, v), z + 0.012 + 0.01 * Math.sin(u * 24 + v) * (1 - v)], { facing: [0, 0, 1], onVertex: (q, u, v) => { const k = (0.7 + 0.3 * Math.sin(u * 24 + v)) * (0.55 + 0.45 * v) * (1 - u * 0.45); q.color(0.42 * k, 0.37 * k, 0.29 * k); } });
  g.c(1);
  // relief, squashed into the canvas
  g.in(-0.05, ty + 0.03, z + 0.02, 0, () => {
    const flat = 0.1;
    g.in(0, 0, 0, 0, () => {
      // leaves behind the fruit
      g.m(MAT.leaf);
      for (let i = 0; i < 13; i++) { const a = lerp(0.1, PI - 0.1, i / 12); leaf(g, [Math.cos(a) * 0.25, 0.62, -0.05], [Math.cos(a), Math.sin(a), 0], 0.45 + 0.15 * hash(i), 0.1, C.leafD, mix(C.leafD, C.leaf, 0.7), { n: 2, droop: 0, up: [0, 0, 1] }); }
      g.c(1);
      g.m(MAT.pewter); rev(g, [[0.2, 0], [0.22, 0.03], [0.08, 0.1], [0.07, 0.22], [0.12, 0.28], [0.45, 0.38], [0.62, 0.5], [0.64, 0.54], [0, 0.52]], { seg: 24, crease: 60 });
      g.m(MAT.gold); rev(g, [[0.635, 0.5], [0.65, 0.545]], { seg: 24 });
      const F = (x, y, zz, r, c) => { g.m(MAT.glaze); ell(g, x, y, zz, r, r * 0.93, r, 14, null, { col: (t, a) => mul(mix(mul(c, 0.45), mix(c, C.cheese, 0.25), clamp(t * 1.2 - 0.1 + 0.25 * -Math.cos(a), 0, 1)), 0.9), keep: true }); };
      const fr = [[-0.15, 1.0, -0.05, 0.12, C.apple], [0.2, 1.0, -0.05, 0.11, C.orange], [-0.42, 0.62, 0.1, 0.13, C.apple], [-0.17, 0.64, 0.2, 0.14, C.orange], [0.12, 0.63, 0.22, 0.13, C.appleG], [0.38, 0.62, 0.1, 0.13, C.apple], [-0.3, 0.82, 0.0, 0.13, C.orange], [0.27, 0.82, 0.0, 0.13, C.lemon], [-0.05, 0.8, 0.05, 0.13, C.plum], [0.5, 0.75, -0.1, 0.1, C.plum], [-0.52, 0.76, -0.1, 0.1, C.appleG]];
      for (const f of fr) F(...f);
      // the pear that opens the door
      g.in(0.02, 0.84, 0.3, [0, 0, -0.12], () => {
        g.m(MAT.glaze);
        rev(g, [[0, 0], [0.09, 0.02], [0.14, 0.1], [0.135, 0.18], [0.09, 0.27], [0.065, 0.36], [0.04, 0.42], [0, 0.44]], { seg: 18, crease: 89, keep: true, col: (t, a) => mix(mul(hex('#8a9a30'), 0.6), mix(hex('#b8c048'), hex('#c87830'), 0.4 * Math.max(0, Math.cos(a))), clamp(t + 0.3 - 0.3 * Math.cos(a), 0, 1)) });
        g.m('bark').rod([0, 0.43, 0], [0.03, 0.52, 0], 0.012, 0.008, 5);
      }, 1.2);
      // grapes spilling over the rim
      g.m(MAT.glaze);
      for (const [gx, c] of [[0.45, C.grape], [-0.48, C.grapeG]]) [5, 5, 4, 4, 3, 2, 1].forEach((n, row) => { if (lo && row % 2) return; for (let k = 0; k < n; k++) blob(g, gx + (k - (n - 1) / 2) * 0.058 + Math.sign(gx) * row * 0.015 + (hash(k + row * 9) - 0.5) * 0.015, 0.62 - row * 0.05, 0.55 + hash(k * 3 + row) * 0.1, 0.037, mul(c, 1.0 + 0.6 * hash(k + row * 7 + gx)), { seg: 7, sy: 1.1 }); });
      g.c(1);
      // loose fruit and a goblet on the cloth
      F(-0.62, 0.1, 0.3, 0.1, C.apple); F(-0.42, 0.08, 0.4, 0.08, C.lemon); F(0.55, 0.09, 0.4, 0.09, C.orange);
      g.m(MAT.gold); rev(g, [[0.09, 0], [0.03, 0.06], [0.025, 0.2], [0.09, 0.3], [0.1, 0.45], [0, 0.43]], { x: 0.78, z: -0.1, seg: 14 });
    }, [1, 1, flat]);
  }, [1.12, 1.2, 1]);
}

export function paintingDoor(W) {
  if (!W.doors) return;
  const l = W.L.links.find((q) => q.id === 'kitchen_door' && !q.off);
  const Pt = l?.portals.find((p) => p.space.id === 'kitchen_lobby');
  if (!Pt?.twin) return;
  const spec = W.doorSpec(Pt); spec.leaf = true;
  const { w, h } = spec, hw = w / 2, n = Pt.n;
  const leafDef = {
    key: 'domestic_painting_door',
    motion: swingM(-hw, 1.6),
    build(g) {
      g.m(MAT.gold).c(0.6); g.bmm(-hw + 0.01, 0.01, -0.06, hw - 0.01, h - 0.01, 0.06, 0.02); g.c(1);
      // gilt frame
      g.m(MAT.gold).c(0.8); frameRect(g, -hw + 0.2, 0.2, hw - 0.2, h - 0.2, 0.06, 0.19, 0.08);
      g.c(0.55); frameRect(g, -hw + 0.24, 0.24, hw - 0.24, h - 0.24, 0.06, 0.05, 0.05); g.c(1);
      if (!g.lod) { g.m(MAT.gold).c(0.9); for (const sx of [-1, 1]) for (const y of [0.11, h - 0.11]) zAxis(g, sx * (hw - 0.11), y, 0.1, () => rev(g, [[0.1, 0], [0.08, 0.04], [0.03, 0.06], [0, 0.07]], { seg: 12, mod: (a) => 1 + 0.15 * Math.cos(a * 6) })); g.c(1); }
      g.in(0, 0.04, 0, 0, () => stillLife(g, w - 0.08, h - 0.08));
      // plain boarded back toward the kitchen
      g.in(0, 0, 0, PI, () => {
        g.m(MAT.planks).vrect(-hw + 0.02, 0.02, hw - 0.02, h - 0.02, 0.065);
        g.m(MAT.oakd);
        for (const y of [0.4, 1.5, 2.6]) g.bmm(-hw + 0.1, y - 0.08, 0.06, hw - 0.1, y + 0.08, 0.1, 0.01);
        for (const s of [-1, 1]) g.bmm(s * (hw - 0.18) - 0.08, 0.1, 0.06, s * (hw - 0.18) + 0.08, h - 0.1, 0.1, 0.01);
        g.m(MAT.iron); g.bx(-hw + 0.4, 1.0, 0.06, -hw + 0.44, 1.3, 0.13);
      });
    },
  };
  W.doors.add({ id: l.id, pos: [Pt.p[0] - n[0] * 0.08, Pt.y ?? l.A.y, Pt.p[1] - n[1] * 0.08], dir: [n[0], n[1]], spec, style: 'painting', leaf: leafDef, cell: W.bySpace.get(Pt.space), room: Pt.other.id, secret: !!l.secret, prompt: '挠一挠梨子 Tickle the pear', link: l });
}

/** Hinged swing about local x = hx toward +Z. */
export function swingM(hx, ang, hz = 0) {
  const a = new Float32Array(16), b = new Float32Array(16), o = new Float32Array(16), s = hx < 0 ? -1 : 1;
  return (e) => { m4.compose([hx, 0, hz], s * ang * e, 1, a); m4.compose([-hx, 0, -hz], 0, 1, b); return m4.multiply(a, b, o); };
}

export const passages = {
  kitchen_corridor: { style: { ...STYLE, wallTop: 5.5, ceilAt: CV.at }, look: LOOK, reroute: false, fixtures: false, build: corridor },
  kitchen_lobby: { style: { ...STYLE, wallTop: 5, ceilAt: LV.at }, look: LOOK, reroute: false, fixtures: false, build: lobby },
  kitchen_stair_foot: { style: { ...STYLE, wallTop: 5, ceilAt: (x, z) => footTop(z) }, look: LOOK, reroute: false, fixtures: false, build: stairFoot },
};
