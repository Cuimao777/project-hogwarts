// Math helpers. Vectors are plain [x,y,z] arrays; matrices are column-major Float32Array(16).
// Right-handed, Y-up. Clip space depth 0..1 (WebGPU).

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const saturate = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = saturate((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mul: (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export const m4 = {
  create: () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  identity(o = new Float32Array(16)) { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; },
  multiply(a, b, o = new Float32Array(16)) {
    const r = o === a || o === b ? new Float32Array(16) : o;
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      r[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      r[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      r[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      r[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    if (r !== o) o.set(r);
    return o;
  },
  /** T * Ry * Rx * Rz * S. rot = [rx, ry, rz] radians or a single yaw number. */
  compose(pos = [0, 0, 0], rot = 0, scale = 1, o = new Float32Array(16)) {
    const [sx, sy, sz] = typeof scale === 'number' ? [scale, scale, scale] : scale;
    const rx = typeof rot === 'number' ? 0 : rot[0], ry = typeof rot === 'number' ? rot : rot[1], rz = typeof rot === 'number' ? 0 : rot[2];
    const cx = Math.cos(rx), sxr = Math.sin(rx), cy = Math.cos(ry), syr = Math.sin(ry), cz = Math.cos(rz), szr = Math.sin(rz);
    // R = Ry * Rx * Rz
    o[0] = (cy * cz + syr * sxr * szr) * sx; o[1] = cx * szr * sx; o[2] = (-syr * cz + cy * sxr * szr) * sx; o[3] = 0;
    o[4] = (-cy * szr + syr * sxr * cz) * sy; o[5] = cx * cz * sy; o[6] = (syr * szr + cy * sxr * cz) * sy; o[7] = 0;
    o[8] = syr * cx * sz; o[9] = -sxr * sz; o[10] = cy * cx * sz; o[11] = 0;
    o[12] = pos[0]; o[13] = pos[1]; o[14] = pos[2]; o[15] = 1;
    return o;
  },
  fromQuat(pos, q, scale = 1, o = new Float32Array(16)) {
    const [x, y, z, w] = q;
    const [sx, sy, sz] = typeof scale === 'number' ? [scale, scale, scale] : scale;
    o[0] = (1 - 2 * (y * y + z * z)) * sx; o[1] = 2 * (x * y + w * z) * sx; o[2] = 2 * (x * z - w * y) * sx; o[3] = 0;
    o[4] = 2 * (x * y - w * z) * sy; o[5] = (1 - 2 * (x * x + z * z)) * sy; o[6] = 2 * (y * z + w * x) * sy; o[7] = 0;
    o[8] = 2 * (x * z + w * y) * sz; o[9] = 2 * (y * z - w * x) * sz; o[10] = (1 - 2 * (x * x + y * y)) * sz; o[11] = 0;
    o[12] = pos[0]; o[13] = pos[1]; o[14] = pos[2]; o[15] = 1;
    return o;
  },
  /** Reversed-Z infinite perspective: depth 1 at near, 0 at infinity. */
  perspectiveReversedInf(fovy, aspect, near, o = new Float32Array(16)) {
    const f = 1 / Math.tan(fovy / 2);
    o.fill(0);
    o[0] = f / aspect; o[5] = f; o[11] = -1; o[14] = near;
    return o;
  },
  /** Standard-Z orthographic (0 at near, 1 at far). */
  ortho(l, r, b, t, n, f, o = new Float32Array(16)) {
    o.fill(0);
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -1 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -n / (f - n); o[15] = 1;
    return o;
  },
  lookAt(eye, target, up = [0, 1, 0], o = new Float32Array(16)) {
    const z = v3.norm(v3.sub(eye, target));
    let x = v3.cross(up, z);
    if (v3.len(x) < 1e-6) x = v3.cross([0, 0, 1], z);
    x = v3.norm(x);
    const y = v3.cross(z, x);
    o[0] = x[0]; o[4] = x[1]; o[8] = x[2]; o[12] = -v3.dot(x, eye);
    o[1] = y[0]; o[5] = y[1]; o[9] = y[2]; o[13] = -v3.dot(y, eye);
    o[2] = z[0]; o[6] = z[1]; o[10] = z[2]; o[14] = -v3.dot(z, eye);
    o[3] = 0; o[7] = 0; o[11] = 0; o[15] = 1;
    return o;
  },
  invert(m, o = new Float32Array(16)) {
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return m4.identity(o);
    det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  },
  transformPoint(m, p) {
    const x = p[0], y = p[1], z = p[2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const iw = w ? 1 / w : 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) * iw, (m[1] * x + m[5] * y + m[9] * z + m[13]) * iw, (m[2] * x + m[6] * y + m[10] * z + m[14]) * iw];
  },
  transformDir(m, p) {
    const x = p[0], y = p[1], z = p[2];
    return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
  },
};

/** Extract 6 frustum planes (normals point inward). Works for reversed infinite projections (far plane becomes degenerate -> always pass). */
export function frustumPlanes(m, out = new Float32Array(24)) {
  const row = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]];
  const r0 = row(0), r1 = row(1), r2 = row(2), r3 = row(3);
  const set = (i, a, b, s) => {
    let x = a[0] + s * b[0], y = a[1] + s * b[1], z = a[2] + s * b[2], w = a[3] + s * b[3];
    const l = Math.hypot(x, y, z);
    if (l < 1e-8) { x = 0; y = 0; z = 0; w = 1e9; } else { x /= l; y /= l; z /= l; w /= l; }
    out[i * 4] = x; out[i * 4 + 1] = y; out[i * 4 + 2] = z; out[i * 4 + 3] = w;
  };
  set(0, r3, r0, 1); set(1, r3, r0, -1); set(2, r3, r1, 1); set(3, r3, r1, -1);
  set(4, [0, 0, 0, 0], r2, 1); // z >= 0
  set(5, r3, r2, -1);          // z <= w
  return out;
}

export function sphereInFrustum(pl, x, y, z, r) {
  for (let i = 0; i < 24; i += 4) if (pl[i] * x + pl[i + 1] * y + pl[i + 2] * z + pl[i + 3] < -r) return false;
  return true;
}

/** Deterministic RNG (mulberry32). Returns fn with helpers. */
export function rng(seed = 1) {
  let s = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.sign = () => (f() < 0.5 ? -1 : 1);
  f.gauss = () => (f() + f() + f() + f() - 2) * 1.2;
  return f;
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---- CPU noise (deterministic, seedable) ----
function ihash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const hash2 = ihash;

export function valueNoise(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = ihash(ix, iy, seed), b = ihash(ix + 1, iy, seed), c = ihash(ix, iy + 1, seed), d = ihash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

const GRAD = [];
for (let i = 0; i < 256; i++) { const a = (i / 256) * TAU; GRAD.push(Math.cos(a), Math.sin(a)); }
function grad(ix, iy, seed, dx, dy) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const g = ((h >>> 20) & 255) * 2;
  return GRAD[g] * dx + GRAD[g + 1] * dy;
}
/** Gradient noise in roughly [-1, 1]. */
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = grad(ix, iy, seed, fx, fy), b = grad(ix + 1, iy, seed, fx - 1, fy);
  const c = grad(ix, iy + 1, seed, fx, fy - 1), d = grad(ix + 1, iy + 1, seed, fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.45;
}
export function fbm2(x, y, oct = 5, seed = 0, lac = 2.03, gain = 0.5) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y, seed + i * 17); n += a; a *= gain;
    const nx = (x * 0.8 - y * 0.6) * lac; y = (x * 0.6 + y * 0.8) * lac; x = nx;
  }
  return s / n;
}
export function ridged2(x, y, oct = 5, seed = 0) {
  let s = 0, a = 0.5, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let r = 1 - Math.abs(noise2(x, y, seed + i * 31));
    r *= r; r *= w; w = saturate(r * 1.6);
    s += a * r; n += a; a *= 0.5;
    const nx = (x * 0.8 - y * 0.6) * 2.07; y = (x * 0.6 + y * 0.8) * 2.07; x = nx;
  }
  return s / n;
}

/** Catmull-Rom sample along a polyline of points (arrays of equal length). t in 0..1. */
export function catmullRom(points, t, closed = false) {
  const n = points.length;
  if (n === 1) return points[0].slice();
  const segs = closed ? n : n - 1;
  const f = clamp(t, 0, 1) * segs;
  const i = Math.min(Math.floor(f), segs - 1), u = f - i;
  const P = (k) => points[closed ? ((k % n) + n) % n : clamp(k, 0, n - 1)];
  const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
  return p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
}

/** sRGB hex or [r,g,b] (already linear if array) -> linear rgb. */
export function toLinear(c) {
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
  let h = typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c;
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)];
}
