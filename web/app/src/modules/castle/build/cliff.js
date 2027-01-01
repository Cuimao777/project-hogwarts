// Cliff works: terraces, retaining walls, arcaded substructures, bastions, stairs clinging to the rock,
// and the outer enceinte on the landward side.
import * as H from './heroes/common.js';
import { archSpan } from './bridges.js';
import { pier } from './found.js';
import { STYLES } from './styles.js';
import { shapeSDF } from './site.js';
import { crown as capCrown } from './caps.js';
const { K, L, opening, PROF, TAU, lerp, clamp, hash } = H;

/** March from (x,z) along (dx,dz) until ground drops below th. */
function edge(S, x, z, dx, dz, th, max = 80) { for (let t = 0; t < max; t += 0.5) if (S.ground(x + dx * t, z + dz * t) < th) return t; return max; }

// Terrace runs: sample along a baseline, pushing outward to the cliff edge.
const RUNS = [
  { id: 'sw', a: [-178, 16], b: [-146, 30], out: [-0.35, 0.94], y: 63.6, depth: 22, kind: 'arcade' },
  { id: 'mid', a: [-50, 40], b: [-26, 40], out: [0.1, 1], y: 63.6, depth: 22, kind: 'arcade', back: 6 },
  { id: 'lib', a: [-4, 44], b: [30, 48], out: [-0.13, 0.99], y: 63.6, depth: 34, kind: 'gallery', push: 1.5 },
  { id: 'hm', a: [52, 36], b: [74, 40], out: [0, 1], y: 63.6, depth: 34, kind: 'arcade', push: 1 },
  { id: 'se', a: [122, 58], b: [150, 52], out: [0.3, 0.95], y: 63.6, depth: 26, kind: 'wall' },
  { id: 'ledge_w2', a: [-122, 62], b: [-96, 66], out: [-0.1, 1], y: 39.5, depth: 30, kind: 'wall' },
  { id: 'ledge_e', a: [110, 68], b: [126, 70], out: [0.1, 1], y: 45.5, depth: 30, kind: 'wall' },
  { id: 'gorge_w', a: [150, -60], b: [150, -12], out: [1, 0], y: 63.6, depth: 24, kind: 'wall' },
  { id: 'gorge_w2', a: [150, 20], b: [146, 46], out: [1, 0.1], y: 63.6, depth: 24, kind: 'arcade' },
    { id: 'gorge_e', a: [222, 22], b: [232, 52], out: [-0.95, 0.3], y: 63.6, depth: 26, kind: 'wall' },
  { id: 'outer_e', a: [296, -12], b: [276, 30], out: [0.9, 0.42], y: 63.6, depth: 26, kind: 'arcade', back: 10 },
  { id: 'outer_s', a: [276, 34], b: [262, 66], out: [0.9, 0.42], y: 63.6, depth: 24, kind: 'wall', back: 10 },
  { id: 'outer_n', a: [262, -50], b: [290, -40], out: [0.3, -0.95], y: 63.4, depth: 16, kind: 'wall', back: 8 },
  { id: 'west', a: [-184, -24], b: [-188, 4], out: [-1, 0.1], y: 63.6, depth: 18, kind: 'wall' },
];
// Bastion towers rooted in the cliff: [x, z, r, top, style, crown]
const BASTIONS = [
  [-150, 46, 5.5, 72, 'romanesque', 'hoard'], [-5, 61, 5, 70, 'founders', 'open'], [64, 60, 6.5, 80, 'founders', 'bell'],
  [146, 62, 6, 78, 'towerhouse', 'caphouse'], [162, -40, 5, 76, 'romanesque', 'helm'],
  [292, 36, 6, 78, 'baronial', 'witch'], [222, 52, 5, 74, 'romanesque', 'open'], [-195, 12, 5, 76, 'romanesque', 'flare'], [124, 74, 4.5, 56, 'founders', 'pepper'],
  [-140, 66, 4.5, 46, 'founders', 'open'], [170, -128, 5, 76, 'towerhouse', 'witch'],
];
// Landward enceinte: polylines of curtain wall with drum towers at the vertices.
const ENCEINTE = [
  { id: 'nw', pts: [[-191, -24], [-184, -58], [-170, -92], [-140, -112], [-104, -116]], h: 6 },
  { id: 'ne', pts: [[44, -92], [52, -124], [70, -170], [100, -192], [138, -172], [168, -128]], h: 7 },
];

const nearHarbour = (x, z) => Math.hypot(x + 176, z - 42) < 20;
const nearSett = (x, z) => x > -80 && x < -46 && z > 48;

export function plan(C) {
  const S = C.site; C.runs = []; C.bastions = []; C.enceinte = [];
  const courts = C.plan.courtyards || [];
  for (const R of RUNS) {
    const len = Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1]), n = Math.max(2, Math.round(len / 9));
    const ol = Math.hypot(...R.out), o = [R.out[0] / ol, R.out[1] / ol];
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const x = lerp(R.a[0], R.b[0], i / n), z = lerp(R.a[1], R.b[1], i / n);
      const t = edge(S, x, z, o[0], o[1], R.y - 5);
      pts.push({ x, z, t: t + (R.push ?? 0.5) });
    }
    const ts = pts.map((p, i) => (pts[Math.max(0, i - 1)].t + p.t * 2 + pts[Math.min(n, i + 1)].t) / 4);
    pts.forEach((p, i) => {
      p.t = Math.max(3, ts[i]); p.e = [p.x + o[0] * p.t, p.z + o[1] * p.t];
      // paving reaches back until it meets a building or a court
      let bk = 2; const maxB = Math.min(p.t + 6, R.back ?? 24);
      while (bk < maxB) { const x = p.e[0] - o[0] * bk, z = p.e[1] - o[1] * bk; if (S.solidAt(x, R.y + 1, z, null, -1) || courts.some((c) => Math.hypot(c.center[0] - x, c.center[1] - z) < c.radius + 3) || S.extra.some((e) => e.y0 < R.y + 1 && e.y1 > R.y && shapeSDF(e, x, z) < 0)) break; bk += 1; }
      p.b = [p.e[0] - o[0] * bk, p.e[1] - o[1] * bk];
    });
    const segs = [];
    for (let i = 0; i < n; i++) {
      const A = pts[i], B = pts[i + 1], mx = (A.e[0] + B.e[0]) / 2, mz = (A.e[1] + B.e[1]) / 2;
      const hit = S.solids.some((b) => !b.underground && b.topY > R.y - 2 && b.minY < R.y + 2 && (shapeSDF(b, mx, mz) < 1 || shapeSDF(b, A.e[0], A.e[1]) < 0.5 || shapeSDF(b, B.e[0], B.e[1]) < 0.5));
      if (hit || S.kept(mx, mz, 3, R.y - R.depth, R.y + 3, ['fall', 'door', 'path'])) continue;
      if (S.extra.some((e) => e.y0 < R.y + 2 && e.y1 > R.y - 1 && shapeSDF(e, mx, mz) < 1)) continue;
      if (S.coversWindow(mx, mz, 4, R.y - 3, R.y + 3, { only: (w) => w.seeThrough, reach: 8 })) continue;
      segs.push(i);
    }
    C.runs.push({ ...R, o, pts, segs });
  }
  for (const [x, z, r, top, sid, crown] of BASTIONS) {
    if (nearHarbour(x, z) || nearSett(x, z)) continue;
    if (S.solids.some((b) => !b.underground && b.topY > 0 && shapeSDF(b, x, z) < r * 0.6)) continue;
    if (S.kept(x, z, r, top - 60, top + 10, ['fall', 'door', 'nav', 'path', 'bridge'])) continue;
    if (S.extra.some((e) => e.y1 > top - 10 && shapeSDF(e, x, z) < r)) continue;
    let gy = 1e9; for (let i = 0; i < 8; i++) gy = Math.min(gy, S.ground(x + Math.cos(i) * r, z + Math.sin(i) * r));
    const st = STYLES[sid];
    C.bastions.push({ x, z, r, top, gy, st, crown });
    S.occupy({ center: [x, z], radius: r, y0: gy - 20, y1: top + 10 });
  }
  for (const E of ENCEINTE) {
    const segs = [];
    for (let i = 1; i < E.pts.length; i++) {
      const a = E.pts[i - 1], b = E.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let ok = true;
      for (let t = 0; t <= 1; t += 0.1) { const x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), y = S.ground(x, z); if (S.kept(x, z, 3, y, y + E.h, ['path', 'nav', 'door', 'cam']) || S.extra.some((e) => e.owner === 'harbour' && e.y1 > y - 4 && shapeSDF(e, x, z) < 3)) { ok = false; break; } }
      if (ok) segs.push([a, b, i]);
    }
    C.enceinte.push({ ...E, segs });
  }
}

export function build(C) {
  const groups = { w: [], c: [], e: [] }, grp = (x) => (x < -60 ? 'w' : x < 140 ? 'c' : 'e');
  for (const R of C.runs) groups[grp(R.a[0])].push(R);
  for (const k in groups) C.each('cliff_' + k, () => {
    C.pal = C.T.palette('footing', 'trim_dark', 'slate', 'trim');
    for (const R of groups[k]) terrace(C, R);
    for (const b of C.bastions) if (grp(b.x) === k) bastion(C, b);
    C.pal = C.T.palette('footing', 'trim_dark', 'slate', 'trim');
    if (k === 'w') { aqueduct(C, [-88, 44, 68], [-95, 30, 80]); }
    if (k === 'c') { outfall(C); undercroft(C); wallStair(C, [-43, 63.6, 57], [-19, 50, 61]); }
    if (k === 'e') wallStair(C, [162, 63.6, -64], [164, 48, -100]);
  }, { dists: [80, 300] });
  for (const E of C.enceinte) C.each('enceinte_' + E.id, () => { C.pal = C.T.palette('rubble', 'trim_dark', 'slate', 'trim'); enceinte(C, E); }, { dists: [70, 280] });
}

function terrace(C, R) {
  const g = C.g, S = C.site, y = R.y;
  const set = new Set(R.segs);
  for (const i of R.segs) {
    const A = R.pts[i], B = R.pts[i + 1];
    let p = A.e, q = B.e;
    let dx = q[0] - p[0], dz = q[1] - p[1]; const len = Math.hypot(dx, dz); dx /= len; dz /= len;
    let b0 = A.b, b1 = B.b;
    if (-dz * R.o[0] + dx * R.o[1] < 0) { [p, q] = [q, p]; [b0, b1] = [b1, b0]; dx = -dx; dz = -dz; }
    const nx = -dz, nz = dx, seed = hash(p[0], p[1], 3);
    g.mat(R.y > 60 ? 'flags' : 'setts');
    g.quad([p[0], y, p[1]], [q[0], y, q[1]], [b1[0], y, b1[1]], [b0[0], y, b0[1]]);
    const gy = Math.min(S.ground(p[0] + nx * 4, p[1] + nz * 4), S.ground(q[0] + nx * 4, q[1] + nz * 4), S.ground(p[0], p[1]));
    const D = clamp(y - gy + 4, 8, R.depth), bot = -D - 20;
    g.mat('footing');
    for (const [e, b, end] of [[A.e, A.b, !set.has(i - 1)], [B.e, B.b, !set.has(i + 1)]]) if (end) {
      const w4 = [[e[0], y + bot, e[1]], [b[0], y + bot, b[1]], [b[0], y, b[1]], [e[0], y, e[1]]]; g.quad(...w4); g.quad(w4[1], w4[0], w4[3], w4[2]);
    }
    // back skirt so no gap shows under the paving
    { const w4 = [[b0[0], y - 6, b0[1]], [b1[0], y - 6, b1[1]], [b1[0], y, b1[1]], [b0[0], y, b0[1]]]; g.quad(w4[1], w4[0], w4[3], w4[2]); }
    g.wall(p[0], y, p[1], nx, nz);
    const deep = Math.min(Math.hypot(b0[0] - p[0], b0[1] - p[1]), Math.hypot(b1[0] - q[0], b1[1] - q[1]));
    C.solid(0, -1, -deep, len, 0, 0, 'castle.terrace');
    const bat = D * 0.12;
    const band = (y0, o0, y1, o1, e = 0.4) => g.quad([-e, y0, o0], [len + e, y0, o0], [len + e, y1, o1], [-e, y1, o1]);
    if (R.kind !== 'wall' && D > 14) {
      // arcaded substructure over a stepped, battered foot
      const ah = Math.min(D - 6, 14), aw = len - 3.4, top = -2.5, rec = 2.4;
      const op = opening(R.kind === 'gallery' ? 'drop' : 'round', aw, ah, g.L(8, 5, 3), { maxRise: ah * 0.55 });
      g.at(len / 2, top - ah, 0);
      K.wallWithHoles(g, -len / 2 - 0.3, 0, len / 2 + 0.3, ah - top, [{ x: 0, y: 0, op }]);
      g.sweep(op.path, [[0, -rec, 0.4], [0, 0, 0.8]]);
      g.ao(0.5).damp(0.4).fill(op.path, -rec).reset();
      g.floor(-aw / 2, -rec, aw / 2, 0, 0);
      if (g.lod < 2) { g.mat('trim_dark'); if (g.lod === 0) H.voussoirs(g, op, 0.9, -0.1, 0.15, 15, true); else g.sweep(op.head, [[0, 0], [0.1, 0.2], [0.9, 0.2], [1, 0]]); }
      if (R.kind === 'gallery' || seed < 0.4) {
        const n = R.kind === 'gallery' ? 2 : 1, lo = opening('round', 1.3, 3, 3);
        for (let k = 0; k < n; k++) for (let r = 0; r < (ah > 12 ? 2 : 1); r++) { g.at((k - (n - 1) / 2) * 2.4, ah - op.rise - 4 - r * 5, -rec); L.glaze(C, lo, 0.05, { lit: 0.9, glow: 1.4 }); g.pop(); }
      }
      g.pop();
      g.mat('footing');
      const yb = top - ah;
      band(yb - 1.2, 1.0, yb, 0); band(yb - 9, 2.2, yb - 1.2, 1.0); band(yb - 10.2, 3.2, yb - 9, 2.2);
      g.damp(0.3); band(bot, 3.2 + bat * 1.5, yb - 10.2, 3.2, 0.8); g.damp(0);
    } else {
      g.mat(seed < 0.6 ? 'footing' : 'footing2');
      const m1 = -D * 0.35, m2 = -D * 0.7;
      band(m1, bat * 0.4, 0, 0); band(m1 - 1, bat * 0.4 + 0.8, m1, bat * 0.4); band(m2, bat * 0.8 + 0.8, m1 - 1, bat * 0.4 + 0.8);
      band(m2 - 1, bat * 0.8 + 1.6, m2, bat * 0.8 + 0.8); g.damp(0.3); band(bot, bat * 1.8 + 2, m2 - 1, bat * 0.8 + 1.6, 0.8); g.damp(0);
      if (seed < 0.5) L.xlight(C, 'slit', len / 2, -5.5, bat * 0.2, { s: 1.8, lit: 0.8 });
    }
    // stepped raking pier at the joint
    const rs = hash(R.a[0], R.a[1], 9), form = rs < 0.45 ? 'spur' : rs < 0.8 ? 'chamfer' : 'square';
    if (R.kind !== 'wall' || i % 2 === 0) pier(g, { w: 2.8 + seed * 1.2, out: 3.5 + D * 0.15 + seed * 1.5, yb: bot, yg: -D, yt: -1.0 - seed * (R.kind === 'wall' ? 6 : 2.5), seed, top: 1.4, form });
    else if (seed < 0.6) pier(g, { w: 2.2, out: 3 + D * 0.12, yb: bot, yg: -D, yt: -D * 0.45, seed, top: 1.6, form });
    // parapet
    g.mat('trim_dark').mould(-0.2, len + 0.2, [[-0.1, -1.2, 0.6], [0.5, -0.6], [0.5, 0]]);
    if (R.kind === 'gallery') { K.balustrade(g, 0, len, 0, 0.4, { trim: 'trim', h: 1.2, t: 0.4 }); if (i % 2 === 0) { g.mat('trim').block(0, 0, 0.2, 0.9, 1.8, 0.9); C.put('lhead', 0, 2.3, 0.2, { group: 'castle:lamps', s: 1.3 }); L.lamp(C, 0, 2.5, -0.5, { i: 20, r: 16, max: 1200 }); } }
    else { K.battlement(g, -0.2, len + 0.2, 0, 0.5, { wall: 'footing', trim: 'trim_dark', kind: 'rough', t: 0.7, mw: 2, put: (x, yy, z, w) => L.merl(C, x, yy, z, w, 'rough') }); if (seed > 0.85) L.brazierAt(C, len / 2, 0, -2, { s: 1.2 }); }
    g.mat('trim_dark').floor(-0.2, -0.3, len + 0.2, 0.5, 0);
    C.solid(0, 0, -0.3, len, 1.5, 0.5, 'castle.terrace');
    if (seed < 0.6 && C.rec) { const hh = Math.min(D, 8 + seed * 14); C.ivy.push({ o: g.tp(0.5, -hh, R.kind !== 'wall' && D > 14 ? 0.05 : 0.4 + bat * 0.4 * Math.min(1, hh / (D * 0.35))), t: [dx, dz], n: [nx, nz], w: len - 1, h: hh, seed, kind: 'hang', holes: [], species: 'ivy' }); }
    if (i % 3 === 0) L.perch(C, len / 2, R.kind === 'gallery' ? 1.2 : 1.15, 0.2, ['crow']);
    g.pop();
  }
}

function bastion(C, b) {
  const g = C.g, { x, z, r, top, gy, st } = b, n = g.L(28, 16, 10), lo = { x, z, seg: n, uv: 'y' };
  const base = Math.min(gy, top - 10), H0 = top - base, fl = clamp(H0 * 0.11, 1.5, 6);
  const wall = st.wall === 'harl' ? 'rubble' : st.wall;
  C.pal = C.T.palette(wall, st.trim, st.roof, st.trim);
  // stepped batter
  const yTop = top - 9, stages = clamp(Math.round((yTop - base) / 14), 1, 5), prof = [[r + fl + 0.8, base - 25], [r + fl + 0.8, base]];
  const rAt = (t) => r + 0.4 + fl * (1 - t);
  for (let i = 1; i <= stages; i++) { const t = i / stages, yy = lerp(base, yTop, t), rr = rAt(t); prof.push([rr + 0.8, yy - 1.4], [rr + 0.8, yy - 1.0], [i === stages ? r : rr, yy]); }
  g.mat('footing').lathe(prof, lo);
  g.mat(wall).lathe([[r, yTop], [r, top]], lo);
  // a few broad roots on the downhill side
  const nr = 5;
  for (let i = 0; i < nr; i++) {
    const a = (i / nr) * TAU + hash(x, z) * 3, px = x + Math.sin(a) * (r + fl + 2), pz = z + Math.cos(a) * (r + fl + 2), pg = C.site.ground(px, pz);
    if (pg > top - 16) continue;
    g.at(x + Math.sin(a) * r, 0, z + Math.cos(a) * r, a);
    const s = hash(i, x, z);
    if (s < 0.25) { g.pop(); continue; }
    pier(g, { w: 3 + s, out: fl + 3.5 + s * 2, yb: Math.min(pg, base) - 20, yg: Math.min(pg, base), yt: lerp(base, yTop, 0.6 + s * 0.35), seed: s, top: 1.8, back: -2, form: hash(x, z, 1) < 0.5 ? 'spur' : 'chamfer' });
    g.pop();
  }
  g.mat(st.trim).lathe(H.ringProf(r, PROF.corbelCourses(top - 0.5, 0.8, 4, g.lod)), lo);
  g.mat(wall).lathe([[r + 0.8, top - 0.5], [r + 0.8, top + 1.1], [r + 0.2, top + 1.1], [r + 0.2, top]], lo);
  g.mat('flags').lathe([[r + 0.2, top], [0, top]], lo);
  const m = Math.round((TAU * r) / 2.6);
  for (let i = 0; i < m; i++) { const a = (i / m) * TAU; g.at(x + Math.sin(a) * (r + 0.8), top + 1.1, z + Math.cos(a) * (r + 0.8), a); L.merl(C, 0, 0, 0, 1.7, st.merlon); g.pop(); }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3, gx = C.site.ground(x + Math.sin(a) * (r + 3), z + Math.cos(a) * (r + 3));
    if (i % 2 === 0 && top - 7 > gx + 1) { g.at(x + Math.sin(a) * (r - 0.05), top - 7, z + Math.cos(a) * (r - 0.05), a); L.xlight(C, L.xwinFor(st), 0, 0, 0, { s: 1.5, lit: 0.75 }); g.pop(); }
    if (i % 2 && stages > 1) { const t = (stages - 0.5) / stages, yy = lerp(base, yTop, t) - 1.5, rr = rAt(t) + 0.75; if (yy > gx + 2) { g.at(x + Math.sin(a) * rr, yy, z + Math.cos(a) * rr, a); L.xlight(C, 'slit', 0, 0, 0, { s: 1.6, lit: 0.8 }); g.pop(); } }
  }
  g.at(x, top, z);
  if (b.crown === 'open') { L.brazierAt(C, 0, 0, 0, { s: 2, i: 80, r: 35, max: 2000, glow: 3 }); L.flagAt(C, r * 0.5, 0, 0, 9, 5, Math.floor(hash(x, z) * 4)); }
  else if (capCrown(C, b.crown, b.crown === 'hoard' ? r + 0.6 : r, r * 3, { wall, trim: st.trim, mat: b.crown === 'hoard' ? 'shingle' : b.crown === 'pepper' ? 'lead' : b.crown === 'helm' ? 'slate_blue' : 'slate_moss', yaw: hash(x, z) * 3 })) { /* varied crown */ }
  else {
    g.mat(wall).cyl(0, 0, 0, r * 0.7, r * 0.7, 4, n, { top: false });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; L.xlight(C, L.xwinFor(st), Math.sin(a) * r * 0.7, 1, Math.cos(a) * r * 0.7, { yaw: a, s: 1.1 }); }
    g.move(0, 4, 0); H.greatSpire(C, r * 0.8, r * (b.crown === 'spire' ? 4.5 : 3.2), { mat: st.spire, trim: st.trim, kind: b.crown, sides: b.crown === 'spire' ? 8 : 0, tiers: 1 });
  }
  L.perch(C, r + 0.5, 1.1, 0);
  g.pop();
  C.pillar(x, base - 20, z, r, top - base + 20);
}

/**
 * Stair clinging to the cliff: one long raking flight carried on an arched masonry ramp against a revetment,
 * descending from a (top) toward b and ending at a postern cut into the rock.
 */
function wallStair(C, a, b) {
  const g = C.g, S = C.site, drop = a[1] - b[1];
  let dx = b[0] - a[0], dz = b[2] - a[2]; const L0 = Math.hypot(dx, dz); dx /= L0; dz /= L0;
  let nx = -dz, nz = dx; const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
  let dir = 1;
  if (S.ground(mx + nx * 8, mz + nz * 8) > S.ground(mx - nx * 8, mz - nz * 8)) { nx = -nx; nz = -nz; dx = -dx; dz = -dz; dir = -1; }
  const flights = 2, fh = drop / flights, run = fh * 1.55, w = 2.4, land = 3, span = run * flights + land * 3;
  // X(s): distance along the descent -> local x
  const X = (s) => dir * (s - span / 2);
  const yAt = (s) => { let y = 0, q = s - land; for (let f = 0; f < flights; f++) { if (q <= 0) break; y -= Math.min(1, q / run) * fh; q -= run + land; } return y; };
  // push the revetment face out until the flights clear the terrain
  let off = 0;
  const blocked = (o) => { for (let s = land; s <= span; s += 2) { const lx = X(s), x = mx + dx * lx + nx * (o + w), z = mz + dz * lx + nz * (o + w); if (S.ground(x, z) > a[1] + yAt(s) - 1.5) return true; } return false; };
  while (off < 14 && blocked(off)) off += 1;
  off += 3; // sculpted cliff faces bulge past the height field
  const ox = mx + nx * off, oz = mz + nz * off;
  let gy = 1e9; for (let s = 0; s <= span; s += 3) gy = Math.min(gy, S.ground(ox + dx * X(s) + nx * 5, oz + dz * X(s) + nz * 5));
  g.wall(ox, a[1], oz, nx, nz);
  const hs = span / 2 + 0.8, gyl = Math.min(gy - a[1], -drop - 4), bot = gyl - 20, backD = off + 10;
  // revetment behind the stair, its head following the descent in broad steps
  const nseg = 4;
  for (let i = 0; i < nseg; i++) {
    const s0 = (i / nseg) * span, s1 = ((i + 1) / nseg) * span, y = i === 0 ? 0 : yAt(s0) + 3.5;
    const xa = Math.min(X(s0), X(s1)) - (i === 0 || i === nseg - 1 ? 0.8 : 0), xb = Math.max(X(s0), X(s1)) + (i === 0 || i === nseg - 1 ? 0.8 : 0);
    g.mat(i % 2 ? 'footing2' : 'footing').box(xa, bot, -backD, xb, y - 0.05, 0, 'yY');
    g.mat(i === 0 ? 'setts' : 'footing').floor(xa, -backD, xb, 0, y);
    if (i === 0) C.solid(xa, -1, -backD, xb, 0, 0, 'castle.terrace');
    else K.battlement(g, xa, xb, y, 0.2, { wall: 'footing', trim: 'trim_dark', kind: 'rough', t: 0.6, put: (x, yy, z, ww) => L.merl(C, x, yy, z, ww, 'rough') });
  }
  // landings and flights
  let s = 0;
  const landing = (s0, y) => {
    const xa = Math.min(X(s0), X(s0 + land)), xb = Math.max(X(s0), X(s0 + land));
    g.mat('steps').box(xa, y - 0.3, 0, xb, y, w);
    g.mat('footing').box(xa, bot, -0.5, xb, y - 0.3, w + 0.3, 'yYz');
    g.mat('footing2').box(xa, y - 0.3, w - 0.1, xb, y + 1.0, w + 0.4, 'y');
    g.mat('trim_dark').box(xa, y + 1.0, w - 0.15, xb, y + 1.15, w + 0.45, 'y');
    C.solid(xa, y - 1, 0, xb, y, w, 'castle.steps');
    return (xa + xb) / 2;
  };
  landing(0, 0); s = land;
  for (let f = 0; f < flights; f++) {
    const y1 = -f * fh, y0 = y1 - fh, xe = X(s + run), xs = X(s);
    g.at(xe, y0, w / 2, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    const k = Math.round(fh / 0.2);
    K.steps(g, w, fh, { riser: fh / k, tread: run / k, sides: false });
    C.ramp([0, 0, 0], [0, fh, -run], w, 'castle.steps');
    const sd = dir > 0 ? -1 : 1;
    g.mat('footing').slabX([[0, -1.6], [-run, fh - 1.6], [-run, fh - 0.2], [0, -0.2]], -w / 2 - 0.3, w / 2 + 0.3);
    g.mat('footing2').slabX([[0, -0.4], [-run, fh - 0.4], [-run, fh + 1.0], [0, 1.0]], sd * (w / 2 + 0.15) - 0.25, sd * (w / 2 + 0.15) + 0.25);
    g.mat('trim_dark').slabX([[0, 1.0], [-run, fh + 1.0], [-run, fh + 1.15], [0, 1.15]], sd * (w / 2 + 0.15) - 0.3, sd * (w / 2 + 0.15) + 0.3);
    g.pop();
    // ramping arch under the flight
    const xa = Math.min(xs, xe), xb = Math.max(xs, xe), n = g.L(12, 7, 4), intr = [];
    const topAt = (x) => lerp(y1, y0, (x - xs) / (xe - xs)) - 1.5;
    const ins = 1.2, spring = y0 - 4;
    for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(xa + ins, xb - ins, t), crown = topAt(x) - 1.2; intr.push([x, lerp(spring, crown, Math.pow(Math.sin(Math.PI * t), 0.6))]); }
    const poly = [[xa, bot], [xa + ins, bot], ...intr, [xb - ins, bot], [xb, bot], [xb, topAt(xb)], [xa, topAt(xa)]];
    g.mat('footing').slab(poly, -0.5, w + 0.3);
    if (g.lod < 2) { g.mat('footing2').tint(0.85); g.at(0, 0, w + 0.3); g.sweep(intr, [[0, 0, 0.7], [0, 0.2], [0.8, 0.2], [0.9, 0]]); g.pop(); g.tint(1); }
    g.mat('footing2').ao(0.6).rect(xa, bot, xb, Math.max(y0, y1), 0.05); g.ao(1);
    s += run;
    const lx = landing(s, y0); s += land;
    g.at(lx, y0, 0);
    if (f === flights - 1) { // postern into the rock
      const op = opening('round', 1.8, 3, 5); K.oakDoor(g, op, 0.03);
      g.mat('trim_dark').sweep(op.path, [[0, 0, 0.6], [0, 0.3], [0.45, 0.3], [0.5, 0]]);
      L.torchAt(C, -dir * 1.8, 2.4, 0, { max: 700 });
      g.mat('footing2').box(dir * land / 2 - 0.25, 0, 0, dir * land / 2 + 0.25, 1.1, w + 0.4, 'y');
    } else L.torchAt(C, 0, 2.4, 0, { max: 700 });
    g.pop();
  }
  // buttress at the head
  g.at(X(-0.5), 0, 0); pier(g, { w: 2.6, out: 6, yb: bot, yg: gyl, yt: -1, seed: 0.3, form: 'spur' }); g.pop();
  g.pop();
}

/** Arched causeway linking the cliff to the harbour watch rock. */
function aqueduct(C, a, b) {
  const g = C.g, dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
  g.at(a[0], 0, a[2], yaw);
  const y = a[1], n = 2, sp = len / n;
  for (let i = 0; i < n; i++) { g.mat('footing'); archSpan(g, i * sp + 1.2, (i + 1) * sp - 1.2, y - 12, sp / 2 - 1.2, y, -1.8, 1.8, { ring: 'trim_dark' }); }
  for (let i = 0; i <= n; i++) g.mat('footing').taper(i * sp, 0, -30, y, 4, 6, 2.4, 3.6);
  g.mat('setts').floor(0, -1.8, len, 1.8, y + 0.01);
  for (const s of [-1, 1]) g.mat('footing').box(0, y, s * 1.8 - 0.25, len, y + 1, s * 1.8 + 0.25, 'y');
  g.pop();
}

/** Distance past the plan lip at which the falling sheet actually leaves the rock. */
function fallLip(C, f, ux, uz) {
  let land = null; try { land = C.ctx?.services?.get?.('landscape'); } catch { /* ignore */ }
  const fit = land?.waterfalls?.find?.((w) => w.id === f.id);
  if (fit?.lip && Number.isFinite(fit.lipOffset)) {
    // measured from the plan top, in case the fitted fall starts elsewhere
    const a = (fit.lip[0] - f.top[0]) * ux + (fit.lip[2] - f.top[2]) * uz;
    if (Number.isFinite(a)) return clamp(a, 0, 10);
  }
  const H = (a) => (land?.heightAt || ((x, z) => C.site.ground(x, z)))(f.top[0] + ux * a, f.top[2] + uz * a);
  const drop = f.top[1] - f.bottom[1], floorY = Math.max(f.bottom[1], 0), dt = 0.04;
  const sim = (push) => {
    let a = 0, y = f.top[1], vy = 0, vh = clamp(2.5 + drop * 0.06, 2.5, 7), first = -1;
    for (let t = 0; y > floorY - 1 && t < 12; t += dt) {
      vy = Math.min(vy + 9.81 * dt, 32); vh *= 1 - 0.12 * dt;
      let na = a + vh * dt; const ny = y - vy * dt;
      for (let k = 0; k < 200 && H(na) > ny - 0.8; k++) na += 0.25;
      na = Math.max(na, push);
      if (na - a > vh * dt) vh = Math.max(vh * 0.98, 1.5);
      if (first < 0) first = na;
      a = na; y = ny;
    }
    return [first, a];
  };
  let [lip, end] = sim(-1e9);
  const real = fit?.bottom;
  if (real) {
    // sculpted rock pushes the sheet outward; recover that push from where it lands
    const want = (real[0] - f.top[0]) * ux + (real[2] - f.top[2]) * uz;
    if (want > end + 0.3) { let p = lip; for (let i = 0; i < 4; i++) { p += want - end; [lip, end] = sim(p); } }
  }
  return clamp(lip, 0, 10);
}

/** Masonry spout house where the cistern fall leaves the cliff. */
function outfall(C) {
  const f = C.plan.waterfalls.find((w) => w.id === 'cistern_fall'); if (!f) return;
  const g = C.g, dx = f.bottom[0] - f.top[0], dz = f.bottom[2] - f.top[2], l = Math.hypot(dx, dz);
  const ux = dx / l, uz = dz / l, S = C.site;
  const lip = (C.outfallLip ??= fallLip(C, f, ux, uz));
  const face = lip - 0.9, hw = (f.width + 1.5) / 2, bed = f.top[1] - 0.35;
  const run = 1.1, X = hw + 3.2, top = 9.5;
  g.wall(f.top[0] + ux * face, bed, f.top[2] + uz * face, ux, uz);
  const op = opening('round', hw * 2, 6.5, 8);
  g.mat('footing'); K.wallWithHoles(g, -X, -50, X, top, [{ x: 0, y: 0, op }]);
  g.box(-X, -50, -16, X, top, 0, 'yZ');
  g.sweep(op.path, [[0, -3, 0.3], [0, 0, 0.7]]); g.mat('dark').fill(op.path, -3);
  g.mat('footing').damp(1).box(-hw - 0.6, -1.2, -3, hw + 0.6, 0, run);
  for (const s of [-1, 1]) g.box(s * hw, 0, 0, s * (hw + 0.6), 0.8, run, 'yz');
  g.damp(0);
  g.mat('trim_dark'); if (g.lod < 2) H.voussoirs(g, op, 1, -0.1, 0.2, 13, true);
  g.mould(-X - 0.3, X + 0.3, PROF.band(top - 0.6, 0.5, 0.6, g.lod));
  K.battlement(g, -X, X, top, 0.3, { wall: 'footing', trim: 'trim_dark', kind: 'rough', t: 0.6, put: (x, yy, zz, ww) => L.merl(C, x, yy, zz, ww, 'rough') });
  L.gargoyleAt(C, 0, 8.1, 0, 1.8, 1);
  for (const s of [-1, 1]) g.mat('footing').taper(s * (X - 0.6), 0.6, -50, 6, 3.2, 5, 2, 1.6, -1.2);
  g.pop();
}

/** A lit gallery hacked into the cliff beneath the library terrace. */
function undercroft(C) {
  const g = C.g, S = C.site;
  const y = 36, x0 = 2, x1 = 26, n = 4, w = (x1 - x0) / n;
  let z = 50; for (let i = 0; i <= n; i++) { let zz = 50; while (zz < 80 && S.ground(x0 + i * w, zz) > y + 6) zz += 0.5; z = Math.max(z, zz); }
  g.at((x0 + x1) / 2, y, z + 1);
  const hw = (x1 - x0) / 2, op = opening('round', w - 2, 8, g.L(8, 5, 3)), holes = [];
  for (let i = 0; i < n; i++) holes.push({ x: -hw + (i + 0.5) * w, y: 0, op });
  g.mat('footing'); K.wallWithHoles(g, -hw - 1, -1, hw + 1, 11, holes);
  g.box(-hw - 1, -1, -14, hw + 1, 11, 0, 'Zy');
  for (const [i, q] of holes.entries()) {
    g.at(q.x, 0, 0);
    g.mat('footing').sweep(op.path, [[0, -4, 0.4], [0, 0, 0.8]]); g.ao(0.45).fill(op.path, -4).ao(1); g.floor(-op.w / 2, -4, op.w / 2, 0, 0);
    if (g.lod === 0) { g.mat('trim_dark'); H.voussoirs(g, op, 0.7, -0.1, 0.12, 11, true); }
    g.at(0, 1.5, -4); L.glaze(C, opening('round', 1.6, 3.6, 4), 0.05, { lit: 1, gain: 1.6, glow: 1.8, group: 'castle:glow' + (i % 3) }); g.pop();
    g.pop();
  }
  for (let i = 0; i <= n; i += 2) { g.at(-hw + i * w, 0, 0); pier(g, { w: 2.6, out: 6, yb: -60, yg: -30, yt: -0.5, seed: hash(i, 3), top: 1.2, form: 'spur' }); g.pop(); }
  g.mat('footing').taper(0, -4, -60, -1, hw * 2 + 4, 18, hw * 2 + 2, 10, -3.5, 0, 'Y');
  g.mat('trim_dark').mould(-hw - 1, hw + 1, PROF.band(-1.4, 0.8, 1.2, g.lod));
  g.mat('trim_dark').mould(-hw - 1, hw + 1, PROF.band(10.4, 0.6, 0.5, g.lod));
  K.battlement(g, -hw - 1, hw + 1, 11, 0.4, { wall: 'footing', trim: 'trim_dark', kind: 'rough', t: 0.6, put: (x, yy, zz, ww) => L.merl(C, x, yy, zz, ww, 'rough') });
  g.pop();
}

const ENC_LOOKS = [{ crown: 'open', mat: 'slate' }, { crown: 'hoard', mat: 'shingle' }, { crown: 'battle', kind: 'bell', mat: 'slate_moss' }, { crown: 'caphouse', mat: 'slate_purple', wall: 'towerhouse' }, { crown: 'open', mat: 'slate', wall: 'whin' }, { crown: 'helm', mat: 'lead' }, { crown: 'battle', kind: 'flare', mat: 'stoneslate' }, { crown: 'pepper', mat: 'slate_blue' }];
/** Outer curtain wall stepping with the ground, with drum towers at its angles. */
function enceinte(C, E) {
  const g = C.g, S = C.site, seen = new Set();
  const cx = 0, cz = -40;
  for (const [a, b, idx] of E.segs) {
    let dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz); dx /= len; dz /= len;
    let p = a, q = b;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if (-dz * (mx - cx) + dx * (mz - cz) < 0) { p = b; q = a; dx = -dx; dz = -dz; }
    const nx = -dz, nz = dx, n = Math.max(1, Math.round(len / 10)), sl = len / n, t = 2.6;
    for (let i = 0; i < n; i++) {
      const x = p[0] + dx * sl * i, z = p[1] + dz * sl * i;
      const g0 = S.ground(x, z), g1 = S.ground(x + dx * sl, z + dz * sl), go = S.ground(x + dx * sl / 2 + nx * 6, z + dz * sl / 2 + nz * 6);
      const y = Math.round((Math.max(g0, g1) + E.h) / 1.5) * 1.5, bot = Math.min(g0, g1, go) - y - 18, seed = hash(x, z, 1);
      g.wall(x, y, z, nx, nz);
      const wall = ['rubble', 'romanesque', 'whin'][Math.floor(hash(idx, E.h) * 3)];
      g.mat(wall).box(-0.05, bot, -t, sl + 0.05, 0, 0, 'yY');
      g.mat('setts').floor(0, -t, sl, 0, 0);
      // battered talus
      const ty = -E.h + 2.5;
      g.mat('footing2').damp(0.25); g.quad([-0.1, bot, 2.2], [sl + 0.1, bot, 2.2], [sl + 0.1, -E.h - 1, 1.8], [-0.1, -E.h - 1, 1.8]); g.damp(0);
      g.quad([-0.1, -E.h - 1, 1.8], [sl + 0.1, -E.h - 1, 1.8], [sl + 0.1, ty, 0], [-0.1, ty, 0]);
      if (g.lod < 2) g.mat('trim_dark').mould(0, sl, PROF.roll(-0.4, 0.18, g.lod));
      K.battlement(g, 0, sl, 0, 0.15, { wall, trim: 'trim_dark', t: 0.6, mw: 1.9, put: (xx, yy, zz, ww) => L.merl(C, xx, yy, zz, ww, 'rough') });
      g.mat(wall).box(0, 0, -t, sl, 0.9, -t + 0.4, 'y');
      if (seed < 0.6) L.xlight(C, 'slit', sl / 2, ty + 0.8, 0, { s: 1.3, lit: 0.7 });
      if (i % 2 === 1) { g.at(0, -E.h, 0); K.buttress(g, { w: 1.8, d: 2.6, h: E.h - 1.5, kind: 'stepped', stages: 2, wall, trim: 'trim_dark', drop: 16 }); g.pop(); }
      C.solid(0, -E.h - 2, -t, sl, 1.2, 0.5);
      if (C.rec && seed > 0.6) C.ivy.push({ o: g.tp(0, -E.h, 0.3), t: [dx, dz], n: [nx, nz], w: sl, h: E.h, seed, kind: 'climb', holes: [], lush: 0.6 });
      if (i === 1 && idx % 3 === 1) L.brazierAt(C, sl / 2, 0, -t / 2, { s: 1.1, col: false });
      g.pop();
    }
    for (const v of [a, b]) {
      const k = v.join(); if (seen.has(k)) continue; seen.add(k);
      const gy = S.ground(v[0], v[1]), s = hash(v[0], v[1], 5), r = 4.5 + s * 2, top = Math.round((gy + E.h) / 1.5) * 1.5 + 4 + Math.floor(s * 4) * 3.5;
      if (S.solidAt(v[0], gy + 2, v[1], null, r) || C.bastions.some((q) => Math.hypot(q.x - v[0], q.z - v[1]) < 12)) continue;
      const look = ENC_LOOKS[Math.floor(hash(v[0], v[1], 12) * ENC_LOOKS.length)];
      H.turret(C, { x: v[0], z: v[1], r, y0: gy, y1: top, gy, roofH: r * (2.4 + s * 1.2), base: 'ground', st: STYLES.romanesque, wall: s < 0.5 ? 'rubble' : 'romanesque', trim: 'trim_dark', kind: 'cone', ...look, fire: true, ...(s > 0.75 ? { flag: Math.floor(s * 40) % 4 } : {}), winEvery: 7, tiers: 0 });
    }
  }
}
