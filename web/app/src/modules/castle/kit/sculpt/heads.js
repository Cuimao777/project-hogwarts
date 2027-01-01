// Carved human heads as displaced parametric surfaces. Unit space: chin y=-0.5, crown y=0.5, facing +Z.
import { TAU, PI, clamp, sat, lerp, ss, norm, rng, table } from './util.js';

const G = (x, w) => Math.exp(-(x * x) / (w * w));
const G2 = (x, y, wx, wy) => Math.exp(-((x * x) / (wx * wx) + (y * y) / (wy * wy)));

// y, half width, front z, back z
const SL = [
  [-0.515, 0.0, 0.2, 0.2],
  [-0.505, 0.08, 0.3, 0.08],
  [-0.48, 0.14, 0.345, -0.04],
  [-0.44, 0.195, 0.365, -0.14],
  [-0.38, 0.24, 0.372, -0.22],
  [-0.30, 0.268, 0.385, -0.28],
  [-0.22, 0.287, 0.395, -0.33],
  [-0.13, 0.305, 0.392, -0.375],
  [-0.05, 0.318, 0.385, -0.41],
  [0.03, 0.322, 0.378, -0.435],
  [0.11, 0.328, 0.392, -0.45],
  [0.20, 0.33, 0.385, -0.455],
  [0.30, 0.312, 0.352, -0.435],
  [0.39, 0.265, 0.285, -0.37],
  [0.455, 0.185, 0.185, -0.265],
  [0.495, 0.09, 0.07, -0.15],
  [0.508, 0.0, -0.04, -0.04],
];
const NS = 256, Y0 = -0.515, Y1 = 0.508, TAB = new Float32Array((NS + 1) * 3);
for (let i = 0; i <= NS; i++) TAB.set(table(SL, lerp(Y0, Y1, i / NS)).map((v, k) => (k ? v : Math.max(0, v))), i * 3);
function slice(y) {
  const f = clamp(((y - Y0) / (Y1 - Y0)) * NS, 0, NS - 1e-3), i = f | 0, t = f - i, o = i * 3;
  return [TAB[o] + (TAB[o + 3] - TAB[o]) * t, TAB[o + 1] + (TAB[o + 4] - TAB[o + 1]) * t, TAB[o + 2] + (TAB[o + 5] - TAB[o + 2]) * t];
}

/** Facial relief at frontal coords (x,y). Returns [displacement, cavity]. */
export function faceField(x, y, o = {}) {
  const ax = Math.abs(x), fem = o.fem ? 1 : 0, st = o.stern || 0, old = o.old || 0, K = o.k ?? 1;
  let d = 0, cav = 0;
  // brow ridge
  const bt = sat(ax / 0.26);
  const by = 0.108 - st * 0.035 * (1 - bt) + (o.worry || 0) * 0.03 * (1 - bt) + 0.014 * Math.sin(bt * PI) + fem * 0.008;
  const bm = ss(0.31, 0.2, ax);
  d += (fem ? 0.016 : 0.03) * (o.brow ?? 1) * (y > by ? G(y - by, 0.05) : G(y - by, 0.028)) * bm;
  // orbit
  const ex = ax - 0.132, ey = y - 0.028;
  const sock = G2(ex + 0.005, ey - 0.008, 0.078, ey > 0 ? 0.045 : 0.055);
  d -= 0.052 * sock * (1 + old * 0.25); cav += sock * 0.55;
  // eye
  const ew = 0.064 * (o.eye || 1), tilt = ey - ex * (0.06 + st * 0.18 - (o.worry || 0) * 0.15);
  if (ax > 0.04 && ax < 0.23 && ey > -0.08 && ey < 0.08) {
    const q = ex / ew, inside = Math.max(0, 1 - q * q);
    const up = (0.03 * (o.lid ?? 1)) * Math.pow(inside, 0.8) * (o.eye || 1), dn = 0.02 * Math.pow(inside, 0.8) * (o.eye || 1);
    const lim = tilt > 0 ? up : dn, r = Math.abs(tilt) - lim;
    const m = ss(1.25, 0.95, Math.abs(q));
    const ball = ss(0.008, -0.006, r) * m;
    d += 0.034 * ball * (0.55 + 0.45 * inside);
    const lm = ss(1.35, 0.8, Math.abs(q));
    d += (tilt > 0 ? 0.024 : 0.012) * G(r - 0.012, 0.011) * lm; // lids
    cav += 0.55 * G(r - 0.002, 0.009) * m + (tilt > 0 ? 0.35 * G(r - 0.03, 0.01) * lm : 0);
    cav -= ball * 0.45;
    if (o.pupil !== false) { const p = G2(ex, tilt - 0.004, 0.014, 0.014); d -= 0.012 * p; cav += p * 0.9; }
  }
  // nose
  const nl = o.nose ?? 1, nw = (fem ? 0.86 : 1) * (o.nw || 1), ny = o.ny ?? -0.135;
  if (y < 0.16 && y > ny - 0.1 && ax < 0.16) {
    const t = sat((0.09 - y) / (0.09 - ny));
    let h = (0.018 + 0.1 * Math.pow(t, fem ? 1.25 : 1.05)) * nl;
    h += (o.hook || 0) * 0.02 * G(t - 0.45, 0.2);
    h *= ss(0.16, 0.08, y);
    const under = y < ny ? Math.sqrt(Math.max(0, 1 - ((ny - y) / 0.045) ** 2)) : 1;
    const w = (0.03 + 0.02 * t * t + 0.006) * nw;
    const q = ax / w;
    const ridgeP = Math.exp(-q * q * 1.1), flank = Math.max(0, 1 - q / 2.3);
    const prof = Math.max(ridgeP, flank * flank * (1.6 - 0.6 * flank) * 0.75);
    let n = h * prof * under;
    n = Math.max(n, 0.0) ;
    const tip = G2(x, y - ny - 0.005, 0.04 * nw, 0.035) * 0.012 * nl;
    const ala = 0.05 * (0.6 + 0.4 * nl) * G2(ax - 0.05 * nw, y - ny + 0.008, 0.027 * nw, 0.03);
    d += Math.max(n + tip, ala + n * 0.35);
    cav += 0.75 * G2(ax - 0.028, y - ny + 0.045, 0.028, 0.014) + 0.35 * G2(ax - 0.088 * nw, y - ny, 0.014, 0.035);
  }
  // cheeks
  const ck = o.cheek ?? 1;
  d += 0.024 * ck * G2(ax - 0.2, y + 0.075, 0.075, 0.05);
  d -= (0.006 + 0.018 * old + 0.022 * (o.gaunt || 0)) * (fem ? 0.3 : 1) * G2(ax - 0.2, y + 0.22, 0.06, 0.07);
  d += (fem ? 0.016 : 0) * G2(ax - 0.15, y + 0.15, 0.08, 0.08) + (o.fat || 0) * 0.04 * G2(ax - 0.17, y + 0.2, 0.1, 0.1);
  // nasolabial fold
  if (y < -0.11 && y > -0.36) {
    const lx = 0.082 * nw + (-0.13 - y) * 0.38, k = ((fem ? 0.25 : 0.55) + old * 0.7 + (o.smile || 0) * 0.4) * ss(-0.11, -0.16, y) * ss(-0.36, -0.27, y);
    d -= 0.01 * k * G(ax - lx, 0.014); d += 0.012 * k * G(ax - lx - 0.035, 0.03); cav += 0.3 * k * G(ax - lx, 0.014);
  }
  // mouth
  const mw = (o.mw || 1) * 0.088, q = ax / mw;
  const my = -0.265 + ((o.smile || 0) * 0.035 - st * 0.012 - (o.worry || 0) * 0.02) * Math.min(q, 1.3) ** 2;
  const mx = ss(1.2, 0.55, q), dy = y - my;
  d += 0.01 * G2(x, y + 0.25, 0.13, 0.08);
  if (o.open) {
    const oh = 0.015 + 0.05 * o.open, e = Math.sqrt(q * q * 1.1 + ((dy + oh * 0.5) / oh) ** 2);
    const op = ss(1.15, 0.7, e);
    d -= 0.1 * op; cav += op * 1.6;
    d += 0.02 * G(e - 1.3, 0.3) * ss(1.6, 1.0, q);
  } else {
    const lipK = (fem ? 1.25 : 1) * (1 - old * 0.3);
    d += 0.015 * lipK * G(dy - 0.021, 0.016) * mx;
    d += 0.017 * lipK * G(dy + 0.025, 0.017) * ss(1.0, 0.35, q);
    d -= 0.018 * G(dy, 0.009) * mx;
    cav += 0.85 * G(dy, 0.012) * ss(1.25, 0.7, q) + 0.3 * G2(ax - mw, dy, 0.015, 0.02);
  }
  const lo = o.open ? 0.05 * o.open : 0;
  d -= 0.013 * G(y + 0.335 + lo, 0.022) * ss(0.12, 0.03, ax); cav += 0.3 * G(y + 0.335 + lo, 0.022) * ss(0.11, 0.03, ax);
  d += (fem ? 0.01 : 0.02) * (o.chin ?? 1) * G2(x, y + 0.425, fem ? 0.07 : 0.09, 0.055);
  if (st > 0.3) { const f = G2(ax - 0.022, y - 0.14, 0.009, 0.035) * st; d -= 0.008 * f; cav += 0.4 * f; }
  if (old > 0.3) for (let i = 0; i < 2; i++) { const f = G(y - 0.2 - i * 0.05 - 0.01 * Math.cos(x * 12), 0.01) * ss(0.2, 0.1, ax) * old; d -= 0.006 * f; cav += 0.35 * f; }
  return [d * K, sat(cav)];
}

/** Base skull point. */
function skull(th, y, o) {
  let [w, zf, zb] = slice(y);
  const fem = o.fem ? 1 : 0, J = (o.jaw ?? 1) * (fem ? 0.88 : 1.04), Wd = (o.w || 1) * (fem ? 0.96 : 1);
  w *= Wd * lerp(J, 1, ss(-0.42, -0.08, y)) * (1 + (o.fat || 0) * 0.12 * G(y + 0.25, 0.15));
  const zc = lerp(-0.02, (zf + zb) / 2, 0.5), sn = Math.sin(th), cs = Math.cos(th);
  const rz = cs > 0 ? zf - zc : zc - zb;
  const e = cs > 0 ? (fem ? 0.88 : 0.8) : 1;
  return [w * Math.sign(sn) * Math.abs(sn) ** e, y, zc + Math.max(0, rz) * Math.sign(cs) * Math.abs(cs) ** (cs > 0 ? e : 1)];
}
export function headPt(th, y, o = {}, off = 0) {
  const p = skull(th, y, o), cs = Math.cos(th), sn = Math.sin(th);
  let d = 0, cav = 0;
  if (cs > 0 && !o.blank) { [d, cav] = faceField(p[0], y, o); const f = ss(0.05, 0.55, cs); d *= f; cav *= f; }
  // temples
  d -= 0.012 * G2(Math.abs(th) - 1.05, y - 0.12, 0.25, 0.1);
  const fx = sn * 0.35;
  return [p[0] + fx * d + sn * off, y + (o.long ? 0 : 0), p[2] + d + cs * off, cav];
}

// sample layouts (half, from centre outward) in theta and rows in y
const COLS0 = [0, 0.035, 0.07, 0.105, 0.15, 0.2, 0.25, 0.3, 0.36, 0.42, 0.48, 0.55, 0.63, 0.73, 0.85, 1.0, 1.2, 1.45, 1.8, 2.3, 2.75];
const ROWS0 = [-0.515, -0.5, -0.475, -0.44, -0.405, -0.37, -0.345, -0.325, -0.305, -0.29, -0.277, -0.265, -0.253, -0.24, -0.222, -0.2, -0.185, -0.172, -0.158, -0.14, -0.12, -0.095, -0.07, -0.045, -0.022, -0.005, 0.01, 0.022, 0.034, 0.046, 0.058, 0.07, 0.085, 0.105, 0.13, 0.165, 0.21, 0.27, 0.33, 0.39, 0.44, 0.48, 0.508];

const COLS1 = [0, 0.05, 0.1, 0.16, 0.23, 0.31, 0.39, 0.48, 0.6, 0.76, 0.98, 1.3, 1.8, 2.45];
const ROWS1 = [-0.515, -0.49, -0.45, -0.41, -0.365, -0.335, -0.305, -0.288, -0.265, -0.245, -0.215, -0.185, -0.165, -0.14, -0.11, -0.075, -0.04, -0.012, 0.008, 0.028, 0.048, 0.066, 0.085, 0.11, 0.15, 0.21, 0.29, 0.37, 0.44, 0.49, 0.508];

/**
 * Emit a head in b's frame. o: face params + {q (quality 0..1), ears, neck, hide (skip back), yMax}
 */
export function head(b, o = {}) {
  const lod = o.lod ?? b.lod, q = o.q ?? 1;
  let half, rows;
  if (lod === 0) {
    half = q >= 1 ? COLS0 : COLS1; rows = q >= 1 ? ROWS0 : ROWS1;
  } else if (lod === 1) { half = [0, 0.08, 0.17, 0.3, 0.42, 0.58, 0.85, 1.3, 2.1]; rows = [-0.515, -0.47, -0.41, -0.33, -0.265, -0.2, -0.165, -0.13, -0.06, 0.0, 0.03, 0.07, 0.11, 0.2, 0.32, 0.43, 0.508]; }
  else { half = [0, 0.5, 1.3, 2.2]; rows = [-0.515, -0.42, -0.25, -0.13, 0.03, 0.13, 0.32, 0.508]; }
  if (o.yMax) { rows = rows.filter((y) => y < o.yMax); rows.push(o.yMax); }
  const cols = [...half.slice(1).reverse().map((a) => -a), ...half, PI];
  const oo = lod === 2 ? { ...o, blank: true } : lod === 1 ? { ...o, pupil: false } : o;
  const nc = cols.length, v0 = b.nv, i0 = b.I.length;
  const maxA = o.maxA || 9;
  for (const y of rows) for (const th of cols) {
    const p = headPt(th, y, oo);
    if (lod === 2 && th === 0 && y === -0.13) p[2] += 0.08;
    const vi = b.v(p[0], p[1], p[2], 1 - p[3] * 0.62);
    b.A[vi * 4 + 1] = p[3] * 0.3;
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nc; i++) {
    const i1 = (i + 1) % nc;
    if (Math.abs(cols[i]) > maxA && Math.abs(cols[i1]) > maxA) continue;
    const a = v0 + j * nc + i, c = v0 + j * nc + i1;
    // mirror the diagonal choice for symmetry
    if (cols[i] < 0) { b.t(a, c, a + nc); b.t(c, c + nc, a + nc); } else b.q(a, c, c + nc, a + nc);
  }
  b.smooth(i0, v0);
  const fem = o.fem ? 1 : 0;
  if (o.ears !== false && lod < 2) for (const m of [-1, 1]) {
    const w = 0.315 * (o.w || 1);
    b.grid(b.L(6, 4, 3), b.L(4, 2, 1), (u, v) => {
      const a = lerp(-1.9, 1.9, u), r = v;
      const ey = Math.cos(a) * 0.1 * (0.3 + 0.7 * r) , ez = -Math.sin(a) * 0.06 * (0.3 + 0.7 * r);
      const out = Math.sin(r * PI * 0.85) * 0.06 * (0.5 + 0.5 * Math.max(0, Math.sin(a) + 0.3));
      return [m * (w - 0.01 + out + 0.0), -0.03 + ey * (r > 0.99 ? 1.05 : 1), -0.06 + ez - 0.01, r < 0.5 ? 0.6 : 1];
    }, { face: [m, 0, 0.3] });
  }
  if (o.neck !== false) {
    const nr = (fem ? 0.16 : 0.195) * (o.neckR || 1), L = o.neckLen || 1.0;
    b.sweep([[0, -0.1, -0.1, nr * 1.05, nr * 1.1], [0, -0.45, -0.1, nr, nr * 1.02], [0, -L * 0.8, -0.12, nr * 1.08, nr * 1.05], [0, -L, -0.12, nr * 1.5, nr * 1.25]], { n: b.L(4, 2, 1), seg: b.L(12, 8, 5), cap1: false, ao: (t) => lerp(0.55, 0.9, t) });
  }
}

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Grooved lock / mass swept along keys [[x,y,z,rw,rd]]. */
export function lock(b, K, o = {}) {
  const n = o.n || 6, lod = b.lod, seg = lod === 0 ? n * (o.per || 3) : lod === 1 ? Math.max(6, n) : 5, amp = o.amp ?? 0.18, wv = o.wave ?? 1.5, sd = o.seed || 0;
  b.sweep(K, { n: o.rows || b.L(K.length * 3, K.length, 2), seg, side: o.side || [1, 0, 0], fixed: !!o.side, cap0: o.cap0, capK: 0.5,
    sec: (a, t) => {
      const g = lod === 2 ? 0.7 : Math.sqrt(0.5 + 0.5 * Math.cos(a * n + Math.sin(t * 8 + sd) * wv + sd));
      const k = 1 - amp + amp * g * 1.3;
      return [Math.cos(a) * k, Math.sin(a) * k, 0.55 + 0.45 * g];
    }, ao: o.ao });
}

/**
 * Hair over the skull. o: {style:'bob'|'long'|'short'|'curl'|'bald', len, vol, n, wave, fringe, open}
 */
export function hair(b, o = {}) {
  const style = o.style || 'bob', lod = b.lod;
  const L = o.len ?? { bob: 0.28, long: 1.2, short: 0, curl: 0.12, bald: 0 }[style];
  const vol = 0.04 * (o.vol ?? 1), n = o.n || (lod ? 12 : 14), wave = o.wave ?? 1, fr = o.fringe ?? 0.27;
  const ph = rng(o.seed || 3)() * 6, ho = { w: o.w, fem: o.fem, jaw: o.jaw };
  const hang = style === 'bob' || style === 'long' || (style === 'curl' && L > 0.05);
  const capL = style === 'long' ? Math.min(L, 0.45) : L;
  const nu = lod === 0 ? n * 3 : lod === 1 ? 14 : 8, nv = b.L(hang ? 9 : 6, 5, 3);
  const op = o.open ?? 0.7;
  const yEnd = (a) => {
    const aa = Math.abs(a);
    const front = fr - 0.1 * ss(0.1, 0.8, aa) + (o.peak ? -o.peak * G(aa, 0.15) : 0);
    let side;
    if (!hang) side = lerp(lerp(0.12, -0.08, ss(0.9, 1.25, aa)), -0.3, ss(1.9, 2.7, aa)) + 0.13 * G(aa - 1.72, 0.22);
    else side = -0.14 - capL + (lod === 0 ? 0.025 * Math.sin(a * 7 + ph) : 0);
    return lerp(front, side, ss(op, op + (hang ? 0.32 : 0.4), aa));
  };
  const bald = style === 'bald', a0 = bald ? 1.05 : -PI, span = bald ? TAU - 2.1 : TAU;
  const rowsN = nv + (hang && lod < 2 ? 1 : 0);
  b.grid(nu, rowsN, (u, vv, i, j) => {
    const inner = j > nv, v = Math.min(1, j / nv);
    const th = a0 + u * span, a = wrapA(th), aa = Math.abs(a), ye = yEnd(a);
    const yTop = bald ? lerp(0.02, 0.2, ss(1.05, 2.2, aa)) : 0.508;
    let y = lerp(yTop, ye, Math.pow(v, hang ? 1.0 : 0.85));
    const isHang = hang && aa > op + 0.1;
    const yRef = 0.02;
    let p;
    if (y > yRef || !isHang) p = skull(a, y, ho);
    else {
      const s0 = skull(a, yRef, ho), dn = yRef - y;
      const k = 1.02 + 0.1 * ss(0, 0.35, dn) + (style === 'bob' ? 0.07 * G(y - ye - 0.07, 0.07) : 0);
      p = [s0[0] * k, y, (s0[2] + 0.06) * k - 0.06];
    }
    let g;
    if (lod === 2) g = 0.6;
    else if (style === 'curl') g = 0.5 + 0.5 * Math.sin(th * n * 0.75 + 1.5 * Math.sin(v * 9 + ph)) * Math.cos(v * 16 + th * 3);
    else g = Math.sqrt(0.5 + 0.5 * Math.cos(th * n + Math.sin(y * 12 + th * 2 + ph) * wave * 1.3));
    const amp = (o.amp ?? (style === 'curl' ? 0.035 : 0.02)) * (lod ? 0.6 : 1);
    let t = vol + amp * g * ss(0.0, 0.3, v);
    if (!bald && style !== 'curl' && o.part !== false) t -= vol * 0.6 * G(aa, 0.07) * ss(1, 0.2, v);
    if (bald) t = t * Math.sin(PI * clamp(v, 0.03, 0.97)) * ss(1.05, 1.5, aa) - 0.004;
    else if (isHang) { if (inner) { t = -0.06; y += 0.06; } else t *= 1 - 0.35 * ss(0.85, 1, v); }
    else t = lerp(t * (hang ? 1 : 0.9), -0.006, ss(0.55, 1, v));
    if (inner && !isHang) t = -0.01;
    const cy = clamp(y, -1, 0.12);
    const dir = j === 0 && !bald ? [0, 1, 0] : norm([p[0], Math.max(0, y - cy) * 1.2, p[2] + 0.05]);
    return [p[0] + dir[0] * t, y + dir[1] * t, p[2] + dir[2] * t, inner ? 0.5 : 0.6 + 0.4 * g];
  }, { wrap: !bald, flip: true });

  if (style === 'long') {
    const sp = o.spread ?? 0.5, bk = o.back ?? 0.0, yb = -0.14 - L;
    lock(b, [[0, 0.15, -0.16, 0.3, 0.26], [0, -0.25, -0.22, 0.37, 0.25], [0, -0.7, -0.33 - bk * 0.5, sp, 0.19], [0, lerp(-0.7, yb, 0.55), -0.4 - bk, sp * 0.92, 0.15], [0, yb, -0.42 - bk, sp * 0.5, 0.08]],
      { n: 11, side: [1, 0, 0], amp: 0.14, wave: wave * 1.5, seed: ph, rows: b.L(10, 5, 3) });
    if (o.locks) for (const m of [-1, 1]) {
      const ll = o.lockLen ?? 0.7, lf = o.lockFwd ?? 0.25;
      lock(b, [[m * 0.27, 0.0, -0.04, 0.08, 0.13], [m * 0.31, -0.4, -0.04, 0.08, 0.13], [m * 0.4, -0.72, lf * 0.5, 0.11, 0.07], [m * 0.43, -0.6 - ll * 0.6, lf, 0.1, 0.055], [m * 0.42, -0.6 - ll, lf * 1.15, 0.03, 0.025]],
        { n: 5, per: 2, amp: 0.25, wave: 2 * wave, seed: ph + m, rows: b.L(9, 4, 2) });
    }
  }
}

/** Beard. o:{len (below chin), w, fwd, fork, tipW} */
export function beard(b, o = {}) {
  const L = o.len ?? 0.6, lod = b.lod, wd = o.w ?? 1, fwd = o.fwd ?? 0.15, ho = { w: o.w, jaw: o.jaw };
  const n = 8, nu = lod === 0 ? 24 : lod === 1 ? 10 : 6, nv = b.L(6, 3, 2), A = 1.6, th0 = 0.05 * (o.thick ?? 1);
  // cheek / jaw growth
  b.grid(nu, nv, (u, v) => {
    const s = u * 2 - 1, a = s * A, aa = Math.abs(a);
    const yt = lerp(-0.325, -0.2, ss(0.2, 0.75, aa)) + 0.24 * ss(0.9, 1.55, aa);
    const yb = lerp(-0.515, -0.36, ss(0.3, 1.6, aa));
    const y = lerp(yt, Math.max(yb, -0.5), v);
    const p = skull(a, y, ho);
    const g = lod === 2 ? 0.6 : Math.sqrt(0.5 + 0.5 * Math.cos(s * n * PI + v * 2));
    const t = (th0 * (0.5 + 0.8 * (1 - aa / A)) * Math.sin(Math.min(1, v * 1.25) * PI * 0.5) + 0.012 * g * v) * ss(A, A - 0.35, aa) - 0.006 + (v > 0.8 && L < 0.2 ? -(v - 0.8) * 0.3 : 0);
    const dn = v * v * Math.min(L, 0.25) * 0.5 * (1 - aa / A);
    return [p[0] + Math.sin(a) * t, y - dn - t * 0.5 * v, p[2] + Math.cos(a) * t, 0.62 + 0.38 * g];
  }, { flip: true });
  if (L >= 0.12) {
    const fork = o.fork || 0, tw = o.tipW ?? 0.06, W = 0.26 * wd;
    const zAt = (t) => 0.24 + 0.06 * Math.min(1, t * 2) + fwd * t;
    const body = (len, end) => [[0, -0.37, 0.17, W * 0.92, 0.2], [0, -0.5, zAt(0), W, 0.17], [0, -0.5 - len * 0.4, zAt(0.4 * len / L), W * 0.9, 0.13], [0, -0.5 - len * 0.75, zAt(0.75 * len / L), lerp(W, end, 0.55), 0.1], [(o.curlX || 0), -0.5 - len, zAt(len / L), end, 0.05]];
    const lo = { n: 10, side: [1, 0, 0], amp: 0.16, wave: o.wave ?? 1.6, rows: b.L(L > 0.5 ? 10 : 6, 5, 3), seed: o.seed || 1 };
    if (fork) {
      lock(b, body(L * 0.62, W * 0.6), lo);
      for (const m of [-1, 1]) lock(b, [[m * W * 0.4, -0.5 - L * 0.35, zAt(0.35), W * 0.5, 0.12], [m * (W * 0.4 + fork * 0.5), -0.5 - L * 0.7, zAt(0.7), W * 0.36, 0.09], [m * (W * 0.35 + fork), -0.5 - L, zAt(1), 0.03, 0.03]], { ...lo, n: 6, per: 2, rows: b.L(6, 3, 2), seed: m * 2 });
    } else lock(b, body(L, tw), lo);
  }
  if (o.stache !== false) moustache(b, o);
}
export function moustache(b, o = {}) {
  if (b.lod === 2) return;
  const L = o.mlen ?? clamp((o.len ?? 0.3) * 0.4, 0.06, 0.4), k = o.mk ?? 1, bl = Math.max(0.2, o.len ?? 0.3);
  const zf = (dy) => (o.len >= 0.12 ? 0.24 + 0.06 * Math.min(1, (dy / bl) * 2) + (o.fwd ?? 0.15) * (dy / bl) + 0.15 - 0.05 * (dy / bl) : 0.36);
  const y3 = -0.33 - L * 0.4, y4 = -0.34 - L;
  for (const m of [-1, 1]) {
    b.sweep([[m * -0.01, -0.205, 0.405, 0.02 * k, 0.025], [m * 0.055, -0.218, 0.408, 0.034 * k, 0.03], [m * 0.108, -0.262, 0.372, 0.034 * k, 0.03], [m * 0.125, y3, Math.max(0.35, y3 < -0.45 ? zf(-0.5 - y3 + 0.1) - 0.03 : 0.37), 0.028 * k, 0.026], [m * (0.12 + (o.flare || 0)), y4, y4 < -0.45 ? zf(-0.5 - y4) - 0.04 : 0.36, 0.008, 0.008]],
      { n: b.L(7, 3, 1), seg: b.L(6, 4, 3), side: [1, 0.6 * m, 0], ao: (t) => 0.82 + 0.18 * t });
  }
}
