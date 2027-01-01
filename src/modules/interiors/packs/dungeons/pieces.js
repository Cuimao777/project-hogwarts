// Bespoke signature pieces.
import { steps, flameAt } from '../../lib.js';
import { PI, TAU, clamp, lerp, curve, smooth, v3, archPts, opening, shift, offset2, BREWS, BRINES, BOTTLES, TOMES, CANDLE, COLD, mul, mix, ell, limb, chain, ring, topAt, halfAt, stroke, circ, cue, follow, recolor, bars, put, glowDisc } from './common.js';
import { SPECIMENS, specimenJar, JARS, skullGeo, boneGeo, ladleGeo } from './props.js';
import { hangRod, jarRow, jarTint, dcandles, glyph, voussoirs, brew } from './dress.js';

// ------------------------------------------------------------------ gargoyle
/** Crouching winged gargoyle facing +Z, origin under its haunches. Mouth at about (0, 0.62, 0.78)*s. */
export function gargoyle(g, s = 1, mat = 'dungeons_trim') {
  g.in(0, 0, 0, 0, () => {
    g.m(mat);
    // haunches and torso
    ell(g, 0, 0.28, -0.05, 0.26, 0.28, 0.3, 12);
    ell(g, 0, 0.5, 0.12, 0.24, 0.3, 0.26, 12, [0.7, 0, 0]);
    ell(g, 0, 0.6, 0.25, 0.27, 0.2, 0.2, 12);
    for (let i = 0; i < 6; i++) { const t = i / 5; g.in(0, lerp(0.5, 0.8, t) + 0.06, lerp(-0.25, 0.25, t), [-0.9 + t * 0.9, 0, 0], () => g.cyl(0, 0, 0, 0.04, 0, 0.14 - Math.abs(t - 0.5) * 0.1, 5, 0)); }
    for (const q of [-1, 1]) {
      // hind leg
      ell(g, q * 0.24, 0.3, 0.02, 0.11, 0.2, 0.24, 10, [-0.5, 0, 0]);
      limb(g, [[q * 0.27, 0.36, 0.2], [q * 0.28, 0.15, 0.0], [q * 0.28, 0.06, 0.05]], 0.08, 0.06, 7, 2);
      ell(g, q * 0.28, 0.05, 0.14, 0.08, 0.05, 0.14, 8);
      // fore leg
      ell(g, q * 0.22, 0.6, 0.28, 0.11, 0.12, 0.12, 8);
      limb(g, [[q * 0.23, 0.58, 0.28], [q * 0.27, 0.36, 0.3], [q * 0.2, 0.2, 0.42], [q * 0.19, 0.06, 0.46]], 0.085, 0.055, 8, 3);
      ell(g, q * 0.19, 0.05, 0.5, 0.08, 0.05, 0.09, 8);
      for (let k = -1; k <= 1; k++) { limb(g, [[q * 0.19 + k * 0.045, 0.05, 0.54], [q * 0.19 + k * 0.055, 0.04, 0.62], [q * 0.19 + k * 0.06, -0.04, 0.65]], 0.022, 0.004, 4, 2); limb(g, [[q * 0.28 + k * 0.04, 0.05, 0.24], [q * 0.28 + k * 0.05, 0.01, 0.33]], 0.02, 0.004, 4, 1); }
      // ribs
      for (let k = 0; k < 3; k++) limb(g, [[q * 0.2, 0.62 - k * 0.08, 0.05 - k * 0.05], [q * 0.25, 0.52 - k * 0.08, 0.14 - k * 0.05], [q * 0.16, 0.42 - k * 0.07, 0.24 - k * 0.06]], 0.02, 0.015, 4, 2);
      // wing, half folded
      const sh = [q * 0.15, 0.7, 0.1], el = [q * 0.42, 1.05, 0.0], wr = [q * 0.62, 1.5, 0.02];
      limb(g, [sh, el, wr], 0.065, 0.035, 6, 3); ell(g, ...wr, 0.05, 0.05, 0.05, 6);
      limb(g, [wr, [q * 0.64, 1.62, 0.06], [q * 0.6, 1.7, 0.14]], 0.03, 0.004, 5, 2);
      const tips = [[q * 0.98, 1.15, -0.08], [q * 0.95, 0.72, -0.12], [q * 0.78, 0.4, -0.14], [q * 0.52, 0.28, -0.14], [q * 0.2, 0.42, -0.12]];
      tips.forEach((tp, i) => { if (i < 4) limb(g, [wr, v3.lerp(wr, tp, 0.5).map((v, k) => v + (k === 0 ? q * 0.05 : 0)), tp], 0.03, 0.008, 5, 3); });
      for (let i = 0; i < 4; i++) {
        const A = tips[i], B = tips[i + 1];
        g.surf(5, 5, (u, v) => { const e = v3.lerp(A, B, u), sc = 1 - 0.25 * Math.sin(u * PI); const r0 = i === 3 ? v3.lerp(wr, sh, u) : v3.lerp(wr, A, 0.01); const p = v3.lerp(r0, e, Math.max(0.01, v * sc)); p[0] += q * 0.05 * Math.sin(v * PI) * (i < 3 ? 1 : 0); p[2] -= 0.05 * Math.sin(u * PI) * v; return p; }, { twoSided: true, facing: [0, 0, 1] });
      }
    }
    // tail
    limb(g, [[0, 0.15, -0.3], [0.2, 0.06, -0.4], [0.45, 0.05, -0.2], [0.48, 0.05, 0.15]], 0.08, 0.02, 6, 3);
    // neck and head
    limb(g, [[0, 0.62, 0.25], [0, 0.72, 0.38], [0, 0.74, 0.5]], 0.15, 0.12, 10, 2);
    gargoyleHead(g, 0, 0.74, 0.52, 1, mat);
  }, s);
}
/** Gargoyle head facing +Z; mouth opening near (0,-0.1,0.3). */
export function gargoyleHead(g, x, y, z, s = 1, mat = 'dungeons_trim', eyes) {
  g.in(x, y, z, [0.18, 0, 0], () => {
    g.m(mat);
    ell(g, 0, 0.03, 0, 0.16, 0.15, 0.17, 12);
    ell(g, 0, 0.0, 0.18, 0.095, 0.065, 0.18, 10); // snout
    limb(g, [[0, 0.12, 0.08], [0, 0.08, 0.2], [0, 0.07, 0.3]], 0.04, 0.025, 6, 2);
    ell(g, 0, 0.03, 0.33, 0.07, 0.045, 0.05, 8); // nose
    for (const q of [-1, 1]) {
      ell(g, q * 0.08, 0.1, 0.13, 0.09, 0.03, 0.06, 8, [0, 0, q * 0.5]); // brow
      ell(g, q * 0.12, -0.03, 0.06, 0.06, 0.07, 0.09, 8); // cheek
      limb(g, [[q * 0.09, 0.13, -0.02], [q * 0.2, 0.24, -0.1], [q * 0.24, 0.36, -0.06], [q * 0.2, 0.44, 0.04]], 0.05, 0.006, 7, 3, (t) => (0.05 * (1 - t) + 0.005) * (1 + 0.12 * Math.sin(t * 30)));
      g.in(q * 0.14, 0.04, -0.04, [0, q * 0.9, 0], () => g.prism([[0, -0.05], [0.2, 0.1], [0.02, 0.08]].map((p) => [p[0] * 1, p[1]]), -0.012, 0.012)); // ear
      g.cyl(q * 0.06, -0.13, 0.24, 0.0, 0.018, 0.08, 5, 0); g.cyl(q * 0.075, -0.11, 0.15, 0.0, 0.014, 0.06, 5, 0);
      g.cyl(q * 0.05, -0.2, 0.2, 0.014, 0, 0.06, 5, 0);
    }
    g.in(0, -0.1, 0.02, [0.45, 0, 0], () => { ell(g, 0, -0.03, 0.13, 0.085, 0.035, 0.15, 10); g.cyl(0, -0.14, 0.2, 0, 0.03, 0.1, 5, 0); }); // jaw + beard spike
    g.m('black'); ell(g, 0, -0.09, 0.14, 0.07, 0.06, 0.12, 8);
    for (const q of [-1, 1]) { ell(g, q * 0.03, 0.025, 0.375, 0.014, 0.012, 0.01, 5); ell(g, q * 0.075, 0.055, 0.135, 0.035, 0.028, 0.03, 6); }
    if (eyes) { g.m('glow').c(eyes); for (const q of [-1, 1]) g.ball(q * 0.078, 0.055, 0.158, 0.014, 6); g.c(1); }
    g.m(mat);
  }, s);
}

/** Wall fountain: arched recess, gargoyle crouched on a bracket spouting into a half-round trough. Frame: wall z=0. */
export function gargoyleFountain(R, o = {}) {
  const W = 3.2, D = 0.7, mat = o.mat || 'dungeons_sculpt', H = o.h || 4.7;
  const gs = 1.12, gy = 1.75, gz = 0.45;
  const my = gy + 0.6 * gs, mz = gz + 0.86 * gs;
  const bz = 0.45, by = 0.74, br = 1.3, hit = [0, by, 1.72];
  R.solid(0, D / 2, W + 0.4, D, 3.5); R.solid(0, 1.35, 2.7, 1.5, 0.9, 0, { walk: false });
  R.geo((g) => {
    const ah = H - 0.75, pts = opening('pointed', 2.5, ah, 10, 1.6), hw = W / 2 + 0.2;
    g.m(o.wall || 'dungeons_stone'); g.wallHole(-hw, hw, 0, H, pts, D, {});
    for (const s of [-1, 1]) g.face([s * hw, 0, 0], [s * hw, 0, D], [s * hw, H, D], [s * hw, H, 0], [s, 0, 0]);
    g.m(mat); g.reveal(pts, D, 0, { aoIn: 0.5 }); g.archMould(pts, 'archivolt', 0.28, 0.14, D);
    g.mould(-hw - 0.05, hw + 0.05, H, 'cornice', 0.2, 0.3, D); g.bx(-hw - 0.05, H, 0, hw + 0.05, H + 0.3, D, 'yZ');
    for (const s of [-1, 1]) { g.lathe([[0.14, 0], [0.14, 0.35], [0.1, 0.45], [0.1, ah - 1.75], [0.15, ah - 1.62], [0.15, ah - 1.5], [0, ah - 1.5]], { x: s * 1.62, z: D + 0.1, seg: 10 }); g.lathe([[0.17, H + 0.3], [0.17, H + 0.5], [0.11, H + 0.55], [0.13, H + 0.65], [0, H + 1.4]], { x: s * 1.6, z: D - 0.15, seg: 4, flat: true, phase: PI / 4 }); }
    g.m('dungeons_ashlar').c(0.6, 0.68, 0.68).ao(0.6).moss(0.8); g.fill(pts, 0.02); g.ao(1).moss(0).c(1);
    R.fx.wallStain(0, 1.4, 0.03, 1.6, 2.4, 0.6, [0.05, 0.1, 0.06]);
    g.m(mat).c(0.8); g.archMould(opening('pointed', 2.2, ah - 0.15, 8, 1.45), 'archivoltS', 0.15, 0.12, 0.02); g.c(1);
    // stepped bracket
    g.in(0, gy, 0, -PI / 2, () => g.prism([[0, -0.1], [1.05, -0.1], ...curve(8, (t) => [0.15 + 0.85 * (1 - Math.sin(t * PI / 2)), -0.14 - 1.0 * (1 - Math.cos(t * PI / 2))]), [0, -1.3]], -0.3, 0.3, { bevel: 0.03 }));
    g.bb(0, gy - 0.06, 0.58, 0.95, 0.12, 1.16, 0.03);
    g.moss(0.5).c(0.78, 0.84, 0.82); g.in(0, gy, gz, 0, () => gargoyle(g, gs, mat)); g.moss(0).c(1);
    // half-round trough
    g.m(mat).c(0.7).moss(0.4);
    g.in(0, 0, bz, 0, () => {
      const o2 = { seg: 32, arc: PI, phase: PI };
      g.lathe([[br + 0.22, 0], [br + 0.22, 0.12], [br + 0.14, 0.16], [br - 0.05, 0.16], [br - 0.12, 0.24], [br - 0.12, 0.5], [br - 0.02, 0.62], [br + 0.06, 0.7], [br + 0.08, 0.84], [br + 0.03, 0.88], [br - 0.12, 0.88], [br - 0.15, 0.84]], { ...o2, ao: (t) => 0.8 + t * 0.2 });
      g.m('dungeons_slate').c(0.5, 0.6, 0.6).ao(0.5).lathe([[br - 0.15, 0.84], [br - 0.18, 0.5], [0, 0.45]], o2); g.ao(1).m(mat).c(0.7);
      for (let i = 1; i < 8; i++) { const a = (i / 8) * PI; g.in(Math.cos(a) * (br - 0.12), 0.22, Math.sin(a) * (br - 0.12), PI / 2 - a, () => g.lathe([[0.07, 0], [0.05, 0.05], [0.05, 0.26], [0.08, 0.32]], { seg: 6, arc: PI, phase: PI })); }
      g.c(1).moss(0).m('dungeons_water');
      g.c(0.3, 0.6, 0.7).lathe([[br - 0.15, by], [0, by]], o2); g.c(1);
    }, [1.0, 1, 1.25]);
    g.c(0.5).m('dungeons_slate'); g.ao(0.5).bx(-1.26, 0, 0, 1.26, 0.46, bz, 'yZz'); g.c(1); g.ao(1); g.m('dungeons_water').c(0.2, 0.4, 0.5).hrect(-1.25, 0.05, 1.25, bz, by);
    // jet: several thin strands
    const J = (t, dx = 0, k = 1) => [dx * t, lerp(my, hit[1], t * t) + 0.1 * Math.sin(t * PI) * (1 - t), lerp(mz - 0.08, mz + (hit[2] - mz) * k, Math.sqrt(t))];
    g.m('dungeons_jet').c(0.7, 0.85, 1);
    g.tube(curve(16, (t) => J(t)), (t) => 0.011 + t * 0.005 + 0.002 * Math.sin(t * 30), { seg: 8 });
    g.m('dungeons_ember').c(0.04, 0.07, 0.09).tube(curve(16, (t) => J(t)), (t) => 0.005 + 0.002 * Math.sin(t * 40), { seg: 4 }); g.m('dungeons_jet').c(0.7, 0.85, 1);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; g.tube(curve(12, (t) => { const p = J(t, Math.cos(a) * 0.04, 1 + Math.sin(a) * 0.1); p[0] += Math.sin(t * 11 + i) * 0.006; return p; }), (t) => 0.005 + 0.004 * t, { seg: 4, onRing: (q, t) => q.wind(t * 0.3) }); }
    g.wind(0).c(1);
    g.m('dungeons_pewter').lathe([[0, 0], [0.04, 0], [0.05, 0.1], [0.045, 0.1], [0, 0.02]], { x: 0.95, y: 0.88, z: bz + 1.03, seg: 8 });
  });
    R.sprite('sparkle', 0, by + 0.12, hit[2], 0.2, 0.2, { color: [0.6, 0.8, 1], i: 0.3, always: true });
  R.emit(0, by + 0.03, hit[2], { rate: 30, velocity: [0, 1.0, 0], speed: 0.55, life: 0.5, size: 0.014, sizeEnd: 0.006, color: [0.6, 0.75, 0.85], intensity: 0.35, gravity: 6, drag: 0.2, shape: 'glow', radius: 0.04, maxDistance: 25 });
  for (let i = 0; i < 3; i++) R.mover(0, by + 0.006, hit[2], 0, (g) => g.m('dungeons_ember').c(0.03, 0.05, 0.06).lathe([[0.5, 0], [0.485, 0.002]], { seg: 24 }), (t) => { const k = (t * 0.6 + i / 3) % 1; return { s: [0.06 + k * 0.4, 1, 0.06 + k * 0.4] }; }, { key: 'dg_ripple' });
  const L = R.light(1.6, 3.8, 2.8, { i: o.light || 16, r: 6, color: COLD, mode: 'always', flicker: 0.04, vol: 0.25, dir: [-0.55, -0.45, -0.7], angle: 30, keepR: true });
  R.light(-1.4, 2.4, 2.0, { i: 2, r: 4, color: [0.4, 0.7, 0.8], mode: 'always', flicker: 0.2, vol: 0.1, keepR: true });
  const q = cue(R, 0, by + 0.1, hit[2]);
  let fl = 0;
  R.use(0, 1.2, 1.6, '掬一捧冰泉 Drink icy water', () => { fl = 1; q.sound('splash', 0.6); q.sound('freeze', 0.3); q.burst('splash', [0.6, 0.8, 1], 0.8); q.burst('snow', [0.8, 0.9, 1], 0.5); }, { id: 'fountain', r: 0.9 });
  const b0 = L.i; R.update((dt) => { if (fl > 0) { fl = Math.max(0, fl - dt); L.i = b0 * (1 + fl * 2); } });
}

// ------------------------------------------------------------------ furniture
/** Master's desk, front (toward students) +Z. Top at 0.84. */
export function masterDesk(g, w = 2.6, d = 1.1) {
  const hw = w / 2, hd = d / 2, h = 0.84, m = 'dungeons_blackwood';
  g.m(m);
  g.bmm(-hw - 0.06, h - 0.07, -hd - 0.05, hw + 0.06, h, hd + 0.06, 0.02);
  g.bmm(-hw - 0.02, h - 0.11, -hd - 0.02, hw + 0.02, h - 0.07, hd + 0.03, 0.015);
  g.m('leather_green').c(0.8).bx(-hw + 0.25, h, -hd + 0.12, hw - 0.25, h + 0.004, hd - 0.15, 'y'); g.c(1);
  g.m(m);
  for (const s of [-1, 1]) {
    const cx = s * (hw - 0.35);
    g.bmm(cx - 0.33, 0.1, -hd + 0.03, cx + 0.33, h - 0.1, hd - 0.02, 0.015);
    g.bmm(cx - 0.37, 0, -hd, cx + 0.37, 0.12, hd + 0.02, 0.02, { skip: 'y' });
    for (let i = 0; i < 3; i++) { g.bb(cx, 0.24 + i * 0.2, -hd + 0.02, 0.56, 0.17, 0.03, 0.01); g.m('dungeons_brass').bb(cx, 0.24 + i * 0.2, -hd, 0.12, 0.02, 0.03, 0.005); g.m(m); }
    // claw-ish corner posts
    g.lathe([[0.07, 0], [0.08, 0.08], [0.05, 0.16], [0.065, 0.35], [0.045, 0.6], [0.06, h - 0.11]], { x: s * hw, z: hd, seg: 8 });
  }
  g.bmm(-hw + 0.6, 0.12, hd - 0.1, hw - 0.6, h - 0.1, hd - 0.03, 0.01);
  const n = 5, pw = (w - 0.1) / n;
  for (let i = 0; i < n; i++) {
    const cx = -hw + 0.05 + (i + 0.5) * pw, pts = shift(archPts('gothic', pw - 0.12, 0.5, 5), cx, 0.17);
    g.m('dungeons_wood').prism(pts, hd - 0.03, hd - 0.005, { back: false, bevel: 0.01 });
    g.m(m).archMould(pts, 'archivoltS', 0.035, 0.03, hd - 0.02);
    g.bb(cx - pw / 2, 0.43, hd - 0.01, 0.04, 0.62, 0.05, 0.01);
  }
  g.m('dungeons_brass'); ring(g, 0, 0.4, hd + 0.005, 0.11, 0.012, 16, 4); g.in(0, 0.4, hd, 0, () => glyph(g, 0, 0, 0.07, 0.004, 6, 0.015));
  // gallery along the front edge
  g.m(m); g.bb(0, h + 0.05, hd - 0.02, w - 0.3, 0.1, 0.03, 0.01);
}

/** Tall gothic master's chair facing +Z. */
export function masterChair(g, cloth = 'velvet_green') {
  const m = 'dungeons_blackwood'; g.m(m);
  g.bb(0, 0.42, 0, 0.66, 0.08, 0.6, 0.015); g.bb(0, 0.3, 0.27, 0.6, 0.18, 0.04, 0.01);
  for (const s of [-1, 1]) {
    g.bb(s * 0.31, 0.36, 0.27, 0.08, 0.72, 0.08, 0.012); g.ball(s * 0.31, 0.78, 0.27, 0.05, 8);
    g.bb(s * 0.31, 0.95, -0.28, 0.09, 1.9, 0.09, 0.015);
    g.lathe([[0.06, 1.9], [0.06, 1.95], [0.035, 2.0], [0.05, 2.06], [0, 2.35]], { x: s * 0.31, z: -0.28, seg: 4, flat: true, phase: PI / 4 });
    g.bb(s * 0.32, 0.72, 0, 0.09, 0.05, 0.62, 0.015); g.bb(s * 0.31, 0.2, 0, 0.04, 0.36, 0.5, 0.01);
    for (let i = 0; i < 3; i++) g.cyl(s * 0.31, 0.46, -0.14 + i * 0.14, 0.015, 0.015, 0.25, 5, 0);
  }
  const back = archPts('gothic', 0.56, 1.75, 6).map((p) => [p[0], p[1] + 0.45]);
  g.prism(back, -0.32, -0.26, { bevel: 0.01 });
  g.archMould(back, 'archivoltS', 0.05, 0.04, -0.26);
  g.lathe([[0.04, 2.2], [0.05, 2.26], [0, 2.45]], { z: -0.29, seg: 6 });
  g.m(cloth); g.soft(0, 0.5, 0.02, 0.54, 0.09, 0.52, 0.035, 0.015);
  g.prism(archPts('gothic', 0.4, 1.2, 5).map((p) => [p[0], p[1] + 0.62]), -0.27, -0.235, { bevel: 0.015, back: false });
}

/** Large brass-framed specimen cylinder on a stone pedestal, with a drifting creature inside. */
export function specimenTank(R, x, z, o = {}) {
  const r = o.r || 0.42, h = o.h || 1.5, b = o.b ?? 0.9, col = o.color || [0.45, 0.7, 0.4], kind = o.kind || 'squid';
  R.post(x, z, r + 0.15, b + h, { walk: false });
  R.geo((g) => g.in(x, 0, z, 0, () => {
    g.m(o.stone || 'dungeons_trim');
    g.lathe([[r + 0.2, 0], [r + 0.2, 0.14], [r + 0.1, 0.2], [r * 0.8, 0.28], [r * 0.72, b - 0.25], [r + 0.08, b - 0.1], [r + 0.12, b - 0.06], [r + 0.12, b], [0, b]], { seg: 8, flat: true, phase: PI / 8 });
    g.m('dungeons_brass');
    g.lathe([[r + 0.06, b], [r + 0.06, b + 0.08], [r + 0.01, b + 0.12], [r, b + 0.14]], { seg: 24 });
    g.lathe([[r, b + h - 0.04], [r + 0.06, b + h], [r + 0.06, b + h + 0.08], [r * 0.8, b + h + 0.16], [r * 0.4, b + h + 0.3], [0.06, b + h + 0.36], [0.08, b + h + 0.44], [0, b + h + 0.56]], { seg: 24, crease: 50 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; g.cyl(Math.cos(a) * (r + 0.03), b + 0.1, Math.sin(a) * (r + 0.03), 0.018, 0.018, h - 0.1, 6, 0); }
    g.m('dungeons_litjar'); glowDisc(g, 0, b + 0.13, 0, r * 0.97, 20, mul(col, 0.8), 0.15); g.c(mul(col, 0.25)).disc(0, b + h - 0.03, 0, r * 0.97, 20, -1); g.c(1);
    g.m('dungeons_brine2').c([...mul(col, 0.7), 0.7]).cyl(0, b + 0.12, 0, r, r, h - 0.22, 24, 1); g.c(1);
    g.m('dungeons_glass').cyl(0, b + h - 0.1, 0, r, r, 0.08, 24, 0);
    if (o.pipe) { g.m('dungeons_copper').tube([[0, b + h + 0.5, 0], [0, o.pipe, 0]], 0.035, { seg: 8 }); for (let y = b + h + 1; y < o.pipe; y += 1.2) g.cyl(0, y, 0, 0.05, 0.05, 0.06, 8, 3); }
  }));
  const ph = x + z;
  R.mover(x, b + 0.25, z, 0, (g) => { g.m('dungeons_spec').c(o.flesh || mix(col, [0.6, 0.5, 0.42], 0.6)); SPECIMENS[kind](g, r * 0.85, h - 0.5, g.R); }, (t) => ({ y: Math.sin(t * 0.5 + ph) * 0.06, ry: t * 0.12 + ph, rz: Math.sin(t * 0.37 + ph) * 0.06 }), { key: `dg_tank${kind}${r}${h}` });
  R.sprite('halo', x, b + h / 2, z, r * 2.6, 1, { color: col, i: 0.07, always: true });
  R.sprite('sparkle', x, b + h / 2, z, r * 0.8, 1, { color: col, i: 0.35, always: true });
  if (o.light !== false) R.light(x + (o.lx || 0), b + h * 0.6, z + (o.lz || 0), { i: o.light || 5, r: o.range || 6, color: col, mode: 'always', flicker: 0.04, size: 0.5, vol: 0.4 });
}

/** Copper alembic still on a brick furnace. */
export function alembic(R, x, z, yaw = 0, o = {}) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0.3, 0, 2.0, 1.0, 1.8);
    const col = o.color || BREWS[1];
    R.geo((g) => {
      g.m('dungeons_rubble'); g.lathe([[0.55, 0], [0.55, 0.1], [0.48, 0.14], [0.46, 0.75], [0.52, 0.8], [0.52, 0.88], [0, 0.88]], { x: -0.25, seg: 12 });
      g.m('dungeons_trim').c(0.8); g.in(-0.25, 0, 0, 0, () => { const p = shift(archPts('round', 0.36, 0.42, 6), 0, 0.18); g.m('coals').fill(p, 0.475); g.m('dungeons_iron').archMould(p, 'archivoltS', 0.06, 0.06, 0.45); for (let i = -1; i <= 1; i++) g.bx(i * 0.09 - 0.012, 0.18, 0.48, i * 0.09 + 0.012, 0.55, 0.5); });
      g.c(1).m('dungeons_copper');
      g.lathe([[0.3, 0.88], [0.42, 1.0], [0.46, 1.18], [0.4, 1.38], [0.22, 1.52], [0.14, 1.6], [0.16, 1.64], [0.24, 1.78], [0.22, 1.92], [0.1, 2.05], [0.05, 2.2], [0, 2.24]], { x: -0.25, seg: 20, smooth: true });
      g.m('dungeons_brass').torus(-0.25, 1.18, 0, 0.46, 0.015, 20, 4); g.torus(-0.25, 1.62, 0, 0.16, 0.02, 14, 4);
      g.m('dungeons_copper'); limb(g, [[-0.25, 2.15, 0], [-0.1, 2.3, 0], [0.3, 2.15, 0], [0.75, 1.75, 0], [0.85, 1.55, 0]], 0.05, 0.025, 8, 4);
      g.tube(curve(60, (t) => [0.85 + Math.cos(t * TAU * 6) * 0.16 * Math.min(1, t * 8), 1.55 - t * 0.6, Math.sin(t * TAU * 6) * 0.16 * Math.min(1, t * 8)]), 0.022, { seg: 6 });
      limb(g, [[1.01, 0.95, 0], [1.05, 0.85, 0.1], [1.0, 0.72, 0.2]], 0.02, 0.015, 6, 2);
      // condenser stand
      g.m('dungeons_iron'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([0.85 + Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25], [0.85 + Math.cos(a) * 0.2, 1.6, Math.sin(a) * 0.2], 0.015, 0.015, 5); }
      for (const y of [0.3, 1.0, 1.5]) g.torus(0.85, y, 0, 0.22, 0.012, 14, 3);
      g.cyl(0.85, 0.3, 0, 0.3, 0.3, 0.03, 12, 3);
      g.m('dungeons_litjar').c(col).lathe([[0, 0.33], [0.1, 0.34], [0.14, 0.44], [0.12, 0.52], [0, 0.52]], { x: 1.0, z: 0.2, seg: 12, smooth: true }); g.c(1);
      g.m('dungeons_glass').lathe([[0.1, 0.33], [0.15, 0.44], [0.11, 0.56], [0.04, 0.62], [0.04, 0.7]], { x: 1.0, z: 0.2, seg: 12, smooth: true });
      // gauge
      g.m('dungeons_brass').rod([-0.25, 1.3, 0.4], [-0.25, 1.3, 0.52], 0.02, 0.02, 6); g.in(-0.25, 1.3, 0.52, [PI / 2, 0, 0], () => { g.cyl(0, 0, 0, 0.08, 0.08, 0.03, 12, 3); g.m('parchment').disc(0, 0.032, 0, 0.065, 12); });
    });
    R.sprite('fire', -0.25, 0.2, 0.5, 0.14, 0.28, { always: true, i: 0.8 });
    R.sprite('steam', -0.1, 2.25, 0, 0.25, 1.2, { color: [0.7, 0.7, 0.7], i: 0.12, a: 0.3, always: true });
    if (o.light !== false) R.light(0.3, 1.6, 1.4, { i: o.light || 6, r: 7, color: mix(col, [1, 0.5, 0.2], 0.5), mode: 'always', flicker: 0.15, vol: 0.3 });
  });
}

/** Student store cupboard with doors that swing open. Wall frame. */
export function storeCupboard(R, o = {}) {
  const w = o.w || 2.4, h = 2.7, d = 0.7, m = 'dungeons_wood', rnd = R.sub('cupboard' + (o.id || ''));
  R.solid(0, d / 2, w, d, h);
  const ys = [0.5, 1.0, 1.5, 2.0];
  R.geo((g) => {
    g.m(m).c(0.6).vrect(-w / 2, 0, w / 2, h, 0.04); g.c(1);
    for (const s of [-1, 1]) { g.bmm(s * w / 2 - 0.06, 0, 0, s * w / 2 + 0.06, h, d, 0.015); g.lathe([[0.07, h + 0.2], [0.04, h + 0.3], [0.06, h + 0.36], [0, h + 0.6]], { x: s * w / 2, z: d - 0.05, seg: 6 }); }
    g.bmm(-w / 2 - 0.08, 0, 0, w / 2 + 0.08, 0.5, d + 0.02, 0.02, { skip: 'y' });
    for (let i = 0; i < 4; i++) { const x = -w / 2 + (i + 0.5) * (w / 4); g.bb(x, 0.27, d + 0.03, w / 4 - 0.1, 0.3, 0.03, 0.01); }
    g.m('dungeons_brass'); for (let i = 0; i < 4; i++) g.ball(-w / 2 + (i + 0.5) * (w / 4), 0.27, d + 0.06, 0.025, 6);
    g.m(m); for (const y of ys.slice(1)) g.bx(-w / 2, y - 0.04, 0.04, w / 2, y, d - 0.08, 'z');
    g.bmm(-w / 2, h - 0.15, 0, w / 2, h, d, 0.01);
    g.mould(-w / 2 - 0.12, w / 2 + 0.12, h, 'cornice', 0.14, 0.2, d); g.bx(-w / 2 - 0.12, h, 0, w / 2 + 0.12, h + 0.2, d, 'yZ');
    g.prism([[-0.7, h + 0.2], [0.7, h + 0.2], [0, h + 0.65]], d - 0.08, d, { bevel: 0.02 });
    g.m('dungeons_brass'); ring(g, 0, h + 0.36, d + 0.01, 0.1, 0.015, 14, 4);
  });
  ys.forEach((y, i) => jarRow(R, rnd, -w / 2 + 0.08, w / 2 - 0.08, y, d * 0.5, 0.42, { fine: 0.25, glow: 0.3, gap: 0.03 }));
  const st = R.state('cup' + (o.id || ''), { open: o.open ?? true });
  const q = cue(R, 0, 1.4, d), dw = w / 2 - 0.06, dh = h - 0.65;
  const leaf = (s) => (g) => {
    const X = (v) => -s * v; // leaf extends from hinge toward centre
    const B = (a, b, y0, y1, z0, z1, r = 0.01) => g.bmm(Math.min(X(a), X(b)), y0, z0, Math.max(X(a), X(b)), y1, z1, r);
    g.m(m); B(0, 0.1, 0, dh, -0.025, 0.025); B(dw - 0.1, dw, 0, dh, -0.025, 0.025); B(0, dw, 0, 0.12, -0.025, 0.025); B(0, dw, dh - 0.12, dh, -0.025, 0.025); B(0, dw, 0.7, 0.8, -0.025, 0.025);
    g.c(0.8); B(0.1, dw - 0.1, 0.12, 0.7, -0.012, 0.012); g.c(1); B(0.2, dw - 0.2, 0.22, 0.6, 0.0, 0.025);
    g.m('dungeons_iron'); // lattice upper panel
    for (let i = 1; i < 6; i++) { const x = X(0.1 + ((dw - 0.2) * i) / 6); g.bx(x - 0.008, 0.8, -0.008, x + 0.008, dh - 0.12, 0.008); }
    for (let j = 1; j < 7; j++) { const y = 0.8 + ((dh - 0.92) * j) / 7; g.bx(Math.min(X(0.1), X(dw - 0.1)), y - 0.008, -0.008, Math.max(X(0.1), X(dw - 0.1)), y + 0.008, 0.008); }
    for (const y of [0.3, dh - 0.3]) B(0, 0.4, y - 0.03, y + 0.03, 0.025, 0.035, 0.003);
    g.m('dungeons_brass'); ring(g, X(dw - 0.06), 0.75, 0.05, 0.04, 0.008, 10, 3);
  };
  for (const s of [-1, 1]) R.mover(s * dw, 0.5, d, 0, leaf(s), (t, dt, mm) => ({ ry: s * 1.9 * follow(mm, st.open ? 1 : 0, dt, 1.2) }), { pad: 1.5, ...(s < 0 ? {} : {}) });
  R.use(0, 1.3, d + 0.2, '开关储物柜 Open / close cupboard', () => { st.open = !st.open; q.sound('creak', 0.6); }, { id: 'cup' + (o.id || ''), state: st, r: 1.0, kind: 'container' });
}

/** Raised stone platform with moulded nosing and steps on the +Z side. */
export function stoneDais(R, x0, x1, z0, z1, h, o = {}) {
  R.floor(x0, z0, x1, z1, h, { th: h });
  const n = Math.max(1, Math.round(h / 0.17)), run = 0.36, runs = o.steps || [[o.sx0 ?? x0, o.sx1 ?? x1]];
  if (n > 1) for (const [sx0, sx1] of runs) R.ramp([(sx0 + sx1) / 2, 0, z1 + run * (n - 1) + 0.15], [(sx0 + sx1) / 2, h, z1 - 0.05], sx1 - sx0);
  R.geo((g, rnd) => {
    g.m(o.side || 'dungeons_ashlar').bx(x0, 0, z0, x1, h - 0.08, z1 - 0.03, 'yYz');
    g.m(o.floor || 'dungeons_floor').hrect(x0, z0, x1, z1 - 0.3, h);
    g.m(o.trim || 'dungeons_trim');
    const k = Math.ceil((x1 - x0) / 1.1);
    for (let i = 0; i < k; i++) { g.jit(0.18); g.bmm(lerp(x0, x1, i / k) + 0.004, h - 0.1, z1 - 0.32, lerp(x0, x1, (i + 1) / k) - 0.004, h + 0.002, z1 + 0.03, 0.02); }
    for (const [sx0, sx1] of runs) for (let i = 1; i < n; i++) {
      const y = h - (i * h) / n, za = z1 + (i - 1) * run, kk = Math.ceil((sx1 - sx0) / 1.3);
      for (let j = 0; j < kk; j++) { g.jit(0.2); g.wear(0.3); g.bmm(lerp(sx0, sx1, j / kk) + 0.004 - (j ? 0 : 0), 0, za - 0.05, lerp(sx0, sx1, (j + 1) / kk) - 0.004, y, za + run, 0.025, { skip: 'y' }); }
      g.wear(0);
    }
    g.c(1);
    void rnd;
  });
  return z1 + run * (n - 1);
}

/** Hanging herb-drying rack. */
export function herbRack(R, x, y, z, len, yaw, rnd, n = 7) {
  R.at(x, 0, z, yaw, () => {
    const p = R.P(0, 0, 0), top = R.ceilAt(p[0], p[2]);
    R.geo((g) => { g.m('dungeons_wood'); for (const s of [-0.25, 0.25]) g.bb(0, y, s, len, 0.06, 0.06, 0.01); for (let i = 0; i <= 4; i++) g.bb(lerp(-len / 2 + 0.1, len / 2 - 0.1, i / 4), y + 0.04, 0, 0.05, 0.04, 0.7, 0.008); g.m('dungeons_iron'); for (const s of [-1, 1]) { const q = R.P(s * len * 0.4, 0, 0); hangRod(g, s * len * 0.4, y, 0, Math.max(top, R.ceilAt(q[0], q[2])) + 0.2, 0.8); } });
    for (let i = 0; i < n; i++) R.prop('dg_herbs', lerp(-len / 2 + 0.2, len / 2 - 0.2, i / (n - 1)) + (rnd() - 0.5) * 0.1, y, i % 2 ? 0.25 : -0.25, rnd() * 6, { s: 0.9 + rnd() * 0.5, tint: rnd.pick([[0.35, 0.4, 0.2], [0.5, 0.42, 0.25], [0.4, 0.3, 0.2], [0.3, 0.36, 0.25], [0.45, 0.25, 0.18]]) });
  });
}

/** Suspended skeleton of a great serpent / sea beast along local X. */
export function beastSkeleton(g, L = 7, y = 0, o = {}) {
  g.m(o.mat || 'dungeons_oldbone');
  const S = (t) => [lerp(-L / 2, L / 2, t), y + Math.sin(t * 5.5) * 0.35 - t * 0.3, Math.sin(t * 7) * 0.6 * (0.3 + t)];
  const N = 46;
  for (let i = 0; i < N; i++) {
    const t = i / N, a = S(t), b = S(t + 1 / N), r = 0.11 * Math.sin(Math.min(1, 0.25 + t) * PI) + 0.025;
    g.along(a, b, (l) => { g.lathe([[r * 0.6, 0], [r, l * 0.2], [r * 0.7, l * 0.5], [r, l * 0.8], [r * 0.6, l * 0.9]], { seg: 6 }); });
    g.rod(a, [a[0] + 0.05, a[1] + r * 2.6, a[2]], r * 0.35, 0.006, 4, false);
    if (t > 0.08 && t < 0.62 && i % 2 === 0) {
      const k = Math.sin(((t - 0.08) / 0.54) * PI) * 0.8 + 0.25, dir = v3.norm(v3.sub(b, a)), sd = v3.norm(v3.cross(dir, [0, 1, 0]));
      for (const s of [-1, 1]) g.tube(curve(7, (u) => { const an = u * 2.5; return [a[0] + sd[0] * s * Math.sin(an) * 0.55 * k + dir[0] * u * 0.15, a[1] - (1 - Math.cos(an)) * 0.6 * k, a[2] + sd[2] * s * Math.sin(an) * 0.55 * k + dir[2] * u * 0.15]; }), (u) => 0.036 * (1 - u * 0.7) * (0.6 + k * 0.5), { seg: 4 });
    }
  }
  const h = S(0);
  g.in(h[0], h[1], h[2], -PI / 2, () => g.in(0, 0, 0, [0.25, 0, 0], () => {
    ell(g, 0, 0.05, 0.2, 0.24, 0.18, 0.3, 10); ell(g, 0, 0.0, 0.65, 0.14, 0.09, 0.42, 10);
    for (const s of [-1, 1]) {
      limb(g, [[s * 0.2, -0.08, 0.1], [s * 0.2, -0.35, 0.5], [s * 0.06, -0.42, 0.98]], 0.045, 0.03, 6, 3);
      limb(g, [[s * 0.14, 0.16, 0.1], [s * 0.3, 0.4, -0.2], [s * 0.32, 0.5, -0.55]], 0.06, 0.008, 6, 3);
      for (let i = 0; i < 7; i++) { const z = 0.4 + i * 0.09, x = s * lerp(0.15, 0.07, i / 6); g.cyl(x, -0.2 + (i % 2) * 0.04, z, 0, 0.018, 0.14, 4, 0); }
      g.m('black'); ell(g, s * 0.19, 0.08, 0.32, 0.07, 0.07, 0.09, 6); g.m(o.mat || 'dungeons_oldbone');
    }
  }));
  return S;
}
void steps; void flameAt; void clamp; void smooth; void offset2; void BRINES; void BOTTLES; void TOMES; void CANDLE; void mul; void topAt; void halfAt; void stroke; void circ; void recolor; void bars; void put; void specimenJar; void JARS; void skullGeo; void boneGeo; void ladleGeo; void jarTint; void dcandles; void voussoirs; void brew;
