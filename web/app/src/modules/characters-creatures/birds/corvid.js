// Corvids (crow, raven) and bats. Bind pose as for owls: torso along +Z, back = +Y.
import { Geo, K, chainSkin, pointShape, cardShape, featherShape } from '../core/geo.js';
import { Skeleton, Pose, qEuler } from '../core/rig.js';
import { Sculpt, fieldOf, wrapField, exitOut } from '../core/sdf.js';
import { add, sub, mul, mad, dot, norm, mix3, lerp, smooth, gauss, rng, jitterCol, TAU, PI } from '../core/util.js';
import { layoutWing, loftShell, buildWing, buildTail, buildToes } from './wing.js';
import { BirdPoser, defaultBirdState } from './birdPose.js';
import { layoutMembrane, buildMembrane, poseMembrane } from '../land/membrane.js';
import { ear } from '../land/body.js';

const HB = 0.35;
const SHAPES = {
  crow: { body: 0.8, bodyL: 1.05, wing: 0.92, chord: 0.95, point: 0.35, beak: 1, wedge: 0.12, tail: 0.2, hackle: 0 },
  raven: { body: 0.86, bodyL: 1.1, wing: 1.05, chord: 0.86, point: 0.6, beak: 1.3, wedge: 0.35, tail: 0.23, hackle: 1 },
};

export function buildCorvid(kind = 'crow', lods = [0, 1, 2]) {
  const S = SHAPES[kind] || SHAPES.crow;
  const sk = new Skeleton(), bl = S.bodyL, bw = S.body;
  const R = { S, bird: kind, skel: sk, headBind: HB };
  const cb = Math.cos(HB), sb = Math.sin(HB), HY = [0, cb, sb], HZ = [0, -sb, cb], axes = [[1, 0, 0], HY, HZ];
  const hc = [0, 0.03, 0.165 * bl];
  const H = (x, y, z) => [x, hc[1] + HY[1] * y + HZ[1] * z, hc[2] + HY[2] * y + HZ[2] * z];
  const toH = (p) => { const y = p[1] - hc[1], z = p[2] - hc[2]; return [p[0], y * cb + z * sb, -y * sb + z * cb]; };

  const sc = new Sculpt(); sc.k = 0.035;
  sc.chain([[0, 0.012, -0.17 * bl, 0.016, 1.4, 0.7], [0, 0.006, -0.12 * bl, 0.04 * bw, 1.05, 0.95], [0, -0.004, -0.05 * bl, 0.064 * bw, 1, 1.05], [0, -0.004, 0.02, 0.07 * bw, 1, 1.05], [0, 0.004, 0.07 * bl, 0.062 * bw, 1, 1.02]], { n: 10 });
  sc.ell([0, -0.022, 0.03], [0.05, 0.05, 0.085]);
  sc.cone([0, 0.008, 0.08 * bl], H(0, -0.012, -0.01), 0.05, 0.04, { k: 0.035 });
  sc.ell(H(0, -0.03, 0.0), [0.037, 0.04, 0.045], { axes, k: 0.03 });
  sc.ell([0, 0.03, 0.11 * bl], [0.036, 0.035, 0.05], { k: 0.03 });
  sc.ell(hc, [0.04, 0.041, 0.052], { axes, k: 0.025 });
  sc.ell(H(0, -0.004, 0.03), [0.028, 0.03, 0.035], { axes, k: 0.02 });
  sc.ell2(H(0.018, -0.016, 0.008), [0.022, 0.022, 0.03], { axes, k: 0.015 });
  const f = fieldOf(sc);
  const W = wrapField(f, [[0, 0.012, -0.165 * bl], [0, 0.004, -0.09 * bl], [0, 0, 0], [0, 0.006, 0.07 * bl], H(0, -0.005, -0.02), H(0, -0.002, 0.03)], { nt: 48, na: 40, maxR: 0.2, capA: 0.05, capB: 0.08 });

  R.root = sk.add('root', null, [0, 0, 0]);
  R.chest = sk.add('chest', 'root', [0, 0, 0.04]);
  R.neck = sk.add('neck', 'chest', [0, 0.01, 0.1 * bl]);
  R.head = sk.add('head', 'neck', H(0, -0.012, -0.015));
  R.hips = sk.add('hips', 'root', [0, 0, -0.06]);
  R.tail = sk.add('tail', 'hips', [0, 0.014, -0.165 * bl]);
  R.tailS = sk.pair('tailS', 'tail', [0.01, 0.014, -0.165 * bl]);
  R.hip = [0.028, -0.035, -0.04];
  R.l1 = 0.06; R.l2 = 0.062;
  R.knee = add(R.hip, [0, -R.l1, 0]); R.ankle = add(R.knee, [0, -R.l2, 0]);
  R.thigh = sk.pair('thigh', 'hips', R.hip); R.shin = sk.pair('shin', 'thigh', R.knee);
  R.foot = sk.pair('foot', 'shin', R.ankle); R.toes = sk.pair('toes', 'foot', add(R.ankle, [0, -0.008, 0.004]));
  R.stand = 0.135; R.perchPitch = 0.55; R.footZ = 0.0; R.headOff = [0, 0.006, -0.006]; R.tailDrop = 0.15; R.tuckY = 0.012;

  layoutWing(R, S, sk, { z0: 0.08, x0: 0.045, y0: 0.035, slot: 1, nP: 10, nS: 10, gP: 4, gS: 3 });
  R.shell = loftShell(W, { t0: 0.6, tEnd: 0.08, ext: 0.14, top: 1.15, bot: -0.35, thick: 0.006, liftScale: 0.6 });

  const skinAt = (p) => {
    const q = toH(p);
    const hw = smooth(-0.07, -0.03, q[2] + q[1] * 0.3) * smooth(0.1, 0.14, p[2]);
    const nw = smooth(0.07, 0.13, p[2]);
    const hipW = smooth(-0.02, -0.1, p[2]), chW = smooth(-0.03, 0.04, p[2]);
    const rest = 1 - hw, n = rest * nw * 0.85, r2 = rest - n;
    const arr = [[R.head, hw], [R.neck, n], [R.chest, r2 * chW], [R.hips, r2 * hipW], [R.root, r2 * Math.max(0, 1 - chW - hipW)]].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = arr.reduce((a, b) => a + b[1], 0) || 1;
    return { b: arr.map((a) => a[0]), w: arr.map((a) => a[1] / s), hw };
  };

  const geos = lods.map((lod) => {
    const g = new Geo(lod ? 3000 : 10000); g.mirrorCh = true;
    const rnd = rng(kind), Q = [0.8, 0.45, 0.25][lod], sg = (n, m = 4) => Math.max(m, Math.round(n * Q));
    g.kind(K.PLUMAGE);
    g.patch(sg(40, 10), sg(44, 10), (u, v) => W.point(v, -PI / 2 + u * TAU), {
      wrap: true, inside: (u, v) => W.frame(v).c, uv: (u, v) => [u * 4, (1 - v) * 5],
      attr: (pen, u, v, p) => {
        const k = skinAt(p), s = Math.sin(-PI / 2 + u * TAU); pen.bones = k.b; pen.w = k.w;
        pen.c = [smooth(0, -0.7, s), 0.5 * gauss(s, 0.8, 0.4), 0, 1]; pen.e = [lerp(0.8, 1, smooth(-1, 0, s)), 0, 0, 0]; pen.param = 10;
      },
    });
    // eyes
    if (lod < 2) g.sym(() => {
      const d = norm([0.85, HY[1] * 0.2 + HZ[1] * 0.5, HY[2] * 0.2 + HZ[2] * 0.5]);
      const c = mad(hc, d, exitOut(f, hc, d, 0.1) - 0.004);
      g.kind(K.EYE, 2); g.bone(R.head); g.eye(c, 0.0085, d, HY, { seg: lod ? 8 : 14, rings: lod ? 3 : 6 });
    }, sk.map);
    // heavy bill
    const bk = S.beak, P_ = (y, z, a, b) => [...H(0, y * (0.6 + 0.4 * bk), 0.035 + z * bk), a * (0.7 + 0.3 * bk), b * bk];
    g.kind(K.KERATIN); g.bone(R.head);
    const bill = (pen, t) => { pen.c = [0, 0, 0, 0.1]; pen.e = [lerp(0.6, 1, smooth(0, 0.3, t)), 0, 0, 0.5]; };
    g.loft([P_(0.004, 0, 0.017, 0.016), P_(0.004, 0.025, 0.013, 0.014), P_(0.0, 0.05, 0.009, 0.011), P_(-0.006, 0.07, 0.005, 0.007), P_(-0.013, 0.08, 0.001, 0.0015)],
      { seg: sg(12, 5), rings: sg(12, 4), side: [1, 0, 0], fixedSide: true, uv: (u, v) => [u, v], shape: (th) => [Math.sin(th) > 0 ? 0.75 : 1, Math.sin(th) > 0 ? 1.15 : 0.6], attr: bill });
    if (lod < 2) g.loft([P_(-0.012, 0, 0.015, 0.009), P_(-0.012, 0.03, 0.011, 0.007), P_(-0.011, 0.065, 0.003, 0.003)], { seg: sg(8, 4), rings: 5, side: [1, 0, 0], fixedSide: true, uv: (u, v) => [u, v], attr: bill });
    // nasal bristles and throat hackles
    if (lod === 0) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 13 - 0.5) * 2.6, n = norm([Math.sin(a), Math.cos(a) * cb, Math.cos(a) * sb]);
        g.kind(K.FEATHER, 11); g.bone(R.head); g.pen.e = [1, rnd(), 0, 0];
        g.feather(H(Math.sin(a) * 0.016, 0.004 + Math.cos(a) * 0.016, 0.04), norm(add(HZ, mul(n, -0.15))), n, { len: 0.03 * bk, wid: 0.007, segs: 2, cols: 1, shape: pointShape, bend: 0.1 });
      }
      for (let i = 0, placed = 0; i < 500 && placed < 120; i++) {
        const t = rnd.range(0.15, 0.85), th = rnd() * TAU, p = W.point(t, th), k = skinAt(p), n = W.normal(t, th);
        const throat = t > 0.62 && Math.sin(th) < -0.3;
        if (k.hw > 0.3 && !throat) continue;
        let flow = mul(W.frame(t).T, -1); flow = mad(flow, n, -dot(flow, n));
        if (Math.hypot(...flow) < 0.2) continue;
        const L = (throat ? 0.04 + S.hackle * 0.03 : 0.045) * rnd.range(0.8, 1.2);
        g.kind(K.FEATHER, throat ? 11 : 10); g.pen.bones = k.b; g.pen.w = k.w;
        g.pen.c = [smooth(0, -0.7, Math.sin(th)), 0.3, 0, 1]; g.pen.e = [1, rnd(), 0, 0];
        g.feather(mad(p, n, -0.003), norm(mad(norm(flow), n, throat ? 0.15 + S.hackle * 0.2 : 0.06)), n, { len: L, wid: L * (throat ? 0.25 : 0.36), segs: 2, cols: 2, bend: 0.2, shape: throat ? pointShape : cardShape, normal: (pp, nn) => norm(mix3(nn, n, 0.8)) });
        placed++;
      }
    }
    buildTail(g, R, lod, rnd, { len: S.tail, n: 10, spread: 0.5, wid: 0.026, wedge: S.wedge, v: 0 });
    g.sym(() => {
      g.kind(K.PLUMAGE);
      g.loft([[...add(R.hip, [-0.006, 0.03, 0]), 0.024, 0.028], [...R.hip, 0.024, 0.028], [...mix3(R.hip, R.knee, 0.6), 0.016, 0.018], [...R.knee, 0.008, 0.009]], {
        seg: sg(10, 4), rings: sg(8, 3), side: [1, 0, 0], fixedSide: true, capEnd: 0.1, uv: (u, v) => [u * 2, v * 1.5],
        attr: (pen, t) => { chainSkin(pen, t, [[0.1, R.hips], [0.4, R.thigh]]); pen.c = [1, 0, 0, 0.5]; pen.e = [0.8, 0, 0, 0]; pen.param = 14; } });
      g.kind(K.KERATIN); g.bone(R.shin); g.pen.c = [0, 0.2, 0, 0.8];
      g.tube([R.knee, mix3(R.knee, R.ankle, 0.5), add(R.ankle, [0, -0.008, 0.003])], 0.0055, 0.0048, { seg: lod ? 4 : 6, rings: 3, uv: (u, v) => [u, v * 0.3] });
      if (lod < 2) buildToes(g, R, lod, { len: 0.032, r: 0.0042, bare: true, dark: 0.2, claw: 0.6, clawR: 0.7 });
    }, sk.map);
    const pshape = (v) => featherShape(v) * lerp(1, 0.72, smooth(0.45, 0.65, v));
    g.sym(() => buildWing(g, R, lod, rnd, sg, { shell: R.shell, pshape, tpm: 12 }), sk.map);
    return g;
  });
  return { rig: R, skel: sk, geos, radius: 0.7, state: defaultBirdState, poser: () => new BirdPoser(R) };
}

export function corvidLook(R, kind) {
  const raven = kind === 'raven';
  return { dorsal: jitterCol(raven ? '#17181c' : '#1b1b1e', R, 0.15), ventral: '#1e1d1f', accent: '#1c1e26', dark: '#0c0c0e', pale: '#3a3c44', darkAmt: 0.3, paleAmt: 0,
    scale: 1, pattern: 0.5, p0: [0, 0, 0.3, 0], p2: [1, 0.1, 0, 0], p3: [0, 0.5, 0, 0], x1: '#1b1b1e', x2: '#1b1b1e', x3: '#26262a', x3w: 0.1, x4: '#111111',
    keratin: '#1a1a1c', tip: 0.2, iris: '#1c1410', pupil: 0.6, rough: 0.55, sheen: 0.25, trans: 0.08, irid: raven ? 0.3 : 0.15, seed: R() * 9 };
}

// ------------------------------------------------------------------ bat
export function buildBat(lods = [0, 1, 2]) {
  const sk = new Skeleton(), R = { skel: sk, height: 0.1, legs: [] };
  R.root = sk.add('root', null, [0, 0, 0]);
  R.head = sk.add('head', 0, [0, 0.004, 0.03]);
  layoutMembrane(R, { parent: 0, at: [0.012, 0.006, 0.018], span: 0.16, chord: 0.075, attach: [0.012, -0.004, -0.05], thick: 0.012, fingers: 4 });
  const geos = lods.map((lod) => {
    const g = new Geo(2000), sg = (n, m = 4) => Math.max(m, Math.round(n * [1, 0.6, 0.4][lod]));
    g.kind(K.FUR);
    g.loft([[0, -0.002, -0.045, 0.006, 0.005], [0, -0.002, -0.025, 0.014, 0.012], [0, 0, 0.0, 0.018, 0.016], [0, 0.002, 0.02, 0.017, 0.015], [0, 0.005, 0.034, 0.013, 0.012], [0, 0.006, 0.044, 0.013, 0.012], [0, 0.003, 0.056, 0.007, 0.006], [0, 0.002, 0.062, 0.003, 0.003]], {
      seg: sg(12, 6), rings: sg(16, 6), capStart: 0.08, capEnd: 0.05,
      attr: (pen, t, th) => { chainSkin(pen, t, [[0.55, 0], [0.7, R.head]]); pen.c = [smooth(0, -0.7, Math.sin(th)), 0, smooth(0.85, 1, t), 1]; pen.e = [1, 0, 0, smooth(0.9, 1, t)]; } });
    g.sym(() => {
      if (lod < 2) {
        ear(g, R.head, [0.007, 0.014, 0.042], [0.5, 1, 0.1], [0.3, 0, 1], { len: 0.02, wid: 0.008, kind: K.SKIN, nu: 3, nv: 4, shape: (v) => Math.max(0.05, Math.sin(PI * (0.2 + v * 0.8)) * (1 - v * 0.6)) });
        g.kind(K.EYE, 0); g.bone(R.head); g.eye([0.0095, 0.008, 0.051], 0.0022, norm([0.7, 0.2, 0.7]), [0, 1, 0], { seg: 6, rings: 3 });
      }
      g.kind(K.SKIN); g.bone(0); g.pen.c = [0, 0, 0.3, 0];
      g.tube([[0.008, -0.004, -0.03], [0.016, -0.004, -0.045], [0.012, -0.004, -0.062]], 0.003, 0.0015, { seg: 4, rings: 3 });
      g.kind(K.MEMBRANE); g.pen.cls = 2; g.bone(0); g.pen.c = [1, 0.2, 0, 0];
      g.patch(3, 3, (u, v) => [u * 0.013, -0.004, lerp(-0.035, lerp(-0.075, -0.06, u) + Math.sin(u * PI) * 0.006, v)], { inside: [0, -1, -0.05] });
    }, sk.map);
    buildMembrane(g, R, Math.min(2, lod + 1), { scallop: 0.18 });
    return g;
  });
  const poser = () => { const pose = new Pose(sk); return { pose, morph: [0, 0], solve(st) { pose.reset(); pose.move(0, 0, -Math.cos(st.wphase || 0) * 0.006 * (st.flap || 0), 0); pose.rot(R.head, qEuler(st.lookYaw || 0, -0.1, 0)); pose.evaluate(0, 2); poseMembrane(pose, R, { fold: 0, ...st }); return pose; } }; };
  return { rig: R, skel: sk, geos, radius: 0.25, poser, state: () => ({ flap: 1, wphase: 0, fold: 0 }) };
}
export const batLook = (R) => ({ dorsal: jitterCol('#3a2c24', R, 0.2), ventral: '#5a4a3e', accent: '#4a342c', dark: '#15100e', darkAmt: 0.5, scale: 40, pattern: 0.8, p1: [30, 1, 0.5, 0.5], x3: '#2a201c', keratin: '#1a1412', iris: '#0a0806', pupil: 0.7, rough: 0.7, sheen: 0.5, trans: 0.4, seed: R() * 9 });
