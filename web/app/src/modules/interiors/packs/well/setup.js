// Collision, navigation and public records of the well. Headless safe.
import * as G from '../../layout/poly.js';
import * as M from './geom.js';
import { buildModel, RAILW } from './model.js';
import { createMovers } from './movers.js';
import { planDecor, groundPiers, edgeP, BAYS } from './decor.js';

const { E, HALF, RING, SIDE, PERIM, TOP } = M;
const TAG = 'int:stair_well';

export function setupWell(W) {
  const L = W.L, S = L.get('stair_well');
  if (!S) return null;
  const C = W.C, nav = W.nav;
  const ox = S.cx, oy = S.y, oz = S.cz;
  const model = buildModel();
  const w3 = (x, y, z) => [ox + x, oy + y, oz + z];
  const well = (W.well = { W, S, model, ox, oy, oz, w3, toW: (p) => [ox + p[0], oy + p[1], oz + p[2]], toL: (p) => [p[0] - ox, p[1] - oy, p[2] - oz], cols: 0 });

  // ------------------------------------------------------------ doors & windows
  well.doors = [];
  for (const l of L.links) {
    if (l.off || !l.well || l.A !== S) continue;
    const P = l.portals[0]; if (!P) continue;
    const spec = W.doorSpec(P);
    const x = P.p[0] - ox, z = P.p[1] - oz, n = [-P.n[0], -P.n[1]]; // n points into the well
    well.doors.push({ l, P, spec, x, z, n, y: (l.y ?? P.y) - oy, level: l.level, w: spec.w, h: spec.h, side: sideOf(n) });
  }
  well.windows = [];
  for (const w of W.plan.windows) {
    if (w.room !== 'stair_well') continue;
    const n = [-w.normal[0], -w.normal[2]], x = w.pos[0] - ox, z = w.pos[2] - oz;
    const depth = Math.max(Math.abs(x), Math.abs(z)) - HALF;
    well.windows.push({ id: w.id, win: w, x: x + n[0] * depth, z: z + n[1] * depth, n, w: w.width, h: w.height, sill: w.sill - oy, depth, open: !!w.open || w.glass === 'none', glass: w.glass, exit: w.id === 'w_stair_exit', side: sideOf(n) });
  }
  well.slots = [];
  for (const s of W.slots || []) {
    if (!s?.pos || !s.normal || !String(s.room || '').startsWith('stair_well')) continue;
    const x = s.pos[0] - ox, z = s.pos[2] - oz, y = s.pos[1] - oy, n = [s.normal[0], s.normal[2]];
    if (Math.max(Math.abs(x), Math.abs(z)) < HALF - 1.5) continue;
    const y0 = s.anchor === 'base' ? y : y - s.height / 2;
    const side = sideOf(n);
    well.slots.push({ side, u: sideU(side, x, z), hw: s.width / 2, y0, y1: y0 + s.height, kind: s.kind });
  }

  // ------------------------------------------------------------ shell collision
  const box = (c, h, o = {}) => { well.cols++; return C.addBox(w3(c[0], c[1], c[2]), h, { tag: TAG, ...o }); };
  const wall = (a, b, y0, y1, th = 0.2, o = {}) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 0.05) return null;
    return box([(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2], [len / 2, (y1 - y0) / 2, th / 2], { yaw: Math.atan2(-dz, dx), walkable: false, ...o });
  };
  well.box = box; well.wall = wall;
  box([0, -0.25, 0], [HALF + 0.3, 0.25, HALF + 0.3], { surface: 'stone' });
  box([0, TOP + 0.3, 0], [HALF, 0.3, HALF], { walkable: false });
  for (let side = 0; side < 4; side++) {
    const holes = [...well.doors.filter((d) => d.side === side).map((d) => ({ u: sideU(side, d.x, d.z), hw: d.w / 2, y0: d.y, y1: d.y + d.h })),
      ...well.windows.filter((d) => d.side === side && d.exit).map((d) => ({ u: sideU(side, d.x, d.z), hw: d.w / 2, y0: d.sill, y1: d.sill + d.h }))].sort((a, b) => a.y0 - b.y0);
    const seg = (u0, u1, y0, y1) => { if (u1 - u0 < 0.05 || y1 - y0 < 0.05) return; const c = sideP(side, (u0 + u1) / 2, -0.2); const alongX = side % 2 === 0; box([c[0], (y0 + y1) / 2, c[1]], [alongX ? (u1 - u0) / 2 : 0.2, (y1 - y0) / 2, alongX ? 0.2 : (u1 - u0) / 2], { walkable: false }); };
    let y = -0.5;
    const rows = [...new Set(holes.map((h) => h.y0))];
    for (const r of rows) {
      const hs = holes.filter((h) => h.y0 === r).sort((a, b) => a.u - b.u), top = Math.max(...hs.map((h) => h.y1));
      seg(-HALF - 0.4, HALF + 0.4, y, r);
      let u = -HALF - 0.4;
      for (const h of hs) { seg(u, h.u - h.hw, r, top); u = h.u + h.hw; }
      seg(u, HALF + 0.4, r, top);
      y = top;
    }
    seg(-HALF - 0.4, HALF + 0.4, y, TOP);
  }

  // ------------------------------------------------------------ floors
  const flat = []; // analytic flat pieces {poly,bb,y}
  for (const Lv of model.levels) {
    if (!Lv.l) continue;
    for (const p of Lv.gallery) { const b = G.bounds(p); box([(b[0] + b[2]) / 2, Lv.y - 0.25, (b[1] + b[3]) / 2], [(b[2] - b[0]) / 2, 0.25, (b[3] - b[1]) / 2], { surface: 'stone' }); }
    for (const d of Lv.docks) {
      if (d.mode === 'p') {
        well.cols++; C.addCylinder(w3(d.c[0], Lv.y - 0.5, d.c[1]), d.R + 0.05, 0.5, { tag: TAG, surface: 'stone' });
        const b = G.bounds(d.neck); box([(b[0] + b[2]) / 2, Lv.y - 0.25, (b[1] + b[3]) / 2], [(b[2] - b[0]) / 2, 0.25, (b[3] - b[1]) / 2], { surface: 'stone' });
        continue;
      }
      for (const p of d.pieces) { const q = G.expand(p, 0.06); flat.push({ poly: q, bb: G.bounds(q), y: Lv.y }); }
    }
    for (const r of Lv.rails) {
      const k = 0.1, a = [r.a[0] + r.n[0] * k, r.a[1] + r.n[1] * k], b = [r.b[0] + r.n[0] * k, r.b[1] + r.n[1] * k];
      wall(a, b, Lv.y - 0.3, Lv.y + 1.15, 0.2);
    }
    for (const g of Lv.gates) {
      const k = 0.1;
      g.col = wall([g.a[0] + g.n[0] * k, g.a[1] + g.n[1] * k], [g.b[0] + g.n[0] * k, g.b[1] + g.n[1] * k], Lv.y - 0.3, Lv.y + 1.15, 0.2);
    }
  }

  // static flights
  const stat = [];
  for (const f of model.flights) {
    if (f.moving) continue;
    const P = f.poses[0], sh = f.sh, c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    stat.push({ sh, P, c, s, bb: P.occ.bb, y0: P.y, y1: P.y + sh.rise });
    for (const g of guardSegs(sh, 1.6)) {
      const a = M.xf(P, g.a[0], g.a[1]), b = M.xf(P, g.b[0], g.b[1]);
      wall(a, b, P.y + g.y0 - (f.a === 0 ? g.y0 : 0.35), P.y + g.y1 + 1.1, 0.16);
    }
    if (f.a === 0) { // close off the space under the ground flights' high end
      const e = sh.at(sh.len), a = M.xf(P, e[0] - e[4] * sh.hw, e[2] + e[3] * sh.hw), b = M.xf(P, e[0] + e[4] * sh.hw, e[2] - e[3] * sh.hw);
      wall(a, b, 0, sh.rise - 0.3, 0.2);
    }
  }
  // bucket by 4 m cells
  const grid = new Map(), key = (i, j) => i * 64 + j;
  const put = (o) => { for (let i = Math.floor(o.bb[0] / 4); i <= Math.floor(o.bb[2] / 4); i++) for (let j = Math.floor(o.bb[1] / 4); j <= Math.floor(o.bb[3] / 4); j++) { const k = key(i, j); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(o); } };
  flat.forEach(put); stat.forEach((o) => put({ ...o, bb: [o.bb[0] - 0.2, o.bb[1] - 0.2, o.bb[2] + 0.2, o.bb[3] + 0.2] }));
  const surfAt = (x, z, maxY) => {
    const l = grid.get(key(Math.floor(x / 4), Math.floor(z / 4))); if (!l) return -Infinity;
    let best = -Infinity;
    for (let i = 0; i < l.length; i++) {
      const o = l[i], b = o.bb;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (o.poly) { if (o.y <= maxY && o.y > best && G.inside(o.poly, x, z)) best = o.y; continue; }
      if (o.y0 > maxY || o.y1 <= best) continue;
      const dx = x - o.P.x, dz = z - o.P.z, q = o.sh.locate(dx * o.c - dz * o.s, dx * o.s + dz * o.c, 0.02, 0.12);
      if (q) { const y = o.P.y + q.y; if (y <= maxY && y > best) best = y; }
    }
    return best;
  };
  well.surfAt = surfAt;
  L.surf.add([ox - E - 1, oz - E - 1, ox + E + 1, oz + E + 1], (x, z, maxY) => { const y = surfAt(x - ox, z - oz, maxY - oy); return y === -Infinity ? y : y + oy; }, 'stair_well');

  buildNav(well);
  buildFurniture(well);
  const D = planDecor(well);
  for (const p of D.piers) { well.cols++; C.addCylinder(w3(p.p[0], p.y, p.p[1]), 0.3, 5.5, { tag: TAG, walkable: false }); }
  createMovers(well);

  // ------------------------------------------------------------ streaming cell
  const slot = W.allocSlot();
  const cell = (S.vcell = well.cell = { S, id: 'stair_well', ext: true, hero: true, nb: new Set(), c: [ox, oy + 20, oz], slot, zone: slot, slots: [], look: { min: 0.8 }, level: 1, state: 0 });
  for (const d of well.doors) { W.link(S, d.l.B); for (const t of d.l.tunnels || []) W.link(S, t); }
  for (const l of S.links) if (!l.off) W.link(S, l.A === S ? l.B : l.A);

  // ------------------------------------------------------------ public records
  const pick = (list, rid) => (rid && rid !== 'stair_well' && String(rid).startsWith('stair_well.') ? list.filter((q) => q.level === M.lvOf(rid)) : list);
  const views = (well.views = [
    pickView(model, [[[-10.5, 3.2, -6], [6, 12, 6], 75], [[-9, 2.6, -9], [6, 12, 6], 75], [[10, 3.2, -10.5], [-6, 12, 8], 75]]),
    pickView(model, edgeCands([3, 4, 5], 12)),
    pickView(model, edgeCands([10, 11, 9], -30, 2.5)),
    pickView(model, groundCands()),
    pickView(model, [[[-6, 80, -6], [2, 96, 14], 75], [[6, 80, -6], [-2, 96, 14], 75], [[-8, 84, -4], [0, 95, 15], 75], [[8, 84, -4], [0, 95, 15], 75], [[0, 82, -9], [0, 95, 15], 75], [[-4, 86, -9], [1, 95, 15], 75], [[4, 86, -9], [-1, 95, 15], 75]]),
  ].map(([p, t, fov]) => ({ position: well.toW(p), target: well.toW(t), fov, interior: true, room: 'stair_well' })));
  W.custom.stair_well = {
    seats: (rid) => pick(well.seats, rid),
    spawns: (rid) => pick(well.spawns, rid),
    view: (i = 0) => views[((i | 0) % views.length + views.length) % views.length],
  };
  W.api.stairWell = {
    info: () => ({ flights: model.flights.length, moving: well.movers.length, levels: model.levels.length, colliders: well.cols, dynamic: well.dynCols, ...(well.renderStats || {}) }),
    movers: () => well.movers.map((m) => ({ id: m.id, key: m.key, kind: m.kind, state: m.state, target: m.target, targets: m.targets.slice(), progress: m.progress, position: m.position.slice() })),
    pose: (id, u) => { const m = well.movers.find((q) => q.id === id || q.key === id); return m ? m.scrub(u) : false; },
  };
  return well;
}

function edgeCands(levels, dy, inset = 1.0) {
  const out = [];
  for (const l of levels) for (let k = 0; k < 4; k++) for (const u of [-9, -5, 0, 5, 9]) {
    const c = edgeP(k, u, E - inset), t = edgeP(k, -u * 0.6, -E + 3), y = M.lvY(l) + 2.6;
    out.push([[c[0], y, c[1]], [t[0], y + dy, t[1]], 75]);
  }
  return out;
}
function groundCands() {
  const out = [];
  for (const [x, z] of [[0, -11], [-3, -10], [3, -10], [-1, -7], [-5, -8], [0, -4], [-9, -4], [-6, -10]]) for (const [tx, ty, tz] of [[1.5, 22, 6], [0, 30, 4], [4, 18, 6], [-3, 24, 6]]) out.push([[x, 1.7, z], [tx, ty, tz], 78]);
  return out;
}
/** Choose the candidate camera with the least obstructed foreground. */
function pickView(model, cands) {
  const occ = model.occ;
  const hit = (x, y, z) => {
    for (const g of occ) {
      if (y < g.y0 - 2 || y > g.y1 || x < g.bb[0] || x > g.bb[2] || z < g.bb[1] || z > g.bb[3]) continue;
      for (const s of g.sl) if (y > s.y0 - 1.6 && y < s.y1 && x > s.bb[0] && x < s.bb[2] && z > s.bb[1] && z < s.bb[3] && G.inside(s.poly, x, z)) return true;
    }
    return false;
  };
  let best = cands[0], bs = -1e9;
  cands.forEach((c, ci) => {
    const [p, q] = c;
    if (!model.clear(p[0], p[2], 1.2, p[1] - 1.2, p[1] + 2.5)) return;
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d), f = d.map((v) => v / L);
    const hl = Math.hypot(f[0], f[2]) || 1, r = [-f[2] / hl, 0, f[0] / hl], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    let free = -ci * (cands.length < 5 ? 15 : 0.05);
    for (const [a, b] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.4], [0, -0.4], [0.5, 0.35], [-0.5, 0.35], [0.5, -0.35], [-0.5, -0.35]]) {
      const e = f.map((v, i) => v + r[i] * a + u[i] * b), el = Math.hypot(...e);
      let t = 1; for (; t < 26; t += 1) if (hit(p[0] + (e[0] / el) * t, p[1] + (e[1] / el) * t, p[2] + (e[2] / el) * t)) break;
      free += Math.min(t, 22) * (a || b ? 1 : 2.5) - (t < 7 ? 12 : 0);
    }
    if (free > bs) { bs = free; best = c; }
  });
  return best;
}

// sides: 0 north (z=-15, n=+z), 1 east (x=+15, n=-x), 2 south, 3 west. u runs to the right when facing the wall from inside.
export const SIDES = [{ n: [0, 1], t: [1, 0] }, { n: [-1, 0], t: [0, 1] }, { n: [0, -1], t: [-1, 0] }, { n: [1, 0], t: [0, -1] }];
export function sideOf(n) { return Math.abs(n[1]) > Math.abs(n[0]) ? (n[1] > 0 ? 0 : 2) : n[0] < 0 ? 1 : 3; }
export function sideU(side, x, z) { const t = SIDES[side].t; return x * t[0] + z * t[1]; }
/** Point on wall `side` at u, d metres into the room. */
export function sideP(side, u, d = 0) { const { n, t } = SIDES[side]; return [t[0] * u - n[0] * (HALF - d), t[1] * u - n[1] * (HALF - d)]; }

/** Guard segments along both sides of a flight, in flight-local coords. */
export function guardSegs(sh, step = 1.6, straightStep = step) {
  const S = sh.stations(step, straightStep), out = [], o = sh.hw - 0.1;
  for (let i = 0; i < S.length - 1; i++) {
    const a = sh.at(S[i]), b = sh.at(S[i + 1]);
    for (const sg of [-1, 1]) out.push({ a: [a[0] + a[4] * o * sg, a[2] - a[3] * o * sg], b: [b[0] + b[4] * o * sg, b[2] - b[3] * o * sg], y0: a[1], y1: b[1], sg });
  }
  return out;
}

// ------------------------------------------------------------ navigation
const RING_IDX = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

function buildNav(well) {
  const { W, S, model, w3 } = well, nav = W.nav, L = W.L;
  const isWell = (id) => id === 'stair_well' || id.startsWith('stair_well.');
  // drop the sketch edges
  for (const e of [...nav.edges.values()]) if (isWell(e.a) && isWell(e.b) && !e.stairId && !e.doorId) nav.removeEdge(e.id);
  const reg = (id) => { L.nodeSpace.set(id, S); if (!S.nodes.includes(id)) S.nodes.push(id); };
  for (const n of nav.nodes.values()) if (isWell(n.id)) reg(n.id);
  const addNode = (Lv, id, p) => {
    const ex = nav.getNode(id), r = W.plan.room(Lv.id);
    if (ex) ex.pos = w3(p[0], Lv.y, p[1]);
    else nav.addNode({ id, pos: w3(p[0], Lv.y, p[1]), kind: 'landing', room: Lv.id, building: r?.building, floor: Lv.l, tags: ['gallery'] });
    reg(id);
    return id;
  };
  well.flightPath = (f, pose) => {
    const sh = f.sh, pts = [];
    const d0 = pose.docks[0], d1 = pose.docks[1];
    for (let i = d0.path.length - 2; i >= 1; i--) pts.push(w3(d0.path[i][0], d0.y, d0.path[i][1]));
    const st = sh.stations(2.2, 6);
    for (const s of st) { const q = M.sample(sh, pose, s); pts.push(w3(q[0], q[1], q[2])); }
    for (let i = 1; i < d1.path.length - 1; i++) pts.push(w3(d1.path[i][0], d1.y, d1.path[i][1]));
    return pts;
  };

  for (const Lv of model.levels) {
    const ids = RING_IDX.map((_, i) => (i === 1 ? Lv.id : `${Lv.id}#${i}`));
    const nodes = (Lv.nodes = []);
    if (Lv.full) RING_IDX.forEach(([a, b], i) => { const p = [a * RING, b * RING]; nodes.push({ id: ids[i], p, t: M.ringT(p) }); });
    else {
      const [t0, t1] = Lv.span, a = t0 + 1.2, b = t1 - 1.2;
      // corners inside the span are mandatory waypoints
      const ts = [];
      for (let k = Math.ceil(a / SIDE); k * SIDE < b; k++) ts.push(k * SIDE);
      const marks = [a, ...ts, b], fill = [];
      for (let i = 0; i < marks.length - 1; i++) { const n = Math.max(1, Math.ceil((marks[i + 1] - marks[i]) / 7)); for (let j = 0; j < n; j++) fill.push(marks[i] + ((marks[i + 1] - marks[i]) * j) / n); }
      fill.push(b);
      while (fill.length < 8) { let bi = 0; for (let i = 1; i < fill.length - 1; i++) if (fill[i + 1] - fill[i] > fill[bi + 1] - fill[bi]) bi = i; fill.splice(bi + 1, 0, (fill[bi] + fill[bi + 1]) / 2); }
      const order = [ids[0], ...ids.slice(2), ids[8]]; const main = Math.floor(fill.length / 2);
      let q = 0;
      fill.forEach((t, i) => nodes.push({ id: i === main ? Lv.id : order[q++] || `${Lv.id}#r${i}`, p: M.ringP(t), t }));
    }
    // dock nodes
    let k = 0;
    for (const d of Lv.docks) {
      if (d.mode === 'g') continue;
      let n = nodes.find((q) => Math.abs(q.t - d.tu) < 0.8 || (Lv.full && Math.abs(Math.abs(q.t - d.tu) - PERIM) < 0.8));
      if (!n) { n = { id: `${Lv.id}#s${k++}`, p: M.ringP(d.tu), t: d.tu, dock: true }; nodes.push(n); }
      d.node = n.id;
    }
    nodes.sort((a, b) => a.t - b.t);
    for (const n of nodes) addNode(Lv, n.id, n.p);
    const width = 2.2;
    for (let i = 0; i < nodes.length - (Lv.full ? 0 : 1); i++) {
      const a = nodes[i], b = nodes[(i + 1) % nodes.length];
      const m = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2];
      nav.addEdge(a.id, b.id, { id: `${a.id}>${b.id}`, kind: 'walk', width, points: [w3(m[0], Lv.y, m[1])] });
    }
  }

  // ground floor
  const G0 = model.levels[0];
  const obst = [];
  for (const f of model.flights) if (f.a === 0) for (const s of M.slices(f.sh, f.poses[0], { step: 1.5, pad: 0.7 })) obst.push(s);
  well.groundObst = obst;
  const piers = (well.groundPiers = groundPiers(model));
  const blocked = (a, b) => {
    for (const p of piers) if (G.segDist(p[0], p[1], a, b) < 0.95) return true;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4);
    for (let i = 1; i < n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n;
      for (const o of obst) if (x > o.bb[0] && x < o.bb[2] && z > o.bb[1] && z < o.bb[3] && G.inside(o.poly, x, z)) return true;
    }
    return false;
  };
  well.groundBlocked = blocked;
  const hub = [0, 0];
  addNode(G0, 'stair_well', hub);
  const gn = [{ id: 'stair_well', p: hub }];
  // waypoints around obstacles
  const wps = [[-6, -6], [4, -7], [-6, 3], [2, 4], [11, -6], [2.5, 11.5], [-11, 10.5], [11.3, 4], [-4, -10.5], [3.5, -10.5], [-10.5, -4], [-10.5, 3]];
  // one waypoint in front of each cloister bay mouth near a ring node, so paths thread between the piers
  for (let k = 0; k < 4; k++) for (const i of [0, 1, 3, 4]) wps.push(edgeP(k, (BAYS[i] + BAYS[i + 1]) / 2, E - 1.3));
  wps.forEach((p, i) => {
    if (obst.some((o) => G.sdf(o.poly, p[0], p[1]) < 0.3) || gn.some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 2.5)) return;
    if (G0.docks.some((d) => Math.hypot(d.path[1][0] - p[0], d.path[1][1] - p[1]) < 2)) return;
    const id = `stair_well.G#w${i}`; addNode(G0, id, p); gn.push({ id, p });
  });
  for (const d of G0.docks) { const id = `stair_well.G#${d.flight.key}`; const p = d.path[1]; addNode(G0, id, p); d.node = id; gn.push({ id, p, dock: d }); }
  const all = [...gn, ...G0.nodes];
  const linked = new Set();
  for (const a of gn) {
    const cand = all.filter((b) => b !== a).map((b) => [Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]), b]).sort((p, q) => p[0] - q[0]);
    let n = 0;
    for (const [dist, b] of cand) {
      if (n >= (a.id === 'stair_well' ? 8 : 4) || dist > 20) break;
      if (blocked(a.p, b.p)) continue;
      n++;
      const k = [a.id, b.id].sort().join('|'); if (linked.has(k)) continue; linked.add(k);
      nav.addEdge(a.id, b.id, { id: `${a.id}>${b.id}`, kind: 'walk', width: 3, points: [w3((a.p[0] + b.p[0]) / 2, 0, (a.p[1] + b.p[1]) / 2)] });
    }
  }
  well.groundNodes = all;

  // flights
  for (const f of model.flights) {
    const st = (f.st = L.stairs.find((s) => s.well && s.key === f.key));
    if (!st) { W.warn('well: no stair ' + f.key); continue; }
    f.id = st.id; f.edge = st.id + '.0';
    const old = nav.getEdge(f.edge) || { kind: f.moving ? 'moving' : 'stairs', stairId: st.id, cost: 1.3 };
    for (const pose of f.poses) { pose.nb = (pose.docks[1].shared || pose.docks[1]).node; pose.na = (pose.docks[0].shared || pose.docks[0]).node; pose.points = well.flightPath(f, pose); }
    const p0 = f.poses[0];
    const { length, a, b, ...rest } = old;
    nav.addEdge(p0.na, p0.nb, { ...rest, id: f.edge, kind: f.moving ? 'moving' : 'stairs', stairId: st.id, width: +(f.w - 2 * RAILW).toFixed(2), points: p0.points, enabled: true, state: 'open' });
    const fl = st.flights[0];
    if (fl) Object.assign(fl, { path: p0.points, na: p0.na, nb: p0.nb, edge: f.edge, len: f.sh.len, type: 'well' });
  }
  for (const st of L.stairs) if (st.well && !model.byKey[st.key]) { W.warn('well: unplaced stair ' + st.key); nav.setEdgeEnabled(st.id + '.0', false, 'blocked'); }

  // keep door edges attached to a sensible node
  const orig = nav.accessNode;
  nav.accessNode = (rid, p) => {
    if (typeof rid === 'string' && rid.startsWith('stair_well.')) {
      const Lv = model.levels[M.lvOf(rid)];
      if (Lv && p) { let best = null, bd = Infinity; for (const n of Lv.nodes) { const d = Math.hypot(n.p[0] + well.ox - p[0], n.p[1] + well.oz - p[2]); if (d < bd) { bd = d; best = n.id; } } if (best) return best; }
    }
    return orig(rid, p);
  };
}

// ------------------------------------------------------------ benches, spawns, structural posts
function buildFurniture(well) {
  const { model, w3, box } = well;
  well.seats = []; well.spawns = []; well.benches = [];
  const slotHit = (side, u0, u1, y0, y1) => well.slots.some((s) => s.side === side && s.u + s.hw > u0 && s.u - s.hw < u1 && s.y1 > y0 && s.y0 < y1);
  const holeHit = (side, u0, u1, y0, y1) => well.doors.some((d) => d.side === side && Math.abs(sideU(side, d.x, d.z) - (u0 + u1) / 2) < d.w / 2 + (u1 - u0) / 2 + 0.8 && d.y < y1 && d.y + d.h > y0)
    || well.windows.some((d) => d.side === side && Math.abs(sideU(side, d.x, d.z) - (u0 + u1) / 2) < d.w / 2 + (u1 - u0) / 2 + 0.6 && d.sill < y1 && d.sill + d.h > y0);
  well.slotHit = slotHit; well.holeHit = holeHit;
  const onGallery = (Lv, p) => Lv.l === 0 || Lv.gallery.some((g) => G.inside(g, p[0], p[1]));
  well.onGallery = onGallery;

  for (const Lv of model.levels) {
    // spawns
    const sp = Lv.l === 0 ? [[0, -11.5], [-3, -9], [2.5, -9.5], [-11.5, -3], [0, -2]] : Lv.nodes.filter((n) => !n.dock).map((n) => n.p);
    if (Lv.l && Lv.full) sp.sort((a, b) => (Math.abs(a[0]) < 1 || Math.abs(a[1]) < 1 ? 0 : 1) - (Math.abs(b[0]) < 1 || Math.abs(b[1]) < 1 ? 0 : 1));
    for (const p of sp.slice(0, Lv.l ? 4 : 5)) well.spawns.push({ pos: w3(p[0], Lv.y, p[1]), yaw: Math.atan2(-p[0], -p[1]) || 0, level: Lv.l });
    // stone benches against the wall, below the portrait band
    let n = 0;
    const want = Lv.l === 0 ? 4 : Lv.l < 9 ? 2 : 1;
    for (let i = 0; i < 16 && n < want; i++) {
      const side = (Lv.l + i) % 4, u = [8.5, -8.5, 10.5, -10.5, 6, -6][(i + Lv.l * 3 + (i >> 2)) % 6];
      if (holeHit(side, u - 1.2, u + 1.2, Lv.y, Lv.y + 2) || slotHit(side, u - 1.2, u + 1.2, Lv.y, Lv.y + 1.0)) continue;
      const p = sideP(side, u, 0.3);
      if (!onGallery(Lv, sideP(side, u - 1.5, 1)) || !onGallery(Lv, sideP(side, u + 1.5, 1))) continue;
      if (well.benches.some((b) => b.l === Lv.l && Math.hypot(b.p[0] - p[0], b.p[1] - p[1]) < 6)) continue;
      const nn = SIDES[side].n, yaw = Math.atan2(nn[0], nn[1]);
      well.benches.push({ l: Lv.l, p, y: Lv.y, yaw, side, u });
      box([p[0], Lv.y + 0.22, p[1]], [1.1, 0.22, 0.25], { yaw, walkable: false });
      for (const o of [-0.55, 0.55]) { const s = sideP(side, u + o, 0.32); well.seats.push({ pos: w3(s[0], Lv.y, s[1]), yaw, kind: 'bench', height: 0.45, level: Lv.l }); }
      n++;
    }
  }
}
