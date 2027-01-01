// Minimal signed-distance sculpting for carved figures, meshed with surface nets.
import { noise2 } from './geo.js';

export class Sculpt {
  constructor() { this.ops = []; }
  /** ellipsoid */
  ell(c, r, k = 0.1, rot) { this.ops.push({ t: 0, c, r, k, rot: rot && rotM(rot), sub: false }); return this; }
  /** tapered capsule */
  cap(a, b, r0, r1 = r0, k = 0.1) { this.ops.push({ t: 1, a, b, r0, r1, k, sub: false }); return this; }
  chain(pts, r0, r1, k = 0.08) { for (let i = 0; i < pts.length - 1; i++) this.cap(pts[i], pts[i + 1], r0 + ((r1 - r0) * i) / (pts.length - 1), r0 + ((r1 - r0) * (i + 1)) / (pts.length - 1), k); return this; }
  cut(c, r, k = 0.05, rot) { this.ops.push({ t: 0, c, r, k, rot: rot && rotM(rot), sub: true }); return this; }
  cutCap(a, b, r0, r1 = r0, k = 0.04) { this.ops.push({ t: 1, a, b, r0, r1, k, sub: true }); return this; }
  both(fn) { fn(1, this); fn(-1, this); return this; }
  prepare() {
    for (const o of this.ops) {
      if (o.t === 0) { const m = Math.max(...o.r); o.bc = o.c; o.br = m; o.ir = o.r.map((v) => 1 / v); o.ir2 = o.r.map((v) => 1 / (v * v)); o.mr = Math.min(...o.r); }
      else { o.d = [o.b[0] - o.a[0], o.b[1] - o.a[1], o.b[2] - o.a[2]]; o.l2 = o.d[0] ** 2 + o.d[1] ** 2 + o.d[2] ** 2 || 1e-9; o.bc = [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2, (o.a[2] + o.b[2]) / 2]; o.br = Math.sqrt(o.l2) / 2 + Math.max(o.r0, o.r1); }
    }
    return this;
  }
  dist(x, y, z, ops = this.ops) {
    let d = 1e9;
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i];
      const bx = x - o.bc[0], by = y - o.bc[1], bz = z - o.bc[2];
      const bb = bx * bx + by * by + bz * bz;
      if (o.sub) { const lim = o.br + o.k; if (bb > lim * lim) continue; }
      else if (d < 1e8) { const lim = o.br + o.k + Math.max(d, 0); if (bb > lim * lim) continue; }
      let e;
      if (o.t === 0) {
        let px = bx, py = by, pz = bz;
        if (o.rot) { const m = o.rot; px = m[0] * bx + m[1] * by + m[2] * bz; py = m[3] * bx + m[4] * by + m[5] * bz; pz = m[6] * bx + m[7] * by + m[8] * bz; }
        const ax = px * o.ir[0], ay = py * o.ir[1], az = pz * o.ir[2], k0 = Math.sqrt(ax * ax + ay * ay + az * az);
        const cx = px * o.ir2[0], cy = py * o.ir2[1], cz = pz * o.ir2[2], k1 = Math.sqrt(cx * cx + cy * cy + cz * cz);
        e = k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -o.mr;
      } else {
        const px = x - o.a[0], py = y - o.a[1], pz = z - o.a[2];
        let t = (px * o.d[0] + py * o.d[1] + pz * o.d[2]) / o.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - o.d[0] * t, qy = py - o.d[1] * t, qz = pz - o.d[2] * t;
        e = Math.sqrt(qx * qx + qy * qy + qz * qz) - (o.r0 + (o.r1 - o.r0) * t);
      }
      const k = o.k;
      if (o.sub) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; }
      else { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
    }
    if (this.rough && d < 0.2) d += (noise2(x * 5 + z * 3, y * 5 - z * 2) + 0.5 * noise2(x * 13 - y * 7, z * 13 + y * 5)) * this.rough;
    return d;
  }
  /** mesh into Geo g */
  mesh(g, lo, hi, cell, o = {}) {
    this.prepare();
    const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
    const F = new Float32Array(nx * ny * nz), I = (i, j, k) => (k * ny + j) * nx + i;
    // coarse-to-fine evaluation with per-block op lists
    const C = 4, reach = cell * C * 0.87;
    for (let k0 = 0; k0 < nz; k0 += C) for (let j0 = 0; j0 < ny; j0 += C) for (let i0 = 0; i0 < nx; i0 += C) {
      const cx = lo[0] + (i0 + C / 2) * cell, cy = lo[1] + (j0 + C / 2) * cell, cz = lo[2] + (k0 + C / 2) * cell;
      const ops = []; let near = false;
      for (const o of this.ops) { const q = Math.hypot(cx - o.bc[0], cy - o.bc[1], cz - o.bc[2]) - o.br - o.k; if (q < reach + 0.05) { ops.push(o); if (!o.sub) near = true; } }
      let dc = near ? this.dist(cx, cy, cz, ops) : 1; const far = Math.abs(dc) > reach * 1.5 + 0.03;
      for (let k = k0; k < Math.min(nz, k0 + C); k++) for (let j = j0; j < Math.min(ny, j0 + C); j++) for (let i = i0; i < Math.min(nx, i0 + C); i++) F[I(i, j, k)] = far ? dc : this.dist(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
    const samp = (x, y, z) => { const i = Math.min(nx - 1, Math.max(0, Math.round((x - lo[0]) / cell))), j = Math.min(ny - 1, Math.max(0, Math.round((y - lo[1]) / cell))), k = Math.min(nz - 1, Math.max(0, Math.round((z - lo[2]) / cell))); return F[I(i, j, k)]; };
    const V = new Int32Array(nx * ny * nz).fill(-1);
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const c = new Float32Array(8), aoR = o.ao ?? cell * 5;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let q = 0; q < 8; q++) { c[q] = F[I(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1))]; if (c[q] < 0) mask |= 1 << q; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++; }
      const x = lo[0] + (i + sx / n) * cell, y = lo[1] + (j + sy / n) * cell, z = lo[2] + (k + sz / n) * cell;
      let gx = c[1] - c[0] + c[3] - c[2] + c[5] - c[4] + c[7] - c[6], gy = c[2] - c[0] + c[3] - c[1] + c[6] - c[4] + c[7] - c[5], gz = c[4] - c[0] + c[5] - c[1] + c[6] - c[2] + c[7] - c[3];
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      let occ = 0; for (let s = 1; s <= 3; s++) { const r = (aoR * s) / 3; occ += Math.min(1, Math.max(0, r - samp(x + gx * r, y + gy * r, z + gz * r)) / r); }
      const ao = Math.max(0.35, 1 - occ * 0.3);
      g.ao(ao); const tint = 0.7 + 0.3 * ao; g.c(tint, tint, tint * 0.98);
      if (o.moss) g.moss(o.moss * Math.max(0, gy));
      V[I(i, j, k)] = g.vertex(x, y, z, gx, gy, gz, x + z, y);
    }
    g.ao(1); g.c(1); g.moss(0);
    const quad = (a, b, cc, d, flip) => { if (a < 0 || b < 0 || cc < 0 || d < 0) return; if (flip) g.quadIdx(a, d, cc, b); else g.quadIdx(a, b, cc, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = F[I(i, j, k)] < 0;
      if (s !== (F[I(i + 1, j, k)] < 0)) quad(V[I(i, j - 1, k - 1)], V[I(i, j, k - 1)], V[I(i, j, k)], V[I(i, j - 1, k)], !s);
      if (s !== (F[I(i, j + 1, k)] < 0)) quad(V[I(i - 1, j, k - 1)], V[I(i - 1, j, k)], V[I(i, j, k)], V[I(i, j, k - 1)], !s);
      if (s !== (F[I(i, j, k + 1)] < 0)) quad(V[I(i - 1, j - 1, k)], V[I(i, j - 1, k)], V[I(i, j, k)], V[I(i - 1, j, k)], !s);
    }
    return g;
  }
}
// rotation about X then Y then Z; returns world->local rows
function rotM([rx = 0, ry = 0, rz = 0]) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Ry*Rx*Rz (local->world)
  const m = [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx];
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}
