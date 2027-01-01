// Bespoke treatment for the near face of Raven Head: crevices between masses are packed solid,
// one shared tilted bedding and finer jointed fracture run across the whole face, the waterline is
// undercut and fallen blocks bank against the foot.
import { rng, sat, sstep, clamp, n2, n3 } from './noise.js';
import { facets, bedW, GRAIN, bedding, h01 } from './geology.js';
import { Crags } from './crags.js';
import { talusBlock } from './stacks.js';

const CA = Math.cos(GRAIN.yaw), SA = Math.sin(GRAIN.yaw);

/**
 * Jointed relief in the shared grain, as an outward offset. Evaluated so that it varies slowly
 * through the thickness of either wall orientation: each joint set only acts across itself.
 */
function joints(u, w, seg, bed, seed) {
  // columns of irregular width, each broken into its own run of courses
  const fu = u / seg + 0.35 * Math.sin(u / seg * 1.3 + seed), i = Math.floor(fu), tu = fu - i;
  const colVal = (ii, ww) => {
    const ph = h01(ii, 0, 0, seed) * 7, len = bed * (1.5 + 2.5 * h01(ii, 1, 0, seed));
    const fw = ww / len + ph, j = Math.floor(fw), tw = fw - j;
    const v = (jj) => (h01(ii, 2, 0, seed) - 0.5) * 1.1 + (h01(ii, jj, 3, seed) - 0.5) * 1.0;
    const tiltv = (jj, t) => v(jj) + (0.5 - t) * 0.35 * h01(ii, jj, 4, seed) + (tu - 0.5 - (ii - i)) * (h01(ii, jj, 5, seed) - 0.5) * 0.8;
    let a = tiltv(j, tw);
    const e = Math.min(0.3, 2.4 / len);
    if (tw > 1 - e) { const b = tiltv(j + 1, tw - 1); a += (b - a) * 0.5 * ((tw - (1 - e)) / e); }
    else if (tw < e) { const b = tiltv(j - 1, tw + 1); a += (b - a) * 0.5 * (1 - tw / e); }
    return a;
  };
  let a = colVal(i, w);
  const e = Math.min(0.3, 2.6 / seg);
  if (tu > 1 - e) a += (colVal(i + 1, w) - a) * 0.5 * ((tu - (1 - e)) / e);
  else if (tu < e) a += (colVal(i - 1, w) - a) * 0.5 * (1 - tu / e);
  return a;
}

export function headlandRock(C, cfg) {
  const { E, H, x0, z0, x1, z1 } = C;
  const { centre = [600, 775], seed = 21 } = cfg;
  const [ccx, ccz] = centre;

  /** Outward relief in metres. (fx, fz) is the broad outward direction of the wall. */
  const relief = (x, y, z, fx, fz, detail) => {
    const px = x - ccx, pz = z - ccz, w = bedW(px, y, pz) + n3(px / 60, y / 60, pz / 60) * 1.5;
    const u = px * CA + pz * SA + y * GRAIN.lean[0], v = -px * SA + pz * CA + y * GRAIN.lean[1];
    // weight each joint set by how squarely it crosses this wall
    const au = Math.abs(fx * CA + fz * SA), av = Math.abs(-fx * SA + fz * CA);
    const ku = sstep(0.35, 0.65, av / (au + av + 1e-6));
    let r = 0;
    if (ku > 0) r += ku * joints(u, w, 12, 9, seed) * 1.5;
    if (ku < 1) r += (1 - ku) * joints(v, w, 13, 9, seed + 3) * 1.5;
    const rough = 0.6 + 0.6 * sat(0.5 + n3(x / 45, y / 35, z / 45) * 1.6);
    r += bedding(w, u * 0.7 + v * 0.7, 9, 1.6, seed, 0.3);
    r += facets(x, y, z, 10, 5, 0.16) * 1.0 * rough;
    if (detail) r += facets(x, y, z, 4.5, 6, 0.25) * 0.4 * rough;
    return r;
  };
  const notch = (x, y, z) => { if (y > 24) return 0; const q = (y - 3) / (y < 3 ? 9 : 6); return 5 * (0.35 + 0.9 * sat(0.5 + n2(x / 45, z / 45) * 1.5)) * Math.exp(-q * q); };

  // talus banked against the foot of the wall
  const T = new Crags(x0, z0, x1, z1, 16, 8), R = rng(seed + 5);
  let made = 0;
  for (let n = 0; n < 4000 && made < (cfg.talus ?? 40); n++) {
    const x = R.range(x0 + 10, x1 - 10), z = R.range(z0 + 10, z1 - 10);
    if (cfg.weight(x, z) < 0.6 || E(x, z) > 6) continue;
    // look for wall nearby
    let fx = 0, fz = 0, hit = 0;
    for (let a = 0; a < 12; a++) { const dx = Math.cos(a * 0.5236), dz = Math.sin(a * 0.5236); if (E(x + dx * 14, z + dz * 14) > 30) { fx -= dx; fz -= dz; hit++; } }
    if (!hit || hit > 7) continue;
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    if (n2(x / 50, z / 50) < -0.15) continue;
    made++;
    const cnt = R.int(3, 7);
    for (let c = 0; c < cnt; c++) {
      const sz = c === 0 ? R.range(5.5, 9) : R.range(3, 6), o = c ? R.range(-3, 10) : 0, sd = c ? R.gauss() * 10 : 0;
      const bx = x + fx * o - fz * sd, bz = z + fz * o + fx * sd, gy = Math.max(H(bx, bz), -3);
      if (gy > 20 || (cfg.clear && !cfg.clear(bx, bz, sz))) continue;
      T.add(talusBlock(R, bx, gy + sz * R.range(-0.15, 0.3), bz, sz, R.range(0.5, 0.8)));
    }
  }
  const talus = (x, y, z) => { if (y > 40) return 1e3; const t = T.sdf(x, y, z); return t < 4 ? t + facets(x, y, z, 4.5, 9, 0.3) * 0.5 : t; };
  return { relief, notch, talus };
}

/**
 * Pack narrow crevices. The field is sampled on a coarse lattice and closed morphologically
 * (dilate, then erode); the result, set back slightly, is a solid that bridges every slot
 * narrower than about twice the radius.
 */
export function packCrevices(sdf, active, box, c, n, setback) {
  const [x0, y0, z0, x1, y1, z1] = box;
  const nx = Math.ceil((x1 - x0) / c) + 1, ny = Math.ceil((y1 - y0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1, N = nx * ny * nz;
  const r = n * c, cap = r * 2.5;
  let A = new Float32Array(N).fill(cap), B = new Float32Array(N);
  const cols = [];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * c, z = z0 + k * c, rg = active(x, z); if (!rg) continue;
    const j0 = clamp(Math.floor((rg[0] - y0) / c), 0, ny - 1), j1 = clamp(Math.ceil((rg[1] - y0) / c), 0, ny - 1), o = (k * nx + i) * ny;
    cols.push(o, j0, j1);
    for (let j = 0; j < j0; j++) A[o + j] = -cap;
    for (let j = j0; j <= j1; j++) A[o + j] = clamp(sdf(x, y0 + j * c, z), -cap, cap);
  }
  const orig = A.slice();
  const pass = (f, sg) => {
    const st = [1, ny, nx * ny], len = [ny, nx, nz];
    for (let ax = 0; ax < 3; ax++) {
      B.set(A);
      const S = st[ax], L = len[ax];
      for (let q = 0; q < cols.length; q += 3) for (let j = cols[q + 1]; j <= cols[q + 2]; j++) {
        const p = cols[q] + j, ci = ((p / S) | 0) % L; let m = A[p];
        for (let t = 1; t <= n; t++) {
          // penalise distance a little so the packed surface is dished rather than boxy
          const pen = sg * t * c * 0.12;
          if (ci - t >= 0) m = f(m, A[p - t * S] + pen);
          if (ci + t < L) m = f(m, A[p + t * S] + pen);
        }
        B[p] = m;
      }
      const t = A; A = B; B = t;
    }
  };
  pass(Math.min, 1); pass(Math.max, -1);
  for (let q = 0; q < N; q++) A[q] = Math.min(A[q], orig[q]) + setback;
  return (x, y, z) => {
    const fx = (x - x0) / c, fy = (y - y0) / c, fz = (z - z0) / c;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return 1e3;
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, p = (k * nx + i) * ny + j, K = nx * ny;
    const a = A[p] + (A[p + 1] - A[p]) * v, b = A[p + ny] + (A[p + ny + 1] - A[p + ny]) * v;
    const cc = A[p + K] + (A[p + K + 1] - A[p + K]) * v, d = A[p + K + ny] + (A[p + K + ny + 1] - A[p + K + ny]) * v;
    const e = a + (b - a) * u, f = cc + (d - cc) * u;
    return e + (f - e) * w;
  };
}
