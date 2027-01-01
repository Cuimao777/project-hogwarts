// Eerie tomes and ironwork for the Restricted Section.
import { TAU, PI, clamp, lerp, curve, rng, v3, DARK_SPINES, tmpl, put, q4, fz, fzn, fy, fyn, fx, fxn, fbox, bar2, ring2, foil, circle2, disc2, archPts, shift, opening, offset2, chain, chainPath, sagPts, padlock, strap, ibar, starPts, spine } from './common.js';
import { tome, openBook } from './props.js';

export const IRON = 'library_iron', EBON = 'library_black', EBON2 = 'library_black2';
export const COLD = [0.5, 0.72, 0.78], EMBER = [1.0, 0.42, 0.16], SICK = [0.62, 0.8, 0.55];

/** Iron-strapped tome lying flat. */
export function boundTome(g, w, t, d, col, o = {}) {
  tome(g, w, t, d, col, { metal: o.metal || IRON, clasp: true, pageCol: o.pageCol || [0.45, 0.41, 0.35], mat: o.mat });
  g.m(o.metal || IRON);
  for (const z of [-0.28, 0.28]) g.bx(-w / 2 - t * 0.2, -0.004, z * d - 0.018, w / 2 + 0.006, t + 0.006, z * d + 0.018, 'y');
  if (o.lock) g.in(w / 2 + 0.02, t * 0.75, 0, [0, PI / 2, 0], () => padlock(g, 0, 0, 0, 0.8));
}

/** Tome with a watching eye set in the cover. */
export function eyeTome(g, s = 1, col = [0.9, 0.6, 0.2]) {
  g.in(0, 0, 0, 0, () => {
    tome(g, 0.32, 0.11, 0.42, [0.2, 0.1, 0.08], { metal: 'bronze', clasp: true, pageCol: [0.6, 0.52, 0.42] });
    g.m('library_hide').c(0.9, 0.7, 0.6);
    g.in(0, 0.11, 0, 0, () => g.torus(0, 0, 0, 0.07, 0.022, 14, 5), [1.3, 1, 0.8]);
    g.c(1).m('bone').ball(0, 0.105, 0, 0.06, 12, 0.6, 1.3, 0.85);
    g.m('library_ember').c(col); g.ball(0, 0.128, 0, 0.03, 10, 0.5);
    g.c(1).m('black').ball(0, 0.141, 0, 0.012, 6, 0.4, 0.5, 1.8);
    // veins / stitches
    g.m('leather_black'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.in(Math.cos(a) * 0.12, 0.112, Math.sin(a) * 0.1, -a, () => g.bx(0, 0, -0.004, 0.04, 0.006, 0.004, 'y')); }
  }, s);
}

/** Fanged, furred tome straining at a belt. */
export function fangTome(g, s = 1) {
  g.in(0, 0, 0, 0, () => {
    const w = 0.3, d = 0.4;
    g.m('fur').c(0.3, 0.22, 0.16); g.soft(0, 0.03, 0, w, 0.06, d, 0.02, 0.01, 1);
    g.in(-w / 2, 0.06, 0, [0, 0, 0.22], () => {
      g.m('fur').c(0.3, 0.22, 0.16); g.soft(w / 2, 0.03, 0, w, 0.06, d, 0.02, 0.01, 1);
      g.c(1).m('bone'); for (let i = 0; i < 9; i++) g.in(w - 0.01, 0.005, -d / 2 + 0.03 + i * 0.042, [PI, 0, 0], () => g.cyl(0, 0, 0, 0.012, 0, 0.035 + (i % 3) * 0.01, 4, 0));
      g.m('library_ember').c(1, 0.7, 0.2); for (const [x, z] of [[0.2, -0.08], [0.22, 0.07], [0.13, 0.0], [0.24, -0.01]]) g.ball(x, 0.065, z, 0.014, 6, 0.6);
      g.c(1);
    });
    g.c(1).m('wool_red').c(0.5); g.bx(-w / 2 + 0.02, 0.06, -d / 2 + 0.03, w / 2 - 0.03, 0.075, d / 2 - 0.03, 'y'); g.c(1);
    g.m('bone'); for (let i = 0; i < 8; i++) g.cyl(w / 2 - 0.015, 0.06, -d / 2 + 0.05 + i * 0.042, 0.011, 0, 0.03, 4, 0);
    g.m('leather_black'); g.bx(-w / 2 - 0.01, -0.002, -0.025, w / 2 + 0.012, 0.2, 0.025, 'y');
    g.m(IRON); g.bx(w / 2 + 0.01, 0.07, -0.035, w / 2 + 0.025, 0.14, 0.035);
  }, s);
}

/** Tome seeping a faint glow between its pages. */
export function seepTome(g, col, s = 1, cover = [0.08, 0.08, 0.09]) {
  g.in(0, 0, 0, 0, () => {
    const w = 0.3, t = 0.12, d = 0.4;
    g.m('library_spine').c(cover); g.bb(0, 0.01, 0, w, 0.02, d, 0.006); g.bb(0, t - 0.01, 0, w, 0.02, d, 0.006); g.bb(-w / 2, t / 2, 0, 0.03, t, d, 0.01);
    g.c(1).m('pages').c(0.36, 0.34, 0.3); g.bx(-w / 2, 0.02, -d / 2 + 0.01, w / 2 - 0.012, t - 0.02, d / 2 - 0.01, 'yY');
    g.m('library_ember').c(col[0] * 0.8, col[1] * 0.8, col[2] * 0.8);
    for (const y of [0.045, 0.062, 0.08]) g.bx(-w / 2 + 0.03, y, -d / 2 + 0.008, w / 2 - 0.01, y + 0.005, d / 2 - 0.008, 'yYx');
    // sigil
    g.in(0.01, t + 0.002, 0, [-PI / 2, 0, 0], () => { ring2(g, 0, 0, 0.09, 0.008, 0.004, 0, 20); bar2(g, starPts(0, 0, 0.035, 0.085, 5, PI / 2), 0.007, 0.004, 0, true); });
    g.c(1).m(IRON); g.bx(-w / 2 - 0.02, -0.003, -0.14, w / 2 + 0.008, t + 0.008, -0.11, 'y'); g.bx(-w / 2 - 0.02, -0.003, 0.11, w / 2 + 0.008, t + 0.008, 0.14, 'y');
  }, s);
}

/** Bone-spined grimoire. */
export function boneTome(g, s = 1) {
  g.in(0, 0, 0, 0, () => {
    tome(g, 0.3, 0.1, 0.4, [0.12, 0.05, 0.05], { metal: 'bone', pageCol: [0.55, 0.45, 0.35] });
    g.m('bone').c(0.8);
    for (let i = 0; i < 7; i++) g.ball(-0.165, 0.05, -0.17 + i * 0.057, 0.03, 6, 1.3, 0.8, 0.7);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) g.tube(curve(5, (t) => [-0.12 + t * 0.22, 0.105 + Math.sin(t * PI) * 0.02, k * (0.03 + i * 0.035) + k * t * 0.02]), 0.008, { seg: 4 });
    g.c(1);
  }, s);
}

/** Upright chained folio on a shelf, fore-edge out (as in chained libraries), chain ring at the fore-edge. */
export function chainedFolio(g, x, y, zf, t, h, d, col) {
  g.m('library_spine').c(col);
  g.bx(x, y, zf - d, x + 0.012, y + h, zf, 'yz'); g.bx(x + t - 0.012, y, zf - d, x + t, y + h, zf, 'yz');
  g.c(1).m('pages').c(0.36, 0.33, 0.29); g.bx(x + 0.012, y + 0.008, zf - d, x + t - 0.012, y + h - 0.01, zf - 0.012, 'yzxX'); g.c(1);
  g.m(IRON); g.bx(x + t - 0.016, y + h - 0.09, zf - 0.05, x + t + 0.004, y + h - 0.04, zf + 0.012);
  g.bx(x - 0.003, y + h * 0.45, zf - 0.06, x + t + 0.003, y + h * 0.45 + 0.03, zf + 0.006, 'z');
}

/** Row of chained folios with a rod along the shelf front. */
export function chainedRow(g, x0, x1, y, zf, h, R, o = {}) {
  const rodY = y + h + 0.0, rodZ = zf + 0.07;
  g.m(IRON); g.rod([x0, rodY - 0.02, rodZ], [x1, rodY - 0.02, rodZ], 0.012, 0.012, 6);
  let x = x0 + 0.04, i = 0;
  while (x < x1 - 0.12) {
    const t = 0.07 + R() * 0.05, bh = h * (0.72 + R() * 0.2);
    if (R() < 0.12) { x += 0.12; continue; }
    const lean = R() < 0.15 ? 0.12 : 0;
    g.in(x, y, 0, [0, 0, -lean], () => chainedFolio(g, 0, 0, zf, t, bh, 0.26, R.pick(DARK_SPINES)));
    const ax = x + t + Math.sin(lean) * bh, ay = y + bh - 0.06;
    if (o.lo) { g.m(IRON); g.sag([ax, ay, zf], [ax + 0.03, rodY - 0.02, rodZ], 0.12, 0.008, 4, 3); }
    else chainPath(g, curve(6, (u) => [lerp(ax, ax + 0.04, u), lerp(ay, rodY - 0.02, u) - 0.16 * Math.sin(u * PI), lerp(zf + 0.01, rodZ, Math.min(1, u * 2))]), 0.045);
    x += t + 0.012 + R() * 0.03 + lean * 0.3; i++;
  }
}

/** Wrought-iron grille panel in XY. */
export function grille(g, x0, x1, y0, y1, z, o = {}) {
  g.m(IRON);
  const sp = o.sp || 0.13, n = Math.max(2, Math.round((x1 - x0) / sp)), w = (x1 - x0) / n, f = o.f || 0.04;
  g.bx(x0, y0, z - f / 2, x0 + f, y1, z + f / 2); g.bx(x1 - f, y0, z - f / 2, x1, y1, z + f / 2);
  g.bx(x0, y0, z - f / 2, x1, y0 + f, z + f / 2); g.bx(x0, y1 - f, z - f / 2, x1, y1, z + f / 2);
  const mids = o.mids || [lerp(y0, y1, 0.5)];
  for (const m of mids) g.bx(x0, m - 0.02, z - 0.025, x1, m + 0.02, z + 0.025, 'xX');
  for (let i = 1; i < n; i++) { const x = x0 + i * w; g.bx(x - 0.009, y0 + f, z - 0.009, x + 0.009, y1 - f, z + 0.009, 'yY'); }
  if (o.fancy !== false) {
    // band of rings under the top rail and spear tips
    const t = tmpl('gring' + w.toFixed(3), (q) => { q.m(IRON); ring2(q, 0, 0, w * 0.46, 0.014, 0.016, 0, 8); });
    const yb = y1 - f - w * 0.5;
    g.bx(x0, yb - w * 0.5 - 0.03, z - 0.02, x1, yb - w * 0.5, z + 0.02, 'xX');
    for (let i = 0; i < n; i++) put(g, t, x0 + (i + 0.5) * w, yb, z);
    if (o.spikes) { const s = tmpl('spike', (q) => { q.m(IRON); q.lathe([[0.012, 0], [0.012, 0.08], [0.035, 0.12], [0, 0.26]], { seg: 4, flat: true }); }); for (let i = 0; i <= n; i += 1) put(g, s, x0 + i * w, y1, z); }
  }
}

/** Domed birdcage-like iron cage standing on y=0. */
export function cage(g, r, h, o = {}) {
  g.m(IRON);
  const n = o.n || 14, body = h - r;
  g.c(0.5); g.lathe([[0, -0.04], [r * 0.6, -0.03], [r + 0.03, 0], [r + 0.03, 0.05], [r, 0.06], [0, 0.06]], { seg: n }); g.c(1);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a); g.tube([[c * r, 0.05, s * r], [c * r, body, s * r], ...curve(5, (t) => [c * r * Math.cos(t * 1.5), body + r * Math.sin(t * 1.5), s * r * Math.cos(t * 1.5)]).slice(1)], 0.009, { seg: 4 }); }
  for (const y of [body * 0.5, body]) g.torus(0, y, 0, r, 0.012, n * 2 > 24 ? 20 : n * 2, 3);
  g.lathe([[0.05, h - 0.02], [0.03, h + 0.06], [0, h + 0.08]], { seg: 6 });
  g.in(0, h + 0.12, 0, [PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.05, 0.01, 10, 4));
}

// angular futhark-like glyphs in a unit cell (x -0.5..0.5, y -1..1)
const GLYPHS = [
  [[0, -1, 0, 1], [0, 0.9, 0.5, 0.4], [0, 0.3, 0.5, -0.2]],
  [[-0.4, -1, -0.4, 1], [-0.4, 1, 0.4, 0.4], [0.4, 0.4, 0.4, -1]],
  [[-0.3, -1, -0.3, 1], [-0.3, 0.5, 0.4, 0], [0.4, 0, -0.3, -0.5]],
  [[0, -1, 0, 1], [0, 1, -0.5, 0.4], [0, 1, 0.5, 0.4]],
  [[-0.4, -1, 0.4, 1], [0.4, -1, -0.4, 1]],
  [[0, -1, 0, 1], [-0.45, 0.5, 0.45, -0.3]],
  [[-0.4, -1, -0.4, 1], [0.4, -1, 0.4, 1], [-0.4, 1, 0.4, 0.2], [0.4, 1, -0.4, 0.2]],
  [[0, 1, 0.45, 0.3], [0.45, 0.3, -0.4, -1], [0, 1, -0.45, 0.3], [-0.45, 0.3, 0.4, -1]],
  [[0, -1, 0, 1], [0, 0.1, -0.5, 0.9], [0, 0.1, 0.5, 0.9]],
  [[0.3, 1, -0.3, 0.3], [-0.3, 0.3, 0.3, -0.3], [0.3, -0.3, -0.3, -1]],
];
/** Flat rune in the local XY plane. */
export function rune(g, i, x, y, z, s, w = s * 0.12) {
  for (const [a, b, c, d] of GLYPHS[((i % GLYPHS.length) + GLYPHS.length) % GLYPHS.length]) {
    const ax = x + a * s, ay = y + b * s, bx = x + c * s, by = y + d * s, l = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / l) * w * 0.5, ny = ((bx - ax) / l) * w * 0.5;
    g.face([ax + nx, ay + ny, z], [bx + nx, by + ny, z], [bx - nx, by - ny, z], [ax - nx, ay - ny, z], [0, 0, 1]);
  }
}

/** Iron-bound chest with chains, centred on the floor. */
export function chest(g, w = 1.1, h = 0.6, d = 0.6) {
  const hw = w / 2, hd = d / 2, bh = h * 0.7;
  g.m(EBON2); g.bmm(-hw, 0.05, -hd, hw, bh, hd, 0.015, { skip: 'y' });
  const lid = curve(8, (t) => [Math.cos(t * PI) * hd, bh + Math.sin(t * PI) * (h - bh)]);
  g.in(0, 0, 0, PI / 2, () => g.prism(lid, -hw, hw));
  g.m(IRON);
  for (const x of [-hw + 0.08, -hw * 0.4, hw * 0.4, hw - 0.08]) {
    g.bx(x - 0.03, 0.04, -hd - 0.012, x + 0.03, bh, hd + 0.012, 'yY');
    g.tube(lid.map(([a, b]) => [x, b + 0.008, -a * 1.03]), 0.018, { seg: 4 });
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) g.bx(i * (hw - 0.06) - 0.06, 0, j * (hd - 0.06) - 0.06, i * (hw - 0.06) + 0.06, 0.06, j * (hd - 0.06) + 0.06, 'y');
  g.bx(-0.07, bh - 0.16, hd, 0.07, bh + 0.04, hd + 0.02);
  padlock(g, 0, bh - 0.08, hd + 0.05, 1.2);
  chainPath(g, [[-hw - 0.03, 0.02, 0.1], [-hw - 0.02, bh, 0.05], [-hw + 0.1, h - 0.02, 0.02], [hw - 0.1, h - 0.02, -0.02], [hw + 0.02, bh, -0.05], [hw + 0.03, 0.02, -0.1]], 0.07);
}

/** Wrought iron candle tree. Returns nothing; flame points in TREE. */
export function candleTree(g) {
  g.m(IRON);
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => g.tube(curve(6, (t) => [0, 0.4 * (1 - t) ** 2 + 0.02, 0.3 * t]), (t) => 0.03 - t * 0.012, { seg: 5 }));
  g.lathe([[0.05, 0.3], [0.07, 0.4], [0.03, 0.5], [0.025, 1.0], [0.055, 1.05], [0.025, 1.1], [0.022, 1.5], [0.09, 1.56], [0, 1.56]], { seg: 8 });
  g.tube(curve(14, (t) => [Math.cos(t * 14) * 0.03, 0.5 + t * 0.5, Math.sin(t * 14) * 0.03]), 0.01, { seg: 3 });
  for (let i = 1; i < TREE.length; i++) {
    const [x, y, z] = TREE[i];
    g.tube(curve(6, (t) => [x * t, 1.25 - 0.12 * Math.sin(t * PI) + (y - 0.2 - 1.25) * t, z * t]), 0.014, { seg: 4 });
    g.lathe([[0.01, y - 0.22], [0.07, y - 0.18], [0, y - 0.18]], { x, z, seg: 8 });
  }
  g.m('library_wax');
  TREE.forEach(([x, y, z], i) => { const b = i ? y - 0.18 : 1.56; g.lathe([[0.05, b], [0.035, b + 0.03], [0.033, y], [0, y - 0.01]], { x, z, seg: 8 }); });
}
export const TREE = [[0, 1.82, 0], [0.3, 1.62, 0], [-0.15, 1.56, 0.26], [-0.15, 1.68, -0.26]];
