// Composition of each courtyard.
import { TAU, lerp, frame2, yawTo, area2, clipHalf, polyD, shapeD } from './util.js';
import * as PV from './paving.js';
import { G } from './green.js';

const T = PV.TONES;
const rect = (x, z, hx, hz, yaw = 0) => { const F = frame2(x, z, yaw); return [F.w(-hx, -hz), F.w(hx, -hz), F.w(hx, hz), F.w(-hx, hz)]; };
const chamfer = (P, c) => { const out = []; P.forEach((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(c, la / 3, lb / 3); out.push([p[0] + ((a[0] - p[0]) / la) * k, p[1] + ((a[1] - p[1]) / la) * k], [p[0] + ((b[0] - p[0]) / lb) * k, p[1] + ((b[1] - p[1]) / lb) * k]); }); return out; };
const centroid = (P) => { let x = 0, z = 0; for (const p of P) { x += p[0] / P.length; z += p[1] / P.length; } return [x, z]; };
const BOUNDS = new WeakMap();
function inAny(list, x, z, m = 0) {
  for (const P of list) {
    let b = BOUNDS.get(P);
    if (!b) { b = [1e9, 1e9, -1e9, -1e9]; for (const p of P) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } BOUNDS.set(P, b); }
    if (x < b[0] - m || z < b[1] - m || x > b[2] + m || z > b[3] + m) continue;
    if (polyD(x, z, P) < m) return true;
  }
  return false;
}
const near = (f, x, z, r) => !!f && Math.hypot(x - f.x, z - f.z) < r;
/** Valid inset or null. */
function shrink(P, d) {
  // robust convex inset by successive half-plane clipping
  let R = P.slice();
  for (const e of edges(P)) { R = clipHalf(R, e.nx, e.nz, e.nx * e.a[0] + e.nz * e.a[1] - d); if (R.length < 3) return null; }
  R = R.filter((p, i) => { const q = R[(i + 1) % R.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.15; });
  return R.length >= 3 && Math.abs(area2(R)) > 1 ? R : null;
}
/** Corners of a panel, thinned so that no two are closer than `sep`. */
function corners(P, sep = 2.5) { const out = []; for (const p of P) if (!out.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < sep)) out.push(p); return out; }
/** Merge nearly collinear vertices. */
function tidy(P) {
  // drop the least significant vertex one at a time so the outline stays convex
  const Q = P.slice();
  while (Q.length > 3) {
    let best = 0.4, bi = -1;
    for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], p = Q[i], b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; if (d < best) { best = d; bi = i; } }
    if (bi < 0) break;
    Q.splice(bi, 1);
  }
  return Q;
}
/** Edges of a polygon with outward normals. */
function edges(P) {
  const c = centroid(P);
  return P.map((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (nx * (m[0] - c[0]) + nz * (m[1] - c[1]) < 0) { nx = -nx; nz = -nz; } return { a, b, l, m, nx, nz, i }; });
}

/** Walks from the medallion to every door. */
function spokes(K, g, r0, w, o = {}) { for (const s of K.spokes) if (s.len > r0 + 1) PV.walk(K, g, K.polar(s.a, r0), [s.x, s.z], w, o); }
/** Pairs of props flanking each spoke. */
function flank(D, name, dist, off, o = {}) {
  const K = D.K;
  for (const s of K.spokes) {
    const d = typeof dist === 'function' ? dist(s) : dist; if (d == null || d > s.len - 3) continue;
    for (const k of o.one ? [o.one] : [-1, 1]) {
      const x = K.cx + s.dx * d + s.dz * k * off, z = K.cz + s.dz * d - s.dx * k * off;
      const yaw = o.yaw === 'in' ? yawTo(-s.dz * k, s.dx * k) : o.yaw ?? s.a + Math.PI;
      if (name === 'post' || name === 'brazier') D.light(x, z, name, { search: 1.5, lit: k > 0 || o.both || !!o.one, ...o });
      else D.put(name, x, z, yaw, { search: 1.5, quiet: true, lit: k > 0 || o.both || !!o.one, ...o });
    }
  }
}
function view(K, name, pos, target, fov = 62) {
  // nudge the eye out of anything solid and away from tall props crowding the foreground
  let [x, y, z] = pos;
  const tall = K.taken.filter((t) => t.h > 1.4 && t.h < 6 && t.r < 3);
  const bad = (px, pz) => K.wallD(px, pz) < 1.2 || K.taken.some((t) => t.h > 1.0 && shapeD(t, px, pz) < 1.2 && !(t.h > 5 && PV.inCloister(K, px, pz)));
  const crowd = (px, pz) => {
    let dx = target[0] - px, dz = target[2] - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let s = 0;
    for (const t of tall) { const ex = t.x - px, ez = t.z - pz, f = ex * dx + ez * dz; if (f < -1 || f > 9) continue; const side = Math.abs(ex * dz - ez * dx) - t.r; if (side < 0.8 + f * 0.55) s += (9 - f) * (side < 0.5 + f * 0.25 ? 2 : 1); }
    return s;
  };
  let bs = bad(x, z) ? 1e9 : crowd(x, z), bx = x, bz = z;
  if (bs > 0) for (let r = 0.75; r < 7; r += 0.75) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (bad(px, pz)) continue; const s = crowd(px, pz) + r * 0.8; if (s < bs) { bs = s; bx = px; bz = pz; } }
  x = bx; z = bz;
  K.C.views[name] = { position: [+x.toFixed(2), +(K.y + y).toFixed(2), +z.toFixed(2)], target: [+target[0].toFixed(2), +(K.y + target[1]).toFixed(2), +target[2].toFixed(2)], fov };
}

/** Grow a set of non-overlapping garden panels from seed offsets. */
function panels(K, D, seeds, o, c = 1) {
  const out = [];
  for (const [dx, dz, extra] of seeds) {
    const oo = { ...o, ...extra };
    const p = D.roomy(...D.at(dx, dz), oo.range ?? 5, oo);
    if (!p || inAny(out, p[0], p[1], 3)) continue;
    let Q = D.panel(p[0], p[1], oo); if (!Q) continue;
    for (const q of out) { const a = centroid(q), m = centroid(Q), nx = a[0] - m[0], nz = a[1] - m[1], l = Math.hypot(nx, nz); Q = clipHalf(Q, nx / l, nz / l, ((nx * (a[0] + m[0])) / 2 + (nz * (a[1] + m[1])) / 2) / l - 1.4); if (Q.length < 3) break; }
    if (Q.length < 3 || out.some((q) => q.some((v) => polyD(v[0], v[1], Q) < 1) || Q.some((v) => polyD(v[0], v[1], q) < 1))) continue;
    Q = tidy(Q);
    if (Math.abs(area2(Q)) < (oo.min ?? 12)) continue;
    out.push(chamfer(Q, c));
  }
  return out;
}

/** Dress a garden panel in one of several manners. */
function garden(K, D, Q, kind, o = {}) {
  const c = centroid(Q), E = edges(Q), A = Math.abs(area2(Q));
  const front = E.filter((e) => e.l > 2.5).sort((p, q) => Math.hypot(p.m[0] - K.cx, p.m[1] - K.cz) - Math.hypot(q.m[0] - K.cx, q.m[1] - K.cz))[0];
  const inner = shrink(Q, 0.75), hedges = [];
  const on = (name, p, yaw = 'rand', oo = {}) => D.put(name, p[0], p[1], yaw, { force: true, free: true, check: true, y: 0.08, ...oo });
  if (inner && kind !== 'plain' && kind !== 'grove') {
    // hedge ring with an opening on the side facing the court
    const n = inner.length, IE = edges(inner);
    const gapE = front ? IE.filter((e) => e.l > 2.4).sort((p, q) => Math.hypot(p.m[0] - front.m[0], p.m[1] - front.m[1]) - Math.hypot(q.m[0] - front.m[0], q.m[1] - front.m[1]))[0] : null;
    const start = gapE ? (gapE.i + 1) % n : 0;
    let run = [];
    const flush = () => { if (run.length > 1) hedges.push(run); run = []; };
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n, a = inner[i], b = inner[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!run.length) run.push(a);
      if (gapE && i === gapE.i) { const f = 0.9 / l; run.push([lerp(a[0], b[0], 0.5 - f), lerp(a[1], b[1], 0.5 - f)]); flush(); run.push([lerp(a[0], b[0], 0.5 + f), lerp(a[1], b[1], 0.5 + f)]); }
      run.push(b);
    }
    flush();
  }
  const it = D.poly('lawn', Q, 0.1, { force: true, h: 0.14, w: 0.35, hedges, hh: o.hh ?? 0.55, hcol: o.hcol, mat: kind === 'gravel' ? 'gravel' : 'turf', kerb: o.kerb });
  const deep = shrink(Q, 1.7);
  if (kind === 'parterre') {
    on(o.centre || 'armillary', c, 'c');
    if (deep) corners(deep, 3.5).slice(0, 5).forEach((q) => on(o.corner || 'shrub', q, 'rand', { s: 0.9 }));
    // a ring of planting around the centrepiece and short drifts along the longer sides
    if (deep) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; on(i % 2 ? 'h_daisy' : 'h_lavender', [c[0] + Math.sin(a) * 1.5, c[1] + Math.cos(a) * 1.5], 'rand', { s: 1.4 }); }
    if (deep && A > 60) for (const e of edges(deep)) if (e.l > 5 && !(front && e.nx * front.nx + e.nz * front.nz > 0.8)) [0.4, 0.5, 0.6].forEach((f, i) => on(i === 1 ? 'h_rose' : 'h_lavender', [lerp(e.a[0], e.b[0], f), lerp(e.a[1], e.b[1], f)], 'rand', { s: i === 1 ? 1.2 : 1.6 }));
  } else if (kind === 'grove') {
    on(o.centre || 'tree', c, 'rand');
    if (deep) corners(deep, 4).forEach((q, i) => { if (i % 2 === 0) on(i % 4 ? 'h_fern' : 'bush', q, 'rand', { s: i % 4 ? 1.8 : 0.8 }); });
    if (front) { const p = [lerp(front.m[0], c[0], 0.45), lerp(front.m[1], c[1], 0.45)]; if (Math.hypot(p[0] - c[0], p[1] - c[1]) > 1.8) on('bench', p, yawTo(front.nx, front.nz)); }
  } else if (kind === 'border') {
    const mid = shrink(Q, 1.5) || deep;
    if (mid) { let k = 0; for (const e of edges(mid)) { const n = Math.floor(e.l / 1.5); for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; on((o.kinds || ['h_lavender', 'h_rose', 'h_foxglove', 'h_daisy'])[(e.i + (k++ % 2)) % (o.kinds || [0, 0, 0, 0]).length], [lerp(e.a[0], e.b[0], f), lerp(e.a[1], e.b[1], f)], 'rand', { s: 1.7 }); } } }
    if (o.centre) on(o.centre, c, 'c');
  } else if (kind === 'gravel') {
    on(o.centre || 'birdbath', c, 'c');
    if (deep) corners(deep, 4).forEach((q, i) => { if (i % 2) on(o.corner || 'lolly', q); });
  } else if (o.centre) on(o.centre, c, 'c');
  if (front && o.bench !== false && kind !== 'grove') {
    if (hedges.length && front.l > 6) for (const s of [-1, 1]) { const t = 2.3 / front.l * s; D.put('bench', front.m[0] + (front.b[0] - front.a[0]) * t + front.nx * 0.6, front.m[1] + (front.b[1] - front.a[1]) * t + front.nz * 0.6, yawTo(front.nx, front.nz), { search: 0.8, nav: 0.1, quiet: true }); }
    else if (!hedges.length) D.put('bench', front.m[0] + front.nx * 0.6, front.m[1] + front.nz * 0.6, yawTo(front.nx, front.nz), { search: 0.8, nav: 0.1, quiet: true });
  }
  return it;
}

export const LAYOUTS = {};

// ====================================================================== main courtyard
LAYOUTS.courtyard = {
  ext: 60, env: { r: 58 }, align: 'east_range', lights: 18, pal: ['decorated', 'trim_warm', 'lead', 'shaft'],
  pad: { keep: 4.5, gryffindor_tower: 4.5, headmaster_tower: 3, bell_tower: 2.8 },
  cloisters: [{ b: 'east_range', fake: true, w: 40, max: 70 }, { b: 'east_south_range', fake: true, w: 30 }, { b: 'east_north_range', fake: false, w: 20, min: 10 }, { b: '*', fake: false, min: 14 }], runs: 3,
  plan(K, D) {
    const f = D.feat('fountain', ...D.at(7, 21), 5.0, 6, { R: 3.9, yaw: 'c', search: 10, gap: 1.5, nav: 1.0 });
    K.hero = f;
    if (f) {
      // leave the approach from the court open
      D.around('settle', f.x, f.z, 7.5, 8, { ph: f.yaw + TAU / 16, gap: 0.5, nav: 0.6, skip: (i) => i === 0 || i === 7 });
      D.around('lamp', f.x, f.z, 7.3, 4, { ph: f.yaw + TAU / 8, gap: 0.3 }).forEach((i, k) => { if (k % 2) i.o = { ...i.o, lit: false }; });
    }
    // statue of a founder on a stepped plinth to the north-west
    const st = D.roomy(...D.at(-15, -13), 5);
    if (st) {
      const d = D.feat('roundDais', st[0], st[1], 3.6, 0.4, { r: 2.6, h: 0.5, sides: 8, search: 3 });
      if (d) {
        D.statue(d.x, d.z, 0, 'c', { force: true, free: true, y: 0.5, sh: 3.2 }); K.statueAt = d;
        D.around('urn2', d.x, d.z, 5.6, 4, { ph: d.yaw + Math.PI / 4, gap: 0.2 });
      }
    }
    const lawns = (K.lawns = panels(K, D, [[-17, 4], [-5, -25], [-8, 24], [-24, -14]], { wall: 2.5, nav: 1.6, gap: 2.4, core: 12, mx: 8, mz: 8, min: 24 }, 1.2));
    const kinds = [['parterre', { centre: 'armillary', corner: 'shrub' }], ['grove', { centre: 'tree' }], ['border', { centre: 'birdbath', hcol: G.yew }], ['parterre', { centre: 'lolly', corner: 'shrub2' }]];
    lawns.forEach((Q, i) => garden(K, D, Q, ...kinds[i % kinds.length]));
    flank(D, 'urn', 11.2, 3.1);
    flank(D, 'lamp', (s) => (s.len > 24 ? 19 : null), 2.9);
    // statues of the founders before the north walk
    const nc = K.cloisters.find((c) => c.B.id === 'east_north_range') || K.cloisters[2];
    if (nc) { const p = nc.F.P(lerp(nc.a, nc.b, 0.8), 0, nc.st.D + 4.0); D.statue(p[0], p[2], 3, yawTo(nc.F.n[0], nc.F.n[1]), { search: 3 }); }
    D.put('board', ...D.at(9, -10), 'c', { search: 4 });
    D.alongWalls(['planter', 'bench', 'fplanter'], 5, { sep: 9 });
    // planters before the keep, clear of its buttresses
    for (let k = 0; k < 6; k++) { const [x, z] = D.at(-24, -22 + k * 8); D.put(k % 2 ? 'settle' : 'fplanter', x, z, Math.PI / 2, { search: 2.5, quiet: true }); }
    for (const c of K.cloisters) for (const e of [0, 1]) if (!c.ends[e].join && !c.ends[e].abut) { const p = c.F.P(e ? c.b + 1.6 : c.a - 1.6, 0, c.st.D + 0.5); D.put('urn2', p[0], p[2], 'c', { search: 2, quiet: true }); }
    const fx = f ? f.x : K.cx + 7, fz = f ? f.z : K.cz + 20;
    view(K, 'cloister_court', [K.cx - 3, 2.3, K.cz + 5.5], [fx + 3, 3.8, fz + 1], 70);
    const ec = K.cloisters[0];
    if (ec) { const a = ec.F.P(ec.a + 3, 0, 2.3), b = ec.F.P(ec.a + 30, 0, 2.0); K.C.views.cloister_walk = { position: [+a[0].toFixed(2), K.y + 1.7, +a[2].toFixed(2)], target: [+b[0].toFixed(2), K.y + 2.6, +b[2].toFixed(2)], fov: 70 }; }
  },
  pave(K, g) {
    const lawns = K.lawns || [], skip = (x, z) => inAny(lawns, x, z, 0.3) || near(K.hero, x, z, 8.6) || near(K.statueAt, x, z, 5);
    PV.baseField(K, g, { mat: 'flags', moss: 0.25, tone: [0.97, 0.96, 0.95] });
    PV.perimeter(K, g, { d: 1.4 });
    PV.lattice(K, g, K.F, 9, 9, 0.9, [0.92, 0.92, 0.94], { mat: 'setts', ox: 4.5, oz: 4.5, m: 2.6, cm: 2.6, skip: (x, z) => skip(x, z) || Math.hypot(x - K.cx, z - K.cz) < 10.5 || K.routeD(x, z) < 2.2 });
    // central roundel
    PV.annulus(g, K.cx, K.cz, 5.2, 9.6, K.fy + 0.008, 'setts', [1.05, 1.03, 1.0]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; PV.course(g, [K.polar(a, 5.3), K.polar(a, 9.6)], K.fy + 0.008, -0.16, 0.16, i % 2 ? T.warm : T.pale, { lift: 0.01 }); }
    PV.ring(g, K.cx, K.cz, 7.3, 7.6, K.fy + 0.006, T.grey, { len: 1.4, lift: 0.016 });
    PV.ring(g, K.cx, K.cz, 9.6, 10.3, K.fy, T.pale, { len: 1.4, lift: 0.02 });
    spokes(K, g, 10.2, 3.6, { tone: T.pale, edgeTone: T.grey, edge: 0.4, cross: 4.5, across: true, dy: 0.012 });
    PV.medallion(K, g, 'compass', 5.2, K.cx, K.cz, 0);
    if (K.hero) PV.apron(K, g, K.hero.x, K.hero.z, 4.4, 8.6, { tones: [T.mid, T.warm, T.mid, T.cool] });
    if (K.statueAt) PV.apron(K, g, K.statueAt.x, K.statueAt.z, 3.0, 5, { mat: 'setts' });
    PV.wearPatches(K, g, 24, { avoid: 11, skip });
  },
};
export const H = { rect, chamfer, centroid, inAny, near, shrink, corners, tidy, edges, spokes, flank, view, panels, garden };
