// Composition of the lesser courtyards.
import { TAU, hash, frame2, yawTo, obb, discUp } from './util.js';
import * as PV from './paving.js';
import * as FT from './features.js';
import { G } from './green.js';
import { LAYOUTS, H } from './layouts.js';

const T = PV.TONES, { rect, chamfer, inAny, near, spokes, flank, view, panels, garden } = H;

// ====================================================================== west court: a quiet scholars' garden
LAYOUTS.west_court = {
  ext: 46, align: 'great_hall', lights: 7, pal: ['earlyEnglish', 'trim', 'slate_green', 'shaft'],
  env: { r: 46, poly: [[-100, -80], [-45, -80], [-45, -4], [-100, -4]] },
  cloisters: [{ b: 'cross_range', style: 'quiet', max: 24, min: 10, w: 10 }, { b: 'charms_range', style: 'quiet', max: 24, min: 10, w: 5 }, { b: '*', style: 'quiet', max: 22, min: 10 }], runs: 1,
  plan(K, D) {

    // long reflecting pool in the southern garden
    let pool = null;
    for (const [dx, dz, hx, hz] of [[-6, 21, 1.8, 5.5], [-7, 22, 1.6, 4.5], [-5, 20, 1.5, 3.5], [5, -17, 1.5, 4], [-6, 22, 1.4, 2.6]]) {
      const p = D.roomy(...D.at(dx, dz), 4); if (!p) continue;
      for (const [ox, oz] of [[0, 0], [0, 2], [0, -2], [1, 0], [-1, 0], [0, 4], [-2, 3]]) {
        const P = chamfer(rect(p[0] + ox, p[1] + oz, hx, hz, 0), 0.8);
        if (P.every((q) => D.free(q[0], q[1], { nav: 1.2, wall: 1.5, gap: 1.5 })) && D.free(p[0] + ox, p[1] + oz)) { pool = D.poly('pool', P, 0.6, { force: true, lilies: 14, h: 0.45 }); K.pool = { x: p[0] + ox, z: p[1] + oz, hx, hz }; break; }
      }
      if (pool) break;
    }
    if (pool) {
      const { x, z, hx, hz } = K.pool;
      D.custom((K, g) => { K.C.anchor('pool_' + K.id, x, K.fy, z, ['fountain', 'pool'], { extra: { radius: hz } }); });
      // a low jet basin at the middle
      D.custom((K, g) => {
        g.at(x, K.fy, z); g.mat('trim').damp(0.15);
        g.lathe([[0.5, 0.2], [0.5, 0.5], [0.25, 0.65], [0.2, 1.0], [0.75, 1.25], [0.8, 1.35], [0.7, 1.35], [0.5, 1.25]], { seg: g.L(16, 10, 6) }); g.damp(0);
        g.mat('pool'); discUp(g, 0, 1.31, 0, 0.7, 12);
        g.mat('bronze').lathe([[0.08, 1.3], [0.05, 1.6], [0.1, 1.65], [0, 1.75]], { seg: 6 });
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; FT.jet(g, [Math.sin(a) * 0.78, 1.32, Math.cos(a) * 0.78], [Math.sin(a) * 1.05, 0.35, Math.cos(a) * 1.05], 0.06, 0.022, 0.4); }
        FT.jet(g, [0, 1.74, 0], [0.25, 1.31, 0.1], 0.45, 0.02, 0);
        g.pop();
      });
      for (const s of [-1, 1]) for (const k of hz > 4 ? [-0.5, 0.5] : [0]) D.put('bench', x + s * (hx + 2.0), z + k * hz, s > 0 ? -Math.PI / 2 : Math.PI / 2, { search: 1 });
      D.statue(x, z + hz + 3.2, 4, Math.PI, { search: 2.5 });
      for (const s of [-1, 1]) D.put('urn', x + s * (hx + 1.2), z - hz - 1.4, 'c', { search: 1.5 });
    }
    // reading terrace in the north-east
    const rp = D.roomy(...D.at(4.5, -13), 4);
    if (rp) {
      const d = D.feat('dais', rp[0], rp[1], [3.6, 4.4], 0.6, { yaw: Math.PI, hx: 2.3, hz: 3.1, h: 0.5, allRound: true, search: 4, wm: 'earlyEnglish' }) || D.feat('dais', rp[0], rp[1], [3.0, 3.4], 0.6, { yaw: Math.PI, hx: 1.9, hz: 2.3, h: 0.34, allRound: true, search: 4 });
      if (d) {
        K.dais = d;
        D.put('armillary', d.x, d.z, 0.4, { force: true, free: true, y: d.h });
        for (const s of [-1, 1]) { const p = d.F.w(s * (d.hx - 0.6), 0); D.put('bench', p[0], p[1], d.yaw - s * Math.PI / 2, { force: true, free: true, y: d.h }); }
        const p = d.F.w(0, -d.hz + 0.7); D.put('lectern', p[0], p[1], d.yaw, { force: true, free: true, y: d.h });
      }
    }
    K.lawns = panels(K, D, [[3, 25], [-8, -16], [-13, 14], [6, -25], [-13, 29]], { wall: 1.2, nav: 0.9, gap: 1.2, core: 8.8, mx: 5.5, mz: 7, min: 10, range: 4 }, 0.6);
    const kinds = [['grove', { centre: 'tree2' }], ['parterre', { centre: 'birdbath', corner: 'shrub2', hcol: G.yew }], ['border', { kinds: ['h_fern', 'h_foxglove', 'h_grass'], bench: false }], ['plain', { centre: 'yew' }], ['plain', { centre: 'lolly' }]];
    K.lawns.forEach((Q, i) => garden(K, D, Q, ...kinds[i % kinds.length]));
    flank(D, 'post', (s) => Math.min(11, s.len - 6), 2.6, { one: 1 });
    D.around('bench', K.cx, K.cz, 7.2, 8, { ph: 0.3, nav: 0.5 });
    // clipped yews in tubs between the benches
    D.around('urn2', K.cx, K.cz, 9.6, 8, { ph: 0.3 + TAU / 16, nav: 0.4, gap: 0.4, skip: (i) => i === 0 || i === 7 });
    // a row of planters before the hall buttresses
    for (let k = 0; k < 5; k++) D.put(k % 2 ? 'settle' : 'planter', -60.6, -50 + k * 4.2, -Math.PI / 2, { search: 1, quiet: true, gap: 0.3 });
    D.alongWalls(['fplanter', 'settle', 'planter'], 5, { sep: 8 });
    D.light(...D.at(-2, 14), 'post'); D.light(...D.at(4, -24), 'post', { lit: false });
    if (K.pool) D.light(K.pool.x + K.pool.hx + 2, K.pool.z + K.pool.hz + 1, 'post');
    view(K, 'west_court', [K.cx + 3.5, 2.4, K.cz + 11], [K.cx - 7, 2.6, K.cz - 10], 68);
  },
  pave(K, g) {
    const skip = (x, z) => inAny(K.lawns, x, z, 0.2);
    PV.baseField(K, g, { mat: 'flags', moss: 0.45, tone: [0.95, 0.96, 0.95], uvs: 0.85 });
    PV.perimeter(K, g, { d: 1.3, damp: 0.6 });
    // transverse bands echoing the hall bays
    for (let z = -88; z < 0; z += 6) PV.band(K, g, [-100, z], [-48, z], 0.45, T.grey, { skip: (x, zz) => skip(x, zz) || Math.hypot(x - K.cx, zz - K.cz) < 8.4 || K.routeD(x, zz) < 1.6, m: 2.2 });
    for (const x of [-74.5, -65.5]) PV.band(K, g, [x, -80], [x, 0], 0.8, [0.92, 0.92, 0.92], { mat: 'setts', skip: (xx, z) => skip(xx, z) || Math.hypot(xx - K.cx, z - K.cz) < 8.4, m: 2.2, dy: 0.004 });
    PV.radial(g, K.cx, K.cz, 3.8, 7.9, K.fy, { tones: [T.mid, T.cool, T.mid, T.warm], cw: 0.8 });
    PV.ring(g, K.cx, K.cz, 7.9, 8.4, K.fy, T.grey, { len: 1.2, lift: 0.016, skip: (x, z) => !K.inside(x, z, 0.5) });
    spokes(K, g, 8.3, 2.8, { tone: [1.1, 1.08, 1.04], edgeTone: T.grey, dy: 0.014, across: true });
    PV.medallion(K, g, 'rose', 3.8);
    PV.wearPatches(K, g, 18, { avoid: 9, skip });
  },
};

// ====================================================================== herb court: physic garden
LAYOUTS.herb_court = {
  ext: 36, align: 'cross_range', lights: 5, pal: ['rubble', 'trim', 'slate', 'trim'],
  env: { r: 34 }, pad: { ravenclaw_tower: 3.2 },
  plan(K, D) {
    const yaw = K.F.yaw;
    // sundial at the heart of a quartered knot garden east of the centre
    const p = D.roomy(...D.at(11, 2), 5) || D.at(11, 0);
    const sd = D.feat('sundial', p[0], p[1], 2.0, 2, { search: 8, gap: 1 });
    K.hero = sd;
    const G = frame2(sd ? sd.x : p[0], sd ? sd.z : p[1], yaw); K.G = G;
    const sets = [['lavender', 'sage'], ['cabbage', 'marigold'], ['rosemary', 'daisy'], ['fern', 'foxglove'], ['poppy', 'sage'], ['marigold', 'lavender'], ['rose', 'grass']];
    let n = 0;
    // four L-less quadrant beds with the inner corner cut away
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      for (const [a, b] of [[6.2, 6.2], [5.4, 5.4], [6.2, 4.6], [4.6, 6.2], [4.6, 4.6], [4.2, 4.0]]) {
        const i0 = 0.9, c = 3.3;
        const P = [[c, i0], [a, i0], [a, b], [i0, b], [i0, c]].map(([u, v]) => G.w(u * sx, v * sz));
        if (D.poly('bed', P, 0.6, { h: 0.5, F: G, kinds: sets[n % sets.length], nav: 0.4, gap: 0.6, wall: 0.8, mix: false, sp: 0.88, ps: 1.4 })) { n++; break; }
        K.miss.pop();
      }
    }
    // further beds marching outward on the same grid
    const cells = [];
    for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) { if (Math.abs(i) <= 1 && Math.abs(j) <= 1) continue; cells.push([i, j, Math.hypot(i, j)]); }
    cells.sort((a, b) => a[2] - b[2]);
    let extra = 0;
    for (const [i, j] of cells) {
      if (extra >= 7) break;
      const [x, z] = G.w(i * 4.6, j * 5.2);
      if (Math.abs(i * 4.6) < 8 && Math.abs(j * 5.2) < 8.5) continue;
      const long = (i + j) % 2 === 0;
      for (const [hx, hz] of long ? [[1.5, 1.9], [1.0, 1.5]] : [[1.7, 1.1], [1.2, 0.9]]) {
        const woody = extra % 3 === 2;
        const b = D.poly('bed', rect(x, z, hx, hz, yaw), 0.6, { h: woody ? 0.4 : 0.55, wood: woody, F: frame2(x, z, yaw), kinds: sets[(n + extra) % sets.length], rows: long ? 'x' : 'z', nav: 0.5, gap: 1.0, wall: 1.2, ps: 1.35, wm: extra % 2 ? 'rubble' : 'romanesque' });
        if (b) { extra++; if (extra % 3 === 1) D.put('obelisk', x, z, 'rand', { force: true, free: true, y: 0.45 }); break; }
        K.miss.pop();
      }
    }
    D.alongWalls(['potting', 'coldframe', 'pots', 'coldframe', 'trough'], 6, { sep: 5, anyWin: true, d: 0.6 });
    D.cluster(['skep', 'skep', 'skep'], ...D.at(16, 15), 1.4);
    D.cluster(['barrow', 'pots', 'barrel'], ...D.at(15, -12), 1.5);
    D.put('birdbath', ...D.at(-7, 13), 'c', { search: 4 });
    D.put('bench', ...D.at(-6, 9), 'c', { search: 4 });
    if (sd) { D.around('bench', sd.x, sd.z, 8.0, 4, { ph: yaw, search: 1.5 }); }
    D.light(...G.w(7.4, -7.4), 'crook', { quiet: true }); D.light(...G.w(7.6, 7.6), 'crook', { quiet: true }); D.light(...G.w(-7.4, -7.6), 'crook', { quiet: true });
    flank(D, 'crook', (s) => Math.min(8, s.len - 4.5), 2.6, { yaw: 'in', one: 1 });
    D.alongWalls(['pots', 'pot', 'wbench'], 4, { sep: 6, seed: 5, anyWin: true });
    // a few loose clumps softening the wall feet
    for (let i = 0; i < 40; i++) { const a = D.R() * TAU, r = 8 + D.R() * 16, [x, z] = K.polar(a, r); const w = K.wallD(x, z); if (w > 0.9 && w < 2.2) D.put(['h_fern', 'h_foxglove', 'shrub2', 'h_lavender'][i % 4], x, z, 'rand', { search: 0, wall: 0.1, gap: 0.2, nores: true, s: 1.3, quiet: true }); }
    const c = sd || { x: p[0], z: p[1] };
    view(K, 'herb_court', [c.x - 10.5, 3.4, c.z + 6.5], [c.x + 1, 0.4, c.z - 0.5], 64);
  },
  pave(K, g) {
    PV.baseField(K, g, { mat: 'setts', moss: 0.6, tone: [1.08, 1.03, 0.95], uvs: 1.5 });
    PV.perimeter(K, g, { d: 1.2, apron: 'flags', apronTone: [0.9, 0.92, 0.88], channel: false, tone: T.warm, bw: 0.4 });
    if (K.hero) {
      PV.radial(g, K.hero.x, K.hero.z, 1.7, 3.4, K.fy, { tones: [T.warm, T.mid], cw: 0.6 });
      for (let i = 0; i < 4; i++) { const a = K.G.yaw + (i * Math.PI) / 2; PV.band(K, g, [K.hero.x + Math.sin(a) * 3.3, K.hero.z + Math.cos(a) * 3.3], [K.hero.x + Math.sin(a) * 30, K.hero.z + Math.cos(a) * 30], 1.5, T.warm, { flat: true, mat: 'flags', skip: (x, z) => Math.hypot(x - K.cx, z - K.cz) < 5.5 || K.routeD(x, z) < 1.8 }); }
    }
    PV.radial(g, K.cx, K.cz, 3.0, 5.2, K.fy, { tones: [T.mid, T.warm], skip: (x, z) => !K.inside(x, z, 0.8) });
    spokes(K, g, 5.0, 2.4, { tone: [1.05, 1.02, 0.96], edgeTone: T.grey, edge: 0.25 });
    PV.medallion(K, g, 'sun', 3.0);
  },
};

// ====================================================================== lower court: the well yard
LAYOUTS.lower_court = {
  ext: 40, align: 'scriptorium', lights: 6, pal: ['rubble', 'trim', 'stoneslate', 'trim'], env: { r: 34 },
  plan(K, D) {
    const w = D.feat('well', ...D.at(9.5, 1.5), 2.4, 4.5, { search: 8, gap: 1.2, nav: 0.8 });
    K.hero = w;
    if (w) {
      D.put('trough', ...w.F.w(4.3, 0.5), w.yaw + Math.PI / 2, { search: 2 });
      D.put('bench', ...w.F.w(-4.0, -1), w.yaw + Math.PI / 2, { search: 2 });
      D.cluster(['bucket', 'bucket', 'barrel'], ...w.F.w(1.5, -3.4), 0.8);
    }
    // woodshed against a blank stretch of wall
    shelterOn(K, D, 6.4, 2.8, ['woodpile', 'woodpile'], { roof: 'stoneslate' });
    shelterOn(K, D, 6.4, 3.0, ['barrels', 'crates'], { roof: 'slate' });
    D.put('table', ...D.at(-11, 4), 'axis', { search: 4 });
    D.put('table', ...D.at(-11, 7.5), 'axis', { search: 3, turn: 0.1 });
    D.put('cauldron', ...D.at(-16, 3), 'rand', { search: 4 });
    D.put('cart3', ...D.at(15, 10), 'axis2', { search: 5, turn: 0.3 });
    D.put('stall', ...D.at(-8, -11), 'c', { search: 5 });
    D.cluster(['barrels', 'crate', 'sacks'], ...D.at(13, -10), 1.8);
    D.cluster(['crate', 'barrel', 'barrel'], ...D.at(-14, -9), 1.6);
    D.cluster(['sacks', 'crate', 'barrow'], ...D.at(19, 6), 1.6);
    D.put('millstone', ...D.at(20, -2), 'out', { search: 4 });
    D.put('chop', ...D.at(16, -6), 'rand');
    D.put('tree2', ...D.at(-20, 2), 'rand', { search: 4, s: 0.9 });
    D.alongWalls(['wbench', 'barrels', 'trough', 'woodpile', 'crate'], 5, { sep: 7, anyWin: true });
    flank(D, 'crook', (s) => Math.min(9, s.len - 5), 2.6, { yaw: 'in', one: 1 });
    D.light(...D.at(15, 6), 'crook'); D.light(...D.at(-14, 8), 'crook');
    D.put('wbench', ...D.at(4, 10), 'c');
    const c = w || { x: K.cx + 9, z: K.cz };
    view(K, 'well_court', [c.x - 8, 2.0, c.z + 6.5], [c.x - 0.5, 2.0, c.z - 1.2], 64);
  },
  pave(K, g) {
    PV.baseField(K, g, { mat: 'setts', moss: 0.5, tone: [1.0, 0.98, 0.95], uvs: 0.9 });
    PV.perimeter(K, g, { d: 1.2, apron: 'flags', apronTone: [0.88, 0.87, 0.85], tone: T.mid, bw: 0.45 });
    // cart ruts of broad flags and a central gutter
    spokes(K, g, 3.4, 3.0, { tone: [1.0, 0.98, 0.94], edgeTone: T.grey, edge: 0.35, across: true });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.4; PV.band(K, g, K.polar(a, 3.6), K.polar(a, 40), 0.4, T.mid, { skip: (x, z) => K.routeD(x, z) < 2.4 || near(K.hero, x, z, 5.2), m: 2.2 }); }
    PV.ring(g, K.cx, K.cz, 9, 9.45, K.fy, T.warm, { len: 1.2, skip: (x, z) => !K.inside(x, z, 2.4) || K.routeD(x, z) < 1.9 || near(K.hero, x, z, 5.3) });
    if (K.hero) { g.damp(0.15); PV.apron(K, g, K.hero.x, K.hero.z, 2.1, 4.4, { tones: [T.cool, T.mid] }); PV.channel(g, PV.arcPts(K.hero.x, K.hero.z, 4.75), K.fy, { closed: true, w: 0.3 }); }
    PV.medallion(K, g, 'wheel', 3.5);
  },
};

/** Find a blank wall stretch for a lean-to and stock it. */
export function shelterOn(K, D, w, d, stock, o = {}) {
  const cands = [];
  for (const W of K.walls(w + 2)) {
    if (W.B.hero) continue;
    for (let u = W.u0 + w / 2 + 1; u < W.u1 - w / 2 - 1; u += 1) {
      if (W.F.holes.some((h) => Math.abs(h.x - u) < (h.op.w + w) / 2 + 0.5 && h.y < K.y + 4.6)) continue;
      const p = W.F.P(u, 0, 2); cands.push({ W, u, k: Math.hypot(p[0] - K.cx, p[2] - K.cz) + hash(u, W.F.uoff) * 6 });
    }
  }
  cands.sort((a, b) => a.k - b.k);
  for (const { W, u } of cands) {
    const back = 0.45, p = W.F.P(u, 0, back + d / 2), yaw = yawTo(W.F.n[0], W.F.n[1]);
    const f = obb(p[0], p[2], w / 2 + 0.3, d / 2 + 0.2, yaw);
    if (!K.ok(f, 1.2, { wall: -0.7, gap: 1.5, nav: 1, edge: -0.5 })) continue;
    const it = D.feat('shelter', p[0], p[2], [w / 2 + 0.3, d / 2], 4, { yaw, w, d, force: true, ...o });
    W.F.take(u - w / 2 - 0.5, K.y - 1, u + w / 2 + 0.5, K.y + 5);
    stock.forEach((n, i) => { const q = it.F.w(((i + 0.5) / stock.length - 0.5) * (w - 0.6), -d / 2 + 1.0 + (i % 2) * 0.3); D.put(n, q[0], q[1], yaw + (hash(i, u) - 0.5) * (n === 'woodpile' || n === 'rack' || n === 'hay' ? 0.1 : 1), { force: true, free: true }); });
    return it;
  }
  K.miss.push('shelter'); return null;
}
