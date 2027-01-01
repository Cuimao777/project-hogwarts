// Modelling helpers shared by kit props and built-in geometry.
import { TAU, clamp, lerp, curve, archPts, opening, shift, Geo, rng } from '../../lib.js';
import { wt, ct, WOODS, CLOTH, BOOKS, GLASSWARE, GLAZES, GREENS, mul, mix } from './mats.js';
import { COST, TINT, TOP } from './space.js';

export const PI = Math.PI, HP = PI / 2;

// ---- pens
/** Tintable wood. */
export const W = (g, k = 1, m = 'filler_wood') => g.m(m).tintable(true).c(k);
/** Tintable cloth. */
export const T = (g, k = 1, m = 'filler_cloth') => g.m(m).tintable(true).c(k);
/** Fixed material. */
export const M = (g, m, k = 1) => g.tintable(false).m(m).c(k);
/** Fixed wood by name. */
export const FW = (g, name = 'oak', m = 'filler_wood', k = 1) => g.tintable(false).m(m).c(mul(wt(WOODS[name] || name), k));
/** Fixed cloth by name or albedo. */
export const FC = (g, name, m = 'filler_cloth') => g.tintable(false).m(m).c(ct(CLOTH[name] || name));
export const end = (g) => g.tintable(false).c(1).ao(1);

// ---- primitives
export const B = (g, x, y, z, sx, sy, sz, r = 0.01) => g.bb(x, y, z, sx, sy, sz, r);
/** Plain centred box. */
export const X = (g, x, y, z, sx, sy, sz, skip = '') => g.bx(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2, skip);
/** Bevelled if detail allows, else plain. */
export const Q = (g, x, y, z, sx, sy, sz, r = 0.008) => (g.lod ? X(g, x, y, z, sx, sy, sz) : g.bb(x, y, z, sx, sy, sz, r));
export const four = (w, d, fn) => { for (const i of [-1, 1]) for (const j of [-1, 1]) fn((i * w) / 2, (j * d) / 2, i, j); };
export const both = (fn) => { fn(-1); fn(1); };

/** Cheap turned leg. */
export function tleg(g, x, z, h, r = 0.035, y = 0, seg = 6) {
  if (g.lod) return g.bx(x - r, y, z - r, x + r, y + h, z + r, 'yY');
  return g.lathe([[r * 0.75, 0], [r * 0.95, h * 0.08], [r * 0.7, h * 0.16], [r * 1.3, h * 0.42], [r * 0.75, h * 0.72], [r * 1.1, h * 0.8], [r, h]], { x, y, z, seg });
}
/** Square tapered leg. */
export function sleg(g, x, z, h, r = 0.03, y = 0) { return g.lathe([[r * 0.9, 0], [r * 1.35, h]], { x, y, z, seg: 4, minSeg: 4, phase: PI / 4, flat: true }); }
/** Plain strut. */
export const strut = (g, a, b, w, h = w) => g.bar(a, b, w, h, 0);
/** Cushion-like box, cheaper than g.soft. */
export const cush = (g, x, y, z, sx, sy, sz, r = 0.05) => g.bb(x, y, z, sx, sy, sz, r, { soft: 0.9, wear: 0 });
export const pillow = (g, x, y, z, sx, sy, sz, r = 0.06) => g.soft(x, y, z, sx, sy, sz, r, Math.min(sx, sy, sz) * 0.18, 1);
/** Vertical disc facing +Z. */
export function vdisc(g, x, y, z, r, seg = 12, dir = 1) { return g.in(x, y, z, [dir * HP, 0, 0], () => g.disc(0, 0, 0, r, seg)); }
/** Vertical ring in XY. */
export function vring(g, x, y, z, R, r, seg = 16, ts = 4, arc = TAU, ph = 0) { return g.in(x, y, z, [HP, 0, 0], () => g.torus(0, 0, 0, R, r, seg, ts, arc, ph)); }
/** Cylinder along Z. */
export function zcyl(g, x, y, z, r, len, seg = 10) { return g.in(x, y, z, [HP, 0, 0], () => g.cyl(0, 0, 0, r, r, len, seg, 1)); }
export const knob = (g, x, y, z, r = 0.018) => (g.lod ? g : g.in(x, y, z, [HP, 0, 0], () => g.lathe([[r * 0.5, 0], [r, r * 0.8], [0, r * 1.4]], { seg: 5 })));
export const finial = (g, x, y, z, r = 0.04) => g.lathe([[r * 0.5, 0], [r, r * 0.8], [r * 0.7, r * 1.6], [0, r * 2.6]], { x, y, z, seg: 6 });
/** Ellipsoid. */
export const ell = (g, x, y, z, rx, ry, rz, seg = 8) => g.ball(x, y, z, 1, seg, ry, rx, rz);

/** Raised panel on a +Z face. */
export function panel(g, x, y, z, w, h, t = 0.02) {
  if (g.lod) return g.vrect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, z + 0.004);
  g.bb(x, y, z + t / 2 - 0.004, w, h, t, Math.min(t * 0.45, 0.012));
}
/** Drawer front with a pull. */
export function drawer(g, x, y, z, w, h, pull = 'filler_brass', pen) {
  panel(g, x, y, z, w, h, 0.018);
  if (g.lod) return;
  const keep = g.matName, tint = g.tint, tb = g._u1;
  M(g, pull); if (w > 0.5) { knob(g, x - w * 0.25, y, z + 0.012); knob(g, x + w * 0.25, y, z + 0.012); } else knob(g, x, y, z + 0.012);
  g.m(keep).c(tint).tintable(!!tb); void pen;
}
/** Flat stroke in XY. */
export function stroke(g, x0, y0, x1, y1, w, z) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
  g.face([x0 - nx, y0 - ny, z], [x1 - nx, y1 - ny, z], [x1 + nx, y1 + ny, z], [x0 + nx, y0 + ny, z], [0, 0, 1]);
}
export function poly(g, pts, w, z) { for (let i = 0; i < pts.length - 1; i++) stroke(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, z); }
export const circle = (cx, cy, r, n = 16, a0 = 0, a1 = TAU, ry = r) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
/** Horizontal stroke. */
export function hstroke(g, x0, z0, x1, z1, w, y) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
  g.face([x0 - nx, y, z0 - nz], [x1 - nx, y, z1 - nz], [x1 + nx, y, z1 + nz], [x0 + nx, y, z0 + nz], [0, 1, 0]);
}
export function hring(g, x, y, z, r0, r1, seg = 24, a0 = 0, a1 = TAU) {
  for (let i = 0; i < seg; i++) {
    const a = lerp(a0, a1, i / seg), b = lerp(a0, a1, (i + 1) / seg), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    g.face([x + ca * r0, y, z + sa * r0], [x + ca * r1, y, z + sa * r1], [x + cb * r1, y, z + sb * r1], [x + cb * r0, y, z + sb * r0], [0, 1, 0]);
  }
}
export function vband(g, x, y, z, r0, r1, seg = 16, a0 = 0, a1 = TAU) {
  for (let i = 0; i < seg; i++) {
    const a = lerp(a0, a1, i / seg), b = lerp(a0, a1, (i + 1) / seg);
    g.face([x + Math.cos(a) * r0, y + Math.sin(a) * r0, z], [x + Math.cos(a) * r1, y + Math.sin(a) * r1, z], [x + Math.cos(b) * r1, y + Math.sin(b) * r1, z], [x + Math.cos(b) * r0, y + Math.sin(b) * r0, z], [0, 0, 1]);
  }
}
/** Flat star in XY. */
export function star(g, x, y, z, r, n = 5, k = 0.45, rot = HP) {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU, d = PI / n;
    g.face([x, y, z], [x + Math.cos(a - d) * r * k, y + Math.sin(a - d) * r * k, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(a + d) * r * k, y + Math.sin(a + d) * r * k, z], [0, 0, 1]);
  }
}
export function diamond(g, x, y, z, rx, ry = rx) { g.face([x, y - ry, z], [x + rx, y, z], [x, y + ry, z], [x - rx, y, z], [0, 0, 1]); }
export function hdiamond(g, x, y, z, rx, rz = rx) { g.face([x, y, z - rz], [x + rx, y, z], [x, y, z + rz], [x - rx, y, z], [0, 1, 0]); }
/** Fitted horizontal quad. */
export const hfit = (g, x, y, z, w, d, s = 1) => g.fit([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], [0, 1, 0], s);

/** Irregular blob outline. */
export function blob(r, R, n = 12, sx = 1, sz = 1, wob = 0.3) {
  const p1 = R() * 6, p2 = R() * 6, out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 + wob * (0.6 * Math.sin(a * 2 + p1) + 0.4 * Math.sin(a * 3 + p2)); out.push([Math.cos(a) * r * k * sx, Math.sin(a) * r * k * sz]); }
  return out;
}
/** Low mound (earth, moss, rubble, cloth heap). */
export function mound(g, x, z, r, h, R, sx = 1, sz = 1, n = 10, y = 0) {
  const p = blob(r, R, n, sx, sz, 0.25), base = g.vcount;
  g.vertex(x, y + h, z, 0, 1, 0, x, z);
  for (const [k, hh] of [[0.55, 0.75], [1, -0.02]]) for (const q of p) { const l = Math.hypot(q[0], q[1]) || 1; g.vertex(x + q[0] * k, y + h * hh, z + q[1] * k, (q[0] / l) * 0.6 * k, 0.8, (q[1] / l) * 0.6 * k, x + q[0] * k, z + q[1] * k); }
  for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % n); g.tri(base, b, a); g.tri(a, b, b + n); g.tri(a, b + n, a + n); }
}
export function flatBlob(g, x, y, z, r, R, sx = 1, sz = 1, n = 12, wob = 0.3) {
  const p = blob(r, R, n, sx, sz, wob), c = g.vertex(x, y, z, 0, 1, 0, x, z);
  for (const q of p) g.vertex(x + q[0], y, z + q[1], 0, 1, 0, x + q[0], z + q[1]);
  for (let i = 0; i < n; i++) g.tri(c, c + 1 + ((i + 1) % n), c + 1 + i);
}

// ---- small contents
export function cbook(g, x, y, z, w, t, d, col, yaw = 0) {
  g.in(x, y, z, yaw, () => {
    M(g, 'leather', col); g.bx(-w / 2, 0, -d / 2, w / 2, t, d / 2, 'y');
    if (!g.lod) { M(g, 'pages', 0.9); g.bx(-w / 2 + 0.012, t * 0.18, -d / 2 - 0.002, w / 2 + 0.002, t * 0.82, d / 2 + 0.002, 'yYx'); }
  });
}
export function stack(g, x, y, z, n, R, s = 1) {
  let h = y;
  for (let i = 0; i < n; i++) { const t = (0.035 + R() * 0.04) * s; cbook(g, x + (R() - 0.5) * 0.04, h, z + (R() - 0.5) * 0.04, (0.17 + R() * 0.08) * s, t, (0.23 + R() * 0.08) * s, mul(R.pick(BOOKS), 0.8 + R() * 0.3), (R() - 0.5) * 1.2); h += t; }
  return h;
}
/** Row of upright books, spines at z. */
export function brow(g, x0, x1, y, z, hMax, R, o = {}) {
  let x = x0;
  while (x < x1 - 0.03) {
    const t = Math.min(x1 - x, 0.035 + R() * 0.05), h = hMax * (0.68 + R() * 0.32), d = 0.16 + R() * 0.05;
    if (R() < (o.gaps ?? 0.03)) { x += 0.08 + R() * 0.1; continue; }
    M(g, 'leather', mul(R.pick(o.cols || BOOKS), 0.6 + R() * 0.5));
    const zf = z - R() * 0.025;
    g.bx(x, y, zf - d, x + t - 0.003, y + h, zf, 'yz');
    if (!g.lod && R() < 0.5) { M(g, 'filler_gilt', 0.8); g.vrect(x + 0.006, y + h * 0.8, x + t - 0.009, y + h * 0.84, zf + 0.002); }
    x += t;
  }
  end(g);
}
/** Textured shelf of books with some relief. */
export function tbooks(g, x0, x1, y, z, h, R, mat = 'books') {
  const hh = Math.min(h, 0.4);
  let x = x0;
  while (x < x1 - 0.05) {
    let w = g.lod ? x1 - x : Math.min(x1 - x, 0.25 + R() * 0.5); if (x1 - x - w < 0.15) w = x1 - x;
    const dz = g.lod ? 0 : R() * 0.03, k = 0.85 + R() * 0.15;
    M(g, mat, 0.75 + R() * 0.25).ao(0.85);
    g.shelfRow(x, x + w, y, hh * k, z - dz, (R() * 4) | 0, R() * 4);
    if (!g.lod) { M(g, 'leather_brown', 0.6).ao(0.7); g.bx(x, y, z - 0.22, x + w, y + hh * k * 0.62, z - dz - 0.004, 'yZz'); }
    x += w;
  }
  end(g);
}
export function cjar(g, x, y, z, r, h, col, seg = 7) {
  M(g, 'filler_jar', col); g.lathe([[r * 0.9, 0], [r, h * 0.1], [r, h * 0.75], [r * 0.7, h * 0.88]], { x, y, z, seg });
  M(g, 'filler_canvas', 0.8); g.cyl(x, y + h * 0.86, z, r * 0.78, r * 0.72, h * 0.14, seg);
}
export function cbottle(g, x, y, z, r, h, col, seg = 6) {
  M(g, 'bottle', col); g.lathe([[r, 0], [r, h * 0.58], [r * 0.35, h * 0.78], [r * 0.35, h], [0, h]], { x, y, z, seg });
}
export function cpot(g, x, y, z, r, h, seg = 8) { g.lathe([[r * 0.65, 0], [r, h * 0.4], [r * 0.9, h * 0.75], [r * 0.55, h * 0.9], [r * 0.62, h], [0, h * 0.97]], { x, y, z, seg, smooth: true }); }
export function cscroll(g, x, y, z, len, r = 0.03, along = 'x') {
  M(g, 'filler_parch', 0.8 + ((x * 7.3 + y * 3.1) % 0.2 + 0.2) % 0.2);
  if (along === 'x') g.rod([x - len / 2, y + r, z], [x + len / 2, y + r, z], r, r, 6); else g.rod([x, y + r, z - len / 2], [x, y + r, z + len / 2], r, r, 6);
}
export function cbox(g, x, y, z, w, h, d, col, mat = 'filler_woodr') { M(g, mat, col); Q(g, x, y + h / 2, z, w, h, d, 0.008); }
export function folded(g, x, y, z, w, d, n, R, cols) {
  for (let i = 0; i < n; i++) { const c = R.pick(cols); FC(g, mul(c, 0.8 + R() * 0.3)); g.bb(x + (R() - 0.5) * 0.03, y + 0.035 + i * 0.07, z, w, 0.07, d, 0.025, { soft: 0.8, wear: 0 }); }
}
/** Leaf card. */
export function leaf(g, x, y, z, a, len, wid, up, droop = 0.3) {
  const c = Math.cos(a), s = Math.sin(a), px = -s * wid, pz = c * wid;
  const P = (t, k) => [x + c * len * t * (1 - up * 0.5) + px * k, y + len * (up * t - droop * t * t), z + s * len * t * (1 - up * 0.5) + pz * k];
  const o = (a * 0.37) % 1;
  g.card(P(0, -0.2), P(0, 0.2), P(0.55, 1), P(0.55, -1), [[o, 0], [o + 0.2, 0], [o + 0.3, 0.3], [o - 0.1, 0.3]]);
  g.card(P(0.55, -1), P(0.55, 1), P(1, 0.05), P(1, -0.05), [[o - 0.1, 0.3], [o + 0.3, 0.3], [o + 0.12, 0.55], [o + 0.08, 0.55]]);
}
export function bush(g, x, y, z, r, n, R, up = 0.8, cols = GREENS) {
  for (let i = 0; i < n; i++) { M(g, 'filler_leaf', mul(R.pick(cols), 0.8 + R() * 0.5)); leaf(g, x, y, z, i * 2.4 + R(), r * (0.7 + R() * 0.5), r * 0.22, up * (0.6 + R() * 0.7), 0.35); }
}
/** Lumpy foliage clump. */
export function clump(g, x, y, z, r, R, sy = 0.8, seg = 7) {
  const ph = R() * 6;
  g.lathe([[0, -r * sy], [r * 0.8, -r * 0.5 * sy], [r, 0], [r * 0.75, r * 0.6 * sy], [0, r * sy]], { x, y, z, seg, smooth: true, rmod: (t, v) => 1 + 0.22 * Math.sin(t * TAU * 3 + ph + v * 5) });
}
/** Leafy mass: a dark core bristling with leaf cards. */
export function foliage(g, x, y, z, r, R, n = 14, sy = 0.75, cols = GREENS) {
  const base = R.pick(cols);
  M(g, 'filler_leaf', mul(base, 0.55)); clump(g, x, y, z, r * 0.62, R, sy, 6);
  const m = g.lod ? Math.ceil(n / 2) : n;
  for (let i = 0; i < m; i++) {
    const a = i * 2.39996 + R() * 0.5, v = (i + 0.5) / m, el = (v - 0.35) * 2.2, c = Math.cos(a), s = Math.sin(a);
    const ce = Math.cos(el * 0.7), se = Math.sin(el * 0.7), L = r * (0.55 + R() * 0.3), w = L * 0.38;
    const ox = x + c * r * 0.4 * ce, oy = y + se * r * 0.5 * sy, oz = z + s * r * 0.4 * ce;
    const dx = c * ce, dy = se * 0.8 - 0.25, dz = s * ce, tw = (R() - 0.5) * 1.2;
    const px = -s * w, py = tw * w, pz = c * w;
    M(g, 'filler_leaf', mul(mix(base, R.pick(cols), 0.5), 0.75 + v * 0.5 + R() * 0.2));
    const o = R();
    g.card([ox, oy, oz], [ox + dx * L * 0.5 + px, oy + dy * L * 0.5 + py, oz + dz * L * 0.5 + pz], [ox + dx * L, oy + dy * L - L * 0.15, oz + dz * L], [ox + dx * L * 0.5 - px, oy + dy * L * 0.5 - py, oz + dz * L * 0.5 - pz], [[o, 0], [o + 0.2, 0.2], [o, 0.4], [o - 0.2, 0.2]]);
  }
}

/** Case carcass centred on origin, back at -d/2. Returns shelf heights. */
export function carcass(g, w, h, d, n, pen, o = {}) {
  const base = o.base ?? 0.12, t = o.t ?? 0.05;
  pen(g);
  both((s) => Q(g, s * (w / 2 - t / 2), h / 2, 0, t, h, d, 0.01));
  if (o.back !== false) { g.ao(0.6); g.bx(-w / 2 + t, 0, -d / 2, w / 2 - t, h, -d / 2 + 0.02, o.closedBack ? 'yYxX' : 'yYxXz'); g.ao(1); }
  if (base > 0) Q(g, 0, base / 2, 0.005, w, base, d + 0.01, 0.01);
  if (o.crown !== false) { Q(g, 0, h + 0.03, 0.02, w + 0.08, 0.07, d + 0.06, 0.015); if (!g.lod) X(g, 0, h - 0.03, 0.01, w + 0.03, 0.05, d + 0.03); }
  else Q(g, 0, h - 0.02, 0, w, 0.04, d, 0.01);
  const ys = [], sh = (h - base) / n;
  for (let i = 0; i < n; i++) { const y = base + i * sh; ys.push(y); if (i) g.bx(-w / 2 + t, y - 0.03, -d / 2 + 0.02, w / 2 - t, y, d / 2 - 0.01, 'xXz'); }
  ys.sh = sh - 0.03;
  return ys;
}
/** Open rack of posts and boards. */
export function rack(g, w, h, d, n, pen, y0 = 0.15) {
  pen(g);
  four(w - 0.06, d - 0.06, (x, z) => Q(g, x, h / 2, z, 0.06, h, 0.06, 0.008));
  const ys = [], sh = (h - y0) / n;
  for (let i = 0; i < n; i++) { const y = y0 + i * sh; ys.push(y); g.bx(-w / 2, y - 0.035, -d / 2, w / 2, y, d / 2); }
  if (!g.lod) { strut(g, [-w / 2 + 0.05, y0, -d / 2 + 0.02], [w / 2 - 0.05, h - 0.1, -d / 2 + 0.02], 0.05, 0.02); }
  ys.sh = sh - 0.04;
  return ys;
}
/** Simple table. */
export function tbl(g, w, d, h, o = {}) {
  const t = o.t ?? 0.05;
  B(g, 0, h - t / 2, 0, w, t, d, 0.014);
  const ix = w - (o.inset ?? 0.16), iz = d - (o.inset ?? 0.16);
  if (o.apron !== false) g.bx(-ix / 2, h - t - 0.1, -iz / 2, ix / 2, h - t, iz / 2, 'Y');
  four(ix, iz, (x, z) => (o.square ? sleg(g, x, z, h - t, o.r ?? 0.035) : tleg(g, x, z, h - t, o.r ?? 0.038)));
  if (o.stretch) { X(g, 0, 0.16, 0, ix, 0.04, 0.04); both((s) => X(g, (s * ix) / 2, 0.16, 0, 0.04, 0.04, iz)); }
}
export function trestle(g, w, d, h, o = {}) {
  const n = o.planks ?? 3;
  if (g.lod || n === 1) B(g, 0, h - 0.03, 0, w, 0.06, d, 0.012);
  else { const k = g.tint; for (let i = 0; i < n; i++) { g.c(mul(k, 0.86 + ((i * 0.37) % 0.14))); B(g, 0, h - 0.03, -d / 2 + (d / n) * (i + 0.5), w, 0.06, d / n - 0.004, 0.01); } g.c(k); }
  const m = w > 3 ? 3 : 2;
  for (let i = 0; i < m; i++) { const x = -w / 2 + 0.35 + ((w - 0.7) * i) / (m - 1); Q(g, x, h / 2, 0, 0.09, h - 0.1, 0.14); Q(g, x, 0.05, 0, 0.11, 0.1, d * 0.85); X(g, x, h - 0.1, 0, 0.09, 0.08, d * 0.9); }
  X(g, 0, 0.3, 0, w - 0.5, 0.09, 0.05);
}
/** Picture frame in XY centred at origin, back at z=0. */
export function frame(g, w, h, f = 0.07, d = 0.05) {
  Q(g, 0, h / 2 + f / 2, d / 2, w + 2 * f, f, d, 0.015); Q(g, 0, -h / 2 - f / 2, d / 2, w + 2 * f, f, d, 0.015);
  Q(g, -w / 2 - f / 2, 0, d / 2, f, h, d, 0.015); Q(g, w / 2 + f / 2, 0, d / 2, f, h, d, 0.015);
}

/** Procedural oil painting in XY: a vertex-coloured landscape or still life. */
export function painting(g, w, h, z, R, kind) {
  const nx = g.lod ? 6 : 14, ny = g.lod ? 5 : 10;
  const skies = [[[0.5, 0.36, 0.2], [0.12, 0.16, 0.22]], [[0.42, 0.4, 0.32], [0.16, 0.22, 0.3]], [[0.5, 0.28, 0.14], [0.2, 0.12, 0.14]], [[0.2, 0.24, 0.3], [0.04, 0.06, 0.12]], [[0.36, 0.34, 0.26], [0.2, 0.2, 0.18]]];
  const [hor, zen] = R.pick(skies), land = R.pick([[0.08, 0.1, 0.04], [0.14, 0.1, 0.05], [0.06, 0.08, 0.06], [0.12, 0.12, 0.07]]);
  const p1 = R() * 6, p2 = R() * 6, hz = 0.35 + R() * 0.2, sx = 0.2 + R() * 0.6;
  kind ??= R.pick(['hills', 'sea', 'castle', 'still', 'hills', 'figure']);
  const col = (u, v) => {
    let c;
    if (kind === 'still' || kind === 'figure') {
      const bg = mix([0.03, 0.025, 0.02], mul(land, 1.3), Math.max(0, 1 - Math.hypot(u - 0.4, v - 0.6) * 1.8));
      c = bg;
      if (kind === 'still') {
        if (v < 0.3) c = mul([0.2, 0.12, 0.06], 0.6 + v);
        const a = Math.hypot((u - 0.4) * 1.2, (v - 0.45) * 1.0), b = Math.hypot(u - 0.65, v - 0.38), e = Math.hypot((u - 0.55) * 2.2, (v - 0.55) * 0.8);
        if (e < 0.16) c = mix([0.1, 0.14, 0.2], [0.4, 0.45, 0.5], clamp(1 - (u - 0.48) * 6, 0, 1));
        if (a < 0.13) c = mix([0.5, 0.12, 0.05], [0.15, 0.03, 0.02], clamp((u - 0.3) * 5 + (0.5 - v) * 3, 0, 1));
        if (b < 0.1) c = mix([0.55, 0.4, 0.1], [0.2, 0.12, 0.03], clamp((u - 0.58) * 6, 0, 1));
      } else {
        const body = Math.hypot((u - 0.5) * 1.0, (v - 0.1) * 0.75), head = Math.hypot((u - 0.5) * 1.25, v - 0.64);
        if (body < 0.36) c = mix(mul(zen, 1.6), [0.25, 0.06, 0.05], 0.5 + 0.5 * Math.sin(p1));
        if (Math.hypot((u - 0.5) * 1.1, v - 0.66) < 0.17) c = [0.08, 0.06, 0.04];
        if (head < 0.12) c = mix([0.5, 0.36, 0.26], [0.25, 0.16, 0.11], clamp((u - 0.42) * 6, 0, 1));
        if (Math.abs(v - 0.47) < 0.04 && Math.abs(u - 0.5) < 0.12) c = [0.5, 0.47, 0.4];
      }
    } else {
      const t = clamp((v - hz) / (1 - hz), 0, 1);
      c = mix(hor, zen, Math.pow(t, 0.7));
      const sun = Math.exp(-((u - sx) ** 2 * 30 + (v - hz - 0.18) ** 2 * 40)); c = mix(c, [0.75, 0.6, 0.38], sun * 0.8);
      const cl = Math.sin(u * 9 + p1 + v * 5) * Math.sin(v * 13 + p2); if (cl > 0.3) c = mix(c, mul(hor, 0.8), 0.35);
      const far = hz + 0.1 + 0.08 * Math.sin(u * 5 + p1) + 0.04 * Math.sin(u * 13 + p2);
      if (kind === 'sea') {
        if (v < hz) { c = mix(mul(zen, 0.5), mix(zen, hor, 0.5), v / hz); c = mix(c, hor, Math.exp(-((u - sx) ** 2) * 60) * 0.6 * (0.5 + 0.5 * Math.sin(v * 60))); }
        if (Math.abs(u - 0.35) < (0.75 - v) * 0.25 && v > hz && v < 0.75) c = [0.45, 0.4, 0.32];
      } else {
        if (v < far) c = mix(zen, hor, 0.35);
        if (kind === 'castle' && Math.abs(u - 0.6) < 0.12 && v < hz + 0.25 + (Math.abs(u - 0.6) < 0.04 || Math.abs(Math.abs(u - 0.6) - 0.1) < 0.03 ? 0.15 : 0)) c = mul(zen, 0.6);
        const near = hz - 0.02 + 0.1 * Math.sin(u * 3.5 + p2) + 0.03 * Math.sin(u * 17);
        if (v < near) c = mul(land, 0.5 + 1.2 * (v / Math.max(near, 0.1)) + 0.2 * Math.sin(u * 20 + v * 9));
        if (Math.hypot((u - 0.15) * 1.3, v - 0.55) < 0.2 + 0.04 * Math.sin(v * 30 + p1) || (Math.abs(u - 0.15) < 0.025 && v < 0.5 && v > 0.2)) c = mul(land, 0.45);
      }
    }
    const vig = 1 - 0.5 * clamp(Math.hypot(u - 0.5, v - 0.5) * 1.6 - 0.4, 0, 1);
    return mul(c, (vig * 1.25) / 0.7 * 0.8);
  };
  M(g, 'filler_paint');
  g.surf(nx, ny, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, z], { facing: [0, 0, 1], onVertex: (q, u, v) => q.c(col(u, v)), su: w, sv: h });
  g.c(1);
}

// ---- cached stamps for built-in geometry
const cache = new Map();
export function cached(key, fn) { let g = cache.get(key); if (!g) { g = new Geo(512, { rng: rng(key) }); fn(g, g.R); cache.set(key, g); } return g; }

/** Kit registration helper. o.tint: 'w'|'w2'|'c'|'c2'|'v'; o.top: surface height; o.cost estimate. */
export function definer(K) {
  return (name, size, fn, o = {}) => {
    const solid = o.solid === undefined ? (Math.max(size[0], size[2]) > 0.55 && size[1] > 0.4 ? { w: size[0] * 0.96, d: size[2] * 0.94, h: size[1] } : null) : o.solid;
    const d = K.def(name, (g, R) => { fn(g, R); end(g); }, { size, ...o, solid });
    if (o.tint) TINT.set(name, o.tint);
    if (o.top) TOP.set(name, o.top);
    COST.set(name, o.cost || Math.round(clamp(150 + size[0] * size[1] * 220, 80, 1400)));
    return d;
  };
}
export { TAU, clamp, lerp, curve, archPts, opening, shift, wt, ct, WOODS, CLOTH, BOOKS, GLASSWARE, GLAZES, GREENS, mul, mix };
