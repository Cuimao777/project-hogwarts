// Composition of the training ward, the lake terrace and the outer ward.
import * as L from '../kitlib.js';
import { TAU, clamp, lerp, hash, frame2, yawTo, ngon, inset, area2, clipHalf, polyD, segD, circ, obb, shapeD } from './util.js';
import * as PV from './paving.js';
import * as FT from './features.js';
import * as WK from './works.js';
import { LAYOUTS, H } from './layouts.js';
import { shelterOn } from './layouts2.js';
import { foreignWorks, heightMap } from './foreign.js';

const T = PV.TONES, { rect, chamfer, centroid, inAny, near, shrink, edges, spokes, flank, view, panels, garden } = H;

/** Candidate rectangles of decreasing size around preferred spots. */
function around(spots, sizes, spread = 6) {
  const out = [];
  for (const [hx, hz] of sizes) for (const [x, z] of spots) {
    const c = [];
    for (let i = -spread; i <= spread; i += 1.5) for (let j = -spread; j <= spread; j += 1.5) c.push([x + i, z + j, hx, hz, Math.hypot(i, j)]);
    c.sort((a, b) => a[4] - b[4]); out.push(...c);
  }
  return out;
}
/** Try a list of rectangles in a frame until one fits. */
function fitRect(D, F, cands, o) {
  for (const [x, z, hx, hz] of cands) {
    const P = PV.rectP(F, x - hx, z - hz, x + hx, z + hz);
    let ok = P.every((p) => D.free(p[0], p[1], o)) && D.free(...F.w(x, z), o);
    for (let i = 0; i < 4 && ok; i++) { const a = P[i], b = P[(i + 1) % 4], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5); for (let k = 0; k < n && ok; k++) ok = D.free(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), o); }
    if (ok) return { x, z, hx, hz, P, F: frame2(...F.w(x, z), F.yaw) };
  }
  return null;
}

// ====================================================================== north court: training ward
LAYOUTS.north_court = {
  ext: 56, align: 'north_range', lights: 9, pal: ['earlyEnglish', 'trim', 'slate', 'trim'],
  env: { r: 54 },
  cloisters: [{ b: 'north_range', style: 'ward', max: 24, min: 12, w: 10 }, { b: 'postern_range', style: 'ward', max: 20, min: 12 }, { b: '*', style: 'ward', max: 20, min: 12 }], runs: 1,
  plan(K, D) {
    const F = K.F, yaw = F.yaw, N = yaw + Math.PI, E = yaw + Math.PI / 2, Wd = yaw - Math.PI / 2;
    K.fields = [];
    const field = (P, mat, o = {}) => { K.fields.push(P); return D.poly('lawn', P, 0.1, { force: true, mat, h: 0.1, w: 0.3, kerb: T.grey, ...o }); };
    const on = (n, p, y, o = {}) => D.put(n, p[0], p[1], y, { force: true, free: true, check: true, y: 0.05, ...o });

    // ---- archery range across the far end of the ward
    const range = fitRect(D, F, around([[-3, 28], [-3, 24]], [[11, 3.6], [9.5, 3.4], [8, 3.2], [3.4, 9], [6.5, 3]]), { wall: 1.2, nav: 1, gap: 1.2, core: 9 });
    // ---- duelling ring of raked sand south of the centre
    let ring = null;
    const clash = (p, r) => range && polyD(p[0], p[1], range.P) < r + 2.2;
    outer: for (const r of [5.5, 5, 4.5, 4]) for (const [x, z] of around([[6, 17], [-6, 17]], [[0, 0]], 6)) { const p = F.w(x, z); if (!clash(p, r) && K.ok(circ(p[0], p[1], r), 0.5, { wall: 2, nav: 1, core: 10 })) { ring = { x: p[0], z: p[1], r }; break outer; } }
    K.hero = ring;
    if (ring) {
      const P = ngon(ring.x, ring.z, ring.r, 12, yaw);
      field(P, 'sand', { h: 0.12, w: 0.4 });
      K.take(circ(ring.x, ring.z, ring.r + 0.3), 0.1, false);
      const posts = ngon(ring.x, ring.z, ring.r + 0.5, 8, yaw + TAU / 16);
      D.custom((K) => WK.ringPosts(K, posts, { rope: true, gap: (i) => i % 2 === 1 }));
      for (let i = 0; i < 4; i++) { const q = posts[i * 2]; D.put('standard', q[0] + (q[0] - ring.x) * 0.18, q[1] + (q[1] - ring.z) * 0.18, yawTo(q[0] - ring.x, q[1] - ring.z), { house: i, search: 1.5, gap: 0.2 }); }
      D.custom((K) => K.C.anchor('ring_' + K.id, ring.x, K.fy, ring.z, ['training', 'duel'], { extra: { radius: ring.r } }));
    }

    if (range) {
      const along = range.hz >= range.hx, R = along ? range.F : frame2(range.F.x, range.F.z, yaw - Math.PI / 2), hw = along ? range.hx : range.hz, hl = along ? range.hz : range.hx;
      field(range.P, 'turf');
      K.take(obb(range.F.x, range.F.z, range.hx, range.hz, yaw), 0.1, false);
      on('butt', R.w(0, hl - 3.0), R.yaw + Math.PI, { s: Math.min(1.25, (hw * 2) / 5) });
      const nt = 3;
      for (let i = 0; i < nt; i++) {
        const x = ((i + 0.5) / nt - 0.5) * (hw * 2 - 1.2);
        on('target', R.w(x, hl - 4.8 - [0, 2.5, 1][i]), R.yaw + Math.PI + (hash(i, 2) - 0.5) * 0.2);
      }
      on('hay', R.w(-hw + 1.2, hl - 3.8), R.yaw + 0.3, { s: 0.8 });
      K.range = { R, hw, hl };
      const sd = R.l(K.cx, K.cz)[0] > 0 ? 1 : -1;
      D.put('rack', ...R.w(sd * (hw + 1.3), -hl + 1.5), R.yaw + (sd * Math.PI) / 2, { search: 2 });
      D.put('barrel', ...R.w(-sd * (hw + 0.8), -hl + 1), 'rand', { search: 2 });
      D.put('wbench', ...R.w(sd * (hw + 1.2), -hl + 5), R.yaw + (sd * Math.PI) / 2, { search: 2 });
    }

    // ---- pell yard with dummies and a quintain
    const yard = fitRect(D, F, around([[-12, 17], [-10, -16], [14, 16]], [[5, 6], [4.5, 5], [6, 4], [3.5, 4.5], [3.5, 3.5]]), { wall: 1.2, nav: 1, gap: 1.8, core: 10 });
    if (yard) {
      field(chamfer(yard.P, 1), 'sand');
      K.take(obb(yard.F.x, yard.F.z, yard.hx, yard.hz, yaw), 0.1, false);
      const Y = yard.F, face = Y.l(K.cx, K.cz)[0] > 0 ? E : Wd, sg = face === E ? 1 : -1;
      on('quintain', Y.w(0, -yard.hz + 2.2), face);
      const rows = Math.max(1, Math.floor((yard.hz * 2 - 4.5) / 2.8));
      for (let j = 0; j < rows; j++) for (let i = -1; i <= 1; i++) {
        const p = Y.w(i * (yard.hx - 1.3) * 0.9 - sg * 0.2, Math.min(yard.hz - 1, -yard.hz + 5 + j * 2.8));
        on((i + j) % 3 === 0 ? 'pell' : (i + j) % 2 ? 'dummy' : 'dummy2', p, face + (hash(i, j) - 0.5) * 0.5);
      }
      K.yard = yard;
      D.put('rack', ...Y.w(0, -yard.hz - 1.3), N, { search: 2 });
      D.put('rack', ...Y.w(-sg * (yard.hx + 1.2), 1), face, { search: 2 });
      D.put('trough', ...Y.w(1, yard.hz + 1.4), yaw, { search: 2.5 });
    } else {
      D.put('quintain', ...F.w(-8, 14), 'c', { search: 8 });
      D.row(['dummy', 'dummy2'], F.w(-12, 20), F.w(-4, 20), 4, N);
    }

    // ---- spectators' stand
    for (const [x, z] of [[-14, -2], [-13, 6], [15, 12], [-12, -12], [16, 20]]) {
      const p = F.w(x, z), face = x < -5 ? E : x > 5 ? Wd : N;
      const d = D.feat('dais', p[0], p[1], [4.6, 3.6], 0.6, { yaw: face, hx: 4.2, hz: 2.0, h: 0.5, steps: [0], sw: 3, search: 2, wm: 'earlyEnglish', gap: 1 });
      if (!d) { K.miss.pop(); continue; }
      K.stand = d;
      D.custom((K) => WK.pavilion(K, { x: d.x, z: d.z, yaw: d.yaw, hx: 3.8, hz: 1.6, h: 0.5, roof: 'slate', house: 4 }));
      for (const s of [-2.4, 0, 2.4]) D.put('wbench', ...d.F.w(s, -0.8), d.yaw, { force: true, free: true, y: 0.5 });
      for (const s of [-1, 1]) D.put('standard', ...d.F.w(s * 3.2, 3.2), d.yaw, { house: s > 0 ? 0 : 1, search: 1.5, quiet: true });
      break;
    }

    // viewpoint across the drill grounds from the muster circle
    const c = ring || { x: F.w(0, 16)[0], z: F.w(0, 16)[1] };
    const foc = [c.x, c.z];
    if (K.yard) { foc[0] = lerp(foc[0], K.yard.F.x, 0.45); foc[1] = lerp(foc[1], K.yard.F.z, 0.45); }
    if (K.range) { foc[0] = lerp(foc[0], K.range.R.x, 0.2); foc[1] = lerp(foc[1], K.range.R.z, 0.2); }
    // stand beyond the ring so that it leads the eye to the yard and the arcade behind
    let v = K.polar(yawTo(foc[0] - K.cx, foc[1] - K.cz) + 0.2, 4.5);
    if (ring && K.yard) {
      const l = Math.hypot(c.x - K.yard.F.x, c.z - K.yard.F.z) || 1, ux = (c.x - K.yard.F.x) / l, uz = (c.z - K.yard.F.z) / l;
      const m = Math.hypot(K.cx - c.x, K.cz - c.z) || 1;
      for (const [o, s] of [[6, 5], [5, 7], [7, 2], [4, 9]]) {
        const p = [c.x + ux * (ring.r + o) + ((K.cx - c.x) / m) * s, c.z + uz * (ring.r + o) + ((K.cz - c.z) / m) * s];
        if (K.inside(p[0], p[1], 3)) { v = p; foc[0] = lerp(c.x, K.yard.F.x, 0.7); foc[1] = lerp(c.z, K.yard.F.z, 0.7); break; }
      }
    }
    K.clearSight(v[0], v[1], foc[0], foc[1], 12, 3.6);
    // ---- armoury
    shelterOn(K, D, 7, 3, ['rack', 'rack'], { roof: 'slate' }) || shelterOn(K, D, 4.5, 2.8, ['rack'], { roof: 'slate' });
    D.cluster(['anvil', 'grind', 'barrel'], ...F.w(-14, -12), 1.8);
    D.cluster(['crates', 'barrels'], ...F.w(-6, -24), 1.8);
    D.cluster(['hay', 'hay'], ...F.w(18, -2), 1.5);
    D.alongWalls(['rack', 'wbench', 'barrels', 'trough', 'rack', 'crate'], 6, { sep: 8, anyWin: true, maxR: 36 });

    // ---- braziers and standards around the muster ground
    let k = 0;
    for (let i = 0; i < 8; i++) {
      const a = yaw + (i / 8) * TAU + TAU / 16, p = K.polar(a, 8.6);
      if (i % 2 === 0) D.put('bowl', p[0], p[1], a, { search: 1.5, quiet: true });
      else D.put('standard', p[0], p[1], a + Math.PI, { house: k++ % 4, search: 1.5, quiet: true });
    }
    flank(D, 'brazier', (s) => (s.len > 26 ? 17 : null), 3.0, { one: 1 });
    D.statue(...F.w(-9, -12), 2, 'c', { search: 5 });
    D.light(...F.w(10, 32), 'brazier', { search: 5 });
    D.light(...F.w(-4, -22), 'crook', { search: 5 });
    view(K, 'north_court', [v[0], 3.8, v[1]], [foc[0], 1.0, foc[1]], 70);
  },
  pave(K, g) {
    const skip = (x, z) => inAny(K.fields, x, z, 0.4) || near(K.stand, x, z, 4);
    PV.baseField(K, g, { mat: 'flags', moss: 0.35, tone: [0.93, 0.93, 0.94], uvs: 0.9 });
    PV.perimeter(K, g, { d: 1.4, tone: T.mid });
    // long drill lanes of setts
    for (let x = -30; x <= 30; x += 7.5) PV.band(K, g, K.F.w(x, -50), K.F.w(x, 50), 1.0, [0.95, 0.95, 0.95], { mat: 'setts', m: 2.4, skip: (px, pz) => skip(px, pz) || Math.hypot(px - K.cx, pz - K.cz) < 9.5 || K.routeD(px, pz) < 2 });
    for (let z = -45; z <= 45; z += 15) PV.band(K, g, K.F.w(-40, z), K.F.w(40, z), 0.5, T.grey, { m: 2.4, dy: 0.004, skip: (px, pz) => skip(px, pz) || Math.hypot(px - K.cx, pz - K.cz) < 9.5 || K.routeD(px, pz) < 2 });
    PV.annulus(g, K.cx, K.cz, 4.8, 7.6, K.fy + 0.008, 'setts', [1.05, 1.03, 1]);
    PV.ring(g, K.cx, K.cz, 7.6, 8.2, K.fy, T.mid, { len: 1.3, lift: 0.018 });
    spokes(K, g, 8.1, 3.0, { tone: [1.08, 1.07, 1.05], edgeTone: T.dark, edge: 0.35, across: true, dy: 0.01 });
    PV.medallion(K, g, 'shield', 4.8, K.cx, K.cz, K.F.yaw);
    if (K.hero) PV.apron(K, g, K.hero.x, K.hero.z, K.hero.r - 0.2, K.hero.r + 1.6, { mat: 'setts' });
    if (K.range) { // shooting line and distance marks
      const { R, hw, hl } = K.range;
      PV.course(g, [R.w(-hw + 0.4, -hl + 1.5), R.w(hw - 0.4, -hl + 1.5)], K.fy + 0.06, -0.2, 0.2, T.pale, { lift: 0.03 });
    }
    PV.wearPatches(K, g, 20, { avoid: 10, skip });
  },
};


// ====================================================================== lake terrace
/** Distance from (x,z) along (dx,dz) until the ground falls `drop` below y. */
function brink(C, x, z, dx, dz, y, drop, max = 40) { for (let t = 0; t < max; t += 0.5) if (C.terrain.heightAt(x + dx * t, z + dz * t) < y - drop) return t; return max; }

LAYOUTS.lake_terrace = {
  ext: 30, align: 'cloister_south', lights: 5, pal: ['perpendicular', 'trim_pale', 'lead', 'trim_pale'],
  pad: { lake_tower: 1.0 },
  prep(C, c) {
    // the overlook takes the place of any generic cliff terrace on this frontage
    C.site.occupy({ center: [c.center[0], c.center[1] + 17], size: [32, 18], yaw: 0, y0: 40, y1: 70, court: c.id });
    const W = foreignWorks(C);
    const stair = W.stairs.find((s) => shapeD(s.o, c.center[0], c.center[1]) < 24 && Math.abs(s.top - c.y) < 1) || null;
    const ramps = W.ramps.filter((r) => Math.hypot(r.b[0] - c.center[0], r.b[2] - c.center[1]) < 40);
    const hm = stair || ramps.length ? heightMap(W, c.center[0], c.center[1] + 8, 30, c.y - 6, c.y + 8, 0.75) : () => -1e9;
    const [cx, cz] = c.center;
    return { stair, ramps, hm, env: { poly: [[cx - 16, cz - 16], [cx + 14, cz - 24], [cx + 18, cz - 12], [cx + 16, cz + 8], [cx - 16, cz + 8]], r: 30, fn: (x, z, d) => (hm(x, z) > c.y - 0.5 ? -1 : d) } };
  },
  plan(K, D) {
    const C = K.C, { stair: S, ramps, hm } = K.cfg;
    // frame: origin at the court centre, +z toward the lake
    let yaw = S ? S.o.yaw : K.F.yaw;
    if (Math.cos(yaw) < 0) yaw += Math.PI;
    const F = frame2(K.cx, K.cz, yaw);
    const top = (x, z) => { const p = F.w(x, z); return hm(p[0], p[1]) - K.fy; };
    const onRamp = (x, z, m) => { const p = F.w(x, z); return ramps.some((r) => segD(p[0], p[1], r.a[0], r.a[2], r.b[0], r.b[2]) < r.w / 2 + m); };
    const onHead = (x, z, m) => { if (!S) return false; const p = F.w(x, z); return shapeD(S.o, p[0], p[1]) < m; };
    const towers = foreignWorks(C).towers;
    const blocked = (x, z) => { const p = F.w(x, z); return K.wallD(p[0], p[1]) < 0.8 || towers.some((t) => shapeD(t, p[0], p[1]) < 2); };

    // deck height: just enough to ride over low foreign masonry in the frontage
    let rise = 0.32;
    const hs = []; for (let x = -4; x <= 8; x += 1) for (let z = 8; z <= 14; z += 1) if (!onHead(x, z, 0.5)) hs.push(top(x, z));
    hs.sort((a, b) => a - b);
    const need = hs[Math.floor(hs.length * 0.9)] + 0.12;
    if (need > rise && need < 1.4) rise = Math.ceil(need / 0.16) * 0.16;
    const tread = 0.4, nst = Math.max(1, Math.round(rise / 0.16));
    let z0 = 5.6 + nst * tread;
    // when raised foreign masonry lies beside a stair head, enclose it wholly within the deck
    let abut = null;
    if (S && rise > 0.4) {
      const [hx, hz] = F.l(S.o.x, S.o.z), sg = hx < 0 ? -1 : 1, ex = hx - sg * S.o.hx, zb = hz - S.o.hz;
      const over = top(ex - sg * 1.5, hz);
      if (over > 0 && over < rise && zb > 3 && zb < z0 + 1) { abut = { sg, ex, zb, zf: hz + S.o.hz }; z0 = Math.min(z0, zb - 0.25); }
    }

    // reach of each column
    const reach = (x) => {
      const p = F.w(x, 0), lim = clamp(brink(C, p[0], p[1], F.s, F.c, K.y, 8) + 2, z0 + 7, z0 + 11);
      let z = abut ? z0 : z0 - nst * tread;
      for (; z < lim; z += 0.5) if (blocked(x, z) || onHead(x, z, abut ? -0.1 : 0.6) || onRamp(x, z, 0.9) || top(x, z) > rise - 0.05 || top(x, z + 1.2) > rise + 0.6) break;
      return z - 0.5;
    };
    const cols = [];
    if (abut) { for (let i = 0; i <= 22; i++) { const x = abut.ex - abut.sg * (i - 0.05); cols.push({ x, r: reach(x - abut.sg * 0.3) }); } }
    else for (let x = -16; x <= 16; x += 1) cols.push({ x, r: reach(x) });
    let best = null;
    for (let i = 0; i < (abut ? 1 : cols.length); i++) {
      let r = 1e9;
      for (let j = i; j < cols.length && j - i <= 26; j++) {
        r = Math.min(r, cols[j].r); const d = r - z0, w = j - i; if (d < 4.5) break;
        if (w < 6) continue;
        const sc = w * Math.min(d, 9) - Math.abs((cols[i].x + cols[j].x) / 2) * 2;
        if (!best || sc > best.sc) best = { sc, x0: Math.min(cols[i].x, cols[j].x), x1: Math.max(cols[i].x, cols[j].x), zf: r };
      }
    }
    if (!best) best = { x0: -5, x1: 5, zf: z0 + 5 };
    const { x0, x1, zf } = best, mid = (x0 + x1) / 2, hw = (x1 - x0) / 2, depth = zf - z0;
    const ch = Math.min(2.2, hw * 0.3, depth * 0.3), c0 = abut && abut.sg < 0 ? 0.01 : ch, c1 = abut && abut.sg > 0 ? 0.01 : ch;
    // back edge split so that steps occupy the middle, keeping clear of the gathering circle
    const sw = Math.min(hw - 1.5, 3.2), foot = z0 - nst * tread;
    let sx = clamp(0, x0 + sw + 1.5, x1 - sw - 1.5);
    if (abut && foot < 5) {
      const need = Math.sqrt(Math.max(0, 25 - Math.max(0, foot) ** 2)) + sw;
      const cand = [need, -need].filter((v) => v > x0 + sw + 1.2 && v < x1 - sw - 1.2);
      sx = cand.length ? cand[0] : clamp(-abut.sg * 100, x0 + sw + 1.2, x1 - sw - 1.2);
    }
    const loc = [[x0, z0], [sx - sw, z0], [sx + sw, z0], [x1, z0], [x1, zf - c1], [x1 - c1, zf], [x0 + c0, zf], [x0, zf - c0]];
    const kinds = ['edge', 'steps', 'edge', 'retain', 'retain', 'retain', 'retain', 'retain'];
    const P = loc.map((p) => F.w(p[0], p[1])), y = K.fy + rise;
    K.deck = { P, y, F, x0, x1, z0, zf, rise };
    const mc = F.w(mid, (z0 + zf) / 2);
    K.take(obb(mc[0], mc[1], hw, depth / 2, yaw), 1.5);
    const sc0 = F.w(sx, z0 - 1.8); K.take(obb(sc0[0], sc0[1], sw + 0.5, 1.9, yaw), 0.1, false);

    const ins = 0.35, ci = ch + 0.15;
    const R1 = c1 > 0.1 ? [[x1 - ins, zf - ci], [x1 - ci, zf - ins]] : [[x1 - ins, zf - ins]], R0 = c0 > 0.1 ? [[x0 + ci, zf - ins], [x0 + ins, zf - ci]] : [[x0 + ins, zf - ins]];
    const rail = [[sx + sw + 0.3, z0 + ins], [x1 - ins, z0 + ins], ...R1, ...R0, [x0 + ins, z0 + ins], [sx - sw - 0.3, z0 + ins]].map((p) => F.w(p[0], p[1]));
    const caps = ['lamp', 'ball', ...(R1.length > 1 ? ['urn', 'ball'] : ['urn']), ...(R0.length > 1 ? ['ball', 'urn'] : ['urn']), 'ball', 'lamp'];
    const rc = F.w(sx, z0 + depth / 2 + 0.3);
    D.custom((K, g) => {
      WK.terrace(K, P, y, kinds, { F, wm: 'perpendicular', trim: 'trim_pale', tread, ivy: !abut });
      const B = [F.w(x0 + 1.1, z0 + 1.1), F.w(x1 - 1.1, z0 + 1.1), ...(c1 > 0.1 ? [F.w(x1 - 1.1, zf - ch - 0.45), F.w(x1 - ch - 0.45, zf - 1.1)] : [F.w(x1 - 1.1, zf - 1.1)]), ...(c0 > 0.1 ? [F.w(x0 + ch + 0.45, zf - 1.1), F.w(x0 + 1.1, zf - ch - 0.45)] : [F.w(x0 + 1.1, zf - 1.1)])];
      PV.course(g, B, y, -0.2, 0.2, T.grey, { closed: true, lift: 0.012 });
      const r = Math.min(2.6, depth / 2 - 1.5);
      if (r > 1) { const save = K.fy; K.fy = y; PV.medallion(K, g, 'octagon', r, rc[0], rc[1], yaw); K.fy = save; }
      g.reset();
      FT.balustrade(K, rail, y, { caps });
      C.anchor('overlook_' + K.id, rc[0], y, rc[1], ['viewpoint', 'overlook'], { yaw, extra: { radius: 4 } });
    });
    const up = { force: true, free: true, y: rise };
    const side = (s) => (s > 0 ? x1 - sx : sx - x0);
    for (const s of [-1, 1]) {
      const room = side(s);
      if (room > sw + 3.2) {
        D.put('settle', ...F.w(sx + s * (sw + (room - sw) / 2), z0 + 1.7), yaw, up);
        if (room > sw + 6) D.put('fplanter', ...F.w(sx + s * (room - 1.5), z0 + depth * 0.55), yaw - (s * Math.PI) / 2, up);
        else D.put('urn2', ...F.w(sx + s * (room - 1.6), zf - 2.0), yaw, up);
      } else D.put('bench', ...F.w(sx + s * (room - 1.5), z0 + depth / 2), yaw - (s * Math.PI) / 2, up);
    }
    const ts = side(1) >= side(-1) ? 1 : -1;
    D.put('telescope', ...F.w(sx + ts * Math.min(side(ts) - 3.2, 4.0), zf - 1.6), yaw + ts * 0.25, up);
    if (depth > 9 && side(ts) > 9) D.put('bench', ...F.w(sx + ts * (side(ts) - 1.8), zf - 3.6), yaw - (ts * Math.PI) / 2, up);

    // access to a neighbouring stair head stays open
    if (S) {
      const [hx, hz] = F.l(S.o.x, S.o.z), a = F.w(hx, hz - S.o.hz);
      K.nav.push({ ax: K.cx, az: K.cz, bx: a[0], bz: a[1], r: 1.4, kind: 'path' });
      K.take(obb(S.o.x, S.o.z, S.o.hx, S.o.hz, S.o.yaw), 0.1, false);
      K.head = a;
    }
    // ---- the court behind
    const lawns = (K.lawns = panels(K, D, [[-11, -4], [9, -9]], { wall: 1.2, nav: 0.8, gap: 1.4, core: 6.5, mx: 4, mz: 5, min: 8, range: 3 }, 0.5));
    lawns.forEach((Q, i) => garden(K, D, Q, i ? 'plain' : 'border', i ? { centre: 'lolly' } : { centre: 'birdbath', hh: 0.45 }));
    D.alongWalls(['fplanter', 'settle', 'planter'], 3, { sep: 5 });
    D.light(...F.w(sx - sw - 2.5, z0 - 2.5), 'lamp', { search: 4, quiet: true });
    D.light(...F.w(sx + sw + 2.5, z0 - 2.5), 'lamp', { search: 4, quiet: true });
    D.put('armillary', ...D.at(-8, 2), 0.6, { search: 3 });
    const v = F.w(clamp(sx * 0.4, -4, 4), -3), t = F.w(lerp(sx, mid, 0.6), zf + 8);
    view(K, 'lake_terrace', [v[0], 3.0, v[1]], [t[0], 1.6, t[1]], 68);
  },
  pave(K, g) {
    const skip = (x, z) => inAny(K.lawns, x, z, 0.2) || polyD(x, z, K.deck.P) < 1.2;
    PV.baseField(K, g, { mat: 'flags', moss: 0.25, tone: [1.04, 1.03, 1.0], uvs: 1.1 });
    PV.perimeter(K, g, { d: 1.2, skip });
    const { F, z0 } = K.deck;
    for (let x = -16; x <= 16; x += 4) PV.band(K, g, F.w(x, z0), F.w(x, -20), 0.4, T.cool, { skip: (px, pz) => skip(px, pz) || Math.hypot(px - K.cx, pz - K.cz) < 5.6 || K.routeD(px, pz) < 1.5, m: 2 });
    PV.radial(g, K.cx, K.cz, 3.2, 5.2, K.fy, { tones: [T.pale, T.mid, T.cool], cw: 0.7, skip: (x, z) => !K.inside(x, z, 0.6) });
    spokes(K, g, 5.1, 2.4, { tone: T.pale, edgeTone: T.grey, edge: 0.28, across: true });
    if (K.head) PV.walk(K, g, K.polar(yawTo(K.head[0] - K.cx, K.head[1] - K.cz), 5.1), K.head, 2.4, { tone: T.mid, edgeTone: T.grey, edge: 0.25 });
    PV.medallion(K, g, 'waves', 3.4, K.cx, K.cz, F.yaw);
    K.kerbs ||= PV.edgeLines(K, 0.3).flatMap((E) => PV.runs(PV.resample(E.P, 0.75, E.closed), (x, z) => polyD(x, z, K.deck.P) > 1.5 && K.routeD(x, z) > 2.2 && K.takenD(x, z) > 0.5, E.closed, 3));
    for (const r of K.kerbs) PV.kerb(K, g, r.P, { closed: r.closed, h: 0.14 });
  },
};

// ====================================================================== outer ward
/** Split a polyline into wall runs, leaving out stretches inside buildings or crossing routes. */
function wallRuns(K, P, o = {}) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.5);
    let s = -1;
    const at = (k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)];
    for (let k = 0; k <= n + 1; k++) {
      let ok = false;
      if (k <= n) { const p = at(k); ok = K.wallD(p[0], p[1]) > (o.wall ?? -0.3) && K.navD(p[0], p[1]) > 0.8 && !(o.skip && o.skip(p[0], p[1])); }
      if (ok && s < 0) s = k;
      if (!ok && s >= 0) { if (((k - 1 - s) / n) * l > 1.5) out.push([at(s), at(k - 1)]); s = -1; }
    }
  }
  return out;
}

LAYOUTS.outer_ward = {
  ext: 52, align: 'outer_hall', lights: 8, pal: ['rubble', 'trim_red', 'slate_purple', 'trim'],
  prep(C, c) {
    const W = foreignWorks(C), [cx, cz] = c.center;
    const decks = W.decks.filter((d) => d.P.some((p) => Math.hypot(p[0] - cx, p[1] - cz) < 60));
    const blocks = [];
    for (const t of W.towers) if (Math.hypot(t.x - cx, t.z - cz) < 60) blocks.push(Object.assign(circ(t.x, t.z, t.r), { pad: 1 }));
    for (const s of W.stairs) if (Math.hypot(s.o.x - cx, s.o.z - cz) < 60) blocks.push(Object.assign(obb(s.o.x, s.o.z, s.o.hx + 1, s.o.hz + 3, s.o.yaw), { pad: 1 }));
    // enclosure: from the hall's east end, round the open side, back to the south range
    const ring = [[284, -14], [296, -2], [292, 14], [284, 27], [281, 36], [273, 50], [254, 56], [228, 14], [232, 10]];
    for (const d of decks) { d.cx = (d.P[0][0] + d.P[2][0]) / 2; d.cz = (d.P[0][1] + d.P[2][1]) / 2; d.R = Math.max(...d.P.map((p) => Math.hypot(p[0] - d.cx, p[1] - d.cz))); }
    const deckD = (x, z) => { let m = 1e9; for (const d of decks) { if (Math.hypot(x - d.cx, z - d.cz) - d.R > Math.min(m, 12)) continue; m = Math.min(m, polyD(x, z, d.P)); } return m; };
    return { decks, deckD, ring, blocks, env: { poly: ring, terrain: true, tol: 0.4, fn: (x, z, d) => Math.min(d, deckD(x, z) - 0.5) } };
  },
  plan(K, D) {
    const { ring, deckD } = K.cfg;
    // pull enclosure vertices back from foreign decks
    const R = ring.map((p) => { let q = p.slice(); for (let i = 0; i < 30 && (deckD(q[0], q[1]) < 1.2 || Math.abs(K.ground(q[0], q[1]) - K.y) > 0.6); i++) { const l = Math.hypot(K.cx - q[0], K.cz - q[1]); q = [q[0] + ((K.cx - q[0]) / l) * 0.5, q[1] + ((K.cz - q[1]) / l) * 0.5]; } return q; });
    // gateways on chosen edges: [edge index, t]
    const gates = [];
    const outer = R.slice(0, 7);
    const gateAt = (i, t, w) => { const a = outer[i], b = outer[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, c = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; gates.push({ c, a: [c[0] - ux * w / 2, c[1] - uz * w / 2], b: [c[0] + ux * w / 2, c[1] + uz * w / 2], w }); };
    gateAt(2, 0.5, 6); gateAt(5, 0.45, 6);
    const inGate = (x, z) => gates.some((q) => Math.hypot(x - q.c[0], z - q.c[1]) < q.w / 2);
    const runs = [...wallRuns(K, outer, { skip: inGate, wall: -0.2 }), ...wallRuns(K, [R[6], R[7], R[8]], { wall: -0.2 })];
    for (const [a, b] of runs) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 7)), P = [];
      for (let i = 0; i <= n; i++) P.push([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]);
      K.items.push({ t: 'wall', P, h: 1.3, th: 0.6, wm: 'rubble', trim: 'trim', drop: 1.5 });
      K.take(obb((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2, 0.5, Math.atan2(-(b[1] - a[1]), b[0] - a[0])), 1.6);
    }
    K.gates = gates;
    for (const q of gates) {
      D.custom((K) => WK.gateway(K, q.a, q.b, { wm: 'baronial', trim: 'trim_red', swing: 1.3 * (Math.sign(-(K.cx - q.c[0]) * (q.b[1] - q.a[1]) + (K.cz - q.c[1]) * (q.b[0] - q.a[0])) || 1) }));
      for (const p of [q.a, q.b]) K.take(circ(p[0], p[1], 0.9), 4);
      // keep the approach clear
      K.nav.push({ ax: K.cx, az: K.cz, bx: q.c[0], bz: q.c[1], r: 1.8, kind: 'path' });
    }

    // ---- market cross as the ward's focus
    const cr = D.feat('cross', ...D.at(-12, -3), 2.4, 2.4, { search: 10, gap: 1.5, trim: 'trim_red' });
    K.hero = cr;
    // stabling along the hall
    shelterOn(K, D, 9, 3.6, ['hay', 'trough', 'hay'], { roof: 'slate_purple', hf: 3.0, hb: 4.4 }) || shelterOn(K, D, 6.4, 3.2, ['hay', 'barrels'], { roof: 'slate_purple' });
    shelterOn(K, D, 6.4, 3.2, ['crates', 'sacks'], { roof: 'slate' });
    // carts drawn up in the southern yard
    const yaw = K.F.yaw;
    D.put('cart', ...D.at(3, 14), yaw + 0.5, { search: 6 });
    D.put('cart2', ...D.at(-9, 17), yaw + 0.9, { search: 6 });
    D.put('cart3', ...D.at(9, -11), yaw - 1.2, { search: 6 });
    D.cluster(['barrels', 'crates', 'sacks'], ...D.at(0, 20), 2.2);
    D.cluster(['crates', 'barrel', 'crate'], ...D.at(12, -6), 1.8);
    D.cluster(['hay', 'barrow'], ...D.at(6, 18), 2);
    D.put('logs', ...D.at(-12, 22), yaw + 0.3, { search: 5 });
    D.cluster(['hay', 'hay'], ...D.at(4, -17), 1.8);
    // watering place
    const tr = D.put('trough', ...D.at(9, 9), 'c', { search: 5 });
    if (tr) { const F = frame2(tr.x, tr.z, tr.yaw); D.put('hitch', ...F.w(0, -1.6), tr.yaw, { search: 1.5, gap: 0.3 }); D.put('mounting', ...F.w(2.6, 0), tr.yaw, { search: 1.5 }); D.put('bucket', ...F.w(-1.7, 0.3), 0, { search: 1 }); }
    D.put('trough', ...D.at(-16, 6), 'c', { search: 5 });
    D.put('hitch', ...D.at(4, -15), 'axis', { search: 5 });
    // traders
    D.put('stall', ...D.at(-19, -3), 'c', { search: 5 });
    D.put('stall2', ...D.at(-11, -10), 'c', { search: 5 });
    D.put('table', ...D.at(-16, 3), 'axis2', { search: 4 });
    D.cluster(['anvil', 'grind', 'barrel'], ...D.at(14, -18), 1.8);
    // braziers
    const hc = cr || { x: K.cx - 10, z: K.cz - 4 }, eye = [K.cx + 4.5, K.cz + 5], aim = [lerp(hc.x, K.cx, 0.25), lerp(hc.z, K.cz, 0.25) - 2.5];
    K.clearSight(eye[0], eye[1], aim[0], aim[1], 12, 3.5);
    if (cr) for (const s of [-1, 1]) D.put('bowl', ...cr.F.w(s * 4.6, 1.5), 0, { search: 2, quiet: true, lit: s > 0 });
    D.put('bowl', ...D.at(5, -9), 0, { search: 3, quiet: true });
    flank(D, 'brazier', (s) => s.len - 7, 3.2);
    D.alongWalls(['wbench', 'barrels', 'woodpile', 'trough', 'crates'], 5, { sep: 8, anyWin: true });
    for (const q of gates) for (const s of [-1, 1]) { const dx = (K.cx - q.c[0]), dz = (K.cz - q.c[1]), l = Math.hypot(dx, dz); D.put('bollard', q.c[0] + (dx / l) * 5 - (dz / l) * s * 2.6, q.c[1] + (dz / l) * 5 + (dx / l) * s * 2.6, 0, { search: 1, quiet: true }); }
    D.put('standard', ...D.at(-4, 10), 'c', { house: 4, search: 4 });
    D.put('wbench', ...D.at(12, 2), 'c', { search: 4 });
    view(K, 'outer_ward', [eye[0], 2.5, eye[1]], [aim[0], 2.8, aim[1]], 70);
  },
  pave(K, g) {
    PV.baseField(K, g, { mat: 'setts', moss: 0.4, tone: [1.02, 0.98, 0.94], uvs: 0.8 });
    PV.perimeter(K, g, { d: 1.3, apron: 'flags', apronTone: [0.9, 0.88, 0.86], tone: T.mid });
    PV.annulus(g, K.cx, K.cz, 4, 6.4, K.fy + 0.008, 'flags', [1, 0.98, 0.95], { uvs: 1.3 });
    PV.ring(g, K.cx, K.cz, 6.4, 6.9, K.fy, T.grey, { len: 1.2, lift: 0.018 });
    spokes(K, g, 6.8, 3.2, { tone: [1.02, 1.0, 0.97], edgeTone: T.dark, edge: 0.35, across: true });
    for (const q of K.gates) PV.walk(K, g, K.polar(yawTo(q.c[0] - K.cx, q.c[1] - K.cz), 6.8), q.c, 3.6, { tone: [0.98, 0.96, 0.93], edgeTone: T.grey, edge: 0.35, across: true });
    PV.medallion(K, g, 'octagon', 4, K.cx, K.cz, K.F.yaw);
    if (K.hero) PV.apron(K, g, K.hero.x, K.hero.z, 2, 4.2, { tones: [T.warm, T.mid] });
    // gutter inside the enclosure wall
    K.kerbs ||= PV.edgeLines(K, 1.0).flatMap((E) => PV.runs(PV.resample(E.P, 1, E.closed), (x, z) => K.routeD(x, z) > 2.4, E.closed, 4));
    for (const r of K.kerbs) PV.course(g, r.P, K.fy, -0.3, 0.3, T.grey, { closed: r.closed, lo: 1, hi: 1.6 });
  },
};
