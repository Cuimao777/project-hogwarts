// Fast deterministic noise used by the offline/runtime generators.
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

export function hash1(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export function ihash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
export const hash2 = (x, y, s = 0) => ihash2(x, y, s) / 4294967296;
export function ihash3(x, y, z, s = 0) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x1b873593) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
export const hash3 = (x, y, z, s = 0) => ihash3(x, y, z, s) / 4294967296;

export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = (a) => a[Math.floor(f() * a.length)];
  f.gauss = () => (f() + f() + f() + f() - 2) * 1.2;
  return f;
}

// permutation table + gradients
const PERM = new Uint8Array(512), G2 = new Float32Array(512), G3 = new Float32Array(768);
{
  const r = rng(90210);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * Math.PI * 2 + r() * 0.02; G2[i * 2] = Math.cos(a); G2[i * 2 + 1] = Math.sin(a);
    const z = r() * 2 - 1, b = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    G3[i * 3] = s * Math.cos(b); G3[i * 3 + 1] = s * Math.sin(b); G3[i * 3 + 2] = z;
  }
}

/** 2D gradient noise, roughly [-1,1]. */
export function n2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const X = ix & 255, Y = iy & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const p0 = PERM[X], p1 = PERM[X + 1];
  let g = PERM[p0 + Y] * 2; const a = G2[g] * fx + G2[g + 1] * fy;
  g = PERM[p1 + Y] * 2; const b = G2[g] * (fx - 1) + G2[g + 1] * fy;
  g = PERM[p0 + Y + 1] * 2; const c = G2[g] * fx + G2[g + 1] * (fy - 1);
  g = PERM[p1 + Y + 1] * 2; const d = G2[g] * (fx - 1) + G2[g + 1] * (fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.42;
}
/** Gradient noise with analytic derivatives written to out[1], out[2]. */
export function n2d(x, y, out) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const X = ix & 255, Y = iy & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const du = 30 * fx * fx * (fx * (fx - 2) + 1), dv = 30 * fy * fy * (fy * (fy - 2) + 1);
  const p0 = PERM[X], p1 = PERM[X + 1];
  const ga = PERM[p0 + Y] * 2, gb = PERM[p1 + Y] * 2, gc = PERM[p0 + Y + 1] * 2, gd = PERM[p1 + Y + 1] * 2;
  const ax = G2[ga], ay = G2[ga + 1], bx = G2[gb], by = G2[gb + 1], cx = G2[gc], cy = G2[gc + 1], dx = G2[gd], dy = G2[gd + 1];
  const a = ax * fx + ay * fy, b = bx * (fx - 1) + by * fy, c = cx * fx + cy * (fy - 1), d = dx * (fx - 1) + dy * (fy - 1);
  const k = a - b - c + d;
  out[0] = (a + (b - a) * u + (c - a) * v + k * u * v) * 1.42;
  out[1] = (ax + (bx - ax) * u + (cx - ax) * v + (ax - bx - cx + dx) * u * v + du * (b - a + k * v)) * 1.42;
  out[2] = (ay + (by - ay) * u + (cy - ay) * v + (ay - by - cy + dy) * u * v + dv * (c - a + k * u)) * 1.42;
  return out[0];
}
export function n3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const X = ix & 255, Y = iy & 255, Z = iz & 255;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const A = PERM[X] + Y, B = PERM[X + 1] + Y;
  const AA = PERM[A] + Z, AB = PERM[A + 1] + Z, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  let g = PERM[AA] * 3; const n000 = G3[g] * fx + G3[g + 1] * fy + G3[g + 2] * fz;
  g = PERM[BA] * 3; const n100 = G3[g] * (fx - 1) + G3[g + 1] * fy + G3[g + 2] * fz;
  g = PERM[AB] * 3; const n010 = G3[g] * fx + G3[g + 1] * (fy - 1) + G3[g + 2] * fz;
  g = PERM[BB] * 3; const n110 = G3[g] * (fx - 1) + G3[g + 1] * (fy - 1) + G3[g + 2] * fz;
  g = PERM[AA + 1] * 3; const n001 = G3[g] * fx + G3[g + 1] * fy + G3[g + 2] * (fz - 1);
  g = PERM[BA + 1] * 3; const n101 = G3[g] * (fx - 1) + G3[g + 1] * fy + G3[g + 2] * (fz - 1);
  g = PERM[AB + 1] * 3; const n011 = G3[g] * fx + G3[g + 1] * (fy - 1) + G3[g + 2] * (fz - 1);
  g = PERM[BB + 1] * 3; const n111 = G3[g] * (fx - 1) + G3[g + 1] * (fy - 1) + G3[g + 2] * (fz - 1);
  const a = n000 + (n100 - n000) * u, b = n010 + (n110 - n010) * u, c = n001 + (n101 - n001) * u, d = n011 + (n111 - n011) * u;
  const e = a + (b - a) * v, f = c + (d - c) * v;
  return (e + (f - e) * w) * 1.6;
}
export function fbm(x, y, oct = 4, gain = 0.5) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * n2(x, y); n += a; a *= gain; const t = (x * 0.8 - y * 0.6) * 2.02 + 17.3; y = (x * 0.6 + y * 0.8) * 2.02 - 9.1; x = t; }
  return s / n;
}
export function fbm3(x, y, z, oct = 3) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * n3(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 11.1; y = y * 2.03 + 5.7; z = z * 2.03 - 3.3; }
  return s / n;
}
export function ridged(x, y, oct = 5, gain = 0.5) {
  let s = 0, a = 0.5, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let r = 1 - Math.abs(n2(x, y)); r *= r; r *= w; w = sat(r * 1.8);
    s += a * r; n += a; a *= gain;
    const t = (x * 0.8 - y * 0.6) * 2.05 + 31.7; y = (x * 0.6 + y * 0.8) * 2.05 + 4.3; x = t;
  }
  return s / n;
}
const _d = [0, 0, 0];
/** Derivative-damped fbm (eroded look). */
export function efbm(x, y, oct = 6, damp = 1) {
  let s = 0, a = 0.5, dx = 0, dy = 0;
  for (let i = 0; i < oct; i++) {
    n2d(x, y, _d); dx += _d[1]; dy += _d[2];
    s += (a * _d[0]) / (1 + damp * (dx * dx + dy * dy)); a *= 0.5;
    const t = (x * 0.8 - y * 0.6) * 2.0 + 3.1; y = (x * 0.6 + y * 0.8) * 2.0 + 7.7; x = t;
  }
  return s;
}
/** Voronoi: out = [f1, f2-f1, id, cx, cy] */
export function voro(x, y, seed, out, jit = 1) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0, bx = 0, by = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j, h = ihash2(cx, cy, seed);
    const px = cx + 0.5 + ((h & 1023) / 1023 - 0.5) * jit, py = cy + 0.5 + (((h >>> 10) & 1023) / 1023 - 0.5) * jit;
    const d = Math.sqrt((px - x) ** 2 + (py - y) ** 2);
    if (d < d1) { d2 = d1; d1 = d; id = h; bx = px; by = py; } else if (d < d2) d2 = d;
  }
  out[0] = d1; out[1] = d2 - d1; out[2] = ((id >>> 20) & 4095) / 4095; out[3] = bx; out[4] = by;
  return out;
}
