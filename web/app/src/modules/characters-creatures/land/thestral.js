import { Geo, K, chainSkin } from '../core/geo.js';
import { quadRig } from './quad.js';
import { Body, ear, eye, hairLock } from './body.js';
import { equineDef, headFrame, sculptBarrel, sculptNeckHead, equineLegs, equineSkin, horseTail } from './equine.js';
import { layoutMembrane, buildMembrane, poseMembrane } from './membrane.js';
import { add, sub, mul, mad, norm, mix3, lerp, smooth, rng, jitterCol, spline } from '../core/util.js';

export function buildThestral(lods = [0, 1, 2]) {
  const o = { girth: 0.86, neck: 1.12, leg: 1.12, headLen: 0.66, neckR: 0.72, legR: 0.85, thin: 1, headW: 0.92, headDir: [0, -0.6, 0.8],
    tune: { graze: 2.1, flyNeck: 0.75, flyHead: -0.1, tailRun: 0.9, tailFly: 1.3, neckRest: 0.12 } };
  const D = equineDef(o), Hf = headFrame(D);
  D.ear = Hf(0.05, 0.05, 0.03); delete D.jaw;
  const R = quadRig(D);
  const B = new Body(R);
  sculptBarrel(B, D, o); sculptNeckHead(B, D, o);
  // draconic brow horns and cheek spurs
  B.on(R.head);
  B.cone2(Hf(0.07, 0.04, 0.24), Hf(0.09, 0.06, 0.1), 0.02, 0.03, { k: 0.03 });
  B.cone2(Hf(0.07, -0.2, 0.12), Hf(0.1, -0.24, 0.0), 0.03, 0.012, { k: 0.03 });
  B.chain([[...Hf(0, 0.04, 0.2), 0.02], [...Hf(0, 0.035, 0.4), 0.016], [...Hf(0, 0.03, 0.58), 0.014]], { k: 0.03 });
  B.on(R.tail[0]).cone(add(D.tail[0], [0, -0.03, 0.08]), D.tail[1], 0.05, 0.035, { k: 0.05 });
  equineSkin(B, D);
  const y = D.spine[1];
  layoutMembrane(R, { parent: R.chest, at: [0.16, y + 0.27, 0.42], span: 3.3, chord: 1.5, attach: [0.2, y + 0.12, -0.45], attachBone: R.pelvis, thick: 0.016,
    fold: { d0: [0.3, 0.3, -0.9], d1: [0.02, 0.42, 0.9], d2: [0.07, -0.36, -0.93], fan: 0.28 } });
  R.extra = (poser, st) => poseMembrane(poser.pose, R, st);

  const geos = lods.map((lod) => {
    const g = new Geo(20000), rnd = rng('thestral');
    g.kind(K.SKIN);
    B.mesh(g, { h: [0.02, 0.04, 0.075][lod], aoDist: 0.2, aoK: 1.4, attr: (pen, p, n, ao) => { pen.c = [smooth(0, -0.8, n[1]), 0, 0, 1]; pen.e = [ao, 0, 0, 0]; } });
    equineLegs(g, R, lod, { legR: o.legR, kind: K.SKIN, hoof: { dark: 0.3 } });
    g.sym(() => {
      if (lod < 2) eye(g, R.head, Hf(0.088, -0.005, 0.2), 0.03, norm(add([1, 0, 0], mul(D.hd, 0.4))), { sub: 0, seg: lod ? 8 : 14 });
      ear(g, R.ear, Hf(0.05, 0.05, 0.03), norm([0.45, 0.75, -0.5]), [0.6, 0, 1], { len: 0.2, wid: 0.045, kind: K.SKIN, nu: lod ? 3 : 5, nv: lod ? 4 : 7, shape: (v) => (1 - v) * Math.min(1, 0.5 + v * 4) });
    }, R.skel.map);
    // sparse mane
    if (lod < 2) for (let i = 0; i < (lod ? 8 : 26); i++) {
      const t = rnd(), p = spline([[0, y + 0.2, 0.5], D.neck[1], D.neck[2], D.head], t), c = B.surf(p, [0, 0.75, -0.66], 0.5), sd = rnd() < 0.7 ? 1 : -1, l = rnd.range(0.15, 0.4);
      hairLock(g, [c, add(c, [sd * 0.06, 0, 0]), add(c, [sd * 0.11, -l * 0.5, -0.04]), add(c, [sd * 0.13, -l, -0.08])], 0.025, { side: [0, 0, 1], cross: false, segs: 4, seed: rnd(),
        skin: (pen) => chainSkin(pen, t * 3, [[0, R.chest], [0.6, R.neck[0]], [1.5, R.neck[1]], [2.4, R.neck[2]], [3.1, R.head]]) });
    }
    horseTail(g, R, D, lod, rnd, { len: 1.1, full: 0.45, n: 14 });
    buildMembrane(g, R, lod, { scallop: 0.25 });
    return g;
  });
  return { rig: R, skel: R.skel, geos, radius: 4 };
}

export const thestralLook = (R) => ({
  dorsal: jitterCol('#3a3739', R, 0.12), ventral: '#45403f', accent: '#4a3a3a', dark: '#1a1819', darkAmt: 0.5, scale: 2.2, pattern: 0.8, style: 4, p0: [1.5, 0.3, 0, 0], p1: [3, 0.7, 0.5, 0.8],
  x1: '#1c1a1a', x2: '#2c2a2a', x3: '#3a2e30', keratin: '#1a1818', iris: '#c8ccd0', pupilShape: 3, eyeGlow: 0.5, rough: 0.5, sheen: 0.6, trans: 0.35,
  d0: [0, 0, 0.03, 0], d1: [0.01, 0.8, 1.3, R() * 9], seed: R() * 9,
});
