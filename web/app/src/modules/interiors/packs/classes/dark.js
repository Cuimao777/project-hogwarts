// Bespoke pieces for Defence Against the Dark Arts: tanks, cages, dummies, detectors, furniture.
import * as C from './common.js';
import { sneakG } from './props.js';
import { bookcase } from './arch.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, rng, opening, shift, archPts, tmpl, put, stampAt, fz, fzn, fy, rail, stile, field, panelling, gothicPanel, ell, limb, bone, spindle, spike, loft, keys, ringV, discV, cylV, hoop, glowDisc, gradPanel, stroke, circ, starPts, glyph, scribble, turned, finial, pinnacle, bracket, sidePrism, frameRect, wrap, gear, chain, hang, tripod, scrollLeg, mul, mix, deep, jit, ease, cue, follow, spriteOn, spriteI, ceilHere, IRON, BRASS, GILT, BONE, DOAK, DOAK2, BRINES, DSPINES } = C;
const STEEL = 'classes_steel', COPPER = 'classes_copper';

// ------------------------------------------------------------------ creatures
/** Grindylow, centred, facing +Z, about 1 m tall at s=1. */
export function grindylow(g, col = [0.4, 0.55, 0.4]) {
  g.m('classes_spec').c(col);
  loft(g, smooth([[0, -0.25, -0.05], [0, -0.05, 0], [0, 0.15, 0.03], [0, 0.25, 0.05]], 3), keys([[0, 0.03, 0.03], [0.3, 0.12, 0.1], [0.7, 0.13, 0.1], [1, 0.06, 0.06]]), { seg: 10, up: [0, 0, 1] });
  ell(g, 0, 0.36, 0.07, 0.15, 0.14, 0.15, 12);
  ell(g, 0, 0.29, 0.15, 0.1, 0.06, 0.09, 8);
  for (const s of [-1, 1]) {
    spike(g, [[s * 0.08, 0.46, 0.05], [s * 0.14, 0.56, 0.02], [s * 0.13, 0.64, -0.04]], 0.03, 5, 3);
    limb(g, [[s * 0.11, 0.15, 0.03], [s * 0.26, 0.08, 0.1], [s * 0.24, 0.12, 0.28]], 0.035, 0.022, 6, 3);
    for (let i = 0; i < 4; i++) spike(g, [[s * 0.24, 0.12, 0.28], [s * (0.2 + i * 0.03), 0.16 - i * 0.02, 0.38], [s * (0.18 + i * 0.04), 0.14 - i * 0.04, 0.46]], 0.012, 4, 2);
    g.card([s * 0.13, 0.4, 0.05], [s * 0.26, 0.48, -0.05], [s * 0.24, 0.32, -0.05], [s * 0.13, 0.32, 0.05]);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU, c = Math.cos(a), s = Math.sin(a), L = 0.45 + (i % 3) * 0.1;
    limb(g, [[c * 0.07, -0.15, s * 0.06], [c * 0.18, -0.3, s * 0.16], [c * 0.14 + s * 0.08, -0.3 - L * 0.5, s * 0.14 - c * 0.08], [c * 0.24, -0.25 - L, s * 0.2], [c * 0.2, -0.3 - L, s * 0.26]], 0.04, 0.005, 5, 4);
  }
  for (let i = 0; i < 5; i++) spike(g, [[0, 0.2 - i * 0.08, -0.07], [0, 0.24 - i * 0.08, -0.16], [0, 0.22 - i * 0.08, -0.2]], 0.02, 4, 1);
  g.m('classes_ember').c(0.8, 0.9, 0.4); for (const s of [-1, 1]) g.ball(s * 0.065, 0.38, 0.2, 0.025, 6);
  g.m('black').c(1); ell(g, 0, 0.29, 0.225, 0.07, 0.025, 0.02, 8);
  g.m(BONE); for (let i = -3; i <= 3; i++) g.rod([i * 0.018, 0.31, 0.24 - Math.abs(i) * 0.004], [i * 0.018, 0.285, 0.242 - Math.abs(i) * 0.004], 0.006, 0.001, 3, false);
}
/** Coiled serpent. */
export function serpent(g, col, R = 0.25, H = 1.1) {
  g.m('classes_spec').c(col);
  const P = (t) => { const a = t * TAU * 2.2, r = R * (0.5 + 0.5 * Math.sin(t * PI)); return [Math.cos(a) * r, -H / 2 + t * H, Math.sin(a) * r]; };
  g.tube(curve(60, P), (t) => 0.008 + 0.05 * Math.sin(Math.min(1, t * 1.1) * PI * 0.85), { seg: 7, onRing: (q, t) => q.c(mul(col, 0.7 + 0.3 * Math.sin(t * 80))) });
  const e = P(1), d = v3.sub(e, P(0.98));
  C.inB(g, e, d, () => { ell(g, 0, 0, 0.05, 0.06, 0.04, 0.1, 8); g.m('classes_ember').c(1, 0.5, 0.1); for (const s of [-1, 1]) g.ball(s * 0.04, 0.02, 0.08, 0.012, 5); });
  g.c(1);
}
/** Kappa-like water demon. */
export function kappa(g, col = [0.35, 0.45, 0.28]) {
  g.m('classes_spec').c(mul(col, 0.6)); ell(g, 0, 0, -0.08, 0.24, 0.3, 0.14, 12);
  g.c(mul(col, 0.45)); for (let i = 0; i < 3; i++) g.in(0, 0, -0.08, [HP, 0, 0], () => g.torus(0, -0.1 + i * 0.03, 0, 0.08 + i * 0.07, 0.012, 12, 3), [1, 1, 1.25]);
  g.c(col); ell(g, 0, 0, 0.03, 0.18, 0.25, 0.12, 10);
  ell(g, 0, 0.36, 0.06, 0.13, 0.12, 0.14, 10);
  g.c(mul(col, 1.4)); spindle(g, [0, 0.34, 0.15], [0, 0.31, 0.3], 0.05, 6);
  g.c(0.7, 0.7, 0.6); g.lathe([[0.09, 0.44], [0.1, 0.48], [0.08, 0.48], [0, 0.46]], { z: 0.05, seg: 10 });
  g.c(col);
  for (const s of [-1, 1]) {
    limb(g, [[s * 0.16, 0.15, 0.03], [s * 0.3, 0.05, 0.12], [s * 0.26, 0.15, 0.26]], 0.045, 0.03, 6, 3);
    limb(g, [[s * 0.12, -0.2, 0.03], [s * 0.26, -0.32, 0.15], [s * 0.2, -0.5, 0.08]], 0.055, 0.035, 6, 3);
    for (let i = -1; i <= 1; i++) { spike(g, [[s * 0.26, 0.15, 0.26], [s * 0.26 + i * 0.04, 0.2, 0.34], [s * 0.26 + i * 0.05, 0.22, 0.38]], 0.014, 4, 1); spike(g, [[s * 0.2, -0.5, 0.08], [s * 0.2 + i * 0.05, -0.54, 0.18], [s * 0.2 + i * 0.06, -0.56, 0.24]], 0.016, 4, 1); }
  }
  g.m('classes_ember').c(1, 0.6, 0.2); for (const s of [-1, 1]) g.ball(s * 0.06, 0.39, 0.18, 0.02, 6); g.c(1);
}
/** Jelly-brained drifter. */
export function drifterG(g, col) {
  g.m('classes_spec').c(col);
  g.lathe(curve(8, (t) => [0.26 * Math.sin(t * HP) * (t > 0.9 ? 0.95 : 1), 0.3 - 0.25 * (1 - Math.cos(t * HP))]).reverse(), { seg: 16, smooth: true, rmod: (u, v) => 1 + 0.06 * Math.sin(u * TAU * 8) * (1 - v) });
  g.lathe([[0.24, 0.05], [0.1, 0.15], [0, 0.18]], { seg: 12, inward: true });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = i % 2 ? 0.2 : 0.08, L = 0.5 + (i % 4) * 0.12; g.tube(curve(10, (t) => [Math.cos(a) * r * (1 - t * 0.3) + Math.sin(t * 8 + i) * 0.04, 0.08 - t * L, Math.sin(a) * r * (1 - t * 0.3) + Math.cos(t * 7 + i) * 0.04]), (t) => (i % 2 ? 0.008 : 0.025) * (1 - t * 0.8), { seg: 3 }); }
  g.m('classes_soft').c(mul(col, 0.8)).ball(0, 0.16, 0, 0.08, 8); g.c(1);
}
/** Skeletal fish. */
export function fishBones(g, L = 1.2) {
  g.m(BONE);
  const P = (t) => [Math.sin(t * 5) * 0.06, 0, (t - 0.5) * L];
  for (let i = 0; i < 18; i++) {
    const t = 0.1 + (i / 18) * 0.65, p = P(t), k = Math.sin(((t - 0.05) / 0.8) * PI) * L * 0.16;
    ell(g, p[0], p[1], p[2], 0.02, 0.022, 0.018, 5);
    spike(g, [p, [p[0], k * 0.6, p[2] - 0.03], [p[0], k, p[2] - 0.08]], 0.01, 3, 1);
    for (const s of [-1, 1]) limb(g, [p, [p[0] + s * k * 0.5, -k * 0.5, p[2] - 0.02], [p[0] + s * k * 0.2, -k * 1.1, p[2] - 0.06]], 0.01, 0.004, 3, 2);
  }
  const h = P(0.85);
  loft(g, curve(6, (t) => [h[0], 0.03 - t * 0.06, h[2] - 0.14 + t * 0.36]), (t) => { const k = Math.sin(Math.min(1, t * 0.9 + 0.15) * PI) ; return [0.012 + L * 0.045 * k, 0.01 + L * 0.06 * k, 0.01 + L * 0.03 * k]; }, { seg: 8 });
  for (const s of [-1, 1]) { limb(g, [[h[0] + s * 0.02, 0.08, h[2] - 0.1], [h[0] + s * 0.08, 0, h[2] - 0.13], [h[0] + s * 0.05, -0.1, h[2] - 0.08]], 0.014, 0.01, 4, 2); limb(g, [[h[0] + s * 0.06, -0.02, h[2] - 0.08], [h[0] + s * 0.05, -0.05, h[2] + 0.06], [h[0], -0.05, h[2] + 0.2]], 0.014, 0.01, 4, 2); }
  for (const s of [-1, 1]) { limb(g, [[h[0] + s * 0.06, -0.05, h[2] - 0.08], [h[0] + s * 0.05, -0.14, h[2] + 0.05], [h[0], -0.12, h[2] + 0.18]], 0.015, 0.01, 4, 2); for (let i = 0; i < 5; i++) spike(g, [[h[0] + s * 0.06 * (1 - i / 5), -0.06, h[2] + i * 0.035], [h[0] + s * 0.06 * (1 - i / 5), -0.09, h[2] + i * 0.035], [h[0] + s * 0.06 * (1 - i / 5), -0.11, h[2] + i * 0.035]], 0.008, 3, 1); }
  g.m('black'); for (const s of [-1, 1]) g.ball(h[0] + s * L * 0.04, 0.03, h[2] + 0.02, 0.025, 6); g.m(BONE);
  const t0 = P(0.1); for (let i = -3; i <= 3; i++) g.rod(t0, [t0[0], i * 0.06, t0[2] - 0.22 + Math.abs(i) * -0.01], 0.008, 0.003, 3, false);
}
/** Cornish pixie. */
export function pixie(g, col = [0.1, 0.22, 0.55]) {
  g.m('classes_spec').c(col);
  ell(g, 0, 0, 0, 0.032, 0.055, 0.028, 8); ell(g, 0, 0.085, 0.01, 0.042, 0.042, 0.04, 10);
  spike(g, [[0, 0.08, 0.045], [0, 0.078, 0.06], [0, 0.072, 0.072]], 0.01, 4, 1);
  for (const s of [-1, 1]) {
    spike(g, [[s * 0.035, 0.09, 0], [s * 0.065, 0.11, -0.01], [s * 0.085, 0.125, -0.02]], 0.012, 4, 2);
    limb(g, [[s * 0.03, 0.03, 0], [s * 0.065, 0.01, 0.03], [s * 0.075, 0.05, 0.06]], 0.01, 0.007, 4, 2);
    g.ball(s * 0.075, 0.05, 0.06, 0.011, 5);
    limb(g, [[s * 0.018, -0.04, 0], [s * 0.03, -0.09, 0.03], [s * 0.028, -0.14, -0.01]], 0.012, 0.008, 4, 2);
  }
  g.m('classes_spec').c(0.3, 0.4, 0.55);
  const wing = (s, a, l, w) => g.in(0, 0.03, -0.025, [0, -s * 0.5, s * a], () => g.surf(1, 6, (u, v) => [s * v * l, (u - 0.5) * w * Math.sin(Math.min(1, v * 0.95 + 0.05) * PI) ** 0.7 + v * 0.01, 0], { twoSided: true, facing: [0, 0, 1] }));
  for (const s of [-1, 1]) { wing(s, 0.6, 0.12, 0.05); wing(s, -0.3, 0.08, 0.035); }
  g.m('black').c(1); for (const s of [-1, 1]) g.ball(s * 0.016, 0.09, 0.046, 0.008, 4);
  ell(g, 0, 0.066, 0.045, 0.016, 0.005, 0.005, 5); g.c(1);
}
/** Red cap. */
export function redcap(g) {
  g.m('classes_flesh').c(0.35, 0.3, 0.25);
  ell(g, 0, 0.42, 0, 0.14, 0.18, 0.12, 10); ell(g, 0, 0.68, 0.05, 0.1, 0.11, 0.1, 10);
  spike(g, [[0, 0.68, 0.13], [0, 0.67, 0.2], [0, 0.63, 0.23]], 0.025, 5, 2);
  for (const s of [-1, 1]) { limb(g, [[s * 0.13, 0.52, 0], [s * 0.22, 0.4, 0.08], [s * 0.18, 0.32, 0.2]], 0.04, 0.03, 6, 2); limb(g, [[s * 0.08, 0.3, 0], [s * 0.12, 0.18, 0.08], [s * 0.11, 0.06, 0.02]], 0.05, 0.04, 6, 2); spike(g, [[s * 0.09, 0.7, 0.04], [s * 0.15, 0.74, 0.02], [s * 0.18, 0.78, 0]], 0.025, 4, 1); }
  g.m('burlap').c(0.6).lathe([[0.17, 0.22], [0.15, 0.4], [0.12, 0.55]], { seg: 10, rmod: (t) => 1 + 0.08 * Math.sin(t * 40) });
  g.m('wool_red').c(1).lathe([[0.11, 0.72], [0.1, 0.8], [0.05, 0.92], [0, 1.02]], { z: 0.04, seg: 10, smooth: true });
  g.m(IRON); for (const s of [-1, 1]) g.bb(s * 0.11, 0.04, 0.06, 0.09, 0.08, 0.16, 0.02);
  g.m(DOAK2).rod([0.18, 0.05, 0.2], [0.2, 0.75, 0.22], 0.015, 0.03, 6);
  g.m('classes_ember').c(1, 0.3, 0.1); for (const s of [-1, 1]) g.ball(s * 0.04, 0.71, 0.14, 0.014, 5); g.c(1);
}
const BEASTS = {
  grindylow: (g, c) => g.in(0, 0.1, 0, 0, () => grindylow(g, c || [0.42, 0.58, 0.42]), 0.95),
  serpent: (g, c) => serpent(g, c || [0.6, 0.45, 0.3], 0.22, 1.1),
  kappa: (g, c) => g.in(0, 0, 0, 0, () => kappa(g, c || [0.4, 0.5, 0.3]), 1.0),
  drifter: (g, c) => g.in(0, 0.25, 0, 0, () => drifterG(g, c || [0.6, 0.55, 0.5]), 1.2),
  fish: (g) => g.in(0, 0, 0, [-1.1, 0, 0], () => fishBones(g, 1.3)),
};

// ------------------------------------------------------------------ tanks
/** Cylindrical specimen tank on a plinth. */
export function tank(R, x, z, o = {}) {
  const r = o.r || 0.45, h = o.h || 1.7, b = o.b ?? 0.85, col = o.color || [0.35, 0.65, 0.45], kind = o.kind || 'grindylow';
  R.post(x, z, r + 0.15, b + h + 0.3, { walk: false });
  R.geo((g) => g.in(x, 0, z, o.yaw || 0, () => {
    g.m(o.base || DOAK);
    g.lathe([[r + 0.16, 0], [r + 0.16, 0.14], [r + 0.06, 0.2], [r - 0.02, 0.24], [r - 0.02, b - 0.2], [r + 0.08, b - 0.12], [r + 0.12, b - 0.06], [r + 0.12, b], [0, b]], { seg: 8, flat: true, phase: PI / 8 });
    g.m(DOAK2); for (let i = 0; i < 8; i++) g.in(0, 0, 0, (i / 8) * TAU, () => { const ap = (r - 0.02) * Math.cos(PI / 8); field(g, -r * 0.28, 0.3, r * 0.28, b - 0.26, ap, 0.02, 0.03); });
    g.m(BRASS); g.bb(0, b * 0.55, (r - 0.02) * 0.924 + 0.025, 0.2, 0.1, 0.01, 0.004);
    g.lathe([[r + 0.07, b], [r + 0.07, b + 0.07], [r + 0.02, b + 0.1], [r + 0.01, b + 0.16]], { seg: 24 });
    const T = b + h;
    g.lathe([[r + 0.01, T - 0.06], [r + 0.07, T - 0.02], [r + 0.07, T + 0.06], [r * 0.85, T + 0.12], [r * 0.6, T + 0.24], [r * 0.25, T + 0.32], [0.07, T + 0.36], [0.09, T + 0.42], [0.03, T + 0.48], [0, T + 0.62]], { seg: 24, crease: 50 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, cx = Math.cos(a) * (r + 0.04), cz = Math.sin(a) * (r + 0.04); g.cyl(cx, b + 0.05, cz, 0.02, 0.02, h, 6, 0); g.ball(cx, b + h / 2, cz, 0.035, 6); }
    g.torus(0, b + h * 0.5, 0, r + 0.04, 0.012, 24, 3);
    // valve
    g.m(COPPER); limb(g, [[r * 0.5, T + 0.2, -r * 0.5], [r * 0.8, T + 0.3, -r * 0.8], [r + 0.12, T, -r * 0.75], [r + 0.12, 0.3, -r * 0.75], [r * 0.6, 0.2, -r * 0.5]], 0.025, 0.025, 6, 3);
    g.m(BRASS); ringV(g, r + 0.12, b + 0.5, -r * 0.75 + 0.06, 0.07, 0.012, 10, 3);
    g.m('classes_back'); glowDisc(g, 0, b + 0.03, 0, r * 0.98, 20, mul(col, 1.2), 0.2);
    g.c(mul(col, 0.5)).disc(0, T - 0.05, 0, r * 0.98, 20, -1);
    g.m('rock').c(0.5); for (let i = 0; i < 6; i++) { const a = i * 1.1; ell(g, Math.cos(a) * r * 0.6, b + 0.05, Math.sin(a) * r * 0.6, 0.1, 0.07, 0.08, 6, a); }
    g.c(1).m('classes_brine').c([...mul(col, 0.8), 0.75]).cyl(0, b + 0.1, 0, r, r, h - 0.25, 24, 1); g.c(1);
    g.m('classes_glass').cyl(0, b + h - 0.15, 0, r, r, 0.12, 24, 0);
  }));
  const st = { k: 0, a: x * 3 + z }, ph = x + z * 1.7, s = Math.min(r / 0.45, h / 1.7), q = cue(R, x, b + h / 2, z);
  const hit = () => { st.k = 1; q.sound('knock', 0.4); q.sound('bubbles', 0.6); q.emit({ count: 30, speed: 0.3, velocity: [0, 0.8, 0], life: 1.0, size: 0.02, sizeEnd: 0.03, color: col, intensity: 1.5, alphaEnd: 0, radius: r * 0.6, shape: 'glow' }); };
  R.mover(x, b + h / 2, z, o.yaw || 0, (g) => g.in(0, 0, 0, 0, () => BEASTS[kind](g, o.flesh), s), (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.5); st.a += dt * (0.15 + st.k * 3);
    return { y: Math.sin(t * 0.6 + ph) * 0.07 * s + st.k * 0.05, ry: st.a, rz: Math.sin(t * 0.4 + ph) * 0.06 + Math.sin(t * 20) * 0.08 * st.k };
  }, { key: `cl_beast_${kind}_${s.toFixed(2)}_${o.flesh || ''}`, ...(o.use ? { use: hit, prompt: '敲敲水箱 Tap the tank', r: r + 0.2, useY: 0, actions: { hit } } : {}) });
  R.sprite('halo', x, b + h / 2, z, r * 2.6, 1, { color: col, i: 0.08, always: true });
  R.sprite('sparkle', x, b + h / 2, z, r * 0.9, 1, { color: col, i: 0.4, always: true });
  if (o.light) { const lx = o.lx || 0, lz = o.lz || 0, l = Math.hypot(lx, lz) || 1; R.light(x + (lx / l) * (r + 0.1), b + h * 0.6, z + (lz / l) * (r + 0.1), { i: o.light * 1.6, r: (o.range || 6.5) * 0.85, color: col, mode: 'always', flicker: 0.05, size: 0.6, vol: 0.15, dir: [lx / l, -0.45, lz / l], angle: 80 }); }
}

/** Rectangular aquarium on a cabinet, back at z=0 in a wall frame. */
export function aquarium(R, w, o = {}) {
  const d = o.d || 0.8, b = o.b ?? 0.85, h = o.h || 1.2, col = o.color || [0.3, 0.6, 0.5], hw = w / 2;
  R.solid(0, d / 2 + 0.05, w + 0.1, d + 0.1, b + h + 0.2, 0, { walk: false });
  R.geo((g, r) => g.in(0, 0, 0.05, 0, () => {
    g.m(DOAK); g.bx(-hw, 0, 0, hw, b - 0.06, d, 'yz');
    panelling(g, -hw, hw, 0.14, b - 0.1, d, { pitch: 0.7, ny: 1 });
    wrap(g, -hw, hw, 0, d, 0, 'plinth', 0.04, 0.14);
    g.m(DOAK2); g.bmm(-hw - 0.05, b - 0.07, 0, hw + 0.05, b, d + 0.05, 0.015);
    g.m(BRASS); const n = Math.round(w / 0.7); for (let i = 0; i < n; i++) g.ball(-hw + ((i + 0.5) / n) * w, b * 0.6, d + 0.04, 0.022, 6);
    // frame
    g.m(IRON);
    for (const y of [b + 0.03, b + h]) { g.bb(0, y, d - 0.03, w, 0.07, 0.06, 0.01); g.bb(0, y, 0.03, w, 0.07, 0.06, 0.01); for (const s of [-1, 1]) g.bb(s * (hw - 0.03), y, d / 2, 0.06, 0.07, d, 0.01); }
    const m = Math.max(1, Math.round(w / 1.3));
    for (let i = 0; i <= m; i++) { const x = lerp(-hw + 0.03, hw - 0.03, i / m); for (const z of [0.03, d - 0.03]) g.bb(x, b + h / 2, z, 0.05, h, 0.05, 0.008); if (i % 1 === 0) finial(g, x, b + h + 0.03, d - 0.03, 0.16, 0.03, 6); }
    g.bx(-hw, b + h + 0.02, 0, hw, b + h + 0.05, d * 0.5);
    // glowing backdrop
    g.m('classes_back'); gradPanel(g, -hw + 0.04, b + 0.05, hw - 0.04, b + h - 0.1, 0.06, (u, v) => mul(deep(col, 1.6), (0.25 + 0.75 * v) * (0.55 + 0.45 * Math.sin(u * PI))), 8);
    g.m('earth').c(0.8); g.surf(10, 3, (u, v) => [lerp(-hw + 0.04, hw - 0.04, u), b + 0.08 + 0.06 * Math.sin(u * 9) + (1 - v) * 0.08, lerp(0.07, d - 0.05, v)], { facing: [0, 1, 0] });
    g.m('rock').c(0.6); for (let i = 0; i < w * 3; i++) { const s = 0.08 + r() * 0.14; ell(g, jit(r, hw - 0.25), b + 0.12, 0.2 + r() * 0.3, s * 1.3, s, s, 7, r() * 3); }
    g.m('classes_leaf');
    for (let i = 0; i < w * 7; i++) { const x = jit(r, hw - 0.15), z = 0.15 + r() * 0.35, L = h * (0.3 + r() * 0.5), ph = r() * 6; g.c(0.2, 0.4 + r() * 0.2, 0.25); g.surf(1, 6, (u, v) => [x + (u - 0.5) * 0.05 + Math.sin(v * 5 + ph) * 0.06, b + 0.1 + v * L, z + Math.cos(v * 4 + ph) * 0.04], { twoSided: true, facing: [0, 0, 1] }); }
    g.c(1).m(BONE); if (o.skull !== false) g.in(hw * 0.5, b + 0.12, d * 0.6, -0.4, () => { ell(g, 0, 0.1, 0, 0.09, 0.1, 0.11, 8); g.m('black'); for (const s of [-1, 1]) g.ball(s * 0.035, 0.1, 0.1, 0.025, 5); });
    g.m('classes_brine').c([...mul(col, 0.8), 0.6]);
    const y0 = b + 0.06, y1 = b + h - 0.1;
    g.vrect(-hw + 0.04, y0, hw - 0.04, y1, d - 0.03); g.hrect(-hw + 0.04, 0.06, hw - 0.04, d - 0.03, y1);
    for (const s of [-1, 1]) g.face([s * (hw - 0.03), y0, 0.05], [s * (hw - 0.03), y0, d - 0.03], [s * (hw - 0.03), y1, d - 0.03], [s * (hw - 0.03), y1, 0.05], [s, 0, 0]);
    g.c(1);
  }));
  const kinds = o.kinds || ['grindylow'], q = cue(R, 0, b + h / 2, d), st = { k: 0, t: 0 };
  const hit = () => { st.k = 1; q.sound('knock', 0.4); q.sound('bubbles', 0.6); };
  kinds.forEach((k, i) => {
    const s = (h / 1.6) * (k === 'fish' ? 1.1 : 0.95), span = Math.max(0.1, hw - 0.45), ph = i * 2.1 + w;
    let tt = ph;
    R.mover(0, b + h * 0.52, d / 2 + 0.08, 0, (g) => g.in(0, 0, 0, 0, () => (k === 'fish' ? fishBones(g, 1.2) : BEASTS[k](g)), s), (t, dt) => {
      if (!i) st.k = Math.max(0, st.k - dt * 0.4);
      tt += dt * (0.25 + st.k * 1.2);
      const u = Math.sin(tt), vel = Math.cos(tt);
      return { x: u * span, y: Math.sin(t * 0.7 + ph) * 0.06, z: vel * 0.08 * Math.min(1, d), ry: k === 'fish' ? Math.atan2(vel, 0.25 * -u) : vel * 1.1, rz: Math.sin(t * 18) * 0.1 * st.k };
    }, { key: `cl_aq_${k}_${s.toFixed(2)}`, pad: w, ...(i === 0 && o.use !== false ? { use: hit, prompt: '敲敲水箱 Tap the tank', r: 0.8, useY: 0, actions: { hit } } : {}) });
  });
  R.sprite('sparkle', 0, b + h / 2, d / 2, Math.min(hw, 0.8), 1, { color: col, i: 0.4, always: true });
  R.glow(0, 0.02, d + 0.9, w * 0.7, [0, 1, 0], col, 0.06, { always: true });
  if (o.light) R.light(0, b + h * 0.7, d + 0.15, { i: o.light * 1.6, r: (o.range || 6.5) * 0.85, color: col, mode: 'always', flicker: 0.05, size: 0.8, vol: 0.15, dir: [0, -0.45, 1], angle: 80 });
}

// ------------------------------------------------------------------ cages
export function cageG(g, r, h, o = {}) {
  const n = o.n || Math.round(r * 36), body = h * 0.68, mat = o.mat || IRON, t = o.t || Math.max(0.007, r * 0.025);
  g.m(mat);
  g.lathe([[0, -0.05], [r * 0.9, -0.04], [r + 0.03, 0], [r + 0.03, 0.05], [r, 0.05], [r, 0.02], [0, 0.02]], { seg: 16 });
  if (o.hang) g.lathe([[0, -0.25], [0.04, -0.15], [0.02, -0.1], [0.08, -0.04]], { seg: 6 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    g.tube(curve(7, (u) => { if (u < 0.3) return [c * r, (u / 0.3) * body, s * r]; const k = ((u - 0.3) / 0.7) * HP; const rr = r * Math.cos(k) * (1 - 0.1 * Math.sin(k * 2)); return [c * rr, body + (h - body) * Math.sin(k), s * rr]; }), t, { seg: 3 });
  }
  for (const y of [body * 0.5, body]) hoop(g, 0, y, 0, r + t, t * 3, t * 2, 20);
  g.lathe([[r * 0.2, h - 0.04], [r * 0.22, h], [0.03, h + 0.08], [0, h + 0.1]], { seg: 8 });
  ringV(g, 0, h + 0.15, 0, 0.06, 0.012, 10, 3);
  g.m(DOAK2); g.rod([-r, body * 0.55, 0], [r, body * 0.55, 0], 0.015, 0.015, 5, false);
}
/** Box cage of iron bars. */
export function boxCageG(g, w, h, d, o = {}) {
  const hw = w / 2, hd = d / 2, p = o.pitch || 0.12, t = o.t || 0.012;
  g.m(o.base || DOAK); g.bb(0, 0.04, 0, w + 0.06, 0.08, d + 0.06, 0.012);
  g.m(IRON);
  for (const s of [-1, 1]) for (const q of [-1, 1]) { g.bb(s * hw, h / 2, q * hd, 0.05, h, 0.05, 0.008); g.lathe([[0.035, h], [0, h + 0.12]], { x: s * hw, z: q * hd, seg: 4, flat: true }); }
  for (const y of [0.1, h * 0.55, h - 0.02]) { for (const q of [-1, 1]) g.bx(-hw, y - 0.02, q * hd - 0.015, hw, y + 0.02, q * hd + 0.015); for (const s of [-1, 1]) g.bx(s * hw - 0.015, y - 0.02, -hd, s * hw + 0.015, y + 0.02, hd); }
  const nx = Math.round(w / p), nz = Math.round(d / p);
  for (let i = 1; i < nx; i++) for (const q of [-1, 1]) { const x = -hw + (i / nx) * w; g.bx(x - t, 0.08, q * hd - t, x + t, h, q * hd + t, 'yY'); }
  for (let i = 1; i < nz; i++) for (const s of [-1, 1]) { const z = -hd + (i / nz) * d; g.bx(s * hw - t, 0.08, z - t, s * hw + t, h, z + t, 'yY'); }
  for (let i = 1; i < nx; i++) { const x = -hw + (i / nx) * w; g.bx(x - t, h - 0.03, -hd, x + t, h - 0.01, hd); }
  // door and padlock
  g.m(BRASS); g.bb(hw * 0.4, h * 0.5, hd + 0.04, 0.08, 0.09, 0.03, 0.01); ringV(g, hw * 0.4, h * 0.5 + 0.06, hd + 0.04, 0.03, 0.008, 8, 3);
  if (o.straw !== false) { g.m('straw').c(0.6); g.surf(4, 4, (u, v) => [lerp(-hw, hw, u) * 0.95, 0.09 + Math.sin(u * PI) * Math.sin(v * PI) * 0.05, lerp(-hd, hd, v) * 0.95], { facing: [0, 1, 0] }); g.c(1); }
}
/** Cage of flitting pixies. */
export function pixieCage(R, x, y, z, o = {}) {
  const r = o.r || 0.4, h = o.h || 1.0, st = { k: 0 }, q = cue(R, x, y + h / 2, z);
  if (o.hang) {
    const top = o.top ?? ceilHere(R, x, z);
    R.geo((g) => { stampAt(g, `cage${r}${h}h`, (t) => cageG(t, r, h, { hang: true }), x, y, z); g.m(IRON); hang(g, x, y + h + 0.2, z, top, 1.2, 0.09); });
  } else R.geo((g) => stampAt(g, `cage${r}${h}`, (t) => cageG(t, r, h, {}), x, y, z));
  const n = o.n ?? 3, hit = () => { st.k = 1; q.sound('wings', 0.6); q.sound('clink', 0.4); };
  let tt = x + z;
  if (n) R.mover(x, y + h * 0.45, z, 0, (g) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.in(Math.cos(a) * r * 0.5, (i - 1) * h * 0.18, Math.sin(a) * r * 0.5, [0.2, -a, 0.2 * (i - 1)], () => pixie(g), 1.25); } },
    (t, dt) => { st.k = Math.max(0, st.k - dt * 0.4); tt += dt * (0.8 + st.k * 5); return { ry: tt, y: Math.sin(t * 3 + x) * 0.05 + Math.sin(t * 25) * 0.03 * st.k, rx: Math.sin(t * 1.7 + z) * 0.15 }; },
    { key: `cl_pix${r}${h}${n}`, ...(o.use ? { use: hit, prompt: '逗弄小精灵 Tease the pixies', useY: 0, r: r + 0.2, actions: { hit } } : {}) });
  if (o.cover) R.geo((g) => { g.m('velvet').c(o.cover); g.lathe([[r + 0.12, y + h * 0.35], [r + 0.05, y + h * 0.7], [r * 0.75, y + h * 0.9], [r * 0.3, y + h + 0.05], [0, y + h + 0.08]], { x, z, seg: 20, arc: PI * 1.3, phase: o.ph || 0, smooth: true, rmod: (u, v) => 1 + 0.06 * Math.sin(u * 50) * (1 - v) }); g.c(1); });
}

// ------------------------------------------------------------------ training dummy
function dummyG(g, v) {
  g.m(IRON); g.tube(curve(36, (t) => [Math.cos(t * 44) * 0.07, t * 0.35, Math.sin(t * 44) * 0.07]), 0.014, { seg: 3 });
  g.m(DOAK2); g.cyl(0, 0.3, 0, 0.05, 0.045, 1.3, 8);
  g.rod([-0.55, 1.22, 0], [0.55, 1.22, 0], 0.035, 0.035, 6);
  // padded torso
  g.m(v === 1 ? 'classes_hide' : 'burlap').c(v === 2 ? [0.7, 0.65, 0.6] : [0.95, 0.9, 0.85]);
  g.in(0, 0, 0, 0, () => g.lathe([[0.05, 0.62], [0.17, 0.66], [0.19, 0.8], [0.18, 0.95], [0.23, 1.12], [0.24, 1.24], [0.16, 1.33], [0.06, 1.37]], { seg: 14, smooth: true, rmod: (u, w) => 1 + 0.03 * Math.sin(u * 30 + w * 9) }), [1.15, 1, 0.75]);
  for (const s of [-1, 1]) { spindle(g, [s * 0.2, 1.22, 0], [s * 0.52, 1.2, 0.02], 0.075, 8, { pow: 0.4 }); }
  ell(g, 0, 1.52, 0.01, 0.13, 0.16, 0.14, 12);
  g.c(1).m('rope'); g.in(0, 0, 0, 0, () => { g.torus(0, 0.82, 0, 0.19, 0.018, 14, 4); g.torus(0, 1.38, 0, 0.07, 0.02, 10, 4); }, [1.15, 1, 0.78]);
  for (const s of [-1, 1]) g.in(s * 0.42, 1.21, 0.01, [0, 0, HP], () => g.torus(0, 0, 0, 0.07, 0.012, 8, 3));
  // straw tufts
  g.m('straw'); const r = rng(v + 3);
  for (let i = 0; i < 16; i++) { const a = r() * TAU; g.rod([Math.cos(a) * 0.15, 0.68, Math.sin(a) * 0.1], [Math.cos(a) * 0.22, 0.52 + r() * 0.06, Math.sin(a) * 0.16], 0.008, 0.002, 3, false); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.rod([s * 0.5, 1.2, 0.02], [s * 0.64, 1.2 + jit(r, 0.08), jit(r, 0.08)], 0.008, 0.002, 3, false);
  // stitched face
  g.m('classes_ink'); for (const s of [-1, 1]) { stroke(g, [[s * 0.05 - 0.02, 1.53], [s * 0.05 + 0.02, 1.57]], 0.01, 0.148); stroke(g, [[s * 0.05 - 0.02, 1.57], [s * 0.05 + 0.02, 1.53]], 0.01, 0.148); }
  stroke(g, [[-0.05, 1.46], [0.05, 1.465]], 0.01, 0.145);
  // target
  g.in(0, 1.08, 0.175, [HP, 0, 0], () => { g.m('paint'); [[0.14, [0.5, 0.45, 0.36]], [0.1, [0.35, 0.04, 0.03]], [0.06, [0.5, 0.45, 0.36]], [0.03, [0.35, 0.04, 0.03]]].forEach(([rr, c], i) => { g.c(c); g.disc(0, i * 0.003, 0, rr, 16); }); });
  g.c(1);
  if (v !== 1) { // battered helm and pauldrons
    g.m(STEEL).c(0.7); g.lathe([[0.16, 1.56], [0.165, 1.58], [0.145, 1.6], [0.14, 1.66], [0.08, 1.73], [0, 1.75]], { seg: 12 });
    g.bx(-0.012, 1.5, 0.15, 0.012, 1.6, 0.165);
    for (const s of [-1, 1]) g.in(s * 0.27, 1.27, 0, [0, 0, -s * 0.4], () => g.lathe([[0.13, -0.04], [0.12, 0.03], [0.06, 0.08], [0, 0.09]], { seg: 10 }));
    g.c(1);
  } else { g.m('cloth_black'); g.lathe([[0.2, 1.62], [0.12, 1.64], [0.08, 1.8], [0, 1.98]], { seg: 10, rmod: (u) => 1 + 0.05 * Math.sin(u * 20) }); }
  if (v === 0) { // shield
    g.in(-0.45, 1.12, 0.12, -0.3, () => { const P = [[-0.2, 0.25], [0.2, 0.25], [0.2, 0], [0.12, -0.2], [0, -0.3], [-0.12, -0.2], [-0.2, 0]]; g.m(DOAK2).prism(P, 0, 0.04, { bevel: 0.01 }); g.m('paint').c(0.25, 0.05, 0.04).fill(P.map(([a, b]) => [a * 0.85, b * 0.85]), 0.043); g.c(1).m(STEEL); ell(g, 0, 0.03, 0.045, 0.06, 0.06, 0.04, 8); });
  }
  if (v === 2) { g.m(DOAK2); g.rod([0.52, 1.2, 0], [0.6, 1.5, 0.4], 0.015, 0.008, 5); g.m('wool_red').c(0.7); g.in(0, 0, 0, 0, () => g.torus(0, 1.36, 0, 0.1, 0.04, 12, 5)); g.drape(0.02, 0.14, 1.0, 1.36, -0.17, { folds: 2, amp: 0.01 }); g.c(1); }
}
export function dummy(R, x, z, yaw, v = 0, id = 'd') {
  R.post(x, z, 0.3, 1.8, { walk: false });
  R.geo((g) => stampAt(g, 'dbase', (q) => { q.m(IRON); q.lathe([[0.32, 0], [0.32, 0.05], [0.25, 0.1], [0.1, 0.14], [0.1, 0.2], [0, 0.2]], { seg: 12 }); for (let i = 0; i < 4; i++) q.in(0, 0, 0, i * HP + 0.78, () => q.bb(0, 0.04, 0.3, 0.1, 0.08, 0.2, 0.01)); }, x, 0, z));
  const st = { k: 0, a: 0, sp: 0 }, q = cue(R, x, 1.3, z);
  const hit = () => { st.k = 1; st.sp = 9; q.sound('knock', 0.7); q.sound('creak', 0.4); q.burst('dust', [0.8, 0.7, 0.5], 0.8); q.emit({ count: 24, speed: 2, velocity: [0, 1, 0], life: 1.2, size: 0.025, sizeEnd: 0.02, color: [0.7, 0.55, 0.25], intensity: 0.5, additive: 0, gravity: 5, drag: 1, shape: 'flake' }); };
  R.mover(x, 0.2, z, yaw, (g) => dummyG(g, v), (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.45); st.sp *= Math.exp(-dt * 2.5); st.a += st.sp * dt;
    if (st.sp < 1) st.a += (Math.round(st.a / TAU) * TAU - st.a) * Math.min(1, dt * 3);
    return { rx: -Math.cos(t * 11) * 0.28 * st.k * st.k - 0.0, rz: Math.sin(t * 8) * 0.12 * st.k + Math.sin(t * 1.1 + x) * 0.012, ry: st.a };
  }, { key: 'cl_dummy' + v, id: 'dummy' + id, state: st, useY: 1.1, r: 0.6, kind: 'target', tags: ['dummy', 'target'], prompt: '击打训练假人 Strike the training dummy', use: hit, actions: { hit, break: hit } });
}

// ------------------------------------------------------------------ detectors
/** Large spinning sneakoscope on a stand. */
export function bigSneak(R, x, y, z, s = 2.5, o = {}) {
  R.geo(() => { const g = R.d; g.m(BRASS); g.in(x, y, z, 0, () => { g.lathe([[0.06, 0], [0.06, 0.01], [0.02, 0.02], [0.05, 0.05], [0.045, 0.05], [0, 0.015]], { seg: 12 }); }, s); });
  const st = { k: 0, a: 0 }, q = cue(R, x, y + 0.3 * s, z);
  const glow = R.sprite('halo', x, y + 0.16 * s, z, 0.25 * s, 1, { color: [1, 0.4, 0.15], i: 0.12, always: true });
  const W = R.W, go = () => { st.k = 1; q.sound('magic_chime', 0.5); q.sound('tick', 0.8); };
  R.mover(x, y + 0.015 * s, z, 0, (g) => g.in(0, 0, 0, 0, () => sneakG(g), s), (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.25); st.a += dt * (0.6 + st.k * 18); spriteI(W, glow, 0.12 + st.k * 0.8);
    return { ry: st.a, rx: 0.08 + Math.sin(t * 2) * 0.03, rz: Math.cos(t * 1.7) * 0.06 };
  }, { key: 'cl_sneak' + s, ...(o.use ? { use: go, prompt: '拨动窥镜 Spin the Sneakoscope', useY: 0.15 * s, r: 0.4 } : {}) });
}
/** Foe-glass: tall dark mirror with drifting shadows. Wall frame or free-standing. */
export function foeGlass(R, x, y, z, w = 1.3, h = 2.2, o = {}) {
  const pts = opening('gothic', w, h, 8, w * 0.7);
  R.geo((g) => g.in(x, y, z, 0, () => {
    g.m(DOAK); g.band(pts, C.offset2(pts, 0.16), 0, 0.12); g.bb(0, -0.08, 0.07, w + 0.4, 0.16, 0.16, 0.02);
    g.m(GILT).c(0.6); g.archMould(pts, 'archivolt', 0.14, 0.08, 0.12); g.c(1);
    g.m('classes_foe').c(0.45, 0.6, 0.58); g.fill(pts, 0.03, 1, (p) => [p[0] * 1.2, (p[1] - h / 2) * 1.2]); g.c(1);
    g.m('classes_back'); g.surf(8, 10, (u, v) => { const y = v * h * 0.98 + 0.01, hw = Math.max(0.01, C.halfAt(pts, y) - 0.01); return [(u * 2 - 1) * hw, y, 0.036]; }, { facing: [0, 0, 1], onVertex: (q, u, v) => q.c(mul([0.22, 0.3, 0.29], 0.08 + 0.6 * Math.max(0, 1 - Math.hypot((u - 0.5) * 1.8, (v - 0.45) * 1.7)))) }); g.c(1);
    g.m(GILT).c(0.7); finial(g, 0, h + 0.12, 0.08, 0.35, 0.07); for (const s of [-1, 1]) finial(g, s * (w / 2 + 0.08), h - w * 0.7, 0.1, 0.3, 0.05);
    // watching eye crest
    ell(g, 0, h + 0.02, 0.2, 0.12, 0.06, 0.04, 8); g.c(1).m('black'); ell(g, 0, h + 0.02, 0.235, 0.03, 0.04, 0.01, 6);
  }));
  const st = R.state('foe' + (o.id || ''), { k: 0 }), q = cue(R, x, y + h / 2, z + 0.3);
  for (let i = 0; i < 3; i++) {
    const s = (h / 2.2) * (0.8 + i * 0.12);
    R.mover(x + (i - 1) * w * 0.25, y + 0.1 + (2 - i) * 0.12, z + 0.045 + i * 0.008, 0, (g) => {
      g.m('void'); g.in(0, 0, 0, 0, () => { g.fill([[-0.3, 0], [-0.15, 0.04], [0, -0.02], [0.15, 0.04], [0.3, 0], [0.24, 0.4], [0.2, 0.75], [0.26, 0.62], [0.29, 0.66], [0.24, 0.95], [0.18, 1.06], [0.1, 1.12], [0.13, 1.24], [0.1, 1.36], [0.02, 1.46], [-0.08, 1.38], [-0.13, 1.24], [-0.1, 1.12], [-0.18, 1.06], [-0.24, 0.95], [-0.3, 0.7], [-0.26, 0.66], [-0.2, 0.78], [-0.24, 0.4]], 0); g.m('classes_soft').c(0.5, 0.6, 0.55); for (const e of [-1, 1]) fz(g, e * 0.035 - 0.012, 1.26, e * 0.035 + 0.012, 1.275, 0.003); }, [s * 0.8, s * 0.8, 1]);
    }, (t, dt) => { if (!i) st.k = Math.max(0, st.k - dt * 0.15); const k = 0.55 + 0.25 * Math.sin(t * 0.3 + i * 2) * 0.5 + st.k * 0.5; return { x: Math.sin(t * 0.21 + i * 2.3) * w * 0.1, s: [k, k, 1] }; }, { key: 'cl_foe' + s.toFixed(2) });
  }
  if (o.use !== false) R.use(x, y + h * 0.5, z + 0.2, '凝视照妖镜 Gaze into the Foe-Glass', () => { st.k = 1; q.sound('ghost', 0.5); q.say('镜中的黑影渐渐清晰……', 'The shadowy figures in the glass draw nearer...'); }, { id: 'foe' + (o.id || ''), r: 0.8, state: st });
}
/** Orrery-like dark detector with counter-rotating rings. */
export function detectorEngine(R, x, y, z, s = 1, o = {}) {
  const col = o.color || [0.5, 0.75, 0.6];
  R.geo((g) => g.in(x, y, z, 0, () => {
    g.m(BRASS); g.lathe([[0.3, 0], [0.3, 0.04], [0.2, 0.08], [0.08, 0.14], [0.05, 0.3], [0.1, 0.36], [0.04, 0.42], [0.03, 0.5]], { seg: 14 });
    g.in(0, 0.85, 0, [HP, 0, 0], () => g.torus(0, 0, 0, 0.45, 0.018, 32, 5, PI * 1.5, PI * 0.75));
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => limb(g, [[0, 0.1, 0.15], [0, 0.3, 0.35], [0, 0.55, 0.4]], 0.015, 0.01, 4, 3));
    g.m('classes_ward').c(col).ball(0, 0.85, 0, 0.13, 14); g.c(1);
  }, s));
  const st = { k: 0, a: 0 }, q = cue(R, x, y + 0.85 * s, z), go = () => { st.k = 1; q.sound('tick', 0.8); q.sound('magic_chime', 0.4); q.burst('sparkle', col, 0.6); };
  for (let i = 0; i < 3; i++) {
    const rr = (0.22 + i * 0.08) * s;
    R.mover(x, y + 0.85 * s, z, 0, (g) => { g.m(i === 1 ? 'classes_silver' : BRASS); hoop(g, 0, 0, 0, rr, 0.035 * s, 0.01 * s, 32); for (let k = 0; k < 4; k++) { const a = k * HP; g.ball(Math.cos(a) * rr, 0, Math.sin(a) * rr, 0.025 * s, 6); } if (i === 2) for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.rod([Math.cos(a) * rr, 0, Math.sin(a) * rr], [Math.cos(a) * rr * 1.12, 0, Math.sin(a) * rr * 1.12], 0.008 * s, 0.001, 3, false); } },
      (t, dt) => { if (!i) { st.k = Math.max(0, st.k - dt * 0.3); st.a += dt * (0.4 + st.k * 4); } return { rx: st.a * (1 + i * 0.3) * (i % 2 ? -1 : 1) + i, ry: st.a * 0.7 + i * 2, rz: i * 0.8 }; },
      { key: `cl_det${i}${s}`, ...(i === 0 && o.use ? { use: go, prompt: '启动黑魔法探测器 Start the Dark Detector', useY: 0, r: 0.5 * s + 0.2 } : {}) });
  }
  R.sprite('halo', x, y + 0.85 * s, z, 0.5 * s, 1, { color: col, i: 0.15, always: true });
}
/** Pedestal for instruments. */
export function pedestal(R, x, z, h = 1.0, mat = DOAK) {
  R.post(x, z, 0.3, h, { walk: true });
  R.geo((g) => stampAt(g, `ped${h}${mat}`, (q) => { q.m(mat); q.lathe([[0.3, 0], [0.3, 0.08], [0.22, 0.14], [0.12, 0.22], [0.09, h * 0.5], [0.14, h * 0.6], [0.09, h * 0.7], [0.1, h - 0.15], [0.26, h - 0.06], [0.3, h - 0.04], [0.3, h], [0, h]], { seg: 12 }); }, x, 0, z));
}

// ------------------------------------------------------------------ furniture
/** Master's desk; sitter at -z. */
export function masterDesk(g, w = 2.6, d = 1.1, h = 0.84, o = {}) {
  const A = o.a || DOAK, B = o.b || DOAK2, hw = w / 2, hd = d / 2;
  g.m(B); g.bb(0, h - 0.035, 0, w, 0.07, d, 0.02);
  g.m(A); wrap(g, -hw + 0.04, hw - 0.04, -hd + 0.04, hd - 0.04, h - 0.14, 'ovolo', 0.04, 0.07, true);
  g.m(o.top || 'leather_green').c(0.8); g.bx(-hw + 0.15, h, -hd + 0.12, hw - 0.15, h + 0.004, hd - 0.12, 'y'); g.c(1);
  g.m(GILT).c(0.6); for (const s of [-1, 1]) { fy(g, -hw + 0.2, s * (hd - 0.17) - 0.006, hw - 0.2, s * (hd - 0.17) + 0.006, h + 0.006); fy(g, s * (hw - 0.2) - 0.006, -hd + 0.17, s * (hw - 0.2) + 0.006, hd - 0.17, h + 0.006); } g.c(1);
  const pw = w * 0.27;
  for (const s of [-1, 1]) {
    const cx = s * (hw - 0.08 - pw / 2);
    g.m(A); g.bb(cx, (h - 0.1) / 2 + 0.05, 0, pw, h - 0.2, d - 0.14, 0.012);
    g.bb(cx, 0.06, 0, pw + 0.06, 0.12, d - 0.08, 0.015);
    g.in(cx, 0, -hd + 0.07, PI, () => { for (let i = 0; i < 3; i++) { const y = 0.24 + i * ((h - 0.3) / 3); g.m(B).bb(0, y, 0.01, pw - 0.08, (h - 0.3) / 3 - 0.04, 0.025, 0.008); g.m(BRASS); g.bb(0, y, 0.035, 0.12, 0.02, 0.02, 0.005); } });
    g.in(cx + s * pw / 2, 0, 0, s * HP, () => { g.m(A); panelling(g, -hd + 0.12, hd - 0.12, 0.16, h - 0.16, 0, { nx: 1, ny: 1 }); });
  }
  g.m(A); g.bx(-hw + 0.08, 0.1, hd - 0.12, hw - 0.08, h - 0.1, hd - 0.07);
  g.bx(-hw + 0.1, h - 0.22, -hd + 0.08, hw - 0.1, h - 0.1, hd - 0.1);
  if (o.plain) panelling(g, -hw + 0.12, hw - 0.12, 0.14, h - 0.16, hd - 0.07, { nx: 4, ny: 1 });
  else gothicPanel(g, -hw + 0.12, hw - 0.12, 0.14, h - 0.16, hd - 0.07, { pitch: 0.36 });
  for (const s of [-1, 1]) { g.m(B); turned(g, s * (hw - 0.08), 0.1, hd - 0.07, h - 0.24, 0.04, 'col', 8); }
  C.rosette(g, 0, h * 0.5, hd - 0.04, 0.1);
}
/** High-backed master's chair facing +z. */
export function masterChair(g, o = {}) {
  const A = o.a || DOAK, H = o.h || 1.75, cl = o.cloth || [0.25, 0.04, 0.035];
  g.m(A); g.bb(0, 0.4, 0, 0.66, 0.08, 0.6, 0.015);
  for (const s of [-1, 1]) {
    turned(g, s * 0.3, 0, 0.26, 0.7, 0.04, 'leg'); g.bb(s * 0.3, H * 0.45, -0.27, 0.08, H * 0.9, 0.08, 0.012);
    if (o.plain) finial(g, s * 0.3, H * 0.9, -0.27, 0.2, 0.045); else pinnacle(g, s * 0.3, H * 0.9, -0.27, 0.35, 0.08);
    g.sweep(curve(5, (t) => [s * 0.31, 0.7 + 0.05 * (1 - t), lerp(-0.27, 0.32, t)]), C.scaleProf('rail', 0.08, 0.05), { closed: true, caps: true });
    g.bb(s * 0.3, 0.15, 0, 0.04, 0.05, 0.52, 0.008);
  }
  const top = H * 0.88, pts = o.plain ? shift(opening('segmental', 0.56, top - 0.4, 6, 0.15), 0, 0.4) : shift(opening('gothic', 0.56, top - 0.3, 6, 0.4), 0, 0.4);
  g.prism(pts, -0.3, -0.25, { bevel: 0.01 });
  g.m('velvet').c(cl); g.soft(0, 0.47, 0.02, 0.56, 0.08, 0.54, 0.035, 0.015);
  g.prism(o.plain ? shift(opening('segmental', 0.42, top - 0.7, 6, 0.1), 0, 0.6) : shift(opening('gothic', 0.42, top - 0.65, 6, 0.3), 0, 0.6), -0.25, -0.21, { bevel: 0.015 });
  g.c(1);
}
/** Seven-locked trunk with an opening lid. */
export function trunk7(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    const w = 1.5, h = 0.7, d = 0.85;
    R.solid(0, 0, w, d, h + 0.15, 0, { walk: false });
    R.geo((g) => {
      g.m(DOAK2);
      g.bx(-w / 2, 0.05, -d / 2, w / 2, h, -d / 2 + 0.05); g.bx(-w / 2, 0.05, d / 2 - 0.05, w / 2, h, d / 2); for (const s of [-1, 1]) g.bx(s * w / 2 - (s > 0 ? 0.05 : 0), 0.05, -d / 2, s * w / 2 + (s > 0 ? 0 : 0.05), h, d / 2);
      g.m('void'); g.hrect(-w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, 0.2);
      g.m('classes_foe').c(0.5, 0.6, 0.8); g.face([-w / 2 + 0.06, 0.45, -d / 2 + 0.06], [w / 2 - 0.06, 0.45, -d / 2 + 0.06], [w / 2 - 0.06, 0.45, d / 2 - 0.06], [-w / 2 + 0.06, 0.45, d / 2 - 0.06], [0, 1, 0], [[-2, -1], [2, -1], [2, 1], [-2, 1]]); g.c(1);
      g.m(IRON); for (const s of [-1, 1]) for (const q of [-1, 1]) { g.bb(s * w / 2, h / 2 + 0.02, q * d / 2, 0.08, h, 0.08, 0.015); g.bb(s * (w / 2 - 0.08), 0.04, q * (d / 2 - 0.08), 0.14, 0.08, 0.14, 0.01); }
      for (const y of [0.1, h - 0.04]) g.bb(0, y, d / 2 + 0.005, w, 0.05, 0.02, 0.005);
      for (let i = 0; i < 7; i++) {
        const lx = lerp(-w / 2 + 0.16, w / 2 - 0.16, i / 6), ly = h - 0.16 - (i % 2) * 0.1;
        g.m(i % 3 === 0 ? BRASS : i % 3 === 1 ? 'classes_silver' : COPPER);
        if (i % 2) cylV(g, lx, ly, d / 2, 0.06, 0.025, 10); else g.prism([[lx - 0.05, ly + 0.06], [lx + 0.05, ly + 0.06], [lx + 0.05, ly - 0.02], [lx, ly - 0.08], [lx - 0.05, ly - 0.02]], d / 2, d / 2 + 0.025);
        g.m('black'); discV(g, lx, ly + 0.01, d / 2 + 0.027, 0.014, 6); fz(g, lx - 0.006, ly - 0.03, lx + 0.006, ly, d / 2 + 0.027);
      }
      g.m(IRON); for (const s of [-1, 1]) ringV(g, s * (w / 2 + 0.02), h * 0.55, 0, 0.08, 0.014, 10, 3, HP);
    });
    const st = R.state('trunk7', { open: false }), q = cue(R, 0, h, 0);
    const L = R.light(0, h + 0.9, 0.5, { i: 3, r: 5, color: [0.5, 0.65, 1], mode: 'always', flicker: 0.1 }); L.on = st.open ? 1 : 0;
    const sp = R.sprite('wisp', 0, 0.5, 0, 0.5, 1.4, { color: [0.5, 0.65, 1], i: 0.4, always: true }); sp.on = st.open ? 1 : 0;
    R.mover(0, h, -d / 2, 0, (g) => {
      g.m(DOAK2); g.surf(1, 8, (u, v) => [lerp(-w / 2, w / 2, u), Math.sin(v * PI) * 0.16, v * d], { facing: [0, 1, 0] });
      const cap = curve(8, (v) => [v * d, Math.sin(v * PI) * 0.16]);
      for (const s of [-1, 1]) sidePrism(g, s * (w / 2 - 0.01), cap, 0.02);
      g.m('leather_red').c(0.3); g.hrect(-w / 2, 0, w / 2, d, 0.005, false); g.c(1);
      g.m(IRON); for (const k of [-0.6, -0.2, 0.2, 0.6]) g.surf(1, 8, (u, v) => [k * w * 0.7 + (u - 0.5) * 0.06, Math.sin(v * PI) * 0.16 + 0.008, v * d], { facing: [0, 1, 0] });
      g.bb(0, 0.01, d, w + 0.02, 0.04, 0.03, 0.008);
    }, (t, dt) => ({ rx: -1.75 * follow(st, 'f', st.open ? 1 : 0, dt, 1.2) }), {
      state: st, useY: 0.1, r: 0.8, pad: 2, prompt: '打开七重锁箱子 Open the seven-locked trunk',
      use: (m, c, W) => { st.open = !st.open; L.on = st.open ? 1 : 0; spriteOn(W, sp, st.open); q.sound(st.open ? 'secret_open' : 'door_close', 0.6); q.sound('clink', 0.5); if (st.open) q.say('第七重锁之下，是一个深不见底的坑。', 'Beneath the seventh lock lies a pit with no bottom.'); },
      actions: { unlock: (c, s, W) => { st.open = true; L.on = 1; spriteOn(W, sp, true); q.sound('secret_open', 0.6); } },
    });
  });
}
/** Rattling boggart wardrobe, back at z=0. */
export function boggartWardrobe(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0.4, 1.5, 0.8, 2.5, 0, { walk: false });
    const st = { k: 0, next: 4 }, q = cue(R, 0, 1.3, 0.8), hit = () => { st.k = 1.5; q.sound('knock', 0.8); q.sound('creak', 0.7); q.burst('dust', [0.6, 0.55, 0.5], 0.7); };
    R.mover(0, 0, 0.4, 0, (g) => {
      const w = 1.4, h = 2.3, d = 0.7;
      g.m(DOAK); g.bmm(-w / 2, 0.15, -d / 2, w / 2, h, d / 2, 0.02);
      for (const s of [-1, 1]) for (const k of [-1, 1]) g.ball(s * 0.6, 0.08, k * 0.27, 0.09, 8);
      g.m(DOAK2); wrap(g, -w / 2, w / 2, -d / 2, d / 2, h - 0.05, 'cornice', 0.1, 0.18, true); g.hrect(-w / 2 - 0.1, -d / 2 - 0.1, w / 2 + 0.1, d / 2 + 0.1, h + 0.13);
      g.prism(shift(archPts('ogee', 0.9, 0.4, 6, { rise: 0.4 }), 0, h + 0.12), d / 2 - 0.02, d / 2 + 0.04);
      for (const s of [-1, 1]) { finial(g, s * 0.65, h + 0.13, d / 2, 0.3, 0.05); g.m(DOAK); gothicPanel(g, s < 0 ? -0.64 : 0.03, s < 0 ? -0.03 : 0.64, 0.3, h - 0.15, d / 2, { n: 1, d: 0.03 }); g.m('classes_mirror').c(0.5); g.fill(shift(opening('gothic', 0.4, 1.5, 5, 0.3), s * 0.335, 0.45), d / 2 + 0.005); g.c(1).m(DOAK2); }
      g.m(BRASS); for (const s of [-1, 1]) g.ball(s * 0.07, 1.2, d / 2 + 0.06, 0.03, 6);
      g.m(IRON); chain(g, [-0.72, 1.5, d / 2 + 0.05], [0.72, 0.95, d / 2 + 0.05], 0.08, 0.05); chain(g, [-0.72, 0.95, d / 2 + 0.06], [0.72, 1.5, d / 2 + 0.06], 0.08, 0.05);
      g.m(BRASS).bb(0, 1.12, d / 2 + 0.1, 0.12, 0.13, 0.05, 0.015);
    }, (t, dt) => {
      st.next -= dt; if (st.next < 0) { st.k = 0.8; st.next = 6 + ((t * 7.3) % 6); }
      st.k = Math.max(0, st.k - dt * 1.2); const k = Math.min(1, st.k);
      return { rz: Math.sin(t * 38) * 0.025 * k, rx: Math.abs(Math.sin(t * 23)) * 0.02 * k, y: Math.abs(Math.sin(t * 19)) * 0.03 * k };
    }, { state: st, useY: 1.3, r: 0.9, prompt: '敲敲晃动的衣柜 Knock on the rattling wardrobe', use: hit, actions: { hit } });
  });
}

/** Wall rack of practice weapons and shields. */
export function weaponRack(g, w = 2.4) {
  g.m(DOAK);
  for (const s of [-1, 1]) { g.bb(s * w / 2, 1.0, 0.2, 0.08, 2.0, 0.3, 0.012); finial(g, s * w / 2, 2.0, 0.2, 0.2, 0.05); }
  for (const y of [0.15, 1.3, 1.9]) g.bb(0, y, 0.12, w, 0.08, 0.12, 0.01);
  const n = Math.floor(w / 0.3);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.2 + (i * (w - 0.4)) / (n - 1);
    g.in(x, 0.19, 0.24, [-0.06, 0, 0], () => {
      if (i % 3 === 2) { g.m(DOAK2).rod([0, 0, 0], [0, 2.1, 0], 0.02, 0.018, 6); g.m(STEEL); spindle(g, [0, 2.05, 0], [0, 2.45, 0], 0.05, 6, { sz: 0.3, peak: 0.3 }); }
      else { g.m(STEEL).c(0.8); g.prism([[-0.03, 1.0], [0.03, 1.0], [0.025, 0.15], [0, 0.02], [-0.025, 0.15]], -0.006, 0.006); g.c(1).m(BRASS).bb(0, 1.02, 0, 0.24, 0.03, 0.04, 0.01); g.ball(0, 1.25, 0, 0.03, 6); g.m('leather_black').cyl(0, 1.03, 0, 0.018, 0.018, 0.2, 6); }
    });
  }
}
export function shieldG(g, x, y, z, s, col, kind = 0) {
  g.in(x, y, z, 0, () => {
    if (kind === 0) {
      g.in(0, 0, 0, [HP, 0, 0], () => { g.m(DOAK2).lathe([[0.45, 0], [0.45, 0.04], [0.3, 0.08], [0, 0.1]], { seg: 20 }); g.m('paint').c(col); for (let i = 0; i < 4; i++) g.lathe([[0.42, 0.052], [0.3, 0.085], [0.1, 0.1]], { seg: 4, arc: PI / 4, phase: i * HP }); g.c(1).m(STEEL); g.torus(0, 0.04, 0, 0.45, 0.025, 20, 4); g.lathe([[0.12, 0.09], [0.1, 0.15], [0, 0.2]], { seg: 10, smooth: true }); });
    } else {
      const P = [[-0.35, 0.45], [0.35, 0.45], [0.35, 0.05], [0.25, -0.25], [0, -0.5], [-0.25, -0.25], [-0.35, 0.05]];
      g.m(STEEL).c(0.7).prism(P, 0, 0.05, { bevel: 0.015 }); g.m('paint').c(col).fill(P.map(([a, b]) => [a * 0.88, b * 0.88]), 0.053);
      g.m(GILT).c(0.8); stroke(g, [[-0.25, -0.05], [0, 0.2], [0.25, -0.05]], 0.08, 0.057); g.fill(starPts(5, 0.04, 0.1, HP, 0, -0.15), 0.057); g.c(1);
    }
  }, s);
}
export function crossedArms(g, x, y, z, s, col, kind) {
  g.in(x, y, z, 0, () => {
    for (const k of [-1, 1]) g.in(0, 0, 0.03, [0, 0, k * 0.75], () => { g.m(STEEL).prism([[-0.04, -0.5], [0.04, -0.5], [0.03, 0.8], [0, 0.95], [-0.03, 0.8]], -0.008, 0.008); g.m(BRASS).bb(0, -0.52, 0, 0.36, 0.04, 0.05, 0.01); g.ball(0, -0.82, 0, 0.04, 6); g.m('leather_black').cyl(0, -0.8, 0, 0.022, 0.022, 0.27, 6); });
    shieldG(g, 0, 0, 0.06, 1, col, kind);
  }, s);
}

// ------------------------------------------------------------------ drawings
/** Ink or chalk diagram of a dark creature. */
export function beastSketch(g, kind, cx, cy, s, z, w = 0.012) {
  const S = (pts, k = 1) => stroke(g, pts.map(([a, b]) => [cx + a * s, cy + b * s]), w * k, z);
  const Sm = (pts, k) => S(smooth(pts, 4), k), Ci = (x, y, r, ry = r) => stroke(g, circ(cx + x * s, cy + y * s, r * s, 16, 0, TAU, ry * s), w, z);
  if (kind === 0) { // werewolf-ish moon phases + paw
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.42; Ci(x, 0.55, 0.15); const k = (i - 2) / 2; if (i !== 2) S(circ(x, 0.55, 0.15 * Math.abs(k) * 0.8 + 0.01, 8, -HP, HP).map(([a, b]) => [i < 2 ? a : 2 * x - a, b])); }
    Ci(0, -0.35, 0.28, 0.22); for (let i = 0; i < 4; i++) { const a = 0.6 + i * 0.65; Ci(Math.cos(a) * 0.45, -0.3 + Math.sin(a) * 0.42, 0.1, 0.13); S([[Math.cos(a) * 0.58, -0.3 + Math.sin(a) * 0.58], [Math.cos(a) * 0.7, -0.3 + Math.sin(a) * 0.72]], 1.4); }
  } else if (kind === 1) { // grindylow
    Ci(0, 0.45, 0.25, 0.22); for (const k of [-1, 1]) { S([[k * 0.12, 0.64], [k * 0.25, 0.9], [k * 0.2, 0.58]]); Ci(k * 0.09, 0.48, 0.05); Sm([[k * 0.15, 0.15], [k * 0.5, 0.1], [k * 0.65, 0.35]], 1.5); for (let i = 0; i < 3; i++) S([[k * 0.65, 0.35], [k * (0.7 + i * 0.08), 0.55 - i * 0.1]]); }
    S([[-0.1, 0.35], [-0.05, 0.4], [0, 0.35], [0.05, 0.4], [0.1, 0.35]]); Ci(0, 0.0, 0.18, 0.25);
    for (let i = -2; i <= 2; i++) Sm([[i * 0.07, -0.2], [i * 0.18, -0.45], [i * 0.12 + 0.08, -0.7], [i * 0.25, -0.9]], 1.4);
  } else if (kind === 2) { // warding sigil
    Ci(0, 0, 0.9); Ci(0, 0, 0.72); const P = []; for (let i = 0; i <= 7; i++) { const a = HP + (i * 3 * TAU) / 7; P.push([Math.cos(a) * 0.72, Math.sin(a) * 0.72]); } S(P); Ci(0, 0, 0.18);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; glyph(g, cx + Math.cos(a) * 0.81 * s, cy + Math.sin(a) * 0.81 * s, 0.06 * s, z, i + 3, w * 0.8); }
  } else if (kind === 3) { // hooded dementor
    Sm([[0, 0.95], [0.2, 0.85], [0.25, 0.6], [0.45, 0.4], [0.4, -0.2], [0.5, -0.8]], 1.5); Sm([[0, 0.95], [-0.2, 0.85], [-0.25, 0.6], [-0.45, 0.4], [-0.4, -0.2], [-0.5, -0.8]], 1.5);
    S([[-0.5, -0.8], [-0.35, -0.65], [-0.25, -0.95], [-0.1, -0.7], [0, -1], [0.12, -0.7], [0.25, -0.92], [0.35, -0.65], [0.5, -0.8]]);
    Ci(0, 0.68, 0.12, 0.17); for (let i = 0; i < 6; i++) S([[-0.1 + i * 0.04, 0.55], [-0.08 + i * 0.035, 0.8]], 1.5);
    for (const k of [-1, 1]) { Sm([[k * 0.4, 0.35], [k * 0.7, 0.2], [k * 0.85, 0.3]], 1.5); for (let i = 0; i < 4; i++) S([[k * 0.85, 0.3], [k * 1.0, 0.45 - i * 0.1]]); Sm([[k * 0.15, 0.4], [k * 0.2, -0.2], [k * 0.15, -0.65]]); }
  } else if (kind === 4) { // duelling stances / wand movement
    Sm([[-0.9, -0.3], [-0.5, 0.5], [-0.1, -0.2], [0.3, 0.5], [0.8, 0.1]], 1.6); S([[0.6, 0.1], [0.8, 0.1], [0.75, 0.3]], 1.6);
    S(curve(40, (t) => [Math.cos(t * 12) * t * 0.35 - 0.4, Math.sin(t * 12) * t * 0.35 - 0.6])); S([[0.2, -0.8], [0.45, -0.4], [0.5, -0.65], [0.85, -0.35]], 1.6);
  } else { // dragon wing / bat
    for (const k of [-1, 1]) { S([[0, 0.1], [k * 0.4, 0.5], [k * 1.0, 0.3]], 1.6); for (const [a, b] of [[0.8, -0.2], [0.5, -0.35], [0.2, -0.3]]) S([[k * 0.4, 0.5], [k * a, b]]); S([[k * 1.0, 0.3], [k * 0.82, 0.05], [k * 0.8, -0.2], [k * 0.62, -0.15], [k * 0.5, -0.35], [k * 0.35, -0.2], [k * 0.2, -0.3], [0, -0.2]]); }
    Ci(0, 0, 0.1, 0.3); Ci(0, 0.4, 0.1); Sm([[0, -0.3], [0.1, -0.6], [-0.1, -0.85]], 1.4);
  }
}
/** Hanging teaching chart on rollers. */
export function chartScroll(g, r, x, y, z, w, h, kind) {
  g.in(x, y, z, 0, () => {
    g.m(DOAK2); for (const yy of [0, h]) { g.rod([-w / 2 - 0.06, yy, 0.06], [w / 2 + 0.06, yy, 0.06], 0.025, 0.025, 6); for (const s of [-1, 1]) g.ball(s * (w / 2 + 0.08), yy, 0.06, 0.035, 6); }
    g.m('rope'); g.tube([[-w * 0.35, h, 0.06], [0, h + 0.3, 0.02], [w * 0.35, h, 0.06]], 0.006, { seg: 3 });
    g.m('classes_parch'); gradPanel(g, -w / 2, 0, w / 2, h, 0.06, (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v); const k = 0.62 + 0.38 * Math.min(1, e * 5); return [k, k * 0.96, k * 0.9]; }, 6);
    g.m('classes_ink'); stroke(g, [[-w / 2 + 0.06, 0.08], [w / 2 - 0.06, 0.08], [w / 2 - 0.06, h - 0.08], [-w / 2 + 0.06, h - 0.08], [-w / 2 + 0.06, 0.08]], 0.01, 0.063);
    const s = Math.min(w, h) * 0.36; beastSketch(g, kind, 0, h * 0.58, s, 0.064, 0.012);
    scribble(g, r, -w / 2 + 0.14, w / 2 - 0.14, h * 0.2, 3, 0.07, 0.064, 0.006);
  });
}
export function grimPicture(g, r, x, y, z, w, h, kind) {
  g.in(x, y, z, 0, () => {
    g.m(DOAK); frameRect(g, -w / 2, -h / 2, w / 2, h / 2, 0, 0.12, 0.08); g.m(GILT).c(0.5); frameRect(g, -w / 2, -h / 2, w / 2, h / 2, 0.02, 0.03, 0.05); g.c(1);
    const bg = [[0.16, 0.05, 0.03], [0.05, 0.08, 0.1], [0.12, 0.1, 0.05]][kind % 3];
    g.m('matte'); gradPanel(g, -w / 2, -h / 2, w / 2, h / 2, 0.03, (u, v) => mul(bg, 0.25 + 1.1 * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.6) * 1.8)), 6);
    g.m('paint').c(0.4, 0.36, 0.28); discV(g, w * 0.22, h * 0.25, 0.034, Math.min(w, h) * 0.12, 16);
    g.m('black').c(1);
    // silhouetted figures and dead trees
    const base = -h / 2;
    g.fill([[-w / 2, base], [w / 2, base], [w / 2, base + h * 0.2], [w * 0.1, base + h * 0.28], [-w * 0.2, base + h * 0.18], [-w / 2, base + h * 0.25]], 0.037);
    const fig = (fx, s) => g.in(fx, base + h * 0.18, 0.038, 0, () => g.fill([[-0.25, 0], [0.25, 0], [0.15, 0.8], [0.35, 1.0], [0.12, 0.95], [0.1, 1.15], [0, 1.25], [-0.1, 1.15], [-0.12, 0.95], [-0.3, 0.7]], 0), s);
    fig(-w * 0.1, h * 0.45); if (kind % 2) fig(w * 0.2, h * 0.3);
    const tree = (tx, ty, a, l, dpt) => { const ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l; stroke(g, [[tx, ty], [ex, ey]], l * 0.12, 0.038); if (dpt) { tree(ex, ey, a + 0.5, l * 0.65, dpt - 1); tree(ex, ey, a - 0.45, l * 0.6, dpt - 1); } };
    tree(kind % 2 ? -w * 0.35 : w * 0.3, base + h * 0.15, HP + 0.1, h * 0.28, 3);
  });
}

/** Shelf of jars and curios inside a bookcase carcass. */
export function curioCase(R, x0, x1, h, key, o = {}) {
  const r = R.sub(key), d = o.d || 0.45, slots = [];
  R.solid((x0 + x1) / 2, d / 2 + 0.05, x1 - x0, d + 0.1, Math.min(h, 3));
  const fill = (g, xa, xb, y, sh, zf, i, j) => { if (y > (o.maxY || 3.2) || (o.mixBooks && (i + j) % 3 === 0)) return false; slots.push([xa, xb, y, sh, zf - 0.14, i, j]); return true; };
  const opt = { d, mat: DOAK, mat2: DOAK2, dark: true, shelf: o.shelf || 0.5, cup: o.cup ?? 0.8, arch: o.arch ?? true, crest: o.crest, fill, near: 2.4, mid: 3.6, bay: o.bay || 1.2 };
  bookcase(R.g, x0, x1, h, R.sub(key + 'b'), opt);
  let brk = o.brk ?? 3;
  for (const [xa, xb, y, sh, z] of slots) {
    let x = xa + 0.12;
    while (x < xb - 0.1) {
      const k = r(), col = r.pick(BRINES);
      if (k < 0.42) { const i = r.int(0, 3), s = Math.min(1.25, (sh - 0.06) / 0.4) * (0.85 + r() * 0.2); R.prop((r() < (o.glow ?? 0.35) ? 'cl_jar' : 'cl_djar') + i, x, y, z + jit(r, 0.04), jit(r, 0.5), { tint: mul(deep(col, 1.5), 0.9), s }); x += 0.2 * s + 0.03; }
      else if (k < 0.55 && x < xb - 0.2) { const n = r() < 0.6 ? 'cl_sjar' : 'cl_sjar2', s = Math.min(1, (sh - 0.04) / 0.44); if (brk > 0 && y < 1.8) { brk--; R.breakable(n, x + 0.05, y, z, r() * 6, { tint: col, color: col, s }); } else R.prop(n, x + 0.05, y, z, r() * 6, { tint: col, s }); x += 0.32; }
      else if (k < 0.65) { R.prop(r.pick(['cl_skull', 'cl_claw', 'cl_hand', 'cl_sneak', 'cl_hourglass']), x + 0.03, y, z, jit(r, 0.5), { s: 1.1 }); x += 0.28; }
      else if (k < 0.85 && x < xb - 0.3) { R.prop('cl_dstack' + r.int(0, 1), x + 0.1, y, z, r() * 6, { s: 0.9 }); x += 0.4; }
      else x += 0.15;
    }
  }
}
void fzn; void rail; void stile; void bone; void bracket; void gear; void scrollLeg; void tmpl; void put; void mix; void ease; void clamp; void DSPINES; void ringV;
