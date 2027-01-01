// Ravenclaw common room.
import { Kit, lerp, smoothstep as ss, PI, TAU, rng, arc2 } from '../kit.js';
import { P, put, iBook, iGoblet, iVase, iJug, faceTo } from '../common.js';
import { corbel } from '../arch.js';
import { defineMats, C } from './rav_mats.js';
import { createRavArt, prewarmRavArt, withArt } from './rav_art.js';
import { makeLayout, buildShell, buildFloor, onWall, ceilingY, RW, YS, YA } from './rav_shell.js';
import { entryFrame, buildEntrance, ENT } from './rav_entry.js';
import { buildNiche, nicheHole } from './rav_niche.js';
import { buildOrrery } from './rav_orrery.js';
import { buildEagle } from './rav_eagle.js';
import { star3, wrapA } from './rav_geo.js';
import * as F from './rav_props.js';
import * as F2 from './rav_props2.js';

const D2R = PI / 180;

export default {
  prewarm: (ctx) => { if (!ctx?.params?.get('ravnoart')) prewarmRavArt(); },
  builders: [{
    name: 'ravenclaw',
    match: (r) => r.id === 'ravenclaw_common',
    opts: () => ({
      look: { top: [0.016, 0.021, 0.04], bot: [0.016, 0.013, 0.013], glow: [1.0, 0.6, 0.3], glowK: 1.3, density: 0.35, day: 0.36, fill: 0.5, winK: 0.9, env: 0.9, ceil: 0.75, ambK: 1.0, base: 0.4 },
    }),
    build: (room, W) => build(room, W),
  }],
};

async function build(room, W) {
  let tp = performance.now(); const tm = {};
  const lap = (n) => { const t = performance.now(); tm[n] = Math.round(t - tp); tp = t; };
  defineMats(W);
  const art = await createRavArt(W, room);
  lap('art');
  const L = makeLayout(room), E = entryFrame(L), R = rng('ravenclaw-layout');
  room.rav = { L, E, tm };
  room.look.win = [Math.cos(150 * D2R), Math.sin(150 * D2R)];

  for (const [n, cap] of [['shell', 110000], ['furn', 180000], ['detail', 45000], ['statue', 30000]]) { const q = room.kit(n); if (q._allocV && q.cap < cap) q._allocV(cap); }
  const drum = { x: L.st.x, z: L.st.z, r: ENT.RO + 0.05 };
  buildShell(room, L, { hole: drum, wallCut: drum, extraHoles: [{ a: L.axis, pts: nicheHole() }] });
  lap('shell');
  buildEntrance(room, W, L, E, art);
  lap('entry');
  buildNiche(room, L, art);
  lap('niche');
  buildOrrery(room, W, { x: 0, y: 7.7, z: 0, top: YA - 0.4, light: 10 });
  lap('orrery');

  const f = room.f, d = room.d, k = room.k;
  room.furnShadow = true;

  // ------------------------------------------------------------ helpers
  const blobs = []; // [x, z, r] contact occlusion baked into the carpet
  const tplK = (name, fn) => { const q = new Kit(4000); q.R = rng(name); fn(q); return q; };
  const tChair = W.tpl('rav.chair', (q) => F.chair(q), { shadow: true, maxDist: 120 });
  const tChair2 = W.tpl('rav.chair2', (q) => F.chair(q, { seat: C.bronzeDeep }), { shadow: true, maxDist: 120 });
  let chairN = 0;
  const chair = (x, z, yaw, alt) => {
    const t = alt ? tChair2 : tChair;
    blobs.push([x, z, 0.3]);
    if (chairN++ % 6 === 2) { room.seat(x, 0, z, yaw, 'chair', 0.47); room.movable(t, x, 0, z, yaw, { kind: 'prop', lift: 0.5, radius: 0.45, tags: ['chair'] }); }
    else room.inst(t, x, 0, z, yaw);
  };
  const cache = new Map();
  const memo = (key, fn) => { let t = cache.get(key); if (!t) cache.set(key, (t = tplK(key, fn))); return (q) => q.put(t); };
  const lounge = (o) => memo('lounge' + JSON.stringify(o), (q) => F.lounge(q, o));
  /** cached piece that also draws into the art kit */
  const memoA = (key, fn) => {
    let t = cache.get(key);
    if (!t) { const ak = art.live ? new Kit(1000) : null, sub = { live: art.live, mat: art.mat, kit: ak }; t = { k: tplK(key, (q) => fn(q, sub)), ak }; cache.set(key, t); }
    return (q) => { q.put(t.k); if (t.ak) withArt(art, q, (a) => a.put(t.ak)); };
  };
  const study = (i) => memo('study' + i, (q) => F.studyPlace(q, 0, 0, 0, 0, i % 6));
  const lamp = memo('lamp', (q) => F.deskLamp(q, 0, 0, 0, { double: true }));
  const lamp1 = memo('lamp1', (q) => F.deskLamp(q, 0, 0, 0, {}));
  const darm = memo('darm', (q) => F.deskArmillary(q, 0, 0, 0, 0.15));
  const dast = memo('dast', (q) => F.astrolabeStand(q, 0.15));
  const piles = memo('piles', (q) => F2.pileCluster(q));
  const at = (u, v) => L.P(u, v);
  const place = (u, v, yaw, fn, r = 0.6, kit = f) => { const [x, z] = at(u, v); if (r) blobs.push([x, z, r * 0.9]); return put(room, x, z, yaw, fn, r, kit); };
  const faceL = (u, v, tu, tv) => L.yaw(tu - u, tv - v);
  const wallPut = (a, inset, fn, r = 0.8, kit = f, off = 0) => {
    const aa = a + off / (RW - inset), [x, z] = L.at(aa, RW - inset);
    if (r) { room.reserve(x, z, r); blobs.push([x, z, r]); }
    return room.build(kit, x, 0, z, L.inward(aa), fn);
  };
  const pol = (deg, r) => [Math.cos(deg * D2R) * r, Math.sin(deg * D2R) * r];
  /** local frame in layout space: origin (u,v), forward along deg */
  const frame = (u, v, deg) => {
    const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
    const g = (fw, rt) => [u + c * fw - s * rt, v + s * fw + c * rt];
    g.yaw = (turn = 0) => L.yaw(Math.cos((deg + turn) * D2R), Math.sin((deg + turn) * D2R));
    g.put = (fw, rt, turn, fn, r) => place(...g(fw, rt), g.yaw(turn), fn, r);
    g.xz = (fw, rt) => at(...g(fw, rt));
    return g;
  };

  // ------------------------------------------------------------ piers
  const caseT = [0, 1].map((i) => tplK('ravcase' + i, (q) => F.bookcase(q, 2.1, 3.6, { rise: 0.8, d: 0.42, crest: true, base: 0.75 })));
  const pierKind = { 1: 'case', 2: 'hearth', 3: 'case', 4: 'drape', 7: 'case', 8: 'drape', 9: 'case', 10: 'case' };
  let ci = 0;
  for (const p of L.piers) {
    const kind = pierKind[p.i]; if (!kind) continue;
    const a = p.a;
    onWall(k, room, a, YS + 0.02, () => {
      k.m('rav_trim'); corbel(k, 0.7, 0.6, 0.4, { n: 4 });
      k.rb(0, 0.06, 0.2, 0.8, 0.14, 0.5, 0.03);
      k.m('rav_bronze'); k.tf(0, -0.1, 0.41, 0, () => star3(k, 8, 0.09, 0.04, 0.45));
    });
    if (kind === 'case') {
      const t = caseT[ci++ % 2];
      wallPut(a, 0.06, (q) => q.put(t), 1.1);
      onWall(f, room, a, 7.15, () => memoA('hang' + (p.i % 2), (q, A2) => F2.pierHanging(q, A2, p.i % 2, 2.95))(f));
      if (p.i === 9 || p.i === 3) wallPut(a, 1.2, (q) => P.ladder(q, 2.7, { wood: 'rav_wood_lt', lean: 0.24 }), 0, f, p.i === 9 ? 0.5 : -0.45);
    } else if (kind === 'drape') {
      onWall(f, room, a, 0, () => F2.grandDrape(f, art, p.i === 4 ? 0 : 1, 7.1));
      if (p.i === 4) wallPut(a, 0.95, (q) => { const h = F2.pedestal(q, 1.05, 0.2); q.tf(0, h, 0, 0.3, () => F.astrolabeStand(q, 0.3)); }, 0.5);
      else wallPut(a, 1.0, (q) => F.celestialGlobe(q, { r: 0.45 }), 0.7);
    } else if (kind === 'hearth') hearth(room, a, wallPut);
  }
  // the narrow piers beside the drum
  for (const i of [5, 6]) {
    const a = L.piers[i].a, side = Math.sign(wrapA(a - L.sa)), aa = a + (side * 0.45) / RW;
    onWall(f, room, aa, 7.0, () => {
      F.rodFor(f, 1.25, 0, 0.25, 0.25);
      f.tf(0, 0, 0.25, 0, () => F2.hanging(f, art, 1.1, 2.3, i % 2, { seed: i, folds: 4, hem: (u) => 0.25 * Math.abs(u - 0.5) * 2 }));
    });
    const [x, z] = L.at(aa, RW);
    room.build(f, x, 2.6, z, L.inward(aa), (q) => F.wallLamp(q, { light: i === 5 ? 6 : 0, r: 7 }));
    wallPut(aa, 0.45, piles, 0.4, d, -side * 0.1);
  }
  lap('piers');

  // ------------------------------------------------------------ window bays
  const seatT = [0, 1].map((i) => tplK('ravseat' + i, (q) => F.windowSeat(q, 3.1, { color: i ? C.blue : C.blueMid })));
  const lowT = [0, 1].map((i) => tplK('ravlow' + i, (q) => F.bookcase(q, 3.3, 1.1, { flat: true, base: 0, d: 0.4 })));
  const bayKind = { 0: 'low', 1: 'seat', 2: 'seat', 3: 'low', 4: 'seat', 6: 'low', 7: 'seat', 8: 'scope', 9: 'scope', 10: 'low' };
  for (const b of L.bays) {
    const kind = bayKind[b.i]; if (!kind || b.stair) continue;
    if (kind === 'seat') {
      wallPut(b.a, 0.14, (q) => {
        q.put(seatT[b.i % 2]);
        if (b.i === 1) F.scarf(q, 0.5, 0.52, 0.38, 0.3);
        if (b.i === 7) P.openBook(q, -0.4, 0.52, 0.36, { rot: 0.4 });
        if (b.i === 2 || b.i === 4) F.satchel(q, 1.1, 0, 0.85, 0.4);
      }, 1.3);
    } else if (kind === 'low') {
      const y = 1.22;
      wallPut(b.a, 0.16, (q) => {
        q.put(lowT[b.i % 2]);
        if (b.i === 0 || b.i === 6) { q.tf(-0.9, y, 0.2, 0.3, dast); F2.pile(q, 0.8, y, 0.2, 3, 1); F2.pile(q, 1.15, y, 0.22, 2, 1); }
        else { q.tf(0.95, y, 0.2, b.i, darm); P.hourglass(q, -1.0, y, 0.2, 0.26, { mat: 'rav_wood' }); F2.pile(q, -0.55, y, 0.2, 2, 1); }
      }, 1.3);
      const [vx, vz] = L.at(b.a + 0.02, RW - 0.38);
      if (b.i !== 10) iVase(room, vx, y, vz, 0.9); else iBook(room, vx, y, vz);
    } else if (kind === 'scope') {
      const [x, z] = L.at(b.a + (b.i === 8 ? 0.05 : -0.04), RW - 1.6);
      put(room, x, z, L.outward(b.a) + (b.i === 8 ? 0.3 : -0.25), (q) => F.telescope(q, { s: b.i === 9 ? 1.3 : 1.1, pitch: b.i === 9 ? 0.55 : 0.42 }), 0.8);
      blobs.push([x, z, 0.6]);
      wallPut(b.a, 1.5, memo('basket', (q) => F2.scrollBasket(q)), 0.3, f, b.i === 8 ? -1.0 : 1.1);
    }
  }
  lap('bays');

  // ------------------------------------------------------------ furniture groups
  const longGroup = (u, v, dirDeg, len, nPer, o = {}) => {
    const [x, z] = at(u, v), yaw = L.yaw(Math.cos(dirDeg * D2R), Math.sin(dirDeg * D2R)) - PI / 2;
    const c = Math.cos(yaw), s = Math.sin(yaw), W2 = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    let h;
    h = 0.773; room.build(f, x, 0, z, yaw, (q) => F.longTable(q, len, 1.25));
    for (let i = -2; i <= 2; i++) { const [px, pz] = W2((i * len) / 5, 0); room.reserve(px, pz, 1.2); blobs.push([px, pz, 0.8]); }
    room.build(d, x, 0, z, yaw, (q) => {
      for (const e of [-1, 1]) q.tf((e * len) / 4, h, 0, 0, lamp);
      q.mark('light', 0, h + 0.75, 0, { i: 9, r: 6, color: [1, 0.66, 0.36], size: 0.4, flicker: 0.01, vol: 0.15 });
      if (o.mid) o.mid(q, h); else q.tf(0, h, 0, 0, darm, 1.1);
      F2.pile(q, -len / 2 + 0.22, h, -0.02, 4, 1.0);
    });
    room.build(d, x, 0, z, yaw, (q) => {
      for (let i = 0; i < nPer; i++) for (const sd of [-1, 1]) {
        const lx = (i - (nPer - 1) / 2) * ((len - 0.3) / nPer);
        if (R() < 0.85) q.tf(lx, h, sd * 0.4, (sd > 0 ? 0 : PI) + R.range(-0.1, 0.1), study(R.int(0, 7)), 0.8);
      }
    });
    for (let i = 0; i < nPer; i++) for (const sd of [-1, 1]) {
      const lx = (i - (nPer - 1) / 2) * ((len - 0.3) / nPer) + R.range(-0.06, 0.06), out = R() < 0.2 ? 0.22 : 0;
      const [cx, cz] = W2(lx, sd * (0.85 + out + R() * 0.08));
      chair(cx, cz, yaw + (sd > 0 ? PI : 0) + R.range(-0.18, 0.18) + out, o.alt);
    }
    const [bx, bz] = W2(len / 2 - 0.2, 0.0); iBook(room, bx, h, bz);
    const [gx, gz] = W2(len / 8, 0.02); iGoblet(room, gx, h, gz, 'bronze');
    const [sx, sz] = W2(-len / 2 - 0.35, 0.3); room.build(d, sx, 0, sz, yaw + 1.2, (q) => F.satchel(q, 0, 0, 0));
    return { W2, h, yaw };
  };
  const roundGroup = (u, v, n, r = 0.72, o = {}) => {
    const [x, z] = at(u, v); let h;
    put(room, x, z, 0, (q) => { h = F.roundTable(q, r); }, r + 0.8); blobs.push([x, z, r + 0.2]);
    const a0 = o.a0 ?? R() * TAU;
    room.build(d, x, 0, z, 0, (q) => {
      if (o.chess) { P.chessSet(q, 0, h, 0); P.cup(q, 0.36, h, 0.3); }
      else for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; if (R() < 0.8) q.tf(Math.cos(a) * r * 0.62, h, Math.sin(a) * r * 0.62, faceTo(0, 0, Math.cos(a), Math.sin(a)), study(R.pick([0, 3, 5, 1, 2, 6])), 0.65); }
    });
    if (!o.chess) room.candles(d, x, h, z, 0, memo('cand', (q) => P.candelabra(q, 0, 0, 0, { mat: 'rav_bronze', h: 0.42, arms: 3 })), o.light ? { light: o.light, r: 5.5 } : {});
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + R.range(-0.12, 0.12), dd = r + 0.3 + R() * 0.1, cx = x + Math.cos(a) * dd, cz = z + Math.sin(a) * dd;
      if (o.lounge) { blobs.push([cx, cz, 0.5]); room.build(f, cx, 0, cz, faceTo(cx, cz, x, z), lounge({ color: i ? C.blueMid : C.bronzeDeep, back: 1.0 })); }
      else chair(cx, cz, faceTo(cx, cz, x, z) + R.range(-0.2, 0.2), o.alt);
    }
    iGoblet(room, x + 0.3 * Math.cos(a0 + PI / n), h, z + 0.3 * Math.sin(a0 + PI / n), 'silver');
    return h;
  };
  const sideTable = (g, fw, rt, dress) => {
    let sh; const [sx, sz] = g.xz(fw, rt);
    sh = 0.584; g.put(fw, rt, 0, memo('side', (q) => F.roundTable(q, 0.32, { h: 0.58 })), 0.35);
    dress(sx, sh, sz);
  };

  // hearth lounge (pier 2)
  {
    const g = frame(0, 0, (2 * 360) / 11);
    const [rx, rz] = g.xz(7.6, 0);
    P.rug(f, rx, rz, 4.0, 4.6, 'art_rug_blue', g.yaw(), { y: 0.016, edge: '#1a2038' });
    g.put(5.9, 0.1, 3, lounge({ seats: 3, color: C.blue }), 1.3);
    g.put(7.9, -1.95, 80, lounge({ mat: 'rav_uph', pillow: C.bronze, wing: true }), 0.6);
    g.put(7.8, 2.0, -80, lounge({ color: C.bronzeDeep, pillow: C.blue }), 0.6);
    let th; const [tx, tz] = g.xz(7.5, 0.05);
    g.put(7.5, 0.05, 0, (q) => { th = F.lowTable(q, 1.4, 0.75); }, 0.7);
    room.build(d, tx, th, tz, g.yaw(), (q) => { P.teapot(q, -0.35, 0, 0.05, { color: '#c9c4b8' }); P.cup(q, -0.1, 0, 0.18); P.cup(q, -0.12, 0, -0.15); P.openBook(q, 0.32, 0, 0.02, { rot: 0.3 }); P.bookStack(q, 0.1, -0.295, 0, 3); });
    iBook(room, tx + 0.1, th, tz + 0.12);
    g.put(9.0, -1.0, 0, memo('ott', (q) => F.ottoman(q, { color: C.blueSoft })), 0.35);
    g.put(9.1, 1.1, 0, memo('ott', (q) => F.ottoman(q, { color: C.blueSoft })), 0.35);
    sideTable(g, 6.0, 1.75, (x, y, z) => room.candles(d, x, y, z, 0, (q) => P.candleCluster(q, 0, 0, 0, 3, { mat: 'rav_bronze', s: 0.9 }), {}));
    g.put(5.9, -1.65, 0, (q) => F.floorLamp(q, {}), 0.3);
  }

  // left side: the long library table and a round study table
  const A = [-0.6, -5.2];
  longGroup(A[0], A[1], 6, 4.2, 4);
  const B = [-5.3, -5.6];
  roundGroup(B[0], B[1], 5, 0.85, { light: 5 });

  // right side
  const Cg = pol(122, 6.2);
  longGroup(Cg[0], Cg[1], 122 + 90 - 8, 3.3, 3, { alt: true, mid: (q, h) => q.tf(0, h, 0, 0.4, dast, 1.15) });
  const Dg = [6.3, 3.5];
  roundGroup(Dg[0], Dg[1], 4, 0.75, { light: 5, alt: true });

  // reading circle on the left, toward the statue
  {
    const g = frame(4.7, -5.1, -48 + 180); // facing the room centre
    g.put(-1.3, 0, 0, lounge({ seats: 2, mat: 'rav_uph', pillows: [C.bronze, C.cream] }), 1.0);
    g.put(0.5, -1.45, 115, lounge({ color: C.blueMid, pillow: C.cream, wing: true }), 0.6);
    g.put(0.6, 1.45, -120, lounge({ color: C.bronzeDeep, pillow: C.blue }), 0.6);
    let th; const [tx, tz] = g.xz(0.15, 0);
    g.put(0.15, 0, 0, (q) => { th = F.roundTable(q, 0.5, { h: 0.45 }); }, 0.55);
    room.build(d, tx, th, tz, 0, (q) => { P.bookStack(q, -0.15, 0, 0.1, 3); P.openBook(q, 0.15, 0, -0.12, { rot: 1 }); });
    room.candles(d, tx + 0.2, th, tz + 0.2, 0, (q) => P.candlestick(q, 0, 0, 0, { mat: 'rav_bronze' }), {});
    sideTable(g, -1.2, 1.35, (x, y, z) => { room.build(d, x, y, z, 0, (q) => P.bookStack(q, 0.08, 0, -0.05, 3)); iJug(room, x - 0.14, y, z + 0.1); });
    g.put(-1.3, -1.35, 0, (q) => F.floorLamp(q, { light: 8, r: 7 }), 0.3);
  }

  // chess corner by the entrance side
  roundGroup(...pol(146, 8.6), 2, 0.5, { chess: true, lounge: true, a0: L.axis + (146 + 90) * D2R });

  // writing desks under the windows
  for (const [deg, r] of [[-151, 9.0], [112, 9.5]]) {
    const g = frame(...pol(deg, r), deg + 180);
    let h; const [x, z] = g.xz(0, 0);
    h = 0.773; g.put(0, 0, 0, memo('desk', (q) => F2.writingDesk(q, 1.5)), 0.9);
    room.build(d, x, h, z, g.yaw(), (q) => { q.tf(-0.1, 0, 0.12, 0, study(0), 0.85); q.tf(0.55, 0, -0.02, 0, lamp1); if (deg < 0) q.mark('light', 0.5, 0.5, 0.2, { i: 4, r: 5, color: [1, 0.68, 0.38], size: 0.15, flicker: 0.01, vol: 0.2 }); });
    const [cx, cz] = g.xz(0.7, 0.05); chair(cx, cz, g.yaw(180) + 0.2);
  }

  // instruments
  place(...pol(14, 9.4), L.yaw(-1, -0.3), (q) => F.armillaryStand(q, { r: 0.5 }), 0.7);
  place(...pol(-22, 9.9), L.yaw(-1, 0.4), (q) => F.astrolabeStand(q, 0.4, { lift: 0.75 }), 0.5);
  place(...pol(96, 7.4), 1.2, (q) => F.armillaryStand(q, { r: 0.4, h: 1.0 }), 0.55);
  place(...pol(-76, 8.2), faceL(...pol(-76, 8.2), 0, -3), (q) => F2.easel(q), 0.5);
  place(...pol(-106, 8.6), faceL(...pol(-106, 8.6), ...pol(-106, 12)), (q) => P.lectern(q, { wood: 'rav_wood' }), 0.4);
  // floor piles
  for (const [deg, r, t] of [[-70, 10.3, 1], [37, 10.2, 2], [-135, 10.3, 4], [94, 10.3, 0.5]]) place(...pol(deg, r), t, piles, 0.4, d);

  // chandeliers over the study groups
  const chand = tplK('ravchand', (q) => F.chandelier(q, { r: 0.9, n: 10, drop: 1.6, light: 14, lr: 10 }));
  for (const [[u, v], y] of [[A, 4.0], [B, 4.2], [Cg, 4.0], [Dg, 4.3]]) {
    const [x, z] = at(u, v);
    room.build(f, x, y, z, u, (q) => { q.put(chand); q.m('rav_bronze'); q.rod([0, 1.5, 0], [0, ceilingY(L, x, z) - y + 0.1, 0], 0.016, 6); });
  }
  lap('furn');

  // ------------------------------------------------------------ floor with baked contact shade
  const grid2 = new Map(), cell = 2;
  for (const b of blobs) for (let i = Math.floor((b[0] - b[2] - 0.8) / cell); i <= Math.floor((b[0] + b[2] + 0.8) / cell); i++) for (let j = Math.floor((b[1] - b[2] - 0.8) / cell); j <= Math.floor((b[1] + b[2] + 0.8) / cell); j++) { const key = i * 100 + j; let l = grid2.get(key); if (!l) grid2.set(key, (l = [])); l.push(b); }
  buildFloor(room, L, {
    art,
    floorAO: (x, z) => {
      let a = lerp(0.55, 1, ss(0, 1.2, E.dist(x, z)));
      const l = grid2.get(Math.floor(x / cell) * 100 + Math.floor(z / cell));
      if (l) for (const b of l) { const dd = Math.hypot(x - b[0], z - b[1]) - b[2] * 0.6; if (dd < 0.8) a = Math.min(a, lerp(0.5, 1, ss(-0.2, 0.8, dd))); }
      return a;
    },
  });
  lap('floor');

  // ------------------------------------------------------------ spawns
  const sp = (u, v, tu, tv) => { const [x, z] = at(u, v); room.spawn(x, 0, z, faceL(u, v, tu, tv)); };
  sp(-2.4, 0.2, 10, 0); sp(3.5, 0.3, 10, 0); sp(0.5, 2.8, 0, 0); sp(0.5, -2.6, 0, 0); sp(7.2, -0.6, 11, 0); sp(-1.8, -2.6, 0, 0); sp(-2.5, 2.6, 0, 0);
}

function hearth(room, a, wallPut) {
  let fp;
  wallPut(a, 0.05, (q) => {
    fp = P.fireplace(q, { w: 1.4, h: 1.15, d: 0.6, jamb: 0.36, stone: 'rav_marble2', trimMat: 'rav_trim', mantel: 'rav_marble2', kind: 'seg', rich: true, H: 7.3, breast: 'rav_stone', breastD: 0.6, hearth: 'rav_slate', frieze: 'rav_carved', light: 26 });
    const bz = 0.36, bw = 2.02;
    // painted overmantel panel framed in stone
    q.m('rav_paint'); q.rectXY(-bw / 2 + 0.18, fp.top + 0.35, bw / 2 - 0.18, 6.9, bz + 0.01);
    q.m('rav_trim');
    for (const s of [-1, 1]) q.rb(s * (bw / 2 - 0.09), (fp.top + 7.3) / 2, bz + 0.03, 0.18, 7.3 - fp.top, 0.08, 0.015);
    q.rb(0, 7.3, bz / 2 + 0.05, bw + 0.2, 0.16, bz + 0.14, 0.03);
    q.rb(0, 7.05, bz + 0.03, bw, 0.3, 0.08, 0.015);
    q.tf(0, 3.9, bz + 0.01, 0, () => {
      q.m('rav_apse'); q.poly(arc2(0, 0, 0.72, 0, TAU, 40).slice(0, 40), 0.01);
      q.m('rav_bronze'); q.tf(0, 0, 0.03, [PI / 2, 0, 0], () => q.torus(0, 0, 0, 0.73, 0.055, 48, 6));
      q.tf(0, -0.08, 0.01, 0, () => buildEagle(q, { res: 0.6, plate: false, ring: false, mat: 'rav_bronze' }), 1.9);
    });
    q.m('rav_gilt');
    for (const [x, y, r] of [[0, 5.5, 0.22], [-0.45, 5.15, 0.1], [0.45, 5.15, 0.1], [-0.4, 2.6, 0.09], [0.4, 2.6, 0.09], [0, 2.45, 0.13]]) q.tf(x, y, bz + 0.012, 0, () => star3(q, 8, r, 0.04, 0.42, PI / 2, 0.65));
    for (const s of [-1, 1]) P.candlestick(q, s * 0.8, fp.top, fp.mantelZ, { mat: 'rav_bronze', h: 0.3 });
    q.tf(0, fp.top, fp.mantelZ - 0.05, 0, () => F.astrolabeStand(q, 0.14));
    q.tf(0, 6.85, bz + 0.14, 0, () => F.swag(q, 2.1, 0.85, { mat: 'rav_silk_b', trim: C.blue, folds: 5 }));
    F.rodFor(q, 2.3, 6.87, bz + 0.14, 0.14);
    for (const s of [-1, 1]) {
      q.tf(s * 1.02, 6.85, bz + 0.2, 0, () => F.silkDrop(q, 0.34, 1.6, { mat: 'rav_silk_b', border: 0.15, bmat: 'rav_silk', folds: 3, amp: 0.04, seed: 3 + s, hem: (u) => 0.5 * (s > 0 ? 1 - u : u) }));
      F.tassel(q, s * 1.02, 6.75, bz + 0.28, 1.5);
    }
  }, 1.4);
}
