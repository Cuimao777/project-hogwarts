// Where boats lie at rest: the harbour basin, the station landing and the western shore.
import { rng } from '../../engine/math.js';
import { toVec } from './util.js';
import { createDockPlanner } from './dock.js';

export function createNav(ctx, W) {
  const { terrain, collision, plan } = ctx;
  const lvl = W.level, H = W.harbour, tmp = [];
  const solid = (c) => c.owner !== ctx.id && !c.dynamic && c.min[1] < lvl + 1.2 && c.max[1] > lvl - 0.25 && !(c.userData && c.userData.boatPass);

  /** Water depth available to a hull (negative on land). */
  function depth(x, z) {
    const d = H.sdf(x, z);
    if (d < 0) return H.depth;
    const t = lvl - terrain.heightAt(x, z);
    if (t < 0 && d < 30 && H.shelter(x, z) > 0.05) return -1;
    return t;
  }
  /** Is there built structure (quay, pier, rock) in the hull's way? */
  function blocked(x, z, r = 0.6) {
    if (!collision) return false;
    const list = collision.query([x - r, lvl - 0.25, z - r], [x + r, lvl + 1.2, z + r], 1, tmp);
    for (const c of list) {
      if (!solid(c)) continue;
      if (c.type === 'cylinder' || c.type === 'sphere') { if (Math.hypot(x - c.center[0], z - c.center[2]) < c.radius + r) return true; continue; }
      const dx = x - c.center[0], dz = z - c.center[2];
      const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      const qx = Math.max(Math.abs(lx) - c.half[0], 0), qz = Math.max(Math.abs(lz) - c.half[2], 0);
      if (qx * qx + qz * qz < r * r) return true;
    }
    return false;
  }
  function fits(x, z, yaw, minD = 0.45, margin = 0.3) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const [a, s] of [[0, 0], [1.9, 0], [-1.9, 0], [0, 0.8], [0, -0.8], [1, 0.6], [1, -0.6]]) {
      const px = x + fx * a + fz * s, pz = z + fz * a - fx * s;
      if (depth(px, pz) < minD || blocked(px, pz, margin)) return false;
      if (H.sdf(px, pz) < 20 && H.sdf(px, pz) > -0.8 && lvl - terrain.heightFast(px, pz) < 0.3) return false;
    }
    return true;
  }

  // Has anyone built the underground harbour?
  let built = null;
  function harbourBuilt() {
    if (built !== null) return built;
    const L = plan.harbour.landing, C = plan.harbour.basin.center;
    built = false;
    if (collision) {
      const list = collision.query([C[0] - 30, lvl - 8, C[1] - 30], [C[0] + 30, lvl + 14, C[1] + 30], 0xffff, []);
      if (list.some((c) => c.owner !== ctx.id && c.max[1] < lvl + 40)) built = true;
      else { const g = collision.groundAt(L[0], L[2], L[1] + 2, { terrain: false }); if (isFinite(g.y) && g.y > lvl - 8) built = true; }
    }
    if (!built && plan.rooms.some((r) => r.runtime && (r.tags || []).some((t) => /harbou?r/.test(t)))) built = true;
    const cs = ctx.services.get('castle');
    if (!built && cs && (cs.harbour || cs.berths)) built = true;
    return built;
  }
  return { depth, blocked, fits, harbourBuilt, reset() { built = null; }, solid };
}

/** Berths published by other teams through plan anchors or their services. */
function publishedBerths(ctx) {
  const out = [];
  const add = (o, src) => {
    const p = toVec(o?.pos ?? o?.position ?? o); if (!p) return;
    if (out.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 1.5)) return;
    out.push({ x: p[0], z: p[2], yaw: typeof o.yaw === 'number' ? o.yaw : null, tie: toVec(o.tie ?? o.bollard ?? o.post) , src, id: o.id });
  };
  for (const a of Object.values(ctx.plan.anchors || {})) if (a.runtime && (a.tags || []).some((t) => t === 'berth' || t === 'mooring' || t === 'boat_berth')) add(a, 'anchor');
  for (const n of ['castle', 'grounds']) {
    const s = ctx.services.get(n); if (!s) continue;
    for (let v of [s.berths, s.moorings, s.harbour?.berths, s.getBerths]) {
      try { if (typeof v === 'function') v = v.call(s); } catch { v = null; }
      if (Array.isArray(v)) for (const o of v) add(o, n);
    }
  }
  return out;
}

export function findMoorings(ctx, W, nav) {
  const { plan, terrain, collision } = ctx;
  const R = rng('moorings'), lvl = W.level;
  const spots = [], spare = [];
  const free = (x, z, d = 3.2) => !spots.some((s) => Math.hypot(s.x - x, s.z - z) < d) && !spare.some((s) => Math.hypot(s.x - x, s.z - z) < d);
  const pub = publishedBerths(ctx);

  // berths alongside a jetty: lie bow-out so a rower can pull straight away
  const berth = (p, yaw0, place) => {
    let yaw = yaw0, x = p.x, z = p.z;
    if (p.tie) {
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = p.tie[0] - x, rz = p.tie[2] - z;
      const along = rx * fx + rz * fz, side = rx * fz - rz * fx;
      if (Math.abs(side) > Math.abs(along)) {
        if (place === 'harbour') return { x, z, yaw, place, tie: p.tie, stake: false };
        if (nav.depth(x - fx * 12, z - fz * 12) > nav.depth(x + fx * 12, z + fz * 12) + 0.5 || (nav.blocked(x + fx * 6, z + fz * 6, 0.6) && !nav.blocked(x - fx * 6, z - fz * 6, 0.6))) yaw += Math.PI;
        // close up to the quay
        const gap = Math.abs(side) - 1.4;
        if (gap > 0) { const k = Math.sign(side) * Math.min(gap, 1.5); const nx = x + fz * k, nz = z - fx * k; if (nav.fits(nx, nz, yaw, 0.4, 0.2)) { x = nx; z = nz; } }
      }
    }
    return { x, z, yaw, place, tie: p.tie, stake: false };
  };

  // ---------- harbour ----------
  const Hb = plan.harbour, L = Hb.landing, C = Hb.basin.center;
  const inH = (p) => W.harbour.sdf(p.x, p.z) < 5;
  const hb = pub.filter(inH).sort((a, b) => Math.hypot(a.x - L[0], a.z - L[2]) - Math.hypot(b.x - L[0], b.z - L[2]));
  hb.forEach((p, i) => {
    const yaw = p.yaw ?? Math.atan2(L[0] - p.x, L[2] - p.z);
    // keep the nearest berth and a couple further along, leaving room at the head for arrivals
    (i === 0 || i === 4 || i === 9 ? spots : spare).push(berth(p, yaw, 'harbour'));
  });
  if (!hb.length) {
    let dx = C[0] - L[0], dz = C[1] - L[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const sx = -dz, sz = dx;
    // walk out from the landing until a hull fits
    const find = (lat, start = 1) => {
      for (let d = start; d < 26; d += 0.5) {
        const x = L[0] + dx * d + sx * lat, z = L[2] + dz * d + sz * lat;
        const yaw = Math.atan2(-dx, -dz) + R.range(-0.12, 0.12);
        if (nav.fits(x, z, yaw, 1, 0.5) && free(x, z, 2.6)) return { x: x + dx * 0.6, z: z + dz * 0.6, yaw, place: 'harbour', stake: false, d };
      }
      return null;
    };
    for (const lat of [-3.2, 3.4, -6.4]) { const s = find(lat, 2.5); if (s) { if (nav.harbourBuilt()) { const g = collision.groundAt(s.x - dx * 3.6, s.z - dz * 3.6, lvl + 3, { terrain: false }); if (g.y > lvl && g.y < lvl + 3) s.tie = [s.x - dx * 3.6, g.y + 0.3, s.z - dz * 3.6]; } spots.push(s); } }
    for (let row = 0; row < 3; row++) for (let k = -4; k <= 4; k++) {
      const lat = k * 3.0 + (row % 2) * 1.5; if (row === 0 && Math.abs(lat) < 1) continue;
      const s = find(lat, 2.5 + row * 6.5); if (s) spare.push(s);
    }
  }

  // ---------- fairway into the basin ----------
  let dock = null;
  if (nav.harbourBuilt() && spare.length) {
    const P = createDockPlanner(nav, W.harbour, Hb.basin);
    const T = Hb.tunnel.path, end = T[T.length - 1];
    const yaw = Hb.basin.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw), hx = Hb.basin.size[0] / 2, hz = Hb.basin.size[1] / 2;
    const w = (lx, lz) => [C[0] + lx * c + lz * s, C[1] - lx * s + lz * c];
    const rx = end[0] - C[0], rz = end[2] - C[1], lx = rx * c - rz * s, lz = rx * s + rz * c;
    // find the widest way through the side of the basin the tunnel meets
    const alongX = Math.abs(lx) / hx > Math.abs(lz) / hz, sg = Math.sign(alongX ? lx : lz), half = alongX ? hx : hz, span = alongX ? hz : hx;
    const at = (d, o) => (alongX ? w(sg * (half - d), o) : w(o, sg * (half - d)));
    let gate = alongX ? lz : lx, gs = -1e9; const o0 = gate;
    for (let o = -span + 3; o <= span - 3; o += 0.5) {
      let m = 1e9; for (let d = -6; d <= 8; d += 1.5) m = Math.min(m, P.clearAt(...at(d, o)));
      const sc = Math.min(m, 6) - Math.abs(o - o0) * 0.08; if (sc > gs) { gs = sc; gate = o; }
    }
    const pre = at(-8, gate), post = at(9, gate), hub = P.open(...at(16, gate), 8);
    const route = [...T.slice(2, -1).map((p) => [p[0], p[2]]).filter((p) => Math.hypot(p[0] - pre[0], p[1] - pre[1]) > 8), pre, post, hub];
    // approach each berth along its own axis
    for (const b of spare) {
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      let back = 0; while (back < 6 && P.clearAt(b.x - fx * (back + 1), b.z - fz * (back + 1)) > 1.1) back += 1;
      const way = P.path(hub[0], hub[1], b.x - fx * back, b.z - fz * back);
      b.way = way ? [...way.slice(1), [b.x, b.z]] : [[b.x, b.z]];
      b.reach = !!way;
    }
    spare.sort((a, b) => (b.reach - a.reach));
    dock = { planner: P, route, hub };
  }

  // ---------- shores ----------
  const shore = (place, from, toward, count, spacing = 4.5, reachR = 80) => {
    const mine = pub.filter((p) => !p.used && !inH(p) && Math.hypot(p.x - from[0], p.z - from[1]) < reachR);
    if (mine.length) { for (const p of mine) p.used = true; for (const p of mine.slice(0, count + 1)) spots.push(berth(p, p.yaw ?? Math.atan2(from[0] - p.x, from[1] - p.z), place)); return; }
    let dx = toward[0] - from[0], dz = toward[1] - from[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let n = 0;
    for (let k = 0; k < 24 && n < count; k++) {
      const lat = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * spacing * 0.6 + (n ? 0 : 0);
      const ox = from[0] - dz * lat, oz = from[1] + dx * lat;
      // find the waterline
      let d = -30; while (d < 80 && nav.depth(ox + dx * d, oz + dz * d) < 0) d += 0.5;
      if (d >= 80 || d <= -30) continue;
      const wx = ox + dx * d, wz = oz + dz * d;
      // local outward normal
      const e = 3, gx = nav.depth(wx + e, wz) - nav.depth(wx - e, wz), gz = nav.depth(wx, wz + e) - nav.depth(wx, wz - e), gl = Math.hypot(gx, gz);
      let nx = dx, nz = dz; if (gl > 1e-3) { nx = gx / gl + dx; nz = gz / gl + dz; const l2 = Math.hypot(nx, nz) || 1; nx /= l2; nz /= l2; }
      const yaw = Math.atan2(-nx, -nz) + R.range(-0.2, 0.2);
      for (let o = 1.5; o < 30; o += 0.5) {
        const x = wx + nx * o, z = wz + nz * o;
        if (!nav.fits(x, z, yaw, 0.3, 0.6)) continue;
        if (!free(x, z, spacing)) break;
        // stake on the beach ahead of the bow, or a pile standing in the shallows
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        let reach = 3.4; while (reach < 4.6 && nav.depth(x + fx * reach, z + fz * reach) > 0.05) reach += 0.3;
        const tx = x + fx * (reach + 0.4), tz = z + fz * (reach + 0.4);
        const ty = terrain.heightAt(tx, tz);
        const near = ty < lvl + 1.2 && ty > lvl - 1.2 && !spots.some((s) => s.tie && Math.hypot(s.tie[0] - tx, s.tie[2] - tz) < 2.5);
        spots.push({ x: x + nx * 0.4, z: z + nz * 0.4, yaw, place, stake: near, tie: near ? [tx, Math.max(ty, lvl - 0.2), tz] : null, ground: ty });
        n++; break;
      }
    }
  };
  const st = plan.station?.landing, r0 = plan.boatRoute.path[0];
  if (st) shore('landing', [st[0] + 14, st[2] + 14], [r0[0], r0[2]], 3, 5);
  const sw = plan.grounds?.shore_walk?.center || [-370, 70];
  shore('shore', [sw[0] + 22, sw[1]], [sw[0] + 30, sw[1] + 60], 2, 6, 160);
  shore('shore_west', pub.some((p) => p.used) ? [sw[0] + 30, sw[1]] : [sw[0] - 75, sw[1] + 5], pub.some((p) => p.used) ? [sw[0] + 38, sw[1] + 60] : [sw[0] - 75, sw[1] + 60], 1, 6, 0);
  // any other published berths elsewhere
  for (const p of pub) if (!p.used && !inH(p) && free(p.x, p.z, 2) && spots.length < 14) spots.push(berth(p, p.yaw ?? 0, 'other'));

  // holding area outside the mouth when the tunnel is not open
  const m = Hb.mouth.pos, md = W.harbour.mouthDir, outer = [];
  for (let row = 0; row < 6; row++) for (let k = -3; k <= 3; k++) {
    const back = 22 + row * 7, lat = k * 4.5 + (row % 2) * 2;
    const x = m[0] - md[0] * back - md[1] * lat, z = m[2] - md[1] * back + md[0] * lat, yaw = Math.atan2(md[0], md[1]) + R.range(-0.2, 0.2);
    if (nav.fits(x, z, yaw, 1)) outer.push({ x, z, yaw, place: 'mouth' });
  }
  return { spots, spare, outer, dock };
}
