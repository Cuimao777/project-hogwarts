// The staff room: a long panelled hall of mismatched chairs, fires and reading nooks.
import { candle, candles, candelabra } from '../../lib.js';
import { M, mat, PI, HP, TAU, lerp, clamp, smoothstep, v3, curve, bez, qbez, smooth, memo, put, latheZ, latheX, ringZ, ringX, discZ, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, drawer, frame, mouldBox, rosette, scroll, beamSweep, rrect, opening, shift, archPts, offset2, topAt, light, flameAt, taper, CANDLE, AMBER, FIRE, MOON, rng, art, artH, artFill, artDisc, framed, tapestry, rug, curtain, swag, pillow, cover, folded, hung, cue, follow, sides, glaze, winLight, sealWindows, moveNodes, candleGroup, setSprite, emitSculpt, mulc } from './common.js';
import { bottle, crock, REMEDY, BOOKS, CLOTHS, book, bookStack, openBook, sheet, papers, scrollRoll, inkwell, cup, teapot, plate, goblet, bowl, ewer, tray, hourglass, scales, flowers, potted, herbs, tableLamp, deskLamp, floorLamp, lantern, candlestick, basket, sideTable, tableG, stoolG, longcase, mantelClock, fireIrons, logBasket, coalScuttle, hangingRobe, wizardHat, chocolate, roundCloth } from './props.js';
import { hearth, panelling, pilaster, bookcase, spines, glazedDoor, wallSconce, brassChandelier, corona, hangLamp } from './fittings.js';
import { CHAIR_NAMES } from './chairs.js';
import { gargoyle, GARG_EYE } from './sculpture.js';
import { pedestalDesk } from './matron.js';

const ID = 'staff_room';
const CX = 0.2, AX = 5.3;                       // half width of the central hall
const POSTS = Array.from({ length: 8 }, (_, i) => -13.75 + i * 4.5);
const CEIL = 5.3, BEAM = 4.55, NOOK = 4.3;
const STAFF = { seatOpts: { staff: true } };
const UPH = [[0.24, 0.055, 0.045], [0.08, 0.14, 0.09], [0.08, 0.1, 0.18], [0.28, 0.19, 0.09], [0.2, 0.11, 0.06], [0.09, 0.15, 0.16], [0.2, 0.08, 0.1], [0.18, 0.14, 0.11]];
const seat = (R, n, x, z, yaw, tint, y = 0) => R.prop(n, x, y, z, yaw, { tint, ...STAFF });

export function preStaff(W) { sealWindows(W, ID, (w) => { w.width = 2.3; w.height = 2.9; w.sill = 0.95; }); }

// Bays: index i spans POSTS[i]..POSTS[i+1]; -1 and 7 are the end bays.
const WEST = { 0: 'entry', 1: 'nook', 2: 'fire', 3: 'wardrobe', 4: 'nook2', 5: 'desks', 6: 'nook3' };
const EAST = { 0: 'window', 1: 'nook3', 2: 'tea', 3: 'chess', 4: 'window', 5: 'nook', 6: 'desks' };

// ------------------------------------------------------------------ architecture
function post(g) {
  M(g, 'dark');
  g.blk(0, 0, 0, 0.5, 0.3, 0.5, 0.02, { skip: 'y' });
  g.blk(0, 0.3, 0, 0.42, 0.75, 0.42, 0.015);
  for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * HP, () => field(g, -0.14, 0.4, 0.14, 0.95, 0.21, 0.04, 0.02));
  mouldBox(g, -0.21, -0.21, 0.21, 0.21, 1.03, 'ovolo', 0.04, 0.08); g.bx(-0.21, 1.03, -0.21, 0.21, 1.11, 0.21, 'y');
  g.lathe([[0.19, 1.11], [0.2, 1.16], [0.15, 1.22], [0.17, 1.3], [0.14, 1.4]], { seg: 8, phase: PI / 8 });
  g.lathe([[0.14, 1.4], [0.15, 2.2], [0.13, 3.2]], { seg: 16, rmod: (t) => 1 - 0.1 * Math.abs(Math.sin(t * PI * 8)), crease: 80 });
  M(g, 'carve'); g.lathe([[0.13, 3.2], [0.16, 3.24], [0.15, 3.3], [0.2, 3.5], [0.24, 3.6]], { seg: 12 });
  M(g, 'dark'); g.blk(0, 3.6, 0, 0.44, 0.1, 0.44, 0.02); g.blk(0, 3.7, 0, 0.36, BEAM - 3.7, 0.36, 0.02);
}

function architecture(R, Sd) {
  const P = memo('spost', post);
  for (const s of [-1, 1]) for (const z of POSTS) R.solid(CX + s * AX, z, 0.46, 0.46, 4);
  R.geo((g) => {
    const { x0, x1, z0, z1 } = R;
    // central ceiling: moulded beams on a grid with plaster panels
    M(g, 'sceil'); g.ao(0.8); g.hrect(CX - AX, z0, CX + AX, z1, CEIL, false); g.ao(1);
    const edges = [z0, ...POSTS, z1];
    M(g, 'dark');
    for (const z of POSTS) { g.bmm(CX - AX, CEIL - 0.42, z - 0.17, CX + AX, CEIL, z + 0.17, 0.03); g.bx(CX - AX, CEIL - 0.46, z - 0.1, CX + AX, CEIL - 0.42, z + 0.1, 'Y'); }
    for (const f of [-0.5, 0, 0.5]) { const x = CX + f * AX; g.bmm(x - 0.13, CEIL - 0.32, z0, x + 0.13, CEIL, z1, 0.025); }
    for (let i = 0; i < edges.length - 1; i++) {
      const za = edges[i], zb = edges[i + 1], zm = (za + zb) / 2;
      M(g, 'dark2'); g.bmm(CX - AX, CEIL - 0.2, zm - 0.08, CX + AX, CEIL, zm + 0.08, 0.02);
      for (const f of [-0.75, -0.25, 0.25, 0.75]) { const x = CX + f * AX; g.bx(x - 0.07, CEIL - 0.18, za, x + 0.07, CEIL, zb, 'YzZ'); }
      M(g, 'gilt', 0.75);
      if (i > 0) for (const f of [-0.5, 0, 0.5]) pendant(g, CX + f * AX, CEIL - 0.46, za, 0.07, 8);
    }
    // diagonal plaster ribs in each quarter
    M(g, 'sceil', 0.9);
    for (let i = 1; i < edges.length - 1; i++) for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) {
      const cx = CX - AX + (a + 0.5) * AX / 2, cz = edges[i] + (b + 0.5) * 2.25, hx = AX / 4 - 0.3, hz = 1.125 - 0.3;
      const D = [[cx - hx, cz], [cx, cz - hz], [cx + hx, cz], [cx, cz + hz], [cx - hx, cz]];
      g.sweep(D.map((p) => [p[0], CEIL, p[1]]), [[-0.04, 0], [0, -0.05], [0.04, 0]], { up: [0, 1, 0], center: [0, 0.05] });
      g.lathe([[0, -0.07], [0.1, -0.05], [0.16, 0]], { x: cx, y: CEIL, z: cz, seg: 8 });
    }
    g.c(1);

    for (const s of [-1, 1]) {
      const x = CX + s * AX, xw = s < 0 ? x0 : x1, xa = Math.min(x, xw), xb = Math.max(x, xw);
      for (const z of POSTS) put(g, P, x, 0, z);
      // longitudinal bressumer and the wall strip above it
      M(g, 'dark'); g.bmm(x - 0.2, BEAM - 0.4, z0, x + 0.2, BEAM + 0.05, z1, 0.03);
      M(g, 'spanel'); g.bx(x - 0.12, BEAM, z0, x + 0.12, CEIL, z1, 'yYzZ');
      g.in(x - s * 0.2, 0, 0, -s * HP, () => {
        const a = -s > 0 ? -z1 : z0, b = -s > 0 ? -z0 : z1;
        M(g, 'dark'); g.mould(a, b, BEAM - 0.05, 'cornice', 0.12, 0.2, 0, false);
        M(g, 'carve'); g.vrect(a, BEAM - 0.32, b, BEAM - 0.1, 0.006);
        M(g, 'dark'); g.mould(a, b, CEIL - 0.25, 'cavetto', 0.15, 0.25, -0.08, false);
      });
      // nook ceilings
      M(g, 'boards', 0.45); g.ao(0.7); g.hrect(xa, z0, xb, z1, NOOK + 0.25, false); g.ao(1); g.c(1);
      M(g, 'dark');
      for (const z of POSTS) g.bmm(xa, NOOK - 0.1, z - 0.15, xb, NOOK + 0.25, z + 0.15, 0.025);
      for (let z = z0 + 0.5; z < z1; z += 0.75) g.bx(xa, NOOK + 0.1, z - 0.05, xb, NOOK + 0.25, z + 0.05, 'YxX');
      // arched braces in each bay
      for (let i = 0; i < edges.length - 1; i++) {
        const za = edges[i] + (i ? 0.18 : 0), zb = edges[i + 1] - (i < edges.length - 2 ? 0.18 : 0), w = zb - za, zm = (za + zb) / 2;
        g.in(x, 0, zm, HP, () => {
          const yb = BEAM - 0.4, rise = Math.min(0.75, w * 0.3), A = archPts('tudor', w, rise, 7, { sill: false, rise });
          M(g, 'dark');
          const Q = shift(A, 0, yb - rise - 0.12);
          beamSweep(g, Q.map((p) => [p[0], p[1], 0]), 0.2, 0.16, [0, 0, 1]);
          // spandrels
          M(g, 'dark2');
          for (const d of [1, -1]) for (let k = 0; k < Q.length - 1; k++) { const p = Q[k], q = Q[k + 1]; g.face([p[0], p[1], d * 0.05], [q[0], q[1], d * 0.05], [q[0], yb + 0.01, d * 0.05], [p[0], yb + 0.01, d * 0.05], [0, 0, d]); }
          if (w > 3) { M(g, 'carve'); for (const d of [1, -1]) g.in(0, 0, 0, d > 0 ? 0 : PI, () => { for (const e of [-1, 1]) rosette(g, e * (w / 2 - 0.4), yb - 0.25, 0.05, 0.14, 8); }); M(g, 'gilt', 0.8); pendant(g, 0, yb - 0.18, 0, 0.06); }
        });
      }
    }
    // wall panelling
    for (const S of Sd.list) S.g(g, 0, () => {
      const top = S.alongX ? CEIL : NOOK + 0.25;
      for (const [a, b] of S.spans(0, 2.7, 0.3)) panelling(g, a, b, 0, 2.7, { mat: 'dark', pitch: 0.75, rows: [0.3, 0.7], capProf: 'cornice' });
      for (const w of S.wins) { const u = S.u(S.of(w)); panelling(g, u - w.w / 2 - 0.3, u + w.w / 2 + 0.3, 0, w.sill - 0.12, { mat: 'dark', pitch: 0.75 }); }
      M(g, 'dark');
      if (S.alongX) {
        for (const [a, b] of S.spans(3.9, 4.1, 0.2)) g.mould(a, b, 3.95, 'string', 0.06, 0.1);
        g.mould(S.u(CX) - AX, S.u(CX) + AX, CEIL - 0.3, 'cornice', 0.18, 0.3);
      } else g.mould(S.lo, S.hi, top - 0.25, 'cavetto', 0.15, 0.25, 0, false);
    });
  });
}

/** Double-sided bookcase partition between two nooks. */
function partition(R, s, z, len = 2.6) {
  const xw = s < 0 ? R.x0 : R.x1, cx = xw - s * len / 2;
  R.solid(cx, z, len, 0.8, 2.8);
  R.geo((g, q) => {
    for (const f of [-1, 1]) g.in(cx, 0, z, f > 0 ? 0 : PI, () => bookcase(g, -len / 2, len / 2, 2.6, { mat: 'dark', d: 0.36, base: 0.12, bay: 1.3, shelf: 0.41, R: q, fill: (g, xa, xb, y, sh, d, q, i, j) => {
      if (j === 2) spines(g, xa, xb, y, d - 0.06, 0.32, q, { plain: true });
      else { g.m('books_dark').c(1).ao(0.85); g.shelfRow(xa, xb, y, 0.36, d - 0.08, q.int(0, 3), q() * 5); g.ao(1); g.m('pages').c(0.3); g.hrect(xa, 0.05, xb, d - 0.08, y + 0.27); g.c(1); }
    } }));
    M(g, 'dark'); g.in(xw - s * len, 0, z, -s * HP, () => { g.bmm(-0.42, 0, 0, 0.42, 2.8, 0.08, 0.015, { skip: 'y' }); panel(g, 0, 0.75, 0.66, 1.1, 0.08); panel(g, 0, 2.0, 0.66, 1.2, 0.08); g.bmm(-0.46, 2.78, -0.1, 0.46, 2.86, 0.14, 0.02); finial(g, 0, 2.86, 0.02, 0.07); });
    // pierced arcade above, up to the beam
    g.in(cx, 0, z, 0, () => {
      const y0 = 2.77, y1 = NOOK - 0.1, n = 6, bw = (len - 0.1) / n;
      M(g, 'dark'); g.bmm(-len / 2, y0, -0.06, len / 2, y0 + 0.08, 0.06, 0.01);
      for (let i = 0; i <= n; i++) { const x = -len / 2 + 0.05 + i * bw; g.bb(x, (y0 + y1) / 2, 0, i % n ? 0.045 : 0.09, y1 - y0, i % n ? 0.06 : 0.1, 0.008); }
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + 0.05 + (i + 0.5) * bw, A = shift(archPts('gothic', bw - 0.04, 0.5, 4, { sill: false, rise: 0.36 }), x, y1 - 0.42);
        g.sweep(A.map((p) => [p[0], p[1], 0]), [[-0.03, -0.02], [0.03, -0.02], [0.03, 0.02], [-0.03, 0.02]], { closed: true, side: [0, 0, 1] });
        for (const d of [1, -1]) for (let k = 0; k < A.length - 1; k++) g.face([A[k][0], A[k][1], d * 0.015], [A[k + 1][0], A[k + 1][1], d * 0.015], [A[k + 1][0], y1, d * 0.015], [A[k][0], y1, d * 0.015], [0, 0, d]);
        ringZ(g, x, y0 + 0.3, 0, bw / 2 - 0.04, 0.015, 12, 4);
      }
      g.bb(0, y0 + 0.52, 0, len - 0.1, 0.04, 0.06, 0.008);
    });
  });
}

// ------------------------------------------------------------------ the long table
function longTable(g, L, W, h = 0.78) {
  M(g, 'walnut');
  const hl = L / 2, hw = W / 2;
  // top with canted corners, along Z
  const P = [[-hw + 0.25, -hl], [hw - 0.25, -hl], [hw, -hl + 0.25], [hw, hl - 0.25], [hw - 0.25, hl], [-hw + 0.25, hl], [-hw, hl - 0.25], [-hw, -hl + 0.25]];
  g.slab(P, h - 0.07, h, { bevel: 0.02, bottom: true });
  M(g, 'dark'); g.bx(-hw + 0.15, h - 0.2, -hl + 0.3, hw - 0.15, h - 0.07, hl - 0.3, 'Y');
  M(g, 'carve'); for (const s of [-1, 1]) g.in(s * (hw - 0.148), 0, 0, s * HP, () => g.vrect(-hl + 0.3, h - 0.19, hl - 0.3, h - 0.08, 0));
  const n = Math.round(L / 2.6);
  for (let i = 0; i <= n; i++) {
    const z = lerp(-hl + 0.7, hl - 0.7, i / n);
    M(g, 'dark');
    g.bmm(-hw + 0.12, 0, z - 0.09, hw - 0.12, 0.1, z + 0.09, 0.02, { skip: 'y' });
    g.bmm(-hw + 0.15, h - 0.28, z - 0.08, hw - 0.15, h - 0.18, z + 0.08, 0.015);
    for (const s of [-1, 1]) g.lathe([[0.07, 0.1], [0.08, 0.14], [0.05, 0.18], [0.11, 0.3], [0.1, 0.38], [0.05, 0.46], [0.07, 0.49], [0.06, h - 0.27]], { x: s * (hw - 0.38), z, seg: 10, crease: 60 });
  }
  g.bmm(-0.05, 0.12, -hl + 0.7, 0.05, 0.22, hl - 0.7, 0.015);
  // runner
  M(g, 'brocade', [0.22, 0.06, 0.05]); g.hrect(-0.24, -hl + 0.5, 0.24, hl - 0.5, h + 0.004); g.c(1);
  M(g, 'fringe'); for (const s of [-1, 1]) g.hrect(s * 0.24 - 0.015, -hl + 0.5, s * 0.24 + 0.015, hl - 0.5, h + 0.006);
}

function placeSetting(g, q, k) {
  // at a seat on the table edge; +z toward the sitter
  switch (k % 8) {
    case 0: papers(g, 0, 0, 0, 5, q); inkwell(g, 0.24, 0, -0.12, q() * 6); cup(g, -0.25, 0, -0.05, q() * 6); break;
    case 1: openBook(g, 0, 0, 0, (q() - 0.5) * 0.4, 1.1, q.pick(BOOKS)); bookStack(g, 0.36, 0, -0.1, 3, q); break;
    case 2: g.in(0, 0, 0, (q() - 0.5) * 0.5, () => { artH(g, 'news', -0.2, -0.25, 0.2, 0.25, 0.006); }); cup(g, 0.32, 0, 0.05, 1); plate(g, -0.33, 0, -0.05, 0.09); M(g, 'sponge', [0.9, 0.7, 0.5]); for (let i = 0; i < 3; i++) g.cyl(-0.35 + i * 0.025, 0.01 + i * 0.008, -0.05 + (i % 2) * 0.03, 0.03, 0.03, 0.01, 8); g.c(1); break;
    case 3: for (let i = 0; i < 4; i++) scrollRoll(g, (q() - 0.5) * 0.2, i === 3 ? 0.045 : 0, (i % 3) * 0.06 - 0.06, (q() - 0.5) * 0.5); goblet(g, 0.28, 0, -0.1); break;
    case 4: { // marking pile with red ink
      for (let i = 0; i < 2; i++) { g.m('parchment').c(0.7); g.in(-0.15 + i * 0.3, 0, 0, (q() - 0.5) * 0.3, () => { g.bx(-0.105, 0, -0.145, 0.105, 0.015 + i * 0.015, 0.145, 'y'); sheet(g, 0, 0.015 + i * 0.015, 0, 0.05); }); }
      inkwell(g, 0, 0, -0.22); break; }
    case 5: book(g, 0, 0, 0, q() * 3, 0.2, 0.05, 0.28, q.pick(BOOKS)); goblet(g, -0.22, 0, -0.12, 'silver'); plate(g, 0.25, 0, 0, 0.12); M(g, 'glaze', [0.6, 0.12, 0.08]); blob(g, 0.25, 0.05, 0, 0.04); g.c(1); break;
    case 6: wizardHat(g, 0, 0, 0.0, [0.07, 0.06, 0.08], 0.85); break;
    default: cup(g, 0.1, 0, 0, q() * 6); sheet(g, -0.15, 0, 0, 0.3);
  }
}

function table(R) {
  const L = 17, W = 1.8, zc = 0.5, h = 0.78, r = R.sub('table');
  R.at(CX, 0, zc, 0, () => {
    R.solid(0, 0, W, L, h);
    R.geo((g) => { rug(g, 0, 0, 6.0, L + 4.4, 0, 'rug'); longTable(g, L, W, h); });
    const n = 16, pitch = (L - 1.6) / (n - 1);
    const order = []; let last = -1;
    const settings = [];
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      if (order.length >= CHAIR_NAMES.length) order.length = 0;
      let c = r.int(0, CHAIR_NAMES.length - 1); while (order.includes(c) || c === last) c = (c + 1) % CHAIR_NAMES.length;
      order.push(c); last = c;
      const z = -L / 2 + 0.8 + i * pitch + (r() - 0.5) * 0.12, out = r() < 0.2 ? 0.3 + r() * 0.25 : r() * 0.15, tw = (r() - 0.5) * (out > 0.25 ? 0.7 : 0.25);
      const x = s * (W / 2 + 0.28 + out), yaw = -s * HP + tw;
      if (s > 0 && i === 4) R.movable(CHAIR_NAMES[c], x + 0.2, 0, z, yaw, { tint: r.pick(UPH) });
      else seat(R, CHAIR_NAMES[c], x, z, yaw, r.pick(UPH));
      R.shadow(x, z, 0.5, 0.5, 0.35, yaw, 0.012);
      const k = r.int(0, 7); if (r() < 0.85 && !(s < 0 && Math.abs(z + 3.3) < 0.5)) settings.push([s * (W / 2 - 0.32), z, s * HP, k === 6 && i % 5 ? 1 : k]);
    }
    seat(R, 'civic_throne', 0, L / 2 + 0.45, PI, [0.26, 0.05, 0.07]);
    seat(R, 'civic_ch_carolean', 0, -L / 2 - 0.45, 0.1, [0.1, 0.16, 0.11]);
    R.geo((g, q) => {
      const d = R.d;
      for (const [x, z, yaw, k] of settings) d.in(x, h, z, yaw, () => placeSetting(d, q, k));
      d.in(0, h, L / 2 - 0.35, 0, () => { openBook(d, 0, 0, 0, 0, 1.4, BOOKS[6]); goblet(d, 0.4, 0, -0.1, 'gold'); inkwell(d, -0.4, 0, -0.1); });
      // centrepieces
      for (let i = 0; i < 7; i++) {
        const z = -L / 2 + 1.4 + i * ((L - 2.8) / 6), y = h + 0.005;
        switch (i % 3) {
          case 0: tray(d, 0, y, z, 0.42, 0.55, 0, 'silver'); teapot(d, 0, y + 0.01, z - 0.08, 1.2, 'silver'); cup(d, 0.08, y + 0.01, z + 0.15); cup(d, -0.1, y + 0.01, z + 0.14, 2); ewer(d, 0.12, y + 0.01, z - 0.2, 0, 0.4, 'silver'); break;
          case 1: M(d, 'brass'); d.lathe([[0.1, 0], [0.1, 0.02], [0.03, 0.06], [0.025, 0.2], [0.2, 0.26], [0.22, 0.3], [0.2, 0.3], [0, 0.25]], { y, z, seg: 14 }); for (let k = 0; k < 9; k++) { M(d, 'glaze', [[0.4, 0.09, 0.05], [0.36, 0.38, 0.12], [0.6, 0.32, 0.08], [0.18, 0.07, 0.14]][k % 4]); const a = k * 2.4, rr = k < 6 ? 0.12 : 0.05; blob(d, Math.cos(a) * rr, y + 0.32 + (k < 6 ? 0 : 0.07), z + Math.sin(a) * rr, 0.05, 1, 1, 1, 8); } d.c(1); break;
          default: bookStack(d, 0.02, y, z, 5, q, 1.2); hourglass(d, -0.1, y, z + 0.35); flowers(d, 0.05, y, z - 0.4, q, { s: 1.2, vase: 'brass', vc: 1 });
        }
      }
    });
    for (let i = 0; i < 6; i++) { const z = -L / 2 + 1.4 + (i + 0.5) * ((L - 2.8) / 6); candelabra(R, 0, h, z, HP, { light: i % 2 === 0 ? 5 : false, r: 6 }); }
    R.movable('tome', 0.55, h, -L / 2 + 0.5, 0.4, { tint: BOOKS[0] }); R.movable('book', -0.5, h, L / 2 - 0.45, 1.2, { tint: BOOKS[2] });
    // self-writing quill taking the minutes
    const st = R.state('quill', { k: 0 }), c = cue(R, -0.55, 1, -3.2);
    R.geo(() => { R.d.in(-0.57, h + 0.012, -3.3, -HP, () => blotter(R.d)); });
    R.mover(-0.57, h + 0.02, -3.3, -HP, (g) => g.in(0, 0, 0, [0.3, 0, -0.4], () => { g.m('feather').c(0.3, 0.75, 0.4); g.rod([0, 0, 0], [0, 0.3, 0], 0.004, 0.002, 3, false); g.surf(1, 6, (u, v) => [(u - 0.35) * 0.06 * Math.sin(v * PI * 0.95 + 0.1), 0.07 + v * 0.25, 0.02 * v * v], { twoSided: true, facing: [0, 0, 1] }); }),
      (t, dt, m) => { const sp = 1 + st.k * 4; st.k = Math.max(0, st.k - dt * 0.2); m.p = (m.p || 0) + dt * sp; const line = (m.p * 0.25) % 1, row = Math.floor(m.p * 0.25) % 8; return { x: -0.08 + line * 0.16, z: -0.1 + row * 0.025, y: 0.005 + Math.abs(Math.sin(m.p * 14)) * 0.008, rz: Math.sin(m.p * 9) * 0.1 }; },
      { id: 'quill', useY: 0.15, r: 0.4, prompt: '口述会议记录 Dictate the minutes', use: () => { st.k = 1; c.sound('page', 0.6); c.toast('羽毛笔唰唰记下：“与会者一致同意——再来一壶茶。”', 'The quill scribbles: "The staff are agreed. More tea."'); } });
  });
  for (const z of [-5, 0.5, 6]) brassChandelier(R, CX, 3.2, z, { r: 0.9, tiers: 2, n: 10, light: 24, range: 11.5, top: CEIL - 0.3 });
}
function blotter(g) { M(g, 'leather', [0.25, 0.1, 0.06]); g.bx(-0.16, -0.012, -0.2, 0.16, 0.0, 0.2, 'y'); sheet(g, 0, 0.001, 0, 0, 0.24, 0.32); }

// ------------------------------------------------------------------ fires
function overmantel(name, w = 1.8) {
  return (g, bw, y, bd, top) => {
    g.in(0, 0, bd, 0, () => {
      const y1 = Math.min(top - 0.4, y + 2.6);
      M(g, 'dark');
      for (const s of [-1, 1]) { g.bmm(s * (bw - 0.15) - 0.12, y, 0, s * (bw - 0.15) + 0.12, y1, 0.1, 0.015); turned(g, s * (bw - 0.15), y + 0.25, 0.14, y1 - y - 0.4, 0.05, 1, 8); g.bmm(s * (bw - 0.15) - 0.1, y, 0.02, s * (bw - 0.15) + 0.1, y + 0.25, 0.24, 0.01); }
      mouldBox(g, -bw, -bd, bw, 0.2, y1, 'cornice', 0.12, 0.22, false); g.bx(-bw, y1, 0, bw, y1 + 0.22, 0.2, 'z');
      g.prism([[-bw * 0.7, y1 + 0.22], [bw * 0.7, y1 + 0.22], [bw * 0.3, y1 + 0.4], [0, y1 + 0.62], [-bw * 0.3, y1 + 0.4]], 0.05, 0.15, { bevel: 0.02 });
      M(g, 'gilt'); rosette(g, 0, y1 + 0.38, 0.15, 0.1);
      const ph = Math.min(w / 1.4545, y1 - y - 0.7);
      framed(g, name, 0, y + 0.45 + ph / 2, ph * 1.4545, { f: 0.13 });
    });
  };
}
function dressMantel(R, F, v) {
  R.geo((g, q) => {
    const d = R.d;
    mantelClock(d, 0, F.y, F.z, 1.5);
    for (const s of [-1, 1]) { if (v % 2) crock(d, s * F.w * 0.22, F.y, F.z, 1, [0.5, 0.55, 0.65], 1.4); else { M(d, 'brass'); d.lathe([[0.06, 0], [0.03, 0.05], [0.08, 0.15], [0.05, 0.28], [0.07, 0.32], [0, 0.3]], { x: s * F.w * 0.22, y: F.y, z: F.z, seg: 10, smooth: true }); } }
    fireIrons(d, F.w / 2 + 0.35, 0.4); if (v % 2) coalScuttle(d, -F.w / 2 - 0.4, 0.45); else logBasket(d, -F.w / 2 - 0.5, 0.45, 0.2);
  });
  for (const s of [-1, 1]) candelabra(R, s * (F.w / 2 - 0.25), F.y, F.z, 0, { light: false });
}
function fireside(R, F, v, o = {}) {
  const z = o.z || 3.0;
  R.geo((g) => rug(g, 0, z + 0.5, 5.0, 4.0, 0, ['rug2', 'rug4', 'rug'][v % 3]));
  const kinds = [['civic_wing', 'civic_wingl'], ['civic_club', 'civic_wing'], ['civic_wingl', 'civic_club']][v % 3];
  for (const s of [-1, 1]) seat(R, kinds[s > 0 ? 1 : 0], s * 1.6, z + 0.1, Math.atan2(-s * 1.6, -1.6), UPH[(v * 3 + (s > 0 ? 1 : 0)) % UPH.length]);
  if (o.sofa) { seat(R, 'civic_sofa', 0, z + 1.75, PI, [0.16, 0.07, 0.04]); R.geo((g, q) => { const d = R.d; tableG(d, 0, z + 2.45, 1.7, 0.4, 0.76, 'walnut', { shelf: true }); bookStack(d, -0.5, 0.76, z + 2.45, 4, q); flowers(d, 0.1, 0.76, z + 2.45, q, { s: 1.2, n: 9, vase: 'brass', vc: 1 }); hourglass(d, 0.6, 0.76, z + 2.45); bookStack(d, 0.3, 0.213, z + 2.45, 3, q); for (const s of [-1, 1]) { M(d, s < 0 ? 'tartan' : 'brocade', s < 0 ? [0.4, 0.3, 0.15] : [0.35, 0.1, 0.08]); d.in(s * 0.6, 0.7, z + 1.9, [-1.2, s * 0.4, 0], () => pillow(d, 0, 0, 0, 0.42, 0.14, 0.42)); } d.c(1); }); R.solid(0, z + 2.45, 1.7, 0.4, 0.76); }
  R.geo((g, q) => {
    const d = R.d;
    // low table
    M(d, 'walnut'); d.lathe([[0, 0.42], [0.5, 0.42], [0.52, 0.45], [0.5, 0.47], [0, 0.47]], { z: z + 0.3, seg: 20 }); turned(d, 0, 0, z + 0.3, 0.42, 0.07, 3, 10); d.cyl(0, 0, z + 0.3, 0.28, 0.25, 0.05, 12);
    tray(d, 0.05, 0.47, z + 0.3, 0.45, 0.32, 0.4); teapot(d, 0.0, 0.48, z + 0.28, 0.8); cup(d, 0.17, 0.48, z + 0.3); cup(d, -0.1, 0.48, z + 0.4, 2);
    bookStack(d, -0.25, 0.47, z + 0.1, 2, q);
  });
  R.post(0, z + 0.3, 0.5, 0.47);
  if (!o.sofa) { R.prop('civic_foot', 0.9, 0, z - 0.9, 0.5, { tint: UPH[(v + 2) % 8] }); seat(R, 'civic_rocker', -0.9, z + 1.7, PI + 0.4, UPH[(v + 3) % 8]); }
}

// ------------------------------------------------------------------ wardrobe
function wardrobe(R) {
  const w = 1.8, h = 2.5, d = 0.75, st = R.state('boggart', { k: 0, open: 0, next: 3 });
  R.solid(0, d / 2 + 0.1, w, d, h);
  const c = cue(R, 0, 1.3, 0.8);
  const body = (g) => {
    M(g, 'dark');
    for (const i of [-1, 1]) for (const j of [0.1, d - 0.1]) g.lathe([[0.05, 0], [0.08, 0.05], [0.07, 0.1], [0.05, 0.13]], { x: i * (w / 2 - 0.1), z: j, seg: 8, smooth: true });
    g.bmm(-w / 2 - 0.03, 0.12, 0, w / 2 + 0.03, 0.45, d + 0.03, 0.015);
    for (const s of [-1, 1]) drawer(g, s * w / 4, 0.285, w / 2 - 0.1, 0.24, d + 0.03);
    for (const s of [-1, 1]) { g.bmm(s * w / 2 - 0.04, 0.45, 0.02, s * w / 2 + 0.04, h, d, 0.01); g.in(s * (w / 2 + 0.04), 0, d / 2, s * HP, () => panel(g, 0, 1.45, d - 0.15, 1.7, 0)); turned(g, s * (w / 2 + 0.01), 0.45, d + 0.01, h - 0.45, 0.045, 1, 8); }
    g.bx(-w / 2, h - 0.05, 0.02, w / 2, h, d);
    g.m('black'); g.vrect(-w / 2, 0.45, w / 2, h, 0.05); g.ao(0.3); for (const s of [-1, 1]) g.face([s * (w / 2 - 0.045), 0.45, 0.05], [s * (w / 2 - 0.045), 0.45, d - 0.02], [s * (w / 2 - 0.045), h, d - 0.02], [s * (w / 2 - 0.045), h, 0.05], [-s, 0, 0]); g.hrect(-w / 2, 0.05, w / 2, d, 0.455); g.ao(1);
    // robes lurking inside
    M(g, 'brass'); g.rod([-w / 2 + 0.05, 2.2, d / 2], [w / 2 - 0.05, 2.2, d / 2], 0.012, 0.012, 5);
    for (let i = 0; i < 4; i++) g.in(-0.55 + i * 0.36, 0, d / 2, HP + (i - 1.5) * 0.2, () => hangingRobe(g, 0, 2.15, -0.1, [[0.05, 0.05, 0.06], [0.16, 0.05, 0.06], [0.06, 0.11, 0.08], [0.12, 0.1, 0.14]][i], 1.4));
    M(g, 'dark');
    g.bmm(-w / 2 - 0.05, h - 0.08, 0, w / 2 + 0.05, h + 0.06, d + 0.06, 0.01);
    M(g, 'carve'); g.vrect(-w / 2, h - 0.06, w / 2, h + 0.04, d + 0.065);
    M(g, 'dark');
    mouldBox(g, -w / 2 - 0.05, 0, w / 2 + 0.05, d + 0.06, h + 0.06, 'cornice', 0.12, 0.18, false); g.bx(-w / 2 - 0.05, h + 0.06, 0, w / 2 + 0.05, h + 0.24, d + 0.06, 'z');
    // swan-neck pediment
    const py = h + 0.24;
    for (const s of [-1, 1]) {
      const top = curve(10, (t) => [s * lerp(0.95, 0.24, t), py + 0.06 + 0.36 * (t * t * (3 - 2 * t))]);
      g.prism([[s * 0.95, py], ...top, [s * 0.24, py]], d - 0.06, d + 0.04);
      beamSweep(g, top.map((p) => [p[0], p[1], d + 0.04]), 0.08, 0.14, [0, 0, 1]);
      g.in(s * 0.24, py + 0.42, d + 0.06, 0, () => scroll(g, 0, -0.04, 0, 0.06, 0.025, s, HP, 1.2));
      finial(g, s * 0.9, py + 0.08, d, 0.04);
    }
    g.bmm(-0.12, py, d - 0.12, 0.12, py + 0.2, d + 0.06, 0.01);
    g.lathe([[0.06, 0], [0.03, 0.05], [0.09, 0.14], [0.07, 0.22], [0.03, 0.26], [0.04, 0.3], [0, 0.4]], { y: py + 0.2, z: d - 0.03, seg: 10, crease: 60 });
  };
  const shake = (t) => { const k = st.k; return k > 0.001 ? { x: Math.sin(t * 47) * 0.012 * k, y: Math.abs(Math.sin(t * 31)) * 0.02 * k, rz: Math.sin(t * 39) * 0.018 * k, rx: Math.sin(t * 23) * 0.012 * k } : { x: 0 }; };
  R.mover(0, 0, 0.1, 0, body, (t) => shake(t), { pad: 1 });
  const dw = w / 2 - 0.04, dh = h - 0.56;
  for (const s of [-1, 1]) R.mover(s * dw, 0.47, 0.1 + d, 0, (g) => {
    const cx = -s * dw / 2; M(g, 'dark2');
    g.bb(cx, dh / 2, 0, dw - 0.012, dh, 0.04, 0.008);
    panel(g, cx, dh * 0.17, dw - 0.12, dh * 0.27, 0.02);
    const P = shift(archPts('round', dw - 0.26, dh * 0.56, 8), cx, dh * 0.37);
    g.archMould(P, 'archivoltS', 0.06, 0.035, 0.02); g.bb(cx, dh * 0.37 - 0.02, 0.035, dw - 0.14, 0.05, 0.04, 0.01);
    M(g, 'carve'); g.fill(P, 0.024);
    M(g, 'dark2'); g.bb(cx, dh * 0.6, 0.03, dw - 0.26, 0.035, 0.015, 0.005); g.bb(cx, dh * 0.6, 0.03, 0.035, dh * 0.46, 0.015, 0.005);
    M(g, 'gilt', 0.7); rosette(g, cx, dh * 0.6, 0.035, 0.06, 8);
    M(g, 'brass'); knob(g, -s * (dw - 0.06), dh * 0.45, 0.02, 0.022); g.bx(-s * (dw - 0.06) - 0.015, dh * 0.45 - 0.13, 0.02, -s * (dw - 0.06) + 0.015, dh * 0.45 - 0.05, 0.026);
    for (const y of [0.3, dh - 0.3]) g.bx(-0.01, y - 0.06, 0.015, 0.01, y + 0.06, 0.03);
    if (s > 0) { // a sleeve caught in the door
      M(g, 'wool', [0.16, 0.05, 0.06]); g.surf(4, 6, (u, v) => [-s * (dw - 0.01) + s * (0.02 + v * 0.1) + (u - 0.5) * 0.1 * (1 - v * 0.3), dh * 0.7 - v * 0.4, 0.025 + Math.sin(v * PI) * 0.03 + Math.sin(u * 9) * 0.006], { twoSided: true, facing: [0, 0, 1] }); g.c(1);
    }
  }, (t, dt, m) => {
    const o = shake(t), k = follow(m, st.open, dt, s < 0 ? 5 : 3), rat = st.k * Math.max(0, Math.sin(t * 35 + s)) * 0.06;
    // pivot compensation for the body shake is close enough at this amplitude
    return { x: o.x || 0, y: o.y || 0, rz: o.rz || 0, ry: s * (k * (s < 0 ? 1.5 : 0.5) + rat) };
  }, { pad: 1.5 });
  const smoke = R.sprite('smoke', 0, 1.0, 1.2, 0.6, 1.8, { i: 0.05, a: 0.8, color: [0.3, 0.3, 0.35], always: true }); smoke.on = 0;
  R.use(0, 1.3, d + 0.3, '敲敲衣柜 Knock on the wardrobe', (cx, s, W) => {
    if (st.open) { st.open = 0; st.k = 0.6; setSprite(W, smoke, 0); c.sound('door_close', 0.7); return; }
    st.n = (st.n || 0) + 1; st.k = 1.5; c.sound('knock', 0.9); c.sound('creak', 0.6); c.burst('dust', [0.6, 0.5, 0.4], 1);
    if (st.n % 2 === 0) { st.open = 1; st.t = 3.5; setSprite(W, smoke, 1); c.sound('door_open', 0.8); c.burst('poof', [0.3, 0.3, 0.35], 1.5); c.say('“滑稽滑稽！”柜门砰地弹开，又缩了回去', '"Riddikulus!" The doors burst open, then think better of it'); }
    else c.toast('衣柜猛地一晃，咚地撞在墙上。里面住着一只博格特', 'The wardrobe wobbles and bangs against the wall. A boggart lives in there');
  }, { id: 'wardrobe', r: 1.0 });
  R.update((dt, t, W) => {
    st.k = Math.max(0, st.k - dt * 1.1);
    st.next -= dt; if (st.next <= 0) { st.next = 4 + ((t * 7.31) % 5); st.k = Math.max(st.k, 0.7); const cam = W.ctx?.camera?.position; if (cam && Math.hypot(cam[0] - c.p[0], cam[2] - c.p[2]) < 9) c.sound('knock', 0.35); }
    if (st.open) { st.t -= dt; if (st.t <= 0) { st.open = 0; st.k = 0.8; setSprite(W, smoke, 0); c.sound('door_close', 0.6); } }
  });
}

// ------------------------------------------------------------------ nooks
function lampOnTable(R, x, y, z, li, o = {}) { R.geo(() => tableLamp(R.d, x, y, z, o)); if (li) light(R, x, y + 0.55, z, li, o.r || 6.5, { flicker: 0.03 }); }
function stdLamp(R, x, z, li, col) { R.post(x, z, 0.18, 1.5); R.geo(() => floorLamp(R.d, x, z, { col })); if (li) light(R, x, 1.75, z, li, 7, { flicker: 0.03 }); }

/** Each nook is built in a frame on the outer wall, +z toward the hall; usable half width ~1.8, depth ~3.8. */
const NOOKS = {
  nook(R, v) {
    R.geo((g, q) => { rug(g, 0, 1.9, 3.0, 2.4, 0, v ? 'rug4' : 'rug2'); bookcase(g, -1.7, 1.7, 1.15, { mat: 'dark', base: 0.12, R: q, shelf: 0.5 }); g.in(0, 0, 0, 0, () => framed(g, v ? 'land2' : 'land1', 0, 2.35, 1.7, { z: 0.05 })); bookStack(g, -1.2, 1.32, 0.2, 3, q); hourglass(g, 1.1, 1.32, 0.2); crock(g, 0.7, 1.32, 0.2, 1, [0.6, 0.5, 0.4], 1.5); });
    R.solid(0, 0.22, 3.4, 0.44, 1.3);
    seat(R, 'civic_wing', -0.95, 1.75, 0.75, UPH[v ? 1 : 0]); seat(R, 'civic_wingl', 0.95, 1.85, -0.8, UPH[4]);
    R.geo((g, q) => { sideTable(R.d, 0, 1.25, 0.3, 0.62); openBook(R.d, 0.05, 0.62, 1.35, 0.3, 0.8); cup(R.d, -0.15, 0.62, 1.38); bookStack(R.d, 1.5, 0, 2.8, 6, q, 1.2); });
    R.post(0, 1.25, 0.3, 0.62);
    lampOnTable(R, 0, 0.62, 1.12, 9, { s: 0.9 });
    R.prop('civic_foot', -0.35, 0, 2.45, 0.7, { tint: UPH[3] });
    R.movable('book', 0.3, 1.32, 0.22, 0.2, { tint: BOOKS[v ? 5 : 1] });
  },
  nook2(R, v) {
    R.geo((g, q) => { rug(g, 0, 2.0, 3.2, 2.6, 0, 'rug'); tapestry(g, 'tap2', 0, 1.35, 1.9, 2.5, 0.12); });
    seat(R, 'civic_sofa', 0, 0.75, 0, UPH[2]);
    R.geo((g, q) => { const d = R.d; for (const s of [-1, 1]) { M(d, s < 0 ? 'tartan' : 'brocade', s < 0 ? [0.6, 0.4, 0.2] : [0.5, 0.15, 0.1]); d.in(s * 0.62, 0.68, 0.68, [1.2, s * 0.4, 0], () => pillow(d, 0, 0, 0, 0.42, 0.14, 0.42)); } d.c(1);
      tableG(d, 0, 2.0, 1.1, 0.6, 0.45, 'walnut', { shelf: true }); bookStack(d, -0.3, 0.45, 2.0, 3, q); openBook(d, 0.15, 0.45, 2.02, PI + 0.2); cup(d, 0.42, 0.45, 1.9); bookStack(d, 0.2, 0.213, 2.0, 2, q); });
    R.solid(0, 2.0, 1.1, 0.6, 0.45);
    stdLamp(R, 1.45, 0.6, 10, [1, 0.62, 0.36]);
    seat(R, 'civic_rocker', -1.2, 2.7, 2.2, [0.5, 0.2, 0.15]);
    R.geo(() => basket(R.d, 1.4, 0, 1.4, 0.22, 0.3, 'wool'));
  },
  nook3(R, v) {
    // built-in settle under shelves
    R.solid(0, 0.4, 3.2, 0.8, 0.5);
    R.geo((g, q) => {
      M(g, 'dark'); g.bmm(-1.6, 0, 0, 1.6, 0.38, 0.75, 0.015, { skip: 'y' }); for (let i = 0; i < 4; i++) drawer(g, -1.2 + i * 0.8, 0.2, 0.7, 0.24, 0.75);
      for (const s of [-1, 1]) { g.bmm(s * 1.6 - 0.06, 0, 0, s * 1.6 + 0.06, 2.0, 0.8, 0.015, { skip: 'y' }); g.bmm(s * 1.6 - 0.05, 2.06, 0, s * 1.6 + 0.05, 2.9, 0.4, 0.01); }
      g.bmm(-1.66, 2.0, 0, 1.66, 2.06, 0.8, 0.015);
      for (let j = 0; j < 2; j++) { M(g, 'dark'); g.bx(-1.56, 2.44 + j * 0.42, 0, 1.56, 2.48 + j * 0.42, 0.4); spines(g, -1.5, 1.5, 2.06 + j * 0.42, 0.32, 0.32, q, { plain: j }); }
      M(g, 'dark'); g.mould(-1.7, 1.7, 2.9, 'cornice', 0.1, 0.16, 0.4); g.bx(-1.7, 2.9, 0, 1.7, 3.06, 0.4, 'z');
      M(g, 'velvet', UPH[v ? 5 : 6]); g.soft(0, 0.45, 0.42, 3.05, 0.14, 0.68, 0.06, 0.015, 2);
      for (let i = 0; i < 5; i++) { M(g, ['tartan', 'brocade', 'velvet'][i % 3], mulc(UPH[(i * 3 + v) % 8], 1.3)); g.in(-1.2 + i * 0.6, 0.72, 0.2, [1.25, (q() - 0.5) * 0.5, (q() - 0.5) * 0.3], () => pillow(g, 0, 0, 0, 0.46, 0.16, 0.46, { ph: i })); }
      g.c(1);
      M(g, 'tartan', [0.5, 0.15, 0.12]); g.in(0.9, 0, 0.45, 0.1, () => cover(g, 0.3, -0.3, 0.33, 0.53, { drop: 0.01, foot: 0.4, nu: 8, nv: 10, amp: 0.015, two: true })); g.c(1);
      openBook(g, -0.5, 0.53, 0.5, 0.5); bookStack(g, 0.1, 0.53, 0.45, 2, q);
      rug(g, 0, 2.1, 2.8, 2.0, 0, 'rug2');
      sideTable(g, 1.1, 1.9, 0.28, 0.55); teapot(g, 1.1, 0.55, 1.9, 2, 'china'); cup(g, 1.2, 0.55, 2.05);
    });
    R.post(1.1, 1.9, 0.28, 0.55);
    for (const x of [-0.9, 0.5]) R.seat(x, 0.5, 0, 'sofa', { height: 0.52, staff: true });
    wallSconce(R, -1.0, 1.45, 0.05, { light: 6, r: 6.5, n: 1, use: true, out: 1.0 }); wallSconce(R, 1.0, 1.45, 0.05, { n: 1 });
    seat(R, 'civic_club', -1.0, 2.6, 2.5, UPH[7 - v]);
  },
  window(R, v, win) {
    // window seat
    const w = win.w - 0.1;
    R.solid(0, 0.35, w, 0.7, 0.5);
    R.geo((g, q) => {
      M(g, 'dark'); g.bmm(-w / 2, 0, 0, w / 2, 0.4, 0.65, 0.015, { skip: 'y' }); for (let i = 0; i < 3; i++) panel(g, (i - 1) * w / 3, 0.2, w / 3 - 0.08, 0.32, 0.65);
      M(g, 'velvet', UPH[v ? 0 : 1]); g.soft(0, 0.46, 0.34, w - 0.04, 0.13, 0.62, 0.05, 0.015, 2);
      for (const s of [-1, 1]) { M(g, 'brocade', [0.6, 0.42, 0.2]); g.in(s * (w / 2 - 0.3), 0.72, 0.25, [1.2, -s * 0.5, 0], () => pillow(g, 0, 0, 0, 0.44, 0.16, 0.44)); roll2(g, s); }
      g.c(1); bookStack(g, 0.5, 0.53, 0.35, 3, q); openBook(g, -0.4, 0.53, 0.4, -0.3);
      function roll2(g, s) { M(g, 'velvet', [0.4, 0.3, 0.15]); g.in(s * (w / 2 - 0.12), 0.62, 0.36, [HP, 0, 0], () => g.lathe([[0, -0.28], [0.09, -0.27], [0.1, -0.2], [0.1, 0.2], [0.09, 0.27], [0, 0.28]], { seg: 10, smooth: true })); }
      // heavy curtains
      const hw = win.w / 2 + 0.05, top = win.top + 0.2;
      M(g, 'brass'); g.rod([-hw - 0.5, top, 0.22], [hw + 0.5, top, 0.22], 0.025, 0.025, 6); for (const s of [-1, 1]) blob(g, s * (hw + 0.53), top, 0.22, 0.055, 1, 1, 1, 8);
      M(g, 'velvet', v ? [0.1, 0.2, 0.13] : [0.3, 0.06, 0.05]);
      for (const s of [-1, 1]) { const a = s < 0 ? -hw - 0.5 : hw - 0.25; curtain(g, a, a + 0.75, 0.03, top, 0.22, { amp: 0.07, anchor: s < 0 ? 0 : 1, gather: (t) => 0.55 + 0.45 * Math.min(1, Math.abs(t - 0.35) * 2.2), sway: 0.1 }); }
      swag(g, -hw - 0.5, hw + 0.5, top + 0.05, 0.32, 0.35, 3); g.c(1);
      rug(g, 0, 2.2, 3, 2.2, 0, v ? 'rug4' : 'rug');
    });
    for (const x of [-0.7, 0.7]) R.seat(x, 0.4, 0, 'bench', { height: 0.52, staff: true });
    if (v) { R.prop('telescope', 0.9, 0, 1.9, PI + 0.4); seat(R, 'civic_ch_library', -0.8, 2.2, 2.6, UPH[4]); }
    else { R.prop('globe', -1.2, 0, 1.8, 0); stdLamp(R, 1.4, 1.5, 7); seat(R, 'civic_wing', 0.7, 2.5, -2.4, UPH[3]); }
  },
  desks(R, v) {
    // two marking desks against the wall with pigeonholes above
    R.geo((g, q) => {
      rug(g, 0, 2.0, 3.2, 2.2, 0, v ? 'rug2' : 'rug4');
      for (const s of [-1, 1]) g.in(s * 0.85, 0, 0.5, PI, () => {
        pedestalDesk(g, 1.5, 0.75, 0.77, s < 0 ? 'mahog' : 'dark');
        g.in(0, 0.773, 0, PI, () => { papers(g, 0, 0, 0.08, 6, q); inkwell(g, 0.3, 0, -0.1); bookStack(g, -0.52, 0, -0.15, 4, q); deskLamp(g, 0.5, 0, -0.22, -0.4); if (s > 0) { scrollRoll(g, -0.4, 0, 0.2, 0.4); } else openBook(g, 0.35, 0, 0.18, -0.3, 0.8); });
      });
      // pigeonholes
      M(g, 'dark'); const y0 = 1.25, cw = 0.3, chh = 0.24;
      g.c(0.6); g.vrect(-1.5, y0, 1.5, y0 + chh * 4, 0.06); g.c(1);
      for (let j = 0; j <= 4; j++) g.bx(-1.52, y0 + j * chh - 0.012, 0.05, 1.52, y0 + j * chh + 0.012, 0.36, 'z');
      for (let i = 0; i <= 10; i++) g.bx(-1.5 + i * cw - 0.012, y0, 0.05, -1.5 + i * cw + 0.012, y0 + chh * 4, 0.36, 'zyY');
      for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const x = -1.35 + i * cw, y = y0 + j * chh + 0.012, k = q(); if (k < 0.35) { g.m('parchment').c(0.6 + q() * 0.2); g.bx(x - 0.11, y, 0.1, x + 0.11, y + 0.03 + q() * 0.1, 0.33, 'yz'); } else if (k < 0.6) { for (let m = 0; m < 3; m++) put(g, memo('sroll', (g) => scrollRoll(g, 0, 0, 0, 0, 0.24)), x - 0.07 + m * 0.07, y, 0.22, HP); } else if (k < 0.7) book(g, x, y, 0.22, 0, 0.2, 0.06, 0.22, q.pick(BOOKS)); }
      g.c(1);
      framed(g, 'notice', 0, 2.95, 1.3, { z: 0.05, frame: 'dark', tint: 0.8 });
    });
    R.solid(0, 0.5, 3.2, 0.8, 0.8);
    for (const s of [-1, 1]) seat(R, s < 0 ? (v ? 'civic_ch_library' : 'civic_ch_splat') : 'civic_ch_windsor', s * 0.85, 1.25, PI + s * 0.3, UPH[(v + (s > 0 ? 2 : 0)) % 8]);
    light(R, 0, 1.6, 1.0, 9, 6.5, { flicker: 0.03 });
    R.movable('tome', -0.85, 0.775, 0.72, 0.1, { tint: BOOKS[3], s: 0.8 });
  },
  tea(R, v) {
    R.solid(0, 0.35, 3.0, 0.65, 1.0);
    R.geo((g, q) => {
      bookcase(g, -1.5, 1.5, 0.95, { mat: 'mahog', d: 0.5, base: 0.95, bay: 1.0 });
      const y = 0.95;
      // dresser back with plates
      M(g, 'mahog'); g.c(0.7); g.vrect(-1.4, y, 1.4, 2.5, 0.06); g.c(1);
      for (const s of [-1, 1]) g.bb(s * 1.4, 1.72, 0.18, 0.06, 1.56, 0.26, 0.01);
      g.bb(0, 2.52, 0.2, 3.0, 0.1, 0.34, 0.02);
      for (let j = 0; j < 3; j++) { const sy = 1.4 + j * 0.38; M(g, 'mahog'); g.bx(-1.38, sy - 0.03, 0.06, 1.38, sy, 0.3, 'z'); for (let i = 0; i < 9; i++) { const x = -1.2 + i * 0.3; if (j === 1) { if (i % 3 === 0) teapot(g, x + 0.1, sy, 0.18, 0.3, i ? 'china' : 'copper'); else if (i % 3 === 2) cup(g, x, sy, 0.2, i); } else if (j === 2) goblet(g, x, sy, 0.18, i % 2 ? 'silver' : 'pewter'); else g.in(x, sy + 0.13, 0.14, [1.35, 0, 0], () => { plate(g, 0, 0, 0, 0.13); M(g, 'glaze', [0.2, 0.3, 0.6]); g.torus(0, 0.02, 0, 0.1, 0.006, 12, 3); g.c(1); }); } }
      // samovar and service
      g.in(-0.9, y, 0.35, 0, () => { M(g, 'brass'); g.lathe([[0.1, 0], [0.1, 0.03], [0.04, 0.08], [0.05, 0.12], [0.15, 0.22], [0.16, 0.36], [0.1, 0.46], [0.05, 0.48], [0.05, 0.56], [0.07, 0.58], [0, 0.6]], { seg: 14, crease: 60 }); pipe(g, [[0, 0.2, 0.12], [0, 0.2, 0.22], [0, 0.16, 0.25]], 0.014, 5, 2); for (const s of [-1, 1]) pipe(g, [[s * 0.15, 0.38, 0], [s * 0.22, 0.36, 0], [s * 0.15, 0.28, 0]], 0.012, 4, 2); teapot(g, 0, 0.6, 0, 0.5); });
      tray(g, 0, y, 0.35, 0.7, 0.4); for (let i = 0; i < 6; i++) cup(g, -0.22 + (i % 3) * 0.22, y + 0.01, 0.27 + Math.floor(i / 3) * 0.17, i);
      // tiered cake stand
      g.in(0.9, y, 0.35, 0, () => { M(g, 'silver'); g.rod([0, 0, 0], [0, 0.45, 0], 0.008, 0.008, 4); for (let k = 0; k < 3; k++) { const r = 0.17 - k * 0.04, yy = 0.04 + k * 0.16; plate(g, 0, yy, 0, r); for (let i = 0; i < 5 - k; i++) { const a = i * 1.3 + k; M(g, 'glaze', [[0.8, 0.6, 0.4], [0.8, 0.5, 0.55], [0.3, 0.15, 0.08]][k]); g.bcyl(Math.cos(a) * r * 0.55, yy + 0.012, Math.sin(a) * r * 0.55, 0.03, 0.035, 0.01, 8); } } g.c(1); });
      bottle(g, 0.52, y, 0.2, 5, REMEDY[1], 1.2); bottle(g, 1.32, y, 0.25, 5, REMEDY[0], 1.1);
    });
    R.sprite('steam', -0.9, 1.75, 0.35, 0.12, 0.6, { i: 0.12, a: 0.3, always: true });
    const c = cue(R, -0.9, 1.3, 0.5);
    R.use(-0.9, 1.3, 0.6, '倒杯茶 Pour a cup of tea', () => { c.sound('splash', 0.25); c.sound('clink', 0.5); c.puff([0.9, 0.9, 0.9], 6, 0.3); c.toast('一杯滚烫的浓茶。批了一晚上作业，正需要这个', 'A scalding cup of strong tea, just right after a night of marking'); }, { id: 'tea', r: 0.5 });
    R.breakable('civic_ewer', -0.5, 0.95, 0.45, 0, { s: 0.8 });
    // round tea table
    R.geo((g, q) => { rug(g, 0, 2.3, 2.8, 2.4, 0, 'rug'); sideTable(g, 0, 2.3, 0.55, 0.74); roundCloth(g, 0, 0.74, 2.3, 0.56, 0.3, 'linen', [0.8, 0.75, 0.65]); teapot(g, 0, 0.75, 2.3, 1); for (let i = 0; i < 3; i++) cup(g, Math.cos(i * 2.1) * 0.35, 0.75, 2.3 + Math.sin(i * 2.1) * 0.35, i); });
    R.post(0, 2.3, 0.55, 0.75);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.6, x = Math.sin(a) * 0.95, z = 2.3 + Math.cos(a) * 0.95; seat(R, ['civic_ch_balloon', 'civic_ch_shield', 'civic_ch_ladder'][i], x, z, a + PI, UPH[i + 3]); }
    hangLamp(R, 0, 2.7, 2.3, { mat: 'brass', top: NOOK + 0.25, light: 10, r: 7, s: 0.9 });
  },
  chess(R) {
    R.geo((g, q) => {
      rug(g, 0, 2.0, 3, 2.6, 0, 'rug4');
      tapestry(g, 'tap', 0, 1.2, 2.0, 2.6, 0.12);
      M(g, 'ebony'); g.bb(0, 0.7, 2.0, 0.7, 0.05, 0.7, 0.012); turned(g, 0, 0.05, 2.0, 0.63, 0.06, 3, 10); g.bcyl(0, 0, 2.0, 0.25, 0.06, 0.02, 12);
      artH(g, 'chess', -0.3, 1.7, 0.3, 2.3, 0.728);
      const s = (0.6 * 224 / 256) / 8;
      for (let i = 0; i < 18; i++) { const a = q.int(0, 7), b = i < 9 ? q.int(0, 3) : q.int(4, 7), x = (a - 3.5) * s, z = 2.0 + (b - 3.5) * s, hh = 0.05 + q() * 0.05; M(g, i < 9 ? 'marble' : 'marblek'); g.lathe([[0.02, 0], [0.02, 0.01], [0.009, 0.025], [0.008, hh * 0.7], [0.015, hh * 0.85], [0, hh]], { x, y: 0.728, z, seg: 6 }); }
      sideTable(g, 0.2, 2.75, 0.2, 0.55); goblet(g, 0.2, 0.55, 2.75, 'silver');
    });
    R.post(0, 2.0, 0.38, 0.75);
    seat(R, 'civic_ch_carolean', -0.75, 2.0, HP, UPH[0]); seat(R, 'civic_ch_curule', 0.75, 2.0, -HP + 0.15, UPH[4]);
    const c = cue(R, 0, 0.9, 2.0);
    R.use(0, 0.85, 2.0, '走一步棋 Make a move', () => { c.sound('knock', 0.5); c.burst('dust', [0.8, 0.8, 0.8], 0.4); c.toast('白皇后抡起椅子砸碎了黑骑士。棋子们嘟囔着爬回原位', 'The white queen clubs the black knight. The pieces grumble back into place'); }, { id: 'chess', r: 0.5 });
    stdLamp(R, -1.4, 0.7, 9, [1, 0.66, 0.4]);
    R.geo((g, q) => potted(g, 1.35, 0, 0.6, 1.5, q, { k: 1, pot: 'glaze', pc: [0.3, 0.4, 0.55] })); R.post(1.35, 0.6, 0.3, 0.8);
  },
};

// ------------------------------------------------------------------ entrance
function entrance(R, Sd) {
  const d = R.doors[0]; if (!d) return;
  R.onWall(d, () => {
    R.geo((g) => {
      // carved doorcase
      M(g, 'dark');
      for (const s of [-1, 1]) { pilaster(g, s * (d.w / 2 + 0.42), 0, 3.35, 0.3, 0.14, 'dark', { capMat: 'carve' }); }
      g.bmm(-d.w / 2 - 0.65, 3.35, 0, d.w / 2 + 0.65, 3.65, 0.2, 0.02); M(g, 'carve'); g.vrect(-d.w / 2 - 0.5, 3.4, d.w / 2 + 0.5, 3.6, 0.205);
      M(g, 'dark'); mouldBox(g, -d.w / 2 - 0.65, 0, d.w / 2 + 0.65, 0.2, 3.65, 'cornice', 0.12, 0.18, false); g.bx(-d.w / 2 - 0.65, 3.65, 0, d.w / 2 + 0.65, 3.83, 0.2, 'z');
      g.bx(-d.w / 2 - 0.3, d.h + 0.25, 0, d.w / 2 + 0.3, 3.35, 0.06, 'z');
      M(g, 'dark'); g.bb(0, 3.5, 0.22, 0.5, 0.5, 0.06, 0.015); art(g, 'crest', -0.2, 3.3, 0.2, 3.7, 0.255, 'art', 0.8);
      rug(g, 0, 2.6, 2.6, 4.4, 0, 'rug2');
    });
    for (const s of [-1, 1]) {
      const x = s * (d.w / 2 + 1.25), z = 0.85;
      R.at(x, 0, z, -s * 0.3, () => {
        R.solid(0, 0, 0.85, 0.85, 2.2);
        R.geo((g) => {
          M(g, 'sculpt'); g.blk(0, 0, 0, 0.9, 0.16, 0.9, 0.025, { skip: 'y' }); g.blk(0, 0.16, 0, 0.72, 0.62, 0.72, 0.02);
          for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * HP, () => { field(g, -0.26, 0.26, 0.26, 0.68, 0.36, 0.05, 0.025); });
          mouldBox(g, -0.36, -0.36, 0.36, 0.36, 0.76, 'cavetto', 0.1, 0.14); g.blk(0, 0.9, 0, 0.94, 0.1, 0.94, 0.02); g.bx(-0.36, 0.76, -0.36, 0.36, 0.9, 0.36, 'yY');
          put(g, memo('garg' + s, (g) => { M(g, 'sculpt'); gargoyle(g, s > 0); }), 0, 1.0, -0.05, 0, 1.1);
        });
        const eyes = [-1, 1].map((e) => { const sp = R.sprite('orb', e * GARG_EYE[0] * 1.1, 1.0 + GARG_EYE[1] * 1.1 - 0.04, GARG_EYE[2] * 1.1 - 0.03, 0.05, 0.05, { color: [1, 0.5, 0.15], i: 0.8, always: true }); sp.on = 0; return sp; });
        const st = R.state('garg' + s, { k: 0 }), c = cue(R, 0, 2, 0.4);
        const L = s < 0 ? [['“又是学生？教工休息室可不欢迎你。”石像鬼嘎嘎地说', '"Another student? Staff only," croaks the gargoyle'], ['“口令？哼，我们也忘了。”', '"Password? Hmph. We\'ve forgotten it too."']] : [['“擦擦鞋再进去！”另一只石像鬼嘟囔道', '"Wipe your feet!" grumbles the other gargoyle'], ['“他们又在里面开会，吵了一整晚。”', '"They\'re in a meeting again. Argued all night."']];
        R.use(0, 1.9, 0.4, '和石像鬼说话 Talk to the gargoyle', (cx, _, W) => { st.k = 4; st.n = (st.n || 0) + 1; for (const e of eyes) setSprite(W, e, 1); c.sound('stair_grind', 0.4); c.burst('dust', [0.6, 0.55, 0.5], 0.6); const l = L[st.n % 2]; c.say(l[0], l[1]); }, { id: 'garg' + s, r: 0.7 });
        R.update((dt, t, W) => { if (st.k > 0) { st.k -= dt; if (st.k <= 0) for (const e of eyes) setSprite(W, e, 0); } });
      });
    }
    light(R, 0, 3.6, 3.4, 10, 9);
  });
}

// ------------------------------------------------------------------ build
function build(R) {
  const Sd = sides(R);
  moveNodes(R, (n) => [CX - 3.75, clamp(n.z, -16, 16.5)]);
  architecture(R, Sd);
  for (const w of R.windows) {
    glaze(R, w, 'leaded', { fn: (g, I) => {
      const iw = I.w * 0.9, ih = I.h * 0.97, z = -I.depth + 0.08;
      M(g, 'sstone'); g.bb(0, ih / 2, z, 0.1, ih, 0.14, 0.02); g.bb(0, ih * 0.55, z, iw, 0.09, 0.14, 0.02);
      for (const s of [-1, 1]) artDisc(g, 'rose', s * iw / 4, ih * 0.72, -I.depth + 0.03, 0.24, 'art_glass2');
      M(g, 'dark'); g.archMould(I.pts, 'archivolt', 0.18, 0.1);
    } });
    winLight(R, w, { day: 24, r: 11, d: 1.4, moon: 12, mr: 11, shaft: 0.35, run: 5.5, gobo: [1.0, 4.6, 0.8], goboO: { a: 0.7, y: 0.022 } });
  }
  entrance(R, Sd);
  table(R);

  // side bays
  let v = 0;
  for (const [s, plan, S] of [[-1, WEST, Sd.w], [1, EAST, Sd.e]]) {
    for (let i = 0; i < 7; i++) {
      const kind = plan[i], zm = (POSTS[i] + POSTS[i + 1]) / 2;
      if (i > 0 && kind !== 'entry' && plan[i - 1] !== 'entry' && plan[i - 1] !== 'fire' && kind !== 'fire') partition(R, s, POSTS[i]);
      if (kind === 'entry') continue;
      if (kind === 'fire') {
        // chimney breast brought forward to the arcade
        const depth = (CX - AX) - R.x0 - 0.9;
        S.at(zm, () => {
          R.solid(0, depth / 2, 4.5, depth, 4);
          R.geo((g) => { M(g, 'swall2'); g.bx(-2.25, 0, 0, 2.25, NOOK + 0.25, depth, 'yYz'); for (const e of [-1, 1]) g.in(e * 2.25, 0, depth / 2, e * HP, () => { panelling(g, -depth / 2, depth / 2, 0, 2.7, { mat: 'dark', capProf: 'cornice' }); M(g, 'dark'); g.mould(-depth / 2, depth / 2, NOOK, 'cavetto', 0.15, 0.25); }); });
          R.at(0, 0, depth, 0, () => {
            R.geo((g) => { panelling(g, -2.25, 2.25, 0, 2.7, { mat: 'dark' }); M(g, 'swall2'); g.vrect(-2.25, 2.7, 2.25, NOOK + 0.3, 0.005); });
            const F = hearth(R, { w: 2.8, h: 1.6, d: 0.6, mat: 'sstone', frieze: 'scarve', breastMat: 'dark', top: BEAM - 0.3, inset: 0.25, light: 16, r: 12, out: 1.5, ly: 1.0, over: (g, bw, y, bd) => g.in(0, 0, bd, 0, () => { framed(g, 'still', 0, y + 1.15, 1.3, { f: 0.12 }); M(g, 'dark'); for (const e of [-1, 1]) g.bb(e * (bw - 0.1), y + 1.2, 0.05, 0.16, 2.4, 0.1, 0.015); }) });
            dressMantel(R, F, 1);
          });
        });
        continue;
      }
      if (kind === 'wardrobe') {
        S.at(zm, () => {
          R.at(0, 0, 0.6, 0, () => wardrobe(R));
          R.at(0, 0, 0, 0, () => {
            R.geo((g, q) => {
              rug(g, 0, 2.6, 2.8, 1.8, 0, 'rug2', 0, 0.8);
              // peg rail with spare cloaks on the chimney side
              g.in(2.2, 0, 1.9, -HP, () => { M(g, 'dark2'); g.bb(0, 1.85, 0.07, 1.8, 0.14, 0.04, 0.01); M(g, 'brass'); for (const x of [-0.65, -0.2, 0.25, 0.7]) g.rod([x, 1.85, 0.08], [x, 1.9, 0.2], 0.012, 0.012, 5); hangingRobe(g, -0.65, 1.9, 0.1, [0.05, 0.05, 0.06], 1.3); hangingRobe(g, -0.15, 1.9, 0.12, [0.07, 0.12, 0.09], 1.25); hangingRobe(g, 0.7, 1.9, 0.1, [0.16, 0.1, 0.07], 1.15); });
              // hat boxes and a travelling trunk
              g.in(-1.4, 0, 0.5, 0.15, () => { M(g, 'leather', [0.25, 0.14, 0.08]); g.bmm(-0.4, 0, -0.25, 0.4, 0.45, 0.25, 0.03); g.c(1); M(g, 'brass'); for (const x of [-0.25, 0.25]) g.bx(x - 0.02, 0, -0.255, x + 0.02, 0.455, 0.255); g.bb(0, 0.36, 0.26, 0.06, 0.08, 0.02, 0.005); M(g, 'wool', [0.3, 0.25, 0.2]); g.bcyl(-0.1, 0.45, 0, 0.2, 0.22, 0.01, 16); M(g, 'wool', [0.2, 0.08, 0.08]); g.bcyl(-0.08, 0.67, 0.02, 0.15, 0.16, 0.01, 16); g.c(1); });
              g.in(1.5, 0, 0.45, 0, () => { M(g, 'brass', 0.7); g.lathe([[0.13, 0], [0.14, 0.5], [0.15, 0.52], [0.12, 0.52], [0.12, 0.4]], { seg: 12 }); for (let k = 0; k < 3; k++) { const a = k * 2.1; M(g, 'wool', [[0.05, 0.05, 0.06], [0.15, 0.05, 0.05], [0.06, 0.1, 0.08]][k]); g.rod([Math.cos(a) * 0.04, 0.4, Math.sin(a) * 0.04], [Math.cos(a) * 0.12, 0.95, Math.sin(a) * 0.12], 0.015, 0.04, 6); } g.c(1); });
              // scuffs where it has shuffled
              R.fx.stain(0, 0.005, 1.7, 0.9, 0.4, [0.1, 0.08, 0.06]);
            });
            R.solid(-1.4, 0.5, 0.8, 0.5, 0.5, 0.15);
            seat(R, 'civic_ch_wainscot', -1.35, 2.3, 2.3, UPH[6]);
          });
          hangLamp(R, 0.9, 3.2, 3.0, { mat: 'brass', top: NOOK + 0.25, light: 8, r: 7, s: 0.8 });
        });
        continue;
      }
      const win = kind === 'window' ? R.windows.find((w) => Math.abs(w.z - zm) < 1) : null;
      S.at(win ? win.z : zm, () => NOOKS[kind === 'window' && !win ? 'nook' : kind](R, v++ % 2, win));
    }
  }
  // sconces on alternate posts
  POSTS.forEach((z, i) => { for (const s of [-1, 1]) R.at(CX + s * (AX - 0.15), 0, z, -s * HP, () => wallSconce(R, 0, 2.5, 0, { n: 2, light: (i + (s > 0 ? 1 : 0)) % 3 === 0 ? 6 : 0, r: 7, use: i === 1 && s < 0, glow: 0, out: 1.1 })); });

  // ---- south end: the great hearth
  Sd.s.at(CX, () => {
    const F = hearth(R, { w: 3.6, h: 1.8, d: 0.8, mat: 'sstone', frieze: 'scarve', breastMat: 'dark2', top: CEIL, inset: 0.2, bd: 0.55, light: 20, r: 14, out: 1.6, ly: 1.0, over: overmantel('land1', 2.2) });
    dressMantel(R, F, 0);
    fireside(R, F, 0, { z: 3.9, sofa: true });
    for (const s of [-1, 1]) {
      R.solid(s * 3.75, 0.25, 2.2, 0.5, 3.4);
      R.geo((g, q) => { bookcase(g, s * 3.75 - 1.1, s * 3.75 + 1.1, 3.3, { mat: 'dark', base: 0.85, R: q, texAbove: 2.2, glazed: false }); g.in(s * 3.75, 3.47, 0.2, 0, () => bust(g, s > 0 ? 1 : 0)); });
    }
  });
  // ---- north end: second hearth, notices and the longcase
  Sd.n.at(CX, () => {
    const F = hearth(R, { w: 3.0, h: 1.65, d: 0.7, mat: 'dark2', frieze: 'carve', breastMat: 'swall2', top: CEIL, inset: 0.2, bd: 0.5, light: 18, r: 13, out: 1.4, ly: 1.0, over: overmantel('land2', 1.9) });
    dressMantel(R, F, 2);
    fireside(R, F, 2, { z: 3.6 });
    R.geo((g, q) => {
      g.in(-3.6, 0, 0, 0, () => { bookcase(g, -1.1, 1.1, 0.95, { mat: 'walnut', d: 0.45, base: 0.95, drawers: 3 }); framed(g, 'notice', 0, 2.0, 1.7, { z: 0.05, frame: 'walnut', f: 0.08, tint: 0.7 }); bookStack(g, -0.7, 0.95, 0.3, 4, q); for (let i = 0; i < 5; i++) scrollRoll(g, 0.3 + (i % 3) * 0.07, 0.95 + (i > 2 ? 0.05 : 0), 0.3, HP + (i - 2) * 0.05); flowers(g, 0.85, 0.95, 0.3, q, { s: 1.3 }); });
      g.in(3.0, 0, 0.06, 0, () => longcase(g, 'mahog', { noPend: true }));
      tapestry(g, 'tap', 4.25, 1.3, 1.3, 2.4, 0.12);
    });
    R.solid(-3.6, 0.3, 2.2, 0.56, 0.95); R.solid(3.0, 0.2, 0.56, 0.36, 2.3);
    R.mover(3.0, 1.5, 0.2, 0, (g) => { M(g, 'brass'); g.rod([0, 0, 0], [0, -0.5, 0], 0.006, 0.006, 4, false); latheZ(g, 0, -0.52, -0.01, [[0, 0], [0.07, 0.005], [0.06, 0.02], [0, 0.025]], { seg: 14 }); }, (t) => ({ rz: Math.sin(t * PI) * 0.12 }), { key: 'civic_pend' });
    candles(R, -3.6, 0.95, 0.4, { light: false }); light(R, -3.6, 1.9, 1.4, 5, 6);
  });
  // spare mismatched chairs waiting along the hall
  const r = R.sub('spare');
  [[CX + 4.6, 12.6, -HP + 0.2], [CX + 4.4, -16.6, -2.2], [CX - 4.4, -17.2, 2.4]].forEach(([x, z, yaw], i) => { seat(R, CHAIR_NAMES[(i * 5 + 3) % 12], x, z, yaw, r.pick(UPH)); R.shadow(x, z, 0.5, 0.5, 0.35, yaw); });
  R.geo((g, q) => { sideTable(g, CX + 4.6, 11.6, 0.28, 0.65); bookStack(g, CX + 4.6, 0.65, 11.6, 4, q); potted(g, CX + 4.7, 0, -15.2, 1.4, q, { k: 0, pot: 'glaze', pc: [0.3, 0.36, 0.45] }); });
  R.post(CX + 4.6, 11.6, 0.28, 0.65); R.post(CX + 4.7, -15.2, 0.3, 0.8);
  // end bays of the aisles
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const S = e < 0 ? Sd.n : Sd.s, x = s < 0 ? (R.x0 + CX - AX) / 2 : (R.x1 + CX + AX) / 2;
    S.at(x, () => { R.solid(0, 0.25, 2.6, 0.5, 3); R.geo((g, q) => bookcase(g, -1.3, 1.3, 3.0, { mat: 'dark', base: 0.8, R: q, fill: 'tex', glazed: e > 0, gothic: true })); });
  }
  for (const [x, z] of [[CX - 3.6, -11], [CX + 3.4, 11.5], [CX + 3.5, -10], [CX - 3.6, 12]]) R.spawn(x, z, R.face(x, z, CX, 1));
  corona(R, CX, 3.6, -12.5, { r: 0.8, n: 10, light: 11, range: 10, top: CEIL - 0.3 });
  corona(R, CX, 3.7, 13.5, { r: 0.8, n: 10, light: 10, range: 10, top: CEIL - 0.3 });

  R.view([CX + 3.0, 1.85, -12.2], [CX - 1.2, 1.4, 3], 66);
  R.view([CX - 3.4, 1.9, 12.6], [CX + 1.2, 1.4, -2], 68);
  R.view([CX - 2.6, 1.75, -10.6], [R.x0, 1.7, -12.2], 66);
}
function bust(g, v) { M(g, v ? 'brass' : 'pewter', 0.8); g.lathe([[0.12, 0], [0.12, 0.04], [0.06, 0.08], [0.05, 0.14], [0.16, 0.26], [0.18, 0.36], [0.12, 0.46], [0.14, 0.5], [0.06, 0.56], [0.03, 0.6], [0, 0.66]], { seg: 14, crease: 60 }); for (const s of [-1, 1]) pipe(g, [[s * 0.12, 0.46, 0], [s * 0.24, 0.48, 0], [s * 0.24, 0.38, 0], [s * 0.17, 0.32, 0]], 0.015, 5, 2); g.c(1); }

export const staffDef = {
  style: { wall: mat('swall'), trim: mat('sstone'), surround: mat('dark'), reveal: mat('dark2'), floor: mat('sfloor'), ceiling: 'custom', ceilAt: (x) => (Math.abs(x - CX) < AX ? CEIL - 0.3 : NOOK), dado: null, cornice: false, plinth: false, noTracery: true, plainWindows: true, winShape: 'round', winDepth: 0.5, tint: [1, 1, 1] },
  look: { min: 0.8, bounce: [0.036, 0.024, 0.016], day: 0.16, sun: 0, base: [0.005, 0.005, 0.008], grime: 0.4, haze: 0.005, topFall: 0.4 },
  reroute: true, fixtures: false, build,
};
