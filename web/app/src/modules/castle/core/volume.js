// Coarse world-space occupancy of the castle, sampled by the surface shader for macro occlusion
// (crevices between masses, the foot of walls, under overhangs) and for height above ground.

export const VOL = { x0: -240, y0: -16, z0: -290, cell: 3, nx: 192, ny: 96, nz: 144 };

/** Returns an rgba8 volume: r = near occupancy (blurred), g = wide occupancy, b = height above ground / 48 m. */
export function bakeVolume(C) {
  const { x0, y0, z0, cell, nx, ny, nz } = VOL, N = nx * ny * nz, inv = 1 / cell;
  const occ = new Float32Array(N), gnd = new Float32Array(nx * nz);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const S = C.site;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const h = Math.max(0, S.ground(x0 + (i + 0.5) * cell, z0 + (k + 0.5) * cell)); gnd[k * nx + i] = h;
    const top = (h - y0) * inv;
    for (let j = 0; j < ny && j < top; j++) occ[at(i, j, k)] = Math.min(1, top - j) * 0.8;
  }
  // solid building cores
  for (const b of S.solids) {
    if (b.underground) continue;
    const R = Math.hypot(b.size[0], b.size[1]) / 2, c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
    const lo = b.foundationY < b.baseY ? y0 : b.baseY, hi = b.topY;
    const i0 = Math.max(0, Math.floor((b.center[0] - R - x0) * inv)), i1 = Math.min(nx - 1, Math.floor((b.center[0] + R - x0) * inv));
    const k0 = Math.max(0, Math.floor((b.center[1] - R - z0) * inv)), k1 = Math.min(nz - 1, Math.floor((b.center[1] + R - z0) * inv));
    const j0 = Math.max(0, Math.floor((lo - y0) * inv)), j1 = Math.min(ny - 1, Math.floor((hi - y0) * inv));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * cell - b.center[0], dz = z0 + (k + 0.5) * cell - b.center[1];
      const d = b.shape === 'round' ? Math.hypot(dx, dz) - b.radius : Math.max(Math.abs(dx * c - dz * s) - b.size[0] / 2, Math.abs(dx * s + dz * c) - b.size[1] / 2);
      const w = Math.min(1, Math.max(0, 0.5 - d * inv)); if (w <= 0) continue;
      for (let j = j0; j <= j1; j++) { const q = at(i, j, k), f = w * Math.min(1, (hi - y0) * inv - j); if (f > occ[q]) occ[q] = f; }
    }
  }
  // shells of everything else: splat the coarsest LOD
  const acc = new Float32Array(N);
  for (const ch of C.chunks.values()) {
    if (ch.name.startsWith('harbour') && ch.name !== 'harbour_mouth' && ch.name !== 'harbour_exit') continue;
    const g = ch.geos[ch.geos.length - 1]; if (!g || !g.ni) continue;
    const F = g.F, I = g.I;
    for (let t = 0; t < g.ni; t += 3) {
      const a = I[t] << 4, b = I[t + 1] << 4, c = I[t + 2] << 4;
      const ax = F[a], ay = F[a + 1], az = F[a + 2];
      const ux = F[b] - ax, uy = F[b + 1] - ay, uz = F[b + 2] - az, vx = F[c] - ax, vy = F[c + 1] - ay, vz = F[c + 2] - az;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, area = 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz);
      if (area < 0.05) continue;
      const L = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
      const n = Math.min(24, Math.max(1, Math.ceil(L / (cell * 0.7)))), w = area / (n * n) / (cell * cell);
      for (let p = 0; p < n; p++) for (let q = 0; q < n - p; q++) {
        const su = (p + 0.33) / n, sv = (q + 0.33) / n;
        const i = Math.floor((ax + ux * su + vx * sv - x0) * inv), j = Math.floor((ay + uy * su + vy * sv - y0) * inv), k = Math.floor((az + uz * su + vz * sv - z0) * inv);
        if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
        acc[at(i, j, k)] += w * (n > 1 ? 1.8 : 1);
      }
    }
  }
  for (let q = 0; q < N; q++) { const v = Math.min(1, acc[q] * 1.1); if (v > occ[q]) occ[q] = v; }

  const blur = (src, r, passes) => {
    let A = src.slice(); const B = new Float32Array(N);
    const dims = [nx, ny, nz], st = [1, nx, nx * ny];
    for (let p = 0; p < passes; p++) for (let ax = 0; ax < 3; ax++) {
      const n = dims[ax], s = st[ax], o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, w = 1 / (2 * r + 1);
      for (let u = 0; u < dims[o2]; u++) for (let v = 0; v < dims[o1]; v++) {
        const base = u * st[o2] + v * st[o1]; let sum = A[base] * (r + 1);
        for (let i = 1; i <= r; i++) sum += A[base + Math.min(i, n - 1) * s];
        for (let i = 0; i < n; i++) {
          B[base + i * s] = sum * w;
          sum += A[base + Math.min(i + r + 1, n - 1) * s] - A[base + Math.max(i - r, 0) * s];
        }
      }
      A.set(B);
    }
    return A;
  };
  const near = blur(occ, 1, 1), wide = blur(occ, 3, 2);
  const out = new Uint8Array(N * 4);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const h = gnd[k * nx + i];
    for (let j = 0; j < ny; j++) {
      const q = at(i, j, k), o = q * 4, y = y0 + (j + 0.5) * cell;
      out[o] = Math.min(255, near[q] * 255); out[o + 1] = Math.min(255, wide[q] * 255);
      out[o + 2] = Math.max(0, Math.min(255, ((y - h) / 48) * 255)); out[o + 3] = 255;
    }
  }
  return out;
}
