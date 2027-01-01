// The Library: a two-storey galleried hall.
import { candle, candles, candelabra, sconce, flameAt, CANDLE, hanging, picture } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, rng, v3, m4, OAK, OAK2, GILT, BRASS, AMBER, LAMPC, MOON, SPINES, tmpl, put, q4, fz, fzn, fy, fyn, fx, fxn, fbox, rail, stile, fieldPanel, panelling, bar2, ring2, foil, circle2, disc2, archPts, archHalf, shift, opening, offset2, finial, pinnacle, rosette, bracket, colonette, books3d, bookRun, booksTex, bookPile, flatBook, press, crown, stack, annulus, starPts, ease, sfx, shapeLights } from './common.js';
import { X0, X1, Z0, Z1, H, G, SLAB, UNDER, WINS, PIERS, BAYS, GN, GE, GW, GS, GSE, ST } from './layout.js';
import { buildCeiling, ceilAt, YS } from './ceiling.js';
import { deck, fascia, pier, arcade, grandStair, tallPress, cresting, archedFill, vaultFill, springer, windowSurround, edgeFrame } from './arch.js';
import { grandChandelier, balustrade, newel, rollingLadder, flyingBook, driftBook, armillary, lanternGeo, hoop } from './fittings.js';
import { readingTable, librarianDesk, windowSeat, floorCandles, eagleLectern, turningPage, displayCase, catalogue, tintBook, LEATHERS } from './furniture.js';
import { tome, openBook, globeBall, globeStand } from './props.js';
import { westFront, eastFront, longClock, gatePortal, ropeBarrier } from './features.js';
import { furnish, lightsAndMagic } from './furnish.js';

// wall frames
const NORTH = { x: 0, z: Z0, yaw: 0, u: (x) => x };
const SOUTH = { x: 0, z: Z1, yaw: PI, u: (x) => -x };
const WEST = { x: X0, z: 0, yaw: PI / 2, u: (z) => -z };
const EAST = { x: X1, z: 0, yaw: -PI / 2, u: (z) => z };
const onW = (R, W, fn, y = 0) => R.at(W.x, y, W.z, W.yaw, fn);
const span = (W, a, b) => { const p = W.u(a), q = W.u(b); return p < q ? [p, q] : [q, p]; };
const wpt = (W, u, d) => { const c = Math.cos(W.yaw), s = Math.sin(W.yaw); return [W.x + u * c + d * s, W.z - u * s + d * c]; };

const LOW = { d: 0.45, crown: false, near: 2.0, mid: 2.8, arch: true };
const LOWHID = { ...LOW, near: 1.2, mid: 2.0, lo: true };
const UP = { d: 0.45, near: 1.6, mid: 2.2, arch: true, pil: 'col' };
const LOWH = UNDER - 0.14;

function wallPress(R, W, a, b, y0, h, o = {}) {
  const [u0, u1] = span(W, a, b), d = o.d || 0.45, dd = d + (o.lower ? 0.18 : 0);
  if (u1 - u0 < 0.4) return;
  onW(R, W, () => {
    if (o.solid !== false) R.solid((u0 + u1) / 2, dd / 2, u1 - u0, dd, Math.min(h, 3), 0, { y: y0, shadow: y0 ? false : 0.4 });
    R.geo((g, rnd) => {
      const res = tallPress(g, u0, u1, y0, h, rnd, { d, ...o });
      if (o.crest) cresting(g, res, u0, y0 + h + 0.25, d, { maxY: (u) => Math.min(ceilAt(...wpt(W, u, d)), ceilAt(...wpt(W, clamp(u, u0 + 0.3, u1 - 0.3), 0.3))) - 0.3, ...(o.crest === true ? {} : o.crest) });
      if (y0 === 0 && o.crown === false) { g.m(OAK); g.bx(u0, h, 0, u1, UNDER, d + 0.03, 'yz'); g.m(OAK2); g.mould(u0, u1, h - 0.02, 'ovolo', 0.08, 0.12, d + 0.02); }
      o.after?.(g, res, u0, u1, rnd);
    });
    o.then?.(u0, u1, d);
  });
}

/** Balustraded deck edge. Travel a->b keeps the deck on local -z. */
function railRun(R, a, b, o = {}) {
  const { L, nx, nz, yaw } = edgeFrame(a, b), i = 0.1;
  const A = [a[0] - nx * i, G, a[1] - nz * i], B = [b[0] - nx * i, G, b[1] - nz * i];
  if (o.rail !== false) R.solid((A[0] + B[0]) / 2, (A[2] + B[2]) / 2, L, 0.14, 1.4, yaw, { y: G, walk: false, shadow: false });
  R.geo((g) => {
    fascia(g, a, b);
    if (o.rail !== false) balustrade(g, A, B, { posts: o.posts || 3.0 });
  });
}
function galleryPier(R, x, z) { R.post(x, z, 0.24, UNDER); R.geo((g) => pier(g, x, z)); }

/** Double-sided stack projecting from (x,z) in direction dir (yaw). */
function projStack(R, x, z, dir, L, h, o = {}) {
  const cx = x + (Math.sin(dir) * L) / 2, cz = z + (Math.cos(dir) * L) / 2, yaw = dir - PI / 2;
  R.at(cx, o.y || 0, cz, yaw, () => {
    R.solid(0, 0, L, 0.86, Math.min(h, 3.2), 0, { shadow: o.y ? false : 0.5 });
    R.geo((g, rnd) => {
      stack(g, L, h, rnd, { ends: 'pos', near: 2.3, mid: 3.0, arch: true, ...o });
      if (o.crown !== false && o.top !== false) {
        for (const s of [-1, 1]) pinnacle(g, L / 2 - 0.02, h + 0.23, s * 0.36, 0.9, OAK2);
        g.in(L / 2 - 0.08, h + 0.23, 0, PI / 2, () => {
          g.m(OAK); g.prism([[-0.3, 0], [0.3, 0], [0.3, 0.1], [0, 0.55], [-0.3, 0.1]], -0.05, 0.05, { bevel: 0.01 });
          rosette(g, 0, 0.2, 0.05, 0.1); finial(g, 0, 0.52, 0, 0.7, GILT);
        });
      }
    });
    if (o.sconce !== false) scon(R, L / 2 + 0.05, o.sy || 2.3, 0, PI / 2, { n: 2, light: o.light ?? false });
    o.then?.(L);
  });
}

/** Brass candle sconce with a restrained light held off the wall. */
function scon(R, x, y, z, yaw, o = {}) {
  R.at(x, y, z, yaw, () => {
    const n = o.n || 2, xs = n === 3 ? [-0.2, 0, 0.2] : [-0.15, 0.15];
    R.geo(() => {
      const d = R.d;
      put(d, tmpl('scon' + n, (q) => {
        q.m(BRASS);
        q.in(0, 0, 0, [PI / 2, 0, 0], () => q.lathe([[0.08, 0], [0.07, 0.02], [0, 0.04]], { seg: 10 }), [0.8, 1, 1.8]);
        for (const a of xs) { const up = a === 0 ? 0.12 : 0.05; q.tube(curve(6, (t) => [a * t, -0.1 * Math.sin(t * PI) + up * t, 0.03 + 0.22 * Math.sin(t * 1.57)]), 0.012, { seg: 5 }); q.lathe([[0.01, up - 0.01], [0.045, up + 0.02], [0, up + 0.02]], { x: a, z: 0.25, seg: 8 }); }
        q.m('wax'); for (const a of xs) q.cyl(a, (a === 0 ? 0.12 : 0.05) + 0.02, 0.25, 0.018, 0.017, 0.16, 6);
      }), 0, 0, 0);
    });
    const fs = xs.map((a) => flameAt(R, a, (a === 0 ? 0.12 : 0.05) + 0.18, 0.25, { w: 0.026, h: 0.08 }));
    fs.push(R.sprite('halo', 0, 0.3, 0.3, 0.4, 0.4, { i: 0.1, color: CANDLE }));
    const l = o.light ? R.light(0, 0.45, 0.9, { i: o.light, r: o.r || 6, color: CANDLE, flicker: 0.1, size: 0.35, vol: 0.08 }) : null;
    R.flame(fs, { light: l });
    return l;
  });
}

export function buildHall(R) {
  const secret = R.doors.find((d) => d.secret) || { x: -13.83, z: Z0, w: 1.5, h: 3 };
  const entry = R.doors.find((d) => !d.secret && d.nz > 0.7) || { x: -8.21, z: Z0, w: 3.23, h: 4.4 };
  const east = R.doors.find((d) => d.nx < -0.7) || { x: X1, z: -8.3, w: 3.77, h: 4.4 };
  const gate = R.doors.find((d) => d.id === 'door_restricted') || { x: X0, z: 0, w: 3, h: 3.2, nx: 1, nz: 0 };

  R.node(-3.2, 0.2);

  R.geo((g) => buildCeiling(g), 'ceil');
  buildFloor(R);
  buildGallery(R);
  buildNorth(R, secret, entry);
  buildWest(R, gate);
  buildSouth(R);
  buildEast(R, east);
  furnish(R);
  lightsAndMagic(R);
  // wide lights flatten the hall: pull local sources into tighter, brighter pools
  shapeLights(R, (l) => {
    if (l.dir || l.mode === 'day') return;
    if (l.y > 6 && l.size >= 1) { if (l.i < 40) { l.i *= 0.45; l.r *= 0.6; } }
    else { l.r = Math.max(3.2, l.r * 0.75); l.i *= 1.35; }
    l.vol = Math.min(l.vol ?? 0.5, 0.1);
  });

  R.view([20.0, 3.0, 0.6], [-10, 4.6, -0.4], 68);
  R.view([-19.0, 7.6, -6.6], [6, 2.8, 2.0], 72);
  R.view([-18.4, 2.6, 0.8], [10, 4.4, 0.0], 70);
  R.view([-8.2, 1.8, -3.0], [4, 3.2, 5], 74);
}

// ------------------------------------------------------------------ floor
function buildFloor(R) {
  R.geo((g) => {
    const strip = (x0, z0, x1, z1, y, mat) => { g.m(mat); g.face([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[z1, x0], [z1, x1], [z0, x1], [z0, x0]]); };
    const line = (x0, x1, z) => { strip(x0, z - 0.1, x1, z + 0.1, 0.004, 'library_marq3'); strip(x0, z - 0.035, x1, z + 0.035, 0.007, 'library_inlay'); };
    for (const s of [-1, 1]) { line(X0 + 0.6, -2.8, s * 1.95); line(4.0, X1 - 0.8, s * 1.95); }
    const rose = (cx, cz, r, n = 16) => {
      // marquetry: radiating veneers in three woods
      const K = 32;
      for (let i = 0; i < K; i++) { const a = (i / K) * TAU, b = ((i + 1) / K) * TAU; g.m(i % 2 ? 'library_marq1' : 'library_marq2'); g.face([cx, 0.009, cz], [cx + Math.cos(a) * r, 0.009, cz + Math.sin(a) * r], [cx + Math.cos(b) * r, 0.009, cz + Math.sin(b) * r], null, [0, 1, 0], [[i, 0], [i, r], [i + 0.6, r]]); }
      g.m('library_marq3'); annulus(g, cx, cz, r * 0.9, r, 0.012, 64); annulus(g, cx, cz, r * 0.6, r * 0.63, 0.012, 64);
      g.m('library_inlay').c(0.8); annulus(g, cx, cz, r * 0.94, r * 0.955, 0.015, 64); annulus(g, cx, cz, r * 0.885, r * 0.895, 0.012, 64); g.c(1);
      g.m('library_marq3');
      for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; annulus(g, cx, cz, r * (i % 4 ? 0.86 : 0.83), r * 0.885, 0.012, 1, a, a + 0.012); }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, major = i % 4 === 0, mid = i % 2 === 0, L = r * (major ? 0.89 : mid ? 0.72 : 0.5), w = r * (major ? 0.16 : 0.12), da = (PI / n) * (major ? 2 : 1.2);
        const tip = [cx + Math.cos(a) * L, cz + Math.sin(a) * L], l = [cx + Math.cos(a - da) * w, cz + Math.sin(a - da) * w], q = [cx + Math.cos(a + da) * w, cz + Math.sin(a + da) * w];
        const yy = 0.016 + (major ? 0.006 : mid ? 0.003 : 0);
        g.m('library_inlay').c(0.85); g.hfill([[cx, cz], l, tip], yy); g.c(1);
        g.m('library_marq3'); g.hfill([[cx, cz], tip, q], yy);
      }
      g.m(BRASS).c(0.7); annulus(g, cx, cz, r, r + 0.03, 0.012, 64); g.c(1);
    };
    rose(0.6, 0, 3.85);
    // long woven runners down the nave, matching the stair carpet
    const runner = (x0, x1, hw = 1.1) => {
      const y = 0.012;
      const frame = (i0, i1, yy, mat, k = 1) => {
        g.m(mat).c(k);
        fy(g, x0 + i0, -hw + i0, x1 - i0, -hw + i1, yy); fy(g, x0 + i0, hw - i1, x1 - i0, hw - i0, yy);
        fy(g, x0 + i0, -hw + i1, x0 + i1, hw - i1, yy); fy(g, x1 - i1, -hw + i1, x1 - i0, hw - i1, yy);
      };
      g.m('wool_brown').c(0.5); g.bx(x0, 0, -hw, x1, y - 0.001, hw, 'yY');
      const F = 0.72, Gd = 0.36;
      g.m('library_runner2').c(F); fy(g, x0, -hw, x1, hw, y);
      frame(0.06, 0.24, y + 0.003, 'wool_brown', 0.45);
      frame(0.045, 0.065, y + 0.005, 'wool_gold', Gd); frame(0.235, 0.255, y + 0.005, 'wool_gold', Gd); frame(0.3, 0.312, y + 0.004, 'wool_gold', Gd * 0.8);
      const loz = (cx, cz, a, b, yy) => g.hfill([[cx - a, cz], [cx, cz + b], [cx + a, cz], [cx, cz - b]], yy);
      g.m('wool_gold').c(Gd * 0.8);
      const n = Math.round((x1 - x0) / 0.36);
      for (let i = 1; i < n; i++) for (const s of [-1, 1]) loz(lerp(x0, x1, i / n), s * (hw - 0.15), 0.09, 0.045, y + 0.006);
      const m = Math.round((x1 - x0) / 2.4);
      for (let i = 0; i < m; i++) {
        const cx = lerp(x0, x1, (i + 0.5) / m);
        g.m('wool_gold').c(Gd * 0.8); loz(cx, 0, 0.7, 0.48, y + 0.003);
        g.m('wool_brown').c(0.45); loz(cx, 0, 0.67, 0.46, y + 0.005);
        g.m('library_runner2').c(F); loz(cx, 0, 0.56, 0.38, y + 0.007);
        g.m('wool_gold').c(Gd * 0.8); g.hfill(starPts(cx, 0, 0.06, 0.17, 8), y + 0.009);
      }
      g.m('canvas').c(0.55);
      for (const [x, s] of [[x0, -1], [x1, 1]]) for (let z = -hw + 0.03; z < hw - 0.03; z += 0.05) g.face([x, 0.006, z], [x, 0.006, z + 0.022], [x + s * 0.08, 0.004, z + 0.02], [x + s * 0.08, 0.004, z + 0.004], [0, 1, 0]);
      g.c(1);
    };
    runner(-19.2, -3.6); runner(4.8, 20.4);
  });
}

// ------------------------------------------------------------------ gallery & stair
const STACKS = [-5.3, -2.65, 2.65, 5.3, 7.95, 10.6, 13.25];
const STACK_END = -4.4;

function buildGallery(R) {
  const decks = [[X0, Z0, GE, GN], [X0, GN, GW, Z1], [GW, GS, GSE, Z1]];
  for (const [a, b, c, d] of decks) R.floor(a, b, c, d, G, { th: SLAB });
  R.geo((g) => {
    for (const [a, b, c, d] of decks) deck(g, a, b, c, d);
    g.m(OAK);
    for (let x = X0 + 1.3; x < GE - 0.3; x += 1.3) g.bx(x - 0.07, UNDER - 0.12, Z0 + 0.4, x + 0.07, UNDER, GN - 0.2, 'YzZ');
    for (let z = GN + 1.0; z < Z1 - 0.5; z += 1.3) g.bx(X0 + 0.4, UNDER - 0.12, z - 0.07, GW - 0.2, UNDER, z + 0.07, 'YxX');
  });
  const s0 = ST.z - ST.w / 2 - 0.06, s1 = ST.z + ST.w / 2 + 0.06;
  railRun(R, [GW, GN], [GE, GN], { posts: 2.65 });
  railRun(R, [GE, GN], [GE, Z0 + 0.45]);
  railRun(R, [GW, s0], [GW, GN]);
  railRun(R, [GW, GS], [GW, s1], { posts: 2.7 });
  railRun(R, [GW, s1], [GW, s0], { rail: false });
  railRun(R, [GSE, GS], [GW, GS]);
  railRun(R, [GSE, Z1 - 0.45], [GSE, GS]);
  const lamps = [[GW - 0.1, GN - 0.1], [GE - 0.1, GN - 0.1], [GW - 0.1, GS + 0.1], [GSE - 0.1, GS + 0.1]];
  R.geo((g) => {
    for (const [x, z] of lamps) newel(g, x, G, z, 1.2, { w: 0.22, lamp: true, drop: 0.45 });
    for (const [x, z] of [[GE - 0.1, Z0 + 0.58], [GSE - 0.1, Z1 - 0.58]]) newel(g, x, G, z, 1.2, { w: 0.22, gilt: true });
  });
  for (const [x, z] of lamps) R.sprite('halo', x, G + 1.75, z, 0.55, 0.55, { i: 0.2, color: CANDLE });

  const { z, w, x0, xm0, xm1, x1, ym } = ST;
  R.ramp([x0, 0, z], [xm0, ym, z], w);
  R.floor(xm1, z - w / 2, xm0, z + w / 2, ym, { th: 0.3 });
  R.ramp([xm1, ym, z], [x1, G, z], w);
  for (const s of [-1, 1]) {
    const zz = z + s * (w / 2 + 0.08);
    R.solid((x0 + xm0) / 2 - 0.1, zz, x0 - xm0 - 0.2, 0.14, ym + 1.2, 0, { walk: false, shadow: false });
    R.solid((xm0 + x1) / 2, zz, xm0 - x1, 0.14, G + 1.3, 0, { walk: false, shadow: false });
  }
  R.solid((xm0 + x1) / 2, z, xm0 - x1 - 0.1, w, 2.0, 0, { walk: false, shadow: 0.4 });
  R.shadow((x0 + xm0) / 2, z, x0 - xm0, w, 0.35);
  R.geo((g) => grandStair(g, ST));
  for (const s of [-1, 1]) {
    const zz = z + s * (w / 2 + 0.03);
    R.sprite('halo', x0 - 0.12, 1.95, zz, 0.6, 0.6, { i: 0.22, color: CANDLE });
    R.sprite('halo', xm1, ym + 1.8, zz, 0.6, 0.6, { i: 0.22, color: CANDLE });
  }
  R.light(x0 + 0.6, 2.8, z, { i: 8, r: 6.5, color: AMBER, flicker: 0.05, vol: 0.08 });
  R.light(xm1 + 0.7, ym + 2.8, z, { i: 7, r: 6.5, color: AMBER, flicker: 0.05, vol: 0.08 });
}

// ------------------------------------------------------------------ north range
function buildNorth(R, secret, entry) {
  const e0 = entry.x - entry.w / 2 - 0.55, e1 = entry.x + entry.w / 2 + 0.55;
  const sx0 = secret.x - secret.w / 2, sx1 = secret.x + secret.w / 2;

  // --- the hidden bookcase bay: matching joinery either side, opening left clear
  const bayW = secret.w, gap = 0.06, sd = 0.3;
  const fl0 = sx0 - gap - bayW, fl1 = Math.min(sx1 + gap + bayW, e0);
  onW(R, NORTH, () => {
    const match = (g, a, b, rnd) => {
      // mirrors the stock bookcase leaf: oak_dark, 0.15 base, 0.42 pitch, books 0.24 off the wall
      const zb = sd - 0.07;
      g.m('oak_dark'); fz(g, a, 0, b, secret.h, zb - 0.01);
      g.bx(a, 0, 0, b, secret.h, zb - 0.012, 'yzZ');
      for (const x of [a, b - 0.06]) g.bx(x, 0, zb - 0.01, x + 0.06, secret.h, zb + 0.07, 'yz');
      const n = Math.floor((secret.h - 0.2) / 0.42);
      for (let i = 0; i < n; i++) {
        const y = 0.15 + i * 0.42;
        g.m('oak_dark'); g.bx(a, y - 0.04, zb - 0.01, b, y, zb + 0.06, 'z');
        g.m('books'); g.shelfRow(a + 0.06, b - 0.06, y, 0.38, zb + 0.01, i, i * 0.37 + rnd() * 3);
      }
      g.m('oak_dark'); g.bx(a, secret.h - 0.1, zb - 0.01, b, secret.h, zb + 0.08, 'z');
    };
    R.solid((fl0 + sx0 - gap) / 2, sd / 2, sx0 - gap - fl0, sd, 3, 0, { force: true });
    R.solid((sx1 + gap + fl1) / 2, sd / 2, fl1 - sx1 - gap, sd, 3, 0, { force: true });
    R.geo((g, rnd) => {
      match(g, fl0, sx0 - gap, rnd); match(g, sx1 + gap, fl1, rnd);
      // continuous over-shelf tying the three bays into one wall of books
      const y = secret.h + 0.04;
      g.m('oak_dark'); g.bmm(fl0, y, 0, fl1, y + 0.1, sd + 0.04, 0.012);
      press(g, fl0, fl1, y + 0.1, LOWH - y - 0.1, rnd, { d: sd + 0.02, mat: 'oak_dark', mat2: OAK, nb: 3, base: 0.04, crown: false, near: 0, mid: 0, tex: 'books', pil: false, eye: 0 });
      g.m(OAK); g.bx(fl0, LOWH, 0, fl1, UNDER, sd + 0.06, 'yz');
      g.m(OAK2); g.mould(fl0, fl1, LOWH - 0.02, 'ovolo', 0.08, 0.12, sd + 0.05);
    });
  });
  R.reserve(secret.x, Z0 + 1.2, secret.w + 1.2, 2.4);

  // --- west of the secret bay
  wallPress(R, NORTH, X0 + 0.45, fl0, 0, LOWH, LOW);
  if (e0 - fl1 > 0.5) wallPress(R, NORTH, fl1, e0, 0, LOWH, LOW);
  projStack(R, -19.3, Z0 + 0.47, 0, 2.4, 3.7, { light: 5, near: 2.2 });
  projStack(R, -16.75, Z0 + 0.47, 0, 2.4, 3.7, { near: 2.2 });

  // --- main range
  const m0 = Math.max(e1, STACKS[0] - 0.45);
  wallPress(R, NORTH, m0, -2.2, 0, LOWH, LOWHID);
  wallPress(R, NORTH, 2.2, GE, 0, LOWH, LOWHID);
  const L = STACK_END - (Z0 + 0.47);
  STACKS.forEach((x, i) => {
    projStack(R, x, Z0 + 0.47, 0, L, 4.1, {
      light: i % 3 === 0 || i === 4 ? 7 : false, near: 2.0, mid: 2.8,
      then: (len) => {
        // ladders on alternate faces (local +z of the stack faces west)
        if (i === 1) R.at(0, 0, 0.42, 0, () => rollingLadder(R, -len / 2 + 3.0, len / 2 - 0.15, 3.3, 1.6, { lean: 0.62 }));
        if (i === 3) R.at(0, 0, -0.42, PI, () => rollingLadder(R, -len / 2 + 0.15, len / 2 - 0.2, 3.3, -1.2, { lean: 0.62, mode: 'auto', phase: 5 }));
        if (i === 5) R.at(0, 0, 0.42, 0, () => rollingLadder(R, -len / 2 + 0.2, len / 2 - 0.15, 3.3, 0.4, { lean: 0.62 }));
      },
    });
  });
  // tie-arches linking the stack heads across each aisle
  R.geo((g) => {
    for (let i = 0; i < STACKS.length - 1; i++) {
      const a = STACKS[i], b = STACKS[i + 1], w = b - a;
      if (w < 3.5) {
        const pts = shift(archPts('tudor', w - 0.5, 0.55, 6, { rise: 0.55, sill: false }), (a + b) / 2, 3.75);
        g.m(OAK2); g.band(pts, offset2(pts, 0.12), STACK_END - 0.3, STACK_END - 0.16);
        g.m(OAK); for (const s of [a + 0.25, b - 0.25]) g.bx(s - 0.13, 3.6, STACK_END - 0.3, s + 0.13, 3.78, STACK_END - 0.16);
        rosette(g, (a + b) / 2, 4.36, STACK_END - 0.16, 0.09);
      }
    }
  });

  // --- central alcove behind the desk: clock and catalogues
  onW(R, NORTH, () => {
    R.geo((g, rnd) => {
      g.m(OAK); panelling(g, -2.2, 2.2, 0, LOWH, 0.02, { nx: 6, ny: 5 });
      for (const s of [-1, 1]) {
        const a = s < 0 ? -2.2 : 0.6, b = s < 0 ? -0.6 : 2.2;
        press(g, a, b, 2.2, LOWH - 2.2, rnd, { d: 0.4, nb: 1, base: 0.08, crown: false, near: 0.5, mid: 1.5, eye: 0, arch: true });
        g.m(OAK2); g.bmm(a, 2.12, 0, b, 2.2, 0.5, 0.015);
        for (const x of [a + 0.15, b - 0.15]) bracket(g, x, 2.12, 0.04, 0.4, 0.4, 0.07, OAK2);
        g.in(s * 1.38, 0, 0.06, 0, () => catalogue(g, 1.5, 1.4));
      }
      g.m(OAK); g.bx(-2.2, LOWH, 0, 2.2, UNDER, 0.45, 'yz');
      g.m(GILT).c(0.8); g.in(0, 3.95, 0.06, 0, () => { ring2(g, 0, 0, 0.32, 0.04, 0.04, 0.02, 24); g.prism(starPts(0, 0, 0.1, 0.27, 8), 0, 0.04, { back: false }); }); g.c(1);
    });
    R.solid(0, 0.35, 4.4, 0.7, 2);
    longClock(R, 0, 0.08);
    R.movable('library_vol', -1.7, 1.46, 0.35, 0.3, { tint: [0.4, 0.1, 0.06] });
    R.prop('library_open', 1.5, 1.46, 0.36, 0.1);
    candle(R, -1.0, 1.46, 0.3); candle(R, 1.0, 1.46, 0.3);
  });
  displayCase(R, 0, -6.4, 0, 1);
  R.light(0, 3.4, -7.8, { i: 10, r: 6.5, color: AMBER, flicker: 0.04, vol: 0.1 });
  // hanging lanterns in alternate aisles
  for (const [i, x] of [[0, -3.97], [1, 6.62], [2, 11.92], [3, -12.0]]) {
    const z = i === 3 ? -8.4 : -6.6, y = 3.0, top = i === 3 ? UNDER : 4.25;
    R.geo((g) => { g.in(x, y, z, 0, () => lanternGeo(g, 1.2)); g.m('library_iron'); g.rod([x, y + 0.6, z], [x, top, z], 0.012, 0.012, 4, false); if (i < 3) g.rod([x - 0.95, top, z], [x + 0.95, top, z], 0.02, 0.02, 5, false); });
    R.sprite('halo', x, y + 0.2, z, 0.7, 0.7, { i: 0.2, color: CANDLE });
    R.light(x, y - 0.1, z, { i: 8, r: 5.5, color: AMBER, flicker: 0.05, size: 0.3, vol: 0.1 });
  }

  // --- piers and arcade under the gallery where no stacks carry it
  const pz = GN - 0.22;
  const posts = [-16.75, -11.0];
  galleryPier(R, posts[1], pz);
  galleryPier(R, GE - 0.22, pz);
  R.geo((g) => {
    arcade(g, [-16.4, GN], [posts[1], GN], 1, { rise: 0.9 });
    arcade(g, [posts[1], GN], [STACKS[0] - 0.4, GN], 1, { rise: 0.9 });
    arcade(g, [-2.25, GN], [2.25, GN], 1, { rise: 0.9 });
    for (let i = 0; i < STACKS.length - 1; i++) if (STACKS[i + 1] - STACKS[i] < 3) arcade(g, [STACKS[i] + 0.3, GN], [STACKS[i + 1] - 0.3, GN], 1, { rise: 0.45 });
  });

  // --- upper gallery presses, bay by bay between the vault springers
  const UH = 3.3;
  for (let i = 0; i < BAYS.length - 1; i++) {
    let a = BAYS[i] + (i ? 0.5 : 0.5), b = Math.min(BAYS[i + 1] - 0.5, GE - 0.15);
    if (b - a < 0.8) continue;
    const full = BAYS[i + 1] < GE + 1;
    wallPress(R, NORTH, a, b, G, UH, {
      ...UP, lower: 0.0, crest: !full || i === 0,
      after: (g, res, u0, u1, rnd) => { if (full && i > 0) archedFill(g, (u0 + u1) / 2, G + UH + 0.25, Math.min(5.2, u1 - u0 - 1), 1.55, 0.4, rnd); if (full && i > 0) for (const u of [u0 + 0.3, u1 - 0.3]) pinnacle(g, u, G + UH + 0.25, 0.35, 1.0, OAK2); },
      then: (u0, u1, d) => {
        if (i === 2) R.at(0, G, d + 0.02, 0, () => rollingLadder(R, u0 + 0.1, u1 - 0.1, 2.75, u0 + 1.5, { lean: 0.6, mode: 'use', id: 'gallery', travel: 3.2 }));
        if (i === 4) R.at(0, G, d + 0.02, 0, () => rollingLadder(R, u0 + 0.1, u1 - 0.1, 2.75, (u0 + u1) / 2, { lean: 0.6, mode: 'auto', phase: 17, period: 46 }));
      },
    });
  }
  R.geo((g) => { for (const x of PIERS) if (x < GE) g.in(x, 0, Z0, 0, () => { g.m('trim_warm'); g.bx(-0.5, G, 0, 0.5, YS, 0.2, 'yz'); springer(g, 0, G, { z: 0.25 }); }); });
  // gallery lights: sconces on the springer piers
  PIERS.forEach((x, i) => { if (x < GE && i > 0) scon(R, x, G + 2.0, Z0 + 0.56, 0, { n: 3, light: i % 2 ? 11 : false, r: 8 }); });
}

// ------------------------------------------------------------------ west end
function buildWest(R, gate) {
  const spec = gate.P ? R.W.doorSpec(gate.P) : { w: 3, h: 3.2, pts: opening('gothic', 3, 3.2, 8, 1.6) };
  const gw = spec.w / 2 + 0.95;
  wallPress(R, WEST, Z0, -gw, 0, LOWH, LOW);
  wallPress(R, WEST, gw, Z1, 0, LOWH, LOW);
  onW(R, WEST, () => {
    gatePortal(R, spec, gw);
    ropeBarrier(R, spec.w);
  });
  // piers along the west gallery
  const px = GW - 0.22, P = [2.9, 5.3, GS + 0.22];
  for (const z of P) galleryPier(R, px, z);
  galleryPier(R, GSE - 0.22, GS + 0.22);
  R.geo((g) => {
    arcade(g, [GW, 2.9], [GW, ST.z + ST.w / 2 + 0.05], 1, { rise: 0.8 });
    arcade(g, [GW, 5.3], [GW, 2.9], 1, { rise: 0.7 });
    arcade(g, [GW, GS + 0.22], [GW, 5.3], 1, { rise: 0.7 });
    arcade(g, [GW, GN], [GW, ST.z - ST.w / 2], 1, { rise: 0.6 });
    arcade(g, [GSE - 0.22, GS], [GW, GS], 1, { rise: 0.75 });
  });
  // upper west wall: the great frontispiece flanked by presses
  const FW = 3.6;
  onW(R, WEST, () => {
    westFront(R, FW, (u) => ceilAt(X0 + 0.3, -u));
    for (const s of [-1, 1]) scon(R, s * (FW - 0.25), G + 2.3, 0.68, 0, { n: 3 });
  });
  const wTop = (u) => ceilAt(X0 + 0.3, -u) - 0.42;
  for (const s of [-1, 1]) {
    wallPress(R, WEST, s * (FW + 0.15), s * 7.2, G, 3.7, { ...UP, after: (g, res, u0, u1, rnd) => vaultFill(g, u0, u1, G + 3.95, wTop, 0.38, rnd, { nb: res.nb }) });
    wallPress(R, WEST, s * 7.2, s * (Z1 - 0.45), G, 2.9, { ...UP, after: (g, res, u0, u1, rnd) => vaultFill(g, u0, u1, G + 3.15, wTop, 0.38, rnd, { nb: res.nb }) });
  }
  // corner returns
  wallPress(R, SOUTH, X0, GSE - 0.15, 0, LOWH, LOW);
  wallPress(R, SOUTH, X0, GSE - 0.2, G, 2.9, { ...UP, crest: { gh: 0.5, ps: 0.7 } });
}

// ------------------------------------------------------------------ south (window) side
function buildSouth(R) {
  const wins = R.windows.filter((w) => w.nz < -0.7).sort((a, b) => a.x - b.x);
  for (const w of R.windows) dressWindow(R, w);
  const clr = 2.3;
  for (let i = 0; i < wins.length - 1; i++) {
    const a = wins[i].x + clr, b = wins[i + 1].x - clr, c = (a + b) / 2;
    towerPress(R, SOUTH, a, b, i);
    // a short projecting press at the foot of each tower
    projStack(R, c, Z1 - 0.7, PI, 1.3, 2.9, { near: 3, light: false, sy: 2.05, arch: false, bay: 1.4 });
  }
  // south-east: the great press wall
  const last = wins.length ? wins[wins.length - 1].x : 9.32;
  const a = last + clr, b = X1 - 0.05;
  greatWall(R, a, b);
}

function dressWindow(R, w) {
  R.onWall(w, () => {
    const grow = 0.12;
    R.geo((g) => {
      windowSurround(g, w.w + grow * 2, w.sill, w.h + grow);
      g.m(OAK); panelling(g, -w.w / 2 - 0.3, w.w / 2 + 0.3, 0, w.sill - 0.2, 0.02, { nx: 6, ny: 2 });
      g.m(OAK2); g.mould(-w.w / 2 - 0.35, w.w / 2 + 0.35, w.sill - 0.24, 'dado', 0.12, 0.12, 0);
      for (const s of [-1, 1]) stile(g, s * (w.w / 2 + 0.3) - 0.05, s * (w.w / 2 + 0.3) + 0.05, 0, w.sill - 0.2, 0, 0.08, 0.015);
    });
    windowSeat(R, w.w - 0.1, { tint: [0.34, 0.06, 0.05] });
  });
}

/** Two-stage tower of books between windows, crowned by the vault springer. */
function towerPress(R, W, a, b, i) {
  wallPress(R, W, a, b, 0, 4.55, { d: 0.48, lower: 0.85, nb: 3, near: 2.6, mid: 3.8, arch: true, pil: 'col', ch: 0.3 });
  wallPress(R, W, a + 0.1, b - 0.1, 4.87, 2.75, {
    ...UP, d: 0.42, nb: 3, near: 0, mid: 1.0, eye: -3, solid: false,
    after: (g, res, u0, u1) => {
      const c = (u0 + u1) / 2;
      for (const u of [u0 + 0.12, u1 - 0.12]) pinnacle(g, u, 4.87 + 2.75 + 0.25, 0.3, 1.0, OAK2);
      for (const u of [u0 - 0.02, u1 + 0.02]) finial(g, u, 4.87, 0.52, 0.9, GILT);
      g.in(c, 0, 0, 0, () => springer(g, 0, 8.2, { z: 0.15 }));
    },
  });
}

function greatWall(R, a, b) {
  // three stages echoing the gallery datum
  const pierX = PIERS[4];
  const segs = [[a, pierX - 0.45], [pierX + 0.45, b - 0.5]].filter(([p, q]) => q - p > 0.8);
  for (const [p, q] of segs) {
    const main = q - p > 4;
    wallPress(R, SOUTH, p, q, 0, 4.55, {
      d: 0.48, lower: 0.85, near: 2.6, mid: 3.6, arch: true, pil: 'col', ch: 0.3, bay: 1.3,
      then: (u0, u1, d) => { if (main) R.at(0, 0, d + 0.02, 0, () => rollingLadder(R, u0 + 0.2, u1 - 0.2, 3.9, u0 + 1.6, { lean: 0.95, mode: 'use', id: 'great', travel: 3.6 })); },
    });
    wallPress(R, SOUTH, p, q, 4.87, main ? 3.5 : 2.9, { ...UP, d: 0.42, near: 0, mid: 0, eye: -3, solid: false, crest: !main, bay: 1.3,
      after: main ? (g, res, u0, u1, rnd) => vaultFill(g, u0, u1, 4.87 + 3.75, (u) => ceilAt(-u, Z1 - 0.3) - 0.4, 0.36, rnd, { nb: res.nb }) : undefined });
  }
  R.geo((g) => g.in(pierX, 0, Z1, PI, () => { g.m('trim_warm'); g.bx(-0.45, 0, 0, 0.45, YS, 0.3, 'yz'); springer(g, 0, 0, { z: 0.32 }); }));
  R.solid(pierX, Z1 - 0.3, 0.9, 0.6, 3);
  scon(R, pierX, 2.4, Z1 - 0.64, PI, { n: 3, light: 9, r: 7 });
  // a balcony ledge is implied by a brass rail along the datum
}

// ------------------------------------------------------------------ east end
function buildEast(R, east) {
  const win = R.windows.find((w) => w.nx < -0.7) || { z: 4.5, w: 3.2 };
  const a = east.z + east.w / 2 + 0.75, b = win.z - 2.3;
  // the great mappa mundi over low presses, answering the clock at the far end
  const c = (a + b) / 2, FW = 2.3, eTop = (u) => ceilAt(X1 - 0.3, u) - 0.42;
  wallPress(R, EAST, a, b, 0, 2.6, { d: 0.45, lower: 0.85, near: 3, arch: false, bay: 1.3 });
  onW(R, EAST, () => {
    R.geo((g, rnd) => {
      for (const s of [-1, 1]) {
        const u0 = s < 0 ? a : c + FW, u1 = s < 0 ? c - FW : b;
        if (u1 - u0 > 0.7) { const res = press(g, u0, u1, 2.86, 5.2, rnd, { d: 0.42, near: 0, mid: 1.0, eye: -1, arch: true, pil: 'col' }); vaultFill(g, u0, u1, 2.86 + 5.45, eTop, 0.36, rnd, { nb: res.nb }); }
      }
      // shelving over the east door
      const d0 = east.z - east.w / 2 + 0.3, d1 = a - 0.1;
      const dy = east.h + 0.9;
      if (d1 - d0 > 1.5) { g.m(OAK2); g.bmm(d0 - 0.05, dy, 0, d1 + 0.05, dy + 0.12, 0.5, 0.02); for (const u of [d0 + 0.2, (d0 + d1) / 2, d1 - 0.2]) bracket(g, u, dy, 0, 0.42, 0.4, 0.1, OAK2); vaultFill(g, d0, d1, dy + 0.12, eTop, 0.4, rnd, {}); }
    });
    R.at(c, 0, 0, 0, () => {
      eastFront(R, FW, 2.86, (u) => eTop(c + u));
      for (const s of [-1, 1]) { R.prop('library_deskglobe', s * 1.3, 2.85, 0.4, s, { s: 1.3 }); scon(R, s * (FW - 0.2), 4.9, 0.6, 0, { n: 3 }); }
      candelabra(R, 0, 2.85, 0.4, 0, { light: false });
      R.light(0, 4.0, 1.6, { i: 8, r: 7, color: CANDLE, flicker: 0.08, size: 0.4, vol: 0.08 });
    });
  });
  // corner beyond the window
  const c0 = win.z + 2.3;
  if (Z1 - 0.7 - c0 > 0.8) { wallPress(R, EAST, c0, Z1 - 0.5, 0, 4.55, { d: 0.45, lower: 0.85, near: 2.6, arch: true, ch: 0.3 }); wallPress(R, EAST, c0, Z1 - 0.45, 4.87, 2.9, { ...UP, d: 0.42, near: 0, mid: 0, eye: -3, solid: false, after: (g, res, u0, u1, rnd) => vaultFill(g, u0, u1, 4.87 + 3.15, eTop, 0.36, rnd, { nb: res.nb }) }); }

  // north-east corner: wainscot and a reading nook
  const nw = R.windows.find((w) => w.nz > 0.7);
  if (nw && X1 - (nw.x + 2.3) > 1.2) {
    const p = nw.x + 2.3, q = X1 - 0.5;
    wallPress(R, NORTH, p, q, 0, 4.55, { d: 0.45, lower: 0.85, near: 2.4, mid: 3, arch: true, ch: 0.3 });
    wallPress(R, NORTH, p, q, 4.87, 2.9, { ...UP, d: 0.42, near: 0, mid: 0, eye: -3, solid: false, after: (g, res, u0, u1, rnd) => vaultFill(g, u0, u1, 4.87 + 3.15, (u) => ceilAt(u, Z0 + 0.3) - 0.4, 0.36, rnd, { nb: res.nb }) });
  }
}

