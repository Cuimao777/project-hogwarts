// Potted and bedded plants, mundane and magical. Each draws at the origin, base at y=0.
import { TAU, add, sub, mul, mad, norm, cross, lerp, clamp, spline, AN, basis } from './geo.js';
import { pot } from './props.js';

const stem = (g, c) => { g.m('vc_in'); g.c(...c); };
const writhe = (g, ph, amp) => (t) => g.anim(AN.WRITHE, ph, amp, t);

export const PLANTS = {
  fern(g, R, s = 1) {
    g.m('fern'); const n = g.hi ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R(), L = s * R.range(0.5, 0.8), d = [Math.cos(a), 0, Math.sin(a)], up = R.range(0.5, 0.9);
      const v = R.range(0.8, 1.1); g.c(v, v, v);
      g.ribbon('fern', [[0, 0, 0], [d[0] * L * 0.35, L * up * 0.7, d[2] * L * 0.35], [d[0] * L * 0.75, L * up * 0.8, d[2] * L * 0.75], [d[0] * L, L * up * 0.5, d[2] * L]], [-d[2], 0, d[0]], L * 0.55, { up: true, n: () => norm([d[0] * 0.4, 1, d[2] * 0.4]), pv: (t) => g.ao(0.5 + t * 0.5) });
    }
    g.ao(1); g.c(1);
  },
  herb(g, R, s = 1, mat = 'gh_card', cell = 'herbs') {
    g.m(mat); const a0 = R() * 3; g.cardAO = 0.55;
    for (let i = 0; i < 3; i++) { const a = a0 + i * 1.047; g.card(cell, [0, s * 0.45, 0], [Math.cos(a) * s * 0.5, 0, Math.sin(a) * s * 0.5], [0, s * 0.5, 0], [Math.cos(a + 1.57) * 0.3, 0.95, Math.sin(a + 1.57) * 0.3]); }
    g.cardAO = 0;
  },
  flowers(g, R, s = 1) { PLANTS.herb(g, R, s, 'gh_flowers', 'flowers'); },
  broadleaf(g, R, s = 1, mat = 'leaf') {
    const n = g.hi ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + R() * 0.5, h = s * R.range(0.3, 0.9), o = s * R.range(0.1, 0.3), p = [Math.cos(a) * o, h, Math.sin(a) * o];
      if (g.hi) { stem(g, [0.08, 0.14, 0.04]); g.tube([[0, 0, 0], [p[0] * 0.4, h * 0.6, p[2] * 0.4], p], 0.012 * s + 0.004, { seg: 3 }); }
      g.m(mat); const v = R.range(0.8, 1.1); g.c(v, v, v);
      g.leaf(p, a, R.range(0.2, 0.7), s * 0.6, s * 0.42, { shape: 2, droop: 1.1, n: g.hi ? 4 : 2 });
    }
    g.c(1);
  },
  palm(g, R, s = 1) {
    const H = 2.2 * s, lean = [R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3)];
    g.m('bark'); g.c(1, 0.95, 0.85);
    const tr = spline([[0, 0, 0], [lean[0] * 0.3, H * 0.5, lean[2] * 0.3], [lean[0], H, lean[2]]], g.hi ? 8 : 3);
    g.tube(tr, (t) => 0.13 * s * (1.2 - t * 0.4) * (g.hi ? 1 + 0.08 * Math.sin(t * 60) : 1), { seg: g.seg(8, 5) });
    const top = tr[tr.length - 1]; g.m('gh_card'); const n = g.hi ? 11 : 7;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, L = R.range(1.5, 2.1) * s, d = [Math.cos(a), 0, Math.sin(a)], lift = i < 4 ? 0.9 : 0.4;
      const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => [top[0] + d[0] * L * t, top[1] + L * (lift * t - 0.9 * t * t + 0.1), top[2] + d[2] * L * t]);
      g.ribbon('palm', pts, [-d[2], 0.15, d[0]], L * 0.6, { up: true, n: () => norm([d[0] * 0.5, 1, d[2] * 0.5]) });
    }
  },
  mandrake(g, R, s = 1) {
    stem(g, [0.32, 0.26, 0.18]); g.ball(0, 0.02, 0, 0.07 * s, 8, 0.8);
    const n = g.hi ? 9 : 5, ph = R();
    for (let i = 0; i < n; i++) { g.m(i % 3 ? 'leaf_dark' : 'leaf_red'); g.c(0.9, 1, 0.9); g.leaf([0, 0.05, 0], i * 2.4, R.range(0.9, 1.3), 0.32 * s * R.range(0.8, 1.2), 0.13 * s, { droop: 0.9, n: 3, pv: writhe(g, ph + i * 0.01, 0.03) }); }
    g.still(); g.c(1);
  },
  // Venomous tentacula: a knot of writhing spiked tendrils around a gaping maw
  tentacula(g, R, s = 1) {
    g.m('flesh'); g.c(0.35, 0.12, 0.1);
    g.anim(AN.PULSE, R(), 0.04 * s, 1); g.ball(0, 0.35 * s, 0, 0.4 * s, 12, 0.9); g.still();
    const n = g.hi ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.4, L = s * R.range(1.2, 2.2), ph = R(), curl = R.range(1, 2.5);
      const pts = []; const K = g.hi ? 12 : 6;
      for (let k = 0; k <= K; k++) { const t = k / K, r = 0.25 * s + L * 0.55 * t, aa = a + Math.sin(t * 3 + i) * 0.5; pts.push([Math.cos(aa) * r - Math.cos(aa) * Math.max(0, t - 0.7) * L * curl * 0.5, 0.3 * s + L * (0.75 * Math.sin(t * 2.2)) , Math.sin(aa) * r]); }
      g.m('flesh');
      g.tube(pts, (t) => s * (0.11 * (1 - t) + 0.012), { seg: g.seg(6, 4), ring: (t) => { g.anim(AN.WRITHE, ph, 0.35 * s, t); g.c(lerp(0.3, 0.55, t), lerp(0.16, 0.12, t), lerp(0.08, 0.1, t)); } });
      if (g.hi) { g.m('bone'); g.c(0.8, 0.75, 0.6); for (let k = 2; k < K; k += 2) { const t = k / K, p = pts[k]; g.anim(AN.WRITHE, ph, 0.35 * s, t); g.tube([p, add(p, [Math.cos(a) * 0.05, 0.16 * s * (1 - t * 0.5), Math.sin(a) * 0.05])], (q) => 0.025 * s * (1 - q), { seg: 3 }); } }
    }
    g.still();
    // maw
    const ph = R();
    for (let j = 0; j < 5; j++) { g.m('leaf_red'); g.c(1, 0.7, 0.7); g.leaf([0, 0.6 * s, 0], (j / 5) * TAU, 1.2, 0.7 * s, 0.4 * s, { droop: -0.6 + 1.2, n: 4, shape: 1, pv: (t) => g.anim(AN.WRITHE, ph, 0.12 * s, t) }); }
    g.still(); g.c(1);
  },
  // puffing pods on tall stalks
  puffpod(g, R, s = 1, glow = 'glow_amber') {
    const n = g.hi ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + R(), h = s * R.range(0.6, 1.5), o = s * R.range(0.15, 0.5), ph = R();
      const pts = spline([[0, 0, 0], [Math.cos(a) * o * 0.3, h * 0.5, Math.sin(a) * o * 0.3], [Math.cos(a) * o, h, Math.sin(a) * o], [Math.cos(a) * o * 1.4, h * 0.97, Math.sin(a) * o * 1.4]], g.hi ? 8 : 4);
      stem(g, [0.12, 0.16, 0.06]); g.tube(pts, (t) => 0.012 * s * (1.3 - t * 0.6), { seg: 4, ring: writhe(g, ph, 0.12 * s) });
      const p = pts[pts.length - 1]; g.m(glow); g.c(1); g.anim(AN.WRITHE, ph, 0.12 * s, 1);
      const r = 0.045 * s * R.range(0.7, 1.25), gk = R.range(0.45, 1);
      g.rev([[0, -r * 3.6], [r * 0.5, -r * 3.0], [r, -r * 2.0], [r * 0.9, -r * 1.2], [r * 0.4, -r * 0.4], [0, 0]], g.hi ? 10 : 5, { x: p[0], y: p[1], z: p[2], crease: 80, ring: (k) => g.c(gk * [1, 1, 0.8, 0.55, 0.35, 0.3][k]), rfn: g.hi ? (q) => 1 + 0.12 * Math.cos(q * 5) : null }); g.c(1);
      g.m('leaf_dark'); for (let k = 0; k < 4; k++) g.leaf(p, k * 1.57 + i, -0.7, r * 2.2, r * 1.1, { n: 1, simple: true, droop: 0.5 });
      if (g.hi) for (let k = 2; k < 6; k += 2) { g.m('leaf'); g.anim(AN.WRITHE, ph, 0.12 * s, k / 8); g.leaf(pts[k], a + k * 2, 0.6, 0.28 * s, 0.09 * s, { n: 2, droop: 1.1, simple: true }); }
    }
    g.still();
    for (let i = 0; i < 6; i++) { g.m('leaf'); g.leaf([0, 0, 0], i * 1.05, 1.0, 0.6 * s, 0.16 * s, { droop: 1.2, n: 3 }); }
  },
  // giant umbrella flower hanging from the roof; origin at the attachment, hangs down
  umbrella(g, R, s = 1, mat = 'petal') {
    const drop = R.range(1.2, 2.2) * s, ph = R();
    stem(g, [0.1, 0.13, 0.05]);
    const pts = spline([[0, 0, 0], [0.15, -drop * 0.4, 0.05], [-0.05, -drop * 0.8, 0], [0, -drop, 0]], 6);
    g.tube(pts, 0.025, { seg: 4, ring: writhe(g, ph, 0.15) });
    g.anim(AN.WRITHE, ph, 0.15, 1);
    const c = [0, -drop, 0], n = g.hi ? 7 : 5;
    g.m(mat);
    for (let i = 0; i < n; i++) g.leaf(c, (i / n) * TAU + ph, -0.35 - (i % 2) * 0.15, 0.8 * s, 0.6 * s, { droop: 1.0, n: g.hi ? 6 : 2, shape: 1, fold: -0.3 });
    if (g.hi) for (let i = 0; i < n; i++) g.leaf([0, -drop - 0.08, 0], (i / n) * TAU + ph + 0.4, -0.8, 0.5 * s, 0.35 * s, { droop: 0.6, n: 3, shape: 1, fold: 0.3 });
    stem(g, [0.6, 0.45, 0.1]);
    if (g.hi) for (let i = 0; i < 5; i++) { const a = i * 1.256, e = [Math.cos(a) * 0.15 * s, -drop - 0.8 * s, Math.sin(a) * 0.15 * s]; g.tube([c, e], 0.01, { seg: 3 }); g.ball(e[0], e[1], e[2], 0.04 * s, 5); }
    g.m('leaf'); for (let i = 0; i < 3; i++) { g.anim(AN.WRITHE, ph, 0.15, 0.5); g.leaf(pts[3], i * 2.1, 0.2, 0.5 * s, 0.25 * s, { n: 2 }); }
    g.still(); g.c(1);
  },
  // corkscrew stalks with a glowing tip
  spiral(g, R, s = 1, glow = 'glow_green') {
    for (let i = 0; i < 3; i++) {
      const h = s * R.range(0.9, 1.8), ph = R(), a0 = i * 2.1, K = g.hi ? 22 : 10, pts = [];
      for (let k = 0; k <= K; k++) { const t = k / K, a = a0 + t * 14, r = 0.12 * s * (1 - t * 0.5) + 0.02; pts.push([Math.cos(a0) * 0.15 * s * (1 + t) + Math.cos(a) * r, t * h, Math.sin(a0) * 0.15 * s * (1 + t) + Math.sin(a) * r]); }
      g.m('flesh'); g.tube(pts, (t) => 0.035 * s * (1.2 - t * 0.7), { seg: g.seg(5, 3), ring: (t) => { g.anim(AN.WRITHE, ph, 0.08 * s, t); g.c(0.25 + t * 0.2, 0.3, 0.12); } });
      const p = pts[K]; g.m(glow); g.c(1); g.anim(AN.WRITHE, ph, 0.08 * s, 1); g.ball(p[0], p[1] + 0.05 * s, p[2], 0.07 * s, 8, 1.3);
    }
    g.still(); g.c(1);
  },
  // bulbous, quivering cactus (mimbulus-like)
  cactus(g, R, s = 1) {
    g.m('cactus'); g.c(0.9, 0.9, 1);
    const ph = R(), prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push([i === 8 ? 0 : s * 0.22 * Math.sin(Math.min(1, t * 0.9 + 0.25) * Math.PI * 0.95 + 0.1) + (i === 8 ? 0 : 0.02), t * 0.6 * s]); }
    g.anim(AN.PULSE, ph, 0.015 * s, 1);
    g.rev(prof, g.hi ? 24 : 8, { crease: 80, rfn: g.hi ? (a) => 1 + 0.1 * Math.cos(a * 8) : null });
    if (g.hi) { g.m('flesh'); g.c(0.6, 0.3, 0.3); for (let i = 0; i < 12; i++) { const a = R() * TAU, y = R.range(0.15, 0.5) * s; g.ball(Math.cos(a) * 0.21 * s, y, Math.sin(a) * 0.21 * s, 0.035 * s, 6); } }
    g.still(); g.m('petal_rose'); g.c(1); for (let i = 0; i < 6; i++) g.leaf([0, 0.58 * s, 0], i * 1.05, 0.6, 0.14 * s, 0.08 * s, { n: 2, simple: true });
  },
  // snapping flytrap heads
  snapper(g, R, s = 1) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + R(), h = s * R.range(0.5, 1.1), o = 0.35 * s, ph = R(), d = [Math.cos(a), 0, Math.sin(a)];
      const pts = spline([[0, 0, 0], [d[0] * o * 0.2, h * 0.6, d[2] * o * 0.2], [d[0] * o * 0.6, h, d[2] * o * 0.6], [d[0] * o, h * 0.95, d[2] * o]], 6);
      stem(g, [0.15, 0.2, 0.05]); g.tube(pts, 0.02 * s, { seg: 4, ring: writhe(g, ph, 0.1 * s) });
      const p = pts[6]; g.anim(AN.WRITHE, ph, 0.1 * s, 1);
      for (const j of [1, -1]) {
        g.push(); g.transform(p, Math.atan2(d[0], d[2])); g.rotateX(j * 0.45 - 0.1);
        g.m('flesh'); g.c(0.3, 0.4, 0.1);
        g.surf(g.hi ? 6 : 3, g.hi ? 4 : 2, (u, v) => { const w = Math.sin(v * Math.PI * 0.95 + 0.1) * 0.16 * s, x = (u - 0.5) * 2; return [x * w, j * (0.07 * s * (1 - x * x) * Math.sin(v * Math.PI)), v * 0.32 * s]; }, { flip: j < 0 });
        g.m('leaf_red'); g.c(1); g.surf(3, 2, (u, v) => { const w = Math.sin(v * Math.PI * 0.95 + 0.1) * 0.15 * s; return [(u - 0.5) * 2 * w, j * 0.01, v * 0.31 * s]; });
        if (g.hi) { g.m('bone'); for (let k = 1; k < 8; k++) { const v = k / 8, w = Math.sin(v * Math.PI) * 0.16 * s; for (const e of [-1, 1]) g.tube([[e * w, 0, v * 0.32 * s], [e * w * 1.1, -j * 0.07 * s, v * 0.32 * s]], (t) => 0.008 * s * (1 - t), { seg: 3 }); } }
        g.pop();
      }
    }
    g.still(); g.c(1);
    g.m('leaf'); for (let i = 0; i < 5; i++) g.leaf([0, 0, 0], i * 1.3, 0.5, 0.4 * s, 0.2 * s, { n: 2 });
  },
  // luminous fungus cluster
  fungus(g, R, s = 1, glow = 'glow_green') {
    const n = g.hi ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, o = i ? R.range(0.1, 0.35) * s : 0, h = s * (i ? R.range(0.15, 0.5) : 0.7), r = h * R.range(0.4, 0.6), x = Math.cos(a) * o, z = Math.sin(a) * o;
      stem(g, [0.5, 0.48, 0.4]); g.tube([[x, 0, z], [x * 1.2, h * 0.5, z * 1.2], [x * 1.4, h, z * 1.4]], (t) => r * (0.25 - t * 0.1), { seg: 5 });
      g.m(glow); g.c(0.8); g.rev([[r * 0.15, -r * 0.05], [r, 0]].reverse().reverse(), g.seg(10, 6), { x: x * 1.4, y: h, z: z * 1.4 });
      g.m('flesh'); g.c(0.26, 0.2, 0.17); g.rev([[r, 0], [r * 0.8, r * 0.35], [r * 0.4, r * 0.6], [0, r * 0.68]], g.seg(10, 6), { x: x * 1.4, y: h, z: z * 1.4, crease: 80 });
    }
    g.c(1);
  },
  // moon blossoms on a bush
  moonflower(g, R, s = 1) {
    for (let i = 0; i < (g.hi ? 10 : 6); i++) { g.m('leaf_glow'); g.leaf([0, 0.05, 0], i * 2.4, R.range(0.6, 1.2), 0.7 * s, 0.25 * s, { droop: 1.3, n: 3 }); }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6, h = s * R.range(0.7, 1.2), p = [Math.cos(a) * 0.3 * s, h, Math.sin(a) * 0.3 * s], ph = R();
      stem(g, [0.1, 0.15, 0.1]); g.tube([[0, 0, 0], [p[0] * 0.5, h * 0.6, p[2] * 0.5], p], 0.012 * s, { seg: 3, ring: writhe(g, ph, 0.06) });
      g.m('petal_glow'); g.c(1); g.anim(AN.WRITHE, ph, 0.06, 1);
      for (let k = 0; k < 6; k++) g.leaf(p, k * 1.047, 0.5, 0.22 * s, 0.13 * s, { n: 2, droop: 0.6, simple: true });
    }
    g.still();
  },
  // bouncing bulb: a fat tuber on springy roots
  bulb(g, R, s = 1) {
    const ph = R(); g.m('flesh'); g.c(0.30, 0.17, 0.2);
    g.anim(AN.PULSE, ph, 0.05 * s, 1);
    g.rev([[0, 0.05 * s], [0.2 * s, 0.1 * s], [0.26 * s, 0.3 * s], [0.2 * s, 0.5 * s], [0.08 * s, 0.66 * s], [0, 0.7 * s]], g.seg(16, 6), { crease: 80, rfn: g.hi ? (q, t) => 1 + 0.1 * Math.cos(q * 8 + t * 2) : null, ring: (i) => g.c(0.22 + i * 0.03, 0.13 + i * 0.02, 0.12 + i * 0.02) });
    g.still();
    g.m('leaf_var'); g.c(1); for (let i = 0; i < 9; i++) g.leaf([0, 0.64 * s, 0], i * 2.4, 1.0 + (i % 3) * 0.2, (0.5 + (i % 4) * 0.1) * s, 0.14 * s, { droop: 1.8, n: 3, pv: writhe(g, ph, 0.08) });
    g.still();
  },
  // Devil's-snare-like creeping mass
  snare(g, R, s = 1) {
    const n = g.hi ? 14 : 7;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, L = s * R.range(1, 2), ph = R(), pts = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8, aa = a + Math.sin(t * 5 + i) * 0.6; pts.push([Math.cos(aa) * L * t, 0.05 + Math.sin(t * Math.PI) * 0.5 * s * (1 - t * 0.5) + 0.1 * Math.sin(t * 12 + i), Math.sin(aa) * L * t]); }
      g.m('flesh'); g.c(0.12, 0.14, 0.08); g.tube(pts, (t) => 0.06 * s * (1 - t * 0.8), { seg: g.seg(5, 3), ring: writhe(g, ph, 0.15 * s) });
    }
    g.still(); g.c(1);
  },
  reeds(g, R, s = 1) {
    for (let i = 0; i < (g.hi ? 14 : 7); i++) { g.m(i % 4 ? 'leaf_pale' : 'leaf'); g.leaf([R.range(-0.1, 0.1), 0, R.range(-0.1, 0.1)], R() * TAU, R.range(1.2, 1.5), s * R.range(0.8, 1.4), 0.07 * s, { droop: 0.7, n: 3, shape: 3, simple: true }); }
  },
  hangingVine(g, R, L = 2, mat = 'gh_card') {
    g.m(mat); const ph = R();
    for (let i = 0; i < 2; i++) { const a = ph * 3 + i * 1.57; g.ribbon('vine', [0, 0.33, 0.66, 1].map((t) => [0, -t * L, 0]), [Math.cos(a), 0, Math.sin(a)], L * 0.5, { n: () => [0, 0.6, 0.8], pv: writhe(g, ph, 0.12) }); }
    g.still();
  },
  shrubIn(g, R, s = 1, mat = 'gh_card') {
    stem(g, [0.15, 0.1, 0.07]); g.tube([[0, 0, 0], [0.05, s * 0.8, 0]], (t) => 0.05 * s * (1 - t * 0.5), { seg: 5 });
    g.m(mat); g.c(1); const c = [0, s * 1.0, 0], n = g.hi ? 16 : 7;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, e = R.range(-0.6, 1.3), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], p = mad(c, d, 0.4 * s), [t, b] = basis(d), k = (g.hi ? 0.42 : 0.6) * s;
      g.ao(0.6 + 0.4 * clamp(d[1] + 0.5, 0, 1)); g.card(i % 2 ? 'broad' : 'broad2', p, mul(t, k), mul(b, k), (q) => norm(sub(q, [0, s * 0.7, 0])));
    }
    g.ao(1);
  },
};

// ---- outdoor crops (shrink away in winter) ----
const crop = (g, ph) => (t, y) => g.anim(AN.CROP, ph, Math.max(0, y), t);
export const CROPS = {
  cabbage(g, R) {
    const ph = R(); g.m('cabbage');
    g.anim(AN.CROP, ph, 0.15, 0); 
    const s = g.seg(8, 5);
    // head: per-ring height
    const prof = [[0.05, 0.02], [0.15, 0.08], [0.17, 0.17], [0.12, 0.27], [0, 0.31]];
    g.rev(prof, s, { crease: 80, ring: (i, p) => g.anim(AN.CROP, ph, p[1], 0) });
    for (let i = 0; i < (g.hi ? 7 : 4); i++) g.leaf([0, 0.03, 0], i * 2.4 + ph * 6, 0.75, 0.36, 0.36, { shape: 2, droop: 0.9, n: g.hi ? 3 : 1, fold: 0.35, pv: crop(g, ph) });
    g.still();
  },
  leek(g, R) {
    for (let k = 0; k < (g.hi ? 5 : 3); k++) { const x = (k - 2) * 0.22 + R() * 0.05, ph = R(); g.m('cabbage'); g.c(0.8, 0.95, 1);
      for (let i = 0; i < (g.hi ? 5 : 3); i++) g.leaf([x, 0, 0], (i % 2) * Math.PI + R() * 0.8, 1.35, R.range(0.45, 0.7), 0.07, { shape: 3, droop: 0.9, n: 2, simple: true, pv: crop(g, ph) }); }
    g.still(); g.c(1);
  },
  carrot(g, R) {
    g.m('crop');
    for (let k = 0; k < 3; k++) { const x = (k - 1) * 0.35, ph = R(), a = R() * 3; g.anim(AN.CROP, ph, 0, 0);
      g.cardHook = (p, i) => { g._u0 = Math.max(0, p[1]); };
      for (let i = 0; i < 2; i++) g.card('herbs', [x, 0.17, 0], [Math.cos(a + i * 1.57) * 0.2, 0, Math.sin(a + i * 1.57) * 0.2], [0, 0.18, 0], [0, 1, 0], 0, 1);
      g.cardHook = null; }
    g.still();
  },
  beans(g, R) { // wigwam of canes
    g.m('timber_fresh'); g.c(0.6);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.rod([Math.cos(a) * 0.5, -0.1, Math.sin(a) * 0.5], [-Math.cos(a) * 0.08, 2.3, -Math.sin(a) * 0.08], 0.015, 0.012, 4); }
    g.m('crop'); g.c(1);
    const n = g.hi ? 16 : 7;
    for (let i = 0; i < n; i++) { const t = (i / n) * 0.85 + 0.08, a = i * 2.4, r = 0.5 * (1 - t) + 0.05, y = t * 2.1, ph = R();
      g.anim(AN.CROP, ph, 0, 0.5); g.cardHook = (p) => { g._u0 = Math.max(0, p[1]); };
      const d = [Math.cos(a), 0.3, Math.sin(a)], [u, v] = basis(norm(d)); g.card(i % 5 ? 'broad' : 'broad2', [Math.cos(a) * r, y, Math.sin(a) * r], mul(u, 0.3), mul(v, 0.3), norm(d), 0.3, 0.6); g.cardHook = null; }
    g.still();
  },
  marrow(g, R) {
    const ph = R(); g.m('leaf_out');
    for (let i = 0; i < (g.hi ? 8 : 5); i++) g.leaf([0, 0.1, 0], i * 2.4, 0.9, 0.6, 0.5, { shape: 2, droop: 1.2, n: g.hi ? 3 : 1, pv: crop(g, ph) });
    g.m('veg'); g.c(0.2, 0.28, 0.08); g.anim(AN.CROP, ph, 0.1, 0);
    for (let i = 0; i < 2; i++) g.ball(0.3 - i * 0.5, 0.1, 0.25 * (i ? -1 : 1), 0.1, 8, 1, 2.2, 1);
    g.still(); g.c(1);
  },
  kale(g, R) {
    const ph = R(); g.m('cabbage'); g.c(0.6, 0.6, 0.75);
    for (let i = 0; i < (g.hi ? 9 : 5); i++) g.leaf([0, 0.05 + i * 0.02, 0], i * 2.4, 1.15, 0.5, 0.25, { droop: 1.0, n: g.hi ? 3 : 1, fold: 0.5, pv: crop(g, ph) });
    g.still(); g.c(1);
  },
};
