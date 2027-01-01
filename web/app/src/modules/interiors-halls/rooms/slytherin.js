// Slytherin common room: a long low vaulted dungeon beneath the Black Lake.
import { PI, TAU, lerp, clamp, smoothstep, rng } from '../kit.js';
import { faceTo } from '../common.js';
import * as P from '../props.js';
import { M, defineMats, clearCache, cached, skull } from './sly_geo.js';
import { buildShell, BAYS, XW, ZN, ZS, ZC, HZ, FIRE_Z, SEAT_Y, WALLS, WIN, GLASS_Z, vaultY, winOutline } from './sly_arch.js';
import { createLakeFX } from './sly_fx.js';
import { buildHearth, hearthCuts } from './sly_hearth.js';
import { prepareDoor, doorOverride } from './sly_door.js';
import * as S from './sly_props.js';
import * as Dc from './sly_decor.js';

// group centres
const G = {
  medal: [0, ZC], fire: [11.9, FIRE_Z], study: [-6.7, 1.3], nook: [-4.6, -3.0], chess: [-6.6, 5.0],
  read: [-13.1, 1.8], games: [-13.2, -2.6], relic: [0, 4.4], lounge: [6.0, 3.0], cards: [8.0, -2.8],
};

export default {
  builders: [{
    name: 'slytherin', match: (r) => r.id === 'slytherin_common',
    opts: () => ({
      look: {
        caustic: 0.5, cdepth: 8, win: [0, 1], cper: 6.5, cphase: 0,
        day: 0.0, top: [0.016, 0.02, 0.019], bot: [0.012, 0.012, 0.011], base: 0.4,
        glow: [0.45, 0.95, 0.62], glowK: 0.8, density: 0.3, winCol: [0.02, 0.11, 0.07], fill: 0.2, env: 0.85, ceil: 0.6,
      },
      // lamps burn low while the lake is bright
      levelFn: (v, w) => Math.max(Math.min(v, 1), 0.7) * lerp(1, 0.85, w.daylight ?? 0),
    }),
    build,
  }],
  doors: (W) => doorOverride(W),
};

async function build(room, W) {
  defineMats(W);
  if (!W.mats.ids.has('sly_verdigris')) W.mats.define('sly_verdigris', 'hammered', 0.5, [0.3, 0.26, 0.18], [0.12, 0.3, 0.24], 0.5, { mode: 'metal', x: 1.0, metal: 0.8, bump: 1.2 });

  // walking routes hug the inner wall, leaving the lake side to the seating
  for (const [id, s] of [['door:door_684', -1], ['door:door_685', 1]]) room.reroute(id, [[s * 1.0, -3.6], [s * 3.4, -5.5], [s * 14.6, -5.7], [s * 16.4, -6]]);

  const fxP = createLakeFX(room, W, { lampZ: ZC, lampY: 3.3 }).catch((e) => { console.warn('[halls] sly lake fx', e); return null; });
  await prepareDoor(room, W);
  const shade = [[...G.fire, 2.8], [14.8, FIRE_Z, 2.6], [...G.study, 3], [...G.read, 2.3], [...G.lounge, 2.4], [...G.cards, 1.8], [...G.games, 1.7], [...G.nook, 1.6], [...G.relic, 1.6]];
  buildShell(room, W, { ...hearthCuts(), medal: G.medal, floorAO: (x, z) => { let a = 1; for (const [ox, oz, r] of shade) { const d = Math.hypot(x - ox, z - oz); if (d < r) a = Math.min(a, lerp(0.6, 1, smoothstep(r * 0.4, r, d))); } return a; } });
  const H = buildHearth(room);
  // the heat shimmer card reads as a hard arc inside this deep firebox
  room.consume(room.k.anchors.splice(0));
  room.fxList = room.fxList.filter((e) => e.kind !== 6);
  const lamps = furnish(room, W, H);
  room.sly = await fxP;
  if (room.sly) room.look.caustic = 0; // the projected lake light carries the caustics
  if (!room.sly) { // shader unavailable: fall back to the shared glazing
    room.k.m('lakeglass'); for (const bx of BAYS) room.k.tf(bx, WIN.sill, GLASS_Z, PI, () => room.k.poly(winOutline(0.05, 10, 0.05), 0));
  }
  // daylight through the lake drives the cool fill; lamplight takes over at night
  const L = room.look;
  room.updaters.push(() => {
    const d = clamp(W.ctx.world.daylight ?? 1, 0, 1), g = W.gain;
    L.winCol = [lerp(0.006, 0.02, d) * g, lerp(0.026, 0.11, d) * g, lerp(0.026, 0.07, d) * g];
    L.top = [lerp(0.009, 0.009, d), lerp(0.013, 0.017, d), lerp(0.011, 0.013, d)];
    for (const l of lamps) l.k = lerp(0.8, 0.55, d);
  });
  clearCache();
}

function furnish(room, W, H) {
  const f = room.f, d = room.d, R = rng('sly_furnish'), lamps = [];
  const tpl = (n, fn, o) => W.tpl('sly_' + n, fn, { maxDist: 80, ...o });
  const small = { tier: 2, maxDist: 45 };
  const T = {
    throne: tpl('throne', (k) => S.throne(k)),
    throneR: tpl('throneR', (k) => S.throne(k, { rich: true, back: 1.7, w: 0.68 })),
    chair: tpl('chair', (k) => S.sideChair(k)),
    wing: tpl('wing', (k) => S.wingChair(k)),
    wingK: tpl('wingK', (k) => S.wingChair(k, { lea: M.leatherK, pillow: true })),
    sofa: tpl('sofa', (k) => S.chesterfield(k, 3)),
    sofa2: tpl('sofa2', (k) => S.chesterfield(k, 2)),
    club: tpl('club', (k) => S.chesterfield(k, 1)),
    otto: tpl('otto', (k) => S.ottoman(k)),
    side: tpl('side', (k) => S.roundTable(k, 0.3, 0.62, { snake: false, top: M.marble, inlay: false })),
    goblet: tpl('goblet', (k) => S.goblet(k), small),
    urn0: tpl('urn0', (k) => S.urn(k, 0), small),
    urn1: tpl('urn1', (k) => S.urn(k, 1), small),
    jug: tpl('jug', (k) => P.jug(k, 0, 0, 0, { mat: 'ceramic', tint: [0.06, 0.13, 0.09] }), small),
    books: [0, 1, 2].map((i) => tpl('book' + i, (k) => S.book(k, 0, 0, 0, 0.18 + i * 0.02, 0.045 + (i % 2) * 0.015, 0.25 + i * 0.02), small)),
  };
  let bi = 0;
  const put = (t, x, z, yaw = 0) => room.inst(t, x, 0, z, yaw);
  const face = (t, x, z, tx, tz, j = 0.1) => put(t, x, z, faceTo(x, z, tx, tz) + R.range(-j, j));
  const at = (x, z, yaw, fn, y = 0, kit = f) => room.build(kit, x, y, z, yaw, fn);
  const onWall = (w, x, z, off, y, fn, kit = f) => { const [px, pz] = w.at(w.u(x, z), off); return room.build(kit, px, y, pz, w.yaw, fn); };
  const gob = (x, y, z) => room.movable(T.goblet, x, y, z, R() * 6, { kind: 'prop', lift: 0.08, radius: 0.15, tags: ['goblet'] });
  const bk = (x, y, z, yaw = R() * 3) => room.movable(T.books[bi++ % 3], x, y, z, yaw, { kind: 'book', lift: 0.03, radius: 0.2 });
  const urn = (x, y, z, i = 0, s = 1) => room.movable(i ? T.urn1 : T.urn0, x, y, z, R() * 6, { kind: 'breakable', breakable: true, lift: 0.18, radius: 0.25, s, shard: [0.15, 0.3, 0.22] });
  const jug = (x, y, z) => room.movable(T.jug, x, y, z, R() * 6, { kind: 'breakable', breakable: true, lift: 0.14, radius: 0.2, shard: [0.15, 0.3, 0.22] });
  const mchair = (x, z, yaw) => { room.seat(x, 0, z, yaw, 'chair', 0.49); return room.movable(T.chair, x, 0, z, yaw, { kind: 'prop', lift: 0.5, radius: 0.45, tags: ['chair'] }); };
  // candle pools are the warm accents against the green
  const cand = (x, y, z, fn, light = 0, r = 4.5, yaw = 0) => { const c = room.candles(d, x, y, z, yaw, fn, light ? { light: light * 1.4, r: r * 0.85 } : {}); for (const l of c.lights) { l.color = [1, 0.5, 0.18]; l.vol = 0.2; } return c; };
  const jit = (a = 0.12) => R.range(-a, a);
  const rug = (x, z, w, l, rot = 0, tint = 0.8) => S.rug(f, x, z, w, l, rot, tint);
  const use = (x, y, z, prompt, snd, tags = [], radius = 0.5) => room.item({ kind: 'prop', position: room.W(x, y, z), radius, state: {}, tags, prompt, actions: { use: () => { W.ctx.events.emit('audio:play', { name: snd, position: room.W(x, y, z), volume: 0.6 }); return true; } } });
  const sit = (x, z) => room.item({ kind: 'seat', position: room.W(x, 0.5, z), radius: 0.5, state: {}, prompt: '坐下 Sit', actions: { use: () => true } });
  const around = (cx, cz, n, r, a0, mov = -1) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + jit(0.12), rr = r + R() * 0.1, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, yaw = faceTo(x, z, cx, cz) + jit(0.2);
      if (i === mov) mchair(x, z, yaw + 0.25); else put(T.chair, x, z, yaw);
    }
  };

  // ================================================================ lamps
  const lamp = (x, z, y, r, o = {}) => { const res = at(x, z, R() * 3, (k) => S.hangingLamp(k, r, vaultY(x, z) - y - (o.hang ?? 0.2), o), y); lamps.push(...res.lights); };
  lamps.push(...at(0, ZC, 0.3, (k) => S.corona(k, vaultY(0, ZC) - 3.4 - 0.3, { light: 12, lr: 9.5 }), 3.4).lights);
  lamp(-6.5, ZC, 3.25, 0.3, { triple: true, light: 8, lr: 7, hang: 0.3 });
  lamp(6.5, ZC, 3.3, 0.3, { triple: true, light: 7, lr: 7, hang: 0.3 });
  lamp(-13, ZC, 3.25, 0.3, { triple: true, light: 8, lr: 7, hang: 0.3 });
  const zs = ZC + HZ * 0.52, zn = ZC - HZ * 0.52;
  lamp(-13, zs, 3.0, 0.2);
  lamp(-6.5, zs, 3.0, 0.2, { light: 3.5, lr: 6 });
  lamp(6.5, zs, 3.0, 0.2, { light: 3.5, lr: 6 });
  lamp(-13, zn, 3.05, 0.2);
  lamp(-6.5, zn, 3.2, 0.2);
  lamp(0, zn, 3.2, 0.2, { light: 3.5, lr: 6 });
  lamp(6.5, zn, 3.05, 0.2);
  lamp(13, zn, 3.05, 0.2, { light: 3.5, lr: 6 });

  // ================================================================ window seats
  BAYS.forEach((bx, i) => at(bx, ZS, PI, (k) => Dc.windowSeat(k, i), SEAT_Y));

  // ================================================================ fireside
  {
    const [cx, cz] = G.fire;
    rug(cx - 0.1, cz, 4.6, 5.2, PI / 2);
    at(cx, cz, 0, (k) => {
      const h = S.lowTable(k, 1.6, 0.85);
      Dc.tray(k, 0.38, h, 0.08, 0.2);
      S.books(k, -0.48, h, -0.14, 3);
      P.openBook(k, -0.12, h, 0.2, { rot: 0.3, color: '#3b2a1e', w: 0.16, h: 0.22 });
    });
    gob(cx + 0.66, 0.46, cz - 0.27); gob(cx - 0.58, 0.46, cz + 0.26); bk(cx + 0.0, 0.46, cz - 0.24, 1.4);
    put(T.sofa, cx - 0.1, cz - 1.75, 0.04);
    put(T.sofa, cx - 0.05, cz + 1.75, PI - 0.05);
    sit(cx - 0.1, cz - 1.65);
    for (const s of [-1, 1]) face(T.throneR, 13.95, cz + s * 2.5, 12.6, cz + s * 0.6, 0.05);
    for (const s of [-1, 1]) put(T.otto, 10.3, cz + s * 0.6, R() * 3);
    put(T.side, cx - 1.75, cz - 1.95); gob(cx - 1.65, 0.62, cz - 1.85); bk(cx - 1.85, 0.62, cz - 2.02);
    put(T.side, cx - 1.7, cz + 1.95); cand(cx - 1.7, 0.62, cz + 1.95, (k) => S.candles(k, 0, 0, 0, 2, { s: 0.9 }), 2, 4);
    // mantel dressing
    const sh = H.shelf;
    for (const s of [-1, 1]) {
      let [x, y, z] = H.at(s * 2.05, sh, H.D + 0.4);
      cand(x, y, z, (k) => k.put(cached('cand', (q) => S.candelabra(q, 0, 0, 0, { h: 0.35, span: 0.14 }))), s > 0 ? 2 : 0, 4);
      [x, y, z] = H.at(s * 1.45, sh, H.D + 0.27); urn(x, y, z, s > 0 ? 1 : 0, 0.85);
      [x, y, z] = H.at(s * 0.75, sh, H.D + 0.25); cand(x, y, z, (k) => S.skullCandle(k, 0, 0, 0, -s * 0.3, 1.2), 0, 5, H.yaw);
    }
    { const [x, y, z] = H.at(0, sh, H.D + 0.25); at(x, z, H.yaw, (k) => { P.hourglass(k, 0, 0, 0, 0.26, { mat: M.silver, sand: '#3f8a50' }); }, y, d); }
    { const [x, , z] = H.at(2.3, 0, 1.3); at(x, z, 0.4, Dc.fireTools, 0.1); }
    { const [x, , z] = H.at(-2.25, 0, 1.28); at(x, z, 0, Dc.logBasket, 0.1); }
    // a soft warm wash on the overmantel
    room.light(XW - 3.4, 3.6, FIRE_Z, { i: 3, r: 6, color: [1, 0.72, 0.5], mode: 'fire', flicker: 0.06, size: 1, vol: 0 });
    for (const s of [-1, 1]) onWall(WALLS.e, XW, FIRE_Z + s * 3.55, 0.18, 4.4, (k) => k.put(cached('ban1', (q) => S.banner(q, 1.0, 2.9, { off: 0.18 }))));
  }

  // ================================================================ centre: the relic
  {
    const [cx, cz] = G.relic;
    at(cx, cz, PI, Dc.relic);
    for (const s of [-1, 1]) {
      at(s * 2.5, 5.5, PI + s * 0.55, (k) => k.put(cached('statue', (q) => S.statue(q, { h: 1.0 }))));
      cand(s * 1.4, 0, cz - 0.2, (k) => k.put(cached('stand', (q) => S.floorStand(q))), s < 0 ? 3 : 0, 5.5, s);
    }
  }

  // ================================================================ study table
  {
    const [cx, cz] = G.study, L = 5.0, D = 1.3, n = 5, h = 0.77;
    rug(cx, cz, 3.6, 6.8, PI / 2, 0.75);
    at(cx, cz, 0, (k) => {
      S.longTable(k, L, D);
      for (let i = 0; i < n; i++) {
        const x = (i - 2) * 0.92;
        if (i !== 3) S.studySet(k, x, h, 0.38, 0, i);
        if (i !== 1 && i !== 4) S.studySet(k, x + 0.05, h, -0.38, PI, i + 1);
      }
      P.hourglass(k, 0, h + 0.006, 0, 0.3, { mat: M.silver, sand: '#3f8a50' });
      Dc.brewPot(k, 0.9, h, 0.4);
      S.jar(k, 1.25, h, 0.32, 0.8, { glow: true });
      P.bottle(k, 0.6, h, 0.48, { s: 0.7, flask: true, color: '#2a5a40' });
      const t = S.books(k, -2.25, h, 0, 3); skull(k, -2.25, t, 0, 1.1, -PI / 2 + 0.5, { res: 16 });
    });
    for (const s of [-1, 1]) cand(cx + s * 1.25, h + 0.006, cz, (k) => k.put(cached('cand', (q) => S.candelabra(q, 0, 0, 0, { h: 0.35, span: 0.14 }))), s < 0 ? 3.5 : 2.5, 5);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const x = cx + (i - 2) * 0.92 + jit(0.06), z = cz + s * (D / 2 + 0.28 + R() * 0.12), yaw = (s > 0 ? PI : 0) + jit(0.18);
      if ((i === 1 && s < 0) || (i === 3 && s > 0)) mchair(x, z + s * 0.18, yaw + 0.35 * s); else put(T.chair, x, z, yaw);
    }
    put(T.throneR, cx - L / 2 - 0.55, cz, PI / 2 + 0.12);
    put(T.throne, cx + L / 2 + 0.5, cz + 0.05, -PI / 2 - 0.1);
    gob(cx - 0.75, h, cz - 0.35); gob(cx + 2.3, h, cz + 0.4); gob(cx + 2.05, h, cz - 0.45); gob(cx - 2.3, h, cz + 0.45);
    bk(cx - 1.05, h, cz - 0.42, 0.4); bk(cx + 1.75, h, cz - 0.4, 1.2); bk(cx + 2.3, h, cz - 0.05, 0.2);
    at(cx + 0.45, cz - 1.5, 0.6, Dc.satchel, 0, d);
  }
  // chess beneath the window
  {
    const [gx, gz] = G.chess;
    at(gx, gz, 0, S.chessTable);
    put(T.throne, gx - 0.85, gz, PI / 2 + 0.1); put(T.throne, gx + 0.85, gz + 0.05, -PI / 2 - 0.15);
    use(gx, 0.8, gz, '下棋 Play wizard chess', 'knock', [], 0.4);
    at(-3.9, 5.6, 0.4, S.orrery);
  }
  // low conversation nook
  {
    const [cx, cz] = G.nook;
    rug(cx, cz, 2.8, 3.3, PI / 2 + 0.2, 0.7);
    at(cx, cz, 0.3, (k) => { const h = S.roundTable(k, 0.5, 0.5, { top: M.marble, inlay: false, snake: false }); S.books(k, 0.18, h, 0.12, 2); P.bowl(k, -0.2, h, 0.18, 0.1, { mat: M.silver }); });
    cand(cx - 0.05, 0.5, cz - 0.2, (k) => S.candles(k, 0, 0, 0, 3, { s: 0.9 }), 2, 4);
    gob(cx + 0.3, 0.5, cz - 0.15);
    face(T.sofa2, cx + 0.1, cz + 1.2, cx, cz, 0.05);
    face(T.club, cx + 1.35, cz - 0.35, cx, cz);
    put(T.otto, cx - 1.15, cz - 0.2, 2);
  }

  // ================================================================ far west
  {
    const [cx, cz] = G.read;
    rug(cx, cz, 4.0, 4.4, 0.05);
    at(cx, cz, 0.3, (k) => { const h = S.roundTable(k, 0.62, 0.5, { top: M.marble, inlay: false }); S.books(k, 0.2, h, 0.1, 3); P.bowl(k, -0.25, h, 0.15, 0.12, { mat: M.silver }); });
    cand(cx - 0.1, 0.5, cz - 0.25, (k) => S.candles(k, 0, 0, 0, 3), 2.5, 4.5);
    gob(cx + 0.05, 0.5, cz + 0.42);
    for (const [a, t] of [[2.5, T.wing], [3.8, T.wingK], [5.2, T.club], [0.7, T.club]]) face(t, cx + Math.cos(a) * 1.55, cz + Math.sin(a) * 1.55, cx, cz);
    sit(cx + Math.cos(2.5) * 1.55, cz + Math.sin(2.5) * 1.55);
    onWall(WALLS.w, -XW, -1.7, 0.06, 0, (k) => S.bookcase(k, 3.4, 2.9));
    onWall(WALLS.w, -XW, 4.9, 0.06, 0, (k) => k.put(cached('bc', (q) => S.bookcase(q, 2.4, 2.75))));
    onWall(WALLS.w, -XW, 1.8, 0.08, 2.9, (k) => Dc.mountedSkull(k, 1.5));
    onWall(WALLS.w, -XW, 1.8, 0.36, 0, (k) => {
      const h = S.sideboard(k, 2.2);
      Dc.tray(k, -0.55, h, 0.02); const t = S.books(k, 0.6, h, 0, 3); skull(k, 0.6, t, 0, 1.1, 0.3, { res: 16 });
    });
    urn(-XW + 0.36, 0.92, 1.8, 1, 1.1); jug(-XW + 0.4, 0.92, 2.72);
    onWall(WALLS.w, -XW, -4.15, 0.1, 2.6, (k) => Dc.shipsWheel(k, 0.4));
    at(-11.2, 5.4, faceTo(-11.2, 5.4, -10.5, 3), S.lectern);
  }
  {
    onWall(WALLS.n, -13, ZN, 0.06, 0, (k) => S.curio(k, 2.2, 2.6));
    for (const s of [-1, 1]) onWall(WALLS.n, -13 + s * 1.9, ZN, 0.16, 4.1, (k) => k.put(cached('ban2', (q) => S.banner(q, 0.75, 2.25, { off: 0.16 }))));
    const [cx, cz] = G.games;
    at(cx, cz, 0.4, (k) => { const h = S.roundTable(k, 0.7, 0.75); S.studySet(k, 0.25, h, 0.2, 0.8, 0); S.studySet(k, -0.3, h, -0.15, -2.2, 1); });
    cand(cx, 0.75, cz, (k) => S.skullCandle(k, 0, 0, 0, 1.2), 2.2, 4.5);
    around(cx, cz, 4, 1.02, 0.5, 2);
    gob(cx + 0.45, 0.75, cz - 0.25); bk(cx - 0.35, 0.75, cz + 0.38);
  }

  // ================================================================ inner wall
  {
    const r = onWall(WALLS.n, -6.5, ZN, 0.05, 0, (k) => Dc.ossuary(k));
    const l = room.light(-6.5, 2.3, ZN + 1.8, { i: 3, r: 4.5, color: [1, 0.52, 0.2], flicker: 0.08, size: 0.4, vol: 0.1 });
    if (r.flames.length) room.candleItem(room.W(-6.5, 1.6, ZN + 0.35), r.flames, [l]);
    for (const s of [-1, 1]) put(T.throne, -6.5 + s * 2.05, ZN + 0.5, -s * 0.12);
  }
  onWall(WALLS.n, 6.5, ZN, 0.02, 4.3, (k) => Dc.hanging(k, 3.0, 2.6));
  onWall(WALLS.n, 6.5, ZN, 0.4, 0, (k) => S.settle(k, 3.0, { back: true }));
  for (const s of [-1, 1]) onWall(WALLS.n, 6.5 + s * 2.1, ZN, 0.05, 1.9, Dc.skullShelf);
  onWall(WALLS.n, 12.0, ZN, 0.06, 0, (k) => k.put(cached('bc', (q) => S.bookcase(q, 2.4, 2.75))));
  onWall(WALLS.n, 14.4, ZN, 0.3, 0, Dc.clock);
  use(14.4, 2.1, ZN + 0.5, '敲钟 Chime the clock', 'bell', [], 0.4);

  // ================================================================ east lounge
  {
    const [cx, cz] = G.lounge;
    rug(cx, cz, 3.6, 4.6, PI / 2 + 0.04, 0.8);
    at(cx, cz, 0.04, (k) => { const h = S.lowTable(k, 1.3, 0.75); P.chessSet(k, 0.28, h, 0); S.books(k, -0.35, h, 0.12, 2); });
    put(T.sofa, cx, cz - 1.55, 0.04);
    face(T.wing, cx - 1.8, cz + 0.2, cx, cz); face(T.wingK, cx + 1.8, cz + 0.3, cx, cz);
    put(T.otto, cx + 0.3, cz + 1.25, 1);
    put(T.side, cx - 1.7, cz - 1.5);
    cand(cx - 1.7, 0.62, cz - 1.5, (k) => S.candles(k, 0, 0, 0, 2, { s: 0.9 }), 1.8, 4);
    gob(cx - 0.5, 0.46, cz - 0.22); bk(cx - 0.18, 0.46, cz - 0.2, 1.6);
  }
  {
    const [cx, cz] = G.cards;
    rug(cx, cz, 3.0, 3.0, 0.3, 0.7);
    at(cx, cz, 1.1, (k) => { const h = S.roundTable(k, 0.75, 0.75); Dc.tray(k, 0.1, h, 0.32, 0.5); P.sheet(k, -0.32, h + 0.004, -0.25, { rot: 1, mat: 'art_map', w: 0.42, h: 0.42 }); });
    cand(cx + 0.05, 0.75, cz - 0.02, (k) => S.candles(k, 0, 0, 0, 3, { s: 0.9 }), 2.5, 4.5);
    around(cx, cz, 5, 1.08, 0.2, 1);
    gob(cx + 0.55, 0.75, cz + 0.2); gob(cx - 0.3, 0.75, cz + 0.55);
  }
  // a pair of high chairs keeping watch beside the medallion
  put(T.side, 3.9, -3.3); gob(3.95, 0.62, -3.25); bk(3.8, 0.62, -3.4);
  face(T.throne, 3.2, -3.75, 3.0, -1.5); face(T.throne, 4.65, -3.6, 4.2, -1.5);

  onWall(WALLS.e, XW, -3.75, 0.08, 1.7, S.noticeBoard);
  use(XW - 0.3, 1.7, -3.75, '阅读告示 Read notices', 'page', ['notice'], 0.8);
  onWall(WALLS.e, XW, -3.75, 0.12, 3.3, (k) => S.trophy(k, 1.3));
  onWall(WALLS.e, XW, 6.05, 0.05, 0, (k) => k.tf(0, 0, 0, 0, () => Dc.anchor(k), 0.8));

  // ================================================================ spawns
  for (const [x, z, yaw] of [[0, -4.5, 0], [-1.2, 0.2, 0.6], [1.4, 0.6, 1.4], [9.2, 0.4, 1.57], [-8.5, -2.2, 0.8], [-10.8, -1.0, -1.2], [3.4, 0.2, 0.2], [11.5, -3.4, 1.2], [5.6, -2.6, 1.0]]) room.spawn(x, 0, z, yaw);
  return lamps;
}
