// Building blocks for quadruped bodies: skinned SDF sculpts, lofted legs, hooves, ears, eyes, hair.
import { Geo, K, chainSkin, segDist, segT } from '../core/geo.js';
import { Sculpt, fieldOf, exitOut, exitDist } from '../core/sdf.js';
import { add, sub, mul, mad, norm, mix3, cross, dot, dist, len, ortho, clamp, sat, lerp, smooth, gauss, spline, TAU, PI } from '../core/util.js';

/** Sculpt wrapper that tags primitives with bones. */
export class Body {
  constructor(R, k = 0.08) { this.R = R; this.S = new Sculpt(); this.S.k = k; this.b = R.root; this.segs = []; }
  on(b) { this.b = b; this.S.bone = b; return this; }
  k(k) { this.S.k = k; return this; }
  ell(c, r, o) { this.S.ell(c, r, o); return this; }
  ell2(c, r, o = {}) { this.S.ell2(c, r, { bone2: this.R.skel.mirror[o.bone ?? this.b], ...o }); return this; }
  cone(a, b, ra, rb, o) { this.S.cone(a, b, ra, rb, o); return this; }
  cone2(a, b, ra, rb, o = {}) { this.S.cone2(a, b, ra, rb, { bone2: this.R.skel.mirror[o.bone ?? this.b], ...o }); return this; }
  chain(keys, o) { this.S.chain(keys, o); return this; }
  chain2(keys, o = {}) { this.S.chain2(keys, { bone2: this.R.skel.mirror[o.bone ?? this.b], ...o }); return this; }
  sub(c, r, o = {}) { this.S.ell(c, r, { ...o, op: 'sub' }); return this; }
  sub2(c, r, o = {}) { this.S.ell2(c, r, { ...o, op: 'sub' }); return this; }
  get field() { return (this._f ||= fieldOf(this.S)); }

  /** Standard skin segments along the axial skeleton and legs. */
  axial(radii) {
    const R = this.R, D = R.def, r = radii;
    const seg = (b, a, c, rad, o = {}) => this.segs.push({ b, a, c, r: rad, ...o });
    const back = D.rump || add(D.pelvis, [0, 0, -r.body * 0.6]), front = D.breast || add(D.chest, [0, 0, r.body * 0.5]);
    seg(R.pelvis, back, mix3(D.pelvis, D.spine, 0.3), r.body);
    seg(R.root, mix3(D.pelvis, D.spine, 0.6), mix3(D.spine, D.chest, 0.4), r.body);
    seg(R.chest, mix3(D.spine, D.chest, 0.7), front, r.body);
    const nk = [...D.neck, D.head];
    R.neck.forEach((b, i) => seg(b, mix3(nk[i], nk[i + 1], 0.25), mix3(nk[i], nk[i + 1], 0.8), lerp(r.neck, r.neck * 0.7, i / R.neck.length)));
    seg(R.head, mix3(D.head, D.nose, 0.15), D.nose, r.head);
    if (R.jaw !== undefined && r.jaw) seg(R.jaw, mix3(D.jaw, r.chin, 0.3), r.chin, r.jaw, { when: r.jawWhen });
    const tl = [...(D.tail || []), D.tailTip];
    R.tail.forEach((b, i) => seg(b, mix3(tl[i], tl[i + 1], 0.2), mix3(tl[i], tl[i + 1], 0.85), r.tail || r.body * 0.2));
    for (const L of R.legs) {
      const lr = (L.front ? r.fore : r.hind) || [r.body * 0.4, r.body * 0.25, r.body * 0.15, r.body * 0.15];
      for (let i = 0; i < 4; i++) if (lr[i]) seg(L.b[i], mix3(L.J[i], L.J[i + 1], i ? 0.15 : 0.3), mix3(L.J[i], L.J[i + 1], 0.88), lr[i], { when: (p) => p[0] * L.sx > -0.01 });
    }
    return this;
  }

  mesh(g, o) {
    const res = this.S.mesh(g, { h: o.h, attr: o.attr, aoDist: o.aoDist, relax: o.relax ?? 3, displace: o.displace, uv: o.uv, aoK: o.aoK, skin: this.segs.length ? null : { soft: o.soft || o.h * 3 } });
    if (this.segs.length) skinSegs(g, this.segs, res.base, g.n, o.falloff ?? 5);
    return res;
  }
  /** Point on the surface seen from inside point c along dir. */
  surf(c, dir, max = 2) { const d = norm(dir); return mad(c, d, exitOut(this.field, c, d, max)); }
  hit(c, dir, max = 2) { const d = norm(dir); return mad(c, d, exitDist(this.field, c, d, max)); }
}

export function skinSegs(g, segs, v0, v1, falloff = 5) {
  const n = segs.length, ds = new Float32Array(n);
  const A = segs.map((s) => { const c = s.c || s.a; const b = sub(c, s.a); return [s.a[0], s.a[1], s.a[2], b[0], b[1], b[2], 1 / (dot(b, b) || 1e-9), 1 / s.r]; });
  const p = [0, 0, 0];
  for (let i = v0; i < v1; i++) {
    p[0] = g.P[i * 3]; p[1] = g.P[i * 3 + 1]; p[2] = g.P[i * 3 + 2];
    let best = 1e9;
    for (let s = 0; s < n; s++) {
      const S = segs[s];
      if (S.when && !S.when(p, i)) { ds[s] = 1e9; continue; }
      const a = A[s], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
      let t = (px * a[3] + py * a[4] + pz * a[5]) * a[6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - a[3] * t, dy = py - a[4] * t, dz = pz - a[5] * t;
      const d = (ds[s] = Math.sqrt(dx * dx + dy * dy + dz * dz) * a[7]);
      if (d < best) best = d;
    }
    const acc = new Map();
    for (let s = 0; s < n; s++) { const e = (ds[s] - best) * falloff; if (e < 4) { const S = segs[s]; acc.set(S.b, Math.max(acc.get(S.b) || 0, Math.exp(-e) * (S.k ?? 1))); } }
    g.setWeights(i, acc);
  }
}

/** Skin a vertex range to one leg chain by position along the chain. */
export function legSkin(pen, L, p, blendTop = 0.25) {
  // find nearest segment
  let bi = 0, bd = 1e9, bt = 0;
  for (let i = 0; i < 4; i++) { const d = segDist(p, L.J[i], L.J[i + 1]); if (d < bd) { bd = d; bi = i; bt = segT(p, L.J[i], L.J[i + 1]); } }
  const u = bi + clamp(bt, -0.5, 1.2), w = 0.18;
  const stops = [[-0.1, L.par], [blendTop + 0.1, L.b[0]]];
  for (let i = 1; i < 4; i++) { const ww = Math.min(0.45, (w * (L.l[0] + L.l[1]) * 0.5) / L.l[i - 1]), w2 = Math.min(0.45, (w * (L.l[0] + L.l[1]) * 0.5) / L.l[i]); stops.push([i - ww, L.b[i - 1]], [i + w2, L.b[i]]); }
  chainSkin(pen, u, stops);
}

/** Lofted leg through the joint chain. prof: [[u (0..4 along joints), rx, rz, dz?]] */
export function loftLeg(g, L, prof, o = {}) {
  const at = (u) => { const i = clamp(Math.floor(u), 0, 3); return mix3(L.J[i], L.J[i + 1], u - i); };
  const keys = prof.map(([u, rx, rz, dz = 0, dx = 0]) => { const p = at(u); return [p[0] + dx, p[1], p[2] + dz, rx, rz ?? rx, u]; });
  return g.loft(keys, { seg: o.seg || 12, rings: o.rings || 28, side: [1, 0, 0], fixedSide: true, capStart: o.capStart ?? 0.04, capEnd: o.capEnd ?? 0, shape: o.shape,
    uv: o.uv || ((u, v) => [u, v * 3]),
    attr: (pen, t, th, p, n, k) => { legSkin(pen, L, p, o.blendTop); o.attr?.(pen, k[5], th, p, n); } });
}

export function hoof(g, L, r, h, o = {}) {
  const f = L.J[4], top = mix3(L.J[3], L.J[4], 0.55);
  g.kind(K.KERATIN); g.bone(L.b[3]);
  const c = [f[0], 0, f[2] + r * 0.15];
  const attr = (pen, t) => { pen.c = [o.alt || 0, o.dark || 0, o.metal || 0, 0.3]; pen.e = [lerp(0.8, 1, t), 0, 0, o.gloss ?? 0.3]; };
  if (o.cloven) {
    for (const s of [-1, 1]) g.loft([[top[0] + s * r * 0.3, h, top[2], r * 0.5, r * 0.75], [c[0] + s * r * 0.42, h * 0.5, c[2], r * 0.5, r * 0.95], [c[0] + s * r * 0.45, 0, c[2] + r * 0.2, r * 0.48, r * 1.05]], { seg: o.seg || 8, rings: 4, side: [1, 0, 0], fixedSide: true, capStart: 0.2, uv: (u, v) => [u, v], attr });
  } else {
    g.loft([[c[0], h, c[2] - r * 0.2, r * 0.78, r * 0.85], [c[0], h * 0.55, c[2] - r * 0.05, r * 0.9, r * 1.0], [c[0], 0.004, c[2] + r * 0.1, r, r * 1.12], [c[0], 0, c[2] + r * 0.1, r * 0.6, r * 0.6]], { seg: o.seg || 14, rings: o.rings || 6, side: [1, 0, 0], fixedSide: true, capStart: 0.1, uv: (u, v) => [u, v], attr });
  }
}

/** Cupped ear. base, dir (toward tip), face (opening direction). */
export function ear(g, bone, base, dir, face, o = {}) {
  const D = norm(dir), F = ortho(face, D), S = cross(D, F), L = o.len, W = o.wid;
  const shape = o.shape || ((v) => Math.sin(PI * Math.min(1, 0.12 + v * 0.88)) ** 0.8 * (1 - v * 0.3));
  g.kind(o.kind ?? K.FUR, o.sub || 0); g.bone(bone); if (o.double !== false) g.pen.cls = 2;
  const pt = (u, v, inner) => {
    const x = u * 2 - 1, w = shape(v) * W;
    const cup = (o.cup ?? 0.5) * w * (x * x) ;
    const th = inner ? 0 : -(o.thick ?? W * 0.25) * (1 - x * x) * (1 - v * 0.7);
    return mad(mad(mad(base, D, v * L), S, x * w), F, cup + th - (o.curl || 0) * v * v * L);
  };
  const nu = o.nu || 6, nv = o.nv || 8;
  for (const inner of [false, true]) g.patch(nu, nv, (u, v) => pt(u, v, inner), {
    inside: (u, v) => mad(pt(u, v, inner), F, inner ? -1 : 1), uv: (u, v) => [u, 1 - v],
    attr: (pen, u, v, p, n) => { pen.c = [0, 0, 0, 0.5]; pen.e = [inner ? lerp(0.5, 0.9, v) : 1, 0, 0, 0]; o.attr?.(pen, u, v, inner, p, n); },
  });
}

export function eye(g, bone, c, r, fwd, o = {}) {
  g.kind(K.EYE, o.sub ?? 2); g.bone(bone);
  g.eye(c, r, fwd, o.up || [0, 1, 0], { seg: o.seg || 16, rings: o.rings || 6, maxA: 1.7, bulge: o.bulge ?? 0.06 });
}

/** A lock of hair as a camera-agnostic pair of crossed cards following a path. */
export function hairLock(g, pts, wid, o = {}) {
  const n = o.segs || 6, side = o.side || [1, 0, 0];
  const layers = o.cross === false ? 1 : 2;
  for (let l = 0; l < layers; l++) {
    g.kind(K.HAIR, 0);
    g.pen.param = o.seed ?? Math.random();
    const P = (v) => spline(pts, v);
    g.patch(1, n, (u, v) => {
      const c = P(v), T = norm(sub(P(Math.min(1, v + 0.05)), P(Math.max(0, v - 0.05))));
      let S = ortho(side, T); if (l) S = norm(add(mul(cross(T, S), 0.8), mul(S, 0.6)));
      const w = wid * (o.taper ? lerp(1, o.taper, v) : 1) * (l ? 0.7 : 1);
      return mad(c, S, (u - 0.5) * 2 * w);
    }, { uv: (u, v) => [u, v], normal: o.normal ? (u, v, p, nn) => o.normal(p, nn) : null,
      attr: (pen, u, v, p) => { if (o.skin) o.skin(pen, v, p); pen.c = o.c ? (typeof o.c === 'function' ? o.c(v) : o.c) : [0, 0, 0, 0]; pen.e = [o.ao ?? 1, 0, 0, 0]; pen.q = [0, 0, (o.flutter ?? 1) * v, 0]; } });
  }
}

/** Solid tapered lock (for manes seen at distance or as an underlayer). */
export function solidLock(g, pts, r, o = {}) {
  g.kind(o.kind ?? K.FUR, o.sub || 0);
  const keys = pts.map((p, i) => { const t = i / (pts.length - 1), k = r * (1 - t * 0.9); return [...p, k * (o.flat || 1), k]; });
  g.loft(keys, { seg: o.seg || 6, rings: o.rings || 8, capStart: 0.1, attr: (pen, t, th, p, n) => { if (o.skin) o.skin(pen, t, p); pen.c = [0, 0, 0, 0]; pen.e = [lerp(0.7, 1, t), 1, 0, 0]; pen.q = [0, 0, t * (o.flutter ?? 0.6), 0]; o.attr?.(pen, t, p, n); } });
}

/** Branching antler. */
export function antler(g, bone, base, o = {}) {
  const s = o.s || 1, rnd = o.rnd;
  g.kind(K.KERATIN); g.bone(bone);
  const attr = (k) => (pen, t) => { pen.c = [o.alt ?? 1, 0.5 * (1 - t) * k, 0, 0.6]; pen.e = [1, 0, 0, 0]; };
  const beam = [[0, 0, 0], [0.08, 0.1, -0.06], [0.2, 0.24, -0.12], [0.3, 0.4, -0.1], [0.33, 0.55, 0.0], [0.3, 0.66, 0.1]].map((p) => add(base, mul(p, s)));
  const n = o.simple ? 4 : 6;
  g.tube(beam.slice(0, o.points === 2 ? 4 : 6), (t) => (0.03 - 0.02 * t) * s, 0, { seg: o.simple ? 4 : 7, rings: o.simple ? 6 : 14, uv: (u, v) => [u, v], attr: attr(1) });
  const tines = o.points === 2 ? [[0.5, [0.02, 0.1, 0.12]]] : [[0.08, [0.02, 0.06, 0.2]], [0.2, [0.04, 0.08, 0.17]], [0.5, [0.03, 0.12, 0.16]], [0.78, [-0.06, 0.14, 0.06]], [0.85, [0.08, 0.12, -0.02]], [0.9, [0.0, 0.13, -0.08]]];
  for (const [t, d] of tines.slice(0, o.simple ? 4 : n)) {
    const a = spline(beam, t), e = add(a, mul(d, s * (0.85 + rnd() * 0.3)));
    g.tube([a, add(mix3(a, e, 0.5), [0, -0.02 * s, 0.01 * s]), e], 0.019 * s, 0.004 * s, { seg: o.simple ? 3 : 5, rings: o.simple ? 2 : 6, uv: (u, v) => [u, v], attr: attr(0.6) });
  }
}
