// Furniture and clutter of the Divination classroom.
import { TAU, PI, clamp, lerp, curve, smooth, wrap, finial, limb, scrollLeg, panel, wrapMould, tassel, roundCloth, cloth, books, stampOf, put, mulc, mixc } from './util.js';

const WOOD = 'mahogany', BRASS = 'towers_brass', GILT = 'towers_gilt';

export const CHINTZ = [[0.9, 0.7, 0.62], [0.85, 0.72, 0.5], [0.62, 0.36, 0.36], [0.55, 0.62, 0.5], [0.9, 0.82, 0.7], [0.5, 0.22, 0.22]];
export const JEWEL = [[0.5, 0.07, 0.07], [0.6, 0.36, 0.1], [0.36, 0.1, 0.2], [0.12, 0.26, 0.24], [0.55, 0.2, 0.1], [0.42, 0.26, 0.12], [0.3, 0.08, 0.1]];
export const CHINA = [[1, 0.72, 0.75], [0.7, 0.8, 1], [1, 0.95, 0.85], [0.75, 0.95, 0.8], [1, 0.85, 0.6]];

// ------------------------------------------------------------------ soft shapes
/** Superellipsoid cushion with optional tufting. */
export function pillow(g, cx, cy, cz, sx, sy, sz, o = {}) {
  const e = o.e ?? 0.45, nu = o.nu || 16, nv = o.nv || 8;
  const f = (v, k) => Math.sign(v) * Math.abs(v) ** k;
  return g.surf(nu, nv, (u, v) => {
    const a = u * TAU, b = (v - 0.5) * PI;
    const cb = f(Math.cos(b), o.ev ?? e);
    let x = cb * f(Math.cos(a), e) * sx / 2, y = f(Math.sin(b), o.ev ?? e) * sy / 2, z = -cb * f(Math.sin(a), e) * sz / 2;
    return [cx + x, cy + y, cz + z];
  }, { wrap: true, su: (sx + sz) * 2, sv: sy + Math.min(sx, sz), uv: o.uv || (o.box ? (u, v, p) => [p[0] + p[2] * 0.8, p[1] + p[2] * 0.6] : undefined), onVertex: o.onVertex, ao: o.ao });
}

/** Square scatter cushion lying in XZ (or rotate). */
export function cushion(g, s = 0.45, t = 0.14) {
  const n = 6;
  for (const side of [1, -1]) g.surf(n, n, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, k = Math.max(0, (1 - a * a) * (1 - b * b)); return [a * s / 2 * (0.92 + 0.08 * Math.abs(b)), side * t / 2 * Math.pow(k, 0.6), b * s / 2 * (0.92 + 0.08 * Math.abs(a))]; }, { facing: [0, side, 0], su: s, sv: s });
}

// ------------------------------------------------------------------ seating
function chintzChair(g, wing) {
  const lo = g.lod > 0;
  // skirted base
  g.m('towers_chintz').tintable(true);
  const W = 0.36, D = 0.34;
  // pleated skirt
  g.surf(lo ? 12 : 40, 2, (u, v) => { const a = u * TAU, c = Math.cos(a), s = -Math.sin(a), f = (q) => Math.sign(q) * Math.abs(q) ** 0.35; const pl = (lo ? 0 : 0.012 * Math.sin(a * 20)) * (1 - v) + (1 - v) * 0.02; return [f(c) * (W + pl), 0.04 + v * 0.3, f(s) * (D + pl)]; }, { wrap: true, su: 2.6, sv: 0.3, ao: (u, v) => 0.7 + 0.3 * v });
  pillow(g, 0, 0.33, 0, W * 2, 0.14, D * 2, { nu: lo ? 8 : 16, nv: lo ? 4 : 6, e: 0.35, box: true });
  // seat cushion
  pillow(g, 0, 0.42, 0.06, 0.5, 0.14, 0.56, { nu: lo ? 8 : 16, nv: lo ? 4 : 8, e: 0.4, ev: 0.6, uv: (u, v, p) => [p[0] * 0.9 + p[1] * 0.8, p[2] * 0.9 - p[1] * 0.8] });
  // back
  g.in(0, 0.36, -0.25, [-0.16, 0, 0], () => {
    const H = wing ? 0.78 : 0.62;
    g.surf(lo ? 8 : 18, lo ? 4 : 10, (u, v) => {
      const a = u * TAU, c = Math.cos(a), s = -Math.sin(a), f = (q) => Math.sign(q) * Math.abs(q) ** 0.5;
      const topK = v > 0.7 ? Math.sqrt(Math.max(0, 1 - ((v - 0.7) / 0.3) ** 2)) : 1;
      const hw = (0.33 + 0.04 * Math.sin(v * PI)) * (0.25 + 0.75 * topK) , hd = 0.1 * (0.3 + 0.7 * topK) * (1 + 0.2 * Math.sin(v * PI));
      const x = f(c) * hw; return [x, v * H, f(s) * hd + 0.06 * (x / 0.37) ** 2];
    }, { wrap: true, uv: (u, v, p) => [p[0] + p[2] * 0.7, p[1] - p[2] * 0.5] });
    if (wing) for (const s of [-1, 1]) g.in(s * 0.33, 0.42, 0.12, s * -0.35, () => pillow(g, 0, 0, 0, 0.1, 0.42, 0.3, { nu: lo ? 6 : 10, nv: lo ? 4 : 6, e: 0.7, ev: 0.7, uv: (u, v, p) => [p[2] + p[0], p[1]] }));
  });
  // rolled arms
  for (const s of [-1, 1]) {
    pillow(g, s * 0.3, 0.46, 0.02, 0.14, 0.3, 0.62, { nu: lo ? 6 : 12, nv: lo ? 4 : 6, e: 0.5, uv: (u, v, p) => [p[2] + p[0] * 0.7, p[1] + p[0] * 0.5] });
    g.along([s * 0.315, 0.6, -0.26], [s * 0.325, 0.61, 0.35], (len) => g.lathe([[0.05, 0], [0.085, 0.06], [0.09, len - 0.08], [0.085, len - 0.02], [0.05, len], [0, len + 0.005]], { seg: lo ? 6 : 10, smooth: true }));
  }
  g.tintable(false);
  // antimacassar
  if (!lo) {
    g.m('linen').c(0.5, 0.45, 0.38);
    g.in(0, 0.36, -0.25, [-0.16, 0, 0], () => { const H = wing ? 0.78 : 0.62; g.surf(6, 4, (u, v) => { const x = (u - 0.5) * 0.3 * (1 - 0.3 * (1 - v) ** 3); const y = H * (0.55 + 0.4 * v); const k = v > 0.4 ? (v - 0.4) / 0.6 : 0; return [x, y + (v === 0 ? 0.015 * Math.sin(u * 30) : 0), 0.128 - k * k * 0.07 + 0.06 * (x / 0.37) ** 2]; }, { facing: [0, 0, 1] }); });
    g.c(1);
    g.m('towers_fringe'); g.surf(24, 1, (u, v) => { const a = u * TAU, f = (q) => Math.sign(q) * Math.abs(q) ** 0.35; return [f(Math.cos(a)) * (W + 0.012), 0.3 + v * 0.025, -f(Math.sin(a)) * (D + 0.012)]; }, { wrap: true });
  }
}

function pouffe(g, kind) {
  const lo = g.lod > 0;
  g.m(kind ? 'towers_paisley' : 'towers_velvet').tintable(true);
  if (kind === 0) {
    g.lathe([[0.2, 0], [0.27, 0.05], [0.3, 0.18], [0.27, 0.31], [0.18, 0.38], [0.05, 0.385], [0, 0.37]], { seg: lo ? 10 : 24, smooth: true, rmod: lo ? null : (t, v) => 1 + 0.035 * Math.cos(t * TAU * 12) * Math.sin(v * PI), ao: (t) => 0.65 + 0.35 * t });
    g.tintable(false); g.m(GILT); g.ball(0, 0.378, 0, 0.025, 6, 0.6);
    if (!lo) { g.m('towers_fringe'); g.torus(0, 0.18, 0, 0.305, 0.012, 24, 4); }
  } else {
    g.lathe([[0.25, 0.02], [0.27, 0.06], [0.27, 0.3], [0.25, 0.36], [0.15, 0.4], [0, 0.405]], { seg: lo ? 10 : 20, smooth: true, ao: (t) => 0.7 + 0.3 * t });
    g.tintable(false);
    g.m('towers_fringe'); g.lathe([[0.285, 0.0], [0.275, 0.1]], { seg: lo ? 10 : 20 }); g.torus(0, 0.31, 0, 0.27, 0.012, lo ? 10 : 20, 4);
  }
}

// ------------------------------------------------------------------ tables & tea things
export const TABLE = { r: 0.42, h: 0.66 };
function teaTable(g, kind) {
  const { r, h } = TABLE, lo = g.lod > 0;
  g.m(WOOD);
  g.lathe([[0.04, 0.1], [0.06, 0.2], [0.035, 0.35], [0.05, h - 0.04]], { seg: 8 });
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => scrollLeg(g, 0.22, 0.3, 0.022, 5));
  g.m(kind ? 'towers_brocade' : 'towers_velvet').tintable(true);
  const drop = kind ? 0.5 : 0.36;
  roundCloth(g, r, h, drop, { folds: lo ? 6 : 12, seg: lo ? 12 : 48, amp: 0.022, flare: 0.05, hem: kind ? null : (a) => 0.1 * Math.abs(Math.cos(a * 2)) ** 3 });
  g.tintable(false);
  if (!lo) {
    // lace / contrasting overcloth
    g.m(kind ? 'towers_fringe' : 'linen').c(kind ? [0.8, 0.7, 0.6] : [0.52, 0.45, 0.37]);
    if (kind) g.surf(48, 1, (u, v) => { const a = u * TAU, f = Math.sin(a * 12) * 0.75 + Math.sin(a * 6 + 1.3) * 0.25, rr = r + 0.012 + 0.05 + f * 0.022 * 1.2 + 0.004; return [Math.cos(a) * rr, h - 0.01 - drop - 0.06 + v * 0.07, -Math.sin(a) * rr]; }, { wrap: true, twoSided: true });
    else roundCloth(g, r + 0.012, h + 0.004, 0.1, { folds: 12, seg: 48, amp: 0.012, flare: 0.03, hem: (a) => 0.16 * Math.abs(Math.sin(a * 2 + 0.78)) ** 2 });
    g.c(1);
    if (!kind) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; tassel(g, Math.cos(a) * (r + 0.07), h - drop - 0.1, -Math.sin(a) * (r + 0.07), 0.7); }
  }
}

export function teacup(g, o = {}) {
  const seg = o.seg || 10;
  g.m('towers_china');
  if (o.saucer !== false) g.lathe([[0, 0.004], [0.045, 0.004], [0.072, 0.016], [0.07, 0.018], [0.04, 0.009], [0, 0.009]], { seg });
  g.tintable(true); if (o.col) g.c(o.col);
  g.lathe(o.cheap ? [[0.022, 0.01], [0.044, 0.045], [0.047, 0.068], [0.03, 0.03]] : [[0.02, 0.01], [0.024, 0.016], [0.04, 0.035], [0.047, 0.068], [0.043, 0.068], [0.034, 0.035], [0, 0.02]], { seg, smooth: true });
  g.tube([[0.043, 0.058, 0], [0.066, 0.056, 0], [0.064, 0.036, 0], [0.036, 0.03, 0]], 0.005, { seg: 3 });
  g.tintable(false); g.c(1);
  if (!o.cheap) { g.m(GILT); g.torus(0, 0.068, 0, 0.0455, 0.0025, seg, 3); }
  if (o.tea !== false) { g.m('gloss').c(0.25, 0.09, 0.02); g.disc(0, 0.056, 0, 0.042, 8); g.c(1); }
}
export function teapot(g, o = {}) {
  const seg = o.seg || 12;
  g.m('towers_china').tintable(true); if (o.col) g.c(o.col);
  g.lathe([[0, 0], [0.05, 0], [0.055, 0.012], [0.09, 0.05], [0.095, 0.09], [0.075, 0.13], [0.05, 0.145]], { seg, smooth: true });
  g.tube(smooth([[0.08, 0.06, 0], [0.13, 0.08, 0], [0.15, 0.13, 0], [0.175, 0.15, 0]], 2), (t) => 0.024 - t * 0.014, { seg: 6 });
  g.tube(smooth([[-0.075, 0.12, 0], [-0.14, 0.125, 0], [-0.14, 0.07, 0], [-0.085, 0.045, 0]], 2), 0.009, { seg: 4 });
  g.tintable(false); g.c(1);
  g.lathe([[0.052, 0.143], [0.04, 0.16], [0.012, 0.17]], { seg, smooth: true });
  g.m(GILT); g.ball(0, 0.18, 0, 0.014, 6);
  if (!o.cheap) g.torus(0, 0.145, 0, 0.052, 0.004, seg, 3);
}
export function crystalBall(g, r = 0.11, o = {}) {
  const seg = o.seg || 16;
  g.m(o.stand || BRASS);
  g.lathe([[r * 0.8, 0], [r * 0.8, r * 0.12], [r * 0.45, r * 0.3], [r * 0.5, r * 0.45], [r * 0.75, r * 0.7], [0, r * 0.6]], { seg: 10 });
  if (!o.cheap) for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => limb(g, [[0, r * 0.4, r * 0.45], [0, r * 0.75, r * 0.85], [0, r * 1.2, r * 1.03]], r * 0.09, r * 0.04, 4, 2));
  g.m('towers_orb').tintable(true); if (o.col) g.c(o.col);
  g.ball(0, r * 1.45, 0, r, seg);
  g.tintable(false); g.c(1);
}
const CARD_COLS = [[0.5, 0.08, 0.06], [0.1, 0.14, 0.35], [0.55, 0.4, 0.12], [0.12, 0.28, 0.18], [0.3, 0.12, 0.3]];
export function card(g, x, y, z, yaw, R, up = true) {
  g.in(x, y, z, yaw, () => {
    const w = 0.036, d = 0.062;
    g.m('parchment').c(1, 0.95, 0.85); g.hrect(-w, -d, w, d, 0);
    g.m('paint').c(R.pick(CARD_COLS)); g.hrect(-w + 0.006, -d + 0.006, w - 0.006, d - 0.006, 0.0012);
    g.c(0.85, 0.65, 0.25); if (up) g.face([0, 0.0024, 0.035], [0.02, 0.0024, 0], [0, 0.0024, -0.035], [-0.02, 0.0024, 0], [0, 1, 0]); else g.hrect(-0.012, -0.03, 0.012, 0.03, 0.0024);
    g.c(1);
  });
}
export function deck(g, x, y, z, yaw, R, n = 1) {
  g.in(x, y, z, yaw, () => { const h = 0.025 * n; g.m('pages').c(0.9).bx(-0.036, 0, -0.062, 0.036, h, 0.062, 'yY'); g.c(1); card(g, 0, h, 0, 0, R, false); });
}
export function cardSpread(g, x, y, z, yaw, R) {
  g.in(x, y, z, yaw, () => { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.28; card(g, Math.sin(a) * 0.22, 0.001 + i * 0.003, -Math.cos(a) * 0.22 + 0.2, -a, R); } });
}

// ------------------------------------------------------------------ lamps with scarves
/** Lamp shade with a fringed scarf thrown over it. Origin at shade centre-bottom. */
export function scarfShade(g, r = 0.2, h = 0.26, col = [1, 0.3, 0.18], col2 = [0.9, 0.5, 0.15], o = {}) {
  const seg = o.seg || 24, ph = o.ph || 0.7;
  const prof = (k) => r * lerp(0.5, 1, Math.pow(k, 0.75)) + r * 0.06 * Math.sin(k * PI); // k: 0 top .. 1 bottom
  const pleat = (a) => 1 + 0.025 * Math.cos(a * 12);
  const S = (u, v, grow = 0) => { const a = u * TAU, k = 1 - v, rr = prof(k) * pleat(a) + grow; return [Math.cos(a) * rr, h * v, -Math.sin(a) * rr]; };
  g.m('towers_shade');
  g.surf(seg, 4, (u, v) => S(u, v), { wrap: true, twoSided: true, su: r * 6, sv: h, onVertex: (q, u, v) => q.c(mulc(col, 0.55 + 0.6 * Math.sin(clamp(v * 0.9 + 0.1, 0, 1) * PI))) });
  // braid at both rims
  g.m('towers_fringe').c(0.7, 0.5, 0.35);
  g.torus(0, 0.005, 0, r * 1.01, r * 0.035, seg, 3); g.torus(0, h, 0, r * 0.51, r * 0.035, 12, 3);
  // scarf: a square cloth dropped off-centre, two long corners and one short
  const tail = o.tail ?? 0.9;
  const lenAt = (a) => {
    const c1 = Math.max(0, Math.cos(a - ph)) ** 3, c2 = Math.max(0, Math.cos(a - ph - 2.3)) ** 4, c3 = Math.max(0, Math.cos(a - ph + 2.0)) ** 5;
    return h * (0.62 + tail * (1.1 * c1 + 0.85 * c2 + 0.55 * c3)) + h * 0.04 * Math.sin(a * 9 + ph);
  };
  const fold = (a, s) => Math.sin(a * 14 + ph + s * 6) * 0.7 + Math.sin(a * 23 - ph) * 0.3;
  const Q = (u, v) => {
    const a = u * TAU, s = v * lenAt(a), k = Math.min(1, s / h), below = Math.max(0, s - h);
    const rr = prof(k) + r * 0.07 + below * 0.18 + r * 0.05 * fold(a, s) * Math.min(1, s / (h * 0.6)) + (below > 0 ? r * 0.03 * fold(a, s) : 0);
    return [Math.cos(a) * rr, h + 0.01 - s, -Math.sin(a) * rr];
  };
  const nu = seg * 2;
  g.m('towers_shade2');
  g.surf(nu, 8, (u, v) => Q(u, 1 - v), { wrap: true, twoSided: true, uv: (u, v) => [u * r * 6, (1 - v) * lenAt(u * TAU)],
    onVertex: (q, u, v) => { const a = u * TAU, s = (1 - v) * lenAt(a), k = s / h; const glow = 0.35 + 0.85 * Math.exp(-(((k - 0.6) / 0.45) ** 2)); const border = v < 0.14; q.c(mulc(border ? col2 : mixc(col, col2, 0.35), glow * (0.8 + 0.2 * fold(a, s)))); } });
  g.m('towers_fringe').c(0.75, 0.55, 0.38);
  g.surf(nu, 1, (u, v) => { const p = Q(u, 1); return [p[0] * 1.01, p[1] - (1 - v) * r * 0.2, p[2] * 1.01]; }, { wrap: true, twoSided: true, su: 2, sv: 0.05 });
  g.c(1);
  for (const a of [ph, ph + 2.3]) { const p = Q((((a / TAU) % 1) + 1) % 1, 1); tassel(g, p[0], p[1] - r * 0.1, p[2], r * 2.6); }
}
export const LAMP_COLS = [[[1, 0.2, 0.06], [1, 0.42, 0.1]], [[1, 0.28, 0.08], [0.75, 0.08, 0.06]], [[1, 0.36, 0.1], [0.85, 0.12, 0.05]], [[0.9, 0.14, 0.08], [1, 0.45, 0.14]]];

function floorLamp(g, k) {
  g.m(BRASS);
  g.lathe([[0.17, 0], [0.17, 0.02], [0.1, 0.05], [0.04, 0.1], [0.02, 0.2], [0.016, 0.7], [0.035, 0.75], [0.016, 0.8], [0.014, 1.5]], { seg: 10 });
  const [c1, c2] = LAMP_COLS[k % 4];
  g.in(0, 1.32, 0, 0, () => scarfShade(g, 0.24, 0.3, c1, c2, { ph: k * 1.3 }));
  g.m(BRASS); finial(g, 0, 1.62, 0, 0.08, 0.02, 6);
}
function tableLamp(g, k) {
  g.m('towers_china').c(k ? [0.5, 0.6, 0.8] : [0.8, 0.5, 0.5]);
  g.lathe([[0.05, 0], [0.06, 0.02], [0.08, 0.09], [0.05, 0.17], [0.02, 0.2]], { seg: 10, smooth: true }); g.c(1);
  g.m(BRASS); g.cyl(0, 0.2, 0, 0.01, 0.01, 0.15, 5);
  const [c1, c2] = LAMP_COLS[(k + 1) % 4];
  g.in(0, 0.24, 0, 0, () => scarfShade(g, 0.13, 0.16, c1, c2, { ph: k * 2, seg: 16, tail: 0.6 }));
}
/** Pendant lamp: brass oil font under a scarved shade. Origin at the bottom of the shade. */
export function hangingLamp(g, k) {
  const [c1, c2] = LAMP_COLS[k % 4];
  g.m(BRASS);
  g.lathe([[0, -0.2], [0.02, -0.17], [0.015, -0.14], [0.07, -0.1], [0.09, -0.05], [0.07, -0.01], [0.03, 0.02], [0.025, 0.3]], { seg: 12, smooth: true });
  g.lathe([[0.1, 0.27], [0.11, 0.29], [0.06, 0.33], [0.03, 0.38], [0.04, 0.41], [0.012, 0.45], [0.01, 0.58]], { seg: 10 });
  g.in(0, 0, 0, k * 1.3, () => scarfShade(g, 0.23, 0.28, c1, c2, { ph: k * 0.9 + 0.4, tail: 0.75 }));
  tassel(g, 0, -0.19, 0, 0.9);
}

// ------------------------------------------------------------------ hearth & kettle
export function kettle(g) {
  g.m('towers_copper');
  g.lathe([[0, 0], [0.13, 0], [0.17, 0.04], [0.185, 0.1], [0.16, 0.17], [0.1, 0.22], [0.085, 0.23]], { seg: 20, smooth: true });
  g.lathe([[0.09, 0.228], [0.07, 0.255], [0.02, 0.27]], { seg: 16, smooth: true });
  g.tube(smooth([[0.15, 0.08, 0], [0.23, 0.12, 0], [0.26, 0.2, 0], [0.31, 0.25, 0]], 3), (t) => 0.045 - t * 0.027, { seg: 8 });
  g.m(BRASS); g.ball(0, 0.285, 0, 0.022, 8); g.torus(0, 0.23, 0, 0.088, 0.008, 16, 4); g.torus(0, 0.1, 0, 0.186, 0.006, 20, 3);
  for (const s of [-1, 1]) g.bb(0, 0.22, s * 0.12, 0.03, 0.06, 0.015, 0.004);
  g.m('towers_iron'); g.tube(curve(10, (t) => [0, 0.24 + Math.sin(t * PI) * 0.2, Math.cos(t * PI) * 0.125]), 0.009, { seg: 5 });
  g.m(WOOD); g.rod([0, 0.44, -0.05], [0, 0.44, 0.05], 0.016, 0.016, 6);
}

export function censer(g) {
  g.m(BRASS);
  g.lathe([[0.05, 0], [0.05, 0.01], [0.02, 0.04], [0.07, 0.08], [0.08, 0.12], [0.07, 0.13]], { seg: 10 });
  g.m('towers_ember').c(1, 0.35, 0.08); g.cyl(0, 0.125, 0, 0.065, 0.05, 0.04, 8); g.c(1);
  g.m(BRASS); g.lathe([[0.075, 0.13], [0.07, 0.14]], { seg: 10 }); g.lathe([[0.055, 0.165], [0.03, 0.2], [0.01, 0.22], [0, 0.26]], { seg: 10 });
  for (let i = 0; i < 6; i++) g.rod([Math.cos(i) * 0.07, 0.13, Math.sin(i) * 0.07], [Math.cos(i) * 0.052, 0.17, Math.sin(i) * 0.052], 0.006, 0.006, 3, false);
}

// ------------------------------------------------------------------ crammed dresser
/** Dresser crammed with cups, cards, balls. Back at z=0. */
export function dresser(g, w, h, R, o = {}) {
  const d = 0.45, ud = 0.3, b = 0.85, hw = w / 2;
  const cupS = [0, 1, 2, 3, 4].map((i) => stampOf('dcup' + i, (q) => teacup(q, { seg: 7, cheap: true, tea: false, col: CHINA[i] })));
  const cupN = [0, 1, 2].map((i) => stampOf('dcupn' + i, (q) => teacup(q, { seg: 7, cheap: true, tea: false, saucer: false, col: CHINA[i + 1] })));
  const potS = [0, 2, 3].map((i) => stampOf('dpot' + i, (q) => teapot(q, { seg: 9, cheap: true, col: CHINA[i] })));
  const ballS = [0, 1, 2].map((i) => stampOf('dball' + i, (q) => crystalBall(q, 0.075, { seg: 10, cheap: true, col: [[0.5, 0.55, 0.7], [0.7, 0.55, 0.6], [0.6, 0.65, 0.6]][i] })));
  const saucS = stampOf('dsauc', (q) => { q.m('towers_china').c(1, 0.9, 0.9); for (let i = 0; i < 6; i++) q.lathe([[0.04, i * 0.014], [0.072, i * 0.014 + 0.014], [0.04, i * 0.014 + 0.012]], { seg: 8 }); });
  const plateS = [0, 1].map((i) => stampOf('dplate' + i, (q) => { q.m('towers_china').c(CHINA[i * 2]); q.lathe([[0, 0], [0.07, 0], [0.11, 0.015], [0.07, 0.008], [0, 0.008]], { seg: 12 }); q.m(GILT); q.torus(0, 0.012, 0, 0.09, 0.004, 12, 3); }));
  const tinS = stampOf('dtin', (q) => { q.m('gloss'); q.cyl(0, 0, 0, 0.05, 0.05, 0.13, 8); q.m(GILT); q.cyl(0, 0.12, 0, 0.053, 0.053, 0.025, 8); });

  g.m(WOOD);
  g.bmm(-hw, 0, 0, hw, 0.1, d + 0.02, 0.015, { skip: 'y' });
  g.bmm(-hw + 0.02, 0.1, 0, hw - 0.02, b - 0.04, d - 0.02, 0.012, { skip: 'y' });
  g.bmm(-hw - 0.03, b - 0.04, 0, hw + 0.03, b, d + 0.04, 0.012);
  const nd = Math.max(2, Math.round(w / 0.55));
  for (let i = 0; i < nd; i++) { const cx = -hw + (w / nd) * (i + 0.5); g.m(WOOD); panel(g, cx, 0.38, d - 0.02, w / nd - 0.08, 0.46); g.bb(cx, 0.71, d - 0.01, w / nd - 0.08, 0.13, 0.025, 0.008); g.m(BRASS); g.ball(cx, 0.71, d + 0.015, 0.016, 6); g.ball(cx + (i % 2 ? -1 : 1) * (w / nd / 2 - 0.1), 0.45, d + 0.02, 0.016, 6); }
  // upper
  g.m('towers_brocade').c(0.3, 0.16, 0.12).ao(0.7); g.vrect(-hw, b, hw, h, 0.02); g.ao(1).c(1);
  g.m(WOOD);
  for (const s of [-1, 1]) g.in(s * (hw - 0.02), 0, 0, -PI / 2, () => g.prism([[0, b], [ud + 0.08, b], [ud + 0.08, b + 0.12], [ud, b + 0.25], [ud, h], [0, h]], -0.02, 0.02));
  const ns = Math.max(2, Math.round((h - b) / 0.36)), sh = (h - b) / ns;
  for (let j = 1; j <= ns; j++) { const y = b + j * sh; g.m(WOOD); g.bx(-hw + 0.03, y - 0.025, 0.02, hw - 0.03, y, ud, 'z'); g.m('towers_fringe').c(0.8, 0.5, 0.4); if (j < ns) g.vrect(-hw + 0.04, y - 0.05, hw - 0.04, y - 0.02, ud + 0.002); g.c(1); }
  g.m(WOOD); wrapMould(g, hw, 0, ud, h, 'cornice', 0.07, 0.12); g.bx(-hw, h, 0, hw, h + 0.12, ud, 'yz');
  // scalloped pelmet
  const nsc = Math.round(w / 0.3);
  g.prism([[-hw, h], ...curve(nsc * 4, (t) => [lerp(-hw, hw, t), h - 0.06 - 0.04 * Math.abs(Math.sin(t * PI * nsc))]), [hw, h]], ud - 0.01, ud + 0.01);
  g.prism(curve(10, (t) => [lerp(-hw * 0.6, hw * 0.6, t), h + 0.12 + 0.16 * Math.sin(t * PI) ** 2]), ud - 0.06, ud - 0.02);

  for (let j = 0; j < ns; j++) {
    const y = b + j * sh, zc = j === 0 ? 0.2 : 0.16;
    let x = -hw + 0.1;
    const theme = (j + (o.seed || 0)) % 4;
    if (j === 0 && o.clearTop) continue;
    while (x < hw - 0.12) {
      const r = R();
      const kind = r < 0.55 ? theme : (R() * 6) | 0;
      if (kind === 0 || kind === 4) { // cups, some stacked
        const n = 2 + ((R() * 3) | 0);
        for (let i = 0; i < n && x < hw - 0.1; i++) { put(g, R.pick(cupS), x + 0.05, y, zc + 0.04 + (R() - 0.5) * 0.05, R() * TAU, 1.15); if (R() < 0.35) put(g, R.pick(cupN), x + 0.05, y + 0.05, zc + 0.04, R() * TAU, 1.1); if (j > 0 && R() < 0.5) put(g, R.pick(cupS), x + 0.08, y, zc - 0.08, R() * TAU, 1.1); x += 0.16; }
      } else if (kind === 1) { // cards and decks
        const n = 2 + ((R() * 3) | 0);
        for (let i = 0; i < n && x < hw - 0.12; i++) { let yy = y; const m = 1 + ((R() * 4) | 0); for (let k = 0; k < m; k++) { deck(g, x + 0.06, yy, zc + 0.03, PI / 2 + (R() - 0.5) * 0.5, R, 1 + R()); yy += 0.04; } x += 0.15; }
        if (x < hw - 0.3 && R() < 0.7) { for (let i = 0; i < 4; i++) g.in(x + 0.05 + i * 0.05, y + 0.06, zc - 0.02 + i * 0.004, 0, () => g.in(0, 0, 0, [PI / 2 - 0.25, 0, (i - 1.5) * 0.2], () => card(g, 0, 0, 0, 0, R))); x += 0.28; }
      } else if (kind === 2) { // crystal balls
        const n = 1 + ((R() * 3) | 0);
        for (let i = 0; i < n && x < hw - 0.14; i++) { const s = 0.8 + R() * 0.5; put(g, R.pick(ballS), x + 0.08 * s, y, zc + 0.02, R() * 3, s); x += 0.19 * s; }
      } else if (kind === 3) { // books
        const len = Math.min(0.3 + R() * 0.4, hw - 0.08 - x); if (len > 0.1) books(g, x, x + len, y, zc + 0.1, Math.min(0.27, sh - 0.06), { fine: j < 3 }); x += len + 0.03;
      } else {
        const q = R();
        if (q < 0.35 && x < hw - 0.35) { put(g, R.pick(potS), x + 0.15, y, zc + 0.03, (R() - 0.5) * 1.2 + (R() < 0.5 ? PI : 0), 1); x += 0.34; }
        else if (q < 0.6) { put(g, saucS, x + 0.07, y, zc + 0.03, 0, 1.1); x += 0.17; }
        else if (q < 0.8 && x < hw - 0.28) { put(g, R.pick(plateS), x + 0.12, y + 0.11, 0.07, [PI / 2 - 0.2, 0, 0], 1.05); x += 0.25; }
        else { put(g, tinS, x + 0.06, y, zc, 0, 0.9 + R() * 0.4, R.pick(JEWEL).map((v) => v * 1.3)); x += 0.13; }
      }
    }
    // cups hanging from hooks under the shelf above
    if (j > 0 && j < ns - 1 && theme === 0) for (let hx = -hw + 0.2; hx < hw - 0.15; hx += 0.22) put(g, R.pick(cupN), hx, y + sh - 0.13, ud + 0.03, [0, 0, PI * 0.75], 1.1);
  }
  return h + 0.12;
}

export function registerDivProps(K) {
  K.def('towers_chintz_a', (g) => chintzChair(g, false), { size: [0.8, 1.0, 0.78], solid: { w: 0.72, d: 0.7, h: 0.9 }, seat: { kind: 'chair', h: 0.47, z: 0.05 } });
  K.def('towers_chintz_b', (g) => chintzChair(g, true), { size: [0.8, 1.15, 0.78], solid: { w: 0.72, d: 0.7, h: 1.0 }, seat: { kind: 'chair', h: 0.47, z: 0.05 } });
  K.def('towers_pouf_a', (g) => pouffe(g, 0), { size: [0.6, 0.4, 0.6], solid: { r: 0.28, h: 0.42 }, seat: { kind: 'stool', h: 0.38 } });
  K.def('towers_pouf_b', (g) => pouffe(g, 1), { size: [0.56, 0.4, 0.56], solid: { r: 0.27, h: 0.42 }, seat: { kind: 'stool', h: 0.4 } });
  K.def('towers_teatable_a', (g) => teaTable(g, 0), { size: [0.95, 0.66, 0.95], solid: { r: 0.43, h: 0.66 } });
  K.def('towers_teatable_b', (g) => teaTable(g, 1), { size: [0.95, 0.66, 0.95], solid: { r: 0.43, h: 0.66 } });
  K.def('towers_teacup', (g) => teacup(g), { size: [0.15, 0.07, 0.15], color: [0.9, 0.8, 0.8], dist: 30 });
  K.def('towers_teapot', (g) => teapot(g), { size: [0.3, 0.19, 0.2], color: [0.9, 0.8, 0.8], dist: 30 });
  K.def('towers_ball', (g) => crystalBall(g), { size: [0.22, 0.27, 0.22], color: [0.7, 0.75, 0.9], dist: 30 });
  K.def('towers_cushion', (g) => { g.m('towers_paisley').tintable(true); g.in(0, 0.07, 0, 0, () => cushion(g)); g.tintable(false); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) tassel(g, a * 0.22, 0.08, b * 0.22, 0.5); }, { size: [0.45, 0.14, 0.45], kind: 'prop' });
  for (let k = 0; k < 2; k++) {
    K.def('towers_flamp' + k, (g) => floorLamp(g, k * 2), { size: [0.5, 1.7, 0.5], solid: { r: 0.2, h: 1.6 }, shadow: 0.3, cast: false });
    K.def('towers_tlamp' + k, (g) => tableLamp(g, k), { size: [0.28, 0.42, 0.28], dist: 30 });
    K.def('towers_hlamp' + k, (g) => hangingLamp(g, k + 1), { size: [0.5, 0.7, 0.5], dist: 40, cast: false });
  }
  K.def('towers_censer', (g) => censer(g), { size: [0.16, 0.26, 0.16], dist: 30 });
}
