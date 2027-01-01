// Collision world: static & kinematic colliders in a spatial hash, ground queries, raycasts, character movement.

export const COLLIDE = { world: 1, player: 2, npc: 4, prop: 8, trigger: 16, camera: 32, water: 64, all: 0xffff };
const SOLID = COLLIDE.world | COLLIDE.prop;
const CELL = 8;

let nextId = 1;

/**
 * Collider shapes (all yaw-rotated around Y):
 *  box      { center:[x,y,z], half:[hx,hy,hz], yaw }
 *  cylinder { center:[x,y,z] (center of volume), radius, halfHeight }
 *  sphere   { center, radius }
 *  ramp     { center, half, yaw }  walkable slope rising toward local +X, from -hx (low) to +hx (high)
 * Common: { layer=COLLIDE.world, enabled=true, dynamic=false, tag, owner, userData, walkable=true }
 */
export class CollisionWorld {
  constructor() {
    this.cells = new Map();
    this.colliders = new Map();
    this.dynamic = new Set();
    this.large = new Set();
    this.heightFn = null;        // (x,z)=>y terrain
    this.groundProviders = [];   // fn(x,z,maxY) -> y|-Infinity  (custom walkable surfaces)
    this.enclosureFn = null;     // (x,y,z) -> {y, height} of the enclosed room around a point, or null
    this.version = 0;
  }

  add(desc) {
    const c = { id: nextId++, type: 'box', yaw: 0, layer: COLLIDE.world, enabled: true, dynamic: false, walkable: true, ...desc };
    c.center = [...c.center];
    if (c.type === 'box' || c.type === 'ramp') c.half = [...c.half];
    c.prev = [...c.center]; c.prevYaw = c.yaw; c.delta = [0, 0, 0]; c.deltaYaw = 0;
    this._bounds(c);
    this.colliders.set(c.id, c);
    if (c.dynamic) this.dynamic.add(c); else this._insert(c);
    this.version++;
    return c;
  }
  addBox(center, half, o = {}) { return this.add({ ...o, type: 'box', center, half }); }
  addAABB(min, max, o = {}) { return this.addBox([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2], o); }
  addCylinder(base, radius, height, o = {}) { return this.add({ ...o, type: 'cylinder', center: [base[0], base[1] + height / 2, base[2]], radius, halfHeight: height / 2 }); }
  addSphere(center, radius, o = {}) { return this.add({ ...o, type: 'sphere', center, radius }); }
  /** Ramp whose walking surface goes from point a (low/start) to point b, width w. */
  addRamp(a, b, width, o = {}) {
    const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    let lo = a, hi = b; if (b[1] < a[1]) { lo = b; hi = a; }
    const yaw = Math.atan2(-(hi[2] - lo[2]), hi[0] - lo[0]);
    const h = Math.max(0.01, hi[1] - lo[1]);
    return this.add({ ...o, type: 'ramp', center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], half: [len / 2, h / 2, width / 2], yaw });
  }
  /** Wall segment between two XZ points. */
  addWall(a, b, y0, y1, thickness = 0.5, o = {}) {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    return this.addBox([(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2], [len / 2, (y1 - y0) / 2, thickness / 2], { yaw: Math.atan2(-dz, dx), ...o });
  }
  remove(c) { if (!c || !this.colliders.delete(c.id)) return; if (c.dynamic) this.dynamic.delete(c); else this._erase(c); this.version++; }
  removeByOwner(owner) { for (const c of [...this.colliders.values()]) if (c.owner === owner) this.remove(c); }
  removeByTag(tag) { for (const c of [...this.colliders.values()]) if (c.tag === tag) this.remove(c); }

  /** Move a kinematic collider. Characters standing on it inherit the delta. */
  move(c, center, yaw = c.yaw) {
    if (!c.dynamic) { this._erase(c); c.center = [...center]; c.yaw = yaw; this._bounds(c); this._insert(c); this.version++; return; }
    c.delta[0] += center[0] - c.center[0]; c.delta[1] += center[1] - c.center[1]; c.delta[2] += center[2] - c.center[2];
    c.deltaYaw += yaw - c.yaw;
    c.center[0] = center[0]; c.center[1] = center[1]; c.center[2] = center[2]; c.yaw = yaw;
    this._bounds(c); this._moved = true;
  }
  /** Called once per frame after characters consumed deltas. */
  endFrame() { if (!this._moved) return; for (const c of this.dynamic) { c.delta[0] = c.delta[1] = c.delta[2] = 0; c.deltaYaw = 0; } this._moved = false; }

  _bounds(c) {
    c.cos = Math.cos(c.yaw); c.sin = Math.sin(c.yaw);
    let ex, ey, ez;
    if (c.type === 'sphere') ex = ey = ez = c.radius;
    else if (c.type === 'cylinder') { ex = ez = c.radius; ey = c.halfHeight; }
    else { const ac = Math.abs(c.cos), as = Math.abs(c.sin); ex = ac * c.half[0] + as * c.half[2]; ez = as * c.half[0] + ac * c.half[2]; ey = c.half[1]; }
    c.min = [c.center[0] - ex, c.center[1] - ey, c.center[2] - ez]; c.max = [c.center[0] + ex, c.center[1] + ey, c.center[2] + ez];
  }
  _keys(min, max, fn) {
    const x0 = Math.floor(min[0] / CELL), x1 = Math.floor(max[0] / CELL), z0 = Math.floor(min[2] / CELL), z1 = Math.floor(max[2] / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) fn((x + 32768) * 65536 + (z + 32768));
  }
  _insert(c) {
    if ((c.max[0] - c.min[0]) * (c.max[2] - c.min[2]) > CELL * CELL * 400) { this.large.add(c); return; }
    this._keys(c.min, c.max, (k) => { let s = this.cells.get(k); if (!s) this.cells.set(k, (s = [])); s.push(c); });
  }
  _erase(c) {
    if (this.large.delete(c)) return;
    this._keys(c.min, c.max, (k) => { const s = this.cells.get(k); if (!s) return; const i = s.indexOf(c); if (i >= 0) s.splice(i, 1); if (!s.length) this.cells.delete(k); });
  }

  /** Colliders overlapping an AABB. */
  query(min, max, mask = SOLID, out = []) {
    out.length = 0;
    const stamp = (this._stamp = (this._stamp || 0) + 1);
    const test = (c) => {
      if (c._s === stamp) return; c._s = stamp;
      if (!c.enabled || !(c.layer & mask)) return;
      if (c.max[0] < min[0] || c.min[0] > max[0] || c.max[1] < min[1] || c.min[1] > max[1] || c.max[2] < min[2] || c.min[2] > max[2]) return;
      out.push(c);
    };
    this._keys(min, max, (k) => { const s = this.cells.get(k); if (s) for (const c of s) test(c); });
    for (const c of this.large) test(c);
    for (const c of this.dynamic) test(c);
    return out;
  }

  // local <-> world (matches m4.compose yaw)
  _lx(c, x, z) { return (x - c.center[0]) * c.cos - (z - c.center[2]) * c.sin; }
  _lz(c, x, z) { return (x - c.center[0]) * c.sin + (z - c.center[2]) * c.cos; }

  /** Top surface height of collider at x,z or -Infinity. */
  topAt(c, x, z) {
    if (c.type === 'cylinder') return Math.hypot(x - c.center[0], z - c.center[2]) <= c.radius ? c.max[1] : -Infinity;
    if (c.type === 'sphere') { const d2 = (x - c.center[0]) ** 2 + (z - c.center[2]) ** 2, r2 = c.radius ** 2; return d2 <= r2 ? c.center[1] + Math.sqrt(r2 - d2) : -Infinity; }
    const lx = this._lx(c, x, z), lz = this._lz(c, x, z);
    if (Math.abs(lx) > c.half[0] || Math.abs(lz) > c.half[2]) return -Infinity;
    if (c.type === 'ramp') return c.min[1] + ((lx + c.half[0]) / (2 * c.half[0])) * 2 * c.half[1];
    return c.max[1];
  }

  /**
   * Highest walkable surface at (x,z) at or below maxY.
   * Returns { y, collider|null }. Terrain is ignored when it lies above maxY + terrainTolerance (so dungeons below terrain work),
   * and when it cuts through an enclosed room that has a built floor beneath it. Pass { terrain: true } to keep terrain there.
   */
  groundAt(x, z, maxY = Infinity, opts = {}) {
    let y = -Infinity, col = null, t = -Infinity;
    if (this.heightFn && opts.terrain !== false) {
      t = this.heightFn(x, z);
      if (!(t <= maxY + (opts.terrainTolerance ?? 1.0) || !isFinite(maxY))) t = -Infinity;
    }
    for (const g of this.groundProviders) { const h = g(x, z, maxY); if (h > y && h <= maxY) y = h; }
    const list = this.query([x, -1e5, z], [x, 1e5, z], opts.mask ?? SOLID, this._tmp ||= []);
    for (const c of list) {
      if (!c.walkable) continue;
      const h = this.topAt(c, x, z);
      if (h <= maxY && h > y) { y = h; col = c; }
    }
    if (y > t) return { y, collider: col };
    if (y > -Infinity && y < t && this.enclosureFn && opts.terrain !== true && isFinite(maxY) && this._buried(x, z, y, t, maxY, col)) return { y, collider: col };
    return { y: t, collider: null };
  }
  /** True when built surface `y` is the floor of an enclosed room that terrain `t` passes through. */
  _buried(x, z, y, t, maxY, col) {
    if (t - y > 16) return false;
    if (col && typeof col.tag === 'string' && col.tag.startsWith('shell:')) return false;
    const r = this.enclosureFn(x, y + 0.3, z);
    if (!r || y < r.y - 1.5) return false;
    const top = r.y + r.height;
    // terrain above the ceiling only matters to someone standing in the room
    return t <= top + 0.5 || maxY <= top;
  }
  groundHeight(x, z, maxY = Infinity) { return this.groundAt(x, z, maxY).y; }

  /** Raycast against colliders (and terrain). Returns {distance, point, normal, collider} or null. */
  raycast(o, d, maxDist = 1000, { mask = SOLID, terrain = true, filter } = {}) {
    let best = maxDist, hit = null, n = null;
    // bounds of the whole segment, for a cheap rejection before the exact test
    const ex = o[0] + d[0] * maxDist, ey = o[1] + d[1] * maxDist, ez = o[2] + d[2] * maxDist, E = 0.05;
    const x0 = Math.min(o[0], ex) - E, x1 = Math.max(o[0], ex) + E, y0 = Math.min(o[1], ey) - E, y1 = Math.max(o[1], ey) + E, z0 = Math.min(o[2], ez) - E, z1 = Math.max(o[2], ez) + E;
    const bounded = maxDist >= 0 && isFinite(x0 + x1 + y0 + y1 + z0 + z1);
    const consider = (c) => {
      if (bounded && !c.dynamic) { const a = c.min, b = c.max; if (b[0] < x0 || a[0] > x1 || b[2] < z0 || a[2] > z1 || b[1] < y0 || a[1] > y1) return; }
      if (!c.enabled || !(c.layer & mask) || (filter && !filter(c))) return;
      const r = this._rayShape(c, o, d, best);
      if (r && r.t < best) { best = r.t; hit = c; n = r.n; }
    };
    // march through grid cells
    const stamp = (this._stamp = (this._stamp || 0) + 1);
    const len = Math.min(maxDist, 4000), steps = Math.ceil(len / (CELL * 0.5));
    let lastK = null;
    for (let i = 0; i <= steps; i++) {
      const t = Math.min(len, i * CELL * 0.5);
      if (t > best + CELL) break;
      const cx = Math.floor((o[0] + d[0] * t) / CELL), cz = Math.floor((o[2] + d[2] * t) / CELL);
      const k0 = cx * 65536 + cz; if (k0 === lastK) continue; lastK = k0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const s = this.cells.get((cx + a + 32768) * 65536 + (cz + b + 32768));
        if (s) for (const c of s) if (c._s !== stamp) { c._s = stamp; consider(c); }
      }
    }
    for (const c of this.large) consider(c);
    for (const c of this.dynamic) consider(c);
    let terrainHit = false;
    if (terrain && this.heightFn) {
      let t = 0, prev = 0;
      const lim = Math.min(best, 6000);
      while (t <= lim) {
        const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t, h = y - this.heightFn(x, z);
        if (h < 0) {
          if (t === 0) break; // started underground
          let a = prev, b = t;
          for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (o[1] + d[1] * m - this.heightFn(o[0] + d[0] * m, o[2] + d[2] * m) < 0) b = m; else a = m; }
          best = b; hit = null; terrainHit = true;
          const px = o[0] + d[0] * b, pz = o[2] + d[2] * b, e = 0.5;
          const nx = this.heightFn(px - e, pz) - this.heightFn(px + e, pz), nz = this.heightFn(px, pz - e) - this.heightFn(px, pz + e), l = Math.hypot(nx, 2 * e, nz);
          n = [nx / l, (2 * e) / l, nz / l];
          break;
        }
        prev = t; t += Math.max(0.25, Math.min(h * 0.5, 50));
      }
    }
    if (!hit && !terrainHit) return null;
    return { distance: best, point: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best], normal: n, collider: hit };
  }

  _rayShape(c, o, d, maxT) {
    const ox = o[0] - c.center[0], oy = o[1] - c.center[1], oz = o[2] - c.center[2];
    if (c.type === 'sphere') {
      const b = ox * d[0] + oy * d[1] + oz * d[2], cc = ox * ox + oy * oy + oz * oz - c.radius ** 2, disc = b * b - cc;
      if (disc < 0) return null; const t = -b - Math.sqrt(disc); if (t < 0 || t > maxT) return null;
      return { t, n: [(ox + d[0] * t) / c.radius, (oy + d[1] * t) / c.radius, (oz + d[2] * t) / c.radius] };
    }
    if (c.type === 'cylinder') {
      let best = null;
      const a = d[0] ** 2 + d[2] ** 2, b = ox * d[0] + oz * d[2], cc = ox * ox + oz * oz - c.radius ** 2;
      if (a > 1e-12) { const disc = b * b - a * cc; if (disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; if (t >= 0 && t <= maxT && Math.abs(oy + d[1] * t) <= c.halfHeight) best = { t, n: [(ox + d[0] * t) / c.radius, 0, (oz + d[2] * t) / c.radius] }; } }
      if (Math.abs(d[1]) > 1e-9) { const s = d[1] < 0 ? 1 : -1, t = (s * c.halfHeight - oy) / d[1]; if (t >= 0 && t <= maxT && (!best || t < best.t) && Math.hypot(ox + d[0] * t, oz + d[2] * t) <= c.radius) best = { t, n: [0, s, 0] }; }
      return best;
    }
    const lo = [ox * c.cos - oz * c.sin, oy, ox * c.sin + oz * c.cos], ld = [d[0] * c.cos - d[2] * c.sin, d[1], d[0] * c.sin + d[2] * c.cos];
    let t0 = -Infinity, t1 = maxT, ax = 0, sg = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(ld[i]) < 1e-12) { if (Math.abs(lo[i]) > c.half[i]) return null; continue; }
      let a = (-c.half[i] - lo[i]) / ld[i], b = (c.half[i] - lo[i]) / ld[i], s = -1;
      if (a > b) { [a, b] = [b, a]; s = 1; }
      if (a > t0) { t0 = a; ax = i; sg = s; } if (b < t1) t1 = b;
      if (t0 > t1) return null;
    }
    if (t0 < 0) return null;
    const ln = [0, 0, 0]; ln[ax] = sg;
    return { t: t0, n: [ln[0] * c.cos + ln[2] * c.sin, ln[1], -ln[0] * c.sin + ln[2] * c.cos] };
  }

  /** Push a vertical cylinder (feet at p) out of colliders horizontally. Mutates p. Returns true if any contact. */
  resolve(p, radius = 0.35, height = 1.8, step = 0.45, mask = SOLID) {
    let hitAny = false;
    for (let it = 0; it < 3; it++) {
      let any = false;
      const list = this.query([p[0] - radius, p[1] + step, p[2] - radius], [p[0] + radius, p[1] + height, p[2] + radius], mask, []);
      for (const c of list) {
        if (c.type === 'cylinder' || c.type === 'sphere') {
          const dx = p[0] - c.center[0], dz = p[2] - c.center[2], d = Math.hypot(dx, dz), r = c.radius + radius;
          if (d < r && d > 1e-6) { p[0] += (dx / d) * (r - d); p[2] += (dz / d) * (r - d); any = true; }
          continue;
        }
        const lx = this._lx(c, p[0], p[2]), lz = this._lz(c, p[0], p[2]);
        const qx = Math.max(-c.half[0], Math.min(c.half[0], lx)), qz = Math.max(-c.half[2], Math.min(c.half[2], lz));
        if (c.type === 'ramp') { const top = c.min[1] + ((qx + c.half[0]) / (2 * c.half[0])) * 2 * c.half[1]; if (top <= p[1] + step) continue; }
        let nx = lx - qx, nz = lz - qz; const d = Math.hypot(nx, nz); let push;
        if (d > radius) continue;
        if (d > 1e-6) { nx /= d; nz /= d; push = radius - d; }
        else { const px = c.half[0] - Math.abs(lx), pz = c.half[2] - Math.abs(lz); if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; push = px + radius; } else { nx = 0; nz = Math.sign(lz) || 1; push = pz + radius; } }
        p[0] += (nx * c.cos + nz * c.sin) * push; p[2] += (-nx * c.sin + nz * c.cos) * push; any = true;
      }
      if (!any) break; hitAny = true;
    }
    return hitAny;
  }

  /**
   * Kinematic character step. body = { position:[x,y,z] (feet), velocity:[x,y,z], radius, height, onGround, ground }.
   * Applies platform motion, horizontal collision, gravity and ground snapping.
   */
  moveCharacter(body, dt, { gravity = 9.81, step = 0.45, mask = SOLID } = {}) {
    const p = body.position, v = body.velocity, r = body.radius ?? 0.35, h = body.height ?? 1.8;
    const g = body.ground;
    if (g && g.dynamic && body.onGround) {
      p[0] += g.delta[0]; p[1] += g.delta[1]; p[2] += g.delta[2];
      if (g.deltaYaw) { const dx = p[0] - g.center[0], dz = p[2] - g.center[2], c = Math.cos(g.deltaYaw), s = Math.sin(g.deltaYaw); p[0] = g.center[0] + dx * c + dz * s; p[2] = g.center[2] - dx * s + dz * c; body.platformYaw = g.deltaYaw; } else body.platformYaw = 0;
    } else body.platformYaw = 0;
    const dist = Math.hypot(v[0], v[2]) * dt, n = Math.max(1, Math.ceil(dist / (r * 0.8)));
    for (let i = 0; i < n; i++) { p[0] += (v[0] * dt) / n; p[2] += (v[2] * dt) / n; this.resolve(p, r, h, step, mask); }
    v[1] -= gravity * dt;
    if (v[1] > 0) { const up = this.raycast([p[0], p[1] + h * 0.5, p[2]], [0, 1, 0], h * 0.5 + v[1] * dt, { mask, terrain: false }); if (up) v[1] = 0; }
    const ny = p[1] + v[1] * dt;
    const gr = this.groundAt(p[0], p[2], p[1] + step, { mask });
    if (v[1] <= 0 && (ny <= gr.y || (body.onGround && ny - gr.y < step))) { p[1] = gr.y; v[1] = 0; body.onGround = true; body.ground = gr.collider; }
    else { p[1] = ny; body.onGround = false; body.ground = null; }
    return body;
  }

  debugDraw(L, near, range = 150) {
    for (const c of this.colliders.values()) {
      if (!c.enabled) continue;
      if (near && Math.hypot(c.center[0] - near[0], c.center[2] - near[2]) > range + (c.max[0] - c.min[0])) continue;
      const col = c.dynamic ? [1, 0.5, 0.1] : c.layer & COLLIDE.trigger ? [0.8, 0.3, 1] : c.type === 'ramp' ? [0.2, 0.8, 1] : [0.2, 1, 0.3];
      if (c.type === 'sphere') L.sphere(c.center, c.radius, col);
      else if (c.type === 'cylinder') { L.circle([c.center[0], c.min[1], c.center[2]], c.radius, col); L.circle([c.center[0], c.max[1], c.center[2]], c.radius, col); for (let i = 0; i < 4; i++) { const a = i * 1.5708, x = c.center[0] + Math.cos(a) * c.radius, z = c.center[2] + Math.sin(a) * c.radius; L.line([x, c.min[1], z], [x, c.max[1], z], col); } }
      else L.obb(c.center, c.half, c.yaw, col);
    }
  }
}
