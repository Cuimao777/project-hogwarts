// Small shared helpers for the gameplay module.
import { clamp, saturate, lerp, smoothstep, damp, v3, m4, DEG, rng, noise2, fbm2, catmullRom, hashString } from '../../engine/math.js';
export { clamp, saturate, lerp, smoothstep, damp, v3, m4, DEG, rng, noise2, fbm2, catmullRom, hashString };

export const TAU = Math.PI * 2;
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, lambda, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));
/** Camera yaw that looks along horizontal direction (dx, dz). */
export const camYawTo = (dx, dz) => Math.atan2(-dx, -dz);
/** Plan yaw (forward = (sin, cos)) <-> camera yaw (forward = (-sin, -cos)). */
export const planToCamYaw = (y) => wrapAngle(y + Math.PI);
export const camToPlanYaw = (y) => wrapAngle(y + Math.PI);
export const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const finite3 = (p) => !!p && isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]);

/** Normalise any plausible position representation to [x,y,z] or null. */
export function vec(p, depth = 0) {
  if (!p || depth > 3) return null;
  if (typeof p === 'function') { try { return vec(p(), depth + 1); } catch { return null; } }
  if (Array.isArray(p) || ArrayBuffer.isView(p)) {
    if (p.length >= 3 && isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2])) return [+p[0], +p[1], +p[2]];
    return null;
  }
  if (typeof p === 'object') {
    if (typeof p.x === 'number' && typeof p.y === 'number' && typeof p.z === 'number') return [p.x, p.y, p.z];
    for (const k of ['position', 'pos', 'p', 'center', 'location']) if (p[k] !== undefined && p[k] !== p) { const r = vec(p[k], depth + 1); if (r) return r; }
  }
  return null;
}

/** Normalise a direction: [x,y,z], [x,z] or {x,y,z}. */
export function dir3(d) {
  if (!d) return null;
  if ((Array.isArray(d) || ArrayBuffer.isView(d)) && d.length === 2) d = [d[0], 0, d[1]];
  const v = vec(d);
  if (!v) return null;
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-6 ? [v[0] / l, v[1] / l, v[2] / l] : null;
}

export function toArray(x) {
  if (!x) return [];
  if (Array.isArray(x)) return x;
  if (x instanceof Map) return [...x.values()];
  if (x instanceof Set) return [...x];
  if (typeof x === 'object') {
    if (typeof x[Symbol.iterator] === 'function') return [...x];
    for (const k of ['items', 'list', 'entries', 'results']) if (Array.isArray(x[k])) return x[k];
    return Object.values(x);
  }
  return [];
}

const warned = new Set();
export function warnOnce(key, ...a) { if (warned.has(key)) return; warned.add(key); console.warn('[gameplay]', ...a); }

/** Call a method on a foreign service without letting it throw into gameplay. */
export function call(obj, name, ...args) {
  if (!obj) return undefined;
  try {
    const f = obj[name];
    if (typeof f !== 'function') return undefined;
    const r = f.apply(obj, args);
    if (r && typeof r.catch === 'function') r.catch((e) => warnOnce(name, `${name}() rejected:`, e?.message || e));
    return r;
  } catch (e) { warnOnce(name, `${name}() failed:`, e?.message || e); return undefined; }
}
export const has = (obj, name) => { try { return !!obj && typeof obj[name] === 'function'; } catch { return false; } };
export function prop(obj, ...names) {
  if (!obj) return undefined;
  for (const n of names) {
    try { const v = obj[n]; if (v !== undefined && v !== null) return v; } catch {}
  }
  return undefined;
}
/** Read a property that may be a getter-like function. */
export function val(obj, ...names) {
  for (const n of names) {
    let v = prop(obj, n);
    if (typeof v === 'function') v = call(obj, n);
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

export function store(key, value) {
  try {
    if (value === undefined) { const s = localStorage.getItem('hogwarts.gameplay.' + key); return s === null ? undefined : JSON.parse(s); }
    localStorage.setItem('hogwarts.gameplay.' + key, JSON.stringify(value));
  } catch {}
  return undefined;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pretty = (s) => String(s ?? '').replace(/^(ext:|room:)/, '').replace(/[_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().replace(/^./, (c) => c.toUpperCase());
export const hasCJK = (s) => /[\u3400-\u9fff]/.test(s || '');

export function fmtHour(h) {
  h = ((h % 24) + 24) % 24;
  let H = Math.floor(h), M = Math.round((h - H) * 60);
  if (M === 60) { M = 0; H = (H + 1) % 24; }
  return `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`;
}

/** Centripetal Catmull-Rom through 3D points; returns a sampler with arc-length parameterisation. */
export function makeSpline(points, { closed = false, samples = 24 } = {}) {
  const n = points.length, dim = points[0].length;
  if (n === 1) return { length: 0, at: () => points[0].slice(), atSeg: () => points[0].slice(), knots: [0] };
  const P = (i) => {
    if (closed) return points[((i % n) + n) % n];
    if (i < 0) return points[0].map((v, k) => 2 * v - points[1][k]);
    if (i >= n) return points[n - 1].map((v, k) => 2 * v - points[n - 2][k]);
    return points[i];
  };
  const segs = closed ? n : n - 1;
  const d = (a, b) => { let s = 0; for (let k = 0; k < Math.min(3, dim); k++) s += (a[k] - b[k]) ** 2; return Math.max(1e-3, Math.sqrt(Math.sqrt(s))); };
  const seg = [];
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    seg.push({ p0, p1, p2, p3, t0, t1, t2, t3 });
  }
  const atSeg = (i, u) => {
    i = clamp(i, 0, segs - 1);
    const { p0, p1, p2, p3, t0, t1, t2, t3 } = seg[i], t = t1 + (t2 - t1) * u, out = new Array(dim);
    for (let k = 0; k < dim; k++) {
      const a1 = ((t1 - t) * p0[k] + (t - t0) * p1[k]) / (t1 - t0);
      const a2 = ((t2 - t) * p1[k] + (t - t1) * p2[k]) / (t2 - t1);
      const a3 = ((t3 - t) * p2[k] + (t - t2) * p3[k]) / (t3 - t2);
      const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
      const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
      out[k] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
    }
    return out;
  };
  const table = [0], knots = [0];
  let acc = 0, prev = atSeg(0, 0);
  for (let i = 0; i < segs; i++) {
    for (let j = 1; j <= samples; j++) {
      const q = atSeg(i, j / samples);
      let s = 0; for (let k = 0; k < Math.min(3, dim); k++) s += (q[k] - prev[k]) ** 2;
      acc += Math.sqrt(s); table.push(acc); prev = q;
    }
    knots.push(acc);
  }
  /** Parameter in segment units for arc length fraction. */
  const param = (u) => {
    if (acc < 1e-6) return clamp(u, 0, 1) * segs;
    const target = clamp(u, 0, 1) * acc;
    let lo = 0, hi = table.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m] < target) lo = m; else hi = m; }
    const f = (target - table[lo]) / Math.max(1e-9, table[hi] - table[lo]);
    return (lo + f) / samples;
  };
  const atParam = (s) => { const i = Math.min(segs - 1, Math.max(0, Math.floor(s))); return atSeg(i, clamp(s - i, 0, 1)); };
  return { length: acc, knots, segs, param, atParam, atSeg, at: (u) => atParam(param(u)) };
}

/** Orthonormal basis matrix (column major) from forward (-Z) and up hint. */
export function basisMatrix(pos, fwd, upHint, roll = 0, o = new Float32Array(16)) {
  const z = v3.scale(v3.norm(fwd), -1);
  let x = v3.cross(upHint, z);
  if (v3.len(x) < 1e-5) x = v3.cross([0, 0, 1], z);
  x = v3.norm(x);
  let y = v3.cross(z, x);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    const nx = v3.add(v3.scale(x, c), v3.scale(y, -s)), ny = v3.add(v3.scale(y, c), v3.scale(x, s));
    x = nx; y = ny;
  }
  o[0] = x[0]; o[1] = x[1]; o[2] = x[2]; o[3] = 0;
  o[4] = y[0]; o[5] = y[1]; o[6] = y[2]; o[7] = 0;
  o[8] = z[0]; o[9] = z[1]; o[10] = z[2]; o[11] = 0;
  o[12] = pos[0]; o[13] = pos[1]; o[14] = pos[2]; o[15] = 1;
  return o;
}
