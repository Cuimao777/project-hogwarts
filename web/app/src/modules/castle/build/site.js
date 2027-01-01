// Spatial knowledge about the plan: occupancy, protected volumes, clearances, cached ground.
import { shapeSDF, toWorld, toLocal, segDist, polylineNearest } from '../../../world/plan/geom.js';

export class Site {
  constructor(plan, terrain, nav) {
    this.plan = plan; this.terrain = terrain; this.nav = nav;
    this.solids = plan.buildings.filter((b) => b.tier !== 'minor');
    this.extra = []; // decorative masses added by us {shape,center,radius|size,yaw,y0,y1}
    // ground cache
    this.gx0 = -280; this.gz0 = -260; this.gs = 2; this.gnx = 330; this.gnz = 220;
    this.grid = new Float32Array(this.gnx * this.gnz).fill(NaN);

    this.winsBy = new Map();
    for (const w of plan.windows) { if (!this.winsBy.has(w.building)) this.winsBy.set(w.building, []); this.winsBy.get(w.building).push(w); }

    // protected corridors: segments that must stay clear
    this.keep = []; // {a:[x,y,z], b:[x,y,z], r, h, kind}
    const K = (a, b, r, h, kind, ref) => this.keep.push({ a, b, r, h, kind, ref });
    this.doors = plan.doors.filter((d) => d.exterior);
    for (const d of this.doors) {
      const n = d.normal, p = d.pos;
      K([p[0] - n[0], p[1], p[2] - n[1]], [p[0] + n[0] * 5, p[1], p[2] + n[1] * 5], d.width / 2 + 0.8, d.height + 0.5, 'door', d);
      const e = nav?.getEdge('door:' + d.id);
      if (e) { const A = nav.getNode(e.a).pos, B = nav.getNode(e.b).pos; const out = e.b.startsWith('ext:') ? B : A; K(p, out, 1.6, 3, 'nav', d); }
    }
    for (const br of plan.bridges) if (!br.ground) for (const l of [br.level, ...(br.alsoLevels || [])]) { const y = plan.levelY(l); K([br.from[0], y, br.from[2]], [br.to[0], y, br.to[2]], br.width / 2 + 1, 7, 'bridge', br); }
    // passages between buildings
    this.links = [];
    for (const d of plan.doors) {
      if (d.kind === 'bridge' || d.exterior) continue;
      const A = plan.roomById[d.a], B = plan.roomById[d.b]; if (!A || !B || A.building === B.building) continue;
      const a = d.via ? d.via[0] : [d.pos[0] - d.normal[0] * 3, d.pos[1], d.pos[2] - d.normal[1] * 3], b = d.via ? d.via[d.via.length - 1] : [d.pos[0] + d.normal[0] * 3, d.pos[1], d.pos[2] + d.normal[1] * 3];
      this.links.push({ a, b, d, A: A.building, B: B.building });
      K(a, b, d.width / 2 + 0.6, d.height + 0.6, 'link', d);
    }
    // outdoor nav near the castle
    if (nav) for (const e of nav.edges.values()) {
      if (e.kind !== 'outdoor') continue;
      const pts = [nav.getNode(e.a).pos, ...(e.points || []), nav.getNode(e.b).pos];
      for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p[0] > -260 && p[0] < 360 && p[2] > -240 && p[2] < 140) K(pts[i - 1], p, Math.max(2, (e.width || 2) / 2 + 1), 4, 'path'); }
    }
    // fly-through corridors and cinematic sight lines
    const V = plan.viewpoints;
    const hw = plan.window('w_hero');
    if (hw) { K(hw.pos, V.s3_window.position, 4, 4, 'view'); K([hw.pos[0], hw.pos[1] - 3, hw.pos[2]], [V.s3_approach.position[0], V.s3_approach.position[1] - 3, V.s3_approach.position[2]], 5, 8, 'view'); this.keep[this.keep.length - 2].a = [hw.pos[0], hw.pos[1] - 2.5, hw.pos[2]]; this.keep[this.keep.length - 2].b = [V.s3_window.position[0], V.s3_window.position[1] - 2.5, V.s3_window.position[2]]; this.keep[this.keep.length - 2].h = 5.5; }
    const ex = plan.window('w_stair_exit');
    if (ex) K([ex.pos[0], ex.pos[1] - 6, ex.pos[2]], [ex.pos[0], ex.pos[1] - 4, ex.pos[2] + 70], 6, 14, 'view');
    for (const id of ['courtyard', 'front_steps', 'front', 'summit']) { const v = V[id]; if (v) K([v.position[0], v.position[1] - 2, v.position[2]], [v.position[0], v.position[1] - 2, v.position[2] + 0.01], 2.5, 4, 'cam'); }
    for (const f of plan.waterfalls) if (Math.abs(f.top[0]) < 400 && Math.abs(f.top[2]) < 300) K([f.top[0], f.bottom[1] - 5, f.top[2]], [f.bottom[0], f.bottom[1] - 5, f.bottom[2]], f.width / 2 + 2.5, f.top[1] - f.bottom[1] + 8, 'fall', f);
    const st = plan.grounds.front_steps; K([st.from[0], st.from[1] - 1, st.from[2] - 6], [st.to[0], st.from[1] - 1, st.to[2]], st.width / 2 + 0.5, 14, 'steps');
    for (const k of this.keep) { k.x0 = Math.min(k.a[0], k.b[0]) - k.r; k.x1 = Math.max(k.a[0], k.b[0]) + k.r; k.z0 = Math.min(k.a[2], k.b[2]) - k.r; k.z1 = Math.max(k.a[2], k.b[2]) + k.r; }

    // window index for clearance tests
    this.wgrid = new Map();
    for (const w of plan.windows) { if (w.tags.includes('decorative')) continue; const k = this._k(w.pos[0], w.pos[2]); if (!this.wgrid.has(k)) this.wgrid.set(k, []); this.wgrid.get(k).push(w); }
  }
  _k(x, z) { return (Math.floor(x / 16) + 512) * 1024 + Math.floor(z / 16) + 512; }

  ground(x, z) {
    const fx = (x - this.gx0) / this.gs, fz = (z - this.gz0) / this.gs;
    if (fx < 0 || fz < 0 || fx >= this.gnx - 1 || fz >= this.gnz - 1) return this.terrain.heightAt(x, z);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const a = this._g(i, j), b = this._g(i + 1, j), c = this._g(i, j + 1), d = this._g(i + 1, j + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  _g(i, j) { const k = j * this.gnx + i; let h = this.grid[k]; if (h !== h) h = this.grid[k] = this.terrain.heightAt(this.gx0 + i * this.gs, this.gz0 + j * this.gs); return h; }

  /** Solid plan building containing the point (excluding `self`). */
  solidAt(x, y, z, self, m = 0) {
    for (const b of this.solids) {
      if (b === self || y < b.minY - 30 || y > b.topY) continue;
      if (b.underground && y < b.minY - 2) continue;
      if (Math.abs(x - b.center[0]) > 70 || Math.abs(z - b.center[1]) > 70) continue;
      if (b.foundationY >= b.baseY && y < b.baseY) continue;
      if (shapeSDF(b, x, z) < m) return b;
    }
    return null;
  }
  /** Any mass (plan or added) overlapping a vertical cylinder. */
  blocked(x, z, r, y0, y1, self, withRoofs = true) {
    for (const b of this.solids) {
      if (b === self || b.underground) continue;
      if (Math.abs(x - b.center[0]) > 80 + r || Math.abs(z - b.center[1]) > 80 + r) continue;
      const top = withRoofs ? b.topY + b.roof.height * 0.8 : b.topY;
      if (y0 > top || y1 < b.minY - (b.foundationY < b.baseY ? 40 : 0)) continue;
      if (shapeSDF(b, x, z) < r) return b;
    }
    for (const e of this.extra) { if (e === self || e.owner === self && self || y0 > e.y1 || y1 < e.y0) continue; if (shapeSDF(e, x, z) < r) return e; }
    return null;
  }
  occupy(o) { const e = { shape: o.radius ? 'round' : 'rect', yaw: 0, ...o }; if (!e.radius && !e.size) { e.shape = 'round'; e.radius = 8; } if (e.radius) e.size = [e.radius * 2, e.radius * 2]; e._c = Math.cos(e.yaw); e._s = Math.sin(e.yaw); this.extra.push(e); return e; }

  /** Does a vertical cylinder hit a protected corridor? */
  kept(x, z, r, y0, y1, kinds) {
    for (const k of this.keep) {
      if (x + r < k.x0 || x - r > k.x1 || z + r < k.z0 || z - r > k.z1) continue;
      if (kinds && !kinds.includes(k.kind)) continue;
      const dx = k.b[0] - k.a[0], dz = k.b[2] - k.a[2], l = dx * dx + dz * dz;
      let t = l > 0 ? ((x - k.a[0]) * dx + (z - k.a[2]) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - k.a[0] - dx * t, z - k.a[2] - dz * t); if (d > k.r + r) continue;
      const y = k.a[1] + (k.b[1] - k.a[1]) * t;
      if (y1 < y - 0.5 || y0 > y + k.h) continue;
      return k;
    }
    return null;
  }
  /** Distance to nearest nav/door corridor on the ground. */
  navDist(x, z) { let best = 1e9; for (const k of this.keep) { if (k.kind !== 'nav' && k.kind !== 'door' && k.kind !== 'path' && k.kind !== 'steps') continue; if (x < k.x0 - 30 || x > k.x1 + 30 || z < k.z0 - 30 || z > k.z1 + 30) continue; best = Math.min(best, segDist(x, z, k.a[0], k.a[2], k.b[0], k.b[2]) - k.r); } return best; }

  /** Windows whose outward clearance is violated by a cylinder. Returns the worst window or null. */
  coversWindow(x, z, r, y0, y1, o = {}) {
    const reach = o.reach ?? 3; let hit = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = this.wgrid.get(this._k(x + i * 16, z + j * 16)); if (!l) continue;
      for (const w of l) {
        if (w.sill > y1 || w.sill + w.height < y0) continue;
        if (o.only && !o.only(w)) continue;
        const dx = x - w.pos[0], dz = z - w.pos[2], out = dx * w.normal[0] + dz * w.normal[2], side = Math.abs(dx * w.normal[2] - dz * w.normal[0]);
        if (out < -r || out > reach + r) continue;
        if (side < w.width / 2 + r + (o.pad ?? 0.2)) { if (w.seeThrough) return w; hit = hit || w; }
      }
    }
    return hit;
  }
  interior(x, y, z, m = 0) { return this.plan.insideInterior(x, y, z, m); }
  /** Is a vertical cylinder entirely free for new decorative massing? */
  free(x, z, r, y0, y1, o = {}) {
    if (this.blocked(x, z, r + (o.gap ?? 0.3), y0, y1, o.self, o.roofs ?? true)) return false;
    if (this.kept(x, z, r, y0, y1, o.kinds)) return false;
    const w = this.coversWindow(x, z, r, y0, y1, o);
    if (w && (w.seeThrough || !o.allowFake)) return false;
    return true;
  }
}
export { shapeSDF, toWorld, toLocal, segDist, polylineNearest };
