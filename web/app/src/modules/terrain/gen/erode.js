// Droplet hydraulic erosion, thermal erosion and flow accumulation on height grids.
import { rng, sat, clamp } from './noise.js';

/**
 * H: Float32Array heights in meters. mask: 0..1 erodibility (optional).
 * Returns { flow, deposit } arrays.
 */
export function hydraulic(H, n, cell, { drops = 200000, seed = 1, mask = null, radius = 3, inertia = 0.08, capacity = 6, minCap = 0.01, erode = 0.35, deposit = 0.3, evaporate = 0.015, gravity = 4, life = 80, scale = 1, limit = 3 } = {}) {
  const r = rng(seed);
  const flow = new Float32Array(n * n), dep = new Float32Array(n * n);
  // work in cell units so parameters are resolution independent
  const S = 1 / (cell * scale);
  const A = new Float32Array(n * n);
  for (let i = 0; i < A.length; i++) A[i] = H[i] * S;
  const bo = [], bw = []; let ws = 0;
  for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) {
    const d = Math.hypot(i, j); if (d > radius) continue;
    bo.push(j * n + i); const w = 1 - d / radius + 0.05; bw.push(w); ws += w;
  }
  for (let i = 0; i < bw.length; i++) bw[i] /= ws;
  const nb = bo.length, m = radius + 2;
  for (let it = 0; it < drops; it++) {
    let x = m + r() * (n - 2 * m - 1), z = m + r() * (n - 2 * m - 1);
    let k = (z | 0) * n + (x | 0);
    if (mask && mask[k] < 0.05) continue;
    if (H[k] < 0) continue;
    let dx = 0, dz = 0, speed = 1, water = 1, sed = 0;
    for (let s = 0; s < life; s++) {
      const ix = x | 0, iz = z | 0, u = x - ix, v = z - iz; k = iz * n + ix;
      const h00 = A[k], h10 = A[k + 1], h01 = A[k + n], h11 = A[k + n + 1];
      const gx = (h10 - h00) * (1 - v) + (h11 - h01) * v, gz = (h01 - h00) * (1 - u) + (h11 - h10) * u;
      const h = h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v;
      dx = dx * inertia - gx * (1 - inertia); dz = dz * inertia - gz * (1 - inertia);
      const l = Math.sqrt(dx * dx + dz * dz);
      if (l < 1e-8) break;
      dx /= l; dz /= l; x += dx; z += dz;
      if (x < m || z < m || x >= n - m - 1 || z >= n - m - 1) break;
      const jx = x | 0, jz = z | 0, a = x - jx, b = z - jz, q = jz * n + jx;
      const nh = A[q] * (1 - a) * (1 - b) + A[q + 1] * a * (1 - b) + A[q + n] * (1 - a) * b + A[q + n + 1] * a * b;
      const dh = nh - h;
      flow[k] += water;
      const mk = mask ? mask[k] : 1;
      const cap = Math.min(Math.max(-dh * speed * water * capacity, minCap), 4);
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh * 0.25, sed) : Math.min((sed - cap) * deposit, 0.1);
        sed -= amt;
        const e = amt * mk * sat(1 - dep[k] / limit);
        A[k] += e * (1 - u) * (1 - v); A[k + 1] += e * u * (1 - v); A[k + n] += e * (1 - u) * v; A[k + n + 1] += e * u * v;
        dep[k] += e;
      } else {
        const amt = Math.min((cap - sed) * erode, -dh * 0.3, 0.15) * mk * sat(1 + dep[k] / limit);
        for (let i = 0; i < nb; i++) { const c = k + bo[i], e = amt * bw[i]; A[c] -= e; dep[c] -= e; }
        sed += amt;
      }
      speed = Math.sqrt(Math.max(0.05, speed * speed * 0.98 - dh * gravity));
      if (speed > 4) speed = 4;
      water *= 1 - evaporate;
      if (mk < 0.02 || H[q] < -2) break;
    }
  }
  for (let i = 0; i < A.length; i++) { H[i] = A[i] / S; dep[i] /= S; }
  return { flow, deposit: dep };
}

/** Thermal erosion: move material down slopes steeper than talus (rise/run). */
export function thermal(H, n, cell, { iters = 20, talus = 0.8, rate = 0.25, mask = null, talusMap = null, out = null } = {}) {
  const off = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], dist = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
  const diff = new Float32Array(8);
  for (let it = 0; it < iters; it++) {
    const rev = it & 1;
    for (let jj = 1; jj < n - 1; jj++) for (let ii = 1; ii < n - 1; ii++) {
      const j = rev ? n - 1 - jj : jj, i = rev ? n - 1 - ii : ii, k = j * n + i;
      const mk = mask ? mask[k] : 1; if (mk < 0.02) continue;
      const h = H[k], t = (talusMap ? talusMap[k] : talus) * cell;
      let tot = 0, mx = 0;
      for (let d = 0; d < 8; d++) { const e = h - H[k + off[d]] - t * dist[d]; diff[d] = e > 0 ? e : 0; if (e > 0) { tot += e; if (e > mx) mx = e; } }
      if (tot <= 0) continue;
      const mv = mx * rate * mk;
      H[k] -= mv;
      for (let d = 0; d < 8; d++) if (diff[d] > 0) { const e = (mv * diff[d]) / tot; H[k + off[d]] += e; if (out) out[k + off[d]] += e; }
    }
  }
}

/** Multi-flow-direction accumulation. Returns log-ish drainage area in cells. */
export function flowAccum(H, n) {
  const N = n * n, idx = new Uint32Array(N);
  for (let i = 0; i < N; i++) idx[i] = i;
  // bucket sort descending
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) { if (H[i] < lo) lo = H[i]; if (H[i] > hi) hi = H[i]; }
  const B = 65536, cnt = new Uint32Array(B + 1), key = new Uint16Array(N), sc = (B - 1) / (hi - lo || 1);
  for (let i = 0; i < N; i++) { const q = B - 1 - (((H[i] - lo) * sc) | 0); key[i] = q; cnt[q + 1]++; }
  for (let i = 0; i < B; i++) cnt[i + 1] += cnt[i];
  for (let i = 0; i < N; i++) idx[cnt[key[i]]++] = i;
  const acc = new Float32Array(N).fill(1);
  const off = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], inv = [1, 1, 1, 1, 0.7071, 0.7071, 0.7071, 0.7071];
  const w = new Float32Array(8);
  for (let s = 0; s < N; s++) {
    const k = idx[s], i = k % n, j = (k / n) | 0;
    if (i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
    const h = H[k]; let tot = 0;
    for (let d = 0; d < 8; d++) { const e = (h - H[k + off[d]]) * inv[d]; if (e > 0) { const q = e * e * e; w[d] = q; tot += q; } else w[d] = 0; }
    if (tot > 0) { const a = acc[k] / tot; for (let d = 0; d < 8; d++) if (w[d] > 0) acc[k + off[d]] += a * w[d]; }
  }
  return acc;
}

/** Horizon-based ambient occlusion. */
export function horizonAO(H, n, cell, maxDist = 400, dirs = 8, steps = 10) {
  const ao = new Float32Array(n * n);
  const D = []; for (let d = 0; d < dirs; d++) { const a = (d / dirs) * Math.PI * 2 + 0.3; D.push([Math.cos(a), Math.sin(a)]); }
  const R = []; for (let s = 0; s < steps; s++) R.push(Math.max(1, Math.round((maxDist / cell) * Math.pow((s + 1) / steps, 1.8))));
  const offs = D.map(([dx, dz]) => [...new Set(R)].map((r) => [Math.round(dx * r), Math.round(dz * r), 1 / (Math.hypot(Math.round(dx * r), Math.round(dz * r)) * cell)]));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h = Math.max(H[j * n + i], 0) + cell * 0.1; let occ = 0;
    for (let d = 0; d < dirs; d++) {
      let mx = 0; const O = offs[d];
      for (let s = 0; s < O.length; s++) {
        const a = i + O[s][0], b = j + O[s][1];
        if (a < 0 || b < 0 || a >= n || b >= n) break;
        const t = (H[b * n + a] - h) * O[s][2]; if (t > mx) mx = t;
      }
      occ += mx / Math.sqrt(1 + mx * mx);
    }
    ao[j * n + i] = 1 - occ / dirs;
  }
  return ao;
}

import { ihash2 } from './noise.js';
const _g = [0, 0, 0];
/** Gully stripes running along direction (dx,dz). out = [height, d/dx, d/dz]. */
function gully(px, pz, dx, dz, out) {
  const ix = Math.floor(px), iz = Math.floor(pz), fx = px - ix, fz = pz - iz;
  let h = 0, gx = 0, gz = 0, wt = 0;
  for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
    const r = ihash2(ix + i, iz + j, 77);
    const ox = i - fx + ((r & 255) / 255 - 0.5), oz = j - fz + (((r >>> 8) & 255) / 255 - 0.5);
    const d2 = ox * ox + oz * oz; if (d2 > 4) continue;
    const w = Math.exp(-d2 * 2);
    const ph = (ox * dx + oz * dz) * 6.2832, c = Math.cos(ph), s = Math.sin(ph);
    h += c * w; gx -= s * dx * w; gz -= s * dz * w; wt += w;
  }
  out[0] = h / wt; out[1] = gx / wt; out[2] = gz / wt;
}
/** Multi-octave analytic erosion gullies. gx,gz = terrain gradient (rise/run). Returns offset in meters. */
export function gullies(x, z, gx, gz, wavelength, amp, oct = 4) {
  let f = 1 / wavelength, a = amp, sum = 0, sx = gx, sz = gz;
  const slope = Math.hypot(gx, gz);
  const k = Math.min(1, slope * 1.6);
  for (let o = 0; o < oct; o++) {
    const l = Math.hypot(sx, sz) || 1;
    // stripes vary perpendicular to the fall line
    gully(x * f + o * 17.1, z * f - o * 9.3, (-sz / l) * 0.9, (sx / l) * 0.9, _g);
    sum += _g[0] * a;
    const st = a * f * 6.2832 * 0.6;
    sx += _g[1] * st; sz += _g[2] * st;
    f *= 2.1; a *= 0.45;
  }
  return sum * k;
}

/** Iterative stream-power incision: carves dendritic valleys. */
export function incise(H, n, cell, { iters = 12, k = 0.02, m = 0.5, mask = null, maxCut = 4 } = {}) {
  const N = n * n, cut = new Float32Array(N), tmp = new Float32Array(N);
  for (let it = 0; it < iters; it++) {
    const acc = flowAccum(H, n);
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i, h = H[c];
      const lo = Math.min(H[c + 1], H[c - 1], H[c + n], H[c - n]);
      const s = Math.max(0, (h - lo) / cell);
      const a = acc[c];
      let e = a > 4 ? k * cell * Math.pow(a, m) * Math.min(s, 1.5) : 0;
      e = Math.min(e, maxCut * cell * 0.1 + 0, (h - lo) * 0.8 + cell * 0.02);
      tmp[c] = Math.max(0, e) * (mask ? mask[c] : 1);
    }
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i;
      const e = tmp[c] * 0.4 + (tmp[c + 1] + tmp[c - 1] + tmp[c + n] + tmp[c - n]) * 0.15;
      H[c] -= e; cut[c] += e;
    }
    if (it % 4 === 3) thermal(H, n, cell, { iters: 2, talus: 1.1, mask });
  }
  return cut;
}
