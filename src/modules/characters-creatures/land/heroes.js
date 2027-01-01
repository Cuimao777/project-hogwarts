// Hero creatures: the unicorn.
import { Geo, K, chainSkin } from '../core/geo.js';
import { quadRig } from './quad.js';
import { Body, ear, eye, loftLeg, hoof } from './body.js';
import { equineDef, headFrame, equineSkin } from './equine.js';
import { exitOut } from '../core/sdf.js';
import { add, sub, mul, mad, norm, mix3, cross, dot, ortho, lerp, smooth, gauss, sat, clamp, rng, spline, TAU, PI } from '../core/util.js';

/** A ribbon of silky hair following a path. */
function silk(g, pts, wid, o = {}) {
  const n = o.segs || 8, side = o.side || [0, 0, 1];
  const layers = o.cross ? 2 : 1;
  const P = (v) => spline(pts, v);
  for (let l = 0; l < layers; l++) {
    g.kind(K.HAIR, 1); g.pen.param = (o.seed ?? 0.5) + l * 0.37;
    g.patch(o.cols || 1, n, (u, v) => {
      const c = P(v), T = norm(sub(P(Math.min(1, v + 0.04)), P(Math.max(0, v - 0.04))));
      let S = ortho(side, T); const Nn = cross(T, S);
      if (l) S = norm(add(mul(S, 0.75), mul(Nn, 0.65)));
      const w = wid * lerp(0.7, 1, smooth(0, 0.25, v)) * lerp(1, o.taper ?? 0.8, v);
      const x = u * 2 - 1;
      return mad(mad(c, S, x * w), Nn, -(o.cup || 0) * x * x * w);
    }, {
      uv: (u, v) => [u, v], inside: o.normal ? (u, v) => sub(P(v), o.normal(P(v))) : undefined,
      normal: o.normal ? (u, v, p) => o.normal(p) : null,
      attr: (pen, u, v, p) => { o.skin?.(pen, v, p); pen.c = [o.mix || 0, 0, 0, o.tip || 0]; pen.e = [o.ao ?? 1, 0, 0, 0]; pen.q = [0, 0, (o.flutter ?? 1) * v, 0]; },
    });
  }
}

function sculptUnicorn(B, D, o) {
  const R = B.R, g = o.girth, y = D.spine[1], lr = o.legR, F = R.legs[0], H = R.legs[2];
  const foal = o.foal ? 1 : 0;
  B.k(0.14);
  // barrel: deepest at the girth, rising toward the flank
  B.on(R.chest).ell([0, y - 0.05, 0.3], [0.25 * g, 0.35 - foal * 0.04, 0.42]);
  B.on(R.root).ell([0, y - 0.05, -0.02], [0.295 * g, 0.31 - foal * 0.04, 0.5]);
  B.ell([0, y + 0.1, -0.1], [0.17 * g, 0.13, 0.55]);
  B.on(R.pelvis).ell([0, y + 0.0, -0.34], [0.235 * g, 0.24 - foal * 0.03, 0.3]);
  B.ell([0, y + 0.07, -0.6], [0.265 * g, 0.27, 0.35]);
  B.ell2([0.12 * g, y + 0.15, -0.62], [0.15 * g, 0.16, 0.31], { k: 0.12 });
  // withers and breast
  B.on(R.chest);
  B.ell([0, y + 0.25, 0.4], [0.08, 0.1, 0.3], { k: 0.14, dir: [0, 0.15, 1] });
  B.ell([0, y - 0.02, 0.6], [0.19 * g, 0.25, 0.22]);
  B.ell2([0.08 * g, y - 0.1, 0.66], [0.08 * g, 0.13, 0.085], { k: 0.14 });
  // shoulder: long sloping blade and triceps
  B.cone2([0.1 * g, y + 0.25, 0.4], F.J[0], 0.09, 0.105 * lr, { k: 0.12 });
  B.ell2([0.19 * g, y + 0.06, 0.52], [0.06, 0.2, 0.1], { k: 0.1, dir: [0, 0.6, 0.8], up: [0, 0.8, -0.6] });
  B.on(F.b[0]);
  B.cone2(F.J[0], F.J[1], 0.105 * lr, 0.085 * lr, { k: 0.1 });
  B.ell2(add(mix3(F.J[0], F.J[1], 0.45), [0.01, 0.07, -0.1]), [0.075, 0.15, 0.12], { k: 0.1, dir: [0, -0.3, 1] });
  B.chain2([[...F.J[1], 0.085 * lr, 1, 1.15], [...add(mix3(F.J[1], F.J[2], 0.3), [0, 0, 0.008]), 0.07 * lr, 1, 1.15], [...mix3(F.J[1], F.J[2], 0.7), 0.046 * lr, 1, 1.1]], { k: 0.06, n: 6, bone: F.b[1] });
  // quarters
  B.on(H.b[0]);
  B.cone2(add(H.J[0], [0, 0.08, -0.05]), H.J[1], 0.165 * g, 0.1 * lr, { k: 0.12 });
  B.ell2(add(mix3(H.J[0], H.J[1], 0.3), [-0.01, 0.03, -0.17]), [0.12 * g, 0.26, 0.16], { k: 0.12, rot: [0, 0.25, 0] });
  B.cone2(add(H.J[0], [-0.02, -0.1, -0.12]), mix3(H.J[1], H.J[2], 0.45), 0.135, 0.06, { k: 0.12 });
  B.cone2(add(mix3(H.J[0], H.J[1], 0.4), [-0.02, -0.06, -0.25]), mix3(H.J[1], H.J[2], 0.65), 0.1, 0.035, { k: 0.1, bone: H.b[1] });
  B.chain2([[...H.J[1], 0.095 * lr, 1, 1.2], [...add(mix3(H.J[1], H.J[2], 0.3), [0, 0, -0.02]), 0.075 * lr, 1, 1.4], [...mix3(H.J[1], H.J[2], 0.72), 0.046 * lr, 1, 1.4]], { k: 0.07, n: 6, bone: H.b[1] });
  B.ell2(add(H.J[1], [0.0, 0.06, 0.06]), [0.05, 0.1, 0.12], { k: 0.1, dir: [0, 0.5, 1] });   // stifle fold into the flank

  // neck: arched crest, clean throatlatch
  const n = o.neckR, Hf = headFrame(D), hl = D.hl, nk = D.neck, ax = { dir: D.hd }, hw = o.headW;
  const up = (p, d) => add(p, [0, d * 0.6, -d * 0.8]);
  B.k(0.12).on(R.neck[0]);
  B.chain([[0, y + 0.0, 0.52, 0.25 * n, 0.74, 1.1], [...nk[1], 0.175 * n, 0.66, 1.15], [...nk[2], 0.13 * n, 0.66, 1.12], [...Hf(0, -0.07, 0.07), 0.088 * n, 0.75, 1.0]], { n: 12 });
  const cr = o.crest || 0;
  B.chain([[0, y + 0.27, 0.42, 0.07, 0.7, 1], [...up(nk[1], 0.16 * n + cr), 0.08 * n, 0.6, 1], [...up(nk[2], 0.125 * n + cr * 0.7), 0.062 * n, 0.6, 1], [...Hf(0, 0.02, -0.01), 0.045, 0.7, 1]], { n: 10, k: 0.1 });
  // brachiocephalic muscle running down to the point of the shoulder
  B.cone2(add(up(nk[2], -0.02), [0.045, 0, 0]), add(F.J[0], [-0.05, 0.06, 0.0]), 0.04, 0.07, { k: 0.12 });

  // head: fine, slightly dished, with a round jowl and a small muzzle
  B.on(R.head).k(0.05);
  B.ell(Hf(0, -0.015, 0.12), [0.1 * hw, 0.095, 0.14], ax);
  B.ell2(Hf(0.04 * hw, -0.125, 0.16), [0.058 * hw, 0.105, 0.12], { ...ax, k: 0.06 });
  B.chain([[...Hf(0, -0.035, 0.17), 0.092 * hw, 0.95, 1.0], [...Hf(0, -0.045, hl * 0.58), 0.064 * hw, 0.85, 1.12], [...Hf(0, -0.048, hl * 0.86), 0.054 * hw, 0.92, 1.05], [...Hf(0, -0.055, hl * 0.95), 0.05 * hw, 0.95, 1.0]], { n: 8 });
  B.chain([[...Hf(0, -0.165, 0.2), 0.058 * hw, 1.1, 0.8], [...Hf(0, -0.115, hl * 0.6), 0.04 * hw, 1, 0.95], [...Hf(0, -0.095, hl * 0.88), 0.036 * hw, 1, 0.85]], { n: 6, k: 0.05 });
  B.ell(Hf(0, -0.108, hl * 0.87), [0.03, 0.026, 0.04], { ...ax, k: 0.03 });
  B.ell2(Hf(0.08 * hw, 0.018, 0.165), [0.032, 0.03, 0.045], { ...ax, k: 0.035 });
  B.cone2(Hf(0.082 * hw, -0.07, 0.2), Hf(0.058 * hw, -0.065, hl * 0.55), 0.016, 0.01, { k: 0.035 });
  B.ell2(Hf(0.036 * hw, -0.03, hl * 0.95), [0.02, 0.026, 0.028], { ...ax, k: 0.025 });
  B.sub2(Hf(0.114 * hw, -0.005, 0.2), [0.02, 0.024, 0.03], { ...ax, k: 0.015 });
  B.sub2(Hf(0.04 * hw, -0.035, hl * 1.02), [0.012, 0.02, 0.022], { ...ax, k: 0.012 });
  for (const s of [-1, 1]) B.S.cone(Hf(s * 0.055, -0.088, hl * 0.86), Hf(0, -0.09, hl * 1.05), 0.005, 0.007, { op: 'sub', k: 0.01 });
  B.on(R.tail[0]).cone(add(D.tail[0], [0, -0.03, 0.08]), D.tail[1], 0.065, 0.042, { k: 0.06 });
}

function unicornLegs(g, R, lod, o) {
  const r = o.legR, seg = [14, 8, 5][lod], rings = [32, 16, 8][lod];
  for (const L of [R.legs[0], R.legs[2]]) g.sym(() => {
    g.kind(K.FUR, 2);
    const prof = L.front
      ? [[1.3, 0.06, 0.07], [1.5, 0.058, 0.067], [1.7, 0.05, 0.056], [1.88, 0.043, 0.048], [2.0, 0.048, 0.053, 0.004], [2.14, 0.036, 0.042], [2.5, 0.031, 0.04, -0.004], [2.86, 0.033, 0.042, -0.004], [3.0, 0.042, 0.052, -0.01], [3.22, 0.034, 0.04], [3.6, 0.04, 0.045], [3.72, 0.045, 0.049]]
      : [[1.35, 0.062, 0.09, -0.01], [1.55, 0.058, 0.082, -0.012], [1.75, 0.049, 0.07, -0.015], [1.9, 0.046, 0.07, -0.02], [2.02, 0.049, 0.076, -0.022], [2.18, 0.038, 0.052], [2.5, 0.033, 0.044, -0.004], [2.86, 0.034, 0.044], [3.0, 0.043, 0.053, -0.01], [3.22, 0.035, 0.04], [3.6, 0.04, 0.045], [3.72, 0.045, 0.049]];
    loftLeg(g, L, prof.map(([u, a, b, c]) => [u, a * r, b * r, c || 0]), { seg, rings, capStart: 0.1, attr: (pen, u) => { pen.c = [0.2, 0, 0, 0]; pen.e = [lerp(0.85, 1, smooth(1.4, 2, u)), 0, smooth(2.9, 3.7, u) * 0.35, 0]; } });
    hoof(g, L, 0.058, 0.085, { seg: [14, 8, 5][lod], rings: lod ? 3 : 6, cloven: !o.foal && lod < 2, metal: 0.5, gloss: 0.7 });
  }, R.skel.map);
}

function flowingMane(g, B, R, D, lod, rnd, o) {
  const nk = D.neck, Hf = headFrame(D), f = B.field, L = o.len;
  const axis = (t) => spline([[0, D.chest[1] + 0.18, 0.45], nk[1], nk[2], Hf(0, -0.02, 0.03)], t);
  const crest = (t) => B.surf(axis(t), [0, 0.75, -0.66], 0.6);
  const skin = (t) => (pen, v) => { const q = clamp(t * 3.2 - 0.2, 0, 3); chainSkin(pen, q, [[0, R.chest], [0.6, R.neck[0]], [1.5, R.neck[1]], [2.4, R.neck[2]], [3.1, R.head]]); };
  // half width of the body at a given height and depth
  const cache = new Map();
  const half = (yy, z) => { const i = Math.round(yy / 0.03), j = Math.round(z / 0.03), key = i * 1000 + j; let h = cache.get(key);
    if (h === undefined) { const c = [0, i * 0.03, j * 0.03]; h = f(0, c[1], c[2]) < 0 ? exitOut(f, c, [1, 0, 0], 0.6) : 0; cache.set(key, h); } return h; };
  const path = (c, side, l, off, ph, sweep) => {
    const pts = [add(c, [-side * 0.035, -0.035, 0]), add(c, [side * 0.025, 0.015 + off * 0.3, -0.005])];
    let x = 0.05;
    const N = 6;
    for (let i = 1; i <= N; i++) {
      const v = i / N, drop = l * v;
      const wave = Math.sin(v * 8 + ph) * 0.05 * (0.3 + v);
      const z = c[2] - sweep * v * v - drop * 0.05 + wave, yy = c[1] - drop;
      x = Math.max(x * 0.985, half(yy, z), half(yy + 0.05, z + 0.04));
      pts.push([side * (x + off + 0.015 + 0.04 * v * v + 0.02 * (0.5 + 0.5 * Math.sin(v * 10 + ph * 1.7))), yy, z]);
    }
    return pts;
  };
  const lenAt = (t) => L * (0.55 + 0.45 * Math.sin(clamp(t * 1.05 + 0.05, 0, 1) * PI) ** 0.8);
  // a soft core under the ribbons
  const core = lod === 2 ? 6 : lod === 1 ? 8 : 0;
  for (let i = 0; i < core; i++) {
    const t = (i + 0.5) / core, c = crest(t), pts = path(c, 1, lenAt(t) * 0.7, -0.005, i, 0.12);
    g.kind(K.FUR, 2);
    g.loft(pts.map((p, j) => { const k = (lod === 2 ? 0.07 : 0.05) * (1 - (j / (pts.length - 1)) * 0.85); return [...p, k * 0.45, k * 1.5]; }), { seg: lod ? 4 : 6, rings: lod ? 5 : 8, capStart: 0.1, side: [1, 0, 0], fixedSide: true,
      attr: (pen, v) => { skin(t)(pen, v); pen.c = [0, 0, 0, 0]; pen.e = [lerp(0.7, 0.95, v), 1, 0, 0]; pen.q = [0, 0, v * 0.5, 0]; } });
  }
  const n = [o.n, Math.round(o.n * 0.35), 0][lod];
  for (let i = 0; i < n; i++) {
    const t = sat((i + rnd()) / n), c = crest(t), layer = i % 3;
    const side = 1;
    const l = lenAt(t) * rnd.range(0.7, 1.15) * (0.9 + 0.15 * Math.sin(t * 17)) * (side < 0 ? 0.6 : 1) * (1 - layer * 0.1);
    // neighbouring locks share a wave so the mane reads as one flowing mass
    const ph = t * 5 + rnd() * 1.2;
    silk(g, path(c, side, l, 0.012 + layer * 0.016 + rnd() * 0.01, ph, 0.06 + rnd() * 0.14), (lod ? 0.1 : 0.065) * rnd.range(0.8, 1.2), { taper: 0.6,
      side: [0, 0.25, 1], skin: skin(t), seed: rnd(), mix: rnd() * 0.8, tip: 0.5, segs: lod ? 5 : 10, cross: !lod && i % 3 === 0, ao: 0.9 + layer * 0.05,
      normal: () => norm([side, 0.45, 0.1]),
    });
  }
  // forelock falling beside the horn
  if (lod < 2 && o.forelock !== false) for (let i = 0; i < (lod ? 3 : 7); i++) {
    const x = rnd.sym(0.035), s = i % 3 === 0 ? -1 : 1, l = rnd.range(0.14, 0.22);
    silk(g, [Hf(x, 0.06, 0.0), Hf(x, 0.095, 0.07), Hf(x * 0.5 + s * 0.05, 0.08, 0.14), Hf(x * 0.5 + s * 0.075, 0.055, 0.1 + l), Hf(x * 0.5 + s * 0.085, 0.03, 0.16 + l)], 0.02, {
      side: [1, 0, 0.3], skin: (pen) => { pen.bones = [R.head, 0, 0, 0]; pen.w = [1, 0, 0, 0]; }, seed: rnd(), mix: rnd(), segs: 6, flutter: 0.5, normal: () => norm(add(D.hu, [s * 0.6, 0, 0])) });
  }
}

function flowingTail(g, R, D, lod, rnd, o) {
  const a = D.tail[0], L = o.len, full = o.full || 1;
  const stops = R.tail.map((b, i) => [i / R.tail.length + 0.08, b]);
  const skin = (k) => (pen, v) => chainSkin(pen, v * k * (L / 1.1), [[-0.05, R.pelvis], ...stops]);
  const path = (ox, oz, l, ph, amp) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const v = i / 8;
      const spread = 0.25 + 0.85 * smooth(0, 0.4, v) - 0.3 * smooth(0.6, 1, v);
      const back = 0.3 * (1 - Math.exp(-v * 6)) + 0.1 * v * v;
      const lift = 0.05 * Math.sin(Math.min(1, v * 4) * PI);
      pts.push([a[0] + ox * spread + Math.sin(v * 6 + ph) * amp * v, a[1] + lift - l * v * (0.75 + 0.25 * v), a[2] + 0.03 - back + oz * spread + Math.cos(v * 5 + ph) * amp * 0.6 * v]);
    }
    return pts;
  };
  g.kind(K.FUR, 2);
  const core = path(0, 0, L * 0.8, 0, 0);
  g.loft(core.map((p, i) => { const v = i / 8, r = (0.035 + 0.05 * Math.sin(Math.min(1, v * 1.1) * PI) ** 0.7) * full * (1 - v * 0.5); return [...p, r, r]; }), { seg: lod ? 6 : 10, rings: lod ? 8 : 16, capStart: 0.05, side: [1, 0, 0], fixedSide: true,
    attr: (pen, t) => { skin(0.8)(pen, t); pen.c = [0, 0, 0, 0]; pen.e = [0.75, 1, 0, 0]; pen.q = [0, 0, t * 0.7, 0]; } });
  const n = [o.n, Math.round(o.n * 0.35), 0][lod];
  for (let i = 0; i < n; i++) {
    const an = (i / n) * TAU * 3 + rnd(), r = rnd.range(0.05, 0.12) * full, k = rnd.range(0.65, 1.08);
    const ox = Math.cos(an) * r, oz = Math.sin(an) * r * 0.9;
    silk(g, path(ox, oz, L * k, an * 0.7 + rnd(), 0.06 * full), (lod ? 0.11 : 0.075) * full, { taper: 0.55,
      side: [-Math.sin(an), 0, Math.cos(an)], skin: skin(k), seed: rnd(), mix: rnd() * 0.8, tip: 0.5, segs: lod ? 6 : 12, cross: !lod && i % 2 === 0,
      ao: lerp(0.8, 1, r / (0.12 * full)), normal: () => norm([ox, 0.25 * r * 4, oz - 0.03]) });
  }
}

// ------------------------------------------------------------------ unicorn
export function buildUnicorn(lods = [0, 1, 2], variant = 'adult') {
  const foal = variant === 'foal';
  const tune = { tailSway: 0.1, tailHz: 1.1, tailRest: 0.08, tailRun: 0.6 };
  const o = foal ? { foal: true, girth: 0.8, neck: 0.8, leg: 1.15, headLen: 0.5, neckR: 0.85, legR: 0.95, headW: 1.05, tune }
    : { girth: 0.94, neck: 1.05, leg: 1.04, headLen: 0.57, neckR: 0.95, legR: 0.95, crest: 0.04, headW: 0.97, headDir: [0, -0.78, 0.62], tune };
  const D = equineDef(o), Hf = headFrame(D);
  D.ear = Hf(0.055, 0.05, 0.03); delete D.jaw;
  const R = quadRig(D);
  const B = new Body(R);
  sculptUnicorn(B, D, o);
  equineSkin(B, D);
  const geos = lods.map((lod) => {
    const g = new Geo(24000), rnd = rng('unicorn');
    g.kind(K.FUR, 2);
    const y = D.spine[1];
    B.mesh(g, { h: [0.021, 0.04, 0.075][lod], aoDist: 0.3, aoK: 1.25, relax: 4, attr: (pen, p, n, ao) => {
      const al = ((p[1] - D.head[1]) * D.hd[1] + (p[2] - D.head[2]) * D.hd[2]) / D.hl, onHead = p[2] > D.head[2] - 0.05 && p[1] > D.head[1] - 0.7 ? 1 : 0;
      const muz = smooth(0.72, 1.02, al) * onHead;
      const eyeD = onHead ? gauss(Math.hypot(Math.abs(p[0]) - 0.1, ...[1, 2].map((i) => p[i] - Hf(0, -0.005, 0.2)[i])), 0, 0.04) : 0;
      // dapples sit over the barrel and quarters
      const dap = smooth(0.75, 0.3, p[2]) * smooth(y - 0.35, y - 0.05, p[1]) * (1 - onHead);
      pen.c = [smooth(0.3, -0.8, n[1]) * 0.8, smooth(0.3, 1, n[1]) * 0.6, 0, dap]; pen.e = [ao, 0, Math.max(muz * 0.7, eyeD * 0.5), muz * 0.4];
    } });
    unicornLegs(g, R, lod, o);
    const hw = o.headW;
    g.sym(() => {
      if (lod < 2) eye(g, R.head, Hf(0.093 * hw, -0.005, 0.2), foal ? 0.031 : 0.027, norm(add([1, 0, 0], add(mul(D.hd, 0.35), mul(D.hu, 0.1)))), { seg: lod ? 8 : 18, rings: lod ? 4 : 7, sub: 2 });
      ear(g, R.ear, Hf(0.055, 0.05, 0.03), norm(add([0.3, 0, 0], add(mul(D.hu, 0.7), [0, 0.7, -0.05]))), norm(add([0.5, 0, 0], D.hd)), { len: 0.16, wid: 0.038, kind: K.FUR, sub: 2, nu: lod ? 3 : 8, nv: lod ? 4 : 10, cup: 0.8, curl: -0.06,
        shape: (v) => Math.max(0.05, Math.sin(PI * Math.min(1, 0.15 + v * 0.85)) ** 0.7 * (1 - v * 0.45)),
        attr: (pen, u, v, inner) => { pen.c = [0, 0.3, 0, 0]; if (inner) pen.e = [0.8, 0, 0.4, 0]; } });
    }, R.skel.map);
    if (!foal) {
      // spiralled horn
      g.kind(K.KERATIN); g.bone(R.head);
      const base = Hf(0, 0.06, 0.15), dir = norm(add(mul(D.hu, 1.0), add(mul(D.hd, 0.6), [0, 0.3, 0]))), L = 0.62;
      const X = [1, 0, 0], Y = cross(dir, X);
      g.patch(lod ? 8 : 20, lod ? 8 : 56, (u, v) => {
        const a = u * TAU, tw = Math.sin(a * 2 - v * 36);
        const r = 0.031 * (1 - v) ** 0.9 * (1 + (lod ? 0 : 0.14 * tw)) + 0.0015;
        return mad(mad(mad(base, dir, v * L - 0.02), X, Math.cos(a) * r), Y, Math.sin(a) * r);
      }, { wrap: true, inside: (u, v) => mad(base, dir, v * L - 0.02), uv: (u, v) => [u, v * 0.5], attr: (pen, u, v) => { pen.c = [1, 0, 0.25, 0]; pen.e = [0.8 + 0.2 * Math.sin(u * TAU * 2 - v * 36), 0, 0, 0.8]; } });
      if (lod === 0) {
        for (let i = 0; i < 7; i++) { const b = Hf(rnd.sym(0.018), -0.115, D.hl * (0.74 + rnd() * 0.08)); silk(g, [b, add(b, [0, -0.07, -0.01]), add(b, [rnd.sym(0.02), -0.14 - rnd() * 0.04, -0.05])], 0.022, { skin: (pen) => { pen.bones = [R.head, 0, 0, 0]; pen.w = [1, 0, 0, 0]; }, seed: rnd(), segs: 5, mix: rnd() }); }
        for (const L of R.legs) for (let i = 0; i < 7; i++) {
          const a = lerp(-1.7, 1.7, i / 6) + PI, b = add(L.J[3], [Math.sin(a) * 0.028, 0.05, Math.cos(a) * 0.035]);
          silk(g, [b, add(b, [Math.sin(a) * 0.025, -0.08, Math.cos(a) * 0.035]), add(b, [Math.sin(a) * 0.04, -0.17, Math.cos(a) * 0.05 - 0.03])], 0.028, { side: [Math.cos(a), 0, -Math.sin(a)], skin: (pen, v) => chainSkin(pen, v, [[0, L.b[2]], [0.6, L.b[3]]]), seed: rnd(), segs: 4, flutter: 0.3, mix: rnd(), normal: () => [Math.sin(a), 0.2, Math.cos(a)] });
        }
      }
    }
    flowingMane(g, B, R, D, lod, rnd, foal ? { len: 0.16, n: 30, forelock: false } : { len: 0.95, n: 110 });
    flowingTail(g, R, D, lod, rnd, foal ? { len: 0.75, full: 0.8, n: 20 } : { len: 1.38, full: 1.25, n: 64 });
    return g;
  });
  return { rig: R, skel: R.skel, geos, radius: 2.2 };
}

export function unicornLook(R, variant) {
  if (variant === 'foal') return { dorsal: '#c09a50', ventral: '#d4b878', accent: '#b08a44', style: 7, p0: [0.03, 0, 0, 0.5], scale: 7, pattern: 0.5, p1: [3, 0.9, 0.4, 0.4], x1: '#dcc488', x3: '#c8a868', x2: '#a08060', pale: '#ecdcb0', keratin: '#b8923c', tip: 0.1, iris: '#3a2a40', pupil: 0.45, pupilShape: 2, rough: 0.55, sheen: 0.9, x4: '#6a5030', d0: [0, 0, 0.03, 0], d1: [0.01, 0.8, 1.2, R() * 9], seed: R() * 9 };
  const sv = variant === 'silver';
  return { dorsal: sv ? '#a3a8b0' : '#cfcdc9', ventral: sv ? '#b4b8be' : '#d8d6d4', accent: sv ? '#9a9fa8' : '#c8c6c4', style: 7, p0: [sv ? 0.1 : 0.06, 0, 0, 1], scale: 7, pattern: 0.4, p1: [2.5, 0.9, 0.4, 0.35],
    x1: sv ? '#c8ccd4' : '#e6e4e2', x3: sv ? '#a8aebb' : '#cfd2dc', x2: sv ? '#7c7e88' : '#9a9098', pale: '#eef0f8',
    keratin: '#c4a050', tip: 0.05, x4: '#e8e0cc', iris: '#3c3a66', pupil: 0.45, pupilShape: 2, x3w: 0.15, rough: 0.5, sheen: 0.9, irid: 0.0, glow: 0.006, trans: 0.2,
    d0: [0, 0, 0.05, 0], d1: [0.01, 1.1, 0.9, R() * 9], seed: R() * 9 };
}
