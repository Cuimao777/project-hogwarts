// Shared modelling and interaction helpers for the classes2 pack.
import './mats.js';
import { Geo, TAU, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, hashString, scaleProf, PROFILES, opening, shift, archPts, archFn, offset2, W_CASTLE } from '../../lib.js';
import { full, ART } from './layers.js';
export { Geo, TAU, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, scaleProf, PROFILES, opening, shift, archPts, archFn, offset2, ART };

export const PI = Math.PI, HP = Math.PI / 2;
export const AMBER = [1.0, 0.62, 0.32], WARM = [1.0, 0.7, 0.45], FIRE = [1.0, 0.5, 0.22], MOON = [0.5, 0.65, 1.0];
export const c2 = (n) => 'classes2_' + n;
export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const yawOut = (a) => Math.atan2(Math.cos(a), Math.sin(a));
export const yawIn = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
export const jit = (r, a) => (r() - 0.5) * 2 * a;

// ------------------------------------------------------------------ noise
export function noise(x, y, s = 0) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) * 2 - 1;
}
export const fbm = (x, y, s = 0) => noise(x, y, s) * 0.6 + noise(x * 2.1 + 5, y * 2.1 + 3, s + 1) * 0.28 + noise(x * 4.3, y * 4.3, s + 2) * 0.12;

// ------------------------------------------------------------------ cached stamps
const cache = new Map();
export function tpl(key, fn, lod = 0) {
  const k = key + ':' + lod; let g = cache.get(k);
  if (!g) { g = new Geo(512, { lod, rng: rng(hashString(key)) }); fn(g, g.R); cache.set(k, g); }
  return g;
}
export function put(g, src, x, y, z, rot = 0, s = 1, tint) { if (g.dry) return g; g.push(m4.compose([x, y, z], rot, s)); g.stamp(src, tint || [1, 1, 1]); return g.pop(); }
/** Stamp a cached template. */
export const st = (g, key, fn, x, y, z, rot = 0, s = 1, tint) => (g.dry ? g : put(g, tpl(key, fn, g.lod), x, y, z, rot, s, tint));

// ------------------------------------------------------------------ painted art mapping
const R4 = (r) => (typeof r === 'string' ? full(r) : r);
/** Packed uv for a point (u,v in 0..1) inside an art rect. */
export const auv = (r, u, v) => { r = R4(r); return [r[0] * 4 + 1 + lerp(r[1], r[3], u), lerp(r[2], r[4], v)]; };
/** Quad showing an art rect. Corners: bottom-left, bottom-right, top-right, top-left. */
export function artQ(g, r, a, b, c, d, n) { r = R4(r); return g.face(a, b, c, d, n, [auv(r, 0, 0), auv(r, 1, 0), auv(r, 1, 1), auv(r, 0, 1)]); }
export const artV = (g, r, x0, y0, x1, y1, z = 0) => artQ(g, r, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1]);
/** Horizontal art, top of the picture toward -z. */
export const artH = (g, r, x0, z0, x1, z1, y = 0) => artQ(g, r, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0]);
export function artDiscV(g, r, x, y, z, rad, seg = 32) {
  r = R4(r); const c = auv(r, 0.5, 0.5), b = g.vertex(x, y, z, 0, 0, 1, c[0], c[1]);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, u = Math.cos(a), v = Math.sin(a), t = auv(r, 0.5 + u * 0.5, 0.5 + v * 0.5); g.vertex(x + u * rad, y + v * rad, z, 0, 0, 1, t[0], t[1]); }
  for (let i = 0; i < seg; i++) g.tri(b, b + 1 + i, b + 2 + i);
  return g;
}
export function artDiscH(g, r, x, y, z, rad, seg = 32, rot = 0) {
  r = R4(r); const c = auv(r, 0.5, 0.5), b = g.vertex(x, y, z, 0, 1, 0, c[0], c[1]);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, u = Math.cos(a), v = Math.sin(a), t = auv(r, 0.5 + Math.cos(a + rot) * 0.5, 0.5 + Math.sin(a + rot) * 0.5); g.vertex(x + u * rad, y, z - v * rad, 0, 1, 0, t[0], t[1]); }
  for (let i = 0; i < seg; i++) g.tri(b, b + 1 + i, b + 2 + i);
  return g;
}
/** Polygon in XY filled with art stretched over its bounds (or box). */
export function artFill(g, r, pts, z = 0, box) {
  r = R4(r);
  let [x0, y0, x1, y1] = box || [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  return g.fill(pts, z, 1, (p) => auv(r, clamp((p[0] - x0) / (x1 - x0), 0, 1), clamp((p[1] - y0) / (y1 - y0), 0, 1)));
}

// ------------------------------------------------------------------ primitives
export const zAxis = (g, x, y, z, fn, s = 1) => g.in(x, y, z, [HP, 0, 0], fn, s);
export const xAxis = (g, x, y, z, fn, s = 1) => g.in(x, y, z, [0, 0, -HP], fn, s);
export const ringV = (g, x, y, z, R, r, seg = 20, tseg = 5, yaw = 0) => g.in(x, y, z, [HP, yaw, 0], () => g.torus(0, 0, 0, R, r, seg, tseg));
export const discV = (g, x, y, z, r, seg = 16) => g.in(x, y, z, [HP, 0, 0], () => g.disc(0, 0, 0, r, seg));
/** Solid annulus around Y. */
export function ringY(g, r0, r1, y0, y1, seg = 32, bev = 0, o = {}) {
  const b = Math.min(bev, (r1 - r0) * 0.4, (y1 - y0) * 0.4);
  const p = b > 0 && !g.lod ? [[r0 + b, y0], [r1 - b, y0], [r1, y0 + b], [r1, y1 - b], [r1 - b, y1], [r0 + b, y1], [r0, y1 - b], [r0, y0 + b], [r0 + b, y0]] : [[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]];
  return g.lathe(p, { seg, crease: 30, ...o });
}
export const ringZ = (g, r0, r1, z0, z1, seg = 32, bev = 0, o = {}) => g.in(0, 0, 0, [HP, 0, 0], () => ringY(g, r0, r1, z0, z1, seg, bev, o));
export function annY(g, r0, r1, y, seg = 48, cx = 0, cz = 0, a0 = 0, a1 = TAU) {
  const b = g.vcount;
  for (let i = 0; i <= seg; i++) { const a = lerp(a0, a1, i / seg), c = Math.cos(a), s = Math.sin(a); g.vertex(cx + c * r0, y, cz + s * r0, 0, 1, 0, c * r0, s * r0); g.vertex(cx + c * r1, y, cz + s * r1, 0, 1, 0, c * r1, s * r1); }
  for (let i = 0; i < seg; i++) { const k = b + i * 2; g.quadIdx(k, k + 2, k + 3, k + 1); }
  return g;
}
/** Ellipsoid. */
export function ell(g, x, y, z, rx, ry, rz, seg = 10, rot = 0) {
  const rings = Math.max(3, Math.round(g.seg(seg) / 2)), p = [];
  for (let i = 0; i <= rings; i++) { const a = -HP + (PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a), Math.sin(a)]); }
  return g.in(x, y, z, rot, () => g.lathe(p, { seg, smooth: true }), [rx, ry, rz]);
}
/** Tapered tube through smoothed control points. */
export function limb(g, pts, r0, r1 = r0, seg = 6, n = 3) {
  const path = n > 1 && pts.length > 2 ? smooth(pts, g.lod ? Math.max(1, n >> 1) : n) : pts;
  return g.tube(path, typeof r0 === 'function' ? r0 : (t) => lerp(r0, r1, t), { seg });
}
/**
 * Lofted body along a path. secs: [[x,y,z, rw, rh], ...]. Cross-sections are ellipses; `up` hints the rh axis.
 * o: {seg, n (subdiv), col(t, a) -> tint, cap}
 */
export function loft(g, secs, o = {}) {
  if (g.dry) return g;
  const seg = g.seg(o.seg || 10, 4), n = g.lod ? Math.max(1, (o.n || 3) >> 1) : o.n || 3;
  const P = n > 1 ? smooth(secs, n) : secs, N = P.length, up = o.up || [0, 1, 0];
  const base = g.vcount, keep = g.tint;
  let acc = 0;
  const F = [];
  for (let i = 0; i < N; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)];
    const T = v3.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    let S = v3.cross(T, up); if (v3.len(S) < 1e-3) S = F.length ? F[i - 1][1] : v3.cross(T, [0, 0, 1]); S = v3.norm(S);
    const U = v3.cross(S, T); F.push([T, S, U]);
  }
  for (let i = 0; i < N; i++) {
    const p = P[i], [T, S, U] = F[i], rw = Math.max(0, p[3]), rh = Math.max(0, p[4] ?? p[3]);
    if (i) acc += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]);
    const q0 = P[Math.max(0, i - 1)], q1 = P[Math.min(N - 1, i + 1)], dl = Math.hypot(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]) || 1;
    const slope = ((Math.max(0, q1[3]) + Math.max(0, q1[4] ?? q1[3])) - (Math.max(0, q0[3]) + Math.max(0, q0[4] ?? q0[3]))) * 0.5 / dl;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU, c = Math.cos(a), sn = Math.sin(a);
      const k = o.mod ? o.mod(i / (N - 1), a) : 1;
      const x = p[0] + (S[0] * c * rw + U[0] * sn * rh) * k, y = p[1] + (S[1] * c * rw + U[1] * sn * rh) * k, z = p[2] + (S[2] * c * rw + U[2] * sn * rh) * k;
      const ew = Math.max(rw, 1e-4), eh = Math.max(rh, 1e-4);
      let nx = (S[0] * c) / ew + (U[0] * sn) / eh, ny = (S[1] * c) / ew + (U[1] * sn) / eh, nz = (S[2] * c) / ew + (U[2] * sn) / eh;
      const l = Math.hypot(nx, ny, nz) || 1; nx = nx / l - T[0] * slope; ny = ny / l - T[1] * slope; nz = nz / l - T[2] * slope;
      if (o.col) g.c(o.col(i / (N - 1), sn, c));
      g.vertex(x, y, z, nx, ny, nz, (s / seg) * 0.6, acc);
    }
  }
  if (o.col) g.c(keep);
  // S x U = -T, so wind against the angle
  const W = seg + 1;
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * W + s; g.quadIdx(a, a + W, a + W + 1, a + 1); }
  return g;
}
/** Turned part. */
const TURN = {
  bal: [[1.2, 0], [1.2, 0.08], [0.8, 0.12], [1.35, 0.3], [1.1, 0.42], [0.6, 0.7], [0.75, 0.82], [1.1, 0.86], [0.8, 0.9], [1, 1]],
  leg: [[0.7, 0], [0.9, 0.05], [0.65, 0.1], [0.85, 0.55], [1.3, 0.68], [0.85, 0.76], [1.2, 0.8], [0.95, 0.84], [1.1, 1]],
  col: [[1.5, 0], [1.5, 0.06], [1.1, 0.1], [1.3, 0.14], [1, 0.18], [0.9, 0.86], [1.2, 0.9], [1.5, 1]],
  finial: [[1, 0], [0.6, 0.15], [1.1, 0.35], [1, 0.5], [0.4, 0.65], [0.5, 0.75], [0, 1]],
  knob: [[0.5, 0], [0.5, 0.3], [1, 0.6], [0.8, 0.9], [0, 1]],
  vase: [[1.3, 0], [1.3, 0.05], [0.7, 0.12], [1.4, 0.35], [1.2, 0.5], [0.55, 0.72], [0.6, 0.9], [1.2, 1]],
  drop: [[0, 0], [0.5, 0.25], [0.4, 0.35], [1, 0.5], [1.1, 0.65], [0.6, 0.85], [1, 1]],
};
export function turned(g, x, y, z, h, r, kind = 'bal', seg = 8) {
  let K = TURN[kind]; if (g.lod && K.length > 6) K = K.filter((_, i) => i % 2 === 0 || i === K.length - 1);
  return g.lathe(K.map(([a, b]) => [a * r, b * h]), { x, y, z, seg });
}
export const finial = (g, x, y, z, h = 0.2, r = 0.04, seg = 8) => turned(g, x, y, z, h, r, 'finial', seg);
export const knob = (g, x, y, z, r = 0.018) => zAxis(g, x, y, z, () => turned(g, 0, 0, 0, r * 1.6, r, 'knob', 6));

/** Moulded rectangular frame around [x0,x1]x[y0,y1] in XY, growing outward. */
export function frame(g, x0, y0, x1, y1, z, w = 0.06, d = 0.04) {
  const pts = [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  const prof = g.lod ? [[0, 0], [d, w * 0.5], [0, w]] : [[0, 0], [d * 0.6, w * 0.08], [d * 0.7, w * 0.25], [d * 0.55, w * 0.4], [d, w * 0.7], [d * 0.9, w * 0.9], [0, w]];
  return g.sweep(pts.map((p) => [p[0], p[1], z]), prof, { side: [0, 0, 1], center: [-d, w / 2], loop: true, crease: 50 });
}
/** Raised and fielded panel on a +Z face. */
export function panel(g, cx, cy, z, w, h, d = 0.02) {
  g.bb(cx, cy, z + d * 0.25, w, h, d * 0.7, d * 0.3);
  if (!g.lod && w > 0.18 && h > 0.18) g.bb(cx, cy, z + d * 0.6, w - 0.1, h - 0.1, d * 0.8, d * 0.4);
}
/** Moulding around the front and sides of a box with back at z0. */
export function wrapMould(g, hw, z0, z1, y, prof, d, h, all = false, cx = 0) {
  const pts = all ? [[cx - hw, z0], [cx - hw, z1], [cx + hw, z1], [cx + hw, z0], [cx - hw, z0]] : [[cx - hw, z0], [cx - hw, z1], [cx + hw, z1], [cx + hw, z0]];
  return g.mouldPath(pts, y, prof, d, h, { loop: all });
}
/** Flat stroke in XY. */
export function stroke(g, pts, w, z = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2, ex = (dx / l) * w * 0.3, ey = (dy / l) * w * 0.3;
    g.face([a[0] - nx - ex, a[1] - ny - ey, z], [b[0] - nx + ex, b[1] - ny + ey, z], [b[0] + nx + ex, b[1] + ny + ey, z], [a[0] + nx - ex, a[1] + ny - ey, z], [0, 0, 1]);
  }
}
export const circ = (cx, cy, r, n = 24, a0 = 0, a1 = TAU, ry = r) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
export function topAt(pts, x) { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; }
/** Outline of a window as the shell cuts it. */
export function winOut(R, w) {
  let shape = R.style.winShape || w.shape; if (shape === 'gothic' && w.h / w.w < 1.35) shape = 'drop'; if (shape === 'lancet' && w.h / w.w < 2) shape = 'gothic';
  const grow = w.see && W_CASTLE.on ? 0.12 : 0, ww = w.w + grow * 2, hh = Math.min(w.h + grow, R.h - w.sill - 0.05);
  const pts = opening(shape, ww, hh, 7, hh * (shape === 'lancet' ? 0.6 : 0.55));
  return { pts, w: ww, h: hh, spring: pts.length > 4 ? pts[1][1] : hh, shape, sill: w.sill, top: w.sill + hh };
}
/** Intervals of [a,b] not covered by cuts. */
export function spans(a, b, cuts, min = 0.1) {
  const out = []; let t = a;
  for (const [c, d] of cuts.slice().sort((p, q) => p[0] - q[0])) { if (c > t) out.push([t, Math.min(c, b)]); t = Math.max(t, d); if (t >= b) break; }
  if (t < b) out.push([t, b]);
  return out.filter(([p, q]) => q - p >= min);
}

/** Multiply vertex colours since `from`. fn(x,y,z) in output space -> k. */
export function shade(g, from, fn) {
  if (g.dry) return; const f = g.f32, w = g.u32;
  for (let i = from; i < g.vcount; i++) { const o = i << 4, k = clamp(fn(f[o], f[o + 1], f[o + 2]), 0, 1), c = w[o + 10]; w[o + 10] = (((c & 255) * k) | ((((c >> 8) & 255) * k) << 8) | ((((c >> 16) & 255) * k) << 16) | (c & 0xff000000)) >>> 0; }
}
/** Bake a vertical AO gradient (in the current frame) into vertices since `from`. */
export function aoGrad(g, from, y0, y1, a0 = 0.6, a1 = 1) { if (g.dry) return; const b = g.xf(0, 0, 0)[1]; g.shadeAO(from, (x, y) => lerp(a0, a1, clamp((y - b - y0) / (y1 - y0), 0, 1))); }

// ------------------------------------------------------------------ cloth
export function cloth(g, x0, x1, y0, y1, z, o = {}) {
  const w = x1 - x0, folds = o.folds || Math.max(3, Math.round(w / 0.22)), amp = o.amp ?? 0.05, ph = o.ph ?? 1.7;
  const nu = o.nu || folds * (g.lod ? 2 : 4), nv = o.nv || 6;
  const F = (u, v) => Math.sin(u * folds * TAU + ph + v * 0.8) * 0.7 + Math.sin(u * folds * 1.63 * TAU + ph * 2.1) * 0.3;
  return g.surf(nu, nv, (u, v) => {
    const k = o.gather ? o.gather(v) : 1, an = o.anchor ?? 0.5;
    const x = x0 + w * (an + (u - an) * k), y = lerp(y0 + (o.hem ? o.hem(u) : 0), y1, v);
    return [x, y, z + F(u, v) * amp * (1.25 - 0.5 * v) / Math.max(0.55, k) + (o.bulge || 0) * Math.sin(v * PI)];
  }, { facing: [0, 0, 1], twoSided: !!o.twoSided, su: w * 1.2, sv: y1 - y0, uv: o.uv, ao: (u, v) => 0.62 + 0.38 * (0.5 + 0.5 * F(u, v)) });
}
/** Cloth runner laid over a table along local x, hanging `drop` at both ends. */
export function runnerX(g, hw, y, width, drop, z = 0) {
  const e = 0.01, prof = [[-hw - e, y - drop], [-hw - e, y - drop * 0.5], [-hw - e, y - 0.01], [-hw, y + 0.004], [hw, y + 0.004], [hw + e, y - 0.01], [hw + e, y - drop * 0.5], [hw + e, y - drop]];
  let acc = 0; const A = [0]; for (let i = 1; i < prof.length; i++) { acc += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); A.push(acc); }
  return g.surf(prof.length - 1, 4, (u, v) => { const i = Math.round(u * (prof.length - 1)), p = prof[i], hang = i < 2 || i > 5 ? 1 : 0; return [p[0] + Math.sign(p[0]) * hang * (0.012 + 0.012 * Math.sin(v * 12)), p[1], z + (v - 0.5) * width]; },
    { facing: [0, 1, 0], twoSided: true, uv: (u, v) => [A[Math.round(u * (prof.length - 1))], v * width] });
}
export function tassel(g, x, y, z, s = 1) { st(g, 'tassel', (q) => { q.m(c2('fringe')); q.lathe([[0.035, -0.16], [0.03, -0.1], [0.014, -0.05], [0.022, -0.03], [0.012, -0.01], [0.004, 0]], { seg: 6 }); }, x, y, z, 0, s); }

// ------------------------------------------------------------------ books & paper
export const LEATHERS = [[0.36, 0.07, 0.05], [0.09, 0.17, 0.1], [0.09, 0.11, 0.22], [0.3, 0.17, 0.07], [0.42, 0.3, 0.14], [0.14, 0.09, 0.06], [0.24, 0.1, 0.12], [0.2, 0.12, 0.06]];
export function books(g, x0, x1, y, z, hMax = 0.3, o = {}) {
  const R = g.R; let x = x0 + 0.005; const cols = o.cols || LEATHERS;
  while (x < x1 - 0.05) {
    const roll = R();
    if (roll < (o.stacks ?? 0.07) && x1 - x > 0.4) {
      let yy = y; const n = 2 + ((R() * 4) | 0), w = 0.2 + R() * 0.08;
      for (let i = 0; i < n && yy < y + hMax - 0.06; i++) { const t = 0.035 + R() * 0.03, ww = w - R() * 0.04, ox = x + 0.02 + R() * 0.03; g.m('leather').c(mul(R.pick(cols), 0.8 + R() * 0.3)); g.bx(ox, yy, z - 0.18, ox + ww, yy + t - 0.003, z - R() * 0.02, 'yz'); yy += t; }
      x += w + 0.06; continue;
    }
    if (roll > 0.98) { x += 0.08 + R() * 0.1; continue; }
    const run = 1 + ((R() * (R() < 0.45 ? 7 : 2)) | 0), base = R.pick(cols), hh = hMax * (0.7 + R() * 0.3), tt = 0.03 + R() * 0.04, zf = z - R() * 0.03;
    for (let i = 0; i < run && x < x1 - 0.05; i++) {
      const t = Math.min(tt * (0.85 + R() * 0.3), x1 - x), h = hh * (0.97 + R() * 0.04), d = Math.min(0.24, h * 0.72);
      if (t < 0.015) break;
      g.m('leather').c(mul(base, 0.75 + R() * 0.35));
      const a = x + 0.002, b = x + t - 0.002, m = (a + b) / 2, e = Math.min(0.008, t * 0.2);
      if (o.fine && !g.lod) {
        g.face([a, y, zf - e], [m, y, zf], [m, y + h, zf], [a, y + h, zf - e], [-0.5, 0, 0.87]);
        g.face([m, y, zf], [b, y, zf - e], [b, y + h, zf - e], [m, y + h, zf], [0.5, 0, 0.87]);
        g.face([a, y, zf - d], [a, y, zf - e], [a, y + h, zf - e], [a, y + h, zf - d], [-1, 0, 0]);
        g.face([b, y, zf - d], [b, y, zf - e], [b, y + h, zf - e], [b, y + h, zf - d], [1, 0, 0]);
        g.face([a, y + h, zf - d], [b, y + h, zf - d], [b, y + h, zf - e * 0.5], [a, y + h, zf - e * 0.5], [0, 1, 0]);
        if (t > 0.035) { g.m(c2('gilt')).c(0.7); g.vrect(a + 0.004, y + h * 0.8, b - 0.004, y + h * 0.84, zf + 0.001); if (R() < 0.5) g.vrect(a + 0.004, y + h * 0.14, b - 0.004, y + h * 0.17, zf + 0.001); }
      } else g.bx(a, y, zf - d, b, y + h, zf, 'yz');
      x += t;
    }
  }
  g.c(1);
}
export function flatBook(g, w, t, d, col) {
  g.m('leather').c(col);
  g.bx(-w / 2, 0, -d / 2, w / 2, 0.006, d / 2, 'y'); g.bx(-w / 2, t - 0.006, -d / 2, w / 2, t, d / 2); g.bx(-w / 2, 0, -d / 2, -w / 2 + 0.012, t, d / 2, 'yY');
  g.m('pages').c(0.85).bx(-w / 2 + 0.012, 0.006, -d / 2 + 0.006, w / 2 - 0.006, t - 0.006, d / 2 - 0.006, 'yYx'); g.c(1);
}
export function bookStack(g, x, y, z, n = 4, s = 1, neat = 1) {
  const R = g.R; let yy = y;
  for (let i = 0; i < n; i++) { const w = (0.24 - i * 0.012 + R() * 0.03) * s, t = (0.035 + R() * 0.035) * s; g.in(x + jit(R, 0.015 * neat), yy, z + jit(R, 0.015 * neat), jit(R, 0.4 * neat), () => flatBook(g, w, t, w * 1.35, R.pick(LEATHERS))); yy += t; }
  return yy;
}
export function sheet(g, x, y, z, yaw, w = 0.21, d = 0.28, r) {
  g.in(x, y, z, yaw, () => { if (r) { g.m(c2('paper2')); artH(g, r, -w / 2, -d / 2, w / 2, d / 2, 0); } else { g.m('paper'); g.face([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0.003, -d / 2], [-w / 2, 0.001, -d / 2], [0, 1, 0], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]); } });
}
export function scrollG(g, x, y, z, yaw, len = 0.3, r = 0.028, tie = 'wool_red') {
  g.in(x, y + r, z, yaw, () => { g.m('parchment').c(0.9); g.rod([-len / 2, 0, 0], [len / 2, 0, 0], r, r, 7); if (tie) g.m(tie).c(1).rod([-0.012, 0, 0], [0.012, 0, 0], r * 1.08, r * 1.08, 7, false); g.c(1); });
}
export function quill(g, x, y, z, yaw = 0) {
  st(g, 'quill', (q) => {
    q.m('glass_dark').lathe([[0.035, 0], [0.04, 0.03], [0.02, 0.055], [0.022, 0.065], [0, 0.06]], { seg: 8 });
    q.in(0, 0.05, 0, [0.3, 0, -0.4], () => { q.m('feather').c(0.55, 0.5, 0.44); q.surf(2, 8, (u, v) => { const w = 0.034 * Math.pow(Math.sin(Math.min(1, v * 0.95 + 0.05) * PI), 0.6); return [(u - 0.35) * w, 0.07 + v * 0.19 + Math.abs(u - 0.35) * 0.02, v * v * 0.04 + Math.abs(u - 0.5) * 0.008]; }, { twoSided: true, facing: [0, 0, 1] }); q.rod([0, 0, 0], [0, 0.1, 0.003], 0.002, 0.002, 3, false); });
  }, x, y, z, yaw);
}

// ------------------------------------------------------------------ interaction glue
export function fxAt(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  return {
    p,
    sound(name, volume = 0.6) { try { W.ctx?.events.emit('audio:play', { name, position: p, volume }); } catch (e) { /* optional */ } },
    burst(kind, color, scale = 1, dy = 0) {
      const ctx = W.ctx; if (!ctx) return; const q = [p[0], p[1] + dy, p[2]];
      try {
        if (ctx.services?.get('magic')) ctx.events.emit('fx:burst', { kind, position: q, color, scale });
        else ctx.particles?.emit({ position: q, count: 40, speed: 1.0 * scale, velocity: [0, 0.8, 0], life: 1.8, size: 0.04, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], alphaEnd: 0, intensity: 2.5, gravity: -0.3, drag: 1.5, shape: 'spark', radius: 0.25 * scale });
      } catch (e) { /* optional */ }
    },
    emit(o) { try { W.ctx?.particles?.emit({ position: p, ...o }); } catch (e) { /* optional */ } },
    say(zh, en, secs = 5) { try { const ctx = W.ctx; if (ctx && !ctx.isCapture) ctx.services?.get('gameplay')?.subtitle?.([zh, en], secs); } catch (e) { /* optional */ } },
  };
}
export function spriteI(W, s, i) { if (!s || Math.abs(s.i - i) < 0.01) return; s.i = i; W.R?.writeSprite(s); }
/** Drive per-mover emissive gain for custom additive materials. */
export function moverGain(m, k) { if (m.batch && Math.abs((m._g ?? -1) - k) > 0.01) { m._g = k; m.batch.setParams(0, m.cell.slot, 1, k, 0); } }
export function moverVis(m, v) { if (m.setVisible && m._v !== v) { m._v = v; m.setVisible(v); } }
export const follow = (cur, target, dt, k = 3) => cur + (target - cur) * (1 - Math.exp(-k * dt));
export const approach = (cur, target, dt, rate) => cur + clamp(target - cur, -dt * rate, dt * rate);

/** Tighten lights into pools. */
export function pooled(def, kr = 0.8, ki = 1.2, vol = 0.2) {
  const build = def.build;
  return { ...def, build(R) {
    const Lf = R.light;
    R.light = function (x, y, z, o = {}) {
      const i = o.i ?? 12, r = o.r ?? clamp(4 + i * 0.45, 3, 22);
      if (o.keepR || o.mode === 'day' || o.mode === 'night') return Lf.call(this, x, y, z, { vol, ...o });
      return Lf.call(this, x, y, z, { vol, ...o, i: i * ki, r: o.dir ? r * 0.9 : Math.max(Math.min(r, 2.6), r * kr) });
    };
    build(R);
  } };
}
