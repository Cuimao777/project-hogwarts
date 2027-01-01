// Gryffindor common room.
import { m4, PI, TAU, rng, saturate } from '../kit.js';
import { P, iBook, iGoblet, iJug, iChair, iStool, faceTo } from '../common.js';
import { D2R, pol, PAL, cached, clearCache, reserve, frame, artQuad, curtain, tassel } from './gry_geo.js';
import * as G from './gry_props.js';
import * as A from './gry_arch.js';
import { Rugs, hanging } from './gry_soft.js';
import { createGryArt, prewarmGryArt, atlasUV } from './gry_art.js';
import { buildPassage, doorOverride, hoop, EXIT } from './gry_door.js';


function materials(W) {
  const M = W.mats;
  const def = (n, ...a) => { if (!M.ids.has(n)) M.define(n, ...a); };
  const vr = (n, b, p) => { if (!M.ids.has(n)) M.variant(n, b, p); };
  def('gry_wall', 'rubble', 3.3, '#7a6650', '#5c4a3c', 0.9, { mac: 0.28 });
  def('gry_tunnel', 'rubble', 2.6, '#7a6650', '#5c4a3c', 0.9, { mac: 0.2 });
  def('gry_polished', 'wood', 2.2, '#4a2618', '#3a1c12', 0.5, { mac: 0.1, bump: 0.4, wear: 0.2 });
  def('gry_boss', 'metal', 0.8, [0.6, 0.42, 0.2], [0.25, 0.17, 0.08], 0.45, { mode: 'metal', x: 0.8 });
  def('gry_trim', 'trim', 2.2, '#7c6a54', '#68584a', 0.8, { mac: 0.18, wear: 0.6 });
  def('gry_hearthstone', 'ashlar', 3.4, '#7c6854', '#62503f', 0.84, { mac: 0.22 });
  def('gry_carved', 'carved', 1.0, '#7c6a54', '#68584a', 0.8, { mac: 0.12 });
  def('gry_flag', 'flag', 3.6, '#62564a', '#4c4238', 0.62, { mac: 0.25 });
  def('gry_floor', 'planks', 2.6, '#4c3220', '#33200f', 0.52, { mac: 0.28, rv: 1.2, bump: 0.8 });
  def('gry_beam', 'wood', 2.4, '#44301f', '#2c1d12', 0.7, { mac: 0.2, wear: 0.7 });
  def('gry_boards', 'planks', 2.2, '#4e3622', '#362417', 0.75, { mac: 0.2 });
  def('gry_panel', 'panel', 1.9, '#4e3220', '#362316', 0.5, { mac: 0.12 });
  def('gry_ceilpaint', 'plaster', 2.5, '#4a1a15', '#3a1410', 0.85, { mac: 0.2 });
  def('gry_paint_red', 'plaster', 1.0, '#5e1c16', '#4c1612', 0.7, { bump: 0.3 });
  def('gry_paint_gold', 'plaster', 1.0, '#94743a', '#80642f', 0.5, { bump: 0.3, metal: 0.4 });
  def('gry_firebrick', 'brick', 1.6, '#3e261c', '#281a15', 0.92, { spec: 0.3 });
  def('gry_velvet', 'velvet', 0.9, [0.8, 0.8, 0.8], [0.62, 0.62, 0.62], 0.88, { mode: 'cloth', sheen: 0.6, spec: 0.2, bump: 0.5, mac: 0.12 });
  def('gry_damask', 'damask', 0.45, '#5a1a16', '#84683c', 0.8, { mode: 'cloth', sheen: 0.5, x: 0.25 });
  def('gry_damask2', 'damask', 0.5, '#7e5e2c', '#5a1e16', 0.82, { mode: 'cloth', sheen: 0.45 });
  def('gry_damask3', 'damask', 0.6, '#581614', '#74281e', 0.82, { mode: 'cloth', sheen: 0.5, spec: 0.3 });
  def('gry_runner', 'cloth', 0.4, '#5a1814', '#481210', 0.95, { mode: 'cloth', sheen: 0.3 });
  def('gry_leather', 'leather', 0.7, '#46281a', '#3a2016', 0.62, { wear: 0.7, val: 0.5, bump: 0.6, rv: 0.5, spec: 0.4, grime: 0.3 });
  def('gry_oxblood', 'leather', 0.7, '#461814', '#381310', 0.62, { wear: 0.7, val: 0.5, bump: 0.6, rv: 0.5, spec: 0.4, grime: 0.3 });
  def('gry_tan', 'leather', 0.7, '#5a3822', '#4a2c1c', 0.62, { wear: 0.6, val: 0.5, bump: 0.6, rv: 0.5, spec: 0.4, grime: 0.3 });
  def('gry_iron', 'hammered', 0.8, [0.09, 0.085, 0.08], [0.07, 0.045, 0.03], 0.6, { mode: 'metal', x: 0.6, metal: 0.6 });
  def('gry_brass', 'metal', 0.6, [0.78, 0.58, 0.3], [0.36, 0.26, 0.14], 0.36, { mode: 'metal', x: 0.55 });
  def('gry_gilt', 'hammered', 0.6, [0.85, 0.62, 0.3], [0.4, 0.27, 0.12], 0.38, { mode: 'metal', x: 0.6, bump: 0.4 });
  def('gry_twig', 'bark', 0.3, '#8a6a40', '#5e4426', 0.9, {});
  def('gry_chess_light', 'marble', 0.3, '#c8bca6', '#a89c88', 0.35, { val: 0.5 });
  def('gry_chess_dark', 'marble', 0.3, '#4a1a14', '#2a100c', 0.3, {});
  def('gry_moon', 'stars', 0.4, '#1a2440', '#b09050', 0.5, {});
  def('gry_lamp', 'flat', 1, [0.3, 0.2, 0.12], null, 0.4, { mode: 'glow', em: [1, 0.5, 0.2], ei: 1.2, grp: 1, fl: 0.05, rim: 0.6 });
  def('gry_shade', 'flat', 1, [0.4, 0.26, 0.16], null, 0.6, { mode: 'glow', em: [1, 0.46, 0.18], ei: 0.7, grp: 1, fl: 0.02, rim: 0.7 });
  const cd = M.def('art_crest_gryffindor');
  if (cd) vr('gry_crest', 'art_crest_gryffindor', { roughness: 0.5, params: [cd.params[0], cd.params[1], 3, 1], params2: [0.6, 0, 0, 0] });
}

const WARM = [1.0, 0.58, 0.28], CANDLE = [1.0, 0.6, 0.3];
// breakable vases in house colours
const VASES = ['#7a2a20', '#a89a80', '#8a6a34', '#5a2a24'];
let vi = 0;
function iVase(room, x, y, z, s = 1) {
  const i = vi++ % 4;
  const t = room.world.tpl('gry_vase' + i, (k) => P.vase(k, 0, 0, 0, { color: VASES[i], h: 0.32 + (i % 2) * 0.08, urn: i % 2 === 1 }), { maxDist: 50, tier: 2 });
  return room.movable(t, x, y, z, room.R() * 3, { kind: 'breakable', breakable: true, lift: 0.18, radius: 0.25, s });
}

async function build(room, W) {
  materials(W);
  const GA = createGryArt(W);
  const k = room.k, f = room.f, d = room.d, R = rng('gryffindor');
  reserve(k, 65536, 80000); reserve(f, 262144, 300000); reserve(d, 65536, 60000);
  room.furnShadow = true;
  const ak = GA.live ? room.kit('gryart') : null;
  if (ak) room.kitCfg.gryart = { tier: 1, shadow: false, opts: { bindGroup: GA.bindGroup } };
  const inv = m4.invert(room.M);
  /** draw artwork with the same transform as `src` */
  const art = (src, name, fn) => {
    if (!ak) return fn(src, GA.mat(name), false);
    ak.push(m4.multiply(inv, src._m)); fn(ak, GA.mat(name), true); ak.pop();
  };
  art.live = GA.live; art.uv = atlasUV;

  // ------------------------------------------------------------ shell
  const S = A.buildShell(room);
  const st = room.stairs[0];
  const door = (room.doorways || [])[0];
  const doorDeg = door ? ((Math.atan2(door.l[2], door.l[0]) / D2R) + 360) % 360 : 151;
  const wins = S.holes.filter((h) => h.win);
  const bays = wins.map((h, i) => A.windowBay(room, h, { col: [PAL.crimson, PAL.wine, '#6e241c'][i % 3], pillows: [[['gry_damask', null], ['velvet', PAL.ochre], ['tartan', null]], [['velvet', PAL.mustard], ['gry_damask', null], ['wool', PAL.cream], ['velvet', PAL.wine]], [['tartan', null], ['gry_damask2', null], ['velvet', PAL.olive]]][i % 3] }));
  A.wainscot(room, A.freeArcs([[A.HEARTH, 13.5], [45, 8], [doorDeg, 7.2], ...bays.map((b) => [b.deg, 7.8])]));
  const BANNERS = [98.5, 138, 196.3, 253, 325];
  const roof = A.buildRoof(room, { noDrop: (b) => BANNERS.includes(b) });
  const H = A.buildHearth(room, art);
  const T = st ? A.buildTurret(room, st, art) : null;
  buildPassage(room, W);
  entrance(room, doorDeg);

  // ------------------------------------------------------------ placement helpers
  const rugs = new Rugs(f, art);
  const ground = (x, z) => rugs.heightAt(x, z) * 0.8;
  const put = (x, z, yaw, fn, r = 0.5, kit = f) => { if (r) { room.reserve(x, z, r); rugs.shade.push([x, z, r * 0.8]); } return room.build(kit, x, ground(x, z), z, yaw, fn); };
  const putF = (F, lx, lz, dy, fn, r) => { const [x, z] = F.p(lx, lz); return put(x, z, F.yaw + dy, fn, r); };
  const tpl = (name, fn) => { let c = null; return (kit) => kit.put(c || (c = cached(name, fn))); };
  const light = (x, y, z, i, r = 6, o = {}) => room.light(x, y, z, { i, r, color: WARM, vol: 0.25, ...o });
  const wallF = (deg, inset) => { const [x, z] = pol(deg, A.R0 - inset); return frame(x, z, Math.atan2(-x, -z)); };
  const candles = (x, y, z, fn, o = {}) => room.candles(d, x, y, z, o.yaw || 0, fn, o);
  const jit = (a = 0.1) => (R() - 0.5) * 2 * a;
  const onFloor = (x, z, yaw, fn) => room.build(d, x, ground(x, z), z, yaw, fn);
  const inward = (x, z, dy = 0) => frame(x, z, Math.atan2(-x, -z) + dy);

  // furniture catalogue
  const C = {
    wingR: tpl('wingR', (q) => G.easy(q, { style: 'wing', col: PAL.crimson, pipe: PAL.gold, pillows: [['gry_damask', null, PAL.gold]] })),
    wingG: tpl('wingG', (q) => G.easy(q, { style: 'wing', col: '#7a5e32', pipe: PAL.gold, pillows: [['velvet', PAL.wine, PAL.gold]] })),
    wingD: tpl('wingD', (q) => G.easy(q, { style: 'wing', mat: 'gry_damask3', col: null, pipe: PAL.gold, pillows: [['velvet', PAL.ochre]] })),
    clubR: tpl('clubR', (q) => G.easy(q, { style: 'club', col: PAL.brick, pillows: [['tartan', null]], scarf: true })),
    clubO: tpl('clubO', (q) => G.easy(q, { style: 'club', col: PAL.olive, pillows: [['gry_damask2', null]] })),
    clubW: tpl('clubW', (q) => G.easy(q, { style: 'club', col: PAL.wine, pillows: [['velvet', PAL.mustard]], throw: ['wool', PAL.cream] })),
    clubL: tpl('clubL', (q) => G.chester(q, { seats: 1, mat: 'gry_leather', top: 0.8, pillows: [['velvet', PAL.crimson]] })),
    clubL2: tpl('clubL2', (q) => G.chester(q, { seats: 1, mat: 'gry_oxblood', top: 0.8, throw: ['wool', PAL.cream] })),
    clubL3: tpl('clubL3', (q) => G.easy(q, { style: 'club', col: PAL.crimson, pillows: [['gry_damask2', null]] })),
    gran: tpl('gran', (q) => G.easy(q, { style: 'granny', mat: 'gry_damask', col: null, skirt: true, pipe: PAL.gold, pillows: [['velvet', PAL.wine]] })),
    gran2: tpl('gran2', (q) => G.easy(q, { style: 'granny', col: PAL.wine, skirt: true, pipe: PAL.gold, throw: ['tartan', null], throwSide: -1 })),
    gran3: tpl('gran3', (q) => G.easy(q, { style: 'granny', col: '#64402a', skirt: true, pipe: PAL.gold, pillows: [['wool', PAL.cream]] })),
    sofaL: tpl('sofaL', (q) => G.chester(q, { seats: 3, mat: 'gry_leather', pillows: [['velvet', PAL.crimson, PAL.gold], ['gry_damask', null], ['tartan', null]] })),
    sofaL2: tpl('sofaL2', (q) => G.chester(q, { seats: 3, mat: 'gry_oxblood', pillows: [['gry_damask2', null, PAL.gold], ['gry_damask', null]], throw: ['tartan', null], throwBack: true })),
    sofaV: tpl('sofaV', (q) => G.easy(q, { seats: 3, style: 'granny', col: PAL.crimson, skirt: true, pipe: PAL.gold, pillows: [['gry_damask2', null, PAL.gold], ['velvet', PAL.ochre], ['tartan', null]] })),
    sofa2: tpl('sofa2', (q) => G.chester(q, { seats: 2, mat: 'gry_tan', pillows: [['velvet', PAL.crimson], ['gry_damask', null]] })),
    sofa2v: tpl('sofa2v', (q) => G.easy(q, { seats: 2, style: 'club', col: '#6c5432', pillows: [['velvet', PAL.crimson, PAL.gold], ['tartan', null]] })),
    ott: tpl('ott', (q) => G.ottoman(q, { mat: 'gry_oxblood' })),
    ott2: tpl('ott2', (q) => G.ottoman(q, { mat: 'gry_velvet', col: PAL.ochre, w: 0.6, d: 0.45 })),
    poufR: tpl('poufR', (q) => G.pouf(q, { col: PAL.wine })),
    poufG: tpl('poufG', (q) => G.pouf(q, { col: PAL.ochre, trim: PAL.wine })),
    poufL: tpl('poufL', (q) => G.pouf(q, { mat: 'gry_leather', col: null })),
    side: tpl('side', (q) => G.sideTable(q)),
    side2: tpl('side2', (q) => G.sideTable(q, { wood: 'oak', r: 0.3, gallery: true })),
    lamp: tpl('lamp', (q) => G.shadeLamp(q, 0, 0, 0)),
    flamp: tpl('flamp', (q) => G.floorLamp(q)),
    low: tpl('low', (q) => G.lowTable(q, 1.25, 0.72)),
    low2: tpl('low2', (q) => G.lowTable(q, 1.25, 0.72, { wood: 'oak', top: 'tabletop' })),
  };
  const chairs = [0, 1, 2, 3].map((i) => tpl('ch' + i, (q) => G.woodChair(q, { kind: i % 3, wood: ['oak', 'oak_dark', 'walnut', 'oak'][i], seat: i % 2 ? PAL.crimson : i === 2 ? PAL.ochre : null })));
  let chi = 0; const chair = (x, z, yaw) => put(x, z, yaw, chairs[chi++ % 4], 0.3);
  const sideLamp = (x, z, i = 3, alt) => { put(x, z, R() * 3, alt ? C.side2 : C.side, 0.3); const y = ground(x, z) + 0.62; room.build(f, x, y, z, 0, C.lamp); if (i) light(x, y + 0.5, z, i, 5.5, { size: 0.3, flicker: 0.02 }); return y; };
  const stand = (x, z, i = 4) => { room.reserve(x, z, 0.3); const r = candles(x, ground(x, z), z, C.flamp); if (i) r.lights.push(light(x, 2.1, z, i, 6.5, { size: 0.5, color: CANDLE })); };
  const floorCush = (x, z, yaw, m, c) => { G.cushion(f, x, ground(x, z) + 0.09, z, 0.62, m === 'velvet' ? 'gry_velvet' : m, c, [0, R() * 3, 0], { t: 0.22 }); room.seat(x, 0, z, yaw, 'floor', 0.18); };
  const news = (x, y, z, yaw) => art(d, 'atlas', (q, m, live) => q.tf(x, y + 0.004, z, yaw, () => G.paper(q, 0, 0, 0, 0, { mat: m, crop: live ? atlasUV('news') : [0, 0, 1, 1], w: 0.26, h: 0.33 })));

  // large under-rugs first so the cluster rugs lie on top
  rugs.round(0.0, -0.6, 3.4, '@roundel', { rot: 1, t: 0.95 });

  // ============================================================ A. the hearth
  const [hox, hoz] = H.L(0, 0);
  const HF = frame(hox, hoz, H.yaw);
  {
    const at = (x, z) => HF.p(x, z);
    let [x, z] = at(-0.3, 5.2); rugs.rect(x, z, 6.0, 5.0, HF.yaw + 0.03, 'art_rug_red2', { t: 0.9 });
    [x, z] = at(-0.1, 3.6); rugs.rect(x, z, 3.2, 2.0, HF.yaw - 0.05, 'art_rug_warm', { t: [0.85, 0.75, 0.7], singe: [0.5, 1.05, 1.2] });
    [x, z] = at(-0.9, 7.3); rugs.rect(x, z, 2.3, 3.1, HF.yaw + PI / 2 + 0.14, '@kilim');
    // the best chairs
    putF(HF, -2.3, 3.5, 2.0, C.wingR, 0.6);
    putF(HF, 2.25, 3.45, -2.05, C.wingG, 0.6);
    putF(HF, -1.5, 3.75, 1.95, C.ott2, 0.3);
    // facing sofas
    putF(HF, -2.4, 5.75, PI / 2 + 0.1, C.sofaL, 1.0);
    putF(HF, 2.05, 5.5, -PI / 2 - 0.25, C.sofa2, 0.9);
    putF(HF, -0.2, 5.6, PI / 2 + 0.05, tpl('lowL', (q) => G.lowTable(q, 1.5, 0.85)), 0.7);
    putF(HF, -1.5, 7.7, PI - 0.55 + 0.0, C.poufL, 0.35);
    putF(HF, 0.9, 7.3, PI - 0.45, C.poufR, 0.35);
    [x, z] = at(-3.05, 4.2); sideLamp(x, z, 0);
    [x, z] = at(2.75, 4.3); put(x, z, 0, C.side2, 0.3);
    iGoblet(room, x + 0.05, ground(x, z) + 0.62, z); iBook(room, x - 0.08, ground(x, z) + 0.62, z + 0.1);
    [x, z] = at(0.95, 3.75); floorCush(x, z, HF.yaw + PI - 0.3, 'gry_damask', null);
    [x, z] = at(-0.6, 3.5); floorCush(x, z, HF.yaw + PI + 0.2, 'velvet', PAL.ochre);
    const ty = ground(...at(-0.2, 5.6)) + 0.44;
    [x, z] = at(-0.2, 5.6);
    room.build(d, x, ty, z, HF.yaw + 0.05, (q) => {
      G.teaSet(q, 0.05, 0, 0.35, 1.4); G.sweets(q, -0.15, 0, -0.15);
      G.openBook(q, 0.12, 0, -0.45, { rot: 1.3 }); G.paper(q, -0.2, 0, 0.05, 0.4); G.wand(q, 0.25, 0, 0.0);
      G.stack(q, 0, -0.33, 0.3, 3); G.stack(q, 0.05, -0.33, -0.35, 2);
    });
    [x, z] = at(-0.4, 5.05); candles(x, ty, z, (q) => G.pillarCandles(q, 0, 0, 0, 3, 0.8));
    [x, z] = at(0.1, 5.55); iGoblet(room, x, ty, z);
    // homework abandoned on the hearthrug
    [x, z] = at(0.2, 3.95); onFloor(x, z, 0.6, (q) => { G.openBook(q, 0, 0, 0, { rot: 0.3 }); G.paper(q, 0.35, 0, 0.1, 1); G.paper(q, -0.3, 0, 0.2, 2); G.stack(q, 0.1, 0, -0.4, 3); });
    [x, z] = at(1.3, 2.95); G.slippers(d, x, ground(x, z), z, HF.yaw + 0.4);
    [x, z] = at(-2.3, 7.4); G.satchel(d, x, ground(x, z), z, 1.0);
    [x, z] = at(1.75, 6.6); G.knitting(d, x, ground(x, z), z);
    for (const s of [-1, 1]) { const p = H.W3(s * 2.45, H.mantel, H.mz); candles(p[0], p[1], p[2], (q) => G.candelabra(q, 0.5, 4)); }
    { const p = H.W3(-0.85, H.mantel, H.mz + 0.18); candles(...p, (q) => G.pillarCandles(q, 0, 0, 0, 3, 0.9)); }
    { const p = H.W3(0.2, H.mantel, H.mz + 0.2); iVase(room, ...p, 0.6); }
    putF(HF, -3.25, 1.3, PI / 2 - 0.15, (q) => { G.logStack(q, 1.0, 6, 0.5); q.mark('col', 0, 0, 0, { sx: 1.0, sy: 0.9, sz: 0.55 }); }, 0.6);
    putF(HF, 3.35, 1.3, 0, (q) => G.logBasket(q), 0.4);
    // warm wash on the overmantel
    H.lights.push(light(...H.W3(0, 3.5, 3.6), 3.5, 5, { color: [1, 0.6, 0.32], size: 0.8, vol: 0, mode: 'fire' }));
    for (const [a, b] of [[-2.3, 3.5], [2.25, 3.45]]) {
      const [sx, sz] = at(a, b), p = room.W(sx, 0.5, sz);
      const seat = room.seats.find((q) => Math.hypot(q.pos[0] - p[0], q.pos[2] - p[2]) < 0.4);
      room.item({ kind: 'seat', position: p, radius: 0.45, state: { seat }, prompt: '坐下 Sit', actions: { use: () => true } });
    }
  }

  // ============================================================ B. long homework table (north-east)
  {
    const [cx, cz] = pol(-50, 6.9);
    const F = inward(cx, cz, 0.12);
    rugs.rect(cx, cz, 5.8, 3.8, F.yaw + 0.05, 'art_rug_red', { t: [0.85, 0.78, 0.76] });
    const L = 3.6, D = 1.15;
    putF(F, 0, 0, 0, (q) => G.refectory(q, L, D), 1.5);
    const y = ground(cx, cz) + 0.77;
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const lx = -1.15 + i * 1.15 + jit(0.08), out = (i === 1 && s > 0) ? 0.35 : R() * 0.12;
      const [x, z] = F.p(lx, s * (D / 2 + 0.22 + out)), yaw = F.yaw + (s > 0 ? PI : 0) + jit(0.18) + (out > 0.3 ? 0.4 : 0);
      if (i === 2 && s > 0) iChair(room, x, z, yaw, 'oak', PAL.crimson, ground(x, z)); else chair(x, z, yaw);
      if (i === 0 && s > 0) room.build(f, x, ground(x, z), z, yaw, (q) => G.robeOnChair(q));
      const [hx, hz] = F.p(lx, s * 0.3);
      if (!(i === 1 && s < 0)) G.homework(d, hx, y, hz, F.yaw + (s > 0 ? 0 : PI), { v: (i * 2 + (s > 0 ? 1 : 0)) % 4, edge: D / 2 - 0.3 });
    }
    for (const s of [-1, 1]) putF(F, s * (L / 2 + 0.32), jit(0.05), -s * PI / 2 + jit(0.15), tpl('carver', (q) => G.carver(q)), 0.35);
    room.build(d, cx, y, cz, F.yaw, (q) => {
      G.stack(q, -0.1, 0, -0.3, 5); G.stack(q, 0.25, 0, -0.25, 3); P.cauldron(q, -0.55, 0, 0.0, 0.13, { mat: 'pewter' });
      G.fruit(q, 0.6, 0, 0.02); for (let i = 0; i < 4; i++) P.scroll(q, -1.6 + (i % 2) * 0.06, (i >> 1) * 0.045, -0.05 + (i % 2) * 0.05, { rot: 1.4 + i * 0.1 });
      P.bottle(q, 1.6, 0, 0.1, { flask: true, color: '#6a2a1a', s: 0.8 }); P.bottle(q, 1.68, 0, -0.05, { color: '#3a4a2a', s: 0.7 });
    });
    let [x, z] = F.p(-0.95, 0); candles(x, y, z, (q) => G.candelabra(q, 0.36, 3));
    [x, z] = F.p(0.95, 0); candles(x, y, z, (q) => G.pillarCandles(q, 0, 0, 0, 3));
    [x, z] = F.p(0.0, -0.05); iBook(room, x, y, z); [x, z] = F.p(1.55, 0.35); iGoblet(room, x, y, z); [x, z] = F.p(-1.5, 0.38); iJug(room, x, y, z);
    [x, z] = F.p(-0.6, 1.3); G.satchel(d, x, ground(x, z), z, F.yaw + 0.5); [x, z] = F.p(1.9, -1.0); G.satchel(d, x, ground(x, z), z, 2);
    [x, z] = F.p(0.5, 1.35); G.crumple(d, x, ground(x, z), z); G.crumple(d, x + 0.3, ground(x, z), z + 0.1);
    hang(room, cx, cz, 2.7, roof, 'corona');
    light(cx, 2.5, cz, 8, 8, { size: 0.7, flicker: 0.04 });
  }

  // ============================================================ C. chess corner by the south window
  {
    const [cx, cz] = pol(84, 8.3);
    const F = inward(cx, cz, PI / 2 + 0.2);
    rugs.round(cx, cz, 2.0, 'art_rug_round_red', { rot: 0.4, t: [0.72, 0.68, 0.68] });
    putF(F, 0, 0, 0, (q) => G.chessTable(q), 0.5);
    putF(F, 0.03, 0.98, PI + 0.08, C.clubL2, 0.55);
    putF(F, -0.05, -0.98, -0.1, C.gran3, 0.55);
    putF(F, -1.15, 0.25, PI / 2, C.poufG, 0.35);
    const [x, z] = F.p(0.36, 0.3); iGoblet(room, x, ground(cx, cz) + 0.72, z);
    const [lx, lz] = F.p(1.0, -0.75); stand(lx, lz, 3.5);
    room.item({ kind: 'prop', position: room.W(cx, 0.8, cz), radius: 0.4, state: {}, prompt: '下棋 Play wizard chess', actions: { use: () => { room.ctx.events.emit('audio:play', { name: 'knock', position: room.W(cx, 0.8, cz), volume: 0.6 }); room.ctx.events.emit('fx:burst', { kind: 'dust', position: room.W(cx, 0.85, cz) }); } } });
  }

  // ============================================================ D. south lounge
  {
    const [cx, cz] = pol(121, 6.9);
    const F = inward(cx, cz, -0.1);
    rugs.rect(cx, cz, 5.0, 4.2, F.yaw + 0.08, 'art_rug_red', { t: [0.82, 0.76, 0.74], flip: true });
    let [x, z] = F.p(0.7, 1.2); rugs.rect(x, z, 2.0, 2.7, F.yaw + 1.2, 'art_rug_warm', { t: 0.8 });
    putF(F, 0, -1.3, 0.04, C.sofaV, 1.1);
    putF(F, -2.0, 0.3, PI / 2 - 0.35, C.gran, 0.6);
    putF(F, 1.95, 0.45, -PI / 2 + 0.45, C.clubR, 0.6);
    putF(F, 0, 0.2, 0.1, C.low2, 0.6);
    putF(F, 0.55, 1.5, 0.3, C.ott, 0.35);
    [x, z] = F.p(-1.75, -1.25); sideLamp(x, z, 3.5, true);
    [x, z] = F.p(1.75, -1.2); put(x, z, 0, C.side, 0.3); G.stack(d, x, ground(x, z) + 0.62, z, 3);
    const ty = ground(...F.p(0, 0.2)) + 0.44; [x, z] = F.p(0, 0.2);
    room.build(d, x, ty, z, F.yaw + 0.1, (q) => { G.cards(q, -0.25, 0, 0); G.stack(q, 0.38, 0, -0.1, 3); G.mug(q, 0.1, 0, 0.2); G.mug(q, -0.5, 0, -0.2); });
    [x, z] = F.p(0.08, 0.08); news(x, ty, z, F.yaw + 0.5);
    [x, z] = F.p(0.45, 0.42); iBook(room, x, ty, z);
    [x, z] = F.p(-0.7, 1.5); floorCush(x, z, F.yaw + PI + 0.4, 'velvet', PAL.wine);
    [x, z] = F.p(-1.35, 1.3); G.satchel(d, x, ground(x, z), z, 4);
  }

  // ============================================================ E. reading nook, west window
  {
    const [cx, cz] = pol(176, 8.9);
    const F = inward(cx, cz);
    rugs.round(cx, cz, 1.8, 'art_rug_braid', { t: [0.7, 0.58, 0.52] });
    putF(F, -1.15, -0.2, 0.75, C.wingD, 0.6);
    putF(F, 1.2, 0.0, -0.95, C.gran2, 0.6);
    putF(F, 0.5, 0.8, -0.9, C.ott2, 0.3);
    let [x, z] = F.p(-0.1, -0.8); sideLamp(x, z, 3);
    [x, z] = F.p(-1.95, 0.5); G.stack(d, x, ground(x, z), z, 7, { s: 1.2 }); G.stack(d, x + 0.1, ground(x, z), z + 0.35, 4);
    [x, z] = F.p(-0.35, 0.6); iBook(room, x, ground(x, z) + 0.01, z);
    [x, z] = F.p(2.1, -0.5); put(x, z, 0, (q) => P.globe(q, { r: 0.28 }), 0.4);
  }

  // ============================================================ F. round study table (north)
  {
    const [cx, cz] = [-1.2, -7.6];
    rugs.round(cx, cz, 2.3, '@roundel', { rot: 2, t: 0.9 });
    put(cx, cz, 0, (q) => G.roundTable(q, 0.85, { wood: 'walnut' }), 0.9);
    const y = ground(cx, cz) + 0.76;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3 + jit(0.12), rr = 1.15 + R() * 0.15 + (i === 3 ? 0.25 : 0), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, yaw = faceTo(x, z, cx, cz) + jit(0.2);
      if (i === 1) iChair(room, x, z, yaw, 'walnut', PAL.crimson, ground(x, z)); else chair(x, z, yaw);
      if (i !== 3) G.homework(d, cx + Math.cos(a) * 0.52, y, cz + Math.sin(a) * 0.52, yaw + PI, { v: [0, 1, 3, 0, 1][i] });
    }
    candles(cx, y, cz, (q) => G.candelabra(q, 0.4, 4));
    iGoblet(room, cx + 0.25, y, cz + 0.2); iBook(room, cx + Math.cos(0.3 + 3 * TAU / 5) * 0.55, y, cz + Math.sin(0.3 + 3 * TAU / 5) * 0.55);
    G.satchel(d, cx + 1.5, ground(cx + 1.5, cz + 0.9), cz + 0.9, 1);
    hang(room, cx, cz, 2.65, roof, 'lamp');
    light(cx, 2.4, cz, 6, 7.5, { size: 0.5 });
  }

  // ============================================================ G. foreground lounge on the right of the main view
  {
    const [cx, cz] = [-5.0, -0.9];
    const F = frame(cx, cz, faceTo(cx, cz, 3, -4.5));
    rugs.rect(cx, cz, 4.4, 3.6, F.yaw - 0.08, 'art_rug_red2', { t: 0.85, flip: true });
    putF(F, 0, -1.15, 0, C.sofaL2, 1.1);
    putF(F, 0.1, 0.3, -0.06, C.low, 0.6);
    putF(F, -1.85, 0.55, PI / 2 + 0.4, C.clubO, 0.6);
    putF(F, 1.7, 0.6, -PI / 2 - 0.5, C.ott, 0.35);
    let [x, z] = F.p(-1.75, -1.2); sideLamp(x, z, 3, true);
    const ty = ground(...F.p(0.1, 0.3)) + 0.44; [x, z] = F.p(0.1, 0.3);
    room.build(d, x, ty, z, F.yaw - 0.06, (q) => { G.chess(q, -0.22, 0, 0, 0.1, 0.9); G.stack(q, 0.38, 0, -0.12, 4); G.mug(q, 0.3, 0, 0.2); G.stack(q, -0.3, -0.33, 0, 2); });
    [x, z] = F.p(0.6, 0.45); iGoblet(room, x, ty, z, 'silver');
    [x, z] = F.p(1.65, -1.35); G.stack(d, x, ground(x, z), z, 5, { s: 1.1 });
    [x, z] = F.p(-0.75, 1.15); G.satchel(d, x, ground(x, z), z, 2.2);
  }

  // ============================================================ H. gobstones circle in the left foreground
  {
    const [gx, gz] = [-3.9, -4.9];
    rugs.rect(gx, gz, 2.4, 3.0, 0.7, '@kilim', { t: 0.85 });
    G.gobstones(d, gx, ground(gx, gz) + 0.004, gz);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5, x = gx + Math.cos(a) * 0.8, z = gz + Math.sin(a) * 0.8; floorCush(x, z, faceTo(x, z, gx, gz), ['velvet', 'gry_damask', 'tartan'][i], [PAL.crimson, null, null][i]); }
    const [bx, bz] = [gx - 0.9, gz - 0.9]; G.stack(d, bx, ground(bx, bz), bz, 5, { s: 1.2 });
    const [ox, oz] = [gx + 1.1, gz + 0.3]; onFloor(ox, oz, 1, (q) => { G.openBook(q, 0, 0, 0, {}); G.paper(q, 0.3, 0, 0.15, 0.7); });
  }

  // ============================================================ J. centre of the room
  {
    const [cx, cz] = [-0.3, -3.0];
    rugs.rect(cx, cz, 3.6, 3.0, 0.35, 'art_rug_warm', { t: [0.8, 0.74, 0.72] });
    put(cx, cz, 0.3, (q) => G.centreTable(q, 0.8, 0.6), 0.8);
    const y = ground(cx, cz) + 0.6;
    room.build(d, cx, y, cz, 0.4, (q) => { G.fruit(q, 0.3, 0, 0.25); G.stack(q, -0.35, 0, 0.2, 4); G.openBook(q, 0.1, 0, -0.4, { rot: 2.8 }); G.mug(q, -0.45, 0, -0.2); G.stack(q, 0.1, -0.44, 0, 3); });
    candles(cx, y, cz, (q) => G.pillarCandles(q, 0, 0, 0, 3, 1.1));
    iVase(room, cx - 0.1, y, cz - 0.45, 0.9);
    const ring = (a, r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    let [x, z] = ring(0.1, 1.75); put(x, z, faceTo(x, z, cx, cz) + 0.1, C.sofa2v, 0.9);
    [x, z] = ring(3.3, 1.7); put(x, z, faceTo(x, z, cx, cz) - 0.1, C.clubL3, 0.6);
    [x, z] = ring(5.0, 1.65); put(x, z, faceTo(x, z, cx, cz) + 0.2, C.clubW, 0.6);
    [x, z] = ring(1.45, 1.35); put(x, z, faceTo(x, z, cx, cz), C.poufG, 0.35);
    [x, z] = ring(2.3, 1.4); G.bedroll(d, x, ground(x, z), z, 0.8);
  }

  // ============================================================ I. small writing table between hearth and refectory
  {
    const [tx, tz] = pol(-21, 8.9);
    const F = inward(tx, tz, 0.3);
    rugs.rect(tx, tz, 2.3, 2.9, F.yaw + 1.4, 'art_rug_warm', { t: [0.8, 0.72, 0.7] });
    putF(F, 0, 0, 0, (q) => G.roundTable(q, 0.55, { wood: 'oak' }), 0.6);
    const y = ground(tx, tz) + 0.76;
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, [x, z] = F.p(Math.cos(a) * 0.85, Math.sin(a) * 0.85); if (i === 0) iStool(room, x, z, 'oak', ground(x, z)); else chair(x, z, faceTo(x, z, tx, tz) + jit(0.2)); }
    room.build(d, tx, y, tz, 0.5, (q) => { G.homework(q, 0, 0, 0.22, 0, { v: 0 }); G.teaSet(q, 0, 0, -0.22, 0.3); });
    iJug(room, tx + 0.38, y, tz + 0.05);
  }

  // ============================================================ K. pair of chairs under the north-west window
  {
    const [cx, cz] = pol(226, 9.0);
    const F = inward(cx, cz, 0.3);
    rugs.round(cx, cz, 1.6, 'art_rug_braid', { t: [0.7, 0.58, 0.52], rot: 1 });
    putF(F, -0.9, 0, 1.1, C.clubL, 0.6);
    putF(F, 0.95, 0.2, -1.2, C.gran, 0.6);
    const [x, z] = F.p(0, -0.5); sideLamp(x, z, 0);
    const [bx, bz] = F.p(0.1, 0.9); G.butterbeer(d, bx, ground(bx, bz), bz, 0.5);
  }

  // runners
  { const [x, z] = pol(doorDeg, 7.7); rugs.rect(x, z, 1.5, 6.4, Math.atan2(x, z), 'art_runner', { tile: true, t: 0.8 }); }
  if (T) { const [x, z] = T.P2(st.a, T.Ro + 1.45); rugs.rect(x, z, 1.8, 2.2, Math.atan2(Math.cos(st.a), Math.sin(st.a)) + 0.05, 'art_rug_red2', { t: 0.8 }); }
  // ============================================================ L. a pair of reading chairs south of the crossing
  {
    const [cx, cz] = [0.6, 4.3];
    const F = frame(cx, cz, faceTo(cx, cz, 0, 0) + 0.1);
    rugs.rect(cx, cz, 3.0, 2.4, F.yaw + 0.1, '@kilim', { t: 0.85 });
    putF(F, -0.85, -0.2, 0.55, C.clubL, 0.6);
    putF(F, 0.9, -0.1, -0.6, C.wingD, 0.6);
    const [x, z] = F.p(0.05, -0.75); put(x, z, 0, C.side, 0.3);
    candles(x, ground(x, z) + 0.62, z, (q) => G.stick(q, 0.26));
    const [bx, bz] = F.p(0.1, 0.6); onFloor(bx, bz, 0.4, (q) => { G.stack(q, 0, 0, 0, 5, { s: 1.2 }); G.openBook(q, 0.4, 0, 0.1, { rot: 1 }); });
  }

  // ------------------------------------------------------------ walls
  dressWalls(room, W, { art, put, wallF, candles, light, C, GA });

  // central corona
  room.build(f, 0, 3.15, 0, 0.2, (q) => G.corona(q, { r: 1.15, n: 14, drop: roof.hub - 3.15 }));
  light(0, 2.9, 0, 7, 10, { size: 1.2, flicker: 0.04 });

  // banners hung from the ring beam
  for (const deg of BANNERS) {
    const [x, z] = pol(deg, roof.ring2 - 0.35);
    room.build(f, x, roof.sofAt(roof.ring2) - 0.1, z, Math.atan2(-x, -z), (q) => {
      const w = 0.8, h = GA.live ? 1.6 : 1.9;
      art(q, 'banner', (a, m) => P.banner(a, w, h, m, { sway: 0.35, rod: false, nu: 6, nv: 10, tail: 'v' }));
      q.m('gry_brass'); q.rod([-w / 2 - 0.08, 0.01, 0], [w / 2 + 0.08, 0.01, 0], 0.018, 6);
      for (const s of [-1, 1]) { q.ball(s * (w / 2 + 0.1), 0.01, 0, 0.035, 1, 6); q.rod([s * 0.3, 0, 0], [s * 0.3, 0.3, -0.3], 0.008, 4); }
    });
  }

  rugs.build();

  if (T) {
    const [x, z] = T.P2(st.a, T.Ro + 1.1); light(x, 2.6, z, 4, 6, { size: 0.6 });
    const [ix, iz] = T.P2(st.a + 1.5, 1.3); light(ix, 2.4, iz, 3.5, 4.5, { size: 0.4, mode: 'torch', vol: 0 });
  }
  // daylight
  for (const b of bays) {
    const [x, z] = b.L(0, 1.8); room.light(x, 2.5, z, { i: 9, r: 9, mode: 'day', size: 1.8, flicker: 0, vol: 0.2 });
    if (b.n[1] > 0.3 || b.n[0] < -0.95) {
      const [ax, az] = b.L(0, -0.8), [bx, bz] = b.L(0.8, 5.0);
      room.shaft([ax, 3.2, az], [bx, 0, bz], { rx: 0.8, rz: 1.1, i: W.rx ? 0.025 : 0.06, mode: 0, color: [1, 0.88, 0.7] });
    }
  }
  // keep the daylight fill warm
  const base = { top: room.look.top.slice(), bot: room.look.bot.slice() };
  const upd = (dt, t, jump) => {
    const w = room.ctx.world, dl = saturate(w.daylight || 0) * (1 - (w.weather?.overcast || 0) * 0.4);
    const g = dl * (W.rx ? 1 : 1.5) / Math.max(0.4, 0.4 + 0.6 * room.level);
    room.look.top = [base.top[0] + 0.05 * g, base.top[1] + 0.042 * g, base.top[2] + 0.032 * g];
    room.look.bot = [base.bot[0] + 0.05 * g, base.bot[1] + 0.036 * g, base.bot[2] + 0.022 * g];
    if (jump) W.writeLook?.(room);
  };
  upd(0, 0, false); room.updaters.push(upd);

  // the first spawn is where visitors arrive: just inside the portrait hole, facing the fire
  for (const [x, z] of [[-6.8, 3.9], [0, 0], [-1.6, 1.2], [1.6, 0.6], [2.4, 2.9], [-1.6, 2.6], [2.9, -1.9], [-2.2, -0.2], [-2.6, -5.6]]) room.spawn(x, 0, z, faceTo(x, z, ...H.L(0, 1.5)));
  clearCache();
  if (room.ctx.isCapture) await GA.ready;
}

function hang(room, x, z, y, roof, kind) {
  const r = Math.hypot(x, z), top = roof.deckAt(r);
  const a = Math.atan2(z, x), tx = -Math.sin(a), tz = Math.cos(a);
  room.k.m('gry_beam'); room.k.bar([x - tx * 0.6, top - 0.1, z - tz * 0.6], [x + tx * 0.6, top - 0.1, z + tz * 0.6], 0.18, 0.2);
  if (kind === 'lamp') room.build(room.f, x, y, z, 0, (q) => G.hangLamp(q, { s: 1.5, drop: top - y - 0.15 }));
  else room.build(room.f, x, y, z, 0.3, (q) => G.corona(q, { r: 0.7, n: 8, drop: top - y - 0.15 }));
}

function entrance(room, deg) {
  const k = room.k, f = room.f;
  const out = hoop(EXIT.r, EXIT.cy);
  A.onCurve(room, k, deg, A.R0, 0, () => {
    const R = rng('ent'), n = 17, a0 = Math.asin(-EXIT.cy / EXIT.r);
    for (let i = 0; i < n; i++) {
      const b0 = PI - a0 - ((PI - 2 * a0) * i) / n, b1 = PI - a0 - ((PI - 2 * a0) * (i + 1)) / n, e = 0.01, key = i === 8;
      const ro = EXIT.r + (key ? 0.42 : 0.3 + (i % 2) * 0.08);
      const q = (a, r) => [Math.cos(a) * r, Math.max(0, EXIT.cy + Math.sin(a) * r)];
      k.m('gry_trim', 0.85 + R() * 0.15);
      k.slab([q(b0 - e, EXIT.r - 0.01), q(b0 - e, ro), q((b0 + b1) / 2, ro), q(b1 + e, ro), q(b1 + e, EXIT.r - 0.01), q((b0 + b1) / 2, EXIT.r - 0.01)], -0.1, key ? 0.2 : 0.14, { bevel: 0.025 });
    }
    k.m('gry_trim'); k.archMould(out, [[-0.02, -0.3], [-0.02, 0.12], [0.03, 0.18], [0.09, 0.18], [0.12, 0.12]], 0);
  });
  A.onWall(f, deg, A.R0, 0, () => {
    f.tf(0, 3.45, 0.06, 0, () => G.armsTrophy(f, 0.9));
    for (const s of [-1, 1]) {
      f.tf(s * 1.72, 0.02, 0.32, 0, () => {
        G.cloth(f, 'gry_velvet', '#641614');
        const g = (v) => 0.38 + 0.62 * Math.min(1, Math.abs(v - 0.4) / 0.6) ** 0.9 * (v < 0.4 ? 0.8 : 1);
        curtain(f, 0.8, 2.7, { folds: 5, amp: 0.05, nv: 10, gather: g, shift: (v) => s * 0.4 * (1 - g(v)) });
        G.cloth(f, 'cloth', PAL.gold); f.torus(s * 0.25, 1.08, 0, 0.16, 0.02, 12, 4, { sz: 0.7 });
        tassel(f, s * 0.14, 1.06, 0.1, 1.1);
      });
    }
    f.m('gry_brass'); f.rod([-2.2, 2.75, 0.32], [2.2, 2.75, 0.32], 0.022, 6);
    for (const s of [-1, 1]) { f.ball(s * 2.23, 2.75, 0.32, 0.05, 1, 8); f.rod([s * 2.0, 2.75, 0.32], [s * 2.0, 2.75, -0.25], 0.015, 4); }
  });
}

function dressWalls(room, W, X) {
  const { art, put, wallF, candles, light, C, GA } = X;
  const f = room.f, d = room.d;
  const wall = (deg, inset, fn, r = 0.6, dx = 0, dyaw = 0) => { const F = wallF(deg, inset); const [x, z] = F.p(dx, 0); put(x, z, F.yaw + dyaw, fn, r); return F.sub(dx, 0, dyaw); };
  const mount = (deg, y, fn, inset = 0.02, dx = 0) => { const F = wallF(deg, inset); const [x, z] = F.p(dx, 0); return room.build(f, x, y, z, F.yaw, fn); };
  const sc = cached('sconce', (q) => G.wallSconce(q));
  const sconce = (deg, y = 2.1, i = 0) => { const [x, z] = pol(deg, A.R0 - 0.3); const r = room.candles(f, x, y, z, Math.atan2(-x, -z), (q) => q.put(sc)); if (i) { const [lx, lz] = pol(deg, A.R0 - 1.0); r.lights.push(light(lx, y + 0.4, lz, i, 6, { color: CANDLE, size: 0.35 })); } return r; };
  const pic = (deg, y, w, h, name, o = {}) => mount(deg, y, (q) => {
    if (name.startsWith('#')) { G.picture(q, w, h, 'black', o); art(q, 'atlas', (a, m, live) => { a.m(m); artQuad(a, -w / 2, -h / 2, w / 2, h / 2, 0.034, live ? atlasUV(name.slice(1)) : [0, 0, 1, 1]); }); }
    else G.picture(q, w, h, name, o);
  }, o.inset ?? 0.06, o.dx || 0);

  // --- notice board
  mount(108.2, 2.25, (q) => { G.noticeBoard(q, 2.1, 1.4, { custom: GA.live }); if (GA.live) art(q, 'notices', (a, m) => { a.m(m); artQuad(a, -1.05, -0.7, 1.05, 0.7, 0.063); }); }, 0.08);
  { const F = wall(108.2, 0.45, (q) => P.bench(q, 1.6, { wood: 'oak_dark', mark: false }), 0.5); const [x, z] = F.p(0.4, 0); G.stack(d, x, 0.45, z, 3); const [a, b] = F.p(-0.4, 0); iBook(room, a, 0.45, b); }
  { const [x, z] = pol(108, A.R0 - 1.8); light(x, 2.9, z, 3.5, 5, { size: 0.6, vol: 0 }); }

  // --- tapestry over a sideboard with the gramophone
  hanging(room, art, 128, 1.5, 3.1, 2.07, '@arms');
  { const F = wall(128, 0.45, (q) => P.cabinet(q, 1.8, 0.95, { wood: 'walnut', d: 0.5 }), 0.8);
    let [x, z] = F.p(-0.5, 0); G.gramophone(d, x, 0.95, z, F.yaw + 0.4);
    [x, z] = F.p(0.6, 0); candles(x, 0.95, z, (q) => G.stick(q, 0.3));
    [x, z] = F.p(0.15, 0.05); iJug(room, x, 0.95, z); [x, z] = F.p(0.35, -0.08); iGoblet(room, x, 0.95, z); }

  // --- entrance flanks
  wall(161.5, 0.95, (q) => G.coatStand(q), 0.35);
  wall(141.6, 0.85, (q) => { P.trunk(q, { col: true }); }, 0.5, 0, 0.1);
  sconce(138, 2.15, 3.5); sconce(164.5, 2.15, 0);
  sconce(196.3, 2.15, 0);

  // --- longcase clock and pictures
  let pivot;
  { const F = wall(235.5, 0.4, (q) => { pivot = G.longcase(q); }, 0.45);
    const t = W.tpl('gry_pendulum', (q) => G.pendulum(q));
    const [x, z] = F.p(pivot[0], pivot[2]), p = room.W(x, pivot[1], z); let ref = null;
    room.inst(t, x, pivot[1], z, F.yaw, 1, { dynamic: true, tag: 'pend', ref: (b, i) => { ref = [b, i]; } });
    const yaw = F.yaw + room.yaw;
    room.updaters.push((dt, time) => { if (ref) ref[0].setMatrix(ref[1], m4.compose(p, [0, yaw, Math.sin(time * PI) * 0.12])); });
    room.item({ kind: 'prop', position: room.W(x, 2.2, z), radius: 0.4, state: {}, prompt: '敲钟 Chime the clock', actions: { use: () => { room.ctx.events.emit('audio:play', { name: 'bell', position: p, volume: 0.25, rate: 1.6 }); } } });
  }
  hanging(room, art, 245.5, 1.6, 2.2, 2.2, '@wood');
  wall(245.5, 0.5, (q) => G.settle(q, 1.7, { pillows: [['gry_damask', null], ['velvet', PAL.ochre]] }), 0.8);

  // --- great tapestry
  hanging(room, art, 265, 1.45, 3.9, 2.6, '@knight');
  { const F = wall(265, 0.42, (q) => P.cabinet(q, 2.2, 0.85, { wood: 'oak_dark', d: 0.48, drawers: 3 }), 0.9);
    let [x, z] = F.p(0, 0); G.trophy(d, x, 0.85, z, 0.9);
    for (const s of [-1, 1]) { [x, z] = F.p(s * 0.8, 0); candles(x, 0.85, z, (q) => G.stick(q, 0.28)); }
    [x, z] = F.p(0.4, 0.05); iVase(room, x, 0.85, z, 0.8); }
  sconce(253, 2.15, 3.5); sconce(277, 2.15, 0);

  // --- library
  wall(289, 0.22, (q) => G.shelves(q, 3.4, 2.9), 1.2);
  { const F = wallF(289, 0.75); const [x, z] = F.p(0.9, 0.5); room.build(f, x, 0, z, F.yaw, (q) => P.ladder(q, 2.9, { lean: 0.2, wood: 'oak' }));
    const [a, b] = F.p(-1.3, 0.5); G.stack(d, a, 0, b, 8, { s: 1.3 }); G.stack(d, a + 0.35, 0, b + 0.1, 5, { s: 1.2 });
    const [u, v] = F.p(-0.6, -0.1); iBook(room, u, 0.775, v); }
  mount(289, 4.05, (q) => G.crestShield(q, 0.6, 0.72), 0.05);

  // --- tapestry and writing desk
  hanging(room, art, 313, 1.55, 3.4, 2.5, 'art_tap_red');
  { const F = wall(310, 0.6, (q) => P.desk(q, { wood: 'mahogany' }), 0.8);
    let [x, z] = F.p(0, 0.1); G.homework(d, x, 0.782, z, F.yaw, { v: 1 });
    [x, z] = F.p(0.55, -0.15); room.build(f, x, 0.78, z, 0, C.lamp);
    [x, z] = F.p(0.05, 0.7); iChair(room, x, z, F.yaw + PI + 0.2, 'mahogany', PAL.crimson); }
  wall(319.5, 0.5, (q) => G.owlPerch(q), 0.3);
  sconce(301, 2.15, 3.5);

  // --- quidditch corner
  wall(331.5, 0.15, (q) => G.broomRack(q), 0.7);
  pic(331.5, 2.75, 1.5, 0.98, '#tactics', { frameMat: 'oak', frame: 0.07 });
  pic(341, 2.6, 0.9, 1.2, '#poster', { dx: -0.55 });
  pic(341, 2.5, 0.8, 0.65, '#plaque', { dx: 0.65, frameMat: 'oak_dark' });
  { const F = wall(341, 0.55, (q) => G.quidditchCrate(q), 0.6, 0.1, -0.1); const [x, z] = F.p(-1.0, 0.3); G.quaffle(d, x, 0, z); }
  sconce(325, 2.15, 0); sconce(350, 2.15, 3);

  // --- wall clock above the notice board, and the narrow pier by the turret
  mount(108.2, 3.95, (q) => G.wallClock(q, 0.36), 0.04);
  hanging(room, art, 69.5, 1.55, 1.2, 1.71, '@tree', { alt: true });
}

export default {
  prewarm: (ctx) => { if (!ctx?.params?.get('grynoart')) prewarmGryArt(); },
  builders: [{
    name: 'gryffindor', match: (r) => r.id === 'gryffindor_common',
    opts: () => ({ look: { top: [0.03, 0.02, 0.014], bot: [0.024, 0.014, 0.009], glow: [1.0, 0.55, 0.25], glowK: 1.2, density: 0.3, day: 0.12, winK: 0.8, fill: 0.4, ceil: 0.55, env: 0.9, base: 0.4 } }),
    build,
  }],
  doors: (W) => doorOverride(W),
};
