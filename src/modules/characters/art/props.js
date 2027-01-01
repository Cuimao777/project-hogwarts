// Hand props. Local frame: origin at the grip, +Z forward, +Y up.
import { sstep, gauss, mix, sat, clamp, curve, norm, sub, cross, add, mad, mul, lerp3, PI, TAU, makeRng, spline, noise3 } from './util.js';
import { B, S, K } from './rig.js';

const FX = { wood: 20, woodD: 21, woodL: 22, straw: 23, strawD: 24, parch: 25, paper: 26, wax: 27, iron: 28, brass: 29, glow: 30, pewter: 31, leather: 32, leatherK: 33, gilt: 37, feather: 38, featherB: 39, wine: 40, juice: 41, black: 42, cream: 43 };
const COVERS = [34, 35, 36, 32, 20];

// quad sheet helper in local XY-like mapping
function sheet(P, nu, nv, fn, o = {}) { P.patch(nu, nv, fn, { autoUV: false, ...o }); }

export const PROPS = {
  wand(P, bone, v) {
    P.bind(bone).mat([FX.woodD, FX.wood, FX.woodL, FX.leatherK][v & 3], K.wood);
    const L = 0.30, R = makeRng(v + 3), ph = R() * 6;
    const bend = (t) => [Math.sin(t * 5 + ph) * 0.002 * (v & 1), Math.cos(t * 4 + ph) * 0.002, mix(-0.07, L, t)];
    P.tube(bend, (t) => { const h = t < 0.3; let r = h ? 0.0085 : mix(0.0068, 0.0032, (t - 0.3) / 0.7); if (P.lod === 0) r += 0.0022 * gauss(t, 0.3, 0.02) + 0.002 * gauss(t, 0.03, 0.03) + (v === 2 && !h ? 0.0012 * Math.sin(t * 60) : 0) + (v === 1 && h ? 0.001 * Math.sin(t * 120) : 0); return r * 1.15; },
      { seg: P.r(7, 5, 3, 3), rings: P.r(22, 6, 2, 1), cap0: P.lod < 2, cap1: P.lod < 1, tanV: true });
  },
  book(P, bone, v) { // closed: X thickness, Y height, Z depth (spine at -Z)
    P.bind(bone);
    const cov = COVERS[v % 4], hx = 0.022 + (v & 1) * 0.006, hy = 0.125, hz = 0.09, b = P.lod ? 0 : 0.004;
    P.mat(FX.cream, K.paper); P.box([0, 0, 0.002], [hx - 0.005, hy - 0.006, hz - 0.006], { attr: (f, l, o) => { o.ao = 0.85; } });
    P.mat(cov, K.leather);
    if (P.lod >= 2) { P.box([0, 0, 0], [hx, hy, hz]); return; }
    for (const s of [1, -1]) P.box([s * (hx - 0.003), 0, 0], [0.003, hy, hz], { bevel: b * 0.5 });
    P.box([0, 0, -hz + 0.004], [hx, hy, 0.006], { bevel: b });
    if (P.lod === 0) {
      P.mat(FX.gilt, K.metal);
      for (const y of [-0.08, -0.03, 0.03, 0.08]) P.box([0, y, -hz + 0.003], [hx + 0.001, 0.004, 0.0075]);
      for (const s of [1, -1]) for (const [w, h, y, z] of [[0.003, 0.09, 0, 0.06], [0.003, 0.09, 0, -0.055], [0.06, 0.003, 0.09, 0.002], [0.06, 0.003, -0.09, 0.002]]) P.box([s * (hx + 0.0005), y, z], [0.0008, h, w]);
    }
  },
  bookOpen(P, bone, v, flat) { bookOpen(P, bone, v, 0.32); },
  bookDesk(P, bone, v) { bookOpen(P, bone, v, 0.04); },
  paper(P, bone) {
    P.bind(bone).mat(FX.parch, K.page);
    sheet(P, P.r(4, 2, 1, 1), P.r(4, 2, 1, 1), (s, t, o) => { o.p = [(0.5 - s) * 0.21, 0.002 + 0.012 * sstep(0.8, 1, t) ** 2 + 0.002 * Math.sin(s * 7), (t - 0.5) * 0.28]; o.u = s; o.v = 1 - t; }, { flip: false });
  },
  letter(P, bone, v) {
    // sheet in XZ plane facing +Y; top toward +Z. Reader looks along -Y, so reader's right is -X.
    P.bind(bone).mat(FX.parch, K.page, FX.parch);
    const w = 0.085, h = 0.11;
    sheet(P, P.r(4, 2, 1, 1), P.r(6, 3, 1, 1), (s, t, o) => { const z = (t - 0.5) * 2; o.p = [(0.5 - s) * 2 * w, 0.02 * z * z * z * z + 0.006 * Math.abs(Math.sin(t * PI * 3)) * 0.5, z * h]; o.u = s; o.v = 1 - t; }, { flip: false });
    if (P.lod < 2) { P.mat(FX.wax, K.leather); P.blob([0.03, -0.004, -0.06], [0.014, 0.005, 0.014], { seg: 8, rings: 4 }); }
  },
  lantern(P, bone) {
    P.bind(bone);
    const seg = P.r(6, 6, 5, 4), y0 = -0.30;
    P.mat(FX.iron, K.metal);
    if (P.lod < 3) P.tube((s) => { const a = s * TAU; return [Math.sin(a) * 0.035, -0.035 + Math.cos(a) * 0.04, 0]; }, 0.005, { seg: P.r(5, 3, 3), rings: P.r(12, 8, 5) });
    P.lathe(P.lod < 2 ? [[0, 0], [0.07, 0], [0.075, 0.012], [0.062, 0.03], [0, 0.03]] : [[0.07, 0], [0.065, 0.03]], { c: [0, y0, 0], seg });
    P.lathe(P.lod < 2 ? [[0.0, 0.2], [0.085, 0.195], [0.08, 0.21], [0.03, 0.25], [0.022, 0.275], [0, 0.285]] : [[0.085, 0.195], [0.0, 0.28]], { c: [0, y0, 0], seg });
    if (P.lod < 2) {
      for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU, x = Math.sin(a) * 0.062, z = Math.cos(a) * 0.062; P.tube((s) => [x, y0 + 0.03 + s * 0.17, z], 0.005, { seg: P.r(4, 3), rings: 1 }); }
      if (P.lod === 0) P.lathe([[0.066, 0.105], [0.066, 0.115]], { c: [0, y0, 0], seg });
    }
    P.mat(FX.glow, K.glow);
    P.lathe([[0.056, 0.03], [0.058, 0.11], [0.056, 0.198]], { c: [0, y0, 0], seg, attr: (a, t, o) => { o.shade = 1; } });
  },
  broom(P, bone, v) { broom(P, bone, v); },
  goblet(P, bone, v) {
    P.bind(bone).mat(29, K.metal);
    const seg = P.r(14, 8, 6, 4);
    const prof = P.lod < 2 ? [[0, -0.075], [0.036, -0.075], [0.036, -0.068], [0.012, -0.055], [0.008, -0.02], [0.013, -0.005], [0.008, 0.01], [0.012, 0.03], [0.034, 0.05], [0.043, 0.085], [0.045, 0.125], [0.041, 0.125], [0.038, 0.10]]
      : [[0.03, -0.075], [0.01, -0.04], [0.012, 0.03], [0.044, 0.07], [0.045, 0.125]];
    P.lathe(prof, { seg });
    if (P.lod < 3) { P.mat(v & 2 ? FX.wine : FX.juice, K.satin); P.lathe([[0.039, 0.105], [0, 0.105]], { seg }); }
  },
  quill(P, bone, v) { // nib toward +Z, feather toward -Z
    P.bind(bone);
    const c = (t) => [0, 0.02 * t * t, mix(0.06, -0.24, t)];
    if (P.lod < 2) { P.mat(FX.cream, K.leather); P.tube(c, (t) => mix(0.0025, 0.001, t) * (t < 0.03 ? 0.5 : 1.2), { seg: 4, rings: P.r(6, 3) }); }
    P.mat([FX.feather, FX.featherB, FX.feather, 42][v & 3], K.feather);
    sheet(P, 2, P.r(10, 5, 2, 1), (s, t, o) => {
      const q = mix(0.3, 1, t), p = c(q), w = 0.026 * Math.sin(Math.min(1, t * 0.92 + 0.08) * PI) ** 0.7 * (s < 0.5 ? 0.7 : 1) * (1 + (P.lod ? 0 : 0.1 * Math.sin(t * 40)));
      const x = (s - 0.5) * 2; o.p = [p[0] + x * w * 1.2, p[1] + Math.abs(x) * w * 0.35, p[2] - Math.abs(x) * 0.012]; o.u = t * 0.3; o.v = Math.abs(x) * 0.05;
    });
  },
  fork(P, bone) {
    P.bind(bone).mat(FX.pewter, K.metal);
    P.tube((s) => [0, 0.004 * Math.sin(s * PI), mix(-0.06, 0.07, s)], 0.004, { seg: P.r(5, 3, 3, 3), rings: P.r(4, 2, 1, 1), sx: 0.5, sy: 1.5 });
    P.blob([0, 0.004, 0.095], [0.017, 0.006, 0.026], { seg: P.r(8, 6, 4, 3), rings: P.r(5, 3, 2, 2) });
    if (P.lod < 2) { P.mat(22, K.leather); P.blob([0, 0.014, 0.097], [0.012, 0.009, 0.014], { seg: 6, rings: 4 }); }
  },
  morsel(P, bone, v) { // a bread roll or a piece of roast held in the fingers
    P.bind(bone).mat(v & 1 ? 22 : 20, K.leather);
    P.blob([0, 0, 0.01], [0.034, 0.026, 0.042], { seg: P.r(8, 6, 4, 3), rings: P.r(6, 4, 3, 2), shape: (d) => 1 + 0.08 * Math.sin(d[0] * 6 + d[2] * 5), attr: (d, o) => { o.shade = 1.1 + d[1] * 0.3; o.cav = 0.6; } });
  },
  ladle(P, bone) {
    P.bind(bone).mat(FX.woodL, K.wood);
    P.tube((s) => [0, 0, mix(-0.08, 0.36, s)], (s) => 0.009 - 0.002 * s, { seg: P.r(6, 4, 3, 3), rings: 2 });
    P.blob([0, 0, 0.39], [0.035, 0.014, 0.045], { seg: P.r(8, 6, 4, 3), rings: P.r(5, 3, 2, 2) });
  },
};

function bookOpen(P, bone, v, ang) {
  // spine along Z, pages face +Y, top of the page at +Z. Reader's right is -X.
  const cov = COVERS[(v + 1) % 4], W = 0.15, H = 0.115, th = 0.018;
  P.bind(bone);
  for (const s of [1, -1]) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const at = (x, y, z) => [s * (x * ca - y * sa), x * sa + y * ca, z];
    const ax = [[s * ca, sa, 0], [-s * sa, ca, 0], [0, 0, s]];
    P.mat(cov, K.leather);
    P.box(at(W / 2 + 0.004, 0.003, 0), [W / 2 + 0.006, 0.003, H + 0.007], { ax, bevel: P.lod ? 0 : 0.0015 });
    // page block with a curved top
    const lift = (u) => th * (0.55 + 0.45 * Math.sin(Math.min(1, u * 2.2) * PI * 0.5)) + 0.008 * Math.sin(Math.min(1, u * 1.6) * PI) * (1 - u * 0.5);
    P.mat(FX.paper, K.page);
    const n = P.r(8, 4, 1, 1);
    // reader's right = -X. u across page from reader's left to right.
    sheet(P, n, 1, (a, t, o) => { const x = 0.004 + a * (W - 0.006); o.p = at(x, 0.006 + lift(a), (t - 0.5) * 2 * H); o.u = s < 0 ? a : 1 - a; o.v = 1 - t; o.ao = mix(0.6, 1, sstep(0, 0.25, a)); }, { flip: s > 0 });
    if (P.lod < 3) {
      P.mat(FX.cream, K.paper);
      for (const z of [H, -H]) sheet(P, n, 1, (a, t, o) => { const x = 0.004 + a * (W - 0.006); o.p = at(x, 0.006 + lift(a) * t, z); o.u = a; o.v = t; o.ao = 0.8; });
      sheet(P, 1, 1, (a, t, o) => { o.p = at(W - 0.002, 0.006 + lift(1) * t, (a - 0.5) * 2 * H); o.u = a; o.v = t; o.ao = 0.85; });
    }
  }
  if (bone === B.propA && P.lod < 2) { // turning leaf, hinged on propC, lying toward -X
    P.bind(B.propC).mat(FX.paper, K.page);
    sheet(P, P.r(8, 4), 1, (a, t, o) => { const x = a * (W - 0.01); o.p = [-x, 0.012 + 0.02 * Math.sin(a * PI) , (t - 0.5) * 2 * (H - 0.004)]; o.u = a; o.v = 1 - t; });
    P.bind(bone);
  }
}

function broom(P, bone, v) {
  // seat at origin, nose toward +Z, bristles behind.
  P.bind(bone);
  const R = makeRng(100 + v), lod = P.lod;
  const wood = [FX.wood, FX.woodD, FX.woodL, FX.wood][v & 3];
  const sleek = v === 1 || v === 3;
  const zN = 0.95, zT = -0.42;
  const rise = (z) => 0.07 * sstep(0.35, 0.95, z) ** 1.5 + (sleek ? 0 : 0.012 * Math.sin(z * 5 + v)) - 0.012 * gauss(z, 0.0, 0.15);
  const hp = (t) => { const z = mix(zT, zN, t); return [sleek ? 0 : 0.008 * Math.sin(z * 4 + v * 2), rise(z), z]; };
  P.mat(wood, K.wood);
  P.tube(hp, (t) => { const z = mix(zT, zN, t); let r = mix(0.024, 0.016, t); r += 0.006 * gauss(z, -0.05, 0.12) + 0.004 * gauss(z, zN - 0.03, 0.02); if (!sleek && lod === 0) r *= 1 + 0.08 * Math.sin(z * 23 + v); return r; },
    { seg: P.r(10, 6, 4, 3), rings: P.r(24, 10, 5, 3), cap1: lod < 3, capLen: 1.2, tanV: false });
  // grip wrap and nose cap
  if (lod < 2) {
    P.mat(FX.leather, K.leather);
    const t0 = (0.36 - zT) / (zN - zT), t1 = (0.62 - zT) / (zN - zT);
    P.tube((s) => hp(mix(t0, t1, s)), (s, a) => 0.0225 + (lod ? 0 : 0.0012 * Math.sin(s * 80 + a)), { seg: P.r(10, 6), rings: P.r(16, 2) });
    P.mat(sleek ? FX.brass : FX.iron, K.metal);
    P.tube((s) => hp(mix(0.965, 1.0, s)), (s) => 0.0215 - 0.004 * s, { seg: P.r(10, 6), rings: 2, cap1: true, capLen: 1 });
    // foot rests
    if (sleek || v === 0) for (const s of [1, -1]) {
      const b = hp(0.06);
      P.tube((q) => spline([b, [s * 0.07, b[1] - 0.03, b[2] + 0.02], [s * 0.12, b[1] - 0.16, b[2] + 0.06], [s * 0.19, b[1] - 0.19, b[2] + 0.07]], q), 0.008, { seg: P.r(5, 3), rings: P.r(8, 4), cap1: true });
    }
  }
  // bristle bundle
  const L = sleek ? 0.72 : 0.62, z0 = zT + 0.10;
  const prof = sleek ? curve([[0, 0.03], [0.12, 0.062], [0.3, 0.085], [0.55, 0.088], [0.8, 0.07], [1, 0.035]]) : curve([[0, 0.032], [0.1, 0.06], [0.25, 0.085], [0.5, 0.115], [0.8, 0.14], [1, 0.15]]);
  const droop = (t) => (sleek ? 0.03 * t * t : -0.02 * t * t);
  const axis = (t) => [0, rise(zT) + droop(t), z0 - t * L];
  P.mat(sleek ? FX.strawD : FX.straw, K.straw);
  const n = P.r(12, 6, 4, 2), seg = P.r(18, 10, 6, 4);
  P.patch(seg, n, (s, t, o) => {
    const a = s * TAU, c = axis(t * 0.97);
    const ridge = lod < 2 ? 1 + 0.07 * Math.sin(a * 9 + v) * sstep(0.1, 0.5, t) + 0.04 * Math.sin(a * 5 + t * 6) : 1;
    const r = prof(t) * (lod < 2 ? 0.86 : 1) * ridge * (t >= 1 && lod >= 2 ? 0.8 : 1);
    o.p = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + (lod < 2 ? 0.04 * Math.sin(a * 7) * t : 0)];
    o.u = s * 0.6; o.v = t * L; o.cav = 0.4 + 0.3 * Math.sin(a * 9 + v); o.ao = mix(0.7, 1, t) * (lod < 2 ? 0.8 : 1); o.t = [0, 0, -1];
  }, { wrap: true, flip: true, autoUV: false });
  if (lod < 3) P.patch(seg, 1, (s, t, o) => { const a = s * TAU, c = axis(0.97), r = prof(0.97) * 0.85 * (1 - t); o.p = [Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + 0.03 * t + (sleek ? -0.06 * t : 0)]; o.cav = 0.2; o.ao = 0.5; o.shade = 0.6; }, { wrap: true, flip: true });
  // individual twigs
  const N = [70, 22, 0, 0][lod];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU * 3.0 + R() * 0.5, layer = 0.9 + R() * 0.16, st = R.range(0.02, 0.3), en = R.range(0.86, 1.08), tw = R.sym() * 0.25, splay = sleek ? R.range(-0.1, 0.12) : R.range(0, 0.3);
    const w = (lod ? 0.016 : 0.008) * R.range(0.7, 1.3), sh = R.range(0.7, 1.2), ph = R() * 6;
    P.mat(R() < 0.3 ? (sleek ? FX.wood : FX.strawD) : sleek ? FX.strawD : FX.straw, K.straw);
    const m = lod ? 3 : 5;
    P.patch(lod ? 1 : 2, m, (s, q, o) => {
      const t = mix(st, en, q), c = axis(Math.min(t, 1)), aa = a + tw * q;
      let r = prof(Math.min(t, 1)) * layer * (1 + splay * q * q) * mix(0.8, 1, sstep(0, 0.2, q)) + 0.004 * Math.sin(q * 9 + ph);
      if (sleek && t > 1) r *= 0.8;
      const ww = w * (1 - 0.75 * q * q) * (s - 0.5) * 2, out = (lod ? 0 : (1 - Math.abs(s - 0.5) * 2) * w * 0.8);
      const ca = Math.cos(aa), sa = Math.sin(aa);
      o.p = [ca * (r + out) - sa * ww, c[1] + sa * (r + out) + ca * ww, z0 - t * L];
      o.n = [ca, sa, 0.1]; o.u = s * 0.02 + ph; o.v = t; o.shade = sh; o.cav = 0.3 + 0.5 * q; o.ao = mix(0.65, 1, q);
    }, { autoUV: false, flip: true });
  }
  // bindings
  const binds = sleek ? [[0.06, 0.05, FX.brass, K.metal], [0.2, 0.018, FX.iron, K.metal], [0.42, 0.014, FX.iron, K.metal]] : [[0.07, 0.035, FX.leather, K.leather], [0.2, 0.022, FX.leather, K.leather], [0.27, 0.012, 25, K.cloth]];
  if (lod < 3) for (const [t, w, slot, kind] of binds) {
    if (lod === 2 && t > 0.25) continue;
    P.mat(slot, kind);
    const rows = lod === 0 ? 6 : 1;
    P.patch(seg, rows, (s, q, o) => {
      const tt = t + ((q - 0.5) * w * 1.6) / L * 1.2, a = s * TAU, c = axis(tt);
      const r = prof(tt) * (lod < 2 ? 1.0 : 1.02) + 0.006 + (lod === 0 ? 0.003 * Math.sin(q * PI * 6) * (kind === K.metal ? 0.3 : 1) + 0.002 : 0) - (q === 0 || q === 1 ? 0.006 : 0) * (lod ? 0 : 1);
      o.p = [Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]; o.u = s * 0.4; o.v = q * 0.05;
    }, { wrap: true, flip: true, autoUV: false });
  }
}
