// The hero boat: an old clinker-built skiff with a lantern on an iron crook.
// Local space: origin on the waterline amidships, bow toward -Z.
import { Geo, curve } from './geo.js';
import { K } from './propShader.js';
import { rng, PI, TAU, lerp, clamp, sat, smooth, add, sub, mul, mad, norm, cross, mix3, M, noise2, col } from './util.js';

const LANT = 4 / 8;
export const BOAT = { len: 4.6, beam: 1.56, floor: 0.12 };

// t: 0 stern .. 1 bow
const Z = (t) => lerp(2.1, -2.5, t);
const halfB = (t) => {
  const b = BOAT.beam / 2;
  if (t < 0.42) return b * lerp(0.62, 1, Math.sin((t / 0.42) * PI / 2) ** 0.8);
  const u = (t - 0.42) / 0.58; return b * Math.max(0, 1 - u ** 1.9) ** 0.85;
};
const sheer = (t) => 0.56 + 0.10 * (1 - t) ** 2.5 + 0.34 * smooth(0.45, 1, t) ** 1.6;
const keel = (t) => -0.16 + 0.10 * smooth(0.15, 0, t) + 0.75 * smooth(0.72, 1.0, t) ** 2.2;
/** Hull surface point. s: 0 keel .. 1 sheer; side ±1. */
function hull(t, s, side, inset = 0) {
  const B = halfB(t), top = sheer(t), bot = keel(t);
  const a = s * PI / 2;
  // round bilge, fuller amidships, finer at the bow
  const fine = smooth(0.55, 1, t);
  const ex = lerp(0.62, 1.0, fine), ey = lerp(1.0, 1.0, fine);
  let x = B * Math.sin(a) ** ex;
  let y = bot + (top - bot) * (1 - Math.cos(a) ** ey);
  y = lerp(y, bot + (top - bot) * s, fine * 0.6);
  // rake of the stem
  const rake = smooth(0.7, 1, t) * (1 - s) * 0.35 + smooth(0.1, 0, t) * (1 - s) * -0.12;
  if (inset) { x = Math.max(0, x - inset * Math.sin(a) - inset * 0.2); y += inset * Math.cos(a); }
  return [x * side, y, Z(t) + rake];
}
function hullN(t, s, side) {
  const e = 0.005;
  const dt = sub(hull(Math.min(1, t + e), s, side), hull(Math.max(0, t - e), s, side));
  const ds = sub(hull(t, Math.min(1, s + e), side), hull(t, Math.max(0, s - e), side));
  let n = norm(cross(dt, ds));
  if (n[0] * side + -n[1] * 0.5 < 0) n = mul(n, -1);
  return n;
}
/** half width of the inner hull at height y */
function widthAt(t, y, inset = 0.03) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (hull(t, m, 1, inset)[1] < y) lo = m; else hi = m; }
  return hull(t, lo, 1, inset)[0];
}
const tOfZ = (z) => (2.1 - z) / 4.6;

export function buildBoat() {
  const g = new Geo(40000), R = rng(404);
  const m = (k, c, r = 0.6, me = 0, o = {}) => { g.mat(k, c, r, me, o.e || 0); g.aux(o.ch || 0, o.paint || 0, o.tr || 0, o.seed ?? R()); g.ao(o.ao ?? 1); g.aux2(0, 0, 0, 0); g.uvOff = [R() * 10, R() * 10]; return g; };
  const OAK = '#8a6444', DARK = '#5e4330', PAINT = '#3d4a48', TRIM = '#6e3a2c';

  // ---- strakes
  const NS = 7;
  for (const side of [1, -1]) {
    for (let i = 0; i < NS; i++) {
      const s0 = i / NS, s1 = (i + 1) / NS;
      const top = i === NS - 1;
      m(K.hull, top ? TRIM : PAINT, 0.55, 0, { paint: i < 2 ? 0.5 : 0.9 });
      const off = R() * 5;
      // outer lapped plank: lower edge stands proud
      const P = (u, v) => { const t = u, s = lerp(Math.max(0, s0 - 0.012), s1, v); const p = hull(t, s, side), n = hullN(t, s, side); return mad(p, n, (1 - v) * 0.014 * (i ? 1 : 0)); };
      g.patch(48, 2, P, { flip: side < 0, uv: (u, v) => [u * 4.6 + off, v * 0.16 + off], nrm: (u, v) => hullN(u, lerp(s0, s1, v), side), attr: (g, u, v) => g.ao(lerp(1, 0.7, v)) });
      // fix winding generically below by double-sided rendering; lip
      if (i) g.patch(48, 1, (u, v) => { const s = Math.max(0, s0 - 0.012); const p = hull(u, s, side), n = hullN(u, s, side); return mad(p, n, v * 0.014); }, { uv: (u, v) => [u * 4.6, v * 0.02], nrm: () => [0, -1, 0] });
      // inner face
      m(K.oldwood, mul(col(OAK), R.range(0.85, 1.1)), 0.6);
      g.patch(48, 3, (u, v) => hull(u, lerp(s0, s1, v), side, 0.025 + (1 - v) * 0.006), { flip: side > 0, uv: (u, v) => [u * 4.6 + off * 2, v * 0.16 + off], nrm: (u, v) => mul(hullN(u, lerp(s0, s1, v), side), -1), attr: (g, u, v) => g.ao(lerp(0.55, 1, (i + v) / NS) * lerp(0.8, 1, v)) });
    }
    // gunwale
    m(K.oldwood, '#7a5638', 0.45);
    const rail = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * 0.995; rail.push(add(hull(t, 1, side, 0.012), [0, 0.012, 0])); }
    g.tube(rail, 0.036, 8, { flat: 0.6, side: [side, 0, 0], fixed: true, swapUV: true, caps: true });
    m(K.oldwood, DARK, 0.55);
    const rub = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * 0.99; rub.push(add(hull(t, 0.95, side), [side * 0.012, 0, 0])); }
    g.tube(rub, 0.016, 6, { swapUV: true });
    // inwale / riser
    const riser = []; for (let i = 0; i <= 30; i++) { const t = lerp(0.02, 0.9, i / 30); riser.push([side * (widthAt(t, 0.36) - 0.03), 0.36, Z(t)]); }
    g.tube(riser, 0.018, 6, { flat: 1.6, side: [side, 0, 0], fixed: true, swapUV: true });
  }
  // transom
  {
    const pts = []; for (let i = 0; i <= 10; i++) { const p = hull(0, i / 10, 1); pts.push(p); }
    m(K.hull, PAINT, 0.55, 0, { paint: 0.9 });
    const outline = [...pts.map((p) => [p[0], p[1]]), ...pts.slice(1).reverse().map((p) => [-p[0], p[1]])];
    g.in(M.mul(M.t(0, 0, Z(0)), M.rx(0)), () => g.slab(outline, -0.03, 0.0));
    m(K.oldwood, '#7a5638', 0.45); g.rbox(0, sheer(0) + 0.012, Z(0) - 0.015, halfB(0) * 2 + 0.05, 0.04, 0.07, 0.012);
  }
  // keel and stem, rising into a carved prow
  m(K.oldwood, DARK, 0.55);
  {
    const path = [];
    for (let i = 0; i <= 30; i++) { const t = lerp(0.02, 1, i / 30); path.push(add(hull(t, 0, 1), [0, -0.02, 0])); }
    const tip = hull(1, 1, 1);
    path.push([0, tip[1] - 0.12, tip[2] - 0.05], [0, tip[1] + 0.02, tip[2] - 0.1], [0, tip[1] + 0.12, tip[2] - 0.13], [0, tip[1] + 0.17, tip[2] - 0.09], [0, tip[1] + 0.14, tip[2] - 0.04]);
    g.tube(curve(path.filter((_, i) => i % 2 === 0 || i > 29), 60), (t) => 0.035 * (1 - 0.4 * smooth(0.93, 1, t)), 8, { flat: 1.3, side: [1, 0, 0], fixed: true, caps: true, swapUV: true });
  }

  // ---- ribs
  for (let i = 0; i < 13; i++) {
    const t = lerp(0.07, 0.86, i / 12);
    m(K.oldwood, mul(col('#6f5038'), R.range(0.85, 1.1)), 0.6, 0, { ao: 0.85 });
    const path = [];
    for (let k = 12; k >= 1; k--) path.push(hull(t, k / 12 * 0.98, -1, 0.04));
    for (let k = 1; k <= 12; k++) path.push(hull(t, k / 12 * 0.98, 1, 0.04));
    g.tube(path, 0.02, 6, { flat: 0.6, side: [0, 0, 1], fixed: true, swapUV: true });
  }

  // ---- floorboards above the waterline
  const FY = BOAT.floor;
  {
    // dark sole beneath so no gap shows water
    m(K.oldwood, '#3a2a1e', 0.8, 0, { ao: 0.5 });
    g.patch(4, 24, (u, v) => { const t = lerp(0.01, 0.86, v); const w = widthAt(t, FY - 0.02, 0.01) + 0.01; return [lerp(-w, w, u), FY - 0.02, Z(t)]; }, { su: 1, sv: 4 });
    const nb = 7, bw = 0.13;
    for (let i = 0; i < nb; i++) {
      const x = (i - (nb - 1) / 2) * (bw + 0.012);
      let t0 = -1, t1 = -1;
      for (let k = 0; k <= 100; k++) { const t = lerp(0.02, 0.9, k / 100); if (widthAt(t, FY) > Math.abs(x) + bw * 0.45) { if (t0 < 0) t0 = t; t1 = t; } }
      if (t0 < 0) continue;
      m(K.oldwood, mul(col('#8c6a4c'), R.range(0.8, 1.1)), 0.65, 0, { ao: 0.85 });
      g.rbox(x, FY - 0.01 + R() * 0.004, (Z(t0) + Z(t1)) / 2, bw, 0.022, Z(t0) - Z(t1), 0.006, 1, { grain: 2 });
    }
  }

  // ---- thwarts
  const thwart = (z, d, y = 0.40) => {
    const t = tOfZ(z), w0 = widthAt(tOfZ(z + d / 2), y), w1 = widthAt(tOfZ(z - d / 2), y);
    m(K.oldwood, mul(col('#94704e'), R.range(0.9, 1.05)), 0.5);
    const poly = [[-w0, d / 2], [w0, d / 2], [w1, -d / 2], [-w1, -d / 2]];
    g.in(M.mul(M.t(0, y, z), M.rx(PI / 2)), () => g.slab(poly, -0.018, 0.018));
    m(K.oldwood, DARK, 0.55);
    for (const s of [-1, 1]) { const w = widthAt(t, y); g.beam([s * (w - 0.16), y + 0.03, z], [s * (w - 0.02), y + 0.05, z], 0.05, 0.04, 0.008); g.beam([s * (w - 0.04), y + 0.02, z], [s * (w + 0.0), y + 0.15, z], 0.05, 0.04, 0.008); }
  };
  const SEATZ = 0.55;
  thwart(SEATZ, 0.34); thwart(1.4, 0.26); thwart(-1.0, 0.24, 0.42);
  // stern sheets
  m(K.oldwood, '#8a6848', 0.55);
  g.patch(6, 4, (u, v) => { const z = lerp(2.06, 1.7, v), w = widthAt(tOfZ(z), 0.42); return [lerp(-w, w, u), 0.42, z]; }, { uv: (u, v, p) => [p[0], p[2]] });

  // ---- breasthook: a little deck in the bow where the owl perches
  const bowT = 0.86, perchY = sheer(bowT) - 0.01;
  {
    m(K.oldwood, '#80603f', 0.5);
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = lerp(bowT, 0.995, i / 8); const p = hull(t, 1, 1, 0.02); pts.push([p[0], p[2]]); }
    const poly = [...pts, ...pts.slice(0, -1).reverse().map(([x, z]) => [-x, z])];
    const y0 = sheer(bowT) - 0.03, slope = Math.atan2(sheer(0.99) - sheer(bowT), Z(bowT) - Z(0.99)) * 0.8;
    g.in(M.mul(M.t(0, y0, Z(bowT)), M.rx(slope), M.t(0, 0, -Z(bowT)), M.rx(PI / 2)), () => g.slab(poly, -0.02, 0.02));
    var deckY = (z) => y0 + 0.02 + (Z(bowT) - z) * Math.tan(slope);
  }
  const perch = [0.0, deckY(-2.02), -2.02];
  // a worn brass-capped perch block
  m(K.oldwood, '#6a4a32', 0.5); g.cyl(perch[0], perch[1] - 0.03, perch[2], 0.07, 0.06, 16, 0.01);
  perch[1] += 0.03;

  // brass rowlocks; this boat needs no oars
  for (const s of [-1, 1]) {
    m(K.brass, '#b08a4a', 0.35, 1);
    const rp = hull(tOfZ(0.9), 1, s, 0.012);
    g.cyl(rp[0], rp[1] + 0.03, rp[2], 0.012, 0.04, 8);
    g.at([rp[0], rp[1] + 0.1, rp[2]], [0, PI / 2, 0], () => g.at([0, 0, 0], [PI / 2, 0, PI], () => g.torus(0, 0, 0, 0.035, 0.007, 12, 6, PI)));
  }
  // coiled painter
  m(K.rope, '#9a8462', 0.9);
  { const pts = []; for (let i = 0; i <= 160; i++) { const u = i / 160, a = u * TAU * 5, r = 0.16 - u * 0.09; pts.push([-0.12 + Math.cos(a) * r, FY + 0.015 + u * 0.03 + Math.sin(a * 0.5) * 0.005, -1.45 + Math.sin(a) * r]); } g.tube(pts, 0.014, 6, { swapUV: true }); }
  // a folded wool blanket on the middle thwart and a cushion for the passenger
  m(K.cloth, '#6b3b30', 0.95);
  g.at([-0.2, 0.465, -1.0], 0.12, () => { g.pillow(0, 0, 0, 0.42, 0.06, 0.3, { puff: 0.3 }); m(K.cloth, '#8a6a40', 0.95); g.pillow(0.01, 0.045, 0.01, 0.38, 0.04, 0.27, { puff: 0.3 }); });
  m(K.cloth, '#3f4a3c', 0.95); g.pillow(0, 0.44, SEATZ, 0.5, 0.06, 0.32, { puff: 0.35 });
  // satchel
  g.at([0.25, FY, 1.0], 0.5, () => { m(K.leather, '#5a3a24', 0.55); g.pillow(0, 0.11, 0, 0.36, 0.22, 0.2, { puff: 0.3, axis: 2 }); m(K.leather, '#4a2f1c', 0.5); g.rbox(0, 0.17, 0.1, 0.34, 0.14, 0.02, 0.008); m(K.brass, '#b08a4a', 0.35, 1); g.box(0, 0.12, 0.113, 0.04, 0.04, 0.01); });

  // ---- lantern crook on the port quarter of the foredeck, swung outboard so the view ahead stays clear
  const base = hull(0.80, 1, -1, 0.05); base[1] -= 0.06;
  const hook = [base[0] - 0.62, base[1] + 0.86, base[2] - 0.10];
  m(K.metal, '#2a2624', 0.5, 0.8);
  g.tube(curve([add(base, [0.02, -0.2, 0]), base, add(base, [-0.04, 0.4, -0.01]), add(base, [-0.14, 0.76, -0.03]), add(base, [-0.38, 0.95, -0.07]), add(hook, [0, 0.04, 0]), add(hook, [-0.03, -0.01, 0])], 36), (t) => lerp(0.018, 0.009, t), 8);
  g.tube(curve([add(base, [-0.07, 0.52, -0.015]), add(base, [-0.2, 0.66, -0.04]), add(base, [-0.28, 0.8, -0.05]), add(base, [-0.22, 0.84, -0.04]), add(base, [-0.2, 0.77, -0.04])], 16), 0.007, 6);
  m(K.brass, '#a8844a', 0.4, 1); g.cyl(base[0], base[1] + 0.02, base[2], 0.035, 0.06, 12, 0.008); g.cyl(base[0] - 0.005, base[1] + 0.14, base[2], 0.026, 0.03, 12, 0.006);

  // ---- lantern (separate, swings about the hook)
  const lg = new Geo(4000);
  const lm = (k, c, r, me, o = {}) => { lg.mat(k, c, r, me, o.e || 0); lg.aux(o.ch || 0, 0, o.tr || 0, 0.3); };
  lm(K.metal, '#2a2624', 0.5, 0.8);
  lg.at([0, -0.03, 0], [PI / 2, 0, 0], () => lg.torus(0, 0, 0, 0.03, 0.005, 16, 6));
  const cy = -0.24;
  lm(K.brass, '#9c7a44', 0.4, 1);
  lg.lathe([[0.0, 0.17], [0.012, 0.17], [0.015, 0.15], [0.03, 0.14], [0.035, 0.12], [0.085, 0.085], [0.09, 0.075], [0.07, 0.07]].reverse(), 6, { y: cy, crease: 20 });
  lg.lathe([[0, -0.13], [0.03, -0.125], [0.075, -0.1], [0.08, -0.085], [0.065, -0.08], [0, -0.08]], 6, { y: cy, crease: 20 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; lg.rod([Math.cos(a) * 0.068, cy - 0.085, -Math.sin(a) * 0.068], [Math.cos(a) * 0.074, cy + 0.075, -Math.sin(a) * 0.074], 0.005, 5); }
  lg.torus(0, cy, 0, 0.071, 0.004, 6, 4);
  // glowing panes (slightly inset) and candle
  lm(K.flat, '#d8c8a8', 0.6); lg.cyl(0, cy - 0.08, 0, 0.018, 0.06, 10);
  lm(K.flame, [1.0, 0.72, 0.38], 0.5, 0, { e: 1.0, ch: LANT });
  lg.ball(0, cy + 0.005, 0, 0.016, 10, 1.8);
  // thin glazing bars suggest glass without hiding the flame
  lm(K.brass, '#9c7a44', 0.4, 1);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, b = ((i + 1) / 6) * TAU; lg.rod([Math.cos(a) * 0.068, cy - 0.08, -Math.sin(a) * 0.068], [Math.cos(b) * 0.074, cy + 0.07, -Math.sin(b) * 0.074], 0.0025, 4); }

  return { g, lg, hook, lanternC: [0, cy, 0], perch, seat: [0, 0.46, SEATZ], eye: [0, 1.2, SEATZ + 0.05], bow: hull(1, 1, 1) };
}
