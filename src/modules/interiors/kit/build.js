// Parametric built-in furniture drawn straight into a Geo. All in the current frame, front facing +Z.
import { TAU, clamp, lerp, curve, archPts } from '../core/geo.js';
import { opening, shift } from '../fabric/arch.js';
import { BOOK_COLS } from './props.js';

/** Turned leg. */
export function leg(g, x, z, h, r = 0.04, y = 0) {
  return g.lathe(g.lod ? [[r, 0], [r, h]] : [[r * 0.8, 0], [r, h * 0.06], [r * 0.75, h * 0.12], [r * 1.3, h * 0.35], [r * 0.75, h * 0.65], [r * 1.05, h * 0.72], [r * 0.8, h * 0.78], [r, h * 0.85], [r, h]], { x, y, z, seg: 8 });
}

/** Table centred at (x,z). o: {mat, trestle, cloth:[r,g,b], y} */
export function table(g, x, z, w, d, h = 0.78, o = {}) {
  const y = o.y || 0; g.m(o.mat || 'oak');
  g.bb(x, y + h - 0.03, z, w, 0.06, d, 0.015);
  if (o.trestle) {
    const n = Math.max(2, Math.round(w / 2.2) + 1);
    for (let i = 0; i < n; i++) { const tx = x - w / 2 + 0.4 + ((w - 0.8) * i) / (n - 1); g.bb(tx, y + h / 2, z, 0.1, h - 0.1, 0.16, 0.015); g.bb(tx, y + 0.05, z, 0.12, 0.1, d * 0.85, 0.015); g.bb(tx, y + h - 0.1, z, 0.1, 0.08, d * 0.9, 0.01); }
    g.bb(x, y + 0.3, z, w - 0.5, 0.1, 0.06, 0.01);
  } else {
    g.bx(x - w / 2 + 0.08, y + h - 0.16, z - d / 2 + 0.08, x + w / 2 - 0.08, y + h - 0.06, z + d / 2 - 0.08, 'Y');
    for (const i of [-1, 1]) for (const j of [-1, 1]) leg(g, x + i * (w / 2 - 0.12), z + j * (d / 2 - 0.12), h - 0.06, 0.04, y);
  }
  if (o.cloth) { g.m(o.clothMat || 'cloth').c(o.cloth); const dr = o.drop ?? 0.25; g.soft(x, y + h - dr / 2 + 0.01, z, w + 0.04, dr, d + 0.04, 0.02, 0, 1); g.c(1); }
}

/**
 * Built-in shelving with its back at z=0 spanning x0..x1. o: {d, mat, fill:'books'|'books_dark'|'jars'|null, shelf, bay, y0, crown, onShelf(g,xa,xb,y,h,z)}
 */
export function shelving(g, x0, x1, h, o = {}) {
  const d = o.d || 0.4, mat = o.mat || 'oak_dark', y0 = o.y0 || 0, fill = o.fill === undefined ? 'books' : o.fill;
  const W = x1 - x0, nb = Math.max(1, Math.round(W / (o.bay || 1.3))), bw = W / nb;
  const base = o.base ?? 0.15, ns = Math.max(1, Math.round((h - base) / (o.shelf || 0.42))), sh = (h - base) / ns;
  g.m(mat);
  g.ao(0.6); g.vrect(x0, y0, x1, y0 + h, 0.02); g.ao(1);
  g.bmm(x0, y0, 0, x1, y0 + base, d + 0.02, 0.015, { skip: 'y' });
  for (let i = 0; i <= nb; i++) { const x = x0 + i * bw; g.bmm(x - 0.04, y0, 0, x + 0.04, y0 + h, d, 0.01); if (o.pilaster && !g.lod) g.lathe([[0.04, 0], [0.03, 0.1], [0.03, h - 0.3], [0.05, h - 0.2]], { x, y: y0 + 0.1, z: d, seg: 6, arc: Math.PI, phase: Math.PI }); }
  for (let j = 1; j <= ns; j++) { const y = y0 + base + j * sh; g.bx(x0, y - 0.03, 0.02, x1, y, d - 0.01, 'z'); }
  if (o.crown !== false) { g.mould(x0 - 0.05, x1 + 0.05, y0 + h, 'cornice', 0.1, 0.16, d - 0.02); g.bx(x0 - 0.05, y0 + h, 0, x1 + 0.05, y0 + h + 0.16, d, 'y'); }
  for (let i = 0; i < nb; i++) for (let j = 0; j < ns; j++) {
    const xa = x0 + i * bw + 0.04, xb = xa + bw - 0.08, y = y0 + base + j * sh;
    if (o.onShelf) { o.onShelf(g, xa, xb, y, sh - 0.03, d * 0.55); continue; }
    if (!fill) continue;
    const hh = Math.min(sh - 0.04, 0.42);
    g.m(fill).ao(0.85).jit(0.2);
    const r = g.R();
    if (r < 0.15 && fill.startsWith('books')) { const cut = lerp(xa + 0.3, xb - 0.4, g.R()); g.shelfRow(xa, cut, y, hh, d - 0.1, (g.R() * 4) | 0, g.R() * 5); g.m('leather').ao(1); for (let k = 0; k < 3; k++) g.c(g.R.pick(BOOK_COLS)).bx(cut + 0.06, y + k * 0.05, d - 0.32, cut + 0.3, y + k * 0.05 + 0.048, d - 0.12); }
    else g.shelfRow(xa, xb, y, hh, d - 0.1, (g.R() * 4) | 0, g.R() * 5);
    g.ao(1).c(1);
    if (fill.startsWith('books')) g.m('pages').c(0.35).hrect(xa, 0.05, xb, d - 0.1, y + hh * 0.72).c(1);
  }
}

/** Raised-panel wainscot on the z=0 wall. */
export function wainscot(g, x0, x1, h = 1.4, o = {}) {
  const mat = o.mat || 'oak_dark', y0 = o.y0 || 0, n = Math.max(1, Math.round((x1 - x0) / (o.pitch || 0.7))), w = (x1 - x0) / n, rows = h > 1.8 ? 2 : 1;
  g.m(mat); g.vrect(x0, y0, x1, y0 + h, 0.02);
  const rh = (h - 0.3) / rows;
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const cx = x0 + (i + 0.5) * w, cy = y0 + 0.22 + (j + 0.5) * rh; g.bb(cx, cy, 0.035, w - 0.14, rh - 0.14, 0.03, 0.014); if (!g.lod) g.bb(cx, cy, 0.05, w - 0.3, rh - 0.3, 0.02, 0.01); }
  g.mould(x0, x1, y0 + h - 0.06, 'dado', 0.09, 0.12, 0); g.mould(x0, x1, y0, 'plinth', 0.07, 0.2, 0);
}

/** Raised platform with a moulded edge. Also registers collision when R is given. */
export function dais(R, x0, z0, x1, z1, h = 0.3, o = {}) {
  R.floor(x0, z0, x1, z1, h, { th: h, occ: o.occ });
  R.geo((g) => { g.m(o.side || o.mat || 'oak_dark').bmm(x0, 0, z0, x1, h - 0.01, z1, 0.02, { skip: 'y' }); g.m(o.mat || 'boards').hrect(x0 + 0.01, z0 + 0.01, x1 - 0.01, z1 - 0.01, h); });
}

/** Arched niche applied to a wall at x (frame: wall z=0). Returns nothing; draw contents around z = depth/2. */
export function niche(g, x, y, w, h, o = {}) {
  const d = o.d || 0.3, pts = shift(opening(o.shape || 'gothic', w, h, 7), x, y), m = o.m || 0.25;
  g.m(o.mat || 'trim'); g.wallHole(x - w / 2 - m, x + w / 2 + m, y - (o.below || 0), y + h + m, pts, d, { depth: d, aoIn: 0.7, bottom: true });
  for (const s of [-1, 1]) g.face([x + s * (w / 2 + m), y - (o.below || 0), 0], [x + s * (w / 2 + m), y - (o.below || 0), d], [x + s * (w / 2 + m), y + h + m, d], [x + s * (w / 2 + m), y + h + m, 0], [s, 0, 0]);
  g.hrect(x - w / 2 - m, 0, x + w / 2 + m, d, y + h + m);
  g.archMould(pts, 'archivoltS', 0.12, 0.06, d);
  g.m(o.back || o.mat || 'stone').ao(0.7); g.fill(pts, 0.01); g.ao(1);
}

/** Glass-fronted display cabinet, back at z=0. Returns shelf heights. */
export function vitrine(g, x, w = 1.6, h = 2.3, d = 0.5, o = {}) {
  const mat = o.mat || 'walnut', b = o.base ?? 0.8, n = o.n || 3, ys = [];
  g.m(mat); g.bmm(x - w / 2, 0, 0, x + w / 2, b, d, 0.015, { skip: 'y' });
  for (const s of [-1, 1]) g.bb(x + (s * w) / 4, b / 2, d + 0.01, w / 2 - 0.12, b - 0.2, 0.03, 0.012);
  g.m(o.back || 'velvet_green').vrect(x - w / 2, b, x + w / 2, h, 0.03);
  g.m(mat);
  for (const s of [-1, 1]) for (const z of [0.03, d - 0.03]) g.bb(x + s * (w / 2 - 0.03), (b + h) / 2, z, 0.06, h - b, 0.06, 0.01);
  g.bmm(x - w / 2 - 0.04, h, 0, x + w / 2 + 0.04, h + 0.12, d + 0.05, 0.02);
  for (let i = 0; i < n; i++) { const y = b + ((h - b) * i) / n; ys.push(y); if (i) g.bx(x - w / 2 + 0.04, y - 0.025, 0.03, x + w / 2 - 0.04, y, d - 0.04); }
  g.m('glass'); g.vrect(x - w / 2 + 0.05, b, x + w / 2 - 0.05, h, d - 0.03);
  for (const s of [-1, 1]) g.face([x + s * (w / 2 - 0.03), b, 0.05], [x + s * (w / 2 - 0.03), b, d - 0.05], [x + s * (w / 2 - 0.03), h, d - 0.05], [x + s * (w / 2 - 0.03), h, 0.05], [s, 0, 0]);
  return ys;
}

/** Row of individually modelled books standing on y, spines toward +z. */
export function bookRow(g, x0, x1, y, z, hMax = 0.3, o = {}) {
  let x = x0;
  while (x < x1 - 0.04) {
    const t = 0.03 + g.R() * 0.045, h = hMax * (0.7 + g.R() * 0.3), d = h * 0.7;
    if (g.R() < (o.gaps ?? 0.04)) { x += 0.1; continue; }
    g.m('leather').c(o.cols ? g.R.pick(o.cols) : g.R.pick(BOOK_COLS)); g.jit(0.3, g.tint);
    const zf = z + d / 2 - g.R() * 0.02;
    if (g.lod || o.cheap) g.bx(x, y, zf - d, x + t - 0.003, y + h, zf, 'yz'); else { g.bb(x + t / 2, y + h / 2, zf - d / 2, t - 0.002, h, d, 0.006, { skip: 'y' }); if (g.R() < 0.6) { g.m('gold').c(0.7); g.vrect(x + 0.006, y + h * 0.78, x + t - 0.008, y + h * 0.81, zf + 0.002); g.vrect(x + 0.006, y + h * 0.15, x + t - 0.008, y + h * 0.17, zf + 0.002); } }
    x += t;
  }
  g.c(1);
}
void TAU; void clamp; void curve; void archPts;
