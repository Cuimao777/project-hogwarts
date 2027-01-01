// Places trees from the ecology fields.
import { rng, n2, fbm, ihash2 } from '../gen/noise.js';
import { sat, sstep, mix } from '../util.js';
import { SPECIES, SPECIES_IDS } from './species.js';
import { exclusionShapes, shapeDist } from '../gen/ecology.js';

export const TREE_STRIDE = 10; // x y z scale yaw species variant rnd crowd sy

/** Same answer as polylineNearest(x, z, pts).d < r, skipping lines whose bounds are out of reach. */
function nearLine(geom, pts, r) {
  const k = pts[0].length === 3 ? 2 : 1;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[k]); z1 = Math.max(z1, p[k]); }
  const m = r + 1;
  return (x, z, rr = r) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m && geom.polylineNearest(x, z, pts).d < rr;
}

export function scatterTrees(ctx, land, variantsOf, { density = 1, heroes = [], ledges = [] } = {}) {
  const { plan, terrain: T } = ctx;
  const R = rng(20240);
  const SI = Object.fromEntries(SPECIES_IDS.map((k, i) => [k, i]));
  let out = new Float32Array(TREE_STRIDE * 200000), n = 0;
  const push = (sp, x, y, z, s, crowd, sy = 1) => {
    if ((n + 1) * TREE_STRIDE > out.length) { const o = new Float32Array(out.length * 2); o.set(out); out = o; }
    const si = SI[sp], vs = variantsOf[si], o = n * TREE_STRIDE;
    out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = s; out[o + 4] = R() * 6.2832; out[o + 5] = si; out[o + 6] = vs[Math.floor(R() * vs.length)];
    out[o + 7] = R() * 0.999; out[o + 8] = crowd; out[o + 9] = sy; n++;
  };
  const shapes = exclusionShapes(plan);
  const F = land.fields.mid, FN = F.n, inv = (FN - 1) / F.size;
  const fld = (name) => { const d = land.F.mid[name]; return (x, z) => { const fx = (x - F.x0) * inv, fz = (z - F.z0) * inv, i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * FN + i; return ((d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + FN] * (1 - u) + d[k + FN + 1] * u) * v) / 255; }; };
  const canopy = fld('canopy'), conifer = fld('conifer'), forbid = fld('forbid'), moist = fld('moist'), heather = fld('heather');

  // precise clearance for linear features outside the path raster
  const rail = plan.railway.points;
  const glades = (plan.forest.clearings || []).filter((c) => c.id !== 'thestral_grove');
  const spans = (plan.railway.viaducts || []).filter((v) => v.start).map((v) => rail.slice(v.a, v.b + 1));
  const nearSpan = spans.map((s) => nearLine(plan.geom, s, 40)), nearRail = nearLine(plan.geom, rail, 16), nearStream = plan.streams.map((s) => nearLine(plan.geom, s.route, 14));
  const blocked = (x, z, r) => {
    if (land.pathDist(x, z) < r + 0.8) return true;
    if (land.streamDist(x, z) < r + 1.0) return true;
    if (land.excluded(x, z) > 0.05) return true;
    if (x > -260 && x < 380 && z > -260 && z < 160 && (T.buildingDistance(x, z) < 12 || T._base.cragSDF(x, z) < 6)) return true;
    for (const h of heroes) if (Math.abs(x - h.x) < h.clear && Math.hypot(x - h.x, z - h.z) < h.clear) return true;
    for (const f of nearSpan) if (f(x, z, 15 + r)) return true; // keep the arches open
    for (const c of glades) if (Math.abs(x - c.center[0]) < c.radius && Math.hypot(x - c.center[0], z - c.center[1]) < c.radius * 0.8) return true;
    return false;
  };
  const outside = (x, z) => !land.paths.g.inside(x, z, 30);
  const farBlocked = (x, z) => {
    if (x > 300 && z > 500 && nearRail(x, z)) return true;
    for (const f of nearStream) if (f(x, z)) return true;
    return false;
  };
  void shapes; void shapeDist;

  const pick = (w) => { let t = 0; for (const k in w) t += w[k]; let r = R() * t; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'birch'; };

  const choose = (x, z, h, c, fb, edge) => {
    const grove = n2(x / 140 + 3.3, z / 140) , grove2 = n2(x / 90 - 7, z / 90 + 2);
    if (fb > 0.35 || (fb > 0.05 && R() < fb * 2.5)) {
      const depth = sstep(0.3, 1, fb) * sstep(500, 1100, Math.hypot(x + 300, z + 200));
      const con = sat(0.45 + grove * 0.9 + sstep(150, 400, h) * 0.3);
      if (R() < 0.035 + depth * 0.03) return 'snag';
      if (R() < (1 - depth) * 0.55) return pick({ oak: 3, scots_pine: 2 + con * 3, birch: 1.5 * (1 - depth) + edge, beech: 1, spruce: 1 + con * 2 });
      return pick({ elder: 5 * (1.2 - con), blackfir: 6 * con + 0.5, yew: land.pathDist(x, z) < 10 ? 0 : 1.2 + (grove2 > 0.2 ? 1.5 : 0) });
    }
    const sd = land.streamDist(x, z), m = moist(x, z);
    const near = 1 - sstep(500, 1100, Math.hypot(x - 50, z + 200));
    if (sd < 22 && R() < 0.7) return pick({ alder: 5, birch: 2, rowan: 1, oak: 0.5 });
    const con = sat(conifer(x, z) + grove * 0.35);
    if (R() < con) return pick({ scots_pine: 6, spruce: 1.5 + (grove2 > 0.15 ? 3 : 0) + sstep(0.5, 0.8, m) * 2, larch: 0.6 + near * 1.5 + (grove2 < -0.3 ? 3 : 0) });
    const high = sstep(150, 380, h);
    return pick({ oak: 4 * (1 - high) + 0.3, birch: 3 + high * 4 + edge * 3, beech: (0.8 + near * 3.5) * (1 - high) * (grove2 > 0 ? 1.6 : 0.5), rowan: 0.8 + high * 2.5 + edge * 2.5, cherry: 0.25 + near * 0.9 + edge * 0.4, alder: m > 0.65 ? 2 : 0.1 });
  };

  // jittered grid; spacing widens with distance from the grounds
  const LIM = 3900;
  const cellPass = (step, r0, r1, sizeK) => {
    for (let gz = -LIM; gz < LIM; gz += step) for (let gx = -LIM; gx < LIM; gx += step) {
      const dc = Math.hypot(gx - 0, gz + 100);
      if (dc < r0 || dc >= r1) continue;
      const hsh = ihash2(gx | 0, gz | 0, 17), u1 = (hsh & 1023) / 1023, u2 = ((hsh >>> 10) & 1023) / 1023, u3 = ((hsh >>> 20) & 1023) / 1023;
      const x = gx + u1 * step, z = gz + u2 * step;
      const c = canopy(x, z);
      if (c < 0.04) continue;
      // ragged edges: clumped acceptance
      const clumpN = n2(x / 23, z / 23) * 0.5 + 0.5;
      const p = sat(c * 1.15) * (c < 0.6 ? sstep(0.35, 0.75, clumpN + c * 0.45) : 1) * density;
      if (u3 > p) continue;
      const fb = forbid(x, z);
      if (fb > 0.5 && R() < 0.36) continue; // giants need room
      const h = land.height(x, z);
      if (h < 1.8) continue;
      if (outside(x, z) ? farBlocked(x, z) : blocked(x, z, fb > 0.5 ? 1.6 : 0.8)) continue;
      const edge = 1 - sstep(0.2, 0.8, c);
      const sp = choose(x, z, h, c, fb, edge);
      const S = SPECIES[sp];
      if (S.crown > 6 && !S.dark && R() < 0.45) continue;
      let s = R.range(0.72, 1.22) * sizeK * mix(1, 0.72, edge * R()) * mix(1, 0.7, sstep(300, 520, h));
      if (S.dark) s *= mix(0.85, 1.15, sstep(600, 1600, Math.hypot(x + 300, z + 200)));
      const slope = land.slope(x, z, 2);
      if (slope > 1.1) continue;
      push(sp, x, h - 0.15 - slope * S.r * s, z, s, sat(c * 1.1 - 0.1), R.range(0.9, 1.12));
    }
  };
  cellPass(6.2, 0, 1900, 1);
  cellPass(7.6, 1900, 2900, 1.12);
  cellPass(9.5, 2900, 6000, 1.3);
  const main = n;

  // outlying pioneers and small groups beyond the woodland edge, plus riparian lines
  for (let i = 0; i < 90000 * density; i++) {
    const x = R.range(-2600, 2600), z = R.range(-2600, 2600);
    const c = canopy(x, z); if (c > 0.3) continue;
    let nb = 0; for (let k = 0; k < 4; k++) nb = Math.max(nb, canopy(x + [40, -40, 0, 0][k], z + [0, 0, 40, -40][k]));
    const sd = land.streamDist(x, z);
    const pr = nb * 0.3 + (sd < 24 ? 0.5 : 0) + 0.003;
    if (R() > pr) continue;
    const h = land.height(x, z); if (h < 3 || h > 480) continue;
    if (sd > 24 && R() < sstep(150, 350, h) * 0.8) continue;
    if (Math.hypot(x - 40, z + 120) < 330) continue;
    if (shapes.some((s) => Math.abs(x - s.x) < 400 && Math.abs(z - s.z) < 400 && shapeDist(s, x, z) < s.m)) continue;
    const grp = R() < 0.4 ? R.int(2, 5) : 1, sp = sd < 24 ? pick({ alder: 4, birch: 2, rowan: 1 }) : pick({ birch: 4, rowan: 2.5, scots_pine: 2.5, oak: h < 150 ? 1.5 : 0 });
    for (let g = 0; g < grp; g++) {
      const px = x + (g ? R.gauss() * 7 : 0), pz = z + (g ? R.gauss() * 7 : 0), ph = land.height(px, pz);
      if (ph < 2 || land.slope(px, pz, 2) > 0.8 || (outside(px, pz) ? farBlocked(px, pz) : blocked(px, pz, 2))) continue;
      push(sp, px, ph - 0.2, pz, R.range(0.5, 1.0), 0.1);
    }
  }

  // parkland trees composed around the grounds
  const park = [[-150, -300, 'oak'], [-175, -330, 'beech'], [-95, -290, 'oak'], [95, -215, 'beech'], [120, -190, 'oak'], [-300, -110, 'oak'], [-285, -60, 'beech'], [-420, -260, 'oak'], [-440, -300, 'scots_pine'],
    [-360, -20, 'cherry'], [-250, 20, 'cherry'], [-470, 20, 'oak'], [250, -420, 'oak'], [380, -400, 'beech'], [400, -180, 'scots_pine'], [430, -160, 'scots_pine'], [60, -380, 'oak'], [-60, -470, 'beech'], [180, -250, 'cherry'], [-330, -330, 'rowan'], [700, -560, 'oak'], [640, -700, 'beech']];
  for (const [x, z, sp] of park) {
    for (let t = 0; t < 12; t++) {
      const px = x + (t ? R.gauss() * 12 : 0), pz = z + (t ? R.gauss() * 12 : 0);
      if (blocked(px, pz, 6) || shapes.some((s) => s.kind !== 'lawn' && shapeDist(s, px, pz) < 8) || land.slope(px, pz, 3) > 0.5) continue;
      if (shapes.some((s) => s.kind === 'lawn' && shapeDist(s, px, pz) < 5)) continue;
      push(sp, px, land.height(px, pz) - 0.25, pz, R.range(1.0, 1.3), 0); break;
    }
  }
  // rowans and pines clinging to cliff ledges
  const ledgeShrubs = [];
  {
    const taken = new Set();
    for (const [x, y, z, reg] of ledges) {
      if (y < 6 || n2(x / 30, z / 30 + y / 40) < 0.05) continue;
      const key = Math.floor(x / 9) + ',' + Math.floor(z / 9) + ',' + Math.floor(y / 12);
      if (taken.has(key)) continue;
      if (reg === 'castle' && (T.buildingDistance(x, z) < 14 || y > plan.G - 6)) continue;
      if (land.pathDist(x, z) < 6 || land.streamDist(x, z) < 8) continue;
      if (plan.bridges.some((b) => b.from && plan.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < 14)) continue;
      if (plan.waterfalls.some((f) => Math.hypot(x - f.top[0], z - f.top[2]) < 30)) continue;
      taken.add(key);
      if (R() < 0.3) push(pick({ rowan: 3, birch: 2, scots_pine: reg === 'castle' ? 0.3 : 2 }), x, y - 0.4, z, R.range(0.35, 0.6), 0);
      else ledgeShrubs.push([x, y, z]);
    }
  }
  const trees = n;
  for (const [x, y, z] of ledgeShrubs) push(R() < 0.7 ? 'juniper' : 'hazel', x, y - 0.3, z, R.range(0.6, 1.2), 0);

  // understorey shrubs near the playable core
  for (let i = 0; i < main; i++) {
    const o = i * TREE_STRIDE, x = out[o], z = out[o + 2];
    if (Math.abs(x) > 2000 || Math.abs(z) > 2000) continue;
    const c = out[o + 8], r = R();
    const want = c < 0.6 ? 0.5 : 0.14;
    if (r > want * density) continue;
    const px = x + R.gauss() * 5, pz = z + R.gauss() * 5, h = land.height(px, pz);
    if (h < 2 || blocked(px, pz, 3.5) || land.slope(px, pz, 2) > 0.9) continue;
    const sp = SPECIES_IDS[out[o + 5]];
    const con = SPECIES[sp].kind !== 'broad';
    push(con || heather(px, pz) > 0.4 ? (R() < 0.75 ? 'juniper' : 'hazel') : 'hazel', px, h - 0.1, pz, R.range(0.5, 0.95), c * 0.8);
  }
  return { data: out.subarray(0, n * TREE_STRIDE), count: n, trees };
}

/** Replace the authored canopy and conifer fields with what was actually planted. */
export function bakeCanopy(land, sc) {
  const F = land.fields.mid, n = F.n, cell = F.size / (n - 1), D = sc.data;
  const A = new Float32Array(n * n), K = new Float32Array(n * n);
  for (let i = 0; i < sc.trees; i++) {
    const o = i * TREE_STRIDE, S = SPECIES[SPECIES_IDS[D[o + 5]]];
    const r = S.crown * D[o + 3] * (S.dead ? 0.3 : 1), con = S.kind !== 'broad' || S.pheno[3] ? 1 : 0;
    const fx = (D[o] - F.x0) / cell, fz = (D[o + 2] - F.z0) / cell, rc = Math.max(0.8, (r * 1.15) / cell);
    const w = (Math.PI * r * r) / (cell * cell);
    const i0 = Math.max(0, Math.floor(fx - rc)), i1 = Math.min(n - 1, Math.ceil(fx + rc)), j0 = Math.max(0, Math.floor(fz - rc)), j1 = Math.min(n - 1, Math.ceil(fz + rc));
    let tot = 0;
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) tot += Math.max(0, 1 - Math.hypot(q - fx, j - fz) / (rc + 0.5));
    if (tot <= 0) continue;
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const v = (Math.max(0, 1 - Math.hypot(q - fx, j - fz) / (rc + 0.5)) / tot) * w; A[j * n + q] += v; K[j * n + q] += v * con; }
  }
  const can = land.F.mid.canopy, con = land.F.mid.conifer;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i;
    const a = A[k] * 0.5 + (A[k - 1] + A[k + 1] + A[k - n] + A[k + n]) * 0.125;
    const c = K[k] * 0.5 + (K[k - 1] + K[k + 1] + K[k - n] + K[k + n]) * 0.125;
    can[k] = Math.min(255, (1 - Math.exp(-a * 1.3)) * 255);
    if (a > 0.02) con[k] = (c / a) * 255;
  }
  land.refreshFields();
}
