// Authors each sitter as a list of soft relief primitives for the GPU sculptor.
import { rng, toLinear } from '../../../engine/math.js';
import { OP, SH, TX, PRIM_VEC4 } from './sculpt.js';

const lin = (h) => toLinear(h);
const mul = (c, k) => (typeof k === 'number' ? [c[0] * k, c[1] * k, c[2] * k] : [c[0] * k[0], c[1] * k[1], c[2] * k[2]]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const G_SKIN = 1, G_HAIR = 2, G_CLOTH = 3, G_HAT = 4, G_MISC = 5, G_INNER = 6, G_HAND = 7, G_BACK = 8, G_BEARD = 9;

class Sculpt {
  constructor() { this.d = []; this.n = 0; this.yaw = 0; this.mat(TX.PLAIN, [0.5, 0.5, 0.5]); this.seed = 0; this.ox = 0; this.oy = 0; this.sc = 1; }
  mat(tx, col, { spec = 0.05, sss = 0, det = 0.4, grp = G_MISC, k = 0.1, par = 1, acc = 0 } = {}) { this.m = { tx, col, spec, sss, det, grp, k, par, acc }; return this; }
  P(x, y, z) { // yaw projection
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [(x * c + z * s) * this.sc + this.ox, y * this.sc + this.oy, (-x * s + z * c) * this.sc];
  }
  push(a, b, c, col, m, e) { this.d.push(...a, ...b, ...c, ...col, ...m, ...e); this.n++; }
  _m(o) { const m = this.m; return [o.tx ?? m.tx, o.spec ?? m.spec, o.sss ?? m.sss, o.det ?? m.det]; }
  ell(x, y, z, rx, ry, rz, o = {}) {
    const m = this.m, p = this.P(x, y, z), s = this.sc;
    const c = Math.abs(Math.cos(this.yaw)), sn = Math.abs(Math.sin(this.yaw));
    const RX = o.flat ? rx : Math.hypot(rx * c, rz * sn), RZ = o.flat ? rz : Math.hypot(rz * c, rx * sn);
    const shape = o.box ? SH.BOX : SH.ELL;
    this.push([p[0], p[1], p[2], shape + (o.op ?? OP.ADD) * 8], [RX * s, ry * s, RZ * s, o.tx2 || 0], [o.rot || 0, o.tilt || 0, (o.k ?? m.k) * s, 1],
      [...(o.col || m.col), o.acc ?? m.acc], this._m(o), [o.box || 0, o.par ?? m.par, o.grp ?? m.grp, this.seed + this.n * 0.37]);
    return this;
  }
  cap(a, b, r0, r1, o = {}) {
    const m = this.m, A = this.P(...a), B = this.P(...b), s = this.sc;
    this.push([A[0], A[1], A[2], SH.CAP + (o.op ?? OP.ADD) * 8], [B[0], B[1], B[2], r1 * s], [0, 0, (o.k ?? m.k) * s, o.depth ?? 1],
      [...(o.col || m.col), o.acc ?? m.acc], this._m(o), [r0 * s, o.par ?? m.par, o.grp ?? m.grp, this.seed + this.n * 0.37]);
    return this;
  }
  /** chain of capsules through points */
  chain(pts, r0, r1, o = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
      this.cap(pts[i], pts[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, o);
    }
    return this;
  }
  bump(x, y, z, rx, ry, amt, o = {}) {
    const p = this.P(x, y, z), s = this.sc;
    this.push([p[0], p[1], amt * s, SH.ELL + OP.BUMP * 8], [rx * s, ry * s, 0.1, 0], [o.rot || 0, 0, 0, 1], [...(o.tint || [1, 1, 1]), o.tint ? (o.w ?? 1) : 0], [0, 0, 0, 0], [0, 0, o.grp ?? this.m.grp, 0]);
    return this;
  }
  ridge(a, b, r0, r1, amt, o = {}) {
    const A = this.P(...a), B = this.P(...b), s = this.sc;
    this.push([A[0], A[1], amt * s, SH.CAP + OP.BUMP * 8], [B[0], B[1], 0, r1 * s], [0, o.taper ?? 0.6, 0, 1], [...(o.tint || [1, 1, 1]), o.tint ? (o.w ?? 1) : 0], [0, 0, 0, 0], [r0 * s, 0, o.grp ?? this.m.grp, 0]);
    return this;
  }
  paint(x, y, z, rx, ry, col, w = 1, o = {}) {
    const p = this.P(x, y, z), s = this.sc;
    this.push([p[0], p[1], o.setMat ? 1 : 0, (o.box ? SH.BOX : SH.ELL) + OP.PAINT * 8], [rx * s, ry * s, 0.1, 0], [o.rot || 0, 0, (o.soft ?? 0.03) * s, 1], [...col, w],
      [o.tx ?? TX.PLAIN, o.spec ?? 0.05, o.sss ?? 0, o.det ?? 0.8], [o.box || 0, o.par || 0, o.grp ?? this.m.grp, this.seed]);
    return this;
  }
  stroke(a, b, r0, r1, col, w = 1, o = {}) {
    const A = this.P(...a), B = this.P(...b), s = this.sc;
    this.push([A[0], A[1], o.setMat ? 1 : 0, SH.CAP + OP.PAINT * 8], [B[0], B[1], 0, r1 * s], [0, 0, (o.soft ?? 0.02) * s, 1], [...col, w],
      [o.tx ?? TX.PLAIN, o.spec ?? 0.05, o.sss ?? 0, o.det ?? 0.8], [r0 * s, o.par || 0, o.grp ?? this.m.grp, this.seed]);
    return this;
  }
  cut(x, y, z, rx, ry, o = {}) {
    const p = this.P(x, y, z), s = this.sc;
    this.push([p[0], p[1], 0, (o.box ? SH.BOX : SH.ELL) + OP.CUT * 8], [rx * s, ry * s, 0.1, 0], [o.rot || 0, 0, (o.soft ?? 0.02) * s, 1], [0, 0, 0, 0], [0, 0, 0, 0], [o.box || 0, 0, o.grp ?? -1, 0]);
    return this;
  }
}

const curve = (pts, n = 6) => { // quadratic/cubic bezier or polyline smoothing
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; let q = pts.map((p) => p.slice());
    while (q.length > 1) q = q.slice(1).map((p, j) => [q[j][0] + (p[0] - q[j][0]) * t, q[j][1] + (p[1] - q[j][1]) * t, q[j][2] + (p[2] - q[j][2]) * t]);
    out.push(q[0]);
  }
  return out;
};

// ------------------------------------------------------------------ head
function buildHead(S, s, R) {
  const L = s.look, fem = s.sex === 'f', age = s.age;
  const skin = L.skin, hair = L.hairC;
  S.yaw = L.yaw; S.seed = L.seed;
  const info = {};
  const browC = mul(mix(hair, [0.05, 0.035, 0.03], 0.35), 0.8);
  const hatC = L.hat === 6 ? L.cloth : L.hatC;
  S.push([0, 0, 0, SH.HEAD], [L.yaw, fem ? 0 : L.recede, L.faceW, L.jawW], [L.fat, fem ? 1 : 0, age, L.noseL], [...skin, R.range(-0.13, 0.13)],
    [L.hair, L.beard, L.hat, L.seed], [L.noseW, L.chin, L.brow, L.cheek]);
  S.push([...browC, L.browAng], [...s.eye.map((v) => v * 0.6), L.smile], [L.mouthW, L.eyeOpen, L.flush, s.bakeIris === false ? 0 : 1],
    [...(fem ? [0.80, 0.45, 0.44] : [0.82, 0.60, 0.56]), 1], [...hair, age * 0.35], [...L.gem, 0]);
  S.push([...hatC, (L.hat === 1 || L.hat === 2) && R.chance(0.4) ? 1 : 0], [...mul(L.trim, 0.7), 0], [...(L.hat === 11 ? mix(L.hatC, [0.6, 0.57, 0.5], 0.6) : [0.62, 0.58, 0.5]), 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]);
  const ex = 0.31, ey = 0.0;
  info.mouth = S.P(0, -0.695, 0.88); info.mouthW = 0.2 * L.mouthW * Math.cos(L.yaw);
  info.eyes = [-1, 1].map((sd) => {
    const c = S.P(sd * ex, ey + 0.008, 0.785), a = S.P(sd * ex - 0.125, 0, 0.785 + sd * 0.03), b = S.P(sd * ex + 0.125, 0, 0.785 - sd * 0.03);
    return { x: (a[0] + b[0]) / 2, y: c[1], w: Math.abs(b[0] - a[0]) / 2, h: 0.05 * L.eyeOpen };
  });
  if (L.glasses) {
    S.mat(TX.GOLD, [0.6, 0.45, 0.22], { spec: 0.8, grp: G_MISC, k: 0.01, det: 1 });
    for (const sd of [-1, 1]) {
      let prev = null;
      for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, p = [sd * ex + Math.cos(a) * 0.15, ey - 0.03 + Math.sin(a) * 0.13, 0.97]; if (prev) S.cap(prev, p, 0.011, 0.011); prev = p; }
    }
    S.cap([-0.16, 0.0, 1.0], [0.16, 0.0, 1.0], 0.011, 0.011);
  }
  return info;
}

// ------------------------------------------------------------------ body
function hand(S, x, y, z, ang, sc, skin, flip = 1, grip = false) {
  S.mat(TX.SKIN, skin, { spec: 0.08, sss: 1, det: 0.8, grp: G_HAND, k: 0.05 });
  const c = Math.cos(ang), s = Math.sin(ang);
  const T = (u, v, dz = 0) => [x + (u * flip * c - v * s) * sc, y + (u * flip * s + v * c) * sc, z + dz];
  const p = T(0, 0);
  S.ell(p[0], p[1], p[2], 0.27 * sc, 0.32 * sc, 0.14, { rot: ang, flat: true, k: 0.08 });
  for (let i = 0; i < 4; i++) {
    const u = -0.19 + i * 0.125, len = [0.36, 0.44, 0.41, 0.32][i] * (grip ? 0.55 : 1);
    S.cap(T(u, 0.18, 0.02), T(u * 0.95, 0.18 + len, grip ? 0.1 : -0.02), 0.07 * sc, 0.058 * sc, { k: 0.04 });
  }
  S.cap(T(-0.22, -0.12, 0.05), T(-0.40, 0.2, 0.1), 0.09 * sc, 0.065 * sc, { k: 0.05 });
}

function buildBody(S, s, R) {
  const L = s.look, fem = s.sex === 'f', f = Math.max(L.fat, -0.3), g = L.garb;
  S.yaw = L.bodyYaw; S.seed = L.seed + 3; S.oy = 0.62;
  const skin = L.skin, cloth = L.cloth, inner = L.inner, trim = L.trim, gold = [0.72, 0.5, 0.2];
  const sw = (fem ? 1.55 : 1.9) * (1 + f * 0.1) * L.shoulders;
  const steel = [0.36, 0.36, 0.38];
  const clothMat = (col = cloth, grp = G_CLOTH, o = {}) => g === 3 && grp === G_CLOTH ? S.mat(TX.METAL, steel, { spec: 0.9, grp, k: 0.08, det: 0.5 })
    : S.mat(L.pattern && grp === G_CLOTH ? TX.BROCADE : TX.CLOTH, col, { spec: g === 4 || g === 2 ? 0.2 : 0.05, grp, k: 0.3, par: L.pattern && grp === G_CLOTH ? L.pattern : 1, acc: 0.22, det: 0.35, ...o });

  // cloak behind
  if (g === 5 || g === 0 || (g === 3 && L.sash)) {
    S.mat(TX.CLOTH, mul(g === 3 ? cloth : inner, 0.7), { grp: G_BACK, k: 0.3, par: 1.5 });
    S.cap([0, -3.3, -1.2], [0, -8, -1.2], sw * 0.95, sw * 1.5, { depth: 0.3 });
  }
  // neck
  S.mat(TX.SKIN, mul(skin, 0.8), { spec: 0.06, sss: 1, det: 0.6, grp: G_SKIN, k: 0.3 });
  const nr = (fem ? 0.36 : 0.45) + Math.max(f, 0) * 0.08;
  const by = S.yaw; S.yaw = 0;
  S.cap([0, -1.1, -0.25], [0, -2.2, -0.2], nr * 1.1, nr * 1.35);
  S.bump(0, -1.75, 0.2, 0.8, 0.4, 0, { tint: [0.35, 0.28, 0.26], w: 1 });
  S.yaw = by;

  const torso = (o = {}, grow = 0) => {
    S.ell(0, -3.4, -0.1, sw * 0.95 + grow, 1.45 + grow, 0.95 + f * 0.2 + grow, o);
    for (const sd of [-1, 1]) S.cap([sd * 0.3, -2.05, -0.2], [sd * sw * 0.88, -2.6, -0.2], 0.42 + grow, 0.52 + grow, o);
    S.ell(0, -5.3, 0.0 + f * 0.15, sw * (fem ? 0.68 : 0.82) + f * 0.35 + grow, 1.9, 0.95 + f * 0.4 + grow, { k: 0.5, ...o });
    S.ell(0, -8.0, -0.1, sw * (fem ? 1.35 : 1.05) + grow, 2.4, 1.2 + grow, { k: 0.5, ...o });
  };
  if (g === 4) {
    torso({ k: 0.35 });
    S.bump(0, -2.45, 0.8, 0.5, 0.12, -0.03, { tint: [0.8, 0.7, 0.7] });
    clothMat();
    S.ell(0, -4.2, 0.0, sw * 0.95, 1.45, 1.12 + f * 0.2, { box: 3, k: 0.1 });
    S.ell(0, -3.75, 0.3, sw * 0.8, 0.75, 0.95 + f * 0.2, { k: 0.4 });
    S.ell(0, -5.4, 0.05, sw * 0.7 + f * 0.35, 1.8, 1.05 + f * 0.4, { k: 0.4 });
    S.ell(0, -8.2, 0.0, sw * 1.45, 2.5, 1.4, { k: 0.5 });
    S.mat(TX.GOLD, trim, { grp: G_MISC, k: 0.03, spec: 0.5 });
    S.chain(curve([[-sw * 0.9, -2.95, 0.75], [0, -3.35, 1.35], [sw * 0.9, -2.95, 0.75]], 8), 0.07, 0.07);
    S.cap([0, -3.3, 1.2], [0, -6.5, 1.2 + f * 0.4], 0.06, 0.1);
  } else {
    clothMat(g === 0 || g === 5 ? inner : cloth, g === 0 || g === 5 ? G_INNER : G_CLOTH);
    torso();
  }
  if (g === 0 || g === 5) { // open over-robe
    clothMat();
    const gap = g === 5 ? 0.75 : 0.5;
    for (const sd of [-1, 1]) {
      S.cap([sd * (gap + 0.55), -2.5, 0.25], [sd * (gap + 0.75), -8.5, 0.45 + f * 0.3], 0.75, 1.0, { k: 0.2, depth: 1.1 });
      S.cap([sd * 0.45, -2.0, -0.1], [sd * sw * 0.9, -2.6, -0.1], 0.48, 0.58, { k: 0.25 });
      S.ell(sd * sw * 0.62, -4.5, 0.0, sw * 0.5, 2.6, 1.15 + f * 0.3, { k: 0.3 });
    }
    const furC = L.ermine ? [0.62, 0.6, 0.55] : mix([0.10, 0.06, 0.035], [0.3, 0.2, 0.12], R());
    if (g === 5) S.mat(TX.FUR, furC, { grp: G_MISC, k: 0.1, par: L.ermine ? 1 : 0 }); else S.mat(TX.GOLD, mul(trim, 0.8), { grp: G_MISC, k: 0.05, spec: 0.35 });
    for (const sd of [-1, 1]) S.chain(curve([[sd * 0.45, -1.9, 0.5], [sd * (gap + 0.05), -3.0, 1.25], [sd * (gap + 0.1), -5.5, 1.35 + f * 0.5], [sd * (gap + 0.3), -9, 1.5]], 8), g === 5 ? 0.24 : 0.11, g === 5 ? 0.26 : 0.13, { depth: 0.6 });
    if (g === 5) for (const sd of [-1, 1]) S.chain(curve([[sd * 0.5, -2.0, 0.4], [sd * sw * 0.7, -2.3, 0.6], [sd * sw * 1.15, -3.1, 0.4]], 5), 0.4, 0.5, { k: 0.2 });
    // belt
    S.mat(TX.PLAIN, [0.08, 0.05, 0.03], { grp: G_HAND + 10, k: 0.02, spec: 0.3 });
    S.cap([-gap, -5.6, 1.0 + f * 0.55], [gap, -5.6, 1.0 + f * 0.55], 0.1, 0.1);
  }
  if (g === 1 || g === 2) {
    S.stroke([0, -2.2, 1.0], [0, -8, 1.2], 0.05, 0.05, mul(trim, 0.7), 0.8, { grp: G_CLOTH });
    S.mat(TX.GOLD, gold, { grp: G_MISC, k: 0.02, spec: 0.8, det: 0.7 });
    for (let i = 0; i < 9; i++) { const y = -2.6 - i * 0.55; S.ell(0, y, 1.0 + (y < -4 ? f * 0.55 : 0.05) + 0.12, 0.07, 0.07, 0.07); }
    if (g === 2) for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) S.stroke([sd * (0.4 + i * 0.28), -2.9, 0.9], [sd * (0.35 + i * 0.22), -4.6, 0.9], 0.04, 0.03, mul(inner, 1.6), 0.8, { grp: G_CLOTH, soft: 0.03 });
    S.mat(TX.PLAIN, [0.07, 0.045, 0.03], { grp: G_MISC, k: 0.03, spec: 0.3 });
    S.chain(curve([[-sw * 0.85, -5.5, 0.5], [0, -5.8, 1.75 + f * 0.9], [sw * 0.85, -5.5, 0.5]], 8), 0.13, 0.13);
  }
  if (g === 3) {
    S.mat(TX.METAL, steel, { spec: 0.9, grp: G_INNER, k: 0.05, det: 0.5 });
    S.ell(0, -3.7, 0.25, sw * 0.85, 1.5, 0.95, { k: 0.1 });
    S.ridge([0, -2.5, 1.2], [0, -5, 1.2], 0.12, 0.12, 0.12, { grp: G_INNER });
    for (let i = 0; i < 3; i++) S.ell(0, -5.3 - i * 0.4, 0.2, sw * 0.8, 0.3, 1.0 + i * 0.03, { k: 0.03, box: 3 });
    S.ell(0, -2.05, 0.0, 0.75, 0.38, 0.75, { k: 0.05 });
    S.stroke([-sw * 0.7, -2.75, 1.0], [sw * 0.7, -2.75, 1.0], 0.04, 0.04, gold, 0.9, { grp: G_INNER });
    if (L.sash) { S.mat(TX.CLOTH, cloth, { grp: G_MISC, k: 0.1, par: 1.5, spec: 0.15 }); S.chain(curve([[-sw * 0.8, -2.4, 0.9], [0, -3.9, 1.35], [sw * 0.85, -5.4, 0.9]], 6), 0.32, 0.36, { depth: 0.4 }); }
  }
  if (g === 6) {
    clothMat();
    S.chain(curve([[-1.1, -2.3, 0.3], [0, -3.0, 1.4], [1.1, -2.3, 0.3]], 8), 0.35, 0.35, { k: 0.2 });
    S.chain(curve([[-1.0, -2.0, 0.2], [0, -2.5, 1.2], [1.0, -2.0, 0.2]], 8), 0.28, 0.28, { k: 0.1, col: mul(cloth, 1.15) });
    S.mat(TX.PLAIN, [0.4, 0.33, 0.22], { grp: G_MISC, k: 0.02 });
    S.chain(curve([[-sw * 0.85, -5.6, 0.5], [0, -5.9, 1.75 + f * 0.9], [sw * 0.85, -5.6, 0.5]], 8), 0.07, 0.07);
  }

  // collar & jewellery
  const cs = L.collar, zc = 1.0 + f * 0.2;
  if (cs === 1) { S.mat(TX.RUFF, [0.6, 0.57, 0.5], { grp: G_MISC, k: 0.05, det: 0.6 }); S.yaw = 0; S.ell(0, -1.85, 0.3, 1.35, 0.42, 0.9); S.yaw = by; }
  else if (cs === 2) { S.mat(TX.CLOTH, mul(inner, 1.2), { grp: G_MISC, k: 0.1, par: 0.5 }); for (const sd of [-1, 1]) S.cap([sd * 0.5, -2.3, 0.3], [sd * 0.85, -1.2, -0.3], 0.3, 0.4, { depth: 0.5 }); S.ell(0, -1.6, -0.6, 0.95, 0.6, 0.3); }
  else if (cs === 3) { for (const sd of [-1, 1]) { S.stroke([sd * 0.25, -2.15, 0.6], [sd * 0.75, -2.75, 0.8], 0.22, 0.42, [0.55, 0.52, 0.46], 0.95, { grp: -1, soft: 0.04 }); S.stroke([sd * 0.2, -2.3, 0.7], [sd * 0.3, -2.95, 0.9], 0.2, 0.25, [0.55, 0.52, 0.46], 0.95, { grp: -1, soft: 0.04 }); } }
  else if (cs === 4) {
    S.mat(TX.GOLD, gold, { grp: G_MISC, k: 0.02, spec: 0.8, det: 0.7 });
    const pts = curve([[-1.0, -2.2, 0.7], [-0.8, -3.6, zc + 0.5], [0, -3.7, zc + 0.5], [0.8, -3.6, zc + 0.5], [1.0, -2.2, 0.7]], 16);
    for (const p of pts) S.ell(p[0], p[1], p[2] + 0.1, 0.1, 0.1, 0.1);
    S.ell(0, -3.85, zc + 0.55, 0.26, 0.28, 0.12);
    S.mat(TX.PLAIN, L.gem, { grp: G_HAND + 11, k: 0.01, spec: 1, det: 1 }); S.ell(0, -3.85, zc + 0.68, 0.13, 0.15, 0.1);
  } else if (cs === 5) {
    S.mat(TX.CLOTH, mul(trim, 0.75), { grp: G_MISC, k: 0.1, par: 1.2, spec: 0.15 });
    S.chain(curve([[-0.6, -1.95, 0.3], [0, -2.4, 1.0], [0.6, -1.95, 0.3]], 6), 0.22, 0.22);
    S.chain(curve([[0.3, -2.3, 0.9], [0.6, -4, zc + 0.4], [0.5, -6.5, zc + 0.5 + f * 0.3]], 6), 0.24, 0.28, { depth: 0.4 });
  } else if (cs === 6) {
    S.mat(TX.LINEN, [0.8, 0.77, 0.7], { grp: G_MISC, k: 0.01, spec: 0.9, par: 0, det: 0.8 });
    for (const p of curve([[-0.5, -2.05, 0.3], [0, -3.0, 1.3], [0.5, -2.05, 0.3]], 18)) S.ell(p[0], p[1], p[2] + 0.15, 0.055, 0.055, 0.055);
  }

  // arms
  const main = L.hand;
  for (const sd of [-1, 1]) {
    const isMain = sd === main;
    const sh = [sd * sw * 0.98, -2.85, -0.15];
    let el = [sd * sw * 1.18, -5.1, 0.0], wr = [sd * sw * 1.05, -7.6, 0.5], hd = null;
    const zf = 1.45 + f * 0.45;
    if (L.pose === 1 && isMain) { el = [sd * sw * 1.2, -5.0, 0.5]; wr = [sd * 0.75, -4.1, zf]; hd = { a: sd * 1.0, grip: false }; }
    if (L.pose === 2) { el = [sd * sw * 1.2, -5.2, 0.5]; wr = [sd * 0.6, -5.7 + sd * 0.08, zf + 0.1 + sd * 0.05]; hd = { a: sd * 1.75, grip: false }; }
    if (L.pose === 3 && isMain) { el = [sd * sw * 1.25, -5.1, 0.5]; wr = [sd * sw * 0.72, -4.6, zf + 0.2]; hd = { a: sd * 0.5, grip: true }; }
    if (L.pose === 4) { el = [sd * sw * 1.15, -4.9, 0.6]; wr = [-sd * 0.8, -4.4 + sd * 0.2, zf + sd * 0.1]; }
    clothMat(cloth, G_CLOTH, { k: 0.15 });
    if (g === 3) S.mat(TX.MAIL, mul(steel, 0.8), { spec: 0.5, grp: G_CLOTH, k: 0.1 });
    const wide = g === 0 || g === 5 || g === 6 ? 1 : 0;
    const ar = fem ? 0.36 : 0.46;
    S.cap(sh, el, ar * 1.1, ar, { k: 0.12 });
    if (g === 2 || (g === 4 && L.pattern)) { S.ell(sd * sw * 1.05, -3.4, 0.0, 0.68, 0.8, 0.7, { k: 0.1, col: mul(cloth, 1.1) }); for (let i = -1; i <= 1; i++) S.stroke([sd * sw * 1.05 + i * 0.3, -2.9, 0.7], [sd * sw * 1.08 + i * 0.3, -3.9, 0.7], 0.05, 0.05, mul(inner, 1.8), 0.8); }
    if (g === 4) S.cap([sd * sw * 0.8, -2.75, 0], sh, 0.4, 0.42);
    S.cap(el, wr, ar, wide ? ar * 1.45 : ar * 0.75, { k: 0.1 });
    if (wide && hd) S.cap([(el[0] + wr[0]) / 2, (el[1] + wr[1]) / 2, el[2] + 0.3], [(el[0] + wr[0]) / 2 + sd * 0.1, el[1] - 1.6, el[2] + 0.4], 0.45, 0.6, { k: 0.3, col: mul(cloth, 0.85) });
    if (g === 3) {
      S.mat(TX.METAL, steel, { spec: 0.9, grp: G_INNER, k: 0.04, det: 0.5 });
      for (let i = 2; i >= 0; i--) S.ell(sd * (sw * 1.02 + i * 0.06), -2.75 - i * 0.38, 0.25 - i * 0.05, 0.72 - i * 0.06, 0.5 - i * 0.08, 0.8, { rot: -sd * 0.4 });
      S.cap(el, wr, ar * 0.95, ar * 0.75, { k: 0.05 });
      S.ell(el[0], el[1], el[2] + 0.3, 0.4, 0.4, 0.4);
    }
    if (hd) {
      const dx = wr[0] - el[0], dy = wr[1] - el[1], dl = Math.hypot(dx, dy);
      S.mat(g === 2 || g === 1 ? TX.LINEN : TX.GOLD, g === 2 || g === 1 ? [0.7, 0.67, 0.6] : mul(trim, 0.8), { grp: G_MISC, k: 0.03, spec: 0.3, par: 0.5 });
      if (!wide) S.cap([wr[0] - (dx / dl) * 0.2, wr[1] - (dy / dl) * 0.2, wr[2]], wr, ar * 0.85, ar * 0.85);
      const ang = Math.atan2(dy, dx) - Math.PI / 2;
      const a2 = L.pose === 3 ? sd * 0.35 : ang;
      const hx = wr[0] - Math.sin(a2) * 0.38, hy = wr[1] + Math.cos(a2) * 0.38, hz = wr[2] + 0.35;
      if (L.pose === 3) prop(S, L, hx, hy + 0.2, hz, sd, R);
      hand(S, hx, hy, hz + (L.pose === 3 ? 0.25 : 0), a2, fem ? 1.0 : 1.15, mul(skin, 0.85), sd, hd.grip);
    }
  }
}

function prop(S, L, x, y, z, sd, R) {
  const gold = [0.75, 0.52, 0.2];
  const M = (tx, col, spec = 0.3) => S.mat(tx, col, { grp: G_HAND + 20, k: 0.03, spec, det: 0.7, par: 0.3 });
  switch (L.prop) {
    case 0: M(TX.PLAIN, [0.16, 0.09, 0.05]); S.cap([x + sd * 0.2, y - 0.6, z], [x - sd * 1.0, y + 2.3, z + 0.2], 0.07, 0.035); break;
    case 1: M(TX.GOLD, gold, 0.9);
      S.cap([x, y - 0.7, z], [x, y + 0.6, z], 0.07, 0.07); S.ell(x, y - 0.75, z, 0.35, 0.1, 0.3);
      S.ell(x, y + 1.0, z, 0.42, 0.5, 0.42); S.cut(x, y + 1.75, z, 0.6, 0.5, { grp: G_HAND + 20, box: 8 });
      S.ell(x, y + 1.25, z, 0.42, 0.07, 0.42); break;
    case 2: M(TX.GLOW, mix([0.5, 0.36, 0.2], L.gem, 0.4), 1); S.ell(x - sd * 0.1, y + 0.8, z, 0.38, 0.38, 0.38); break;
    case 3: M(TX.LINEN, [0.62, 0.52, 0.36], 0.05); S.cap([x - 1.0, y + 0.45, z], [x + 0.9, y - 0.2, z], 0.18, 0.18); M(TX.PLAIN, [0.4, 0.05, 0.04]); S.cap([x - 0.45, y + 0.27, z + 0.05], [x - 0.35, y + 0.23, z + 0.05], 0.2, 0.2); break;
    case 4: M(TX.PLAIN, mul(L.inner, 1.2).map((v) => v + 0.03), 0.2); S.ell(x - sd * 0.35, y + 0.45, z, 0.62, 0.82, 0.2, { box: 8, rot: sd * 0.25, flat: true });
      M(TX.GOLD, gold, 0.7); S.ell(x - sd * 0.35, y + 0.45, z + 0.2, 0.4, 0.58, 0.03, { box: 8, rot: sd * 0.25, flat: true });
      M(TX.PLAIN, [0.12, 0.04, 0.03], 0.2); S.ell(x - sd * 0.35, y + 0.45, z + 0.23, 0.34, 0.52, 0.03, { box: 8, rot: sd * 0.25, flat: true }); break;
    case 5: M(TX.METAL, [0.6, 0.6, 0.62], 1); S.cap([x, y - 0.5, z], [x, y - 5, z], 0.14, 0.1, { depth: 0.4 });
      M(TX.GOLD, gold, 0.8); S.cap([x - 0.7, y - 0.45, z + 0.1], [x + 0.7, y - 0.45, z + 0.1], 0.08, 0.08); S.cap([x, y - 0.4, z], [x, y + 0.6, z], 0.08, 0.08); S.ell(x, y + 0.75, z, 0.16, 0.16, 0.16); break;
    default: M(TX.PLAIN, [0.08, 0.12, 0.04]); S.cap([x, y - 0.4, z], [x - sd * 0.3, y + 1.4, z], 0.04, 0.04);
      M(TX.PLAIN, mix(L.gem, [0.6, 0.3, 0.3], 0.5), 0.1);
      for (let i = 0; i < 7; i++) S.ell(x - sd * 0.3 + Math.cos(i) * 0.16, y + 1.55 + Math.sin(i * 1.0) * 0.14, z + i * 0.01, 0.16, 0.14, 0.12, { k: 0.05 });
  }
}

export function modelSitter(s) {
  const R = rng(s.look.seed * 1000 | 0);
  const H = new Sculpt(); const info = buildHead(H, s, R);
  const B = new Sculpt(); buildBody(B, s, R);
  return { head: H, body: B, info };
}
export { PRIM_VEC4, lin };

// Shared props overlaid on any sitter. Authored in figure space around PROP_WIN.
export const PROP_WIN = [0, -3.0, 3.2, 4.0];
export const PROPS = { book: 0, wave: 1, point: 2, fist: 3, goblet: 4, quill: 5, fan: 6, candle: 7 };
export function modelProps() {
  const skin = [0.42, 0.27, 0.19], sleeve = [0.09, 0.06, 0.05], gold = [0.72, 0.5, 0.2];
  const out = [];
  const mk = (fn) => { const S = new Sculpt(); S.seed = 11 + out.length * 3; fn(S); out.push(S); };
  const arm = (S, a, b, r = 0.42) => { S.mat(TX.CLOTH, sleeve, { grp: G_CLOTH, k: 0.1, par: 1 }); S.cap(a, b, r * 1.1, r); S.mat(TX.LINEN, [0.5, 0.47, 0.4], { grp: G_MISC, k: 0.03, par: 0.5 }); const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); S.cap([b[0] - (d[0] / l) * 0.15, b[1] - (d[1] / l) * 0.15, b[2]], b, r * 0.95, r * 0.95); };
  // open book held up, seen from the front
  mk((S) => {
    arm(S, [-2.2, -5.6, 0], [-1.3, -4.3, 0.5]); arm(S, [2.2, -5.6, 0], [1.3, -4.3, 0.5]);
    for (const s of [-1, 1]) {
      S.mat(TX.PLAIN, [0.16, 0.04, 0.03], { grp: 30, k: 0.02, spec: 0.2, det: 0.7 });
      S.ell(s * 0.72, -3.9, 1.0, 0.74, 0.85, 0.08, { box: 10, tx2: s * 0.35, rot: s * -0.06, flat: true });
      S.mat(TX.LINEN, [0.55, 0.47, 0.33], { grp: 31, k: 0.02, par: 0, det: 0.7 });
      S.ell(s * 0.68, -3.02, 0.95, 0.66, 0.1, 0.1, { box: 6, rot: s * 0.08, flat: true });
      S.mat(TX.GOLD, gold, { grp: 32, k: 0.02, spec: 0.7 });
      S.stroke([s * 0.2, -3.3, 1.3], [s * 1.25, -3.36, 1.3], 0.03, 0.03, gold, 0.9, { grp: 30 });
      S.stroke([s * 0.2, -4.5, 1.3], [s * 1.25, -4.56, 1.3], 0.03, 0.03, gold, 0.9, { grp: 30 });
    }
    S.mat(TX.PLAIN, [0.12, 0.03, 0.02], { grp: 30, k: 0.03, spec: 0.2 });
    S.cap([0, -3.15, 1.35], [0, -4.65, 1.35], 0.13, 0.13);
    for (const s of [-1, 1]) hand(S, s * 1.35, -4.25, 1.5, s * 0.9, 1.1, skin, s, true);
  });
  // raised open hand (wave) on the right
  mk((S) => { arm(S, [2.3, -5.0, 0], [2.2, -2.3, 0.6]); hand(S, 2.15, -1.75, 0.8, 0.1, 1.25, skin, 1); });
  // pointing to the right
  mk((S) => {
    arm(S, [1.2, -3.4, 0.5], [2.3, -2.9, 1.0]);
    S.mat(TX.SKIN, skin, { spec: 0.08, sss: 1, det: 0.8, grp: G_HAND, k: 0.05 });
    S.ell(2.55, -2.8, 1.1, 0.3, 0.24, 0.15, { flat: true }); S.cap([2.7, -2.7, 1.1], [3.1, -2.55, 1.1], 0.07, 0.06);
  });
  // shaken fist
  mk((S) => { arm(S, [2.2, -5.0, 0], [1.9, -2.6, 0.8]); hand(S, 1.85, -2.15, 1.0, 0.15, 1.3, skin, 1, true); });
  // goblet
  mk((S) => {
    arm(S, [2.2, -5.2, 0], [1.3, -3.6, 0.8]);
    S.mat(TX.GOLD, gold, { grp: 30, k: 0.03, spec: 0.9, det: 0.7 });
    S.cap([1.2, -3.9, 1.1], [1.2, -2.6, 1.1], 0.07, 0.07); S.ell(1.2, -3.95, 1.1, 0.35, 0.1, 0.3);
    S.ell(1.2, -2.2, 1.1, 0.42, 0.5, 0.42); S.cut(1.2, -1.45, 1.1, 0.6, 0.5, { grp: 30, box: 8 }); S.ell(1.2, -1.95, 1.1, 0.42, 0.07, 0.42);
    hand(S, 1.3, -3.3, 1.3, 1.2, 1.1, skin, 1, true);
  });
  // quill
  mk((S) => {
    arm(S, [2.2, -5.4, 0], [1.2, -4.2, 0.8]);
    S.mat(TX.LINEN, [0.6, 0.57, 0.5], { grp: 30, k: 0.1, par: 1, det: 0.6 });
    S.chain(curve([[1.0, -4.3, 1.2], [1.4, -3.0, 1.2], [2.0, -2.2, 1.2]], 6), 0.04, 0.2, { depth: 0.3 });
    hand(S, 1.05, -3.95, 1.3, 1.3, 1.1, skin, 1, true);
  });
  // fan
  mk((S) => {
    arm(S, [2.0, -5.4, 0], [1.0, -3.6, 0.8]);
    S.mat(TX.CLOTH, [0.45, 0.36, 0.26], { grp: 30, k: 0.05, par: 1, det: 0.6 });
    for (let i = 0; i <= 10; i++) { const a = 0.5 + (i / 10) * 2.0; S.cap([0.8, -3.2, 1.1], [0.8 + Math.cos(a) * 1.3, -3.2 + Math.sin(a) * 1.3, 1.1], 0.05, 0.16, { depth: 0.3, col: i % 2 ? [0.45, 0.36, 0.26] : [0.36, 0.27, 0.2] }); }
    hand(S, 0.9, -3.3, 1.3, 0.6, 1.1, skin, 1, true);
  });
  // candle
  mk((S) => {
    arm(S, [2.2, -5.4, 0], [1.3, -4.2, 0.8]);
    S.mat(TX.GOLD, gold, { grp: 30, k: 0.03, spec: 0.9 }); S.ell(1.1, -3.9, 1.1, 0.45, 0.1, 0.4);
    S.mat(TX.PLAIN, [0.7, 0.62, 0.48], { grp: 31, k: 0.03, sss: 1 }); S.cap([1.1, -3.8, 1.1], [1.1, -2.8, 1.1], 0.12, 0.11);
    S.mat(TX.GLOW, [1.0, 0.6, 0.2], { grp: 32, k: 0.03 }); S.ell(1.1, -2.55, 1.1, 0.1, 0.22, 0.1);
    hand(S, 1.25, -4.05, 1.3, 1.4, 1.1, skin, 1, true);
  });
  return out;
}
