// Arc-length parameterised railway centreline shared by track, viaduct, station and train.
import { clamp, lerp } from './geo.js';

export class Line {
  constructor(points, step = 2) {
    const P = points, n = P.length;
    // Catmull-Rom through the plan points, then resample at uniform spacing
    const dense = [];
    for (let i = 0; i < n - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)], K = 12;
      for (let k = 0; k < K; k++) {
        const u = k / K, cr = (c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u);
        dense.push([cr(0), cr(1), cr(2)]);
      }
    }
    dense.push(P[n - 1].slice());
    const acc = [0]; for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][2] - dense[i - 1][2]));
    this.length = acc[acc.length - 1];
    this.n = Math.ceil(this.length / step); this.step = this.length / this.n;
    this.X = new Float64Array(this.n + 1); this.Y = new Float64Array(this.n + 1); this.Z = new Float64Array(this.n + 1);
    let j = 0;
    for (let i = 0; i <= this.n; i++) {
      const s = i * this.step; while (j < acc.length - 2 && acc[j + 1] < s) j++;
      const t = clamp((s - acc[j]) / (acc[j + 1] - acc[j] || 1), 0, 1);
      this.X[i] = lerp(dense[j][0], dense[j + 1][0], t); this.Y[i] = lerp(dense[j][1], dense[j + 1][1], t); this.Z[i] = lerp(dense[j][2], dense[j + 1][2], t);
    }
    // ease vertical curves
    for (let it = 0; it < 3; it++) { const Y = this.Y.slice(); const r = 8; for (let i = 0; i <= this.n; i++) { let a = 0, c = 0; for (let k = -r; k <= r; k++) { const q = clamp(i + k, 0, this.n); a += Y[q]; c++; } this.Y[i] = a / c; } }
    this.DX = new Float64Array(this.n + 1); this.DZ = new Float64Array(this.n + 1);
    for (let i = 0; i <= this.n; i++) { const a = Math.max(0, i - 2), b = Math.min(this.n, i + 2), dx = this.X[b] - this.X[a], dz = this.Z[b] - this.Z[a], l = Math.hypot(dx, dz); this.DX[i] = dx / l; this.DZ[i] = dz / l; }
  }
  _i(s) { const f = clamp(s / this.step, 0, this.n - 1e-6), i = Math.floor(f); return [i, f - i]; }
  /** position at s, offset laterally by `o` (positive = right of travel... local +z when x runs along the line) and up by h */
  at(s, o = 0, h = 0, out = [0, 0, 0]) {
    const f = clamp(s / this.step, 0, this.n - 1e-6), i = f | 0, t = f - i;
    let dx = this.DX[i] + (this.DX[i + 1] - this.DX[i]) * t, dz = this.DZ[i] + (this.DZ[i + 1] - this.DZ[i]) * t; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const ext = s < 0 ? s : s > this.length ? s - this.length : 0;
    out[0] = this.X[i] + (this.X[i + 1] - this.X[i]) * t + dx * ext - dz * o;
    out[1] = this.Y[i] + (this.Y[i + 1] - this.Y[i]) * t + h;
    out[2] = this.Z[i] + (this.Z[i + 1] - this.Z[i]) * t + dz * ext + dx * o;
    return out;
  }
  y(s) { const [i, t] = this._i(s); return lerp(this.Y[i], this.Y[i + 1], t); }
  dir(s) { const [i, t] = this._i(s); const dx = lerp(this.DX[i], this.DX[i + 1], t), dz = lerp(this.DZ[i], this.DZ[i + 1], t), l = Math.hypot(dx, dz); return [dx, dz]; }
  /** yaw whose local +x runs along the line */
  yawX(s) { const [dx, dz] = this.dir(s); return Math.atan2(-dz, dx); }
  nearest(x, z) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i <= this.n; i += 8) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    const c = bi; for (let i = Math.max(0, c - 8); i <= Math.min(this.n, c + 8); i++) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    const along = (x - this.X[bi]) * this.DX[bi] + (z - this.Z[bi]) * this.DZ[bi], side = -(x - this.X[bi]) * this.DZ[bi] + (z - this.Z[bi]) * this.DX[bi];
    return { s: bi * this.step + along, o: side, d: Math.sqrt(bd) };
  }
}
