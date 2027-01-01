// One-off queries against the castle geometry recorded on C, used to seat dressing on the stone.

/**
 * Cast short horizontal rays against the chunk geometry.
 * rays: [{o:[x,y,z], d:[x,z] unit, max}] -> nearest hit distance per ray (Infinity if none),
 * or null when there is no geometry to test.
 */
export function castRays(C, rays) {
  if (!rays.length || !(C.chunks instanceof Map)) return null;
  const geos = [];
  for (const c of C.chunks.values()) {
    const gs = c && c.geos; if (!gs || !gs.length) continue;
    const g = gs[1] && gs[1].ni ? gs[1] : gs[0];
    if (g && g.ni && g.F && g.I) geos.push(g);
  }
  if (!geos.length) return null;

  // coarse occupancy grid over the ray bounds so most triangles are rejected at once
  const CELL = 8;
  let gx0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gz1 = -Infinity;
  const boxes = rays.map((r) => {
    const ex = r.o[0] + r.d[0] * r.max, ez = r.o[2] + r.d[1] * r.max;
    const b = [Math.min(r.o[0], ex) - 0.01, r.o[1] - 0.01, Math.min(r.o[2], ez) - 0.01, Math.max(r.o[0], ex) + 0.01, r.o[1] + 0.01, Math.max(r.o[2], ez) + 0.01];
    gx0 = Math.min(gx0, b[0]); gz0 = Math.min(gz0, b[2]); gx1 = Math.max(gx1, b[3]); gz1 = Math.max(gz1, b[5]);
    return b;
  });
  const cell = Math.max(CELL, Math.max(gx1 - gx0, gz1 - gz0) / 512);
  const W = Math.floor((gx1 - gx0) / cell) + 1, H = Math.floor((gz1 - gz0) / cell) + 1;
  const grid = new Array(W * H).fill(null);
  boxes.forEach((b, i) => {
    for (let z = Math.floor((b[2] - gz0) / cell); z <= Math.floor((b[5] - gz0) / cell); z++)
      for (let x = Math.floor((b[0] - gx0) / cell); x <= Math.floor((b[3] - gx0) / cell); x++) (grid[z * W + x] ||= []).push(i);
  });

  const hit = new Float64Array(rays.length).fill(Infinity);
  for (const g of geos) {
    const F = g.F, I = g.I, n = g.ni;
    for (let k = 0; k < n; k += 3) {
      const a = I[k] << 4, b = I[k + 1] << 4, c = I[k + 2] << 4;
      const ax = F[a], ay = F[a + 1], az = F[a + 2], bx = F[b], by = F[b + 1], bz = F[b + 2], cx = F[c], cy = F[c + 1], cz = F[c + 2];
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
      if (x1 < gx0 || x0 > gx1 || z1 < gz0 || z0 > gz1) continue;
      const y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
      const i0 = Math.max(0, Math.floor((x0 - gx0) / cell)), i1 = Math.min(W - 1, Math.floor((x1 - gx0) / cell));
      const j0 = Math.max(0, Math.floor((z0 - gz0) / cell)), j1 = Math.min(H - 1, Math.floor((z1 - gz0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const L = grid[j * W + i]; if (!L) continue;
        for (let q = 0; q < L.length; q++) {
          const ri = L[q], B = boxes[ri];
          if (y1 < B[1] || y0 > B[4] || x1 < B[0] || x0 > B[3] || z1 < B[2] || z0 > B[5]) continue;
          const r = rays[ri], dx = r.d[0], dz = r.d[1];
          const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
          // p = d x e2
          const px = -dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y;
          const det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-10) continue;
          const inv = 1 / det, tx = r.o[0] - ax, ty = r.o[1] - ay, tz = r.o[2] - az;
          const u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-4 || u > 1.0001) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dz * qz) * inv; if (v < -1e-4 || u + v > 1.0001) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (t >= 0 && t <= r.max && t < hit[ri]) hit[ri] = t;
        }
      }
    }
  }
  return hit;
}

/**
 * How far near-field masonry relief stands proud of each ivy site's plane, in metres.
 * Reads the optional C.relief wall records; returns zeros when they are absent.
 */
export async function masonryLift(C, sites) {
  const out = sites.map(() => 0);
  const recs = Array.isArray(C.relief) ? C.relief.filter((r) => r && !r.q && typeof r.mat === 'string' && isFinite(r.y0) && isFinite(r.y1)) : [];
  if (!recs.length) return out;
  let depthOf = () => 0.03;
  try {
    const [{ MATS }, { LAYOUTS, LAYOUT_NAMES }, { KIND }] = await Promise.all([import('../mat/materials.js'), import('../mat/layout.js'), import('../mat/shaderCommon.js')]);
    depthOf = (mat) => {
      const m = MATS[mat]; if (!m || !m.params || ((m.userId || 0) & 255) !== KIND.masonry) return 0;
      const L = LAYOUTS[LAYOUT_NAMES[m.params[0] | 0]]; if (!L) return 0;
      return Math.min(0.07, (0.018 + 0.048 * (L.rough ?? 0.5)) * Math.min(1.15, Math.max(0.8, Math.pow(m.scale || 1, 0.35))));
    };
  } catch { /* keep the generic estimate */ }
  sites.forEach((s, i) => {
    const mx = s.o[0] + s.t[0] * s.w * 0.5, mz = s.o[2] + s.t[1] * s.w * 0.5;
    let best = 0, wsum = 0;
    for (const r of recs) {
      const ov = Math.min(r.y1, s.o[1] + s.h) - Math.max(r.y0, s.o[1]); if (ov <= 0) continue;
      let gap;
      if (r.round) {
        if (!s.radius || !r.c || Math.hypot(r.c[0] - s.o[0], r.c[1] - s.o[2]) > 0.3) continue;
        gap = s.radius - (r.r + (r.d || 0));
      } else {
        if (s.radius || !r.o || !r.n || !r.t) continue;
        if (r.n[0] * s.n[0] + r.n[1] * s.n[1] < 0.95) continue;
        const dx = mx - r.o[0], dz = mz - r.o[1], u = dx * r.t[0] + dz * r.t[1];
        if (u < Math.min(r.u0, r.u1) - s.w * 0.3 || u > Math.max(r.u0, r.u1) + s.w * 0.3) continue;
        gap = dx * r.n[0] + dz * r.n[1] - (r.d || 0);
      }
      if (!(gap > -0.1 && gap < 0.15)) continue;
      best += Math.max(0, depthOf(r.mat) - Math.max(gap, 0)) * ov; wsum += ov;
    }
    if (wsum > 0) out[i] = best / Math.max(wsum, Math.min(s.h, 4) * 0.5);
  });
  return out;
}
