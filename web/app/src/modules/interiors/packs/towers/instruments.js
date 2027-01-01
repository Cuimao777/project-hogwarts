// Whirring silver instruments on spindle-legged tables.
import { TAU, PI, lerp, curve, smooth, turned, finial, ringV, hoop, discV, gear, limb, scrollLeg, starPts, fxAt, spriteI, follow } from './util.js';

const S = 'towers_silver', G = 'towers_gilt';

// Each instrument: base(g) static, parts: [{at, build, anim(ph, t)}], puff: [x,y,z] | null, speed
const foot = (g, r = 0.09) => g.lathe([[r, 0], [r, 0.012], [r * 0.7, 0.025], [r * 0.3, 0.04], [r * 0.18, 0.07]], { seg: 14 });
const stem = (g, y0, y1, r = 0.01) => g.lathe([[r * 1.6, y0], [r, y0 + 0.03], [r * 1.8, (y0 + y1) / 2], [r, (y0 + y1) / 2 + 0.03], [r, y1]], { seg: 8 });
const funnel = (g, x, y, z, h = 0.12) => g.lathe([[0.012, 0], [0.01, h * 0.7], [0.025, h], [0.02, h], [0.008, h * 0.8]], { x, y, z, seg: 8 });

export const INSTRUMENTS = [
  { // armillary whirligig
    id: 'armil', r: 0.16, speed: 1.6,
    base(g) { g.m(S); foot(g); stem(g, 0.06, 0.16); g.tube(curve(12, (t) => { const a = lerp(-PI * 0.95, -PI * 0.05, t); return [Math.cos(a) * 0.16, 0.32 + Math.sin(a) * 0.16, 0]; }), 0.008, { seg: 5 }); },
    parts: [
      { at: [0, 0.32, 0], build(g) { g.m(S); ringV(g, 0, 0, 0, 0.14, 0.007, 24, 4); ringV(g, 0, 0, 0, 0.14, 0.007, 24, 4, PI / 2); g.in(0, 0, 0, [0.4, 0, 0], () => hoop(g, 0, 0, 0, 0.135, 0.03, 0.005, 24)); g.rod([0, -0.15, 0], [0, 0.17, 0], 0.005, 0.005, 4); g.m(G); g.ball(0, 0, 0, 0.035, 10); finial(g, 0, 0.16, 0, 0.06, 0.012, 6); }, anim: (p) => ({ ry: p }) },
      { at: [0, 0.32, 0], build(g) { g.m(S); g.in(0, 0, 0, [1.1, 0, 0.3], () => { g.torus(0, 0, 0, 0.09, 0.006, 18, 4); g.ball(0.09, 0, 0, 0.018, 6); }); }, anim: (p) => ({ ry: -p * 1.7, rx: Math.sin(p * 0.5) * 0.6 }) },
    ],
  },
  { // anemometer / spinning cups
    id: 'cups', r: 0.17, speed: 5, puff: [0, 0.5, 0],
    base(g) { g.m(S); foot(g, 0.1); g.lathe([[0.02, 0.06], [0.06, 0.1], [0.07, 0.15], [0.05, 0.2], [0.015, 0.23], [0.012, 0.42]], { seg: 12, smooth: true }); funnel(g, 0, 0.4, 0, 0.1); },
    parts: [{ at: [0, 0.32, 0], build(g) { g.m(S); g.cyl(0, -0.02, 0, 0.022, 0.022, 0.04, 8, 3); for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU, () => { g.rod([0, 0, 0], [0.13, 0, 0], 0.005, 0.005, 4, false); g.in(0.14, 0, 0, [PI / 2, 0, 0], () => { g.lathe([[0, -0.03], [0.025, -0.02], [0.035, 0.01]], { seg: 8, smooth: true }); g.lathe([[0.035, 0.01], [0.025, -0.018], [0, -0.027]], { seg: 8 }); }); }); }, anim: (p) => ({ ry: p }) }],
  },
  { // clockwork gear train
    id: 'gears', r: 0.18, speed: 1.2, puff: [0.1, 0.46, -0.03],
    base(g) {
      g.m('towers_ebony'); g.bb(0, 0.025, 0, 0.36, 0.05, 0.14, 0.012);
      g.m(S); for (const s of [-1, 1]) { turned(g, s * 0.15, 0.05, -0.03, 0.36, 0.012, 'col', 6); finial(g, s * 0.15, 0.41, -0.03, 0.06, 0.015, 6); }
      g.tube(curve(10, (t) => [lerp(-0.15, 0.15, t), 0.38 + Math.sin(t * PI) * 0.08, -0.03]), 0.008, { seg: 5 });
      g.rod([-0.15, 0.2, -0.03], [0.15, 0.2, -0.03], 0.006, 0.006, 4); g.rod([-0.15, 0.31, -0.03], [0.15, 0.31, -0.03], 0.006, 0.006, 4);
      g.rod([0.1, 0.42, -0.03], [0.1, 0.44, -0.03], 0.01, 0.01, 4); funnel(g, 0.1, 0.41, -0.03, 0.06);
      for (const [x, y] of [[-0.06, 0.2], [0.065, 0.2], [0.02, 0.31]]) g.rod([x, y, -0.03], [x, y, 0.03], 0.006, 0.006, 4);
    },
    parts: [
      { at: [-0.06, 0.2, 0.01], build(g) { g.m(S); gear(g, 0.085, 16, 0.012, 3); }, anim: (p) => ({ rz: p }) },
      { at: [0.065, 0.2, 0.01], build(g) { g.m(G); gear(g, 0.05, 10, 0.012, 2); }, anim: (p) => ({ rz: -p * 1.6 }) },
      { at: [0.02, 0.31, 0.025], build(g) { g.m(S); gear(g, 0.06, 12, 0.01, 3); }, anim: (p) => ({ rz: p * 1.33 }) },
    ],
  },
  { // puffing retort with a spinning helix
    id: 'retort', r: 0.15, speed: 3, puff: [0, 0.56, 0],
    base(g) {
      g.m(S); for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => limb(g, [[0, 0, 0.11], [0, 0.08, 0.1], [0, 0.14, 0.06]], 0.008, 0.01, 4, 3));
      g.lathe([[0, 0.08], [0.06, 0.1], [0.1, 0.16], [0.09, 0.22], [0.04, 0.27], [0.02, 0.3], [0.02, 0.5]], { seg: 14, smooth: true });
      funnel(g, 0, 0.48, 0, 0.08);
      g.m(G); g.torus(0, 0.17, 0, 0.1, 0.008, 16, 4);
      g.m(S); limb(g, [[0.08, 0.2, 0], [0.15, 0.26, 0], [0.16, 0.36, 0], [0.12, 0.4, 0]], 0.014, 0.008, 5, 3); g.ball(0.12, 0.41, 0, 0.025, 8);
    },
    parts: [{ at: [0, 0.3, 0], build(g) { g.m(S); for (let k = 0; k < 2; k++) g.tube(curve(30, (t) => [Math.cos(t * 12 + k * PI) * 0.06, t * 0.18, Math.sin(t * 12 + k * PI) * 0.06]), 0.007, { seg: 4 }); for (const y of [0, 0.18]) { g.torus(0, y, 0, 0.06, 0.006, 14, 3); g.rod([-0.06, y, 0], [0.06, y, 0], 0.005, 0.005, 3, false); } }, anim: (p) => ({ ry: p }) }],
  },
  { // gyroscope
    id: 'gyro', r: 0.15, speed: 2.2,
    base(g) { g.m(S); foot(g); stem(g, 0.06, 0.14); for (const s of [-1, 1]) limb(g, [[0, 0.13, 0], [s * 0.12, 0.17, 0], [s * 0.155, 0.3, 0]], 0.01, 0.008, 5, 4); },
    parts: [
      { at: [0, 0.3, 0], build(g) { g.m(S); ringV(g, 0, 0, 0, 0.145, 0.009, 24, 4); }, anim: (p) => ({ rx: p * 0.7 }) },
      { at: [0, 0.3, 0], build(g) { g.m(S); g.torus(0, 0, 0, 0.115, 0.008, 22, 4); g.rod([0, -0.11, 0], [0, 0.11, 0], 0.005, 0.005, 4); g.m(G); g.lathe([[0, -0.02], [0.07, -0.012], [0.075, 0], [0.07, 0.012], [0, 0.02]], { seg: 16 }); }, anim: (p) => ({ rx: p * 0.7, rz: p * 1.3 }) },
    ],
  },
  { // Newton's cradle-like swinging orbs / pendulum governor
    id: 'governor', r: 0.15, speed: 4,
    base(g) { g.m(S); foot(g, 0.1); g.lathe([[0.05, 0.05], [0.05, 0.1], [0.03, 0.12], [0.012, 0.13], [0.012, 0.46]], { seg: 10 }); finial(g, 0, 0.46, 0, 0.07, 0.018, 6); g.m(G); g.in(0, 0.09, 0.052, 0, () => { discV(g, 0, 0, 0, 0.03, 12); }); },
    parts: [{ at: [0, 0.44, 0], build(g) { g.m(S); g.cyl(0, -0.02, 0, 0.02, 0.02, 0.03, 8, 3); g.cyl(0, -0.2, 0, 0.022, 0.022, 0.03, 8, 3); for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { g.rod([0, 0, 0], [0.11, -0.13, 0], 0.005, 0.005, 4, false); g.rod([0.07, -0.085, 0], [0.01, -0.185, 0], 0.004, 0.004, 4, false); g.ball(0.115, -0.14, 0, 0.032, 10); }); }, anim: (p, t) => ({ ry: p, y: Math.sin(t * 1.3) * 0.008 }) }],
  },
  { // sneakoscope-like spinning top in a cradle, with dial
    id: 'scope', r: 0.14, speed: 6, puff: [0, 0.4, 0],
    base(g) { g.m(S); foot(g, 0.1); g.lathe([[0.03, 0.06], [0.09, 0.1], [0.1, 0.12], [0.09, 0.12], [0, 0.09]], { seg: 14 }); for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => limb(g, [[0, 0.11, 0.1], [0, 0.25, 0.13], [0, 0.36, 0.05], [0, 0.38, 0]], 0.006, 0.006, 4, 4)); g.ball(0, 0.385, 0, 0.018, 6); },
    parts: [{ at: [0, 0.11, 0], build(g) { g.m('towers_memory').c(0.22, 0.4, 0.3); g.lathe([[0, 0], [0.05, 0.07], [0.075, 0.13], [0.05, 0.19], [0.01, 0.23], [0, 0.25]], { seg: 12, smooth: true }); g.c(1).m(S); g.torus(0, 0.13, 0, 0.076, 0.007, 14, 3); g.tube(curve(16, (t) => { const r = 0.078 * Math.sin(t * PI) + 0.004; return [Math.cos(t * 9) * r, 0.02 + t * 0.21, Math.sin(t * 9) * r]; }), 0.005, { seg: 3 }); }, anim: (p, t) => ({ rx: 0.12 * Math.sin(t * 2.1), rz: 0.12 * Math.cos(t * 2.1), ry: p }) }],
  },
  { // balance with orbiting moons
    id: 'mobile', r: 0.2, speed: 0.9,
    base(g) { g.m(S); foot(g, 0.1); stem(g, 0.06, 0.5, 0.011); g.m(G); finial(g, 0, 0.5, 0, 0.08, 0.02, 6); },
    parts: [
      { at: [0, 0.44, 0], build(g) { g.m(S); g.tube(curve(10, (t) => [lerp(-0.2, 0.2, t), 0.03 * Math.cos(t * PI * 2), 0]), 0.006, { seg: 4 }); for (const s of [-1, 1]) { g.rod([s * 0.2, 0.03, 0], [s * 0.2, -0.08 - (s > 0 ? 0.06 : 0), 0], 0.003, 0.003, 3, false); g.ball(s * 0.2, -0.11 - (s > 0 ? 0.06 : 0), 0, s > 0 ? 0.04 : 0.03, 10); } }, anim: (p, t) => ({ ry: p, rz: Math.sin(t * 1.1) * 0.08 }) },
      { at: [0, 0.26, 0], build(g) { g.m(G); for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { g.rod([0, 0, 0], [0.12, 0.04, 0], 0.004, 0.004, 3, false); g.in(0.13, 0.05, 0, 0, () => g.prism(starPts(5, 0.015, 0.035), -0.004, 0.004)); }); }, anim: (p) => ({ ry: -p * 1.5 }) },
    ],
  },
  { // bellows engine with piston wheel
    id: 'engine', r: 0.18, speed: 3, puff: [-0.1, 0.47, 0],
    base(g) {
      g.m('towers_ebony'); g.bb(0, 0.02, 0, 0.36, 0.04, 0.18, 0.01);
      g.m(S); g.in(-0.06, 0.16, 0, [0, 0, PI / 2], () => g.lathe([[0, -0.1], [0.06, -0.09], [0.08, -0.05], [0.08, 0.06], [0.06, 0.1], [0, 0.11]], { seg: 14, smooth: true }));
      for (const x of [-0.12, 0]) g.bx(x - 0.01, 0.04, -0.05, x + 0.01, 0.1, 0.05);
      g.m(G); for (const x of [-0.1, -0.02]) g.in(x, 0.16, 0, [0, 0, PI / 2], () => g.torus(0, 0, 0, 0.081, 0.007, 14, 3));
      g.m(S); g.cyl(-0.1, 0.22, 0, 0.018, 0.016, 0.18, 8, 0); funnel(g, -0.1, 0.39, 0, 0.08);
      g.bb(0.11, 0.1, -0.05, 0.03, 0.13, 0.03, 0.005); g.rod([0.11, 0.16, -0.05], [0.11, 0.16, 0.06], 0.008, 0.008, 5);
      g.rod([0.04, 0.16, 0.0], [0.08, 0.16, 0.0], 0.025, 0.025, 8);
    },
    parts: [{ at: [0.11, 0.16, 0.05], build(g) { g.m(S); ringV(g, 0, 0, 0, 0.09, 0.012, 20, 4); for (let i = 0; i < 3; i++) g.in(0, 0, 0, [0, 0, (i / 3) * PI], () => g.bx(-0.09, -0.005, -0.005, 0.09, 0.005, 0.005)); g.m(G); g.ball(0.05, 0, 0.015, 0.014, 6); }, anim: (p) => ({ rz: p }) }],
  },
  { // astrolabe
    id: 'astro', r: 0.15, speed: 0.5,
    base(g) { g.m(S); foot(g); stem(g, 0.06, 0.12); g.m(G); g.in(0, 0.28, 0, [PI / 2, 0, 0], () => { g.cyl(0, -0.01, 0, 0.15, 0.15, 0.015, 24, 3); g.torus(0, 0.006, 0, 0.145, 0.01, 24, 4); }); g.m(S); ringV(g, 0, 0.46, 0, 0.025, 0.006, 10, 3); },
    parts: [{ at: [0, 0.28, 0.015], build(g) { g.m(S); ringV(g, 0, 0.03, 0, 0.09, 0.006, 18, 3); ringV(g, 0, 0, 0, 0.13, 0.005, 22, 3); g.bx(-0.16, -0.006, 0, 0.16, 0.006, 0.008); for (let i = 0; i < 5; i++) g.in(0, 0, 0, [0, 0, i * 1.25], () => g.prism([[0.04, -0.01], [0.12, 0], [0.04, 0.01]], 0, 0.006)); g.ball(0, 0, 0.01, 0.015, 6); }, anim: (p) => ({ rz: p }) }],
  },
];

/** Spindle-legged table. kind 0 round tripod, 1 oval four-leg, 2 tall gueridon. */
export const TABLES = [
  { r: 0.36, h: 0.86, slots: [[0, 0]] },
  { r: 0.5, h: 0.8, sx: 1.35, slots: [[-0.3, 0.02], [0.3, -0.03], [0, 0.2]] },
  { r: 0.26, h: 1.08, slots: [[0, 0]] },
];
function spindleTable(g, k) {
  const T = TABLES[k], { r, h } = T;
  g.m('towers_walnut');
  const top = () => { g.lathe([[0, h - 0.035], [r - 0.02, h - 0.035], [r, h - 0.02], [r - 0.01, h], [0, h]], { seg: 28 }); g.lathe([[r * 0.86, h - 0.1], [r * 0.88, h - 0.1], [r * 0.88, h - 0.035]], { seg: 24 }); };
  if (T.sx) g.in(0, 0, 0, 0, top, [T.sx, 1, 0.8]); else top();
  g.m(G).c(0.8);
  if (T.sx) g.in(0, 0, 0, 0, () => g.torus(0, h - 0.02, 0, r, 0.006, 28, 3), [T.sx, 1, 0.8]); else g.torus(0, h - 0.02, 0, r, 0.006, 28, 3);
  g.c(1).m('towers_walnut');
  const legP = (hh) => [[0.012, 0], [0.02, 0.03], [0.012, 0.07], [0.016, hh * 0.4], [0.026, hh * 0.55], [0.014, hh * 0.62], [0.022, hh * 0.68], [0.014, hh * 0.72], [0.022, hh - 0.1], [0.026, hh - 0.04]];
  if (k === 1) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.lathe(legP(h), { x: sx * 0.42, z: sz * 0.22, seg: 7 });
    g.in(0, 0, 0, 0, () => g.lathe([[0, 0.2], [0.36, 0.2], [0.37, 0.215], [0.36, 0.23], [0, 0.23]], { seg: 20 }), [1.3, 1, 0.75]);
  } else if (k === 0) {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.lathe(legP(h), { x: Math.cos(a) * 0.25, z: Math.sin(a) * 0.25, seg: 7 }); g.rod([Math.cos(a) * 0.25, 0.25, Math.sin(a) * 0.25], [0, 0.25, 0], 0.01, 0.01, 5); }
    g.lathe([[0, 0.22], [0.1, 0.24], [0.1, 0.26], [0, 0.26]], { seg: 12 }); finial(g, 0, 0.26, 0, 0.12, 0.03, 6);
  } else {
    g.lathe([[0.03, 0.15], [0.045, 0.25], [0.02, 0.4], [0.035, 0.6], [0.016, 0.7], [0.018, h - 0.15], [0.05, h - 0.05]], { seg: 8 });
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => scrollLeg(g, 0.3, 0.24, 0.018, 5));
    g.torus(0, 0.55, 0, 0.12, 0.01, 14, 4); for (let i = 0; i < 3; i++) g.rod([0, 0.55, 0], [Math.cos(i * 2.09) * 0.12, 0.55, Math.sin(i * 2.09) * 0.12], 0.007, 0.007, 4);
  }
}

export function registerInstruments(K) {
  TABLES.forEach((T, k) => K.def('towers_itable' + k, (g) => spindleTable(g, k), { size: [T.r * 2 * (T.sx || 1), T.h, T.r * 2], solid: T.sx ? { w: T.r * 2 * T.sx * 0.9, d: T.r * 1.5, h: T.h } : { r: T.r * 0.9, h: T.h }, shadow: 0.3 }));
  for (const I of INSTRUMENTS) K.def('towers_i_' + I.id, (g) => I.base(g), { size: [I.r * 2, 0.5, I.r * 2], dist: 40 });
}

/** Shared clock for all instruments so one switch can whip them into a frenzy. */
export function instrumentBank(R) {
  const st = R.state('instruments', { boost: 0 });
  const bank = { ph: 0, k: 1, puffs: [], n: 0 };
  R.update((dt, t, W) => {
    st.boost = Math.max(0, st.boost - dt * 0.25);
    bank.k = follow(bank.k, 1 + st.boost * 5, dt, 3);
    bank.ph += dt * bank.k;
    for (const p of bank.puffs) {
      // rhythmic little puffs
      const c = (t * p.rate + p.off) % 1, e = c < 0.35 ? Math.sin((c / 0.35) * PI) : 0;
      spriteI(W, p.s, Math.round((0.12 + e * 0.6 + st.boost * 0.5) * 20) / 20);
      p.acc = (p.acc || 0) + dt;
      if (c < 0.05 && p.acc > 1 && W.ctx?.particles) { p.acc = 0; p.fx.emit({ count: 3, velocity: [0, 0.45, 0], speed: 0.08, life: 1.6, size: 0.05, sizeEnd: 0.22, color: [0.75, 0.8, 0.78], alpha: 0.22, alphaEnd: 0, intensity: 0.35, additive: 0.3, drag: 1, shape: 'smoke', turbulence: 0.2 }); }
    }
  });
  bank.add = (idx, x, y, z, yaw = 0, s = 1.25) => {
    const I = INSTRUMENTS[idx % INSTRUMENTS.length], n = bank.n++;
    R.prop('towers_i_' + I.id, x, y, z, yaw, { s });
    R.at(x, y, z, yaw, () => {
      I.parts.forEach((P, j) => {
        const off = n * 1.37;
        R.mover(P.at[0] * s, P.at[1] * s, P.at[2] * s, 0, P.build, (t) => { const o = P.anim(bank.ph * I.speed + off, t + off); o.s = s; return o; }, { key: `towers_i_${I.id}_${j}`, pad: 0.5 });
      });
      if (I.puff) {
        const [px, py, pz] = I.puff.map((v) => v * s);
        const sp = R.sprite('wisp', px, py - 0.02, pz, 0.1, 0.55, { i: 0.4, a: 0.8, color: [0.75, 0.9, 0.82], always: true });
        bank.puffs.push({ s: sp, rate: 0.25 + ((n * 0.37) % 0.2), off: n * 0.61, fx: fxAt(R, px, py, pz) });
      }
    });
    return I;
  };
  bank.table = (k, x, z, yaw, list, y = 0) => {
    const T = TABLES[k];
    R.prop('towers_itable' + k, x, y, z, yaw);
    R.at(x, y, z, yaw, () => list.forEach((idx, i) => { const q = T.slots[i]; if (q) bank.add(idx, q[0], T.h, q[1], i * 0.7 - 0.3, k === 1 && i === 2 ? 0.9 : k === 1 ? 1.35 : 1.5); }));
  };
  bank.use = (x, y, z) => {
    const fx = fxAt(R, x, y, z);
    R.use(x, y, z, '拨动银器 Wind the silver instruments', () => { st.boost = 1; fx.sound('tick', 0.8); fx.sound('clink', 0.5); fx.burst('poof', [0.8, 0.9, 0.85], 0.4, 0.2); fx.say('银器嗡嗡作响，喷出一小股一小股的烟雾。', 'The silver instruments whir and emit little puffs of smoke.'); }, { id: 'instruments', r: 0.6 });
  };
  return bank;
}
