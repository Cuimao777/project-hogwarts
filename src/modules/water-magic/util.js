// Small math kit shared by the magic module.
import { v3 as V, m4, clamp, saturate, lerp, smoothstep, damp, rng, catmullRom, toLinear, noise2, fbm2, TAU } from '../../engine/math.js';
// Math.hypot is several times slower than a plain sqrt in V8, and effects call these thousands of times a frame.
export const v3 = { ...V,
  len: (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
  dist: (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); },
  norm: (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
export { m4, clamp, saturate, lerp, smoothstep, damp, rng, catmullRom, toLinear, noise2, fbm2, TAU };

export const R = rng(20270101);
export const rand = (a = 0, b = 1) => a + (b - a) * R();

export const easeOut = (t) => 1 - (1 - saturate(t)) ** 3;
export const easeIn = (t) => saturate(t) ** 3;
export const easeInOut = (t) => { t = saturate(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const easeOutBack = (t, k = 1.4) => { t = saturate(t) - 1; return 1 + (k + 1) * t * t * t + k * t * t; };
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * saturate(t)));
/** Envelope: rise over a, hold, fall over the last b of total. */
export const env = (t, total, a = 0.2, b = 0.5) => smoothstep(0, a, t) * (1 - smoothstep(total - b, total, t));
export const pulse = (t, a, b) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / b));

export function randDir(out = [0, 0, 0]) {
  const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z);
  out[0] = r * Math.cos(a); out[1] = z; out[2] = r * Math.sin(a); return out;
}
export function randInSphere(r) { return v3.scale(randDir(), r * Math.cbrt(R())); }
export function coneDir(d, spread) { const q = randDir(); return v3.norm(v3.mad(d, q, spread * Math.sqrt(R()))); }

/** Orthonormal basis around n: [t, b]. */
export function basis(n) {
  const a = Math.abs(n[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const t = v3.norm(v3.cross(a, n));
  return [t, v3.cross(n, t)];
}
export function bezier(a, b, c, d, t) {
  const u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return [a[0] * k0 + b[0] * k1 + c[0] * k2 + d[0] * k3, a[1] * k0 + b[1] * k1 + c[1] * k2 + d[1] * k3, a[2] * k0 + b[2] * k1 + c[2] * k2 + d[2] * k3];
}
export const flat = (d) => { const l = Math.hypot(d[0], d[2]); return l < 1e-5 ? [0, 0, -1] : [d[0] / l, 0, d[2] / l]; };
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Cheap smooth 3D pseudo-noise in [-1,1]. */
export function wob(x, y, z) {
  return (Math.sin(x * 1.7 + Math.sin(y * 1.3 + z)) + Math.sin(y * 2.3 + Math.sin(z * 1.9 + x * 0.7)) * 0.6 + Math.sin(z * 3.1 + x * 1.1 + y * 0.4) * 0.4) * 0.5;
}

// ---- quaternions [x,y,z,w] ----
export const Q = {
  id: () => [0, 0, 0, 1],
  axis(ax, a) { const s = Math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; },
  yaw: (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  euler(x, y, z) { return Q.mul(Q.mul(Q.axis([0, 1, 0], y), Q.axis([1, 0, 0], x)), Q.axis([0, 0, 1], z)); },
  norm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rot(q, v) {
    const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  },
  slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
    if (d < 0) { d = -d; s = -1; }
    let k0 = 1 - t, k1 = t;
    if (d < 0.9995) { const th = Math.acos(d), si = Math.sin(th); k0 = Math.sin((1 - t) * th) / si; k1 = Math.sin(t * th) / si; }
    k1 *= s;
    return Q.norm([a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1]);
  },
  toYaw(q) { const f = Q.rot(q, [0, 0, 1]); if (Math.hypot(f[0], f[2]) < 0.2) { const r = Q.rot(q, [1, 0, 0]); return Math.atan2(-r[2], r[0]); } return Math.atan2(f[0], f[2]); },
  /** From basis vectors (columns x,y,z). */
  fromBasis(x, y, z) {
    const m00 = x[0], m11 = y[1], m22 = z[2], tr = m00 + m11 + m22;
    let q;
    if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]; }
    else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]; }
    return Q.norm(q);
  },
  /** Orientation whose local +Z points along f and +Y is near up. */
  look(f, up = [0, 1, 0]) {
    const z = v3.norm(f); let x = v3.cross(up, z);
    if (v3.len(x) < 1e-4) x = v3.cross([1, 0, 0], z);
    x = v3.norm(x); return Q.fromBasis(x, v3.cross(z, x), z);
  },
};

export function toVec(v) {
  if (!v) return null;
  if (typeof v === 'function') { try { v = v(); } catch { return null; } if (!v) return null; }
  if (typeof v.length === 'number' && v.length >= 3 && typeof v[0] === 'number') return isFinite(v[0] + v[1] + v[2]) ? [v[0], v[1], v[2]] : null;
  if (typeof v.x === 'number' && typeof v.y === 'number') return [v.x, v.y, v.z];
  if (v.getPosition) return toVec(v.getPosition());
  if (v.position) return toVec(v.position);
  if (v.pos) return toVec(v.pos);
  if (v.point) return toVec(v.point);
  return null;
}

/** Damped spring on a scalar or vec3. */
export class Spring3 {
  constructor(p = [0, 0, 0]) { this.x = p.slice(); this.v = [0, 0, 0]; }
  step(target, k, zeta, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, c = 2 * zeta * Math.sqrt(k);
    for (let s = 0; s < n; s++) for (let i = 0; i < 3; i++) { this.v[i] += ((target[i] - this.x[i]) * k - this.v[i] * c) * h; this.x[i] += this.v[i] * h; }
    return this.x;
  }
}

// Palette (linear). Restrained: silver, moonlight, warm gold, ember.
export const PAL = {
  silver: [0.78, 0.88, 1.0],
  moon: [0.62, 0.76, 1.0],
  white: [1.0, 0.97, 0.92],
  pearl: [0.92, 0.93, 0.9],
  gold: [1.0, 0.66, 0.28],
  paleGold: [1.0, 0.82, 0.52],
  amber: [1.0, 0.48, 0.14],
  ember: [1.0, 0.3, 0.06],
  deepEmber: [0.7, 0.12, 0.02],
  verdigris: [0.55, 0.85, 0.72],
  storm: [0.72, 0.82, 1.0],
};
