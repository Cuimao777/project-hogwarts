// SDF sculpting + surface-nets meshing for organic bodies.
import { sub, add, mul, mad, dot, cross, len, norm, ortho, clamp, sat, lerp, spline, dist } from './util.js';
import { qEuler, qRot } from './rig.js';

const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

export class Sculpt {
  constructor() { this.prims = []; this.k = 0.05; this.tag = 0; this.bone = -1; }

  _push(pr, o = {}) {
    pr.k = o.k ?? this.k; pr.op = o.op || 'add'; pr.tag = o.tag ?? this.tag; pr.bone = o.bone ?? this.bone; pr.w = o.w ?? 1;
    this.prims.push(pr); return this;
  }
  /** Ellipsoid. rot = [yaw,pitch,roll] or axes [X,Y,Z]. */
  ell(c, r, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    let A = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (o.axes) A = o.axes;
    else if (o.rot) { const q = qEuler(o.rot[0], o.rot[1] || 0, o.rot[2] || 0); A = A.map((a) => qRot(q, a)); }
    else if (o.dir) { const Z = norm(o.dir), up = o.up || (Math.abs(Z[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]); const X = norm(cross(up, Z)); A = [X, cross(Z, X), Z]; }
    const ext = [0, 1, 2].map((i) => Math.hypot(A[0][i] * r[0], A[1][i] * r[1], A[2][i] * r[2]));
    const [X, Y, Z] = A, [rx, ry, rz] = r, rm = Math.min(rx, ry, rz);
    const f = (x, y, z) => {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const lx = (dx * X[0] + dy * X[1] + dz * X[2]) / rx, ly = (dx * Y[0] + dy * Y[1] + dz * Y[2]) / ry, lz = (dx * Z[0] + dy * Z[1] + dz * Z[2]) / rz;
      const k0 = Math.sqrt(lx * lx + ly * ly + lz * lz);
      const k1 = Math.sqrt((lx / rx) ** 2 + (ly / ry) ** 2 + (lz / rz) ** 2);
      return k1 < 1e-9 ? -rm : (k0 * (k0 - 1)) / k1;
    };
    return this._push({ f, min: sub(c, ext), max: add(c, ext), c, r: rm }, o);
  }
  /** Round cone between a and b. flat = [sx, sy] cross-section scale (sx along side axis). */
  cone(a, b, ra, rb = ra, o = {}) {
    const ba = sub(b, a), L = len(ba) || 1e-6, T = mul(ba, 1 / L);
    const rm = Math.max(ra, rb);
    let f, ext = rm;
    if (o.flat) {
      const [sx, sy] = o.flat;
      const hint = o.side || [1, 0, 0];
      const S = Math.abs(dot(hint, T)) > 0.95 ? ortho([0, 0, 1], T) : ortho(hint, T), U = cross(T, S);
      const m = Math.min(sx, sy); ext = rm * Math.max(sx, sy);
      f = (x, y, z) => {
        const px = x - a[0], py = y - a[1], pz = z - a[2];
        const t = px * T[0] + py * T[1] + pz * T[2], h = t < 0 ? 0 : t > L ? 1 : t / L;
        const s = (px * S[0] + py * S[1] + pz * S[2]) / sx, u = (px * U[0] + py * U[1] + pz * U[2]) / sy, w = t - h * L;
        return (Math.sqrt(s * s + u * u + w * w) - (ra + (rb - ra) * h)) * m;
      };
    } else {
      f = (x, y, z) => {
        const px = x - a[0], py = y - a[1], pz = z - a[2];
        let h = (px * ba[0] + py * ba[1] + pz * ba[2]) / (L * L); h = h < 0 ? 0 : h > 1 ? 1 : h;
        const dx = px - ba[0] * h, dy = py - ba[1] * h, dz = pz - ba[2] * h;
        return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
      };
    }
    const min = [0, 1, 2].map((i) => Math.min(a[i], b[i]) - ext), max = [0, 1, 2].map((i) => Math.max(a[i], b[i]) + ext);
    return this._push({ f, min, max, c: mad(a, ba, 0.5), r: (ra + rb) / 2 }, o);
  }
  /** Smooth chain through [[x,y,z,r,(flatx,flaty)]] */
  chain(keys, o = {}) {
    const n = o.n || (keys.length - 1) * 3;
    const pts = []; for (let i = 0; i <= n; i++) pts.push(spline(keys, i / n));
    const subs = [];
    const tmp = new Sculpt();
    for (let i = 0; i < n; i++) {
      const A = pts[i], B = pts[i + 1];
      const flat = A.length > 4 ? [(A[4] + B[4]) / 2, ((A[5] ?? 1) + (B[5] ?? 1)) / 2] : o.flat;
      tmp.cone(A.slice(0, 3), B.slice(0, 3), Math.max(1e-4, A[3]), Math.max(1e-4, B[3]), { flat, side: o.side });
    }
    subs.push(...tmp.prims);
    const min = [0, 1, 2].map((i) => Math.min(...subs.map((s) => s.min[i]))), max = [0, 1, 2].map((i) => Math.max(...subs.map((s) => s.max[i])));
    const ik = o.ik ?? 0;
    const f = (x, y, z) => { let d = 1e9; for (let i = 0; i < subs.length; i++) { const e = subs[i].f(x, y, z); d = ik ? smin(d, e, ik) : e < d ? e : d; } return d; };
    return this._push({ f, min, max, c: pts[n >> 1].slice(0, 3), r: keys[0][3], subs }, o);
  }
  /** Mirrored helpers. */
  ell2(c, r, o = {}) {
    this.ell(c, r, o);
    const m = { ...o };
    if (o.rot) m.rot = [-o.rot[0], o.rot[1] || 0, -(o.rot[2] || 0)];
    if (o.dir) m.dir = [-o.dir[0], o.dir[1], o.dir[2]];
    if (o.up) m.up = [-o.up[0], o.up[1], o.up[2]];
    if (o.axes) m.axes = o.axes.map((a) => [-a[0], a[1], a[2]]);
    if (o.bone2 !== undefined) m.bone = o.bone2;
    return this.ell([-c[0], c[1], c[2]], r, m);
  }
  cone2(a, b, ra, rb, o = {}) { this.cone(a, b, ra, rb, o); return this.cone([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], ra, rb, o.bone2 !== undefined ? { ...o, bone: o.bone2 } : o); }
  chain2(keys, o = {}) { this.chain(keys, o); return this.chain(keys.map((k) => [-k[0], ...k.slice(1)]), o.bone2 !== undefined ? { ...o, bone: o.bone2 } : o); }
  /** Custom field inside bounds. */
  custom(f, min, max, o = {}) { return this._push({ f, min, max, c: mul(add(min, max), 0.5), r: 0.1 }, o); }

  eval(x, y, z) {
    let d = 1e9;
    for (const p of this.prims) {
      const m = p.k + 0.02;
      if (x < p.min[0] - m || x > p.max[0] + m || y < p.min[1] - m || y > p.max[1] + m || z < p.min[2] - m || z > p.max[2] + m) {
        if (p.op === 'add') { const e = Math.max(p.min[0] - x, x - p.max[0], p.min[1] - y, y - p.max[1], p.min[2] - z, z - p.max[2]); if (e < d && d > e) d = Math.min(d, Math.max(e, 0)); }
        continue;
      }
      const e = p.f(x, y, z);
      d = p.op === 'add' ? smin(d, e, p.k) : p.op === 'sub' ? smax(d, -e, p.k) : smax(d, e, p.k);
    }
    return d;
  }
  /** Blend weights of tags at a point. */
  tagWeights(x, y, z, soft = 0.03) {
    const out = {}; let best = 1e9; const ds = [];
    for (const p of this.prims) { if (p.op !== 'add') continue; const d = p.f(x, y, z); ds.push([p, d]); if (d < best) best = d; }
    let s = 0;
    for (const [p, d] of ds) { const w = Math.exp(-(d - best) / soft) * p.w; if (w > 0.01) { out[p.tag] = (out[p.tag] || 0) + w; s += w; } }
    for (const k in out) out[k] /= s || 1;
    return out;
  }

  bounds() {
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (const p of this.prims) if (p.op === 'add') for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p.min[i] - p.k * 0.3); max[i] = Math.max(max[i], p.max[i] + p.k * 0.3); }
    return { min, max };
  }

  /** Rasterize the field onto a grid with spacing h. */
  voxelize(h, bounds) {
    const B = bounds || this.bounds();
    const o = B.min.map((v) => v - 3 * h);
    const nx = Math.ceil((B.max[0] - o[0]) / h) + 4, ny = Math.ceil((B.max[1] - o[1]) / h) + 4, nz = Math.ceil((B.max[2] - o[2]) / h) + 4;
    const FAR = h * 6;
    const D = new Float32Array(nx * ny * nz).fill(FAR);
    const apply = (p, f, min, max, k, op) => {
      const m = k + h * 3;
      const i0 = Math.max(0, Math.floor((min[0] - m - o[0]) / h)), i1 = Math.min(nx - 1, Math.ceil((max[0] + m - o[0]) / h));
      const j0 = Math.max(0, Math.floor((min[1] - m - o[1]) / h)), j1 = Math.min(ny - 1, Math.ceil((max[1] + m - o[1]) / h));
      const k0 = Math.max(0, Math.floor((min[2] - m - o[2]) / h)), k1 = Math.min(nz - 1, Math.ceil((max[2] + m - o[2]) / h));
      for (let kk = k0; kk <= k1; kk++) { const z = o[2] + kk * h;
        for (let j = j0; j <= j1; j++) { const y = o[1] + j * h; let idx = (kk * ny + j) * nx + i0;
          for (let i = i0; i <= i1; i++, idx++) {
            const e = f(o[0] + i * h, y, z), d = D[idx];
            D[idx] = op === 'add' ? smin(d, e, k) : op === 'sub' ? smax(d, -e, k) : smax(d, e, k);
          } } }
    };
    for (const p of this.prims) {
      if (p.subs && p.op === 'add') {
        // union chain internally first so the chain's own smooth-min with the body is applied once
        const m = p.k + h * 3;
        const i0 = Math.max(0, Math.floor((p.min[0] - m - o[0]) / h)), i1 = Math.min(nx - 1, Math.ceil((p.max[0] + m - o[0]) / h));
        const j0 = Math.max(0, Math.floor((p.min[1] - m - o[1]) / h)), j1 = Math.min(ny - 1, Math.ceil((p.max[1] + m - o[1]) / h));
        const k0 = Math.max(0, Math.floor((p.min[2] - m - o[2]) / h)), k1 = Math.min(nz - 1, Math.ceil((p.max[2] + m - o[2]) / h));
        const sx = i1 - i0 + 1, sy = j1 - j0 + 1, sz = k1 - k0 + 1;
        if (sx <= 0 || sy <= 0 || sz <= 0) continue;
        const T = new Float32Array(sx * sy * sz).fill(1e9);
        for (const s of p.subs) {
          const a0 = Math.max(i0, Math.floor((s.min[0] - m - o[0]) / h)), a1 = Math.min(i1, Math.ceil((s.max[0] + m - o[0]) / h));
          const b0 = Math.max(j0, Math.floor((s.min[1] - m - o[1]) / h)), b1 = Math.min(j1, Math.ceil((s.max[1] + m - o[1]) / h));
          const c0 = Math.max(k0, Math.floor((s.min[2] - m - o[2]) / h)), c1 = Math.min(k1, Math.ceil((s.max[2] + m - o[2]) / h));
          for (let c = c0; c <= c1; c++) for (let b = b0; b <= b1; b++) { let t = ((c - k0) * sy + (b - j0)) * sx + (a0 - i0);
            for (let a = a0; a <= a1; a++, t++) { const e = s.f(o[0] + a * h, o[1] + b * h, o[2] + c * h); if (e < T[t]) T[t] = e; } }
        }
        let t = 0;
        for (let c = k0; c <= k1; c++) for (let b = j0; b <= j1; b++) { let idx = (c * ny + b) * nx + i0; for (let a = i0; a <= i1; a++, idx++, t++) if (T[t] < 1e8) D[idx] = smin(D[idx], T[t], p.k); }
      } else apply(p, p.f, p.min, p.max, p.k, p.op);
    }
    return { D, o, h, nx, ny, nz, FAR };
  }

  /**
   * Mesh into geo. o: { h, attr(pen, p, n, ao), aoDist, smooth, displace(p,n)->d, skin: {soft, map} }
   */
  mesh(geo, o = {}) {
    const h = o.h || 0.02;
    const G = o.grid || this.voxelize(h, o.bounds);
    const { V, I } = surfaceNets(G);
    const nv = V.length / 3;
    // relax
    const iters = o.relax ?? 2;
    if (iters) relax(V, I, iters, 0.5);
    const N = vertexNormals(V, I);
    // gradient normals from grid blended for smoothness
    const samp = (x, y, z) => sampleGrid(G, x, y, z);
    const aoD = o.aoDist || h * 8;
    const base = geo.n;
    const skinPrims = o.skin ? this.prims.filter((p) => p.op === 'add' && p.bone >= 0) : null;
    const soft = o.skin?.soft || h * 3;
    for (let i = 0; i < nv; i++) {
      let p = [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
      let occ = 0, wsum = 0;
      for (let s = 1; s <= 4; s++) {
        const d = (aoD * s) / 4, w = 1 / s;
        const g = samp(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d);
        const expect = Math.min(d, G.FAR * 0.9);
        occ += sat((expect - g) / expect) * w; wsum += w;
      }
      const ao = clamp(1 - (occ / wsum) * (o.aoK ?? 1.3), 0.15, 1);
      if (o.displace) { const d = o.displace(p, n); p = mad(p, n, d); }
      geo.pen.e[0] = ao;
      if (o.attr) o.attr(geo.pen, p, n, ao);
      const uv = o.uv ? o.uv(p, n) : [p[2], p[1]];
      const vi = geo.vert(p, n, uv[0], uv[1]);
      if (skinPrims) {
        let best = 1e9; const ds = [];
        for (const s of skinPrims) {
          const m = soft * 5;
          if (p[0] < s.min[0] - m || p[0] > s.max[0] + m || p[1] < s.min[1] - m || p[1] > s.max[1] + m || p[2] < s.min[2] - m || p[2] > s.max[2] + m) continue;
          const d = s.f(p[0], p[1], p[2]); ds.push(s, d); if (d < best) best = d;
        }
        const acc = new Map();
        for (let j = 0; j < ds.length; j += 2) { const w = Math.exp(-(ds[j + 1] - best) / soft) * ds[j].w; if (w > 0.02) acc.set(ds[j].bone, Math.max(acc.get(ds[j].bone) || 0, w)); }
        if (acc.size) geo.setWeights(vi, acc);
      }
    }
    const i0 = geo.idx.length;
    for (let i = 0; i < I.length; i++) geo.idx.push(base + I[i]);
    if (o.displace) geo.smoothNormals(base, i0);
    return { base, count: nv, i0, grid: G };
  }
}

export function sampleGrid(G, x, y, z) {
  const fx = (x - G.o[0]) / G.h, fy = (y - G.o[1]) / G.h, fz = (z - G.o[2]) / G.h;
  if (fx < 0 || fy < 0 || fz < 0 || fx >= G.nx - 1 || fy >= G.ny - 1 || fz >= G.nz - 1) return G.FAR;
  const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, D = G.D, sx = G.nx, sy = G.nx * G.ny;
  const a = (k * G.ny + j) * sx + i;
  const c00 = D[a] + (D[a + 1] - D[a]) * u, c10 = D[a + sx] + (D[a + sx + 1] - D[a + sx]) * u;
  const c01 = D[a + sy] + (D[a + sy + 1] - D[a + sy]) * u, c11 = D[a + sy + sx] + (D[a + sy + sx + 1] - D[a + sy + sx]) * u;
  const c0 = c00 + (c10 - c00) * v, c1 = c01 + (c11 - c01) * v;
  return c0 + (c1 - c0) * w;
}

const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
export function surfaceNets(G) {
  const { D, o, h, nx, ny, nz } = G, sxy = nx * ny;
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const V = [], I = [];
  const off = [0, 1, nx, nx + 1, sxy, sxy + 1, sxy + nx, sxy + nx + 1];
  const val = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) {
    let idx = (k * ny + j) * nx;
    for (let i = 0; i < nx - 1; i++, idx++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { val[c] = D[idx + off[c]]; if (val[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let ax = 0, ay = 0, az = 0, n = 0;
      for (let e = 0; e < 12; e++) {
        const a = EDGES[e][0], b = EDGES[e][1];
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const t = val[a] / (val[a] - val[b]);
        ax += (a & 1) + ((b & 1) - (a & 1)) * t; ay += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; az += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
      }
      const vi = (cell[idx] = V.length / 3);
      V.push(o[0] + (i + ax / n) * h, o[1] + (j + ay / n) * h, o[2] + (k + az / n) * h);
      const in0 = mask & 1;
      const quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (in0) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
      if (j > 0 && k > 0 && in0 !== ((mask >> 1) & 1)) quad(vi, cell[idx - nx], cell[idx - nx - sxy], cell[idx - sxy]);
      if (i > 0 && k > 0 && in0 !== ((mask >> 2) & 1)) quad(vi, cell[idx - sxy], cell[idx - sxy - 1], cell[idx - 1]);
      if (i > 0 && j > 0 && in0 !== ((mask >> 4) & 1)) quad(vi, cell[idx - 1], cell[idx - 1 - nx], cell[idx - nx]);
    }
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}

export function vertexNormals(V, I) {
  const N = new Float32Array(V.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

function relax(V, I, iters, amt) {
  const n = V.length / 3, acc = new Float32Array(V.length), cnt = new Float32Array(n);
  for (let it = 0; it < iters * 2; it++) {
    acc.fill(0); cnt.fill(0);
    for (let i = 0; i < I.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = I[i + e], b = I[i + ((e + 1) % 3)];
      acc[a * 3] += V[b * 3]; acc[a * 3 + 1] += V[b * 3 + 1]; acc[a * 3 + 2] += V[b * 3 + 2]; cnt[a]++;
    }
    const f = it % 2 ? -amt * 1.04 : amt; // taubin
    for (let i = 0; i < n; i++) if (cnt[i]) for (let c = 0; c < 3; c++) V[i * 3 + c] += (acc[i * 3 + c] / cnt[i] - V[i * 3 + c]) * f;
  }
}

/** March from `from` along dir to find the surface of a sculpt. */
export function project(S, from, dir, maxD = 5) {
  const d = norm(dir); let t = 0;
  for (let i = 0; i < 200 && t < maxD; i++) {
    const p = mad(from, d, t), e = S.eval(p[0], p[1], p[2]);
    if (Math.abs(e) < 1e-4) return p;
    t += Math.max(Math.abs(e) * 0.8, 0.0005) * (e < 0 && i === 0 ? 1 : 1);
  }
  return mad(from, d, t);
}

/** Fast exact-ish evaluator without bounds early-out artefacts. */
export function fieldOf(S) {
  const P = S.prims.map((p) => ({ f: p.f, k: p.k, op: p.op === 'add' ? 0 : p.op === 'sub' ? 1 : 2, min: p.min.map((v) => v - p.k - 0.001), max: p.max.map((v) => v + p.k + 0.001) }));
  return (x, y, z) => {
    let d = 1e3;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const ox = Math.max(p.min[0] - x, x - p.max[0], 0), oy = Math.max(p.min[1] - y, y - p.max[1], 0), oz = Math.max(p.min[2] - z, z - p.max[2], 0);
      if (ox > 0 || oy > 0 || oz > 0) { if (p.op === 0) { const e = Math.sqrt(ox * ox + oy * oy + oz * oz) + p.k; if (e < d) d = e; } continue; }
      const e = p.f(x, y, z);
      d = p.op === 0 ? smin(d, e, p.k) : p.op === 1 ? smax(d, -e, p.k) : smax(d, e, p.k);
    }
    return d;
  };
}

/** Distance from an interior point c along dir to the (outermost within maxR) surface exit. */
export function exitDist(f, c, dir, maxR, steps = 24) {
  // march inward from outside to find the first entry
  let t = maxR, prev = maxR;
  const at = (t) => f(c[0] + dir[0] * t, c[1] + dir[1] * t, c[2] + dir[2] * t);
  let d = at(t);
  if (d < 0) return maxR;
  const minStep = maxR / 200;
  for (let i = 0; i < 400 && t > 0; i++) {
    prev = t; t -= Math.max(d * 0.9, minStep);
    if (t < 0) t = 0;
    d = at(t);
    if (d < 0) {
      let a = t, b = prev;
      for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (at(m) < 0) a = m; else b = m; }
      return (a + b) / 2;
    }
  }
  return 0;
}
/** March outward from inside to the first exit. */
export function exitOut(f, c, dir, maxR) {
  const at = (t) => f(c[0] + dir[0] * t, c[1] + dir[1] * t, c[2] + dir[2] * t);
  let t = 0, d = at(0), prev = 0;
  if (d > 0) return 0;
  const minStep = maxR / 150;
  for (let i = 0; i < 300 && t < maxR; i++) {
    prev = t; t += Math.max(-d * 0.9, minStep); d = at(t);
    if (d > 0) { let a = prev, b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (at(m) < 0) a = m; else b = m; } return (a + b) / 2; }
  }
  return maxR;
}

/**
 * Wrap a star-shaped SDF around a spine, producing a seamless loft-like sampler {frame, point, normal}.
 * spine: [[x,y,z],...]; o: { nt, na, maxR, side, capA, capB (fraction of t used to close each end), tmap }
 */
export function wrapField(f, spine, o = {}) {
  const nt = o.nt || 48, na = o.na || 48, maxR = o.maxR || 1;
  const capA = o.capA ?? 0.08, capB = o.capB ?? 0.08;
  const side0 = o.side || [1, 0, 0];
  const frames = [];
  let length = 0;
  for (let j = 0; j <= nt; j++) {
    const t = j / nt, s = clamp((t - capA) / (1 - capA - capB), 0, 1);
    const c = spline(spine, s), T = norm(sub(spline(spine, Math.min(1, s + 0.01)), spline(spine, Math.max(0, s - 0.01))));
    const Sx = ortho(side0, T), U = cross(T, Sx);
    let tilt = 0;
    if (t < capA) tilt = -(1 - t / capA) * Math.PI / 2; else if (t > 1 - capB) tilt = ((t - (1 - capB)) / capB) * Math.PI / 2;
    if (j) length += dist(c, frames[j - 1].c);
    frames.push({ c, T, S: Sx, U, tilt, k: [c[0], c[1], c[2], 0, 0] });
  }
  const rad = new Float32Array((nt + 1) * na);
  const dirOf = (F, th) => { const ct = Math.cos(F.tilt), st = Math.sin(F.tilt), a = Math.cos(th) * ct, b = Math.sin(th) * ct; return [F.S[0] * a + F.U[0] * b + F.T[0] * st, F.S[1] * a + F.U[1] * b + F.T[1] * st, F.S[2] * a + F.U[2] * b + F.T[2] * st]; };
  const cast = o.inward ? exitDist : exitOut;
  for (let j = 0; j <= nt; j++) {
    const F = frames[j], mr = typeof maxR === 'function' ? maxR(j / nt) : maxR;
    for (let i = 0; i < na; i++) rad[j * na + i] = cast(f, F.c, dirOf(F, (i / na) * Math.PI * 2), mr);
    F.k[3] = rad[j * na]; F.k[4] = rad[j * na + (na >> 2)];
  }
  for (let it = 0; it < (o.smooth || 0); it++) {
    const cp = rad.slice();
    for (let j = 1; j < nt; j++) for (let i = 0; i < na; i++) {
      const q = j * na + i; rad[q] = cp[q] * 0.5 + 0.125 * (cp[q - na] + cp[q + na] + cp[j * na + ((i + 1) % na)] + cp[j * na + ((i + na - 1) % na)]);
    }
  }
  const R_ = (j, i) => rad[clamp(j, 0, nt) * na + (((i % na) + na) % na)];
  const frame = (t) => {
    const x = clamp(t, 0, 1) * nt, j = Math.min(nt - 1, Math.floor(x)), u = x - j, A = frames[j], B = frames[j + 1];
    const L3 = (a, b) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    return { c: L3(A.c, B.c), T: norm(L3(A.T, B.T)), S: norm(L3(A.S, B.S)), U: norm(L3(A.U, B.U)), tilt: lerp(A.tilt, B.tilt, u), k: A.k };
  };
  const radius = (t, th) => {
    const x = clamp(t, 0, 1) * nt, j = Math.min(nt - 1, Math.floor(x)), u = x - j;
    const y = (th / (Math.PI * 2)) * na, i = Math.floor(y), v = y - i;
    return lerp(lerp(R_(j, i), R_(j, i + 1), v), lerp(R_(j + 1, i), R_(j + 1, i + 1), v), u);
  };
  const point = (t, th, sc = 1) => { const F = frame(t); return mad(F.c, dirOf(F, th), radius(t, th) * sc); };
  const normal = (t, th) => {
    const e = 0.5 / nt, a = point(t, th + 0.06), b = point(t, th - 0.06), c = point(Math.min(1, t + e), th), d = point(Math.max(0, t - e), th);
    let n = norm(cross(sub(a, b), sub(c, d)));
    const F = frame(t); if (dot(n, dirOf(F, th)) < 0) n = mul(n, -1);
    return n;
  };
  let circ = 0; for (const F of frames) circ = Math.max(circ, Math.PI * (F.k[3] + F.k[4]));
  return { frame, point, normal, radius, length, circ, frames, dirOf };
}
