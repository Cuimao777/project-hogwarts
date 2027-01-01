// Carved stones, tablets, scrolls and scriptorium furniture for the Ancient Runes classroom.
import { PI, HP, TAU, c2, ART, clamp, lerp, smoothstep, curve, rng, noise, fbm, mul, jit, st, limb, finial, panel, ringV, discV, artV, artFill, auv, stroke, circ, flatBook, bookStack, sheet, opening, shift } from './util.js';
import { openTome } from './furn.js';
import { L, full, glyphCell, SCRIPT } from './layers.js';
import { rune } from './glyphs.js';

export const RGLOW = [1.0, 0.55, 0.22], RCOOL = [0.55, 0.75, 0.78];
export const STONES = ['stone_a', 'stone_b', 'stone_c', 'stone_d'];
export const SCRIPTS = [SCRIPT.a, SCRIPT.b, SCRIPT.c, SCRIPT.d];
export const RLEATHER = [[0.3, 0.17, 0.07], [0.16, 0.1, 0.06], [0.4, 0.3, 0.16], [0.3, 0.09, 0.05], [0.1, 0.14, 0.14], [0.22, 0.2, 0.1], [0.12, 0.12, 0.18]];

/** Pen for carved surfaces: tint k and glow strength. */
export const carvePen = (g, mat, glow = 1, k = 1) => g.m(c2(mat)).c(k, k, k, glow);

/** Geometric rune strokes in XY (fallback and relief work). */
export function runeStrokes(g, i, x, y, h, w = h * 0.1, z = 0) { for (const l of rune(i)) stroke(g, l.map((p) => [x + p[0] * h, y + (p[1] - 0.5) * h]), w, z); }
/** Floating rune of light in XY, centred. */
export function glyph(g, i, x, y, z, s, col = RGLOW, a = 1) {
  if (ART.live) { g.m(c2('glyph')).c(col[0], col[1], col[2], a); artV(g, glyphCell(i), x - s / 2, y - s / 2, x + s / 2, y + s / 2, z); }
  else { g.m(c2('rglow')).c(mul(col, 0.8 * a)); runeStrokes(g, i, x, y, s * 0.62, s * 0.07, z); g.in(x, y, z, PI, () => runeStrokes(g, i, 0, 0, s * 0.62, s * 0.07, 0.002)); }
  g.c(1);
}
/** Sub-rectangle of a tablet layer. */
export function tabRect(k, n = 2, layer) {
  const lay = L[layer || (k % 2 ? 'tablet_b' : 'tablet')];
  if (n === 1) return [lay, 0.01, 0.01, 0.99, 0.99];
  if (lay === L.tablet_b) { const m = n === 2 ? 3 : n === 3 ? 2 : 1, c = Math.floor(6 / m), i = (k >> 1) % c, j = ((k >> 1) / c | 0) % c, s = 140 / 1024, o = 92 / 1024; const u0 = o + i * m * s, v1 = 1 - (o + j * m * s); return [lay, u0, v1 - m * s, u0 + m * s, v1]; }
  const s = 0.8 / n, i = (k >> 1) % n, j = ((k >> 1) / n | 0) % n; return [lay, 0.1 + i * s, 0.1 + j * s, 0.1 + (i + 1) * s, 0.1 + (j + 1) * s];
}
/** Frieze band in XY. strip 0 full glow, 1 sparse, 2 dark, 3 interlace. */
export function frieze(g, x0, x1, y0, h, z, strip = 1, glow = 1, k = 1) {
  carvePen(g, 'frieze', glow, k);
  const v0 = 1 - (strip + 1) / 4 + 0.004, v1 = 1 - strip / 4 - 0.004, s = 1 / (h * 4);
  g.face([x0, y0, z], [x1, y0, z], [x1, y0 + h, z], [x0, y0 + h, z], [0, 0, 1], [[x0 * s, v0], [x1 * s, v0], [x1 * s, v1], [x0 * s, v1]]);
  g.c(1);
}
/** Frieze wrapped around a vertical cylinder. */
export function friezeRing(g, r, y0, h, strip = 0, glow = 1, inward = false, seg = 48, k = 1) {
  carvePen(g, 'frieze', glow, k);
  const v0 = 1 - (strip + 1) / 4 + 0.004, v1 = 1 - strip / 4 - 0.004, reps = Math.max(1, Math.round((TAU * r) / (h * 4))), b = g.vcount, d = inward ? -1 : 1;
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, c = Math.cos(a), s = -Math.sin(a), u = (i / seg) * reps * d; g.vertex(c * r, y0, s * r, c * d, 0, s * d, u, v0); g.vertex(c * r, y0 + h, s * r, c * d, 0, s * d, u, v1); }
  for (let i = 0; i < seg; i++) { const k = b + i * 2; if (inward) g.quadIdx(k, k + 1, k + 3, k + 2); else g.quadIdx(k, k + 2, k + 3, k + 1); }
  g.c(1);
}
function fallbackRunes(g, x0, y0, x1, y1, z, seed, glow) {
  if (ART.live) return;
  const w = x1 - x0, h = y1 - y0, n = Math.max(1, Math.round(w / (Math.min(w, h) * 0.5))), m = Math.max(1, Math.round(h / (w / n) * 0.8));
  g.m(glow > 0.2 ? c2('rglow') : 'black').c(glow > 0.2 ? mul(RGLOW, 0.5 * glow) : [1, 1, 1]);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) runeStrokes(g, seed * 7 + i * 3 + j * 5, x0 + ((i + 0.5) * w) / n, y0 + ((j + 0.5) * h) / m, Math.min(w / n, h / m) * 0.6, undefined, z);
  g.c(1);
}

// ------------------------------------------------------------------ standing stones
/**
 * Weathered menhir with a carved face toward +Z. w, h in metres; the art is 1:2.
 */
export function runeStone(g, w, h, d, k, o = {}) {
  const seed = 11 + k * 17 + (o.seed || 0), R = rng(seed), lean = (R() - 0.5) * 0.06, skew = (R() < 0.5 ? -1 : 1) * (0.15 + R() * 0.25), shoulder = 0.6 + R() * 0.15, peak = 0.55 + R() * 0.5;
  const half = (v, s) => {
    let q = 1.04 - 0.16 * v + 0.07 * noise(v * 4 + s * 9, seed * 0.37, seed) + 0.03 * noise(v * 11, s * 3, seed);
    const sh = shoulder + (s * skew > 0 ? -0.1 : 0.06);
    if (v > sh) { const t = (v - sh) / (1 - sh); q *= Math.pow(Math.max(0, 1 - Math.pow(t, 1.3 + peak)), 0.75); }
    return Math.max(0.03, q) * w / 2;
  };
  const cx = (v) => lean * h * v * v + skew * w * 0.35 * smoothstep(shoulder - 0.1, 1, v);
  const thick = (v) => (d / 2) * (1 - 0.4 * v) * (v > 0.85 ? 1 - (v - 0.85) * 4 : 1);
  const nu = g.lod ? 6 : 12, nv = g.lod ? 8 : 22;
  const P = (u, v, side) => { // u -1..1
    const s = u < 0 ? -1 : 1, hw = half(v, s), x = cx(v) + u * hw;
    const edge = Math.pow(Math.abs(u), 3), bulge = (1 - edge * 0.7);
    const rough = side > 0 || o.both ? 0.25 + edge * 1.2 : 1.2;
    const n = fbm(x * 1.5 + side * 3, v * h * 1.5, seed) * 0.07 * w * rough;
    return [x, v * h, side * (thick(v) * bulge * (0.8 + 0.2 * Math.cos(u * 1.4)) + n)];
  };
  const art = STONES[k % 4], glow = o.glow ?? 1, tint = o.tint ?? 1;
  const box = [-w * 0.56, -h * 0.02, w * 0.56, h * 1.02];
  const uv = (u, v, p) => auv(art, clamp((p[0] - box[0]) / (box[2] - box[0]), 0, 1), clamp((p[1] - box[1]) / (box[3] - box[1]), 0, 1));
  const ao = (u, v) => 0.6 + 0.4 * smoothstep(0, 0.25, v);
  carvePen(g, o.cool ? 'carvec' : 'carve', glow, tint);
  g.surf(nu, nv, (u, v) => P(u * 2 - 1, v, 1), { facing: [0, 0, 1], uv, ao });
  if (o.both) g.surf(nu, nv, (u, v) => P(u * 2 - 1, v, -1), { facing: [0, 0, -1], uv: (u, v, p) => { const q = auv(STONES[(k + 1) % 4], clamp(1 - (p[0] - box[0]) / (box[2] - box[0]), 0, 1), clamp((p[1] - box[1]) / (box[3] - box[1]), 0, 1)); return q; }, ao });
  else { g.m(c2('granite')).c(tint * 0.9); g.surf(nu, nv, (u, v) => P(u * 2 - 1, v, -1), { facing: [0, 0, -1], ao }); }
  g.m(c2('granite')).c(tint * 0.85);
  for (const s of [-1, 1]) g.surf(4, nv, (u, v) => { const a = P(s, v, 1), b = P(s, v, -1), m = Math.sin(u * PI); return [a[0] + s * m * w * (0.06 + 0.04 * noise(v * 9, u * 2 + s, seed)) * (1 - v * 0.5), a[1], lerp(a[2], b[2], u)]; }, { facing: [s, 0.2, 0], ao });
  g.surf(nu, 2, (u, v) => { const a = P(u * 2 - 1, 1, 1), b = P(u * 2 - 1, 1, -1); return [a[0], a[1] + Math.sin(v * PI) * 0.03, lerp(a[2], b[2], v)]; }, { facing: [0, 1, 0] });
  g.c(1);
  fallbackRunes(g, -w * 0.25, h * 0.2, w * 0.25, h * 0.75, d * 0.5 + 0.02, k, glow);
}

/** Rough boulder. */
export function boulder(g, x, y, z, rx, ry, rz, seed = 1, mat = c2('granite'), seg = 8) {
  st(g, 'bld' + (seed % 5) + mat + seg, (q) => {
    q.m(mat);
    q.surf(seg, Math.max(3, seg >> 1), (u, v) => { const a = u * TAU, b = lerp(-0.3, HP, v), c = Math.cos(b), n = 1 + 0.28 * fbm(Math.cos(a) * 1.3 + 3, Math.sin(a) * 1.3 + b * 1.5, seed % 5); return [Math.cos(a) * c * n, Math.sin(b) * n, Math.sin(a) * c * n]; }, { facing: [0, 1, 0], wrap: true, su: 3, sv: 1.5, ao: (u, v) => 0.55 + 0.45 * v });
  }, x, y, z, seed * 1.3, [rx, ry, rz]);
}

/** Stone set in a bed of gravel and rubble on a low kerb. */
export function stoneBed(g, w, d, seed) {
  const R = rng(seed);
  // low octagonal kerb of dressed blocks around packed earth and packing stones
  const N = 12;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU, x = Math.cos(a) * w / 2, z = Math.sin(a) * d / 2, a2 = ((i + 1) / N) * TAU, a1 = (i / N) * TAU;
    const p = [Math.cos(a1) * w / 2, Math.sin(a1) * d / 2], q = [Math.cos(a2) * w / 2, Math.sin(a2) * d / 2], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    g.m(c2('rtrim')).jit(0.2, 0.9); g.in(x, 0, z, -Math.atan2(q[1] - p[1], q[0] - p[0]), () => g.blk(0, 0, 0, L - 0.01, 0.16, 0.16, 0.025, { skip: 'y' }));
  }
  g.m('earth').c(0.45); g.in(0, 0, 0, 0, () => g.lathe([[1, 0.1], [0.7, 0.16], [0, 0.2]], { seg: 12, smooth: true }), [w / 2, 1, d / 2]); g.c(1);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + R(), r = 0.5 + R() * 0.3, s = 0.06 + R() * 0.11; boulder(g, Math.cos(a) * r * w / 2, 0.13, Math.sin(a) * r * d / 2, s * 1.3, s, s, i + seed, c2('granite'), 7); }
}

// ------------------------------------------------------------------ tablets
/** Upright tablet in XY, base at y=0, front at +z. */
export function tablet(g, w, h, t, k, o = {}) {
  const mat = o.clay ? 'tabletc' : 'tablet', body = o.clay ? c2('clay') : c2('rtrim'), glow = o.glow ?? 0.6;
  const rect = o.rect || tabRect(k, o.n ?? 2, o.layer);
  const hw = w / 2;
  let pts;
  if (o.shape === 'arch') pts = opening('round', w, h, 6);
  else if (o.shape === 'broken') pts = [[-hw, 0], [-hw, h * 0.8], [-hw * 0.5, h * 0.9], [-hw * 0.2, h * 0.78], [hw * 0.3, h], [hw, h * 0.93], [hw, h * 0.3], [hw * 0.8, 0]];
  else pts = [[-hw, 0], [-hw, h], [hw, h], [hw, 0]];
  g.m(body).c(o.tint ?? 0.9);
  if (pts.length === 4) g.bb(0, h / 2, 0, w, h, t, Math.min(0.012, t * 0.3)); else g.prism(pts, -t / 2, t / 2, { bevel: Math.min(0.01, t * 0.25) });
  carvePen(g, mat, glow, o.tint ?? 1);
  const e = Math.min(w, h) * 0.04;
  if (pts.length === 4) artV(g, rect, -hw + e, e, hw - e, h - e, t / 2 + 0.002);
  else artFill(g, rect, pts.map(([x, y]) => [x * 0.94, e + y * (1 - (2 * e) / h)]), t / 2 + 0.002, [-hw, 0, hw, h]);
  if (o.both) g.in(0, 0, 0, PI, () => artV(g, tabRect(k + 3, o.n ?? 2), -hw + e, e, hw - e, h - e, t / 2 + 0.002));
  g.c(1);
  if (w > 0.4) fallbackRunes(g, -hw * 0.8, h * 0.1, hw * 0.8, h * 0.8, t / 2 + 0.006, k, glow);
}
/** Tablet lying flat. */
export const flatTablet = (g, w, d, t, k, o) => g.in(0, t / 2, d / 2, [-HP, 0, 0], () => tablet(g, w, d, t, k, o));
/** Tablet propped on a little easel. */
export function proppedTablet(g, w, h, k, o = {}) {
  g.m(o.wood || c2('rwood')); g.bb(0, 0.012, 0, w * 0.8, 0.024, 0.12, 0.006); g.bar([0, 0.02, -0.06], [0, h * 0.7, -0.04 - h * 0.2], 0.025, 0.02, 0.004);
  g.in(0, 0.02, 0.04, [-0.3, 0, 0], () => tablet(g, w, h, 0.03, k, o));
}

// ------------------------------------------------------------------ scrolls
const TIES = ['wool_red', 'wool_brown', 'wool_green', 'leather_brown', 'wool_gold'];
/** Rolled scroll along x with knobs. */
export function scroll(g, len = 0.34, r = 0.03, k = 0) {
  g.m('parchment').c(0.85 + (k % 3) * 0.07, 0.85 + (k % 2) * 0.08, 0.8);
  g.rod([-len / 2, r, 0], [len / 2, r, 0], r, r, 8);
  g.c(0.55); for (const s of [-1, 1]) g.in(s * (len / 2 + 0.001), r, 0, s * HP, () => discV(g, 0, 0, 0, r * 0.55, 6));
  g.c(1);
  if (k % 2 === 0) { g.m(c2('rwood')); g.rod([-len / 2 - 0.04, r, 0], [len / 2 + 0.04, r, 0], r * 0.3, r * 0.3, 5); for (const s of [-1, 1]) g.ball(s * (len / 2 + 0.045), r, 0, r * 0.5, 5); }
  g.m(TIES[k % TIES.length]); g.rod([-0.012, r, 0], [0.012, r, 0], r * 1.07, r * 1.07, 8, false);
}
/** Partly unrolled scroll lying flat; text runs along z (rolls at both z ends). */
export function openScroll(g, w = 0.26, len = 0.36, k = 0, o = {}) {
  const r = o.r || 0.022;
  g.m(c2('paper2')).c(o.tint ?? 1);
  g.surf(1, 6, (u, v) => [(u - 0.5) * w, 0.004 + 0.012 * Math.pow(Math.abs(v - 0.5) * 2, 6), (0.5 - v) * len], { facing: [0, 1, 0], uv: (u, v) => auv(o.art || SCRIPTS[k % 4], u, v) });
  g.m('parchment').c(0.9);
  for (const s of [-1, 1]) { const rr = s > 0 ? r : r * 1.3; g.rod([-w / 2, rr, s * (len / 2 + rr * 0.6)], [w / 2, rr, s * (len / 2 + rr * 0.6)], rr, rr, 8); }
  g.c(1);
  if (o.rods !== false) { g.m(c2('rwood')); for (const s of [-1, 1]) { const rr = s > 0 ? r : r * 1.3; g.rod([-w / 2 - 0.04, rr, s * (len / 2 + rr * 0.6)], [w / 2 + 0.04, rr, s * (len / 2 + rr * 0.6)], 0.007, 0.007, 5); } }
}
/** Long scroll hanging in XY from y=0 downward, unrolling. */
export function hangScroll(g, w, h, k, o = {}) {
  const n = Math.max(1, Math.round(h / (w * 1.1)));
  const zf = (v) => Math.sin(v * 5 + k) * 0.015 + (o.curl || 0) * v * v;
  g.m(c2('paper2')).c(o.tint ?? 0.95);
  for (let i = 0; i < n; i++) {
    const art = o.art || SCRIPTS[(k + i) % 4];
    g.surf(2, 4, (u, v) => { const t = (i + 1 - v) / n; return [(u - 0.5) * w, -t * h, zf(t)]; }, { facing: [0, 0, 1], uv: (u, v) => auv(art, u, v) });
    if (o.back) g.surf(2, 4, (u, v) => { const t = (i + 1 - v) / n; return [(0.5 - u) * w, -t * h, zf(t) - 0.004]; }, { facing: [0, 0, -1], uv: (u, v) => auv(art, u, v) });
  }
  g.c(1);
  for (const [y, z, r] of [[0, 0, 0.03], [-h, zf(1), 0.04]]) {
    g.m('parchment').c(0.85); g.rod([-w / 2, y, z], [w / 2, y, z], r * (w / 0.5) ** 0.5, r * (w / 0.5) ** 0.5, 8);
    g.m(c2('rwood')).c(1); g.rod([-w / 2 - 0.08, y, z], [w / 2 + 0.08, y, z], 0.014, 0.014, 6);
    g.m(c2('bronze')); for (const s of [-1, 1]) g.ball(s * (w / 2 + 0.09), y, z, 0.03, 6);
  }
}
export function scrollPile(g, n = 6, len = 0.36) {
  let i = 0, row = 0, per = Math.ceil(n / 2);
  while (i < n && per > 0) { for (let j = 0; j < per && i < n; j++, i++) g.in(jit(g.R, 0.03), row * 0.052, (j - (per - 1) / 2) * 0.062, jit(g.R, 0.08), () => scroll(g, len, 0.03, i + 1)); row++; per--; }
}
/** Basket or jar of upright scrolls. */
export function scrollJar(g, kind = 0) {
  if (kind) { g.m('wicker').c(0.8); g.lathe([[0, 0], [0.2, 0], [0.25, 0.45], [0.23, 0.45], [0.19, 0.04], [0, 0.04]], { seg: 12 }); g.torus(0, 0.45, 0, 0.24, 0.02, 12, 4); }
  else { g.m(c2('clay')); g.lathe([[0, 0], [0.14, 0], [0.24, 0.2], [0.25, 0.35], [0.18, 0.5], [0.2, 0.56], [0.17, 0.56], [0.15, 0.45], [0, 0.4]], { seg: 14, smooth: true }); g.in(0, 0, 0, 0, () => friezeRing(g, 0.252, 0.24, 0.1, 2, 0, false, 14)); }
  g.c(1);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.07 + (i % 3) * 0.035 : 0, t = 0.12 + r; g.in(Math.cos(a) * r * 0.6, 0.2, Math.sin(a) * r * 0.6, [0, -a, 0], () => g.in(0, 0.3 + (i % 4) * 0.05, 0, [0, 0, HP - t], () => g.in(0, -0.03, 0, 0, () => scroll(g, 0.6, 0.032, i)))); }
}
/** Honeycomb / grid rack of scrolls, back at z=0. */
export function scrollRack(g, x0, x1, y0, y1, d = 0.42, o = {}) {
  const W = c2('rwood'), nx = Math.max(1, Math.round((x1 - x0) / 0.42)), ny = Math.max(1, Math.round((y1 - y0) / 0.36)), cw = (x1 - x0) / nx, ch = (y1 - y0) / ny;
  g.m(W).c(0.5); g.vrect(x0, y0, x1, y1, 0.02); g.c(1);
  for (let i = 0; i <= nx; i++) g.bx(x0 + i * cw - 0.018, y0, 0.02, x0 + i * cw + 0.018, y1, d, 'z');
  for (let j = 0; j <= ny; j++) g.bx(x0, y0 + j * ch - 0.018, 0.02, x1, y0 + j * ch + 0.018, d + 0.005, 'z');
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const k = (g.R() * 6) | 0; if (k === 5 && !o.full) continue;
    const far = y0 + j * ch > 3.2;
    st(g, 'rack' + k + (far ? 'f' : ''), (q, R) => {
      const r = 0.04, rows = [3, 2, 4, 1, 3, 2][k];
      for (let b = 0; b < rows; b++) { const m = 4 - b; for (let a = 0; a < m; a++) {
        if (R() < 0.12) continue;
        const x = (a - (m - 1) / 2) * r * 2.05, y = r + b * r * 1.75, z = 0.12 + R() * 0.08;
        q.m('parchment').jit(0.4, [0.85, 0.8, 0.72]); q.rod([x, y, -0.2], [x, y, z], r, r, far ? 5 : 7);
        if (!far) { q.c(0.45); discV(q, x, y, z + 0.002, r * 0.5, 6); if (R() < 0.4) { q.m(R.pick(TIES)).c(1); q.vrect(x - 0.008, y - 0.09, x + 0.008, y - r * 0.8, z - 0.01); } }
      } }
    }, x0 + (i + 0.5) * cw, y0 + j * ch + 0.018, d - 0.2, 0, [cw / 0.42, ch / 0.36, 1]);
  }
}

// ------------------------------------------------------------------ furniture
export const RDESK = { w: 2.7, d: 0.8, h: 0.76, slope: 0.2, top: 1.08 };
/** Height of the sloped writing surface at local z. */
export const slopeY = (z) => RDESK.h + 0.04 + (z + 0.36) * Math.tan(RDESK.slope);

/** Three-seat scriptorium desk. Sitters at -Z. */
function rdesk(g) {
  const { w, d, h, slope, top } = RDESK, hw = w / 2, W = c2('rwood'), T = c2('rwoodtop');
  // carved end standards and a middle one
  for (const x of [-hw + 0.08, hw - 0.08]) g.in(x, 0, 0, -HP, () => {
    g.m(W);
    g.prism([[-0.4, 0], [-0.22, 0], [-0.12, 0.1], [0.12, 0.1], [0.22, 0], [0.4, 0], [0.4, 0.08], [0.36, 0.12], [0.36, top], [0.14, top], [0.14, 0.9], [-0.38, 0.79], [-0.38, 0.7], [-0.26, 0.6], [-0.22, 0.3], [-0.3, 0.14], [-0.4, 0.08]], -0.035, 0.035, { bevel: 0.012 });
    if (!g.lod) for (const s of [-1, 1]) { g.m(c2('bronze')); g.in(0.07, 0.45, s * 0.036, s > 0 ? 0 : PI, () => { ringV(g, 0, 0, 0, 0.13, 0.012, 16, 3); runeStrokes(g, 23, 0, 0, 0.16, 0.018, 0.004); }); }
  });
  g.m(W);
  g.bb(0, 0.4, 0.05, 0.06, 0.8, 0.4, 0.01);
  g.bb(0, 0.18, 0.1, w - 0.16, 0.08, 0.06, 0.012);
  g.bb(0, 0.62, 0.33, w - 0.16, 0.9, 0.03, 0.008); // back panel facing the front of class
  if (!g.lod) for (let i = -1; i <= 1; i++) { g.in(i * 0.84, 0, 0.345, 0, () => { const pts = shift(opening('gothic', 0.6, 0.62, 5), 0, 0.3); g.archMould(pts, 'archivoltS', 0.04, 0.025, 0); }); }
  frieze(g, -hw + 0.14, hw - 0.14, 0.95, 0.11, 0.347, 2, 0, 0.8);
  // sloped top
  g.m(T);
  g.in(0, slopeY(-0.12), -0.12, [-slope, 0, 0], () => { g.bb(0, -0.02, 0, w, 0.04, 0.54, 0.01); g.m(W); g.bb(0, 0.015, -0.26, w, 0.03, 0.025, 0.006); });
  // upper shelf and gallery
  g.m(T); g.bb(0, top - 0.02, 0.26, w + 0.04, 0.04, 0.28, 0.01);
  g.m(W); g.bb(0, (top + 0.88) / 2, 0.15, w - 0.1, top - 0.88, 0.03, 0.006);
  g.bb(0, top + 0.05, 0.385, w, 0.1, 0.025, 0.006);
  for (const x of [-0.45, 0.45]) g.bb(x, top + 0.04, 0.27, 0.025, 0.08, 0.22, 0.005);
  for (const s of [-1, 1]) { g.bb(s * (hw - 0.02), top + 0.06, 0.27, 0.04, 0.12, 0.26, 0.008); finial(g, s * (hw - 0.02), top + 0.12, 0.37, 0.12, 0.025, 6); }
  // shelf under
  g.bb(0, 0.62, 0.12, w - 0.16, 0.025, 0.4, 0.006);
}
/** Heavy stool with a low back. */
function rstool(g) {
  g.m(c2('rwood'));
  g.lathe([[0, 0.42], [0.2, 0.42], [0.22, 0.44], [0.21, 0.47], [0, 0.47]], { seg: 12 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a); g.rod([c * 0.22, 0, s * 0.22], [c * 0.13, 0.43, s * 0.13], 0.022, 0.026, 6); }
  g.torus(0, 0.16, 0, 0.185, 0.014, 12, 4);
  for (const s of [-1, 1]) g.rod([s * 0.12, 0.45, -0.15], [s * 0.15, 0.78, -0.22], 0.016, 0.016, 5);
  g.sweep(curve(6, (t) => { const a = (t - 0.5) * 1.7; return [Math.sin(a) * 0.25, 0.78, -Math.cos(a) * 0.25]; }), [[-0.015, -0.05], [0.015, -0.05], [0.015, 0.05], [-0.015, 0.05]], { closed: true, caps: true });
  g.m('leather').c(0.3, 0.16, 0.08); g.lathe([[0.19, 0.47], [0.19, 0.49], [0.15, 0.51], [0, 0.515]], { seg: 12, smooth: true }); g.c(1);
}
function magnifier(g) {
  g.m(c2('brass')); g.lathe([[0.06, 0], [0.06, 0.012], [0.02, 0.03], [0.01, 0.05], [0.008, 0.24]], { seg: 10 });
  limb(g, [[0, 0.24, 0], [0, 0.3, 0.06], [0, 0.27, 0.14]], 0.007, 0.007, 4, 3);
  g.in(0, 0.25, 0.21, [0.35, 0, 0], () => { g.torus(0, 0, 0, 0.075, 0.008, 16, 4); g.m(c2('glass')); g.disc(0, 0, 0, 0.072, 14); });
}
function runeTiles(g, R) {
  for (let i = 0; i < 7; i++) g.in(jit(R, 0.13), 0, jit(R, 0.08), R() * 6, () => { g.m('bone').jit(0.2); g.bb(0, 0.008, 0, 0.045, 0.016, 0.06, 0.006); g.m(i === 3 ? c2('rglow') : 'matte').c(i === 3 ? mul(RGLOW, 0.7) : [0.25, 0.06, 0.03]); g.in(0, 0.0175, 0, [-HP, 0, 0], () => runeStrokes(g, i * 5 + 2, 0, 0, 0.036, 0.005)); });
  g.c(1);
  g.m('leather_brown'); g.in(0.2, 0, 0, 0, () => g.lathe([[0, 0], [0.06, 0.01], [0.07, 0.05], [0.04, 0.1], [0.05, 0.13], [0, 0.11]], { seg: 8, smooth: true }));
}
function chiselSet(g) {
  g.m(c2('rwoodtop')); g.rod([-0.12, 0.04, 0], [0.1, 0.02, 0.02], 0.014, 0.012, 6); g.rod([-0.12, 0.045, -0.07], [-0.12, 0.045, 0.07], 0.045, 0.045, 8);
  for (let i = 0; i < 3; i++) g.in(0.02, 0.012, 0.08 + i * 0.04, 0.1 * i, () => { g.m(c2('rwoodtop')); g.rod([-0.1, 0, 0], [0, 0, 0], 0.013, 0.011, 6); g.m('steel'); g.rod([0, 0, 0], [0.1, 0, 0], 0.007, 0.004, 4); });
}

export function registerRuneKit(K) {
  const D = (n, size, f, o = {}) => K.def('c2_' + n, f, { size, ...o });
  D('rdesk', [RDESK.w, 1.2, RDESK.d], rdesk, { solid: { w: RDESK.w, d: RDESK.d, h: 1.0 } });
  D('rstool', [0.46, 0.84, 0.46], rstool, { seat: { kind: 'chair', h: 0.5 }, kind: 'seat' });
  // desk dressing, pre-tilted to lie on the slope (front of the reader toward -z after yaw PI is avoided: built facing the sitter)
  for (let i = 0; i < 4; i++) D('rwork' + i, [0.8, 0.2, 0.5], (g, R) => g.in(0, 0, 0, [-RDESK.slope, 0, 0], () => g.in(0, 0, 0, PI, () => {
    if (i === 0) { g.in(-0.14, 0, 0.02, 0.05, () => openScroll(g, 0.24, 0.32, 2)); g.in(0.2, 0, 0, -0.15, () => openTome(g, 0.72, [SCRIPT.d, SCRIPT.d])); }
    if (i === 1) { g.in(0.05, 0, 0.03, 0.1, () => openTome(g, 0.8, [SCRIPT.c, SCRIPT.a])); g.in(-0.28, 0, 0, 0.2, () => flatTablet(g, 0.16, 0.2, 0.025, 3, { clay: true, glow: 0.5 })); sheet(g, 0.3, 0.004, 0.05, -0.3, 0.16, 0.22, SCRIPT.b); }
    if (i === 2) { sheet(g, -0.12, 0.004, 0.04, 0.08, 0.24, 0.3, SCRIPT.c); sheet(g, -0.05, 0.007, 0.0, -0.2, 0.2, 0.26, SCRIPT.a); g.in(0.22, 0, -0.02, 0.25, () => flatTablet(g, 0.2, 0.24, 0.03, 6, { glow: 0.7, shape: 'arch' })); }
    if (i === 3) { g.in(0, 0, 0, HP, () => openScroll(g, 0.3, 0.5, 0)); g.in(0.3, 0.03, 0.12, 0.4, () => flatBook(g, 0.14, 0.04, 0.2, RLEATHER[3])); }
    void R;
  })));
  for (let i = 0; i < 3; i++) D('rshelf' + i, [0.8, 0.3, 0.25], (g, R) => g.in(0, 0, 0, PI, () => {
    if (i === 0) { g.in(-0.15, 0, 0, 0.1, () => proppedTablet(g, 0.2, 0.26, 1, { glow: 0.8, shape: 'arch' })); bookStack(g, 0.2, 0, 0, 3, 0.75, 0.3); }
    if (i === 1) { g.in(0.12, 0, 0, 0, () => scrollPile(g, 5, 0.3)); g.in(-0.22, 0, 0, 0.2, () => proppedTablet(g, 0.16, 0.2, 4, { clay: true, glow: 0.3, n: 3 })); }
    if (i === 2) { for (let k = 0; k < 6; k++) { g.m('leather').c(RLEATHER[k]); const x = -0.3 + k * 0.055, h = 0.2 + R() * 0.07; g.bx(x, 0, -0.09, x + 0.05, h, 0.09, 'y'); g.m(c2('gilt')).c(0.7); g.vrect(x + 0.005, h * 0.75, x + 0.045, h * 0.8, 0.091); } g.c(1); g.in(0.2, 0, 0, -0.2, () => proppedTablet(g, 0.18, 0.22, 7, { glow: 0.6, shape: 'broken' })); }
  }));
  D('rscroll', [0.42, 0.07, 0.07], (g) => scroll(g, 0.34, 0.032, 0), { kind: 'prop' });
  D('rscroll2', [0.36, 0.06, 0.06], (g) => scroll(g, 0.34, 0.03, 1), { kind: 'prop' });
  D('rpile', [0.4, 0.16, 0.25], (g) => scrollPile(g, 6));
  D('ropen', [0.5, 0.07, 0.7], (g) => openScroll(g, 0.4, 0.6, 0, { r: 0.03 }));
  D('ropen2', [0.5, 0.07, 0.7], (g) => openScroll(g, 0.4, 0.6, 1, { r: 0.03 }));
  D('rtab', [0.26, 0.05, 0.32], (g) => flatTablet(g, 0.26, 0.32, 0.045, 2, { glow: 0.8, shape: 'arch' }), { kind: 'prop' });
  D('rtab2', [0.22, 0.04, 0.26], (g) => flatTablet(g, 0.22, 0.26, 0.04, 5, { clay: true, glow: 0.6 }), { kind: 'prop' });
  D('rtab3', [0.3, 0.05, 0.3], (g) => flatTablet(g, 0.3, 0.3, 0.05, 9, { glow: 0.9, shape: 'broken' }), { kind: 'prop' });
  D('rprop', [0.3, 0.4, 0.2], (g) => proppedTablet(g, 0.28, 0.38, 11, { glow: 0.8, shape: 'arch' }));
  D('rprop2', [0.3, 0.36, 0.2], (g) => proppedTablet(g, 0.3, 0.32, 8, { clay: true, glow: 0.5 }));
  D('rdict', [0.54, 0.07, 0.36], (g) => openTome(g, 1, [SCRIPT.d, SCRIPT.d]));
  D('rdict2', [0.54, 0.07, 0.36], (g) => openTome(g, 1, [SCRIPT.b, SCRIPT.c]));
  D('rtome', [0.28, 0.1, 0.36], (g) => { flatBook(g, 0.28, 0.1, 0.36, [0.28, 0.15, 0.06]); g.m(c2('gilt')); g.in(0.01, 0.102, 0, [-HP, 0, 0], () => { runeStrokes(g, 27, 0, 0, 0.14, 0.014); stroke(g, circ(0, 0, 0.1, 16), 0.008); }); for (const s of [-1, 1]) g.bx(0.13, -0.001, s * 0.1 - 0.015, 0.145, 0.102, s * 0.1 + 0.015); }, { kind: 'book' });
  D('rstack', [0.3, 0.3, 0.36], (g, R) => { let y = 0; for (let i = 0; i < 5; i++) { const t = 0.045 + R() * 0.04, w = 0.27 - i * 0.015; g.in(jit(R, 0.015), y, jit(R, 0.015), jit(R, 0.3), () => flatBook(g, w, t, w * 1.3, R.pick(RLEATHER))); y += t; } });
  D('rmag', [0.16, 0.32, 0.36], magnifier);
  D('rtiles', [0.5, 0.13, 0.2], runeTiles);
  D('rtools', [0.3, 0.1, 0.3], chiselSet);
  D('rjar', [0.5, 1.1, 0.5], (g) => scrollJar(g, 0), { solid: { r: 0.26, h: 0.8 } });
  D('rbasket', [0.5, 1.1, 0.5], (g) => scrollJar(g, 1), { solid: { r: 0.26, h: 0.8 } });
}
