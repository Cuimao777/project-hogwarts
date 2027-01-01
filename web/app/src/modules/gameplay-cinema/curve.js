// Pure math for the sequencer: easing, arc-length splines, keyframed tracks. No engine imports, so it runs in node.

export const DEG = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smoother = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
export const flat = (a) => { const l = Math.hypot(a[0], a[2]); return l > 1e-9 ? [a[0] / l, 0, a[2] / l] : [0, 0, 1]; };
/** Right-hand side of a horizontal heading. */
export const rightOf = (f) => { const d = flat(f); return [-d[2], 0, d[0]]; };
/** Rotate about +Y; positive angle turns toward the left when seen from above (same sense as camera yaw). */
export const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
export const up = (p, h) => [p[0], p[1] + h, p[2]];
/** Offset in a heading frame: r right, u up, f forward. */
export const rel = (p, fwd, r, u, f) => { const F = flat(fwd), R = [-F[2], 0, F[0]]; return [p[0] + R[0] * r + F[0] * f, p[1] + u, p[2] + R[2] * r + F[2] * f]; };
/** Direction from compass bearing (0 north = -Z, 90 east) and elevation, both in degrees. */
export const bearing = (az, el = 0) => { const a = az * DEG, e = el * DEG, c = Math.cos(e); return [Math.sin(a) * c, Math.sin(e), -Math.cos(a) * c]; };
export const isVec = (v) => Array.isArray(v) && v.length >= 3 && typeof v[0] === 'number';

export function slerpDir(a, b, t) {
  const d = clamp(dot(a, b), -1, 1);
  if (d > 0.9995) return norm(mix(a, b, t));
  const th = Math.acos(d), s = Math.sin(th);
  if (s < 1e-4) return norm(mix(a, b, t));
  const ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
}

export function rng(seed = 1) {
  let s = typeof seed === 'string' ? [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) : (seed >>> 0) || 1;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  return f;
}

/** Smooth deterministic 1D noise in -1..1. */
export function wobble(t, seed = 0) {
  return (Math.sin(t * 1.0 + seed * 12.9898) * 0.55 + Math.sin(t * 2.31 + seed * 78.233) * 0.3 + Math.sin(t * 4.17 + seed * 37.719) * 0.15);
}

// ------------------------------------------------------------------ easing
const io = (p) => (t) => (t < 0.5 ? 0.5 * (2 * t) ** p : 1 - 0.5 * (2 - 2 * t) ** p);
export const EASE = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inout: io(2),
  in3: (t) => t * t * t,
  out3: (t) => 1 - (1 - t) ** 3,
  inout3: io(3),
  sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
  smooth: (t) => t * t * (3 - 2 * t),
  smoother: (t) => t * t * t * (t * (t * 6 - 15) + 10),
  // moves that are already travelling at the cut, which is how most edited shots behave
  glide: (t) => lerp(t, t * t * (3 - 2 * t), 0.35),
  soft: (t) => lerp(t, t * t * (3 - 2 * t), 0.65),
  settle: (t) => lerp(t, 1 - (1 - t) * (1 - t), 0.6),
  launch: (t) => lerp(t, t * t, 0.6),
  hold: () => 0,
  step: (t) => (t >= 1 ? 1 : 0),
};

/** Trapezoid velocity profile: accelerate over `a`, cruise, decelerate over `b` (fractions of the duration). v0/v1 are end speeds relative to cruise. */
export function ramp(a = 0.25, b = 0.25, v0 = 0, v1 = 0) {
  a = clamp(a, 0, 1); b = clamp(b, 0, 1 - a);
  const N = 128, acc = new Float64Array(N + 1);
  const vel = (t) => (t < a ? lerp(v0, 1, smooth(0, a, t)) : t > 1 - b ? lerp(1, v1, smooth(1 - b, 1, t)) : 1);
  for (let i = 0; i < N; i++) acc[i + 1] = acc[i] + vel((i + 0.5) / N);
  const tot = acc[N] || 1;
  return (t) => { const x = sat(t) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(acc[i], acc[i + 1], x - i) / tot; };
}

/** Integrate a relative-speed curve [[u, speed], ...] into an easing function. */
export function speedCurve(keys) {
  const tr = track(keys, 'smooth'), N = 256, acc = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) acc[i + 1] = acc[i] + Math.max(0, tr((i + 0.5) / N));
  const tot = acc[N] || 1;
  return (t) => { const x = sat(t) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(acc[i], acc[i + 1], x - i) / tot; };
}

/** name | fn | number (blend of linear and smoothstep) | [a, b, v0, v1] ramp | {speed:[[u,v]...]} */
export function easing(e, dflt = 'glide') {
  if (e === undefined || e === null) e = dflt;
  if (typeof e === 'function') return e;
  if (typeof e === 'number') return (t) => lerp(t, t * t * (3 - 2 * t), e);
  if (Array.isArray(e)) return ramp(...e);
  if (typeof e === 'object' && e.speed) return speedCurve(e.speed);
  return EASE[e] || EASE[dflt] || EASE.linear;
}

// ------------------------------------------------------------------ splines
/**
 * Centripetal Catmull-Rom through `points`, parameterised by arc length.
 * at(u) for u in 0..1, atS(metres), knot[i] = arc length at control point i.
 */
export function spline(points, { closed = false, samples = 24, alpha = 0.5 } = {}) {
  let P = points.map((p) => [p[0], p[1], p[2]]);
  if (P.length === 1) P = [P[0], P[0].slice()];
  const n = P.length, segs = closed ? n : n - 1;
  const get = (i) => {
    if (closed) return P[((i % n) + n) % n];
    if (i < 0) return sub(mul(P[0], 2), P[1]);
    if (i >= n) return sub(mul(P[n - 1], 2), P[n - 2]);
    return P[i];
  };
  const evalSeg = (i, u) => {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const d = (a, b) => Math.max(1e-4, Math.pow(dist(a, b), alpha));
    const t0 = 0, t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), t = lerp(t1, t2, u);
    const o = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const a1 = ((t1 - t) * p0[k] + (t - t0) * p1[k]) / (t1 - t0);
      const a2 = ((t2 - t) * p1[k] + (t - t1) * p2[k]) / (t2 - t1);
      const a3 = ((t3 - t) * p2[k] + (t - t2) * p3[k]) / (t3 - t2);
      const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
      const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
      o[k] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
    }
    return o;
  };
  const M = segs * samples, tab = new Float64Array((M + 1) * 3), acc = new Float64Array(M + 1), knot = [0];
  for (let i = 0; i <= M; i++) {
    const s = Math.min(segs - 1, Math.floor(i / samples)), q = evalSeg(s, (i - s * samples) / samples);
    tab[i * 3] = q[0]; tab[i * 3 + 1] = q[1]; tab[i * 3 + 2] = q[2];
    if (i) acc[i] = acc[i - 1] + Math.hypot(q[0] - tab[i * 3 - 3], q[1] - tab[i * 3 - 2], q[2] - tab[i * 3 - 1]);
    if (i && i % samples === 0) knot.push(acc[i]);
  }
  const length = acc[M];
  const atS = (s) => {
    if (length < 1e-9) return P[0].slice();
    s = closed ? ((s % length) + length) % length : clamp(s, 0, length);
    let lo = 0, hi = M;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= s) lo = m; else hi = m; }
    const f = (s - acc[lo]) / Math.max(1e-12, acc[hi] - acc[lo]), a = lo * 3, b = hi * 3;
    return [lerp(tab[a], tab[b], f), lerp(tab[a + 1], tab[b + 1], f), lerp(tab[a + 2], tab[b + 2], f)];
  };
  const at = (u) => atS(sat(u) * length);
  const dirAt = (u, w = 0.01) => norm(sub(at(Math.min(1, u + w)), at(Math.max(0, u - w))));
  return { points: P, length, knot, at, atS, dirAt, evalSeg };
}

// ------------------------------------------------------------------ monotone cubic (Fritsch-Carlson): no overshoot between keys
function monoTangents(T, V) {
  const n = T.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((V[i + 1] - V[i]) / Math.max(1e-9, T[i + 1] - T[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return m;
}
const hermite = (p0, p1, m0, m1, h, u) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * h * m1; };

export const isKeys = (v) => Array.isArray(v) && v.length > 0 && Array.isArray(v[0]) && typeof v[0][0] === 'number' && v[0].length <= 3 && !(v[0].length === 3 && typeof v[0][1] === 'number' && typeof v[0][2] === 'number');

/**
 * Compile a track into f(t, ctx).
 *   constant | fn(t, ctx) | [[t, value, ease?], ...]
 * Values may be numbers, numeric arrays or plain objects of numbers.
 * mode: 'smooth' (monotone cubic), 'linear', 'step', or any easing name applied per segment.
 */
export function track(def, mode = 'smooth') {
  if (def === undefined) return null;
  if (typeof def === 'function') return def;
  if (!isKeys(def)) { const f = () => def; f.constant = true; f.value = def; return f; }
  const K = def.slice().sort((a, b) => a[0] - b[0]);
  if (K.length === 1) { const f = () => K[0][1]; f.constant = true; f.value = K[0][1]; return f; }
  const T = K.map((k) => k[0]), V = K.map((k) => k[1]), n = K.length;
  const v0 = V[0];
  const kind = typeof v0 === 'number' ? 'n' : Array.isArray(v0) ? 'a' : v0 && typeof v0 === 'object' ? 'o' : 's';
  let chans, pack;
  if (kind === 'n') { chans = [V]; pack = (c) => c[0]; }
  else if (kind === 'a') { chans = v0.map((_, i) => V.map((v) => v[i])); pack = (c) => c; }
  else if (kind === 'o') {
    const keys = [...new Set(V.flatMap((v) => Object.keys(v)))];
    // carry missing keys forward, then backward
    const filled = V.map((v) => ({ ...v }));
    for (const k of keys) { let last; for (const f of filled) { if (f[k] === undefined) { if (last !== undefined) f[k] = last; } else last = f[k]; } last = undefined; for (let i = n - 1; i >= 0; i--) { if (filled[i][k] === undefined) filled[i][k] = last; else last = filled[i][k]; } }
    const spec = []; chans = [];
    for (const k of keys) {
      const s = filled[0][k];
      if (typeof s === 'number') { spec.push([k, chans.length, 0]); chans.push(filled.map((f) => f[k])); }
      else if (Array.isArray(s)) { spec.push([k, chans.length, s.length]); s.forEach((_, i) => chans.push(filled.map((f) => f[k][i]))); }
      else spec.push([k, -1, 0]);
    }
    pack = (c, i) => { const o = {}; for (const [k, at, l] of spec) o[k] = at < 0 ? filled[i][k] : l ? c.slice(at, at + l) : c[at]; return o; };
  }
  const find = (t) => { let i = 0; while (i < n - 2 && t >= T[i + 1]) i++; return i; };
  if (kind === 's' || mode === 'step') { const f = (t) => { let i = 0; while (i < n - 1 && t >= T[i + 1]) i++; return V[i]; }; f.keys = K; return f; }
  const perKey = K.some((k) => k[2] !== undefined);
  const mono = (mode === 'smooth' || mode === 'flow') && !perKey ? chans.map((c) => monoTangents(T, c)) : null;
  // 'flow' keeps moving through the first and last keys
  if (mono && mode === 'flow') mono.forEach((m, j) => { const c = chans[j]; m[0] = (c[1] - c[0]) / Math.max(1e-9, T[1] - T[0]); m[n - 1] = (c[n - 1] - c[n - 2]) / Math.max(1e-9, T[n - 1] - T[n - 2]); });
  const segEase = mono ? null : K.map((k) => easing(k[2] ?? (mode === 'smooth' ? 'smooth' : mode), 'linear'));
  const f = (t) => {
    if (mode === 'flow' && kind === 'n' && mono) { if (t < T[0]) return V[0] + mono[0][0] * (t - T[0]); if (t > T[n - 1]) return V[n - 1] + mono[0][n - 1] * (t - T[n - 1]); }
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    const i = find(t), h = Math.max(1e-9, T[i + 1] - T[i]), u = (t - T[i]) / h;
    if (kind === 'n') return mono ? hermite(V[i], V[i + 1], mono[0][i], mono[0][i + 1], h, u) : lerp(V[i], V[i + 1], segEase[i](u));
    const c = new Array(chans.length), e = mono ? 0 : segEase[i](u);
    for (let j = 0; j < chans.length; j++) c[j] = mono ? hermite(chans[j][i], chans[j][i + 1], mono[j][i], mono[j][i + 1], h, u) : lerp(chans[j][i], chans[j][i + 1], e);
    return pack(c, i);
  };
  f.keys = K;
  return f;
}

/**
 * Timed path: [[t, [x,y,z]], ...]. Geometry is a centripetal spline; timing follows a monotone cubic over arc length,
 * so speed is continuous through the keys and the camera never overshoots them.
 */
export function timedPath(keys, { easeIn = true, easeOut = true, alpha = 0.5 } = {}) {
  const K = keys.slice().sort((a, b) => a[0] - b[0]);
  if (K.length === 1) { const p = K[0][1]; return () => p.slice(); }
  const sp = spline(K.map((k) => k[1]), { alpha });
  const T = K.map((k) => k[0]), S = sp.knot.slice(), n = T.length;
  const m = monoTangents(T, S);
  if (!easeIn) m[0] = (S[1] - S[0]) / Math.max(1e-9, T[1] - T[0]);
  if (!easeOut) m[n - 1] = (S[n - 1] - S[n - 2]) / Math.max(1e-9, T[n - 1] - T[n - 2]);
  const sAt = (t) => {
    if (t <= T[0]) return 0;
    if (t >= T[n - 1]) return sp.length;
    let i = 0; while (i < n - 2 && t >= T[i + 1]) i++;
    const h = Math.max(1e-9, T[i + 1] - T[i]);
    return hermite(S[i], S[i + 1], m[i], m[i + 1], h, (t - T[i]) / h);
  };
  const f = (t) => sp.atS(sAt(t));
  f.spline = sp; f.sAt = sAt; f.keys = K;
  return f;
}

/** Points on an orbit around `c`. Angles in degrees (compass bearing of the camera from the centre). */
export function orbit(c, { r = 100, r1 = r, a0 = 0, a1 = 30, h = 0, h1 = h, n = 8 } = {}) {
  const out = [];
  for (let i = 0; i <= n; i++) { const u = i / n, d = bearing(lerp(a0, a1, u)), rr = lerp(r, r1, u); out.push([c[0] + d[0] * rr, c[1] + lerp(h, h1, u), c[2] + d[2] * rr]); }
  return out;
}

export const focalToFov = (mm) => (2 * Math.atan(12 / mm)) / DEG;
export const fovToFocal = (fov) => 12 / Math.tan((fov * DEG) / 2);
