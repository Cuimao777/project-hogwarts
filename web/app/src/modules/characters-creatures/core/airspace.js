// Obstacle field for fliers: plan building volumes (with roofs), bridges and a cached terrain heightfield.

export class Airspace {
  constructor(plan, terrain) {
    this.plan = plan; this.terrain = terrain; this.level = plan.waterLevel || 0;
    this.vols = [];
    for (const b of plan.buildings) {
      if (b.underground || b.submerged) continue;
      const form = b.roof?.form || 'none';
      const round = b.shape === 'round';
      const hx = round ? b.radius : b.size[0] / 2, hz = round ? b.radius : b.size[1] / 2;
      let rh = Math.max(0, (b.apexY ?? b.topY) - b.topY);
      let kind = 0; // 0 flat, 1 cone/pyramid, 2 gable
      if (rh > 0.5) kind = form === 'gable' || form === 'shed' ? 2 : form === 'hip' ? 3 : 1;
      if (form === 'battlement' && b.roof?.inner) { kind = 2; rh = Math.min(hx, hz) * 1.1; }
      const buttress = b.features?.includes('flying_buttresses') ? 3.5 : b.features?.includes('buttresses') ? 1.2 : 0.4;
      const v = { id: b.id, b, x: b.center[0], z: b.center[1], round, hx, hz, c: Math.cos(b.yaw || 0), s: Math.sin(b.yaw || 0),
        y0: Math.min(b.minY ?? b.baseY, b.foundationY ?? b.baseY), top: b.topY + (form === 'battlement' ? 1.5 : 0), rh, kind,
        alongX: (b.roof?.axis || (hx >= hz ? 'x' : 'z')) === 'x', inset: b.roof?.inset || 0, pad: b.tier === 'minor' ? 0.3 : buttress, minor: b.tier === 'minor' };
      if (b.baseY > plan.G + 10 && (b.minY ?? b.baseY) >= b.baseY) v.y0 = b.baseY - 2;
      v.R = Math.hypot(hx, hz) + v.pad;
      this.vols.push(v);
    }
    for (const br of plan.bridges || []) {
      if (!br.from || !br.to) continue;
      const dx = br.to[0] - br.from[0], dz = br.to[2] - br.from[2], L = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
      const y = (br.from[1] + br.to[1]) / 2;
      this.vols.push({ id: br.id, x: (br.from[0] + br.to[0]) / 2, z: (br.from[2] + br.to[2]) / 2, round: false, hx: L / 2, hz: br.width / 2, c: Math.cos(yaw), s: Math.sin(yaw),
        y0: y - (br.ground ? 6 : 14), top: y + (br.deck === 'covered' ? 7 : 1.5), rh: 0, kind: 0, pad: 0.5, inset: 0, R: L / 2 + 5, bridge: true });
    }
    // spatial hash
    this.C = 32; this.M = 24;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const v of this.vols) { x0 = Math.min(x0, v.x - v.R); x1 = Math.max(x1, v.x + v.R); z0 = Math.min(z0, v.z - v.R); z1 = Math.max(z1, v.z + v.R); }
    this.gx = x0 - this.M; this.gz = z0 - this.M;
    this.nx = Math.ceil((x1 + this.M - this.gx) / this.C); this.nz = Math.ceil((z1 + this.M - this.gz) / this.C);
    this.cells = new Array(this.nx * this.nz).fill(null);
    for (const v of this.vols) {
      const r = v.R + this.M;
      for (let i = Math.max(0, Math.floor((v.x - r - this.gx) / this.C)); i <= Math.min(this.nx - 1, Math.floor((v.x + r - this.gx) / this.C)); i++)
        for (let j = Math.max(0, Math.floor((v.z - r - this.gz) / this.C)); j <= Math.min(this.nz - 1, Math.floor((v.z + r - this.gz) / this.C)); j++)
          (this.cells[j * this.nx + i] ||= []).push(v);
    }
    this.maxTop = Math.max(...this.vols.map((v) => v.top + v.rh));
    // lazy terrain cache
    this.tc = 12; this.tn = 512; this.t0 = -(this.tc * this.tn) / 2;
    this.th = new Float32Array(this.tn * this.tn).fill(NaN);
    this.out = { d: 0, nx: 0, ny: 0, nz: 0, v: null };
  }
  resetTerrain() { this.th.fill(NaN); }
  _t(i, j) {
    const k = j * this.tn + i; let h = this.th[k];
    if (h !== h) { h = this.th[k] = this.terrain.heightFast(this.t0 + i * this.tc, this.t0 + j * this.tc); }
    return h;
  }
  /** Coarse ground height (never below the water). */
  ground(x, z) {
    const fx = (x - this.t0) / this.tc, fz = (z - this.t0) / this.tc;
    if (fx < 0 || fz < 0 || fx >= this.tn - 1 || fz >= this.tn - 1) return Math.max(this.level, this.terrain.heightFast(x, z));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const a = this._t(i, j), b = this._t(i + 1, j), c = this._t(i, j + 1), d = this._t(i + 1, j + 1);
    return Math.max(this.level, a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
  }
  rawGround(x, z) {
    const fx = (x - this.t0) / this.tc, fz = (z - this.t0) / this.tc;
    if (fx < 0 || fz < 0 || fx >= this.tn - 1 || fz >= this.tn - 1) return this.terrain.heightFast(x, z);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const a = this._t(i, j), b = this._t(i + 1, j), c = this._t(i, j + 1), d = this._t(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  cell(x, z) {
    const i = Math.floor((x - this.gx) / this.C), j = Math.floor((z - this.gz) / this.C);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? null : this.cells[j * this.nx + i];
  }
  /** Roof surface height of a volume at local coords. */
  roofAt(v, lx, lz) {
    if (!v.kind) return v.top;
    const hx = v.hx - v.inset, hz = v.hz - v.inset;
    let k;
    if (v.kind === 1) k = v.round ? 1 - Math.hypot(lx, lz) / hx : 1 - Math.max(Math.abs(lx) / hx, Math.abs(lz) / hz);
    else if (v.kind === 2) k = v.alongX ? 1 - Math.abs(lz) / hz : 1 - Math.abs(lx) / hx;
    else { const m = Math.min(hx, hz); k = Math.min(hx - Math.abs(lx), hz - Math.abs(lz)) / m; }
    return v.top + v.rh * Math.max(0, Math.min(1, k));
  }
  /** Signed distance to one volume; writes the push-out normal into o when given. */
  volDist(v, x, y, z, o) {
    const dx = x - v.x, dz = z - v.z;
    let lx = dx, lz = dz, dh, nx, nz;
    if (v.round) { const l = Math.hypot(dx, dz) || 1e-6; dh = l - v.hx; nx = dx / l; nz = dz / l; }
    else {
      lx = dx * v.c - dz * v.s; lz = dx * v.s + dz * v.c;
      const qx = Math.abs(lx) - v.hx, qz = Math.abs(lz) - v.hz;
      let ax, az;
      if (qx > 0 || qz > 0) { const ox = Math.max(qx, 0), oz = Math.max(qz, 0); dh = Math.hypot(ox, oz); ax = (ox / dh) * Math.sign(lx); az = (oz / dh) * Math.sign(lz); }
      else if (qx > qz) { dh = qx; ax = Math.sign(lx) || 1; az = 0; } else { dh = qz; ax = 0; az = Math.sign(lz) || 1; }
      nx = ax * v.c + az * v.s; nz = -ax * v.s + az * v.c;
    }
    dh -= v.pad;
    let top = v.top;
    if (v.kind) top = dh < -v.pad ? this.roofAt(v, lx, lz) : v.top;
    const dv = y - top, db = v.y0 - y;
    let d, ny = 0;
    if (db > dv && db > -5 && v.y0 > 0 && (v.bridge || db > 0)) {
      if (dh > 0 && db > 0) { d = Math.hypot(dh, db); nx *= dh / d; nz *= dh / d; ny = -db / d; }
      else if (db > dh) { d = db; nx = nz = 0; ny = -1; } else d = dh;
    } else if (dh > 0 && dv > 0) { d = Math.hypot(dh, dv); nx *= dh / d; nz *= dh / d; ny = dv / d; }
    else if (dv > dh) {
      d = dv;
      if (v.kind && top > v.top + 0.1) { // sloped roof
        const slope = v.rh / Math.max(1, Math.min(v.hx, v.hz));
        const inv = 1 / Math.hypot(1, slope); d = dv * inv; ny = inv; nx *= slope * inv; nz *= slope * inv;
        if (v.kind === 2) { const ax = v.alongX ? 0 : Math.sign(lx), az = v.alongX ? Math.sign(lz) : 0; nx = (ax * v.c + az * v.s) * slope * inv; nz = (-ax * v.s + az * v.c) * slope * inv; }
      } else { nx = nz = 0; ny = 1; }
    } else d = dh;
    if (o) { o.d = d; o.nx = nx; o.ny = ny; o.nz = nz; o.v = v; }
    return d;
  }
  /** Distance to nearest building volume (capped at 24). */
  dist(x, y, z) {
    const L = this.cell(x, z); if (!L || y > this.maxTop + 24) return 24;
    let best = 24;
    for (let i = 0; i < L.length; i++) {
      const v = L[i];
      if (y - (v.top + v.rh) > best) continue;
      const dx = x - v.x, dz = z - v.z, r = v.R + best;
      if (dx * dx + dz * dz > r * r) continue;
      const d = this.volDist(v, x, y, z);
      if (d < best) best = d;
    }
    return best;
  }
  query(x, y, z, o = this.out) {
    o.d = 24; o.nx = o.ny = o.nz = 0; o.v = null;
    const L = this.cell(x, z); if (!L || y > this.maxTop + 24) return o;
    const t = this._tmp || (this._tmp = {});
    for (let i = 0; i < L.length; i++) {
      const v = L[i];
      if (y - (v.top + v.rh) > o.d) continue;
      const dx = x - v.x, dz = z - v.z, r = v.R + o.d;
      if (dx * dx + dz * dz > r * r) continue;
      if (this.volDist(v, x, y, z, t) < o.d) { o.d = t.d; o.nx = t.nx; o.ny = t.ny; o.nz = t.nz; o.v = v; }
    }
    return o;
  }
  /** Highest obstacle or ground at x,z. */
  ceiling(x, z) {
    let h = this.ground(x, z);
    const L = this.cell(x, z);
    if (L) for (const v of L) {
      const dx = x - v.x, dz = z - v.z;
      if (dx * dx + dz * dz > v.R * v.R) continue;
      let lx = dx, lz = dz;
      if (v.round) { if (Math.hypot(dx, dz) > v.hx) continue; }
      else { lx = dx * v.c - dz * v.s; lz = dx * v.s + dz * v.c; if (Math.abs(lx) > v.hx || Math.abs(lz) > v.hz) continue; }
      h = Math.max(h, this.roofAt(v, lx, lz));
    }
    return h;
  }
  clear(a, b, margin = 3) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 6);
    for (let i = 1; i < n; i++) { const t = i / n; if (this.dist(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t) < margin) return false; }
    return true;
  }
  /** Highest obstacle along a segment. */
  maxAlong(a, b) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(L / 8)); let h = -1e9;
    for (let i = 0; i <= n; i++) { const t = i / n; h = Math.max(h, this.ceiling(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t)); }
    return h;
  }
}
