// Shared helpers for the underground harbour: noise, rock fields, mesh emission, materials and lights.
import { TAU, clamp, lerp, sat, sstep, hash, matId, pack4, TINT_SCALE, Geo } from '../../core/geo.js';
import { rng } from '../../../../engine/math.js';

export { TAU, clamp, lerp, sat, sstep, hash, rng };

// ------------------------------------------------------------------ noise
const PERM = new Uint8Array(512), VAL = new Float32Array(256);
{
  const R = rng(9137);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  for (let i = 0; i < 256; i++) VAL[i] = R() * 2 - 1;
}
const GR = new Float32Array(16 * 3);
[[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [-1, 1, 0], [0, -1, 1], [0, -1, -1]].forEach((g, i) => GR.set(g, i * 3));
const gd = (h, x, y, z) => { const o = (h & 15) * 3; return GR[o] * x + GR[o + 1] * y + GR[o + 2] * z; };

/** 3D gradient noise, roughly -1..1. */
export function n3(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  x -= fx; y -= fy; z -= fz;
  const X = fx & 255, Y = fy & 255, Z = fz & 255;
  const u = x * x * (3 - 2 * x), v = y * y * (3 - 2 * y), w = z * z * (3 - 2 * z);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  const a = gd(PERM[AA], x, y, z), b = gd(PERM[BA], x - 1, y, z), c = gd(PERM[AB], x, y - 1, z), d = gd(PERM[BB], x - 1, y - 1, z);
  const e = gd(PERM[AA + 1], x, y, z - 1), f = gd(PERM[BA + 1], x - 1, y, z - 1), g = gd(PERM[AB + 1], x, y - 1, z - 1), h = gd(PERM[BB + 1], x - 1, y - 1, z - 1);
  const l0 = a + (b - a) * u, l1 = c + (d - c) * u, l2 = e + (f - e) * u, l3 = g + (h - g) * u;
  const m0 = l0 + (l1 - l0) * v, m1 = l2 + (l3 - l2) * v;
  return (m0 + (m1 - m0) * w) * 1.3;
}
export const n2 = (x, y, s = 0) => n3(x, y, s * 7.31 + 0.37);
export function fbm3(x, y, z, o = 3) {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < o; i++) { s += a * n3(x + i * 17.1, y + i * 9.7, z - i * 5.3); t += a; a *= 0.5; x *= 2.03; y *= 2.03; z *= 2.03; }
  return s / t;
}
export const fbm2 = (x, y, o = 3, s = 0) => fbm3(x, y, s * 7.31 + 0.37, o);
export function ridge3(x, y, z, o = 3) {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < o; i++) { const r = 1 - Math.min(1, Math.abs(n3(x + i * 11.3, y - i * 3.1, z + i * 7.7)) * 1.4); s += a * r * r; t += a; a *= 0.5; x *= 2.1; y *= 2.1; z *= 2.1; }
  return s / t;
}
export function ih(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const smax = (a, b, k) => { const h = sat(0.5 + (0.5 * (a - b)) / k); return lerp(b, a, h) + k * h * (1 - h); };
export const smin = (a, b, k) => -smax(-a, -b, k);

/**
 * Jointed, bedded rock relief in metres (positive = proud). S = block size.
 * `out` receives cavity 0..1 in out[0] and a per-block random in out[1].
 */
export const RK = [0, 0];
export function strata(x, y, z, S, seed = 0, dip = 0.12, fine = true) {
  const u = x * 0.906 + z * 0.423, v = -x * 0.423 + z * 0.906;
  const w = y + u * dip - v * dip * 0.6 + n3(x / (S * 9), 3.3, z / (S * 9)) * S * 0.9;
  const tw = w / (S * 1.25), ww = tw + 0.3 * Math.sin(tw * 1.31 + seed) + 0.2 * Math.sin(tw * 0.57 + seed * 2.1);
  const bed = Math.floor(ww), bf = ww - bed;
  const br = ih(bed, seed, 1), br2 = ih(bed, seed, 2);
  const prof = br2 < 0.45 ? bf - 0.5 : br2 < 0.75 ? 0.5 - bf : Math.sin(bf * 3.1416) * 0.5 - 0.25;
  let d = ((br - 0.5) * 0.8 + prof * 0.7) * S * 0.55;
  const grp = br > 0.55 ? bed : Math.floor(bed / 2) * 2 + 1000;
  const sh = ih(grp, seed, 3) * 9;
  const tu = (u + w * 0.15) / (S * 1.5) + sh, wu = tu + 0.3 * Math.sin(tu * 1.17 + seed);
  const tv = (v - w * 0.1) / (S * 1.7) + sh * 1.7, wv = tv + 0.3 * Math.sin(tv * 1.41 + seed);
  const ja = Math.floor(wu), fa = wu - ja, jb = Math.floor(wv), fb = wv - jb;
  const r1 = ih(ja, grp, jb + seed), r2 = ih(ja, grp, jb + seed + 77), r3 = ih(ja + 31, grp, jb);
  d += ((r1 - 0.5) * 0.7 + ((fa - 0.5) * (r2 - 0.5) + (fb - 0.5) * (r3 - 0.5)) * 1.1 + (bf - 0.5) * (r3 - r2) * 0.5) * S * 0.8;
  const ej = Math.min(fa, 1 - fa, fb, 1 - fb) * 1.4, eb = Math.min(bf, 1 - bf);
  const cav = Math.max(1 - sstep(0, 0.14, ej), (1 - sstep(0, 0.12, eb)) * 0.8);
  d -= cav * S * 0.16;
  if (fine) d += n3(x / (S * 0.7) + 5, y / (S * 0.45), z / (S * 0.7)) * S * 0.12;
  RK[0] = cav; RK[1] = r1;
  return d;
}

// ------------------------------------------------------------------ grid surfaces
/**
 * A sampled surface. P: Float32Array of (nu+1)*(nv+1) xyz. A: optional per-vertex [ao, tint, damp, warm].
 */
export class Surf {
  constructor(nu, nv, wrap = false) {
    this.nu = nu; this.nv = nv; this.wrap = wrap; this.W = nu + 1;
    this.P = new Float32Array(this.W * (nv + 1) * 3);
    this.A = new Float32Array(this.W * (nv + 1) * 4);
    for (let i = 0; i < this.W * (nv + 1); i++) { this.A[i * 4] = 1; this.A[i * 4 + 1] = 1; }
    this.skip = null; // Uint8Array per cell
  }
  set(i, j, x, y, z) { const k = (j * this.W + i) * 3; this.P[k] = x; this.P[k + 1] = y; this.P[k + 2] = z; return j * this.W + i; }
  attr(k, ao, tint = 1, damp = 0, warm = 0) { const A = this.A; A[k * 4] = ao; A[k * 4 + 1] = tint; A[k * 4 + 2] = damp; A[k * 4 + 3] = warm; }
  get(i, j) { const k = (j * this.W + i) * 3; return [this.P[k], this.P[k + 1], this.P[k + 2]]; }
  cut(fn) {
    this.skip ||= new Uint8Array(this.nu * this.nv);
    const P = this.P, W = this.W;
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const a = (j * W + i) * 3, b = a + (W + 1) * 3;
      if (fn((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2, i, j)) this.skip[j * this.nu + i] = 1;
    }
    return this;
  }
  /** Darken concave vertices using neighbour offsets. sg: +1 if front = cross(du,dv). */
  cavity(sg = 1, k = 1, lo = 0.35) {
    const { P, A, W, nu, nv } = this, N = this.normals(sg);
    for (let j = 1; j < nv; j++) for (let i = this.wrap ? 0 : 1; i <= (this.wrap ? nu : nu - 1); i++) {
      const c = j * W + i, il = i ? c - 1 : c + nu - 1, ir = i < nu ? c + 1 : c - nu + 1;
      let s = 0, L = 0;
      for (const q of [il, ir, c - W, c + W]) { const dx = P[q * 3] - P[c * 3], dy = P[q * 3 + 1] - P[c * 3 + 1], dz = P[q * 3 + 2] - P[c * 3 + 2]; s += dx * N[c * 3] + dy * N[c * 3 + 1] + dz * N[c * 3 + 2]; L += Math.sqrt(dx * dx + dy * dy + dz * dz); }
      const cc = L > 0 ? s / L : 0;
      A[c * 4] = clamp(A[c * 4] * (1 - cc * 2.2 * k), lo, 1);
      if (cc < 0) A[c * 4 + 1] *= 1 + Math.min(0.15, -cc * 0.8 * k);
    }
    return this;
  }
  normals(sg = 1) {
    const { P, W, nu, nv } = this, N = new Float32Array(P.length);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = (j * W + i) * 3, b = a + 3, c = a + (W + 1) * 3, d = a + W * 3;
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
      const nx = (uy * vz - uz * vy) * sg, ny = (uz * vx - ux * vz) * sg, nz = (ux * vy - uy * vx) * sg;
      for (const q of [a, b, c, d]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    if (this.wrap) for (let j = 0; j <= nv; j++) { const a = j * W * 3, b = a + nu * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
    for (let q = 0; q < N.length; q += 3) { const l = Math.hypot(N[q], N[q + 1], N[q + 2]); if (l > 1e-12) { N[q] /= l; N[q + 1] /= l; N[q + 2] /= l; } else N[q + 1] = 1; }
    return (this.N = N);
  }
  /**
   * Emit into g (current frame). o: {flip, step, facet (0..1 blend to flat), tint:[r,g,b], uv(i,j,p)->[u,v], mat(i,j), keep}
   */
  emit(g, o = {}) {
    const { P, A, W, nu, nv } = this, sg = o.flip ? -1 : 1, st = o.step || 1, facet = o.facet || 0;
    const I = [], J = [];
    for (let i = 0; i < nu; i += st) I.push(i); I.push(nu);
    for (let j = 0; j < nv; j += o.stepV || st) J.push(j); J.push(nv);
    const w = I.length, h = J.length;
    const idx = new Int32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) idx[j * w + i] = J[j] * W + I[i];
    const live = new Uint8Array((w - 1) * (h - 1));
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      let ok = 1;
      if (this.skip) {
        if (st === 1) ok = this.skip[j * nu + i] ? 0 : 1;
        else { let n = 0, t = 0; for (let b = J[j]; b < J[j + 1]; b++) for (let a = I[i]; a < I[i + 1]; a++) { t++; n += this.skip[b * nu + a]; } ok = n * 2 > t || (o.keepCut && n) ? 0 : 1; }
      }
      if (ok && o.cell && !o.cell(I[i], J[j])) ok = 0;
      live[j * (w - 1) + i] = ok;
    }
    const FN = new Float32Array((w - 1) * (h - 1) * 3), VN = new Float32Array(w * h * 3);
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const q = j * w + i, a = idx[q] * 3, b = idx[q + 1] * 3, c = idx[q + w + 1] * 3, d = idx[q + w] * 3;
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
      const nx = (uy * vz - uz * vy) * sg, ny = (uz * vx - ux * vz) * sg, nz = (ux * vy - uy * vx) * sg;
      const f = (j * (w - 1) + i) * 3; FN[f] = nx; FN[f + 1] = ny; FN[f + 2] = nz;
      for (const r of [q, q + 1, q + w, q + w + 1]) { VN[r * 3] += nx; VN[r * 3 + 1] += ny; VN[r * 3 + 2] += nz; }
    }
    if (this.wrap) for (let j = 0; j < h; j++) { const a = j * w * 3, b = a + (w - 1) * 3; for (let k = 0; k < 3; k++) { const s = VN[a + k] + VN[b + k]; VN[a + k] = VN[b + k] = s; } }
    const nrm = (V) => { for (let q = 0; q < V.length; q += 3) { const l = Math.sqrt(V[q] * V[q] + V[q + 1] * V[q + 1] + V[q + 2] * V[q + 2]); if (l > 1e-12) { V[q] /= l; V[q + 1] /= l; V[q + 2] /= l; } else V[q + 1] = 1; } };
    nrm(VN); nrm(FN);
    const T = o.tint || [1, 1, 1], aoK = o.ao ?? 1;
    const pen = o.pen ? (k) => o.pen(g, A, k) : (k) => {
      const t = A[k * 4 + 1] * TINT_SCALE, wm = A[k * 4 + 3];
      g.col = pack4(T[0] * t * (1 + wm), T[1] * t, T[2] * t * (1 - wm * 1.2), 1 - (o.soot ? o.soot(k) : 0));
      g.ext = pack4(A[k * 4] * aoK, o.grime || 0, 0, A[k * 4 + 2]);
    };
    const vert = (q, nx, ny, nz) => {
      const k = idx[q]; pen(k);
      if (o.tan) { const t = o.tan(I[q % w], J[(q / w) | 0]); g.tangent(t[0], t[1], t[2], t[3]); }
      const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
      if (o.uv) { const t = o.uv(I[q % w], J[(q / w) | 0], x, y, z); return g.v(x, y, z, nx, ny, nz, t[0], t[1]); }
      return g.v(x, y, z, nx, ny, nz, x * 0.8 + z * 0.6, y + z * 0.3);
    };
    const quad = (a, b, c, d, alt) => {
      if (sg > 0) { if (alt) { g.tri(a, b, d); g.tri(b, c, d); } else g.qi(a, b, c, d); }
      else if (alt) { g.tri(a, d, b); g.tri(b, d, c); } else g.qi(a, d, c, b);
    };
    const m0 = g.m;
    if (facet > 0) {
      for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
        const f = j * (w - 1) + i; if (!live[f]) continue;
        if (o.mat) g.m = o.mat(I[i], J[j]) ?? m0;
        const q = j * w + i, fx = FN[f * 3], fy = FN[f * 3 + 1], fz = FN[f * 3 + 2];
        const V = (r) => { const nx = VN[r * 3], ny = VN[r * 3 + 1], nz = VN[r * 3 + 2]; const dt = nx * fx + ny * fy + nz * fz; const k = facet * sstep(0.97, 0.75, dt); return vert(r, nx + (fx - nx) * k, ny + (fy - ny) * k, nz + (fz - nz) * k); };
        quad(V(q), V(q + 1), V(q + w + 1), V(q + w), (i + j) & 1);
      }
    } else {
      const ids = new Int32Array(w * h).fill(-1);
      let cur = m0;
      const V = (r) => { if (ids[r] < 0) ids[r] = vert(r, VN[r * 3], VN[r * 3 + 1], VN[r * 3 + 2]); return ids[r]; };
      if (o.mat) {
        // group cells by material so that the first vertex of each triangle carries it
        const groups = new Map();
        for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const f = j * (w - 1) + i; if (!live[f]) continue; const m = o.mat(I[i], J[j]) ?? m0; if (!groups.has(m)) groups.set(m, []); groups.get(m).push(f); }
        for (const [m, list] of groups) {
          g.m = m; ids.fill(-1);
          for (const f of list) { const i = f % (w - 1), j = (f / (w - 1)) | 0, q = j * w + i; quad(V(q), V(q + 1), V(q + w + 1), V(q + w), (i + j) & 1); }
        }
        cur = m0;
      } else for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { if (!live[j * (w - 1) + i]) continue; const q = j * w + i; quad(V(q), V(q + 1), V(q + w + 1), V(q + w), (i + j) & 1); }
    }
    g.tan = 0; g.m = m0; g._packC(); g._packE();
    return this;
  }
}

// ------------------------------------------------------------------ boulders
const ICO = [];
function ico(sub) {
  if (ICO[sub]) return ICO[sub];
  const t = (1 + Math.sqrt(5)) / 2, nz = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };
  const V2 = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(nz);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 6, 7], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub; s++) {
    const mid = new Map(), nf = [];
    const m = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = mid.get(k); if (i === undefined) { i = V2.length; V2.push(nz([V2[a][0] + V2[b][0], V2[a][1] + V2[b][1], V2[a][2] + V2[b][2]])); mid.set(k, i); } return i; };
    for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = nf;
  }
  return (ICO[sub] = { V: V2, F });
}
const ROCKS = new Map();
/** Cached unit boulder (radius ~1, centred near origin) with crisp fracture facets. */
function rockGeo(kind, sub) {
  const key = kind * 10 + sub; if (ROCKS.has(key)) return ROCKS.get(key);
  const R = rng(500 + kind * 13), { V, F } = ico(sub), planes = [];
  const cuts = 9 + (kind % 4);
  for (let i = 0; i < cuts; i++) { let x = R() * 2 - 1, y = R() * 2 - 1, z = R() * 2 - 1; const l = Math.hypot(x, y, z) || 1; planes.push([x / l, y / l, z / l, R.range(0.6, 0.92)]); }
  const o = R() * 50;
  const P = V.map((d) => {
    let r = 1.2; for (const p of planes) { const dn = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; if (dn > 0.05) r = smin(r, p[3] / dn, 0.1); }
    if (sub > 1) r *= 1 + fbm3(d[0] * 1.8 + o, d[1] * 1.8, d[2] * 1.8, 2) * 0.14;
    return [d[0] * r, d[1] * r, d[2] * r];
  });
  const fn = F.map(([a, b, c]) => { const A = P[a], B = P[b], C = P[c], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; });
  const fu = fn.map((n) => { const l = Math.hypot(...n) || 1; return n.map((a) => a / l); });
  const adj = V.map(() => []); F.forEach((f, i) => f.forEach((v) => adj[v].push(i)));
  const g = new Geo(F.length * 2);
  const made = new Map();
  F.forEach((f, i) => {
    const ids = f.map((v) => {
      let x = 0, y = 0, z = 0, k = 0;
      for (const j of adj[v]) if (fu[i][0] * fu[j][0] + fu[i][1] * fu[j][1] + fu[i][2] * fu[j][2] > 0.6) { x += fn[j][0]; y += fn[j][1]; z += fn[j][2]; k += j + 1; }
      const kk = v * 1e6 + (k % 1e6); let id = made.get(kk);
      if (id === undefined) { const p = P[v]; g.ao(lerp(0.55, 1, sstep(-0.7, 0.3, p[1]))); id = g.v(p[0], p[1], p[2], x, y, z, p[0] * 2 + p[2], p[1] * 2); made.set(kk, id); }
      return id;
    });
    g.tri(ids[0], ids[1], ids[2]);
  });
  ROCKS.set(key, g); return g;
}
/** Place a boulder. size ~ radius. o:{sy, sz, yaw, tilt, sub, tint, damp} */
export function boulder(g, x, y, z, s, seed, o = {}) {
  const kind = Math.floor(hash(seed, 1.7) * 8);
  let sub = o.sub ?? (s > 2.2 ? 3 : s > 0.7 ? 2 : s > 0.25 ? 1 : 0);
  sub = Math.max(0, sub - g.lod);
  const src = rockGeo(kind, sub);
  g.push().move(x, y, z).rotY(o.yaw ?? hash(seed, 2.3) * TAU);
  const tl = o.tilt ?? 0.3; g.rotX((hash(seed, 3.1) - 0.5) * 2 * tl).rotZ((hash(seed, 4.9) - 0.5) * 2 * tl);
  g.scale(s * (o.sx ?? 1.15), s * (o.sy ?? 0.75), s * (o.sz ?? 0.95));
  const b = g.nv, t = (o.tint ?? 1) * (0.85 + hash(seed, 5.5) * 0.25);
  g.append(src, { mat: g.m });
  g.pop();
  const U = g.U, c = pack4(t * TINT_SCALE * g._t[0], t * TINT_SCALE * g._t[1], t * TINT_SCALE * g._t[2], 1 - g._soot), dmp = Math.round(sat(o.damp ?? g._damp) * 255) << 24, ao = g._ao;
  for (let i = b; i < g.nv; i++) { const q = i * 16; U[q + 10] = c; U[q + 7] = (((U[q + 7] & 255) * ao) | dmp) >>> 0; }
  if (LAND && g.m === LAND) landSkin(g, b, 0.35 + hash(seed, 8.1) * 0.3);
}

// ------------------------------------------------------------------ landscape rock
// When the landscape module has registered its cliff material, outdoor rock borrows it so the
// mouth sits in the same stone as the surrounding cliff. Its vertex channels differ from ours.
let LAND = 0;
export const landRock = () => LAND;
/** Rewrite vertices emitted since v0 into the landscape rock layout. */
export function landSkin(g, v0, tint = 0.5, moss = 0.5) {
  if (!LAND) return;
  const U = g.U;
  for (let i = v0; i < g.nv; i++) {
    const q = i * 16; if ((U[q + 3] & 0xffff) !== LAND) continue;
    const ao = (U[q + 7] & 255) / 255, t = (U[q + 10] & 255) / 255 / TINT_SCALE;
    U[q + 7] = pack4(clamp(0.35 + ao * 0.65, 0, 1), 0.5, 0, 0);
    U[q + 10] = pack4(moss, clamp(tint + (t - 1) * 2.5, 0, 1), 0, 1);
  }
}

// ------------------------------------------------------------------ frames & paths
/** Horizontal frame: origin (x,z), forward (fx,fz). Local +Z = forward, +X = right-handed side. */
export class Frame {
  constructor(x, z, fx, fz, y = 0) { const l = Math.hypot(fx, fz) || 1; this.x = x; this.z = z; this.y = y; this.fx = fx / l; this.fz = fz / l; this.yaw = Math.atan2(this.fx, this.fz); }
  static yaw(x, z, yaw, y = 0) { return new Frame(x, z, Math.sin(yaw), Math.cos(yaw), y); }
  w(lx, ly, lz) { return [this.x + lx * this.fz + lz * this.fx, this.y + ly, this.z - lx * this.fx + lz * this.fz]; }
  l(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.fz - dz * this.fx, dx * this.fx + dz * this.fz]; }
  d(lx, lz) { return [lx * this.fz + lz * this.fx, -lx * this.fx + lz * this.fz]; }
  push(g) { return g.wall(this.x, this.y, this.z, this.fx, this.fz); }
}

/** Centripetal Catmull-Rom through 2D points, resampled at fixed spacing. */
export function spline(pts, step = 1) {
  const n = pts.length, at = (i) => (i < 0 ? [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]] : i >= n ? [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]] : pts[i]);
  const raw = [];
  for (let i = 0; i < n - 1; i++) {
    const p = [at(i - 1), at(i), at(i + 1), at(i + 2)], d = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    const t1 = d(p[0], p[1]), t2 = t1 + d(p[1], p[2]), t3 = t2 + d(p[2], p[3]);
    const m = Math.max(4, Math.ceil(Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / 0.5));
    for (let j = 0; j < m; j++) {
      const t = t1 + ((t2 - t1) * j) / m;
      raw.push([0, 1].map((k) => {
        const L = (a, b, ta, tb) => ((tb - t) * a + (t - ta) * b) / (tb - ta);
        const a1 = L(p[0][k], p[1][k], 0, t1), a2 = L(p[1][k], p[2][k], t1, t2), a3 = L(p[2][k], p[3][k], t2, t3);
        return L(L(a1, a2, 0, t2), L(a2, a3, t1, t3), t1, t2);
      }));
    }
  }
  raw.push(pts[n - 1].slice());
  return new Path(raw, step);
}
export class Path {
  constructor(raw, step) {
    const S = [0]; for (let i = 1; i < raw.length; i++) S.push(S[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    this.len = S[S.length - 1];
    const n = Math.max(2, Math.round(this.len / step)); this.n = n; this.ds = this.len / n;
    this.x = new Float64Array(n + 1); this.z = new Float64Array(n + 1); this.tx = new Float64Array(n + 1); this.tz = new Float64Array(n + 1);
    let k = 0;
    for (let i = 0; i <= n; i++) {
      const s = i * this.ds; while (k < S.length - 2 && S[k + 1] < s) k++;
      const t = sat((s - S[k]) / ((S[k + 1] - S[k]) || 1));
      this.x[i] = lerp(raw[k][0], raw[k + 1][0], t); this.z[i] = lerp(raw[k][1], raw[k + 1][1], t);
    }
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 2), b = Math.min(n, i + 2), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
  }
  /** {x,z,tx,tz,rx,rz}: r points to the right of travel. */
  at(s) {
    const f = clamp(s / this.ds, 0, this.n), i = Math.min(this.n - 1, Math.floor(f)), t = f - i;
    let tx = lerp(this.tx[i], this.tx[i + 1], t), tz = lerp(this.tz[i], this.tz[i + 1], t); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const e = s < 0 ? s : s > this.len ? s - this.len : 0;
    return { x: lerp(this.x[i], this.x[i + 1], t) + tx * e, z: lerp(this.z[i], this.z[i + 1], t) + tz * e, tx, tz, rx: -tz, rz: tx };
  }
  p(s, off, y) { const q = this.at(s); return [q.x + q.rx * off, y, q.z + q.rz * off]; }
}

// ------------------------------------------------------------------ materials
// Underground copies of exterior castle materials, so timber, iron and paving are lit as interior
// and lanterns stay lit by day. Without a GPU context the stock materials are used.
const FALLBACK = { ashlar: 'inner', drip: 'cave', vaultrock: 'cave', tunnelrock: 'cave', crag: 'rock', dressed: 'inner', block: 'cave_stone', course: 'cave_stone', slab: 'inner', glow: 'fire', shade: 'dark', glow_soft: 'ember', rope: 'cloth_plain', sack: 'cloth_plain', shingle: 'cave', coal: 'ember', wax: 'cloth_plain', banner: 'cloth_plain',
  old: 'trim_dark', oldwall: 'footing', hall: 'romanesque', halltrim: 'trim_dark', hallfloor: 'flags' };
let MATMAP = {};
export const M = (n) => MATMAP[n] ?? matId(FALLBACK[n] || n);
export function setupMaterials(C) {
  MATMAP = {}; LAND = 0;
  const lib = C.ctx?.materials; if (!lib?.get || !lib.register) return false;
  const src = (n) => { try { return lib.get(matId(n))?.def; } catch { return null; } };
  if (!src('cave')?.shader) return false;
  const def = (name, base, patch = {}) => {
    const d = src(base); if (!d) return;
    const o = { ...d, interior: true, snow: 0, wet: 0, ...patch };
    if (d.params2 && !patch.params2 && d.params) o.params2 = [0, d.params2[1] * 0.3, d.params2[2], d.params2[3]];
    MATMAP[name] = lib.register('castle_harbour_' + name, o);
  };
  const out = (name, base, patch = {}) => { const d = src(base); if (d) MATMAP[name] = lib.register('castle_harbour_' + name, { ...d, ...patch }); };
  const L = (n) => src(n)?.params?.[0] ?? 0;
  for (const n of ['bronze', 'brass', 'dark', 'soot', 'cloth_plain', 'clay']) def(n, n);
  const wood = { color: [0.1, 0.082, 0.066], color2: [0.05, 0.041, 0.034] }, oak = { color: [0.115, 0.08, 0.054], color2: [0.058, 0.04, 0.028] };
  def('timber', 'timber', wood); def('timber_h', 'timber_h', wood); def('oak', 'oak', oak); def('oak_h', 'oak_h', oak);
  def('iron', 'iron', { metallic: 0.3, roughness: 0.62, color: [0.04, 0.04, 0.04], color2: [0.065, 0.045, 0.032], params: [0.25, 0.3, 0, 0] });
  // cool Highland greys underground, so firelight reads warm against them
  def('flags', 'flags', { roughness: 0.8, color: [0.15, 0.15, 0.15], color2: [0.108, 0.11, 0.112] });
  def('setts', 'setts', { roughness: 0.8 });
  def('steps', 'steps', { roughness: 0.8, color: [0.155, 0.155, 0.155], color2: [0.118, 0.12, 0.122] });
  def('dressed', 'carved', { color: [0.155, 0.155, 0.155], color2: [0.112, 0.114, 0.117], roughness: 0.8 });
  def('trim_dark', 'trim_dark', { color: [0.14, 0.14, 0.142], color2: [0.104, 0.106, 0.108] });
  def('ashlar', 'inner', { color: [0.145, 0.144, 0.142], color2: [0.11, 0.111, 0.112], params: [L('inner'), 0, 0.26, 0.8], params2: [0, 0.06, 0.6, 0.6] });
  def('block', 'footing', { color: [0.13, 0.14, 0.15], color2: [0.085, 0.095, 0.108], scale: 0.62, roughness: 0.84, params: [L('footing'), 0, 0.32, 0.9], params2: [0, 0.12, 0.9, 0.8], bump: 0.6 });
  def('course', 'inner', { color: [0.13, 0.138, 0.148], color2: [0.09, 0.1, 0.112], scale: 1.0, roughness: 0.84, params: [L('towerhouse'), 0, 0.3, 0.9], params2: [0, 0.1, 0.8, 0.7], bump: 0.8 });
  def('slab', 'trim', { color: [0.15, 0.15, 0.152], color2: [0.112, 0.114, 0.117], roughness: 0.8, params: [1.6, 0, 0.18, 0.8] });
  def('shingle', 'cave', { color: [0.13, 0.13, 0.13], color2: [0.075, 0.077, 0.08], scale: 4, roughness: 0.7 });
  def('vaultrock', 'cave', { color: [0.105, 0.118, 0.135], color2: [0.04, 0.048, 0.06], scale: 0.8, roughness: 0.8, bump: 1.0, params: [1, 0, 0, 0.5] });
  def('tunnelrock', 'cave', { color: [0.105, 0.115, 0.128], color2: [0.042, 0.05, 0.06], scale: 1.1, roughness: 0.8, bump: 1.0, params: [1, 0, 0, 0.5] });
  def('drip', 'cave', { color: [0.2, 0.195, 0.185], color2: [0.1, 0.105, 0.11], scale: 1.6, roughness: 0.55, bump: 0.7, params: [2, 0, 0, 0.3] });
  def('rope', 'cloth_plain', { color: [0.2, 0.15, 0.09], color2: [0.13, 0.1, 0.06] });
  def('sack', 'cloth_plain', { color: [0.2, 0.17, 0.12], color2: [0.15, 0.125, 0.09] });
  def('wax', 'cloth_plain', { color: [0.6, 0.52, 0.38], color2: [0.5, 0.42, 0.3], roughness: 0.5 });
  def('glow', 'lamp', { emissive: [1.0, 0.55, 0.22], emissiveIntensity: 3, params: [0.12, 1, 0, 0] });
  def('glow_soft', 'lamp', { emissive: [1.0, 0.55, 0.22], emissiveIntensity: 0.8, params: [0.08, 1, 0, 0] });
  def('coal', 'ember', { emissiveIntensity: 2.5, params: [0.3, 1, 0, 0] });
  MATMAP.shade = lib.register('castle_harbour_shade', { color: [0.012, 0.01, 0.009], roughness: 1, unlit: true, noFog: true, castShadow: false, snow: 0, wet: 0 });
  def('fire', 'fire', { emissiveIntensity: 6, params: [0.35, 1, 0, 0] });
  // ancient outdoor masonry of the water gate
  out('old', 'carved', { color: [0.118, 0.108, 0.095], color2: [0.082, 0.077, 0.07], roughness: 0.88, bump: 1.5, params: [0, 0, 0.2, 1.2], params2: [0.7, 0.6, 1.2, 0.9] });
  out('oldwall', 'footing', { color: [0.128, 0.121, 0.111], color2: [0.086, 0.083, 0.079], scale: 0.85 });
  // the stair-head hall is open to the grounds but sheltered
  out('hall', 'earlyEnglish', { snow: 0, wet: 0, color: [0.17, 0.164, 0.152], color2: [0.13, 0.127, 0.12], params: [L('inner'), 0, 0.24, 0.7], params2: [0, 0.05, 0.5, 0.6] });
  out('halltrim', 'carved', { snow: 0, wet: 0, color: [0.17, 0.165, 0.156], color2: [0.13, 0.127, 0.122], bump: 0.5, params2: [0, 0.05, 0.4, 0] });
  out('hallfloor', 'flags', { snow: 0, wet: 0, roughness: 0.82, color: [0.16, 0.156, 0.148], color2: [0.12, 0.118, 0.113], params2: [0, 0.05, 0.3, 0.3] });
  // outdoor crag to sit with the surrounding cliff
  out('crag', 'rock', { color: [0.125, 0.112, 0.096], color2: [0.066, 0.06, 0.053], scale: 0.7, params2: [0.4, 0.35, 0.9, 0.5] });
  try {
    const land = lib.has?.('terrain_cliff') ? lib.get('terrain_cliff') : null;
    if (land?.def?.shader && !land.def.shader.failed && land.def.params?.[1] === 0) { LAND = land.id; MATMAP.crag = LAND; }
  } catch { LAND = 0; }
  return true;
}

// ------------------------------------------------------------------ lights
export const GROUP = 'castle:harbour';
export const WARM = [1, 0.72, 0.5], FIRE = [1, 0.62, 0.36];
/** Always-on interior light. */
export function light(C, x, y, z, i = 20, r = 14, o = {}) {
  if (!C.rec) return;
  C.light(x, y, z, { i, r, always: true, max: o.max ?? 250, color: o.color || WARM, group: GROUP, flicker: o.flicker ?? 0.08, size: o.size ?? clamp(0.2 + i * 0.008, 0.25, 1.5) });
  const l = C.lights[C.lights.length - 1];
  if (l) { l.volumetric = o.vol ?? 0.35; if (o.spec !== undefined) l.specular = o.spec; }
}
/** The cave is not a plan room, so the camera keeps outdoor exposure. Scale the group to hold a steady look day and night. */
export function adaptLights(C) {
  const ctx = C.ctx; if (!ctx?.lights || !ctx.addSystem) return;
  let last = -1;
  const fn = () => {
    const e = ctx.world?.env?.exposure || 1;
    const k = clamp(Math.pow(0.7 / e, 0.9), 0.2, 1.15);
    if (Math.abs(k - last) > 0.01) { last = k; ctx.lights.setGroup(GROUP, k); }
  };
  ctx.lights.group(GROUP, { intensity: 1 });
  fn();
  ctx.addSystem(fn, { always: true });
}

// ------------------------------------------------------------------ colliders in world space
export const TAG = 'castle_harbour';
/** Wall collider between world points a,b [x,z]. */
export function wallCol(C, a, b, y0, y1, t = 0.5) {
  if (!C.rec) return;
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05) return;
  C.colliders.push({ t: 'box', c: [(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2], h: [l / 2, (y1 - y0) / 2, t / 2], yaw: Math.atan2(-dz, dx), tag: TAG });
}
export const xz = (p) => [p[0], p[2]];

const GROUNDS = new WeakMap();
/** Register an analytic walkable surface fn(x,z,maxY) valid inside box [x0,z0,x1,z1]. */
export function addGround(C, key, bb, fn) {
  const col = C.collision; if (!col) return false;
  const cw = col.world || col; if (!cw.groundProviders) return false;
  let G = GROUNDS.get(cw);
  if (!G) {
    G = { list: new Map() };
    G.fn = (x, z, maxY) => { let y = -Infinity; for (const q of G.list.values()) { const b = q.bb; if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) continue; const h = q.fn(x, z, maxY); if (h > y && h <= maxY) y = h; } return y; };
    GROUNDS.set(cw, G);
  }
  if (!cw.groundProviders.includes(G.fn)) { if (col.addGroundProvider) col.addGroundProvider(G.fn); else cw.groundProviders.push(G.fn); }
  G.list.set(key, { bb, fn });
  return true;
}
