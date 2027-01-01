// Horse-family bodies: unicorn, thestral, and the hindquarters shared with hippogriff and centaur.
import { Geo, K, chainSkin } from '../core/geo.js';
import { quadRig } from './quad.js';
import { Body, loftLeg, hoof, ear, eye, hairLock, solidLock, skinSegs } from './body.js';
import { add, sub, mul, mad, norm, mix3, cross, lerp, smooth, gauss, sat, clamp, rng, noise3, fbm3, spline, TAU, PI } from '../core/util.js';

export function equineDef(o = {}) {
  const g = o.girth || 1, nk = o.neck || 1, lg = o.leg || 1;
  const Y = (y) => (y > 0.9 ? 0.9 * lg + (y - 0.9) : y * lg);
  const hy = Y(1.0);
  const head = [0, hy + 0.98 * nk, 0.62 + 0.5 * nk];
  const hd = norm(o.headDir || [0, -0.72, 0.69]);
  const hl = o.headLen || 0.6;
  return {
    head, hd, hl, hu: norm(cross(hd, [1, 0, 0])),
    pelvis: [0, Y(1.28), -0.62], spine: [0, Y(1.24), -0.05], chest: [0, Y(1.24), 0.5], rump: [0, Y(1.3), -0.9], breast: [0, Y(1.15), 0.78],
    neck: [[0, Y(1.36), 0.66], [0, lerp(Y(1.36), head[1], 0.36), lerp(0.66, head[2], 0.36)], [0, lerp(Y(1.36), head[1], 0.7), lerp(0.66, head[2], 0.72)]],
    nose: mad(head, hd, hl), jaw: add(mad(head, hd, 0.1), [0, -0.1, -0.04]),
    tail: [0, 1, 2, 3, 4].map((i) => [0, Y(1.47) - [0, 0.06, 0.25, 0.5, 0.75][i], -0.9 - [0, 0.14, 0.22, 0.25, 0.26][i]]), tailTip: [0, Y(1.47) - 1.0, -1.16],
    fore: [[0.17 * g, Y(1.12), 0.72], [0.17 * g, Y(0.86), 0.52], [0.15 * g, 0.5 * lg, 0.56], [0.15 * g, 0.17 * lg, 0.55], [0.15 * g, 0.0, 0.62]],
    hind: [[0.19 * g, Y(1.25), -0.66], [0.21 * g, Y(0.93), -0.42], [0.16 * g, 0.58 * lg, -0.74], [0.15 * g, 0.17 * lg, -0.68], [0.15 * g, 0.0, -0.61]],
    stride: 0.85,
    tune: { graze: 2.05, grazeHead: -1.2, grazeExt: 0.3, neckW: [0.62, 0.25, 0.13], headComp: 0.5, lieDrop: 0.72, lieF: [0.0, 0.05, 0.25], lieFoldF: 2.7, lieH: [0.25, 0.05, 0.35], lieFoldH: -1.2,
      curl: 0.25, sleepYaw: 1.3, sleepNeck: 0.9, sleepRoll: 0.15, tailLie: 0.15, tailLieUp: 0.3, tailSway: 0.06, tailRun: 0.5, lift: 0.12, foldF: 1.0, foldH: 0.7, grazePitch: 0.1, grazeDrop: 0.08, nod: 0.05, ...(o.tune || {}) },
  };
}

/** Head-space helper: a along the face, u up from the face axis. */
export const headFrame = (D) => (x, u, a) => [x, D.head[1] + D.hu[1] * u + D.hd[1] * a, D.head[2] + D.hu[2] * u + D.hd[2] * a];

export function sculptBarrel(B, D, o = {}) {
  const R = B.R, g = o.girth || 1, thin = o.thin || 0, y = D.spine[1];
  const k = 0.12;
  B.k(k);
  // ribcage, belly, quarters
  if (!o.noFront) {
    B.on(R.chest).ell([0, y - 0.04, 0.36], [0.26 * g, 0.36, 0.42]);
    B.ell([0, y + 0.0, 0.62], [0.2 * g, 0.27, 0.24]);                       // breast
    B.ell([0, y + 0.27, 0.42], [0.09, 0.1, 0.3]);                           // withers
    B.ell2([0.09 * g, y - 0.1, 0.7], [0.1 * g, 0.15, 0.1], { k: 0.1 });    // pectorals
  }
  B.on(R.root).ell([0, y - 0.06 + thin * 0.06, 0.0], [0.31 * g, 0.33 - thin * 0.07, 0.5]);
  B.ell([0, y + 0.12, -0.1], [0.18 * g, 0.13, 0.55]);                       // back
  B.on(R.pelvis).ell([0, y + 0.07, -0.6], [0.27 * g, 0.28, 0.36]);
  B.ell([0, y - 0.02 + thin * 0.1, -0.36], [0.24 * g * (1 - thin * 0.2), 0.25 - thin * 0.08, 0.3]); // flank
  B.ell2([0.13 * g, y + 0.14, -0.62], [0.15 * g, 0.17, 0.32], { k: 0.1 });  // croup
  if (thin) {
    B.ell2([0.2 * g, y + 0.2, -0.42], [0.06, 0.06, 0.07], { k: 0.05 });     // point of hip
    for (let i = 0; i < 8; i++) { const z = 0.36 - i * 0.09, w = 0.285 - Math.abs(i - 3) * 0.008; B.on(R.root).chain2([[0.1, y + 0.22, z, 0.016], [w * g, y + 0.06, z - 0.04, 0.02], [w * g * 0.97, y - 0.12, z - 0.1, 0.018], [0.13, y - 0.26, z - 0.15, 0.012]], { k: 0.05, n: 6 }); }
    for (let i = 0; i < 12; i++) B.ell([0, y + 0.29 + (i < 3 ? 0.04 : 0), 0.5 - i * 0.11], [0.03, 0.04, 0.04], { k: 0.04 });
  }
  // upper legs
  const F = R.legs[0], H = R.legs[2], lr = (o.legR || 1);
  if (!o.noFront) {
    B.on(F.b[0]);
    B.cone2([0.13 * g, y + 0.24, 0.42], F.J[0], 0.1, 0.12 * lr, { k: 0.1, bone: R.chest });   // scapula
    B.cone2(F.J[0], F.J[1], 0.115 * lr, 0.085 * lr, { k: 0.08 });
    B.ell2(add(mix3(F.J[0], F.J[1], 0.4), [0, 0.08, -0.1]), [0.08, 0.17, 0.13], { k: 0.08, dir: [0, -0.3, 1] }); // triceps
    B.cone2(F.J[1], mix3(F.J[1], F.J[2], 0.55), 0.08 * lr, 0.05 * lr, { k: 0.05, bone: F.b[1] });
  }
  B.on(H.b[0]);
  B.cone2(add(H.J[0], [0, 0.08, -0.05]), H.J[1], 0.17 * g * (1 - thin * 0.2), 0.1 * lr, { k: 0.1 });
  B.ell2(add(mix3(H.J[0], H.J[1], 0.35), [-0.02, 0.02, -0.2]), [0.12 * g, 0.27, 0.16 * (1 - thin * 0.3)], { k: 0.1, rot: [0, 0.25, 0] }); // hamstring
  B.cone2(H.J[1], mix3(H.J[1], H.J[2], 0.6), 0.095 * lr, 0.05 * lr, { k: 0.06, bone: H.b[1] });
  B.cone2(add(mix3(H.J[0], H.J[1], 0.4), [-0.02, -0.08, -0.24]), mix3(H.J[1], H.J[2], 0.6), 0.1 * (1 - thin * 0.3), 0.035, { k: 0.1, bone: H.b[1] });
  B.ell2(add(mix3(H.J[1], H.J[2], 0.25), [-0.01, 0.06, -0.1]), [0.09, 0.17, 0.2], { k: 0.1, bone: H.b[1], dir: sub(H.J[2], H.J[1]) });
  B.cone2(add(H.J[0], [-0.02, -0.1, -0.12]), mix3(H.J[1], H.J[2], 0.45), 0.14 * (1 - thin * 0.25), 0.06, { k: 0.1, bone: H.b[0] });
}

export function sculptNeckHead(B, D, o = {}) {
  const R = B.R, n = o.neckR || 1, Hf = headFrame(D), hl = D.hl, thin = o.thin || 0;
  const nk = D.neck, ax = { dir: D.hd };
  const up = (p, d) => add(p, [0, d * 0.6, -d * 0.8]);
  B.k(0.1).on(R.neck[0]);
  B.chain([[0, D.chest[1] + 0.02, 0.55, 0.25 * n, 0.72, 1.1], [...nk[1], 0.17 * n, 0.68, 1.15], [...mix3(nk[1], nk[2], 1), 0.125 * n, 0.68, 1.15], [...Hf(0, -0.06, 0.06), 0.09 * n, 0.75, 1.05]], { n: 10 });
  // crest
  B.chain([[...up(nk[0], 0.2), 0.07, 0.7, 1], [...up(nk[1], 0.17 * n + (o.crest || 0)), 0.075 * n, 0.6, 1], [...up(nk[2], 0.12 * n + (o.crest || 0) * 0.6), 0.06 * n, 0.6, 1], [...Hf(0, 0.03, -0.02), 0.05, 0.7, 1]], { n: 8, k: 0.08 });
  // head
  const hw = o.headW || 1;
  B.on(R.head).k(0.05);
  B.ell(Hf(0, -0.02, 0.13), [0.105 * hw, 0.1, 0.15], ax);                              // cranium
  B.ell2(Hf(0.045 * hw, -0.13, 0.17), [0.06 * hw, 0.115, 0.13], { ...ax, k: 0.05 });   // jowl / cheek
  B.chain([[...Hf(0, -0.03, 0.18), 0.095 * hw, 0.95, 1.0], [...Hf(0, -0.035, hl * 0.6), 0.066 * hw, 0.85, 1.1], [...Hf(0, -0.04, hl * 0.9), 0.06 * hw, 0.95, 1.0]], { n: 6 });
  B.chain([[...Hf(0, -0.17, 0.2), 0.06 * hw, 1.1, 0.8], [...Hf(0, -0.11, hl * 0.62), 0.04 * hw, 1, 0.9], [...Hf(0, -0.095, hl * 0.9), 0.04 * hw, 1, 0.8]], { n: 5, k: 0.04 }); // mandible
  B.ell(Hf(0, -0.045, hl * 0.95), [0.062 * hw, 0.062, 0.06], ax);                       // muzzle
  B.ell(Hf(0, -0.105, hl * 0.88), [0.035, 0.03, 0.045], { ...ax, k: 0.03 });            // chin
  B.ell2(Hf(0.085 * hw, 0.015, 0.17), [0.035, 0.035, 0.045], { ...ax, k: 0.03 });       // brow
  B.cone2(Hf(0.085 * hw, -0.07, 0.2), Hf(0.06 * hw, -0.06, hl * 0.55), 0.018, 0.012, { k: 0.03 }); // facial crest
  B.ell2(Hf(0.04 * hw, -0.02, hl * 0.97), [0.025, 0.03, 0.03], { ...ax, k: 0.02 });
  if (thin) { B.sub2(Hf(0.1, -0.06, hl * 0.55), [0.04, 0.04, 0.1], { ...ax, k: 0.03 }); B.sub2(Hf(0.09, 0.06, 0.07), [0.04, 0.03, 0.04], { k: 0.03 }); }
  B.sub2(Hf(0.118 * hw, -0.005, 0.2), [0.022, 0.026, 0.03], { ...ax, k: 0.015 });       // socket
  B.sub2(Hf(0.042 * hw, -0.03, hl * 1.03), [0.014, 0.022, 0.025], { ...ax, k: 0.012 }); // nostril
  B.S.cone(Hf(-0.06, -0.085, hl * 0.86), Hf(-0.0, -0.088, hl * 1.06), 0.006, 0.008, { op: 'sub', k: 0.01 });
  B.S.cone(Hf(0.06, -0.085, hl * 0.86), Hf(0.0, -0.088, hl * 1.06), 0.006, 0.008, { op: 'sub', k: 0.01 });
}

export function equineLegs(g, R, lod, o = {}) {
  const r = o.legR || 1, seg = [12, 8, 5][lod], rings = [30, 16, 8][lod];
  for (const L of [R.legs[0], R.legs[2]]) {
    if (L.front && o.noFront) continue;
    g.sym(() => {
      g.kind(o.kind ?? K.FUR);
      const prof = L.front
        ? [[1.25, 0.07, 0.085], [1.5, 0.058, 0.068], [1.85, 0.042, 0.048], [2.0, 0.05, 0.056, 0.005], [2.12, 0.036, 0.042], [2.5, 0.03, 0.04, -0.005], [2.88, 0.032, 0.042, -0.005], [3.0, 0.043, 0.054, -0.012], [3.2, 0.034, 0.04], [3.6, 0.04, 0.046], [3.72, 0.046, 0.05]]
        : [[1.3, 0.075, 0.11], [1.55, 0.058, 0.085, -0.01], [1.85, 0.045, 0.07, -0.02], [2.0, 0.05, 0.08, -0.025], [2.15, 0.038, 0.052], [2.5, 0.032, 0.044, -0.005], [2.88, 0.033, 0.044], [3.0, 0.044, 0.055, -0.012], [3.2, 0.035, 0.04], [3.6, 0.04, 0.046], [3.72, 0.046, 0.05]];
      loftLeg(g, L, prof.map(([u, a, b, c]) => [u, a * r, b * r, c || 0]), { seg, rings, attr: (pen, u, th, p, n) => { pen.c = [0, 0, 0, 1]; pen.e = [lerp(0.8, 1, smooth(1.3, 2, u)), 0, 0, 0]; o.attr?.(pen, u, p, n, L); } });
      hoof(g, L, 0.068 * (o.hoofR || r), 0.085, { seg: [14, 8, 5][lod], rings: lod ? 3 : 6, ...(o.hoof || {}) });
    }, R.skel.map);
  }
}

export function equineSkin(B, D, o = {}) {
  B.axial({ body: 0.36, neck: 0.24, head: 0.16, tail: 0.08, fore: o.noFront ? [0, 0, 0, 0] : [0.17, 0.11, 0, 0], hind: [0.27, 0.14, 0, 0] });
}

/** Mane along the crest, falling to one side. */
export function mane(g, B, R, D, lod, rnd, o = {}) {
  const nk = [...D.neck, D.head], Hf = headFrame(D);
  const n = [o.n || 46, 18, 0][lod], L = o.len || 0.4;
  const axis = (t) => spline([[0, D.chest[1] + 0.2, 0.5], nk[1], nk[2], Hf(0, 0, 0.02)], t);
  const crest = (t) => B.surf(axis(t), [0, 0.75, -0.66], 0.6);
  const hug = (c, side, drop, off, dz = 0) => { const q = [0, c[1] - drop, c[2] + dz - drop * 0.15]; const s = B.surf(q, [side, 0, 0], 0.5); const x = Math.abs(s[0]); return [side * (Math.max(x, 0.04) + off), q[1], q[2]]; };
  const lockPath = (c, side, l, off, wv) => { const a = hug(c, side, l * 0.3, off, -0.02), b = hug(c, side, l * 0.62, off, -0.04 + wv), e = hug(c, side, l, off, -0.06 - wv);
    b[0] = side * Math.max(Math.abs(b[0]), Math.abs(a[0])); e[0] = side * Math.max(Math.abs(e[0]), Math.abs(b[0]) * 0.97);
    return [add(c, [0, -0.02, 0]), add(c, [side * 0.05, 0.012, -0.005]), a, b, e]; };
  const skin = (t) => (pen, v) => { const f = clamp(t * 3.2 - 0.2, 0, 3); chainSkin(pen, f, [[0, R.chest], [0.6, R.neck[0]], [1.5, R.neck[1]], [2.4, R.neck[2]], [3.1, R.head]]); };
  // underlayer
  const cnt = lod === 2 ? 5 : 9;
  for (let i = 0; i < cnt; i++) {
    const t = (i + 0.5) / cnt, c = crest(t), l = L * (0.6 + 0.4 * Math.sin(t * PI)) * 0.8;
    solidLock(g, lockPath(c, 1, l, 0.0, 0), lod === 2 ? 0.07 : 0.04, { skin: skin(t), flat: 1.6, seg: lod ? 4 : 6, rings: lod ? 4 : 6, kind: o.kind });
  }
  for (let i = 0; i < n; i++) {
    const t = sat((i + rnd()) / n), c = crest(t), side = rnd() < (o.both || 0.12) ? -1 : 1;
    const l = L * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.1) * PI) ) * rnd.range(0.75, 1.15);
    const wv = rnd.sym(0.04);
    hairLock(g, lockPath(c, side, l, 0.02 + rnd() * 0.035, wv),
      (lod ? 0.09 : 0.055) * (o.wid || 1), { side: [0, 0.3, 1], skin: skin(t), seed: rnd(), c: [rnd() * (o.mix ?? 0.6), 0, 0, o.tip || 0], segs: lod ? 4 : 7, cross: !lod, normal: (p, nn) => norm([side, 0.4, 0]) });
  }
  if (lod < 2 && o.forelock !== false) for (let i = 0; i < (lod ? 2 : 6); i++) {
    const x = rnd.sym(0.03);
    hairLock(g, [Hf(x, 0.07, 0.02), Hf(x, 0.1, 0.1), Hf(x * 1.5, 0.085, 0.2 + rnd() * 0.08)], 0.03, { side: [1, 0, 0], skin: (pen) => { pen.bones = [R.head, 0, 0, 0]; pen.w = [1, 0, 0, 0]; }, seed: rnd(), segs: 4, cross: false, flutter: 0.4 });
  }
}

export function horseTail(g, R, D, lod, rnd, o = {}) {
  const pts = [...D.tail, D.tailTip], L = o.len || 1.15, full = o.full || 1;
  const stops = R.tail.map((b, i) => [i / R.tail.length + 0.08, b]);
  const skin = (pen, v) => chainSkin(pen, v * (L / 1.1), [[-0.05, R.pelvis], ...stops]);
  const path = (ox, oz, l, k = 1) => { const a = pts[0]; return [add(a, [ox * 0.2, 0, 0.03]), add(a, [ox * 0.6, -0.05, -0.15 + oz * 0.3]), add(a, [ox, -0.3 * l, -0.25 + oz]), add(a, [ox * 1.2 * k, -0.65 * l, -0.29 + oz * 1.2]), add(a, [ox * 1.3 * k, -1.0 * l, -0.3 + oz * 1.3])]; };
  g.kind(K.FUR);
  const core = path(0, 0, L * 0.92);
  g.loft(core.map((p, i) => [...p, [0.04, 0.06, 0.085, 0.08, 0.02][i] * full, [0.04, 0.06, 0.08, 0.075, 0.02][i] * full]), { seg: lod ? 6 : 10, rings: lod ? 8 : 14, capStart: 0.05, side: [1, 0, 0], fixedSide: true,
    attr: (pen, t) => { skin(pen, t * 0.92); pen.c = [0, 0, 0, 0]; pen.e = o.alt ? [0.75, 0, 1, 0] : [0.75, 1, 0, 0]; pen.q = [0, 0, t * 0.7, 0]; } });
  const n = [o.n || 34, 12, 0][lod];
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, r = rnd.range(0.04, 0.1) * full, l = L * rnd.range(0.8, 1.08);
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    hairLock(g, path(ox, oz, l, 1.2), (lod ? 0.1 : 0.065) * full, { side: [-Math.sin(a), 0, Math.cos(a)], skin: (pen, v) => skin(pen, v * (l / L)), seed: rnd(), c: [o.alt ? 1 : rnd() * (o.mix ?? 0.6), 0, 0, o.tip || 0], segs: lod ? 5 : 8, cross: !lod && i % 2 === 0,
      normal: (p) => norm([ox, 0.2, oz - 0.02]) });
  }
}

export function equineFace(g, B, R, D, lod, o = {}) {
  const Hf = headFrame(D), hw = o.headW || 1;
  g.sym(() => {
    if (lod < 2) eye(g, R.head, Hf(0.094 * hw, -0.005, 0.2), (o.eyeR || 0.027), norm(add([1, 0, 0], add(mul(D.hd, 0.35), mul(D.hu, 0.1)))), { seg: lod ? 8 : 16, rings: lod ? 4 : 6, sub: o.eyeSub ?? 2 });
    ear(g, R.ear, Hf(0.055, 0.05, 0.03), norm(add([0.35, 0, 0], add(mul(D.hu, 0.75), [0, 0.6, -0.1]))), norm(add([0.5, 0, 0], D.hd)), { len: o.earLen || 0.16, wid: 0.04, kind: o.kind, nu: lod ? 3 : 6, nv: lod ? 4 : 8, cup: 0.7,
      attr: (pen, u, v, inner) => { pen.c = [0, 0, (o.earTip || 0) * smooth(0.5, 1, v), 0.5]; if (inner) pen.e = [0.6, 0, 0.6, 0]; } });
  }, R.skel.map);
}
