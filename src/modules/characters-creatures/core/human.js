// Shared humanoid upper body (head, torso, arms, hands) for ghosts, centaurs and merfolk.
// Built in a local frame: origin at the waist, +Y up, +Z forward, +X = left. Adult proportions in metres.
import { K, chainSkin } from './geo.js';
import { Sculpt, fieldOf, wrapField, exitOut } from './sdf.js';
import { add, sub, mul, mad, norm, mix3, cross, lerp, smooth, gauss, sat, TAU, PI } from './util.js';

/**
 * o: { at:[x,y,z], s, fem, bulk, gaunt, parent, prefix, armDrop, kind, sub, paint(pen, part, p, n, info), lod, noTorso, eyes }
 */
export function humanRig(sk, o = {}) {
  const at = o.at || [0, 0, 0], s = o.s || 1, pre = o.prefix || 'h_';
  const W = (x, y, z) => [at[0] + x * s, at[1] + y * s, at[2] + z * s];
  const fem = o.fem || 0, bulk = o.bulk || 1;
  const sw = lerp(0.185, 0.16, fem) * (0.9 + 0.1 * bulk);
  const H = { o, s, W, fem, bulk, sw, at };
  const drop = o.armDrop ?? 1.15;
  H.J = { pelvis: W(0, 0, 0), spine: W(0, 0.14, 0), chest: W(0, 0.3, 0), neck: W(0, 0.5, -0.01), head: W(0, 0.585, 0.0), hc: W(0, 0.665, 0.012) };
  H.J.sh = W(sw, 0.435, -0.015);
  const ad = [Math.cos(drop), -Math.sin(drop), 0];
  H.armDir = ad; H.l1 = 0.29 * s; H.l2 = 0.26 * s;
  H.J.el = mad(H.J.sh, ad, H.l1);
  H.J.wr = add(mad(H.J.el, ad, H.l2), [0, 0, 0.02 * s]);
  H.foreDir = norm(sub(H.J.wr, H.J.el));
  const B = (H.B = {});
  B.pelvis = sk.add(pre + 'pelvis', o.parent ?? null, H.J.pelvis);
  B.spine = sk.add(pre + 'spine', B.pelvis, H.J.spine);
  B.chest = sk.add(pre + 'chest', B.spine, H.J.chest);
  B.neck = sk.add(pre + 'neck', B.chest, H.J.neck);
  B.head = sk.add(pre + 'head', B.neck, H.J.head);
  B.arm = sk.pair(pre + 'arm', B.chest, H.J.sh);
  B.fore = sk.pair(pre + 'fore', B.arm, H.J.el);
  B.hand = sk.pair(pre + 'hand', B.fore, H.J.wr);
  H.skel = sk;
  H.torsoStops = [[-0.02, B.pelvis], [0.16, B.spine], [0.32, B.chest], [0.47, B.chest], [0.54, B.neck], [0.6, B.head]];
  H.skinY = (pen, y) => chainSkin(pen, (y - at[1]) / s, H.torsoStops);
  return H;
}

export function buildHead(g, H, o = {}) {
  const { s, fem } = H, gaunt = H.o.gaunt || 0, c = H.J.hc, lod = o.lod || 0;
  const L = (x, y, z) => [c[0] + x * s, c[1] + y * s, c[2] + z * s];
  const R3 = (x, y, z) => [x * s, y * s, z * s];
  const sc = new Sculpt(); sc.k = 0.02 * s;
  const jaw = lerp(1, 0.86, fem);
  sc.ell(L(0, 0.018, -0.012), R3(0.074, 0.088, 0.096));
  sc.ell(L(0, -0.03, 0.03), R3(0.062 * lerp(1, 0.93, fem), 0.07, 0.065));
  sc.ell2(L(0.04 * jaw, -0.068, 0.0), R3(0.02, 0.025, 0.035), { k: 0.025 * s });                 // jaw angle
  sc.cone2(L(0.045 * jaw, -0.075, 0.0), L(0.012, -0.098, 0.062), 0.016 * s, 0.014 * s, { k: 0.02 * s });
  sc.ell(L(0, -0.1, 0.068), R3(0.02 * jaw, 0.017, 0.018), { k: 0.015 * s });                    // chin
  sc.ell2(L(0.045, -0.012, 0.055), R3(0.02, 0.014, 0.022), { k: 0.02 * s });                    // cheekbone
  sc.cone(L(-0.04, 0.03, 0.078), L(0.04, 0.03, 0.078), 0.013 * s * (1 - fem * 0.4), 0.013 * s * (1 - fem * 0.4), { k: 0.015 * s }); // brow
  sc.cone(L(0, -0.06, -0.02), L(0, -0.2, -0.03), 0.05 * s * lerp(1.08, 0.9, fem) * (0.85 + 0.15 * H.bulk), 0.056 * s * lerp(1.08, 0.9, fem) * (0.85 + 0.15 * H.bulk), { k: 0.03 * s });
  // nose
  const nl = o.nose || 1;
  sc.cone(L(0, 0.018, 0.086), L(0, -0.03 * nl, 0.108 + 0.006 * nl), 0.008 * s, 0.011 * s, { k: 0.01 * s });
  sc.ell2(L(0.012, -0.034 * nl, 0.094), R3(0.009, 0.008, 0.01), { k: 0.008 * s });
  // lips
  sc.ell(L(0, -0.06, 0.088), R3(0.022, 0.007, 0.01), { k: 0.008 * s });
  sc.ell(L(0, -0.072, 0.085), R3(0.018, 0.007, 0.01), { k: 0.008 * s });
  // sockets, cheeks
  sc.ell2(L(0.031, 0.008, 0.092), R3(0.019, 0.013 + gaunt * 0.004, 0.02 + gaunt * 0.008), { op: 'sub', k: 0.012 * s });
  if (gaunt > 0) sc.ell2(L(0.058, -0.05, 0.055), R3(0.02, 0.025, 0.025).map((v) => v * gaunt), { op: 'sub', k: 0.02 * s });
  sc.cone(L(-0.02, -0.066, 0.099), L(0.02, -0.066, 0.099), 0.0025 * s, 0.0025 * s, { op: 'sub', k: 0.004 * s });
  const f = (H.headField = fieldOf(sc));
  H.headL = L;
  const spine = [L(0, -0.19, -0.03), L(0, -0.12, -0.015), L(0, -0.06, 0.015), L(0, 0.0, 0.01), L(0, 0.04, 0.0)];
  const wrap = (H.headWrap ||= wrapField(f, spine, { nt: lod ? 24 : 44, na: lod ? 32 : 56, maxR: 0.2 * s, capA: 0.001, capB: 0.25, inward: false }));
  const nA = lod ? 20 : 44, nT = lod ? 16 : 40;
  const amap = (u) => { const a = u * 2 - 1, m = Math.abs(a); return PI / 2 * (H.faceSign || 1) + Math.sign(a) * PI * (0.55 * m + 0.45 * m * m); };
  // which way is +Z on the wrap?
  const fr = wrap.frame(0.6); H.faceSign = fr.U[2] > 0 ? 1 : -1;
  g.kind(o.kind ?? K.SKIN, o.sub || 0);
  g.patch(nA, nT, (u, v) => wrap.point(lerp(0.02, 1, v), amap(u)), {
    wrap: true, inside: (u, v) => wrap.frame(v).c, uv: (u, v) => [u, v],
    attr: (pen, u, v, p, n) => {
      H.skinY(pen, p[1]);
      const q = [(p[0] - c[0]) / s, (p[1] - c[1]) / s, (p[2] - c[2]) / s];
      const eye = gauss(Math.abs(q[0]), 0.031, 0.017) * gauss(q[1], 0.008, 0.012) * smooth(0.05, 0.07, q[2]);
      const mouth = gauss(q[0], 0, 0.02) * gauss(q[1], -0.066, 0.005) * smooth(0.07, 0.085, q[2]);
      pen.e = [1 - 0.55 * eye - 0.4 * mouth - 0.3 * smooth(-0.1, -0.16, q[1]) * smooth(-0.02, 0.04, q[2]), 0, 0, 0];
      pen.c = [0, 0, 0, 0];
      o.paint?.(pen, 'head', p, n, { q, eye, mouth });
    },
  });
  // ears
  if (!lod && o.ears !== false) g.sym(() => {
    g.kind(o.kind ?? K.SKIN, o.sub || 0); g.bone(H.B.head);
    const e = L(0.074, -0.005, -0.012);
    o.paint?.(g.pen, 'ear', e, [1, 0, 0], {});
    if (o.finEars) g.loft([[...e, 0.006 * s, 0.02 * s], [...add(e, [0.03 * s, 0.02 * s, -0.03 * s]), 0.004 * s, 0.03 * s], [...add(e, [0.06 * s, 0.05 * s, -0.07 * s]), 0.001, 0.004 * s]], { seg: 6, rings: 5 });
    else g.blob(e, R3(0.01, 0.03, 0.018), { seg: 8, rings: 6 });
  }, H.skel.map);
  // eyes
  g.sym(() => {
    const d = norm([0.36, 0.09, 1]), org = L(0, 0, 0);
    const t = exitOut(f, org, d, 0.2 * s);
    const r = (o.eyeR || 0.0125) * s;
    const e = mad(org, d, t - r * 0.45);
    H.eyeC = e;
    g.kind(o.eyeKind ?? K.EYE, o.eyeSub ?? 0); g.bone(H.B.head);
    o.paint?.(g.pen, 'eye', e, [0, 0, 1], {});
    g.eye(e, r, norm([0.08, 0, 1]), [0, 1, 0], { seg: lod ? 8 : 14, rings: lod ? 3 : 6, maxA: 1.6 });
  }, H.skel.map);
  return wrap;
}

/** Torso from below the waist to the neck. */
export function buildTorso(g, H, o = {}) {
  const { s, fem, bulk, W } = H, lod = o.lod || 0, pad = o.pad || 0;
  const R3 = (x, y, z) => [x * s + pad, y * s + pad, z * s + pad];
  const sc = new Sculpt(); sc.k = 0.06 * s;
  const wst = lerp(1, 0.84, fem) * bulk, ch = lerp(1, 0.9, fem) * bulk, belly = o.belly || 0;
  sc.ell(W(0, -0.04, 0), R3(0.155 * lerp(1, 1.1, fem) * (0.8 + 0.2 * bulk), 0.12, 0.105));
  sc.ell(W(0, 0.13, 0.005), R3(0.135 * wst, 0.15, 0.098 * bulk));
  if (belly) sc.ell(W(0, 0.1, 0.05), R3(0.15 * bulk, 0.15, 0.1 + belly * 0.08));
  sc.ell(W(0, 0.31, 0.0), R3(0.16 * ch, 0.16, 0.112 * (0.85 + 0.15 * bulk)));
  sc.cone(W(-H.sw * 0.85, 0.425, -0.015), W(H.sw * 0.85, 0.425, -0.015), 0.062 * s * ch + pad, 0.062 * s * ch + pad);
  sc.cone(W(0, 0.44, -0.02), W(0, 0.53, -0.02), 0.075 * s, 0.05 * s, { k: 0.05 * s });
  if (fem > 0.3) sc.ell2(W(0.075, 0.3, 0.085), R3(0.062, 0.058, 0.05), { k: 0.04 * s });
  else if (o.muscle) {
    sc.ell2(W(0.075, 0.345, 0.075), R3(0.08 * ch, 0.06, 0.045), { k: 0.03 * s });
    for (let i = 0; i < 3; i++) sc.ell2(W(0.035, 0.22 - i * 0.065, 0.092 * bulk), R3(0.032, 0.03, 0.018), { k: 0.02 * s });
    sc.ell2(W(0.12 * ch, 0.3, -0.05), R3(0.06, 0.12, 0.06), { k: 0.04 * s });
  }
  if (o.extra) o.extra(sc, W, R3);
  const f = fieldOf(sc);
  const y0 = o.y0 ?? -0.1;
  const wrap = wrapField(f, [W(0, y0, 0), W(0, 0.2, 0), W(0, 0.42, -0.01), W(0, 0.5, -0.02)], { nt: 32, na: 40, maxR: 0.4 * s, capA: o.capA ?? 0.001, capB: 0.08 });
  H.torsoWrap = wrap; H.torsoField = f;
  g.kind(o.kind ?? K.SKIN, o.sub || 0);
  g.patch(lod ? 14 : 32, lod ? 10 : 28, (u, v) => { const th = u * TAU, p = wrap.point(v, th); return o.warp ? o.warp(p, wrap.normal(v, th), v, th) : p; }, {
    wrap: true, inside: (u, v) => wrap.frame(v).c, uv: (u, v) => [u * 2, v * 1.5],
    attr: (pen, u, v, p, n) => {
      H.skinY(pen, p[1]);
      const lx = Math.abs(p[0] - H.at[0]) / s, ly = (p[1] - H.at[1]) / s;
      const aw = smooth(H.sw * 0.7, H.sw * 1.15, lx) * smooth(0.3, 0.42, ly) * 0.5;
      if (aw > 0.01) { pen.bones = [pen.bones[0], pen.bones[1], H.B.arm + (p[0] < H.at[0] ? 1 : 0), 0]; pen.w = [pen.w[0] * (1 - aw), pen.w[1] * (1 - aw), aw, 0]; }
      pen.c = [0, 0, 0, 0]; pen.e = [1 - 0.3 * aw * 2 * smooth(0.42, 0.34, ly), 0, 0, 0];
      o.paint?.(pen, 'torso', p, n, { v, th: u * TAU, q: [(p[0] - H.at[0]) / s, ly, (p[2] - H.at[2]) / s] });
    },
  });
  return wrap;
}

export function buildArms(g, H, o = {}) {
  const { s, fem, bulk, J, B } = H, lod = o.lod || 0, k = lerp(1.05, 0.85, fem) * bulk * s * (o.thick || 1);
  g.sym(() => {
    const a = J.sh, e = J.el, w = J.wr, d = H.armDir;
    const K_ = (p, r, r2 = r) => [p[0], p[1], p[2], r * k, r2 * k];
    g.kind(o.kind ?? K.SKIN, o.sub || 0);
    const end = o.sleeveEnd ?? 1;
    const keys = [K_(mad(a, d, -0.05 * s), 0.04), K_(a, 0.056), K_(mix3(a, e, 0.4), 0.047, 0.05), K_(mix3(a, e, 0.85), 0.037), K_(e, 0.037), K_(mix3(e, w, 0.25), 0.04, 0.042), K_(mix3(e, w, 0.8), 0.027, 0.024), K_(w, 0.026, 0.02)];
    if (!o.handsOnly) g.loft(keys, { seg: lod ? 6 : 12, rings: lod ? 8 : 20, capStart: 0.06, t0: o.t0 || 0, t1: end, uv: (u, v) => [u, v * 2],
      attr: (pen, t, th, p, n) => {
        chainSkin(pen, t, [[0.02, B.chest], [0.16, B.arm], [0.5, B.arm], [0.64, B.fore], [0.95, B.fore], [1.02, B.hand]]);
        pen.c = [0, 0, 0, 0]; pen.e = [1, 0, 0, 0];
        o.paint?.(pen, 'arm', p, n, { t, th });
      } });
    // hand: palm faces the body
    const fd = H.foreDir, inward = norm(cross([0, 0, 1], fd)), palmN = inward[0] < 0 ? inward : mul(inward, -1);
    const across = [0, 0, 1], hl = (o.handLen || 1) * s;
    g.kind(o.kind ?? K.SKIN, o.sub || 0); g.bone(B.hand);
    o.paint?.(g.pen, 'hand', w, palmN, {});
    const pc = mad(w, fd, 0.05 * hl);
    g.blob(pc, [0.04 * s, 0.055 * hl, 0.016 * s], { axes: [across, fd, palmN], seg: lod ? 6 : 10, rings: lod ? 4 : 8 });
    if (!lod) {
      const fl = [0.07, 0.082, 0.078, 0.062];
      for (let i = 0; i < 4; i++) {
        const b0 = mad(mad(w, fd, 0.09 * hl), across, (1.5 - i) * 0.019 * s), L = fl[i] * hl * (o.fingers || 1);
        const dir = norm(mad(fd, across, (1.5 - i) * (o.splay ?? 0.08)));
        const cu = o.curl ?? 0.35;
        const p1 = mad(mad(b0, dir, L * 0.45), palmN, L * cu * 0.2), p2 = mad(mad(p1, dir, L * 0.3), palmN, L * cu * 0.35), p3 = mad(mad(p2, dir, L * 0.2), palmN, L * cu * 0.4);
        g.tube([mad(b0, dir, -0.01 * s), p1, p2, p3], 0.0095 * s * (o.fingerR || 1), 0.006 * s * (o.fingerR || 1), { seg: 5, rings: 6 });
      }
      const t0 = mad(mad(w, fd, 0.03 * hl), across, 0.03 * s);
      g.tube([t0, mad(mad(mad(t0, fd, 0.03 * hl), across, 0.02 * s), palmN, 0.012 * s), mad(mad(mad(t0, fd, 0.06 * hl), across, 0.022 * s), palmN, 0.03 * s)], 0.012 * s, 0.007 * s, { seg: 5, rings: 5 });
    } else g.tube([pc, mad(w, fd, 0.17 * hl)], 0.03 * s, 0.015 * s, { seg: 5, rings: 3 });
  }, H.skel.map);
}
