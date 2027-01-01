// Activity places: rooms and outdoor areas with seats, beds, standing spots and chat circles.
import { rng, hashString, clamp, TAU } from './util.js';
import { roomOwner } from '../../../world/ownership.js';
import { adaptGrounds, accessAt } from './grounds.js';
import { yardRoute, yardAt, rankGroups } from './courts.js';

const SEATED = new Set(['bench', 'chair', 'stool', 'sofa', 'floor', 'armchair', 'seat', 'couch', 'pew', 'cushion', 'window_seat']);
const yawTo = (dx, dz) => Math.atan2(dx, dz);
const HERO_AT = [-0.14, -0.02]; // offset of the reader from the anchor: along the wall, toward the glass
const ALIAS = { pitch: 'quidditch_pitch', lakeshore: 'shore_walk', hut: 'hagrid_hut', lawn_west: 'front_lawn' };

export class Places {
  constructor(env, router) {
    this.env = env; this.plan = env.plan; this.terrain = env.terrain; this.col = env.collision; this.router = router;
    this.map = new Map();
    this.list = [];
    this.furniture = []; // fallback furniture to draw when no interior owner furnishes a room
    this.obstacles = new Map();
    router.obstacles = this.obstacles;
    this.external = 0;
    this._initHall();
    this._initObstacles();
    this._initOutdoor();
    adaptGrounds(this);
    if (this.yards?.length) router.yard = { at: (q) => yardAt(this, q[0], q[1], q[2]), route: (a, b) => yardRoute(this, a, b) };
  }
  accessAt(pos) { return accessAt(this, pos); }

  // ------------------------------------------------------------------ services
  _svc(roomId) {
    const S = this.env.services; if (!S) return [];
    const out = [], owner = roomOwner(roomId);
    const I = S.get('interiors'), H = S.get('halls');
    if (owner === 'halls') { if (I) out.push(I); if (H) out.push(H); } else if (I) out.push(I);
    return out;
  }
  _call(roomId, fn) {
    for (const s of this._svc(roomId)) {
      if (typeof s[fn] !== 'function') continue;
      try { const r = s[fn](roomId); if (Array.isArray(r) && r.length) return r; } catch { /* tolerate */ }
    }
    return null;
  }
  isBuilt(roomId) { for (const s of this._svc(roomId)) { try { if (s.isBuilt?.(roomId)) return true; } catch {} } return false; }
  /** True when nobody furnishes this room, so drawing simple stand-in furniture is safe. */
  unfurnished(roomId) {
    const S = this.env.services; if (!S) return true;
    const I = S.get('interiors'), H = S.get('halls');
    const own = roomOwner(roomId) === 'halls' ? H || I : I;
    if (!own || own.placeholder || own.fallback) return true;
    // an owner that left this room unbuilt
    try { return typeof own.isBuilt === 'function' && !own.isBuilt(roomId) && !this.isBuilt(roomId); } catch { return false; }
  }

  // ------------------------------------------------------------------ helpers
  _blocked(x, y, z, r = 0.3) {
    const C = this.col; if (!C) return false;
    const S = this.router.space;
    if (this._cur && S.solid(this._cur)) return S.blocked(x, y, z, r) || Math.abs(S.floor(x, y, z) - y) > 0.4;
    const W = C.world || C;
    if (!W.query || !W.colliders || W.colliders.size === 0) return false;
    const list = W.query([x - r, y + 0.5, z - r], [x + r, y + 1.5, z + r], 1 | 4 | 8, (this._q ||= []));
    for (const c of list) {
      if (typeof c.tag === 'string' && (c.tag.startsWith('shell:') || c.tag.includes(':door:'))) continue;
      if (c.type === 'ramp') continue;
      if (c.type === 'cylinder' || c.type === 'sphere') { if (Math.hypot(x - c.center[0], z - c.center[2]) < c.radius + r) return true; continue; }
      const dx = x - c.center[0], dz = z - c.center[2];
      const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      if (Math.abs(lx) < c.half[0] + r && Math.abs(lz) < c.half[2] + r) return true;
    }
    return false;
  }
  groundY(x, z, ref) {
    let y = this.terrain.heightAt(x, z);
    const C = this.col;
    if (C && ref !== undefined) {
      const W = C.world || C;
      if (W.colliders?.size || W.groundProviders?.length) {
        const g = W.groundAt(x, z, Math.max(y, ref) + 0.8, { filter: null });
        if (g.y > y && g.y < Math.max(y, ref) + 0.8 && !(typeof g.collider?.tag === 'string' && g.collider.tag.startsWith('shell:'))) y = g.y;
      }
    }
    return y;
  }

  _make(id, o) {
    const p = { id, name: id, kind: 'room', room: null, node: -1, center: [0, 0, 0], outdoor: false, radius: 10, seats: [], beds: [], stands: [], groups: [], teacher: null,
      source: 'fallback', built: false, used: 0, cap: 20, overflow: 0, wander: null, ...o };
    p.idx = this.list.length; this.list.push(p); this.map.set(id, p);
    return p;
  }
  spot(p, x, y, z, yaw, kind = 'stand', o = {}) {
    const seated = SEATED.has(kind);
    const s = { x, y, z, yaw, kind: seated && !['bench', 'chair', 'stool', 'sofa', 'floor'].includes(kind) ? 'chair' : kind, h: o.height ?? (kind === 'bed' ? 0.55 : kind === 'floor' ? 0.12 : seated ? 0.45 : 0),
      seated, house: o.house || null, owner: null, group: null, place: p, staff: !!o.staff, i: 0, ax: x, az: z };
    // approach point: behind benches, in front of chairs/sofas
    const back = kind === 'bench' || kind === 'stool' ? -0.7 : kind === 'bed' ? 0 : seated ? 0.6 : 0;
    s.ax = x + Math.sin(yaw) * back; s.az = z + Math.cos(yaw) * back;
    if (o.approach) { s.ax = o.approach[0]; s.az = o.approach[1]; }
    const arr = kind === 'bed' ? p.beds : seated ? p.seats : p.stands;
    s.i = arr.length; arr.push(s);
    return s;
  }
  group(p, x, y, z, n, R, o = {}) {
    const g = { x, y, z, spots: [], place: p, speaker: 0, t: R() * 10, tag: o.tag || null, i: p.groups.length };
    const rad = o.r || (n <= 2 ? 0.6 : 0.55 + n * 0.17);
    const a0 = R() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + (R() - 0.5) * 0.4, rr = rad * (0.9 + R() * 0.25);
      const sx = x + Math.cos(a) * rr, sz = z + Math.sin(a) * rr;
      const sy = p.outdoor && !p.room ? this.groundY(sx, sz, y) : y;
      const s = this.spot(p, sx, sy, sz, yawTo(x - sx, z - sz) + (R() - 0.5) * 0.3, o.kind || 'stand');
      s.group = g; g.spots.push(s);
    }
    p.groups.push(g);
    return g;
  }

  // ------------------------------------------------------------------ Great Hall
  _initHall() {
    const r = this.plan.room('great_hall'); if (!r) return;
    const L = r.layout || {};
    const H = (this.hall = { room: r, y: r.y, tables: [], x0: r.bounds.min[0] + 0.8, x1: r.bounds.max[0] - 0.8, z0: r.bounds.min[2] + 0.8, z1: r.bounds.max[2] - 0.8 });
    H.tables = (L.tables || []).map((t) => ({ house: t.house, x: t.from[0], z0: Math.min(t.from[2], t.to[2]), z1: Math.max(t.from[2], t.to[2]), hw: 1.45 }));
    this._hallGeom();
    H.route = (a, b) => this.hallRoute(a, b);
    this.router.setHall(H);
  }
  _hallGeom() {
    const H = this.hall; H.tables.sort((a, b) => a.x - b.x);
    if (!H.tables.length) { H.tz0 = H.tz1 = 0; H.aisles = [H.room.center[0]]; return; }
    H.tz0 = Math.min(...H.tables.map((t) => t.z0)); H.tz1 = Math.max(...H.tables.map((t) => t.z1));
    const A = [Math.max(H.x0 + 0.6, (H.x0 + H.tables[0].x - H.tables[0].hw) / 2)];
    for (let i = 0; i + 1 < H.tables.length; i++) A.push((H.tables[i].x + H.tables[i].hw + H.tables[i + 1].x - H.tables[i + 1].hw) / 2);
    const last = H.tables[H.tables.length - 1];
    A.push(Math.min(H.x1 - 0.6, (H.x1 + last.x + last.hw) / 2));
    H.aisles = A;
    H.crossN = Math.max(H.z0 + 1, H.tz0 - 2.2); H.crossS = Math.min(H.z1 - 1, H.tz1 + 2.2);
  }
  _aisleOf(x) {
    const T = this.hall.tables; let i = 0;
    while (i < T.length && x > T[i].x) i++;
    return i;
  }
  /** Waypoints (excluding endpoints) that walk around the long tables. */
  hallRoute(a, b) {
    const H = this.hall; if (!H.tables.length) return [];
    const inBand = (p) => p[2] > H.tz0 - 0.8 && p[2] < H.tz1 + 0.8;
    const ia = this._aisleOf(a[0]), ib = this._aisleOf(b[0]);
    const bandA = inBand(a), bandB = inBand(b);
    if (!bandA && !bandB && (a[2] < H.tz0) === (b[2] < H.tz0)) return [];
    if (ia === ib) return [];
    const y = H.y;
    const ax = bandA ? H.aisles[ia] : a[0], bx = bandB ? H.aisles[ib] : b[0];
    let cz;
    if (!bandA) cz = a[2] < H.tz0 ? Math.min(a[2], H.crossN) : Math.max(a[2], H.crossS);
    else if (!bandB) cz = b[2] < H.tz0 ? Math.min(b[2], H.crossN) : Math.max(b[2], H.crossS);
    else cz = (a[2] - H.crossN) + (b[2] - H.crossN) < (H.crossS - a[2]) + (H.crossS - b[2]) ? H.crossN : H.crossS;
    if (!bandA) cz = a[2] < H.tz0 ? H.crossN : H.crossS;
    if (!bandB && bandA) cz = b[2] < H.tz0 ? H.crossN : H.crossS;
    const out = [];
    if (bandA) { out.push([ax, y, a[2]]); out.push([ax, y, cz]); }
    if (bandB) { out.push([bx, y, cz]); out.push([bx, y, b[2]]); }
    return out;
  }

  _initObstacles() {
    // keep shortcut lines off the body of the marble staircase
    const m = this.plan.stair('marble_stair');
    if (m) {
      const cx = (m.from[0] + m.to[0]) / 2, cz = (m.from[2] + m.to[2]) / 2;
      this.obstacles.set(m.a, [{ x: cx, z: cz + 1.5, hx: m.width / 2 + 0.6, hz: Math.abs(m.to[2] - m.from[2]) / 2 - 1.5 }]);
    }
  }

  // ------------------------------------------------------------------ rooms
  get(id) {
    let p = this.map.get(id);
    if (p === undefined) { id = ALIAS[id] || id; p = this.map.get(id); }
    if (!p) { const r = this.plan.roomById[id]; if (!r) return null; p = this._room(r); }
    if (!p.built) this._build(p);
    return p;
  }
  peek(id) { const p = this.map.get(id); return p !== undefined ? p : this._peek(id); }
  _peek(id) { id = ALIAS[id] || id; return this.map.get(id) || (this.plan.roomById[id] ? this._room(this.plan.roomById[id]) : null); }

  _room(r) {
    const n = this.router.node(r.id) || this.router.nearestInRoom(r.id, r.center[0], r.center[1]);
    const capBy = { dorm: 40, common: 70, classroom: Math.round(r.area / 4.5), library: 140, hall: r.id === 'great_hall' ? 560 : 80, corridor: 16 };
    return this._make(r.id, { name: r.name, kind: r.kind, room: r, node: n ? n.i : -1, center: [r.center[0], r.y, r.center[1]], dropped: !!n?.src?.merged, outdoor: !!r.outdoor,
      radius: Math.max(r.size[0], r.size[1]) / 2, cap: capBy[r.kind] || Math.max(4, Math.round(r.area / 6)), house: r.house || null });
  }

  _frame(r) {
    const c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0);
    return {
      c, s, hx: r.size[0] / 2, hz: r.size[1] / 2,
      w: (lx, lz) => [r.center[0] + lx * c + lz * s, r.center[1] - lx * s + lz * c],
      l: (x, z) => { const dx = x - r.center[0], dz = z - r.center[1]; return [dx * c - dz * s, dx * s + dz * c]; },
      yaw: (lx, lz) => yawTo(lx * c + lz * s, -lx * s + lz * c),
    };
  }
  _entries(r) {
    const out = [];
    for (const d of this.plan.doorsOf(r.id)) { const p = d.via ? (d.a === r.id ? d.via[0] : d.via[d.via.length - 1]) : d.pos; out.push(this.router.clampToRoom(r, p, 0.5)); }
    for (const st of this.plan.stairs) { if (!st.stops.includes(r.id)) continue; for (const f of st.flights) { if (f.a === r.id) out.push(f.from); if (f.b === r.id) out.push(f.to); } }
    return out;
  }

  _build(p) {
    p.built = true;
    if (!p.room) return;
    const S = this.router.space;
    try { this._furnish(p); } finally { S.closeRoom(); }
  }
  _furnish(p) {
    const r = p.room, R = rng(hashString('npcs:' + r.id));
    this._cur = r;
    const ext = this._call(r.id, 'getSeats');
    const spawns = this._call(r.id, 'getSpawnPoints');
    p.entries = this._entries(r);
    if (ext) {
      p.source = 'interiors'; this.external++;
      for (const e of ext) {
        const pos = e.pos || e.position; if (!pos) continue;
        let kind = e.kind || 'chair';
        if (kind === 'standing' || kind === 'teacher' || kind === 'lectern') kind = 'stand';
        const staff = e.staff || e.role === 'staff' || e.role === 'teacher' || e.house === 'staff' || e.house === 'teachers' || (Array.isArray(e.tags) && (e.tags.includes('staff') || e.tags.includes('teacher'))) || e.teacher;
        const s = this.spot(p, pos[0], pos[1], pos[2], e.yaw || 0, kind, { height: e.height, house: typeof e.house === 'string' && !staff ? e.house : null, staff });
        if (r.id === 'great_hall' && !s.house && (pos[1] > r.y + 0.4 || (r.layout?.dais && Math.abs(pos[2] - r.layout.dais.center[2]) < r.layout.dais.size[1] / 2 + 1))) s.staff = true;
        if ((e.teacher || e.role === 'teacher' || e.kind === 'teacher' || e.kind === 'lectern' || e.tag === 'teacher') && r.id !== 'great_hall') {
          s.teacher = true;
          if (!p.teacher || (p.teacher.seated && !s.seated)) { if (p.teacher?.seated) p.desk = p.teacher; p.teacher = s; } else if (s.seated) p.desk = s;
        }
      }
      // keep pupils' seats apart from the master's chair
      if (p.teacher && r.kind === 'classroom') { p.staffSeats = p.seats.filter((s) => s.teacher); p.seats = p.seats.filter((s) => !s.teacher); }
      if (r.id === 'great_hall') this._inferTables(p);
      this._clusterSeats(p);
    }
    const sp = [];
    if (spawns) for (const e of spawns) {
      const pos = Array.isArray(e) || ArrayBuffer.isView(e) ? e : e.pos || e.position; if (!pos || pos.length < 3) continue;
      if (e.teacher || e.role === 'teacher' || e.kind === 'teacher' || e.tag === 'teacher') { if (p.teacher && !p.teacher.seated) continue; if (p.teacher) p.desk = p.teacher; p.teacher = this.spot(p, pos[0], pos[1], pos[2], e.yaw || 0, 'stand'); p.teacher.teacher = true; continue; }
      sp.push([pos[0], pos[1], pos[2], e.yaw]);
    }
    p.spawns = sp;
    const real = this.isBuilt(r.id) && !this.unfurnished(r.id);
    if (r.id !== 'great_hall' && this.router.space.solid(r)) this.router.space.openRoom(r);
    if (!ext && !(real && ['corridor', 'landing', 'hall', 'gallery', 'tower_room'].includes(r.kind) && r.id !== 'great_hall')) this._fallback(p, R);
    else this._extraStands(p, R);
    if (r.id !== 'great_hall') for (const q of sp) {
      if (p.stands.length > 60) break;
      // turn supplied spawn points into small conversation circles where there is room
      if (p.groups.length < 12 && !['classroom', 'dorm', 'library'].includes(r.kind) && !p.groups.some((g) => Math.hypot(g.x - q[0], g.z - q[2]) < 2.5) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => !this._blocked(q[0] + u, q[1], q[2] + v, 0.3))) this.group(p, q[0], q[1], q[2], 3, R);
      else if (!p.stands.some((s) => Math.hypot(s.x - q[0], s.z - q[2]) < 0.8)) this.spot(p, q[0], q[1], q[2], q[3] ?? R() * TAU, 'stand');
    }
    if (r.kind === 'classroom' && !p.teacher) this._teacherSpot(p);
    if (r.kind === 'classroom' && ext && p.teacher) {
      // order seats front to back, and face standers toward the teacher
      const T = p.teacher, d = (s) => Math.hypot(s.x - T.x, s.z - T.z);
      p.seats.sort((a, b) => d(a) - d(b));
      for (const s of p.stands) if (!s.teacher) { s.yaw = yawTo(T.x - s.x, T.z - s.z); s.group = null; }
    }
    if (r.id === 'hero_study') this._heroSeat(p);
    if (r.id === 'great_hall') {
      // where each diner's plate stands
      for (const s of p.seats) {
        if (s.staff || s.kind !== 'bench') continue;
        const t = this.hall.tables.find((q) => Math.abs(q.x - s.x) < 1.6 && s.z > q.z0 - 1 && s.z < q.z1 + 1);
        if (t) s.reach = Math.abs(t.x - s.x) - 0.65 + 0.2;
      }
      p.byHouse = {};
      for (const s of p.seats) { const k = s.staff ? 'staff' : s.house || 'any'; (p.byHouse[k] ||= []).push(s); }
      p.cap = p.seats.length;
    } else if (r.kind === 'common' || r.kind === 'library' || r.kind === 'classroom' || r.kind === 'study') p.cap = Math.max(6, p.seats.length + Math.min(p.stands.length, r.kind === 'classroom' ? 8 : 24));
    this._cur = null;
  }

  /** Re-query interiors for a room (late-built interiors). Returns true if seats changed. */
  refresh(id) {
    const p = this.map.get(id); if (!p || !p.room || !p.built || p.source !== 'fallback') return false;
    if (!this._call(id, 'getSeats')) return false;
    p.seats = []; p.beds = []; p.stands = []; p.groups = []; p.teacher = null; p.hero = null; p.desk = null; p.staffSeats = null;
    this.furniture = this.furniture.filter((f) => f.room !== id);
    this._build(p); return true;
  }

  _inferTables(p) {
    const H = this.hall, S = p.seats.filter((s) => !s.staff);
    if (S.length < 20) return;
    // cluster along x: facing pairs sit either side of a table axis
    const xs = S.map((s) => ({ x: s.x + Math.sin(s.yaw) * 1.0, s })).sort((a, b) => a.x - b.x);
    const cl = []; let cur = null;
    for (const e of xs) { if (!cur || e.x - cur.max > 1.6) cl.push((cur = { max: e.x, items: [] })); cur.items.push(e); cur.max = e.x; }
    const T = cl.filter((c) => c.items.length >= 6).map((c) => {
      const x = c.items.reduce((a, e) => a + e.x, 0) / c.items.length;
      let z0 = Infinity, z1 = -Infinity, hw = 0.8; const votes = {};
      for (const { s } of c.items) { z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); hw = Math.max(hw, Math.abs(s.x - x) + 0.35); if (s.house) votes[s.house] = (votes[s.house] || 0) + 1; }
      let house = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
      if (!house) { const near = (H.room.layout?.tables || []).slice().sort((a, b) => Math.abs(a.from[0] - x) - Math.abs(b.from[0] - x))[0]; house = near?.house; }
      for (const { s } of c.items) if (!s.house) s.house = house;
      return { house, x, z0: z0 - 0.5, z1: z1 + 0.5, hw: Math.min(hw, 2.2) };
    });
    if (T.length >= 2 && T.length <= 8) { H.tables = T; this._hallGeom(); this.router.setHall(H); }
  }

  _clusterSeats(p) {
    // neighbouring seats form loose conversation groups
    if (p.room?.kind === 'classroom') return;
    const free = p.seats.filter((s) => !s.group);
    for (const s of free) {
      if (s.group) continue;
      const g = { x: s.x, y: s.y, z: s.z, spots: [s], place: p, speaker: 0, t: Math.random() * 10, i: p.groups.length, seated: true };
      s.group = g;
      for (const o of free) { if (g.spots.length >= 5) break; if (!o.group && Math.abs(o.x - s.x) < 3 && Math.abs(o.z - s.z) < 3 && Math.hypot(o.x - s.x, o.z - s.z) < 3.2) { o.group = g; g.spots.push(o); } }
      g.x = g.spots.reduce((a, q) => a + q.x, 0) / g.spots.length; g.z = g.spots.reduce((a, q) => a + q.z, 0) / g.spots.length;
      p.groups.push(g);
    }
  }

  _ok(p, x, z, clearEntry = 2.2, clearLines = true) {
    const r = p.room;
    if (this.plan.geom.shapeSDF(r, x, z) > -0.7) return false;
    for (const e of p.entries) {
      if (Math.hypot(e[0] - x, e[2] - z) < clearEntry) return false;
      if (clearLines && this.plan.geom.segDist(x, z, e[0], e[2], r.center[0], r.center[1]) < 0.9) return false;
    }
    return !this._blocked(x, r.y, z, 0.35);
  }

  _furn(p, type, x, y, z, sx, sy, sz, yaw = 0) { if (p.drawFurn) this.furniture.push({ room: p.id, type, x, y, z, sx, sy, sz, yaw }); }

  _fallback(p, R) {
    const r = p.room, F = this._frame(r), y = r.y;
    p.drawFurn = this.unfurnished(r.id);
    if (!p.drawFurn && this.isBuilt(r.id) && r.id !== 'great_hall') { this._extraStands(p, R); return; } // furnished by its owner but without seats: stand
    const add = (lx, lz, fx, fz, kind, o) => { const [x, z] = F.w(lx, lz); return this.spot(p, x, y, z, F.yaw(fx, fz), kind, o); };
    switch (r.id === 'great_hall' ? 'great_hall' : r.kind) {
      case 'great_hall': {
        const built = this.isBuilt(r.id);
        for (const t of this.hall.tables) {
          const len = t.z1 - t.z0, n = Math.floor((len - 1) / 0.82);
          if (!built) this._furn(p, 'table', t.x, y, (t.z0 + t.z1) / 2, 1.3, 0.78, len);
          for (const side of [-1, 1]) {
            this._furn(p, 'bench', t.x + side * 1.08, y, (t.z0 + t.z1) / 2, 0.36, 0.45, len - 0.6);
            for (let i = 0; i < n; i++) {
              const z = t.z0 + 0.9 + (i * (len - 1.8)) / Math.max(1, n - 1) + (R() - 0.5) * 0.12;
              this.spot(p, t.x + side * (1.08 + (R() - 0.5) * 0.06), y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 'bench', { house: t.house, approach: [t.x + side * 2.0, z] });
            }
          }
        }
        const D = r.layout?.dais;
        if (D) {
          let dy = D.center[1];
          const g = this.col?.groundAt?.(D.center[0], D.center[2], D.center[1] + 0.5);
          const hasDais = g && g.collider && Math.abs(g.y - dy) < 0.3;
          if (!hasDais) { if (p.drawFurn) this._furn(p, 'dais', D.center[0], y, D.center[2], D.size[0], dy - y, D.size[1]); else dy = y; }
          this._furn(p, 'table', D.center[0], dy, D.center[2] - 0.6, D.size[0] - 3, 0.8, 1.2);
          const n = 22;
          for (let i = 0; i < n; i++) {
            const k = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2);
            const x = D.center[0] + k * 1.0;
            this.spot(p, x, dy, D.center[2] + 0.5, Math.PI, 'chair', { staff: true, height: 0.48, approach: [x, D.center[2] + 1.6] });
            this._furn(p, 'chair', x, dy, D.center[2] + 0.55, 0.55, 0.48, 0.5, Math.PI);
          }
        }
        this._clusterSeats(p);
        break;
      }
      case 'classroom': {
        if (r.shape === 'round') {
          const e = p.entries[0] || [r.center[0] + 1, y, r.center[1]];
          const a0 = Math.atan2(e[2] - r.center[1], e[0] - r.center[0]);
          const fa = a0 + Math.PI, fx = r.center[0] + Math.cos(fa) * r.radius * 0.55, fz = r.center[1] + Math.sin(fa) * r.radius * 0.55;
          p.teacher = this.spot(p, fx, y, fz, yawTo(-Math.cos(fa), -Math.sin(fa)), 'stand'); p.teacher.teacher = true;
          for (let ring = 2.6; ring < r.radius * 1.5; ring += 1.7) {
            const n = Math.floor((ring * 2.2) / 1.1);
            for (let i = 0; i <= n; i++) {
              const a = fa + Math.PI + (i / n - 0.5) * 2.2, x = fx + Math.cos(a) * ring, z = fz + Math.sin(a) * ring;
              if (Math.abs(i / n - 0.5) < 0.06 || !this._ok(p, x, z, 2.5, false)) continue;
              const kind = r.subject === 'divination' ? 'floor' : 'chair';
              const s = this.spot(p, x, y, z, yawTo(fx - x, fz - z), kind, { approach: [x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7] });
              if (kind === 'chair') this._furn(p, 'desk', x - Math.cos(a) * 0.55, y, z - Math.sin(a) * 0.55, 0.9, 0.75, 0.5, s.yaw), this._furn(p, 'stool', x, y, z, 0.4, 0.45, 0.4, s.yaw);
            }
          }
          break;
        }
        // long axis = u
        const alongX = F.hx >= F.hz, hu = alongX ? F.hx : F.hz, hv = alongX ? F.hz : F.hx;
        const e = p.entries[0] ? F.l(p.entries[0][0], p.entries[0][2]) : [-hu, 0];
        const eu = alongX ? e[0] : e[1];
        const dir = eu > 0.5 ? -1 : 1; // front at the end away from the door
        const UV = (u, v) => (alongX ? [u * dir, v] : [v, u * dir]);
        const [tx, tz] = UV(hu - 1.8, 0), [bx, bz] = UV(-1, 0);
        p.teacher = add(tx, tz, bx, bz, 'stand'); p.teacher.teacher = true;
        const fyaw = F.yaw(...UV(1, 0));
        const practical = r.subject === 'potions';
        const du = practical ? 2.4 : 1.55, dv = practical ? 1.3 : 1.05;
        const rows = Math.floor((2 * hu - 5.5) / du), cols = Math.min(5, Math.floor((hv - 1.6) / dv));
        for (let i = 0; i < rows && p.seats.length < 48; i++) for (let j = 0; j < cols; j++) for (const sd of [-1, 1]) {
          const u = hu - 4.6 - i * du, v = sd * (1.0 + j * dv + 0.3);
          const [lx, lz] = UV(u, v), [x, z] = F.w(lx, lz);
          if (!this._ok(p, x, z, 2.4, false)) continue;
          const [ax, az] = F.w(...UV(u - 0.75, v));
          this.spot(p, x, y, z, fyaw, practical ? 'stool' : 'chair', { approach: [ax, az] });
          const [dx, dz] = F.w(...UV(u + 0.6, v));
          this._furn(p, 'desk', dx, y, dz, 0.95, practical ? 0.9 : 0.75, 0.55, fyaw);
          this._furn(p, 'stool', x, y, z, 0.4, 0.45, 0.4, fyaw);
        }
        break;
      }
      case 'dorm': case 'quarters': case 'hospital': {
        const want = r.kind === 'quarters' ? 2 : r.kind === 'hospital' ? 16 : 14;
        const beds = [];
        if (r.shape === 'round') {
          const n = Math.min(want, Math.floor((TAU * (r.radius - 1.5)) / 2.3));
          for (let i = 0; i < n; i++) { const a = (i / n) * TAU, rr = r.radius - 1.5; beds.push([r.center[0] + Math.cos(a) * rr, r.center[1] + Math.sin(a) * rr, yawTo(-Math.cos(a), -Math.sin(a))]); }
        } else {
          const alongX = F.hx >= F.hz, hu = alongX ? F.hx : F.hz, hv = alongX ? F.hz : F.hx;
          const n = Math.max(1, Math.min(Math.ceil(want / 2), Math.floor((2 * hu - 1) / 2.2)));
          for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
            const u = -hu + ((i + 0.5) * 2 * hu) / n, v = sd * (hv - 1.4);
            const [x, z] = alongX ? F.w(u, v) : F.w(v, u);
            beds.push([x, z, alongX ? F.yaw(0, -sd) : F.yaw(-sd, 0)]);
          }
        }
        for (const [x, z, yaw] of beds) {
          if (p.beds.length >= want || !this._ok(p, x, z, 2.6, false)) continue;
          this.spot(p, x, y, z, yaw, 'bed', { height: 0.55, approach: [x + Math.sin(yaw) * 1.4, z + Math.cos(yaw) * 1.4] });
          this._furn(p, 'bed', x, y, z, 1.0, 0.55, 2.0, yaw);
        }
        break;
      }
      case 'library': case 'study': case 'staff': case 'office': case 'common': case 'antechamber': {
        const common = r.kind === 'common' || r.kind === 'staff' || r.kind === 'antechamber';
        const maxC = r.kind === 'office' ? 1 : r.id === 'hero_study' ? 0 : 60;
        let made = 0;
        const step = common ? 3.7 : 3.6;
        const cand = [];
        for (let lx = -F.hx + 2.2; lx <= F.hx - 2.2; lx += step) for (let lz = -F.hz + 2.2; lz <= F.hz - 2.2; lz += step * (common ? 1 : 0.95)) cand.push([lx + (common ? (R() - 0.5) * 1.2 : 0), lz + (common ? (R() - 0.5) * 1.2 : 0)]);
        if (r.kind === 'office') cand.sort((a, b) => Math.hypot(a[0] - 2, a[1] - 1) - Math.hypot(b[0] - 2, b[1] - 1));
        for (const [lx, lz] of cand) {
          if (made >= maxC) break;
          const [x, z] = F.w(lx, lz);
          if (!this._ok(p, x, z, 3.0, !common || r.radius === undefined || r.radius > 10) || this.plan.geom.shapeSDF(r, x, z) > -1.8) continue;
          made++;
          if (common) {
            const g = this.group(p, x, y, z, 3 + Math.floor(R() * 3), R, { kind: R() < 0.6 ? 'sofa' : 'chair', r: 1.35 });
            g.seated = true;
            for (const s of g.spots) { s.ax = x + (s.x - x) * 0.45; s.az = z + (s.z - z) * 0.45; this._furn(p, s.kind === 'sofa' ? 'sofa' : 'chair', s.x, y, s.z, 0.8, 0.45, 0.7, s.yaw); }
            this._furn(p, 'lowtable', x, y, z, 0.7, 0.42, 0.7, 0);
          } else {
            const g = { x, y, z, spots: [], place: p, speaker: 0, t: R() * 10, i: p.groups.length, seated: true }; p.groups.push(g);
            this._furn(p, 'table', x, y, z, 2.0, 0.76, 1.0, r.yaw || 0);
            for (const sd of [-1, 1]) for (const o of r.kind === 'office' ? [0] : [-0.5, 0.5]) {
              if (r.kind === 'office' && sd > 0) continue;
              const [ax, az] = F.w(lx + o, lz + sd * 1.6);
              const s = add(lx + o, lz + sd * 0.85, 0, -sd, 'chair', { approach: [ax, az] }); s.group = g; g.spots.push(s);
              this._furn(p, 'chair', s.x, y, s.z, 0.45, 0.45, 0.45, s.yaw);
            }
          }
        }
        break;
      }
      default: break;
    }
    this._extraStands(p, R);
  }

  _extraStands(p, R) {
    const r = p.room, F = this._frame(r);
    const want = { corridor: 5, hall: r.id === 'great_hall' ? 0 : 14, landing: 2, common: 8, classroom: 2, library: 4, dorm: 3, kitchen: 12, deck: 6, gallery: 5, disused: 4 }[r.kind] ?? 3;
    if (r.virtual || r.id === 'stair_well') return;
    let made = 0;
    const taken = [...p.groups.map((g) => [g.x, g.z]), ...p.beds.map((b) => [b.x, b.z])];
    const narrow = Math.min(F.hx, F.hz) < 3.2;
    for (let i = 0; i < want * 8 && made < want; i++) {
      let lx = (R() * 2 - 1) * (F.hx - 1.2), lz = (R() * 2 - 1) * (F.hz - 1.2);
      if (narrow) { if (F.hx > F.hz) lz = (R() < 0.5 ? -1 : 1) * Math.max(0, F.hz - 1.1); else lx = (R() < 0.5 ? -1 : 1) * Math.max(0, F.hx - 1.1); }
      const [x, z] = F.w(lx, lz);
      if (this.plan.geom.shapeSDF(r, x, z) > -1.1) continue;
      if (p.entries.some((e) => Math.hypot(e[0] - x, e[2] - z) < 2.5)) continue;
      if ((this.obstacles.get(r.id) || []).some((b) => Math.abs(x - b.x) < b.hx + 1.5 && Math.abs(z - b.z) < b.hz + 3)) continue;
      if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < (narrow ? 4 : 2.8))) continue;
      if (p.seats.some((s) => Math.abs(s.x - x) < 1.6 && Math.abs(s.z - z) < 1.6)) continue;
      if (this._blocked(x, r.y, z, 0.8)) continue;
      taken.push([x, z]); made++;
      this.group(p, x, r.y, z, narrow ? 2 + (R() < 0.4 ? 1 : 0) : 2 + Math.floor(R() * 3), R);
    }
    // solo standing spots
    const solo = r.kind === 'deck' ? 30 : r.kind === 'kitchen' ? 30 : r.kind === 'classroom' ? (p.source === 'interiors' ? clamp(40 - p.seats.length, 8, 30) : 16) : r.kind === 'disused' ? 16 : r.id === 'great_hall' ? 0 : 8;
    for (let i = 0, k = 0; i < solo * 5 && k < solo; i++) {
      let x, z, yaw = R() * TAU;
      if (r.kind === 'deck') { const a = (k / solo) * TAU + R() * 0.1, rr = r.radius * (k % 2 ? 0.78 : 0.55); x = r.center[0] + Math.cos(a) * rr; z = r.center[1] + Math.sin(a) * rr; yaw = yawTo(Math.cos(a), Math.sin(a)); }
      else [x, z] = F.w((R() * 2 - 1) * (F.hx - 1), (R() * 2 - 1) * (F.hz - 1));
      if (this.plan.geom.shapeSDF(r, x, z) > -0.8 || this._blocked(x, r.y, z, 0.3)) continue;
      if ((this.obstacles.get(r.id) || []).some((b) => Math.abs(x - b.x) < b.hx + 1 && Math.abs(z - b.z) < b.hz + 2)) continue;
      if (p.seats.some((s) => Math.abs(s.x - x) < 0.9 && Math.abs(s.z - z) < 0.9) || p.stands.some((s) => Math.abs(s.x - x) < 0.9 && Math.abs(s.z - z) < 0.9)) continue;
      this.spot(p, x, r.y, z, yaw, 'stand'); k++;
    }
  }

  _teacherSpot(p) {
    const r = p.room;
    if (p.seats.length) {
      let fx = 0, fz = 0, cx = 0, cz = 0, front = -Infinity;
      for (const s of p.seats) { fx += Math.sin(s.yaw); fz += Math.cos(s.yaw); cx += s.x; cz += s.z; }
      const l = Math.hypot(fx, fz); cx /= p.seats.length; cz /= p.seats.length;
      if (l > p.seats.length * 0.4) {
        fx /= l; fz /= l;
        for (const s of p.seats) front = Math.max(front, (s.x - cx) * fx + (s.z - cz) * fz);
        const q = this.router.clampToRoom(r, [cx + fx * (front + 2.8), r.y, cz + fz * (front + 2.8)], 1.2);
        p.teacher = this.spot(p, q[0], r.y, q[2], yawTo(-fx, -fz), 'stand'); p.teacher.teacher = true; return;
      }
      p.teacher = this.spot(p, cx, r.y, cz, 0, 'stand'); p.teacher.teacher = true; return;
    }
    p.teacher = this.spot(p, r.center[0], r.y, r.center[1], 0, 'stand'); p.teacher.teacher = true;
  }

  _heroSeat(p) {
    const a = this.plan.anchor('hero_window_seat'); if (!a) return;
    let best = null, bd = 2.5;
    for (const s of p.seats) { const d = Math.hypot(s.x - a.pos[0], s.z - a.pos[2]); if (d < bd) { bd = d; best = s; } }
    const made = !best;
    if (!best) best = this.spot(p, a.pos[0], a.pos[1], a.pos[2], a.yaw, 'chair', { height: 0.45 });
    best.reserved = true; p.hero = best;
    // The reader is watched from outside, so she sits along the seat, turned three-quarters toward the glass.
    const w = this.plan.anchor('hero_window');
    if (w && w.normal && best.seated) {
      const out = Math.atan2(w.normal[0], w.normal[2]), nx = Math.sin(out), nz = Math.cos(out), tx = nz, tz = -nx;
      // keep the general direction of the anchor along the wall
      const dir = Math.sin(a.yaw - out) >= 0 ? 1 : -1;
      const turn = 1.0; // radians off the outward normal
      const yaw = out + dir * turn;
      const built = !made && p.source !== 'fallback' && bd < 0.3;
      // shift back into the bay so the drawn-up legs stay on the cushion
      const ds = built ? HERO_AT[0] * dir : 0, dn = built ? HERO_AT[1] : 0;
      best.ax = best.x + Math.sin(best.yaw) * 0.7; best.az = best.z + Math.cos(best.yaw) * 0.7;
      best.x += tx * ds + nx * dn; best.z += tz * ds + nz * dn;
      best.yaw = yaw;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      // key light from in front and the window side, a little above eye level
      let lx = fx * 0.75 + nx * 0.6, ly = 0.45, lz = fz * 0.75 + nz * 0.6; const l = Math.hypot(lx, ly, lz);
      best.hero = { side: -dir, light: [lx / l, ly / l, lz / l], glow: 0.4 };
      best.kind = 'sofa'; best.h += 0.03; // perched on the cushions
      if (best.group) { best.group.spots = best.group.spots.filter((q) => q !== best); best.group = null; }
    }
    if (made && p.source === 'fallback') this._furn(p, 'sofa', best.x + Math.sin(best.yaw) * 0.2, best.y, best.z + Math.cos(best.yaw) * 0.2, 0.9, 0.45, 1.3, best.yaw);
    // a second place for the handover between readers
    let s2 = p.seats.filter((s) => s !== best).sort((u, v) => Math.hypot(u.x - best.x, u.z - best.z) - Math.hypot(v.x - best.x, v.z - best.z))[0];
    if (!s2) { const q = this.router.clampToRoom(p.room, [best.x + (p.room.center[0] - best.x) * 0.6 - 1.5, best.y, best.z + (p.room.center[1] - best.z) * 0.6], 1); s2 = this.spot(p, q[0], q[1], q[2], yawTo(best.x - q[0], best.z - q[2]), 'stand'); }
    s2.reserved = true; p.heroSpot2 = s2;
    p.stands = p.stands.filter((s) => Math.hypot(s.x - best.x, s.z - best.z) > 3);
    p.groups = p.groups.filter((g) => g.seated || Math.hypot(g.x - best.x, g.z - best.z) > 3);
  }

  // ------------------------------------------------------------------ outdoors
  _outNode(x, y, z, prefer) {
    if (prefer) { const n = this.router.node(prefer); if (n) return n.i; }
    let best = null, bd = Infinity;
    for (const n of this.router.nodes) {
      if (n.room || n.dead || !n.out.length) continue;
      const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best ? best.i : -1;
  }
  _walkable(x, z, refY, tol = 6) {
    const T = this.terrain;
    if (T.buildingDistance(x, z) < 2.5) return false;
    const y = T.heightAt(x, z);
    if (y < this.plan.waterLevel + 0.35) return false;
    if (refY !== undefined && Math.abs(y - refY) > tol) return false;
    const s = Math.abs(T.heightAt(x + 1, z) - y) + Math.abs(T.heightAt(x, z + 1) - y);
    if (s > 0.45) return false;
    return !this._blocked(x, y, z, 0.9);
  }
  _lineClear(ax, az, bx, bz) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 3);
    for (let i = 1; i < n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; if (this.terrain.buildingDistance(x, z) < 0.8) return false; }
    return true;
  }

  _scatter(p, R, { groups = 20, solo = 20, rMin = 3, rMax = p.radius, floor = 0, tol = 6, face = null, gap = 3.6, cx = p.center[0], cz = p.center[2], accept, clusters = 0 } = {}) {
    const pts = p._pts || (p._pts = []);
    let hubs = null, last = null;
    if (clusters) {
      // a few gathering grounds with open space between them
      hubs = []; const a0 = R() * TAU;
      for (let i = 0; i < clusters * 6 && hubs.length < clusters; i++) {
        const a = a0 + (i / clusters) * TAU + (R() - 0.5) * 0.8, rr = rMin + (rMax - rMin) * (0.35 + R() * 0.4), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        if ((accept && !accept(x, z)) || !this._walkable(x, z, p.center[1], tol) || hubs.some((h) => Math.hypot(h.x - x, h.z - z) < rMax * 0.6)) continue;
        hubs.push({ x, z, r: Math.max(3.5, rMax * 0.24), w: 1 + R(), i: hubs.length, n: 0 });
      }
      if (hubs.length) p.hubs = hubs; else hubs = null;
    }
    const pick = (g) => {
      for (let i = 0; i < 30; i++) {
        const a = R() * TAU, rr = rMin + (rMax - rMin) * Math.sqrt(R());
        let x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        last = null;
        if (hubs && i < 26 && R() > 0.05) { last = hubs[Math.floor(R() * hubs.length)]; const d = Math.sqrt(R()) * last.r * (1 + i / 12); x = last.x + Math.cos(a) * d; z = last.z + Math.sin(a) * d; }
        if (accept && !accept(x, z)) continue;
        if (pts.some((q) => Math.hypot(q[0] - x, q[1] - z) < g)) continue;
        if (!this._walkable(x, z, p.center[1], tol) || !this._lineClear(p.center[0], p.center[2], x, z)) continue;
        pts.push([x, z]); return [x, this.groundY(x, z, p.center[1]), z];
      }
      return null;
    };
    for (let i = 0; i < groups; i++) { const q = pick(gap); if (!q) break; const n = 2 + Math.floor(R() * R() * 4.5); const sit = R() < floor; const g = this.group(p, q[0], q[1], q[2], Math.min(5, n), R, sit ? { kind: 'floor', r: 1.0 } : {}); g.seated = sit; if (hubs) { g.hub = last ? last.i : -1; g.rank = last ? (Math.hypot(q[0] - last.x, q[2] - last.z) / last.r) * 4 / last.w : 50; } }
    if (hubs) rankGroups(p);
    for (let i = 0; i < solo; i++) {
      const q = pick(1.8); if (!q) break;
      const yaw = face ? yawTo(face[0] - q[0], face[1] - q[2]) + (R() - 0.5) * 0.8 : R() * TAU;
      this.spot(p, q[0], q[1], q[2], yaw, R() < floor ? 'floor' : 'stand');
    }
  }

  _outdoor(id, name, kind, x, z, radius, o = {}) {
    const y = o.y ?? this.terrain.heightAt(x, z);
    const p = this._make(id, { name, kind, center: [x, y, z], outdoor: true, radius, node: this._outNode(x, y, z, o.node), cap: o.cap || 60, built: true, ...o.extra });
    return p;
  }

  _initOutdoor() {
    const P = this.plan, G = P.grounds;
    for (const c of P.courtyards) {
      const R = rng('npcs:court:' + c.id);
      const big = c.main ? 1.25 : 1.1;
      const p = this._outdoor(c.id, c.name, 'courtyard', c.center[0], c.center[1], c.radius * big, { y: c.y, node: 'ext:' + c.id, cap: Math.round(c.radius * c.radius * 0.45), extra: { court: c, tags: c.tags } });
      const area = c.radius * c.radius;
      this._scatter(p, R, { groups: Math.round(area / 9), solo: Math.round(area / 16), rMin: c.main ? 5 : 3, rMax: c.radius * big, tol: 1.2, gap: 2.8, floor: 0.06, clusters: c.main ? 5 : 3 });
      p.cap = p.stands.length + p.seats.length;
      p.shelter = (c.doors || []).map((d) => P.door(d)?.a).filter((id) => id && P.roomById[id]);
    }

    // front lawns either side of the drive
    const lawn = G.front_lawn;
    if (lawn) {
      const mk = (id, name, x, z, rad, o) => { const R = rng('npcs:' + id); const p = this._outdoor(id, name, 'lawn', x, z, rad, { cap: 120 }); this._scatter(p, R, { groups: 26, solo: 30, rMin: 2, tol: 8, gap: 6, floor: 0.55, ...o }); p.shelter = ['entrance_hall']; p.cap = p.stands.length + p.seats.length; return p; };
      mk('front_lawn', 'Front Lawn', -62, -150, 38, { accept: (x, z) => x < -14 && z < -118 });
      mk('lawn_east', 'East Lawn', 62, -205, 30, { groups: 14, solo: 16, accept: (x) => x > 28 });
      // practice lawn for flying lessons close to the castle
      this._flightField('flying_meadow', 'Flying Meadow', 95, -250, 0.45, 70, 40);
    }
    if (G.flying_lawn) this._flightField('flying_lawn', G.flying_lawn.name, G.flying_lawn.center[0], G.flying_lawn.center[1], G.flying_lawn.yaw, G.flying_lawn.size[0], G.flying_lawn.size[1], 'ext:flying_lawn');

    // greenhouses: work between and around the glasshouses
    const gh = G.greenhouses;
    if (gh) {
      const R = rng('npcs:gh');
      (gh.houses || []).forEach((h, i) => {
        if (i > 2) return;
        const F = this._frame({ center: h.center, yaw: h.yaw, size: h.size });
        const [cx, cz] = F.w(h.size[0] / 2 + 4.5, 0);
        const p = this._outdoor(h.id, h.name, 'greenhouse', cx, cz, 16, { node: 'ext:greenhouses', cap: 44, extra: { subject: 'herbology', shelter: [] } });
        const [tx, tz] = F.w(h.size[0] / 2 + 4.5, -h.size[1] / 2 + 1);
        p.teacher = this.spot(p, tx, this.groundY(tx, tz), tz, F.yaw(0, 1), 'stand'); p.teacher.teacher = true;
        for (let k = 0; k < 44; k++) {
          const row = Math.floor(k / 4), col = k % 4;
          const [x, z] = F.w(h.size[0] / 2 + 1.8 + col * 1.8 + (R() - 0.5) * 0.5, -h.size[1] / 2 + 4 + row * 2.1 + (R() - 0.5) * 0.6);
          this.spot(p, x, this.groundY(x, z), z, F.yaw(col % 2 ? -1 : 1, -0.4), 'stand');
        }
      });
    }
    const simple = (id, gid, name, kind, rad, o = {}) => {
      const g = G[gid]; if (!g) return null;
      const R = rng('npcs:' + id);
      let [x, z] = g.center; if (o.off) [x, z] = this.plan.geom.toWorld(g, o.off[0], o.off[1]);
      const p = this._outdoor(id, name || g.name, kind, x, z, rad, { node: o.node, cap: o.cap || 40, extra: { shelter: [] } });
      this._scatter(p, R, { groups: o.groups ?? 8, solo: o.solo ?? 20, rMin: o.rMin ?? 2, tol: o.tol ?? 6, gap: 4, floor: o.floor || 0, face: o.face });
      return p;
    };
    simple('vegetable_patch', 'vegetable_patch', null, 'garden', 16, { node: 'ext:vegetable_patch', groups: 4, solo: 24 });
    simple('paddock', 'paddock', null, 'paddock', 22, { node: 'ext:paddock', groups: 6, solo: 36, cap: 44 });
    const hut = simple('hagrid_hut', 'hagrid_hut', G.hagrid_hut?.name, 'hut', 9, { node: 'ext:hagrid_hut', off: [0, 9], groups: 3, solo: 6, rMin: 0.5 });
    if (hut && G.hagrid_hut) { const d = this.plan.geom.toWorld(G.hagrid_hut, 0, G.hagrid_hut.size[1] / 2 + 1.2); hut.door = [d[0], this.terrain.heightAt(d[0], d[1]), d[1]]; hut.inside = [G.hagrid_hut.center[0], G.hagrid_hut.y, G.hagrid_hut.center[1]]; }
    simple('pumpkin_patch', 'pumpkin_patch', null, 'garden', 8, { node: 'ext:hagrid_hut', groups: 1, solo: 8 });

    // lakeshore walk
    const lake = P.pathById?.to_lake;
    if (lake && G.shore_walk) {
      const R = rng('npcs:shore');
      const S = lake.samples.filter((s) => s[1] < 7 && s[2] > 20);
      if (S.length > 4) {
        const mid = S[Math.floor(S.length * 0.3)];
        const p = this._outdoor('shore_walk', G.shore_walk.name, 'shore', mid[0], mid[2], 120, { cap: 80, extra: { shelter: [], wander: S.map((s) => [s[0], s[1], s[2]]) } });
        for (let i = 0; i < 70; i++) {
          const s = S[Math.floor(R() * S.length * 0.75)];
          // step toward the water until near the edge
          let x = s[0] + (R() - 0.5) * 6, z = s[2];
          const want = 0.6 + R() * 2.2;
          for (let k = 0; k < 40 && this.terrain.heightAt(x, z) > want; k++) z += 1;
          if (this.terrain.heightAt(x, z) < 0.4 || !this._walkable(x, z)) continue;
          if ((p._pts ||= []).some((q) => Math.hypot(q[0] - x, q[1] - z) < 3)) continue;
          p._pts.push([x, z]);
          const y = this.groundY(x, z);
          if (i % 3 === 0) { const g = this.group(p, x, y, z - 1.5, 2 + Math.floor(R() * 2), R, i % 2 ? { kind: 'floor', r: 0.9 } : {}); g.seated = !!(i % 2); }
          else this.spot(p, x, y, z, (R() - 0.5) * 0.8, R() < 0.4 ? 'floor' : 'stand');
        }
      }
    }

    // quidditch pitch
    const Q = G.quidditch_pitch;
    if (Q) {
      const R = rng('npcs:pitch');
      const F = this._frame({ center: Q.center, yaw: Q.yaw, size: Q.size });
      const p = this._outdoor('quidditch_pitch', Q.name, 'pitch', Q.center[0], Q.center[1], 90, { y: Q.y, node: 'ext:quidditch_pitch', cap: 400, extra: { shelter: [], field: { x: Q.center[0], y: Q.y, z: Q.center[1], yaw: Q.yaw, hl: Q.size[0] / 2, hw: Q.size[1] / 2, hoop: Q.hoopHeight || 15, F } } });
      for (let i = 0; i < 16; i++) { const [x, z] = F.w(-10 + (i % 8) * 2.5 + (R() - 0.5), (i < 8 ? -4 : 4) + (R() - 0.5)); const s = this.spot(p, x, this.groundY(x, z), z, F.yaw(0, i < 8 ? 1 : -1), 'stand'); s.player = true; }
      // spectators along the touchlines
      p.crowd = [];
      let cu = 0, cs = 1;
      for (let i = 0; i < 260; i++) {
        if (i % 10 === 0) { cs = (i / 10) % 2 ? 1 : -1; cu = ((Math.floor(i / 20) / 12) * 2 - 1) * Q.size[0] * 0.4 + (R() - 0.5) * 4; }
        const side = cs, u = cu + ((i % 10) % 5) * 0.9 + R() * 0.4, v = side * (Q.size[1] / 2 + 6 + (i % 10 >= 5 ? 1.2 : 0) + R() * 0.6);
        const [x, z] = F.w(u, v);
        const s = this.spot(p, x, this.groundY(x, z), z, F.yaw(-u * 0.004, -side), 'stand'); s.crowd = true; p.crowd.push(s);
      }
    }
  }

  _flightField(id, name, x, z, yaw, len, wid, node) {
    const R = rng('npcs:' + id);
    const F = this._frame({ center: [x, z], yaw, size: [len, wid] });
    const y = this.terrain.heightAt(x, z);
    const p = this._outdoor(id, name, 'flying', x, z, len / 2, { node, cap: 44, extra: { shelter: ['entrance_hall'], field: { x, y, z, yaw, hl: len / 2, hw: wid / 2, F } } });
    const [tx, tz] = F.w(-len * 0.36, 0);
    p.teacher = this.spot(p, tx, this.groundY(tx, tz), tz, F.yaw(1, 0), 'stand'); p.teacher.teacher = true;
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? 1 : -1, k = i >> 1;
      const [sx, sz] = F.w(-len * 0.3 + k * ((len * 0.6) / 20) + (R() - 0.5) * 0.4, side * (3 + R() * 0.5));
      this.spot(p, sx, this.groundY(sx, sz), sz, F.yaw(0, -side), 'stand');
    }
    return p;
  }

  // ------------------------------------------------------------------ allocation
  /** Find a free spot. pref: { seat, bed, stand, house, staff, near:[x,z], group, kind, teacher, crowd, player, rnd } */
  alloc(p, who, pref = {}) {
    if (!p.built) this._build(p);
    const cold = pref.dry;
    const free = (s) => !s.owner && (!s.reserved || pref.reserved) && (!s.teacher || pref.teacher) && !(cold && s.kind === 'floor');
    let s = null;
    const rnd = pref.rnd ?? Math.random();
    const pickFrom = (arr, filt) => {
      const n = arr.length; if (!n) return null;
      if (pref.near) {
        let best = null, bd = Infinity;
        const nx = pref.near[0], nz = pref.near[1];
        for (let i = 0; i < n; i++) { const c = arr[i]; if (c.owner) continue; const dx = c.x - nx, dz = c.z - nz, d = dx * dx + dz * dz + ((i * 7919) % 13) * 0.3; if (d < bd && free(c) && (!filt || filt(c))) { bd = d; best = c; } }
        return best;
      }
      const st = Math.floor(rnd * n);
      for (let i = 0; i < n; i++) { const c = arr[(st + i) % n]; if (free(c) && (!filt || filt(c))) return c; }
      return null;
    };
    if (pref.spot && !pref.spot.owner) s = pref.spot;
    else if (pref.teacher && p.teacher && !p.teacher.owner) s = p.teacher;
    else if (p.byHouse) {
      const arr = pref.staff ? p.byHouse.staff : p.byHouse[pref.house] || p.byHouse.any;
      if (arr) s = pickFrom(arr);
      if (!s && !pref.staff && p.byHouse.any) s = pickFrom(p.byHouse.any);
      if (!s && pref.anyHouse) s = pickFrom(p.seats, (c) => !c.staff);
    } else if (pref.bed) s = pickFrom(p.beds);
    else {
      if (pref.group) s = pref.group.spots.find(free) || null;
      const filt = p.kind === 'pitch' ? (pref.crowd ? (c) => c.crowd && !c.grand : (c) => c.player) : pref.kind ? (c) => c.kind === pref.kind : null;
      if (!s && pref.seat) s = pickFrom(p.seats, p.kind === 'pitch' || pref.kind ? filt : null);
      if (!s && pref.chat) {
        // join a friend's circle or open a new one
        const n = p.groups.length; let st = Math.floor(rnd * n), L = p.groups;
        // in courtyards the favoured clusters fill first
        if (p.ranked && p.ranked.length === n) { L = p.ranked; st = Math.floor(rnd * rnd * n * 0.5); }
        let open = null;
        for (let i = 0; i < n; i++) {
          const g = L[(st + i) % n]; if (!!g.seated !== !!pref.seat && pref.strict) continue;
          let used = 0, f = null; for (const c of g.spots) { if (c.owner) used++; else if (!f && free(c)) f = c; }
          if (!f) continue;
          if (!used) { s = f; break; }
          if (!open) open = f;
        }
        s ||= open;
      }
      if (!s && !pref.noStand) s = pickFrom(p.stands, (c) => (filt ? filt(c) : true) && (pref.chat || !c.group || p.kind === 'classroom')) || pickFrom(p.stands, filt);
      if (!s && !pref.seat && !pref.noSeat && p.kind !== 'pitch') s = pickFrom(p.seats);
      if (!s && pref.kind) s = pickFrom(p.stands) || pickFrom(p.seats);
    }
    if (s) { s.owner = who; p.used++; }
    return s;
  }
  release(s) { if (s && s.owner) { s.owner = null; s.place.used--; } }

  /** An unreserved overflow position inside the place. */
  loose(p, a, b) {
    if (!p.built) this._build(p);
    if (p.room) {
      const r = p.room, F = this._frame(r);
      if (r.id === 'great_hall') { const H = this.hall; return [H.aisles[Math.floor(a * H.aisles.length)], r.y, H.crossN - 1 - b * 3]; }
      const k = r.shape === 'round' ? 0.65 : 0.8;
      let [x, z] = F.w((a * 2 - 1) * F.hx * k, (b * 2 - 1) * F.hz * k);
      const S = this.router.space;
      if (S.solid(r)) {
        const n = this.router.nodes[p.node];
        if (p.stands.length && !S.grids.has(r.id)) { const s = p.stands[Math.floor(a * p.stands.length) % p.stands.length]; return [s.x + (b - 0.5) * 0.6, s.y, s.z + (a - 0.5) * 0.6]; }
        if (S.grids.has(r.id)) return S.snap(r, x, z) || [n.x, n.y, n.z];
        for (let i = 0; i < 6; i++) { if (!S.blocked(x, r.y, z, 0.35) && Math.abs(S.floor(x, r.y, z) - r.y) < 0.4) return [x, r.y, z]; x = (x + n.x) / 2 + (b - 0.5); z = (z + n.z) / 2 + (a - 0.5); }
        return n ? [n.x, n.y, n.z] : [x, r.y, z];
      }
      return [x, r.y, z];
    }
    if (p.glass) { const s = p.stands[Math.floor(a * p.stands.length) % p.stands.length]; return [s.x, s.y, s.z]; }
    const pool = p.crowd?.length ? p.crowd : p.stands.length ? p.stands : p.seats;
    if (pool.length) { const s = pool[Math.floor(a * pool.length) % pool.length]; const x = s.x + Math.cos(b * TAU) * 1.3, z = s.z + Math.sin(b * TAU) * 1.3; if (p.yard && !this.router.space.isFree(p.yard.g, x, z)) return [s.x, s.y, s.z]; return [x, this.terrain.heightAt(x, z), z]; }
    return [p.center[0] + (a - 0.5) * 4, p.center[1], p.center[2] + (b - 0.5) * 4];
  }
}
