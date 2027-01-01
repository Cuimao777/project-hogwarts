// Arcaded cloister walks: planning against facades and emission.
import { opening, PROF, hoodProfile, circle, foil, curve, radiusFor, riseOf, shift, arc } from '../../kit/arch.js';
import { tracery } from '../../kit/tracery.js';
import * as K from '../../kit/parts.js';
import * as L from '../kitlib.js';
import { TAU, clamp, lerp, sat, hash, segD, segT, obb, circ, shapeD, yawTo, quadN, triN, stone, gbox, gquad, wood, lathe, flat, vary, frame2 } from './util.js';

export const CSTYLES = {
  grand: { D: 4.7, t: 0.6, bay: 4.4, pier: 0.8, sill: 0.72, spring: 2.95, apex: 5.2, head: 5.75, top: 6.9, ceil: 'vault', roof: 'lead', wall: 'decorated', trim: 'trim_warm', shaft: 'shaft', web: 'perpendicular', tr: 'geo', parapet: true, butt: 0.95, pin: 2.7, pinKind: 'needle', lights: 3 },
  quiet: { D: 4.3, t: 0.55, bay: 3.7, pier: 0.7, sill: 0.65, spring: 2.6, apex: 4.45, head: 4.95, top: 6.7, ceil: 'timber', roof: 'slate_green', wall: 'earlyEnglish', trim: 'trim', shaft: 'shaft', tr: 'y', parapet: false, butt: 0.75, pin: 2.1, pinKind: 'needle', lights: 2 },
  ward: { D: 4.2, t: 0.6, bay: 3.9, pier: 0.8, sill: 0.0, spring: 2.7, apex: 4.5, head: 5.0, top: 6.8, ceil: 'timber', roof: 'slate', wall: 'earlyEnglish', trim: 'trim', shaft: 'trim', tr: 'none', parapet: false, butt: 0.8, pin: 1.8, pinKind: 'stout', lights: 1, open: true },
};

// ====================================================================== planning
/** Intersect two facade offset lines. Returns [uA, uB] or null. */
function meet(A, dA, B, dB) {
  const pa = A.P(0, 0, dA), pb = B.P(0, 0, dB);
  const den = A.t[0] * B.t[1] - A.t[1] * B.t[0]; if (Math.abs(den) < 0.2) return null;
  const ex = pb[0] - pa[0], ez = pb[2] - pa[2];
  return [(ex * B.t[1] - ez * B.t[0]) / den, (ex * A.t[1] - ez * A.t[0]) / den];
}

function subtract(spans, cut) {
  const out = [];
  for (const [a, b] of spans) {
    if (cut[1] <= a || cut[0] >= b) { out.push([a, b]); continue; }
    if (cut[0] > a) out.push([a, cut[0]]); if (cut[1] < b) out.push([cut[1], b]);
  }
  return out;
}

/**
 * Plan cloister runs. reqs: [{b: buildingId, side?, style, max, min, fake, prefer}]
 */
export function planCloisters(K0, reqs, maxRuns = 3) {
  const C = K0.C, y = K0.y, walls = K0.walls(8), cands = [];
  for (const w of walls) {
    const { F, B } = w;
    let req = reqs.find((r) => r.b === B.id && (!r.side || r.side === F.side));
    if (!req) { req = reqs.find((r) => r.b === '*'); if (!req) continue; }
    if (B.hero || B.H?.build || B.b.kind === 'tower' || req.skip) continue;
    const st = { ...CSTYLES[req.style || 'grand'], ...(req.o || {}) };
    const D = st.D;
    // free strip in front of the wall
    let spans = [], cur = null;
    const lo = Math.max(0, w.u0 - 2), hi = Math.min(F.len, w.u1 + 2);
    for (let u = lo; u <= hi + 0.01; u += 0.5) {
      let good = true;
      for (const d of [0.6, D * 0.5, D, D + st.butt + 0.4]) {
        const p = F.P(u, 0, d);
        for (const s of K0.solids) { if (s === w.s) continue; if (s.d(p[0], p[2]) < 0.15) { good = false; break; } }
        if (!good) break;
        if (K0.zones.length && K0.zoneD(p[0], p[2]) < 0.2) { good = false; break; }
        if (K0.takenD(p[0], p[2]) < 0) { good = false; break; }
        if (Math.hypot(p[0] - K0.cx, p[2] - K0.cz) < 7) { good = false; break; }
        if (d >= D && !K0.inside(p[0], p[2])) { good = false; break; }
        for (const c of K0.cams) if (Math.hypot(p[0] - c.x, p[2] - c.z) < 2.6) good = false;
      }
      if (good) { if (!cur) cur = [u, u]; else cur[1] = u; } else if (cur) { spans.push(cur); cur = null; }
    }
    if (cur) spans.push(cur);
    const raw = spans.map((s) => s.slice());
    // keep-outs on the wall
    const gTop = y + st.top;
    for (const h of F.holes) {
      if (h.door) continue;
      if (h.y > gTop + 0.3) continue;
      const hw = h.op.w / 2, ground = h.y < y + 4.5;
      const see = h.win?.seeThrough;
      if (see && (ground || h.y < y + st.head + 0.9)) spans = subtract(spans, [h.x - hw - 0.8, h.x + hw + 0.8]);
      else if (!see && ground && !req.fake) spans = subtract(spans, [h.x - hw - 0.4, h.x + hw + 0.4]);
      else if (!see && !ground && h.y < y + st.head + 0.9) spans = subtract(spans, [h.x - hw - 0.4, h.x + hw + 0.4]);
    }
    for (const q of F.used) if (q[1] < gTop && q[3] > y) spans = subtract(spans, [q[0] - 0.3, q[2] + 0.3]);
    // doors of neighbours whose steps intrude, and routes running along the walk
    for (const d of K0.doors) {
      if (d.F === F) continue;
      for (let u = lo; u <= hi; u += 1) { const p = F.P(u, 0, D / 2); if (shapeD(d.shape, p[0], p[2]) < D / 2 + 1.5) spans = subtract(spans, [u - 1, u + 1]); }
    }
    for (const k of K0.keep) {
      if (k.kind === 'door' || k.kind === 'nav' || k.kind === 'cam') continue;
      if (k.y > gTop) continue;
      for (let u = lo; u <= hi; u += 1) { const p = F.P(u, 0, D / 2); if (segD(p[0], p[2], k.ax, k.az, k.bx, k.bz) < k.r + D / 2) spans = subtract(spans, [u - 1, u + 1]); }
    }
    for (const k of K0.nav) {
      if (k.kind !== 'nav') continue;
      const [ua, da] = F.locate(k.ax, k.az), [ub, db] = F.locate(k.bx, k.bz);
      const ang = Math.abs(db - da) / (Math.hypot(ub - ua, db - da) || 1);
      if (ang < 0.6) for (let u = lo; u <= hi; u += 1) { const p = F.P(u, 0, D / 2); if (segD(p[0], p[2], k.ax, k.az, k.bx, k.bz) < D / 2 + 1.6) spans = subtract(spans, [u - 1, u + 1]); }
    }
    for (const [a, b] of spans) {
      const len = b - a; if (len < (req.min ?? st.bay * 2.6)) continue;
      const r = raw.find((q) => q[0] <= a + 0.01 && q[1] >= b - 0.01);
      cands.push({ w, F, B, st, req, a, b, raw: r, score: Math.min(len, req.max ?? 60) + (req.w ?? 0) - w.d * 0.2 });
    }
  }
  cands.sort((p, q) => q.score - p.score);
  const chosen = [], perB = {};
  for (const c of cands) {
    if (chosen.length >= maxRuns) break;
    if ((perB[c.B.id] || 0) >= (c.req.n ?? 1)) continue;
    perB[c.B.id] = (perB[c.B.id] || 0) + 1;
    // trim to max length around the point nearest the court centre
    const max = c.req.max ?? 60;
    if (c.b - c.a > max) {
      let m = c.req.at ?? F0(c, K0);
      m = clamp(m, c.a + max / 2, c.b - max / 2); c.a = m - max / 2; c.b = m + max / 2;
    }
    c.ends = [{}, {}];
    chosen.push(c);
  }
  // join inside corners
  for (const A of chosen) for (const Bc of chosen) {
    if (A === Bc || A.F === Bc.F) continue;
    // A's right end meets B's left end
    const m = meet(A.F, A.st.D, Bc.F, Bc.st.D), m0 = meet(A.F, 0, Bc.F, 0); if (!m || !m0) continue;
    if (m0[0] <= m[0] || m0[1] >= m[1]) continue; // not an inside corner
    if (Math.abs(A.b - m[0]) > 6 || Math.abs(Bc.a - m[1]) > 6) continue;
    if (A.raw[1] < m[0] - 1.5 || Bc.raw[0] > m[1] + 1.5) continue;
    // the corner square must be clear of protected windows
    const bad = (c, u0, u1) => c.F.holes.some((h) => !h.door && h.win?.seeThrough && h.y < y + c.st.top + 0.3 && h.x + h.op.w / 2 > u0 && h.x - h.op.w / 2 < u1) || c.F.holes.some((h) => h.door && h.x + 2.5 > u0 && h.x - 2.5 < u1);
    if (bad(A, m[0] - 1, m0[0]) || bad(Bc, m0[1], m[1] + 1)) continue;
    if (m[0] - A.a < 8 || Bc.b - m[1] < 8) continue;
    A.b = m[0]; Bc.a = m[1];
    A.ends[1] = { join: Bc, back: m0[0] }; Bc.ends[0] = { join: A, back: m0[1] };
  }
  for (const c of chosen) layoutRun(K0, c);
  for (const c of chosen) {
    const { F, st } = c, u0 = c.ends[0].join ? c.ends[0].back : c.a - 0.5, u1 = c.ends[1].join ? c.ends[1].back : c.b + 0.5;
    const p = F.P((u0 + u1) / 2, 0, (st.D + st.butt) / 2);
    K0.take(obb(p[0], p[2], (u1 - u0) / 2, (st.D + st.butt) / 2, yawTo(F.n[0], F.n[1])), st.top + 1);
    F.take(Math.max(0, u0 - 0.5), y - 2, Math.min(F.len, u1 + 0.5), y + c.top + 1.0);
    K0.cloisters.push(c);
  }
  return chosen;
}
const F0 = (c, K0) => c.F.locate(K0.cx, K0.cz)[0];

function layoutRun(K0, c) {
  const { F, st } = c, y = K0.y, D = st.D;
  // roof height limit from windows above
  let lim = y + st.top + 0.4;
  const ua = c.ends[0].join ? c.ends[0].back : c.a, ub = c.ends[1].join ? c.ends[1].back : c.b;
  for (const h of F.holes) if (!h.door && h.y >= y + 4.5 && h.x + h.op.w / 2 > ua && h.x - h.op.w / 2 < ub) lim = Math.min(lim, h.y - 0.4);
  c.top = Math.max(st.head + 0.5, Math.min(st.top, lim - y));
  c.fy = K0.fy + 0.02; c.plinth = c.B.drop > 6 ? 0.6 : 0.36;

  // crossings
  const cross = [];
  for (const k of K0.nav) {
    if (k.kind === 'door') continue;
    const [u0, d0] = F.locate(k.ax, k.az), [u1, d1] = F.locate(k.bx, k.bz);
    if ((d0 - D) * (d1 - D) > 0 || Math.abs(d1 - d0) < 1e-3) continue;
    const at = (d) => u0 + ((u1 - u0) * (d - d0)) / (d1 - d0);
    const u = at(D - st.t / 2); if (u < c.a - 2 || u > c.b + 2) continue;
    const skew = Math.abs(at(D + st.butt) - at(D - st.t));
    cross.push({ u, half: Math.max(1.75, 1.7 + skew / 2) });
  }
  for (const h of F.holes) if (h.door && h.x > c.a - 1 && h.x < c.b + 1 && !cross.some((q) => Math.abs(q.u - h.x) < 2)) cross.push({ u: h.x, half: 1.75 });
  cross.sort((p, q) => p.u - q.u);

  // free ends: pull in slightly so the end pier has room
  let a = c.a, b = c.b;
  const abut = (u, s) => { const p = F.P(u + s * 1.2, 0, D * 0.5); return K0.solids.some((q) => q !== c.w.s && q.d(p[0], p[2]) < 0.6); };
  if (!c.ends[0].join) { c.ends[0].abut = abut(a, -1); if (!c.ends[0].abut) a += 0.3; }
  if (!c.ends[1].join) { c.ends[1].abut = abut(b, 1); if (!c.ends[1].abut) b -= 0.3; }

  // fixed gate bays
  const gates = [];
  for (const q of cross) {
    const gw = Math.max(st.bay + 0.3, q.half * 2 + st.pier);
    let g0 = q.u - gw / 2, g1 = q.u + gw / 2;
    if (g0 < a + 2.2) { if (!c.ends[0].join && g0 < a + 0.5 && a - g0 < 3) a = Math.max(c.raw[0], g0); }
    if (g1 > b - 2.2) { if (!c.ends[1].join && g1 > b - 0.5 && g1 - b < 3) b = Math.min(c.raw[1], g1); }
    if (g0 - a < 2.4) g0 = a; if (b - g1 < 2.4) g1 = b;
    if (gates.length && g0 - gates[gates.length - 1][1] < 2.4) { gates[gates.length - 1][1] = g1; continue; }
    gates.push([g0, g1]);
  }
  c.a = a; c.b = b;
  const bays = [];
  const fill = (u0, u1) => {
    const len = u1 - u0; if (len < 0.5) return;
    const n = Math.max(1, Math.round(len / st.bay)), w = len / n;
    for (let i = 0; i < n; i++) bays.push({ u0: u0 + i * w, u1: u0 + (i + 1) * w, open: !!st.open });
  };
  let u = a;
  for (const [g0, g1] of gates) { fill(u, g0); bays.push({ u0: g0, u1: g1, open: true, gate: true }); u = g1; }
  fill(u, b);
  // extra access bays in long closed stretches
  if (!st.open) {
    for (let i = 0; i < bays.length;) {
      if (bays[i].open) { i++; continue; }
      let j = i; while (j < bays.length && !bays[j].open) j++;
      const n = j - i, k = n >= 9 ? 2 : n >= 5 || (!gates.length && n >= 2) ? 1 : 0;
      for (let m = 1; m <= k; m++) bays[i + Math.floor((n * m) / (k + 1))].open = true;
      i = j;
    }
  }
  // any remaining bay touched by a route is opened
  for (const q of bays) {
    q.w = q.u1 - q.u0; q.u = (q.u0 + q.u1) / 2;
    for (let s = -0.4; s <= 0.4; s += 0.2) { const p = F.P(q.u + s * q.w, 0, D); if (K0.routeD(p[0], p[2]) < 1.3) q.open = true; }
    // back wall content
    const hs = F.holes.filter((h) => Math.abs(h.x - q.u) < (h.op.w + q.w) / 2 + 0.1 && h.y < y + st.apex);
    q.door = hs.some((h) => h.door);
    q.win = hs.find((h) => !h.door) || null;
    const pb = F.P(q.u, 0, 0.8);
    q.bench = !q.door && K0.routeD(pb[0], pb[2]) > 2.2 + q.w / 2 - 0.6 && !K0.doors.some((d) => shapeD(d.shape, pb[0], pb[2]) < q.w / 2 + 0.6);
    q.r = hash(q.u, F.uoff, 4.1);
  }
  c.bays = bays;
  c.piers = [bays[0].u0, ...bays.map((q) => q.u1)].map((pu, i) => {
    const p = F.P(pu, 0, D + st.butt * 0.6);
    const hs = F.holes.filter((h) => Math.abs(h.x - pu) < h.op.w / 2 + (h.door ? 1.6 : 0.35) && h.y < y + st.apex);
    return { u: pu, i, butt: K0.routeD(p[0], p[2]) > 1.7 && K0.wallD(p[0], p[2]) > 0.8, respond: !hs.length };
  });
  // lanterns
  let k = 0;
  bays.forEach((q, i) => { q.lamp = q.gate || (i % 2 === 1 && !bays[i - 1]?.gate && !bays[i + 1]?.gate); if (q.lamp) q.li = k++; });
  c.nLamps = k;
}

// ====================================================================== geometry kit
const qz = (v, s = 0.1) => Math.round(v / s) * s;

/** Economical two-sided tracery bar. */
function tbar(g, pts, w, d, z, closed) {
  const h = w / 2, e = d / 2;
  let prof;
  if (g.lod >= 2) { g.sweep(pts, [[-h, z], [h, z]], { closed }); g.sweep(pts, [[h, z - 0.01], [-h, z - 0.01]], { closed }); return; }
  if (g.lod === 1) prof = [[0, z - e], [-h, z], [0, z + e], [h, z], [0, z - e]];
  else prof = [[0, z - e, 0.9], [-h, z - e * 0.2, 0.8], [0, z + e], [h, z - e * 0.2, 0.8], [0, z - e, 0.9]];
  g.sweep(pts, prof, { closed, crease: 50 });
}
function cbar(g, pts, w, d, z, closed) { // lighter bar for cusps
  const h = w / 2, e = d / 2;
  g.sweep(pts, [[-h, z - e * 0.6, 0.8], [0, z + e], [h, z - e * 0.6, 0.8], [-h, z - e * 0.6, 0.8]], { closed, crease: 30 });
}

function headOf(x0, x1, y, rise, seg) { const w = x1 - x0, op = opening('pointed', w, rise, seg, { rise }); return op.head.map((p) => [p[0] + (x0 + x1) / 2, p[1] + y - op.spring]); }
function fitR(op, cx, y0, maxR) {
  let lo = 0.02, hi = maxR;
  const fits = (r) => { for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI, x = cx + Math.cos(a) * r, yy = y0 + r + Math.sin(a) * r; if (Math.abs(x) > op.w / 2 || yy > op.topAt(x)) return false; } return true; };
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  return lo;
}
/** Solid cusp: a small pointed web of stone between three points on an arc. */
function cusp(out, a, m, b, tip) { out.push({ cusp: [a, m, b, tip] }); }
/** Trefoil cusping inside a small pointed head. */
function cuspBars(out, x0, x1, y, rise) {
  const w = x1 - x0, cx = (x0 + x1) / 2, R = radiusFor(w, rise), ae = Math.acos(clamp(-(R - w / 2) / R, -1, 1));
  for (const s of [-1, 1]) {
    const P = (t) => { const a = lerp(Math.PI, ae, t), px = -w / 2 + R + Math.cos(a) * R, py = Math.sin(a) * R; return [cx + (s < 0 ? px : -px), y + py]; };
    const m = P(0.5), ctr = [cx, y + rise * 0.1], dx = ctr[0] - m[0], dy = ctr[1] - m[1], l = Math.hypot(dx, dy), dep = w * 0.17;
    cusp(out, P(0.2), m, P(0.85), [m[0] + (dx / l) * dep, m[1] + (dy / l) * dep]);
  }
}
/** Cusps around the inside of a circle. */
function cuspRing(out, cx, cy, r, n, rot = 0) {
  const P = (a, k) => [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
  for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU, d = (TAU / n) * 0.42; cusp(out, P(a - d, 1), P(a, 1), P(a + d, 1), P(a, n > 4 ? 0.62 : 0.55)); }
}
function emitCusp(g, [a, m, b, tip], d, z, oneSide, cheap) {
  if (cheap) {
    const zf = z + d / 2, zb = z - d / 2, T3 = (p, zz) => [p[0], p[1], zz];
    for (const [zz, n] of oneSide ? [[zf, [0, 0, 1]]] : [[zf, [0, 0, 1]], [zb, [0, 0, -1]]]) { triN(g, T3(a, zz), T3(tip, zz), T3(m, zz), n); triN(g, T3(m, zz), T3(tip, zz), T3(b, zz), n); }
    for (const [p, q] of [[a, tip], [tip, b]]) quadN(g, T3(p, zf), T3(q, zf), T3(q, zb), T3(p, zb), [(p[0] + q[0]) / 2 - m[0], (p[1] + q[1]) / 2 - m[1], 0]);
    return;
  }
  const fl = (p) => { const mx = (p[0] + tip[0]) / 2, my = (p[1] + tip[1]) / 2; return [lerp(mx, m[0], 0.5), lerp(my, m[1], 0.5)]; };
  const fa = fl(a), fb = fl(b), zf = z + d / 2, zb = z - d / 2;
  const T3 = (p, zz) => [p[0], p[1], zz];
  // hollow-sided cusp; both faces share the same outline
  for (const [zz, n] of oneSide ? [[zf, [0, 0, 1]]] : [[zf, [0, 0, 1]], [zb, [0, 0, -1]]]) { triN(g, T3(a, zz), T3(fa, zz), T3(m, zz), n); triN(g, T3(fa, zz), T3(tip, zz), T3(m, zz), n); triN(g, T3(m, zz), T3(tip, zz), T3(fb, zz), n); triN(g, T3(m, zz), T3(fb, zz), T3(b, zz), n); }
  const E = [a, fa, tip, fb, b], a0 = g._ao; g.ao(a0 * 0.8);
  for (let i = 0; i < 4; i++) { const p = E[i], q = E[i + 1], n = [(p[0] + q[0]) / 2 - m[0], (p[1] + q[1]) / 2 - m[1], 0]; quadN(g, T3(p, zf), T3(q, zf), T3(q, zb), T3(p, zb), n); }
  g.ao(a0);
}
/** Cloister tracery. Returns {bars, mulls:[x], ys}. */
function cloisterTracery(op, kind, n, lod, hanging) {
  const bars = [], mulls = [], W = op.w, hw = W / 2, seg = lod ? 3 : n === 3 ? 3 : 4, det = lod === 0;
  let ys = op.spring;
  if (kind === 'geo') {
    const l = W / n, lr = l * (n === 3 ? 0.95 : 0.85);
    ys = Math.min(op.spring + 0.1, op.h - lr - W * (n === 3 ? 0.36 : 0.45));
    for (let i = 1; i < n; i++) mulls.push(-hw + i * l);
    for (let i = 0; i < n; i++) { const x0 = -hw + i * l; bars.push({ p: headOf(x0, x0 + l, ys, lr, seg) }); if (det) cuspBars(bars, x0, x0 + l, ys, lr); }
    const y0 = ys + lr * (n === 3 ? 0.98 : 0.78), r = fitR(op, 0, y0, W * 0.3);
    if (r > 0.15) {
      bars.push({ p: circle(0, y0 + r, r, lod ? 10 : 14), closed: true });
      if (det) cuspRing(bars, 0, y0 + r, r, r > 0.45 ? 6 : 4, r > 0.45 ? 0 : Math.PI / 4);
    }
    if (n === 3 && lod < 2) for (const s of [-1, 1]) {
      const sx = s * l * 0.95, sy = ys + lr * 0.86; let rr = Math.min(l * 0.26, r * 0.6);
      while (rr > 0.08 && (sy + rr * 1.9 > op.topAt(sx + s * rr * 0.6) || sy + rr * 2 > op.topAt(sx))) rr *= 0.88;
      if (rr > 0.1 && det) { bars.push({ p: circle(sx, sy + rr, rr, 8), closed: true, c: 1 }); const k = bars.length; cuspRing(bars, sx, sy + rr, rr, 3, -Math.PI / 2); for (let i = k; i < bars.length; i++) bars[i].cheap = 1; }
    }
  } else if (kind === 'y') {
    const R = radiusFor(W, op.rise); ys = op.spring; mulls.push(0);
    for (const s of [-1, 1]) {
      const pts = [], cx = -s * R;
      for (let i = 0; i <= seg + 2; i++) { const a = (i / (seg + 2)) * 1.3, x = cx + s * Math.cos(a) * R, yy = ys + Math.sin(a) * R; if (yy > op.topAt(x) + 0.01) { pts.push([x, op.topAt(x)]); break; } pts.push([x, yy]); }
      bars.push({ p: pts });
      if (det) cuspBars(bars, s < 0 ? -hw : 0, s < 0 ? 0 : hw, ys, riseOf(hw, R));
    }
    if (det) { const y0 = ys + riseOf(hw, R) * 1.02, r = fitR(op, 0, y0, W * 0.2); if (r > 0.12) { bars.push({ p: circle(0, y0 + r, r, 12), closed: true, c: 1 }); cuspRing(bars, 0, y0 + r, r, 4, Math.PI / 4); } }
  } else if (kind === 'flow') {
    const l = W / 2, lr = l * 1.0; ys = Math.min(op.spring, op.h - lr - W * 0.42); mulls.push(0);
    for (const s of [-1, 1]) {
      const o2 = opening('ogee', l, lr, seg, { rise: lr });
      bars.push({ p: o2.head.map((p) => [p[0] + s * l / 2, p[1] + ys]) });
      const a = [0, ys + lr * 0.6], b = [0, op.h - 0.02], vw = W * 0.17, H = b[1] - a[1];
      bars.push({ p: curve(a, [s * vw * 1.6, a[1] + H * 0.1], [s * vw * 1.1, a[1] + H * 0.6], b, seg + 2) });
      const t = [s * l / 2, ys + lr];
      bars.push({ p: curve(t, [t[0] + s * l * 0.1, t[1] + H * 0.3], [s * vw * 1.8, a[1] + H * 0.5], [s * vw * 0.95, a[1] + H * 0.45], seg) });
    }
    bars.push({ p: [[0, ys], [0, ys + lr * 0.6]] });
  }
  return { bars, mulls, ys };
}

/** Two-sided moulded arch profile through a wall of thickness t (front z=0). */
function archProf(t, m, lod) {
  const c = -t / 2;
  if (lod >= 2) return [[m, -t, 0.8], [0, c, 0.7], [m, 0, 0.9]];
  if (lod === 1) return [[m, -t, 0.85], [m * 0.3, c - 0.08, 0.7], [0, c - 0.06, 0.75], [0, c + 0.06, 0.75], [m * 0.3, c + 0.08, 0.75], [m, 0], [m + 0.08, 0.04], [m + 0.1, 0]];
  return [[m + 0.04, -t, 0.8], [m * 0.15, c - 0.08, 0.7], [0, c - 0.02, 0.9], [m * 0.22, c + 0.1, 0.78],
    [m * 0.55, -0.13, 0.72], [m * 0.72, -0.07, 0.95], [m, 0.03], [m + 0.08, 0]];
}

function colonnette(g, x, y0, y1, z, r, mat = '$accent', trim = '$trim') {
  if (g.lod >= 2) return;
  const n = g.lod ? 4 : r < 0.07 ? 5 : 6;
  g.mat(mat).cyl(x, y0, z, r, r, y1 - y0, n, { top: false });
  g.mat(trim);
  if (g.lod) { g.cyl(x, y1 - r * 2.4, z, r, r * 1.7, r * 2.4, 4, { top: false }); return; }
  g.lathe([[r * 1.6, 0], [r, r * 1.6]], { x, y: y0, z, seg: n });
  const c = r * 2.6;
  g.lathe(r < 0.07 ? [[r * 1.1, -c], [r * 1.85, 0]] : [[r * 1.15, -c], [r * 1.8, -c * 0.25], [r * 1.85, 0]], { x, y: y1, z, seg: n });
}

/** One arcade bay. Front face z=0, centred on x=0. */
function bayGeo(g, S, w, open) {
  const lod = g.lod, t = S.t, m = 0.2, ow = w - S.pier - m * 2 + 0.1, hw = w / 2;
  const sill = open ? 0 : S.sill, rise = S.apex - S.spring;
  const seg = g.L(5, 4, 2);
  const op = opening('pointed', ow, S.apex - sill, seg, { rise });
  const cut = opening('pointed', ow + m * 2, S.apex - sill + m, seg, { rise: rise + m });
  const cw = cut.w / 2, top = S.head;
  // wall faces
  const face = (z, back) => {
    const R = (a, b, c, d) => g.rect(a, b, c, d, z, back);
    R(-hw, -0.1, -cw, top); R(cw, -0.1, hw, top); R(-cw, cut.h + sill, cw, top);
    if (sill > 0) R(-cw, -0.1, cw, sill);
    const Lh = cut.left;
    for (const s of [1, -1]) {
      const ci = g.v(-cw * s, sill + cut.h, z, 0, 0, back ? -1 : 1), b0 = g.nv;
      for (const p of Lh) g.v(p[0] * s, sill + cut.spring + p[1], z, 0, 0, back ? -1 : 1);
      for (let i = 0; i < Lh.length - 1; i++) { const flip = (s > 0) !== back; if (flip) g.tri(ci, b0 + i, b0 + i + 1); else g.tri(ci, b0 + i + 1, b0 + i); }
    }
  };
  g.mat('$wall');
  g.grime(0.25); face(0, false); g.grime(0);
  g.ao(0.8); face(-t, true); g.ao(1);
  g.at(0, sill, 0);
  g.mat('$trim');
  g.sweep(op.path, archProf(t, m, lod), { crease: 45 });
  // hood mould
  if (lod < 2) {
    const hp = [[-ow / 2, op.spring - 0.15], ...op.head, [ow / 2, op.spring - 0.15]];
    g.sweep(hp, [[m + 0.08, 0, 0.6], [m + 0.12, 0.1], [m + 0.21, 0]]);
    if (lod === 0) for (const s of [-1, 1]) g.lathe([[0.02, -0.14], [0.09, -0.02], [0.08, 0.06]], { x: s * (ow / 2 + m + 0.13), y: op.spring - 0.2, z: 0.06, seg: 5 });
  }
  // tracery
  const zc = -t / 2;
  if (S.tr !== 'none') {
    const n = ow > 3.0 ? S.lights : Math.min(2, S.lights);
    if (!open) {
      const T = cloisterTracery(op, S.tr, n, lod);
      for (const b of T.bars) { if (b.cusp) emitCusp(g, b.cusp, 0.08, zc, false, b.cheap); else if (b.c) cbar(g, b.p, 0.09, 0.16, zc, b.closed); else tbar(g, b.p, 0.16, 0.24, zc, b.closed); }
      for (const x of T.mulls) {
        if (lod >= 2) tbar(g, [[x, 0], [x, T.ys]], 0.16, 0.2, zc);
        else { colonnette(g, x, 0.1, T.ys - 0.04, zc + 0.08, 0.065); g.mat('$accent').cyl(x, 0.1, zc - 0.08, 0.065, 0.065, T.ys - 0.14, lod ? 4 : 5, { top: false }); g.mat('$trim'); g.box(x - 0.05, 0.1, zc - 0.08, x + 0.05, T.ys, zc + 0.08, 'yYzZ'); g.box(x - 0.11, T.ys - 0.1, zc - 0.19, x + 0.11, T.ys + 0.04, zc + 0.19); g.box(x - 0.1, 0, zc - 0.18, x + 0.1, 0.13, zc + 0.18, 'y'); }
      }
    } else if (lod < 2) {
      // hanging tracery: an inner order with cusps keeps the passage clear
      const R = radiusFor(ow, rise), ae = Math.acos(clamp(-(R - ow / 2) / R, -1, 1)), fr = [];
      for (const s of [-1, 1]) {
        const inner = (f, d) => { const a = lerp(Math.PI, ae, f), px = Math.min(0, -ow / 2 + R + Math.cos(a) * (R - d)); return [s < 0 ? px : -px, op.spring + Math.sin(a) * (R - d)]; };
        const pts = []; for (let i = 0; i <= 5; i++) pts.push(inner(0.05 + (i / 5) * 0.95, 0.07));
        cbar(g, pts, 0.12, 0.18, zc);
        if (lod === 0) for (const [f0, f1, dep] of [[0.12, 0.52, 0.32], [0.52, 0.95, 0.28]]) cusp(fr, inner(f0, 0.08), inner((f0 + f1) / 2, 0.08), inner(f1, 0.08), inner((f0 + f1) / 2 - 0.04, dep));
      }
      for (const b of fr) emitCusp(g, b.cusp, 0.1, zc);
    }
  }
  g.pop();
  // sill wall
  if (sill > 0) {
    g.mat('$trim');
    const x0 = -cw - 0.02, x1 = cw + 0.02;
    if (lod < 2) g.mould(x0, x1, [[0.0, sill - 0.16, 0.7], [0.08, sill - 0.1, 0.85], [0.1, sill - 0.02], [0.04, sill + 0.04], [-t - 0.04, sill + 0.04], [-t - 0.1, sill - 0.02], [-t - 0.08, sill - 0.1, 0.8], [-t, sill - 0.16, 0.7]], { caps: false });
    else g.box(x0, sill - 0.14, -t - 0.08, x1, sill + 0.04, 0.08, 'y');
    if (lod === 0) { // blind panels on the outer face
      const n = Math.max(3, Math.round(ow / 1.0)), pw = ow / n;
      const p = opening('pointed', pw - 0.16, sill - 0.36, 2, { rise: Math.min(0.2, (sill - 0.36) * 0.6) });
      for (let i = 0; i < n; i++) {
        const x = -ow / 2 + (i + 0.5) * pw;
        g.at(x, 0.18, 0); g.mat('$trim').ao(0.6).tint(0.78).fill(p.path, 0.006).reset(); g.sweep(p.path, [[0, 0.03, 0.75], [0.06, 0]]); g.pop();
      }
    }
  }
  if (lod < 2) { // plinth on the outer face
    g.mat('$trim').damp(0.4);
    if (sill > 0) g.mould(-hw, hw, [[0.1, -0.2], [0.1, 0.1], [0.0, 0.17]], { caps: false });
    else for (const s of [-1, 1]) g.mould(s < 0 ? -hw : cw, s < 0 ? -cw : hw, [[0.1, -0.2], [0.1, 0.1], [0.0, 0.17]]);
    g.damp(0);
  }
  // spandrel roundels
  if (lod === 0 && S.parapet && w > 3.4) {
    for (const s of [-1, 1]) {
      const x = s * (hw - 0.62), yy = top - 0.62;
      if (yy - 0.25 > sill + cut.topAt(clamp(x - s * 0.2, -cw, cw)) + 0.15) { g.mat('$trim').ao(0.55).tint(0.75).disc(x, yy, 0.006, 0.2, 10).reset(); g.sweep(circle(x, yy, 0.2, 10), [[0, 0.04, 0.7], [0.07, 0]], { closed: true }); const cb = []; cuspRing(cb, x, yy, 0.2, 3, -Math.PI / 2); for (const b of cb) emitCusp(g, b.cusp, 0.03, 0.015, true, true); }
    }
  }
  // cornice and parapet
  g.mat('$trim');
  g.mould(-hw, hw, PROF.cornice(top, 0.2, lod ? 2 : 1, -t), { caps: false });
  if (S.parapet) {
    const ph = 0.62, pz = 0.08, pt = 0.24;
    if (lod >= 2) { g.mat('$wall').box(-hw, top, pz - pt, hw, top + ph, pz, 'yxX'); }
    else {
      g.box(-hw, top, pz - pt - 0.03, hw, top + 0.1, pz + 0.03, 'yxX');
      g.mould(-hw, hw, [[-pt - 0.04, top + ph - 0.12, 0.7], [0.04, top + ph - 0.12, 0.7], [0.05, top + ph - 0.05], [-pt / 2, top + ph + 0.03], [-pt - 0.05, top + ph - 0.05], [-pt - 0.04, top + ph - 0.12]], { z: pz, caps: false });
      const n = Math.max(3, Math.round(w / 1.05)), pw = w / n, ih = ph - 0.22;
      for (let i = 0; i < n; i++) {
        const x = -hw + (i + 0.5) * pw;
        g.box(x - pw / 2 - 0.04, top + 0.1, pz - pt + 0.05, x - pw / 2 + 0.04, top + ph - 0.12, pz - 0.05, 'yY');
        if (lod === 0) {
          const r = Math.min(pw, ih) / 2 - 0.02, cy = top + 0.1 + ih / 2;
          const zq = pz - pt / 2;
          g.sweep(foil(x, cy, r * 1.05, 4, 2, 0.62, Math.PI / 4), [[-0.045, zq - 0.04, 0.8], [0.04, zq + 0.05], [0.04, zq - 0.06, 0.8]], { closed: true, crease: 30 });
          g.sweep(foil(x, cy, r * 1.05, 4, 2, 0.62, Math.PI / 4), [[0.04, zq - 0.06, 0.8], [-0.045, zq - 0.04, 0.8]], { closed: true, crease: 30 });
          if (pw / 2 - r > 0.08) for (const s of [-1, 1]) g.box(x + s * r * 0.8, cy - 0.03, zq - 0.04, x + s * pw / 2, cy + 0.03, zq + 0.04, 'xX');
        } else g.box(x - 0.05, top + 0.1, pz - pt + 0.06, x + 0.05, top + ph - 0.12, pz - 0.06, 'yY');
      }
    }
  }
}

/** Pier on a bay line: clustered shafts inside, buttress outside. */
function pierGeo(g, S, butt) {
  const lod = g.lod, t = S.t, pw = S.pier, sp = S.spring;
  // inner respond cluster
  g.mat('$trim');
  const zi = -t;
  if (lod < 2) {
    g.box(-0.2, -0.1, zi - 0.22, 0.2, 0.3, zi, 'yZ');
    colonnette(g, 0, 0.3, sp, zi - 0.12, 0.085);
    if (lod === 0) for (const s of [-1, 1]) colonnette(g, s * 0.17, 0.3, sp, zi - 0.04, 0.06);
    g.mat('$trim').box(-0.3, sp - 0.02, zi - 0.28, 0.3, sp + 0.1, zi, 'Z');
    // outer shafts flanking the jambs
    for (const s of [-1, 1]) colonnette(g, s * (pw / 2 - 0.02), 0.3, sp, 0.03, 0.055);
  } else g.box(-0.15, 0, zi - 0.2, 0.15, sp, zi, 'yZ');
  g.mat('$wall');
  if (!butt) {
    g.box(-pw * 0.35, -0.2, -0.05, pw * 0.35, S.head - 0.3, 0.18, 'zy');
    g.mat('$trim').slabX([[-0.05, S.head - 0.3], [0.2, S.head - 0.3], [-0.05, S.head]], -pw * 0.35, pw * 0.35);
    return;
  }
  const bw = pw * 0.72, d = S.butt, hb = bw / 2, y1 = sp * 0.62, d2 = d * 0.62, y2 = S.head + (S.parapet ? 0.75 : 0.35);
  g.damp(0.3); gbox(g, -hb, -0.3, -0.05, hb, y1, d, { skip: 'z', damp: 0.6 }); g.damp(0);
  g.box(-hb * 0.92, y1, -0.05, hb * 0.92, y2, d2, 'zyY');
  g.mat('$trim');
  if (lod < 2) {
    g.damp(0.5).run([[-hb, 0], [-hb, d], [hb, d], [hb, 0]], PROF.plinth(-0.3, 0.55, 0.1, 1)); g.damp(0);
    g.run([[-hb, 0], [-hb, d], [hb, d], [hb, 0]], [[-0.02, y1 - 0.1, 0.7], [0.05, y1 - 0.06], [0.05, y1 + 0.02]]);
  }
  // weathered set-off with a small gablet
  g.slabX([[-0.05, y1], [d + 0.05, y1], [d2, y1 + (d - d2) * 1.5], [-0.05, y1 + (d - d2) * 1.5]], -hb - 0.05, hb + 0.05);
  if (lod === 0) {
    const op = opening('lancet', bw * 0.5, Math.min(1.6, y2 - y1 - 1.4), 3);
    g.at(0, y1 + 0.9, d2); g.mat('$wall').ao(0.6).tint(0.8).fill(op.path, 0.006).reset(); g.mat('$trim').sweep(op.path, [[0, 0.04, 0.75], [0.07, 0]]); g.pop();
  }
  const h2 = hb * 0.92;
  if (lod < 2) g.run([[-h2, d2], [h2, d2], [h2, -0.1], [-h2, -0.1]], [[-0.02, y2 - 0.14, 0.7], [0.06, y2 - 0.08], [0.06, y2], [-0.05, y2 + 0.06]], { closed: true });
  g.floor(-h2, -0.1, h2, d2, y2 + (lod < 2 ? 0.06 : 0));
}

/** Cheaper crocketed pinnacle for cloister scale. */
function pinGeo(g, w = 0.5, h = 2.6) {
  g.mat('$trim');
  const hw = w / 2, sh = h * 0.38;
  if (g.lod >= 2) { g.box(-hw, 0, -hw, hw, sh, hw, 'yY'); g.taper(0, 0, sh, h, w, w, 0, 0); return; }
  g.box(-hw, 0, -hw, hw, sh, hw, 'yY');
  for (let i = 0; i < 4; i++) {
    g.at(0, 0, 0, (i * TAU) / 4);
    g.slab([[-hw, sh - 0.1], [hw, sh - 0.1], [0, sh + w * 0.95]], hw * 0.6, hw * 1.08, { skipSide: (a, b) => a[1] === b[1] });
    if (g.lod === 0) {
      const q = w * 0.23, hh = sh * 0.95;
      g.at(0, sh * 0.18, hw * 1.0); g.ao(0.5).tint(0.7).poly([[-q, 0, 0.01], [q, 0, 0.01], [q, hh * 0.7, 0.01], [0, hh, 0.01], [-q, hh * 0.7, 0.01]]).reset(); g.pop();
    }
    g.pop();
  }
  const r = hw * 1.0, y0 = sh + 0.05;
  g.lathe([[r, y0], [r * 0.9, y0 + 0.1], [0.03, h - 0.15]], { seg: 4, a0: TAU / 8, flat: true });
  if (g.lod === 0) for (let i = 0; i < 4; i++) {
    const a = TAU / 8 + (i * TAU) / 4;
    for (let k = 0; k < 2; k++) {
      const f = 0.32 + k * 0.3, rr = lerp(r * 0.9, 0.03, f), yy = lerp(y0 + 0.1, h - 0.15, f), s = 0.15 - k * 0.04;
      g.at(Math.sin(a) * rr, yy, Math.cos(a) * rr, a);
      const A = [-s * 0.4, 0, -0.03], B = [s * 0.4, 0, -0.03], Cc = [0, s * 1.1, s * 0.8], D = [0, s * 0.9, -0.06], E = [0, -s * 0.1, s * 0.7];
      triN(g, A, E, Cc, [-1, 0, 1]); triN(g, B, E, Cc, [1, 0, 1]); triN(g, A, Cc, D, [-1, 1, 0]); triN(g, B, Cc, D, [1, 1, 0]); triN(g, A, B, E, [0, -1, 0.5]);
      g.pop();
    }
  }
  g.lathe([[0.04, h - 0.3], [0.11, h - 0.16], [0, h + 0.18]], { seg: g.L(5, 4) });
}

/** Rib vault over one bay. x in [-w/2,w/2], z in [0,d] (0 = back wall). */
function vaultGeo(g, S, w, d, rich) {
  const lod = g.lod, sp = S.spring, rise = S.apex - S.spring + 0.12;
  const prof = (span) => { const R = radiusFor(span, Math.max(rise, span / 2 + 0.01)), rr = riseOf(span, R); return (x) => { const ax = Math.abs(x); const q = R - span / 2 + ax; return (Math.sqrt(Math.max(0, R * R - q * q)) / rr) * rise; }; };
  const px = prof(w), pz = prof(d);
  const H = (x, z) => sp + Math.max(px(x), pz(z - d / 2)) + 0.1 * (1 - Math.max(Math.abs(x) / (w / 2), Math.abs(z - d / 2) / (d / 2)));
  g.mat(S.web || 'perpendicular').tint(0.95, 0.93, 0.9);
  if (lod >= 2) { g.ao(0.6).floor(-w / 2, 0, w / 2, d, sp + rise * 0.8, true); g.reset(); return; }
  const n = lod ? 4 : 6;
  // sample denser near the springers
  const warp = (u) => { const s = u * 2 - 1; return Math.sign(s) * (1 - Math.pow(1 - Math.abs(s), 1.5)); };
  // four webs, each a separate grid so groins stay crisp
  const webs = [
    (a, b) => [a * b * w / 2, d / 2 + b * d / 2], (a, b) => [-a * b * w / 2, d / 2 - b * d / 2],
    (a, b) => [b * w / 2, d / 2 - a * b * d / 2], (a, b) => [-b * w / 2, d / 2 + a * b * d / 2],
  ];
  webs.forEach((W, wi) => {
    g.grid(n, n / 2, (u, v) => { const [x, z] = W(warp(u), Math.max(0.001, 1 - Math.pow(1 - v, 1.3))); return [x, H(x, z), z]; }, {
      flip: false, uv: (u, v, p) => [(wi < 2 ? p[2] : p[0]) * 1.3, (p[1] - sp) * 1.3 + (wi < 2 ? w / 2 - Math.abs(p[0]) : d / 2 - Math.abs(p[2] - d / 2)) * 0.9],
      onV: (q, u, v, p) => q.ao(lerp(0.6, 0.9, sat((p[1] - sp) / rise))),
    });
  });
  g.reset();
  g.mat('$trim').ao(0.85);
  const rib = (pts, rw, rd) => {
    // pts: [[x,z],...] ; sweep a keeled section hanging below the web
    const P = pts.map(([x, z]) => [x, H(x, z), z]);
    ribSweep(g, P, rw, rd, lod);
  };
  const line = (a, b, k = lod ? 3 : 4) => Array.from({ length: k + 1 }, (_, i) => { const f = 1 - Math.pow(1 - i / k, 1.4); return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; });
  const C0 = [0, d / 2], corners = [[-w / 2, 0], [w / 2, 0], [w / 2, d], [-w / 2, d]];
  for (const c of corners) rib(line(c, C0), 0.16, 0.2);
  // transverse arch on the left edge
  rib([...line([-w / 2, 0], [-w / 2, d / 2]), ...line([-w / 2, d], [-w / 2, d / 2]).reverse().slice(1)], 0.26, 0.28);
  if (lod === 0) {
    rib(line([-w / 2, d / 2], [w / 2, d / 2], 2), 0.12, 0.14); rib(line([0, 0], [0, d], 2), 0.12, 0.14);
    // wall rib
    rib([...line([-w / 2, 0.06], [0, 0.06], 3), ...line([w / 2, 0.06], [0, 0.06], 3).reverse().slice(1)], 0.12, 0.16);
    if (rich) for (const c of corners) {
      const a = [c[0] * 0.5, d / 2], b = [0, d / 2 + (c[1] - d / 2) * 0.5];
      rib(line(c, a, 3), 0.11, 0.14); rib(line(c, b, 3), 0.11, 0.14);
    }
  }
  // boss
  const by = H(0, d / 2) - 0.12;
  g.ao(0.95);
  g.lathe([[0, -0.26], [0.18, -0.2], [0.26, -0.05], [0.15, 0.14]], { y: by, z: d / 2, seg: 6 });
  if (lod === 0) { g.mat('gilt').tint(0.7).lathe([[0, -0.07], [0.08, 0], [0.05, 0.06]], { y: by - 0.25, z: d / 2, seg: 5 }); g.tint(1); if (rich) { g.mat('$trim'); for (const [x, z] of [[-w / 4, d / 2], [w / 4, d / 2], [0, d / 4], [0, d * 0.75]]) g.lathe([[0, -0.14], [0.12, -0.04], [0.1, 0.05]], { x, y: H(x, z) - 0.08, z, seg: 5 }); } }
  g.reset();
}
function ribSweep(g, P, rw, rd, lod) {
  const sec = lod || rw < 0.2 ? [[-rw / 2, 0.05], [0, -rd], [rw / 2, 0.05]] : [[-rw / 2, 0.06], [-rw / 2, -rd * 0.5], [0, -rd], [rw / 2, -rd * 0.5], [rw / 2, 0.06]];
  const a = P[0], b = P[P.length - 1]; let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const sx = -dz, sz = dx, m = sec.length, base = g.nv;
  let acc = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q0 = P[Math.max(0, i - 1)], q1 = P[Math.min(P.length - 1, i + 1)];
    if (i) acc += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]);
    // downward normal perpendicular to the tangent in the rib plane
    const th = (q1[0] - q0[0]) * dx + (q1[2] - q0[2]) * dz, tv = q1[1] - q0[1], tl = Math.hypot(th, tv) || 1;
    const nh = tv / tl, nv = -th / tl; // (nh, nv) points below the curve
    for (let j = 0; j < m; j++) {
      const [o, dn] = sec[j], k = -dn;
      const e0 = sec[Math.max(0, j - 1)], e1 = sec[Math.min(m - 1, j + 1)];
      let no = e1[1] - e0[1], nd = -(e1[0] - e0[0]); const nl = Math.hypot(no, nd) || 1; no /= nl; nd /= nl; // nd<0 downward
      g.v(p[0] + sx * o + dx * nh * k, p[1] + nv * k, p[2] + sz * o + dz * nh * k, sx * no - dx * nh * nd, -nv * nd, sz * no - dz * nh * nd, acc, j * 0.1);
    }
  }
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < m - 1; j++) { const v = base + i * m + j; g.qi(v, v + m, v + m + 1, v + 1); }
}

function hangLantern(g) {
  // origin at the hook; lantern centre 1.0 below
  g.mat('iron');
  if (g.lod < 2) { g.box(-0.012, -0.62, -0.012, 0.012, 0, 0.012, 'yY'); if (g.lod === 0) for (let i = 0; i < 4; i++) { const y = -0.1 - i * 0.14; if (i % 2) g.box(-0.025, y - 0.05, -0.008, 0.025, y + 0.05, 0.008, 'yY'); else g.box(-0.008, y - 0.05, -0.025, 0.008, y + 0.05, 0.025, 'yY'); } }
  K.lanternHead(g, 0, -1.0, 0, 1.15);
}

function benchGeo(g, len) {
  const h = len / 2;
  g.mat('$trim');
  if (g.lod >= 2) { g.box(-h, 0, 0, h, 0.45, 0.5, 'yz'); return; }
  g.mat('$wall').ao(0.7); gbox(g, -h + 0.05, -0.1, -0.1, h - 0.05, 0.33, 0.4, { skip: 'z', damp: 0.3 }); g.ao(1);
  g.mat('$trim').wear(0.3); g.mould(-h, h, [[0.3, 0.33, 0.7], [0.52, 0.33], [0.52, 0.43], [0.49, 0.46], [-0.1, 0.46]]); g.wear(0);
  if (g.lod === 0) { const n = Math.max(2, Math.round(len / 1.1)); for (let i = 0; i <= n; i++) { const x = lerp(-h + 0.15, h - 0.15, i / n); g.box(x - 0.1, -0.05, 0.3, x + 0.1, 0.33, 0.47, 'yzY'); } }
}

function respondGeo(g, S) {
  const sp = S.spring;
  g.mat('$trim').ao(0.9);
  if (g.lod >= 2) { g.box(-0.15, 0, 0, 0.15, sp, 0.2, 'yz'); g.reset(); return; }
  g.box(-0.26, -0.1, -0.1, 0.26, 0.5, 0.3, 'yz');
  colonnette(g, 0, 0.5, sp, 0.16, 0.09);
  if (g.lod === 0) for (const s of [-1, 1]) colonnette(g, s * 0.18, 0.5, sp, 0.07, 0.06);
  g.mat('$trim').box(-0.32, sp - 0.02, -0.1, 0.32, sp + 0.12, 0.34, 'z');
  g.reset();
}
function corbelGeo(g, S) { // springer corbel where a respond would cross a window
  g.mat('$trim').ao(0.9);
  g.lathe([[0.02, -0.6], [0.12, -0.45], [0.16, -0.3], [0.26, -0.1], [0.3, 0], [0.3, 0.1], [0, 0.1]], { y: S.spring, z: 0.05, seg: g.L(8, 5, 4), a0: -Math.PI / 2, a1: Math.PI / 2 });
  g.reset();
}
function blindGeo(g, S, w) { // blind wall arcade above the bench
  if (g.lod >= 2) return;
  const n = w > 3 ? 3 : 2, bw = w / n, y0 = 0.75, h = Math.min(S.spring + 0.6 - y0, 2.6);
  const op = opening('pointed', bw - 0.24, h, g.L(3, 2), { rise: (bw - 0.24) * 0.8 });
  for (let i = 0; i < n; i++) {
    g.at(-w / 2 + (i + 0.5) * bw, y0, 0);
    g.mat('$wall').ao(0.62).tint(0.85).fill(op.path, 0.015).reset();
    g.mat('$trim').ao(0.9).sweep(op.path, g.lod ? [[0, 0, 0.7], [0.06, 0.1], [0.12, 0]] : [[0, 0, 0.6], [0.05, 0.12], [0.12, -0.02]]);
    if (g.lod === 0) { const cb = []; cuspBars(cb, -op.w / 2, op.w / 2, op.spring, op.rise); for (const b of cb) emitCusp(g, b.cusp, 0.06, 0.04, true, true); }
    g.pop();
  }
  if (g.lod === 0) for (let i = 1; i < n; i++) colonnette(g, -w / 2 + i * bw, y0, y0 + op.spring, 0.1, 0.045);
  g.mat('$trim').box(-w / 2, y0 - 0.1, -0.05, w / 2, y0, 0.16, 'z');
  g.reset();
}

function kit(C, name, fn, o) { return C.def('ct_' + name, fn, o || { dist: [40, 130, 500], shadowDist: 120 }); }

// ====================================================================== emission
export function buildCloister(K0, c) {
  const C = K0.C, g = C.g, { F, st: S } = c, lod = g.lod;
  const key = S.key || (S.key = Object.keys(CSTYLES).find((k) => CSTYLES[k].tr === S.tr && CSTYLES[k].D === S.D) || 'x');
  const prevPal = C.pal; C.pal = C.T.palette(S.wall, S.trim, S.roof, S.shaft);
  const D = S.D, t = S.t, din = D - t, top = c.top, len = c.b - c.a;
  const eaveY = S.parapet ? S.head + 0.12 : S.head + 0.05;
  const slope = (top - eaveY) / D;
  const roofY = (z) => top - slope * z;
  F.at(g, c.a, c.fy, 0); // x along wall from c.a, z outward
  const X = (u) => u - c.a;
  const xb0 = c.ends[0].join ? X(c.ends[0].back) : 0, xb1 = c.ends[1].join ? X(c.ends[1].back) : len;

  // ---- floor
  g.mat('flags').tint(0.92, 0.9, 0.88);
  const fl = [[xb0, -0.2], [xb1, -0.2], [len, D + 0.15], [0, D + 0.15]];
  floorPoly(g, fl, 0, 0.75);
  g.reset();
  if (lod < 2) {
    // border course and threshold
    g.mat('steps').tint(0.85);
    for (const q of c.bays) {
      const x0 = X(q.u0), x1 = X(q.u1);
      if (q.open) { g.wear(0.5); stone(g, x0 + S.pier / 2 - 0.1, -0.2, din - 0.1, x1 - S.pier / 2 + 0.1, 0.012, D + 0.25, 0.02); g.wear(0); }
      if (lod === 0) g.floor(x0 - 0.15, 0.5, x0 + 0.15, din, 0.008);
    }
    g.reset();
  }

  // ---- arcade
  const opt = { dist: [45, 140, 600], shadowDist: 140 };
  for (const q of c.bays) {
    const wq = qz(q.w, 0.5), x = X(q.u);
    const name = kit(C, `${key}_bay${Math.round(wq * 100)}${q.open ? 'o' : 'c'}`, (gg) => bayGeo(gg, S, wq, q.open), opt);
    const v = 0.94 + q.r * 0.1;
    C.put(name, x, 0, D, { s: [q.w / wq, 1, 1], tint: [v, v, v * 0.99] });
    if (!q.open) C.solid(X(q.u0), -0.5, din, X(q.u1), S.sill + 1.2, D, 'castle.court');
    // ceiling
    if (S.ceil === 'vault') {
      const rich = q.gate || q.open;
      const vn = kit(C, `${key}_v${Math.round(wq * 100)}${rich ? 'r' : ''}`, (gg) => vaultGeo(gg, S, wq, din, rich), { dist: [35, 110, 300], shadow: false });
      C.put(vn, x, 0, 0, { s: [q.w / wq, 1, 1] });
    }
    // back wall
    if (q.bench) {
      const bl = qz(q.w - 0.75, 1);
      const bn = kit(C, `cbench${Math.round(bl * 100)}`, (gg) => benchGeo(gg, bl), { dist: [30, 90], shadow: false });
      const bz = c.plinth;
      C.put(bn, x, 0, bz, { s: [(q.w - 0.75) / bl, 1, 1] });
      C.solid(x - bl / 2, 0, 0, x + bl / 2, 0.45, bz + 0.5, 'castle.court');
      for (const s of [-0.7, 0.7]) seat(K0, x + s, 0, bz + 0.28, 0);
      if (!q.win && S.ceil === 'vault') {
        const aw = qz(q.w - 1.0, 1);

        C.put(kit(C, `${key}_blind${Math.round(aw * 100)}`, (gg) => blindGeo(gg, S, aw), { dist: [30, 80], shadow: false }), x, 0, 0.0, { s: [(q.w - 1.0) / aw, 1, 1] });
      } else if (!q.win && q.r < 0.5) {
        const aw = qz(q.w - 1.0, 1);

        C.put(kit(C, `${key}_blind${Math.round(aw * 100)}`, (gg) => blindGeo(gg, S, aw), { dist: [30, 80], shadow: false }), x, 0, 0.0, { s: [(q.w - 1.0) / aw, 1, 1] });
      }
    }
    if (q.lamp && C.rec) {
      const hy = S.ceil === 'vault' ? S.apex - 0.15 : roofY(din / 2) - 0.35;
      const drop = Math.max(0.6, (hy - 3.3));
      C.put(kit(C, 'hlantern', hangLantern, { dist: [35, 110, 400], shadow: false }), x, hy - drop + 1.0, din / 2, { group: 'castle:lamps' });
      if (drop > 1.0) { g.mat('iron').box(x - 0.012, hy - drop + 1.0, din / 2 - 0.012, x + 0.012, hy + 0.1, din / 2 + 0.012, 'yY'); }
      const lit = q.gate || q.li % 2 === 0;
      L.lamp(C, x, hy - drop - 0.3, din / 2, { light: lit && useLight(K0), i: 14, r: 11, glow: 1.0 });
    }
  }
  // piers
  for (const p of c.piers) {
    const x = X(p.u), last = p.i === c.piers.length - 1;
    const joined = (p.i === 0 && c.ends[0].join) || (last && c.ends[1].join);
    if (p.i === 0 && c.ends[0].join) continue; // shared corner pier drawn by the other run
    if (joined) { cornerPier(K0, c, x); continue; }
    C.put(kit(C, `${key}_pier${p.butt ? 'b' : 'n'}`, (gg) => pierGeo(gg, S, p.butt), opt), x, 0, D);
    C.solid(x - S.pier / 2, -0.5, din - 0.2, x + S.pier / 2, S.head, D + (p.butt ? S.butt : 0.15), 'castle.court');
    if (p.butt) {
      const y2 = S.head + (S.parapet ? 0.75 : 0.35);
      if (S.pinKind === 'stout') L.pin(C, x, y2, D + S.butt * 0.3, S.pin, 'stout', { w: 0.55 });
      else C.put(kit(C, 'cpin', (gg) => pinGeo(gg), { dist: [35, 120, 600], shadowDist: 80 }), x, y2, D + S.butt * 0.28, { s: S.pin / 2.6 });
      if (S.parapet && p.i % 3 === 1) C.put('spout', x, y2 - 0.5, D + S.butt * 0.6, { s: 0.6 });
      if (p.i % 4 === 2) L.perch(C, x, y2 + S.pin, D + S.butt * 0.28);
    }
    if (S.ceil === 'vault') C.put(p.respond ? kit(C, `${key}_resp`, (gg) => respondGeo(gg, S), { dist: [35, 100, 250], shadow: false }) : kit(C, `${key}_corb`, (gg) => corbelGeo(gg, S), { dist: [35, 100], shadow: false }), x, 0, 0);
  }

  // ---- timber ceiling
  if (S.ceil === 'timber') timberCeiling(g, c, S, roofY, len, din);

  // ---- roof
  const over = S.parapet ? -0.15 : 0.4;
  const zr = D + over, yr = roofY(zr);
  const e0 = c.ends[0].join || c.ends[0].abut || S.parapet ? 0 : -0.3, e1 = c.ends[1].join || c.ends[1].abut || S.parapet ? len : len + 0.3;
  const f0 = c.ends[0].join ? 0 : e0, f1 = c.ends[1].join ? len : e1;
  g.mat(S.roof);
  if (lod === 0 && S.roof !== 'lead') {
    // gently sagging slope
    const nu = Math.max(2, Math.round(len / 3));
    g.grid(nu, 3, (u, v) => { const z = lerp(zr, -0.1, v), xa = lerp(f0, c.ends[0].join ? xb0 : e0, v), xb = lerp(f1, c.ends[1].join ? xb1 : e1, v), x = lerp(xa, xb, u); const sag = Math.sin(u * Math.PI) * 0.04 * Math.sin(v * Math.PI) + Math.sin(x * 1.3 + c.a) * 0.015; return [x, roofY(z) - sag + (v === 0 ? 0.04 : 0), z]; });
  } else g.quad([f0, yr, zr], [f1, yr, zr], [c.ends[1].join ? xb1 : e1, roofY(-0.1), -0.1], [c.ends[0].join ? xb0 : e0, roofY(-0.1), -0.1]);
  if (S.roof === 'lead' && lod === 0) { // standing rolls
    g.mat('leadwork');
    for (let x = Math.ceil(xb0 / 0.9) * 0.9 + 0.3; x < xb1; x += 0.9) {
      let zmax = zr - 0.3;
      if (x < 0) zmax = Math.min(zmax, ((x - xb0) / -xb0) * zr - 0.1); if (x > len) zmax = Math.min(zmax, ((xb1 - x) / (xb1 - len)) * zr - 0.1);
      if (zmax < 0.5) continue;
      g.quad([x - 0.04, roofY(zmax), zmax], [x, roofY(zmax) + 0.05, zmax], [x, roofY(0) + 0.05, 0], [x - 0.04, roofY(0), 0]);
      g.quad([x, roofY(zmax) + 0.05, zmax], [x + 0.04, roofY(zmax), zmax], [x + 0.04, roofY(0), 0], [x, roofY(0) + 0.05, 0]);
    }
  }
  // abutment flashing and weathering course
  g.mat(S.trim);
  g.mould(xb0, xb1, [[-0.1, top - 0.05], [0.22, top + 0.02, 0.7], [0.24, top + 0.12], [-0.1, top + 0.32]], { caps: lod < 2 });
  if (!S.parapet) {
    if (lod < 2) {
      g.mat('timber_h').rect(f0, yr - 0.16, f1, yr + 0.03, zr);
      g.ao(0.5).quad([f0, roofY(D - 0.1) - 0.14, D - 0.1], [f1, roofY(D - 0.1) - 0.14, D - 0.1], [f1, yr - 0.16, zr], [f0, yr - 0.16, zr]); g.ao(1);
      g.mat('leadwork').mould(f0, f1, [[0, yr - 0.14], [0.1, yr - 0.12], [0.14, yr - 0.02], [0.12, yr - 0.02]], { z: zr });
      if (lod === 0) for (let x = f0 + 0.3; x < f1; x += 0.9) wood(g, [x, roofY(D) - 0.12, D - 0.05], [x, yr - 0.1, zr - 0.05], 0.08, 0.12, { open: true });
    }
    C.ice([f0, yr - 0.15, zr], [f1, yr - 0.15, zr], 0.7);
  } else {
    g.mat(S.wall).rect(-0, S.head - 0.05, len, S.head + 0.12, D - 0.16, true);
    if (c.ends[1].join && lod < 2) { g.mat('leadwork').beam([xb1, top + 0.02, 0], [len, yr + 0.02, zr], 0.3, 0.05); }
  }
  // roof collider-free; a hidden soffit closes the void above vaults
  if (S.ceil === 'vault' && lod < 2) { g.mat(S.wall).ao(0.5).quad([xb0, roofY(0) - 0.08, 0], [xb1, roofY(0) - 0.08, 0], [len, yr - 0.08, zr], [0, yr - 0.08, zr]); g.ao(1); }
  C.solid(0, S.apex + 0.2, 0, len, S.head + 0.2, D, 'castle.court');

  // ---- ends
  for (const e of [0, 1]) {
    const E = c.ends[e]; if (E.join) continue;
    endWall(K0, c, e ? len : 0, e ? 1 : -1, roofY, E.abut);
  }
  if (c.ends[1].join) cornerBay(K0, c, roofY);
  g.pop();
  C.pal = prevPal;
}

export function useLight(K0) { if (!K0.C.rec) return false; if (K0.lights >= K0.lightMax) return false; K0.lights++; return true; }
export function seat(K0, x, y, z, yaw = 0, h = 0.45) { K0.C.anchor(`seat_${K0.id}_${K0.nSeat++}`, x, y, z, ['seat'], { yaw, extra: { height: h, kind: 'bench' } }); }

function floorPoly(g, P, y, ao) {
  // quad strip with UVs along local x
  const [a, b, c, d] = P;
  g.tangent(1, 0, 0, 1);
  const V = (p, k) => { g.ao(k); return g.v(p[0], y, p[1], 0, 1, 0, p[0], -p[1]); };
  const i = V(d, 1); V(c, 1); V(b, ao); V(a, ao);
  g.qi(i, i + 1, i + 2, i + 3); g.ao(1); g.tan = 0;
}

function timberCeiling(g, c, S, roofY, len, din) {
  const lod = g.lod, dn = 0.12;
  g.mat('oak').tint(0.9).ao(0.6);
  // boarded underside
  const i = g.v(0, roofY(0) - dn, 0, 0, -1, 0, 0, 0); g.v(len, roofY(0) - dn, 0, 0, -1, 0, len, 0); g.v(len, roofY(din) - dn, din, 0, -1, 0, len, din); g.v(0, roofY(din) - dn, din, 0, -1, 0, 0, din);
  g.qi(i, i + 1, i + 2, i + 3);
  // close the gap between wall head and roof on the inside
  g.rect(0, S.head - 0.1, len, roofY(din), din, true);
  g.reset();
  if (lod >= 2) return;
  g.ao(0.75);
  // wall plates and purlin
  wood(g, [0, roofY(0.1) - 0.3, 0.12], [len, roofY(0.1) - 0.3, 0.12], 0.2, 0.25, { mat: 'oak' });
  wood(g, [0, roofY(din - 0.1) - 0.3, din - 0.12], [len, roofY(din - 0.1) - 0.3, din - 0.12], 0.2, 0.25, { mat: 'oak' });
  wood(g, [0, roofY(din / 2) - 0.42, din / 2], [len, roofY(din / 2) - 0.42, din / 2], 0.18, 0.22, { mat: 'oak' });
  if (lod === 0) for (let x = 0.3; x < len; x += 0.9) wood(g, [x, roofY(0.1) - 0.2, 0.1], [x, roofY(din) - 0.2, din], 0.09, 0.14, { mat: 'oak', open: true });
  // principal trusses with arch braces
  for (const p of c.piers) {
    const x = clamp(p.u - c.a, 0.15, len - 0.15), ty = S.head - 0.25;
    wood(g, [x, roofY(0.1) - 0.36, 0.1], [x, roofY(din) - 0.36, din], 0.2, 0.26, { mat: 'oak' });
    wood(g, [x, ty, 0], [x, ty, din], 0.18, 0.22, { mat: 'oak' });
    wood(g, [x, ty, din / 2], [x, roofY(din / 2) - 0.4, din / 2], 0.16, 0.16, { mat: 'oak' });
    if (lod === 0) {
      g.mat('oak');
      for (const s of [0, 1]) {
        const z0 = s ? din - 0.1 : 0.1, sg = s ? -1 : 1, R = 1.1;
        const pts = arc(0, 0, R, 0, Math.PI / 2, 4).map(([a, b]) => [x, ty - R + b, z0 + sg * (R - a)]);
        for (let k = 0; k < pts.length - 1; k++) wood(g, pts[k], pts[k + 1], 0.13, 0.16, { mat: 'oak', open: true, hint: [1, 0, 0] });
        wood(g, [x, ty - R - 0.2, z0], [x, ty, z0], 0.16, 0.16, { mat: 'oak' });
        g.mat(S.trim); g.at(x, ty - R - 0.2, s ? din : 0, s ? Math.PI : 0); K.corbel(g, 0.26, 0.26, 0.4, 2); g.pop();
      }
      for (const s of [-1, 1]) wood(g, [x, ty + 0.5, din / 2], [x + s * 0.7, roofY(din / 2) - 0.5, din / 2], 0.1, 0.12, { mat: 'oak', open: true });
    }
  }
  g.reset();
}

function endWall(K0, c, x, s, roofY, abut) {
  const C = K0.C, g = C.g, S = c.st, D = S.D, t = 0.5, din = D - S.t, lod = g.lod;
  // frame: local +z points out of the end, local x spans the depth
  g.at(x + s * 0.15, 0, din / 2, s * Math.PI / 2);
  // local x axis = (0,0,-s) in parent; wall side is at local x = s*(din/2)
  const hw = din / 2, wx = s * hw; // x of the back wall
  const zOf = (lx) => din / 2 - s * lx; // parent z
  const x0 = -hw - (s > 0 ? 0.3 : 0.2), x1 = hw + (s > 0 ? 0.2 : 0.3);
  const ow = Math.min(din - 1.3, 2.6), rise = Math.min(ow * 0.75, S.apex - S.spring);
  const op = opening('pointed', ow, S.spring + rise, g.L(6, 3, 2), { rise });
  const yTop = (lx) => roofY(zOf(lx)) + (abut ? 0 : 0.25);
  const wallTop = Math.min(yTop(x0), yTop(x1));
  const cut = opening('pointed', ow + 0.32, S.spring + rise + 0.16, g.L(6, 3, 2), { rise: rise + 0.16 });
  const holes = abut ? [] : [{ x: 0, y: 0, op: cut }];
  g.mat(S.wall);
  const yb = Math.max(cut.h + 0.05, Math.min(wallTop, S.head));
  K.wallWithHoles(g, x0, -0.2, x1, yb, holes, 0);
  g.quad([x0, yb, 0], [x1, yb, 0], [x1, Math.max(yb, yTop(x1)), 0], [x0, Math.max(yb, yTop(x0)), 0]);
  g.at(0, 0, -t, Math.PI); g.ao(0.8);
  K.wallWithHoles(g, -x1, -0.2, -x0, yb, holes, 0);
  g.quad([-x1, yb, 0], [-x0, yb, 0], [-x0, Math.max(yb, yTop(x0)), 0], [-x1, Math.max(yb, yTop(x1)), 0]);
  g.ao(1); g.pop();
  void wx;
  if (!abut) {
    g.mat(S.trim);
    g.sweep(op.path, archProf(t, 0.16, lod), { crease: 45 });
    if (lod < 2) g.sweep([[-ow / 2, op.spring - 0.2], ...op.head, [ow / 2, op.spring - 0.2]], hoodProfile(0.22, 0.1, lod));
    // raking coping
    const A = [x0, yTop(x0)], B = [x1, yTop(x1)];
    g.sweep([A, B], [[-0.05, 0.06, 0.7], [0.08, 0.08], [0.16, -t / 2], [0.08, -t - 0.08], [-0.05, -t - 0.06, 0.7]]);
    if (lod < 2) for (const [a, b] of [[x0, -ow / 2], [ow / 2, x1]]) g.damp(0.4).mould(a, b, [[0.1, -0.2], [0.1, 0.3], [0, 0.4]]);
    g.damp(0);
    C.solid(x0, -0.5, -t, -ow / 2 + 0.1, 4, 0, 'castle.court'); C.solid(ow / 2 - 0.1, -0.5, -t, x1, 4, 0, 'castle.court');
    g.mat('steps'); stone(g, -ow / 2, -0.2, -t - 0.1, ow / 2, 0.012, 0.3, 0.02);
  } else C.solid(x0, -0.5, -t, x1, 4, 0, 'castle.court');
  g.pop();
}

function cornerPier(K0, c, x) {
  const C = K0.C, g = C.g, S = c.st, o = c.ends[1].join;
  // bisector of the two outward normals in local frame
  const F = c.F, nx = o.F.n[0] * F.t[0] + o.F.n[1] * F.t[1], nz = o.F.n[0] * F.n[0] + o.F.n[1] * F.n[1];
  const yaw = Math.atan2(nx, nz + 1);
  g.at(x, 0, S.D, yaw);
  const y2 = S.head + (S.parapet ? 1.0 : 0.6);
  g.mat(S.wall); gbox(g, -0.6, -0.3, -0.9, 0.6, S.spring, 0.7, { damp: 0.5 });
  g.box(-0.5, S.spring, -0.8, 0.5, y2, 0.55, 'yY');
  g.mat(S.trim);
  g.slabX([[0.4, S.spring], [0.76, S.spring], [0.5, S.spring + 0.4], [0.4, S.spring + 0.4]], -0.66, 0.66);
  const sq = [[-0.5, 0.55], [0.5, 0.55], [0.5, -0.8], [-0.5, -0.8]];
  g.run(sq, [[-0.02, y2 - 0.2, 0.7], [0.1, y2 - 0.1], [0.1, y2], [-0.1, y2 + 0.08]], { closed: true });
  g.floor(-0.5, -0.8, 0.5, 0.55, y2 + 0.08);
  if (g.lod < 2) g.damp(0.5).run([[-0.6, 0.7], [0.6, 0.7], [0.6, -0.9], [-0.6, -0.9]], PROF.plinth(-0.3, 0.6, 0.12, 1), { closed: true });
  g.damp(0);
  if (g.lod === 0) { const op = opening('lancet', 0.5, 1.8, 3); g.at(0, S.spring + 0.7, 0.55); g.mat(S.wall).ao(0.6).tint(0.8).fill(op.path, 0.006).reset(); g.mat(S.trim).sweep(op.path, [[0, 0, 0.7], [0.04, 0.05], [0.09, 0]]); g.pop(); }
  C.put(kit(C, 'cpin', (gg) => pinGeo(gg), { dist: [35, 120, 600], shadowDist: 80 }), 0, y2, -0.1, { s: (S.pin * 1.5) / 2.6 });
  C.solid(-0.6, -0.5, -0.9, 0.6, S.head, 0.7, 'castle.court');
  g.pop();
}

function cornerBay(K0, c, roofY) {
  const C = K0.C, g = C.g, S = c.st, o = c.ends[1].join, F = c.F, len = c.b - c.a, din = S.D - S.t;
  const toL = (p) => { const [u, d] = F.locate(p[0], p[2]); return [u - c.a, d]; };
  const A = [len, 0], B = [c.ends[1].back - c.a, 0], Cc = toL(o.F.P(o.a, 0, 0)), Dd = toL(o.F.P(o.a, 0, o.st.D - o.st.t)), E = [len, din];
  const M = [(A[0] + B[0] + Cc[0] + E[0]) / 4, (A[1] + B[1] + Cc[1] + E[1]) / 4];
  const ring = [A, B, Cc, Dd, E];
  if (S.ceil === 'vault') {
    const sp = S.spring, crown = S.apex + 0.2;
    g.mat(S.web || 'perpendicular').tint(0.95, 0.93, 0.9).ao(0.75);
    const n = g.L(4, 3, 1);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], L1 = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L1 < 0.05) continue;
      const edgeH = (u) => sp + (crown - sp) * Math.sqrt(Math.max(0, 1 - (1 - Math.sin(u * Math.PI)) ** 1.0)) ;
      g.grid(n * 2, n, (u, v) => { const ex = lerp(p[0], q[0], u), ez = lerp(p[1], q[1], u), k = Math.min(v, 0.999); const h = Math.max(edgeH(u), lerp(sp, crown, Math.sqrt(k))); return [lerp(ex, M[0], k), h, lerp(ez, M[1], k)]; });
    }
    g.reset();
    if (g.lod < 2) {
      g.mat(S.trim).ao(0.85);
      for (const p of ring) { const P = []; for (let k = 0; k <= 6; k++) { const f = k / 6; P.push([lerp(p[0], M[0], f), lerp(sp, crown, Math.sqrt(f)), lerp(p[1], M[1], f)]); } ribSweep(g, P, 0.16, 0.2, g.lod); }
      g.lathe([[0, -0.3], [0.18, -0.25], [0.3, -0.12], [0.2, 0.1]], { x: M[0], y: crown - 0.1, z: M[1], seg: 8 });
      g.reset();
    }
  } else {
    g.mat('oak').ao(0.6);
    const pts = [A, B, Cc, Dd, E].map((p) => [p[0], S.head, p[1]]);
    for (let i = 1; i < pts.length - 1; i++) triN(g, pts[0], pts[i], pts[i + 1], [0, -1, 0]);
    g.reset();
  }
  if (C.rec) {
    const hy = S.ceil === 'vault' ? S.apex - 0.1 : S.head;
    C.put(kit(C, 'hlantern', hangLantern, { dist: [35, 110, 400], shadow: false }), M[0], hy - 0.6, M[1], { group: 'castle:lamps' });
    g.mat('iron').box(M[0] - 0.012, hy - 0.6, M[1] - 0.012, M[0] + 0.012, hy + 0.2, M[1] + 0.012, 'yY');
    L.lamp(C, M[0], hy - 1.9, M[1], { light: useLight(K0), i: 14, r: 11 });
  }
}
