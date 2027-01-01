// Garments and costume parts.
import { sstep, gauss, mix, sat, clamp, profile, curve, norm, sub, cross, dot, add, mad, mul, len, lerp3, PI, TAU, noise3, makeRng, spline } from './util.js';
import { B, S, K, BIND, UPPER_LEN, FORE_LEN, HIP } from './rig.js';
import { F_SKIRT, Weights } from './mesher.js';
import { torsoPt, torsoDims, torsoInf, wTorso, wRobe, wSkirt, wArm, wLeg, armPt, armT, armInf, legInf, AD, AO, garmentShape, buildShell, buildSleeve, buildLeg, buildShoe, buildHand, sect, makeFolds } from './body.js';

export const VP = { robe: 1, cuff: 2, scarf: 3, tie: 4, rib: 5, mask: 6, crest: 7, buttons: 8, placket: 9, jumper: 10, waistcoat: 11, shirt: 12, lacing: 13, jersey: 14, bodice: 15, furTrim: 16, plainTrim: 17 };

const WR = UPPER_LEN + FORE_LEN;

// ------------------------------------------------------------------ helpers
/** Strip following the front edge of an open shell (lapel / facing). */
function facing(P, shape, open, y0, y1, width, o = {}) {
  const n = o.n ?? P.r(14, 7, 4, 2), m = P.r(3, 2, 1, 1);
  const lift = o.lift ?? 0.006;
  P.bind(o.skin || wRobe).flag(o.flags ?? F_SKIRT);
  for (const s of [1, -1]) {
    P.patch(m, n, (u, t, v) => {
      const y = mix(y0, y1, t);
      const a0 = open(y);
      const w = typeof width === 'function' ? width(y, t) : width;
      const q = shape(a0, y, [0, 0, 0]);
      const rad = Math.max(0.06, Math.hypot(q[0], q[2]));
      const da = (w / rad) * u - (o.over ?? 0.004) / rad;
      const th = s > 0 ? a0 + da : TAU - a0 - da;
      const bulge = lift + (o.roll ?? 0.006) * Math.sin(u * PI) * (1 - 0.3 * u);
      const p = shape(th, y, [0, 0, 0], bulge * (u > 0.99 ? 0.3 : 1));
      v.p = p; v.a = u; v.b = t; v.c = o.trim ? Math.min(u, 1 - u) * w * 3 : 1; v.d = o.trim ? (y - y0) * 1.5 : 1;
      v.ao = 0.85 + 0.15 * u; v.cav = 0.55;
      v.sway = sat((0.95 - y) / 0.8);
      torsoInf(v, p[0], y, p[2]);
    }, { flip: s < 0 });
  }
  P.flag(0);
}

/** Band around the torso (belt, sash, hem rib). */
function band(P, shape, y0, y1, o = {}) {
  const n = o.n ?? P.r(32, 16, 10, 6), lift = o.lift ?? 0.008;
  P.bind(o.skin || wRobe).flag(o.flags ?? 0);
  const rows = P.lod < 2 ? [0, 0.15, 0.85, 1] : [0, 1];
  const arc = o.arc || [0, TAU];
  P.patch(n, rows.length - 1, (s, t, v) => {
    const th = mix(arc[0], arc[1], s) + (o.arc ? 0 : PI);
    let y = mix(y0, y1, t) + (o.tilt ? o.tilt(th) : 0);
    const edge = P.lod < 2 && (t === 0 || t === 1) ? -0.004 : lift;
    const p = shape(th, y, [0, 0, 0], edge + (o.puff || 0) * Math.sin(t * PI));
    v.p = p; v.a = t; v.c = 1; v.d = 1; v.ao = 0.9;
    torsoInf(v, p[0], y, p[2]);
    if (o.attr) o.attr(v, th, t);
  }, { vs: rows, wrap: !o.arc });
  P.flag(0);
}

/** Standing or turned collar around the neck. */
function collar(P, fem, o = {}) {
  const y0 = o.y0 ?? 1.425, h = o.h ?? 0.05, r0 = o.r ?? 0.0, flare = o.flare ?? 0.0;
  const gap = o.gap ?? 0.25, n = P.r(20, 12, 8, 6);
  const d = torsoDims(fem, 1.47);
  P.bind(o.skin || ((w, x, y, z) => { wTorso(w, x, Math.min(y, 1.47), z); }));
  const rows = P.lod < 2 ? 3 : 1;
  P.patch(n, rows, (s, t, v) => {
    const g = typeof gap === 'function' ? gap(t) : gap;
    const th = g + s * (TAU - 2 * g);
    const c = Math.cos(th), sn = Math.sin(th);
    const hh = (typeof h === 'function' ? h(th) : h);
    const base = torsoPt(fem, th, y0, 0.012 + r0 + (o.base || 0));
    const top = [sn * (d[0] + 0.012 + r0 + flare), 0, d[3] + c * ((c > 0 ? d[1] : d[2]) + 0.012 + r0 + flare)];
    const dip = (o.dip ?? 0.02) * Math.max(c, 0);
    let k = t;
    v.p = [mix(base[0], top[0], Math.min(1, k * 1.6)), y0 + hh * t - dip * (0.5 + t * 0.5), mix(base[2], top[2], Math.min(1, k * 1.6))];
    if (o.fold) { const f = sstep(0.5, 1, t) * o.fold; v.p[0] += sn * f; v.p[2] += c * f; }
    v.a = t; v.ao = mix(0.7, 1, t); v.c = Math.min(s, 1 - s) * 0.3; v.d = (1 - t) * hh;
    v.m[3] = 0;
  }, { wrap: gap === 0 });
}

export const neckR = (fem) => (fem ? 0.045 : 0.052);
function shirtCollar(P, fem, shape) {
  if (P.lod > 2) return;
  P.mat(S.shirt, K.shirt);
  P.bind((w, x, y, z) => { wTorso(w, x * 0.5, 1.44, z); w.toward(B.neck, 0.3 * sstep(1.44, 1.48, y)); });
  const r = neckR(fem) + 0.007, zc = -0.008;
  // folded collar: one strip from the right point around the back to the left point.
  // t: 0 = inside base, 0.4 = fold, 1 = outer edge
  const n = P.r(22, 12, 8), rows = P.lod === 0 ? [0, 0.3, 0.42, 0.55, 0.8, 1] : P.lod === 1 ? [0, 0.42, 0.7, 1] : [0.3, 0.45, 1];
  const gap = 0.16;
  P.patch(n, rows.length - 1, (s, t, v) => {
    const th = gap + s * (TAU - 2 * gap), a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th)));
    const front = sstep(1.5, 0.2, a);
    const yTop = 1.476 - 0.026 * front - (fem ? 0.004 : 0);
    const c = Math.cos(th), sn = Math.sin(th);
    let rad, y, th2 = th;
    // point of the collar
    const pt = gauss(a, 0.40, 0.24);
    const drop = 0.024 + 0.020 * pt;
    if (t <= 0.42) { const k = t / 0.42; rad = r + 0.004 * (1 - k) + 0.002; y = mix(yTop - 0.035, yTop, k); }
    else {
      const k = (t - 0.42) / 0.58;
      rad = r + 0.003 + k * (0.011 + 0.008 * front); y = yTop - drop * k * (a < 0.42 ? mix(0.75, 1.1, sstep(0.16, 0.42, a)) : 1.1 - 0.1);
      th2 = th + Math.sign(Math.sin(th)) * 0.10 * k * pt;
    }
    let p = [Math.sin(th2) * rad, y, zc + Math.cos(th2) * rad * 1.04];
    if (t > 0.42 && shape) { // stay outside the garment
      const q = shape(th2, Math.min(y, 1.46), [0, 0, 0], 0.005);
      const rq = Math.hypot(q[0], q[2] - zc), k = (t - 0.42) / 0.58;
      if (rq > rad && y < 1.462) { const rr = mix(rad, Math.min(rq, rad + mix(0.008, 0.018, front)), sstep(0.2, 1, k)); p = [Math.sin(th2) * rr, y, zc + Math.cos(th2) * rr]; }
    }
    void c; void sn;
    v.p = p; v.ao = t < 0.4 ? 0.7 : mix(1, 0.9, t);
  }, { vs: rows, flip: true });
}

function tie(P, fem, shape, yEnd = 1.08, o = {}) {
  if (P.lod > 2) return;
  P.mat(S.accent, K.satin, -1, VP.tie).bind(wTorso);
  const yTop = 1.438;
  const n = P.r(10, 5, 3);
  const kz = neckR(fem) * 1.04 - 0.008 + 0.014;
  if (P.lod < 2) P.blob([0, yTop - 0.002, kz], [0.014, 0.017, 0.010], { seg: P.r(8, 6), rings: P.r(6, 4), shape: (d) => 1 - 0.35 * sat(-d[1]), attr: (d, v) => { v.ao = 0.9; } });
  if (P.lod === 2 && o.noTip) return;
  P.patch(P.r(4, 2, 1), n, (u, t, v) => {
    const y = mix(yEnd, yTop - 0.012, t);
    const L = y - yEnd;
    let w = (0.011 + (yTop - y) * 0.062) * (o.wide || 1);
    if (!o.noTip) w *= Math.min(1, L / 0.03 + 0.05);
    const x = (u * 2 - 1) * w;
    const p = shape(0, y, [0, 0, 0], 0.006 + 0.003 * (1 - Math.abs(u * 2 - 1)));
    const sink = o.noTip ? 0.012 * sstep(0.25, 0.0, t) : 0;
    v.p = [x + (o.skew || 0) * (1 - t), y, Math.max(p[2], mix(p[2], kz, sstep(yTop - 0.06, yTop - 0.01, y))) + 0.002 - sink];
    v.u = x; v.v = y; v.ao = 0.95;
    torsoInf(v, 0, y, p[2]);
  }, { autoUV: false });
}

function crest(P, shape, x, y, size = 0.03, slot = S.scarfA) {
  if (P.lod > 1) return;
  P.mat(slot, K.cloth, -1, VP.crest).bind(wTorso);
  const n = P.r(4, 2);
  P.patch(n, n, (u, t, v) => {
    const w = t < 0.5 ? mix(0.15, 1, Math.sqrt(t / 0.5)) : 1;
    const px = x + (u * 2 - 1) * size * 0.85 * w, py = y + (t * 2 - 1) * size;
    // find theta for px
    const q = shape(0.6, py, [0, 0, 0]);
    let th = Math.asin(clamp(px / 0.19, -1, 1));
    for (let i = 0; i < 4; i++) { shape(th, py, q); th += (px - q[0]) / 0.17; }
    const p = shape(th, py, [0, 0, 0], 0.005);
    v.p = p; v.u = 0.5 + (u - 0.5) * w; v.v = t;
    torsoInf(v, p[0], p[1], p[2]);
  }, { autoUV: false });
}

/** Hood lying down the back. */
function hoodDown(P, shape, fem, o = {}) {
  const len = o.len ?? 0.30, size = o.size ?? 1;
  const nu = P.r(18, 10, 6, 4), nv = P.r(10, 6, 3, 2);
  P.mat(o.slot ?? S.outer, o.kind ?? K.cloth, o.lining ?? S.lining, 0).bind(wTorso);
  // The hood is a pouch: u across the back, t from the neckline down to the tip.
  const yTop = 1.475;
  P.patch(nu, nv, (u, t, v) => {
    const c = u * 2 - 1; // -1..1
    // outline narrows to a soft point
    const wdt = (1 - Math.pow(t, 1.8) * 0.92) * (o.width ?? 1.25);
    const th = PI + c * wdt * (0.75 + 0.25 * sstep(0, 0.25, t));
    const y = yTop - t * len + (1 - t) * 0.0 - Math.abs(c) * 0.03 * (1 - t);
    const puff = (Math.sin(Math.min(1, t * 1.15) * PI) * 0.045 + 0.018) * size * Math.pow(Math.max(0, 1 - c * c), 0.6);
    const fold = P.lod < 2 ? Math.sin(c * 7 + t * 3) * 0.006 * t + Math.sin(t * 16 + c * 2) * 0.004 : 0;
    const p = shape(th, Math.min(y, 1.47), [0, 0, 0], 0.008 + puff * sstep(1.0, 0.8, t * 0.98 + 0.0) + fold + 0.01 * (1 - t));
    p[1] = y + 0.012 * (1 - t);
    v.p = p; v.cav = sat(0.55 + fold * 40); v.ao = mix(1, 0.75, Math.abs(c) * 0.6 + (t > 0.9 ? 0.3 : 0)); v.c = 1; v.d = 1;
    torsoInf(v, p[0], y, p[2]);
  }, { flip: true });
  // rolled rim showing the lining, running around the neck to the front
  if (P.lod < 3) {
    const rim = (s) => {
      const c = s * 2 - 1, th = PI + c * (PI - (o.frontGap ?? 0.55));
      const back = Math.max(0, -Math.cos(th));
      const y = 1.462 - 0.012 * (1 - back) - 0.035 * Math.max(0, Math.cos(th)) - (o.rimDrop ?? 0.075) * back * back;
      const p = shape(th, Math.min(y, 1.468), [0, 0, 0], 0.008 + 0.035 * back * back * size);
      p[1] = y + 0.004;
      return p;
    };
    P.mat(o.lining ?? S.lining, K.satin, -1, 0);
    P.tube(rim, (s) => (0.010 + 0.018 * Math.pow(Math.sin(s * PI), 2)) * size * Math.min(1, Math.sin(s * PI) * 6 + 0.3), {
      seg: P.r(8, 5, 4), rings: P.r(22, 12, 6), sy: 0.75, up: [0, 1, 0],
      attr: (s, a, v) => { v.ao = 0.75 + 0.25 * sat(Math.cos(a) * 0.5 + 0.5); torsoInf(v, v.p[0], v.p[1], v.p[2]); v.cav = 0.5 + 0.2 * Math.sin(s * 40); },
    });
  }
}

function sleeves(P, g, slot = S.outer, kind = K.cloth, back = S.lining, pat = VP.cuff) {
  if (g.soft === undefined && kind === K.cloth) g = { ...g, soft: 0.7 };
  for (let k = 0; k < 2; k++) { P.mat(slot, kind, back, pat); buildSleeve(P, k, g); }
}
function cuffs(P, fem, slot = S.shirt, kind = K.shirt) {
  if (P.lod > 1) return;
  for (let k = 0; k < 2; k++) { P.mat(slot, kind); buildSleeve(P, k, { fem, t0: WR - 0.16, t1: WR - 0.005, ease: 0.006, folds: 0.5, n: [4, 2], seg: [10, 6], rigidEnd: 0.6, attr: (o, t) => { o.ao *= mix(0.5, 1, sstep(WR - 0.12, WR - 0.02, t)); } }); }
}

// ------------------------------------------------------------------ student garments
const bodyShape = (fem, ease = 0.008, extra = {}) => garmentShape({ fem, ease, loose: 0.25, flare: 0.02, hem: 0.85, foldAmp: 0.004, foldN: 9, foldY: 1.2, seed: 5, neckEase: 0.8, ...extra });

function innerTorso(P, fem, kind, covered) {
  const shape = bodyShape(fem, kind === 'shirt' ? 0.006 : 0.011, kind === 'shirt' ? { loose: 0.45, foldAmp: 0.006 } : {});
  const vp = { jumper: VP.jumper, waistcoat: VP.waistcoat, shirt: VP.shirt, jersey: VP.jersey, tunic: VP.buttons, bodice: VP.bodice, plain: 0 }[kind];
  const hem = kind === 'shirt' ? 0.97 : kind === 'waistcoat' ? 0.93 : 0.90;
  const mk = kind === 'shirt' ? K.shirt : kind === 'jumper' ? K.knit : K.cloth;
  P.mat(kind === 'shirt' ? S.shirt : S.top, mk, -1, vp);
  const g = {
    fem, shapeFn: shape, top: 1.462, hem, flags: 0, skin: (w, x, y, z) => { wTorso(w, x, y, z); if (y < 0.95) { const k = x > 0 ? 0 : 1; w.toward(B.thigh[k], sstep(0.95, 0.85, y) * 0.35 * sstep(0.02, 0.1, Math.abs(x))); } },
    nu: covered ? [22, 10, 6, 4] : [40, 20, 10, 6], nv: [18, 9, 5, 3],
    topFn: (th) => -0.03 * Math.max(0, Math.cos(th)) * (kind === 'bodice' ? 1 : 1), topBlend: 0.08,
    attr: (o, th, y) => {
      if (covered) o.ao *= mix(1, 0.55, sstep(0.3, 1.1, Math.abs(Math.atan2(Math.sin(th), Math.cos(th)))));
      o.sway = 0; o.b = 1; o.a = 0;
      if (kind === 'jumper' && y < hem + 0.05) o.cav = 0.5 + 0.3 * Math.sin(th * 60) * 0;
    },
  };
  if (kind === 'waistcoat') g.hemFn = (th) => { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))); return -0.05 * gauss(a, 0.25, 0.3) + 0.02 * gauss(a, 0, 0.08); }, g.hemBlend = 0.1;
  if (covered) g.arc = (y) => (P.lod >= 2 ? [-0.9, 0.9] : [-1.5, 1.5]);
  buildShell(P, g);
  return shape;
}

function schoolTop(P, fem, kind, covered) {
  const shape = innerTorso(P, fem, kind, covered);
  shirtCollar(P, fem, shape);
  if (kind === 'shirt') tie(P, fem, shape, 1.07, { skew: 0.004 });
  else if (P.lod < 2) tie(P, fem, shape, kind === 'waistcoat' ? 1.26 : 1.305, { noTip: true });
  if (kind !== 'shirt' && !covered) crest(P, shape, 0.085, 1.315, 0.024);
  if (!covered) {
    if (kind === 'jumper') sleeves(P, { fem, t1: WR - 0.02, ease: 0.010, folds: 1.2, rfn: (t, r) => r + 0.004 * gauss(t, WR - 0.09, 0.03) - 0.004 * sstep(WR - 0.07, WR - 0.05, t) }, S.top, K.knit, -1, 0);
    else {
      // shirt sleeves; rolled for the summer variant
      const rolled = kind === 'shirt';
      sleeves(P, { fem, t1: rolled ? 0.36 : WR - 0.01, ease: 0.011, folds: 1.4, flare: rolled ? 0.004 : 0.006, bell0: 0.3 }, S.shirt, K.shirt, -1, 0);
      if (rolled) for (let k = 0; k < 2; k++) {
        if (P.lod < 2) { P.mat(S.shirt, K.shirt); buildSleeve(P, k, { fem, t0: 0.325, t1: 0.375, ease: 0.02, folds: 1, n: [4, 2], seg: [14, 8], rfn: (t, r) => r + 0.006 * Math.sin(((t - 0.325) / 0.05) * PI) }); }
        P.mat(S.skin, K.skin); buildSleeve(P, k, { fem, t0: 0.34, t1: WR + 0.01, ease: -0.002, folds: 0, n: [7, 4, 2, 1], seg: [12, 8, 5, 4], rigidEnd: 0.6, attr: (o, t) => { o.b = 0.25; o.ao *= mix(0.6, 1, sstep(0.36, 0.42, t)); } });
      }
    }
    if (kind === 'shirt') { // belt
      P.mat(S.shoes, K.leather);
      band(P, bodyShape(fem, 0.012), 0.975, 1.01, { lift: 0.006 });
    }
  } else cuffs(P, fem, kind === 'jumper' ? S.top : S.shirt, kind === 'jumper' ? K.knit : K.shirt);
}

function pelvisCover(P, fem, slot = S.bottom, y0 = 0.80, y1 = 1.0) {
  if (P.lod === 3) return;
  P.mat(slot, K.cloth);
  buildShell(P, { fem, ease: 0.004, top: y1, hem: y0, loose: 0, flare: 0, flags: 0, nu: [24, 12, 8, 6], nv: [6, 3, 2, 1], flareY: 0.8,
    skin: (w, x, y, z) => { w.add(B.pelvis, 1); const k = x > 0 ? 0 : 1; w.toward(B.thigh[k], sstep(0.95, 0.82, y) * 0.6 * sstep(0.0, 0.08, Math.abs(x))); },
    attr: (o) => { o.sway = 0; o.ao = 0.8; } });
}

function trousers(P, fem, o = {}) {
  pelvisCover(P, fem, S.bottom, 0.80, o.top ?? 1.0);
  for (let k = 0; k < 2; k++) {
    P.mat(S.bottom, K.cloth, S.bottom);
    buildLeg(P, k, { fem, y0: o.y0 ?? 0.075, y1: 0.95, ease: o.covered ? 0.006 : 0.010, loose: o.loose ?? 0.85, hemR: o.hemR ?? 0.056, aoTop: o.aoTop ?? (o.covered ? 0.6 : 0.85), n: o.covered ? [14, 7, 4, 2] : undefined });
    if (!o.noShoes) buildShoe(P, k, { fem, boot: o.boot });
  }
}

function skirtLegs(P, fem, o = {}) {
  const hem = o.hem ?? 0.50;
  P.mat(S.bottom, K.cloth, S.bottom, 0);
  const pleats = 14;
  buildShell(P, {
    fem, top: 1.03, hem, ease: o.covered ? 0.006 : 0.012, loose: 0, flare: o.flare ?? (o.covered ? 0.025 : 0.15), flareY: 0.99, foldAmp: 0.006, foldN: 12, foldY: 0.95, seed: 21, flags: 0,
    nu: o.covered ? [42, 16, 10, 6] : [56, 20, 10, 6], nv: [7, 4, 2, 2], fixedRes: true,
    shape: (th, y) => { if (P.lod > 0 || o.noPleat) return 0; const q = ((th / TAU) * pleats) % 1; return (Math.abs(q - 0.5) * 2 - 0.5) * 0.016 * sstep(0.97, 0.7, y); },
    attr: (v, th, y) => { if (P.lod === 0 && !o.noPleat) { const q = ((th / TAU) * pleats) % 1; v.cav = sat(0.5 + (Math.abs(q - 0.5) * 2 - 0.5) * sstep(0.97, 0.7, y)); } v.sway *= 0.5; if (o.covered) v.ao *= 0.8; },
  });
  for (let k = 0; k < 2; k++) {
    P.mat(S.legs, K.knit, -1, 0);
    buildLeg(P, k, { fem, y0: 0.07, y1: o.legTop ?? 0.80, ease: 0.002, aoTop: 0.6, n: [14, 7, 4, 2], attr: (v, y) => { v.b = 0; } });
    buildShoe(P, k, { fem, boot: o.boot, len: 0.95 });
  }
}

// ---- outer robes
function schoolRobe(P, fem, variant = 0) {
  const open = curve([[0.1, 0.27], [0.5, 0.25], [0.95, 0.24], [1.15, 0.28], [1.32, 0.40], [1.46, 0.60]]);
  const g = { fem, top: 1.468, hem: 0.12, ease: 0.021, shoulderEase: -0.008, loose: 0.9, hangY: 1.31, column: 0.7, drape: 1, flare: 0.036, flareY: 1.02, flarePow: 0.85, flareF: 1.0, flareB: 1.1, foldAmp: 0.026, foldN: 11, foldY: 1.36, hemFn: (th) => 0.006 * Math.sin(th * 3 + 1) + 0.004 * Math.sin(th * 7), hemBlend: 0.2, seed: 7 + variant + fem * 5, open, neckEase: 0.8,
    nu: [76, 28, 12, 6], nv: [19, 11, 6, 3], fixedRes: true };
  P.mat(S.outer, K.cloth, S.lining, VP.robe);
  const shape = buildShell(P, g);
  // turned-back front facing in house lining, widening into lapels on the chest
  if (P.lod < 3) {
    P.mat(S.lining, K.satin, -1, 0);
    const full = garmentShape(g);
    facing(P, P.lod < 1 ? full : shape, open, 0.14, 1.462, (y) => mix(0.016, 0.046, sstep(1.12, 1.37, y)) * mix(1, 0.55, sstep(1.40, 1.47, y)), { n: P.r(22, 10, 5), lift: 0.004, roll: 0.007 });
  }
  hoodDown(P, shape, fem, { frontGap: 0.6 });
  sleeves(P, { fem, t1: WR - 0.04, ease: 0.013, flare: 0.020, flarePow: 1.2, drop: 0.07, bell0: 0.14, folds: 1.1, seed: 3, soft: 1, seg: [16, 10, 6, 4], n: [18, 9, 4, 2] });
  if (P.lod < 2) crest(P, shape, 0.118, 1.275, 0.022);
  return shape;
}

function scarf(P, fem, o = {}) {
  const thick = o.thick ?? 1;
  const out = o.out || 0;
  const shape = garmentShape({ fem, ease: 0.030 + out, loose: 0.95, hangY: 1.31, column: 0.85, drape: 1 });
  P.mat(S.scarfA, K.knit, -1, VP.scarf);
  P.bind((w, x, y, z) => { wTorso(w, x * 0.5, 1.44, z); w.toward(B.neck, 0.25); });
  // wrap: one and a bit loops around the neck
  const R = makeRng(4);
  const loops = o.loops ?? 1;
  const wrapPath = (s, j) => {
    const th = s * TAU + 0.6;
    const c = Math.cos(th);
    const k = 1 + (thick - 1) * 0.3;
    const rx = ((fem ? 0.078 : 0.086) + j * -0.006 + (j ? 0 : 0.008)) * k, rz = ((fem ? 0.076 : 0.083) + (j ? -0.004 : 0.008)) * k;
    return [Math.sin(th) * rx, 1.452 - 0.03 * Math.max(c, 0) + j * 0.034 * thick + 0.008 * Math.sin(th + j * 2 + 1), -0.012 + c * rz + 0.014 * Math.max(c, 0)];
  };
  const nl = P.lod < 2 ? 2 : 1;
  for (let j = 0; j < nl; j++) {
    P.tube((s) => wrapPath(s, j), (s, a) => (0.029 - j * 0.003) * thick * (nl === 1 ? 1.3 : 1) * (1 + 0.10 * Math.sin(s * TAU * 3 + j * 2) + (P.lod ? 0 : 0.05 * Math.sin(s * 70 + a * 2))), {
      seg: P.r(8, 5, 4, 3), rings: P.r(24, 12, 7, 5), up: [0, 1, 0], sx: 1.1, sy: 0.85,
      uvS: 0.12, uvT: 0.62, autoUV: false,
      attr: (s, a, v) => { v.v = s * 0.62 + j * 0.05; v.u = (a / TAU) * 0.15; v.ao = (0.62 + 0.38 * sat(0.5 - Math.sin(a) * 0.6 + Math.cos(a) * 0.3)); v.cav = 0.5 + 0.25 * Math.sin(s * 50 + a); },
    });
  }
  // tails
  const tail = (x0, x1, yEnd, zoff, wdt, back, ph) => {
    const n = P.r(12, 6, 3, 2);
    const path = (t) => {
      const y = mix(1.445, yEnd, t), x = mix(x0, x1, sstep(0, 0.6, t)) + Math.sin(t * 5 + ph) * 0.008;
      let z;
      const yy = Math.min(y, 1.44), th = Math.asin(clamp(x / 0.2, -0.9, 0.9));
      if (back) { const qb = shape(PI - th, yy, [0, 0, 0]); z = qb[2] - 0.03 - zoff - 0.045 * gauss(y, 1.36, 0.1); }
      else {
        // hang from the chest: never tuck back in below the bust
        const q = shape(th, Math.max(yy, 1.27), [0, 0, 0]), q2 = shape(th, yy, [0, 0, 0]);
        z = Math.max(q2[2], yy < 1.27 ? q[2] - (1.27 - yy) * 0.12 : -1) + 0.016 + zoff;
      }
      z = mix(back ? -0.10 : 0.08, z, sstep(0, 0.12, t));
      return [x, y, z];
    };
    P.bind((w, x, y, z, v) => {
      if (back) { wTorso(w, x, y, z); return; }
      const t = v.tt; const a = sstep(0.0, 0.25, y < 1.4 ? (1.42 - y) * 4 : 0), b = sstep(1.27, 1.17, y);
      w.add(B.chest, 1 - a).add(B.scarfA, a * (1 - b)).add(B.scarfB, a * b);
    });
    const L = 1.44 - yEnd;
    const sec = P.lod === 0 ? 8 : P.lod === 1 ? 4 : 1;
    const closedSec = P.lod < 2;
    P.patch(sec, n, (s, t, v) => {
      const c = path(t);
      const a = s * TAU + (sec === 4 ? PI / 4 : 0);
      const tw = Math.sin(t * 3 + ph) * 0.3 * t + (x0 - x1) * -3;
      const wd = wdt * mix(0.7, 1, sstep(0, 0.3, t)), th = (0.008 + 0.006 * (1 - sstep(0, 0.3, t))) * thick;
      let lx, lz;
      if (closedSec) { const ca = Math.cos(a), sa = Math.sin(a); lx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.6) * wd; lz = sa * th * (sec === 4 ? 1.4 : 1) + 0.005 * Math.sin(ca * 3 + t * 9 + ph); if (sec === 4) lx *= 1.35; }
      else { lx = (s * 2 - 1) * wd; lz = 0; }
      v.p = [c[0] + lx * Math.cos(tw) - lz * Math.sin(tw), c[1], c[2] + lx * Math.sin(tw) + lz * Math.cos(tw)];
      v.u = lx + 0.1; v.v = t * L + ph * 0.03; v.tt = t;
      v.ao = mix(0.7, 1, sstep(0, 0.2, t)); v.cav = 0.5 + 0.2 * Math.sin(t * 20 + s * 6);
      v.sway = back ? 0 : 0;
      if (!back) { v.m[0] = 0; }
      torsoInf(v, c[0] * 0.3, y0c(c[1]), c[2], 0.8); v.m[0] *= 0.8;
    }, { wrap: closedSec, autoUV: false, flip: closedSec ? false : !back });
    // fringe
    if (P.lod === 0) {
      const c = path(1);
      for (let i = 0; i < 7; i++) {
        const fx = (i / 6 - 0.5) * 2 * wdt * 0.9, l = 0.035 + R() * 0.012;
        P.patch(1, 1, (s, t, v) => { v.p = [c[0] + fx + (s - 0.5) * 0.008, c[1] - t * l + 0.003, c[2] + t * 0.004]; v.u = s * 0.01; v.v = 0.01; v.tt = 1; v.ao = 0.85; torsoInf(v, c[0] * 0.3, c[1], c[2], 0.8); }, { autoUV: false });
      }
    }
  };
  const y0c = (y) => y;
  const sx = o.long ? 0.98 : 1.06;
  const wk = 1 + (thick - 1) * 0.5;
  tail(0.05, 0.085, sx, 0.012, 0.043 * wk, false, 0.5);
  if (o.backTail) tail(-0.05, -0.08, 1.12, 0.0, 0.042 * wk, true, 2);
  else if (P.lod < 3) tail(0.035, 0.005, sx + 0.08, 0.0, 0.041 * wk, false, 2.5);
}

export const GARMENTS = { schoolTop, trousers, skirtLegs, schoolRobe, scarf, innerTorso, pelvisCover, hoodDown, facing, band, collar, sleeves, cuffs, crest, tie, shirtCollar, bodyShape };
