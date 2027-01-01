// Astronomical instruments shared by the classroom and the summit deck.
import { TAU, clamp, lerp, curve, v3, rng } from '../../lib.js';
import { PI, HP, tpl, put, zAxis, xAxis, hoop, ringY, annulus, annulusY, discZ, stroke, strokeY, starZ, finial, gear, roman } from './common.js';

// ---------------------------------------------------------------- constellations (unit coords, roughly true shapes)
export const CONST = [
  { n: 'ursa', s: [[0, 0.55], [0.22, 0.62], [0.4, 0.6], [0.55, 0.5], [0.6, 0.3], [0.95, 0.28], [1, 0.52]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
  { n: 'orion', s: [[0.25, 1], [0.75, 0.92], [0.4, 0.52], [0.5, 0.5], [0.6, 0.48], [0.3, 0.05], [0.78, 0], [0.5, 1.12]], l: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 7], [1, 7]] },
  { n: 'cass', s: [[0, 0.6], [0.25, 0.3], [0.5, 0.5], [0.72, 0.25], [1, 0.62]], l: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { n: 'cyg', s: [[0.5, 1], [0.5, 0.65], [0.5, 0.35], [0.5, 0], [0.1, 0.5], [0.28, 0.62], [0.72, 0.68], [0.92, 0.6]], l: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 1], [1, 6], [6, 7]] },
  { n: 'leo', s: [[0.9, 0.2], [0.85, 0.45], [0.78, 0.62], [0.85, 0.8], [1, 0.78], [1.02, 0.65], [0.35, 0.5], [0.05, 0.25], [0.38, 0.25]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 6], [6, 7], [7, 8], [8, 0], [6, 8]] },
  { n: 'scorp', s: [[0.9, 1], [0.95, 0.85], [0.92, 0.7], [0.75, 0.78], [0.62, 0.68], [0.55, 0.45], [0.5, 0.2], [0.35, 0.05], [0.15, 0.08], [0.08, 0.25], [0.18, 0.35]], l: [[0, 3], [1, 3], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10]] },
  { n: 'lyra', s: [[0.3, 1], [0.4, 0.75], [0.7, 0.7], [0.75, 0.2], [0.45, 0.25]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]] },
  { n: 'peg', s: [[0.3, 0.3], [0.8, 0.3], [0.8, 0.8], [0.3, 0.8], [0.05, 0.95], [-0.2, 1.0], [1.05, 0.15], [1.1, 0.95]], l: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [1, 6], [2, 7]] },
  { n: 'draco', s: [[0, 0.1], [0.3, 0.05], [0.6, 0.15], [0.8, 0.4], [0.75, 0.65], [0.55, 0.7], [0.5, 0.55], [0.65, 0.45], [0.95, 0.6], [1.05, 0.8], [0.95, 0.9]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 8]] },
];

/** Draw a constellation in XY. */
export function constellation(g, c, cx, cy, size, rot, z, o = {}) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const P = c.s.map(([x, y]) => { x = (x - 0.5) * size; y = (y - 0.5) * size; return [cx + x * cs - y * sn, cy + x * sn + y * cs]; });
  const lw = o.lw || size * 0.012, sr = o.sr || size * 0.04;
  g.m(o.line || 'clock_gilt').c(o.lc || [0.7, 0.7, 0.7]);
  for (const [a, b] of c.l) stroke(g, P[a][0], P[a][1], P[b][0], P[b][1], lw, z);
  g.m(o.star || 'clock_gilt').c(o.sc || [1, 1, 1]);
  P.forEach((p, i) => starZ(g, p[0], p[1], sr * (0.7 + ((i * 7) % 5) * 0.15), z + 0.001, o.n || 4, 0.4, i));
  g.c(1);
  return P;
}

/** Circular star chart in XY centred at origin, facing +Z. style: 'night' | 'paper' | 'chalk' */
export function starChart(g, r, seed = 1, style = 'night', z = 0) {
  const R = rng('chart' + seed);
  const S = { night: ['clock_navy', 'clock_gilt', 'clock_gilt', [0.55, 0.55, 0.55], [1, 1, 1]], paper: ['parchment', 'clock_ink', 'clock_ink', [1, 1, 1], [1, 1, 1]], chalk: ['slate', 'clock_chalk', 'clock_chalk', [0.6, 0.6, 0.6], [1, 1, 1]] }[style];
  const seg = r > 0.6 ? 48 : 28, lw = Math.max(0.002, r * 0.008);
  g.in(0, 0, z, 0, () => {
    g.m(S[0]); if (style === 'paper') g.c(0.85, 0.8, 0.72); discZ(g, 0, 0, 0, r, seg); g.c(1);
    g.m(S[1]).c(S[3]);
    annulus(g, r * 0.97, r, 0.002, seg); annulus(g, r * 0.86, r * 0.86 + lw * 1.5, 0.002, seg);
    annulus(g, r * 0.58, r * 0.58 + lw, 0.002, seg); annulus(g, r * 0.3, r * 0.3 + lw, 0.002, 24);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); stroke(g, c * r * 0.08, s * r * 0.08, c * r * 0.97, s * r * 0.97, lw * 0.8, 0.002); }
    if (r > 0.3) for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, c = Math.cos(a), s = Math.sin(a), l = i % 6 ? 0.03 : 0.11; stroke(g, c * r * 0.86, s * r * 0.86, c * r * (0.86 + l), s * r * (0.86 + l), lw, 0.002); }
    // ecliptic
    g.in(r * 0.12, r * 0.05, 0, 0, () => annulus(g, r * 0.62, r * 0.62 + lw * 2, 0.0025, seg));
    if (r > 0.5) for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; g.in(Math.cos(a) * r * 0.925, Math.sin(a) * r * 0.925, 0, [0, 0, a - HP], () => glyph(g, i + seed, r * 0.05, lw * 1.3, 0.003)); }
    const n = r > 0.6 ? 6 : r > 0.25 ? 3 : 1;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R(), d = n === 1 ? 0 : r * (0.42 + R() * 0.15); constellation(g, CONST[(seed + i * 2) % CONST.length], Math.cos(a) * d, Math.sin(a) * d, r * (n === 1 ? 1.1 : n === 3 ? 0.6 : 0.42), R() * TAU, 0.004, { line: S[1], star: S[2], lc: S[3], sc: S[4], lw: lw * 1.2, sr: r * (n === 1 ? 0.06 : 0.03) }); }
    g.m(S[2]).c(S[4]);
    const k = Math.round(20 + r * 60);
    for (let i = 0; i < k; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.83; starZ(g, Math.cos(a) * d, Math.sin(a) * d, r * (0.008 + R() * 0.012), 0.004, 4, 0.45); }
    g.c(1);
  });
}
/** Pseudo zodiac glyph. */
export function glyph(g, i, s, w, z = 0) {
  const R = rng(i * 31 + 7), P = () => [(R.int(-1, 1)) * s * 0.5, (R.int(-1, 1)) * s * 0.6];
  let p = P();
  for (let k = 0; k < 3; k++) { const q = P(); if (q[0] !== p[0] || q[1] !== p[1]) stroke(g, p[0], p[1], q[0], q[1], w, z); p = q; }
  if (i % 3 === 0) annulus(g, s * 0.25, s * 0.25 + w, z, 10);
}

/** Moon phase disc in XY: phase 0 new .. 0.5 full. */
export function moonPhase(g, x, y, r, ph, z, lit = 'clock_enamel', dark = 'black') {
  g.m(dark); discZ(g, x, y, z, r, 20);
  g.m(lit);
  const k = Math.cos(ph * TAU), side = ph < 0.5 ? 1 : -1, n = 10;
  for (let i = 0; i < n; i++) {
    const a0 = -HP + (i / n) * PI, a1 = -HP + ((i + 1) / n) * PI;
    const o0 = [Math.cos(a0) * r, Math.sin(a0) * r], o1 = [Math.cos(a1) * r, Math.sin(a1) * r];
    g.face([x + side * o0[0] * k, y + o0[1], z + 0.002], [x + side * o0[0], y + o0[1], z + 0.002], [x + side * o1[0], y + o1[1], z + 0.002], [x + side * o1[0] * k, y + o1[1], z + 0.002], [0, 0, 1]);
  }
}

// ---------------------------------------------------------------- planets
export const PLANETS = [
  { n: 'mercury', r: 0.45, c: [0.42, 0.36, 0.32] }, { n: 'venus', r: 0.7, c: [0.8, 0.58, 0.28] }, { n: 'earth', r: 0.75, c: [0.08, 0.25, 0.7], moon: true },
  { n: 'mars', r: 0.58, c: [0.75, 0.2, 0.07] }, { n: 'jupiter', r: 1.5, c: [0.75, 0.55, 0.36], bands: [0.42, 0.2, 0.1] },
  { n: 'saturn', r: 1.25, c: [0.8, 0.64, 0.34], bands: [0.58, 0.42, 0.22], ring: true }, { n: 'uranus', r: 0.95, c: [0.3, 0.65, 0.68] }, { n: 'neptune', r: 0.92, c: [0.12, 0.24, 0.8] },
];
export function planet(g, P, x, y, z, r, mat = 'clock_planet', k = 1) {
  const seg = r > 0.12 ? 20 : r > 0.05 ? 14 : 8, rings = Math.max(4, P.bands && r > 0.1 ? 18 : seg >> 1);
  g.m(mat);
  const col = (t) => {
    let c = P.c;
    if (P.bands) { const b = 0.5 + 0.5 * Math.sin(t * 22 + Math.sin(t * 7) * 2); c = c.map((v, i) => lerp(v, P.bands[i], b)); }
    return c.map((v) => v * k);
  };
  g.in(x, y, z, [0, 0, P.ring ? 0.4 : 0.2], () => {
    const base = g.vcount;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, la = -HP + t * PI; g.c(col(t));
      for (let i = 0; i <= seg; i++) {
        const lo = (i / seg) * TAU, nx = Math.cos(la) * Math.cos(lo), ny = Math.sin(la), nz = -Math.cos(la) * Math.sin(lo);
        if (P.n === 'earth') { const land = Math.sin(lo * 3 + la * 4) + Math.sin(lo * 5 - la * 3) > 0.7; const c = Math.abs(la) > 1.25 ? [0.9, 0.9, 0.9] : land ? [0.3, 0.5, 0.25] : P.c; g.c(c.map((v) => v * k)); }
        g.vertex(nx * r, ny * r, nz * r, nx, ny, nz, i / seg, t);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; g.quadIdx(a, a + 1, a + seg + 2, a + seg + 1); }
    if (P.ring) { g.c(0.6 * k, 0.48 * k, 0.3 * k); for (const d of [1, -1]) { annulusY(g, r * 1.35, r * 1.75, 0, seg + 8, 0, TAU, d); annulusY(g, r * 1.85, r * 2.2, 0, seg + 8, 0, TAU, d); } }
  });
  g.c(1);
}

// ---------------------------------------------------------------- telescopes
/** Refractor tube along +Y from the eyepiece (y=0) to the objective (y=L). */
export function scopeTube(g, L, r, o = {}) {
  const seg = o.seg || (r > 0.12 ? 20 : 14), body = o.body || 'clock_brass';
  const y0 = L * 0.16;
  // focuser and eyepiece
  g.m('clock_black'); g.lathe([[0, -L * 0.04], [r * 0.22, -L * 0.04], [r * 0.26, -L * 0.02], [r * 0.2, 0], [r * 0.2, L * 0.03]], { seg: 10 });
  g.m('clock_brass'); g.lathe([[r * 0.2, L * 0.03], [r * 0.34, L * 0.03], [r * 0.34, y0 * 0.8], [r * 0.55, y0 * 0.85], [r * 0.8, y0]], { seg });
  xAxis(g, 0, y0 * 0.6, 0, () => { for (const s of [-1, 1]) g.cyl(0, s > 0 ? r * 0.3 : -r * 0.75, 0, r * 0.2, r * 0.2, r * 0.45, 8, 3); });
  // main tube
  g.m(body); if (o.tint) g.c(o.tint);
  g.lathe([[r * 0.8, y0], [r * 0.86, L * 0.5], [r * 0.95, L * 0.84]], { seg, smooth: true }); g.c(1);
  g.m('clock_brass');
  g.lathe([[r * 0.95, L * 0.82], [r * 1.12, L * 0.83], [r * 1.12, L], [r * 1.18, L], [r * 1.18, L * 1.015], [r * 1.02, L * 1.015]], { seg });
  g.m('black').lathe([[r * 1.02, L * 1.015], [r * 1.0, L * 0.93]], { seg });
  g.m('clock_lens').lathe([[r * 1.0, L * 0.93], [r * 0.6, L * 0.945], [0, L * 0.95]], { seg, smooth: true });
  g.m(o.band || 'clock_gilt');
  for (const t of [0.17, 0.36, 0.62, 0.8]) { const rr = r * lerp(0.8, 0.95, (t - 0.16) / 0.68); g.lathe([[rr, L * t - r * 0.12], [rr * 1.08, L * t - r * 0.08], [rr * 1.08, L * t + r * 0.08], [rr, L * t + r * 0.12]], { seg }); }
  if (o.finder !== false && L > 0.7) {
    const fx = r * 1.55;
    g.m('clock_brass').cyl(fx, L * 0.25, 0, r * 0.2, r * 0.24, L * 0.3, 8, 3);
    g.m('clock_iron'); for (const t of [0.3, 0.48]) g.bx(r * 0.7, L * t, -r * 0.06, fx, L * t + r * 0.12, r * 0.06);
  }
}
/** Wooden tripod with head at h. */
export function tripod(g, h, spread, o = {}) {
  const mat = o.mat || 'walnut', w = o.w || 0.035;
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU + (o.ph || 0), () => {
    g.m(mat);
    for (const s of [-1, 1]) g.bar([s * w * 1.1, h - 0.04, 0.06], [s * w * 0.4, h * 0.35, spread * 0.68], w * 0.7, w, 0.005);
    g.bar([0, h * 0.5, spread * 0.55], [0, 0.06, spread * 0.96], w * 0.8, w, 0.005);
    g.m('clock_brass'); g.rod([0, 0.1, spread * 0.93], [0, 0, spread], w * 0.45, 0.004, 6); g.bb(0, h * 0.4, spread * 0.64, w * 2.6, w * 1.2, w * 1.6, 0.004);
    g.rod([0, h * 0.38, 0.1], [0, h * 0.4, spread * 0.62], 0.006, 0.006, 4, false);
  });
  g.m('clock_brass').lathe([[0.05, h - 0.08], [0.1, h - 0.06], [0.1, h], [0.06, h + 0.03], [0, h + 0.03]], { seg: 12 });
  g.m(mat).cyl(0, h * 0.37, 0, 0.16 * (spread / 0.5), 0.16 * (spread / 0.5), 0.02, 3, 3);
}
/** Complete student telescope on a tripod, pointing toward +Z. */
export function studentScope(g, o = {}) {
  const h = o.h || 1.2, L = o.L || 1.15, r = o.r || 0.055, el = o.el ?? 0.6;
  tripod(g, h, o.spread || 0.48, o);
  g.m('clock_brass').cyl(0, h, 0, 0.03, 0.025, 0.1, 8);
  for (const s of [-1, 1]) g.bar([0, h + 0.08, 0], [s * (r + 0.03), h + 0.2, 0], 0.02, 0.03, 0.004);
  g.in(0, h + 0.2, 0, [HP - el, 0, 0], () => g.in(0, -L * 0.45, 0, 0, () => scopeTube(g, L, r, o)));
}

/** Pier for a large equatorial refractor; returns nothing. Head at h. */
export function pier(g, h, r = 0.3) {
  g.m('trim_dark'); g.lathe([[r * 1.9, 0], [r * 1.9, 0.14], [r * 1.7, 0.2], [0, 0.2]], { seg: 8, flat: true });
  g.m('clock_iron_green'); g.lathe([[r * 1.4, 0.2], [r * 1.4, 0.28], [r * 1.1, 0.36], [r * 0.8, 0.5], [r * 0.55, h - 0.3], [r * 0.7, h - 0.2], [r * 0.75, h - 0.1], [r * 0.6, h], [0, h]], { seg: 16 });
  g.m('clock_brass'); g.torus(0, 0.5, 0, r * 0.8, 0.02, 16, 4); g.torus(0, h - 0.15, 0, r * 0.74, 0.025, 16, 4);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.cyl(Math.cos(a) * r * 1.25, 0.28, Math.sin(a) * r * 1.25, 0.025, 0.02, 0.04, 6); }
}
/** Equatorial head + great tube; origin at the top of the pier, pointing +Z. */
export function greatScope(g, L = 3.0, r = 0.17, el = 0.65, o = {}) {
  const hy = 0.45;
  g.m('clock_iron_green').lathe([[0.18, 0], [0.16, 0.1], [0.1, 0.2], [0.1, hy]], { seg: 14 });
  g.m('clock_brass'); g.in(0, 0.12, 0, [-HP, 0, 0], () => gear(g, 36, 0.012, 0.04, { cheap: true, solid: true }));
  // fork
  g.m('clock_iron_green'); g.bb(0, hy - 0.08, 0, r * 2 + 0.36, 0.1, 0.2, 0.02);
  for (const s of [-1, 1]) { g.bar([s * (r + 0.13), hy - 0.1, 0], [s * (r + 0.13), hy + 0.25, 0], 0.08, 0.16, 0.015); }
  g.m('clock_brass'); xAxis(g, 0, hy + 0.22, 0, () => g.cyl(0, -r - 0.22, 0, 0.05, 0.05, r * 2 + 0.44, 10, 3));
  g.in(r + 0.2, hy + 0.22, 0, HP, () => { g.m('clock_brass'); hoop(g, 0.2, 0.26, -0.015, 0.015, 28); for (let i = 0; i < 4; i++) g.in(0, 0, 0, [0, 0, i * HP], () => g.bb(0.11, 0, 0, 0.2, 0.03, 0.02, 0)); });
  g.in(0, hy + 0.22, 0, [HP - el, 0, 0], () => {
    g.m('clock_iron_green').cyl(0, -0.25, 0, r * 1.08, r * 1.08, 0.5, 18, 3);
    g.in(0, -L * 0.42, 0, 0, () => scopeTube(g, L, r, { body: o.body || 'mahogany', seg: 24 }));
    // counterweight rail
    g.m('clock_steel').rod([0, -L * 0.3, r * 1.25], [0, L * 0.1, r * 1.25], 0.015, 0.015, 6);
    g.m('clock_brass_old').cyl(0, -L * 0.25, r * 1.25, 0.06, 0.06, 0.14, 10, 3);
  });
}

// ---------------------------------------------------------------- armillary, globe, small orrery
/** Band ring in the XY plane. */
export function band(g, r, w, t = w * 0.3, seg = 40) { hoop(g, r - t, r, -w / 2, w / 2, seg); }
export function armillaryCage(g, r, o = {}) {
  const w = r * 0.09, seg = r > 0.5 ? 48 : 28;
  g.m(o.mat || 'clock_brass');
  g.in(0, 0, 0, [0, 0, 0.41], () => {
    band(g, r, w, w * 0.3, seg); g.in(0, 0, 0, HP, () => band(g, r * 0.99, w, w * 0.3, seg));
    g.in(0, 0, 0, [HP, 0, 0], () => band(g, r * 0.98, w, w * 0.3, seg));
    for (const s of [-1, 1]) g.in(0, s * r * 0.4, 0, [HP, 0, 0], () => band(g, r * 0.9, w * 0.7, w * 0.25, seg));
    g.m('clock_gilt'); g.in(0, 0, 0, [HP - 0.41, 0, 0], () => { band(g, r * 1.0, w * 2.4, w * 0.25, seg); if (r > 0.4) { g.m('clock_iron'); for (let i = 0; i < 24; i++) g.in(0, 0, 0, [0, 0, (i / 24) * TAU], () => g.bx(r * 0.995, -w * 0.08, -w * 1.1, r * 1.008, w * 0.08, w * 1.1)); } });
    g.m('clock_steel').cyl(0, -r * 1.15, 0, r * 0.02, r * 0.02, r * 2.3, 6);
    g.m('clock_globe').ball(0, 0, 0, r * 0.22, 14);
  });
}
export function armillaryStand(g, h, r) {
  g.m('walnut').lathe([[r * 0.6, 0], [r * 0.6, 0.05], [r * 0.3, 0.12], [r * 0.12, h * 0.3], [r * 0.2, h * 0.5], [r * 0.1, h * 0.7], [r * 0.14, h], [0, h]], { seg: 12 });
  g.m('clock_brass');
  const cy = h + r * 1.05;
  ringY(g, r * 1.08, r * 1.25, cy - 0.015, cy + 0.015, 36);
  for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + PI / 4, () => g.tube(curve(6, (t) => [Math.sin(t * HP) * r * 1.15, cy - Math.cos(t * HP) * r * 1.08, 0]), r * 0.035, { seg: 5 }));
  return cy;
}
export function celestialGlobe(g, r, y) {
  g.m('clock_navy').ball(0, y, 0, r, 20);
  const R = rng(5); g.m('clock_gilt');
  for (let i = 0; i < 70; i++) { const u = R() * TAU, v = Math.asin(R() * 2 - 1), n = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]; g.in(n[0] * r, y + n[1] * r, n[2] * r, [-v, Math.atan2(n[0], n[2]), 0], () => starZ(g, 0, 0, r * (0.03 + R() * 0.05), r * 0.012, 4, 0.4)); }
  g.in(0, y, 0, [0.4, 0, 0.3], () => { g.torus(0, 0, 0, r * 1.003, r * 0.012, 28, 3); });
  g.in(0, y, 0, [-0.3, 1, 0.2], () => { g.torus(0, 0, 0, r * 1.003, r * 0.012, 28, 3); });
}
export function floorGlobe(g) {
  g.m('walnut');
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { g.lathe([[0.03, 0], [0.045, 0.1], [0.025, 0.3], [0.05, 0.5], [0.025, 0.7], [0.035, 0.95]], { z: 0.36, seg: 8 }); g.bar([0, 0.25, 0], [0, 0.25, 0.36], 0.04); });
  ringY(g, 0.36, 0.48, 0.95, 0.99, 32, { bev: 0.01 });
  g.m('parchment'); annulusY(g, 0.375, 0.465, 0.992, 32);
  g.m('clock_brass'); g.in(0, 0.97, 0, 0, () => hoop(g, 0.335, 0.36, -0.012, 0.012, 32));
  celestialGlobe(g, 0.32, 0.97);
}
/** Tabletop orrery (static). */
export function deskOrrery(g, s = 1) {
  g.in(0, 0, 0, 0, () => {
    g.m('walnut').lathe([[0.16, 0], [0.16, 0.04], [0.12, 0.07], [0.04, 0.09], [0, 0.09]], { seg: 12 });
    g.m('clock_brass'); ringY(g, 0.3, 0.33, 0.2, 0.215, 28);
    for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * HP, () => g.tube([[0.1, 0.06, 0], [0.25, 0.1, 0], [0.315, 0.2, 0]], 0.007, { seg: 4 }));
    g.cyl(0, 0.08, 0, 0.015, 0.012, 0.2, 6);
    for (let i = 0; i < 5; i++) { const a = i * 2.3, d = 0.09 + i * 0.045, y = 0.14 + (4 - i) * 0.018; g.in(0, 0, 0, a, () => { g.m('clock_brass').rod([0, y, 0], [d, y, 0], 0.004, 0.004, 3, false); g.rod([d, y, 0], [d, 0.3, 0], 0.004, 0.004, 3, false); planet(g, PLANETS[i], d, 0.3, 0, 0.016 * PLANETS[i].r + 0.006, 'gloss', 0.8); }); }
    g.m('clock_gilt').ball(0, 0.3, 0, 0.045, 10);
  }, s);
}
export function astrolabe(g, r) {
  g.m('clock_brass'); zAxis(g, 0, 0, 0, () => g.cyl(0, -r * 0.05, 0, r, r, r * 0.1, 24, 3));
  hoop(g, r * 0.85, r, 0, r * 0.09, 24);
  g.in(0, r * 0.25, 0, 0, () => hoop(g, r * 0.5, r * 0.56, r * 0.05, r * 0.08, 18));
  g.in(0, r * 1.12, 0, 0, () => hoop(g, r * 0.1, r * 0.18, -0.01, 0.01, 10));
  g.m('clock_gilt'); g.in(0, 0, r * 0.1, [0, 0, 0.6], () => g.bb(0, 0, 0, r * 1.9, r * 0.08, r * 0.03, 0));
  for (let i = 0; i < 6; i++) starZ(g, Math.cos(i * 1.1) * r * 0.5, Math.sin(i * 1.1) * r * 0.5, r * 0.1, r * 0.07, 4);
}

/** Hooded observing lamp with a dim red-amber glow. */
export function hoodLamp(g) {
  g.m('clock_brass_old'); g.lathe([[0.07, 0], [0.07, 0.015], [0.02, 0.04], [0.015, 0.2], [0.03, 0.22]], { seg: 10 });
  g.m('clock_iron_green').lathe([[0.12, 0.23], [0.12, 0.245], [0.07, 0.32], [0.02, 0.35], [0.02, 0.38], [0, 0.39]], { seg: 12 }); g.lathe([[0, 0.34], [0.115, 0.232]], { seg: 12 });
  g.m('clock_lampglow').c(1, 0.4, 0.15).ball(0, 0.235, 0, 0.03, 8); g.c(1);
}

export function registerAstro(K) {
  K.def('clock_scope', (g) => studentScope(g, { el: 0.55 }), { size: [1, 1.8, 1.2], solid: { r: 0.4, h: 1.5 } });
  K.def('clock_scope_b', (g) => studentScope(g, { el: 0.85, L: 1.0, r: 0.05, body: 'mahogany', h: 1.15 }), { size: [1, 1.8, 1.1], solid: { r: 0.4, h: 1.5 } });
  K.def('clock_scope_c', (g) => studentScope(g, { el: 0.4, L: 1.3, r: 0.065, body: 'leather_brown', h: 1.25, mat: 'oak_dark' }), { size: [1, 1.8, 1.4], solid: { r: 0.42, h: 1.5 } });
  K.def('clock_globe', (g) => floorGlobe(g), { size: [0.95, 1.35, 0.95], solid: { r: 0.45, h: 1.3 } });
  K.def('clock_orrery', (g) => deskOrrery(g), { size: [0.66, 0.36, 0.66] });
  K.def('clock_hoodlamp', (g) => hoodLamp(g), { size: [0.22, 0.37, 0.22] });
  K.def('clock_armillary', (g) => { const cy = armillaryStand(g, 0.12, 0.16); g.in(0, cy, 0, 0.5, () => armillaryCage(g, 0.15)); }, { size: [0.4, 0.5, 0.4] });
  for (let i = 0; i < 3; i++) K.def('clock_chart' + i, (g) => { g.m('parchment').hrect(-0.2, -0.2, 0.2, 0.2, 0.004); g.in(0, 0.006, 0, [-HP, 0, 0], () => starChart(g, 0.18, i + 3, i === 2 ? 'night' : 'paper')); }, { size: [0.4, 0.01, 0.4], dist: 20 });
}
void tpl; void put; void strokeY; void clamp; void v3; void finial; void roman;
