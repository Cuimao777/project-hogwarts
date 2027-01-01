// Small math helpers shared by the sculpture generators.
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const ortho = (v, n) => norm(mad(v, n, -dot(v, n)));

/** Deterministic rng. */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f();
  return f;
}

// ---- value noise on a 32^3 lattice ----
const NT = new Float32Array(32 * 32 * 32);
{ const r = rng(1234); for (let i = 0; i < NT.length; i++) NT[i] = r() * 2 - 1; }
export function noise(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  let u = x - fx, v = y - fy, w = z - fz;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const x0 = fx & 31, x1 = (fx + 1) & 31, y0 = (fy & 31) << 5, y1 = ((fy + 1) & 31) << 5, z0 = (fz & 31) << 10, z1 = ((fz + 1) & 31) << 10;
  const a = NT[x0 | y0 | z0], b = NT[x1 | y0 | z0], c = NT[x0 | y1 | z0], d = NT[x1 | y1 | z0];
  const e = NT[x0 | y0 | z1], f = NT[x1 | y0 | z1], g = NT[x0 | y1 | z1], h = NT[x1 | y1 | z1];
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u;
  const m = p + (q - p) * v, n = r + (s - r) * v;
  return m + (n - m) * w;
}
export const fbm = (x, y, z) => noise(x, y, z) * 0.65 + noise(x * 2.13 + 7.1, y * 2.13 + 3.3, z * 2.13 + 1.7) * 0.35;

/** Catmull-Rom through keys (arrays of any length). */
export function spline(K, t) {
  const n = K.length - 1; if (n < 1) return K[0].slice();
  const f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(n, i + 2)];
  const o = new Array(p1.length), u2 = u * u, u3 = u2 * u;
  for (let c = 0; c < p1.length; c++) {
    const a = p0[c], b = p1[c], d = p2[c], e = p3[c];
    o[c] = 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u2 + (3 * b - a - 3 * d + e) * u3);
  }
  return o;
}
export function resample(K, n) { const o = []; for (let i = 0; i <= n; i++) o.push(spline(K, i / n)); return o; }
/** Piecewise smooth interpolation of a table [[x, v0, v1..]] sorted by x. */
export function table(K, x) {
  const n = K.length;
  if (x <= K[0][0]) return K[0].slice(1);
  if (x >= K[n - 1][0]) return K[n - 1].slice(1);
  let i = 0; while (i < n - 2 && K[i + 1][0] < x) i++;
  const u = (x - K[i][0]) / (K[i + 1][0] - K[i][0]);
  return spline(K, (i + u) / (n - 1)).slice(1);
}

/** Rotation as [X, Y, Z] axes. +rx tilts +Z downward. */
export function rotM(rx = 0, ry = 0, rz = 0) {
  // R = Ry * Rx * Rz
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const f = (x, y, z) => {
    let a = x * cz - y * sz, b = x * sz + y * cz, c = z; // rz
    let b2 = b * cx - c * sx, c2 = b * sx + c * cx; // rx
    return [a * cy + c2 * sy, b2, -a * sy + c2 * cy]; // ry
  };
  return [f(1, 0, 0), f(0, 1, 0), f(0, 0, 1)];
}
/** Frame whose Z axis points along dir. */
export function frameZ(dir, up = [0, 1, 0]) {
  const Z = norm(dir);
  let X = cross(up, Z); if (len(X) < 1e-4) X = cross(Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], Z);
  X = norm(X); return [X, cross(Z, X), Z];
}
export const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = k - Math.abs(a - b); const m = a < b ? a : b; return h > 0 ? m - (h * h * 0.25) / k : m; };
export const smax = (a, b, k) => -smin(-a, -b, k);
