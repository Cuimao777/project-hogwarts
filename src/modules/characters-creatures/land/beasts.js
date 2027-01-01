// Red deer, cats and rabbits.
import { Geo, K, chainSkin } from '../core/geo.js';
import { quadRig } from './quad.js';
import { Skeleton, Pose, qEuler } from '../core/rig.js';
import { Body, loftLeg, hoof, ear, eye, antler, hairLock } from './body.js';
import { headFrame } from './equine.js';
import { add, sub, mul, mad, norm, mix3, cross, dist, lerp, smooth, gauss, sat, rng, jitterCol, col, TAU, PI, dot as dot3 } from '../core/util.js';

const along = (D, p) => ((p[1] - D.head[1]) * D.hd[1] + (p[2] - D.head[2]) * D.hd[2]) / D.hl;
const above = (D, p) => (p[1] - D.head[1]) * D.hu[1] + (p[2] - D.head[2]) * D.hu[2];

// ------------------------------------------------------------------ deer
export function buildDeer(lods = [0, 1, 2], stag = false) {
  const hd = norm([0, -0.42, 0.9]), head = [0, 1.52, 0.86], hl = 0.4;
  const D = { head, hd, hl, hu: norm(cross(hd, [1, 0, 0])), nose: mad(head, hd, hl),
    pelvis: [0, 1.0, -0.5], spine: [0, 0.98, -0.05], chest: [0, 0.98, 0.4], rump: [0, 1.02, -0.72], breast: [0, 0.92, 0.62],
    neck: [[0, 1.06, 0.52], [0, 1.22, 0.68], [0, 1.38, 0.79]],
    tail: [[0, 1.12, -0.72], [0, 1.05, -0.78]], tailTip: [0, 0.96, -0.8],
    fore: [[0.12, 0.9, 0.56], [0.12, 0.7, 0.42], [0.11, 0.4, 0.45], [0.11, 0.12, 0.45], [0.11, 0, 0.5]],
    hind: [[0.13, 1.0, -0.52], [0.15, 0.76, -0.34], [0.12, 0.48, -0.6], [0.11, 0.12, -0.55], [0.11, 0, -0.5]],
    stride: 0.95, gaits: ['walk', 'trot', 'gallop'],
    tune: { graze: 2.1, grazeHead: -1.5, grazeExt: 0.25, neckW: [0.6, 0.27, 0.13], headComp: 0.6, grazePitch: 0.1, grazeDrop: 0.08, lieDrop: 0.78, lieF: [0, 0.04, 0.2], lieFoldF: 2.7, lieH: [0.2, 0.04, 0.35], lieFoldH: -1.2,
      curl: 0.3, sleepYaw: 1.8, sleepNeck: 1.0, tailUp: 1.2, tailRun: 1.0, lift: 0.15, foldF: 1.3, foldH: 0.8, earFlat: 0.9 } };
  const Hf = headFrame(D); D.ear = Hf(0.06, 0.05, 0.02);
  const R = quadRig(D), B = new Body(R), y = 0.98, g = stag ? 1.1 : 1;
  B.k(0.1);
  B.on(R.chest).ell([0, y - 0.02, 0.3], [0.19 * g, 0.27, 0.32]).ell([0, y, 0.5], [0.15 * g, 0.21, 0.18]);
  B.on(R.root).ell([0, y - 0.01, -0.05], [0.21 * g, 0.24, 0.42]);
  B.on(R.pelvis).ell([0, y + 0.04, -0.48], [0.19 * g, 0.21, 0.28]).ell([0, y + 0.02, -0.3], [0.17 * g, 0.19, 0.25]);
  const F = R.legs[0], H = R.legs[2];
  B.on(F.b[0]).cone2([0.1, y + 0.18, 0.34], F.J[0], 0.08, 0.09, { k: 0.08 }).cone2(F.J[0], F.J[1], 0.09, 0.065, { k: 0.07 }).cone2(F.J[1], mix3(F.J[1], F.J[2], 0.5), 0.06, 0.036, { k: 0.04 });
  B.on(H.b[0]).cone2(add(H.J[0], [0, 0.06, -0.04]), H.J[1], 0.14 * g, 0.08, { k: 0.08 })
    .cone2(add(H.J[0], [-0.02, -0.05, -0.14]), mix3(H.J[1], H.J[2], 0.5), 0.12 * g, 0.04, { k: 0.08 })
    .cone2(H.J[1], mix3(H.J[1], H.J[2], 0.55), 0.075, 0.036, { k: 0.05 });
  const n = stag ? 1.3 : 1;
  B.on(R.neck[0]).chain([[0, y + 0.02, 0.45, 0.18 * n, 0.8, 1.1], [...D.neck[1], 0.115 * n, 0.8, 1.15], [...D.neck[2], 0.085 * n, 0.85, 1.1], [...Hf(0, -0.04, 0.05), 0.07, 0.9, 1]], { n: 8 });
  if (stag) B.ell(add(D.neck[1], [0, -0.06, 0.03]), [0.1, 0.13, 0.2], { dir: [0, 0.8, 0.6], k: 0.1 });
  const ax = { dir: hd };
  B.on(R.head).k(0.04).ell(Hf(0, 0, 0.08), [0.08, 0.08, 0.11], ax)
    .chain([[...Hf(0, -0.01, 0.12), 0.07, 0.95, 1], [...Hf(0, -0.02, 0.27), 0.045, 0.9, 1.05], [...Hf(0, -0.025, 0.38), 0.036, 1, 0.95]], { n: 5 })
    .chain([[...Hf(0, -0.08, 0.1), 0.05, 1.1, 0.8], [...Hf(0, -0.06, 0.34), 0.026, 1, 0.8]], { n: 3 })
    .ell2(Hf(0.06, 0.02, 0.13), [0.028, 0.03, 0.035], ax)
    .sub2(Hf(0.085, 0.015, 0.14), [0.016, 0.02, 0.024], { ...ax, k: 0.01 });
  B.on(R.tail[0]).cone(D.tail[0], D.tailTip, 0.04, 0.025, { k: 0.03 });
  B.axial({ body: 0.28, neck: 0.17, head: 0.12, tail: 0.05, fore: [0.13, 0.08, 0, 0], hind: [0.2, 0.1, 0, 0] });

  const geos = lods.map((lod) => {
    const G = new Geo(12000), rnd = rng('deer');
    G.kind(K.FUR);
    B.mesh(G, { h: [0.024, 0.042, 0.085][lod], aoDist: 0.2, attr: (pen, p, nn, ao) => {
      const a = along(D, p), onHead = p[2] > 0.8 && p[1] > 1.25;
      const rump = smooth(-0.6, -0.72, p[2]) * smooth(1.2, 1.08, p[1]) * smooth(0.2, 0.1, Math.abs(p[0]));
      const nose = onHead ? smooth(0.9, 0.97, a) : 0;
      const throat = smooth(0.8, 0.95, p[2]) * smooth(1.25, 1.35, p[1]) * smooth(-0.05, -0.1, above(D, p));
      const mane = stag ? gauss(p[2], 0.68, 0.15) * smooth(0.9, 1.1, p[1]) * smooth(1.5, 1.35, p[1]) : 0;
      pen.c = [Math.max(smooth(-0.3, -0.9, nn[1]) * 0.8, rump, throat * 0.7), gauss(nn[1], 0.9, 0.3) * 0.5, Math.max(nose, mane * 0.6), 1];
      pen.e = [ao, 0, 0, nose];
    } });
    for (const L of [F, H]) G.sym(() => {
      G.kind(K.FUR);
      const pr = L.front ? [[1.2, 0.05, 0.06], [1.5, 0.04, 0.046], [2, 0.034, 0.038], [2.15, 0.024, 0.028], [2.9, 0.022, 0.027], [3.02, 0.028, 0.034, -0.006], [3.6, 0.026, 0.03]]
        : [[1.25, 0.055, 0.08], [1.55, 0.04, 0.06, -0.01], [2, 0.034, 0.055, -0.02], [2.2, 0.025, 0.034], [2.9, 0.022, 0.028], [3.02, 0.028, 0.034, -0.006], [3.6, 0.026, 0.03]];
      loftLeg(G, L, pr, { seg: [10, 6, 4][lod], rings: [22, 12, 6][lod], attr: (pen, u, th, p, nn) => { pen.c = [smooth(0, -0.8, nn[0]) * 0.6, 0, smooth(2, 3.2, u) * 0.5, 1]; pen.e = [1, 0, 0, 0]; } });
      hoof(G, L, 0.036, 0.065, { cloven: lod === 0, seg: lod ? 5 : 8, rings: 3 });
    }, R.skel.map);
    G.sym(() => {
      if (lod < 2) eye(G, R.head, Hf(0.068, 0.015, 0.14), 0.021, norm(add([1, 0.1, 0], mul(hd, 0.45))), { seg: lod ? 8 : 14 });
      ear(G, R.ear, D.ear, [0.75, 0.6, -0.25], [0.3, 0.1, 1], { len: 0.19, wid: 0.055, nu: lod ? 3 : 6, nv: lod ? 4 : 8, attr: (pen, u, v, inner) => { pen.c = [inner ? 0.8 : 0, 0, smooth(0.8, 1, v) * 0.6, 0]; } });
      if (stag) antler(G, R.head, Hf(0.045, 0.07, 0.06), { s: 1.05, rnd, simple: lod > 0 });
    }, R.skel.map);
    return G;
  });
  return { rig: R, skel: R.skel, geos, radius: 1.8 };
}
export const deerLook = (R, stag) => ({ dorsal: jitterCol(stag ? '#6a4630' : '#7d5234', R, 0.12), ventral: '#a08c74', accent: '#5e3c28', dark: '#2a1e18', scale: 5, pattern: 0.7, p1: [3, 1.0, 0.6, 0.7],
  keratin: '#2a2420', x4: '#b8a888', tip: 0, iris: '#2a1a10', pupil: 0.5, pupilShape: 2, rough: 0.8, sheen: 0.6, seed: R() * 9 });

// ------------------------------------------------------------------ cat
export function buildCat(lods = [0, 1, 2], v = 'std') {
  const thin = v === 'thin' ? 1 : 0, fluff = v === 'fluff' ? 1 : 0, g = 1.12 - thin * 0.22 + fluff * 0.22;
  const tail = [[0, 0.235, -0.19], [0.0, 0.25, -0.25], [0, 0.27, -0.31], [0, 0.3, -0.365], [0, 0.345, -0.405], [0, 0.4, -0.43]];
  const D = { pelvis: [0, 0.215, -0.13], spine: [0, 0.215, 0], chest: [0, 0.21, 0.11], rump: [0, 0.22, -0.19], breast: [0, 0.2, 0.17],
    neck: [[0, 0.235, 0.15], [0, 0.265, 0.185]], head: [0, 0.29, 0.215], nose: [0, 0.285, 0.3], ear: [0.03, 0.335, 0.225],
    tail, tailTip: [0, 0.455, -0.44],
    fore: [[0.036, 0.2, 0.14], [0.038, 0.135, 0.1], [0.034, 0.045, 0.125], [0.034, 0.016, 0.135], [0.034, 0, 0.155]],
    hind: [[0.04, 0.205, -0.14], [0.046, 0.14, -0.085], [0.038, 0.085, -0.165], [0.036, 0.016, -0.15], [0.036, 0, -0.128]],
    stride: 0.75,
    tune: { graze: 1.3, grazeHead: -0.5, grazeExt: 0.03, headComp: 0.7, sitPitch: 0.75, sitDrop: 0.36, sitNeck: 0.55, sitH: 0.75, sitF: 0.25, sitFold: -1.45, tailSit: 1, tailLie: 0.42, tailLieUp: -0.5,
      lieDrop: 0.7, lieF: [-0.04, 0.06, 0.4], lieFoldF: -1.4, lieH: [0.1, 0.08, 0.45], lieFoldH: -1.4, lieRoll: 0.1, curl: 0.35, sleepYaw: 0.7, sleepNeck: 0.55, sleepRoll: 0.08, sleepHeadRoll: 0.2, sleepHead: -0.2,
      tailSway: 0.12, tailHz: 1.7, tailRest: -0.5, tailUp: 0.9, tailRun: -0.3, lift: 0.1, foldF: 0.9, foldH: 0.5, breathHz: 2.4, groomPaw: 1, groomNeck: 0.5, groomYaw: 0.4, earFlat: 0.7, bob: 0.6 } };
  const R = quadRig(D), B = new Body(R), hc = [0, 0.305, 0.24];
  const fz = fluff ? -0.012 : 0;
  B.k(0.03);
  B.on(R.chest).ell([0, 0.2, 0.1], [0.05 * g, 0.07 * (0.9 + 0.1 * g), 0.085]);
  B.on(R.root).ell([0, 0.205 + thin * 0.01, -0.01], [0.054 * g, 0.066 * (1 - thin * 0.18 + fluff * 0.1), 0.11]);
  B.on(R.pelvis).ell([0, 0.215, -0.125], [0.052 * g, 0.062, 0.075]);
  if (fluff) B.ell([0, 0.215, 0.165], [0.068, 0.07, 0.05], { k: 0.03 });
  const F = R.legs[0], H = R.legs[2], lr = 1 - thin * 0.15 + fluff * 0.2;
  B.k(0.018);
  B.chain2([[0.03, 0.25, 0.1, 0.022 * lr], [...F.J[0], 0.026 * lr], [...F.J[1], 0.021 * lr], [...F.J[2], 0.0135 * lr], [...F.J[3], 0.013 * lr]], { n: 10 });
  B.ell2([F.J[4][0], 0.013, F.J[4][2] - 0.006], [0.018 * lr, 0.014, 0.023], { k: 0.01 });
  B.chain2([[...H.J[0], 0.036 * lr], [...H.J[1], 0.027 * lr], [...H.J[2], 0.015 * lr], [...H.J[3], 0.013 * lr]], { n: 10 });
  B.ell2(add(mix3(H.J[0], H.J[1], 0.5), [0, 0, -0.02]), [0.026 * lr, 0.05, 0.045], { k: 0.02 });
  B.ell2([H.J[4][0], 0.013, H.J[4][2] - 0.006], [0.018 * lr, 0.014, 0.024], { k: 0.01 });
  B.k(0.025).chain([[0, 0.215, 0.13, 0.045 * g], [...D.neck[1], 0.038 * g], [0, 0.295, 0.225, 0.036]], { n: 4 });
  const hw = 1 + fluff * 0.15 - thin * 0.08;
  B.k(0.015).ell(hc, [0.047 * hw, 0.041, 0.046]);
  B.ell2(add(hc, [0.024 * hw, -0.014, 0.012]), [0.028 * hw, 0.024, 0.028]);
  B.ell(add(hc, [0, -0.012, 0.04 + fz]), [0.02, 0.016, 0.02], { k: 0.012 });
  B.ell2(add(hc, [0.01, -0.017, 0.05 + fz]), [0.012, 0.011, 0.012], { k: 0.006 });
  B.ell(add(hc, [0, -0.03, 0.04 + fz]), [0.011, 0.008, 0.012], { k: 0.008 });
  B.cone(add(hc, [0, 0.012, 0.035]), add(hc, [0, -0.006, 0.058 + fz]), 0.01, 0.007, { k: 0.01 });
  B.sub2(add(hc, [0.021, 0.006, 0.047]), [0.011, 0.009, 0.008], { k: 0.005 });
  B.chain([...tail, D.tailTip].map((p, i) => [...p, (0.017 - i * 0.0012) * (1 + fluff * 0.9 - thin * 0.25)]), { n: 14, k: 0.015 });
  B.axial({ body: 0.07, neck: 0.045, head: 0.055, tail: 0.022 * (1 + fluff), fore: [0.03, 0.024, 0.018, 0.02], hind: [0.045, 0.03, 0.02, 0.02] });

  const geos = lods.map((lod) => {
    const G = new Geo(8000);
    G.kind(K.FUR);
    B.mesh(G, { h: [0.0075, 0.013, 0.024][lod], aoDist: 0.05, falloff: 6, attr: (pen, p, n, ao) => {
      const q = sub(p, hc), onHead = q[2] > -0.04 && p[1] > 0.25;
      const muz = onHead ? smooth(0.03 + fz, 0.045 + fz, q[2]) * smooth(0.0, -0.012, q[1]) : 0;
      const nose = onHead ? gauss(q[0], 0, 0.007) * gauss(q[1], -0.006, 0.006) * smooth(0.052 + fz, 0.058 + fz, q[2]) : 0;
      const bib = smooth(0.1, 0.16, p[2]) * smooth(0.27, 0.22, p[1]) * smooth(0.0, 0.6, n[2] - n[1] * 0.5) * smooth(0.1, 0.14, p[1]);
      const paws = smooth(0.05, 0.03, p[1]);
      const vent = Math.max(smooth(-0.2, -0.8, n[1]) * (p[1] > 0.12 ? 1 : 0), muz, bib);
      pen.c = [vent, paws, 0, (1 - vent * 0.7) * (onHead ? 0.6 : 1)]; pen.e = [ao, 0, sat(nose * 1.5), sat(nose * 1.5)];
    } });
    G.sym(() => {
      const er = thin ? 0.0125 : 0.0098;
      if (lod < 2) eye(G, R.head, add(hc, [0.02, 0.006, 0.0345 + (thin ? 0.004 : 0)]), er, norm([0.3, 0.05, 1]), { seg: lod ? 8 : 16 });
      ear(G, R.ear, [0.027 * hw, 0.328, 0.228], [0.4, 1, 0.05], [0.25, 0, 1], { len: fluff ? 0.036 : 0.045, wid: 0.022, nu: lod ? 2 : 5, nv: lod ? 3 : 6, cup: 0.5, shape: (t) => Math.max(0.03, (1 - t) ** 0.8),
        attr: (pen, u, t, inner) => { pen.c = [0, 0, 0, inner ? 0 : 0.5]; if (inner) pen.e = [0.7, 0, 0.7 * (1 - Math.abs(u - 0.5) * 2), 0]; } });
      if (lod === 0) for (let i = 0; i < 4; i++) { // whiskers
        G.solid([0.6, 0.6, 0.58]); G.bone(R.head);
        const a = add(hc, [0.016, -0.016 - i * 0.002, 0.052 + fz]);
        G.tube([a, add(a, [0.03, 0.004 - i * 0.004, 0.004]), add(a, [0.06, 0.004 - i * 0.01, -0.008])], 0.0006, 0.0002, { seg: 3, rings: 3, round: false });
      }
    }, R.skel.map);
    return G;
  });
  return { rig: R, skel: R.skel, geos, radius: 0.5 };
}

const CATS = [
  { d: '#86705a', v: '#b8aa96', a: '#a89880', k: '#3a3028', style: 1, amt: 0.75, eye: '#9aa030' },   // brown tabby
  { d: '#b06a30', v: '#d8b890', a: '#d8c0a0', k: '#8a4a20', style: 1, amt: 0.6, eye: '#c89020' },   // ginger
  { d: '#1e1c1c', v: '#d8d6d0', a: '#d8d6d0', k: '#111111', style: 0, amt: 0, eye: '#b8b030' },     // tuxedo
  { d: '#6e6e70', v: '#8a8a8c', a: '#77777a', k: '#444446', style: 1, amt: 0.35, eye: '#70a040' },  // grey
  { d: '#cfcac0', v: '#dcd8d0', a: '#dcd8d0', k: '#a0602c', style: 4, amt: 1, eye: '#5a90b0' },     // patched
  { d: '#222020', v: '#2a2828', a: '#262424', k: '#111111', style: 0, amt: 0, eye: '#d0a020' },     // black
];
export function catLook(R, i, v) {
  const base = { scale: 16, pattern: 0.8, p1: [6, 1.1, 0.5, 0.5], p0: [26, 8, 6, 0.3], g3: [0.15, 0, 0, 0], x2: '#9a6a64', x4: '#1a1414', iris: '#8a9030', pupil: 0.3, pupilShape: 1, eyeGlow: 0.15, rough: 0.8, sheen: 0.8, x3w: 0.22, seed: R() * 9 };
  if (v === 'thin') return { ...base, dorsal: '#6f665a', ventral: '#857c70', accent: '#6f665a', dark: '#4a4238', style: 4, p0: [9, 0.4, 0, 0], darkAmt: 0.5, iris: '#e0c020', pupil: 0.28, eyeGlow: 1.6, x2: '#7a6058' };
  if (v === 'fluff') return { ...base, dorsal: '#b5652a', ventral: '#cf9a68', accent: '#b5652a', dark: '#7c3c16', style: 1, darkAmt: 0.55, iris: '#d8a020', scale: 11 };
  const c = CATS[(i ?? ((R() * CATS.length) | 0)) % CATS.length];
  return { ...base, dorsal: jitterCol(c.d, R, 0.1), ventral: c.v, accent: c.a, dark: c.k, style: c.style, darkAmt: c.amt, iris: c.eye, p0: c.style === 4 ? [7, 0.6, 0, 0] : base.p0 };
}

// ------------------------------------------------------------------ rabbit
export function buildRabbit(lods = [0, 1, 2]) {
  const D = { pelvis: [0, 0.12, -0.08], spine: [0, 0.125, 0], chest: [0, 0.105, 0.08], rump: [0, 0.11, -0.14], breast: [0, 0.1, 0.12],
    neck: [[0, 0.13, 0.11]], head: [0, 0.155, 0.14], nose: [0, 0.15, 0.23], ear: [0.018, 0.2, 0.14],
    tail: [[0, 0.12, -0.15]], tailTip: [0, 0.14, -0.19],
    fore: [[0.03, 0.1, 0.09], [0.03, 0.065, 0.07], [0.028, 0.025, 0.095], [0.028, 0.01, 0.105], [0.028, 0, 0.125]],
    hind: [[0.04, 0.11, -0.09], [0.05, 0.075, -0.03], [0.045, 0.02, -0.11], [0.045, 0.012, -0.04], [0.045, 0, -0.01]],
    stride: 2.2, gaits: ['bound', 'bound', 'bound'],
    tune: { graze: 0.35, grazeHead: 0.15, grazeExt: 0.0, grazePitch: 0.12, grazeDrop: 0.0, grazeSplit: 0.3, headComp: 0.6, sitPitch: 0.9, sitDrop: 0.05, sitNeck: 0.6, sitH: 0.3, sitF: -0.2, sitFold: 0, lieDrop: 0.3, lieF: [0, 0.05, 0.5], lieFoldF: -0.8, lieH: [0.05, 0.05, 0.3], lieFoldH: 0,
      curl: 0.2, sleepYaw: 0.3, sleepNeck: 0.5, sleepRoll: 0.1, tailLie: 0, tailSway: 0.05, lift: 0.3, foldF: 0.8, foldH: 1.0, breathHz: 5, earFlat: 1.0, bob: 3, flex: 1.5 } };
  const R = quadRig(D), B = new Body(R), hc = [0, 0.165, 0.17];
  B.k(0.035).ell([0, 0.112, -0.06], [0.08, 0.09, 0.098]).ell([0, 0.122, 0.02], [0.066, 0.078, 0.09]).ell([0, 0.118, 0.085], [0.052, 0.062, 0.06]);
  B.ell2([0.045, 0.085, -0.075], [0.035, 0.06, 0.07], { k: 0.02 });
  const F = R.legs[0], H = R.legs[2];
  B.chain2([[...F.J[0], 0.022], [...F.J[1], 0.017], [...F.J[2], 0.013], [...add(F.J[4], [0, 0.011, 0]), 0.013]], { k: 0.012, n: 6 });
  B.chain2([[...add(H.J[2], [0, 0, 0]), 0.018], [...add(H.J[3], [0, 0.004, 0]), 0.016], [...add(H.J[4], [0, 0.012, 0]), 0.014]], { k: 0.012, n: 4 });
  B.cone(D.neck[0], hc, 0.046, 0.038, { k: 0.02 }); B.ell([0, 0.15, 0.11], [0.04, 0.04, 0.05], { k: 0.02 });
  B.ell(hc, [0.042, 0.044, 0.054], { k: 0.015, rot: [0, 0.25, 0] }).ell2(add(hc, [0.018, -0.014, 0.01]), [0.028, 0.028, 0.032], { k: 0.012 }).ell(add(hc, [0, -0.018, 0.045]), [0.025, 0.024, 0.024], { k: 0.012 });
  B.ell([0, 0.13, -0.165], 0.026, { k: 0.01 });
  B.axial({ body: 0.09, neck: 0.05, head: 0.05, tail: 0.03, fore: [0.025, 0.02, 0.016, 0.016], hind: [0.04, 0.02, 0.018, 0.018] });
  for (const s of B.segs) { if (s.b === R.head) s.when = (p) => p[1] > 0.09; if (F.b.includes(s.b) || R.legs[1].b.includes(s.b)) s.when = ((w) => (p) => w(p) && p[1] < 0.1)(s.when); }
  const geos = lods.map((lod) => {
    const G = new Geo(4000); G.kind(K.FUR);
    B.mesh(G, { h: [0.008, 0.013, 0.022][lod], aoDist: 0.05, attr: (pen, p, n, ao) => {
      const tail = smooth(-0.15, -0.165, p[2]) * gauss(p[0], 0, 0.03);
      const nose = smooth(0.228, 0.236, p[2]) * gauss(p[1], 0.155, 0.008);
      pen.c = [Math.max(smooth(-0.2, -0.8, n[1]), tail, smooth(0.03, 0.015, p[1]) * 0.5), gauss(p[1], 0.2, 0.03) * gauss(p[2], 0.1, 0.04), nose, 1]; pen.e = [ao, 0, 0, 0];
    } });
    G.sym(() => {
      if (lod < 2) eye(G, R.head, add(hc, [0.035, 0.008, 0.012]), 0.0115, norm([1, 0.15, 0.35]), { seg: lod ? 6 : 12 });
      ear(G, R.ear, D.ear, [0.25, 1, -0.35], [0.7, 0, 0.7], { len: 0.105, wid: 0.024, nu: lod ? 2 : 5, nv: lod ? 3 : 7, cup: 0.6, attr: (pen, u, t, inner) => { pen.c = [0, 0, smooth(0.75, 1, t) * 0.7, 0]; if (inner) pen.e = [0.7, 0, 0.6, 0]; } });
    }, R.skel.map);
    return G;
  });
  return { rig: R, skel: R.skel, geos, radius: 0.35 };
}
export const rabbitLook = (R) => ({ dorsal: jitterCol(R.pick(['#7a6650', '#6e5c4a', '#85705a']), R, 0.1), ventral: '#cfc6b8', accent: '#8a6444', dark: '#2a221c', scale: 18, pattern: 1, style: 0, darkAmt: 0.3, paleAmt: 0,
  p1: [20, 1.1, 0.6, 0.8], x2: '#a08078', iris: '#1e140e', pupil: 0.6, rough: 0.85, sheen: 0.9, seed: R() * 9 });


// ------------------------------------------------------------------ curled sleeping cat (hero prop)
export function buildCurledCat(lods = [0, 1]) {
  const sk = new Skeleton();
  const R = { skel: sk, height: 0.1, legs: [] };
  R.root = sk.add('root', null, [0, 0, 0]);
  R.ribs = sk.add('ribs', 0, [0, 0.02, -0.06]);
  R.head = sk.add('head', 0, [0.08, 0.07, 0.08]);
  R.ear = sk.pair('ear', 'head', [0.03, 0, 0]);
  R.tail = sk.add('tail', 0, [-0.15, 0.05, 0.03]);
  // body lies in a loose C along X; head rests on the forepaws at the front, tail curls round to the chin
  const B = new Body(R, 0.03);
  const spine = [[0.1, 0.07, 0.07, 0.055], [0.13, 0.078, 0.0, 0.066], [0.1, 0.082, -0.07, 0.07], [0.02, 0.084, -0.1, 0.072], [-0.07, 0.086, -0.09, 0.076], [-0.12, 0.082, -0.03, 0.074]];
  B.on(R.ribs).chain(spine, { n: 16 });
  B.ell([-0.01, 0.05, 0.01], [0.13, 0.052, 0.11], { k: 0.04 });
  B.ell([-0.1, 0.082, -0.01], [0.085, 0.078, 0.11], { k: 0.03, rot: [0.4, 0, 0] });
  B.ell([0.125, 0.1, 0.0], [0.05, 0.05, 0.06], { k: 0.03 });
  B.S.custom((x, y, z) => 0.004 - y, [-0.4, -0.2, -0.4], [0.4, 0.4, 0.4], { op: 'int', k: 0.02 });
  const hc = [0.06, 0.085, 0.12], yaw = -0.35, tilt = 0.28;
  const F = norm([Math.sin(yaw), -0.12, Math.cos(yaw)]);
  let X = norm(cross([0, 1, 0], F)), Y = cross(F, X);
  const X2 = norm(add(mul(X, Math.cos(tilt)), mul(Y, Math.sin(tilt)))), Y2 = cross(F, X2); X = X2; Y = Y2;
  const axes = [X, Y, F];
  const L = (x, y, z) => [hc[0] + X[0] * x + Y[0] * y + F[0] * z, hc[1] + X[1] * x + Y[1] * y + F[1] * z, hc[2] + X[2] * x + Y[2] * y + F[2] * z];
  const Ld = (x, y, z) => norm([X[0] * x + Y[0] * y + F[0] * z, X[1] * x + Y[1] * y + F[1] * z, X[2] * x + Y[2] * y + F[2] * z]);
  const k = 1.12, S3 = (a, b, c) => [a * k, b * k, c * k], P = (x, y, z) => L(x * k, y * k, z * k);
  B.on(R.head).k(0.016).ell(hc, S3(0.05, 0.043, 0.048), { axes });
  for (const s of [-1, 1]) { B.ell(P(s * 0.026, -0.014, 0.012), S3(0.03, 0.025, 0.03), { axes }); B.ell(P(s * 0.011, -0.018, 0.05), S3(0.013, 0.012, 0.013), { axes, k: 0.007 }); }
  B.ell(P(0, -0.012, 0.04), S3(0.021, 0.017, 0.02), { axes, k: 0.012 }).ell(P(0, -0.031, 0.04), S3(0.012, 0.008, 0.012), { axes, k: 0.008 });
  B.cone(P(0, 0.012, 0.036), P(0, -0.006, 0.06), 0.011, 0.008, { k: 0.01 });
  B.on(R.ribs).cone([0.1, 0.075, 0.05], P(0, -0.01, -0.02), 0.052, 0.04, { k: 0.02 });
  // forepaws under the chin, one hind paw peeking out
  const paw = (x, z, r) => { const q = P(x, 0, z); B.on(R.root).ell([q[0], 0.02, q[2]], r, { k: 0.012, rot: [yaw, 0, 0] }); };
  paw(0.02, 0.045, [0.02, 0.018, 0.035]); paw(-0.025, 0.05, [0.02, 0.018, 0.035]);
  B.on(R.root).ell([-0.05, 0.02, 0.07], [0.022, 0.018, 0.045], { k: 0.012, rot: [1.0, 0, 0] });
  const tl = [[-0.15, 0.06, 0.02, 0.027], [-0.16, 0.036, 0.08, 0.027], [-0.125, 0.03, 0.125], [-0.07, 0.03, 0.15], [-0.01, 0.03, 0.195], [0.05, 0.03, 0.212]].map((p, i) => p.length > 3 ? p : [...p, 0.027 - i * 0.002]);
  B.on(R.tail).chain(tl, { n: 16, k: 0.008 });
  sk.bind[R.ear] = P(0.028, 0.03, -0.01); sk.bind[R.ear + 1] = P(-0.028, 0.03, -0.01);
  const toL = (p) => { const d = sub(p, hc); return [dot3(d, X) / k, dot3(d, Y) / k, dot3(d, F) / k]; };
  const geos = lods.map((lod) => {
    const G = new Geo(10000); G.kind(K.FUR);
    B.mesh(G, { h: lod ? 0.014 : 0.0065, soft: 0.02, aoDist: 0.06, attr: (pen, p, n, ao) => {
      const q = toL(p), onHead = Math.hypot(...q) < 0.075;
      const muz = onHead ? smooth(0.035, 0.048, q[2]) * smooth(0.0, -0.012, q[1]) : 0;
      const nose = onHead ? sat(gauss(q[0], 0, 0.008) * gauss(q[1], -0.006, 0.006) * smooth(0.056, 0.062, q[2]) * 1.6) : 0;
      const lid = onHead ? gauss(Math.abs(q[0]), 0.021, 0.011) * gauss(q[1] - (Math.abs(q[0]) - 0.021) * 0.3, 0.006, 0.0035) * smooth(0.025, 0.035, q[2]) : 0;
      const inner = smooth(0.07, 0.03, p[1]) * smooth(0.0, 0.06, p[2]) * smooth(0.14, 0.1, p[2]) * smooth(0.1, 0.04, Math.abs(p[0] + 0.02));
      pen.c = [Math.max(muz, inner * 0.8), 0, sat(lid * 1.4), onHead ? 0.5 : 1]; pen.e = [ao * lerp(0.6, 1, smooth(0, 0.05, p[1])), 0, nose, nose];
    } });
    for (const s of [1, -1]) {
      ear(G, s > 0 ? R.ear : R.ear + 1, P(s * 0.028, 0.026, -0.012), Ld(s * 0.5, 1, -0.1), Ld(s * 0.3, 0, 1), { len: 0.046, wid: 0.024, nu: lod ? 3 : 6, nv: lod ? 3 : 6, cup: 0.5, shape: (t) => Math.max(0.03, (1 - t) ** 0.8),
        attr: (pen, u, t, inner) => { pen.c = [0, 0, 0, 0.3]; if (inner) pen.e = [0.7, 0, 0.6 * (1 - Math.abs(u - 0.5) * 2), 0]; } });
      if (!lod) for (let i = 0; i < 4; i++) { G.solid([0.6, 0.6, 0.58]); G.bone(R.head); const a = P(s * 0.017, -0.017 - i * 0.002, 0.054); G.tube([a, mad(a, Ld(s, 0.1 - i * 0.12, 0.2), 0.03), mad(a, Ld(s, 0.05 - i * 0.2, -0.1), 0.062)], 0.0006, 0.0002, { seg: 3, rings: 3, round: false }); }
    }
    return G;
  });
  const poser = () => { const pose = new Pose(sk); return { pose, morph: [0, 0], solve(st) { pose.reset(); const b = Math.sin(st.t * 1.9); pose.scale(R.ribs, 1 + b * 0.012, 1 + b * 0.035, 1 + b * 0.012); pose.rot(R.head, qEuler(0, b * 0.012, 0)); pose.rot(R.ear, qEuler(0, 0, -(st.earL || 0) * 0.5)); pose.rot(R.ear + 1, qEuler(0, 0, (st.earR || 0) * 0.5)); pose.rot(R.tail, qEuler(Math.sin(st.t * 0.4) * 0.01, 0, 0)); return pose.evaluate(); } }; };
  return { rig: R, skel: sk, geos, radius: 0.35, poser };
}
