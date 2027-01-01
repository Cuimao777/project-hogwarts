// Small math kit for the letter experience.
import { m4, v3, rng, noise2, fbm2, hashString, toLinear, catmullRom } from '../../engine/math.js';
export { m4, v3, rng, noise2, fbm2, hashString, toLinear, catmullRom };

export const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smoother = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
export const ease = (t) => { t = sat(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeOut = (t) => 1 - Math.pow(1 - sat(t), 3);
export const easeIn = (t) => Math.pow(sat(t), 3);
export const sine = (t) => 0.5 - 0.5 * Math.cos(PI * sat(t));
/** 0..1..0 window with fades. */
export const win = (t, a, b, fi = 1, fo = fi) => smooth(a, a + fi, t) * (1 - smooth(b - fo, b, t));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapA = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
export const lerpA = (a, b, t) => a + wrapA(b - a) * t;

export const add = v3.add, sub = v3.sub, mul = v3.scale, mad = v3.mad, dot = v3.dot, cross = v3.cross, len = v3.len, dist = v3.dist, norm = v3.norm, mix3 = v3.lerp;
export const mulv = v3.mul;
export const col = (c) => toLinear(c);
export const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

/** Smooth deterministic 1D wobble in [-1,1]. */
export const wob = (t, s = 0) => noise2(t, s * 7.31 + 0.5, 11) * 1.6;

// ---- matrices ----
export const M = {
  id: () => m4.create(),
  t: (x, y, z) => { const m = m4.create(); if (Array.isArray(x)) { m[12] = x[0]; m[13] = x[1]; m[14] = x[2]; } else { m[12] = x; m[13] = y; m[14] = z; } return m; },
  s: (x, y = x, z = x) => { const m = m4.create(); m[0] = x; m[5] = y; m[10] = z; return m; },
  rx: (a) => { const m = m4.create(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  ry: (a) => { const m = m4.create(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rz: (a) => { const m = m4.create(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  mul: (...ms) => ms.reduce((a, b) => m4.multiply(a, b)),
  trs: (p, r = 0, s = 1) => m4.compose(p, r, s),
  /** Basis from axes and origin. */
  basis: (x, y, z, o = [0, 0, 0]) => new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, o[0], o[1], o[2], 1]),
  /** Frame whose +Z points along f, +Y near up. */
  look(o, f, up = [0, 1, 0]) {
    const z = norm(f); let x = cross(up, z); if (len(x) < 1e-5) x = cross([1, 0, 0], z); x = norm(x);
    return M.basis(x, cross(z, x), z, o);
  },
  axis(ax, a) {
    const [x, y, z] = norm(ax), c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    return new Float32Array([t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1]);
  },
  /** Rotate about a pivot. */
  about: (p, R) => M.mul(M.t(p), R, M.t(-p[0], -p[1], -p[2])),
  pt: (m, p) => m4.transformPoint(m, p),
  dir: (m, d) => m4.transformDir(m, d),
  pos: (m) => [m[12], m[13], m[14]],
  /** Blend two rigid transforms (approximate, renormalised). */
  blend(a, b, t) {
    if (t <= 0) return a; if (t >= 1) return b;
    const sa = Math.hypot(a[0], a[1], a[2]), sb = Math.hypot(b[0], b[1], b[2]), s = lerp(sa, sb, t);
    const z = norm([lerp(a[8], b[8], t), lerp(a[9], b[9], t), lerp(a[10], b[10], t)]);
    const y0 = [lerp(a[4], b[4], t), lerp(a[5], b[5], t), lerp(a[6], b[6], t)];
    const x = norm(cross(y0, z)), y = cross(z, x);
    return M.basis(mul(x, s), mul(y, s), mul(z, s), [lerp(a[12], b[12], t), lerp(a[13], b[13], t), lerp(a[14], b[14], t)]);
  },
};

/** Keyframed track. keys: [[t, value|array], ...]. Eased per segment (or smooth spline with {spline:true}). */
export function track(keys, o = {}) {
  const arr = Array.isArray(keys[0][1]);
  const n = keys.length;
  const get = (i) => keys[clamp(i, 0, n - 1)];
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    const u = (t - t0) / Math.max(t1 - t0, 1e-6);
    if (o.spline) {
      // Hermite with time-aware tangents; zero tangent at the ends and at held keys
      const tan = (k, c) => {
        if (k <= 0 || k >= n - 1) return 0;
        const [ta, va] = get(k - 1), [tb, vb] = get(k), [tc, vc] = get(k + 1);
        const A = arr ? va[c] : va, B = arr ? vb[c] : vb, C = arr ? vc[c] : vc;
        const d0 = (B - A) / Math.max(tb - ta, 1e-6), d1 = (C - B) / Math.max(tc - tb, 1e-6);
        if (o.mono !== false && d0 * d1 <= 0) return 0;
        return (d0 + d1) * 0.5 * (o.tension ?? 1);
      };
      const h = t1 - t0, u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      const f = (c) => { const A = arr ? a[c] : a, B = arr ? b[c] : b; return h00 * A + h10 * h * tan(i, c) + h01 * B + h11 * h * tan(i + 1, c); };
      return arr ? a.map((_, c) => f(c)) : f(0);
    }
    const e = o.linear ? u : (o.ease || ease)(u);
    return arr ? a.map((v, c) => v + (b[c] - v) * e) : a + (b - a) * e;
  };
}

export const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch (e) { return d; } };
export const nextFrame = () => new Promise((r) => setTimeout(r, 0));
