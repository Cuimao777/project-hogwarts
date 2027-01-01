// Shared modelling helpers for the civic pack.
import { Geo, TAU, clamp, lerp, smoothstep, v3, m4, rng, curve, bez, qbez, smooth, archPts, archHalf, archFn, offset2, opening, shift, scaleProf, PROFILES, flameAt, W_CASTLE, MATS } from '../../lib.js';
import './mats.js';
import { ART, artUV, artAspect } from './art.js';
import { LIVE, setU } from './shader.js';

export { Geo, TAU, clamp, lerp, smoothstep, v3, m4, rng, curve, bez, qbez, smooth, archPts, archHalf, archFn, offset2, opening, shift, scaleProf, PROFILES, flameAt, LIVE, setU, ART, artUV, artAspect };
export const PI = Math.PI, HP = Math.PI / 2;
/** Select a civic material (or a shared one when no civic twin exists) and reset the tint. */
const matCache = new Map();
export const mat = (n) => { let r = matCache.get(n); if (r === undefined) { r = MATS['civic_' + n] ? 'civic_' + n : n; matCache.set(n, r); } return r; };
export function M(g, n, c = 1) { g.m(mat(n)); g.c(c); return g; }
export const CANDLE = [1.0, 0.62, 0.32], AMBER = [1.0, 0.58, 0.28], FIRE = [1.0, 0.47, 0.19], MOON = [0.45, 0.6, 1.0], DAY = [1.0, 0.93, 0.82];
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// ------------------------------------------------------------------ caches & stamps
const cache = new Map();
/** Prebuilt geometry cached by key. */
export function memo(key, fn) { let g = cache.get(key); if (!g) { g = new Geo(512, { rng: rng(key) }); fn(g, g.R); cache.set(key, g); } return g; }
export function put(g, src, x, y, z, rot = 0, s = 1, tint) { if (g.dry) return; const keep = g.tint; g.tint = WHITE; g.push(m4.compose([x, y, z], rot, s)); g.stamp(src, tint); g.pop(); g.tint = keep; }
const WHITE = [1, 1, 1];

// ------------------------------------------------------------------ small geometry
/** Lathe facing +Z (axis along Z). */
export function latheZ(g, x, y, z, prof, o = {}) { g.in(x, y, z, [HP, 0, 0], () => g.lathe(prof, o)); }
export function latheX(g, x, y, z, prof, o = {}) { g.in(x, y, z, [0, 0, -HP], () => g.lathe(prof, o)); }
/** Vertical ring in the XY plane. */
export function ringZ(g, x, y, z, R, r, seg = 16, tseg = 5) { g.in(x, y, z, [HP, 0, 0], () => g.torus(0, 0, 0, R, r, seg, tseg)); }
export function ringX(g, x, y, z, R, r, seg = 16, tseg = 5) { g.in(x, y, z, [0, 0, HP], () => g.torus(0, 0, 0, R, r, seg, tseg)); }
export function discZ(g, x, y, z, r, seg = 16) { g.in(x, y, z, [HP, 0, 0], () => g.disc(0, 0, 0, r, seg)); }
/** Cheap octahedral bead / faceted gem. */
export function gem(g, x, y, z, r, sy = 1, sz = 1) {
  const P = [[r, 0, 0], [0, 0, -r * sz], [-r, 0, 0], [0, 0, r * sz]], T = [x, y + r * sy, z], B = [x, y - r * sy, z];
  for (let i = 0; i < 4; i++) {
    const a = [x + P[i][0], y, z + P[i][2]], b = [x + P[(i + 1) % 4][0], y, z + P[(i + 1) % 4][2]];
    const mx = (P[i][0] + P[(i + 1) % 4][0]) / r, mz = (P[i][2] + P[(i + 1) % 4][2]) / (r * sz);
    g.face(a, b, T, null, v3.norm([mx, 0.8, mz])); g.face(b, a, B, null, v3.norm([mx, -0.8, mz]));
  }
}
/** Low-poly blob with smooth normals (cheaper than ball). */
export function blob(g, x, y, z, r, sy = 1, sx = 1, sz = 1, seg = 6) {
  const base = g.vcount, rings = 3;
  g.vertex(x, y - r * sy, z, 0, -1, 0, 0, 0);
  for (let j = 1; j <= rings; j++) { const e = -HP + (PI * j) / (rings + 1), ce = Math.cos(e), se = Math.sin(e); for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU + j * 0.5, c = Math.cos(a) * ce, s = -Math.sin(a) * ce; g.vertex(x + c * r * sx, y + se * r * sy, z + s * r * sz, c, se, s, (i / seg) * r * 6, j * r); } }
  const top = g.vertex(x, y + r * sy, z, 0, 1, 0, 0, r * 4);
  for (let i = 0; i < seg; i++) {
    const k = (i + 1) % seg;
    g.tri(base, base + 1 + k, base + 1 + i);
    for (let j = 0; j < rings - 1; j++) { const a = base + 1 + j * seg; g.quadIdx(a + i, a + k, a + seg + k, a + seg + i); }
    const a = base + 1 + (rings - 1) * seg; g.tri(a + i, a + k, top);
  }
}
/** Dome (upper hemisphere-ish) sitting on y. */
export function dome(g, x, y, z, r, sy = 0.6, seg = 8) { g.lathe([[r, 0], [r * 0.86, r * sy * 0.5], [r * 0.5, r * sy * 0.87], [0, r * sy]], { x, y, z, seg, smooth: true }); }
/** Smooth tube through control points. */
export function pipe(g, pts, r, seg = 6, n = 4) { g.tube(pts.length > 2 ? smooth(pts, n) : pts, r, { seg }); }
/** Chamfered rectangular sweep along a path in a vertical plane. side = plane normal. */
export function beamSweep(g, path, w, h, side = [0, 0, 1], ch = 0.15) {
  const a = w / 2, b = h / 2, c = Math.min(w, h) * ch;
  const prof = g.lod || ch <= 0 ? [[-a, -b], [a, -b], [a, b], [-a, b]] : [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]];
  g.sweep(path, prof, { closed: true, side, crease: 30 });
}
/** Moulding around the outside of a rectangle footprint. */
export function mouldBox(g, x0, z0, x1, z1, y, prof, d, h, back = true) {
  // travelling +X projects toward +Z
  const P = back ? [[x0, z0], [x0, z1], [x1, z1], [x1, z0], [x0, z0]] : [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
  g.mouldPath(P, y, prof, d, h, back ? { loop: true } : {});
}
/** Rectangular moulded frame in local XY around [x0,x1]x[y0,y1]. */
export function frame(g, x0, y0, x1, y1, w = 0.06, d = 0.04, z = 0, prof = 'archivoltS') {
  g.archMould([[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]], prof, w, d, z);
}
/** Raised panel on a vertical face. */
export function panel(g, cx, cy, w, h, z, o = {}) {
  const f = o.f ?? Math.min(0.06, Math.min(w, h) * 0.14), d = o.d ?? 0.018;
  if (g.lod) { g.bx(cx - w / 2, cy - h / 2, z, cx + w / 2, cy + h / 2, z + d, 'z'); return; }
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  // stiles and rails
  g.bx(x0, y0, z, x1, y0 + f, z + d, 'z'); g.bx(x0, y1 - f, z, x1, y1, z + d, 'z');
  g.bx(x0, y0 + f, z, x0 + f, y1 - f, z + d, 'zyY'); g.bx(x1 - f, y0 + f, z, x1, y1 - f, z + d, 'zyY');
  // bevelled field
  const m = Math.min(0.05, (w - 2 * f) * 0.2), a0 = x0 + f + 0.012, a1 = x1 - f - 0.012, b0 = y0 + f + 0.012, b1 = y1 - f - 0.012;
  if (a1 - a0 < 2.5 * m || b1 - b0 < 2.5 * m) return;
  field(g, a0, b0, a1, b1, z, m, d * 0.9);
}
/** Bevelled raised field. */
export function field(g, a0, b0, a1, b1, z, m, d) {
  const zf = z + d, c0 = a0 + m, c1 = a1 - m, e0 = b0 + m, e1 = b1 - m, k = d / Math.hypot(d, m), q = m / Math.hypot(d, m);
  g.vrect(c0, e0, c1, e1, zf);
  g.face([a0, b0, z], [a1, b0, z], [c1, e0, zf], [c0, e0, zf], [0, -k, q]);
  g.face([c0, e1, zf], [c1, e1, zf], [a1, b1, z], [a0, b1, z], [0, k, q]);
  g.face([a0, b0, z], [c0, e0, zf], [c0, e1, zf], [a0, b1, z], [-k, 0, q]);
  g.face([c1, e0, zf], [a1, b0, z], [a1, b1, z], [c1, e1, zf], [k, 0, q]);
}
export function knob(g, x, y, z, r = 0.016) { latheZ(g, x, y, z, [[r * 0.5, 0], [r * 0.45, r * 0.8], [r, r * 1.3], [r * 0.7, r * 1.9], [0, r * 2]], { seg: 6, smooth: true }); }
/** Drawer front with a pull. */
export function drawer(g, cx, cy, w, h, z, pull = 'brass', wood) {
  const wm = wood || g.matName, t = g.tint;
  g.m(wm).c(t); g.bb(cx, cy, z + 0.01, w, h, 0.022, 0.006);
  M(g, pull); if (w > 0.5) { knob(g, cx - w * 0.25, cy, z + 0.02); knob(g, cx + w * 0.25, cy, z + 0.02); } else knob(g, cx, cy, z + 0.02);
  g.m(wm).c(t);
}
/** Turned spindle between y0 and y1. */
export function turned(g, x, y, z, h, r, kind = 0, seg = 8) {
  const P = kind === 0 ? [[0.8, 0], [1, 0.04], [0.7, 0.1], [1.25, 0.3], [0.7, 0.62], [1.05, 0.7], [0.75, 0.76], [1, 0.9], [1, 1]]
    : kind === 1 ? [[1, 0], [1, 0.1], [0.65, 0.14], [1.1, 0.25], [0.6, 0.36], [0.6, 0.64], [1.1, 0.75], [0.65, 0.86], [1, 0.9], [1, 1]]
      : kind === 2 ? [[0.6, 0], [0.9, 0.05], [0.6, 0.1], [0.8, 0.6], [1.3, 0.78], [0.8, 0.9], [1.1, 0.94], [1.1, 1]]
        : [[1, 0], [1.3, 0.08], [0.8, 0.16], [1.4, 0.4], [0.55, 0.8], [0.9, 0.88], [1.2, 1]];
  g.lathe((g.lod ? [[r, 0], [r, h]] : P.map(([a, b]) => [a * r, b * h])), { x, y, z, seg, crease: 60 });
}
export function finial(g, x, y, z, r = 0.04, seg = 8) { g.lathe([[r * 0.8, 0], [r * 0.5, r * 0.5], [r, r * 1.2], [r * 0.8, r * 2], [r * 0.2, r * 2.6], [0, r * 3.2]], { x, y, z, seg, smooth: true }); }
export function pendant(g, x, y, z, r = 0.08, seg = 8) { g.lathe([[0, -r * 3.4], [r * 0.3, -r * 2.6], [r * 0.9, -r * 2], [r, -r * 1.4], [r * 0.55, -r * 0.8], [r * 1.1, -r * 0.3], [r * 1.1, 0]], { x, y, z, seg, crease: 60 }); }
/** Rosette on a vertical face. */
export function rosette(g, x, y, z, r, n = 8) { latheZ(g, x, y, z, [[r, 0], [r * 0.8, r * 0.25], [r * 0.4, r * 0.3], [r * 0.25, r * 0.5], [0, r * 0.55]], { seg: n * 2, rmod: (t, v) => (v < 0.6 ? 1 - 0.18 * Math.abs(Math.sin(t * PI * n)) : 1), smooth: true }); }
/** C or S scroll in the XY plane. */
export function scroll(g, x, y, z, r, tube = 0.012, dir = 1, a0 = 0, turns = 1.3) {
  g.tube(curve(12, (t) => { const a = a0 + dir * t * turns * TAU, rr = r * (1 - t * 0.75); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z]; }), tube, { seg: 4 });
}
/** Rounded rectangle outline in XZ, ordered so that mouldPath projects outward. */
export function rrect(hw, hl, r, n = 6) {
  const P = [], cs = [[hw - r, hl - r, 0], [hw - r, -hl + r, -HP], [-hw + r, -hl + r, -PI], [-hw + r, hl - r, -PI * 1.5]];
  // start at (+x, +z) corner going toward -z along +x side => side vector points +x
  for (const [cx, cz, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + HP - (i / n) * HP; P.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return P;
}
/** Point and outward normal at arc fraction along a closed polyline. */
export function pathSampler(P, closed = true) {
  const Q = closed ? [...P, P[0]] : P, acc = [0];
  for (let i = 1; i < Q.length; i++) acc.push(acc[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
  const L = acc[acc.length - 1];
  const at = (s) => {
    s = closed ? ((s % L) + L) % L : clamp(s, 0, L);
    let i = 1; while (i < Q.length - 1 && acc[i] < s) i++;
    const a = Q[i - 1], b = Q[i], l = acc[i] - acc[i - 1] || 1, t = (s - acc[i - 1]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, nx: -dz, nz: dx, tx: dx, tz: dz };
  };
  return { L, at };
}
/** Height of an arch outline at x. */
export function topAt(pts, x) { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; }

// ------------------------------------------------------------------ cloth
/** Pillow: two puffed sheets meeting at a pinched seam. */
export function pillow(g, x, y, z, w, h, d, o = {}) {
  const n = g.lod ? 4 : o.n || 8, ph = o.ph || 0;
  for (const sd of [1, -1]) g.surf(n, n, (u, v) => {
    const a = u * 2 - 1, b = v * 2 - 1;
    const puff = Math.pow(Math.max(0, (1 - a * a) * (1 - b * b)), 0.55);
    // edges bow inward between the corners
    const px = a * (1 - 0.07 * (1 - b * b)), pz = b * (1 - 0.09 * (1 - a * a));
    let py = puff * (sd > 0 ? 1 : 0.8);
    if (sd > 0) { if (o.dent) py -= o.dent * Math.exp(-(a * a + b * b) * 4) * puff; py += 0.07 * Math.sin(a * 7 + b * 4 + ph) * puff * (0.4 + Math.abs(a)); }
    return [x + px * w / 2, y + sd * py * h / 2, z + pz * d / 2];
  }, { facing: [0, sd, 0], su: w, sv: d, ao: (u, v) => (sd > 0 ? 0.85 + 0.15 * Math.sin(u * PI) * Math.sin(v * PI) : 0.6) });
}
/**
 * Cloth laid over a box top and falling down the sides. Top spans [-hw,hw] x [z0,z1] at y.
 * o: {drop, foot (drop at z1), amp, seed, lift(x,z), uvHem}
 */
export function cover(g, hw, z0, z1, y, o = {}) {
  const drop = o.drop ?? 0.25, foot = o.foot ?? 0, r = o.r ?? 0.04, amp = o.amp ?? 0.012, sd = o.seed || 0, top = o.top ?? 0.012;
  const W = hw * 2 + drop * 2, L = z1 - z0 + foot;
  const nu = g.lod ? 8 : o.nu || 22, nv = g.lod ? 6 : o.nv || 14;
  // non-uniform sampling: more samples near the bends
  const map = (s, half, dr) => { // s in [-half-dr, half+dr] -> [offset, fall]
    const a = Math.abs(s), sg = s < 0 ? -1 : 1, inner = half - r;
    if (a <= inner) return [s, 0, 0];
    const e = a - inner, arc = r * HP;
    if (e < arc) { const an = e / r; return [sg * (inner + Math.sin(an) * r), r - Math.cos(an) * r, 0]; }
    const f = e - arc; return [sg * (half + f * 0.06), r + f, f / Math.max(dr, 0.01)];
  };
  g.surf(nu, nv, (u, v) => {
    const s = (u * 2 - 1) * (W / 2), t = z0 + v * L;
    let [x, fy, k] = map(s, hw, drop), z = t, fz = 0, kz = 0;
    if (foot > 0 && t > z1 - r) { const q = map(t - z1 + r + 1, 1 + r, foot); z = z1 - r - 1 + q[0]; fz = q[1]; kz = q[2]; }
    const fall = Math.max(fy, fz), kk = Math.max(k, kz);
    const wav = Math.sin(t * 13 + sd) * 0.6 + Math.sin(t * 23 + sd * 2) * 0.4;
    if (k > 0) x += Math.sign(s) * wav * amp * 1.6 * k;
    if (kz > 0) z += Math.sin(s * 14 + sd) * amp * 1.4 * kz;
    let yy = y + top - fall;
    if (fall <= 0) { yy += (Math.sin(s * 11 + t * 7 + sd) * 0.5 + Math.sin(t * 15 - s * 6 + sd * 3) * 0.5) * amp * 0.5; if (o.lift) yy += o.lift(x, z); }
    return [x, yy + kk * 0.01 * Math.sin(t * 9 + s * 9), z];
  }, { facing: [0, 1, 0], uv: o.uv || ((u, v) => [u * W, (1 - v) * L]), ao: (u, v) => 1 - 0.25 * Math.max(0, (Math.abs(u * 2 - 1) * W / 2 - hw) / Math.max(drop, 0.01)), twoSided: !!o.two });
}
/** Stack of folded linen. */
export function folded(g, x, y, z, w, d, n, th = 0.05, m = 'linen', tint = 1, R = g.R) {
  M(g, m, tint);
  for (let i = 0; i < n; i++) g.in(x + (R() - 0.5) * 0.02, y + i * th, z + (R() - 0.5) * 0.02, (R() - 0.5) * 0.1, () => {
    if (g.lod || n > 6) g.bb(0, th / 2, 0, w, th * 0.96, d, th * 0.4, { soft: 0.8, skip: 'y' }); else g.soft(0, th / 2, 0, w, th * 0.98, d, th * 0.45, 0.004, 1);
  });
  g.c(1); return y + n * th;
}
/** Rolled towel along X. */
export function roll(g, x, y, z, r, len, yaw = 0) { g.in(x, y + r, z, yaw, () => g.in(0, 0, 0, [0, 0, HP], () => g.lathe([[0, -len / 2 + 0.01], [r * 0.8, -len / 2], [r, -len / 2 + 0.02], [r, len / 2 - 0.02], [r * 0.8, len / 2], [0, len / 2 - 0.01]], { seg: 10, smooth: true }))); }
/** Towel hanging over a rail along X at (x,y,z). */
export function hung(g, x, y, z, w, front, back, m = 'towel', tint = 1, r = 0.02) {
  M(g, m, tint); const L = front + back + r * PI, ph = x * 7 + z * 3;
  g.surf(8, 12, (u, v) => {
    const s = v * L; let yy, zz;
    if (s < back) { yy = y - (back - s); zz = -r; } else if (s < back + r * PI) { const a = (s - back) / r; yy = y + Math.sin(a) * r; zz = -Math.cos(a) * r; } else { yy = y - (s - back - r * PI); zz = r; }
    const f = Math.max(0, y - yy);
    return [x + (u - 0.5) * w * (1 + f * 0.08), yy + Math.sin(u * 5 + ph) * 0.01 * f, z + zz + Math.sign(zz) * (0.012 * f + Math.sin(u * 9 + ph) * 0.012 * Math.min(1, f * 4))];
  }, { facing: [0, 0, 1], twoSided: true, uv: (u, v) => [u * w, Math.min(v, 1 - v) * L] });
  g.c(1);
}
/** Curtain panel with sway. */
export function curtain(g, x0, x1, y0, y1, z, o = {}) {
  const w = x1 - x0, folds = o.folds ?? Math.max(3, Math.round(w / 0.2)), amp = o.amp ?? 0.05, ph = o.phase ?? x0 * 3.1, nu = g.lod ? folds * 2 : folds * 4, nv = g.lod ? 2 : o.nv || 8;
  const sway = o.sway ?? 0.3;
  g.surf(nu, nv, (u, v) => {
    const gk = o.gather ? o.gather(v) : 1, an = o.anchor ?? 0.5;
    const x = x0 + w * (an + (u - an) * gk);
    const f = Math.sin(u * folds * TAU + ph + v * 0.8) * 0.75 + Math.sin(u * folds * 1.37 * TAU + ph * 2) * 0.25;
    return [x, lerp(y0, y1, v) + (o.hem ? o.hem(u) * (1 - v) : 0) + (1 - v) * 0.012 * f, z + f * amp * (1.25 - 0.5 * v) / Math.max(0.45, gk) + (o.bulge || 0) * Math.sin(v * PI)];
  }, { facing: [0, 0, 1], twoSided: o.two ?? true, su: w, sv: y1 - y0, ao: (u, v) => 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(u * folds * TAU + ph + v * 0.8)), onVertex: sway ? (g, u, v) => g.wind(sway * (1 - v) * (1 - v)) : null });
  g.wind(0);
}
/** Swagged valance between x0 and x1 hanging from y. */
export function swag(g, x0, x1, y, z, drop = 0.4, n = 3) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) g.surf(10, 5, (u, v) => { const s = Math.sin(u * PI), d = 0.08 + drop * Math.pow(s, 0.8); return [x0 + (i + u) * w, y - d * (1 - v), z + 0.04 * s * (1 - v * 0.5) + 0.015 * Math.sin(v * 14) * s]; }, { facing: [0, 0, 1], twoSided: true, su: w, sv: drop, ao: (u, v) => 0.75 + 0.25 * Math.sin(v * 14) * 0.5 + 0.1 });
}

// ------------------------------------------------------------------ art & rugs
function artOn(g, name, w, m) { M(g, m); g._u1 = ART[name][2] / Math.max(w, 0.05); }
/** Picture quad in local XY. */
export function art(g, name, x0, y0, x1, y1, z = 0, m = 'art', tint = 1) {
  artOn(g, name, x1 - x0, m); g.c(tint);
  g.face([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], [artUV(name, 0, 0), artUV(name, 1, 0), artUV(name, 1, 1), artUV(name, 0, 1)]);
  g._u1 = 0; g.c(1);
}
/** Picture lying flat, top of the image toward -Z. */
export function artH(g, name, x0, z0, x1, z1, y, m = 'art', tint = 1) {
  artOn(g, name, x1 - x0, m); g.c(tint);
  g.face([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [artUV(name, 0, 0), artUV(name, 1, 0), artUV(name, 1, 1), artUV(name, 0, 1)]);
  g._u1 = 0; g.c(1);
}
/** Picture clipped to a polygon; box = [x0,y0,x1,y1] maps to the full image. */
export function artFill(g, name, poly, box, z = 0, m = 'art_glass', tint = 1) {
  const [x0, y0, x1, y1] = box; artOn(g, name, x1 - x0, m); g.c(tint);
  g.fill(poly, z, 1, (p) => artUV(name, clamp((p[0] - x0) / (x1 - x0), 0, 1), clamp((p[1] - y0) / (y1 - y0), 0, 1)));
  g._u1 = 0; g.c(1);
}
export function artDisc(g, name, x, y, z, r, m = 'art', seg = 24) { artFill(g, name, curve(seg, (t) => [x + Math.cos(t * TAU) * r, y + Math.sin(t * TAU) * r]).slice(0, seg), [x - r, y - r, x + r, y + r], z, m); }
/** Sub-rectangle of a picture (labels). wrap bends it around a vertical cylinder of that radius. */
export function label(g, i, cx, cy, w, h, z, wrap = 0) {
  const u0 = (i % 8) / 8, v1 = 1 - (Math.floor(i / 8) % 2) / 2; artOn(g, 'labels', w * 8, 'art'); g.c(0.92, 0.88, 0.8);
  const a = (u, v) => artUV('labels', u0 + u / 8, v1 - 0.5 + v / 2);
  if (wrap) {
    const n = 4, base = g.vcount;
    for (let k = 0; k <= n; k++) { const u = k / n, an = ((u - 0.5) * w) / wrap, sx = Math.sin(an), cz = Math.cos(an); for (const v of [0, 1]) { const t = a(u, v); g.vertex(cx + sx * wrap, cy + (v - 0.5) * h, z - wrap + cz * wrap, sx, 0, cz, t[0], t[1]); } }
    for (let k = 0; k < n; k++) { const q = base + k * 2; g.quadIdx(q, q + 2, q + 3, q + 1); }
  } else g.face([cx - w / 2, cy - h / 2, z], [cx + w / 2, cy - h / 2, z], [cx + w / 2, cy + h / 2, z], [cx - w / 2, cy + h / 2, z], [0, 0, 1], [a(0, 0), a(1, 0), a(1, 1), a(0, 1)]);
  g._u1 = 0; g.c(1);
}
/** Framed picture centred at (x,y) on the z=0 wall. h follows the aspect when omitted. */
export function framed(g, name, x, y, w, o = {}) {
  const h = o.h || w / artAspect(name), f = o.f ?? clamp(w * 0.09, 0.03, 0.13), z = o.z || 0;
  const oil = /land|still/.test(name);
  M(g, o.frame || (oil ? 'gilt' : 'walnut'));
  frame(g, x - w / 2, y - h / 2, x + w / 2, y + h / 2, f, f * 0.7, z, oil ? 'archivolt' : 'archivoltS');
  g.bx(x - w / 2 - f * 0.8, y - h / 2 - f * 0.8, z, x + w / 2 + f * 0.8, y + h / 2 + f * 0.8, z + 0.008, 'z');
  art(g, name, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z + 0.012, o.m || (oil ? 'art_oil' : 'art'), o.tint ?? 1);
  return h;
}
/** Hanging tapestry with rod. y = bottom. */
export function tapestry(g, name, x, y, w, h, z = 0.08) {
  M(g, 'brass'); g.rod([x - w / 2 - 0.15, y + h + 0.04, z], [x + w / 2 + 0.15, y + h + 0.04, z], 0.022, 0.022, 6);
  for (const s of [-1, 1]) { blob(g, x + s * (w / 2 + 0.17), y + h + 0.04, z, 0.045); g.rod([x + s * w * 0.4, y + h + 0.04, 0], [x + s * w * 0.4, y + h + 0.04, z], 0.012, 0.012, 4, false); }
  artOn(g, name, w, 'art_cloth');
  g.surf(12, 8, (u, v) => [x + (u - 0.5) * w, y + v * h - 0.03 * Math.abs(Math.sin(u * PI * 5)) * v, z + Math.sin(u * 22) * 0.015 * (1.2 - v)], { facing: [0, 0, 1], uv: (u, v) => artUV(name, u, v), onVertex: (g, u, v) => g.wind(0.12 * (1 - v)) });
  g.wind(0); g._u1 = 0;
  M(g, 'fringe'); g.bx(x - w / 2, y - 0.07, z - 0.005, x + w / 2, y + 0.005, z + 0.005);
}
/** Woven rug. */
export function rug(g, x, z, w, d, yaw = 0, kind = 'rug', y = 0, tint = 1) {
  if (g.dry) return;
  const hw = Math.round(w / 0.1) * 0.05, hd = Math.round(d / 0.1) * 0.05, t = 0.014;
  g.in(x, y, z, yaw, () => {
    M(g, kind, tint); g._u1 = Math.round(hw / 0.05) * 1000 + Math.round(hd / 0.05);
    g.face([-hw, t, hd], [hw, t, hd], [hw, t, -hd], [-hw, t, -hd], [0, 1, 0], [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]]);
    g._u1 = 0;
    M(g, 'wool', [0.12, 0.08, 0.06]); g.bx(-hw, 0, -hd, hw, t - 0.001, hd, 'yY');
    if (!g.lod) { // fringe on the short ends
      M(g, 'wool', [0.5, 0.45, 0.36]);
      const alongX = w >= d, L = alongX ? hd : hw, E = alongX ? hw : hd, k = Math.min(60, Math.floor(L * 2 / 0.05));
      for (const s of [-1, 1]) for (let i = 0; i < k; i++) {
        const a = -L + ((i + 0.5) / k) * L * 2, l = 0.06 + ((i * 7) % 5) * 0.006, b = 0.012;
        if (alongX) g.face([s * E, 0.006, a - b], [s * E, 0.006, a + b], [s * (E + l), 0.004, a + b * 0.5], [s * (E + l), 0.004, a - b * 0.5], [0, 1, 0]);
        else g.face([a - b, 0.006, s * E], [a + b, 0.006, s * E], [a + b * 0.5, 0.004, s * (E + l)], [a - b * 0.5, 0.004, s * (E + l)], [0, 1, 0]);
      }
    }
    g.c(1);
  });
}

// ------------------------------------------------------------------ translucent fx geometry
export function bubble(g, x, y, z, r, travel, seed, o = {}) {
  if (!LIVE.fx) return;
  M(g, 'bubble'); const c = o.c || [1, 1, 1]; g.color(c[0], c[1], c[2], o.a ?? 1);
  g._u1 = 10 + travel; g.extra(r / 0.5, 0, seed, o.sp ?? 0.5);
  const seg = r > 0.1 ? 12 : 8, rings = seg / 2, base = g.vcount, dx = o.dx || 0, dz = o.dz || 0;
  for (let j = 0; j <= rings; j++) { const e = -HP + (PI * j) / rings; for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, nx = Math.cos(e) * Math.cos(a), ny = Math.sin(e), nz = -Math.cos(e) * Math.sin(a); g.vertex(x + nx * r, y + ny * r, z + nz * r, nx, ny, nz, dx, dz); } }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; g.quadIdx(a, a + 1, a + seg + 2, a + seg + 1); }
  g._u1 = 0; g.reset();
}
export function drip(g, x, y, z, fall, seed) {
  if (!LIVE.fx) return;
  M(g, 'drip'); g.color(0.8, 0.9, 1, 1); g.extra(1, 0, seed, 0);
  const w = 0.012, uv = [[0, fall], [1, fall], [1, 0], [0, 0]];
  g.face([x - w, y - fall, z], [x + w, y - fall, z], [x + w, y, z], [x - w, y, z], [0, 0, 1], uv);
  g.face([x, y - fall, z - w], [x, y - fall, z + w], [x, y, z + w], [x, y, z - w], [1, 0, 0], uv);
  g.reset();
}
/** Falling stream along a path. */
export function jet(g, path, r0, r1 = r0, c = [0.85, 0.95, 1], a = 0.8, seg = 6) {
  if (!LIVE.fx) { M(g, 'glass', c); g.tube(path, (t) => lerp(r0, r1, t), { seg }); g.c(1); return; }
  M(g, 'jet'); g.color(c[0], c[1], c[2], a);
  const from = g.vcount;
  g.tube(path, (t) => lerp(r0, r1, t), { seg, onRing: (g, t) => g.color(c[0], c[1], c[2], a * (1 - 0.4 * t)) });
  // widen u so the streaks read
  for (let i = from; i < g.vcount; i++) g.f32[i * 16 + 8] = ((i - from) % (seg + 1)) / seg * 0.5 + path[0][0] * 0.37 + path[0][2] * 0.11;
  g.reset();
}
/** Soft card (steam / caustic) centred at c spanning half vectors R and U. */
export function fxCard(g, kind, c, R, U, col = [1, 1, 1], a = 0.3) {
  if (!LIVE.fx) return;
  M(g, kind); g.color(col[0], col[1], col[2], a);
  const P = (i, j) => [c[0] + R[0] * i + U[0] * j, c[1] + R[1] * i + U[1] * j, c[2] + R[2] * i + U[2] * j];
  g.face(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), v3.norm(v3.cross(R, U)), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  g.reset();
}
/** Coloured light from stained glass thrown on the floor. Corners: near-left, near-right, far-right, far-left. */
export function spill(g, name, p, a = 0.6) {
  if (!LIVE.fx) return;
  M(g, 'spill');
  g.surf(6, 6, (u, v) => v3.lerp(v3.lerp(p[0], p[1], u), v3.lerp(p[3], p[2], u), v), { facing: [0, 1, 0], uv: (u, v) => artUV(name, u, v), onVertex: (g, u, v) => g.color(1, 1, 1, a * Math.sin(u * PI) * Math.sin(Math.min(1, v * 1.0) * PI) ** 0.7) });
  g.reset();
}

/** Patch of window light on the floor, in a window frame (+Z inward). */
export function gobo(g, w, near, far, skew = 0.8, o = {}) {
  if (!LIVE.fx) return;
  M(g, 'gobo'); const c = o.c || [1, 1, 1]; g.color(c[0], c[1], c[2], o.a ?? 0.8); g.extra(1, 0, (o.n || 2) / 8, o.moon ?? 1);
  const y = o.y ?? 0.012, hw = w / 2, sp = o.spread ?? 1.15;
  g.face([-hw + skew * 0.3, y, near], [hw + skew * 0.3, y, near], [hw * sp + skew, y, far], [-hw * sp + skew, y, far], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  g.reset();
}

// ------------------------------------------------------------------ interaction
export function cue(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  const gp = () => W.ctx?.services.get('gameplay');
  return {
    p,
    sound(name, volume = 0.6) { W.ctx?.events.emit('audio:play', { name, position: p, volume }); },
    burst(kind, color, scale = 1) {
      const ctx = W.ctx; if (!ctx) return;
      if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position: p, color, scale });
      else ctx.particles?.emit({ position: p, count: 30, speed: 1.2 * scale, velocity: [0, 1, 0], life: 1.4, size: 0.05, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], intensity: 2.5, gravity: kind === 'splash' ? 6 : -0.3, drag: 1.5, shape: 'spark', radius: 0.2 * scale });
    },
    puff(color = [0.8, 0.8, 0.8], n = 14, s = 1) { W.ctx?.particles?.emit({ position: p, count: n, speed: 0.6 * s, velocity: [0, 0.9 * s, 0], life: 2.6, size: 0.25 * s, sizeEnd: 1.1 * s, color, alpha: 0.3, alphaEnd: 0, intensity: 0.5, additive: 0.4, gravity: -0.2, drag: 1.2, shape: 'smoke', radius: 0.25 * s, turbulence: 0.5 }); },
    toast(zh, en, secs = 3.5) { try { gp()?.toast?.([zh, en], { secs }); } catch { /* optional */ } },
    say(zh, en, secs = 4) { try { const G = gp(); if (G?.subtitle) G.subtitle([zh, en], secs); else G?.toast?.([zh, en], { secs }); } catch { /* optional */ } },
    travel(id) { try { const G = gp(); return G?.teleport ? G.teleport(id, { fade: true }) !== false : false; } catch { return false; } },
  };
}
export function setSprite(W, s, k) { if (!s) return; s.on = k; W.R?.writeSprite(s); }
export function follow(m, target, dt, rate = 2) { if (m.kk === undefined) m.kk = target; m.kk += clamp(target - m.kk, -dt * rate, dt * rate); const k = m.kk; return k * k * (3 - 2 * k); }

// ------------------------------------------------------------------ room helpers
/** Light with the pack's tighter defaults. */
export const light = (R, x, y, z, i, r, o = {}) => R.light(x, y, z, { i, r, color: CANDLE, vol: 0.12, flicker: 0.06, ...o });

/** Wall frames for a rectangular room, addressed in room coordinates. */
export function sides(R) {
  const mk = (key, x, z, nx, nz, a0, a1) => {
    const yaw = Math.atan2(nx, nz), tx = nz, tz = -nx, alongX = Math.abs(nz) > 0.5;
    const u = (c) => (alongX ? c * tx : c * tz); // origin at the axis zero
    const S = { key, x, z, nx, nz, yaw, alongX, u, lo: Math.min(u(a0), u(a1)), hi: Math.max(u(a0), u(a1)) };
    S.c = (uu) => (alongX ? uu * tx : uu * tz);
    S.of = (o) => (alongX ? o.x : o.z);
    S.on = (o) => o.nx * nx + o.nz * nz > 0.7;
    S.doors = R.doors.filter(S.on); S.wins = R.windows.filter(S.on);
    /** Run fn in the wall frame at room coordinate c. */
    S.at = (c, fn, d = 0, y = 0) => R.at(alongX ? c : x + nx * d, y, alongX ? z + nz * d : c, yaw, fn);
    S.g = (g, c, fn, d = 0, y = 0) => g.in(alongX ? c : x + nx * d, y, alongX ? z + nz * d : c, yaw, fn);
    S.pt = (c, d = 0) => (alongX ? [c, z + nz * d] : [x + nx * d, c]);
    /** Free spans in wall-u between heights y0..y1. extra: [[c0,c1]] in room coords. */
    S.spans = (y0, y1, pad = 0.25, extra = []) => {
      const cuts = [];
      for (const o of S.doors) if (y0 < o.h + 0.2) { const q = u(S.of(o)); cuts.push([q - o.w / 2 - pad, q + o.w / 2 + pad]); }
      for (const o of S.wins) { const gr = o.see && W_CASTLE.on ? 0.12 : 0; if (o.sill - 0.12 < y1 && o.top + gr + 0.15 > y0) { const q = u(S.of(o)); cuts.push([q - o.w / 2 - gr - pad, q + o.w / 2 + gr + pad]); } }
      for (const [a, b] of extra) cuts.push([Math.min(u(a), u(b)), Math.max(u(a), u(b))]);
      cuts.sort((p, q) => p[0] - q[0]);
      const out = []; let t = S.lo;
      for (const [a, b] of cuts) { if (a > t + 0.05) out.push([t, Math.min(a, S.hi)]); t = Math.max(t, b); }
      if (S.hi > t + 0.05) out.push([t, S.hi]);
      return out.filter(([a, b]) => b - a > 0.05);
    };
    S.all = [S];
    return S;
  };
  const o = { n: mk('n', 0, R.z0, 0, 1, R.x0, R.x1), s: mk('s', 0, R.z1, 0, -1, R.x0, R.x1), w: mk('w', R.x0, 0, 1, 0, R.z0, R.z1), e: mk('e', R.x1, 0, -1, 0, R.z0, R.z1) };
  o.list = [o.n, o.e, o.s, o.w];
  o.of = (f) => o.list.find((s) => s.on(f));
  return o;
}
/** Geometry of a window as the shell cuts it. */
export function winInfo(R, w) {
  const st = R.style;
  let shape = st.winShape || w.shape; if (shape === 'gothic' && w.h / w.w < 1.35) shape = 'drop'; if (shape === 'lancet' && w.h / w.w < 2) shape = 'gothic';
  const through = w.see && W_CASTLE.on, grow = through ? 0.12 : 0;
  const ww = w.w + grow * 2, hh = Math.min(w.h + grow, R.h - w.sill - 0.05);
  const pts = opening(shape, ww, hh, 7, hh * (shape === 'lancet' ? 0.6 : 0.55));
  const depth = clamp(w.depth * 0.5, 0.35, st.winDepth || 0.7);
  const inner = pts.map((p) => [p[0] * 0.9, p[1] * 0.97 + 0.03]);
  return { shape, w: ww, h: hh, pts, depth, inner, through, sill: w.sill, top: w.sill + hh };
}
/** Replace the shell glazing of a (non see-through) window. fn(g, info) runs at the sill centre. */
export function glaze(R, w, m = 'leaded', o = {}) {
  const I = winInfo(R, w);
  R.geo((g) => g.in(w.x, w.sill, w.z, w.yaw, () => {
    if (!I.through) { M(g, m, o.tint ?? 1); g.fill(I.inner, -I.depth + 0.015); g.c(1); }
    if (o.fn) o.fn(g, I);
  }));
  return I;
}
/** Daylight and moonlight entering through a window. */
export function winLight(R, w, o = {}) {
  R.onWall(w, () => {
    const y = w.sill + w.h * (o.k ?? 0.6);
    if (o.day !== 0) R.light(0, y, o.d ?? 1.2, { mode: 'day', i: o.day ?? 20, r: o.r ?? 10, flicker: 0, size: 1.2, vol: o.vol ?? 0.1, ...(o.color ? { color: o.color, keep: true } : {}) });
    if (o.moon) R.light(0, w.sill + w.h * 0.8, 0.4, { mode: 'night', i: o.moon, r: o.mr ?? 11, color: MOON, flicker: 0, dir: [o.skew ?? 0.25, -0.75, 1], angle: o.angle ?? 32, size: 0.6, vol: o.mvol ?? 0.5 });
    if (o.gobo && !R.dry) gobo(R.g, w.w * 0.9, o.gobo[0], o.gobo[1], o.gobo[2] ?? 0.8, o.goboO || {});
    if (o.shaft) R.fx.shaft([0, w.sill + w.h * 0.5, 0], [w.w * 0.42, 0, 0], [0, w.h * 0.42, 0], [o.run ? o.run * 0.3 : 1.5, -(w.sill + w.h * 0.5), o.run ?? 6], { out: [0, -1], a: o.shaft, layers: 5, color: o.shaftCol });
  });
}
/** Move every nav node to a mapped position. */
export function moveNodes(R, fn) { R.nodes.forEach((n, i) => { const p = fn(n, i); if (p) R.node(p[0], p[1], i); }); }
/** Turn a room's windows into sealed ones that we glaze ourselves. */
export function sealWindows(W, id, fn) { const S = W.L.get(id); if (!S) return null; for (const w of S.windows) { w.see = false; w.open = false; if (fn) fn(w, S.F.l(w.p[0], w.p[1]), S); } return S; }

// ------------------------------------------------------------------ candles
export function taper(g, x, y, z, h = 0.18, r = 0.018) { M(g, 'wax'); g.cyl(x, y, z, r, r * 0.92, h, 6); }
/** Group of pillar candles of varied height on a tray. */
export function candleGroup(R, x, y, z, n = 5, o = {}) {
  const r = R.sub('cg' + x.toFixed(2) + z.toFixed(2) + y.toFixed(2)), sp = o.spread ?? 0.12, list = [];
  for (let i = 0; i < n; i++) { const a = i * 2.4, d = i ? sp * (0.6 + r() * 0.5) : 0; list.push([x + Math.cos(a) * d, z + Math.sin(a) * d, (o.h ?? 0.22) * (i ? 0.35 + r() * 0.6 : 1), (o.rad ?? 0.03) * (0.8 + r() * 0.5)]); }
  R.geo(() => { const g = R.d; if (o.tray !== false) { M(g, o.tray || 'brass'); g.lathe([[0, 0], [sp * 1.5, 0], [sp * 1.7, 0.02], [sp * 1.6, 0.022], [sp * 1.45, 0.01], [0, 0.01]], { x, y, z, seg: 14 }); } M(g, 'wax', o.tint ?? 1); for (const [a, b, h, rr] of list) g.lathe([[rr * 1.15, 0.008], [rr, 0.03], [rr, h], [rr * 0.6, h - 0.008], [0, h - 0.01]], { x: a, y, z: b, seg: 8 }); g.c(1); });
  const fs = list.map(([a, b, h]) => flameAt(R, a, y + h, b, { w: 0.022, h: 0.065, min: o.min }));
  const l = o.light ? light(R, x, y + 0.5, z, o.light, o.r || 6, { flicker: 0.12, ...(o.lo || {}) }) : null;
  if (o.halo) R.sprite('halo', x, y + 0.25, z, o.halo, o.halo, { i: 0.12, color: CANDLE });
  if (o.use !== false) R.flame(fs, { light: l });
  return l;
}

// ------------------------------------------------------------------ SDF sculpting (surface nets)
const len3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
export const sd = {
  sph: (c, r) => ({ f: (x, y, z) => len3(x - c[0], y - c[1], z - c[2]) - r, b: [c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r] }),
  ell: (c, r) => { const m = Math.min(...r); return { f: (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]; const k0 = len3(a, b, d); const k1 = len3(a / r[0], b / r[1], d / r[2]); return k1 < 1e-6 ? -m : (k0 * (k0 - 1)) / k1; }, b: [c[0] - r[0], c[1] - r[1], c[2] - r[2], c[0] + r[0], c[1] + r[1], c[2] + r[2]] }; },
  cap: (a, b, r0, r1 = r0) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz || 1e-9, r = Math.max(r0, r1); return { f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; const t = clamp((px * bx + py * by + pz * bz) / L, 0, 1); return len3(px - bx * t, py - by * t, pz - bz * t) - (r0 + (r1 - r0) * t); }, b: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r] }; },
  box: (c, h, r = 0.01) => ({ f: (x, y, z) => { const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r; return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; }, b: [c[0] - h[0], c[1] - h[1], c[2] - h[2], c[0] + h[0], c[1] + h[1], c[2] + h[2]] }),
};
/** Chain of capsules. */
export function sdChain(out, pts, r0, r1, k) { for (let i = 0; i < pts.length - 1; i++) { const s = sd.cap(pts[i], pts[i + 1], lerp(r0, r1, i / (pts.length - 1)), lerp(r0, r1, (i + 1) / (pts.length - 1))); if (k !== undefined) s.k = k; out.push(s); } return out; }
/**
 * Mesh a list of SDF primitives. Each may carry k (blend) and sub (subtract).
 * Returns a cached mesh {P,N,A,I}.
 */
const sculpts = new Map();
export function sculpt(key, build, cell = 0.03, k0 = 0.05) {
  if (sculpts.has(key)) return sculpts.get(key);
  const prims = build();
  const add = prims.filter((p) => !p.sub), sub = prims.filter((p) => p.sub);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of add) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.b[i]); hi[i] = Math.max(hi[i], p.b[i + 3]); }
  for (let i = 0; i < 3; i++) { lo[i] -= cell * 2; hi[i] += cell * 2; }
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n;
  const F = new Float32Array(nx * ny * nz).fill(1);
  const idx = (i, j, k) => i + nx * (j + ny * k);
  const apply = (p, isSub) => {
    const k = p.k ?? k0, pad = k * 0.5 + cell * 2;
    const a = [0, 1, 2].map((i) => Math.max(0, Math.floor((p.b[i] - pad - lo[i]) / cell))), b = [0, 1, 2].map((i) => Math.min(n[i] - 1, Math.ceil((p.b[i + 3] + pad - lo[i]) / cell)));
    const ik = 0.5 / Math.max(k, 1e-4), f = p.f;
    for (let z = a[2]; z <= b[2]; z++) { const pz = lo[2] + z * cell; for (let y = a[1]; y <= b[1]; y++) { const py = lo[1] + y * cell; let q = idx(a[0], y, z); for (let x = a[0]; x <= b[0]; x++, q++) {
      const d0 = F[q]; let d1 = f(lo[0] + x * cell, py, pz);
      if (isSub) { d1 = -d1; if (d1 < d0 - k) continue; let h = 0.5 - (d0 - d1) * ik; h = h < 0 ? 0 : h > 1 ? 1 : h; F[q] = d0 + (d1 - d0) * h + k * h * (1 - h); }
      else { if (d1 > d0 + k) continue; let h = 0.5 + (d1 - d0) * ik; h = h < 0 ? 0 : h > 1 ? 1 : h; F[q] = d1 + (d0 - d1) * h - k * h * (1 - h); }
    } } }
  };
  for (const p of add) apply(p, false);
  for (const p of sub) apply(p, true);
  const V = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], A = [], I = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const c = new Float32Array(8);
  const samp = (x, y, z) => { const i = clamp(Math.round((x - lo[0]) / cell), 0, nx - 1), j = clamp(Math.round((y - lo[1]) / cell), 0, ny - 1), k = clamp(Math.round((z - lo[2]) / cell), 0, nz - 1); return F[idx(i, j, k)]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { c[q] = F[idx(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [e0, e1] of E) { if ((c[e0] < 0) === (c[e1] < 0)) continue; const t = c[e0] / (c[e0] - c[e1]); sx += lerp(e0 & 1, e1 & 1, t); sy += lerp((e0 >> 1) & 1, (e1 >> 1) & 1, t); sz += lerp(e0 >> 2, e1 >> 2, t); cnt++; }
    const gx = c[1] + c[3] + c[5] + c[7] - c[0] - c[2] - c[4] - c[6], gy = c[2] + c[3] + c[6] + c[7] - c[0] - c[1] - c[4] - c[5], gz = c[4] + c[5] + c[6] + c[7] - c[0] - c[1] - c[2] - c[3], gl = Math.hypot(gx, gy, gz) || 1;
    const px = lo[0] + (i + sx / cnt) * cell, py = lo[1] + (j + sy / cnt) * cell, pz = lo[2] + (k + sz / cnt) * cell;
    V[idx(i, j, k)] = P.length / 3; P.push(px, py, pz); N.push(gx / gl, gy / gl, gz / gl);
    let occ = 0; for (const s of [2, 4, 7]) { const dd = s * cell; occ += clamp((dd - samp(px + (gx / gl) * dd, py + (gy / gl) * dd, pz + (gz / gl) * dd)) / dd, 0, 1); }
    A.push(clamp(1 - occ * 0.36, 0.25, 1));
  }
  const quad = (a, b, cc, d, flip) => { if (a < 0 || b < 0 || cc < 0 || d < 0) return; if (flip) I.push(a, cc, b, a, d, cc); else I.push(a, b, cc, a, cc, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = F[idx(i, j, k)] < 0;
    if (s0 !== (F[idx(i + 1, j, k)] < 0)) quad(V[idx(i, j - 1, k - 1)], V[idx(i, j, k - 1)], V[idx(i, j, k)], V[idx(i, j - 1, k)], !s0);
    if (s0 !== (F[idx(i, j + 1, k)] < 0)) quad(V[idx(i - 1, j, k - 1)], V[idx(i - 1, j, k)], V[idx(i, j, k)], V[idx(i, j, k - 1)], !s0);
    if (s0 !== (F[idx(i, j, k + 1)] < 0)) quad(V[idx(i - 1, j - 1, k)], V[idx(i, j - 1, k)], V[idx(i, j, k)], V[idx(i - 1, j, k)], !s0);
  }
  const out = { P, N, A, I }; sculpts.set(key, out); return out;
}
export function emitSculpt(g, S, mirror = false) {
  if (g.dry) return;
  const base = g.vcount, m = mirror ? -1 : 1, ao0 = g._ao;
  for (let i = 0; i < S.A.length; i++) { const x = S.P[i * 3] * m, y = S.P[i * 3 + 1], z = S.P[i * 3 + 2]; g.ao(ao0 * S.A[i]); g.vertex(x, y, z, S.N[i * 3] * m, S.N[i * 3 + 1], S.N[i * 3 + 2], x + z * 0.7, y + z * 0.4); }
  g.ao(ao0);
  for (let i = 0; i < S.I.length; i += 3) mirror ? g.tri(base + S.I[i], base + S.I[i + 2], base + S.I[i + 1]) : g.tri(base + S.I[i], base + S.I[i + 1], base + S.I[i + 2]);
}
