// Collision-aware helpers: clearance probes and lazy per-room walk grids for furnished interiors.

// shells and door leaves are not obstacles for route planning (crowds open doors themselves)
const isShell = (c) => typeof c.tag === 'string' && (c.tag.startsWith('shell:') || c.tag.includes(':door:') || c.tag.startsWith('int:stair:'));
const rayOpt = { terrain: false, mask: 1 | 4 | 8, filter: (c) => !c.dynamic && c.type !== 'ramp' && !isShell(c) };
const now = () => performance.now();
const MASK = 1 | 4 | 8;
const _lo = [0, 0, 0], _hi = [0, 0, 0], _o = [0, 0, 0], _d = [0, 0, 0];

/** Colliders gathered once around a probe, so that its many samples need not search the world again. */
class Scope {
  constructor(C, x0, y0, z0, x1, y1, z1, bin) {
    this.x0 = x0; this.y0 = y0; this.z0 = z0; this.x1 = x1; this.y1 = y1; this.z1 = z1;
    const L = C.query([x0, y0, z0], [x1, y1, z1], MASK, []);
    const all = (this.all = []), solid = (this.solid = []), walk = (this.walk = []);
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      if (isShell(c)) continue;
      all.push(c);
      if (!c.dynamic && c.type !== 'ramp') solid.push(c);
      if (c.walkable) walk.push(c);
    }
    this.bins = null;
    if (bin && all.length > 12) {
      // coarse buckets for room-sized scopes
      this.bs = 2; this.bx = Math.ceil((x1 - x0) / 2) + 1; this.bz = Math.ceil((z1 - z0) / 2) + 1;
      this.bins = new Array(this.bx * this.bz).fill(null);
      for (const c of all) {
        const i0 = Math.max(0, Math.floor((c.min[0] - x0 - 0.5) / 2)), i1 = Math.min(this.bx - 1, Math.floor((c.max[0] - x0 + 0.5) / 2));
        const j0 = Math.max(0, Math.floor((c.min[2] - z0 - 0.5) / 2)), j1 = Math.min(this.bz - 1, Math.floor((c.max[2] - z0 + 0.5) / 2));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (this.bins[j * this.bx + i] ||= []).push(c);
      }
    }
  }
  holds(x0, y0, z0, x1, y1, z1) { return x0 >= this.x0 && z0 >= this.z0 && y0 >= this.y0 && x1 <= this.x1 && z1 <= this.z1 && y1 <= this.y1; }
  at(x, z) { return this.bins[Math.floor((z - this.z0) / 2) * this.bx + Math.floor((x - this.x0) / 2)] || NONE; }
}
const NONE = [], _e = [0, 0, 0];

/** Entry distance of a ray into a collider, or Infinity. Mirrors the collision world's own test. */
function rayT(c, ox, oy, oz, dx, dy, dz, maxT) {
  const px = ox - c.center[0], py = oy - c.center[1], pz = oz - c.center[2];
  if (c.type === 'sphere') {
    const b = px * dx + py * dy + pz * dz, disc = b * b - (px * px + py * py + pz * pz - c.radius * c.radius);
    if (disc < 0) return Infinity; const t = -b - Math.sqrt(disc);
    return t < 0 || t > maxT ? Infinity : t;
  }
  if (c.type === 'cylinder') {
    let best = Infinity;
    const a = dx * dx + dz * dz, b = px * dx + pz * dz, disc = b * b - a * (px * px + pz * pz - c.radius * c.radius);
    if (a > 1e-12 && disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; if (t >= 0 && t <= maxT && Math.abs(py + dy * t) <= c.halfHeight) best = t; }
    if (Math.abs(dy) > 1e-9) { const s = dy > 0 ? -1 : 1, t = (s * c.halfHeight - py) / dy; if (t >= 0 && t <= maxT && t < best && Math.hypot(px + dx * t, pz + dz * t) <= c.radius) best = t; }
    return best;
  }
  const H = c.half;
  let t0 = -Infinity, t1 = maxT, a, b, k;
  const lx = px * c.cos - pz * c.sin, ux = dx * c.cos - dz * c.sin;
  if (Math.abs(ux) < 1e-12) { if (Math.abs(lx) > H[0]) return Infinity; }
  else { a = (-H[0] - lx) / ux; b = (H[0] - lx) / ux; if (a > b) { k = a; a = b; b = k; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity; }
  if (Math.abs(dy) < 1e-12) { if (Math.abs(py) > H[1]) return Infinity; }
  else { a = (-H[1] - py) / dy; b = (H[1] - py) / dy; if (a > b) { k = a; a = b; b = k; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity; }
  const lz = px * c.sin + pz * c.cos, uz = dx * c.sin + dz * c.cos;
  if (Math.abs(uz) < 1e-12) { if (Math.abs(lz) > H[2]) return Infinity; }
  else { a = (-H[2] - lz) / uz; b = (H[2] - lz) / uz; if (a > b) { k = a; a = b; b = k; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity; }
  return t0 < 0 ? Infinity : t0;
}

export class Space {
  constructor(collision, plan) {
    this.C = collision ? collision.world || collision : null;
    this.plan = plan; this.q = []; this.grids = new Map(); this.roomHas = new Map();
    this.budget = 0; this.spent = 0; this.limit = 1.2;
    this.scope = null; this.job = null;
  }
  /** Per-frame allowance for collision probing. */
  frame(ms = 1.2) { this.spent = 0; this.limit = ms; }
  get busy() { return this.spent > this.limit; }
  get live() { return !!this.C && this.C.colliders && this.C.colliders.size > 0; }

  /** Does this room have real interior collision? */
  solid(room) {
    if (!room || !this.live) return false;
    let v = this.roomHas.get(room.id);
    if (v !== undefined) return v;
    const b = room.bounds;
    const L = this.C.query([b.min[0], room.y - 0.6, b.min[2]], [b.max[0], room.y + 0.3, b.max[2]], MASK, this.q);
    v = L.some((c) => !isShell(c) && c.max[1] > room.y - 0.5 && c.min[1] < room.y + 0.2);
    if (!v && this.C.groundProviders.length) { for (const g of this.C.groundProviders) { const h = g(room.center[0], room.center[1], room.y + 0.5); if (Math.abs(h - room.y) < 0.6) { v = true; break; } } }
    this.roomHas.set(room.id, v);
    return v;
  }

  _open(p, q, m) {
    const x0 = Math.min(p[0], q[0]) - m, x1 = Math.max(p[0], q[0]) + m, z0 = Math.min(p[2], q[2]) - m, z1 = Math.max(p[2], q[2]) + m;
    const y0 = Math.min(p[1], q[1]) - 1.1, y1 = Math.max(p[1], q[1]) + 1.7;
    if (this.scope && !this.scope.bins && this.scope.holds(x0, y0, z0, x1, y1, z1)) return this.scope;
    const prev = this.scope;
    this.scope = new Scope(this.C, x0, y0, z0, x1, y1, z1, false);
    return prev;
  }
  /** Gather the colliders around a room once while it is being furnished. */
  openRoom(room) {
    const b = room.bounds;
    this.scope = this.live && b ? new Scope(this.C, b.min[0] - 3, room.y - 1.5, b.min[2] - 3, b.max[0] + 3, room.y + 2.5, b.max[2] + 3, true) : null;
  }
  closeRoom() { this.scope = null; }

  floor(x, y, z) {
    const C = this.C, G = C.groundProviders; let best = -Infinity;
    for (let i = 0; i < G.length; i++) { const h = G[i](x, z, y + 0.6); if (h > best && h <= y + 0.6) best = h; }
    const S = this.scope;
    if (S && S.holds(x, y - 1, z, x, y + 0.6, z)) {
      const L = S.bins ? S.at(x, z) : S.walk;
      for (let i = 0; i < L.length; i++) {
        const c = L[i];
        if (c.max[0] < x || c.min[0] > x || c.max[2] < z || c.min[2] > z || c.max[1] < y - 1 || c.min[1] > y + 0.6 || !c.walkable) continue;
        const h = C.topAt(c, x, z); if (h <= y + 0.6 && h > best) best = h;
      }
      return best;
    }
    _lo[0] = x; _lo[1] = y - 1; _lo[2] = z; _hi[0] = x; _hi[1] = y + 0.6; _hi[2] = z;
    const L = C.query(_lo, _hi, MASK, this.q);
    for (const c of L) { if (!c.walkable || isShell(c)) continue; const h = C.topAt(c, x, z); if (h <= y + 0.6 && h > best) best = h; }
    return best;
  }

  blocked(x, y, z, r = 0.3) {
    const S = this.scope;
    let L, scoped = false;
    if (S && (r <= 0.5 || !S.bins) && S.holds(x - r, y + 0.45, z - r, x + r, y + 1.6, z + r)) { L = S.bins ? S.at(x, z) : S.solid; scoped = true; }
    else { _lo[0] = x - r; _lo[1] = y + 0.45; _lo[2] = z - r; _hi[0] = x + r; _hi[1] = y + 1.6; _hi[2] = z + r; L = this.C.query(_lo, _hi, MASK, this.q); }
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      if (c.max[1] < y + 0.45) continue;
      if (scoped) { if (c.max[0] < x - r || c.min[0] > x + r || c.max[2] < z - r || c.min[2] > z + r || c.min[1] > y + 1.6 || c.type === 'ramp' || c.dynamic) continue; }
      else if (c.type === 'ramp' || c.dynamic || isShell(c)) continue;
      const dx = x - c.center[0], dz = z - c.center[2];
      if (c.type === 'cylinder' || c.type === 'sphere') { if (dx * dx + dz * dz < (c.radius + r) ** 2) return true; continue; }
      const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      const ex = Math.max(Math.abs(lx) - c.half[0], 0), ez = Math.max(Math.abs(lz) - c.half[2], 0);
      if (ex * ex + ez * ez < r * r || (ex === 0 && ez === 0)) return true;
    }
    return false;
  }

  ray(p, q, h = 1.0) {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz);
    if (l < 0.05) return l;
    const S = this.scope;
    if (S && !S.bins) {
      const ox = p[0], oy = p[1] + h, oz = p[2], ux = dx / l, uy = dy / l, uz = dz / l, L = S.solid;
      const x0 = Math.min(ox, q[0]) - 0.05, x1 = Math.max(ox, q[0]) + 0.05, y0 = Math.min(oy, q[1] + h) - 0.05, y1 = Math.max(oy, q[1] + h) + 0.05, z0 = Math.min(oz, q[2]) - 0.05, z1 = Math.max(oz, q[2]) + 0.05;
      if (S.holds(x0, y0, z0, x1, y1, z1)) {
        let best = l;
        for (let i = 0; i < L.length; i++) {
          const c = L[i], a = c.min, b = c.max;
          if (b[0] < x0 || a[0] > x1 || b[2] < z0 || a[2] > z1 || b[1] < y0 || a[1] > y1) continue;
          const t = rayT(c, ox, oy, oz, ux, uy, uz, best);
          if (t < best) best = t;
        }
        return best;
      }
    }
    _o[0] = p[0]; _o[1] = p[1] + h; _o[2] = p[2]; _d[0] = dx / l; _d[1] = dy / l; _d[2] = dz / l;
    const hit = this.C.raycast(_o, _d, l, rayOpt);
    return hit ? hit.distance : l;
  }

  /** Straight walk is free of obstacles and has floor under it. */
  clear(p, q, r = 0.3, skipEnds = 0) { const t = now(); const prev = this._open(p, q, r + 0.1); const v = this._clear(p, q, r, skipEnds); this.scope = prev; this.spent += now() - t; return v; }
  halfWidth(p, q, max) { const t = now(); const prev = this._open(p, q, max + 0.6); const v = this._halfWidth(p, q, max); this.scope = prev; this.spent += now() - t; return v; }
  route(room, p, q) { const t = now(); const v = this._route(room, p, q); this.spent += now() - t; return v; }
  _clear(p, q, r = 0.3, skipEnds = 0) {
    const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
    if (l < 0.3) return true;
    // one ray first rejects most blocked lines cheaply
    if (l - 2 * skipEnds > 0.5) { const u0 = skipEnds / l, u1 = 1 - u0; const a = [p[0] + dx * u0, p[1], p[2] + dz * u0], b = [p[0] + dx * u1, q[1], p[2] + dz * u1]; if (this.ray(a, b, 1.0) < l - 2 * skipEnds - 0.01) return false; }
    const n = Math.ceil(l / 0.5);
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * l; if (s < skipEnds || s > l - skipEnds) continue;
      const u = i / n, x = p[0] + dx * u, y = p[1] + (q[1] - p[1]) * u, z = p[2] + dz * u;
      if (this.blocked(x, y, z, r)) return false;
      if ((i & 3) === 1 && Math.abs(this.floor(x, y, z) - y) > 0.5) return false;
    }
    return true;
  }

  /** Usable half width along segment p->q, up to max. */
  _halfWidth(p, q, max) {
    const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
    if (l < 0.5) return max;
    const rx = -dz / l, rz = dx / l;
    let w = max;
    const n = Math.max(1, Math.min(5, Math.round(l / 5)));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, c = [p[0] + dx * u, p[1] + (q[1] - p[1]) * u, p[2] + dz * u];
      const hasFloor = Math.abs(this.floor(c[0], c[1], c[2]) - c[1]) < 0.45;
      for (const s of [-1, 1]) {
        w = Math.min(w, this._side(c, rx * s, rz * s, w, hasFloor));
        if (w <= 0.05) return 0.05;
      }
    }
    return Math.max(0.05, w);
  }
  _side(c, sx, sz, w, hasFloor) {
    const e = _e; e[0] = c[0] + sx * (w + 0.4); e[1] = c[1]; e[2] = c[2] + sz * (w + 0.4);
    let d = this.ray(c, e, 0.6); if (d > 0.6) d = Math.min(d, this.ray(c, e, 1.2));
    w = Math.min(w, d - 0.4);
    // floor must continue sideways (galleries, ledges)
    if (hasFloor && w > 0.5 && Math.abs(this.floor(c[0] + sx * w, c[1], c[2] + sz * w) - c[1]) > 0.45) for (let k = 0.5; k <= w + 0.01; k += 0.5) if (Math.abs(this.floor(c[0] + sx * k, c[1], c[2] + sz * k) - c[1]) > 0.45) { w = k - 0.4; break; }
    return Math.max(0.05, w);
  }
  /** Free room either side of a segment: [right, left] in the direction p->q. */
  sides(p, q, max) {
    const t = now();
    const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
    let R = max, L = max;
    if (l >= 0.5) {
      const prev = this._open(p, q, max + 0.6);
      const rx = -dz / l, rz = dx / l, n = Math.max(1, Math.min(5, Math.round(l / 5)));
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, c = [p[0] + dx * u, p[1] + (q[1] - p[1]) * u, p[2] + dz * u];
        const hasFloor = Math.abs(this.floor(c[0], c[1], c[2]) - c[1]) < 0.45;
        R = Math.min(R, this._side(c, rx, rz, R, hasFloor)); L = Math.min(L, this._side(c, -rx, -rz, L, hasFloor));
      }
      this.scope = prev;
    }
    this.spent += now() - t;
    return [R, L];
  }
  /** Cached half width for a shared shortcut. */
  halfWidthCached(p, q, max) {
    let a = (Math.round(p[0] * 4) + 16384) * 32768 + Math.round(p[2] * 4) + 16384, b = (Math.round(q[0] * 4) + 16384) * 32768 + Math.round(q[2] * 4) + 16384;
    if (a > b) { const t = a; a = b; b = t; }
    const key = a + '|' + b + '|' + Math.round(p[1] * 4);
    const C = (this.wcache ||= new Map());
    let v = C.get(key);
    if (v === undefined) { if (this.busy) return -1; v = this.halfWidth(p, q, 2.6); if (C.size > 20000) C.clear(); C.set(key, v); }
    return Math.min(max, v);
  }

  // ---------------------------------------------------------------- per-room grids
  grid(room) {
    const g = this.grids.get(room.id);
    if (g) return g;
    const job = this.job && this.job.g.room === room ? this.job : this._gridJob(room);
    if (job === this.job) this.job = null;
    this._gridStep(job, Infinity);
    return job.g;
  }
  _gridJob(room) {
    const b = room.bounds, ext = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]);
    const cell = Math.max(0.45, ext / 90), x0 = b.min[0] - 0.5, z0 = b.min[2] - 0.5;
    const nx = Math.ceil((b.max[0] - b.min[0] + 1) / cell) + 1, nz = Math.ceil((b.max[2] - b.min[2] + 1) / cell) + 1;
    const free = new Uint8Array(nx * nz), y = room.y;
    const scope = new Scope(this.C, x0 - 1, y - 1.1, z0 - 1, x0 + nx * cell + 1, y + 1.7, z0 + nz * cell + 1, true);
    return { g: { x0, z0, cell, nx, nz, free, y, room }, scope, row: 0 };
  }
  /** Advance a grid build row by row until the deadline. Returns true when finished. */
  _gridStep(job, until) {
    const g = job.g, { x0, z0, cell, nx, nz, free, y, room } = g, sdf = this.plan.geom.shapeSDF;
    const prev = this.scope; this.scope = job.scope;
    let done = true;
    while (job.row < nz * 2) {
      if (until !== Infinity && now() > until) { done = false; break; }
      if (job.row < nz) {
        const j = job.row++;
        for (let i = 0; i < nx; i++) {
          const x = x0 + i * cell, z = z0 + j * cell;
          if (sdf(room, x, z) > 0.3) continue;
          if (this.blocked(x, y, z, 0.28)) continue;
          free[j * nx + i] = 1;
        }
      } else {
        // floor check on a coarser lattice
        const j = job.row - nz; job.row += 2;
        for (let i = 0; i < nx; i += 2) {
          if (!free[j * nx + i]) continue;
          if (Math.abs(this.floor(x0 + i * cell, y, z0 + j * cell) - y) > 0.5) for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) if (i + u < nx && j + v < nz) free[(j + v) * nx + i + u] = 0;
        }
      }
    }
    this.scope = prev;
    if (done) this.grids.set(room.id, g);
    return done;
  }
  /** Work through deferred grid builds within this frame's allowance. */
  pump() {
    if (!this.job) {
      if (!this.wanted?.size) return;
      for (const r of this.wanted) { this.wanted.delete(r); if (!this.grids.has(r.id)) { const t = now(); this.job = this._gridJob(r); this.spent += now() - t; break; } }
      if (!this.job) return;
    }
    const t = now();
    if (this._gridStep(this.job, t + Math.max(0.25, this.limit - this.spent))) this.job = null;
    this.spent += now() - t;
  }
  forget(id) { this.grids.delete(id); this.roomHas.delete(id); if (this.job && this.job.g.room.id === id) this.job = null; }
  isFree(g, x, z) { const i = Math.round((x - g.x0) / g.cell), j = Math.round((z - g.z0) / g.cell); return i >= 0 && j >= 0 && i < g.nx && j < g.nz && g.free[j * g.nx + i] === 1; }
  lineFree(g, ax, az, bx, bz, skip = 0.7) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / (g.cell * 0.7));
    for (let k = 1; k < n; k++) { const s = (k / n) * l; if (s < skip || s > l - skip) continue; if (!this.isFree(g, ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false; }
    return true;
  }
  /** Nearest free point to (x,z) in the room. */
  snap(room, x, z) {
    const g = this.grid(room), k = this._snapCell(g, x, z, 12);
    return k < 0 ? null : [g.x0 + (k % g.nx) * g.cell, g.y, g.z0 + ((k / g.nx) | 0) * g.cell];
  }
  _snapCell(g, x, z, R = 6) {
    const ci = Math.max(0, Math.min(g.nx - 1, Math.round((x - g.x0) / g.cell))), cj = Math.max(0, Math.min(g.nz - 1, Math.round((z - g.z0) / g.cell)));
    if (g.free[cj * g.nx + ci]) return cj * g.nx + ci;
    for (let r = 1; r <= R; r++) {
      let best = -1, bd = 1e9;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= g.nx || b >= g.nz || !g.free[b * g.nx + a]) continue;
        const d = i * i + j * j; if (d < bd) { bd = d; best = b * g.nx + a; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Waypoints between p and q inside a furnished room, or [] when the straight line is fine. */
  _route(room, p, q) {
    if (!this.solid(room) || Math.abs(p[1] - room.y) > 0.6 || Math.abs(q[1] - room.y) > 0.6) return [];
    let g = this.grids.get(room.id);
    if (!g) {
      if (this.busy) { (this.wanted ||= new Set()).add(room); return []; }
      g = this.grid(room);
    }
    if (this.lineFree(g, p[0], p[2], q[0], q[2])) return [];
    return this._gridPath(g, p, q);
  }
  _gridPath(g, p, q) {
    const s = this._snapCell(g, p[0], p[2], g.snap || 6), t = this._snapCell(g, q[0], q[2], g.snap || 6);
    if (s < 0 || t < 0 || s === t) return [];
    const key = s * 65536 + t;
    g.cache ||= new Map();
    const hit = g.cache.get(key); if (hit) return hit;
    const { nx, nz, free } = g, N = nx * nz;
    if (!this._g || this._g.length < N) { this._g = new Float32Array(N); this._from = new Int32Array(N); this._seen = new Uint32Array(N); this._stamp = 0; }
    const G = this._g, F = this._from, S = this._seen, st = ++this._stamp;
    const tx = t % nx, tz = (t / nx) | 0;
    let heapK = this._hk || (this._hk = new Float64Array(4096)), heapV = this._hv || (this._hv = new Int32Array(4096)), hn = 0;
    const push = (k, v) => {
      if (hn >= heapK.length) { const K = new Float64Array(hn * 2), V = new Int32Array(hn * 2); K.set(heapK); V.set(heapV); heapK = this._hk = K; heapV = this._hv = V; }
      let i = hn++; while (i > 0) { const pa = (i - 1) >> 1; if (heapK[pa] <= k) break; heapK[i] = heapK[pa]; heapV[i] = heapV[pa]; i = pa; } heapK[i] = k; heapV[i] = v;
    };
    const pop = () => { const top = heapV[0], n = --hn, k = heapK[n], v = heapV[n]; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapK[c + 1] < heapK[c]) c++; if (heapK[c] >= k) break; heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c; } heapK[i] = k; heapV[i] = v; } return top; };
    G[s] = 0; F[s] = -1; S[s] = st; push(0, s);
    let found = false, it = 0;
    const lim = g.limit || 6000;
    while (hn && it++ < lim) {
      const k = pop(); if (k === t) { found = true; break; }
      const x = k % nx, z = (k / nx) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue;
        const o = Z * nx + X; if (!free[o]) continue;
        if (dx && dz && (!free[z * nx + X] || !free[Z * nx + x])) continue;
        const c = G[k] + (dx && dz ? 1.414 : 1);
        if (S[o] !== st || c < G[o]) { S[o] = st; G[o] = c; F[o] = k; const hx = Math.abs(X - tx), hz = Math.abs(Z - tz); push(c + Math.max(hx, hz) + 0.414 * Math.min(hx, hz), o); }
      }
    }
    let out = [];
    if (found) {
      const cells = []; for (let k = t; k >= 0; k = F[k]) cells.push([g.x0 + (k % nx) * g.cell, g.y, g.z0 + ((k / nx) | 0) * g.cell]);
      cells.reverse();
      let cur = cells[0], i = 0;
      if (Math.hypot(cur[0] - p[0], cur[2] - p[2]) > 0.5) out.push(cur);
      while (i < cells.length - 1) {
        let j = Math.min(cells.length - 1, i + 1);
        for (let k = cells.length - 1; k > i + 1; k -= Math.max(1, (k - i) >> 3)) if (this.lineFree(g, cur[0], cur[2], cells[k][0], cells[k][2], 0)) { j = k; break; }
        if (j < cells.length - 1) out.push(cells[j]);
        cur = cells[j]; i = j;
      }
      if (Math.hypot(cur[0] - q[0], cur[2] - q[2]) > 0.5) out.push(cur);
    }
    if (g.cache.size > 400) g.cache.clear();
    g.cache.set(key, out);
    return out;
  }
}
