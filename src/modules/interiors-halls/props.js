// Furniture and prop builders. Convention: origin on the floor (or support surface), front faces +Z.
import { Kit, PROF, TURN, opening, archHead, spline, bez, qbez, arc2, circle2, foil, offset2, v3, lerp, clamp, saturate, smoothstep, PI, TAU, rng, hexLin, noise2 } from './kit.js';
import { cusps, circleCW, pinnacle, tracery } from './arch.js';

const T = (c) => (typeof c === 'string' ? hexLin(c).map((v) => Math.min(1, v * 1.25)) : c || [1, 1, 1]);
export const tint = T;
const lo = (k) => k.detail < 0.7;

// ------------------------------------------------------------------ small tableware & lights
export function candle(k, x, y, z, h = 0.2, r = 0.014, o = {}) {
  const R = k.R, seg = o.seg || (lo(k) ? 5 : 8);
  k.keep(() => {
    k.m('wax', o.tint || 1);
    const g = (yy) => saturate(1 - (h - yy) / Math.max(0.08, r * 6));
    const prof = lo(k) ? [[r, 0], [r, h], [0, h]] : [[r * 1.05, 0], [r, h * 0.5], [r, h - r * 1.5], [r * 1.04, h - r * 0.3], [r * 0.9, h], [r * 0.6, h - r * 0.25], [0, h - r * 0.35]];
    k.lathe2(x, y, z, prof, { seg, crease: 70, pen: (i) => k.user(g(prof[i][1]), o.always ? 1 : 0) });
    if (!lo(k) && o.drips !== false) {
      const n = o.drips ?? 3;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, L = h * R.range(0.15, 0.6), c = Math.cos(a), s = Math.sin(a), w = r * R.range(0.22, 0.36);
        const P = (t, e = 1) => [x + c * r * e, y + h - r * 0.2 - L * t, z + s * r * e];
        k.pipe([P(0, 0.95), P(0.3), P(0.7, 1.02), P(0.92, 1.08), P(1, 1.0)], (t) => w * (0.7 + 0.5 * Math.sin(t * 3) + (t > 0.8 ? 0.3 : 0)) * (t > 0.97 ? 0.4 : 1), 5, { pen: (t) => k.user(g(h - L * t), o.always ? 1 : 0) });
      }
      if (o.pool) { k.user(0, 0); k.lathe2(x, y, z, [[r * 1.9, 0], [r * 1.6, r * 0.25], [r, r * 0.5]], { seg: 10, mod: (a) => 1 + 0.2 * Math.sin(a * 3 + x * 10) }); }
    }
    k.user(0, 0);
    if (!lo(k)) { k.m('black'); k.cyl(x, y + h - r * 0.35, z, r * 0.08 + 0.0006, r * 0.06 + 0.0005, r * 0.35 + 0.008, 4, 0); }
  });
  if (o.lit !== false) k.mark('flame', x, y + h + 0.004, z, { size: o.flame || clamp(r / 0.014, 0.9, 1.8), light: o.light, r: o.r, flag: o.always ? 1 : o.flag });
}
export function candlestick(k, x = 0, y = 0, z = 0, o = {}) {
  const h = o.h || 0.22, s = h / 0.22;
  k.keep(() => {
    k.m(o.mat || 'brass');
    k.lathe2(x, y, z, [[0, 0], [0.06, 0], [0.062, 0.008], [0.05, 0.02], [0.02, 0.04], [0.014, 0.07], [0.024, 0.1], [0.012, 0.13], [0.012, 0.18], [0.03, 0.2], [0.034, 0.215], [0.018, 0.215], [0.016, 0.22]].map(([r, v]) => [r * s, v * s]), { seg: 12, crease: 60 });
  });
  candle(k, x, y + h - 0.005, z, o.ch || 0.18, 0.012, o);
}
export function chamberstick(k, x, y, z, o = {}) {
  k.keep(() => {
    k.m(o.mat || 'brass');
    k.lathe2(x, y, z, [[0, 0], [0.05, 0], [0.075, 0.012], [0.08, 0.02], [0.076, 0.021], [0.05, 0.008], [0.022, 0.01], [0.02, 0.05], [0.024, 0.055], [0.016, 0.055]], { seg: o.seg || 16, crease: 60 });
    k.tf(x + 0.09, y + 0.025, z, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.018, 0.004, 12, 5));
  });
  candle(k, x, y + 0.04, z, o.ch || 0.12, 0.015, { pool: false, ...o });
}
export function candleCluster(k, x, y, z, n = 3, o = {}) {
  const R = k.R, s = o.s || 1;
  if (o.tray !== false) k.keep(() => { k.m(o.mat || 'pewter'); k.lathe2(x, y, z, [[0, 0], [0.1 * s, 0], [0.13 * s, 0.015], [0.125 * s, 0.018], [0.1 * s, 0.006], [0, 0.006]], { seg: 14 }); });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R(), d = n === 1 ? 0 : 0.055 * s; candle(k, x + Math.cos(a) * d, y + 0.006, z + Math.sin(a) * d, R.range(0.08, 0.26) * s, R.range(0.02, 0.032) * s, { pool: true, ...o, light: i ? 0 : o.light }); }
}
export function candelabra(k, x = 0, y = 0, z = 0, o = {}) {
  const h = o.h || 0.45, n = o.arms || 4, sp = o.span || h * 0.4, s = h / 0.45;
  k.keep(() => {
    k.m(o.mat || 'brass');
    k.lathe2(x, y, z, [[0, 0], [0.1, 0], [0.1, 0.015], [0.07, 0.03], [0.03, 0.07], [0.02, 0.12], [0.035, 0.16], [0.018, 0.2], [0.016, 0.3], [0.03, 0.33], [0.015, 0.36], [0.014, 0.42], [0.035, 0.45], [0.015, 0.45]].map(([r, v]) => [r * Math.sqrt(s) * (o.thick || 1), v * s]), { seg: 12, crease: 60 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (o.rot || 0), c = Math.cos(a), d = Math.sin(a), y0 = y + h * 0.68;
      const P = (u, v) => [x + c * u * sp, y0 + v * sp, z + d * u * sp];
      k.pipe(bez(P(0, 0), P(0.5, -0.45), P(1, -0.3), P(1, 0.25), 8), 0.009 * Math.sqrt(s) * (o.thick || 1), 5);
      const e = P(1, 0.25), q = Math.sqrt(s);
      k.lathe2(e[0], e[1], e[2], [[0.008, -0.01], [0.012, 0], [0.035, 0.02], [0.015, 0.022]].map(([r, v]) => [r * q, v * q]), { seg: 8 });
    }
  });
  const q = Math.sqrt(s);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (o.rot || 0); candle(k, x + Math.cos(a) * sp, y + h * 0.68 + sp * 0.25 + 0.02 * q, z + Math.sin(a) * sp, (o.ch || 0.16) * q, 0.012 * q, { drips: 1, seg: 6 }); }
  candle(k, x, y + h, z, (o.ch || 0.16) * q * 1.2, 0.013 * q, { drips: 1, seg: 6, light: o.light, r: o.r });
}
export function floorCandelabra(k, o = {}) { candelabra(k, 0, 0, 0, { h: 1.5, span: 0.32, arms: 5, mat: o.mat || 'iron', thick: 1.3, ch: 0.13, ...o }); k.mark('cyl', 0, 0, 0, { r: 0.25, h: 1.6 }); }

export function torch(k, o = {}) { // mounted on wall at origin, projecting +z
  const s = o.s || 1;
  k.tf(0, 0, 0, 0, () => {
    k.m('iron');
    k.slab([[0, -0.22], [0.06, -0.1], [0.05, 0.1], [0, 0.2], [-0.05, 0.1], [-0.06, -0.1]], 0, 0.025, { bevel: 0.01 });
    k.pipe(bez([0, -0.12, 0.02], [0, -0.14, 0.2], [0, -0.02, 0.22], [0, 0.05, 0.3], 6), 0.014, 5);
    k.pipe(bez([0, 0.1, 0.02], [0, 0.16, 0.12], [0, 0.02, 0.14], [0, 0.06, 0.08], 6), 0.008, 4);
    k.torus(0, 0.06, 0.32, 0.045, 0.012, 10, 4);
    k.tf(0, -0.25, 0.24, [0.25, 0, 0], () => {
      k.m('oak_old'); k.cyl(0, 0, 0, 0.02, 0.032, 0.55, 7, 3);
      k.m('iron'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.pipe([[Math.cos(a) * 0.03, 0.45, Math.sin(a) * 0.03], [Math.cos(a) * 0.075, 0.56, Math.sin(a) * 0.075], [Math.cos(a) * 0.07, 0.68, Math.sin(a) * 0.07]], 0.008, 4); }
      k.torus(0, 0.6, 0, 0.078, 0.01, 10, 4);
      k.m('coal'); k.blob(0, 0.6, 0, 0.06, 0.07, 0.06, 0.2, 3, 7);
      k.mark('torch', 0, 0.6, 0, { size: o.size || 1, light: o.light, r: o.r, color: o.color, lc: o.lc, interact: o.interact });
    });
  }, s);
}
export function sconce(k, o = {}) {
  k.m(o.mat || 'brass');
  k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.07, 0], [0.06, 0.015], [0.02, 0.03], [0, 0.03]], { seg: 10 }));
  const n = o.n || 1;
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 0.22;
    k.m(o.mat || 'brass');
    k.pipe(bez([0, 0, 0.02], [dx * 0.5, -0.12, 0.15], [dx, -0.05, 0.2], [dx, 0.05, 0.2], 6), 0.01, 5);
    k.lathe2(dx, 0.05, 0.2, [[0.01, 0], [0.045, 0.02], [0.015, 0.025]], { seg: 8 });
    candle(k, dx, 0.07, 0.2, 0.15, 0.013, { drips: 1, light: i ? 0 : o.light, r: o.r });
  }
}
export function chandelier(k, o = {}) { // origin at the ring centre; chain goes up by o.drop
  const r = o.r || 0.8, n = o.n || 8, drop = o.drop || 2;
  k.m(o.mat || 'iron');
  k.lathe2(0, -0.04, 0, [[r - 0.02, 0], [r + 0.02, 0], [r + 0.02, 0.08], [r - 0.02, 0.08], [r - 0.02, 0]], { seg: 28, crease: 30 });
  k.torus(0, 0.25 * r, 0, r * 0.55, 0.015, 20, 4);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.rod([Math.cos(a) * r, 0.03, Math.sin(a) * r], [0, r * 1.1, 0], 0.01, 4); k.rod([0, 0, 0], [Math.cos(a) * r, 0, Math.sin(a) * r], 0.012, 4); }
  chain(k, [0, r * 1.1, 0], [0, drop, 0], 0.05);
  k.turn(0, -0.35, 0, 0.06, 0.5, TURN.finial.slice().reverse().map(([a, b]) => [a, 1 - b]), 8);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
    k.m(o.mat || 'iron'); k.lathe2(x, 0.04, z, [[0.01, 0], [0.05, 0.025], [0.02, 0.03]], { seg: 8 });
    candle(k, x, 0.065, z, 0.16 + (i % 3) * 0.03, 0.018, { drips: 1, seg: 6 });
  }
  if (o.light) k.mark('light', 0, 0.1, 0, { i: o.light, r: o.lr || 12, color: o.color || [1, 0.6, 0.3], size: r * 0.6, flicker: 0.04 });
}
export function chain(k, a, b, s = 0.04) {
  const L = v3.dist(a, b), n = Math.max(1, Math.floor(L / (s * 1.5)));
  if (lo(k) || n > 60) { k.rod(a, b, s * 0.3, 4); return; }
  const d = v3.norm(v3.sub(b, a));
  for (let i = 0; i < n; i++) k.along(v3.lerp(a, b, (i + 0.5) / n), d, () => k.tf(0, 0, 0, [PI / 2, (i % 2) * PI / 2, 0], () => k.torus(0, 0, 0, s * 0.5, s * 0.14, 6, 3), [0.8, 1, 1.5]));
}
export function lantern(k, x, y, z, o = {}) { // hanging lantern, origin at its centre
  const s = o.s || 1, col = o.color || [1, 0.7, 0.4];
  k.tf(x, y, z, 0, () => {
    k.m(o.glowMat || 'glow_white', col);
    if (o.round) k.ball(0, 0, 0, 0.16, 1.1, 14);
    else k.lathe2(0, -0.14, 0, [[0.07, 0], [0.1, 0.26]], { seg: 6, flat: true, fixed: true });
    k.m(o.mat || 'iron');
    if (o.round) {
      k.lathe2(0, 0.13, 0, [[0.11, 0], [0.12, 0.02], [0.05, 0.08], [0.02, 0.12], [0, 0.13]], { seg: 12 });
      k.lathe2(0, -0.26, 0, [[0, 0], [0.02, 0.05], [0.09, 0.11], [0.1, 0.13]], { seg: 12 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.pipe(arc2(0, 0, 0.165, -1.1, 1.1, 6, 0.18).map(([r, v]) => [Math.cos(a) * r, v, Math.sin(a) * r]), 0.007, 4); }
      k.torus(0, 0, 0, 0.165, 0.008, 16, 4);
    } else {
      k.lathe2(0, 0.12, 0, [[0.13, 0], [0.13, 0.02], [0.04, 0.12], [0.02, 0.18], [0, 0.2]], { seg: 6, flat: true, fixed: true });
      k.lathe2(0, -0.2, 0, [[0, -0.04], [0.03, 0], [0.09, 0.05], [0.09, 0.07]], { seg: 6, flat: true, fixed: true });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.rod([Math.cos(a) * 0.072, -0.14, Math.sin(a) * 0.072], [Math.cos(a) * 0.103, 0.12, Math.sin(a) * 0.103], 0.008, 4); }
    }
  }, s);
  if (o.drop) { k.m(o.mat || 'iron'); chain(k, [x, y + 0.22 * s, z], [x, y + o.drop, z], 0.035); }
  if (o.light) k.mark('light', x, y - 0.05, z, { i: o.light, r: o.r || 8, color: o.lc || col, size: 0.2, flicker: o.flicker ?? 0.03 });
  if (o.halo !== false) k.mark('halo', x, y, z, { size: 1.3 * s, color: col.map((c) => c * (o.haloK ?? 0.08)) });
}
export function tableLamp(k, x, y, z, o = {}) {
  k.m(o.mat || 'brass');
  k.lathe2(x, y, z, [[0, 0], [0.08, 0], [0.08, 0.015], [0.03, 0.05], [0.02, 0.12], [0.07, 0.17], [0.075, 0.21], [0.03, 0.25], [0.025, 0.28]], { seg: 12, crease: 60 });
  k.m('lampglass', o.color || 1);
  if (o.shade) { k.lathe2(x, y + 0.27, z, [[0.16, 0], [0.15, 0.03], [0.08, 0.14], [0.03, 0.17], [0, 0.17]], { seg: 14, crease: 70 }); }
  else k.lathe2(x, y + 0.28, z, [[0.025, 0], [0.05, 0.05], [0.045, 0.1], [0.022, 0.16], [0.02, 0.22]], { seg: 10, crease: 80 });
  if (o.light) k.mark('light', x, y + 0.36, z, { i: o.light, r: o.r || 5, color: o.lc || [1, 0.62, 0.32], size: 0.12, flicker: 0.02 });
}

// ------------------------------------------------------------------ vessels
export function goblet(k, x = 0, y = 0, z = 0, o = {}) {
  const s = o.s || 1; k.m(o.mat || 'gold', o.tint || 1);
  const P = lo(k) ? [[0.035, 0], [0.008, 0.03], [0.008, 0.08], [0.04, 0.12], [0.042, 0.17], [0, 0.15]] : [[0, 0], [0.036, 0], [0.037, 0.005], [0.02, 0.015], [0.008, 0.035], [0.007, 0.05], [0.013, 0.058], [0.007, 0.066], [0.009, 0.085], [0.03, 0.105], [0.04, 0.135], [0.042, 0.17], [0.039, 0.17], [0.036, 0.14]];
  k.lathe2(x, y, z, P.map(([r, v]) => [r * s, v * s]), { seg: lo(k) ? 6 : 14, crease: 60 });
  if (!lo(k)) { k.m('gloss', o.fill || [0.25, 0.03, 0.03]); k.disc(x, y + 0.145 * s, z, 0.037 * s, 12); }
}
export function tankard(k, x, y, z, o = {}) {
  k.m(o.mat || 'pewter');
  k.lathe2(x, y, z, [[0, 0], [0.045, 0], [0.047, 0.01], [0.04, 0.02], [0.037, 0.13], [0.034, 0.13], [0.034, 0.11]], { seg: 12 });
  k.pipe(bez([x + 0.037, y + 0.11, z], [x + 0.09, y + 0.12, z], [x + 0.09, y + 0.03, z], [x + 0.04, y + 0.03, z], 6), 0.007, 5);
  k.m('gloss', [0.5, 0.3, 0.08]); k.disc(x, y + 0.115, z, 0.035, 10);
}
export function jug(k, x = 0, y = 0, z = 0, o = {}) {
  const s = o.s || 1; k.m(o.mat || 'silver', o.tint || 1);
  const P = lo(k) ? [[0.05, 0], [0.08, 0.1], [0.04, 0.22], [0.055, 0.28], [0, 0.26]] : [[0, 0], [0.05, 0], [0.055, 0.012], [0.045, 0.025], [0.075, 0.08], [0.082, 0.12], [0.07, 0.17], [0.042, 0.22], [0.04, 0.25], [0.056, 0.285], [0.052, 0.287], [0.036, 0.25], [0, 0.24]];
  k.lathe2(x, y, z, P.map(([r, v]) => [r * s, v * s]), { seg: lo(k) ? 7 : 16, crease: 60, mod: lo(k) ? null : (a, t, i) => (i >= 9 && i <= 10 ? 1 + 0.35 * Math.pow(Math.max(0, Math.cos(a - PI)), 6) : 1) });
  if (!lo(k)) k.pipe(bez([x + 0.04 * s, y + 0.26 * s, z], [x + 0.14 * s, y + 0.29 * s, z], [x + 0.13 * s, y + 0.14 * s, z], [x + 0.075 * s, y + 0.1 * s, z], 8), 0.009 * s, 6);
}
export function plate(k, x = 0, y = 0, z = 0, r = 0.13, o = {}) {
  k.m(o.mat || 'gold', o.tint || 1);
  const P = lo(k) ? [[r * 0.7, 0], [r, r * 0.14], [r * 0.7, r * 0.05], [0, r * 0.05]] : [[0, 0], [r * 0.6, 0], [r * 0.68, r * 0.03], [r * 0.75, r * 0.07], [r * 0.97, r * 0.13], [r, r * 0.15], [r * 0.96, r * 0.155], [r * 0.76, r * 0.1], [r * 0.68, r * 0.05], [0, r * 0.045]];
  k.lathe2(x, y, z, P, { seg: lo(k) ? 8 : o.seg || 20, crease: 60, sx: o.sx || 1 });
}
export function bowl(k, x, y, z, r = 0.1, o = {}) {
  k.m(o.mat || 'silver', o.tint || 1); const h = r * (o.hk || 0.6);
  k.lathe2(x, y, z, [[0, 0], [r * 0.45, 0], [r * 0.5, h * 0.1], [r * 0.85, h * 0.45], [r, h], [r * 0.95, h], [r * 0.8, h * 0.5], [r * 0.4, h * 0.18], [0, h * 0.15]], { seg: lo(k) ? 8 : 16, crease: 60 });
}
export function bottle(k, x, y, z, o = {}) {
  const s = o.s || 1, c = T(o.color || '#2c4a2a');
  k.m(o.mat || 'gloss', c);
  const P = o.flask ? [[0, 0], [0.05, 0.005], [0.075, 0.05], [0.07, 0.1], [0.02, 0.15], [0.016, 0.22], [0.022, 0.23], [0, 0.23]] : [[0, 0], [0.038, 0], [0.04, 0.01], [0.04, 0.17], [0.03, 0.21], [0.014, 0.24], [0.014, 0.3], [0.018, 0.305], [0, 0.31]];
  k.lathe2(x, y, z, P.map(([r, v]) => [r * s, v * s]), { seg: 10, crease: 60 });
  k.m('oak', 1); k.cyl(x, y + (o.flask ? 0.225 : 0.305) * s, z, 0.012 * s, 0.014 * s, 0.025 * s, 6);
}
export function vase(k, x = 0, y = 0, z = 0, o = {}) {
  const h = o.h || 0.35; k.m(o.mat || 'ceramic', T(o.color || '#3a5a8a'));
  k.turn(x, y, z, h * 0.36, h, spline(o.urn ? TURN.urn : TURN.vase, 3).map(([r, v]) => [Math.max(0, r), v]), 18);
  k.m('black'); k.disc(x, y + h * 0.9, z, h * 0.36 * (o.urn ? 0.7 : 0.36), 10);
  if (o.band !== false) { k.m('gold'); k.torus(x, y + h * (o.urn ? 0.7 : 0.42), z, h * 0.36, 0.006, 18, 4); }
}
export function teapot(k, x, y, z, o = {}) {
  k.m('ceramic', T(o.color || '#d8d0c0'));
  k.lathe2(x, y, z, [[0, 0], [0.05, 0], [0.085, 0.04], [0.09, 0.08], [0.06, 0.12], [0.05, 0.125], [0.03, 0.14], [0.01, 0.145], [0.012, 0.16], [0, 0.165]], { seg: 14, crease: 60 });
  k.pipe(bez([x + 0.07, y + 0.05, z], [x + 0.13, y + 0.06, z], [x + 0.12, y + 0.12, z], [x + 0.15, y + 0.14, z], 6), (t) => 0.018 - t * 0.01, 6);
  k.pipe(bez([x - 0.07, y + 0.11, z], [x - 0.15, y + 0.13, z], [x - 0.14, y + 0.03, z], [x - 0.08, y + 0.04, z], 6), 0.008, 5);
}
export function cup(k, x, y, z, o = {}) {
  k.m('ceramic', T(o.color || '#d8d0c0'));
  k.lathe2(x, y, z, [[0, 0], [0.05, 0.002], [0.07, 0.012], [0.03, 0.008], [0.025, 0.012], [0.04, 0.04], [0.043, 0.065], [0.04, 0.065], [0.036, 0.05]], { seg: 12 });
  k.m('gloss', [0.2, 0.08, 0.03]); k.disc(x, y + 0.055, z, 0.037, 10);
}
export function cauldron(k, x, y, z, r = 0.3, o = {}) {
  k.m(o.mat || 'iron');
  k.lathe2(x, y + r * 0.2, z, [[0, 0], [r * 0.6, r * 0.08], [r * 0.95, r * 0.45], [r, r * 0.8], [r * 0.85, r * 1.15], [r * 0.92, r * 1.25], [r * 0.85, r * 1.27], [r * 0.8, r * 1.1]], { seg: 18, crease: 60 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([x + Math.cos(a) * r * 0.6, y + r * 0.4, z + Math.sin(a) * r * 0.6], [x + Math.cos(a) * r * 0.75, y, z + Math.sin(a) * r * 0.75], r * 0.08, 5); }
  k.m(o.brew ? 'glow_soft' : 'gloss', o.brew || [0.05, 0.05, 0.05]); k.disc(x, y + r * 1.3, z, r * 0.82, 16);
}

// ------------------------------------------------------------------ books & paper
const BOOKC = ['#6a1e18', '#1f4030', '#22305a', '#5a3a20', '#3a2618', '#7a5a28', '#40203a', '#8a6a48', '#2a2a2a', '#7a3020', '#34504a'].map(T);
export const bookColor = (R) => R.pick(BOOKC);
/** Book lying flat (w along x, h along z, t up). */
export function book(k, x, y, z, w = 0.17, t = 0.04, h = 0.24, o = {}) {
  const c = o.color ? T(o.color) : bookColor(k.R);
  k.tf(x, y, z, o.rot || 0, () => {
    const b = Math.min(0.004, t * 0.12);
    if (lo(k) || o.cheap) { k.m('leather', c); k.bx(0, t / 2, 0, w, t, h); return; }
    k.m('leather', c);
    k.rb(0, b, 0, w, b * 2, h, b * 0.8); k.rb(0, t - b, 0, w, b * 2, h, b * 0.8);
    k.rb(-w / 2 + b * 1.5, t / 2, 0, b * 3.5, t, h, b * 1.5, 1);
    k.m('pages'); k.bx(b, t / 2, 0, w - b * 4, t - b * 4, h - b * 3);
    if (o.gilt !== false) { k.m('gold_old'); for (const f of [-0.3, 0.3]) k.bx(-w / 2 - 0.0005, t / 2, h * f, 0.003, t * 0.9, 0.008); k.bx(w * 0.05, t + 0.0004, 0, w * 0.5, 0.001, h * 0.02); k.bx(w * 0.05, t + 0.0004, -h * 0.3, w * 0.6, 0.001, 0.006); k.bx(w * 0.05, t + 0.0004, h * 0.3, w * 0.6, 0.001, 0.006); }
  });
}
export function bookStack(k, x, y, z, n = 4, o = {}) {
  const R = k.R; let yy = y;
  for (let i = 0; i < n; i++) { const s = (o.s || 1) * R.range(0.85, 1.25) * (1 - i * 0.04), t = R.range(0.03, 0.065) * (o.s || 1); book(k, x + R.range(-0.015, 0.015), yy, z + R.range(-0.015, 0.015), 0.17 * s, t, 0.24 * s, { rot: (o.rot || 0) + R.range(-0.3, 0.3), cheap: o.cheap }); yy += t; }
  return yy;
}
export function openBook(k, x, y, z, o = {}) {
  const w = o.w || 0.2, h = o.h || 0.27;
  k.tf(x, y, z, o.rot || 0, () => {
    k.m('leather', o.color ? T(o.color) : bookColor(k.R));
    for (const s of [-1, 1]) k.tf(s * w * 0.5, 0.006, 0, [0, 0, s * 0.06], () => k.rb(0, 0, 0, w, 0.008, h + 0.012, 0.003));
    const prof = (u) => 0.012 + 0.03 * Math.sin(Math.min(1, u * 1.0) * PI * 0.75 + 0.25) * (0.4 + 0.6 * smoothstep(0, 0.25, u)) ;
    k.m('art_pages');
    k.surf(16, 2, (u, v) => { const q = Math.abs(u * 2 - 1); return [(u * 2 - 1) * w * 0.97, prof(q), (0.5 - v) * h]; }, { face: [0, 1, 0], raw: true });
    k.m('pages');
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) k.surf(8, 1, (u, v) => [s * u * w * 0.97, lerp(0.01 + u * 0.012, prof(u), v), (e * h) / 2], { face: [0, 0, e], uv: [0.2, 0.03] });
      k.face([s * w * 0.97, 0.022, -h / 2], [s * w * 0.97, 0.022, h / 2], [s * w * 0.97, prof(1), h / 2], [s * w * 0.97, prof(1), -h / 2], [s, 0, 0]);
    }
  });
}
/** Row of upright books along x from x0 to x1, spines facing +z at z. */
export function bookRow(k, x0, x1, y, z, o = {}) {
  const R = k.R, maxH = o.h || 0.3, d = o.d || 0.2;
  let x = x0 + 0.01;
  while (x < x1 - 0.04) {
    if (R() < (o.gaps ?? 0.06)) {
      const gapW = R.range(0.15, 0.3);
      if (x + gapW < x1 && R() < 0.6) { let yy = y; for (let i = 0; i < R.int(2, 4); i++) { const t = R.range(0.03, 0.05); k.m('leather', bookColor(R)); k.bx(x + gapW / 2, yy + t / 2, z - d / 2 - 0.01, gapW * 0.85, t, d * 0.85, 'y'); yy += t; } }
      x += gapW; continue;
    }
    const run = R.int(3, 9), bh = maxH * R.range(0.65, 1), bc = bookColor(R), same = R() < 0.4;
    for (let i = 0; i < run; i++) {
      const t = R.range(0.025, 0.06); if (x + t > x1) return;
      const h = same ? bh : bh * R.range(0.85, 1.05), dd = d * R.range(0.8, 1), zz = z - R.range(0, 0.025);
      const c = same ? bc : bookColor(R), si = R.int(0, 15);
      // spine from atlas, sides plain
      const xa = x, xb = x + t - 0.002;
      k.m('art_spines', 0.9 + R() * 0.1);
      const u0 = si / 16, u1 = (si + 1) / 16;
      const a = k.vertex(xa, y, zz, -0.3, 0, 0.95, u0, 0); k.vertex(xb, y, zz, 0.3, 0, 0.95, u1, 0); k.vertex(xb, y + h, zz, 0.3, 0, 0.95, u1, 1); k.vertex(xa, y + h, zz, -0.3, 0, 0.95, u0, 1);
      k.q(a, a + 1, a + 2, a + 3);
      k.m('leather', c.map((v) => v * 0.8)); k.occ(0.7);
      k.rectXZ(xa, zz - dd, xb, zz, y + h);
      k.rectZY(zz - dd, y, zz, y + h, xa, -1); k.rectZY(zz - dd, y, zz, y + h, xb, 1);
      k.occ(1);
      x += t;
    }
  }
}
export function scroll(k, x, y, z, o = {}) {
  const L = o.l || 0.28, r = o.r || 0.025;
  k.tf(x, y + r, z, [0, o.rot || 0, PI / 2], () => {
    k.m('paper', o.tint || 1); k.cyl(0, -L / 2, 0, r, r, L, 10, 0);
    k.m('paper', 0.6); k.disc(0, L / 2 - 0.004, 0, r, 10); k.disc(0, -L / 2 + 0.004, 0, r, 10, -1);
    if (o.ribbon !== false) { k.m('cloth', T(o.ribbon || '#8a1a14')); k.cyl(0, -0.008, 0, r * 1.06, r * 1.06, 0.016, 10, 0); }
  });
}
export function sheet(k, x, y, z, o = {}) {
  const w = o.w || 0.21, h = o.h || 0.28, curl = o.curl ?? 0.01, seed = k.R() * 9;
  k.tf(x, y + 0.002, z, o.rot || 0, () => {
    k.m(o.mat || 'art_manuscript', o.tint || 1);
    const crop = o.crop;
    k.surf(6, 6, (u, v) => [(u - 0.5) * w, curl * (Math.pow(Math.abs(u - 0.5) * 2, 3) + 0.5 * Math.pow(Math.abs(v - 0.5) * 2, 4)) * (0.6 + 0.4 * Math.sin(seed + v * 5 + u * 3)), (0.5 - v) * h],
      { face: [0, 1, 0], raw: true, uv: crop ? (u, v) => [lerp(crop[0], crop[2], u), lerp(crop[1], crop[3], v)] : [1, 1] });
  });
}
export function inkwell(k, x, y, z, o = {}) {
  k.m(o.mat || 'gloss', o.mat ? 1 : [0.03, 0.04, 0.08]);
  k.lathe2(x, y, z, [[0, 0], [0.03, 0], [0.034, 0.006], [0.034, 0.035], [0.026, 0.048], [0.014, 0.052], [0.014, 0.062], [0.017, 0.064], [0.012, 0.066], [0.011, 0.055]], { seg: o.seg || 12, crease: 50 });
  k.m('ink'); k.disc(x, y + 0.056, z, 0.012, 10);
  if (o.quill !== false) quill(k, [x, y + 0.04, z], o.dir || [0.35, 1, -0.15], o.ql || 0.26, o);
}
export function quill(k, p, dir, L = 0.26, o = {}) {
  const d = v3.norm(dir), side = v3.norm(v3.cross(d, [0.3, 0.2, 1])), nrm = v3.cross(side, d);
  const P = (t) => v3.mad(v3.mad(p, d, L * t), nrm, L * 0.12 * t * t);
  const n = o.fine ? 16 : 6;
  k.m('bone', 1); k.pipe(Array.from({ length: n + 1 }, (_, i) => P(i / n)), (t) => 0.0022 * (1 - t * 0.8) + 0.0003, o.fine ? 6 : 3);
  k.m('cloth', T(o.feather || '#e8e0d0'));
  const segs = o.fine ? 40 : 8;
  for (const s of [-1, 1]) for (const f of [1, -1]) {
    k.surf(o.fine ? 4 : 1, segs, (u, v) => {
      const t = 0.25 + v * 0.75, w = L * (s > 0 ? 0.11 : 0.075) * Math.pow(Math.sin(Math.min(1, v * 1.05 + 0.02) * PI), 0.7) * (o.fine ? 1 + 0.06 * Math.sin(v * 90) - (Math.sin(v * 23 + s) > 0.93 ? 0.25 : 0) : 1);
      const c = P(Math.min(1, t + u * 0.08));
      return v3.mad(v3.mad(c, side, s * u * w), nrm, u * u * w * 0.3);
    }, { face: v3.scale(nrm, f), uv: [0.03, L], pen: (u, v) => k.c(...T(o.feather || '#e8e0d0').map((c) => c * (0.75 + 0.25 * Math.sin(v * 60 + u * 3) * 0.5 + 0.12))) });
  }
}

// ------------------------------------------------------------------ seating
export function chair(k, o = {}) {
  const w = o.w || 0.46, d = o.d || 0.44, h = 0.45, wood = o.wood || 'oak', bh = o.back || 1.0;
  k.m(wood, o.tint || 1); k.jitterUV();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.03), z = sz * (d / 2 - 0.03), top = sz < 0 ? bh : h - 0.03;
    if (o.turned === false || lo(k)) k.rb(x, top / 2, z, 0.04, top, 0.04, 0.008);
    else { k.turn(x, 0, z, 0.024, h - 0.04, TURN.leg, 7); if (sz < 0) { k.rb(x, (h + bh) / 2, z, 0.04, bh - h, 0.04, 0.008); k.ball(x, bh + 0.02, z, 0.025, 1.2, 6); } }
  }
  k.rb(0, h - 0.02, 0, w, 0.04, d, 0.012);
  for (const s of [-1, 1]) { k.rb(s * (w / 2 - 0.03), 0.16, 0, 0.025, 0.03, d - 0.06, 0.006); }
  k.rb(0, 0.2, 0, w - 0.06, 0.025, 0.025, 0.006);
  const zb = -d / 2 + 0.03;
  k.rb(0, bh - 0.06, zb, w - 0.04, 0.1, 0.03, 0.01);
  if (o.splat !== false) { k.rb(0, h + 0.12, zb, w - 0.06, 0.04, 0.025, 0.006); for (let i = -1; i <= 1; i++) k.rb(i * 0.11, (h + 0.12 + bh - 0.1) / 2, zb, i ? 0.03 : 0.09, bh - h - 0.22, 0.018, 0.006); }
  if (o.seat) { k.m(o.seatMat || 'velvet', T(o.seat)); k.soft(0, h + 0.015, 0.01, w - 0.06, 0.05, d - 0.06, 0.02, 0.012, { sub: 2, seg: 1 }); }
  if (o.mark !== false) k.mark('seat', 0, 0, 0.02, { seat: 'chair', h: h + (o.seat ? 0.03 : 0) });
}
export function stool(k, o = {}) {
  const h = o.h || 0.45, r = o.r || 0.17;
  k.m(o.wood || 'oak'); k.rcyl(0, h - 0.04, 0, r, 0.04, 0.012, 14, true);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([Math.cos(a) * r * 0.55, h - 0.03, Math.sin(a) * r * 0.55], [Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05], 0.02, 6, 0.016); }
  k.torus(0, h * 0.4, 0, r * 0.85, 0.01, 12, 4);
  if (o.seat) { k.m('velvet', T(o.seat)); k.lathe2(0, h, 0, [[r * 0.95, 0], [r, 0.03], [r * 0.8, 0.06], [0, 0.07]], { seg: 14, crease: 80 }); }
  k.mark('seat', 0, 0, 0, { seat: 'stool', h });
}
export function armchair(k, o = {}) {
  const mat = o.mat || 'velvet', c = T(o.color || (o.mat ? null : '#7a1a16')), w = o.w || 0.95, d = 0.9, n = o.seats || 1;
  const W = n > 1 ? 0.62 * n + 0.4 : w, iw = W - 0.36;
  k.m(o.wood || 'walnut');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (W / 2 - 0.1), 0, sz * (d / 2 - 0.1), 0.04, 0.12, TURN.leg, 8);
  k.m(mat, c); k.jitterUV();
  k.keep(() => { k.aoK = 0.8; k.occ(1); k.soft(0, 0.22, 0, W - 0.04, 0.24, d - 0.04, 0.06, 0.01); });
  // back
  const bh = o.back || 1.05;
  k.tf(0, 0.3, -d / 2 + 0.13, [-0.14, 0, 0], () => {
    k.soft(0, (bh - 0.3) / 2, 0, W - (o.wing ? 0.1 : 0.2), bh - 0.3, 0.22, 0.1, 0.04);
    if (o.tuft !== false && !lo(k)) { k.keep(() => { k.c(c.map((v) => v * 0.45)); const cols = Math.round(iw / 0.2); for (let r = 0; r < 3; r++) for (let i = 0; i < cols; i++) { const x = ((i + 0.5 + (r % 2) * 0.5) / cols - 0.5) * iw * 0.95; if (Math.abs(x) < iw / 2) k.ball(x, 0.3 + r * 0.15, 0.135 - Math.abs(x / iw) * 0.03, 0.014, 1, 5); } }); }
  });
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.11);
    k.soft(x, 0.4, 0.02, 0.2, 0.42, d - 0.06, 0.07, 0.015);
    k.tf(x + s * 0.02, 0.62, 0.02, [PI / 2, 0, 0], () => k.lathe2(0, -d / 2 + 0.08, 0, [[0, 0], [0.1, 0.02], [0.125, 0.1], [0.125, d - 0.2], [0.11, d - 0.13], [0.06, d - 0.11], [0, d - 0.115]], { seg: 12, crease: 80 }));
    if (o.wing) k.tf(x, 0.82, -0.2, [0, s * 0.25, 0], () => k.soft(0, 0, 0, 0.13, 0.5, 0.42, 0.06, 0.02));
  }
  const cw = iw / n;
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    k.soft(x, 0.39, 0.08, cw - 0.01, 0.15, d - 0.26, 0.06, 0.025);
    k.mark('seat', x, 0, 0.08, { seat: n > 1 ? 'sofa' : 'chair', h: 0.46 });
  }
  if (o.pillow) for (let i = 0; i < (n > 1 ? 2 : 1); i++) { const s = i ? 1 : -1; k.m(o.pillowMat || 'brocade', T(o.pillow)); k.tf(n > 1 ? s * (iw / 2 - 0.25) : 0.05, 0.66, -0.14, [1.25, s * 0.3, 0.1 * s], () => k.pillow(0, 0, 0, 0.42, 0.16, 0.42)); }
  if (o.throw) { k.m(o.throw, 1); k.surf(8, 10, (u, v) => { const t = v; const a = t * PI * 1.1; const x = W / 2 - 0.09 + Math.cos(a + PI) * -0.15 * -1; return [W / 2 - 0.09 - Math.cos(a) * 0.16 + (t > 0.8 ? 0 : 0), 0.62 + Math.sin(a) * 0.15 - Math.max(0, t - 0.75) * 1.2 + 0 * x, -0.1 + u * 0.45 + Math.sin(u * 20) * 0.01]; }, { face: [0, 1, 0], uv: [0.5, 0.6] }); }
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.8, sz: d });
}
export function highChair(k, o = {}) { // tall carved gothic chair
  const wood = o.wood || 'oak_dark', w = o.w || 0.6, d = 0.55, bh = o.back || 1.7, c = T(o.color || '#6a1414');
  k.m(wood, o.tint || 1); k.jitterUV();
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2);
    k.rb(x, bh / 2, -d / 2, 0.07, bh, 0.07, 0.012);
    k.turn(x, bh, -d / 2, 0.045, 0.22, TURN.finial, 8);
    k.rb(x, 0.36, d / 2 - 0.03, 0.065, 0.72, 0.065, 0.012);
    k.ball(x, 0.76, d / 2 - 0.03, 0.04, 1, 8);
    k.rb(x, 0.7, 0, 0.07, 0.045, d, 0.015);
    k.rb(x, 0.56, 0, 0.025, 0.2, d - 0.1, 0.008);
    k.rb(x, 0.12, 0, 0.04, 0.05, d, 0.01);
  }
  k.rb(0, 0.42, 0, w, 0.07, d, 0.015);
  k.rb(0, 0.3, d / 2 - 0.03, w - 0.06, 0.16, 0.03, 0.01);
  // back panel with pointed head
  const pw = w - 0.07, ph = bh - 0.45;
  k.tf(0, 0.45, -d / 2, 0, () => {
    const out = opening(pw, ph + (o.peak ?? 0.25), o.kind || 'rise', o.kind === 'tudor' ? 0.2 : pw * 0.7, 8);
    k.slab(out, -0.025, 0.015, { back: true });
    k.archMould(offset2(out, -0.06), PROF.roll(0.45), 0.015);
    if (o.crest) { k.keep(() => { k.m('gilt'); k.tf(0, ph - 0.12, 0.02, 0, () => { k.tbar(circleCW(0, 0, 0.13, 20), 0.025, 0.025, 0, { loop: true }); k.tbar(foil(0, 0, 0.11, 4, 0.35, 5), 0.018, 0.02, 0, { loop: true }); }); }); }
    else cusps(k, 0, ph + (o.peak ?? 0.25) - pw * 0.7, pw - 0.12, pw * 0.6, 0.025, 0.03, 0.015);
    k.m(o.seatMat || 'velvet', c); k.soft(0, ph * 0.36, 0.04, pw - 0.16, ph * 0.62, 0.06, 0.025, 0.015, { sub: 2 });
  });
  k.m(o.seatMat || 'velvet', c); k.soft(0, 0.49, 0.02, w - 0.08, 0.08, d - 0.06, 0.03, 0.015, { sub: 2 });
  k.mark('seat', 0, 0, 0.03, { seat: 'chair', h: 0.53 });
  if (o.col !== false) k.mark('col', 0, 0, 0, { sx: w, sy: 1.2, sz: d });
}
export function bench(k, L = 1.6, o = {}) {
  const h = o.h || 0.45, d = o.d || 0.36;
  k.m(o.wood || 'oak', o.tint || 1); k.jitterUV();
  k.rb(0, h - 0.025, 0, L, 0.05, d, 0.012);
  const n = Math.max(2, Math.round(L / 1.8) + 1);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 0.2 + ((L - 0.4) * i) / (n - 1);
    k.tf(x, 0, 0, PI / 2, () => k.slab([[-d / 2 + 0.02, 0], [-0.05, 0], [0, 0.08], [0.05, 0], [d / 2 - 0.02, 0], [d / 2 - 0.06, h - 0.05], [-d / 2 + 0.06, h - 0.05]], -0.025, 0.025, { back: true, bevel: 0.008 }));
  }
  k.rb(0, h - 0.1, 0, L - 0.4, 0.08, 0.035, 0.008);
  if (o.seat) { k.m(o.seatMat || 'velvet', T(o.seat)); k.soft(0, h + 0.03, 0, L - 0.1, 0.07, d - 0.04, 0.03, 0.01, { sub: 2 }); }
  if (o.mark !== false) { const m = Math.max(1, Math.floor(L / 0.65)); for (let i = 0; i < m; i++) k.mark('seat', -L / 2 + (L * (i + 0.5)) / m, 0, 0, { seat: 'bench', h }); }
}
export function pouf(k, o = {}) {
  k.m(o.mat || 'velvet', T(o.color || '#8a6a20'));
  k.lathe2(0, 0, 0, [[0.26, 0], [0.32, 0.08], [0.33, 0.22], [0.28, 0.34], [0.15, 0.39], [0, 0.38]], { seg: 20, crease: 85, mod: (a) => 1 + 0.025 * Math.cos(a * 10) });
  k.mark('seat', 0, 0, 0, { seat: 'stool', h: 0.38 });
}
export function floorCushion(k, x, z, o = {}) {
  k.m(o.mat || 'velvet', T(o.color || '#7a1a16'));
  k.tf(x, 0.09, z, o.rot ?? k.R() * 3, () => k.pillow(0, 0, 0, o.s || 0.6, 0.2, o.s || 0.6));
  if (o.mark !== false) k.mark('seat', x, 0, z, { seat: 'floor', h: 0.15, yaw: o.yaw || 0 });
}

// ------------------------------------------------------------------ tables & storage
export function table(k, w = 1.6, d = 0.9, o = {}) {
  const h = o.h || 0.76, wood = o.wood || 'oak';
  k.m(o.top || wood, o.tint || 1); k.jitterUV();
  k.rb(0, h - 0.025, 0, w, 0.05, d, 0.015, 2);
  k.m(wood, (o.tint || 1) * 0.9);
  const ix = w / 2 - 0.1, iz = d / 2 - 0.1;
  for (const s of [-1, 1]) { k.rb(0, h - 0.1, s * iz, w - 0.2, 0.1, 0.03, 0.006); k.rb(s * ix, h - 0.1, 0, 0.03, 0.1, d - 0.2, 0.006); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (lo(k) || o.square) k.rb(sx * ix, (h - 0.05) / 2, sz * iz, 0.07, h - 0.05, 0.07, 0.01);
    else { k.rb(sx * ix, h - 0.11, sz * iz, 0.075, 0.13, 0.075, 0.008); k.turn(sx * ix, 0, sz * iz, 0.04, h - 0.17, TURN.leg, 8); }
  }
  if (o.stretch) { for (const s of [-1, 1]) k.rb(s * ix, 0.15, 0, 0.04, 0.05, d - 0.2, 0.008); k.rb(0, 0.15, 0, w - 0.2, 0.05, 0.05, 0.008); }
  if (o.cloth) { k.m(o.clothMat || 'cloth', T(o.cloth)); tableCloth(k, w, d, h, o.drop || 0.25); }
  if (o.col !== false) k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}
export function tableCloth(k, w, d, h, drop) {
  k.rb(0, h + 0.004, 0, w + 0.01, 0.012, d + 0.01, 0.005);
  const per = 2 * (w + d), n = Math.round(per / 0.08);
  const at = (t) => { let s = t * per; const hw = w / 2 + 0.008, hd = d / 2 + 0.008; if (s < w) return [-hw + s, hd, 0, 1]; s -= w; if (s < d) return [hw, hd - s, 1, 0]; s -= d; if (s < w) return [hw - s, -hd, 0, -1]; s -= w; return [-hw, -hd + s, -1, 0]; };
  k.surf(n, 3, (u, v) => { const [x, z, nx, nz] = at(u); const f = (0.012 + 0.012 * Math.sin(u * per * 28)) * v; return [x + nx * f, h - v * drop, z + nz * f]; }, { wrap: true, face: (p) => [p[0], 0, p[2]], uv: [per, drop] });
}
export function roundTable(k, r = 0.6, o = {}) {
  const h = o.h || 0.74, wood = o.wood || 'walnut';
  k.m(wood, o.tint || 1);
  k.lathe2(0, h - 0.05, 0, [[0, 0], [r - 0.02, 0], [r, 0.015], [r, 0.035], [r - 0.015, 0.05], [0, 0.05]], { seg: 28, crease: 50 });
  k.lathe2(0, h - 0.13, 0, [[r * 0.8, 0], [r * 0.82, 0.08]], { seg: 20 });
  k.turn(0, 0.1, 0, Math.max(0.05, r * 0.13), h - 0.15, TURN.baluster, 12);
  const n = r > 0.5 ? 4 : 3;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a); k.sweep(PROF.rect(0.06, 0.06, 0.3), bez([0, 0.2, 0], [c * r * 0.3, 0.2, s * r * 0.3], [c * r * 0.5, 0.03, s * r * 0.5], [c * r * 0.75, 0.03, s * r * 0.75], 6), { closed: true, caps: true, crease: 70, scale: (t) => 1.2 - t * 0.5 }); }
  if (o.cloth) { k.m(o.clothMat || 'cloth', T(o.cloth)); const dr = o.drop || 0.3; k.lathe2(0, h - dr, 0, [[r + 0.05, 0], [r + 0.03, dr * 0.5], [r + 0.012, dr - 0.01], [r, dr + 0.006], [0, dr + 0.006]], { seg: 40, crease: 80, mod: (a, t, i) => (i < 2 ? 1 + 0.03 * Math.sin(a * 14) * (1 - i * 0.5) : 1) }); }
  if (o.col !== false) k.mark('cyl', 0, 0, 0, { r, h });
  return h;
}
export function desk(k, o = {}) {
  const w = o.w || 1.5, d = o.d || 0.75, h = o.h || 0.78, wood = o.wood || 'walnut';
  k.m(wood); k.jitterUV();
  k.rb(0, h - 0.02, 0, w, 0.04, d, 0.012, 2);
  k.rb(0, h - 0.05, 0, w - 0.04, 0.025, d - 0.04, 0.008);
  if (o.leather !== false) { k.m('leather_green'); k.rb(0, h - 0.0015, 0, w - 0.24, 0.004, d - 0.2, 0.001); k.m(wood); }
  const pw = 0.42;
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - pw / 2 - 0.04);
    k.rb(x, (h - 0.05) / 2 + 0.03, 0, pw, h - 0.11, d - 0.08, 0.01);
    k.rb(x, 0.04, 0, pw + 0.03, 0.08, d - 0.05, 0.012);
    for (let i = 0; i < 3; i++) {
      const y = 0.2 + i * ((h - 0.2) / 3);
      k.m(wood, 1.1 > 1 ? 1 : 1); k.rb(x, y, d / 2 - 0.035, pw - 0.06, (h - 0.2) / 3 - 0.03, 0.025, 0.008);
      k.m('brass'); k.tf(x, y, d / 2 - 0.02, [PI / 2, 0, 0], () => { k.cyl(0, 0, 0, 0.022, 0.02, 0.006, 10); k.ball(0, 0.018, 0, 0.012, 1, 8); });
    }
    k.m(wood);
  }
  k.rb(0, h - 0.1, d / 2 - 0.05, w - 2 * pw - 0.1, 0.08, 0.03, 0.008);
  k.rb(0, h * 0.55, -d / 2 + 0.06, w - 2 * pw - 0.08, h * 0.7, 0.025, 0.005);
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}
export function bookcase(k, w = 1.6, h = 2.4, o = {}) {
  const d = o.d || 0.36, wood = o.wood || 'oak_dark';
  k.m(wood, o.tint || 1); k.jitterUV();
  // back at z=0, front at z=d
  for (const s of [-1, 1]) k.rb(s * (w / 2 - 0.025), h / 2, d / 2, 0.05, h, d, 0.01);
  k.keep(() => { k.aoK = 0.6; k.occ(1); k.bx(0, h / 2, 0.012, w - 0.06, h - 0.02, 0.024, 'z'); });
  k.rb(0, 0.06, d / 2 + 0.01, w + 0.03, 0.12, d + 0.02, 0.012);
  k.rb(0, h + 0.03, d / 2 + 0.02, w + 0.08, 0.06, d + 0.05, 0.015);
  k.rb(0, h + 0.09, d / 2 + 0.035, w + 0.14, 0.06, d + 0.08, 0.02);
  const n = o.shelves || Math.max(2, Math.round((h - 0.15) / 0.38)), sh = (h - 0.14) / n;
  const bays = Math.max(1, Math.round(w / 1.1)), bw = (w - 0.1) / bays;
  for (let b = 1; b < bays; b++) k.rb(-w / 2 + 0.05 + b * bw, h / 2, d / 2, 0.04, h - 0.1, d - 0.02, 0.008);
  for (let i = 0; i < n; i++) {
    const y = 0.12 + i * sh;
    k.m(wood, o.tint || 1); if (i) k.rb(0, y, d / 2, w - 0.08, 0.03, d - 0.03, 0.006);
    for (let b = 0; b < bays; b++) {
      const x0 = -w / 2 + 0.05 + b * bw + 0.02;
      if (o.fill) o.fill(k, x0, x0 + bw - 0.04, y + 0.015, d - 0.04, sh - 0.05, i);
      else { k.keep(() => { k.aoK = 0.85; bookRow(k, x0, x0 + bw - 0.04, y + 0.015, d - 0.05, { h: Math.min(0.32, sh - 0.06), d: Math.min(0.24, d - 0.1) }); }); }
    }
  }
  if (o.crown) { k.m(wood); k.tf(0, h + 0.12, d - 0.05, 0, () => { const out = [[-w / 2, 0], ...archHead(w * 0.6, 'seg', 0.25, 6).map(([x, y]) => [x, y + 0.05]), [w / 2, 0]]; k.slab(out, -0.04, 0.02, { bevel: 0.01 }); }); }
  k.mark('col', 0, 0, d / 2, { sx: w, sy: h, sz: d });
}
export function cabinet(k, w = 1.2, h = 0.9, o = {}) {
  const d = o.d || 0.5, wood = o.wood || 'oak';
  k.m(wood, o.tint || 1); k.jitterUV();
  k.rb(0, h / 2 + 0.03, 0, w - 0.04, h - 0.1, d - 0.04, 0.01);
  k.rb(0, h - 0.02, 0, w + 0.03, 0.04, d + 0.03, 0.012);
  k.rb(0, 0.05, 0, w, 0.1, d, 0.012);
  const nd = o.drawers ? 1 : Math.max(1, Math.round(w / 0.5)), rows = o.drawers || 1;
  const cw = (w - 0.1) / nd, ch = (h - 0.2) / rows;
  for (let i = 0; i < nd; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + 0.05 + cw * (i + 0.5), y = 0.13 + ch * (j + 0.5);
    k.m(wood, o.tint || 1); k.rb(x, y, d / 2 - 0.015, cw - 0.03, ch - 0.03, 0.03, 0.01);
    if (!o.drawers) k.rb(x, y, d / 2, cw - 0.16, ch - 0.16, 0.025, 0.012);
    k.m(o.metal || 'brass');
    if (o.drawers) for (const s of [-0.25, 0.25]) k.ball(x + s * cw, y, d / 2 + 0.015, 0.016, 1, 6);
    else k.ball(x + (i % 2 ? -1 : 1) * (cw / 2 - 0.07), y + ch * 0.1, d / 2 + 0.015, 0.016, 1, 6);
  }
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}
export function trunk(k, o = {}) {
  const w = o.w || 0.9, h = 0.42, d = 0.5;
  k.m(o.mat || 'leather', o.mat ? 1 : T(o.color || '#5a3a22')); k.jitterUV();
  k.rb(0, h / 2, 0, w, h, d, 0.02);
  k.tf(0, h, 0, 0, () => k.surf(10, 1, (u, v) => { const a = u * PI; return [(v - 0.5) * w, Math.sin(a) * 0.1, Math.cos(a) * d / 2]; }, { face: [0, 1, 0], uv: [0.6, w] }));
  for (const s of [-1, 1]) k.tf(s * w / 2, h, 0, s * PI / 2, () => k.poly(arc2(0, 0, d / 2, 0, PI, 10, 0.1), 0));
  k.m(o.band || 'oak_dark');
  for (const x of [-0.28, 0.28]) { k.rb(x * w, h / 2, 0, 0.05, h + 0.005, d + 0.012, 0.005); k.surf(10, 1, (u, v) => { const a = u * PI; return [x * w + (v - 0.5) * 0.05, Math.sin(a) * 0.106, Math.cos(a) * (d / 2 + 0.006)]; }, { face: [0, 1, 0] }); }
  k.m('brass'); k.rb(0, h - 0.03, d / 2 + 0.008, 0.07, 0.09, 0.015, 0.005);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rb(sx * (w / 2 - 0.03), 0.035, sz * (d / 2 - 0.03), 0.075, 0.075, 0.075, 0.01);
  if (o.col) k.mark('col', 0, 0, 0, { sx: w, sy: 0.5, sz: d });
}
export function wardrobe(k, o = {}) {
  const w = 1.2, h = 2.1, d = 0.6; cabinet(k, w, h, { d, wood: o.wood || 'oak_dark' });
  k.m(o.wood || 'oak_dark'); k.rb(0, h + 0.06, 0, w + 0.12, 0.1, d + 0.1, 0.02);
}
export function barrel(k, x = 0, y = 0, z = 0, o = {}) {
  const r = o.r || 0.32, h = o.h || 0.9;
  const P = (t) => r * (0.82 + 0.18 * Math.sin(t * PI));
  k.m(o.wood || 'planks', o.tint || 1);
  k.lathe2(x, y, z, [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1].map((t) => [P(t), t * h]), { seg: 16, crease: 60 });
  k.m('oak'); k.disc(x, y + h - 0.03, z, P(1), 16); k.lathe2(x, y + h - 0.03, z, [[P(1) * 0.97, 0], [P(1) * 0.97, 0.03]], { seg: 16, inward: true });
  k.m('iron'); for (const t of [0.1, 0.28, 0.72, 0.9]) k.lathe2(x, y + t * h - 0.025, z, [[P(t - 0.03) + 0.006, 0], [P(t + 0.03) + 0.006, 0.05]], { seg: 16 });
}
export function crate(k, x, y, z, s = 0.6, o = {}) {
  k.tf(x, y, z, o.rot || 0, () => {
    k.m('planks', 0.9); k.rb(0, s / 2, 0, s * 0.96, s * 0.96, s * 0.96, 0.01);
    k.m('oak_old'); const e = s * 0.1, q = s / 2 - e / 2;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { k.rb(a * q, s / 2, b * q, e, s, e, 0.008); k.rb(0, s / 2 + a * q, b * q, s, e, e, 0.008); k.rb(a * q, s / 2 + b * q, 0, e, e, s, 0.008); }
  });
}

// ------------------------------------------------------------------ beds
export function bed(k, o = {}) {
  // head at -z, foot at +z
  const w = o.w || 1.15, L = o.l || 2.1, wood = o.wood || 'oak_dark', ph = o.ph || 2.3, four = o.four !== false;
  const hang = T(o.hang || '#6e1210'), hm = o.hangMat || 'velvet';
  k.m(wood); k.jitterUV();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * w / 2, z = sz * L / 2, top = four ? ph : sz < 0 ? 1.15 : 0.7;
    k.rb(x, 0.3, z, 0.09, 0.6, 0.09, 0.012);
    if (lo(k)) k.bx(x, (top + 0.6) / 2, z, 0.06, top - 0.6, 0.06); else k.turn(x, 0.6, z, 0.042, top - 0.6, TURN.post, 8);
    if (!four || o.finial) k.turn(x, top, z, 0.045, 0.16, TURN.finial, 8);
  }
  for (const s of [-1, 1]) { k.rb(s * w / 2, 0.3, 0, 0.05, 0.16, L, 0.01); k.rb(0, 0.3, s * L / 2, w, 0.16, 0.05, 0.01); }
  // headboard
  k.tf(0, 0.38, -L / 2, 0, () => {
    const out = o.arched === false ? [[-w / 2, 0], [-w / 2, 0.8], [w / 2, 0.8], [w / 2, 0]] : [[-w / 2 + 0.04, 0], ...archHead(w - 0.08, 'seg', 0.22, 6).map(([x, y]) => [x, y + 0.75]), [w / 2 - 0.04, 0]];
    k.slab(out, -0.02, 0.02, { back: true, bevel: 0.01 });
    if (!lo(k)) for (let i = -1; i <= 1; i++) k.rb(i * w * 0.29, 0.42, 0.025, w * 0.24, 0.5, 0.02, 0.01);
  });
  if (!four) k.rb(0, 0.55, L / 2, w, 0.25, 0.04, 0.012);
  // mattress & bedding
  k.m('linen'); k.soft(0, 0.45, 0, w - 0.1, 0.18, L - 0.1, 0.07, 0.005, { sub: 2, seg: 1 });
  const bm = o.blanket || 'velvet', bc = T(o.blanketColor || (o.blanket ? null : '#7a1612'));
  k.m(bm, bc); k.jitterUV();
  const seed = k.R() * 10;
  // cover draped over mattress
  k.surf(lo(k) ? 8 : 16, lo(k) ? 6 : 14, (u, v) => {
    const z = lerp(-L / 2 + 0.55, L / 2 + 0.02, v), q = u * 2 - 1, aq = Math.abs(q);
    const edge = 0.72; let x, y;
    const wr = (noise2(u * 5 + seed, v * 6, 3) * 0.012 + Math.sin(v * 9 + u * 4 + seed) * 0.005);
    if (aq < edge) { x = (q / edge) * (w / 2 - 0.02); y = 0.585 + wr + 0.02 * (1 - (aq / edge) ** 2); }
    else { const t = (aq - edge) / (1 - edge); x = Math.sign(q) * (w / 2 - 0.02 + 0.05 * Math.sin(Math.min(1, t * 3) * PI / 2) + 0.012 * Math.sin(v * 30)); y = 0.585 - t * 0.36; }
    let zz = z; if (v > 0.9) { const t = (v - 0.9) / 0.1; y -= t * t * 0.25; zz = z + 0.03 * t - 0.1 * t * 0 ; }
    return [x, y, Math.min(zz, L / 2 + 0.05)];
  }, { face: [0, 1, 0], uv: o.uv1 ? [1, 1.4] : [w * 1.6, L], pen: (u, v) => k.occ(1 - 0.3 * smoothstep(0.75, 1, Math.abs(u * 2 - 1))) });
  k.m('linen'); k.tf(0, 0.6, -L / 2 + 0.6, 0, () => k.soft(0, 0, 0, w - 0.04, 0.06, 0.22, 0.03, 0.01, { sub: 2, seg: 1 }));
  for (const s of w > 1.3 ? [-1, 1] : [0]) k.tf(s * w * 0.24, 0.66, -L / 2 + 0.3, [0.35, (k.R() - 0.5) * 0.2, 0], () => k.pillow(0, 0, 0, w > 1.3 ? w * 0.44 : w * 0.68, 0.17, 0.42));
  if (o.throw) { k.m(o.throw, T(o.throwColor)); k.soft(0, 0.615, L / 2 - 0.4, w + 0.06, 0.05, 0.45, 0.02, 0.01, { sub: 2, seg: 1 }); }
  if (four) {
    k.m(wood);
    for (const s of [-1, 1]) { k.rb(s * w / 2, ph, 0, 0.05, 0.07, L + 0.05, 0.01); k.rb(0, ph, s * L / 2, w + 0.05, 0.07, 0.05, 0.01); }
    k.m(hm, hang);
    k.rectXZ(-w / 2, -L / 2, w / 2, L / 2, ph + 0.02, -1); k.rectXZ(-w / 2, -L / 2, w / 2, L / 2, ph + 0.03, 1);
    // valance
    const val = (len, x, z, yaw) => k.tf(x, ph - 0.3, z, yaw, () => {
      k.m(hm, hang); k.drape(len, 0.36, { folds: Math.round(len * 7), amp: 0.012, nv: 2, res: 3, hem: (u) => -0.05 * Math.abs(Math.sin(u * PI * Math.round(len * 2.5))) });
      if (o.trim && !lo(k)) { k.m('cloth', T(o.trim)); k.bx(0, 0.33, 0.0, len, 0.035, 0.04); }
    });
    val(L + 0.08, w / 2 + 0.04, 0, PI / 2); val(L + 0.08, -w / 2 - 0.04, 0, -PI / 2); val(w + 0.08, 0, L / 2 + 0.04, 0); val(w + 0.08, 0, -L / 2 - 0.04, PI);
    k.m(hm, hang.map((c) => c * 0.85));
    k.tf(0, 0.4, -L / 2 - 0.01, 0, () => k.drape(w, ph - 0.4, { folds: 7, amp: 0.03, nv: 3, res: 3 }));
    k.m(hm, hang);
    const closed = o.closed || 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const len = closed ? L / 2 : 0.75;
      k.tf(sx * (w / 2 + 0.03), 0.12, sz * (L / 2 - len / 2 + 0.02) , sx * PI / 2, () => {
        const dir = -sx * sz; // local x sign pointing toward the post
        if (closed) k.drape(len, ph - 0.15, { folds: 6, amp: 0.04, nv: 4, res: 3 });
        else k.drape(len, ph - 0.15, { folds: 5, amp: 0.035, nv: 8, res: 3, gather: (v) => 0.28 + 0.72 * Math.pow(Math.abs(v - 0.42) / 0.58, 1.3) * (v < 0.42 ? 0.75 : 1), shift: (v) => dir * len * 0.5 * (1 - (0.28 + 0.72 * Math.pow(Math.abs(v - 0.42) / 0.58, 1.3) * (v < 0.42 ? 0.75 : 1))) });
      });
      if (!closed && !lo(k)) { k.keep(() => { k.m('cloth', T(o.trim || '#b08a40')); k.torus(sx * (w / 2 + 0.03), 0.12 + (ph - 0.15) * 0.42, sz * (L / 2 - 0.1), 0.09, 0.018, 10, 4); }); }
    }
  }
  k.mark('seat', 0, 0, 0.05, { seat: 'bed', h: 0.6 });
  k.mark('col', 0, 0, 0, { sx: w + 0.1, sy: 0.6, sz: L + 0.1 });
}

// ------------------------------------------------------------------ soft furnishing & wall decor
export function rug(k, x, z, w, d, mat = 'art_rug_red', rot = 0, o = {}) {
  k.tf(x, o.y || 0, z, rot, () => {
    k.m(mat, o.tint || 1);
    const y = 0.012, art = mat.startsWith('art_');
    const swap = w > d && art && false;
    k.surf(4, 4, (u, v) => [(u - 0.5) * w, y + 0.002 * Math.sin(u * 9 + v * 7), (0.5 - v) * d], { face: [0, 1, 0], raw: art, uv: art ? [1, 1] : [w, d] });
    void swap;
    k.m('cloth', T(o.edge || '#3a2420'));
    k.bx(0, y / 2, 0, w, y, d, 'yY');
    if (o.fringe !== false && !lo(k)) { k.m('linen', 0.7); for (const s of [-1, 1]) for (let i = 0; i < w / 0.03; i++) { const fx = -w / 2 + 0.02 + i * 0.03; if (fx > w / 2 - 0.02) break; k.face([fx, 0.004, s * d / 2], [fx + 0.012, 0.004, s * d / 2], [fx + 0.014, 0.003, s * (d / 2 + 0.06)], [fx + 0.002, 0.003, s * (d / 2 + 0.06)], [0, 1, 0]); } }
  });
}
export function roundRug(k, x, z, r, mat = 'art_rug_round_red', o = {}) {
  k.m(mat, o.tint || 1);
  const seg = o.seg || 48, y = (o.y || 0) + 0.012, art = mat.startsWith('art_');
  const c = k.vertex(x, y, z, 0, 1, 0, art ? 0.5 : 0, art ? 0.5 : 0), a0 = k.vcount;
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, cx = Math.cos(a), cz = Math.sin(a); k.vertex(x + cx * r, y, z + cz * r, 0, 1, 0, art ? 0.5 + cx * 0.495 : cx * r, art ? 0.5 - cz * 0.495 : cz * r); }
  for (let i = 0; i < seg; i++) k.t(c, a0 + i, a0 + i + 1);
  k.m('cloth', 0.1); k.lathe2(x, y - 0.012, z, [[r, 0], [r, 0.012]], { seg, fixed: true });
}
/** Hanging banner with swallowtail or pointed foot. Origin at top centre. */
export function banner(k, w, h, mat, o = {}) {
  const tail = o.tail ?? 'v', amp = o.amp ?? w * 0.025;
  k.m(mat, o.tint || 1);
  const nu = o.nu || 12, nv = o.nv || 16, seed = o.seed ?? k.R() * 10;
  const foot = (u) => { const q = Math.abs(u - 0.5) * 2; return tail === 'v' ? q * w * 0.45 : tail === 'swallow' ? (1 - q) * w * 0.5 : tail === 'round' ? (1 - Math.sqrt(Math.max(0, 1 - q * q))) * w * 0.5 : 0; };
  const F = (u, v) => { const yb = foot(u); const y = -h + yb + (h - yb) * v; const t = -y / h; return [(u - 0.5) * w, y, (Math.sin(u * PI * (o.folds || 5) + seed + t * 1.5) * amp + Math.sin(t * 5 + seed) * amp * 0.8) * (0.25 + t)]; };
  for (const s of [1, -1]) k.surf(nu, nv, (u, v) => { const p = F(u, v); return [p[0], p[1], p[2] + s * 0.004]; }, { face: [0, 0, s], raw: true, uv: (u, v, p) => [s > 0 ? u : 1 - u, 1 + p[1] / h], pen: (u, v, p) => { k.sway((o.sway ?? 1) * Math.pow(-p[1] / h, 1.6)); k.occ(0.8 + 0.2 * Math.sin(u * PI * (o.folds || 5) + seed)); } });
  if (o.rod !== false) {
    k.m(o.rodMat || 'iron'); const r = Math.max(0.015, w * 0.014);
    k.rod([-w / 2 - w * 0.08, 0.01, 0], [w / 2 + w * 0.08, 0.01, 0], r, 6);
    k.m('gold_old'); for (const s of [-1, 1]) k.ball(s * (w / 2 + w * 0.09), 0.01, 0, r * 2.4, 1, 8);
  }
}
export function tapestry(k, w, h, mat, o = {}) { // origin bottom centre on wall
  k.tf(0, 0, o.z ?? 0.06, 0, () => {
    k.m(mat, o.tint || 1);
    k.drape(w, h, { uv01: true, folds: Math.max(3, Math.round(w * 2.2)), amp: o.amp ?? 0.018, nv: 6, both: false, sway: o.sway || 0, res: 5 });
    k.m(o.rodMat || 'brass'); k.rod([-w / 2 - 0.1, h + 0.02, 0], [w / 2 + 0.1, h + 0.02, 0], 0.018, 6);
    for (const s of [-1, 1]) { k.ball(s * (w / 2 + 0.12), h + 0.02, 0, 0.035, 1, 8); k.rod([s * w * 0.4, h + 0.02, 0], [s * w * 0.4, h + 0.02, -0.07], 0.012, 4); }
  });
}
export function painting(k, w, h, mat, o = {}) { // centre at origin on wall
  const f = o.frame || Math.max(0.05, Math.min(w, h) * 0.09);
  k.m(mat); const a = k.vertex(-w / 2, -h / 2, 0.03, 0, 0, 1, 0, 0); k.vertex(w / 2, -h / 2, 0.03, 0, 0, 1, 1, 0); k.vertex(w / 2, h / 2, 0.03, 0, 0, 1, 1, 1); k.vertex(-w / 2, h / 2, 0.03, 0, 0, 1, 0, 1); k.q(a, a + 1, a + 2, a + 3);
  k.m(o.frameMat || 'gilt');
  const rect = [[-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2]];
  // start mid-edge for clean mitres
  const loop = [[0, -h / 2], rect[0], rect[1], rect[2], rect[3]];
  k.mould(loop, [[-0.005, 0.02], [0, 0.05], [f * 0.25, 0.065], [f * 0.4, 0.05], [f * 0.7, 0.085], [f, 0.07], [f * 1.05, 0]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 50 });
}
export function curtains(k, w, h, o = {}) { // pair of curtains framing an opening; origin bottom centre
  const c = T(o.color || '#6a1414'), cw = o.cw || Math.max(0.5, w * 0.4);
  for (const s of [-1, 1]) {
    k.m(o.mat || 'velvet', c);
    k.tf(s * (w / 2 + cw * 0.15), 0, o.z ?? 0.15, 0, () => {
      const g = (v) => (o.open === false ? 1 : 0.45 + 0.55 * Math.pow(saturate(Math.abs(v - 0.38) / 0.62), 0.8) + (v < 0.38 ? 0.1 : 0));
      k.drape(cw * 1.3, h, { folds: 6, amp: 0.05, nv: 10, gather: g, shift: (v) => s * cw * 0.65 * (1 - g(v)), sway: o.sway ?? 0.3 });
      if (o.open !== false) { k.m('cloth', T(o.tie || '#b08a40')); k.torus(s * cw * 0.65 * 0.55, h * 0.38, 0, cw * 0.3, 0.02, 12, 4, { sz: 0.6 }); }
    });
  }
  k.m(o.rodMat || 'brass'); k.rod([-w / 2 - cw, h + 0.03, o.z ?? 0.15], [w / 2 + cw, h + 0.03, o.z ?? 0.15], 0.02, 6);
  for (const s of [-1, 1]) k.ball(s * (w / 2 + cw + 0.03), h + 0.03, o.z ?? 0.15, 0.045, 1, 8);
  if (o.pelmet) { k.m(o.mat || 'velvet', c); k.tf(0, h - 0.3, (o.z ?? 0.15) + 0.1, 0, () => k.drape(w + cw * 2, 0.42, { folds: 14, amp: 0.02, nv: 2, hem: (u) => 0.12 * Math.abs(Math.sin(u * PI * 4)) })); }
}
export function shield(k, s, mat, o = {}) {
  const w = 0.6 * s, h = 0.75 * s;
  const out = [[-w / 2, h / 2], [w / 2, h / 2], ...qbez([w / 2, 0], [w / 2, -h * 0.32], [0, -h / 2], 6), ...qbez([0, -h / 2], [-w / 2, -h * 0.32], [-w / 2, 0], 6).slice(1)];
  k.m(o.rim || 'iron'); k.slab(out, 0, 0.04 * s, { bevel: 0.01 });
  k.m(mat); const inner = out.map(([x, y]) => [x * 0.88, y * 0.9]);
  const from = k.vcount; k.uvOff = [0, 0];
  k.poly(inner, 0.045 * s, 1, (p) => [p[0] / w + 0.5, p[1] / h + 0.5]); void from;
}

// ------------------------------------------------------------------ fireplace
/** Fireplace against a wall; origin at floor centre on the wall plane, projecting +z. */
export function fireplace(k, o = {}) {
  const w = o.w || 1.6, h = o.h || 1.2, d = o.d || 0.7, st = o.stone || 'trim', jamb = o.jamb || Math.max(0.3, w * 0.22);
  const W = w + jamb * 2, top = h + (o.lintel || Math.max(0.45, h * 0.4)), H = o.H || 4;
  const kind = o.kind || 'tudor', rise = kind === 'round' ? w / 2 : kind === 'flat' ? 0 : kind === 'seg' ? w * 0.18 : kind === 'tudor' ? w * 0.28 : w * 0.6;
  const out = opening(w, h, kind, rise, 8);
  // hearth
  k.m(o.hearth || 'flag_dark'); k.rb(0, 0.04, d / 2 + 0.25, W + 0.5, 0.08, d + 0.5, 0.02);
  // surround body
  k.m(st, o.tint || 1);
  k.wall(-W / 2, 0, W / 2, top, [{ pts: out.map(([x, y]) => [x, y || -0.01]) }], { z: d });
  for (const s of [-1, 1]) k.rectZY(0, 0, d, top, s * W / 2, s);
  k.rectXZ(-W / 2, 0, W / 2, d, top);
  // firebox
  k.keep(() => {
    const back = out.map(([x, y]) => [x * 0.8, y * 0.95]);
    k.m('soot'); k.reveal(out, d, back, 0.08, { aoA: 0.8, aoB: 0.5 });
    k.occ(0.5); k.poly(back, 0.08);
    k.m('soot', 0.5); k.rb(0, h * 0.4, 0.1, w * 0.5, h * 0.55, 0.03, 0.01);
  });
  // moulding
  const ms = clamp(w / 1.6, 0.6, 2.2);
  k.m(o.trimMat || st, o.tint || 1);
  const mw = Math.min(jamb * 0.55, (top - h) * 0.6);
  if (kind !== 'flat') k.archMould(out, o.rich ? PROF.arch(mw / 0.58) : PROF.archSimple(mw / 0.3), d);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + mw + (jamb - mw) * 0.5);
    if (o.plain) k.rb(x, (top - 0.1) / 2, d + 0.03, jamb * 0.5, top - 0.1, 0.08, 0.02);
    else {
      const cr = Math.min(jamb * 0.2, (jamb - mw) * 0.45 + 0.02);
      k.rb(x, 0.12 * ms, d + 0.04, cr * 3, 0.24 * ms, 0.14 * ms + 0.04, 0.02);
      k.cyl(x, 0.24 * ms, d + 0.06, cr, cr * 0.92, top - 0.56 * ms, 10, 0);
      k.lathe2(x, top - 0.34 * ms, d + 0.06, [[cr * 0.92, 0], [cr * 1.2, 0.04 * ms], [cr * 1.5, 0.14 * ms], [cr * 1.5, 0.2 * ms]], { seg: 10 });
    }
  }
  // mantel shelf
  k.m(o.mantel || o.trimMat || st);
  k.course(-W / 2 - 0.05, W / 2 + 0.05, top - 0.16 * ms, PROF.cornice(0.4 * ms), d);
  k.rb(0, top + 0.06 * ms, d / 2 + 0.08 * ms, W + 0.3 * ms, 0.1 * ms, d + 0.2 * ms, 0.025);
  if (o.frieze !== false && !o.plain) { k.keep(() => { k.m(o.frieze || (st.includes('dark') ? 'carved_dark' : st.startsWith('oak') || st === 'honey' || st === 'walnut' ? 'carved_wood' : 'carved')); const fh = top - h - mw - 0.16 * ms; if (fh > 0.08) k.rb(0, h + mw + 0.02 + fh / 2, d + 0.01, w * 0.9, fh, 0.03, 0.008); }); }
  // chimney breast
  if (H > top + 0.2) {
    k.m(o.breast || 'stone', o.breastTint || 1);
    const bw = o.hood ? W : W - 0.1, bd = d * (o.breastD ?? 0.7), y0 = top + 0.1 * ms;
    if (o.hood) {
      const y1 = Math.min(H, y0 + (o.hoodH || w * 1.1)), tw = W * 0.55, td = bd * 0.7;
      k.face([-bw / 2, y0, d], [bw / 2, y0, d], [tw / 2, y1, td], [-tw / 2, y1, td], [0, 0.3, 1]);
      for (const s of [-1, 1]) k.face([s * bw / 2, y0, d], [s * bw / 2, y0, 0], [s * tw / 2, y1, 0], [s * tw / 2, y1, td], [s, 0.3, 0]);
      if (H > y1) k.bx(0, (y1 + H) / 2, td / 2, tw, H - y1, td, 'zyY');
      k.m(o.trimMat || st); k.rb(0, y1, td / 2, tw + 0.12, 0.14 * ms, td + 0.12, 0.02);
    } else {
      k.bx(0, (y0 + H) / 2, bd / 2, bw, H - y0, bd, 'zyY');
    }
  }
  fireLogs(k, 0, 0.08, d * 0.5, w * 0.62, o);
  k.mark('fire', 0, 0.16, d * 0.5, { w: w * 0.7, h: Math.min(h * 0.85, o.fireH || h * 0.8), d: d * 0.5, light: o.light ?? 14 + w * 6, r: o.r || 9 + w * 2, off: d * 0.5 + 0.8, color: o.fireColor, lc: o.lc });
  k.mark('col', 0, 0, d / 2, { sx: W, sy: Math.max(top, 2), sz: d });
  return { W, top: top + 0.11 * ms, d, mantelZ: d * 0.75 };
}
export function fireLogs(k, x, y, z, w, o = {}) {
  const s = clamp(w / 1.0, 0.6, 2.5);
  k.keep(() => {
    k.m('iron');
    for (const e of [-1, 1]) { k.rb(x + e * w * 0.4, y + 0.08 * s, z, 0.04, 0.04, 0.45 * s, 0.01); k.rb(x + e * w * 0.4, y + 0.18 * s, z + 0.24 * s, 0.04, 0.36 * s, 0.04, 0.01); k.m('brass'); k.ball(x + e * w * 0.4, y + 0.39 * s, z + 0.24 * s, 0.04 * s, 1, 8); k.m('iron'); }
    for (let i = 0; i < 5; i++) k.rod([x - w * 0.4 + (i * w * 0.8) / 4, y + 0.1 * s, z - 0.18 * s], [x - w * 0.4 + (i * w * 0.8) / 4, y + 0.1 * s, z + 0.18 * s], 0.012, 4);
    k.m('coal');
    k.surf(10, 6, (u, v) => { const q = Math.sin(u * PI) * Math.sin(v * PI); return [x + (u - 0.5) * w * 0.95, y + 0.005 + q * 0.1 * s + noise2(u * 6, v * 4, 2) * 0.02 * q, z + (v - 0.5) * 0.42 * s]; }, { face: [0, 1, 0], uv: [w, 0.5 * s], pen: (u, v) => k.dirt(0.05 + 0.8 * Math.sin(u * PI) * Math.sin(v * PI)) });
    const logs = [[-0.1, 0.17, 0.05, 0.1], [0.08, 0.17, -0.1, -0.12], [0, 0.29, -0.02, 0.35], [0.02, 0.27, 0.06, -0.5]];
    logs.forEach(([lx, ly, lz, a], i) => {
      const L = w * (i > 1 ? 0.36 : 0.45), c = Math.cos(a) * L, d = Math.sin(a) * L * 0.6, r = 0.065 * s;
      k.m('ember'); k.pipe([[x + lx - c, y + ly * s, z + lz - d], [x + lx, y + ly * s + 0.01, z + lz], [x + lx + c, y + ly * s + (i > 1 ? 0.05 : 0), z + lz + d]], (t) => r * (1 - t * 0.15), 7, { caps: true, pen: (t) => k.dirt(0.15 + 0.7 * Math.sin(t * PI)) });
    });
  });
}

// ------------------------------------------------------------------ scholarly instruments & curios
export function globe(k, o = {}) {
  const r = o.r || 0.3, h = o.h || 1.0;
  k.m(o.wood || 'walnut');
  k.torus(0, h, 0, r * 1.25, 0.035, 28, 6, { sy: 0.5 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.turn(Math.cos(a) * r * 1.2, 0, Math.sin(a) * r * 1.2, 0.035, h, TURN.leg, 8); k.rod([0, 0.25, 0], [Math.cos(a) * r * 1.2, 0.25, Math.sin(a) * r * 1.2], 0.015, 5); }
  k.tf(0, h, 0, [0, 0.5, 0.41], () => {
    k.m(o.mat || 'art_globe');
    k.surf(24, 14, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI; return [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, -Math.sin(a) * Math.cos(b) * r]; }, { wrap: true, raw: true, face: (p) => p });
    k.m('brass'); k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, r * 1.08, 0.012, 28, 4)); k.rod([0, -r * 1.15, 0], [0, r * 1.15, 0], 0.008, 4);
  });
  k.mark('cyl', 0, 0, 0, { r: r * 1.3, h: h + r });
}
export function armillary(k, x, y, z, r = 0.3, o = {}) {
  k.m(o.mat || 'brass');
  const t = r * 0.025;
  const rings = [[0, 0, 0], [PI / 2, 0, 0], [PI / 2, PI / 2, 0], [0.41, 0.3, 0], [1.1, 1.0, 0.3]];
  rings.forEach((rot, i) => k.tf(x, y, z, rot, () => k.lathe2(0, -t * 1.5, 0, i === 3 || i === 0 ? [[r, -t], [r, t * 4], [r - t, t * 4], [r - t, -t], [r, -t]] : [[r * 0.97, 0], [r, t], [r * 0.97, t * 2.5], [r * 0.95, t], [r * 0.97, 0]], { seg: o.seg || 36, crease: 40 })));
  k.tf(x, y, z, [0, 0, 0.41], () => { k.rod([0, -r * 1.15, 0], [0, r * 1.15, 0], t * 0.6, 5); for (const s of [-1, 1]) k.torus(0, s * r * 0.6, 0, r * 0.78, t * 0.6, 28, 4); });
  k.m('gold'); k.ball(x, y, z, r * 0.16, 1, 12);
}
export function armillaryStand(k, o = {}) {
  const r = o.r || 0.4, h = o.h || 1.0;
  k.m(o.mat || 'bronze'); k.turn(0, 0, 0, 0.07, h, [[3, 0], [3, 0.04], [1.5, 0.1], [0.8, 0.2], [1.2, 0.4], [0.6, 0.6], [0.5, 0.9], [1, 1]], 12);
  armillary(k, 0, h + r * 1.05, 0, r, o);
  k.mark('cyl', 0, 0, 0, { r: r, h: h + r * 2 });
}
export function telescope(k, o = {}) {
  k.m('walnut');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], [0, 1.25, 0], 0.022, 6, 0.028); }
  k.m('brass'); k.cyl(0, 1.2, 0, 0.05, 0.04, 0.15, 10);
  k.tf(0, 1.42, 0, [PI / 2 - 0.5, 0, 0], () => {
    k.lathe2(0, -0.6, 0, [[0, 0], [0.025, 0], [0.025, 0.15], [0.045, 0.16], [0.05, 0.5], [0.062, 0.51], [0.07, 1.2], [0.085, 1.21], [0.085, 1.35], [0.075, 1.35], [0.075, 1.3]], { seg: 14 });
    k.m('leather_brown'); k.cyl(0, -0.05, 0, 0.066, 0.07, 0.5, 14, 0);
    k.m('mirror'); k.disc(0, 0.71, 0, 0.075, 12);
  });
  k.mark('cyl', 0, 0, 0, { r: 0.4, h: 1.5 });
}
export function astrolabe(k, x, y, z, r = 0.15) {
  k.m('brass'); k.cyl(x, y, z, r * 0.5, r * 0.4, 0.02, 12); k.rod([x, y, z], [x, y + 0.08, z], 0.01, 5);
  k.tf(x, y + 0.08 + r, z, [PI / 2, 0, 0], () => { k.cyl(0, -0.006, 0, r, r, 0.012, 24, 3); k.torus(0, 0.008, 0, r * 0.95, 0.008, 24, 4); k.torus(r * 0.2, 0.012, 0, r * 0.55, 0.005, 18, 3); k.tf(0, 0.016, 0, 0.7, () => k.bx(0, 0, 0, r * 1.9, 0.006, 0.012)); });
}
export function hourglass(k, x, y, z, h = 0.25, o = {}) {
  const r = h * 0.3;
  k.m(o.mat || 'walnut'); k.rcyl(x, y, z, r * 1.15, h * 0.07, h * 0.02, 12, true); k.rcyl(x, y + h * 0.93, z, r * 1.15, h * 0.07, h * 0.02, 12, true);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r], h * 0.025, 5); }
  k.m('matte', T(o.sand || '#c8a060')); k.lathe2(x, y + h * 0.08, z, [[r * 0.75, 0], [r * 0.7, h * 0.08], [0, h * 0.25]], { seg: 10 }); k.lathe2(x, y + h * 0.52, z, [[r * 0.05, 0], [r * 0.6, h * 0.15], [0, h * 0.15]], { seg: 10 });
  k.m('glass'); k.lathe2(x, y + h * 0.07, z, [[r * 0.5, 0], [r * 0.85, h * 0.12], [r * 0.7, h * 0.28], [r * 0.08, h * 0.43], [r * 0.7, h * 0.58], [r * 0.85, h * 0.74], [r * 0.5, h * 0.86]], { seg: 12, crease: 80 });
}
export function skull(k, x, y, z, s = 1, yaw = 0) {
  k.tf(x, y, z, yaw, () => {
    k.m('bone');
    k.ell(0, 0.105, -0.01, 0.068, 0.07, 0.085, 12);
    k.ell(0, 0.07, 0.045, 0.052, 0.045, 0.045, 10);
    k.rb(0, 0.035, 0.055, 0.07, 0.03, 0.05, 0.012);
    k.soft(0, 0.012, 0.04, 0.085, 0.022, 0.075, 0.01, 0, { seg: 1, sub: 1 });
    for (const e of [-1, 1]) k.ell(e * 0.05, 0.07, 0.04, 0.014, 0.012, 0.03, 6);
    k.m('black');
    for (const e of [-1, 1]) k.ell(e * 0.024, 0.088, 0.074, 0.017, 0.016, 0.012, 8);
    k.ell(0, 0.062, 0.088, 0.008, 0.013, 0.006, 6);
    k.bx(0, 0.027, 0.079, 0.05, 0.004, 0.006);
  }, s);
}
export function lectern(k, o = {}) {
  k.m(o.wood || 'oak_dark');
  k.lathe2(0, 0, 0, [[0.3, 0], [0.3, 0.06], [0.2, 0.12], [0.08, 0.16]], { seg: 8, flat: true, fixed: true });
  k.turn(0, 0.15, 0, 0.06, 0.9, TURN.post, 10);
  k.tf(0, 1.1, 0, [0.4, 0, 0], () => { k.rb(0, 0, 0, 0.6, 0.04, 0.45, 0.01); k.rb(0, 0.03, 0.22, 0.6, 0.05, 0.03, 0.01); if (o.book !== false) openBook(k, 0, 0.02, 0, { w: 0.24, h: 0.34 }); });
  k.mark('cyl', 0, 0, 0, { r: 0.3, h: 1.2 });
}
export function grandfatherClock(k, o = {}) {
  k.m(o.wood || 'walnut');
  k.rb(0, 0.3, 0, 0.55, 0.6, 0.32, 0.015); k.rb(0, 1.1, 0, 0.42, 1.0, 0.26, 0.012); k.rb(0, 1.85, 0, 0.56, 0.52, 0.32, 0.015); k.rb(0, 2.14, 0, 0.64, 0.07, 0.38, 0.02);
  k.rb(0, 1.1, 0.13, 0.28, 0.8, 0.02, 0.01);
  for (const s of [-1, 1]) { k.turn(s * 0.25, 1.6, 0.16, 0.025, 0.5, TURN.post, 6); k.m('brass'); k.turn(s * 0.25, 2.17, 0, 0.03, 0.14, TURN.finial, 6); k.m(o.wood || 'walnut'); }
  k.m('art_clock'); const c = k.vertex(0, 1.85, 0.165, 0, 0, 1, 0.5, 0.5); for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; k.vertex(Math.cos(a) * 0.19, 1.85 + Math.sin(a) * 0.19, 0.165, 0, 0, 1, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); } for (let i = 0; i < 24; i++) k.t(c, c + 1 + i, c + 2 + i);
  k.m('brass'); k.tf(0, 1.85, 0.165, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.2, 0.015, 24, 4)); k.tf(0, 0.95, 0.145, [PI / 2, 0, 0], () => k.cyl(0, 0, 0, 0.07, 0.07, 0.01, 14)); k.bx(0, 1.2, 0.145, 0.012, 0.45, 0.008);
  k.mark('col', 0, 0, 0, { sx: 0.55, sy: 2.2, sz: 0.35 });
}
export function chessSet(k, x, y, z) {
  k.m('walnut'); k.rb(x, y + 0.012, z, 0.46, 0.024, 0.46, 0.006);
  k.m('art_chess'); const s = 0.2, a = k.vertex(x - s, y + 0.026, z + s, 0, 1, 0, 0, 0); k.vertex(x + s, y + 0.026, z + s, 0, 1, 0, 1, 0); k.vertex(x + s, y + 0.026, z - s, 0, 1, 0, 1, 1); k.vertex(x - s, y + 0.026, z - s, 0, 1, 0, 0, 1); k.q(a, a + 1, a + 2, a + 3);
  for (let i = 0; i < 18; i++) { const w = i % 2; k.m('marble_statue', w ? 1 : 0.12); if (!w) k.m('ebony'); const h = k.R.range(0.04, 0.08); k.turn(x - 0.175 + k.R.int(0, 7) * 0.05, y + 0.026, z + (w ? 1 : -1) * (0.025 + k.R.int(0, 3) * 0.05), 0.016, h, [[1, 0], [1, 0.15], [0.45, 0.4], [0.4, 0.7], [0.7, 0.85], [0, 1]], 6); }
}
export function owlCage(k, x, y, z) {
  k.m('brass'); k.rcyl(x, y, z, 0.2, 0.04, 0.01, 16);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe([[x + c * 0.19, y, z + s * 0.19], [x + c * 0.19, y + 0.4, z + s * 0.19], [x + c * 0.14, y + 0.52, z + s * 0.14], [x, y + 0.58, z]], 0.004, 3); }
  k.torus(x, y + 0.4, z, 0.19, 0.007, 16, 3); k.torus(x, y + 0.2, z, 0.19, 0.006, 16, 3);
  k.m('oak'); k.rod([x - 0.19, y + 0.18, z], [x + 0.19, y + 0.18, z], 0.012, 5);
}
export function broom(k, a, b) {
  const d = v3.norm(v3.sub(b, a));
  k.m('walnut'); k.rod(v3.mad(a, d, 0.4), b, 0.016, 6);
  k.m('wicker', [0.9, 0.75, 0.5]); k.along(a, d, () => k.lathe2(0, 0, 0, [[0, 0.02], [0.09, 0], [0.1, 0.12], [0.06, 0.35], [0.025, 0.48]], { seg: 10, mod: (t) => 1 + 0.08 * Math.sin(t * 9) }));
}
export function ladder(k, h, o = {}) {
  k.m(o.wood || 'oak');
  k.tf(0, 0, 0, [-(o.lean || 0.25), 0, 0], () => { for (const s of [-1, 1]) k.rb(s * 0.22, h / 2, 0, 0.04, h, 0.06, 0.01); for (let y = 0.3; y < h - 0.1; y += 0.3) k.rod([-0.22, y, 0], [0.22, y, 0], 0.016, 6); });
}

// ------------------------------------------------------------------ plants
export function leafBlade(k, p, dir, len, wid, o = {}) {
  const d = v3.norm(dir); let side = v3.cross(d, [0, 1, 0]); if (v3.len(side) < 0.01) side = [1, 0, 0]; side = v3.norm(side);
  const up = v3.cross(side, d), droop = o.droop ?? 0.3, n = o.n || (lo(k) ? 2 : 4);
  const c = o.tint || [1, 1, 1];
  k.surf(2, n, (u, v) => {
    const q = u * 2 - 1, w = wid * (o.shape === 'strap' ? (1 - v * v * 0.9) : Math.pow(Math.sin(Math.min(1, v) * PI * 0.96 + 0.06), 0.8)) * 0.5;
    let P = v3.mad(p, d, len * v); P = v3.mad(P, up, -droop * len * v * v + Math.abs(q) * w * 0.25 - 0); return v3.mad(P, side, q * w);
  }, { face: up, uv: [wid, len], pen: (u, v) => { k.user(u * 2 - 1, v * 0.8 + (o.v || 0)); k.c(c[0], c[1], c[2]); k.occ(0.6 + 0.4 * v); if (o.sway) k.sway(o.sway * v); } });
}
export function pot(k, x, y, z, r = 0.18, o = {}) {
  const h = r * (o.hk || 1.1);
  k.m(o.mat || 'terracotta', o.color ? T(o.color) : 1);
  k.lathe2(x, y, z, [[0, 0], [r * 0.65, 0], [r * 0.7, h * 0.05], [r * 0.92, h * 0.8], [r * 1.05, h * 0.82], [r * 1.05, h], [r * 0.93, h], [r * 0.9, h * 0.88]], { seg: 14, crease: 50 });
  k.m('soil'); k.disc(x, y + h * 0.9, z, r * 0.92, 12);
  return y + h * 0.9;
}
export function plant(k, x, y, z, o = {}) {
  const R = k.R, kind = o.kind || 'fern', s = o.s || 1, r = (o.r || 0.16) * s;
  const top = o.noPot ? y : pot(k, x, y, z, r, o);
  const base = [x, top, z], g = () => { const v = R.range(0.75, 1.1); return [Math.min(1, v * R.range(0.85, 1.1)), Math.min(1, v), Math.min(1, v * 0.85)]; };
  k.keep(() => {
    k.m('leaf');
    const q = lo(k) ? 0.5 : 1;
    if (kind === 'fern') {
      const n = Math.round(14 * q);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + R(), up = R.range(0.5, 1.3), L = R.range(0.4, 0.65) * s, c = g();
        const d = v3.norm([Math.cos(a), up, Math.sin(a)]), side = v3.norm(v3.cross(d, [0, 1, 0]));
        const P = (t) => [x + d[0] * L * t, top + d[1] * L * t - 0.55 * L * t * t, z + d[2] * L * t];
        const m = lo(k) ? 5 : 9;
        for (let j = 1; j <= m; j++) { const t = j / (m + 1), p = P(t), ll = L * 0.22 * Math.sin(t * PI * 0.9 + 0.2); for (const e of [-1, 1]) leafBlade(k, p, v3.add(v3.scale(side, e), v3.scale(d, 0.6)), ll, ll * (lo(k) ? 0.6 : 0.38), { n: 1, droop: 0.2, tint: c, sway: 0.3 }); }
      }
    } else if (kind === 'broad') {
      const n = Math.round(15 * q);
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + R(), hgt = R.range(0.25, 0.8) * s * (o.tall || 1), out = R.range(0.1, 0.3) * s;
        const e = [x + Math.cos(a) * out, top + hgt, z + Math.sin(a) * out];
        k.m('matte', [0.12, 0.2, 0.06]); k.pipe(qbez(base, [x + Math.cos(a) * out * 0.3, top + hgt * 0.8, z + Math.sin(a) * out * 0.3], e, 4), 0.008 * s, 3);
        k.m('leaf'); leafBlade(k, e, [Math.cos(a), R.range(-0.1, 0.6), Math.sin(a)], R.range(0.25, 0.4) * s, 0.2 * s, { droop: 0.35, tint: g(), sway: 0.3 });
      }
    } else if (kind === 'cactus') {
      k.m('food', [0.16, 0.3, 0.12]);
      const col = (cx, cy, cz, rr, hh) => k.lathe2(cx, cy, cz, [[rr * 0.8, 0], [rr, hh * 0.2], [rr, hh * 0.8], [rr * 0.7, hh * 0.95], [0, hh]], { seg: 16, crease: 80, mod: (a) => 1 + 0.12 * Math.cos(a * 8) });
      if (o.ball || R() < 0.4) col(x, top - 0.02, z, r * 0.8, r * 1.3);
      else { const hh = R.range(0.35, 0.6) * s; col(x, top - 0.02, z, r * 0.4, hh); for (const e of [-1, 1]) { if (R() < 0.3) continue; const yy = top + hh * R.range(0.3, 0.55); k.pipe([[x, yy, z], [x + e * r * 0.7, yy + 0.02, z], [x + e * r * 0.8, yy + 0.1, z]], r * 0.25, 8); col(x + e * r * 0.8, yy + 0.08, z, r * 0.27, hh * 0.35); } k.m('cloth', [0.9, 0.3, 0.35]); k.ball(x, top + hh - 0.01, z, 0.025 * s, 0.7, 6); }
    } else if (kind === 'flower') {
      const n = Math.round(12 * q), fc = T(o.flower || R.pick(['#e8c030', '#e8e0d0', '#d86a30', '#c84a6a']));
      for (let i = 0; i < n; i++) { const a = R() * TAU; leafBlade(k, base, [Math.cos(a), R.range(0.6, 1.6), Math.sin(a)], 0.25 * s, 0.09 * s, { tint: g(), n: 3 }); }
      for (let i = 0; i < 7 * q + 2; i++) {
        const a = R() * TAU, d = R() * r * 1.1, p = [x + Math.cos(a) * d, top + R.range(0.22, 0.38) * s, z + Math.sin(a) * d];
        k.m('matte', [0.1, 0.2, 0.05]); k.rod([x, top, z], p, 0.004, 3);
        k.m('cloth', fc); for (let j = 0; j < 6; j++) { const b = (j / 6) * TAU; k.face(p, [p[0] + Math.cos(b - 0.4) * 0.035 * s, p[1] + 0.01, p[2] + Math.sin(b - 0.4) * 0.035 * s], [p[0] + Math.cos(b) * 0.05 * s, p[1] + 0.015, p[2] + Math.sin(b) * 0.05 * s], [p[0] + Math.cos(b + 0.4) * 0.035 * s, p[1] + 0.01, p[2] + Math.sin(b + 0.4) * 0.035 * s], [0, 1, 0]); }
        k.m('matte', [0.5, 0.3, 0.03]); k.ball(p[0], p[1] + 0.01, p[2], 0.012 * s, 0.7, 5);
      }
    } else if (kind === 'tree') {
      const H = (o.tall || 1.6) * s;
      k.m('bark'); const trunkTop = [x + 0.05, top + H * 0.7, z];
      k.pipe(spline([base, [x - 0.04, top + H * 0.3, z + 0.03], trunkTop], 4), (t) => 0.035 * s * (1 - t * 0.5), 6);
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4, c = [x + Math.cos(a) * 0.3 * s * (i ? 1 : 0), top + H * (0.62 + (i ? R() * 0.25 : 0.38)), z + Math.sin(a) * 0.3 * s * (i ? 1 : 0)];
        k.m('bark'); k.rod([x, top + H * 0.5, z], c, 0.015 * s, 4, 0.008);
        k.m('leaf');
        for (let j = 0; j < 40 * q; j++) { const d = v3.norm([R() - 0.5, R() - 0.3, R() - 0.5]); leafBlade(k, v3.mad(c, d, 0.16 * s * R()), d, 0.24 * s, 0.13 * s, { n: 2, tint: g(), sway: 0.2 }); }
      }
    } else if (kind === 'trail') {
      for (let i = 0; i < 22 * q; i++) { const a = R() * TAU; leafBlade(k, base, [Math.cos(a), R.range(0.3, 1.4), Math.sin(a)], R.range(0.18, 0.3) * s, 0.13 * s, { n: 3, tint: g() }); }
      for (let i = 0; i < (o.vines || 7); i++) { const a = (i / (o.vines || 7)) * TAU + R() * 0.5; vine(k, [x + Math.cos(a) * r, top + 0.03, z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], R.range(0.4, 1.1) * (o.len || 1) * s, s); }
    } else if (kind === 'grass') {
      for (let i = 0; i < 22 * q; i++) { const a = R() * TAU; leafBlade(k, [x + Math.cos(a) * r * 0.4, top, z + Math.sin(a) * r * 0.4], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], R.range(0.4, 0.7) * s, 0.04 * s, { shape: 'strap', droop: 0.4, tint: g(), sway: 0.4 }); }
    }
  });
}
export function vine(k, p, out, L, s = 1) {
  const R = k.R, n = Math.max(3, Math.round(L / 0.09)), ph = R() * 6;
  const P = (t) => [p[0] + out[0] * (0.08 * Math.sin(Math.min(1, t * 4) * 1.57)) + Math.sin(t * 7 + ph) * 0.04, p[1] - L * t + 0.03 * Math.sin(Math.min(1, t * 5) * PI), p[2] + out[2] * (0.08 * Math.sin(Math.min(1, t * 4) * 1.57)) + Math.cos(t * 6 + ph) * 0.04];
  k.keep(() => {
    k.m('matte', [0.1, 0.14, 0.05]); k.pipe(Array.from({ length: 7 }, (_, i) => P(i / 6)), 0.005, 3, { pen: (t) => k.sway(t * 0.6) });
    k.m('leaf');
    for (let i = 0; i < n * 1.5; i++) { const t = (i + 0.5) / (n * 1.5), e = i % 2 ? 1 : -1, v = R.range(0.7, 1), q = s * (1.15 - t * 0.5) * R.range(0.8, 1.2); leafBlade(k, P(t), [out[0] * 0.6 - out[2] * e, -0.6 - R() * 0.5, out[2] * 0.6 + out[0] * e], 0.13 * q, 0.11 * q, { n: 2, tint: [v, v, v * 0.9], sway: t * 0.6, droop: 0.1 }); }
  });
}
export function hangingPlant(k, x, y, z, o = {}) {
  const r = o.r || 0.22;
  k.m(o.mat || 'copper');
  k.lathe2(x, y - r * 0.8, z, [[0, 0], [r * 0.5, r * 0.1], [r * 0.9, r * 0.45], [r, r * 0.8], [r * 1.05, r * 0.85], [r * 0.95, r * 0.85]], { seg: 16, crease: 70 });
  k.m('soil'); k.disc(x, y, z, r * 0.95, 12);
  k.m('iron'); const top = [x, y + 0.6, z];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([x + Math.cos(a) * r, y, z + Math.sin(a) * r], top, 0.005, 3); }
  k.rod(top, [x, y + (o.drop || 1.5), z], 0.007, 3);
  plant(k, x, y, z, { kind: 'trail', noPot: true, r, len: o.len || 1, vines: o.vines || 8 });
}
