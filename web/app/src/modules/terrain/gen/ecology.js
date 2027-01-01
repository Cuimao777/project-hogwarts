// Ecology fields: where forest, heath, bracken and bog grow. Shared by tree scattering, terrain shading and ground cover.
import { n2, fbm, sstep, mix, sat, clamp } from './noise.js';
import { Grid, blur, rasterLines } from './grid.js';

/** Exclusion shapes for trees and ground cover derived from the plan. Returns signed distance-like clearance in meters (<0 inside). */
export function exclusionShapes(plan) {
  const S = [];
  const rect = (c, size, yaw, m, kind) => S.push({ t: 'r', x: c[0], z: c[1], hx: size[0] / 2, hz: size[1] / 2, c: Math.cos(yaw || 0), s: Math.sin(yaw || 0), m, kind });
  const circ = (c, r, m, kind) => S.push({ t: 'c', x: c[0], z: c[1], r, m, kind });
  for (const g of Object.values(plan.grounds)) {
    if (g.kind === 'steps') { S.push({ t: 'r', x: g.from[0], z: (g.from[2] + g.to[2]) / 2, hx: g.width / 2 + 4, hz: Math.abs(g.to[2] - g.from[2]) / 2 + 3, c: 1, s: 0, m: 4, kind: 'hard' }); continue; }
    if (!g.center) continue;
    switch (g.kind) {
      case 'lawn': if (g.size) rect(g.center, g.size, g.yaw, 18, 'lawn'); else circ(g.center, g.radius, 30, 'lawn'); break;
      case 'pitch': {
        const st = g.stands || [g.size[0] * 0.7, g.size[1]];
        S.push({ t: 'e', x: g.center[0], z: g.center[1], hx: st[0] + 14, hz: st[1] + 14, c: Math.cos(g.yaw), s: Math.sin(g.yaw), m: 25, kind: 'pitch' });
        rect(g.center, [g.size[0] + 20, g.size[1] + 20], g.yaw, 25, 'pitch');
        for (const p of [g.changingRooms, g.broomshed]) if (p) circ(p, 16, 12, 'hard');
        break;
      }
      case 'garden': case 'building': rect(g.center, g.size, g.yaw, g.kind === 'building' ? 16 : 10, 'hard'); break;
      case 'field': rect(g.center, g.size, g.yaw, 12, 'lawn'); break;
      case 'monument': rect(g.center, g.size, g.yaw, 14, 'hard'); break;
      case 'gate': circ(g.center, 14, 18, 'hard'); break;
      case 'tree': if (g.clearing) circ(g.center, g.radius, g.clearing - g.radius, 'clearing'); else circ(g.center, g.radius, 14, 'clearing'); break;
      case 'shore': circ(g.center, g.radius * 0.5, 30, 'clearing'); break;
      default: if (g.size) rect(g.center, g.size, g.yaw, 10, 'hard'); else if (g.radius) circ(g.center, g.radius, 10, 'clearing');
    }
  }
  const V = plan.village;
  circ(V.center, V.radius * 0.8, 70, 'village');
  for (const p of Object.values(V.landmarks)) circ(p, 22, 20, 'hard');
  rect(plan.station.center, [plan.station.length + 30, 50], plan.station.yaw, 20, 'hard');
  circ([plan.station.landing[0], plan.station.landing[2]], 18, 10, 'hard');
  circ([plan.harbour.exit[0], plan.harbour.exit[2]], 8, 10, 'hard');
  for (const c of plan.courtyards) circ(c.center, c.radius + 4, 6, 'hard');
  return S;
}
export function shapeDist(s, x, z) {
  const dx = x - s.x, dz = z - s.z;
  if (s.t === 'c') return Math.hypot(dx, dz) - s.r;
  const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
  if (s.t === 'e') { const q = Math.hypot(lx / s.hx, lz / s.hz); return (q - 1) * Math.min(s.hx, s.hz); }
  const ex = Math.abs(lx) - s.hx, ez = Math.abs(lz) - s.hz;
  return Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ez), 0);
}

/** Distance rasters for linear features. */
export function featureRasters(g, plan) {
  const N = g.n * g.n, mk = () => new Float32Array(N).fill(1e4);
  const path = mk(), stream = mk(), rail = mk();
  const put = (A) => (k, d, L) => { const e = d - L.w; if (e < A[k]) A[k] = e; };
  rasterLines(g, plan.paths.map((p) => ({ pts: p.samples, w: p.width / 2 })), 60, put(path));
  rasterLines(g, [plan.village.highStreet, ...plan.village.lanes].map((pts) => ({ pts, w: 3 })), 60, put(path));
  rasterLines(g, plan.streams.map((s) => ({ pts: s.points, w: s.width / 2 })), 200, put(stream));
  rasterLines(g, [{ pts: plan.railway.points, w: 5 }], 80, put(rail));
  rasterLines(g, plan.bridges.filter((b) => b.from).map((b) => ({ pts: [b.from, b.to], w: b.width / 2 + 2 })), 40, put(path));
  return { path, stream, rail };
}

// Authored woodland masses [x, z, rx, rz, strength] that compose the main views.
const WOODS = [
  [-150, -620, 160, 110, 0.7], [120, -760, 200, 120, 0.8], [420, -760, 180, 120, 0.7], [-330, -700, 150, 150, 0.8],
  [760, -420, 130, 160, 0.8], [820, -150, 160, 140, 0.75], [560, -60, 120, 90, 0.6], [980, 120, 160, 150, 0.8],
  [1150, -250, 180, 200, 0.7], [700, 120, 110, 70, 0.55], [430, 60, 60, 60, 0.5],
  [-480, -60, 60, 50, 0.5], [-250, -420, 90, 70, 0.55], [-120, -420, 70, 50, 0.45], [150, -470, 70, 60, 0.5],
  [1250, 1300, 160, 120, 0.8], [1000, 1400, 200, 120, 0.8], [700, 1480, 220, 130, 0.7], [150, 1500, 250, 140, 0.75],
  [-250, 1560, 200, 130, 0.7], [-800, 1560, 220, 150, 0.75], [-1150, 1350, 150, 150, 0.7], [-1750, 850, 200, 150, 0.7],
  [1900, 800, 180, 200, 0.7], [1900, 1500, 250, 200, 0.7], [300, -1150, 200, 200, 0.6], [-1800, 300, 250, 150, 0.8],
];

/**
 * Compute ecology on grid g. src: { H:Grid, flow, curv, curvL, ao, sed, rock } with fields on H's grid (or field grid F).
 */
export function computeEcology(g, src, plan, T) {
  const n = g.n, N = n * n, cell = g.cell, F = src.F;
  const samp = (arr) => { const G = new Grid(F.x0, F.z0, F.size, F.n, arr); return (x, z) => G.at(x, z); };
  const flow = samp(src.flow), curvL = samp(src.curvL), curv = samp(src.curv), ao = samp(src.ao), sed = samp(src.sed), rock = samp(src.rock);
  const R = featureRasters(g, plan), shapes = exclusionShapes(plan);
  const out = { canopy: new Float32Array(N), conifer: new Float32Array(N), heather: new Float32Array(N), bracken: new Float32Array(N), moist: new Float32Array(N), forbid: new Float32Array(N), clear: new Float32Array(N), lawn: new Float32Array(N), scree: new Float32Array(N) };
  const H = new Float32Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = src.H.at(g.X(i), g.Z(j));
  const e = Math.max(cell, 8);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = g.X(i), z = g.Z(j), h = H[k];
    if (h < -3) { out.moist[k] = 1; continue; }
    const gx = (src.H.at(x + e, z) - src.H.at(x - e, z)) / (2 * e), gz = (src.H.at(x, z + e) - src.H.at(x, z - e)) / (2 * e);
    const slope = Math.hypot(gx, gz);
    const fl = flow(x, z), cl = curvL(x, z), cv = curv(x, z), o = ao(x, z), sd = sed(x, z), rk = rock(x, z);
    const lakeD = T.lakeDistance(x, z);
    const dc = Math.hypot(x - 40, z + 120);

    // warped coords for organic boundaries
    const wx = x + fbm(x / 400, z / 400 + 11, 2) * 160, wz = z + fbm(x / 400 + 37, z / 400, 2) * 160;
    const big = fbm(wx / 900 + 3, wz / 900, 4), mid = fbm(wx / 220 - 9, wz / 220, 3), fine = n2(x / 45, z / 45);

    // moisture
    const shelter = sat((0.5 - cl) * 2.2 + (1 - o) * 1.5);
    const expo = sat((cl - 0.5) * 2.5);
    let moist = 0.42 + fl * 0.45 + (0.5 - cl) * 0.8 + (0.5 - cv) * 0.3 - slope * 0.25 + (1 - sstep(0, 120, R.stream[k])) * 0.4 + (1 - sstep(0, 25, h)) * 0.2 + mid * 0.15;
    moist = sat(moist); out.moist[k] = moist;

    // exclusions
    let clear = 1, lawn = 0;
    for (const s of shapes) {
      if (Math.abs(x - s.x) > 400 || Math.abs(z - s.z) > 400) continue;
      const d = shapeDist(s, x, z) + fine * 6;
      clear = Math.min(clear, sstep(s.m * 0.5, s.m + 25, d));
      if (s.kind === 'lawn' || s.kind === 'pitch') lawn = Math.max(lawn, 1 - sstep(-5, 25, d));
    }
    lawn = Math.max(lawn, (1 - sstep(180, 420, Math.hypot((x - 20) / 1.2, z + 170) + mid * 120)) * 0.8);
    out.lawn[k] = lawn;
    const lin = Math.min(sstep(3, 10, R.path[k]), sstep(2, 9, R.stream[k]), sstep(6, 18, R.rail[k]));
    out.clear[k] = clear * lin;

    // ---- forest ----
    const fb = T.forestAt(x, z);
    const treeline = 430 + big * 160 + shelter * 140 - expo * 120 + (gz < 0 ? 0 : 0);
    const altOK = 1 - sstep(treeline - 140, treeline + 40, h + fine * 25);
    const slopeOK = 1 - sstep(0.62, 0.95, slope + fine * 0.1);
    const shoreOK = sstep(2.5, 9, h + fine * 2);
    let mass = big * 1.5 + mid * 0.55 + shelter * 0.55 - expo * 0.5 + (1 - sstep(20, 200, R.stream[k])) * 0.35 - 0.12;
    mass += (1 - sstep(100, 500, lakeD)) * 0.12;
    for (const w of WOODS) { const q = Math.hypot((wx - w[0] + (x - wx) * 0.6) / w[2], (wz - w[1] + (z - wz) * 0.6) / w[3]); if (q < 1.6) mass = Math.max(mass, (1 - q) * 1.6 * w[4] + 0.1 * w[4] - 0.1 + mid * 0.5); }
    // keep the immediate castle surroundings open parkland
    mass -= (1 - sstep(250, 480, dc)) * 1.2;
    let woods = sstep(0.0, 0.4, mass + fine * 0.12);
    // glades inside masses
    const glade = sstep(0.32, 0.45, fbm(x / 160 + 71, z / 160, 2));
    woods *= 1 - glade * 0.9;
    // fade at the edge of the scattered region
    woods *= 1 - sstep(3300, 3900, Math.max(Math.abs(x), Math.abs(z)));

    let forbid = 0;
    if (fb > 0) {
      forbid = fb * (1 - sstep(treeline + 60, treeline + 260, h + fine * 30)) * (1 - sstep(0.75, 1.1, slope));
      forbid *= 1 - sstep(0.42, 0.52, fbm(x / 200 - 51, z / 200, 2)) * 0.85;
    }
    const rockOK = 1 - sstep(0.3, 0.7, rk) * sstep(0.2, 0.5, slope);
    let canopy = Math.max(woods * altOK * slopeOK, forbid) * shoreOK * rockOK * clear;
    out.canopy[k] = canopy; out.forbid[k] = forbid * shoreOK;

    // conifer share: pine on poorer, higher, drier ground; broadleaf by water and in the low glens
    let con = 0.45 + fbm(wx / 500 + 90, wz / 500, 3) * 1.1 + sstep(80, 350, h) * 0.3 - moist * 0.35 - (1 - sstep(0, 80, R.stream[k])) * 0.4 - (1 - sstep(300, 800, dc)) * 0.3;
    out.conifer[k] = sat(con);

    // ---- ground cover ----
    const wild = 1 - lawn;
    const heathN = fbm(wx / 350 - 20, wz / 350 + 5, 4);
    let heath = sstep(-0.12, 0.18, heathN + expo * 0.35 + sstep(60, 300, h) * 0.35 - (moist - 0.45) * 0.9 - 0.12) * wild * (1 - sstep(0.8, 1.2, slope)) * (1 - sstep(850, 1150, h));
    heath *= sstep(150, 450, dc) ;
    const brN = fbm(wx / 180 + 55, wz / 180, 3);
    let bracken = sstep(0.02, 0.25, brN + sstep(0.08, 0.3, slope) * 0.25 - 0.08 + (canopy > 0.05 && canopy < 0.6 ? 0.15 : 0)) * (1 - sstep(300, 480, h)) * (1 - sstep(0.7, 1.0, slope)) * sstep(0.05, 0.15, slope + 0.05) * wild * sstep(4, 15, h);
    bracken *= 1 - heath * 0.6;
    out.heather[k] = sat(heath * (1 - canopy * 0.7)); out.bracken[k] = sat(bracken * (1 - canopy * 0.6));
    out.scree[k] = sstep(120, 300, h) * sat(sd * 1.3 * sstep(0.35, 0.55, slope) * (1 - sstep(0.9, 1.3, slope)) + sstep(0.55, 0.7, slope) * (1 - sstep(0.75, 0.9, slope)) * sat((0.55 - cl) * 3) * sstep(200, 500, h));
  }
  return out;
}
