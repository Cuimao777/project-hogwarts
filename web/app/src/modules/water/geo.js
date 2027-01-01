// Procedural modelling helpers.
import { v3, noise2, m4 } from '../../engine/math.js';

export function n3(x, y, z, s = 0) {
  // cheap 3D noise from skewed 2D lookups
  return (noise2(x + z * 0.71, y - z * 0.37, s) + noise2(y * 1.13 + 31.7 + x * 0.29, z * 0.97 - x * 0.53, s + 7)) * 0.75;
}
export function fbm3(x, y, z, oct = 4, s = 0) {
  let a = 0.5, f = 1, r = 0, n = 0;
  for (let i = 0; i < oct; i++) { r += a * n3(x * f, y * f, z * f, s + i * 13); n += a; a *= 0.5; f *= 2.07; }
  return r / n;
}

const icoCache = new Map();
export function icosphere(sub) {
  if (icoCache.has(sub)) return icoCache.get(sub);
  const t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v3.norm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 6, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [9, 5, 2], [4, 11, 5], [2, 10, 11], [6, 4, 10], [8, 9, 6]];
  for (let s = 0; s < sub; s++) {
    const mid = new Map(), nf = [];
    const m = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let i = mid.get(k); if (i === undefined) { i = V.length; V.push(v3.norm(v3.add(V[a], V[b]))); mid.set(k, i); } return i; };
    for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = nf;
  }
  // ensure outward winding
  const [a, b, c] = F[0].map((i) => V[i]);
  if (v3.dot(v3.cross(v3.sub(b, a), v3.sub(c, a)), a) < 0) F = F.map(([p, q, r]) => [p, r, q]);
  const r = { V, F }; icoCache.set(sub, r); return r;
}

/** Emit an indexed blob. fn(dir) -> position; attr(p, n, dir) may set pen state. */
export function blob(b, sub, fn, attr) {
  const { V, F } = icosphere(sub);
  const P = V.map(fn), N = P.map(() => [0, 0, 0]);
  for (const [i, j, k] of F) {
    const n = v3.cross(v3.sub(P[j], P[i]), v3.sub(P[k], P[i]));
    for (const q of [i, j, k]) { N[q][0] += n[0]; N[q][1] += n[1]; N[q][2] += n[2]; }
  }
  const base = b.vcount;
  for (let i = 0; i < P.length; i++) {
    const n = v3.len(N[i]) > 1e-14 ? v3.norm(N[i]) : V[i], p = P[i];
    if (attr) attr(p, n, V[i]);
    b.vertex(p[0], p[1], p[2], n[0], n[1], n[2], p[0] + p[2] * 0.5, p[1] + p[2] * 0.3);
  }
  for (const [i, j, k] of F) b.tri(base + i, base + j, base + k);
}

/** Weathered boulder of roughly unit radius. */
export function rock(b, R, sub, { sx = 1, sy = 0.7, sz = 0.85, rough = 0.25, cuts = 5, at = [0, 0, 0], scale = 1, yaw = 0 } = {}) {
  const seed = R.int(1, 9999), planes = [];
  for (let i = 0; i < cuts; i++) planes.push([v3.norm([R.range(-1, 1), R.range(-0.3, 1), R.range(-1, 1)]), R.range(0.62, 0.85)]);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const sc = Array.isArray(scale) ? scale : [scale, scale, scale];
  blob(b, sub, (d) => {
    let r = 1 + fbm3(d[0] * 1.3, d[1] * 1.3, d[2] * 1.3, sub > 1 ? 4 : 2, seed) * rough * 1.6;
    for (const [n, o] of planes) { const k = v3.dot(d, n); if (k > 0.05) { const lim = o / k; const h = Math.max(0.08 - Math.abs(r - lim), 0) / 0.08; r = Math.min(r, lim) - h * h * 0.02; } }
    if (sub > 2) r += (Math.abs(n3(d[0] * 5, d[1] * 5, d[2] * 5, seed)) - 0.2) * 0.05;
    let x = d[0] * r * sx * sc[0], y = d[1] * r * sy * sc[1], z = d[2] * r * sz * sc[2];
    if (y < -0.3 * sy * sc[1]) y = -0.3 * sy * sc[1] + (y + 0.3 * sy * sc[1]) * 0.5;
    return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
  }, (p, n) => { b.ao(0.45 + 0.55 * Math.min(1, Math.max(0, (p[1] - at[1]) / (sy * sc[1]) * 1.5 + 0.5))); });
  b.ao(1);
}

/** Rounded, chipped block (superellipsoid) centred at c with half extents h. */
export function stone(b, c, h, { sub = 2, round = 0.35, rough = 0.06, seed = 1, yaw = 0, tilt = [0, 0], taper = 0, M = null } = {}) {
  const m = M || m4.compose(c, [tilt[0], yaw, tilt[1]]);
  const e = round;
  const sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const mn = Math.min(h[0], h[1], h[2]);
  blob(b, sub, (d) => {
    // map sphere to rounded box
    const l = Math.pow(Math.abs(d[0]) ** (2 / e) + Math.abs(d[1]) ** (2 / e) + Math.abs(d[2]) ** (2 / e), e / 2);
    let p = [d[0] / l, d[1] / l, d[2] / l];
    void sp;
    const k = 1 - taper * (p[1] * 0.5 + 0.5);
    const q = [p[0] * h[0] * k, p[1] * h[1], p[2] * h[2] * k];
    const nz = fbm3(q[0] * 1.7 + seed, q[1] * 1.7, q[2] * 1.7, sub > 1 ? 3 : 1, seed) * rough * Math.max(mn, 0.3) * 3;
    const w = [q[0] + d[0] * nz, q[1] + d[1] * nz, q[2] + d[2] * nz];
    return m4.transformPoint(m, w);
  }, (p, n, d) => b.ao(0.6 + 0.4 * Math.min(1, d[1] * 0.5 + 0.7)));
  b.ao(1);
}

/** Box with chamfered edges. */
export function bevelBox(b, cx, cy, cz, sx, sy, sz, bev = 0.01, grain = 0) {
  const h = [sx / 2, sy / 2, sz / 2], c = [cx, cy, cz];
  bev = Math.min(bev, h[0] * 0.9, h[1] * 0.9, h[2] * 0.9);
  const P = (s, ax) => { const p = [0, 1, 2].map((i) => c[i] + s[i] * (i === ax ? h[i] : h[i] - bev)); return p; };
  const uv = (p, ax) => { const o = [0, 1, 2].filter((i) => i !== ax); const g = o.includes(grain) ? grain : o[0], w = o.find((i) => i !== g); return [p[g] - c[g] + 7.3 * (cx + cz), p[w] - c[w] + 3.1 * cy]; };
  const quad = (q, ax) => {
    const n = v3.cross(v3.sub(q[1], q[0]), v3.sub(q[2], q[0]));
    const mid = v3.scale(v3.add(v3.add(q[0], q[1]), v3.add(q[2], q[3])), 0.25);
    if (v3.dot(n, v3.sub(mid, c)) < 0) q = [q[3], q[2], q[1], q[0]];
    b.quad(q[0], q[1], q[2], q[3], q.map((p) => uv(p, ax)));
  };
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const [u, v] = [0, 1, 2].filter((i) => i !== ax);
    quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const s = [0, 0, 0]; s[ax] = sg; s[u] = i; s[v] = j; return P(s, ax); }), ax);
  }
  if (bev <= 0) return;
  for (let ax = 0; ax < 3; ax++) {
    const [u, v] = [0, 1, 2].filter((i) => i !== ax);
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[ax] = -1; s1[ax] = 1; s0[u] = s1[u] = i; s0[v] = s1[v] = j;
      quad([P(s0, u), P(s1, u), P(s1, v), P(s0, v)], u);
    }
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
    const s = [i, j, k]; let t = [P(s, 0), P(s, 1), P(s, 2)];
    const n = v3.cross(v3.sub(t[1], t[0]), v3.sub(t[2], t[0]));
    if (v3.dot(n, s) < 0) t = [t[0], t[2], t[1]];
    b.triangle(t[0], t[1], t[2]);
  }
}

/** Beam between two points with chamfer. */
export function beam(b, p, q, w, h, bev = 0.006, up = [0, 1, 0]) {
  const d = v3.sub(q, p), L = v3.len(d); if (L < 1e-5) return;
  const x = v3.scale(d, 1 / L);
  let u = Math.abs(v3.dot(x, up)) > 0.98 ? [1, 0, 0] : up;
  const z = v3.norm(v3.cross(x, u)), y = v3.cross(z, x), c = v3.lerp(p, q, 0.5);
  b.push(new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, c[0], c[1], c[2], 1]));
  bevelBox(b, 0, 0, 0, L, h, w, bev, 0);
  b.pop();
}

/**
 * Sweep a 2D profile [[a,b],...] along a path. frame(i, T) -> [A, B] axes (A x B should ~ T or handled by auto winding).
 * Closed profile if close=true. Smooth along the path, hard or smooth across.
 */
export function sweep(b, path, prof, { up = [0, 1, 0], close = true, smooth = false, scale = null, caps = true, frame = null, onRing = null } = {}) {
  const n = path.length, m = prof.length;
  const T = [], A = [], B = [], len = [0];
  let prevA = null;
  for (let i = 0; i < n; i++) {
    const t = v3.norm(v3.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    let a, bb;
    if (frame) [a, bb] = frame(i, t);
    else {
      const ref = prevA || (Math.abs(v3.dot(t, up)) > 0.95 ? [1, 0, 0] : v3.cross(up, t));
      a = v3.norm(v3.mad(ref, t, -v3.dot(ref, t))); bb = v3.cross(t, a);
      prevA = a;
    }
    T.push(t); A.push(a); B.push(bb);
    if (i) len.push(len[i - 1] + v3.dist(path[i], path[i - 1]));
  }
  let area = 0; for (let i = 0; i < m; i++) { const p = prof[i], q = prof[(i + 1) % m]; area += p[0] * q[1] - q[0] * p[1]; }
  const hand = v3.dot(v3.cross(A[0], B[0]), T[0]) >= 0 ? 1 : -1;
  const flip = (area > 0 ? 1 : -1) * hand < 0;
  const pt = (i, k) => { const s = scale ? scale(i / (n - 1), i) : 1; const sx = Array.isArray(s) ? s[0] : s, sy = Array.isArray(s) ? s[1] : s; const p = prof[k % m]; return v3.mad(v3.mad(path[i], A[i], p[0] * sx), B[i], p[1] * sy); };
  const segs = close ? m : m - 1;
  const per = [0]; for (let k = 0; k < segs; k++) { const p = prof[k], q = prof[(k + 1) % m]; per.push(per[k] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const en = (k) => { const p = prof[k % m], q = prof[(k + 1) % m]; const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; const s = area > 0 ? 1 : -1; return [(dy / l) * s, (-dx / l) * s]; };
  const wn = (i, e) => v3.norm(v3.add(v3.scale(A[i], e[0]), v3.scale(B[i], e[1])));
  const emitQ = (a, b2, c, d) => { if (flip) b.quadIdx(a, d, c, b2); else b.quadIdx(a, b2, c, d); };
  // quad order (i,k) (i,k+1) (i+1,k+1) (i+1,k): cross(edge, T). For CCW profile in right-handed (A,B,T) this faces outward.
  if (smooth) {
    const base = b.vcount;
    for (let i = 0; i < n; i++) {
      if (onRing) onRing(i / (n - 1), i);
      for (let k = 0; k <= segs; k++) {
        const e0 = en(close ? (k + m - 1) % m : Math.max(0, k - 1)), e1 = en(close ? k % m : Math.min(segs - 1, k));
        const nn = wn(i, [e0[0] + e1[0], e0[1] + e1[1]]), p = pt(i, k);
        b.vertex(p[0], p[1], p[2], nn[0], nn[1], nn[2], len[i], per[k]);
      }
    }
    const W = segs + 1;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < segs; k++) { const a = base + i * W + k; emitQ(a, a + 1, a + W + 1, a + W); }
  } else {
    for (let k = 0; k < segs; k++) {
      const base = b.vcount, e = en(k);
      for (let i = 0; i < n; i++) {
        if (onRing) onRing(i / (n - 1), i);
        const nn = wn(i, e), p = pt(i, k), q = pt(i, k + 1);
        b.vertex(p[0], p[1], p[2], nn[0], nn[1], nn[2], len[i], per[k]);
        b.vertex(q[0], q[1], q[2], nn[0], nn[1], nn[2], len[i], per[k + 1]);
      }
      for (let i = 0; i < n - 1; i++) { const a = base + i * 2; emitQ(a, a + 1, a + 3, a + 2); }
    }
  }
  if (caps && close) for (const i of [0, n - 1]) {
    const pts = prof.map((_, k) => pt(i, k));
    const out = i === 0 ? v3.scale(T[0], -1) : T[n - 1];
    const nn = v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0]));
    if (v3.dot(nn, out) < 0) pts.reverse();
    b.polygon(pts);
  }
}
export const circle = (r, n = 8, ry = r) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * ry]);
export const rrect = (w, h, r = Math.min(w, h) * 0.25) => { const x = w / 2, y = h / 2; return [[x, -y + r], [x, y - r], [x - r, y], [-x + r, y], [-x, y - r], [-x, -y + r], [-x + r, -y], [x - r, -y]]; };

export function spline(pts, n = 16) {
  const out = [], L = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * L, k = Math.min(L - 1, Math.floor(f)), u = f - k;
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(L, k + 2)];
    out.push(p1.map((_, j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u * u * u)));
  }
  return out;
}
