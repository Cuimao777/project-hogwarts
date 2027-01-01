// Standing robed figures. Canonical height 2.2, feet at y=0, facing +Z. Figure's right hand is at -x.
import { Piece } from './piece.js';
import { Garment, swagDrape, combine, bump, sleeve, pendant, pHand, pFist, wrapA } from './cloth.js';
import { head, hair, beard } from './heads.js';
import { horn, shieldPts } from './parts.js';
import { TAU, PI, clamp, sat, lerp, ss, add, mad, norm, mix, rotM } from './util.js';

const G = (x, w) => Math.exp(-(x * x) / (w * w));
const HS = 0.305;

/** Body profile for a figure whose neck base is at `top`. */
function bodyProf(o = {}) {
  const sw = o.sway ?? 0.03, w = o.w ?? 1, fl = o.flare ?? 1, d = o.d ?? 1, k = (o.top ?? 1.86) / 1.86, fem = o.fem ? 1 : 0;
  const P = fem ? [
    [0.0, 0, 0.0, 0.29, 0.215], [0.1, 0.05, 0.0, 0.268, 0.2], [0.6, 0.6, 0.005, 0.222, 0.165], [1.08, 1, 0.0, 0.208, 0.148],
    [1.34, 0.6, 0.008, 0.148, 0.118], [1.55, 0.1, 0.012, 0.172, 0.132], [1.69, -0.2, 0.0, 0.19, 0.122], [1.755, -0.2, -0.01, 0.172, 0.108],
    [1.81, -0.2, -0.018, 0.115, 0.088], [1.86, -0.2, -0.02, 0.062, 0.062],
  ] : [
    [0.0, 0, 0.0, 0.285, 0.212], [0.1, 0.05, 0.0, 0.265, 0.198], [0.6, 0.6, 0.005, 0.228, 0.168], [1.08, 1, 0.0, 0.205, 0.148],
    [1.32, 0.6, 0.008, 0.18, 0.136], [1.55, 0.1, 0.014, 0.205, 0.148], [1.69, -0.2, 0.0, 0.222, 0.134], [1.76, -0.2, -0.01, 0.205, 0.118],
    [1.815, -0.2, -0.018, 0.135, 0.098], [1.86, -0.2, -0.02, 0.075, 0.072],
  ];
  return P.map(([y, x, z, rx, rz]) => { const f = lerp(fl, 1, ss(0, 1.1, y)); return [y * k, x * sw, z, rx * w * f, rz * d * f]; });
}
const grow = (P, dx, dz = dx, oz = 0) => P.map(([y, x, z, rx, rz]) => { const e = typeof dx === 'function' ? dx(y) : dx, f = typeof dz === 'function' ? dz(y) : dz; return [y, x, z + oz, rx + e, rz + f]; });
const chest = (fem, k = 1) => (th, y) => {
  const a = Math.abs(wrapA(th));
  return fem ? 0.032 * G(a - 0.48, 0.32) * G(y - 1.56 * k, 0.07) : 0.014 * G(a - 0.55, 0.4) * G(y - 1.6 * k, 0.09);
};

function addHead(pc, c, o, extra, tris = 1250) {
  const rot = o.rot || [0.06, 0, 0], s = o.s || HS, A = rotM(...rot);
  const fc = mad(mad(c, A[2], 0.36 * s), A[1], -0.1 * s);
  pc.solid({ lods: [tris, Math.round(tris * 0.17), 48], focus: [[fc, 0.24 * s, 14]], aw: 2 }, (b) => {
    b.push(c, { rot, s }); head(b, { q: 0.7, maxA: 2.0, k: 1.15, ...o }); if (extra) extra(b); b.pop();
  });
}
/** Fold mask: full below the belt, pinched at it, faint gathers above. */
const robeFolds = (belt, top, o) => ({ n: 13, amp: 0.055, stagger: 0.08, g0: 0.75, rise: 0.12, ...o, top: top - 0.14,
  mask: (th, y) => { const up = o.up ?? 0.4; return y < belt ? lerp(0.6, 1.05, ss(belt, belt - 0.5, y)) * lerp(0.35, 1, ss(belt, belt - 0.06, y)) : lerp(0.2, up * 1.5, ss(belt, belt + 0.1, y)) * (1 - ss(top - 0.36, top - 0.16, y)); } });
function feet(b, o = {}) {
  if (b.lod === 2) return;
  for (const m of [-1, 1]) {
    const x = m * (o.sp ?? 0.1) + (o.x || 0), z = (o.z ?? 0.12) + (m === (o.lead || 1) ? 0.035 : 0);
    b.sweep([[x, 0.07, z - 0.08, 0.045, 0.06], [x + m * 0.01, 0.045, z + 0.04, 0.05, 0.045], [x + m * 0.03, 0.03, z + 0.12, 0.043, 0.03], [x + m * 0.04, 0.02, z + 0.165, 0.018, 0.016]], { n: b.L(3, 2, 1), seg: b.L(7, 5, 4), side: [1, 0, 0], ao: () => 0.7 });
  }
}
function band(b, g, y, h, out, o = {}) {
  if (b.lod === 2) return;
  const n = b.L(o.n || 32, 14, 8), a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, closed = o.a0 === undefined;
  const prof = b.lod ? [[-h, 0], [0, out], [h, 0]] : [[-h, -0.012], [-h * 0.65, out], [h * 0.65, out], [h, -0.012]];
  b.grid(n, prof.length - 1, (u, v, i, j) => {
    const th = lerp(a0, a1, u), yy = (typeof y === 'function' ? y(th) : y) + prof[j][0];
    const p = g.pt0(th, yy, prof[j][1] + (o.off || 0) + (g.o.extra ? Math.max(0, g.o.extra(th, yy, 0)[0] || 0) : 0));
    return [p[0], p[1], p[2], j === 0 || j === prof.length - 1 ? 0.65 : 1];
  }, { wrap: closed });
}
const hemWave = (base, amp, n, ph = 0) => (th) => Math.max(0.004, base + amp * (0.5 + 0.5 * Math.sin(th * n + ph)) * (0.6 + 0.4 * Math.sin(th * 3 + ph * 2)));

function arm(b, sh, el, wr, o = {}) {
  const r = o.r ?? 0.064, cuff = o.cuff ?? 0.068, m = Math.sign(sh[0]) || 1;
  const inner = [sh[0] - m * 0.09, sh[1] + 0.035, sh[2] - 0.005];
  const K = [[...inner, r * 0.75], [...sh, r * 1.05], [...mix(sh, el, 0.5), r * 0.93], [...el, r * 0.86], [...mix(el, wr, 0.5), lerp(r * 0.84, cuff, 0.45)], [...wr, cuff]];
  sleeve(b, K, { folds: o.folds ?? 4, famp: o.famp ?? 0.1, twist: o.twist ?? 7, seed: sh[0] * 10 + wr[1], n: o.n || b.L(9, 4, 2), seg: b.L(12, 6, 4), sag: o.hang ? 0.03 : 0 });
  if (o.hang) pendant(b, add(mix(el, wr, 0.05), [0, -0.01, 0]), add(mix(el, wr, 0.93), [0, -0.02, 0]), o.hang + 0.04, { w: cuff * 0.72, seed: wr[0] * 20 + m, n: 3 });
}
/** Mantle / cloak hanging from the shoulders, open in front. */
function cloak(prof, top, o = {}) {
  const dx = typeof o.dx === 'function' ? o.dx : () => o.dx ?? 0.04;
  const P = grow(prof, (y) => dx(y) + (o.flare ?? 0.03) * (1 - ss(0, 1.4, y)), (y) => (o.dz ?? 0.035), -0.01);
  const op = o.open ?? 0.8, op2 = o.open2 ?? op, neck = o.neck ?? 0.3;
  const f = (a) => (y) => lerp(a, neck, ss(o.from ?? 0.6, top - 0.08, y));
  P[7][3] -= 0.012; P[8][3] -= 0.01;
  return new Garment({ y0: o.y0 ?? 0.05, y1: top + 0.015, prof: [...P.slice(0, -1), [top + 0.015, P[P.length - 1][1], -0.03, 0.1, 0.1]], a0: f(op), a1: (y) => TAU - f(op2)(y),
    folds: { n: o.n || 12, amp: o.amp ?? 0.055, seed: o.seed || 8, top: top * 0.95, from: f(op)(lerp(o.y0 ?? 0.05, top, 0.4)), to: TAU - f(op2)(lerp(o.y0 ?? 0.05, top, 0.4)), stagger: 0.2, g0: 0.3 },
    hem: o.hem || ((th) => (o.y0 ?? 0.05) + 0.04 * (0.5 + 0.5 * Math.sin(th * 5 + 1))), extra: o.extra });
}
/** Short shoulder cape / cowl. */
function capelet(b, prof, top, drop, o = {}) {
  const y0 = top - drop - 0.2;
  const out = o.out ?? 0.08;
  const sh = prof[6], cx = sh[1], W = sh[3] + out, D = prof[5][4] + out * 0.55, ysh = sh[0];
  const P = [[y0 - 0.2, cx, 0, W * 1.02, D * 1.08], [top - drop, cx, 0, W, D * 1.03], [ysh - 0.08, cx, -0.005, W * 0.98, D], [ysh + 0.01, cx, -0.01, W * 0.92, D * 0.92], [ysh + 0.08, cx, -0.015, W * 0.76, D * 0.8], [top - 0.02, cx, -0.02, W * 0.5, D * 0.64], [top + 0.03, cx, -0.02, 0.085, 0.085]];
  const g = new Garment({ y0, y1: top + 0.03, prof: P, folds: { n: o.n || 14, amp: o.amp ?? 0.03, seed: o.seed || 4, top: top - 0.03, g0: 0.2, stagger: 0.3 },
    hem: (th) => top - drop - (o.front || 0) * G(wrapA(th), 0.8) - (o.back || 0) * G(wrapA(th - PI), 1) + 0.012 * Math.sin(th * 7), extra: o.extra });
  g.emit(b, { rows: b.L(o.rows || 7, 4, 2), per: b.L(3, 2, 1), lipBot: 0.05, capTop: true });
  return g;
}
/** Rolled collar / cowl folds around the neck. */
function cowl(b, y, r, o = {}) {
  const n = b.lod === 2 ? 1 : o.n || 3;
  for (let i = 0; i < n; i++) {
    const K = [], m = b.L(11, 7, 5), rr = r + i * (o.step ?? 0.035);
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * TAU + PI, fr = Math.max(0, Math.cos(a));
      K.push([Math.sin(a) * rr * 1.12, y - i * (o.gap ?? 0.04) - (o.sag ?? 0.06) * fr * fr * (1 + i * 0.3), Math.cos(a) * rr + 0.0 + (o.z || 0), (o.th ?? 0.032) * (1 + 0.15 * Math.sin(a * 3 + i))]);
    }
    b.sweep(K, { linear: true, seg: b.L(5, 4, 4), side: [0, 1, 0], cap1: false, flat: 1.1, ao: (t, a) => 0.75 + 0.25 * Math.abs(Math.sin(a)) });
  }
}

// ------------------------------------------------------------------ props
function staff(b, a, c, r = 0.022) {
  const K = []; for (let i = 0; i <= 8; i++) { const t = i / 8, p = mix(a, c, t); K.push([p[0] + 0.006 * Math.sin(t * 11), p[1], p[2] + 0.005 * Math.cos(t * 8), r * (0.9 + 0.2 * t + 0.1 * Math.sin(i * 2.3)) * (b.lod ? 1.35 : 1)]); }
  b.sweep(b.lod === 2 ? [K[0], K[8]] : K, { n: b.L(12, 4, 1), seg: b.L(7, 5, 3), twist: 4, sec: b.lod ? undefined : (an, t) => { const k = 1 + 0.13 * Math.sin(an * 3 + t * 20); return [Math.cos(an) * k, Math.sin(an) * k, 0.9 + (k - 1)]; } });
}
function book(b, c, rot, w = 0.25, h = 0.33, t = 0.085) {
  b.at(c, { rot }, () => {
    if (b.lod === 2) { b.box([0, 0, 0], [w / 2, h / 2, t / 2]); return; }
    b.box([0.004, 0, 0], [w / 2 - 0.012, h / 2 - 0.012, t / 2 - 0.01], { c: 0, ao: 0.72 });
    for (const s of [-1, 1]) b.box([0, 0, s * (t / 2 - 0.008)], [w / 2, h / 2, 0.009], { c: 0.005 });
    b.box([-w / 2 + 0.006, 0, 0], [0.014, h / 2, t / 2], { c: 0.008 });
    if (b.lod === 0) {
      for (const y of [-0.28, 0.28]) b.box([w / 2 - 0.025, y * h, 0], [0.032, 0.017, t / 2 + 0.007], { c: 0 });
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.box([sx * (w / 2 - 0.035), sy * (h / 2 - 0.035), t / 2], [0.02, 0.02, 0.008], { c: 0, rot: [0, 0, 0.785] });
      b.box([0, 0, t / 2], [0.05, 0.05, 0.011], { c: 0.006, rot: [0, 0, PI / 4] });
    }
  });
}
function openBook(b, c, rot, w = 0.19, h = 0.26) {
  b.at(c, { rot }, () => {
    for (const s of [-1, 1]) b.at([0, 0, 0], { rot: [0, 0, s * 0.2] }, () => {
      b.box([s * w / 2, 0, 0], [w / 2, 0.009, h / 2 + 0.012], { c: 0 });
      const H = (u) => 0.012 + 0.032 * Math.sin(Math.min(1, u * 1.4 + 0.08) * PI * 0.6), X = (u) => s * (0.004 + u * (w - 0.016)), n = b.L(5, 2, 1);
      b.grid(n, 1, (u, v) => [X(u), H(u), (v - 0.5) * h, u < 0.1 ? 0.55 : 1], { face: [0, 1, 0] });
      if (b.lod < 2) {
        for (const e of [-1, 1]) b.grid(n, 1, (u, v) => [X(u), v * H(u), (e * h) / 2, 0.8], { face: [0, 0, e] });
        b.grid(1, 1, (u, v) => [X(1), v * H(1), (u - 0.5) * h, 0.8], { face: [s, 0, 0] });
      }
    });
  });
}
function crown(b, r, o = {}) {
  const n = o.n || 6, seg = b.L(14, 8, 6), h = o.h || 0.16;
  b.lathe([[r * 0.97, 0, 0.7], [r * 1.05, 0.03], [r * 1.1, h], [r * 0.98, h, 0.6], [r * 0.9, h * 0.3, 0.5]], seg, { sz: 1.15 });
  if (b.lod === 2) { b.lathe([[r * 1.08, h], [r * 1.15, h * 2.2], [r * 0.9, h]], 6, { sz: 1.15 }); return; }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), big = i % 2 === 0 || !o.alt;
    const L = (o.L || 0.26) * (big ? 1 : 0.6);
    b.at([s * r * 1.06, h * 0.8, c * r * 1.06 * 1.15], { rot: [0, a, 0] }, () => {
      b.push([0, 0, 0], { rot: [0.18, 0, 0] });
      // fleuron: central leaf and two side lobes
      b.sweep([[0, 0, 0, 0.07, 0.025], [0, L * 0.45, 0, 0.045, 0.025], [0, L * 0.7, 0, 0.075, 0.022], [0, L, 0, 0.005, 0.01]], { linear: true, seg: b.L(4, 4, 3), side: [1, 0, 0] });
      if (big && b.lod === 0) for (const m of [-1, 1]) b.sweep([[0, L * 0.3, 0, 0.035, 0.02], [m * 0.09, L * 0.5, 0, 0.045, 0.02], [m * 0.12, L * 0.7, 0, 0.01, 0.01]], { linear: true, seg: 4, side: [0, 1, 0] });
      b.pop();
    });
  }
}
function sword(b, tip, top) {
  // blade from tip up to guard; `top` is the pommel
  const L = top[1] - tip[1], gl = L - 0.36, x = tip[0], z = tip[2];
  b.at([x, tip[1], z], () => {
    const w = 0.042, t = 0.014, gw = 0.15;
    b.sweep([[0, 0, 0, 0.004, 0.004], [0, gl * 0.12, 0, w * 0.7, t * 0.8], [0, gl, 0, w, t]], { linear: true, seg: b.lod ? 4 : 8, side: [1, 0, 0], cap1: false,
      sec: b.lod ? (a, tt, i) => [[1, 0], [0, 1], [-1, 0], [0, -1]][i] : (a, tt, i) => [[1, 0, 1], [0.3, 1, 1], [0, 0.55, 0.6], [-0.3, 1, 1], [-1, 0, 1], [-0.3, -1, 1], [0, -0.55, 0.6], [0.3, -1, 1]][i] });
    b.sweep([[-gw, gl - 0.035, 0, 0.016], [-0.11, gl - 0.005, 0, 0.02], [0, gl + 0.005, 0, 0.03], [0.11, gl - 0.005, 0, 0.02], [gw, gl - 0.035, 0, 0.016]], { n: b.L(6, 3, 1), seg: b.L(6, 4, 3), cap0: true, side: [0, 1, 0] });
    if (b.lod === 0) for (const m of [-1, 1]) b.ball([m * (gw + 0.005), gl - 0.04, 0], 0.024, 6);
    b.sweep([[0, gl, 0, 0.021], [0, L - 0.05, 0, 0.019]], { linear: true, seg: b.L(6, 4, 3), cap1: false });
    b.ball([0, L - 0.035, 0], [0.045, 0.045, 0.03], b.L(8, 6, 4));
  });
}
function chalice(b, c, s = 1) {
  b.at(c, { s }, () => {
    const P = b.lod === 0 ? [[0, 0.004, 0.6], [0.07, 0, 0.8], [0.072, 0.012], [0.03, 0.045, 0.85], [0.018, 0.08, 0.8], [0.034, 0.1], [0.018, 0.122, 0.8], [0.024, 0.15, 0.75], [0.058, 0.172], [0.078, 0.215], [0.084, 0.275], [0.074, 0.275, 0.6], [0.06, 0.23, 0.4], [0, 0.22, 0.35]]
      : b.lod === 1 ? [[0, 0], [0.072, 0], [0.022, 0.06, 0.8], [0.03, 0.1], [0.022, 0.15, 0.8], [0.072, 0.2], [0.084, 0.275], [0, 0.24, 0.4]] : [[0.07, 0], [0.025, 0.12], [0.085, 0.275], [0, 0.26]];
    b.lathe(P, b.L(12, 8, 5));
  });
}
/** Sceptre head: knop, collar and a fleur-de-lis. */
function sceptreHead(b, p, ax) {
  b.at(p, { rot: [Math.atan2(ax[2], ax[1]), 0, -Math.atan2(ax[0], ax[1])] }, () => {
    b.lathe(b.lod ? [[0.018, -0.02], [0.04, 0.02], [0.02, 0.06]] : [[0.018, -0.03, 0.8], [0.036, -0.005], [0.04, 0.02], [0.024, 0.045, 0.8], [0.034, 0.06], [0.02, 0.075, 0.8]], b.L(8, 5, 4));
    b.sweep([[0, 0.06, 0, 0.016, 0.014], [0, 0.11, 0, 0.03, 0.018], [0, 0.15, 0, 0.026, 0.016], [0, 0.2, 0, 0.004, 0.004]], { linear: true, seg: b.L(6, 4, 4), side: [1, 0, 0] });
    if (b.lod < 2) for (const m of [-1, 1]) b.sweep([[m * 0.01, 0.075, 0, 0.014, 0.012], [m * 0.045, 0.125, 0, 0.02, 0.013], [m * 0.07, 0.115, 0, 0.016, 0.011], [m * 0.072, 0.08, 0, 0.005, 0.005]], { n: b.L(5, 2, 1), seg: b.L(5, 4, 3), side: [0, 1, 0] });
  });
}
/** Heater shield with a cross charge. */
function shield(b, c, rot, w, h) {
  b.at(c, { rot }, () => {
    const v0 = b.nv, F = b.F, P = shieldPts(w, h, b.L(7, 4, 2));
    b.prism(P, -0.02, 0.02, { bevel: b.lod ? 0 : 0.012, inset: 0.93, dome: 0.015 });
    if (b.lod < 2) {
      b.box([0, 0.04, 0.03], [0.035, h * 0.4, 0.016], { c: 0 });
      for (const m of [-1, 1]) b.box([m * w * 0.22, h * 0.14, 0.03], [w * 0.2, 0.035, 0.016], { c: 0 });
      if (b.lod === 0) b.ball([0, h * 0.14, 0.045], [0.05, 0.05, 0.025], 8);
    }
    const [ax, , az] = F.A;
    for (let i = v0 * 3; i < b.P.length; i += 3) { const x = (b.P[i] - F.o[0]) * ax[0] + (b.P[i + 1] - F.o[1]) * ax[1] + (b.P[i + 2] - F.o[2]) * ax[2], k = -x * x * 1.3; b.P[i] += az[0] * k; b.P[i + 1] += az[1] * k; b.P[i + 2] += az[2] * k; }
  });
}

// ------------------------------------------------------------------ figures
function newPiece(seed) {
  let fit = null;
  return new Piece({ ground: 0, seed, grime: 0.45, wear: 0.6, budget: [5900, 1200, 300], post: (R) => {
    const P = R.P;
    if (!fit) {
      let x0 = 1e9, x1 = -1e9, y1 = 0, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
      const s = 2.2 / y1, W = 0.375 * 2.2, D = 0.295 * 2.2;
      const sx = Math.min(1, W / ((x1 - x0) * s)), sz = Math.min(1, D / ((z1 - z0) * s));
      // recentre only as much as needed to stay inside the envelope
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = ((x1 - x0) / 2) * s * sx, hz = ((z1 - z0) / 2) * s * sz;
      const ox = clamp(cx * s * sx, -(W / 2 - hx), W / 2 - hx), oz = clamp(cz * s * sz, -(D / 2 - hz), D / 2 - hz);
      fit = [s * sx, s, s * sz, ox - cx * s * sx, oz - cz * s * sz];
    }
    for (let i = 0; i < P.length; i += 3) { P[i] = P[i] * fit[0] + fit[3]; P[i + 1] = Math.max(0, P[i + 1] * fit[1]); P[i + 2] = P[i + 2] * fit[2] + fit[4]; }
  } });
}
const RV = [0, 0.05, 0.13, 0.23, 0.34, 0.45, 0.55, 0.63, 0.69, 0.74, 0.8, 0.86, 0.91, 0.95, 0.98, 1];
const emitRobe = (b, g, o = {}) => g.emit(b, { rows: b.L(13, 6, 3), vs: RV, per: b.L(4, 2, 1), capTop: true, ...o });
const emitCloak = (b, g, o = {}) => g.emit(b, { rows: b.L(10, 5, 3), per: b.L(4, 2, 1), edge: 0.04, lipBot: 0.04, lining: 0.75, ...o });
const under = (a, yMin = 0.16) => (th, y) => Math.abs(th) > a && y > yMin;

/**
 * Head covering (hood, veil, coif) in head units, as stacked rings.
 * prof: [[y, rx, rz, zc, open]] bottom->top; `open` is the half angle of the face opening.
 */
function covering(b, prof, o = {}) {
  const y0 = prof[0][0], y1 = prof[prof.length - 1][0], nf = o.n || 8, amp = o.amp ?? 0.05;
  const nu = b.L(o.nu || nf * 3, 10, 6), nv = b.L(o.nv || 12, 6, 3);
  const tab = (y) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < y) i++; const A = prof[i], B = prof[i + 1], t = sat((y - A[0]) / (B[0] - A[0])), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return A.map((v, k) => lerp(v, B[k], s)); };
  const P = (u, v, inset = 0) => {
    let y = lerp(y0, y1, v);
    const [, rx, rz, zc, op] = tab(y);
    const th = lerp(op, TAU - op, u);
    const g = b.lod === 2 ? 0.5 : Math.sqrt(0.5 + 0.5 * Math.cos(u * nf * TAU + v * 2.5 + (o.seed || 0)));
    const fk = (o.fk ? o.fk(y) : 1 - ss(y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.75, y)) * ss(0, 0.08, Math.min(u, 1 - u));
    const d = amp * (g - 0.4) * fk * 2 - inset;
    if (o.hem) y += o.hem(th, u) * (1 - ss(0, 0.35, v));
    const fwd = o.fwd ? o.fwd(y) * Math.max(0, Math.cos(th)) : 0;
    return [Math.sin(th) * Math.max(0, rx + d), y, zc + Math.cos(th) * Math.max(0, rz + d) + fwd, 1 - 0.4 * (1 - g) * fk];
  };
  const V = o.vs && b.lod === 0 ? (j) => (o.vs[j] - y0) / (y1 - y0) : (j) => j / nv;
  b.grid(nu, nv, (u, v, i, j) => P(u, V(j)), {});
  const th = o.th ?? 0.06, vmax = o.lining ?? 0.8;
  if (b.lod < 2) {
    // coarse inner lining, plus rolled edges
    const r = Math.round(nv * vmax);
    b.grid(b.L(10, 6, 4), Math.max(2, Math.round(r * 0.6)), (u, v) => { const p = P(u, v * vmax, th); return [p[0], p[1], p[2], lerp(0.75, 0.4, sat(Math.min(u, 1 - u) * 4))]; }, { flip: true });
    for (const side of [0, 1]) {
      const E = (j) => (o.vs && b.lod === 0 ? V(j) : (j / r) * vmax), shut = (j) => tab(lerp(y0, y1, E(j)))[4] < 0.01;
      b.grid(1, r, (u, v, i, j) => { const p = P(side, E(j), u * th); return [p[0], p[1], p[2] + 0.01, 0.9]; }, { flip: !side, skip: (i, j) => shut(j) && shut(j + 1) });
    }
  }
  b.grid(nu, 1, (u, v) => { const p = P(u, 0, v * th * 1.5); return [p[0], p[1] + v * 0.03, p[2], 0.6]; }, { flip: true });
  return P;
}

/** 0 — bearded wizard with staff and pointed hat. */
function wizard() {
  const pc = newPiece(11), top = 1.74, k = top / 1.86, belt = 1.29 * k;
  const prof = bodyProf({ sway: -0.03, flare: 1.05, top, w: 1.05 });
  const robe = new Garment({ y0: 0, y1: top, prof, folds: robeFolds(belt, top, { n: 13, amp: 0.06, seed: 5, lean: (th, t) => 0.7 * Math.pow(1 - Math.min(1, t), 2) * G(wrapA(th + 0.1), 0.8) }),
    hem: hemWave(0.015, 0.04, 6, 1), extra: combine(chest(0, k), bump(-0.5, 0.6 * k, 0.4, 0.25, 0.03)) });
  const mant = cloak(prof, top, { open: 0.8, open2: 1.1, seed: 8, y0: 0.07, n: 11, hem: (th) => 0.07 + 0.05 * (0.5 + 0.5 * Math.sin(th * 4)) });
  const hc = [0.006, top + 0.15, 0.025], hr = [0.08, -0.15, 0];
  addHead(pc, hc, { old: 1, stern: 0.7, nose: 1.15, hook: 1, gaunt: 0.5, ears: false, rot: hr, yMax: 0.3, maxA: 1.4 }, (b) => {
    hair(b, { style: 'long', len: 0.7, spread: 0.52, back: 0.15, fringe: 0.3, n: 12 });
    beard(b, { len: 1.5, w: 1.1, fwd: 0.36, fork: 0.07, mlen: 0.42 });
  }, 1300);
  pc.mesh((b) => {
    emitRobe(b, robe, { hide: under(1.5) }); emitCloak(b, mant); feet(b, { z: 0.13, lead: -1 });
    band(b, robe, belt, 0.02, 0.02, { off: 0.012, a0: -1.5, a1: 1.5, n: 14 });
    if (b.lod === 0) for (const s of [0, 1]) { const a = -0.3 - s * 0.12, e = 0.4 - s * 0.12, q = (d, r, o2 = 0.04) => [...robe.pt0(a - d * 0.1, belt - d, o2), r]; b.sweep([q(0, 0.014, 0.035), q(e * 0.5, 0.013), q(e, 0.014), q(e + 0.03, 0.024), q(e + 0.08, 0.026)], { linear: true, seg: 5 }); }
    cowl(b, top - 0.01, 0.12, { n: 2, sag: 0.03, th: 0.034, z: -0.01 });
    b.at(hc, { rot: [-0.14, -0.15, 0.06], s: HS }, () => {
      const seg = b.L(16, 8, 6), R0 = 0.64;
      const brim = (a, v, dy) => { const r = lerp(0.34, R0, v); return [Math.sin(a) * r, 0.27 - 0.07 * v * v + (0.06 * Math.sin(a * 2 + 1) + 0.05 * Math.cos(a)) * v + dy, Math.cos(a) * r * 1.08 - 0.04]; };
      b.grid(seg, b.L(3, 1, 1), (u, v) => [...brim(u * TAU, v, 0.02 * (1 - v)), 1], { wrap: true, flip: true });
      b.grid(seg, 2, (u, v, i, j) => [...brim(u * TAU, j === 2 ? 0 : 1, j === 0 ? 0 : j === 1 ? -0.05 : -0.08), j === 2 ? 0.5 : 0.8], { wrap: true, flip: true });
      b.sweep([[0, 0.24, -0.04, 0.39, 0.45], [0, 0.52, -0.05, 0.32, 0.35], [0.02, 0.82, -0.1, 0.21, 0.22], [0.08, 1.04, -0.2, 0.12, 0.12], [0.2, 1.1, -0.38, 0.03, 0.03]],
        { n: b.L(8, 4, 3), seg: b.L(12, 7, 5), side: [1, 0, 0], sec: b.lod ? undefined : (a, t) => { const g = Math.sin(a * 4 + t * 8) * 0.07 + Math.sin(t * 26 + a) * 0.035 * (1 - t); return [Math.cos(a) * (1 + g), Math.sin(a) * (1 + g), 0.85 + g * 2]; } });
    });
    const sy = 1.71 * k, sx = 0.205, grip = [-0.3, 1.33, 0.16];
    arm(b, [-sx, sy, -0.01], [-0.28, 1.25, -0.02], [-0.295, 1.31, 0.11], { cuff: 0.075, hang: 0.3 });
    pFist(b, grip, [0, 1, 0], [-0.295, 1.31, 0.08], 0.19, 0.023);
    const tp = [-0.3, 1.97, 0.15];
    staff(b, [-0.3, 0, 0.18], tp);
    b.ball(add(tp, [0, 0.1, 0]), 0.06, b.L(10, 6, 4));
    b.at(tp, () => b.lathe([[0.022, -0.1], [0.042, -0.06], [0.03, -0.02], [0.05, 0.04], [0.02, 0.06]], b.L(8, 5, 4)));
    if (b.lod < 2) for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + 0.4, c = Math.cos(a), s = Math.sin(a); horn(b, [add(tp, [c * 0.03, 0.03, s * 0.03]), add(tp, [c * 0.075, 0.1, s * 0.075]), add(tp, [c * 0.052, 0.17, s * 0.052]), add(tp, [c * 0.012, 0.215, s * 0.012])], 0.017, { n: b.L(5, 3, 1), seg: b.L(4, 3, 3) }); }
    arm(b, [sx, sy, -0.01], [0.275, 1.26, 0.03], [0.15, 1.2, 0.17], { cuff: 0.075, hang: 0.28 });
    pHand(b, [0.16, 1.2, 0.175], [-1, -0.1, 0.3], [0.1, -0.2, -1], 0.19, { curl: 0.55, thumb: -1 });
  });
  return pc;
}

/** 1 — witch with a great book, circlet and swagged mantle. */
function witch() {
  const pc = newPiece(12), top = 1.83, k = top / 1.86, belt = 1.36 * k;
  const prof = bodyProf({ fem: 1, sway: 0.05, flare: 1.08, top });
  const swTop = (u) => lerp(1.1, 1.3, u) - 0.16 * Math.sin(PI * u), swBot = (u) => lerp(0.4, 1.0, Math.pow(u, 1.2)) - 0.1 * Math.sin(PI * u);
  const inSwag = (th, y) => { const u = (th + 1.45) / 2.95; return u > 0.05 && u < 0.95 ? ss(swBot(u) - 0.02, swBot(u) + 0.08, y) * ss(swTop(u) + 0.02, swTop(u) - 0.06, y) : 0; };
  const fl = robeFolds(belt, top, { n: 14, amp: 0.055, seed: 21, lean: 0.15, up: 0.3 }), m0 = fl.mask; fl.mask = (th, y) => m0(th, y) * (1 - inSwag(wrapA(th), y));
  const robe = new Garment({ y0: 0, y1: top, prof, folds: fl, hem: hemWave(0.005, 0.03, 7, 2), extra: combine(chest(1, k), bump(-0.45, 0.62, 0.4, 0.22, 0.03)) });
  const mant = cloak(prof, top, { open: 1.3, open2: 1.3, seed: 4, y0: 0.04, neck: 0.8, from: 1.1, dx: 0.045, n: 10 });
  const hc = [-0.01, top + 0.165, 0.02];
  addHead(pc, hc, { fem: 1, smile: 0.3, ears: false, rot: [0.1, 0.22, -0.06], brow: 1.3 }, (b) => {
    hair(b, { fem: 1, style: 'long', len: 1.5, spread: 0.55, back: 0.22, locks: true, lockLen: 0.7, lockFwd: 0.3, wave: 1.4, vol: 1.1, n: 12 });
    b.at([0, 0.25, -0.04], { rot: [-0.12, 0, 0] }, () => {
      b.lathe([[0.385, 0, 0.8], [0.41, 0.03], [0.405, 0.08], [0.37, 0.1, 0.8]], 16, { sz: 1.2 });
      b.sweep([[0, 0.03, 0.48, 0.09, 0.035], [0, 0.16, 0.5, 0.07, 0.035], [0, 0.3, 0.48, 0.008, 0.012]], { n: 4, seg: 6, side: [1, 0, 0] });
      for (const m of [-1, 1]) b.sweep([[m * 0.05, 0.08, 0.48, 0.04, 0.025], [m * 0.16, 0.15, 0.45, 0.04, 0.025], [m * 0.24, 0.2, 0.39, 0.008, 0.012]], { n: 3, seg: 4, side: [0, 1, 0] });
    });
  }, 1350);
  pc.mesh((b) => {
    emitRobe(b, robe, { hide: (th, y) => (Math.abs(th) > 1.75 && y > 0.16) || inSwag(th, y) > 0.99 }); emitCloak(b, mant); feet(b, { z: 0.13, lead: -1 });
    band(b, robe, belt, 0.018, 0.016, { off: 0.012, a0: -1.7, a1: 1.7, n: 16 });
    swagDrape(b, robe, { a0: -1.45, a1: 1.5, n: 5, per: 4, amp: 0.05, off: 0.012, seed: 3, top: swTop, bot: swBot, lift: (u, v) => 0.02 * v + 0.01, skew: 1 });
    const sy = 1.71 * k, sx = 0.172;
    // cascade from beneath the left arm
    pendant(b, [0.25, 1.3, 0.02], [0.2, 1.26, 0.15], 0.62, { w: 0.05, n: 3, back: 0.7, seed: 2 });
    arm(b, [sx, sy, -0.01], [0.255, 1.36, 0.0], [0.17, 1.27, 0.17], { r: 0.056, cuff: 0.062 });
    book(b, [0.1, 1.39, 0.2], [-0.12, 0.35, 0.22], 0.25, 0.33, 0.085);
    pHand(b, [0.18, 1.265, 0.18], [-0.8, -0.05, 0.6], [0, 1, -0.3], 0.175, { curl: 0.6, thumb: 1 });
    arm(b, [-sx, sy, -0.01], [-0.25, 1.37, 0.02], [-0.1, 1.43, 0.2], { r: 0.056, cuff: 0.066, hang: 0.22 });
    pHand(b, [-0.11, 1.43, 0.205], [1, 0.35, 0.35], [0.2, 0, -1], 0.175, { curl: 0.3, thumb: 1 });
  });
  return pc;
}

/** 2 — knight in mail and surcoat, one hand on a grounded sword, a shield on his arm. */
function knight() {
  const pc = newPiece(13), top = 1.86, belt = 1.24;
  const prof = bodyProf({ sway: -0.03, flare: 1.0, top, w: 1.08 });
  const sur = new Garment({ y0: 0.24, y1: top, prof, folds: robeFolds(belt, top, { n: 12, amp: 0.05, seed: 31, up: 0.3, lean: 0.12 }),
    hem: (th) => 0.3 + 0.025 * Math.sin(th * 6) + 0.28 * Math.max(0, 1 - Math.abs(wrapA(th + 0.15)) / 0.3), extra: combine(chest(0, 1), bump(-0.5, 0.65, 0.4, 0.22, 0.025)) });
  const mant = cloak(prof, top, { open: 1.5, open2: 1.4, seed: 17, y0: 0.1, neck: 1.3, from: 1.2, dx: (y) => lerp(0.055, 0.02, ss(1.3, 1.7, y)), n: 9 });
  const hc = [0.006, top + 0.165, 0.015], hr = [0.06, -0.2, 0];
  addHead(pc, hc, { stern: 0.8, jaw: 1.08, ears: false, rot: hr, yMax: 0.3, maxA: 1.3, neck: false }, (b) => {
    beard(b, { len: 0.1, jaw: 1.08, mlen: 0.07 });
  }, 750);
  pc.mesh((b) => {
    // mail coif under a rounded nasal helm
    b.at(hc, { rot: hr, s: HS }, () => {
      covering(b, [[-1.02, 0.8, 0.6, -0.06, 0], [-0.88, 0.68, 0.58, -0.06, 0], [-0.74, 0.46, 0.5, -0.04, 0], [-0.64, 0.36, 0.46, -0.02, 0], [-0.58, 0.34, 0.45, -0.02, 0], [-0.5, 0.34, 0.445, -0.025, 0.5], [-0.4, 0.345, 0.44, -0.03, 0.68], [-0.1, 0.375, 0.47, -0.05, 0.76], [0.14, 0.38, 0.48, -0.06, 0.72], [0.3, 0.36, 0.45, -0.06, 0.5]],
        { n: 10, amp: 0.012, nu: 20, nv: 11, vs: [-1.02, -0.94, -0.88, -0.8, -0.72, -0.64, -0.58, -0.5, -0.4, -0.15, 0.12, 0.3], fk: (y) => (y < -0.6 ? 1.2 : 0.5), th: 0.07, lining: 1, hem: (th) => -0.12 * G(wrapA(th), 0.9) });
      b.at([0, 0.2, -0.06], { rot: [-0.12, 0, 0] }, () => {
        const seg = b.L(14, 8, 6);
        b.lathe(b.lod ? [[0.41, 0, 0.7], [0.42, 0.12], [0.3, 0.4], [0, 0.62]] : [[0.36, 0.0, 0.6], [0.425, -0.01, 0.8], [0.43, 0.09], [0.4, 0.11, 0.8], [0.375, 0.25], [0.29, 0.4], [0.15, 0.53], [0, 0.64]], seg, { sz: 1.24 });
      });
    });
    emitRobe(b, sur, { vs: [0, 0.06, 0.15, 0.26, 0.37, 0.47, 0.55, 0.6, 0.64, 0.7, 0.78, 0.86, 0.92, 0.96, 1], lipBot: 0.06, hide: under(1.95, 0.45) });
    // mail skirt beneath the surcoat
    if (b.lod < 2) new Garment({ y0: 0.36, y1: 0.7, prof: grow(prof, -0.035) }).emit(b, { rows: 1, cols: b.L(12, 8, 6), ao: () => 0.6, capBot: true });
    emitCloak(b, mant);
    for (const m of [-1, 1]) {
      const x = m * 0.11, z = m < 0 ? 0.05 : -0.02;
      b.sweep([[x, 0.6, z - 0.02, 0.085], [x, 0.5, z + 0.01, 0.074], [x * 1.02, 0.35, z - 0.015, 0.072, 0.08], [x * 1.05, 0.12, z - 0.03, 0.052], [x * 1.05, 0.06, z - 0.02, 0.054]], { n: b.L(5, 3, 1), seg: b.L(9, 6, 4), cap1: false, ao: (t) => lerp(0.5, 0.95, t) });
      b.sweep([[x * 1.05, 0.06, z - 0.08, 0.04, 0.05], [x * 1.05, 0.06, z, 0.058, 0.06], [x * 1.15, 0.035, z + 0.12, 0.052, 0.035], [x * 1.25, 0.02, z + 0.2, 0.015, 0.015]], { n: b.L(4, 2, 1), seg: b.L(8, 5, 4), side: [1, 0, 0], cap0: true });
    }
    band(b, sur, belt, 0.025, 0.022, { off: 0.014, n: 22 });
    band(b, sur, (th) => 1.14 + 0.04 * Math.sin(th), 0.026, 0.02, { off: 0.018, n: 22 });
    if (b.lod === 0) { const p = sur.pt0(0, belt, 0.04); b.box(p, [0.035, 0.035, 0.012], { c: 0 }); }
    const sy = 1.71, sx = 0.225, gx = -0.15, gz = 0.25;
    sword(b, [gx, 0.0, gz], [gx, 1.36, gz]);
    arm(b, [-sx, sy, -0.01], [-0.3, 1.38, 0.04], [-0.235, 1.22, gz - 0.04], { r: 0.066, cuff: 0.052, famp: 0.06, folds: 4, twist: 16 });
    pFist(b, [gx, 1.2, gz], [0, 1, 0], [-0.245, 1.22, gz - 0.05], 0.19, 0.02);
    // shield borne on the left forearm
    arm(b, [sx, sy, -0.01], [0.29, 1.4, 0.03], [0.17, 1.3, 0.2], { r: 0.066, cuff: 0.052, famp: 0.06, folds: 4, twist: 16 });
    shield(b, [0.2, 1.17, 0.225], [-0.08, 0.5, -0.08], 0.44, 0.7);
  });
  return pc;
}

/** 3 — crowned sovereign with orb and sceptre. */
function sovereign() {
  const pc = newPiece(14), top = 1.8, k = top / 1.86, belt = 1.3 * k;
  const prof = bodyProf({ sway: 0.03, flare: 1.05, top, w: 1.06 });
  const robe = new Garment({ y0: 0, y1: top, prof, folds: robeFolds(belt, top, { n: 12, amp: 0.06, seed: 41 }), hem: hemWave(0.02, 0.035, 5, 0.5), extra: combine(chest(0, k), bump(0.5, 0.6, 0.4, 0.25, 0.03)) });
  const mant = cloak(prof, top, { open: 0.75, open2: 1.2, seed: 12, y0: 0.02, neck: 0.9, dx: (y) => lerp(0.05, 0.01, ss(1.35, 1.6, y)), flare: 0.04, amp: 0.065, n: 11, hem: (th) => 0.02 + 0.04 * (0.5 + 0.5 * Math.sin(th * 5)) });
  const hc = [-0.006, top + 0.16, 0.02], hr = [0.04, 0.12, 0];
  addHead(pc, hc, { stern: 0.4, old: 0.4, ears: false, rot: hr, jaw: 1.05, yMax: 0.4 }, (b) => {
    hair(b, { style: 'bob', len: 0.36, vol: 1.15, wave: 1.3, n: 12 });
    beard(b, { len: 0.42, w: 1.05, fwd: 0.12, fork: 0.05, jaw: 1.05 });
  }, 1200);
  pc.mesh((b) => {
    emitRobe(b, robe, { hide: under(1.6) }); emitCloak(b, mant); feet(b, { z: 0.13 });
    b.at(hc, { rot: hr, s: HS }, () => b.at([0, 0.27, -0.05], { rot: [-0.08, 0, 0] }, () => crown(b, 0.385, { n: 6, L: 0.3, h: 0.17, alt: true })));
    band(b, robe, belt, 0.028, 0.022, { off: 0.014, a0: -1.6, a1: 1.6, n: 16 });
    capelet(b, prof, top, 0.24, { out: 0.08, amp: 0.016, n: 12, front: 0.06, back: 0.06, seed: 9, rows: 6 });
    if (b.lod < 2) b.ball([0, top - 0.2, 0.19], [0.04, 0.04, 0.025], b.L(8, 5, 4));
    const sy = 1.69 * k, sx = 0.2;
    arm(b, [sx, sy, -0.01], [0.285, 1.3, 0.02], [0.2, 1.27, 0.19], { cuff: 0.078, hang: 0.3 });
    pHand(b, [0.2, 1.275, 0.18], [-0.5, 0.1, 1], [0, 1, 0], 0.19, { curl: 0.45, thumb: -1 });
    const oc = [0.155, 1.375, 0.25];
    b.ball(oc, 0.075, b.L(10, 7, 5));
    if (b.lod < 2) {
      b.at(oc, () => { b.lathe([[0.074, -0.014], [0.082, 0], [0.074, 0.014]], b.L(10, 8, 5)); b.at([0, 0, 0], { rot: [0, 0, PI / 2] }, () => b.lathe([[0.074, -0.012], [0.081, 0], [0.074, 0.012]], b.L(10, 8, 5))); });
      b.box(add(oc, [0, 0.115, 0]), [0.011, 0.05, 0.011], { c: 0 }); b.box(add(oc, [0, 0.125, 0]), [0.035, 0.011, 0.011], { c: 0 });
    }
    const gp = [-0.2, 1.36, 0.2];
    arm(b, [-sx, sy, -0.01], [-0.285, 1.3, 0.03], [-0.235, 1.35, 0.15], { cuff: 0.078, hang: 0.3 });
    const ax = norm([-0.12, 1, 0.05]);
    pFist(b, gp, ax, [-0.24, 1.35, 0.14], 0.19, 0.016);
    const s0 = mad(gp, ax, -0.3), s1 = mad(gp, ax, 0.42);
    b.sweep([[...s0, 0.02], [...mix(s0, s1, 0.1), 0.016], [...s1, 0.017]], { linear: true, seg: b.L(6, 4, 3), cap0: true });
    if (b.lod < 2) b.ball(s0, 0.028, b.L(6, 4, 4));
    sceptreHead(b, s1, ax);
  });
  return pc;
}

/** 4 — hooded scholar reading. */
function scholar() {
  const pc = newPiece(15), top = 1.82, k = top / 1.86, belt = 1.29 * k;
  const prof = bodyProf({ sway: -0.02, flare: 1.1, top, w: 1.08, d: 1.05 });
  const sf = robeFolds(belt, top, { n: 14, amp: 0.065, seed: 51, up: 0.5 }), sm0 = sf.mask; sf.mask = (th, y) => sm0(th, y) * (y > 0.28 ? lerp(0.3, 1, ss(0.3, 0.6, Math.min(Math.abs(wrapA(th)), Math.abs(wrapA(th - PI))))) : 1);
  const robe = new Garment({ y0: 0, y1: top, prof, folds: sf, hem: hemWave(0.01, 0.04, 7, 3),
    extra: combine(chest(0, k), (th, y) => 0.02 * G(y - belt - 0.08, 0.06)) });
  const hc = [0.004, top + 0.15, 0.035], hr = [0.26, -0.1, 0];
  addHead(pc, hc, { old: 0.8, gaunt: 0.8, nose: 1.1, ears: false, rot: hr, yMax: 0.34, maxA: 1.4, lid: 0.6 }, (b) => beard(b, { len: 0.3, fwd: 0.05, w: 0.95 }), 850);
  pc.mesh((b) => {
    emitRobe(b, robe); feet(b, { z: 0.14 });
    for (const c of [0, PI]) {
      const sc = new Garment({ y0: 0.25, y1: top - 0.15, prof: grow(prof, 0.03, (y) => 0.03 + 0.015 * (1 - ss(0.3, 1.2, y))), a0: c - 0.42, a1: c + 0.42, folds: { n: 3, amp: 0.03, seed: 7 + Math.round(c), top: 1.5, from: c - 0.42, to: c + 0.42, g0: 0.4 }, hem: (th, u) => 0.3 + 0.02 * Math.sin(u * 9) });
      sc.emit(b, { rows: b.L(7, 4, 2), per: b.L(4, 2, 1), edge: 0.08, lipBot: 0.08 });
    }
    band(b, robe, belt, 0.018, 0.022, { off: 0.014, n: 24 });
    if (b.lod < 2) { const K = [[...robe.pt0(0.62, belt, 0.035), 0.015]]; for (let i = 1; i <= 6; i++) K.push([...robe.pt0(0.62 + 0.02 * Math.sin(i), belt - i * 0.13, 0.035), i % 2 ? 0.014 : 0.024]); b.sweep(K, { linear: true, seg: b.L(5, 3, 3) }); }
    capelet(b, prof, top, 0.27, { out: 0.075, front: 0.06, back: 0.16, seed: 5, amp: 0.035, n: 12, rows: 6 });
    cowl(b, top - 0.005, 0.12, { n: 2, sag: 0.05, th: 0.036 });
    b.at([hc[0], hc[1], hc[2] - 0.005], { rot: [0.2, -0.1, 0], s: HS }, () => {
      covering(b, [[-0.95, 0.62, 0.55, -0.2, 0.5], [-0.7, 0.52, 0.52, -0.14, 0.55], [-0.45, 0.5, 0.56, -0.08, 0.72], [-0.1, 0.52, 0.62, -0.06, 0.78], [0.2, 0.5, 0.62, -0.07, 0.72], [0.36, 0.44, 0.58, -0.1, 0.45], [0.46, 0.37, 0.52, -0.14, 0], [0.58, 0.24, 0.4, -0.24, 0], [0.64, 0.1, 0.22, -0.38, 0], [0.65, 0, 0, -0.5, 0]],
        { n: 7, amp: 0.035, nu: 21, nv: 12, lining: 1, fwd: (y) => 0.22 * ss(-0.6, 0.3, y), th: 0.08, fk: (y) => 1 - ss(-0.3, 0.4, y) * 0.7 });
    });
    const sy = 1.71 * k, sx = 0.215;
    for (const m of [-1, 1]) {
      arm(b, [m * sx, sy, -0.01], [m * 0.28, 1.33, 0.05], [m * 0.17, 1.36, 0.2], { r: 0.068, cuff: 0.082, hang: 0.3 });
      pHand(b, [m * 0.175, 1.365, 0.19], [-m * 0.5, 0.25, 1], [-m * 0.3, 1, -0.3], 0.18, { curl: 0.5, thumb: m });
    }
    openBook(b, [0, 1.415, 0.26], [-0.55, 0, 0], 0.17, 0.23);
  });
  return pc;
}

/** 5 — veiled figure bearing a chalice. */
function bearer() {
  const pc = newPiece(16), top = 1.82, k = top / 1.86, belt = 1.42 * k;
  const prof = bodyProf({ fem: 1, sway: -0.05, flare: 1.12, top, w: 1.06 });
  const swTop = (u) => lerp(1.34, 1.12, u) - 0.14 * Math.sin(PI * u), swBot = (u) => lerp(1.05, 0.42, Math.pow(u, 1.1)) - 0.12 * Math.sin(PI * u);
  const inSwag = (th, y) => { const u = (th + 1.5) / 3; return u > 0.05 && u < 0.95 ? ss(swBot(u) - 0.02, swBot(u) + 0.08, y) * ss(swTop(u) + 0.02, swTop(u) - 0.06, y) : 0; };
  const fl = robeFolds(belt, top, { n: 14, amp: 0.056, seed: 61, lean: -0.15, up: 0.3 }), m0 = fl.mask; fl.mask = (th, y) => m0(th, y) * (1 - inSwag(wrapA(th), y));
  const robe = new Garment({ y0: 0, y1: top, prof, folds: fl, hem: hemWave(0.005, 0.035, 6, 4), extra: combine(chest(1, k), bump(0.45, 0.62, 0.4, 0.22, 0.03)) });
  const mant = cloak(prof, top, { open: 1.35, open2: 1.35, seed: 23, y0: 0.03, neck: 0.75, from: 1.1, dx: 0.05, n: 10 });
  const hc = [0.01, top + 0.16, 0.02], hr = [0.12, -0.2, 0.07];
  addHead(pc, hc, { fem: 1, smile: 0.6, cheek: 1.2, fat: 0.25, ears: false, rot: hr, yMax: 0.34, maxA: 1.5, brow: 1.3 }, (b) => {
    hair(b, { fem: 1, style: 'short', fringe: 0.26, vol: 0.9, wave: 1.5, n: 12 });
  }, 950);
  pc.mesh((b) => {
    emitRobe(b, robe, { hide: (th, y) => (Math.abs(th) > 1.8 && y > 0.16) || inSwag(th, y) > 0.99 }); emitCloak(b, mant); feet(b, { z: 0.14 });
    band(b, robe, belt, 0.016, 0.016, { off: 0.014, a0: -1.7, a1: 1.7, n: 16 });
    b.at(hc, { rot: [0.08, -0.2, 0.05], s: HS }, () => {
      covering(b, [[-1.6, 0.66, 0.5, -0.36, 1.3], [-1.1, 0.7, 0.54, -0.24, 1.15], [-0.8, 0.6, 0.54, -0.16, 1.05], [-0.45, 0.47, 0.52, -0.1, 0.95], [0.0, 0.43, 0.54, -0.07, 0.9], [0.2, 0.42, 0.53, -0.07, 0.7], [0.32, 0.4, 0.5, -0.07, 0.3], [0.38, 0.37, 0.46, -0.07, 0], [0.52, 0.24, 0.3, -0.07, 0], [0.59, 0, 0, -0.07, 0]],
        { n: 8, amp: 0.045, nu: 24, nv: 11, th: 0.06, lining: 1, hem: (th) => 0.55 * G(wrapA(th), 1.6) + 0.05 * Math.sin(th * 8), seed: 1 });
    });
    pendant(b, [-0.25, 1.38, 0.0], [-0.19, 1.36, 0.14], 0.55, { w: 0.05, n: 3, back: 0.6, seed: 5 });
    swagDrape(b, robe, { a0: -1.5, a1: 1.5, n: 5, per: 4, amp: 0.05, off: 0.012, seed: 8, top: swTop, bot: swBot, lift: (u, v) => 0.02 * v + 0.01, skew: -1 });
    // chalice borne on the left palm, steadied at the bowl by the right hand
    const sy = 1.71 * k, sx = 0.182, cc = [0.02, 1.34, 0.25];
    arm(b, [sx, sy, -0.01], [0.26, 1.35, 0.03], [0.14, 1.315, 0.2], { r: 0.058, cuff: 0.07, hang: 0.26 });
    arm(b, [-sx, sy, -0.01], [-0.26, 1.4, 0.03], [-0.12, 1.5, 0.2], { r: 0.058, cuff: 0.066 });
    chalice(b, cc, 1.1);
    pHand(b, [0.14, 1.318, 0.205], [-1, 0.0, 0.4], [0, 1, 0], 0.165, { curl: 0.35, thumb: -1 });
    pHand(b, [-0.12, 1.505, 0.205], [0.75, 0.45, 0.5], [0.6, -0.2, -0.8], 0.16, { curl: 0.4, thumb: 1 });
  });
  return pc;
}

export const STATUES = [wizard, witch, knight, sovereign, scholar, bearer];
