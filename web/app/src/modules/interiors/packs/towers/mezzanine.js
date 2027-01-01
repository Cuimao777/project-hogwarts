// Curved mezzanine gallery carried on a slender arcade, reached by a sweeping stair.
import { flameAt, CANDLE } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, v3, scaleProf, archPts, shift, pol, p3, yawIn, arcMould, arcWall, arcSlab, onRing, atRing, chordR, turned, finial, limb, stampOf, put, arcSolid, arcFloor } from './util.js';
import { bookcase } from './office_props.js';

const WOOD = 'towers_walnut', GILT = 'towers_gilt', IRON = 'towers_iron';

/** Fine wrought balustrade along a 3D path. */
export function railing(g, path, o = {}) {
  const h = o.h || 0.95, pitch = o.pitch || 0.17;
  let L = 0; const acc = [0]; for (let i = 1; i < path.length; i++) { L += v3.dist(path[i - 1], path[i]); acc.push(L); }
  if (L < 0.15) return;
  const at = (s) => { let i = 1; while (i < path.length - 1 && acc[i] < s) i++; return v3.lerp(path[i - 1], path[i], clamp((s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]), 0, 1)); };
  const up = (dy) => path.map((p) => [p[0], p[1] + dy, p[2]]);
  g.m(WOOD); g.sweep(up(h - 0.03), scaleProf('rail', 0.075, 0.055), { closed: true, caps: true, crease: 60 });
  g.m(GILT).c(0.75); g.sweep(up(0.1), [[-0.015, 0], [0.015, 0], [0.015, 0.03], [-0.015, 0.03]], { closed: true }); g.c(1);
  const bal = stampOf('mbal' + h, (q) => {
    q.m(IRON); q.bx(-0.009, 0, -0.009, 0.009, h - 0.02, 0.009, 'yY');
    q.m(GILT).c(0.8); q.lathe([[0.01, h * 0.45], [0.024, h * 0.5], [0.01, h * 0.55]], { seg: 4, minSeg: 4 });
  });
  const n = Math.max(1, Math.round(L / pitch));
  for (let i = 0; i <= n; i++) { const p = at((L * i) / n); put(g, bal, p[0], p[1], p[2]); }
}
export function newel(g, x, y, z, h = 1.05, s = 1) {
  put(g, stampOf('mnewel' + h, (q) => {
    q.m(WOOD); q.blk(0, -0.02, 0, 0.13, 0.26, 0.13, 0.012); turned(q, 0, 0.24, 0, h - 0.3, 0.045, 'bal', 8); q.blk(0, h - 0.07, 0, 0.14, 0.06, 0.14, 0.012);
    q.m(GILT); finial(q, 0, h - 0.01, 0, 0.2, 0.045);
  }), x, y, z, 0, s);
}

/**
 * Gallery over [a0,a1] (a1 > a0). The access stair climbs in the band just inside the deck,
 * arriving at angle `arrive` while travelling in direction `dir`.
 */
export function planGallery(R, map, o) {
  const lo = Math.max(4.0, ...map.slots.filter((s) => s.y1 < 4.8).map((s) => s.y1));
  const th = 0.2;
  const y = o.y || Math.max(4.4, lo + 0.1 + th);
  const depth = o.depth || 1.35, r1 = R.r + 0.02, r0 = R.r - depth;
  const G = { a0: o.a0, a1: o.a1, y, r0, r1, th, ground: o.ground || (() => 0) };
  if (o.arrive !== undefined) {
    const sw = 1.15, sr1 = r0 - 0.06, sr0 = sr1 - sw, sm = (sr0 + sr1) / 2, dir = o.dir || 1;
    const land = 1.5 / sm;
    const y0 = o.y0 || 0, n = Math.round((y - y0) / 0.185), run = 0.27, sweep = (n * run) / sm;
    const head = o.arrive, foot = head - dir * sweep, landEnd = head + dir * land;
    G.stair = { sr0, sr1, sm, sw, dir, y0, n, rise: (y - y0) / n, sweep, head, foot, landEnd, da: sweep / n, l0: Math.min(head, landEnd), l1: Math.max(head, landEnd) };
    G.stair.lo = Math.min(foot, landEnd); G.stair.hi = Math.max(foot, landEnd);
  }
  return G;
}

export function buildGallery(R, map, G, o = {}) {
  const { a0, a1, y, r0, r1, th, stair: S } = G;
  const inA = (a) => a0 + ((((a - a0) % TAU) + TAU) % TAU);
  const rc = r0 + 0.14;
  let cols = [a0 + 0.15 / rc, a1 - 0.15 / rc];
  for (const w of map.wins) for (const s of [-1, 1]) { const a = inA(w.a + s * (w.halfA + 0.3 / R.r)); if (a > a0 && a < a1) cols.push(a); }
  cols.sort((p, q) => p - q);
  const filled = [cols[0]];
  for (let i = 1; i < cols.length; i++) {
    const prev = filled[filled.length - 1], gap = (cols[i] - prev) * rc;
    if (gap < 1.8) { if (i === cols.length - 1 && filled.length > 1) filled[filled.length - 1] = cols[i]; continue; }
    const k = Math.ceil(gap / 5.4); for (let j = 1; j < k; j++) filled.push(lerp(prev, cols[i], j / k)); filled.push(cols[i]);
  }
  cols = filled;
  G.cols = cols.map((a) => ({ a, p: pol(a, rc) }));

  // ---- collision
  arcFloor(R, r0, r1, a0, a1, y, th);
  let rails = [[a0, a1]];
  if (S) rails = [[a0, S.l0], [S.l1, a1]].filter(([p, q]) => (q - p) * r0 > 0.2);
  for (const [p, q] of rails) arcSolid(R, r0, r0 + 0.1, p, q, 1.1, { y, walk: false, seg: 1.6 });
  for (const a of [a0, a1]) { const m = pol(a, (r0 + r1) / 2); R.solid(m[0], m[1], 0.1, r1 - r0, 1.1, yawIn(a), { y, walk: false }); }
  for (const c of G.cols) { c.g = G.ground(c.p[0], c.p[1]); R.post(c.p[0], c.p[1], 0.17, y - c.g, { y: c.g, walk: false }); }

  if (S) {
    const A = (i) => S.foot + S.dir * i * S.da;
    for (let i = 0; i < S.n; i++) {
      const a = A(i + 0.5), top = S.y0 + (i + 1) * S.rise, c = pol(a, S.sm), w = S.da * S.sr1 + 0.04, rel = top - S.y0;
      R.at(c[0], 0, c[1], yawIn(a), () => { R.floor(-w / 2, -S.sw / 2, w / 2, S.sw / 2, top, { th: Math.min(rel, 0.3), occ: false }); if (rel > 0.5 && rel < 2.4) R.solid(0, 0, w, S.sw, rel - 0.3, 0, { y: S.y0, walk: false, shadow: false }); });
      if (i > 1 && i % 2 === 0) for (const rr of [S.sr0 - 0.02, S.sr1 + 0.02]) { const e = pol(A(i + 1), rr); R.solid(e[0], e[1], w * 2, 0.08, 1.0, yawIn(A(i + 1)), { y: top, walk: false, occ: false, shadow: false }); }
    }
    arcFloor(R, S.sr0, r0 + 0.2, S.l0, S.l1, y, th);
    arcSolid(R, S.sr0, S.sr0 + 0.1, S.l0, S.l1, 1.1, { y, walk: false });
    { const m = pol(S.landEnd, S.sm); R.solid(m[0], m[1], 0.1, S.sw, 1.1, yawIn(S.landEnd), { y, walk: false }); }
    for (let i = 0; i <= 10; i++) { const c = pol(lerp(S.foot, S.landEnd, i / 10), S.sm); R.occupy(c[0], c[1], 1.4, 1.4); }
    S.entry = pol(S.foot - S.dir * (1.0 / S.sm), S.sm);
    R.reserve(S.entry[0], S.entry[1], 1.8, 1.8);
    const lc = pol(S.landEnd - S.dir * 0.02, S.sr0 + 0.12), lg = G.ground(lc[0], lc[1]);
    R.post(lc[0], lc[1], 0.15, y - lg, { y: lg, walk: false });
  }

  // ---- shelving on the deck, only in the gaps between portraits
  const cases = [], caseH = o.caseH || 2.0;
  for (const b of map.bays) for (const sh of [-TAU, 0, TAU, 2 * TAU]) {
    const lo = Math.max(a0 + 0.03, b.a0 + sh + 0.06), hi = Math.min(a1 - 0.03, b.a1 + sh - 0.06);
    if ((hi - lo) * R.r < 1) continue;
    for (const [p, q] of map.spans(lo, hi, y - 0.1, y + caseH + 0.4, { m: 0.4, min: 1.0 })) {
      const len = (q - p) * (R.r - 0.2), n = Math.max(1, Math.round(len / 1.7));
      for (let i = 0; i < n; i++) { const a = lerp(p, q, (i + 0.5) / n), w = Math.min(1.9, len / n - 0.16); cases.push({ a, w }); map.take(a, w / 2 + 0.05, y, y + caseH + 0.4); }
    }
  }
  G.cases = cases;
  for (const c of cases) atRing(R, c.a, chordR(R.r, c.w), y, () => R.solid(0, 0.17, c.w, 0.34, caseH, 0, { walk: false }));

  R.geo((g) => {
    const yb = y - th;
    g.m(WOOD); arcSlab(g, r0, r1, a0, a1, yb, y - 0.02, { top: false, bottom: false, step: 0.6 });
    g.m('boards'); arcSlab(g, r0, r1, a0, a1, y - 0.02, y, { bottom: false, inner: false, ends: false, step: 0.6 });
    g.m('coffer').c(0.9); arcSlab(g, r0, r1, a0, a1, yb, yb, { top: false, inner: false, ends: false, step: 0.6 });
    g.m(WOOD);
    arcMould(g, r0 + 0.005, a0, a1, yb - 0.04, [[0, 0], [0.03, 0.02], [0.04, 0.06], [0.025, 0.08], [0.025, 0.17], [0.06, 0.2], [0.07, 0.25], [0, 0.26]], 0.07, 0.26, { step: 0.6, caps: true });
    g.m('towers_carved'); arcWall(g, r0 - 0.024, a0, a1, yb + 0.045, yb + 0.125, { step: 0.6 });
    g.m(GILT).c(0.8); arcMould(g, r0 - 0.06, a0, a1, y - 0.01, 'torus', 0.018, 0.028, { step: 0.8 }); g.c(1);
    for (const a of [a0, a1]) { g.m(WOOD); g.bar(p3(a, r0, y - th / 2), p3(a, r1 - 0.05, y - th / 2), 0.08, th + 0.06, 0.015); }

    const beamD = 0.2, colTop = yb - beamD;
    g.m(WOOD); arcSlab(g, rc - 0.09, rc + 0.09, a0, a1, colTop, yb, { outer: true, top: false, step: 0.6 });
    for (const c of G.cols) {
      const H = colTop - c.g;
      const src = stampOf('mcol' + H.toFixed(2), (q) => {
        q.m(WOOD);
        q.blk(0, 0, 0, 0.34, 0.28, 0.34, 0.025, { skip: 'y' });
        q.lathe([[0.16, 0.28], [0.16, 0.33], [0.12, 0.38], [0.135, 0.43], [0.1, 0.5], [0.095, 1.3], [0.115, 1.34], [0.095, 1.38], [0.085, H - 0.42], [0.11, H - 0.38], [0.095, H - 0.33], [0.15, H - 0.16], [0.17, H - 0.1]], { seg: 12 });
        q.blk(0, H - 0.11, 0, 0.36, 0.11, 0.36, 0.02);
        q.m(GILT).c(0.85); q.torus(0, 1.34, 0, 0.115, 0.02, 12, 4); q.torus(0, H - 0.38, 0, 0.11, 0.02, 12, 4); q.torus(0, 0.43, 0, 0.135, 0.018, 12, 4);
      });
      put(g, src, c.p[0], c.g, c.p[1], yawIn(c.a));
      if (!(S && c.a > S.l0 - 0.03 && c.a < S.l1 + 0.03)) { const q = pol(c.a, r0 + 0.07); newel(g, q[0], y, q[1]); }
      g.m(WOOD); g.bar(p3(c.a, rc, yb - 0.08), p3(c.a, r1, yb - 0.08), 0.14, 0.16, 0);
      if (map.free(c.a, 0.15, yb - 1.1, yb, { m: 0.2, wm: 0.3 })) onRing(g, c.a, R.r, yb - 0.12, () => { const L = R.r - rc; g.sweep(curve(7, (t) => [0, -1.0 + Math.sin((t * PI) / 2), L * (1 - Math.cos((t * PI) / 2))]), [[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]], { closed: true, side: [1, 0, 0] }); });
    }
    for (let i = 0; i < cols.length - 1; i++) {
      const A = G.cols[i].p, B = G.cols[i + 1].p, L = Math.hypot(B[0] - A[0], B[1] - A[1]), mid = (cols[i] + cols[i + 1]) / 2;
      g.in((A[0] + B[0]) / 2, colTop + 0.01, (A[1] + B[1]) / 2, yawIn(mid), () => {
        const w = L - 0.2, ah = Math.min(0.75, 0.25 + w * 0.12), pts = shift(archPts('tudor', w, ah, 6, { sill: false, rise: ah - 0.06 }), 0, -ah);
        g.m(WOOD); g.wallHole(-w / 2 - 0.1, w / 2 + 0.1, -ah, beamD, pts, 0.05, { depth: 0.1 }); g.wallHole(-w / 2 - 0.1, w / 2 + 0.1, -ah, beamD, pts, -0.05, { dir: -1 });
        g.m(GILT).c(0.75); g.archMould(pts, 'archivoltS', 0.035, 0.025, 0.05); g.c(1);
      });
    }
    const rr = r0 + 0.07;
    for (const [p, q] of rails) railing(g, curve(Math.max(2, Math.ceil(((q - p) * rr) / 0.6)), (t) => p3(lerp(p, q, t), rr, y)));
    for (const a of [a0 + 0.05 / rr, a1 - 0.05 / rr]) railing(g, [p3(a, rr, y), p3(a, r1 - 0.08, y)]);

    if (S) {
      const A = (i) => S.foot + S.dir * i * S.da;
      for (let i = 0; i < S.n; i++) {
        const b0 = A(i - 0.12), b1 = A(i + 1), top = S.y0 + (i + 1) * S.rise;
        g.m(WOOD).jit(0.12);
        arcSlab(g, S.sr0, S.sr1, Math.min(b0, b1), Math.max(b0, b1), top - 0.045, top, { n: 1, ends: true });
        g.c(0.7); const f = A(i), nx = Math.sin(f) * S.dir, nz = -Math.cos(f) * S.dir;
        g.face(p3(f, S.sr0, top - S.rise), p3(f, S.sr1, top - S.rise), p3(f, S.sr1, top - 0.04), p3(f, S.sr0, top - 0.04), [nx, 0, nz]);
        g.m('wool_red').c(0.8);
        const m0 = S.sm - 0.36, m1 = S.sm + 0.36, e0 = A(i - 0.15);
        g.face(p3(e0, m0, top + 0.006), p3(e0, m1, top + 0.006), p3(b1, m1, top + 0.006), p3(b1, m0, top + 0.006), [0, 1, 0]);
        g.face(p3(e0, m0, top - S.rise), p3(e0, m1, top - S.rise), p3(e0, m1, top), p3(e0, m0, top), [nx, 0, nz]);
        g.m(GILT).c(0.8); g.rod(p3(A(i + 0.8), m0 - 0.03, top + 0.015), p3(A(i + 0.8), m1 + 0.03, top + 0.015), 0.01, 0.01, 4, false);
      }
      g.c(1);
      const hel = (r, dy, i0 = 0, i1 = S.n, k = 32) => curve(k, (t) => { const i = lerp(i0, i1, t); return p3(A(i), r, S.y0 + i * S.rise + dy); });
      g.m(WOOD);
      for (const r of [S.sr0, S.sr1]) g.sweep(hel(r, 0.1, 0.6), [[-0.04, -0.36], [0.04, -0.36], [0.04, 0.04], [0.02, 0.07], [-0.02, 0.07], [-0.04, 0.04]], { closed: true, caps: true });
      g.c(0.75); g.surf(24, 1, (u, v) => { const i = lerp(1.2, S.n, u); return p3(A(i), lerp(S.sr0, S.sr1, v), S.y0 + i * S.rise - 0.2); }, { facing: [0, -1, 0] }); g.c(1);
      g.m(GILT).c(0.8); g.tube(hel(S.sr0 - 0.045, -0.08, 0.6), 0.014, { seg: 4 }); g.c(1);
      g.m(WOOD); arcSlab(g, S.sr0 - 0.04, r0 + 0.1, S.l0, S.l1, yb, y - 0.003, { step: 0.4 });
      g.m('boards'); arcSlab(g, S.sr0, r0 + 0.1, S.l0, S.l1, y - 0.003, y + 0.002, { bottom: false, inner: false, ends: false, step: 0.4 });
      const lc = pol(S.landEnd - S.dir * 0.02, S.sr0 + 0.12), lg = G.ground(lc[0], lc[1]);
      g.m(WOOD); g.in(lc[0], lg, lc[1], 0, () => { const H = yb - lg; g.blk(0, 0, 0, 0.28, 0.25, 0.28, 0.02); g.lathe([[0.13, 0.25], [0.09, 0.4], [0.075, H - 0.3], [0.13, H - 0.05], [0.13, H]], { seg: 10 }); });
      railing(g, [...hel(S.sr0 + 0.01, 0.14, 0.5, S.n), ...curve(4, (t) => p3(lerp(S.head, S.landEnd, t), S.sr0 + 0.03, y + 0.02)).slice(1), p3(S.landEnd, rr, y + 0.02)]);
      railing(g, hel(S.sr1 - 0.01, 0.14, 0.5, S.n - 0.2));
      for (const r of [S.sr0 + 0.01, S.sr1 - 0.01]) { const q = pol(A(0.4), r); newel(g, q[0], S.y0, q[1], 1.2, 1.15); }
      for (const [a, r] of [[S.landEnd, S.sr0 + 0.03], [S.landEnd, rr], [S.head, rr]]) { const q = pol(a, r); newel(g, q[0], y, q[1]); }
    }
    for (const c of cases) onRing(g, c.a, chordR(R.r, c.w), y, () => bookcase(g, c.w, caseH, { d: 0.32, base: 0.1, crest: true }));
  }, 'gallery');

  // candle brackets on the columns
  const cand = G.cols.filter((c) => !(S && c.a > S.lo - 0.08 && c.a < S.hi + 0.08));
  const nl = Math.min(o.lamps || 6, cand.length);
  for (let i = 0; i < nl; i++) {
    const c = cand[Math.floor(((i + 0.5) / nl) * cand.length)];
    const ly = 2.55 + c.g, p = pol(c.a, rc - 0.42);
    R.geo(() => { const d = R.d; d.m(GILT); limb(d, [p3(c.a, rc - 0.08, ly - 0.25), p3(c.a, rc - 0.3, ly - 0.28), p3(c.a, rc - 0.42, ly - 0.05)], 0.016, 0.012, 5, 3); d.lathe([[0.01, 0], [0.07, 0.04], [0.07, 0.05], [0, 0.05]], { x: p[0], y: ly - 0.07, z: p[1], seg: 10 }); d.m('wax').cyl(p[0], ly - 0.02, p[1], 0.028, 0.026, 0.22, 8); });
    const f = flameAt(R, p[0], ly + 0.2, p[1], { w: 0.032, h: 0.1 });
    R.sprite('halo', p[0], ly + 0.28, p[1], 0.55, 0.55, { i: 0.2, color: CANDLE });
    const q = pol(c.a, rc - 0.9);
    const l = R.light(q[0], ly + 0.5, q[1], { i: o.lampI || 9, r: 6, color: CANDLE, flicker: 0.1 });
    R.flame(f, { light: l });
  }
}
