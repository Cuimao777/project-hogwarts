// A sculpture piece: one or more SDF layers plus parametric parts, baked to three LODs.
import { Sculpt, sample, weather } from './sdf.js';
import { Build } from './build.js';
import { surfaceNets, Simplifier, normals, relax, curvature, dropIslands, weld } from './mesh.js';
import { clamp, sat, noise } from './util.js';

const focusW = (focus) => (x, y, z) => { let w = 1; for (const [c, r, k] of focus) { const d = Math.hypot(x - c[0], y - c[1], z - c[2]) / r; if (d < 1.5) w = Math.max(w, 1 + (k - 1) * sat((1.5 - d) / 0.7)); } return w; };

Sculpt.prototype.mesh = function (fn, maxLod = 2) { (this.parts ||= []).push({ fn, F: this.F, maxLod }); return this; };

const RATIO = [1, 0.2, 0.05];
function blendN(R, w) {
  const N = normals(R.P, R.I);
  if (w && R.N) for (let i = 0; i < N.length; i += 3) {
    const x = R.N[i], y = R.N[i + 1], z = R.N[i + 2], d = Math.hypot(x, y, z) || 1;
    if (w < 1 && (x * N[i] + y * N[i + 1] + z * N[i + 2]) / d < 0.3) continue;
    const a = N[i] + (x / d - N[i]) * w, b = N[i + 1] + (y / d - N[i + 1]) * w, c = N[i + 2] + (z / d - N[i + 2]) * w, e = Math.hypot(a, b, c) || 1;
    N[i] = a / e; N[i + 1] = b / e; N[i + 2] = c / e;
  }
  return N;
}
/** Weld coincident vertices whose normals agree. */
function weldSmooth(b) {
  const { P, N, I, A } = b, nv = P.length / 3, map = new Map(), re = new Int32Array(nv), nP = [], nN = [], nA = [];
  for (let i = 0; i < nv; i++) {
    const k = i * 3, key = (Math.round(P[k] * 4000) * 73856093) ^ (Math.round(P[k + 1] * 4000) * 19349663) ^ (Math.round(P[k + 2] * 4000) * 83492791);
    let L = map.get(key), m = -1;
    if (L) for (const j of L) { const q = j * 3; if (Math.abs(nP[q] - P[k]) + Math.abs(nP[q + 1] - P[k + 1]) + Math.abs(nP[q + 2] - P[k + 2]) < 1e-3 && nN[q] * N[k] + nN[q + 1] * N[k + 1] + nN[q + 2] * N[k + 2] > 0.8) { m = j; break; } }
    else map.set(key, (L = []));
    if (m < 0) { m = nP.length / 3; L.push(m); nP.push(P[k], P[k + 1], P[k + 2]); nN.push(N[k], N[k + 1], N[k + 2]); nA.push(A[i * 4], A[i * 4 + 1], A[i * 4 + 2], A[i * 4 + 3]); }
    re[i] = m;
  }
  const nI = [];
  for (let t = 0; t < I.length; t += 3) { const a = re[I[t]], c = re[I[t + 1]], d = re[I[t + 2]]; if (a !== c && c !== d && a !== d) nI.push(a, c, d); }
  return { P: Float32Array.from(nP), N: Float32Array.from(nN), I: Uint32Array.from(nI), A: Float32Array.from(nA) };
}

export class Piece {
  /** o: {ao, wall, ground, grime, wear, seed, budget:[t0,t1,t2], shade(x,y,z,nx,ny,nz), post(mesh,lod)} */
  constructor(o = {}) { this.o = o; this.layers = []; this.parts = []; this.paints = []; this.solids = []; }
  /** Dense parametric part, welded and simplified to o.tris (or o.lods). */
  solid(o, fn) { const b = new Build(0); fn(b); this.solids.push({ o, b }); return this; }
  _solid(S) {
    if (S.lods) return S.lods;
    const b = S.b; S.b = null;
    const M = weld(b.P, b.I, b.A, S.o.eps || 2e-4, b.N);
    const fw = S.o.focus ? focusW(S.o.focus) : null, aw = S.o.aw ?? 2;
    const sm = new Simplifier(M, (x, y, z, i) => (fw ? fw(x, y, z) : 1) * (1 + aw * (1 - M.A[i * 4])));
    let t = S.o.lods || RATIO.map((r) => Math.max(16, Math.round(S.o.tris * r)));
    if (this._cut) t = t.map((n, l) => Math.max(16, Math.round(n - Math.min(n * 0.35, this._cut[l] / this.solids.length))));
    S.lods = t.map((n, l) => { const R = M.I.length / 3 <= n ? M : sm.reduce(n); return { ...R, N: blendN(R, [0.75, 0.5, 0][l]) }; });
    return S.lods;
  }
  /** New SDF layer. o: {h (cell), tris, k, weight, rough, skip, focus:[[c,r,w]]} */
  layer(o = {}) { const s = new Sculpt(o.k ?? 0.03); s.opt = o; s.parts = []; this.layers.push(s); return s; }
  mesh(fn, maxLod = 2) { this.parts.push({ fn, F: null, maxLod }); return this; }

  _layer(s) {
    if (s.baked) return s.baked;
    const o = s.opt, G = s.voxelize(o.h || 0.02, { bounds: o.bounds });
    const hm = Array.isArray(o.h) ? Math.min(...o.h) : o.h || 0.02;
    if (o.rough !== 0) weather(G, (o.rough ?? 0.35) * hm, (o.freq ?? 0.12) / hm, (this.o.seed || 0) + this.layers.indexOf(s) * 5.3);
    let M = surfaceNets(G, o.skip);
    M = dropIslands(M, o.island ?? 24);
    if (o.relax ?? 1) relax(M.P, M.I, o.relax ?? 1, 0.35);
    let weight = o.weight;
    if (o.focus) weight = focusW(o.focus);
    s.baked = { G, M, S: null, weight, lods: [], hm };
    return s.baked;
  }
  _layerLod(s, lod) {
    const B = this._layer(s), o = s.opt;
    if (B.lods[lod]) return B.lods[lod];
    const want = (q) => (Array.isArray(q.lods) ? q.lods[lod] : (q.tris || 4000) * RATIO[lod]);
    let target = want(o);
    const cap = this.o.budget && this.o.budget[lod];
    if (cap) { // layers share whatever the parametric parts leave, but never less than 60% of their request
      const total = this.layers.reduce((a, l) => a + want(l.opt), 0), free = cap - this._parts(lod).nt;
      if (free < total) target *= Math.max(0.6, free / total);
    }
    target = Math.max(o.minTris ?? 24, Math.round(target));
    let M;
    if (B.M.I.length / 3 <= target) M = B.M;
    else { B.S ||= new Simplifier(B.M, B.weight); M = B.S.reduce(target); }
    return (B.lods[lod] = M);
  }

  _occ() {
    if (this.occ) return this.occ;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    const grow = (x, y, z) => { if (x < mn[0]) mn[0] = x; if (y < mn[1]) mn[1] = y; if (z < mn[2]) mn[2] = z; if (x > mx[0]) mx[0] = x; if (y > mx[1]) mx[1] = y; if (z > mx[2]) mx[2] = z; };
    for (const s of this.layers) { const P = this._layer(s).M.P; for (let i = 0; i < P.length; i += 9) grow(P[i], P[i + 1], P[i + 2]); }
    const b0 = this._parts(0);
    for (let i = 0; i < b0.P.length; i += 3) grow(b0.P[i], b0.P[i + 1], b0.P[i + 2]);
    const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
    const h = ext / (this.o.occRes || 28), pad = 4;
    const o = mn.map((v) => v - pad * h), n = [0, 1, 2].map((i) => Math.ceil((mx[i] - mn[i]) / h) + pad * 2 + 1);
    const [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz);
    for (const s of this.layers) {
      const G = s.baked.G;
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const d = sample(G, o[0] + i * h, o[1] + j * h, o[2] + k * h);
        const v = sat(0.5 - d / h); const q = (k * ny + j) * nx + i; if (v > D[q]) D[q] = v;
      }
    }
    // splat parametric surfaces
    const P = b0.P, I = b0.I;
    const put = (x, y, z, w) => { const i = Math.round((x - o[0]) / h), j = Math.round((y - o[1]) / h), k = Math.round((z - o[2]) / h); const q = (k * ny + j) * nx + i; D[q] = Math.min(1, D[q] + w); };
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / (h * h);
      const m = clamp(Math.ceil(Math.sqrt(ar) * 1.5), 1, 6), w = (ar * 0.8) / (m * m);
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { let s1 = (i + 0.5) / m, s2 = (j + 0.5) / m; if (s1 + s2 > 1) { s1 = 1 - s1; s2 = 1 - s2; } put(P[a] + ux * s1 + vx * s2, P[a + 1] + uy * s1 + vy * s2, P[a + 2] + uz * s1 + vz * s2, w); }
    }
    if (this.o.wall !== undefined) for (let k = 0; k < nz; k++) if (o[2] + k * h < this.o.wall) D.fill(1, k * nx * ny, (k + 1) * nx * ny);
    if (this.o.ground !== undefined) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) if (o[1] + j * h < this.o.ground) D.fill(1, (k * ny + j) * nx, (k * ny + j + 1) * nx);
    // blur
    const T = new Float32Array(D.length), st = [1, nx, nx * ny];
    for (let pass = 0; pass < 2; pass++) for (let ax = 0; ax < 3; ax++) {
      const s = st[ax]; T.set(D);
      for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) { let q = (k * ny + j) * nx + 1; for (let i = 1; i < nx - 1; i++, q++) D[q] = (T[q - s] + 2 * T[q] + T[q + s]) * 0.25; }
    }
    this.occ = { D, o, h: [h, h, h], nx, ny, nz, band: 0, ext, mn, mx };
    return this.occ;
  }
  _parts(lod) {
    this._pb ||= [];
    if (this._pb[lod]) return this._pb[lod];
    const b = new Build(lod), F0 = b.F;
    const all = [...this.parts]; for (const s of this.layers) all.push(...s.parts);
    for (const p of all) { if (lod > p.maxLod) continue; b.F = p.F || F0; b.stack.length = 0; b.ao = 1; b.grime = b.wear = b.damp = 0; p.fn(b, lod); }
    if (lod === 0 && this.o.budget && !this.layers.length && this.solids.length && !this._cut) {
      // absorb overshoot in the simplified solids so the parametric parts stay intact
      this._cut = [0, 0, 0];
      for (const l of [0, 1]) {
        let nt = b.nt;
        if (l) { const q = new Build(l); for (const p of all) { if (l > p.maxLod) continue; q.F = p.F || F0; p.fn(q, l); } nt = q.nt; }
        const want = this.solids.reduce((a, S) => a + (S.o.lods ? S.o.lods[l] : Math.round(S.o.tris * RATIO[l])), 0);
        this._cut[l] = Math.max(0, nt + want - this.o.budget[l]);
      }
    }
    for (const S of this.solids) { const M = this._solid(S)[lod]; b.raw(M.P, M.N, M.I, M.A); }
    return (this._pb[lod] = b);
  }

  /** Bake all LODs in order and free working memory. */
  bakeAll() { const r = [0, 1, 2].map((l) => this.bake(l)); this.release(); return r; }
  /** Parametric parts trimmed to fit the piece budget. */
  _fitted(lod, used) {
    const b = this._parts(lod), cap = this.o.budget && this.o.budget[lod];
    if (!cap || used + b.nt <= cap) return b;
    const target = Math.max(Math.round(cap * 0.3), cap - used);
    // weld only across smooth seams at lod 0 so hard edges survive; fully weld for distant lods
    const M = lod === 0 ? weldSmooth(b) : weld(b.P, b.I, b.A, this._occ().ext * 2e-4, b.N);
    if (M.I.length / 3 <= target) return { ...M, N: blendN(M, 1), nv: M.P.length / 3 };
    const R = new Simplifier(M, (x, y, z, i) => 1 + 1.5 * (1 - M.A[i * 4])).reduce(target);
    return { ...R, N: blendN(R, lod === 0 ? 0.85 : lod === 1 ? 0.6 : 0.3), nv: R.P.length / 3 };
  }

  /** Bake one LOD -> {P,N,I,A}. */
  bake(lod) {
    const O = this._occ(), oh = O.h[0], o = this.o;
    const out = new Build(lod);
    const aoK = o.ao ?? 1, grK = o.grime ?? 0.5, wrK = o.wear ?? 0.6;
    const paints = [...this.paints]; for (const s of this.layers) paints.push(...s.paints);
    const grids = this.layers.map((s) => this._layer(s));
    const seed = o.seed || 0, nf = 6 / O.ext;
    const shade = (x, y, z, nx, ny, nz, cav, own, A, q) => {
      // large-scale occlusion from the blurred occupancy
      const d1 = sample(O, x + nx * oh * 1.5, y + ny * oh * 1.5, z + nz * oh * 1.5);
      const d2 = sample(O, x + nx * oh * 3.5, y + ny * oh * 3.5 + oh * 0.8, z + nz * oh * 3.5);
      const d3 = sample(O, x + nx * oh * 2, y + ny * oh * 2 + oh * 3, z + nz * oh * 2);
      let occ = sat((d1 - 0.16) * 2.2) * 0.5 + sat((d2 - 0.06) * 2.4) * 0.35 + sat((d3 - 0.1) * 1.8) * 0.25;
      // fine cavity from other layers
      for (const g of grids) {
        const r = g.hm * (own === g ? 2.5 : 2);
        const e1 = sample(g.G, x + nx * r, y + ny * r, z + nz * r);
        const lim = Math.min(r, g.G.band);
        if (e1 < lim) cav = Math.max(cav, sat((lim - e1) / lim) * 1.1);
        const r2 = Math.min(g.hm * 5, g.G.band);
        if (r2 > r) { const e2 = sample(g.G, x + nx * r2, y + ny * r2, z + nz * r2); cav = Math.max(cav, sat((r2 - e2) / r2)); }
      }
      let ao = (1 - sat(occ * aoK) * 0.75) * (1 - sat(cav) * 0.6 * aoK) * A[q];
      const nz1 = noise(x * nf + seed, y * nf * 0.5, z * nf);
      let grime = A[q + 1] + grK * sat(cav * 0.9 + occ * 0.8 - 0.1 + nz1 * 0.3) + grK * 0.4 * sat(-ny);
      let wear = A[q + 2] * wrK * 1.6 + wrK * 0.25 * sat(ny) * (1 - sat(occ));
      let damp = A[q + 3];
      for (const p of paints) {
        const d = Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) / p.r; if (d >= 1) continue;
        const w = sat((1 - d) * 2);
        ao *= 1 + (p.ao - 1) * w; grime += p.grime * w; damp += p.damp * w; wear += p.wear * w;
      }
      if (o.shade) { const r = o.shade(x, y, z, nx, ny, nz); if (r) { ao *= r[0] ?? 1; grime += r[1] || 0; wear += r[2] || 0; damp += r[3] || 0; } }
      A[q] = clamp(ao, 0.12, 1); A[q + 1] = sat(grime); A[q + 2] = sat(wear); A[q + 3] = sat(damp);
    };
    for (const s of this.layers) {
      const B = s.baked, M = this._layerLod(s, lod), P = M.P, I = M.I, nv = P.length / 3;
      const N = normals(P, I);
      // blend in SDF gradient normals for smoother shading
      if (lod < 2) {
        const e = B.hm * (lod ? 1.5 : 0.8), G = B.G, bl = lod ? 0.5 : 0.6;
        for (let i = 0; i < nv; i++) {
          const k = i * 3, x = P[k], y = P[k + 1], z = P[k + 2];
          let gx = sample(G, x + e, y, z) - sample(G, x - e, y, z), gy = sample(G, x, y + e, z) - sample(G, x, y - e, z), gz = sample(G, x, y, z + e) - sample(G, x, y, z - e);
          const l = Math.hypot(gx, gy, gz); if (l < 1e-9) continue; gx /= l; gy /= l; gz /= l;
          if (gx * N[k] + gy * N[k + 1] + gz * N[k + 2] < 0.5) continue;
          const a = N[k] + (gx - N[k]) * bl, b = N[k + 1] + (gy - N[k + 1]) * bl, c = N[k + 2] + (gz - N[k + 2]) * bl, m = Math.hypot(a, b, c) || 1;
          N[k] = a / m; N[k + 1] = b / m; N[k + 2] = c / m;
        }
      }
      const C = curvature(P, N, I, lod ? 0 : 1), A = new Float32Array(nv * 4);
      for (let i = 0; i < nv; i++) {
        const k = i * 3, c = C[i];
        A[i * 4] = 1; A[i * 4 + 2] = sat((c - 0.25) * 1.6);
        shade(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], sat(-c * 2.2 - 0.05), B, A, i * 4);
      }
      out.raw(P, N, I, A);
    }
    const b = this._fitted(lod, out.nt), A = Float32Array.from(b.A);
    for (let i = 0; i < b.nv; i++) { const k = i * 3; shade(b.P[k], b.P[k + 1], b.P[k + 2], b.N[k], b.N[k + 1], b.N[k + 2], 0, null, A, i * 4); }
    out.raw(b.P, b.N, b.I, A);
    const R = { P: Float32Array.from(out.P), N: Float32Array.from(out.N), I: Uint32Array.from(out.I), A: Float32Array.from(out.A) };
    if (o.post) o.post(R, lod);
    return R;
  }
  release() { for (const s of this.layers) { s.baked = null; } for (const s of this.solids) s.lods = null; this.occ = null; this._pb = null; }
}
