// Shared feathered-wing, tail and foot builders for birds (and the hippogriff).
// Left wing (+X) in the spread bind pose; every vertex carries a folded target on a shell around the flank.
import { K, chainSkin, featherShape, roundShape, cardShape } from '../core/geo.js';
import { qAlign } from '../core/rig.js';
import { add, sub, mul, mad, len, norm, mix3, clamp, sat, lerp, smooth, curve, PI } from '../core/util.js';

const UP = [0, 1, 0];

export function layoutWing(R, S, sk, o = {}) {
  const w = S.wing, ch = S.chord, bw = S.body, bl = S.bodyL;
  const span = (o.span || 0.56) * w, C = (o.chord || 0.25) * w * ch;
  const x0 = o.x0 ?? 0.055 * bw, y0 = o.y0 ?? 0.04 * bw, z0 = o.z0 ?? 0.085 * bl;
  const parent = o.parent || 'chest';
  R.chestW = typeof parent === 'string' ? sk.i(parent) : parent;
  R.wS = [x0, y0, z0 - 0.03 * w];
  R.wE = [x0 + span * 0.2, y0 + 0.01 * w, z0 - 0.085 * w];
  R.wW = [x0 + span * 0.47, y0 + 0.014 * w, z0 - 0.012 * w];
  R.wH = [x0 + span * 0.66, y0 + 0.008 * w, z0 - 0.04 * w];
  const pt = S.point || 0;
  const leadZ = o.lead || curve([[0, -0.015], [0.25, -0.004], [0.47, 0.01], [0.65, 0.004], [0.82, -0.02 - pt * 0.02], [0.94, -0.05 - pt * 0.03], [1, -0.085 - pt * 0.03]]);
  const chordC = o.chordC || curve([[0, 0.9], [0.2, 1.0], [0.5, 1.02], [0.7, 0.98 - pt * 0.08], [0.85, 0.86 - pt * 0.2], [0.95, 0.62 - pt * 0.25], [1, 0.36 - pt * 0.2]]);
  R.plan = (u) => { const x = x0 + u * span, zl = z0 + leadZ(u) * w; return { x, zl, zt: zl - chordC(u) * C, y: y0 + (0.012 * Math.sin(u * PI) - 0.01 * u * u) * w }; };
  R.span = span; R.C = C; R.wscale = w;
  const pre = o.prefix || '';
  R.arm0 = sk.pair(pre + 'arm0', parent, R.wS);
  R.arm1 = sk.pair(pre + 'arm1', pre + 'arm0', R.wE);
  R.arm2 = sk.pair(pre + 'arm2', pre + 'arm1', R.wW);

  const nP = o.nP || 10, nS = o.nS || 13, gP = o.gP || 5, gS = o.gS || 4;
  R.prim = []; R.sec = [];
  const armAt = (u) => {
    const x = x0 + u * span, seg = (a, b) => mix3(a, b, sat((x - a[0]) / (b[0] - a[0])));
    return x < R.wE[0] ? seg(R.wS, R.wE) : x < R.wW[0] ? seg(R.wE, R.wW) : seg(R.wW, R.wH);
  };
  for (let i = 0; i < nS; i++) {
    const t = i / (nS - 1), u = lerp(0.06, 0.47, t);
    const pl = R.plan(u + 0.01 + (t - 0.3) * 0.03), p0 = R.plan(u);
    const root = armAt(u);
    root[2] = Math.min(root[2], p0.zl - C * 0.28) + 0.01 * w; root[1] = p0.y - (0.002 + i * 0.0007) * w;
    const d = sub([pl.x + (t - 0.4) * 0.02 * w, pl.y - 0.012 * w, pl.zt], root);
    R.sec.push({ root, dir: norm(d), len: len(d), wid: ((span * 0.42) / nS) * 1.05 + 0.008 * w, t, u, g: Math.min(gS - 1, Math.floor((i * gS) / nS)) });
  }
  const slot = o.slot || 0;
  for (let i = 0; i < nP; i++) {
    const t = i / (nP - 1), u = lerp(0.49, 0.66, t);
    const root = armAt(u), p0 = R.plan(u);
    root[1] = p0.y - (0.012 + i * 0.0008) * w; root[2] = Math.min(root[2], p0.zl - 0.03 * w);
    // tips travel along the trailing edge, then around the rounded hand
    const k = smooth(0.45, 1.0, t);
    let tx, tz;
    if (t < 0.6) { const pl = R.plan(lerp(0.54, 0.93, t / 0.6)); tx = pl.x; tz = pl.zt; }
    else {
      const e = (t - 0.6) / 0.4, a = R.plan(0.93), b = R.plan(1.0), c = R.plan(lerp(0.96, 0.98, pt));
      const ang = e * PI * 0.72;
      const cz = lerp(a.zt, b.zl, 0.5), rz = (b.zl - a.zt) * 0.5;
      tx = lerp(a.x, b.x, Math.sin(ang)) ; tz = cz - Math.cos(ang) * rz * lerp(1, 0.8, e);
      if (e > 0.6) tx = lerp(tx, c.x, (e - 0.6) * 1.5);
    }
    const d = sub([tx, p0.y + (-0.012 + k * (0.012 + slot * 0.02)) * w, tz], root);
    R.prim.push({ root, dir: norm(d), len: len(d), wid: lerp(0.034, 0.026 - slot * 0.008, t) * w * ch * (10 / nP) ** 0.5, t, u, g: Math.min(gP - 1, Math.floor((i * gP) / nP)), prim: true });
  }
  R.groups = [];
  const mk = (list, n, par, name) => {
    for (let g = 0; g < n; g++) {
      const fs = list.filter((f) => f.g === g);
      let c = [0, 0, 0], d = [0, 0, 0], L = 0;
      for (const f of fs) { c = add(c, f.root); d = add(d, f.dir); L += f.len; }
      c = mul(c, 1 / fs.length); d = norm(d); L /= fs.length;
      const b = sk.pair(pre + name + g, par, c);
      for (const f of fs) f.bone = b;
      R.groups.push({ b, c, d, L, parent: par, prim: name === 'pri', g, n, fs });
    }
  };
  mk(R.sec, gS, R.arm1, 'sec');
  mk(R.prim, gP, R.arm2, 'pri');
  R.fold = new Map();
}

/** Folded-wing shell following a body loft whose t runs tail(0) -> head(1). */
export function loftShell(B, o = {}) {
  const t0 = o.t0 ?? 0.66, tEnd = o.tEnd ?? 0.1, ext = o.ext ?? 0.1, split = o.split ?? 0.72;
  const thTop = o.top ?? 1.05, thBot = o.bot ?? -0.5, thick = o.thick ?? 0.012, k = o.k ?? 1, ls = o.liftScale ?? 1;
  const fEnd = B.frame(tEnd);
  return (a, b, lift = 0) => {
    const open = Math.sqrt(sat(a / 0.14));
    const taper = (1 - 0.7 * smooth(0.45, 1.05, a)) * lerp(0.4, 1, open);
    const mid = lerp(0.45, 0.32, smooth(0.3, 1, a));
    const th = lerp(thTop, thBot, mid + (b - mid) * taper);
    let p, c;
    if (a <= split) { const t = lerp(t0, tEnd, Math.max(-0.1, a) / split); p = B.point(t, th); c = B.frame(t).c; }
    else {
      const e = (a - split) / (1 - split), q = B.point(tEnd, th), conv = 1 - 0.5 * sat(e);
      c = [0, fEnd.c[1], fEnd.c[2] - e * ext];
      p = [q[0] * conv + 0.006 * k * sat(e), c[1] + (q[1] - fEnd.c[1]) * conv, c[2]];
    }
    const n = norm([p[0] - c[0], p[1] - c[1], 0]);
    const body = thick * (0.3 + 0.7 * Math.sin(sat(b) * PI)) * smooth(0, 0.15, a) * (1 - 0.6 * smooth(0.5, 1, a));
    const sink = (lerp(-0.02, 0.002, smooth(0.02, 0.2, a)) - 0.014 * smooth(0.2, -0.05, b) - 0.006 * smooth(0.85, 1.1, b)) * k;
    return { p: mad(p, n, body + sink + lift * k * ls * lerp(0.3, 1, smooth(0.0, 0.25, a))), n };
  };
}

export function buildWing(g, R, lod, rnd, sg, o = {}) {
  const { wS, wE, wW, wH, C, span } = R, w = R.wscale;
  const shell = o.shell, fb = o.foldBone ?? R.root, lk0 = o.liftK ?? 1;

  const armBone = (u, pen) => {
    const sE = (wE[0] - wS[0]) / span, sW = (wW[0] - wS[0]) / span;
    chainSkin(pen, u, [[-0.06, R.chestW], [0.04, R.arm0], [sE - 0.07, R.arm0], [sE + 0.07, R.arm1], [sW - 0.05, R.arm1], [sW + 0.04, R.arm2]]);
  };
  // ---- covert mass
  const uMax = 0.72;
  const cover = (u) => lerp(0.5, 0.38, smooth(0.3, 0.7, u)) * (1 - smooth(0.58, uMax, u) * 0.75);
  const sec = (u, v) => {
    const uu = lerp(-0.07, uMax, u), pl = R.plan(Math.max(0, uu));
    const top = v < 0.5, k = top ? 1 - v * 2 : v * 2 - 1;
    const chord = (pl.zl - pl.zt) * cover(Math.max(0, uu));
    const th = (0.02 * (1 - 0.65 * sat(uu / uMax)) + 0.003) * w * (o.thickK || 1);
    const hgt = th * Math.sqrt(sat(k * 3.5)) * (1 - k * k * 0.9);
    const camber = 0.008 * w * Math.sin(k * PI * 0.8);
    const x = uu < 0 ? wS[0] + uu * span : pl.x;
    return { p: [x, pl.y + camber + (top ? hgt : -hgt * 0.6) - 0.004 * w, pl.zl - k * chord], uu, k, top };
  };
  g.kind(K.PLUMAGE);
  const v0 = g.n, nu = sg(18, 6), nv = sg(10, 4), tpm = (o.tpm || 11) / w;
  g.patch(nu, nv, (u, v) => sec(u, v).p, {
    inside: (u) => mix3(sec(u, 0.3).p, sec(u, 0.7).p, 0.5),
    uv: (u, v) => { const s = sec(u, v); return [s.uu * span * tpm, s.k * 1.4]; },
    attr: (pen, u, v) => {
      const s = sec(u, v); armBone(s.uu, pen);
      pen.c = [s.top ? 0 : 1, s.top ? 0.35 * smooth(0.1, 0.6, s.uu) : 0, 0, s.top ? 0.9 : 0.5]; pen.e = [1, s.top ? 0.4 : 0, 0, 0]; pen.param = tpm;
    },
  });
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const s = sec(i / nu, j / nv), un = sat(s.uu / uMax);
    // folded: the leading edge runs from the shoulder down around the wrist and back along the lower edge
    const a = lerp(0.0, 0.1, smooth(0, 0.3, un)) + un * 0.4 * smooth(0.2, 1, un) + s.k * lerp(0.32, 0.14, un);
    const b = lerp(lerp(0.75, 0.98, un), lerp(0.08, 0.6, un), Math.pow(s.k, 0.8));
    const sh = shell(a, b, (s.top ? 0.006 + 0.006 * (1 - s.k) : -0.006) * lk0);
    g.setMorph(v0 + j * (nu + 1) + i, sh.p, sh.n, fb, 0);
  }
  if (!R.fold.has(R.arm0)) {
    const f = (b, d, a0, b0, a1, b1) => { const A = shell(a0, b0), B = shell(a1, b1); R.fold.set(b, { p: A.p, q: qAlign(norm(d), UP, norm(sub(B.p, A.p)), A.n) }); };
    f(R.arm0, sub(wE, wS), 0.1, 0.4, 0.3, 0.3);
    f(R.arm1, sub(wW, wE), 0.3, 0.35, 0.1, 0.7);
    f(R.arm2, sub(wH, wW), 0.1, 0.75, 0.4, 0.85);
  }
  const fl = o.foldLen || 1;
  const foldOf = (f) => f.prim
    ? { a: lerp(0.28, 0.34, f.t), b: lerp(0.5, 0.88, f.t), len: lerp(0.52, 0.68, Math.sin(Math.min(1, f.t * 1.1) * 1.9)) * fl, db: lerp(0.05, -0.3, f.t), lift: 0.007 - f.t * 0.005, wid: 0.22 }
    : { a: lerp(0.2, 0.15, f.t), b: lerp(0.14, 0.62, f.t), len: lerp(0.42, 0.5, f.t), db: lerp(0.0, 0.08, f.t), lift: 0.015 - f.t * 0.007, wid: 0.26 };
  for (const G of R.groups) if (!R.fold.has(G.b)) {
    const F = foldOf(G.fs[G.fs.length >> 1]), A = shell(F.a, F.b, 0.005), B = shell(F.a + 0.3, F.b, 0.005);
    R.fold.set(G.b, { p: A.p, q: qAlign(G.d, UP, norm(sub(B.p, A.p)), A.n) });
  }

  const card = (c) => {
    g.kind(K.FEATHER, c.sub);
    if (c.b2 !== undefined) g.bone(c.b, c.b2, c.w2); else g.bone(c.b);
    g.pen.c = c.c; g.pen.e = [c.ao ?? 1, rnd(), 0, c.pale ?? 0.4]; g.pen.param = c.span ?? 0;
    const s0 = g.n, under = !!c.under, shape = c.shape || featherShape;
    g.feather(c.root, c.dir, c.n || (under ? [0, -1, 0] : UP), { len: c.len, wid: c.wid, segs: c.segs ?? 5, cols: c.cols ?? 2, asym: c.asym ?? 0.5, bend: c.bend ?? 0.05, sweep: c.sweep ?? 0, cup: c.cup ?? 0.1, side: under ? -1 : 1, shape });
    const F = c.F, lk = c.lk ?? 1, st = c.st ?? 0;
    for (let i = s0; i < g.n; i++) {
      const x = g.UV[i * 2], y = g.UV[i * 2 + 1], yy = st + y * lk;
      if (c.flex !== undefined) {
        // roots stay with the arm so the vane curves when the group flexes
        const wr = c.flexK * (1 - smooth(0.0, 0.85, y)), wn = c.nb !== undefined ? c.nw : 0;
        g.B[i * 4] = c.b; g.B[i * 4 + 1] = c.flex; g.B[i * 4 + 2] = c.nb ?? 0; g.B[i * 4 + 3] = 0;
        g.W[i * 4] = (1 - wr) * (1 - wn); g.W[i * 4 + 1] = wr; g.W[i * 4 + 2] = (1 - wr) * wn; g.W[i * 4 + 3] = 0;
      }
      const wd = F.wid * (c.fw ?? 1) * shape(y);
      const s = shell(F.a + yy * F.len, F.b + F.db * yy + x * wd * 0.5, (F.lift + (c.fl ?? 0) + (under ? -0.014 : 0) + 0.002 * (1 - Math.abs(x)) - y * 0.003) * lk0);
      g.setMorph(i, s.p, under ? mul(s.n, -1) : s.n, fb, 0);
    }
  };

  if (lod === 2) {
    for (const G of R.groups) {
      const f = G.fs[G.fs.length >> 1], F = { ...foldOf(f), wid: 0.55 };
      const L = G.L;
      const spread = G.prim ? 0.07 : (span * 0.42) / R.groups.filter((q) => !q.prim).length * 0.75 / w;
      card({ sub: 1, b: G.b, root: mad(G.c, G.d, -0.02 * w), dir: G.d, len: L + 0.02 * w, wid: spread * w, segs: 2, cols: 1, c: [0, 0.25, 0, 1], span: f.u, shape: cardShape, F });
    }
    return;
  }
  const hi = lod === 0, step = hi ? 1 : 2, wk = hi ? 1 : 1.6;
  const all = [...R.sec, ...R.prim];
  all.forEach((f, i) => {
    if (i % step && i !== all.length - 1) return;
    const F = foldOf(f); if (!hi) F.wid *= 1.5;
    let fx = {};
    if (o.soft) {
      const G = R.groups.find((q) => q.b === f.bone), j = G.fs.indexOf(f), m = (G.fs.length - 1) / 2;
      const off = m > 0 ? (j - m) / (G.fs.length) : 0, gi = R.groups.indexOf(G) + (off > 0 ? 1 : -1), N = R.groups[gi];
      fx = { flex: f.prim ? R.arm2 : f.u < 0.18 ? R.arm0 : R.arm1, flexK: f.prim ? 0.6 : 0.35 };
      if (N && N.prim === G.prim && off) { fx.nb = N.b; fx.nw = Math.abs(off) * 0.8; }
    }
    card({ ...fx, sub: 0, b: f.bone, root: f.root, dir: f.dir, len: f.len, wid: f.wid * wk, segs: hi ? (o.soft ? 7 : 6) : 3,
      asym: f.prim ? lerp(0.42, 0.3, f.t) : 0.45, c: [0, f.prim ? 0.35 : 0.2, 0, 1], span: f.prim ? 0.5 + f.t * 0.5 : f.t * 0.5, F,
      shape: f.prim ? o.pshape || featherShape : roundShape, bend: o.soft ? 0.08 : 0.05, cup: o.soft ? 0.16 : 0.1 });
  });
  const layer = (lk, wkk, lift, back, every, variant, pale, under, segs, flo, maxT = 2) => {
    all.forEach((f, i) => {
      if (i % every) return;
      if (f.prim && f.t > maxT) return;
      const L = Math.min(f.len, C * 1.05) * lk * rnd.range(0.93, 1.07) * (f.prim ? 0.9 : 1);
      const off = (lift + (f.prim ? 0.01 : f.t * 0.008)) * w;
      const root = add(mad(f.root, f.dir, -back * w), [0, under ? -lift * w - 0.004 * w : off, 0]);
      const dir = norm(add(f.dir, [rnd.sym(0.05), under ? 0.02 : -0.05 - lift * 2.5, 0]));
      card({ sub: variant + 4, b: f.bone, b2: f.prim ? R.arm2 : f.u < 0.18 ? R.arm0 : R.arm1, w2: 0.4, root, dir, len: L, wid: f.wid * wkk * (every > 1 ? 1.45 : 1), segs, under,
        c: [under ? 1 : 0, under ? 0 : 0.3, 0, under ? 0.5 : 1], pale: under ? 0 : pale, span: f.u, shape: roundShape, bend: 0.08, F: foldOf(f), lk: lk * 0.95, st: -back * 2.2, fl: flo, fw: every > 1 ? 1.5 : 1.15 });
    });
  };
  if (hi) {
    layer(0.55, 1.0, 0.006, 0.01, 1, 1, 1.0, false, 4, 0.004);
    layer(0.37, 0.95, 0.012, 0.028, 1, 1, 0.6, false, 3, 0.007, 0.8);
    layer(0.25, 0.9, 0.017, 0.045, 1, 1, 0.3, false, 2, 0.009, 0.5);
    layer(0.52, 1.05, 0.006, 0.012, 1, 1, 0, true, 3, 0);
    layer(0.32, 1.0, 0.011, 0.03, o.soft ? 1 : 2, 1, 0, true, 2, -0.002, 0.7);
    if (o.soft) {
      // marginal coverts soften the leading edge on both faces
      layer(0.16, 1.1, 0.021, 0.06, 1, 2, 0.2, false, 2, 0.01, 0.4);
      layer(0.2, 1.15, 0.014, 0.05, 1, 2, 0, true, 2, -0.003, 0.5);
    }
    for (let i = 0; i < 3; i++) {
      const pl = R.plan(0.47);
      card({ sub: 4, b: R.arm2, root: [pl.x + i * 0.006 * w, pl.y + 0.01 * w, pl.zl - 0.008 * w], dir: norm([1, 0, -0.25 - i * 0.18]), len: (0.075 - i * 0.012) * w, wid: 0.012 * w, segs: 3, c: [0, 0.3, 0.15, 1], asym: 0.35,
        F: { a: 0.1, b: 0.85, len: 0.16, db: 0, lift: 0.014, wid: 0.12 } });
    }
  } else {
    layer(0.55, 1.05, 0.007, 0.01, 2, 1, 0.9, false, 2, 0.004);
    layer(0.5, 1.1, 0.007, 0.012, 3, 1, 0, true, 2, 0);
  }
  const nT = hi ? 7 : 3;
  for (let i = 0; i < nT; i++) {
    const t = i / (nT - 1), pl = R.plan(0.0 + t * 0.14);
    card({ sub: 9, b: R.chestW, b2: R.arm0, w2: 0.25 + 0.5 * t, root: [pl.x - 0.02 * w, pl.y + ((o.scapY ?? 0.028) - t * 0.012) * w, pl.zl - (0.03 + (i % 2) * 0.02) * w], dir: norm([0.12 + t * 0.25, -0.1, -1]),
      len: C * (0.55 + 0.2 * t) * rnd.range(0.9, 1.1), wid: 0.027 * w * (hi ? 1 : 1.5), segs: hi ? 4 : 2, n: norm([0.5 - t * 0.3, 1, 0]), c: [0, 0.1, 0, 1], pale: 1, shape: roundShape, bend: 0.1,
      F: { a: 0.1 + t * 0.08, b: 0.12 + t * 0.2, len: 0.34, db: 0.05, lift: 0.02 - t * 0.003, wid: 0.24 } });
  }
}

export function buildTail(g, R, lod, rnd, o) {
  const tb = R.skel.bind[R.tail], nT = lod === 0 ? o.n : lod === 1 ? 6 : 4, k = o.k || 1;
  for (let i = 0; i < nT; i++) {
    const t = (i / (nT - 1)) * 2 - 1, a = t * o.spread;
    g.kind(K.FEATHER, (o.v ?? 1) + 12);
    g.bone(R.tail, t >= 0 ? R.tailS : R.tailS + 1, Math.abs(t));
    g.pen.c = [0, 0.2, 0, 1]; g.pen.e = [1, rnd(), 0, 0.5]; g.pen.param = Math.abs(t) * 0.4;
    g.feather(add(tb, [t * 0.02 * k, -Math.abs(t) * 0.008 * k, 0.015 * k]), [Math.sin(a), -0.02, -Math.cos(a)], [t * 0.2, 1, 0],
      { len: o.len * (1 - (o.wedge ?? 0.1) * t * t), wid: o.wid * (o.n / nT) ** 0.8, segs: lod ? 2 : 5, cols: 2, bend: 0.05, side: t >= 0 ? 1 : -1, shape: roundShape });
  }
}

export function buildToes(g, R, lod, o) {
  const fc = R.skel.bind[R.toes], L0 = o.len, s = o.s || L0 / 0.03;
  const toes = lod === 0 ? [[-0.5, 1], [0.05, 1.12], [0.62, 1], [PI - 0.25, 0.8]] : [[-0.35, 1], [0.4, 1], [PI, 0.8]];
  for (const [a, k] of toes) {
    const d = [Math.sin(a), 0, Math.cos(a)], L = L0 * k;
    const p1 = add(mad(fc, d, L * 0.5), [0, 0.001 * s, 0]), p2 = add(mad(fc, d, L), [0, -0.006 * s, 0]);
    if (o.bare) { g.kind(K.KERATIN); g.pen.c = [o.alt ?? 0, o.dark ?? 0.3, 0, 0.5]; g.pen.e = [0.9, 0, 0, 0]; }
    else { g.kind(K.PLAIN); g.pen.c = [1, 0.35, o.feathered ? 0.1 : 0.45, 0]; g.pen.e = [0.9, 0, 0, 0]; }
    g.bone(R.toes);
    g.tube([mad(fc, d, -0.004 * s), p1, p2], (t) => o.r * (1 - 0.3 * t) * (1 + 0.1 * Math.sin(t * 16)), 0, { seg: lod ? 4 : o.seg || 6, rings: lod ? 3 : o.rings || 6, capStart: 0.05, capEnd: 0.15, uv: (u, v) => [u, v * 0.3] });
    g.kind(K.KERATIN); g.bone(R.toes);
    const ck = (o.claw || 1) * k * s, cr = s * (o.clawR || 1);
    const c1 = mad(p2, d, 0.008 * ck), c2 = add(mad(p2, d, 0.0135 * ck), [0, -0.008 * ck, 0]), c3 = add(mad(p2, d, 0.0125 * ck), [0, -0.017 * ck, 0]);
    g.loft([[...mad(p2, d, -0.003 * s), 0.0034 * cr, 0.004 * cr], [...c1, 0.0029 * cr, 0.0035 * cr], [...c2, 0.0017 * cr, 0.0021 * cr], [...c3, 0.0003 * cr, 0.0003 * cr]],
      { seg: lod ? 4 : o.seg || 5, rings: lod ? 3 : o.rings || 6, uv: (u, v) => [u, v], attr: (pen) => { pen.c = [0, o.clawDark ?? 0.75, 0, 0]; pen.e = [1, 0, 0, 0.6]; } });
  }
}
