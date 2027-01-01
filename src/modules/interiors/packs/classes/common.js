// Shared materials, palettes and modelling helpers for the classes pack.
import { defineMat, Geo, TAU, clamp, lerp, smoothstep, curve, smooth, bez, qbez, v3, m4, rng, hashString, archFn, archPts, archHalf, opening, shift, offset2, scaleProf, PROFILES } from '../../lib.js';

export { Geo, TAU, clamp, lerp, smoothstep, curve, smooth, bez, qbez, v3, m4, rng, hashString, archFn, archPts, archHalf, opening, shift, offset2, scaleProf, PROFILES };
export const PI = Math.PI, HP = Math.PI / 2;

// ------------------------------------------------------------------ materials
const D = defineMat;
// Defence: cold grey-brown stone, blackened oak, wrought iron
D('classes_dstone', 'ashlar', [0.105, 0.1, 0.098], { rough: 0.84, macro: 1, size: 4.4 });
D('classes_dvault', 'ashlar', [0.085, 0.085, 0.09], { rough: 0.9, macro: 1, size: 2.8 });
D('classes_dtrim', 'trim', [0.14, 0.132, 0.125], { rough: 0.76, macro: 0.7, size: 2.6, bump: 0.8 });
D('classes_dhearth', 'trim', [0.06, 0.055, 0.05], { rough: 0.8, macro: 0.7, size: 2.0, bump: 0.8 });
D('classes_dcarve', 'carving', [0.12, 0.113, 0.106], { rough: 0.8, macro: 0.5 });
D('classes_dfloor', 'flags', [0.075, 0.072, 0.072], { rough: 0.5, macro: 1, size: 4.4 });
D('classes_dstrip', 'flags', [0.04, 0.038, 0.042], { rough: 0.36, macro: 0.8, size: 3.2 });
D('classes_doak', 'wood', [0.058, 0.038, 0.026], { rough: 0.55, wood: true, macro: 0.5 });
D('classes_doak2', 'wood', [0.092, 0.062, 0.04], { rough: 0.55, wood: true, macro: 0.6 });
D('classes_dpanel', 'panel', [0.055, 0.036, 0.025], { rough: 0.5, macro: 0.4 });
D('classes_dboards', 'planks', [0.07, 0.048, 0.032], { rough: 0.55, wood: true, macro: 0.8 });
D('classes_dwall', 'damask', [0.04, 0.055, 0.045], { rough: 0.85, sheen: 0.4, size: 1.3, bump: 0.5, macro: 0.6 });
D('classes_dceil', 'planks', [0.045, 0.032, 0.024], { rough: 0.7, wood: true, macro: 0.8 });
D('classes_dcarvew', 'carving', [0.07, 0.046, 0.03], { rough: 0.55, size: 0.8, bump: 0.7 });
D('classes_iron', 'metal', [0.07, 0.068, 0.066], { rough: 0.55, metal: 0.65 });
D('classes_steel', 'metal', [0.36, 0.36, 0.37], { rough: 0.42, metal: 0.9, size: 0.6 });
D('classes_brass', 'metal', [0.6, 0.43, 0.21], { rough: 0.38, metal: 1, size: 0.5 });
D('classes_gilt', 'metal', [0.72, 0.52, 0.25], { rough: 0.4, metal: 1 });
D('classes_copper', 'metal', [0.66, 0.37, 0.24], { rough: 0.38, metal: 1, size: 0.6 });
D('classes_silver', 'metal', [0.62, 0.62, 0.62], { rough: 0.3, metal: 1, size: 0.5 });
D('classes_bone', 'trim', [0.38, 0.32, 0.235], { rough: 0.6, size: 0.9, bump: 0.9, macro: 1 });
D('classes_horn', 'trim', [0.2, 0.16, 0.12], { rough: 0.45, size: 0.5, bump: 0.6 });
D('classes_drape', 'cloth', [0.075, 0.022, 0.02], { rough: 0.85, sheen: 0.8, size: 0.4 });
D('classes_drape2', 'cloth', [0.03, 0.045, 0.04], { rough: 0.85, sheen: 0.8, size: 0.4 });
D('classes_hide', 'leather', [0.1, 0.075, 0.06], { rough: 0.75, size: 0.8, bump: 0.8, trans: 0.25 });
D('classes_oldbooks', 'books', [0.5, 0.46, 0.43], { rough: 0.6 });
// Charms: honey stone, warm oak, Ravenclaw blue
D('classes_cstone', 'ashlar', [0.3, 0.235, 0.16], { rough: 0.82, macro: 0.8 });
D('classes_ctrim', 'trim', [0.36, 0.29, 0.2], { rough: 0.72, macro: 0.5 });
D('classes_chearth', 'trim', [0.15, 0.115, 0.08], { rough: 0.75, macro: 0.5 });
D('classes_ccarve', 'carving', [0.34, 0.27, 0.19], { rough: 0.78, macro: 0.4 });
D('classes_cwood', 'carving', [0.15, 0.09, 0.045], { rough: 0.5, size: 0.6, bump: 0.6 });
D('classes_cvault', 'plaster', [0.36, 0.29, 0.2], { rough: 0.9, macro: 0.6 });
D('classes_csky', 'plaster', [0.06, 0.09, 0.17], { rough: 0.85, macro: 0.7 });
D('classes_coak', 'wood', [0.13, 0.075, 0.038], { rough: 0.45, wood: true, macro: 0.4 });
D('classes_coak2', 'wood', [0.19, 0.115, 0.058], { rough: 0.45, wood: true, macro: 0.5 });
D('classes_cpanel', 'panel', [0.12, 0.07, 0.036], { rough: 0.46, macro: 0.3 });
D('classes_cfloor', 'parquet', [0.15, 0.092, 0.05], { rough: 0.36, macro: 0.7 });
D('classes_cboards', 'planks', [0.14, 0.088, 0.048], { rough: 0.5, wood: true, macro: 0.8 });
D('classes_inlay', 'wood', [0.26, 0.17, 0.09], { rough: 0.36, wood: true, macro: 0.3 });
D('classes_inlayd', 'wood', [0.06, 0.035, 0.022], { rough: 0.36, wood: true, macro: 0.3 });
D('classes_blue', 'cloth', [0.03, 0.045, 0.1], { rough: 0.85, sheen: 0.5, size: 0.35 });
D('classes_velvet', 'cloth', [0.6, 0.6, 0.6], { rough: 0.85, sheen: 0.6, size: 0.3 });
D('classes_damask', 'damask', [0.07, 0.1, 0.17], { rough: 0.8, sheen: 0.5, size: 1.1, bump: 0.5 });
D('classes_damask2', 'damask', [0.2, 0.075, 0.045], { rough: 0.8, sheen: 0.5, size: 1.0, bump: 0.5 });
D('classes_rug', 'damask', [0.06, 0.085, 0.16], { rough: 0.95, sheen: 0.3, size: 1.4, bump: 0.3 });
D('classes_fwall', 'damask', [0.06, 0.075, 0.12], { rough: 0.85, sheen: 0.4, size: 1.0, bump: 0.4, macro: 0.3 });
D('classes_fceil', 'plaster', [0.2, 0.155, 0.105], { rough: 0.9, macro: 0.6 });
D('classes_rugtex', 'rug', [0.85, 0.8, 0.75], { rough: 0.95, sheen: 0.3, fit: true });
D('classes_weave', 'damask', [0.7, 0.7, 0.7], { rough: 0.95, sheen: 0.25, size: 0.7, bump: 0.3, macro: 0.8 });
D('classes_weave2', 'cloth', [0.7, 0.7, 0.7], { rough: 0.95, sheen: 0.25, size: 0.35, macro: 0.8 });
D('classes_books', 'books', [1, 0.96, 0.9], { rough: 0.55 });
D('classes_spine', 'leather', [0.6, 0.56, 0.52], { rough: 0.5, size: 0.5 });
// misc
D('classes_wax', null, [0.46, 0.37, 0.25], { rough: 0.5, trans: 0.3 });
D('classes_waxglow', null, [0.4, 0.32, 0.2], { mode: 'glow', emit: 0.5, grouped: 1, floorGlow: 0.3, rough: 0.5, spec: 0.3 });
D('classes_chalk', null, [0.5, 0.5, 0.47], { rough: 0.95 });
D('classes_slate', 'trim', [0.035, 0.042, 0.04], { rough: 0.75, size: 1.4, bump: 0.3 });
D('classes_ink', null, [0.03, 0.02, 0.015], { rough: 0.9 });
D('classes_plume', null, [0.5, 0.47, 0.42], { rough: 0.8, sheen: 0.4, trans: 0.4 });
D('classes_flesh', 'leather', [0.8, 0.8, 0.8], { rough: 0.4, size: 0.25, bump: 0.6, trans: 0.4 });
D('classes_spec', null, [0.45, 0.45, 0.45], { mode: 'glow', rough: 0.4, emit: 0.1, spec: 0.4, trans: 0.4 });
D('classes_glass', null, [0.1, 0.12, 0.11], { mode: 'glassT', rough: 0.05, opacity: 0.05, cls: 'transparent' });
D('classes_brine', null, [0.14, 0.14, 0.14], { mode: 'glassT', rough: 0.06, opacity: 0.22, cls: 'transparent' });
D('classes_jar', null, [0.2, 0.2, 0.2], { mode: 'glow', rough: 0.14, emit: 0.3, spec: 0.6 });
D('classes_jar2', null, [0.16, 0.16, 0.16], { mode: 'glow', rough: 0.14, emit: 0.07, spec: 0.6 });
D('classes_back', null, [0.1, 0.1, 0.1], { mode: 'glow', rough: 0.9, emit: 0.35, spec: 0 });
D('classes_ember', null, [0.1, 0.05, 0.02], { mode: 'glow', emit: 2.2 });
D('classes_soft', null, [0.2, 0.2, 0.2], { mode: 'glow', emit: 0.6, rough: 0.5 });
D('classes_lamp', null, [0.4, 0.32, 0.22], { mode: 'glow', emit: 1.8, grouped: 1, floorGlow: 0.5, rough: 0.3 });
D('classes_shade', null, [0.3, 0.22, 0.14], { mode: 'glow', emit: 0.55, grouped: 1, floorGlow: 0.4, rough: 0.7 });
D('classes_screen', null, [0.05, 0.05, 0.05], { mode: 'glow', emit: 0.75, rough: 0.95, spec: 0 });
D('classes_ward', null, [0.05, 0.06, 0.07], { mode: 'swirl', emit: 0.8, rough: 0.2 });
D('classes_foe', null, [0.05, 0.06, 0.06], { mode: 'swirl', emit: 0.12, rough: 0.15 });
D('classes_coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.4, size: 0.6, rough: 0.9 });
D('classes_stars', null, [0.02, 0.03, 0.07], { mode: 'stars', emit: 0.7 });
D('classes_globe', 'chart', [0.95, 0.88, 0.75], { rough: 0.35 });
D('classes_leaf', 'leaves', [0.4, 0.42, 0.36], { rough: 0.7, trans: 0.4, size: 0.5 });
D('classes_parch', 'plaster', [0.36, 0.29, 0.19], { rough: 0.85, size: 0.8, bump: 0.3 });
D('classes_mirror', null, [0.3, 0.32, 0.32], { mode: 'mirror', rough: 0.12, metal: 1 });

export const IRON = 'classes_iron', BRASS = 'classes_brass', GILT = 'classes_gilt', BONE = 'classes_bone';
export const DOAK = 'classes_doak', DOAK2 = 'classes_doak2', COAK = 'classes_coak', COAK2 = 'classes_coak2';

// ------------------------------------------------------------------ palettes
export const AMBER = [1.0, 0.6, 0.3], CANDLE = [1.0, 0.64, 0.34], FIREC = [1.0, 0.5, 0.22], MOON = [0.45, 0.6, 1.0], PALE = [1.0, 0.78, 0.56];
export const SPINES = [[0.32, 0.07, 0.05], [0.22, 0.11, 0.05], [0.08, 0.14, 0.09], [0.07, 0.1, 0.2], [0.4, 0.26, 0.12], [0.13, 0.085, 0.06], [0.4, 0.13, 0.06], [0.48, 0.4, 0.28], [0.18, 0.17, 0.09], [0.28, 0.16, 0.07], [0.1, 0.16, 0.17], [0.24, 0.08, 0.1]];
export const DSPINES = [[0.1, 0.07, 0.06], [0.18, 0.05, 0.045], [0.07, 0.1, 0.08], [0.14, 0.1, 0.07], [0.06, 0.06, 0.07], [0.22, 0.17, 0.12], [0.09, 0.08, 0.12], [0.26, 0.21, 0.15]];
export const CLOTHS = [[0.36, 0.07, 0.05], [0.08, 0.18, 0.11], [0.08, 0.12, 0.28], [0.5, 0.33, 0.1], [0.26, 0.12, 0.16], [0.1, 0.22, 0.24], [0.4, 0.2, 0.08]];
export const BRINES = [[0.75, 0.5, 0.14], [0.4, 0.58, 0.18], [0.7, 0.32, 0.1], [0.22, 0.52, 0.36], [0.6, 0.54, 0.26], [0.28, 0.46, 0.55]];
export const HOUSE = [[[0.3, 0.04, 0.03], [0.6, 0.4, 0.1]], [[0.04, 0.14, 0.07], [0.5, 0.5, 0.5]], [[0.05, 0.08, 0.22], [0.5, 0.32, 0.14]], [[0.5, 0.33, 0.06], [0.05, 0.045, 0.04]]];

export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const deep = (c, k = 1) => c.map((v) => Math.min(1, Math.max(0.02, Math.pow(v, 2.2) * k)));
export const jit = (r, a) => (r() - 0.5) * 2 * a;
export const ease = (k) => k * k * (3 - 2 * k);

// ------------------------------------------------------------------ templates
const cache = new Map();
export function tmpl(key, fn, lod = 0) {
  const k = lod ? key + ':' + lod : key; let t = cache.get(k);
  if (!t) { t = new Geo(1024, { lod, rng: rng(hashString(key)) }); fn(t, t.R); cache.set(k, t); }
  return t;
}
const ONE = [1, 1, 1];
export function put(g, t, x, y, z, rot = 0, s = 1, tint) {
  if (g.dry) return g;
  g.push(m4.compose([x, y, z], rot, s)); g.stamp(t, tint || ONE); return g.pop();
}
export const stampAt = (g, key, fn, x, y, z, rot, s, tint) => (g.dry ? g : put(g, tmpl(key, fn, g.lod), x, y, z, rot, s, tint));

// ------------------------------------------------------------------ fast quads
export function q4(g, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz) {
  if (g.dry) return 0;
  const k = g.vcount, vert = Math.abs(ny) < 0.7, ax_ = Math.abs(nz) > Math.abs(nx);
  const U = (x, z) => (vert && !ax_ ? z : x), V = (y, z) => (vert ? y : z);
  g.vertex(ax, ay, az, nx, ny, nz, U(ax, az), V(ay, az)); g.vertex(bx, by, bz, nx, ny, nz, U(bx, bz), V(by, bz));
  g.vertex(cx, cy, cz, nx, ny, nz, U(cx, cz), V(cy, cz)); g.vertex(dx, dy, dz, nx, ny, nz, U(dx, dz), V(dy, dz));
  g.tri(k, k + 1, k + 2); g.tri(k, k + 2, k + 3); return k;
}
export const fz = (g, x0, y0, x1, y1, z) => q4(g, x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, 0, 0, 1);
export const fzn = (g, x0, y0, x1, y1, z) => q4(g, x1, y0, z, x0, y0, z, x0, y1, z, x1, y1, z, 0, 0, -1);
export const fxp = (g, x, y0, y1, z0, z1) => q4(g, x, y0, z1, x, y0, z0, x, y1, z0, x, y1, z1, 1, 0, 0);
export const fxn = (g, x, y0, y1, z0, z1) => q4(g, x, y0, z0, x, y0, z1, x, y1, z1, x, y1, z0, -1, 0, 0);
export const fy = (g, x0, z0, x1, z1, y) => q4(g, x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, 0, 1, 0);
export const fyn = (g, x0, z0, x1, z1, y) => q4(g, x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, 0, -1, 0);

/** Horizontal member along x, chamfered front. */
export function rail(g, x0, x1, y0, y1, z0, z1, b = 0.008) {
  if (g.dry) return;
  b = Math.min(b, (y1 - y0) * 0.3); const zc = z1 - b, s = 0.7071;
  const st = (ya, za, yb, zb, ny, nz) => { const k = g.vcount; g.vertex(x0, ya, za, 0, ny, nz, ya + za, x0); g.vertex(x1, ya, za, 0, ny, nz, ya + za, x1); g.vertex(x1, yb, zb, 0, ny, nz, yb + zb, x1); g.vertex(x0, yb, zb, 0, ny, nz, yb + zb, x0); g.quadIdx(k, k + 1, k + 2, k + 3); };
  st(y0, z0, y0, zc, -1, 0); st(y0, zc, y0 + b, z1, -s, s); st(y0 + b, z1, y1 - b, z1, 0, 1); st(y1 - b, z1, y1, zc, s, s); st(y1, zc, y1, z0, 1, 0);
}
/** Vertical member, chamfered front. */
export function stile(g, x0, x1, y0, y1, z0, z1, b = 0.01) {
  if (g.dry) return;
  b = Math.min(b, (x1 - x0) * 0.3); const zc = z1 - b, s = 0.7071;
  const st = (xa, za, xb, zb, nx, nz) => { const k = g.vcount; g.vertex(xa, y0, za, nx, 0, nz, xa + za, y0); g.vertex(xb, y0, zb, nx, 0, nz, xb + zb, y0); g.vertex(xb, y1, zb, nx, 0, nz, xb + zb, y1); g.vertex(xa, y1, za, nx, 0, nz, xa + za, y1); g.quadIdx(k, k + 1, k + 2, k + 3); };
  st(x0, z0, x0, zc, -1, 0); st(x0, zc, x0 + b, z1, -s, s); st(x0 + b, z1, x1 - b, z1, 0, 1); st(x1 - b, z1, x1, zc, s, s); st(x1, zc, x1, z0, 1, 0);
}
/** Raised fielded panel. */
export function field(g, x0, y0, x1, y1, z, d = 0.02, m = 0.05) {
  m = Math.min(m, (x1 - x0) * 0.3, (y1 - y0) * 0.3);
  const a = x0 + m, b = x1 - m, c = y0 + m, e = y1 - m, zf = z + d, l = Math.hypot(m, d), s = d / l, t = m / l;
  fz(g, a, c, b, e, zf);
  q4(g, x0, y0, z, x1, y0, z, b, c, zf, a, c, zf, 0, -s, t); q4(g, a, e, zf, b, e, zf, x1, y1, z, x0, y1, z, 0, s, t);
  q4(g, x0, y0, z, a, c, zf, a, e, zf, x0, y1, z, -s, 0, t); q4(g, b, c, zf, x1, y0, z, x1, y1, z, b, e, zf, s, 0, t);
}
/** Framed panelling on the XY plane. */
export function panelling(g, x0, x1, y0, y1, z = 0, o = {}) {
  if (x1 - x0 < 0.15 || y1 - y0 < 0.15) return;
  const nx = o.nx || Math.max(1, Math.round((x1 - x0) / (o.pitch || 0.6))), ny = o.ny || Math.max(1, Math.round((y1 - y0) / (o.row || 1.0)));
  const f = o.f || 0.07, d = o.d || 0.025, w = (x1 - x0) / nx, h = (y1 - y0) / ny;
  g.ao(0.8); fz(g, x0, y0, x1, y1, z); g.ao(1);
  for (let i = 0; i <= nx; i++) { const x = x0 + i * w; stile(g, Math.max(x0, x - f / 2), Math.min(x1, x + f / 2), y0, y1, z, z + d, 0.008); }
  for (let j = 0; j <= ny; j++) { const y = y0 + j * h; rail(g, x0, x1, Math.max(y0, y - f / 2), Math.min(y1, y + f / 2), z, z + d - 0.002, 0.008); }
  if (o.field !== false) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) field(g, x0 + i * w + f / 2 + 0.03, y0 + j * h + f / 2 + 0.03, x0 + (i + 1) * w - f / 2 - 0.03, y0 + (j + 1) * h - f / 2 - 0.03, z, d * 0.8, 0.05);
}
/** Gothic blind-tracery panel on XY. */
export function gothicPanel(g, x0, x1, y0, y1, z = 0, o = {}) {
  const n = o.n || Math.max(1, Math.round((x1 - x0) / (o.pitch || 0.4))), w = (x1 - x0) / n, h = y1 - y0, d = o.d || 0.03;
  g.ao(0.75); fz(g, x0, y0, x1, y1, z); g.ao(1);
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * w, pts = shift(opening(o.shape || 'gothic', w - 0.08, h - 0.1, 4, Math.min(h * 0.5, w * 0.8)), cx, y0 + 0.05);
    g.wallHole(cx - w / 2, cx + w / 2, y0, y1, pts, z + d, { depth: d, aoIn: 0.6, bottom: true });
  }
}

// ------------------------------------------------------------------ shapes
export function ell(g, x, y, z, rx, ry, rz, seg = 10, rot) {
  const rings = Math.max(3, Math.round(g.seg(seg) / 2)), p = [];
  for (let i = 0; i <= rings; i++) { const a = -HP + (PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a), Math.sin(a)]); }
  return g.in(x, y, z, rot || 0, () => g.lathe(p, { seg, smooth: true }), [rx, ry, rz]);
}
export function limb(g, pts, r0, r1 = r0, seg = 6, n = 3, rf) {
  const path = n > 1 && pts.length > 2 ? smooth(pts, g.lod ? 1 : n) : pts;
  return g.tube(path, rf || ((t) => lerp(r0, r1, t)), { seg });
}
/** Long bone between a and b with swollen ends. */
export function bone(g, a, b, r, seg = 7, o = {}) {
  return g.along(a, b, (L) => {
    const k = o.k || 1.7, e = Math.min(0.3, (r * 2.2) / L);
    const prof = [[0, -r * 0.5], [r * k * 0.8, -r * 0.2], [r * k, L * e * 0.5], [r * 1.05, L * e * 1.6], [r * 0.85, L * 0.5], [r * 1.05, L * (1 - e * 1.6)], [r * k * 0.95, L * (1 - e * 0.5)], [r * k * 0.75, L + r * 0.2], [0, L + r * 0.5]];
    if (o.flat) g.in(0, 0, 0, 0, () => g.lathe(prof, { seg, smooth: true }), [1, 1, o.flat]); else g.lathe(prof, { seg, smooth: true });
  }, o.up);
}
/** Spindle / leaf-shaped solid from a to b. */
export function spindle(g, a, b, r, seg = 8, o = {}) {
  return g.along(a, b, (len) => {
    const k = o.k || 6, pk = o.peak ?? 0.5;
    const prof = curve(k, (t) => { const q = t < pk ? (t / pk) * 0.5 : 0.5 + ((t - pk) / (1 - pk)) * 0.5; return [t === 0 || t === 1 ? 0 : Math.max(0.0005, Math.sin(q * PI) ** (o.pow || 0.7) * r), t * len]; });
    if (o.sx || o.sz) g.in(0, 0, 0, 0, () => g.lathe(prof, { seg, smooth: true }), [o.sx || 1, 1, o.sz || 1]); else g.lathe(prof, { seg, smooth: true });
  }, o.up);
}
/** Curved spike / horn / tooth through points. */
export const spike = (g, pts, r, seg = 6, n = 3) => limb(g, pts, r, 0.001, seg, n, (t) => Math.max(0.0008, r * Math.pow(1 - t, 0.8)));

/**
 * Lofted organic solid along a path. sec(t) -> [halfWidth, up, down]. Cross-section is a superellipse.
 * o: {seg, up, pow, n, mod(t,a)->k, caps}
 */
export function loft(g, path, sec, o = {}) {
  if (g.dry) return g;
  const n = path.length, seg = g.seg(o.seg || 10, 4), up = o.up || [0, 1, 0], pw = o.pow || 1;
  const F = path.map((p, i) => {
    const T = v3.norm(v3.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    let S = v3.cross(T, up); if (v3.len(S) < 1e-4) S = v3.cross(T, [1, 0, 0]); S = v3.norm(S);
    return { p, T, S, U: v3.cross(S, T), s: sec(i / (n - 1), i) };
  });
  const P = (u, v) => {
    const f = F[Math.round(v * (n - 1))], a = u * TAU; let c = Math.cos(a), s = Math.sin(a);
    if (pw !== 1) { c = Math.sign(c) * Math.abs(c) ** pw; s = Math.sign(s) * Math.abs(s) ** pw; }
    const k = o.mod ? o.mod(v, a) : 1, w = f.s[0] * c * k, h = (s > 0 ? f.s[1] : f.s[2] ?? f.s[1]) * s * k;
    return [f.p[0] + f.S[0] * w + f.U[0] * h, f.p[1] + f.S[1] * w + f.U[1] * h, f.p[2] + f.S[2] * w + f.U[2] * h];
  };
  // du runs S->U and cross(U,T) = -S, so the default winding faces inward
  return g.surf(seg, n - 1, P, { wrap: true, flip: true, onVertex: o.onVertex, ao: o.ao });
}
/** Piecewise interpolation over keys [[t, ...vals]]. */
export function keys(K) {
  return (t) => {
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], u = ease(clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1));
    return a.slice(1).map((v, j) => lerp(v, b[j + 1], u));
  };
}
/** Arc-length sampler over a smoothed polyline. */
export function spline(ctrl, n = 12) {
  const P = smooth(ctrl, n), acc = [0];
  for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + v3.dist(P[i], P[i - 1]));
  const L = acc[acc.length - 1];
  const at = (t) => { const s = clamp(t, 0, 1) * L; let i = 1; while (i < P.length - 1 && acc[i] < s) i++; return v3.lerp(P[i - 1], P[i], (s - acc[i - 1]) / (acc[i] - acc[i - 1] || 1)); };
  at.L = L; at.tan = (t) => v3.norm(v3.sub(at(Math.min(1, t + 0.01)), at(Math.max(0, t - 0.01))));
  at.pts = (k, t0 = 0, t1 = 1) => curve(k, (u) => at(lerp(t0, t1, u)));
  return at;
}
/** Frame matrix at p with +Z along f and +Y near up. */
export function basis(p, f, up = [0, 1, 0], s = 1) {
  const Z = v3.norm(f); let X = v3.cross(up, Z); if (v3.len(X) < 1e-4) X = v3.cross([1, 0, 0], Z); X = v3.norm(X); const Y = v3.cross(Z, X);
  return new Float32Array([X[0] * s, X[1] * s, X[2] * s, 0, Y[0] * s, Y[1] * s, Y[2] * s, 0, Z[0] * s, Z[1] * s, Z[2] * s, 0, p[0], p[1], p[2], 1]);
}
export function inB(g, p, f, fn, up, s = 1) { g.push(basis(p, f, up, s)); fn(g); return g.pop(); }

export const ringV = (g, x, y, z, R, r, seg = 16, tseg = 4, yaw = 0) => g.in(x, y, z, [HP, yaw, 0], () => g.torus(0, 0, 0, R, r, seg, tseg));
export const discV = (g, x, y, z, r, seg = 16) => g.in(x, y, z, [HP, 0, 0], () => g.disc(0, 0, 0, r, seg));
export const cylV = (g, x, y, z, r, d, seg = 12, r1 = r) => g.in(x, y, z, [HP, 0, 0], () => g.cyl(0, 0, 0, r, r1, d, seg, 3));
export const hoop = (g, x, y, z, R, w, t, seg = 32) => g.lathe([[R - t, -w / 2], [R, -w / 2], [R, w / 2], [R - t, w / 2], [R - t, -w / 2]], { x, y, z, seg, crease: 30 });
/** Flat annulus on the floor. */
export function annulus(g, x, y, z, r0, r1, seg = 48, a0 = 0, a1 = TAU) {
  for (let i = 0; i < seg; i++) {
    const a = lerp(a0, a1, i / seg), b = lerp(a0, a1, (i + 1) / seg);
    g.face([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y, z + Math.sin(b) * r1], [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], [0, 1, 0]);
  }
}
/** Radial gradient disc facing +Y. */
export function glowDisc(g, x, y, z, r, seg, col, edge = 0.3, k = 2) {
  if (g.dry) return;
  g.c(col); const c = g.vertex(x, y, z, 0, 1, 0, 0, 0);
  const rings = [[0.55, 0.85], [1, edge]];
  for (const [rr, m] of rings) { g.c(mul(col, m)); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, px = Math.cos(a) * r * rr, pz = -Math.sin(a) * r * rr; g.vertex(x + px, y, z + pz, 0, 1, 0, px * k, pz * k); } }
  for (let i = 0; i < seg; i++) { g.tri(c, c + 1 + i, c + 2 + i); const a = c + 1 + i, b = a + seg + 1; g.tri(a, b, b + 1); g.tri(a, b + 1, a + 1); }
  g.c(1);
}
/** Vertical gradient panel facing +Z. fn(u,v)->colour. */
export function gradPanel(g, x0, y0, x1, y1, z, fn, n = 6) {
  g.surf(n, n, (u, v) => [lerp(x0, x1, u), lerp(y0, y1, v), z], { facing: [0, 0, 1], onVertex: (q, u, v) => q.c(fn(u, v)), uv: (u, v) => [(u - 0.5) * (x1 - x0) * 2, (v - 0.5) * (y1 - y0) * 2] });
  g.c(1);
}
export function stroke(g, pts, w, z) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2, ex = (dx / l) * w * 0.3, ey = (dy / l) * w * 0.3;
    g.face([a[0] - nx - ex, a[1] - ny - ey, z], [b[0] - nx + ex, b[1] - ny + ey, z], [b[0] + nx + ex, b[1] + ny + ey, z], [a[0] + nx - ex, a[1] + ny - ey, z], [0, 0, 1]);
  }
}
export const circ = (cx, cy, r, n = 20, a0 = 0, a1 = TAU, ry = r) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
export function starPts(n, r0, r1, ph = HP, cx = 0, cy = 0) { const o = []; for (let i = 0; i < n * 2; i++) { const a = ph + (i / (n * 2)) * TAU, r = i % 2 ? r0 : r1; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export function topAt(pts, x) { let y = -1e9; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; }
export function halfAt(pts, y) { let w = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) w = Math.max(w, Math.abs(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])))); } return w; }
/** Angular rune glyph. */
export function glyph(g, x, y, s, z, seed, w = s * 0.18) {
  const r = rng(seed * 977 + 13), P = (i, j) => [x + (i - 1) * s * 0.5, y + (j - 1.5) * s * 0.6];
  stroke(g, [P(1, 0), P(1, 3)], w, z);
  for (let k = 0; k < 3; k++) { const j = r.int(0, 3), i = r() < 0.5 ? 0 : 2; stroke(g, [P(1, j), P(i, clamp(j + r.int(-1, 1), 0, 3))], w, z); }
}
/** Lines of scribbled handwriting. */
export function scribble(g, r, x0, x1, y, lines, lh = 0.1, z = 0, w = 0.008) {
  for (let l = 0; l < lines; l++) {
    let x = x0 + (l % 4 === 0 ? 0 : lh * 0.5); const end = x1 - r() * (x1 - x0) * 0.35, yy = y - l * lh;
    while (x < end - lh * 0.5) {
      const len = Math.min(end - x, lh * (0.8 + r() * 2.2)), n = Math.max(2, Math.round(len / (lh * 0.22))), pts = [];
      for (let i = 0; i <= n; i++) pts.push([x + (len * i) / n, yy + (i % 2 ? lh * (0.25 + r() * 0.2) : 0)]);
      stroke(g, pts, w, z); x += len + lh * 0.45;
    }
  }
}

const TURN = {
  bal: [[1.2, 0], [1.2, 0.08], [0.8, 0.12], [1.35, 0.3], [1.1, 0.42], [0.6, 0.7], [0.75, 0.82], [1.1, 0.86], [0.8, 0.9], [1, 1]],
  slim: [[0.7, 0], [0.9, 0.04], [0.6, 0.1], [0.8, 0.5], [1.3, 0.62], [0.8, 0.7], [1.2, 0.76], [0.9, 0.8], [1.1, 1]],
  col: [[1.5, 0], [1.5, 0.06], [1.1, 0.1], [1.3, 0.14], [1, 0.18], [0.9, 0.86], [1.2, 0.9], [1.5, 1]],
  finial: [[1, 0], [0.6, 0.15], [1.1, 0.35], [1, 0.5], [0.4, 0.65], [0.5, 0.75], [0, 1]],
  vase: [[1.3, 0], [1.3, 0.05], [0.7, 0.12], [1.4, 0.35], [1.2, 0.5], [0.55, 0.72], [0.6, 0.9], [1.2, 1]],
  leg: [[0.7, 0], [1, 0.05], [0.7, 0.12], [1.3, 0.4], [0.75, 0.68], [1.05, 0.75], [0.8, 0.8], [1, 0.86], [1, 1]],
};
export function turned(g, x, y, z, h, r, kind = 'bal', seg = 8) {
  if (g.lod) return g.cyl(x, y, z, r, kind === 'finial' ? 0 : r, h, 5, 0);
  return g.lathe(TURN[kind].map(([a, b]) => [a * r, b * h]), { x, y, z, seg });
}
export const finial = (g, x, y, z, h = 0.2, r = 0.04, seg = 8) => turned(g, x, y, z, h, r, 'finial', seg);
export function pinnacle(g, x, y, z, h, w) {
  g.blk(x, y, z, w, h * 0.42, w, w * 0.08, { skip: 'y' });
  g.blk(x, y + h * 0.41, z, w * 1.2, h * 0.05, w * 1.2, w * 0.06);
  g.lathe([[w * 0.62, 0], [w * 0.5, h * 0.06], [w * 0.08, h * 0.46], [w * 0.2, h * 0.48], [0, h * 0.56]], { x, y: y + h * 0.45, z, seg: 4, phase: PI / 4, flat: true });
}
export function rosette(g, x, y, z, r = 0.06, mat = GILT) {
  stampAt(g, 'ros' + mat, (q) => { q.m(mat); q.in(0, 0, 0, [HP, 0, 0], () => q.lathe([[1, 0], [0.95, 0.15], [0.6, 0.25], [0.4, 0.3], [0.3, 0.5], [0, 0.55]], { seg: 12, rmod: (u, v) => (v < 0.5 ? 1 - 0.18 * (Math.round(u * 12) % 2) : 1) })); }, x, y, z, 0, r);
}
/** Scroll bracket projecting +z from z, hanging h below y. */
export function bracket(g, x, y, z, d, h, w = 0.08) {
  const pts = [[0, 0], [1, 0], [1, -0.1]];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * HP; pts.push([0.92 - 0.78 * Math.sin(a), -0.14 - 0.74 * (1 - Math.cos(a))]); }
  pts.push([0.16, -0.92], [0.1, -1], [0, -1]);
  g.in(x, y, z, -HP, () => g.prism(pts.map(([a, b]) => [a * d, b * h]), -w / 2, w / 2));
}
/** Extrude a side profile [[z,y],...] across x. */
export const sidePrism = (g, x, pts, w, bev = 0) => g.in(x, 0, 0, -HP, () => g.prism(pts, -w / 2, w / 2, bev ? { bevel: bev } : {}));
export function frameRect(g, x0, y0, x1, y1, z, w = 0.05, d = 0.03) {
  const pts = [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  return g.sweep(pts.map((p) => [p[0], p[1], z]), [[0, 0], [d * 0.7, w * 0.15], [d, w * 0.5], [d * 0.6, w * 0.85], [0, w]], { side: [0, 0, 1], center: [-d, w / 2], loop: true, crease: 50 });
}
/** Moulding wrapping front and sides of a box [x0,x1]x[z0,z1]. */
export function wrap(g, x0, x1, z0, z1, y, prof, d, h, all = false) {
  return g.mouldPath(all ? [[x0, z0], [x0, z1], [x1, z1], [x1, z0], [x0, z0]] : [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], y, prof, d, h, { loop: all });
}
export function gear(g, r, teeth, th = 0.01, spokes = 4) {
  const pts = [];
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * TAU, d = TAU / teeth; for (const [f, k] of [[0, 0.86], [0.2, 1], [0.5, 1], [0.7, 0.86]]) pts.push([Math.cos(a + d * f) * r * k, Math.sin(a + d * f) * r * k]); }
  if (!spokes) return g.prism(pts, -th / 2, th / 2);
  const inner = pts.map(([px, py]) => { const l = Math.hypot(px, py); return [(px / l) * r * 0.68, (py / l) * r * 0.68]; });
  g.band([...inner, inner[0]], [...pts, pts[0]], -th / 2, th / 2);
  for (let i = 0; i < spokes; i++) g.in(0, 0, 0, [0, 0, (i / spokes) * PI], () => g.bx(-r * 0.7, -r * 0.06, -th * 0.35, r * 0.7, r * 0.06, th * 0.35));
  cylV(g, 0, 0, -th, r * 0.18, th * 2, 8);
}
export function chain(g, a, b, link = 0.1, drop = 0) {
  if (g.dry) return;
  const L = v3.dist(a, b) + drop * 0.8, n = Math.max(2, Math.round(L / (link * 0.78)));
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  if (g.lod > 0 || n > 70) { if (drop) g.sag(a, b, drop, link * 0.2, 8, 4); else g.rod(a, b, link * 0.2, link * 0.2, 4, false); return; }
  const mat = g.matName || IRON;
  const src = tmpl('link' + mat, (q) => { q.m(mat); const p = []; for (let i = 0; i <= 6; i++) { const t = (i / 6) * TAU, c = Math.cos(t), s = Math.sin(t); p.push([c * 0.3, s * 0.42 + Math.sign(s) * 0.16 * Math.min(1, Math.abs(s) * 3), 0]); } q.tube(p, 0.1, { seg: 3 }); });
  for (let i = 0; i < n; i++) g.along(at(i / n), at((i + 1) / n), (len) => put(g, src, 0, len / 2, 0, (i % 2) * HP, link));
}
/** Hanging rod with a short length of chain at the bottom. */
export function hang(g, x, y, z, top, cl = 1.2, link = 0.1) {
  const m = Math.min(top, y + cl);
  chain(g, [x, y, z], [x, m, z], link);
  if (top > m) g.rod([x, m, z], [x, top + 0.1, z], link * 0.16, link * 0.16, 4, false);
}
export function scrollLeg(g, h, out, r = 0.025, seg = 6) {
  limb(g, [[0, h, 0.02], [0, h * 0.8, out * 0.45], [0, h * 0.5, out * 0.5], [0, h * 0.2, out * 0.8], [0, r, out]], r * 1.3, r * 0.8, seg, 4);
  g.ball(0, r * 1.1, out, r * 1.4, 6);
}
export function tripod(g, x, y, z, h, out, r = 0.02, n = 3) { for (let i = 0; i < n; i++) g.in(x, y, z, (i / n) * TAU + 0.5, () => scrollLeg(g, h, out, r, 5)); }
export function globe(g, x, y, z, r, seg = 20, su = 2, sv = 1) {
  return g.surf(seg, seg >> 1, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI * 0.999; return [x + Math.cos(b) * Math.cos(a) * r, y + Math.sin(b) * r, z - Math.cos(b) * Math.sin(a) * r]; }, { wrap: true, su, sv });
}
/** Darken vertices emitted since `from` by fn in output space. */
export function shadeCol(g, from, fn) {
  if (g.dry) return;
  const f = g.f32, w = g.u32;
  for (let i = from; i < g.vcount; i++) {
    const o = i << 4, k = clamp(fn(f[o], f[o + 1], f[o + 2], f[o + 4], f[o + 5], f[o + 6]), 0, 1), c = w[o + 10];
    w[o + 10] = (((c & 255) * k) | ((((c >> 8) & 255) * k) << 8) | ((((c >> 16) & 255) * k) << 16) | (c & 0xff000000)) >>> 0;
  }
}

// ------------------------------------------------------------------ cloth
export function cloth(g, x0, x1, y0, y1, z, o = {}) {
  const w = x1 - x0, folds = o.folds || Math.max(3, Math.round(w / 0.22)), amp = o.amp ?? 0.06, ph = o.ph ?? 1.7;
  const F = (u, v) => Math.sin(u * folds * TAU + ph + v * 0.8) * 0.7 + Math.sin(u * folds * 1.63 * TAU + ph * 2.1) * 0.3;
  return g.surf(o.nu || folds * 4, o.nv || 6, (u, v) => {
    const k = o.gather ? o.gather(v) : 1, an = o.anchor ?? 0.5;
    return [x0 + w * (an + (u - an) * k), lerp(y0 + (o.hem ? o.hem(u) : 0), y1, v), z + (F(u, v) * amp * (1.25 - 0.5 * v)) / Math.max(0.55, k) + (o.bulge || 0) * Math.sin(v * PI)];
  }, { facing: [0, 0, 1], twoSided: !!o.twoSided, su: w * 1.3, sv: y1 - y0, uv: o.uv, ao: (u, v) => 0.6 + 0.4 * (0.5 + 0.5 * F(u, v)) });
}
export function swag(g, x0, x1, y, drop, z, o = {}) {
  const w = x1 - x0, folds = o.folds || 3, depth = o.depth || 0.1;
  return g.surf(Math.max(8, Math.round(w * 7)), folds * 3, (u, v) => {
    const sag = Math.pow(Math.sin(u * PI), 0.8), bot = y - drop * sag - 0.04, top = y - (o.topSag ?? 0.15) * drop * sag;
    return [lerp(x0, x1, u), lerp(bot, top, v), z + (depth * Math.sin(v * PI * 0.9 + 0.15) + (Math.sin(v * folds * TAU) * 0.5 + 0.5) * 0.03) * (0.25 + 0.75 * sag)];
  }, { facing: [0, 0, 1], su: w, sv: drop, ao: (u, v) => 0.62 + 0.38 * (Math.sin(v * folds * TAU) * 0.5 + 0.5) });
}
export function tassel(g, x, y, z, s = 1) {
  stampAt(g, 'tassel', (q) => { q.m('wool_gold'); q.lathe([[0.035, -0.16], [0.03, -0.1], [0.014, -0.05], [0.022, -0.03], [0.012, -0.01], [0.004, 0]], { seg: 6 }); }, x, y, z, 0, s);
}
export function roundCloth(g, r, h, drop, o = {}) {
  const folds = o.folds || 12, amp = o.amp || 0.025;
  g.surf(folds * 4, 5, (u, v) => {
    const a = u * TAU, f = Math.sin(a * folds) * 0.75 + Math.sin(a * folds * 0.5 + 1.3) * 0.25; let rr, y;
    if (v < 0.8) { const t = 1 - v / 0.8; rr = r + 0.012 + t * 0.05 + f * amp * (0.2 + t); y = h - 0.01 - t * drop; } else { const t = (v - 0.8) / 0.2; rr = (r + 0.012) * (1 - t) + 0.0005; y = h + 0.004; }
    return [Math.cos(a) * rr, y, -Math.sin(a) * rr];
  }, { wrap: true, su: r * TAU, sv: drop + r, ao: (u, v) => (v < 0.8 ? 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(u * TAU * folds)) : 1) });
}
/** Pair of tied curtains with rod and swagged valance, in a wall frame. */
export function drapes(g, hw, top, o = {}) {
  const cw = o.w || 0.7, bot = o.bot ?? 0.02, z = o.z || 0.2, mat = o.mat || 'classes_drape', tie = o.tie ?? 0.36;
  g.m(o.rod || IRON); g.rod([-hw - cw - 0.1, top, z], [hw + cw + 0.1, top, z], 0.025, 0.025, 6);
  for (const s of [-1, 1]) { g.ball(s * (hw + cw + 0.14), top, z, 0.05, 6); g.rod([s * (hw + cw * 0.8), top, 0], [s * (hw + cw * 0.8), top, z], 0.015, 0.015, 4, false); }
  g.m(mat).c(o.tint || ONE);
  for (const s of [-1, 1]) {
    const a = s < 0 ? -hw - cw : hw - cw * 0.35, b = a + cw * 1.35;
    cloth(g, a, b, bot, top, z, { amp: o.amp || 0.075, folds: Math.max(4, Math.round(cw * 8)), ph: s * 2, nv: 12, twoSided: true, anchor: s < 0 ? 0 : 1, gather: o.open === false ? null : (v) => 0.42 + 0.58 * Math.pow(Math.min(1, Math.abs(v - tie) * (v > tie ? 1.7 : 2.8)), 0.8) });
  }
  if (o.valance !== false) {
    const n = Math.max(1, Math.round((hw + cw) * 2 / 1.6)), W = (hw + cw) * 2;
    for (let i = 0; i < n; i++) swag(g, -W / 2 + (W * i) / n, -W / 2 + (W * (i + 1)) / n, top + 0.08, o.drop || 0.5, z + 0.08, { topSag: 0 });
    g.c(1); for (let i = 0; i <= n; i++) tassel(g, -W / 2 + (W * i) / n, top + 0.02, z + 0.16, 1.3);
  }
  g.c(1);
  if (o.open !== false) { g.m('wool_gold').c(0.55); const y = lerp(bot, top, tie), tw = cw * 1.35 * 0.42; for (const s of [-1, 1]) { g.in(s * (hw + cw - tw / 2), y, z, 0, () => g.torus(0, 0, 0, 1, 0.12, 16, 4), [tw / 2 + 0.01, 0.16, 0.15]); tassel(g, s * (hw + cw - tw), y, z + 0.1, 1.2); g.m('wool_gold').c(0.55); } g.c(1); }
}

// ------------------------------------------------------------------ books
export function flatBook(g, w, t, d, col, fine = false) {
  const c = Math.min(0.008, t * 0.14);
  g.m('classes_spine').c(col);
  if (fine) { g.bb(0, c / 2, 0, w, c, d, c * 0.4); g.bb(0, t - c / 2, 0, w, c, d, c * 0.4); g.bb(-w / 2 + c, t / 2, 0, c * 2.4, t, d, c); }
  else { g.bx(-w / 2, 0, -d / 2, w / 2, c, d / 2, 'y'); g.bx(-w / 2, t - c, -d / 2, w / 2, t, d / 2); g.bx(-w / 2, c, -d / 2, -w / 2 + c * 2, t - c, d / 2, 'yYX'); }
  g.m('pages').c(0.85).bx(-w / 2 + c * 2, c, -d / 2 + c, w / 2 - c, t - c, d / 2 - c, 'yYx');
  if (fine || t > 0.05) { g.m(GILT).c(0.7); for (const k of [-0.32, -0.12, 0.12, 0.32]) fxn(g, -w / 2 - 0.003, c, t - c, k * d - 0.005, k * d + 0.005); }
  g.c(1);
}
export function bookStack(g, x, y, z, n = 4, s = 1, R = g.R, pal = SPINES, o = {}) {
  let yy = y; const a0 = R() * TAU;
  for (let i = 0; i < n; i++) {
    const w = (0.19 + R() * 0.09) * s * (1 - (o.taper || 0) * (i / n)), t = (0.035 + R() * 0.04) * s;
    const col = mul(R.pick(pal), 0.8 + R() * 0.4);
    g.in(x + jit(R, 0.025 * s), yy, z + jit(R, 0.025 * s), a0 + jit(R, o.spin ?? 0.5), () => flatBook(g, w, t, w * 1.35, col, o.fine));
    yy += t;
  }
  return yy;
}
function spine(g, x0, x1, y, h, zf, d, sides, top, lo) {
  const t = x1 - x0, bul = Math.min(0.008, t * 0.18), y1 = y + h, xm = (x0 + x1) / 2, k = g.vcount, u = x0 * 3.1;
  if (lo) { g.ao(0.65); g.vertex(x0, y, zf, -0.6, 0, 0.8, u, y); g.vertex(x1, y, zf, 0.6, 0, 0.8, u + t, y); g.ao(0.85); g.vertex(x1, y1, zf, 0.6, 0, 0.8, u + t, y1); g.vertex(x0, y1, zf, -0.6, 0, 0.8, u, y1); g.quadIdx(k, k + 1, k + 2, k + 3); }
  else {
    g.ao(0.7); g.vertex(x0, y, zf - bul, -0.75, 0, 0.66, u, y); g.vertex(xm, y, zf, 0, 0, 1, u + t / 2, y); g.vertex(x1, y, zf - bul, 0.75, 0, 0.66, u + t, y);
    g.ao(0.8); g.vertex(x0, y1, zf - bul, -0.75, 0, 0.66, u, y1); g.vertex(xm, y1, zf, 0, 0, 1, u + t / 2, y1); g.vertex(x1, y1, zf - bul, 0.75, 0, 0.66, u + t, y1);
    g.quadIdx(k, k + 1, k + 4, k + 3); g.quadIdx(k + 1, k + 2, k + 5, k + 4);
  }
  g.ao(0.6);
  if (sides & 1) fxn(g, x0, y, y1, zf - d, zf - bul * 0.5);
  if (sides & 2) fxp(g, x1, y, y1, zf - d, zf - bul * 0.5);
  if (top) fy(g, x0, zf - d, x1, zf - bul * 0.5, y1);
  g.ao(1);
}
export function books3d(g, x0, x1, y, zf, hMax, R, o = {}) {
  if (g.dry) return;
  const pal = o.pal || SPINES, d = o.d || 0.2, list = []; let x = x0 + 0.004, setN = 0, setC, setH, setT;
  while (x < x1 - 0.03) {
    const r = R(), prev = list[list.length - 1];
    if (r < (o.gaps ?? 0.04) && x1 - x > 0.42 && prev) {
      const gw = 0.3 + R() * 0.08; prev.s |= 2;
      if (R() < 0.6) { let yy = y; const n = 2 + ((R() * 4) | 0); for (let k = 0; k < n; k++) { const t = 0.035 + R() * 0.03; g.in(x + gw / 2, yy, zf - 0.12, HP + jit(R, 0.08), () => flatBook(g, 0.18, t, gw - 0.06, R.pick(pal))); yy += t; } }
      else { const h = hMax * 0.8; g.in(x + Math.sin(0.3) * h, y, zf - 0.015, [0, 0, 0.3], () => { g.m('classes_spine').c(R.pick(pal)); g.bx(0, 0, -d, 0.04, h, 0, 'yz'); }); }
      x += gw; list.push(null); continue;
    }
    if (setN <= 0) { if (R() < 0.18) { setN = 3 + ((R() * 4) | 0); setC = R.pick(pal); setH = hMax * (0.72 + R() * 0.26); setT = 0.035 + R() * 0.03; } else setC = null; }
    let t, h, col;
    if (setN > 0) { setN--; t = setT; h = setH; col = setC; } else { t = (0.035 + R() * R() * 0.06) * (o.big || 1) * (o.lo ? 1.3 : 1); h = hMax * (0.68 + R() * 0.32); col = R.pick(pal); }
    if (x + t > x1) t = x1 - x; if (t < 0.015) break;
    const b = { x0: x, x1: x + t - 0.002, h, col: mul(col, 0.7 + R() * 0.45), z: zf - R() * 0.02 - (R() < 0.06 ? 0.04 : 0), s: prev || !list.length ? 0 : 1, g: R() };
    if (prev) { if (h > prev.h + 0.025 || b.z > prev.z + 0.022) b.s |= 1; if (prev.h > h + 0.025 || prev.z > b.z + 0.022) prev.s |= 2; }
    list.push(b); x += t;
  }
  if (o.ends && list.length) { if (list[0]) list[0].s |= 1; if (list[list.length - 1]) list[list.length - 1].s |= 2; }
  g.m('classes_spine');
  for (const b of list) if (b) { g.c(b.col); spine(g, b.x0, b.x1, y, b.h, b.z, d, b.s, o.top, o.lo); }
  if (!o.lo) {
    g.m(GILT).c(0.75, 0.7, 0.6);
    for (const b of list) { if (!b || b.g > 0.55) continue; const t = b.x1 - b.x0, a = b.x0 + t * 0.2, c = b.x1 - t * 0.2, z = b.z + 0.0015; fz(g, a, y + b.h * 0.84, c, y + b.h * 0.84 + 0.008, z); fz(g, a, y + b.h * 0.12, c, y + b.h * 0.12 + 0.008, z); if (b.g < 0.25) fz(g, a, y + b.h * 0.6, c, y + b.h * 0.7, z); }
  }
  g.c(1);
}
/** Stamped run of modelled books. kind: h|l (detail) + d (dark) + t (tops). */
export function bookRun(g, x0, x1, y, zf, h, R, kind = 'h') {
  const W = x1 - x0; if (W < 0.08 || g.dry) return;
  const n = Math.max(1, Math.round(W / 1.1)), w = W / n;
  for (let i = 0; i < n; i++) {
    const t = tmpl(`run${kind}${(R() * 8) | 0}`, (q, r) => books3d(q, 0, 1.1, 0, 0, 0.33, r, { pal: kind.includes('d') ? DSPINES : SPINES, lo: kind[0] === 'l', top: kind.includes('t'), big: kind.includes('d') ? 1.3 : 1 }));
    const k = 0.85 + R() * 0.15; put(g, t, x0 + i * w, y, zf, 0, [w / 1.1, Math.min(1.2, h / 0.33), 1], [k, k, k]);
  }
}
export function booksTex(g, x0, x1, y, zf, h, R, mat = 'classes_books', k0 = 1) {
  const W = x1 - x0, n = Math.max(1, Math.round(W / 0.5)); let x = x0;
  for (let i = 0; i < n; i++) {
    const xe = i === n - 1 ? x1 : x0 + (W * (i + 1 + jit(R, 0.25))) / n, z = zf - R() * 0.03, ch = Math.min(h, 0.42) * (0.86 + R() * 0.14);
    g.m(mat).c(k0 * (0.78 + R() * 0.22)).ao(0.8); g.shelfRow(x, xe, y, ch, z, (R() * 4) | 0, R() * 7);
    g.m('classes_spine').c(0.16, 0.1, 0.06).ao(0.5); if (i) fxn(g, x, y, y + ch * 0.8, z - 0.05, z); if (i < n - 1) fxp(g, xe, y, y + ch * 0.8, z - 0.05, z);
    x = xe;
  }
  g.ao(1).c(1);
}
export function sheet(g, x, y, z, yaw, w = 0.21, d = 0.28, mat = 'paper') {
  g.in(x, y, z, yaw, () => { g.m(mat); g.face([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0.004, -d / 2], [-w / 2, 0.002, -d / 2], [0, 1, 0], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]); });
}
export function scrollG(g, x, y, z, yaw, len = 0.3, r = 0.028) {
  g.in(x, y + r, z, yaw, () => { g.m('parchment').c(0.9); g.rod([-len / 2, 0, 0], [len / 2, 0, 0], r, r, 7); g.m('wool_red').c(1).rod([-0.012, 0, 0], [0.012, 0, 0], r * 1.08, r * 1.08, 7, false); });
}
/** Open book lying on y, reader at +z. */
export function openBook(g, w = 0.44, d = 0.3, col = SPINES[0], lift = 0.04) {
  g.m('classes_spine').c(col); g.bx(-w / 2 - 0.01, 0, -d / 2 - 0.01, w / 2 + 0.01, 0.01, d / 2 + 0.01, 'y');
  for (const s of [-1, 1]) {
    const H = (u) => 0.014 + lift * Math.sin(Math.min(1, u * 1.3) * 2.2);
    g.m('paper').c(1).surf(5, 1, (u, v) => [s * u * w / 2, H(u), d / 2 - v * d], { facing: [0, 1, 0], uv: (u, v) => [(s > 0 ? u : 1 - u) * 0.5, v * 0.5] });
    g.m('pages').c(0.8); g.bx(Math.min(s * 0.02, s * w / 2), 0.01, -d / 2, Math.max(s * 0.02, s * w / 2), 0.012 + lift * 0.75, d / 2, 'yY');
  }
  g.c(1);
}
/** Feather along +Z, centred. */
export function feather(g, L = 0.3, col = [1, 1, 1], tip) {
  const w = L * 0.12, n = g.lod ? 5 : 16;
  const P = (t) => [Math.sin(t * 2.4) * L * 0.07 - L * 0.03, Math.sin(t * PI) * L * 0.09, (t - 0.5) * L];
  g.m('classes_plume');
  const prof = (v) => { const a = Math.min(1, v / 0.3), b = v > 0.7 ? Math.sqrt(Math.max(0, 1 - ((v - 0.7) / 0.3) ** 2)) : 1; return Math.max(0.04, Math.pow(Math.sin(a * HP), 0.8) * b * (1 - 0.15 * v)); };
  for (const s of [-1, 1]) {
    const notch = s > 0 ? 0.55 : 0.38;
    g.surf(g.lod ? 1 : 2, n, (u, v) => {
      const t = 0.16 + v * 0.84, p = P(t);
      let k = prof(v) * (s > 0 ? 1 : 0.62);
      if (!g.lod && (Math.abs(v - notch) < 0.035 || Math.abs(v - notch - 0.22) < 0.035)) k *= 0.55;
      if (!g.lod && v < 0.2) k *= 0.8 + 0.3 * Math.sin(v * 60);
      const sweep = u * w * 0.55 * k * (v > 0.85 ? 0.4 : 1);
      return [p[0] + s * u * w * k, p[1] - u * u * w * 0.3 * k + Math.sin(v * 9) * 0.004 * u, p[2] + sweep * (1 - v * 0.6)];
    }, { twoSided: true, facing: [0, 1, 0], onVertex: (q, u, v) => { const band = 0.78 + 0.22 * Math.sin(v * 34 + u * 2); const c = tip ? mix(col, tip, smoothstep(0.4, 1, v + u * 0.15)) : col; q.c(mul(c, (0.85 + 0.15 * (1 - u)) * band * (0.75 + 0.25 * v))); } });
  }
  g.c(mul(col, 0.7)); g.tube(curve(5, (t) => { const p = P(t * 0.97); p[1] += L * 0.004; return p; }), (t) => L * 0.011 * (1 - t * 0.85), { seg: 3 });
  g.c(1);
}

// ------------------------------------------------------------------ runtime glue
export function cue(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  return {
    p,
    sound(name, volume = 0.6) { try { W.ctx?.events.emit('audio:play', { name, position: p, volume }); } catch (e) { /* optional */ } },
    burst(kind, color, scale = 1, dy = 0) {
      const ctx = W.ctx; if (!ctx) return; const q = [p[0], p[1] + dy, p[2]];
      try {
        if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position: q, color, scale });
        else ctx.particles?.emit({ position: q, count: 36, speed: 1.0 * scale, velocity: [0, 0.8, 0], life: 1.6, size: 0.04, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], alphaEnd: 0, intensity: 2.5, gravity: -0.3, drag: 1.5, shape: 'spark', radius: 0.25 * scale });
      } catch (e) { /* optional */ }
    },
    emit(o) { try { W.ctx?.particles?.emit({ position: p, ...o }); } catch (e) { /* optional */ } },
    say(zh, en, secs = 5) { try { const ctx = W.ctx; if (ctx && !ctx.isCapture) ctx.services.get('gameplay')?.subtitle?.([zh, en], secs); } catch (e) { /* optional */ } },
  };
}
export function spriteOn(W, s, on) { if (!s) return; s.on = on ? 1 : 0; W.R?.writeSprite(s); }
export function spriteI(W, s, i) { if (!s || Math.abs(s.i - i) < 0.01) return; s.i = i; W.R?.writeSprite(s); }
/** Mover for a sprite/light: returns fn(dx,dy,dz) in the current frame's axes. */
export function drifter(R, o) {
  const W = R.W, f = R.fr, c = f.c, s = f.s, F = R.F;
  const ex = F.wd(c, -s), ez = F.wd(s, c);
  return (dx, dy, dz) => {
    if (!o || o.wx === undefined) return;
    o.o ||= [o.wx, o.wy, o.wz];
    o.wx = o.o[0] + ex[0] * dx + ez[0] * dz; o.wy = o.o[1] + dy; o.wz = o.o[2] + ex[1] * dx + ez[1] * dz;
    if (o.k !== undefined) W.R?.moveSprite(o);
  };
}
/** Eased follower stored on obj[key]. */
export function follow(o, key, target, dt, rate = 1.5) { if (o[key] === undefined) o[key] = target; o[key] += clamp(target - o[key], -dt * rate, dt * rate); return ease(o[key]); }

/** Tighten lights into pools. */
export function pooled(def, kr = 0.8, ki = 1.2, vol = 0.15) {
  const build = def.build;
  return { ...def, build(R) {
    const L = R.light;
    R.light = function (x, y, z, o = {}) {
      const i = o.i ?? 12, r = o.r ?? clamp(4 + i * 0.45, 3, 22);
      if (o.keepR || o.mode === 'day' || o.mode === 'night') return L.call(this, x, y, z, { vol, ...o });
      return L.call(this, x, y, z, { vol, ...o, i: i * ki, r: o.dir ? r : Math.max(Math.min(r, 2.8), r * kr) });
    };
    build(R);
  } };
}
export const ceilHere = (R, x, z) => { const p = R.P(x, 0, z); return R.ceilAt(p[0], p[2]) - R.fr.y; };
export function railCol(R, a, b, h = 1.1) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 0.05) return;
  R.solid((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, L, 0.1, h, Math.atan2(-dz, dx), { y: Math.min(a[1], b[1]), walk: false, shadow: false });
}
