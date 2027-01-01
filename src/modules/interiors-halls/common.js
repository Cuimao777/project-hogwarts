// Shared dressing helpers: interactable props, placement utilities, stair enclosures.
import { Kit, PROF, TURN, v3, lerp, clamp, PI, TAU, opening, wallM, smoothstep } from './kit.js';
import * as P from './props.js';
import { doorOutline } from './arch.js';

export const HOUSES = ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'];
export const HCOL = {
  gryffindor: { a: '#7c1410', b: '#c89a3a', gem: [0.9, 0.05, 0.06] },
  slytherin: { a: '#17402a', b: '#b8bcbc', gem: [0.05, 0.7, 0.25] },
  ravenclaw: { a: '#1a2c5c', b: '#a8743c', gem: [0.08, 0.22, 0.95] },
  hufflepuff: { a: '#c0902a', b: '#2a2622', gem: [0.95, 0.62, 0.08] },
};
export const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// ---- interactable templates ----
const BOOKS = ['#6a1e18', '#1f4030', '#22305a', '#5a3a20', '#7a5a28'];
export const tplBook = (W, i = 0) => W.tpl('mv.book' + (i % 5), (k) => P.book(k, 0, 0, 0, 0.18 + (i % 3) * 0.02, 0.04 + (i % 2) * 0.015, 0.25 + (i % 3) * 0.02, { color: BOOKS[i % 5] }), { maxDist: 40, tier: 2 });
export const tplGoblet = (W, m = 'gold') => W.tpl('mv.goblet.' + m, (k) => P.goblet(k, 0, 0, 0, { mat: m }), { maxDist: 40, tier: 2 });
export const tplVase = (W, i = 0) => W.tpl('mv.vase' + (i % 4), (k) => P.vase(k, 0, 0, 0, { color: ['#3a5a8a', '#8a3a2a', '#c8c0b0', '#3a6a4a'][i % 4], h: 0.32 + (i % 2) * 0.1, urn: i % 2 === 1 }), { maxDist: 50, tier: 2 });
export const tplJug = (W) => W.tpl('mv.jug', (k) => P.jug(k, 0, 0, 0, { mat: 'ceramic', tint: [0.7, 0.62, 0.5] }), { maxDist: 40, tier: 2 });
export const tplChair = (W, wood = 'oak', seat) => W.tpl(`mv.chair.${wood}.${seat || ''}`, (k) => P.chair(k, { wood, seat }), { maxDist: 60 });
export const tplStool = (W, wood = 'oak') => W.tpl(`mv.stool.${wood}`, (k) => P.stool(k, { wood }), { maxDist: 60 });

export const iBook = (room, x, y, z, yaw = room.R() * 3) => room.movable(tplBook(room.world, room.R.int(0, 4)), x, y, z, yaw, { kind: 'book', lift: 0.03, radius: 0.2 });
export const iGoblet = (room, x, y, z, m = 'gold') => room.movable(tplGoblet(room.world, m), x, y, z, 0, { kind: 'prop', lift: 0.08, radius: 0.15, tags: ['goblet'] });
export const iVase = (room, x, y, z, s = 1) => room.movable(tplVase(room.world, room.R.int(0, 3)), x, y, z, room.R() * 3, { kind: 'breakable', breakable: true, lift: 0.18, radius: 0.25, s });
export const iJug = (room, x, y, z) => room.movable(tplJug(room.world), x, y, z, room.R() * 3, { kind: 'breakable', breakable: true, lift: 0.14, radius: 0.2 });
/** Levitatable chair that also counts as a seat. */
export function iChair(room, x, z, yaw, wood = 'oak', seat, y = 0) {
  room.seat(x, y, z, yaw, 'chair', 0.46);
  return room.movable(tplChair(room.world, wood, seat), x, y, z, yaw, { kind: 'prop', lift: 0.5, radius: 0.45, tags: ['chair'] });
}
export function iStool(room, x, z, wood = 'oak', y = 0) {
  room.seat(x, y, z, room.R() * 6, 'stool', 0.45);
  return room.movable(tplStool(room.world, wood), x, y, z, 0, { kind: 'prop', lift: 0.25, radius: 0.3, tags: ['chair'] });
}

/** Place a prop built by fn(kit) and reserve its footprint. */
export function put(room, x, z, yaw, fn, r = 0.6, kit = room.f, y = 0) { if (r) room.reserve(x, z, r); return room.build(kit, x, y, z, yaw, fn); }

/** Find a free spot near (x,z). */
export function spotNear(room, x, z, r = 0.5, spread = 2, nav = 0.7) {
  for (let i = 0; i < 40; i++) { const a = room.R() * TAU, d = (i / 40) * spread, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (room.free(px, pz, r, nav)) return [px, pz]; }
  return null;
}

/** Group of chairs around a table. */
export function tableGroup(room, x, z, o = {}) {
  const r = o.r || 0.7, n = o.n || 4, h = o.h || 0.75;
  put(room, x, z, 0, (k) => { P.roundTable(k, r, { wood: o.wood || 'oak', h }); if (o.dress) o.dress(k, h); }, r + 0.9);
  const a0 = room.R() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + room.R.range(-0.15, 0.15), d = r + 0.32 + room.R() * 0.15;
    const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, yaw = faceTo(cx, cz, x, z) + room.R.range(-0.25, 0.25);
    if (i === 0 && o.movable !== false) iChair(room, cx, cz, yaw, o.wood || 'oak', o.seat);
    else room.build(room.f, cx, 0, cz, yaw, (k) => P.chair(k, { wood: o.wood || 'oak', seat: o.seat }));
  }
  return h;
}

/** Clutter for a study table top. */
export function studyClutter(k, h, o = {}) {
  const R = k.R;
  P.openBook(k, 0.1, h, 0.15, { rot: R() * 3 });
  P.bookStack(k, -0.3, h, -0.15, R.int(2, 4));
  P.sheet(k, 0.25, h, -0.25, { rot: R() * 3 });
  P.scroll(k, -0.2, h, 0.3, { rot: R() * 3 });
  P.inkwell(k, -0.05, h, -0.3);
  if (o.cup !== false) P.cup(k, 0.4, h, 0.05);
}

/**
 * Cylindrical enclosure around a spiral stair core with an arched doorway facing the room centre.
 * o: {mat, trim, h, gap (door width), doorH, thick, rail (only a balustrade)}
 */
export function stairDrum(room, s, o = {}) {
  const k = room.k, R = s.r + (o.pad ?? 0.12), T = o.thick ?? 0.25, H = o.h || room.h, gap = o.gap || 1.7, dh = o.doorH || 2.6;
  const half = gap / 2 / R;
  if (o.rail) {
    k.m(o.mat || 'oak_dark');
    const a0 = s.a + half, a1 = s.a + TAU - half, n = 28, pts = [];
    for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), x = s.x + Math.cos(a) * R, z = s.z + Math.sin(a) * R; pts.push([x, 1.0, z]); if (i % 2 === 0) k.turn(x, 0, z, 0.04, 1.0, TURN.baluster, 6); }
    k.sweep(PROF.rect(0.1, 0.07, 0.3), pts, { closed: true, caps: true });
    for (const a of [a0, a1]) { k.rb(s.x + Math.cos(a) * R, 0.6, s.z + Math.sin(a) * R, 0.14, 1.2, 0.14, 0.02); k.ball(s.x + Math.cos(a) * R, 1.27, s.z + Math.sin(a) * R, 0.08, 1, 8); }
    for (let i = 0; i < n; i += 2) room.colWall(pts[i][0], pts[i][2], pts[i + 2][0], pts[i + 2][2], 0, 1.1, 0.15);
    return { R };
  }
  const C = TAU * R, out = doorOutline({ shape: o.shape || 'arch', w: gap, h: dh, d: {} });
  const hole = [{ pts: out.map(([x, y]) => [x, y < 1e-4 ? -0.01 : y]) }];
  // outer skin: u increases with decreasing angle so that +u is to the right seen from outside
  const mapO = (rad, sg) => (u, y) => { const a = s.a - (u / R) * sg, c = Math.cos(a), d = Math.sin(a); return [s.x + c * rad, y, s.z + d * rad, c * sg, 0, d * sg]; };
  k.m(o.mat || 'stone', o.tint ?? 1);
  k.wall(-C / 2, 0, C / 2, H, hole, { step: 0.4, vstep: 1.5, map: mapO(R + T, 1), pen: (u, y) => k.occ(lerp(0.65, 1, smoothstep(0, 1, Math.min(y, H - y)))) });
  k.wall(-C / 2, -0.6, C / 2, H + 0.6, hole, { step: 0.4, vstep: 2, map: mapO(R, -1), pen: () => k.occ(0.7) });
  k.pen();
  // reveal through the drum wall
  const O = mapO(R + T, 1), I = mapO(R, 1);
  for (let i = 0; i < out.length - 1; i++) {
    const p = out[i], q = out[i + 1], A = O(p[0], p[1]), B = O(q[0], q[1]), Cc = I(q[0], q[1]), D = I(p[0], p[1]);
    const mid = I(0, dh * 0.4);
    k.face(A.slice(0, 3), B.slice(0, 3), Cc.slice(0, 3), D.slice(0, 3), [mid[0] - A[0], mid[1] - A[1], mid[2] - A[2]]);
  }
  const c = Math.cos(s.a), d = Math.sin(s.a);
  k.m(o.trim || 'trim');
  k.tm(wallM([s.x + c * (R + T - 0.08), 0, s.z + d * (R + T - 0.08)], c, d), () => { k.archMould(out, PROF.archSimple(1.1).map(([x, y]) => [x, y + 0.08])); });
  const n = 20;
  for (let i = 0; i < n; i++) { const a0 = s.a + half + ((TAU - 2 * half) * i) / n, a1 = s.a + half + ((TAU - 2 * half) * (i + 1)) / n, rr = R + T / 2; room.colWall(s.x + Math.cos(a0) * rr, s.z + Math.sin(a0) * rr, s.x + Math.cos(a1) * rr, s.z + Math.sin(a1) * rr, 0, H, T); }
  room.reserve(s.x, s.z, R + T + 0.3);
  return { R: R + T, door: [s.x + c * (R + T / 2), s.z + d * (R + T / 2)], dir: [c, d], out };
}

/** Stand-in spiral stair, only drawn when the core interiors module is absent. */
export function fallbackSpiral(room, s, h) {
  if (s.live) return;
  const k = room.k; k.m('trim', 0.8);
  k.cyl(s.x, s.down ? -3 : 0, s.z, 0.3, 0.3, (s.up ? h : 0) + (s.down ? 3 : 0), 10);
  const n = Math.round(h / 0.2);
  for (let i = s.down ? -12 : 0; i < (s.up ? n : 0); i++) { const a = s.a + 0.4 + i * 0.42; k.tf(s.x, i * 0.2, s.z, -a, () => k.bx(s.r / 2, 0.1, 0, s.r, 0.2, 0.6)); }
}

export { P };
