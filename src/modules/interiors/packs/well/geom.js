// Shared geometry model of the Tower of Stairs: flight shapes, poses, docks, motion paths and clearance tests.
// Well-local coordinates: origin at the centre of the ground floor, +Y up, walls at +-15.
import * as G from '../../layout/poly.js';

export const HALF = 15, STOREY = 6, TOP = 102, LEVELS = 17;
export const E = 12.4;        // inner edge of the gallery ring
export const RING = 13.7;    // walking line of the gallery ring
export const SLAB = 0.55;     // thickness under a flight
export const HEAD = 2.25;     // headroom kept above a walking surface
export const lvY = (l) => l * STOREY;
export const lvId = (l) => 'stair_well.' + (l ? l : 'G');
export const lvOf = (id) => { const s = String(id).split('.')[1]; return s === 'G' ? 0 : parseInt(s, 10); };

// ------------------------------------------------------------------ keep-out volumes
export const RAIL = [[0, 3, -6], [0, 18, 0], [3, 42, -3], [0, 95, 10], [0, 96, 24]];
export const RISE = [-8, -8];   // gameplay cinematic column

function catmull(P, n) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let j = 0; j < n; j++) { const u = j / n; out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u))); }
  }
  out.push(P[P.length - 1]);
  return out;
}
// channel samples [x, y, z, r]
export const CHANNEL = (() => {
  const out = [];
  const add = (P, r) => {
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / 1.5));
      for (let k = 0; k < n; k++) { const t = k / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r]); }
    }
  };
  add([[0, 0, -6], ...RAIL], 2.3);
  add(catmull([[0, 3, -6], [0, 18, 0], [3, 42, -3], [0, 95, 10], [0, 95, 30]], 12), 1.9);
  add(catmull([[0, 3, -6], [0, 18, 0], [3, 42, -3], [0, 95, 10]], 12), 1.9);
  // the approach to the exit window opens up
  for (let z = 4; z <= 16; z += 1.5) out.push([0, 95, z, 3.2]);
  for (let y = 0; y <= 34; y += 1.5) out.push([RISE[0], y, RISE[1], 1.6]);
  return out;
})();
// bucket by height
const CHB = [];
for (const c of CHANNEL) { const k = Math.floor(c[1] / 3); (CHB[k] ||= []).push(c); }

/** True when a vertical prism (convex poly, y0..y1) intrudes into a camera channel. */
export function hitsChannel(poly, y0, y1, pad = 0, bb = G.bounds(poly)) {
  const k0 = Math.max(0, Math.floor((y0 - 1.5) / 3)), k1 = Math.floor((y1 + 1.5) / 3);
  for (let k = k0; k <= k1; k++) {
    const L = CHB[k]; if (!L) continue;
    for (const c of L) {
      if (c[1] < y0 - 1.5 || c[1] > y1 + 1.5) continue;
      const r = c[3] + pad;
      if (c[0] < bb[0] - r || c[0] > bb[2] + r || c[2] < bb[1] - r || c[2] > bb[3] + r) continue;
      if (G.sdf(poly, c[0], c[2]) < r) return true;
    }
  }
  return false;
}
export function channelDist(x, y, z) {
  let best = 1e9;
  for (const c of CHANNEL) { const dy = Math.max(0, Math.abs(c[1] - y) - 1.5); const d = Math.hypot(x - c[0], dy, z - c[2]) - c[3]; if (d < best) best = d; }
  return best;
}

// ------------------------------------------------------------------ shapes
/**
 * Build the centreline of a flight in its own frame (foot at origin, heading +Z, rising).
 * spec.k: 's' straight {run}; 'a' arc {r, turn, t0, t1} (turn > 0 bends toward +X); 'm' straight with mid landing {run, land}
 * Returns { w, hw, rise, len, pts:[[x,y,z,s]], at(s)->[x,y,z,dx,dz] }
 */
export function makeShape(spec) {
  const { w, rise } = spec, hw = w / 2;
  const parts = []; // {len, kind, ...}
  let x = 0, z = 0, h = 0; // heading angle from +Z toward +X
  const line = (len, flat = false) => { if (len <= 1e-6) return; parts.push({ k: 'l', len, x, z, h, flat }); x += Math.sin(h) * len; z += Math.cos(h) * len; };
  const arc = (r, turn) => { const sg = Math.sign(turn), len = Math.abs(turn) * r; const cx = x + Math.cos(h) * r * sg, cz = z - Math.sin(h) * r * sg; parts.push({ k: 'a', len, x, z, h, r, sg, cx, cz }); h += turn; x = cx - Math.cos(h) * r * sg; z = cz + Math.sin(h) * r * sg; };
  if (spec.lead) line(spec.lead, true);
  if (spec.k === 's') line(spec.run);
  else if (spec.k === 'm') { line(spec.run / 2); line(spec.land, true); line(spec.run / 2); }
  else if (spec.k === 'a') { line(spec.t0 || 0); arc(spec.r, spec.turn); line(spec.t1 || 0); }
  else if (spec.k === 'p') for (const q of spec.parts) { if (q[0] === 'l') line(q[1]); else if (q[0] === 'f') line(q[1], true); else if (q[0] === 'F') { arc(q[1], q[2]); parts[parts.length - 1].flat = true; } else arc(q[1], q[2]); }
  if (spec.tail) line(spec.tail, true);
  let len = 0, climb = 0;
  for (const p of parts) { p.s0 = len; len += p.len; if (!p.flat) climb += p.len; }
  let y = 0;
  for (const p of parts) { p.y0 = y; p.dy = p.flat ? 0 : (rise * p.len) / climb; y += p.dy; }
  const at = (s) => {
    let p = parts[parts.length - 1];
    for (const q of parts) if (s <= q.s0 + q.len) { p = q; break; }
    const u = s - p.s0, t = Math.min(1, Math.max(0, u / p.len)), yy = p.y0 + p.dy * t;
    if (p.k === 'l') { const dx = Math.sin(p.h), dz = Math.cos(p.h); return [p.x + dx * u, yy, p.z + dz * u, dx, dz]; }
    const hh = p.h + (p.sg * u) / p.r;
    return [p.cx - Math.cos(hh) * p.r * p.sg, yy, p.cz + Math.sin(hh) * p.r * p.sg, Math.sin(hh), Math.cos(hh)];
  };
  // stations: breakpoints plus subdivisions on arcs
  const stations = (step = 1.2, straightStep = Infinity) => {
    const S = [0];
    for (const p of parts) { const n = Math.max(1, Math.ceil(p.len / (p.k === 'a' ? step : straightStep) - 1e-6)); for (let i = 1; i <= n; i++) S.push(p.s0 + (p.len * i) / n); }
    return S;
  };
  const e = at(len);
  /** Arc length and lateral offset of local point, or null when off the flight. */
  const locate = (px, pz, pad = 0, ext = 0) => {
    const W = hw + pad;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], e0 = i === 0 ? ext : 0.02, e1 = i === parts.length - 1 ? ext : 0.02;
      let u, off;
      if (p.k === 'l') {
        const dx = Math.sin(p.h), dz = Math.cos(p.h), rx = px - p.x, rz = pz - p.z;
        u = rx * dx + rz * dz; off = rx * dz - rz * dx;
      } else {
        const rx = px - p.cx, rz = pz - p.cz, d = Math.hypot(rx, rz);
        off = (p.r - d) * p.sg;
        if (Math.abs(off) > W) continue;
        // heading at this point
        const hh = Math.atan2(rz * p.sg, -rx * p.sg);
        let a = (hh - p.h) * p.sg; a = Math.atan2(Math.sin(a), Math.cos(a));
        if (a < -0.5 && p.len / p.r > 3) a += Math.PI * 2;
        u = a * p.r;
      }
      if (Math.abs(off) > W || u < -e0 || u > p.len + e1) continue;
      const t = Math.min(1, Math.max(0, u / p.len));
      return { s: p.s0 + u, off, y: p.y0 + p.dy * t };
    }
    return null;
  };
  return { spec, w, hw, rise, len, climb, parts, at, stations, locate, end: [e[0], e[1], e[2]], endH: Math.atan2(e[3], e[4]), curved: parts.some((p) => p.k === 'a') };
}

/** Arc (or straight) through two points with signed sagitta (positive bulges to the left of a->b, i.e. local -X). Returns {sp, x, z, yaw}. */
export function through(a, b, sag, w, rise, extra = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], c = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
  if (Math.abs(sag) < 0.05) return { sp: { k: 's', w, rise, run: +c.toFixed(3), ...extra }, x: a[0], z: a[1], yaw };
  const h = Math.abs(sag), r = (c * c / 4 + h * h) / (2 * h), turn = 4 * Math.atan(h / (c / 2)), sg = Math.sign(sag);
  // turn>0 bends toward +X, so the path bulges toward -X and starts rotated by -turn/2
  return { sp: { k: 'a', w, rise, r: +r.toFixed(3), turn: +(sg * turn).toFixed(4), ...extra }, x: a[0], z: a[1], yaw: yaw - (sg * turn) / 2 };
}

// ------------------------------------------------------------------ poses
export const xf = (P, x, z) => { const c = Math.cos(P.yaw), s = Math.sin(P.yaw); return [P.x + x * c + z * s, P.z - x * s + z * c]; };
export const xf3 = (P, q) => { const c = Math.cos(P.yaw), s = Math.sin(P.yaw); return [P.x + q[0] * c + q[2] * s, P.y + q[1], P.z - q[0] * s + q[2] * c]; };
export const inv = (P, x, z) => { const c = Math.cos(P.yaw), s = Math.sin(P.yaw), dx = x - P.x, dz = z - P.z; return [dx * c - dz * s, dx * s + dz * c]; };
/** Sample of a placed flight: [x,y,z,dx,dz]. */
export function sample(sh, P, s) { const q = sh.at(s), c = Math.cos(P.yaw), sn = Math.sin(P.yaw); return [P.x + q[0] * c + q[2] * sn, P.y + q[1], P.z - q[0] * sn + q[2] * c, q[3] * c + q[4] * sn, -q[3] * sn + q[4] * c]; }

/** Quad covering [s0,s1] of a placed flight. */
export function sliceQuad(sh, P, s0, s1, pad = 0) {
  const a = sample(sh, P, s0), b = sample(sh, P, s1), hw = sh.hw + pad;
  return G.ccw([[a[0] - a[4] * hw, a[2] + a[3] * hw], [b[0] - b[4] * hw, b[2] + b[3] * hw], [b[0] + b[4] * hw, b[2] - b[3] * hw], [a[0] + a[4] * hw, a[2] - a[3] * hw]]);
}

/** Occupancy slices of a placed flight. */
export function slices(sh, P, o = {}) {
  const S = sh.stations(o.step || 1.4, o.step || 1.4), out = [];
  const below = o.below ?? SLAB, above = o.above ?? HEAD;
  for (let i = 0; i < S.length - 1; i++) {
    const a = sh.at(S[i])[1] + P.y, b = sh.at(S[i + 1])[1] + P.y;
    const poly = sliceQuad(sh, P, S[i], S[i + 1], o.pad || 0);
    out.push({ poly, bb: G.bounds(poly), y0: Math.min(a, b) - below, y1: Math.max(a, b) + above, ya: a, yb: b, s0: S[i], s1: S[i + 1] });
  }
  return out;
}
export function flatSlice(poly, y, below = 0.8, above = HEAD) { return { poly, bb: G.bounds(poly), y0: y - below, y1: y + above, ya: y, yb: y, flat: true }; }

export function overlap(A, B) {
  if (A.y1 <= B.y0 || B.y1 <= A.y0) return false;
  if (A.bb[0] >= B.bb[2] || B.bb[0] >= A.bb[2] || A.bb[1] >= B.bb[3] || B.bb[1] >= A.bb[3]) return false;
  return sat(A.poly, B.poly) && sat(B.poly, A.poly);
}
function sat(P, Q) {
  for (let i = 0, n = P.length; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], nx = b[1] - a[1], nz = a[0] - b[0];
    let out = true;
    for (let j = 0; j < Q.length; j++) if ((Q[j][0] - a[0]) * nx + (Q[j][1] - a[1]) * nz < -1e-6) { out = false; break; }
    if (out) return false;
  }
  return true;
}
export const group = (sl, tag) => {
  const g = { sl, tag, bb: [1e9, 1e9, -1e9, -1e9], y0: 1e9, y1: -1e9 };
  for (const s of sl) { g.bb[0] = Math.min(g.bb[0], s.bb[0]); g.bb[1] = Math.min(g.bb[1], s.bb[1]); g.bb[2] = Math.max(g.bb[2], s.bb[2]); g.bb[3] = Math.max(g.bb[3], s.bb[3]); g.y0 = Math.min(g.y0, s.y0); g.y1 = Math.max(g.y1, s.y1); }
  return g;
};
export function clash(A, B) {
  if (A.y1 <= B.y0 || B.y1 <= A.y0 || A.bb[0] >= B.bb[2] || B.bb[0] >= A.bb[2] || A.bb[1] >= B.bb[3] || B.bb[1] >= A.bb[3]) return false;
  for (const a of A.sl) { if (a.y1 <= B.y0 || B.y1 <= a.y0) continue; for (const b of B.sl) if (overlap(a, b)) return true; }
  return false;
}
export const inVoid = (poly, lim = E) => poly.every((p) => Math.abs(p[0]) <= lim + 1e-6 && Math.abs(p[1]) <= lim + 1e-6);

// ------------------------------------------------------------------ docks
export function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 1e-9) up.pop(); up.push(p); }
  lo.pop(); up.pop();
  return lo.concat(up);
}
export function clipSq(poly, lim) {
  let p = poly;
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!p) return null; p = G.clipHalf(p, nx, nz, lim); }
  return p;
}
/** Distance along d from p to the square boundary lim. */
export function toSq(p, d, lim = E) {
  let t = Infinity;
  if (d[0] > 1e-6) t = Math.min(t, (lim - p[0]) / d[0]); else if (d[0] < -1e-6) t = Math.min(t, (-lim - p[0]) / d[0]);
  if (d[1] > 1e-6) t = Math.min(t, (lim - p[1]) / d[1]); else if (d[1] < -1e-6) t = Math.min(t, (-lim - p[1]) / d[1]);
  return Math.max(0, t);
}
const AXES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Mouth of a placed flight: end 0 foot, 1 head. o points away from the flight. */
export function mouth(sh, P, end) {
  const q = sample(sh, P, end ? sh.len : 0), sg = end ? 1 : -1;
  return { p: [q[0], q[2]], y: q[1], o: [q[3] * sg, q[4] * sg], hw: sh.hw };
}

/**
 * Candidate docks joining a mouth to the gallery ring.
 * Each: { poly, path:[[x,z]..] from mouth to ring, len, area, mode }
 */
export function dockOptions(M, maxLen = 7, maxAx = maxLen) {
  const { p, o, hw } = M, s = [o[1], -o[0]];
  const out = [];
  const add = (x, k, d = o) => [x[0] + d[0] * k, x[1] + d[1] * k];
  const quad = (ap, w = hw) => [add(p, -w, s), add(p, w, s), add(add(p, w, s), ap), add(add(p, -w, s), ap)];
  const c0 = add(p, -hw, s), c1 = add(p, hw, s);
  const onRing = (q) => [Math.max(-RING, Math.min(RING, q[0])), Math.max(-RING, Math.min(RING, q[1]))];
  const LIM = E + 0.8;
  const inner = (poly) => { const q = clipSq(poly, E); return q ? G.area(q) : 0; };
  // axial tongue
  {
    const t = toSq(p, o);
    const ax = Math.max(Math.abs(o[0]), Math.abs(o[1]));
    if (t <= maxAx && ax > 0.69) {
      const far = Math.max(toSq(c0, o, LIM), toSq(c1, o, LIM), 0.8) + 0.2;
      const poly = clipSq(G.ccw(quad(far)), LIM);
      if (poly) {
        const tr = toSq(p, o, RING);
        out.push({ poly, pieces: [poly], path: [p, add(p, Math.max(0.5, Math.min(t, 1.0))), onRing(add(p, tr))], len: t, area: inner(poly) * 0.85, mode: 'a', d: o });
      }
    }
  }
  for (const d of AXES) {
    const dt = d[0] * o[0] + d[1] * o[1];
    if (dt < -0.05 || dt > 0.995) continue;
    const ap = dt > 0.6 ? 1.6 : 2.5;
    const c = add(p, Math.max(ap / 2, 1.0));
    const t = toSq(c, d);
    if (t > maxLen) continue;
    const Q = quad(ap);
    if (Q.some((q) => Math.abs(q[0]) > E + 1.0 || Math.abs(q[1]) > E + 1.0)) continue;
    const far = Math.max(...Q.map((q) => toSq(q, d, LIM))) + 0.1;
    let poly = hull([...Q, ...Q.map((q) => add(q, far, d))]);
    poly = G.clipHalf(poly, -o[0], -o[1], -(o[0] * p[0] + o[1] * p[1]));
    poly = poly && clipSq(poly, LIM);
    if (!poly) continue;
    // the walking line must stay well inside
    const tr = toSq(c, d, RING), e = onRing(add(c, tr, d));
    if (Math.abs(dt) > 0.01) { const m = add(c, Math.min(t, 1.2) * 0.8, d); if (Math.max(Math.abs(m[0]), Math.abs(m[1])) < E - 0.3 && G.sdf(poly, m[0], m[1]) > -0.8) continue; }
    out.push({ poly, pieces: [poly], path: [p, c, e], len: t + ap / 2, area: inner(poly) * (Math.abs(dt) < 0.01 ? 1 : 1.5), mode: 'x', d });
  }
  out.sort((a, b) => a.area - b.area);
  return out;
}

/** Round turntable dock for a pivoting flight. mouths: the mouths of every pose. */
export function pivotDock(c, R, mouths, maxLen = 8) {
  const out = [];
  const disc = G.circlePoly(c[0], c[1], R, 20);
  for (const d of AXES) {
    if (mouths.some((M) => M.o[0] * d[0] + M.o[1] * d[1] < -0.3)) continue;
    const t = toSq(c, d); if (t > maxLen) continue;
    const s = [d[1], -d[0]], w = 1.4;
    const far = toSq(c, d, E + 0.6) + 0.1;
    const neck = G.ccw([[c[0] - s[0] * w, c[1] - s[1] * w], [c[0] + s[0] * w, c[1] + s[1] * w], [c[0] + s[0] * w + d[0] * far, c[1] + s[1] * w + d[1] * far], [c[0] - s[0] * w + d[0] * far, c[1] - s[1] * w + d[1] * far]]);
    const tr = toSq(c, d, RING);
    out.push({ poly: disc, pieces: [clipSq(disc, E + 0.6), neck], path: [c, [c[0] + d[0] * tr, c[1] + d[1] * tr]], len: t, area: Math.PI * R * R + t * 2.8, mode: 'p', d, c, R });
  }
  out.sort((a, b) => a.area - b.area);
  return out;
}

// ------------------------------------------------------------------ ring coordinate
export const SIDE = 2 * RING, PERIM = 8 * RING;
/** Perimeter coordinate of a point on the ring: 0 at the NW corner, running east along the north side. */
export function ringT(p) {
  const [x, z] = p;
  if (Math.abs(z) >= Math.abs(x) - 1e-6) return z < 0 ? x + RING : 2 * SIDE + (RING - x);
  return x > 0 ? SIDE + (z + RING) : 3 * SIDE + (RING - z);
}
export function ringP(t, r = RING) {
  t = ((t % PERIM) + PERIM) % PERIM;
  const k = Math.min(3, Math.floor(t / SIDE)), u = ((t - k * SIDE) / SIDE) * 2 - 1;
  let x = u * r, z = -r;
  for (let i = 0; i < k; i++) [x, z] = [-z, x];
  return [x, z];
}

// ------------------------------------------------------------------ motion
export const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * t * (t * (t * 6 - 15) + 10); };
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/**
 * Motion between two poses. m = { kind:'pivot'|'swing'|'rise', pivot:[lx,lz] (local anchor), lift, dyaw }
 * Returns pose at travel fraction u (0..1, already eased).
 */
export function prepMotion(m, A, B) {
  const an = m.anchor || [0, 0];
  const a = xf(A, an[0], an[1]), b = xf(B, an[0], an[1]);
  const dyaw = m.dyaw ?? wrap(B.yaw - A.yaw);
  return { ...m, A, B, an, a, b, dyaw, dy: B.y - A.y };
}
export function motionPose(M, u, out = {}) {
  const yaw = M.A.yaw + M.dyaw * u + (M.twist ? M.twist * Math.sin(Math.PI * u) : 0);
  let x = M.a[0] + (M.b[0] - M.a[0]) * u, z = M.a[1] + (M.b[1] - M.a[1]) * u;
  if (M.bow) { const k = Math.sin(Math.PI * u); x += M.bow[0] * k; z += M.bow[1] * k; }
  const c = Math.cos(yaw), s = Math.sin(yaw), [lx, lz] = M.an;
  out.x = x - (lx * c + lz * s); out.z = z - (-lx * s + lz * c);
  out.y = M.A.y + M.dy * u + (M.lift ? M.lift * Math.sin(Math.PI * u) : 0);
  out.yaw = yaw;
  return out;
}
