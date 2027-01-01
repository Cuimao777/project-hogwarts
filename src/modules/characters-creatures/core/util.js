// Small math helpers shared by the creature systems.
export const TAU = Math.PI * 2, PI = Math.PI, DEG = PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapAngle = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
export const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));
export const approach = (a, b, d) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
export const gauss = (x, c, w) => { const d = (x - c) / w; return Math.exp(-d * d); };
export const fract = (x) => x - Math.floor(x);

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]; };
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const ortho = (a, n) => norm(mad(a, n, -dot(a, n)));
export const mirrorX = (a) => [-a[0], a[1], a[2]];
export function rotAxis(v, k, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), d = dot(k, v) * (1 - c), x = cross(k, v);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}

export function rng(seed = 1) {
  let s = seed;
  if (typeof seed === 'string') { s = 2166136261; for (let i = 0; i < seed.length; i++) { s ^= seed.charCodeAt(i); s = Math.imul(s, 16777619); } }
  s >>>= 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.sign = () => (f() < 0.5 ? -1 : 1);
  f.sym = (a = 1) => (f() * 2 - 1) * a;
  f.gauss = () => (f() + f() + f() - 1.5) * 1.4;
  return f;
}

function h3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const hash3 = h3;
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = lerp(h3(ix, iy, iz), h3(ix + 1, iy, iz), fx), b = lerp(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), fx);
  const c = lerp(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), fx), d = lerp(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), fx);
  return lerp(lerp(a, b, fy), lerp(c, d, fy), fz);
}
export function fbm3(x, y, z, o = 3) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s / n; }

/** sRGB hex -> linear [r,g,b] */
export function col(c) {
  if (Array.isArray(c)) return c;
  const h = parseInt(c.replace('#', ''), 16);
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)];
}
export const jitterCol = (c, R, amt = 0.1, hue = 0.04) => {
  c = col(c); const k = 1 + R.sym(amt);
  return [Math.max(0, c[0] * k * (1 + R.sym(hue))), Math.max(0, c[1] * k), Math.max(0, c[2] * k * (1 + R.sym(hue)))];
};

/** Catmull-Rom over arrays of numbers. */
export function spline(pts, t) {
  const n = pts.length;
  if (n === 1) return pts[0].slice();
  const f = clamp(t, 0, 1) * (n - 1), i = Math.min(Math.floor(f), n - 2), u = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
  const out = new Array(p1.length);
  for (let k = 0; k < p1.length; k++) out[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u);
  return out;
}
/** Piecewise smooth curve through [[x, y], ...] */
export function curve(keys) {
  return (x) => {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (x <= b[0]) {
        const t = (x - a[0]) / (b[0] - a[0]);
        const p = keys[Math.max(0, i - 1)], q = keys[Math.min(keys.length - 1, i + 2)];
        const m0 = (b[1] - p[1]) / (b[0] - p[0] || 1) * (b[0] - a[0]), m1 = (q[1] - a[1]) / (q[0] - a[0] || 1) * (b[0] - a[0]);
        const t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * m1;
      }
    }
    return keys[keys.length - 1][1];
  };
}
export function bezier(a, b, c, d, t) {
  const u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
  return [a[0] * w0 + b[0] * w1 + c[0] * w2 + d[0] * w3, a[1] * w0 + b[1] * w1 + c[1] * w2 + d[1] * w3, a[2] * w0 + b[2] * w1 + c[2] * w2 + d[2] * w3];
}
export const inHours = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);
