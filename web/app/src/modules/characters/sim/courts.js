// Dressed courtyards: when another team has furnished a court with fountains, benches and cloisters,
// lay the crowd out around those features and walk around them on a coarse grid.
import { rng, TAU } from './util.js';

const FEATURE = ['fountain', 'well', 'pool', 'sundial', 'statue'];
const skip = (c) => c.type === 'ramp' || c.dynamic || (typeof c.tag === 'string' && (c.tag.startsWith('shell:') || c.tag.includes(':door:')));

function castleSeats(P) {
  const K = P.env.services?.get('castle');
  try { const f = K && (K.seats || K.getSeats); const L = typeof f === 'function' ? f.call(K) : Array.isArray(f) ? f : null; if (L && L.length) return L; } catch { /* fall through */ }
  return Object.values(P.plan.anchors || {}).filter((a) => a && Array.isArray(a.tags) && a.tags.includes('seat') && a.pos);
}

export function adaptCourts(P) {
  const S = P.router.space; if (!S.live) return;
  const courts = P.list.filter((p) => p.kind === 'courtyard' && p.court);
  const seats = castleSeats(P).filter((s) => s && (s.pos || s.position));
  const feats = Object.values(P.plan.anchors || {}).filter((a) => a && Array.isArray(a.tags) && a.pos && a.tags.some((t) => FEATURE.includes(t)));
  const owner = (q) => { let best = null, bd = Infinity; for (const p of courts) { const d = Math.hypot(q[0] - p.center[0], q[2] - p.center[2]) - p.court.radius; if (d < bd && Math.abs(q[1] - p.center[1]) < 3) { bd = d; best = p; } } return bd < 30 ? best : null; };
  const mine = new Map(courts.map((p) => [p, { seats: [], feats: [] }]));
  for (const s of seats) { const o = owner(s.pos || s.position); if (o) mine.get(o).seats.push(s); }
  for (const f of feats) { const o = owner(f.pos); if (o) mine.get(o).feats.push(f); }
  P.yards = [];
  for (const p of courts) {
    try { adapt(P, S, p, mine.get(p)); } catch (e) { console.warn('[npcs] court ' + p.id, e); }
  }
}

function adapt(P, S, p, { seats, feats }) {
  const [cx, y, cz] = p.center, c = p.court, T = P.terrain;
  let ext = c.radius * 1.25;
  for (const s of seats) { const q = s.pos || s.position; ext = Math.max(ext, Math.hypot(q[0] - cx, q[2] - cz) + 2); }
  for (const f of feats) ext = Math.max(ext, Math.hypot(f.pos[0] - cx, f.pos[2] - cz) + (f.radius || 3) + 8);
  ext = Math.min(ext, c.main ? c.radius * 2 : c.radius * 1.6 + 2);
  const G = ext + 6;
  const cols = S.C.query([cx - G, y + 0.12, cz - G], [cx + G, y + 1.8, cz + G], 1 | 4 | 8, []).filter((k) => !skip(k) && k.max[1] > y + 0.14 && k.min[1] < y + 1.8);
  if (cols.length < 8 && !seats.length) return;

  // ---- occupancy grid, rasterised from the colliders
  const cell = 0.6, n = Math.ceil((2 * G) / cell) + 1, x0 = cx - G, z0 = cz - G;
  const free = new Uint8Array(n * n).fill(1);
  const stamp = (k, r, arr, v) => {
    const i0 = Math.max(0, Math.floor((k.min[0] - r - x0) / cell)), i1 = Math.min(n - 1, Math.ceil((k.max[0] + r - x0) / cell));
    const j0 = Math.max(0, Math.floor((k.min[2] - r - z0) / cell)), j1 = Math.min(n - 1, Math.ceil((k.max[2] + r - z0) / cell));
    const round = k.type === 'cylinder' || k.type === 'sphere';
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + i * cell - k.center[0], dz = z0 + j * cell - k.center[2];
      let hit;
      if (round) hit = dx * dx + dz * dz < (k.radius + r) ** 2;
      else { const lx = dx * k.cos - dz * k.sin, lz = dx * k.sin + dz * k.cos, ex = Math.max(Math.abs(lx) - k.half[0], 0), ez = Math.max(Math.abs(lz) - k.half[2], 0); hit = ex * ex + ez * ez <= r * r; }
      if (hit) arr[j * n + i] = v;
    }
  };
  for (const k of cols) stamp(k, 0.4, free, 0);
  // buildings and drops, sampled coarsely
  for (let j = 0; j < n; j += 3) for (let i = 0; i < n; i += 3) {
    const x = x0 + (i + 1) * cell, z = z0 + (j + 1) * cell;
    if (T.buildingDistance(x, z) < 0.3 || Math.abs(T.heightAt(x, z) - y) > 1.2) for (let v = 0; v < 3 && j + v < n; v++) for (let u = 0; u < 3 && i + u < n; u++) free[(j + v) * n + i + u] = 0;
  }
  const g = { x0, z0, cell, nx: n, nz: n, free, y, limit: 9000, snap: 8 };
  const at = (x, z) => { const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; };
  // reachable region
  const reach = new Uint8Array(n * n);
  const node = P.router.nodes[p.node];
  let seed = node ? S._snapCell(g, node.x, node.z, 20) : -1; if (seed < 0) seed = S._snapCell(g, cx, cz, 30);
  if (seed < 0) return;
  const Q = [seed]; reach[seed] = 1; let cnt = 0;
  while (Q.length) { const k = Q.pop(), i = k % n; cnt++; for (const o of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) if (o >= 0 && o < n * n && free[o] && !reach[o]) { reach[o] = 1; Q.push(o); } }
  if (cnt * cell * cell < c.radius * c.radius) return; // something odd: keep the plain layout
  for (let k = 0; k < n * n; k++) free[k] = reach[k];
  const ok = (x, z, r = 0) => {
    if (Math.hypot(x - cx, z - cz) > ext) return false;
    const m = Math.ceil(r / cell);
    for (let v = -m; v <= m; v++) for (let u = -m; u <= m; u++) { if (u * u + v * v > m * m + 0.5) continue; const k = at(x + u * cell, z + v * cell); if (k < 0 || !free[k]) return false; }
    return true;
  };
  const yard = { g, cx, cz, R: G - 1, y, place: p };
  P.yards.push(yard); p.yard = yard;

  // ---- spokes from the centre to each door stay mostly clear
  const spokes = (c.doors || []).map((id) => P.plan.door(id)).filter(Boolean).map((d) => [d.pos[0], d.pos[2]]);
  const onSpoke = (x, z, w) => spokes.some((d) => P.plan.geom.segDist(x, z, cx, cz, d[0], d[1]) < w);

  const R = rng('npcs:yard:' + p.id);
  const old = { stands: p.stands, seats: p.seats, groups: p.groups, pts: p._pts };
  p.stands = []; p.seats = []; p.groups = []; p._pts = [];
  const pts = p._pts;
  const gy = (x, z) => P.groundY(x, z, y);

  // benches
  for (const s of seats) {
    const q = s.pos || s.position, yaw = s.yaw || 0;
    const k = at(q[0] + Math.sin(yaw) * 0.9, q[2] + Math.cos(yaw) * 0.9);
    if (k < 0 || S._snapCell(g, q[0] + Math.sin(yaw) * 0.9, q[2] + Math.cos(yaw) * 0.9, 3) < 0) continue;
    const sp = P.spot(p, q[0], q[1], q[2], yaw, s.kind || 'bench', { height: s.height ?? 0.45, approach: [q[0] + Math.sin(yaw) * 0.8, q[2] + Math.cos(yaw) * 0.8] });
    sp.fixed = true; sp.real = true;
  }
  // steps to sit on
  const steps = findSteps(S, cols, [cx - G, y - 0.5, cz - G], [cx + G, y + 2, cz + G], y, R, (x, z) => Math.hypot(x - cx, z - cz) < ext + 4 && S._snapCell(g, x, z, 3) >= 0);
  for (const q of steps) {
    if (p.seats.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < 1.0)) continue;
    const sp = P.spot(p, q.x, q.y, q.z, q.yaw, 'bench', { height: q.h, approach: [q.x + Math.sin(q.yaw) * (q.out || 0.9), q.z + Math.cos(q.yaw) * (q.out || 0.9)] });
    sp.fixed = true; sp.real = true; sp.step = true;
  }
  P._clusterSeats(p);

  let area = 0; for (let k = 0; k < n * n; k++) if (free[k] && Math.hypot(x0 + (k % n) * cell - cx, z0 + ((k / n) | 0) * cell - cz) < ext) area += cell * cell;
  const base = c.radius * c.radius;

  // gathering grounds: a handful of well separated pockets, beside features and benches first
  const hubs = feats.map((f) => ({ x: f.pos[0], z: f.pos[2], r: (f.radius || 2.5) + 4.0, w: f.tags.includes('fountain') ? 3 : 1.5, ring: true }));
  for (const q of steps) if (q.hub && !hubs.some((h) => Math.hypot(h.x - q.hub[0], h.z - q.hub[1]) < 8)) hubs.push({ x: q.hub[0], z: q.hub[1], r: q.hub[2] + 3.2, w: 1.1, ring: true });
  const sep = c.main ? 12 : Math.max(7, ext * 0.7);
  const want = c.main ? 6 : Math.max(2, Math.min(4, Math.round(area / 220)));
  const cand = [];
  for (let i = 0; i < 260; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * (ext - 3), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!ok(x, z, 1.8)) continue;
    let nb = 0; for (const s of p.seats) if (Math.abs(s.x - x) < 6 && Math.abs(s.z - z) < 6) nb++;
    // people gather off to the side of the through routes, near edges and seats
    cand.push({ x, z, k: Math.min(nb, 4) * 0.5 + R() * 1.5 - (onSpoke(x, z, 3) ? 1.5 : 0) - (c.main && d < 5 ? 2 : 0) - (d / ext) * 2.5 });
  }
  cand.sort((u, v) => v.k - u.k);
  // one gathering always forms just off the open middle of the main court
  if (c.main && !hubs.some((h) => Math.hypot(h.x - cx, h.z - cz) < 10)) {
    const q = cand.filter((q) => Math.hypot(q.x - cx, q.z - cz) < 13 && !hubs.some((h) => Math.hypot(h.x - q.x, h.z - q.z) < sep)).sort((u, v) => Math.hypot(u.x - cx, u.z - cz) - Math.hypot(v.x - cx, v.z - cz))[0];
    if (q) hubs.push({ x: q.x, z: q.z, r: 6, w: 2.2, core: true });
  }
  for (const q of cand) {
    if (hubs.length >= want) break;
    if (hubs.some((h) => Math.hypot(h.x - q.x, h.z - q.z) < sep + (h.ring ? h.r * 0.5 : 0))) continue;
    hubs.push({ x: q.x, z: q.z, r: c.main ? 5 + R() * 1.5 : 3.5 + R(), w: 1.2 + R() * 0.8 });
  }
  if (!hubs.length) hubs.push({ x: cx, z: cz, r: 6, w: 1 });
  hubs.forEach((h, i) => { h.i = i; h.n = 0; });
  const wsum = hubs.reduce((s, h) => s + h.w, 0);
  const pickHub = () => { let v = R() * wsum; for (const h of hubs) if ((v -= h.w) <= 0) return h; return hubs[0]; };
  let lastHub = null;
  const sample = (r, gap, spoke, stray = 0.06) => {
    for (let t = 0; t < 50; t++) {
      let x, z, h = null;
      if (R() >= stray && t < 42) { h = pickHub(); const a = R() * TAU, grow = 1 + t / 22, d = h.ring ? h.r + (R() - 0.4) * 4 * grow : Math.sqrt(R()) * h.r * grow; x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d; }
      else { const a = R() * TAU, d = Math.sqrt(R()) * ext; x = cx + Math.cos(a) * d; z = cz + Math.sin(a) * d; }
      if (Math.hypot(x - cx, z - cz) < 3.5 || !ok(x, z, r)) continue;
      if (spoke && t < 30 && onSpoke(x, z, spoke)) continue;
      if (pts.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < gap * gap)) continue;
      if (p.seats.some((s) => s.real && (s.x - x) ** 2 + (s.z - z) ** 2 < 4)) continue;
      pts.push([x, z]); lastHub = h; return [x, gy(x, z), z];
    }
    return null;
  };
  const wantG = Math.min(c.main ? 60 : 24, Math.round(Math.min(area / 28, base / (c.main ? 7 : 10)))), wantS = Math.min(24, Math.round(Math.min(area / 70, base / 20)));
  for (let i = 0; i < wantG; i++) {
    const m = Math.min(7, 2 + Math.floor((R() + R() * 0.9) * 3.0));
    const q = sample(0.5 + m * 0.13, 2.5, 1.4); if (!q) break;
    const sit = R() < 0.05;
    const gr = P.group(p, q[0], q[1], q[2], m, R, sit ? { kind: 'floor', r: 0.95 } : { r: m <= 2 ? 0.55 : 0.5 + m * 0.14 }); gr.seated = sit;
    gr.hub = lastHub ? lastHub.i : -1; gr.rank = lastHub ? (Math.max(0, Math.abs(Math.hypot(q[0] - lastHub.x, q[2] - lastHub.z) - (lastHub.ring ? lastHub.r : 0))) / 1.5) / lastHub.w : 50; if (lastHub) lastHub.n++;
  }
  // onlookers at the rim of a fountain or well, in twos
  for (const f of feats) {
    const r = (f.radius || 2) + 0.7, m = Math.min(6, Math.floor(r * 1.2));
    let a = R() * TAU;
    for (let i = 0; i < m; i++) {
      a += i % 2 ? 0.9 / r : 1.2 + R(); let x = f.pos[0] + Math.cos(a) * r, z = f.pos[2] + Math.sin(a) * r;
      for (let e = 0; e < 4 && !ok(x, z); e++) { x += Math.cos(a) * 0.5; z += Math.sin(a) * 0.5; }
      if (!ok(x, z) || pts.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.8)) continue;
      pts.push([x, z]); const s = P.spot(p, x, gy(x, z), z, Math.atan2(f.pos[0] - x, f.pos[2] - z) + (R() - 0.5) * 0.5, 'stand'); s.view = true;
    }
  }
  for (let i = 0; i < wantS; i++) { const q = sample(0.3, 1.6, 0, 0.15); if (!q) break; P.spot(p, q[0], q[1], q[2], R() * TAU, R() < 0.12 ? 'floor' : 'stand'); }
  if (p.stands.length < 6) { Object.assign(p, { stands: old.stands, seats: old.seats, groups: old.groups, _pts: old.pts }); return; }
  p.radius = ext; p.cap = p.stands.length + p.seats.length; p.dressed = true; p.hubs = hubs;
  rankGroups(p);
  p.hub = hubs[0] ? [hubs[0].x, y, hubs[0].z] : p.center;
}

/** Order groups so that everyday crowds fill the heart of each cluster first. */
export function rankGroups(p) {
  for (const g of p.groups) {
    if (g.hub === undefined) {
      let b = -1, bd = 12; (p.hubs || []).forEach((h, i) => { const d = Math.hypot(h.x - g.x, h.z - g.z) - (h.ring ? h.r : 0); if (d < bd) { bd = d; b = i; } });
      g.hub = b; g.rank = g.spots[0].real ? (g.spots[0].step ? -1 : -0.5) + (b < 0 ? 2 : 0) : 40;
    }
  }
  p.ranked = p.groups.slice().sort((a, b) => a.rank - b.rank);
}

/** Sitting places on steps: tiered round or square plinths and short flights. */
function findSteps(S, cols, lo, hi, y, R, reach) {
  const C = S.C, out = [];
  const clear = (x, yy, z, r) => !S.blocked(x, yy - 0.3, z, r);
  // tiered round plinths
  const cyl = cols.filter((k) => k.type === 'cylinder' && k.radius > 1.2 && k.max[1] - y < 0.8);
  const seen = new Set();
  for (const k of cyl) {
    if (seen.has(k)) continue;
    const tiers = cyl.filter((q) => Math.hypot(q.center[0] - k.center[0], q.center[2] - k.center[2]) < 0.3).sort((a, b) => a.max[1] - b.max[1]);
    tiers.forEach((q) => seen.add(q));
    if (tiers.length < 2) continue;
    const outer = tiers[0], X = k.center[0], Z = k.center[2];
    // the highest tier with room behind the sitter
    const tier = tiers.slice().reverse().find((q) => q.max[1] - y >= 0.28 && clear(X + q.radius - 0.2, q.max[1], Z, 0.25) && clear(X - q.radius + 0.2, q.max[1], Z, 0.25)) || tiers.find((q) => q.max[1] - y >= 0.28);
    if (!tier) continue;
    // feet rest on whichever tread lies in front of the seat
    const rr = tier.radius - 0.14, foot = tiers.filter((q) => q.max[1] < tier.max[1] - 0.27 && q.radius > rr + 0.5).pop();
    const base = foot ? foot.max[1] : y + 0.03, h = tier.max[1] - base;
    if (h < 0.26) continue;
    const n = Math.floor((TAU * rr) / 1.0);
    const a0 = R() * TAU;
    for (let i = 0; i < n; i++) {
      if (i % 6 >= (i % 12 ? 2 : 3)) continue; // in twos and threes with gaps between
      const a = a0 + (i / n) * TAU, sx = Math.sin(a), sz = Math.cos(a);
      const x = X + sx * rr, z = Z + sz * rr;
      if (!clear(x, tier.max[1], z, 0.2) || !clear(x - sx * 0.1, tier.max[1], z - sz * 0.1, 0.12) || S.blocked(x + sx * 0.7, Math.max(base, tier.max[1] - 0.4), z + sz * 0.7, 0.25)) continue;
      if (!reach(X + sx * (outer.radius + 1), Z + sz * (outer.radius + 1))) continue;
      out.push({ x, y: base, z, yaw: a + (R() - 0.5) * 0.3, h: Math.min(h, 0.5), out: outer.radius - rr + 0.8, hub: [X, Z, outer.radius] });
    }
  }
  // tiered square plinths
  const box = cols.filter((k) => k.type === 'box' && k.max[1] - y < 0.8 && k.max[1] - y > 0.1 && Math.min(k.half[0], k.half[2]) > 0.8);
  for (const k of box) {
    const inner = box.filter((q) => q !== k && Math.hypot(q.center[0] - k.center[0], q.center[2] - k.center[2]) < 0.3 && q.max[1] > k.max[1] + 0.08);
    const below = box.some((q) => q !== k && Math.hypot(q.center[0] - k.center[0], q.center[2] - k.center[2]) < 0.3 && q.max[1] < k.max[1] - 0.08);
    if (!below || inner.length || k.max[1] - y < 0.28) continue;
    for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const d = (ux ? k.half[0] : k.half[2]) - 0.12, w = ux ? k.half[2] : k.half[0];
      for (let o = -w + 0.6; o <= w - 0.6; o += 1.0) {
        const lx = ux ? ux * d : o, lz = ux ? o : uz * d;
        const wx = lx * k.cos + lz * k.sin, wz = -lx * k.sin + lz * k.cos, nx = ux * k.cos + uz * k.sin, nz = -ux * k.sin + uz * k.cos;
        const x = k.center[0] + wx, z = k.center[2] + wz;
        if (clear(x, k.max[1], z, 0.22) && reach(x + nx * 1.8, z + nz * 1.8)) out.push({ x, y, z, yaw: Math.atan2(nx, nz), h: Math.min(0.5, k.max[1] - y), hub: [k.center[0], k.center[2], Math.max(k.half[0], k.half[2])] });
      }
    }
  }
  // flights of steps
  for (const k of C.query(lo, hi, 1 | 4 | 8, [])) {
    if (k.type !== 'ramp' || k.dynamic) continue;
    const rise = k.half[1] * 2, run = k.half[0] * 2, w = k.half[2] * 2;
    if (rise < 0.3 || rise > 2.5 || w < 1.8 || Math.abs(k.min[1] - y) > 0.6 || rise / run < 0.25) continue;
    const ux = k.cos, uz = -k.sin; // uphill
    const along = Math.min(run - 0.2, (0.36 / rise) * run);
    const bx = k.center[0] - ux * (run / 2 - along), bz = k.center[2] - uz * (run / 2 - along);
    const top = k.min[1] + (along / run) * rise, h = Math.min(0.36, (along / run) * rise);
    const m = Math.min(6, Math.floor((w - 0.8) / 1.0));
    for (let i = 0; i < m; i++) {
      // keep to the sides of wide flights
      const o = (i < m / 2 ? -1 : 1) * (w / 2 - 0.6 - (i >> 1) * 0.95);
      if (Math.abs(o) < 0.6 && w > 3) continue;
      const x = bx + k.sin * o, z = bz + k.cos * o;
      if (clear(x, top, z, 0.3) && reach(x - ux * (along + 1), z - uz * (along + 1))) out.push({ x, y: top - h, z, yaw: Math.atan2(-ux, -uz), h, out: along + 0.8 });
    }
  }
  // spread a limited number over all the flights found
  if (out.length <= 42) return out;
  const keep = []; for (let i = 0; i < 42; i++) keep.push(out[Math.floor((i * out.length) / 42)]); return keep;
}

export function yardAt(P, x, y, z) {
  const L = P.yards; if (!L) return null;
  for (let i = 0; i < L.length; i++) { const Y = L[i]; if (Math.abs(x - Y.cx) < Y.R && Math.abs(z - Y.cz) < Y.R && Math.abs(y - Y.y) < 2.5) return Y; }
  return null;
}

/** Waypoints around courtyard furniture, or null when the straight line is fine. */
export function yardRoute(P, a, b) {
  let Y = yardAt(P, a[0], a[1], a[2]), Y2 = yardAt(P, b[0], b[1], b[2]);
  if (!Y && !Y2) return null;
  if (Y !== Y2) {
    // one end lies outside: handle the part inside the yard
    const Z = Y || Y2, inside = Y ? a : b, out = Y ? b : a;
    const dx = out[0] - inside[0], dz = out[2] - inside[2];
    let t = 1;
    if (dx) t = Math.min(t, ((dx > 0 ? Z.cx + Z.R : Z.cx - Z.R) - inside[0]) / dx);
    if (dz) t = Math.min(t, ((dz > 0 ? Z.cz + Z.R : Z.cz - Z.R) - inside[2]) / dz);
    t = Math.max(0, t - 0.02);
    const m = [inside[0] + dx * t, Z.y, inside[2] + dz * t];
    if (Math.abs(out[1] - Z.y) > 4 || !P.router.space.isFree(Z.g, m[0], m[2])) return null;
    const w = Y ? yardRoute(P, a, m) : yardRoute(P, m, b);
    if (!w) return null;
    m[1] = P.terrain.heightAt(m[0], m[2]);
    return Y ? [...w, m] : [m, ...w];
  }
  const S = P.router.space, g = Y.g;
  if (S.lineFree(g, a[0], a[2], b[0], b[2], 0.9)) return null;
  const w = S._gridPath(g, a, b);
  return w.length ? w.map((q) => [q[0], P.terrain.heightAt(q[0], q[2]), q[2]]) : null;
}
