// Headless-capable world model: cells, records, colliders, seats. Rendering lives in render.js.
import { solveLayout } from '../layout/solve.js';
import { buildCollision } from '../layout/collide.js';
import { reroute, freeSpot } from '../layout/navigate.js';
import { blockDist } from '../layout/links.js';
import * as G from '../layout/poly.js';
import { styleFor, lookFor } from '../fabric/style.js';
import { planShell, buildShell, doorSpec } from '../fabric/shell.js';
import { buildCore } from '../fabric/stairmesh.js';
import { Room } from './room.js';
import { Kit } from './kit.js';
import { Geo, dryGeo, m4, hashString } from '../core/geo.js';
import { FxGeo } from '../core/fx.js';

// Rooms whose deferred geometry sections produce the same result as an immediate build.
export const SLICED = new Set(['kitchens', 'staff_room', 'mcgonagall_study', 'myrtle_bathroom', 'erised_classroom', 'prefects_bathroom', 'arithmancy_classroom', 'ror_corridor', 'fat_lady_corridor', 'astronomy_classroom', 'headmaster_office', 'owlery', 'divination_classroom', 'clock_room', 'belfry', 'history_classroom', 'charms_classroom', 'flitwick_office', 'matron_office', 'transfiguration_classroom', 'dada_office', 'dada_classroom', 'library', 'restricted_section', 'classroom_eleven', 'muggle_studies', 'runes_classroom', 'trophy_room', 'antechamber', 'kitchen_stair_foot', 'kitchen_corridor', 'kitchen_lobby', 'cellars', 'barrel_recess', 'hufflepuff_passage', 'hufflepuff_burrow', 'dungeon_4', 'astronomy_deck']);

export class World {
  constructor(o) {
    Object.assign(this, { ctx: null, plan: o.plan, nav: o.nav, terrain: o.terrain, C: o.C, params: o.params || new URLSearchParams() });
    this.kit = new Kit();
    this.builders = new Map(); this.generic = null; this.fixtures = null;
    this.cells = []; this.byId = new Map(); this.bySpace = new Map();
    this.warnings = new Set(); this.errors = [];
    this.doorOv = {}; this.coreLook = {};
    this.stats = { built: 0, buildMs: 0, dryMs: 0, tris: 0 };
    this.updaters = []; this.extraLights = []; this.extraSprites = [];
    this.api = {}; this.custom = {}; this.packs = []; this.settleFns = []; this.frameFns = [];
    this.slotN = 1;
  }
  warn(m) { if (!this.warnings.has(m)) { this.warnings.add(m); console.warn('[interiors] ' + m); } }
  fail(where, e) { this.errors.push(where + ': ' + (e?.stack || e)); if (this.ctx) this.ctx.error(new Error(`interiors ${where}: ${e?.stack || e}`)); else console.error(where, e); }

  /** Register a content pack: { kit(K), rooms:{id:def}, kinds:{kind:fn}, doors:{id:ov}, cores:{key:look}, init(W) } */
  use(pack) {
    if (!pack) return;
    if (pack.kit) pack.kit(this.kit);
    for (const [id, d] of Object.entries(pack.rooms || {})) this.builders.set(id, typeof d === 'function' ? { build: d } : d);
    if (pack.generic) this.generic = pack.generic;
    if (pack.fixtures) this.fixtures = pack.fixtures;
    if (pack.styleHook) this.styleHook = pack.styleHook;
    if (pack.lookHook) this.lookHook = pack.lookHook;
    Object.assign(this.doorOv, pack.doors || {}); Object.assign(this.coreLook, pack.cores || {});
    (this.packs ||= []).push(pack);
  }

  solve(slots = []) {
    const t0 = performance.now();
    const L = (this.L = this.solved || solveLayout(this.plan, this.nav, this.terrain, {}));
    this.solved = null;
    this.stats.solveMs = performance.now() - t0;
    buildCollision(L, this.C, (f) => (this.C.addGroundProvider ? this.C.addGroundProvider(f) : this.C.groundProviders.push(f)));
    this.slots = slots;
    const bySlot = new Map();
    for (const s of slots) { if (!s?.pos || !s.normal) continue; const S = L.get(s.room); if (!S) continue; if (!bySlot.has(S)) bySlot.set(S, []); bySlot.get(S).push(s); }
    for (const p of this.packs || []) try { p.pre?.(this); } catch (e) { this.fail('pre', e); }

    for (const S of L.spaces) {
      if (S.dead || S.external) continue;
      const cell = { S, id: S.id, slot: this.slotN++, slots: bySlot.get(S) || [], hero: !!S.hero, def: this.builders.get(S.id) || null, state: 0, nb: new Set(), gid: 0 };
      if (S.parts) cell.slots = (bySlot.get(S.parent || S) || []).filter((s) => S.dist(s.pos[0], s.pos[2]) < 1);
      cell.slots = cell.slots.filter((s) => Math.abs(S.dist(s.pos[0], s.pos[2])) < 1.2);
      this.cells.push(cell); this.byId.set(S.id, cell); this.bySpace.set(S, cell);
      if (cell.def) cell.hero = cell.def.hero ?? true;
    }
    for (const cell of this.cells) {
      const S = cell.S;
      cell.style = styleFor(S.kind === 'passage' && S.like?.room ? Object.assign(Object.create(S.like), { kind: 'passage', id: S.id, underground: S.underground, shape: 'poly' }) : S);
      if (S.kind === 'passage') { cell.style.ceiling = 'flat'; cell.style.tint = [1, 1, 1]; if (/plaster/.test(cell.style.wall)) cell.style.wall = 'stone'; }
      if (!cell.def && this.styleHook && S.room) { try { this.styleHook(cell.style, S); } catch (e) { this.fail('styleHook', e); } }
      if (cell.def?.style) Object.assign(cell.style, typeof cell.def.style === 'function' ? cell.def.style(S) : cell.def.style);
      planShell(this, cell);
      cell.look = lookFor(S, cell.windows);
      if (S.kind === 'passage' && S.like) { const h = this.bySpace.get(S.like); if (h?.look) Object.assign(cell.look, { bounce: h.look.bounce, min: Math.max(0.4, h.look.min), base: h.look.base, day: h.look.day * 0.3 }); }
      if (!cell.def && this.lookHook && S.room) this.lookHook(cell.look, S);
      if (cell.def?.look) Object.assign(cell.look, typeof cell.def.look === 'function' ? cell.def.look(cell.look, S) : cell.def.look);
      // structural columns
      const C = cell.ceil;
      if (C.cols?.length) {
        C.colR = cell.style.colR || Math.min(0.45, 0.22 + S.h * 0.02);
        C.cols = C.cols.filter(([x, z]) => { const w = S.F.w(x, z); if (S.blocks.some((b) => blockDist(b, w[0], w[1]) < 1.5)) return false; if (S.portals.some((P) => Math.hypot(P.inner[0] - w[0], P.inner[1] - w[1]) < 2)) return false; if (!cell.def?.reroute) { for (const pl of S.paths) for (let i = 1; i < pl.length; i++) if (G.segDist(w[0], w[1], pl[i - 1], pl[i]) < C.colR + 0.7) return false; for (const n of S.nodes) { const p = this.nav.getNode(n).pos; if (Math.hypot(p[0] - w[0], p[2] - w[1]) < C.colR + 0.8) return false; } } return true; });
        for (const [x, z] of C.cols) { const w = S.F.w(x, z); S.blocks.push({ c: w, r: C.colR + 0.1, col: true }); this.C.addCylinder([w[0], S.y, w[1]], C.colR + 0.05, C.ys, { tag: 'int:col', walkable: false }); }
      }
      if (S.floorCol) S.floorCol.surface = /board|plank|parquet|oak|wood/.test(cell.style.floor) ? 'wood' : /rug|carpet/.test(cell.style.floor) ? 'carpet' : /moss|grass/.test(cell.style.floor) ? 'grass' : 'stone';
      cell.blocks0 = S.blocks.slice(); cell.paths0 = S.paths.slice();
      cell.nodes0 = Object.fromEntries(S.nodes.map((n) => [n, this.nav.getNode(n).pos.slice()]));
      const c = S.center2(); cell.c = [c[0], S.y + S.h / 2, c[1]];
      cell.rad = Math.hypot(S.bb[2] - S.bb[0], S.bb[3] - S.bb[1]) / 2;
      cell.see = cell.windows.some((w) => w.see) || S.outdoor || S.exposed;
      cell.zone = cell.slot;
    }
    // adjacency for visibility
    const link = (a, b) => { const A = this.bySpace.get(a) || a?.vcell, B = this.bySpace.get(b) || b?.vcell; if (A && B && A !== B) { A.nb.add(B); B.nb.add(A); } };
    this.link = link;
    for (const S of L.spaces) { if (S.dead) continue; for (const P of S.portals) { if (P.link.off) continue; if (P.other) link(S, P.other); if (P.tunnel) link(S, P.tunnel); if (P.link.exterior || P.link.bridge) { const c = this.bySpace.get(S); if (c) c.see = true; } } }
    for (const l of L.links) if (!l.off) { link(l.A, l.B); for (const t of l.tunnels) { link(l.A, t); if (l.B.F) link(l.B, t); for (const h of l.through || []) link(h, t); } }
    // stair chunks
    for (const c of L.cores) {
      if (c.type === 'reserve') continue;
      const key = c.flight?.stair?.key || c.flights?.map((h) => h.flight?.stair?.key).find(Boolean);
      c.look = this.coreLook[key] || this.coreLook[c.building] || null;
      if (c.type === 'helix' && !c.enclosed) {
        c.flights.forEach((h, i) => {
          const f = h.flight; if (f.A.external && f.B.external) return;
          const host = this.bySpace.get(f.A) || this.bySpace.get(f.B); if (!host) return;
          (host.cores ||= []).push({ core: c, range: [h.y0, h.y1, i === c.flights.length - 1 || f.B.external] });
          link(f.A, f.B);
        });
        continue;
      }
      if (c.type === 'inline') { const host = this.bySpace.get(c.lo); (host.cores ||= []).push({ core: c }); link(c.lo, c.hi); continue; }
      let cell = c.space && this.bySpace.get(c.space);
      if (!cell) { // channel
        const like = this.bySpace.get(c.lo) || this.bySpace.get(c.hi), m = c.way[c.way.length >> 1];
        const S = { id: c.id, kind: 'core', y: c.y0, h: c.y1 - c.y0 + c.H, bb: c.bb, cx: m[0], cz: m[2], F: G.makeFrame(m[0], m[2], 0), yaw: 0, area: 30, windows: [], portals: [], lightGroup: like.S.lightGroup, underground: true, tags: [], virtualCore: true, has: (x, z) => c.polys.some((p) => G.inside(p, x, z)), building: c.building };
        cell = { S, id: c.id, slot: this.slotN++, slots: [], nb: new Set(), state: 0, windows: [], style: like.style, look: { ...like.look, min: 0.6, day: 0 }, c: [m[0], m[1] + 1.5, m[2]], rad: 15, blocks0: [], paths0: [], nodes0: {} };
        cell.zone = cell.slot; this.cells.push(cell); this.byId.set(c.id, cell); c.vcell = cell;
      }
      cell.core = c; cell.look.min = Math.max(cell.look.min, 0.5); cell.look.topFall = 0.9;
      const ends = c.type === 'helix' ? c.stops.map((s) => s.S) : [c.lo, c.hi];
      for (const e of ends) { const E = this.bySpace.get(e); if (E) { E.nb.add(cell); cell.nb.add(E); } }
      for (const l of c.access || []) for (const t of l.tunnels) link(c.space, t);
    }
    // zones: passages share light with their host
    for (const cell of this.cells) if (cell.S.kind === 'passage') { const h = [...cell.nb].find((n) => n.S.kind !== 'passage' && n.S.kind !== 'core'); if (h) cell.zone = h.zone; }
    for (const p of this.packs || []) try { p.setup?.(this); } catch (e) { this.fail('setup', e); }
    this.stats.setupMs = performance.now() - t0;
  }

  /** Cut a convex hole (room-local [[x,z],...]) in a floor. Call from pack.pre(). The caller supplies the pit floor. */
  cutFloor(id, poly, o = {}) {
    const S = this.L.get(id); if (!S) return;
    const w = G.ccw(poly.map((p) => S.F.w(p[0], p[1])));
    S.holes.push(w); if (o.block !== false) S.blocks.push({ poly: w });
    if (S.floorCol) { this.C.remove(S.floorCol); S.floorCol = null; }
    if (!S.floorSurf) S.floorSurf = this.L.surf.flat(S.pieces, S.y, S.holes, 0.25);
    if (o.depth) this.L.surf.flat([w], S.y - o.depth, [], 0.2);
  }
  /** Add a fake (non see-through) window on the wall nearest room-local (x,z). Call from pack.pre(). */
  addWindow(id, x, z, o = {}) {
    const S = this.L.get(id); if (!S) return;
    const q = S.F.w(x, z), ne = S.nearestEdge(q[0], q[1]); if (!ne) return;
    const w = { id: id + '.fw' + S.windows.length, win: { depth: 1 }, p: ne.p, n: ne.n, e: ne.e, t: ne.t, width: o.w || 1.8, height: o.h || 3.2, sill: o.sill ?? 1.2, depth: o.depth || 1.2, shape: o.shape || 'gothic', see: false, open: false, glass: o.glass || 'leaded', fake: true };
    S.windows.push(w); return w;
  }
  /** Headroom available above a room before hitting another space (metres above its floor). */
  headroom(id, max = 14) {
    const S = this.L.get(id); let top = S.y + max;
    for (const o of this.L.index.query(S.bb, S.y + 1, S.y + max)) if (o !== S && o.y > S.y + 1 && o.pieces.some((p) => S.pieces.some((q) => G.intersect(p, q)))) top = Math.min(top, o.y - 0.6);
    for (const c of this.L.cores) if (c.poly && c.y0 > S.y + 1 && c.y0 < top && G.overlapB(c.bb, S.bb) && S.pieces.some((q) => G.intersect(c.poly, q))) top = c.y0 - 0.6;
    return top - S.y;
  }
  /** Raise a room's ceiling (only sensible when headroom() allows). Call from pack.pre(). */
  raise(id, h) {
    const S = this.L.get(id); if (!S || h <= S.h) return;
    S.h = h; this.L.index.remove(S); this.L.index.add(S);
    if (S.ceilCol) { this.C.remove(S.ceilCol); S.ceilCol = this.L.floorRect(S.F, S.rect, S.y + S.h + 0.3, 0.3, 'int:' + S.id); S.ceilCol.walkable = false; }
  }
  styleOf(S) { const c = this.bySpace.get(S); return c?.style || (S._style ||= styleFor(S)); }
  doorOverride(l, P) { return this.doorOv[l.id] || (P.stair && this.doorOv[P.stair.key]) || this.doorOv[l.kind + '@' + (P.space.id)] || null; }
  doorSpec(P) { return doorSpec(this, P); }
  cell(id) { const c = this.byId.get(id); if (c) return c; const S = this.L.get(id); return S ? this.bySpace.get(S) || null : null; }
  allocSlot() { return this.slotN++; }

  _dress(cell, R) {
    const S = cell.S;
    if (this.pending && cell.def) this.pending();
    if (cell.core || S.virtualCore) { this.coreDress?.(R, cell.core); return; }
    let custom = false;
    if (cell.def?.build) { try { cell.def.build(R); custom = true; } catch (e) { this.fail('build ' + S.id, e); R.fr = { x: 0, y: 0, z: 0, yaw: 0, c: 1, s: 0 }; R._stack = []; for (const g of R._gs()) { g.resetTransform(); g._setM(R.M.slice()); g.reset(); } } }
    if (!custom && this.generic && S.kind !== 'passage') { try { this.generic(R); } catch (e) { this.fail('dress ' + S.id, e); R.fr = { x: 0, y: 0, z: 0, yaw: 0, c: 1, s: 0 }; R._stack = []; for (const g of R._gs()) { g.resetTransform(); g._setM(R.M.slice()); g.reset(); } } }
    if (this.fixtures && !(custom && cell.def.fixtures === false) && !S.outdoor) { try { this.fixtures(R, custom); } catch (e) { this.fail('fixtures ' + S.id, e); } }
  }

  /** Records (colliders, seats, ...) for a cell, computed without geometry when needed. */
  records(cell) {
    if (cell.rec) return cell.rec;
    const t0 = performance.now();
    if (cell.core) { cell.rec = emptyRec(); return cell.rec; }
    const R = new Room(this, cell, { dry: true, reroute: !!cell.def?.reroute });
    this._dress(cell, R);
    this._commit(cell, R.rec);
    this.stats.dryMs += performance.now() - t0;
    return cell.rec;
  }

  _commit(cell, rec) {
    const S = cell.S, F = S.F, C = this.C;
    cell.rec = rec;
    const W3 = (o) => { const p = F.w(o.x, o.z); return [p[0], S.y + o.y, p[1]]; };
    const foot = (c) => (c.t === 'c' ? { c: F.w(c.x, c.z), r: c.r, furn: true } : { poly: G.rectPoly(G.makeFrame(...F.w(c.x, c.z), S.yaw + c.yaw), -c.w / 2, -c.d / 2, c.w / 2, c.d / 2), furn: true });
    let cols = rec.cols;
    const blocking = (c) => c.y < 1.7 && c.y + c.h > 0.4;
    if (cell.def?.reroute) {
      const nodes = {}; for (const [id, p] of Object.entries(rec.nodes)) nodes[id] = F.w(p[0], p[1]);
      let extra = cols.filter(blocking).map((c) => Object.assign(foot(c), { src: c }));
      // keep doorways and nodes usable
      const guard = [...S.portals.map((P) => P.inner), ...(S.stairMouths || []).map((m) => m.p)];
      for (const q of S.legs || []) for (const l of q.legs) if (l.S === S) { if (l.side === 'a' && q.mid.length) guard.push(l.b); if (l.side === 'b') guard.push(l.a); }
      const drop = new Set();
      extra = extra.filter((b) => { if (!b.src.force && guard.some((p) => blockDist(b, p[0], p[1]) < 0.55)) { drop.add(b.src); return false; } return true; });
      for (const id of S.nodes) { const n = this.nav.getNode(id).pos, p = nodes[id] || [n[0], n[2]]; if (extra.some((b) => blockDist(b, p[0], p[1]) < 0.7)) { const keep = S.blocks; S.blocks = [...keep, ...extra]; nodes[id] = freeSpot(S, p, 0.8); S.blocks = keep; } }
      let failed = reroute(this.L, S, extra, nodes);
      for (let pass = 0; pass < 6 && failed.length; pass++) {
        // remove the obstacles nearest the failing legs
        const before = extra.length;
        extra = extra.filter((b) => { for (const f of failed) { const n = Math.ceil(Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) / 0.5); for (let i = 0; i <= n; i++) { const t = i / (n || 1); if (blockDist(b, f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t) < 0.6 + pass * 0.5) { drop.add(b.src); return false; } } } return true; });
        if (extra.length === before && pass > 3) break;
        failed = reroute(this.L, S, extra, nodes, pass === 5);
      }
      if (drop.size) { cell.dropped = drop.size; this.warn(`${S.id}: ${drop.size} colliders removed to keep paths open`); }
      cols = cols.filter((c) => !drop.has(c));
    } else {
      cols = cols.filter((c) => {
        if (c.force || !blocking(c)) return true;
        const b = foot(c);
        for (const pl of S.paths) for (let i = 1; i < pl.length; i++) {
          const a = pl[i - 1], q = pl[i], w = F.w(c.x, c.z), R = (c.r || Math.hypot(c.w, c.d) / 2) + 0.5;
          if (G.segDist(w[0], w[1], a, q) > R) continue;
          const n = Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / 0.25);
          for (let k = 0; k <= n; k++) { const t = n ? k / n : 0; if (blockDist(b, a[0] + (q[0] - a[0]) * t, a[1] + (q[1] - a[1]) * t) < 0.42) { cell.dropped = (cell.dropped || 0) + 1; return false; } }
        }
        return true;
      });
    }
    const tag = 'int:prop';
    cell.colliders = cols.map((c) => { const p = W3(c); return c.t === 'c' ? C.addCylinder(p, c.r, c.h, { tag, layer: 8, walkable: c.walk }) : C.addBox([p[0], p[1] + c.h / 2, p[2]], [c.w / 2, c.h / 2, c.d / 2], { yaw: S.yaw + c.yaw, tag, layer: 8, walkable: c.walk }); });
    for (const f of rec.floors) { const p = W3(f); C.addBox([p[0], p[1] - f.th / 2, p[2]], [f.w / 2, f.th / 2, f.d / 2], { yaw: S.yaw + f.yaw, tag: 'int:floor' }); }
    for (const r of rec.ramps) { const a = F.w(r.a[0], r.a[2]), b = F.w(r.b[0], r.b[2]); C.addRamp([a[0], S.y + r.a[1], a[1]], [b[0], S.y + r.b[1], b[1]], r.w, { tag: 'int:steps' }); }
    cell.seats = rec.seats.map(({ x, y, z, yaw, ...o }) => ({ pos: W3({ x, y, z }), yaw: yaw + S.yaw, ...o }));
    cell.spawns = rec.spawns.map(({ x, y, z, yaw, ...o }) => ({ pos: W3({ x, y, z }), yaw: yaw + S.yaw, ...o }));
    if (!cell.spawns.length) cell.spawns = this.autoSpawns(cell, cols.filter(blocking).map(foot));
    else if (!cell.def?.ownSpawn) cell.spawns = [...this.autoSpawns(cell, cols.filter(blocking).map(foot)).slice(0, 1), ...cell.spawns];
    cell.anchors = rec.anchors;
    cell.fires = rec.lights.filter((l) => l.mode === 'fire' && l.i >= 12).map((l) => ({ position: W3(l), room: S.room?.id || S.id }));
    for (const a of rec.anchors) { try { if (!this.plan.anchors[a.id]) this.plan.extend.anchor(a.id, { pos: W3(a), yaw: a.yaw + S.yaw, tags: a.tags, room: S.id }); } catch (e) { /* optional */ } }
    // only keep what persists
    cell.views = rec.views.map((v) => ({ position: W3({ x: v.pos[0], y: v.pos[1], z: v.pos[2] }), target: W3({ x: v.target[0], y: v.target[1], z: v.target[2] }), fov: v.fov, name: v.name }));
    const items = {}; for (const it of rec.items) { const k = it.type === 'flame' ? it.kind || 'candle' : it.type === 'move' ? (it.kind === 'book' ? 'book' : 'movable') : it.type === 'break' ? 'breakable' : 'switch'; items[k] = (items[k] || 0) + 1; }
    cell.census = { items, lights: rec.lights.length, props: rec.props.length };
    cell.rec = { n: rec.cols.length };
  }

  autoSpawns(cell, extra) {
    const S = cell.S, out = [];
    const ok = (x, z) => S.dist(x, z) < -0.6 && !S.blocks.some((b) => blockDist(b, x, z) < 0.5) && !extra.some((b) => blockDist(b, x, z) < 0.45);
    const c = S.center2();
    const add = (x, z) => { if (out.length < 8 && ok(x, z) && !out.some((o) => Math.hypot(o.pos[0] - x, o.pos[2] - z) < 1.5)) out.push({ pos: [x, S.y, z], yaw: Math.atan2(c[0] - x, c[1] - z) }); };
    // prefer a spot just inside the main door, looking in
    for (const P of S.portals) if (P.inner && !P.link.off && P.kind !== 'secret') { add(P.inner[0] + P.n[0] * 0.8, P.inner[1] + P.n[1] * 0.8); if (out.length) break; }
    for (const id of S.nodes) { const p = this.nav.getNode(id).pos; add(p[0], p[2]); }
    for (const pl of S.paths) for (let i = 1; i < pl.length; i++) add((pl[i - 1][0] + pl[i][0]) / 2, (pl[i - 1][1] + pl[i][1]) / 2);
    for (let k = 0; k < 40 && out.length < 4; k++) { const a = k * 2.4, r = 1 + k * 0.25; add(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r); }
    if (!out.length && S.nodes[0]) out.push({ pos: this.nav.getNode(S.nodes[0]).pos.slice(), yaw: 0 });
    return out;
  }

  /** Full geometry build. Returns {shell, detail, fx, rec}. */
  build(cell, lod = 0) { const it = this.buildSteps(cell, lod, false); let r; while (!(r = it.next()).done); return r.value; }
  /** The same build in slices. Geometry sections are deferred only for rooms verified to tolerate it. */
  *buildSteps(cell, lod = 0, sliced = true) {
    let t0 = performance.now(), S = cell.S;
    const pause = function* () { if (!sliced) return; const d = performance.now() - t0; spent += d; yield; t0 = performance.now(); };
    let spent = 0;
    const shell = new Geo(cell.hero ? 65536 : 8192, { lod }), fx = new FxGeo(1024);
    const M = m4.compose([S.cx, S.y, S.cz], S.yaw);
    shell.setRoom(cell.slot); shell._setM(M.slice()); fx._setM(M.slice());
    let rec, detail = null, shellIdx = 0;
    if (cell.core) {
      shell.resetTransform();
      try { buildCore(this, cell.core, shell); } catch (e) { this.fail('core ' + S.id, e); }
      rec = emptyRec(); try { this.coreLights?.(cell, rec, shell); } catch (e) { this.fail('coreLights ' + S.id, e); }
    } else {
      if (cell.def?.shell !== false) { try { buildShell(this, cell, shell, fx); } catch (e) { this.fail('shell ' + S.id, e); } }
      shellIdx = shell.icount;
      if (sliced && shellIdx > 30000) yield* pause();
      for (const k of cell.cores || []) { shell.resetTransform(); shell.reset(); try { buildCore(this, k.core, shell, k.range); } catch (e) { this.fail('core ' + k.core.id, e); } }
      shell.resetTransform(); shell.reset(); fx.resetTransform();
      detail = new Geo(cell.hero ? 65536 : 4096, { lod });
      const later = sliced && cell.def?.build && (this.sliceAll || SLICED.has(S.id)) ? [] : null;
      if (this.pending) this.pending(); // one deferred build at a time
      const R = new Room(this, cell, { g: shell, d: detail, fx, lod, reroute: !!cell.def?.reroute, later });
      this._dress(cell, R);
      if (later) {
        R.later = null; R._stack = [];
        let i = 0, broken = null;
        const one = () => { if (broken) { i = later.length; return; } try { later[i++](); } catch (e) { broken = e; } };
        const finish = () => { while (i < later.length) one(); this.pending = null; };
        this.pending = finish;
        while (i < later.length) { if (performance.now() - t0 > 2) yield* pause(); if (i < later.length) one(); }
        if (this.pending === finish) this.pending = null;
        if (broken) {
          if (this.sliceAll) this.fail('build ' + S.id, broken);
          else { SLICED.delete(S.id); this.warn(S.id + ': sliced build failed, rebuilding'); yield* pause(); return this.build(cell, lod); }
        }
      }
      rec = R.rec;
      if (!cell.rec) this._commit(cell, rec);
    }
    // world-space copies of live records
    const F = S.F, tw = (o) => { const p = F.w(o.x, o.z); o.wx = p[0]; o.wy = S.y + o.y; o.wz = p[1]; if (o.yaw !== undefined) o.wyaw = o.yaw + S.yaw; return o; };
    for (const k of ['lights', 'sprites', 'props', 'items', 'movers', 'emits']) rec[k].forEach(tw);
    for (const l of rec.lights) if (l.dir) { const d = F.wd(l.dir[0], l.dir[2]); l.wdir = [d[0], l.dir[1], d[1]]; }
    this.stats.built++; this.stats.buildMs += spent + performance.now() - t0;
    return { shell, detail, fx, rec, shellIdx };
  }

  /** Default viewpoint for a cell. */
  viewOf(cell, i = 0) {
    if (!cell.core) this.records(cell);
    if (cell.views?.[i]) return cell.views[i];
    const S = cell.S;
    if (cell.core) return { position: cell.c, target: [cell.c[0] + 1, cell.c[1], cell.c[2]], fov: 75 };
    const r = S.inner, c = S.center2();
    let p;
    if (S.shape === 'round' && !S.clipped) { const b = S.blocks[0]; const a = b?.c ? Math.atan2(b.c[1] - S.cz, b.c[0] - S.cx) + 2.2 : 0.8; p = [S.cx + Math.cos(a) * S.r * 0.7, S.cz + Math.sin(a) * S.r * 0.7]; return { position: [p[0], S.y + 1.7, p[1]], target: [S.cx - Math.cos(a) * S.r * 0.5, S.y + 1.5, S.cz - Math.sin(a) * S.r * 0.5], fov: 72 }; }
    const w = r[2] - r[0], d = r[3] - r[1], m = Math.min(1.2, Math.min(w, d) * 0.2);
    const long = w >= d;
    let a = long ? [r[0] + m + w * 0.04, r[1] + d * 0.3] : [r[0] + w * 0.3, r[1] + m + d * 0.04], b = long ? [r[2] - w * 0.15, r[1] + d * 0.6] : [r[0] + w * 0.6, r[3] - d * 0.15];
    if (S.kind === 'corridor') { a = long ? [r[0] + 1.5, (r[1] + r[3]) / 2 + 0.5] : [(r[0] + r[2]) / 2 + 0.5, r[1] + 1.5]; b = long ? [r[2], (r[1] + r[3]) / 2] : [(r[0] + r[2]) / 2, r[3]]; }
    if (i % 2) [a, b] = [[r[0] + r[2] - a[0], r[1] + r[3] - a[1]], [r[0] + r[2] - b[0], r[1] + r[3] - b[1]]];
    p = S.F.w(...a); const q = S.F.w(...b); void c;
    return { position: [p[0], S.y + 1.75, p[1]], target: [q[0], S.y + 1.5, q[1]], fov: 72 };
  }
}
export const emptyRec = () => ({ cols: [], seats: [], spawns: [], lights: [], sprites: [], props: [], items: [], movers: [], views: [], nodes: {}, ups: [], anchors: [], emits: [], floors: [], ramps: [] });
