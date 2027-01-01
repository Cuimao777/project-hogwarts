// Hogsmeade station: a curving platform, canopied station house, signal box, water tower and the boat landing.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, ATLAS } from './geo.js';
import { sides, wall, hole, windowIn, doorIn, gableRoof, hipRoof, chimney, finial, steps, quoins, archFill } from './arch.js';
import { lantern, wallLamp, bench, signBoard, scroll, placeLamp, placeBench, track, patch, lampPost } from './props.js';
import { strip } from './railway.js';
import { jetty, waterline } from './shore.js';

function stationHouse(g, grp, out, foot) {
  // front (+z) faces the platform
  const w = 22, d = 7, H = 4.2;
  g.m('rubble_dark'); g.c(0.95); g.b(-w / 2 - 0.1, foot, -d / 2 - 0.1, w / 2 + 0.1, 0.9, d / 2 + 0.1, { ch: 0.04, skip: 'y' });
  sides(g, w, d, (i, L) => {
    g.m('rubble_warm'); g.c(1); g.shift();
    let hs = [];
    if (i === 0) hs = [hole(-7.5, 0, 1.5, 2.6, { door: true }), hole(-4.3, 1.0, 1.6, 1.9), hole(0, 0, 2.2, 2.8, { door: true }), hole(4.3, 1.0, 1.6, 1.9), hole(7.5, 0, 1.5, 2.6, { door: true })];
    else if (i === 2) hs = [hole(0, 0, 2.0, 2.8, { door: true }), ...[-8, -4.5, 4.5, 8].map((x) => hole(x, 1.1, 1.3, 1.8))];
    else hs = [hole(0, 1.1, 1.3, 1.8)];
    if (g.lo) { wall(g, -L / 2, L / 2, 0.9, H); for (const h of hs) (h.door ? doorIn : windowIn)(g, h, { flat: true, group: grp, mat: h.door ? 'paint_green' : 'window_lit' }); return; }
    wall(g, -L / 2, L / 2, 0, H, hs, 0.25);
    for (const h of hs) {
      if (h.door) doorIn(g, h, { depth: 0.25, mat: 'paint_green', double: h.w > 1.8, tw: 0.2, step: false });
      else { windowIn(g, h, { depth: 0.25, group: grp, mat: 'window_lit', tw: 0.18, mullion: 'paint_cream' }); }
    }
    if (i === 0) {
      signBoard(g, 'waiting', -7.5, 3.3, 2.2, 0.1); signBoard(g, 'wayout', 0, 3.5, 2.0, 0.1); signBoard(g, 'notice', 2.4, 1.7, 1.1, 0.08, { h: 1.1 });
      // clock
      g.m('iron'); g.rod([-2.4, 3.6, 0], [-2.4, 3.6, 0.9], 0.03, 0.03, 5);
      g.in(-2.4, 3.15, 0.6, Math.PI / 2, () => { g.m('paint_green'); g.push(); g.rotateX(Math.PI / 2); g.rev([[0, -0.1], [0.42, -0.1], [0.42, 0.1], [0, 0.1]], 16); g.pop(); g.m('sign'); clockDisc(g, 0.37, 0.105); g.rotateY(Math.PI); clockDisc(g, 0.37, 0.105); });
      for (const x of [-9.6, 9.6, 6.0]) { const l = wallLamp(g, x, 3.1, 0, grp); if (g.first) out.lamps.push(g.tp(...l)); }
    }
    if (i === 2) { signBoard(g, 'station', 0, 3.55, 3.6, 0.1); for (const x of [-2.2, 2.2]) { const l = wallLamp(g, x, 3.0, 0, grp); if (g.first) out.lamps.push(g.tp(...l)); } }
  });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) quoins(g, sx * w / 2, sz * d / 2, 0.9, H, sx, sz);
  gableRoof(g, w, d, H, 3.6, { mat: 'slate', gable: 'rubble_warm', over: 0.6, verge: 0.5, barge: 'paint_cream', rafters: true, sag: 0.08, gableHoles: () => [hole(0, H + 0.7, 0.9, 1.2)], group: grp, win: { mat: 'window_lit' } });
  // central cross gable with a clock
  g.in(0, 0, 0, Math.PI / 2, () => {
    gableRoof(g, d + 0.6, 6.5, H, 3.9, { mat: 'slate', gable: 'rubble_warm', over: 0.3, verge: 0.6, barge: 'paint_cream', sag: 0.05, ice: false });
    for (const s of [-1, 1]) g.in(s * (d / 2 + 0.3), H + 1.5, 0, s * Math.PI / 2, () => { g.m('trim'); g.push(); g.rotateX(Math.PI / 2); g.rev([[1.0, -0.1], [1.0, 0.12], [0.85, 0.15]], 20); g.pop(); g.m('sign'); clockDisc(g, 0.85, 0.13); });
    for (const s of [-1, 1]) finial(g, s * (d / 2 + 0.9), H + 3.8, 0, 1.3);
  });
  for (const x of [-7, 7]) { const c = chimney(g, x, -0.6, H + 1.5, H + 5.4, { mat: 'rubble_warm', w: 1.6, d: 0.8, pots: 3 }); if (g.first) out.flues.push(c); }
  // entrance steps at the back
  g.m('trim'); g.c(0.85); g.in(0, 0, -d / 2, Math.PI, () => { const drop = out.backDrop; g.b(-2, -drop - 1, -0.1, 2, 0, 1.5, 0.03); g.translate(0, 0, 1.5); steps(g, 3.4, drop, Math.max(1, Math.round(drop / 0.18)), 0.34, { foot: 1 }); });
}

export function clockDisc(g, r, z) {
  const A = ATLAS.clock, n = g.seg(20, 8), c = g.vertex(0, 0, z, 0, 0, 1, (A.u0 + A.u1) / 2, (A.v0 + A.v1) / 2);
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, x = Math.cos(a), y = Math.sin(a); g.vertex(x * r, y * r, z, 0, 0, 1, lerp(A.u0, A.u1, 0.5 + x * 0.47), lerp(A.v0, A.v1, 0.5 + y * 0.47)); }
  for (let i = 0; i < n; i++) g.tri(c, c + 1 + i, c + 2 + i);
}

export function buildStation(S, ctx, rail) {
  const L = rail.L, ST = S.plan.station, R = rng('station');
  const q = L.nearest(ST.center[0], ST.center[1]), sd = q.o < 0 ? -1 : 1; // platform side
  // centre the platform on the level stretch
  let fa = q.s, fb = q.s; const y0 = L.y(q.s);
  while (fa > q.s - 150 && Math.abs(L.y(fa - 2) - y0) < 0.12) fa -= 2; while (fb < q.s + 150 && Math.abs(L.y(fb + 2) - y0) < 0.12) fb += 2;
  const len = Math.min(ST.length || 120, Math.max(80, fb - fa)), sc = clamp(q.s, fa + len / 2, Math.max(fa + len / 2, fb - len / 2));
  const s0 = sc - len / 2, s1 = sc + len / 2, edge = 1.65, top = 0.92, depth = 6.5;
  rail.stopS = sc; rail.platform = { s0, s1, side: sd };
  const grp = S.group('station', 'lamp'), hgrp = S.group('station_house', 'inn');
  const O = L.at(sc), F = S.frame(O[0], O[2], 0, O[1]); F.tag = 'grounds:station';
  const loc = (s, o, h = 0) => { const p = L.at(s, sd * o, h); return [p[0] - F.x, p[1] - F.y, p[2] - F.z]; };
  const W = (s, o, h = 0) => L.at(s, sd * o, h);
  const faceTrack = (s) => { const [dx, dz] = L.dir(s); return Math.atan2(dz * sd, -dx * sd); }; // yaw whose +z points from platform to track
  const rampL = 9;
  const hAt = (s) => top - (1 - smoothstep(0, 1, Math.min(s - s0, s1 - s) / rampL)) * 1.6;
  const back = (s) => edge + depth + 3.5 * smoothstep(30, 18, Math.abs(s - sc));
  const prof = (pr) => (sd > 0 ? pr : pr.slice().reverse().map(([o, h]) => [-o, h]));

  // ---- platform ----
  S.build('platform', F, (g) => {
    const st = g.lo ? 12 : 3;
    const mod = (o, h, s) => { const a = Math.abs(o); return [Math.sign(o) * (a > 50 ? back(s) + (a - 100) : a), h < -5 ? h + 10 : hAt(s) + h]; };
    g.m('flags'); g.c(0.8); strip(g, L, s0, s1, st, prof([[edge + 0.7, 0], [100, 0]]), O, { mod });
    g.m('trim'); g.c(1.0); strip(g, L, s0, s1, st, prof([[edge - 0.12, -0.2], [edge - 0.12, 0.01], [edge + 0.7, 0.01], [edge + 0.7, 0]]), O, { mod });
    g.m('brick_old'); g.c(0.9); strip(g, L, s0, s1, st, prof([[edge + 0.15, -13], [edge + 0.15, -0.2]]), O, { mod });
    strip(g, L, s0, s1, st, prof([[100, 0], [100, -13]]), O, { mod });
    // white safety line
    if (!g.lo) { g.m('paint_white'); g.c(0.8); strip(g, L, s0 + rampL, s1 - rampL, st, prof([[edge + 0.75, 0.012], [edge + 0.87, 0.012]]), O, { mod }); }
  }, { lods: [150, 600, 4000], ground: false, shadow: 300 });
  for (let s = s0; s < s1 - 0.1; s += 4.5) {
    const e = Math.min(s1, s + 4.5), m = (s + e) / 2, wd = back(m) - edge, c = edge + wd / 2;
    if (Math.abs(hAt(s) - hAt(e)) < 0.02) { const p = W(m, c, top - 1.5); S.col(ctx.collision.addBox(p, [2.4, 1.5, wd / 2], { yaw: L.yawX(m), tag: F.tag })); }
    else S.col(ctx.collision.addRamp(W(s, c, hAt(s)), W(e, c, hAt(e)), wd, { tag: F.tag }));
  }

  // ---- station house ----
  const hs = sc + 6, ho = back(hs) + 3.3, hp = W(hs, ho, top);
  const HF = S.frame(hp[0], hp[2], faceTrack(hs), hp[1]); HF.tag = 'grounds:station_house';
  const [lo] = HF.range(11, 4);
  const out = { lamps: [], flues: [], backDrop: Math.max(0.3, -HF.g(0, -7)) };
  S.build('station_house', HF, (g) => stationHouse(g, hgrp, out, lo - 2), { lods: [110, 450, 4000] });
  HF.solid(-11, lo - 2, -3.5, 11, 6, 3.5); HF.solid(-2, lo - 2, -5, 2, 0, -3.5); HF.ramp([0, -out.backDrop, -5 - out.backDrop * 1.9], [0, 0, -5], 3.4);
  S.buildings++; S.occupy(HF.x, HF.z, 14);
  for (const f of out.flues) S.smoke(HF.w(...f), { s: 0.9, k: 0.9 });
  for (const l of out.lamps) S.light(HF.w(...l), { i: 12, r: 12, group: hgrp, glow: 1.1 });
  S.perch(HF.w(-4, 7.85, 0), HF.yaw);

  // ---- canopy ----
  const c0 = sc - 22, c1 = sc + 26, ci = edge + 1.3, co = edge + depth + 3.3, colO = edge + 3.0;
  const roofY = (o) => top + 3.5 + (o < colO ? (colO - o) * 0.12 : (o - colO) * 0.1);
  const cl = [];
  S.build('canopy', F, (g) => {
    const st = g.lo ? 12 : 4;
    g.m('lead'); g.c(0.8); strip(g, L, c0, c1, st, prof([[ci, roofY(ci)], [colO, roofY(colO)], [co, roofY(co)]]), O);
    g.m('paint_cream'); g.c(0.7); g.ao(0.6); strip(g, L, c0, c1, st, prof([[co, roofY(co) - 0.12], [colO, roofY(colO) - 0.12], [ci, roofY(ci) - 0.12]]), O); g.ao(1);
    // dagger valance
    g.m('paint_cream'); g.c(0.9);
    for (const [o, flip] of [[ci, 0], [co, 1]]) {
      const yv = roofY(o);
      strip(g, L, c0, c1, st, prof(flip ? [[o, yv + 0.1], [o, yv - 0.45]] : [[o, yv - 0.45], [o, yv + 0.1]]), O);
      strip(g, L, c0, c1, st, prof(flip ? [[o - 0.03, yv - 0.45], [o - 0.03, yv + 0.1]] : [[o + 0.03, yv + 0.1], [o + 0.03, yv - 0.45]]), O);
      if (g.hi) for (let s = c0; s < c1 - 0.2; s += 0.3) { const a = loc(s, o, yv - 0.45), b = loc(s + 0.28, o, yv - 0.45), m = loc(s + 0.14, o, yv - 0.75); g.t3(a, b, m); g.t3(b, a, m); }
    }
    for (const s of [c0, c1]) { const a = loc(s, ci, roofY(ci)), b = loc(s, colO, roofY(colO)), c = loc(s, co, roofY(co)); for (const [p, r] of [[a, b], [b, c]]) { const dn = [0, -0.6, 0]; g.q(p, r, add(r, dn), add(p, dn)); g.q(r, p, add(p, dn), add(r, dn)); } }
    // columns, brackets, beams
    g.m('paint_green'); g.c(1); strip(g, L, c0, c1, st, [[sd * colO - 0.1, roofY(colO) - 0.45], [sd * colO - 0.1, roofY(colO) - 0.1]], O); strip(g, L, c0, c1, st, [[sd * colO + 0.1, roofY(colO) - 0.1], [sd * colO + 0.1, roofY(colO) - 0.45]], O);
    for (let s = c0 + 3; s <= c1 - 2; s += 6) {
      const p = loc(s, colO, top), h = roofY(colO) - top - 0.4;
      g.in(p[0], p[1], p[2], L.yawX(s) + (sd > 0 ? 0 : Math.PI), () => {
        g.m('paint_green'); g.c(1);
        g.rev(g.hi ? [[0.2, 0], [0.2, 0.15], [0.14, 0.25], [0.13, 0.9], [0.16, 0.95], [0.1, 1.05], [0.085, h - 0.3], [0.15, h - 0.15], [0.17, h], [0, h]] : [[0.16, 0], [0.1, h]], g.seg(10, 5));
        if (!g.lo) {
          g.beam([0, h + 0.3 + (colO - ci) * 0.12, -(colO - ci)], [0, h + 0.25, 0], 0.1, 0.2, { ch: 0 }); g.beam([0, h + 0.25, 0], [0, h + 0.25 + (co - colO) * 0.1, co - colO], 0.1, 0.22, { ch: 0 });
          for (const e of [-1, 1]) { g.tube(spline([[0, h - 1.0, 0], [e * 0.3, h - 0.35, 0], [e * 1.1, h - 0.02, 0]], 5), 0.035, { seg: 4 }); if (g.hi) scroll(g, e * 0.3, h - 0.25, 0.16, e > 0 ? Math.PI : 0, 1, -e, 0.018); }
          g.tube(spline([[0, h - 1.2, 0], [0, h - 0.3, 0.5], [0, h + 0.35, 1.8]], 5), 0.04, { seg: 4 });
          g.tube(spline([[0, h - 1.0, 0], [0, h - 0.3, -0.4], [0, h + 0.35, -1.3]], 5), 0.035, { seg: 4 });
        }
        if (s + 6 <= c1 - 2) { g.m('iron'); g.rod([3, h + 0.5, 2.2], [3, h - 0.1, 2.2], 0.015, 0.015, 3); const l = lantern(g, 3, h - 0.95, 2.2, 1.15, grp, { glow: 'lamp' }); if (g.first) cl.push(g.tp(...l)); }
      });
    }
  }, { lods: [120, 500, 4000], ground: false });
  for (const l of cl) S.light(F.w(...l), { i: 14, r: 13, group: grp, glow: 1.2, far: 700 });
  for (let s = c0 + 3; s <= c1 - 2; s += 6) S.col(ctx.collision.addCylinder(W(s, colO, top), 0.18, 3.5, { tag: F.tag }));

  // ---- platform furniture ----
  for (let s = s0 + 12, k = 0; s < s1 - 10; s += 13, k++) {
    if (s > c0 - 3 && s < c1 + 3) continue;
    const p = W(s, edge + depth - 1.2, top); placeLamp(S, p[0], p[2], faceTrack(s), 'lamp', { y: p[1], group: grp, i: 13, r: 14, glow: 1.3, far: 700 });
  }
  for (const ds of [-40, -16, -4, 14, 36]) { const p = W(sc + ds, edge + depth - 0.8 + (Math.abs(ds) < 18 ? 1.5 : 0), top); placeBench(S, p[0], p[2], faceTrack(sc + ds), 'bench', p[1]); }
  for (const [n, ds, o, r] of [['trolley', -10, 5.5, 1.4], ['trolley', 20, 5.2, 1.7], ['trunk_l', -30, 6.5, 0.4], ['trunk_s', 8, 8.5, 2], ['trunk_l', 44, 6.8, 1], ['crate', 50, 6.8, 0.2], ['crate_l', 51.5, 6.6, 0.1], ['barrel', -50, 7, 0], ['sacks', -48, 6.8, 1]]) { const p = W(sc + ds, o, top); S.prop(n, p[0], p[1], p[2], faceTrack(sc + ds) + r); }
  // running-in boards and back fence
  const exits = [sc - 34, sc + 34];
  S.build('platform_fence', F, (g) => {
    for (const ds of [-44, 44]) { const p = loc(sc + ds, edge + depth - 0.6, top); g.in(p[0], p[1], p[2], faceTrack(sc + ds), () => { g.m('paint_green'); for (const e of [-1.6, 1.6]) g.beam([e, 0, 0], [e, 2.9, 0], 0.14); signBoard(g, 'station', 0, 2.3, 4.2, 0.1, { always: true, frame: 'paint_green' }); g.rotateY(Math.PI); signBoard(g, 'station', 0, 2.3, 4.2, 0.02, { frame: 'paint_green' }); }); }
    for (let s = s0 + rampL; s < s1 - rampL; s += 2.5) {
      if (Math.abs(s + 1.25 - hs) < 12.5 || exits.some((e) => Math.abs(s + 1.25 - e) < 2.6)) continue;
      const a = loc(s, back(s) - 0.15, top), b = loc(s + 2.5, back(s + 2.5) - 0.15, top);
      g.m('paint_cream'); g.c(0.8);
      g.beam(a, add(a, [0, 1.25, 0]), 0.12, 0.12, { ch: 0 });
      for (const y of [0.35, 1.0]) g.beam(add(a, [0, y, 0]), add(b, [0, y, 0]), 0.05, 0.09, { ch: 0, skip: 'yY' });
      if (g.hi) for (let i = 1; i < 12; i++) { const p = mix3(a, b, i / 12); g.beam(add(p, [0, 0.08, 0]), add(p, [0, 1.15, 0]), 0.07, 0.025, { ch: 0, skip: 'y' }); }
      if (g.first) { const A = F.w(...a), B = F.w(...b); S.col(ctx.collision.addWall([A[0], A[2]], [B[0], B[2]], A[1], A[1] + 1.2, 0.2, { tag: F.tag })); }
    }
    // exit steps down to the forecourt
    for (const e of exits) {
      const p = loc(e, back(e), top), w = W(e, back(e) + 4), drop = Math.max(0.3, p[1] + F.y - S.H(w[0], w[2]));
      g.in(p[0], p[1], p[2], faceTrack(e) + Math.PI, () => { g.m('trim'); g.c(0.85); steps(g, 4.5, drop, Math.max(2, Math.round(drop / 0.18)), 0.36, { foot: 1.5 }); });
      if (g.first) S.col(ctx.collision.addRamp(W(e, back(e) + drop * 2, top - drop), W(e, back(e) - 0.1, top), 4.5, { tag: F.tag }));
    }
  }, { lods: [80, 350, 1500], ground: false });

  // ---- opposite side: signal box, water tower, goods shed ----
  const opp = (s, o) => { const p = L.at(s, -sd * o); return S.frame(p[0], p[2], faceTrack(s) + Math.PI); };
  { const B = opp(s1 + 8, 8); B.tag = 'grounds:signalbox'; let flue;
    S.build('signal_box', B, (g) => {
      const w = 7, d = 4.2;
      g.m('brick_old'); g.b(-w / 2, -3, -d / 2, w / 2, 3, d / 2, { ch: 0.03, skip: 'y' });
      g.m('paint_cream'); g.c(0.85); g.b(-w / 2 - 0.1, 3, -d / 2 - 0.1, w / 2 + 0.1, 4, d / 2 + 0.1, 0.02);
      sides(g, w + 0.2, d + 0.2, (i, L2) => { g.m('window_lit'); g.group = hgrp; g.c(1); if (i === 2) { g.group = 0; g.m('boards'); g.q([-L2 / 2, 4, 0], [L2 / 2, 4, 0], [L2 / 2, 5.6, 0], [-L2 / 2, 5.6, 0]); } else { const n = Math.round(L2 / 1.4); for (let k = 0; k < n; k++) g.pane(-L2 / 2 + (k * L2) / n, 4, -L2 / 2 + ((k + 1) * L2) / n, 5.6, -0.05); }
        g.group = 0; g.m('paint_green'); if (!g.lo) for (let k = 0; k <= Math.round(L2 / 1.4); k++) { const x = -L2 / 2 + (k * L2) / Math.round(L2 / 1.4); g.b(x - 0.06, 4, -0.1, x + 0.06, 5.6, 0.03, 0); } if (i === 0) signBoard(g, 'station', 0, 3.5, 3, 0.06); });
      g.m('paint_green'); g.b(-w / 2 - 0.12, 5.6, -d / 2 - 0.12, w / 2 + 0.12, 6, d / 2 + 0.12, 0.02);
      hipRoof(g, w + 0.2, d + 0.2, 6.1, 2.2, { mat: 'slate', over: 0.6 });
      flue = chimney(g, -2, -1.2, 6, 9, { mat: 'brick_old', w: 0.7, d: 0.7 });
      if (!g.lo) { g.m('timber'); for (let i = 0; i < 14; i++) g.b(w / 2 + 0.2, i * 0.215, 3 - i * 0.3 - 0.3, w / 2 + 1.2, i * 0.215 + 0.05, 3 - i * 0.3, 0); g.b(w / 2, 2.9, -2.2, w / 2 + 1.3, 3.02, -1.1, 0); g.beam([w / 2 + 1.25, -0.2, 3], [w / 2 + 1.25, 2.9, -1.2], 0.08, 0.25); g.beam([w / 2 + 1.25, 1, 3], [w / 2 + 1.25, 4, -1.2], 0.06); g.beam([w / 2 + 1.25, -1, -2.1], [w / 2 + 1.25, 4, -2.1], 0.1); }
    }, { lods: [90, 400, 3000] });
    B.solid(-3.5, -3, -2.1, 3.5, 7, 2.1); S.buildings++; S.smoke(B.w(...flue), { s: 0.6, k: 0.6 }); S.occupy(B.x, B.z, 8); }
  { const B = opp(s1 - 14, 5.5); B.tag = 'grounds:watertower';
    S.build('water_tower', B, (g) => {
      g.m('rubble'); g.b(-2, -3, -2, 2, 5.5, 2, { ch: 0.05, skip: 'y' });
      g.m('trim'); g.c(0.8); g.b(-2.3, 5.5, -2.3, 2.3, 5.9, 2.3, 0.05);
      g.m('iron'); g.c(1); g.b(-2.5, 5.9, -2.5, 2.5, 8.6, 2.5, 0.04);
      if (g.hi) for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * Math.PI / 2, () => { for (let x = -2.5; x <= 2.51; x += 1.25) g.b(x - 0.05, 5.9, 2.5, x + 0.05, 8.6, 2.58, 0); g.b(-2.5, 7.2, 2.5, 2.5, 7.3, 2.58, 0); });
      hipRoof(g, 5, 5, 8.7, 1.3, { mat: 'lead', over: 0.2, hips: false });
      g.m('iron'); g.c(1); g.tube(spline([[0, 6.3, 2.4], [0, 6.3, 3.6], [0, 6.0, 4.6]], 6), 0.16, { seg: 8 });
      g.m('leather'); g.tube(spline([[0, 6.0, 4.6], [0, 5.4, 4.8], [0.1, 4.6, 4.7]], 5), 0.15, { seg: 8, cap: true });
      if (!g.lo) { g.in(0, 0, 2, 0, () => doorIn(g, hole(0, 0, 1.1, 2.1, { door: true }), { flat: true, trim: 'trim' })); g.m('iron'); for (const x of [-0.25, 0.25]) g.rod([2.7 + 0, 0, x], [2.7, 8.8, x], 0.025, 0.025, 4); if (g.hi) for (let y = 0.3; y < 8.8; y += 0.35) g.rod([2.7, y, -0.25], [2.7, y, 0.25], 0.015, 0.015, 3); }
    }, { lods: [90, 400, 3000] });
    B.solid(-2, -3, -2, 2, 9, 2); S.buildings++; }
  { const B = opp(sc - 30, 14); B.tag = 'grounds:goodsshed';
    S.build('goods_shed', B, (g) => {
      const w = 16, d = 8;
      g.m('rubble_dark'); g.b(-w / 2, -3, -d / 2, w / 2, 1.1, d / 2 + 2, { ch: 0.05, skip: 'y' });
      sides(g, w, d, (i, L2) => { g.m('boards'); g.c(0.9); g.shift(); const hs2 = i === 0 ? [hole(-4, 1.1, 3.2, 3, { door: true }), hole(4, 1.1, 3.2, 3, { door: true })] : []; if (g.lo) { wall(g, -L2 / 2, L2 / 2, 1.1, 5); return; } wall(g, -L2 / 2, L2 / 2, 1.1, 5, hs2, 0.15); for (const h of hs2) doorIn(g, h, { depth: 0.15, double: true, mat: 'paint_red', trim: 'timber_dark', step: false }); });
      gableRoof(g, w, d, 5, 3.2, { mat: 'slate_green', gable: 'boards', over: 1.2, verge: 0.5, mossy: 0.4 });
      // coal staithe
      g.m('timber_dark'); g.b(w / 2 + 3, -1, -3, w / 2 + 3.2, 1.4, 3, 0);
      g.b(w / 2 + 3, -1, -3.2, w / 2 + 10, 1.4, -3, 0); g.b(w / 2 + 10, -1, -3, w / 2 + 10.2, 1.4, 3, 0);
      g.m('coal'); g.surf(8, 6, (u, v) => [lerp(w / 2 + 3.2, w / 2 + 10, u), Math.sin(u * Math.PI) * (0.6 + v) * 1.3 + noise2(u * 6, v * 6) * 0.2 - 0.2, lerp(3, -3, v)]);
    }, { lods: [90, 400, 3000] });
    B.solid(-8, -3, -4, 8, 6, 4); B.solid(-8, -3, 4, 8, 1.1, 6); B.solid(11, -1, -3, 18, 1.4, 3); S.buildings++; S.occupy(B.x, B.z, 12);
    for (let i = 0; i < 6; i++) S.fprop(B, R.pick(['crate', 'crate_l', 'barrel', 'sacks']), -7 + i * 2.7 + R(), 1.1, 5 + R() * 0.4, R() * 3); }

  // ---- forecourt and approaches ----
  const road = S.plan.pathById.station_road, bpath = S.plan.pathById.station_path;
  const foot = (e) => { const p = W(e, back(e) + 5); return [p[0], p[2]]; };
  const ex = exits.map(foot);
  const nearEx = (p) => ex.slice().sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[2]) - Math.hypot(b[0] - p[0], b[1] - p[2]))[0];
  const r0 = road ? [road.samples[0][0], road.samples[0][2]] : ST.center, b0 = bpath ? [bpath.samples[0][0], bpath.samples[0][2]] : ST.center;
  const link = []; for (let s = exits[0]; s <= exits[1]; s += 6) { const p = W(s, Math.max(back(s) + 6, ho + 9)); link.push([p[0], p[2]]); }
  S.build('forecourt', null, (g) => {
    track(g, S, [ex[0], ...link, ex[1]], 4, { mat: 'gravel', step: 3, lift: 0.1 });
    track(g, S, [nearEx(r0), r0], 4.5, { mat: 'gravel', step: 3, lift: 0.1 }); track(g, S, [nearEx(b0), b0], 2.6, { step: 3, lift: 0.1 });
    const c = HF.w2(0, -12); patch(g, S, null, c[0], c[1], 13, 9, { mat: 'gravel', seed: 4, lift: 0.09, n: g.hi ? 28 : 12 });
    track(g, S, [c, r0], 5, { mat: 'gravel', step: 3, lift: 0.1 });
  }, { lods: [250, 1500], ground: false, opts: { castShadow: false } });
  S.addClear([ex[0], ...link, ex[1]], 2.5, 'forecourt');
  for (const [n, x, z, r] of [['cart_sacks', 9, -13, 1.2], ['cart_none', -10, -14, -1.3], ['trunk_l', 4, -9.5, 0.3], ['trunk_s', 5.2, -10, 1.2], ['trough', -14, -8, 0]]) { const [wx, wz] = HF.w2(x, z); if (S.clear(wx, wz, 'forecourt') > 0.5) S.put(n, wx, wz, HF.yaw + r); }
  for (const x of [-6, 6]) { const [wx, wz] = HF.w2(x, -16); placeLamp(S, wx, wz, HF.yaw, 'lamp', { group: grp }); }
  const plat = W(sc - 8, edge + 4, top);
  if (ctx.nav.getNode('ext:station_platform')) { const e = nearEx(r0), ei = exits[ex.indexOf(e)]; S.renav('ext:station_platform', plat, [[e[0], S.H(e[0], e[1]), e[1]], W(ei, back(ei) - 1, top)]); }
  S.place('hogsmeade_station', ST.name, plat, { kind: 'station', radius: 60, center: ST.center, yaw: faceTrack(sc) });
  S.place('station_platform', 'Hogsmeade Station Platform', plat, { kind: 'platform', radius: 50, from: W(s0, edge + 3, top), to: W(s1, edge + 3, top) });
  S.view('station', W(sc - 38, edge + 1.6, top + 1.9), W(sc + 10, edge + 2.5, top + 2.4), 60);
  { const t = W(sc + 5, 4, 2); let best = null, bs = 1e9;
    for (const [al, o, up] of [[-70, -55, 22], [-60, -40, 26], [-50, -30, 30], [60, -35, 28], [-80, -18, 24], [-40, 45, 30], [50, 40, 32]]) { const p = L.at(sc + al, sd * o, up); p[1] = Math.max(p[1], S.H(p[0], p[2]) + 8); const s = S.treesBetween(p, t) * 5 + Math.abs(al + 70) * 0.02 + up * 0.05; if (s < bs) { bs = s; best = p; } }
    S.view('station_wide', best, t, 55); }

  // ---- path to the boats and the landing ----
  if (bpath) {
    const sm = bpath.samples;
    for (let i = 3; i < sm.length - 1; i += 5) { const a = sm[i], b = sm[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), k = i % 2 ? 1 : -1, x = a[0] - (dz / l) * 2.3 * k, z = a[2] + (dx / l) * 2.3 * k; placeLamp(S, x, z, Math.atan2(a[0] - x, a[2] - z), 'woodlamp', { group: grp, i: 10 }); }
  }
  if (ST.landing) {
    const e = bpath ? bpath.samples[bpath.samples.length - 1] : [ST.landing[0] + 10, 0, ST.landing[2] + 10];
    let dx = ST.landing[0] - e[0], dz = ST.landing[2] - e[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const [wx, wz] = waterline(S, e[0] - dx * 10, e[2] - dz * 10, dx, dz);
    const J = jetty(S, 'landing_jetty', wx, wz, Math.atan2(dx, dz), { w: 3, min: Math.max(12, l), max: 24, depth: 3, head: 5, berths: 4, lamps: 3, group: grp, deck: 1.0 });
    S.place('boat_landing', 'Boat Landing', J.end, { kind: 'jetty', radius: 15, start: J.start });
    const n = ctx.nav.getNode('ext:boat_landing'); if (n) n.pos = [...J.end];
    S.view('landing', J.F.w(14, 4, J.z1 + 14), J.F.w(0, 2, 4), 55);
  }
}
