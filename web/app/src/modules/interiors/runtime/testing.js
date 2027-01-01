// Automated walk tests over the solved layout.
import { walkPath, edgePoints } from '../layout/walktest.js';
import { createDoors } from './doors.js';
import { roomOwner } from '../../../world/ownership.js';
import { InteractionRegistry } from '../../../world/interact.js';

const foreign = (W, id) => { const S = W.L.nodeSpace.get(id); return S?.external && !(W.custom && W.custom[S.id]); };
const r1 = (p) => p && p.map((v) => +v.toFixed(1));

function flights(W) {
  if (!W._flights) {
    W._flights = new Map();
    for (const st of W.L.stairs) for (const f of st.flights) { if (f.edge) W._flights.set(f.edge, f); if (f.alt?.edge) W._flights.set(f.alt.edge, f); }
  }
  return W._flights;
}

/** Index range [i0, i1] of the stretch of a stair edge that we built ourselves. */
function ownedSpan(W, e, pts) {
  if (!W._flightEnds) {
    W._flightEnds = new Map();
    for (const st of W.L.stairs) for (const f of st.flights) { if (f.edge && f.path?.length) W._flightEnds.set(f.edge, f.path); if (f.alt?.edge && f.alt.path?.length) W._flightEnds.set(f.alt.edge, f.alt.path); }
  }
  const path = W._flightEnds.get(e.id); if (!path) return null;
  const near = (q) => { let b = -1, bd = 0.6; pts.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < bd) { bd = d; b = i; } }); return b; };
  const i = near(path[0]), j = near(path[path.length - 1]);
  return i < 0 || j < 0 || i === j ? null : [Math.min(i, j), Math.max(i, j)];
}

/** The part of an edge (a -> b) that lies on ground we built. Returns {pts, cutA, cutB} or null when none of it is ours. */
function ownedPart(W, e) {
  const fa = foreign(W, e.a), fb = foreign(W, e.b), L = W.L;
  let pts = edgePoints(W.nav, e);
  if (fa && fb) return null;
  const A = L.nodeSpace.get(e.a), B = L.nodeSpace.get(e.b);
  if (!A || !B) { if (fa || fb || (!A && !B)) return null; }
  if (!fa && !fb) {
    if (!A || !B) return A ? { pts: pts.slice(0, -1), cutB: true } : { pts: pts.slice(1), cutA: true };
    return { pts };
  }
  const f = e.stairId && flights(W).get(e.id);
  if (f?.foreign || (f && f.stair?.foreign)) {
    // a stair built by another team: only the landing on our side
    const S = L.nodeSpace.get(fa ? e.b : e.a), q = fa ? pts.slice().reverse() : pts;
    let n = 1; while (n < q.length && Math.abs(q[n][1] - S.y) < 0.3 && S.dist(q[n][0], q[n][2]) < 0.2) n++;
    const part = q.slice(0, n);
    return fa ? { pts: part.reverse(), cutA: true } : { pts: part, cutB: true };
  }
  const span = e.stairId ? ownedSpan(W, e, pts) : null;
  if (fa) pts = pts.slice(e.stairId ? (span ? span[0] : Math.max(1, pts.length - 2)) : 1);
  if (fb) pts = pts.slice(0, e.stairId ? (span ? span[1] + 1 : 2) : -1);
  return { pts, cutA: !!fa, cutB: !!fb };
}

/** Run fn with every door and test barrier out of the way. */
function unlocked(W, fn, o = {}) {
  const opened = [], others = [];
  if (W.doors) for (const d of W.doors.list) if (d.col.enabled) { d.col.enabled = false; opened.push(d); }
  // leaves hung by other teams in shared doorways
  if (W.ctx) for (const c of (W.C.world || W.C).colliders?.values() || []) if (c.enabled && typeof c.tag === 'string' && c.tag.startsWith('halls:door:')) { c.enabled = false; others.push(c); }
  W.onWalkTest?.(true);
  try { return fn(); } finally {
    W.onWalkTest?.(false);
    for (const d of opened) d.col.enabled = !d.open;
    for (const c of others) c.enabled = true;
  }
}

/** Nav node standing for a room id. */
export function nodeFor(W, id) {
  if (typeof id !== 'string') return id;
  if (W.nav.getNode(id)) return id;
  const S = W.L.get(id);
  for (const q of S ? S.parts || [S] : []) if (q.nodes?.[0]) return q.nodes[0];
  return id;
}

/** Make sure furniture colliders exist along a route. */
function prepare(W, nodes) {
  let n = 0;
  for (const id of nodes) { const S = W.L.nodeSpace.get(id), c = S && W.bySpace.get(S); if (c && !c.rec) { W.records(c); n++; } }
  return n;
}

function blockers(W, p) {
  try { return [...new Set(W.C.query([p[0] - 0.7, p[1] + 0.5, p[2] - 0.7], [p[0] + 0.7, p[1] + 1.7, p[2] + 0.7]).map((c) => c.tag || c.owner || c.type))].slice(0, 6); } catch { return []; }
}

/**
 * Walk a nav route with a character body, opening doors on the way.
 * Stretches inside rooms owned by other teams are skipped unless o.foreign is set.
 * o: {secret, foreign, speed, tick(body, dt), fallback} fallback retries through foreign rooms and secret ways.
 */
export function walkRoute(W, from, to, o = {}) {
  const nav = W.nav, a = nodeFor(W, from), b = nodeFor(W, to);
  const N = W.L.nodeSpace, ends = new Set([a, b]);
  const indoors = (e) => (N.has(e.a) || ends.has(e.a)) && (N.has(e.b) || ends.has(e.b));
  const find = (secret, cross, out) => nav.findPath(a, b, { allowSecret: !!secret, filter: (e) => !e.passageId && e.kind !== 'outdoor' && (out || indoors(e)) && (cross || !(foreign(W, e.a) && foreign(W, e.b))) });
  const cross = o.cross !== false;
  const search = () => {
    let p = find(o.secret, cross), v = o.secret ? 'secret' : 'direct';
    if (!p && !o.fallback) p = find(o.secret, cross, true);
    if (!p && o.fallback) { p = find(true, true); v = 'secret'; }
    if (!p && o.fallback) { p = find(true, true, true); v = 'outside'; }
    return [p, v];
  };
  let [path, via] = search();
  if (!path) return { ok: false, why: 'nopath', from, to };
  // furnishing a room may reroute its paths
  if (prepare(W, path.nodes)) { [path, via] = search(); if (!path) return { ok: false, why: 'nopath', from, to }; }

  // split into stretches
  const legs = []; let leg = null, skipped = 0;
  path.edges.forEach((e, i) => {
    const rev = e.a !== path.nodes[i];
    const part = o.foreign ? { pts: edgePoints(nav, e) } : ownedPart(W, e);
    if (!part || !part.pts.length) { leg = null; skipped++; return; }
    const pts = rev ? part.pts.slice().reverse() : part.pts, cut0 = rev ? part.cutB : part.cutA, cut1 = rev ? part.cutA : part.cutB;
    if (cut0 || cut1) skipped++;
    if (!leg || cut0) { leg = { pts: [pts[0]], edges: [] }; legs.push(leg); }
    for (let k = 1; k < pts.length; k++) { leg.pts.push(pts[k]); leg.edges[leg.pts.length - 1] = e; }
    if (cut1) leg = null;
  });
  const base = { from, to, length: Math.round(path.length), edges: path.edges.length, via, legs: legs.length, skipped };
  return unlocked(W, () => {
    let t = 0, at = null, walked = 0;
    for (const l of legs) {
      if (l.pts.length < 2) continue;
      for (let k = 1; k < l.pts.length; k++) walked += Math.hypot(l.pts[k][0] - l.pts[k - 1][0], l.pts[k][1] - l.pts[k - 1][1], l.pts[k][2] - l.pts[k - 1][2]);
      const r = walkPath(W.C, l.pts, { speed: o.speed || 5, dt: 1 / 30, tick: o.tick });
      if (!r.ok) { const e = l.edges[Math.min(r.i, l.pts.length - 1)]; return { ...r, ...base, edge: e?.id, near: r.why === 'stuck' ? blockers(W, r.at) : undefined }; }
      t += r.t; at = r.at;
    }
    return { ok: true, t, at, walked: Math.round(walked), ...base };
  }, o);
}

/** Walk every interior nav edge. */
export function walkAll(W, o = {}) {
  const nav = W.nav, L = W.L, fails = []; let ok = 0;
  const good = new Set();
  unlocked(W, () => {
    for (const e of nav.edges.values()) {
      if (!e.enabled && !(e.stairId && e.state === 'closed')) continue;
      if (e.passageId || e.kind === 'outdoor' || e.kind === 'fly') continue;
      if (o.filter && !o.filter(e)) continue;
      const A = L.nodeSpace.get(e.a), B = L.nodeSpace.get(e.b);
      if (!A && !B) continue;
      const fa = foreign(W, e.a), fb = foreign(W, e.b);
      if ((fa && fb) || e.stairId === 'stair_010') continue;
      let pts = edgePoints(nav, e);
      const span = e.stairId && (fa || fb) ? ownedSpan(W, e, pts) : null;
      if (fa) pts = pts.slice(e.stairId ? (span ? span[0] : Math.max(1, pts.length - 2)) : 1);
      if (fb) pts = pts.slice(0, e.stairId ? (span ? span[1] + 1 : 2) : -1);
      if (!A || !B) { if (e.doorId && W.plan.door(e.doorId)?.exterior && !fa) pts = pts.slice(0, -1); else continue; }
      if (pts.length < 2) { good.add(e.id); continue; }
      const r = walkPath(W.C, pts, { speed: 5 });
      if (r.ok) { ok++; good.add(e.id); } else fails.push({ id: e.id, a: e.a, b: e.b, why: r.why, at: r.at.map((v) => +v.toFixed(1)), to: r.target.map((v) => +v.toFixed(1)) });
    }
  });
  // reachability over edges that were actually walked (foreign stretches assumed fine)
  const start = o.from || 'entrance_hall';
  const seen = new Set([start]), q = [start];
  while (q.length) { const n = q.pop(); for (const { edge: e, node } of nav.neighbors(n)) { if (seen.has(node.id) || (!e.enabled && !(e.stairId && e.state === 'closed')) || e.passageId) continue; if (!good.has(e.id) && !(foreign(W, e.a) && foreign(W, e.b)) && e.stairId !== 'stair_010') continue; seen.add(node.id); q.push(node.id); } }
  const reached = new Set(); for (const id of seen) { const S = L.nodeSpace.get(id); if (S) reached.add(S.parent || S); }
  return { ok, fails, reached, good, seen };
}

/** Rooms worth an end-to-end walk: every named room we build. */
export function majorRooms(W) {
  const out = [];
  for (const r of W.plan.rooms) {
    if (r.virtual || roomOwner(r) !== 'core') continue;
    const c = W.cell(r.id);
    if (W.custom?.[r.id] || (c && (r.named || c.def))) out.push(r.id);
  }
  return out;
}

/** Doors as they would exist live; created on demand for headless worlds. */
function doorsOf(W) {
  if (W.doors) return W.doors;
  const ctx = { collision: W.C, interact: new InteractionRegistry(), isCapture: true, events: { on() {}, emit() {} }, camera: { position: [0, -1e4, 0] }, clock: { frozen: true, time: 0 }, services: { get() { return null; }, has() { return false; } } };
  return (W.doors = createDoors(W, ctx));
}

/** Full census of what was built and what can be walked. */
export function report(W, o = {}) {
  const t0 = performance.now(), L = W.L, nav = W.nav;
  const D = doorsOf(W);
  for (const c of W.cells) W.records(c);
  const walk = walkAll(W, { from: o.from });

  // rooms
  const rooms = W.cells.filter((c) => c.S.room && !c.S.parent);
  const custom = Object.keys(W.custom || {}).map((id) => L.get(id)).filter(Boolean);
  const planned = W.plan.rooms.filter((r) => !r.virtual && roomOwner(r) === 'core');
  const merged = planned.filter((r) => L.alias?.has(r.id)).length;
  const all = [...rooms.map((c) => c.S), ...custom];
  const isNamed = (S) => !!(S.named || S.room?.named);
  const reached = all.filter((S) => walk.reached.has(S)), named = all.filter(isNamed);
  const byKind = {}; for (const S of all) byKind[S.kind] = (byKind[S.kind] || 0) + 1;
  const lost = all.filter((S) => !walk.reached.has(S));
  const passageOnly = (S) => (S.nodes || []).some((n) => nav.neighbors(n).some(({ edge }) => edge.passageId));

  // stairs
  const stairs = L.stairs.filter((s) => !s.foreign && !s.extra), built = stairs.filter((s) => s.flights.length);
  let fl = 0, flOk = 0, stOk = 0; const stBad = [], byType = {};
  for (const s of built) {
    let good = true;
    for (const f of s.flights) {
      fl++; const ty = s.well ? 'well' : f.type || 'other'; byType[ty] = (byType[ty] || 0) + 1;
      const e = f.edge && nav.getEdge(f.edge);
      const skip = e && foreign(W, e.a) && foreign(W, e.b);
      if (walk.good.has(f.edge) || skip) flOk++; else { good = false; stBad.push(`${s.key || s.id}:${f.edge || f.id}`); }
    }
    if (good) stOk++;
  }

  // doors
  const K = W.special, live = !!W.ctx;
  const list = D.list;
  const extra = live || !K ? { secret: 0, gates: 0, passages: 0 } : { secret: K.secrets?.length || 0, gates: K.gates?.length || 0, passages: K.passages?.length || 0 };
  const nExtra = extra.secret + extra.gates + extra.passages;
  const links = L.links.filter((l) => !l.off && !l.foreign);
  const doors = {
    leaves: list.length + nExtra,
    secret: list.filter((d) => d.secret).length + extra.secret + extra.passages,
    locked: list.filter((d) => d.locked).length,
    exterior: list.filter((d) => d.o.exterior).length,
    openArchways: links.filter((l) => !D.get(l.id)).length,
    sharedWithHalls: L.links.filter((l) => !l.off && l.foreign && l.portals.length).length,
  };

  // seats & interactables
  let seats = 0, teacher = 0, items = 0, lights = 0, props = 0, colliders = 0; const seatKinds = {}, itemKinds = {};
  const tally = (m, k, n = 1) => { m[k] = (m[k] || 0) + n; };
  const seat = (s) => { seats++; tally(seatKinds, s.kind || 'chair'); if (s.teacher) teacher++; };
  for (const c of W.cells) {
    for (const s of c.seats || []) seat(s);
    colliders += c.colliders?.length || 0;
    const n = c.census; if (!n) continue;
    lights += n.lights; props += n.props;
    for (const k in n.items) { items += n.items[k]; tally(itemKinds, k, n.items[k]); }
  }
  for (const [id, k] of Object.entries(W.custom || {})) for (const s of k.seats?.(id) || []) seat(s);
  let fixed = 0;
  const reg = W.ctx?.interact;
  if (reg) {
    // everything registered outside rooms, including switches that are idle for now
    const inRoom = new Set(); if (W.R) for (const c of W.R.live) for (const it of c.res.rec.items) if (it.item) inRoom.add(it.item);
    for (const it of (reg.registry || reg).items?.values() || reg.all()) if (String(it.id).startsWith('interiors.') && !it.doorId && !inRoom.has(it)) fixed++;
  }
  else for (const m of W.well?.movers || []) for (const pose of m.f.poses) for (const d of pose.docks) if (d.mode !== 'p') fixed++;

  return {
    rooms: { planned: planned.length, merged, built: all.length, reachable: reached.length, named: named.length, namedReachable: named.filter((S) => walk.reached.has(S)).length, hero: rooms.filter((c) => c.def).length,
      unreachable: lost.map((S) => S.id + (passageOnly(S) ? ' (secret passage only)' : '')), namedUnreachable: lost.filter(isNamed).map((S) => S.id), byKind,
      passages: W.cells.filter((c) => c.S.kind === 'passage').length, stairwells: W.cells.filter((c) => c.core).length },
    stairs: { planned: stairs.length, built: built.length, walkable: stOk, flights: fl, flightsWalkable: flOk, moving: W.hub ? W.hub.ctl.size : 0, hidden: built.filter((s) => s.hidden).length, byType, failed: stBad },
    doors,
    seats: { total: seats, teacher, byKind: seatKinds },
    interactables: { total: items + fixed + doors.leaves, inRooms: items, byKind: itemKinds, fixtures: fixed, doors: doors.leaves },
    edges: { walked: walk.ok, failed: walk.fails.length, fails: walk.fails.slice(0, 40) },
    content: { lights, props, colliders, packs: W.packs.filter((p) => p.name && p.name !== 'base' && Object.keys(p).length > 1).map((p) => p.name) },
    errors: W.errors.slice(0, 20), ms: Math.round(performance.now() - t0),
  };
}

/** Compact, serialisable form of a walk result. */
export const brief = (r) => ({ ...r, at: r1(r.at), target: r1(r.target), t: r.t && Math.round(r.t) });
