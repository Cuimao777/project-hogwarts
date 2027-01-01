// Carved foliage and moulded supports. Templates are built once at unit size and stamped through Geo.append.
import { Geo, TAU, lerp, clamp, norm, sub, cross } from '../core/geo.js';

const cache = new Map();
function stamp(g, key, build, sx, sy = sx, sz = sx) {
  let t = cache.get(key);
  if (!t) { t = new Geo(512, 0); build(t); cache.set(key, t); }
  const base = g.nv, col = g.col, grp = (g.grp & 0xffff) << 16, ao = g._ao, ext = g.ext & 0xffffff00, u0 = g.u0, u1 = g.u1;
  const p = g.tp(0, 0, 0), du = (p[0] * 0.37 + p[1] * 0.61) % 5, dv = (p[2] * 0.29) % 5;
  g.push().scale(sx, sy, sz); g.append(t); g.pop();
  const F = g.F, U = g.U, k = (sx + sy) * 0.5;
  for (let i = base; i < g.nv; i++) {
    const o = i << 4;
    U[o + 3] = ((g.m & 0xffff) | grp) >>> 0; U[o + 10] = col; U[o + 7] = (ext | Math.round((U[o + 7] & 255) * ao)) >>> 0;
    F[o + 8] = F[o + 8] * k + du; F[o + 9] = F[o + 9] * k + dv; F[o + 14] = u0; F[o + 15] = u1;
  }
}

/** Catmull-Rom resample of a 2D polyline. */
function spline(P, n) {
  const out = [], m = P.length - 1;
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * m, k = Math.min(m - 1, Math.floor(f)), t = f - k;
    const a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(m, k + 2)];
    const q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    out.push([q(0), q(1)]);
  }
  return out;
}

/**
 * A carved leaf lofted along a spine in the local YZ plane. spine: [[z,y],...].
 * prof(t) -> [halfWidth, thickness]. The outer (convex) side carries a keel and lobes.
 */
function leaf(g, spine, prof, o = {}) {
  const n = o.n ?? 8, m = o.m ?? 8, S = spline(spine, n), lobes = o.lobes ?? 2, amp = o.amp ?? 0.3, keel = o.keel ?? 0.35;
  const T = S.map((p, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  g.grid(m, n, (u, v, i, j) => {
    const [hw, th] = prof(v), a = u * TAU, c = Math.cos(a), s = Math.sin(a);
    // outward normal of the spine (the side facing away from the wall when climbing)
    const nz = T[j][1], ny = -T[j][0];
    const lobe = 1 + amp * Math.sin(v * Math.PI * 2 * lobes - 1.2) * Math.sin(Math.min(1, v * 1.15) * Math.PI);
    const w = hw * lobe;
    const ridge = s > 0 ? 1 + keel * Math.pow(Math.max(0, s), 6) : 0.8;
    const off = s * th * ridge;
    return [c * w, S[j][1] + ny * off, S[j][0] + nz * off];
  }, { wrapU: true, flip: true, uv: (u, v) => [u * 0.6, v], onV: (q, u, v) => q.ao(lerp(0.6, 1, Math.min(1, v * 2.2)) * (Math.sin(u * TAU) < -0.3 ? 0.85 : 1)) });
  g.ao(1);
}

function crocketT(g, fine) {
  // main leaf springs from the edge, swells and rolls outward over itself
  const sp = [[-0.12, -0.25], [0.08, 0.12], [0.26, 0.42], [0.46, 0.62], [0.64, 0.64], [0.72, 0.52], [0.66, 0.42]];
  leaf(g, sp, (t) => [0.1 + 0.2 * Math.sin(Math.min(1, t * 1.05) * Math.PI) * (t > 0.9 ? (1 - t) * 10 : 1) + 0.02, (0.07 + 0.07 * Math.sin(t * Math.PI)) * (t > 0.92 ? 0.4 : 1)], { n: fine ? 8 : 5, m: fine ? 6 : 4, lobes: 2, amp: 0.3 });
  if (fine) for (const s of [-1, 1]) {
    g.at(s * 0.05, 0.05, 0.08, s * 1.05).rotX(0.25);
    leaf(g, [[0, -0.1], [0.1, 0.12], [0.26, 0.28], [0.4, 0.3], [0.45, 0.22]], (t) => [0.05 + 0.13 * Math.sin(t * Math.PI), 0.05 + 0.03 * Math.sin(t * Math.PI)], { n: 4, m: 4, lobes: 1, amp: 0.2 });
    g.pop();
  }
}

/** Foliated crocket rooted at the origin, reaching toward +Z and up. */
export function leafCrocket(g, s, fine = true) { stamp(g, fine ? 'cr1' : 'cr0', (t) => crocketT(t, fine), s * 1.15); }

function finialT(g) {
  g.lathe([[0.24, -0.1], [0.2, 0.1], [0.15, 0.45], [0.27, 0.52], [0.27, 0.6], [0.14, 0.68], [0.12, 1.25], [0.17, 1.35], [0.1, 1.5], [0.07, 1.7], [0, 2.0]], { seg: 6, crease: 40 });
  for (let i = 0; i < 4; i++) {
    g.at(0, 0.72, 0, (i / 4) * TAU + 0.78);
    leaf(g, [[0.05, -0.05], [0.22, 0.12], [0.4, 0.3], [0.55, 0.36], [0.62, 0.28]], (t) => [0.05 + 0.15 * Math.sin(t * Math.PI), 0.05 + 0.04 * Math.sin(t * Math.PI)], { n: 5, m: 4, lobes: 1.5, amp: 0.3 });
    g.pop();
    g.at(0, 1.28, 0, (i / 4) * TAU);
    leaf(g, [[0.05, 0], [0.16, 0.12], [0.27, 0.24], [0.33, 0.26]], (t) => [0.03 + 0.08 * Math.sin(t * Math.PI), 0.04 * (1 - t * 0.6)], { n: 3, m: 4, lobes: 1, amp: 0.1 });
    g.pop();
  }
}
export function leafFinial(g, x, y, z, s) { g.at(x, y, z); stamp(g, 'fin', finialT, s); g.pop(); }

function bossT(g) {
  // a lobed knot of foliage around a central bud, facing +Z
  g.push().rotX(Math.PI / 2);
  g.grid(15, 5, (u, v) => {
    const a = u * TAU, lobe = 1 + 0.16 * Math.cos(a * 5) * Math.sin(v * Math.PI);
    const r = Math.sin(Math.min(1, 0.35 + v * 0.65) * Math.PI) * lobe, y = -0.1 + v * 0.85 - 0.1 * Math.cos(a * 5) * Math.sin(v * Math.PI);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  }, { wrapU: true, onV: (q, u, v) => q.ao(0.65 + 0.35 * v) });
  g.ao(1);
  g.lathe([[0.3, 0.6], [0.28, 0.85], [0, 1.0]], { seg: 6, crease: 80 });
  g.pop();
}
export function leafBoss(g, x, y, z, s) { g.at(x, y, z); stamp(g, 'boss', bossT, s, s, s * 0.8); g.pop(); }

function capitalT(g) { // unit shaft radius, top at y=0
  const c = 2.2;
  g.lathe([[1, -c], [1.25, -c * 0.97], [1.3, -c * 0.92], [1.08, -c * 0.86], [1.15, -c * 0.6], [1.5, -c * 0.3], [1.85, -c * 0.22], [1.95, -c * 0.15], [1.95, 0], [0, 0]], { seg: 8, crease: 45 });
  for (let i = 0; i < 6; i++) {
    g.at(0, -c * 0.85, 0, (i / 6) * TAU);
    leaf(g, [[1.0, 0], [1.25, 0.6], [1.6, 1.1], [1.95, 1.25], [2.05, 1.05]], (t) => [0.2 + 0.38 * Math.sin(t * Math.PI), 0.12 + 0.1 * Math.sin(t * Math.PI)], { n: 4, m: 4, lobes: 1, amp: 0.2 });
    g.pop();
  }
}
export function leafCapital(g, x, y, z, r) { g.at(x, y, z); stamp(g, 'cap', capitalT, r); g.pop(); }

/**
 * Stepped corbelled support under a projecting mass of width w and depth d, top at y=0, wall at z=0.
 */
export function corbelFoot(g, w, d, h, o = {}) {
  const back = o.back ?? -0.3, w0 = w * (o.taper ?? 0.55);
  if (g.lod >= 2) { g.taper(0, back / 2 + 0.05, -h, 0, w0, 0.1 - back, w, d - back, d / 2 - 0.05, 0, ''); return; }
  const n = clamp(Math.round(h / 0.55), 3, g.lod ? 3 : 7), ch = h / n;
  const at = (t) => [lerp(w0, w, Math.pow(t, 0.8)), lerp(0.12, d, Math.pow(t, 0.85))];
  for (let i = 0; i < n; i++) {
    const [wa, da] = at(i / n), [wb, db] = at((i + 1) / n), y0 = -h + i * ch, y1 = y0 + ch;
    const seg = (ya, yb, A, B, ao) => { g.ao(ao); g.taper(0, (A[1] + back) / 2, ya, yb, A[0], A[1] - back, B[0], B[1] - back, (B[1] - A[1]) / 2, 0, ''); };
    if (g.lod) seg(y0, y1, [wa, da], [wb, db], 0.85);
    else {
      const M = [lerp(wa, wb, 0.75), lerp(da, db, 0.75)];
      seg(y0, y0 + ch * 0.3, [wa, da], M, 0.7); seg(y0 + ch * 0.3, y0 + ch * 0.55, M, [wb, db], 0.85); seg(y0 + ch * 0.55, y1, [wb, db], [wb, db], 1);
    }
  }
  g.ao(1);
}

/** Blind traceried panel applied to a wall at z=0: recessed-looking field, moulded frame, optional cusping. */
export function blindPanel(g, op, o = {}) {
  const k = o.k ?? clamp(op.w * 0.1, 0.03, 0.12), p = o.p ?? k;
  g.ao(o.ao ?? 0.72).fill(op.path, 0.004).ao(1);
  g.sweep(op.path, [[0, 0, 0.7], [k * 0.5, p], [k * 1.2, p], [k * 1.5, 0]]);
  if (o.cusp && op.rise > 0.1) {
    const hw = op.w / 2, y = op.spring, r = op.rise, pts = [[-hw, y - r * 0.1], [-hw * 0.85, y + r * 0.25], [-hw * 0.45, y + r * 0.42], [-hw * 0.55, y + r * 0.68], [0, y + r * 0.95]];
    const full = [...pts, ...pts.slice(0, -1).reverse().map((q) => [-q[0], q[1]])];
    g.sweep(full, [[-k * 0.4, 0, 0.8], [0, p * 0.6], [k * 0.4, 0, 0.8]]);
  }
  if (o.sill !== false) g.box(-op.w / 2 - k * 1.5, -k, 0, op.w / 2 + k * 1.5, 0, p * 1.2, 'z');
}
export { norm, sub, cross };
