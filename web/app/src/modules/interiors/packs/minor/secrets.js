// The disused classroom of the mirror and the trapdoor room.
import { column, cobwebs } from '../../lib.js';
import { PI, HP, TAU, lerp, clamp, curve, smooth, bez, opening, shift, offset2, archPts, sides, uOf, wallMap, stampAt, CANDLE, TORCH, MOON, GHOSTC, mul, ringV, circ, band, discZ, annulusY, starRelief, ell, boss, limb, spindle, turned, finial, scroll, leaf, rosette, pinnacle, fbox, panel, frameRect, timber, brace, bar2, chain, blobPoly, fanY, fanZ, topAt, halfAt, fxAt, lines, eased, moverK, spriteI, spriteMove, motes, pooled, cloth, swag, tassel, zAxis, xAxis, sheet, bookStack, OLDSPINES, v3, rng, smoothstep, stroke } from './common.js';
import { shell, vaultPlan, even, drawVault, respond, vaultCorbel, timberCeiling, wainscotAll, doorSurrounds, windowSurrounds, windowLight, eachWall, course, skirting, foil, blindArch, rug, runner } from './arch.js';
import { cresset, corona, blackboard, candleGroup, bookcase, framed, chart, hangingLamp, torchere, tapestry, candelabrum, waxG } from './fittings.js';
import { dustSheet, chairG, deskG, tableG, benchG, loft } from './props.js';
import { art, artQuad, MIRROR, ABYSS, needArt } from './shader.js';

/** Fallen plaster, cracks and damp along the walls. */
function decay(R, n) {
  eachWall(R, (g, map, w) => {
    const rnd = g.R, cnt = Math.round((n * w.len) / 15);
    for (let i = 0; i < cnt; i++) {
      const u = (rnd() - 0.5) * (w.len - 2);
      if (map.free(u, 0.8, 2.5, 5, { m: 0 })) R.fx.wallStain(u, 3.7 + rnd() * 0.6, 0.012, 1.2 + rnd() * 1.6, 2 + rnd() * 1.5, 0.4);
      if (!map.free(u, 0.6, 0, 1, { m: 0.2 })) continue;
      // crumbs of plaster at the foot of the wall
      for (let k = 0; k < 14; k++) {
        const s = 0.02 + rnd() * rnd() * 0.09, x = u + (rnd() - 0.5) * 1.6, z = 0.12 + rnd() * rnd() * 0.9;
        g.m(k % 4 ? 'minor_plaster' : 'minor_rubble').c(0.55 + rnd() * 0.2);
        g.in(x, 0, z, [rnd() * 0.4, rnd() * 3, rnd() * 0.4], () => g.slab([[-s, -s * 0.6], [s * 0.8, -s * 0.8], [s, s * 0.3], [-s * 0.3, s * 0.8]], 0, s * 0.35));
      }
      g.c(1);
      R.fx.stain(u, 0, 0.5, 1.1, 0.35);
    }

  });
}
/** Faint cobwebs tucked into real corners. */
function webs(R, list, a = 0.08) { if (R.dry) return; for (const [c, u, v, r] of list) R.fx.web(c, u, v, r, a); }

// ====================================================================== the mirror
function mirrorFrame(g) {
  const { hw, h } = MIRROR, y0 = 0.42, G = 'minor_oldgilt';
  const pts = shift(archPts('gothic', hw * 2, h, 14, { rise: 1.15 }), 0, y0), sp = pts[1][1];
  // backing
  g.m('minor_oakd'); g.prism(offset2(pts, 0.2), -0.12, -0.02);
  g.m(G);
  g.band(pts, offset2(pts, 0.3), -0.1, 0.06);
  g.archMould(pts, [[0, -0.02], [0, 0.04], [0.025, 0.075], [0.05, 0.07], [0.065, 0.04], [0.215, 0.04], [0.23, 0.09], [0.27, 0.12], [0.3, 0.09], [0.32, 0]], 0.32, 0.12, 0.06);
  // inscribed band running up the left jamb, over the arch and down the right
  const a = offset2(pts, 0.068), b = offset2(pts, 0.212);
  const start = 1.75, path = [], pathB = [];
  const push = (p, q) => { path.push(p); pathB.push(q); };
  push([a[0][0], y0 + start], [b[0][0], y0 + start]);
  for (let i = 1; i < a.length - 1; i++) push(a[i], b[i]);
  push([a[a.length - 1][0], y0 + start], [b[b.length - 1][0], y0 + start]);
  const acc = [0]; for (let i = 1; i < path.length; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const tot = acc[acc.length - 1];
  art(g, 'inscript'); g.c(0.5, 0.44, 0.34);
  for (let i = 0; i < path.length - 1; i++) { const u0 = acc[i] / tot, u1 = acc[i + 1] / tot; g.face([...path[i], 0.106], [...path[i + 1], 0.106], [...pathB[i + 1], 0.106], [...pathB[i], 0.106], [0, 0, 1], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]); }
  g.c(1).m(G);
  for (const s of [-1, 1]) for (let y = y0 + 0.12; y < y0 + start - 0.05; y += 0.16) { g.in(s * (hw + 0.14), y, 0.1, 0, () => rosette(g, 0, 0, 0, 0.065, 6), [1, 1, 1.2]); }
  // beading
  g.m('minor_gilt').c(0.7, 0.65, 0.6);
  { const o2 = offset2(pts, 0.27); for (let i = 1; i < pts.length - 1; i += 1) { const p = o2[i]; boss(g, p[0], p[1], 0.175, 0.022, 0.022, 0.02, 6); } for (const s of [-1, 1]) for (let y = y0 + 0.35; y < sp; y += 0.12) boss(g, s * (hw + 0.27), y, 0.175, 0.02, 0.02, 0.018, 6); } g.c(1);
  // base rail and clawed feet
  g.m(G);
  g.bmm(-hw - 0.42, y0 - 0.2, -0.16, hw + 0.42, y0 + 0.02, 0.2, 0.03);
  for (let i = -6; i <= 6; i++) starRelief(g, i * 0.2, y0 - 0.1, 0.2, 0.065, 4, 0.5, 0.03, 0);
  g.m(G); g.mould(-hw - 0.42, hw + 0.42, y0 - 0.02, 'torus', 0.05, 0.06, 0.19);
  for (let i = -3; i <= 3; i++) turned(g, i * 0.26, y0 - 0.34 + Math.abs(i) * 0.03, 0.05, 0.15 - Math.abs(i) * 0.03, 0.05, 'drop', 8);
  for (const s of [-1, 1]) {
    const x = s * (hw + 0.16);
    // clustered side columns
    g.m(G);
    g.blk(x, y0, 0.1, 0.4, 0.25, 0.36, 0.03);
    for (const o of [-0.09, 0.09]) { g.lathe(curve(16, (t) => [0.05 + 0.008 * Math.sin(t * 60), t * (sp - y0 - 0.5)]), { x: x + s * 0.2 + o * 0.6, y: y0 + 0.25, z: 0.16, seg: 10, rmod: (t, v) => 1 + 0.18 * Math.sin(t * TAU * 3 + v * 40) }); }
    g.blk(x + s * 0.2, y0, 0.14, 0.3, 0.25, 0.3, 0.03); g.blk(x + s * 0.2, sp - 0.27, 0.14, 0.32, 0.14, 0.32, 0.03);
    for (let i = -1; i <= 1; i++) leaf(g, x + s * 0.2 + i * 0.08, sp - 0.45, 0.22, HP, 0.2, 0.05, 0.06, 3);
    pinnacle(g, x + s * 0.2, sp - 0.13, 0.14, 1.1, 0.16);
    // outer buttress of scrolls and acanthus
    const X = x + s * 0.33;
    limb(g, [[X, y0 + 0.05, 0.1], [X + s * 0.3, y0 + 0.2, 0.1], [X + s * 0.32, y0 + 0.6, 0.1], [X + s * 0.12, y0 + 1.0, 0.1], [X + s * 0.1, y0 + 1.4, 0.1], [X + s * 0.2, sp - 0.62, 0.1]], 0.05, 0.03, 8, 5);
    scroll(g, X + s * 0.2, y0 + 0.3, 0.13, 0.13, 0.035, -HP, s, 1.5, 6);
    scroll(g, X + s * 0.13, sp - 0.55, 0.12, 0.1, 0.028, s > 0 ? 0 : PI, s, 1.4, 6);
    scroll(g, X + s * 0.2, y0 + 1.2, 0.12, 0.08, 0.022, s > 0 ? PI : 0, -s, 1.3, 5);
    for (let i = 0; i < 7; i++) { const t = i / 6, yy = y0 + 0.45 + t * 1.2, xx = X + s * lerp(0.3, 0.1, Math.min(1, t * 1.6)), an = 1.1 - (i % 2) * 0.5; leaf(g, xx, yy, 0.13, s > 0 ? an : PI - an, 0.3 - t * 0.1, 0.07, 0.07, 5); }
    g.prism([[X, y0], [X + s * 0.36, y0], [X + s * 0.3, y0 + 0.12], [X, y0 + 0.5]], 0.02, 0.08, { bevel: 0.015 });
    rosette(g, x + s * 0.2, y0 + 0.125, 0.29, 0.09, 8);
    // clawed foot
    g.in(x, 0, 0.02, () => {
      g.lathe([[0.1, 0.08], [0.17, 0.15], [0.15, y0 - 0.18]], { seg: 14, smooth: true });
      for (const d of [-1, 0, 1]) { const ex = d * 0.22, ez = 0.46 - Math.abs(d) * 0.1; limb(g, [[d * 0.05, 0.17, 0.05], [ex * 0.65, 0.2, ez * 0.6], [ex, 0.08, ez]], 0.07, 0.045, 8, 4); ell(g, ex * 0.68, 0.2, ez * 0.62, 0.065, 0.06, 0.065, 8); limb(g, [[ex, 0.09, ez], [ex * 1.1, 0.08, ez + 0.08], [ex * 1.18, 0.0, ez + 0.14]], 0.035, 0.004, 6); }
      limb(g, [[0, 0.16, -0.05], [0, 0.14, -0.3], [0, 0.04, -0.45]], 0.07, 0.04, 8);
      g.ball(0, 0.1, 0.16, 0.11, 12);
    });
  }
  // crockets along the arch
  const out = offset2(pts, 0.31), mid = (pts.length - 1) / 2;
  for (let i = 3; i < pts.length - 3; i += 2) { if (Math.abs(i - mid) < 3) continue; const p = out[i], q = out[i + 1], ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + HP; leaf(g, p[0], p[1], 0.05, ang + (i < mid ? -0.6 : 0.6), 0.22, 0.07, 0.07, 4); }
  // crest
  const top = y0 + h + 0.2;
  g.in(0, top, 0.06, 0, () => {
    for (let i = 0; i <= 10; i++) { const an = 0.15 + (i / 10) * (PI - 0.3); leaf(g, 0, 0, 0, an, 0.5 - Math.abs(i - 5) * 0.03, 0.08, 0.1, 4); }
    boss(g, 0, 0.02, 0.08, 0.17, 0.2, 0.1, 14);
    for (const s of [-1, 1]) { limb(g, [[s * 0.1, -0.05, 0.05], [s * 0.4, 0.15, 0.05], [s * 0.6, -0.1, 0.05], [s * 0.85, -0.25, 0.05]], 0.045, 0.025, 6, 4); scroll(g, s * 0.88, -0.15, 0.06, 0.11, 0.03, -HP, s, 1.4, 5); scroll(g, s * 0.35, 0.02, 0.1, 0.09, 0.025, 0, -s, 1.3, 5); }
    finial(g, 0, 0.4, 0, 0.42, 0.07, 8);
    g.m('minor_gem').c(0.5, 0.65, 1.0); boss(g, 0, 0.02, 0.17, 0.08, 0.1, 0.05, 10); g.c(1);
  }, 0.8);
  // rear struts
  g.m('minor_oakd'); for (const s of [-1, 1]) { g.bar([s * 0.8, 2.2, -0.12], [s * 0.9, 0, -0.9], 0.08, 0.08); g.bar([s * 0.9, 0.05, -0.95], [s * 0.9, 0.3, -0.1], 0.08, 0.08); }
}

/** A heap of cloth lying on the floor. */
function heap(g, x, z, rx, rz, hgt, seed, yaw = 0) {
  const r = rng(seed), p = [r() * 6, r() * 6, r() * 6, r() * 6];
  const F = (u, v) => Math.sin(u * 13 + v * 4 + p[0]) * 0.5 + Math.sin(v * 11 - u * 6 + p[1]) * 0.35 + Math.sin((u + v) * 23 + p[2]) * 0.15;
  g.in(x, 0, z, yaw, () => g.surf(28, 22, (u, v) => {
    const a = u * 2 - 1, b = v * 2 - 1, l = Math.hypot(a, b) || 1, k = lerp(1, Math.max(Math.abs(a), Math.abs(b)) / l, 0.8) * (1 + 0.15 * Math.sin(Math.atan2(b, a) * 3 + p[3]));
    const d = Math.min(1, Math.max(Math.abs(a), Math.abs(b))), m = Math.pow(1 - d, 1.3);
    const ridge = Math.abs(F(u, v));
    return [a * k * rx, 0.012 + hgt * m * (0.55 + 0.7 * ridge) + 0.03 * ridge * Math.min(1, m * 4), b * k * rz];
  }, { facing: [0, 1, 0], ao: (u, v) => 0.6 + 0.4 * Math.min(1, Math.abs(F(u, v)) * 1.6) }));
}

function erised(R) {
  const S = sides(R);
  const win = R.windows[0];
  const beams = [-8.2, -4.9, 1.7, 5.0, 8.3];
  timberCeiling(R, { pos: beams, bw: 0.32, bd: 0.42, mat: 'minor_dustwood', boards: 'planks_grey', tint: [0.6, 0.58, 0.55], brace: 1.1, corbel: 'minor_dtrim', purlins: 2 });
  doorSurrounds(R, { mat: 'minor_dtrim', mw: 0.24, cols: false });
  windowSurrounds(R, { mat: 'minor_dtrim', mw: 0.24, extra: (g, w, O) => {
    // tattered hangings
    const top = Math.min(R.h - 0.3, w.sill + O.h - 0.1);
    g.m('minor_iron').rod([-O.w / 2 - 0.8, top, 0.25], [O.w / 2 + 0.8, top, 0.25], 0.02, 0.02, 6);
    for (const s of [-1, 1]) g.rod([s * (O.w / 2 + 0.6), top, 0], [s * (O.w / 2 + 0.6), top, 0.25], 0.015, 0.015, 4, false);
    g.m('minor_cloth').c(0.13, 0.1, 0.1);
    cloth(g, -O.w / 2 - 0.75, -O.w / 2 + 0.15, 0.3, top, 0.25, { amp: 0.07, twoSided: true, hem: (u) => 0.5 * Math.abs(Math.sin(u * 7)) + u * 0.8, nv: 8 });
    cloth(g, O.w / 2 - 0.1, O.w / 2 + 0.75, 1.6, top, 0.25, { amp: 0.07, twoSided: true, hem: (u) => 0.9 * Math.abs(Math.sin(u * 5 + 1)) + (1 - u) * 0.6, nv: 8, ph: 3 });
    g.c(1);
  } });
  if (win) wallMap(R, S.w).take(win.u - 2.2, win.u + 2.2, 0, 6);

  // ---- the mirror
  const mx = -1.6, mz = 4.6, myaw = PI + 0.28;
  R.at(mx, 0, mz, myaw, () => {
    R.solid(0, -0.2, 3.8, 1.3, 4.5, 0, { walk: false, shadow: 0.6 });
    R.reserve(0, 3, 5, 6);
    R.geo((g) => {
      mirrorFrame(g);
      // dust sheet slipped to the floor beside the foot
      g.m('minor_sheet').c(0.7); heap(g, 2.75, 0.1, 0.75, 0.55, 0.16, 11, 0.5);
      g.c(1);
      rug(g, -0.2, 3.2, 2.2, 3.0, 0.08, 'minor_rug', { tint: [0.3, 0.3, 0.3] });
    });
    const st = R.state('mirror', { on: false }), fx = fxAt(R, 0, 2, 0.5);
    // light spilling out of the glass onto the floor, aimed away from the frame
    const L = R.light(0, 2.4, 0.5, { i: 5, r: 8, color: [0.62, 0.72, 1.0], mode: 'always', flicker: 0.03, size: 1.5, vol: 0.15, dir: [0, -0.5, 1], angle: 60 });
    const L2 = R.light(0, 2.2, 0.5, { i: 8, r: 8, color: [1, 0.72, 0.45], mode: 'always', flicker: 0.04, size: 1.5, vol: 0.2, dir: [0, -0.5, 1], angle: 60 }); L2.on = st.on ? 1 : 0;
    const sp = R.sprite('sparkle', 0, 2.0, 0.3, 1.0, 2.6, { color: [1, 0.85, 0.6], i: st.on ? 0.1 : 0.02, always: true });
    const halo = R.sprite('halo', 0, 2.2, 0.5, 2.4, 2.6, { color: [0.6, 0.7, 1], i: 0.012, always: true });
    R.mover(0, 0.42, 0, 0, (g) => { needArt('vision'); g.m('minor_mirror'); g.fill(archPts('gothic', MIRROR.hw * 2, MIRROR.h, 14, { rise: 1.15 }), 0.0, 1, (p) => p); }, (t, dt, m) => {
      const k = eased(m, st.on ? 1 : 0, dt, 0.35); moverK(m, k);
      L.on = 1 - k * 0.5; L2.on = k; spriteI(R.W, sp, 0.02 + k * 0.08); spriteI(R.W, halo, 0.012 + k * 0.02);
      return null;
    }, { key: 'minor_mirrorglass' });
    R.use(0, 1.8, 0.3, '凝视魔镜 Gaze into the mirror', (c, s) => {
      st.on = !st.on;
      if (st.on) { fx.sound('magic_chime', 0.5, 0.7); fx.burst('magic', [1, 0.85, 0.6], 1.2); lines(fx, s, [['镜框上刻着：“我所显现的不是你的脸，而是你内心的渴望。”', 'Carved round the frame: "I show not your face but your heart\'s desire."'], ['迷雾散开，你最想见的人正站在你身后微笑。', 'The mist parts, and those you most long to see stand smiling behind you.']]); }
      else { fx.sound('whoosh', 0.3); fx.say('你移开了目光。在梦里流连太久，人会忘了怎样生活。', 'You turn away. Those who linger too long in dreams forget how to live.'); }
    }, { id: 'mirror', r: 1.4 });
    R.emit(0, 2, 0.8, { rate: 3, box: [2, 3, 1], velocity: [0, 0.08, 0], speed: 0.05, life: 6, size: 0.015, sizeEnd: 0.008, color: [0.8, 0.85, 1], alpha: 0.5, alphaEnd: 0, intensity: 0.5, turbulence: 0.2, shape: 'glow', fadeIn: 0.3, maxDistance: 25 });
    // a single chair left facing the glass, a forgotten blanket and a cushion
    R.prop('minor_chair_old', -1.0, 0.016, 2.9, PI - 0.5);
    R.seat(-1.0, 2.9, PI - 0.5, 'chair');
    R.geo(() => { const g = R.d; g.m('minor_cloth').c(0.12, 0.07, 0.06); g.in(0.5, 0.016, 3.6, () => heap(g, 0, 0, 0.5, 0.4, 0.12, 5, 0.4)); g.c(1); });
    candleGroup(R, -2.3, 0, 1.3, { n: 5, s: 1.3, light: 1.6, r: 5, always: true });
    candleGroup(R, 2.3, 0, 1.4, { n: 3, s: 1.1, always: true, lit: false });
    // key light grazing the gilt from the window side
    R.light(3.6, 4.4, 2.6, { i: 5, r: 9, color: [0.62, 0.72, 1.0], mode: 'always', dir: [-3.6, -2.2, -2.6], angle: 32, size: 1.0, flicker: 0, vol: 0.2 });
  });

  // moonlight slanting across the boards toward the mirror
  if (win) R.onWall(win, () => {
    const cy = win.sill + win.h / 2, dir = [-5.2, -cy, 9.5];
    R.light(0, 4.0, 0.8, { mode: 'night', i: 70, r: 20, color: MOON, dir: [-0.55, -0.36, 1], angle: 24, size: 1, flicker: 0, vol: 0.7, keepR: true });
    R.light(0, 3.2, 2.0, { mode: 'day', i: 22, r: 14, size: 2, flicker: 0, vol: 0.5 });
    R.light(0, 3.0, 3.5, { mode: 'always', i: 2.5, r: 10, color: [0.5, 0.6, 1], size: 2, flicker: 0, vol: 0.1 });
    if (!R.dry) {
      R.fx.shaft([0, cy, 0], [win.w * 0.42, 0, 0], [0, win.h * 0.42, 0], dir, { out: [0, -1], a: 0.5, layers: 6 });
      R.fx.shaft([0, cy, 0], [win.w * 0.4, 0, 0], [0, win.h * 0.4, 0], dir, { kind: 'beam', color: [0.5, 0.62, 1], a: 0.35, layers: 6, minK: 1 });
    }
    motes(R, -2.5, 2, 4.5, [5, 3, 7], { rate: 10, color: [0.75, 0.82, 1], i: 0.4 });
  });

  // ---- abandoned teaching wall (east)
  const E = wallMap(R, S.e);
  S.e.at(0, () => {
    R.floor(-3.5, 0, 3.5, 2.2, 0.2, { th: 0.2 });
    R.geo((g, r) => {
      g.m('minor_dustwood').bmm(-3.5, 0, 0, 3.5, 0.2, 2.2, 0.02, { skip: 'y' });
      blackboard(g, 'board_old', 0, 2.3, 4.2, { mat: 'minor_dustwood' });
      g.in(-1.2, 0.2, 1.2, 0.15, () => { tableG(g, 1.8, 0.8, 0.8, 'minor_dustwood', { drawers: 2 }); bookStack(g, 0.65, 0.8, -0.15, 5, 1.1, r, OLDSPINES); for (let i = 0; i < 5; i++) sheet(g, (r() - 0.5) * 1.2, 0.803 + i * 0.002, (r() - 0.5) * 0.4, r() * 3, 0.21, 0.28, [0.5, 0.47, 0.4]); });
      g.in(1.9, 0.2, 0.9, -0.4, () => dustSheet(g, 'chair', 5));
      g.in(2.9, 2.6, 0, [0, 0, 0.07], () => chart(g, 'map3', 0, 0, 1.0, { tint: [0.45, 0.43, 0.4], mat: 'minor_dustwood' }));
      g.in(-3.0, 2.7, 0, [0, 0, -0.05], () => chart(g, 'tree', 0, 0, 1.0, { tint: [0.45, 0.43, 0.4], mat: 'minor_dustwood' }));
      // a stopped clock
      g.m('minor_dustwood'); zAxis(g, 0, 4.1, 0, () => g.cyl(0, 0, 0, 0.36, 0.36, 0.08, 20)); art(g, 'clock'); g.c(0.5).fill(circ(0, 4.1, 0.3, 20).slice(0, 20), 0.085, 1, (p) => [p[0] / 0.6 + 0.5, (p[1] - 4.1) / 0.6 + 0.5]); g.c(1).m('minor_iron'); stroke(g, [[0, 4.1], [0.12, 4.2]], 0.02, 0.09); stroke(g, [[0, 4.1], [-0.05, 3.88]], 0.015, 0.09);
    });
    R.solid(-1.2, 1.2, 1.8, 0.8, 0.8, 0.15, { y: 0.2 }); R.solid(1.9, 0.9, 0.9, 0.9, 1.15, -0.4, { y: 0.2 });
    R.movable('tome', -1.5, 1.0, 1.2, 0.4, { tint: [0.25, 0.2, 0.15] });
    R.breakable('jar', -0.95, 1.0, 1.0, 0, { tint: [0.3, 0.3, 0.25] });
    R.prop('skull', -1.15, 1.0, 1.4, 0.5);
    candleGroup(R, -1.9, 1.0, 1.05, { n: 2, light: 1.5, r: 5, always: true });
  });
  E.take(-3.6, 3.6);
  for (const s of [-1, 1]) {
    S.e.at(s * 5.2, () => bookcase(R, 0, 2.6, 3.0, { mat: 'minor_dustwood', cols: OLDSPINES, gaps: 0.3, stacks: 0.3, fine: false, fill: (g, a, b, y, h, d, i, j, r) => { if (r() < 0.3) { if (r() < 0.5) bookStack(g, (a + b) / 2, y, d * 0.5, 2, 1, r, OLDSPINES); return true; } return false; } }));
    E.take(s * 5.2 - 1.4, s * 5.2 + 1.4);
  }

  // ---- desks and chairs piled against the walls, as in the old tale
  const pile = (w, u, n, key, len = 2) => {
    const r = R.sub(key), W = len * 1.5; wallMap(R, w).take(u - W / 2 - 0.1, u + W / 2 + 0.1, 0, 2.8);
    w.at(u, () => {
      R.solid(0, 0.8, W, 1.5, 1.8, 0, { walk: false });
      for (let i = 0; i < len; i++) {
        const x = (i - (len - 1) / 2) * 1.5, v = (i + ((r() * 3) | 0)) % 3;
        R.prop('minor_desk_old', x, 0, 0.45 + r() * 0.08, (r() - 0.5) * 0.12);
        if (v !== 2 || n > 2) {
          R.prop('minor_desk_old', x + (r() - 0.5) * 0.12, 1.55, 0.47, 0, { rot: [PI, (r() - 0.5) * 0.25, 0] });
          if (v === 0 && n > 1) R.prop('minor_chair_old', x + 0.2, 1.55, 0.47, (r() - 0.5) * 1.5);
          else if (v === 1) R.prop('minor_chair_old', x - 0.3, 1.78, 0.5, 0, { rot: [0, r() * 3, HP] });
        } else { R.prop('minor_chair_old', x - 0.35, 0.77, 0.45, r() * 3); R.prop('minor_chair_old', x + 0.3, 1.75, 0.45, 0, { rot: [PI, r() * 2, 0] }); }
        if (v === 1 || n > 2) {
          R.prop('minor_desk_old', x + (r() - 0.5) * 0.2, 0, 1.15, (r() - 0.5) * 0.2);
          R.prop('minor_chair_old', x - 0.3, 0.77, 1.15, (r() - 0.5) * 2); if (r() < 0.6) R.prop('minor_chair_old', x + 0.35, 1.75, 1.15, 0, { rot: [PI, r() * 3, 0] });
        } else for (const k of [-0.4, 0.35]) R.prop('minor_chair_old', x + k, 0, 1.15 + r() * 0.15, (r() - 0.5) * 1.4 + (r() < 0.5 ? PI : 0));
      }
    });
  };
  const nU = (x) => uOf(S.n, x, 0), sU = (x) => uOf(S.s, x, 0), wU = (z) => uOf(S.w, 0, z);
  pile(S.n, nU(-6.6), 3, 'p1', 3); pile(S.n, nU(-2.6), 2, 'p2'); pile(S.s, sU(6.8), 3, 'p3', 3); pile(S.w, wU(2.2), 3, 'p4', 2); pile(S.n, nU(4.2), 2, 'p5'); pile(S.s, sU(-6.3), 3, 'p6', 2); pile(S.s, sU(2.3), 2, 'p7', 1);

  // shrouded furniture
  const cov = [['minor_covered4', 8.0, -6.3, 0.05], ['minor_covered', 10.3, -6.2, -0.5], ['minor_covered2', -8.6, 6.8, PI], ['minor_covered3', -10.8, 5.6, HP], ['minor_covered', 3.9, 6.7, PI - 0.4], ['minor_covered', -8.0, 5.5, PI - 1.2], ['minor_covered3', 6.6, 2.6, 0.5], ['minor_covered', 6.2, -5.9, 0.6], ['minor_covered2', -10.9, -6.3, 0.6]];

  for (const [n, x, z, a] of cov) R.prop(n, x, 0, z, a);
  R.prop('minor_crate', 10.4, 0, 6.8, 0.2); R.prop('minor_crate', 9.6, 0, 7.0, -0.1, { s: 0.8 }); R.prop('minor_crate', 10.4, 0.7, 6.8, 0.6, { s: 0.7, solid: false });
  R.prop('minor_crate', -9.8, 0, -6.5, 0.1); R.prop('barrel', -9.3, 0, 7.0, 0);
  // strays
  R.prop('minor_desk_old', 4.4, 0, -1.2, 0.7); R.solid(4.4, -1.2, 1.4, 0.6, 0.76, 0.7);
  R.prop('minor_chair_old', 4.3, 0.77, -1.25, 2.2);
  R.prop('minor_chair_old', 5.6, 0.23, -0.3, 0, { rot: [0, 1.0, HP] });
  R.prop('minor_desk_old', 3.6, 0, 3.2, -0.5); R.solid(3.6, 3.2, 1.4, 0.6, 0.76, -0.5);
  R.geo((g, r) => { g.in(3.6, 0.76, 3.2, -0.5, () => { bookStack(g, -0.3, 0, 0, 6, 1.1, r, OLDSPINES); bookStack(g, 0.2, 0, 0.05, 3, 1.1, r, OLDSPINES); }); g.in(4.4, 0.76, -1.2, 0.7, () => bookStack(g, 0.45, 0, 0, 4, 1, r, OLDSPINES)); });
  R.movable('minor_chair_old', 2.6, 0, -2.6, 2.2);
  R.movable('stool', -6.8, 0, 0.6, 0.3);
  R.prop('minor_chair_old', -8.3, 0, -3.4, 1.9);
  R.prop('easel', -9.6, 0, 0.0, 1.2);
  R.prop('globe', 8.6, 0, -3.6, 0.4);
  R.breakable('vase', -10.9, 0, -5.3, 0, { s: 1.2 });
  R.prop('ladder', -10.2, 0, R.z1 - 0.7, PI, { rot: [-0.22, 0, 0] });
  // a rolled carpet and leaning frames
  R.geo((g) => {
    g.m('minor_cloth').c(0.14, 0.07, 0.06); 
    g.in(-7.2, 0, -4.6, 0.15, () => { g.rod([-1.3, 0.17, 0], [1.3, 0.17, 0], 0.17, 0.17, 14); g.m('rope').c(0.6); for (const x of [-0.8, 0.8]) ringV(g, x, 0.17, 0, 0.172, 0.012, 14, 3, HP); });
    g.c(1);
  });
  R.solid(-7.2, -4.6, 2.6, 0.36, 0.34, 0.15);
  S.s.at(sU(0.5), () => R.geo((g) => { for (const [x, w, n, t] of [[0, 1.3, 'landscape2', -0.16], [0.5, 0.9, 'stilllife', -0.2]]) g.in(x, 0, 0.35 + (w < 1 ? 0.2 : 0), [t, 0, 0], () => framed(g, n, 0, (w < 1 ? 0.62 : 0.52), w, { mat: 'minor_oldgilt', f: 0.1, tint: [0.6, 0.6, 0.6], ftint: [0.6, 0.6, 0.6] })); }));

  // faded charts, a torn hanging and dead chandeliers
  const hang = (w, u, half, y0, y1, fn) => { wallMap(R, w).take(u - half, u + half, y0, y1); w.at(u, () => R.geo(fn)); };
  hang(S.s, sU(-6.6), 1.3, 2.8, 4.6, (g) => chart(g, 'map1', 0, 3.7, 2.2, { tint: [0.5, 0.48, 0.45], mat: 'minor_dustwood' }));
  hang(S.n, nU(8.0), 2.2, 1.8, 3.8, (g) => { framed(g, 'landscape', -0.6, 2.8, 1.8, { mat: 'minor_dustwood', f: 0.12, roll: 0.08, tint: [0.6, 0.6, 0.6] }); framed(g, 'stilllife', 1.5, 2.6, 0.9, { mat: 'minor_dustwood', f: 0.08, roll: -0.06, tint: [0.6, 0.6, 0.6] }); });
  hang(S.w, wU(5.4), 1.0, 1.5, 4, (g) => framed(g, 'map3', 0, 2.8, 1.4, { mat: 'minor_dustwood', f: 0.1, roll: 0.04, tint: [0.45, 0.43, 0.4] }));
  hang(S.n, nU(-6.6), 2, 3, 4.8, (g) => chart(g, 'timeline', 0, 3.9, 4.0, { tint: [0.42, 0.4, 0.37], mat: 'minor_dustwood' }));
  hang(S.s, sU(6.8), 1.6, 2.8, 4.8, (g) => { g.m('minor_dustwood').c(1).rod([-1.6, 4.5, 0.1], [1.6, 4.5, 0.1], 0.03, 0.03, 6); g.m('minor_cloth').c(0.14, 0.09, 0.08); cloth(g, -1.5, 1.5, 2.9, 4.5, 0.1, { amp: 0.05, folds: 9, hem: (u) => 0.3 + 0.5 * Math.abs(Math.sin(u * 9)) * u + (u > 0.6 ? 0.4 : 0), nv: 6 }); g.c(1); });
  // an empty frame hanging askew
  hang(S.s, sU(-9.6), 0.8, 2, 3.6, (g) => g.in(0, 2.9, 0.01, [0, 0, 0.12], () => { g.m('minor_dustwood'); frameRect(g, -0.5, -0.4, 0.5, 0.4, 0, 0.1, 0.06, true); }));
  corona(R, 3.5, 3.8, -0.5, { r: 0.9, n: 8, cold: true, mat: 'minor_rust', top: R.h - 0.1 });
  corona(R, -6.5, 3.8, -1.5, { r: 0.9, n: 8, cold: true, mat: 'minor_rust', top: R.h - 0.1 });

  wainscotAll(R, 1.1, { mat: 'minor_dustwood', skip: ['used', 'armour'] });
  decay(R, 6);
  const W8 = [];
  for (const x of beams) for (const [z, s] of [[R.z0, 1], [R.z1, -1]]) { W8.push([[x + 0.16, R.h - 0.3, z + s * 0.03], [1, 0, 0], [0, -1, 0], 0.7]); W8.push([[x - 0.1, R.h - 0.45, z + s * 0.17], [0, 0, s], [0, -1, 0], 0.6]); }
  for (const [x, z, a, b] of [[R.x0, R.z0, 1, 1], [R.x1, R.z0, -1, 1], [R.x1, R.z1, -1, -1], [R.x0, R.z1, 1, -1]]) W8.push([[x + a * 0.03, R.h - 0.3, z + b * 0.03], [a, 0, 0], [0, -1, 0], 1.2], [[x + a * 0.03, R.h - 0.3, z + b * 0.03], [0, 0, b], [0, -1, 0], 1.1]);
  W8.push([[3.5, 3.8, -0.5], [1, 0, 0], [0, 0.8, 0.6], 0.8], [[-6.5, 3.8, -1.5], [0, 0, 1], [0.6, 0.8, 0], 0.8]);
  webs(R, W8);
  R.geo((g, r) => {
    for (let i = 0; i < 60; i++) { const c = [[-6, -4.5], [6, 5], [8, 0], [-2, -4.5], [-9, 2], [3, 2]][i % 6]; const x = c[0] + (r() - 0.5) * 4, z = clamp(c[1] + (r() - 0.5) * 3, R.z0 + 0.3, R.z1 - 0.3); sheet(R.d, x, 0.006 + i * 0.0002, z, r() * 6, 0.21, 0.28, [0.42, 0.4, 0.35]); }
    for (const [x, z] of [[-4.3, -6.4], [-0.6, -6.5], [9.0, 4.2], [-10.9, 4.3], [8.9, -4.6], [-3.6, 7.0], [8.8, -2.6], [2.2, -6.6], [-0.9, 7.0]]) { bookStack(R.d, x, 0, z, 4 + ((r() * 7) | 0), 1.2, r, OLDSPINES); bookStack(R.d, x + 0.35, 0, z + 0.1, 2 + ((r() * 4) | 0), 1.1, r, OLDSPINES); }
    for (let i = 0; i < 14; i++) R.fx.stain(lerp(R.x0 + 2, R.x1 - 2, r()), 0, lerp(R.z0 + 2, R.z1 - 2, r()), 1 + r() * 2.5, 0.35);
    // loose boards
    g.m('minor_dustwood'); for (let i = 0; i < 6; i++) g.in(i < 3 ? -8 + i * 0.5 : 5 + i * 0.4, 0.015 + i * 0.004, i < 3 ? 4.6 + r() * 0.5 : 4.9 + r() * 0.4, r() * 3, () => g.bb(0, 0, 0, 0.8 + r() * 0.8, 0.025, 0.16, 0.005));
  });
  R.light(6.5, 3.6, 0, { i: 3, r: 10, color: [0.5, 0.58, 0.9], mode: 'always', flicker: 0, size: 2, vol: 0.05 });
  R.light(0.5, 3.2, -4.5, { i: 2, r: 8, color: [0.5, 0.58, 0.9], mode: 'always', flicker: 0, size: 2, vol: 0.05 });
  motes(R, 2, 2.5, 0, [14, 4, 10], { rate: 8, color: [0.8, 0.82, 0.9], i: 0.3 });

  R.node(0.5, -1.5);
  R.view([1.4, 1.65, -2.8], [-3.0, 2.2, 4.5], 66);
  R.view([-3.6, 1.8, -1.2], [-1.6, 2.3, 4.6], 60);
  R.view([-3.5, 1.8, -3.4], [10, 1.5, 1.5], 70);
}

export const erisedDef = pooled({
  style: shell({ wall: 'minor_oldplaster', trim: 'minor_dtrim', floor: 'minor_dustboards', ceiling: 'custom', ceilAt: () => 5.0, glassTint: [0.8, 0.88, 1] }),
  look: { min: 0.5, bounce: [0.008, 0.009, 0.013], day: 0.25, base: [0.005, 0.0065, 0.011], fill: [0.003, 0.004, 0.007], haze: 0.01, topFall: 0.5, grime: 1, damp: 0 },
  reroute: true, fixtures: false, build: erised,
});

// ====================================================================== the trapdoor room
const PIT = { x: -1.0, z: 2.2 };
export function cutTrapdoor(W) {
  const h = ABYSS.hs;
  W.cutFloor('forbidden_corridor_room', [[PIT.x - h, PIT.z - h], [PIT.x + h, PIT.z - h], [PIT.x + h, PIT.z + h], [PIT.x - h, PIT.z + h]], { depth: 0.5 });
}
// a broad central bay opens up the lair; the side aisles are carried on massive piers
const trapVault = (r) => vaultPlan([r[0], -5.9, 5.7, r[2]], even(r[1], r[3], 2), 3.3, 2.1, { pointed: 0.3, dome: 0.05 });

// harp geometry in its own XY plane: pillar at x=-1.1, soundbox rising to the right
const HARP = { H: 4.1, x0: -1.15, x1: 1.25 };
const neck = (t) => { // classic S-curve from the crown down to the knee
  const x = lerp(HARP.x0, HARP.x1, t);
  const y = HARP.H - 0.2 - 1.75 * (t * t * (3 - 2 * t)) + 0.28 * Math.sin(t * TAU) * 0.9 + 0.12 * Math.sin(t * PI);
  return [x, y];
};
const boxAt = (t) => [lerp(HARP.x0 + 0.45, HARP.x1 - 0.05, t), lerp(0.55, neck(1)[1] - 0.12, t)];
function harpG(g) {
  const { x0, H } = HARP;
  // plinth
  g.m('minor_mahog'); g.blk(x0 + 0.3, 0, 0, 1.3, 0.3, 0.8, 0.04, { skip: 'y' }); g.blk(x0 + 0.3, 0.3, 0, 1.15, 0.12, 0.68, 0.03);
  g.m('minor_gilt'); g.bx(x0 - 0.36, 0.2, -0.41, x0 + 0.96, 0.25, 0.41, 'yY');
  for (const i of [-1, 1]) for (const j of [-1, 1]) g.ball(x0 + 0.3 + i * 0.6, 0.08, j * 0.38, 0.1, 8);
  for (let i = 0; i < 4; i++) g.bb(x0 + 0.98, 0.14, -0.24 + i * 0.16, 0.16, 0.03, 0.06, 0.01);
  // fluted pillar
  g.m('minor_gilt');
  g.lathe([[0.2, 0.42], [0.22, 0.5], [0.16, 0.6], [0.2, 0.75], [0.24, 0.95], [0.2, 1.15], [0.12, 1.35], [0.14, 1.42], [0.11, 1.5]], { x: x0, seg: 16, crease: 55 });
  g.lathe([[0.105, 1.5], [0.1, 2.5], [0.085, H - 0.75]], { x: x0, seg: 24, rmod: (t) => 1 + 0.1 * Math.cos(t * TAU * 12) });
  g.lathe([[0.085, H - 0.78], [0.12, H - 0.74], [0.1, H - 0.7], [0.16, H - 0.5], [0.2, H - 0.42], [0.2, H - 0.36]], { x: x0, seg: 16 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.in(x0 + Math.cos(a) * 0.1, H - 0.72, Math.sin(a) * 0.1, Math.atan2(Math.cos(a), Math.sin(a)), () => leaf(g, 0, 0, 0, HP, 0.3, 0.07, 0.1, 3)); g.in(x0 + Math.cos(a) * 0.2, 0.8, Math.sin(a) * 0.2, Math.atan2(Math.cos(a), Math.sin(a)), () => leaf(g, 0, 0, 0, HP, 0.45, 0.09, 0.08, 3)); }
  // crown with volutes
  g.lathe([[0.2, H - 0.36], [0.24, H - 0.3], [0.22, H - 0.05], [0.26, H], [0.26, H + 0.06], [0.15, H + 0.12], [0.17, H + 0.22], [0.08, H + 0.32]], { x: x0, seg: 16 });
  finial(g, x0, H + 0.3, 0, 0.3, 0.08, 8);
  for (const s of [-1, 1]) { scroll(g, x0 - 0.28, H - 0.2, s * 0.12, 0.16, 0.045, 0, -1, 1.5, 6); scroll(g, x0 + 0.3, H - 0.42, s * 0.1, 0.12, 0.035, PI, 1, 1.3, 5); }
  // neck
  const N = curve(24, (t) => { const p = neck(t); return [p[0], p[1], 0]; });
  g.m('minor_honey');
  g.sweep(N, [[-0.07, -0.16], [0.07, -0.16], [0.09, -0.1], [0.09, 0.1], [0.06, 0.16], [-0.06, 0.16], [-0.09, 0.1], [-0.09, -0.1]], { closed: true, side: [0, 0, 1], caps: true, scale: (t) => 1.25 - t * 0.5 });
  g.m('minor_gilt');
  g.tube(N.map((p, i) => [p[0], p[1] + 0.17 * (1.25 - (i / 24) * 0.5), p[2]]), 0.035, { seg: 6 });
  for (const s of [-1, 1]) for (let i = 2; i < 22; i += 3) { const p = N[i], k = 1.25 - (i / 24) * 0.5; g.in(p[0], p[1] + 0.03, s * 0.09 * k, s > 0 ? 0 : PI, () => leaf(g, 0, 0, 0, s > 0 ? -0.5 : PI + 0.5, 0.24 * k, 0.05 * k, 0.03, 3)); }
  // soundbox
  const A = boxAt(0), B = boxAt(1);
  g.along([A[0], A[1], 0], [B[0], B[1], 0], (len) => {
    // local +Y along the box; local X across (world z-ish)
    g.m('minor_mahog');
    g.surf(12, 10, (u, v) => { const a = lerp(-HP, HP, u), w = lerp(0.42, 0.1, Math.pow(v, 0.8)), d = lerp(0.34, 0.1, v); return [Math.sin(a) * w, v * len, -Math.cos(a) * d]; }, { facing: [0, 0, -1] });
    g.m('minor_honey').c(1, 0.95, 0.85);
    g.surf(2, 10, (u, v) => { const w = lerp(0.44, 0.11, Math.pow(v, 0.8)); return [(u * 2 - 1) * w, v * len, 0.01]; }, { facing: [0, 0, 1] }); g.c(1);
    g.m('minor_gilt');
    for (const s of [-1, 1]) g.tube(curve(10, (v) => [s * lerp(0.44, 0.11, Math.pow(v, 0.8)), v * len, 0.01]), 0.02, { seg: 5 });
    g.m('minor_walnut'); g.bx(-0.03, 0, 0.01, 0.03, len, 0.04);
    g.m('black'); for (let i = 1; i < 6; i++) { const v = i / 6.5, d = lerp(0.34, 0.1, v); ell(g, 0, v * len, -d, 0.07 * (1 - v * 0.6), 0.1, 0.02, 8); }
  }, [-1, 1, 0]);
  g.m('minor_gilt'); g.ball(B[0], B[1] + 0.05, 0, 0.13, 10);
  g.in(A[0], A[1], 0, () => { g.m('minor_mahog'); ell(g, 0, -0.02, 0, 0.3, 0.16, 0.4, 12); });
}
const STRINGS = 34;
function stringAt(i) { const t = lerp(0.1, 0.95, i / (STRINGS - 1)), n = neck(t); const A = boxAt(0), B = boxAt(1); const k = clamp((n[0] - A[0]) / (B[0] - A[0]), 0, 1); const b = boxAt(k); return { x: n[0], y0: b[1], y1: n[1] - 0.1 }; }

function trapdoor(R) {
  const h = ABYSS.hs;
  R.at(PIT.x, 0, PIT.z, 0, () => {
    R.solid(0, 0, h * 2 + 0.2, h * 2 + 0.2, 1.2, 0, { walk: false, shadow: false, force: true });
    R.geo((g) => {
      // stone kerb of separate worn blocks
      g.m('minor_dtrim');
      const k = 0.42;
      for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * HP, () => {
        const cuts = [-h - k, -h * 0.45 + (i % 2) * 0.2, h * 0.4 - (i % 2) * 0.15, h];
        for (let j = 0; j < 3; j++) { g.jit(0.3, 0.7); g.bmm(cuts[j] + 0.006, -0.05, -h - k, cuts[j + 1] - 0.006, 0.07 + ((i + j) % 3) * 0.006, -h, 0.025, { skip: 'y' }); }
        g.c(1);
        // shaft walls sinking into blackness
        g.m('minor_dstone');
        g.surf(4, 4, (u, v) => [lerp(-h, h, u), lerp(-0.5, 0.02, v), -h + 0.002], { facing: [0, 0, 1], onVertex: (q, u, v) => q.c(0.15 + 0.6 * v * v), ao: (u, v) => 0.2 + 0.6 * v });
        g.c(1);
      });
      g.m('minor_abyss'); g.face([-h, -0.48, -h], [h, -0.48, -h], [h, -0.48, h], [-h, -0.48, h], [0, 1, 0], [[-h, -h], [h, -h], [h, h], [-h, h]]);
      // tendrils creeping up out of the dark
      g.m('minor_vine');
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = g.R, ex = clamp(Math.cos(a) * 1.4, -h + 0.05, h - 0.05), ez = clamp(Math.sin(a) * 1.4, -h + 0.05, h - 0.05), out = i % 3 === 0 ? 0.5 + r() * 0.5 : 0.1;
        const ox = Math.abs(ex) > Math.abs(ez) ? Math.sign(ex) : 0, oz = ox ? 0 : Math.sign(ez);
        if (oz > 0 && out > 0.2) continue;
        const P = [[ex * 0.9, -0.5, ez * 0.9], [ex * 0.96, -0.25, ez * 0.96], [ex, 0.1, ez], [ex + ox * 0.3 + (r() - 0.5) * 0.3, 0.12, ez + oz * 0.3 + (r() - 0.5) * 0.3], [ex + ox * (0.4 + out) + (r() - 0.5) * 0.6, 0.05, ez + oz * (0.4 + out) + (r() - 0.5) * 0.6]];
        limb(g, P, 0.05, 0.01, 7, 5);
        limb(g, [P[3], [P[3][0] + (r() - 0.5) * 0.5, 0.14, P[3][2] + (r() - 0.5) * 0.5], [P[3][0] + (r() - 0.5) * 0.8, 0.06, P[3][2] + (r() - 0.5) * 0.8]], 0.022, 0.005, 5, 3);
      }
      g.m('minor_iron'); for (const s of [-0.6, 0.6]) xAxis(g, s - 0.12, 0.1, h + 0.04, () => g.cyl(0, 0, 0, 0.04, 0.04, 0.24, 8, 3));
    });
    const st = R.state('trap', { open: true }), fx = fxAt(R, 0, 0.3, 0);
    const L = R.light(0, -0.3, 0, { i: 0.5, r: 3.5, color: [0.45, 0.75, 0.55], mode: 'always', flicker: 0.1, vol: 0.3, size: 0.8 });
    R.mover(0, 0.1, h + 0.02, 0, (g) => {
      const n = 7, w = (h * 2) / n;
      g.m('minor_timber');
      for (let i = 0; i < n; i++) { g.jit(0.3); g.bmm(-h + i * w + 0.005, -0.04, -h * 2, -h + (i + 1) * w - 0.005, 0.06, 0, 0.012); } g.c(1);
      for (const z of [-0.4, -1.6]) g.bmm(-h + 0.1, -0.1, z - 0.08, h - 0.1, -0.04, z + 0.08, 0.01);
      g.bar([-h + 0.2, -0.07, -0.48], [h - 0.2, -0.07, -1.52], 0.12, 0.05);
      g.m('minor_iron');
      for (const z of [-0.4, -1.0, -1.6]) { g.bb(0, -0.105 - (z === -1.0 ? -0.06 : 0), z, h * 2 - 0.1, 0.015, 0.1, 0.004); for (let i = 0; i < 7; i++) g.ball(-h + (i + 0.5) * w, z === -1.0 ? -0.05 : -0.115, z, 0.022, 5, 0.6); }
      for (const s of [-0.6, 0.6]) { g.bb(s, 0.07, -0.8, 0.12, 0.025, 1.6, 0.006); g.in(s, 0.07, -1.6, () => g.slab([[-0.06, 0], [0.06, 0], [0.14, -0.12], [0, -0.3], [-0.14, -0.12]], -0.012, 0.012)); for (let i = 0; i < 6; i++) g.ball(s, 0.085, -0.15 - i * 0.28, 0.025, 5, 0.6); }
      g.bb(0, 0.075, -1.7, 0.16, 0.03, 0.16, 0.01); g.torus(0, 0.1, -1.58, 0.13, 0.022, 16, 5);
    }, (t, dt, m) => { const k = eased(m, st.open ? 1 : 0, dt, 0.9); L.on = k; return { rx: k * 1.75 }; }, { pad: 2.5 });
    R.use(0, 0.6, -h - 0.2, '掀动活板门 Heave the trapdoor', (c, s) => { st.open = !st.open; fx.sound('creak', 0.8, 0.7); fx.sound(st.open ? 'door_open' : 'door_close', 0.8, 0.6); fx.burst('dust', [0.4, 0.38, 0.35], 1.5); if (st.open) lines(fx, s, [['活板门下深不见底，隐约有藤蔓在黑暗中蠕动。', 'The shaft drops away into blackness. Far below, something like vines is stirring.']]); else fx.say('沉重的木门轰然合上。', 'The heavy door slams shut.'); }, { id: 'trap', r: 1.1 });
  });
}

function giantHarp(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 3.0, 1.0, 4, 0, { walk: false });
    R.geo((g) => {
      harpG(g);
      // low dais
      g.m('minor_dflags'); g.lathe([[2.1, 0], [2.1, 0.1], [2.05, 0.14], [0, 0.14]], { seg: 40, y: -0.1 });
      g.m('minor_dtrim').c(0.7); annulusY(g, 0, 0.043, 0, 1.8, 1.9, 40); g.c(1);
    });
    const st = R.state('harp', { on: true }), fx = fxAt(R, 0, 2, 0);
    const groups = 6;
    for (let q = 0; q < groups; q++) R.mover(0, 0, 0, 0, (g) => {
      for (let i = q; i < STRINGS; i += groups) { const s = stringAt(i); if (s.y1 - s.y0 < 0.2) continue; g.m('minor_dim').c(i % 7 === 0 ? [0.9, 0.25, 0.15] : i % 7 === 3 ? [0.35, 0.45, 0.9] : [0.9, 0.75, 0.5]); const r = lerp(0.007, 0.004, i / STRINGS); g.cyl(s.x, s.y0, 0, r, r, s.y1 - s.y0, 4, 0); }
    }, (t, dt, m) => {
      const k = eased(m, st.on ? 1 : 0, dt, 1.2), ph = (t * 0.9 - q / groups) % 1, pulse = Math.exp(-(((ph + 1) % 1)) * 5);
      moverK(m, 0.03 + k * (0.06 + pulse * 0.7));
      return { z: Math.sin(t * 70 + q) * 0.006 * pulse * k };
    }, { key: 'minor_strings' + q });
    const L = R.light(0.3, 2.6, 1.8, { i: 5, r: 8, color: [1, 0.76, 0.45], mode: 'always', flicker: 0.06, vol: 0.25, size: 1.0 });
    const notes = []; for (let i = 0; i < 8; i++) notes.push(R.sprite('sparkle', -0.6 + i * 0.2, 1.8 + (i % 3) * 0.4, 0.1, 0.25, 0.4, { color: [1, 0.82, 0.5], i: 0.5, always: true }));
    R.update((dt, t, W) => {
      const k = eased(L, st.on ? 1 : 0, dt, 1); L.on = 0.15 + 0.85 * k;
      notes.forEach((s, i) => { const p = (t * 0.18 + i / 8) % 1; spriteI(W, s, Math.sin(p * PI) * 0.3 * k); spriteMove(W, s, Math.sin(t + i * 2) * 0.4, p * 2.2, Math.cos(t * 0.8 + i) * 0.4); });
    });
    let beat = 0;
    R.update((dt) => { if (!st.on || !st.heard) return; beat -= dt; if (beat <= 0) { beat = 2.6; st.n = (st.n || 0) + 1; fx.sound('magic_chime', 0.25, 0.8 + (st.n % 4) * 0.12); } });
    R.use(0, 1.6, 0.5, '拨动竖琴 Pluck the harp', (c, s) => { st.on = !st.on; st.heard = true; beat = 1.5; fx.sound('magic_chime', 0.7, st.on ? 1 : 0.6); if (st.on) fx.burst('sparkle', [1, 0.8, 0.5], 1.5); fx.say(st.on ? '无人拨动的琴弦自己奏起了舒缓的曲子，仿佛能哄睡任何巨兽。' : '琴声戛然而止。四下里一片死寂。', st.on ? 'The strings play a slow air by themselves, sweet enough to lull any beast to sleep.' : 'The music stops dead. Silence settles over the chamber.'); }, { id: 'harp', r: 1.3 });
    // music stand
    R.at(2.3, 0, 1.0, -0.6, () => {
      R.post(0, 0, 0.2, 1.2, { walk: false });
      R.geo((g) => { g.m('minor_iron'); for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => limb(g, [[0, 0.3, 0], [0.15, 0.1, 0], [0.25, 0, 0]], 0.012, 0.01, 4)); g.cyl(0, 0.25, 0, 0.015, 0.012, 0.95, 6); g.in(0, 1.3, 0, [-0.35, 0, 0], () => { g.bb(0, 0, 0, 0.62, 0.42, 0.02, 0.005); g.bb(0, -0.21, 0.03, 0.62, 0.02, 0.07, 0.005); artQuad(g, 'score', -0.28, -0.18, -0.01, 0.18, 0.014); artQuad(g, 'score', 0.01, -0.18, 0.28, 0.18, 0.014); }); });
    });
  });
}

/** Scattered loose stalks over a region. at(r) -> [x,y,z] or null. */
function stalks(g, r, n, at, len = 0.28) {
  g.m('minor_stalk');
  for (let i = 0; i < n; i++) {
    const p = at(r); if (!p) continue;
    const a = r() * TAU, L = len * (0.5 + r() * 0.8), c = Math.cos(a) * L / 2, s = Math.sin(a) * L / 2, w = 0.004 + r() * 0.004, lift = r() * r() * 0.05;
    const k = 0.4 + r() * 0.5; g.c(k, k * (0.9 + r() * 0.1), k * 0.8);
    const nx = (-s / L) * w * 2, nz = (c / L) * w * 2;
    g.face([p[0] - c - nx, p[1], p[2] - s - nz], [p[0] - c + nx, p[1], p[2] - s + nz], [p[0] + c + nx * 0.5, p[1] + lift, p[2] + s + nz * 0.5], [p[0] + c - nx * 0.5, p[1] + lift, p[2] + s - nz * 0.5], [0, 1, 0]);
  }
  g.c(1);
}
function strawHeap(g, r, x, z, s, hgt) {
  const p1 = r() * 6, p2 = r() * 6;
  const H = (a, d) => hgt * Math.pow(Math.max(0, 1 - d * d), 1.2) * (0.85 + 0.15 * Math.sin(a * 5 + p1 + d * 6));
  const rad = (a) => s * (1 + 0.18 * Math.sin(a * 3 + p1) + 0.1 * Math.sin(a * 7 + p2));
  g.m('minor_straw');
  g.surf(24, 6, (u, v) => { const a = u * TAU, d = 1 - v, rr = rad(a) * d; return [x + Math.cos(a) * rr, H(a, d) - 0.02 * d, z + Math.sin(a) * rr]; }, { wrap: true, facing: [0, 1, 0], uv: (u, v, p) => [p[0], p[2]], ao: (u, v) => 0.6 + 0.4 * v });
  stalks(g, r, Math.round(160 * s), (q) => { const a = q() * TAU, d = Math.sqrt(q()) * 1.15, rr = rad(a) * d; return [x + Math.cos(a) * rr, H(a, Math.min(1, d)) + 0.01, z + Math.sin(a) * rr]; }, 0.35);
}
/** Four tapering claw scores on the floor (flat) or wall. */
function gouges(g, r, L, flat) {
  for (let k = 0; k < 4; k++) {
    const off = (k - 1.5) * 0.2 + (r() - 0.5) * 0.05, l = L * (0.7 + r() * 0.35), st = r() * 0.25, bend = 0.12 + r() * 0.1, wd = 0.018 + r() * 0.014;
    const P = (u, v, grow) => { const w = (wd + grow) * Math.pow(Math.sin(v * PI), 0.7) * (0.8 + 0.3 * Math.sin(v * 23 + k)); const x = off + Math.sin(v * 2.5) * bend + (u - 0.5) * 2 * w, y = st + v * l; return flat ? [x, grow ? 0 : 0.002, y] : [x, y - L / 2, grow ? 0 : 0.002]; };
    if (!flat) { g.m('minor_dtrim').c(0.9); g.surf(1, 8, (u, v) => P(u, v, 0.012), { facing: [0, 0, 1] }); }
    g.m('minor_dtrim').c(0.2); g.surf(1, 8, (u, v) => P(u, v, 0), { facing: flat ? [0, 1, 0] : [0, 0, 1] });
  }
  g.c(1);
}

function forbidden(R) {
  const S = sides(R), V = trapVault(R.S.inner), T = 'minor_dtrim';
  R.geo((g) => drawVault(g, V, { web: 'minor_dvault', rib: T, rw: 0.26, tw: 2.0, td: 1.5, n: 7, m: 10, prof: 'rib', ridge: true }));
  const zc = V.zs[1];
  for (const i of [1, 2]) {
    const x = V.xs[i];
    R.post(x, zc, 0.6, 3.3, { walk: false });
    R.geo((g) => {
      g.m(T); g.lathe([[0.75, 0], [0.75, 0.3], [0.65, 0.38], [0.65, 0.5]], { x, z: zc, seg: 8, flat: true });
      g.lathe([[0.62, 0.5], [0.6, 0.58], [0.5, 0.66], [0.52, 0.72], [0.46, 0.8], [0.45, 2.7], [0.52, 2.75], [0.52, 2.82], [0.47, 2.86], [0.62, 3.1], [0.7, 3.15]], { x, z: zc, seg: 20 });
      g.lathe([[0.78, 3.15], [0.78, 3.35], [0, 3.35]], { x, z: zc, seg: 8, flat: true });
      g.m('minor_iron'); g.torus(x, 1.9, zc, 0.47, 0.04, 20, 4); g.cyl(x, 1.82, zc, 0.475, 0.475, 0.16, 20, 0);
      const s = i === 1 ? 1 : -1; ringV(g, x + s * 0.52, 1.75, zc, 0.14, 0.03, 12, 5, HP);
      g.m('minor_rust'); chain(g, [x + s * 0.55, 1.62, zc], [x + s * 1.6, 0.06, zc + 0.6], 0.2, 0.3); chain(g, [x + s * 1.6, 0.06, zc + 0.6], [x + s * 2.6, 0.06, zc + 0.1], 0.2);
      g.in(x + s * 2.95, 0.1, zc, () => { band(g, 0, 0, 0, 0.42, 0.16, 0.05, 20); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; g.ball(Math.cos(a) * 0.43, 0, Math.sin(a) * 0.43, 0.035, 5); } });
    });
  }
  for (const w of R.walls) { const map = wallMap(R, w); for (const u of V.bays(w).div) { const ok = map.free(u, 0.4, 0, 3.3, { m: 0.2 }); w.at(u, () => R.geo((g) => { if (ok) { g.m(T); fbox(g, -0.4, 0, 0, 0.4, 0.5, 0.4, 0.03, 'y'); fbox(g, -0.32, 0.5, 0, 0.32, 3.0, 0.3, 0.04, 'yY'); fbox(g, -0.42, 3.0, 0, 0.42, 3.3, 0.42, 0.04); } else vaultCorbel(g, 0, 3.3, { mat: T, r: 0.3, h: 0.5 }); })); if (ok) { map.take(u - 0.4, u + 0.4); w.at(u, () => R.solid(0, 0.18, 0.7, 0.36, 3, 0, { walk: false, shadow: false })); } } }
  doorSurrounds(R, { mat: T, mw: 0.32, key: true, cols: false });
  windowSurrounds(R, { mat: T, mw: 0.3, extra: (g, w, O) => { g.m('minor_rust'); for (let i = 1; i < 8; i++) { const x = -O.w / 2 + (O.w * i) / 8; g.cyl(x, w.sill, -0.15, 0.025, 0.025, topAt(O.pts, x), 6, 0); } for (const y of [0.8, 1.8, 2.8]) { const hw = halfAt(O.pts, y); g.bb(0, w.sill + y, -0.15, hw * 2, 0.06, 0.03, 0.005); } } });

  trapdoor(R);
  giantHarp(R, 3.6, 4.3, PI + 0.45);

  // the beast's bedding: a great trampled nest of straw around the trapdoor
  const HX = 3.6, HZ = 4.3;
  const edgeR = (a) => 4.4 + 0.6 * Math.sin(a * 3 + 1) + 0.35 * Math.sin(a * 7 + 2) + 0.12 * Math.sin(a * 17);
  const inner = (a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return 1.36 / Math.max(c, s); };
  const bed = (a, v) => {
    const c = Math.cos(a), s = Math.sin(a), r0 = inner(a), r1 = edgeR(a);
    const x1 = c * r1 * 1.15, z1 = Math.min(s * r1 * 0.95, R.z1 - 0.3 - PIT.z);
    const x = PIT.x + lerp(c * r0, x1, v), z = PIT.z + lerp(s * r0, z1, v);
    const lump = Math.sin(x * 1.7 + z * 0.8) * 0.5 + Math.sin(z * 2.3 - x * 1.1 + 1) * 0.3 + Math.sin(x * 5.1 + z * 4.3) * 0.2;
    const nearHarp = smoothstep(1.8, 2.8, Math.hypot(x - HX, z - HZ));
    const prof = smoothstep(0, 0.12, v) * (1 - smoothstep(0.45, 0.85, v));
    const fine = Math.sin(x * 9.1 - z * 7.3) * Math.sin(z * 8.3 + x * 3.1);
    return [x, 0.015 + Math.max(0, (0.09 + 0.07 * lump + 0.025 * fine + 0.1 * Math.exp(-((v - 0.5) ** 2) * 30)) * prof * nearHarp), z];
  };
  R.geo((g, r) => {
    g.m('minor_strawbed');
    g.surf(128, 16, (u, v) => bed(u * TAU, v), { wrap: true, facing: [0, 1, 0], uv: (u, v, p) => [Math.min(1 - smoothstep(0.62, 1, v), smoothstep(1.9, 2.7, Math.hypot(p[0] - HX, p[2] - HZ))), 0], ao: (u, v, p) => 0.7 + 0.3 * Math.min(1, p[1] / 0.15), onVertex: (q, u, v) => q.c(1 - 0.3 * smoothstep(0.6, 1, v)) });
    g.c(1);
    stalks(g, r, 2000, (q) => { const p = bed(q() * TAU, 0.08 + q() * 0.8); if (Math.hypot(p[0] - HX, p[2] - HZ) < 2.2) return null; return [p[0], Math.max(0.01, p[1]) + 0.005, p[2]]; }, 0.24);
    stalks(g, r, 1400, (q) => { const a = q() * TAU, d = edgeR(a) * (0.8 + q() * q() * 0.45), x = PIT.x + Math.cos(a) * d * 1.15, z = PIT.z + Math.sin(a) * d * 0.95; return z > R.z1 - 0.2 || z < R.z0 + 0.2 || Math.hypot(x - HX, z - HZ) < 2.2 ? null : [x, 0.02, z]; });
    for (const [x, z, s, hh] of [[-9.6, 5.6, 1.7, 0.7], [9.7, 5.9, 1.4, 0.55], [-9.9, -5.6, 1.2, 0.45], [-4.6, 6.4, 1.0, 0.35], [8.8, 3.6, 0.8, 0.25]]) strawHeap(g, r, x, z, s, hh);
    // claw gouges
    for (const [x, z, a, L] of [[4.2, -2.8, 0.8, 1.8], [-7.6, -2.6, -0.6, 1.5], [1.2, -3.4, 2.6, 1.4], [8.0, 0.6, 1.9, 1.6], [-2.5, -4.6, 1.2, 1.3]]) g.in(x, 0.006, z, a, () => gouges(g, r, L, true));
    for (const [x, z, s] of [[0.8, -3.2, 1.3], [-6.5, -1.8, 1.0], [3.0, -1.8, 0.9], [-3.8, -3.4, 1.1], [6.5, -4, 1.2], [-8.5, 1, 1.4], [9, -1, 1.2]]) R.fx.stain(x, 0, z, s * 1.3, 0.5);
  });
  // gouges on the walls
  eachWall(R, (g, map, w) => { for (let i = 0; i < 4; i++) { const u = (g.R() - 0.5) * (w.len - 3), y = 1.2 + g.R() * 0.9; if (!map.free(u, 0.9, y - 0.9, y + 0.9)) continue; g.in(u, y, 0.006, [0, 0, 0.4 + g.R() * 0.7], () => gouges(g, g.R, 1.5, false)); R.fx.wallStain(u + 1, 0.8, 0.01, 2.5, 1.6, 0.4); } });

  // gnawed bones
  const r = R.sub('bones');
  for (const [a, v] of [[0.3, 0.45], [1.9, 0.5], [2.7, 0.6], [3.6, 0.4], [4.4, 0.7], [5.3, 0.5], [2.3, 0.85]]) {
    const c = bed(a, v); if (Math.hypot(c[0] - HX, c[2] - HZ) < 2.4) continue;
    for (let i = 0; i < 3; i++) { const x = c[0] + (r() - 0.5) * 0.8, z = c[2] + (r() - 0.5) * 0.8; if (Math.max(Math.abs(x - PIT.x), Math.abs(z - PIT.z)) < 1.9) continue; R.prop(i ? 'minor_rib' : 'minor_bone', x, Math.max(0, c[1] - 0.04) + i * 0.015, z, r() * 6, { s: 0.6 + r() * 0.5 }); }
  }
  for (const [x, z] of [[-7.2, 1.2], [6.6, -1.2], [-3.5, -4.2], [7.8, 5.6]]) R.prop('minor_rib', x, 0, z, r() * 6, { s: 1.3 });
  R.movable('minor_bone', 2.6, 0, -2.4, 0.7, { s: 1.0 }); R.movable('minor_bone', -6.6, 0, -0.8, 2.0, { s: 0.9 });
  // ribcage of some unfortunate ox
  R.at(-8.8, 0, 2.6, 0.6, () => {
    R.solid(0, 0, 2.2, 1.2, 0.9);
    R.geo((g) => { g.m('minor_bone'); limb(g, [[-1.2, 0.9, 0], [-0.4, 1.05, 0], [0.5, 1.0, 0], [1.2, 0.7, 0]], 0.07, 0.05, 6); for (let i = 0; i < 8; i++) { const x = -0.9 + i * 0.26, s = 1 - Math.abs(i - 3) * 0.08; for (const k of [-1, 1]) { if (i === 5 && k > 0) continue; limb(g, [[x, 1.0, 0], [x + 0.05, 0.85, k * 0.45 * s], [x + 0.12, 0.4, k * 0.55 * s], [x + 0.2, 0.03, k * 0.3 * s]], 0.035, 0.02, 5); } } ell(g, -1.6, 0.2, 0.2, 0.35, 0.2, 0.22, 10); ell(g, -1.95, 0.14, 0.2, 0.22, 0.12, 0.14, 8); for (const k of [-1, 1]) limb(g, [[-1.45, 0.3, 0.2 + k * 0.15], [-1.4, 0.5, 0.2 + k * 0.45], [-1.6, 0.75, 0.2 + k * 0.55]], 0.06, 0.01, 6); });
  });
  // three enormous feeding troughs and water butts
  S.e.at(uOf(S.e, 0, -3.4), () => {
    wallMap(R, S.e).take(uOf(S.e, 0, -3.4) - 2.8, uOf(S.e, 0, -3.4) + 2.8, 0, 1.5);
    for (let i = -1; i <= 1; i++) R.at(i * 1.85, 0, 0.9, (i * 0.12), () => {
      R.solid(0, 0, 1.6, 0.8, 0.6);
      R.geo((g) => { g.m('minor_dtrim'); g.bmm(-0.8, 0, -0.4, 0.8, 0.15, 0.4, 0.03, { skip: 'y' }); for (const s of [-1, 1]) { g.bmm(-0.8, 0.1, s * 0.34 - 0.07, 0.8, 0.6, s * 0.34 + 0.07, 0.03); g.bmm(s * 0.74 - 0.07, 0.1, -0.3, s * 0.74 + 0.07, 0.6, 0.3, 0.03); } g.m('minor_rust'); for (const x of [-0.45, 0.45]) g.bx(x - 0.04, 0.05, -0.42, x + 0.04, 0.61, 0.42, 'yY'); if (i === 0) { g.m('minor_puddle'); g.hrect(-0.68, -0.28, 0.68, 0.28, 0.45); } else { g.m('minor_straw').c(0.6, 0.5, 0.45); g.hrect(-0.68, -0.28, 0.68, 0.28, 0.3); g.c(1); } });
      if (i) R.prop('minor_bone', 0, 0.3, 0, 0.3 * i, { s: 0.9 });
    });
  });
  R.prop('barrel', 8.6, 0, -6.4, 0, { s: 1.3 }); R.prop('barrel', 7.6, 0, -6.5, 1, { s: 1.2 }); R.prop('barrel', 8.2, 0, -5.5, 2);
  R.prop('sack', 6.7, 0, -6.6, 0.4, { s: 1.3 }); R.prop('sack', 6.9, 0, -6.0, 1.4, { s: 1.1 });
  R.prop('minor_crate', -10.6, 0, -6.3, 0.3, { s: 1.2 }); R.prop('minor_crate', -9.4, 0, -6.5, -0.2);
  R.breakable('urn', -8.4, 0, -6.5, 0, { s: 1.3 }); R.breakable('jar', -10.6, 0.84, -6.3, 0, { s: 1.5, tint: [0.4, 0.3, 0.2] });
  R.prop('bucket', 9.4, 0, -0.2, 0, { s: 1.5 });
  // smashed furniture
  R.prop('minor_chair_old', 4.4, 0.23, -5.6, 0, { rot: [0, 0.5, HP] }); R.prop('minor_desk_old', 10.3, 0.8, 2.4, 0, { rot: [PI, 1.2, 0] }); R.solid(10.3, 2.4, 1.4, 0.7, 0.8, 1.2);
  // iron-bound feeding hatch and a rack of great hooks on the north wall
  S.n.at(uOf(S.n, -3.6, 0), () => {
    wallMap(R, S.n).take(uOf(S.n, -3.6, 0) - 1.3, uOf(S.n, -3.6, 0) + 1.3, 0, 3);
    R.geo((g) => {
      g.m('minor_timber'); fbox(g, -1.2, 2.0, 0, 1.2, 2.25, 0.12, 0.02);
      g.m('minor_rust');
      for (let i = 0; i < 5; i++) { const x = -0.9 + i * 0.45; limb(g, [[x, 2.12, 0.1], [x, 2.05, 0.3], [x, 1.85, 0.36], [x, 1.75, 0.28], [x, 1.85, 0.2]], 0.02, 0.008, 5); if (i % 2 === 0) { chain(g, [x, 1.78, 0.27], [x + 0.05, 0.5 + i * 0.15, 0.2], 0.13); g.in(x + 0.05, 0.3 + i * 0.15, 0.2, [HP, 0, 0], () => band(g, 0, 0, 0, 0.2, 0.1, 0.03, 14)); } }
    });
  });
  R.movable('stool', -3, 0, -5.5, 0);
  // a bricked-up archway in the south wall, scored by claws, and heavy rings set in the masonry
  S.s.at(uOf(S.s, 0.6, 0), () => {
    wallMap(R, S.s).take(uOf(S.s, 0.6, 0) - 1.9, uOf(S.s, 0.6, 0) + 1.9, 0, 4.5);
    R.geo((g, q) => {
      const pts = opening('round', 3.0, 4.2, 12);
      g.m('minor_rubble').c(0.75).ao(0.8); g.fill(pts, 0.012); g.ao(1).c(1);
      g.m(T); g.band(pts, offset2(pts, 0.35), 0, 0.22, { back: false }); g.archMould(pts, 'archivoltS', 0.12, 0.06, 0.22);
      for (const s of [-1, 1]) { fbox(g, s * 1.68 - 0.24, 0, 0, s * 1.68 + 0.24, 0.45, 0.3, 0.03, 'y'); fbox(g, s * 1.68 - 0.24, 2.62, 0, s * 1.68 + 0.24, 2.78, 0.32, 0.03); }
      g.prism([[-0.16, 4.15], [0.16, 4.15], [0.24, 4.65], [-0.24, 4.65]], 0, 0.3, { bevel: 0.02, back: false });
      g.in(-0.4, 1.9, 0.016, [0, 0, 0.5], () => gouges(g, q, 1.8, false)); g.in(0.6, 1.3, 0.016, [0, 0, -0.4], () => gouges(g, q, 1.4, false));
      g.m('minor_rust'); for (const s of [-1, 1]) { g.bb(s * 0.9, 2.9, 0.03, 0.2, 0.2, 0.04, 0.01); ringV(g, s * 0.9, 2.75, 0.08, 0.15, 0.03, 12, 5); }
      chain(g, [-0.9, 2.62, 0.1], [0.9, 2.62, 0.1], 0.16, 0.6);
      R.fx.wallStain(0, 1.0, 0.02, 3, 2, 0.5);
    });
  });
  for (const [w, u] of [[S.s, uOf(S.s, -8.8, 0)], [S.e, uOf(S.e, 0, 5.6)], [S.n, uOf(S.n, 5.0, 0)]]) {
    const map = wallMap(R, w); if (!map.free(u, 1.0, 0, 3.2)) continue; map.take(u - 1, u + 1, 0, 3.2);
    w.at(u, () => R.geo((g) => { blindArch(g, 0, 0, 1.6, 2.9, { mat: T, shape: 'round', back: 'minor_rubble', backTint: [0.7, 0.7, 0.7], mw: 0.22, d: 0.14 }); g.m('minor_rust'); for (let i = -2; i <= 2; i++) g.cyl(i * 0.3, 0, 0.08, 0.025, 0.025, 2.1 + Math.sqrt(0.64 - (i * 0.3) ** 2), 6, 0); for (const y of [0.6, 1.4, 2.1]) g.bb(0, y, 0.1, 1.6, 0.06, 0.03, 0.005); }));
  }
  // warning board by the door
  S.n.at(3.0, () => { wallMap(R, S.n).take(2.3, 3.7, 1.2, 2.4); R.geo((g) => { g.in(0, 1.9, 0, [0, 0, -0.06], () => { g.m('minor_timber'); fbox(g, -0.62, -0.25, 0, 0.62, 0.25, 0.04, 0.01); artQuad(g, 'keepout', -0.6, -0.225, 0.6, 0.225, 0.045); }); }); });
  R.geo((g, q) => { // broken planks
    g.m('minor_timber'); for (let i = 0; i < 14; i++) { const c = i < 7 ? [4.2, -5.8] : [9.6, 1.6], x = c[0] + (q() - 0.5) * 2, z = c[1] + (q() - 0.5) * 1.6; g.in(x, 0.03 + (i % 7) * 0.006, z, q() * 3, () => g.bb(0, 0, 0, 0.5 + q(), 0.04, 0.14, 0.008)); }
  });

  // hanging chains and a cold brazier
  R.geo((g) => { g.m('minor_rust'); for (const [x, z, l] of [[-3, -3.5, 1.8], [6.5, -3.4, 2.2], [-8.5, -3.5, 1.5], [8.6, 3.8, 2.0]]) { const top = V.at(x, z); chain(g, [x, top, z], [x, top - l, z], 0.14); ringV(g, x, top - l - 0.12, z, 0.12, 0.025, 10, 4); } });

  // light: a few guttering torches, cold moonlight, the harp's glow
  const torches = [[S.n, -1.3, 9], [S.n, -8.6, 0], [S.e, uOf(S.e, 0, 3.6), 8], [S.s, uOf(S.s, -3.0, 0), 6], [S.w, uOf(S.w, 0, 3.4), 7], [S.s, uOf(S.s, 8.5, 0), 0], [S.n, 8.6, 6]];
  for (const [w, u, l] of torches) { const q = wallMap(R, w).near(u, 0.3, 1.8, 3.2); if (q !== null) w.at(q, () => cresset(R, 0, 2.3, { light: l, r: 10, always: true, mat: 'minor_rust', glow: 0.015, off: 1.4, lit: l ? undefined : false })); }
  candleGroup(R, -1.4, 0, -6.5, { n: 4, s: 1.4, always: true, light: 2 });
  candleGroup(R, 6.6, 0, 2.2, { n: 3, s: 1.3, always: true });
  windowLight(R, { day: 20, moon: 50, r: 14, angle: 28, skew: -0.4, vol: 0.7, shaft: 0.5, len: 10 });
  const win = R.windows[0];
  if (win && !R.dry) R.onWall(win, () => R.fx.shaft([0, win.sill + win.h / 2, 0], [win.w * 0.4, 0, 0], [0, win.h * 0.4, 0], [-3.2, -(win.sill + win.h / 2), 8], { kind: 'beam', color: [0.5, 0.62, 1], a: 0.3, layers: 5, minK: 1 }));
  R.light(PIT.x - 1.5, 4.9, PIT.z - 3, { i: 16, r: 10, color: [0.6, 0.7, 1], mode: 'always', dir: [1.5, -4.9, 3], angle: 32, size: 0.8, flicker: 0, vol: 0.5 });
  R.light(1.2, 4.6, 0.8, { i: 12, r: 8, color: [1, 0.8, 0.55], mode: 'always', dir: [2.4, -2.4, 3.5], angle: 30, size: 0.8, flicker: 0.03, vol: 0.3 });
  if (!R.dry) { R.fx.mist(PIT.x - 3.5, 0.4, PIT.z - 2, 7, 6, [0.2, 0.24, 0.3], 0.12); R.fx.mist(4, 0.5, -2, 9, 7, [0.2, 0.22, 0.28], 0.1); }
  webs(R, [[R.x0, R.z0, 1, 1], [R.x1, R.z0, -1, 1], [R.x1, R.z1, -1, -1], [R.x0, R.z1, 1, -1]].flatMap(([x, z, a, b]) => [[[x + a * 0.03, 3.2, z + b * 0.03], [a, 0, 0], [0, -1, 0], 1.3], [[x + a * 0.03, 3.2, z + b * 0.03], [0, 0, b], [0, -1, 0], 1.2]]));
  motes(R, 0, 2.5, 0, [14, 4, 10], { rate: 8, color: [0.8, 0.85, 1], i: 0.3 });

  R.node(0.8, -3.2);
  R.view([-3.2, 2.4, -4.2], [1.2, 1.2, 3.4], 68);
  R.view([0.9, 1.7, -0.4], [3.6, 2.2, 4.3], 68);
  R.view([-2.5, 2.7, -0.4], [-1.0, -0.4, 2.3], 65);
}

export const trapDef = pooled({
  style: (S) => shell({ wall: 'minor_dstone', trim: 'minor_dtrim', floor: 'minor_dflags', ceiling: 'custom', ceilAt: trapVault(S.inner).at, glassTint: [0.7, 0.8, 0.9] }),
  look: { min: 0.5, bounce: [0.01, 0.01, 0.012], day: 0.2, base: [0.006, 0.0075, 0.011], fill: [0.003, 0.004, 0.006], haze: 0.012, topFall: 0.45, grime: 1, damp: 0.35 },
  reroute: true, fixtures: false, build: forbidden,
});
