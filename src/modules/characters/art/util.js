// Small math / noise helpers shared by the character art code.
export const TAU = Math.PI * 2;
export const PI = Math.PI;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const gauss = (x, c, w) => { const d = (x - c) / w; return Math.exp(-d * d); };
export const fract = (x) => x - Math.floor(x);

export function hash32(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); x ^= x >>> 16;
  return x >>> 0;
}
export const hashf = (x) => (hash32(x) & 0xffffff) / 16777216;

export function makeRng(seed) {
  let s = hash32((seed >>> 0) + 0x9e3779b9) || 1;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (n) => Math.floor(r() * n);
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.sym = () => r() * 2 - 1;
  return r;
}

function h3(x, y, z) { return (hash32(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 0xffff) / 65535; }
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = mix(mix(h3(xi, yi, zi), h3(xi + 1, yi, zi), fx), mix(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), fx), fy);
  const b = mix(mix(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), fx), mix(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), fx), fy);
  return mix(a, b, fz);
}
export const noise1 = (x, s = 0) => noise3(x, s * 7.31 + 0.5, 0.25);

// vector helpers (build time only)
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Catmull-Rom through a list of points, t in 0..1. */
export function spline(pts, t) {
  const n = pts.length - 1;
  const f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  const out = new Array(p1.length);
  for (let k = 0; k < p1.length; k++) {
    const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
    out[k] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  }
  return out;
}

/** Piecewise smooth profile. keys: [[x, v0, v1, ...], ...] sorted by x. Returns interpolated values (monotone-ish cubic). */
export function profile(keys) {
  const n = keys.length, m = keys[0].length - 1;
  const xs = keys.map((k) => k[0]);
  // tangents (Fritsch-Carlson-like)
  const tan = keys.map((k, i) => {
    const t = [];
    for (let c = 1; c <= m; c++) {
      if (i === 0 || i === n - 1) { t.push(0); continue; }
      const d0 = (k[c] - keys[i - 1][c]) / (xs[i] - xs[i - 1]), d1 = (keys[i + 1][c] - k[c]) / (xs[i + 1] - xs[i]);
      t.push(d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1));
    }
    return t;
  });
  return (x, out = new Array(m)) => {
    if (x <= xs[0]) { for (let c = 0; c < m; c++) out[c] = keys[0][c + 1]; return out; }
    if (x >= xs[n - 1]) { for (let c = 0; c < m; c++) out[c] = keys[n - 1][c + 1]; return out; }
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    for (let c = 0; c < m; c++) out[c] = h00 * keys[i][c + 1] + h10 * h * tan[i][c] + h01 * keys[i + 1][c + 1] + h11 * h * tan[i + 1][c];
    return out;
  };
}
export const curve = (keys) => { const p = profile(keys); const o = [0]; return (x) => p(x, o)[0]; };

export function srgb(hex) {
  const v = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return [f((v >> 16) & 255), f((v >> 8) & 255), f(v & 255)];
}
