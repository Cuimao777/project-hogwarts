// The great dragon skeleton hung beneath the vault of the Defence classroom.
import * as C from './common.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, m4, rng, tmpl, put, ell, limb, bone, spindle, spike, loft, keys, spline, basis, inB, shadeCol, jit, BONE, IRON } = C;
const HORN = 'classes_horn';

// Skull: origin at the occipital joint, snout toward +Z, about 2.3 m long at scale 1.
export const JAW_HINGE = [0, -0.12, 0.12];
const SK = keys([[0, 0.2, 0.16, 0.12], [0.12, 0.4, 0.34, 0.16], [0.3, 0.44, 0.36, 0.16], [0.45, 0.32, 0.27, 0.14], [0.7, 0.22, 0.19, 0.12], [0.9, 0.17, 0.15, 0.1], [1, 0.08, 0.06, 0.06]]);
const SL = 2.3;
const skullY = (t) => 0.05 * Math.sin(t * PI) - 0.06 * t;

/** Upper skull. */
export function dragonSkull(g, o = {}) {
  const lo = o.lo, sg = lo ? 5 : 8, n = lo ? 2 : 4;
  const from = g.vcount;
  g.m(BONE);
  // dorsal shield: cranium roof and nasal bridge (kept shallow at the sides so the face reads as open bonework)
  const path = curve(lo ? 8 : 18, (t) => [0, skullY(t) + 0.02, t * SL]);
  loft(g, path, (t) => { const [w, u, d] = SK(t); const k = t < 0.01 || t > 0.99 ? 0.3 : 1; return [w * (t > 0.4 ? 0.62 : 0.85) * k, u * k, d * 0.5 * k]; }, { seg: lo ? 8 : 14, pow: 0.8, mod: (t, a) => 1 + 0.06 * Math.cos(a * 6) * (Math.sin(a) > 0 ? 1 : 0) });
  // braincase underside and palate
  loft(g, curve(6, (t) => [0, -0.04, 0.05 + t * 0.7]), (t) => { const k = Math.sin(t * PI) * 0.9 + 0.1; return [0.3 * k, 0.1 * k, 0.14 * k]; }, { seg: 8 });
  ell(g, 0, -0.08, 1.45, 0.15, 0.03, 0.7, 8);
  // shadowed core so the fenestrae read as openings in a solid skull
  g.c(0.16, 0.13, 0.1); loft(g, curve(8, (t) => [0, skullY(t) - 0.02, 0.1 + t * (SL - 0.2)]), (t) => { const [w, u, d] = SK(t); return [w * 0.7, u * 0.6, d * 0.8]; }, { seg: 8 }); g.c(1);
  // sagittal crest
  loft(g, curve(8, (t) => { const u = 0.05 + t * 0.8; return [0, skullY(u) + SK(u)[1] * 0.95, u * SL]; }), (t) => [0.03, 0.1 * Math.sin(t * PI) + 0.01, 0.03], { seg: 6 });
  for (const s of [-1, 1]) {
    const M = (x, y, z) => [s * x, y, z];
    const edge = (t, k = 1) => M(SK(t)[0] * k, skullY(t) - 0.1, t * SL);
    // maxilla (tooth rail)
    loft(g, smooth([M(0.36, -0.12, 0.1), M(0.43, -0.13, 0.5), edge(0.42, 0.98), edge(0.6), edge(0.8), edge(0.95, 0.9), M(0.02, skullY(1) - 0.1, SL)], lo ? 2 : 3), (t) => [0.05 + 0.02 * (1 - t), 0.1, 0.05], { seg: sg });
    // struts framing the fenestrae
    const strut = (t, t2, r) => limb(g, [edge(t, 0.95), M(SK(t)[0] * 0.85, skullY(t) + 0.06, lerp(t, t2, 0.5) * SL), M(SK(t2)[0] * 0.45, skullY(t2) + SK(t2)[1] * 0.7, t2 * SL)], r, r * 0.8, sg, n);
    strut(0.47, 0.42, 0.065); strut(0.7, 0.74, 0.055); strut(0.9, 0.93, 0.06);
    loft(g, smooth([M(0.3, 0.12, 1.0), M(0.22, 0.1, 1.5), M(0.16, 0.06, 2.05)], 3), () => [0.03, 0.06, 0.04], { seg: sg });
    // orbit ring and heavy brow
    const ec = M(0.4, 0.1, 0.72);
    g.in(ec[0], ec[1], ec[2], [0, s * 1.25, 0], () => {
      g.tube(curve(12, (t) => { const a = t * TAU; return [Math.cos(a) * 0.17, Math.sin(a) * 0.14 + Math.cos(a) * 0.03 * s, 0]; }), (t) => 0.035 + 0.02 * Math.max(0, Math.sin(t * TAU)), { seg: sg });
      g.m('black'); ell(g, 0, 0, -0.07, 0.16, 0.13, 0.08, 8); g.m(BONE);
    });
    limb(g, [M(0.22, 0.3, 0.25), M(0.42, 0.3, 0.6), M(0.42, 0.26, 0.85), M(0.26, 0.2, 1.1)], 0.07, 0.04, sg, n);
    // quadrate down to the jaw hinge
    limb(g, [M(0.3, 0.2, 0.15), M(0.4, 0.02, 0.08), M(0.38, -0.12, 0.12)], 0.07, 0.06, sg, n);
    ell(g, s * 0.38, -0.12, 0.12, 0.07, 0.07, 0.08, 8);
    limb(g, [M(0.42, -0.02, 0.55), M(0.44, 0.02, 0.3), M(0.38, 0.05, 0.1)], 0.035, 0.04, sg, n);
    // nostril
    g.m('black'); ell(g, s * 0.13, skullY(0.86) + 0.04, 0.86 * SL, 0.05, 0.05, 0.1, 6); g.m(BONE);
    // teeth
    const nt = lo ? 7 : 13;
    for (let i = 0; i < nt; i++) {
      const t = lerp(0.4, 0.97, i / (nt - 1)), p = edge(t, 0.95), fang = i === nt - 3 || i === Math.round(nt * 0.45), L = (fang ? 0.3 : 0.13 + 0.06 * Math.sin(i * 2.3) + 0.04) * (t > 0.95 ? 0.7 : 1);
      g.c(1, 0.97, 0.9); spike(g, [[p[0], p[1] - 0.02, p[2]], [p[0] * 1.04, p[1] - L * 0.55, p[2] + 0.01], [p[0] * 0.98, p[1] - L, p[2] - 0.04]], fang ? 0.045 : 0.028, 5, lo ? 1 : 2);
    }
    g.c(1);
    // horns
    g.m(HORN);
    const horn = (pts, r) => g.tube(smooth(pts, lo ? 2 : 5), (t) => Math.max(0.004, r * Math.pow(1 - t, 0.75) * (1 + 0.08 * Math.sin(t * 50))), { seg: lo ? 5 : 9, onRing: (q, t) => q.c(lerp(0.7, 1, t)) });
    horn([M(0.25, 0.28, 0.4), M(0.5, 0.55, 0.0), M(0.72, 0.75, -0.6), M(0.8, 1.05, -1.15), M(0.7, 1.4, -1.4)], 0.13);
    horn([M(0.38, 0.12, 0.2), M(0.7, 0.15, -0.15), M(0.95, 0.3, -0.6), M(1.05, 0.5, -0.85)], 0.08);
    horn([M(0.4, -0.08, 0.25), M(0.65, -0.2, -0.05), M(0.8, -0.25, -0.4)], 0.055);
    horn([M(0.4, 0.3, 0.7), M(0.5, 0.48, 0.6), M(0.52, 0.58, 0.42)], 0.045);
    g.c(1).m(BONE);
  }
  g.m(HORN); spike(g, [[0, skullY(0.8) + 0.14, 0.8 * SL], [0, skullY(0.8) + 0.32, 0.8 * SL - 0.04], [0, skullY(0.8) + 0.45, 0.8 * SL - 0.16]], 0.06, 6, 3);
  spike(g, [[0, skullY(0.62) + 0.18, 0.62 * SL], [0, skullY(0.62) + 0.3, 0.62 * SL - 0.05], [0, skullY(0.62) + 0.36, 0.62 * SL - 0.12]], 0.04, 5, 2);
  g.m(BONE);
  void from;
}
/** Lower jaw, origin at the hinge. */
export function dragonJaw(g, o = {}) {
  const lo = o.lo, sg = lo ? 5 : 8;
  g.m(BONE);
  for (const s of [-1, 1]) {
    const P = (t) => { const u = t; return [s * Math.max(0.03, SK(Math.min(1, u * 0.95 + 0.05))[0] * (u > 0.9 ? lerp(0.9, 0.3, (u - 0.9) * 10) : 0.9)), -0.1 - 0.08 * Math.sin(u * PI) + 0.04 * u, u * 2.1]; };
    loft(g, [[s * 0.38, 0.0, -0.18], [s * 0.38, -0.03, 0], ...curve(10, (t) => P(0.05 + t * 0.95))], (t) => [0.045, lerp(0.13, 0.05, t), lerp(0.1, 0.05, t)], { seg: sg });
    spike(g, [[s * 0.36, 0, 0.45], [s * 0.36, 0.14, 0.42], [s * 0.35, 0.2, 0.36]], 0.05, 5, 2);
    const nt = lo ? 6 : 11;
    for (let i = 0; i < nt; i++) {
      const t = lerp(0.42, 0.96, i / (nt - 1)), p = P(t), fang = i === nt - 2, L = fang ? 0.24 : 0.1 + 0.04 * Math.sin(i * 1.7);
      spike(g, [[p[0], p[1] + 0.03, p[2]], [p[0], p[1] + L * 0.6, p[2]], [p[0] * 0.97, p[1] + L + 0.03, p[2] - 0.03]], fang ? 0.038 : 0.024, 5, 1 + (lo ? 0 : 1));
    }
    g.m(HORN); spike(g, [[s * 0.36, -0.2, 0.3], [s * 0.45, -0.35, 0.1], [s * 0.48, -0.42, -0.1]], 0.04, 5, 2); g.m(BONE);
  }
  ell(g, 0, -0.07, 2.08, 0.08, 0.06, 0.08, 8);
}


// vertebra template: unit-ish, forward +Z, length 1 along z
function vertT(kind) {
  return tmpl('vert' + kind, (g) => {
    g.m(BONE);
    g.in(0, 0, -0.44, [HP, 0, 0], () => g.lathe([[0, 0.04], [0.34, 0], [0.38, 0.1], [0.27, 0.44], [0.38, 0.78], [0.34, 0.88], [0, 0.84]], { seg: 8, smooth: true }));
    ell(g, 0, 0.32, 0, 0.26, 0.2, 0.36, 6);
    const sp = kind === 'n' ? 0.75 : kind === 't' ? 0.85 : 1.35;
    loft(g, curve(4, (t) => [0, 0.3 + t * sp, 0.05 - t * 0.5 * sp]), (t) => [lerp(0.1, 0.035, t), lerp(0.36, 0.1, t) * (t > 0.95 ? 0.3 : 1), lerp(0.34, 0.12, t)], { seg: 6, up: [0, 0, 1] });
    for (const s of [-1, 1]) {
      const w = kind === 'b' ? 1.0 : kind === 'n' ? 0.7 : 0.75;
      limb(g, [[s * 0.15, 0.2, 0], [s * w * 0.6, 0.36, -0.05], [s * w, 0.3, -0.22]], 0.14, 0.07, 5, 2);
      limb(g, [[s * 0.18, 0.4, 0.1], [s * 0.28, 0.5, 0.35], [s * 0.3, 0.5, 0.55]], 0.09, 0.06, 4, 1);
      if (kind === 'n') spike(g, [[s * 0.35, -0.05, 0.2], [s * 0.6, -0.3, -0.3], [s * 0.6, -0.36, -1.0]], 0.1, 4, 2);
    }
    if (kind === 't') spike(g, [[0, -0.25, 0], [0, -0.7, -0.2], [0, -1.05, -0.5]], 0.1, 4, 2);
    if (kind === 'n') spike(g, [[0, -0.25, 0.1], [0, -0.5, -0.05], [0, -0.6, -0.25]], 0.1, 4, 1);
  });
}

/** Long bone with a gentle bow, flared condyles and a crest. */
function lbone(g, a, b, r, o = {}) {
  const d = v3.sub(b, a), L = v3.len(d), f = v3.scale(d, 1 / L);
  let side = v3.cross(f, o.up || [0, 1, 0]); if (v3.len(side) < 0.1) side = v3.cross(f, [1, 0, 0]); side = v3.norm(side);
  const up = v3.cross(side, f), bow = (o.bow ?? 0.05) * L, k = o.k || 1.75, flat = o.flat || 0.8;
  const n = o.n || 10, seg = o.seg || 8;
  const path = curve(n, (t) => v3.mad(v3.lerp(a, b, t), up, Math.sin(t * PI) * bow));
  const prof = (t) => {
    const e0 = Math.exp(-((t - 0.07) ** 2) / 0.006), e1 = Math.exp(-((t - 0.93) ** 2) / 0.006);
    const cap = t < 0.02 || t > 0.98 ? 0.35 : 1;
    const w = r * (0.85 + (k - 0.85) * Math.max(e0, e1 * 0.95) + 0.25 * Math.exp(-((t - 0.25) ** 2) / 0.02)) * cap;
    return [w, w * flat * (1 - 0.2 * e1), w * flat];
  };
  loft(g, path, prof, { seg, up, mod: (t, an) => 1 + 0.12 * Math.cos(an * 2) * (t > 0.85 ? 1 : 0.3) + (o.crest && t < 0.45 ? 0.5 * Math.max(0, Math.sin(an)) * Math.sin((t / 0.45) * PI) : 0) });
}
/** Flat plate of bone along a path. */
function plate(g, pts, wid, th, up, o = {}) {
  const path = smooth(pts, 4);
  loft(g, path, (t) => { const w = (o.prof ? o.prof(t) : Math.sin(Math.min(1, t * 0.92 + 0.04) * PI) ** 0.7) * wid; return [Math.max(0.01, w), th, th]; }, { seg: 8, up });
}

function claw(g, p, dir, side, L, r, n = 3, curl = 1, down = [0, -1, 0]) {
  for (let i = 0; i < n; i++) {
    const k = i - (n - 1) / 2, d = v3.norm(v3.mad(dir, side, k * 0.42)), l = L * (1 - Math.abs(k) * 0.15);
    const a = v3.mad(p, d, l * 0.38), b = v3.mad(v3.mad(a, d, l * 0.3), down, l * 0.12 * curl), c = v3.mad(v3.mad(b, d, l * 0.14), down, l * 0.32 * curl);
    g.m(BONE); bone(g, p, a, r, 5, { k: 1.5 }); bone(g, a, b, r * 0.85, 5, { k: 1.5 });
    g.m(HORN); spike(g, [b, v3.mad(v3.lerp(b, c, 0.35), d, l * 0.1), c], r * 1.25, 5, 3);
  }
  g.m(BONE);
}

/**
 * Layout of the skeleton in its own frame: head toward +Z, body centred on the origin.
 * Returns the spine sampler and key points.
 */
export function dragonRig() {
  // tail tip -> head
  const S = spline([[1.6, -1.3, -9.4], [1.2, -1.15, -8.4], [0.3, -0.7, -7.1], [-0.55, -0.35, -5.6], [-0.45, -0.1, -4.0], [0, 0.05, -2.4], [0.1, 0.3, -1.0], [0.05, 0.5, 0.4], [0, 0.5, 1.6], [-0.1, 0.35, 2.5], [-0.35, 0.45, 3.4], [-0.7, 0.85, 4.2], [-1.0, 0.95, 5.0], [-1.2, 0.6, 5.6], [-1.3, 0.15, 5.95]], 10);
  const find = (z) => { let b = 0, bd = 1e9; for (let i = 0; i <= 400; i++) { const d = Math.abs(S(i / 400)[2] - z); if (d < bd) { bd = d; b = i / 400; } } return b; };
  const hip = find(-2.3), sh = find(1.7);
  const head = S(1), hd = v3.norm([-0.3, -0.5, 1]);
  const wings = [-1, 1].map((s) => {
    const o = S(sh), A = (x, y, z) => [o[0] + s * x, o[1] + y + (s > 0 ? 0.12 : 0), o[2] + z];
    const root = A(0.62, -0.1, 0), elbow = A(1.75, 0.25, -1.0), wrist = A(2.75, 1.05, 0.7);
    const tips = [A(4.0, 0.85, -1.0), A(4.15, 0.15, -2.9), A(3.6, -0.45, -4.3), A(2.5, -0.7, -4.9)];
    return { s, root, elbow, wrist, tips, A };
  });
  return { S, hip, sh, head, hd, wings, scale: 1.0 };
}

export function dragonBody(g, rig) {
  const { S, hip, sh, wings } = rig, r = rng(77);
  // ---- spine
  const size = (t) => (t < hip ? lerp(0.06, 0.34, Math.pow(t / hip, 0.75)) : t < sh ? 0.38 : lerp(0.37, 0.27, (t - sh) / (1 - sh)));
  let t = 0.995;
  g.m(BONE);
  while (t > 0.01) {
    const k = size(t), kind = t > sh + 0.01 ? 'n' : t < hip - 0.01 ? 't' : 'b', p = S(t), f = S.tan(t);
    g.push(basis(p, f, [0, 1, 0], k)); const c = 0.7 + r() * 0.3; g.stamp(vertT(kind), [c, c * 0.96, c * 0.9]); g.pop();
    t -= (k * 0.98) / S.L;
  }
  // tail spade
  inB(g, S(0.005), v3.scale(S.tan(0.01), -1), () => { g.m(HORN); g.in(0, 0, 0, [HP, 0, 0], () => g.prism([[0, -0.1], [0.32, 0.15], [0.14, 0.32], [0, 0.95], [-0.14, 0.32], [-0.32, 0.15]], -0.03, 0.03, { bevel: 0.02 })); });

  // ---- ribcage
  g.m(BONE);
  const nr = 13, stern = [];
  for (let i = 0; i < nr; i++) {
    const u = i / (nr - 1), tt = lerp(sh + 0.008, hip + 0.04, u), p = S(tt), f = S.tan(tt);
    const prof = Math.sin(lerp(0.45, 2.7, u)), W = 0.5 + 0.62 * prof, D = 0.85 + 1.0 * Math.pow(prof, 1.1) * (1 - u * 0.4);
    const attached = i >= 1 && i <= 7;
    if (attached) stern.push(v3.add(v3.mad(p, f, -0.3), [0, -D, 0]));
    inB(g, p, f, () => {
      for (const s of [-1, 1]) {
        const broken = (i === 9 && s > 0) || (i === 5 && s < 0), end = broken ? 0.55 : attached ? 1 : i === 0 ? 0.85 : 0.82 - (u - 0.6) * 0.6;
        const full = smooth([[s * 0.3, 0.08, 0], [s * W * 0.72, 0.14, -0.08], [s * W, -D * 0.28, -0.22], [s * W * 0.88, -D * 0.68, -0.36], [s * W * 0.5, -D * 0.95, -0.36], [s * 0.16, -D, -0.3]], 4);
        const pts = full.slice(0, Math.round(full.length * end));
        const c = 0.7 + r() * 0.3; g.c(c, c * 0.95, c * 0.88);
        loft(g, pts, (q) => [lerp(0.04, 0.02, q), lerp(0.085, 0.035, q), lerp(0.07, 0.035, q)], { seg: 6, up: [0, 0, 1] });
        if (i > 2 && i < 9 && !broken) { const m = full[8]; spike(g, [m, v3.add(m, [s * 0.02, 0.02, -0.15]), v3.add(m, [s * 0.01, 0.06, -0.3])], 0.03, 4, 1); }
      }
    });
  }
  g.c(1);
  // segmented sternum with a modest keel
  for (let i = 0; i < stern.length - 1; i++) {
    const a = stern[i], b = stern[i + 1], w = 0.2 - Math.abs(i - 2) * 0.02;
    loft(g, curve(4, (q) => v3.lerp(a, b, 0.04 + q * 0.92)), (q) => { const k = 0.55 + 0.45 * Math.sin(q * PI); return [w * k, 0.04, 0.05 + 0.07 * k * (1 - i / 7)]; }, { seg: 8 });
  }

  // ---- shoulders, wings, forelimbs
  for (const W of wings) {
    const { s, root, elbow, wrist, tips, A } = W;
    g.m(BONE);
    plate(g, [A(0.62, -0.15, 0.05), A(0.72, 0.12, -0.5), A(0.62, 0.25, -1.1), A(0.5, 0.22, -1.6)], 0.2, 0.035, [s, 0.3, 0], { prof: (q) => 0.35 + 0.65 * Math.sin(q * 2.4) }); // scapula
    lbone(g, root, A(0.18, -1.05, -0.35), 0.07, { k: 1.9 }); // coracoid
    limb(g, [A(0.58, -0.1, 0.08), A(0.5, -0.6, 0.4), A(0.05, -1.0, 0.15)], 0.055, 0.04, 6, 4);
    lbone(g, root, elbow, 0.105, { k: 1.8, crest: true, bow: 0.05 });
    g.m(HORN); spike(g, [elbow, v3.add(elbow, [s * 0.1, -0.08, -0.35]), v3.add(elbow, [s * 0.12, -0.05, -0.65])], 0.075); g.m(BONE);
    lbone(g, elbow, wrist, 0.085, { k: 1.7, bow: 0.03 });
    lbone(g, v3.add(elbow, [0, -0.13, 0.1]), v3.add(wrist, [0, -0.09, 0.07]), 0.05, { seg: 6, bow: -0.03 });
    for (let i = 0; i < 3; i++) ell(g, ...v3.add(wrist, [s * 0.08 * (i - 1), 0.05 * (i % 2), -0.08 * i]), 0.1, 0.08, 0.1, 8);
    claw(g, v3.add(wrist, [0, 0.06, 0.1]), v3.norm([s * 0.2, 0.6, 0.8]), [1, 0, 0], 0.65, 0.042, 2);
    const fingers = tips.map((tip, i) => {
      const mid = v3.add(v3.lerp(wrist, tip, 0.5), [s * 0.25, 0.28 - i * 0.03, 0.1]);
      const F = spline([wrist, mid, tip], 8), seg = [0, 0.3, 0.58, 0.82, 1];
      for (let k = 0; k < 4; k++) {
        const a = F(seg[k]), b = F(seg[k + 1]), rr = lerp(0.062, 0.024, k / 3) * (i ? 1 : 1.25);
        if (k < 3) bone(g, a, b, rr, 6, { k: 1.55 }); else spike(g, [a, F(0.91), b], rr * 1.3, 6, 3);
      }
      return F;
    });
    // tattered remnants of membrane
    g.m('classes_hide');
    const body = spline([wrist, elbow, root, A(0.7, -0.3, -3.6)], 6);
    for (let i = 0; i < 4; i++) {
      const f0 = fingers[i], f1 = i < 3 ? fingers[i + 1] : body, reach = [0.62, 0.42, 0.68, 0.4][(i + (s > 0 ? 1 : 0)) % 4], ph = r() * 6;
      const edge = (u) => reach * (1 - 0.4 * Math.sin(u * PI)) * (0.86 + 0.1 * Math.sin(u * 17 + ph) + 0.06 * Math.sin(u * 43 + ph));
      g.surf(16, 8, (u, v) => { const q = 0.04 + v * edge(u), a = f0(q), b = f1(q), p = v3.lerp(a, b, u); p[1] -= Math.sin(u * PI) * 0.14 * v; return p; },
        { twoSided: true, facing: [0, 1, 0], onVertex: (q, u, v) => { const k = 0.55 + 0.45 * Math.sin(u * PI) * (1 - v * 0.5); q.c(k, k * 0.9, k * 0.85); }, skip: (u, v) => v > 0.35 && Math.sin(u * 8 + ph) * Math.sin(v * 6 + ph * 2) > 0.75 });
    }
    g.c(1).m(BONE);
    // forelimb, reaching
    const fwd = s < 0 ? 0.45 : 0;
    const sh2 = A(0.72, -0.5, 0.1), el2 = A(1.15, -1.2, -0.45 + fwd), wr2 = A(0.95, -1.65 + fwd * 0.3, 0.25 + fwd * 1.4);
    lbone(g, root, sh2, 0.07, { seg: 6 }); lbone(g, sh2, el2, 0.08, { k: 1.8 });
    lbone(g, el2, wr2, 0.058, { seg: 6 }); lbone(g, v3.add(el2, [s * 0.09, 0.02, -0.06]), v3.add(wr2, [s * 0.07, 0, 0]), 0.036, { seg: 5, n: 6 });
    spike(g, [el2, v3.add(el2, [0, 0.02, -0.15]), v3.add(el2, [0, 0.08, -0.25])], 0.05, 5, 1);
    claw(g, wr2, v3.norm([-s * 0.1, -0.45, 1]), [1, 0, 0], 0.62, 0.036, 4);
  }
  // ---- pelvis and hind limbs
  const hp = S(hip);
  for (const s of [-1, 1]) {
    const A = (x, y, z) => [hp[0] + s * x, hp[1] + y, hp[2] + z];
    g.m(BONE);
    plate(g, [A(0.32, 0.12, 1.0), A(0.4, 0.15, 0.4), A(0.42, 0.05, -0.2), A(0.34, 0.1, -1.0)], 0.26, 0.04, [s, 0, 0], { prof: (q) => 0.2 + 0.8 * Math.sin(q * PI) ** 0.6 * (0.75 + 0.25 * Math.cos(q * 6)) });
    for (let i = 0; i < 4; i++) limb(g, [A(0.1, 0.1, 0.5 - i * 0.33), A(0.25, 0.14, 0.5 - i * 0.33), A(0.38, 0.1, 0.5 - i * 0.33)], 0.05, 0.05, 5, 1);
    lbone(g, A(0.4, -0.12, 0.12), A(0.14, -0.85, 0.7), 0.06, { k: 2, seg: 6 }); lbone(g, A(0.4, -0.12, -0.12), A(0.12, -0.7, -0.9), 0.055, { k: 1.8, seg: 6 });
    const o = s > 0 ? 0.4 : 0;
    const h0 = A(0.5, -0.15, 0), kn = A(1.1, -0.95, 0.85 - o), an = A(1.0, -1.6, -0.2 - o), ft = A(0.95, -1.95, -0.45 - o);
    lbone(g, h0, kn, 0.105, { k: 1.8, bow: 0.06, crest: true });
    lbone(g, kn, an, 0.078, { k: 1.7 }); lbone(g, v3.add(kn, [s * 0.11, 0, 0]), v3.add(an, [s * 0.08, 0, 0]), 0.036, { seg: 5, n: 6 });
    for (const k of [-1, 0, 1]) bone(g, v3.add(an, [k * 0.04, 0, 0]), v3.add(ft, [k * 0.08, 0, 0]), 0.035, 5);
    claw(g, ft, v3.norm([0, -0.7, 0.5]), [1, 0, 0], 0.65, 0.04, 3, 0.8, [0, -0.3, -1]);
  }
  // iron armature collars where the chains take hold
  g.m(IRON);
  for (const tt of rig.holds || []) inB(g, S(tt), S.tan(tt), () => { const k = size(tt); g.in(0, 0, 0, [HP, 0, 0], () => g.torus(0, 0, 0, k * 0.48, 0.028, 12, 4)); C.ringV(g, 0, k * 0.48 + 0.08, 0, 0.07, 0.018, 8, 3, HP); });
  void put; void m4; void clamp; void jit; void spindle; void TAU;
}
