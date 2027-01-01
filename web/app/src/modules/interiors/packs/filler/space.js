// Placement context: fast occupancy tests that honour nav paths, doors, windows, slots and stairs.
import { TAU, clamp, lerp, rng, hashString } from '../../lib.js';
import { portalSpan } from '../../layout/collide.js';
import { grey, ct, wt, WOODS, mul, BREWS, GLAZES, BOOKS, GLASSWARE } from './mats.js';

export const PI = Math.PI, HP = Math.PI / 2;
export const angDiff = (a, b) => { let d = (a - b) % 6.283185307179586; if (d > 3.141592653589793) d -= 6.283185307179586; else if (d < -3.141592653589793) d += 6.283185307179586; return d; };
export const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
export const snap90 = (a) => Math.round(a / HP) * HP;

/** Estimated triangle cost per prop, filled in by the kit. */
export const COST = new Map();
/** Which tint a prop expects: 'w' wood, 'c' cloth, 'b' book, 'g' glass, 'z' glaze, 'l' leaf. */
export const TINT = new Map();
/** Top surface height for props that carry clutter. */
export const TOP = new Map();

function segD(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l > 0 ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x - ax - dx * t, ez = z - az - dz * t; return Math.sqrt(ex * ex + ez * ez);
}
export function box(x, z, w, d, yaw = 0, h = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw), hw = w / 2, hd = d / 2;
  return { x, z, hw, hd, c, s, yaw, h, R: Math.sqrt(hw * hw + hd * hd) };
}
export function bdist(b, x, z) {
  const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.hw, lz = Math.abs(dx * b.s + dz * b.c) - b.hd;
  if (lx > 0 || lz > 0) { const a = lx > 0 ? lx : 0, e = lz > 0 ? lz : 0; return Math.sqrt(a * a + e * e); }
  return lx > lz ? lx : lz;
}
function sep(a, b, ax, az, m) {
  const ra = a.hw * Math.abs(a.c * ax - a.s * az) + a.hd * Math.abs(a.s * ax + a.c * az);
  const rb = b.hw * Math.abs(b.c * ax - b.s * az) + b.hd * Math.abs(b.s * ax + b.c * az);
  return Math.abs((b.x - a.x) * ax + (b.z - a.z) * az) > ra + rb + m;
}
export function hit(a, b, m = 0) {
  const dx = a.x - b.x, dz = a.z - b.z, rr = a.R + b.R + m;
  if (dx * dx + dz * dz > rr * rr) return false;
  return !(sep(a, b, a.c, -a.s, m) || sep(a, b, a.s, a.c, m) || sep(a, b, b.c, -b.s, m) || sep(a, b, b.s, b.c, m));
}
/** Distance between a segment and an oriented box. */
function segBox(b, s) {
  // transform into box space and clip
  const ax = (s[0] - b.x) * b.c - (s[1] - b.z) * b.s, az = (s[0] - b.x) * b.s + (s[1] - b.z) * b.c;
  const bx = (s[2] - b.x) * b.c - (s[3] - b.z) * b.s, bz = (s[2] - b.x) * b.s + (s[3] - b.z) * b.c;
  const hw = b.hw, hd = b.hd, dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1, inside = true;
  if (Math.abs(dx) < 1e-9) { if (Math.abs(ax) > hw) inside = false; } else { let u = (-hw - ax) / dx, v = (hw - ax) / dx; if (u > v) [u, v] = [v, u]; if (u > t0) t0 = u; if (v < t1) t1 = v; }
  if (inside) { if (Math.abs(dz) < 1e-9) { if (Math.abs(az) > hd) inside = false; } else { let u = (-hd - az) / dz, v = (hd - az) / dz; if (u > v) [u, v] = [v, u]; if (u > t0) t0 = u; if (v < t1) t1 = v; } }
  if (inside && t0 <= t1) return 0;
  const pd = (x, z) => { const lx = Math.max(Math.abs(x) - hw, 0), lz = Math.max(Math.abs(z) - hd, 0); return Math.sqrt(lx * lx + lz * lz); };
  let m = Math.min(pd(ax, az), pd(bx, bz));
  m = Math.min(m, segD(-hw, -hd, ax, az, bx, bz), segD(hw, -hd, ax, az, bx, bz), segD(hw, hd, ax, az, bx, bz), segD(-hw, hd, ax, az, bx, bz));
  return m;
}
function polyD(p, x, z) { // convex ccw or cw polygon sdf
  let m = -Infinity, out = false;
  const sg = p.sg;
  for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
    const d = (sg * ((x - a[0]) * dz - (z - a[1]) * dx)) / l; if (d > m) m = d;
  }
  if (m <= 0) return m;
  let best = Infinity;
  for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; const d = segD(x, z, a[0], a[1], b[0], b[1]); if (d < best) best = d; }
  void out; return best;
}
function mkPoly(pts) {
  let area = 0, cx = 0, cz = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; cx += a[0]; cz += a[1]; }
  pts.sg = area > 0 ? 1 : -1; cx /= pts.length; cz /= pts.length;
  let r = 0; for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz));
  return { poly: pts, x: cx, z: cz, R: r };
}

/** A local frame in room coordinates. */
export class Frame {
  constructor(x, z, yaw = 0) { this.x = x; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  X(lx, lz) { return this.x + lx * this.c + lz * this.s; }
  Z(lx, lz) { return this.z - lx * this.s + lz * this.c; }
  p(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
  l(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
  sub(lx, lz, yaw = 0) { return new Frame(this.X(lx, lz), this.Z(lx, lz), this.yaw + yaw); }
}

export class Ctx {
  constructor(R, plan) {
    this.R = R; this.plan = plan; this.S = R.S; this.dry = R.dry;
    this.r = rng(hashString('fill:' + R.id));
    this.kind = plan.kind; this.arch = plan.arch; this.theme = plan.theme;
    this.pal = plan.pal;
    this.wood = wt(WOODS[plan.wood]); this.wood2 = wt(WOODS[plan.wood2]);
    this.woodA = WOODS[plan.wood]; this.wood2A = WOODS[plan.wood2];
    const soft = (c) => ct(grey(mul(c, 0.9), 0.18));
    this.ca = soft(plan.pal.a); this.cb = soft(plan.pal.b); this.cc = soft(plan.pal.c);
    this.dens = plan.dens; this.mess = plan.mess;
    this.area = R.area; this.h = R.h;
    const S = R.S, F = R.F;
    this.round = R.round && !S.facets; this.rad = this.round ? S.r : R.r; this.circ = R.round;
    this.rect = R.rect;
    const lb = this.rect ? [R.x0, R.z0, R.x1, R.z1] : S.localBounds();
    this.bx0 = lb[0]; this.bz0 = lb[1]; this.bx1 = lb[2]; this.bz1 = lb[3];
    this.bw = lb[2] - lb[0]; this.bd = lb[3] - lb[1];
    this.cx = R.cx; this.cz = R.cz; this.w = R.w; this.dp = R.dp;
    this.L = Math.max(R.w, R.dp); this.D = Math.min(R.w, R.dp);
    this.ceil = R.cell.ceil || { type: 'flat', ys: R.h };
    this.defs = R.W.kit.defs;

    // boundary edges
    this.edges = [];
    this.pieces = [];
    if (!this.rect && !this.round) {
      for (const e of S.edges) { const a = F.l(e.a[0], e.a[1]), b = F.l(e.b[0], e.b[1]); this.edges.push([a[0], a[1], b[0], b[1], Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); }
      for (const pc of S.pieces) {
        const q = pc.map((p) => F.l(p[0], p[1])); let area = 0; const bb = [1e9, 1e9, -1e9, -1e9];
        for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; area += a[0] * b[1] - b[0] * a[1]; bb[0] = Math.min(bb[0], a[0]); bb[1] = Math.min(bb[1], a[1]); bb[2] = Math.max(bb[2], a[0]); bb[3] = Math.max(bb[3], a[1]); }
        if (area < 0) q.reverse();
        q.bb = bb; this.pieces.push(q);
      }
    }

    // nav segments
    this.segs = [];
    const seen = new Set();
    const addSeg = (a, b) => {
      const k1 = Math.round(a[0] * 10) * 4096 + Math.round(a[1] * 10), k2 = Math.round(b[0] * 10) * 4096 + Math.round(b[1] * 10), k = k1 < k2 ? k1 + ':' + k2 : k2 + ':' + k1;
      if (seen.has(k)) return; seen.add(k);
      const s = [a[0], a[1], b[0], b[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2];
      this.segs.push(s);
    };
    for (const pl of R.paths) for (let i = 1; i < pl.length; i++) addSeg(pl[i - 1], pl[i]);
    for (const n of R.nodes) addSeg([n.x, n.z], [n.x, n.z]);
    // stretches of links and stairs that run across this floor outside S.paths
    for (const rec of S.legs || []) {
      const m = rec.mid; if (!m || m.length < 2) continue;
      for (let i = 1; i < m.length; i++) {
        const a = m[i - 1], b = m[i];
        if (Math.min(a[1], b[1]) > S.y + 1.8 || Math.max(a[1], b[1]) < S.y - 1.5) continue;
        if (Math.max(a[0], b[0]) < S.bb[0] - 0.5 || Math.min(a[0], b[0]) > S.bb[2] + 0.5 || Math.max(a[2], b[2]) < S.bb[1] - 0.5 || Math.min(a[2], b[2]) > S.bb[3] + 0.5) continue;
        addSeg(F.l(a[0], a[2]), F.l(b[0], b[2]));
      }
    }
    this.clear = 0.72;

    // obstacles
    this.obs = [];
    for (const b of R.cell.blocks0 || []) {
      if (b.r !== undefined) { const p = F.l(b.c[0], b.c[1]); this.obs.push({ x: p[0], z: p[1], r: b.r, R: b.r, col: !!b.col, m: b.col ? 0.3 : 0.7 }); }
      else { const o = mkPoly(b.poly.map((p) => F.l(p[0], p[1]))); o.m = 0.45; this.obs.push(o); }
    }
    this.holes = (S.holes || []).map((h) => mkPoly(h.map((p) => F.l(p[0], p[1]))));
    this.choles = (S.ceilHoles || []).map((h) => mkPoly(h.map((p) => F.l(p[0], p[1]))));
    for (const h of this.holes) if (!this.obs.some((o) => Math.hypot(o.x - h.x, o.z - h.z) < 1)) this.obs.push({ ...h, m: 0.5 });

    this.occ = []; this.keep = []; this.zones = []; // zones: height-limited regions {b, hmax}
    this.rugs = [];
    for (const k of R.keep) this.keep.push({ x: k.x, z: k.z, hw: k.hw, hd: k.hd, c: k.c, s: k.s, R: k.R, yaw: Math.atan2(k.s, k.c), h: 9 });

    // doors
    this.doors = R.doors.map((d) => {
      const spec = d.P.spec; const w = Math.max(d.w, spec?.w || 0);
      const o = { ...d, w, h: Math.max(d.h, spec?.h || 0) + Math.max(0, (d.P.y ?? S.y) - S.y), open: d.kind === 'open' };
      if (d.secret || d.gate || d.P.recess || spec?.plain) { o.extra = d.secret || d.P.recess || spec?.plain ? 1.7 : 0.9; this.keep.push(box(d.x + d.nx * 1.0, d.z + d.nz * 1.0, w + o.extra * 1.6, 2.0, d.yaw, 9)); }
      else o.extra = 0.45;
      if (!R.S.circ && d.kind === 'door') this.keep.push(box(d.x + d.nx * 0.95, d.z + d.nz * 0.95, w + 0.6, 1.9, d.yaw, 9));
      return o;
    });
    this.door = this.doors.find((d) => !d.secret) || this.doors[0] || null;
    // entry point
    if (this.door) this.entry = { x: this.door.x + this.door.nx * 1.2, z: this.door.z + this.door.nz * 1.2, nx: this.door.nx, nz: this.door.nz };
    else if (R.stairs[0]) { const s = R.stairs[0], l = Math.hypot(this.cx - s.x, this.cz - s.z) || 1; this.entry = { x: s.x, z: s.z, nx: (this.cx - s.x) / l, nz: (this.cz - s.z) / l }; }
    else this.entry = { x: this.cx, z: R.z0 + 1, nx: 0, nz: 1 };

    this.wins = R.windows;
    for (const w of this.wins) {
      // nothing taller than the sill right in front of a window; keep a deeper lane for very tall pieces
      this.zones.push({ b: box(w.x + w.nx * 0.7, w.z + w.nz * 0.7, w.w + 0.5, 1.4, w.yaw), hmax: Math.max(0.5, w.sill + 0.05) });
      this.zones.push({ b: box(w.x + w.nx * 1.3, w.z + w.nz * 1.3, w.w, 2.6, w.yaw), hmax: Math.max(1.7, w.sill + 0.6) });
    }
    this.slots = R.slots;
    for (const s of this.slots) {
      if (s.kind === 'armour') { this.keep.push(box(s.x + s.nx * 0.3, s.z + s.nz * 0.3, s.w + 0.5, 1.8, s.yaw, 9)); continue; }
      this.zones.push({ b: box(s.x + s.nx * 0.6, s.z + s.nz * 0.6, s.w + 0.3, 1.4, s.yaw), hmax: Math.max(0, s.y0 - 0.1) });
      if (s.kind === 'door' || s.kind === 'tapestry') this.keep.push(box(s.x + s.nx * 1, s.z + s.nz * 1, s.w + 1, 2.2, s.yaw, 9));
    }
    for (const s of R.stairs) this.keep.push(box(s.x, s.z, 2.6, 2.6, 0, 9));

    this._walls();

    // records
    this.tris = 0; this.budget = plan.budget || 40000;
    this.tops = [];      // free surfaces for interactables {x,y,z,r}
    this.lamps = [];     // candidate practical lights {x,y,z,i,r,color,pri,flames}
    this.focus = null;   // [x,y,z] what the hero view looks at
    this.groups = [];    // placed groupings {x,z,r}
    this.nMove = 0; this.nBreak = 0; this.nFlame = 0;
    this.hangs = [];
    this.seats = 0;
    this.lightKind = plan.light;
    this.decor = plan.decor || {};
  }

  // ------------------------------------------------------------------ geometry queries
  inside(x, z) {
    if (this.rect) return Math.min(x - this.bx0, this.bx1 - x, z - this.bz0, this.bz1 - z);
    if (this.round) return this.rad - Math.sqrt(x * x + z * z);
    if (x > this.R.x0 + 0.01 && x < this.R.x1 - 0.01 && z > this.R.z0 + 0.01 && z < this.R.z1 - 0.01) {
      const q = Math.min(x - this.R.x0, this.R.x1 - x, z - this.R.z0, this.R.z1 - z);
      if (q > 1.5) return q; // conservative lower bound
    }
    let m = Infinity; const E = this.edges;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (x < e[4] - m || x > e[6] + m || z < e[5] - m || z > e[7] + m) continue; const d = segD(x, z, e[0], e[1], e[2], e[3]); if (d < m) m = d; }
    for (const q of this.pieces) {
      const bb = q.bb; if (x < bb[0] - 1e-4 || x > bb[2] + 1e-4 || z < bb[1] - 1e-4 || z > bb[3] + 1e-4) continue;
      let ins = true;
      for (let i = 0, n = q.length; i < n; i++) { const a = q[i], b = q[(i + 1) % n]; if ((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0]) > 1e-5) { ins = false; break; } }
      if (ins) return m;
    }
    return -m;
  }
  pathD(x, z) { let m = Infinity; for (const s of this.segs) { const ex = s[4] - x, ez = s[5] - z, lim = m + s[6]; if (ex * ex + ez * ez > lim * lim) continue; const d = segD(x, z, s[0], s[1], s[2], s[3]); if (d < m) m = d; } return m; }
  obsD(x, z) { let m = Infinity; for (const o of this.obs) { const d = o.poly ? polyD(o.poly, x, z) : Math.hypot(x - o.x, z - o.z) - o.r; if (d < m) m = d; } return m; }
  occD(x, z) { let m = Infinity; for (const b of this.occ) { const d = bdist(b, x, z); if (d < m) m = d; } return m; }
  ceilAt(x, z) {
    const C = this.ceil;
    if (C.type === 'rib' || C.type === 'groin') return this.R.ceilAt(clamp(x, this.R.x0 + 0.01, this.R.x1 - 0.01), clamp(z, this.R.z0 + 0.01, this.R.z1 - 0.01)) - 0.25;
    if (C.type === 'flatbeams' || C.type === 'beams') return this.h - 0.55;
    if (C.type === 'roof') return this.R.ceilAt(x, z) - 0.3;
    return this.R.ceilAt(x, z) - 0.15;
  }
  /** Lowest ceiling over a footprint. */
  headroom(b) {
    const t = this.ceil.type;
    if (t === 'flat' || t === 'coffer' || t === 'radial' || t === 'beams' || t === 'flatbeams') return this.ceilAt(b.x, b.z);
    let m = this.ceilAt(b.x, b.z);
    for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) { const lx = i * b.hw, lz = j * b.hd; m = Math.min(m, this.ceilAt(b.x + lx * b.c + lz * b.s, b.z - lx * b.s + lz * b.c)); }
    return m;
  }

  /** Can a footprint stand here? */
  fits(x, z, w, d, yaw = 0, o) {
    const b = box(x, z, w, d, yaw, o?.h ?? 1);
    return this.fitsB(b, o);
  }
  fitsB(b, o = NONE) {
    const edge = o.wall ? -0.06 : o.edge ?? 0.12;
    const ci = this.inside(b.x, b.z);
    if (ci < Math.min(b.hw, b.hd) + edge) return false;
    if (ci < b.R + edge) {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        if (!i && !j) continue;
        const lx = i * b.hw, lz = j * b.hd;
        if (this.inside(b.x + lx * b.c + lz * b.s, b.z - lx * b.s + lz * b.c) < edge) return false;
      }
    }
    if (!o.noPath) {
      const cl = o.clear ?? this.clear;
      for (let i = 0; i < this.segs.length; i++) {
        const s = this.segs[i], dx = s[4] - b.x, dz = s[5] - b.z, rr = s[6] + b.R + cl;
        if (dx * dx + dz * dz > rr * rr) continue;
        if (segBox(b, s) < cl) return false;
      }
    }
    for (let i = 0; i < this.obs.length; i++) {
      const q = this.obs[i], m = o.obsM ?? q.m;
      if (Math.hypot(q.x - b.x, q.z - b.z) > q.R + b.R + m) continue;
      if (!q.poly) { if (bdist(b, q.x, q.z) < q.r + m) return false; continue; }
      if (polyD(q.poly, b.x, b.z) < Math.min(b.hw, b.hd) + m) return false;
      for (let i2 = -1; i2 <= 1; i2++) for (let j = -1; j <= 1; j++) { const lx = i2 * b.hw, lz = j * b.hd; if (polyD(q.poly, b.x + lx * b.c + lz * b.s, b.z - lx * b.s + lz * b.c) < m) return false; }
      for (const p of q.poly) if (bdist(b, p[0], p[1]) < m) return false;
    }
    if (!o.noKeep) for (let i = 0; i < this.keep.length; i++) if (hit(b, this.keep[i])) return false;
    const gap = o.gap ?? 0.04;
    if (!o.noOcc) for (let i = 0; i < this.occ.length; i++) { const q = this.occ[i]; if (hit(b, q, q.gap !== undefined ? Math.max(gap, q.gap) : gap)) return false; }
    if (!o.noZone) for (let i = 0; i < this.zones.length; i++) { const q = this.zones[i]; if (b.h > q.hmax && hit(b, q.b)) return false; }
    if (b.h > 1.3 && !o.noCeil && this.headroom(b) < b.h + 0.05) return false;
    return true;
  }
  /** Is a point free floor (for small loose things, standing spots)? */
  free(x, z, r = 0.3, o) {
    if (this.inside(x, z) < r) return false;
    if (this.obs.length && this.obsD(x, z) < r + 0.2) return false;
    for (const b of this.occ) if (bdist(b, x, z) < r) return false;
    if (!o?.keep) for (const b of this.keep) if (bdist(b, x, z) < r * 0.5) return false;
    if (o?.path && this.pathD(x, z) < o.path) return false;
    return true;
  }
  occupy(x, z, w, d, yaw = 0, h = 1, gap) { const b = box(x, z, w, d, yaw, h); if (gap !== undefined) b.gap = gap; this.occ.push(b); return b; }
  reserve(x, z, w, d, yaw = 0) { this.keep.push(box(x, z, w, d, yaw, 9)); }
  /** Soft zone limiting height. */
  limit(x, z, w, d, yaw, hmax) { this.zones.push({ b: box(x, z, w, d, yaw), hmax }); }

  // ------------------------------------------------------------------ search
  /** Candidate points over the floor, lazily built. */
  grid() {
    if (this._grid) return this._grid;
    const st = clamp(Math.sqrt(this.area) / 14, 0.6, 1.6), g = [];
    const nx = Math.max(1, Math.round(this.bw / st)), nz = Math.max(1, Math.round(this.bd / st));
    const sx = this.bw / nx, sz = this.bd / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = this.bx0 + (i + 0.5) * sx, z = this.bz0 + (j + 0.5) * sz, ins = this.inside(x, z);
      if (ins < 0.4) continue;
      const od = this.obs.length ? this.obsD(x, z) : 99; if (od < 0.3) continue;
      g.push({ x, z, ins: Math.min(ins, od), pd: this.pathD(x, z) });
    }
    this.gstep = st;
    return (this._grid = g);
  }
  /** Search outward from (x,z). */
  find(x, z, w, d, yaw = 0, o = NONE) {
    if (this.fits(x, z, w, d, yaw, o)) return [x, z];
    const max = o.max ?? 3, st = o.step ?? 0.5, a0 = o.a0 ?? this.r() * TAU;
    for (let r = st; r <= max + 1e-6; r += st) {
      const n = Math.max(6, Math.round((r * TAU) / (st * 1.4)));
      for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.fits(px, pz, w, d, yaw, o)) return [px, pz]; }
    }
    return null;
  }
  /** Best-scoring free spot over the whole floor. score(x,z,g)->number (higher better). yaw may be a function. */
  best(w, d, yaw, score, o = NONE) {
    const g = this.grid(), need = Math.min(w, d) / 2, cl = o.clear ?? this.clear;
    const c = [];
    for (const q of g) { if (q.ins < need || (!o.noPath && q.pd < need + cl)) continue; c.push([score ? score(q.x, q.z, q) : this.r(), q]); }
    c.sort((a, b) => b[0] - a[0]);
    let tries = o.tries ?? 60;
    for (const [, q] of c) {
      const y = typeof yaw === 'function' ? yaw(q.x, q.z) : yaw;
      if (this.fits(q.x, q.z, w, d, y, o)) return [q.x, q.z, y];
      if (--tries <= 0) break;
    }
    return null;
  }
  /** Random free spot. */
  any(w, d, yaw, o = NONE) {
    const g = this.grid(); if (!g.length) return null;
    const need = Math.min(w, d) / 2;
    for (let k = 0; k < (o.tries || 20); k++) {
      const q = g[(this.r() * g.length) | 0]; if (q.ins < need) continue;
      const x = q.x + (this.r() - 0.5) * this.gstep, z = q.z + (this.r() - 0.5) * this.gstep, y = yaw === undefined || yaw === null ? this.r() * TAU : typeof yaw === 'function' ? yaw(x, z) : yaw;
      if (this.fits(x, z, w, d, y, o)) return [x, z, y];
    }
    return null;
  }
  /** The most open remaining spot: [x,z,radius]. */
  open(minR = 1.5, o = NONE) {
    const g = this.grid(); let best = null, br = minR;
    const stride = g.length > 260 ? 2 : 1;
    for (let i = (this.occ.length % stride); i < g.length; i += stride) {
      const q = g[i]; let r = Math.min(q.ins, o.noPath ? 99 : q.pd - 0.5);
      if (r <= br) continue;
      if (o.filter && !o.filter(q.x, q.z)) continue;
      for (const b of this.occ) { const dx = b.x - q.x, dz = b.z - q.z, rr = b.R + r; if (dx * dx + dz * dz > rr * rr) continue; const d = bdist(b, q.x, q.z); if (d < r) { r = d; if (r <= br) break; } }
      if (r <= br) continue;
      for (const b of this.keep) { const d = bdist(b, q.x, q.z); if (d < r) { r = d; if (r <= br) break; } }
      if (r <= br) continue;
      for (const b of this.spent || NONE_A) { const d = Math.hypot(b[0] - q.x, b[1] - q.z) - b[2]; if (d < r) r = d; }
      if (r > br) { br = r; best = q; }
    }
    return best ? [best.x, best.z, br] : null;
  }
  spend(x, z, r) { (this.spent ||= []).push([x, z, r]); }

  // ------------------------------------------------------------------ walls
  _walls() {
    const R = this.R, S = this.S, C = this.ceil;
    this.walls = []; this.ringUsed = [];
    if (this.round) {
      this.ringFeat = [];
      const add = (o, kind, y0, y1, pad) => this.ringFeat.push({ a: Math.atan2(o.z, o.x), half: o.w / 2 + pad, y0, y1, kind, o });
      for (const d of this.doors) add(d, 'door', -1, 99, d.extra + 0.1);
      for (const w of this.wins) add(w, 'win', w.sill - 0.1, w.top + 0.25, 0.3);
      for (const s of this.slots) add(s, 'slot', s.kind === 'armour' ? -1 : s.y0 - 0.1, s.y1 + 0.1, 0.25);
      this.perim = TAU * this.rad;
      return;
    }
    let perim = 0;
    const edges = S.edges.filter((e) => e.len >= 0.8);
    R.walls.forEach((w, i) => {
      const e = edges[i];
      const W = { i, x: w.x, z: w.z, nx: w.nx, nz: w.nz, tx: w.tx, tz: w.tz, len: w.len, yaw: w.yaw, feat: [], used: [], src: w };
      W.pt = (u, d = 0) => [w.x + w.tx * u + w.nx * d, w.z + w.tz * u + w.nz * d];
      W.u = (x, z) => (x - w.x) * w.tx + (z - w.z) * w.tz;
      W.d = (x, z) => (x - w.x) * w.nx + (z - w.z) * w.nz;
      const hl = w.len / 2;
      for (const d of this.doors) {
        let u0 = null, u1 = null;
        if (e && (d.P.axis || d.P.tunnel || d.open || !d.wall)) {
          const sp = portalSpan(d.P, e);
          if (sp) { const a = R.F.l(e.a[0] + e.d[0] * sp[0], e.a[1] + e.d[1] * sp[0]), b = R.F.l(e.a[0] + e.d[0] * sp[1], e.a[1] + e.d[1] * sp[1]); const ua = W.u(a[0], a[1]), ub = W.u(b[0], b[1]); u0 = Math.min(ua, ub); u1 = Math.max(ua, ub); }
        }
        const dd = W.d(d.x, d.z), u = W.u(d.x, d.z);
        if (Math.abs(dd) < 0.7 && Math.abs(u) < hl + d.w / 2 && d.nx * w.nx + d.nz * w.nz > 0.6) { u0 = u0 === null ? u - d.w / 2 : Math.min(u0, u - d.w / 2); u1 = u1 === null ? u + d.w / 2 : Math.max(u1, u + d.w / 2); }
        if (u0 !== null) { W.feat.push({ u0: u0 - d.extra, u1: u1 + d.extra, y0: -1, y1: 99, kind: 'door', o: d, top: d.h }); (d.W ||= W); }
      }
      for (const q of this.wins) {
        const dd = W.d(q.x, q.z), u = W.u(q.x, q.z);
        if (Math.abs(dd) < 0.6 && Math.abs(u) < hl + q.w / 2 && q.nx * w.nx + q.nz * w.nz > 0.7) { W.feat.push({ u0: u - q.w / 2 - 0.28, u1: u + q.w / 2 + 0.28, y0: q.sill - 0.12, y1: q.top + 0.25, kind: 'win', o: q }); q.fW = W; q.fu = u; }
      }
      for (const s of this.slots) {
        const dd = W.d(s.x, s.z), u = W.u(s.x, s.z);
        if (Math.abs(dd) < 1.3 && Math.abs(u) < hl + s.w / 2 && s.nx * w.nx + s.nz * w.nz > 0.7) W.feat.push({ u0: u - s.w / 2 - 0.25, u1: u + s.w / 2 + 0.25, y0: s.kind === 'armour' || s.kind === 'door' ? -1 : s.y0 - 0.12, y1: s.y1 + 0.12, kind: 'slot', o: s });
      }
      // vault shafts and beam braces
      if ((C.type === 'rib' || C.type === 'groin') && R.style.shafts !== false) {
        const alongX = Math.abs(w.nz) > 0.7, cnt = alongX ? C.nx : C.nz, bay = alongX ? C.bx : C.bz;
        for (let k = 1; k < cnt; k++) { const u = alongX ? (R.x0 + k * bay - w.x) * w.tx : (R.z0 + k * bay - w.z) * w.tz; if (Math.abs(u) < hl - 0.2) W.feat.push({ u0: u - 0.38, u1: u + 0.38, y0: -1, y1: 99, kind: 'shaft' }); }
      }
      if (C.type === 'beams' && !(S.ceilHoles || []).length && R.style.braces !== false) {
        const alongX = R.w >= R.dp, L = alongX ? R.w : R.dp, Sp = alongX ? R.dp : R.w;
        if (Sp > 4 && (alongX ? Math.abs(w.nz) > 0.7 : Math.abs(w.nx) > 0.7)) {
          const n = Math.max(1, Math.round(L / (R.style.beamBay || 3.6))), bw = clamp(Sp * 0.035, 0.22, 0.45), k = Math.min(1.3, Sp * 0.14), y0 = R.h - bw * 1.25 - k - 0.15;
          for (let q = 1; q < n; q++) { const a = (L * q) / n, u = alongX ? (R.x0 + a - w.x) * w.tx : (R.z0 + a - w.z) * w.tz; W.feat.push({ u0: u - 0.3, u1: u + 0.3, y0, y1: 99, kind: 'brace' }); }
        }
      }
      W.top = (u) => { const p = W.pt(u, 0.15); return C.type === 'rib' || C.type === 'groin' ? this.ceilAt(p[0], p[1]) - 0.1 : C.type === 'barrel' || C.type === 'roof' ? this.ceilAt(p[0], p[1]) : Math.min(this.ceilAt(p[0], p[1]), R.h - 0.45); };
      perim += w.len;
      this.walls.push(W);
    });
    this.perim = perim;
  }
  /** Free intervals along a straight wall for something spanning y0..y1. */
  spans(W, y0, y1, o = NONE) {
    const edge = o.edge ?? 0.12, cuts = [];
    for (const f of W.feat) {
      if (f.kind === 'win' && o.underWin !== false && y1 <= f.o.sill + 0.02) continue;
      if (f.kind === 'brace' && y1 <= f.y0) continue;
      if (f.y0 < y1 && f.y1 > y0) cuts.push(f);
    }
    for (const f of W.used) if (f.y0 < y1 + 0.08 && f.y1 > y0 - 0.08) cuts.push(f);
    if (cuts.length > 1) cuts.sort(byU);
    const out = []; let t = -W.len / 2 + edge; const end = W.len / 2 - edge;
    for (const f of cuts) { if (f.u0 > t + 0.1 && Math.min(f.u0, end) > t + 0.1) out.push([t, Math.min(f.u0, end)]); if (f.u1 > t) t = f.u1; if (t >= end) break; }
    if (end > t + 0.1) out.push([t, end]);
    return out;
  }
  ringOk(a, half, y0, y1) {
    const R = this.rad;
    for (const f of this.ringFeat) { if (f.y0 < y1 && f.y1 > y0 && Math.abs(angDiff(a, f.a)) * R < half + f.half) { if (f.kind === 'win' && y1 <= f.o.sill + 0.02) continue; return false; } }
    for (const f of this.ringUsed) if (f.y0 < y1 + 0.08 && f.y1 > y0 - 0.08 && Math.abs(angDiff(a, f.a)) * R < half + f.half) return false;
    return true;
  }
  /**
   * Find a wall spot. Returns a Frame on the wall (+Z into the room) with .W/.u or .a.
   * o: {h, y0, near:[x,z], far:[x,z], walls, score(x,z,W), front (extra clear depth), flat (no floor test), max, tries, off}
   */
  wall(w, d, o = NONE) {
    const y0 = o.y0 ?? 0, y1 = o.h ?? 2.2, front = o.front || 0, flat = !!o.flat, off = o.off ?? 0.06;
    const fo = { h: y1, wall: true, gap: o.gap ?? 0.06, clear: o.clear, noZone: o.noZone };
    const sc = (x, z, W) => {
      let s = o.score ? o.score(x, z, W) : 0;
      if (o.near) s -= Math.hypot(x - o.near[0], z - o.near[1]);
      if (o.far) s += Math.hypot(x - o.far[0], z - o.far[1]);
      return s + this.r() * (o.jit ?? (o.near || o.far || o.score ? 0.6 : 10));
    };
    const test = (F) => {
      if (flat) {
        if (o.check) return o.check(F);
        // keep wall hangings off stair cores
        if (this.obs.length && this.obsD(F.X(0, 0.3), F.Z(0, 0.3)) < 0.4) return false;
        return true;
      }
      const dd = d + front;
      if (!this.fits(F.X(0, off + dd / 2), F.Z(0, off + dd / 2), w, dd, F.yaw, fo)) return false;
      return o.check ? o.check(F) : true;
    };
    if (this.round) {
      const half = w / 2, inset = this.rad - Math.sqrt(Math.max(0.01, this.rad * this.rad - half * half)) + 0.02;
      if (w > this.rad * 1.2) return null;
      const n = Math.max(12, Math.round(this.perim / 0.9)), a0 = this.r() * TAU, c = [];
      for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU; const x = Math.cos(a) * this.rad, z = Math.sin(a) * this.rad; if (o.near && o.max && Math.hypot(x - o.near[0], z - o.near[1]) > o.max) continue; if (!this.ringOk(a, half, y0, y1)) continue; c.push([sc(x, z, null), a]); }
      c.sort((p, q) => q[0] - p[0]);
      let tries = o.tries ?? 16;
      for (const [, a] of c) {
        const ca = Math.cos(a), sa = Math.sin(a), rr = this.rad - inset, F = new Frame(ca * rr, sa * rr, Math.atan2(-ca, -sa));
        F.a = a; F.inset = inset; F.top = this.ceilAt(F.x, F.z) - 0.3;
        if (y1 > F.top + 0.2 && !o.noCeil) { if (--tries <= 0) break; continue; }
        if (test(F)) { if (o.mark !== false) this.ringUsed.push({ a, half: half + (o.pad ?? 0.1), y0, y1: o.full ? 99 : y1 }); return F; }
        if (--tries <= 0) break;
      }
      return null;
    }
    const c = [];
    for (const W of o.walls || this.walls) {
      if (W.len < w + 0.2) continue;
      if (o.near && o.max && (Math.abs(W.d(o.near[0], o.near[1])) > o.max || Math.abs(W.u(o.near[0], o.near[1])) > W.len / 2 + o.max)) continue;
      for (const [a, b] of this.spans(W, y0, y1, o)) {
        if (b - a < w) continue;
        let s0 = a + w / 2, s1 = b - w / 2;
        if (o.near && o.max) { const un = W.u(o.near[0], o.near[1]); s0 = Math.max(s0, un - o.max); s1 = Math.min(s1, un + o.max); if (s1 < s0) continue; }
        const n = Math.min(o.per ?? 5, Math.max(0, Math.ceil((s1 - s0) / (o.step ?? 1.1))));
        const add = (u) => {
          const x = W.x + W.tx * u, z = W.z + W.tz * u;
          if (o.near && o.max && Math.hypot(x - o.near[0], z - o.near[1]) > o.max) return;
          c.push([sc(x, z, W) + (o.center ? -Math.abs(u - (s0 + s1) / 2) * 0.5 : 0), W, u]);
        };
        if (o.center) add((s0 + s1) / 2);
        if (o.near) add(clamp(W.u(o.near[0], o.near[1]), s0, s1));
        for (let k = 0; k <= n; k++) add(n ? lerp(s0, s1, k / n) : s0);
        if (!o.near && !o.center && s1 - s0 > 0.2) add(lerp(s0, s1, this.r()));
      }
    }
    c.sort((p, q) => q[0] - p[0]);
    let tries = o.tries ?? 10;
    for (const [, W, u] of c) {
      const p = W.pt(u), F = new Frame(p[0], p[1], W.yaw); F.W = W; F.u = u; F.inset = 0;
      F.top = Math.min(W.top(u - w / 2), W.top(u + w / 2), W.top(u));
      if (y1 > F.top + 0.1 && !o.noCeil) { if (--tries <= 0) break; continue; }
      if (test(F)) { if (o.mark !== false) { const pad = o.pad ?? 0.08; W.used.push({ u0: u - w / 2 - pad, u1: u + w / 2 + pad, y0, y1: o.full ? 99 : y1 }); } return F; }
      if (--tries <= 0) break;
    }
    return null;
  }
  /** Exact wall spot at u on wall W, or null. */
  wallAt(W, u, w, d, o = NONE) {
    const y0 = o.y0 ?? 0, y1 = o.h ?? 2.2, off = o.off ?? 0.06, dd = d + (o.front || 0);
    if (!this.spans(W, y0, y1, o).some(([a, b]) => u - w / 2 >= a - 1e-3 && u + w / 2 <= b + 1e-3)) return null;
    const p = W.pt(u), F = new Frame(p[0], p[1], W.yaw); F.W = W; F.u = u; F.inset = 0;
    F.top = Math.min(W.top(u - w / 2), W.top(u + w / 2), W.top(u));
    if (y1 > F.top + 0.1 && !o.noCeil) return null;
    if (!o.flat && !this.fits(F.X(0, off + dd / 2), F.Z(0, off + dd / 2), w, dd, F.yaw, { h: y1, wall: true, gap: o.gap ?? 0.04, clear: o.clear, noZone: o.noZone })) return null;
    if (o.mark !== false) W.used.push({ u0: u - w / 2 - (o.pad ?? 0.05), u1: u + w / 2 + (o.pad ?? 0.05), y0, y1: o.full ? 99 : y1 });
    return F;
  }
  /** Frame on the wall nearest (x,z) without reserving. */
  nearestWall(x, z) {
    if (this.round) { const a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a), F = new Frame(c * this.rad, s * this.rad, Math.atan2(-c, -s)); F.a = a; F.dist = this.rad - Math.hypot(x, z); return F; }
    let best = null, bd = Infinity;
    for (const W of this.walls) { const u = clamp(W.u(x, z), -W.len / 2, W.len / 2), p = W.pt(u), d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = new Frame(p[0], p[1], W.yaw); best.W = W; best.u = u; best.dist = d; } }
    return best;
  }

  // ------------------------------------------------------------------ emitting
  size(n) { const d = this.defs.get(n); return d ? d.size : [1, 1, 1]; }
  tintOf(n, t) {
    if (t) return t;
    switch (TINT.get(n)) {
      case 'w': return this.wood;
      case 'w2': return this.wood2;
      case 'c': return this.ca;
      case 'c2': return this.cb;
      case 'v': return this.r() < 0.6 ? this.ca : this.r() < 0.6 ? this.cb : this.cc;
      case 'k': return this.r() < 0.5 ? [0.42, 0.07, 0.06] : [0.1, 0.14, 0.32];
      case 'b': return this.brew && this.r() < 0.6 ? this.brew : this.pick(BREWS);
      case 'z': return this.pick(GLAZES);
      case 'p': return this.pick([[0.7, 0.12, 0.06], [0.5, 0.55, 0.15], [0.9, 0.45, 0.08], [0.5, 0.38, 0.22], [0.3, 0.45, 0.15], [0.35, 0.12, 0.25]]);
      case 'f': return this.pick([[0.8, 0.2, 0.15], [0.9, 0.7, 0.2], [0.9, 0.85, 0.75], [0.8, 0.45, 0.5], [0.45, 0.4, 0.8], [0.9, 0.5, 0.2]]);
      case 'm': return this.pick([[0.3, 0.8, 0.6], [0.4, 0.6, 1.0], [0.9, 0.6, 0.25]]);
      case 'l': return this.shade || [1, 0.68, 0.38];
      case 'owl': return this.pick([[0.8, 0.78, 0.72], [0.45, 0.32, 0.2], [0.5, 0.45, 0.4]]);
      case 'bk': return this.pick(BOOKS);
      case 'gl': return this.pick(GLASSWARE);
      default: return undefined;
    }
  }
  /** Place a prop (no fit test). o: {t tint, s scale, y, rot, solid, seat, so seatOpts, occ} */
  prop(n, x, z, yaw = 0, o) {
    const def = this.defs.get(n);
    if (!def) { this.R.W.warn('filler: unknown prop ' + n); return null; }
    const y = o?.y || 0, s = o?.s ?? 1;
    const opt = { tint: this.tintOf(n, o?.t), s, rot: o?.rot, solid: o?.solid, seat: o?.seat, seatOpts: o?.so };
    const it = this.R.prop(n, x, y, z, yaw, opt);
    this.tris += COST.get(n) || 300;
    if (def.seat && opt.seat !== false && !o?.so?.teacher) this.seats += Array.isArray(def.seat) ? def.seat.length : 1;
    if (y < 0.3 && o?.occ !== false) {
      const sc = typeof s === 'number' ? [s, s, s] : s, so = def.solid;
      if (so && so.r) this.occupy(x, z, so.r * 2 * sc[0], so.r * 2 * sc[0], yaw, def.size[1] * sc[1]);
      else if (so) { const oz = (so.z || 0) * sc[2]; this.occupy(x + Math.sin(yaw) * oz, z + Math.cos(yaw) * oz, so.w * sc[0], so.d * sc[2], yaw, def.size[1] * sc[1]); }
      else if (o?.occ || def.seat) { this.occupy(x, z, def.size[0] * sc[0], def.size[2] * sc[2], yaw, def.size[1] * sc[1]); if (!this.dry && !o?.rot) this.R.fx.blob(x, 0.006, z, Math.max(def.size[0], def.size[2]) * 0.65 * sc[0], 0.35); }
    }
    return it;
  }
  /** Prop in a frame. */
  put(F, n, lx, lz, yaw = 0, o) { return this.prop(n, F.X(lx, lz), F.Z(lx, lz), F.yaw + yaw, o); }
  /** Small item resting at height y. */
  item(n, x, y, z, yaw, o) { return this.prop(n, x, z, yaw ?? this.r() * TAU, { ...(o || NONE), y: Math.max(y, 0.0001), solid: false, seat: false, occ: false }); }
  on(F, n, lx, y, lz, yaw, o) { return this.item(n, F.X(lx, lz), y, F.Z(lx, lz), yaw === undefined ? this.r() * TAU : F.yaw + yaw, o); }
  /** Try to place a prop at or near (x,z). */
  try(n, x, z, yaw = 0, o = NONE) {
    const [w, h, d] = this.size(n), k = typeof o.s === 'number' ? o.s : 1;
    const fo = { h: h * k, gap: o.gap ?? 0.1, clear: o.clear, max: o.max ?? 0, edge: o.edge, noZone: o.noZone, step: o.step };
    const p = fo.max ? this.find(x, z, w * k, d * k, yaw, fo) : this.fits(x, z, w * k, d * k, yaw, fo) ? [x, z] : null;
    if (!p) return null;
    this.prop(n, p[0], p[1], yaw, { ...o, occ: true });
    return p;
  }
  tryIn(F, n, lx, lz, yaw = 0, o) { return this.try(n, F.X(lx, lz), F.Z(lx, lz), F.yaw + yaw, o); }
  /** Prop with its back to a wall. Returns the frame at the prop centre. */
  wprop(n, o = NONE) {
    const [w, h, d] = this.size(n), off = o.off ?? 0.07;
    const F = this.wall(w + (o.side || 0) * 2, d, { ...o, h: o.h ?? h, off });
    if (!F) return null;
    const G = F.sub(0, off + d / 2); G.wallF = F; G.top = F.top; G.w = w; G.d = d; G.h = h;
    this.prop(n, G.x, G.z, G.yaw, { t: o.t, so: o.so, seat: o.seat, occ: true });
    return G;
  }
  /** Reserve a group footprint and return its frame. */
  group(x, z, w, d, yaw, o = NONE) {
    const p = o.max === 0 ? (this.fits(x, z, w, d, yaw, o) ? [x, z] : null) : this.find(x, z, w, d, yaw, o);
    if (!p) return null;
    return this.claim(p[0], p[1], w, d, yaw, o);
  }
  claim(x, z, w, d, yaw, o = NONE) {
    const F = new Frame(x, z, yaw); F.w = w; F.d = d;
    F.b = this.occupy(x, z, w, d, yaw, o.h ?? 1);
    this.groups.push({ x, z, r: Math.max(w, d) / 2, w: o.weight ?? 1 });
    return F;
  }
  /** Wall-backed group: frame on the wall, footprint occupied. */
  wgroup(w, d, o = NONE) {
    const F = this.wall(w, d, o); if (!F) return null;
    F.w = w; F.d = d; F.b = this.occupy(F.X(0, d / 2 + 0.03), F.Z(0, d / 2 + 0.03), w, d, F.yaw, o.h ?? 2);
    this.groups.push({ x: F.b.x, z: F.b.z, r: Math.max(w, d) / 2, w: o.weight ?? 0.6 });
    return F;
  }
  solid(x, z, w, d, h, yaw = 0, o) { this.R.solid(x, z, w, d, h, yaw, o); if (o?.occ !== false) this.occupy(x, z, w, d, yaw, h); }
  solidIn(F, lx, lz, w, d, h, yaw = 0, o) { this.solid(F.X(lx, lz), F.Z(lx, lz), w, d, h, F.yaw + yaw, o); }
  post(x, z, r, h, o) { this.R.post(x, z, r, h, o); if (o?.occ !== false) this.occupy(x, z, r * 2, r * 2, 0, h); }
  seat(x, z, yaw, kind = 'chair', o) { this.R.seat(x, z, yaw, kind, o); if (!o?.teacher && kind !== 'stand') this.seats++; }
  seatIn(F, lx, lz, yaw, kind, o) { this.seat(F.X(lx, lz), F.Z(lx, lz), F.yaw + yaw, kind, o); }

  /** Geometry in a frame. cost is the estimated triangle count. */
  geo(F, fn, cost = 300, y = 0) {
    this.tris += cost;
    if (this.dry) return;
    const g = this.R.g;
    g.in(F.x, y, F.z, F.yaw, () => { fn(g, g.R, this.R.d); });
    g.reset();
  }
  det(F, fn, cost = 150, y = 0) {
    this.tris += cost;
    if (this.dry) return;
    const g = this.R.d;
    g.in(F.x, y, F.z, F.yaw, () => { fn(g, g.R); });
    g.reset();
  }
  raw(fn, cost = 200) { this.tris += cost; if (this.dry) return; fn(this.R.g, this.R.g.R, this.R.d, this.R.fx); this.R.g.reset(); this.R.d.reset(); }
  fx(F, fn) { if (this.dry) return; const f = this.R.fx; if (F) f.in(F.x, 0, F.z, F.yaw, () => fn(f)); else fn(f); }
  left() { return this.budget - this.tris; }
  rich(k = 0) { return this.tris + k < this.budget; }

  // ------------------------------------------------------------------ misc
  pick(a) { return a[(this.r() * a.length) | 0]; }
  chance(p) { return this.r() < p; }
  range(a, b) { return a + (b - a) * this.r(); }
  jit(a) { return (this.r() * 2 - 1) * a; }
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (this.r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  /** Count scaled by area and density. */
  n(per, lo = 0, hi = 99) { return clamp(Math.round((this.area / per) * this.dens), lo, hi); }
  cloth(k) { return k === undefined ? (this.r() < 0.55 ? this.ca : this.r() < 0.65 ? this.cb : this.cc) : [this.ca, this.cb, this.cc][k % 3]; }
  vary(t, a = 0.12) { return mul(t, 1 - this.r() * a); }
  /** Register a free surface spot for interactables. */
  top(x, y, z, r = 0.15) { this.tops.push({ x, y, z, r }); }
  topIn(F, lx, y, lz, r) { this.top(F.X(lx, lz), y, F.Z(lx, lz), r); }
  /** Orientation aligned with the room, facing a point. */
  faceSnap(x, z, tx = this.cx, tz = this.cz) { const a = yawTo(x, z, tx, tz); return this.round ? a : snap90(a); }
  /** Main axis frame: +Z along the long axis. */
  axis(yaw) {
    const F = new Frame(this.cx, this.cz, yaw);
    if (this.circ) { F.hw = F.hl = this.rad; return F; }
    const alongZ = Math.abs(Math.cos(yaw)) > 0.7;
    F.hw = (alongZ ? this.w : this.dp) / 2; F.hl = (alongZ ? this.dp : this.w) / 2;
    return F;
  }
  longYaw() { return (this.w >= this.dp ? HP : 0) + (this.r() < 0.5 ? PI : 0); }
}
const NONE = {};
const byU = (a, b) => a.u0 - b.u0;
const NONE_A = [];
