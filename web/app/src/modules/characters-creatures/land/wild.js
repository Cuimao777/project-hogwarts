// Deep-forest presences: centaurs and giant spiders.
import { Geo, K, chainSkin } from '../core/geo.js';
import { Skeleton, Pose, qEuler, qMul, qRot, qFromTo, qAlign, qAxis, ik2 } from '../core/rig.js';
import { humanRig, buildHead, buildTorso, buildArms } from '../core/human.js';
import { quadRig } from './quad.js';
import { Body, hairLock, solidLock, eye } from './body.js';
import { equineDef, sculptBarrel, equineLegs, equineSkin, horseTail } from './equine.js';
import { exitOut } from '../core/sdf.js';
import { add, sub, mul, mad, norm, mix3, cross, dist, lerp, smooth, gauss, sat, clamp, fract, rng, jitterCol, noise3, TAU, PI, col as col8 } from '../core/util.js';

// ------------------------------------------------------------------ centaur
export function buildCentaur(lods = [0, 1, 2]) {
  const o = { girth: 0.95, leg: 0.92, tune: { headComp: 0, nod: 0 } };
  const D = equineDef(o); D.neck = []; delete D.jaw; D.head = [0, 1.45, 0.66]; D.nose = [0, 1.5, 0.7];
  const R = quadRig(D), B = new Body(R);
  sculptBarrel(B, D, o);
  const wy = D.spine[1] + 0.26;
  B.on(R.chest).cone([0, wy - 0.25, 0.62], [0, wy - 0.08, 0.68], 0.21, 0.19, { k: 0.12, flat: [1.1, 0.85] });
  B.on(R.tail[0]).cone(add(D.tail[0], [0, -0.03, 0.08]), D.tail[1], 0.07, 0.045, { k: 0.06 });
  equineSkin(B, D);
  B.segs = B.segs.filter((s) => s.b !== R.head);
  const H = humanRig(R.skel, { at: [0, wy, 0.69], s: 1.38, bulk: 1.2, parent: R.chest, armDrop: 1.2 });
  const bowB = R.skel.add('bow', H.B.hand, H.J.wr);
  R.extra = (poser, st) => {
    const P = poser.pose, b = H.B, t = st.t, aim = st.aim || 0;
    const sw = Math.sin(st.phase * TAU) * st.move;
    P.rot(b.spine, qEuler(st.lookYaw * 0.2 - aim * 0.5, 0.05 + st.move * st.gait * 0.08 - (st.pitch || 0) * 0, 0));
    P.rot(b.chest, qEuler(st.lookYaw * 0.2 - aim * 0.6 + sw * 0.05, Math.sin(t * 1.5) * 0.015, 0));
    P.rot(b.neck, qEuler(st.lookYaw * 0.3 + aim * 0.5, st.lookPitch * 0.5, 0));
    P.rot(b.head, qEuler(st.lookYaw * 0.3 + aim * 0.6, st.lookPitch * 0.5, 0));
    P.evaluate(b.pelvis, b.arm);
    for (let i = 0; i < 2; i++) {
      const sx = i ? -1 : 1, M = (v) => [v[0] * sx, v[1], v[2]];
      const sh = P.xf(b.chest, M(H.J.sh));
      let h = i ? [-0.27, -0.02, 0.1 + sw * 0.1] : [0.28, 0.08, 0.22 - sw * 0.06];
      h = mix3(h, i ? [-0.12, 0.45, 0.12] : [0.62, 0.45, 0.25], aim);
      const { mid, end } = ik2(sh, P.xf(b.chest, H.W(...h)), H.l1, H.l2, norm([sx * 0.4, -1, -0.5]));
      const q2 = qFromTo(M(H.foreDir), norm(sub(end, mid)));
      P.place(b.arm + i, sh, qFromTo(M(H.armDir), norm(sub(mid, sh)))); P.place(b.fore + i, mid, q2); P.place(b.hand + i, end, q2);
      if (!i) P.place(bowB, add(end, qRot(q2, mul(H.foreDir, 0.08))), qMul(P.getQ(b.chest), qEuler(aim * 1.3, lerp(1.1, 0, aim), 0)));
    }
  };
  const geos = lods.map((lod) => {
    const g = new Geo(16000), rnd = rng('centaur'), hl = lod ? 1 : 0;
    g.kind(K.FUR);
    B.mesh(g, { h: [0.026, 0.045, 0.08][lod], aoDist: 0.25, attr: (pen, p, n, ao) => { pen.c = [smooth(0, -0.8, n[1]) * 0.6, 0, 0, 1]; pen.e = [ao, smooth(wy - 0.12, wy - 0.02, p[1]) * smooth(0.45, 0.55, p[2]), 0, 0]; } });
    equineLegs(g, R, lod, { attr: (pen, u) => { pen.c = [0, 0, smooth(1.7, 2.4, u) * 0.7, 1]; } });
    horseTail(g, R, D, lod, rnd, { len: 1.15, alt: 1 });
    // human skin uses PLAIN with e.y -> X1 ; hair uses X2 via... keep skin on SKIN kind with e.y = 1
    const paint = (pen, part, p, n, I) => { if (part === 'eye') return; pen.c = [0, 0, (I.eye || 0) * 0.5 + (I.mouth || 0) * 0.5, 0]; pen.e = [pen.e[0], 1, 0, 0]; };
    H.headWrap = null;
    buildHead(g, H, { kind: K.SKIN, paint, lod: hl, eyeSub: 0 });
    buildTorso(g, H, { kind: K.SKIN, paint, lod: hl, muscle: true, y0: -0.1 });
    buildArms(g, H, { kind: K.SKIN, paint, lod: hl, thick: 1.1, curl: 0.8 });
    // hair & beard
    const hc = H.J.hc, s = H.s, hb = (pen) => { pen.bones = [H.B.head, 0, 0, 0]; pen.w = [1, 0, 0, 0]; };
    const hs = (pen, v) => chainSkin(pen, v, [[0.2, H.B.head], [0.8, H.B.chest]]);
    g.kind(K.FUR); g.bone(H.B.head);
    g.patch(hl ? 10 : 20, hl ? 5 : 8, (u, v) => { const a = u * TAU, el = lerp(1.55, -0.4 + 0.95 * smooth(0.1, 0.9, Math.cos(a)), v); const d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)]; return mad(hc, d, Math.min(0.13 * s, exitOut(H.headField, hc, d, 0.14 * s)) + 0.012 * (1 - v * 0.7)); },
      { wrap: true, inside: hc, attr: (pen) => { pen.c = [0, 0, 0, 0]; pen.e = [1, 0, 1, 0]; } });
    const nl = [26, 10, 5][lod];
    for (let i = 0; i < nl; i++) {
      const a = lerp(1.2, TAU - 1.2, i / (nl - 1)), sa = Math.sin(a) * s / 1.12, ca = Math.cos(a) * s / 1.12, l = rnd.range(0.3, 0.45);
      const pts = [add(hc, [sa * 0.07, 0.07 * s, ca * 0.08]), add(hc, [sa * 0.11, -0.02, ca * 0.12 - 0.01]), add(hc, [sa * 0.15, -l * 0.6, Math.min(ca * 0.14, 0) - 0.08]), add(hc, [sa * 0.17, -l, Math.min(ca * 0.14, 0) - 0.13])];
      if (lod < 2) hairLock(g, pts, 0.05, { side: [ca, 0, -sa], skin: hs, seed: rnd(), c: [1, 0, 0, 0], cross: false, segs: 5 });
      if (i % 2 === 0 || lod === 2) solidLock(g, pts, 0.035, { skin: hs, attr: (pen) => { pen.e = [0.8, 0, 1, 0]; } });
    }
    if (lod < 2) for (let i = 0; i < 9; i++) { const a = lerp(-1.3, 1.3, i / 8), p0 = add(hc, [Math.sin(a) * 0.06 * s, -0.07 * s - Math.cos(a) * 0.03, Math.cos(a) * 0.075 * s]); solidLock(g, [p0, add(p0, [0, -0.05, 0.015]), add(p0, [-p0[0] * 0.3, -0.1 - 0.05 * Math.cos(a), 0.02])], 0.022, { skin: hb, attr: (pen) => { pen.e = [0.8, 0, 1, 0]; } }); }
    // baldric, quiver, bow
    g.solid(col8('#4a3222')); g.bone(H.B.chest);
    g.tube([H.W(0.2, 0.3, -0.16), H.W(-0.12, -0.02, -0.17)].reverse(), 0.05, 0.06, { seg: 8, rings: 3 });
    if (lod < 2) for (let i = 0; i < 5; i++) { g.solid(col8('#b8b0a0')); g.bone(H.B.chest); const b = H.W(0.2 + rnd.sym(0.03), 0.3, -0.16 + rnd.sym(0.03)); g.tube([b, add(b, [0.1, 0.12, 0])], 0.012, 0.015, { seg: 4, rings: 1 }); }
    g.solid(col8('#5a3c24'), 0.3); g.bone(bowB);
    const w = H.J.wr, bow = []; for (let i = 0; i <= 8; i++) { const t = i / 4 - 1; bow.push(add(w, [0, t * 0.8, -0.22 * t * t + 0.04 * Math.sin(Math.abs(t) * PI)])); }
    g.tube(bow, (t) => 0.02 - 0.012 * Math.abs(t * 2 - 1), 0, { seg: hl ? 4 : 6, rings: hl ? 8 : 16 });
    if (!hl) { g.solid([0.5, 0.48, 0.42]); g.bone(bowB); g.tube([bow[0], bow[8]], 0.003, 0.003, { seg: 3, rings: 1, round: false }); }
    return g;
  });
  return { rig: R, skel: R.skel, geos, radius: 2.5 };
}

const CENT = [['#5e3622', '#9a6e54', '#6a2e18'], ['#1f1c1b', '#7a5640', '#151312'], ['#a07c4a', '#a88064', '#c8bca0']];
export function centaurLook(R, i) {
  const c = CENT[(i ?? ((R() * 3) | 0)) % 3];
  return { dorsal: c[0], ventral: jitterCol(c[0], R, 0.05).map((v) => v * 1.2), dark: '#1a1412', scale: 5, pattern: 0.6, p1: [3, 0.9, 0.5, 0.5], x1: c[1], x2: c[2], keratin: '#2a2420', iris: '#3a2a1a', pupil: 0.4, rough: 0.6, sheen: 0.4,
    d0: [0, 0, 0.02, 0], d1: [0.01, 0.6, 1.2, R() * 9], seed: R() * 9 };
}

// ------------------------------------------------------------------ giant spider
export function spiderState() { return { ...{ phase: 0, move: 0, gait: 0, t: 0, rear: 0, crouch: 0, jaw: 0, lookYaw: 0, alert: 0, lie: 0, sleep: 0 } }; }

export function buildSpider(lods = [0, 1, 2]) {
  const sk = new Skeleton(), R = { skel: sk, height: 0.8, legs: [] };
  const c = [0, 0.75, 0.2];
  R.root = sk.add('root', null, c);
  R.abd = sk.add('abd', 'root', [0, 0.8, -0.2]);
  R.fang = sk.pair('fang', 'root', [0.1, 0.68, 0.68]);
  R.palp = sk.pair('palp', 'root', [0.2, 0.68, 0.6]);
  const angs = [0.55, 1.15, 1.85, 2.45], lens = [1.9, 1.7, 1.6, 1.85];
  for (let i = 0; i < 4; i++) {
    const a = angs[i], d = [Math.sin(a), 0, Math.cos(a)], L = lens[i];
    const hip = add([0, 0.72, 0.38 - i * 0.13], mul(d, 0.25));
    const knee = add(mad(hip, d, L * 0.42), [0, 0.62, 0]), ank = add(mad(hip, d, L * 0.85), [0, 0.05, 0]), foot = [hip[0] + d[0] * L, 0, hip[2] + d[2] * L];
    const b0 = sk.pair('l' + i + 'a', 'root', hip), b1 = sk.pair('l' + i + 'b', b0, knee), b2 = sk.pair('l' + i + 'c', b1, ank);
    for (let s = 0; s < 2; s++) { const M = (p) => [s ? -p[0] : p[0], p[1], p[2]]; const J = [hip, knee, ank, foot].map(M);
      R.legs.push({ i, s, J, b: [b0 + s, b1 + s, b2 + s], l: [dist(J[0], J[1]), dist(J[1], J[2]), dist(J[2], J[3])], d: [0, 1, 2].map((k) => norm(sub(J[k + 1], J[k]))), out: M(d), off: ((i + s) % 2) * 0.5 + i * 0.06 }); }
  }
  const B = new Body(R, 0.08);
  B.on(R.root).ell([0, 0.76, 0.22], [0.36, 0.2, 0.45]).ell([0, 0.84, 0.48], [0.24, 0.17, 0.24]);
  B.sub([0, 0.98, 0.15], [0.05, 0.05, 0.08], { k: 0.06 });
  for (let i = 0; i < 4; i++) B.cone2([0.05, 0.93, 0.15], [0.3 * Math.sin(angs[i]), 0.86, 0.3 - i * 0.12 + 0.2 * Math.cos(angs[i])], 0.03, 0.04, { k: 0.05 });
  B.on(R.abd).cone([0, 0.78, -0.15], [0, 0.85, -0.35], 0.1, 0.14, { k: 0.05 }).ell([0, 1.0, -0.95], [0.58, 0.52, 0.75], { rot: [0, 0.15, 0] }).ell([0, 1.08, -0.7], [0.55, 0.45, 0.45], { k: 0.15 });
  const geos = lods.map((lod) => {
    const g = new Geo(12000), rnd = rng('spider');
    g.kind(K.CHITIN);
    const res = B.mesh(g, { h: [0.035, 0.06, 0.11][lod], soft: 0.05, aoDist: 0.3, attr: (pen, p, n, ao) => {
      const ab = p[2] < -0.25, chev = ab ? smooth(0.3, 0.7, Math.sin((p[2] + Math.abs(p[0]) * 0.9) * 16)) * smooth(0.35, 0.1, Math.abs(p[0])) * smooth(0.3, 0.7, n[1]) : gauss(p[0], 0, 0.06) * smooth(0.5, 0.9, n[1]);
      pen.c = [smooth(0, -0.7, n[1]), chev, 0, 1]; pen.e = [ao, 0, 0, 0];
    } });
    // bristles
    if (lod === 0) for (let i = 0; i < 260; i++) {
      const vi = res.base + ((rnd() * res.count) | 0), p = g.pos(vi), n = g.nrm(vi); if (n[1] < -0.3) continue;
      const l = rnd.range(0.08, 0.16);
      hairLock(g, [p, add(mad(p, n, l * 0.35), [0, 0, -l * 0.5]), add(mad(p, n, l * 0.5), [0, 0, -l * 1.1])], 0.06, { segs: 2, cross: false, seed: rnd(), side: [1, 0, 0.3], skin: (pen) => g.penWeightsFrom(vi), flutter: 0.2, c: [0, 1, 0, 0] });
    }
    for (let i = 0; i < 4; i++) g.sym(() => {
      const L = R.legs[i * 2], J = L.J, k = (a, b, t, r) => [...mix3(J[a], J[b], t), r, r];
      g.kind(K.FUR);
      const keys = [k(0, 1, -0.1, 0.1), k(0, 1, 0.35, 0.115), k(0, 1, 0.85, 0.088), k(0, 1, 1, 0.092), k(1, 2, 0.2, 0.082), k(1, 2, 0.85, 0.062), k(1, 2, 1, 0.064), k(2, 3, 0.5, 0.048), k(2, 3, 1, 0.012)];
      const Lf = g.loft(keys, { seg: [10, 6, 4][lod], rings: [32, 16, 8][lod], capStart: 0.03, attr: (pen, t, th, p) => {
        const u = t < 0.375 ? t / 0.375 : t < 0.75 ? 1 + (t - 0.375) / 0.375 : 2 + (t - 0.75) / 0.25;
        chainSkin(pen, u, [[0.85, L.b[0]], [1.15, L.b[1]], [1.85, L.b[1]], [2.15, L.b[2]]]);
        pen.c = [0, 0.6 * (gauss(u, 1.05, 0.07) + gauss(u, 2.05, 0.07)), 0, 1]; pen.e = [1, 0, 0, 0]; } });
      if (lod === 0) for (let j = 0; j < 34; j++) {
        const t = rnd.range(0.1, 0.9), th = rnd() * TAU, p = Lf.point(t, th), n = Lf.normal(t, th), T = Lf.frame(t).T, b = L.b[t < 0.375 ? 0 : t < 0.75 ? 1 : 2];
        hairLock(g, [mad(p, n, -0.02), mad(mad(p, n, 0.035), T, 0.08), mad(mad(p, n, 0.05), T, 0.17)], 0.05, { segs: 2, cross: false, seed: rnd(), side: cross(n, T), skin: (pen) => { pen.bones = [b, 0, 0, 0]; pen.w = [1, 0, 0, 0]; }, flutter: 0, c: [0, 1, 0, 0] });
      }
    }, sk.map);
    g.sym(() => {
      g.kind(K.CHITIN); g.bone(R.fang); g.pen.c = [0, 0, 0.3, 1];
      g.tube([[0.1, 0.74, 0.62], [0.12, 0.62, 0.78], [0.1, 0.46, 0.8]], 0.09, 0.06, { seg: lod ? 5 : 10, rings: 6 });
      g.kind(K.KERATIN); g.bone(R.fang); g.tube([[0.1, 0.46, 0.8], [0.07, 0.36, 0.8], [0.02, 0.32, 0.74]], 0.035, 0.004, { seg: 6, rings: 5 });
      g.kind(K.CHITIN); g.bone(R.palp); g.pen.c = [0, 0.2, 0, 1];
      g.tube([[0.2, 0.68, 0.58], [0.34, 0.72, 0.9], [0.36, 0.4, 1.1], [0.33, 0.25, 1.12]], 0.05, 0.035, { seg: lod ? 4 : 8, rings: lod ? 5 : 10 });
      if (lod < 2) for (const [x, y, z, r] of [[0.07, 0.9, 0.71, 0.045], [0.17, 0.88, 0.66, 0.032], [0.06, 0.99, 0.62, 0.028], [0.15, 0.97, 0.57, 0.024]]) {
        const p = B.surf([0, 0.84, 0.48], sub([x, y, z], [0, 0.84, 0.48]), 0.5), d = norm(sub(p, [0, 0.84, 0.48]));
        eye(g, R.root, mad(p, d, -r * 0.4), r, d, { sub: 0, seg: 10, rings: 4 });
      }
    }, sk.map);
    return g;
  });
  return { rig: R, skel: sk, geos, radius: 2.6, state: spiderState, poser: () => new SpiderPoser(R), stride: 1.3 };
}

class SpiderPoser {
  constructor(R) { this.R = R; this.pose = new Pose(R.skel); this.morph = [0, 0]; }
  solve(st) {
    const R = this.R, P = this.pose, t = st.t; P.reset();
    const rear = st.rear || 0;
    P.move(0, 0, Math.sin(st.phase * TAU * 2) * 0.03 * st.move + rear * 0.25 - (st.crouch || 0) * 0.3 - (st.lie || 0) * 0.4 + Math.sin(t * 1.3) * 0.01, 0);
    P.rot(0, qEuler((st.lookYaw || 0) * 0.3, -rear * 0.4, 0));
    P.rot(R.abd, qEuler(Math.sin(t * 0.7) * 0.05, rear * 0.3 + Math.sin(t * 1.3) * 0.03, 0));
    const cl = Math.sin(t * 14) * 0.5 + 0.5, open = (st.jaw || 0) * 0.5 + cl * 0.12 * (st.alert || 0.3);
    for (let s = 0; s < 2; s++) { const sx = s ? -1 : 1; P.rot(R.fang + s, qEuler(sx * open, -open * 0.5, 0)); P.rot(R.palp + s, qEuler(sx * 0.1, Math.sin(t * 3 + s * 2) * 0.15 - rear * 0.6, 0)); }
    P.evaluate(0, R.legs[0].b[0]);
    for (const L of R.legs) {
      const hip = P.xf(0, L.J[0]), lp = fract(st.phase + L.off), span = 0.75 * st.move;
      let f = L.J[3].slice();
      if (lp < 0.6) f[2] += span * (0.5 - lp / 0.6); else { const u = (lp - 0.6) / 0.4; f[2] += span * (u - 0.5); f[1] += Math.sin(u * PI) * 0.3 * st.move; }
      if (L.i < 2 && rear > 0) { const up = add(hip, [L.out[0] * 1.3, 0.5 + Math.sin(t * 5 + L.i + L.s) * 0.2 - L.i * 0.5, L.out[2] * 1.3 + 0.3]); f = mix3(f, up, rear * (L.i ? 0.6 : 1)); }
      const d2 = norm(add(L.d[2], [0, rear * 0.8 * (L.i < 2 ? 1 : 0), 0]));
      const ank = mad(f, d2, -L.l[2]);
      const ik = ik2(hip, ank, L.l[0], L.l[1], [L.out[0] * 0.3, 1, L.out[2] * 0.3]);
      const side = norm(cross(L.out, [0, 1, 0]));
      P.place(L.b[0], hip, qAlign(L.d[0], side, sub(ik.mid, hip), side));
      P.place(L.b[1], ik.mid, qAlign(L.d[1], side, sub(ik.end, ik.mid), side));
      P.place(L.b[2], ik.end, qAlign(L.d[2], side, d2, side));
    }
    return P;
  }
}
export const spiderLook = (R, old) => ({ dorsal: old ? '#4a4642' : jitterCol('#2a2420', R, 0.2), ventral: '#1c1816', accent: old ? '#77706a' : '#5a4a3c', dark: '#100e0c', scale: 3, pattern: 1, style: 4, p0: [2, 0.4, 0, 0], darkAmt: 0.5, p1: [3, 0.3, 0.6, 0.8],
  x1: '#2a2420', x2: '#3a302a', keratin: '#1a1412', iris: old ? '#c8c8c0' : '#3a3020', pupil: 0.7, pupilShape: old ? 3 : 0, eyeGlow: old ? 0.1 : 0.5, rough: 0.7, sheen: 0.7, seed: R() * 9 });
