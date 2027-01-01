// Great Hall architecture: piers, arcades, galleries, reveals and the vault that dissolves into the sky.
import { Kit, PROF, TURN, opening, foil, wallM, lerp, clamp, saturate, smoothstep, PI, TAU, rng } from '../kit.js';
import { holePoly, shiftP, tracery, circleCW, cusps, capital, columnBase, corbel, blindArcade, doorOutline } from '../arch.js';
import { HX, HZ, TOP, BAYS, PIERS, GAL, SPRING, FIRES, BACKWALL } from './hall_layout.js';
import { Fader, splitPut, MODE } from './hall_fade.js';
import { buildVault } from './hall_vault.js';

const ST = 'h_stone', TR = 'h_trim', DK = 'h_dark', SH = 'h_shaft', CV = 'h_carved';

export function defineHallMats(M) {
  if (M.ids.has(ST)) return;
  M.define(ST, 'ashlar', 6.4, '#857c6e', '#6c6458', 0.86, { mac: 0.28, bump: 0.9 });
  M.define(TR, 'trim', 3.0, '#958b7a', '#80776a', 0.76, { mac: 0.18, wear: 0.7 });
  M.define(DK, 'ashlar', 5.0, '#625b52', '#514b44', 0.9, { mac: 0.25 });
  M.define(SH, 'marble', 3.0, '#46423d', '#6a645b', 0.36, { mac: 0.1 });
  M.define(CV, 'carved', 1.6, '#908676', '#7c7365', 0.8, { mac: 0.12 });
  M.define('h_boss', 'metal', 0.8, [0.6, 0.45, 0.22], [0.3, 0.22, 0.12], 0.45, { mode: 'metal', x: 0.7 });
  M.define('h_rib2', 'trim', 2.4, '#7e766a', '#6a6358', 0.8, { mac: 0.18 });
  M.define('h_rib', 'trim', 3.0, '#8a8172', '#766e62', 0.78, { mac: 0.18, wear: 0.7 });
  M.define('h_floor', 'flag', 7.0, '#5e5952', '#47433e', 0.62, { mac: 0.3, rv: 0.6, bump: 0.6 });
  M.define('h_inlay', 'trim', 3.0, '#36322e', '#403b36', 0.45, { mac: 0.15 });
  M.define('h_inlay2', 'trim', 3.0, '#6e665b', '#5e574e', 0.45, { mac: 0.15 });
}

// ---------------------------------------------------------------- helpers
/** Concentric pointed opening: shares arc centres with an inner opening of width w0 and rise r0, grown by e. */
export function conc(w0, spring, r0, e, y0 = 0, n = 10) {
  const hw = w0 / 2, R = Math.max(hw, (hw * hw + r0 * r0) / w0), c = R - hw;
  const R2 = R + e, hw2 = hw + e, apex = PI - Math.acos(clamp(c / R2, -1, 1));
  const L = [];
  for (let i = 0; i <= n; i++) { const a = PI + ((apex - PI) * i) / n; L.push([c + Math.cos(a) * R2, spring + Math.sin(a) * R2]); }
  L[n][0] = 0;
  const head = [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  return y0 < spring - 1e-3 ? [[-hw2, y0], ...head, [hw2, y0]] : head;
}
const winRise = (shape, w, h) => { const R = w * (shape === 'lancet' ? 1.5 : 1.0), c = R - w / 2; return Math.min(Math.sqrt(R * R - c * c), Math.max(w / 2, h * (shape === 'lancet' ? 0.6 : 0.55))); };
const drop = (pts) => pts.map(([x, y]) => [x, y < 1e-3 ? -0.01 : y]);

/** Deep multi-order Gothic moulding. w = total width outward, d = depth from the inner order (z=-d) to the face (z=0). */
function orders(w, d, n = 3, lip = 0.12) {
  const P = [[0, -d - 0.05]];
  for (let i = 0; i < n; i++) {
    const x0 = (w * i) / n, x1 = (w * (i + 1)) / n, z0 = -d + (d * i) / n, z1 = -d + (d * (i + 1)) / n, s = x1 - x0, t = z1 - z0;
    P.push([x0, z0 + t * 0.35], [x0 + s * 0.12, z0 + t * 0.62], [x0 + s * 0.32, z0 + t * 0.72], [x0 + s * 0.5, z0 + t * 0.62], [x0 + s * 0.55, z0 + t * 0.45], [x0 + s * 0.72, z0 + t * 0.5], [x0 + s * 0.8, z0 + t * 0.85], [x1, z1]);
  }
  P.push([w + lip * 0.3, lip], [w + lip * 1.2, lip * 1.1], [w + lip * 1.6, lip * 0.5], [w + lip * 1.7, -0.02]);
  return P;
}
export function orderMould(k, out, w, d, z, n = 3, o = {}) {
  const P = orders(w, d, n, o.lip ?? 0.12);
  k.mould(out, P, z, { inside: [w * 1.2 + 0.5, -d - 0.5], crease: 50, colPen: (i, p) => k.occ(lerp(0.55, 1, saturate(1 + p[1] / d))), ...o });
  k.pen();
}
const obar = (k, pts, w, d, z = 0, o = {}) => k.mould(pts, PROF.bar2(w, d), z, { closed: true, inside: [0, 0], ...o });

export function shaft(k, x, z, r, y0, y1, seg = 10, step = 0) {
  const n = step ? Math.max(1, Math.ceil((y1 - y0) / step)) : 1, P = [];
  for (let i = 0; i <= n; i++) P.push([r, ((y1 - y0) * i) / n]);
  k.lathe2(x, y0, z, P, { seg, crease: 60 });
}
function ring(k, x, y, z, r, seg = 10) { k.lathe2(x, y, z, [[r, -0.12], [r * 1.25, -0.06], [r * 1.3, 0], [r * 1.25, 0.06], [r, 0.12]], { seg, crease: 70 }); }

/** Foliage-carved corbel: a cluster of lobes under a moulded abacus. Frame: +z out of wall, top at y=0. */
export function carvedCorbel(k, s = 1, seed = 1) {
  const R = rng(seed);
  k.lathe2(0, -1.5 * s, 0, [[0.05, 0], [0.16, 0.15], [0.2, 0.3], [0.3, 0.55], [0.42, 0.9], [0.5, 1.1], [0.56, 1.15], [0.56, 1.22], [0.52, 1.26], [0.62, 1.34], [0.64, 1.5], [0, 1.5]].map(([r, y]) => [r * s, y * s]), { seg: 10, arc: PI, phase: 0, crease: 45 });
  for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5 + row * 0.3) / 5.3) * PI, r = (0.26 + row * 0.14) * s, y = (-1.05 + row * 0.42) * s;
    k.blob(Math.cos(a) * r, y, Math.sin(a) * r, 0.13 * s, 0.2 * s, 0.13 * s, 0.3, R() * 9, 6);
  }
  k.blob(0, -1.5 * s, 0.06 * s, 0.12 * s, 0.14 * s, 0.12 * s, 0.3, seed, 6);
}

/** Pierced parapet along x. */
function parapet(k, x0, x1, y, z, h = 1.0) {
  const L = x1 - x0, n = Math.max(1, Math.round(L / 0.85)), p = L / n;
  k.rb((x0 + x1) / 2, y + 0.08, z, L, 0.16, 0.26, 0.03);
  k.rb((x0 + x1) / 2, y + h - 0.07, z, L, 0.14, 0.3, 0.04);
  for (let i = 0; i <= n; i++) k.bx(x0 + i * p, y + h / 2, z, 0.09, h - 0.2, 0.16, 'yY');
  for (let i = 0; i < n; i++) {
    const cx = x0 + p * (i + 0.5), cy = y + h / 2, r = Math.min(p, h - 0.28) * 0.46;
    obar(k, foil(cx, cy, r, 4, 0.3, 4, PI / 4), 0.07, 0.14, z, { loop: true });
  }
}
/** Horizontal moulding along x; prof [up, out]. */
export function course(k, x0, x1, y, prof, z = 0, inside) {
  let my = 0; for (const q of prof) my = Math.max(my, q[0]);
  return k.sweep(prof, [[x1, y, z], [x0, y, z]], { ref: [0, 0, 1], inside: inside || [my * 0.5, -0.2] });
}
const mul = (M, x, y, z) => { const o = M.slice(); o[12] = M[12] + M[0] * x + M[4] * y + M[8] * z; o[13] = M[13] + M[1] * x + M[5] * y + M[9] * z; o[14] = M[14] + M[2] * x + M[6] * y + M[10] * z; return o; };

const FACE = 1.2;   // front plane of the arcade wall
const SPLIT = 21;   // above this, masonry is drawn by the dissolving pass
const AW = 4.5, ASILL = 6, ARISE = winRise('gothic', 4.5, 16), ASPR = ASILL + 16 - ARISE;
const GROW = 0.75;
const CL = { w: 2.2, h: 5, sill: 28.5, rise: winRise('lancet', 2.2, 5) };
CL.spr = CL.sill + CL.h - CL.rise;

// ---------------------------------------------------------------- main
export function buildHallArch(room, W, lay, fade) {
  defineHallMats(W.mats);
  const k = room.k, F = new Fader(room);
  const out = { perches: [], bannerHooks: [], torches: [], niches: [] };
  const cache = new Map();
  const tpl = (name, fn) => { let t = cache.get(name); if (!t) { t = new Kit(8192); t.R = rng(name); fn(t); cache.set(name, t); } return t; };

  buildFloor(k);
  room.floorCol();

  const wins = room.windows;
  const door = (room.doorways || []).find((d) => d.id === 'great_hall_doors');
  const back = (room.doorways || []).find((d) => d.id === 'door_657');

  // ================= long walls =================
  for (const side of [-1, 1]) {
    const M = wallM([side * HX, 0, 0], -side, 0);
    const U = (z) => (side < 0 ? -z : z);
    const toRoom = (u, y, d) => [side * (HX - d), y, side < 0 ? -u : u];
    const yawIn = side < 0 ? PI / 2 : -PI / 2;
    const mine = wins.filter((w) => Math.sign(w.n[0]) === side && Math.abs(w.n[0]) > 0.5);

    for (const z of BAYS) {
      const u = U(z), Mb = mul(M, u, 0, 0);
      const win = mine.find((w) => Math.abs(w.inner[2] - z) < 1 && w.sill < 20);
      const cl = mine.find((w) => Math.abs(w.inner[2] - z) < 1 && w.sill > 20);
      const fire = FIRES.some(([s, fz]) => s === side && fz === z);
      const isDoor = door && Math.sign(door.l[0]) === side && Math.abs(door.l[2] - z) < 4;
      F.use(0);
      if (isDoor) {
        const T = tpl('doorbay', (t) => doorBay(t, door, U(door.l[2]) - u));
        splitPut(k, F, Mb, T, SPLIT, { mode: MODE.wall });
      } else {
        const kind = win ? 'win' : 'blind';
        splitPut(k, F, Mb, tpl('bay_' + kind, (t) => upperBay(t, win)), SPLIT, { mode: MODE.wall });
        const lk = fire ? 'fire' : z > 30 ? 'plain' : 'arc';
        k.tm(Mb, () => k.put(tpl('low_' + lk, (t) => lowerBay(t, lk))));
        if (!win) out.bannerHooks.push({ p: toRoom(u, 19.5, 0.8), yaw: yawIn, w: 3.0, h: 9, side, z });
        if (lk === 'arc') for (const i of [-1, 0, 1]) out.niches.push({ p: toRoom(u + i * 2.35, 0.5, 0.42), yaw: yawIn, side, z, i });
      }
      // upper masonry and clerestory
      F.add(Mb, { mode: MODE.wall }, (f) => f.put(tpl(cl ? 'cler_r' : 'cler_f', (t) => clerestory(t, !!cl))));
      if (cl) { F.keep(side < 0 ? 0 : 1, z, CL.sill, CL.w / 2, CL.spr, CL.rise, 0.8, 4.2); out.perches.push({ p: toRoom(u, CL.sill - 0.13, 0.5), yaw: yawIn }); }
    }
    // end strips
    for (const s of [-1, 1]) {
      const a = Math.min(s * 40.5, s * HZ), b = Math.max(s * 40.5, s * HZ);
      k.tm(M, () => { k.m(ST); k.wall(a, 0, b, SPLIT, [], { z: 0.6, step: 2 }); k.m(TR); course(k, a, b, GAL - 0.5, PROF.cornice(1.3), 0.6); });
      F.use(0); F.add(M, { mode: MODE.wall }, (f) => { f.m(ST); f.wall(a, SPLIT, b, TOP, [], { z: 0.6 }); });
    }
    for (const z of PIERS) {
      const end = Math.abs(z) > 40, Mb = mul(M, U(z), 0, 0);
      F.use(0);
      // piers on the clerestory side run on up into the dissolve
      splitPut(k, F, Mb, tpl((end ? 'pier_end' : 'pier') + (side < 0 ? 'w' : ''), (t) => pier(t, end, side < 0 ? TOP - 0.5 : 34)), SPLIT, { mode: MODE.wall, bias: 2.5 });
      const [x, , zz] = toRoom(U(z), 0, 0.8);
      if (!end) { room.col(x, 0, zz, 1.6, 6, 2.0); out.torches.push({ p: toRoom(U(z), 3.0, 1.78), yaw: yawIn, side, z }); }
    }
    const xw = side * (HX - 0.3);
    if (door && Math.sign(door.l[0]) === side) { room.colWall(xw, -HZ, xw, door.l[2] - 2.6, 0, 8, 1.2); room.colWall(xw, door.l[2] + 2.6, xw, HZ, 0, 8, 1.2); }
    else room.colWall(xw, -HZ, xw, HZ, 0, 8, 1.2);
    for (const z of BAYS) if (z < 30 && !FIRES.some(([s, fz]) => s === side && fz === z) && !(door && Math.sign(door.l[0]) === side && Math.abs(door.l[2] - z) < 4)) room.col(side * (HX - 1.0), 0, z, 0.6, 0.5, 7.2);
  }

  buildVault(F);
  southWall(room, k, F, wins.find((w) => w.id === 'w_hall_south'), back, out, tpl);
  northWall(room, k, F, wins.filter((w) => w.n[1] < -0.5), out, tpl);
  buildSky(room, wins);
  buildGlazeShade(room, W, wins);
  out.keepers = F.finish(W, fade);
  return out;
}

// ---------------------------------------------------------------- floor
function buildFloor(k) {
  k.m('h_floor');
  k.gridXZ(-HX - 0.3, -HZ - 0.3, HX + 0.3, HZ + 0.3, 0, 16, 44, (x, z) => {
    const e = Math.min(HX - 1 - Math.abs(x), HZ - 1 - Math.abs(z));
    k.occ(lerp(0.55, 1, smoothstep(0, 3, e)));
    k.dirt(0.25 * (1 - smoothstep(0, 2.5, e)));
  });
  k.pen();
  const y = 0.006;
  k.m('h_inlay');
  for (const x of [-12.4, 12.4]) k.rectXZ(x - 0.15, -35.5, x + 0.15, 29.6, y);
  for (const z of [-35.5, 29.6]) k.rectXZ(-12.55, z - 0.15, 12.55, z + 0.15, y);
  for (const z of PIERS) if (Math.abs(z) < 30) for (const s of [-1, 1]) k.rectXZ(Math.min(s * 10.6, s * 12.25), z - 0.1, Math.max(s * 10.6, s * 12.25), z + 0.1, y);
  const cz = -38.9;
  k.disc(0, y, cz, 2.9, 48, 1, 2.65); k.disc(0, y, cz, 2.1, 48, 1, 2.0);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, L = i % 4 === 0 ? 2.65 : i % 2 === 0 ? 2.0 : 1.3, w = i % 2 ? 0.16 : 0.26;
    const P = (r, o) => [Math.cos(a) * r - Math.sin(a) * o, y + 0.002, cz + Math.sin(a) * r + Math.cos(a) * o];
    k.m('h_inlay'); k.face(P(0, 0), P(0.6, w), P(L, 0), null, [0, 1, 0]);
    k.m('h_inlay2'); k.face(P(0, 0), P(0.6, -w), P(L, 0), null, [0, 1, 0]);
  }
}

// ---------------------------------------------------------------- bays
function lowerBay(k, kind) {
  const hw = 4.5, D = 0.7, top = GAL - 0.3;
  const G = 1.75;
  if (kind === 'arc' || kind === 'plain') {
    const holes = [], outs = [];
    for (let i = -1; i <= 1; i++) { const o = shiftP(opening(1.9, 3.9, 'rise', 1.5, 7), i * 2.35, 0.45); outs.push(o); holes.push({ pts: o }); }
    k.m(ST); k.wall(-hw, 0, hw, top, holes, { z: D, step: 1.5, pen: (x, y) => k.occ(lerp(0.7, 1, smoothstep(0, 1.5, y)) * lerp(1, 0.7, smoothstep(top - 1.4, top, y))) });
    for (const o of outs) {
      k.m(TR, 0.9); k.reveal(o, D, o, 0.15, { closed: true, aoA: 0.85, aoB: 0.5 });
      k.m(DK); k.occ(0.6); k.poly(o, 0.15); k.pen();
      k.m(TR); k.archMould(o, PROF.archSimple(0.9), D);
      const cx = (o[0][0] + o[o.length - 1][0]) / 2;
      cusps(k, cx, 0.45 + 2.4, 1.9, 1.5, 0.09, 0.12, 0.4);
    }
    k.m(TR);
    for (const x of [-1.175, 1.175]) { shaft(k, x, D + 0.12, 0.1, 0.45, 2.85, 8); columnBase(k, x, 0.45, D + 0.12, 0.1, { seg: 8 }); capital(k, x, 2.75, D + 0.12, 0.1, 0.25, { seg: 8, leaves: false }); }
    if (kind === 'arc') { k.rb(0, 0.22, D + 0.25, 7.2, 0.44, 0.55, 0.04); k.rb(0, 0.46, D + 0.28, 7.3, 0.08, 0.62, 0.03); }
    else course(k, -hw, hw, 0, PROF.plinth(1), D);
  } else {
    k.m(ST); k.wall(-hw, 0, hw, top, [{ pts: [[-2.4, -0.01], [-2.4, 3.6], [2.4, 3.6], [2.4, -0.01]] }], { z: 0.5, step: 1.5 });
  }
  // corbel table carrying the gallery
  k.m(TR);
  for (let i = 0; i < 8; i++) {
    const x = -3.5 + i;
    if (kind === 'fire' && Math.abs(x) < 3.4) continue;
    k.tf(x, GAL - 0.3, D, 0, () => {
      corbel(k, 0.42, 0.8, G - D - 0.1, { n: 3, boss: false });
      if (i % 2) k.blob(0, -0.42, 0.62, 0.15, 0.17, 0.13, 0.35, i * 3, 7);
    });
  }
  course(k, -hw, hw, GAL - 0.36, [[0, -1.3], [0.04, -0.1], [0.12, 0.02], [0.2, 0.0], [0.26, 0.08], [0.36, 0.08], [0.36, -G]], G, [0.18, -0.6]);
  k.m(ST, 0.8); k.rectXZ(-hw, 0, hw, G, GAL + 0.002);
  k.m(TR); parapet(k, -3.6, 3.6, GAL, G - 0.14, 1.0);
}

function upperBay(k, win) {
  const hw = 4.5, y0 = GAL, yTop = 25;
  const w = win ? win.width : AW, h = win ? win.height : 16, sill = win ? win.sill : ASILL;
  const rise = winRise('gothic', w, h), spr = sill + h - rise;
  const inner = conc(w, spr, rise, win ? -0.02 : 0, sill + (win ? 0.01 : 0), 10);
  const mid = conc(w, spr, rise, GROW * 0.55, sill - 0.3, 10);
  const outer = conc(w, spr, rise, GROW + 0.75, y0, 10);
  k.m(ST);
  const hole = { pts: outer.map(([x, y]) => [x, y <= y0 + 1e-3 ? y - 0.01 : y]) };
  k.wall(-hw, y0, hw, SPLIT, [hole], { z: FACE, step: 1.5, vstep: 3 });
  k.wall(-hw, SPLIT, hw, yTop, [hole], { z: FACE, step: 1.5, vstep: 3 });
  k.m(TR);
  for (const s of [-1, 1]) {
    const cx = s * 2.75, cy = 22.9;
    k.tbar(circleCW(cx, cy, 0.62, 20), 0.12, 0.12, FACE, { loop: true });
    k.tbar(foil(cx, cy, 0.55, 3, 0.35, 6, PI / 2), 0.08, 0.1, FACE, { loop: true });
  }
  const ord = conc(w, spr, rise, GROW * 0.55, y0, 10);
  orderMould(k, ord, 0.75 + GROW * 0.45, 0.75, FACE, 3, { lip: 0.14 });
  const hood = conc(w, spr, rise, GROW + 1.0, spr - 0.4, 10);
  k.archMould(hood, [[0, 0], [0.02, 0.22], [0.12, 0.3], [0.24, 0.26], [0.28, 0]], FACE);
  for (const s of [-1, 1]) k.blob(s * (w / 2 + GROW + 1.12), spr - 0.55, FACE + 0.15, 0.24, 0.3, 0.2, 0.3, s * 3 + 5, 8);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + GROW * 0.55 + 0.42), z = FACE - 0.28;
    k.m(SH); shaft(k, x, z, 0.11, y0 + 0.3, spr - 0.4, 8);
    k.m(TR); columnBase(k, x, y0, z, 0.11, { seg: 8, h: 0.3 }); capital(k, x, spr - 0.45, z, 0.12, 0.45, { seg: 8, leaves: 5 });
    for (const y of [9.5, 13.5]) ring(k, x, y, z, 0.12, 8);
  }
  const zb = FACE - 0.75;
  if (win) {
    const reach = -(win.depth - 1.05);
    k.m(TR, 0.95);
    k.reveal(mid, zb, inner, -0.3, { closed: true, aoA: 0.95, aoB: 0.9 });
    k.reveal(inner, -0.3, inner, reach, { closed: true, aoA: 0.9, aoB: 0.85 });
    k.m(ST); k.rectXY(-w / 2 - 0.5, y0, w / 2 + 0.5, sill - 0.3, zb);
    k.m(TR); k.archMould(inner, PROF.roll(1.2), -0.3);
  } else {
    const zb2 = 0.05;
    k.m(TR, 0.9); k.reveal(mid, zb, inner, zb2, { closed: true, aoA: 0.8, aoB: 0.6 });
    k.m(DK); k.occ(0.7); k.poly(inner, zb2); k.pen();
    k.m(ST); k.rectXY(-w / 2 - 0.5, y0, w / 2 + 0.5, sill - 0.3, zb);
    k.m(TR, 0.95);
    k.tf(0, sill, 0, 0, () => tracery(k, w, h, { lights: 4, rise, bar: 0.16, depth: 0.22, z: zb2, transoms: [4.2, 8.4], n: 7 }));
  }
}

function doorBay(k, door, du) {
  const hw = 4.5;
  const rise = Math.min(door.w * 0.75, door.h * 0.5), spr = door.h - rise;
  const outer = shiftP(conc(door.w, spr, rise, 1.1, 0, 10), du, 0);
  const D = 1.0;
  const w = 4.0, sill = 11.6, h = 10.4, r2 = winRise('gothic', w, h), s2 = sill + h - r2;
  const up = conc(w, s2, r2, 0, sill, 10), upO = conc(w, s2, r2, 0.8, sill, 10);
  k.m(ST);
  const holes = [{ pts: drop(outer) }, { pts: upO }];
  k.wall(-hw, 0, hw, SPLIT, holes, { z: D, step: 1.5, vstep: 3 });
  k.wall(-hw, SPLIT, hw, 25, holes, { z: D, step: 1.5, vstep: 3 });
  // close the step to neighbouring bays
  for (const s of [-1, 1]) k.rectZY(D, GAL - 0.4, FACE, 25, s * hw, -s);
  k.m(TR);
  k.tf(du, 0, 0, 0, () => {
    orderMould(k, conc(door.w, spr, rise, 0, 0, 10), 1.1, 1.0, D, 4, { lip: 0.16 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = s * (door.w / 2 + 0.2 + i * 0.3), z = D - 0.72 + i * 0.27;
      k.m(SH); shaft(k, x, z, 0.09, 0.4, spr - 0.3, 8); k.m(TR);
      columnBase(k, x, 0, z, 0.1, { seg: 8, h: 0.4 }); capital(k, x, spr - 0.35, z, 0.1, 0.38, { seg: 8, leaves: 4 });
    }
    const g = door.w / 2 + 1.3;
    for (const s of [-1, 1]) {
      const path = [[s * g, spr + 1.2], [0, door.h + 3.4]];
      k.mould(s < 0 ? path : path.slice().reverse(), [[-0.2, 0], [-0.2, 0.25], [0, 0.4], [0.2, 0.25], [0.2, 0]], D, { inside: [0, 0.1] });
      for (let i = 1; i < 7; i++) { const t = i / 7; k.blob(s * g * (1 - t), lerp(spr + 1.2, door.h + 3.4, t) + 0.3, D + 0.25, 0.16, 0.2, 0.14, 0.3, i, 6); }
    }
    k.turn(0, door.h + 3.3, D + 0.2, 0.2, 0.9, TURN.finial, 8);
    k.tbar(circleCW(0, door.h + 1.85, 0.5, 20), 0.1, 0.15, D, { loop: true });
    k.tbar(foil(0, door.h + 1.85, 0.44, 4, 0.35, 5), 0.07, 0.12, D, { loop: true });
  });
  orderMould(k, up, 0.8, 0.8, D, 2);
  k.m(DK); k.occ(0.7); k.poly(up, D - 0.8); k.pen();
  k.m(TR); k.tf(0, sill, 0, 0, () => tracery(k, w, h, { lights: 4, rise: r2, bar: 0.15, depth: 0.2, z: D - 0.8, transoms: [3.6] }));
  k.rb(0, sill - 0.1, D - 0.3, w + 1.8, 0.25, 1.0, 0.05);
}

function pier(k, end, top = 34) {
  const core = end ? 0.9 : 1.3, cw = end ? 1.6 : 2.3;
  const y0 = end ? 4.2 : 0;
  const sec = [[-cw / 2, 0], [cw / 2, 0], [cw / 2, core - 0.35], [cw / 2 - 0.4, core], [-cw / 2 + 0.4, core], [-cw / 2, core - 0.35]];
  k.m(ST);
  k.prism(sec, y0, SPLIT, { front: false });
  k.prism(sec, SPLIT, top, { front: false });
  k.m(TR);
  const pl = (e) => [[-cw / 2 - e, 0], [cw / 2 + e, 0], [cw / 2 + e, core - 0.3 + e * 0.5], [cw / 2 - 0.35 + e * 0.5, core + 0.45 + e], [-cw / 2 + 0.35 - e * 0.5, core + 0.45 + e], [-cw / 2 - e, core - 0.3 + e * 0.5]];
  let yb = 1.0;
  if (end) { k.tf(0, y0 + 0.3, 0.6, 0, () => carvedCorbel(k, 1.3, 4)); k.prism(pl(0.05), y0, y0 + 0.4, { bevel: 0.06, back: true }); yb = y0 + 0.4; }
  else { k.prism(pl(0.12), 0, 0.7, { bevel: 0.08 }); k.prism(pl(0.02), 0.7, 1.0, { bevel: 0.06 }); }
  const S = [[0, core + 0.22, 0.26, SPRING - 0.9], [-0.48, core + 0.05, 0.16, SPRING - 0.7], [0.48, core + 0.05, 0.16, SPRING - 0.7]];
  if (!end) S.push([-0.95, core - 0.2, 0.13, ASPR - 0.5], [0.95, core - 0.2, 0.13, ASPR - 0.5]);
  for (const [x, z, r, top] of S) {
    k.m(r > 0.2 ? TR : SH);
    shaft(k, x, z, r, yb + 0.2, top, r > 0.2 ? 12 : 8);
    k.m(TR);
    columnBase(k, x, yb, z, r, { seg: 10, h: 0.4 });
    for (const y of [GAL - 0.2, 9.6, 13.4]) if (y < top - 1 && y > yb + 1) ring(k, x, y, z, r * 1.05, 10);
    capital(k, x, top - 0.05, z, r, r > 0.2 ? 0.95 : 0.75, { seg: 10, leaves: r > 0.2 ? 8 : 5, rows: r > 0.2 ? 2 : 0 });
  }
  k.m(TR);
  if (!end) k.prism(pl(0.0).map(([x, z]) => [x, Math.min(z, core + 0.12)]), GAL - 0.4, GAL, { bevel: 0.05 });
  k.lathe2(0, SPRING - 0.05, core, [[0.85, 0], [0.95, 0.1], [0.95, 0.28], [0.7, 0.4], [0, 0.4]], { seg: 8, arc: PI, phase: 0, flat: true, fixed: true, sz: 0.75 });
  // shafts continuing above the springing
  shaft(k, 0, core + 0.1, 0.22, SPRING + 0.3, top, 8);
  for (const s of [-1, 1]) shaft(k, s * 0.6, core - 0.05, 0.13, SPRING + 0.3, top, 6);
}

/** Clerestory storey above one bay. */
function clerestory(k, real) {
  const { w, h, sill, rise, spr } = CL;
  const inner = conc(w, spr, rise, real ? -0.02 : 0, sill, 8), outer = conc(w, spr, rise, 0.6, sill - 0.3, 8);
  const mid = conc(w, spr, rise, 0.15, sill - 0.3, 8);
  k.m(ST);
  k.wall(-4.5, 25, 4.5, TOP, [{ pts: outer }], { z: FACE, step: 1.5, vstep: 3 });
  k.m(TR);
  course(k, -4.5, 4.5, 25.2, PROF.string(1.6), FACE);
  orderMould(k, mid, 0.45, 0.45, FACE, 2, { lip: 0.1 });
  k.reveal(mid, FACE - 0.45, inner, 0.3, { closed: true, aoA: 0.95, aoB: 0.9 });
  if (real) k.reveal(inner, 0.3, inner, -1.5, { closed: true, aoA: 0.9, aoB: 0.9 });
  else {
    k.m(DK); k.occ(0.7); k.poly(inner, 0.3); k.pen();
    k.m(TR); k.tf(0, sill, 0, 0, () => tracery(k, w, h, { lights: 2, rise, bar: 0.12, depth: 0.16, z: 0.3 }));
  }
  k.m(TR);
  k.rb(0, sill - 0.4, FACE - 0.1, w + 1.6, 0.22, 0.6, 0.05);
  // flanking blind lancets
  k.tf(0, 0, FACE, 0, () => {
    for (const s of [-1, 1]) {
      const a = s * 2.1, b = s * 3.5;
      blindArcade(k, Math.min(a, b), Math.max(a, b), 26.4, 5.2, { pitch: 1.4, depth: 0.14, cusp: true, back: DK, n: 6 });
    }
    blindArcade(k, -1.6, 1.6, 25.9, 1.9, { pitch: 0.8, depth: 0.1, back: DK, n: 4 });
  });
}

// ---------------------------------------------------------------- end walls
function greatWindow(win, FACE) {
  const w = win.width, h = win.height, sill = win.sill, rise = winRise('gothic', w, h), spr = sill + h - rise;
  return { w, h, sill, rise, spr, FACE, inner: conc(w, spr, rise, -0.03, sill + 0.01, 14), mid: conc(w, spr, rise, 0.7, sill - 0.5, 14), ordOut: conc(w, spr, rise, 2.3, sill - 0.5, 14) };
}
function windowDress(t, G, reach, drop = 0.5) {
  const { w, sill, spr, inner, mid, FACE } = G;
  t.m(TR);
  orderMould(t, mid, 1.6, Math.min(1.2, FACE - 0.2), FACE, 4, { lip: 0.2 });
  const zi = FACE - Math.min(1.2, FACE - 0.2);
  t.m(TR, 0.95);
  t.reveal(mid, zi, inner, -0.3, { closed: true, aoA: 0.95, aoB: 0.9 });
  t.reveal(inner, -0.3, inner, reach, { closed: true, aoA: 0.9, aoB: 0.85 });
  t.m(TR);
  t.archMould(inner, PROF.roll(2.2), -0.3);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (w / 2 + 0.95 + i * 0.42), z = zi + 0.25 + i * 0.32 * (zi > 0.3 ? 1 : 0.8);
    t.m(SH); shaft(t, x, z, 0.13, sill - drop + 0.3, spr - 0.5, 8); t.m(TR);
    columnBase(t, x, sill - drop, z, 0.13, { seg: 8, h: 0.35 }); capital(t, x, spr - 0.55, z, 0.14, 0.55, { seg: 8, leaves: 5 });
  }
}

function southWall(room, k, F, win, back, out, tpl) {
  const M = wallM([0, 0, HZ], 0, -1); // u = -x
  const FC = 1.3, LOW = HZ - BACKWALL, REC = 4.6; // recess height
  const G = greatWindow(win, FC);
  const { w, sill, spr, rise } = G;
  const dOut = back ? doorOutline(back) : opening(2.2, 3.2, 'rise', 1.28);
  const hole = { pts: G.ordOut };
  F.keep(3, 0, sill, w / 2, spr, rise, 2.6, 5.0);
  F.use(0);
  k.tm(M, () => {
    k.m(ST);
    k.wall(-HX, 0, HX, REC + 1, [{ pts: drop(dOut) }], { z: LOW, step: 2, vstep: 3 });
    k.wall(-HX, REC + 1.2, HX, SPLIT, [hole], { z: FC, step: 2, vstep: 3 });
    // corbelled transition from the recessed passage wall to the upper face
    k.m(TR, 0.9);
    course(k, -HX, HX, REC, [[0, LOW - FC], [0.2, LOW - FC + 0.15], [0.3, LOW - FC + 0.15], [0.5, (LOW - FC) * 0.6], [0.6, (LOW - FC) * 0.6], [0.85, (LOW - FC) * 0.25], [0.95, (LOW - FC) * 0.25], [1.05, 0.12], [1.25, 0.12], [1.3, 0]], FC, [1.2, LOW - FC - 0.5]);
    for (let x = -13.5; x <= 13.5; x += 1.5) k.tf(x, REC + 0.9, LOW, 0, () => corbel(k, 0.5, 1.3, FC - LOW - 0.1, { n: 4 }));
    // back door surround
    k.m(TR);
    orderMould(k, dOut, 0.45, 0.3, LOW + 0.3, 2, { lip: 0.08 });
    k.reveal(dOut, LOW, dOut, -0.05);
    const dr = Math.min(2.2 * 0.62, 3.2 * 0.4);
    k.m(ST); k.wall(-1.75, 0, 1.75, 3.9, [{ pts: drop(conc(2.2, 3.2 - dr, dr, 0.45, 0, 8)) }], { z: LOW + 0.3 });
    for (const s of [-1, 1]) k.rectZY(LOW, 0, LOW + 0.3, 3.9, s * 1.75, s);
    k.rectXZ(-1.75, LOW, 1.75, LOW + 0.3, 3.9);
    // blind panelling along the passage
    k.m(TR, 0.9);
    k.tf(0, 0, LOW, 0, () => { for (const s of [-1, 1]) { const a = s * 2.4, b = s * 13.6; blindArcade(k, Math.min(a, b), Math.max(a, b), 0.5, 3.3, { pitch: 1.4, depth: 0.08, cusp: true, back: DK }); } });
  });
  F.add(M, { mode: MODE.wall }, (f) => { f.m(ST); f.wall(-HX, SPLIT, HX, TOP, [hole], { z: FC, step: 2, vstep: 3 }); });
  const T = tpl('southwin', (t) => {
    windowDress(t, G, -(win.depth - 1.25));
    t.m(TR);
    t.rb(0, sill - 0.75, FC / 2 + 0.25, w + 5.4, 0.5, FC + 0.5, 0.08);
    for (let i = -6; i <= 6; i++) t.tf(i * 1.3, sill - 1.0, FC, 0, () => corbel(t, 0.5, 0.8, 0.45, { n: 3, boss: i % 2 === 0 }));
  });
  splitPut(k, F, M, T, SPLIT, { mode: MODE.wall });
  endFlanks(room, k, F, M, w / 2 + 3.4, FC, REC + 1.3, out, 1);
  room.colWall(-HX, BACKWALL + 0.2, -1.15, BACKWALL + 0.2, 0, 8, 0.4); room.colWall(1.15, BACKWALL + 0.2, HX, BACKWALL + 0.2, 0, 8, 0.4);
  out.south = { z: HZ - FC, sill, y0: REC + 1.3, G };
}

/** Flanking bays on an end wall. */
function endFlanks(room, k, F, M, x0, FC, yb, out, sgn) {
  for (const s of [-1, 1]) {
    const cx = s * ((x0 + HX) / 2 - 0.3), bw = Math.min(3.2, HX - x0 - 1.6);
    const px = s * (x0 - 0.2);
    const T = new Kit(4096);
    T.m(ST);
    T.bx(px, (yb + SPLIT) / 2, FC + 0.4, 1.3, SPLIT - yb, 0.8, 'zyY');
    T.bx(px, (SPLIT + 36) / 2, FC + 0.4, 1.3, 36 - SPLIT, 0.8, 'zyY');
    T.m(TR);
    if (yb > 0) T.tf(px, yb + 0.2, FC, 0, () => carvedCorbel(T, 1.5, 7 + s));
    else T.rb(px, 0.4, FC + 0.6, 1.7, 0.8, 1.3, 0.06);
    for (const [dx, r] of [[0, 0.24], [-0.45, 0.14], [0.45, 0.14]]) {
      const z = FC + 0.8 + (dx ? 0.05 : 0.15), b0 = yb > 0 ? yb + 0.2 : 0.8;
      T.m(r > 0.2 ? TR : SH); shaft(T, px + dx, z, r, b0 + 0.2, SPRING - 0.7, 8); shaft(T, px + dx, z, r, SPRING, SPLIT, 8); shaft(T, px + dx, z, r, SPLIT, 36, 8);
      T.m(TR); columnBase(T, px + dx, b0, z, r, { seg: 8, h: 0.35 });
      capital(T, px + dx, SPRING - 0.8, z, r, 0.8, { seg: 8, leaves: 5 });
    }
    F.use(0);
    splitPut(k, F, M, T, SPLIT, { mode: MODE.wall, bias: 2.5 });
    if (yb === 0) { const p = [M[12] + M[0] * px + M[8] * (FC + 0.6), M[14] + M[2] * px + M[10] * (FC + 0.6)]; room.col(p[0], 0, p[1], 1.6, 6, 1.3); }
    k.tm(M, () => k.tf(cx, 7, FC, 0, () => {
      const h = 11, r = winRise('lancet', bw, h);
      const o = opening(bw, h, 'rise', r, 8);
      k.m(DK); k.occ(0.7); k.poly(o, 0.02); k.pen();
      k.m(TR); k.archMould(o, PROF.arch(0.8), 0);
      tracery(k, bw, h, { lights: 2, rise: r, bar: 0.13, depth: 0.16, z: 0.02, transoms: [4] });
    }));
    const P = (u, y, d) => [M[12] + M[0] * u + M[8] * d, y, M[14] + M[2] * u + M[10] * d];
    const p = P(cx, 17.5, FC + 0.5);
    out.bannerHooks.push({ p, yaw: Math.atan2(M[8], M[10]), w: 2.6, h: 7.8, end: sgn, x: p[0] });
  }
}

function northWall(room, k, F, wins, out, tpl) {
  const M = wallM([0, 0, -HZ], 0, 1), FC = 1.6;
  const gw = wins.find((w) => w.id === 'w_hall_north'), rose = wins.find((w) => w.id === 'w_hall_rose'), low = wins.find((w) => w.id === 'w_hall_low');
  const G = greatWindow(gw, FC);
  // the low window sits just beneath: keep the sill shallow
  G.mid = conc(G.w, G.spr, G.rise, 0.7, G.sill - 0.3, 14); G.ordOut = conc(G.w, G.spr, G.rise, 2.3, G.sill - 0.3, 14);
  const { w, sill, spr, rise } = G;
  const rc = rose.sill + rose.height / 2, rr = rose.width / 2;
  const lr = winRise('lancet', low.width, low.height), lspr = low.sill + low.height - lr;
  const lIn = conc(low.width, lspr, lr, -0.02, low.sill + 0.01, 8), lMid = conc(low.width, lspr, lr, 0.2, low.sill - 0.25, 8), lOut = conc(low.width, lspr, lr, 0.42, low.sill - 0.25, 8);
  const roseIn = circleCW(0, rc, rr - 0.03, 40), roseOut = circleCW(0, rc, rr + 1.3, 40);
  const holes = [{ pts: G.ordOut }, { pts: lOut }, { pts: roseOut }];
  F.keep(2, 0, sill, w / 2, spr, rise, 2.6, 5.0);
  F.keep(2, 0, rc - rr, rr, rc, -1, 1.8, 4.0);
  k.tm(M, () => { k.m(ST); k.wall(-HX, 0, HX, SPLIT, holes, { z: FC, step: 2, vstep: 3 }); });
  F.use(0);
  F.add(M, { mode: MODE.wall }, (f) => { f.m(ST); f.wall(-HX, SPLIT, HX, TOP, holes, { z: FC, step: 2, vstep: 3 }); });
  const T = tpl('northwin', (t) => {
    windowDress(t, G, -(gw.depth - 1.15), 0.3);
    t.m(TR);
    t.rb(0, sill - 0.4, FC / 2 + 0.15, w + 5.4, 0.2, FC + 0.4, 0.04);
    orderMould(t, lMid, 0.22, 0.4, FC, 1, { lip: 0.04 });
    t.reveal(lMid, FC - 0.4, lIn, -0.2, { closed: true, aoA: 0.95, aoB: 0.9 });
    t.reveal(lIn, -0.2, lIn, -(low.depth - 0.65), { closed: true });
    t.rb(0, low.sill - 0.35, FC + 0.1, low.width + 1.4, 0.2, 0.5, 0.04);
    const rMid = circleCW(0, rc, rr + 0.4, 40);
    orderMould(t, rMid, 0.9, 1.0, FC, 3, { loop: true, lip: 0.16 });
    t.reveal(rMid, FC - 1.0, roseIn, -0.2, { closed: true, aoA: 0.95, aoB: 0.9 });
    t.reveal(roseIn, -0.2, roseIn, -(rose.depth - 0.95), { closed: true });
  });
  splitPut(k, F, M, T, SPLIT, { mode: MODE.wall });
  endFlanks(room, k, F, M, w / 2 + 3.4, FC, 0, out, -1);
  room.colWall(-HX, -HZ + 0.8, HX, -HZ + 0.8, 0, 8, 1.6);
  out.north = { z: -HZ + FC };
}

/** Stained glass passes only part of the sun: a shadow-only lattice splits each beam into slender shafts. */
function buildGlazeShade(room, W, wins) {
  const k = new Kit(2048); k.push(room.M); k.m('black');
  const R = rng('hall-glaze');
  for (const w of wins) {
    if (w.w.glass !== 'stained' || w.n[1] < -0.5) continue;
    const big = w.width > 8, n = big ? 9 : 4, pitch = w.width / n;
    const M = wallM([w.inner[0] + w.n[0] * 0.6, w.sill, w.inner[2] + w.n[1] * 0.6], -w.n[0], -w.n[1]);
    k.tm(M, () => {
      const rows = Math.ceil(w.height / 2.6), rh = w.height / rows;
      for (let i = 0; i < n; i++) {
        const x0 = -w.width / 2 + i * pitch, open = R.range(0.3, 0.48), off = R.range(0.2, 0.8) * (1 - open);
        const a = x0 + pitch * off, b = a + pitch * open;
        k.bx((x0 + a) / 2, w.height / 2, 0, a - x0 + 0.02, w.height + 0.4, 0.1);
        k.bx((b + x0 + pitch) / 2, w.height / 2, 0, x0 + pitch - b + 0.02, w.height + 0.4, 0.1);
        for (let j = 0; j <= rows; j++) { const t = R.range(0.5, 1.3); k.bx((a + b) / 2, j * rh, 0, b - a + 0.02, t, 0.1); }
      }
    });
  }
  if (k.icount) room.addBatch(W.ctx.scene.add(k, { name: 'halls.great_hall.glazeshade', layers: 'interior', castShadow: true, shadowOnly: true, shelter: false, shadowDistance: 200 }), 0);
}

// ---------------------------------------------------------------- sky shell
function buildSky(room, wins) {
  const k = room.kit('sky');
  room.kitCfg.sky = { tier: 0, shadow: true, shadowDist: 200 };
  k.m('sky');
  const e = 0.15, y0 = 17, y1 = TOP - 0.05;
  const walls = [[wallM([-HX - e, 0, 0], 1, 0), HZ + e, (w) => w.n[0] < -0.5, (w) => -w.inner[2]], [wallM([HX + e, 0, 0], -1, 0), HZ + e, () => false, () => 0],
    [wallM([0, 0, -HZ - e], 0, 1), HX + e, (w) => w.n[1] < -0.5, (w) => w.inner[0]], [wallM([0, 0, HZ + e], 0, -1), HX + e, (w) => w.n[1] > 0.5, (w) => -w.inner[0]]];
  for (const [M, hl, test, U] of walls) {
    const holes = wins.filter((w) => test(w) && w.sill + w.height > y0).map((w) => {
      const round = w.shape === 'rose';
      const p = holePoly(w.shape, w.width + 0.1, w.height + (round ? 0.1 : 0.05), 12);
      return { pts: shiftP(p, U(w), w.sill - (round ? 0.05 : 0)) };
    });
    k.tm(M, () => k.wall(-hl, y0, hl, y1, holes));
  }
  k.rectXZ(-HX - e, -HZ - e, HX + e, HZ + e, y1, -1);
}
