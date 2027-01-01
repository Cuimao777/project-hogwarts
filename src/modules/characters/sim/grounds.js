// Adapts outdoor places to what the grounds and landscape teams actually built:
// spectators climb into the real stands, herbology moves inside the glasshouses, benches get used.
import { rng, TAU } from './util.js';
import { adaptCourts } from './courts.js';

const call = (o, f, ...a) => { try { return typeof o?.[f] === 'function' ? o[f](...a) : undefined; } catch { return undefined; } };
const key = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2);

export function adaptGrounds(P) {
  const S = P.env.services; if (!S) return;
  const G = S.get('grounds'), L = S.get('landscape');
  P.access = new Map();
  try { adaptCourts(P); } catch (e) { console.warn('[npcs] courts', e); }
  if (L?.treesNear) { try { avoidTrees(P, L); } catch (e) { console.warn('[npcs] trees', e); } }
  if (!G || G.placeholder) return;
  const place = (id) => call(G, 'getPlace', id) || G.places?.[id] || null;
  const seats = (c, r) => { const s = call(G, 'getSeats', c, r); return Array.isArray(s) ? s.filter((q) => q && (q.pos || q.position)) : []; };
  const C = P.col ? P.col.world || P.col : null;
  const attempt = (name, f) => { try { f(); } catch (e) { console.warn('[npcs] grounds ' + name, e); } };
  attempt('pitch', () => pitch(P, place('quidditch_pitch'), seats, C));
  attempt('greenhouses', () => greenhouses(P, place, C));
  attempt('benches', () => benches(P, seats));
  attempt('hut', () => {
    const p = P.map.get('hagrid_hut'), g = place('hagrid_hut');
    if (p && g?.door) p.door = g.door.slice();
  });
}

function avoidTrees(P, L) {
  for (const p of P.list) {
    if (p.room || !['lawn', 'flying', 'shore', 'courtyard', 'garden', 'paddock'].includes(p.kind)) continue;
    const T = (L.treesNear(p.center, p.radius + 10, { shrubs: true, limit: 400 }) || []).map((t) => { const q = t.position || t.pos; return q && [q[0], q[2], (t.shrub ? 0.8 : (t.trunkRadius || 0.4)) + 0.7]; }).filter(Boolean);
    if (!T.length) continue;
    const hit = (x, z, m = 0) => T.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + m) ** 2);
    const bad = new Set();
    for (const g of p.groups) if (hit(g.x, g.z, 0.8) || g.spots.some((s) => hit(s.x, s.z))) for (const s of g.spots) bad.add(s);
    for (const s of [...p.stands, ...p.seats]) if (!s.teacher && hit(s.x, s.z)) bad.add(s);
    if (!bad.size) continue;
    p.stands = p.stands.filter((s) => !bad.has(s)); p.seats = p.seats.filter((s) => !bad.has(s));
    p.groups = p.groups.filter((g) => !bad.has(g.spots[0]));
    if (p.ranked) { const keep = new Set(p.groups); p.ranked = p.ranked.filter((g) => keep.has(g)); }
    if (p.kind !== 'flying') p.cap = p.stands.length + p.seats.length;
  }
}

function access(P, s, via, fixed = true) { s.via = via; s.fixed = fixed; P.access.set(key(s.x, s.z), s); }
export function accessAt(P, pos) { if (!P.access || !P.access.size || !pos) return null; const s = P.access.get(key(pos[0], pos[2])); return s && Math.abs(s.y - pos[1]) < 0.5 ? s : null; }

function pitch(P, g, seats, C) {
  const p = P.map.get('quidditch_pitch');
  if (p?.field && Array.isArray(g?.hoops)) {
    const f = p.field;
    f.hoops = g.hoops.filter((q) => q && q.position).map((q) => { const [u, v] = f.F.l(q.position[0], q.position[2]); return { u, v, h: q.position[1] - f.y, r: q.radius || 2.5, pos: [q.position[0], q.position[1], q.position[2]] }; });
  }
  if (!p || !g?.stands?.length) return;
  const f = p.field, T = P.terrain;
  const all = seats([f.x, f.y, f.z], 140).map((s) => ({ pos: s.pos || s.position, yaw: s.yaw || 0, h: s.height ?? 0.45, house: s.house || null }));
  const ramps = C ? C.query([f.x - 140, f.y - 20, f.z - 140], [f.x + 140, f.y + 40, f.z + 140], 9).filter((c) => c.type === 'ramp') : [];
  const R = rng('npcs:stands');
  const grand = [];
  const ground = (x, z) => [x, T.heightAt(x, z), z];
  for (const st of g.stands) {
    const o = st.position || st.pos; if (!o) continue;
    const fx = Math.sin(st.yaw), fz = Math.cos(st.yaw), rx = fz, rz = -fx;
    const loc = (q) => [(q[0] - o[0]) * rx + (q[2] - o[2]) * rz, (q[0] - o[0]) * fx + (q[2] - o[2]) * fz];
    const W = (u, y, v) => [o[0] + rx * u + fx * v, y, o[2] + rz * u + fz * v];
    const mine = all.filter((s) => { if (s.used || s.pos[1] < o[1] - 0.5) return false; const [u, v] = loc(s.pos); return Math.abs(u) < 13 && v < 1 && v > -13 && Math.abs(Math.sin(s.yaw - st.yaw)) < 0.05; });
    if (mine.length < 4) continue;
    // the zig-zag stair behind the stand
    const fl = ramps.map((c) => {
      const lo = [c.center[0] - c.cos * c.half[0], c.min[1], c.center[2] + c.sin * c.half[0]], hi = [c.center[0] + c.cos * c.half[0], c.max[1], c.center[2] - c.sin * c.half[0]];
      return { lo, hi, l: loc(c.center) };
    }).filter((r) => Math.abs(r.l[0]) < 14 && r.l[1] < 0 && r.l[1] > -22 && r.hi[1] < o[1] + 1).sort((a, b) => a.lo[1] - b.lo[1]);
    let half = 0, back = 0; for (const s of mine) { const [u, v] = loc(s.pos); half = Math.max(half, Math.abs(u)); back = Math.min(back, v); }
    let climb = null;
    if (fl.length && Math.abs(fl[fl.length - 1].hi[1] - o[1]) < 1) {
      climb = [];
      const ext = (a, b, d) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [b[0] + (dx / l) * d, b[1], b[2] + (dz / l) * d]; };
      const f0 = fl[0], foot = ext(f0.hi, f0.lo, 1.2);
      // walk round the outside of the tower to the foot of the stair
      const [fu, fv] = loc(foot), side = (fu < 0 ? -1 : 1) * (half + 5.5);
      climb.push(ground(...xz(W(side, 0, 3))), ground(...xz(W(side, 0, fv - 3.5))), ground(...xz(W(fu + Math.sign(side) * 1.5, 0, fv - 3.5))), ground(foot[0], foot[2]));
      fl.forEach((r, i) => { climb.push(r.lo, r.hi); const land = ext(r.lo, r.hi, 0.8); climb.push(land); if (fl[i + 1]) climb.push(ext(fl[i + 1].hi, fl[i + 1].lo, 0.8)); });
      const [tu] = loc(climb[climb.length - 1]);
      climb.push(W(tu, fl[fl.length - 1].hi[1], back - 0.2));
    }
    if (!climb) continue;
    const top = climb[climb.length - 1], [tu] = loc(top);
    const rec = { house: mine[0].house, spots: [], o, yaw: st.yaw, n: 0 };
    // the supplied seats sample each terrace; fill the whole row
    const rows = new Map();
    for (const s of mine) { const [u, v] = loc(s.pos), k = Math.round(s.pos[1] * 4); let r = rows.get(k); if (!r) rows.set(k, (r = { y: s.pos[1], v, u0: u, u1: u, s })); r.u0 = Math.min(r.u0, u); r.u1 = Math.max(r.u1, u); }
    for (const r of rows.values()) {
      const s = r.s, lane = W(tu, r.y, r.v + 0.3), path = [...climb, lane];
      const u0 = Math.min(r.u0, -half) - 0.3, u1 = Math.max(r.u1, half) + 0.3;
      for (let u = u0 + R() * 0.4; u <= u1; u += 0.68 + R() * 0.22) {
        if (R() < 0.12) continue;
        // most spectators stand to watch; some sit
        const sit = R() < 0.18;
        const q = W(u, r.y, sit ? r.v : r.v + 0.3);
        const sp = P.spot(p, q[0], q[1], q[2], s.yaw + (R() - 0.5) * 0.25, sit ? 'bench' : 'stand', { height: sit ? s.h : 0, house: s.house });
        sp.crowd = true; sp.grand = rec; sp.row = r.y - o[1];
        access(P, sp, path);
        rec.spots.push(sp);
      }
    }
    // a row leaning on the front rail, where they read best from the pitch
    for (let u = -half; u <= half; u += 0.75) {
      if (R() < 0.25) continue;
      const q = W(u + (R() - 0.5) * 0.2, o[1], -0.25);
      const sp = P.spot(p, q[0], q[1], q[2], st.yaw + (R() - 0.5) * 0.3, 'stand', { house: mine[0].house });
      sp.crowd = true; sp.grand = rec; sp.row = -1.5; access(P, sp, [...climb, W(tu, o[1], -0.6)]); rec.spots.push(sp);
    }
    for (const s of mine) s.used = true;
    for (const s of rec.spots) s.pri = s.row * 0.6 + R() * 3;
    rec.spots.sort((a, b) => a.pri - b.pri);
    grand.push(rec);
  }
  if (!grand.length) return;
  p.grand = grand;
  // ground crowd stands behind the touchline rail
  p.stands = p.stands.filter((s) => !s.crowd || s.grand);
  p.crowd = [];
  let ca = 0;
  for (let i = 0; i < 240; i++) {
    // loose knots of friends along the rail
    if (i % 8 === 0) ca = (i / 240) * TAU + R() * 0.1;
    const a = ca + ((i % 8) % 5) * 0.012 + R() * 0.006, off = 5.0 + (i % 8 >= 5 ? 1.0 : 0) + R() * 0.5;
    const [x, z] = f.F.w(Math.cos(a) * (f.hl + off), Math.sin(a) * (f.hw + off));
    const y = T.heightAt(x, z);
    if (P._blocked(x, y, z, 0.5)) continue;
    const s = P.spot(p, x, y, z, f.F.yaw(-Math.cos(a) * 0.6, -Math.sin(a)), 'stand'); s.crowd = true; p.crowd.push(s);
  }
  p.cap = 600;
}
const xz = (q) => [q[0], q[2]];

/** Seat for a spectator in the stands. */
export function grandSeat(P, p, a, near, rnd) {
  if (!p.grand) return null;
  if (near?.grand) { let best = null, bd = 30; for (const s of near.grand.spots) { if (s.owner) continue; const d = (s.x - near.x) ** 2 + (s.z - near.z) ** 2 + (s.y - near.y) ** 2 * 4; if (d < bd) { bd = d; best = s; } } if (best) return take(p, best, a); }
  const want = a.p.isStaff ? null : a.p.house;
  let L = p.grand.filter((g) => g.house === want); if (!L.length) L = p.grand;
  // fill a few stands properly so that they look busy; with a focus, those nearest it
  if (p.grandFocus) { const F = p.grandFocus, d = (g) => Math.hypot(g.o[0] - F[0], g.o[2] - F[2]); L = p.grand.slice().sort((x, y) => d(x) - d(y)); rnd = 0; }
  for (let k = 0; k < L.length; k++) { const g = L[(Math.floor(rnd * rnd * rnd * L.length) + k) % L.length]; const s = g.spots.find((q) => !q.owner); if (s) return take(p, s, a); }
  for (const g of p.grand) { const s = g.spots.find((q) => !q.owner); if (s) return take(p, s, a); }
  return null;
}
const take = (p, s, a) => { s.owner = a; p.used++; return s; };

function greenhouses(P, place, C) {
  const GH = P.plan.grounds.greenhouses; if (!GH?.houses || !C) return;
  const GF = P._frame({ center: GH.center, yaw: GH.yaw, size: [10, 10] });
  const T = P.terrain, R = rng('npcs:gh2');
  const gp = (x, z) => [x, T.heightAt(x, z), z];
  for (const h of GH.houses) {
    const p = P.map.get(h.id), g = place(h.id);
    if (!p || !g?.door || !g.inside) continue;
    const F = P._frame({ center: h.center, yaw: h.yaw, size: h.size });
    const y0 = g.inside[1];
    const cols = C.query([h.center[0] - 20, y0 - 0.5, h.center[1] - 20], [h.center[0] + 20, y0 + 1.5, h.center[1] + 20], 9).filter((c) => c.type === 'box' && c.max[1] > y0 + 0.25 && c.max[1] < y0 + 1.4 && c.min[1] < y0 + 0.3);
    const B = [];
    for (const c of cols) { const [lx, lz] = F.l(c.center[0], c.center[2]); if (Math.abs(lx) > F.hx || Math.abs(lz) > F.hz) continue; B.push({ x0: lx - c.half[0], x1: lx + c.half[0], z0: lz - c.half[2], z1: lz + c.half[2], top: c.max[1] - y0 }); }
    if (B.length < 2) continue;
    const node = P.router.nodes[p.node]; if (!node) continue;
    // approach along the path behind (or in front of) the row of houses
    const [nx, nz] = GF.l(node.x, node.z);
    const [, hz] = GF.l(h.center[0], h.center[1]);
    const end = nz > hz + 5 ? 1 : -1;
    const lane = hz + end * (F.hz + 8);
    const [dx] = GF.l(...F.w(0, end * F.hz));
    const approach = [gp(...GF.w(nx, lane)), gp(...GF.w(dx, lane)), gp(...F.w(0, end * (F.hz + 1.5))), null];
    const W = (x, z) => { const [a, b] = F.w(x, z); return [a, y0, b]; };
    approach.pop();
    const free = (x, z, m = 0.3) => Math.abs(x) < F.hx - 0.5 && Math.abs(z) < F.hz - 0.5 && !B.some((b) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
    const spots = [];
    for (const b of B) {
      if (b.z1 - b.z0 < 3) continue;
      for (const sd of [-1, 1]) {
        const x = sd > 0 ? b.x1 + 0.42 : b.x0 - 0.42;
        for (let z = b.z0 + 0.5; z < b.z1 - 0.3; z += 1.15) {
          const zz = z + (R() - 0.5) * 0.3;
          if (!free(x, zz, 0.25) || spots.some((s) => Math.hypot(s[0] - x, s[1] - zz) < 0.7)) continue;
          spots.push([x, zz, -sd, b.top]);
        }
      }
    }
    if (spots.length < 12) continue;
    // keep an even spread when there are too many
    const keep = spots.filter((_, i) => spots.length <= 44 || (i * 44) % spots.length < 44);
    p.stands = []; p.seats = []; p.groups = [];
    const entryZ = end * (F.hz - 1.6);
    const mid = B.filter((b) => b.x0 < 0.2 && b.x1 > -0.2);
    const clearZ = (sd) => { const m = mid.filter((b) => Math.sign(b.z0 + b.z1) === sd); if (!m.length) return entryZ; return sd > 0 ? Math.min(entryZ, Math.max(...m.map((b) => b.z1)) + 0.8) : Math.max(entryZ, Math.min(...m.map((b) => b.z0)) - 0.8); };
    const cz = clearZ(end);
    const cross = (x) => [...approach, W(0, cz), W(x, cz)];
    for (const [x, z, face, top] of keep) {
      const q = W(x, z); const s = P.spot(p, q[0], q[1], q[2], F.yaw(face, 0) + (R() - 0.5) * 0.5, 'stand');
      if (top > 0.6) s.work = Math.min(1.05, Math.max(0.75, top + 0.1)); // hands at the potting bench
      const ax = x - face * 0.25; access(P, s, cross(free(ax, z, 0.2) ? ax : x));
    }
    const tz = free(0, 0, 0.4) ? 0 : cz;
    const tq = W(0, tz); p.teacher = P.spot(p, tq[0], tq[1], tq[2], F.yaw(0, end), 'stand'); p.teacher.teacher = true;
    access(P, p.teacher, cross(keep[0][0]).concat([W(keep[0][0], tz)]));
    p.center = [h.center[0], y0, h.center[1]]; p.glass = true; p.cap = keep.length;
  }
}

function benches(P, seats) {
  for (const p of P.list) {
    if (p.room || !['courtyard', 'lawn', 'shore', 'hut'].includes(p.kind)) continue;
    const L = seats(p.center, Math.min(p.radius + 8, 70));
    let n = 0;
    for (const s of L) {
      const q = s.pos || s.position; if (Math.abs(q[1] - P.terrain.heightAt(q[0], q[2])) > 1.2 || n > 40) continue;
      const sp = P.spot(p, q[0], q[1], q[2], s.yaw || 0, s.kind || 'bench', { height: s.height ?? 0.45 }); sp.fixed = true; sp.real = true; n++;
    }
    p.cap += n;
  }
}
