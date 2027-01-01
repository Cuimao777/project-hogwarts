// The Window Study (hero_study): the warm room seen through w_hero in the blizzard cinematic.
import { PROF, TURN, offset2, spline, qbez, arc2, wallM, v2, lerp, clamp, smoothstep, PI, TAU } from '../kit.js';
import { layoutRect, buildRectShell, wallPt, wallU, wallYaw, corbel, boss, capital, columnBase } from '../arch.js';
import { P, put, iBook, iGoblet, iVase, iJug, iChair, faceTo } from '../common.js';
import * as S from './stu_props.js';
import { buildDesk } from './stu_desk.js';
import { createDeskArt, prewarmDeskArt } from './stu_art.js';

const { T, PAL } = S;
const WARM = [1.0, 0.58, 0.28], CANDLE = [1.0, 0.6, 0.3], FIRE = [1.0, 0.45, 0.15];
const RIDGE = -0.6;
const SPLAY = 0.55;

function materials(W) {
  const M = W.mats;
  const def = (n, ...a) => { if (!M.ids.has(n)) M.define(n, ...a); };
  const vr = (n, b, p) => { if (!M.ids.has(n)) M.variant(n, b, p); };
  def('stu_oak', 'wood', 1.6, '#563823', '#3a2618', 0.5, { mac: 0.12 });
  def('stu_walnut', 'wood', 0.9, '#5a3822', '#3a2214', 0.4, { wear: 0.8 });
  def('stu_door', 'wood', 1.4, '#4a3020', '#332015', 0.5, { mac: 0.12, wear: 0.5 });
  def('stu_beam', 'wood', 2.2, '#3e2b1c', '#2a1d13', 0.72, { mac: 0.18, bump: 1.3 });
  def('stu_floor', 'planks', 2.6, '#523726', '#38251a', 0.52, { mac: 0.22, rv: 1.1, wear: 1 });
  def('stu_stone', 'ashlar', 3.6, '#7c6b57', '#625443', 0.84, { mac: 0.25 });
  def('stu_trim', 'trim', 2.0, '#82725c', '#6c5e4a', 0.76, { mac: 0.18, wear: 0.7 });
  def('stu_carved', 'carved', 0.9, '#82725c', '#6c5e4a', 0.75, { mac: 0.12 });
  def('stu_sill', 'trim', 2.0, '#54483c', '#463c32', 0.62, { mac: 0.15 });
  def('stu_hearth', 'flag', 2.5, '#564c43', '#423a33', 0.5, { mac: 0.2 });
  def('stu_firebrick', 'brick', 1.6, '#4a3024', '#2e201a', 0.9, { grime: 1 });
  def('stu_ceil', 'planks', 2.0, '#46352a', '#30231a', 0.75, { mac: 0.15 });
  def('stu_night', 'plaster', 1.5, '#1e2c4c', '#16213a', 0.7, { mac: 0.2, bump: 0.4 });
  def('stu_gilt', 'metal', 0.8, [0.95, 0.7, 0.34], [0.6, 0.42, 0.2], 0.42, { mode: 'metal', x: 0.4, metal: 0.75 });
  def('stu_iron', 'hammered', 0.8, [0.09, 0.085, 0.08], [0.07, 0.045, 0.03], 0.6, { mode: 'metal', x: 0.5, metal: 0.7, bump: 0.5 });
  def('stu_damask', 'damask', 1.1, '#3a1c16', '#52301f', 0.85, { mode: 'cloth', sheen: 0.4, spec: 0.25, bump: 0.5 });
  def('stu_velvet', 'velvet', 0.8, '#5c1c16', '#46140f', 0.85, { mode: 'cloth', sheen: 1.0, spec: 0.2, bump: 0.5 });
  def('stu_green', 'velvet', 0.8, '#34402a', '#262f1f', 0.85, { mode: 'cloth', sheen: 1.0, spec: 0.2, bump: 0.5 });
  def('stu_leather', 'leather', 0.6, '#56301f', '#3a1f13', 0.48, { wear: 1.0 });
  def('stu_drape', 'velvet', 1.0, '#4e1a14', '#3a120e', 0.85, { mode: 'cloth', sheen: 1.0, spec: 0.2, bump: 0.5, trans: 0.1 });
  vr('stu_spines', 'art_spines', { color: [1.2, 1.12, 1.02] });
  vr('stu_rug', 'art_rug_red2', { color: [0.9, 0.85, 0.8] });
  vr('stu_rug2', 'art_rug_warm', { color: [0.75, 0.72, 0.7] });
  vr('stu_rug3', 'art_rug_blue', { color: [0.85, 0.82, 0.8] });
  vr('stu_rug4', 'art_rug_round_red', { color: [0.8, 0.76, 0.72] });
  vr('stu_runner', 'art_runner', { color: [0.55, 0.55, 0.55] });
  vr('stu_globe', 'art_globe', { color: [0.85, 0.72, 0.55] });
}

/** Where a room point lands across the window opening as seen from the cinematic camera (0 left .. 1 right). */
function sightline(room, win, reach) {
  const vp = room.ctx.plan.viewpoints?.s3_window;
  const C = vp ? room.L(vp.position) : [win.outer[0] + 1.5, win.sill + 2.3, win.outer[2] + 7];
  const cx = win.inner[0], hw = win.width / 2;
  // the view is clipped by whichever jamb is tighter: the throat behind the glass or the splayed inner edge
  const jambs = [[win.inner[2] + reach, hw], [win.inner[2], hw + SPLAY]];
  const edge = (z, s) => {
    const [a, b] = jambs.map(([jz, w]) => C[0] + ((cx + s * w - C[0]) * (C[2] - z)) / (C[2] - jz));
    return s < 0 ? Math.max(a, b) : Math.min(a, b);
  };
  const u = (x, z) => { const l = edge(z, -1), r = edge(z, 1); return (x - l) / (r - l); };
  const xAt = (uu, z) => lerp(edge(z, -1), edge(z, 1), uu);
  return { C, u, xAt };
}

export default {
  prewarm: prewarmDeskArt,
  builders: [{
    name: 'study', match: (r) => r.id === 'hero_study',
    opts: () => ({ look: { top: [0.03, 0.02, 0.013], bot: [0.022, 0.013, 0.008], glow: [1.0, 0.52, 0.22], glowK: 1.4, density: 0.4, day: 0.22, fill: 0.45, ceil: 0.55, env: 0.9, base: 0.4 } }),
    async build(room, W) { await build(room, W); },
  }],
  // the default opening is kept so that it matches the corridor side
  doors: () => ({ door_422: { swing: -1, custom: S.doorLeaves } }),
};

/** Interactable candles with a soft, offset light so nearby surfaces are not blown out. */
function glow(room, x, y, z, yaw, fn, o = {}) {
  const r = room.build(room.f, x, y, z, yaw, fn);
  if (!r.flames.length) return r;
  const lights = [];
  if (o.i) {
    const c = [0, 0, 0]; for (const e of r.flames) for (let j = 0; j < 3; j++) c[j] += e.p[j] / r.flames.length;
    const l = o.at || room.L(c), off = o.off || [0, 0.25, 0];
    lights.push(room.light(l[0] + off[0], l[1] + off[1], l[2] + off[2], { i: o.i, r: o.r || 4.5, color: o.color || CANDLE, size: o.size ?? 0.4, flicker: 0.06, vol: o.vol ?? 0 }));
  }
  room.candleItem(r.flames[0].p, r.flames, lights);
  return r;
}

async function build(room, W) {
  materials(W);
  // compile the desk shader while the room geometry is generated
  Promise.resolve(createDeskArt(W)).catch(() => {});
  const { hx, hz, h: H } = room, k = room.k, f = room.f;
  const A = { fire: room.anchor('hero_fireplace'), seat: room.anchor('hero_window_seat'), cat: room.anchor('hero_cat'), desk: room.anchor('study_desk'), candle: room.anchor('study_desk_candle') };
  const win = room.windows.find((w) => w.id === 'w_hero') || room.windows[0];
  // the castle's glazing tunnel ends 0.8 m behind the outer face; the splay begins there
  const reach = Math.max(0.4, win.depth - 0.82);
  const SL = sightline(room, win, reach);

  // Register the reader's seat first, exactly on the anchor.
  const SEAT_H = 0.47;
  const heroSeat = room.seat(A.seat.x, A.seat.y, A.seat.z, A.seat.yaw, 'sofa', SEAT_H, undefined, { tags: ['reader'] });
  heroSeat.pos = [...A.seat.a.pos]; heroSeat.yaw = A.seat.a.yaw;

  // ------------------------------------------------------------ shell
  const walls = layoutRect(room, { reveal: { sx: SPLAY, st: 0.2, sb: 0, n: 14 } });
  const [wN, wE, wS, wW] = walls;
  const we = wS.wins[0], de = wN.doors[0];
  buildRectShell(room, { walls: walls.map((w) => ({ ...w, wins: [] })), wall: 'stu_stone', floor: false, ceil: false, doorSurround: false, step: 1.0 });
  room.walls = walls;
  k.m('stu_floor');
  k.surf(24, 14, (u, v) => [lerp(-hx - 0.2, hx + 0.2, u), 0, lerp(-hz - 0.2, hz + 0.2, v)], { face: [0, 1, 0], uv: (u, v, p) => [p[2], p[0]], pen: (u, v, p) => k.occ(lerp(0.6, 1, smoothstep(0, 1.4, Math.min(hx - Math.abs(p[0]), hz - Math.abs(p[2]))))) });
  k.m('stu_ceil');
  k.surf(12, 8, (u, v) => [lerp(-hx - 0.2, hx + 0.2, u), H, lerp(-hz - 0.2, hz + 0.2, v)], { face: [0, -1, 0], uv: (u, v, p) => [p[2], p[0]], pen: (u, v, p) => k.occ(lerp(0.6, 0.95, smoothstep(0, 2, Math.min(hx - Math.abs(p[0]), hz - Math.abs(p[2]))))) });
  buildWindow(room, we, reach);
  if (de) buildDoorway(room, de);

  const onWall = (w, u, kit, fn, y = 0, off = 0) => { const [x, z] = wallPt(w, u, off); return room.build(kit, x, y, z, wallYaw(w), fn); };

  // ------------------------------------------------------------ fireplace siting
  // The fire belongs at hero_fireplace. When that spot is hidden behind the masonry beside w_hero
  // (as seen from s3_window), the chimneypiece moves to the back wall on the same side of the door,
  // where the flames read clearly through the window.
  const doorX = de ? de.D.l[0] : 0, doorHW = de ? de.D.w / 2 : 0;
  const fpW = 1.7, fpJ = 0.4, half = fpW / 2 + fpJ, gap = 0.95;
  const ua = SL.u(A.fire.x + Math.sin(A.fire.yaw) * 0.8, A.fire.z + Math.cos(A.fire.yaw) * 0.8);
  const seen = ua > 0.15 && ua < 0.85;
  let FP;
  if (seen && Math.cos(A.fire.yaw) < 0.7) {
    // on a side wall but in view: project the breast and turn the hearth toward the window
    const toCam = Math.atan2(SL.C[0] - A.fire.x, SL.C[2] - A.fire.z);
    const dyaw = Math.atan2(Math.sin(toCam - A.fire.yaw), Math.cos(toCam - A.fire.yaw));
    FP = { x: A.fire.x + Math.sin(A.fire.yaw) * 0.6, z: A.fire.z + Math.cos(A.fire.yaw) * 0.6, yaw: A.fire.yaw + clamp(dyaw, -0.6, 0.6), back: false, moved: false, side: -1 };
  } else {
    const fz = -hz + 0.75, side = Math.sign(A.fire.x - doorX) || -1;
    let fx = seen ? A.fire.x : SL.xAt(side < 0 ? 0.27 : 0.73, fz - 0.3);
    const lim = doorX + side * (doorHW + gap + half);
    fx = side < 0 ? clamp(fx, -hx + half + 0.2, lim) : clamp(fx, lim, hx - half - 0.2);
    FP = { x: fx, z: fz, yaw: 0, back: true, moved: !seen, side };
  }
  room.stu = { FP };

  let fp;
  const fpFrom = k.vcount;
  const fire = room.build(k, FP.x, 0, FP.z, FP.yaw, (kk) => { fp = S.chimneypiece(kk, { w: fpW, h: 1.4, jamb: fpJ, H, back: FP.back ? 0.78 : 1.6, fd: 0.6, hearth: 0.16, hd: 0.6, light: 20, r: 10, off: 1.3, fi: 0.6, fireH: 1.2, fireW: 1.25, fireColor: [1, 0.8, 0.58] }); });
  Object.assign(fire.lights[0], { i: 12, size: 1.1, vol: 0, color: FIRE });
  k.shade(fpFrom, 0.86, 0.82, 0.78);
  const fc = Math.cos(FP.yaw), fs = Math.sin(FP.yaw);
  const fpL = (x, z) => [FP.x + x * fc + z * fs, FP.z - x * fs + z * fc];
  const ds = FP.back ? -FP.side : 1; // sign of local x pointing toward the door
  room.reserve(FP.x, FP.z, 1.7);
  { const [x, z] = fpL(0, 0.3); room.fx('halo', x, 0.9, z, 2.4, 2.0, { color: [0.06, 0.022, 0.006], flag: 3 }); }
  { const [x, z] = fpL(0, -0.05); room.light(x, 0.75, z, { i: 1.6, r: 2.2, color: FIRE, mode: 'fire', flicker: 0.2, size: 0.45, vol: 0 }); }
  { const [x, z] = fpL(0.3 * ds, 2.8); room.light(x, 1.1, z, { i: 3, r: 6.5, color: [1, 0.48, 0.18], mode: 'fire', flicker: 0.1, size: 1.2, vol: 0 }); }

  {
    const [lx, lz] = fpL(0, 1.5);
    glow(room, FP.x, 0, FP.z, FP.yaw, (kk) => {
      S.stick(kk, -1.0, fp.shelf, 0.13, { h: 0.3, ch: 0.26, flame: 1.8 });
      S.stick(kk, 1.0, fp.shelf, 0.13, { h: 0.3, ch: 0.22, flame: 1.8 });
      S.pillars(kk, -0.6, fp.shelf, 0.13, 3, { h: 0.2, s: 0.95, flame: 1.8 });
      S.pillars(kk, 0.62, fp.shelf, 0.13, 2, { h: 0.16, s: 0.9, flame: 1.8 });
      mantelClock(kk, 0.05, fp.shelf, 0.12);
    }, { i: 2.4, r: 4.5, at: [lx, fp.shelf + 1.3, lz], off: [0, 0, 0], size: 0.9 });
  }
  { const [x, z] = fpL(-0.27, 0.14); iGoblet(room, x, fp.shelf, z, 'gold'); }
  { const [x, z] = fpL(0.36, 0.14); iVase(room, x, fp.shelf, z, 0.7); }

  // ------------------------------------------------------------ joinery
  const libH = 4.4, crown = 0.22;
  const lib = (w, a, b, o = {}) => { if (b - a > 0.6) onWall(w, (a + b) / 2, f, (kk) => S.library(kk, b - a, libH, { bays: Math.max(1, Math.round((b - a) / 1.1)), ...o })); };
  buildCeiling(room, [-5.0, -1.75, 1.75, 5.0], FP.back ? [FP.x - half - 0.3, FP.x + half + 0.3] : null);

  // north wall: shelving wraps the doorway
  let a0 = doorX - doorHW - gap, a1 = doorX + doorHW + gap;
  if (FP.back) {
    if (FP.side < 0) { a0 = FP.x + half + 0.02; lib(wN, -hx, FP.x - half - 0.02); lib(wN, a1, hx); }
    else { a1 = FP.x - half - 0.02; lib(wN, FP.x + half + 0.02, hx); lib(wN, -hx, a0); }
  } else { lib(wN, -hx, a0); lib(wN, a1, hx); }
  if (de) onWall(wN, doorX, f, (kk) => S.archShelves(kk, a0 - doorX, a1 - doorX, libH - crown, de.out, { d: 0.4, pad: 0.2, crown }));
  {
    // library ladder on the east run
    const r0 = Math.max(a1, 2.2) + 0.2, r1 = hx - 0.7;
    if (r1 - r0 > 1.5 && !(FP.back && FP.side > 0)) {
      onWall(wN, 0, f, (kk) => { kk.m('brass'); kk.rod([r0, 3.4, 0.52], [r1, 3.4, 0.52], 0.015, 6); for (let x = r0 + 0.1; x < r1; x += 1.1) kk.rod([x, 3.4, 0.52], [x, 3.4, 0.4], 0.01, 4); });
      onWall(wN, r0 + 1.3, f, (kk) => S.libLadder(kk, 3.52, 0.24), 0, 1.36);
    }
  }

  // west wall
  if (FP.back) lib(wW, -hz + 0.52, hz - 0.52, { bays: 6 });
  else { const u = wallU(wW, A.fire.x, A.fire.z); lib(wW, u + half + 0.3, hz - 0.52); lib(wW, -hz + 0.52, u - half - 0.3); }

  // east wall: two library runs around a hung bay
  lib(wE, -3.45, -1.1, { bays: 2 });
  lib(wE, 1.1, 3.9, { bays: 3 });
  onWall(wE, 0, k, (kk) => { S.wainscot(kk, -1.1, 1.1, 0, 1.2); kk.m('stu_damask'); kk.rectXY(-1.1, 1.2, 1.1, H, 0.01); });
  onWall(wE, 0, f, (kk) => P.tapestry(kk, 1.7, 2.3, 'art_tap_red', { z: 0.07, tint: 0.9 }), 1.6);

  // south wall (local u = -x)
  const winHW = Math.abs(we.G.inner[0][0]);
  const curtW = 1.0, curtX = winHW + 0.35 + curtW / 2, curtEnd = curtX + curtW / 2 + 0.05;
  {
    lib(wS, curtEnd, hx);
    const L = curtEnd - winHW;
    onWall(wS, winHW + L / 2, k, (kk) => S.wainscot(kk, -L / 2, L / 2, 0, 1.2));
  }
  {
    // behind the desk: low bookcases under a hung wall
    const a = curtEnd, b = hx - 0.52;
    onWall(wS, -((winHW + hx) / 2), k, (kk) => { const L = hx - winHW; S.wainscot(kk, -L / 2, L / 2, 0, 1.2); kk.m('stu_damask'); kk.rectXY(-L / 2, 1.2, L / 2, H, 0.01); });
    onWall(wS, -(a + b) / 2, f, (kk) => S.library(kk, b - a, 1.25, { bays: 3, base: 0, arch: false, shafts: false, crown: 0.16, d: 0.36, pitch: 0.36, curios: false }));
    const mid = (a + b) / 2;
    onWall(wS, -mid, f, (kk) => S.framed(kk, 1.3, 1.0, 'art_land2', { tint: 0.9 }), 2.5, 0.01);
    onWall(wS, -(mid - 1.08), f, (kk) => S.framed(kk, 0.42, 0.56, 'art_map', { frameMat: 'stu_oak', tint: 0.85 }), 2.4, 0.01);
    onWall(wS, -(mid + 1.08), f, (kk) => S.framed(kk, 0.42, 0.56, 'art_chart', { frameMat: 'stu_oak', tint: 0.85 }), 2.4, 0.01);
    const top = 1.25, zz = hz - 0.2;
    glow(room, a + 0.22, top, zz, 0, (kk) => S.pillars(kk, 0, 0, 0, 3, { h: 0.22 }), { i: 1.4, r: 4, off: [0.2, 0.3, -0.5] });
    room.build(f, mid + 0.1, top, zz, PI, (kk) => { S.stack(kk, 0.5, 0, 0, 3, { rot: 1.4 }); P.armillary(kk, -0.4, 0.36, 0, 0.2, { seg: 28 }); kk.m('walnut'); kk.turn(-0.4, 0, 0, 0.07, 0.16, TURN.baluster, 10); P.hourglass(kk, 0.08, 0, 0, 0.26); });
    glow(room, b - 0.2, top, zz, 0, (kk) => { S.stick(kk, 0, 0, 0, { h: 0.26 }); S.stick(kk, -0.15, 0, 0.03, { h: 0.18, ch: 0.16 }); });
    iBook(room, mid - 0.8, top, zz - 0.02, 1.3);
    iJug(room, mid + 0.88, top, zz);
  }

  // curtains drawn clear of the opening
  for (const s of [-1, 1]) room.build(f, s * curtX, 0, hz - 0.3, PI, (kk) => { kk.m('stu_drape'); S.curtain(kk, curtW, 4.85, -s, { tie: 0.3 }); });
  room.build(f, 0, 0, hz - 0.3, PI, (kk) => {
    const L = curtX + curtW / 2 + 0.1; kk.m('stu_iron'); kk.rod([-L, 4.9, 0], [L, 4.9, 0], 0.025, 8);
    kk.m('brass'); for (const s of [-1, 1]) { kk.along([s * L, 4.9, 0], [s, 0, 0], () => kk.turn(0, 0, 0, 0.05, 0.2, TURN.finial, 8)); kk.rod([s * (L - 0.3), 4.9, 0], [s * (L - 0.3), 4.9, -0.3], 0.015, 5); for (let i = 0; i < 8; i++) kk.tf(s * (curtX - curtW / 2 + 0.05 + (i * (curtW - 0.1)) / 7), 4.9, 0, [0, 0, PI / 2], () => kk.torus(0, 0, 0, 0.045, 0.008, 10, 4)); }
  });

  // ------------------------------------------------------------ window seat
  buildWindowSeat(room, A.seat, SEAT_H, winHW, we.y);

  // ------------------------------------------------------------ fireside
  { const [x, z] = fpL(0.35 * ds, 1.9); S.carpet(f, x, z, 3.8, 2.45, 'stu_rug', FP.yaw, { swap: true }); }
  {
    // wing chair on the door side, in profile to the window and clear of the flames
    const [x, z] = fpL(1.75 * ds, 1.0), [tx, tz] = fpL(-0.8 * ds, 1.75);
    const yaw = faceTo(x, z, tx, tz);
    put(room, x, z, yaw, (kk) => S.easyChair(kk, { mat: 'stu_leather', pillow: PAL.ochre, piping: true, back: 1.1 }), 0.6);
    const ox = x + Math.sin(yaw) * 0.85, oz = z + Math.cos(yaw) * 0.85;
    put(room, ox, oz, yaw + 0.15, (kk) => { S.footstool(kk, { w: 0.55, d: 0.42, h: 0.4 }); S.openTome(kk, 0.02, 0.415, 0, { rot: 0.5, w: 0.15, h: 0.21 }); }, 0.3);
    // side table tucked between chair and shelves
    const [sx, sz] = fpL(1.72 * ds, 0.12);
    put(room, sx, sz, 0.3, (kk) => { S.sideTable(kk, 0.27, 0.62); S.stack(kk, 0.08, 0.62, 0.07, 2, { s: 0.8 }); }, 0.3);
    glow(room, sx - 0.08, 0.62, sz - 0.06, 0, (kk) => S.stick(kk, 0, 0, 0, { h: 0.22, ch: 0.22, flame: 1.8 }), { i: 1.8, r: 4.5, off: [0, 0.35, 0.4], size: 0.5 });
  }
  {
    // second chair on the far side of the hearth, behind the interior camera
    const [x, z] = fpL(-2.1 * ds, 0.45), [tx, tz] = fpL(0, 1.8);
    put(room, x, z, faceTo(x, z, tx, tz), (kk) => S.easyChair(kk, { mat: 'stu_green', wing: false, pillow: PAL.oxblood, throw: 'wool', throwTint: '#8a7458' }), 0.6);
  }
  { const [x, z] = fpL(-(half + 1.65) * ds, 0.9); room.build(f, x, 0, z, FP.yaw + 0.5, (kk) => { S.logPile(kk); kk.mark('cyl', 0, 0, 0, { r: 0.3, h: 0.4 }); }); }
  { const [x, z] = fpL(-(half + 0.3) * ds, -0.05); room.build(f, x, 0, z, 0.4, (kk) => S.fireIrons(kk)); }
  // pillar candles gathered on the hearth
  { const [x, z] = fpL(-(half - 0.08) * ds, 0.47); glow(room, x, fp.hy, z, 0, (kk) => S.pillars(kk, 0, 0, 0, 3, { h: 0.3, s: 1.1, flame: 1.9 })); }
  { const [x, z] = fpL(-0.9 * ds, 1.25); room.build(f, x, 0.014, z, 0.5, (kk) => { S.floorBooks(kk, 2); }); iBook(room, x + 0.5, 0.014, z + 0.1, 0.7); }

  // ------------------------------------------------------------ the cat's corner
  buildCatCorner(room, A.cat, FP);
  if (FP.back && Math.hypot(A.cat.x - FP.x, A.cat.z - FP.z) <= 3.6) {
    // the cat sleeps before the fire; a reading nook fills the west end
    const rx = -hx + 2.25, rz = 1.3;
    P.roundRug(f, rx, rz, 1.2, 'stu_rug4', { seg: 56 });
    buildNook(room, rx, rz);
  }

  // ------------------------------------------------------------ way in from the door
  if (de) S.runner(f, doorX + 0.2, -hz + 2.55, 1.3, 4.6, 'stu_runner');
  put(room, doorX + doorHW + 0.8, -hz + 1.1, 0.4, (kk) => S.globeStand(kk, { r: 0.32 }), 0.5);
  {
    // sconces on the stiles flanking the door
    for (const s of [-1, 1]) {
      const x = s < 0 ? a0 + 0.045 : a1 - 0.045;
      if (s === FP.side && FP.back) continue;
      glow(room, x, 2.1, -hz + 0.4, 0, (kk) => S.wallSconce(kk, { n: 2, reach: 0.3 }), { i: 2.2, r: 5, off: [-s * 0.3, 0.2, 0.6], size: 0.6 });
    }
  }

  // ------------------------------------------------------------ reading table (east)
  {
    const tx = 4.6, tz = -1.3, ty = 0.04;
    S.carpet(f, tx, tz, 3.7, 2.8, 'stu_rug2', ty, { swap: true });
    const h = 0.78;
    put(room, tx, tz, ty, (kk) => {
      S.libraryTable(kk, 2.4, 1.1, h);
      S.openTome(kk, -0.35, h, 0.22, { rot: 0.15, w: 0.22, h: 0.3, turn: true });
      S.openTome(kk, 0.45, h, -0.25, { rot: PI - 0.2, w: 0.17, h: 0.24 });
      S.stack(kk, 0.92, h, 0.22, 5);
      S.stack(kk, -0.95, h, -0.25, 4, { rot: 0.4 });
      P.sheet(kk, 0.3, h + 0.001, 0.25, { rot: 0.25, mat: 'art_map', w: 0.5, h: 0.42, curl: 0.006 });
      S.scrollRoll(kk, -0.2, h, -0.3, { rot: 0.3, l: 0.36 }); S.scrollRoll(kk, -0.28, h, -0.4, { rot: 0.4, ribbon: PAL.moss }); S.scrollRoll(kk, 0.66, h, 0.05, { rot: 1.3, knobs: true, ribbon: false });
      P.inkwell(kk, -0.68, h, 0.3, { dir: [-0.3, 1, 0.1] });
    }, 1.4);
    glow(room, tx + 0.02, h, tz - 0.02, 0, (kk) => P.candelabra(kk, 0, 0, 0, { h: 0.4, arms: 4, rot: 0.4, span: 0.17 }), { i: 3.5, r: 5.5, size: 0.5 });
    iChair(room, tx - 0.35, tz + 0.85, PI + 0.12, 'oak_dark', PAL.oxblood);
    iChair(room, tx + 0.5, tz - 0.85, -0.1, 'oak_dark', PAL.oxblood);
    iChair(room, tx - 1.6, tz - 0.15, PI / 2 + 0.25, 'oak_dark', PAL.moss);
    iBook(room, tx + 0.95, h, tz - 0.3, 0.4);
    iBook(room, tx - 0.98, h, tz + 0.15, 1.2);
    iGoblet(room, tx + 0.66, h, tz + 0.42, 'silver');
    iVase(room, tx - 0.62, h, tz - 0.36, 0.7);
  }
  {
    const cx = hx - 0.3;
    put(room, cx, 0, -PI / 2, (kk) => { P.cabinet(kk, 1.4, 0.85, { d: 0.42, wood: 'stu_oak' }); S.stack(kk, -0.4, 0.85, 0, 4, { rot: 1.4 }); P.astrolabe(kk, 0.05, 0.85, 0, 0.13); }, 0.6);
    glow(room, cx, 0.85, 0.45, 0, (kk) => S.pillars(kk, 0, 0, 0, 3, { h: 0.24 }), { i: 1.8, r: 4.5, off: [-0.5, 0.35, -0.3] });
  }
  put(room, 5.75, 1.9, -1.9, (kk) => S.folioStand(kk), 0.45);
  room.build(f, 6.3, 0, -3.15, 0, (kk) => S.scrollBasket(kk));

  // ------------------------------------------------------------ desk
  S.carpet(f, A.desk.x + 0.05, A.desk.z - 0.4, 3.0, 2.1, 'stu_rug3', 0.0, { swap: true });
  await buildDesk(room, W, A.desk, A.candle);

  // ------------------------------------------------------------ chandeliers
  const chand = (x, y, z, r, n, i) => {
    room.build(f, x, y, z, 0.2, (kk) => S.corona(kk, { r, n, drop: H - 0.24 - y }));
    room.light(x, y - 0.55, z, { i, r: 10, color: WARM, size: 1.0, flicker: 0.04, vol: 0 });
  };
  chand(SL.xAt(0.6, RIDGE), 3.4, RIDGE, 0.62, 12, 7);
  room.light(4.6, 3.0, -0.6, { i: 5, r: 7, color: WARM, size: 1.2, flicker: 0.03, vol: 0 });
  room.light(-4.8, 2.6, 1.6, { i: 3, r: 6, color: WARM, size: 1.2, flicker: 0.03, vol: 0 });

  // a cool breath of night through the window, to set off the warmth
  room.light(-0.6, 2.8, hz - 0.5, { i: 1.0, r: 5, color: [0.45, 0.58, 1.0], mode: 'night', size: 1.5, flicker: 0, vol: 0 });

  // spawns in open floor
  for (const [x, z, yaw] of [[0.2, -1.8, 0], [0.8, 0.4, -0.8], [-1.5, 1.2, 2.8], [2.2, 0.2, 0.9], [-3.0, 1.6, -1.6]]) room.spawn(x, 0, z, yaw);
}

// ====================================================================== architecture
function buildWindow(room, we, reach) {
  const k = room.k, G = we.G, depth = we.win.depth;
  k.tm(we.wall.M, () => k.tf(we.u, we.y, 0, 0, () => {
    const z0 = -reach, z1 = Math.min(z0 - 0.1, -(depth - 0.5));
    const hw = Math.abs(G.inner[0][0]), ow = Math.abs(G.outer[0][0]), spring = G.inner[1][1];
    k.m('stu_stone');
    const N = 3; let prev = G.inner;
    for (let i = 1; i <= N; i++) { const cur = G.outer.map((p, j) => v2.lerp(G.inner[j], p, i / N)); k.reveal(prev, (z0 * (i - 1)) / N, cur, (z0 * i) / N, { aoA: 1 - (i - 1) * 0.06, aoB: 1 - i * 0.06 }); prev = cur; }
    k.reveal(G.outer, z0, G.outer, z1, { aoA: 0.82, aoB: 0.8 });
    k.m('stu_sill');
    k.polyXZ([[-hw - 0.02, 0], [hw + 0.02, 0], [ow + 0.02, z0], [ow + 0.02, z1], [-ow - 0.02, z1], [-ow - 0.02, z0]], 0.008, 1);
    k.rb(0, -0.042, 0.1, hw * 2 + 0.95, 0.1, 0.26, 0.02, 2);
    k.m('stu_trim');
    k.archMould(G.inner, PROF.arch(0.7), 0);
    const hood = offset2(G.inner, 0.43).filter((p) => p[1] > spring - 0.01);
    hood.unshift([hood[0][0], spring - 0.3]); hood.push([hood[hood.length - 1][0], spring - 0.3]);
    k.archMould(hood, [[0, 0], [0.02, 0.1], [0.07, 0.14], [0.12, 0.1], [0.14, 0]], 0, { caps: true });
    for (const p of [hood[0], hood[hood.length - 1]]) k.tf(p[0] + Math.sign(p[0]) * 0.07, p[1], 0, 0, () => corbel(k, 0.2, 0.3, 0.16, { n: 3 }));
    for (const s of [-1, 1]) {
      const x = s * (hw + 0.19);
      k.m('purbeck'); k.cyl(x, 0.12, 0.15, 0.05, 0.05, spring - 0.32, 10, 0);
      k.m('stu_trim'); columnBase(k, x, 0, 0.15, 0.06, { h: 0.12 }); capital(k, x, spring - 0.2, 0.15, 0.055, 0.2, { leaves: 5 });
    }
    S.wainscot(k, -hw - 0.4, hw + 0.4, -we.y, -0.1, { pitch: 0.7, rail: false, skirt: 0.1 });
  }));
}

function buildDoorway(room, de) {
  const k = room.k;
  k.tm(de.wall.M, () => k.tf(de.u, de.y, 0, 0, () => {
    k.m('stu_trim');
    k.archMould(de.out, PROF.arch(0.34), 0);
  }));
}

function buildCeiling(room, beams, skipN) {
  const k = room.k, { hx, hz, h: H } = room;
  const bh = 0.34, bw = 0.28;
  k.m('stu_beam');
  for (const x of beams) {
    k.jitterUV();
    k.rb(x, H - bh / 2, 0, bw, bh, hz * 2, 0.04, 1, 'YzZ');
    k.rb(x, H - bh - 0.015, 0, bw * 0.55, 0.04, hz * 2, 0.012, 1, 'YzZ');
    for (const s of [-1, 1]) {
      if (s > 0 && Math.abs(x) < 3.2) continue;
      if (s < 0 && skipN && x > skipN[0] && x < skipN[1]) continue;
      const z0 = s * hz, y0 = H - 0.72;
      const pts = qbez([x, y0, z0 - s * 0.07], [x, H - bh - 0.02, z0 - s * 0.12], [x, H - bh + 0.03, z0 - s * 0.7], 8);
      k.m('stu_beam'); k.sweep(PROF.rect(0.14, 0.14, 0.2), pts, { closed: true, ref: [1, 0, 0], caps: true });
      k.rb(x, (y0 + H) / 2, z0 - s * 0.07, 0.2, H - y0, 0.14, 0.02);
      k.m('stu_trim'); k.tf(x, y0, z0, s > 0 ? PI : 0, () => corbel(k, 0.26, 0.24, 0.2, { n: 3 }));
      k.m('stu_beam');
    }
  }
  for (const s of [-1, 1]) { k.rb(0, H - 0.14, s * (hz - 0.1), hx * 2, 0.28, 0.2, 0.03, 1, 'Y'); k.rb(s * (hx - 0.1), H - 0.14, 0, 0.2, 0.28, hz * 2, 0.03, 1, 'Y'); }
  k.rb(0, H - 0.13, RIDGE, hx * 2, 0.26, 0.24, 0.03, 1, 'Y');
  for (let z = -hz + 0.55; z < hz - 0.3; z += 0.6) { if (Math.abs(z - RIDGE) < 0.3) continue; k.jitterUV(); k.c(0.8 + k.R() * 0.2); k.bx(0, H - 0.08, z, hx * 2, 0.16, 0.12, 'YxX'); }
  k.c(1); k.uvOff = [0, 0];
  k.m('gold_old');
  for (const x of beams) boss(k, x, H - bh - 0.04, RIDGE, 0.15);
}

function mantelClock(k, x, y, z) {
  k.tf(x, y, z, 0, () => {
    k.m('walnut');
    k.rb(0, 0.02, 0, 0.36, 0.04, 0.16, 0.01);
    const out = [[-0.15, 0.04], [-0.15, 0.2], ...arc2(0, 0.2, 0.15, PI, 0, 10).slice(1), [0.15, 0.04]];
    k.slab(out, -0.06, 0.06, { back: true, bevel: 0.01 });
    k.m('brass'); k.turn(0, 0.345, 0, 0.02, 0.08, TURN.finial, 8);
    k.tf(0, 0.2, 0.062, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.105, 0.012, 24, 5));
    k.m('art_clock');
    const c = k.vertex(0, 0.2, 0.064, 0, 0, 1, 0.5, 0.5);
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; k.vertex(Math.cos(a) * 0.1, 0.2 + Math.sin(a) * 0.1, 0.064, 0, 0, 1, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); }
    for (let i = 0; i < 24; i++) k.t(c, c + 1 + i, c + 2 + i);
  });
}

// ====================================================================== window seat
/**
 * Built-in window seat spanning the embrasure. Under the reader the front edge turns out into a
 * canted bay whose face is square to the anchor yaw, so the sitter faces exactly along it.
 */
function buildWindowSeat(room, a, SH, winHW, sill) {
  const hz = room.hz, k = room.f, F = [Math.sin(a.yaw), Math.cos(a.yaw)], X = [Math.cos(a.yaw), -Math.sin(a.yaw)];
  const L = (lx, lz) => [a.x + X[0] * lx + F[0] * lz, a.z + X[1] * lx + F[1] * lz];
  const e = X[1] < 0 ? 1 : -1;          // local x sign leading away from the wall
  const side = Math.sign(X[0] * e) || -1; // room x sign in that direction
  const wallZ = hz - 0.05, front = 0.25, benchZ = hz - 0.62;
  const tMeet = (benchZ - L(0, front)[1]) / X[1];
  const tNose = e * 0.5;
  const pA = L(tMeet, front), pB = L(tNose, front);
  const depthOut = benchZ - pB[1];
  const pC = [pB[0] + side * 0.5, pB[1]];
  const pD = [pC[0] + side * depthOut * (Math.abs(X[0]) / Math.max(0.3, Math.abs(X[1]))), benchZ];
  const xNear = -side * (winHW - 0.04), xFar = side * (winHW - 0.04);
  const edge = [[xNear, benchZ], pA, pB, pC, pD, [xFar, benchZ]];
  const plan = [[xNear, wallZ], ...edge, [xFar, wallZ]];
  const outline = S.fillet(plan, [0, 0.03, 0.12, 0.05, 0.05, 0.12, 0.03, 0], 4);
  const baseH = SH - 0.12;

  // carcass
  k.m('stu_oak'); k.jitterUV();
  const inner = S.offsetPlan(outline, -0.025);
  k.c(0.7); S.mouldSlab(k, inner, [[-0.035, 0], [-0.035, 0.08], [0, 0.08]], { top: false });
  k.c(0.95); S.mouldSlab(k, inner, [[0, 0.08], [0, baseH - 0.03]], { top: false });
  k.c(1); S.mouldSlab(k, outline, [[-0.025, baseH - 0.035], [0.005, baseH - 0.025], [0.012, baseH - 0.012], [0.005, baseH]], { bottom: true });
  const centre = [a.x * 0.5, wallZ - 0.1];
  for (let i = 0; i < edge.length - 1; i++) {
    const p = edge[i], q = edge[i + 1], len = v2.len(v2.sub(q, p)); if (len < 0.35) continue;
    const t = v2.norm(v2.sub(q, p)), mid = v2.lerp(p, q, 0.5);
    let n = [t[1], -t[0]];
    if (n[0] * (mid[0] - centre[0]) * 0.3 + n[1] * (mid[1] - centre[1]) < 0) n = [-n[0], -n[1]];
    const cnt = Math.max(1, Math.round((len - 0.1) / 0.62)), pw = (len - 0.12) / cnt;
    k.tm(wallM([mid[0] - n[0] * 0.025, 0, mid[1] - n[1] * 0.025], n[0], n[1]), () => {
      for (let j = 0; j < cnt; j++) {
        const x = (j - (cnt - 1) / 2) * pw, y = (0.08 + baseH - 0.035) / 2;
        k.m('stu_oak'); S.panel(k, x, y, pw - 0.09, baseH - 0.17, 0.002, 0.016);
        k.m('brass'); k.ball(x, y, 0.026, 0.013, 1, 6);
      }
    });
  }
  k.uvOff = [0, 0];
  // squab
  k.m('stu_velvet');
  S.padSlab(k, S.offsetPlan(outline, -0.015), baseH, SH, 0.055);
  k.m('cloth', T(PAL.ochre));
  { const pts = S.offsetPlan(outline, -0.02).map(([x, z]) => [x, SH - 0.035, z]); pts.push(pts[0]); k.pipe(pts, 0.007, 4, { loop: true }); }

  // oak end cheeks against the jambs
  for (const [x, s] of [[xNear, -side], [xFar, side]]) {
    k.m('stu_oak'); k.jitterUV();
    k.tf(x + s * 0.03, 0, wallZ, PI / 2, () => {
      const d = wallZ - benchZ + 0.02;
      const out = [[0, 0], [0, SH + 0.3], ...spline([[0, SH + 0.3], [0.12, SH + 0.29], [0.3, SH + 0.2], [d - 0.08, SH + 0.19], [d, SH + 0.13], [d - 0.03, SH + 0.06], [d - 0.06, SH - 0.05]], 4).slice(1), [d - 0.04, 0]];
      k.slab(out, -0.03, 0.03, { back: true, bevel: 0.01 });
    });
    k.turn(x + s * 0.03, 0, benchZ + 0.01, 0.04, SH + 0.12, TURN.post, 10); k.ball(x + s * 0.03, SH + 0.16, benchZ + 0.01, 0.045, 1, 10);
  }
  k.uvOff = [0, 0];

  // low upholstered back behind the reader, square to the sitter, framed in oak
  room.build(k, a.x, 0, a.z, a.yaw, () => {
    const x0 = e * -0.42, x1 = e * 0.62, zc = -0.36, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    const hAt = (x) => { const t = (x - x0) / (x1 - x0); return 0.17 + 0.05 * Math.sin(t * PI); };
    const N = 16, sect = [[-0.06, 0], [-0.075, 0.3], [-0.072, 0.65], [-0.05, 0.9], [-0.015, 1], [0.015, 1], [0.05, 0.9], [0.072, 0.65], [0.075, 0.3], [0.06, 0]];
    const xs = Array.from({ length: N + 1 }, (_, i) => lerp(lo, hi, i / N));
    const taper = (i) => 0.35 + 0.65 * smoothstep(0, 2.5, Math.min(i, N - i));
    k.m('stu_velvet', 0.95);
    k.surf(N, sect.length - 1, (u, v, i, j) => { const x = xs[i], q = sect[j], tp = taper(i); return [x, SH - 0.04 + q[1] * (hAt(x) + 0.04) * (0.6 + 0.4 * tp), zc + q[0] * tp]; }, { face: (q) => [0, 0.2, q[2] - zc], uv: [1, 0.6], pen: (u, v) => k.occ(0.7 + 0.3 * Math.sin(v * PI)) });
    k.m('cloth', T(PAL.ochre)); k.pipe(xs.slice(1, N).map((x, i) => [x, SH - 0.04 + (hAt(x) + 0.04) * (0.6 + 0.4 * taper(i + 1)), zc]), 0.007, 4);
  });

  const cush = (x, y, z, rx, ry, rz, sx, sy, sz, mat, col, o = {}) => { k.m(mat, col ? T(col) : 1); k.tf(x, y, z, [rx, ry, rz], () => S.cushion(k, sx, sy, sz, { pipe: PAL.ochre, n: 10, ...o })); };
  // cushions flanking the reader and filling the bay behind
  { const [x, z] = L(e * 0.46, -0.2); cush(x, SH + 0.18, z, 1.2, a.yaw - e * 0.3, 0.08, 0.42, 0.16, 0.4, 'brocade', PAL.ochre, { pipe: PAL.wine, tassel: true }); }
  // the reader sits turned toward the glass, so this cushion rests further along the wall behind her, clear of her lap
  cush(pC[0] + side * 0.72, SH + 0.1, wallZ - 0.24, 0.45, PI + side * 0.25, 0, 0.42, 0.14, 0.38, 'stu_green', null, { button: true });
  { const [x, z] = L(e * 0.15, -0.72); if (z < wallZ - 0.25) cush(x, SH + 0.08, z, 0.08, a.yaw + 0.5, 0, 0.5, 0.16, 0.5, 'wool', '#7c6a52', { pipe: null }); }
  cush(pC[0] + side * 0.1, SH + 0.21, wallZ - 0.17, 1.3, PI + side * 0.15, 0.05, 0.5, 0.17, 0.46, 'velvet', '#6e4a2c', { tassel: true });
  // along the straight runs
  k.m('brocade', T(PAL.rust));
  for (const [x, s] of [[xNear, -side], [xFar, side]]) k.tf(x - s * 0.13, SH + 0.1, (wallZ + benchZ) / 2, PI / 2, () => S.bolster(k, 0.5, 0.105, { pipe: PAL.ochre }));
  cush(xFar - side * 0.5, SH + 0.2, wallZ - 0.16, 1.3, PI + side * 0.2, 0.08, 0.46, 0.16, 0.42, 'stu_green', null);
  cush(xNear + side * 0.5, SH + 0.19, wallZ - 0.16, 1.3, PI - side * 0.2, -0.08, 0.44, 0.16, 0.4, 'brocade', PAL.ochre, { pipe: PAL.wine });

  // throw over the nose of the bay
  k.m('tartan', 0.85);
  const thx = (pB[0] + pC[0]) / 2 + side * 0.04;
  k.tf(thx, 0, 0, PI / 2, () => S.throwCloth(k, [[pB[1] + 0.55, SH], [pB[1] + 0.25, SH + 0.005], [pB[1] + 0.04, SH], [pB[1] - 0.025, SH - 0.08], [pB[1] - 0.035, 0.22], [pB[1] - 0.06, 0.1]].map(([z, y]) => [-z, y]), 0.4, { amp: 0.013 }));
  S.openTome(k, thx + side * 0.03, SH + 0.03, pB[1] + 0.2, { rot: PI + 0.25, w: 0.13, h: 0.18 });
  S.stack(k, xNear + side * 0.85, SH, (wallZ + benchZ) / 2 + 0.03, 3, { rot: 1.3, s: 0.9 });

  // colliders
  room.col(0, 0, (wallZ + benchZ) / 2, Math.abs(xFar - xNear), SH, wallZ - benchZ);
  { const [x, z] = L(e * 0.1, -0.2); room.col(x, 0, z, 1.2, SH, 0.85, a.yaw); }
  room.col((pB[0] + pD[0]) / 2, 0, (pB[1] + benchZ) / 2 + 0.1, Math.abs(pD[0] - pB[0]) * 0.7, SH, depthOut - 0.2);
  room.reserve(a.x, a.z, 1.0);
  // handover seat on the long run
  room.seat((pD[0] + xFar) / 2 + side * 0.05, 0, (wallZ + benchZ) / 2 - 0.04, PI, 'sofa', SH);

  // reading candles on a small table in the crook beside the reader
  {
    const x = pA[0] - side * 0.42, z = benchZ - 0.36;
    put(room, x, z, 0, (kk) => { S.sideTable(kk, 0.25, 0.66); S.stack(kk, 0.08, 0.66, 0.07, 2, { s: 0.72 }); }, 0.3);
    const [kx, kz] = L(-0.4 * e, 1.0);
    glow(room, x - 0.07, 0.66, z - 0.06, 0, (kk) => S.pillars(kk, 0, 0, 0, 3, { h: 0.24, s: 0.85, flame: 1.8 }), { i: 2.6, r: 4, at: [kx, 1.5, kz], off: [0, 0, 0], size: 0.4 });
  }
  // candles on the sill
  glow(room, side * (winHW - 0.4), sill + 0.01, hz + 0.1, 0, (kk) => S.pillars(kk, 0, 0, 0, 3, { h: 0.28, flame: 1.9 }), { i: 1.6, r: 4.5, off: [-side * 0.5, 0.4, -0.7], size: 0.6 });
  glow(room, -side * (winHW - 0.45), sill + 0.01, hz + 0.1, 0, (kk) => { S.stick(kk, 0, 0, 0, { h: 0.24, ch: 0.22, flame: 1.8 }); S.stick(kk, side * 0.17, 0, 0.04, { h: 0.16, ch: 0.18, flame: 1.8 }); }, { i: 1.1, r: 4, off: [side * 0.4, 0.35, -0.7], size: 0.6 });
}

// ====================================================================== cat corner
function buildCatCorner(room, a, FP) {
  const k = room.f;
  // round rug under a low, flat cushion whose top sits about 4 cm up
  const nook = FP.back && Math.hypot(a.x - FP.x, a.z - FP.z) > 3.6;
  const rx = a.x - 0.35, rz = a.z + 0.72;
  if (nook) P.roundRug(k, rx, rz, 1.2, 'stu_rug4', { seg: 56 });
  k.tf(a.x, 0.012, a.z, a.yaw, () => {
    k.m('velvet', T('#3e4a34'));
    const prof = [[0.3, 0], [0.335, 0.006], [0.35, 0.015], [0.345, 0.024], [0.32, 0.03], [0.27, 0.031], [0.2, 0.027], [0.1, 0.025], [0, 0.025]];
    k.lathe2(0, 0, 0, prof, { seg: 48, crease: 85, mod: (an, t, i) => 1 + 0.012 * Math.cos(an * 12) * (i < 6 ? 1 : 0.3), pen: (i) => k.occ(i < 2 ? 0.7 : 1) });
    k.m('cloth', T(PAL.ochre)); k.torus(0, 0.017, 0, 0.351, 0.006, 48, 5);
    for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU; k.ell(Math.cos(an) * 0.375, 0.008, Math.sin(an) * 0.375, 0.02, 0.008, 0.02, 6); }
  });
  room.reserve(a.x, a.z, 0.6);
  if (!nook) {
    // a plump rolled rim turns the cushion into a basket bed, dipping on the side that faces the window
    const back = Math.atan2(FP.z - a.z, FP.x - a.x);
    k.m('velvet', T('#3e4a34'));
    const rim = (u) => { const an = u * TAU, c = Math.cos(an - back) * 0.5 + 0.5; return { an, r: 0.035 + 0.045 * c * c }; };
    k.surf(48, 10, (u, v) => { const { an, r } = rim(u), b = v * TAU - Math.PI / 2, rr = 0.36 + Math.cos(b) * r; return [a.x + Math.cos(an) * rr, 0.012 + r * 0.8 + Math.sin(b) * r * 0.9, a.z + Math.sin(an) * rr]; },
      { wrap: true, face: (p) => { const an = Math.atan2(p[2] - a.z, p[0] - a.x), c = Math.cos(an - back) * 0.5 + 0.5, r = 0.035 + 0.045 * c * c; return [p[0] - a.x - Math.cos(an) * 0.36, p[1] - 0.012 - r * 0.8, p[2] - a.z - Math.sin(an) * 0.36]; }, pen: (u, v) => k.occ(0.7 + 0.3 * 0.5 - 0.5 * Math.cos(v * TAU)) });
    k.pen();
    return;
  }
  buildNook(room, rx, rz, true);
  // knitting basket and a ball of yarn by the cushion
  const bx = a.x - 0.5, bz = a.z + 0.95;
  knitBasket(k, bx, bz);
  k.m('wool', T('#8a3a2a')); k.ball(a.x + 0.55, 0.06, a.z + 0.55, 0.05, 1, 10);
  k.pipe(spline([[a.x + 0.52, 0.02, a.z + 0.57], [a.x + 0.25, 0.018, a.z + 0.75], [a.x - 0.05, 0.018, a.z + 0.72], [bx + 0.15, 0.03, bz - 0.05], [bx + 0.05, 0.2, bz]], 5), 0.004, 3);
}
function buildNook(room, rx, rz, bare) {
  // a settee against the west shelves
  const sx = -room.hx + 1.1, sz = rz + 0.1;
  put(room, sx, sz, PI / 2 - 0.08, (kk) => S.settee(kk, { n: 2, mat: 'stu_green' }), 1.0);
  put(room, sx + 0.1, sz - 1.3, 0, (kk) => { S.sideTable(kk, 0.28, 0.6); S.stack(kk, 0.05, 0.6, 0.08, 3, { s: 0.8 }); }, 0.3);
  glow(room, sx + 0.05, 0.6, sz - 1.42, 0, (kk) => S.stick(kk, 0, 0, 0, { h: 0.24, ch: 0.22, flame: 1.5 }), { i: 2.4, r: 5, off: [0.3, 0.3, 0.3] });
  if (!bare) knitBasket(room.f, sx + 0.75, sz + 1.05);
}
function knitBasket(k, bx, bz) {
  k.tf(bx, 0.012, bz, 0.4, () => {
    k.m('wicker'); k.lathe2(0, 0, 0, [[0, 0], [0.15, 0], [0.19, 0.2], [0.175, 0.2], [0.14, 0.02], [0, 0.02]], { seg: 16 });
    k.pipe(arc2(0, 0.2, 0.18, 0, PI, 8).map(([x, y]) => [x, y, 0]), 0.012, 5);
    [['#8a3a2a', -0.06, 0.02], ['#b09a70', 0.07, -0.03], ['#4a5a6a', 0.0, 0.09]].forEach(([c, x, z]) => { k.m('wool', T(c)); k.ball(x, 0.17, z, 0.075, 1, 10); });
  });
}
