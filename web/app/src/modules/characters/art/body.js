// Body shapes, skin weighting and garment construction.
import { sstep, gauss, mix, sat, clamp, profile, curve, norm, sub, cross, dot, add, mad, mul, len, lerp3, PI, TAU, noise3, makeRng, spline } from './util.js';
import { B, S, K, BIND, armDir, UPPER_LEN, FORE_LEN, THIGH_LEN, SHIN_LEN, HIP, SKIRT_N, SKIRT_TOP, SKIRT_MID, SKIRT_ANG, ARM_ANGLE } from './rig.js';
import { Weights, F_SKIRT, F_HEAD } from './mesher.js';

const W2 = new Weights(), W3 = new Weights();

// ------------------------------------------------------------------ torso shape
// y, halfWidth, front, back, zCentre, squareness
const TORSO_M = profile([
  [0.80, 0.060, 0.050, 0.060, 0.000, 2.0],
  [0.84, 0.135, 0.080, 0.098, -0.004, 2.2],
  [0.90, 0.160, 0.092, 0.112, -0.004, 2.3],
  [0.96, 0.158, 0.096, 0.104, 0.000, 2.3],
  [1.04, 0.143, 0.096, 0.088, 0.004, 2.3],
  [1.10, 0.140, 0.098, 0.086, 0.004, 2.3],
  [1.18, 0.148, 0.106, 0.094, 0.002, 2.4],
  [1.26, 0.160, 0.114, 0.104, 0.000, 2.5],
  [1.32, 0.166, 0.110, 0.106, -0.004, 2.6],
  [1.37, 0.168, 0.094, 0.098, -0.010, 2.6],
  [1.405, 0.158, 0.076, 0.084, -0.014, 2.5],
  [1.432, 0.120, 0.064, 0.070, -0.016, 2.3],
  [1.455, 0.078, 0.058, 0.062, -0.016, 2.1],
  [1.48, 0.062, 0.056, 0.058, -0.014, 2.0],
]);
const TORSO_F = profile([
  [0.80, 0.060, 0.050, 0.060, 0.000, 2.0],
  [0.84, 0.142, 0.080, 0.102, -0.004, 2.2],
  [0.90, 0.170, 0.092, 0.118, -0.004, 2.3],
  [0.96, 0.164, 0.094, 0.108, 0.000, 2.3],
  [1.04, 0.136, 0.090, 0.084, 0.004, 2.3],
  [1.10, 0.124, 0.088, 0.080, 0.006, 2.3],
  [1.17, 0.132, 0.098, 0.086, 0.004, 2.4],
  [1.25, 0.144, 0.108, 0.096, 0.000, 2.5],
  [1.32, 0.150, 0.102, 0.098, -0.004, 2.6],
  [1.37, 0.154, 0.086, 0.092, -0.010, 2.6],
  [1.405, 0.146, 0.070, 0.080, -0.014, 2.5],
  [1.432, 0.110, 0.058, 0.066, -0.016, 2.3],
  [1.455, 0.070, 0.052, 0.056, -0.016, 2.1],
  [1.48, 0.056, 0.050, 0.052, -0.014, 2.0],
]);

export const SHOULDER_SHIFT = 0.022; // outward shift of the shoulder joint at girth 1
export const HIP_SHIFT = 0.012;

const _t = [0, 0, 0, 0, 0];
export function torsoDims(fem, y, out = [0, 0, 0, 0, 0]) { return (fem ? TORSO_F : TORSO_M)(y, out); }

/** Point on the torso surface. off = outward offset. */
export function torsoPt(fem, th, y, off = 0, out = [0, 0, 0]) {
  const d = torsoDims(fem, y, _t);
  return sect(d[0] + off, d[1] + off, d[2] + off, d[3], d[4], th, y, out, fem);
}
export function sect(w, f, b, zc, sq, th, y, out, fem) {
  const s = Math.sin(th), c = Math.cos(th), e = 2 / sq;
  const sx = Math.sign(s) * Math.pow(Math.abs(s), e), sz = Math.sign(c) * Math.pow(Math.abs(c), e);
  let x = sx * w, z = zc + sz * (c > 0 ? f : b);
  if (fem !== undefined && c > 0) {
    const ax = Math.abs(x);
    if (fem) z += 0.024 * gauss(ax, 0.075, 0.05) * gauss(y, 1.265, 0.05) * sstep(0, 0.5, c);
    else z += 0.008 * gauss(ax, 0.075, 0.055) * gauss(y, 1.29, 0.05) * sstep(0, 0.5, c);
  }
  out[0] = x; out[1] = y; out[2] = z;
  return out;
}

/** Girth displacement + belly morph for torso-attached geometry. */
export function torsoInf(o, x, y, z, k = 1) {
  const r = Math.hypot(x, z) || 1;
  const nx = x / r, nz = z / r;
  // amount of radial growth at girth=1
  const g = (0.030 + 0.022 * gauss(y, 1.08, 0.16) + 0.006 * gauss(y, 0.92, 0.1)) * sstep(1.50, 1.40, y) ;
  const side = Math.abs(nx);
  let gx = nx * g * mix(0.8, 1.0, side), gz = nz * g * (nz > 0 ? 1.25 : 0.8);
  // shoulders follow the joint shift
  const sh = sstep(1.25, 1.38, y) * sstep(0.04, 0.16, Math.abs(x));
  gx = mix(gx, Math.sign(x) * SHOULDER_SHIFT, sh * 0.8);
  const low = sstep(0.9, 0.5, y);
  o.inf[0] = gx * k * mix(1, 0.8, low); o.inf[1] = 0; o.inf[2] = gz * k * mix(1, 0.8, low);
  // belly
  o.m[0] = sat(gauss(y, 1.07, 0.15) * sstep(-0.3, 0.8, nz)) * k;
  o.m[0] = Math.max(o.m[0], sat(sstep(1.07, 0.95, y) * sstep(0.2, 0.9, y) * sstep(0.0, 0.9, nz)) * 0.75 * k * (y < 1.07 ? 1 : 0));
}

// ------------------------------------------------------------------ weights
export function wTorso(w, x, y, z) {
  const a = sstep(0.98, 1.12, y), b = sstep(1.13, 1.29, y);
  const n = sstep(1.45, 1.53, y) * 0.8;
  w.add(B.pelvis, 1 - a).add(B.spine, a * (1 - b)).add(B.chest, b * (1 - n)).add(B.neck, b * n);
  const ax = Math.abs(x);
  if (ax > 0.06 && y > 1.25) {
    const k = x > 0 ? 0 : 1;
    const c = sstep(0.06, 0.16, ax) * sstep(1.27, 1.38, y);
    w.toward(B.clav[k], c * 0.75);
    const u = sstep(0.13, 0.21, ax) * sstep(1.28, 1.36, y) * 0.45;
    w.toward(B.upper[k], u);
  }
  return w;
}

export function wSkirt(w, x, y, z, follow = 1) {
  // angular blend between chains
  let th = Math.atan2(x, z * 1.3); if (th < 0) th += TAU;
  const f = (th / TAU) * SKIRT_N; const i0 = Math.floor(f) % SKIRT_N, i1 = (i0 + 1) % SKIRT_N;
  let t = f - Math.floor(f); t = t * t * (3 - 2 * t);
  const lo = sstep(SKIRT_MID + 0.09, SKIRT_MID - 0.09, y);
  const top = sstep(SKIRT_TOP + 0.03, SKIRT_TOP - 0.13, y) * follow;
  w.add(B.skirtA[i0], (1 - t) * (1 - lo) * top).add(B.skirtA[i1], t * (1 - lo) * top);
  w.add(B.skirtB[i0], (1 - t) * lo * top).add(B.skirtB[i1], t * lo * top);
  if (top < 1) { W3.clear(); wTorso(W3, x, Math.max(y, 0.9), z); W3.normalize(); for (const b of W3.used) w.add(b, W3.w[b] * (1 - top)); }
  return w;
}
export function wRobe(w, x, y, z) { return y > SKIRT_TOP + 0.03 ? wTorso(w, x, y, z) : wSkirt(w, x, y, z); }

/** Param along the arm: 0 at shoulder, UPPER_LEN at elbow, ... */
export function armT(k, x, y, z) {
  const s = BIND[B.upper[k]], d = AD[k];
  return (x - s[0]) * d[0] + (y - s[1]) * d[1] + (z - s[2]) * d[2];
}
export const AD = [armDir(1), armDir(-1)];
// arm frame: out = away from body (perpendicular), fwd = +Z
export const AO = [norm(cross([0, 0, 1], AD[0])), norm(cross(AD[1], [0, 0, 1]))];
// check: cross(Z, AD0=(sin,-cos,0)) = (cos, sin, 0) -> outward & up. cross(AD1, Z) = (-cos, sin, 0).

export function armPt(k, t, out = 0, fwd = 0) {
  const s = BIND[B.upper[k]], d = AD[k], o = AO[k];
  return [s[0] + d[0] * t + o[0] * out, s[1] + d[1] * t + o[1] * out, s[2] + fwd];
}

export function wArm(w, k, t) {
  const e = sstep(UPPER_LEN - 0.06, UPPER_LEN + 0.06, t);
  const h = sstep(UPPER_LEN + FORE_LEN - 0.03, UPPER_LEN + FORE_LEN + 0.015, t);
  const c = sstep(0.09, -0.04, t);
  w.add(B.upper[k], (1 - e) * (1 - c * 0.7)).add(B.clav[k], c * 0.5).add(B.chest, c * 0.2);
  w.add(B.fore[k], e * (1 - h)).add(B.hand[k], h);
  return w;
}
export function armInf(o, k, x, y, z, amt = 0.012) {
  const t = armT(k, x, y, z), c = armPt(k, t);
  let dx = x - c[0], dy = y - c[1], dz = z - c[2]; const l = Math.hypot(dx, dy, dz) || 1;
  const g = amt * mix(1.2, 0.6, sat(t / 0.53));
  o.inf[0] = (dx / l) * g; o.inf[1] = (dy / l) * g; o.inf[2] = (dz / l) * g;
}

export function wLeg(w, k, y) {
  const ky = HIP[1] - THIGH_LEN;
  const p = sstep(HIP[1] - 0.10, HIP[1] + 0.06, y);
  const kn = sstep(ky + 0.07, ky - 0.07, y);
  const ft = sstep(0.13, 0.07, y);
  w.add(B.pelvis, p).add(B.thigh[k], (1 - p) * (1 - kn)).add(B.shin[k], kn * (1 - ft)).add(B.foot[k], ft);
  return w;
}
export function legInf(o, k, x, y, z, amt = 0.016) {
  const cx = (k ? -1 : 1) * HIP[0];
  const dx = x - cx, dz = z; const l = Math.hypot(dx, dz) || 1;
  const g = amt * mix(0.5, 1.3, sstep(0.2, 0.8, y));
  o.inf[0] = (dx / l) * g; o.inf[1] = 0; o.inf[2] = (dz / l) * g;
}

// ------------------------------------------------------------------ folds
export function makeFolds(seed, n = 9) {
  const R = makeRng(seed);
  const ph = [R() * 6, R() * 6, R() * 6, R() * 6];
  const fs = [];
  for (let i = 0; i < n; i++) fs.push({ a: ((i + R.range(-0.3, 0.3)) / n) * TAU, w: R.range(0.5, 1.0) * (TAU / n) * 0.45, amp: R.range(0.55, 1.25), drift: R.range(-0.25, 0.25), start: R.range(0, 0.35) });
  // returns roughly -1..1 ; v = 0 at top .. 1 at hem
  return (th, v) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const f = fs[i];
      let d = th - (f.a + f.drift * v); d -= TAU * Math.round(d / TAU);
      const q = d / (f.w * (0.7 + 0.5 * v));
      if (q > -3 && q < 3) s += f.amp * sstep(f.start, f.start + 0.4, v) * (Math.exp(-q * q * 1.5) - 0.45 * Math.exp(-((Math.abs(q) - 1.5) ** 2) * 2));
    }
    return s + 0.25 * Math.sin(th * 3 + ph[0] + v * 2) ;
  };
}

/** Heavy wool hanging in long vertical pipes: rounded ridges, pinched valleys, little drift. */
export function makeDrape(seed, n = 11, edge = null) {
  const R = makeRng(seed);
  const ph = R() * 6, fs = [];
  let acc = 0; const ws = [];
  for (let i = 0; i < n; i++) { const w = R.range(0.55, 1.7); ws.push(w); acc += w; }
  let at = R() * TAU;
  for (let i = 0; i < n; i++) {
    const span = (ws[i] / acc) * TAU;
    fs.push({ a: at + span / 2, w: span / 2, amp: R.range(0.35, 1.35), drift: R.range(-0.12, 0.12), start: R.range(0, 0.45), skew: R.range(-0.35, 0.35) });
    at += span;
  }
  return (th, v) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const f = fs[i];
      let d = th - (f.a + f.drift * v); d -= TAU * Math.round(d / TAU);
      let q = d / f.w;
      if (q <= -1 || q >= 1) continue;
      q = q + f.skew * (1 - q * q);
      // broad crown, narrow crease between neighbours
      const c = Math.cos(q * PI * 0.5);
      const prof = Math.pow(Math.max(c, 0), 1.1) * 1.45 - 0.6;
      s += f.amp * sstep(f.start, f.start + 0.35, v) * prof;
    }
    s += 0.18 * Math.sin(th * 2 + ph + v);
    if (edge) { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))); s *= sstep(edge, edge + 0.35, a); }
    return s;
  };
}

// ------------------------------------------------------------------ generic long garment
/**
 * g: { fem, top, hem, ease, flare, depthFlare, open(y)->half angle (0 closed), folds, foldAmp, foldN, seed,
 *      waist (cinch), nu, nv, trim, shape(th,y)->extra, hemWave, chestEase }
 */
export function garmentShape(g) {
  const fem = g.fem;
  const ease = g.ease ?? 0.02;
  const hipY = 0.93;
  const hd = torsoDims(fem, hipY);
  const drape = g.drape || 0;
  const folds = drape ? makeDrape(g.seed || 1, g.foldN || 11, g.open ? g.open(0.8) + 0.12 : null) : makeFolds(g.seed || 1, g.foldN || 11);
  const d = [0, 0, 0, 0, 0];
  const hangY = g.hangY ?? 1.27; // below this loose cloth hangs from the chest
  const cd = torsoDims(fem, hangY);
  const loose = g.loose ?? 0.5;
  const shape = (th, y, out, extra = 0) => {
    torsoDims(fem, Math.max(y, hipY), d);
    let e = ease + (g.shoulderEase ?? 0) * sstep(1.3, 1.42, y);
    e *= mix(1, g.neckEase ?? 0.6, sstep(1.40, 1.47, y));
    let w = d[0], f = d[1], b = d[2], zc = d[3], sq = d[4];
    if (y < hangY) {
      const k = loose * sstep(hangY, hangY - 0.12, y);
      w = Math.max(w, mix(w, cd[0], k)); f = Math.max(f, mix(f, cd[1] + (fem ? 0.012 : 0), k)); b = Math.max(b, mix(b, cd[2], k));
    }
    if (drape) {
      // soft, rounded shoulders and a rounder section below them
      const sh = sstep(1.30, 1.40, y) * drape;
      sq = mix(sq, 2.05, 0.7 * drape * sstep(1.15, 1.35, y));
      w -= 0.006 * sh * sstep(1.36, 1.41, y);
      if (g.column && y < 1.36) {
        // cloth falls from the shoulder blades and chest in one column
        const k = g.column * sstep(1.36, 1.2, y);
        w = Math.max(w, mix(w, Math.max(cd[0], hd[0] - 0.012), k)); b = Math.max(b, mix(b, Math.max(cd[2], hd[2] - 0.004), k)); f = Math.max(f, mix(f, cd[1] + (fem ? 0.01 : 0.002), k));
      }
    }
    if (g.cinch) { const c = g.cinch * gauss(y, g.cinchY ?? 1.08, 0.07); w -= c; f -= c; b -= c; }
    let v = 0;
    const fy = g.flareY ?? 1.0;
    if (y < fy) {
      v = sat((fy - y) / (fy - (g.hem ?? 0.1)));
      const L = fy - y;
      let fl = (g.flare ?? 0.16) * Math.pow(L, g.flarePow ?? 1.0);
      if (drape) {
        // most of the fullness is taken up over the hips; below that the weight of the hem pulls it straight
        const span = Math.max(0.2, fy - (g.hem ?? 0.1)), tot = (g.flare ?? 0.16) * Math.pow(span, g.flarePow ?? 1.0);
        const u = sat(L / span);
        fl = mix(fl, tot * (0.25 * (1 - Math.exp(-u * 3.2)) / (1 - Math.exp(-3.2)) + 0.75 * u), drape);
      }
      const kk = sstep(fy, fy - 0.15, y);
      w = Math.max(w, mix(w, hd[0], kk)) + fl;
      f = Math.max(f, mix(f, hd[1], kk)) + fl * (g.flareF ?? 0.85);
      b = Math.max(b, mix(b, hd[2], kk)) + fl * (g.flareB ?? 1.0);
      sq = mix(sq, 2.1, kk);
    }
    let r = e + extra;
    let fo = 0;
    if (g.foldAmp) {
      const fv = sat(((g.foldY ?? 1.15) - y) / ((g.foldY ?? 1.15) - (g.hem ?? 0.1)));
      fo = folds(th, fv);
      if (drape) {
        const grow = (0.3 + 0.7 * Math.pow(fv, 0.8)) * sstep(0, 0.12, fv);
        // keep valleys clear of the body above the knee
        r += g.foldAmp * (fo * grow + 0.3 * grow * sstep(0.6, 1.0, y));
        fo *= grow;
      } else r += g.foldAmp * fo * (0.25 + 0.75 * fv) * sstep(0, 0.15, fv) + g.foldAmp * 0.3 * fv;
    }
    if (g.shape) r += g.shape(th, y);
    sect(w + r, f + r, b + r, zc, sq, th, y, out, y > 1.1 ? fem : undefined);
    if (drape && y > 1.33) out[1] = y - 0.010 * drape * sstep(0.08, 0.19, Math.abs(out[0])) * sstep(1.33, 1.40, y);
    shape.fo = fo; shape.v = v;
    return out;
  };
  shape.fo = 0;
  return shape;
}

/** Rows for a garment: denser near shoulders and hem. */
function rows(P, y0, y1, n, extra = []) {
  const vs = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    vs.push(mix(y0, y1, t));
  }
  return vs;
}

export function buildShell(P, g) {
  const shape = g.shapeFn || garmentShape(g);
  const lod = P.lod;
  let nu = g.nu?.[lod] ?? P.r(56, 24, 12, 8), nv = g.nv?.[lod] ?? P.r(26, 13, 7, 4);
  if (!g.fixedRes) { nu = P.q(nu, 4); nv = P.q(nv, 2); }
  const top = g.top ?? 1.465, hem = g.hem ?? 0.12;
  const open = g.open || (() => 0);
  const closed = !g.open;
  // vertical samples: more density at shoulders
  const vs = [];
  const ySplit = Math.min(top - 0.02, 1.36);
  if (top > 1.40 && lod < 3) {
    const nTop = Math.max(2, Math.round(nv * 0.22)), nLow = nv - nTop;
    for (let j = 0; j < nLow; j++) { const t = j / nLow; vs.push(mix(hem, ySplit, t)); }
    for (let j = 0; j <= nTop; j++) vs.push(mix(ySplit, top, j / nTop));
  } else for (let j = 0; j <= nv; j++) vs.push(mix(hem, top, j / nv));
  if (g.rows) { vs.length = 0; vs.push(...g.rows(lod)); }
  const us = [];
  for (let i = 0; i <= nu; i++) {
    let s = i / nu;
    if (!closed && lod < 2) { // concentrate near the front edges
      const c = s * 2 - 1; s = 0.5 + 0.5 * Math.sign(c) * (1 - Math.pow(1 - Math.abs(c), 1.0)) ;
      const q = Math.abs(c); s = 0.5 + 0.5 * Math.sign(c) * mix(q, 1 - (1 - q) * (1 - q), 0.5);
    }
    us.push(s);
  }
  const gg = lod >= 2 ? { ...g, foldAmp: (g.foldAmp || 0) * (lod === 2 ? 0.6 : 0), ...(g.drape && lod === 2 ? { foldN: 5, ease: (g.ease ?? 0.02) + 0.004 } : g.drape ? { ease: (g.ease ?? 0.02) + 0.01 } : {}) }
    : lod === 1 && g.drape ? { ...g, foldN: Math.min(g.foldN || 11, 8) } : g;
  const sh = gg !== g && !g.shapeFn ? garmentShape(gg) : shape;
  const prevSkin = P.skin;
  P.bind(g.skin || wRobe);
  P.flag(g.flags ?? F_SKIRT);
  const pt = [0, 0, 0];
  P.patch(nu, nv, (s, y, o) => {
    const oa = open(y);
    let th;
    if (closed) th = s * TAU + PI; else th = oa + s * (TAU - 2 * oa);
    if (g.arc) th = mix(g.arc(y)[0], g.arc(y)[1], s);
    let yy = y;
    if (g.hemFn) yy = y + g.hemFn(th, s) * sstep(hem + (g.hemBlend ?? 0.3), hem, y);
    if (g.drape && lod < 2 && y < hem + 0.2) { sh(th, y, pt); yy += (sh.fo || 0) * 0.008 * sstep(hem + 0.2, hem, y); }
    if (g.topFn) yy += g.topFn(th, s) * sstep(top - (g.topBlend ?? 0.08), top, y);
    sh(th, yy, pt);
    o.p = [pt[0], pt[1], pt[2]];
    const fo = sh.fo || 0;
    o.cav = sat(0.5 + fo * (g.drape ? 0.6 : 0.45));
    // edge distance in metres (approx) for trims
    const rad = Math.hypot(pt[0], pt[2]);
    o.c = closed ? 1 : Math.min(s, 1 - s) * (TAU - 2 * oa) * rad; // dist to front edge
    o.d = yy - (hem + (g.hemFn ? g.hemFn(th, s) : 0)); // dist to hem
    let ao = 1 - (g.drape ? 0.32 : 0.18) * sat(-fo * (g.drape ? 1.6 : 1));
    ao *= mix(0.72, 1, sstep(0.0, 0.5, yy) * 0.6 + 0.4);
    // under-arm occlusion
    ao -= 0.3 * gauss(Math.abs(Math.sin(th)), 1, 0.12) * gauss(yy, 1.27, 0.08);
    ao -= 0.15 * sstep(1.43, 1.48, yy);
    o.ao = ao;
    o.sway = sat((0.95 - yy) / 0.8);
    torsoInf(o, pt[0], yy, pt[2]);
    o.th = th; o.s = s;
    if (g.attr) g.attr(o, th, yy, s);
  }, { us, vs, wrap: closed && !g.arc, uvOff: (g.seed || 0) * 0.37 });
  P.skin = prevSkin; P.flag(0);
  return sh;
}

// ------------------------------------------------------------------ limbs
const ARM_R = curve([[-0.06, 0.0], [-0.05, 0.022], [-0.03, 0.036], [0.0, 0.045], [0.04, 0.049], [0.09, 0.048], [0.16, 0.044], [0.26, 0.038], [0.30, 0.038], [0.35, 0.039], [0.44, 0.032], [0.53, 0.026], [0.56, 0.025]]);

/**
 * Sleeve along arm k. o: {t0, t1, ease, flare (extra radius at cuff), drop (bell drape), folds, cuff}
 */
export function buildSleeve(P, k, g = {}) {
  const lod = P.lod;
  const t0 = g.t0 ?? -0.06, t1 = g.t1 ?? 0.50;
  const seg = P.q(g.seg?.[lod] ?? P.r(16, 10, 6, 4), lod === 3 ? 3 : 5), n = P.q(g.n?.[lod] ?? P.r(16, 8, 4, 2), 1);
  const ease = g.ease ?? 0.012, fem = g.fem ? 0.9 : 1;
  const R = makeRng((g.seed || 3) + k * 17); const ph = R() * 6, ph2 = R() * 6;
  const d = AD[k], out = AO[k];
  const vs = [];
  for (let j = 0; j <= n; j++) { const t = j / n; vs.push(mix(t0, t1, lod < 2 ? (t < 0.2 ? (t / 0.2) * 0.14 : 0.14 + ((t - 0.2) / 0.8) * 0.86) : t)); }
  const bell0 = g.bell0 ?? 0.22, soft = g.soft || 0;
  P.bind((w, x, y, z, o) => {
    wArm(w, k, Math.min(o.tt, g.rigidEnd ?? 0.50));
    if (g.soft && o.tt < 0.14) w.toward(B.clav[k], 0.15 * g.soft * sstep(0.14, 0.0, o.tt));
    if (o.drape > 0) w.toward(B.sleeve[k], o.drape);
  });
  P.flag(g.flags || 0);
  P.patch(seg, n, (s, t, o) => {
    // angle 0 = outward, PI/2 = forward
    const a = s * TAU * (k ? -1 : 1);
    const ca = Math.cos(a), sa = Math.sin(a);
    let r = ARM_R(t) * fem + ease * mix(0.45, 1, sstep(t0, 0.10, t)) * sstep(t0 - 0.01, t0 + 0.03, t);
    if (seg <= 4) r *= seg === 3 ? 1.3 : 1.12;
    if (g.rfn) r = g.rfn(t, r);
    const u = sat((t - bell0) / (t1 - bell0));
    const fl = (g.flare || 0) * Math.pow(u, g.flarePow ?? 1.6);
    r += fl;
    let fo = 0;
    if (lod < 2 && g.folds !== 0) {
      const fa = g.folds ?? 1;
      // elbow compression folds
      const el = gauss(t, UPPER_LEN, 0.07);
      fo = Math.sin(t * 75 + Math.sin(a * 2 + ph) * 1.6 + ph2) * el * 0.0045 * fa;
      fo += Math.sin(t * 48 + a * 1.0 + ph) * 0.0025 * fa * sstep(0.05, 0.2, t);
      fo += Math.sin(a * 5 + ph + t * 6) * 0.006 * u * (g.flare ? 1 : 0.2) * fa;
      if (soft) fo += (Math.sin(a * 4 + ph * 2 + t * 3) * 0.004 + Math.sin(a * 7 + ph) * 0.002) * sstep(0.04, 0.25, t) * soft;
      r += fo * sstep(t0, 0.03, t);
    }
    // flatten the top of the shoulder so it continues the trapezius slope
    const capK = sstep(0.10 + soft * 0.06, -0.02, t);
    let ro = r * ca * (ca > 0 ? 1 - (0.30 + 0.18 * soft) * capK : 1), rf = r * sa * (1.05 - 0.12 * soft * capK);
    // shoulder cap tucks into torso
    let drape = 0;
    let along = t;
    if (g.drop) {
      // bell sleeve: the underside (toward body / back) extends
      const under = sat(0.5 - 0.5 * Math.cos(a - (g.dropDir ?? 0.5)));
      const dd = g.drop * u * u * under;
      ro -= dd * 0.9; rf -= dd * 0.35;
      along += dd * 0.25;
      drape = sat(u * 1.2) * (0.25 + 0.75 * under) * Math.min(1, g.drop * 12);
    } else if (g.flare) drape = u * u * 0.5;
    const tuck = sstep(0.08, -0.06, t);
    const p = armPt(k, along, ro - tuck * 0.03, rf);
    p[1] -= tuck * (0.012 + 0.006 * soft);
    o.p = p; o.tt = t; o.drape = drape;
    o.cav = sat(0.5 + fo * 60);
    o.c = 1; o.d = t1 - t;
    o.ao = (1 - 0.35 * sat(-ca) * sstep(0.35, 0.05, t)) * (1 - 0.1 * sat(-fo * 150));
    o.sway = u * (g.flare || g.drop ? 0.6 : 0);
    armInf(o, k, p[0], p[1], p[2], g.inf ?? 0.012);
    if (g.attr) g.attr(o, t, a, u);
  }, { vs, wrap: true, flip: false });
  P.flag(0);
}

// fix winding check for sleeves later visually

const LEG_R = profile([ // y, rx, rzf, rzb, zoff
  [0.06, 0.030, 0.036, 0.036, -0.005],
  [0.12, 0.031, 0.036, 0.036, -0.008],
  [0.22, 0.038, 0.040, 0.046, -0.010],
  [0.36, 0.052, 0.050, 0.064, -0.010],
  [0.46, 0.050, 0.054, 0.054, -0.002],
  [0.52, 0.054, 0.058, 0.054, 0.004],
  [0.62, 0.064, 0.068, 0.064, 0.004],
  [0.74, 0.078, 0.082, 0.080, 0.002],
  [0.84, 0.086, 0.088, 0.094, 0.000],
  [0.93, 0.080, 0.084, 0.094, 0.000],
  [1.00, 0.060, 0.070, 0.070, 0.000],
]);

export function buildLeg(P, k, g = {}) {
  const lod = P.lod, s1 = k ? -1 : 1;
  const y0 = g.y0 ?? 0.07, y1 = g.y1 ?? 0.97;
  const seg = P.q(g.seg?.[lod] ?? P.r(16, 9, 6, 4), lod === 3 ? 3 : 5), n = P.q(g.n?.[lod] ?? P.r(16, 8, 4, 2), 1);
  const R = makeRng(11 + k); const ph = R() * 6;
  const d = [0, 0, 0, 0];
  P.bind((w, x, y, z) => wLeg(w, k, y));
  const vs = [];
  for (let j = 0; j <= n; j++) vs.push(mix(y0, y1, j / n));
  P.patch(seg, n, (s, y, o) => {
    const a = s * TAU;
    LEG_R(y, d);
    let rx = d[0], rf = d[1], rb = d[2];
    const fem = g.fem ? mix(0.92, 1.04, sstep(0.5, 0.85, y)) : 1;
    rx *= fem; rf *= fem; rb *= fem;
    let e = (g.ease ?? 0) + (seg === 3 ? 0.012 : 0);
    if (g.loose) { // trousers: straighter leg
      const lo = g.loose;
      const straight = mix(g.hemR ?? 0.058, 0.07, sstep(0.1, 0.7, y));
      rx = Math.max(rx, mix(rx, straight, lo)); rf = Math.max(rf, mix(rf, straight * 1.02, lo)); rb = Math.max(rb, mix(rb, straight, lo));
    }
    let fo = 0;
    if (lod < 2 && g.loose) {
      fo = Math.sin(y * 60 + Math.sin(a + ph) * 2 + ph) * 0.004 * (gauss(y, 0.14, 0.06) + 0.7 * gauss(y, 0.49, 0.06) + 0.5 * gauss(y, 0.8, 0.06));
      fo += 0.003 * gauss(Math.sin(a), 0, 0.25) * (Math.cos(a) > 0 ? 1 : 0); // crease
    }
    if (g.radd) e += g.radd(y, a);
    const ca = Math.cos(a), sa = Math.sin(a);
    const cx = s1 * (HIP[0] + 0.004 - 0.012 * sstep(0.8, 0.97, y));
    let x = cx + sa * (rx + e + fo), z = d[3] + ca * ((ca > 0 ? rf : rb) + e + fo);
    // keep inner thighs from crossing too far
    o.p = [x, y, z];
    o.cav = sat(0.5 + fo * 70);
    o.ao = (1 - 0.3 * sat(-sa * s1) * sstep(0.5, 0.85, y)) * (g.ao ?? 1) * mix(1, g.aoTop ?? 1, sstep(0.3, 0.8, y));
    o.c = 1; o.d = y - y0;
    legInf(o, k, x, y, z);
    if (g.attr) g.attr(o, y, a);
  }, { vs, wrap: true });
}

export function buildShoe(P, k, g = {}) {
  const lod = P.lod, s1 = k ? -1 : 1, cx = s1 * (HIP[0] + 0.004);
  const boot = g.boot || 0;
  P.mat(g.slot ?? S.shoes, K.leather);
  P.bind((w, x, y, z) => {
    const toe = sstep(0.09, 0.15, z);
    const up = sstep(0.09, 0.16, y);
    w.add(B.foot[k], (1 - toe) * (1 - up)).add(B.toe[k], toe * (1 - up)).add(B.shin[k], up);
  });
  const sc = g.scale || 1;
  // profile along z: z, halfwidth, top, bottom
  const pr = profile([
    [-0.075, 0.012, 0.050, 0.012],
    [-0.068, 0.028, 0.075, 0.0],
    [-0.045, 0.037, 0.092, 0.0],
    [0.0, 0.040, 0.115, 0.004],
    [0.05, 0.044, 0.098, 0.008],
    [0.10, 0.049, 0.074, 0.002],
    [0.15, 0.048, 0.060, 0.0],
    [0.19, 0.038, 0.050, 0.004],
    [0.212, 0.020, 0.040, 0.010],
    [0.218, 0.004, 0.030, 0.018],
  ]);
  const n = P.r(10, 5, 3, 2), seg = P.r(10, 6, 4, 4);
  const d = [0, 0, 0];
  const zs = []; for (let j = 0; j <= n; j++) zs.push(mix(-0.075, 0.218, j / n));
  const lenK = (g.len || 1) * sc, widK = (g.fem ? 0.9 : 1) * sc * (g.wide || 1);
  P.patch(seg, n, (s, z, o) => {
    pr(z, d);
    const a = s * TAU + (seg === 4 ? PI / 4 : 0);
    const ca = Math.cos(a), sa = Math.sin(a);
    const hgt = (d[1] - d[2]) * (g.fem && !boot ? 0.85 : 1) * sc;
    // rounded box section, flat sole
    const ex = Math.sign(sa) * Math.pow(Math.abs(sa), 0.8), ey = Math.sign(ca) * Math.pow(Math.abs(ca), ca > 0 ? 0.9 : 0.35);
    const yy = d[2] * sc + hgt * (0.5 + 0.5 * ey) ;
    const wdt = d[0] * widK * (ca > 0 ? 1 - 0.18 * ca : 1) * (seg === 4 ? 1.3 : 1);
    o.p = [cx + ex * wdt + s1 * 0.008 * sstep(0.05, 0.2, z), seg === 4 && ey < 0 ? (lod === 3 ? 0 : yy * 0.5) : (seg === 4 ? yy + hgt * 0.15 : yy), z * lenK];
    o.ao = mix(0.6, 1, sstep(0.0, 0.05, yy));
    o.a = sstep(0.022, 0.014, yy); // sole mask
    o.cav = 0.5;
  }, { vs: zs, wrap: true, flip: true });
  if (boot > 0) {
    buildLeg(P, k, { y0: 0.06, y1: boot, ease: 0.012 * sc, fem: g.fem, n: [8, 4, 2, 1], seg: [14, 8, 6, 4], radd: (y) => 0.006 * sstep(boot - 0.05, boot, y) + (g.bulk || 0), attr: (o, y) => { o.a = 0; o.ao = 0.9; } });
  }
}

// ------------------------------------------------------------------ hands
export function buildHand(P, k, g = {}) {
  const lod = P.lod, s1 = k ? -1 : 1;
  const wr = BIND[B.hand[k]], d = AD[k], out = AO[k];
  const sc = g.scale || 1;
  // local: l along fingers, w toward thumb (+z), n toward back of hand (out)
  const H = (l, w, n) => [wr[0] + (d[0] * l + out[0] * n) * sc, wr[1] + (d[1] * l + out[1] * n) * sc, wr[2] + w * sc];
  P.mat(S.hands, g.kind ?? K.skin);
  const flip = false;
  const bindF = (w, x, y, z, o) => {
    const l = o.hl ?? 0;
    const f1 = sstep(0.078, 0.10, l), f2 = sstep(0.125, 0.145, l);
    const fa = sstep(0.0, -0.03, l) * 0.6;
    w.add(B.fore[k], fa).add(B.hand[k], (1 - f1) * (1 - fa)).add(B.fing[k], f1 * (1 - f2)).add(B.fing2[k], f2);
  };
  P.bind(bindF);
  // palm section: l, halfwidth, halfthick, woff
  const palm = profile([[-0.04, 0.026, 0.019, 0], [0.0, 0.027, 0.018, 0], [0.03, 0.036, 0.017, 0.004], [0.06, 0.040, 0.015, 0.003], [0.088, 0.040, 0.012, 0.002], [0.10, 0.034, 0.008, 0.002]]);
  const q = [0, 0, 0];
  const ring = (l, cw, cn, rw, rn, a) => H(l, cw + Math.cos(a) * rw, cn + Math.sin(a) * rn);
  // winding: a from +w to +n. For left hand d x ... determine flip empirically via cross
  const testFlip = (() => { const p0 = H(0, 0, 0), pw = sub(H(0, 1, 0), p0), pn = sub(H(0, 0, 1), p0), pl = sub(H(1, 0, 0), p0); return dot(cross(pn, pl), pw) < 0; })();
  void flip;
  if (lod >= 2) {
    const mit = profile([[-0.03, 0.026, 0.02], [0.05, 0.042, 0.018], [0.12, 0.038, 0.014], [0.175, 0.02, 0.008]]);
    P.patch(P.r(0, 0, 6, 4), P.r(0, 0, 3, 2), (s, t, o) => {
      const l = mix(-0.03, 0.175, t); mit(l, q);
      o.p = ring(l, 0.004, -0.012 * sstep(0.08, 0.17, l), q[0], q[1] * 1.2, s * TAU); o.hl = l; o.ao = 0.9; o.b = 0.3;
    }, { wrap: true, flip: testFlip });
    return;
  }
  const pl = lod === 0 ? [-0.04, -0.01, 0.015, 0.035, 0.055, 0.075, 0.09, 0.10] : [-0.03, 0.02, 0.06, 0.098];
  P.patch(P.r(12, 8), pl.length - 1, (s, l, o) => {
    palm(l, q); const a = s * TAU;
    const c = Math.cos(a), sn = Math.sin(a);
    const cw = Math.sign(c) * Math.pow(Math.abs(c), 0.8), cn = Math.sign(sn) * Math.pow(Math.abs(sn), 0.8);
    // gentle transverse arch across the knuckles
    o.p = H(l, q[2] + cw * q[0], cn * q[1] - 0.005 * cw * cw * sstep(0.03, 0.09, l)); o.hl = l * 0.9;
    o.ao = mix(0.7, 1, sstep(-0.02, 0.04, l)) * (sn < 0 ? 0.9 : 1); o.b = 0.35;
  }, { vs: pl, wrap: true, flip: testFlip });

  // fingers: [w offset, length, radius]
  const fingers = lod === 0 ? [[0.030, 0.074, 0.0098], [0.010, 0.082, 0.0100], [-0.010, 0.077, 0.0096], [-0.029, 0.062, 0.0086]]
    : [[0.021, 0.078, 0.0105], [-0.018, 0.070, 0.0100]];
  const wide = lod === 0 ? 1 : 1.9;
  fingers.forEach(([fw, fl, fr], i) => {
    const l0 = 0.082 - (i === 3 ? 0.008 : 0);
    // relaxed cascade: the index finger rests nearly straight, each neighbour curls a little more
    const fi = lod === 0 ? i : i * 2 + 0.5;
    const curl = 0.07 + fi * 0.055;
    const rowsF = lod === 0 ? [0, 0.2, 0.4, 0.55, 0.7, 0.84, 0.94, 1.0] : [0, 0.5, 1];
    P.patch(P.r(7, 5), rowsF.length - 1, (s, t, o) => {
      const ang = curl * 3.2 * t;
      const l = l0 + 0.004 + (Math.sin(ang) / (curl * 3.2)) * fl;
      const bend = -((1 - Math.cos(ang)) / (curl * 3.2)) * fl;
      const r = fr * 1.04 * (1 - 0.2 * t) * (t >= 1 ? 0.3 : t > 0.9 ? 0.78 : 1) * (1 + 0.04 * Math.sin(t * 18));
      const spread = -fw * 0.10 * t; // fingers rest together
      const a = s * TAU, ca = Math.cos(a) * r * wide, sa = Math.sin(a) * r * 0.9, ext = t >= 1 ? 0.003 : 0;
      const cn = Math.cos(ang), sn = Math.sin(ang);
      o.p = H(l + ext * cn + sa * sn, fw + spread + ca, bend - ext * sn + sa * cn);
      o.hl = 0.085 + t * 0.09; o.ao = mix(0.75, 1, sstep(0, 0.4, t)); o.b = 0.4 + 0.4 * t;
    }, { vs: rowsF, wrap: true, flip: testFlip });
  });
  // thumb
  const tp = [H(0.010, 0.020, -0.005), H(0.038, 0.040, -0.014), H(0.066, 0.047, -0.023), H(0.094, 0.045, -0.030)];
  P.bind((w, x, y, z, o) => { w.add(B.hand[k], 1); });
  P.tube((t) => spline(tp, t), (t) => (0.0165 - 0.0068 * t) * sc, { seg: P.r(7, 4), rings: P.r(6, 3), cap1: true, capLen: 0.8, sy: 0.9, attr: (t, a, o) => { o.ao = mix(0.8, 1, t); o.b = 0.4 + 0.3 * t; o.hl = 0; } });
}
