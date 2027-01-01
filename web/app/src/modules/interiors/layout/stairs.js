// Placement of every staircase outside the great well.
import * as G from './poly.js';
import { Space } from './space.js';
import { stairOwner } from '../../../world/ownership.js';
import { partOf, addPortal, carve, evalPath, flushDirty, blockDist, invalidate, relink } from './links.js';

const TAU = Math.PI * 2;
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const add2 = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
const xz = (p) => [p[0], p[2]];

function regStair(L, s, o = {}) {
  const st = { id: s.id, key: s.key, plan: s, name: s.name, kind: s.kind, width: s.width, flights: [], hidden: !!s.hidden, trick: s.trick, conditional: s.conditional, secret: s.secret, moving: !!s.moving, alternates: s.alternates || [], ...o };
  L.stairs.push(st); (L.stairById ||= new Map()).set(s.id, st); return st;
}
function regFlight(L, st, i, A, B, o) {
  const f = { id: `${st.id}.${i}`, i, stair: st, A, B, ...o };
  if (f.path && !f.len) { f.len = 0; for (let k = 1; k < f.path.length; k++) f.len += Math.hypot(f.path[k][0] - f.path[k - 1][0], f.path[k][1] - f.path[k - 1][1], f.path[k][2] - f.path[k - 1][2]); }
  st.flights.push(f); (A.stairLinks ||= []).push(f); (B.stairLinks ||= []).push(f);
  return f;
}

// ------------------------------------------------------------------ helix geometry
/** Height of a helix flight surface. Flight: {c, r0, r1, y0, y1, a0, sweep (signed radians), land0, land1 (flat fractions)} */
export function helixY(h, t) { const u = Math.max(0, Math.min(1, (t - h.f0) / (1 - h.f0 - h.f1))); return h.y0 + (h.y1 - h.y0) * u; }
export function helixAt(h, x, z, maxY) {
  const dx = x - h.c[0], dz = z - h.c[1], r = Math.hypot(dx, dz);
  if (r > h.r1 + 0.05 || r < h.r0 - 0.3) return -Infinity;
  const dir = Math.sign(h.sweep), sw = Math.abs(h.sweep);
  let a = ((Math.atan2(dz, dx) - h.a0) * dir) % TAU; if (a < 0) a += TAU;
  let best = -Infinity;
  for (let k = a; k <= sw + 1e-6; k += TAU) { const y = helixY(h, k / sw); if (y <= maxY && y > best) best = y; }
  return best;
}
const hpt = (h, t, r = (h.r0 + h.r1) / 2) => { const a = h.a0 + h.sweep * t; return [h.c[0] + Math.cos(a) * r, helixY(h, t), h.c[1] + Math.sin(a) * r]; };

function makeHelix(c, r0, r1, y0, y1, a0, a1, dir, o = {}) {
  const rise = y1 - y0, rm = (r0 + r1) / 2;
  const slope = o.slope || 0.62;
  let base = (((a1 - a0) * dir) % TAU + TAU) % TAU;
  const land = o.land ?? 0.9; // metres of flat at each end
  const need = rise / slope + land * 2;
  let turns = Math.max(0, Math.round((need / rm - base) / TAU));
  let sw = base + turns * TAU;
  while ((sw * rm - land * 2) * 0.95 < rise) sw += TAU;
  while (sw > TAU * 1.5 && ((sw - TAU) * rm - land * 2) * 0.8 > rise && o.tight) sw -= TAU;
  const len = sw * rm;
  const h = { c, r0, r1, y0, y1, a0, sweep: sw * dir, f0: Math.min(0.2, land / len), f1: Math.min(0.2, land / len) };
  const n = Math.max(8, Math.ceil(sw / (Math.PI / 6)));
  h.path = []; for (let i = 0; i <= n; i++) h.path.push(hpt(h, i / n));
  for (const t of [h.f0, 1 - h.f1]) { const k = Math.ceil(t * n); }
  h.steps = Math.round(rise / 0.19);
  return h;
}
function helixPath(h) {
  const sw = Math.abs(h.sweep), ts = [0, h.f0];
  const n = Math.max(4, Math.ceil((sw * (1 - h.f0 - h.f1)) / (Math.PI / 5)));
  for (let i = 1; i < n; i++) ts.push(h.f0 + ((1 - h.f0 - h.f1) * i) / n);
  ts.push(1 - h.f1, 1);
  return ts.map((t) => hpt(h, t, h.r0 + (h.r1 - h.r0) * 0.55));
}

// ------------------------------------------------------------------ main
export function solveStairs(L, phase) {
  if (phase === 'pre') return towerStairs(L);
  const rest = L.plan.stairs.filter((s) => !L.stairById.has(s.id));
  // specials first, then ordinary range stairs, attics last
  const rank = (s) => (s.key ? (['kitchen_stair', 'dungeon_stair', 'deep_stair', 'sunken_stair'].includes(s.key) ? 0 : 1) : s.b.endsWith('attic') ? 3 : 2);
  rest.sort((a, b) => rank(a) - rank(b) || a.index - b.index);
  for (const s of rest) {
    const st = regStair(L, s);
    s.flights.forEach((f, i) => placeFlight(L, st, f, i));
    if (!st.flights.length) { st.failed = true; L.note('STAIR_FAILED', s.id, s.key || ''); }
  }
  L.fixStair = (s, seen) => {
    const c = s.center2();
    const cands = L.spaces.filter((o) => !o.dead && seen.has(o) && o.circ && !o.external && o.kind !== 'passage' && Math.abs(o.y - s.y) > 2 && Math.abs(o.y - s.y) < 20 && o.dist(c[0], c[1]) < 30)
      .map((o) => [o, Math.max(0, o.dist(c[0], c[1])) + Math.abs(o.y - s.y)]).sort((a, b) => a[1] - b[1]);
    for (const [o] of cands.slice(0, 3)) {
      const st = regStair(L, { id: `fixstair_${++L.seq}`, kind: 'spiral', width: 1.4, name: 'Back stair', flights: [] }, { extra: true });
      const q = o.clampIn(c[0], c[1], 1);
      placeFlight(L, st, { a: o.id, b: s.id, from: [q[0], o.y, q[1]], to: [c[0], s.y, c[1]] }, 0, { A: o, B: s, force: true });
      if (st.flights.length) { L.note('fix_stair', s.id); return st; }
      L.stairs.pop(); L.stairById.delete(st.id);
    }
    return null;
  };
}

// ------------------------------------------------------------------ towers
function towerStairs(L) {
  const { plan } = L;
  const byTower = new Map();
  for (const s of plan.stairs) {
    if (s.inWell) { const st = regStair(L, s, { well: true }); const W = L.get('stair_well'); st.flights.push({ id: s.id + '.0', i: 0, stair: st, A: W, B: W, well: true, len: 20 }); continue; }
    if (stairOwner(s) !== 'core') {
      const st = regStair(L, s, { foreign: true }), A = L.get(s.a), B = L.get(s.b);
      const f = regFlight(L, st, 0, A, B, { foreign: true, path: [s.from, s.to] });
      // opening in our wall where the foreign stair arrives, plus a threshold floor
      const mine = A.external ? B : A, end = xz(mine === B ? s.to : s.from), other = mine === B ? A : B;
      const ne = mine.nearestEdge(end[0], end[1]), far = other.nearestEdge(end[0], end[1]);
      const l = { id: s.id + '.gate', A: other, B: mine, kind: 'arch', width: s.width, height: 4.6, portals: [], tunnels: [], foreign: true, pts: [] };
      const P = addPortal(mine, l, ne.p, { other, width: s.width, height: Math.min(4.8, mine.h - 0.3), depth: d2(ne.p, far.p) });
      P.foreign = true; f.gate = l; f.bridgeFloor = { pts: [far.p, P.p], width: s.width, y: mine.y };
      f.mineEnd = mine === B ? 'b' : 'a'; f.entry = [P.inner[0], mine.y, P.inner[1]]; f.gatePt = [P.p[0], mine.y, P.p[1]];
      continue;
    }
    const b = plan.building(s.building);
    if (b?.kind === 'tower' && ['spiral', 'escalator', 'ladder'].includes(s.kind) && Math.hypot(s.from[0] - s.to[0], s.from[2] - s.to[2]) < 0.1) {
      const k = s.building;
      if (!byTower.has(k)) byTower.set(k, []); byTower.get(k).push(s);
    }
  }
  for (const [k, list] of byTower) {
    const s0 = list[0], b = plan.building(s0.building);
    const rooms = L.spaces.filter((s) => s.building === b.id && !s.dead);
    const minR = Math.min(...rooms.filter((r) => !r.outdoor).map((r) => (r.shape === 'round' ? r.r * (r.facets ? Math.cos(Math.PI / r.facets) : 1) : Math.min(r.hx, r.hz))));
    const touchesHalls = list.some((s) => s.stops.some((id) => L.get(id)?.external));
    let R = Math.max(1.55, Math.min(2.1, minR * 0.3)), r0 = 0.3;
    if (b.id === 'headmaster_tower') R = 2.3;
    const p0 = xz(s0.from), u = norm2(p0[0] - b.center[0], p0[1] - b.center[1]);
    let c;
    const ref = rooms.find((r) => !r.outdoor);
    if (ref.shape === 'round') { const dist = Math.min(d2(p0, b.center), minR - R - 0.15); c = add2(b.center, u, Math.max(0, dist)); }
    else { const l = ref.F.l(p0[0], p0[1]); const mx = ref.hx - R - 0.15, mz = ref.hz - R - 0.15; c = ref.F.w(Math.max(-mx, Math.min(mx, l[0])), Math.max(-mz, Math.min(mz, l[1]))); }
    if (false) { // keep clear of the main column
      const main = L.cores.find((q) => q.building === b.id);
      if (main && d2(main.c, c) < main.R + R + 1) { const a = Math.atan2(main.c[1] - b.center[1], main.c[0] - b.center[0]) - 0.75; c = [b.center[0] + Math.cos(a) * (minR - R - 0.3), b.center[1] + Math.sin(a) * (minR - R - 0.3)]; }
    }
    const inward = Math.atan2(b.center[1] - c[1], b.center[0] - c[0]);
    const core = { type: 'helix', id: 'core_' + k, building: b.id, c, R, r0, flights: [], stops: [], enclosed: false, touchesHalls, style: 'stone' };
    L.cores.push(core);
    const all = [];
    for (const s of list) { const st = regStair(L, s, { core }); s.flights.forEach((f, i) => all.push({ st, f, i })); }
    all.sort((a, b2) => a.f.from[1] - b2.f.from[1]);
    core.y0 = all[0].f.from[1]; core.y1 = all[all.length - 1].f.to[1];
    const hole = G.circlePoly(c[0], c[1], R + 0.05, 16);
    for (const { st, f, i } of all) {
      const A = L.get(f.a), B = L.get(f.b); if (!A || !B) continue;
      // arrive and leave on the side facing the room centre; consecutive flights share the landing angle
      const land = 1.1, rm = (r0 + R) / 2, half = land / rm / 2 + 0.25;
      const aIn = inward + half * 0.0, aOut = inward;
      const h = makeHelix(c, r0, R, f.from[1], f.to[1], aIn + 0.0, aOut, 1, { slope: 0.6, land: 1.0 });
      // full turns: start and end at the same angle. Shift so the shared landing straddles `inward`.
      const off = (h.f0 * h.sweep) ;
      h.a0 = inward - off * 0.0;
      const hp = helixPath(h);
      const entry = (S, y) => { const q = [c[0] + Math.cos(inward) * (R + 0.7), c[1] + Math.sin(inward) * (R + 0.7)]; const e = S.external ? q : S.clampIn(q[0], q[1], 0.5); return [e[0], y, e[1]]; };
      const ea = entry(A, f.from[1]), eb = entry(B, f.to[1]);
      const fl = regFlight(L, st, i, A, B, { type: 'helix', helix: h, core, path: [ea, ...hp, eb], escalator: st.kind === 'escalator' });
      h.flight = fl; core.flights.push(h);
      for (const [S, up] of [[A, true], [B, false]]) {
        if (!S.blocks.some((q) => q.core === core)) S.blocks.push({ c, r: R + 0.15, hard: true, core, entry: [ea[0], ea[2]] });
        (S.stairMouths ||= []).push({ p: [ea[0], ea[2]], core, up, flight: fl });
      }
      if (!B.external) B.holes.push(hole);
      if (!A.external) A.ceilHoles.push(hole);
      if (!core.stops.some((q) => q.S === A)) core.stops.push({ S: A, y: A.y, a: inward });
      if (!core.stops.some((q) => q.S === B)) core.stops.push({ S: B, y: B.y, a: inward });
    }
    core.angle = inward;
  }
}

// ------------------------------------------------------------------ generic placement
function carveCost(L, poly, y0, y1, allow = []) {
  let cost = 0; const bb = G.bounds(poly), A = G.area(poly);
  for (const s of L.index.query(bb, y0 + 0.3, y1 - 0.3)) {
    let ov = 0; for (const p of s.pieces) { const I = G.intersect(p, poly); if (I) ov += G.area(I); }
    if (ov < 0.05) continue;
    if (allow.includes(s)) { cost += ov * 0.5; for (const b of s.blocks) if (b.hard && (b.r !== undefined ? G.sdf(poly, b.c[0], b.c[1]) < b.r + 0.8 : G.intersect(b.poly, poly))) return Infinity; continue; }
    if (s.external || s.kind === 'core') return Infinity;
    if (s.kind === 'passage') return Infinity;
    if (s.hero) return Infinity;
    if (s.circ) { if (ov > 1) return Infinity; cost += 60; }
    else if (s.named) cost += 150 + ov * 10;
    else { cost += ov * 1.0 + 4; if (s.area - ov < 20) cost += 10; }
    for (const P of s.portals) if (G.sdf(poly, P.p[0], P.p[1]) < 1.5) cost += P.link.door && !P.link.auto && P.link.kind === 'door' ? 6 : 25;
    for (const w of s.windows) if (w.see && G.sdf(poly, w.p[0], w.p[1]) < 1) cost += 5;
  }
  for (const c of L.cores) if (c.y1 > y0 - 0.5 && c.y0 < y1 + 3 && c.poly && G.overlapB(c.bb, bb, 0.3) && G.intersect(G.expand(c.poly, 0.3), poly)) return Infinity;
  return cost;
}
function outsideFrac(L, poly, y) {
  if (y < L.plan.G - 2) return 0;
  let out = 0; const solids = (L._solids ||= L.plan.buildings.filter((b) => b.tier !== 'minor'));
  for (const p of [...poly, G.centroid(poly)]) if (!solids.some((b) => y > b.foundationY && y < b.apexY - 1 && Math.abs(p[0] - b.center[0]) < 70 && Math.abs(p[1] - b.center[1]) < 70 && L.plan.geom.shapeSDF(b, p[0], p[1]) < -0.3)) out++;
  return out / (poly.length + 1);
}

// Stairs whose natural site pokes out through a facade or a neighbour's roof are re-sited strictly indoors.
// (Listed by id so that every other staircase keeps its place.)
const REHOUSE = new Set(['stair_086', 'stair_087', 'stair_123', 'stair_126', 'stair_130', 'stair_138']);
/** Fraction of a footprint lying outside every building's walled volume at height y. */
export function exposedFrac(L, poly, y) {
  if (y < L.plan.G - 2) return 0;
  const solids = (L._solids ||= L.plan.buildings.filter((b) => b.tier !== 'minor'));
  let out = 0, n = 0;
  const test = (x, z) => { n++; if (!solids.some((b) => y > b.foundationY && y < b.topY + 0.5 && Math.abs(x - b.center[0]) < 70 && Math.abs(z - b.center[1]) < 70 && L.plan.geom.shapeSDF(b, x, z) < -0.2)) out++; };
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; test(a[0], a[1]); if (poly.length < 8) test((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  const c = G.centroid(poly); test(c[0], c[1]);
  return out / n;
}
const housed = (L, poly, y0, y1) => exposedFrac(L, poly, Math.max(y0 + 1, L.plan.G + 1)) === 0 && exposedFrac(L, poly, y1) === 0;
const touchesNamed = (L, poly, y0, y1, skip = []) => L.index.query(G.bounds(poly), y0 + 0.3, y1 - 0.3).some((s) => (s.named || s.hero) && !skip.includes(s) && s.pieces.some((p) => G.intersect(p, poly)));

function placeFlight(L, st, f, i, o = {}) {
  let A = o.A || partOf(L, f.a, f.from), B = o.B || partOf(L, f.b, f.to);
  if (!A || !B) return null;
  const up = f.to[1] >= f.from[1];
  const lo = up ? A : B, hi = up ? B : A, plo = xz(up ? f.from : f.to), phi = xz(up ? f.to : f.from);
  const rise = hi.y - lo.y;
  const special = SPECIAL[st.key];
  let res = special ? special(L, st, lo, hi, plo, phi) : null;
  if (!res && REHOUSE.has(st.id)) res = rehouse(L, st, lo, hi, plo, phi);
  if (!res) {
    const cands = [];
    const sameStack = lo.building === hi.building && Math.abs(rise - 6) < 0.5;
    if (sameStack && !st.hidden && !o.force) {
      if (lo.kind === 'corridor' && hi.kind === 'corridor' && hi.kind !== 'attic') doglegCands(L, st, lo, hi, plo, cands);
      if (hi.kind === 'attic' || Math.min(lo.hx, lo.hz) > 3) inlineCands(L, st, lo, hi, plo, phi, cands);
    }
    cands.sort((a, b) => a.cost - b.cost);
    if (!cands.length || cands[0].cost > 120) shaftCands(L, st, lo, hi, plo, phi, cands, o);
    if (!cands.length) shaftCands(L, st, lo, hi, plo, phi, cands, { ...o, force: true, loose: true });
    cands.sort((a, b) => a.cost - b.cost);
    for (const c of cands.slice(0, 4)) { if (!isFinite(c.cost)) break; res = c.build(); if (res) break; }
  }
  if (!res) return null;
  const path = up ? res.path : res.path.slice().reverse();
  const fl = regFlight(L, st, i, A, B, { ...res, path, upPath: res.path, lo, hi });
  if (res.core) { res.core.flight ||= fl; (res.core.list ||= []).push(fl); }
  // alternate destination (conditional / swivel)
  if (st.alternates.length && !st.well) {
    const alt = L.get(st.alternates[0]);
    if (alt && res.addAlt) fl.alt = res.addAlt(alt, fl);
  }
  return fl;
}

function mouth(S, p, core, up, extra = {}) { (S.stairMouths ||= []).push({ p, core, up, ...extra }); }

/** Cut a footprint out of every space it crosses. */
function excavate(L, poly, y0, y1, keep = []) {
  for (const s of L.index.query(G.bounds(poly), y0 + 0.3, y1 - 0.3)) {
    if (keep.includes(s) || s.external || s.kind === 'core' || s.kind === 'passage') continue;
    if (s.cut(G.expand(poly, 0.3)) > 0) {
      // invalidate portals of s that fell inside
      for (const P of s.portals.slice()) if (G.sdf(poly, P.p[0], P.p[1]) < 0.8 || G.sdf(poly, P.inner[0], P.inner[1]) < 0.3) relocate(L, P);
      (s.cutBy ||= []).push(keep[0] || s); (L.dirty ||= new Set()).add(s);
    }
  }
  flushDirty(L);
}
const relocate = (L, P) => invalidate(L, P.link);

function coreSpace(L, id, like, o) {
  const S = new Space({ id, kind: 'core', shape: 'rect', building: like.building, bld: like.bld, floor: like.floor, lightGroup: like.lightGroup, underground: like.underground, prio: 95, name: 'Staircase', ...o });
  L.add(S); return S;
}

// ---- dog-leg stair hall opening off a corridor wall
function doglegCands(L, st, lo, hi, hint, out) {
  if (lo.shape !== 'rect' || hi.shape !== 'rect') return;
  const w = st.kind === 'narrow' ? 1.5 : st.kind === 'wooden' ? 1.7 : 1.9, div = 0.3, W = w * 2 + div;
  const rise = hi.y - lo.y, run = (rise / 2) / 0.62, landD = w + 0.1, entry = 0.6, D = entry + run + landD;
  const alongX = lo.hx >= lo.hz, half = alongX ? lo.hx : lo.hz, dep = alongX ? lo.hz : lo.hx;
  const hl = lo.F.l(hint[0], hint[1]), hu = alongX ? hl[0] : hl[1];
  const reuse = L.cores.filter((c) => c.type === 'dogleg' && c.building === lo.building);
  const us = [];
  for (let u = -half + W / 2 + 0.5; u <= half - W / 2 - 0.5; u += 1.5) us.push(u);
  for (const c of reuse) { const l = lo.F.l(c.mouth[0], c.mouth[1]); us.push(alongX ? l[0] : l[1]); }
  for (const side of [-1, 1]) for (const u of us) {
    const lp = alongX ? [u, side * dep] : [side * dep, u], ld = alongX ? [0, side] : [side, 0];
    const m = lo.F.w(...lp), dir = lo.F.wd(...ld);
    const ne = lo.nearestEdge(m[0], m[1]); if (ne.d > 0.6) continue;
    const mm = ne.p;
    const back = add2(mm, dir, -1.0);
    if (!hi.has(back[0], back[1]) || hi.dist(mm[0], mm[1]) > 0.8) continue;
    const F = G.makeFrame(mm[0], mm[1], Math.atan2(dir[0], dir[1])); // local +z goes into the hall
    const poly = G.rectPoly(F, -W / 2, 0, W / 2, D);
    // approach must be clear in both corridors
    let bad = false;
    for (const S of [lo, hi]) {
      for (const sx of [-1, 1]) { const q = F.w(sx * (W / 2 - 0.2), -0.8); if (!S.has(q[0], q[1])) bad = true; }
      for (const P of S.portals) if (d2(P.p, mm) < P.width / 2 + W / 2 + 0.4 && !(P.link.kind === 'door' && !P.link.auto && !(P.other?.named))) bad = true;
      for (const b of S.blocks) if (b.hard && blockDist(b, back[0], back[1]) < W / 2 + 0.5) bad = true;
    }
    if (bad) continue;
    let cost = Math.abs(u - hu) * 0.6;
    const stack = reuse.find((c) => d2(c.mouth, mm) < 0.1);
    if (stack) { if (Math.abs(stack.w - w) > 0.01) continue; cost -= 15; }
    const of = outsideFrac(L, poly, lo.y + 2); if (of > 0) continue;
    if (L.strict && (!housed(L, G.expand(poly, 0.4), lo.y, hi.y + 4.6) || touchesNamed(L, G.expand(poly, 0.4), lo.y, hi.y + 4.6))) continue;
    // temporarily ignore stacked cores in the same column
    const saved = L.cores; if (stack) L.cores = L.cores.filter((c) => !(c.type === 'dogleg' && d2(c.mouth, mm) < 0.1 && (c.y1 <= lo.y + 0.1 || c.y0 >= hi.y - 0.1)));
    cost += carveCost(L, G.expand(G.rectPoly(F, -W / 2, 0.4, W / 2, D), 0.3), lo.y, hi.y + 4.6, []);
    L.cores = saved;
    if (!isFinite(cost)) continue;
    out.push({ cost, build: () => buildDogleg(L, st, lo, hi, F, { w, div, W, D, run, landD, entry, rise, poly, mm, dir }) });
  }
}
function buildDogleg(L, st, lo, hi, F, g) {
  const { w, div, W, D, run, landD, entry, rise, poly, mm, dir } = g;
  const H = Math.min(hi.h, 4.6);
  excavate(L, G.rectPoly(F, -W / 2, 0.05, W / 2, D), lo.y, hi.y + H, [lo, hi]);
  const c = F.w(0, D / 2);
  const S = coreSpace(L, `${st.id}.hall${L.seq++}`, lo, { cx: c[0], cz: c[1], yaw: F.yaw, hx: W / 2, hz: D / 2, y: lo.y, h: rise + H });
  const x1 = -(w + div) / 2, x2 = -x1, z0 = entry, z1 = entry + run, zm = z1 + landD / 2, ym = lo.y + rise / 2;
  const P = (x, y, z) => { const q = F.w(x, z); return [q[0], y, q[1]]; };
  const core = { type: 'dogleg', id: S.id, space: S, building: lo.building, F, ...g, mouth: mm, y0: lo.y, y1: hi.y, bb: G.bounds(poly), style: st.kind, lo, hi, H,
    runs: [{ a: P(x1, lo.y, z0), b: P(x1, ym, z1), w }, { a: P(x2, ym, z1), b: P(x2, hi.y, z0), w }],
    lands: [{ poly: G.rectPoly(F, -W / 2, z1, W / 2, D), y: ym, F, r: [-W / 2, z1, W / 2, D] }, { poly: G.rectPoly(F, -W / 2, -0.1, W / 2, z0), y: lo.y, F, r: [-W / 2, -0.1, W / 2, z0] }, { poly: G.rectPoly(F, div / 2 - 0.15, -0.1, W / 2, z0), y: hi.y, F, r: [0, -0.1, W / 2, z0] }] };
  S.core = core; L.cores.push(core);
  const l = { id: S.id + '.gate', A: lo, B: S, kind: 'arch', width: W, height: 3.6, portals: [], tunnels: [], pts: [], gate: true };
  const pa = addPortal(lo, l, mm, { other: S, width: W - 0.1, height: Math.min(3.8, lo.h - 0.4), free: true, exact: true, n: [-dir[0], -dir[1]] });
  const pb = addPortal(hi, l, mm, { other: S, width: W - 0.1, height: Math.min(3.8, H - 0.3), free: true, exact: true, n: [-dir[0], -dir[1]] });
  pa.gate = pb.gate = true; pa.lead = pb.lead = true; core.gates = [pa, pb];
  const ea = F.w(x1, -1.0), eb = F.w(x2, -1.0);
  mouth(lo, ea, core, true); mouth(hi, eb, core, false);
  relink(L);
  return { type: 'dogleg', core, path: [P(x1, lo.y, -1.0), P(x1, lo.y, z0), P(x1, ym, z1), P(x1, ym, zm), P(x2, ym, zm), P(x2, ym, z1), P(x2, hi.y, z0), P(x2, hi.y, -1.0)] };
}

// ---- straight flight inside the lower space, arriving through a hole in the upper floor
function inlineCands(L, st, lo, hi, plo, phi, out) {
  if (lo.shape !== 'rect') return;
  const attic = hi.kind === 'attic';
  const w = attic ? 1.3 : st.kind === 'narrow' ? 1.4 : 1.7, rise = hi.y - lo.y, run = rise / (attic ? 0.8 : 0.68);
  const r = lo.inner, alongX = r[2] - r[0] >= r[3] - r[1];
  const [u0, u1, v0, v1] = alongX ? [r[0], r[2], r[1], r[3]] : [r[1], r[3], r[0], r[2]];
  const W2 = (u, v) => (alongX ? lo.F.w(u, v) : lo.F.w(v, u));
  const hl = lo.F.l(...(attic ? phi : plo)), hu = alongX ? hl[0] : hl[1];
  const narrowCorr = v1 - v0 < 6;
  const vs = [];
  if (attic) { // must sit under the attic footprint
    for (let v = v0 + w / 2 + 0.1; v <= v1 - w / 2 - 0.1 + 1e-6; v += 0.4) vs.push(v);
  } else vs.push(v0 + w / 2 + 0.05, v1 - w / 2 - 0.05);
  // head opening: where headroom under the slab runs out
  const openFrom = Math.max(0, 1 - (hi.y - lo.y - (lo.h - 2.3)) / rise) ; // fraction along run
  const tOpen = Math.max(0, Math.min(0.8, (lo.h - 2.4) / rise));
  for (const v of vs) for (const sgn of [1, -1]) for (let u = u0 + 1.6; u <= u1 - 1.6; u += 2) {
    const ua = u, ub = u + sgn * run; if (ub < u0 + 1.6 || ub > u1 - 1.6) continue;
    const a = W2(ua, v), b = W2(ub, v), ea = W2(ua - sgn * 1.0, v), eb = W2(ub + sgn * 1.0, v);
    const poly = G.segPoly(a, b, w / 2);
    const holeP = G.segPoly(W2(ua + sgn * run * tOpen, v), b, w / 2 + 0.05);
    if (!holeP.every((q) => hi.dist(q[0], q[1]) < -0.15) || hi.dist(eb[0], eb[1]) > -0.6 || lo.dist(ea[0], ea[1]) > -0.5) continue;
    if (!poly.every((q) => lo.dist(q[0], q[1]) < 0.05)) continue;
    let cost = Math.abs((ua + ub) / 2 - hu) * 0.5 + (narrowCorr ? 25 : 5) + (attic ? 0 : 10);
    let bad = false;
    for (const [S, pp] of [[lo, G.segPoly(ea, b, w / 2)], [hi, G.segPoly(W2(ua + sgn * run * tOpen, v), eb, w / 2)]]) {
      for (const bl of S.blocks) if (bl.r !== undefined ? G.sdf(pp, bl.c[0], bl.c[1]) < bl.r + 1.2 : G.intersect(G.expand(bl.poly, 1.0), pp)) bad = true;
      for (const P of S.portals) { const dd = G.sdf(pp, P.p[0], P.p[1]); if (dd < P.width / 2 + 0.3 || G.sdf(pp, P.inner[0], P.inner[1]) < 0.8) { if (P.link.kind === 'door' && !P.other?.named && !P.link.auto && P.link.direct) cost += 30; else bad = true; } }
      for (const m of S.stairMouths || []) if (G.sdf(pp, m.p[0], m.p[1]) < 1.5) bad = true;
    }
    if (bad) continue;
    // anything between?
    for (const s of L.index.query(G.bounds(holeP), lo.y + lo.h + 0.1, hi.y - 0.1)) if (s !== lo && s !== hi) bad = true;
    if (bad) continue;
    if (attic) cost += Math.min(v - v0, v1 - v) * 3; // hug a wall
    out.push({ cost, build: () => buildInline(L, st, lo, hi, { a, b, ea, eb, w, poly, holeP, tOpen, rise, run }) });
  }
}
function buildInline(L, st, lo, hi, g) {
  const { a, b, ea, eb, w, poly, holeP } = g;
  for (const [S, pp] of [[lo, poly], [hi, holeP]]) for (const P of S.portals.slice()) if (G.sdf(pp, P.p[0], P.p[1]) < P.width / 2 + 0.3 || G.sdf(pp, P.inner[0], P.inner[1]) < 0.8) relocate(L, P);
  const A3 = [a[0], lo.y, a[1]], B3 = [b[0], hi.y, b[1]];
  const core = { type: 'inline', id: `${st.id}.run${L.seq++}`, building: lo.building, ...g, y0: lo.y, y1: hi.y, bb: G.bounds(poly), style: st.kind, lo, hi, runs: [{ a: A3, b: B3, w }], lands: [] };
  L.cores.push(core);
  lo.blocks.push({ poly, hard: true, core }); hi.blocks.push({ poly: holeP, hard: true, core });
  hi.holes.push(holeP); lo.ceilHoles.push(holeP);
  mouth(lo, ea, core, true); mouth(hi, eb, core, false);
  relink(L);
  return { type: 'inline', core, path: [[ea[0], lo.y, ea[1]], A3, B3, [eb[0], hi.y, eb[1]]] };
}

// ---- enclosed spiral shaft with access tunnels at both ends
function shaftCands(L, st, lo, hi, plo, phi, out, o = {}) {
  const rise = hi.y - lo.y;
  const w = Math.max(1.3, Math.min(st.width, 2.2)), r0 = rise > 14 ? 0.6 : 0.35, R = r0 + w;
  const under = lo.y < L.plan.G - 2;
  const seeds = [];
  const A = lo.clampIn(phi[0], phi[1], 1), B = hi.clampIn(plo[0], plo[1], 1);
  const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const fixed = o.seeds;
  if (fixed) seeds.push(...fixed);
  else {
    for (const c of [mid, A, B, plo, phi]) for (let ring = 0; ring <= 5; ring++) { const n = ring ? 8 + ring * 2 : 1; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + ring; seeds.push([c[0] + Math.cos(a) * ring * 2.6, c[1] + Math.sin(a) * ring * 2.6]); } }
  }
  const topH = Math.min(3.6, hi.h);
  const scored = [];
  const seen = new Set();
  for (const c of seeds) {
    const key = Math.round(c[0]) + ',' + Math.round(c[1]); if (seen.has(key)) continue; seen.add(key);
    const poly = G.circlePoly(c[0], c[1], R + 0.1, 12);
    const dl = Math.max(0, lo.dist(c[0], c[1]) - R), dh = Math.max(0, hi.dist(c[0], c[1]) - R);
    if (!fixed && dl + dh > (o.loose ? 60 : 45)) continue;
    let cost = (dl + dh) * 2;
    if (L.strict && (!housed(L, G.expand(poly, 0.4), lo.y, hi.y + topH) || touchesNamed(L, G.expand(poly, 0.5), lo.y, hi.y + topH, [lo, hi]))) continue;
    if (!under || hi.y > L.plan.G - 1) { const of = outsideFrac(L, poly, Math.max(hi.y + 1, L.plan.G + 1)); if (of > 0.3 && !o.force) continue; cost += of * 80; }
    // inside an endpoint is allowed only near... prefer beside
    const inLo = lo.dist(c[0], c[1]) < R, inHi = hi.dist(c[0], c[1]) < R;
    if ((inLo && lo.external) || (inHi && hi.external)) continue;
    const allow = [];
    const roomy = (S) => { const r = S.inner; return !S.hero && !S.named && Math.min(r[2] - r[0], r[3] - r[1]) > 2 * R + 5; };
    if (inLo && (roomy(lo) || o.loose)) allow.push(lo); if (inHi && (roomy(hi) || o.loose) && !fixed) allow.push(hi);
    if (o.allow) allow.push(...o.allow);
    cost += carveCost(L, G.expand(poly, 0.3), lo.y, hi.y + topH, allow);
    if (inLo || inHi) cost += 20;
    if (isFinite(cost)) scored.push({ c, cost, poly });
  }
  scored.sort((a, b) => a.cost - b.cost);
  let n = 0;
  for (const s of scored.slice(0, 14)) {
    const acc = (S) => accessFor(L, S, s.c, R, Math.min(w + 0.2, 2.2), under);
    const a = acc(lo); if (!a) continue; const b = acc(hi); if (!b) continue;
    out.push({ cost: s.cost + a.cost + b.cost + 30, build: () => buildShaft(L, st, lo, hi, { c: s.c, R, r0, w, poly: s.poly, a, b, topH, under }) });
    if (++n >= 4) break;
  }
}
function accessFor(L, S, c, R, w, under) {
  const inside = S.dist(c[0], c[1]);
  if (inside < -(R + 0.2)) { // shaft stands inside the room
    const ctr = S.center2(); let u = norm2(ctr[0] - c[0], ctr[1] - c[1]);
    for (let k = 0; k < 12; k++) { const a = Math.atan2(u[1], u[0]) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, d = [Math.cos(a), Math.sin(a)], e = add2(c, d, R + 1.0); if (S.dist(e[0], e[1]) < -0.6 && !S.blocks.some((b) => blockDist(b, e[0], e[1]) < 1)) return { inside: true, dir: d, e, cost: 0 }; }
    return null;
  }
  let best = null;
  const tryDir = (target) => {
    const ne = S.nearestEdge(target[0], target[1]); if (!ne) return;
    let p = ne.p;
    if (ne.e) { if (ne.e.len < w + 0.4) return; const t = Math.max(w / 2 + 0.2, Math.min(ne.e.len - w / 2 - 0.2, ne.t)); p = add2(ne.e.a, ne.e.d, t); }
    const out = [-ne.n[0], -ne.n[1]];
    const k = add2(p, out, Math.min(1.2, Math.max(0.3, (d2(p, c) - R) / 2)));
    const dir = norm2(k[0] - c[0], k[1] - c[1]);
    const q = add2(c, dir, R - 0.1);
    const gap = d2(p, c) - R;
    if (gap < 0.25) return;
    const pts = gap < 2.5 ? [p, q] : [p, k, q];
    const d0 = gap < 2.5 ? norm2(p[0] - c[0], p[1] - c[1]) : dir;
    if (gap < 2.5) { pts[1] = add2(c, d0, R - 0.1); if (-(d0[0] * out[0] + d0[1] * out[1]) < 0.8) return; }
    for (const P of S.portals) if (d2(P.p, p) < P.width / 2 + w / 2 + 0.3) return;
    for (const b of S.blocks) if (b.hard && blockDist(b, p[0] + ne.n[0], p[1] + ne.n[1]) < 1) return;
    const ev = evalPath(L, S, null, pts, w, { under: under || S.underground, noThrough: true });
    if (L.strict && (ev.air > 0.3 || ev.through.length || pts.some((q, k) => k && touchesNamed(L, G.segPoly(pts[k - 1], q, w / 2 + 0.4), S.y, S.y + 3.4, [S])))) return;
    const cost = ev.cost * 1.5 + ev.through.length * 60 + (ev.len > 14 ? 40 : 0);
    if (!best || cost < best.cost) best = { pts, dir: d0, e: add2(p, ne.n, 1.0), cost, p };
  };
  tryDir(c);
  if (!S.clipped && S.shape === 'rect' || S.clipped) for (const e of S.edges) { const t = G.closestOnSeg(c[0], c[1], e.a, e.b); tryDir([t[0], t[1]]); for (const off of [-4, 4, -8, 8]) tryDir(add2([t[0], t[1]], e.d, off)); }
  else for (let k = -3; k <= 3; k++) { const a = Math.atan2(c[1] - S.cz, c[0] - S.cx) + k * 0.3; tryDir([S.cx + Math.cos(a) * S.r, S.cz + Math.sin(a) * S.r]); }
  return best;
}

/** True when an access path folds back on itself or re-enters the room it leaves. */
function foldedAccess(S, pts, w) {
  if (!pts || pts.length < 3) return false;
  const [p, k, q] = pts, u = norm2(k[0] - p[0], k[1] - p[1]), v = norm2(q[0] - k[0], q[1] - k[1]);
  if (u[0] * v[0] + u[1] * v[1] < 0.2) return true;
  const len = d2(k, q);
  for (let t = 0.25; t < len; t += 0.25) { const x = add2(k, v, t); if (S.has(x[0], x[1])) return true; }
  return false;
}

/** Re-route a folded access path from the nearest usable stretch of wall, after the shaft has been cut. */
function repairAccess(L, S, c, R, w, under, acc) {
  if (acc.inside || S.named || S.hero || S.external || !foldedAccess(S, acc.pts, w)) return acc;
  let best = null;
  const consider = (p, n, free) => {
    const out = [-n[0], -n[1]], side = [-n[1], n[0]];
    for (const s of [-0.6, 0, 0.6]) { const e = add2(add2(p, n, 0.9), side, s); if (S.dist(e[0], e[1]) > -0.35) return; }
    for (const P of S.portals) {
      const same = P.n[0] * n[0] + P.n[1] * n[1] > 0.7;
      if (d2(P.p, p) < (same ? P.width / 2 + w / 2 + 0.2 : Math.min(P.width / 2, 1.6))) return;
    }
    for (const b of S.blocks) if (b.hard && blockDist(b, p[0] + n[0], p[1] + n[1]) < 1) return;
    const gap = d2(p, c) - R; if (gap < 0.2) return;
    const d0 = norm2(p[0] - c[0], p[1] - c[1]), al = -(d0[0] * out[0] + d0[1] * out[1]);
    const opts = [];
    if (al > 0.75) opts.push({ pts: [p, add2(c, d0, R - 0.1)], dir: d0, pen: (1 - al) * 10 });
    if (gap > 2.5) {
      const k = add2(p, out, Math.min(1.4, gap / 2)), dir = norm2(k[0] - c[0], k[1] - c[1]), turn = -(dir[0] * out[0] + dir[1] * out[1]);
      if (turn > 0.3) opts.push({ pts: [p, k, add2(c, dir, R - 0.1)], dir, pen: 2 + (1 - turn) * 10 });
    }
    for (const o of opts) {
      let bad = false;
      for (let i = 0; i < o.pts.length - 1 && !bad; i++) {
        const a = o.pts[i], b = o.pts[i + 1], len = d2(a, b), u = norm2(b[0] - a[0], b[1] - a[1]);
        for (let t = i ? 0 : 0.5; t < len; t += 0.3) { const x = add2(a, u, t); if (S.has(x[0], x[1]) || ((i || t > 1.8) && S.dist(x[0], x[1]) < 0.6)) { bad = true; break; } }
      }
      if (bad) continue;
      for (let i = 0; i < o.pts.length - 1 && !bad; i++) {
        const sw = G.segPoly(o.pts[i], o.pts[i + 1], w / 2 + 0.45, i ? 0 : w / 2 + 0.9, w / 2 + 0.9);
        for (const T of L.index.query(G.bounds(sw), S.y + 0.3, S.y + 3.4)) if (T !== S && T.kind !== 'core' && (T.named || T.hero || T.external) && T.pieces.some((q) => G.intersect(q, sw))) { bad = true; break; }
      }
      if (bad) continue;
      const ev = evalPath(L, S, null, o.pts, w, { under: under || S.underground, noThrough: true });
      const cost = ev.cost * 1.5 + o.pen + (free ? 4 : 0);
      if (!best || cost < best.cost) best = { pts: o.pts, dir: o.dir, e: add2(p, n, 1.0), cost, p, fixed: true };
    }
  };
  for (const e of S.edges || []) {
    if (G.segDist(c[0], c[1], e.a, e.b) > R + 25) continue;
    const m = Math.min(e.len / 2, w / 2), span = e.len - 2 * m, N = Math.ceil(span / 0.75);
    for (let i = 0; i <= N; i++) consider(add2(e.a, e.d, m + (N ? (span * i) / N : 0)), e.n, e.len < w);
  }
  // radial exits through the faceted cut around the shaft
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, d = [Math.cos(a), Math.sin(a)];
    for (let r = R + 0.2; r < R + 4; r += 0.1) { const x = add2(c, d, r); if (S.has(x[0], x[1])) { consider(S.nearestEdge(x[0], x[1]).p, d, true); break; } }
  }
  if (best) return best;
  // otherwise start where the path leaves the room for the last time
  const [, k, q] = acc.pts, len = d2(k, q), v = norm2(q[0] - k[0], q[1] - k[1]);
  let last = -1; for (let t = 0; t < len; t += 0.1) { const x = add2(k, v, t); if (S.has(x[0], x[1])) last = t; }
  if (last < 0 || len - last < 0.3) return acc;
  const x = add2(k, v, last + 0.05), p = S.nearestEdge(x[0], x[1]).p;
  const sw = G.segPoly(p, q, w / 2 + 0.45, w / 2 + 0.9, 0);
  for (const T of L.index.query(G.bounds(sw), S.y + 0.3, S.y + 3.4)) if (T !== S && T.kind !== 'core' && (T.named || T.hero) && T.pieces.some((o) => G.intersect(o, sw))) return acc;
  return { ...acc, pts: [p, q], p, fixed: true };
}

function buildShaft(L, st, lo, hi, g) {
  const { c, R, r0, w, poly, a, b, topH, under } = g;
  // reserve vertical room for an alternate stop above
  let yTop = hi.y; const alt = st.alternates?.length ? L.get(st.alternates[0]) : null;
  if (alt && alt.y > hi.y) { const cc = carveCost(L, G.expand(poly, 0.3), hi.y + topH, alt.y + topH, []); if (isFinite(cc) && cc < 200) yTop = alt.y; }
  const keep = []; if (a.inside) keep.push(lo); if (b.inside) keep.push(hi);
  excavate(L, poly, lo.y, yTop + topH, keep);
  const like = lo.external ? hi : lo;
  const S = coreSpace(L, `${st.id}.shaft${L.seq++}`, like.external ? hi : (hi.underground || lo.external ? hi : lo), { shape: 'round', cx: c[0], cz: c[1], r: R + 0.1, y: lo.y, h: yTop - lo.y + topH, underground: under });
  if (lo.external) { S.building = hi.building; S.lightGroup = hi.lightGroup; }
  const core = { type: 'helix', id: S.id, space: S, building: S.building, c, R, r0, poly, bb: G.bounds(poly), y0: lo.y, y1: yTop, flights: [], stops: [], enclosed: true, style: st.kind === 'wooden' ? 'wooden' : 'stone', hidden: st.hidden, gates: [] };
  S.core = core; L.cores.push(core);
  const tw = Math.min(w + 0.2, 2.2);
  const attach = (T, acc, tag) => {
    if (tag !== 'alt' || acc.pts?.length === 3) acc = repairAccess(L, T, c, R, tw, under, acc);
    const ang = Math.atan2(acc.dir[1], acc.dir[0]);
    let pre;
    if (acc.inside) {
      T.blocks.push({ c, r: R + 0.35, hard: true, core });
      pre = [[acc.e[0], T.y, acc.e[1]]];
      core.stops.push({ S: T, y: T.y, a: ang, inside: true, w: tw });
      (core.insideOf ||= []).push(T);
      if (T.y > lo.y + 0.1) T.holes.push(poly);
      if (T.y < yTop - 0.1) T.ceilHoles.push(poly);
    } else {
      const l = { id: `${S.id}.${tag}`, A: T, B: S, kind: st.hidden ? 'secret' : 'arch', width: tw, height: Math.min(3.0, T.h - 0.3), pts: [], tunnels: [], portals: [], len: 0, gate: true };
      // temporary endpoint so carving stops at the shaft wall
      carve(L, l, acc.pts, { y: T.y, under: under || T.underground, noThrough: true, portalKind: st.hidden ? 'secret' : 'arch', maxH: 3.4, ext: 0.8 });
      L.links.splice(L.links.indexOf(l), 1); T.links.pop();
      for (const P of l.portals) { P.gate = true; P.stair = st; if (P.space === T) core.gates.push(P); }
      for (const t of l.tunnels) { t.like = T.external ? S : T; if (T.external) { t.lightGroup = S.lightGroup; t.building = S.building; } t.hidden = st.hidden;
        // approaches to an attic run beneath the roof
        if (t.exposed && T.kind === 'attic' && t.path.every((p) => outsideFrac(L, G.circlePoly(p[0], p[1], 0.5, 4), T.y + 1) === 0)) t.exposed = false; }
      (core.access ||= []).push(l);
      pre = l.pts.map((p) => [p[0], T.y, p[1]]);
      core.stops.push({ S: T, y: T.y, a: ang, w: tw });
      flushDirty(L);
    }
    mouth(T, [pre[0][0], pre[0][2]], core, T === lo);
    return { ang, pre };
  };
  const A = attach(lo, a, 'lo'), B = attach(hi, b, 'hi');
  const rise = hi.y - lo.y;
  const h = makeHelix(c, r0, R, lo.y, hi.y, A.ang, B.ang, 1, { slope: rise > 14 ? 0.66 : 0.62, land: 0.8 });
  core.flights.push(h);
  relink(L);
  const path = [...A.pre, ...helixPath(h), ...B.pre.slice().reverse()];
  const res = { type: 'helix', helix: h, core, path };
  res.addAlt = (alt, fl) => {
    if (alt.y > yTop + 0.1 || alt.y < lo.y + 2) return null;
    const acc = accessFor(L, alt, c, R, tw, under); if (!acc || acc.cost > 150) return null;
    if (alt.y < hi.y) {
      // intermediate stop: leave the helix where it passes alt.y — rebuild as two stacked helices is invasive,
      // so branch with a landing at the angle where the main helix reaches that height.
      const t = h.f0 + ((alt.y - h.y0) / (h.y1 - h.y0)) * (1 - h.f0 - h.f1), ang = h.a0 + h.sweep * t;
      const hp = helixPath(h).filter((p) => p[1] < alt.y - 0.05);
      // find an access near that angle
      const d = [Math.cos(ang), Math.sin(ang)], q = add2(c, d, R + 1.5), ne = alt.nearestEdge(q[0], q[1]);
      const p = ne.p, k = add2(p, ne.n, -1.0), ring = [];
      // walk around outside the shaft is not possible; instead route from the shaft at `ang` outward then to p
      const s0 = add2(c, d, R - 0.1), s1 = add2(c, d, R + 1.4);
      let pts = [p, k, s1, s0];
      const along = (d0) => (d0[0] - p[0]) * -ne.n[0] + (d0[1] - p[1]) * -ne.n[1];
      if (along(s1) < 1.3 && -(d[0] * -ne.n[0] + d[1] * -ne.n[1]) > 0.8) pts = [p, s0];
      // avoid crossing back through the shaft
      if (pts.length > 2 && G.segDist(c[0], c[1], k, s1) < R + 0.5) { const mid = norm2((k[0] - c[0]) / d2(k, c) + d[0] + 1e-3, (k[1] - c[1]) / d2(k, c) + d[1]); let m2 = mid; if (Math.hypot(...mid) < 0.1 || (d[0] * (k[0] - c[0]) + d[1] * (k[1] - c[1])) / d2(k, c) < -0.7) m2 = [-d[1], d[0]]; pts = [p, k, add2(c, m2, R + 2.2), s1, s0]; }
      const ev = evalPath(L, alt, S, pts, tw, {}); if (ev.cost > 200) return null;
      const C = attach(alt, { pts, dir: d }, 'alt');
      const rm = r0 + (R - r0) * 0.55;
      return { S: alt, path: [...A.pre, ...hp, [c[0] + d[0] * rm, alt.y, c[1] + d[1] * rm], ...C.pre.slice().reverse()], branch: { y: alt.y, a: ang } };
    }
    const C = attach(alt, acc, 'alt');
    const h2 = makeHelix(c, r0, R, hi.y, alt.y, B.ang, C.ang, 1, { slope: 0.62, land: 0.8 });
    core.flights.push(h2);
    const from = fl.A; // original `a` endpoint
    const full = [...path, ...helixPath(h2), ...C.pre.slice().reverse()];
    // friday stair: a = upper (keep.5), alt above it
    if (from === hi) return { S: alt, path: [...B.pre, ...helixPath(h2), ...C.pre.slice().reverse()] };
    return { S: alt, path: full };
  };
  return res;
}

function rehouse(L, st, lo, hi, plo, phi) {
  const cands = [];
  L.strict = true;
  try {
    if (lo.building === hi.building && Math.abs(hi.y - lo.y - 6) < 0.5) {
      if (lo.kind === 'corridor' && hi.kind === 'corridor') doglegCands(L, st, lo, hi, plo, cands);
      if (Math.min(lo.hx, lo.hz) > 3) inlineCands(L, st, lo, hi, plo, phi, cands);
    }
    // search the whole length of both rooms
    const seeds = [];
    for (const S of [lo, hi]) {
      const r = S.inner, alongX = r[2] - r[0] >= r[3] - r[1], u0 = alongX ? r[0] : r[1], u1 = alongX ? r[2] : r[3], v0 = alongX ? r[1] : r[0], v1 = alongX ? r[3] : r[2];
      for (let u = u0 + 2; u < u1 - 2; u += 2.5) for (const v of [v0 - 3, v0 - 5, v0 - 8, v1 + 3, v1 + 5, v1 + 8]) { const q = alongX ? S.F.w(u, v) : S.F.w(v, u); if (lo.dist(q[0], q[1]) < 12 && hi.dist(q[0], q[1]) < 12) seeds.push(q); }
    }
    const narrow = { ...st, width: Math.min(st.width, 1.6) };
    const found = [];
    shaftCands(L, narrow, lo, hi, plo, phi, found, { seeds });
    if (!found.length && !cands.length) {
      // stand a drum inside both rooms
      const r = lo.inner, inner = [];
      for (let x = r[0] + 2.6; x <= r[2] - 2.6; x += 1) for (const z of [r[1] + 2.6, r[3] - 2.6]) inner.push(lo.F.w(x, z));
      inner.sort((a, b) => d2(a, phi) - d2(b, phi));
      shaftCands(L, narrow, lo, hi, plo, phi, found, { seeds: inner, loose: true, allow: [lo, hi] });
    }
    cands.push(...found);
    cands.sort((a, b) => a.cost - b.cost);
    for (const c of cands.slice(0, 4)) { if (!isFinite(c.cost)) break; const res = c.build(); if (res) { L.note('rehoused', st.id, res.type, c.cost.toFixed(0)); return res; } }
  } finally { L.strict = false; }
  L.note('rehouse_failed', st.id);
  return null;
}

// ------------------------------------------------------------------ hand-placed specials
function seeded(seeds, extra = {}) {
  return (L, st, lo, hi, plo, phi) => {
    const c = []; shaftCands(L, st, lo, hi, plo, phi, c, { seeds, force: true, ...extra });
    c.sort((a, b) => a.cost - b.cost);
    return c[0] ? c[0].build() : null;
  };
}
/** Hand-authored channel stair: way = [[x,y,z],...] from the low end (inside lo) to the high end (inside hi). */
function channel(L, st, lo, hi, way, w, o = {}) {
  const H = o.H || 3.4, hw = w / 2, runs = [], lands = [], polys = [];
  const core = { type: 'channel', id: st.id + '.ch' + L.seq++, building: lo.building, runs, lands, y0: lo.y, y1: hi.y, style: st.kind, lo, hi, H, w, way, segs: [] };
  for (let i = 0; i < way.length - 1; i++) {
    const a = way[i], b = way[i + 1], A = xz(a), B = xz(b);
    const flat = Math.abs(a[1] - b[1]) < 0.01;
    const turn = (p, q, r) => { const u = norm2(q[0] - p[0], q[2] - p[2]), v = norm2(r[0] - q[0], r[2] - q[2]); return u[0] * v[0] + u[1] * v[1] < 0.95; };
    const e0 = flat && i && turn(way[i - 1], a, b) ? hw : 0, e1 = flat && i < way.length - 2 && turn(a, b, way[i + 2]) ? hw : 0;
    const poly = G.segPoly(A, B, hw, e0, e1);
    const seg = { a, b, poly, flat, e0, e1 };
    core.segs.push(seg); polys.push(poly);
    if (seg.flat) lands.push({ poly, y: a[1] }); else runs.push({ a, b, w, poly });
  }
  // clip channel ends to the endpoint rooms
  core.poly = polys[0]; core.polys = polys;
  core.bb = polys.map(G.bounds).reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]);
  for (const s of core.segs) excavate(L, s.poly, Math.min(s.a[1], s.b[1]), Math.max(s.a[1], s.b[1]) + H, [lo, hi]);
  if (o.trimLo) { for (const s of core.segs) if (!s.flat || s.a[1] > lo.y + 0.1) lo.cut(G.expand(s.poly, 0.3)); if (o.loCut) lo.cut(o.loCut); lo.tryRectify(0.5); }
  // openings
  const l = { id: core.id + '.gate', A: lo, B: hi, kind: o.kind || 'arch', width: w, height: H - 0.2, portals: [], tunnels: [], pts: [], gate: true };
  const cross = (S, pts) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.ceil(d2(xz(a), xz(b)) / 0.1); for (let k = 0; k <= n; k++) { const t = k / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; if (!S.has(p[0], p[2])) return p; } } return null; };
  core.gates = [];
  for (const [S, pts] of [[lo, way], [hi, way.slice().reverse()]]) {
    const c = cross(S, pts); if (!c) continue;
    if (Math.abs(c[1] - S.y) < 1.0 || o.wallGate) { const P = addPortal(S, l, xz(c), { width: w, height: H - 0.2, free: true, y: S.y, kind: o.kind || 'arch' }); P.gate = true; P.lead = true; P.stair = st; P.channel = core; core.gates.push(P); }
  }
  // where the channel runs inside an endpoint room, reserve it
  for (const s of core.segs) {
    for (const S of [lo, hi]) {
      if (S.external) continue;
      const I = S.pieces.map((p) => G.intersect(p, s.poly)).filter(Boolean); if (!I.length) continue;
      const ymin = Math.min(s.a[1], s.b[1]), ymax = Math.max(s.a[1], s.b[1]);
      if (S === hi && ymin < hi.y - 0.05 && ymax + H > hi.y) { for (const q of I) { hi.holes.push(q); hi.blocks.push({ poly: q, hard: true, core }); } }
      if (S === lo && ymax > lo.y + 0.05 && ymin < lo.y + lo.h) { for (const q of I) { lo.blocks.push({ poly: q, hard: true, core }); if (ymax + H > lo.y + lo.h) lo.ceilHoles.push(q); } }
    }
  }
  for (const p of polys) L.cores.push({ type: 'reserve', poly: p, bb: G.bounds(p), y0: lo.y, y1: hi.y, runs: [], lands: [] });
  L.cores.push(core);
  mouth(lo, xz(way[0]), core, true); mouth(hi, xz(way[way.length - 1]), core, false);
  relink(L);
  return { type: 'channel', core, path: way };
}

const SERV = [[-44, 55, -11.5], [-44, 55, -10.5], [-44, 55, -7.2], [-44, 58.5, -2.6], [-44, 58.5, 9.5], [-43, 58.5, 9.5], [-35.5, 64, 9.5], [-34, 64, 9.5], [-34, 64, 5.5]];
const SPECIAL = {
  kitchen_stair(L, st, lo, hi) {
    // one long stone flight in two runs, entering exactly where the plan leaves the Entrance Hall
    return channel(L, st, lo, hi, [[-9, 55, -44.5], [-9, 55, -46], [-9, 59.5, -51.2], [-9, 59.5, -52.4], [-9, 64, -57.6], [-9, 64, -59]], 3, { H: 3.6, trimLo: true, loCut: G.ccw([[-13, -52], [-3, -52], [-3, -46], [-13, -46]]) });
  },
  dungeon_stair: seeded([[16.8, -59.5], [16.8, -60.5], [17, -58.5], [16.5, -52], [17, -50], [17, -46]]),
  servants_stair(L, st, lo, hi) {
    // climbs east along the kitchens' south wall, then turns south under the wall into the chamber
    return channel(L, st, lo, hi, SERV, 1.4, { kind: 'secret', H: 2.7 });
  },
};
