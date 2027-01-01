// Indexed mirror of ctx.nav with cached shortest-path trees, time-sliced queries and route geometry.
import { hashf, hashString, now, clamp } from './util.js';
import { Space } from './space.js';

export const SEG = { WALK: 0, STAIR: 1, SPIRAL: 2, OUT: 3, DOOR: 4, TUNNEL: 5, BRIDGE: 6, LIFT: 7 };
// Effective travel-time multiplier per metre of geometry, by segment type.
export const SEG_PACE = [1, 0.85, 1.0, 1.08, 1, 1.6, 1, 3];

export const PROFILE = { STUDENT: 0, STAFF: 1, SECRET: 2 };
const VARIANTS = 3;

const CIRCULATION = new Set(['corridor', 'landing', 'tower_room', 'stairwell', 'hall', 'antechamber', 'gallery', 'deck', 'disused', 'attic']);

class Heap {
  constructor(n) { this.k = new Float64Array(n); this.v = new Int32Array(n); this.n = 0; }
  push(k, v) {
    if (this.n >= this.k.length) { const K = new Float64Array(this.n * 2), V = new Int32Array(this.n * 2); K.set(this.k); V.set(this.v); this.k = K; this.v = V; }
    let i = this.n++; const K2 = this.k, V2 = this.v;
    while (i > 0) { const p = (i - 1) >> 1; if (K2[p] <= k) break; K2[i] = K2[p]; V2[i] = V2[p]; i = p; }
    K2[i] = k; V2[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], n = --this.n;
    if (n > 0) {
      const k = K[n], v = V[n]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
      K[i] = k; V[i] = v;
    }
    return top;
  }
}

export class Router {
  constructor(nav, plan, terrain, collision) {
    this.nav = nav; this.plan = plan; this.terrain = terrain; this.collision = collision;
    this.space = new Space(collision, plan);
    this.nodes = []; this.index = new Map();
    this.edges = []; this.edgeIndex = new Map();
    this.trees = new Map();
    this.queue = [];
    this.version = -1; this.gen = 0;
    this.roomNodes = new Map();
    this.cutCache = new Map();
    this.stats = { trees: 0, treeMs: 0, hits: 0, misses: 0, routes: 0 };
    this.hall = null; // optional local router for the Great Hall: { inside(x,z), route(a,b) }
    this.condSig = '';
    this.agentProxy = { allowSecret: false, source: 'npc' };
    this.sync(true);
  }

  // ------------------------------------------------------------------ graph mirror
  _node(n) {
    let i = this.index.get(n.id);
    if (i === undefined) {
      i = this.nodes.length; this.index.set(n.id, i);
      const room = n.room ? this.plan.roomById[n.room] || null : null;
      const rec = { i, id: n.id, x: n.pos[0], y: n.pos[1], z: n.pos[2], room, kind: n.kind, out: [], src: n, outdoor: !room || !!room.outdoor, dead: false };
      rec.cut = !!room && !room.virtual && room.id !== 'stair_well' && room.id !== 'great_hall';
      rec.circ = !!room && (CIRCULATION.has(room.kind) || this.plan.buildingById[room.building]?.kind === 'tower');
      this.nodes.push(rec);
      if (room) { let l = this.roomNodes.get(room.id); if (!l) this.roomNodes.set(room.id, (l = [])); l.push(rec); }
    } else {
      const rec = this.nodes[i]; rec.x = n.pos[0]; rec.y = n.pos[1]; rec.z = n.pos[2]; rec.dead = false;
    }
    return i;
  }

  /** Bring the mirror up to date with ctx.nav. Returns the list of changed edge ids (or null if nothing changed). */
  sync(force = false) {
    const nav = this.nav;
    if (!force && nav.version === this.version) return null;
    this.version = nav.version;
    const changed = [], moved = new Set();
    this.reshaped = [];
    for (const n of nav.nodes.values()) {
      const i = this.index.get(n.id);
      if (i === undefined || this.nodes[i].dead) this._node(n);
      else { const r = this.nodes[i], p = n.pos; if (r.x !== p[0] || r.y !== p[1] || r.z !== p[2]) { r.x = p[0]; r.y = p[1]; r.z = p[2]; moved.add(i); } }
    }
    for (const rec of this.nodes) if (!rec.dead && !nav.nodes.has(rec.id)) rec.dead = true;
    for (const e of this.edges) {
      if (e.dead) continue;
      const src = nav.edges.get(e.id);
      if (src === e.src) continue;
      // same connection with new geometry (furniture laid out lazily): update in place
      if (src && src.a === e.src.a && src.b === e.src.b && src.kind === e.kind && e.kind !== 'moving' && !!src.oneWay === !!e.src.oneWay) { e.src = src; e.pts = undefined; continue; }
      e.dead = true; e.open = false; this.edgeIndex.delete(e.id); changed.push(e);
    }
    for (const src of nav.edges.values()) {
      let e = this.edgeIndex.get(src.id);
      if (!e) { e = this._compile(src); this._findDoors(e); this.edgeIndex.set(src.id, e); if (!force) changed.push(e); continue; }
      if (e.pts !== src.points || (moved.size && (moved.has(e.a) || moved.has(e.b)))) { e.authored = false; e.synth = false; this._geometry(e); this._findDoors(e); this.reshaped.push(e); }
      const open = this._isOpen(e);
      if (open !== e.open || e.cond !== src.condition) { e.open = open; e.cond = src.condition; changed.push(e); }
    }
    if (force || changed.length) this._rebuildAdj();
    if (changed.length) this.invalidate();
    if (this.reshaped.length) {
      this.cutCache.clear();
      for (const e of this.reshaped) for (const i of [e.a, e.b]) { const r = this.nodes[i].room; if (r) { this.space.forget(r.id); } }
    }
    return changed;
  }

  /** Re-evaluate conditional edges (time of day, weekday). */
  refreshConditions() {
    const changed = [];
    for (const e of this.edges) if (!e.dead && e.src.condition) { const o = this._isOpen(e); if (o !== e.open) { e.open = o; changed.push(e); } }
    if (changed.length) this.invalidate();
    return changed;
  }

  _isOpen(e) {
    const s = e.src;
    if (!s.enabled) return false;
    if (s.condition) { try { if (!s.condition(this.nav.context, this.agentProxy, s)) return false; } catch { return false; } }
    return true;
  }

  _rebuildAdj() {
    for (const n of this.nodes) n.out.length = 0;
    for (const e of this.edges) {
      if (e.dead || e.banned) continue;
      this.nodes[e.a].out.push(e);
      if (!e.src.oneWay) this.nodes[e.b].out.push(e);
    }
  }

  invalidate() { this.gen++; this.trees.clear(); }

  _compile(src) {
    const a = this._node(this.nav.nodes.get(src.a)), b = this._node(this.nav.nodes.get(src.b));
    const P = this.plan;
    const e = { i: this.edges.length, id: src.id, src, a, b, kind: src.kind, dead: false, open: true, cond: src.condition, pts: null,
      door: src.doorId ? P.doorById[src.doorId] || null : null, stair: src.stairId ? P.stairById[src.stairId] || null : null,
      house: src.house || null, h: (hashString(src.id) % 9973) };
    e.leaf = !!e.door && !['open', 'arch', 'bridge', 'passage', 'rope'].includes(e.door.kind);
    e.banned = src.kind === 'fly' || src.kind === 'swim' || src.passageId === 'passage_chamber' || src.passageId === 'passage_hogshead';
    const A = this.nodes[a], B = this.nodes[b];
    // access class
    e.secret = src.kind === 'secret';
    e.staffOnly = false; e.penalty = 1;
    const touches = (id) => A.room?.id === id || B.room?.id === id;
    if (e.stair?.key === 'servants_stair') { e.secret = false; e.staffOnly = true; }
    if (e.stair?.key === 'gargoyle_stair' || src.access === 'permission' || touches('kitchens') || touches('potions_store')) e.staffOnly = true;
    if (src.doorId === 'kitchen_door') e.staffOnly = true;
    if (touches('forbidden_corridor') || touches('forbidden_corridor_room')) e.penalty = 4;
    if (e.door && ((e.door.a === 'great_hall' && e.door.b === 'high_table_chamber') || e.door.id === 'hall_back_door')) e.penalty = 1.25;
    if (touches('library') && e.door) e.penalty = 1.3;
    if (e.stair?.trick) e.trick = true;
    this.edges.push(e);
    this._geometry(e);
    e.open = this._isOpen(e);
    return e;
  }

  _geometry(e) {
    const src = e.src, A = this.nodes[e.a], B = this.nodes[e.b];
    e.pts = src.points;
    const pa = [A.x, A.y, A.z], pb = [B.x, B.y, B.z];
    let mid = (src.points || []).map((p) => [p[0], p[1], p[2]]);
    const W = src.width || 2;
    const roomHalf = (n) => (n.room ? clamp(Math.min(n.room.size[0], n.room.size[1]) / 2 - 0.7, 0.3, 3.2) : 2.5);
    // pts: list of {p, t (type of segment arriving here), w (half width), r (room or null)}
    const out = [{ p: pa, t: 0, w: 0, r: A.room }];
    const push = (p, t, w, r) => { const l = out[out.length - 1].p; if (Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) + Math.abs(l[2] - p[2]) < 0.05) return; out.push({ p, t, w, r }); };
    const flatT = (n) => (n.outdoor ? SEG.OUT : SEG.WALK);
    const k = src.kind;

    if (src.passageId) {
      push(pb, SEG.TUNNEL, 0.3, null);
    } else if (this._authored(e, A, B, mid)) {
      this._authoredGeometry(e, A, B, pa, mid, pb, push, roomHalf, flatT);
    } else if (e.door || (k === 'door' && mid.length)) {
      const d = e.door, hw = clamp(W / 2 - 0.45, 0.15, 3);
      const first = mid[0] || pa, last = mid[mid.length - 1] || pb;
      const inset = (n, p, toward) => {
        // a point just inside room n, in front of doorway p
        if (!n.room) { const dx = toward[0] - p[0], dz = toward[2] - p[2], l = Math.hypot(dx, dz) || 1; const s = Math.min(2.5, l * 0.5); const x = p[0] + (dx / l) * s, z = p[2] + (dz / l) * s; return [x, lerpN(p[1], toward[1], s / l), z]; }
        return this.clampToRoom(n.room, p, 1.1);
      };
      const ia = inset(A, first, pa), ib = inset(B, last, pb);
      if (A.room?.id === 'great_hall' && this.hall) for (const q of this.hall.route(pa, ia)) push(q, SEG.WALK, 0.9, A.room);
      push(ia, flatT(A), A.room ? roomHalf(A) : 3, A.room);
      const through = k === 'bridge' ? SEG.BRIDGE : SEG.DOOR;
      const openDeck = k === 'bridge' && this.plan.bridgeById?.[d?.bridge]?.deck === 'open';
      e.openDeck = openDeck;
      if (mid.length === 1) push(mid[0], through, hw, A.room || B.room);
      else for (let i = 0; i < mid.length; i++) push(mid[i], i === 0 ? SEG.DOOR : through, hw, openDeck ? null : i === 0 ? A.room || B.room : B.room || A.room);
      push(ib, SEG.DOOR, hw, B.room);
      if (B.room?.id === 'great_hall' && this.hall) for (const q of this.hall.route(ib, pb)) push(q, SEG.WALK, 0.9, B.room);
      push(pb, flatT(B), B.room ? roomHalf(B) : 3, B.room);
      e.doorAt = 0;
    } else if (e.stair || k === 'stairs' || k === 'spiral' || k === 'moving') {
      const hw = clamp(W / 2 - 0.5, 0.1, 3);
      if (!mid.length) mid = [pa, pb];
      const s0 = mid[0], s1 = mid[mid.length - 1];
      const room = e.stair?.inWell ? this.plan.roomById.stair_well : A.room || B.room;
      push(s0, flatT(A), roomHalf(A), A.room);
      const rise = Math.abs(s1[1] - s0[1]), run = Math.hypot(s1[0] - s0[0], s1[2] - s0[2]);
      const sk = e.stair?.kind;
      if (mid.length <= 2 && rise > 2 && (sk === 'escalator')) push(s1, SEG.LIFT, 0.2, room);
      else if (mid.length <= 2 && rise > 2 && run < rise * 0.9) {
        for (const q of this._helix(s0, s1, A.room, B.room, e)) push(q, SEG.SPIRAL, 0.25, room);
        push(s1, SEG.SPIRAL, 0.25, room);
        e.synth = true;
      } else {
        const t = k === 'spiral' || sk === 'spiral' ? SEG.SPIRAL : SEG.STAIR;
        for (let i = 1; i < mid.length; i++) push(mid[i], t, t === SEG.SPIRAL ? Math.min(hw, 0.4) : hw, room);
      }
      push(pb, flatT(B), roomHalf(B), B.room);
    } else if (k === 'outdoor') {
      const onPath = A.src.path && A.src.path === B.src.path;
      const hw = onPath ? clamp(W / 2 - 0.3, 0.5, 3) : 2.2;
      for (const q of mid) push(q, SEG.OUT, hw, null);
      if (!mid.length) { const l = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]), n = Math.floor(l / 12); for (let i = 1; i < n; i++) { const x = lerpN(pa[0], pb[0], i / n), z = lerpN(pa[2], pb[2], i / n); push([x, this.terrain.heightAt(x, z), z], SEG.OUT, hw, null); } }
      push(pb, SEG.OUT, hw, null);
    } else {
      const t = A.outdoor && B.outdoor ? SEG.OUT : Math.abs(pa[1] - pb[1]) > 1.5 ? SEG.STAIR : SEG.WALK;
      let hw = clamp(Math.max(W / 2 - 0.5, 0.4), 0.3, 3);
      if (A.room && A.room === B.room && !A.room.virtual) hw = roomHalf(A);
      if (A.room?.virtual) hw = 1.3;
      if (A.room?.id === 'great_hall') hw = 1.0;
      for (const q of mid) push(q, t, hw, A.room);
      push(pb, t, hw, B.room || A.room);
    }
    if (out.length < 2) out.push({ p: pb, t: 0, w: 0.5, r: B.room });
    // the approach to a raised doorway is a flight of steps or a ramp: follow the line, not the terrain below it
    if (e.door && !e.authored && (!A.room || !B.room)) for (const i of [1, out.length - 1]) {
      const g = out[i], p = out[i - 1].p, q = g.p;
      if (g.t === SEG.OUT && !g.r && Math.max(p[1] - this.terrain.heightAt(p[0], p[2]), q[1] - this.terrain.heightAt(q[0], q[2])) > 0.8) g.t = SEG.BRIDGE;
    }
    let len = 0, cost = 0;
    for (let i = 1; i < out.length; i++) {
      const p = out[i - 1].p, q = out[i].p, l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      out[i].l = l; len += l;
      // flat legs into a room centre are usually cut short
      const cuttable = out[i].t === SEG.WALK && mid.length && ((i === 1 && A.cut) || (i === out.length - 1 && B.cut));
      cost += (l / SEG_PACE[out[i].t]) * (cuttable ? 0.6 : 1);
    }
    e.geo = out; e.len = len; e.measured = false;
    e.longClimb = !!e.stair && (Math.abs(e.stair.to[1] - e.stair.from[1]) > 20);
    e.cost = Math.max(0.5, cost) * (src.cost && src.cost !== 1.3 ? Math.min(src.cost, 2) : 1) * (k === 'moving' ? 1.05 : 1);
    e.narrow = W < 2 ? 1.15 : 1;
  }

  /** True when another module replaced the plan's sketch geometry with a real walkable polyline. */
  _authored(e, A, B, mid) {
    const k = e.kind;
    if (k === 'outdoor' || e.src.passageId) return false;
    const same = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 0.05;
    if (e.door) { const ref = e.door.via || [e.door.pos]; return !(mid.length === ref.length && mid.every((p, i) => same(p, ref[i]))); }
    if (e.stair || e.src.stairId) {
      if (mid.length !== 2) return mid.length > 2 || (mid.length < 2 && !e.stair);
      return false;
    }
    if (!A.room && !B.room) return false;
    return mid.length > 0 || (A.room !== B.room && !(A.room?.id === 'stair_well' || B.room?.id === 'stair_well'));
  }

  _authoredGeometry(e, A, B, pa, mid, pb, push, roomHalf, flatT) {
    const P = [pa, ...mid, pb], W = e.src.width || 2, sdf = this.plan.geom.shapeSDF;
    const inside = (n, p) => n.room && Math.abs(p[1] - n.y) < 0.35 && (n.room.virtual ? sdf(n.room, p[0], p[2]) < 0.2 : sdf(n.room, p[0], p[2]) < -0.15);
    const isStair = !!(e.stair || e.src.stairId || e.kind === 'stairs' || e.kind === 'spiral' || e.kind === 'moving');
    // leading run inside A, trailing run inside B
    let i0 = 0; while (i0 + 1 < P.length && (A.room ? inside(A, P[i0 + 1]) : false)) i0++;
    let i1 = P.length - 1; while (i1 - 1 > i0 && (B.room ? inside(B, P[i1 - 1]) : false)) i1--;
    if (isStair) {
      // the flight proper spans the sloped part
      let s0 = -1, s1 = -1;
      for (let i = 0; i + 1 < P.length; i++) if (Math.abs(P[i + 1][1] - P[i][1]) > 0.08) { if (s0 < 0) s0 = i; s1 = i + 1; }
      if (s0 >= 0) { i0 = Math.min(i0, s0); i1 = Math.max(i1, s1); }
    }
    if (A.room && A.room === B.room && !isStair) { i0 = P.length - 1; i1 = P.length - 1; }
    const hw = clamp(W / 2 - 0.45, 0.1, 3);
    const legW = (n) => Math.min(roomHalf(n), n.room && n.room.virtual ? 1.3 : 2.4);
    const sk = e.stair?.kind, st = e.kind === 'spiral' || sk === 'spiral' || sk === 'escalator' ? SEG.SPIRAL : SEG.STAIR;
    const openDeck = e.kind === 'bridge' && this.plan.bridgeById?.[e.door?.bridge]?.deck === 'open';
    e.openDeck = openDeck; e.authored = true;
    const sroom = e.stair?.inWell ? this.plan.roomById.stair_well : A.room || B.room;
    const hallA = A.room?.id === 'great_hall' && this.hall && !isStair, hallB = B.room?.id === 'great_hall' && this.hall && !isStair;
    if (hallA) { i0 = Math.max(i0, 1); for (const q of this.hall.route(pa, P[1])) push(q, SEG.WALK, 0.9, A.room); }
    if (hallB) i1 = Math.min(i1, P.length - 2);
    for (let i = 1; i < P.length; i++) {
      const p = P[i];
      if (i <= i0) push(p, flatT(A), legW(A), A.room);
      else if (i > i1) { if (B.room?.id === 'great_hall' && this.hall && i === P.length - 1) for (const q of this.hall.route(P[i - 1], p)) push(q, SEG.WALK, 0.9, B.room); push(p, flatT(B), legW(B), B.room); }
      else if (isStair) push(p, st, st === SEG.SPIRAL ? Math.min(hw, 0.35) : hw, sroom);
      else if (!B.room && i === P.length - 1) push(p, SEG.OUT, 3, null);
      else if (!A.room && i === 1) push(p, SEG.OUT, 3, null);
      else push(p, e.kind === 'bridge' ? SEG.BRIDGE : SEG.DOOR, hw, openDeck ? null : (i - i0) <= (i1 - i0) / 2 ? A.room || B.room : B.room || A.room);
    }
  }

  /** Attach real door leaves (possibly on edges the plan knows nothing about) by position. */
  mapDoors(list) {
    const G = new Map(), k = (x, z) => Math.floor(x / 8) * 65536 + Math.floor(z / 8);
    for (const d of list) { const p = d.pos || d.position; if (!p) continue; const rec = this.plan.doorById[d.id] ? { ...this.plan.doorById[d.id], pos: p, real: true } : { id: d.id, pos: p, kind: 'door', real: true }; const key = k(p[0], p[2]); if (!G.has(key)) G.set(key, []); G.get(key).push(rec); }
    this.doorGrid = G;
    for (const e of this.edges) if (!e.dead) this._findDoors(e);
  }
  _findDoors(e) {
    const G = this.doorGrid; if (!G || e.kind === 'outdoor') return;
    const found = [];
    for (let i = 1; i < e.geo.length; i++) {
      const a = e.geo[i - 1].p, b = e.geo[i].p, dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1e-6;
      const n = Math.max(1, Math.ceil(Math.sqrt(l2) / 6));
      for (let s = 0; s <= n; s++) {
        const cx = Math.floor((a[0] + (dx * s) / n) / 8), cz = Math.floor((a[2] + (dz * s) / n) / 8);
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
          const L = G.get((cx + u) * 65536 + cz + v); if (!L) continue;
          for (const d of L) {
            if (found.includes(d)) continue;
            const t = clamp(((d.pos[0] - a[0]) * dx + (d.pos[2] - a[2]) * dz) / l2, 0, 1);
            if (Math.abs(a[1] + (b[1] - a[1]) * t - d.pos[1]) < 1.5 && Math.hypot(a[0] + dx * t - d.pos[0], a[2] + dz * t - d.pos[2]) < 1.0) found.push(d);
          }
        }
      }
    }
    e.leaves = found.length ? found : null;
  }

  /** Lazily fit lane widths of an edge to the real collision geometry. */
  measure(e) {
    e.measured = true;
    const S = this.space; if (!S.live) return;
    const g = e.geo;
    let prev = S.scope;
    if (g.length > 3) {
      // one gathering of colliders serves every leg of the edge
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, m = 0;
      for (let i = 1; i < g.length; i++) {
        const s = g[i];
        if (!((s.t === SEG.WALK && s.w > 0.3 && S.solid(s.r)) || ((s.t === SEG.DOOR || s.t === SEG.STAIR) && s.w > 0.5 && s.l > 3 && e.authored))) continue;
        m = Math.max(m, s.w);
        for (let k = i - 1; k <= i; k++) { const p = g[k].p; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
      }
      if (!m) return;
      if (x1 - x0 + z1 - z0 < 60) prev = S._open([x0, y0, z0], [x1, y1, z1], m + 0.6);
    }
    for (let i = 1; i < g.length; i++) {
      const s = g[i];
      if (s.t === SEG.WALK && s.w > 0.3 && S.solid(s.r)) {
        const [R, L] = S.sides(g[i - 1].p, s.p, s.w);
        s.w = Math.min(R, L);
        // off-centre centrelines (galleries, paths hugging a wall): keep the spare room on the open side
        if (Math.abs(R - L) > 0.3) { s.wr = R; s.wl = L; }
      }
      else if ((s.t === SEG.DOOR || s.t === SEG.STAIR) && s.w > 0.5 && s.l > 3 && e.authored) s.w = Math.min(s.w, S.halfWidth(g[i - 1].p, s.p, s.w));
    }
    S.scope = prev;
  }

  _helix(s0, s1, ra, rb, e) {
    const rise = s1[1] - s0[1], H = Math.abs(rise);
    const room = ra && (!rb || ra.area < rb.area) ? ra : rb;
    let R = clamp(room ? Math.min(room.size[0], room.size[1]) * 0.12 : 1.2, 0.7, 1.5);
    // centre of the helix sits inward from the stair point
    let ix = 0, iz = 0;
    if (room) { ix = room.center[0] - s0[0]; iz = room.center[1] - s0[2]; const l = Math.hypot(ix, iz); if (l > 0.5) { ix /= l; iz /= l; } else { ix = 1; iz = 0; } } else ix = 1;
    const turns = Math.max(0.75, H / 6);
    const n = Math.min(160, Math.ceil(turns * 8));
    const a0 = Math.atan2(-iz, -ix);
    const dir = (hashString(e.stair?.building || e.id) & 1) ? 1 : -1;
    const up = rise > 0 ? 1 : -1; // keep handedness consistent in both directions
    const pts = [];
    for (let i = 1; i < n; i++) {
      const u = i / n, a = a0 + dir * up * u * turns * Math.PI * 2;
      const cx = lerpN(s0[0], s1[0], u) + ix * R, cz = lerpN(s0[2], s1[2], u) + iz * R;
      const ease = Math.min(1, Math.min(u, 1 - u) * turns * 6);
      const hx = cx + Math.cos(a) * R, hz = cz + Math.sin(a) * R;
      pts.push([lerpN(lerpN(s0[0], s1[0], u), hx, ease), s0[1] + rise * u, lerpN(lerpN(s0[2], s1[2], u), hz, ease)]);
    }
    return pts;
  }

  clampToRoom(r, p, m = 0.8) {
    const dx = p[0] - r.center[0], dz = p[2] - r.center[1];
    if (r.shape === 'round') { const d = Math.hypot(dx, dz), R = Math.max(0.2, r.radius - m); if (d <= R) return [p[0], r.y, p[2]]; return [r.center[0] + (dx / d) * R, r.y, r.center[1] + (dz / d) * R]; }
    const c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0);
    let lx = dx * c - dz * s, lz = dx * s + dz * c;
    const hx = Math.max(0.1, r.size[0] / 2 - m), hz = Math.max(0.1, r.size[1] / 2 - m);
    lx = clamp(lx, -hx, hx); lz = clamp(lz, -hz, hz);
    return [r.center[0] + lx * c + lz * s, r.y, r.center[1] - lx * s + lz * c];
  }

  setHall(hall) { this.hall = hall; for (const e of this.edges) if (!e.dead && e.door && (this.nodes[e.a].room?.id === 'great_hall' || this.nodes[e.b].room?.id === 'great_hall')) this._geometry(e); this.invalidate(); }

  // ------------------------------------------------------------------ queries
  node(id) { const i = this.index.get(id); return i === undefined ? null : this.nodes[i]; }

  nearestInRoom(roomId, x, z) {
    const l = this.roomNodes.get(roomId); if (!l) return null;
    let best = null, bd = Infinity;
    for (const n of l) { if (n.dead || !n.out.length) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
    return best || l[0];
  }
  nearest(x, y, z, filter) {
    const r = this.plan.roomAt(x, y + 0.5, z);
    if (r && r.id !== 'stair_well') { const n = this.nearestInRoom(r.id, x, z); if (n) return n; }
    let best = null, bd = Infinity;
    for (const n of this.nodes) {
      if (n.dead || !n.out.length || (filter && !filter(n))) continue;
      if (!r && n.room && !n.room.outdoor) continue;
      const d = (n.x - x) ** 2 + ((n.y - y) * 4) ** 2 + (n.z - z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    if (!best && !filter) { const n = this.nav.nearest([x, y, z]); return n ? this.node(n.id) : null; }
    return best;
  }

  allowed(e, profile) {
    if (!e.open) return false;
    if (e.secret && profile !== PROFILE.SECRET) return false;
    if (e.staffOnly && profile === PROFILE.STUDENT) return false;
    return true;
  }
  weight(e, profile, variant) {
    let w = e.cost * e.narrow;
    if (profile === PROFILE.STUDENT) w *= e.penalty;
    else if (profile === PROFILE.SECRET && e.secret) w *= 0.35;
    if (variant && (e.stair || e.door)) w *= 0.8 + 0.5 * hashf(e.h, variant);
    return w;
  }

  /** Shortest-path tree toward `dest` (node index). */
  tree(dest, profile = 0, variant = 0) {
    const key = dest * 16 + profile * 4 + variant;
    let t = this.trees.get(key);
    if (t) { this.stats.hits++; t.used = this.stats.hits; return t; }
    const t0 = now();
    const N = this.nodes.length;
    const dist = new Float32Array(N).fill(Infinity), next = new Int32Array(N).fill(-1);
    const heap = (this._heap ||= new Heap(4096)); heap.n = 0;
    // reverse adjacency equals forward adjacency except for one-way edges
    if (!this._rev || this._revGen !== this.gen) {
      this._rev = null; this._revGen = this.gen;
      if (this.edges.some((e) => !e.dead && e.src.oneWay)) { this._rev = this.nodes.map(() => []); for (const e of this.edges) if (!e.dead && !e.banned) { this._rev[e.b].push(e); if (!e.src.oneWay) this._rev[e.a].push(e); } }
    }
    dist[dest] = 0; heap.push(0, dest);
    const done = (this._done && this._done.length >= N) ? this._done : (this._done = new Uint8Array(N + 256)); done.fill(0, 0, N);
    const { off, to, wt, ei } = this._csr(profile, variant);
    while (heap.n) {
      const u = heap.pop(); if (done[u]) continue; done[u] = 1;
      const du = dist[u];
      for (let j = off[u], end = off[u + 1]; j < end; j++) {
        const v = to[j]; if (done[v]) continue;
        const c = du + wt[j];
        if (c < dist[v]) { dist[v] = c; next[v] = ei[j]; heap.push(c, v); }
      }
    }
    t = { dest, profile, variant, dist, next, gen: this.gen, used: this.stats.hits };
    this.trees.set(key, t);
    if (this.trees.size > 700) { let oldK = null, old = Infinity; for (const [k, v] of this.trees) if (v.used < old && v.dest !== this.pin) { old = v.used; oldK = k; } this.trees.delete(oldK); }
    this.stats.trees++; this.stats.misses++; this.stats.treeMs += now() - t0;
    return t;
  }
  /** Flattened, pre-weighted reverse adjacency for one profile and variant. */
  _csr(profile, variant) {
    if (this._csrGen !== this.gen) { this._csrGen = this.gen; this._csrs = []; }
    const k = profile * 4 + variant;
    let g = this._csrs[k];
    if (g) return g;
    const N = this.nodes.length, off = new Int32Array(N + 1);
    let cap = 0; for (let u = 0; u < N; u++) cap += (this._rev ? this._rev[u] : this.nodes[u].out).length;
    const to = new Int32Array(cap), ei = new Int32Array(cap), wt = new Float64Array(cap);
    let n = 0;
    for (let u = 0; u < N; u++) {
      off[u] = n;
      const adj = this._rev ? this._rev[u] : this.nodes[u].out;
      for (let j = 0; j < adj.length; j++) {
        const e = adj[j];
        if (!this.allowed(e, profile)) continue;
        to[n] = e.a === u ? e.b : e.a; ei[n] = e.i; wt[n] = this.weight(e, profile, variant); n++;
      }
    }
    off[N] = n;
    return (this._csrs[k] = { off, to, ei, wt });
  }
  hasTree(dest, profile = 0, variant = 0) { return this.trees.has(dest * 16 + profile * 4 + variant); }

  distance(a, b, profile = 0) { if (a === b) return 0; return this.tree(b, profile, 0).dist[a]; }

  /** Queue a request; cb(tree) runs when budget allows. */
  request(dest, profile, variant, cb, prio = 0) {
    const key = dest * 16 + profile * 4 + variant;
    const t = this.trees.get(key);
    if (t && !(this.deadline && now() > this.deadline)) { this.stats.hits++; cb(t); return; }
    const q = { dest, profile, variant, cb, prio };
    if (prio) this.queue.unshift(q); else this.queue.push(q);
  }
  pump(budgetMs = 0.6, maxTrees = 6) {
    this.measureBudget = 6;
    const S = this.space; S.frame(1.0);
    S.pump();
    if (!this.queue.length) return;
    const t0 = now(); let built = 0, served = 0;
    const cap = this.deadline ? (Math.max(budgetMs, 1.0) + Math.min(2, this.queue.length / 60)) * (this.stretch || 1) : Infinity;
    while (this.queue.length) {
      const q = this.queue[0];
      if (served > 0 && now() - t0 > cap) break;
      const have = this.hasTree(q.dest, q.profile, q.variant);
      if (!have) { if (built >= maxTrees || (built > 0 && now() - t0 > budgetMs)) break; built++; }
      served++;
      this.queue.shift();
      q.cb(this.tree(q.dest, q.profile, q.variant));
    }
  }

  /** A one-off tree leading from `from` through `via` to tree.dest. */
  through(from, via, tree, profile = 0) {
    if (from === via || via === tree.dest) return tree;
    const A = this.edgePath(this.tree(via, profile, 0), from), B = this.edgePath(tree, via);
    if (!A || !B) return null;
    const shim = { dest: tree.dest, profile: tree.profile, variant: 0, gen: tree.gen, dist: { [from]: 0 }, next: {} };
    let u = from;
    for (const e of A.concat(B)) { if (shim.next[u] !== undefined) return null; shim.next[u] = e.i; u = e.a === u ? e.b : e.a; }
    return shim;
  }

  edgePath(tree, from) {
    if (!(tree.dist[from] < Infinity)) return null;
    const list = []; let u = from, guard = 0;
    while (u !== tree.dest && guard++ < 4000) { const e = this.edges[tree.next[u]]; if (!e) return null; list.push(e); u = e.a === u ? e.b : e.a; }
    return list;
  }

  _clear(key, p, q, room, circ) {
    let c = this.cutCache.get(key);
    if (c !== undefined) return c;
    c = true;
    if (this.obstacles) for (const o of this.obstacles.get(room.id) || []) if (segHitsBox(p, q, o)) { c = false; break; }
    if (c && this.space.solid(room)) c = this.space.clear(p, q, 0.4, 0.2);
    this.cutCache.set(key, c);
    return c;
  }

  /**
   * Build a walkable route.
   * start: [x,y,z]; from: node index; tree; end: [x,y,z] or null; lead/tail: optional extra waypoints.
   */
  build(tree, from, start, end, o = {}) {
    const edges = this.edgePath(tree, from);
    if (!edges) return null;
    this.stats.routes++;
    const P = []; // {p,t,w,r,e,node}
    const n0 = this.nodes[from];
    const room0 = o.startRoom !== undefined ? o.startRoom : n0.room;
    const t0 = room0 && !room0.outdoor ? SEG.WALK : SEG.OUT;
    P.push({ p: start, t: t0, w: 0, r: room0, e: -1 });
    if (o.lead) for (const q of o.lead) P.push({ p: q, t: t0, w: 0.3, r: room0, e: -1 });
    let u = from, unmeasured = false;
    const seq = [];
    // gather raw
    const raw = [{ p: [n0.x, n0.y, n0.z], t: t0, w: 1.2, r: n0.room, e: -1, node: from }];
    const live = this.space.live;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i], g = e.geo, fwd = e.a === u;
      if (!e.measured && live) { if ((o.fine || this.measureBudget > 0) && !this.space.busy) { this.measureBudget--; this.measure(e); } else unmeasured = true; }
      u = fwd ? e.b : e.a;
      seq.push(u);
      const m = e.measured;
      if (fwd) for (let j = 1; j < g.length; j++) { const s = g[j]; raw.push({ p: s.p, t: s.t, w: s.w, wr: s.wr, wl: s.wl, m, r: s.r, e: i, node: j === g.length - 1 ? u : -1, skip: undefined }); }
      else for (let j = g.length - 1; j > 0; j--) { const s = g[j]; raw.push({ p: g[j - 1].p, t: s.t, w: s.w, wr: s.wl, wl: s.wr, m, r: s.r, e: i, node: j === 1 ? u : -1, skip: undefined }); }
    }
    const nEnd = this.nodes[u];
    const roomE = o.endRoom !== undefined ? o.endRoom : nEnd.room;
    const tE = roomE && !roomE.outdoor ? SEG.WALK : SEG.OUT;
    for (const r of raw) P.push(r);
    const tailStart = P.length;
    if (o.tail) for (const q of o.tail) P.push({ p: q, t: tE, w: 0.3, r: roomE, e: edges.length });
    if (end) P.push({ p: end, t: tE, w: 0, r: roomE, e: edges.length });
    void tailStart;

    // ---- shortcut through convex rooms ----
    const fine = !!o.fine && live;
    const Q = [P[0]];
    for (let i = 1; i < P.length; i++) {
      const c = P[i];
      if (c.node >= 0 && i < P.length - 1) {
        const n = this.nodes[c.node], prev = Q[Q.length - 1], nx = P[i + 1];
        const flat = (c.t === SEG.WALK || c.t === SEG.OUT) && (nx.t === SEG.WALK || nx.t === SEG.OUT);
        if (flat && Math.abs(prev.p[1] - nx.p[1]) < 0.6 + (n.outdoor ? 3 : 0)) {
          let cut = false;
          if (n.cut && (prev.r === n.room || prev.r?.id === n.room.id) && nx.r === n.room) {
            const ka = c.e >= 0 ? edges[c.e].i : -1, kb = nx.e >= 0 && nx.e < edges.length ? edges[nx.e].i : -1;
            const solid = this.space.solid(n.room);
            if (ka >= 0 && kb >= 0) { const hit = this.cutCache.get(ka * 8192 + kb); cut = hit !== undefined ? hit : solid && (!fine || this.space.busy) ? false : this._clear(ka * 8192 + kb, prev.p, nx.p, n.room, n.circ); }
            else if (solid) cut = fine && !this.space.busy && this.space.clear(prev.p, nx.p, 0.3, 0.6);
            else cut = n.circ ? !(this.obstacles?.get(n.room.id) || NONE).some((b) => segHitsBox(prev.p, nx.p, b)) : Math.hypot(prev.p[0] - nx.p[0], prev.p[2] - nx.p[2]) < 14 || isBacktrack(prev.p, c.p, nx.p);
          } else if (!n.room && (i === 1 || (c.e < 0) || nx.e === edges.length) && !o.noOutCut) {
            cut = Math.hypot(prev.p[0] - nx.p[0], prev.p[2] - nx.p[2]) < 120;
          } else if (n.room?.virtual && c.e < 0) cut = Math.hypot(prev.p[0] - c.p[0], prev.p[2] - c.p[2]) < 3;
          if (cut) {
            nx.m = false; nx.wr = nx.wl = undefined;
            // keep the edge attribution of the following leg; remember skipped edge for validity checks
            if (c.e >= 0 && (nx.e !== c.e)) { nx.skip = nx.skip ? nx.skip : c.e; if (c.skip !== undefined) nx.skip = c.skip; }
            continue;
          }
        }
      }
      Q.push(c);
    }
    if (fine) {
      // steer the first and last legs around furniture
      const splice = (i) => {
        const a = Q[i - 1], b = Q[i]; if (!b || b.t !== SEG.WALK || !b.r || b.r.id === 'great_hall' || b.r.virtual) return 0;
        if (Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) < 1.5) return 0;
        const w = this.space.route(b.r, a.p, b.p);
        if (w.length) { Q.splice(i, 0, ...w.map((p) => ({ p, t: SEG.WALK, w: 0.15, m: true, r: b.r, e: b.e }))); Q[i + w.length] = { ...b, w: Math.min(b.w, 0.15), wr: undefined, wl: undefined, m: true }; }
        return w.length;
      };
      if (Q.length > 1) { if (o.legs !== 2) splice(1); if (Q.length > 2 && o.legs !== 1) splice(Q.length - 1); }
    }
    if (this.yard && (fine || (o.yard !== false && this.yard.near && (this.yard.near(start) || (end && this.yard.near(end)))))) {
      // walk round fountains and benches in dressed courtyards
      const Y = this.yard;
      for (let i = 1; i < Q.length; i++) {
        const b = Q[i]; if (b.t !== SEG.OUT || b.r) continue;
        const a = Q[i - 1];
        if (!Y.at(a.p) && !Y.at(b.p)) continue;
        const w = Y.route(a.p, b.p);
        if (w) { Q.splice(i, 0, ...w.map((p) => ({ p, t: SEG.OUT, w: 0.35, r: null, e: b.e }))); i += w.length; Q[i] = { ...b, w: Math.min(b.w, 0.35) }; }
        else Q[i] = { ...b, w: Math.min(b.w, 1.0) };
      }
    }
    const r = makeRoute(Q, edges, from, seq, tree, this);
    r.unmeasured = unmeasured;
    return r;
  }
}

const lerpN = (a, b, t) => a + (b - a) * t;
const NONE = [];
const hyp = (x, y) => Math.sqrt(x * x + y * y);
function isBacktrack(a, b, c) {
  const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - b[0], vz = c[2] - b[2];
  const l = Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1;
  return (ux * vx + uz * vz) / l < -0.3;
}
/** Does segment p->q cross an axis-aligned or oriented box {x,z,hx,hz,c,s}? */
export function segHitsBox(p, q, b) {
  const c = b.c ?? 1, s = b.s ?? 0;
  const ax = (p[0] - b.x) * c - (p[2] - b.z) * s, az = (p[0] - b.x) * s + (p[2] - b.z) * c;
  const bx = (q[0] - b.x) * c - (q[2] - b.z) * s, bz = (q[0] - b.x) * s + (q[2] - b.z) * c;
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 2; k++) {
    const o = k ? az : ax, d = k ? bz - az : bx - ax, h = k ? b.hz : b.hx;
    if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) return false; continue; }
    let a = (-h - o) / d, e = (h - o) / d; if (a > e) { const t = a; a = e; e = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, e); if (t0 > t1) return false;
  }
  return true;
}

/** Compact route. Segment i runs from point i to point i+1. */
export function makeRoute(Q, edges, from, seq, tree, router) {
  // drop degenerate points
  const pts = [Q[0]];
  for (let i = 1; i < Q.length; i++) {
    const a = pts[pts.length - 1].p, b = Q[i].p;
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.08) { if (i === Q.length - 1 && pts.length > 1) pts[pts.length - 1] = { ...Q[i], t: pts[pts.length - 1].t, w: pts[pts.length - 1].w, e: pts[pts.length - 1].e }; continue; }
    pts.push(Q[i]);
  }
  if (pts.length === 1) pts.push({ ...Q[Q.length - 1], p: [Q[0].p[0] + 0.01, Q[0].p[1], Q[0].p[2]] });
  const n = pts.length, m = n - 1;
  // every channel lives in one buffer: a route is built thousands of times a minute
  const ne = edges.length, nf = n * 5 + m * 5 + ne;
  const buf = new ArrayBuffer(nf * 4 + m * 4);
  let o = 0;
  const xyz = new Float32Array(buf, 0, n * 3); o = n * 12;
  const cum = new Float32Array(buf, o, n); o += n * 4;
  const jw = new Float32Array(buf, o, n); o += n * 4;
  const hw = new Float32Array(buf, o, m); o += m * 4;
  const lo = new Float32Array(buf, o, m); o += m * 4;
  const dir = new Float32Array(buf, o, m * 2); o += m * 8;
  const slope = new Float32Array(buf, o, m); o += m * 4;
  const edgeStart = new Float32Array(buf, o, ne).fill(-1); o += ne * 4;
  const ei = new Int16Array(buf, o, m); o += m * 2;
  const type = new Uint8Array(buf, o, m); o += m;
  const ok = new Uint8Array(buf, o, m);
  const rooms = new Array(m);
  for (let i = 0; i < n; i++) { xyz[i * 3] = pts[i].p[0]; xyz[i * 3 + 1] = pts[i].p[1]; xyz[i * 3 + 2] = pts[i].p[2]; }
  let cost = 0;
  for (let i = 0; i < m; i++) {
    const s = pts[i + 1], dx = xyz[i * 3 + 3] - xyz[i * 3], dy = xyz[i * 3 + 4] - xyz[i * 3 + 1], dz = xyz[i * 3 + 5] - xyz[i * 3 + 2];
    const h = hyp(dx, dz), l = Math.max(1e-3, hyp(h, dy));
    cum[i + 1] = cum[i] + l;
    type[i] = s.t; hw[i] = s.w; lo[i] = s.w; rooms[i] = s.r || null; ok[i] = s.m ? 1 : 0;
    if (s.wr !== undefined) { hw[i] = s.wr; lo[i] = s.wl; }
    let e = s.e; if (e >= edges.length) e = edges.length; ei[i] = e;
    if (s.skip !== undefined && s.skip >= 0 && edgeStart[s.skip] < 0) edgeStart[s.skip] = cum[i];
    if (e >= 0 && e < edges.length && edgeStart[e] < 0) edgeStart[e] = cum[i];
    if (h > 1e-3) { dir[i * 2] = dx / h; dir[i * 2 + 1] = dz / h; } else if (i > 0) { dir[i * 2] = dir[i * 2 - 2]; dir[i * 2 + 1] = dir[i * 2 - 1]; } else dir[1] = 1;
    slope[i] = h > 0.05 ? dy / h : dy === 0 ? 0 : Math.sign(dy) * 3;
    cost += l / SEG_PACE[s.t];
  }
  for (let i = edges.length - 1, last = cum[m]; i >= 0; i--) { if (edgeStart[i] < 0 || edgeStart[i] > last) edgeStart[i] = last; last = edgeStart[i]; }
  // width allowed at joints
  for (let i = 1; i < m; i++) {
    const d = dir[i * 2 - 2] * dir[i * 2] + dir[i * 2 - 1] * dir[i * 2 + 1];
    const j = Math.min(Math.max(hw[i - 1], lo[i - 1]), Math.max(hw[i], lo[i]));
    // lanes pinch where the route doubles back, so nobody is flung across the centreline
    jw[i] = d < -0.5 ? 0.1 : d < 0.3 ? Math.min(j * 0.6, 0.9) : j * (d < 0.8 ? 0.85 : 1);
  }
  jw[0] = 0; jw[m] = 0;
  return { n: m, xyz, cum, hw, lo, ok, jw, type, ei, dir, slope, rooms, len: cum[m], cost, edges, edgeStart, from, seq, dest: tree ? tree.dest : -1, profile: tree ? tree.profile : 0, variant: tree ? tree.variant : 0, gen: tree ? tree.gen : 0, unmeasured: false, refined: false, drape: false, refAt: undefined, refWait: false };
}

export function segAt(R, s, hint = 0) {
  const n = R.n - 1, C = R.cum;
  let i = hint < 0 ? 0 : hint > n ? n : hint;
  while (i < n && s > C[i + 1]) i++;
  while (i > 0 && s < C[i]) i--;
  return i;
}

/** Sample centreline. out = [x,y,z]. */
export function sampleRoute(R, s, i, out) {
  const l = R.cum[i + 1] - R.cum[i], u = l > 0 ? clamp((s - R.cum[i]) / l, 0, 1) : 0, a = i * 3, X = R.xyz;
  out[0] = X[a] + (X[a + 3] - X[a]) * u; out[1] = X[a + 1] + (X[a + 4] - X[a + 1]) * u; out[2] = X[a + 2] + (X[a + 5] - X[a + 2]) * u;
  return out;
}

/** Allowed half width at s on segment i, tapering toward joints. */
export function widthAt(R, s, i) {
  let w = R.hw[i];
  const a = R.jw[i] + (s - R.cum[i]) * 0.45, b = R.jw[i + 1] + (R.cum[i + 1] - s) * 0.45;
  if (a < w) w = a;
  return b < w ? b : w;
}

/** Allowed offset to the left at s. */
export function widthLeft(R, s, i) {
  let w = R.lo[i];
  const a = R.jw[i] + (s - R.cum[i]) * 0.45, b = R.jw[i + 1] + (R.cum[i + 1] - s) * 0.45;
  if (a < w) w = a;
  return b < w ? b : w;
}

/** Index of the first impassable edge at or after distance s, or -1. */
export function firstBlocked(R, s, router) {
  for (let k = 0; k < R.edges.length; k++) {
    const end = k + 1 < R.edges.length ? R.edgeStart[k + 1] : R.len;
    if (end < s - 0.01 && k + 1 < R.edges.length) continue;
    const e = R.edges[k];
    if (e.dead || !router.allowed(e, R.profile)) return k;
  }
  return -1;
}

export const ROUTE_VARIANTS = VARIANTS;
