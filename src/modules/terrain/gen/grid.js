// Regular height grids and filters.
export class Grid {
  constructor(x0, z0, size, n, data) {
    this.x0 = x0; this.z0 = z0; this.size = size; this.n = n; this.cell = size / (n - 1);
    this.data = data || new Float32Array(n * n);
  }
  clone() { return new Grid(this.x0, this.z0, this.size, this.n, this.data.slice()); }
  like(fill = 0) { const g = new Grid(this.x0, this.z0, this.size, this.n); if (fill) g.data.fill(fill); return g; }
  X(i) { return this.x0 + i * this.cell; }
  Z(j) { return this.z0 + j * this.cell; }
  inside(x, z, m = 0) { return x >= this.x0 + m && z >= this.z0 + m && x <= this.x0 + this.size - m && z <= this.z0 + this.size - m; }
  at(x, z) { return bilin(this.data, this.n, (x - this.x0) / this.cell, (z - this.z0) / this.cell); }
  cubic(x, z) { return bicubic(this.data, this.n, (x - this.x0) / this.cell, (z - this.z0) / this.cell); }
  fill(fn) { const { n, data } = this; for (let j = 0; j < n; j++) { const z = this.z0 + j * this.cell; for (let i = 0; i < n; i++) data[j * n + i] = fn(this.x0 + i * this.cell, z, j * n + i, i, j); } return this; }
}

export function bilin(d, n, fx, fz) {
  const m = n - 1.0001;
  fx = fx < 0 ? 0 : fx > m ? m : fx; fz = fz < 0 ? 0 : fz > m ? m : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
  const a = d[k] + (d[k + 1] - d[k]) * u, b = d[k + n] + (d[k + n + 1] - d[k + n]) * u;
  return a + (b - a) * v;
}
const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
export function bicubic(d, n, fx, fz) {
  const m = n - 1.0001;
  fx = fx < 0 ? 0 : fx > m ? m : fx; fz = fz < 0 ? 0 : fz > m ? m : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const i0 = i > 0 ? i - 1 : 0, i3 = i + 2 < n ? i + 2 : n - 1;
  const row = (jj) => { const k = (jj < 0 ? 0 : jj >= n ? n - 1 : jj) * n; return cr(d[k + i0], d[k + i], d[k + i + 1], d[k + i3], u); };
  return cr(row(j - 1), row(j), row(j + 1), row(j + 2), v);
}

/** Separable box blur, repeated for gaussian approximation. In place. */
export function blur(d, n, r, passes = 2) {
  r = Math.max(1, Math.round(r));
  const tmp = new Float32Array(n * n), inv = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < n; j++) {
      const o = j * n; let s = 0;
      for (let i = -r; i <= r; i++) s += d[o + (i < 0 ? 0 : i >= n ? n - 1 : i)];
      for (let i = 0; i < n; i++) {
        tmp[o + i] = s * inv;
        const a = i + r + 1, b = i - r;
        s += d[o + (a >= n ? n - 1 : a)] - d[o + (b < 0 ? 0 : b)];
      }
    }
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += tmp[(j < 0 ? 0 : j >= n ? n - 1 : j) * n + i];
      for (let j = 0; j < n; j++) {
        d[j * n + i] = s * inv;
        const a = j + r + 1, b = j - r;
        s += tmp[(a >= n ? n - 1 : a) * n + i] - tmp[(b < 0 ? 0 : b) * n + i];
      }
    }
  }
  return d;
}

/** Chamfer distance (in cells) to the nearest cell where mask is truthy; optionally carries the source index. */
export function distField(mask, n, src) {
  const D = new Float32Array(n * n).fill(1e9);
  const S = src || new Int32Array(n * n).fill(-1);
  for (let k = 0; k < n * n; k++) if (mask[k]) { D[k] = 0; S[k] = k; }
  const relax = (k, q, c) => { const v = D[q] + c; if (v < D[k]) { D[k] = v; S[k] = S[q]; } };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    if (i > 0) relax(k, k - 1, 1);
    if (j > 0) { relax(k, k - n, 1); if (i > 0) relax(k, k - n - 1, 1.4142); if (i < n - 1) relax(k, k - n + 1, 1.4142); }
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i;
    if (i < n - 1) relax(k, k + 1, 1);
    if (j < n - 1) { relax(k, k + n, 1); if (i < n - 1) relax(k, k + n + 1, 1.4142); if (i > 0) relax(k, k + n - 1, 1.4142); }
  }
  return { D, S };
}

/**
 * Smoothly interpolate sparse values (pull-push pyramid). val, wgt arrays (wgt 0..1).
 * Returns a filled array.
 */
export function pullPush(val, wgt, n) {
  const levels = [{ v: Float32Array.from(val, (x, i) => x * wgt[i]), w: Float32Array.from(wgt), n }];
  while (levels[levels.length - 1].n > 2) {
    const a = levels[levels.length - 1], m = Math.ceil(a.n / 2), v = new Float32Array(m * m), w = new Float32Array(m * m);
    for (let j = 0; j < a.n; j++) for (let i = 0; i < a.n; i++) { const k = j * a.n + i, q = (j >> 1) * m + (i >> 1); v[q] += a.v[k]; w[q] += a.w[k]; }
    levels.push({ v, w, n: m });
  }
  let cur = null;
  for (let l = levels.length - 1; l >= 0; l--) {
    const a = levels[l], out = new Float32Array(a.n * a.n);
    for (let j = 0; j < a.n; j++) for (let i = 0; i < a.n; i++) {
      const k = j * a.n + i;
      const up = cur ? bilin(cur.d, cur.n, (i - 0.5) / 2, (j - 0.5) / 2) : 0;
      const w = a.w[k];
      if (w <= 0) out[k] = up; else { const t = Math.min(1, w); out[k] = up + (a.v[k] / w - up) * t; }
    }
    cur = { d: out, n: a.n };
  }
  return cur.d;
}

/** Rasterize distance (meters) to polylines into a grid, limited to `reach`. cb(k, d, seg, t) */
export function rasterLines(g, lines, reach, cb) {
  const { n, cell, x0, z0 } = g;
  for (const L of lines) {
    const pts = L.pts, k3 = pts[0].length >= 3 ? 2 : 1, R = (L.reach ?? reach) + (L.w || 0);
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s], b = pts[s + 1], ax = a[0], az = a[k3], bx = b[0], bz = b[k3];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / cell)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + R - x0) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - z0) / cell)), j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz) + R - z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + i * cell, z = z0 + j * cell;
        let t = ((x - ax) * dx + (z - az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.sqrt(ex * ex + ez * ez);
        if (d <= R) cb(j * n + i, d, L, s, t);
      }
    }
  }
}
