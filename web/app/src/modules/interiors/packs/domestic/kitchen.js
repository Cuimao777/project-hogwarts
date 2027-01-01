// The kitchens beneath the Great Hall.
import { MAT, PI, lerp, mul, rev, rod4, tmpl, put, segArch, shift, P, cue, steam, FIRE, HOUSE, CROCKS } from './common.js';
import { X0, X1, Z0, Z1, H, TABLES, TZ0, TZ1, TW, TH, HIGH, DOOR, SECRET, ZS, PIERS, ceilAt, buildArch } from './karch.js';
import { RUN_MAIN, RUN_SWEET } from './food.js';
import { candles, hangLamp, wallLamp, torch, corona, chopper, roller, whisker, sweeper, simmer, hearth, ovens, range, copperWall, potRack, roundRack, provPole, shelves, dresser, scullery, tableG, caskRack } from './fixtures.js';
import { barrels, caskPyramid, crates, vegStand, woodStore, workTable, block, coolRack, trolley, menuBoard, clockG, crestG, greatPot, harvestTable, feastBell, feastCourse, flyingDish, towelLine } from './pieces.js';

const mid = (j) => (ZS[j] + ZS[j + 1]) / 2;
const west = (R, z, fn) => R.at(X0, 0, z, PI / 2, fn);   // local +X -> -Z
const east = (R, z, fn) => R.at(X1, 0, z, -PI / 2, fn);  // local +X -> +Z
const north = (R, x, fn) => R.at(x, 0, Z0, 0, fn);
const south = (R, x, fn) => R.at(x, 0, Z1, PI, fn);      // local +X -> -X

const LAMP = [1, 0.62, 0.32];

// ------------------------------------------------------------------ the long tables
function longTableG(g, L, D, h) {
  const n = 5, pw = D / n, th = 0.1;
  g.m(MAT.top);
  for (let i = 0; i < n; i++) { g.jit(0.2); g.uvOff = [i * 0.37, i * 1.3]; g.bb(0, h - th / 2, -D / 2 + (i + 0.5) * pw, L, th, pw - 0.005, 0.015); }
  g.uvOff = [0, 0]; g.c(1).m(MAT.oak);
  for (const s of [-1, 1]) g.bx(-L / 2 + 0.08, h - th - 0.14, s * (D / 2 - 0.13) - 0.03, L / 2 - 0.08, h - th, s * (D / 2 - 0.13) + 0.03, 'Y');
  const k = Math.max(2, Math.round(L / 3.2) + 1);
  const trestle = tmpl('trestle' + D + h, (q) => {
    q.m(MAT.oak);
    const lh = h - th;
    for (const s of [-1, 1]) {
      const z = s * (D / 2 - 0.2);
      q.bx(-0.09, 0, z - 0.09, 0.09, 0.2, z + 0.09, 'y'); q.bx(-0.09, lh - 0.18, z - 0.09, 0.09, lh, z + 0.09, 'Y');
      rev(q, [[0.08, 0], [0.11, 0.1], [0.09, 0.18], [0.05, 0.3], [0.08, lh - 0.38]], { y: 0.2, z, seg: 7, crease: 60 });
    }
    q.bx(-0.04, 0.12, -D / 2 + 0.25, 0.04, 0.2, D / 2 - 0.25, 'zZ');
  });
  for (let i = 0; i < k; i++) put(g, trestle, lerp(-L / 2 + 0.2, L / 2 - 0.2, i / (k - 1)), 0, 0);
  g.m(MAT.planks).c(0.8).bx(-L / 2 + 0.25, 0.2, -D / 2 + 0.3, L / 2 - 0.25, 0.24, D / 2 - 0.3);
  g.m(MAT.iron); for (const s of [-1, 1]) for (const e of [-1, 1]) g.bx(s * (L / 2 - 0.5) - 0.04, h - th - 0.005, e * D / 2 - 0.006, s * (L / 2 - 0.5) + 0.04, h - 0.01, e * D / 2 + 0.006);
  g.c(1);
}

const UNDER = ['stockpot', 'bigpot', 'pot', 'crate_spud', 'basket_apple', 'plates2', 'sack', 'keg', 'bowls'];

/** One station of a long table, in the table frame (x along the table). */
function station(R, kind, x0, x1, r, ctx) {
  const y = TH, c = (x0 + x1) / 2, L = x1 - x0, q = L / 4;
  const seat = (x, s) => R.seat(x, s * (TW / 2 + 0.5), s > 0 ? PI : 0, 'stand');
  const one = (k, x, z, s = 1.3, a) => P(R, k, x, y, z, a ?? r() * 6.28, { s });
  const mover = (key) => (ctx.budget[key] > 0 ? (ctx.budget[key]--, true) : false);
  const run = (k, x) => P(R, k, x, y, 0, (r() < 0.5 ? 0 : PI) + r.range(-0.03, 0.03), { s: [Math.min(1.05, (L / 2) / 2.5), 1.05, 1.05] });
  const heap = (k, x, s = 1.5) => one(k, x, 0, s, k === 'boar' ? (r() < 0.5 ? 0 : PI) : undefined);
  const mountain = (k, list, s = 1.5) => {
    const w = k === 'boar' ? 0.9 : 0.55, sc = ((L - w * 2) / 2) / 2.5;
    heap(k, c, s);
    for (const e of [-1, 1]) P(R, r.pick(list), c + e * (w + (L / 2 - w) / 2), y, 0, e > 0 ? 0 : PI, { s: [Math.max(sc, 0.8), 1.0, 1.0] });
  };
  switch (kind) {
    case 'roast':
      mountain(r() < 0.65 ? 'boar' : 'pieheap', ['run_a', 'run_b', 'run_c'], 1.6);
      steam(R, c, y + 0.45, 0, 0.4, 1.4, 0.8);
      seat(c - 1.6, 1); seat(c + 1.2, -1); seat(c + 0.2, 1);
      break;
    case 'feast':
      if (r() < 0.35) mountain(r.pick(['cheesetower', 'fruitheap', 'pieheap', 'breadheap']), RUN_MAIN);
      else { run(r.pick(RUN_MAIN), c - q); run(r.pick(RUN_MAIN), c + q); }
      if (r() < 0.5) steam(R, c + r.range(-1.5, 1.5), y + 0.3, 0, 0.3, 1.2, 0.7);
      seat(c - 1.2, -1); seat(c + 1.5, 1);
      break;
    case 'prep':
      run(r.pick(['run_c', 'run_d']), c + q);
      { const m = c - q;
        if (mover('chop')) chopper(R, m - 0.5, y, 0.42, 0.05); else one('chopboard', m - 0.5, 0.42, 1.2, 0);
        if (mover('chop')) chopper(R, m + 0.55, y, -0.42, PI - 0.05, { board: 'chopboard2' }); else one('chopboard2', m + 0.55, -0.42, 1.2, PI);
        one('vegpile', m - 0.55, -0.3, 1.4, 0.1);
        if (mover('simmer')) simmer(R, m + 0.5, y, 0.35, { s: 1.4 }); else one('stewpot', m + 0.5, 0.35, 1.4);
        one('utensilcrock', m + 0.02, -0.02, 1.3); one('condiments', m - 0.05, 0.5, 1.3, 0.3); one('carrots', m + 0.05, -0.5, 1.2);
        P(R, 'stepstool', m - 0.5, 0, TW / 2 + 0.3, 0);
        seat(m + 0.55, -1); seat(m + 0.5, 1); }
      break;
    case 'bake':
      run('run_k', c + q);
      { const m = c - q;
        if (mover('roll')) roller(R, m - 0.5, y, 0.38, 0); else { one('dough', m - 0.5, 0.38, 1.2, 0); one('pin', m - 0.3, 0.4, 1.1, 0.4); }
        one('dough', m + 0.6, -0.38, 1.25, PI); one('pin', m + 0.42, -0.4, 1.1, 0.5);
        if (mover('whisk')) whisker(R, m + 0.3, y, 0.4); else one('mixbowl', m + 0.3, 0.4, 1.3);
        one('tray_buns', m - 0.6, -0.38, 1.25, 0.05); one('tray_pies', m + 0.85, 0.3, 1.1, 1.5);
        one('basket_eggs', m - 0.05, -0.05, 1.4); one('scales', m - 0.05, -0.5, 1.1, PI);
        P(R, 'floursack', m + 0.3, 0, -(TW / 2 + 0.35), r() * 6); R.post(m + 0.3, -(TW / 2 + 0.35), 0.28, 0.55);
        seat(m - 0.5, 1); seat(m + 1.0, -1); }
      break;
    case 'sweet':
      mountain(r.pick(['epergne', 'fruitheap']), RUN_SWEET, 1.6);
      seat(c - 1.3, 1); seat(c + 1.3, -1);
      break;
    case 'simmer':
      run(r.pick(RUN_MAIN), c - q);
      { const m = c + q;
        for (let i = 0; i < 2; i++) {
          const x = m + (i ? 0.6 : -0.6), z = i ? -0.25 : 0.25, go = mover('simmer');
          simmer(R, x, y, z, { s: 1.6, kind: i ? 'souppot' : 'stewpot', stir: go, fire: go });
          one(i ? 'bread' : 'tureen', x, -z * 1.7, 1.25, 0.1);
        }
        one('bowls', m, 0.1, 1.4); one('cookbook', m, -0.45, 1.3, PI); one('utensilcrock', m + 0.05, 0.52, 1.2);
        seat(m - 0.6, 1); seat(m + 0.6, -1); }
      break;
    case 'serve':
      run('run_w', c - q); run(r.pick(RUN_MAIN), c + q);
      seat(c - 0.8, 1); seat(c + 1.0, -1);
      break;
    case 'set': { // laid exactly as it will appear upstairs
      const n = 6;
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) one('setting', x0 + 0.45 + i * ((L - 0.9) / (n - 1)), s * 0.55, 1.1, s > 0 ? 0 : PI);
      ['turkey', 'potatoes', 'ham', 'fruit', 'pies', 'pie'].forEach((k, i) => one(k, x0 + 0.5 + i * ((L - 1.0) / 5), 0, 1.25, k === 'fruit' || k === 'pie' || k === 'potatoes' ? undefined : i % 2 ? PI : 0));
      seat(c - 1, 1); seat(c + 1, -1);
      break;
    }
    case 'larder':
      mountain(r.pick(['cheesetower', 'breadheap']), ['run_k', 'run_d', 'run_b']);
      seat(c, 1); seat(c + 1.4, -1);
      break;
  }
}

const PLAN = [
  ['roast', 'prep', 'feast', 'simmer', 'bake', 'larder', 'feast', 'sweet', 'prep', 'feast'],
  ['roast', 'simmer', 'bake', 'feast', 'prep', 'roast', 'sweet', 'larder', 'simmer', 'feast'],
  ['prep', 'roast', 'larder', 'feast', 'simmer', 'sweet', 'bake', 'set', 'prep', 'feast'],
  ['roast', 'bake', 'feast', 'prep', 'roast', 'simmer', 'larder', 'sweet', 'serve', 'feast'],
];

function tables(R, st) {
  const L = TZ1 - TZ0, zc = (TZ0 + TZ1) / 2, course = 4.6;
  const ctx = { budget: { chop: 8, simmer: 7, roll: 3, whisk: 2 } };
  TABLES.forEach((T, ti) => {
    const r = R.sub('table' + ti);
    // local +X runs toward +Z
    R.at(T.x, 0, zc, -PI / 2, () => {
      R.solid(0, 0, L, TW, TH, 0);
      R.geo((g) => put(g, tmpl('longtable', (q) => longTableG(q, L, TW, TH)), 0, 0, 0));
      const plan = PLAN[ti], len = (L - course - 0.3) / plan.length;
      // fill from the +Z end so the enchanted work sits nearest the entrance
      for (let i = plan.length - 1; i >= 0; i--) {
        const a = -L / 2 + 0.15 + i * len;
        station(R, plan[i], a, a + len, r, ctx);
        if (r() < 0.6) { const s = r.sign(); P(R, 'towel', a + r.range(0.5, len - 0.5), TH + 0.002, s * TW / 2, s > 0 ? 0 : PI, { tint: r.pick([[0.75, 0.7, 0.62], [0.7, 0.5, 0.45], [0.55, 0.6, 0.7]]) }); }
      }
      // stores under the table
      for (let x = -L / 2 + 1.2; x < L / 2 - 1; x += r.range(4.5, 7.5)) {
        const k = r.pick(UNDER), s = k === 'bigpot' ? 0.7 : k === 'sack' ? 0.55 : k === 'keg' ? 0.62 : k === 'stockpot' ? 0.8 : 0.95;
        P(R, k, x, 0.24, r.range(-0.15, 0.15), k.startsWith('crate') ? r.range(-0.2, 0.2) : r() * 6, { s });
      }
      // the courses that go up when the bell rings
      for (let i = 0; i < 2; i++) feastCourse(R, L / 2 - 1.25 - i * 2.2, TH + 0.006, 0, i ? PI : 0, ti + i * 2 + (i && ti > 1 ? 1 : 0), i * 0.4 + Math.abs(T.x) * 0.06, st);
      R.seat(L / 2 - 1.4, TW / 2 + 0.5, PI, 'stand'); R.seat(L / 2 - 3.4, -(TW / 2 + 0.5), 0, 'stand'); R.seat(L / 2 + 0.6, 0, -PI / 2, 'stand');
      // house colours at the head of the table
      const [a, b] = HOUSE[T.house];
      R.geo((g) => {
        g.m(MAT.cloth).c(mul(a, 1.2)); g.hrect(L / 2 - course, -0.3, L / 2, 0.3, TH + 0.004);
        g.face([L / 2 + 0.006, TH, -0.3], [L / 2 + 0.006, TH, 0.3], [L / 2 + 0.006, TH - 0.4, 0.3], [L / 2 + 0.006, TH - 0.4, -0.3], [1, 0, 0]);
        g.c(mul(b, 1.2)); for (const s of [-1, 1]) { g.hrect(L / 2 - course, s * 0.25 - 0.02, L / 2, s * 0.25 + 0.02, TH + 0.006); g.face([L / 2 + 0.009, TH, s * 0.23], [L / 2 + 0.009, TH, s * 0.27], [L / 2 + 0.009, TH - 0.4, s * 0.27], [L / 2 + 0.009, TH - 0.4, s * 0.23], [1, 0, 0]); }
        g.c(1);
      });
    });
  });
}

function highTable(R) {
  const L = HIGH.hw * 2, D = HIGH.d, h = 0.9, r = R.sub('high');
  R.at(0, 0, HIGH.z, PI, () => { // +Z faces the hall
    R.solid(0, 0, L, D, h, 0);
    R.geo((g) => {
      tableG(g, L, D, h, { shelf: true, drawers: true });
      g.m(MAT.linen).c(0.75); g.hrect(-L / 2 + 0.2, -0.62, L / 2 - 0.2, 0.62, h + 0.004);
      g.m(MAT.cloth).c(0.4, 0.25, 0.07); for (const s of [-1, 1]) g.hrect(-L / 2 + 0.2, s * 0.57 - 0.025, L / 2 - 0.2, s * 0.57 + 0.025, h + 0.006); g.c(1);
    });
    const y = h + 0.006;
    P(R, 'boar', 0, y, 0, 0, { s: 1.7 });
    for (const s of [-1, 1]) {
      P(R, 'epergne', s * 1.6, y, 0, 1, { s: 1.6 });
      P(R, s > 0 ? 'run_a' : 'run_b', s * 3.35, y, 0, s > 0 ? 0 : PI, { s: [1, 1.15, 1] });
      P(R, 'fruitheap', s * 5.15, y, 0, s, { s: 1.5 });
      P(R, s > 0 ? 'run_s' : 'run_t', s * 6.9, y, 0, s > 0 ? PI : 0, { s: [1, 1.15, 1] });
      candles(R, s * 8.35, y, 0, { s: 1.4, light: s > 0 ? 5 : 0 });
      for (let i = 0; i < 5; i++) R.seat(s * (1.0 + i * 1.7), (i % 2 ? -1 : 1) * (D / 2 + 0.55), i % 2 ? 0 : PI, 'stand');
      for (let i = 0; i < 4; i++) P(R, r.pick(['plates3', 'stockpot', 'crate_apple', 'tureen']), s * (1 + i * 2), 0.21, 0, 0, { s: 0.85 });
    }
    steam(R, 0, y + 0.5, 0, 0.45, 1.5, 0.8);
  });
}

// ------------------------------------------------------------------ walls
function greatHearth(R) {
  north(R, 0, () => {
    const q = cue(R, 0, 1.2, 2.6);
    const hh = hearth(R, {
      w: 10.4, d: 2.4, jamb: 2.2, oh: 3.7, rise: 1.5, top: 7.9, flue: 6.0, hood: 1.6, spits: [0, 1], spitY: 1.2, spitGap: 1.05, spitIn: 0.75, kettles: 2, light: 55, r: 14, inner: 8, fh: 1.6, fi: 0.6, halo: 0.12, skipMantel: 1.3,
      use: { useY: 0, r: 1.6, prompt: '添柴拨火 Stoke the great fire', use: () => { q.sound('ignite', 0.8); q.burst('embers', [1, 0.5, 0.15], 2); q.say('火星四溅，烤架上的整猪滋滋作响。', 'Sparks fly and the hog on the spit sizzles.'); } },
      over: (g, o) => {
        // gabled stone tabernacle carrying the crest
        const y = o.lintel + 0.13, z = o.d - 0.12, hw = 1.15;
        g.m(MAT.trim);
        g.prism([[-hw, y], [hw, y], [hw, y + 1.7], [0, y + 2.6], [-hw, y + 1.7]], 0.6, z, { bevel: 0.04, back: false });
        const pts = shift(segArch(1.8, 2.0, 0.8, 10), 0, y + 0.15);
        g.m(MAT.carve).c(0.7).fill(pts, z + 0.01); g.c(1);
        g.m(MAT.trim); g.archMould(pts, 'archivoltS', 0.14, 0.1, z);
        crestG(g, 0, y + 1.1, z + 0.01, 1.05);
        // crossed spits and great chargers either side
        for (const s of [-1, 1]) {
          g.in(s * 2.5, y + 0.9, o.d - 0.3, [-0.45, 0, 0], () => {
            g.in(0, 0, 0, [PI / 2, 0, 0], () => { g.m(MAT.copper); rev(g, [[0.7, 0], [0.72, 0.06], [0.6, 0.05], [0.5, 0.0], [0.2, 0.03], [0, 0.08]], { seg: 24, crease: 50 }); g.m(MAT.brass); rev(g, [[0.45, 0.01], [0.42, 0.03], [0.39, 0.015]], { seg: 24 }); });
          });
        }
      },
    });
    R.seat(0, hh.d + 1.3, PI, 'stand'); R.seat(-3.2, hh.d + 1.2, PI, 'stand'); R.seat(3.2, hh.d + 1.2, PI, 'stand');
    R.light(0, 5.2, hh.d + 3.0, { i: 10, r: 7, color: FIRE, flicker: 0.12, mode: 'fire', size: 1.2, vol: 0.2 });
    R.emit(0, 2.6, hh.d - 1.0, { rate: 1.5, box: [2, 0.2, 0.3], velocity: [0, 0.6, 0.2], speed: 0.2, life: 4, size: 0.5, sizeEnd: 1.6, color: [0.5, 0.42, 0.36], alpha: 0.06, alphaEnd: 0, intensity: 0.25, additive: 0.3, shape: 'smoke', drag: 0.5, turbulence: 0.3, maxDistance: 40 });
  });
}

function sideHearth(R, kind, o = {}) {
  hearth(R, { w: 6.6, d: 1.8, jamb: 1.8, oh: 2.9, spits: [kind], kettles: 0, light: 40, r: 10, top: 7.6, hood: 1.8, ...o });
}

/** High wall shelf of big pots with provisions hanging beneath, to fill the upper walls. */
function highShelf(R, w, y = 3.6, o = {}) {
  const r = R.sub('hs' + R.fr.x.toFixed(1) + R.fr.z.toFixed(1));
  R.geo((g) => {
    g.m(MAT.oakd); g.bmm(-w / 2, y - 0.08, 0, w / 2, y, 0.5, 0.015);
    const n = Math.max(2, Math.round(w / 1.6) + 1);
    for (let i = 0; i < n; i++) { const x = lerp(-w / 2 + 0.2, w / 2 - 0.2, i / (n - 1)); g.bx(x - 0.04, y - 0.6, 0, x + 0.04, y - 0.08, 0.08, 'z'); rod4(g, [x, y - 0.55, 0.05], [x, y - 0.08, 0.42], 0.06); }
    if (o.hang !== false) { g.m(MAT.iron).bx(-w / 2 + 0.1, y - 0.14, 0.4, w / 2 - 0.1, y - 0.11, 0.43); }
  });
  const set = o.set || ['bigpot', 'stockpot', 'amphora', 'keg', 'cauldron', 'wheels'];
  for (let x = -w / 2 + 0.45; x < w / 2 - 0.4; x += r.range(0.85, 1.2)) {
    const k = r.pick(set), s = k === 'bigpot' ? 0.75 : k === 'amphora' ? 0.7 : k === 'wheels' ? 0.8 : k === 'cauldron' ? 0.85 : 1.15;
    P(R, k, x, y, 0.27, r() * 6, { s, solid: false });
  }
  if (o.hang !== false) for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += r.range(0.55, 0.85)) P(R, r.pick(o.hang || ['onions', 'garlic', 'herbs', 'hangham', 'salami', 'herbs']), x, y - 0.13, 0.42, r() * 6, { s: o.hs || 1.1 });
}

function walls(R) {
  // ---- north end
  greatHearth(R);
  north(R, -10.5, () => ovens(R, { n: 2, pitch: 2.7, light: 14, top: 7.6, allSteam: true }));
  north(R, 10.2, () => range(R, { w: 6.2, stirs: 2, steams: 4, light: 18, top: 7.6 }));

  // ---- west wall
  west(R, -34.8, () => { woodStore(R, 3.9); highShelf(R, 3.9, 3.6, { set: ['bigpot', 'stockpot', 'cauldron'], hang: ['hpan', 'hsauce', 'hpot'] }); });
  west(R, mid(1), () => sideHearth(R, 2));
  west(R, mid(2), () => copperWall(R, 7.0, { light: 12, arch: 1.5 }));
  west(R, mid(3), () => range(R, { w: 6.4, light: 18, top: 7.6 }));
  west(R, mid(4), () => { shelves(R, -3.5, 0.7, { h: 4.4, texAbove: 1.5 }); R.at(2.2, 0, 0, 0, () => { vegStand(R, 2.6); highShelf(R, 2.6, 3.7, { set: ['amphora', 'wheels', 'keg'] }); }); });
  west(R, mid(5), () => sideHearth(R, 1, { embers: false }));
  west(R, mid(6), () => { R.at(-1.6, 0, 0, 0, () => caskRack(R, 4, 3, { gap: 0.2 })); caskPyramid(R, 2.3, 0.65, 0, 3, { s: 0.95 }); P(R, 'barrel', 1.2, 0, 1.75, 0); candles(R, 1.2, 0.92, 1.75); highShelf(R, 6.8, 4.3, { set: ['keg', 'amphora', 'wheels'] }); });
  west(R, 23.2, () => { scullery(R, 5.2, { light: 14 }); highShelf(R, 5.2, 4.4, { set: ['bigpot', 'stockpot'], hang: ['hpan', 'hpan2', 'hsauce', 'hpot'], hs: 1.4 }); });
  west(R, 28.0, () => dresser(R, 3.0, { h: 3.4 }));
  west(R, mid(8), () => copperWall(R, 4.6, { v: 1, top: 4.3, arch: 1.2 }));
  west(R, 39.0, () => shelves(R, -1.9, 1.9, { h: 3.4, texAbove: 2.0, kind: ['cheeserow', 'jarrow', 'crockrow', 'loafrow'], low: ['crate_apple', 'basket_apple'] }));

  // ---- east wall
  east(R, -35.0, () => { P(R, 'potpile', -1.2, 0, 0.65, 0, { s: 1.3 }); P(R, 'potpile', 1.3, 0, 0.7, 0.3, { s: 1.15 }); P(R, 'bigpot', 0.1, 0, 1.6, 1); R.post(0.1, 1.6, 0.35, 0.6); highShelf(R, 4.4, 3.2, { set: ['bigpot', 'stockpot', 'cauldron'], hang: ['hpan', 'hsauce', 'hpot', 'hpan2'], hs: 1.4 }); });
  east(R, mid(1) - 0.2, () => ovens(R, { n: 2, pitch: 2.8, light: 14, top: 7.6, allSteam: true }));
  east(R, mid(2), () => { shelves(R, -3.5, -0.7, { h: 2.9, kind: 'bread', pitch: 0.48 }); coolRack(R, 0.4, 0.45, 0); P(R, 'sackpile', 2.5, 0, 0.65, 0); P(R, 'sackpile', 2.5, 0.85, 0.6, 0.1, { s: [0.8, 0.7, 0.8], solid: false }); P(R, 'floursack', 2.0, 0, 1.55, 1); P(R, 'sack', 2.8, 0, 1.5, 2); R.solid(2.4, 1.5, 1.4, 0.6, 0.6); highShelf(R, 6.6, 4.2, { set: ['keg', 'amphora', 'basket_bread'] }); });
  east(R, mid(3), () => sideHearth(R, 0));
  east(R, mid(4), () => copperWall(R, 7.0, { light: 12, v: 1, arch: 1.5 }));
  east(R, mid(5), () => range(R, { w: 6.4, light: 18, top: 7.6 }));
  east(R, mid(6), () => { R.at(-1.8, 0, 0, 0, () => vegStand(R, 3.5)); shelves(R, 0.3, 3.6, { h: 3.0, kind: ['crockrow', 'jarrow', 'cheeserow'], texAbove: 1.6, low: ['crate_apple', 'crate_spud'] }); P(R, 'pumpkins', 2.6, 0, 1.25, 0.5, { s: 0.85 }); highShelf(R, 7, 4.3, { set: ['wheels', 'amphora', 'keg', 'pumpkin'], hang: ['onions', 'garlic', 'herbs'], hs: 0.9 }); });
  entrance(R);
  east(R, mid(8), () => dresser(R, 4.2, { h: 3.8 }));
  east(R, mid(9), () => shelves(R, -2.9, 2.9, { h: 4.4, texAbove: 1.5 }));

  // ---- south end
  south(R, 0, () => buffet(R));
  south(R, 10.2, () => copperWall(R, 6.4, { light: 12, arch: 1.4 }));
  // flanking dressers hide the secret one in plain sight
  south(R, SECRET.x + 2.55, () => dresser(R, 2.6, { h: 2.6 }));
  south(R, SECRET.x - 2.25, () => dresser(R, 1.6, { h: 2.6 }));
  south(R, SECRET.x + 0.2, () => highShelf(R, 5.6, 3.7, { set: ['bigpot', 'stockpot', 'amphora'], hang: false }));
}

function entrance(R) {
  east(R, DOOR.z, () => {
    R.geo((g) => {
      // heavy timber surround inside the painting door
      g.m(MAT.oakd);
      for (const s of [-1, 1]) { g.bmm(s * 1.25 + (s > 0 ? 0.3 : -0.55), 0, 0, s * 1.25 + (s > 0 ? 0.55 : -0.3), 3.6, 0.22, 0.02, { skip: 'y' }); }
      g.bmm(-1.95, 3.3, 0, 1.95, 3.65, 0.26, 0.03);
      g.m(MAT.oak); g.mould(-2.0, 2.0, 3.65, 'cornice', 0.32, 0.2, 0);
      menuBoard(g, 3.6, 1.3, 1.8, 1.3);
      clockG(g, 0, 5.0, 0.75);
      // peg rail with aprons
      g.m(MAT.oak).bmm(-4.4, 1.7, 0, -2.6, 1.82, 0.05, 0.01);
      for (let i = 0; i < 5; i++) g.rod([-4.2 + i * 0.4, 1.76, 0.04], [-4.2 + i * 0.4, 1.8, 0.16], 0.015, 0.02, 5);
    });
    for (let i = 0; i < 4; i++) P(R, 'teatowel', -4.2 + i * 0.45, 1.8, 0.12, 0, { s: [0.9, 1.4, 1], tint: [[0.9, 0.86, 0.78], [0.8, 0.7, 0.6], [0.7, 0.75, 0.85], [0.9, 0.75, 0.65]][i] });
    for (const s of [-1, 1]) torch(R, s * 2.25, 2.3, 0, 0, { light: s > 0 ? 11 : 0, r: 9, out: 1.8, stain: false });
    P(R, 'basket_apple', -3.2, 0, 0.45, 0, { s: 1.3 }); P(R, 'basket_bread', -4.0, 0, 0.45, 1, { s: 1.2 }); R.solid(-3.6, 0.45, 1.6, 0.8, 0.6);
    P(R, 'broom', -2.6, 0, 0.3, 0, { rot: [-0.18, 0, 0] });
    P(R, 'barrel', 3.3, 0, 0.5, 0); R.movable('dom_pie', 3.3, 0.92, 0.5, 0);
    P(R, 'keg', 4.1, 0, 0.4, 1); R.breakable('dom_crock', 4.1, 0.6, 0.4, 0, { tint: CROCKS[2], s: 1.2 });
    const q = cue(R, 3.6, 1.9, 0.3);
    R.use(3.6, 1.9, 0.1, '看看菜单 Read the menu', () => q.say('今日菜单：烤牛肉、约克郡布丁、糖浆馅饼，还有堆成山的烤土豆。', "Today's menu: roast beef, Yorkshire pudding, treacle tart and mountains of roast potatoes.", 6), { id: 'menu', r: 0.9 });
  });
}

/** Grand plate buffet behind the high table. */
function buffet(R) {
  for (const s of [-1, 1]) R.at(s * 3.35, 0, 0, 0, () => dresser(R, 3.9, { h: 4.2, counter: ['tureen', 'jugs', 'cloche', 'plates3'] }));
  R.solid(0, 0.35, 2.7, 0.7, 1.0, 0);
  R.geo((g) => {
    g.m(MAT.oakd); g.bmm(-1.35, 0, 0, 1.35, 0.95, 0.65, 0.02, { skip: 'y' });
    g.m(MAT.marble).bmm(-1.4, 0.95, 0, 1.4, 1.02, 0.72, 0.015);
    g.m(MAT.oak); for (const s of [-1, 0, 1]) g.bb(s * 0.85, 0.5, 0.66, 0.72, 0.7, 0.03, 0.012);
    // tall arched centrepiece
    g.m(MAT.oakd); g.bx(-1.4, 1.02, 0, 1.4, 4.6, 0.1, 'zy');
    const pts = shift(segArch(2.3, 3.3, 1.15, 12), 0, 1.02);
    g.m('velvet').c(0.16, 0.04, 0.03).fill(pts, 0.11); g.c(1);
    g.m(MAT.oak); g.archMould(pts, 'archivolt', 0.24, 0.3, 0.05);
    g.mould(-1.5, 1.5, 4.6, 'cornice', 0.3, 0.25, 0);
    g.bmm(-1.2, 1.9, 0.1, 1.2, 1.96, 0.45, 0.01);
    g.in(0, 0, 0.11, 0, () => clockG(g, 0, 3.05, 0.8));
    crestG(g, 0, 5.85, 0.02, 1.1);
    g.m(MAT.brass); for (const s of [-1, 1]) g.in(s * 1.3, 4.85, 0.15, 0, () => rev(g, [[0.1, 0], [0.05, 0.1], [0.12, 0.25], [0, 0.5]], { seg: 8 }));
  });
  P(R, 'fruitheap', 0, 1.02, 0.4, 0, { s: 1.0 });
  for (const s of [-1, 1]) { P(R, 'jug', s * 0.8, 1.02, 0.4, s, { s: 1.8 }); P(R, 'plates', s * 1.15, 1.02, 0.5, 0, { s: 1.1 }); P(R, 'jugrow', s * 0.58, 1.96, 0.28, 0, { s: 0.9 }); }
  R.light(0, 3.4, 2.4, { i: 18, r: 8, color: LAMP, flicker: 0.04, vol: 0.1, size: 0.8 });
}

// ------------------------------------------------------------------ floor life
function floorLife(R, st) {
  // court between the long tables and the high table
  greatPot(R, -10.3, 33.3);
  harvestTable(R, 10.0, 33.4, 1);
  // stores waiting beside the great pot, tucked against the pier
  P(R, 'sackpile', -6.0, 0, 32.1, PI / 2, { s: 0.8 }); P(R, 'spudsack', -6.1, 0, 33.2, 1, { s: 1.1 }); R.post(-6.1, 33.2, 0.3, 0.6);
  P(R, 'pumpkins', -6.0, 0, 35.0, 0.4, { s: 0.85 });

  // prep islands flanking the nave
  workTable(R, -3.3, 32.6, PI / 2, 3.8, 1.4, 0.88, { top: MAT.marble });
  R.at(-3.3, 0, 32.6, PI / 2, () => { // +Z faces the nave
    const y = 0.88;
    roller(R, -1.2, y, 0.38, 0); roller(R, 0.2, y, -0.4, PI); whisker(R, -0.2, y, 0.42); whisker(R, 1.3, y, -0.4);
    P(R, 'cake', -0.75, y, -0.3, 0, { s: 1.6 }); P(R, 'tray_pies', 1.0, y, 0.35, 0.05, { s: 1.25 }); P(R, 'tray_buns', -1.5, y, -0.35, 0.1, { s: 1.1 });
    P(R, 'basket_eggs', 0.35, y, 0.45, 0, { s: 1.3 }); P(R, 'scales', 0.8, y, -0.5, PI, { s: 1.1 }); P(R, 'jelly', 0.3, y, 0.05, 0.2, { s: 1.0 });
    P(R, 'pudding', 1.65, y, 0.0, 0, { s: 1.2 }); P(R, 'mixbowl', -0.35, y, 0.0, 0, { s: 1.2 }); P(R, 'tarts', -1.65, y, 0.0, 1.5, { s: 0.9 }); P(R, 'tray_buns', -0.75, y, 0.45, 0.1, { s: 0.8 }); P(R, 'bowls', 1.75, y, -0.5, 0); P(R, 'condiments', 0.75, y, -0.1, 0.4, { s: 1.1 });
    R.movable('dom_cake2', 1.6, y, 0.45, 0);
    R.seat(-1.2, 1.2, PI, 'stand'); R.seat(0.2, -1.2, 0, 'stand'); R.seat(1.0, 1.2, PI, 'stand'); R.seat(1.3, -1.2, 0, 'stand');
    P(R, 'stepstool', -0.2, 0, 1.0, 0);
  });
  workTable(R, 3.3, 32.6, -PI / 2, 3.8, 1.4, 0.88, { drawers: true });
  R.at(3.3, 0, 32.6, -PI / 2, () => {
    const y = 0.88;
    chopper(R, -1.3, y, 0.4, 0, { board: 'chopboard' }); chopper(R, 0.2, y, -0.4, PI, { board: 'chopboard2' }); chopper(R, 1.3, y, 0.4, 0.1, { cleaver: true });
    simmer(R, -0.3, y, 0.35, { s: 1.4, kind: 'souppot' }); simmer(R, 0.55, y, 0.4, { s: 1.2, stir: false, fire: false });
    P(R, 'vegpile', -1.1, y, -0.32, 0.05, { s: 1.3 }); P(R, 'fishboard', 1.3, y, -0.35, 0, { s: 1.3 }); P(R, 'utensilcrock', 0.15, y, 0.05, 0, { s: 1.3 }); P(R, 'condiments', -0.75, y, 0.22, 0.2, { s: 1.1 });
    P(R, 'ham', 0.85, y, -0.05, 0.3, { s: 0.8 }); P(R, 'pumpkin', -0.4, y, -0.4, 0, { s: 0.6 });  P(R, 'bowls', -0.75, y, 0.5, 0, { s: 1.1 }); P(R, 'basket_eggs', 0.45, y, 0.0, 0, { s: 1.1 }); P(R, 'bread', 0.9, y, 0.45, 0.2, { s: 0.9 }); P(R, 'cookbook', -1.7, y, -0.4, PI, { s: 1.0 });
    R.seat(-1.3, 1.2, PI, 'stand'); R.seat(0.2, -1.2, 0, 'stand'); R.seat(1.3, 1.2, PI, 'stand'); R.seat(-1.1, -1.2, 0, 'stand');
  });
  potRack(R, 3.3, 3.3, 32.6, PI / 2, 3.4, { set: 'mix' });
  potRack(R, -3.3, 3.3, 32.6, PI / 2, 3.4, { set: 'prov' });

  // the service bell stands before the pier beside the crossing
  const bursts = TABLES.map((T) => cue(R, T.x, 1.2, TZ1 - 2.4));
  feastBell(R, 6, 29.2, PI, st, () => { for (const b of bursts) { b.burst('sparkle', [1, 0.8, 0.4], 1.6); b.emit({ count: 40, speed: 0.6, velocity: [0, 2.2, 0], life: 3, size: 0.05, sizeEnd: 0.01, color: [1, 0.8, 0.45], intensity: 3, gravity: -0.5, drag: 0.5, shape: 'spark', radius: 1.5 }); } });

  // dishes on their way
  flyingDish(R, 0, 2.6, 33.4, 0, 1.2, 'cake', 0, { orbit: true, speed: 0.1 });
  flyingDish(R, 0, 3.0, 33.4, 0, 1.2, 'turkey', 2.1, { orbit: true, speed: 0.1 });
  flyingDish(R, 0, 2.8, 33.4, 0, 1.2, 'pie', 4.2, { orbit: true, speed: 0.1 });
  flyingDish(R, -4.6, 2.5, 8, PI / 2, 8, 'turkey', 1, { speed: 0.05, w: 0.2 });
  flyingDish(R, 4.6, 2.5, -12, PI / 2, 8, 'pie', 3, { speed: 0.05, w: 0.2 });
  flyingDish(R, 0, 2.9, 6, PI / 2, 10, 'cake', 5, { speed: 0.04 });

  trolley(R, 8.4, 29.8, 0.3); trolley(R, -8.4, 29.4, 2.8, ['turkey', 'plates']); trolley(R, 10.6, 40.2, 1.4);
  sweeper(R, -5.5, 27.4, 0.3, 2.0, { use: true }); sweeper(R, 11.3, 0.5, PI / 2, 3);

  // north working floor
  block(R, -10.6, -34.9, 0.2); block(R, 10.4, -35.4, -0.2);
  coolRack(R, -7.7, -36.8, PI / 2 + 0.3);
  barrels(R, 7.3, -36.6, 2, { yaw: 1.2 });

  // clutter tucked against piers, along the pier line so both aisles stay open
  const r = R.sub('piers');
  PIERS.forEach(([x, z], i) => {
    if (z > 29) return;
    const s = (i % 2 ? 1 : -1), k = (i + (x > 0 ? 2 : 0)) % 6, zz = z + s * 1.15;
    if (k === 0) barrels(R, x, zz, 1, { candle: 1 });
    else if (k === 1) { P(R, 'sack', x - 0.25, 0, zz, r() * 6, { s: 1.15 }); P(R, 'spudsack', x + 0.2, 0, zz + s * 0.55, r() * 6, { s: 1.1 }); P(R, 'onionsack', x + 0.35, 0, zz, 1, { s: 0.9 }); R.solid(x + 0.05, zz + s * 0.25, 1.1, 1.2, 0.7); }
    else if (k === 2) { P(R, 'crate', x, 0, zz, 0.2); P(R, 'crate_apple', x, 0.6, zz, 0.5, { s: 1.1 }); P(R, 'crate_cabbage', x, 0, zz + s * 0.65, 1.4); }
    else if (k === 3) { P(R, 'wheels', x, 0, zz, r() * 6, { s: 1.2 }); P(R, 'basket_bread', x + 0.1, 0, zz + s * 0.75, 0, { s: 1.2 }); }
    else if (k === 4) { P(R, 'bigpot', x, 0, zz, r() * 6, { s: 1.1 }); R.post(x, zz, 0.4, 0.6); R.movable('dom_kettle', x, 0.57, zz, r() * 6); R.breakable('dom_crock', x + 0.1, 0, zz + s * 0.7, 0, { tint: r.pick(CROCKS), s: 1.8 }); }
    else { P(R, 'pumpkins', x, 0, zz + s * 0.1, PI / 2, { s: 0.9 }); }
    // provisions hung from the iron collar
    for (let j = 0; j < 2; j++) { const a = PI / 4 + j * (PI / 2) + (i % 4) * (PI / 2); P(R, r.pick(['onions', 'garlic', 'herbs', 'hpan', 'hladle', 'sausagestr']), x + Math.cos(a) * 0.6, 2.62, z + Math.sin(a) * 0.6, PI / 2 - a, { s: 1.2 }); }
  });
  // mounds of pots and pans beside the great hearth
  for (const [x, z, a] of [[-4.7, -35.9, 0.2], [4.7, -35.9, -0.3]]) P(R, 'potpile', x, 0, z, a, { s: 1.0 });
}

// ------------------------------------------------------------------ overhead
function overhead(R) {
  // coronas down the nave
  for (const j of [2, 4, 6]) corona(R, 0, 4.3, mid(j), { r: 1.5, n: 10, light: 48, range: 10, color: LAMP, drop: 0.5, halo: 0.08, spot: 80 });
  corona(R, 0, 4.4, mid(7) + 2.5, { r: 1.4, n: 10, light: 44, range: 10, color: LAMP, drop: 0.5, halo: 0.08, spot: 80 });
  for (const s of [-1, 1]) R.light(s * 3.3, 3.6, 32.6, { i: 26, r: 7, color: LAMP, flicker: 0.04, vol: 0.08, size: 0.8, dir: [0, -1, 0], angle: 55 });
  for (const s of [-1, 1]) corona(R, s * 3.4, 3.9, HIGH.z, { r: 1.1, n: 8, light: 32, range: 9, color: LAMP, drop: 0.5, halo: 0.08, spot: 80 });

  // racks and lanterns over the tables
  for (let j = 1; j <= 6; j++) {
    TABLES.forEach((T, ti) => {
      const z = mid(j), m = (j + ti) % 4, outer = ti === 0 || ti === 3;
      if (m === 0) potRack(R, T.x, 3.2, z, PI / 2, 3.6, { step: 0.5 });
      else if (m === 2) potRack(R, T.x, 3.3, z, PI / 2, 3.6, { set: 'prov', step: 0.7 });
      else hangLamp(R, T.x, 2.9, z, { s: 1.6, light: outer || m === 1 ? 20 : 0, r: 6.5, color: LAMP, drop: 0.4, halo: 0.16 });
    });
  }
  for (const T of TABLES) hangLamp(R, T.x, 3.5, 22.0, { s: 1.6, light: Math.abs(T.x) > 5 ? 20 : 0, r: 6.5, color: LAMP, drop: 0.6, halo: 0.16 });
  // provisions strung between piers
  for (const [x, j] of [[-6, 1], [6, 2], [-6, 3], [6, 4], [-6, 5], [6, 6]]) provPole(R, [x, 4.0, ZS[j] + 0.4], [x, 4.0, ZS[j + 1] - 0.4], { step: 0.85, gap: 0.2, s: 1.25, set: j % 2 ? ['hangham', 'salami', 'sausagestr', 'onions', 'hangham', 'herbs'] : undefined });
  roundRack(R, 10.0, 4.0, 33.4, 1.1, { set: ['herbs', 'hpan', 'hladle', 'garlic'] });
  R.light(10.0, 3.3, 32.6, { i: 24, r: 7, color: LAMP, flicker: 0.04, vol: 0.15, size: 0.8 });
  towelLine(R, [6.3, 3.7, -31.2], [X1 - 0.1, 3.9, -30.8], 8);

  // lanterns on the piers facing the nave
  for (let j = 1; j < ZS.length - 1; j++) for (const s of [-1, 1]) {
    if ((j + (s > 0 ? 1 : 0)) % 2 && j < 7) continue;
    wallLamp(R, s * 5.5, 3.3, ZS[j], -s * PI / 2, { s: 1.3, light: j === 1 || j === 3 || j === 5 ? 16 : 0, r: 7, glow: false, out: 1.2, halo: 0.16 });
  }
  // great drying frames slung across the nave between the coronas
  for (const j of [3, 5]) {
    const z = mid(j);
    provPole(R, [-4.2, 4.3, z - 1.2], [4.2, 4.3, z - 1.2], { hang: true, step: 0.9, gap: 0.25, s: 1.3 });
    provPole(R, [-4.2, 4.3, z + 1.2], [4.2, 4.3, z + 1.2], { hang: true, step: 0.9, gap: 0.25, s: 1.3, set: ['hangham', 'herbs', 'salami', 'garlic', 'onions'] });
  }

  // lamps for the unlit bays
  for (const [x, z] of [[-12.4, mid(4)], [-12.2, mid(6)], [12.0, mid(2)], [12.0, mid(6)], [11.8, mid(9)], [-11.2, 40.8], [-11.4, -34.2], [11.2, -34.6]]) hangLamp(R, x, 3.2, z, { light: x > 0 && z < -30 ? 0 : 13, r: 6.5, color: LAMP });
}

function grime(R) {
  R.geo((g, r) => {
    for (let i = 0; i < 60; i++) { const x = r.range(X0 + 2, X1 - 2), z = r.range(Z0 + 3, Z1 - 2); R.fx.stain(x, 0.012, z, r.range(0.8, 2.4), r.range(0.2, 0.45)); }
  });
}

function build(R) {
  const st = R.state('feast', {});
  buildArch(R);
  R.reserve(SECRET.x, Z1 - 2, 3.0, 4);
  tables(R, st);
  highTable(R);
  walls(R);
  floorLife(R, st);
  overhead(R);
  grime(R);
  // nav nodes clear of the furniture
  R.nodes.forEach((n, i) => { if (n.z < -36) R.node(0, -35.0, i); if (n.z > 39) R.node(0, 41.2, i); });

  R.view([1.5, 2.5, -13.5], [-1.0, 2.6, -39], 70);
  R.view([1.0, 2.3, 23.6], [-0.6, 2.3, -10], 70);
  R.view([12.8, 1.8, 26.0], [0, 2.0, 16], 70);
  R.view([-0.8, 2.0, 28.2], [0.6, 2.0, 43], 72);
}

export const kitchens = {
  style: { wall: MAT.wall, trim: MAT.trim, floor: MAT.floor, ceil: MAT.vault, ceiling: 'custom', wallTop: H, ceilAt, cornice: false, plinth: false, shafts: false, dado: null, tint: [1, 1, 1] },
  look: { min: 0.85, bounce: [0.022, 0.012, 0.006], base: [0.004, 0.0045, 0.006], fill: [0.002, 0.0025, 0.004], haze: 0.004, topFall: 0.3, grime: 0.8, damp: 0.05, day: 0, sun: 0 },
  reroute: true, fixtures: false, build,
};
