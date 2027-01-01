// Runtime model of the well: flights, docks, gallery floors, railings. Pure data, well-local coordinates.
import * as G from '../../layout/poly.js';
import * as M from './geom.js';
import { PLAN, ZONES } from './plan.js';

const { E, HALF, RING, SIDE, PERIM, lvY } = M;
export const RAILW = 0.26;   // thickness of balustrades (inside the flight width)

const sameDir = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.02;

function makeDock(sh, P, end, want, other) {
  const Mo = M.mouth(sh, P, end), l = Math.round(Mo.y / M.STOREY);
  const d = { l, y: Mo.y, mouth: Mo, end, mode: want.mode };
  if (want.mode === 'g') {
    d.path = [Mo.p, [Mo.p[0] + Mo.o[0] * 2.2, Mo.p[1] + Mo.o[1] * 2.2]]; d.pieces = [];
    return d;
  }
  if (want.mode === 'p') {
    const ms = [Mo, M.mouth(sh, other, end)];
    const opts = M.pivotDock(want.c, want.R, ms, 12);
    const k = opts.find((q) => sameDir(q.d, want.d)) || opts[0];
    Object.assign(d, { c: want.c, R: want.R, dir: k.d, pieces: k.pieces, neck: k.pieces[1], path: [Mo.p, ...k.path], mouths: ms });
    return d;
  }
  const opts = M.dockOptions(Mo, 14, 16);
  const k = opts.find((q) => q.mode === want.mode && sameDir(q.d, want.d)) || opts[0];
  Object.assign(d, { mode: k.mode, dir: k.d, pieces: k.pieces, path: k.path });
  return d;
}

/** Gallery pieces covering ring interval [t0,t1]. */
function galleryPieces(t0, t1, full) {
  const out = [], H = HALF;
  if (full) return [rect(-H, -H, H, -E), rect(-H, E, H, H), rect(-H, -E, -E, E), rect(E, -E, H, E)];
  for (let k = Math.floor(t0 / SIDE); k * SIDE < t1; k++) {
    const a = Math.max(t0, k * SIDE), b = Math.min(t1, (k + 1) * SIDE);
    if (b - a < 1e-3) continue;
    let u0 = a - k * SIDE - RING, u1 = b - k * SIDE - RING;
    if (a - k * SIDE < 1e-3) u0 = -H; if ((k + 1) * SIDE - b < 1e-3) u1 = H;
    const q = ((k % 4) + 4) % 4;
    const pts = [[u0, -H], [u1, -H], [u1, -E], [u0, -E]].map(([x, z]) => { for (let i = 0; i < q; i++) [x, z] = [-z, x]; return [x, z]; });
    out.push(G.ccw(pts));
  }
  return out;
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export function buildModel() {
  const flights = [], levels = [];
  for (let l = 0; l < M.LEVELS; l++) levels.push({ l, y: lvY(l), id: M.lvId(l), docks: [], pieces: [], gallery: [], rails: [], gates: [], full: true, span: null });

  PLAN.forEach((D, i) => {
    const sh = M.makeShape(D.sp);
    const f = { i, key: D.key, a: D.a, b: D.b, tag: D.tag, sh, w: sh.w, kind: D.key.startsWith('sweep') ? 'sweep' : D.key.includes('alt') ? 'alt' : 'grand', moving: !!D.motion, poses: [] };
    D.poses.forEach((P, k) => {
      const pose = { x: P.x, y: P.y, z: P.z, yaw: P.yaw, k, a: Math.round(P.y / 6), b: Math.round((P.y + sh.rise) / 6) };
      f.poses.push(pose);
    });
    f.poses.forEach((pose, k) => {
      pose.docks = [0, 1].map((e) => {
        const want = D.poses[k].docks[e];
        if (want.mode === 'p' && k === 1) { const d0 = f.poses[0].docks[e], Mo = M.mouth(sh, pose, e); return { ...d0, mouth: Mo, path: [Mo.p, ...d0.path.slice(1)], shared: d0, pose }; }
        const d = makeDock(sh, pose, e, want, f.poses[1 - k]);
        d.flight = f; d.pose = pose; d.moving = f.moving;
        levels[d.l].docks.push(d);
        return d;
      });
      pose.occ = M.group(M.slices(sh, pose, { step: 1.5 }));
    });
    if (D.motion) {
      f.motion = M.prepMotion(D.motion, f.poses[0], f.poses[1]);
      const sl = [];
      for (let s = 0; s <= 12; s++) sl.push(...M.slices(sh, M.motionPose(f.motion, s / 12), { step: 2, pad: 0.2 }));
      f.swept = M.group(sl);
    }
    flights.push(f);
  });

  for (const L of levels) {
    if (L.l === 0) continue;
    for (const d of L.docks) d.t = M.ringT(d.path[d.path.length - 1]);
    const Z = ZONES[L.l];
    const gap = L.l === 15 && !Z ? exitGap(L) : null;
    if (gap) {
      L.full = false; L.span = gap;
      L.gallery = galleryPieces(gap[0], gap[1], false);
    } else if (Z) {
      // partial gallery spanning the docks actually used
      let lo = Infinity, hi = -Infinity;
      for (const d of L.docks) {
        let t = d.t; while (t < Z[0] - 20) t += PERIM; while (t > Z[1] + 20) t -= PERIM;
        d.tu = t;
        // extent of the dock where it meets the gallery
        for (const p of d.pieces) for (const q of p) {
          if (Math.max(Math.abs(q[0]), Math.abs(q[1])) < E - 0.05) continue;
          let u = M.ringT([Math.max(-RING, Math.min(RING, q[0] * 1.2)), Math.max(-RING, Math.min(RING, q[1] * 1.2))]);
          while (u < t - PERIM / 2) u += PERIM; while (u > t + PERIM / 2) u -= PERIM;
          lo = Math.min(lo, u); hi = Math.max(hi, u);
        }
        lo = Math.min(lo, t); hi = Math.max(hi, t);
      }
      lo -= 2.2; hi += 2.2;
      // extend to swallow a nearby corner so landings sit in the corner
      for (let k = Math.floor(lo / SIDE) - 1; k <= Math.ceil(hi / SIDE) + 1; k++) {
        const c = k * SIDE;
        if (c < lo && lo - c < 6) lo = c - 3.5;
        if (c > hi && c - hi < 6) hi = c + 3.5;
        if (Math.abs(c - lo) < 3.5 && c >= lo - 0.01) lo = Math.min(lo, c - 3.5);
        if (Math.abs(c - hi) < 3.5 && c <= hi + 0.01) hi = Math.max(hi, c + 3.5);
      }
      L.full = false; L.span = [lo, hi];
      L.gallery = galleryPieces(lo, hi, false);
    } else {
      for (const d of L.docks) d.tu = d.t;
      L.gallery = galleryPieces(0, PERIM, true);
    }
    // union without overlaps (for clean rendering)
    let pieces = L.gallery.slice();
    for (const d of L.docks) {
      let mine = [];
      for (const p of d.pieces) { let ps = [p]; for (const q of [...pieces, ...mine]) ps = G.subtractAll(ps, q); mine.push(...ps.filter((q) => G.area(q) > 0.01)); }
      d.own = mine; pieces.push(...mine);
    }
    L.pieces = pieces;
    buildRails(L);
  }
  // a flight that only rises straight up turns aside on the way, as far as its neighbours allow
  const dockOcc = [];
  for (const L of levels) for (const d of L.docks) if (d.own?.length) dockOcc.push({ f: d.flight, g: M.group(d.own.map((p) => M.flatSlice(p, L.y, 0.8, 2.3))) });
  for (const f of flights) {
    const Mo = f.motion; if (!Mo || Mo.kind !== 'rise' || Math.abs(Mo.dyaw) > 0.2) continue;
    const others = flights.filter((q) => q !== f).map((q) => q.swept || q.poses[0].occ).filter((g) => g.y1 > f.swept.y0 - 1 && g.y0 < f.swept.y1 + 1);
    const sg = f.i % 2 ? 1 : -1;
    const r = Math.hypot(Mo.a[0], Mo.a[1]) || 1, inw = [-Mo.a[0] / r, -Mo.a[1] / r];
    const tries = [];
    for (const k of [1, 0.75, 0.5, 0.35]) for (const s of [sg, -sg]) {
      const tw = (s * k * 22 * Math.PI) / 180;
      tries.push({ twist: tw }, { twist: tw * 0.7, bow: [inw[0] * 1.6 * k, inw[1] * 1.6 * k] });
      if (s === sg) tries.push({ bow: [inw[0] * 2.4 * k, inw[1] * 2.4 * k] });
    }
    for (const tr of tries) {
      const T = { ...Mo, ...tr }, sl = [];
      for (let i = 1; i < 12; i++) sl.push(...M.slices(f.sh, M.motionPose(T, i / 12), { step: 2, pad: 0.25, above: 2.1 }));
      const g = M.group(sl);
      if (g.bb[0] < -E || g.bb[1] < -E || g.bb[2] > E || g.bb[3] > E) continue;
      if (sl.some((q) => M.hitsChannel(q.poly, q.ya - 0.8, q.yb + 1.3, -0.5, q.bb))) continue;
      if (others.some((o) => M.clash(g, o))) continue;
      const inner = M.group(sl.filter((q) => q.s0 > 1.5 && q.s1 < f.sh.len - 1.5));
      if (dockOcc.some((o) => M.clash(o.f === f ? inner : g, o.g))) continue;
      f.motion = T;
      f.swept = M.group([...f.swept.sl, ...sl]);
      break;
    }
  }
  const model = { flights, levels, byKey: Object.fromEntries(flights.map((f) => [f.key, f])) };
  model.occ = [];
  for (const f of flights) { if (f.swept) model.occ.push(f.swept); else model.occ.push(f.poses[0].occ); }
  for (const L of levels) for (const d of L.docks) if (d.own?.length) model.occ.push(M.group(d.own.map((p) => M.flatSlice(p, L.y, 0.9, 2.4))));
  /** Is a vertical cylinder free of flights and docks? */
  model.clear = (x, z, r, y0, y1) => {
    const g = M.group([M.flatSlice(G.circlePoly(x, z, r, 8), y0, 0, y1 - y0)]);
    return !model.occ.some((o) => M.clash(g, o));
  };
  return model;
}

/** The gallery at the height of the great exit window (south wall) stops either side of it. */
function exitGap(L) {
  const mid = 2.5 * SIDE, half = 5.6, t0 = mid + half, t1 = mid - half + PERIM;
  const ts = L.docks.map((d) => (d.t < t0 - half ? d.t + PERIM : d.t));
  if (ts.some((t) => t < t0 + 3 || t > t1 - 3)) return null;
  L.docks.forEach((d, i) => (d.tu = ts[i]));
  return [t0, t1];
}

function buildRails(L) {
  const segs = G.boundary(L.pieces);
  // openings: mouth segments
  const cuts = [];
  for (const d of L.docks) {
    if (d.mode === 'p') continue;
    const { p, o, hw } = d.mouth, s = [o[1], -o[0]];
    cuts.push({ a: [p[0] - s[0] * hw, p[1] - s[1] * hw], b: [p[0] + s[0] * hw, p[1] + s[1] * hw], d });
  }
  const pivots = L.docks.filter((d) => d.mode === 'p');
  for (const d of pivots) {
    const ang = d.mouths.map((m) => Math.atan2(m.p[0] - d.c[0], m.p[1] - d.c[1]));
    const half = Math.asin(Math.min(0.99, d.mouths[0].hw / d.R));
    d.angs = ang; d.half = half; d.sweepA = d.flight.motion.dyaw;
  }
  const inPivot = (d, x, z) => {
    const r = Math.hypot(x - d.c[0], z - d.c[1]); if (Math.abs(r - d.R) > 0.15) return false;
    let a = Math.atan2(x - d.c[0], z - d.c[1]) - d.angs[0]; a = Math.atan2(Math.sin(a), Math.cos(a));
    const lo = Math.min(0, d.sweepA) - d.half, hi = Math.max(0, d.sweepA) + d.half;
    return a > lo && a < hi;
  };
  for (const s of segs) {
    const mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[1] + s.b[1]) / 2;
    if (Math.abs(mx) > HALF - 0.05 || Math.abs(mz) > HALF - 0.05) continue;
    if (pivots.some((d) => inPivot(d, mx, mz))) continue;
    // subtract mouth intervals
    let iv = [[0, s.len]];
    for (const c of cuts) {
      const off = (q) => Math.abs((q[0] - s.a[0]) * s.n[0] + (q[1] - s.a[1]) * s.n[1]);
      if (off(c.a) > 0.06 || off(c.b) > 0.06) continue;
      const ta = (c.a[0] - s.a[0]) * s.d[0] + (c.a[1] - s.a[1]) * s.d[1], tb = (c.b[0] - s.a[0]) * s.d[0] + (c.b[1] - s.a[1]) * s.d[1];
      const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb);
      if (t1 <= 0 || t0 >= s.len) continue;
      iv = iv.flatMap(([a, b]) => { const r = []; if (t0 > a) r.push([a, Math.min(b, t0)]); if (t1 < b) r.push([Math.max(a, t1), b]); return r; });
    }
    for (const [a, b] of iv) if (b - a > 0.12) L.rails.push({ a: [s.a[0] + s.d[0] * a, s.a[1] + s.d[1] * a], b: [s.a[0] + s.d[0] * b, s.a[1] + s.d[1] * b], n: s.n, len: b - a });
  }
  // gates
  for (const c of cuts) if (c.d.moving) {
    const g = { a: c.a, b: c.b, n: c.d.mouth.o, d: c.d, open: [c.d.pose.k] };
    L.gates.push(g); (c.d.gates ||= []).push(g);
  }
  for (const d of pivots) {
    const lo = Math.min(0, d.sweepA) - d.half, hi = Math.max(0, d.sweepA) + d.half, n = Math.ceil((hi - lo) / 0.4);
    d.gates = [];
    for (let i = 0; i < n; i++) {
      const a0 = lo + ((hi - lo) * i) / n, a1 = lo + ((hi - lo) * (i + 1)) / n, am = (a0 + a1) / 2;
      const P = (a) => [d.c[0] + Math.sin(d.angs[0] + a) * d.R, d.c[1] + Math.cos(d.angs[0] + a) * d.R];
      const m = P(am); if (Math.max(Math.abs(m[0]), Math.abs(m[1])) > E) continue;
      const open = [];
      [0, d.sweepA].forEach((c, k) => { if (Math.abs(am - c) < d.half - 0.05) open.push(k); });
      const g = { a: P(a0), b: P(a1), n: [-Math.sin(d.angs[0] + am), -Math.cos(d.angs[0] + am)], d, open, rim: true };
      L.gates.push(g); d.gates.push(g);
    }
  }
  L.chains = chainRails(L.rails);
}

/** Join rail segments into polylines. */
function chainRails(rails) {
  const left = rails.slice(), out = [];
  const near = (p, q) => Math.abs(p[0] - q[0]) < 0.03 && Math.abs(p[1] - q[1]) < 0.03;
  while (left.length) {
    const s = left.pop(), pts = [s.a, s.b], ns = [s.n];
    for (let grow = true; grow;) {
      grow = false;
      for (let i = 0; i < left.length; i++) {
        const r = left[i];
        if (near(r.a, pts[pts.length - 1])) { pts.push(r.b); ns.push(r.n); left.splice(i, 1); grow = true; break; }
        if (near(r.b, pts[0])) { pts.unshift(r.a); ns.unshift(r.n); left.splice(i, 1); grow = true; break; }
      }
    }
    out.push({ pts, ns });
  }
  return out;
}
