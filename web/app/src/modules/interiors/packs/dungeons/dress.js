// Reusable dressing for the dungeons: fixtures, brewing stations, jar shelving, masonry.
import { flameAt, scaleProf, corbel } from '../../lib.js';
import { PI, TAU, clamp, lerp, curve, smooth, v3, archFn, archPts, opening, shift, offset2, BREWS, BRINES, BOTTLES, TOMES, TORCH, CANDLE, GHOST, mul, mix, put, cached, ell, limb, chain, ring, topAt, halfAt, stroke, circ, ceilHere, cue, recolor, follow, glowDisc, deep } from './common.js';
import { JARS, TJARS, JAR_R, JAR_H, CHEAP, CHEAP_R, CHEAP_H, POT, CANDLE_SET, ladleGeo, potGeo, skullGeo, boneGeo } from './props.js';

// ------------------------------------------------------------------ light fixtures
function torchGeo(g) {
  g.m('dungeons_iron');
  g.prism([[0, -0.28], [0.06, -0.16], [0.07, 0.14], [0, 0.26], [-0.07, 0.14], [-0.06, -0.16]], 0, 0.025, { back: false, bevel: 0.008 });
  for (const y of [-0.15, 0.13]) g.ball(0, y, 0.03, 0.016, 5);
  limb(g, [[0, -0.14, 0.02], [0, -0.16, 0.14], [0, -0.06, 0.26], [0, 0.04, 0.3]], 0.016, 0.014, 5, 3);
  limb(g, [[0, 0.08, 0.02], [0, 0.1, 0.16], [0, 0.06, 0.3]], 0.013, 0.013, 5, 2);
  g.tube(curve(10, (t) => { const a = t * 5, r = 0.07 * (1 - t * 0.7); return [0, -0.02 + Math.sin(a) * r, 0.13 + Math.cos(a) * r]; }), 0.008, { seg: 4 });
  g.in(0, -0.22, 0.26, [0.22, 0, 0], () => {
    g.m('dungeons_wood').cyl(0, 0, 0, 0.022, 0.034, 0.52, 7, 3);
    g.m('dungeons_iron'); g.torus(0, 0.27, 0, 0.04, 0.012, 8, 3); g.cyl(0, 0.4, 0, 0.04, 0.05, 0.04, 8, 0);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.tube([[Math.cos(a) * 0.04, 0.42, Math.sin(a) * 0.04], [Math.cos(a) * 0.085, 0.52, Math.sin(a) * 0.085], [Math.cos(a) * 0.08, 0.62, Math.sin(a) * 0.08], [Math.cos(a) * 0.1, 0.67, Math.sin(a) * 0.1]], (t) => 0.011 - t * 0.006, { seg: 3 }); }
    g.torus(0, 0.56, 0, 0.086, 0.009, 10, 3);
    g.m('coals').lathe([[0.04, 0.44], [0.07, 0.52], [0.06, 0.6], [0, 0.63]], { seg: 7 });
  });
}
/** Forged basket torch on the wall plane z=0 of the given frame. */
export function dtorch(R, x, y, z, yaw = 0, o = {}) {
  return R.at(x, y, z, yaw, () => {
    R.geo(() => { put(R.d, 'dtorch', torchGeo, 0, 0, 0); if (o.stain !== false) R.fx.wallStain(0, 1.15, 0.012, 0.9, 1.6, 0.55); });
    const col = o.color || TORCH;
    const f = R.sprite('torch', 0, 0.36, 0.4, 0.12, 0.4, { i: o.fi || 1, min: o.min, color: o.tint });
    const h = R.sprite('halo', 0, 0.6, 0.45, 1.0, 1.0, { i: o.halo ?? 0.12, color: col, min: o.min });
    const l = o.light === false ? null : R.light(0, 0.75, o.out ?? 0.85, { i: o.light || 10, r: o.r || 9, color: col, flicker: 0.16, min: o.min, vol: o.vol ?? 0.2 });
    if (o.glow !== false) R.glow(0, 0.6, 0.03, 1.5, [0, 0, 1], col, 0.08);
    if (o.interact !== false) R.flame([f, h], { light: l, kind: 'torch', lit: o.lit });
    return l;
  });
}
/** Cluster of melted candles. */
export function dcandles(R, x, y, z, o = {}) {
  const yaw = o.yaw ?? ((x * 7.1 + z * 3.3) % TAU), c = Math.cos(yaw), s = Math.sin(yaw), k = o.s || 1;
  R.prop('dg_candles', x, y, z, yaw, { s: k });
  const fs = CANDLE_SET.slice(0, o.n || 4).map(([a, b, h]) => flameAt(R, x + (a * c + b * s) * k, y + h * k, z + (-a * s + b * c) * k, { w: 0.024, h: 0.075, min: o.min, always: o.always }));
  const l = o.light ? R.light(x, y + 0.55, z, { i: o.light, r: o.r || 5.5, color: o.color || CANDLE, flicker: 0.12, vol: 0.15, mode: o.mode }) : null;
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return l;
}
/** Cold ghost-light flame made of orb + wisp (fire sprites cannot go blue). */
export function ghostFlame(R, x, y, z, s = 1, col = GHOST, o = {}) {
  const a = R.sprite('orb', x, y + 0.05 * s, z, 0.07 * s, 0.07 * s, { color: col, i: o.i || 1.6, always: true });
  const b = R.sprite('wisp', x, y, z, 0.07 * s, 0.26 * s, { color: col, i: (o.i || 1.6) * 1.4, a: 1, always: true });
  return [a, b];
}
export function ghostCandles(R, x, y, z, o = {}) {
  const yaw = o.yaw ?? ((x * 5.3 + z * 2.9) % TAU), c = Math.cos(yaw), s = Math.sin(yaw), k = o.s || 1;
  R.prop('dg_blackcandles', x, y, z, yaw, { s: k });
  const fs = [];
  for (const [a, b, h] of CANDLE_SET.slice(0, o.n || 3)) fs.push(...ghostFlame(R, x + (a * c + b * s) * k, y + h * 1.6 * k, z + (-a * s + b * c) * k, 1, o.color || GHOST));
  return o.light ? R.light(x, y + 0.8, z, { i: o.light, r: o.r || 7, color: o.color || GHOST, flicker: 0.08, mode: 'always', vol: 0.3 }) : null;
}

/** Caged iron lantern, origin at its base. Height ~0.6. */
export function lanternGeo(g, col = [1, 0.6, 0.28], mat = 'dungeons_lamp') {
  g.m('dungeons_iron');
  g.lathe([[0, -0.08], [0.04, -0.04], [0.14, 0], [0.16, 0.04], [0.13, 0.06], [0, 0.06]], { seg: 6, flat: true });
  g.lathe([[0, 0.4], [0.18, 0.4], [0.18, 0.43], [0.08, 0.52], [0.04, 0.6], [0, 0.62]], { seg: 6, flat: true });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.rod([Math.cos(a) * 0.14, 0.05, -Math.sin(a) * 0.14], [Math.cos(a) * 0.155, 0.41, -Math.sin(a) * 0.155], 0.01, 0.01, 4, false); }
  g.lathe([[0.15, 0.22], [0.155, 0.235]], { seg: 6 });
  ring(g, 0, 0.66, 0, 0.045, 0.01, 8, 3);
  g.m(mat).c(col).lathe([[0.11, 0.07], [0.125, 0.39]], { seg: 6, flat: true }); g.c(1);
}
/** Suspension: a run of links then a plain rod. */
export function hangRod(g, x, y0, z, y1, links = 1.2) {
  const m = Math.min(y1, y0 + links); chain(g, [x, y0, z], [x, m, z], 0.1);
  if (y1 > m + 0.01) { g.rod([x, m, z], [x, y1, z], 0.014, 0.014, 4, false); g.ball(x, m, z, 0.035, 5); }
}
export function hangLantern(R, x, y, z, o = {}) {
  const top = o.top ?? ceilHere(R, x, z), s = o.s || 1, col = o.color || TORCH;
  R.geo((g) => {
    put(g, 'lant' + (o.key || ''), (q) => lanternGeo(q, o.glowCol || [1, 0.6, 0.28], o.mat || 'dungeons_lamp'), x, y, z, 0.3, s);
    g.m('dungeons_iron'); hangRod(g, x, y + 0.7 * s, z, top + 0.1);
  });
  R.sprite('halo', x, y + 0.22 * s, z, 0.9 * s, 0.9, { i: o.halo ?? 0.14, color: col, always: o.always });
  return o.light === false ? null : R.light(x, y - 0.15, z, { i: o.light || 10, r: o.r || 9, color: col, flicker: 0.06, vol: o.vol ?? 0.2, mode: o.mode });
}

/** Spiked iron corona chandelier. */
export function corona(R, x, y, z, o = {}) {
  const r = o.r || 1, n = o.n || 10, top = o.top ?? ceilHere(R, x, z), ghost = !!o.ghost, col = o.color || (ghost ? GHOST : CANDLE);
  const hub = y + r * 1.1;
  R.geo((g) => {
    g.m(o.mat || 'dungeons_iron');
    const band = (rr, yy, hh) => g.lathe([[rr - 0.025, -hh], [rr + 0.025, -hh], [rr + 0.025, hh], [rr - 0.025, hh], [rr - 0.025, -hh]], { x, y: yy, z, seg: 24 });
    band(r, y, 0.07); band(r * 0.55, y + r * 0.45, 0.04);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), b = a + PI / n;
      g.cyl(x + Math.cos(b) * r, y - 0.07 - 0.16, z + Math.sin(b) * r, 0.0, 0.025, 0.16, 4, 0);
      g.in(x, y, z, -b, () => g.tube(curve(6, (t) => [r, 0.07 + Math.sin(t * PI) * 0.1, (t - 0.5) * 0.01]).map((p, k) => [r * Math.cos((k / 6 - 0.5) * (TAU / n) * 0.8), p[1], r * Math.sin((k / 6 - 0.5) * (TAU / n) * 0.8)]), 0.01, { seg: 3 }));
      g.lathe([[0.01, 0.06], [0.06, 0.1], [0.06, 0.115], [0, 0.11]], { x: x + c * r, y, z: z + s * r, seg: 8 });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + PI / n, c = Math.cos(a), s = Math.sin(a);
      limb(g, [[x + c * r, y, z + s * r], [x + c * r * 0.6, y - 0.12, z + s * r * 0.6], [x + c * 0.1, y - 0.25, z + s * 0.1]], 0.018, 0.018, 4, 3);
      limb(g, [[x + c * r * 0.55, y + r * 0.45, z + s * r * 0.55], [x + c * r * 0.8, y + r * 0.3, z + s * r * 0.8], [x + c * r, y + 0.05, z + s * r]], 0.014, 0.014, 4, 3);
      if (r > 1.2) g.rod([x + c * r, y + 0.07, z + s * r], [x, hub, z], 0.02, 0.02, 4, false); else chain(g, [x + c * r, y + 0.07, z + s * r], [x, hub, z], 0.16);
    }
    g.lathe([[0, -0.75], [0.05, -0.6], [0.03, -0.5], [0.1, -0.35], [0.11, -0.25], [0.04, -0.1], [0.03, r * 0.4], [0.07, r * 0.45], [0.03, r * 0.5], [0.025, r * 1.05], [0.06, r * 1.1], [0, r * 1.18]], { x, y, z, seg: 8 });
    hangRod(g, x, hub, z, Math.max(top, hub + 0.2) + 0.15, 1.5);
    if (ghost) g.m('gloss').c(0.03); else g.m('wax').c(0.7, 0.65, 0.55);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.cyl(x + Math.cos(a) * r, y + 0.11, z + Math.sin(a) * r, 0.028, 0.026, 0.2 + (i % 3) * 0.04, 6); }
    g.c(1);
  });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, fy = y + 0.31 + (i % 3) * 0.04; if (ghost) ghostFlame(R, x + Math.cos(a) * r, fy, z + Math.sin(a) * r, 1.3, col); else flameAt(R, x + Math.cos(a) * r, fy, z + Math.sin(a) * r, { w: 0.035, h: 0.11 }); }
  R.sprite('halo', x, y + 0.35, z, r * 2, r, { i: o.halo ?? 0.08, color: col, always: ghost });
  return o.light === false ? null : R.light(x, y - (o.drop ?? 0.5), z, { i: o.light || 30, r: o.range || 15, color: col, flicker: 0.05, size: r * 0.6, vol: o.vol ?? 0.3, mode: ghost ? 'always' : o.mode, ...(o.spot ? { dir: [0, -1, 0], angle: o.spot } : {}) });
}

// ------------------------------------------------------------------ brewing
const bubbleGeo = (g) => { g.m('dungeons_brew').c(1); for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.04 + (i % 3) * 0.05, s = 0.018 + (i % 4) * 0.007; g.lathe([[s, -0.005], [s * 0.8, s * 0.6], [0, s * 0.9]], { x: Math.cos(a) * r, z: Math.sin(a) * r, seg: 6, smooth: true }); } };
const brewKey = (c) => c.map((v) => v.toFixed(2)).join(',');

/** Bubbling cauldron on a table. o: {color, s, pot, stir, light, fumes, bubbles} */
export function brew(R, x, y, z, o = {}) {
  const s = o.s || 1, col = o.color || BREWS[0], ph = (x * 1.7 + z * 2.3) % 6.28;
  R.prop(o.pot || 'dg_pot', x, y, z, ph, { s });
  const ly = y + POT.liq * s;
  R.prop('dg_brew', x, ly, z, 0, { s, tint: deep(col, 1.6) });
  if (o.bubbles !== false) R.mover(x, ly, z, ph, (g) => { bubbleGeo(g); recolorGeo(g, deep(col, 1.8)); }, (t) => { const k = (t * 1.3 + ph) % 1; return { ry: Math.floor(t * 1.3 + ph) * 2.1, y: -0.01 * s, s: [s, s * (0.3 + 1.2 * Math.sin(k * PI)), s] }; }, { key: 'dg_bub' + brewKey(col) });
  if (o.stir) {
    const dir = o.stir < 0 ? -1 : 1, sp = 2.2 + ((ph * 3) % 1);
    R.mover(x, ly, z, 0, (g) => ladleGeo(g), (t) => ({ ry: dir * t * sp + ph, y: Math.sin(t * 1.7 + ph) * 0.012, s }), { key: 'dg_ladle' });
  } else if (o.stir === 0) R.geo(() => put(R.d, 'ladle', (g) => ladleGeo(g), x, ly, z, ph, s));
  if (o.fumes !== false) {
    R.sprite('wisp', x, ly - 0.04, z, 0.3 * s, (o.fh || 1.1) * s, { color: col, i: o.fi ?? 0.3, a: 0.9, always: true });
    if (o.steam) R.sprite('steam', x, ly + 0.05, z, 0.45 * s, 1.5 * s, { color: mix(col, [0.5, 0.5, 0.5], 0.6), i: 0.06, a: 0.18, always: true });
  }
  if (o.fire !== false) R.sprite('fire', x, y + 0.03 * s, z, 0.11 * s, 0.13 * s, { always: true, i: 0.5 });
  R.glow(x, y + 0.012, z, 0.55 * s, [0, 1, 0], col, 0.07, { always: true });
  if (o.halo !== false) R.sprite('halo', x, ly + 0.15 * s, z, 0.55 * s, 0.5, { color: col, i: 0.06, always: true });
  return o.light ? R.light(x, ly + (o.ly ?? 0.8), z, { i: o.light, r: o.r || 5, color: mix(col, [1, 1, 1], 0.1), mode: 'always', flicker: 0.12, vol: o.vol ?? 0.25, size: 0.3 }) : null;
}
export function recolorGeo(g, c) { const v = ((c[0] * 255) | 0) | (((c[1] * 255) | 0) << 8) | (((c[2] * 255) | 0) << 16) | (255 << 24); for (let i = 0; i < g.vcount; i++) g.u32[i * 16 + 10] = v >>> 0; }

/** Great floor cauldron over a fire pit, with an interactive stirring paddle. */
export function greatCauldron(R, x, z, o = {}) {
  const s = o.s || 1, cols = o.cols || [BREWS[0], BREWS[1], BREWS[5], BREWS[4]], id = o.id || 'great';
  const st = R.state('gc:' + id, { i: 0, boost: 0, ph: 0 });
  const r = 0.75 * s, base = 0.42 * s, H = 0.95 * s, ly = base + H * 0.84, lr = r * 0.86;
  R.post(x, z, r * 1.25, 1.3 * s, { walk: false });
  R.geo((g, rnd) => g.in(x, 0, z, 0, () => {
    // stone kerb
    const n = 12;
    g.m(o.stone || 'dungeons_trim');
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.jit(0.25); g.in(Math.cos(a) * r * 1.18, 0, Math.sin(a) * r * 1.18, -a, () => g.blk(0, 0, 0, 0.26 * s, 0.2 * s + rnd() * 0.02, ((TAU * r * 1.18) / n) * 0.97, 0.03, { skip: 'y' })); }
    g.c(1).m('black').disc(0, 0.03, 0, r * 1.1, 16);
    g.m('dungeons_coals').lathe([[r * 1.08, 0.04], [r * 0.7, 0.14 * s], [r * 0.3, 0.2 * s], [0, 0.22 * s]], { seg: 14, rmod: (u, v) => 1 + 0.06 * Math.sin(u * 50 + v * 9) });
    g.m('bark').c(0.35); for (let i = 0; i < 6; i++) { const a = i * 1.1; g.rod([Math.cos(a) * r * 0.95, 0.1, Math.sin(a) * r * 0.95], [Math.cos(a + 0.4) * r * 0.2, 0.3 * s, Math.sin(a + 0.4) * r * 0.2], 0.06 * s, 0.05 * s, 6); } g.c(1);
    // body
    g.m(o.mat || 'dungeons_castiron').c(0.7);
    const P = [[0, 0], [0.45, 0.03], [0.8, 0.16], [1.0, 0.38], [1.04, 0.55], [0.98, 0.74], [0.88, 0.88], [0.9, 0.93], [0.97, 0.97], [0.96, 1.01], [0.88, 1.0], [0.85, 0.92], [0.9, 0.75]].map(([a, b]) => [a * r, b * H]);
    g.lathe(P, { y: base, seg: 32, smooth: true, ao: (t) => (t > 0.85 ? 0.6 : 0.75 + t * 0.3) });
    g.torus(0, base + H * 0.6, 0, r * 1.035, 0.025 * s, 32, 5); g.torus(0, base + H * 0.3, 0, r * 0.95, 0.02 * s, 32, 4);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.ball(Math.cos(a) * r * 1.0, base + H * 0.7, Math.sin(a) * r * 1.0, 0.022 * s, 5); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.3; g.in(0, 0, 0, a, () => { limb(g, [[0, base + H * 0.3, r * 0.85], [0, base * 0.9, r * 1.08], [0, base * 0.4, r * 1.0], [0, 0.05, r * 1.12]], 0.09 * s, 0.06 * s, 8, 3); ell(g, 0, 0.06 * s, r * 1.14, 0.1 * s, 0.07 * s, 0.13 * s, 8); }); }
    for (const q of [-1, 1]) { ell(g, q * r * 0.95, base + H * 0.84, 0, 0.08 * s, 0.1 * s, 0.12 * s, 8); ring(g, q * r * 1.08, base + H * 0.72, 0, 0.14 * s, 0.025 * s, 14, 5, PI / 2); }
    if (o.gantry) { // iron gantry with chain
      const gh = o.gantry;
      for (const q of [-1, 1]) { g.bb(q * r * 1.45, gh / 2, 0, 0.08, gh, 0.08, 0.01); g.bb(q * r * 1.45, 0.04, 0, 0.14, 0.08, 0.9, 0.01); for (const k of [-1, 1]) g.bar([q * r * 1.45, 0.05, k * 0.4], [q * r * 1.45, 0.6, 0], 0.04); limb(g, [[q * r * 1.45, gh - 0.6, 0], [q * r * 1.3, gh - 0.2, 0], [q * r * 0.9, gh, 0]], 0.025, 0.025, 5, 3); }
      g.bb(0, gh, 0, r * 3.1, 0.09, 0.09, 0.01);
      chain(g, [0, gh, 0], [0, base + H + 0.75 * s, 0], 0.1);
      g.tube(curve(12, (t) => [Math.cos(t * PI) * r * 1.08, base + H * 0.8 + Math.sin(t * PI) * (H * 0.2 + 0.75 * s), 0]), 0.02 * s, { seg: 5 });
    }
  }));
  if (o.gantry) for (const q of [-1, 1]) R.post(x + q * r * 1.45, z, 0.12, 2);
  // one surface mover per colour; only the active one shows
  const surf = cols.map((c, i) => R.mover(x, ly, z, 0, (g) => {
    g.m('dungeons_brew'); glowDisc(g, 0, 0, 0, lr * 1.04, 28, deep(c, 0.7), 0.25); g.c(deep(c, 1.1));
    for (let k = 0; k < 14; k++) { const a = k * 2.4, rr = lr * (0.15 + 0.7 * ((k * 0.618) % 1)), b = (0.025 + (k % 4) * 0.012) * s; g.lathe([[b, -0.01], [b * 0.8, b * 0.6], [0, b * 0.9]], { x: Math.cos(a) * rr, z: Math.sin(a) * rr, seg: 7, smooth: true }); }
  }, (t) => (st.i % cols.length === i ? { ry: t * 0.4, y: Math.sin(t * 3) * 0.008, s: 1 } : { y: -0.3, s: 0.01 }), { key: 'dg_gsurf' + s + brewKey(c) }));
  void surf;
  const c0 = cols[st.i % cols.length];
  const fk = o.fumes ?? 1;
  const w1 = R.sprite('wisp', x, ly - 0.1, z, r * 1.1, 2.6 * s * fk, { color: c0, i: 0.28, a: 1, always: true });
  const w2 = R.sprite('wisp', x + 0.2 * s, ly - 0.1, z - 0.1, r * 0.9, 1.8 * s * fk, { color: c0, i: 0.2, a: 1, always: true });
  const w3 = R.sprite('steam', x, ly + 0.1, z, r * 1.1, 3.0 * s * fk, { color: [0.6, 0.62, 0.6], i: 0.05, a: 0.16, always: true });
  const sp = R.sprite('sparkle', x, ly + 0.8 * s, z, r * 0.9, 1, { color: c0, i: 0.5, always: true });
  const ha = R.sprite('halo', x, ly + 0.4, z, r * 2.2, 1, { color: c0, i: 0.07, always: true });
  void w3;
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; R.sprite('fire', x + Math.cos(a) * r * 0.6, 0.12, z + Math.sin(a) * r * 0.6, 0.4 * s, 0.55 * s, { always: true, i: 0.7 }); }
  const L = R.light(x, ly + 1.5 * s, z, { i: o.light || 16, r: o.r || 10, color: mix(c0, [1, 1, 1], 0.1), mode: 'always', flicker: 0.14, vol: 0.4, size: 0.6 });
  R.light(x, 0.45, z + r * 1.7, { i: 2, r: 4.5, color: [1, 0.45, 0.18], mode: 'always', flicker: 0.25, vol: 0.1 });
  R.glow(x, 0.02, z, r * 3, [0, 1, 0], [1, 0.45, 0.18], 0.1, { always: true });
  const q = cue(R, x, ly + 0.2, z), base_i = L.i;
  R.mover(x, ly, z, 0, (g) => {
    g.in(lr * 0.5, 0, 0, [0, 0, -0.3], () => { g.m('dungeons_wood').cyl(0, -0.3, 0, 0.028 * s, 0.03 * s, 1.3 * s, 8, 3); g.bb(0, -0.1, 0, 0.03 * s, 0.5 * s, 0.14 * s, 0.01); g.m('dungeons_brass').cyl(0, 0.75 * s, 0, 0.038 * s, 0.038 * s, 0.06, 8, 3); g.ball(0, 1.02 * s, 0, 0.045 * s, 8); });
  }, (t, dt) => {
    st.boost = Math.max(0, st.boost - dt * 0.3); st.ph += dt * (1.3 + st.boost * 6);
    L.i = base_i * (1 + st.boost * 1.5);
    return { ry: st.ph + (dt ? 0 : t), y: Math.sin(t * 2) * 0.03 + st.boost * 0.05 };
  }, { id: 'stir_' + id, state: st, useY: 0.2, r: r * 1.1, prompt: o.prompt || '搅拌坩埚 Stir the cauldron', tags: ['cauldron'], use: (m, c, W) => {
    st.i = (st.i + 1) % cols.length; st.boost = 1; const col = cols[st.i];
    L.c = mix(col, [1, 1, 1], 0.1); for (const k of [w1, w2, sp, ha]) recolor(W, k, col);
    q.sound('bubbles', 0.8); q.burst('sparkle', col, 1.2); q.burst('steam', col, 1); q.puff(col, 16, 1.2 * s);
  } });
  return { L, st, ly };
}

// ------------------------------------------------------------------ jars & shelving
export const jarTint = (rnd, k = 1) => mul(rnd.pick(BRINES), k * (0.7 + rnd() * 0.4));

/** Fill a shelf run with jars. Runs in the current frame along X at depth z. Returns nothing. */
export function jarRow(R, rnd, x0, x1, y, z, hMax = 0.45, o = {}) {
  let x = x0 + 0.03 + rnd() * 0.05;
  const fine = o.fine ?? 0.6, gap = o.gap ?? 0.06, brk = o.brk ?? 0;
  let last = null;
  while (x < x1 - 0.1) {
    if (rnd() < gap) { x += 0.12 + rnd() * 0.2; continue; }
    const useFine = rnd() < fine;
    let name, r, h, s = (o.s || 1) * (0.85 + rnd() * 0.35);
    if (useFine) { name = last && rnd() < 0.3 ? last : rnd.pick(o.set || JARS); r = JAR_R[name]; h = JAR_H[name]; }
    else { let i = rnd.int(0, 5); if (i === 5 && rnd() < 0.5) i = 0; name = o.glow && i !== 1 && i !== 5 && rnd() < o.glow ? 'dg_gj' + i : CHEAP[i]; r = CHEAP_R[i]; h = CHEAP_H[i]; }
    if (h * s > hMax) s = hMax / h;
    if (s < 0.6) { x += 0.2; continue; }
    r *= s; if (x + r * 2 > x1) break;
    const cx = x + r, cz = z + (rnd() - 0.5) * (o.jit ?? 0.06);
    const tint = useFine ? jarTint(rnd, o.k || 1) : name === 'dg_cj5' ? mul([0.8, 0.7, 0.6], 0.6 + rnd() * 0.5) : name.startsWith('dg_gj') ? mul(mix(deep(rnd.pick(o.glowCols || BREWS), 1.6), [0.6, 0.5, 0.3], 0.2), 0.55) : mul(mix(rnd.pick(BRINES), rnd.pick(BOTTLES), 0.4), (o.k || 1) * (0.6 + rnd() * 0.6));
    if (useFine && brk && rnd() < brk && (!o.budget || o.budget.n-- > 0)) R.breakable(name, cx, y, cz, (rnd() - 0.5) * 0.5, { s, tint, color: tint });
    else R.prop(name, cx, y, cz, (rnd() - 0.5) * (useFine ? 0.6 : 1.2), { s, tint });
    last = useFine ? name : last;
    x += r * 2 + 0.015 + rnd() * 0.05;
  }
}

/**
 * Gothic specimen press against the wall (z=0), spanning x0..x1.
 * o: {h, d, base, mat, fine, brk, budget, key, arch, back}
 */
export function jarPress(R, x0, x1, o = {}) {
  const h = o.h || 3.2, d = o.d || 0.42, base = o.base ?? 0.85, mat = o.mat || 'dungeons_wood', W = x1 - x0;
  const nb = Math.max(1, Math.round(W / (o.bay || 1.25))), bw = W / nb, pitch = o.pitch || 0.46;
  const ns = Math.max(1, Math.floor((h - base - 0.1) / pitch)), sh = (h - base - 0.1) / ns;
  const rnd = R.sub(o.key || 'press' + x0.toFixed(2) + R.fr.x.toFixed(1) + R.fr.z.toFixed(1));
  const bd = base > 0.3 ? d + 0.14 : d;
  if (o.solid !== false) R.solid((x0 + x1) / 2, bd / 2, W, bd, h, 0);
  R.geo((g) => {
    g.m(mat).c(0.55).ao(0.6); g.vrect(x0, 0, x1, h, 0.03); g.ao(1).c(1);
    if (base > 0.3) {
      g.m(mat); g.bmm(x0, 0.1, 0, x1, base - 0.05, bd - 0.03, 0.01, { skip: 'y' });
      g.c(0.7).bmm(x0 + 0.02, 0, 0, x1 - 0.02, 0.1, bd - 0.07, 0.01, { skip: 'y' }); g.c(1);
      g.m(o.top || 'dungeons_woodtop').bmm(x0 - 0.03, base - 0.05, 0, x1 + 0.03, base, bd + 0.02, 0.015);
      const nd = nb * (bw > 1 ? 2 : 1), dw = W / nd;
      for (let i = 0; i < nd; i++) {
        const cx = x0 + (i + 0.5) * dw, ph = base - 0.25;
        g.m(mat).jit(0.2); g.bb(cx, 0.15 + ph / 2, bd - 0.02, dw - 0.05, ph, 0.03, 0.01);
        if (!g.lod) { const pts = shift(archPts('pointed', dw - 0.2, ph - 0.14, 4), cx, 0.22); g.c(0.75); g.prism(pts, bd - 0.01, bd + 0.008, { back: false, bevel: 0.008 }); }
        g.c(1).m('dungeons_iron'); const kx = cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.09); ring(g, kx, base * 0.58, bd + 0.02, 0.025, 0.006, 8, 3);
      }
      g.c(1);
    } else g.m(mat).bmm(x0, 0, 0, x1, base, d, 0.01, { skip: 'y' });
    g.m(mat);
    for (let i = 0; i <= nb; i++) {
      const x = clamp(x0 + i * bw, x0 + 0.04, x1 - 0.04);
      g.bmm(x - 0.04, base, 0, x + 0.04, h, d, 0.012);
      if (!g.lod) { g.lathe([[0.035, 0], [0.035, 0.06], [0.022, 0.1], [0.022, h - base - 0.2], [0.04, h - base - 0.12], [0.04, h - base]], { x, y: base, z: d, seg: 6, arc: PI, phase: PI }); }
    }
    for (let j = 1; j < ns; j++) { const y = base + j * sh; g.bx(x0, y - 0.035, 0.03, x1, y, d - 0.03, 'z'); if (!g.lod) g.bx(x0, y - 0.05, d - 0.04, x1, y, d - 0.015, 'zxX'); }
    g.bmm(x0 - 0.02, h - 0.1, 0, x1 + 0.02, h, d + 0.02, 0.01);
    g.mould(x0 - 0.06, x1 + 0.06, h, 'cornice', 0.1, 0.16, d); g.bx(x0 - 0.06, h, 0, x1 + 0.06, h + 0.16, d, 'yZ');
    if (o.arch !== false && !g.lod) for (let i = 0; i < nb; i++) { // pierced arch spandrels in the top row
      const cx = x0 + (i + 0.5) * bw, aw = bw - 0.08, ah = Math.min(0.4, sh), pts = shift(archPts('tudor', aw, ah, 4, { rise: ah * 0.8, sill: false }), cx, h - 0.1 - ah);
      g.wallHole(cx - aw / 2, cx + aw / 2, h - 0.1 - ah, h - 0.1, pts, d - 0.01, { depth: 0.03 });
    }
    if (o.crest && !g.lod) for (let i = 0; i <= nb; i++) g.lathe([[0.05, 0], [0.05, 0.05], [0.025, 0.1], [0.04, 0.16], [0, 0.34]], { x: x0 + i * bw, y: h + 0.16, z: d, seg: 6 });
    if (o.tex !== false && o.texRows !== 0) { /* handled below */ }
  });
  for (let i = 0; i < nb; i++) for (let j = 0; j < ns; j++) {
    const xa = x0 + i * bw + 0.05, xb = xa + bw - 0.1, y = base + j * sh, hm = sh - (j === ns - 1 ? 0.14 : 0.07);
    const eye = y > 0.6 && y < 2.3;
    if (o.fill && o.fill(xa, xb, y, hm, i, j, rnd)) continue;
    if (o.texAbove !== undefined && y > o.texAbove) { const row = rnd.int(0, 3), off = rnd() * 4; R.geo((g) => { g.m('jars').c(0.6).ao(0.9).shelfRow(xa, xb, y, Math.min(hm, 0.42), d * 0.5, row, off); g.ao(1).c(1); }); continue; }
    jarRow(R, rnd, xa, xb, y, d * 0.52, hm, { fine: eye ? o.fine ?? 0.75 : (o.fine ?? 0.75) * 0.3, brk: eye ? o.brk || 0 : 0, budget: o.budget, glow: o.glow, k: o.k, s: o.s, gap: o.gap, set: o.set });
  }
  return { top: base, front: bd, ns, sh };
}

// ------------------------------------------------------------------ masonry
/** Heavy compound pier. */
export function pier(g, x, z, r, h, o = {}) {
  const mat = o.mat || 'dungeons_trim', capH = o.cap || 0.6, bH = 0.55;
  g.in(x, 0, z, 0, () => {
    g.m(mat);
    const oct = (rr) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + PI / 8; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
    g.c(0.85).slab(oct(r * 1.5), 0, 0.3, { bevel: 0.03 }); g.c(1).slab(oct(r * 1.36), 0.3, 0.42, { bevel: 0.03 });
    g.lathe([[r * 1.28, 0.42], [r * 1.3, 0.48], [r * 1.18, 0.54], [r * 1.12, 0.56], [r * 1.16, 0.62], [r * 1.02, bH + 0.15]], { seg: 20 });
    const top = h - capH;
    // drum courses
    const n = Math.max(2, Math.round((top - 0.7) / 0.62)), y0 = 0.7;
    g.m(o.shaft || mat);
    for (let i = 0; i < n; i++) { const a = lerp(y0, top, i / n), b = lerp(y0, top, (i + 1) / n); g.jit(0.14); g.uvOff = [i * 0.37, i * 0.71]; g.lathe(g.lod ? [[r, a], [r, b]] : [[r * 0.985, a], [r, a + 0.02], [r, b - 0.02], [r * 0.985, b]], { seg: o.seg || 20, phase: 0 }); }
    g.uvOff = [0, 0]; g.c(1).m(mat);
    if (o.shafts !== false) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, c = Math.cos(a) * r * 1.02, s = Math.sin(a) * r * 1.02, sr = r * 0.3; g.lathe([[sr * 1.5, 0.42], [sr * 1.5, 0.55], [sr * 1.15, 0.62], [sr * 1.25, 0.68], [sr, 0.75], [sr, (top + 0.7) / 2 - 0.05], [sr * 1.3, (top + 0.7) / 2], [sr, (top + 0.7) / 2 + 0.05], [sr, top], [sr * 1.25, top + 0.05], [sr, top + 0.1], [sr * 1.6, top + capH * 0.7]], { x: c, z: s, seg: 10 }); }
    g.lathe([[r, top], [r * 1.1, top + 0.04], [r * 1.1, top + 0.09], [r * 1.02, top + 0.13], [r * 1.08, top + capH * 0.4], [r * 1.3, top + capH * 0.62], [r * 1.42, top + capH * 0.72]], { seg: 20, ao: [1, 1, 1, 0.7, 0.8, 0.9, 1] });
    if (!g.lod && o.leaves !== false) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + PI / 12; g.in(Math.cos(a) * r * 1.04, top + 0.12, Math.sin(a) * r * 1.04, -a + PI / 2, () => { const L = capH * 0.5; g.tube([[0, 0, 0], [0, L * 0.5, r * 0.08], [0, L * 0.85, r * 0.22], [0, L * 0.8, r * 0.34], [0, L * 0.62, r * 0.32]], (t) => r * (0.07 + 0.06 * Math.sin(t * 2.6)), { seg: 5 }); }); }
    g.slab(oct(r * 1.62), top + capH * 0.7, h - 0.06, { bevel: 0.0, bottom: true }); g.slab(oct(r * 1.7), h - 0.1, h + 0.02, { bottom: true });
  });
}

/** Engaged respond on a wall (frame z=0). */
export function respond(g, x, w, d, h, o = {}) {
  g.m(o.mat || 'dungeons_trim');
  g.bmm(x - w / 2 - 0.08, 0, 0, x + w / 2 + 0.08, 0.4, d + 0.08, 0.03, { skip: 'y' });
  g.bmm(x - w / 2 - 0.04, 0.4, 0, x + w / 2 + 0.04, 0.52, d + 0.04, 0.03, { skip: 'y' });
  const capH = o.cap || 0.45;
  g.m(o.shaft || o.mat || 'dungeons_trim').bmm(x - w / 2, 0.5, -0.02, x + w / 2, h - capH, d, 0.04, { skip: 'y' });
  g.m(o.mat || 'dungeons_trim');
  if (o.shaftR !== 0) { const sr = o.shaftR || Math.min(0.16, w * 0.25); g.lathe([[sr * 1.4, 0.5], [sr * 1.4, 0.6], [sr, 0.7], [sr, h - capH], [sr * 1.25, h - capH + 0.05], [sr, h - capH + 0.1], [sr * 1.5, h - capH * 0.3]], { x, z: d, seg: 8, arc: PI, phase: PI }); }
  g.bmm(x - w / 2 - 0.04, h - capH, 0, x + w / 2 + 0.04, h - capH + 0.1, d + 0.05, 0.02);
  g.in(x, 0, 0, 0, () => { g.mould(-w / 2 - 0.05, w / 2 + 0.05, h - capH + 0.1, 'cavetto', 0.16, capH - 0.22, d); for (const s of [-1, 1]) g.in(s * w / 2, 0, 0, s * PI / 2, () => g.mould(s > 0 ? -d : 0, s > 0 ? 0 : d, h - capH + 0.1, 'cavetto', 0.14, capH - 0.22, 0)); });
  g.bx(x - w / 2, h - capH + 0.1, 0, x + w / 2, h - 0.12, d, 'yYz');
  g.bmm(x - w / 2 - 0.18, h - 0.13, 0, x + w / 2 + 0.18, h + 0.02, d + 0.2, 0.025);
}

/**
 * Thick masonry screen standing in front of a wall with arched recesses.
 * Frame: wall at z=0. ops: [{x, w, h, y0, shape, rise}] sorted by x. Fills x0..x1 up to `top` (number or fn(x)).
 */
export function arcade(g, x0, x1, top, d, ops, o = {}) {
  const T = typeof top === 'function' ? top : () => top;
  const wall = o.wall || 'dungeons_stone', trim = o.trim || 'dungeons_trim';
  const strip = (a, b, ya, yb) => { // front face between a..b from ya(x) to T(x)
    const n = Math.max(1, Math.ceil((b - a) / (typeof top === 'function' || typeof ya === 'function' ? 0.4 : 50)));
    for (let i = 0; i < n; i++) { const p = lerp(a, b, i / n), q = lerp(a, b, (i + 1) / n), A = typeof ya === 'function' ? ya(p) : ya, B = typeof ya === 'function' ? ya(q) : ya, C = Math.max(B, T(q)), D = Math.max(A, T(p)); if (C - B < 1e-3 && D - A < 1e-3) continue; g.face([p, A, d], [q, B, d], [q, C, d], [p, D, d], [0, 0, 1]); }
    void yb;
  };
  let x = x0; const out = [];
  for (const op of ops) {
    const y0 = op.y0 || 0, loc = op.pts || opening(op.shape || 'round', op.w, op.h, o.seg || 8, op.rise), pts = shift(loc, op.x, y0);
    out.push({ ...op, y0, loc, pts });
    g.m(wall).c(o.tint || [1, 1, 1]);
    if (op.x - op.w / 2 > x + 1e-3) strip(x, op.x - op.w / 2, 0);
    if (y0 > 0) g.vrect(op.x - op.w / 2, 0, op.x + op.w / 2, y0, d);
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (b[0] - a[0] < 1e-5) continue; g.face([a[0], a[1], d], [b[0], b[1], d], [b[0], Math.max(b[1], T(b[0])), d], [a[0], Math.max(a[1], T(a[0])), d], [0, 0, 1]); }
    x = op.x + op.w / 2;
    if (op.through) continue;
    g.m(o.reveal || trim).c(0.85); g.reveal(pts, d, 0.0, { aoIn: 0.55, bottom: y0 > 0 }); g.c(1);
    g.m(op.back || o.back || wall).c(o.backTint || [0.8, 0.8, 0.8]).ao(0.7); g.fill(pts, 0.015); g.ao(1).c(1);
    g.m(trim);
    if (o.mould !== false) g.archMould(pts, o.prof || 'archivolt', o.mw || 0.22, o.md || 0.1, d);
    if (o.voussoirs && !g.lod) voussoirs(g, loc, op.x, y0, d, o.voussoirs);
    if (y0 > 0 && o.sill !== false) g.bmm(op.x - op.w / 2 - 0.12, y0 - 0.12, d - 0.1, op.x + op.w / 2 + 0.12, y0 + 0.01, d + 0.1, 0.02);
    if (o.impost !== false && loc.length > 4 && loc[1][1] > 0.5) for (const s of [-1, 1]) g.bb(op.x + s * (op.w / 2 + 0.1), y0 + loc[1][1], d / 2 + 0.06, 0.3, 0.14, d + 0.12, 0.02);
  }
  g.m(wall).c(o.tint || [1, 1, 1]); if (x1 > x + 1e-3) strip(x, x1, 0); g.c(1);
  if (o.ends !== false) { g.m(wall); for (const [e, s] of [[x0, -1], [x1, 1]]) g.face([e, 0, 0], [e, 0, d], [e, T(e), d], [e, T(e), 0], [s, 0, 0]); }
  if (typeof top !== 'function' && o.capTop !== false) { g.m(trim); g.mould(x0, x1, top - 0.2, 'cornice', 0.14, 0.22, d); g.hrect(x0, 0, x1, d, top + 0.02); }
  return out;
}
/** Individual voussoir blocks around an arch head. */
export function voussoirs(g, loc, cx, y0, z, w = 0.35, depth = 0.08) {
  const head = loc.filter((p, i) => !(i === 0 && loc[1][0] === p[0]) && !(i === loc.length - 1 && loc[i - 1][0] === p[0]));
  const outer = offset2(head, w);
  for (let i = 0; i < head.length - 1; i++) {
    const k = i === ((head.length - 1) >> 1) || (head.length % 2 === 1 && false);
    const q = [head[i], head[i + 1], outer[i + 1], outer[i]], mx = q.reduce((s, p) => s + p[0], 0) / 4, my = q.reduce((s, p) => s + p[1], 0) / 4;
    g.jit(0.25); g.prism(q.map((p) => [cx + lerp(p[0], mx, 0.05), y0 + lerp(p[1], my, 0.05)]), z - 0.01, z + depth + (k ? 0.04 : 0) + ((i * 7) % 3) * 0.008, { back: false, bevel: 0.015 });
  }
  g.c(1);
}

/** Custom rib vault over an irregular grid. Returns height fn. */
export function vaultGrid(xs, zs, ys, rise, pointed = 0.5) {
  const f = archFn(pointed), dome = 0.06;
  const find = (a, v) => { let i = 0; while (i < a.length - 2 && v > a[i + 1]) i++; return i; };
  const H = (u, v) => ys + rise * (Math.max(f(u), f(v)) * (1 - dome) + dome * (1 - Math.min(1, Math.max(Math.abs(u), Math.abs(v)))));
  const at = (x, z) => { const i = find(xs, x), j = find(zs, z); return H(clamp(((x - xs[i]) / (xs[i + 1] - xs[i])) * 2 - 1, -1, 1), clamp(((z - zs[j]) / (zs[j + 1] - zs[j])) * 2 - 1, -1, 1)); };
  const edge = (t) => ys + rise * f(clamp(t, -1, 1)) * (1 - dome); // t -1..1 along one bay edge
  const along = (a, v) => { const i = find(a, v); return edge(((v - a[i]) / (a[i + 1] - a[i])) * 2 - 1); };
  return { xs, zs, ys, rise, pointed, f, H, at, edge, alongX: (x) => along(xs, x), alongZ: (z) => along(zs, z) };
}
export function buildVault(g, V, o = {}) {
  const { xs, zs, ys, rise } = V;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    const n = g.seg(o.n || 8, 4);
    g.m(o.web || 'dungeons_vault').c(o.tint || [1, 1, 1]);
    for (let q = 0; q < 4; q++) {
      const map = (a, b) => (q === 0 ? [a, -b] : q === 1 ? [b, a] : q === 2 ? [-a, b] : [-b, -a]);
      g.surf(n * 2, n, (s, t) => { const b = Math.max(t, 0.002), a = (s * 2 - 1) * b; const [u, v] = map(a, b); return [cx + u * hx, V.H(u, v), cz + v * hz]; },
        { facing: [0, -1, 0], uv: (s, t, p) => (q % 2 ? [p[2], (Math.abs(p[0] - cx)) * 1.0 + (p[1] - ys) * 0.6] : [p[0], Math.abs(p[2] - cz) + (p[1] - ys) * 0.6]), ao: (s, t) => 0.5 + 0.5 * Math.min(1, (1 - Math.abs(s * 2 - 1) * t) * 1.5) });
    }
    g.c(1).m(o.rib || 'dungeons_trim');
    const rw = o.rw || 0.3, rd = rw * 1.2, m = g.seg(14, 6);
    const path = (u0, v0, u1, v1, k = m) => curve(k, (t) => { const u = lerp(u0, u1, t), v = lerp(v0, v1, t); return [cx + u * hx, V.H(u, v) + 0.03, cz + v * hz]; });
    if (o.diag !== false) { g.rib(path(-1, -1, 1, 1), rw, rd); g.rib(path(-1, 1, 1, -1), rw, rd); }
    if (o.ridge) { g.rib(path(-1, 0, 1, 0, 4), rw * 0.7, rd * 0.7); g.rib(path(0, -1, 0, 1, 4), rw * 0.7, rd * 0.7); }
    if (o.tierceron && !g.lod) for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.rib(path(su, sv, su * 0.5, 0, 7), rw * 0.7, rd * 0.7); g.rib(path(su, sv, 0, sv * 0.5, 7), rw * 0.7, rd * 0.7); }
    // transverse arches
    const aw = o.aw || 0.6, ad = o.ad || 0.4, prof = o.aprof || [[-0.5, 0], [-0.5, 0.55], [-0.42, 0.62], [-0.3, 0.62], [-0.3, 0.9], [-0.22, 1], [0.22, 1], [0.3, 0.9], [0.3, 0.62], [0.42, 0.62], [0.5, 0.55], [0.5, 0]];
    const k = g.seg(18, 8);
    if (i > 0) g.rib(curve(k, (t) => [x0, V.edge(t * 2 - 1) + 0.05, lerp(z0, z1, t)]), aw, ad, prof);
    if (j > 0) g.rib(curve(k, (t) => [lerp(x0, x1, t), V.edge(t * 2 - 1) + 0.05, z0]), aw, ad, prof);
    // wall ribs
    if (o.wallRibs !== false) {
      const wr = (fn) => g.rib(curve(k, (t) => fn(t, V.edge(t * 2 - 1) + 0.04)), 0.36, 0.22, 'beam');
      if (i === 0) wr((t, y) => [x0 + 0.1, y, lerp(z0, z1, t)]); if (i === xs.length - 2) wr((t, y) => [x1 - 0.1, y, lerp(z0, z1, t)]);
      if (j === 0) wr((t, y) => [lerp(x0, x1, t), y, z0 + 0.1]); if (j === zs.length - 2) wr((t, y) => [lerp(x0, x1, t), y, z1 - 0.1]);
    }
    if (o.boss !== false) { const y = V.H(0, 0) - rd * 0.8; g.m(o.bossMat || o.rib || 'dungeons_trim'); g.lathe([[0, -0.3], [0.12, -0.26], [0.2, -0.14], [0.36, -0.06], [0.4, 0.05], [0.3, 0.4]], { x: cx, y, z: cz, seg: 16, rmod: (t, v) => 1 + (v > 0.3 && v < 0.9 ? 0.14 * Math.cos(t * TAU * 8) : 0) }); }
  }
  void rise;
}

// ------------------------------------------------------------------ small set pieces
export function shackles(g, x, y, spread = 0.5, len = 0.7) {
  g.m('dungeons_rust');
  for (const s of [-1, 1]) {
    const px = x + s * spread;
    g.bb(px, y, 0.02, 0.14, 0.14, 0.04, 0.01); ring(g, px, y - 0.06, 0.06, 0.06, 0.014, 10, 4);
    const e = [px + s * 0.05, y - len, 0.08];
    chain(g, [px, y - 0.11, 0.06], e, 0.09);
    g.in(e[0], e[1] - 0.08, e[2], [PI / 2 - 0.2, 0.3 * s, 0], () => { g.lathe([[0.07, -0.03], [0.085, -0.03], [0.085, 0.03], [0.07, 0.03], [0.07, -0.03]], { seg: 10 }); g.bx(0.08, -0.03, -0.02, 0.12, 0.03, 0.02); });
  }
}
export function hangChain(g, x, z, top, len, hook = true) {
  g.m('dungeons_rust'); g.cyl(x, top - 0.05, z, 0.08, 0.08, 0.3, 6, 2);
  chain(g, [x, top, z], [x, top - len, z], 0.11);
  if (hook) { const y = top - len; g.tube([[x, y, z], [x, y - 0.12, z], ...curve(8, (t) => { const a = PI + t * PI * 1.25; return [x + 0.09 + Math.cos(a) * 0.09, y - 0.14 + Math.sin(a) * 0.09, z]; })], (t) => 0.022 - t * 0.016, { seg: 4 }); }
}
export function floorGrate(g, x, z, w = 0.8, d = 0.8, yaw = 0) {
  g.in(x, 0, z, yaw, () => {
    g.m('dungeons_trim').c(0.8); const b = 0.12;
    g.bmm(-w / 2 - b, 0, -d / 2 - b, w / 2 + b, 0.025, -d / 2, 0.01, { skip: 'y' }); g.bmm(-w / 2 - b, 0, d / 2, w / 2 + b, 0.025, d / 2 + b, 0.01, { skip: 'y' });
    g.bmm(-w / 2 - b, 0, -d / 2, -w / 2, 0.025, d / 2, 0.01, { skip: 'y' }); g.bmm(w / 2, 0, -d / 2, w / 2 + b, 0.025, d / 2, 0.01, { skip: 'y' });
    g.c(1).m('void').hrect(-w / 2, -d / 2, w / 2, d / 2, 0.006);
    g.m('dungeons_rust'); const n = Math.round(w / 0.1); for (let i = 1; i < n; i++) { const px = -w / 2 + (i / n) * w; g.bx(px - 0.015, 0, -d / 2, px + 0.015, 0.022, d / 2, 'yzZ'); }
    for (const q of [-0.25, 0.25]) g.bx(-w / 2, 0, q * d - 0.02, w / 2, 0.018, q * d + 0.02, 'yxX');
  });
}
/** Damp streaks and moss at the foot of a wall span (wall frame). */
export function damp(R, x0, x1, h, n = 3, rnd) {
  if (R.dry) return;
  for (let i = 0; i < n; i++) { const x = lerp(x0, x1, rnd()), w = 0.5 + rnd() * 1.2, l = h * (0.4 + rnd() * 0.6); R.fx.wallStain(x, h - l / 2 + 0.2, 0.015, w, l, 0.5 + rnd() * 0.3, [0.1, 0.14, 0.08]); }
  for (let x = x0 + 0.5; x < x1; x += 1.5 + rnd() * 2) R.fx.wallStain(x, 0.3, 0.016, 2 + rnd() * 2, 1.0 + rnd() * 0.6, 0.45, [0.12, 0.2, 0.06]);
}

/** Chalk diagram of alchemical apparatus on a board in local XY. */
export function chalkAlchemy(g, cx, cy, s, z, rnd, kind = 0) {
  g.m('dungeons_chalk').c(0.6);
  const w = 0.012 * Math.max(1, s), P = (pts) => stroke(g, pts.map((p) => [cx + p[0] * s, cy + p[1] * s]), w, z);
  if (kind === 0) { // alembic over a furnace
    P(circ(-0.25, -0.05, 0.2, 18, PI * 0.62, PI * 2.38));
    P([[-0.32, 0.135], [-0.32, 0.3], [-0.25, 0.38], [-0.18, 0.3], [-0.18, 0.135]]);
    P([[-0.2, 0.33], [0.3, 0.12], [0.36, -0.02]]); P([[-0.19, 0.28], [0.27, 0.09]]);
    P(circ(0.36, -0.14, 0.11, 14, PI * 0.6, PI * 2.4));
    P([[-0.44, -0.08], [-0.35, -0.06], [-0.25, -0.09], [-0.15, -0.06], [-0.06, -0.08]]);
    P([[-0.5, -0.45], [-0.45, -0.27], [-0.05, -0.27], [0, -0.45], [-0.5, -0.45]]);
    for (let i = 0; i < 3; i++) P([[-0.36 + i * 0.11, -0.43], [-0.33 + i * 0.11, -0.36], [-0.31 + i * 0.11, -0.4], [-0.3 + i * 0.11, -0.32]]);
    for (let i = 0; i < 4; i++) P(circ(-0.3 + i * 0.05, 0.0 + (i % 2) * 0.07 + i * 0.02, 0.015 + (i % 2) * 0.01, 6));
    P([[0.1, 0.35], [0.45, 0.35]]); P([[0.4, 0.39], [0.45, 0.35], [0.4, 0.31]]);
  } else if (kind === 1) { // squared circle
    P(circ(0, 0, 0.42, 28)); P([[0, 0.42], [0.364, -0.21], [-0.364, -0.21], [0, 0.42]]); P([[-0.148, -0.21], [0.148, -0.21], [0.148, 0.086], [-0.148, 0.086], [-0.148, -0.21]]); P(circ(0, -0.062, 0.148, 18));
    for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; glyph(g, cx + Math.cos(a) * 0.55 * s, cy + Math.sin(a) * 0.42 * s, 0.07 * s, z, i, w); }
  } else { // table of elements
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) glyph(g, cx + (i - 1.5) * 0.26 * s, cy + (j - 1) * 0.28 * s, 0.08 * s, z, i + j * 4, w);
    P([[-0.55, 0.14], [0.55, 0.14]]); P([[-0.55, -0.14], [0.55, -0.14]]);
  }
  g.c(1);
}
export function glyph(g, x, y, s, z, k, w = 0.012) {
  const P = (pts) => stroke(g, pts.map((p) => [x + p[0] * s, y + p[1] * s]), w, z);
  switch (k % 8) {
    case 0: P([[0, 1], [0.9, -0.6], [-0.9, -0.6], [0, 1]]); break;
    case 1: P([[0, -1], [0.9, 0.6], [-0.9, 0.6], [0, -1]]); break;
    case 2: P([[0, 1], [0.9, -0.6], [-0.9, -0.6], [0, 1]]); P([[-0.8, 0.1], [0.8, 0.1]]); break;
    case 3: P([[0, -1], [0.9, 0.6], [-0.9, 0.6], [0, -1]]); P([[-0.8, -0.1], [0.8, -0.1]]); break;
    case 4: P(circ(0, 0, 0.8, 12)); P(circ(0, 0, 0.12, 5)); break;
    case 5: P(circ(0, 0, 0.8, 10, PI * 0.3, PI * 1.7)); P(circ(0.35, 0, 0.62, 8, PI * 0.45, PI * 1.55)); break;
    case 6: P(circ(0, 0.1, 0.45, 10)); P([[0, -0.35], [0, -1.1]]); P([[-0.35, -0.75], [0.35, -0.75]]); P(circ(0, 1.0, 0.45, 6, PI * 1.1, PI * 1.9)); break;
    default: P(circ(0, 0.35, 0.5, 10)); P([[0, -0.15], [0, -1.1]]); P([[-0.4, -0.65], [0.4, -0.65]]);
  }
}
/** Lines of illegible chalk script. */
export function chalkText(g, x0, x1, y, lines, z, rnd, lh = 0.11) {
  g.m('dungeons_chalk');
  for (let l = 0; l < lines; l++) {
    let x = x0 + (l % 4 === 0 ? 0 : 0.06); const end = lerp(x0 + (x1 - x0) * 0.5, x1, rnd()), yy = y - l * lh;
    g.c(0.5 + rnd() * 0.25);
    while (x < end) { const wl = 0.06 + rnd() * 0.16, n = Math.max(2, Math.round(wl / 0.025)); stroke(g, curve(n, (t) => [x + t * wl, yy + (Math.sin(t * n * 2.5) * 0.5 + (rnd() - 0.5) * 0.6) * lh * 0.28]), 0.008, z); x += wl + 0.04; }
  }
  g.c(1);
}

/** Framed blackboard on a wall or stand. (cx, y0) bottom centre in the current frame. */
export function blackboard(g, rnd, cx, y0, w, h, z = 0.05, o = {}) {
  const f = 0.1, mat = o.mat || 'dungeons_blackwood';
  g.m(mat);
  g.bb(cx, y0 + h / 2, z - 0.02, w + 0.04, h + 0.04, 0.04, 0.005);
  for (const s of [-1, 1]) { g.bb(cx + s * (w / 2 + f / 2), y0 + h / 2, z + 0.01, f, h + f * 2, 0.09, 0.02); g.bb(cx, y0 + h / 2 + s * (h / 2 + f / 2), z + 0.01, w + 0.01, f, 0.08, 0.02); }
  g.bb(cx, y0 - f - 0.01, z + 0.08, w + 0.2, 0.03, 0.16, 0.008);
  if (o.crest !== false) { g.prism(shift([[-w * 0.3, 0], [w * 0.3, 0], [w * 0.12, 0.12], [0, 0.3], [-w * 0.12, 0.12]], cx, y0 + h + f), z - 0.02, z + 0.04, { bevel: 0.015 }); for (const s of [-1, 1]) g.lathe([[0.05, 0], [0.03, 0.08], [0.05, 0.14], [0, 0.3]], { x: cx + s * (w / 2 + f / 2), y: y0 + h + f, z: z + 0.01, seg: 6 }); }
  g.m('dungeons_chalk'); for (let i = 0; i < 4; i++) { const x = cx + (rnd() - 0.5) * w * 0.8; g.bx(x, y0 - f + 0.005, z + 0.1, x + 0.07, y0 - f + 0.02, z + 0.115); }
  g.m('dungeons_wood').bb(cx + w * 0.3, y0 - f + 0.03, z + 0.1, 0.16, 0.05, 0.07, 0.01);
  if (o.tex) { g.m('board').fitV(cx - w / 2, y0, cx + w / 2, y0 + h, z + 0.003); return; }
  g.m('slate').c(0.6, 0.75, 0.7).vrect(cx - w / 2, y0, cx + w / 2, y0 + h, z + 0.003); g.c(1);
  const zz = z + 0.006, kinds = o.kinds || [0, 1];
  const tw = w * (kinds.length > 1 ? 0.36 : 0.5);
  g.m('dungeons_chalk').c(0.8); chalkText(g, cx - w / 2 + 0.15, cx - w / 2 + tw, y0 + h - 0.18, 1, zz, rnd, 0.16);
  stroke(g, [[cx - w / 2 + 0.15, y0 + h - 0.27], [cx - w / 2 + tw * 0.8, y0 + h - 0.27]], 0.01, zz);
  chalkText(g, cx - w / 2 + 0.15, cx - w / 2 + tw, y0 + h - 0.42, Math.floor((h - 0.55) / 0.12), zz, rnd, 0.12);
  const rest = w - tw - 0.2, each = rest / kinds.length;
  kinds.forEach((k, i) => chalkAlchemy(g, cx - w / 2 + tw + 0.1 + each * (i + 0.5), y0 + h / 2, Math.min(each, h) * 0.85, zz, rnd, k));
}

/** Table-top dressing for one student place centred at x; student at -z. */
export function place(R, rnd, x, y, d, o = {}) {
  const hd = d / 2, side = rnd.sign();
  const items = o.items || ['dg_mortar', 'dg_board', 'dg_scales', 'dg_vials', 'dg_bowl', 'dg_retort', 'book'];
  const pick = () => rnd.pick(items);
  const drop = (n, px, pz) => {
    const yaw = (rnd() - 0.5) * 0.8;
    if (n === 'dg_vials' || n === 'dg_retort') R.prop(n, px, y, pz, yaw, { tint: rnd.pick(BREWS) });
    else if (n === 'dg_bowl') R.prop(n, px, y, pz, yaw, { tint: rnd.pick([[0.5, 0.2, 0.15], [0.4, 0.45, 0.2], [0.7, 0.65, 0.5], [0.25, 0.2, 0.3]]) });
    else if (n === 'book') { if (rnd() < 0.5) R.movable('book', px, y, pz, yaw + rnd(), { tint: rnd.pick(TOMES) }); else R.prop('dg_stand', px, y, pz + 0.1, yaw * 0.5); }
    else if (n === 'jar') { const j = rnd.pick(TJARS), t = jarTint(rnd); R.breakable(j, px, y, pz, PI + yaw, { tint: t, s: 0.8, color: t }); }
    else R.prop(n, px, y, pz, yaw + (n === 'dg_mortar' ? rnd() * 6 : 0));
  };
  const a = pick(); let b = pick(); if (a === b) b = 'dg_bowl';
  drop(a, x + side * 0.36, -hd + 0.24 + rnd() * 0.08);
  if (rnd() < (o.density ?? 0.8)) drop(b === 'dg_scales' || b === 'dg_retort' ? 'jar' : b, x - side * 0.05 + (rnd() - 0.5) * 0.1, -hd + 0.17);
  if (rnd() < 0.5) R.prop(rnd.pick(['papers', 'scroll', 'dg_cj2']), x + side * 0.33, y, hd - 0.2, rnd() * 3, { tint: rnd.pick(BOTTLES) });
}
void scaleProf; void corbel; void smooth; void v3; void cached; void topAt; void halfAt; void follow; void potGeo; void skullGeo; void boneGeo;
