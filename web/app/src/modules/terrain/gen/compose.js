// Compose the refined heightfield from the base generator and the authored macro landform.
import { n2, fbm, ridged, efbm, sstep, mix, sat, clamp, smin, smax, voro } from './noise.js';
import { Grid, blur, distField, rasterLines, pullPush } from './grid.js';
import { macroHeight } from './macro.js';

/** Collect protected features from the plan. */
export function protectedFeatures(plan, nav) {
  const lines = [], discs = [];
  for (const p of plan.paths) lines.push({ pts: p.samples, w: p.width / 2 + 6, kind: 'path' });
  for (const s of plan.streams) lines.push({ pts: s.points, w: s.width / 2 + 14, kind: 'stream', stream: s });
  lines.push({ pts: plan.railway.points, w: 16, kind: 'rail' });
  for (const g of plan.groundList) {
    if (!g.center) continue;
    const r = g.size ? Math.hypot(g.size[0], g.size[1]) / 2 + (g.pad || 6) : g.kind === 'lawn' ? 60 : (g.radius || 10) + 6;
    if (g.id === 'village_clear') continue;
    discs.push({ x: g.center[0], z: g.center[1], r: g.id === 'shore_walk' ? 15 : r, id: g.id });
  }
  discs.push({ x: plan.village.center[0], z: plan.village.center[1], r: plan.village.radius + 20, id: 'village' });
  discs.push({ x: plan.station.center[0], z: plan.station.center[1], r: 90, id: 'station' });
  for (const [k, p] of Object.entries(plan.village.landmarks)) discs.push({ x: p[0], z: p[1], r: 30, id: k });
  for (const c of plan.forest.clearings) discs.push({ x: c.center[0], z: c.center[1], r: c.radius * 0.8, id: c.id });
  const e = plan.harbour.exit; discs.push({ x: e[0], z: e[2], r: 20, id: 'harbour_exit' });
  for (const b of plan.bridges) if (b.from) lines.push({ pts: [b.from, b.to], w: b.width + 8, kind: 'bridge' });
  // draped nav links between outdoor POIs and paths
  if (nav) for (const ed of nav.edges.values ? nav.edges.values() : nav.edges) {
    if (ed.kind !== 'outdoor') continue;
    const A = nav.getNode(ed.a), B = nav.getNode(ed.b);
    if (!A || !B || !(String(ed.a).startsWith('ext:') || String(ed.b).startsWith('ext:'))) continue;
    lines.push({ pts: [A.pos, B.pos], w: 5, kind: 'nav' });
  }
  return { lines, discs };
}

/** Distance (m) to protected features. */
export function protectionDistance(g, F, lock, reach = 900) {
  const D = new Float32Array(g.n * g.n).fill(1e5);
  rasterLines(g, F.lines, reach, (k, d, L) => { const e = Math.max(0, d - L.w); if (e < D[k]) D[k] = e; });
  for (const c of F.discs) {
    const R = c.r + reach;
    const i0 = Math.max(0, Math.floor((c.x - R - g.x0) / g.cell)), i1 = Math.min(g.n - 1, Math.ceil((c.x + R - g.x0) / g.cell));
    const j0 = Math.max(0, Math.floor((c.z - R - g.z0) / g.cell)), j1 = Math.min(g.n - 1, Math.ceil((c.z + R - g.z0) / g.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const e = Math.max(0, Math.hypot(g.X(i) - c.x, g.Z(j) - c.z) - c.r), k = j * g.n + i;
      if (e < D[k]) D[k] = e;
    }
  }
  return D;
}

/** How strongly the authored mountains replace the base terrain (0 near the grounds and shore). */
export function replaceWeight(x, z, lakeD) {
  let w = sstep(150, 800, lakeD);
  w *= sstep(560, 1250, Math.hypot((x - 80) / 1.3, z + 250));
  w *= sstep(280, 800, Math.hypot(x - 1560, z - 1060));
  return w;
}

const _v = [0, 0, 0, 0, 0];
function segDistHL(x, z) {
  // distance to the Raven Head spine (prow to root)
  const ax = 560, az = 770, dx = 1750 - ax, dz = 420 - az; const t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Lowland detail: moraine hummocks, roches moutonnees, small knolls. */
export function lowlandDetail(x, z, h, lakeD) {
  const shore = sstep(15, 160, lakeD) * sstep(1.5, 12, h);
  if (shore <= 0) return 0;
  // drumlin-like hummocks aligned with ice flow
  const u = x * 0.82 + z * 0.57, v = -x * 0.57 + z * 0.82;
  let d = fbm(u / 260 + 40, v / 150, 3) * 7;
  d += fbm(x / 70 - 13, z / 70 + 5, 3) * 1.6;
  d += n2(x / 18, z / 18) * 0.25;
  // rocky knolls (cnoc and lochan country), sparse
  const kn = sstep(0.15, 0.45, fbm(x / 600 + 70, z / 600, 2));
  if (kn > 0) {
    voro(x / 110 + n2(x / 60, z / 60) * 0.3, z / 110, 7, _v);
    const r = 0.25 + _v[2] * 0.25;
    const t = sat(1 - _v[0] / r);
    d += kn * (_v[2] > 0.6 ? 1 : 0) * sstep(0, 0.9, t) * (2 + _v[2] * 5) * (0.85 + 0.3 * n2(x / 25, z / 25)) * sstep(250, 600, Math.hypot(x - 40, z + 150));
  }
  // broader swells further from the castle
  const away = sstep(300, 900, Math.hypot(x - 40, z + 150));
  d += fbm(x / 500 + 3, z / 500 - 8, 3) * 22 * away;
  return d * shore * (0.45 + 0.55 * away);
}

/**
 * Build the pre-erosion composite.
 * B, L: base height & lock grids. Returns { H, W (freedom 0..1), E (erodibility), RW, D }.
 */
export function compose(B, L, T, F, { detail = 1, macro = null, plan = null } = {}) {
  const n = B.n, N = n * n, cell = B.cell;
  const D = protectionDistance(B, F, L, 700);
  const lockMask = new Uint8Array(N);
  for (let k = 0; k < N; k++) lockMask[k] = L.data[k] > 0.5 ? 1 : 0;
  const LD = distField(lockMask, n).D;
  const H = B.clone(), W = B.like(), E = B.like(), RW = B.like();
  const tgt = new Float32Array(N), lake = new Float32Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = B.X(i), z = B.Z(j), b = B.data[k];
    D[k] = Math.min(D[k], LD[k] * cell);
    const lakeD = (lake[k] = T.lakeDistance(x, z));
    let rw = replaceWeight(x, z, lakeD);
    if (rw > 0 && x > 0 && x < 2600 && z > -300 && z < 1500) rw *= sstep(220, 600, segDistHL(x, z));
    RW.data[k] = rw;
    tgt[k] = rw > 0.001 ? mix(b, macro ? macro(x, z) : macroHeight(x, z, detail), rw) : b;
  }
  // Diffuse the correction needed at constrained cells so the new landform meets them smoothly.
  const step = Math.max(1, Math.round(32 / cell)), cn = Math.ceil(n / step);
  const cv = new Float32Array(cn * cn), cw = new Float32Array(cn * cn);
  for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
    let s = 0, c = 0, any = 0;
    for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
      const ii = Math.min(n - 1, i * step + a), jj = Math.min(n - 1, j * step + b), k = jj * n + ii;
      if (D[k] < Math.max(cell, 6)) { s += B.data[k] - tgt[k]; c++; }
      if (RW.data[k] < 0.01) any++;
    }
    const q = j * cn + i;
    if (c) { cv[q] = s / c; cw[q] = 1; } else if (any > step * step * 0.5) { cv[q] = 0; cw[q] = 1; }
  }
  // anchors of zero correction far from constraints
  const cm = new Uint8Array(cn * cn); for (let q = 0; q < cn * cn; q++) cm[q] = cw[q] ? 1 : 0;
  const CD = distField(cm, cn).D, cc = cell * step;
  for (let q = 0; q < cn * cn; q++) if (CD[q] * cc > 1000) { cw[q] = 1; cv[q] = 0; }
  const corr = blur(pullPush(cv, cw, cn), cn, Math.max(1, 100 / cc), 2);
  const CG = new Grid(B.x0 + (step - 1) * cell * 0.5, B.z0 + (step - 1) * cell * 0.5, (cn - 1) * cc, cn, corr);

  const SB = blur(B.data.slice(), n, Math.max(1, 150 / cell), 2);
  const infl = new Float32Array(cn * cn);
  for (let q = 0; q < cn * cn; q++) infl[q] = 1 - sstep(100, 900, CD[q] * cc);
  const IG = new Grid(CG.x0, CG.z0, CG.size, cn, blur(infl, cn, Math.max(1, 150 / cc), 2));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = B.X(i), z = B.Z(j), b = B.data[k], pd = D[k], rw = RW.data[k];
    let h = tgt[k];
    if (rw > 0.001) {
      h += CG.cubic(x, z) * sat(rw * 3);
      // near constrained ground keep at least the broad shape of the base so nothing is left perched
      const inf = IG.at(x, z);
      if (inf > 0.001) h = mix(h, smax(h, SB[k] - 40, 120), inf * 0.85);
      const fit = sstep(0, 200 + Math.min(350, Math.abs(h - b) * 0.9), pd);
      h = mix(b, h, fit);
    }
    const free = sstep(3, 45, pd);
    W.data[k] = free;
    if (b > 0) {
      h += lowlandDetail(x, z, h, lake[k]) * (1 - rw * 0.7) * free;
      h = Math.max(h, Math.min(b, 1.0 + Math.min(pd, 200) * 0.02));
    } else h = b;
    H.data[k] = h;
    E.data[k] = b > 2 ? sstep(15, 140, pd) * sat(sstep(0.05, 0.6, rw) + sstep(150, 350, h) * 0.4) : 0;
  }
  return { H, W, E, RW, D, lake };
}
