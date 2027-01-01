// Procedural owl. Torso, neck and head are one seamless surface wrapped over an SDF sculpt.
// Bind pose: torso along +Z (back = +Y), head carried halfway between flight and perch. +X = bird's left.
import { Geo, K, chainSkin, pointShape, cardShape, roundShape } from '../core/geo.js';
import { Skeleton } from '../core/rig.js';
import { Sculpt, fieldOf, wrapField, exitOut } from '../core/sdf.js';
import { add, sub, mul, mad, dot, norm, mix3, clamp, sat, lerp, smooth, gauss, rng, TAU, PI } from '../core/util.js';
import { layoutWing, loftShell, buildWing, buildTail, buildToes } from './wing.js';

const base = { hr: [0.084, 0.076, 0.074], eyeX: 0.37, eyeY: 0.04, eyeR: 0.2, heart: 0.25, discW: 0.97, discH: 0.93, dish: 1.0, rim: 1.0, tuft: 0, brow: 0.5, body: 1.0, bodyL: 1.0, wing: 1.0, chord: 1.0, tail: 1.0, beak: 1.0, leg: 1.0, fluff: 1.0, point: 0 };
export const OWL_SHAPES = {
  tawny:   { ...base, hr: [0.088, 0.08, 0.076], eyeR: 0.2, body: 1.06, chord: 1.06, tail: 0.95 },
  barn:    { ...base, hr: [0.076, 0.082, 0.078], eyeX: 0.35, eyeY: 0.1, eyeR: 0.165, heart: 1.0, discW: 1.0, discH: 1.04, dish: 1.3, rim: 1.25, brow: 0.15, body: 0.9, bodyL: 1.04, wing: 1.1, chord: 0.98, tail: 0.8, beak: 1.05, leg: 1.1, fluff: 0.75, point: 0.5 },
  snowy:   { ...base, hr: [0.084, 0.075, 0.076], eyeX: 0.37, eyeY: 0.07, eyeR: 0.19, heart: 0.1, discW: 0.92, discH: 0.86, dish: 0.8, rim: 0.4, brow: 1.0, body: 1.14, bodyL: 1.05, wing: 1.08, chord: 1.02, beak: 0.95, fluff: 1.4, point: 0.3 },
  eagle:   { ...base, hr: [0.09, 0.079, 0.078], eyeX: 0.38, eyeY: 0.06, eyeR: 0.215, heart: 0.2, tuft: 1.0, brow: 1.3, rim: 0.9, body: 1.1, bodyL: 1.08, wing: 1.1, chord: 1.08, beak: 1.2, leg: 1.05, fluff: 1.1 },
  screech: { ...base, hr: [0.09, 0.079, 0.074], eyeX: 0.38, eyeR: 0.225, heart: 0.2, tuft: 0.7, brow: 1.0, rim: 1.1, body: 1.02, bodyL: 0.95, wing: 0.98, chord: 1.05, tail: 0.85, beak: 0.9, leg: 0.95 },
  brown:   { ...base, eyeR: 0.205, heart: 0.3, brow: 0.6, body: 1.03, bodyL: 1.03, wing: 1.03, tail: 1.05 },
};

const HB = 0.72; // bind head pitch (rad) relative to the torso axis

export function buildOwl(shapeName, lods = [0, 1, 2]) {
  const S = OWL_SHAPES[shapeName] || OWL_SHAPES.tawny;
  const rig = makeRig(S);
  const geos = lods.map((l) => buildGeo(S, rig, l, shapeName));
  return { rig, skel: rig.skel, geos, shape: S };
}

export function discOutline(c, s, a, b, heart) {
  const ac = Math.abs(c), top = Math.max(s, 0), bot = Math.max(-s, 0);
  let r = 1 / Math.hypot(c / a, s / b);
  r *= 1 - Math.exp(-((c / 0.3) ** 2)) * top * (0.07 + 0.2 * heart);
  r *= 1 + (0.03 + 0.07 * heart) * gauss(ac, 0.6, 0.3) * top;
  r *= 1 - heart * 0.3 * bot * ac;
  r *= 1 + heart * 0.16 * bot ** 3;
  return r;
}

function makeRig(S) {
  const sk = new Skeleton(), bl = S.bodyL, bw = S.body;
  const R = { S, bird: 'owl', skel: sk, headBind: HB };
  const [rx, ry, rz] = S.hr.map((v) => v * 1.08), fu = (R.fu = rx);
  const cb = Math.cos(HB), sb = Math.sin(HB);
  // head frame: Y up the head, Z out of the face
  const HY = [0, cb, sb], HZ = [0, -sb, cb];
  const hc = (R.hc = [0, 0.014, 0.142 * bl]);
  R.hr = [rx, ry, rz];
  const H = (R.H = (x, y, z) => [hc[0] + x, hc[1] + HY[1] * y + HZ[1] * z, hc[2] + HY[2] * y + HZ[2] * z]);
  const HD = (R.HD = (x, y, z) => [x, HY[1] * y + HZ[1] * z, HY[2] * y + HZ[2] * z]);
  const toH = (R.toH = (p) => { const y = p[1] - hc[1], z = p[2] - hc[2]; return [p[0], y * cb + z * sb, -y * sb + z * cb]; });
  const axes = [[1, 0, 0], HY, HZ];

  // ---- sculpt
  const sc = new Sculpt(); sc.k = 0.04;
  const hk = rx / 0.092;
  sc.chain([[0, 0.012, -0.165 * bl, 0.022, 1.3, 0.8], [0, 0.004, -0.12 * bl, 0.05 * bw, 1.08, 0.95], [0, -0.008, -0.06 * bl, 0.07 * bw, 1.06, 1.0], [0, -0.01, 0.0, 0.079 * bw, 1.06, 1.0], [0, -0.004, 0.05 * bl, 0.077 * bw, 1.06, 0.98]], { n: 10 });
  sc.ell([0, -0.028 * bw, 0.01], [0.066 * bw, 0.064 * bw, 0.095 * bl]);                       // breast & belly
  sc.ell(H(0, -0.062, -0.008), [0.068 * lerp(bw, hk, 0.5), 0.055, 0.06 * lerp(bw, hk, 0.5)], { axes, k: 0.04 }); // throat / ruff
  sc.ell([0, 0.02, 0.07 * bl], [0.066 * lerp(bw, hk, 0.5), 0.056, 0.07], { k: 0.045 });  // nape & mantle
  sc.ell(hc, [rx, ry, rz], { axes, k: 0.03 });
  sc.ell2(H(rx * 0.42, -ry * 0.3, rz * 0.12), [rx * 0.6, ry * 0.62, rz * 0.72], { axes, k: 0.03 }); // cheeks
  if (S.heart > 0.5) sc.ell(H(0, -ry * 0.55, rz * 0.35), [rx * 0.5, ry * 0.6, rz * 0.55], { axes, k: 0.03 });
  const f = fieldOf(sc);
  R.field = f;

  // ---- face relief (in head units)
  const A_ = S.discW * 0.86, B_ = (ry / rx) * S.discH * 0.9;
  R.g0 = [hc[0], hc[1], hc[2], 1 / fu]; R.g1 = [cb, sb, A_, B_];
  const discR = (x, y) => { const qy = y + 0.08, l = Math.hypot(x, qy) || 1e-5; return l / discOutline(x / l, qy / l, A_, B_, S.heart); };
  R.discR = discR;
  const ex = S.eyeX, ey = S.eyeY, er = S.eyeR;
  // displacement along the face normal, in head units
  const relief = (x, y, noSocket) => {
    const ax = Math.abs(x), d = Math.hypot(ax - ex, y - ey), rr = discR(x, y);
    const inside = smooth(1.12, 0.8, rr);
    let h = -0.2 * inside;                                                   // flatten the face
    h -= 0.17 * S.dish * Math.exp(-((d / 0.34) ** 2)) * inside;               // dishes
    h += 0.09 * S.rim * gauss(rr, 1.03, 0.08);                                // ruff
    const bwid = 0.09 + 0.1 * smooth(0.1, -0.5, y);
    h += (0.2 + 0.08 * S.heart) * Math.exp(-((x / bwid) ** 2)) * smooth(0.75, 0.25, y) * smooth(-1.0, -0.5, y);
    const browY = ey + er * 1.3 + (ax - ex) * 0.5;
    h += 0.08 * S.brow * gauss(y, browY, er * 0.55) * gauss(ax, ex, er * 1.6);
    if (!noSocket) h -= er * 1.0 * smooth(er * 1.2, er * 0.85, Math.hypot(ax - ex, (y - ey) * 1.08));
    return h;
  };
  const faceW = (q) => smooth(0.0, 0.45, q[2] / fu);
  const shapeP = (p, noSocket) => {
    const q = toH(p), w = faceW(q) * smooth(1.5, 1.15, discR(q[0] / fu, q[1] / fu));
    if (w <= 0) return p;
    return mad(p, HZ, relief(q[0] / fu, q[1] / fu, noSocket) * fu * w);
  };
  R.shapeP = shapeP;
  const faceZ = (x, y) => { // head-space z (metres) of the undisplaced-socket surface
    const o = H(x, y, -0.02), t = exitOut(f, o, HZ, 0.2);
    return toH(shapeP(mad(o, HZ, t), true))[2];
  };
  R.faceZ = faceZ;

  // ---- wrap
  const spine = [[0, 0.01, -0.15 * bl], [0, 0.0, -0.08 * bl], [0, -0.005, 0.0], [0, 0.0, 0.06 * bl], H(0, -0.035, -0.005), H(0, 0.0, -0.005), H(0, 0.02, -0.005)];
  R.torsoWrap = wrapField(f, spine, { nt: 48, na: 40, maxR: 0.25, capA: 0.06, capB: 0.2 });
  // evenly spaced, gently curving spine so the rings never fold back over the face
  const s0 = [0, 0.01, -0.15 * bl], s1 = [0, -0.004, 0.02 * bl], s3 = H(0, 0.015, -0.005), s2 = mad(s3, HY, -0.07), sm = [];
  for (let i = 0; i < 6; i++) sm.push(mix3(s0, s1, i / 6));
  for (let i = 0; i <= 8; i++) { const u = i / 8; sm.push(mix3(mix3(s1, s2, u), mix3(s2, s3, u), u)); }
  R.wrap = wrapField(f, sm, { nt: 80, na: 72, maxR: 0.25, capA: 0.06, capB: 0.2 });

  // ---- skeleton
  R.root = sk.add('root', null, [0, 0, 0]);
  R.chest = sk.add('chest', 'root', [0, 0.0, 0.04 * bl]);
  R.neck = sk.add('neck', 'chest', [0, 0.004, 0.085 * bl]);
  R.head = sk.add('head', 'neck', H(0, -0.02, -0.005));
  R.hips = sk.add('hips', 'root', [0, 0, -0.06 * bl]);
  R.tail = sk.add('tail', 'hips', [0, 0.014, -0.16 * bl]);
  R.tailS = sk.pair('tailS', 'tail', [0.012, 0.014, -0.16 * bl]);

  R.eyeRad = er * fu;
  R.eyeC = H(ex * fu, ey * fu, faceZ(ex * fu, ey * fu) - R.eyeRad * 0.55);
  R.eyeF = norm(HD(0.16, 0.0, 1)); R.eyeU = HY;

  R.hip = [0.036 * bw, -0.045 * bw, -0.06 * bl];
  R.l1 = 0.062 * S.leg; R.l2 = 0.058 * S.leg;
  R.knee = add(R.hip, [0, -R.l1, 0]);
  R.ankle = add(R.knee, [0, -R.l2, 0]);
  R.thigh = sk.pair('thigh', 'hips', R.hip);
  R.shin = sk.pair('shin', 'thigh', R.knee);
  R.foot = sk.pair('foot', 'shin', R.ankle);
  R.toes = sk.pair('toes', 'foot', add(R.ankle, [0, -0.008, 0.004]));
  R.stand = (R.l1 + R.l2) * 0.6 + 0.09 + (S.leg - 1) * 0.06;
  R.perchPitch = 1.2; R.footZ = 0.0; R.headOff = [0, -0.004, 0.0];

  layoutWing(R, S, sk, { z0: 0.07 * bl, x0: 0.058 * bw });
  // torso-only view of the wrap for the folded wing shell
  R.shell = loftShell(R.torsoWrap, { t0: 0.56, tEnd: 0.1, ext: 0.1 * S.wing * (0.8 + 0.3 * S.tail), top: 1.1, bot: -0.4, thick: 0.006, liftScale: 0.6 });
  return R;
}

function buildGeo(S, R, lod, name) {
  const g = new Geo(lod === 0 ? 16000 : 4000);
  g.mirrorCh = true;
  const rnd = rng('owl' + name);
  const Q = [1, 0.5, 0.26][lod];
  const sg = (n, m = 4) => Math.max(m, Math.round(n * Q));
  const W = R.wrap, fu = R.fu, H = R.H, [rx, ry, rz] = S.hr;

  // skin weights from position
  const skinAt = (p) => {
    const q = R.toH(p);
    const hw = smooth(-ry * 1.35, -ry * 0.6, q[1]) * smooth(0.02, 0.08, p[2]);
    const nw = smooth(0.02, 0.09, p[2]);
    const z = p[2] / S.bodyL;
    const hipW = smooth(-0.02, -0.1, z), chW = smooth(-0.03, 0.04, z);
    const rest = 1 - hw, n = rest * nw * 0.85, r2 = rest - n;
    const arr = [[R.head, hw], [R.neck, n], [R.chest, r2 * chW], [R.hips, r2 * hipW], [R.root, r2 * Math.max(0, 1 - chW - hipW)]].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = arr.reduce((a, b) => a + b[1], 0) || 1;
    return { b: arr.map((a) => a[0]), w: arr.map((a) => a[1] / s), hw };
  };
  const setSkin = (pen, k) => { pen.bones = k.b; pen.w = k.w; };
  const rimW = (y) => lerp(lerp(1, 0.4, smooth(0.2, 0.8, y)), 1, S.heart) * Math.min(1, S.rim * 0.9 + 0.1) * (S.rim < 0.6 ? 0.4 : 1);
  const info = (t, th) => {
    const p0 = W.point(t, th), p = R.shapeP(p0), q = R.toH(p), k = skinAt(p0);
    const s = Math.sin(th), fx = q[0] / fu, fy = q[1] / fu;
    const vent = smooth(0.1, -0.6, s) * (1 - k.hw * 0.6);
    const face = smooth(-0.1, 0.3, q[2] / fu) * smooth(1.6, 1.3, R.discR(fx, fy));
    return { p, k, vent, face, rr: R.discR(fx, fy), fy, fz: q[2] / fu,
      acc: 0.4 * gauss(s, 0.0, 0.45) * smooth(0.3, 0.6, t) * (1 - k.hw),
      pale: 0.05 + 0.9 * gauss(t, 0.45, 0.1) * gauss(s, 0.6, 0.22), pat: lerp(1, 0.85, vent) };
  };

  // ---- seamless coat. Denser rings over the head; seam on the belly/back midline handled by integer tiling.
  g.kind(K.OWLCOAT);
  const nA = sg(72, 12), nT = sg(64, 12);
  const tmap = (v) => (v < 0.3 ? (v / 0.3) * 0.6 : 0.6 + ((v - 0.3) / 0.7) * 0.4);
  // angular compression toward the face (-PI/2) for density
  const amap2 = (u) => { const a = u * 2 - 1, m = Math.abs(a); return -PI / 2 + Math.sign(a) * PI * (0.7 * m + 0.3 * m * m); };
  g.patch(nA, nT, (u, v) => R.shapeP(W.point(tmap(v), amap2(u))), {
    wrap: true, inside: (u, v) => W.frame(tmap(v)).c,
    uv: (u, v) => [(amap2(u) / TAU) * 4, (1 - tmap(v)) * 4.2],
    attr: (pen, u, v) => {
      const t = tmap(v), th = amap2(u), I = info(t, th);
      setSkin(pen, I.k);
      pen.c = [I.vent, I.acc, 0, I.pat];
      pen.e = [lerp(0.8, 1, smooth(-1, -0.2, Math.sin(th)) + I.k.hw), I.pale * (1 - I.k.hw), I.face, rimW(I.fy)];
      pen.param = 8; pen.q = [(1 - I.k.hw) * smooth(0.05, 0.3, t), 0, 0, 0];
    },
  });

  // ---- eyes & bill
  g.sym(() => { g.kind(K.EYE, 1); g.bone(R.head); g.eye(R.eyeC, R.eyeRad, R.eyeF, R.eyeU, { seg: sg(24, 8), rings: sg(8, 3), maxA: 1.75, bulge: 0.1 }); }, R.skel.map);
  {
    const by = (S.eyeY - 0.14) * fu, bz = R.faceZ(0, by) - 0.011, k = ((S.beak * fu) / 0.08) * 0.92;
    g.kind(K.KERATIN); g.bone(R.head);
    const P_ = (y, z, a, b) => [...H(0, by + y * k, bz + z * k), a * k, b * k];
    const keys = [P_(0.008, -0.006, 0.008, 0.011), P_(0.003, 0.007, 0.0068, 0.0098), P_(-0.005, 0.0145, 0.0052, 0.0078), P_(-0.015, 0.0165, 0.003, 0.005), P_(-0.024, 0.013, 0.0004, 0.0006)];
    g.loft(keys, { seg: sg(10, 5), rings: sg(10, 4), side: [1, 0, 0], fixedSide: true, uv: (u, v) => [u, v],
      shape: (th) => [Math.sin(th) > 0 ? 0.75 : 1.1, 1], attr: (pen, t) => { pen.c = [0, 0, 0, 0]; pen.e = [lerp(0.5, 1, smooth(0.15, 0.55, t)), 0, 0, 0.2]; } });
    R.beakTip = keys[3].slice(0, 3);
  }

  // ---- loose contour feathers
  if (lod === 0) {
    const card = (I, n, dir, L, Wd, o = {}) => {
      g.kind(K.FEATHER, 2 + (o.role ?? 2) * 4); setSkin(g.pen, I.k);
      g.pen.c = [I.vent, I.acc, 0, I.pat]; g.pen.e = [o.ao ?? 1, rnd(), o.tint || 0, I.pale * (1 - I.k.hw)]; g.pen.param = 0.3;
      g.pen.q = [(1 - I.k.hw) * 0.8, 0, 0, 0];
      g.feather(mad(I.p, n, -0.004), dir, n, { len: L, wid: Wd, segs: o.segs ?? 3, cols: 2, bend: o.bend ?? 0.22, cup: 0.25, lift: 0.04, shape: cardShape, normal: (pp, nn) => norm(mix3(nn, n, 0.8)) });
    };
    let placed = 0;
    for (let i = 0; i < 900 && placed < 150; i++) {
      const t = rnd.range(0.55, 0.97), th = rnd() * TAU, I = info(t, th);
      if (I.fz > -0.3 && I.rr < 1.25 && I.k.hw > 0.3) continue;
      if (I.k.hw < 0.8) continue;
      if (I.face > 0.05) continue;
      const n = W.normal(t, th);
      let flow = norm(mix3(mul(W.frame(t).T, -1), R.HD(0, -0.5, -1), I.k.hw));
      flow = mad(flow, n, -dot(flow, n));
      if (Math.hypot(...flow) < 0.2) continue;
      const L = 0.024 * rnd.range(0.8, 1.25) * (0.85 + 0.2 * S.fluff);
      const nearRim = I.fz > -0.3 && I.rr < 1.3;
      card(I, n, norm(add(mad(norm(flow), n, 0.04), [rnd.sym(0.15), rnd.sym(0.15), rnd.sym(0.15)])), nearRim ? L * 0.7 : L, L * 0.4, { segs: 2 });
      placed++;
    }
  }
  // ---- overlapping rows of contour feathers hugging the torso
  if (lod < 2) {
    const rows = lod ? 6 : 12, fl = 0.85 + 0.2 * S.fluff;
    for (let j = 0; j < rows; j++) {
      const t0 = lerp(0.6, 0.1, j / (rows - 1));
      const L0 = lerp(0.062, 0.046, smooth(0.35, 0.6, t0)) * fl * (lod ? 1.4 : 1);
      const r0 = Math.max(0.03, W.radius(t0, 0.4));
      const n = Math.max(6, Math.round((TAU * r0) / (L0 * 0.62)));
      for (let i = 0; i < n; i++) {
        const th = ((i + (j % 2) * 0.5 + rnd.sym(0.2)) / n) * TAU, t = t0 + rnd.sym(0.012);
        const I = info(t, th);
        if (I.k.hw > 0.25 || I.face > 0.02) continue;
        const s = Math.sin(th);
        // the flank under the wing root stays smooth
        if (s > -0.45 && s < 0.8 && t < 0.56) continue;
        const L = L0 * rnd.range(0.85, 1.2), dt = L / W.length, Wd = L * 0.36;
        const rise = (0.003 + 0.003 * rnd()) * S.fluff * (s < -0.3 ? 1.2 : 1);
        const shape = s < -0.2 ? cardShape : roundShape;
        g.kind(K.FEATHER, (s < -0.2 ? 2 : 1) + 24); setSkin(g.pen, I.k);
        g.pen.c = [I.vent, I.acc, 0, I.pat]; g.pen.e = [lerp(0.85, 1, smooth(-1, 0, s)), rnd(), 0, I.pale]; g.pen.param = 0.3;
        g.pen.q = [0.8, 0, 0, 0];
        const at = (x, v) => { const tt = Math.max(0.01, t - v * dt), a = th + (x * Wd * shape(v)) / Math.max(0.025, W.radius(tt, th)); return [tt, a]; };
        g.patch(lod ? 1 : 2, lod ? 2 : 3, (u, v) => {
          const x = u * 2 - 1, [tt, a] = at(x, v), nn = W.normal(tt, a);
          let p = mad(W.point(tt, a), nn, lerp(-0.003, 0.0035, smooth(0, 0.4, v)) + rise * v * v - Math.abs(x) * Wd * 0.18);
          if (t - v * dt < 0.01) p = mad(p, [0, 0, -1], (0.01 - (t - v * dt)) * W.length);
          return p;
        }, { inside: (u, v) => W.frame(Math.max(0.01, t - v * dt)).c, uv: (u, v) => [u * 2 - 1, v], normal: (u, v) => { const [tt, a] = at(u * 2 - 1, v); return W.normal(tt, a); } });
      }
    }
    // upper and under tail coverts blend the rump into the tail
    const tb = R.skel.bind[R.tail], nC = lod ? 4 : 8;
    for (const side of [1, -1]) for (let i = 0; i < nC; i++) {
      const u = (i / (nC - 1)) * 2 - 1;
      g.kind(K.FEATHER, (side > 0 ? 1 : 2) + 24); g.bone(R.hips, R.tail, 0.6);
      g.pen.c = [side > 0 ? 0 : 1, 0.1, 0, 0.8]; g.pen.e = [side > 0 ? 1 : 0.85, rnd(), 0, 0.1]; g.pen.param = 0.3;
      g.feather(add(tb, [u * 0.035 * S.body, side * (side > 0 ? 0.022 : 0.03) - Math.abs(u) * 0.008 * side, 0.06]), norm([u * 0.35, -side * 0.12, -1]), [u * 0.4, side, 0],
        { len: (0.1 - Math.abs(u) * 0.02) * S.tail * rnd.range(0.9, 1.1), wid: lod ? 0.03 : 0.022, segs: lod ? 2 : 3, cols: lod ? 1 : 2, bend: 0.06, shape: roundShape });
    }
  }
  if (S.tuft > 0) g.sym(() => {
    const n = [8, 4, 2][lod];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const d = norm(R.HD(lerp(0.5, 0.78, t), lerp(0.8, 0.62, t), 0.36 - (i % 3) * 0.1));
      const p = mad(R.hc, d, exitOut(R.field, R.hc, d, 0.2) - 0.012);
      g.kind(K.FEATHER, 11); g.bone(R.head);
      g.pen.c = [0, 0.5, i % 3 === 0 ? 0.55 : 0.15, 1]; g.pen.e = [1, rnd(), 0, 0];
      g.feather(p, norm(R.HD(0.55 + t * 0.3, 1, -0.35 - (i % 3) * 0.1)), norm(R.HD(0.2 + (i % 2) * 0.7, 0.1, 1)),
        { len: 0.075 * S.tuft * (1 - Math.abs(t - 0.45) * 1.1) * rnd.range(0.9, 1.05) + 0.016, wid: lod === 2 ? 0.02 : 0.014, segs: lod ? 2 : 4, cols: 2, bend: 0.15, shape: pointShape });
    }
  }, R.skel.map);

  buildTail(g, R, lod, rnd, { len: 0.15 * S.tail, n: 12, spread: 0.6, wid: 0.026 });

  g.sym(() => {
    const k = 0.6 + 0.4 * S.fluff;
    g.kind(K.PLUMAGE);
    g.loft([[...add(R.hip, [-0.008, 0.035, 0]), 0.03, 0.034], [...R.hip, 0.03 * Math.min(1, k), 0.034], [...mix3(R.hip, R.knee, 0.6), 0.022 * k, 0.024 * k], [...R.knee, 0.017 * k, 0.018 * k],
      [...mix3(R.knee, R.ankle, 0.5), 0.0135 * k, 0.014 * k], [...R.ankle, 0.012 * k, 0.013 * k], [...add(R.ankle, [0, -0.012, 0.004]), 0.008, 0.009]], {
      seg: sg(12, 5), rings: sg(14, 5), side: [1, 0, 0], fixedSide: true, capEnd: 0.08, uv: (u, v) => [u * 2, v * 2.5],
      attr: (pen, t) => { chainSkin(pen, t, [[0.05, R.hips], [0.22, R.thigh], [0.42, R.thigh], [0.56, R.shin], [0.82, R.shin], [0.95, R.foot]]); pen.c = [1, 0.2, 0, 0.5]; pen.e = [lerp(0.55, 1, smooth(0.15, 0.6, t)), 0, 0, 0]; pen.param = 14; },
    });
    if (lod < 2) buildToes(g, R, lod, { len: 0.03, r: 0.0062 * (0.8 + 0.3 * S.fluff), feathered: S.fluff > 0.8 });
  }, R.skel.map);

  g.sym(() => buildWing(g, R, lod, rnd, sg, { shell: R.shell, soft: true }), R.skel.map);
  return g;
}
