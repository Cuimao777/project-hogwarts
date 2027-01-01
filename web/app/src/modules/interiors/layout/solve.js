// Turns the generated plan skeleton into a buildable, walkable layout.
import * as G from './poly.js';
import { Space, SpaceIndex, HERO } from './space.js';
import { roomOwner, doorOwner, stairOwner } from '../../../world/ownership.js';
import { solveLinks, connect, addPortal } from './links.js';
import { solveStairs } from './stairs.js';
import { buildNavigation } from './navigate.js';

// Hero rooms given a second storey at the expense of the filler rooms above them.
const TALL = { dada_classroom: 10.4, charms_classroom: 9.6, transfiguration_classroom: 9.6, runes_classroom: 9.6, hospital_wing: 10.4 };
const KEEP_FACE = new Set(['stair_well', 'headmaster_office', 'armour_gallery', 'ror_corridor', 'fat_lady_corridor']);

/** Attach the helper methods of a layout (also used when restoring a cached one). */
export function bindLayout(L) {
  const opts = L.opts;
  L.add = (s) => { s.idx = L.spaces.length; L.spaces.push(s); L.byId.set(s.id, s); L.index.add(s); return s; };
  L.kill = (s, into) => { s.dead = true; s.into = into || null; L.index.remove(s); if (into) { L.alias.set(s.id, into); (into.absorbed ||= []).push(s.id); } };
  L.get = (id) => { let s = L.byId.get(id); let n = 0; while (s && s.dead && s.into && n++ < 8) s = s.into; return s && !s.dead ? s : null; };
  L.note = (k, ...a) => { L.stats[k] = (L.stats[k] || 0) + 1; if (opts.verbose) L.log.push(k + ' ' + a.join(' ')); };
  return L;
}

export function solveLayout(plan, nav, terrain, opts = {}) {
  const L = bindLayout({ plan, nav, terrain, spaces: [], byId: new Map(), index: new SpaceIndex(), links: [], stairs: [], cores: [], alias: new Map(), log: [], stats: {}, opts, seq: 0 });

  // ---------------------------------------------------------------- 1. spaces from rooms
  for (const r of plan.rooms) {
    if (r.virtual || r.magical) continue;
    const owner = roomOwner(r), b = plan.building(r.building);
    let prio = 50;
    if (owner !== 'core') prio = 100;
    else if (r.id === 'stair_well') prio = 99;
    else if (b?.kind === 'tower') prio = r.named ? 92 : b.tier === 'primary' ? 85 : 82;
    else if (HERO.has(r.id)) prio = 80;
    else if (r.named) prio = r.kind === 'corridor' ? 78 : 72;
    else if (r.kind === 'corridor') prio = b?.tier === 'primary' || !b ? 65 : 60;
    else prio = (b?.tier === 'primary' ? 50 : 40) + (r.kind === 'attic' ? -5 : 0);
    const s = new Space({ id: r.id, room: r, name: r.name, kind: r.kind, owner, building: r.building, bld: b, floor: r.floor, y: r.y, h: r.height, cx: r.center[0], cz: r.center[1], yaw: r.yaw || 0,
      shape: r.shape, r: r.radius, hx: r.size[0] / 2, hz: r.size[1] / 2, tags: r.tags || [], named: !!r.named, hero: HERO.has(r.id), prio: prio + (L.spaces.length % 997) * 1e-4,
      facets: b?.facets && r.shape === 'round' ? b.facets : 0, lightGroup: r.lightGroup, underground: !!r.underground || r.y < plan.G - 1, outdoor: !!r.outdoor });
    if (s.facets) s.r = r.radius; // octagon with vertices on r, matching the exterior facets
    if (TALL[r.id] && !opts.low) { s.h = TALL[r.id]; s.tall = true; }
    if (r.id === 'stair_well') s.external = true; // built by the well module
    if (owner !== 'core') s.external = true;
    L.add(s);
  }

  // ---------------------------------------------------------------- 2. wall thickness
  for (const s of L.spaces) {
    if (s.external || s.shape !== 'rect' || KEEP_FACE.has(s.id)) continue;
    const sides = [[-1, 0], [0, -1], [1, 0], [0, 1]];
    const inset = sides.map(([ux, uz]) => {
      let nb = null, cnt = 0;
      for (const t of [-0.6, 0, 0.6]) {
        const lx = ux ? ux * (s.hx + 0.3) : t * s.hx, lz = uz ? uz * (s.hz + 0.3) : t * s.hz, p = s.F.w(lx, lz);
        const o = L.index.at(p[0], s.y + 1, p[1]); if (o && o !== s) { nb = o; cnt++; }
      }
      if (!nb) return 0;
      if (s.kind === 'corridor') return 0;               // corridor faces stay on the plan line (portraits)
      if (nb.external) return 0;
      if (nb.kind === 'corridor' || KEEP_FACE.has(nb.id)) return Math.min(s.size0min ?? 0.4, Math.min(s.hx, s.hz) * 0.12);
      return Math.min(0.22, Math.min(s.hx, s.hz) * 0.1);
    });
    s.inset = inset; s.setBase();
  }

  // terrain poking into underground ceilings
  if (terrain) for (const s of L.spaces) {
    if (!s.underground || s.external) continue;
    let mn = Infinity; const lb = s.rect;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 12; j++) { const p = s.F.w(lb[0] + ((lb[2] - lb[0]) * i) / 6, lb[1] + ((lb[3] - lb[1]) * j) / 12); mn = Math.min(mn, terrain.heightAt(p[0], p[1])); }
    if (s.id === 'kitchens') { s.rect0 = [-s.hx, -s.hz + 4, s.hx - s.inset[2], s.hz]; s.setBase(); s.h = 7.9; continue; }
    if (mn > s.y + 2 && mn < s.y + s.h + 0.2) { s.terrainMin = mn; L.note('terrain_in_ceiling', s.id, mn.toFixed(1)); if (mn - s.y > 3.2) s.h = mn - s.y - 0.3; }
  }

  // ---------------------------------------------------------------- 3. overlaps
  const order = L.spaces.slice().sort((a, b) => b.prio - a.prio);
  L.joins = []; // [winner, loser] pairs that should be opened to each other
  for (const W of order) {
    if (W.dead) continue;
    for (const S of L.index.query(W.bb, W.y + 0.2, W.y + W.h - 0.2)) {
      if (S === W || S.prio >= W.prio || S.external) continue;
      let ov = 0; for (const p of S.pieces) for (const q of W.pieces) { const I = G.intersect(p, q); if (I) ov += G.area(I); }
      if (ov < 0.05) continue;
      const frac = ov / S.area;
      if (frac > 0.7 && !S.named) { L.kill(S, W); L.note('absorbed', S.id, '->', W.id); continue; }
      const bothCirc = W.circ && S.circ && Math.abs(W.y - S.y) < 0.3 && W.building !== S.building && !W.underground;
      const gap = bothCirc ? 0.5 : 0.6;
      const cutters = W.clipped ? W.pieces.map((p) => G.expand(p, gap)) : [W.cutter(gap)];
      for (const c of cutters) S.cut(c);
      L.note('clipped', S.id, 'by', W.id, ov.toFixed(1));
      (S.cutBy ||= []).push(W);
      if (bothCirc) L.joins.push([W, S]);
    }
  }
  for (const S of L.spaces) if (S.clipped && !S.dead) settle(L, S);

  // ---------------------------------------------------------------- 4. windows
  for (const w of plan.windows) {
    if (!w.room) continue;
    let s = L.get(w.room); if (!s || s.external) continue;
    const nx = w.normal[0], nz = w.normal[2];
    // find the wall behind the window
    let hit = null;
    for (let d = 0.2; d < w.depth + (w.seeThrough ? 6 : 4); d += 0.1) { const x = w.pos[0] - nx * d, z = w.pos[2] - nz * d; const o = L.index.at(x, w.pos[1], z); if (o) { hit = { o, d }; break; } }
    if (!hit || hit.o.external) { L.note('window_lost', w.id, w.room); continue; }
    s = hit.o;
    const px = w.pos[0] - nx * hit.d, pz = w.pos[2] - nz * hit.d, ne = s.nearestEdge(px, pz);
    if (!ne || ne.n[0] * -nx + ne.n[1] * -nz < 0.8) { L.note('window_lost', w.id, w.room); continue; }
    const depth = Math.hypot(ne.p[0] - w.pos[0], ne.p[1] - w.pos[2]);
    let sill = w.sill - s.y, h = w.height, width = w.width;
    if (sill + h > s.h - 0.2) { h = s.h - 0.2 - sill; if (h < 1) { L.note('window_lost', w.id); continue; } }
    if (ne.e) {
      let m = Math.min(ne.t, ne.e.len - ne.t) - 0.2;
      if (m < width / 2 && ne.e.len > 1.6) { // slide along the wall rather than lose it
        const ww = Math.min(width, ne.e.len - 0.6), t = Math.max(ww / 2 + 0.3, Math.min(ne.e.len - ww / 2 - 0.3, ne.t));
        if (Math.abs(t - ne.t) < (w.seeThrough ? 0.9 : 2.5)) { ne.t = t; ne.p = [ne.e.a[0] + ne.e.d[0] * t, ne.e.a[1] + ne.e.d[1] * t]; width = ww; m = ww / 2; }
      }
      if (m < 0.4) { L.note('window_lost', w.id, w.room); continue; } if (width / 2 > m) width = m * 2;
    }
    s.windows.push({ id: w.id, win: w, p: ne.p, n: ne.n, e: ne.e, t: ne.t, width, height: h, sill, depth, shape: w.shape, see: !!w.seeThrough, open: !!w.open, glass: w.glass });
  }

  for (const s of L.spaces) if (s.tall) {
    // merge stacked windows into single tall lights
    const low = s.windows.filter((w) => w.sill < 5), up = s.windows.filter((w) => w.sill >= 5);
    for (const w of low) { w.height = s.h - 1.6 - w.sill; w.width = Math.max(w.width, 2.0); if (w.shape === 'round') w.shape = 'round'; }
    for (const w of up) if (!low.some((q) => Math.hypot(q.p[0] - w.p[0], q.p[1] - w.p[1]) < 3)) { w.sill = 1.2; w.height = s.h - 2.8; w.width = Math.max(w.width, 2.0); low.push(w); }
    s.windows = low;
  }

  // ---------------------------------------------------------------- 5-7
  solveStairs(L, 'pre');
  solveLinks(L);
  solveStairs(L, 'post');
  repair(L);
  buildNavigation(L);
  return L;
}

/** Clean up a clipped space: drop slivers, split components, rectify. */
export function settle(L, S) {
  if (!S.clipped || S.dead) return;
  let comps = G.components(S.pieces.filter((p) => G.area(p) > 0.05));
  comps = comps.filter((c) => G.totalArea(c) > 4);
  const into = S.cutBy?.[0] || null;
  if (!comps.length) { if (!S.named) { L.kill(S, into); L.note('absorbed', S.id); } return; }
  S.pieces = comps[0]; S.refresh();
  const minDim = () => { const r = S.inner; return Math.min(r[2] - r[0], r[3] - r[1]); };
  if (S.shape === 'rect') {
    if (!S.circ) { if (!S.tryRectify(S.named ? 0.7 : 0.6) && !S.named && S.area < 30) { L.kill(S, into); L.note('absorbed', S.id); return; } }
    else S.tryRectify(0.93);
  }
  if (!S.named && !S.circ && (S.area < 14 || minDim() < 2.4)) { L.kill(S, into); L.note('absorbed', S.id); return; }
  if (S.circ && comps.length > 1) {
    S.parts ||= [S];
    for (const c of comps.slice(1)) {
      if (G.totalArea(c) < 6) continue;
      const P = new Space({ id: `${S.id}~${S.parts.length}`, room: S.room, name: S.name, kind: S.kind, owner: S.owner, building: S.building, bld: S.bld, floor: S.floor, y: S.y, h: S.h, cx: S.cx, cz: S.cz, yaw: S.yaw, shape: S.shape, r: S.r, hx: S.hx, hz: S.hz, tags: S.tags, prio: S.prio, lightGroup: S.lightGroup, underground: S.underground, named: false });
      P.inset = S.inset; P.rect = S.rect0 ? [-S.hx + S.inset[0], -S.hz + S.inset[1], S.hx - S.inset[2], S.hz - S.inset[3]] : S.rect.slice(); P.rect0 = null;
      P.pieces = c; P.clipped = true; P.refresh(); P.cutBy = S.cutBy; P.parent = S; P.parts = S.parts;
      if (P.shape === 'rect') P.tryRectify(0.93);
      S.parts.push(P); L.add(P); L.note('split', P.id);
      for (const W of S.cutBy || []) if (W.circ) L.joins.push([W, P]);
    }
  }
}

/** The component of a (possibly split) space nearest to p. */
export function partNear(L, id, p) {
  const s = L.get(id); if (!s) return null;
  if (!s.parts || !p) return s;
  let best = s, bd = Infinity;
  for (const q of s.parts) { if (q.dead) continue; const d = q.dist(p[0], p[p.length - 1]); if (d < bd) { bd = d; best = q; } }
  return best;
}

// ---------------------------------------------------------------- connectivity repair
export function adjacency(L, filter) {
  const adj = new Map(); const add = (a, b, w, e) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push({ to: b, w, e }); adj.get(b).push({ to: a, w, e }); };
  for (const l of L.links) if (!l.off && (!filter || filter(l))) add(l.A, l.B, l.len || 5, l);
  for (const st of L.stairs) for (const f of st.flights) if (!f.off && (!filter || filter(st))) add(f.A, f.B, f.len || 12, st);
  return adj;
}
export function reachable(L, from, filter) {
  const adj = adjacency(L, filter), seen = new Set([from]), q = [from];
  while (q.length) for (const { to } of adj.get(q.pop()) || []) if (!seen.has(to)) { seen.add(to); q.push(to); }
  return seen;
}
function repair(L) {
  const root = L.get('entrance_hall');
  const pub = (e) => !e.hidden && !e.conditional && !e.optional;
  for (let pass = 0; pass < 3; pass++) {
    let seen = reachable(L, root, pub);
    const lost = L.spaces.filter((s) => !s.dead && !seen.has(s) && !s.tags.includes('optional') && s.kind !== 'core' && s.kind !== 'passage');
    lost.sort((a, b) => (b.circ - a.circ) || (b.named - a.named));
    for (const s of lost) {
      if (seen.has(s) || s.dead) continue;
      // re-enable a dropped link first
      const old = L.links.filter((l) => l.off && l.cand && ((l.A === s && seen.has(l.B)) || (l.B === s && seen.has(l.A)))).sort((a, b) => a.cost - b.cost)[0];
      if (old && L.revive(old)) { L.note('revived', old.id); seen = reachable(L, root, pub); continue; }
      const cands = L.index.query([s.bb[0] - 25, s.bb[1] - 25, s.bb[2] + 25, s.bb[3] + 25], s.y - 0.2, s.y + 1).filter((o) => o !== s && seen.has(o) && Math.abs(o.y - s.y) < 0.3 && o.kind !== 'core' && o.kind !== 'passage' && !o.external && o.kind !== 'stairwell');
      const c = s.center2();
      cands.sort((a, b) => (a.dist(c[0], c[1]) + (a.circ ? 0 : 15) + (a.hero ? 20 : 0)) - (b.dist(c[0], c[1]) + (b.circ ? 0 : 15) + (b.hero ? 20 : 0)));
      let done = false;
      for (const o of cands.slice(0, 4)) { const l = connect(L, o, s, { id: `fix_${++L.seq}`, kind: s.circ ? 'arch' : 'door', width: s.circ ? 2.6 : 1.8, height: 3, force: true }); if (l) { L.note('repaired', s.id, '->', o.id); done = true; break; } }
      if (!done && L.fixStair && (s.circ || s.named || pass > 0)) done = !!L.fixStair(s, seen);
      if (done) seen = reachable(L, root, pub);
      else if (pass === 2) { if (!s.named && !s.external) { L.kill(s, null); L.note('dropped_unreachable', s.id); } else L.note('UNREACHABLE', s.id); }
    }
  }
}
export { addPortal, doorOwner, stairOwner };
