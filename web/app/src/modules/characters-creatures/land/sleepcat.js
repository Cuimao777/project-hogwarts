// Marmalade, curled asleep on a cushion. One sculpt with a baked tabby coat and shell fur.
import { Geo, K } from '../core/geo.js';
import { Skeleton, Pose, qEuler, qAxis } from '../core/rig.js';
import { Sculpt } from '../core/sdf.js';
import { ear } from './body.js';
import { add, sub, mul, mad, norm, mix3, cross, dot, dist, len, ortho, lerp, smooth, gauss, sat, clamp, rng, spline, fbm3, noise3, TAU, PI } from '../core/util.js';

const BODY = 0, HEAD = 1, PAW = 2, TAIL = 3, HAUNCH = 4, LEG = 5;

/** Nearest point on a sampled polyline. */
function track(keys, n = 24) {
  const pts = []; let L = 0; const acc = [0];
  for (let i = 0; i <= n; i++) { pts.push(spline(keys, i / n)); if (i) { L += dist(pts[i], pts[i - 1]); acc.push(L); } }
  const T = pts.map((_, i) => norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])));
  return {
    pts, L,
    near(p) {
      let bi = 0, bd = 1e9, bt = 0;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
        const t = sat(((p[0] - a[0]) * bx + (p[1] - a[1]) * by + (p[2] - a[2]) * bz) / (bx * bx + by * by + bz * bz));
        const d = (p[0] - a[0] - bx * t) ** 2 + (p[1] - a[1] - by * t) ** 2 + (p[2] - a[2] - bz * t) ** 2;
        if (d < bd) { bd = d; bi = i; bt = t; }
      }
      const c = mix3(pts[bi], pts[bi + 1], bt);
      return { s: lerp(acc[bi], acc[bi + 1], bt), c, T: norm(mix3(T[bi], T[bi + 1], bt)), d: Math.sqrt(bd) };
    },
  };
}

const HEADF = (() => {
  const hc = [0.07, 0.077, 0.098], yaw = -0.3, tilt = 0.2, nod = 0.14;
  const F = norm([Math.sin(yaw), -nod, Math.cos(yaw)]);
  const X0 = norm(cross([0, 1, 0], F)), Y0 = cross(F, X0);
  const X = norm(add(mul(X0, Math.cos(tilt)), mul(Y0, Math.sin(tilt))));
  return { hc, X, Y: cross(F, X), F, k: 1.25 };
})();
/** Head frame for the facial detail drawn in the shader. */
export const CAT_FACE = { g0: [...HEADF.hc, 1 / HEADF.k], g1: [...HEADF.X, 0], g2: [...HEADF.Y, 0] };

export function buildCurledCat(lods = [0, 1]) {
  const sk = new Skeleton();
  const R = { skel: sk, height: 0.1, legs: [] };

  // ---- layout. The spine runs from the shoulders (+X) round the back to the rump (-X).
  const spine = [[0.1, 0.064, 0.035, 0.048], [0.115, 0.072, -0.01, 0.058], [0.1, 0.076, -0.055, 0.064], [0.055, 0.078, -0.085, 0.066], [0.0, 0.08, -0.092, 0.064], [-0.055, 0.084, -0.082, 0.066], [-0.095, 0.082, -0.05, 0.066], [-0.112, 0.072, -0.01, 0.056]];
  const { hc, X, Y, F, k } = HEADF, axes = [X, Y, F];
  const Ld = (x, y, z) => norm([X[0] * x + Y[0] * y + F[0] * z, X[1] * x + Y[1] * y + F[1] * z, X[2] * x + Y[2] * y + F[2] * z]);
  const P = (x, y, z) => { x *= k; y *= k; z *= k; return [hc[0] + X[0] * x + Y[0] * y + F[0] * z, hc[1] + X[1] * x + Y[1] * y + F[1] * z, hc[2] + X[2] * x + Y[2] * y + F[2] * z]; };
  const S3 = (a, b, c) => [a * k, b * k, c * k];
  const toL = (p) => { const d = sub(p, hc); return [dot(d, X) / k, dot(d, Y) / k, dot(d, F) / k]; };
  // ground-plane frame under the head
  const gF = norm([F[0], 0, F[2]]), gX = [gF[2], 0, -gF[0]];
  const G0 = (x, y, z) => [hc[0] + gX[0] * x + gF[0] * z, y, hc[2] + gX[2] * x + gF[2] * z];

  R.root = sk.add('root', null, [0, 0, 0]);
  R.ribs = sk.add('ribs', 0, [0.06, 0.0, -0.07]);
  R.head = sk.add('head', 0, P(0, -0.02, -0.03));
  R.ear = sk.pair('ear', 'head', [0.03, 0, 0]);
  sk.bind[R.ear] = P(0.03, 0.028, -0.012); sk.bind[R.ear + 1] = P(-0.03, 0.028, -0.012);
  const tailK = [[-0.12, 0.06, 0.0, 0.024], [-0.145, 0.04, 0.035, 0.026], [-0.14, 0.03, 0.075, 0.027], [-0.115, 0.028, 0.105, 0.027], [-0.08, 0.028, 0.122, 0.026], [-0.045, 0.029, 0.13, 0.024], [-0.018, 0.031, 0.128, 0.02], [0.0, 0.034, 0.118, 0.013]];
  R.tail = sk.add('tail', 0, tailK[2].slice(0, 3));
  R.tip = sk.add('tip', 'tail', tailK[5].slice(0, 3));

  const S = new Sculpt();
  const on = (tag, bone, kk) => { S.tag = tag; S.bone = bone; if (kk !== undefined) S.k = kk; return S; };

  // ---- torso
  on(BODY, R.ribs, 0.03);
  S.chain(spine.slice(0, 6), { n: 16 });
  S.ell([0.075, 0.07, -0.06], [0.07, 0.068, 0.085], { dir: [-0.8, 0, -0.6] });           // ribcage
  S.ell([0.118, 0.104, -0.012], [0.034, 0.034, 0.048], { dir: [0, -0.2, 1], k: 0.03 });  // shoulder blade
  S.ell([0.0, 0.052, -0.005], [0.11, 0.058, 0.095], { k: 0.04 });                            // belly filling the curl
  on(BODY, R.root, 0.03);
  S.chain(spine.slice(4), { n: 10 });
  S.ell([-0.085, 0.082, -0.055], [0.07, 0.072, 0.078], { dir: [-0.6, 0, 0.8] });         // rump
  // ---- haunch: a distinct folded thigh lying over the flank
  on(HAUNCH, R.root, 0.016);
  const hip = [-0.105, 0.095, -0.035], knee = [-0.03, 0.09, 0.035], hock = [-0.1, 0.036, 0.055];
  S.ell([-0.078, 0.086, -0.004], [0.056, 0.06, 0.078], { dir: sub(knee, hip), up: [-0.4, 1, 0.5], k: 0.02 });
  S.cone(hip, knee, 0.052, 0.032, { k: 0.02 });
  S.cone(knee, hock, 0.028, 0.02, { k: 0.014 });
  // hind foot tucked forward under the knee
  const hindPaw = [-0.045, 0.021, 0.08];
  on(LEG, R.root, 0.01);
  S.cone(hock, hindPaw, 0.019, 0.017, { k: 0.012 });
  const paws = [];
  const paw = (c, dir, r = 1) => {
    const d = norm([dir[0], 0, dir[2]]), s = [d[2], 0, -d[0]];
    on(PAW, R.root, 0.008);
    S.ell(c, [0.021 * r, 0.017 * r, 0.026 * r], { dir: d, k: 0.005 });
    for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 0.011 * r; S.ell(add(mad(mad(c, d, (0.019 - Math.abs(i - 1.5) * 0.004) * r), s, o), [0, -0.003, 0]), [0.0072 * r, 0.011 * r, 0.011 * r], { dir: d, k: 0.003 }); }
    paws.push({ c, d });
  };
  paw(mad(hindPaw, norm(sub(hindPaw, hock)), 0.01), sub(hindPaw, hock), 1.05);

  // ---- forelegs tucked under the chin
  const elbowO = [0.145, 0.04, 0.045], pawO = G0(0.022, 0.02, 0.064), pawI = G0(-0.024, 0.021, 0.058);
  on(LEG, R.root, 0.012);
  S.cone([0.125, 0.085, 0.005], elbowO, 0.03, 0.024, { k: 0.02 });
  S.cone(elbowO, mad(pawO, gF, -0.015), 0.022, 0.018, { k: 0.01 });
  const elbowI = G0(-0.045, 0.03, -0.03);
  S.cone(elbowI, mad(pawI, gF, -0.012), 0.021, 0.018, { k: 0.01 });
  paw(pawO, add(gF, mul(gX, -0.12)), 0.95);
  paw(pawI, add(gF, mul(gX, 0.15)), 0.95);
  // chest ruff
  on(BODY, R.ribs, 0.025);
  S.ell([0.095, 0.06, 0.05], [0.05, 0.045, 0.045]);
  S.ell(G0(0, 0.03, 0.0), [0.04, 0.025, 0.04], { k: 0.015 });
  S.ell(G0(0, 0.028, 0.03), [0.03, 0.02, 0.028], { k: 0.014 });
  S.cone([0.105, 0.075, 0.03], P(0, -0.008, -0.025), 0.048, 0.04, { k: 0.02 });

  // ---- head
  on(HEAD, R.head, 0.014);
  S.ell(P(0, 0.004, -0.004), S3(0.046, 0.04, 0.046), { axes, k: 0.012 });
  S.ell(P(0, 0.012, 0.016), S3(0.036, 0.03, 0.034), { axes });                            // brow
  for (const s of [-1, 1]) {
    S.ell(P(s * 0.027, -0.012, 0.008), S3(0.027, 0.024, 0.03), { axes, k: 0.014 });       // cheek
    S.ell(P(s * 0.036, -0.016, -0.008), S3(0.02, 0.02, 0.022), { axes, k: 0.012 });       // ruff of the cheek
    S.ell(P(s * 0.0115, -0.017, 0.049), S3(0.0125, 0.011, 0.012), { axes, k: 0.006 });    // whisker pad
  }
  S.ell(P(0, -0.011, 0.038), S3(0.02, 0.017, 0.02), { axes, k: 0.012 });
  S.ell(P(0, -0.031, 0.038), S3(0.012, 0.008, 0.013), { axes, k: 0.008 });                // chin
  S.cone(P(0, 0.014, 0.034), P(0, -0.006, 0.058), 0.011 * k, 0.0075 * k, { k: 0.01 });    // bridge
  for (const s of [-1, 1]) {
    S.ell(P(s * 0.02, -0.006, 0.03), S3(0.016, 0.014, 0.016), { axes, k: 0.012 });      // fill under the eye
    S.ell(P(s * 0.021, 0.006, 0.037), S3(0.011, 0.008, 0.008), { axes, k: 0.008 });     // closed lids
  }

  // ---- tail
  on(TAIL, R.tail, 0.01);
  S.chain(tailK.slice(0, 6), { n: 14, k: 0.01 });
  on(TAIL, R.tip, 0.006);
  S.chain(tailK.slice(5), { n: 6, k: 0.006 });
  S.custom((x, y, z) => 0.003 - y, [-0.4, -0.2, -0.4], [0.4, 0.4, 0.4], { op: 'int', k: 0.015 });

  const tSpine = track(spine), tTail = track(tailK);
  const legs = [track([elbowO, pawO], 6), track([elbowI, pawI], 6), track([hock, hindPaw], 6)];
  const centre = [0.0, 0.05, 0.02];

  // ---- coat
  const adds = S.prims.filter((q) => q.op === 'add'), ds = new Float32Array(adds.length);
  const tags = (p) => {
    let best = 1e9; const m = 0.03;
    for (let i = 0; i < adds.length; i++) {
      const q = adds[i];
      if (p[0] < q.min[0] - m || p[0] > q.max[0] + m || p[1] < q.min[1] - m || p[1] > q.max[1] + m || p[2] < q.min[2] - m || p[2] > q.max[2] + m) { ds[i] = 1e9; continue; }
      ds[i] = q.f(p[0], p[1], p[2]); if (ds[i] < best) best = ds[i];
    }
    const w = [0, 0, 0, 0, 0, 0]; let s = 0;
    for (let i = 0; i < adds.length; i++) { const e = (ds[i] - best) / 0.006; if (e < 4) { const v = Math.exp(-e); w[adds[i].tag] += v; s += v; } }
    for (let i = 0; i < 6; i++) w[i] /= s || 1;
    return w;
  };
  const coat = (p, n) => {
    const w = tags(p);
    const W = (t) => w[t] || 0;
    let vent = 0, warm = 0, dark = 0, fur = 0, uv = [0, 0], flow = [0, 0, -1], best = -1;
    const nz = fbm3(p[0] * 14 + 3, p[1] * 14, p[2] * 14, 3) - 0.5, nz2 = noise3(p[0] * 40, p[1] * 40 + 7, p[2] * 40) - 0.5;
    const pick = (wt, u, v, f) => { if (wt > best) { best = wt; uv = [u, v]; flow = f; } };
    const wb = W(BODY) + W(HAUNCH);
    if (wb > 0.01) {
      const q = tSpine.near(p), r = sub(p, q.c);
      // dorsal direction leans outward over the back
      const out = norm([q.c[0] - centre[0], 0, q.c[2] - centre[2]]);
      const dors = norm(add(mul(out, 0.75), [0, 0.8, 0]));
      const side = norm(cross(q.T, dors));
      const a = Math.atan2(dot(r, side), dot(r, dors)), aa = Math.abs(a);
      const u = q.s / tSpine.L;
      // broken mackerel stripes sweeping back from the spine
      const ph = q.s * 24 + aa * 0.9 + nz * 2.2 + 0.5 * Math.sin(q.s * 31);
      const brk = smooth(-0.25, 0.15, noise3(q.s * 18, a * 1.3, 5) - 0.5);
      let st = smooth(0.35, 0.95, Math.sin(ph * TAU) * 0.5 + 0.5 + nz2 * 0.4) * (0.35 + 0.65 * brk) * smooth(2.3, 1.0, aa);
      st = Math.max(st, smooth(0.45, 0.1, aa + nz * 0.5) * 0.8 * smooth(0.1, 0.3, u));
      // classic swirl over the haunch
      const hd = sub(p, mix3(hip, knee, 0.4)), hr = len(hd);
      const swirl = smooth(0.45, 1.0, Math.sin(hr * 130 + nz * 7 + Math.atan2(hd[1], hd[0]) * 1.0) * 0.5 + 0.5 + nz2 * 0.3) * 0.6;
      const wh = W(HAUNCH) / wb;
      st = lerp(st, Math.max(swirl, st * 0.6), wh);
      dark += wb * st;
      vent += wb * smooth(1.9, 3.0, aa + nz) * 0.55 * (1 - wh);
      warm += wb * smooth(1.4, 0.2, aa) * 0.8;
      fur += wb * 1.0;
      pick(wb, a * 0.07, q.s + aa * 0.02, norm(add(q.T, [0, -0.5, 0])));
    }
    const wh = W(HEAD);
    if (wh > 0.01) {
      const q = toL(p), ax = Math.abs(q[0]);
      const muz = smooth(0.03, 0.045, q[2]) * smooth(-0.004, -0.016, q[1]) * smooth(0.034, 0.018, ax) * 0.85;
      const chin = smooth(-0.022, -0.032, q[1]) * smooth(-0.01, 0.02, q[2]);
      const spec = gauss(Math.hypot(ax - 0.021, (q[1] - 0.006) * 1.3), 0.012, 0.005) * smooth(0.02, 0.03, q[2]);
      // forehead lines fanning back over the crown, and two cheek stripes
      const fan = Math.atan2(ax, q[1] + 0.03);
      const fore = smooth(0.5, 0.95, Math.sin(ax * 520 - q[2] * 40 + nz2 * 2) * 0.5 + 0.5) * smooth(0.012, 0.024, q[1]) * smooth(0.034, 0.02, ax) * smooth(0.045, 0.03, q[2]);
      const cheek = smooth(0.6, 1.0, Math.sin((q[1] + 0.02 - q[2] * 0.35) * 420 + nz2) * 0.5 + 0.5) * smooth(0.028, 0.036, ax) * smooth(0.03, 0.015, q[2]) * smooth(0.012, 0.0, q[1]);
      dark += wh * Math.max(fore, cheek * 0.8) * 0.8;
      vent += wh * Math.max(muz, chin, spec * 0.7);
      warm += wh * smooth(0.0, 0.03, q[1]) * 0.6;
      fur += wh * lerp(0.25, 0.75, smooth(0.03, -0.01, q[2])) + wh * 0.5 * smooth(0.03, 0.05, ax);
      pick(wh, fan * 0.05 * Math.sign(q[0] || 1), -q[2] * 1.3 + ax * 0.5, norm(add(mul(F, -1), mul(X, Math.sign(q[0]) * 0.6))));
    }
    const wt = W(TAIL);
    if (wt > 0.01) {
      const q = tTail.near(p), r = sub(p, q.c), u = q.s / tTail.L;
      const a = Math.atan2(dot(r, cross(q.T, [0, 1, 0])), r[1]);
      const ring = smooth(0.4, 0.9, Math.sin(q.s * 26 * TAU / 1.2 + nz * 2) * 0.5 + 0.5);
      dark += wt * Math.max(ring * 0.85, smooth(0.8, 0.95, u));
      warm += wt * 0.5; vent += wt * smooth(0, -0.8, n[1]) * 0.4;
      fur += wt * 1.25;
      pick(wt, a * 0.025, q.s, q.T);
    }
    const wl = W(LEG) + W(PAW);
    if (wl > 0.01) {
      let q = legs[0].near(p); for (const l of legs) { const o = l.near(p); if (o.d < q.d) q = o; }
      const wp = W(PAW) / wl;
      const ring = smooth(0.5, 0.95, Math.sin(q.s * 40 * TAU + nz * 2) * 0.5 + 0.5) * 0.6;
      dark += wl * ring * (1 - wp);
      vent += wl * lerp(0.2, 0.5, wp);
      fur += wl * lerp(0.55, 0.4, wp);
      pick(wl, p[0] * 1.0 + p[1], q.s + p[2] * 0.3, q.T);
    }
    // one continuous mapping for the strands, so no seams open between regions
    uv = [p[2] * 0.9 + p[1] * 0.75 + p[0] * 0.25, -p[0] + p[1] * 0.6 - p[2] * 0.3];
    return { c: [sat(vent), sat(warm), sat(dark) * (1 - sat(vent) * 0.8)], fur, uv, flow, head: wh };
  };

  const geos = lods.map((lod) => {
    const G = new Geo(lod ? 6000 : 40000);
    const emit = (h, shell) => {
      G.kind(K.PELT, shell ? 1 : 0);
      const info = [];
      const res = S.mesh(G, { h, relax: 3, aoDist: 0.05, aoK: 1.5, skin: { soft: 0.015 },
        attr: (pen, p, n, ao) => {
          const c = coat(p, n); info.push(c);
          const ground = lerp(0.7, 1, smooth(0.0, 0.05, p[1]));
          pen.c = [c.c[0], c.c[1], c.c[2], 0];
          pen.e = [Math.max(0.55, ao) * ground, 0, c.head, 0];
          pen.param = 0;
        } });
      for (let i = 0; i < res.count; i++) { G.UV[(res.base + i) * 2] = info[i].uv[0]; G.UV[(res.base + i) * 2 + 1] = info[i].uv[1]; }
      return { res, info, i1: G.idx.length };
    };
    const base = emit(lod ? 0.013 : 0.005, false);
    if (!lod) {
      // shell fur over a coarser copy of the same sculpt
      const sh = emit(0.012, true);
      const { base: b0, count, i0 } = sh.res, src = G.idx.splice(i0);
      const N = 8, LEN = 0.009;
      const keep = [];
      const lenAt = (i) => { const p = G.pos(b0 + i), n = G.nrm(b0 + i); return LEN * sh.info[i].fur * smooth(0.012, 0.035, p[1]) * smooth(0.35, 0.7, G.E[(b0 + i) * 4]) * (n[1] < -0.7 ? 0.3 : 1); };
      const L = Float32Array.from({ length: count }, (_, i) => lenAt(i));
      for (let t = 0; t < src.length; t += 3) if (L[src[t] - b0] + L[src[t + 1] - b0] + L[src[t + 2] - b0] > 0.006) keep.push(src[t], src[t + 1], src[t + 2]);
      const P0 = [], N0 = [];
      for (let i = 0; i < count; i++) { P0.push(G.pos(b0 + i)); N0.push(G.nrm(b0 + i)); }
      for (let s = 0; s < N; s++) {
        const hgt = (s + 1) / N, off = s * count;
        for (let i = 0; i < count; i++) {
          const j = b0 + i, n = N0[i], f = ortho(sh.info[i].flow, n), l = L[i] * hgt;
          const p = mad(mad(P0[i], n, l - 0.0015), f, l * hgt * 0.9);
          if (s === 0) { G.P.set(p, j * 3); G.C[j * 4 + 3] = hgt; G.CL[j] = 1; continue; }
          G.penWeightsFrom(j);
          G.pen.c = [G.C[j * 4], G.C[j * 4 + 1], G.C[j * 4 + 2], hgt]; G.pen.e = Array.from(G.E.subarray(j * 4, j * 4 + 4)); G.pen.cls = 1;
          G.vert(p, n, G.UV[j * 2], G.UV[j * 2 + 1]);
        }
        for (const v of keep) G.idx.push(v + off);
      }
    }
    // ears
    for (const s of [1, -1]) {
      const b = s > 0 ? R.ear : R.ear + 1;
      ear(G, b, P(s * 0.026, 0.02, -0.012), Ld(s * 0.6, 1, -0.12), Ld(s * 0.35, 0.05, 1), { kind: K.PELT, sub: 2, len: 0.052, wid: 0.029, nu: lod ? 3 : 8, nv: lod ? 3 : 8, cup: 0.55, thick: 0.008,
        shape: (t) => Math.max(0.06, (1 - t) ** 0.7 * (1 - 0.3 * t * t)),
        attr: (pen, u, t, inner) => {
          const x = Math.abs(u - 0.5) * 2;
          pen.c = [inner ? 0.3 : 0, inner ? 0.2 : 0.7, inner ? 0 : smooth(0.5, 1, t) * 0.5, 0];
          pen.e = [inner ? lerp(0.55, 0.95, t) : 1, inner ? smooth(0.85, 0.3, x) * smooth(0.95, 0.4, t) : 0, 0, 0];
        } });
      if (!lod) {
        // furnishings inside the ear
        const rnd = rng('ear' + s);
        for (let i = 0; i < 7; i++) {
          const a = P(s * (0.02 + rnd() * 0.012), 0.03 + rnd() * 0.006, -0.004);
          tuft(G, b, a, Ld(s * (0.6 + rnd() * 0.6), 0.5 + rnd() * 0.6, 0.5), Ld(0, 0, 1), 0.022 + rnd() * 0.01, 0.007, [0.9, 0, 0], rnd());
        }
        // whiskers
        for (let i = 0; i < 5; i++) {
          G.solid([0.75, 0.72, 0.66], 0.3); G.bone(R.head);
          const a = P(s * 0.016, -0.014 - i * 0.0022, 0.056 - i * 0.001);
          G.tube([a, mad(a, Ld(s, 0.15 - i * 0.1, 0.25), 0.03), mad(a, Ld(s, 0.05 - i * 0.16, -0.05), 0.06 + (i % 2) * 0.01)], 0.0005, 0.00015, { seg: 3, rings: 4, round: false });
        }
      }
    }
    if (!lod) {
      // longer guard tufts at the cheeks, chest and tail break up the outline
      const rnd = rng('tufts');
      let made = 0;
      for (let tries = 0; tries < 6000 && made < 160; tries++) {
        const i = (rnd() * base.res.count) | 0, c = base.info[i], j = base.res.base + i, p = G.pos(j), n = G.nrm(j);
        if (c.fur < 0.7 || p[1] < 0.03 || G.E[j * 4] < 0.7 || rnd() > c.fur * 0.8) continue;
        const f = ortho(c.flow, n), d = norm(add(f, mul(n, 0.22 + rnd() * 0.15)));
        G.penWeightsFrom(j);
        tuft(G, -1, mad(p, n, -0.002), d, n, 0.014 + rnd() * 0.008 * c.fur, 0.009, c.c, rnd(), G.E[j * 4]);
        made++;
      }
    }
    return G;
  });

  const poser = () => {
    const pose = new Pose(sk);
    return { pose, morph: [0, 0], solve(st) {
      pose.reset();
      // slow inhale, longer exhale, about 18 breaths a minute
      const ph = ((st.t * 0.3) % 1 + 1) % 1;
      const b = ph < 0.4 ? smooth(0, 0.4, ph) : 1 - smooth(0.4, 0.95, ph);
      pose.scale(R.ribs, 1 + b * 0.03, 1 + b * 0.045, 1 + b * 0.03);
      pose.move(R.head, 0, b * 0.0018, 0);
      pose.rot(R.head, qAxis(X[0], X[1], X[2], -b * 0.015));
      pose.rot(R.ear, qAxis(F[0], F[1], F[2], -(st.earL || 0) * 0.5));
      pose.rot(R.ear + 1, qAxis(F[0], F[1], F[2], (st.earR || 0) * 0.5));
      const fl = Math.max(0, Math.sin(st.t * 0.37) - 0.85) / 0.15;
      pose.rot(R.tip, qEuler(Math.sin(st.t * 5) * 0.12 * fl, 0, 0));
      return pose.evaluate();
    } };
  };
  return { rig: R, skel: sk, geos, radius: 0.35, poser, texPerM: 9000 };
}

function tuft(G, bone, a, d, n, L, W, c, seed, ao = 1) {
  const bones = G.pen.bones, w = G.pen.w;
  G.kind(K.PELT, 3); G.pen.cls = 1;
  if (bone >= 0) G.bone(bone); else G.skin(bones, w);
  G.pen.param = seed;
  const D = norm(d), S = norm(cross(D, n));
  G.patch(1, 2, (u, v) => mad(mad(mad(a, D, v * L), S, (u - 0.5) * 2 * W), n, -v * v * L * 0.25), {
    uv: (u, v) => [u, v], normal: () => n, inside: mad(a, n, -1),
    attr: (pen) => { pen.c = [c[0], c[1], c[2], 0]; pen.e = [ao, 0, 0, 0]; },
  });
}

export function sleepCatLook(R, other) {
  const base = { ...CAT_FACE, dorsal: '#b9773c', ventral: '#dcb88c', accent: '#a35a26', dark: '#74361a', darkAmt: 0.75, x2: '#b97a70', x4: '#2e1a10', pale: '#f0dcc0',
    scale: 9, pattern: 1, rough: 0.85, sheen: 1, seed: 3.3, g3: [1, 0, 0, 0] };
  if (!other) return base;
  return { ...base, dorsal: other.dorsal, ventral: other.ventral, accent: other.dorsal, dark: other.dark, darkAmt: other.style === 1 ? other.darkAmt : 0, seed: R() * 9 };
}
