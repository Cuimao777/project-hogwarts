// The open vault of the Great Hall: a few transverse arches that spring from the piers and melt into the sky.
// Everything shares one dissolve field, so the vault dissolves toward the crown as a single body while the
// two end arches linger as faint ghosts.
import { Kit, PROF, v3, lerp, saturate, smoothstep, PI, rng, basis, foil } from '../kit.js';
import { circleCW } from '../arch.js';
import { HX, PIERS, SPRING } from './hall_layout.js';
import { MODE } from './hall_fade.js';

const X0 = HX - 1.5, Y0 = SPRING + 0.3, CROWN = 34.6;
export const VAULT = { X: X0, Y: Y0, CROWN };
const RIB = 'h_rib', RIB2 = 'h_rib2';

/** Broad pointed profile in (u, y). */
function profile(u0, y0, u1, y1, lean = 0.1, point = 0.3) {
  const L = u1 - u0, H = y1 - y0, a0 = lean, a1 = PI / 2 - point;
  const c0 = Math.cos(a0), c1 = Math.cos(a1), s0 = Math.sin(a0), s1 = Math.sin(a1);
  const at = (t) => { const a = lerp(a0, a1, t); return [u0 + (L * (c0 - Math.cos(a))) / (c0 - c1), y0 + (H * (Math.sin(a) - s0)) / (s1 - s0)]; };
  at.n = (t) => { const p = at(Math.max(0, t - 0.01)), q = at(Math.min(1, t + 0.01)); const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [dy / l, -dx / l]; };
  at.pts = (n = 24, t0 = 0, t1 = 1, off = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(t0, t1, i / n), p = at(t), m = at.n(t); return [p[0] + m[0] * off, p[1] + m[1] * off]; });
  at.tAt = (u) => { let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (at(m)[0] < u) lo = m; else hi = m; } return lo; };
  at.yAt = (u) => at(at.tAt(u))[1];
  return at;
}
const MAIN = profile(0, Y0, X0, CROWN);
const LUT = Array.from({ length: 257 }, (_, i) => MAIN(i / 256));
function prog(u, y) {
  let best = 1e9, bi = 0;
  for (let i = 0; i <= 256; i += 4) { const s = LUT[i], d = (s[0] - u) ** 2 + (s[1] - y) ** 2; if (d < best) { best = d; bi = i; } }
  for (let i = Math.max(0, bi - 4); i <= Math.min(256, bi + 4); i++) { const s = LUT[i], d = (s[0] - u) ** 2 + (s[1] - y) ** 2; if (d < best) { best = d; bi = i; } }
  return bi / 256;
}
/** The vault survives further toward both ends, opening widest over the middle of the nave. */
export const reach = (z) => 0.16 * smoothstep(10, 40, Math.abs(z + 2)) - 0.04;

const ribSect = (w, d) => [[-w * 0.5, -d * 0.5], [w * 0.5, -d * 0.5], [w * 0.5, -d * 0.05], [w * 0.36, d * 0.06], [w * 0.4, d * 0.24], [w * 0.3, d * 0.36], [w * 0.2, d * 0.34], [w * 0.16, d * 0.46], [0, d * 0.52], [-w * 0.16, d * 0.46], [-w * 0.2, d * 0.34], [-w * 0.3, d * 0.36], [-w * 0.4, d * 0.24], [-w * 0.36, d * 0.06], [-w * 0.5, -d * 0.05]];
const midSect = (w, d) => [[-w * 0.5, -d * 0.5], [w * 0.5, -d * 0.5], [w * 0.5, 0], [w * 0.32, d * 0.12], [w * 0.3, d * 0.36], [0, d * 0.52], [-w * 0.3, d * 0.36], [-w * 0.32, d * 0.12], [-w * 0.5, 0]];
const loSect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, 0], [w * 0.2, d / 2], [-w * 0.2, d / 2], [-w / 2, 0]];

function member(k, pts, w, d, o = {}) {
  let P = pts.map(([x, y]) => [x, y, 0]);
  if (P.length === 2) { const n = Math.max(1, Math.ceil(v3.dist(P[0], P[1]) / 1.2)); const [a, b] = P; P = Array.from({ length: n + 1 }, (_, i) => v3.lerp(a, b, i / n)); }
  const sg = o.flip ? -1 : 1;
  const prof = (o.lo ? loSect(w, d) : o.mid ? midSect(w, d) : ribSect(w, d)).map(([a, b]) => [b * sg, a]);
  k.sweep(prof, P, { closed: true, ref: [0, 0, 1], inside: [0, 0], crease: 55, colPen: (i, p) => k.occ(lerp(0.72, 1, saturate(0.5 + (p[0] * sg) / d))) });
  k.occ(1);
}
function ring(k, cx, cy, r, w, d, lobes) {
  k.mould(circleCW(cx, cy, r, 22), PROF.bar2(w, d), 0, { closed: true, loop: true, inside: [0, 0] });
  if (lobes) k.mould(foil(cx, cy, r * 0.88, lobes, 0.32, 5, PI / 2), PROF.bar2(w * 0.6, d * 0.7), 0, { closed: true, loop: true, inside: [0, 0] });
}

function archHalf(k, major) {
  const W = major ? 1.05 : 0.8, D = major ? 1.2 : 0.9;
  k.m(RIB);
  const v0 = k.vcount;
  member(k, MAIN.pts(30), W, D);
  // ribs slender as they climb
  k.edit(v0, (pt) => { const t = prog(pt[0], pt[1]), c = MAIN(t), s = lerp(1, 0.65, smoothstep(0.15, 0.9, t)); pt[0] = c[0] + (pt[0] - c[0]) * s; pt[1] = c[1] + (pt[1] - c[1]) * s; pt[2] *= s; });
  // mitre the last ring onto the crown plane so both halves meet cleanly
  const E = MAIN(1), Q = MAIN(0.99), tl = Math.hypot(E[0] - Q[0], E[1] - Q[1]), tx = (E[0] - Q[0]) / tl, ty = (E[1] - Q[1]) / tl;
  k.edit(v0, (pt) => { const s = (pt[0] - E[0]) * tx + (pt[1] - E[1]) * ty; if (Math.abs(s) < 0.05) { pt[1] += ((X0 - pt[0]) / tx) * ty; pt[0] = X0; } });
  if (!major) return;
  // a flying outer order over the haunch, tied back with open tracery
  const tEnd = major ? 0.62 : 0.6;
  const e = MAIN(tEnd), en = MAIN.n(tEnd);
  const OUT = profile(-0.35, Y0 + (major ? 7.5 : 7), e[0] - en[0] * D * 0.25, e[1] - en[1] * D * 0.25, 0.3, 0.75);
  member(k, OUT.pts(18), W * 0.55, D * 0.5, { flip: true, mid: true });
  k.m(RIB2);
  // radial struts and foils between the orders
  const n = 3;
  const tA = 0.16;
  const inner = (f) => { const t = lerp(tA, tEnd, f), p = MAIN(t), m = MAIN.n(t); return [p[0] - m[0] * D * 0.4, p[1] - m[1] * D * 0.4]; };
  const outer = (f) => OUT(f);
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n, fm = (f0 + f1) / 2;
    if (i > 0) member(k, [inner(f0), outer(f0)], 0.3, 0.3, { lo: true });
    const a = inner(fm), b = outer(fm), g = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const a0 = inner(f0), a1 = inner(f1), len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
    const r = Math.min(g, len) * 0.36;
    if (r > 0.35) ring(k, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r, 0.2, 0.3, r > 0.6 ? 4 : 3);
  }
}

/** Planar diagonal rib from springer (side, z0) to the crown at z1. */
function diagonal(k, side, z0, z1, w, d, o = {}) {
  const dx = X0, dz = z1 - z0, L = Math.hypot(dx, dz), ux = (-side * dx) / L, uz = dz / L;
  const A = profile(0, Y0, L, CROWN + 0.1, 0.1, 0.3);
  const n = 26, pts = [], nrm = [], pr = [];
  for (let j = 0; j <= n; j++) {
    const t = lerp(0.02, 1, j / n), [u, y] = A(t), [a, b] = A.n(t);
    const z = z0 + uz * u;
    pts.push([side * X0 + ux * u, y, z]); nrm.push([ux * a, b, uz * a]);
    pr.push(t - reach(z) - (o.off || 0));
  }
  k.m(RIB2);
  k.sweep(midSect(w, d), pts, { closed: true, crease: 55, inside: [0, 0], refFn: (i) => nrm[i], pen: (t, i) => { k.user(MODE.rib, pr[i]); k.c(1, 1, 1, o.ghost || 0); } });
  k.pen(); k.c(1);
}

export function buildVault(F) {
  const R = rng('hall-vault');
  const k = F.use(2), k2 = F.use(1);
  const mk = (major) => { const T = new Kit(8192); archHalf(T, major); T.edit(0, (p, n, io) => { io.u0 = MODE.rib; io.u1 = prog(p[0], p[1]); io.a = 0; }); return T; };
  const TA = mk(true), TB = mk(false);
  // principal arches frame the two ends; over the middle of the nave only short springers remain
  PIERS.forEach((z, i) => {
    const F2 = i === 0 || i === 9, M2 = F2 || i === 2 || i === 7;
    const off = reach(z) + (F2 ? 0.2 : M2 ? 0.1 : -0.06) + R.range(-0.03, 0.03);
    const g = F2 ? 0.6 : M2 ? 0.15 : 0;
    for (const side of [-1, 1]) {
      const M = basis([-side, 0, 0], [0, 1, 0], [0, 0, -side], [side * X0, 0, z]);
      const v0 = k.vcount;
      k.tm(M, () => k.put(M2 ? TA : TB));
      k.edit(v0, (p, n, io) => { io.u1 -= off; io.a = g; });
    }
  });
  // a single pair of diagonals laces each end of the vault
  for (const side of [-1, 1]) {
    diagonal(k2, side, PIERS[0] + 0.4, PIERS[1], 0.45, 0.6, { off: 0.0 });
    diagonal(k2, side, PIERS[9] - 0.4, PIERS[8], 0.45, 0.6, { off: 0.0 });
  }
}
