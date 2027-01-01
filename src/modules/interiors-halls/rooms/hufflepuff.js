// Hufflepuff common room: a round, low, sunlit burrow of honey wood, copper and plants.
import { P, iBook, iGoblet } from '../common.js';
import { defineMats, v3, m4, lerp, saturate, smoothstep, PI, TAU, D2R, pol, yawIn, faceTo, T, C, frame, ringFrame, rng, Kit, clearCache } from './huf_util.js';
import { makeLayout, buildShell, buildFloor, fallbackGlazing, roundLeaf, entryFrame, ENTRY, RW, HUB } from './huf_shell.js';
import { hearth, badger, badgerMask } from './huf_hearth.js';
import * as F from './huf_furn.js';
import * as J from './huf_joinery.js';
import { plantTemplates, garland, strand, pot, flowers } from './huf_plants.js';
import { createSunPools, prepareSun } from './huf_sun.js';
import { createArt, prewarmHufArt } from './huf_art.js';

const WARM = [1, 0.62, 0.32];

export default {
  prewarm: prewarmHufArt,
  builders: [{
    name: 'hufflepuff',
    match: (r) => r.id === 'hufflepuff_common',
    opts: () => ({
      look: { top: [0.016, 0.011, 0.007], bot: [0.014, 0.009, 0.005], glow: [1.0, 0.6, 0.28], glowK: 1.4, density: 0.4, day: 0.12, win: [0, 1], winK: 1, fill: 0.5, env: 1.0, ceil: 0.75, base: 0.5 },
      // lamps stay low while the sun is up and glow fully after dusk
      levelFn: (v, w) => lerp(0.12 + 0.4 * (w.weather?.overcast || 0), Math.max(0.85, v), smoothstep(0.1, 0.7, w.night)),
    }),
    build,
  }],
  doors: (W) => {
    defineMats(W);
    return {
      door_664: {
        noPassage: true, noSurround: true, double: true, leafAt: 1,
        // square the doorway to the curve of the wall
        fix: (D) => { const n = D.b.n; D.b = { ...D.b, p: [D.a.p[0] - n[0] * 0.4, D.a.p[1] - n[1] * 0.4] }; },
        custom: ({ D, addLeaf }) => {
          const { r, cy, hinge: hx, z, pivot, swing } = ENTRY, fwd = entryFrame(D).dist + z;
          for (const sg of [1, -1]) {
            const hinge = -sg * hx;
            // pivot on the front face, seated just inside the mouth so the leaves swing clear of the surround
            addLeaf((k) => k.tf(-hinge, 0, -pivot, 0, () => roundLeaf(k, r - 0.01, cy, { x0: sg > 0 ? -r : 0.004, x1: sg > 0 ? -0.004 : r, dir: sg, sides: [1, -1], metal: 'iron', t: 0.08 })), [hinge, 0, fwd + pivot], { type: 'swing', a: -sg * swing });
          }
        },
      },
    };
  },
};

async function build(room, W) {
  defineMats(W);
  const sunPrep = prepareSun(W);
  const artP = createArt(W, room);
  const R = rng('huf_main');
  const L = makeLayout(room);
  const dorms = L.find('dorm');
  dorms.forEach((b, i) => { b.num = i + 2; b.ajar = i === 0; });
  buildShell(room, L);
  if (!room.ctx.services.get('castle')) for (const b of L.find('window')) fallbackGlazing(room.k, b);

  const k = room.f, d = room.d;
  const art = await artP;
  const rugR = (name, x, z, r, y = 0, tint = 1) => P.roundRug(art.kit, x, z, r, art.mat(name), { y, tint, seg: 64 });
  const PL = plantTemplates(W);
  const occ = []; // [x, z, rx, rz, yaw]
  const shade = (x, z, rx, rz = rx, yaw = 0) => occ.push([x, z, rx, rz, Math.cos(yaw), Math.sin(yaw)]);

  // ---------- placement helpers
  const tpl = (n, fn, o) => W.tpl('huf_' + n, fn, { maxDist: 60, ...o });
  const put = (x, z, yaw, fn, r = 0.5, kit = k, y = 0) => { if (r) { room.reserve(x, z, r); shade(x, z, r * 0.9); } return room.build(kit, x, y, z, yaw, fn); };
  const inst = (t, x, z, yaw = R() * TAU, s = 1, y = 0, o) => room.inst(t, x, y, z, yaw, s, o);
  const floorPlant = (t, x, z, s = 1, r = 0.3) => { inst(t, x, z, R() * TAU, s); room.colCyl(x, 0, z, r * s, 0.8); room.reserve(x, z, r * s + 0.1); shade(x, z, r * s * 1.2); };
  const at = (deg, r) => { const a = deg * D2R; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const onWall = (a, y, fn, inset = 0, kit = k) => { const p = pol(a, RW - inset); return room.build(kit, p[0], y, p[2], yawIn(a), fn); };

  // ---------- seating templates
  const blk = ['huf_weave', C.black], gld = ['huf_weave', C.gold], crm = ['huf_weave', C.cream];
  const S = {
    sofa3: tpl('sofa3', (q) => F.sofa(q, { n: 3, body: C.mustard, trim: blk, tuft: true, pillows: ['huf_damask2', 'huf_tartan', ['huf_weave', C.cream]], tassel: true, throw: [C.charcoal, C.charcoal, C.ochre, C.charcoal, C.charcoal, C.straw], throwSide: -1 })),
    sofa3b: tpl('sofa3b', (q) => F.sofa(q, { n: 3, body: C.charcoal, seat: C.charcoal, trim: gld, pillows: [C.gold, 'huf_quilt', 'huf_stripe'], throw: [C.ochre, C.ochre, C.umber, C.ochre, C.ochre, C.straw], throwSide: -1 })),
    sofa2: tpl('sofa2', (q) => F.sofa(q, { n: 2, body: 'huf_damask', trim: blk, skirt: true, pillows: [C.black, ['huf_weave', C.rust]], tassel: true })),
    wing: tpl('wing', (q) => F.sofa(q, { n: 1, body: C.charcoal, trim: gld, wing: true, back: 1.22, tuft: true, pillows: [C.gold] })),
    club: tpl('club', (q) => F.sofa(q, { n: 1, body: C.ochre, trim: blk, pillows: ['huf_damask2'] })),
    club2: tpl('club2', (q) => F.sofa(q, { n: 1, body: 'huf_tartan', trim: blk, skirt: true, pillows: [['huf_weave', C.cream]] })),
    club3: tpl('club3', (q) => F.sofa(q, { n: 1, body: C.umber, trim: gld, pillows: [C.mustard] })),
    tub: tpl('tub', (q) => F.tubChair(q, { body: C.gold, pillow: C.black })),
    tub2: tpl('tub2', (q) => F.tubChair(q, { body: C.umber, pillow: ['huf_weave', C.cream] })),
    pouf: tpl('pouf', (q) => F.pouf(q, { a: C.mustard, b: '#8a6a2e' })),
    pouf2: tpl('pouf2', (q) => F.pouf(q, { a: C.ochre, b: C.black, solid: true, r: 0.3 })),
    pouf3: tpl('pouf3', (q) => F.pouf(q, { a: C.cream, b: C.mustard, r: 0.34, h: 0.36 })),
    fc1: tpl('fc1', (q) => F.floorCushion(q, 'huf_quilt')),
    fc2: tpl('fc2', (q) => F.floorCushion(q, C.mustard, 0.65)),
    fc3: tpl('fc3', (q) => F.floorCushion(q, 'huf_stripe', 0.68, gld)),
    ott: tpl('ott', (q) => F.ottoman(q, ['leather', '#6a4630'])),
    chair: tpl('chair', (q) => F.hoopChair(q, { seat: C.mustard })),
    chair2: tpl('chair2', (q) => F.hoopChair(q, { seat: ['huf_weave', C.charcoal] })),
    side: tpl('side', (q) => F.roundTable(q, 0.3, 0.58, { th: 0.04 })),
    low: tpl('low', (q) => F.roundTable(q, 0.42, 0.46, { th: 0.045 })),
  };
  const seatW = { sofa3: 2.52, sofa3b: 2.52, sofa2: 1.86 };
  const sit = (name, x, z, yaw) => {
    room.inst(S[name], x, 0, z, yaw);
    const w = seatW[name] || (name.startsWith('chair') ? 0.5 : name.startsWith('pouf') || name.startsWith('fc') ? 0.6 : name === 'ott' ? 0.7 : 1.15);
    const dp = name.startsWith('chair') || name.startsWith('pouf') || name.startsWith('fc') || name === 'ott' ? 0.55 : 1.0;
    shade(x, z, w / 2, dp / 2, yaw);
    const f = frame(x, z, yaw), n = Math.ceil(w / 0.9);
    for (let i = 0; i < n; i++) { const [px, pz] = f.g((i - (n - 1) / 2) * (w / n), 0); room.reserve(px, pz, Math.max(dp, w / n) / 2); }
    return f;
  };
  const sitAt = (name, x, z, tx, tz, jit = 0) => sit(name, x, z, faceTo(x, z, tx, tz) + jit);
  const table = (name, x, z) => { room.inst(S[name], x, 0, z, R() * 3); const r = name === 'side' ? 0.3 : 0.42; room.reserve(x, z, r); shade(x, z, r); return name === 'side' ? 0.58 : 0.46; };
  const candles = (x, y, z, fn, o = {}) => room.candles(d, x, y, z, R() * 3, fn, o);
  const lamp = (x, y, z, light = 0, s = 1) => room.build(d, x, y, z, 0, (q) => F.tableLamp(q, 0, 0, 0, { light, s }));

  // movable variants in house style
  const mvChair = tpl('mvchair', (q) => F.hoopChair(q, { seat: ['huf_weave', C.ochre] }));
  const mvVase = [0, 1].map((i) => tpl('mvvase' + i, (q) => P.vase(q, 0, 0, 0, { color: ['#a8842e', '#b4a888', '#6a4a2a'][i], h: 0.3 + i * 0.04, urn: i === 1 }), { tier: 2, maxDist: 40 }));
  const mvJug = tpl('mvjug', (q) => P.jug(q, 0, 0, 0, { mat: 'ceramic', tint: T('#c8a860') }), { tier: 2, maxDist: 40 });
  const chairM = (x, z, yaw) => { room.seat(x, 0, z, yaw, 'chair', 0.49); room.movable(mvChair, x, 0, z, yaw, { kind: 'prop', lift: 0.5, radius: 0.45, tags: ['chair'] }); room.reserve(x, z, 0.3); };
  let vi = 0;
  const vase = (x, y, z, s = 1) => room.movable(mvVase[vi++ % 2], x, y, z, R() * 3, { kind: 'breakable', breakable: true, lift: 0.18, radius: 0.25, s, shard: [0.6, 0.45, 0.2] });
  const jug = (x, y, z) => room.movable(mvJug, x, y, z, R() * 3, { kind: 'breakable', breakable: true, lift: 0.14, radius: 0.2 });

  // =================================================================== hearth
  const HB = L.find('hearth')[0];
  const H = ringFrame(HB.a, RW - 0.2);
  let hm;
  room.build(k, H.x, 0, H.z, H.yaw, (q) => { hm = hearth(q, { light: 30 }); });
  { const [x, z] = H.g(0, 0.5); shade(x, z, 1.7, 0.7, H.yaw); room.reserve(x, z, 1.6); }
  // mantel dressing
  {
    const y = hm.top, z = hm.shelfZ - 0.02;
    for (const s of [-1, 1]) {
      const [x, , zz] = H.p(s * 1.3, 0, z);
      candles(x, y, zz, (q) => { P.candlestick(q, 0, 0, 0, { mat: 'huf_copper2', h: 0.3, ch: 0.24, drips: 1 }); P.candlestick(q, -s * 0.02, 0, 0.13, { mat: 'huf_copper2', h: 0.18, ch: 0.16, drips: 1 }); }, s > 0 ? { light: 2.5, r: 4 } : {});
      const [cx, , cz] = H.p(s * 0.6, 0, z);
      inst(s > 0 ? PL.flowY : PL.flowW, cx, cz, H.yaw + s * 0.3, 0.85, y);
    }
    const [x, , zz] = H.p(0, 0, z);
    d.tf(x, y, zz, H.yaw, () => { d.m('huf_ebony'); d.rcyl(0, 0, 0, 0.09, 0.03, 0.008, 16); F.helgaCup(d, 0, 0.03, 0, 1.25); });
    const [vx, , vz] = H.p(-0.32, 0, z + 0.04); vase(vx, y, vz, 0.75);
    const [jx, , jz] = H.p(0.32, 0, z + 0.05); d.tf(jx, y, jz, 0, () => F.copperPot(d, 0, 0, 0, 0.07, { lid: true, hk: 1.4 }));
  }
  // soft light on the portrait
  { const p = H.p(0, 2.9, 1.9); room.light(p[0], p[1], p[2], { i: 2, r: 3.4, color: [1, 0.72, 0.46], size: 0.6, flicker: 0, mode: 'fire', vol: 0 }); }

  // hearth circle: open toward the middle of the room so the fire reads from across it
  {
    const g = (x, z) => H.g(x, z);
    const [rx, rz] = g(0, 2.9);
    rugR('comb', rx, rz, 2.1);
    const [tx, tz] = g(0.1, 2.85);
    put(tx, tz, 0.3, (q) => {
      const h = F.drumTable(q, 0.55, 0.44);
      F.teapotC(q, 0.12, h, -0.1, 0.6); P.cup(q, -0.15, h, 0.18, { color: '#c8b890' }); P.cup(q, 0.25, h, 0.2, { color: '#b89440' });
      F.biscuits(q, -0.22, h, -0.12);
    }, 0.55);
    iBook(room, tx + 0.02, 0.44, tz + 0.33);
    const [fx, fz] = g(0, 0.8);
    let [x, z] = g(1.85, 3.0); sitAt('sofa2', x, z, ...g(-0.6, 2.1), 0.02);
    [x, z] = g(-1.75, 2.5); sitAt('wing', x, z, ...g(0.4, 2.0), 0.08);
    [x, z] = g(0.0, 4.25); sitAt('pouf2', x, z, fx, fz, 0.1);
    [x, z] = g(-0.85, 1.8); sit('fc1', x, z, faceTo(x, z, fx, fz));
    [x, z] = g(-1.55, 3.75); const h = table('side', x, z); lamp(x, h, z, 4);
    [x, z] = g(-1.95, 0.95); put(x, z, 0.5, (q) => F.logBasket(q), 0.35);
    [x, z] = g(2.0, 1.05); floorPlant(PL.broad, x, z, 1.0);
    [x, z] = g(-2.6, 2.3); put(x, z, 1, (q) => F.knitting(q), 0.2, d);
  }

  // =================================================================== window bays
  const WB = L.find('window');
  const dancers = [];
  const dance = (x, y, z, i = 0) => {
    d.tf(x, y, z, 0, () => { const top = pot(d, 0.11, 'glaze', { color: i % 2 ? '#b8ac90' : '#a8842e', band: '#2e2a26' }); dancers.push({ p: room.W(x, y + top - 0.01, z), ph: R() * 6, t: i % 2 ? PL.dancer2 : PL.dancer }); });
  };
  let ci = 0;
  const cactus = (x, y, z, s = 1) => inst(PL.cacti[(ci++ * 3 + (ci >> 2)) % PL.cacti.length], x, z, R() * TAU, s * R.range(0.88, 1.15), y);

  WB.forEach((b, i) => {
    // pots on the sill
    const sill = (off, t, s = 0.8) => { const p = pol(b.a + off / RW, RW - 0.18); inst(t, p[0], p[2], yawIn(b.a) + R.range(-0.5, 0.5), s, b.sillY); };
    const sets = [[PL.flowY, null, PL.cacti[4]], [PL.cacti[1], PL.fernS, PL.cacti[6]], [PL.flowW, null, PL.flowY], [PL.cacti[2], PL.cacti[5], PL.strapS], [PL.flowO, PL.cacti[7], null]];
    [-0.66, 0.08, 0.64].forEach((o, j) => { const t = sets[i % 5][j]; if (t) sill(o + R.range(-0.08, 0.08), t, 0.9); });
    // grass and dandelions outside the glass
    inst(PL.tuft, b.moss[0], b.moss[2], yawIn(b.a), 1, b.moss[1]);
  });

  // W1: tiered curved cactus theatre
  {
    const b = WB[0];
    const rows = J.plantTheatre(room, k, b.a, 2.9, [[0.36, 1.0], [0.68, 0.68], [0.98, 0.36]]);
    for (const s of rows) {
      const n = Math.floor(s.len / 0.3);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 + R.range(-0.2, 0.2)) / n, p = s.at(lerp(0.04, 0.96, u), R.range(-0.02, 0.03));
        if ((s.j === 1 && (i === 2 || i === 6)) || (s.j === 2 && i === 3)) dance(p.x, p.y, p.z, i);
        else if (s.j === 0 && (i === 0 || i === n - 1)) inst(PL.fernS, p.x, p.z, R() * 6, 1.1, p.y);
        else if (R() < 0.1) continue;
        else if (R() < 0.15) inst(R.pick([PL.flowY, PL.flowO]), p.x, p.z, R() * 6, 0.9, p.y);
        else cactus(p.x, p.y, p.z, s.j === 2 ? 0.95 : 1.1);
      }
    }
    const c = pol(b.a, RW - 0.5); shade(c[0], c[2], 1.5, 0.5, yawIn(b.a)); room.reserve(c[0], c[2], 1.2);
    const w = pol(b.a + 0.12, RW - 1.3); F.wateringCan(d, w[0], 0, w[2], 2.2);
  }
  // W2-W4: window seats
  const bq = [
    { seat: C.mustard, back: 'huf_damask', pillows: [C.black, 'huf_tartan', ['huf_weave', C.cream]] },
    { seat: C.ochre, back: C.ochre, pillows: ['huf_stripe', 'huf_damask2', C.gold, ['huf_weave', C.olive]] },
    { seat: ['huf_weave', '#9a7c44'], back: 'huf_quilt', pillows: [C.rust, C.black, C.mustard] },
  ];
  [1, 2, 3].forEach((i, j) => {
    const b = WB[i]; J.banquette(room, k, b.a, 2.9, bq[j]);
    const c = pol(b.a, RW - 0.35); shade(c[0], c[2], 1.5, 0.4, yawIn(b.a));
    for (const o of [-0.12, 0, 0.12]) { const p = pol(b.a + o, RW - 0.35); room.reserve(p[0], p[2], 0.5); }
  });
  // W5: games nook
  {
    const b = WB[4], c = pol(b.a, RW - 1.25), f = frame(c[0], c[2], yawIn(b.a));
    put(c[0], c[2], yawIn(b.a), (q) => { const h = F.roundTable(q, 0.45, 0.7); P.chessSet(q, 0, h, 0); }, 0.45);
    let [x, z] = f.g(-0.95, -0.05); sitAt('tub', x, z, c[0], c[2], 0.15);
    [x, z] = f.g(0.95, 0.0); sitAt('tub2', x, z, c[0], c[2], -0.2);
    const [gx, gz] = f.g(0.3, 0.25); iGoblet(room, gx, 0.7, gz, 'copper');
    rugR('comb', c[0], c[2], 1.35, 0, [0.85, 0.85, 0.8]);
  }
  // low tables before the window seats
  {
    let p = pol(WB[2].a + 0.07, RW - 1.6); table('low', p[0], p[2]);
    d.tf(p[0], 0.46, p[2], 0.4, () => { F.fruitBowl(d, -0.1, 0, 0.05); F.mug(d, 0.18, 0, -0.1, C.mustard); F.mug(d, 0.15, 0, 0.15); });
    p = pol(WB[1].a - 0.08, RW - 1.55); table('side', p[0], p[2]);
    candles(p[0], 0.58, p[2], (q) => P.candleCluster(q, 0, 0, 0, 3, { mat: 'huf_copper', s: 0.9 }), { light: 2.5, r: 4 });
    p = pol(WB[3].a + 0.1, RW - 1.5); table('low', p[0], p[2]);
    d.tf(p[0], 0.46, p[2], 1, () => { P.openBook(d, 0.05, 0, 0.08, { rot: 0.3 }); F.mug(d, -0.22, 0, -0.12, C.olive); });
    iBook(room, p[0] + 0.15, 0.46, p[2] - 0.2);
    p = pol(WB[2].a - 0.12, RW - 1.75); sitAt('pouf3', p[0], p[2], ...at(90, 8));
    for (const i of [1, 2, 3]) { const c = pol(WB[i].a, RW - 1.7); P.roundRug(k, c[0], c[2], 1.15, 'art_rug_braid', { tint: [0.8, 0.76, 0.7], seg: 40 }); }
  }
  // greenery at the ribs between windows
  [[1, PL.strap, 1.1], [2, PL.fernW, 1.15], [3, PL.broad, 0.95], [4, PL.fernL, 1.1], [5, PL.cereus, 1.0]].forEach(([i, t, s]) => {
    const p = pol(L.ribs[i], RW - 0.62); floorPlant(t, p[0], p[2], s);
  });

  // =================================================================== other bays
  // cactus wall: bowed open shelves crowded with pots
  {
    const b = L.find('cacti')[0];
    const rows = J.bowShelves(room, k, b.a, 3.0, { levels: [0.4, 0.9, 1.4, 1.9, 2.38], d: 0.46, H: 3.0, spring: 1.75 });
    for (const s of rows) {
      const n = Math.floor(s.len / 0.25);
      for (let i = 0; i < n; i++) {
        const u = lerp(0.05, 0.95, (i + 0.5 + R.range(-0.2, 0.2)) / n);
        if ((Math.abs(u - 0.5) < 0.13 / s.len && s.j < 4) || R() < 0.05) continue;
        const p = s.at(u, R.range(0.4, 0.62));
        if ((s.j === 1 && i === 3) || (s.j === 2 && i === 7)) dance(p.x, p.y, p.z, i);
        else if ((s.j === 3 || s.j === 1) && (i === 0 || i === n - 1)) inst(PL.trail, p.x, p.z, p.yaw, 1.0, p.y);
        else if (s.j === 4 && i === (n >> 1)) inst(PL.fernM, p.x, p.z, 0, 0.75, p.y);
        else if (s.j === 0 && i % 4 === 1) inst(PL.fernS, p.x, p.z, R() * 6, 1.1, p.y);
        else if (R() < 0.14) inst(R.pick([PL.flowY, PL.flowO, PL.flowW]), p.x, p.z, R() * 6, 0.9, p.y);
        else cactus(p.x, p.y, p.z, R() < 0.25 ? 1.2 : 1.05);
      }
    }
    const c = pol(b.a, RW - 0.25); shade(c[0], c[2], 1.6, 0.3, yawIn(b.a)); room.reserve(c[0], c[2], 1.0);
    const w = pol(b.a - 0.1, RW - 0.8); F.wateringCan(d, w[0], 0, w[2], 0.7);
  }
  // book wall
  {
    const b = L.find('books')[0];
    const U = J.archedUnit(room, k, L, b, { d: 0.34, pitch: 0.38, baseH: 0.8, maxH: 2.95, rise: 0.6 });
    for (const s of U.slots) {
      const q = (s.q0 + s.q1) / 2, p = pol(q, RW - s.d * 0.55, s.y);
      if ((s.i === 0 && s.j === 2) || (s.i === 2 && s.j === 1)) { inst(s.i ? PL.fernS : PL.cacti[1], p[0], p[2], 0, 0.9, s.y); J.bookSlot(k, { ...s, q1: lerp(s.q0, s.q1, 0.33), len: s.len / 3 }); J.bookSlot(k, { ...s, q0: lerp(s.q0, s.q1, 0.67), len: s.len / 3 }); }
      else if (s.i === 1 && s.j === 1) { d.tf(p[0], s.y, p[2], yawIn(q), () => { badger(d, { pose: 'trot', h: 0.3, flat: 0.9, wood: 'huf_wood' }); }); }
      else J.bookSlot(k, s);
    }
    const c = pol(b.a, RW - 0.25); shade(c[0], c[2], 1.6, 0.3, yawIn(b.a));
  }
  // hall bay: dresser with copperware, notice board and pegs
  {
    const b = L.find('hall')[0], a = b.a;
    const da = a + 0.09, hw = 0.85 / RW;
    const top = J.lowCupboard(k, room, da - hw, da + hw, 0.9, 0.5);
    const c = pol(da, RW - 0.25); shade(c[0], c[2], 0.9, 0.3, yawIn(da));
    let p = top(0.2); d.tf(p.x, p.y, p.z, p.yaw, () => F.cake(d, 0, 0, 0));
    p = top(0.52); d.tf(p.x, p.y, p.z, p.yaw + 0.2, () => F.breadBoard(d, 0, 0, 0));
    p = top(0.8); jug(p.x, p.y, p.z);
    p = top(0.92, 0.6); iGoblet(room, p.x, p.y, p.z, 'copper');
    p = top(0.68, 0.25); F.teapotC(d, p.x, p.y, p.z, p.yaw);
    const s1 = J.shelf(k, da - hw, da + hw, 1.5, 0.26), s2 = J.shelf(k, da - hw * 0.8, da + hw * 0.8, 2.0, 0.24);
    for (let i = 0; i < 6; i++) { p = s1((i + 0.5) / 6); if (i % 3 === 0) F.copperPot(d, p.x, p.y, p.z, 0.09, { lid: i === 0 }); else if (i % 3 === 1) F.jar(d, p.x, p.y, p.z, 1.2, ['#b07a20', '#7a2a18', '#8a8a30'][i % 3]); else d.tf(p.x, p.y, p.z, p.yaw, () => d.tf(0, 0.12, -0.06, [-0.2, 0, 0], () => d.tf(0, 0, 0, [PI / 2, 0, 0], () => P.plate(d, 0, 0, 0, 0.12, { mat: 'huf_glaze', tint: T(i > 2 ? C.mustard : C.cream) })))); }
    for (let i = 0; i < 5; i++) { p = s2((i + 0.5) / 5); if (i === 2) F.kettle(d, p.x, p.y, p.z, 0.8, p.yaw); else if (i % 2) F.jar(d, p.x, p.y, p.z, 1.1, i > 2 ? '#6a3a20' : '#c08a30'); else inst(i ? PL.flowY : PL.cacti[0], p.x, p.z, 0, 0.8, p.y); }
    const na = a - 0.115;
    onWall(na, 1.72, (q) => J.noticeBoard(q, 1.3, 0.95), 0.04);
    const bp = pol(na, RW - 0.4);
    put(bp[0], bp[2], yawIn(na), (q) => { P.bench(q, 1.3, { wood: 'huf_wood', seat: C.mustard, seatMat: 'huf_velvet', mark: false, d: 0.4 }); q.mark('col', 0, 0, 0, { sx: 1.3, sy: 0.5, sz: 0.4 }); }, 0.5);
    const f = frame(bp[0], bp[2], yawIn(na)); let [x, z] = f.g(-0.3, 0); room.seat(x, 0, z, yawIn(na), 'sofa', 0.5);
    [x, z] = f.g(0.35, 0); d.tf(x, 0.51, z, yawIn(na) + 0.3, () => F.satchel(d));
  }

  // wall hangings
  const hangArt = (name, a, y, w, h, inset = 0.13) => {
    const p = pol(a, RW - inset);
    art.kit.tf(p[0], y, p[2], yawIn(a), () => {
      art.kit.m(art.mat(name));
      art.kit.drape(w, h, { uv01: true, folds: Math.round(w * 2.4), amp: 0.012, nv: 5, both: false, res: 4, pen: (u, v) => art.kit.occ(0.88 + 0.12 * Math.sin(u * 30)) });
    });
    onWall(a, y, (q) => {
      q.m('huf_wood2'); q.rod([-w / 2 - 0.1, h + 0.03, 0], [w / 2 + 0.1, h + 0.03, 0], 0.02, 8);
      q.m('huf_copper2'); for (const s of [-1, 1]) { q.ball(s * (w / 2 + 0.13), h + 0.03, 0, 0.036, 1, 8); q.rod([s * w * 0.35, h + 0.03, 0], [s * w * 0.35, h + 0.03, -inset - 0.05], 0.012, 4); }
      q.m('huf_weave', T(C.black)); const n = Math.round(w / 0.3); for (let i = 0; i <= n; i++) q.bx(lerp(-w / 2 + 0.05, w / 2 - 0.05, i / n), h + 0.02, 0, 0.05, 0.08, 0.055);
    }, inset);
  };
  // tapestry bay with a settle beneath
  {
    const b = L.find('tapestry')[0];
    hangArt('tap', b.a, 1.12, 2.5, 1.875);
    J.banquette(room, k, b.a, 2.6, { seat: C.charcoal, back: 'huf_damask2', pillows: [C.gold, 'huf_quilt', ['huf_weave', C.cream]] });
    const c = pol(b.a, RW - 0.35); shade(c[0], c[2], 1.3, 0.4, yawIn(b.a));
  }

  // =================================================================== doors dressing
  dorms.forEach((b, i) => {
    const g = b.door, f = frame(g.F.x, g.F.z, g.F.yaw);
    const [mx, mz] = f.g(0, 0.8);
    P.roundRug(k, mx, mz, 0.6, 'art_rug_braid', { tint: [0.7, 0.64, 0.58], seg: 32 });
    room.reserve(mx, mz, 0.9);
    const pts = []; for (let j = 0; j <= 8; j++) { const t = lerp(i % 2 ? 0.1 : 0.5, i % 2 ? 2.6 : 3.0, j / 8), r = g.r + g.flare + 0.3 + 0.05 * Math.sin(j * 2); pts.push(f.p(Math.cos(t) * r, g.cy + Math.sin(t) * r, 0.27)); }
    const n = [Math.sin(g.F.yaw), 0.2, Math.cos(g.F.yaw)];
    garland(k, pts, () => n, { per: 4, taper: true, size: 0.11, sub: 4 });
    for (const j of [1, 3, 6]) strand(k, pts[j], [n[0], 0, n[2]], R.range(0.3, 0.6), { bulge: 0.05, sway: 0.3 });
    if (b.ajar) { const p = f.p(0.3, 1.5, -g.depth + 0.05); room.light(p[0], p[1], p[2], { i: 2, r: 3, color: WARM, mode: 'always', size: 0.2, vol: 0.1 }); }
  });
  {
    const b = L.find('entry')[0], g = b.door, f = frame(g.F.x, g.F.z, g.F.yaw);
    const [mx, mz] = f.g(0, 1.1); room.reserve(mx, mz, 1.5);
    rugR('comb', mx, mz, 0.85, 0, [0.8, 0.75, 0.7]);
    const n = [Math.sin(g.F.yaw), 0.2, Math.cos(g.F.yaw)], pts = [];
    for (let j = 0; j <= 10; j++) { const t = lerp(-0.1, PI + 0.1, j / 10), r = g.r + g.flare + 0.33 + 0.04 * Math.sin(j * 1.7); pts.push(f.p(Math.cos(t) * r, g.cy + Math.sin(t) * r, ENTRY.zf + 0.15)); }
    garland(k, pts, () => n, { per: 4, taper: true, size: 0.12, sub: 4 });
    k.tf(...f.p(0, g.cy + g.r + g.flare + 0.16, ENTRY.zf + 0.17), g.F.yaw, () => badgerMask(k, 0.14));
  }

  // sconces on selected ribs
  const sconces = [[6, 3], [7, 3], [9, 3], [10, 0], [11, 3]];
  for (const [i, li] of sconces) onWall(L.ribs[i], 1.72, (q) => F.sconce(q, li ? { light: li, r: 5 } : {}), 0.25);

  // =================================================================== middle of the room
  rugR('sun', -0.2, 1.0, 2.6, 0.004);

  // the great lounge west of the sunlit clearing, its sofa turned toward the main viewpoint
  {
    const cx = -2.75, cz = 1.75;
    P.roundRug(k, cx - 0.1, cz + 0.2, 1.75, 'art_rug_braid', { tint: [0.78, 0.72, 0.66] });
    put(cx, cz, 0.8, (q) => { const h = F.drumTable(q, 0.52, 0.43); q.tf(-0.12, h, 0.05, 0, () => { const y = pot(q, 0.09, 'copper'); flowers(q, y, 0.28, '#d0a83c', { n: 7 }); }); P.bookStack(q, 0.2, h, -0.14, 2); F.mug(q, 0.16, h, 0.24, C.mustard); }, 0.52);
    iGoblet(room, cx - 0.25, 0.43, cz - 0.25, 'copper');
    sitAt('sofa3', -2.55, 3.35, -3.0, 0.4, 0.03);
    sitAt('club', -4.5, 1.95, -2.75, 1.6, -0.05);
    const h = table('side', -4.35, 3.3); lamp(-4.35, h, 3.3, 4);
    sitAt('pouf', -1.55, 0.85, cx, cz);
    sitAt('fc2', -3.2, 0.35, cx, cz, 0.25);
    floorPlant(PL.fernL, -0.75, 4.25, 0.8);
  }
  // a reader basking east of the clearing
  {
    sitAt('club2', 2.35, 4.2, 1.1, 2.6, 0.05);
    const h = table('side', 1.35, 4.75); vase(1.35, h, 4.75);
    sitAt('ott', 1.6, 3.15, 2.35, 4.2, 0.1);
    sitAt('fc3', 0.6, 3.5, 2.35, 4.2, 0.3);
  }
  // greenery framing the open floor before the cactus wall
  {
    const [x, z] = at(180, 6.2);
    floorPlant(PL.broad, x, z, 1.05);
    const [px, pz] = at(176, 5.6); put(px, pz, 0, (q) => F.plantStand(q, 0.55, 0.2), 0.25); inst(PL.fernM, px, pz, 0.5, 1.0, 0.55);
  }

  // study table
  {
    const [tx, tz] = at(-47, 4.85), yaw = faceTo(tx, tz, 0, 0) + 0.05, f = frame(tx, tz, yaw);
    P.rug(art.kit, tx, tz, 3.5, 2.62, art.mat('kilim'), yaw, { y: 0.008, edge: '#3a2f26' });
    let h; put(tx, tz, yaw, (q) => { h = F.longTable(q, 2.2, 1.0); }, 0);
    shade(tx, tz, 1.1, 0.5, yaw); for (const o of [-0.7, 0, 0.7]) room.reserve(...f.g(o, 0), 0.6);
    const seats = [[-0.55, -0.76, 0], [0.55, -0.78, 0.1], [-0.58, 0.78, PI - 0.12], [0.55, 0.84, PI + 0.2], [-1.42, 0.05, PI / 2 + 0.1], [1.45, -0.05, -PI / 2 - 0.15]];
    seats.forEach(([x, z, r], i) => { const [wx, wz] = f.g(x, z); if (i === 3 || i === 5) chairM(wx, wz, yaw + r); else sit(i % 2 ? 'chair2' : 'chair', wx, wz, yaw + r); });
    d.tf(tx, h, tz, yaw, () => {
      P.openBook(d, -0.55, 0, -0.24, { rot: PI + 0.1 }); P.openBook(d, 0.55, 0, 0.24, { rot: -0.15, w: 0.17, h: 0.23 });
      P.sheet(d, 0.52, 0, -0.24, { rot: PI + 0.2 }); P.sheet(d, -0.52, 0, 0.26, { rot: 0.3 }); P.sheet(d, -0.38, 0.003, 0.29, { rot: -0.2 });
      P.inkwell(d, 0.28, 0, -0.12); P.inkwell(d, -0.25, 0, 0.15, { dir: [-0.3, 1, 0.2] });
      P.bookStack(d, -0.9, 0, 0.28, 4); P.bookStack(d, 0.92, 0, -0.27, 3);
      P.scroll(d, 0.9, 0, 0.28, { rot: 0.4, ribbon: '#a07c30' }); P.scroll(d, 0.86, 0, 0.36, { rot: 0.2, ribbon: '#2e2a26' });
      F.mug(d, -0.88, 0, -0.28, C.mustard);
    });
    let [x, z] = f.g(0, 0); lamp(x, h, z, 5, 1.05);
    [x, z] = f.g(0.25, 0.05); iBook(room, x, h, z);
    [x, z] = f.g(-0.28, -0.1); iBook(room, x, h, z);
    [x, z] = f.g(0.82, -0.05); iGoblet(room, x, h, z, 'copper');
  }

  // tea lounge between the entrance and the bookcase
  {
    const cx = -1.6, cz = -4.15;
    const f = frame(cx, cz, faceTo(cx, cz, -1.2, 0)); // +z toward the centre, +x toward the entrance
    rugR('comb', cx, cz, 1.85, 0, [0.9, 0.88, 0.85]);
    put(cx, cz, 0, (q) => {
      const h = F.roundTable(q, 0.55, 0.56);
      F.cake(q, 0.05, h, 0.05); F.teapotC(q, -0.28, h, 0.12, 2); F.biscuits(q, 0.26, h, -0.2);
      P.cup(q, 0.3, h, 0.2, { color: '#c8b898' }); P.cup(q, -0.1, h, 0.36, { color: '#b08c40' });
    }, 0.55);
    jug(cx - 0.25, 0.56, cz - 0.25);
    let [x, z] = f.g(-0.1, -1.25); sitAt('sofa3b', x, z, cx, cz, -0.03);
    [x, z] = f.g(1.0, 1.05); sitAt('club3', x, z, cx, cz, -0.1);
    [x, z] = f.g(-1.75, -1.4); put(x, z, 0, (q) => F.floorLamp(q, { light: 5 }), 0.2);
    [x, z] = f.g(-1.5, 0.0); sitAt('tub2', x, z, cx, cz, 0.1);
    [x, z] = f.g(1.55, -0.45); const h = table('side', x, z);
    candles(x, h, z, (q) => P.candelabra(q, 0, 0, 0, { mat: 'huf_copper2', h: 0.3, arms: 3, span: 0.1, ch: 0.14 }), { light: 3, r: 4.5 });
  }

  // floor plants softening the gaps
  {
    let [x, z] = at(241.5, 7.2); put(x, z, 0, (q) => F.plantStand(q, 0.75, 0.2), 0.25); inst(PL.fernM, x, z, 1, 1.1, 0.75);
    [x, z] = at(214, 7.15); floorPlant(PL.tree, x, z, 0.95, 0.35);
    [x, z] = at(188, 7.35); floorPlant(PL.fernW, x, z, 0.95);
    [x, z] = at(296.5, 7.3); floorPlant(PL.strap, x, z, 0.95, 0.25);
    [x, z] = at(269.5, 7.25); put(x, z, 0, (q) => F.plantStand(q, 0.6, 0.2), 0.25); inst(PL.sunflow, x, z, 2, 1.1, 0.6);
    [x, z] = at(326.5, 7.3); floorPlant(PL.fernM, x, z, 1.3, 0.2);
  }

  // =================================================================== overhead
  const hubY = L.base(HUB) - 0.45, chY = 3.0;
  room.build(k, 0, chY, 0, 0.2, (q) => F.chandelier(q, { r: 1.05, drop: hubY - chY + 0.1, light: 10, lr: 8 }));

  const hang = (t, deg, r, y, s = 1) => {
    const [x, z] = at(deg, r), top = L.ceilXZ(x, z);
    inst(t, x, z, R() * TAU, s, y);
    k.m('bronze'); k.rod([x, y + 0.64 * s, z], [x, top + 0.02, z], 0.008, 4);
    k.lathe2(x, top - 0.06, z, [[0.01, 0], [0.06, 0.04], [0.07, 0.1]], { seg: 8 });
  };
  hang(PL.hangIvy, 50, 6.3, 2.95); hang(PL.hangFern, 77, 6.5, 3.0); hang(PL.hangIvy, 104, 6.4, 3.0, 1.05); hang(PL.hangFlow, 131, 6.4, 2.95);
  hang(PL.hangFern, 160, 5.6, 3.0); hang(PL.hangIvy, 26, 4.4, 3.1, 0.9); hang(PL.hangFlow, 186, 5.2, 3.05); hang(PL.hangIvy, 262, 3.6, 3.15, 0.95);
  hang(PL.hangFern, 330, 4.6, 3.1); hang(PL.hangFlow, 112, 4.3, 3.2, 0.9); hang(PL.hangIvy, 300, 5.0, 3.05, 0.9);

  const lanternAt = (x, z, y, light) => {
    const top = L.ceilXZ(x, z);
    room.build(k, x, y, z, 0, (q) => { F.lantern(q, { s: 1.1, light, r: 5.5 }); q.m('bronze'); q.rod([0, 0.22, 0], [0, top - y + 0.02, 0], 0.008, 4); q.lathe2(0, top - y - 0.06, 0, [[0.01, 0], [0.06, 0.04], [0.07, 0.1]], { seg: 8 }); });
  };
  lanternAt(...at(144, 6.75), 2.4, 4);
  lanternAt(...at(283, 5.8), 2.8, 4);
  lanternAt(...at(236, 6.6), 2.75, 3);
  lanternAt(0.3, 4.9, 2.85, 3.5);

  // ivy swags between ribs along the outer purlin
  for (const b of L.bays) {
    if (b.kind === 'hearth' || (b.i % 2 && b.kind !== 'window')) continue;
    const pts = []; for (let j = 0; j <= 6; j++) { const t = j / 6, a = lerp(b.a0, b.a1, t); pts.push(pol(a, 5.6, L.ceil(5.6, a) - 0.17 - Math.sin(t * PI) * 0.35)); }
    garland(k, pts, (p) => v3.norm([-p[0], -3, -p[2]]), { per: 3, size: 0.12, sub: 3, spread: 0.07 });
    for (const j of [2, 3, 4]) if (R() < 0.6) strand(k, pts[j], v3.norm([-pts[j][0], 0, -pts[j][2]]), R.range(0.25, 0.5), { bulge: 0.02, sway: 0.4 });
  }
  // ivy climbing a few posts
  for (const i of [1, 3, 5, 8]) {
    const a = L.ribs[i], pts = [];
    for (let j = 0; j <= 8; j++) { const t = j / 8, y = lerp(0.5, 2.3, t), o = Math.sin(t * 9 + i) * 0.2; pts.push(pol(a + o / RW, RW - 0.3 + Math.abs(o) * 0.6, y)); }
    for (let j = 1; j <= 5; j++) { const r = RW - 0.3 - j * 0.4; pts.push(pol(a + Math.sin(j * 1.5) * 0.03, r, L.base(r) - 0.27)); }
    garland(k, pts, (p) => v3.norm([-p[0], p[1] > 2.4 ? -6 : 0, -p[2]]), { per: 3, size: 0.11, sub: 3, taper: true, r: 0.015 });
  }

  // =================================================================== dancing cacti
  for (const c of dancers) room.inst(c.t, ...room.L(c.p), 0, 1.2, { tag: 'dance', dynamic: true, pad: 0.3, ref: (b, i) => { c.b = b; c.i = i; } });
  const M = new Float32Array(16);
  room.updaters.push((dt, t) => {
    if (!room.tierVis[1]) return;
    for (const c of dancers) {
      if (!c.b) continue;
      const ph = t * 5 + c.ph, hop = Math.abs(Math.sin(ph)) * 0.025, sq = 1 + 0.06 * Math.sin(ph * 2), s = 1.2 / Math.sqrt(sq);
      m4.compose([c.p[0], c.p[1] + hop, c.p[2]], [Math.sin(ph * 0.5) * 0.12, Math.sin(t * 0.8 + c.ph) * 1.2, Math.sin(ph) * 0.22], [s, sq * 1.2, s], M);
      c.b.setMatrix(c.i, M);
    }
  });

  // =================================================================== light
  await lighting(room, W, WB, sunPrep);

  // =================================================================== floor with contact shading
  const G = 96, GS = 18 / G, grid = new Float32Array(G * G).fill(1);
  for (const [cx, cz, rx, rz, c, s] of occ) {
    const lim = Math.max(rx, rz) * 1.3 + 0.6;
    const i0 = Math.max(0, Math.floor((cx - lim + 9) / GS)), i1 = Math.min(G - 1, Math.ceil((cx + lim + 9) / GS)), j0 = Math.max(0, Math.floor((cz - lim + 9) / GS)), j1 = Math.min(G - 1, Math.ceil((cz + lim + 9) / GS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * GS - 9 - cx, dz = j * GS - 9 - cz;
      const lx = Math.abs(dx * c - dz * s) - rx, lz = Math.abs(dx * s + dz * c) - rz;
      const dist = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0);
      const o = lerp(0.45, 1, smoothstep(-0.1, 0.5, dist)); if (o < grid[j * G + i]) grid[j * G + i] = o;
    }
  }
  buildFloor(room.k, (x, z) => {
    const fx = Math.min(G - 1.001, Math.max(0, (x + 9) / GS)), fz = Math.min(G - 1.001, Math.max(0, (z + 9) / GS)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = j * G + i;
    const o = lerp(lerp(grid[q], grid[q + 1], u), lerp(grid[q + G], grid[q + G + 1], u), v);
    return Math.min(o, lerp(0.55, 1, smoothstep(0, 1.2, RW - Math.hypot(x, z))));
  });

  for (const [x, z] of [[-0.4, 0.0], [1.4, -5.6], [-2.4, -1.4], [1.2, 0.8], [1.6, -2.0], [-4.2, -2.4]]) room.spawn(x, 0, z, faceTo(x, z, 0, 6));
  clearCache();
}

// ------------------------------------------------------------------ sunbeams and the daily rhythm of light
// where each window's light comes to rest on the floor
const LAND = [[4.6, 3.7], [1.9, 3.5], [0.0, 2.7], [-2.6, 2.8], [-4.7, 2.3]];
async function lighting(room, W, WB, prep) {
  const world = room.ctx.world;
  const beams = [];
  const block = new Kit(64); block.push(room.M); block.m('black');
  WB.forEach((b, i) => {
    const inward = [-Math.cos(b.a), 0, -Math.sin(b.a)];
    const A = pol(b.a, 8.3, b.cy);
    const land = LAND[i] || [A[0] + inward[0] * 4, A[2] + inward[2] * 4];
    const B = [land[0], 0, land[1]], hz = v3.norm([B[0] - A[0], 0, B[2] - A[2]]);
    const dir = v3.norm(v3.sub(B, A)), len = v3.dist(A, B);
    const side = [hz[2], 0, -hz[0]];
    const start = v3.mad(A, dir, -0.3), end = v3.mad(A, dir, len * 1.25);
    room.shaft(start, end, { r: 0.72, i: 0.032, color: [1, 0.72, 0.4], mode: 0 });
    room.shaft(v3.mad(start, side, 0.3), v3.mad(end, side, 0.45), { r: 0.3, i: 0.022, color: [1, 0.76, 0.46], mode: 0 });
    room.shaft(v3.mad(v3.mad(start, side, -0.3), [0, 1, 0], 0.2), v3.mad(v3.mad(end, side, -0.42), [0, 1, 0], 0.25), { r: 0.26, i: 0.018, color: [1, 0.76, 0.46], mode: 0 });
    beams.push({ o: A, d: dir, len, r: 0.7, w: [0.85, 1, 1.1, 1, 0.9][i] ?? 1 });
  });
  // keep raw sunlight out so that only the composed beams fall inside
  block.lathe2(0, 0, 0, [[9.0, -0.5], [9.0, 4.8], [0, 4.8]], { seg: 32 });
  room.hufBeams = beams;

  // furniture that may stand in a beam
  const casters = [{ kit: room.f }];
  for (const p of W.pools.values()) {
    if (p.owners[0] !== room || !p.t.kit || !/sofa|wing|club|tub|ott|pouf|low|side|chair|fern|broad|strap/.test(p.t.name)) continue;
    const cache = new Float32Array(p.t.kit.vcount * 3);
    for (const it of p.list) if (it.position[1] - room.y < 0.5) casters.push({ kit: p.t.kit, M: m4.compose(it.position, it.rotation, it.scale), cache });
  }
  const glows = room.lights.filter((l) => l.i >= 2.5 && l.mode !== 'always').sort((a, b) => b.i - a.i).map((l) => { const p = room.L(l.p); return [p[0], Math.min(p[1], 2.0), p[2], l.mode === 'fire' ? 3.8 : l.i > 8 ? 3.4 : p[1] > 2.2 ? 2.6 : 2.3]; });
  const pools = await createSunPools(room, W, prep, beams, { casters, glows });
  if (pools) room.addBatch(room.ctx.scene.add(block, { name: 'halls.huf.sunblock', layers: 'interior', castShadow: true, shadowOnly: true, shelter: false, shadowDistance: 120 }), 0);

  // warm fill from the window side
  const fills = [[-3.4, 2.6, 5.2, 10, 11], [3.4, 2.6, 5.2, 10, 11], [0, 1.6, 3.4, 8, 10]].map(([x, y, z, i, r]) => ({ p: room.W(x, y, z), i, r }));
  if (!pools) for (const b of beams) fills.push({ p: room.W(v3.mad(v3.mad(b.o, b.d, b.len), [0, 1, 0], 0.8)), i: 10, r: 3 });

  const tune = { night: 1, fire: 1.1, fill: 0.9, amb: 0.9, win: 1, shaft: 1, moon: 0.1 };
  const st = { k: 0, f: 0, n: 0, sh: -1 };
  room.hufLight = { pools, tune, st };
  const look = room.look, base = { top: look.top.slice(), bot: look.bot.slice() };
  const rx = W.rx ? 1 : 1.6;
  let shafts = null;
  const update = () => {
    const E = world.env, dl = saturate(world.daylight || 0), oc = world.weather?.overcast || 0;
    st.k = saturate(dl * 1.2) * (1 - oc * 0.8);
    st.f = dl * (1 - oc * 0.4);
    st.n = smoothstep(0.2, 0.8, world.night || 0);
    const sc = E.lightIsMoon || !E.sunColor ? [1, 0.9, 0.77] : E.sunColor;
    const col = [1.0, 0.74 * lerp(1, sc[1] / 0.9, 0.5), 0.46 * lerp(1, Math.max(0.5, sc[2] / 0.77), 0.5)];
    const f = dl * (1 - oc * 0.35) * (W.rx ? 0.4 : 0.8) * tune.win;
    look.winCol = [1.0 * f, 0.86 * f, 0.66 * f];
    // golden bounce fills the room by day
    const g = (st.f * tune.amb * rx) / Math.max(0.3, look.base + (1 - look.base) * room.level);
    look.top = [base.top[0] + 0.07 * g, base.top[1] + 0.06 * g, base.top[2] + 0.045 * g];
    look.bot = [base.bot[0] + 0.07 * g, base.bot[1] + 0.054 * g, base.bot[2] + 0.034 * g];
    look.ceil = lerp(0.85, 0.5, st.n);
    for (const l of room.lights) l.k = l.mode === 'fire' ? tune.fire * lerp(0.6, 1, st.n) : tune.night;
    pools?.set({ sun: st.k, day: st.f, night: st.n * saturate(room.level * 1.5), col });
    // moonbeams stay faint
    if (!shafts) shafts = room.batches.find((e) => e.b.name === `halls.${room.id}.shafts`)?.b;
    const sk = tune.shaft * lerp(1, tune.moon, st.n);
    if (shafts && Math.abs(sk - st.sh) > 0.005) { st.sh = sk; room.shafts.forEach((s, i) => shafts.setParams(i, s.params[0], s.params[1] * sk, s.params[2], 0)); }
  };
  update();
  room.updaters.push((dt, t, jump) => { update(); if (jump) W.writeLook?.(room); });

  W.providers.push((w) => {
    if (!room.tierVis[1] || st.f <= 0.01) return;
    const g = W.gain * (W.lightComp ?? 1) * st.f * tune.fill;
    for (const s of fills) { const I = s.i * g; w.push(s.p[0], s.p[1], s.p[2], s.r, I, I * 0.82, I * 0.6, 1.5, 0.1); }
  });
}
