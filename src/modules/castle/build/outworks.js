// Landward defences: a gatehouse astride the drive, an outer curtain closing the bailey, and
// terraces, retaining walls and outworks that step the castle down into the northern slopes.
// Every piece is tested against paths, crowd grounds and arrival points before it is built.
import * as H from './heroes/common.js';
import { STYLES } from './styles.js';
import { segDist, shapeSDF, polylineNearest } from './site.js';
import { capHouse } from './caps.js';
import { outcrop, hangIvy } from './junction.js';
import { mass, G as GREEN } from './courts/green.js';
const { K, L, opening, PROF, TAU, lerp, clamp, hash } = H;

const TAG = 'castle.outwork';

// ------------------------------------------------------------------ clearance
/** Ground the crowd gathers on, with the nav point they walk in from. */
const GROUNDS = [
  { c: [-62, -150], r: 38, ok: (x, z) => x < -14 && z < -118 },
  { c: [62, -205], r: 30, ok: (x) => x > 28 },
  { c: [95, -250], r: 0, box: [35, 20, 0.45] },
];
// arrival points, benches and props other teams place here
const SPOTS = [[-10, -180, 7], [-10, -200, 7], [32, -165, 4], [-95, -190, 4], [-30, -150, 4], [13, -113, 6], [-7, -111, 5], [7, -111, 5], [0, -112, 8], [1, -140, 9]];

function clearance(C) {
  const S = C.site, nav = C.nav, segs = [], nodes = [];
  const near = (p) => p[0] > -280 && p[0] < 260 && p[2] > -320 && p[2] < -20;
  if (nav?.edges) {
    for (const e of nav.edges.values()) {
      if (e.kind !== 'outdoor') continue;
      const A = nav.getNode(e.a), B = nav.getNode(e.b); if (!A || !B) continue;
      const pts = [A.pos, ...(e.points || []), B.pos];
      for (let i = 1; i < pts.length; i++) if (near(pts[i]) || near(pts[i - 1])) segs.push([pts[i - 1][0], pts[i - 1][2], pts[i][0], pts[i][2], Math.max(2.6, (e.width || 2) / 2 + 1)]);
    }
    for (const n of nav.nodes.values()) if (!n.room && near(n.pos)) nodes.push(n.pos);
  } else for (const p of C.plan.paths || []) {
    const s = p.samples || []; for (let i = 1; i < s.length; i++) if (near(s[i])) segs.push([s[i - 1][0], s[i - 1][2], s[i][0], s[i][2], p.width / 2 + 1]);
  }
  const zones = GROUNDS.map((G) => {
    let best = null, bd = 1e9;
    for (const n of nodes) { const d = Math.hypot(n[0] - G.c[0], n[2] - G.c[1]) + Math.abs(n[1] - S.ground(...G.c)) * 2; if (d < bd) { bd = d; best = n; } }
    const pts = [];
    if (G.box) { const [hl, hw, yaw] = G.box, c = Math.cos(yaw), s = Math.sin(yaw); for (let i = -4; i <= 4; i++) for (const v of [-hw, 0, hw]) { const u = (i / 4) * hl; pts.push([G.c[0] + u * c + v * s, G.c[1] - u * s + v * c]); } }
    else for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, x = G.c[0] + Math.cos(a) * G.r, z = G.c[1] + Math.sin(a) * G.r; if (G.ok(x, z)) pts.push([x, z]); }
    return { ...G, from: best ? [best[0], best[2]] : G.c, pts };
  });
  const pathDist = (x, z) => { let d = 1e9; for (const s of segs) { const q = segDist(x, z, s[0], s[1], s[2], s[3]) - s[4]; if (q < d) d = q; } return d; };
  const inZone = (G, x, z, r) => {
    const dx = x - G.c[0], dz = z - G.c[1];
    if (G.box) { const [hl, hw, yaw] = G.box, c = Math.cos(yaw), s = Math.sin(yaw); return Math.abs(dx * c - dz * s) < hl + r && Math.abs(dx * s + dz * c) < hw + r; }
    if (Math.hypot(dx, dz) > G.r + r) return false;
    const k = Math.min(1, G.r / (Math.hypot(dx, dz) || 1));
    return G.ok(G.c[0] + dx * k, G.c[1] + dz * k);
  };
  /** Why a disc of radius r at (x,z) may not be built on, or null. */
  const why = (x, z, r = 0, o = {}) => {
    if (!o.path && pathDist(x, z) < r) return 'path';
    for (const G of zones) {
      if (inZone(G, x, z, r + 1.5)) return 'ground';
      for (const p of G.pts) if (segDist(x, z, G.from[0], G.from[1], p[0], p[1]) < r + 1.5) return 'access';
    }
    for (const [sx, sz, sr] of SPOTS) if (Math.hypot(x - sx, z - sz) < sr + r) return 'spot';
    const y = S.ground(x, z);
    if (S.kept(x, z, r, y, y + 6, ['door', 'nav', 'steps', 'cam'])) return 'keep';
    for (const e of S.extra) if (e.owner === 'harbour' && e.y1 > y - 3 && shapeSDF(e, x, z) < r + 1) return 'harbour';
    return null;
  };
  return { why, pathDist };
}

/** Point and outward heading on a path nearest (x,z). */
function onPath(C, id, x, z) {
  const p = C.plan.pathById?.[id]; if (!p?.samples) return null;
  const s = p.samples, q = polylineNearest(x, z, s);
  const a = s[Math.max(0, q.i - 1)], b = s[Math.min(s.length - 1, q.i + 2)];
  let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  return { x: q.x, z: q.z, dx, dz, yaw: Math.atan2(dx, dz), y: C.site.ground(q.x, q.z) };
}
const local = (F, u, v) => [F.x + u * F.dz + v * F.dx, F.z - u * F.dx + v * F.dz];

// ------------------------------------------------------------------ layout
export function plan(C) {
  const S = C.site, Q = clearance(C);
  const O = (C.outworks = { Q, walls: [], terraces: [], works: [], towers: [], report: { dropped: [] } });
  const drop = (what, why) => O.report.dropped.push(what + ':' + why);

  // gatehouse on the drive, between the fork to the hut and the second pair of lanterns
  const gate = onPath(C, 'drive', 3, -163);
  if (gate) {
    Object.assign(gate, { hw: 5.6, D: 4.5, tr: 4.3, tx: 10.4 });
    const bad = [-1, 1].map((s) => Q.why(...local(gate, s * gate.tx, 0), gate.tr)).find(Boolean);
    if (bad) drop('gate', bad); else O.gate = gate;
  }
  const post = onPath(C, 'to_hut', -112, -200);
  if (post) O.postern = Object.assign(post, { hw: 3.4, D: 2.4, tr: 2.6, tx: 6.2 });

  const wall = (id, pts, o) => {
    const W = { id, pts, segs: [], ...o };
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 9));
      for (let k = 0; k < n; k++) {
        const p = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], q = [lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n)];
        let bad = null;
        for (let t = 0; t <= 1 && !bad; t += 0.25) {
          const x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t);
          const atGate = [O.gate, O.postern].some((G) => G && Math.hypot(x - G.x, z - G.z) < G.tx + G.tr + 1);
          bad = Q.why(x, z, atGate ? 0 : 1.6, { path: atGate });
        }
        if (bad) { drop(id + i + '.' + k, bad); continue; }
        W.segs.push({ p, q, i, k, n, h: Array.isArray(o.h) ? o.h[i - 1] : o.h, arch: o.arches?.includes(i + '.' + k) });
      }
    }
    O.walls.push(W);
    return W;
  };
  const tower = (x, z, r, h, o = {}) => {
    const bad = Q.why(x, z, r * 0.8);
    if (bad) { drop('tower@' + x + ',' + z, bad); return; }
    O.towers.push({ x, z, r, h, gy: S.ground(x, z), ...o });
  };

  if (O.gate) {
    const G = O.gate;
    // local +x of the gate frame points west (heading north)
    const W0 = local(G, G.tx, 0), E0 = local(G, -G.tx, 0);
    wall('east', [E0, [32, -153], [56.5, -136]], { h: [9, 8.5], inside: [30, -120], mat: 'rubble', arches: ['2.1'] });
    tower(32, -153, 4.4, 15, { crown: 'hoard', mat: 'shingle', wall: 'whin', grp: 'e' });
    const P = O.postern;
    if (P) {
      // the postern's +x side
      const a = local(P, P.tx, 0), b = local(P, -P.tx, 0), [N, Sth] = a[1] < b[1] ? [a, b] : [b, a];
      wall('west', [W0, [-20, -178], [-34, -196], [-64, -202], [-96, -214], N], { h: [8, 6.5, 5.5, 5.5, 6.5], inside: [-62, -150], mat: 'romanesque', arches: ['3.1', '4.2'] });
      wall('west2', [Sth, [-128, -170], [-134, -140], [-140, -112]], { h: [7, 8, 8.5], inside: [-62, -150], mat: 'rubble' });
      tower(-20, -178, 3.6, 12, { crown: 'pepper', mat: 'lead', wall: 'sand', grp: 'w' });
      tower(-34, -196, 3.4, 9.5, { crown: 'open', wall: 'rubble', grp: 'w', fire: true });
      tower(-64, -202, 3.8, 10, { crown: 'open', wall: 'whin', grp: 'w' });
      tower(-96, -214, 5, 15, { crown: 'caphouse', mat: 'slate_purple', wall: 'towerhouse', grp: 'w' });
      tower(-128, -170, 4.4, 14, { kind: 'bell', mat: 'slate_moss', wall: 'romanesque', grp: 'w' });
      tower(-134, -140, 3.8, 13, { crown: 'helm', mat: 'slate_blue', wall: 'rubble', grp: 'w' });
    }
  }

  // ---- terraces: front edge polyline, depth behind it, deck height
  const terrace = (id, front, depth, y, o = {}) => {
    const T = { id, cells: [], ...o };
    let pts = front.slice();
    // orient so that the outward normal (right of travel) faces away from `inside`
    const [a, b] = pts, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if (-(b[1] - a[1]) * (mx - o.inside[0]) + (b[0] - a[0]) * (mz - o.inside[1]) < 0) pts.reverse();
    // subdivide
    const P = [];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / (o.cell || 8)));
      for (let k = 0; k < n; k++) P.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]);
    }
    P.push(pts[pts.length - 1]);
    const nrm = (i) => { const p = P[i], q = P[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; };
    const back = P.map((p, i) => {
      const n0 = nrm(Math.max(0, i - 1)), n1 = nrm(Math.min(P.length - 2, i));
      let nx = n0[0] + n1[0], nz = n0[1] + n1[1]; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
      const m = depth / Math.max(0.6, nx * n0[0] + nz * n0[1]);
      return [p[0] - nx * m, p[1] - nz * m];
    });
    let prevY = null;
    for (let i = 0; i < P.length - 1; i++) {
      const c = { a: P[i], b: P[i + 1], c: back[i + 1], d: back[i], n: nrm(i), i };
      const at = (u, v) => [lerp(lerp(c.a[0], c.b[0], u), lerp(c.d[0], c.c[0], u), v), lerp(lerp(c.a[1], c.b[1], u), lerp(c.d[1], c.c[1], u), v)];
      let bad = null, lo = 1e9, hi = -1e9, gf = 0;
      for (const u of [0.05, 0.5, 0.95]) for (const v of [0, 0.5, 1]) {
        const [x, z] = at(u, v), h = S.ground(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); if (!v) gf += h / 3;
        bad ||= Q.why(x, z, 0.8);
      }
      if (bad) { drop(id + i, bad); prevY = null; continue; }
      let yy = typeof y === 'number' ? y : Math.round((gf + y.rise) * 2) / 2;
      if (typeof y !== 'number') { yy = Math.max(yy, Math.ceil((hi + 0.3) * 2) / 2); if (y.max) yy = Math.min(yy, y.max); if (prevY !== null && Math.abs(yy - prevY) <= 1) yy = prevY; }
      if (yy - gf < 1.0) { prevY = null; continue; }
      prevY = yy;
      Object.assign(c, { y: yy, lo, gf, at });
      T.cells.push(c);
    }
    O.terraces.push(T);
    return T;
  };

  // forecourt terraces below the Great Hall
  terrace('hall_hi', [[-64, -105], [-50, -106], [-22, -106]], 14, 63.7, { inside: [-40, -80], grp: 'w', top: 'flags', mat: 'romanesque', stairs: [1, 3], foot: 61.9, rail: 'baluster' });
  terrace('hall_lo', [[-68, -114], [-50, -115], [-27, -113]], 11, 61.9, { inside: [-40, -80], grp: 'w', top: 'turf', mat: 'rubble', stairs: [2], rail: 'low' });
  // bailey terraces east of the drive
  terrace('east_hi', [[26, -103], [36, -112], [40, -126], [43, -136]], 16, 63.2, { inside: [60, -110], grp: 'e', top: 'flags', mat: 'sand', stairs: [2], foot: 61.2, rail: 'baluster' });
  terrace('east_lo', [[22, -112], [28, -118], [31, -130], [33, -140]], 11, 61.2, { inside: [60, -110], grp: 'e', top: 'turf', mat: 'rubble', stairs: [2], rail: 'low' });

  // outworks stepping down the north-east shoulder
  const off = (pts, d, inside) => pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if (nx * (p[0] - inside[0]) + nz * (p[1] - inside[1]) < 0) { nx = -nx; nz = -nz; }
    return [p[0] + nx * d, p[1] + nz * d];
  });
  const NE = [[104, -190], [138, -172], [152, -152]], neIn = [110, -140];
  terrace('ne1', off(NE, 14, neIn), 15, { rise: 5, max: 67 }, { inside: neIn, grp: 'e', top: 'turf', mat: 'whin', rail: 'battle', cell: 10 });
  terrace('ne2', off([[106, -189], [138, -172], [144, -163]], 26, neIn), 14, { rise: 4, max: 63.5 }, { inside: neIn, grp: 'e', top: 'turf', mat: 'rubble', rail: 'low', cell: 10 });
  terrace('ne3', off([[112, -186], [136, -173]], 37, neIn), 13, { rise: 3, max: 60.5 }, { inside: neIn, grp: 'e', top: 'turf', mat: 'footing2', rail: 'ruin', cell: 9 });
  const NW = [[-186, -50], [-184, -58], [-170, -92], [-146, -108]], nwIn = [-140, -60];
  terrace('nw1', off(NW, 12, nwIn), 13, { rise: 4.5, max: 66 }, { inside: nwIn, grp: 'w', top: 'turf', mat: 'rubble', rail: 'battle', cell: 10 });
  terrace('nw2', off([[-180, -68], [-170, -92], [-150, -105]], 23, nwIn), 13, { rise: 3.5, max: 62.5 }, { inside: nwIn, grp: 'w', top: 'turf', mat: 'footing2', rail: 'low', cell: 10 });
  // a low revetment holding the bank west of the bailey
  terrace('w1', [[-148, -166], [-152, -144], [-160, -124]], 16, { rise: 3, max: 62 }, { inside: [-110, -150], grp: 'w', top: 'turf', mat: 'whin', rail: 'low', cell: 10 });

  // ---- arrowhead outworks
  const work = (id, x, z, yaw, s, o = {}) => {
    const F = { id, x, z, yaw, dx: Math.sin(yaw), dz: Math.cos(yaw), s, ...o };
    F.poly = [[-1, -0.6], [-1.15, 0.1], [0, 1.2], [1.15, 0.1], [1, -0.6]].map(([u, v]) => [u * s, v * s]);
    const W = F.poly.map(([u, v]) => local(F, u, v));
    const bad = [[x, z], ...F.poly.map(([u, v]) => local(F, u * 1.35, v * 1.35))].map((p) => Q.why(p[0], p[1], 1)).find(Boolean);
    if (bad) { drop(id, bad); return; }
    const hs = W.map((p) => S.ground(p[0], p[1]));
    F.lo = Math.min(...hs); F.y = o.y ?? Math.round(Math.max(...hs, S.ground(x, z)) + (o.rise ?? 4));
    O.works.push(F);
  };
  work('ne_horn', 148, -190, Math.atan2(0.6, -0.8), 12, { grp: 'e', y: 69, mat: 'whin', crown: 'hoard', roof: 'shingle' });
  work('nw_horn', -180, -100, Math.atan2(-0.75, -0.65), 10, { grp: 'w', y: 67, mat: 'rubble', kind: 'flare', roof: 'stoneslate' });
  work('w_redan', -136, -176, Math.atan2(-0.85, -0.5), 10, { grp: 'w', rise: 4, mat: 'romanesque', crown: 'pepper', roof: 'lead' });
  work('e_redan', 47, -150, Math.atan2(0.45, -0.9), 7, { grp: 'e', rise: 5, mat: 'rubble', crown: 'open' });

  O.report.gate = !!O.gate; O.report.postern = !!O.postern;
  O.report.walls = O.walls.map((w) => w.id + ':' + w.segs.length).join(' ');
  O.report.terraces = O.terraces.map((t) => t.id + ':' + t.cells.length).join(' ');
  O.report.works = O.works.length; O.report.towers = O.towers.length;
}

// ------------------------------------------------------------------ emission
export function build(C) {
  const O = C.outworks; if (!O) return;
  for (const k of ['w', 'e']) C.each('enceinte_n' + k, (g) => {
    C.pal = C.T.palette('rubble', 'trim_dark', 'slate', 'trim');
    if (k === 'e' && O.gate) gatehouse(C, O.gate);
    if (k === 'w' && O.postern) postern(C, O.postern);
    g.resetM(); g.reset();
    for (const W of O.walls) if ((W.id === 'east') === (k === 'e')) curtain(C, W);
    for (const t of O.towers) if (t.grp === k) drum(C, t);
    for (const T of O.terraces) if (T.grp === k) terrace(C, T);
    for (const F of O.works) if (F.grp === k) hornwork(C, F);
    g.resetM(); g.reset();
  }, { dists: [70, 280] });
}

const pal = (C, wall, trim = 'trim_dark', roof = 'slate') => { C.pal = C.T.palette(wall, trim, roof, trim); };
const crenel = (C, x0, x1, y, z, wall, trim = 'trim_dark', kind = 'rough') => K.battlement(C.g, x0, x1, y, z, { wall, trim, t: 0.6, mw: 1.9, kind, put: (x, yy, zz, w) => L.merl(C, x, yy, zz, w, kind) });

/** Wall face in the current frame with damp at the foot and grime under the head. */
function face(g, x0, x1, y0, y1, z, gnd, o = {}) {
  const rows = g.lod === 2 ? [y0, y1] : [y0, Math.max(y0 + 0.1, gnd), Math.min(y1 - 0.2, gnd + 2.6), Math.max(gnd + 2.7, y1 - 2.2), y1].filter((v, i, a) => v >= y0 && v <= y1 && (i === 0 || v > a[i - 1] + 0.05));
  if (rows[rows.length - 1] < y1) rows.push(y1);
  const cols = g.lod === 0 ? Math.max(1, Math.round((x1 - x0) / 4)) : 1, base = g.nv, t0 = g._t.slice();
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= cols; i++) {
    const x = lerp(x0, x1, i / cols), y = rows[j], p = g.tp(x, y, z), r = hash(Math.round(p[0]), Math.round(p[2]), 3.3);
    const foot = clamp(1 - (y - gnd) / 3, 0, 1), head = clamp(1 - (y1 - y) / 2.4, 0, 1);
    g.damp(foot * (0.35 + r * 0.3)).grime(head * (0.2 + r * 0.5) * (o.grime ?? 1)).ao(1 - foot * 0.2);
    g.v(x, y, z, 0, 0, 1);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < cols; i++) { const a = base + j * (cols + 1) + i; g.qi(a, a + 1, a + cols + 2, a + cols + 1); }
  g.extra(); g.tint(t0);
}

/** Battered talus along a face. */
function talus(g, x0, x1, bot, gnd, h, out) {
  g.damp(0.35);
  g.quad([x0, bot, out + 0.3], [x1, bot, out + 0.3], [x1, gnd - 0.5, out], [x0, gnd - 0.5, out]);
  g.quad([x0, gnd - 0.5, out], [x1, gnd - 0.5, out], [x1, gnd + h, 0], [x0, gnd + h, 0]);
  g.damp(0);
  if (g.lod < 2) { g.poly([[x1, gnd + h, 0], [x1, gnd - 0.5, out], [x1, bot, out + 0.3], [x1, bot, 0]]); g.poly([[x0, bot, 0], [x0, bot, out + 0.3], [x0, gnd - 0.5, out], [x0, gnd + h, 0]]); }
}

function archRing(g, op, th, trim) {
  g.mat(trim);
  if (g.lod === 0) H.voussoirs(g, op, th, -0.1, 0.18, Math.round(op.w * 2.2) | 1, true);
  else if (g.lod === 1) g.sweep(op.head, [[0, 0, 0.7], [0, 0.18], [th, 0.18], [th + 0.1, 0]]);
}

/** A block pierced by a through passage along Z, centred on the origin. */
function passage(g, X, D, top, op, wall, trim, bot = -6) {
  for (const s of [1, -1]) {
    g.at(0, 0, s * D, s > 0 ? 0 : Math.PI);
    g.mat(wall); K.wallWithHoles(g, -X, bot, X, top, [{ x: 0, y: 0, op }]);
    g.rect(-op.w / 2, bot, op.w / 2, 0, 0);
    archRing(g, op, clamp(op.w * 0.1, 0.5, 1.1), trim);
    if (g.lod < 2) for (const k of [-1, 1]) for (let y = 0, i = 0; y < op.spring - 0.3; y += 0.9, i++) {
      const w = i % 2 ? 0.6 : 1.0; g.mat(trim).box(k * op.w / 2, y, -0.1, k * (op.w / 2 + w), Math.min(op.spring, y + 0.88), 0.14, 'z');
    }
    g.pop();
  }
  g.mat(wall).sweep(op.path, [[0, -D, 0.85], [0, 0, 0.6], [0, D, 0.85]], { crease: 50 });
  g.box(-X, bot, -D, X, top, D, 'yYzZ');
}

function drum(C, t) {
  const st = STYLES.towerhouse, wall = t.wall || 'rubble';
  let lo = t.gy; for (let i = 0; i < 6; i++) lo = Math.min(lo, C.site.ground(t.x + Math.cos(i) * t.r, t.z + Math.sin(i) * t.r));
  const g = C.g;
  g.mat('footing2').damp(0.3).lathe([[t.r + 1.3, lo - 8], [t.r + 1.1, t.gy], [t.r - 0.05, t.gy + 3.2]], { x: t.x, z: t.z, seg: g.L(20, 12, 8), uv: 'y' }); g.damp(0);
  H.turret(C, { x: t.x, z: t.z, r: t.r, y0: t.gy, y1: t.gy + t.h, gy: lo, roofH: t.r * (t.roofK || 2.6), base: 'ground', st, wall, trim: t.trim || 'trim_dark', mat: t.mat || 'slate_moss', kind: t.kind || 'flare', crown: t.crown, fire: t.fire, winEvery: 6, winFrom: t.gy + 3, tiers: 0, lit: t.lit ?? 0.5, face: t.face });
}

function gatehouse(C, G) {
  const g = C.g, { hw, D, tr, tx } = G, wall = 'romanesque', trim = 'trim_warm', X = tx, top = 17;
  pal(C, wall, trim, 'slate_purple');
  g.at(G.x, G.y, G.z, G.yaw);
  const op = opening('drop', hw * 2, 11.5, g.L(10, 6, 3), { rise: 5.8 });
  passage(g, X, D, top, op, wall, trim);
  // ribs inside the vault
  if (g.lod < 2) { g.mat(trim); for (const z of [-2.2, 0, 2.2]) g.sweep(op.head, [[0, z - 0.25, 0.7], [-0.3, z - 0.2, 0.8], [-0.3, z + 0.2, 0.8], [0, z + 0.25, 0.7]]); }
  if (g.lod < 2) K.portcullis(g, op, D - 1.4, 0.3);
  // gate leaves folded back against the passage walls
  for (const s of [-1, 1]) {
    g.mat('oak').box(s * (hw - 0.05), 0.1, -D + 0.3, s * (hw - 0.3), 5.6, 0.6);
    if (g.lod === 0) { g.mat('iron'); for (const y of [1, 2.8, 4.6]) g.box(s * (hw - 0.28), y, -D + 0.3, s * (hw - 0.36), y + 0.18, 0.4); }
  }
  for (const s of [1, -1]) {
    g.at(0, 0, s * D, s > 0 ? 0 : Math.PI);
    g.mat(trim).mould(-X, X, PROF.band(12.6, 0.4, 0.25, g.lod));
    K.machicolation(g, -X + 3, X - 3, top, { wall, trim, out: 0.8, h: 1.6, pitch: 1.2 });
    crenel(C, -X + 3, X - 3, top, 0.8, wall, trim, 'plain');
    g.mat(trim).floor(-X + 3, -0.1, X - 3, 0.8, top);
    for (const k of [-1, 1]) L.xlight(C, 'xwin_pr', k * 3.6, 13.2, 0, { s: 0.95, lit: 1, gain: 1.4 });
    if (s > 0) { L.reliefAt(C, 0, 13.0, 0.02, 2.6, 0); for (const k of [-1, 1]) L.torchAt(C, k * (hw + 0.9), 4.2, 0.1, { i: 22, r: 16, max: 700 }); }
    else L.lanternAt(C, 0, 14.6, 0, { s: 1.4 });
    g.pop();
  }
  g.mat('flags').floor(-X, -D, X, D, top);
  g.at(0, top, -0.4);
  capHouse(C, 11, 6.4, 10, { wall: 'sand', trim, mat: 'slate_purple', wh: 3.6, gh: 6.5, win: 'xwin_pf' });
  g.pop();
  L.lamp(C, 0, 8, 0, { i: 24, r: 16, max: 600, glow: 1 });
  for (const s of [-1, 1]) C.solid(s * hw, -4, -D, s * X, top, D, TAG);
  C.solid(-hw, 8, -D, hw, top, D, TAG);
  C.anchor('gatehouse', 0, 0, 0, ['gate'], { yaw: Math.PI });
  g.pop();
  for (const s of [-1, 1]) {
    const [x, z] = local(G, s * tx, 1.2);
    drum(C, { x, z, r: tr, h: 20, gy: G.y, wall, trim, kind: 'bell', mat: 'slate_purple', roofK: 3.0, lit: 1, face: G.yaw + s * 0.6 });
  }
  // low flanking walls inside the gate
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const [x, z] = local(G, s * 8.2, -(D + 4 + i * 5)), y = C.site.ground(x, z);
    if (C.outworks.Q.why(x, z, 1, { path: true }) || C.outworks.Q.pathDist(x, z) < 2.5) continue;
    g.at(x, y, z, G.yaw);
    const h = 1.4 - i * 0.4;
    g.mat('rubble').box(-0.5, -3, -2.5, 0.5, h, 2.5, 'yY');
    g.mat('trim_dark').box(-0.6, h, -2.5, 0.6, h + 0.2, 2.5, 'y');
    C.solid(-0.5, -2, -2.5, 0.5, h + 0.2, 2.5, TAG);
    if (i === 1) { g.mat(wall).block(0, -2, -2.6, 1.5, 4.2, 1.5, 'y'); g.mat(trim).block(0, 2.2, -2.6, 1.8, 0.3, 1.8); L.beastAt(C, 0, 2.5, -2.6, 1.8, s > 0 ? 0 : 1, Math.PI); }
    g.pop();
  }
}

function postern(C, G) {
  const g = C.g, { hw, D, tr, tx } = G, wall = 'rubble', trim = 'trim_dark', top = 9.5;
  pal(C, wall, trim, 'stoneslate');
  g.at(G.x, G.y, G.z, G.yaw);
  const op = opening('round', hw * 2, 7, g.L(8, 5, 3));
  passage(g, tx, D, top, op, wall, trim);
  for (const s of [1, -1]) { g.at(0, 0, s * D, s > 0 ? 0 : Math.PI); crenel(C, -tx + 2, tx - 2, top, 0.2, wall, trim); if (s > 0) L.torchAt(C, hw + 0.7, 3.4, 0.1); g.pop(); }
  g.mat('setts').floor(-tx, -D, tx, D, top);
  for (const s of [-1, 1]) C.solid(s * hw, -4, -D, s * tx, top, D, TAG);
  C.solid(-hw, 5.5, -D, hw, top, D, TAG);
  g.pop();
  for (const s of [-1, 1]) { const [x, z] = local(G, s * tx, 0.6); drum(C, { x, z, r: tr, h: 12, gy: G.y, wall: 'romanesque', trim, kind: 'flare', mat: 'stoneslate', roofK: 2.6 }); }
}

function curtain(C, W) {
  const g = C.g, S = C.site, t = 3;
  for (const s of W.segs) {
    let [p, q] = [s.p, s.q], dx = q[0] - p[0], dz = q[1] - p[1]; const len = Math.hypot(dx, dz); dx /= len; dz /= len;
    const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
    if (-dz * (mx - W.inside[0]) + dx * (mz - W.inside[1]) < 0) { [p, q] = [q, p]; dx = -dx; dz = -dz; }
    const nx = -dz, nz = dx, seed = hash(mx, mz, 2.1), ms = hash(s.i, W.id.length, 8);
    const g0 = S.ground(...p), g1 = S.ground(...q), go = S.ground(mx + nx * 5, mz + nz * 5);
    const h = s.arch ? Math.max(s.h, 7.5) : s.h;
    const y = Math.round(Math.max(g0, g1) + h), gnd = Math.min(g0, g1) - y, bot = Math.min(gnd, go - y) - 8;
    const wall = ms < 0.55 ? W.mat : ms < 0.8 ? 'whin' : 'rubble';
    pal(C, wall);
    g.wall(p[0] + nx * t / 2, y, p[1] + nz * t / 2, nx, nz);
    if (s.arch) {
      const aw = 4.2, base = Math.max(g0, g1) - y, op = opening('round', aw, 5.2, g.L(7, 4, 3));
      g.at(len / 2, base, -t / 2);
      passage(g, len / 2 + 0.05, t / 2, -base, op, wall, 'trim_dark', bot - base);
      C.solid(-len / 2, -4, -t / 2, -aw / 2, -base, t / 2, TAG); C.solid(aw / 2, -4, -t / 2, len / 2, -base, t / 2, TAG); C.solid(-aw / 2, 4.4, -t / 2, aw / 2, -base, t / 2, TAG);
      g.pop();
    } else {
      g.mat(wall).tint(0.94 + seed * 0.12);
      face(g, -0.05, len + 0.05, bot, 0, 0, gnd);
      g.at(len, 0, -t, Math.PI); face(g, -0.05, len + 0.05, bot, 0, 0, gnd, { grime: 0.6 }); g.pop();
      g.box(-0.05, bot, -t, len + 0.05, 0, 0, 'yYzZ'); g.tint(1);
      g.mat('footing2'); talus(g, -0.1, len + 0.1, bot, gnd, Math.min(2.6, h * 0.35), 1.5);
      if (s.k % 2 === 1) { g.at(0.9, gnd, 0); K.buttress(g, { w: 1.8, d: 2.4, h: h - 1.6, kind: 'stepped', stages: 2, wall, trim: 'trim_dark', drop: 8 }); g.pop(); }
      else if (seed < 0.7) L.xlight(C, 'slit', len / 2, gnd + h * 0.45, 0, { s: 1.2, lit: 0.5 });
      C.solid(0, gnd - 3, -t, len, 1.2, 0.6, TAG);
      if (C.rec && seed > 0.62) C.ivy.push({ o: g.tp(0.5, gnd, 0.25), t: [dx, dz], n: [nx, nz], w: len - 1, h: -gnd, seed, kind: 'climb', holes: [], lush: 0.7, species: 'ivy' });
      else if (seed < 0.2) hangIvy(C, len / 2, 0.2, 0.3, len * 0.7, Math.min(6, h - 1), seed + 5);
      if (seed > 0.3 && seed < 0.45) { g.at(len * 0.5, gnd - 0.5, 1.2); outcrop(g, 2.6, 1.6, 1.8 + seed * 3, seed, { bury: 5 }); g.pop(); }
    }
    g.mat('setts').floor(0, -t, len, 0, 0);
    if (g.lod < 2) g.mat('trim_dark').mould(0, len, PROF.roll(-0.4, 0.2, g.lod));
    crenel(C, 0, len, 0, 0.15, wall);
    g.mat(wall).box(0, 0, -t, len, 0.9, -t + 0.4, 'y');
    if (s.k === 1 && s.i % 2 === 0) L.brazierAt(C, len / 2, 0, -t / 2, { s: 1.1, col: false });
    g.pop();
  }
}

/** Height of any terrace deck covering (x,z). */
function deckAt(C, x, z) {
  let y = -1e9;
  for (const T of C.outworks.terraces) for (const c of T.cells) {
    const Q = [c.a, c.b, c.c, c.d]; let s = 0, inside = true;
    for (let i = 0; i < 4; i++) { const p = Q[i], q = Q[(i + 1) % 4], cr = Math.sign((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])); if (s && cr !== s) { inside = false; break; } s = cr; }
    if (inside) y = Math.max(y, c.y);
  }
  return y;
}

function terrace(C, T) {
  const g = C.g, S = C.site, wall = T.mat || 'rubble', have = new Map(T.cells.map((c) => [c.i, c]));
  pal(C, wall);
  T.cells.forEach((c, idx) => {
    const { a, b, y } = c, [nx, nz] = c.n, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const seed = hash(a[0], a[1], 4.4), gnd = Math.min(S.ground(...a), S.ground(...b), c.gf) - y, bot = Math.min(gnd, c.lo - y) - 8, hgt = -gnd;
    // deck
    g.mat(T.top || 'turf');
    if (T.top === 'turf') g.tint(0.9 + seed * 0.15);
    g.quad([a[0], y, a[1]], [b[0], y, b[1]], [c.c[0], y, c.c[1]], [c.d[0], y, c.d[1]]);
    g.tint(1);
    // end and back skirts
    g.mat(wall);
    const skirt = (p, q, y0) => { const w4 = [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y, q[1]], [p[0], y, p[1]]]; g.quad(...w4); g.quad(w4[1], w4[0], w4[3], w4[2]); };
    const pv = have.get(c.i - 1), nx2 = have.get(c.i + 1);
    if (!pv || pv.y < y) skirt(a, c.d, pv ? pv.y : y + bot);
    if (!nx2 || nx2.y < y) skirt(b, c.c, nx2 ? nx2.y : y + bot);
    skirt(c.d, c.c, y + bot);
    const depth = Math.min(Math.hypot(c.d[0] - a[0], c.d[1] - a[1]), Math.hypot(c.c[0] - b[0], c.c[1] - b[1]));
    g.wall(a[0], y, a[1], nx, nz);
    C.solid(0, bot, -depth, len, 0, 0, TAG);
    let stair = T.stairs?.includes(idx) && hgt > 0.6;
    const fx = (a[0] + b[0]) / 2 + nx * 3, fz = (a[1] + b[1]) / 2 + nz * 3;
    const rise = stair ? y - Math.max(deckAt(C, fx, fz), S.ground(fx, fz)) : 0;
    if (rise < 0.6 || C.outworks.Q.why(fx + nx * rise * 1.5, fz + nz * rise * 1.5, 1)) stair = false;
    g.mat(seed < 0.75 ? wall : 'footing2').tint(0.92 + seed * 0.14);
    face(g, -0.15, len + 0.15, bot, 0, 0, gnd); g.tint(1);
    if (hgt > 2.2) { g.mat('footing2'); talus(g, -0.2, len + 0.2, bot, gnd, Math.min(1.8, hgt * 0.4), 0.5 + hgt * 0.12); }
    g.mat('trim_dark').mould(-0.15, len + 0.15, PROF.band(-0.45, 0.4, 0.22, Math.max(1, g.lod)));
    // blind relieving arches on taller revetments
    if (hgt > 4.5 && g.lod < 2 && !stair) {
      const op = opening('round', Math.min(4.5, len - 3.5), hgt - 2.2, g.L(6, 4), { maxRise: 2 });
      g.at(len / 2, gnd + 1.2, 0);
      g.mat(wall).ao(0.6).tint(0.8).fill(op.path, 0.03).reset();
      g.mat('trim_dark').sweep(op.path, [[0, 0, 0.6], [0, 0.3], [0.5, 0.3], [0.55, 0]]);
      g.pop();
    }
    if (!stair && hgt > 1.8) { g.at(0.7, gnd, 0); K.buttress(g, { w: 1.3, d: 0.8 + hgt * 0.25, h: hgt - 0.6, kind: 'stepped', stages: hgt > 5 ? 2 : 1, wall, trim: 'trim_dark', drop: 6 }); g.pop(); }
    // parapet
    const sw = 4.4, spans = stair ? [[0, len / 2 - sw / 2], [len / 2 + sw / 2, len]] : [[0, len]];
    for (const [x0, x1] of spans) {
      if (x1 - x0 < 0.4) continue;
      if (T.rail === 'battle') crenel(C, x0, x1, 0, 0.15, wall);
      else if (T.rail === 'ruin') { if (seed < 0.6) { const e = lerp(x0, x1, 0.4 + seed); g.mat(wall).box(x0, -0.2, -0.6, e, 0.5 + seed, 0.1, 'y'); } }
      else {
        const ph = T.rail === 'baluster' ? 0.95 : 0.6;
        g.mat(wall).box(x0, -0.2, -0.5, x1, ph, 0.1, 'yY');
        g.mat(T.rail === 'baluster' ? 'trim_warm' : 'trim_dark').box(x0 - 0.03, ph, -0.58, x1 + 0.03, ph + 0.16, 0.18, 'y');
        if (T.rail === 'baluster') { g.mat(wall).block(x0 + 0.4, 0, -0.2, 0.9, 1.5, 0.9, 'y'); g.mat('trim_warm').block(x0 + 0.4, 1.5, -0.2, 1.1, 0.2, 1.1); if (idx % 2 === 0) { C.put('lhead', x0 + 0.4, 2.2, -0.2, { group: 'castle:lamps', s: 1.1 }); L.lamp(C, x0 + 0.4, 2.4, -0.2, { i: 14, r: 14, max: 500 }); } }
      }
      if (T.rail !== 'ruin') C.solid(x0, 0, -0.5, x1, 1.1, 0.1, TAG);
    }
    if (stair) {
      const n = Math.max(2, Math.round(rise / 0.18)), run = n * 0.38;
      g.at(len / 2, -rise, run);
      K.steps(g, sw, rise, { riser: rise / n, tread: 0.38 });
      C.ramp([0, 0, 0], [0, rise, -run], sw, 'castle.steps');
      for (const s of [-1, 1]) { g.mat(wall).slabX([[0.2, -3], [-run, -3], [-run, rise + 0.9], [0.2, 0.9]], s * (sw / 2 + 0.3) - 0.3, s * (sw / 2 + 0.3) + 0.3); }
      g.pop();
    }
    // planting
    if (!stair && hgt > 1.5 && seed < 0.4) hangIvy(C, len / 2, 0.1, 0.3, len * 0.8, Math.min(hgt, 7), seed + 1);
    if (T.top === 'turf' && g.lod < 2) for (let i = 0; i < 2; i++) {
      const r = hash(seed, i, 9); if (r < 0.35) continue;
      const rr = 0.6 + r * 0.6;
      mass(g, len * (0.2 + 0.6 * hash(seed, i, 2)), rr * 0.35, -1.8 - hash(seed, i, 3) * 2.5, rr * 1.3, rr * 0.85, rr, r < 0.7 ? GREEN.dark : GREEN.leaf, r * 50, { n: 12, size: 0.9, amp: 0.2 });
    }
    if (hgt > 3 && seed > 0.7 && !stair) { g.at(len * 0.6, gnd - 0.4, 0.8); outcrop(g, 2.4, 1.5, Math.min(3, hgt * 0.6), seed, { bury: 6 }); g.pop(); }
    g.pop();
  });
}

/** Arrowhead bastion: battered flanks, a gun deck and a watch turret. */
function hornwork(C, F) {
  const g = C.g, wall = F.mat, P = F.poly, bot = F.lo - F.y - 12;
  pal(C, wall);
  g.at(F.x, F.y, F.z, F.yaw);
  const sc = (k) => P.map(([u, v]) => [u * k, v * k]);
  const ring = (A, y0, B, y1) => { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; g.quad([A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], [B[j][0], y1, B[j][1]], [B[i][0], y1, B[i][1]]); } };
  // P runs clockwise seen from above? ensure outward faces
  let area = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area > 0) P.reverse();
  const gl = Math.max(bot + 6, -6);
  g.mat('footing2').damp(0.3); ring(sc(1.16), bot, sc(1.12), gl); ring(sc(1.12), gl, sc(1.02), -2.5);
  const sk = Math.min(-3.5, (F.lo - F.y) * 0.6 - 1);
  ring(sc(1.42), bot, sc(1.36), sk); ring(sc(1.36), sk, sc(1.05), sk + 0.6); g.damp(0);
  g.mat(wall); ring(sc(1.02), -2.5, sc(1), 0);
  g.mat('trim_dark'); ring(sc(1.03), -1.3, sc(1.03), -0.9); ring(sc(1.03), -0.9, sc(1), -0.8);
  g.mat('setts').poly(P.map(([u, v]) => [u, 0, v]));
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    g.wall(a[0], 0, a[1], -dz, dx);
    crenel(C, 0.3, len - 0.3, 0, 0.2, wall);
    L.xlight(C, 'slit', len / 2, -4.2, F.s * 0.06, { s: 1.3, lit: 0.6 });
    if (i % 2 === 0) hangIvy(C, len * 0.4, 0.1, 0.5 + F.s * 0.03, len * 0.5, 6, hash(F.x, i));
    g.pop();
  }
  for (let i = 0; i < P.length; i++) {
    const a = P[i], r = hash(F.x, F.z, i); if (r < 0.4) continue;
    g.at(a[0] * 1.3, sk - 1, a[1] * 1.3, Math.atan2(a[0], a[1])); outcrop(g, 3, 2.2, 2.5 + r * 2, r, { bury: 10 }); g.pop();
  }
  // sentry box on the salient
  g.at(0, -1, F.s * 1.2);
  g.mat(wall).lathe([[0.3, -2.2], [1.5, -0.4], [1.5, 3.2]], { seg: g.L(10, 8, 6) });
  g.move(0, 3.2, 0); K.spire(g, 1.8, 3.6, { kind: 'dome', sides: 0, mat: 'lead' });
  g.pop();
  C.pillar(0, bot, 0, F.s * 0.9, -bot, TAG); C.pillar(0, bot, 0, F.s * 1.25, sk - bot, TAG);
  L.brazierAt(C, F.s * 0.55, 0, 0, { s: 1.3, col: false });
  g.pop();
  const [x, z] = local(F, 0, -F.s * 0.25);
  drum(C, { x, z, r: F.s * 0.36, h: F.y - C.site.ground(x, z) + 9, gy: C.site.ground(x, z), wall, crown: F.crown, kind: F.kind, mat: F.roof, fire: true, face: F.yaw });
}
