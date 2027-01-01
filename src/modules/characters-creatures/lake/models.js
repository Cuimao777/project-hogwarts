// Lake life: fish, grindylows and merfolk.
import { Geo, K, chainSkin } from '../core/geo.js';
import { Skeleton, Pose, qEuler, qMul, qRot, qFromTo, qAxis, ik2 } from '../core/rig.js';
import { humanRig, buildHead, buildTorso, buildArms } from '../core/human.js';
import { exitOut } from '../core/sdf.js';
import { Body, eye, hairLock, solidLock } from '../land/body.js';
import { add, sub, mul, mad, norm, mix3, cross, lerp, smooth, gauss, sat, clamp, rng, jitterCol, curve, col, TAU, PI } from '../core/util.js';

/** Fin sheet between a root curve and an edge curve. */
function fin(g, root, edge, nu, nv, o = {}) {
  g.kind(K.FIN); g.pen.cls = 2;
  const rays = o.rays || 10;
  g.patch(nu, nv, (u, v) => {
    const a = root(u), b = edge(u), p = mix3(a, b, v);
    if (o.bow) { const k = Math.sin(v * PI) * Math.sin(u * PI); p[0] += o.bow[0] * k; p[1] += o.bow[1] * k; p[2] += o.bow[2] * k; }
    return p;
  }, { uv: (u, v) => [u * rays, v], inside: o.inside,
    attr: (pen, u, v, p) => { o.skin?.(pen, u, v, p); pen.c = o.c ? o.c(u, v) : [0, 0, 0, 0.3]; pen.e = [1, 0, 0, 0]; pen.q = [0, 0, (o.flutter ?? 0.5) * v, 0]; } });
}
const rigid = (b) => (pen) => { pen.bones = [b, 0, 0, 0]; pen.w = [1, 0, 0, 0]; };

// ------------------------------------------------------------------ fish (1 unit long, nose at +0.5)
const FISH = {
  roach: { h: 0.15, w: 0.06, peak: 0.42, dorsal: [0.42, 0.6, 0.1], anal: [0.66, 0.8, 0.06], fork: 0.5, tail: 0.13 },
  perch: { h: 0.15, w: 0.065, peak: 0.36, dorsal: [0.28, 0.55, 0.1], dorsal2: [0.58, 0.76, 0.07], anal: [0.64, 0.76, 0.07], fork: 0.3, tail: 0.11, spiny: true },
  trout: { h: 0.115, w: 0.062, peak: 0.42, dorsal: [0.42, 0.56, 0.08], dorsal2: [0.76, 0.82, 0.03], anal: [0.68, 0.78, 0.06], fork: 0.2, tail: 0.11 },
  pike: { h: 0.085, w: 0.06, peak: 0.5, dorsal: [0.7, 0.84, 0.07], anal: [0.72, 0.85, 0.06], fork: 0.4, tail: 0.1, snout: true },
};
export function buildFish(kind = 'roach', lods = [0, 1]) {
  const F = FISH[kind], sk = new Skeleton(), R = { skel: sk, legs: [], height: 0 };
  const zOf = (t) => 0.5 - t * 0.85;
  R.root = sk.add('root', null, [0, 0, zOf(0.3)]);
  R.spine = [0.45, 0.62, 0.8, 0.97].map((t, i) => sk.add('s' + i, i ? 's' + (i - 1) : 'root', [0, 0, zOf(t)]));
  R.pec = sk.pair('pec', 'root', [F.w * 0.8, -F.h * 0.4, zOf(0.27)]);
  const stops = [[0.36, 0], [0.52, 1], [0.7, 2], [0.88, 3], [1.02, 4]];
  const prof = curve(F.snout ? [[0, 0.12], [0.08, 0.4], [0.2, 0.75], [0.4, 1], [0.7, 0.9], [0.9, 0.42], [1, 0.36]] : [[0, 0.1], [0.06, 0.42], [0.18, 0.78], [F.peak, 1], [0.65, 0.78], [0.88, 0.36], [1, 0.3]]);
  const wprof = curve(F.snout ? [[0, 0.4], [0.1, 0.7], [0.25, 1], [0.6, 0.9], [1, 0.3]] : [[0, 0.15], [0.1, 0.6], [0.3, 1], [0.6, 0.8], [1, 0.3]]);
  const keys = []; for (let i = 0; i <= 10; i++) { const t = i / 10; keys.push([0, 0.01 * Math.sin(t * PI), zOf(t), F.w * wprof(t), F.h * prof(t)]); }
  const geos = lods.map((lod) => {
    const g = new Geo(1500);
    g.kind(K.SCALE);
    const L = g.loft(keys, { seg: lod ? 8 : 16, rings: lod ? 8 : 22, side: [1, 0, 0], fixedSide: true, capStart: 0.02, capEnd: 0.03, uv: (u, v) => [u * 2, v * 3],
      shape: (th) => { const s = -Math.sin(th); return [s > 0 ? 1 - 0.25 * s : 1.05, 1]; },
      attr: (pen, t, th) => {
        chainSkin(pen, t, stops); const s = -Math.sin(th);
        const gill = gauss(t, 0.24 + 0.03 * Math.abs(s), 0.012) * (1 - Math.abs(s));
        pen.c = [smooth(0.55, -0.35, s), gauss(s, 0.05, 0.18) * 0.6, gill * 0.8, smooth(0.22, 0.32, t) * smooth(-0.7, 0, s)];
        pen.e = [1, 0, 0, 0]; pen.param = 3.5;
      } });
    const skin = (pen, u, v, p) => chainSkin(pen, (0.5 - p[2]) / 0.85, stops);
    const top = (t, s = 1) => [0, 0.01 * Math.sin(t * PI) + s * F.h * prof(t) * 0.92, zOf(t)];
    const median = ([a, b, h], s, spiny) => fin(g, (u) => top(lerp(a, b, u), s), (u) => {
      const k = spiny ? Math.sin(Math.min(1, u * 1.3 + 0.1) * PI) * (0.85 + 0.15 * Math.cos(u * 40)) : lerp(1, 0.35, u) * smooth(0, 0.15, u + 0.05);
      const p = top(lerp(a, b, u), s); return [0, p[1] + s * h * Math.max(0.15, k), p[2] - h * 0.6];
    }, lod ? 3 : spiny ? 16 : 6, lod ? 1 : 3, { skin, rays: 12, c: (u, v) => [0, 0, spiny ? smooth(0.7, 1, u) * 0.8 : 0, 0.2] });
    median(F.dorsal, 1, F.spiny); if (F.dorsal2) median(F.dorsal2, 1); median(F.anal, -1);
    // caudal fin
    const z0 = zOf(0.98), ph = F.h * prof(1) * 0.9;
    fin(g, (u) => [0, (u * 2 - 1) * ph, z0], (u) => { const x = u * 2 - 1, ax = Math.abs(x); return [0, x * F.tail, z0 - 0.2 * (1 - F.fork * (1 - ax) ** 1.5) - 0.02]; }, lod ? 4 : 10, lod ? 1 : 4, { skin: rigid(4), rays: 16, flutter: 1 });
    g.sym(() => {
      const r0 = [F.w * 0.75, -F.h * 0.4, zOf(0.27)];
      if (!lod) {
        fin(g, (u) => add(r0, [0, (u - 0.5) * 0.03, 0]), (u) => add(r0, [0.05, (u - 0.6) * 0.07 - 0.02, -0.13 * (0.6 + 0.4 * Math.sin(u * PI))]), 5, 2, { skin: rigid(R.pec), rays: 8, c: () => [0, 0.8, 0, 0.2] });
        const r1 = [F.w * 0.4, -F.h * 0.85, zOf(0.45)];
        fin(g, (u) => add(r1, [0, 0, -u * 0.03]), (u) => add(r1, [0.03, -0.06, -0.08 - u * 0.03]), 3, 1, { skin, rays: 6, c: () => [0, 1, 0, 0.2] });
        const t = F.snout ? 0.17 : 0.11, e = L.point(t, -0.35, 0.93);
        eye(g, 0, e, F.snout ? 0.018 : 0.024, norm([1, 0.1, 0.3]), { sub: 0, seg: 10, rings: 4 });
      }
    }, sk.map);
    return g;
  });
  return { rig: R, skel: sk, geos, radius: 0.7, poser: () => new FishPoser(R), state: () => ({ ph: 0, amp: 1, bend: 0 }) };
}
class FishPoser {
  constructor(R) { this.R = R; this.pose = new Pose(R.skel); this.morph = [0, 0]; }
  solve(st) {
    const P = this.pose, R = this.R, a = st.amp ?? 1, ph = st.ph || 0; P.reset();
    P.rot(0, qEuler(Math.sin(ph) * 0.05 * a, 0, 0));
    R.spine.forEach((b, i) => P.rot(b, qEuler(Math.sin(ph - 1.1 * (i + 1)) * (0.1 + i * 0.07) * a - (st.bend || 0) * 0.25, 0, 0)));
    const f = Math.sin(ph * 1.3) * 0.3;
    P.rot(R.pec, qEuler(-0.2 - f, 0, 0)); P.rot(R.pec + 1, qEuler(0.2 + f, 0, 0));
    return P.evaluate();
  }
}
export function fishLook(R, kind) {
  const base = { scale: 1, rough: 0.35, sheen: 0.2, trans: 0.3, pupil: 0.55, iris: '#b09a50', seed: R() * 9, d0: [0, 0, 0.01, 0], d1: [0.01, 0.3, 4, R() * 9] };
  switch (kind) {
    case 'perch': return { ...base, dorsal: jitterCol('#4c5a2c', R), ventral: '#b8b49a', accent: '#b0502a', dark: '#1c2014', darkAmt: 0.8, p0: [14, 1, 0, 0.25], x3: '#6a6a48', pale: '#8a8060' };
    case 'trout': return { ...base, dorsal: jitterCol('#5a4a2c', R), ventral: '#c8b890', accent: '#a08050', dark: '#1e1610', darkAmt: 0.9, p0: [0, 0, 0.12, 0.3], x3: '#7a6a50', pale: '#b0a080', scale: 1.5 };
    case 'pike': return { ...base, dorsal: jitterCol('#3e4a2a', R), ventral: '#c0bca0', accent: '#7a7a48', dark: '#8a8a58', darkAmt: 0.6, p0: [20, 0.3, 0.3, 0.2], x3: '#6a5a38', pale: '#7a6a48' };
    default: return { ...base, dorsal: jitterCol('#4a5658', R, 0.15), ventral: '#c4c8c8', accent: '#a86a50', dark: '#2a3034', darkAmt: 0.4, p0: [0, 0, 0, 0.6], x3: '#8a8c88', pale: '#c0c0b8', iris: '#b04a20' };
  }
}

// ------------------------------------------------------------------ grindylow
// Built upright-ish, origin at the chest; swims pitched forward.
export function buildGrindylow(lods = [0, 1]) {
  const sk = new Skeleton(), R = { skel: sk, legs: [], height: 0.5 };
  R.root = sk.add('root', null, [0, 0, 0]);
  R.chest = sk.add('chest', 0, [0, 0.1, 0]);
  R.head = sk.add('head', 'chest', [0, 0.24, 0.03]);
  R.jaw = sk.add('jaw', 'head', [0, 0.29, 0.06]);
  R.arm = sk.pair('arm', 'chest', [0.1, 0.18, 0]);
  R.fore = sk.pair('fore', 'arm', [0.24, 0.06, 0.06]);
  R.hand = sk.pair('hand', 'fore', [0.3, -0.04, 0.24]);
  const hc = [0, 0.34, 0.05];
  // tentacle skirt
  R.tents = [];
  const NT = 5;
  for (let i = 0; i < NT; i++) {
    const a = (i / NT) * TAU + 0.3, d = [Math.sin(a), 0, Math.cos(a)], L = 0.42 + (i % 2) * 0.08;
    const pts = []; for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push([d[0] * (0.05 + t * 0.1), -0.06 - t * L, d[2] * (0.04 + t * 0.1) - t * t * 0.08]); }
    const b = []; for (let k = 0; k < 4; k++) b.push(sk.add(`t${i}_${k}`, k ? b[k - 1] : 0, pts[k]));
    R.tents.push({ pts, b, d, a });
  }
  const B = new Body(R, 0.04);
  B.on(0).ell([0, -0.02, 0], [0.085, 0.1, 0.075]);
  B.on(R.chest).ell([0, 0.1, 0.01], [0.075, 0.09, 0.065]).ell([0, 0.17, -0.005], [0.11, 0.06, 0.07]).ell([0, 0.2, -0.04], [0.07, 0.07, 0.06]);
  B.cone([0, 0.2, 0], [0, 0.28, 0.04], 0.05, 0.05);
  B.on(R.head).k(0.03).ell(add(hc, [0, 0.03, -0.03]), [0.1, 0.095, 0.12], { rot: [0, -0.4, 0] }).ell(add(hc, [0, -0.02, 0.04]), [0.085, 0.06, 0.08]);
  B.ell2(add(hc, [0.045, 0.02, 0.075]), [0.035, 0.03, 0.03], { k: 0.02 });
  B.cone2(add(hc, [0.01, 0.035, 0.105]), add(hc, [0.075, 0.055, 0.07]), 0.012, 0.014, { k: 0.015 });
  B.ell2(add(hc, [0.06, -0.03, 0.05]), [0.03, 0.03, 0.04]);
  B.on(R.jaw).ell(add(hc, [0, -0.075, 0.06]), [0.065, 0.022, 0.06], { k: 0.015 });
  B.sub2(add(hc, [0.047, 0.018, 0.105]), [0.022, 0.02, 0.02], { k: 0.008 });
  B.sub(add(hc, [0, -0.055, 0.11]), [0.06, 0.008, 0.05], { k: 0.006 });
  B.on(R.chest).cone([0, -0.04, -0.07], [0, 0.2, -0.09], 0.012, 0.016, { k: 0.02 });

  const geos = lods.map((lod) => {
    const g = new Geo(6000), sg = (n, m = 4) => Math.max(m, Math.round(n * (lod ? 0.5 : 1)));
    g.kind(K.SKIN);
    B.mesh(g, { h: lod ? 0.022 : 0.011, soft: 0.02, aoDist: 0.08, attr: (pen, p, n, ao) => {
      const q = sub(p, hc), mouth = gauss(q[1], -0.055, 0.012) * smooth(0.05, 0.08, q[2]) * smooth(0.07, 0.05, Math.abs(q[0]));
      pen.c = [smooth(0.1, 0.8, n[2]) * 0.8, smooth(0.3, 0.45, p[1]) * 0.5, mouth, 1]; pen.e = [ao, 0, 0, 0]; } });
    // horns
    g.sym(() => {
      g.kind(K.KERATIN); g.bone(R.head); g.pen.c = [0, 0, 0, 0.6];
      const h0 = add(hc, [0.05, 0.08, 0.02]);
      g.tube([h0, add(h0, [0.03, 0.06, -0.01]), add(h0, [0.04, 0.12, -0.05])], 0.02, 0.002, { seg: sg(8), rings: sg(8), uv: (u, v) => [u, v] });
      if (!lod) { const h1 = add(hc, [0.085, 0.04, -0.03]); g.tube([h1, add(h1, [0.04, 0.03, -0.03]), add(h1, [0.06, 0.05, -0.07])], 0.012, 0.002, { seg: 6, rings: 5, uv: (u, v) => [u, v] }); }
      eye(g, R.head, add(hc, [0.046, 0.018, 0.088]), 0.021, norm([0.35, 0, 1]), { sub: 0, seg: sg(14, 8) });
      // teeth
      if (!lod) for (let i = 0; i < 6; i++) {
        const a = 0.1 + i * 0.2 + (i % 2) * 0.04, x = Math.sin(a) * 0.058, z = 0.06 + Math.cos(a) * 0.058;
        g.kind(K.KERATIN); g.pen.c = [1, 0, 0, 0];
        g.bone(R.head); const tl = [0.016, 0.03, 0.014, 0.022, 0.012, 0.018][i]; g.tube([add(hc, [x, -0.045, z]), add(hc, [x, -0.045 - tl, z + 0.002])], 0.0045, 0.0005, { seg: 4, rings: 1, round: false });
        g.bone(R.jaw); g.tube([add(hc, [x * 0.95, -0.068, z - 0.004]), add(hc, [x * 0.95, -0.052, z - 0.002])], 0.004, 0.0005, { seg: 4, rings: 1, round: false });
      }
      // fin ears
      const e0 = add(hc, [0.09, 0.0, -0.01]);
      fin(g, (u) => add(e0, [0, (u - 0.5) * 0.07, 0]), (u) => add(e0, [0.08 + 0.03 * Math.sin(u * PI), (u - 0.4) * 0.16, -0.1]), sg(8), sg(3, 1), { skin: rigid(R.head), rays: 6 });
      // arms
      const S = sk.bind[R.arm], E = sk.bind[R.fore], Wr = sk.bind[R.hand];
      g.kind(K.SKIN);
      g.loft([[...add(S, [-0.04, 0, 0]), 0.035, 0.035], [...S, 0.032, 0.032], [...mix3(S, E, 0.5), 0.022, 0.022], [...E, 0.02, 0.02], [...mix3(E, Wr, 0.3), 0.02, 0.018], [...Wr, 0.013, 0.011]], {
        seg: sg(10, 5), rings: sg(18, 8), attr: (pen, t) => { chainSkin(pen, t, [[0.05, R.chest], [0.25, R.arm], [0.52, R.arm], [0.68, R.fore]]); pen.c = [0.3, 0, 0, 1]; pen.e = [1, 0, 0, 0]; } });
      const fd = norm(sub(Wr, E)), side = norm(cross(fd, [0, 1, 0])), up = cross(side, fd);
      g.bone(R.hand); g.pen.c = [0.4, 0, 0, 1];
      g.blob(mad(Wr, fd, 0.025), [0.026, 0.035, 0.012], { axes: [side, fd, up], seg: sg(8, 5), rings: sg(6, 4) });
      const tips = [];
      for (let i = 0; i < 4; i++) {
        const s = (i - 1.5) / 1.5, b0 = mad(mad(Wr, fd, 0.05), side, s * 0.02), d = norm(mad(fd, side, s * 0.45)), L = 0.13 - Math.abs(s) * 0.03;
        const p1 = mad(mad(b0, d, L * 0.4), up, 0.012), p2 = mad(mad(b0, d, L * 0.75), up, -0.005), p3 = mad(mad(b0, d, L), up, -0.04);
        tips.push([b0, p1]);
        g.tube([b0, p1, p2, p3], (t) => 0.0075 * (1 - t * 0.7) * (1 + 0.3 * gauss(t, 0.35, 0.06) + 0.3 * gauss(t, 0.68, 0.06)), 0, { seg: lod ? 3 : 5, rings: lod ? 3 : 10, capStart: 0 });
      }
      if (!lod) for (let i = 0; i < 3; i++) fin(g, (u) => mix3(tips[i][0], tips[i + 1][0], u), (u) => mix3(mix3(tips[i][0], tips[i][1], 0.9 - 0.4 * Math.sin(u * PI)), mix3(tips[i + 1][0], tips[i + 1][1], 0.9 - 0.4 * Math.sin(u * PI)), u), 3, 2, { skin: rigid(R.hand), rays: 3, flutter: 0 });
      // forearm frill
      fin(g, (u) => mix3(E, Wr, u * 0.8), (u) => add(mix3(E, Wr, u * 0.8), [0.04 * Math.sin(u * PI + 0.3), 0.03, -0.05]), sg(6, 3), 2, { skin: rigid(R.fore), rays: 6 });
    }, sk.map);
    // dorsal crest
    fin(g, (u) => [0, lerp(0.25, -0.06, u), -0.07], (u) => [0, lerp(0.24, -0.1, u), -0.1 - 0.07 * Math.sin(u * PI) ** 0.8], sg(10, 5), 2,
      { skin: (pen, u, v, p) => chainSkin(pen, p[1], [[0, 0], [0.12, R.chest], [0.22, R.chest], [0.3, R.head]]), rays: 10 });
    for (const t of R.tents) {
      g.kind(K.SKIN);
      const st = [[0, 0], ...t.b.map((b, k) => [(k + 0.5) / 4, b])];
      g.tube([add(t.pts[0], [0, 0.05, 0]), ...t.pts], (u) => lerp(0.035, 0.004, u ** 0.8), 0, { seg: sg(8, 5), rings: sg(18, 8), capStart: 0, attr: (pen, u, th) => { chainSkin(pen, u * 1.2 - 0.2, st); pen.c = [smooth(0, 1, -Math.sin(th)) * 0.6, 0.3 * u, 0, 1]; pen.e = [1, 0, 0, 0]; } });
    }
    return g;
  });
  return { rig: R, skel: sk, geos, radius: 0.8, poser: () => new GrindylowPoser(R), state: () => ({ t: 0, swim: 0, grab: 0, jaw: 0.3 }) };
}
class GrindylowPoser {
  constructor(R) { this.R = R; this.pose = new Pose(R.skel); this.morph = [0, 0]; }
  solve(st) {
    const P = this.pose, R = this.R, t = st.t || 0, sw = st.swim || 0, gr = st.grab || 0; P.reset();
    const lean = lerp(0.35, 1.2, sw) * (1 - gr * 0.3);
    P.rot(0, qEuler(0, lean, Math.sin(t * 1.3) * 0.1));
    P.rot(R.chest, qEuler(Math.sin(t * 2) * 0.1, 0.15, 0));
    P.rot(R.head, qEuler((st.lookYaw || 0) + Math.sin(t * 0.9) * 0.2, -lean * 0.8 - 0.1, Math.sin(t * 1.7) * 0.1));
    P.rot(R.jaw, qEuler(0, (st.jaw || 0) * (0.25 + 0.15 * Math.sin(t * 9)), 0));
    for (let s = 0; s < 2; s++) {
      const sx = s ? -1 : 1, w = Math.sin(t * 3 + s * 2);
      // reach forward when grabbing, trail when swimming
      P.rot(R.arm + s, qEuler(sx * (-0.3 * gr + 0.3 * w * 0.5), -0.9 * gr - 0.3 * (1 - sw) + 0.5 * sw * (1 - gr) + w * 0.15, sx * (0.2 + w * 0.1)));
      P.rot(R.fore + s, qEuler(sx * -0.2 * gr, -0.3 + w * 0.2 + 0.3 * gr, 0));
      P.rot(R.hand + s, qEuler(0, Math.sin(t * 8 + s) * 0.3 * gr, 0));
    }
    R.tents.forEach((T, i) => T.b.forEach((b, k) => {
      const ph = t * (2.5 + sw * 3) - k * 0.9 + i * 1.3, a = (0.18 + k * 0.06) * (1 - sw * 0.4);
      const spread = k === 0 ? lerp(-0.35, 0.1, sw) + Math.sin(t * 2.5) * 0.15 : 0.1;
      const ax = [T.d[2], 0, -T.d[0]];
      P.rot(b, qMul(qAxis(ax[0], 0, ax[2], spread + Math.sin(ph) * a), qAxis(T.d[0], 0, T.d[2], Math.cos(ph * 0.8) * a)));
    }));
    return P.evaluate();
  }
}
export const grindylowLook = (R) => ({ dorsal: jitterCol('#4e6a44', R, 0.15), ventral: '#8e9a70', accent: '#3a5040', dark: '#1e2a1c', darkAmt: 0.7, scale: 8, pattern: 1, style: 2, p0: [40, 0.25, 0.4, 0], p1: [10, 0.4, 0.6, 0.8],
  x3: '#5a6a48', x4: '#c8c0a0', pale: '#9aa080', keratin: '#4a4434', tip: 0.6, iris: '#d8d070', pupil: 0.3, pupilShape: 1, eyeGlow: 0.6, rough: 0.35, sheen: 0.3, trans: 0.3, d0: [0, 0, 0.01, 0], d1: [0.01, 0.2, 3, R() * 9], seed: R() * 9 });

// ------------------------------------------------------------------ merfolk
// Bind pose upright with the waist at the origin; the tail hangs down -Y.
export function buildMerfolk(lods = [0, 1], v = 'guard') {
  const fem = v === 'fem' ? 1 : 0, sk = new Skeleton(), R = { skel: sk, legs: [], height: 1 };
  R.root = sk.add('root', null, [0, 0, 0]);
  const H = (R.H = humanRig(sk, { at: [0, 0, 0], s: 1.1, fem, bulk: fem ? 1 : 1.12, gaunt: 0.5, parent: 0, armDrop: 1.1 }));
  const s = H.s, TL = 1.55, NT = 7;
  R.tail = []; for (let i = 0; i < NT; i++) R.tail.push(sk.add('tail' + i, i ? R.tail[i - 1] : 0, [0, -0.05 - (i * TL) / NT, 0]));
  R.hair = []; for (let i = 0; i < 3; i++) R.hair.push(sk.add('hair' + i, i ? R.hair[i - 1] : H.B.head, add(H.J.hc, [0, -0.05 - i * 0.2, -0.1 - i * 0.03])));
  const spear = !fem;
  if (spear) R.spear = sk.add('spear', H.B.hand + 1, [-H.J.wr[0], H.J.wr[1], H.J.wr[2]]);
  const tstops = [[-0.08, 0], ...R.tail.map((b, i) => [(i + 0.5) / NT, b])];
  const tskin = (pen, y) => chainSkin(pen, (-y - 0.05) / TL, tstops);
  const rw = curve([[0, 0.15], [0.12, 0.185], [0.3, 0.165], [0.55, 0.115], [0.8, 0.065], [1, 0.04]]);
  const rd = curve([[0, 0.108], [0.12, 0.135], [0.3, 0.13], [0.55, 0.1], [0.8, 0.06], [1, 0.035]]);

  const geos = lods.map((lod) => {
    const g = new Geo(14000), rnd = rng('mer' + v), sg = (n, m = 4) => Math.max(m, Math.round(n * (lod ? 0.5 : 1)));
    const paint = (pen, part, p, n, I) => {
      if (part === 'eye') return;
      const back = smooth(0.2, -0.7, n[2]);
      pen.c = [smooth(0, 0.8, n[2]) * 0.7, back * 0.8, (I.eye || 0) * 0.5 + (I.mouth || 0) * 0.7, part === 'head' ? 0.15 : 0.6];
      if (part === 'torso') { const gill = gauss(Math.abs(I.q[0]), 0.13, 0.03) * gauss(I.q[1], 0.22, 0.06) * (0.5 + 0.5 * Math.sin(I.q[1] * 160)); pen.c[2] = Math.max(pen.c[2], gill); }
      if (part === 'arm') pen.c = [0.3, 0.4 * (1 - I.t), 0, 0.6];
      if (part === 'hand') pen.c = [0.2, 0.5, 0, 0.5];
      if (part === 'ear') pen.c = [0, 0.8, 0, 0.5];
    };
    H.headWrap = null;
    buildHead(g, H, { kind: K.SKIN, paint, lod, finEars: true, eyeR: 0.0135, nose: 0.8 });
    buildTorso(g, H, { kind: K.SKIN, paint, lod, muscle: !fem, y0: -0.08 });
    buildArms(g, H, { kind: K.SKIN, paint, lod, fingers: 1.25, splay: 0.14, curl: spear ? 0.9 : 0.3 });
    // tail
    g.kind(K.SCALE);
    const keys = [[0, 0.1, 0.004, 0.125 * s * (fem ? 0.86 : 1.08), 0.092 * s]];
    for (let i = 0; i <= 10; i++) { const t = i / 10; keys.push([0, -0.02 - t * TL, -0.01 * Math.sin(t * PI), rw(t) * s * (fem && t < 0.3 ? 1.03 : 1), rd(t) * s]); }
    g.loft(keys, { seg: sg(24, 10), rings: sg(40, 16), side: [1, 0, 0], fixedSide: true, capEnd: 0.03, uv: (u, w) => [u * 3, w * 6],
      attr: (pen, t, th, p, n) => { if (p[1] > 0) H.skinY(pen, p[1]); else tskin(pen, p[1]); pen.c = [smooth(0.3, -0.5, -n[2]) * 0.8, gauss(n[2], 0, 0.3) * 0.5, 0, 1]; pen.e = [1, 0, 0, 0]; pen.param = 3.5; } });
    // fluke (horizontal, like a dolphin's)
    const y0 = -0.02 - TL + 0.04, last = rigid(R.tail[NT - 1]);
    fin(g, (u) => [(u * 2 - 1) * 0.04, y0, 0], (u) => { const x = u * 2 - 1, ax = Math.abs(x); return [x * 0.55, y0 - 0.26 - 0.3 * ax ** 1.2 - 0.06 * Math.sin(ax * PI), -0.03 * ax]; }, sg(16, 6), sg(5, 2), { skin: last, rays: 20, flutter: 0.6, c: (u, w) => [0, 0.3, 0.3 * w, 0.4] });
    // dorsal and hip fins
    fin(g, (u) => [0, -0.3 - u * 0.9, -rd(0.2 + u * 0.6) * s * 0.9], (u) => [0, -0.4 - u * 0.95, -rd(0.2 + u * 0.6) * s - 0.13 * Math.sin(u * PI) ** 0.7 - 0.01], sg(12, 5), sg(3, 1), { skin: (pen, u, w, p) => tskin(pen, p[1]), rays: 16 });
    g.sym(() => {
      fin(g, (u) => [rw(0.1 + u * 0.15) * s * 0.95, -0.15 - u * 0.25, 0], (u) => [0.2 * s + 0.14 * Math.sin(u * PI * 0.9 + 0.2), -0.3 - u * 0.4, -0.05], sg(8, 4), sg(3, 1), { skin: (pen, u, w, p) => tskin(pen, p[1]), rays: 8, flutter: 1 });
      const E = H.J.el, Wr = H.J.wr;
      fin(g, (u) => mix3(E, Wr, u * 0.8), (u) => add(mix3(E, Wr, u * 0.8), [0.07 * (1 - u) + 0.01, 0.04 * (1 - u), -0.06 * (1 - u)]), sg(6, 3), 2, { skin: rigid(H.B.fore), rays: 6 });
    }, sk.map);
    // wild hair
    const hc = H.J.hc;
    const hs = (pen, w) => chainSkin(pen, w, [[0.1, H.B.head], [0.35, R.hair[0]], [0.65, R.hair[1]], [0.95, R.hair[2]]]);
    g.kind(K.FUR); g.bone(H.B.head);
    g.patch(sg(20, 10), sg(8, 5), (u, w) => { const a = u * TAU, el = lerp(1.55, -0.5 + 1.0 * smooth(0.1, 0.9, Math.cos(a)), w); const d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)]; return mad(hc, d, Math.min(0.13 * s, exitOut(H.headField, hc, d, 0.14 * s)) + 0.012 * (1 - w * 0.7)); },
      { wrap: true, inside: hc, attr: (pen) => { pen.c = [0, 0, 0, 0]; pen.e = [1, 1, 0, 0]; } });
    const nl = lod ? 12 : 40;
    for (let i = 0; i < nl; i++) {
      const a = lerp(0.9, TAU - 0.9, (i + rnd()) / nl), sa = Math.sin(a), ca = Math.cos(a), l = rnd.range(0.45, 0.8) * (fem ? 1.2 : 1), wv = rnd() * 6;
      const sp = rnd.range(0.8, 1.3);
      const pts = [add(hc, [sa * 0.06, 0.08, ca * 0.07]), add(hc, [sa * 0.105, 0.0, ca * 0.12 - 0.02]), add(hc, [sa * 0.15 * sp + Math.sin(wv) * 0.03, -l * 0.4, Math.min(ca * 0.12, -0.04) - 0.08]),
        add(hc, [sa * 0.17 * sp + Math.sin(wv + 2) * 0.05, -l * 0.75, -0.15 - rnd() * 0.05]), add(hc, [sa * 0.18 * sp + Math.sin(wv + 4) * 0.06, -l, -0.17 - rnd() * 0.08])];
      if (!lod || i % 2) hairLock(g, pts, lod ? 0.08 : 0.05, { side: [ca, 0, -sa], skin: hs, seed: rnd(), c: [rnd() * 0.6, 0, 0, 0], cross: !lod && i % 2 === 0, segs: lod ? 4 : 7 });
      if (i % 3 === 0) solidLock(g, pts, 0.03, { skin: hs, seg: 5, rings: 8, attr: (pen) => { pen.e = [0.8, 1, 0, 0]; } });
    }
    // pebble ropes
    if (!lod) for (let r = 0; r < 2; r++) {
      const n = 30 + r * 6, pts = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU, fr = Math.max(0, Math.cos(a)), y = 0.47 - fr * fr * (0.1 + r * 0.07);
        const c = H.W(0, y, 0), d = [Math.sin(a), 0, Math.cos(a)], p = mad(c, d, exitOut(H.torsoField, c, d, 0.4) + 0.008);
        pts.push(p);
        if (i < n && i % 2 === 0 && Math.cos(a) > -0.3) { g.solid(col(rnd.pick(['#8a8478', '#6a645a', '#a09888', '#5a6a60'])), 0.4); g.bone(H.B.chest); const k = rnd.range(0.009, 0.014); g.blob(p, [k, k * 1.2, k], { seg: 6, rings: 4 }); }
      }
      g.solid(col('#3a3226')); g.bone(H.B.chest); g.tube(pts, 0.005, 0.005, { seg: 3, rings: n, round: false });
    }
    // weed wrap for the women, a belt for all
    if (fem) {
      g.kind(K.FIN); g.pen.cls = 2;
      g.patch(sg(24, 10), 4, (u, w) => { const a = u * TAU, y = 0.25 + w * 0.11 + Math.sin(a * 2) * 0.01, c = H.W(0, y, 0), d = [Math.sin(a), 0, Math.cos(a)]; return mad(c, d, exitOut(H.torsoField, c, d, 0.4) + 0.01); },
        { wrap: true, inside: (u, w) => H.W(0, 0.3, 0), uv: (u, w) => [u * 30, w], attr: (pen, u, w, p) => { H.skinY(pen, p[1]); pen.c = [0, 1, 0.6, 0]; pen.e = [1, 0, 0, 0]; } });
    }
    g.solid(col('#4a3c2a')); g.bone(0);
    g.loft([[0, -0.01, 0, rw(0) * s * 1.05, rd(0) * s * 1.07], [0, 0.02, 0, rw(0) * s * 1.0, rd(0) * s * 1.03]], { seg: sg(20, 10), rings: 1, side: [1, 0, 0], fixedSide: true });
    if (spear) {
      const w = [-H.J.wr[0], H.J.wr[1] - 0.06, H.J.wr[2]];
      g.solid(col('#4e4232'), 0.2); g.bone(R.spear);
      g.tube([add(w, [0, -1.0, 0]), add(w, [0.01, 0, 0]), add(w, [0, 1.1, 0])], 0.016, 0.014, { seg: sg(6, 4), rings: 4 });
      g.kind(K.KERATIN); g.bone(R.spear); g.pen.c = [0, 0, 0.2, 0.3];
      g.loft([[...add(w, [0, 1.08, 0]), 0.015, 0.012], [...add(w, [0, 1.16, 0]), 0.045, 0.012], [...add(w, [0, 1.4, 0]), 0.002, 0.002]], { seg: 6, rings: 5, side: [1, 0, 0], fixedSide: true, uv: (u, q) => [u, q] });
      if (!lod) for (const k of [-1, 1]) g.tube([add(w, [0, 1.05, 0]), add(w, [k * 0.05, 1.1, 0]), add(w, [k * 0.06, 1.2, 0])], 0.01, 0.002, { seg: 4, rings: 4 });
    }
    return g;
  });
  return { rig: R, skel: sk, geos, radius: 2.2, poser: () => new MerPoser(R), state: () => ({ t: 0, ph: 0, swim: 0, lookYaw: 0, guard: 0 }) };
}
class MerPoser {
  constructor(R) { this.R = R; this.pose = new Pose(R.skel); this.morph = [0, 0]; }
  solve(st) {
    const P = this.pose, R = this.R, H = R.H, b = H.B, t = st.t || 0, sw = st.swim || 0, ph = st.ph || 0, gd = st.guard || 0; P.reset();
    const lean = lerp(0.12, 1.35, sw), amp = lerp(0.5, 1, sw), wave = Math.sin(ph);
    P.rot(0, qEuler(0, lean + wave * 0.04 * amp, 0));
    P.move(0, 0, Math.cos(ph) * 0.04 * sw, 0);
    const ly = st.lookYaw || 0;
    P.rot(b.spine, qEuler(ly * 0.15, -0.12 * sw + wave * 0.04 * amp, 0));
    P.rot(b.chest, qEuler(ly * 0.2, -0.15 * sw, 0));
    P.rot(b.neck, qEuler(ly * 0.3, -0.45 * sw, 0));
    P.rot(b.head, qEuler(ly * 0.35, -0.45 * sw + (st.lookPitch || 0), 0));
    R.tail.forEach((tb, i) => {
      const u = i / (R.tail.length - 1);
      // idle: a lazy S; swimming: a travelling vertical wave
      const idle = (0.12 * Math.sin(i * 0.9 + 0.5) + (i === 0 ? 0.1 : 0)) * (1 - sw);
      P.rot(tb, qEuler(0, idle + Math.sin(ph - i * 0.85) * (0.08 + u * 0.2) * amp, Math.sin(t * 0.7 - i * 0.6) * 0.05 * (1 - sw) - (st.bend || 0) * 0.12));
    });
    R.hair.forEach((hb, i) => P.rot(hb, qEuler(Math.sin(t * 0.8 - i) * 0.12, (i === 0 ? 0.75 * sw + 0.08 : 0.05) + Math.sin(t * 1.1 - i * 1.2) * 0.12, Math.sin(t * 0.6 - i) * 0.1)));
    P.evaluate();
    for (let i = 0; i < 2; i++) {
      const sx = i ? -1 : 1, M = (v) => [v[0] * sx, v[1], v[2]], w = Math.sin(t * 1.6 + i * 1.5);
      const sh = P.xf(b.chest, M(H.J.sh));
      const armed = i === 1 && R.spear !== undefined;
      let h = armed ? mix3([0.27, 0.08, 0.22], [0.2, 0.22, 0.4], gd) : mix3([0.27 + w * 0.03, -0.06 + w * 0.03, 0.1 + w * 0.04], [0.12, 0.15, 0.3], gd);
      h = mix3(h, armed ? [0.25, -0.02, 0.12] : [0.25, -0.1, -0.02 + Math.sin(ph) * 0.03], sw);
      const { mid, end } = ik2(sh, P.xf(b.chest, H.W(h[0] * sx, h[1], h[2])), H.l1, H.l2, qRot(P.getQ(b.chest), norm([sx * 0.3, -0.5, -1])));
      const q2 = qFromTo(M(H.foreDir), norm(sub(end, mid)));
      P.place(b.arm + i, sh, qFromTo(M(H.armDir), norm(sub(mid, sh)))); P.place(b.fore + i, mid, q2); P.place(b.hand + i, end, q2);
      if (armed) {
        const q = qMul(P.getQ(b.chest), qEuler(-0.2 * gd, 1.1 * gd * (1 - sw) + 0.05, 0.06));
        P.place(R.spear, sub(add(end, qRot(q2, mul(M(H.foreDir), 0.06))), qRot(q, [0, -0.06, 0])), q);
      }
    }
    return P;
  }
}
export function merfolkLook(R) {
  const hair = R.pick(['#34482c', '#3c4a2c', '#2e4234', '#3c3446', '#2c4036']);
  return { dorsal: jitterCol('#7a8078', R, 0.1), ventral: '#a0a49c', accent: '#5e6a62', dark: '#2a302c', darkAmt: 0.35, scale: 6, g2: [0, 0, 1, 0], pattern: 0.7, style: 4, p0: [9, 0.25, 0, 0.45], p1: [8, 0.5, 0.6, 0.6],
    x1: hair, x2: jitterCol(hair, R, 0.3), x3: '#6e7a74', pale: '#b8bcb4', keratin: '#8a8a80', tip: 0.2, iris: '#d8b020', pupil: 0.3, pupilShape: 1, eyeGlow: 0.5, rough: 0.4, sheen: 0.3, trans: 0.3,
    d0: [0, 0, 0.05, 0], d1: [0.01, 0.8, 1.2, R() * 9], seed: R() * 9 };
}
