// SDF beast heads. Local frame: origin at skull centre, +Z forward, +Y up, skull half-width ~0.5.
import { lerp, add, mul, cross, norm, ortho } from './util.js';
import { teeth, eye } from './critters.js';

/** Carved eye: socket cut into the SDF, crisp parametric ball and lids. */
export function sEye(s, c, r, out, o = {}) {
  const N = norm(out), U = ortho(o.up || [0, 1, 0], N), S = cross(U, N);
  const roll = o.roll || 0, cr = Math.cos(roll), sr = Math.sin(roll);
  const S2 = add(mul(S, cr), mul(U, sr)), U2 = add(mul(U, cr), mul(S, -sr));
  const w = o.w ?? 1.3, h = o.open ?? 0.85, axes = [S2, U2, N];
  const P = (x, y, z) => [0, 1, 2].map((i) => c[i] + (S2[i] * x + U2[i] * y + N[i] * z) * r);
  // snap to the surface
  const q = o.snap === false ? c : s.hit(P(0, 0, 6), mul(N, -1), r * 12);
  const Q = (x, y, z) => [0, 1, 2].map((i) => q[i] + (S2[i] * x + U2[i] * y + N[i] * z) * r);
  s.ell(Q(0, 0.05, 0.6), [r * w * 1.2, r * h * 1.3, r * 1.1], { axes, sub: 1, k: r * 0.5 });
  s.paint(Q(0, 0.1, 0), r * 2.2, { ao: 0.72 });
  s.mesh((b, lod) => eye(b, Q(0, -0.05, -0.3), r, N, { up: U2, slit: o.slit, open: h, w, round: o.round, seg: lod ? 6 : 8, lidK: o.lid }), 1);
  return q;
}

/** Generic muzzled head. */
export function sMaw(s, o = {}) {
  const W = o.W ?? 0.5, H = o.H ?? 0.45, D = o.D ?? 0.55, L = o.len ?? 1.1;
  const mw = o.mw ?? 0.27, mh = o.mh ?? 0.22, tp = o.taper ?? 0.85, drop = o.drop ?? 0.12, sq = o.sq ?? 0.5;
  const gape = o.gape ?? 0.3, k0 = s.k; s.k = 0.08;
  const my = (t) => (o.my ?? -H * 0.25) - drop * t, z0 = D * 0.45, SL = L - z0, mz = (t) => z0 + SL * t;
  const lipY = (t) => my(t) - mh * lerp(1.1, tp, t) * 0.85;
  // cranium
  s.ell([0, 0.02, 0], [W, H, D], { sq: sq * 0.6, k: 0.05 });
  s.ell([0, -H * 0.35, -D * 0.35], [W * 0.8, H * 0.8, D * 0.7], { k: 0.1 });
  const ck = o.cheek ?? 1;
  s.both((m) => {
    s.ell([m * W * 0.6, -H * 0.32, D * 0.05], [W * 0.42 * ck, H * 0.55, D * 0.62], { k: 0.08 });
    s.cone([m * W * 0.8, -H * 0.02, -D * 0.1], [m * W * 0.55, -H * 0.1, D * 0.7], W * 0.16, W * 0.13, { k: 0.06 });
  });
  // muzzle
  const endZ = L - Math.min(mw, mh) * tp;
  s.sweepE([[0, my(0) + 0.02, mz(-0.15), mw * 1.25, mh * 1.25], [0, my(0.4), mz(0.4), mw * lerp(1.05, tp, 0.3), mh * lerp(1.05, tp, 0.3)], [0, my(1), endZ, mw * tp, mh * tp]], { sq, k: 0.1, n: 6 });
  const stop = o.stop ?? 0.5;
  s.cone([0, H * 0.4, D * 0.4], [0, my(0.5) + mh * 0.4, mz(lerp(0.8, 0.35, stop))], W * 0.45, mw * 0.62, { k: 0.1, flat: [1, 0.8], side: [1, 0, 0] });
  const jw = o.jowl ?? 0.5;
  if (jw > 0) s.both((m) => s.ell([m * mw * tp * 0.55, my(0.85) - mh * tp * 0.4, L - SL * 0.25 - 0.03], [mw * tp * (0.45 + 0.3 * jw), mh * tp * (0.5 + 0.35 * jw), SL * (0.2 + 0.1 * jw) + 0.04], { k: 0.05 }));
  s.both((m) => s.tube([[m * W * 0.6, lipY(0) + 0.04, mz(-0.15), 0.1], [m * mw * 0.82, lipY(0.4) + 0.07, mz(0.4), 0.075], [m * mw * tp * 0.68, lipY(0.9) + 0.07, endZ, 0.065]], { k: 0.06, n: 5 }));
  // nose
  const nr = (o.nose ?? 1) * mw * tp, ny = my(1) + mh * tp * 0.5, nz = L - nr * 0.1;
  if (nr > 0) {
    s.ell([0, ny, nz - nr * 0.3], [nr * 0.75, nr * 0.48, nr * 0.5], { k: 0.04, sq: 0.5 });
    s.both((m) => { s.ell([m * nr * 0.36, ny - nr * 0.1, nz + nr * 0.2], [nr * 0.19, nr * 0.15, nr * 0.22], { sub: 1, k: 0.02 }); s.paint([m * nr * 0.36, ny - nr * 0.1, nz + nr * 0.1], nr * 0.32, { ao: 0.3 }); });
  }
  // brows
  const an = o.angry ?? 0.3, bk = o.brow ?? 1, er = o.eyeR ?? 0.09;
  const ex = o.eyeX ?? W * 0.56, ey = o.eyeY ?? H * 0.22, ez = o.eyeZ ?? D * 0.74;
  if (bk > 0) s.both((m) => s.tube([[m * ex * 0.3, ey + er * (1.3 - an * 1.6), ez + er * 0.9, er * 0.6 * bk], [m * ex * 0.95, ey + er * 1.25, ez + er * 0.45, er * 0.85 * bk], [m * (ex + er * 1.5), ey + er * (1.1 + an), ez - er * 1.0, er * 0.6 * bk]], { k: 0.06, n: 5 }));
  if (bk > 0.5) s.cone([0, ey + er * 2.4, ez + 0.03], [0, ey + er * 0.7, ez + er * 1.7], 0.025, 0.02, { sub: 1, k: 0.04 });
  // mouth
  const closed = gape <= 0.02;
  const hinge = [0, lipY(0) + (closed ? 0.07 : 0), mz(o.hinge ?? -0.05)], jl = (L - hinge[2]) * (o.jawL ?? 0.92);
  if (gape > 0.02) {
    s.box([0, lipY(0.6) - 0.3, mz(0.75)], [W * 1.5, 0.3, SL * 0.72], { sub: 1, k: 0.03, r: 0.05, rot: [Math.atan2(drop, SL), 0, 0] });
    s.ell([0, lipY(0.55), mz(0.55)], [mw * 0.6, 0.08, SL * 0.42], { sub: 1, k: 0.03 });
  }
  const gz = o.gaze ?? 0.5;
  s.both((m) => sEye(s, [m * ex, ey, ez], er, [m * (1.15 - gz), 0.05, 0.4 + gz], { roll: m * an, slit: o.slit, open: o.open, w: o.eyeW }));
  if (o.snarl) for (let i = 0; i < 3; i++) { const t = 0.3 + i * 0.13; s.both((m) => s.tube([0.2, 0.7, 1.2].map((a) => { const d = [m * Math.cos(a), Math.sin(a), 0], c = [0, my(t), mz(t) + a * 0.05], p = s.hit(add(c, mul(d, 0.8)), mul(d, -1), 0.8); return [...p, 0.03 * o.snarl]; }), { k: 0.03, n: 4 })); }
  // lower jaw
  const jh = (o.jaw ?? 1) * mh * 0.7, tn = o.teeth ?? (gape > 0.1 ? 4 : 0), tl = o.toothL ?? Math.min(0.13, mh * 0.6);
  const fang = (lod) => (o.fangs === false ? undefined : lod ? 0 : 0.3);
  s.push(hinge, { rot: [gape + Math.atan2(lipY(0) - lipY(1), SL), 0, 0] });
  s.group({ k: closed ? 0.05 : 0.04, ik: 0.06 }, () => {
    s.both((m) => s.tube([[m * W * 0.5, 0.0, -0.12, 0.13], [m * mw * 0.78, -jh * 0.75, jl * 0.3, jh], [m * mw * tp * 0.5, -jh * 0.8, jl * 0.8, jh * 0.72]], { n: 5 }));
    s.sweepE([[0, -jh * 0.85, jl * 0.15, mw * 0.95, jh], [0, -jh * 0.85, jl * 0.6, mw * 0.82 * lerp(1, tp, 0.5), jh * 0.82], [0, -jh * 0.85, jl - jh * 0.7, mw * tp * 0.74, jh * (0.82 + (o.chin || 0))]], { sq: 0.4, n: 5 });
    if (gape > 0.1) s.ell([0, 0.02, jl * 0.55], [mw * 0.5, jh * 0.7, jl * 0.36], { sub: 1, k: 0.03 });
  });
  if (o.tongue && gape > 0.1) { const e = o.tongue * jl; s.sweepE([[0, -jh * 0.6, jl * 0.2, mw * 0.5, jh * 0.45], [0, -jh * 0.3, jl * 0.7, mw * 0.48, jh * 0.4], [0, -jh * 0.2, jl + e * 0.4, mw * 0.42, jh * 0.36], [0, -jh * 0.5 - e * 0.5, jl + e * 0.8, mw * 0.28, jh * 0.28]], { k: 0.03, n: 7 }); }
  if (tn) s.mesh((b, lod) => { for (const m of [-1, 1]) teeth(b, [[m * mw * tp * 0.3, -jh * 0.35, jl * 0.92], [m * mw * tp * 0.6, -jh * 0.35, jl * 0.8], [m * mw * 0.7, -jh * 0.35, jl * 0.55], [m * mw * 0.78, -jh * 0.35, jl * 0.35]].slice(lod ? 1 : 0), lod ? 1 : Math.max(2, tn - 1), [m * 0.1, 1, 0], tl * 0.8, tl * 0.3, { fang: fang(lod), taper: 0.7 }); }, 1);
  if (o.onJaw) o.onJaw(s, jl, jh);
  s.pop();
  if (gape <= 0.02) s.both((m) => {
    const K = [0.1, 0.35, 0.6, 0.85].map((t) => { const y = lipY(t) - 0.03, z = mz(t), p = s.hit([m * 1.2, y, z], [-m, 0, 0], 1.2); return [p[0], y, z, 0.03]; });
    const f = s.hit([0, lipY(1) - 0.03, L + 0.6], [0, 0, -1], 1.2); K.push([0, f[1], f[2], 0.025]);
    s.tube(K, { sub: 1, k: 0.025, n: 8 });
    for (const p of K) s.paint(p, 0.09, { ao: 0.55 });
  });
  if (gape > 0.1) {
    s.ell([0, hinge[1] - gape * jl * 0.22 - 0.03, hinge[2] + jl * 0.02], [mw * 0.9, mh * 0.7 + gape * jl * 0.3, jl * 0.3], { k: 0.05 });
    s.paint([0, hinge[1] - gape * jl * 0.25, hinge[2] + jl * 0.35], Math.max(mw * 1.5, jl * 0.45), { ao: 0.35 });
  }
  if (tn) s.mesh((b, lod) => { for (const m of [-1, 1]) teeth(b, [[m * mw * tp * 0.35, lipY(0.95) + 0.02, L - 0.08], [m * mw * tp * 0.7, lipY(0.85) + 0.02, mz(0.82)], [m * mw * 0.8, lipY(0.6) + 0.02, mz(0.6)], [m * mw * 0.88, lipY(0.35) + 0.02, mz(0.35)]].slice(lod ? 1 : 0), lod ? 1 : tn, [m * 0.12, -1, 0.05], tl, tl * 0.32, { fang: fang(lod), taper: 0.7, bend: [0, 0, -0.12] }); }, 1);
  s.k = k0;
  return { my, mz, lipY, hinge, mw, mh, L, W, H, D, jl };
}

/** SDF paw; c on the ground under the wrist. */
export function sPaw(s, c, fwd, r, o = {}) {
  const F = norm(fwd), U = ortho(o.up || [0, 1, 0], F), S = cross(U, F), n = o.n || 4;
  const P = (f, x, u) => [0, 1, 2].map((i) => c[i] + (F[i] * f + S[i] * x + U[i] * u) * r);
  const L = o.len ?? 1, curl = o.curl || 0, tips = [];
  s.group({ k: r * 0.5, ik: r * 0.15 }, () => {
    s.ell(P(-0.1, 0, 0.5), [r * 0.95, r * 0.6, r * 1.0], { axes: [S, U, F], k: r * 0.3 });
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - 0.5, x = t * 1.4, l = L * (1 - Math.abs(t) * 0.45), tr = r * 0.4 * (4 / n) ** 0.6;
      const tip = P(0.45 + l * 0.75, x * 1.2, 0.32 - curl);
      s.tube([[...P(0.1, x * 0.8, 0.5), tr], [...P(0.45 + l * 0.4, x * 1.08, 0.5 - curl * 0.3), tr], [...tip, tr * 0.85]], { n: 3, k: r * 0.08 });
      tips.push([tip, x]);
    }
  });
  if (o.claw !== 0) s.mesh((b) => { const cl = (o.claw ?? 0.45); for (const [tip, x] of tips) { const e = [0, 1, 2].map((i) => tip[i] + (F[i] * cl + U[i] * -cl * 0.55 + S[i] * x * 0.1) * r); b.sweep([[...add(tip, mul(U, r * 0.1)), r * 0.18], [...add(lerp3(tip, e, 0.55), mul(U, r * 0.14)), r * 0.13], [...e, r * 0.02]], { linear: true, seg: 4 }); } }, 0);
}
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function sHoof(s, c, fwd, r) {
  const F = norm(fwd), U = [0, 1, 0], S = cross(U, F);
  s.group({ k: r * 0.3, ik: 0 }, () => { for (const m of [-1, 1]) { const o = add(c, mul(S, m * r * 0.45)); s.cone(add(o, [0, r * 1.2, 0]), add(add(o, mul(F, r * 0.45)), [0, r * 0.45, 0]), r * 0.5, r * 0.62); } });
}
/** SDF ear: flattened cone with a hollow. */
export function sEar(s, a, tip, w, face, o = {}) {
  const d = [tip[0] - a[0], tip[1] - a[1], tip[2] - a[2]], T = norm(d), S = norm(cross(T, face)), N = cross(S, T), th = o.th ?? 0.4;
  const mid = lerp3(a, tip, o.round ? 0.5 : 0.4);
  s.group({ k: w * 0.4, ik: w * 0.3 }, () => {
    if (o.round) s.ell(mid, [w, Math.hypot(...d) * 0.6, w * th], { axes: [S, T, N] });
    else s.sweepE([[...a, w * 0.8, w * th], [...mid, w, w * th], [...tip, w * 0.12, w * 0.1]], { side: S, n: 5 });
    s.ell(add(mid, mul(N, w * th * 0.9)), [w * 0.6, Math.hypot(...d) * 0.36, w * th * 0.8], { axes: [S, T, N], sub: 1, k: w * 0.15 });
  });
  s.paint(add(mid, mul(N, w * 0.2)), w * 0.8, { ao: 0.55 });
}
