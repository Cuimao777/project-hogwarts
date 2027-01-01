// Static collision for the solved layout. Built once, independent of what is rendered.
import * as G from './poly.js';
import { helixAt, helixY } from './stairs.js';

/** Analytic walkable surfaces (helices, odd-shaped floors) behind one ground provider. */
export class Surfaces {
  constructor() { this.cells = new Map(); this.C = 8; this.count = 0; }
  add(bb, fn, tag) {
    const s = { bb, fn, tag, on: true }; this.count++;
    for (let i = Math.floor(bb[0] / this.C); i <= Math.floor(bb[2] / this.C); i++) for (let j = Math.floor(bb[1] / this.C); j <= Math.floor(bb[3] / this.C); j++) { const k = (i + 4096) * 8192 + j + 4096; let l = this.cells.get(k); if (!l) this.cells.set(k, (l = [])); l.push(s); }
    return s;
  }
  at(x, z, maxY) {
    const l = this.cells.get((Math.floor(x / this.C) + 4096) * 8192 + Math.floor(z / this.C) + 4096); if (!l) return -Infinity;
    let y = -Infinity;
    for (let i = 0; i < l.length; i++) { const s = l[i], b = s.bb; if (!s.on || x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue; const h = s.fn(x, z, maxY); if (h > y && h <= maxY) y = h; }
    return y;
  }
  flat(pieces, y, holes = [], pad = 0) {
    const ps = pad ? pieces.map((p) => G.expand(p, pad)) : pieces;
    let bb = [1e9, 1e9, -1e9, -1e9]; for (const p of ps) { const b = G.bounds(p); bb = [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])]; }
    return this.add(bb, (x, z, maxY) => (y <= maxY && G.piecesInside(ps, x, z, 1e-4) && !(holes.length && G.piecesInside(holes, x, z)) ? y : -Infinity));
  }
}

/** Subtract intervals. */
export function cutIntervals(len, cuts) {
  const c = cuts.map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  const out = []; let t = 0;
  for (const [a, b] of c) { if (a > t + 0.02) out.push([t, a]); t = Math.max(t, b); }
  if (len > t + 0.02) out.push([t, len]);
  return out;
}
/** Interval of portal P along edge e, or null. */
export function portalSpan(P, e, tol = 0.35) {
  const rx = P.p[0] - e.a[0], rz = P.p[1] - e.a[1], off = rx * e.n[0] + rz * e.n[1];
  if (Math.abs(off) > tol + (P.tunnel || P.space.kind === 'passage' ? P.width * 0.5 : 0)) return null;
  if (Math.abs(P.n[0] * e.n[0] + P.n[1] * e.n[1]) < 0.3 && !(P.tunnel || P.space.kind === 'passage')) return null;
  const t = rx * e.d[0] + rz * e.d[1];
  let hw = P.width / 2;
  if (P.axis || P.space.kind === 'passage') {
    // opening is the swath of the tunnel crossing this edge
    const ax = P.axis || P.twin?.axis || P.n, w = (P.tunnel?.width || P.link.width) / 2;
    // intersect edge line with the two sides of the swath
    const c = Math.abs(ax[0] * e.n[0] + ax[1] * e.n[1]);
    if (c < 0.2) return null;
    const along = (P.p[0] - e.a[0]) * ax[0] + (P.p[1] - e.a[1]) * ax[1];
    // centre of swath on the edge line
    const s = -(off) / ((ax[0] * e.n[0] + ax[1] * e.n[1]) || 1e-6);
    const cx = P.p[0] + ax[0] * s, cz = P.p[1] + ax[1] * s;
    if (Math.abs(s) > w * 2 + 1.5) return null;
    const tc = (cx - e.a[0]) * e.d[0] + (cz - e.a[1]) * e.d[1]; hw = w / c + 0.05;
    if (tc + hw < 0 || tc - hw > e.len) return null;
    return [tc - hw, tc + hw];
  }
  if (t + hw < 0 || t - hw > e.len) return null;
  return [t - hw, t + hw];
}

export function buildCollision(L, C, addProvider) {
  const surf = (L.surf = new Surfaces());
  addProvider((x, z, maxY) => surf.at(x, z, maxY));
  let nBox = 0;
  const box = (c, h, yaw, tag, o) => { nBox++; return C.addBox(c, h, { yaw, tag, ...o }); };
  const wall = (a, b, y0, y1, th, n, tag) => { // wall behind the face a-b (n points inward)
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05 || y1 - y0 < 0.05) return null;
    return box([(a[0] + b[0]) / 2 - (n[0] * th) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2 - (n[1] * th) / 2], [len / 2, (y1 - y0) / 2, th / 2], Math.atan2(-(b[1] - a[1]), b[0] - a[0]), tag, { walkable: false });
  };
  L.colWall = wall; L.colBox = box;
  const floorRect = (F, r, y, th, tag) => { const c = F.w((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); return box([c[0], y - th / 2, c[1]], [(r[2] - r[0]) / 2, th / 2, (r[3] - r[1]) / 2], F.yaw, tag); };
  L.floorRect = floorRect;
  const ramp = (a, b, w, tag, solid = true) => {
    // split so that the underside stays mostly clear when not solid
    if (solid) { nBox++; return [C.addRamp(a, b, w, { tag })]; }
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(Math.abs(b[1] - a[1]) / 0.8)), out = [];
    for (let i = 0; i < n; i++) { const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; nBox++; out.push(C.addRamp(p(i / n), p((i + 1) / n), w, { tag })); }
    return out;
  };
  L.ramp = ramp;

  for (const S of L.spaces) {
    if (S.dead || S.external || S.kind === 'core') continue;
    const tag = 'int:' + S.id;
    // floor
    if (!S.clipped && S.shape === 'rect' && !S.holes.length) S.floorCol = floorRect(S.F, [S.rect[0] - 0.3, S.rect[1] - 0.3, S.rect[2] + 0.3, S.rect[3] + 0.3], S.y, 0.4, tag);
    else if (!S.clipped && S.shape === 'round' && !S.holes.length && !S.facets) { nBox++; S.floorCol = C.addCylinder([S.cx, S.y - 0.4, S.cz], S.r + 0.3, 0.4, { tag }); }
    else {
      S.floorSurf = surf.flat(S.pieces, S.y, S.holes, 0.25);
      if (S.kind !== 'passage') { const r = S.inner; const rp = G.rectPoly(S.F, ...r); if (r[2] - r[0] > 1 && !S.holes.some((h) => G.intersect(h, rp))) S.floorCol = floorRect(S.F, r, S.y - 0.01, 0.4, tag); }
    }
    if (S.outdoor) { // parapet
      for (const e of S.edges) wall(e.a, e.b, S.y, S.y + 1.3, 0.5, e.n, tag);
      continue;
    }
    // ceiling slab (keeps fliers and jumpers in) only where nothing sits above is unnecessary for walking; add for rect rooms
    if (!S.clipped && S.shape === 'rect' && !S.ceilHoles.length && S.kind !== 'attic') { const c = (S.ceilCol = floorRect(S.F, S.rect, S.y + S.h + 0.3, 0.3, tag)); c.walkable = false; }
    // walls
    for (const e of S.edges) {
      const cuts = [], heads = [];
      for (const P of S.portals) { const sp = portalSpan(P, e); if (sp) { cuts.push(sp); heads.push([sp, P]); } }
      for (const [t0, t1] of cutIntervals(e.len, cuts)) {
        const a = [e.a[0] + e.d[0] * t0, e.a[1] + e.d[1] * t0], b = [e.a[0] + e.d[0] * t1, e.a[1] + e.d[1] * t1];
        wall(a, b, S.y - 0.2, S.y + S.h, S.kind === 'passage' ? 0.3 : 0.25, e.n, tag);
      }
    }
  }

  // thresholds
  const strip = (pts, w, y, ext = 0.4) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.01) continue; surf.flat([G.segPoly(a, b, w / 2, ext, ext)], y); } };
  for (const l of L.links) {
    if (l.off || (l.foreign && !l.portals.length)) continue;
    const y = l.y ?? l.A.y;
    if (l.steps) {
      const s = l.steps; ramp([s.lo[0], s.y0, s.lo[1]], [s.hi[0], s.y1, s.hi[1]], s.width + 0.4, 'int:steps');
      surf.flat([G.circlePoly(s.landing[1][0], s.landing[1][1], 2.6, 10), G.segPoly(s.landing[0], s.landing[2], s.width / 2 + 0.3, 0.1, 0.6)].slice(1), s.y1);
      surf.flat([G.circlePoly(s.landing[1][0], s.landing[1][1], 2.4, 10)], s.y1);
      continue;
    }
    if (l.bridgeFloor) strip(l.bridgeFloor.pts, l.bridgeFloor.width, l.bridgeFloor.y, 0.6);
    for (const P of l.portals) {
      if (P.twin && P.lead) { const q = P.twin.p, back = [P.p[0] + P.n[0] * 0.5, P.p[1] + P.n[1] * 0.5], fwd = [q[0] - P.n[0] * 0.6, q[1] - P.n[1] * 0.6]; strip([back, P.p, q, fwd], Math.min(P.width, l.width), y, 0.1); }
      else if (P.wellSide || P.foreign) strip([[P.p[0] + P.n[0] * 0.5, P.p[1] + P.n[1] * 0.5], [P.p[0] - P.n[0] * 0.8, P.p[1] - P.n[1] * 0.8]], P.width, y, 0);
    }
    if (l.tunnels.length) strip(l.pts.slice(0, l.facade ? -1 : undefined), Math.min(l.width, 1.6), y, 0.2);
    if (l.deck) { const [a, b, w] = l.deck; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); box([(a[0] + b[0]) / 2, y - 0.52, (a[1] + b[1]) / 2], [len / 2 + 0.5, 0.5, Math.min(w, 4) / 2], Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 'int:deck'); }
    if (l.facade) {
      const { p, dir } = l.facade, g = L.terrain ? L.terrain.heightAt(p[0] + dir[0] * 3, p[1] + dir[1] * 3) : y;
      const q = [p[0] + dir[0] * 0.9, p[1] + dir[1] * 0.9]; strip([p, q], l.width, y, 0.1); // matches the castle's stoop
      if (g < y - 0.1 && g > y - 4) { const run = Math.max(1.5, (y - g) / 0.4); l.stoop = { a: [q[0] + dir[0] * run, g - 0.05, q[1] + dir[1] * run], b: [q[0], y, q[1]], w: l.width + 1.0 }; ramp(l.stoop.a, l.stoop.b, l.stoop.w, 'int:stoop'); }
    }
  }

  // stairs
  for (const st of L.stairs) for (const f of st.flights) if (f.bridgeFloor) strip(f.bridgeFloor.pts, f.bridgeFloor.width, f.bridgeFloor.y, 0.6);
  for (const c of L.cores) {
    const tag = 'int:' + c.id;
    if (c.type === 'reserve') continue;
    if (c.type === 'channel') { channelCol(L, c, surf, wall, ramp, tag); continue; }
    if (c.type === 'helix') {
      const bb = [c.c[0] - c.R - 0.1, c.c[1] - c.R - 0.1, c.c[0] + c.R + 0.1, c.c[1] + c.R + 0.1];
      for (const h of c.flights) h.surf = surf.add(bb, (x, z, m) => helixAt(h, x, z, m), c.id);
      nBox++; C.addCylinder([c.c[0], c.y0 - 0.5, c.c[1]], Math.max(0.15, c.r0 - 0.05), c.y1 - c.y0 + 3.5, { tag, walkable: false });
      // landings bridging to the access side
      for (const s of c.stops) {
        const d = [Math.cos(s.a), Math.sin(s.a)], rm = (c.r0 + c.R) / 2;
        const a = [c.c[0] + d[0] * rm, c.c[1] + d[1] * rm], b = [c.c[0] + d[0] * (c.R + 0.9), c.c[1] + d[1] * (c.R + 0.9)];
        s.land = surf.flat([G.segPoly(a, b, 0.75, 0.3, 0.2)], s.y);
      }
      if (c.enclosed) for (const h of c.flights) {
        // the top landing runs on past the end of the flight and is closed by a guard
        if (c.flights.some((k) => Math.abs(k.y0 - h.y1) < 0.1)) continue;
        const dir = Math.sign(h.sweep), a1 = h.a0 + h.sweep, P = (a, r) => [c.c[0] + Math.cos(a) * r, c.c[1] + Math.sin(a) * r];
        const sw = Math.max(1.6, ...c.stops.filter((s) => Math.abs(s.y - h.y1) < 0.1).map((s) => s.w || 1.6));
        const ext = (h.ext = Math.max(0.5, Math.asin(Math.min(0.95, sw / 2 / (c.R + 0.1))) + 0.22));
        h.landExt = surf.add(bb, (x, z) => {
          const dx = x - c.c[0], dz = z - c.c[1], r = Math.hypot(dx, dz); if (r > c.R + 0.05) return -Infinity;
          let k = ((Math.atan2(dz, dx) - a1) * dir) % (Math.PI * 2); if (k < 0) k += Math.PI * 2;
          return k <= ext ? h.y1 : -Infinity;
        }, c.id);
        const ag = a1 + dir * (ext - 0.04);
        h.guard = wall(P(ag, c.r0 - 0.05), P(ag, c.R + 0.1), h.y1, h.y1 + 1.1, 0.1, [Math.sin(ag) * dir, -Math.cos(ag) * dir], tag);
      }
      if (c.enclosed) surf.flat([G.circlePoly(c.c[0], c.c[1], c.R + 0.2, 12)], c.y0);
      // enclosure / balustrade ring, open at stops
      const N = 16, levels = [...new Set(c.stops.map((s) => s.y))].sort((a, b) => a - b);
      const ring = (y0, y1, openAt, th = 0.2) => {
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
          if (openAt.some((o) => Math.abs(Math.atan2(Math.sin(am - o), Math.cos(am - o))) < Math.max(0.62, 0.95 / c.R))) continue;
          const R = c.R + 0.08, p = [c.c[0] + Math.cos(a0) * R, c.c[1] + Math.sin(a0) * R], q = [c.c[0] + Math.cos(a1) * R, c.c[1] + Math.sin(a1) * R];
          wall(p, q, y0, y1, th, [-Math.cos(am), -Math.sin(am)], tag);
        }
      };
      if (c.enclosed) {
        for (let i = 0; i < levels.length; i++) {
          const y = levels[i], yn = levels[i + 1] ?? y + 3.4, open = c.stops.filter((s) => Math.abs(s.y - y) < 0.1).map((s) => s.a);
          ring(y - 0.3, Math.min(yn - 0.3, y + 2.8), open); if (yn - 0.3 > y + 2.8) ring(y + 2.8, yn - 0.3, []);
        }
        for (const l of c.access || []) { strip(l.pts, 1.3, l.A.y, 0.3); for (const P of l.portals) if (P.twin) strip([P.inner, P.p, P.twin.p], Math.min(l.width, 1.6), l.A.y, 0.5); }
      } else {
        for (const s of c.stops) { const above = c.flights.some((h) => Math.abs(h.y1 - s.y) < 0.1); if (above) ring(s.y, s.y + 1.1, [s.a], 0.12); }
        // outer guard along flights that pass through open air between storeys
        for (const h of c.flights) if (h.y1 - h.y0 > 7 || true) { const lo = h.y0 + (c.flights.some((k) => Math.abs(k.y1 - h.y0) < 0.1) ? 1.1 : 0); ring(h.y0 + 2.6, h.y1 - 0.4, [], 0.12); if (lo === h.y0) ring(h.y0, h.y0 + 2.6, [c.angle], 0.12); else ring(h.y0 + 1.1, h.y0 + 2.6, [c.angle], 0.12); }
      }
      continue;
    }
    for (const r of c.runs) r.cols = ramp(r.a, r.b, r.w + 0.1, tag, c.type === 'inline');
    for (const l of c.lands) { floorRect(l.F, l.r, l.y, 0.3, tag); }
    if (c.type === 'dogleg') {
      const { F, W, D, div, entry, run } = c, y0 = c.y0, y1 = c.y1 + c.H;
      const seg = (x0, z0, x1, z1, n, a = y0, b = y1, th = 0.25) => wall(F.w(x0, z0), F.w(x1, z1), a, b, th, F.wd(...n), tag);
      seg(-W / 2, 0, -W / 2, D, [1, 0]); seg(W / 2, 0, W / 2, D, [-1, 0]); seg(-W / 2, D, W / 2, D, [0, -1]);
      const m = F.w(0, entry + run / 2); box([m[0], (y0 + y1) / 2 - 1, m[1]], [div / 2, (y1 - y0) / 2 - 1 + 0.0, run / 2], F.yaw, tag, { walkable: false });
      // guard on the open half at the upper level
      const stacked = L.cores.some((o) => o !== c && o.type === 'dogleg' && Math.abs(o.y0 - c.y1) < 0.1 && Math.hypot(o.mouth[0] - c.mouth[0], o.mouth[1] - c.mouth[1]) < 0.1);
      c.stackedAbove = stacked;
      if (!stacked) seg(-W / 2, 0.05, 0, 0.05, [0, -1], c.y1, c.y1 + 1.1, 0.15);
      const below = L.cores.some((o) => o !== c && o.type === 'dogleg' && Math.abs(o.y1 - c.y0) < 0.1 && Math.hypot(o.mouth[0] - c.mouth[0], o.mouth[1] - c.mouth[1]) < 0.1);
      c.stackedBelow = below;
    }
    if (c.type === 'inline') {
      const { a, b, w, tOpen } = c, len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [-u[1], u[0]];
      const at = (t, s) => [a[0] + u[0] * len * t + n[0] * s, a[1] + u[1] * len * t + n[1] * s];
      for (const s of [-1, 1]) wall(at(tOpen, (s * w) / 2 + s * 0.05), at(1, (s * w) / 2 + s * 0.05), c.y1, c.y1 + 1.0, 0.1, [-n[0] * s, -n[1] * s], tag);
      wall(at(tOpen, -w / 2), at(tOpen, w / 2), c.y1, c.y1 + 1.0, 0.1, u, tag);
    }
  }
  for (const st of L.stairs) for (const f of st.flights) if (f.alt?.branch) { /* branch landing covered by access strip */ }
  // keep terrain from holding walkers up inside shafts that pierce the ground surface
  const cw = C.world || C;
  if (cw.heightFn && !cw._intWrapped) {
    const pits = [];
    for (const c of L.cores) {
      if (c.type === 'reserve') continue;
      const polys = c.polys || [c.poly || G.circlePoly(c.c[0], c.c[1], c.R + 0.6, 12)];
      for (const p of polys) { const m = G.centroid(p), t = cw.heightFn(m[0], m[1]); if (t > c.y0 + 0.5 && t < c.y1 + 0.5) pits.push({ p: G.expand(p, 0.6), bb: G.bounds(G.expand(p, 0.6)), y: c.y0 - 5 }); }
      for (const l of c.access || []) for (const T of l.tunnels) { const m = T.center2(), t = cw.heightFn(m[0], m[1]); if (t > T.y - 0.5 && t < T.y + 4) for (const p of T.pieces) pits.push({ p: G.expand(p, 0.5), bb: G.bounds(G.expand(p, 0.5)), y: T.y - 5 }); }
    }
    L.pits = pits;
    if (pits.length) {
      const orig = cw.heightFn, grid = new Map();
      for (const p of pits) for (let i = Math.floor(p.bb[0] / 8); i <= Math.floor(p.bb[2] / 8); i++) for (let j = Math.floor(p.bb[1] / 8); j <= Math.floor(p.bb[3] / 8); j++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
      cw.heightFn = (x, z) => { const l = grid.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (l) for (const p of l) if (x >= p.bb[0] && x <= p.bb[2] && z >= p.bb[1] && z <= p.bb[3] && G.inside(p.p, x, z)) return p.y; return orig(x, z); };
      cw._intWrapped = true;
    }
  }
  L.stats.colliders = nBox; L.stats.surfaces = surf.count;
  return surf;
}

/** Outline of a channel: for each side, wall pieces outside the endpoint rooms. */
export function channelWalls(c) {
  if (c.walls) return c.walls;
  const out = [], hw = c.w / 2;
  const inOther = (x, z, self) => c.segs.some((s) => s !== self && G.inside(s.poly, x, z, -0.02));
  c.segs.forEach((s, si) => {
    const a = [s.a[0], s.a[2]], b = [s.b[0], s.b[2]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [-u[1], u[0]];
    const { e0, e1 } = s;
    const yAt = (t) => s.a[1] + (s.b[1] - s.a[1]) * Math.max(0, Math.min(1, t / len));
    const sides = [[-e0, len + e1, 1], [-e0, len + e1, -1]];
    for (const [t0, t1, sd] of sides) {
      const N = Math.max(1, Math.ceil((t1 - t0) / 0.5)); let run = null;
      const P = (t, k = 0) => [a[0] + u[0] * t + n[0] * sd * (hw + k), a[1] + u[1] * t + n[1] * sd * (hw + k)];
      const flush = () => { if (run) { out.push({ a: P(run[0]), b: P(run[1]), ya: yAt(run[0]), yb: yAt(run[1]), n: [-n[0] * sd, -n[1] * sd], mode: run[2] }); run = null; } };
      for (let i = 0; i < N; i++) {
        const ta = t0 + ((t1 - t0) * i) / N, tb = t0 + ((t1 - t0) * (i + 1)) / N, tm = (ta + tb) / 2, q = P(tm, 0.15), y = yAt(tm);
        let mode = 'wall';
        if (inOther(q[0], q[1], s)) mode = null;
        else if (c.lo.has(q[0], q[1]) && y < c.lo.y + c.lo.h - 0.5) mode = y - c.lo.y < 0.3 ? null : 'open';
        else if (c.hi.has(q[0], q[1]) && y + c.H > c.hi.y) mode = c.hi.y - y < 0.3 ? null : 'pit';
        if (run && run[2] !== mode) flush();
        if (mode) { if (run) run[1] = tb; else run = [ta, tb, mode]; }
      }
      flush();
    }
  });
  return (c.walls = out);
}
function channelCol(L, c, surf, wall, ramp, tag) {
  for (const s of c.segs) {
    if (s.flat) surf.flat([s.poly], s.a[1], [], 0.05);
    else {
      ramp(s.a, s.b, c.w + 0.1, tag, true);
      const i = c.segs.indexOf(s);
      if (i > 0 && !c.segs[i - 1].flat) surf.flat([G.circlePoly(s.a[0], s.a[2], c.w / 2, 8)], s.a[1]);
    }
  }
  for (const w of channelWalls(c)) {
    const lo = Math.min(w.ya, w.yb), hi = Math.max(w.ya, w.yb);
    if (w.mode === 'wall') wall(w.a, w.b, lo - 0.3, hi + c.H, 0.25, w.n, tag);
    else if (w.mode === 'pit') wall(w.a, w.b, lo - 0.3, c.hi.y + 1.0, 0.15, w.n, tag);
    else if (w.mode === 'open') wall(w.a, w.b, lo - 0.3, hi + 1.0, 0.12, w.n, tag);
  }
}
