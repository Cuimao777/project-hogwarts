// The Defence master's office: every tenant has left something behind. Tanks, detectors, a Foe-Glass and a seven-locked trunk.
import * as C from './common.js';
import * as A from './arch.js';
import * as K from './dark.js';
import { dragonSkull, dragonJaw, JAW_HINGE } from './dragon.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, rng, opening, shift, archPts, stampAt, fz, fy, ell, limb, spindle, spike, ringV, discV, cylV, hoop, glowDisc, gradPanel, stroke, circ, starPts, glyph, scribble, turned, finial, pinnacle, bracket, sidePrism, frameRect, wrap, gear, chain, hang, tripod, panelling, gothicPanel, field, flatBook, bookStack, mul, deep, jit, cue, follow, spriteOn, spriteI, IRON, BRASS, GILT, BONE, DOAK, DOAK2, AMBER, CANDLE, MOON, DSPINES, BRINES } = C;

const X0 = -7.89, X1 = 7.71, Z0 = -4.8, Z1 = 5.2, H = 5.4;
const BEAMS = [-6.4, -3.6, -0.8, 2.0, 4.8];
const PART = 2.0; // screen dividing study from menagerie
const CZ = 0.2;

export const dadaOfficeDef = C.pooled({
  style: { wall: 'classes_dwall', trim: 'classes_dtrim', surround: DOAK, reveal: 'classes_dtrim', floor: 'classes_dboards', ceiling: 'custom', wallTop: H, ceilAt: () => H - 0.2, dado: null, tint: [1, 1, 1], cornice: false, plinth: false, glassTint: [0.8, 0.86, 0.95] },
  look: { min: 0.7, bounce: [0.012, 0.009, 0.007], day: 0.12, base: [0.003, 0.004, 0.005], fill: [0.001, 0.002, 0.002], haze: 0.005, topFall: 0.4, grime: 0.8 },
  reroute: true, fixtures: false, build,
}, 0.68, 1.35, 0.1);

// ------------------------------------------------------------------ odd instruments
function gauge(g, x, y, z, r, a = 0.5) {
  g.m(BRASS); cylV(g, x, y, z, r, 0.05, 18); ringV(g, x, y, z + 0.05, r, r * 0.1, 18, 4);
  g.m('classes_parch').c(0.85); discV(g, x, y, z + 0.052, r * 0.85, 18); g.c(1);
  g.m('classes_ink'); for (let i = 0; i <= 8; i++) { const t = PI * 1.25 - (i / 8) * PI * 1.5; stroke(g, [[x + Math.cos(t) * r * 0.62, y + Math.sin(t) * r * 0.62], [x + Math.cos(t) * r * 0.78, y + Math.sin(t) * r * 0.78]], r * 0.05, z + 0.055); }
  g.m('paint').c(0.5, 0.05, 0.03); const t = PI * 1.25 - a * PI * 1.5; stroke(g, [[x, y], [x + Math.cos(t) * r * 0.7, y + Math.sin(t) * r * 0.7]], r * 0.07, z + 0.058); g.c(1);
}

/** Wall-filling detection apparatus: dials, pipes, whirring vanes and a puffing stack. */
function apparatus(R) {
  const w = 3.4, hw = w / 2, st = R.state('app', { on: false, k: 0.3 }); let tt = 0;
  R.solid(0, 0.45, w, 0.9, 3);
  R.geo((g, r) => {
    g.m(DOAK); g.bx(-hw, 0, 0, hw, 0.95, 0.8, 'yz'); panelling(g, -hw, hw, 0.12, 0.9, 0.8, { nx: 5, ny: 1 });
    g.m(DOAK2); g.bmm(-hw - 0.05, 0.95, 0, hw + 0.05, 1.02, 0.88, 0.015);
    g.m(DOAK); g.bx(-hw, 1.0, 0, hw, 3.6, 0.12, 'z'); gothicPanel(g, -hw, hw, 1.05, 3.55, 0.12, { n: 5, d: 0.03 });
    wrap(g, -hw, hw, 0, 0.2, 3.6, 'cornice', 0.12, 0.2); g.bx(-hw, 3.6, 0, hw, 3.8, 0.2, 'z');
    for (const s of [-1, 1]) { g.m(DOAK2); turned(g, s * (hw - 0.06), 1.02, 0.2, 2.6, 0.06, 'col'); pinnacle(g, s * (hw - 0.06), 3.8, 0.12, 0.7, 0.14); }
    // dials
    [[-1.15, 2.9, 0.26], [-0.55, 3.1, 0.16], [0.6, 3.05, 0.2], [1.2, 2.8, 0.24], [-1.2, 2.2, 0.14], [1.25, 2.15, 0.15], [0, 3.25, 0.13]].forEach(([x, y, rr], i) => gauge(g, x, y, 0.15, rr, 0.2 + ((i * 0.37) % 0.7)));
    // pipework
    g.m('classes_copper');
    const pipe = (p, rr = 0.03) => { limb(g, p, rr, rr, 6, 3); };
    pipe([[-1.5, 1.02, 0.3], [-1.5, 2.5, 0.3], [-1.5, 3.4, 0.3], [-1.2, 3.45, 0.3], [1.3, 3.45, 0.3], [1.55, 3.3, 0.3], [1.55, 1.02, 0.3]]);
    pipe([[-0.9, 1.02, 0.4], [-0.9, 1.6, 0.4], [-0.7, 1.9, 0.3], [-0.7, 2.6, 0.25], [-0.55, 2.95, 0.2]], 0.022);
    pipe([[0.9, 1.02, 0.45], [0.9, 1.7, 0.45], [0.6, 2.0, 0.3], [0.6, 2.85, 0.2]], 0.022);
    pipe([[0.2, 3.45, 0.3], [0.2, 4.2, 0.3], [0.2, H, 0.3]], 0.05);
    g.m(BRASS); for (const [x, y, z] of [[-1.5, 1.8, 0.3], [1.55, 1.6, 0.3], [-0.9, 1.4, 0.4], [0.9, 1.5, 0.45], [0.2, 4.3, 0.3]]) g.cyl(x, y, z, 0.065, 0.065, 0.06, 8, 3);
    // glass columns of fluid
    [[-1.2, 0], [-0.45, 3], [0.4, 5], [1.25, 2]].forEach(([x, c], i) => {
      const h = 0.5 + (i % 2) * 0.25, col = BRINES[c];
      g.m(BRASS); g.cyl(x, 1.02, 0.6, 0.1, 0.09, 0.08, 10); g.lathe([[0.09, 1.1 + h], [0.1, 1.13 + h], [0.03, 1.2 + h], [0.02, 1.3 + h]], { x, z: 0.6, seg: 10 });
      g.m('classes_jar').c(deep(col, 1.8)); g.cyl(x, 1.1, 0.6, 0.065, 0.065, h * 0.7, 10); g.c(1);
      g.m('classes_glass'); g.cyl(x, 1.1, 0.6, 0.075, 0.075, h, 10, 0);
    });
    // central housing
    g.m(BRASS); g.in(0, 2.45, 0.15, 0, () => { cylV(g, 0, 0, 0, 0.5, 0.06, 32); g.m('classes_slate'); discV(g, 0, 0, 0.062, 0.45, 32); g.m(GILT); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0, [0, 0, a - HP], () => glyph(g, 0, 0, 0.035, 0.066, i + 60, 0.008)); } });
    g.m(IRON); g.bb(0, 1.2, 0.55, 0.5, 0.36, 0.36, 0.02); g.m('classes_coals'); fz(g, -0.15, 1.1, 0.15, 1.28, 0.735);
    // horn
    g.m(BRASS); g.along([-1.3, 3.8, 0.15], [-1.0, 4.3, 0.75], (L) => { g.lathe(curve(6, (t) => [0.03 + 0.25 * t ** 3, t * L]), { seg: 14, smooth: true }); g.lathe(curve(6, (t) => [0.028 + 0.245 * t ** 3, t * L]), { seg: 14, smooth: true, inward: true }); });
    void r;
  });
  // moving works
  const col = [0.55, 0.85, 0.6];
  [[0, 2.45, 0.26, 0.26, 1], [-0.62, 2.2, 0.3, 0.17, -1.5], [0.95, 2.45, 0.3, 0.2, -1.3], [0.3, 1.95, 0.34, 0.12, 2]].forEach(([x, y, z, rr, sp], i) => {
    R.mover(x, y, z, 0, (g) => { g.m(i % 2 ? 'classes_copper' : BRASS); gear(g, rr, Math.round(rr * 60), 0.025, 3); if (!i) { g.m('classes_ward').c(col); ell(g, 0, 0, 0.05, 0.09, 0.09, 0.06, 12); } }, (t, dt) => { if (!i) { st.k += ((st.on ? 4 : 0.3) - st.k) * Math.min(1, dt * 2); tt += dt * st.k; } return { rz: tt * sp }; }, { key: 'cl_gear' + i });
  });
  // twitching antennae on top
  R.mover(1.0, 3.8, 0.15, 0, (g) => { g.m(GILT); g.rod([0, 0, 0], [0, 0.7, 0], 0.012, 0.006, 5); for (let i = 0; i < 4; i++) g.in(0, 0.3 + i * 0.12, 0, i * 1.2, () => { limb(g, [[-0.3 + i * 0.05, 0.1, 0], [0, 0, 0], [0.3 - i * 0.05, 0.1, 0]], 0.006, 0.006, 3, 3); for (const s of [-1, 1]) g.ball(s * (0.3 - i * 0.05), 0.1, 0, 0.02, 5); }); }, (t) => ({ ry: Math.sin(t * 0.7) * 1.5 + tt, rz: Math.sin(t * 40) * 0.02 * st.k * 0.5 }), { key: 'cl_ant' });
  const puffs = [R.sprite('steam', -1.0, 4.3, 0.8, 0.25, 0.8, { i: 0.6, a: 0.35, always: true }), R.sprite('wisp', 0, 1.3, 0.8, 0.3, 0.9, { color: col, i: 0.5, always: true })];
  for (const p of puffs) p.on = st.on ? 1 : 0;
  const L = R.light(0, 2.3, 1.3, { i: 6, r: 6, color: col, mode: 'always', flicker: 0.12 }); L.on = st.on ? 1.6 : 0.6;
  const q = cue(R, 0, 1.5, 0.8);
  R.use(0, 1.4, 0.8, '启动探测仪 Start the detection engine', (c, s, W) => { st.on = !st.on; for (const p of puffs) spriteOn(W, p, st.on); L.on = st.on ? 1.6 : 0.6; q.sound(st.on ? 'stair_move' : 'clink', 0.5); q.sound('tick', 0.8); if (st.on) q.burst('steam', [0.8, 0.8, 0.8], 0.8, 1.5); }, { id: 'app', r: 1.0, state: st });
}

/** Whirling silver instrument on spindly legs. */
function whirligig(R, x, y, z, s, v) {
  R.geo(() => stampAt(R.d, 'wbase', (g) => { g.m('classes_silver'); tripod(g, 0, 0, 0, 0.12, 0.1, 0.008); g.rod([0, 0.1, 0], [0, 0.3, 0], 0.008, 0.006, 5); g.ball(0, 0.2, 0, 0.025, 6); }, x, y, z, 0, s));
  R.mover(x, y + 0.3 * s, z, v, (g) => g.in(0, 0, 0, 0, () => {
    g.m('classes_silver');
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { limb(g, [[0, 0, 0], [0, 0.05, 0.08], [0, 0.12, 0.12]], 0.005, 0.004, 3, 2); if (v % 2) g.lathe([[0, 0], [0.03, 0.01], [0.035, 0.03]], { y: 0.12, z: 0.12, seg: 8 }); else ell(g, 0, 0.13, 0.12, 0.01, 0.04, 0.025, 6); });
    g.ball(0, 0.02, 0, 0.018, 6);
  }, s), (t) => ({ ry: t * (2 + v) + Math.sin(t * 0.5 + v) * 2 }), { key: `cl_whirl${s}${v % 2}` });
  if (v === 0) R.sprite('smoke', x, y + 0.45 * s, z, 0.06, 0.4, { i: 0.5, a: 0.3, color: [0.7, 0.8, 0.75], always: true });
}

/** Newton's-cradle-like pendulum of suspended crystals. */
function cradle(R, x, y, z, yaw) {
  R.at(x, y, z, yaw, () => {
    R.geo((g) => { g.m(DOAK); g.bb(0, 0.03, 0, 0.9, 0.06, 0.36, 0.01); g.m(BRASS); for (const s of [-1, 1]) for (const k of [-1, 1]) g.rod([s * 0.4, 0.06, k * 0.13], [s * 0.4, 0.6, k * 0.13], 0.01, 0.01, 5); for (const k of [-1, 1]) g.rod([-0.4, 0.6, k * 0.13], [0.4, 0.6, k * 0.13], 0.01, 0.01, 5); });
    for (let i = 0; i < 5; i++) R.mover(-0.2 + i * 0.1, 0.6, 0, 0, (g) => { g.m('classes_silver'); for (const k of [-1, 1]) g.rod([0, 0, k * 0.13], [0, -0.38, 0], 0.002, 0.002, 3, false); g.m(i === 2 ? 'classes_soft' : 'classes_silver').c(i === 2 ? [0.9, 0.4, 0.2] : [1, 1, 1]); g.ball(0, -0.4, 0, 0.048, 10); }, (t) => { const p = Math.sin(t * 3.2); return { rz: i === 0 ? -Math.max(0, p) * 0.6 : i === 4 ? Math.max(0, -p) * 0.6 : 0 }; }, { key: 'cl_cradle' + (i === 2 ? 1 : 0) });
  });
}

function workTable(g, w, d, h = 0.9) {
  g.m(DOAK2); for (let i = 0; i < 4; i++) { g.jit(0.15); g.bb(0, h - 0.04, -d / 2 + (i + 0.5) * d / 4, w, 0.08, d / 4 - 0.005, 0.012); } g.c(1).m(DOAK);
  for (const s of [-1, 1]) for (const k of [-1, 1]) { g.bb(s * (w / 2 - 0.12), (h - 0.08) / 2, k * (d / 2 - 0.12), 0.11, h - 0.08, 0.11, 0.015); }
  g.bx(-w / 2 + 0.1, h - 0.22, -d / 2 + 0.1, w / 2 - 0.1, h - 0.08, d / 2 - 0.1);
  g.bb(0, 0.22, 0, w - 0.2, 0.04, d - 0.25, 0.01);
  for (let i = 0; i < 3; i++) { const x = (i - 1) * (w / 3.4); g.m(DOAK2).bb(x, h - 0.15, d / 2 - 0.09, w / 3.4 - 0.1, 0.11, 0.03, 0.008); g.m(BRASS).ball(x, h - 0.15, d / 2 - 0.06, 0.018, 6); }
}

/** Leftovers of former tenants. */
function leftovers(g, r) {
  // a cluster of ornate frames, most emptied; one lace-edged group of kitten plates
  const fr = [[-0.9, 2.6, 0.6, 0.8], [-0.1, 2.9, 0.7, 0.9], [0.75, 2.55, 0.55, 0.7], [-0.2, 1.95, 0.5, 0.4]];
  fr.forEach(([x, y, w, h], i) => A.framed(g, x, y, 0.02, w, h, (q, W, Hh, z) => {
    q.m('matte'); gradPanel(q, -W / 2, -Hh / 2, W / 2, Hh / 2, z, (u, v) => mul([[0.2, 0.16, 0.3], [0.3, 0.22, 0.12], [0.12, 0.2, 0.25], [0.25, 0.12, 0.12]][i], 0.5 + 0.6 * v), 3);
    if (i === 1) { q.m('paint').c(0.5, 0.38, 0.12); discV(q, 0, 0.12, z + 0.004, 0.16, 14); q.c(0.55, 0.4, 0.3); discV(q, 0, 0.06, z + 0.006, 0.11, 14); q.c(0.25, 0.15, 0.35); q.fill([[-0.3, -Hh / 2], [0.3, -Hh / 2], [0.22, -0.15], [0, -0.08], [-0.22, -0.15]], z + 0.005); q.c(1); }
  }, { tilt: i === 2 ? 0.12 : i === 0 ? -0.05 : 0, fw: 0.09 }));
}
function plates(g, cx, cy) {
  const P = [[0, 0, 0.2], [-0.45, 0.15, 0.16], [0.45, 0.12, 0.16], [-0.25, -0.4, 0.14], [0.28, -0.38, 0.15], [0.05, 0.45, 0.14]];
  P.forEach(([x, y, r], i) => g.in(cx + x, cy + y, 0.02, [HP, 0, 0], () => {
    g.m('porcelain').c(0.75, 0.66, 0.66); g.lathe([[0, 0], [r * 0.6, 0], [r, 0.03], [r * 0.97, 0.035], [r * 0.6, 0.012], [0, 0.012]], { seg: 18 });
    g.m('paint').c([[0.6, 0.3, 0.35], [0.35, 0.45, 0.6], [0.6, 0.5, 0.3]][i % 3]); g.torus(0, 0.03, 0, r * 0.88, r * 0.05, 18, 3);
    // cat silhouette
    g.c([[0.5, 0.3, 0.15], [0.3, 0.3, 0.3], [0.7, 0.5, 0.3]][i % 3]); const k = r * 0.5;
    g.disc(0, 0.016, k * 0.3, k * 0.55, 10); g.disc(0, 0.017, -k * 0.4, k * 0.38, 10);
    for (const s of [-1, 1]) g.hfill([[s * k * 0.35, -k * 0.5], [s * k * 0.3, -k * 0.95], [s * k * 0.05, -k * 0.7]], 0.017);
    g.c(1);
  }));
}


/** Great warding pendulum swinging over a sigil let into the floor. */
function pendulum(R, x, z, top) {
  const L = top - 2.55;
  R.geo((g) => {
    g.m('classes_dstrip'); g.disc(x, 0.006, z, 1.25, 40);
    g.m(BRASS).c(0.5); C.annulus(g, x, 0.01, z, 1.2, 1.26, 48); C.annulus(g, x, 0.01, z, 0.92, 0.95, 40);
    g.in(x, 0.011, z, [-HP, 0, 0], () => {
      K.beastSketch(g, 2, 0, 0, 0.95, 0, 0.02);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.in(Math.cos(a) * 1.07, Math.sin(a) * 1.07, 0, [0, 0, a - HP], () => glyph(g, 0, 0, 0.08, 0, i + 90, 0.014)); }
    });
    g.c(1);
    g.m(IRON); g.lathe([[0.02, -0.2], [0.06, -0.12], [0.2, -0.05], [0.22, 0.3]], { x, y: top, z, seg: 10 });
  });
  const st = { k: 0 }, q = cue(R, x, 2.6, z), go = () => { st.k = 1; q.sound('whoosh', 0.5); q.sound('magic_chime', 0.3); };
  R.mover(x, top - 0.15, z, 0.6, (g) => {
    g.m('classes_silver'); g.rod([0, 0, 0], [0, -L + 0.3, 0], 0.008, 0.008, 4, false);
    g.m(BRASS); g.lathe([[0, -0.42], [0.02, -0.3], [0.1, -0.2], [0.2, -0.06], [0.22, 0], [0.2, 0.06], [0.1, 0.18], [0.03, 0.26], [0.04, 0.3], [0, 0.34]], { y: -L, seg: 18, crease: 50 });
    g.m('classes_ward').c(0.9, 0.5, 0.25); g.cyl(0, -L - 0.03, 0, 0.225, 0.225, 0.06, 18, 0);
    g.c(1).m(GILT); g.in(0, -L, 0, [HP, 0, 0], () => g.torus(0, 0, 0, 0.32, 0.012, 28, 4)); g.in(0, -L, 0, [HP, HP, 0], () => g.torus(0, 0, 0, 0.32, 0.012, 28, 4));
  }, (t, dt) => { st.k = Math.max(0, st.k - dt * 0.12); return { rz: Math.sin(t * 1.6) * (0.2 + st.k * 0.15), ry: t * 0.05 }; }, { key: 'cl_bigpend', pad: 2, use: go, useY: -L - 0.8, r: 0.9, prompt: '推动守望摆锤 Push the warding pendulum' });
  R.sprite('halo', x, 2.5, z, 1.0, 1, { color: [1, 0.55, 0.25], i: 0.06, always: true });
}

/** Rack of twitching secrecy sensors on a wall board. */
function sensorBoard(R, w) {
  R.geo((g) => {
    g.m(DOAK); g.bmm(-w / 2, 1.5, 0, w / 2, 3.3, 0.06, 0.015);
    g.m('classes_drape2'); fz(g, -w / 2 + 0.1, 1.6, w / 2 - 0.1, 3.2, 0.065);
    g.m(DOAK2); frameRect(g, -w / 2 + 0.1, 1.6, w / 2 - 0.1, 3.2, 0.06, 0.08, 0.05);
    g.bmm(-w / 2, 1.5, 0, w / 2, 1.56, 0.3, 0.01); for (const s of [-1, 1]) bracket(g, s * (w / 2 - 0.2), 1.5, 0.05, 0.25, 0.3, 0.06);
    gauge(g, 0, 2.75, 0.07, 0.3, 0.8);
  });
  const n = 4;
  for (let i = 0; i < n; i++) {
    const x = (i < 2 ? -1 : 1) * (w * 0.22 + (i % 2) * 0.28);
    R.prop(i % 2 ? 'cl_probity' : 'cl_sensor', x, 1.56, 0.18, i, { s: i % 2 ? 1.6 : 1.5 });
  }
  R.prop('cl_sneak', 0, 1.56, 0.18, 0, { s: 1.4 });
  for (const s of [-1, 1]) R.mover(s * w * 0.3, 2.9, 0.12, 0, (g) => { g.m(GILT); g.tube(curve(30, (t) => [Math.sin(t * 12) * 0.03, -0.3 + t * 0.6, 0]), 0.007, { seg: 3 }); for (let i = 0; i < 4; i++) { const l = 0.14 - i * 0.03; limb(g, [[-l, -0.1 + i * 0.1, 0], [0, -0.16 + i * 0.1, 0], [l, -0.1 + i * 0.1, 0]], 0.005, 0.005, 3, 2); } g.ball(0, 0.32, 0, 0.02, 6); }, (t) => ({ rz: Math.sin(t * 30 + s) * 0.04 * Math.max(0, Math.sin(t * 0.9 + s * 2)) }), { key: 'cl_twitch' });
}

/** Low sideboard, back at z=0. */
function sideboard(g, w, h = 0.9, d = 0.5) {
  g.m(DOAK); g.bx(-w / 2, 0, 0, w / 2, h - 0.05, d, 'yz'); panelling(g, -w / 2, w / 2, 0.14, h - 0.1, d, { pitch: 0.6, ny: 1 });
  wrap(g, -w / 2, w / 2, 0, d, 0, 'plinth', 0.04, 0.14);
  g.m(DOAK2); g.bmm(-w / 2 - 0.05, h - 0.06, 0, w / 2 + 0.05, h, d + 0.05, 0.015);
  g.m(BRASS); const n = Math.max(1, Math.round(w / 0.6)); for (let i = 0; i < n; i++) g.ball(-w / 2 + ((i + 0.5) / n) * w, h * 0.65, d + 0.04, 0.022, 6);
}

/** Battered travelling case and a patched cloak on a stand. */
function coatStand(g) {
  g.m(DOAK); tripod(g, 0, 0, 0, 0.3, 0.28, 0.025); turned(g, 0, 0.2, 0, 1.6, 0.03, 'slim'); finial(g, 0, 1.8, 0, 0.15, 0.04);
  for (let i = 0; i < 4; i++) g.in(0, 1.65, 0, i * HP, () => limb(g, [[0, 0, 0], [0, -0.05, 0.12], [0, 0.05, 0.18]], 0.012, 0.01, 4, 2));
  g.m('cloth').c(0.12, 0.09, 0.07);
  g.lathe([[0.34, 0.35], [0.3, 0.7], [0.24, 1.2], [0.2, 1.5], [0.08, 1.65]], { x: 0.08, seg: 18, arc: PI * 1.3, phase: -PI * 0.65, smooth: true, rmod: (u, v) => 1 + 0.1 * Math.sin(u * 40) * (1 - v * 0.7) });
  g.lathe([[0.33, 0.35], [0.29, 0.7], [0.23, 1.2], [0.19, 1.5], [0.07, 1.65]], { x: 0.08, seg: 18, arc: PI * 1.3, phase: -PI * 0.65, smooth: true, inward: true, rmod: (u, v) => 1 + 0.1 * Math.sin(u * 40) * (1 - v * 0.7) });
  g.c(0.2, 0.05, 0.04); g.torus(0, 1.5, 0, 0.1, 0.05, 12, 5); g.bb(-0.12, 1.2, 0.08, 0.1, 0.6, 0.03, 0.01);
  g.c(0.08, 0.07, 0.06); g.in(-0.05, 1.72, -0.12, [0.3, 0, 0.3], () => g.lathe([[0.2, 0], [0.11, 0.02], [0.1, 0.12], [0, 0.14]], { seg: 12 }));
  g.c(1);
}
function suitcase(g, w, h, d, col) {
  g.m('classes_spine').c(col); g.bb(0, h / 2, 0, w, h, d, 0.03); g.c(1);
  g.m('leather_black'); for (const s of [-1, 1]) g.bx(s * w * 0.28 - 0.025, -0.003, -d / 2 - 0.005, s * w * 0.28 + 0.025, h + 0.005, d / 2 + 0.005, 'y');
  g.m(BRASS); for (const s of [-1, 1]) g.bb(s * w * 0.28, h * 0.6, d / 2 + 0.01, 0.06, 0.06, 0.015, 0.005);
  g.m('leather_brown'); limb(g, [[-0.1, h * 0.5, d / 2], [-0.07, h * 0.5, d / 2 + 0.05], [0.07, h * 0.5, d / 2 + 0.05], [0.1, h * 0.5, d / 2]], 0.012, 0.012, 4, 2);
  g.m('parchment').c(0.8); fz(g, -0.12, h * 0.15, 0.05, h * 0.38, d / 2 + 0.003); g.c(1);
}

function build(R) {
  const r = R.sub('office');
  const TOP = H - 0.4;
  // ================================================================ shell
  R.geo((g) => {
    A.timberCeil(g, X0, Z0, X1, Z1, H, BEAMS, { mat: DOAK, boards: 'classes_dceil', corbel: 'classes_dtrim', brace: 0.8, noBrace: (x, s) => x === PART || (s < 0 && Math.abs(x) < 1.5) || (s > 0 && Math.abs(x + 5.18) < 1.8) || (s > 0 && x === -0.8) });
    A.wainscotAll(R, g, 1.4, { mat: DOAK, gothic: true, pitch: 0.45, pad: 0.55 });
    for (const d of R.doors) A.doorDress(R, g, d, { mat: DOAK2 });
    for (const w of R.windows) g.in(w.x, 0, w.z, w.yaw, () => C.drapes(g, w.w / 2 + 0.15, 4.85, { w: 0.55, mat: 'classes_drape', z: 0.25, tie: 0.33, drop: 0.45 }));
    // timber screen between study and menagerie
    g.in(PART, 0, CZ, HP, () => {
      const hw = 5.0;
      g.m(DOAK); g.bmm(-hw, 4.3, -0.16, hw, H - 0.3, 0.16, 0.03);
      for (const x of [-4.1, -1.85, 1.85, 4.1]) { g.m(DOAK); g.bmm(x - 0.13, 0, -0.13, x + 0.13, 4.35, 0.13, 0.02); g.m(DOAK2); g.bmm(x - 0.18, 0, -0.18, x + 0.18, 0.45, 0.18, 0.02); g.bmm(x - 0.17, 2.8, -0.17, x + 0.17, 2.95, 0.17, 0.02); }
      for (const f of [0, PI]) g.in(0, 0, 0, f, () => {
        for (const [x, w, h] of [[0, 3.5, 4.05], [-2.975, 2.05, 3.85], [2.975, 2.05, 3.85]]) {
          const pts = shift(opening('tudor', w, h, 8, Math.min(1.1, w * 0.5)), x, 0);
          g.m(DOAK); g.wallHole(x - w / 2 - 0.05, x + w / 2 + 0.05, 0, 4.32, pts, 0.06, { depth: f ? 0 : 0.12 });
          g.m(DOAK2); g.archMould(pts.filter((p) => p[1] > 2.0), 'archivoltS', 0.12, 0.07, 0.06);
          for (const s of [-1, 1]) C.rosette(g, x + s * (w / 2 - 0.3), 4.08, 0.06, 0.1, DOAK2);
        }
        g.m(DOAK); for (const s of [-1, 1]) gothicPanel(g, s > 0 ? 4.2 : -hw, s > 0 ? hw : -4.2, 0, 4.3, 0.05, { n: 2 });
        g.m(DOAK2); g.mould(-hw, hw, 4.28, 'ovolo', 0.08, 0.12, 0.16);
        gothicPanel(g, -hw, hw, 4.42, 4.95, 0.16, { pitch: 0.5, d: 0.02 });
      });
      for (const s of [-1, 1]) {
        g.m(DOAK2); g.bb(s * 2.975, 0.98, 0, 2.1, 0.08, 0.18, 0.015); g.bb(s * 2.975, 0.08, 0, 2.1, 0.16, 0.16, 0.015);
        g.m(IRON); for (let i = 1; i < 11; i++) { const x = s * 2.975 - 1.0 + i * (2 / 11); g.bx(x - 0.012, 0.16, -0.012, x + 0.012, 0.95, 0.012, 'yY'); if (i < 10) ringV(g, x + 1 / 11, 0.8, 0, 0.08, 0.008, 8, 3); }
        // tracery in the side arch heads
        g.m(DOAK2); g.bb(s * 2.975, 2.95, 0, 2.05, 0.08, 0.12, 0.01); ringV(g, s * 2.975, 3.38, 0, 0.36, 0.035, 20, 4);
        for (const k of [-1, 1]) ringV(g, s * 2.975 + k * 0.6, 3.2, 0, 0.2, 0.03, 14, 4);
      }
    });
    // flags in the menagerie
    g.m('classes_dfloor'); fy(g, PART, Z0, X1, Z1, 0.004);
    A.carpet(g, -4.4, CZ, 4.2, 3.2, { mat: 'classes_drape', k: 1, border: [0.04, 0.05, 0.045], line: [0.26, 0.18, 0.08], n: 1 });
    A.carpet(g, -0.9, 1.9, 3.6, 2.6, { mat: 'classes_drape2', k: 1, border: [0.1, 0.03, 0.025], line: [0.24, 0.17, 0.08], n: 1 });
  });
  for (const s of [-1, 1]) R.solid(PART, CZ + s * 3.4, 0.3, 3.3, 3);

  // ================================================================ study (west)
  A.onSide(R, 'W', CZ, () => {
    const h = A.hearth(R, { w: 2.8, h: 1.75, d: 0.7, mat: 'classes_dhearth', top: H, breast: 'classes_dstone', overH: 1.7, light: 22, r: 11, carve: 'classes_dcarvew',
      overFill: (g, w, y0, hh, z) => { g.m('classes_dcarvew'); fz(g, -w / 2, y0, w / 2, y0 + hh, z + 0.01); g.c(1); K.crossedArms(g, 0, y0 + hh / 2, z + 0.03, 1.0, [0.2, 0.05, 0.04], 1); } });
    const mz = 0.72;
    A.candelabrum(R, -1.05, h.top, mz, 0, { mat: IRON, s: 0.9 });
    R.prop('cl_skull', 1.05, h.top, mz, -0.3, { s: 1.3 }); R.prop('cl_hourglass', 0.62, h.top, mz, 0);
    R.breakable('vase', -0.5, h.top, mz, 0, { s: 0.6, tint: [0.25, 0.3, 0.28] });
    R.prop('cl_hand', 0.1, h.top, mz, 0.2, { s: 1.2 });
    K.curioCase(R, 2.2, 4.3, 3.2, 'ow1', { cup: 0.8, mixBooks: true, brk: 2 });
    K.curioCase(R, -4.2, -2.1, 3.2, 'ow2', { cup: 0.8, mixBooks: true, brk: 2 });
  });
  R.prop('armchair', -5.0, 0, CZ - 1.35, -0.85, { tint: [0.16, 0.04, 0.035] });
  R.prop('armchair', -5.0, 0, CZ + 1.35, -PI + 0.85, { tint: [0.06, 0.1, 0.075] });
  R.prop('table_side', -4.25, 0, CZ, 0); R.prop('cl_teacup', -4.2, 0.62, CZ + 0.1, 1); R.movable('book', -4.3, 0.62, CZ - 0.1, 0.4, { tint: DSPINES[1] });
  R.prop('logs', X0 + 0.45, 0, CZ + 1.85, HP, { s: 0.6 });

  // under the window: a chest and a telescope
  A.onSide(R, 'N', -5.18, () => {
    R.solid(0, 0.3, 1.6, 0.6, 0.7);
    R.geo((g) => { sideboard(g, 1.6, 0.7, 0.5); });
    R.prop('cl_dstack1', -0.5, 0.7, 0.25, 0.3); R.breakable('cl_sjar', 0.1, 0.7, 0.25, 0, { tint: BRINES[0] }); R.breakable('bottle', 0.4, 0.7, 0.3, 0, { tint: [0.2, 0.35, 0.2] }); R.prop('cl_claw', 0.6, 0.7, 0.22, -0.4);
  });

  // master's desk, back to the north wall
  R.at(-0.9, 0, 2.75, PI + 0.1, () => {
    R.solid(0, 0, 2.4, 1.1, 0.84);
    R.geo((g) => { K.masterDesk(g, 2.4, 1.1, 0.84, { top: 'leather_green' }); g.in(-0.1, 0, -1.05, 0.2, () => K.masterChair(g, { h: 1.7, cloth: [0.06, 0.14, 0.1] })); });
    R.seat(-0.1, -1.05, 0, 'chair', { height: 0.5, teacher: true, staff: true });
    const y = 0.844;
    R.prop('cl_openbook', -0.1, y, -0.2, PI, { s: 1.15 }); R.prop('cl_quill', 0.32, y, -0.22, 2); R.prop('papers', 0.62, y, 0.05, 0.5);
    R.prop('cl_dstack2', 0.95, y, -0.28, 0.3, { s: 0.9 }); R.movable('cl_tome', -0.62, y, -0.25, 1.3, { tint: DSPINES[2] });
    A.candleGroup(R, -0.95, y, 0.25, { light: 7, r: 7 });
    K.bigSneak(R, 0.95, y, 0.28, 1.4, { use: true });
    R.prop('cl_probity', -0.55, y, 0.35, 0); R.breakable('bottle', 0.2, y, 0.36, 0, { tint: [0.5, 0.3, 0.1] });
    R.prop('cl_goblet', 0.4, y, 0.38, 0); R.prop('cl_wand', -0.2, y, 0.15, 1.4);
    R.prop('cl_dchair', 0.55, 0, 1.3, PI + 0.35);
  });
  // behind the desk: the Foe-Glass between charts
  A.onSide(R, 'N', -0.9, () => {
    K.foeGlass(R, 0, 1.6, 0.06, 1.5, 2.5, { id: 'o' });
    R.geo((g) => {
      g.m(DOAK); panelling(g, -1.15, 1.15, 0, 4.6, 0.02, { nx: 3, ny: 5 }); g.m(DOAK2); g.mould(-1.2, 1.2, 4.6, 'cornice', 0.14, 0.2);
      for (const s of [-1, 1]) { g.m(DOAK2); turned(g, s * 1.15, 0, 0.1, 4.6, 0.06, 'col', 8); }
    });
    for (const s of [-1, 1]) {
      R.solid(s * 1.95, 0.25, 1.3, 0.5, 3);
      R.geo((g) => A.bookcase(g, s * 1.95 - 0.65, s * 1.95 + 0.65, 3.3, R.sub('on' + s), { d: 0.4, mat: DOAK, mat2: DOAK2, dark: true, cup: 0.85, arch: true, nb: 1, crest: 'pin' }));
    }
    R.light(0, 2.8, 1.3, { i: 3.5, r: 5, color: [0.6, 0.8, 0.75], mode: 'always', flicker: 0.05 });
  });
  K.pedestal(R, 1.25, 2.9, 1.0); K.detectorEngine(R, 1.25, 1.0, 2.9, 0.75, { use: true });
  R.prop('globe', -3.0, 0, 3.9, 1);

  // south wall of the study
  A.onSide(R, 'S', -5.6, () => {
    R.solid(0, 0.28, 3.0, 0.56, 3);
    R.geo((g) => A.bookcase(g, -1.5, 1.5, 3.2, R.sub('os'), { d: 0.42, mat: DOAK, mat2: DOAK2, dark: true, cup: 0.85, arch: true, nb: 2, crest: 'pin' }));
  });
  K.trunk7(R, -2.9, Z0 + 0.75, 0.08);
  A.onSide(R, 'S', -2.75, () => {
    R.geo((g, q) => g.in(0.1, 0.3, 0, 0, () => leftovers(g, q)));
    R.light(0, 3.0, 1.6, { i: 5, r: 6.5, color: AMBER, flicker: 0.06 });
  });
  // luggage of the latest tenant by the door
  R.geo((g) => {
    g.in(-1.75, 0, Z0 + 0.4, -0.2, () => { suitcase(g, 0.7, 0.26, 0.45, [0.25, 0.14, 0.07]); g.in(0.03, 0.26, 0, 0.25, () => suitcase(g, 0.58, 0.2, 0.38, [0.12, 0.14, 0.1])); });
  });
  R.solid(-1.75, Z0 + 0.4, 0.7, 0.45, 0.46, -0.2);
  for (const k of [-1, 1]) R.prop('cl_garlic', PART - 0.3, 2.75, CZ + k * 1.85, k, { s: 1.1 });
  R.geo((g) => { g.m(IRON); for (const k of [-1, 1]) g.rod([PART, 2.75, CZ + k * 1.85], [PART - 0.35, 2.75, CZ + k * 1.85], 0.012, 0.012, 4); });

    // island of instruments between door and hearth
  R.at(-2.3, 0, -1.6, -0.1, () => {
    R.solid(0, 0, 1.8, 0.9, 0.9);
    R.geo((g) => workTable(g, 1.8, 0.9, 0.88));
    const y = 0.88;
    K.detectorEngine(R, -0.4, y, 0, 0.55, { color: [0.95, 0.55, 0.25] });
    whirligig(R, 0.2, y, -0.2, 1.4, 1); whirligig(R, 0.62, y, 0.15, 1.7, 3);
    R.prop('cl_sensor', 0.7, y, -0.25, 0, { s: 1.1 }); R.prop('cl_openbook', 0.2, y, 0.2, 0.2, { s: 0.9 });
    R.breakable('cl_sjar', -0.75, y, 0.28, 0, { tint: BRINES[3], s: 0.8 });
    A.candleGroup(R, -0.05, y, -0.05, { n: 3, s: 0.8 }); R.light(0, 2.4, 0.3, { i: 4, r: 6, color: CANDLE, flicker: 0.1 });
    R.prop('cl_dstack2', -0.4, 0.24, 0, 0.4); R.prop('cl_dstack1', 0.3, 0.24, 0.05, 1.4); R.prop('cl_bones', 0.6, 0.24, -0.1, 0.2);
  });
  R.prop('cl_dstack2', -4.6, 0, -3.9, 0.3, { s: 1.3 }); R.prop('cl_dstack1', -5.1, 0, -3.95, 1.3, { s: 1.3 });

  R.geo((g, q) => {
    // heavy hangings and a mounted beast skull over the door
    A.gSide(g, R, 'S', 0, () => { g.in(0, 4.05, 0.05, 0, () => { g.m(DOAK); g.prism([[-0.4, 0.35], [0.4, 0.35], [0.35, -0.15], [0, -0.4], [-0.35, -0.15]], 0, 0.06, { bevel: 0.02 }); }); g.in(0, 4.05, 0.12, [0.35, 0, 0], () => { dragonSkull(g, { lo: true }); g.in(...JAW_HINGE, [0.3, 0, 0], () => dragonJaw(g, { lo: true })); }, 0.3); });
    // picture rail
    A.course(R, g, 4.3, { mat: DOAK2, sides: ['S', 'N'], d: 0.06, h: 0.08, skip: { S: [[-1.5, 1.5], [1.8, 9]], N: [[-3.6, 9]] } });
    void q;
  });
  A.corona(R, -2.2, 3.75, -0.9, { r: 0.7, n: 10, top: TOP + 0.3, light: 14, range: 11 });
  A.lantern(R, PART, 3.25, CZ, { top: 4.0, light: 5, r: 7, s: 0.8 });

  // ================================================================ menagerie (east)
  A.onSide(R, 'E', CZ, () => apparatus(R));
  K.tank(R, X1 - 0.85, CZ - 2.75, { kind: 'grindylow', color: [0.35, 0.68, 0.45], r: 0.45, h: 1.8, b: 0.8, yaw: -HP, light: 6, lx: -1.0, use: true });
  K.tank(R, X1 - 0.85, CZ + 2.75, { kind: 'serpent', color: [0.9, 0.55, 0.2], r: 0.45, h: 1.8, b: 0.8, yaw: -HP, light: 6, lx: -1.0 });
  K.tank(R, X1 - 0.7, CZ - 4.3, { kind: 'drifter', color: [0.4, 0.55, 0.85], r: 0.36, h: 1.5, b: 0.75, yaw: -2.3 });
  K.tank(R, X1 - 0.7, CZ + 4.3, { kind: 'kappa', color: [0.6, 0.7, 0.3], r: 0.36, h: 1.5, b: 0.75, yaw: -0.8 });

  // north: long aquarium under a wall of charts
  A.onSide(R, 'N', 4.2, () => {
    K.aquarium(R, 3.2, { kinds: ['grindylow', 'fish'], color: [0.3, 0.6, 0.55], light: 7, h: 1.3, d: 0.85 });
    R.geo((g, q) => { K.chartScroll(g, q, -1.25, 2.75, 0.02, 0.85, 1.35, 1); K.chartScroll(g, q, 0.25, 2.85, 0.02, 0.9, 1.4, 5); K.chartScroll(g, q, 1.35, 2.7, 0.02, 0.8, 1.3, 0); });
  });
  // south: the workbench of odd instruments
  R.at(4.3, 0, Z0 + 0.6, 0, () => {
    R.solid(0, 0, 3.0, 0.95, 0.9);
    R.geo((g) => workTable(g, 3.0, 0.95, 0.9));
    const y = 0.9;
    cradle(R, -0.75, y, -0.1, 0.05);
    whirligig(R, 0.05, y, -0.2, 1.5, 0); whirligig(R, 0.45, y, 0.1, 1.2, 1); whirligig(R, 1.25, y, -0.2, 1.8, 2);
    R.prop('scales', 0.9, y, -0.15, 0.2); R.prop('mortar', 0.85, y, 0.25, 0);
    R.prop('cl_openbook2', -0.05, y, 0.22, 0.15, { s: 0.9 });
    R.breakable('cl_sjar2', 1.3, y, 0.25, 0, { tint: BRINES[2], s: 0.9 });
    R.breakable('flask', -1.35, y, 0.25, 0, { tint: [0.3, 0.6, 0.3] }); R.breakable('flask', -1.38, y, 0.05, 0, { tint: [0.7, 0.4, 0.1] });
    R.movable('cl_skull', -0.6, y, 0.3, 0.3);
    for (let i = 0; i < 5; i++) R.prop('cl_djar' + (i % 4), -1.1 + i * 0.5, 0.24, jit(r, 0.1), i, { tint: deep(BRINES[i], 1.5), s: 1.2 });
    R.movable('stool', 0.4, 0, 0.95, 0.4);
  });
  A.onSide(R, 'S', 4.3, () => {
    R.at(-0.55, 0, 0, 0, () => sensorBoard(R, 1.9));
    R.geo((g) => plates(g, 1.15, 2.6));
  });
  R.light(4.3, 2.6, Z0 + 1.6, { i: 6, r: 6.5, color: AMBER, flicker: 0.06 });

  // suspended fish skeleton and cages
  R.geo((g) => {
    g.in(4.6, 3.9, CZ + 2.3, [0, 1.2, 0.1], () => K.fishBones(g, 1.8), 1.3);
    g.m(IRON); for (const k of [-0.6, 0.6]) hang(g, 4.6 + Math.sin(1.2) * k, 3.95, CZ + 2.3 + Math.cos(1.2) * k, H, 0.5, 0.07);
    // copper mains along the east wall feeding the tanks
    g.in(X1, 0, CZ, -HP, () => {
      g.m('classes_copper'); g.rod([-4.4, 4.3, 0.25], [4.4, 4.3, 0.25], 0.05, 0.05, 8);
      for (const x of [-2.75, 2.75]) { limb(g, [[x, 4.3, 0.25], [x, 4.0, 0.3], [x, 3.6, 0.7], [x, 3.1, 0.85]], 0.035, 0.035, 6, 3); }
      g.m(BRASS); for (let x = -4; x <= 4; x += 1) g.rod([x - 0.04, 4.3, 0.25], [x + 0.04, 4.3, 0.25], 0.07, 0.07, 8);
      for (const x of [-2.75, 2.75]) gauge(g, x + 0.5, 3.9, 0.02, 0.2, x > 0 ? 0.3 : 0.7);
    });
  });
  K.pixieCage(R, 3.4, 2.9, CZ - 2.4, { hang: true, r: 0.38, h: 1.0, n: 3, top: H });
  K.pixieCage(R, 5.6, 3.3, CZ - 2.9, { hang: true, r: 0.3, h: 0.8, n: 2, top: H });
  pendulum(R, 4.8, CZ, TOP);
  R.light(4.4, 4.2, CZ, { i: 8, r: 7, color: [0.8, 0.85, 0.7], flicker: 0.04, mode: 'always', dir: [0.3, -1, 0], angle: 60 });
  // caged red cap beside the screen
  R.at(2.85, 0, CZ + 2.75, HP, () => {
    R.solid(0, 0, 1.3, 0.9, 1.3, 0, { walk: false });
    R.geo((g) => { K.boxCageG(g, 1.3, 1.25, 0.9); g.in(0, 0.1, 0, 0.3, () => K.redcap(g), 1.0); });
  });
  R.prop('cl_crate', 2.7, 0, CZ - 3.3, 1.5, { s: 0.9 }); R.prop('barrel', 2.65, 0, CZ - 2.45, 0, { s: 0.8 });
  R.movable('cauldron', 3.4, 0, CZ - 2.6, 0.5);

  // ================================================================ light and views
  for (const w of R.windows) {
    R.light(w.x, 3.2, w.z - 1.6, { mode: 'day', i: 18, r: 9, size: 1.5, flicker: 0, vol: 0.15 });
    R.light(w.x, 4.2, w.z - 0.6, { mode: 'night', i: 12, r: 9, color: MOON, size: 1, flicker: 0, vol: 0.25, dir: [0.1, -0.8, -0.7], angle: 40 });
  }
  R.emit(4.8, 2.5, CZ, { rate: 4, box: [2.5, 1.5, 4], velocity: [0.02, 0.03, 0], speed: 0.05, life: 7, size: 0.014, sizeEnd: 0.014, color: [0.7, 1, 0.8], intensity: 0.6, alpha: 0.5, alphaEnd: 0, fadeIn: 2, turbulence: 0.05, shape: 'glow' });
  R.node(-0.6, -0.8, 0);
  R.view([0.6, 2.0, -3.3], [-4.6, 1.6, 2.4], 72);
  R.view([-1.6, 2.0, 0.0], [6, 2.0, 0.5], 72);
  R.view([2.7, 1.8, -1.5], [7.5, 2.0, 0.9], 75);
}
