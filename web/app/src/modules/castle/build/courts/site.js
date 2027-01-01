// Spatial analysis of one courtyard: free space between buildings, paved region, clearances.
import { shapeSDF } from '../site.js';
import { TAU, clamp, lerp, sat, hash, segD, segT, frame2, circ, obb, shapeD, shapePts, polyD, fbm, yawTo } from './util.js';

/** Distance from a building footprint at ground level. */
function solidOf(b) {
  if (b.shape === 'round' && b.facets) {
    const n = b.facets, ph = Math.PI / n, ap = b.radius * Math.cos(Math.PI / n);
    return { b, x: b.center[0], z: b.center[1], R: b.radius, d: (x, z) => { const dx = x - b.center[0], dz = z - b.center[1]; const a = Math.atan2(dz, dx) - ph; const k = TAU / n; const m = ((((a % k) + k) % k) - k / 2); return Math.hypot(dx, dz) * Math.cos(m) - ap; } };
  }
  if (b.shape === 'round') return { b, x: b.center[0], z: b.center[1], R: b.radius, round: true, d: (x, z) => Math.hypot(x - b.center[0], z - b.center[1]) - b.radius };
  return { b, x: b.center[0], z: b.center[1], R: Math.hypot(b.size[0], b.size[1]) / 2, d: (x, z) => shapeSDF(b, x, z) };
}

export class Court {
  constructor(C, c, cfg) {
    this.C = C; this.c = c; this.cfg = cfg; this.id = c.id;
    [this.cx, this.cz] = c.center; this.R = c.radius; this.y = c.y;
    this.fy = c.y + 0.04; // paving surface
    this.seed = Math.floor(hash(c.center[0], c.center[1], 1.3) * 1000);
    this.rng = C.rng('court:' + c.id);
    const S = C.site, ext = (this.ext = cfg.ext || c.radius * 2 + 20);
    const cx = this.cx, cz = this.cz, y = this.y;

    // ---- solids
    this.solids = [];
    for (const b of S.solids) {
      if (b.underground || b.topY < y + 0.5 || b.minY > y + 8) continue;
      if (b.foundationY >= b.baseY && b.baseY > y + 3) continue;
      if (shapeSDF(b, cx, cz) > ext * 1.45) continue;
      const s = solidOf(b); s.B = C.B.get(b.id); s.pad = cfg.pad?.[b.id] ?? (s.B?.hero ? 2.6 : 0.6);
      this.solids.push(s);
    }
    // reserved masses from other generators
    this.zones = [];
    for (const e of S.extra) {
      if (e.court || e.y0 > y + 4 || e.y1 < y + 0.5) continue;
      if (shapeSDF(e, cx, cz) > ext * 1.45) continue;
      if (e.shape === 'round') { const s = solidOf(e); s.extra = e; s.pad = 0.7; this.solids.push(s); }
      else this.zones.push(e);
    }
    for (const o of cfg.blocks || []) this.solids.push({ b: { id: 'foreign' }, x: o.x, z: o.z, R: o.r, d: (x, z) => shapeD(o, x, z), pad: o.pad ?? 0.6, foreign: o });
    // rooms poking outside shells
    for (const r of C.plan.rooms) {
      if (r.virtual || r.outdoor || r.y > y + 6 || r.y + r.height < y + 0.5) continue;
      if (Math.abs(r.center[0] - cx) > ext * 1.5 + 30 || Math.abs(r.center[1] - cz) > ext * 1.5 + 30) continue;
      if (shapeSDF(r, cx, cz) > ext * 1.45) continue;
      const b = C.plan.buildingById[r.building];
      if (b && !b.underground && r.footprint.every((p) => shapeSDF(b, p[0], p[1]) < 0.3)) continue;
      if (r.footprint.every((p) => this.solids.some((s) => s.d(p[0], p[1]) < 0.3))) continue;
      const s = solidOf(r); s.room = r; s.pad = 0.5; this.solids.push(s);
    }

    // ---- corridors
    this.nav = []; this.keep = []; this.spokes = []; this.doors = [];
    for (const k of S.keep) {
      if (segD(cx, cz, k.a[0], k.a[2], k.b[0], k.b[2]) > ext * 1.5 + k.r) continue;
      if (Math.min(k.a[1], k.b[1]) > y + 8 || Math.max(k.a[1], k.b[1]) + k.h < y - 1) continue;
      const q = { ax: k.a[0], az: k.a[2], bx: k.b[0], bz: k.b[2], r: k.r, kind: k.kind, ref: k.ref, y: k.a[1], h: k.h };
      if (k.kind === 'link' || k.kind === 'bridge') { // only corridors that actually cross open ground matter
        let open = false; for (let i = 1; i < 8 && !open; i++) { const f = i / 8; if (this.wallD(lerp(q.ax, q.bx, f), lerp(q.az, q.bz, f)) > 0.8) open = true; }
        if (!open) continue;
      }
      this.keep.push(q);
      if (k.kind === 'nav' || k.kind === 'door' || k.kind === 'path' || k.kind === 'steps') this.nav.push(q);
      if (k.kind === 'nav' && Math.hypot(q.bx - cx, q.bz - cz) < 1) {
        const L = Math.hypot(q.ax - cx, q.az - cz);
        this.spokes.push({ x: q.ax, z: q.az, dx: (q.ax - cx) / L, dz: (q.az - cz) / L, len: L, door: k.ref, a: Math.atan2(q.ax - cx, q.az - cz) });
      }
    }
    this.spokes.sort((a, b) => a.a - b.a);
    // doors as actually built on facades
    for (const s of this.solids) {
      if (!s.B) continue;
      for (const F of s.B.F) for (const h of F.holes) {
        if (!h.door || h.gate || Math.abs(h.y - y) > 3) continue;
        const p = F.P(h.x, 0, 0), n = F.N(h.x), rise = h.y - F.gnd(h.x);
        const run = rise > 0.1 && rise < 3 ? 1.2 + Math.round(rise / 0.17) * 0.38 : 0.5;
        const w = (h.dop?.w || h.op.w) + 1.2;
        const d = { x: p[0], z: p[2], nx: n[0], nz: n[1], y: h.y, w, h: h.op.h, run, F, hole: h, door: h.door, yaw: yawTo(n[0], n[1]) };
        d.shape = obb(p[0] + n[0] * run / 2, p[2] + n[1] * run / 2, w / 2, run / 2, d.yaw);
        this.doors.push(d);
      }
    }
    for (const sp of this.spokes) sp.d = this.doors.find((d) => d.door === sp.door) || null;

    // low windows nearby
    this.wins = [];
    for (const s of this.solids) {
      if (!s.B) continue;
      for (const F of s.B.F) for (const h of F.holes) {
        if (h.door || h.y > y + 12) continue;
        const p = F.P(h.x, 0, 0), n = F.N(h.x);
        if (Math.hypot(p[0] - cx, p[2] - cz) > ext * 1.5) continue;
        this.wins.push({ x: p[0], z: p[2], nx: n[0], nz: n[1], y0: h.y, y1: h.y + h.op.h, hw: h.op.w / 2, see: !!h.win?.seeThrough, F, h });
      }
    }

    // ---- frame aligned to the dominant wall
    let yaw = cfg.yaw;
    if (yaw === undefined) {
      let best = 1e9; yaw = 0;
      for (const s of this.solids) { if (!s.B || s.b.shape !== 'rect') continue; const d = s.d(cx, cz) - (cfg.align === s.b.id ? 1000 : 0) - Math.max(...s.b.size) * 0.1; if (d < best) { best = d; yaw = s.b.yaw; } }
      yaw = ((((yaw + Math.PI / 4) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)) - Math.PI / 4;
    }
    this.F = frame2(cx, cz, yaw);

    this.taken = []; // occupied shapes
    this.items = []; // planned props
    this.cloisters = [];
    this.inlays = [];
    this.cams = [];
    for (const [k, v] of Object.entries(C.plan.viewpoints || {})) if (!v.interior && Math.hypot(v.position[0] - cx, v.position[2] - cz) < ext && Math.abs(v.position[1] - y) < 12) this.cams.push({ k, x: v.position[0], z: v.position[2], tx: v.target[0], tz: v.target[2] });
    this.lights = 0; this.lightMax = cfg.lights ?? 6; this.nSeat = 0;
    // nearest masses first so distance queries prune early
    this.solids.sort((a, b) => a.d(cx, cz) - b.d(cx, cz));
    this.buildRegion();
  }

  // ------------------------------------------------------------ queries
  wallD(x, z) { let m = 1e9; const S = this.solids; for (let i = 0; i < S.length; i++) { const s = S[i], dx = x - s.x, dz = z - s.z, lim = m + s.R; if (m < 1e8 && dx * dx + dz * dz > lim * lim) continue; const d = s.d(x, z); if (d < m) m = d; } return m; }
  /** Clearance from walls including their plinths and buttress allowance. */
  clearD(x, z) { let m = 1e9; const S = this.solids; for (let i = 0; i < S.length; i++) { const s = S[i], dx = x - s.x, dz = z - s.z, lim = m + s.R + s.pad; if (m < 1e8 && dx * dx + dz * dz > lim * lim) continue; const d = s.d(x, z) - s.pad; if (d < m) m = d; } return m; }
  nearest(x, z) { let m = 1e9, b = null; for (const s of this.solids) { const d = s.d(x, z); if (d < m) { m = d; b = s; } } return b; }
  navD(x, z) { let m = 1e9; const A = this.nav; for (let i = 0; i < A.length; i++) { const k = A[i], d = segD(x, z, k.ax, k.az, k.bx, k.bz) - k.r; if (d < m) m = d; } return m; }
  /** Distance to the centre line of the nearest walking route. */
  routeD(x, z) { let m = 1e9; const A = this.nav; for (let i = 0; i < A.length; i++) { const k = A[i]; if (k.kind === 'door') continue; const d = segD(x, z, k.ax, k.az, k.bx, k.bz); if (d < m) m = d; } return m; }
  zoneD(x, z) { let m = 1e9; for (const e of this.zones) { const dx = x - e.center[0], dz = z - e.center[1], lim = m + (e.size[0] + e.size[1]) * 0.5; if (m < 1e8 && dx * dx + dz * dz > lim * lim) continue; const d = shapeSDF(e, x, z); if (d < m) m = d; } return m; }
  takenD(x, z) { let m = 1e9; const A = this.taken; for (let i = 0; i < A.length; i++) { const o = A[i], dx = x - o.x, dz = z - o.z, lim = m + o.r; if (m < 1e8 && dx * dx + dz * dz > lim * lim) continue; const d = shapeD(o, x, z); if (d < m) m = d; } return m; }
  ground(x, z) { return this.C.terrain.heightAt(x, z); }
  /** Window whose outlook is blocked by a cylinder. */
  window(x, z, r, h, reach = 3, all = false) {
    const y1 = this.y + h;
    for (const w of this.wins) {
      if (w.y0 > y1 - 0.1 || (!w.see && !all)) continue;
      const dx = x - w.x, dz = z - w.z, out = dx * w.nx + dz * w.nz; if (out < -r || out > reach + r) continue;
      if (Math.abs(dx * w.nz - dz * w.nx) < w.hw + r + 0.2) return w;
    }
    return null;
  }

  // ------------------------------------------------------------ region
  buildRegion() {
    const cfg = this.cfg, F = this.F, cs = (this.cs = cfg.cell || 1);
    const n = (this.n = Math.ceil((this.ext * 2) / cs) | 1), N = n + 1;
    this.N = N; this.o = (-n * cs) / 2;
    const fld = (this.fld = new Float32Array(N * N)), wd = (this.wd = new Float32Array(N * N)), bnd = (this.bnd = new Float32Array(N * N));
    const env = cfg.env || { r: this.R * 2.2 };
    const spokes = this.spokes, reach = env.r ?? 1e9;
    const T = this.C.site, tol = env.tol ?? 0.35;
    const envF = (x, z, lx, lz) => {
      let d = reach - Math.hypot(lx, lz);
      if (env.box) { const [a, b, c, e] = env.box; d = Math.min(d, lx - a, lz - b, c - lx, e - lz); }
      if (env.poly) d = Math.min(d, -polyD(x, z, env.poly));
      if (env.wobble) d += fbm(x * 0.08, z * 0.08, this.seed) * env.wobble;
      if (env.fn && d > -4) d = env.fn(x, z, d, this);
      if (env.paths !== false && d < (env.pathW ?? 2.6)) for (const s of spokes) { const w = env.pathW ?? 2.6; d = Math.max(d, w - segD(x, z, this.cx, this.cz, s.x, s.z)); if (s.d) d = Math.max(d, -shapeD(s.d.shape, x, z) + 1.2); }
      return d;
    };
    this.envF = envF;
    const checkT = !!env.terrain;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const lx = this.o + i * cs, lz = this.o + j * cs, x = F.x + lx * F.c + lz * F.s, z = F.z - lx * F.s + lz * F.c, k = j * N + i;
      const w = this.wallD(x, z); wd[k] = w;
      let b = envF(x, z, lx, lz);
      if (checkT && b > -3 && w > -1) { const h = T.ground(x, z) - this.y; if (Math.abs(h) > tol * 0.5) b = Math.min(b, (tol - Math.abs(h)) * 4); }
      if (i === 0 || j === 0 || i === n || j === n) b = Math.min(b, -0.5);
      bnd[k] = b; fld[k] = Math.min(w + 0.35, b);
    }
    // flood fill from the centre
    const seen = (this.seen = new Uint8Array(N * N)), q = new Int32Array(N * N); let qh = 0, qt = 0;
    const c0 = ((n >> 1) * N) + (n >> 1);
    seen[c0] = 1; q[qt++] = c0; if (fld[c0] <= 0) fld[c0] = 0.5;
    while (qh < qt) {
      const k = q[qh++], i = k % N;
      if (i > 0 && !seen[k - 1] && fld[k - 1] > 0) { seen[k - 1] = 1; q[qt++] = k - 1; }
      if (i < n && !seen[k + 1] && fld[k + 1] > 0) { seen[k + 1] = 1; q[qt++] = k + 1; }
      if (k >= N && !seen[k - N] && fld[k - N] > 0) { seen[k - N] = 1; q[qt++] = k - N; }
      if (k < N * n && !seen[k + N] && fld[k + N] > 0) { seen[k + N] = 1; q[qt++] = k + N; }
    }
    let i0 = N, i1 = 0, j0 = N, j1 = 0, sx = 0, sz = 0;
    for (let k = 0; k < N * N; k++) {
      if (seen[k]) { const i = k % N, j = (k / N) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; sx += i; sz += j; }
      else if (fld[k] > 0) fld[k] = -0.3;
    }
    if (checkT || env.fn) { // restore a true distance to irregular open edges
      const far = 1e3, D = new Float32Array(N * N); for (let k = 0; k < N * N; k++) D[k] = bnd[k] > 0 ? far : 0;
      const s1 = cs, s2 = cs * 1.414;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; let d = D[k]; if (!d) continue; if (i > 0) d = Math.min(d, D[k - 1] + s1); if (j > 0) { d = Math.min(d, D[k - N] + s1); if (i > 0) d = Math.min(d, D[k - N - 1] + s2); if (i < n) d = Math.min(d, D[k - N + 1] + s2); } D[k] = d; }
      for (let j = n; j >= 0; j--) for (let i = n; i >= 0; i--) { const k = j * N + i; let d = D[k]; if (!d) continue; if (i < n) d = Math.min(d, D[k + 1] + s1); if (j < n) { d = Math.min(d, D[k + N] + s1); if (i < n) d = Math.min(d, D[k + N + 1] + s2); if (i > 0) d = Math.min(d, D[k + N - 1] + s2); } D[k] = d; }
      for (let k = 0; k < N * N; k++) if (seen[k] && D[k] < bnd[k] && bnd[k] > 0.5) { bnd[k] = Math.max(0.5, Math.min(bnd[k], D[k] - 0.5 * cs)); fld[k] = Math.min(fld[k], bnd[k]); }
    }
    this.bb = [Math.max(0, i0 - 1), Math.max(0, j0 - 1), Math.min(n, i1 + 1), Math.min(n, j1 + 1)];
    this.area = qt * cs * cs;
    this.mid = F.w(this.o + (sx / qt) * cs, this.o + (sz / qt) * cs);
  }
  sample(A, x, z, out = -10) {
    const F = this.F, dx = x - F.x, dz = z - F.z, fx = (dx * F.c - dz * F.s - this.o) / this.cs, fz = (dx * F.s + dz * F.c - this.o) / this.cs, N = this.N;
    if (fx < 0 || fz < 0 || fx >= N - 1 || fz >= N - 1) return out;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v;
  }
  inside(x, z, m = 0) { return this.sample(this.fld, x, z) > m; }
  /** Distance to the open (unwalled) edge of the paving. */
  edgeD(x, z) { return this.sample(this.bnd, x, z); }

  /** Iso-contours of a grid field as world polylines. Inside (positive) lies on the left of travel in (x,z)? */
  contours(A, iso = 0) {
    const N = this.N, [i0, j0, i1, j1] = this.bb, cs = this.cs, o = this.o;
    const pts = new Map(), next = new Map();
    const E = (i, j, dir) => { // dir 0: horizontal edge (i,j)-(i+1,j); 1: vertical
      const key = (j * N + i) * 2 + dir;
      if (!pts.has(key)) { const a = A[j * N + i] - iso, b = A[dir ? (j + 1) * N + i : j * N + i + 1] - iso, t = clamp(a / (a - b), 0.001, 0.999); pts.set(key, dir ? [o + i * cs, o + (j + t) * cs] : [o + (i + t) * cs, o + j * cs]); }
      return key;
    };
    for (let j = Math.max(0, j0 - 1); j < Math.min(N - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(N - 1, i1 + 1); i++) {
      const k = j * N + i, a = A[k] > iso, b = A[k + 1] > iso, c = A[k + N + 1] > iso, d = A[k + N] > iso;
      const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (code === 0 || code === 15) continue;
      // walk cell boundary a->b->c->d; segments go from an exit edge to an entry edge
      const cor = [a, b, c, d], ed = [() => E(i, j, 0), () => E(i + 1, j, 1), () => E(i, j + 1, 0), () => E(i, j, 1)];
      const ex = [], en = [];
      for (let e = 0; e < 4; e++) { const p = cor[e], q = cor[(e + 1) % 4]; if (p && !q) ex.push(e); else if (!p && q) en.push(e); }
      for (const e of ex) { let f = (e + 1) % 4; while (!en.includes(f)) f = (f + 1) % 4; if (ex.length === 2) { /* saddle: keep inside corners separate */ f = (e + 3) % 4; } next.set(ed[e](), ed[f]()); }
    }
    const loops = [], used = new Set();
    for (const s of next.keys()) {
      if (used.has(s)) continue;
      const L = []; let k = s;
      while (k !== undefined && !used.has(k)) { used.add(k); const p = pts.get(k); L.push(this.F.w(p[0], p[1])); k = next.get(k); }
      if (L.length > 3) loops.push(L);
    }
    return loops;
  }

  // ------------------------------------------------------------ placement
  /** Is a footprint acceptable for a prop of height h? */
  ok(o, h = 1, opt = {}) {
    const nav = opt.nav ?? 0.3, gap = opt.gap ?? 0.4, wall = opt.wall ?? 0.3, core = opt.core ?? 5.2;
    if (shapeD(o, this.cx, this.cz) < core) return false;
    const pts = o.hx === undefined ? [[o.x, o.z]] : shapePts(o, 1), r = o.hx === undefined ? o.r : 0;
    for (const [x, z] of pts) {
      if (!opt.outside && !this.inside(x, z, r + (opt.edge ?? 0.3))) return false;
      if (this.navD(x, z) < r + nav) return false;
      if (this.clearD(x, z) < r + wall) return false;
      if (this.zones.length && !opt.zone && this.zoneD(x, z) < r + 0.3) return false;
    }
    for (const t of this.taken) {
      if (Math.hypot(t.x - o.x, t.z - o.z) > t.r + o.r + gap) continue;
      if (o.hx === undefined && t.hx === undefined) return false;
      if (shapeD(t, o.x, o.z) < gap || shapeD(o, t.x, t.z) < gap) return false;
      for (const p of (o._p ||= shapePts(o, 0.8))) if (shapeD(t, p[0], p[1]) < gap) return false;
      for (const p of (t._p ||= shapePts(t, 0.8))) if (shapeD(o, p[0], p[1]) < gap) return false;
    }
    for (const d of this.doors) if (Math.hypot(d.x - o.x, d.z - o.z) < o.r + 8) { if (shapeD(d.shape, o.x, o.z) < (o.hx === undefined ? r : Math.min(o.hx, o.hz)) + 0.8) return false; for (const p of pts) if (shapeD(d.shape, p[0], p[1]) < 0.8) return false; }
    for (const k of this.keep) {
      if (k.kind === 'nav' || k.kind === 'door' || k.kind === 'path') continue;
      if (k.y > this.y + h + 0.5) continue;
      for (const [x, z] of pts) if (segD(x, z, k.ax, k.az, k.bx, k.bz) < k.r + r + 0.3) return false;
    }
    for (const c of this.cams) {
      if (shapeD(o, c.x, c.z) < 3) return false;
      if (h > 1.2 && !opt.hero) { const L = Math.hypot(c.tx - c.x, c.tz - c.z), ex = c.x + ((c.tx - c.x) / L) * 10, ez = c.z + ((c.tz - c.z) / L) * 10; if (segD(o.x, o.z, c.x, c.z, ex, ez) < o.r + 2.5) return false; }
    }
    if (this.sight && h > 1.2 && !opt.hero) { const s = this.sight; if (segD(o.x, o.z, s[0], s[1], s[2], s[3]) < o.r + s[4]) return false; }
    if (h > 1.3 && this.window(o.x, o.z, o.hx === undefined ? r : Math.max(o.hx, o.hz) * 0.8, h, opt.reach ?? 4)) return false;
    if (h > 2.5 && this.window(o.x, o.z, Math.min(o.r, 1.5), h, 2.2, true)) return false;
    if (this.cfg.avoid && this.cfg.avoid(o.x, o.z, o.r, this)) return false;
    if (this.C.plan.insideInterior(o.x, this.y + 1, o.z, 0.3)) return false;
    return true;
  }
  /** Find the nearest acceptable spot to (x,z). mk(x,z) -> shape. */
  find(x, z, mk, h, opt = {}) {
    let o = mk(x, z); if (this.ok(o, h, opt)) return o;
    const max = opt.search ?? 6, st = opt.step ?? 0.75;
    for (let r = st; r <= max; r += st) {
      const n = Math.max(8, Math.round((TAU * r) / (st * 1.5))), ph = hash(x, z, r) * TAU;
      for (let i = 0; i < n; i++) { const a = ph + (i / n) * TAU; o = mk(x + Math.cos(a) * r, z + Math.sin(a) * r); if (this.ok(o, h, opt)) return o; }
    }
    return null;
  }
  take(o, h, reserve = true) {
    o.h = h; this.taken.push(o);
    if (reserve) {
      const e = o.hx === undefined ? { center: [o.x, o.z], radius: o.r } : { center: [o.x, o.z], size: [o.hx * 2, o.hz * 2], yaw: o.yaw };
      this.C.site.occupy({ ...e, y0: this.y - 1, y1: this.y + Math.max(h, 1.5) + 0.5, court: this.id });
    }
    return o;
  }
  /** Keep tall props placed from now on out of a viewpoint's foreground. */
  clearSight(x, z, tx, tz, len = 10, w = 2.6) { const l = Math.hypot(tx - x, tz - z) || 1; this.sight = [x, z, x + ((tx - x) / l) * len, z + ((tz - z) / l) * len, w]; }
  faceCentre(x, z) { return yawTo(this.cx - x, this.cz - z); }
  /** Yaw facing away from the nearest wall. */
  faceOut(x, z) { const e = 0.5, dx = this.wallD(x + e, z) - this.wallD(x - e, z), dz = this.wallD(x, z + e) - this.wallD(x, z - e); return yawTo(dx, dz); }

  /** Angular gaps between spokes, widest first. */
  gaps() {
    const A = this.spokes.map((s) => s.a); if (!A.length) return [{ a: 0, w: TAU }];
    const out = [];
    for (let i = 0; i < A.length; i++) { const a = A[i], b = i + 1 < A.length ? A[i + 1] : A[0] + TAU; out.push({ a: (a + b) / 2, w: b - a, a0: a, a1: b }); }
    return out.sort((p, q) => q.w - p.w);
  }
  polar(a, r) { return [this.cx + Math.sin(a) * r, this.cz + Math.cos(a) * r]; }

  /** Planar facades bordering the court, with the span that faces it. */
  walls(minLen = 6) {
    if (this._walls) return this._walls.filter((w) => w.u1 - w.u0 >= minLen);
    const out = [];
    for (const s of this.solids) {
      if (!s.B) continue;
      for (const F of s.B.F) {
        if (F.round) continue;
        const [, d] = F.locate(this.cx, this.cz); if (d < 1) continue;
        let run = null;
        const flush = () => { if (run && run[1] - run[0] >= 3) out.push({ F, B: s.B, s, u0: run[0], u1: run[1], d }); run = null; };
        for (let u = 0.25; u < F.len; u += 0.5) {
          const p = F.P(u, 0, 1.5), good = this.inside(p[0], p[2]) && this.wallD(p[0], p[2]) > 0.6;
          if (good) { if (!run) run = [u - 0.25, u + 0.25]; else run[1] = u + 0.25; } else flush();
        }
        flush();
      }
    }
    this._walls = out;
    return out.filter((w) => w.u1 - w.u0 >= minLen);
  }
}

/** Douglas-Peucker simplification of a polyline. */
export function simplify(P, tol = 0.15) {
  if (P.length < 3) return P;
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const d = segD(P[i][0], P[i][1], P[a][0], P[a][1], P[b][0], P[b][1]); if (d > m) { m = d; mi = i; } }
    if (m > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return P.filter((_, i) => keep[i]);
}
export function simplifyLoop(L, tol = 0.15) {
  let far = 0, m = 0; for (let i = 1; i < L.length; i++) { const d = Math.hypot(L[i][0] - L[0][0], L[i][1] - L[0][1]); if (d > m) { m = d; far = i; } }
  const A = simplify(L.slice(0, far + 1), tol), B = simplify([...L.slice(far), L[0]], tol);
  return [...A, ...B.slice(1, -1)];
}
export { circ, obb, segT, lerp, sat };
