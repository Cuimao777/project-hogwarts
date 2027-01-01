// Placement and emission of planned courtyard items.
import * as L from '../kitlib.js';
import { TAU, clamp, lerp, hash, circ, obb, shapeD, frame2, yawTo, ngon, inset, area2, clipHalf, polyD, segD } from './util.js';
import { PROPS, defProp } from './props.js';
import * as FT from './features.js';
import { useLight, seat } from './cloister.js';
import { inCloister, nearDoor } from './paving.js';

const TAG = 'castle.court';

function foot(P, x, z, yaw, s = 1) {
  if (P.r) return circ(x, z, P.r * s);
  const F = frame2(x, z, yaw), [cx, cz] = P.off ? F.w(P.off[0] * s, P.off[1] * s) : [x, z];
  return obb(cx, cz, P.s[0] * s, P.s[1] * s, yaw);
}

export class Dresser {
  constructor(K) { this.K = K; this.R = K.rng; K.miss = []; K.items = []; K.soft = []; }
  /** World position from an offset relative to the court centre. */
  at(dx, dz) { return [this.K.cx + dx, this.K.cz + dz]; }
  yawOf(yaw, x, z) {
    const K = this.K;
    if (typeof yaw === 'number') return yaw;
    if (yaw === 'out') return K.faceOut(x, z);
    if (yaw === 'away') return K.faceCentre(x, z) + Math.PI;
    if (yaw === 'axis') return K.F.yaw;
    if (yaw === 'axis2') return K.F.yaw + Math.PI / 2;
    if (yaw === 'rand') return hash(x, z, 1.7) * TAU;
    if (Array.isArray(yaw)) return yawTo(yaw[0] - x, yaw[1] - z);
    return K.faceCentre(x, z);
  }
  /** Place a prop near (x,z). */
  put(name, x, z, yaw = 'c', o = {}) {
    const K = this.K, P = PROPS[name], s = o.s || 1;
    let Y = 0, pos = null;
    const mk = (px, pz) => { Y = this.yawOf(yaw, px, pz) + (o.turn || 0); pos = [px, pz]; return foot(P, px, pz, Y, s); };
    let f;
    if (o.force) f = mk(x, z);
    else f = K.find(x, z, mk, P.h * s, { search: o.search ?? 5, gap: o.gap ?? (P.small ? 0.1 : 0.5), ...o });
    if (!f) { if (!o.quiet) K.miss.push(name); return null; }
    const it = { t: 'prop', name, x: pos[0], z: pos[1], yaw: Y, s, y: o.y || 0, o, f };
    if (!o.free) K.take(f, P.h * s, !P.small && !P.plant && !o.nores);
    K.items.push(it); return it;
  }
  /** Place several props in a loose cluster around a point. */
  cluster(names, x, z, spread = 1.6, o = {}) {
    const out = [];
    names.forEach((n, i) => {
      const a = this.R() * TAU, r = i ? spread * (0.6 + this.R() * 0.6) : 0;
      const it = this.put(n, x + Math.cos(a) * r, z + Math.sin(a) * r, o.yaw ?? 'rand', { gap: 0.15, search: 4, step: 0.5, ...o });
      if (it) out.push(it);
    });
    return out;
  }
  /** Row of props from a to b. */
  row(name, a, b, n, yaw, o = {}) { const out = []; for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; const it = this.put(Array.isArray(name) ? name[i % name.length] : name, lerp(a[0], b[0], t), lerp(a[1], b[1], t), yaw, { search: 1.5, step: 0.5, ...o }); if (it) out.push(it); } return out; }
  /** Props spaced around a circle, facing its centre. */
  around(name, cx, cz, r, n, o = {}) {
    const out = [];
    for (let i = 0; i < n; i++) { if (o.skip && o.skip(i)) continue; const a = (o.ph || 0) + (i / n) * TAU, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; const it = this.put(Array.isArray(name) ? name[i % name.length] : name, x, z, o.outward ? a : a + Math.PI, { search: 0, quiet: true, ...o }); if (it) out.push(it); }
    return out;
  }
  /** Props with their backs to the walls. */
  alongWalls(names, count, o = {}) {
    const K = this.K, cands = [];
    for (const w of K.walls(5)) {
      if (o.only && !o.only.includes(w.B.id)) continue;
      if (w.B.hero && !o.hero) continue;
      for (let u = w.u0 + 2; u < w.u1 - 2; u += 1.5) cands.push({ w, u, k: hash(u, w.F.uoff, o.seed || 1) });
    }
    cands.sort((a, b) => a.k - b.k);
    const out = [];
    for (const c of cands) {
      if (out.length >= count) break;
      const name = names[out.length % names.length], P = PROPS[name], d = (P.r || P.s[1]) + (c.w.s.pad) + (o.d ?? 0.5);
      const p = c.w.F.P(c.u, 0, d);
      if (out.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < (o.sep ?? 8))) continue;
      if (o.maxR && Math.hypot(p[0] - K.cx, p[2] - K.cz) > o.maxR) continue;
      if (K.window(p[0], p[2], 1, Math.max(P.h, 2.2), 2.5, !o.anyWin)) continue;
      const it = this.put(name, p[0], p[2], yawTo(c.w.F.n[0], c.w.F.n[1]), { search: 0, wall: 0.2, quiet: true, ...o });
      if (it) out.push(it);
    }
    return out;
  }
  /** Custom feature with a circular or box footprint. */
  feat(t, x, z, shape, h, o = {}) {
    const K = this.K; let Y = 0;
    const mk = (px, pz) => { Y = this.yawOf(o.yaw ?? 'c', px, pz); return typeof shape === 'number' ? circ(px, pz, shape) : obb(px, pz, shape[0], shape[1], Y); };
    const f = o.force ? mk(x, z) : K.find(x, z, mk, h, { search: 8, hero: true, gap: 0.8, ...o });
    if (!f) { K.miss.push(t); return null; }
    const it = { ...o, t, x: f.x, z: f.z, yaw: Y, f, F: frame2(f.x, f.z, Y) };
    K.take(f, h); K.items.push(it); return it;
  }
  /** Polygon feature (bed, pool, lawn). */
  poly(t, P, h, o = {}) {
    const K = this.K;
    if (!o.force) {
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
        for (let k = 0; k < n; k++) { const x = lerp(a[0], b[0], k / n), z = lerp(a[1], b[1], k / n); if (!this.free(x, z, o)) { K.miss.push(t); return null; } }
      }
    }
    const it = { ...o, t, P };
    K.items.push(it);
    if (t === 'lawn') K.soft.push(P);
    else this.occupyPoly(P, h);
    return it;
  }
  free(x, z, o = {}) {
    const K = this.K;
    if (!K.inside(x, z, o.edge ?? 0.8)) return false;
    if (Math.hypot(x - K.cx, z - K.cz) < (o.core ?? 5.3)) return false;
    if (K.navD(x, z) < (o.nav ?? 0.3) || K.takenD(x, z) < (o.gap ?? 0.3) || K.clearD(x, z) < (o.wall ?? 0.3)) return false;
    if (K.zones.length && !o.zone && K.zoneD(x, z) < 0.3) return false;
    if (nearDoor(K, x, z, 0.8)) return false;
    if (o.avoid && o.avoid(x, z)) return false;
    for (const c of K.cams) if (Math.hypot(c.x - x, c.z - z) < 3) return false;
    return true;
  }
  occupyPoly(P, h) {
    const K = this.K; let best = 0, ang = 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); } }
    const F = frame2(P[0][0], P[0][1], ang), Q = P.map((p) => F.l(p[0], p[1]));
    const xs = Q.map((q) => q[0]), zs = Q.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const fill = Math.abs(area2(P)) / ((x1 - x0) * (z1 - z0));
    if (fill > 0.85) { const c = F.w((x0 + x1) / 2, (z0 + z1) / 2); K.take(obb(c[0], c[1], (x1 - x0) / 2, (z1 - z0) / 2, ang), h); return; }
    const n = clamp(Math.ceil((z1 - z0) / 1.5), 2, 6);
    for (let k = 0; k < n; k++) {
      const zm = lerp(z0, z1, (k + 0.5) / n); let xa = 1e9, xb = -1e9;
      for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if ((a[1] > zm) !== (b[1] > zm)) { const x = a[0] + ((b[0] - a[0]) * (zm - a[1])) / (b[1] - a[1]); xa = Math.min(xa, x); xb = Math.max(xb, x); } }
      if (xb > xa) { const c = F.w((xa + xb) / 2, zm); K.take(obb(c[0], c[1], (xb - xa) / 2, (z1 - z0) / n / 2, ang), h); }
    }
  }
  /**
   * Largest-ish convex panel grown inside the free space around a seed point.
   * Starts from a big polygon and clips it back along sampled directions.
   */
  panel(x, z, o = {}) {
    const K = this.K, max = o.max ?? 12, yaw = o.yaw ?? K.F.yaw;
    if (!this.free(x, z, o)) return null;
    // march rays to find the free extent, then clip a starting quad by tangent planes
    const F = frame2(x, z, yaw), mx = o.mx ?? max, mz = o.mz ?? max;
    let P = [F.w(-mx, -mz), F.w(mx, -mz), F.w(mx, mz), F.w(-mx, mz)];
    const N = 36, hits = [], reach = Math.hypot(mx, mz);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, dx = Math.cos(a), dz = Math.sin(a);
      const lx = Math.abs(dx * F.c - dz * F.s), lz = Math.abs(dx * F.s + dz * F.c), lim = Math.min(reach, mx / Math.max(lx, 1e-3), mz / Math.max(lz, 1e-3));
      for (let r = 0.6; r < lim + 0.3; r += 0.6) if (!this.free(x + dx * r, z + dz * r, o)) { if (this.free(x + dx * (r - 0.3), z + dz * (r - 0.3), o) === false) r -= 0.3; hits.push({ r, dx, dz }); break; }
    }
    hits.sort((a, b) => a.r - b.r);
    for (const h of hits) {
      const px = x + h.dx * h.r, pz = z + h.dz * h.r;
      if (polyD(px, pz, P) > -0.05) continue;
      // clip normal from the local gradient of the blocking field
      const [nx, nz] = this.grad(px, pz, h.dx, h.dz, o);
      const d = nx * px + nz * pz - 0.25;
      if (nx * x + nz * z > d - 0.5) { P = clipHalf(P, h.dx, h.dz, h.dx * px + h.dz * pz - 0.25); } else P = clipHalf(P, nx, nz, d);
      if (P.length < 3) return null;
    }
    // drop slivers
    P = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.3; });
    if (P.length < 3 || Math.abs(area2(P)) < (o.min ?? 8)) return null;
    return P;
  }
  grad(x, z, dx, dz, o) {
    const K = this.K;
    const f = (px, pz) => Math.min(K.clearD(px, pz) - (o.wall ?? 0.3), K.navD(px, pz) - (o.nav ?? 0.3), K.takenD(px, pz) - (o.gap ?? 0.3), Math.hypot(px - K.cx, pz - K.cz) - (o.core ?? 5.3), K.sample(K.fld, px, pz) - (o.edge ?? 0.8), K.zones.length && !o.zone ? K.zoneD(px, pz) - 0.3 : 1e9, ...K.cams.map((c) => Math.hypot(c.x - px, c.z - pz) - 3));
    if (f(x, z) > 0.3) return [dx, dz];
    const e = 0.3, gx = f(x + e, z) - f(x - e, z), gz = f(x, z + e) - f(x, z - e), l = Math.hypot(gx, gz);
    if (l < 1e-4) return [dx, dz];
    const nx = -gx / l, nz = -gz / l;
    return nx * dx + nz * dz < 0.2 ? [dx, dz] : [nx, nz];
  }
  /** Find the roomiest free spot near (x,z). */
  roomy(x, z, range = 6, o = {}) {
    const K = this.K; let best = null, bs = -1;
    for (let i = -range; i <= range; i += 1) for (let j = -range; j <= range; j += 1) {
      const px = x + i, pz = z + j; if (!this.free(px, pz, o)) continue;
      const s = Math.min(K.clearD(px, pz), K.navD(px, pz), K.takenD(px, pz), Math.hypot(px - K.cx, pz - K.cz) - 5, K.sample(K.fld, px, pz), 12) - Math.hypot(i, j) * 0.15;
      if (s > bs) { bs = s; best = [px, pz]; }
    }
    return best;
  }
  custom(fn, data = {}) { const it = { t: 'fn', fn, ...data }; this.K.items.push(it); return it; }
  light(x, z, kind = 'post', o = {}) {
    if (kind === 'post' || kind === 'brazier') {
      const K = this.K, r = kind === 'post' ? 0.3 : 0.6, f = o.force ? circ(x, z, r) : K.find(x, z, (a, b) => circ(a, b, r), kind === 'post' ? 3.6 : 2, { search: 4, ...o });
      if (!f) { K.miss.push(kind); return null; }
      K.take(f, 3); const it = { t: kind, x: f.x, z: f.z, o, f, y: o.y || 0 }; K.items.push(it); return it;
    }
    return this.put(kind, x, z, o.yaw ?? 'c', { search: 4, ...o });
  }
  statue(x, z, v, yaw = 'c', o = {}) { return this.put('plinth', x, z, yaw, { statue: v, ...o }); }
}

// ---------------------------------------------------------------- emission
export function emitItems(K) {
  const C = K.C, g = C.g;
  for (const it of K.items) {
    if (it.dead) continue;
    g.reset();
    switch (it.t) {
      case 'prop': emitProp(K, it); break;
      case 'post': L.postAt(C, it.x, K.fy + it.y, it.z, { light: it.o.lit !== false && useLight(K) }); break;
      case 'brazier': L.brazierAt(C, it.x, K.fy + it.y, it.z, { s: it.o.s || 1, light: it.o.lit !== false && useLight(K), i: 24, r: 15 }); break;
      case 'fountain': FT.fountain(K, it); break;
      case 'well': FT.well(K, it); break;
      case 'sundial': FT.sundial(K, it); break;
      case 'cross': FT.cross(K, it); break;
      case 'dais': FT.dais(K, it); break;
      case 'roundDais': FT.roundDais(K, it); break;
      case 'shelter': FT.shelter(K, { ...it, x: it.F.w(0, -it.d / 2)[0], z: it.F.w(0, -it.d / 2)[1] }); break;
      case 'bed': FT.bed(K, it.P, it); break;
      case 'lawn': FT.lawn(K, it.P, it); break;
      case 'pool': FT.pool(K, it.P, it); break;
      case 'wall': FT.lowWall(K, it.P, it); break;
      case 'fn': it.fn(K, g, it); g.resetM(); g.tan = 0; break;
    }
  }
  g.reset();
}

function emitProp(K, it) {
  const C = K.C; if (!C.rec) return;
  const g = C.g, P = PROPS[it.name], o = it.o, s = it.s, y = K.fy + it.y;
  const v = 0.92 + hash(it.x, it.z, 2) * 0.14;
  g.at(it.x, y, it.z, it.yaw);
  C.put(defProp(C, it.name), 0, 0, 0, { s, tint: o.tint || [v, v, v], group: P.light ? 'castle:lamps' : undefined, pal: o.pal });
  if (o.extra) o.extra(C, g, it);
  if (!P.nocol) {
    const h = (P.col ?? P.h) * s;
    if (P.r) C.pillar(0, -0.3, 0, (P.cr ?? P.r * 0.9) * s, h + 0.3, TAG);
    else { const [ox, oz] = P.off || [0, 0]; C.solid((ox - P.s[0]) * s, -0.3, (oz - P.s[1]) * s, (ox + P.s[0]) * s, h, (oz + P.s[1]) * s, TAG); }
  }
  if (P.seats) for (const [x, z, yaw] of P.seats) seat(K, x * s, 0, z * s, yaw || 0);
  if (P.light) L.lamp(C, P.light[0], P.light[1], P.light[2], { light: o.lit !== false && useLight(K), i: 16, r: 13 });
  switch (it.name) {
    case 'plinth':
      if (o.beast !== undefined) L.beastAt(C, 0, 1.5, 0, 2.0, o.beast);
      else if (L.hasSculpt()) L.statueAt(C, 0, 1.5, 0, o.sh || 2.6, o.statue);
      else C.put('sfinial', 0, 1.5, 0, { s: 1.6 });
      L.perch(C, 0, 1.5 + (o.sh || 2.6), 0);
      break;
    case 'bowl': L.brazierAt(C, 0, 0.3, 0, { s: 1.15, col: false, light: o.lit !== false && useLight(K), i: 26, r: 16 }); break;
    case 'standard': C.addBanner(0, 4.62, 0.14, 1.15, 2.6, o.house ?? 4); break;
    case 'cauldron': C.addFire(0, 0.1, 0, 0.45); C.addSmoke(0, 1.3, 0, 0.25); L.lamp(C, 0, 0.8, 0.6, { light: o.lit !== false && useLight(K), i: 10, r: 8, color: [1, 0.5, 0.2], glow: 0.6 }); break;
    case 'birdbath': case 'armillary': case 'tree': case 'tree2': case 'standard': L.perch(C, 0, P.h + 0.05, 0); break;
    case 'trough': C.anchor(`trough_${K.id}_${(K.nT = (K.nT || 0) + 1)}`, 0, 0, 0, ['trough', 'water'], {}); break;
    case 'planter': case 'fplanter': case 'urn': case 'urn2': case 'urn3': C.anchor(`planter_${K.id}_${(K.nP = (K.nP || 0) + 1)}`, 0, 0.6, 0, ['planter'], {}); break;
  }
  g.pop();
}

/** After the buildings exist, drop small props that ended up inside their masonry. */
export function reconcile(K, colliders) {
  const near = colliders.filter((c) => c.t !== 'ramp' && !(typeof c.tag === 'string' && (c.tag.startsWith('shell:') || c.tag === TAG)) && Math.hypot(c.c[0] - K.cx, c.c[2] - K.cz) < K.ext * 1.5);
  const shapes = [];
  for (const c of near) {
    if (c.t === 'cyl') { if (c.c[1] > K.y + 2.5 || c.c[1] + c.h < K.y + 0.4) continue; shapes.push(circ(c.c[0], c.c[2], c.r)); }
    else { if (c.c[1] - c.h[1] > K.y + 2.5 || c.c[1] + c.h[1] < K.y + 0.4) continue; shapes.push(obb(c.c[0], c.c[2], c.h[0], c.h[2], c.yaw)); }
  }
  // buttresses recorded on facades during the building pass
  for (const s of K.solids) {
    if (!s.B) continue;
    for (const F of s.B.F) for (const q of F.used) {
      if (q[1] > K.y + 2.5 || q[3] < K.y + 6) continue;
      const w = q[2] - q[0]; if (w > 4 || w < 0.8) continue;
      const u = (q[0] + q[2]) / 2, d = s.B.hero ? 3.5 : 2.2, p = F.P(u, 0, d / 2), n = F.N(u);
      if (Math.hypot(p[0] - K.cx, p[2] - K.cz) > K.ext * 1.4) continue;
      shapes.push(obb(p[0], p[2], w / 2 + 0.2, d / 2, yawTo(n[0], n[1])));
    }
  }
  K.foreign = shapes;
  for (const it of K.items) {
    if (!it.f || (it.o?.force && !it.o.check) || (it.t !== 'prop' && it.t !== 'post' && it.t !== 'brazier')) continue;
    const r = it.f.hx === undefined ? it.f.r : Math.min(it.f.hx, it.f.hz);
    if (shapes.some((s) => Math.hypot(s.x - it.f.x, s.z - it.f.z) < s.r + it.f.r && (shapeD(s, it.f.x, it.f.z) < r * 0.8 || shapeD(it.f, s.x, s.z) < 0))) { it.dead = true; K.dropped = (K.dropped || 0) + 1; }
  }
}
export { ngon, inset, frame2, yawTo, inCloister, segD };
