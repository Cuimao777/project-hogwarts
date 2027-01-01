// Deterministic placement of portraits, armour and the Room of Requirement fittings.
// Depends on the master plan only, so sibling teams see stable slots.
import { rng, hashString, clamp } from '../../engine/math.js';
import { roomOwner } from '../../world/ownership.js';

// Frame catalogue. w,h = canvas (inner) size in metres; border = frame width; crest = extra height above.
export const FRAMES = [
  { id: 'rect_s', shape: 'rect', w: 0.62, h: 0.8, border: 0.1, style: 'gilt', crest: 0 },
  { id: 'rect_m', shape: 'rect', w: 0.95, h: 1.22, border: 0.14, style: 'baroque', crest: 0 },
  { id: 'rect_l', shape: 'rect', w: 1.35, h: 1.75, border: 0.18, style: 'baroque', crest: 0.22 },
  { id: 'rect_xl', shape: 'rect', w: 1.9, h: 2.5, border: 0.24, style: 'baroque', crest: 0.3 },
  { id: 'oval_s', shape: 'oval', w: 0.62, h: 0.8, border: 0.1, style: 'gilt', crest: 0 },
  { id: 'oval_m', shape: 'oval', w: 0.95, h: 1.22, border: 0.14, style: 'baroque', crest: 0.16 },
  { id: 'arch_m', shape: 'arch', w: 0.9, h: 1.25, border: 0.13, style: 'oak', crest: 0 },
  { id: 'arch_l', shape: 'arch', w: 1.3, h: 1.8, border: 0.17, style: 'gilt', crest: 0 },
  { id: 'gothic_l', shape: 'gothic', w: 1.15, h: 1.9, border: 0.16, style: 'oak', crest: 0.12 },
  { id: 'oct_m', shape: 'octagon', w: 0.95, h: 1.2, border: 0.13, style: 'ebony', crest: 0 },
  { id: 'ebony_m', shape: 'rect', w: 0.95, h: 1.22, border: 0.13, style: 'ebony', crest: 0 },
  { id: 'oak_l', shape: 'rect', w: 1.3, h: 1.7, border: 0.17, style: 'oak', crest: 0.14 },
  { id: 'wide_m', shape: 'rect', w: 1.6, h: 1.15, border: 0.14, style: 'gilt', crest: 0 },
  { id: 'wide_l', shape: 'rect', w: 2.3, h: 1.6, border: 0.19, style: 'baroque', crest: 0.2 },
  { id: 'round_s', shape: 'oval', w: 0.8, h: 0.8, border: 0.12, style: 'baroque', crest: 0 },
  { id: 'rect_grand', shape: 'arch', w: 2.1, h: 2.75, border: 0.24, style: 'baroque', crest: 0.2 },
];
for (const f of FRAMES) { f.W = +(f.w + 2 * f.border).toFixed(3); f.H = +(f.h + 2 * f.border + f.crest).toFixed(3); }
const F = Object.fromEntries(FRAMES.map((f, i) => [f.id, i]));
const SETS = {
  small: ['rect_s', 'oval_s', 'round_s', 'rect_s'],
  mid: ['rect_m', 'oval_m', 'arch_m', 'oct_m', 'ebony_m', 'rect_m', 'wide_m'],
  large: ['rect_l', 'arch_l', 'gothic_l', 'oak_l', 'rect_l', 'wide_l'],
  grand: ['rect_xl', 'rect_grand', 'wide_l', 'rect_xl'],
};

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;

/** Walls of a room as segments with inward normals. u runs along the segment. */
export function roomWalls(plan, room) {
  const walls = [];
  const mk = (ax, az, bx, bz, i) => {
    const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
    let nx = -tz, nz = tx;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if ((room.center[0] - mx) * nx + (room.center[1] - mz) * nz < 0) { nx = -nx; nz = -nz; }
    walls.push({ i, ax, az, tx, tz, nx, nz, len, blocks: [], room });
  };
  if (room.shape === 'round') {
    const n = Math.max(12, Math.round((2 * Math.PI * room.radius) / 3.2));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, R = room.radius;
      mk(room.center[0] + Math.cos(a0) * R, room.center[1] + Math.sin(a0) * R, room.center[0] + Math.cos(a1) * R, room.center[1] + Math.sin(a1) * R, i);
    }
  } else {
    const fp = room.footprint;
    for (let i = 0; i < fp.length; i++) { const a = fp[i], b = fp[(i + 1) % fp.length]; mk(a[0], a[1], b[0], b[1], i); }
  }
  return walls;
}
const proj = (w, x, z) => { const dx = x - w.ax, dz = z - w.az; return { u: dx * w.tx + dz * w.tz, d: dx * w.nx + dz * w.nz }; };
export const wallPoint = (w, u, y, d = 0) => [w.ax + w.tx * u + w.nx * d, y, w.az + w.tz * u + w.nz * d];

function nearestWall(walls, x, z) {
  let best = null, bd = Infinity;
  for (const w of walls) {
    const p = proj(w, x, z), uc = clamp(p.u, 0, w.len);
    const d = Math.hypot(p.u - uc, p.d);
    if (d < bd) { bd = d; best = { w, u: p.u, d: p.d, dist: d }; }
  }
  return best;
}

/** Collect blocked rectangles on every wall of a room. */
export function analyseRoom(plan, room) {
  const walls = roomWalls(plan, room);
  const G = plan.geom;
  const isWell = room.id === 'stair_well';
  const ids = new Set([room.id]);
  if (isWell) for (const r of plan.rooms) if (r.parent === room.id) ids.add(r.id);
  const block = (w, u0, u1, y0, y1, why) => w.blocks.push({ u0, u1, y0, y1, why });

  // doors
  for (const d of plan.doors) {
    const inA = ids.has(d.a), inB = ids.has(d.b);
    if (!inA && !inB) continue;
    const pts = d.via && d.via.length ? (inA ? [d.via[0], d.via[1] || d.pos] : [d.via[d.via.length - 1], d.via[d.via.length - 2] || d.pos]) : [d.pos];
    let p = pts[0];
    // where does the connection cross the boundary?
    if (pts[1] && G.shapeSDF(room, p[0], p[2]) < -0.2) {
      const q = pts[1], L = Math.hypot(q[0] - p[0], q[2] - p[2]);
      for (let s = 0; s <= L; s += 0.2) { const x = p[0] + ((q[0] - p[0]) * s) / L, z = p[2] + ((q[2] - p[2]) * s) / L; if (G.shapeSDF(room, x, z) > -0.1) { p = [x, p[1], z]; break; } }
    }
    const other = plan.roomById[inA ? d.b : d.a];
    const margin = d.kind === 'open' ? 0.4 : d.auto || d.exterior || d.via ? 1.1 : d.width > 3 ? 1.0 : 0.7;
    const hw = d.width / 2 + margin;
    const top = d.kind === 'open' ? room.y + room.height + 1 : p[1] + d.height + 0.7;
    const hit = nearestWall(walls, p[0], p[2]);
    for (const w of walls) {
      const q = proj(w, p[0], p[2]);
      const near = Math.abs(q.d) < (room.shape === 'round' ? 3 : 0.6) && q.u > -hw && q.u < w.len + hw;
      if (w === hit.w || (near && room.shape !== 'round' && Math.abs(q.d) < 0.6) || (room.shape === 'round' && Math.hypot(q.u - w.len / 2, q.d) < hw + 1)) {
        block(w, q.u - hw, q.u + hw, p[1] - 1, top, 'door');
      }
      // auto doors whose point lies off the wall: the builder may snap to another wall
      if ((d.auto || d.via) && other && w !== hit.w && Math.abs(q.d) < 4 && q.u > -1 && q.u < w.len + 1) block(w, q.u - hw, q.u + hw, p[1] - 1, top, 'door');
    }
  }
  // windows (own and any other window piercing this wall)
  for (const win of plan.windows) {
    if (win.pos[1] + win.height / 2 < room.y || win.pos[1] - win.height / 2 > room.y + room.height) continue;
    const reach = (win.depth || 1.5) + 2.5;
    if (win.pos[0] < room.bounds.min[0] - reach || win.pos[0] > room.bounds.max[0] + reach || win.pos[2] < room.bounds.min[2] - reach || win.pos[2] > room.bounds.max[2] + reach) continue;
    for (const w of walls) {
      const facing = -(win.normal[0] * w.nx + win.normal[2] * w.nz);
      if (facing < (room.shape === 'round' ? 0.8 : 0.7)) continue;
      const q = proj(w, win.pos[0], win.pos[2]);
      if (q.d > 1.5 || q.d < -reach - (ids.has(win.room) ? 1.5 : 0)) continue;
      const hw = win.width / 2 + 0.55;
      if (q.u < -hw || q.u > w.len + hw) continue;
      block(w, q.u - hw, q.u + hw, win.pos[1] - win.height / 2 - 0.4, win.pos[1] + win.height / 2 + 0.5, 'window');
    }
  }
  // stairs
  for (const s of plan.stairs) {
    for (const f of s.flights) {
      const touches = ids.has(f.a) || ids.has(f.b) || s.alternates.some((a) => ids.has(a));
      const path = [f.from, ...(f.via || []), f.to];
      const ymin = Math.min(f.from[1], f.to[1]), ymax = Math.max(f.from[1], f.to[1]);
      if (ymax < room.y - 1 || ymin > room.y + room.height) continue;
      if (!touches) {
        // flights of other rooms passing through this volume
        const mx = (f.from[0] + f.to[0]) / 2, mz = (f.from[2] + f.to[2]) / 2;
        if (s.inWell || G.shapeSDF(room, mx, mz) > 1) continue;
      }
      const run = Math.hypot(f.to[0] - f.from[0], f.to[2] - f.from[2]);
      const vertical = run < 3 || s.kind === 'spiral' || s.kind === 'escalator' || s.kind === 'swivel';
      for (let k = 0; k < path.length - 1; k++) {
        const a = path[k], b = path[k + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const n = Math.max(1, Math.ceil(L / 0.5));
        for (let i = 0; i <= n; i++) {
          const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
          if (y < room.y - 3 || y > room.y + room.height + 1) continue;
          for (const w of walls) {
            const q = proj(w, x, z);
            const reach = s.width / 2 + (isWell ? 1.0 : vertical ? 3.2 : 2.6);
            if (Math.abs(q.d) > reach) continue;
            const hw = vertical ? s.width / 2 + 2.2 : isWell ? 0.8 : s.width / 2 + 1.2;
            if (q.u < -hw || q.u > w.len + hw) continue;
            if (isWell) block(w, q.u - hw, q.u + hw, y - 1.4, y + 2.6, 'stair');
            else if (vertical) block(w, q.u - hw, q.u + hw, room.y - 1, room.y + room.height + 1, 'stair');
            else block(w, q.u - hw, q.u + hw, Math.min(y, room.y) - 1, Math.max(y + 3.2, room.y + (room.height > 8 ? 0 : room.height + 1)), 'stair');
          }
        }
      }
      // end points of flights that leave through a wall
      if (!isWell) for (const [e, rid] of [[f.from, f.a], [f.to, f.b]]) {
        if (!ids.has(rid)) continue;
        const hit = nearestWall(walls, e[0], e[2]);
        if (hit.dist < 4) { const hw = s.width / 2 + (s.hero ? 3 : 1.5); block(hit.w, hit.u - hw, hit.u + hw, e[1] - 1, e[1] + (s.hero ? 7 : 4.5), 'stair'); }
      }
    }
  }
  // overlapping rooms of other buildings
  if (room.shape !== 'round') {
    const others = plan.rooms.filter((o) => o !== room && !o.virtual && !o.magical && !o.runtime && o.bounds.min[0] < room.bounds.max[0] && o.bounds.max[0] > room.bounds.min[0] &&
      o.bounds.min[2] < room.bounds.max[2] && o.bounds.max[2] > room.bounds.min[2] && o.y < room.y + room.height - 0.5 && o.y + o.height > room.y + 0.5);
    if (others.length) for (const w of walls) for (let u = 0.25; u < w.len; u += 0.5) {
      const p = wallPoint(w, u, 0, 0.6);
      for (const o of others) if (G.shapeSDF(o, p[0], p[2]) < -0.2) block(w, u - 0.6, u + 0.6, o.y - 0.5, o.y + o.height + 0.5, 'overlap');
    }
  }
  return walls;
}

const free = (w, u0, u1, y0, y1, edge = 0.5) => {
  if (u0 < edge || u1 > w.len - edge) return false;
  for (const b of w.blocks) if (u1 > b.u0 && u0 < b.u1 && y1 > b.y0 && y0 < b.y1) return false;
  return true;
};

/** Resolve the RoR door and tapestry against the actual openings in ror_corridor. */
export function resolveRequirement(plan) {
  const Q = plan.requirement, room = plan.room(Q.corridor);
  const walls = analyseRoom(plan, room);
  const doorHit = nearestWall(walls, Q.door.pos[0], Q.door.pos[2]);
  const tapHit = nearestWall(walls, Q.tapestry.pos[0], Q.tapestry.pos[2]);
  const dw = doorHit.w, tw = tapHit.w;
  // clear intervals ignoring our generous margins: recompute from raw doors
  const raw = (w) => {
    const out = [];
    for (const d of plan.doorsOf(room.id)) { const q = proj(w, d.pos[0], d.pos[2]); if (Math.abs(q.d) < 1) out.push([q.u - d.width / 2, q.u + d.width / 2]); }
    return out;
  };
  const clearAt = (iv, w, u, hw) => u - hw > 0.3 && u + hw < w.len - 0.3 && iv.every(([a, b]) => u + hw <= a || u - hw >= b);
  const slide = (iv, w, u0, hw) => { for (let k = 0; k < 200; k++) for (const s of [-1, 1]) { const u = u0 + s * k * 0.1; if (clearAt(iv, w, u, hw)) return u; } return u0; };
  const div = raw(dw), tiv = raw(tw);
  // Door keeps the plan position unless an opening crowds it.
  const doorW = 2.6, doorH = 4.0;
  let du = slide(div, dw, doorHit.u, doorW / 2 + 0.55);
  let tapW = 5.6, tapH = 3.5, tapY = 2.55;
  let tu = slide(tiv, tw, tapHit.u, tapW / 2 + 0.7);
  // Vaulted corridors are divided into roughly square bays; sit both fittings in the middle of a bay.
  const span = Math.min(...(room.size || [5, 5]));
  if (room.tags?.includes('arched') && span >= 3.5 && span < 9) {
    const bays = (w) => { const n = Math.max(1, Math.round(w.len / Math.max(span, 4.6))); return { n, b: w.len / n }; };
    const snap = (iv, w, u0, hw) => {
      const { n, b } = bays(w); let best = null;
      for (let i = 0; i < n; i++) { const u = (i + 0.5) * b; if (clearAt(iv, w, u, hw) && (best === null || Math.abs(u - u0) < Math.abs(best - u0) - 1e-6)) best = u; }
      return best;
    };
    const d2 = snap(div, dw, doorHit.u, doorW / 2 + 0.6);
    if (d2 !== null && Math.abs(d2 - doorHit.u) < 6) du = d2;
    const b = bays(tw).b, w2 = Math.min(tapW, b - 1.3);
    if (w2 > 3) {
      const t2 = snap(tiv, tw, d2 !== null && tw !== dw ? proj(tw, ...((p) => [p[0], p[2]])(wallPoint(dw, du, 0))).u : tapHit.u, w2 / 2 + 0.5);
      if (t2 !== null) { tu = t2; tapW = w2; tapH = w2 / 1.6; tapY = 0.95 + tapH / 2; }
    }
  }
  const dp = wallPoint(dw, du, room.y), tp = wallPoint(tw, tu, room.y + tapY);
  return {
    room: room.id,
    door: { pos: dp.map(r3), normal: [dw.nx, 0, dw.nz], yaw: Math.atan2(dw.nx, dw.nz), width: doorW, height: doorH, planPos: Q.door.pos },
    tapestry: { pos: tp.map(r3), normal: [tw.nx, 0, tw.nz], yaw: Math.atan2(tw.nx, tw.nz), width: tapW, height: tapH, planPos: Q.tapestry.pos },
    pacing: Q.pacing,
  };
}

export function computeLayout(plan) {
  const R = rng('enchanted-layout-v1');
  const portraits = [], armour = [];
  const req = resolveRequirement(plan);
  const cache = new Map();
  const wallsOf = (room) => { if (!cache.has(room.id)) cache.set(room.id, analyseRoom(plan, room)); return cache.get(room.id); };

  const addPortrait = (room, w, u, yc, fi, extra = {}) => {
    const f = FRAMES[fi];
    w.blocks.push({ u0: u - f.W / 2 - 0.12, u1: u + f.W / 2 + 0.12, y0: yc - f.H / 2 - 0.12, y1: yc + f.H / 2 + 0.12, why: 'portrait' });
    const p = wallPoint(w, u, yc);
    portraits.push({ id: `portrait_${String(portraits.length + 1).padStart(3, '0')}`, room: room.id, pos: p.map(r3), normal: [r3(w.nx), 0, r3(w.nz)], width: f.W, height: f.H,
      yaw: Math.atan2(w.nx, w.nz), frame: fi, wall: `${room.id}:${w.i}`, u, floorY: extra.floorY ?? room.y, theme: extra.theme || 'general', lightGroup: room.lightGroup });
  };
  const addArmour = (room, w, u, extra = {}) => {
    const d = extra.d ?? 0.55;
    w.blocks.push({ u0: u - 0.75, u1: u + 0.75, y0: room.y - 1, y1: room.y + 3.0, why: 'armour' });
    const p = wallPoint(w, u, room.y, d), wp = wallPoint(w, u, room.y);
    armour.push({ id: `armour_${String(armour.length + 1).padStart(2, '0')}`, room: room.id, pos: p.map(r3), normal: [r3(w.nx), 0, r3(w.nz)], width: 1.1, height: 2.7,
      yaw: Math.atan2(w.nx, w.nz), wallPos: wp.map(r3), variant: extra.variant ?? (hashString(room.id + u.toFixed(1)) % 4), patrol: !!extra.patrol });
  };
  const fits = (w, u, yc, fi, edge) => { const f = FRAMES[fi]; return free(w, u - f.W / 2, u + f.W / 2, yc - f.H / 2, yc + f.H / 2, edge); };
  const pickFit = (w, u, y0, y1, sets, edge, align = 'mid') => {
    for (const set of sets) {
      const list = SETS[set]; const k0 = R.int(0, list.length - 1);
      for (let k = 0; k < list.length; k++) {
        const fi = F[list[(k0 + k) % list.length]], f = FRAMES[fi];
        if (f.H > y1 - y0) continue;
        const yc = align === 'bottom' ? y0 + f.H / 2 : align === 'top' ? y1 - f.H / 2 : (y0 + y1) / 2 + R.range(-0.5, 0.5) * Math.min(0.3, y1 - y0 - f.H);
        if (fits(w, u, yc, fi, edge)) return { fi, yc };
      }
    }
    return null;
  };

  // ---- reserve RoR fittings
  {
    const room = plan.room(req.room), walls = wallsOf(room);
    for (const [o, hw] of [[req.door, 3.6], [req.tapestry, req.tapestry.width / 2 + 0.6]]) {
      const h = nearestWall(walls, o.pos[0], o.pos[2]);
      h.w.blocks.push({ u0: h.u - hw, u1: h.u + hw, y0: room.y - 1, y1: room.y + 10, why: 'ror' });
    }
  }

  // ================================================================ ARMOUR first (fewer, floor-bound)
  const armourSpots = (room, count, { spacing = 5, patrol = 0, prefer = null, d } = {}) => {
    const walls = wallsOf(room).slice().sort((a, b) => b.len - a.len || a.i - b.i);
    const cands = [];
    for (const w of walls) {
      if (w.len < 3) continue;
      for (let u = 1.2; u < w.len - 1.2; u += 0.4) if (free(w, u - 0.8, u + 0.8, room.y, room.y + 2.8, 0.6)) cands.push({ w, u, s: (prefer ? prefer(w, u) : 0) + R() });
    }
    cands.sort((a, b) => b.s - a.s);
    const placed = [];
    for (const c of cands) {
      if (placed.length >= count) break;
      const p = wallPoint(c.w, c.u, room.y);
      if (placed.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < spacing)) continue;
      placed.push(p);
      addArmour(room, c.w, c.u, { patrol: placed.length <= patrol, d });
    }
    return placed.length;
  };
  {
    const g = plan.room('armour_gallery');
    if (g) {
      const walls = wallsOf(g);
      let n = 0;
      for (const w of walls) {
        const step = 3.1, k = Math.floor((w.len - 1.6) / step);
        for (let i = 0; i < k; i++) {
          const u = w.len / 2 + (i - (k - 1) / 2) * step;
          // suits may stand in front of window piers; only doors matter at this density, but keep window centres clear
          const blocked = w.blocks.some((b) => b.why !== 'window' && u + 0.7 > b.u0 && u - 0.7 < b.u1) || w.blocks.some((b) => b.why === 'window' && Math.abs(u - (b.u0 + b.u1) / 2) < 0.9);
          if (blocked) continue;
          addArmour(g, w, u, { d: 0.7, variant: n % 4, patrol: n === 3 || n === 9 }); n++;
        }
      }
    }
    const eh = plan.room('entrance_hall');
    if (eh) {
      // a pair flanking the front doors
      const walls = wallsOf(eh), fd = plan.door('front_doors');
      if (fd) {
        const h = nearestWall(walls, fd.pos[0], fd.pos[2]);
        for (const s of [-1, 1]) for (let k = 0; k < 20; k++) {
          const u = h.u + s * (fd.width / 2 + 1.9 + k * 0.3);
          if (free(h.w, u - 0.6, u + 0.6, eh.y, eh.y + 2.6, 0.8)) { addArmour(eh, h.w, u, { d: 0.8, variant: 1 }); break; }
        }
      }
    }
    const keepCorr = plan.rooms.filter((r) => r.tags.includes('armour') && r.id !== req.room && !r.runtime);
    let pat = 0;
    for (const r of keepCorr) {
      const long = Math.max(...r.size) > 35;
      const patrol = (r.floor === 0 && r.id.endsWith('corr_n')) || (r.floor === 2 && r.id.endsWith('corr_s')) || (r.floor === 4 && r.id.endsWith('corr_w')) || (r.floor === 6 && r.id.endsWith('corr_e')) ? 1 : 0;
      pat += patrol;
      if (patrol || long || r.floor % 2 === 0) armourSpots(r, long && r.floor < 4 ? 2 : 1, { spacing: 12, patrol });
    }
    for (const id of ['armoury.G.corr', 'armoury.1.corr', 'charms_corridor', 'east_wing_corridor', 'north_range.3.corr', 'keep.G.vestibule']) {
      const r = plan.room(id); if (r) armourSpots(r, id.startsWith('armoury') ? 3 : 2, { spacing: 9, patrol: id === 'armoury.G.corr' ? 1 : 0, d: 0.5 });
    }
  }

  // ================================================================ PORTRAITS
  // ---- stair well: salon hang up every storey
  const well = plan.room('stair_well');
  if (well) {
    const walls = wallsOf(well);
    const levels = Math.floor(well.height / plan.storey);
    for (let l = 0; l < levels; l++) {
      const y = well.y + l * plan.storey;
      const y0 = y + 1.25, y1 = y + plan.storey - 1.0;
      for (const w of walls) {
        if (l >= 12 && (w.i + l) % 2) continue;
        // choose cluster anchors along the wall
        const anchors = [];
        for (let u = 2.5; u < w.len - 2.5; u += 0.5) if (free(w, u - 0.7, u + 0.7, y0, y0 + 2.0, 1.2)) anchors.push(u);
        if (!anchors.length) continue;
        let placed = 0;
        const nClusters = 1;
        for (let c = 0; c < nClusters; c++) {
          const seg = anchors.filter((u) => (nClusters === 1 ? true : c === 0 ? u < w.len / 2 : u >= w.len / 2));
          if (!seg.length) continue;
          const cu = seg[Math.floor(seg.length * R.range(0.35, 0.65))];
          const want = l < 8 ? 4 : l < 12 ? 3 : 2;
          const big = pickFit(w, cu, y0, y1, l >= 8 ? ['grand', 'large', 'mid'] : ['large', 'grand', 'mid'], 1.0);
          if (!big) continue;
          addPortrait(well, w, cu, big.yc, big.fi, { floorY: y, theme: 'well' }); placed++;
          const bw = FRAMES[big.fi].W;
          for (let k = 0; k < want - 1; k++) {
            const side = k % 2 ? -1 : 1;
            const list = k < 2 ? ['mid', 'small'] : ['small', 'mid'];
            const fi0 = F[R.pick(SETS[list[0]])], f0 = FRAMES[fi0];
            const u = cu + (k >= 2 ? R.sign() : side) * (bw / 2 + f0.W / 2 + R.range(0.3, 0.5) + (k >= 2 ? 1.45 : 0));
            const got = pickFit(w, u, y0 + R.range(0, 0.6), y1 - R.range(0, 0.5), list, 1.0);
            if (got) { addPortrait(well, w, u, got.yc, got.fi, { floorY: y, theme: 'well' }); placed++; }
          }
        }
        void placed;
      }
    }
  }

  // ---- generic salon / row placement in a room
  const furnish = (room, count, { y0 = 1.0, y1 = 3.7, sets = ['large', 'mid', 'small'], theme = 'general', cluster = 3, edge = 0.7, filter = null, gap = 0.35 } = {}) => {
    if (!room) return 0;
    const walls = wallsOf(room);
    const Y0 = room.y + y0, Y1 = room.y + Math.min(y1, room.height - 1.0);
    const cands = [];
    for (const w of walls) {
      const e = room.shape === 'round' ? 0.15 : edge;
      for (let u = e + 0.4; u < w.len - e - 0.4; u += 0.35) {
        if (filter && !filter(w, u)) continue;
        if (free(w, u - 0.45, u + 0.45, Y0 + 0.3, Y0 + 1.4, e)) cands.push({ w, u, e, s: R() + (w.len > 8 ? 0.5 : 0) });
      }
    }
    cands.sort((a, b) => b.s - a.s);
    let n = 0; const centers = [];
    const total = walls.reduce((s, w) => s + w.len, 0);
    const spacing = clamp((total / Math.max(1, count / cluster)) * 0.55, 2.2, 14);
    for (const pass of [1, 0.5, 0]) {
      for (const c of cands) {
        if (n >= count) return n;
        const p = wallPoint(c.w, c.u, 0);
        if (centers.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < spacing * pass)) continue;
        const got = pickFit(c.w, c.u, Y0, Y1, sets, c.e);
        if (!got) continue;
        centers.push(p);
        addPortrait(room, c.w, c.u, got.yc, got.fi, { theme }); n++;
        let left = c.u - FRAMES[got.fi].W / 2, right = c.u + FRAMES[got.fi].W / 2;
        for (let k = 1; k < cluster && n < count; k++) {
          const side = k % 2 ? 1 : -1;
          const sub = k < 3 ? ['mid', 'small'] : ['small'];
          const fi = F[R.pick(SETS[sub[R.int(0, sub.length - 1)]])], f = FRAMES[fi];
          const u = side > 0 ? right + gap + f.W / 2 : left - gap - f.W / 2;
          const yc = clamp(got.yc + R.range(-0.35, 0.35), Y0 + f.H / 2, Math.max(Y0 + f.H / 2, Y1 - f.H / 2));
          if (f.H <= Y1 - Y0 && fits(c.w, u, yc, fi, c.e) && (!filter || filter(c.w, u))) {
            addPortrait(room, c.w, u, yc, fi, { theme }); n++;
            if (side > 0) right = u + f.W / 2; else left = u - f.W / 2;
          }
        }
      }
    }
    return n;
  };

  // ---- entrance hall: a grand tier above the likely hourglass niches and below the upper storey
  const eh = plan.room('entrance_hall');
  if (eh) {
    const walls = wallsOf(eh);
    // keep the wall the marble stair climbs into clear
    const ms = plan.stair('marble_stair');
    if (ms) { const h = nearestWall(walls, ms.to[0], ms.to[2]); h.w.blocks.push({ u0: -1, u1: h.w.len + 1, y0: eh.y - 1, y1: eh.y + 13, why: 'marble' }); }
    furnish(eh, 10, { y0: 7.6, y1: 12.4, sets: ['grand', 'large'], cluster: 3, edge: 2.0, gap: 0.6, theme: 'founders' });
    furnish(eh, 4, { y0: 1.6, y1: 4.6, sets: ['large', 'mid'], cluster: 2, edge: 2.0, theme: 'founders', filter: (w) => Math.abs(w.nx) > 0.5 });
  }
  furnish(plan.room('high_table_chamber'), 8, { sets: ['mid', 'small'], cluster: 3, theme: 'founders', y0: 1.4,
    filter: (w) => w.nz > -0.5 }); // south wall (opposite the door) is left for the fireplace
  furnish(plan.room('headmaster_office'), 10, { sets: ['mid', 'small'], cluster: 1, theme: 'heads', y0: 2.2, y1: 4.6 });
  furnish(plan.room('headmaster_office'), 6, { sets: ['mid', 'small'], cluster: 1, theme: 'heads', y0: 4.8, y1: 7.2 });
  furnish(plan.room('kitchen_corridor'), 8, { sets: ['mid', 'small'], cluster: 2, theme: 'kitchen' });
  furnish(plan.room('keep.G.vestibule'), 4, { cluster: 2 });
  furnish(plan.room('keep.1.vestibule'), 5, { cluster: 3 });

  // ---- keep ring corridors
  for (const r of plan.rooms) {
    if (r.runtime || !r.tags.includes('armour')) continue;
    const long = Math.max(...r.size) > 35;
    const n = r.id === req.room ? 3 : r.tags.includes('forbidden') ? 2 : r.floor <= 2 ? 3 : long ? 2 : 0;
    if (!n) continue;
    furnish(r, n, { cluster: 3, theme: r.tags.includes('forbidden') ? 'grim' : 'general' });
  }
  // ---- named and principal range corridors
  for (const [id, n] of [['charms_corridor', 6], ['east_wing_corridor', 5], ['fat_lady_corridor', 3], ['charms_range.G.corr', 2], ['library_wing.G.corr', 2],
    ['cross_range.3.corr', 2], ['north_range.3.corr', 2], ['east_range.G.corr', 2], ['keep.G.pass_s1', 2]]) {
    furnish(plan.room(id), n, { cluster: 2 });
  }
  // ---- galleries
  furnish(plan.room('trophy_room'), 4, { cluster: 2, y0: 1.6, sets: ['mid', 'small'], theme: 'knights' });
  furnish(plan.room('armour_gallery'), 6, { cluster: 1, y0: 3.05, y1: 4.4, sets: ['small'], theme: 'knights' });
  const gals = plan.rooms.filter((r) => r.kind === 'gallery' && !r.named && !r.runtime && roomOwner(r) === 'core');
  const chosen = [...gals.filter((r) => r.building === 'keep' && r.area > 80), ...['north_range.G.2'].map((id) => plan.room(id)).filter((r) => r && r.kind === 'gallery')];
  for (const r of chosen) furnish(r, r.area > 200 ? 12 : 7, { cluster: 4, gap: 0.3, y0: 0.95, y1: 4.2 });

  // guarantee the minimum
  if (portraits.length < 230) for (const r of plan.rooms) {
    if (portraits.length >= 240) break;
    if (r.kind === 'corridor' && r.tags.includes('portraits') && !cache.has(r.id) && !r.runtime) furnish(r, 3, { cluster: 2 });
  }
  // ---- second, denser hang in the stair well (appended so earlier ids stay stable)
  if (well) {
    const R2 = rng('enchanted-well-fill');
    const walls = wallsOf(well);
    for (let l = 0; l < 12; l++) {
      const y = well.y + l * plan.storey, y0 = y + 1.15, y1 = y + plan.storey - 0.9;
      for (const w of walls) {
        let added = 0; const cap = l < 8 ? 4 : 2;
        for (let u = 1.6 + R2() * 1.5; u < w.len - 1.6 && added < cap; u += 0.3) {
          const set = R2.chance(0.3) ? 'large' : R2.chance(0.6) ? 'mid' : 'small';
          for (const st of [set, 'small']) {
            const fi = F[R2.pick(SETS[st])], f = FRAMES[fi];
            if (f.H > y1 - y0) continue;
            const yc = clamp((y0 + y1) / 2 + R2.range(-0.5, 0.5), y0 + f.H / 2, y1 - f.H / 2);
            if (free(w, u - f.W / 2 - 0.1, u + f.W / 2 + 0.1, yc - f.H / 2, yc + f.H / 2, 1.0)) { addPortrait(well, w, u, yc, fi, { floorY: y, theme: 'well' }); added++; u += f.W / 2 + R2.range(0.3, 1.6); break; }
          }
        }
      }
    }
  }
  // ---- third pass: pack the remaining free wall of the lower well, salon fashion
  if (well) {
    const R3 = rng('enchanted-well-salon');
    const walls = wallsOf(well);
    // paintings may hang above a flight, clear of its treads
    for (const w of walls) w.blocks = w.blocks.map((b) => (b.why === 'stair' ? { ...b, y0: b.y0 + 0.5, y1: b.y1 - 1.0 } : b));
    let total = 0;
    for (let l = 0; l < 10 && total < 220; l++) {
      const y = well.y + l * plan.storey, y0 = y + 1.05, y1 = y + plan.storey - 0.75;
      for (const w of walls) {
        let added = 0; const cap = l < 8 ? 6 : 3;
        for (let u = 1.3; u < w.len - 1.3 && added < cap; u += 0.25) {
          const order = R3.chance(0.6) ? ['large', 'mid'] : R3.chance(0.7) ? ['mid', 'large'] : ['mid', 'small'];
          let done = false;
          for (const st of order) {
            const list = SETS[st], k0 = R3.int(0, list.length - 1);
            for (let k = 0; k < 4 && !done; k++) {
              const fi = F[list[(k0 + k) % list.length]], f = FRAMES[fi];
              const cu = u + f.W / 2;
              for (const t of [R3.range(0.3, 0.7), 0.05, 0.95, 0.5]) {
                const yc = y0 + f.H / 2 + t * Math.max(0, y1 - y0 - f.H);
                if (f.H <= y1 - y0 && free(w, cu - f.W / 2 - 0.05, cu + f.W / 2 + 0.05, yc - f.H / 2, yc + f.H / 2, 0.9)) {
                  addPortrait(well, w, cu, yc, fi, { floorY: y, theme: 'well' }); added++; total++; done = true;
                  // a companion above or below
                  const si = F[R3.pick(SETS.small)], sf = FRAMES[si];
                  for (const yy of [yc + f.H / 2 + 0.25 + sf.H / 2, yc - f.H / 2 - 0.25 - sf.H / 2]) if (added < cap && R3.chance(0.5) && yy - sf.H / 2 >= y0 && yy + sf.H / 2 <= y1 && fits(w, cu, yy, si, 0.9)) { addPortrait(well, w, cu, yy, si, { floorY: y, theme: 'well' }); added++; total++; break; }
                  u = cu + f.W / 2 + R3.range(0, 0.4); break;
                }
              }
            }
            if (done) break;
          }
        }
      }
    }
  }
  return { portraits, armour, requirement: req };
}
