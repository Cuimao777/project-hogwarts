// Rowena Ravenclaw: a sculpted marble figure built from displaced parametric surfaces.
// Modelled at life size (1.75 m), facing +Z, feet at y=0.
import { v3, lerp, saturate, smoothstep as ss, PI, TAU, m4, basis, rng } from '../kit.js';
import { G, G2, smax, wrapA, lut, grid, path, loft, limb, foldSet, star3 } from './rav_geo.js';

// ------------------------------------------------------------------ head (unit: chin -0.5 .. crown 0.5)
const HEAD = lut([
  [-0.47, 0.0, 0.2, 0.2],
  [-0.462, 0.06, 0.27, 0.1],
  [-0.445, 0.115, 0.315, -0.02],
  [-0.415, 0.165, 0.34, -0.13],
  [-0.37, 0.21, 0.355, -0.21],
  [-0.31, 0.248, 0.368, -0.27],
  [-0.24, 0.278, 0.378, -0.32],
  [-0.16, 0.302, 0.38, -0.365],
  [-0.07, 0.32, 0.375, -0.405],
  [0.02, 0.328, 0.372, -0.432],
  [0.11, 0.333, 0.385, -0.45],
  [0.20, 0.333, 0.38, -0.452],
  [0.30, 0.314, 0.348, -0.432],
  [0.39, 0.265, 0.282, -0.368],
  [0.455, 0.182, 0.183, -0.262],
  [0.495, 0.085, 0.07, -0.15],
  [0.508, 0.0, -0.04, -0.04],
], 400);

let CAV = 0;
function face(x, y) {
  const ax = Math.abs(x);
  let d = 0, c = 0;
  const bt = saturate(ax / 0.25), by = 0.108 + 0.018 * Math.sin(bt * PI) - 0.008 * (1 - bt);
  d += 0.014 * (y > by ? G(y - by, 0.06) : G(y - by, 0.026)) * ss(0.3, 0.18, ax) * (0.5 + 0.5 * ss(0, 0.08, ax));
  const ex = ax - 0.13, ey = y - 0.028;
  const sock = G2(ex + 0.01, ey - 0.012, 0.075, ey > 0 ? 0.04 : 0.045);
  d -= 0.04 * sock; c += sock * 0.3;
  if (ax > 0.04 && ax < 0.23 && Math.abs(ey) < 0.09) {
    const ew = 0.064, q = ex / ew, ins = Math.max(0, 1 - q * q), tl = ey - ex * 0.12;
    const up = 0.03 * Math.pow(ins, 0.7), dn = 0.02 * Math.pow(ins, 0.8);
    const r = Math.abs(tl) - (tl > 0 ? up : dn), m = ss(1.15, 0.92, Math.abs(q)), lm = ss(1.35, 0.8, Math.abs(q));
    const ball = ss(0.007, -0.006, r) * m;
    d += 0.032 * ball * (0.5 + 0.5 * ins);
    d += (tl > 0 ? 0.022 : 0.01) * G(r - 0.011, 0.011) * lm;
    c += 0.55 * G(r - 0.001, 0.008) * m + (tl > 0 ? 0.35 * G(r - 0.03, 0.01) * lm : 0.08 * G(r - 0.03, 0.012) * lm);
    c -= ball * 0.3;
    const p = G2(ex, tl - 0.002, 0.011, 0.011); d -= 0.005 * p; c += p * 0.35;
  }
  const ny = -0.128;
  if (y < 0.15 && y > ny - 0.1 && ax < 0.16) {
    const t = saturate((0.08 - y) / (0.08 - ny));
    const h = (0.016 + 0.088 * Math.pow(t, 1.2)) * ss(0.15, 0.07, y);
    const under = y < ny ? Math.sqrt(Math.max(0, 1 - ((ny - y) / 0.038) ** 2)) : 1;
    const w = 0.026 + 0.014 * t * t, q = ax / w;
    const ridge = Math.exp(-q * q * 1.2), fl = Math.max(0, 1 - q / 2.1);
    const n = h * Math.max(ridge, fl * fl * 0.75) * under;
    const tip = 0.01 * G2(x, y - ny - 0.004, 0.032, 0.03);
    const ala = 0.042 * G2(ax - 0.042, y - ny + 0.01, 0.021, 0.025);
    d += Math.max(n + tip, ala + n * 0.35);
    c += 0.75 * G2(ax - 0.024, y - ny + 0.038, 0.02, 0.011) + 0.3 * G2(ax - 0.072, y - ny + 0.008, 0.012, 0.03);
  }
  d += 0.024 * G2(ax - 0.185, y + 0.085, 0.085, 0.07);
  d -= 0.006 * G2(ax - 0.2, y + 0.24, 0.06, 0.07);
  d -= 0.01 * G2(ax - 0.28, y - 0.12, 0.05, 0.08);
  const nlx = 0.07 + (-0.14 - y) * 0.35;
  if (y < -0.12 && y > -0.3) { const g = G(ax - nlx, 0.014) * ss(-0.12, -0.16, y) * ss(-0.3, -0.24, y); d -= 0.004 * g; c += 0.1 * g; }
  const my = -0.25;
  d += 0.014 * G2(x, y - my, 0.11, 0.075);
  if (ax < 0.15 && Math.abs(y - my) < 0.1) {
    const mw = 0.09, q = ax / mw, ins = Math.max(0, 1 - q * q);
    const line = my - 0.004 * q * q + 0.004 * G(x, 0.02);
    const dy = y - line;
    const uh = 0.027 * Math.pow(ins, 0.65) * (1 - 0.25 * G(x, 0.014) + 0.2 * G(ax - 0.024, 0.014));
    const lh = 0.033 * Math.pow(ins, 0.75);
    if (dy > 0) d += 0.02 * Math.sin(PI * saturate(dy / (uh + 1e-4))) * saturate(ins * 2);
    else d += 0.025 * Math.sin(PI * saturate(-dy / (lh + 1e-4))) * saturate(ins * 2);
    const sl = G(dy, 0.0065) * ss(1.12, 0.8, q);
    d -= 0.01 * sl; c += 0.7 * sl + 0.35 * G2(ax - mw, dy, 0.012, 0.012);
    d -= 0.006 * G(x, 0.011) * ss(0.03, 0.05, dy) * ss(0.09, 0.065, dy);
  }
  const ment = G2(x, y + 0.318, 0.065, 0.02); d -= 0.014 * ment; c += 0.22 * ment;
  d += 0.018 * G2(x, y + 0.385, 0.075, 0.045);
  CAV = c;
  return d;
}

const hs = [0, 0, 0];
function headBase(th, y, out) {
  HEAD(y, hs);
  const w = Math.max(0, hs[0]), zf = hs[1], zb = hs[2], zc = (zf + zb) / 2, hz = (zf - zb) / 2;
  const s = Math.sin(th), c = Math.cos(th);
  out[0] = w * Math.sign(s) * Math.pow(Math.abs(s), c > 0 ? 0.88 : 1);
  out[1] = y;
  out[2] = zc + hz * Math.sign(c) * Math.pow(Math.abs(c), c > 0 ? 0.82 : 1);
  return out;
}
function headPt(th, y, out) {
  headBase(th, y, out);
  const c = Math.cos(th), f = ss(0.1, 0.6, c);
  CAV = 0;
  if (f > 0) { const d = face(out[0], y) * f; out[2] += d; out[0] += d * 0.25 * Math.sin(th); CAV *= f; }
  return out;
}
function buildHead(k, res) {
  const p = [0, 0, 0];
  grid(k, Math.round(100 * res), Math.round(90 * res), (u, v, o) => {
    const a = u * 2 - 1, aa = Math.abs(a), th = PI * Math.sign(a) * (0.42 * aa + 0.58 * aa ** 2.3);
    const y = lerp(-0.47, 0.508, v < 0.78 ? (v / 0.78) * 0.72 : 0.72 + ((v - 0.78) / 0.22) * 0.28);
    headPt(th, y, p);
    o.x = p[0]; o.y = p[1]; o.z = p[2];
    const cv = saturate(CAV);
    o.ao = 1 - cv * 0.55 - 0.3 * ss(-0.4, -0.47, y) - 0.15 * ss(0.15, 0.3, y); o.c = 1 - cv * 0.32;
    o.s = p[0] * 0.25 + p[2] * 0.12; o.t = y * 0.25;
  }, { wrap: true, poles: true, face: (x, y, z) => [x, y, z] });
}

const hairline = (th) => {
  const a = Math.abs(wrapA(th));
  return 0.27 - 0.08 * ss(0.05, 0.8, a) - 0.4 * ss(0.65, 1.75, a) - 0.2 * ss(1.8, 2.7, a) + 0.01 * Math.sin(a * 11);
};
const hairT = (th, v) => { const a = Math.abs(wrapA(th)); return (0.035 + 0.05 * G(v - 0.22, 0.17) * ss(2.6, 1.0, a) * ss(0.02, 0.45, a) + 0.06 * ss(1.3, 2.6, a)) * ss(0, 0.2, v); };
function hairPt(th, v, extra, out) {
  const y0 = hairline(th), y = lerp(y0, 0.508, Math.sin((v * PI) / 2) * 0.6 + v * 0.4);
  headBase(th, y, out);
  const dx = out[0], dy = (out[1] - 0.05) * 1.1, dz = out[2] + 0.04, l = Math.hypot(dx, dy, dz) || 1;
  const t = hairT(th, v) + extra;
  out[0] += (dx / l) * t; out[1] += (dy / l) * t; out[2] += (dz / l) * t;
  return out;
}
function buildHairCap(k, res) {
  const p = [0, 0, 0];
  grid(k, Math.round(80 * res), Math.round(22 * res), (u, v, o) => {
    const th = (u * 2 - 1) * PI, a = Math.abs(th);
    const across = v * 1.0 + a * 0.3;
    const w1 = Math.sin(across * 48 + Math.sin(a * 7 + v * 3) * 2.0), w2 = Math.sin(across * 19 + a * 2.5);
    const wave = w1 * 0.55 + w2 * 0.45, edge = ss(0, 0.16, v);
    hairPt(th, v, 0, p);
    const part = G(p[0], 0.022) * ss(-0.25, 0.0, p[2]);
    const ex = 0.016 * wave * edge * (1 - v * 0.6) + 0.014 * Math.sin(a * 8 - v * 6) * edge - part * hairT(th, v) * 0.6 - 0.03 * (1 - edge);
    hairPt(th, v, ex, p);
    o.x = p[0]; o.y = p[1]; o.z = p[2];
    o.ao = 0.68 + 0.32 * saturate(0.5 + wave * 0.7) - part * 0.3; o.c = 0.9 + 0.08 * wave;
    o.s = th * 0.1; o.t = v * 0.1;
  }, { wrap: true, poles: true, face: (x, y, z) => [x, y - 0.05, z] });
}

function buildDiadem(k, metal, gem, res) {
  const p = [0, 0, 0];
  const ring = (th, lift, off) => {
    const a = Math.abs(wrapA(th));
    const y = 0.235 - 0.1 * ss(0.3, 2.8, a) + 0.03 * G(a, 0.3);
    headBase(th, Math.min(0.44, y + lift * 0.6), p);
    let dx = p[0], dz = p[2] + 0.04; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const t = 0.04 + 0.045 * G(a - 1.1, 0.6) + 0.03 * ss(1.4, 2.6, a) + off;
    return [p[0] + dx * t, y + lift, p[2] + dz * t];
  };
  k.m(metal);
  // slender circlet, doubled at the front
  const loop = (lift, off, a0, a1, n = 48) => { const o = []; for (let i = 0; i <= n; i++) o.push(ring(lerp(a0, a1, i / n), typeof lift === 'function' ? lift(lerp(a0, a1, i / n)) : lift, off)); return o; };
  k.pipe(loop(0, 0.014, -PI, PI), 0.02, 6, { loop: true });
  k.pipe(loop((th) => 0.02 + 0.07 * G(th, 0.7), 0.016, -1.6, 1.6, 28), (t) => 0.004 + 0.008 * Math.sin(t * PI), 5);
  for (const s of [-1, 1]) {
    // a small swept wing rising from the brow
    for (let i = 0; i < 4; i++) {
      const f = i / 3, th0 = 0.14 + f * 0.05, th1 = 0.75 + f * 0.7, rise = 0.24 - f * 0.18;
      const pts = [];
      for (let j = 0; j <= 5; j++) {
        const t = j / 5, th = s * lerp(th0, th1, t);
        pts.push(ring(th, 0.03 + rise * Math.pow(t, 0.8) + 0.03 * Math.sin(t * PI), 0.03 + 0.012 * (1 - f) + 0.07 * t * t * (1 - f * 0.6)));
      }
      const F = path(pts, Math.round(8 * res) + 3, [s * 0.6, 0.2, 0.9]);
      loft(k, F, 6, (t, a, o) => {
        const w = (0.045 - 0.01 * f) * Math.pow(Math.sin(PI * Math.min(1, t * 0.85 + 0.15)), 0.7);
        o.ao = 0.65 + 0.35 * t; o.wear = 0.4;
        return [w, 0.01 * (1 - t * 0.6)];
      });
    }
    for (let i = 0; i < 2; i++) { const th = s * (1.5 + i * 0.25), r = ring(th, 0.0, 0.025); k.ball(r[0], r[1], r[2], 0.02, 1.2, 6); }
  }
  const c = ring(0, 0.07, 0.045);
  k.tf(c[0], c[1], c[2], 0, () => {
    k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.066, 0.016, 20, 6), [0.8, 1, 1.25]);
    limb(k, [[0, 0.08, 0], [0, 0.14, -0.005], [0, 0.2, -0.02]], 0.026, 0.003, { n: 6, seg: 6, flat: 0.5 });
    k.ball(0, 0.205, -0.02, 0.012, 1, 6);
    limb(k, [[0, -0.08, 0], [0, -0.12, 0.01], [0, -0.15, 0.012]], 0.02, 0.004, { n: 4, seg: 6, flat: 0.5 });
    k.ball(0, -0.155, 0.012, 0.014, 1.3, 6);
    k.m(gem[0], gem[1]);
    k.ell(0, 0, 0.012, 0.05, 0.076, 0.032, 12);
  }, 1.15);
}

// ------------------------------------------------------------------ body
// y, cx, cz, half width, front, back.  Weight on the -X leg.
const BODY = lut([
  [0.0, -0.0, 0.0, 0.2, 0.155, 0.18],
  [0.08, -0.005, 0.0, 0.188, 0.14, 0.16],
  [0.25, -0.01, 0.0, 0.17, 0.12, 0.135],
  [0.5, -0.015, 0.005, 0.158, 0.108, 0.11],
  [0.7, -0.028, 0.005, 0.162, 0.105, 0.11],
  [0.86, -0.04, 0.0, 0.176, 0.11, 0.128],
  [0.95, -0.04, 0.0, 0.17, 0.11, 0.125],
  [1.03, -0.03, 0.005, 0.142, 0.103, 0.098],
  [1.11, -0.016, 0.008, 0.118, 0.095, 0.086],
  [1.19, -0.004, 0.008, 0.124, 0.102, 0.093],
  [1.27, 0.006, 0.004, 0.138, 0.108, 0.102],
  [1.34, 0.012, -0.004, 0.146, 0.098, 0.102],
  [1.395, 0.014, -0.012, 0.158, 0.08, 0.09],
  [1.43, 0.014, -0.016, 0.14, 0.066, 0.076],
  [1.462, 0.014, -0.016, 0.08, 0.054, 0.06],
  [1.50, 0.014, -0.012, 0.052, 0.05, 0.053],
  [1.62, 0.016, 0.0, 0.048, 0.047, 0.05],
], 400);
const bs = [0, 0, 0, 0, 0];
const LEGS = [
  [[-0.115, 0.93, 0.0], [-0.085, 0.5, 0.0], [-0.065, 0.05, -0.01]],
  [[0.05, 0.9, 0.02], [0.085, 0.5, 0.135], [0.125, 0.05, 0.115]],
];
const legR = lut([[0.0, 0.06], [0.25, 0.058], [0.5, 0.06], [0.68, 0.078], [0.85, 0.092], [1.0, 0.09]], 64);

function rawR(th, y) {
  BODY(y, bs);
  const s = Math.sin(th), c = Math.cos(th), w = bs[2], d = c > 0 ? bs[3] : bs[4];
  const e = 1 / Math.sqrt((s * s) / (w * w) + (c * c) / (d * d));
  let r = e;
  if (y < 1.0) {
    for (let i = 0; i < 2; i++) {
      const L = LEGS[i], [A, B] = y > 0.5 ? [L[1], L[0]] : [L[2], L[1]], t = saturate((y - A[1]) / (B[1] - A[1]));
      const ox = lerp(A[0], B[0], t) - bs[0], oz = lerp(A[2], B[2], t) - bs[1];
      const R = legR(y)[0] + 0.012 + (y < 0.5 ? (0.5 - y) * (i ? 0.05 : 0.08) : 0);
      const along = ox * s + oz * c, perp = ox * c - oz * s, q = R * R - perp * perp;
      r = smax(r, q > 0 ? along + Math.sqrt(q) : along - Math.sqrt(-q) * 1.0, 0.08);
    }
    r = lerp(r, e, ss(0.84, 1.0, y));
  }
  const a = Math.abs(wrapA(th));
  if (c > 0 && y > 1.12 && y < 1.45) r += 0.034 * G2(a - 0.56, y - 1.285, 0.38, y > 1.285 ? 0.08 : 0.055);
  if (c < 0 && y > 0.7 && y < 1.1) r += 0.02 * G2(a - 2.6, y - 0.9, 0.4, 0.08);
  return r;
}
// baked radial field
const NA = 96, NY = 128, YMAX = 1.62;
let FIELD = null;
function bake() {
  if (FIELD) return;
  FIELD = new Float32Array((NA + 1) * (NY + 1));
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) FIELD[j * (NA + 1) + i] = rawR((i / NA) * TAU - PI, (j / NY) * YMAX);
}
function bodyR(th, y) {
  let fa = ((th + PI) / TAU) * NA; fa = ((fa % NA) + NA) % NA;
  let fy = (y / YMAX) * NY; fy = fy < 0 ? 0 : fy > NY - 1e-3 ? NY - 1e-3 : fy;
  const i = fa | 0, j = fy | 0, u = fa - i, v = fy - j, b = j * (NA + 1) + i, c = b + NA + 1;
  return (FIELD[b] * (1 - u) + FIELD[b + 1] * u) * (1 - v) + (FIELD[c] * (1 - u) + FIELD[c + 1] * u) * v;
}
const tiltY = (x, y) => -x * 0.2 * G(y - 0.95, 0.18) + x * 0.12 * G(y - 1.4, 0.12);
function bodyPt(th, y, off, out = [0, 0, 0]) {
  const r = bodyR(th, y) + off;
  BODY(y, bs);
  const x = Math.sin(th) * r;
  out[0] = bs[0] + x; out[2] = bs[1] + Math.cos(th) * r; out[1] = y + tiltY(x, y);
  return out;
}
const shade = (o, cv, k = 1) => { o.ao = 1 - (1 - cv) * 0.6 * k; o.c = 1 - (1 - cv) * 0.24 * k; };

let GF, BF;
const GIRDLE = 1.16;
/** gown fold: returns displacement; CV holds crest */
let CV = 1;
function gownFold(th, y) {
  const a = wrapA(th);
  if (y < GIRDLE) {
    const t = (GIRDLE - y) / GIRDLE;
    const r = GF.at(th), f = GF.cur;
    let amp = 0.034 * f.a * ss(f.st * 0.5, f.st * 0.5 + 0.3, t) * (0.35 + 0.65 * t) + 0.01 * ss(0.85, 1, t);
    const knee = G2(a - 0.62, y - 0.56, 0.36, 0.16);
    amp *= 1 - 0.7 * knee;
    let d = (r - 0.5) * amp * 1.6;
    CV = lerp(1, r, saturate(amp / 0.025));
    // channel between the legs and drag folds below the free knee
    const ch = G(a - 0.1 - (0.5 - y) * 0.25, 0.14) * ss(0.85, 0.5, y);
    d -= 0.022 * ch; CV *= 1 - 0.6 * ch;
    const dg = G2(a - 0.25, y - 0.36, 0.35, 0.14);
    if (dg > 0.02) { const q = Math.sin(((y - 0.5) * 2.6 - a) * 13); d += 0.007 * q * dg; CV = Math.min(CV, 1 - dg * 0.45 * (0.5 - 0.5 * q)); }
    return d;
  }
  const t = (y - GIRDLE) / 0.3;
  const r = BF.at(th + (y - GIRDLE) * 2.2 * Math.sin(th) + 0.05 * Math.sin(y * 20 + th * 3)), f = BF.cur;
  const bust = G2(Math.abs(a) - 0.56, y - 1.29, 0.32, 0.065);
  const amp = 0.011 * f.a * (1 - 0.85 * bust) * ss(1.0 - f.st, 0.25, t) * ss(0, 0.08, t);
  CV = lerp(1, r, saturate(amp / 0.009));
  return (r - 0.5) * amp * 1.5 + 0.012 * G(y - GIRDLE - 0.035, 0.028) * (0.5 + 0.5 * r);
}
const gownWarp = (th, y) => { const t = saturate((GIRDLE - y) / GIRDLE); return 0.12 * Math.sin(th * 2 + 0.7) * t + 0.04 * Math.sin(t * 6 + th * 3); };
const neckline = (th) => { const a = Math.abs(wrapA(th)); return 1.385 + 0.065 * ss(0.0, 1.25, a) - 0.01 * ss(2, 3, a); };

function buildGown(k, res) {
  const p = [0, 0, 0];
  const cols = GF.cols(res > 0.7 ? 6 : 4);
  grid(k, cols.length - 1, Math.round(48 * res), (u, v, o, i) => {
    const c0 = cols[i], a = wrapA(c0);
    const hem = 0.004 + 0.012 * (0.5 + 0.5 * Math.sin(c0 * 5 + 1)) + 0.05 * G(a - 0.8, 0.28);
    const y = lerp(hem, GIRDLE, Math.pow(v, 1.15));
    const th = c0 + gownWarp(c0, y);
    const f = gownFold(c0, y);
    const pool = 0.02 * ss(0.1, 0.0, y) * (1 + Math.max(0, -Math.cos(th)));
    bodyPt(th, y, 0.01 + f + pool, p);
    o.x = p[0]; o.y = Math.max(0, p[1]); o.z = p[2];
    shade(o, CV); o.ao *= 0.7 + 0.3 * ss(0, 0.25, y);
    o.s = c0 * 0.2; o.t = y;
  }, { wrap: true, face: (x, y, z) => [x, 0, z] });
  grid(k, Math.round(96 * res), Math.round(22 * res), (u, v, o) => {
    const th = (u - 0.5) * TAU, top = neckline(th), y = lerp(GIRDLE - 0.005, top, v);
    const f = gownFold(th, Math.max(y, GIRDLE));
    const lip = 0.006 * G(y - top + 0.014, 0.009) - 0.014 * ss(top - 0.008, top, y);
    bodyPt(th, y, 0.008 + f + lip, p);
    o.x = p[0]; o.y = p[1]; o.z = p[2];
    shade(o, CV, 1.1); o.ao *= 1 - 0.3 * G(y - GIRDLE, 0.02); o.c *= 1 - 0.15 * G(y - top + 0.03, 0.01);
    o.s = th * 0.15; o.t = y;
  }, { wrap: true, face: (x, y, z) => [x, 0.1, z] });
  // neck, shoulders' slope and upper chest
  grid(k, Math.round(40 * res), Math.round(20 * res), (u, v, o) => {
    const th = (u - 0.5) * TAU, a = Math.abs(wrapA(th)), y = lerp(1.36, 1.62, v);
    let d = 0.005 * G(y - (1.425 + a * 0.012), 0.009) * ss(0.15, 0.35, a) * ss(1.3, 0.9, a);
    d -= 0.006 * G2(a, y - 1.437, 0.16, 0.013);
    d += 0.003 * G(a - (0.3 + (y - 1.45) * 9), 0.22) * ss(1.44, 1.47, y) * ss(1.58, 1.52, y);
    bodyPt(th, y, d - 0.002, p);
    o.x = p[0]; o.y = p[1]; o.z = p[2];
    o.ao = 1 - 0.4 * ss(1.5, 1.58, y) - 0.15 * G2(a, y - 1.437, 0.2, 0.015);
    o.s = th * 0.06; o.t = y;
  }, { wrap: true, face: (x, y, z) => [x, 0.2, z] });
  const pts = [];
  for (let i = 0; i <= 40; i++) { const th = (i / 40) * TAU; pts.push(bodyPt(th, GIRDLE - 0.01 * Math.cos(th), 0.014)); }
  k.pipe(pts, 0.008, 6, { loop: true });
}

// ---- himation wrapped about the hips, gathered at the +X side (th = GA)
const GA = 1.25;
// s = angular distance from the gather going across the front (0..TAU)
const sToTh = (s) => GA - s;
const MTOP = lut([[0, 1.13], [0.5, 1.07], [1.25, 1.0], [2.1, 0.985], [2.9, 1.02], [3.8, 1.1], [4.6, 1.2], [5.4, 1.22], [TAU, 1.13]], 128);
const MBOT = lut([[0, 0.95], [0.35, 0.78], [0.8, 0.62], [1.3, 0.47], [2.0, 0.33], [2.8, 0.27], [3.6, 0.24], [4.4, 0.26], [5.2, 0.4], [5.8, 0.7], [TAU, 0.95]], 128);

function buildMantle(k, res, R) {
  const p = [0, 0, 0];
  const CF = foldSet(6, 0, 1, R, { w0: 0.5, w1: 1.8, a0: 0.5, a1: 1.3 });
  const VF = foldSet(16, 0, TAU, R, { closed: true });
  const rows = CF.cols(res > 0.7 ? 6 : 4);
  const nu = Math.round(104 * res);
  const M = (u, w, o, inner) => {
    // w: 0 at hem .. 1 at top edge
    const s = u * TAU, th = sToTh(s);
    const top = MTOP(s)[0], bot = MBOT(s)[0] + 0.03 * Math.sin(s * 4 + 1) * Math.sin((s / TAU) * PI);
    const ww = w + (0.1 * Math.sin(s * 1.3 + 1) + 0.04 * Math.sin(s * 3.1 + w * 5)) * Math.sin(w * PI);
    const y = lerp(bot, top, ww);
    const near = Math.min(s, TAU - s);
    // catenary folds: phase bends with s
    const r1 = CF.at(Math.min(w, 0.9999) + 1e-5), a1 = CF.cur.a * (0.7 + 0.4 * Math.sin(s * 1.7 + CF.cur.ph));
    const r2 = VF.at(s + w * 0.8), a2 = VF.cur.a;
    const vert = ss(0.7, 0.0, w) * ss(1.6, 3.4, s) * ss(5.8, 5.0, s);
    const depth = (top - bot);
    const amp = (0.014 + 0.03 * saturate(depth / 0.7)) * ss(0, 0.6, near);
    const knee = G2(s - 0.65, y - 0.62, 0.3, 0.14);
    const r = lerp(lerp(r1, r2, vert * 0.75), 0.8, knee * 0.6), am = lerp(a1, a2, vert);
    let off = 0.028 + (r - 0.45) * amp * am * 1.5 + 0.035 * (1 - w) ** 2 * saturate(depth / 0.6);
    // the free knee presses through
    off = smax(off, 0.032, 0.01);
    off -= 0.035 * ss(0.97, 1.0, w);
    if (inner) off -= 0.012;
    bodyPt(th, y, off, p);
    o.x = p[0]; o.y = p[1]; o.z = p[2];
    shade(o, lerp(1, r, saturate(amp / 0.03)));
    if (inner) o.ao = 0.45;
    o.s = s * 0.2; o.t = y;
  };
  grid(k, nu, rows.length - 1, (u, v, o, i, j) => M(u, rows[j], o, false), { wrap: true, face: (x, y, z) => [x, 0, z] });
  grid(k, nu >> 1, 3, (u, v, o) => M(u, v * 0.2, o, true), { wrap: true, face: (x, y, z) => [-x, 0, -z] });
  const q = {};
  grid(k, nu, 1, (u, v, o) => { M(u, 0, q, v > 0.5); o.x = q.x; o.y = q.y - (v > 0.5 ? 0 : 0.004); o.z = q.z; o.ao = 0.7; }, { wrap: true, face: [0, -1, 0] });

  // rolled overfold along the top edge
  const pts = [];
  for (let i = 0; i <= 64; i++) { const s = (i / 64) * TAU; pts.push(bodyPt(sToTh(s), MTOP(s)[0] - 0.012, 0.04)); }
  const F = path(pts, Math.round(90 * res), [0, 1, 0], false);
  loft(k, F, 12, (t, a, o) => {
    const s = t * TAU, near = Math.min(s, TAU - s);
    const tw = Math.sin(a * 4 + t * 50) * 0.6 + Math.sin(a * 3 - t * 23) * 0.4;
    const r = (0.016 + 0.012 * G(s - 1.6, 1.3) + 0.006 * G(s - 4.5, 1)) * (0.6 + 0.4 * ss(0, 0.6, near)) * (1 + 0.2 * tw);
    shade(o, 0.6 + 0.4 * tw, 0.8);
    return [r * 0.75, r * 1.5];
  }, { poles: false });
}

/** Thick cloth sheet helper: S(u,v,o,inset) fills o. */
function sheet(k, nu, nv, S, out) {
  grid(k, nu, nv, (u, v, o, i, j) => S(u, v, o, 0, i, j), { face: out });
  grid(k, Math.max(2, nu >> 1), Math.max(2, nv >> 1), (u, v, o) => { S(u, v, o, 0.01, -1, -1); o.ao = 0.45; }, { face: (x, y, z) => { const h = typeof out === 'function' ? out(x, y, z) : out; return [-h[0], -h[1], -h[2]]; } });
  const q = {};
  const rim = (n, f) => grid(k, n, 1, (t, e, o) => { const [u, v] = f(t); S(u, v, q, e * 0.01, -1, -1); o.x = q.x; o.y = q.y; o.z = q.z; o.ao = 0.75; }, { both: true });
  rim(Math.max(2, nu / 3 | 0), (t) => [t, 1]); rim(Math.max(2, nv / 3 | 0), (t) => [0, t]); rim(Math.max(2, nv / 3 | 0), (t) => [1, t]);
}

/** Cloak over the back, from both shoulders to the floor, framing the figure. */
function buildCloak(k, res, R) {
  const CF = foldSet(13, 0, 1, R, { stagger: 0.25 });
  const cols = CF.cols(res > 0.7 ? 6 : 4);
  // angular extent: from the -X front edge round the back to the +X edge
  const edgeA = (v) => lerp(1.05, 1.95, ss(0, 0.25, v)) - 0.45 * ss(0.3, 1, v); // -X side opening angle
  const edgeB = (v) => lerp(1.1, 2.0, ss(0, 0.25, v)) - 0.25 * ss(0.3, 1, v);
  const S = (u, v, o, inset) => {
    const a0 = -edgeA(v), a1 = edgeB(v) - TAU; // going negative through the back
    const th = lerp(a0, a1, u);
    const yTop = 1.44 + 0.02 * Math.sin(u * PI);
    const yBot = 0.01 + 0.03 * (0.5 + 0.5 * Math.sin(u * 23)) + 0.12 * G(u, 0.12);
    const y = lerp(yTop, yBot, v);
    const r = CF.at(u), f = CF.cur;
    const amp = 0.05 * f.a * ss(f.st * 0.4, 0.25 + f.st, v) * (0.4 + 0.6 * v);
    // cloak hangs from the shoulder blades: radius never tucks in below them
    const yy = Math.min(y, 1.47);
    let base = bodyR(th, yy);
    if (y < 1.36) base = Math.max(base, bodyR(th, 1.36) * 1.02 + (1.36 - y) * 0.06);
    if (y < 1.2) base = Math.max(base, bodyR(th, y) + lerp(0.04, 0.07, ss(0.3, 0.6, v)));
    const clear = lerp(-0.004, 0.03, ss(0, 0.12, v));
    const edge = ss(0, 0.12, Math.min(u, 1 - u));
    const rad = base + clear + (r - 0.4) * amp * 1.5 * (0.4 + 0.6 * edge) + 0.04 * ss(0.9, 1, v) * edge - 0.03 * (1 - edge) * ss(0.3, 0.6, v) - inset;
    BODY(yy, bs);
    const cx = bs[0] * 0.6, cz = bs[1] - 0.01;
    o.x = cx + Math.sin(th) * rad; o.z = cz + Math.cos(th) * rad; o.y = Math.max(0.003, y + tiltY(o.x - cx, y));
    shade(o, lerp(1, r, saturate(amp / 0.035)));
    o.ao *= 0.75 + 0.25 * ss(0, 0.3, y);
    o.s = u * 1.2; o.t = y;
  };
  sheet(k, cols.length - 1, Math.round(40 * res), (u, v, o, inset, i) => S(i >= 0 ? cols[i] : u, v, o, inset), (x, y, z) => [x, 0.3, z]);
  return S;
}

/** Cascade falling from the gather. */
function buildFall(k, res, R) {
  const top = bodyPt(GA, 1.14, 0.07);
  const CF = foldSet(5, 0, 1, R, { stagger: 0.1 });
  const cols = CF.cols(6);
  const p = [0, 0, 0];
  const S = (u, v, o, inset) => {
    const L = 0.62 + 0.22 * Math.sin(u * PI * 0.9 + 0.2);
    const y = top[1] - v * L;
    const spread = 0.25 + 0.75 * Math.pow(v, 0.6);
    const ang = GA + 0.1 + (u - 0.5) * spread + 0.1 * v;
    const r = CF.at(u);
    bodyPt(ang, y, 0, p);
    const out = 0.07 + 0.035 * v + (r - 0.4) * (0.02 + 0.05 * v) * CF.cur.a - inset - 0.03 * ss(0.08, 0, v);
    o.x = p[0] + Math.sin(ang) * out; o.y = y; o.z = p[2] + Math.cos(ang) * out;
    shade(o, r); o.s = u * 0.3; o.t = v;
  };
  sheet(k, cols.length - 1, Math.round(24 * res), (u, v, o, inset, i) => S(i >= 0 ? cols[i] : u, v, o, inset), [1, 0, 0.2]);
}

// ---- hands. side=+1 for the -X (right) hand.
function buildHand(k, w, dir, palm, side, curl = 0.3, res = 1, spread = 1) {
  const D = v3.norm(dir), N = v3.norm(v3.mad(palm, D, -v3.dot(palm, D))), S = v3.scale(v3.cross(D, N), side);
  const P = (a, b, c) => [w[0] + D[0] * a + S[0] * b + N[0] * c, w[1] + D[1] * a + S[1] * b + N[1] * c, w[2] + D[2] * a + S[2] * b + N[2] * c];
  const F = path([P(-0.025, 0, 0), P(0.03, 0.002, 0), P(0.07, 0.002, 0.002), P(0.1, 0, 0.004)], 8, N);
  loft(k, F, 12, (t, a, o) => {
    const e = t > 0.78 ? Math.sqrt(Math.max(0.05, 1 - ((t - 0.78) / 0.22) ** 2)) : 1;
    o.ao = 0.92;
    return [lerp(0.025, 0.039, ss(0, 0.6, t)) * (0.65 + 0.35 * e), (lerp(0.019, 0.0135, t) + 0.004 * G(t - 0.35, 0.2)) * e];
  });
  const lens = [0.064, 0.071, 0.067, 0.054];
  for (let i = 0; i < 4; i++) {
    const b = 0.027 - i * 0.0185, L = lens[i], c = (Array.isArray(curl) ? curl[i] : curl * (0.8 + i * 0.18));
    let a = 0.088 - Math.abs(i - 1.2) * 0.004, cc = 0.003, ang = 0, bb = b;
    const pts = [P(0.07, b * 0.9, 0.002), P(a, bb, cc)];
    for (const [s, m] of [[0.45, 0.7], [0.3, 1.1], [0.25, 0.8]]) { ang += c * m; a += Math.cos(ang) * L * s; cc += Math.sin(ang) * L * s; bb += (1.5 - i) * 0.0025 * spread; pts.push(P(a, bb, cc)); }
    limb(k, pts, 0.0095, 0.0068, { n: 8, seg: 6, ref: N, cap: 0.12, cap0: false, flat: 0.9, ao: (t) => 0.82 + 0.18 * t });
  }
  const tc = (Array.isArray(curl) ? curl[1] : curl) * 0.6;
  limb(k, [P(0.012, 0.018, 0.004), P(0.042, 0.043, 0.012), P(0.072, 0.054 - tc * 0.02, 0.02 + tc * 0.03), P(0.098, 0.052 - tc * 0.04, 0.026 + tc * 0.05)], 0.014, 0.008, { n: 7, seg: 6, ref: N, cap: 0.15, cap0: false });
}

const ARMR = lut([[0, 0.02], [0.1, 0.042], [0.2, 0.045], [0.38, 0.04], [0.55, 0.034], [0.67, 0.037], [0.85, 0.028], [1, 0.022]], 64);
function buildArm(k, sh, el, wr, o, res, R) {
  const sg = Math.sign(sh[0]);
  const root = v3.add(sh, [-sg * 0.07, 0.0, 0]);
  const F = path([root, sh, v3.lerp(sh, el, 0.5), el, v3.lerp(el, wr, 0.5), wr], Math.round(30 * res), o.ref || [0, 0, 1]);
  loft(k, F, 14, (t, a, q) => { q.ao = 0.95; const r = ARMR(t)[0]; return [r, r * (t > 0.8 ? 0.82 : 1)]; });
  const sl = o.sleeve ?? 0.6, n = Math.round(sl * (F.length - 1));
  const SF = F.slice(0, n + 1); SF.L = F.L * sl;
  const FS = foldSet(6, 0, TAU, R, { closed: true });
  const drop = o.drop ?? 0.1;
  const mk = (inner) => (u, v, q, i, j) => {
    const f = SF[j], a = u * TAU, t = v, r0 = ARMR(t * sl)[0];
    const ca = Math.cos(a), sa = Math.sin(a);
    const dx = f.N[0] * ca + f.B[0] * sa, dy = f.N[1] * ca + f.B[1] * sa, dz = f.N[2] * ca + f.B[2] * sa;
    const cr = FS.at(a + t * 1.8);
    let r = r0 + 0.002 + 0.01 * ss(0.05, 0.5, t) + 0.014 * t * t + (cr - 0.5) * 0.012 * ss(0.15, 0.5, t) - (inner ? 0.007 : 0);
    const hang = Math.max(0, -dy) ** 1.5 * drop * ss(0.35, 1, t) * (0.9 + 0.2 * cr);
    const pinch = 1 - 0.15 * saturate(hang / 0.12);
    q.x = f.p[0] + dx * r * pinch; q.y = f.p[1] + dy * r - hang; q.z = f.p[2] + dz * r * pinch;
    shade(q, lerp(1, cr, ss(0.15, 0.5, t)), 0.9); if (inner) q.ao = 0.4;
    q.s = u * 0.3; q.t = t * 0.4;
  };
  const nu = 30;
  grid(k, nu, n, mk(false), { wrap: true });
  grid(k, nu, n, mk(true), { wrap: true, flip: true, skip: (i, j) => j < n * 0.5 });
  const A = mk(false), B = mk(true);
  grid(k, nu, 1, (u, v, q) => { (v ? B : A)(u, 1, q, 0, n); q.ao = 0.8; }, { wrap: true, both: true });
  return F;
}

/** Hair gathered into a soft coiled knot at the nape. */
function buildLongHair(k, H) {
  const c = H([0, -0.2, -0.4]);
  const ax = v3.norm(v3.sub(H([0, -0.5, -1.4]), c));
  const X = v3.norm(v3.cross([0, 1, 0], ax)), Y = v3.cross(ax, X);
  grid(k, 40, 16, (u, v, o) => {
    const a = u * TAU, b = lerp(-0.8, PI / 2, v), w = Math.sin(a * 7 + v * 9) * 0.6 + Math.sin(a * 13 + v * 14) * 0.4;
    const r = 0.046 * (1 + 0.1 * w), cb = Math.cos(b);
    const x = Math.cos(a) * cb * r * 1.35, y = Math.sin(a) * cb * r * 0.95, z = Math.sin(b) * r * 0.85;
    o.x = c[0] + X[0] * x + Y[0] * y + ax[0] * z; o.y = c[1] + X[1] * x + Y[1] * y + ax[1] * z; o.z = c[2] + X[2] * x + Y[2] * y + ax[2] * z;
    shade(o, 0.5 + 0.5 * w, 0.9); o.c *= 0.95; o.s = u * 0.2; o.t = v * 0.1;
  }, { wrap: true, poles: true, face: (x, y, z) => [x - c[0], y - c[1], z - c[2]] });
}

function buildFoot(k, x, z, yaw) {
  k.tf(x, 0, z, yaw, () => {
    const F = path([[0, 0.08, -0.07], [0, 0.045, 0.0], [0, 0.026, 0.07], [0, 0.016, 0.135]], 10, [0, 1, 0]);
    loft(k, F, 12, (t, a, o) => { const e = t > 0.72 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.72) / 0.28) ** 2)) : 1; o.ao = 0.55 + 0.45 * t; return [lerp(0.03, 0.044, ss(0.2, 0.8, t)) * e, lerp(0.04, 0.015, ss(0, 0.7, t)) * e]; });
  });
}

function buildCodex(k, w, h, t) {
  // lies in XY, thickness along Z, spine at -X
  for (const s of [-1, 1]) k.rb(0, 0, s * (t / 2 - 0.004), w, h, 0.008, 0.003);
  k.rb(-w / 2 + 0.004, 0, 0, 0.014, h, t, 0.006);
  k.keep(() => { k.c(0.84); k.occ(0.75); k.rb(0.002, 0, 0, w - 0.014, h - 0.014, t - 0.012, 0.003); });
  for (const y of [-0.3, -0.1, 0.1, 0.3]) k.rb(-w / 2 - 0.003, y * h, 0, 0.006, 0.008, t * 0.95, 0.002);
  for (const s of [-1, 1]) k.tf(0.004, 0, s * t / 2, s > 0 ? 0 : PI, () => {
    star3(k, 8, w * 0.24, 0.006, 0.42, PI / 2, 0.7);
    const m = 0.016, fr = [[-w / 2 + m, -h / 2 + m], [-w / 2 + m, h / 2 - m], [w / 2 - m, h / 2 - m], [w / 2 - m, -h / 2 + m]];
    k.tbar(fr, 0.006, 0.003, 0, { loop: true });
  });
  k.rb(w / 2, 0, 0, 0.01, 0.03, t + 0.006, 0.003);
}

export function buildStatue(k, o = {}) {
  const res = o.res || 0.85, M = o.mat || 'rav_marble', R = rng('rowena');
  bake();
  GF = foldSet(17, -PI, PI, R, { closed: true, stagger: 0.35 });
  BF = foldSet(22, -PI, PI, R, { closed: true, stagger: 0.5, a0: 0.4, a1: 1.2 });
  k.m(M);
  buildGown(k, res);
  buildMantle(k, res, R);
  buildCloak(k, res, R);
  buildFall(k, res, R);
  buildFoot(k, 0.13, 0.15, 0.35);

  const HM = m4.compose([0.018, 1.625, 0.012], [0.14, -0.25, 0.07], 0.245);
  const H = (p) => m4.transformPoint(HM, p);
  k.tm(HM, () => { buildHead(k, res); buildHairCap(k, res); buildDiadem(k, o.diadem || M, o.gem || [M, 0.85], res); });
  k.m(M);
  buildLongHair(k, H, res, R);

  // brooches at the shoulders
  for (const s of [-1, 1]) { const b = bodyPt(s * 1.0, 1.425, 0.012); k.tf(b[0], b[1], b[2], [-0.6, s * 0.8, 0], () => { star3(k, 8, 0.026, 0.012, 0.6); k.ball(0, 0, 0.006, 0.011, 1, 8); }); }

  // -X arm clasps a codex against the breast
  const bY = v3.norm([0.35, 0.9, -0.25]), bZ0 = [-0.55, 0.0, 0.85];
  const bX = v3.norm(v3.cross(bY, bZ0)), bZ = v3.cross(bX, bY);
  const bc = [-0.1, 1.225, 0.175];
  k.tm(basis(bX, bY, bZ, bc), () => buildCodex(k, 0.16, 0.22, 0.045));
  const wrR = v3.mad(v3.mad(v3.mad(bc, bY, -0.1), bX, -0.1), bZ, 0.03);
  const shR = [-0.148, 1.378, -0.015], elR = [-0.225, 1.13, 0.04];
  buildArm(k, shR, elR, wrR, { sleeve: 0.62, drop: 0.1 }, res, R);
  const hd = v3.norm(v3.add(v3.mad(bX, bY, 0.45), v3.scale(bZ, 0.1)));
  buildHand(k, wrR, hd, v3.scale(bZ, -1), 1, [0.2, 0.28, 0.36, 0.45], res, 0.6);

  // +X arm extended in an open gesture of welcome
  const shL = [0.175, 1.398, -0.015], elL = [0.285, 1.18, 0.07], wrL = [0.34, 1.2, 0.3];
  buildArm(k, shL, elL, wrL, { sleeve: 0.7, drop: 0.13 }, res, R);
  buildHand(k, wrL, [0.25, 0.15, 0.95], [-0.3, 1, -0.05], -1, [0.12, 0.18, 0.26, 0.34], res, 1.0);
}
