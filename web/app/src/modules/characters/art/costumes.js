// Outfit variants and staff costume kit.
import { sstep, gauss, mix, sat, clamp, curve, norm, sub, cross, dot, add, mad, mul, len, lerp3, PI, TAU, noise3, makeRng, spline } from './util.js';
import { B, S, K, UPPER_LEN, FORE_LEN, HIP } from './rig.js';
import { F_SKIRT, F_HEAD } from './mesher.js';
import { torsoPt, torsoDims, torsoInf, wTorso, wRobe, wSkirt, wArm, wLeg, armPt, armInf, legInf, AD, AO, garmentShape, buildShell, buildSleeve, buildLeg, buildShoe, makeFolds, makeDrape } from './body.js';
import { SKIRT_N, SKIRT_MID } from './rig.js';
import { GARMENTS as G, VP, neckR } from './wardrobe.js';
import { HC, skull } from './head.js';

const WR = UPPER_LEN + FORE_LEN;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const RES = { nu: [72, 28, 12, 8], nv: [24, 12, 7, 4] };
// heavy cloth hangs closer to the body than the old bell cut
const HANG = 0.5;
/** Bring a garment's cut in line with hanging wool. */
function hung(g) {
  if (g.raw) return g;
  g.flare = (g.flare ?? 0.15) * (g.hangK ?? HANG);
  g.drape = g.drape ?? 1;
  if ((g.loose ?? 0.5) >= 0.6 && !g.cinch) { g.column = g.column ?? 0.7; g.hangY = Math.max(g.hangY ?? 1.27, 1.30); g.loose = Math.max(g.loose, 0.9); }
  g.flareF = (g.flareF ?? 0.85) * 1.2; g.flareB = (g.flareB ?? 1.0) * 1.15;
  g.foldAmp = (g.foldAmp || 0) * 0.9;
  return g;
}
const RES_IN = { nu: [36, 16, 10, 6], nv: [16, 9, 5, 3] };

// ------------------------------------------------------------------ generic pieces
export function outer(P, fem, o) {
  const g = { fem, top: 1.468, hem: 0.1, ease: 0.026, loose: 0.6, flare: 0.15, foldAmp: 0.03, foldN: 12, foldY: 1.2, seed: 3, neckEase: 0.8, shoulderEase: -0.006, ...RES, ...o };
  if (o.openK) g.open = curve(o.openK);
  hung(g);
  P.mat(o.slot ?? S.outer, o.kind ?? K.cloth, o.back ?? S.lining, o.vp ?? VP.robe);
  const shape = buildShell(P, g);
  if (o.facing && g.open && P.lod < 3) {
    P.mat(o.facingSlot ?? S.lining, o.facingKind ?? K.satin, -1, 0);
    G.facing(P, shape, g.open, o.facingFrom ?? g.hem, g.top - 0.005, o.facing, { n: P.r(20, 10, 5), lift: o.facingLift ?? 0.005, roll: o.facingRoll ?? 0.007 });
  }
  return { shape, g };
}

function limbBand(P, k, t0, t1, ease, o = {}) {
  buildSleeve(P, k, { fem: o.fem, t0, t1, ease, folds: o.folds ?? 0, n: o.n || [3, 2, 1, 1], seg: o.seg || [14, 8, 6, 4], rfn: o.rfn || ((t, r) => r + (o.bulge ?? 0.004) * Math.sin(((t - t0) / (t1 - t0)) * PI)), rigidEnd: 0.6, attr: o.attr });
}
function legBand(P, k, y0, y1, ease, o = {}) {
  buildLeg(P, k, { fem: o.fem, y0, y1, ease, n: o.n || [5, 3, 1, 1], seg: o.seg || [14, 8, 6, 4], radd: o.radd || ((y) => (o.bulge ?? 0.005) * Math.sin(((y - y0) / (y1 - y0)) * PI)), attr: o.attr, loose: o.loose });
}

/** point on a shape near frontal x */
export function onFront(shape, x, y, off = 0, back = false) {
  const q = [0, 0, 0]; let th = back ? PI - x / 0.17 : x / 0.17;
  for (let i = 0; i < 5; i++) { shape(th, y, q); th += ((x - q[0]) / 0.16) * (back ? -1 : 1) * (Math.abs(wrapA(th - (back ? PI : 0))) < 1.6 ? 1 : 0); }
  return shape(th, y, [0, 0, 0], off);
}

function blobOn(P, c, r, o = {}) {
  P.bind(o.skin || wRobe).flag(o.flags || 0);
  P.blob(c, r, { seg: o.seg ?? P.r(10, 6, 4, 4), rings: o.rings ?? P.r(7, 4, 3, 2), ax: o.ax, shape: o.shape, attr: (d, v) => { v.ao = o.ao ?? 0.9; v.a = o.a || 0; torsoInf(v, c[0], c[1], c[2]); if (o.attr) o.attr(d, v); } });
  P.flag(0);
}
const boxy = (e = 0.5) => (d) => { const m = Math.pow(Math.abs(d[0]) ** (2 / e) + Math.abs(d[1]) ** (2 / e) + Math.abs(d[2]) ** (2 / e), e / 2); return 1 / Math.max(m, 0.3) > 1 ? Math.min(1.5, (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2])) ** 0.5) : 1; };

function pouch(P, shape, th, y, sz = 1, slot = S.extra) {
  if (P.lod > 1) return;
  const c = shape(th, y, [0, 0, 0], 0.022 * sz), n = [Math.sin(th), 0, Math.cos(th)], t = [Math.cos(th), 0, -Math.sin(th)];
  P.mat(slot, K.leather);
  const sq = (d) => 1 / Math.pow(Math.abs(d[0]) ** 4 + Math.abs(d[1]) ** 4 + Math.abs(d[2]) ** 4, 0.25) * 0.92;
  blobOn(P, c, [0.045 * sz, 0.055 * sz, 0.024 * sz], { ax: [t, [0, 1, 0], n], shape: (d) => Math.min(1.35, sq(d)), skin: (w, x, yy, z) => wRobe(w, c[0], c[1] + 0.03, c[2]) });
  if (P.lod === 0) { P.mat(S.metal, K.metal); blobOn(P, add(mad(c, n, 0.026 * sz), [0, 0.005, 0]), [0.008, 0.008, 0.008], { seg: 6, rings: 4, skin: (w) => wRobe(w, c[0], c[1] + 0.03, c[2]) }); }
}

function belt(P, shape, y, o = {}) {
  P.mat(o.slot ?? S.extra, o.kind ?? K.leather, -1, o.vp || 0);
  const h = o.h ?? 0.04;
  G.band(P, shape, y - h / 2, y + h / 2, { lift: o.lift ?? 0.008, tilt: o.tilt, puff: o.puff, arc: o.arc });
  if (o.buckle !== false && P.lod < 2) {
    P.mat(S.metal, K.metal);
    const c = shape(0, y + (o.tilt ? o.tilt(0) : 0), [0, 0, 0], (o.lift ?? 0.008) + 0.006);
    P.bind(wTorso);
    const bk = o.buckleK ?? 0.62;
    P.box(c, [h * bk * 1.15, h * bk, 0.006], { bevel: P.lod ? 0 : 0.003, attr: (f, l, v) => torsoInf(v, c[0], c[1], c[2]) });
  }
}

/** hanging strip (sash end, stole, strap) following a surface */
function strip(P, pts, w, o = {}) {
  const n = o.n ?? P.r(12, 6, 3, 2);
  P.bind(o.skin || ((wt, x, y, z) => wRobe(wt, x, y, z))).flag(o.flags ?? F_SKIRT);
  let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1]));
  const m = P.lod === 0 ? 2 : 1;
  const P0 = spline(pts, 0.5), out0 = o.out ? o.out(P0) : norm([P0[0], 0, P0[2]]);
  const T0 = norm(sub(spline(pts, 0.55), spline(pts, 0.45))), S0 = norm(cross(T0, out0));
  const flip = dot(cross(S0, T0), out0) < 0;
  P.patch(m, n, (s, t, v) => {
    const c = spline(pts, t), T = norm(sub(spline(pts, Math.min(1, t + 0.02)), spline(pts, Math.max(0, t - 0.02))));
    const out = o.out ? o.out(c) : norm([c[0], 0.15, c[2]]);
    const sd = norm(cross(T, out));
    const ww = (typeof w === 'function' ? w(t) : w) * (s * 2 - 1);
    const bulge = (o.bulge ?? 0.004) * (1 - Math.abs(s * 2 - 1));
    v.p = mad(mad(c, sd, ww), out, bulge);
    v.u = ww; v.v = t * L; v.c = (1 - Math.abs(s * 2 - 1)) * 0.05; v.d = (1 - t) * L; v.a = s; v.b = t;
    v.ao = 0.95; v.sway = sat((0.95 - c[1]) / 0.8) * 0.6; v.tt = t;
    torsoInf(v, c[0], c[1], c[2]);
    if (o.attr) o.attr(v, s, t);
  }, { flip, autoUV: false });
  P.flag(0);
}

// ------------------------------------------------------------------ capes, shawls, mantles
function capelet(P, fem, o = {}) {
  const hem = o.hem ?? 1.18, ease = o.ease ?? 0.05;
  const base = garmentShape({ fem, ease: 0.03, loose: 1, flare: 0 });
  const folds = makeFolds(o.seed || 5, 11);
  const shapeFn = (th, y, out, extra = 0) => {
    const a = Math.abs(Math.sin(th));
    const t = sat((1.47 - y) / (1.47 - hem));
    base(th, Math.max(y, 1.0), out, 0.012 + extra);
    // drape over the shoulders and upper arms
    // round over the deltoid, then fall nearly straight
    const wk = o.wide ?? 1, q = sat((1.475 - y) / 0.13);
    const sh = (fem ? 0.062 : 0.074) * wk * Math.sqrt(1 - (1 - q) * (1 - q)) + 0.018 * t * wk;
    const fo = folds(th, t) * 0.016 * t * (P.lod < 2 ? 1 : 0.3);
    const r = Math.hypot(out[0], out[2]) || 1;
    const push = ease * 0.4 * sstep(0, 0.5, t) + fo + 0.012 * t;
    out[0] += (out[0] / r) * push + Math.sign(out[0]) * sh * Math.pow(a, 1.5);
    out[2] += (out[2] / r) * push + Math.cos(th) * 0.012 * t;
    // rounded shoulder line
    out[1] = y - 0.0 ;
    shapeFn.fo = fo * 40;
    return out;
  };
  const skin = (w, x, y, z) => {
    wTorso(w, x * 0.8, Math.max(y, 1.2), z);
    const k = x > 0 ? 0 : 1, ax = Math.abs(x);
    w.toward(B.upper[k], sstep(0.12, 0.25, ax) * sstep(1.46, 1.30, y) * (o.follow ?? 0.55) * 0.8);
  };
  P.mat(o.slot ?? S.outer, o.kind ?? K.cloth, o.back ?? S.lining, o.vp ?? VP.cuff);
  const g = { fem, shapeFn, top: 1.475, hem, skin, flags: 0, nu: o.nu || [44, 20, 12, 6], nv: [10, 6, 3, 2], hemFn: o.hemFn, hemBlend: 0.25, attr: (v) => { v.sway = 0.15; v.ao = Math.max(v.ao, 0.8); } };
  if (o.open) g.open = typeof o.open === 'function' ? o.open : curve(o.open);
  buildShell(P, g);
  return shapeFn;
}

function shawl(P, fem, o = {}) {
  // triangular shawl: long point at the back, ends crossed or hanging in front
  capelet(P, fem, { hem: 1.12, slot: o.slot ?? S.extra2, kind: o.kind ?? K.knit, back: o.slot ?? S.extra2, vp: o.vp ?? 0, ease: 0.04, wide: 0.85, follow: 0.6, seed: 9,
    open: [[1.0, 0.10], [1.25, 0.12], [1.36, 0.35], [1.47, 0.6]],
    hemFn: (th) => { const a = Math.abs(wrapA(th)); return a > PI / 2 ? mix(0.10, -0.16, sstep(PI / 2, PI, a)) : mix(-0.10, 0.10, sstep(0.2, PI / 2, a)) + 0.0; } });
  if (P.lod < 2) { // brooch / knot
    P.mat(o.knotSlot ?? S.metal, o.knotKind ?? K.metal);
    blobOn(P, torsoPt(fem, 0, 1.27, 0.085 + (fem ? 0.01 : 0)), [0.018, 0.018, 0.012], { skin: wTorso });
  }
}

function longCape(P, fem, o = {}) {
  const hem = o.hem ?? 0.12;
  const folds = makeDrape(o.seed || 12, 14);
  const base = garmentShape({ fem, ease: 0.05, loose: 1, flare: 0.10, hem, flareY: 1.2, hangY: 1.3, drape: 1 });
  const shapeFn = (th, y, out, extra = 0) => {
    base(th, y, out, extra);
    const a = Math.abs(Math.sin(th)), t = sat((1.45 - y) / (1.45 - hem));
    const q = sat((1.475 - y) / 0.15), sh = (fem ? 0.085 : 0.10) * Math.sqrt(1 - (1 - q) * (1 - q)) * (1 - 0.3 * t);
    const fo = P.lod < 3 ? folds(th, t) : 0;
    const r = Math.hypot(out[0], out[2]) || 1, push = fo * 0.035 * (0.3 + 0.7 * t) + 0.015 * t;
    out[0] += (out[0] / r) * push + Math.sign(out[0]) * sh * a * a; out[2] += (out[2] / r) * push - 0.03 * t;
    shapeFn.fo = fo; return out;
  };
  const span = o.span ?? 1.75;
  P.mat(o.slot ?? S.outer, o.kind ?? K.cloth, o.back ?? S.lining, o.vp ?? VP.robe);
  buildShell(P, { fem, shapeFn, top: 1.47, hem, arc: (y) => { const s = span * mix(1.25, 1, sstep(1.47, 1.38, y)) * (o.narrow ? mix(1, 0.8, sstep(1.4, 1.0, y)) : 1); return [PI - s, PI + s]; }, nu: [56, 20, 10, 6], nv: [20, 10, 6, 3],
    skin: (w, x, y, z) => { if (y > 1.0) { wTorso(w, x * 0.7, y, z); w.toward(B.upper[x > 0 ? 0 : 1], sstep(0.15, 0.3, Math.abs(x)) * sstep(1.1, 1.3, y) * 0.3); } else wSkirt(w, x, y, Math.min(z, -0.02) - 0.05); } });
  // clasp chain
  if (P.lod < 2 && o.clasp !== false) {
    P.mat(S.metal, K.metal).bind(wTorso);
    const a = torsoPt(fem, 0.75, 1.415, 0.05), b = torsoPt(fem, -0.75, 1.415, 0.05), m = torsoPt(fem, 0, 1.385, 0.05);
    P.tube((s) => spline([a, m, b], s), 0.005, { seg: 4, rings: 8 });
    for (const c of [a, b]) blobOn(P, c, [0.02, 0.02, 0.012], { skin: wTorso });
  }
  return shapeFn;
}

function highCollar(P, fem, o = {}) {
  P.mat(o.slot ?? S.outer, o.kind ?? K.cloth, o.back ?? S.lining, o.vp ?? 0);
  const h = o.h ?? 0.09;
  G.collar(P, fem, { y0: o.y0 ?? 1.43, h: (th) => h * mix(o.front ?? 0.45, 1, sstep(0.3, 2.2, Math.abs(wrapA(th)))), gap: o.gap ?? ((t) => mix(0.25, 0.75, t)), r: o.r ?? 0.012, flare: o.flare ?? 0.035, base: o.base ?? 0.012, dip: 0.01,
    skin: (w, x, y, z) => { wTorso(w, x * 0.6, 1.44, z); w.toward(B.neck, 0.3 * sstep(1.46, 1.56, y)); } });
}
function furCollar(P, fem, o = {}) {
  P.mat(o.slot ?? S.extra2, K.fur).bind((w, x, y, z) => wTorso(w, x * 0.7, 1.42, z));
  const R = o.r ?? 0.04, gap = o.gap ?? 0.5;
  const path = (s) => { const th = gap + s * (TAU - 2 * gap), c = Math.cos(th); const y = 1.445 - 0.05 * Math.max(c, 0) * (o.dropF ?? 1); const p = torsoPt(fem, th, Math.max(1.40, y - 0.01), (o.off ?? 0.035)); return [p[0], y, p[2]]; };
  P.tube(path, (s, a) => R * (0.55 + 0.45 * Math.sin(s * PI) ** 0.5) * Math.min(1, 0.3 + Math.sin(s * PI) * 5) * (1 + (P.lod < 2 ? 0.12 * Math.sin(s * 60 + a * 2) : 0)), { seg: P.r(10, 6, 4, 3), rings: P.r(26, 14, 8, 5), sx: 0.8, attr: (s, a, v) => { v.ao = 0.7 + 0.3 * sat(Math.cos(a) + 0.5); v.u = s * 0.8; v.v = a * 0.04; torsoInf(v, v.p[0], v.p[1], v.p[2]); }, autoUV: false, uvS: 1 });
}

function hoodUp(P, fem, o = {}) {
  P.mat(o.slot ?? S.outer, o.kind ?? K.cloth, S.lining, 0);
  P.bind((w, x, y, z) => { const h = sstep(1.47, 1.56, y); w.add(B.head, h * 0.85).add(B.neck, (1 - h * 0.85) * 0.4).add(B.chest, (1 - h * 0.85) * 0.6); });
  const vol = o.vol ?? 1;
  // u around from left face edge via back to right edge; t from crown down to shoulders
  P.patch(P.r(26, 14, 8, 6), P.r(14, 8, 5, 3), (s, t, v) => {
    const open = mix(0.0, 0.95, sstep(0.08, 0.3, t)) * mix(1, 0.75, sstep(0.6, 0.9, t));
    const th = open + s * (TAU - 2 * open);
    const el = mix(PI / 2, -1.25, t);
    const c = Math.cos(th), sn = Math.sin(th);
    let rx = 0.108 * vol, ry = 0.15 * vol, rz = 0.135 * vol;
    let p;
    const ce = Math.cos(Math.max(el, -0.3));
    const y = el > -0.3 ? 0.0 + Math.sin(el) * ry : Math.sin(-0.3) * ry - (-0.3 - el) * 0.16;
    let k = 1 + 0.25 * sstep(-0.3, -1.25, el);
    p = [sn * ce * rx * k * (t === 0 ? 0 : 1), y, c * ce * rz * k - 0.012];
    // peak at the back and forward overhang
    p[2] -= 0.035 * gauss(el, 0.5, 0.4) * Math.max(-c, 0) * vol; p[1] += 0.01 * gauss(el, 0.6, 0.4) * Math.max(-c, 0);
    const edge = sstep(0.25, 0, Math.min(s, 1 - s));
    p[2] += 0.03 * edge * sstep(1.2, 0.3, el) * (1 - sstep(-0.4, -1, el));
    const fo = P.lod < 2 ? Math.sin(th * 7 + t * 5) * 0.006 * sstep(0.3, 1, t) : 0;
    p[0] += sn * fo; p[2] += c * fo;
    if (el < -0.5) { const q = sstep(-0.5, -1.25, el); p[0] *= 1 + q * 0.35; }
    v.p = [HC[0] + p[0], HC[1] + p[1], HC[2] + p[2]];
    v.cav = 0.5 + fo * 40; v.ao = 0.95; v.c = Math.min(s, 1 - s); v.d = 1;
  }, { flip: true, poles: [0] });
}

// ------------------------------------------------------------------ student outfit variants
export function quidBody(P, fem) {
  const shape = G.innerTorso(P, fem, 'jersey', false);
  for (let k = 0; k < 2; k++) {
    P.mat(S.top, K.knit); buildSleeve(P, k, { fem, t1: WR - 0.03, ease: 0.009, folds: 1, n: [12, 6, 4, 2] });
    if (P.lod < 3) { P.mat(S.extra, K.leather); limbBand(P, k, 0.37, WR - 0.015, 0.017, { fem, bulge: 0.004, n: [5, 2, 1, 1], rfn: (t, r) => r + 0.006 * sstep(0.5, 0.37, t) }); }
    if (P.lod < 2) { P.mat(S.lining, K.leather); limbBand(P, k, 0.385, 0.40, 0.026, { fem, n: [1, 1, 1, 1] }); limbBand(P, k, 0.47, 0.485, 0.022, { fem, n: [1, 1, 1, 1] }); }
  }
  belt(P, shape, 0.985, { h: 0.045, lift: 0.008 });
  G.pelvisCover(P, fem, S.bottom, 0.80, 0.99);
  for (let k = 0; k < 2; k++) {
    P.mat(S.bottom, K.cloth); buildLeg(P, k, { fem, y0: 0.40, y1: 0.95, ease: 0.010, loose: 0.3, hemR: 0.06, n: [10, 6, 3, 2], radd: (y) => 0.008 * gauss(y, 0.62, 0.08) });
    buildShoe(P, k, { fem, boot: 0.47, bulk: 0.004 });
    if (P.lod < 3) { // shin + knee guards
      P.mat(S.extra, K.leather);
      legBand(P, k, 0.17, 0.43, 0.024, { fem, bulge: 0.006 });
      const sx = (k ? -1 : 1) * (HIP[0] + 0.004);
      P.mat(S.extra, K.leather).bind((w, x, y) => wLeg(w, k, y));
      P.blob([sx, 0.505, 0.058], [0.052, 0.062, 0.035], { seg: P.r(10, 6, 4), rings: P.r(7, 4, 3), attr: (d, v) => { legInf(v, k, v.p[0], v.p[1], v.p[2]); v.ao = 0.95; } });
    }
  }
  if (P.lod < 2) G.crest(P, shape, 0.08, 1.27, 0.026);
}
export function quidRobe(P, fem) {
  // A flying cloak: clasped at the collar, lying over the shoulders and falling behind the arms in long folds.
  const hem = 0.30, top = 1.468;
  const folds = makeDrape(31 + fem, 16);
  const base = garmentShape({ fem, ease: 0.026, loose: 1, flare: 0.05, hem, flareY: 1.2, hangY: 1.32, drape: 1, column: 1, neckEase: 0.8 });
  const span = (y) => mix(2.55, 1.85, sstep(1.44, 1.22, y)) - 0.35 * sstep(1.15, 0.8, y);
  const shapeFn = (th, y, out, extra = 0) => {
    base(th, y, out, extra);
    const a = Math.abs(Math.sin(th)), t = sat((1.45 - y) / (1.45 - hem));
    const q = sat((1.475 - y) / 0.14), sh = (fem ? 0.072 : 0.084) * Math.sqrt(1 - (1 - q) * (1 - q)) * mix(1, 0.45, sstep(1.3, 0.9, y));
    const fo = P.lod < 3 ? folds(th, t) * sstep(0.05, 0.3, t) : 0;
    const r = Math.hypot(out[0], out[2]) || 1, push = fo * 0.03 * (0.35 + 0.65 * t) * (P.lod === 2 ? 0.5 : 1) + 0.012 * t;
    out[0] += (out[0] / r) * push + Math.sign(out[0]) * sh * a * a; out[2] += (out[2] / r) * push - 0.015 * t;
    // below the waist it opens out into a broad, shallow sheet
    const open = sstep(1.1, 0.6, y);
    out[0] *= 1 + 0.35 * open; out[2] = mix(out[2], -0.10 + (out[2] + 0.10) * 0.6 - 0.02, open);
    shapeFn.fo = fo; return out;
  };
  // the cloak only ever uses the five rear chains, so it streams as one sheet
  const skin = (w, x, y, z) => {
    const k = sstep(1.16, 0.92, y);
    if (k < 1) { wTorso(w, x * 0.75, Math.max(y, 1.0), z); w.toward(B.upper[x > 0 ? 0 : 1], sstep(0.14, 0.26, Math.abs(x)) * sstep(1.2, 1.36, y) * 0.35); w.normalize().scale(1 - k); }
    if (k <= 0) return;
    let th = Math.atan2(x, z - 0.02); if (th < 0) th += TAU;
    const f = clamp((th / TAU) * SKIRT_N, 2, 6), i0 = Math.min(5, Math.floor(f)), u = f - i0;
    const lo = sstep(SKIRT_MID + 0.22, SKIRT_MID - 0.16, y);
    w.add(B.skirtA[i0], (1 - u) * (1 - lo) * k).add(B.skirtA[i0 + 1], u * (1 - lo) * k).add(B.skirtB[i0], (1 - u) * lo * k).add(B.skirtB[i0 + 1], u * lo * k);
  };
  P.mat(S.outer, K.cloth, S.lining, VP.robe);
  buildShell(P, { fem, shapeFn, top, hem, skin, drape: 1, arc: (y) => [PI - span(y), PI + span(y)], nu: [56, 22, 10, 5], nv: [18, 10, 6, 3], fixedRes: true,
    hemFn: (th) => 0.10 * sstep(2.8, 1.6, Math.abs(wrapA(th))) + 0.025 * Math.sin(th * 11), hemBlend: 0.5,
    attr: (v, th, y) => { v.sway = sat((1.2 - y) / 0.9); v.ao = Math.max(v.ao, 0.7); } });
  G.hoodDown(P, shapeFn, fem, { frontGap: 0.62, len: 0.26, size: 0.9 });
  if (P.lod < 2) {
    P.mat(S.extra, K.leather);
    const z = onFront(shapeFn, 0, 1.37, 0.0)[2] + 0.012;
    for (const s of [1, -1]) strip(P, [shapeFn(s * (PI - span(1.39)), 1.39, [0, 0, 0], 0.006), [s * 0.05, 1.375, z], [0, 1.37, z]], 0.011, { n: 4, flags: 0, skin: wTorso });
    P.mat(S.metal, K.metal); blobOn(P, [0, 1.37, z + 0.006], [0.016, 0.016, 0.008], { skin: wTorso });
  }
}

export function winterCloak(P, fem, hood) {
  const { shape, g } = outer(P, fem, { hem: 0.15, ease: 0.032, flare: 0.10, flarePow: 0.85, flareB: 1.2, loose: 0.9, column: 0.85, foldAmp: 0.036, foldN: 12, foldY: 1.3, seed: 44, nu: [80, 26, 10, 6], nv: [20, 10, 6, 3], fixedRes: true, openK: [[0.1, 0.25], [0.6, 0.21], [1.0, 0.16], [1.3, 0.30], [1.46, 0.55]], vp: VP.robe });
  G.sleeves(P, { fem, t1: WR - 0.04, ease: 0.024, flare: 0.018, drop: 0.02, bell0: 0.2, folds: 1.3, soft: 1 });
  if (P.lod < 2) for (let k = 0; k < 2; k++) { P.mat(S.extra, K.fur); limbBand(P, k, WR - 0.10, WR - 0.035, 0.05, { fem, bulge: 0.012 }); }
  capelet(P, fem, { hem: 1.22, ease: 0.06, open: [[1.2, 0.42], [1.47, 0.6]], vp: VP.robe, follow: 0.5, wide: 1.0, hemFn: (th) => -0.03 * sstep(1.6, PI, Math.abs(wrapA(th))) });
  if (hood) G.hoodDown(P, garmentShape({ fem, ease: 0.075, loose: 1 }), fem, { frontGap: 0.6, size: 1.25, len: 0.3 });
  if (P.lod < 2) for (const y of [1.12, 1.02]) { P.mat(S.metal, K.metal); const a = shape(g.open(y) + 0.05, y, [0, 0, 0], 0.01); blobOn(P, [a[0] * 0.6, y, a[2] + 0.004], [0.03, 0.008, 0.008], { skin: wTorso }); }
}
export { hoodUp };

// ------------------------------------------------------------------ staff kit
function underRobe(P, fem, o = {}) {
  // full-length inner garment; only the visible front when covered
  const g = { fem, top: 1.462, hem: o.hem ?? 0.07, ease: o.ease ?? 0.010, loose: o.loose ?? 0.4, flare: o.flare ?? 0.12, foldAmp: o.foldAmp ?? 0.018, foldN: 12, foldY: 1.05, seed: o.seed || 17, ...RES_IN,
    topFn: (th) => -0.025 * Math.max(0, Math.cos(th)), attr: (v, th, y) => { v.b = 1; if (o.covered) v.ao *= mix(1, 0.6, sstep(0.3, 1.2, Math.abs(wrapA(th)))); if (o.attr) o.attr(v, th, y); }, ...o.g };
  if (o.covered) { g.arc = (y) => { const a = P.lod >= 2 ? 0.9 : 1.35; return [-a, a]; }; g.nu = [20, 10, 5, 3]; }
  hung(g); g.column = 0; g.hangY = 1.27; g.loose = o.loose ?? 0.4; g.foldAmp *= 0.8;
  P.mat(o.slot ?? S.top, o.kind ?? K.cloth, o.slot ?? S.top, o.vp ?? 0);
  return buildShell(P, g);
}
function innerSleeves(P, fem, o = {}) {
  G.sleeves(P, { fem, t1: o.t1 ?? WR - 0.015, ease: o.ease ?? 0.009, folds: 1, flare: o.flare || 0, bell0: 0.3, n: [14, 7, 4, 2], seg: [16, 8, 6, 4], rfn: o.rfn }, o.slot ?? S.top, o.kind ?? K.cloth, o.back ?? -1, o.vp || 0);
}
function feet(P, fem, o = {}) {
  for (let k = 0; k < 2; k++) {
    if (P.lod < 3 || o.legs) { P.mat(S.legs, K.cloth); buildLeg(P, k, { fem, y0: 0.07, y1: o.top ?? 0.5, ease: 0.004, n: [6, 3, 2, 1], seg: [10, 6, 5, 4], aoTop: 0.5 }); }
    buildShoe(P, k, { fem, boot: o.boot, len: fem ? 0.95 : 1 });
  }
}

export const COSTUMES = {
  // ---- headmaster: layered grand robes, huge sleeves, stole, mantle, sash
  grand(P, fem) {
    const inner = underRobe(P, fem, { covered: true, hem: 0.05, vp: 0, flare: 0.13 });
    const { shape } = outer(P, fem, { hem: 0.06, ease: 0.034, flare: 0.21, flarePow: 0.9, flareB: 1.25, loose: 0.8, foldAmp: 0.042, foldN: 13, seed: 51, openK: [[0.0, 0.42], [0.9, 0.30], [1.25, 0.36], [1.46, 0.6]], hemFn: (th) => -0.03 * sstep(1.5, 3, Math.abs(wrapA(th))) });
    G.sleeves(P, { fem, t1: WR - 0.06, ease: 0.022, flare: 0.07, drop: 0.20, bell0: 0.12, flarePow: 1.3, folds: 1.3, n: [18, 9, 5, 3] }, S.outer, K.cloth, S.lining, VP.cuff);
    G.cuffs(P, fem, S.top, K.cloth);
    // sash
    belt(P, inner, 1.06, { slot: S.extra, kind: K.satin, h: 0.07, buckle: false, arc: [-1.3, 1.3], puff: 0.006 });
    if (P.lod < 3) for (const s of [1, -1]) { P.mat(S.extra, K.satin, -1, 0); strip(P, [onFront(inner, s * 0.02, 1.05, 0.02), onFront(inner, s * 0.04, 0.9, 0.03), onFront(inner, s * 0.05, 0.62 + s * 0.05, 0.035)], (t) => 0.022 + t * 0.012); }
    // stole hanging down the front, following the robe edge
    if (P.lod < 3) {
      P.mat(S.extra2, K.cloth, S.lining, VP.plainTrim);
      const op = curve([[0.0, 0.42], [0.9, 0.30], [1.25, 0.36], [1.46, 0.6]]);
      const smooth = garmentShape(hung({ fem, ease: 0.034, flare: 0.21, flarePow: 0.9, flareB: 1.25, loose: 0.8, hem: 0.06, neckEase: 0.8, shoulderEase: -0.006 }));
      G.facing(P, smooth, (y) => op(y) + 0.02, 0.42, 1.44, (y) => mix(0.085, 0.06, sstep(0.5, 1.4, y)), { n: P.r(18, 9, 5), lift: 0.014, roll: 0.006, over: 0.0, trim: true });
    }
    void shape;
    capelet(P, fem, { hem: 1.27, slot: S.outer, ease: 0.07, wide: 1.15, open: [[1.2, 0.75], [1.47, 0.9]], vp: VP.robe, hemFn: (th) => -0.08 * sstep(1.6, PI, Math.abs(wrapA(th))) });
    highCollar(P, fem, { h: 0.07, flare: 0.03, front: 0.3 });
    if (P.lod < 2) { P.mat(S.metal, K.metal); blobOn(P, onFront(inner, 0, 1.33, 0.02), [0.022, 0.028, 0.01], { skin: wTorso }); }
    feet(P, fem, { top: 0.3 });
  },
  // ---- classic academic gown over a buttoned cassock
  gown(P, fem) {
    underRobe(P, fem, { covered: true, hem: 0.08, vp: VP.buttons, flare: 0.13 });
    const { shape } = outer(P, fem, { hem: 0.12, ease: 0.03, flare: 0.15, flarePow: 0.85, loose: 0.85, foldAmp: 0.036, foldN: 14, foldY: 1.33, seed: 52, openK: [[0.1, 0.46], [0.9, 0.36], [1.3, 0.42], [1.46, 0.62]], facing: 0.05, facingSlot: S.extra2, facingKind: K.satin });
    G.sleeves(P, { fem, t1: WR - 0.07, ease: 0.024, flare: 0.06, drop: 0.15, bell0: 0.1, folds: 1.3 });
    G.cuffs(P, fem, S.top, K.cloth);
    G.hoodDown(P, shape, fem, { frontGap: 0.62, size: 1.2, len: 0.36, lining: S.lining });
    feet(P, fem, { top: 0.35 });
  },
  // ---- frock coat, waistcoat, cravat, trousers
  frock(P, fem) {
    const inner = G.innerTorso(P, fem, 'waistcoat', true);
    G.shirtCollar(P, fem, inner);
    if (P.lod < 2) { // cravat
      P.mat(S.accent, K.satin);
      const z = neckR(fem) + 0.012;
      blobOn(P, [0, 1.432, z], [0.02, 0.018, 0.014], { skin: wTorso });
      for (const s of [1, -1]) blobOn(P, [s * 0.026, 1.432, z - 0.004], [0.024, 0.017, 0.008], { skin: wTorso, seg: 8, rings: 4 });
    }
    G.trousers(P, fem, { covered: true, top: 0.99 });
    outer(P, fem, { hem: 0.50, ease: 0.024, flare: 0.16, flareY: 1.04, loose: 0.2, cinch: 0.006, foldAmp: 0.022, foldN: 10, foldY: 1.02, seed: 53, nv: [18, 10, 6, 3], nu: [48, 22, 12, 6],
      openK: [[0.5, 0.62], [0.8, 0.42], [1.02, 0.16], [1.12, 0.2], [1.3, 0.45], [1.46, 0.7]], facing: (y) => 0.012 + 0.05 * sstep(1.12, 1.36, y) * (1 - 0.6 * sstep(1.40, 1.46, y)), facingFrom: 1.08, facingSlot: S.lining, facingKind: K.satin,
      hemFn: (th) => 0.10 * sstep(1.3, 0.5, Math.abs(wrapA(th))), hemBlend: 0.35 });
    G.sleeves(P, { fem, t1: WR - 0.03, ease: 0.014, flare: 0.006, folds: 1.1 }, S.outer, K.cloth, S.lining, VP.cuff);
    G.cuffs(P, fem);
    highCollar(P, fem, { h: 0.05, flare: 0.012, r: 0.004, front: 0.5, gap: 0.7 });
  },
  // ---- closed wizard robe with rope belt and mantle
  robe(P, fem) {
    const { shape } = outer(P, fem, { hem: 0.07, ease: 0.022, flare: 0.16, flarePow: 0.85, flareY: 1.05, loose: 0.5, cinch: 0.004, cinchY: 1.05, foldAmp: 0.034, foldN: 13, foldY: 1.08, seed: 54, back: S.outer, topFn: (th) => -0.03 * Math.max(0, Math.cos(th)) });
    G.sleeves(P, { fem, t1: WR - 0.04, ease: 0.018, flare: 0.05, drop: 0.08, bell0: 0.15, folds: 1.2 });
    belt(P, shape, 1.05, { slot: S.extra, kind: K.cloth, h: 0.035, lift: 0.012, puff: 0.008, tilt: (th) => -0.02 * Math.cos(th) });
    if (P.lod < 3) { P.mat(S.extra, K.cloth); for (const d of [0, 1]) strip(P, [shape(0.35, 1.03, [0, 0, 0], 0.02), shape(0.4 + d * 0.1, 0.9, [0, 0, 0], 0.035), shape(0.42 + d * 0.15, 0.62 + d * 0.1, [0, 0, 0], 0.04)], 0.014); }
    capelet(P, fem, { hem: 1.24, slot: S.extra2, back: S.lining, ease: 0.035, wide: 0.85, vp: VP.cuff, hemFn: (th) => -0.05 * Math.abs(Math.cos(th)) });
    feet(P, fem, { top: 0.3 });
  },
  // ---- witch: fitted high-collared gown, full skirt, cape
  witch(P, fem) {
    const { shape } = outer(P, fem, { hem: 0.05, ease: 0.014, flare: 0.24, hangK: 0.6, flarePow: 0.95, flareY: 1.08, loose: 0.1, cinch: 0.008, cinchY: 1.10, foldAmp: 0.04, foldN: 14, foldY: 1.08, seed: 55, back: S.lining, vp: VP.buttons });
    G.sleeves(P, { fem, t1: WR - 0.03, ease: 0.010, flare: 0.045, drop: 0.12, bell0: 0.26, folds: 0.8, rfn: (t, r) => r + 0.012 * gauss(t, 0.05, 0.05) });
    highCollar(P, fem, { h: 0.085, flare: 0.02, r: 0.0, base: 0.0, front: 0.6, gap: (t) => mix(0.08, 0.5, t), y0: 1.44 });
    belt(P, shape, 1.10, { slot: S.extra, kind: K.satin, h: 0.05, tilt: (th) => -0.025 * Math.max(0, Math.cos(th)) ** 4 });
    longCape(P, fem, { hem: 0.10, slot: S.extra2, back: S.lining, span: 1.55, vp: VP.robe });
    if (P.lod < 2) { P.mat(S.metal, K.metal); blobOn(P, onFront(shape, 0, 1.425, 0.014), [0.014, 0.017, 0.008], { skin: wTorso }); }
    feet(P, fem, { top: 0.3 });
  },
  witch2(P, fem) { // eccentric layered look with shawls and beads
    const { shape } = outer(P, fem, { hem: 0.10, ease: 0.02, flare: 0.22, flarePow: 0.9, flareY: 1.1, loose: 0.5, foldAmp: 0.04, foldN: 15, foldY: 1.15, seed: 56, back: S.lining, vp: VP.cuff,
      hemFn: (th) => 0.05 * Math.sin(th * 5) + 0.03 * Math.sin(th * 3 + 1), hemBlend: 0.4 });
    if (P.lod < 3) { P.mat(S.lining, K.cloth, S.lining, 0); buildShell(P, hung({ fem, top: 0.75, hem: 0.05, ease: 0.0, flare: 0.17, flarePow: 0.9, flareY: 1.1, loose: 0.5, foldAmp: 0.03, foldN: 15, foldY: 1.15, seed: 57, nu: [40, 18, 10, 6], nv: [8, 4, 2, 1] })); }
    G.sleeves(P, { fem, t1: WR - 0.05, ease: 0.02, flare: 0.06, drop: 0.1, bell0: 0.1, folds: 1.5 });
    shawl(P, fem, { slot: S.extra2, kind: K.knit });
    belt(P, shape, 1.04, { slot: S.extra, kind: K.satin, h: 0.06, buckle: false, tilt: (th) => 0.03 * Math.sin(th), lift: 0.012 });
    if (P.lod < 2) for (let i = 0; i < 3; i++) { // bead strands
      P.mat(i === 1 ? S.accent : S.metal, K.metal).bind(wTorso);
      const d = 0.10 + i * 0.05;
      P.tube((s) => { const a = (s * 2 - 1); const y = 1.44 - d * (1 - a * a); return onFront(shape, a * 0.075, y, 0.012 + 0.05 * sstep(1.40, 1.44, y) * 0 + 0.004); }, (s) => 0.006 + (P.lod ? 0 : 0.003 * Math.sin(s * 90)), { seg: 4, rings: P.r(40, 10) });
    }
    feet(P, fem, { top: 0.3 });
  },
  // ---- stout gardener: smock, apron, big sleeves rolled, earthy
  gardener(P, fem) {
    const { shape } = outer(P, fem, { hem: 0.30, ease: 0.03, flare: 0.13, flarePow: 0.8, flareY: 1.12, loose: 0.9, hangY: 1.28, foldAmp: 0.035, foldN: 12, foldY: 1.3, seed: 58, back: S.outer, vp: VP.cuff, nv: [20, 10, 6, 3] });
    for (let k = 0; k < 2; k++) {
      P.mat(S.shirt, K.shirt); buildSleeve(P, k, { fem, t1: 0.33, ease: 0.02, folds: 1.5, rfn: (t, r) => r + 0.014 * Math.sin(sat(t / 0.33) * PI), n: [12, 6, 3, 2] });
      if (P.lod < 2) { P.mat(S.shirt, K.shirt); limbBand(P, k, 0.30, 0.345, 0.03, { fem, bulge: 0.01 }); }
      P.mat(S.extra, K.leather); buildSleeve(P, k, { fem, t0: 0.33, t1: WR, ease: 0.008, folds: 0.4, n: [6, 3, 2, 1], seg: [12, 8, 5, 4], rfn: (t, r) => r + 0.014 * sstep(0.42, 0.34, t), rigidEnd: 0.6 });
    }
    apron(P, fem, shape, { hem: 0.42, bib: true, slot: S.extra2, w: 0.72 });
    belt(P, shape, 1.07, { slot: S.extra, h: 0.045, lift: 0.022 });
    pouch(P, shape, 1.2, 1.02, 1.2); pouch(P, shape, -1.3, 1.03, 1.0); pouch(P, shape, 2.2, 1.03, 1.1);
    furCollar(P, fem, { slot: S.top, r: 0.035, off: 0.04, gap: 0.6 });
    for (let k = 0; k < 2; k++) { P.mat(S.legs, K.knit); buildLeg(P, k, { fem, y0: 0.2, y1: 0.6, ease: 0.012, n: [5, 3, 1, 1], seg: [12, 8, 5, 4] }); buildShoe(P, k, { fem, boot: 0.27, bulk: 0.012, wide: 1.15 }); }
  },
  // ---- gaunt: severe buttoned frock under a vast billowing robe
  gaunt(P, fem) {
    underRobe(P, fem, { covered: true, hem: 0.30, vp: VP.buttons, flare: 0.08, loose: 0.1, ease: 0.012, foldAmp: 0.01 });
    P.mat(S.top, K.cloth); G.collar(P, fem, { y0: 1.44, h: 0.05, gap: 0.03, r: -0.002, flare: 0.0, dip: 0.012 });
    if (P.lod < 2) { P.mat(S.shirt, K.shirt); G.collar(P, fem, { y0: 1.462, h: 0.036, gap: 0.03, r: -0.006, dip: 0.012 }); }
    for (let k = 0; k < 2; k++) { P.mat(S.bottom, K.cloth); buildLeg(P, k, { fem, y0: 0.08, y1: 0.75, ease: 0.006, loose: 0.6, n: [10, 5, 3, 1], aoTop: 0.5 }); buildShoe(P, k, { boot: 0.16 }); }
    outer(P, fem, { hem: 0.07, ease: 0.03, flare: 0.24, hangK: 0.6, flareB: 1.4, flarePow: 1.1, loose: 0.7, foldAmp: 0.05, foldN: 13, foldY: 1.35, seed: 59, shoulderEase: 0.004, openK: [[0.0, 0.62], [0.8, 0.42], [1.2, 0.40], [1.46, 0.62]] });
    G.sleeves(P, { fem, t1: WR - 0.06, ease: 0.022, flare: 0.07, drop: 0.17, bell0: 0.12, folds: 1.3 });
    G.cuffs(P, fem, S.top, K.cloth);
    highCollar(P, fem, { h: 0.075, flare: 0.03, front: 0.35, r: 0.016 });
    capelet(P, fem, { hem: 1.31, ease: 0.05, wide: 1.2, vp: 0, open: [[1.3, 0.6], [1.47, 0.8]], hemFn: (th) => -0.06 * sstep(1.8, PI, Math.abs(wrapA(th))) });
  },
  // ---- matron: long dress, white apron, cuffs, collar
  matron(P, fem) {
    const { shape } = outer(P, fem, { hem: 0.09, ease: 0.014, flare: 0.16, flarePow: 0.85, flareY: 1.08, loose: 0.15, cinch: 0.004, cinchY: 1.09, foldAmp: 0.026, foldN: 14, foldY: 1.08, seed: 60, back: S.outer, vp: 0 });
    innerSleeves(P, fem, { slot: S.outer, ease: 0.011, rfn: (t, r) => r + 0.010 * gauss(t, 0.07, 0.06) });
    if (P.lod < 3) for (let k = 0; k < 2; k++) { P.mat(S.shirt, K.shirt); limbBand(P, k, WR - 0.09, WR - 0.01, 0.016, { fem }); }
    apron(P, fem, shape, { hem: 0.24, bib: true, slot: S.shirt, kind: K.shirt, w: 0.95, straps: true });
    belt(P, shape, 1.09, { slot: S.shirt, kind: K.shirt, h: 0.045, lift: 0.02, buckle: false });
    P.mat(S.shirt, K.shirt); G.collar(P, fem, { y0: 1.44, h: 0.04, gap: 0.05, r: -0.002, dip: 0.015 });
    if (P.lod < 2) { // bow at the back + fob watch
      const c = shape(PI, 1.09, [0, 0, 0], 0.035); P.mat(S.shirt, K.shirt);
      for (const s of [1, -1]) { blobOn(P, [s * 0.045, 1.10, c[2]], [0.045, 0.028, 0.012], { skin: wTorso }); strip(P, [[s * 0.01, 1.08, c[2]], [s * 0.04, 0.95, c[2] - 0.03], [s * 0.06, 0.78, shape(PI, 0.78, [0, 0, 0], 0.03)[2]]], 0.022); }
      P.mat(S.accent, K.cloth); const q = onFront(shape, 0, 1.27, 0.03); P.bind(wTorso);
      P.box(q, [0.022, 0.007, 0.003]); P.box(q, [0.007, 0.022, 0.003]);
    }
    feet(P, fem, { top: 0.3 });
  },
  // ---- librarian: narrow austere dress, long shawl, keys
  librarian(P, fem) {
    const { shape } = outer(P, fem, { hem: 0.07, ease: 0.012, flare: 0.15, flareY: 1.05, loose: 0.15, cinch: 0.006, cinchY: 1.1, foldAmp: 0.022, foldN: 12, foldY: 1.05, seed: 61, back: S.outer, vp: VP.buttons });
    innerSleeves(P, fem, { slot: S.outer, ease: 0.008, flare: 0.012 });
    P.mat(S.shirt, K.shirt); G.collar(P, fem, { y0: 1.44, h: 0.055, gap: 0.02, r: -0.004, flare: 0.004, dip: 0.008 });
    shawl(P, fem, { slot: S.extra2, kind: K.knit });
    belt(P, shape, 1.10, { slot: S.extra, h: 0.03, kind: K.leather });
    if (P.lod < 2) { // chatelaine with keys
      const c = shape(0.7, 1.08, [0, 0, 0], 0.02); P.mat(S.metal, K.metal).bind(wRobe);
      P.tube((s) => [c[0] + 0.01 * s, c[1] - 0.16 * s, c[2] + 0.03 * s], 0.003, { seg: 3, rings: 3 });
      for (let i = 0; i < 3; i++) P.box([c[0] + (i - 1) * 0.014, c[1] - 0.19 - (i % 2) * 0.015, c[2] + 0.035], [0.004, 0.028, 0.003]);
    }
    feet(P, fem, { top: 0.3 });
  },
  // ---- caretaker: shabby long coat, muffler, waistcoat
  caretaker(P, fem) {
    const inner = G.innerTorso(P, fem, 'waistcoat', true);
    void inner;
    G.trousers(P, fem, { covered: true, loose: 1, hemR: 0.062, boot: 0.14 });
    outer(P, fem, { hem: 0.36, ease: 0.034, flare: 0.13, loose: 0.9, foldAmp: 0.03, foldN: 10, foldY: 1.3, seed: 62, nv: [20, 10, 6, 3], nu: [48, 22, 12, 6], vp: 0,
      openK: [[0.3, 0.5], [0.9, 0.36], [1.25, 0.42], [1.46, 0.7]], facing: (y) => 0.03 + 0.04 * sstep(1.1, 1.35, y), facingFrom: 1.0, facingSlot: S.outer, facingKind: K.cloth,
      hemFn: (th) => 0.025 * Math.sin(th * 7) + 0.02 * Math.sin(th * 13 + 1), hemBlend: 0.2 });
    G.sleeves(P, { fem, t1: WR - 0.02, ease: 0.022, flare: 0.012, folds: 1.8 }, S.outer, K.cloth, S.lining, 0);
    highCollar(P, fem, { h: 0.07, flare: 0.03, front: 0.6, r: 0.02, base: 0.02, gap: 0.75 });
    G.scarf(P, fem, { thick: 0.85, long: false });
    if (P.lod < 2) { // key ring
      const c = torsoPt(fem, -1.0, 0.98, 0.075); P.mat(S.metal, K.metal).bind(wTorso);
      P.tube((s) => [c[0] - 0.01, c[1] - 0.05 + Math.cos(s * TAU) * 0.04, c[2] + Math.sin(s * TAU) * 0.04], 0.004, { seg: 4, rings: 10 });
      for (let i = 0; i < 4; i++) P.box([c[0] - 0.012, c[1] - 0.12, c[2] + (i - 1.5) * 0.018], [0.003, 0.035, 0.005]);
    }
  },
  //---- gamekeeper: massive patched greatcoat, fur collar, broad belt
  keeper(P, fem) {
    const inner = G.innerTorso(P, fem, 'tunic', true);
    void inner;
    for (let k = 0; k < 2; k++) { P.mat(S.bottom, K.cloth); buildLeg(P, k, { fem, y0: 0.3, y1: 0.95, ease: 0.02, loose: 0.8, hemR: 0.07, n: [10, 5, 3, 2], inf: 0.02 }); buildShoe(P, k, { boot: 0.36, bulk: 0.016, wide: 1.2, scale: 1.08 }); }
    G.pelvisCover(P, fem);
    const { shape, g } = outer(P, fem, { hem: 0.36, ease: 0.045, shoulderEase: 0.012, flare: 0.14, loose: 1, hangY: 1.28, foldAmp: 0.03, foldN: 10, foldY: 1.2, seed: 63, nv: [20, 10, 6, 3], nu: [48, 22, 12, 6], vp: 0, kind: K.cloth,
      openK: [[0.3, 0.36], [0.9, 0.26], [1.25, 0.36], [1.46, 0.7]], facing: 0.06, facingSlot: S.extra2, facingKind: K.fur, facingLift: 0.012, facingRoll: 0.02 });
    G.sleeves(P, { fem, t1: WR - 0.04, ease: 0.032, flare: 0.012, folds: 1.6, inf: 0.02 }, S.outer, K.cloth, S.lining, 0);
    if (P.lod < 3) for (let k = 0; k < 2; k++) { P.mat(S.extra2, K.fur); limbBand(P, k, WR - 0.12, WR - 0.035, 0.056, { fem, bulge: 0.014 }); }
    furCollar(P, fem, { r: 0.058, off: 0.06, gap: 0.75 });
    belt(P, garmentShape({ fem, ease: 0.03, loose: 0.6 }), 1.02, { h: 0.07, lift: 0.01, arc: [-1.2, 1.2], buckleK: 0.45 });
    pouch(P, shape, 1.0, 0.93, 1.5); pouch(P, shape, -1.05, 0.95, 1.4); pouch(P, shape, 1.6, 0.96, 1.2);
    if (P.lod < 2) for (const s of [1, -1]) { // big patch pockets
      P.mat(S.outer, K.leather, -1, 0);
      const c = shape(s * 0.75, 0.80, [0, 0, 0], 0.0); void c;
    }
    void g;
  },
  // ---- coach: sporty knee-length tunic, bracers, short cape, tall boots
  coach(P, fem) {
    const { shape } = outer(P, fem, { hem: 0.56, ease: 0.02, flare: 0.16, flareY: 1.05, loose: 0.3, cinch: 0.004, foldAmp: 0.02, foldN: 10, foldY: 1.05, seed: 64, nv: [16, 9, 5, 3], nu: [44, 20, 12, 6], vp: VP.plainTrim,
      openK: [[0.5, 0.30], [0.8, 0.12], [1.0, 0.02], [1.3, 0.02], [1.46, 0.3]] });
    underRobe(P, fem, { covered: true, hem: 0.6, flare: 0.1, g: { nu: [8, 4, 3, 2] } });
    innerSleeves(P, fem, { slot: S.outer, ease: 0.012 });
    if (P.lod < 3) for (let k = 0; k < 2; k++) { P.mat(S.extra, K.leather); limbBand(P, k, 0.36, WR - 0.01, 0.02, { fem, rfn: (t, r) => r + 0.008 * sstep(0.5, 0.36, t) }); }
    belt(P, shape, 1.07, { h: 0.05, lift: 0.01 });
    if (P.lod < 3) { P.mat(S.extra, K.leather); strip(P, [onFront(shape, 0.12, 1.42, 0.012), onFront(shape, 0.02, 1.27, 0.016), onFront(shape, -0.12, 1.09, 0.014)], 0.018, { flags: 0, skin: wTorso }); }
    highCollar(P, fem, { h: 0.055, flare: 0.012, r: 0.004, front: 0.7, gap: 0.3 });
    longCape(P, fem, { hem: 0.72, slot: S.extra2, back: S.lining, span: 1.5, vp: VP.plainTrim });
    for (let k = 0; k < 2; k++) { P.mat(S.bottom, K.cloth); buildLeg(P, k, { fem, y0: 0.4, y1: 0.93, ease: 0.008, n: [8, 4, 2, 1] }); buildShoe(P, k, { fem, boot: 0.47, bulk: 0.004 }); }
    if (P.lod < 2) { P.mat(S.metal, K.metal); blobOn(P, onFront(shape, -0.03, 1.30, 0.03), [0.008, 0.016, 0.008], { skin: wTorso }); }
  },
  // ---- generic staff: jerkin / overdress with apron or tabard
  staffA(P, fem) { // work tunic, belt, trousers, short mantle
    const { shape } = outer(P, fem, { hem: 0.62, ease: 0.02, flare: 0.14, flareY: 1.05, loose: 0.6, cinch: 0.008, cinchY: 1.04, foldAmp: 0.022, foldN: 12, foldY: 1.1, seed: 65, nv: [14, 8, 5, 3], nu: [40, 18, 10, 6], vp: VP.lacing, back: S.outer });
    innerSleeves(P, fem, { slot: S.shirt, ease: 0.012, rfn: (t, r) => r + 0.008 * gauss(t, 0.38, 0.08) });
    belt(P, shape, 1.04, { h: 0.045, lift: 0.01 });
    pouch(P, shape, -1.1, 0.99, 1);
    G.trousers(P, fem, { covered: true, boot: 0.3, top: 0.95 });
  },
  staffB(P, fem) { // kirtle with laced bodice and apron
    const { shape } = outer(P, fem, { hem: 0.12, ease: 0.014, flare: 0.18, flarePow: 0.85, flareY: 1.08, loose: 0.2, cinch: 0.004, foldAmp: 0.03, foldN: 13, foldY: 1.08, seed: 66, back: S.outer, vp: VP.bodice });
    innerSleeves(P, fem, { slot: S.shirt, ease: 0.012, t1: 0.40, rfn: (t, r) => r + 0.01 * gauss(t, 0.3, 0.08) });
    for (let k = 0; k < 2; k++) { P.mat(S.skin, K.skin); buildSleeve(P, k, { fem, t0: 0.38, t1: WR + 0.01, ease: -0.002, folds: 0, n: [5, 3, 1, 1], seg: [12, 8, 5, 4], rigidEnd: 0.6 }); }
    apron(P, fem, shape, { hem: 0.3, bib: false, slot: S.extra2, kind: K.shirt, w: 1.1 });
    feet(P, fem, { top: 0.35 });
  },
};

function apron(P, fem, shape, o) {
  const top = o.bib ? 1.36 : 1.10, hem = o.hem, w = o.w ?? 1;
  P.mat(o.slot ?? S.shirt, o.kind ?? K.cloth, o.slot ?? S.shirt, 0);
  const half = (y) => (o.bib ? mix(w * mix(1, 0.9, sstep(0.9, 0.3, y)), 0.45, sstep(1.08, 1.16, y)) * mix(1, 0.85, sstep(1.2, 1.36, y)) : w);
  const afn = (th, y, out, e = 0) => { shape(th, y, out, 0.012 + e + 0.006 * sstep(1.0, 0.4, y)); afn.fo = shape.fo || 0; return out; };
  buildShell(P, { fem, shapeFn: afn, top, hem, arc: (y) => [-half(y), half(y)], nu: [20, 10, 6, 3], nv: [18, 9, 5, 3],
    rows: P.lod < 3 ? (l) => { const n = [16, 8, 5][l], r = []; for (let i = 0; i <= n; i++) r.push(mix(hem, 1.07, i / n)); if (o.bib) r.push(1.10, 1.13, 1.17, ...(l ? [1.27, top] : [1.22, 1.27, 1.32, top])); else r.push(top); return r; } : undefined,
    hemFn: (th, s) => 0.07 * (Math.abs(s * 2 - 1) ** 3), hemBlend: 0.2 });
  // shapeFn above loses fold info; acceptable
  if (o.bib && P.lod < 3) for (const s of [1, -1]) {
    P.mat(o.slot ?? S.shirt, o.kind ?? K.cloth);
    const a = shape(s * 0.36, top - 0.01, [0, 0, 0], 0.016), b = shape(s * 0.75, 1.44, [0, 0, 0], 0.012), c = shape(s * (PI - 0.5), 1.40, [0, 0, 0], 0.012), d = shape(s * (PI - 0.1) - s * 0.0, 1.25, [0, 0, 0], 0.012);
    strip(P, o.straps ? [a, b, c, d, shape(PI + s * 0.4, 1.10, [0, 0, 0], 0.014)] : [a, b, c], 0.018, { flags: 0, skin: wTorso, n: P.r(10, 6, 3), out: (p) => norm([p[0], (p[1] - 1.36) * 2, p[2]]) });
  }
  if (!o.bib) { P.mat(o.slot ?? S.shirt, o.kind ?? K.shirt); G.band(P, shape, 1.075, 1.105, { lift: 0.016 }); }
}
