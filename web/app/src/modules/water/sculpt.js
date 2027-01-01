// Small signed-distance sculptor: primitives are splatted into a grid and meshed with surface nets.
import { fbm3, spline } from './geo.js';

export class Sculpt {
  constructor(min, max, cell) {
    this.min = min; this.c = cell;
    this.n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
    this.d = new Float32Array(this.n[0] * this.n[1] * this.n[2]).fill(4);
  }
  _splat(lo, hi, fn, k, sub) {
    const [nx, ny, nz] = this.n, c = this.c, m = this.min, pad = k + c * 3;
    const a = [0, 1, 2].map((i) => Math.max(0, Math.floor((lo[i] - pad - m[i]) / c)));
    const b = [0, 1, 2].map((i) => Math.min(this.n[i] - 1, Math.ceil((hi[i] + pad - m[i]) / c)));
    const D = this.d;
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) {
      let o = a[0] + nx * (y + ny * z);
      for (let x = a[0]; x <= b[0]; x++, o++) {
        let s = fn(m[0] + x * c, m[1] + y * c, m[2] + z * c), d = D[o];
        if (sub) { s = -s; const h = k > 0 ? Math.max(k - Math.abs(d - s), 0) / k : 0; D[o] = Math.max(d, s) + h * h * k * 0.25; }
        else { const h = k > 0 ? Math.max(k - Math.abs(d - s), 0) / k : 0; D[o] = Math.min(d, s) - h * h * k * 0.25; }
      }
    }
    return this;
  }
  ell(p, r, k = 0.3, sub = false) {
    const [rx, ry, rz] = r;
    return this._splat([p[0] - rx, p[1] - ry, p[2] - rz], [p[0] + rx, p[1] + ry, p[2] + rz], (x, y, z) => {
      const qx = (x - p[0]) / rx, qy = (y - p[1]) / ry, qz = (z - p[2]) / rz;
      const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz), k1 = Math.sqrt((qx / rx) ** 2 + (qy / ry) ** 2 + (qz / rz) ** 2);
      return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
    }, k, sub);
  }
  cone(a, b, ra, rb, k = 0.3, sub = false) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz || 1e-6, r = Math.max(ra, rb);
    return this._splat([0, 1, 2].map((i) => Math.min(a[i], b[i]) - r), [0, 1, 2].map((i) => Math.max(a[i], b[i]) + r), (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      let t = (px * bx + py * by + pz * bz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - bx * t, ey = py - by * t, ez = pz - bz * t;
      return Math.sqrt(ex * ex + ey * ey + ez * ez) - (ra + (rb - ra) * t);
    }, k, sub);
  }
  tube(path, rad, k = 0.3, n = 16, sub = false) {
    const P = spline(path, n), R = typeof rad === 'function' ? rad : (t) => rad[0] + (rad[1] - rad[0]) * t;
    for (let i = 0; i < n; i++) this.cone(P[i], P[i + 1], R(i / n), R((i + 1) / n), i ? Math.min(k, 0.12) : k, sub);
    return P;
  }
  roughen(amp, f, seed = 3) {
    const [nx, ny, nz] = this.n, c = this.c, m = this.min, D = this.d;
    for (let z = 0, o = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
      if (Math.abs(D[o]) > amp + c * 2) continue;
      D[o] += fbm3((m[0] + x * c) * f, (m[1] + y * c) * f, (m[2] + z * c) * f, 3, seed) * amp;
    }
    return this;
  }
  at(x, y, z) {
    const [nx, ny, nz] = this.n, c = this.c, m = this.min, D = this.d;
    let fx = (x - m[0]) / c, fy = (y - m[1]) / c, fz = (z - m[2]) / c;
    fx = Math.min(nx - 1.001, Math.max(0, fx)); fy = Math.min(ny - 1.001, Math.max(0, fy)); fz = Math.min(nz - 1.001, Math.max(0, fz));
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, o = i + nx * (j + ny * k), s = nx * ny;
    const l = (q) => (D[q] * (1 - u) + D[q + 1] * u) * (1 - v) + (D[q + nx] * (1 - u) + D[q + nx + 1] * u) * v;
    return l(o) * (1 - w) + l(o + s) * w;
  }
  /** Emit into a MeshBuilder. xf(p) and xn(n) transform; attr(p, n, ao) may set pen state. */
  mesh(b, xf, xn, attr) {
    const [nx, ny, nz] = this.n, c = this.c, m = this.min, D = this.d, s = nx * ny;
    const cellV = new Int32Array(D.length).fill(-1);
    const off = [0, 1, nx, nx + 1, s, s + 1, s + nx, s + nx + 1];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const val = new Float32Array(8);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const o = x + nx * (y + ny * z); let mask = 0;
      for (let i = 0; i < 8; i++) { val[i] = D[o + off[i]]; if (val[i] < 0) mask |= 1 << i; }
      if (mask === 0 || mask === 255) continue;
      let ax = 0, ay = 0, az = 0, cnt = 0;
      for (const [i, j] of E) {
        if ((val[i] < 0) === (val[j] < 0)) continue;
        const t = val[i] / (val[i] - val[j]);
        ax += (i & 1) + ((j & 1) - (i & 1)) * t; ay += ((i >> 1) & 1) + (((j >> 1) & 1) - ((i >> 1) & 1)) * t; az += (i >> 2) + ((j >> 2) - (i >> 2)) * t; cnt++;
      }
      const p = [m[0] + (x + ax / cnt) * c, m[1] + (y + ay / cnt) * c, m[2] + (z + az / cnt) * c];
      const e = c * 0.7;
      let n = [this.at(p[0] + e, p[1], p[2]) - this.at(p[0] - e, p[1], p[2]), this.at(p[0], p[1] + e, p[2]) - this.at(p[0], p[1] - e, p[2]), this.at(p[0], p[1], p[2] + e) - this.at(p[0], p[1], p[2] - e)];
      const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
      let occ = 0;
      for (const [h, w] of [[0.35, 0.5], [0.8, 0.3], [1.6, 0.2]]) occ += w * Math.max(0, (h - this.at(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) / h);
      const ao = Math.max(0.25, 1 - occ * 1.3);
      if (attr) attr(p, n, ao); else b.extra(ao, 0, 0, 0);
      const P = xf(p), N = xn(n);
      cellV[o] = b.vcount;
      b.vertex(P[0], P[1], P[2], N[0], N[1], N[2], p[0] + p[2] * 0.5, p[1]);
    }
    b.extra(1, 0, 0, 0);
    const st = [1, nx, s];
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const o = x + nx * (y + ny * z), inside = D[o] < 0;
      for (let ax = 0; ax < 3; ax++) {
        if (inside === (D[o + st[ax]] < 0)) continue;
        const u = st[(ax + 1) % 3], v = st[(ax + 2) % 3];
        const q0 = cellV[o], q1 = cellV[o - u], q2 = cellV[o - u - v], q3 = cellV[o - v];
        if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;
        if (inside) { b.tri(q0, q1, q2); b.tri(q0, q2, q3); } else { b.tri(q0, q2, q1); b.tri(q0, q3, q2); }
      }
    }
  }
}
