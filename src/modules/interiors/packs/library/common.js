// Shared materials, book geometry and joinery for the library pack.
import { Geo, TAU, PI, clamp, lerp, curve, rng, hashString, m4, v3, archPts, archHalf, offset2, opening, shift, scaleProf, defineMat, bez, qbez, smooth } from '../../lib.js';

export { Geo, TAU, PI, clamp, lerp, curve, rng, hashString, m4, v3, archPts, archHalf, offset2, opening, shift, scaleProf, bez, qbez, smooth };

// ------------------------------------------------------------------ materials
defineMat('library_oak', 'wood', [0.066, 0.039, 0.023], { rough: 0.44, wood: true, macro: 0.4 });
defineMat('library_oak2', 'wood', [0.092, 0.055, 0.031], { rough: 0.4, wood: true, macro: 0.35 });
defineMat('library_carve', 'carving', [0.075, 0.045, 0.026], { rough: 0.5, size: 0.6, bump: 0.6 });
defineMat('library_panel', 'panel', [0.06, 0.036, 0.022], { rough: 0.46, macro: 0.3 });
defineMat('library_coffer', 'coffer', [0.08, 0.048, 0.028], { rough: 0.55, macro: 0.3, size: 1.8 });
defineMat('library_floor', 'parquet', [0.1, 0.062, 0.036], { rough: 0.34, macro: 0.7 });
defineMat('library_inlay', 'wood', [0.17, 0.115, 0.065], { rough: 0.36, wood: true, macro: 0.4 });
defineMat('library_marq1', 'wood', [0.085, 0.05, 0.028], { rough: 0.34, wood: true, macro: 0.4 });
defineMat('library_marq2', 'wood', [0.12, 0.072, 0.04], { rough: 0.34, wood: true, macro: 0.4 });
defineMat('library_marq3', 'wood', [0.045, 0.026, 0.017], { rough: 0.34, wood: true, macro: 0.3 });
defineMat('library_gilt', 'metal', [0.7, 0.5, 0.24], { rough: 0.4, metal: 1 });
defineMat('library_brass', 'metal', [0.66, 0.48, 0.25], { rough: 0.32, metal: 1 });
defineMat('library_spine', 'leather', [0.6, 0.56, 0.52], { rough: 0.52, size: 0.5 });
defineMat('library_vault', 'plaster', [0.03, 0.042, 0.085], { rough: 0.85, macro: 0.8 });
defineMat('library_vault2', 'plaster', [0.13, 0.045, 0.03], { rough: 0.85, macro: 0.6 });
defineMat('library_sky', null, [0.015, 0.025, 0.07], { mode: 'stars', emit: 0.8 });
defineMat('library_shade', null, [0.01, 0.09, 0.035], { mode: 'glow', emit: 0.9, grouped: 1, rough: 0.12, spec: 0.9 });
defineMat('library_globe2', 'plaster', [0.6, 0.58, 0.55], { rough: 0.38, size: 1.5, bump: 0.2 });
defineMat('library_bulb', null, [0.6, 0.5, 0.35], { mode: 'glow', emit: 3.2, grouped: 1 });
defineMat('library_lampglass', null, [0.5, 0.42, 0.3], { mode: 'glow', emit: 2.0, grouped: 1, rough: 0.3 });
defineMat('library_books', 'books', [1, 0.97, 0.94], { rough: 0.55 });
defineMat('library_globe', 'chart', [0.95, 0.88, 0.75], { rough: 0.35 });
defineMat('library_celestial', 'chart', [0.16, 0.24, 0.5], { rough: 0.35 });
defineMat('library_baize', 'cloth', [0.035, 0.09, 0.055], { rough: 0.9, sheen: 0.4 });
defineMat('library_runner', 'cloth', [0.2, 0.035, 0.03], { rough: 0.95, sheen: 0.4 });
defineMat('library_runner2', 'damask', [0.2, 0.04, 0.035], { rough: 0.95, sheen: 0.3, size: 1.2, bump: 0.3 });
defineMat('library_stone', 'ashlar', [0.22, 0.185, 0.145], { rough: 0.85, macro: 1 });
// restricted
defineMat('library_black', 'wood', [0.034, 0.03, 0.029], { rough: 0.65, wood: true, macro: 0.5 });
defineMat('library_black2', 'wood', [0.046, 0.04, 0.038], { rough: 0.62, wood: true, macro: 0.5 });
defineMat('library_oldbooks', 'books', [0.36, 0.35, 0.36], { rough: 0.7 });
defineMat('library_iron', 'metal', [0.075, 0.077, 0.082], { rough: 0.6, metal: 0.6 });
defineMat('library_coldglow', null, [0.3, 0.4, 0.45], { mode: 'glow', emit: 2.2 });
defineMat('library_rstone', 'ashlar', [0.075, 0.085, 0.1], { rough: 0.85, macro: 1 });
defineMat('library_rtrim', 'trim', [0.085, 0.092, 0.102], { rough: 0.78, macro: 0.7 });
defineMat('library_wax', null, [0.26, 0.22, 0.16], { rough: 0.55, trans: 0.15 });
defineMat('library_ward', null, [0.05, 0.06, 0.07], { mode: 'swirl', emit: 1.2, rough: 0.2 });
defineMat('library_ember', null, [0.2, 0.1, 0.05], { mode: 'glow', emit: 1.6 });
defineMat('library_runeglow', 'runes', [0.12, 0.13, 0.14], { rough: 0.8, macro: 0.5 });
defineMat('library_hide', 'leather', [0.16, 0.12, 0.1], { rough: 0.6, size: 0.4 });
defineMat('library_flags', 'flags', [0.05, 0.054, 0.06], { rough: 0.7, macro: 1, size: 4 });

export const OAK = 'library_oak', OAK2 = 'library_oak2', GILT = 'library_gilt', BRASS = 'library_brass';
export const AMBER = [1.0, 0.62, 0.32], LAMPC = [1.0, 0.7, 0.42], MOON = [0.45, 0.6, 1.0];

// tints for 'leather' (0.6 base) matching the baked book palette
export const SPINES = [
  [0.3, 0.065, 0.045], [0.2, 0.105, 0.05], [0.075, 0.13, 0.08], [0.07, 0.09, 0.16], [0.38, 0.24, 0.12], [0.12, 0.08, 0.055],
  [0.38, 0.12, 0.055], [0.46, 0.39, 0.28], [0.17, 0.16, 0.085], [0.26, 0.15, 0.07], [0.22, 0.06, 0.05], [0.1, 0.12, 0.09],
  [0.3, 0.19, 0.1], [0.15, 0.085, 0.05], [0.24, 0.13, 0.06], [0.18, 0.1, 0.055], [0.34, 0.2, 0.1], [0.26, 0.08, 0.05],
];
export const DARK_SPINES = [[0.1, 0.07, 0.06], [0.16, 0.05, 0.045], [0.07, 0.09, 0.08], [0.13, 0.1, 0.07], [0.06, 0.06, 0.07], [0.2, 0.16, 0.11], [0.09, 0.08, 0.12], [0.24, 0.2, 0.15], [0.12, 0.11, 0.07]];

// ------------------------------------------------------------------ low level
/** Quad, CCW, explicit normal. */
export function q4(g, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz) {
  const k = g.vcount;
  const vert = Math.abs(ny) < 0.7, alongX = Math.abs(nz) > Math.abs(nx);
  const U = (x, y, z) => (vert ? (alongX ? x : z) : x), V = (x, y, z) => (vert ? y : z);
  g.vertex(ax, ay, az, nx, ny, nz, U(ax, ay, az), V(ax, ay, az));
  g.vertex(bx, by, bz, nx, ny, nz, U(bx, by, bz), V(bx, by, bz));
  g.vertex(cx, cy, cz, nx, ny, nz, U(cx, cy, cz), V(cx, cy, cz));
  g.vertex(dx, dy, dz, nx, ny, nz, U(dx, dy, dz), V(dx, dy, dz));
  g.tri(k, k + 1, k + 2); g.tri(k, k + 2, k + 3);
  return k;
}
export const fz = (g, x0, y0, x1, y1, z) => q4(g, x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, 0, 0, 1);
export const fzn = (g, x0, y0, x1, y1, z) => q4(g, x1, y0, z, x0, y0, z, x0, y1, z, x1, y1, z, 0, 0, -1);
export const fx = (g, x, y0, y1, z0, z1) => q4(g, x, y0, z1, x, y0, z0, x, y1, z0, x, y1, z1, 1, 0, 0);
export const fxn = (g, x, y0, y1, z0, z1) => q4(g, x, y0, z0, x, y0, z1, x, y1, z1, x, y1, z0, -1, 0, 0);
export const fy = (g, x0, z0, x1, z1, y) => q4(g, x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, 0, 1, 0);
export const fyn = (g, x0, z0, x1, z1, y) => q4(g, x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, 0, -1, 0);

/** Box with chamfered front (+z) edges only: cheap moulded member. */
export function fbox(g, x0, y0, z0, x1, y1, z1, b = 0.01, skip = '') {
  b = Math.min(b, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.5);
  const zc = z1 - b, s = 0.7071;
  const horiz = x1 - x0 > y1 - y0;
  const k = g.vcount;
  const uv = (x, y) => (horiz ? [y, x] : [x, y]);
  for (const [x, y] of [[x0 + b, y0 + b], [x1 - b, y0 + b], [x1 - b, y1 - b], [x0 + b, y1 - b]]) { const t = uv(x, y); g.vertex(x, y, z1, 0, 0, 1, t[0], t[1]); }
  g.quadIdx(k, k + 1, k + 2, k + 3);
  const w0 = g._wear; g.wear(Math.min(1, w0 + 0.3));
  q4(g, x0, y0, zc, x1, y0, zc, x1 - b, y0 + b, z1, x0 + b, y0 + b, z1, 0, -s, s);
  q4(g, x0 + b, y1 - b, z1, x1 - b, y1 - b, z1, x1, y1, zc, x0, y1, zc, 0, s, s);
  q4(g, x0, y0, zc, x0 + b, y0 + b, z1, x0 + b, y1 - b, z1, x0, y1, zc, -s, 0, s);
  q4(g, x1 - b, y0 + b, z1, x1, y0, zc, x1, y1, zc, x1 - b, y1 - b, z1, s, 0, s);
  g.wear(w0);
  if (!skip.includes('x')) fxn(g, x0, y0, y1, z0, zc);
  if (!skip.includes('X')) fx(g, x1, y0, y1, z0, zc);
  if (!skip.includes('Y')) fy(g, x0, z0, x1, zc, y1);
  if (!skip.includes('y')) fyn(g, x0, z0, x1, zc, y0);
  if (skip.includes('B')) fzn(g, x0, y0, x1, y1, z0);
}

/** Horizontal member along x with chamfered front edges (8 tris). */
export function rail(g, x0, x1, y0, y1, z0, z1, b = 0.008, skip = '') {
  b = Math.min(b, (y1 - y0) * 0.3);
  const zc = z1 - b, s = 0.7071;
  const strip = (ya, za, yb, zb, ny, nz) => { const k = g.vcount; g.vertex(x0, ya, za, 0, ny, nz, ya + za, x0); g.vertex(x1, ya, za, 0, ny, nz, ya + za, x1); g.vertex(x1, yb, zb, 0, ny, nz, yb + zb, x1); g.vertex(x0, yb, zb, 0, ny, nz, yb + zb, x0); g.quadIdx(k, k + 1, k + 2, k + 3); return k; };
  if (!skip.includes('y')) strip(y0, z0, y0, zc, -1, 0);
  strip(y0, zc, y0 + b, z1, -s, s);
  strip(y0 + b, z1, y1 - b, z1, 0, 1);
  strip(y1 - b, z1, y1, zc, s, s);
  if (!skip.includes('Y')) strip(y1, zc, y1, z0, 1, 0);
}
/** Vertical member with chamfered front edges. */
export function stile(g, x0, x1, y0, y1, z0, z1, b = 0.01, skip = '') {
  b = Math.min(b, (x1 - x0) * 0.3);
  const zc = z1 - b, s = 0.7071;
  const strip = (xa, za, xb, zb, nx, nz) => { const k = g.vcount; g.vertex(xa, y0, za, nx, 0, nz, xa + za, y0); g.vertex(xb, y0, zb, nx, 0, nz, xb + zb, y0); g.vertex(xb, y1, zb, nx, 0, nz, xb + zb, y1); g.vertex(xa, y1, za, nx, 0, nz, xa + za, y1); g.quadIdx(k, k + 1, k + 2, k + 3); };
  if (!skip.includes('x')) strip(x0, z0, x0, zc, -1, 0);
  strip(x0, zc, x0 + b, z1, -s, s);
  strip(x0 + b, z1, x1 - b, z1, 0, 1);
  strip(x1 - b, z1, x1, zc, s, s);
  if (!skip.includes('X')) strip(x1, zc, x1, z0, 1, 0);
}

/** Raised fielded panel on the XY plane. */
export function fieldPanel(g, x0, y0, x1, y1, z, d = 0.02, m = 0.05) {
  m = Math.min(m, (x1 - x0) * 0.3, (y1 - y0) * 0.3);
  const a = x0 + m, b = x1 - m, c = y0 + m, e = y1 - m, zf = z + d, l = Math.hypot(m, d), s = d / l, t = m / l;
  fz(g, a, c, b, e, zf);
  q4(g, x0, y0, z, x1, y0, z, b, c, zf, a, c, zf, 0, -s, t);
  q4(g, a, e, zf, b, e, zf, x1, y1, z, x0, y1, z, 0, s, t);
  q4(g, x0, y0, z, a, c, zf, a, e, zf, x0, y1, z, -s, 0, t);
  q4(g, b, c, zf, x1, y0, z, x1, y1, z, b, e, zf, s, 0, t);
}

/** Framed panelling on XY plane between x0..x1, y0..y1. */
export function panelling(g, x0, x1, y0, y1, z = 0, o = {}) {
  const nx = o.nx || Math.max(1, Math.round((x1 - x0) / (o.pitch || 0.6))), ny = o.ny || Math.max(1, Math.round((y1 - y0) / (o.row || 1.0)));
  const f = o.f || 0.07, d = o.d || 0.025, w = (x1 - x0) / nx, h = (y1 - y0) / ny;
  g.ao(0.8); fz(g, x0, y0, x1, y1, z); g.ao(1);
  for (let i = 0; i <= nx; i++) { const x = x0 + i * w; stile(g, Math.max(x0, x - f / 2), Math.min(x1, x + f / 2), y0, y1, z, z + d, 0.008); }
  for (let j = 0; j <= ny; j++) { const y = y0 + j * h; rail(g, x0, x1, Math.max(y0, y - f / 2), Math.min(y1, y + f / 2), z, z + d - 0.002, 0.008); }
  if (o.field !== false) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) fieldPanel(g, x0 + i * w + f / 2 + 0.03, y0 + j * h + f / 2 + 0.03, x0 + (i + 1) * w - f / 2 - 0.03, y0 + (j + 1) * h - f / 2 - 0.03, z, d * 0.8, 0.05);
}

// ------------------------------------------------------------------ books
/** One standing book, spine toward +z at zf. sides bitmask 1 left 2 right. */
export function spine(g, x0, x1, y, h, zf, d, sides = 0, top = true, aoT = 0.75) {
  const t = x1 - x0, bul = Math.min(0.008, t * 0.18), y1 = y + h, xm = (x0 + x1) / 2;
  const ao0 = g._ao;
  let k = g.vcount;
  const u = x0 * 3.1;
  g.ao(ao0 * 0.7);
  g.vertex(x0, y, zf - bul, -0.75, 0, 0.66, u, y); g.vertex(xm, y, zf, 0, 0, 1, u + t / 2, y); g.vertex(x1, y, zf - bul, 0.75, 0, 0.66, u + t, y);
  g.ao(ao0 * aoT);
  g.vertex(x0, y1, zf - bul, -0.75, 0, 0.66, u, y1); g.vertex(xm, y1, zf, 0, 0, 1, u + t / 2, y1); g.vertex(x1, y1, zf - bul, 0.75, 0, 0.66, u + t, y1);
  g.quadIdx(k, k + 1, k + 4, k + 3); g.quadIdx(k + 1, k + 2, k + 5, k + 4);
  g.ao(ao0 * 0.6);
  if (sides & 1) fxn(g, x0, y, y1, zf - d, zf - bul);
  if (sides & 2) fx(g, x1, y, y1, zf - d, zf - bul);
  if (top) { g.ao(ao0 * 0.55); fy(g, x0, zf - d, x1, zf - bul * 0.5, y1); }
  g.ao(ao0);
}

/** Cheaper flat-spined book. */
export function spineLo(g, x0, x1, y, h, zf, d, sides = 0, top = false) {
  const ao0 = g._ao, k = g.vcount, y1 = y + h;
  g.ao(ao0 * 0.65); g.vertex(x0, y, zf, -0.6, 0, 0.8, x0, y); g.vertex(x1, y, zf, 0.6, 0, 0.8, x1, y);
  g.ao(ao0 * 0.85); g.vertex(x1, y1, zf, 0.6, 0, 0.8, x1, y1); g.vertex(x0, y1, zf, -0.6, 0, 0.8, x0, y1);
  g.quadIdx(k, k + 1, k + 2, k + 3);
  g.ao(ao0 * 0.55);
  if (sides & 1) fxn(g, x0, y, y1, zf - d, zf);
  if (sides & 2) fx(g, x1, y, y1, zf - d, zf);
  if (top) fy(g, x0, zf - d, x1, zf, y1);
  g.ao(ao0);
}

/** Flat-lying cheap book. */
export function flatBook(g, cx, y, cz, w, t, d, col, yaw = 0) {
  const draw = () => {
    g.m('library_spine').c(col);
    g.bx(-w / 2, 0, -d / 2, w / 2, t, d / 2, 'yX');
    g.m('pages').c(0.8); fx(g, w / 2 - 0.004, t * 0.12, t * 0.88, -d / 2 + 0.005, d / 2 - 0.005);
    g.c(1);
  };
  g.in(cx, y, cz, yaw, draw);
}
export function bookPile(g, x, y, z, n, R, pal = SPINES, s = 1) {
  let yy = y;
  for (let i = 0; i < n; i++) {
    const t = (0.035 + R() * 0.035) * s, w = (0.17 + R() * 0.07) * s * (1 - i * 0.03), d = w * 1.35;
    flatBook(g, x + (R() - 0.5) * 0.03, yy, z + (R() - 0.5) * 0.03, w, t, d, R.pick(pal), (R() - 0.5) * 0.7 + (R() < 0.5 ? PI / 2 : 0));
    yy += t;
  }
  return yy;
}

/**
 * Row of individually modelled books. o: {pal, lo, gilt, gaps, big, d}
 */
export function books3d(g, x0, x1, y, zf, hMax, R, o = {}) {
  const pal = o.pal || SPINES, lo = o.lo, d = o.d || 0.2, big = o.big || 1;
  const list = [];
  let x = x0 + 0.004;
  let setCol = null, setH = 0, setN = 0, setT = 0;
  const ao0 = g._ao;
  while (x < x1 - 0.03) {
    const r = R();
    if (r < (o.gaps ?? 0.035) && x1 - x > 0.4 && x > x0 + 0.1 && list[list.length - 1]) {
      // gap with a lying pile or a leaning book
      const gw = 0.3 + R() * 0.1;
      if (list.length) list[list.length - 1].s |= 2;
      if (R() < 0.65) { let yy = y; const n = 2 + ((R() * 4) | 0); for (let k = 0; k < n; k++) { const t = 0.035 + R() * 0.03; flatBook(g, x + gw / 2 + (R() - 0.5) * 0.02, yy, zf - 0.12, 0.18, t, Math.min(0.26, gw - 0.05), R.pick(pal), PI / 2 + (R() - 0.5) * 0.12); yy += t; } }
      else {
        const h = hMax * 0.8, t = 0.04, a = 0.3;
        g.in(x + Math.sin(a) * h + 0.005, y, zf - 0.015, [0, 0, a], () => { g.m('library_spine').c(R.pick(pal)); g.bx(0, 0, -d, t, h, 0, 'yz'); });
      }
      x += gw; list.push(null); continue;
    }
    if (setN <= 0) {
      if (R() < 0.16) { setN = 3 + ((R() * 4) | 0); setCol = R.pick(pal); setH = hMax * (0.72 + R() * 0.26); setT = (0.035 + R() * 0.03) * big; }
      else setCol = null;
    }
    let t, h, col;
    if (setN > 0) { setN--; t = setT; h = setH; col = setCol; }
    else { t = (0.03 + R() * R() * 0.06 + 0.01) * big * (lo ? 1.3 : 1); h = hMax * (0.66 + R() * 0.34); col = R.pick(pal); }
    if (x + t > x1) t = x1 - x;
    if (t < 0.015) break;
    const prev = list[list.length - 1];
    const b = { x0: x, x1: x + t - 0.002, h, col, z: zf - R() * 0.02 - (R() < 0.06 ? 0.04 : 0) + (R() < 0.03 ? 0.025 : 0), s: prev ? 0 : (list.length ? 1 : 0), k: 0.7 + R() * 0.4, g: R() };
    if (prev) { const th = lo ? 0.04 : 0.02; if (h > prev.h + th || b.z > prev.z + 0.022) b.s |= 1; if (prev.h > h + th || prev.z > b.z + 0.022) prev.s |= 2; }
    list.push(b); x += t;
  }
  g.m('library_spine');
  for (const b of list) {
    if (!b) continue;
    g.color(b.col[0] * b.k, b.col[1] * b.k, b.col[2] * b.k);
    if (lo) spineLo(g, b.x0, b.x1, y, b.h, b.z, d, b.s, o.top);
    else spine(g, b.x0, b.x1, y, b.h, b.z, d, b.s, o.top !== false);
  }
  if (!lo && o.gilt !== false) {
    g.m(GILT); g.color(0.75, 0.7, 0.6);
    for (const b of list) {
      if (!b || b.g > 0.5) continue;
      const t = b.x1 - b.x0, a = b.x0 + t * 0.22, c = b.x1 - t * 0.22, z = b.z + 0.0015;
      fz(g, a, y + b.h * 0.84, c, y + b.h * 0.84 + 0.008, z);
      fz(g, a, y + b.h * 0.12, c, y + b.h * 0.12 + 0.008, z);
      if (b.g < 0.25) fz(g, a, y + b.h * 0.62, c, y + b.h * 0.7, z);
    }
  }
  g.ao(ao0); g.c(1);
}

/** Textured book row broken into relief chunks. */
export function booksTex(g, x0, x1, y, zf, h, R, o = {}) {
  const mat = o.mat || 'library_books', ao0 = g._ao, W = x1 - x0;
  const n = o.flat ? 1 : Math.max(1, Math.round(W / (0.35 + R() * 0.3)));
  let x = x0;
  const hh = Math.min(h, 0.42);
  for (let i = 0; i < n; i++) {
    const xe = i === n - 1 ? x1 : x0 + (W * (i + 1 + (R() - 0.5) * 0.5)) / n;
    const z = o.flat ? zf : zf - R() * 0.035, ch = o.flat ? hh : hh * (0.86 + R() * 0.14);
    const k = 0.78 + R() * 0.22;
    g.m(mat).color(k, k, k);
    const row = (R() * 4) | 0, off = R() * 7, v0 = row * 0.4;
    const b = g.vcount;
    g.ao(ao0 * 0.75); g.vertex(x, y, z, 0, 0, 1, off, v0); g.vertex(xe, y, z, 0, 0, 1, off + xe - x, v0);
    g.ao(ao0 * 0.8); g.vertex(xe, y + ch, z, 0, 0, 1, off + xe - x, v0 + 0.4); g.vertex(x, y + ch, z, 0, 0, 1, off, v0 + 0.4);
    g.quadIdx(b, b + 1, b + 2, b + 3);
    if (!o.flat) {
      g.m('library_spine').color(0.16, 0.1, 0.06); g.ao(ao0 * 0.5);
      if (i > 0) fxn(g, x, y, y + ch * 0.8, z - 0.05, z);
      if (i < n - 1) fx(g, xe, y, y + ch * 0.8, z - 0.05, z);
    }
    if (o.top) { g.m('pages').color(0.4, 0.36, 0.3); g.ao(ao0 * 0.5); fy(g, x, z - 0.2, xe, z, y + ch * 0.7); }
    x = xe;
  }
  g.ao(ao0); g.c(1);
}

// ------------------------------------------------------------------ cached templates
const cache = new Map();
export function tmpl(key, fn) {
  let t = cache.get(key);
  if (!t) { t = new Geo(2048, { rng: rng(hashString(key)) }); fn(t, t.R); cache.set(key, t); }
  return t;
}
export function put(g, t, x, y, z, yaw = 0, s = 1, tint) {
  g.push(m4.compose([x, y, z], yaw, s)); g.stamp(t, tint || [1, 1, 1]); g.pop();
}

/** Prebuilt 1 m runs of modelled books, stretched to fit. */
const RUNS = 10;
function runT(i, kind) {
  return tmpl(`run:${kind}:${i}`, (g, R) => {
    const dark = kind[0] === 'd', lo = kind.includes('l'), top = kind.includes('t');
    books3d(g, 0, 1.2, 0, 0, dark ? 0.36 : 0.33, R, { pal: dark ? DARK_SPINES : SPINES, lo, top, big: dark ? 1.5 : 1, gaps: dark ? 0.05 : 0.03, d: dark ? 0.24 : 0.2 });
  });
}
export function bookRun(g, x0, x1, y, zf, h, R, kind = 'ht') {
  const W = x1 - x0; if (W < 0.08) return;
  const n = Math.max(1, Math.round(W / 1.2)), w = W / n, base = kind[0] === 'd' ? 0.36 : 0.33;
  for (let i = 0; i < n; i++) {
    const t = runT((R() * RUNS) | 0, kind);
    const k = 0.85 + R() * 0.15;
    g.push(m4.compose([x0 + i * w, y, zf], 0, [w / 1.2, Math.min(1.15, h / base), 1]));
    g.stamp(t, [k, k, k]); g.pop();
  }
}

// ------------------------------------------------------------------ ornaments
/** Turned finial / urn. */
export function finial(g, x, y, z, s = 1, mat = OAK) {
  const t = tmpl('finial:' + mat, (q) => {
    q.m(mat);
    q.blk(0, 0, 0, 0.16, 0.06, 0.16, 0.01, { skip: 'y' });
    q.lathe([[0.06, 0.06], [0.07, 0.08], [0.035, 0.12], [0.04, 0.15], [0.085, 0.22], [0.09, 0.27], [0.06, 0.33], [0.035, 0.36], [0.05, 0.38], [0.02, 0.42], [0.025, 0.46], [0, 0.56]], { seg: 8 });
  });
  put(g, t, x, y, z, 0, s);
}
/** Gothic pinnacle. */
export function pinnacle(g, x, y, z, s = 1, mat = OAK) {
  const t = tmpl('pinn:' + mat, (q) => {
    q.m(mat);
    q.bx(-0.07, 0, -0.07, 0.07, 0.3, 0.07, 'y');
    q.bb(0, 0.31, 0, 0.17, 0.04, 0.17, 0.01);
    q.lathe([[0.1, 0.33], [0.07, 0.45], [0.012, 0.85], [0, 0.86]], { seg: 4, phase: PI / 4, flat: true });
    for (let i = 0; i < 4; i++) for (const [h, r] of [[0.5, 0.065], [0.66, 0.04]]) { const a = PI / 4 + (i * PI) / 2; q.in(Math.cos(a) * r, h, Math.sin(a) * r, -a, () => q.bx(-0.015, -0.015, -0.015, 0.025, 0.015, 0.015)); }
    q.lathe([[0, 0.8], [0.035, 0.84], [0, 0.95]], { seg: 6 });
  });
  put(g, t, x, y, z, 0, s);
}
/** Rosette facing +z. */
export function rosette(g, x, y, z, r = 0.06, mat = GILT) {
  const t = tmpl('ros:' + mat, (q) => {
    q.m(mat);
    q.in(0, 0, 0, [PI / 2, 0, 0], () => q.lathe([[1, 0], [0.95, 0.15], [0.6, 0.25], [0.4, 0.3], [0.3, 0.5], [0, 0.55]], { seg: 12, rmod: (u, v) => (v < 0.5 ? 1 - 0.18 * (Math.round(u * 12) % 2) : 1) }));
  });
  put(g, t, x, y, z, 0, r);
}
/** Scroll bracket in the YZ plane: attached at z=0, projecting to +z by d, hanging down h from y=0. */
export function bracket(g, x, y, z, d, h, w = 0.08, mat = OAK, yaw = 0) {
  const t = tmpl('brk:' + mat, (q) => {
    q.m(mat);
    const pts = [[0, 0], [1, 0], [1, -0.1]];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI / 2; pts.push([0.92 - 0.78 * Math.sin(a) + 0.0, -0.14 - 0.74 * (1 - Math.cos(a))]); }
    pts.push([0.16, -0.92], [0.1, -1], [0, -1]);
    q.in(0, 0, 0, -PI / 2, () => q.prism(pts, -0.5, 0.5));
  });
  g.push(m4.compose([x, y, z], yaw, [w, h, d])); g.stamp(t, [1, 1, 1]); g.pop();
}
/** Engaged turned column (half or full). */
export function colonette(g, x, y, z, r, h, mat = OAK, half = false) {
  const key = `col:${mat}:${r.toFixed(3)}:${h.toFixed(2)}:${half}`;
  const t = tmpl(key, (q) => {
    q.m(mat);
    const o = half ? { seg: 6, arc: PI, phase: PI } : { seg: 10 };
    const c = Math.min(0.3, h * 0.12);
    q.lathe([[r * 1.45, 0], [r * 1.45, c * 0.3], [r * 1.2, c * 0.45], [r * 1.3, c * 0.65], [r, c], [r * 1.05, h * 0.4], [r * 0.88, h - c], [r * 1.1, h - c * 0.9], [r * 0.95, h - c * 0.75], [r * 1.15, h - c * 0.4], [r * 1.5, h - c * 0.15], [r * 1.5, h], ...(half ? [] : [[0, h]])], o);
  });
  put(g, t, x, y, z);
}

/** Flat bar following a 2D polyline in XY. */
export function bar2(g, pts, w, d, z = 0, closed = false) {
  const hw = w / 2, hd = d / 2;
  const P = (closed ? [...pts, pts[0]] : pts).map((p) => [p[0], p[1], z]);
  g.sweep(P, [[-hd, -hw], [hd, -hw], [hd, hw], [-hd, hw]], { closed: true, side: [0, 0, 1], loop: closed, crease: 30 });
}
export const circle2 = (cx, cy, r, n = 16, a0 = 0, a1 = TAU) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export function ring2(g, cx, cy, r, w, d, z = 0, n = 16) { bar2(g, circle2(cx, cy, r, n).slice(0, -1), w, d, z, true); }
/** Quatrefoil outline. */
export function foil(cx, cy, r, k = 4, n = 32, depth = 0.28, rot = 0) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, l = Math.abs(Math.cos(((a - rot) * k) / 2)); const rr = r * (1 - depth + depth * Math.sqrt(l)); out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  return out;
}
export function disc2(g, cx, cy, r, z, n = 16, dir = 1) { g.fill(circle2(cx, cy, r, n).slice(0, -1), z, dir); }

/** Gothic arch head spandrel filling the corners above an arch inside [x0,x1]. */
export function archHead(g, x0, x1, yTop, rise, z, d = 0.03, shape = 'tudor') {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  const pts = shift(archPts(shape, w, rise, 5, { rise, sill: false }), cx, yTop - rise);
  g.wallHole(x0, x1, yTop - rise, yTop + 0.001, pts, z + d, { depth: d });
  return pts;
}

// ------------------------------------------------------------------ shelving
/**
 * Book press with back at z=0, front at z=d, spanning x0..x1, from y0 up h.
 * o: {d, mat, mat2, bay, shelf, base, near (rows below this abs-relative height get 3d books), kind, dark, crown, arch, ledge, pil, eye}
 */
export function press(g, x0, x1, y0, h, R, o = {}) {
  const d = o.d || 0.42, mat = o.mat || OAK, mat2 = o.mat2 || OAK2, W = x1 - x0;
  if (W < 0.3) return { nb: 0, xs: [] };
  const nb = o.nb || Math.max(1, Math.round(W / (o.bay || 1.25))), bw = W / nb;
  const base = o.base ?? 0.22, pw = o.pw || 0.1;
  const headH = o.arch ? Math.min(0.32, bw * 0.28) : 0;
  const inner = h - base - 0.04;
  const ns = o.ns || Math.max(1, Math.round(inner / (o.shelf || 0.42))), sh = inner / ns;
  const dark = !!o.dark, texMat = o.tex || (dark ? 'library_oldbooks' : 'library_books');
  const eye = o.eye ?? 1.6; // viewer eye height relative to y0
  const near = o.near ?? 2.6;
  g.m(mat).c(0.55).ao(0.45); fz(g, x0, y0, x1, y0 + h, 0.015); g.c(1).ao(1);
  // plinth
  if (base > 0.02) {
    g.m(mat); rail(g, x0, x1, y0, y0 + base, 0, d + 0.03, 0.015, 'y');
    if (o.ends !== false) { fxn(g, x0, y0, y0 + base, 0, d + 0.03); fx(g, x1, y0, y0 + base, 0, d + 0.03); }
  }
  // uprights
  const xs = [];
  for (let i = 0; i <= nb; i++) {
    const x = x0 + i * bw; xs.push(x);
    const a = i === 0 ? x : i === nb ? x - pw : x - pw / 2, b = a + pw;
    g.m(mat); g.jit(0.08);
    stile(g, a, b, y0 + base, y0 + h, 0, d + 0.02, 0.012);
    if (o.pil !== false && h > 1.5) {
      const cx = (a + b) / 2;
      g.m(mat2).c(1);
      if (o.pil === 'col') colonette(g, cx, y0 + base, d + 0.02, pw * 0.36, h - base - 0.05, mat2, true);
      else { stile(g, cx - pw * 0.22, cx + pw * 0.22, y0 + base + 0.25, y0 + h - 0.3, d + 0.02, d + 0.045, 0.012, ''); fbox(g, a - 0.01, y0 + h - 0.22, d, b + 0.01, y0 + h - 0.08, d + 0.06, 0.015); fbox(g, a - 0.01, y0 + base, d, b + 0.01, y0 + base + 0.16, d + 0.055, 0.012, 'y'); }
    }
  }
  g.c(1);
  // shelves (continuous through the run)
  const top = y0 + h;
  for (let j = 1; j <= ns; j++) {
    const y = y0 + base + j * sh;
    g.m(mat); g.ao(0.9);
    rail(g, x0 + pw * 0.5, x1 - pw * 0.5, y - 0.035, y, 0.02, d - 0.005, 0.008, j === ns ? 'Y' : '');
  }
  g.ao(1);
  // contents
  for (let i = 0; i < nb; i++) {
    const a = x0 + i * bw + (i === 0 ? pw : pw / 2), b = x0 + (i + 1) * bw - (i === nb - 1 ? pw : pw / 2);
    for (let j = 0; j < ns; j++) {
      const y = y0 + base + j * sh, rel = y - y0, ch = sh - 0.05;
      if (o.skip && o.skip(i, j, a, b, y)) continue;
      const zf = d - 0.05;
      const last = j === ns - 1;
      if (o.fill) { if (o.fill(g, a, b, y, ch, zf, i, j)) continue; }
      if (rel < near && !(last && headH)) {
        const kind = (dark ? 'd' : 'h') + (o.lo ? 'l' : '') + (rel < eye - 0.1 ? 't' : '');
        bookRun(g, a, b, y, zf, ch, R, kind);
      } else if (rel < (o.mid ?? near + 1.3) && !(last && headH)) bookRun(g, a, b, y, zf, ch, R, (dark ? 'd' : 'h') + 'l');
      else booksTex(g, a, b, y, zf - 0.02, ch, R, { mat: texMat, top: rel < eye - 0.2, flat: o.flat });
    }
    if (headH) {
      g.m(mat2);
      const pts = archHead(g, a, b, top - 0.035, headH, d - 0.03, 0.035, o.arch === true ? 'tudor' : o.arch);
      if (o.archTrim !== false) { g.m(mat); bar2(g, pts, 0.03, 0.05, d - 0.005); }
    }
  }
  // crown
  if (o.crown !== false) crown(g, x0, x1, top, d, o);
  return { nb, bw, xs, sh, ns, base };
}

export function crown(g, x0, x1, y, d, o = {}) {
  const mat = o.mat || OAK, mat2 = o.mat2 || OAK2, ch = o.ch || 0.24, ov = o.ov ?? 0.06;
  g.m(mat);
  g.bx(x0 - ov * 0.3, y, 0, x1 + ov * 0.3, y + ch, d + 0.03, 'yz');
  // frieze
  if (o.frieze !== false) { g.m(o.dark ? 'library_black2' : 'library_carve'); const fh = ch * 0.45; g.face([x0, y + 0.03, d + 0.034], [x1, y + 0.03, d + 0.034], [x1, y + 0.03 + fh, d + 0.034], [x0, y + 0.03 + fh, d + 0.034], [0, 0, 1], [[x0, 0], [x1, 0], [x1, 0.3], [x0, 0.3]].map(([u, v]) => [u * (0.3 / fh), v])); }
  g.m(mat2);
  g.mould(x0 - ov, x1 + ov, y + ch * 0.55, 'cornice', 0.12, ch * 0.5, d + 0.02);
  g.mould(x0 - ov * 0.5, x1 + ov * 0.5, y - 0.01, 'ovolo', 0.05, 0.05, d + 0.02);
  fy(g, x0 - ov, 0, x1 + ov, d + 0.14, y + ch * 1.05);
}

/**
 * Double-sided free-standing stack centred on origin, running along local x from -L/2 to L/2.
 * Ends at ±x. o.ends: 'both'|'pos'|'none'
 */
export function stack(g, L, h, R, o = {}) {
  const d = o.d || 0.4, T = d * 2, mat = o.mat || OAK, mat2 = o.mat2 || OAK2, e = 0.1;
  const po = { ...o, d, crown: false, ends: false };
  g.in(0, 0, 0, 0, () => press(g, -L / 2 + e, L / 2 - e, 0, h, R, po));
  g.in(0, 0, 0, PI, () => press(g, -L / 2 + e, L / 2 - e, 0, h, R, po));
  g.m(mat); g.bx(-L / 2 + e, 0, -0.015, L / 2 - e, h, 0.015, 'yxX');
  fy(g, -L / 2, -d, L / 2, d, h);
  for (const s of [-1, 1]) {
    const fancy = o.ends === 'both' || (o.ends !== 'none' && s > 0) || o.ends === undefined;
    g.in(s * (L / 2 - e), 0, 0, (s * PI) / 2, () => stackEnd(g, T, h, e, { ...o, mat, mat2, fancy: o.ends === 'pos' ? s > 0 : fancy }));
  }
  if (o.crown !== false) {
    const ch = 0.22;
    g.m(mat); g.bx(-L / 2, h, -d - 0.03, L / 2, h + ch, d + 0.03, 'y');
    for (const [yaw, len, off] of [[0, L, d], [PI, L, d], [PI / 2, T, L / 2], [-PI / 2, T, L / 2]]) {
      if (o.ends === 'pos' && yaw === -PI / 2) continue;
      g.in(0, 0, 0, yaw, () => { g.m(mat2); g.mould(-len / 2 - 0.1, len / 2 + 0.1, h + ch * 0.4, 'cornice', 0.13, ch * 0.65, off + 0.02); if (!o.dark) { g.m('library_carve'); g.face([-len / 2, h + 0.01, off + 0.034], [len / 2, h + 0.01, off + 0.034], [len / 2, h + 0.1, off + 0.034], [-len / 2, h + 0.1, off + 0.034], [0, 0, 1], [[0, 0], [len * 3.3, 0], [len * 3.3, 0.3], [0, 0.3]]); } });
    }
    g.m(mat2); fy(g, -L / 2 - 0.12, -d - 0.14, L / 2 + 0.12, d + 0.14, h + ch * 1.05);
  }
}

export function stackEnd(g, T, h, e, o) {
  const hw = T / 2 + 0.03, mat = o.mat, mat2 = o.mat2;
  g.m(mat); g.bx(-hw, 0, 0, hw, h, e, 'yz');
  g.m(mat2); fbox(g, -hw - 0.03, 0, 0, hw + 0.03, 0.26, e + 0.04, 0.02, 'y');
  if (!o.fancy) return;
  for (const s of [-1, 1]) { stile(g, s * (hw - 0.06) - 0.06, s * (hw - 0.06) + 0.06, 0.26, h, e, e + 0.035, 0.015); }
  const iw = hw - 0.14;
  if (o.dark) {
    g.m(mat2); fieldPanel(g, -iw, 0.4, iw, h * 0.45, e, 0.025, 0.06); fieldPanel(g, -iw, h * 0.5, iw, h - 0.2, e, 0.025, 0.06);
    g.m('library_iron'); for (const y of [0.6, h * 0.475, h - 0.4]) strap(g, -hw, y, hw, y + 0.07, e + 0.05, 0.05);
    return;
  }
  // lower fielded panel, tall gothic blind tracery above
  g.m(mat2);
  fieldPanel(g, -iw, 0.38, iw, 1.05, e, 0.025, 0.06);
  rail(g, -hw, hw, 1.12, 1.2, e, e + 0.05, 0.015);
  const y0 = 1.35, y1 = h - 0.25, w = iw * 2;
  if (y1 - y0 > 1) {
    const pts = shift(opening('gothic', w, y1 - y0, 6), 0, y0);
    g.m('library_carve').c(0.7).ao(0.7); g.fill(pts, e + 0.004); g.ao(1).c(1);
    g.m(mat2); g.band(pts, offset2(pts, 0.05), e, e + 0.04, { back: false });
    // two lancets + roundel
    const lw = w / 2 - 0.03, spring = pts[1][1];
    for (const s of [-1, 1]) { const sub = shift(archPts('lancet', lw - 0.02, spring - y0 + lw * 0.7, 4), s * (lw / 2 + 0.01), y0); g.m(OAK).c(0.8); g.fill(sub, e + 0.012); g.c(1).m(mat2); bar2(g, sub, 0.035, 0.035, e + 0.02); }
    const rr = Math.min(w * 0.17, (y1 - spring) * 0.26), ry = Math.min(spring + lw * 0.7 + rr * 0.7, y1 - rr - 0.12);
    if (rr > 0.05) { g.m(mat2); ring2(g, 0, ry, rr, 0.03, 0.035, e + 0.02, 14); rosette(g, 0, ry, e + 0.01, rr * 0.7); }
    // brass subject plate
    const py = Math.min(1.62, y0 + 0.3);
    g.m(BRASS); fbox(g, -0.17, py - 0.09, e + 0.01, 0.17, py + 0.09, e + 0.05, 0.01);
    g.m('ebony'); fz(g, -0.145, py - 0.065, 0.145, py + 0.065, e + 0.052);
    g.m(GILT); for (let i = 0; i < 3; i++) { const ww = [0.1, 0.12, 0.07][i]; fz(g, -ww, py + 0.03 - i * 0.035, ww, py + 0.042 - i * 0.035, e + 0.054); }
  }
}
export function strap(g, x0, y0, x1, y1, z, t = 0.015) { fbox(g, x0, y0, z - t, x1, y1, z, 0.005); }

// ------------------------------------------------------------------ chains & ironwork
/** Cheap chain along a polyline. */
export function chainPath(g, pts, link = 0.07, lo = false) {
  let acc = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const l = v3.dist(pts[i - 1], pts[i]); seg.push(l); acc += l; }
  if (lo) { g.tube(pts, link * 0.16, { seg: 4 }); return; }
  const n = Math.max(2, Math.round(acc / (link * 0.78)));
  const t = tmpl('link', (q) => {
    // elongated link in XY plane, length 1 along y
    const P = []; const N = 8;
    for (let i = 0; i <= N; i++) { const a = (i / N) * TAU; const c = Math.cos(a), s = Math.sin(a); P.push([c * 0.26, s * 0.26 + (s > 0 ? 0.2 : -0.2), 0]); }
    q.m('library_iron'); q.tube(P, 0.085, { seg: 3 });
  });
  let si = 0, s0 = 0;
  const at = (s) => { while (si < seg.length - 1 && s > s0 + seg[si]) { s0 += seg[si]; si++; } const u = clamp((s - s0) / (seg[si] || 1), 0, 1); return v3.lerp(pts[si], pts[si + 1], u); };
  for (let i = 0; i < n; i++) {
    const p = at(((i + 0.5) / n) * acc), a = pts[si], b = pts[si + 1];
    const dir = v3.norm(v3.sub(b, a));
    let side = v3.cross(dir, Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]); side = v3.norm(side);
    let up = v3.cross(side, dir);
    if (i % 2) [side, up] = [up, v3.scale(side, -1)];
    const k = link;
    g.push(new Float32Array([side[0] * k, side[1] * k, side[2] * k, 0, dir[0] * k, dir[1] * k, dir[2] * k, 0, up[0] * k, up[1] * k, up[2] * k, 0, p[0], p[1], p[2], 1]));
    g.stamp(t, [1, 1, 1]); g.pop();
  }
}
export const sagPts = (a, b, drop, n = 10) => curve(n, (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)]);
export function chain(g, a, b, drop = 0, link = 0.07, lo = false) { chainPath(g, drop ? sagPts(a, b, drop, 8) : [a, b], link, lo); }

export function padlock(g, x, y, z, s = 1) {
  const t = tmpl('padlock', (q) => {
    q.m('library_iron'); q.prism([[-0.05, 0], [0.05, 0], [0.055, -0.06], [0, -0.11], [-0.055, -0.06]], -0.018, 0.018, { bevel: 0.006 });
    q.tube(curve(8, (u) => [Math.cos(u * PI) * 0.032, Math.sin(u * PI) * 0.05, 0]), 0.009, { seg: 5 });
    q.m('bronze'); fz(q, -0.012, -0.07, 0.012, -0.035, 0.019);
  });
  put(g, t, x, y, z, 0, s);
}

/** Square iron bar between points (8 tris). */
export function ibar(g, a, b, w = 0.02) {
  const d = v3.sub(b, a);
  if (Math.abs(d[0]) < 1e-6 && Math.abs(d[2]) < 1e-6) { const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); g.bx(a[0] - w / 2, y0, a[2] - w / 2, a[0] + w / 2, y1, a[2] + w / 2, 'yY'); return; }
  if (Math.abs(d[1]) < 1e-6 && Math.abs(d[2]) < 1e-6) { g.bx(Math.min(a[0], b[0]), a[1] - w / 2, a[2] - w / 2, Math.max(a[0], b[0]), a[1] + w / 2, a[2] + w / 2, 'xX'); return; }
  g.along(a, b, (l) => g.bx(-w / 2, 0, -w / 2, w / 2, l, w / 2, 'yY'));
}

// ------------------------------------------------------------------ misc helpers
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Extruded star / polygon helpers. */
export function starPts(cx, cy, r0, r1, n = 8, rot = 0) { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, r = i % 2 ? r0 : r1; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; }

/** Annulus on the floor. */
export function annulus(g, cx, cz, r0, r1, y, n = 48, a0 = 0, a1 = TAU) {
  for (let i = 0; i < n; i++) {
    const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n);
    const P = (r, t) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
    g.face(P(r0, a), P(r1, a), P(r1, b), P(r0, b), [0, 1, 0]);
  }
}

/** Moulding around a rectangle footprint, projecting outward. */
export function mouldRect(g, x0, z0, x1, z1, y, prof, d, h) {
  // travelling +x => side +z. So go around: (x0,z1)->(x1,z1)->(x1,z0)->(x0,z0)
  g.mouldPath([[x0, z1], [x1, z1], [x1, z0], [x0, z0], [x0, z1]], y, prof, d, h, { loop: true });
}

/** Reshape every light recorded for the room: fn(l) may edit l.i, l.r, l.c, l.vol. */
export function shapeLights(R, fn) { for (const l of R.rec.lights) fn(l); }
export function sfx(R, name, x, y, z, v = 0.5) { try { R.sound(name, x, y, z, v); } catch { /* optional */ } }
