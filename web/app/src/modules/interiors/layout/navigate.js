// In-room routing and rewriting of the shared nav graph.
import * as G from './poly.js';
import { blockDist, partOf } from './links.js';

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const CLEAR = 0.5;

/** Is the straight walk a->b inside S clear of walls and obstacles? */
export function clearLine(S, a, b, m = CLEAR, blocks = S.blocks) {
  const L = d2(a, b), n = Math.max(1, Math.ceil(L / 0.3));
  const simple = !S.clipped;
  if (simple && !blocks.length) return true;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const endK = Math.min(1, Math.min(t, 1 - t) * L / 0.8), mm = m * (0.5 + 0.5 * endK);
    if (!simple && S.dist(x, z) > -mm * 0.8) return false;
    for (const bl of blocks) { if (bl.soft) continue; if (blockDist(bl, x, z) < mm) { if (blockDist(bl, a[0], a[1]) < mm && t * L < 1.2) continue; if (blockDist(bl, b[0], b[1]) < mm && (1 - t) * L < 1.2) continue; return false; } }
  }
  return true;
}

function grid(S, blocks, key = '_grid') {
  if (S[key] && S[key].n === blocks.length) return S[key];
  const lb = S.localBounds(), ext = Math.max(lb[2] - lb[0], lb[3] - lb[1]);
  const cell = Math.max(0.35, ext / 160), nx = Math.ceil((lb[2] - lb[0]) / cell) + 1, nz = Math.ceil((lb[3] - lb[1]) / cell) + 1;
  const free = new Uint8Array(nx * nz);
  const bl = blocks.filter((b) => !b.soft).map((b) => ({ b, bb: b.r !== undefined ? [b.c[0] - b.r, b.c[1] - b.r, b.c[0] + b.r, b.c[1] + b.r] : G.bounds(b.poly) }));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [x, z] = S.F.w(lb[0] + i * cell, lb[1] + j * cell);
    if (S.dist(x, z) > -CLEAR * 0.9) continue;
    let ok = 1; for (const { b, bb } of bl) if (x > bb[0] - CLEAR && x < bb[2] + CLEAR && z > bb[1] - CLEAR && z < bb[3] + CLEAR && blockDist(b, x, z) < CLEAR) { ok = 0; break; }
    free[j * nx + i] = ok;
  }
  return (S[key] = { n: blocks.length, lb, cell, nx, nz, free });
}

/** Route inside S from a to b. Returns intermediate points (excluding a, b) or null. */
export function route(S, a, b, blocks = S.blocks, key) {
  if (clearLine(S, a, b, CLEAR, blocks)) return [];
  const g = grid(S, blocks, key), { nx, nz, cell, lb, free } = g;
  const toC = (p) => { const l = S.F.l(p[0], p[1]); return [Math.max(0, Math.min(nx - 1, Math.round((l[0] - lb[0]) / cell))), Math.max(0, Math.min(nz - 1, Math.round((l[1] - lb[1]) / cell)))]; };
  const toW = (k) => S.F.w(lb[0] + (k % nx) * cell, lb[1] + Math.floor(k / nx) * cell);
  const snap = (p) => { const [ci, cj] = toC(p); if (free[cj * nx + ci]) return cj * nx + ci; let best = -1, bd = 1e9; for (let r = 1; r < 12 && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = ci + i, y = cj + j; if (x < 0 || y < 0 || x >= nx || y >= nz || !free[y * nx + x]) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = y * nx + x; } } return best; };
  const s = snap(a), t = snap(b); if (s < 0 || t < 0) return null;
  const N = nx * nz, gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const tx = t % nx, tz = (t / nx) | 0, H = (k) => { const dx = Math.abs((k % nx) - tx), dz = Math.abs(((k / nx) | 0) - tz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const heap = [[H(s), s]]; gs[s] = 0;
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [, k] = pop(); if (k === t) break; if (closed[k]) continue; closed[k] = 1;
    const x = k % nx, z = (k / nx) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue;
      const q = Z * nx + X; if (!free[q] || closed[q]) continue;
      if (dx && dz && (!free[z * nx + X] || !free[Z * nx + x])) continue;
      const c = gs[k] + (dx && dz ? 1.414 : 1); if (c < gs[q]) { gs[q] = c; came[q] = k; push(c + H(q), q); }
    }
  }
  if (came[t] < 0 && s !== t) return null;
  const cells = []; for (let k = t; k >= 0; k = came[k]) { cells.push(toW(k)); if (k === s) break; } cells.reverse();
  // string pulling
  const out = []; let cur = a, i = 0;
  const pts = [...cells, b];
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    // gallop forward
    let step = 1, good = i; while (i + step < pts.length && clearLine(S, cur, pts[i + step], CLEAR * 0.9, blocks)) { good = i + step; step *= 2; }
    let lo = good, hi = Math.min(pts.length - 1, i + step);
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (clearLine(S, cur, pts[m], CLEAR * 0.9, blocks)) lo = m; else hi = m; }
    if (clearLine(S, cur, pts[hi], CLEAR * 0.9, blocks)) lo = hi;
    j = Math.max(lo, i === lo && d2(cur, pts[i]) < 1e-6 ? i + 1 : lo);
    if (j >= pts.length - 1) break;
    out.push(pts[j]); cur = pts[j]; i = j;
    if (out.length > 60) break;
  }
  return out;
}

export function freeSpot(S, p, m = 0.8) {
  let q = S.clampIn(p[0], p[1], m);
  const ok = (x, z) => S.dist(x, z) < -m * 0.7 && !S.blocks.some((b) => !b.soft && blockDist(b, x, z) < m);
  if (ok(q[0], q[1])) return q;
  for (let r = 0.5; r < 30; r += 0.5) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, x = q[0] + Math.cos(a) * r, z = q[1] + Math.sin(a) * r; if (ok(x, z)) return [x, z]; }
  return S.center2();
}

export function buildNavigation(L) {
  const nav = L.nav, plan = L.plan;
  const P3 = (p, y) => [p[0], y, p[1]];
  const nodeSpace = (L.nodeSpace = new Map());
  // ---- nodes
  const byRoom = new Map();
  for (const n of nav.nodes.values()) if (n.room) { if (!byRoom.has(n.room)) byRoom.set(n.room, []); byRoom.get(n.room).push(n); }
  // remove old intra-room edges of our rooms
  const isOurs = (id) => { const s = L.byId.get(id); return s && !s.external; };
  for (const e of [...nav.edges.values()]) {
    if (e.doorId || e.stairId || e.passageId) continue;
    const a = nav.getNode(e.a), b = nav.getNode(e.b);
    if (a.room && a.room === b.room && isOurs(a.room)) nav.removeEdge(e.id);
  }
  const orphans = [];
  for (const [rid, nodes] of byRoom) {
    const s0 = L.byId.get(rid); if (!s0) continue;
    if (s0.external) { for (const n of nodes) { s0.nodes.push(n.id); nodeSpace.set(n.id, s0); } continue; }
    for (const n of nodes) {
      let S = partOf(L, rid, n.pos);
      if (!S) { orphans.push(n); continue; }
      if (S.external) { orphans.push(n); continue; }
      let p = [n.pos[0], n.pos[2]];
      if (s0.dead || ((S.trimmed || S.clipped) && n.id === rid && S.dist(p[0], p[1]) > -1.5)) p = s0.dead ? freeSpot(S, p, 1) : S.center2();
      if (S.overrides?.node && n.id === rid) p = S.overrides.node;
      p = freeSpot(S, p, 0.9);
      n.pos = P3(p, S.y); S.nodes.push(n.id); nodeSpace.set(n.id, S);
    }
  }
  for (const S of L.spaces) {
    if (S.dead || S.external || S.kind === 'passage' || S.kind === 'core') continue;
    if (!S.nodes.length) { const p = freeSpot(S, S.center2(), 0.9), id = `int.${S.id}`; nav.addNode({ id, pos: P3(p, S.y), kind: 'corridor', room: S.room?.id || S.id, building: S.building, floor: S.floor }); S.nodes.push(id); nodeSpace.set(id, S); }
  }
  const npos = (id) => { const p = nav.getNode(id).pos; return [p[0], p[2]]; };
  const nearestNode = (S, p) => { let best = null, bd = Infinity; for (const id of S.nodes) { const d = d2(npos(id), p); if (d < bd) { bd = d; best = id; } } return best; };
  L.nearestNode = nearestNode;
  let pending = [];
  const leg = (S, a, b, side) => { // points strictly between a and b
    if (S.external || !S.F) return [];
    let r = route(S, a, b);
    if (!r) { L.note('route_fail', S.id); r = []; }
    S.paths.push([a, ...r, b]);
    pending.push({ S, a, b, n: r.length, side });
    return r;
  };
  const seal = (eid) => { const e = nav.getEdge(eid); if (e) { const rec = { eid, legs: pending, mid: (e.points || []).slice(pending.find((q) => q.side === 'a')?.n || 0, (e.points || []).length - (pending.find((q) => q.side === 'b')?.n || 0)) }; for (const q of pending) (q.S.legs ||= []).push(rec); } pending = []; };
  L.leg = leg;

  // ---- spanning tree inside each space
  const entries = new Map();
  const entry = (S, p) => { if (S?.kind !== 'corridor' || S.external || S.ext || !p) return; let l = entries.get(S); if (!l) entries.set(S, (l = [])); l.push(p); };
  for (const l of L.links) if (!l.off && l.pts?.length && !l.secret && !l.steps) { if (!l.well) entry(l.A, l.pts[0]); entry(l.B, l.pts[l.pts.length - 1]); }
  for (const st of L.stairs) if (!st.well && !st.hidden && !st.conditional) for (const f of st.flights) if (!f.foreign && f.path?.length) { const a = f.path[0], b = f.path[f.path.length - 1]; entry(f.A, [a[0], a[2]]); entry(f.B, [b[0], b[2]]); }
  for (const S of L.spaces) {
    if (S.dead || S.external || !S.nodes.length) continue;
    const tree = [];
    const done = [S.nodes[0]], rest = S.nodes.slice(1);
    while (rest.length) {
      let bi = 0, bj = 0, bd = Infinity;
      rest.forEach((r, i) => done.forEach((d, j) => { const k = d2(npos(r), npos(d)); if (k < bd) { bd = k; bi = i; bj = j; } }));
      const r = rest.splice(bi, 1)[0], d = done[bj]; done.push(r);
      tree.push([d, r]);
    }
    if (entries.has(S) && !L.opts.noJunctions) addJunctions(L, S, tree, entries.get(S), npos);
    for (const [d, r] of tree) { const e = nav.addEdge(d, r, { width: 2, points: leg(S, npos(d), npos(r), 'a').map((p) => P3(p, S.y)) }); if (e) seal(e.id); }
  }

  // ---- links
  const used = new Set();
  const oldEdge = (id) => { const e = nav.getEdge(id); return e ? { ...e } : null; };
  for (const l of L.links) {
    const eid = l.door ? 'door:' + l.door.id : 'int.' + l.id;
    const old = oldEdge(eid);
    if (l.foreign && l.A.external && (l.B.external || l.B.ext)) { used.add(eid); continue; }
    if (l.off) { if (old) { nav.setEdgeEnabled(eid, false, 'blocked'); nav.getEdge(eid).disabledBy = 'interiors'; used.add(eid); } continue; }
    used.add(eid);
    const p0 = l.pts[0], p1 = l.pts[l.pts.length - 1];
    const endNode = (S, p, side) => {
      if (S.ext) return old ? (old.a.startsWith('ext:') ? old.a : old.b) : S.id;
      if (l.well && S === l.A) return nav.accessNode(l.well.id, [p[0], l.y, p[1]]);
      if (S.external) return nav.accessNode(S.id, [p[0], S.y, p[1]]);
      return nearestNode(S, p);
    };
    const a = endNode(l.A, p0), b = endNode(l.B, p1);
    if (!a || !b) continue;
    const y = l.y ?? l.A.y;
    const yAt = (p) => (l.yAt ? l.yAt(p) : y);
    pending = [];
    let mid = [...(l.well ? [] : leg(l.A, npos(a), p0, 'a')).map((p) => P3(p, y)), ...l.pts.map((p) => P3(p, yAt(p)))];
    if (l.B.ext) { const q = l.pts[l.pts.length - 1]; mid[mid.length - 1] = [q[0], L.terrain ? Math.min(y, L.terrain.heightAt(q[0], q[1])) : y, q[1]]; }
    else mid.push(...leg(l.B, p1, npos(b), 'b').map((p) => P3(p, l.B.y)));
    const o = old ? { ...old } : { kind: l.kind === 'door' ? 'door' : 'walk', width: l.width };
    delete o.length; delete o.a; delete o.b;
    o.points = mid; o.id = eid; o.width = Math.min(o.width || 2, l.width); o.enabled = true; o.state = 'open';
    if (l.door) o.doorId = l.door.id;
    l.edge = eid; l.na = a; l.nb = b;
    nav.addEdge(a, b, o); seal(eid);
  }
  for (const d of plan.doors) { const eid = 'door:' + d.id; if (!used.has(eid) && nav.getEdge(eid)) { nav.setEdgeEnabled(eid, false, 'blocked'); nav.getEdge(eid).disabledBy = 'interiors'; L.note('edge_disabled', eid); } }

  // ---- stairs
  for (const st of L.stairs) {
    if (st.well) continue;
    const nF = st.plan.flights?.length || 0;
    for (let i = 0; i < nF; i++) if (!st.flights.some((f) => f.i === i)) { const e = nav.getEdge(`${st.id}.${i}`); if (e) { nav.setEdgeEnabled(e.id, false, 'blocked'); e.disabledBy = 'interiors'; } }
    for (const f of st.flights) {
      const old = oldEdge(f.id) || { kind: 'stairs', stairId: st.id, width: st.width, cost: 1.3 };
      const wire = (id, A, B, path, base) => {
        const p0 = [path[0][0], path[0][2]], p1 = [path[path.length - 1][0], path[path.length - 1][2]];
        const a = A.external ? nav.accessNode(A.id, path[0]) : nearestNode(A, p0), b = B.external ? nav.accessNode(B.id, path[path.length - 1]) : nearestNode(B, p1);
        pending = []; const pts = [...leg(A, npos(a), p0, 'a').map((p) => P3(p, A.y)), ...path, ...leg(B, npos(b), p1, 'b').map((p) => P3(p, B.y))];
        const o = { ...base, id, points: pts, enabled: true, state: 'open' }; delete o.length; delete o.a; delete o.b;
        nav.addEdge(a, b, o); seal(id); return [a, b];
      };
      if (f.foreign) {
        const mine = f.mineEnd === 'b' ? f.B : f.A, e = [f.entry[0], f.entry[2]], n = nearestNode(mine, e);
        pending = []; const tail = [f.gatePt, f.entry, ...leg(mine, e, npos(n), 'b').map((p) => P3(p, mine.y))];
        const o = { ...old, points: [...f.path, ...tail] }; delete o.length;
        nav.addEdge(old.a, n, o); seal(f.id); f.edge = f.id; continue;
      }
      [f.na, f.nb] = wire(f.id, f.A, f.B, f.path, old); f.edge = f.id;
      if (f.alt) {
        const aid = f.id + '.alt', ao = oldEdge(aid) || { ...old, condition: undefined, enabled: true };
        // alt.path runs from lo (or from f.A for stacked) to alt
        let path = f.alt.path;
        wire(aid, f.A, f.alt.S, path, ao); f.alt.edge = aid;
        if (!old.condition) nav.setEdgeEnabled(aid, false, 'closed');
      } else if (nav.getEdge(f.id + '.alt')) { nav.setEdgeEnabled(f.id + '.alt', false, 'blocked'); }
    }
  }
  // nodes of dropped rooms: attach to the nearest live node so lookups stay valid
  for (const n of orphans) {
    let best = null, bd = Infinity;
    for (const [id, S] of nodeSpace) { if (S.external) continue; const p = nav.getNode(id).pos, d = Math.hypot(p[0] - n.pos[0], (p[1] - n.pos[1]) * 3, p[2] - n.pos[2]); if (d < bd) { bd = d; best = id; } }
    if (best) { n.pos = nav.getNode(best).pos.slice(); nav.addEdge(n.id, best, { kind: 'walk' }); n.merged = best; }
  }
  // keep accessNode() aware of moved nodes
  bindNavigation(L);
}

/** Re-attach the runtime hooks of buildNavigation (also used when restoring a cached layout). */
export function bindNavigation(L) {
  const nav = L.nav;
  const npos = (id) => { const p = nav.getNode(id).pos; return [p[0], p[2]]; };
  const nearestNode = (L.nearestNode ||= (S, p) => { let best = null, bd = Infinity; for (const id of S.nodes) { const d = d2(npos(id), p); if (d < bd) { bd = d; best = id; } } return best; });
  const orig = nav.accessNode;
  nav.accessNode = (rid, p) => { const S = L.byId.get(rid); if (S && !S.external) { const T = partOf(L, rid, p); if (T && T.nodes.length) return nearestNode(T, [p[0], p[2]]); } return orig(rid, p); };
}

/**
 * Give each doorway along a corridor its own junction on the corridor's spine, so that walkers
 * turn straight in instead of overshooting to the nearest node and doubling back.
 */
function addJunctions(L, S, tree, pts, npos) {
  if (S.shape !== 'rect' || S.clipped) return;
  const r = S.inner, w = r[2] - r[0], d = r[3] - r[1];
  if (Math.max(w, d) < 10 || Math.max(w, d) < Math.min(w, d) * 1.8) return;
  const ax = w >= d ? 0 : 1, o = 1 - ax, lo = r[ax] + 1.2, hi = r[ax + 2] - 1.2;
  const loc = (p) => S.F.l(p[0], p[1]), wld = (u, v) => (ax ? S.F.w(v, u) : S.F.w(u, v));
  const ref = L.nav.getNode(S.nodes[0]);
  let k = 0;
  const make = (p) => { const id = `${S.id}#j${k++}`; L.nav.addNode({ id, pos: [p[0], S.y, p[1]], kind: ref.kind || 'corridor', room: ref.room || S.room?.id || S.id, building: S.building, floor: S.floor }); S.nodes.push(id); L.nodeSpace.set(id, S); L.note('junctions'); return id; };
  const free = (p) => S.dist(p[0], p[1]) < -0.8 && !S.blocks.some((b) => !b.soft && blockDist(b, p[0], p[1]) < 0.8);
  const list = pts.map((p) => ({ p, l: loc(p) })).sort((a, b) => a.l[ax] - b.l[ax]);
  for (const { p, l } of list) {
    const u = Math.max(lo, Math.min(hi, l[ax]));
    let best = null;
    for (let i = 0; i < tree.length; i++) {
      const a = loc(npos(tree[i][0])), b = loc(npos(tree[i][1])), du = b[ax] - a[ax];
      if (Math.abs(du) < 0.5) continue;
      const t = (u - a[ax]) / du; if (t < 0 || t > 1) continue;
      const v = a[o] + (b[o] - a[o]) * t, gap = Math.abs(v - l[o]);
      if (!best || gap < best.gap) best = { i, v, gap };
    }
    let q, join;
    if (best) { q = wld(u, best.v); join = (id) => { const [a, b] = tree[best.i]; tree[best.i] = [a, id]; tree.push([id, b]); }; }
    else { // beyond the ends of the spine: extend it
      let end = null, ed = Infinity;
      for (const id of S.nodes) { const n = loc(npos(id)), g = Math.abs(n[ax] - u); if (g < ed) { ed = g; end = id; } }
      q = wld(u, loc(npos(end))[o]); join = (id) => tree.push([end, id]);
    }
    if (S.nodes.some((id) => d2(npos(id), q) < 2.2)) continue;
    if (!free(q) || !clearLine(S, q, p)) continue;
    join(make(q));
  }
}

/** Re-plan every nav leg inside S around extra obstacles. nodePos: optional map nodeId -> [x,z]. Returns list of failed legs (and changes nothing on failure unless force). */
export function reroute(L, S, extra, nodePos = {}, force = false) {
  const nav = L.nav, blocks = [...S.blocks, ...extra];
  S._grid2 = null;
  const plan = [], failed = [];
  for (const rec of S.legs || []) {
    const e = nav.getEdge(rec.eid); if (!e) continue;
    for (const q of rec.legs) {
      if (q.S !== S) continue;
      const isTree = !rec.mid.length && rec.legs.length === 1;
      const a = q.side === 'a' ? nodePos[e.a] || q.a : q.a, b = q.side === 'b' || isTree ? nodePos[e.b] || q.b : q.b;
      const r = route(S, a, b, blocks, '_grid2');
      if (!r) failed.push({ a, b, eid: rec.eid });
      plan.push({ rec, q, e, a, b, r: r || [] });
    }
  }
  if (failed.length && !force) return failed;
  S.paths = [];
  for (const { rec, q, e, a, b, r } of plan) {
    q.a = a; q.b = b; q.pts = r.map((p) => [p[0], S.y, p[1]]);
    S.paths.push([a, ...r, b]);
  }
  for (const [id, p] of Object.entries(nodePos)) { const n = nav.getNode(id); if (n) n.pos = [p[0], S.y, p[1]]; }
  const done = new Set();
  for (const { rec, e } of plan) {
    if (done.has(rec)) continue; done.add(rec);
    const pts = (side) => { const q = rec.legs.find((k) => k.side === side); if (!q) return []; if (!q.pts) q.pts = side === 'a' ? (e.points || []).slice(0, q.n) : q.n ? (e.points || []).slice(-q.n) : []; return q.pts; };
    const { id, length, a, b, ...rest } = e;
    nav.addEdge(a, b, { ...rest, id, points: [...pts('a'), ...rec.mid, ...pts('b')] });
  }
  S.blocks = blocks; S._grid = null; S._grid2 = null;
  return failed;
}
