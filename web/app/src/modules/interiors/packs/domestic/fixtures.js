// Built-in kitchen fixtures, lights and enchanted kitchen work. Wall pieces use the wall frame (wall z=0, +Z into the room).
import { flameAt } from '../../lib.js';
import { LIVE, flameSheet, setFire } from './shader.js';
import { MAT, C, PI, TAU, clamp, lerp, curve, v3, mix, mul, rev, lump, blob, stick, limb, xAxis, hoop, rod4, chain, hangRod, tmpl, put, turned, wrapMould, segArch, voussoirs, quoins, topAt, shift, ceilHere, P, cue, steam, fireWash, hash, hex, ell, smooth, smoothstep, wob, fireSlot, FIRE, AMBER, WARM, CANDLE, COPPERS, CROCKS } from './common.js';
import { fowl, loaf } from './food.js';
import { CANDLES, lanternG, knifeG, spoonG, pinG, broomG } from './ware.js';

const key = (R, s) => s + R.fr.x.toFixed(1) + ',' + R.fr.z.toFixed(1);
const cop = (r) => r.pick(COPPERS);

// ------------------------------------------------------------------ lights
export function candles(R, x, y, z, o = {}) {
  const yaw = o.yaw ?? ((x * 7.1 + z * 3.3) % TAU), c = Math.cos(yaw), s = Math.sin(yaw), k = o.s || 1;
  P(R, 'candles', x, y, z, yaw, { s: k });
  const fs = CANDLES.map(([a, b, h]) => flameAt(R, x + (a * c + b * s) * k, y + h * k, z + (-a * s + b * c) * k, { w: 0.024, h: 0.075 }));
  const l = o.light ? R.light(x, y + 0.6, z, { i: o.light, r: o.r || 5.5, color: CANDLE, flicker: 0.12, vol: 0.1 }) : null;
  if (o.interact !== false) R.flame(fs, { light: l });
  return l;
}
export function hangLamp(R, x, y, z, o = {}) {
  const s = o.s || 1.5, top = o.top ?? ceilHere(R, x, z), col = o.color || AMBER;
  P(R, o.prop || 'lantern', x, y, z, 0.3, { s });
  R.geo((g) => hangRod(g, x, y + 0.53 * s, z, top + 0.15, o.links ?? 0.3));
  if (o.halo !== false) R.sprite('halo', x, y + 0.18 * s, z, 0.8 * s, 1, { i: o.halo ?? 0.13, color: col });
  return o.light ? R.light(x, y - (o.drop ?? 0.35), z, { i: o.light, r: o.r || 10, color: col, flicker: 0.05, vol: o.vol ?? 0.2, size: o.size || 0.4 }) : null;
}
function bracketG(g) {
  g.m(MAT.iron);
  g.prism([[0, -0.3], [0.06, -0.18], [0.07, 0.2], [0, 0.32], [-0.07, 0.2], [-0.06, -0.18]], 0, 0.03, { back: false, bevel: 0.008 });
  g.bx(-0.012, 0.2, 0, 0.012, 0.225, 0.5);
  limb(g, [[0, -0.2, 0.02], [0, -0.05, 0.12], [0, 0.12, 0.25], [0, 0.21, 0.42]], 0.012, 0.012, 4, 3);
  g.tube(curve(10, (t) => { const a = t * 5.5, r = 0.07 * (1 - t * 0.7); return [0, 0.12 + Math.sin(a) * r, 0.14 + Math.cos(a) * r]; }), 0.008, { seg: 3 });
  blob(g, 0, 0.212, 0.51, 0.025, [1, 1, 1]);
}
/** Lantern on a scrolled wall bracket. */
export function wallLamp(R, x, y, z, yaw = 0, o = {}) {
  return R.at(x, y, z, yaw, () => {
    const s = o.s || 1.1, col = o.color || AMBER;
    R.geo(() => put(R.d, tmpl('bracket', bracketG), 0, 0, 0));
    P(R, o.prop || 'lantern', 0, 0.2 - 0.54 * s, 0.44, 0.4, { s });
    const ly = 0.2 - 0.36 * s;
    R.sprite('halo', 0, ly, 0.44, 0.7 * s, 1, { i: o.halo ?? 0.14, color: col });
    if (o.glow !== false) R.glow(0, ly, 0.03, 1.3, [0, 0, 1], col, 0.07);
    return o.light ? R.light(0, ly, o.out ?? 0.9, { i: o.light, r: o.r || 9, color: col, flicker: 0.06, vol: o.vol ?? 0.15 }) : null;
  });
}
function torchG(g) {
  g.m(MAT.iron);
  g.prism([[0, -0.3], [0.07, -0.16], [0.08, 0.14], [0, 0.28], [-0.08, 0.14], [-0.07, -0.16]], 0, 0.025, { back: false, bevel: 0.008 });
  limb(g, [[0, -0.16, 0.02], [0, -0.18, 0.15], [0, -0.06, 0.27], [0, 0.04, 0.31]], 0.017, 0.015, 5, 3);
  limb(g, [[0, 0.1, 0.02], [0, 0.12, 0.17], [0, 0.08, 0.32]], 0.013, 0.013, 5, 2);
  g.tube(curve(10, (t) => { const a = t * 5, r = 0.07 * (1 - t * 0.7); return [0, -0.02 + Math.sin(a) * r, 0.14 + Math.cos(a) * r]; }), 0.008, { seg: 3 });
  g.in(0, -0.22, 0.27, [0.22, 0, 0], () => {
    g.m(MAT.oakd).cyl(0, 0, 0, 0.022, 0.034, 0.5, 7, 3);
    g.m(MAT.brass).c(0.8); rev(g, [[0.035, 0.38], [0.05, 0.42], [0.1, 0.5], [0.11, 0.53], [0.09, 0.53]], { seg: 10 }); g.c(1);
    g.m(MAT.iron); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.tube([[Math.cos(a) * 0.1, 0.52, Math.sin(a) * 0.1], [Math.cos(a) * 0.11, 0.6, Math.sin(a) * 0.11], [Math.cos(a) * 0.09, 0.68, Math.sin(a) * 0.09]], 0.008, { seg: 3 }); }
    g.m(MAT.coals); rev(g, [[0.09, 0.52], [0.07, 0.6], [0, 0.63]], { seg: 8 });
  });
}
/** Brass-cupped wall torch. */
export function torch(R, x, y, z, yaw = 0, o = {}) {
  return R.at(x, y, z, yaw, () => {
    R.geo(() => { put(R.d, tmpl('torch', torchG), 0, 0, 0); if (o.stain !== false) R.fx.wallStain(0, 1.2, 0.012, 0.8, 1.5, 0.35); });
    const col = o.color || [1, 0.6, 0.3];
    const f = R.sprite('torch', 0, 0.36, 0.41, 0.13, 0.42, { i: 1 });
    const h = R.sprite('halo', 0, 0.6, 0.46, 1.0, 1, { i: o.halo ?? 0.14, color: col });
    const l = o.light ? R.light(0, 0.75, o.out ?? 0.9, { i: o.light, r: o.r || 9, color: col, flicker: 0.14, vol: o.vol ?? 0.2 }) : null;
    if (o.glow !== false) R.glow(0, 0.6, 0.03, 1.5, [0, 0, 1], col, 0.08);
    R.flame([f, h], { light: l, kind: 'torch' });
    return l;
  });
}
/** Iron and copper corona with candles. */
export function corona(R, x, y, z, o = {}) {
  const r = o.r || 1.1, n = o.n || 10, top = o.top ?? ceilHere(R, x, z), col = o.color || WARM, hub = r * 1.1;
  R.geo((g) => {
    put(g, tmpl(`corona${r}_${n}`, (q) => {
      q.m(MAT.wrought);
      hoop(q, 0, 0, 0, r, 0.14, 0.05, 24); hoop(q, 0, r * 0.5, 0, r * 0.5, 0.1, 0.04, 16);
      q.m(MAT.copper2); rev(q, [[r + 0.006, -0.03], [r + 0.006, 0.03]], { seg: 24 });
      q.m(MAT.wrought);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3;
        q.in(0, 0, 0, a, () => {
          limb(q, [[0, -0.3, 0.05], [0, -0.25, r * 0.5], [0, -0.1, r * 0.85], [0, 0, r]], 0.025, 0.025, 4, 2);
          limb(q, [[0, 0.03, r], [0, r * 0.3, r * 0.75], [0, r * 0.5, r * 0.5]], 0.02, 0.02, 4, 2);
          q.rod([0, 0.05, r], [0, hub, 0], 0.012, 0.012, 4, false);
        });
      }
      rev(q, [[0, -0.7], [0.05, -0.55], [0.03, -0.45], [0.12, -0.3], [0.1, -0.2], [0.03, -0.08], [0.03, hub - 0.1], [0.06, hub], [0, hub + 0.08]], { seg: 8 });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        q.m(MAT.copper2); rev(q, [[0.01, 0.05], [0.065, 0.1], [0, 0.1]], { x: cx, z: cz, seg: 7 });
        q.m('wax').c(0.6, 0.55, 0.45).cyl(cx, 0.1, cz, 0.035, 0.032, 0.2 + (i % 3) * 0.04, 6); q.c(1);
      }
    }), x, y, z);
    hangRod(g, x, y + hub, z, Math.max(top, y + hub + 0.2) + 0.15, 0.6, 0.02);
  });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; flameAt(R, x + Math.cos(a) * r, y + 0.3 + (i % 3) * 0.04, z + Math.sin(a) * r, { w: 0.045, h: 0.14 }); }
  if (o.halo !== false) R.sprite('halo', x, y + 0.35, z, r * 1.6, 1, { i: o.halo ?? 0.1, color: col });
  return o.light ? R.light(x, y - (o.drop ?? 0.6), z, { i: o.light, r: o.range || 12, color: col, flicker: 0.05, size: r * 0.6, vol: o.vol ?? 0.15, ...(o.spot ? { dir: [0, -1, 0], angle: o.spot } : {}) }) : null;
}

// ------------------------------------------------------------------ enchanted work
const phase = (x, z) => (x * 1.37 + z * 2.11) % 6.283;

/** Self-chopping knife over a board at (x,y,z). */
export function chopper(R, x, y, z, yaw = 0, o = {}) {
  const ph = phase(x + R.fr.x, z + R.fr.z), sp = 7 + (ph % 1.5) * 2, cl = !!o.cleaver;
  R.at(x, y, z, yaw, () => {
    if (o.board !== false) P(R, o.board || (cl ? 'chopboard3' : ph > 3 ? 'chopboard2' : 'chopboard'), 0, 0, 0, 0);
    // pivot at the tip so the handle rises and falls like a cook's chop
    R.mover(0.2, 0.03, 0.0, PI, (g) => g.in(-0.3, 0, 0, 0, () => knifeG(g, 1.4, cl)), (t) => {
      const c = t * sp * 0.5 + ph, k = Math.abs(Math.sin(c)), burst = 0.55 + 0.45 * Math.sin(t * 0.7 + ph);
      return { rz: -0.42 * k * k * (0.4 + burst * 0.6) - 0.02, y: 0.005 + 0.03 * k, x: 0.06 * Math.sin(t * 0.9 + ph), z: 0.03 * Math.sin(t * 0.5 + ph) };
    }, { key: cl ? 'dom_cleaver' : 'dom_knife' });
  });
}
/** Self-stirring spoon in a pot whose surface is at y. */
export function stirrer(R, x, y, z, s = 1, o = {}) {
  const ph = phase(x + R.fr.x, z + R.fr.z), dir = ph > 3 ? -1 : 1, sp = 2.4 + (ph % 1.2);
  R.mover(x, y, z, 0, (g) => g.in(0.07, -0.06, 0, [0, 0, -0.35], () => g.in(0, 0, 0, 0, () => spoonG(g, 0.34), [1.5, 1.3, 1.5])), (t) => ({ ry: dir * t * sp + ph, y: Math.sin(t * 2.1 + ph) * 0.012, s }), { key: 'dom_spoon', ...(o.use || {}) });
}
export function roller(R, x, y, z, yaw = 0) {
  const ph = phase(x + R.fr.x, z + R.fr.z);
  R.at(x, y, z, yaw, () => {
    P(R, 'dough', 0, 0, 0, 0);
    R.mover(0.16, 0.06, 0.02, 0, (g) => pinG(g, 0.28, 0.035), (t) => { const d = Math.sin(t * 2.6 + ph) * 0.11; return { z: d, rx: d / 0.035 }; }, { key: 'dom_pin' });
  });
}
export function whisker(R, x, y, z) {
  const ph = phase(x + R.fr.x, z + R.fr.z);
  P(R, 'mixbowl2', x, y, z, ph);
  R.mover(x, y + 0.12, z, 0, (g) => g.in(0.06, 0, 0, [0, 0, -0.4], () => {
    g.m(MAT.steel); for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * PI, () => g.tube(curve(10, (t) => [Math.sin(t * TAU) * 0.05 * (0.5 + Math.sin(t * PI)), 0.16 - 0.09 * (1 - Math.cos(t * TAU)), 0]), 0.003, { seg: 3 }));
    g.m(MAT.copper).cyl(0, 0.15, 0, 0.014, 0.016, 0.14, 6);
  }), (t) => ({ ry: t * 9 + ph, y: Math.sin(t * 5) * 0.01 }), { key: 'dom_whisk' });
}
/** A broom sweeping by itself along a short run. */
export function sweeper(R, x, z, yaw, len = 2, o = {}) {
  const ph = phase(x, z), q = cue(R, x, 0.5, z), st = R.state('broom' + x.toFixed(1) + z.toFixed(1), { k: 0 });
  R.mover(x, 0, z, yaw, (g) => g.in(0, 0, 0, [0.28, 0, 0], () => broomG(g)), (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.25);
    const a = t * 0.35 + ph, sw = Math.sin(t * 5 + ph);
    return { x: Math.sin(a) * len * 0.5, z: sw * 0.18, ry: sw * 0.25 + (st.k > 0 ? (1 - st.k) * TAU * 3 : 0), rz: sw * 0.08, y: st.k > 0 ? Math.abs(Math.sin(t * 8)) * 0.15 * st.k : 0 };
  }, { key: 'dom_broom', pad: len, ...(o.use ? { useY: 0.9, r: 1.2, prompt: '逗逗扫帚 Tease the broom', use: () => { st.k = 1; q.sound('whoosh', 0.5); q.burst('dust', [0.6, 0.5, 0.4], 0.6); q.say('扫帚气呼呼地转了三圈，接着扫地。', 'The broom spins indignantly and goes back to sweeping.'); } } : {}) });
}
/** Simmering pot on a trivet over a small magical flame. */
export function simmer(R, x, y, z, o = {}) {
  const s = o.s || 1.1, kind = o.kind || 'stewpot';
  P(R, 'trivet', x, y, z, 0, { s });
  P(R, kind, x, y + 0.12 * s, z, phase(x, z), { s });
  if (o.fire !== false) R.sprite('fire', x, y + 0.01, z, 0.1 * s, 0.13 * s, { always: true, i: 0.6 });
  if (o.stir !== false) stirrer(R, x, y + 0.31 * s, z, s);
  if (o.steam !== false) steam(R, x, y + 0.33 * s, z, 0.22 * s, 1.1 * s, o.k || 1);
}

// ------------------------------------------------------------------ spits
const SKIN_D = hex('#3a1c0a'), SKIN = hex('#64361a'), SKIN_L = hex('#7c4822');
/** Body of revolution along X from a list of [x, halfHeight, halfWidth, lift]. */
function bodyX(g, st, col, seg = 18, n = 22) {
  const P = smooth(st, Math.max(1, Math.round(n / (st.length - 1))));
  const base = g.vcount, W = seg + 1;
  for (let i = 0; i < P.length; i++) {
    const [x, ry, rz, lift] = P[i], a0 = P[Math.max(0, i - 1)], a1 = P[Math.min(P.length - 1, i + 1)];
    const slope = (a1[1] - a0[1]) / Math.max(1e-3, a1[0] - a0[0]);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * TAU, c = Math.cos(a), sn = Math.sin(a), t = i / (P.length - 1);
      const cc = col(t, a); g.c(cc[0], cc[1], cc[2]);
      const end = i === 0 ? -1 : i === P.length - 1 ? 1 : 0;
      const rr = Math.max(0.5 * (ry + rz), 0.03);
      g.vertex(x, lift + c * Math.max(ry, 0), sn * Math.max(rz, 0), end || -clamp(slope, -3, 3), end ? 0 : (c * rr) / Math.max(ry, 0.03), end ? 0 : (sn * rr) / Math.max(rz, 0.03), (k / seg) * 1.2, x);
    }
  }
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * W + k; g.quadIdx(a, a + 1, a + W + 1, a + W); }
  g.c(1);
}
function spitFowl(g, x, s, yaw, roll = 0) {
  g.in(x, 0, 0, [roll, 0, 0], () => {
    const from = g.vcount; fowl(g, 0, -0.085 * s, 0, s, yaw);
    // deeper, crisper skin over the fire
    const to = g.m(MAT.crackle).mat, gl = g.m(MAT.glaze).mat;
    for (let i = from; i < g.vcount; i++) if (g.vmat[i] === gl) { const o = i << 4, c = g.u32[o + 10]; g.vmat[i] = to; g.u32[o + 3] = ((g.u32[o + 3] & 0xffff0000) | to) >>> 0; g.u32[o + 10] = ((((c & 255) * 0.62) | 0) | ((((c >> 8) & 255) * 0.5 | 0) << 8) | ((((c >> 16) & 255) * 0.45 | 0) << 16) | (c & 0xff000000)) >>> 0; }
  });
}
function hogG(g) {
  g.m(MAT.crackle);
  const col = (t, a) => { const back = 0.5 + 0.5 * Math.cos(a); return mix(mix(SKIN_L, SKIN, back), SKIN_D, clamp(0.25 + 0.45 * wob(a, t * 4, 3) + (t > 0.9 ? 0.4 : 0), 0, 1)); };
  // rump, belly, shoulder, neck, head and snout
  bodyX(g, [[-0.56, 0, 0, 0.02], [-0.53, 0.12, 0.1, 0.02], [-0.42, 0.2, 0.165, 0.01], [-0.22, 0.215, 0.18, -0.01], [0.0, 0.22, 0.185, -0.015], [0.16, 0.215, 0.175, 0.0], [0.26, 0.165, 0.13, 0.0], [0.33, 0.155, 0.13, -0.005], [0.41, 0.13, 0.115, -0.02], [0.48, 0.08, 0.075, -0.05], [0.55, 0.058, 0.06, -0.065], [0.6, 0.058, 0.062, -0.07], [0.61, 0.045, 0.05, -0.07], [0.612, 0, 0, -0.07]], col);
  for (const e of [-1, 1]) {
    g.m(MAT.crackle);
    ell(g, -0.38, -0.06, e * 0.13, 0.15, 0.13, 0.075, 12, null, { col: (t) => mix(SKIN, SKIN_D, t * 0.6) });
    g.c(SKIN); limb(g, [[-0.38, -0.1, e * 0.14], [-0.44, -0.22, e * 0.14], [-0.56, -0.27, e * 0.12]], 0, 0, 8, 3, (t) => lerp(0.075, 0.026, Math.min(1, t * 1.5)));
    ell(g, 0.14, -0.07, e * 0.13, 0.11, 0.12, 0.065, 10, null, { col: (t) => mix(SKIN, SKIN_D, t * 0.6) });
    g.c(SKIN); limb(g, [[0.14, -0.12, e * 0.13], [0.2, -0.24, e * 0.12], [0.33, -0.28, e * 0.1]], 0, 0, 8, 3, (t) => lerp(0.062, 0.024, Math.min(1, t * 1.5)));
    g.c(mul(SKIN_D, 0.6)); g.rod([-0.55, -0.267, e * 0.122], [-0.61, -0.285, e * 0.115], 0.03, 0.024, 6); g.rod([0.32, -0.278, e * 0.1], [0.38, -0.29, e * 0.095], 0.028, 0.022, 6); g.c(SKIN_D);
    // ear flopping forward
    g.surf(3, 4, (u, v) => { const w = 0.1 * (1 - v * 0.9) * Math.min(1, 0.6 + v * 3); return [0.32 + v * 0.14 + (u - 0.5) * w, 0.1 + Math.sin(v * 2.0) * 0.08 - (u - 0.5) * w * 0.5, e * (0.06 + v * 0.09) + (u - 0.5) * w * e * 0.5]; }, { twoSided: true, facing: [0, 1, 0] });
    g.m('black').c(1); g.bx(0.43, 0.0, e * 0.098 - 0.008, 0.455, 0.015, e * 0.098 + 0.008);
  }
  g.m(MAT.crackle).c(SKIN_D); g.tube(curve(10, (t) => [-0.55 - t * 0.08, 0.06 + Math.sin(t * 9) * 0.03, Math.cos(t * 9) * 0.03]), 0.014, { seg: 5 });
  g.c(1);
}
function spitG(g, L, kind) {
  g.m(MAT.iron); g.rod([-L / 2, 0, 0], [L / 2, 0, 0], 0.018, 0.018, 6);
  for (const s of [-1, 1]) { xAxis(g, s * (L / 2 - 0.35), 0, 0, () => g.cyl(0, -0.02, 0, 0.04, 0.04, 0.04, 6, 3)); g.bx(s * (L / 2 - 0.35) - 0.01, -0.12, -0.01, s * (L / 2 - 0.35) + 0.01, 0.12, 0.01); }
  // crank
  g.bx(L / 2 - 0.02, -0.02, -0.02, L / 2 + 0.02, 0.22, 0.02); g.m(MAT.oak).rod([L / 2, 0.2, 0], [L / 2 + 0.16, 0.2, 0], 0.022, 0.022, 6);
  const span = L - 1.1;
  if (kind === 0) { // whole hog
    const k = Math.min(1.9, span / 1.3);
    g.in(0, -0.02, 0, 0, () => hogG(g), k);
    const e = 0.7 * k + 0.45; for (const s of [-1, 1]) for (let x = e, i = 0; x < span / 2; x += 0.72, i++) spitFowl(g, s * x, 1.8, s > 0 ? PI : 0, i * 1.1 + s);
  } else if (kind === 1) {
    const n = Math.max(2, Math.floor(span / 0.8));
    for (let i = 0; i < n; i++) spitFowl(g, lerp(-span / 2 + 0.2, span / 2 - 0.2, i / (n - 1)), 1.7, i % 2 ? PI : 0, i * 1.3);
  } else {
    const n = Math.max(1, Math.floor(span / 0.75));
    for (let i = 0; i < n; i++) {
      const x = lerp(-span / 2, span / 2, (i + 0.5) / n);
      g.m(MAT.crackle);
      xAxis(g, x - 0.28, 0, 0, () => rev(g, [[0, 0], [0.12, 0.02], [0.16, 0.12], [0.15, 0.2], [0.165, 0.28], [0.15, 0.36], [0.16, 0.44], [0.12, 0.54], [0, 0.56]], { seg: 12, crease: 85, mod: (a, t) => 1 + 0.06 * Math.sin(a * 3 + t * 5), col: (t, a) => mix(SKIN_D, SKIN_L, 0.5 + 0.5 * Math.sin(a * 2 + t * 9 + i)) }));
      g.m('rope').c(0.4); for (const d of [-0.08, 0.08]) xAxis(g, x + d, 0, 0, () => rev(g, [[0.158, -0.006], [0.158, 0.006]], { seg: 12 })); g.c(1);
    }
  }
}
export function spit(R, x, y, z, L, kind = 0, o = {}) {
  const L2 = Math.round(L * 10) / 10, ph = phase(x + R.fr.x, y + R.fr.z);
  return R.mover(x, y, z, 0, (g) => { g.det = 0.7; spitG(g, L2, kind); }, (t) => ({ rx: t * (o.speed || 0.9) + ph }), { key: 'dom_spit' + L2 + '_' + kind, ...(o.use || {}) });
}

// ------------------------------------------------------------------ fire
/** Relative strength of a long fire along its length: a few heaped piles. */
const piles = (w, seed) => { const n = Math.max(2, Math.round(w / 1.7)); return (u) => { const edge = smoothstep(0, 0.14, u) * smoothstep(1, 0.86, u); const k = 0.5 + 0.5 * Math.cos((u * n - 0.5) * TAU); return edge * (0.55 + 0.45 * k * (0.75 + 0.25 * hash(Math.floor(u * n) + seed))); }; };
export function fireBed(g, w, d, z, y, rnd, slot = 0) {
  const env = piles(w, w);
  g.m(MAT.coals); g._u1 = slot;
  g.surf(Math.max(10, Math.round(w * 4)), 4, (u, v) => [(u - 0.5) * w, y + (0.08 + 0.14 * env(u)) * Math.sin(v * PI) * Math.min(1, Math.sin(u * PI) * 4) + 0.03 * Math.sin(u * 31 + v * 17) * Math.sin(v * PI), z + (v - 0.5) * d],
    { facing: [0, 1, 0], onVertex: (q, u, v) => q.color(clamp((0.3 + 0.8 * env(u)) * Math.sin(v * PI) ** 0.8, 0, 1), 1, 1) });
  const n = Math.max(3, Math.round(w / 0.4));
  g.m(LIVE.surf ? MAT.log : 'bark');
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, x = (u - 0.5) * w * 0.86 + rnd.range(-0.1, 0.1), L = rnd.range(0.6, 1.0), a = rnd.range(-0.6, 0.6), yy = y + 0.16 + (i % 2) * 0.12 + env(u) * 0.06, r = rnd.range(0.07, 0.11);
    const zz = z + rnd.range(-0.15, 0.15) * d;
    if (LIVE.surf) g.c(0.6 + 0.4 * env(u), 1, 1); else g.c(0.3);
    g.rod([x - Math.cos(a) * L / 2, yy - 0.06, zz - Math.sin(a) * L * 0.5], [x + Math.cos(a) * L / 2, yy + rnd.range(0.04, 0.16), zz + Math.sin(a) * L * 0.5], r, r * 0.85, 7);
  }
  g._u1 = 0; g.c(1);
}
/** Heat gradient on a fireback. */
export function fireGlow(g, w, h, y0, z, k = 1, mat = MAT.fireback, slot = 0) {
  g.m(mat); g._u1 = slot;
  const lit = mat === MAT.fireback;
  g.surf(lit ? 12 : 6, lit ? 8 : 4, (u, v) => [(u - 0.5) * w, y0 + v * h, z], { facing: [0, 0, 1], su: w, sv: h, onVertex: (q, u, v) => { const f = clamp((1 - v) ** 1.8 * Math.sin(u * PI) ** 0.7 * k, 0, 1); if (lit) q.color(0.08 + f * 0.92, 0.08 + f * 0.6, 0.08 + f * 0.35); else if (LIVE.surf) q.color(0.08 + f * 0.92, 0.5, 0.3); else q.color(f, f * 0.38, f * 0.1); } });
  g._u1 = 0; g.c(1);
}
/** Small fire for an oven mouth or firebox. */
function smallFire(R, x, y, z, hw, h, i = 0.5) {
  if (!LIVE.fx) { R.sprite('fire', x, y, z, hw, h, { i, always: true }); return; }
  const seed = hash(x * 3.1 + R.fr.z + R.fr.x);
  R.geo((g) => flameSheet(g, [x - hw * 1.3, y - 0.02, z], [x + hw * 1.3, y - 0.02, z], h * 1.35, (u) => Math.sin(u * PI) ** 0.6, { seed, scale: Math.max(0.3, h * 0.9), gain: 0.9 }));
}

/**
 * Great brick hearth with roasting spits. Wall frame, centred on x=0.
 * o: {w, h, d, top, spits:[kinds], light, kettles}
 */
export function hearth(R, o = {}) {
  const w = o.w || 6, d = o.d || 1.7, ow = w - (o.jamb || 1.6), oh = o.oh || 2.9, rise = o.rise || Math.min(1.1, ow * 0.22), top = o.top || 7.9;
  const rnd = R.sub(key(R, 'hearth')), kinds = o.spits || [0], fy = 0.12, back = 0.25;
  const loc = segArch(ow, oh, rise, 16), spring = oh - rise, lintel = oh + 0.75;
  R.solid(0, d / 2, w, d, 3.5, 0);
  const spitZ = d - (o.spitIn || 0.6), spitY = kinds.map((_, i) => (o.spitY || 1.1) + i * (o.spitGap || 0.75)), L = ow - 0.7;
  const hw2 = (o.flue || w * 0.55) / 2, fd = d * 0.6, slot = fireSlot(R);
  R.geo((g, r) => {
    // hearthstone
    g.m(MAT.trim).c(0.55); g.bmm(-w / 2 - 0.15, 0, 0, w / 2 + 0.15, fy, d + 0.6, 0.03, { skip: 'y' }); g.c(1);
    // body
    g.m(MAT.brick);
    const pts = shift(loc, 0, fy);
    g.wallHole(-w / 2, w / 2, fy, lintel, pts, d, {});
    for (const s of [-1, 1]) g.face([s * w / 2, fy, 0], [s * w / 2, fy, d], [s * w / 2, lintel, d], [s * w / 2, lintel, 0], [s, 0, 0]);
    // firebox
    const inner = pts.map(([x, y]) => [x * 0.82, y]);
    g.m(MAT.soot); g.reveal(pts, d, back, { inner, aoIn: 0.6 }); g.fill(inner, back);
    g.m(MAT.floor2).c(0.4).hrect(-ow / 2, back, ow / 2, d, fy + 0.004); g.c(1);
    fireGlow(g, ow * 0.8, oh * 0.9, fy, back + 0.01, 1.0, MAT.fireback, slot);
    if (LIVE.surf) { // the same warmth on the cheeks of the firebox
      g.m(MAT.fireback); g._u1 = slot;
      for (const s of [-1, 1]) g.surf(4, 6, (u, v) => [s * (lerp(ow * 0.41, ow / 2, u) - 0.012), fy + v * spring, lerp(back, d - 0.02, u)], { facing: [-s, 0, 0], onVertex: (q, u, v) => { const f = clamp((1 - v) ** 1.5 * (0.75 - u * 0.6), 0, 1); q.color(0.08 + f * 0.92, 0.3, 0.2); } });
      g._u1 = 0; g.c(1);
    } else {
      fireWash(R, 0, fy + 0.3, back + 0.04, ow * 0.4, oh * 0.7, 0.2, fy);
      fireWash(R, 0, fy + 0.25, back + 0.05, ow * 0.28, oh * 0.35, 0.22, fy);
    }
    // brick voussoirs and stone dressings
    g.m(MAT.trim).c(1);
    const head = segArch(ow, oh, rise, Math.round(ow * 2.4) | 1);
    g.m(MAT.brick2); voussoirs(g, head.map(([x, y]) => [x, y]), 0, fy, d, 0.42, 0.06, { key: false, gap: 0.08, jit: 0.3, bevel: 0.01 });
    g.m(MAT.trim);
    g.prism([[-0.16, oh + fy - 0.04], [0.16, oh + fy - 0.04], [0.24, oh + fy + 0.5], [-0.24, oh + fy + 0.5]], d, d + 0.14, { bevel: 0.02, back: false });
    quoins(g, 0, ow / 2, fy, fy + spring, d, 0.07, 0.34, 0.45);
    for (const s of [-1, 1]) { g.bmm(s > 0 ? ow / 2 - 0.05 : -ow / 2 - 0.5, fy + spring - 0.08, d - 0.1, s > 0 ? ow / 2 + 0.5 : -ow / 2 + 0.05, fy + spring + 0.08, d + 0.14, 0.02); g.c(0.8).bmm(s > 0 ? ow / 2 : -w / 2 - 0.06, fy, d - 0.3, s > 0 ? w / 2 + 0.06 : -ow / 2, fy + 0.3, d + 0.1, 0.03, { skip: 'y' }); g.c(1); }
    // oak bressummer / mantel
    g.m(MAT.oakd); g.bmm(-w / 2 - 0.12, lintel - 0.3, d - 0.1, w / 2 + 0.12, lintel + 0.05, d + 0.22, 0.03);
    g.m(MAT.oak); g.bmm(-w / 2 - 0.18, lintel + 0.05, 0, w / 2 + 0.18, lintel + 0.13, d + 0.3, 0.02);
    for (const s of [-1, 1]) g.in(s * (w / 2 - 0.3), lintel - 0.3, d, -PI / 2, () => g.prism([[0, -0.5], [0.06, -0.5], [0.1, -0.3], [0.2, -0.12], [0.2, 0], [0, 0]], -0.1, 0.1, { bevel: 0.015 }));
    g.m(MAT.iron); for (let x = -w / 2 + 0.6; x < w / 2 - 0.4; x += 1.2) g.bx(x - 0.04, lintel - 0.31, d + 0.21, x + 0.04, lintel + 0.06, d + 0.235, 'z');
    // tapering hood
    const y0 = lintel + 0.13, y1 = Math.min(top - 0.3, y0 + (o.hood || 2.2)), a = w / 2 - 0.1, b = hw2, da = d - 0.1;
    g.m(MAT.brick);
    const hood = (u, v, side) => { const e = v * v * (3 - 2 * v) * 0.4 + v * 0.6, hx = lerp(a, b, e), dz = lerp(da, fd, e), y = lerp(y0, y1, v); return side === 0 ? [lerp(-hx, hx, u), y, dz] : [side * hx, y, u * dz]; };
    const sootK = (q, u, v) => { const k = 1 - 0.45 * Math.sin(u * PI) * (0.4 + 0.6 * v); q.color(k, k, k); };
    g.surf(6, 5, (u, v) => hood(u, v, 0), { facing: [0, 0.3, 1], onVertex: sootK }); g.c(1);
    for (const s of [-1, 1]) g.surf(2, 5, (u, v) => hood(u, v, s), { facing: [s, 0.3, 0] });
    g.c(0.75).bx(-b, y1, 0, b, top + 0.2, fd, 'yYz'); g.c(1);
    g.m(MAT.trim); g.in(0, 0, 0, 0, () => { wrapMould(g, b, 0, fd, y1 - 0.1, 'string', 0.1, 0.2); });
    R.fx.wallStain(0, oh + fy + 0.45, d + 0.075, ow * 0.8, 0.9, 0.6);
    // fire dogs and bed
    const fw = ow * 0.72;
    fireBed(g, fw, Math.min(0.95, spitZ - back - 0.05), spitZ - 0.32, fy, r, slot);
    g.m(MAT.iron);
    for (let x = -fw / 2; x <= fw / 2 + 0.01; x += fw / Math.max(2, Math.round(fw / 1.2))) g.bx(x - 0.03, fy + 0.08, spitZ - 0.7, x + 0.03, fy + 0.14, spitZ + 0.2);
    g.m(MAT.wrought); for (let k = 0; k < 2; k++) g.bx(-fw / 2, fy + 0.14 + k * 0.13, spitZ + 0.18, fw / 2, fy + 0.17 + k * 0.13, spitZ + 0.21); g.m(MAT.iron);
    for (const s of [-1, 1]) { g.bx(s * fw / 2 - 0.035, fy, spitZ + 0.16, s * fw / 2 + 0.035, fy + 0.6, spitZ + 0.23); g.m(MAT.brass); turned(g, s * fw / 2, fy + 0.6, spitZ + 0.195, 0.22, 0.06, 'finial'); g.m(MAT.iron); }
    // cob irons (spit racks)
    const rackH = spitY[spitY.length - 1] + 0.25;
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.12);
      g.bx(x - 0.03, fy, spitZ - 0.1, x + 0.03, rackH, spitZ - 0.04);
      g.bx(x - 0.03, fy, spitZ - 0.5, x + 0.03, fy + 0.06, spitZ + 0.3);
      rod4(g, [x, fy, spitZ - 0.45], [x, 0.7, spitZ - 0.07], 0.04);
      for (const y of spitY) { g.bx(x - 0.02, y - 0.06, spitZ - 0.06, x + 0.02, y - 0.02, spitZ + 0.06); g.bx(x - 0.02, y - 0.06, spitZ + 0.03, x + 0.02, y + 0.04, spitZ + 0.06); }
      turned(g, x, rackH, spitZ - 0.07, 0.2, 0.04, 'finial', 6);
    }
    // crane bar for kettles
    if ((o.kettles ?? 2) > 0) g.bx(-ow * 0.42, oh + fy - 0.55, back + 0.45, ow * 0.42, oh + fy - 0.49, back + 0.51);
    if (o.over) o.over(g, { w, d, lintel, y1, b, fd });
    R.fx.stain(0, fy + 0.004, d + 0.3, 1.2, 0.5);
  });
  const st = R.state(key(R, 'fire'), { k: 0, g: 1 });
  const use = o.use && { ...o.use, use: (...a) => { st.k = 1; o.use.use(...a); } };
  kinds.forEach((k, i) => spit(R, 0, spitY[i], spitZ, L, k, { speed: 0.7 + i * 0.3, use: i === 0 ? use : null }));
  // hanging kettles at the ends
  const nk = o.kettles ?? 2;
  for (let i = 0; i < nk; i++) {
    const x = (i % 2 ? 1 : -1) * ow * 0.3 * (i > 1 ? 0.4 : 1), y = Math.min(oh + fy - 0.6, spitY[spitY.length - 1] + 1.25), bar = oh + fy - 0.52;
    const yy = Math.min(bar - 0.05, Math.max(1.75, y));
    R.geo((g) => chain(g, [x, bar, back + 0.48], [x, yy, back + 0.48], 0.1));
    P(R, 'hangcauldron', x, yy, back + 0.48, 0, { s: 1.1 });
  }
  // mantel dressing
  const nm = Math.floor(w / 0.9);
  for (let i = 0; i < nm; i++) {
    const x = lerp(-w / 2 + 0.5, w / 2 - 0.5, i / (nm - 1));
    if (o.skipMantel && Math.abs(x) < o.skipMantel) continue;
    const n = rnd.pick(['kettle', 'pot', 'jug', 'stockpot', 'crock', 'hlid']);
    if (n === 'hlid') P(R, n, x, lintel + 0.13 + 0.62, d - 0.1, 0, { s: 1.5, tint: cop(rnd) });
    else P(R, n, x, lintel + 0.13, d + 0.08, rnd() * 3, { s: n === 'jug' ? 1.5 : n === 'crock' ? 1.4 : 1.25, tint: n === 'crock' ? rnd.pick(CROCKS) : cop(rnd) });
  }
  // utensils on the jambs
  for (const s of [-1, 1]) {
    const x = s * (ow / 2 + (w - ow) / 4 + 0.12);
    if ((w - ow) / 2 > 0.7) { R.geo((g) => { g.m(MAT.iron).bx(x - 0.25, 1.9, d, x + 0.25, 1.94, d + 0.12); }); P(R, 'hladle', x - 0.12, 1.9, d + 0.12, 0, { s: 1.5 }); P(R, 'hpan2', x + 0.1, 1.9, d + 0.14, 0, { s: 1.1, tint: cop(rnd) }); }
  }
  // flames and light
  const fw = ow * 0.72, nf = Math.max(3, Math.round(fw / 1.5)), fs = [];
  if (LIVE.fx) {
    const fh = (o.fh || 1.4) * 1.45, env = piles(fw, w), sd = hash(R.fr.x + R.fr.z * 1.7);
    R.geo((g) => {
      const sheet = (k, dz, hk, gain, i) => flameSheet(g, [-fw * k / 2, fy + 0.1, spitZ - 0.3 + dz], [fw * k / 2, fy + 0.1, spitZ - 0.3 + dz], fh * hk, (u) => env(0.5 + (u - 0.5) * k) * Math.min(1, Math.sin(u * PI) * 5), { slot, seed: (sd + i * 0.31) % 1, gain, scale: 0.9 + fh * 0.15, lean: [0, -0.15] });
      sheet(0.95, -0.3, 1.1, 0.75, 0); sheet(1.0, -0.05, 1.0, 0.85, 1); sheet(0.85, 0.2, 0.65, 0.8, 2);
      // short cross sheets give the fire body from oblique views
      const n = Math.max(2, Math.round(fw / 1.7));
      for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * fw; flameSheet(g, [x, fy + 0.1, spitZ - 0.75], [x + 0.1, fy + 0.1, spitZ + 0.1], fh * 0.9, (u) => Math.sin(u * PI) ** 0.7, { slot, seed: (sd + i * 0.17 + 0.5) % 1, gain: 0.6 }); }
    });
  }
  for (let i = 0; i < (LIVE.fx ? 0 : nf); i++) { const t = (i + 0.5) / nf, x = lerp(-fw * 0.4, fw * 0.4, t) + (hash(i + w) - 0.5) * 0.3, k = 0.75 + 0.45 * Math.sin(t * PI) * (0.8 + 0.4 * hash(i * 7 + w)); fs.push(R.sprite('fire', x, fy + 0.1, spitZ - 0.35 + (i % 2) * 0.15, (fw / nf) * 0.85, (o.fh || 1.4) * k, { i: o.fi || 0.75, min: 0.8, color: [1, 0.85, 0.7] })); }
  const halo = R.sprite('halo', 0, 1.1, d + 0.3, ow * 0.75, 1, { i: o.halo || 0.2, color: FIRE, min: 0.8 });
  if (LIVE.fx) fs.push(halo);
  const l = R.light(0, 1.9, d + 1.8, { i: o.light || 40, r: o.r || 13, color: FIRE, flicker: 0.16, mode: 'fire', size: 1.6, vol: 0.18 });
  const inner = o.inner ? R.light(0, 0.6, spitZ - 0.7, { i: o.inner, r: 5, color: FIRE, flicker: 0.2, mode: 'fire', size: 0.8, vol: 0.1 }) : null;
  if (LIVE.fx || LIVE.surf) R.update((dt) => {
    st.k = Math.max(0, st.k - dt * 0.2);
    const want = l.force === 0 ? 0 : 1; st.g += clamp(want - st.g, -dt * 1.5, dt * 1.5);
    setFire(slot, st.g * (1 + st.k));
    l.on = 1 + st.k * 0.5; if (inner) inner.on = st.g * (1 + st.k * 0.6);
  });
  R.glow(0, 0.03, d + 1.8, ow * 0.8, [0, 1, 0], FIRE, 0.12, { min: 0.8 });
  R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
  if (o.embers !== false) R.emit(0, 0.6, spitZ - 0.2, { rate: 5, box: [fw * 0.4, 0.1, 0.2], velocity: [0, 1.1, 0], speed: 0.3, life: 1.6, size: 0.018, sizeEnd: 0.005, color: [1, 0.55, 0.18], colorEnd: [1, 0.2, 0.05], alpha: 1, alphaEnd: 0, intensity: 3, turbulence: 0.5, maxDistance: 30 });
  for (const s of [-1, 1]) R.seat(s * ow * 0.25, d + 1.1, PI, 'stand');
  return { l, d, w, lintel, ow };
}

// ------------------------------------------------------------------ bread ovens
/** Bank of domed brick bread ovens on a stone base. */
export function ovens(R, o = {}) {
  const n = o.n || 2, pitch = o.pitch || 2.6, w = n * pitch + 0.4, d = o.d || 1.9, by = 0.95, rnd = R.sub(key(R, 'oven'));
  R.solid(0, d / 2, w, d, 2.6, 0);
  const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch), fz = d - 0.25, rr = pitch / 2 - 0.12;
  R.geo((g) => {
    // base with log arches
    g.m(MAT.wall);
    for (const cx of xs) {
      const loc = segArch(pitch - 0.9, 0.62, 0.25, 8), pts = shift(loc, cx, 0);
      g.m(MAT.wall); g.wallHole(cx - pitch / 2 - (cx === xs[0] ? 0.2 : 0), cx + pitch / 2 + (cx === xs[n - 1] ? 0.2 : 0), 0, by - 0.12, pts, d, {});
      g.m(MAT.soot); g.reveal(pts, d, d - 0.7, { aoIn: 0.4 }); g.fill(pts, d - 0.7);
      g.m(MAT.trim); voussoirs(g, loc, cx, 0, d, 0.16, 0.04, { key: false });
    }
    g.m(MAT.wall); for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d], [s * w / 2, by - 0.12, d], [s * w / 2, by - 0.12, 0], [s, 0, 0]);
    g.m(MAT.trim).c(0.65); g.bmm(-w / 2 - 0.06, by - 0.12, 0, w / 2 + 0.06, by, d + 0.1, 0.025); g.c(1);
    for (const cx of xs) {
      // dome
      const cz = 0.55, dz = (fz - 0.25 - cz) / rr;
      g.m(MAT.brick);
      g.in(cx, by, cz, 0, () => rev(g, [[rr, 0], ...curve(7, (t) => [t === 1 ? 0 : rr * Math.cos(t * PI / 2) ** 0.8, 0.45 + Math.sin(t * PI / 2) * rr * 0.95])], { seg: 20, sz: dz, crease: 80, col: (t) => { const k = 1 - t * 0.4; return [k, k, k]; } }));
      g.m(MAT.iron); rev(g, [[rr + 0.01, 0.4], [rr + 0.01, 0.47]], { x: cx, y: by, z: cz, seg: 20, sz: dz });
      // facade
      const fw = 1.6, fh = 1.25, loc = segArch(0.95, 0.72, 0.42, 10), pts = shift(loc, cx, by);
      g.m(MAT.brick2); g.wallHole(cx - fw / 2, cx + fw / 2, by, by + fh, pts, fz + 0.05, {});
      for (const s of [-1, 1]) g.face([cx + s * fw / 2, by, fz - 0.7], [cx + s * fw / 2, by, fz + 0.05], [cx + s * fw / 2, by + fh, fz + 0.05], [cx + s * fw / 2, by + fh, fz - 0.7], [s, 0, 0]);
      g.m(MAT.trim).c(0.7); g.bmm(cx - fw / 2 - 0.06, by + fh, fz - 0.7, cx + fw / 2 + 0.06, by + fh + 0.12, fz + 0.12, 0.02);
      voussoirs(g, loc, cx, by, fz + 0.05, 0.2, 0.05);
      // glowing chamber, kept in front of the dome skin
      g.m(MAT.fireback).c(0.5, 0.3, 0.2); g.reveal(pts, fz + 0.05, fz - 0.24, {}); g.c(1);
      g.in(cx, 0, 0, 0, () => { fireGlow(g, 0.95, 0.72, by, fz - 0.24, 1.2, LIVE.surf ? MAT.ovenin : MAT.fireback); });
      if (!LIVE.surf) fireWash(R, cx + 0.05, by + 0.05, fz - 0.225, 0.42, 0.55, 0.32, by);
      g.m(MAT.coals).bx(cx + 0.18, by, fz - 0.23, cx + 0.44, by + 0.06, fz - 0.1, 'y');
      g.m(MAT.soot).hrect(cx - 0.48, fz - 0.24, cx + 0.48, fz + 0.05, by + 0.005);
      loaf(g, cx - 0.2, by, fz - 0.1, 1, 0.3, 0); loaf(g, cx + 0.15, by, fz - 0.08, 0.95, 0.3, 3);
      // flue
      g.m(MAT.brick).c(0.8); g.bx(cx - 0.3, by + 0.8, 0, cx + 0.3, o.top || 7, 0.5, 'zyY'); g.c(1);
      g.m(MAT.iron); g.bx(cx - 0.32, by + 2.2, 0, cx + 0.32, by + 2.3, 0.52, 'z');
      R.fx.wallStain(cx, by + 1.0, fz + 0.11, 1.0, 0.6, 0.6);
      // iron oven door leaning
      if (cx === xs[n - 1]) g.in(cx + 0.95, by, fz + 0.16, [-0.25, -0.3, 0], () => { g.m(MAT.iron); g.prism(segArch(0.5, 0.45, 0.22, 6), 0, 0.03); g.m(MAT.brass).bx(-0.08, 0.2, 0.03, 0.08, 0.23, 0.07); });
    }
    // peels leaning on the end
    if (o.peels !== false) for (let i = 0; i < 2; i++) g.in(w / 2 + 0.12 + i * 0.05, 0, d - 0.5 - i * 0.45, [0, PI / 2, 0], () => g.in(0, 0, 0.25, [-0.14, 0, 0], () => { g.m(MAT.beech).c(0.8); g.prism([[-0.16, 0], [0.16, 0], [0.17, 0.3], [0.04, 0.42], [-0.04, 0.42], [-0.17, 0.3]], -0.01, 0.01); g.cyl(0, 0.4, 0, 0.02, 0.018, 1.6, 6); g.c(1); }));
  });
  xs.forEach((cx, i) => {
    P(R, 'logs', cx, 0, d - 0.35, 0, { s: [Math.min(1.2, (pitch - 1.0) / 1.2), 0.6, 1], solid: false });
    smallFire(R, cx + 0.26, by + 0.03, fz - 0.18, 0.16, 0.36, 0.6);
    R.glow(cx, by + 0.012, d + 0.0, 0.5, [0, 1, 0], FIRE, 0.15, { always: true });
    R.seat(cx + 0.2, d + 0.8, PI, 'stand');
    if (i === 0 || o.allSteam) steam(R, cx, by + 0.6, fz + 0.15, 0.3, 1.3, 0.7);
  });
  // loaves cooling on the ledge between ovens
  for (let i = 0; i < n - 1; i++) P(R, rnd() < 0.5 ? 'rolls' : 'pie', (xs[i] + xs[i + 1]) / 2 - 0.05, by, d - 0.12, 0.2, { s: 0.9 });
  return o.light === 0 ? null : R.light(0, 1.7, d + 0.8, { i: o.light || 16, r: o.r || 8, color: FIRE, flicker: 0.1, mode: 'fire', size: 0.6, vol: 0.2 });
}

// ------------------------------------------------------------------ range
/** Brick cooking range under a copper hood, crowded with simmering pots. */
export function range(R, o = {}) {
  const w = o.w || 5, d = 1.1, h = 0.9, rnd = R.sub(key(R, 'range')), n = Math.max(2, Math.round(w / 1.25)), pw = w / n;
  R.solid(0, d / 2, w, d, h + 0.2, 0, { walk: false });
  R.geo((g) => {
    g.m(MAT.brick);
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + (i + 0.5) * pw, loc = segArch(pw * 0.5, 0.42, 0.14, 6), pts = shift(loc, cx, 0.22);
      g.m(MAT.brick); g.wallHole(cx - pw / 2, cx + pw / 2, 0, h - 0.06, pts, d - 0.05, {});
      g.m(MAT.soot); g.reveal(pts, d - 0.05, d - 0.5, { bottom: true });
      g.in(cx, 0, 0, 0, () => fireGlow(g, pw * 0.5, 0.42, 0.22, d - 0.5, 0.8, MAT.ovenin));
      g.m(MAT.coals).bx(cx - pw * 0.24, 0.22, d - 0.5, cx + pw * 0.24, 0.3, d - 0.12, 'y');
      g.m(MAT.iron);
      for (let k = 1; k < 6; k++) { const x = cx - pw * 0.25 + (k * pw * 0.5) / 6; g.bx(x - 0.012, 0.22, d - 0.1, x + 0.012, 0.22 + topAt(loc, x - cx), d - 0.08, 'yY'); }
      g.archMould(pts, 'archivoltS', 0.06, 0.03, d - 0.05);
    }
    g.m(MAT.brick); for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d - 0.05], [s * w / 2, h, d - 0.05], [s * w / 2, h, 0], [s, 0, 0]);
    g.m(MAT.iron).bmm(-w / 2 - 0.04, h - 0.07, 0, w / 2 + 0.04, h, d + 0.02, 0.015);
    g.m(MAT.brass).rod([-w / 2, h - 0.12, d + 0.1], [w / 2, h - 0.12, d + 0.1], 0.018, 0.018, 6);
    for (let i = 0; i <= n; i++) { const x = clamp(-w / 2 + i * pw, -w / 2 + 0.05, w / 2 - 0.05); g.bx(x - 0.012, h - 0.13, d - 0.05, x + 0.012, h - 0.11, d + 0.1); }
    // tiled splashback
    g.m(MAT.brick2); g.surf(6, 3, (u, v) => [(u - 0.5) * w, lerp(h, 2.3, v), 0.02], { facing: [0, 0, 1], onVertex: (q, u, v) => { const k = 0.9 - 0.5 * v; q.color(k, k, k); } }); g.c(1);
    g.m(MAT.iron).rod([-w / 2 + 0.2, 1.95, 0.08], [w / 2 - 0.2, 1.95, 0.08], 0.012, 0.012, 4);
    // copper hood
    const hy = 2.25, hd = d + 0.15, hw = w / 2 + 0.1, tw = Math.min(0.8, w * 0.18), ty = 3.5, top = o.top || 7;
    g.m(MAT.hood);
    g.bx(-hw, hy, 0, hw, hy + 0.3, hd, 'zY');
    g.face([-hw, hy + 0.3, hd], [hw, hy + 0.3, hd], [tw, ty, 0.6], [-tw, ty, 0.6], v3.norm([0, hd - 0.6, ty - hy - 0.3]));
    for (const s of [-1, 1]) g.face([s * hw, hy + 0.3, 0], [s * hw, hy + 0.3, hd], [s * tw, ty, 0.6], [s * tw, ty, 0], v3.norm([s * (ty - hy), hw - tw, 0]));
    g.bx(-tw, ty, 0, tw, top, 0.6, 'zyY');
    g.m(MAT.brass).c(0.65); g.bx(-hw - 0.01, hy + 0.26, hd - 0.01, hw + 0.01, hy + 0.32, hd + 0.02); g.bx(-hw - 0.01, hy - 0.01, hd - 0.01, hw + 0.01, hy + 0.04, hd + 0.02);
    for (let i = 1; i < n * 2; i++) { const t = i / (n * 2); rod4(g, [lerp(-hw, hw, t), hy + 0.3, hd + 0.005], [lerp(-tw, tw, t), ty, 0.605], 0.03, 0.02); }
    wrapMould(g, tw, 0, 0.6, ty - 0.05, 'slab', 0.04, 0.1); g.c(1);
    // rail
    g.m(MAT.iron).rod([-hw + 0.1, hy - 0.06, hd + 0.06], [hw - 0.1, hy - 0.06, hd + 0.06], 0.012, 0.012, 5);
    for (let x = -hw + 0.2; x < hw; x += 1.5) g.bx(x - 0.01, hy - 0.07, hd, x + 0.01, hy, hd + 0.07);
  });
  // pots along the top
  let x = -w / 2 + 0.15, i = 0, stirs = o.stirs ?? 2, steams = o.steams ?? 4;
  while (x < w / 2 - 0.5) {
    const kind = i % 4 === 0 ? 'big' : rnd.pick(['stewpot', 'souppot', 'stockpot', 'stockpot', 'kettle', 'stewpot', 'cauldron']);
    const s = kind === 'big' ? 1.8 : kind === 'cauldron' ? 0.95 : rnd.range(1.15, 1.4), half = kind === 'roastpan' ? 0.36 : kind === 'big' ? 0.42 : 0.31;
    if (x + half * 2 > w / 2 - 0.05) break;
    const cx = x + half, cz = 0.58 + rnd.range(-0.06, 0.06);
    const name = kind === 'big' ? rnd.pick(['stewpot', 'souppot']) : kind;
    P(R, name, cx, h, cz, name === 'roastpan' ? 0 : name === 'pan' ? -1.2 : rnd() * 3, { s: name === 'roastpan' ? 1.05 : s, tint: cop(rnd) });
    if (name === 'stewpot' || name === 'souppot') {
      if (stirs-- > 0) stirrer(R, cx, h + 0.19 * s, cz, s);
      if (steams-- > 0) steam(R, cx, h + 0.22 * s, cz, 0.22 * s, 1.0, 1.1);
    } else if (name === 'kettle' && steams > 0 && rnd() < 0.5) { steams--; steam(R, cx, h + 0.3, cz, 0.12, 0.7, 0.8); }
    x += half * 2 + 0.02; i++;
  }
  for (let k = 0; k < n; k++) {
    const cx = -w / 2 + (k + 0.5) * pw;
    if (k % 2 === 0 || LIVE.fx) smallFire(R, cx, 0.26, d - 0.25, pw * 0.2, 0.3, 0.45);
    P(R, k % 2 ? 'hutensils' : 'hpan', cx, 2.19, d + 0.21 + (k % 2 ? 0 : 0.12), 0, { s: k % 2 ? 0.9 : 0.8, tint: cop(rnd) });
    P(R, k % 2 ? 'hlid' : 'hutensils', cx + 0.1, 1.95, 0.09, 0, { s: k % 2 ? 1.1 : 0.9 });
    if (k % 2 === 0) R.seat(cx + 0.3, d + 0.65, PI, 'stand');
  }
  P(R, 'towel', -w / 2 + pw, h - 0.1, d + 0.12, 0, { tint: [0.8, 0.75, 0.68] });
  return o.light ? R.light(0, 2.6, d + 2.6, { i: o.light * 1.2, r: o.r || 9, color: [1, 0.58, 0.28], flicker: 0.08, vol: 0.12, size: 1.6, dir: [0, -0.8, -1], angle: 60 }) : null;
}

// ------------------------------------------------------------------ copper wall
/** A wall hung thick with copper pans over shelves of pots. */
export function copperWall(R, w, o = {}) {
  const rnd = R.sub(key(R, 'copper')), d = 0.6, top = o.top || 4.3, arch = o.arch || 0;
  R.solid(0, d / 2, w, d, 1.0, 0, { walk: false });
  const rails = []; for (let y = 2.3; y <= top + arch; y += 0.68) rails.push(y);
  const halfAtY = (y) => (y <= top + 0.01 ? w / 2 : (w / 2) * Math.sqrt(Math.max(0, 1 - ((y - top) / (arch + 0.3)) ** 2)));
  R.geo((g) => {
    g.m(MAT.plankd).c(0.8).vrect(-w / 2, 0, w / 2, top + 0.15, 0.02);
    if (arch) { const pts = curve(12, (t) => { const a = t * PI; return [-Math.cos(a) * w / 2, top + 0.15 + Math.sin(a) * (arch + 0.3)]; }); g.fill(pts, 0.02); g.c(1).m(MAT.oak); g.archMould(pts, 'archivoltS', 0.16, 0.12, 0.02); }
    g.c(1);
    g.m(MAT.oak);
    // potboard and bench
    g.bmm(-w / 2, 0.12, 0, w / 2, 0.18, d, 0.01); g.bmm(-w / 2 - 0.03, 0.86, 0, w / 2 + 0.03, 0.93, d + 0.04, 0.015);
    const nb = Math.max(1, Math.round(w / 1.8));
    for (let i = 0; i <= nb; i++) { const x = clamp(-w / 2 + (i * w) / nb, -w / 2 + 0.05, w / 2 - 0.05); g.bmm(x - 0.05, 0, d - 0.12, x + 0.05, 0.86, d - 0.02, 0.01, { skip: 'y' }); g.bmm(x - 0.06, 0.93, 0, x + 0.06, top + 0.2, 0.08, 0.012); }
    g.bx(-w / 2, 0.74, d - 0.06, w / 2, 0.86, d - 0.02);
    if (!arch) g.mould(-w / 2 - 0.05, w / 2 + 0.05, top + 0.15, 'cornice', 0.14, 0.2, 0.02); else g.mould(-w / 2 - 0.05, w / 2 + 0.05, top + 0.1, 'string', 0.1, 0.12, 0.02);
    g.m(MAT.iron);
    for (const y of rails) { if (y > top + 0.01) { const hw = halfAtY(y) - 0.1; g.bx(-hw, y, 0.06, hw, y + 0.035, 0.09, 'z'); continue; } g.bx(-w / 2 + 0.05, y, 0.1, w / 2 - 0.05, y + 0.035, 0.125); for (let i = 0; i <= nb; i++) { const x = clamp(-w / 2 + (i * w) / nb, -w / 2 + 0.05, w / 2 - 0.05); g.bx(x - 0.015, y, 0.05, x + 0.015, y + 0.035, 0.12); } }
  });
  // big pots below and on the bench
  for (let x = -w / 2 + 0.45; x < w / 2 - 0.35; x += 1.1) P(R, rnd() < 0.75 ? 'bigpot' : 'cauldron', x, 0.18, 0.3 + 0.02, rnd() * 3, { s: rnd.range(0.8, 0.95), tint: cop(rnd) });
  const nr = Math.max(1, Math.floor(w / 1.65));
  for (let i = 0; i < nr; i++) P(R, (i + (o.v || 0)) % 2 ? 'potrow2' : 'potrow', lerp(-w / 2, w / 2, (i + 0.5) / nr), 0.93, 0.32, 0, { tint: cop(rnd) });
  // graduated pans: largest at the bottom
  rails.forEach((y, j) => {
    const hw = halfAtY(y);
    let x = -hw + 0.12;
    const base = Math.max(1.0, 1.4 - j * 0.08);
    while (x < hw - 0.3) {
      const kind = rnd.pick(j === 0 ? ['hpan', 'hpan', 'hsauce', 'hlid', 'hpan2', 'hpan'] : ['hpan', 'hpan', 'hlid', 'hsauce', 'hpan', 'hsauce', 'hpan2']);
      const s = Math.min(base * rnd.range(0.7, 1.25), kind === 'hlid' ? 1.5 : j === 0 ? 1.7 : 1.35), half = (kind === 'hlid' ? 0.2 : kind === 'hsauce' ? 0.15 : 0.175) * s;
      if (x + half * 2 > hw - 0.1) break;
      const z = kind === 'hpan' ? 0.14 + 0.1 * s : kind === 'hsauce' ? 0.13 + 0.19 * s : kind === 'hlid' ? 0.06 : 0.15;
      if (rnd() > 0.1) P(R, kind, x + half, y + 0.01 - rnd() * 0.06, z, rnd.range(-0.25, 0.25), { s, tint: cop(rnd) });
      x += half * 2 + 0.07;
    }
  });
  return o.light ? R.light(w * 0.2, 3.6, 3.0, { i: o.light, r: o.r || 8, color: WARM, flicker: 0.03, vol: 0.1, size: 1.2 }) : null;
}

// ------------------------------------------------------------------ hanging racks
const PROV = ['onions', 'garlic', 'herbs', 'herbs', 'sausagestr', 'hangham', 'salami', 'herbs', 'hangham'];
const COPPERSET = ['hpan', 'hpan', 'hsauce', 'hpot', 'hladle', 'hpan', 'hpan2'];
/** Rectangular iron rack hung over a table, long axis X. */
export function potRack(R, x, y, z, yaw, L = 3, o = {}) {
  const rnd = R.sub('rack' + x.toFixed(1) + z.toFixed(1)), D = o.d || 0.8, set = o.set === 'prov' ? PROV : o.set === 'mix' ? [...PROV, ...COPPERSET] : o.set || COPPERSET;
  R.at(x, 0, z, yaw, () => {
    const tops = [-1, 1].map((s) => ceilHere(R, s * (L / 2 - 0.3), 0));
    R.geo((g) => {
      put(g, tmpl('rack' + L + D, (q) => {
        q.m(MAT.iron);
        for (const s of [-1, 1]) { q.bx(-L / 2, -0.03, s * D / 2 - 0.015, L / 2, 0.03, s * D / 2 + 0.015); q.bx(s * L / 2 - 0.015, -0.03, -D / 2, s * L / 2 + 0.015, 0.03, D / 2); }
        for (let i = 1; i < 6; i++) { const xx = -L / 2 + (i * L) / 6; q.bx(xx - 0.01, 0.0, -D / 2, xx + 0.01, 0.02, D / 2, 'zZ'); }
        for (const s of [-1, 1]) { for (const e of [-1, 1]) q.rod([s * (L / 2 - 0.3), 0.02, e * D / 2], [s * (L / 2 - 0.3), 0.7, 0], 0.01, 0.01, 4, false); }
        q.m(MAT.copper); for (const s of [-1, 1]) for (const e of [-1, 1]) blob(q, s * L / 2, 0, e * D / 2, 0.04, [1, 1, 1]);
      }), 0, y, 0);
      [-1, 1].forEach((s, i) => hangRod(g, s * (L / 2 - 0.3), y + 0.7, 0, tops[i] + 0.2, 0));
    });
    const step = o.step || 0.42, n = Math.floor((L - 0.2) / step);
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
      if (rnd() < 0.12) continue;
      const k = rnd.pick(set), xx = lerp(-L / 2 + 0.2, L / 2 - 0.2, (i + (e > 0 ? 0.25 : 0.75)) / n);
      const isC = COPPERSET.includes(k);
      P(R, k, xx, y - 0.02, e * D / 2 + (k === 'hpan' ? 0.08 : k === 'hsauce' ? 0.12 : 0) * e, (e > 0 ? 0 : PI) + rnd.range(-0.5, 0.5), { s: rnd.range(0.9, 1.2), tint: isC ? cop(rnd) : undefined });
    }
    if (o.top !== false && o.set !== 'prov') for (let i = 0; i < Math.floor(L / 1.4); i++) P(R, rnd.pick(['pot', 'kettle', 'stockpot']), lerp(-L / 2, L / 2, (i + 0.5) / Math.floor(L / 1.4)), y + 0.02, 0, rnd() * 3, { s: 0.9, tint: cop(rnd) });
  });
}
/** Round hanging rack. */
export function roundRack(R, x, y, z, r = 0.9, o = {}) {
  const rnd = R.sub('rrack' + x.toFixed(1) + z.toFixed(1)), top = ceilHere(R, x, z), set = o.set || [...COPPERSET, 'herbs', 'onions', 'garlic'];
  R.geo((g) => {
    put(g, tmpl('rrack' + r, (q) => {
      q.m(MAT.iron); hoop(q, 0, 0, 0, r, 0.07, 0.03, 24); hoop(q, 0, 0.35, 0, r * 0.55, 0.05, 0.03, 16);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a); q.rod([c * r, 0, s * r], [c * r * 0.55, 0.35, s * r * 0.55], 0.012, 0.012, 4, false); if (i % 2 === 0) q.rod([c * r * 0.55, 0.35, s * r * 0.55], [0, 1.2, 0], 0.012, 0.012, 4, false); }
    }), x, y, z);
    hangRod(g, x, y + 1.2, z, top + 0.2, 0.6);
  });
  const n = Math.round((r * TAU) / 0.4);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = rnd.pick(set); P(R, k, x + Math.cos(a) * r, y - 0.03, z + Math.sin(a) * r, PI / 2 - a + (k === 'hpan' || k === 'hsauce' ? PI : 0), { s: rnd.range(0.9, 1.2), tint: COPPERSET.includes(k) ? cop(rnd) : undefined }); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; P(R, rnd.pick(['herbs', 'herbs2', 'garlic']), x + Math.cos(a) * r * 0.55, y + 0.33, z + Math.sin(a) * r * 0.55, a); }
}
/** Timber pole between two points hung with provisions. */
export function provPole(R, a, b, o = {}) {
  const rnd = R.sub('pole' + a[0].toFixed(1) + a[2].toFixed(1)), L = v3.dist(a, b), set = o.set || PROV;
  R.geo((g) => {
    g.m(o.mat || MAT.oakd); g.rod(a, b, 0.05, 0.05, 8);
    if (o.hang) for (const t of [0.1, 0.9]) { const p = v3.lerp(a, b, t); hangRod(g, p[0], p[1], p[2], ceilHere(R, p[0], p[2]) + 0.2, 0.5); }
  });
  const n = Math.floor(L / (o.step || 0.5));
  for (let i = 0; i < n; i++) { if (rnd() < (o.gap ?? 0.15)) continue; const p = v3.lerp(a, b, (i + 0.5) / n); P(R, rnd.pick(set), p[0], p[1] - 0.04, p[2], rnd() * 6, { s: rnd.range(1, 1.35) * (o.s || 1) }); }
}

// ------------------------------------------------------------------ shelving & dressers
const ROWS = { larder: ['jarrow', 'jarrow', 'crockrow', 'cheeserow', 'bottlerow', 'loafrow'], crockery: ['platerow', 'platerow', 'jugrow', 'platerow'], bread: ['loafrow', 'loafrow'], cheese: ['cheeserow'], wine: ['bottlerow'], pots: ['potrow', 'potrow2'] };
/** Open shelving stocked with goods. Wall frame, x0..x1. */
export function shelves(R, x0, x1, o = {}) {
  const h = o.h || 2.8, d = o.d || 0.5, W = x1 - x0, nb = Math.max(1, Math.round(W / 1.4)), bw = W / nb, pitch = o.pitch || 0.48, base = o.base ?? 0.5;
  const ns = Math.max(1, Math.floor((h - base) / pitch)), rows = Array.isArray(o.kind) ? o.kind : ROWS[o.kind || 'larder'], rnd = R.sub(key(R, 'sh' + x0.toFixed(1)));
  R.solid((x0 + x1) / 2, d / 2, W, d, h, 0);
  R.geo((g) => {
    g.m(o.mat || MAT.oak);
    if (o.back !== false) { g.m(MAT.plankd).c(0.7).ao(0.7).vrect(x0, 0, x1, h, 0.02); g.ao(1).c(1).m(o.mat || MAT.oak); }
    for (let i = 0; i <= nb; i++) { const x = clamp(x0 + i * bw, x0 + 0.04, x1 - 0.04); for (const z of [0.05, d - 0.04]) g.bmm(x - 0.04, 0, z - 0.04, x + 0.04, h, z + 0.04, 0.01, { skip: 'y' }); }
    for (let j = 0; j <= ns; j++) { const y = base + j * pitch; if (y > h + 0.01) break; g.jit(0.15); g.bx(x0, y - 0.04, 0.02, x1, y, d, 'z'); g.bx(x0, y - 0.07, d - 0.02, x1, y, d + 0.01, 'z'); }
    g.c(1); g.bx(x0, 0.08, 0.02, x1, 0.12, d, 'z');
    g.bmm(x0 - 0.04, h, 0, x1 + 0.04, h + 0.08, d + 0.04, 0.015);
  });
  for (let i = 0; i < nb; i++) {
    const cx = x0 + (i + 0.5) * bw;
    const low = rnd.pick(o.low || ['crate_apple', 'crate_spud', 'keg', 'sack', 'crate_onion']);
    const nm = low === 'crate_onion' ? 'onionsack' : low, sc = Math.min(0.85, (base - 0.16) / 0.6);
    if (nm.startsWith('crate')) { P(R, nm, cx - 0.3, 0.12, d / 2, 0, { s: Math.min(0.9, sc * 1.2) }); if (rnd() < 0.5) P(R, 'crate_carrot', cx + 0.32, 0.12, d / 2, 0, { s: Math.min(0.9, sc * 1.2) }); }
    else for (const s of [-1, 1]) P(R, nm, cx + s * 0.3, 0.12, d / 2, rnd() * 3, { s: Math.min(0.8, (base - 0.17) / 0.7) });
    for (let j = 0; j < ns; j++) {
      const y = base + j * pitch; if (y + 0.3 > h) break;
      if (rnd() < (o.gap ?? 0.06)) continue;
      if (o.texAbove && y > o.texAbove) { const row = rnd.int(0, 3), off = rnd() * 4; R.geo((g) => { g.m('jars').c(0.8, 0.7, 0.6).shelfRow(cx - bw / 2 + 0.06, cx + bw / 2 - 0.06, y, Math.min(0.4, pitch - 0.08), d * 0.5, row, off); g.c(1); }); continue; }
      const k = rnd.pick(rows), s = Math.min(1.1, (bw - 0.12) / (k.startsWith('potrow') ? 1.6 : 1.22), (pitch - 0.08) / 0.36);
      P(R, k, cx, y, d * 0.52, 0, { s: Math.max(0.7, s) });
    }
  }
}
/** Welsh dresser with cupboards below and plates above. */
export function dresser(R, w, o = {}) {
  const h = o.h || 2.9, d = 0.6, ud = 0.32, b = 0.92, nb = Math.max(1, Math.round(w / 1.35)), bw = w / nb, rnd = R.sub(key(R, 'dresser')), mat = o.mat || MAT.oak;
  const ns = Math.max(2, Math.floor((h - b - 0.1) / 0.46)), sh = (h - b - 0.1) / ns;
  R.solid(0, d / 2, w, d, h, 0);
  R.geo((g) => {
    g.m(mat);
    g.c(0.7).bmm(-w / 2 + 0.03, 0, 0, w / 2 - 0.03, 0.1, d - 0.08, 0.01, { skip: 'y' }); g.c(1);
    g.bmm(-w / 2, 0.1, 0, w / 2, b - 0.05, d - 0.04, 0.012, { skip: 'y' });
    g.m(MAT.top).bmm(-w / 2 - 0.04, b - 0.05, 0, w / 2 + 0.04, b, d + 0.02, 0.015);
    const nd = nb * 2, dw = w / nd;
    for (let i = 0; i < nd; i++) {
      const cx = -w / 2 + (i + 0.5) * dw;
      g.m(mat).jit(0.15); g.bb(cx, 0.76, d - 0.03, dw - 0.05, 0.15, 0.03, 0.008); g.bb(cx, 0.4, d - 0.03, dw - 0.05, 0.52, 0.03, 0.01); g.bb(cx, 0.4, d - 0.012, dw - 0.22, 0.36, 0.02, 0.01);
      g.c(1).m(MAT.brass); blob(g, cx, 0.76, d, 0.02, [1, 1, 1], { seg: 5 }); blob(g, cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.08), 0.45, d, 0.02, [1, 1, 1], { seg: 5 });
    }
    g.m(MAT.planks).c(0.75).ao(0.8).vrect(-w / 2, b, w / 2, h, 0.03); g.ao(1).c(1).m(mat);
    for (let i = 0; i <= nb; i++) { const x = clamp(-w / 2 + i * bw, -w / 2 + 0.04, w / 2 - 0.04); g.bmm(x - 0.04, b, 0, x + 0.04, h, ud, 0.01); }
    for (let j = 1; j < ns; j++) { const y = b + j * sh; g.bx(-w / 2, y - 0.035, 0.03, w / 2, y, ud - 0.02, 'z'); g.bx(-w / 2, y + 0.08, ud - 0.12, w / 2, y + 0.1, ud - 0.105); }
    g.bmm(-w / 2, h - 0.1, 0, w / 2, h, ud, 0.01);
    g.mould(-w / 2 - 0.06, w / 2 + 0.06, h, 'cornice', 0.12, 0.18, ud - 0.02); g.bx(-w / 2 - 0.06, h, 0, w / 2 + 0.06, h + 0.18, ud, 'yZ');
    for (let i = 0; i < nb; i++) { const cx = -w / 2 + (i + 0.5) * bw, aw = bw - 0.08; g.wallHole(cx - aw / 2, cx + aw / 2, h - 0.3, h - 0.1, shift(segArch(aw, 0.2, 0.16, 8), cx, h - 0.3), ud - 0.01, { depth: 0.03 }); }
  });
  const rows = Array.isArray(o.kind) ? o.kind : ROWS[o.kind || 'crockery'];
  for (let i = 0; i < nb; i++) {
    const cx = -w / 2 + (i + 0.5) * bw, s = Math.min(1.05, (bw - 0.12) / 1.22);
    for (let j = 1; j < ns; j++) P(R, j === 1 && !o.kind ? 'jugrow' : o.kind ? rnd.pick(rows) : (j + i) % 4 === 0 ? 'jugrow' : 'platerow', cx, b + j * sh, ud * 0.5, 0, { s });
    if (o.counter !== false) P(R, rnd.pick(o.counter || ['plates2', 'bowls', 'tureen', 'jugs', 'cheese', 'pie', 'kettle']), cx + rnd.range(-0.2, 0.2), b, 0.36, rnd.range(-0.3, 0.3));
  }
  return b;
}

// ------------------------------------------------------------------ scullery
export function scullery(R, w = 5, o = {}) {
  const d = 0.95, h = 0.9, n = 2, sw = (w - 0.4) / n;
  R.solid(0, d / 2, w, d, 1.0, 0, { walk: false });
  R.geo((g) => {
    g.m(MAT.tile).c(0.8).vrect(-w / 2, h, w / 2, 2.6, 0.02); g.c(1);
    g.m(MAT.oak).bmm(-w / 2 - 0.05, 2.6, 0, w / 2 + 0.05, 2.68, 0.36, 0.015);
    for (let i = 0; i <= 3; i++) { const x = lerp(-w / 2 + 0.2, w / 2 - 0.2, i / 3); g.in(x, 2.6, 0, -PI / 2, () => g.prism([[0, -0.3], [0.05, -0.3], [0.12, -0.12], [0.3, -0.04], [0.3, 0], [0, 0]], -0.03, 0.03)); }
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + 0.2 + (i + 0.5) * sw, a = cx - sw / 2 + 0.05, b = cx + sw / 2 - 0.05, t = 0.1;
      g.m(MAT.brick); for (const x of [a + 0.2, b - 0.2]) g.bmm(x - 0.15, 0, 0.1, x + 0.15, 0.5, d - 0.1, 0.02, { skip: 'y' });
      g.m(MAT.trim).c(0.9);
      g.bmm(a, 0.5, 0.02, b, 0.6, d, 0.02); g.bmm(a, 0.6, d - t, b, h, d, 0.025); g.bmm(a, 0.6, 0.02, b, h + 0.1, 0.02 + t, 0.02);
      g.bmm(a, 0.6, 0.1, a + t, h, d - 0.08, 0.02); g.bmm(b - t, 0.6, 0.1, b, h, d - 0.08, 0.02); g.c(1);
      g.m(MAT.water).hrect(a + t, 0.12, b - t, d - t, h - 0.1);
      if (i === 0) { g.m(MAT.suds); for (let k = 0; k < 14; k++) blob(g, lerp(a + 0.2, b - 0.2, g.R()), h - 0.1, lerp(0.2, d - 0.2, g.R()), g.R.range(0.06, 0.13), [1, 1, 1], { sy: 0.4, seg: 6, open: true }); g.c(1); }
      // pump / tap
      if (i === 1) continue;
      g.m(MAT.copper2); g.rod([cx, h, 0.07], [cx, 2.0, 0.07], 0.03, 0.03, 8); limb(g, [[cx, 1.35, 0.07], [cx, 1.4, 0.25], [cx, 1.36, 0.42], [cx, 1.25, 0.46]], 0.028, 0.022, 6, 3);
      g.m(MAT.brass); g.bx(cx - 0.08, 1.5, 0.06, cx + 0.08, 1.53, 0.09); g.bx(cx - 0.012, 1.4, 0.06, cx + 0.012, 1.52, 0.09);
    }
    g.m(MAT.copper2).rod([-w / 2, 2.0, 0.07], [w / 2, 2.0, 0.07], 0.03, 0.03, 8);
    // plate rack on the wall
    g.m(MAT.beech).c(0.8);
    const rx0 = w / 2 - sw + 0.1, rx1 = w / 2 - 0.3;
    for (const y of [1.55, 2.1]) { g.bx(rx0, y, 0.05, rx1, y + 0.03, 0.08); g.bx(rx0, y, 0.25, rx1, y + 0.03, 0.28); for (let x = rx0; x <= rx1; x += 0.1) g.bx(x - 0.006, y, 0.06, x + 0.006, y + 0.2, 0.075, 'yY'); }
    g.c(1);
    for (const y of [1.55, 2.1]) for (let x = rx0 + 0.05; x < rx1 - 0.05; x += 0.1) { if (g.R() < 0.15) continue; g.in(x, y + 0.15, 0.17, [0, 0, PI / 2 - 0.15], () => { g.m(MAT.china); g.disc(0, 0, 0, 0.13, 10); g.disc(0, -0.005, 0, 0.13, 10, -1); }); }
  });
  for (let i = 0; i < Math.floor(w / 1.7); i++) P(R, i % 2 ? 'potrow' : 'jugrow', lerp(-w / 2, w / 2, (i + 0.5) / Math.floor(w / 1.7)), 2.68, 0.18, 0);
  // self-washing dishes circling over the sink
  const cx = -w / 2 + 0.2 + sw / 2;
  R.mover(cx, h + 0.35, d / 2, 0, (g) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.in(Math.cos(a) * 0.4, Math.sin(i * 2) * 0.12, Math.sin(a) * 0.25, [1.2, -a, 0.3], () => { g.m(i % 2 ? MAT.gold : MAT.china); rev(g, [[0, 0], [0.09, 0], [0.14, 0.02], [0.09, 0.01], [0, 0.01]], { seg: 14, keep: true }); }); } }, (t) => ({ ry: t * 0.8, y: Math.sin(t * 1.3) * 0.06 }), { key: 'dom_wash' });
  R.mover(cx + 0.1, h - 0.05, d / 2 + 0.1, 0, (g) => { g.m(MAT.beech).bb(0, 0.04, 0, 0.2, 0.04, 0.08, 0.01); g.m('straw').bx(-0.09, 0, -0.035, 0.09, 0.02, 0.035); }, (t) => ({ x: Math.sin(t * 6) * 0.15, ry: 0.4 + Math.sin(t * 1.1) * 0.5 }), { key: 'dom_brush' });
  steam(R, cx, h - 0.1, d / 2, 0.5, 1.4, 0.8);
  P(R, 'plates2', sw / 2 + 0.3, h - 0.12, 0.5, 0); P(R, 'bucket', -w / 2 + 0.2 + sw / 2, 0, 0.55, 1); P(R, 'bucket', sw / 2, 0, 0.5, 2, { s: 1.1 });
  R.seat(cx, d + 0.6, PI, 'stand'); R.seat(sw / 2, d + 0.6, PI, 'stand');
  return o.light ? R.light(0, 2.6, 2.6, { i: o.light, r: 7, color: WARM, flicker: 0.03, vol: 0.1, size: 1.0 }) : null;
}

// ------------------------------------------------------------------ tables
/** Heavy refectory work table along local X, centred. */
export function tableG(g, L, D, h, o = {}) {
  const n = Math.max(3, Math.round(D / 0.3)), pw = D / n, th = 0.08;
  g.m(o.top || MAT.top);
  for (let i = 0; i < n; i++) { g.jit(0.16); g.uvOff = [i * 0.37, i * 1.3]; const z = -D / 2 + (i + 0.5) * pw; g.bb(0, h - th / 2, z, L, th, pw - 0.004, 0.012); }
  g.uvOff = [0, 0]; g.c(1);
  g.m(o.mat || MAT.oak);
  for (const s of [-1, 1]) { g.bx(-L / 2 + 0.1, h - th - 0.12, s * (D / 2 - 0.12) - 0.025, L / 2 - 0.1, h - th, s * (D / 2 - 0.12) + 0.025, 'Y'); g.bx(s * (L / 2 - 0.12) - 0.025, h - th - 0.12, -D / 2 + 0.1, s * (L / 2 - 0.12) + 0.025, h - th, D / 2 - 0.1, 'Y'); }
  const k = Math.max(2, Math.round(L / 2.4) + 1), leg = tmpl('tleg' + h, (q) => {
    q.m(o.mat || MAT.oak); const lh = h - th;
    q.blk(0, 0, 0, 0.14, 0.2, 0.14, 0.012, { skip: 'y' }); q.blk(0, lh - 0.16, 0, 0.14, 0.16, 0.14, 0.01);
    turned(q, 0, 0.2, 0, lh - 0.36, 0.065, 'bal', 6);
  });
  for (let i = 0; i < k; i++) {
    const x = lerp(-L / 2 + 0.17, L / 2 - 0.17, i / (k - 1));
    for (const s of [-1, 1]) put(g, leg, x, 0, s * (D / 2 - 0.17));
    g.m(o.mat || MAT.oak).bx(x - 0.03, 0.1, -D / 2 + 0.2, x + 0.03, 0.17, D / 2 - 0.2, 'zZ');
  }
  if (o.shelf) { g.m(MAT.planks).c(0.9).bx(-L / 2 + 0.2, 0.17, -D / 2 + 0.25, L / 2 - 0.2, 0.21, D / 2 - 0.25); g.c(1); }
  else g.bx(-L / 2 + 0.17, 0.1, -0.04, L / 2 - 0.17, 0.17, 0.04, 'xX');
  if (o.drawers) for (let i = 0; i < k - 1; i++) { const x = lerp(-L / 2 + 0.17, L / 2 - 0.17, (i + 0.5) / (k - 1)); for (const s of [-1, 1]) { g.m(MAT.oak).c(0.85).bx(x - 0.4, h - th - 0.11, s * (D / 2 - 0.09) - 0.01, x + 0.4, h - th - 0.01, s * (D / 2 - 0.09) + 0.01); g.c(1).m(MAT.brass).bx(x - 0.06, h - th - 0.07, s * (D / 2 - 0.075) - 0.01, x + 0.06, h - th - 0.05, s * (D / 2 - 0.075) + 0.01); } }
}
/** Butcher's block. */
export function blockG(g, w = 1.4, d = 0.9, h = 0.88) {
  g.m(MAT.top); g.bb(0, h - 0.17, 0, w, 0.34, d, 0.02); g.c(1);
  g.m(MAT.iron); g.bx(-w / 2 - 0.005, h - 0.2, -d / 2 - 0.005, w / 2 + 0.005, h - 0.16, d / 2 + 0.005, 'yY');
  g.m(MAT.oak); for (const i of [-1, 1]) for (const j of [-1, 1]) turned(g, i * (w / 2 - 0.12), 0, j * (d / 2 - 0.12), h - 0.34, 0.07, 'bal', 8);
  g.bx(-w / 2 + 0.1, 0.15, -d / 2 + 0.1, w / 2 - 0.1, 0.19, d / 2 - 0.1);
}

// ------------------------------------------------------------------ cask racks
/** Two- or three-tier stillage of lying casks, heads toward +Z, back at z=0. */
export function caskRack(R, n, tiers = 2, o = {}) {
  const pitch = 1.0, w = n * pitch + 0.1, d = 1.15, rnd = R.sub(key(R, 'casks' + (o.k || ''))), th = 1.0;
  R.solid(0, d / 2, w, d, tiers * th + 0.2, 0);
  R.geo((g) => put(g, tmpl(`still${n}_${tiers}`, (q) => {
    q.m(MAT.oakd);
    for (let t = 0; t < tiers; t++) {
      const y = 0.22 + t * th;
      for (const z of [0.3, d - 0.3]) q.bmm(-w / 2, y - 0.14, z - 0.07, w / 2, y, z + 0.07, 0.015);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const z of [0.3, d - 0.3]) { const x = -w / 2 + 0.05 + (i + 0.5) * pitch + s * 0.3; q.prism([[x - 0.08, y], [x + 0.08, y], [x + s * 0.08, y + 0.12]], z - 0.06, z + 0.06); }
    }
    const posts = Math.max(1, Math.ceil(n / 2));
    for (let i = 0; i <= posts; i++) { const x = clamp(-w / 2 + 0.05 + Math.round((i * n) / posts) * pitch, -w / 2 + 0.06, w / 2 - 0.06); for (const z of [0.3, d - 0.3]) q.bmm(x - 0.06, 0, z - 0.08, x + 0.06, 0.1 + (tiers - 1) * th + (tiers > 1 ? 0 : 0.05), z + 0.08, 0.012, { skip: 'y' }); if (tiers > 1) rod4(q, [x, 0.3, 0.3], [x, 0.2 + th, d - 0.3], 0.06); }
  }), 0, 0, 0));
  for (let t = 0; t < tiers; t++) for (let i = 0; i < n; i++) {
    if (t === tiers - 1 && t > 0 && rnd() < (o.gap ?? 0.12)) continue;
    const k = t === 0 && rnd() < (o.taps ?? 0.4) ? 'casktap' : 'cask', v = rnd.range(0.55, 1);
    P(R, k, -w / 2 + 0.05 + (i + 0.5) * pitch, 0.22 + t * th + 0.36, d / 2 + rnd.range(-0.03, 0.05), 0, { rot: [0, 0, k === 'casktap' ? 0 : rnd.range(-0.3, 0.3)], tint: [v, v * 0.95, v * 0.9] });
  }
}

// ------------------------------------------------------------------ extra kit
export function registerFixtures(K) {
  const D = (n, size, f, o = {}) => K.def('dom_' + n, (g, R) => { f(g, R); g.c(1); }, { size, cap: 128, cast: false, ...o });
  D('trivet', [0.36, 0.12, 0.36], (g) => { g.m(MAT.iron); rev(g, [[0.15, 0.1], [0.17, 0.1], [0.17, 0.12], [0.15, 0.12], [0.15, 0.1]], { seg: 10, keep: true }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18], [Math.cos(a) * 0.16, 0.11, Math.sin(a) * 0.16], 0.01, 0.01, 4, false); } g.m(MAT.coals); rev(g, [[0.1, 0], [0.06, 0.03], [0, 0.04]], { seg: 8 }); }, { dist: 30 });
  D('mixbowl2', [0.4, 0.16, 0.4], (g) => { g.m(MAT.copper); rev(g, [[0.08, 0], [0.15, 0.06], [0.19, 0.15], [0.18, 0.15], [0.16, 0.11]], { seg: 14, keep: true, crease: 70 }); g.m(MAT.soft).c(C.cream); g.disc(0, 0.115, 0, 0.165, 14); }, { dist: 30 });
  D('ironlamp', [0.26, 0.5, 0.26], (g) => lanternG(g, MAT.iron, [0.8, 0.4, 0.15]), { dist: 60 });
}
