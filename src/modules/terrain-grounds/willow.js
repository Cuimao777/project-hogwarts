// The Whomping Willow: a skinned, gnarled giant that sways idly and thrashes at intruders.
import { Geo, TAU, add, sub, mul, mad, cross, norm, dot, len, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, basis, AN, ATLAS } from './geo.js';
import { patch, rock, signBoard, log } from './props.js';

// ---- tiny 3x4 affine helpers (row-major) ----
const ident = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
function rotAbout(o, ax, ay, az, ang, px, py, pz) {
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  o[0] = t * ax * ax + c; o[1] = t * ax * ay - s * az; o[2] = t * ax * az + s * ay;
  o[4] = t * ax * ay + s * az; o[5] = t * ay * ay + c; o[6] = t * ay * az - s * ax;
  o[8] = t * ax * az - s * ay; o[9] = t * ay * az + s * ax; o[10] = t * az * az + c;
  o[3] = px - (o[0] * px + o[1] * py + o[2] * pz); o[7] = py - (o[4] * px + o[5] * py + o[6] * pz); o[11] = pz - (o[8] * px + o[9] * py + o[10] * pz);
  return o;
}
function mulA(o, a, b) {
  for (let r = 0; r < 12; r += 4) {
    const a0 = a[r], a1 = a[r + 1], a2 = a[r + 2], a3 = a[r + 3];
    o[r] = a0 * b[0] + a1 * b[4] + a2 * b[8]; o[r + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9]; o[r + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10]; o[r + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3;
  }
  return o;
}

function grow(seed, RAD, HT, faceA) {
  const R = rng(seed);
  const bones = [{ parent: -1, p: [0, 0, 0], kind: 'root' }];
  const limbs = []; // {pts, r0, r1, bones:[...], level, limb}
  const bone = (parent, p, o) => { bones.push({ parent, p, ph: R() * TAU, f: R.range(0.8, 1.25), ...o }); return bones.length - 1; };
  const trunkH = 8;
  const trunk = spline([[0, -2.5, 0], [0, 0.5, 0], [0.5, 3, 0.2], [0.1, 5.2, -0.4], [-0.3, trunkH, -0.1]], 16);
  const b1 = bone(0, [0, 0.5, 0], { kind: 'trunk', k: 0.5 }), b2 = bone(b1, trunk[9], { kind: 'trunk', k: 1 });
  limbs.push({ pts: trunk, r0: 2.9, r1: 2.3, chain: [0, b1, b2], level: 0 });
  const crown = trunk[16];

  const chainAlong = (pts, parent, n, o) => { const ch = []; let par = parent; for (let i = 0; i < n; i++) { const idx = Math.floor((i / n) * (pts.length - 1)); par = bone(par, pts[idx], { ...o, j: i, n, dir: norm(sub(pts[Math.min(pts.length - 1, idx + 3)], pts[idx])) }); ch.push(par); } return ch; };

  const NL = 9, arms = [];
  for (let i = 0; i < NL; i++) {
    const a = faceA + (i / NL) * TAU + R.range(-0.25, 0.25), inner = i % 3 === 2;
    const reach = RAD * (inner ? R.range(0.4, 0.6) : R.range(0.85, 1.1)), peak = inner ? HT * R.range(0.82, 0.95) : HT * R.range(0.55, 0.75);
    const curl = R.range(-0.5, 0.5), y0 = trunkH - R.range(0.5, 2.2);
    const P = (t, r, y, da = 0) => { const aa = a + curl * t + da; return [crown[0] + Math.cos(aa) * r, y, crown[2] + Math.sin(aa) * r]; };
    const ctrl = [P(0, 0.6, y0 - 0.8), P(0.15, 2.4, y0 + 1.2), P(0.35, reach * 0.35, lerp(y0, peak, 0.6) + R.range(-0.5, 0.8), R.range(-0.15, 0.15)), P(0.6, reach * 0.62, peak, R.range(-0.12, 0.12)), P(0.8, reach * 0.85, peak - R.range(0.3, 1.8), R.range(-0.15, 0.15)), P(1, reach, peak - (inner ? 0.5 : R.range(2.5, 5)))];
    const pts = spline(ctrl, 20);
    const arm = { i, a: a + curl * 0.6, ph: R() * TAU, rate: R.range(0.55, 0.85), reach, inner, hit: 0 };
    arms.push(arm);
    const ch = chainAlong(pts, b2, 4, { kind: 'limb', arm });
    const r0 = R.range(1.25, 1.6) * (inner ? 0.8 : 1);
    limbs.push({ pts, r0, r1: 0.3, chain: ch, parent: b2, level: 1, arm, knuckle: R() < 0.7 });

    // secondary boughs
    const NS = 6;
    for (let k = 0; k < NS; k++) {
      const t = 0.3 + (k / NS) * 0.62 + R() * 0.06, idx = Math.floor(t * 20), o = pts[idx];
      const side = k % 2 ? 1 : -1, sa = a + curl * t + side * R.range(0.6, 1.4), L = R.range(5.5, 9.5) * (1.15 - t * 0.4);
      const up = R.range(1.0, 3.5) * (inner ? 1.1 : 1);
      const d = [Math.cos(sa), 0, Math.sin(sa)], sd = [-d[2], 0, d[0]], wig = R.range(-1, 1);
      const c2 = [o, add(mad(o, d, L * 0.3), [0, up * 0.6, 0]), add(mad(mad(o, d, L * 0.65), sd, wig), [0, up, 0]), add(mad(mad(o, d, L), sd, wig * 0.5), [0, up * R.range(0.1, 0.7), 0])];
      const p2 = spline(c2, 10);
      const par = ch[Math.min(3, Math.floor(t * 4))];
      const c = chainAlong(p2, par, 2, { kind: 'bough', arm });
      const rr = lerp(r0, 0.22, t) * 0.55;
      limbs.push({ pts: p2, r0: Math.max(0.22, rr), r1: 0.06, chain: c, parent: par, level: 2, arm });
    }
  }
  // low lashing whips: long bare switches that reach the ground
  for (let i = 0; i < 6; i++) {
    const a = faceA + 0.4 + (i / 6) * TAU + R.range(-0.3, 0.3), L = RAD * R.range(0.85, 1.1), y0 = R.range(4.5, 6.5);
    const P = (r, y, da) => [Math.cos(a + da) * r, y, Math.sin(a + da) * r];
    const pts = spline([P(1.2, y0, 0), P(4, y0 + 2.5, 0.1), P(L * 0.6, y0 + 3.5, -0.1), P(L * 0.85, y0 + 0.5, 0.15), P(L, 2.2 + R() * 1.5, 0.05)], 16);
    const arm = { i: NL + i, a, ph: R() * TAU, rate: R.range(0.8, 1.2), reach: L, whip: true, hit: 0 }; arms.push(arm);
    limbs.push({ pts, r0: 0.75, r1: 0.08, chain: chainAlong(pts, b2, 4, { kind: 'whip', arm }), parent: b2, level: 1, arm, whip: true });
  }
  return { bones, limbs, arms, crown, trunkH };
}

function bindAt(g, L, t) {
  const n = L.chain.length;
  if (L.level === 0) { // trunk
    if (t < 0.2) g.bone(0); else if (t < 0.55) g.bone(0, L.chain[1], smoothstep(0.2, 0.55, t)); else g.bone(L.chain[1], L.chain[2], smoothstep(0.55, 0.85, t));
    return;
  }
  const f = t * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  // blend across each joint
  if (u < 0.5) { const prev = i === 0 ? L.parent : L.chain[i - 1]; g.bone(prev, L.chain[i], 0.5 + u); }
  else if (i < n - 1) g.bone(L.chain[i], L.chain[i + 1], u - 0.5);
  else g.bone(L.chain[i]);
}

function meshTree(g, T, RAD, HT) {
  const R = rng(4242);
  const strands = [];
  T.limbs.forEach((L, li) => {
    if (g.lo && L.level === 2 && li % 2) return;
    const step = g.lo ? 4 : g.hi ? 1 : 2;
    const pts = L.pts.filter((_, i) => i % step === 0 || i === L.pts.length - 1);
    const seg = L.level === 0 ? [28, 14, 7][g.lod] : L.level === 1 ? (L.whip ? [8, 5, 3] : [12, 7, 4])[g.lod] : [7, 4, 3][g.lod];
    const ph = li * 1.7;
    const rad = (t) => {
      if (L.level === 0) return lerp(L.r0, L.r1, t) + 1.6 * Math.pow(1 - smoothstep(0.05, 0.45, t), 2) + 0.5 * smoothstep(0.75, 1, t) + 0.15 * Math.sin(t * 17);
      let r = lerp(L.r0, L.r1, Math.pow(t, 0.8)) * (1 + 0.5 * (1 - smoothstep(0, 0.15, t)));
      r *= 1 + 0.12 * Math.sin(t * 23 + ph) + 0.08 * Math.sin(t * 41 + ph * 2);
      if (L.knuckle) r += 0.4 * Math.exp(-((t - 0.93) ** 2) / 0.002);
      return r;
    };
    g.m('bark_willow'); g.uo = ph;
    const gnarl = L.level === 0 ? 1 : L.level === 1 ? 0.6 : 0.3;
    g.tube(pts, rad, {
      seg, cap: true, circ: L.r0 * TAU,
      ring: (t, i, p) => { bindAt(g, L, t); const v = 0.8 + 0.2 * Math.sin(t * 9 + ph); g.c(v, v, v * 0.97); g.ao(L.level === 0 ? lerp(0.6, 0.9, t) : lerp(0.65, 1, t)); g.moss(L.level < 2 ? 0.35 * (1 - t) + 0.1 : 0.1); },
      rfn: g.lo || L.level === 2 ? null : (a, t) => {
        const tw = a + t * (L.level === 0 ? 1.6 : 3);
        const fl = Math.sin(tw * (L.level === 0 ? 7 : 4) + ph) * 0.5 + Math.sin(tw * 3 - t * 5 + ph) * 0.5;
        const nz = noise2(Math.cos(a) * 1.5 + ph, Math.sin(a) * 1.5 + t * (L.level === 0 ? 5 : 9));
        return 1 + gnarl * (0.16 * fl * (L.level === 0 ? 1.4 - t * 0.6 : 1) + 0.18 * nz);
      },
    });
    g.moss(0); g.ao(1); g.c(1);
    if (L.level === 0) return;
    const rr = rng(li * 977 + 1);
    // knuckled fist with claw twigs
    if (L.knuckle && !g.lo) {
      const e = L.pts[19], d = norm(sub(L.pts[20], L.pts[18])); g.bone(L.chain[3]);
      g.ball(e[0], e[1], e[2], 0.65, 8, 0.9);
      const [u, v] = basis(d);
      for (let k = 0; k < 4; k++) { const a = k * 1.6 + rr(), o = add(mul(u, Math.cos(a)), mul(v, Math.sin(a))); const c = [e, add(mad(e, d, 0.8), mul(o, 0.7)), add(mad(e, d, 1.9), mul(o, 0.9)), add(mad(e, d, 2.6 + rr()), mul(o, 0.3))]; g.tube(spline(c, g.hi ? 6 : 3), (t) => 0.16 * (1 - t) + 0.02, { seg: g.hi ? 5 : 3 }); }
    }
    // burls
    if (g.hi && L.level === 1 && !L.whip) for (let k = 0; k < 3; k++) { const t = rr.range(0.15, 0.7), p = L.pts[Math.floor(t * 20)], r = rad(t), a = rr() * TAU; bindAt(g, L, t); g.ball(p[0] + Math.cos(a) * r * 0.8, p[1] + 0.2, p[2] + Math.sin(a) * r * 0.8, r * rr.range(0.35, 0.55), 8, 0.8); }
    // twigs and strand anchors
    const nt = L.whip ? 4 : L.level === 1 ? 11 : 7;
    for (let k = 0; k < nt; k++) {
      const t = rr.range(L.level === 1 ? 0.4 : 0.3, 1), idx = Math.min(L.pts.length - 2, Math.floor(t * (L.pts.length - 1))), o = L.pts[idx];
      const out = norm([o[0] + rr.range(-4, 4), 0, o[2] + rr.range(-4, 4)]), tl = rr.range(1.8, 3.8), lift = rr.range(0.6, 2.2);
      const mid = add(mad(o, out, tl * 0.5), [0, lift, 0]), end = add(mad(o, out, tl), [0, lift * rr.range(-0.2, 0.8), 0]);
      if (g.hi || (g.lod === 1 && k % 3 === 0)) { bindAt(g, L, t); g.m('bark_willow'); g.tube(g.hi ? spline([o, mid, end], 4) : [o, mid, end], (q) => 0.07 * (1 - q) + 0.015, { seg: 3 }); }
      strands.push({ L, t, p: end, mid, o, s: rr() });
    }
  });

  // burls and the famous knot on the trunk
  g.m('bark_willow');
  if (!g.lo) {
    for (let k = 0; k < 9; k++) { const a = R() * TAU, t = R.range(0.3, 0.9), p = T.limbs[0].pts[Math.floor(t * 16)]; bindAt(g, T.limbs[0], t); g.ball(p[0] + Math.cos(a) * 2.4, p[1], p[2] + Math.sin(a) * 2.4, R.range(0.4, 0.8), 10, 1.2); }
    // crown boss
    g.bone(T.limbs[0].chain[2]); const c = T.crown; g.ball(c[0], c[1] - 0.2, c[2], 2.8, 14, 0.6);
  }

  // ---- foliage ----
  const centre = [0, HT * 0.45, 0];
  const keep = g.lo ? 0.2 : g.hi ? 1 : 0.45, grow_ = g.lo ? 2.0 : g.hi ? 1 : 1.35;
  strands.forEach((S, i) => {
    const r = rng(i * 131 + 7);
    if (r() > keep) return;
    const { L, t } = S;
    bindAt(g, L, t);
    // clumping: leave gaps so the limbs show through
    const clump = noise2(S.p[0] * 0.12 + 3, S.p[2] * 0.12 + S.p[1] * 0.1);
    const outw = norm([S.p[0], 0, S.p[2]]), tang = [-outw[2], 0, outw[0]];
    const nfn = (q, p) => norm([p[0] - centre[0], (p[1] - centre[1]) * 0.8 + 4, p[2] - centre[2]]);
    const rad = Math.hypot(S.p[0], S.p[2]);
    const ao = clamp(0.55 + (rad / RAD) * 0.45 + (S.p[1] - 10) * 0.02, 0.5, 1);
    // crown tufts
    if (!L.whip) {
      g.m('willow_leaf'); const v = r.range(0.8, 1.1); g.c(v, v, v * 0.95); g.ao(ao);
      const n = clump < -0.35 ? 1 : g.hi ? 3 : g.lo ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const c = add(mix3(S.o, S.p, 0.4 + k * 0.3), [0, 0.6, 0]), s = r.range(1.6, 2.5) * grow_, a = r() * TAU;
        const rt = [Math.cos(a) * s, r.range(-0.3, 0.3) * s, Math.sin(a) * s], upv = mul(norm([outw[0] * 0.8 + r.range(-0.6, 0.6), k === 2 ? 0.6 : 1, outw[2] * 0.8 + r.range(-0.6, 0.6)]), s);
        g.anim(AN.STRAND, r(), 0.25, 0.3);
        g.card('spray', c, rt, upv, (p) => nfn(0, p), 0.5, 0.2);
      }
    }
    if (clump < -0.3 && !L.whip) { g.still(); return; }
    const ns = L.whip ? 1 : g.hi ? 3 : 1;
    for (let k = 0; k < ns; k++) {
      const o = mix3(S.mid, S.p, r.range(0.2, 1.1));
      const floor = L.whip ? 1.0 : r.range(2.2, 6.5) + (rad < 9 ? 4 : 0);
      const len_ = Math.min(o[1] - floor, r.range(4.5, 11) * (L.whip ? 0.5 : 1)); if (len_ < 1.5) continue;
      const segs = g.hi ? 5 : g.lo ? 2 : 3, bulge = r.range(0.6, 1.8), path = [];
      for (let q = 0; q <= segs; q++) { const u = q / segs; path.push([o[0] + outw[0] * bulge * Math.sqrt(u), o[1] + 0.3 - u * len_, o[2] + outw[2] * bulge * Math.sqrt(u)]); }
      const a = r.range(-0.9, 0.9), side = norm([tang[0] * Math.cos(a) + outw[0] * Math.sin(a), 0, tang[2] * Math.cos(a) + outw[2] * Math.sin(a)]);
      const bare = L.whip || r() < 0.12, ph = r();
      g.m(bare ? 'willow_withy' : 'willow_leaf'); const v = r.range(0.75, 1.1); g.c(v, v, v);
      const wdt = clamp(len_ * 0.55, 2.0, 4.0) * grow_ * (bare ? 0.8 : 1);
      g.ribbon(bare ? 'withy' : 'willow', path, side, (u) => wdt * (0.6 + 0.4 * Math.sin(Math.min(1, u * 2) * 1.57)), { n: nfn, pv: (u) => { g.anim(AN.STRAND, ph, 0.5 + len_ * 0.08, u); g.ao(ao * (0.8 + 0.2 * u)); } });
      if (!bare && r() < (g.hi ? 0.6 : 0.5)) g.ribbon('withy', path, norm(cross(side, [0, 1, 0])), wdt * 0.7, { n: nfn, pv: (u) => g.anim(AN.STRAND, ph, 0.5 + len_ * 0.08, u) });
    }
    g.still();
  });
  g.still(); g.ao(1); g.c(1); g.bone(null);
}

export default function buildWillow(S, ctx) {
  const W = S.plan.grounds.whomping_willow; if (!W) return;
  const [cx, cz] = W.center, cy = S.H(cx, cz), RAD = (W.radius || 16) * 1.05, HT = (W.height || 20) * 1.15;
  const F = S.frame(cx, cz, 0, cy); F.tag = 'grounds:willow';
  // the tunnel mouth faces the passing track
  const path = S.plan.pathById.to_willow;
  const q = path ? S.plan.geom.polylineNearest(cx, cz, path.samples) : { x: cx + 10, z: cz };
  const faceA = Math.atan2(q.z - cz, q.x - cx), fd = [Math.cos(faceA), 0, Math.sin(faceA)];
  const T = grow('whomping', RAD, HT, faceA);

  const bones = ctx.scene.allocBones(T.bones.length);
  const D = [160, 500, 4000];
  const lods = D.map((distance, l) => { const g = new Geo(l, 32768, 'willow'); meshTree(g, T, RAD, HT); return { mesh: S.mesh(g, 'willow.' + l), distance }; });
  S.batches.push(ctx.scene.add(lods, { name: 'grounds.willow', position: [cx, cy, cz], bones, boundsPadding: 12, shadowDistance: 900 }));

  // ---- roots, hollow and scarred ground (static) ----
  const knot = [fd[0] * 3.4 - fd[2] * 2.4, 1.7, fd[2] * 3.4 + fd[0] * 2.4];
  const mouth = [fd[0] * 4.2, 0, fd[2] * 4.2];
  S.build('willow_roots', F, (g) => {
    const R = rng('roots');
    patch(g, S, F, 0, 0, 9, 8, { mat: 'earth', n: g.hi ? 36 : 14, rings: 6, rag: 0.4, lift: 0.08, seed: 11, tint: 0.9 });
    for (let i = 0; i < 6; i++) { const a = i * 2.4, r = R.range(8, RAD * 0.8); patch(g, S, F, Math.cos(a) * r, Math.sin(a) * r, R.range(2, 4.5), R.range(1.5, 3.5), { mat: 'earth', n: g.hi ? 16 : 8, rings: 3, rag: 0.45, lift: 0.07, seed: i * 3.1, tint: 0.9 }); }
    g.m('bark_willow');
    const NR = 11;
    for (let i = 0; i < NR; i++) {
      const a = faceA + 0.6 + (i / (NR - 1)) * (TAU - 1.2) + R.range(-0.1, 0.1), L = R.range(7, 13), r0 = R.range(0.8, 1.3), w = R.range(-0.4, 0.4);
      const pts = [];
      for (let k = 0; k <= 6; k++) { const t = k / 6, r = lerp(1.8, L, t), aa = a + w * t + Math.sin(t * 5 + i) * 0.08, x = Math.cos(aa) * r, z = Math.sin(aa) * r; pts.push([x, F.g(x, z) + lerp(1.6, -0.35, Math.pow(t, 0.6)) + Math.sin(t * 9 + i) * 0.15 * (1 - t), z]); }
      if (g.lo && i % 2) continue;
      g.c(0.85); g.moss(0.5);
      g.tube(spline(pts, g.seg(14, 4)), (t) => r0 * (1 - t * 0.85), { seg: g.seg(9, 4), rfn: g.hi ? (an, t) => 1 + 0.15 * Math.sin(an * 3 + t * 8 + i) : null });
      if (g.hi) for (let k = 0; k < 2; k++) { const o = pts[2 + k * 2], aa = a + (k ? 0.6 : -0.6), l2 = R.range(2, 4); const e = [o[0] + Math.cos(aa) * l2, 0, o[2] + Math.sin(aa) * l2]; e[1] = F.g(e[0], e[2]) - 0.2; const m = mix3(o, e, 0.5); m[1] = F.g(m[0], m[2]) + 0.12; g.tube(spline([o, m, e], 5), (t) => 0.3 * (1 - t) + 0.05, { seg: 5 }); }
    }
    g.moss(0);
    // arching roots over the tunnel mouth
    g.in(mouth[0], F.g(mouth[0], mouth[2]), mouth[2], Math.atan2(fd[0], fd[2]), () => {
      g.m('dark'); g.c(1);
      g.surf(10, 4, (u, v) => { const a = u * Math.PI; return [Math.cos(a) * 1.3 * (1 - v * 0.5), Math.sin(a) * 1.5 * (1 - v * 0.4) - 0.2, 0.6 - v * 2.2]; });
      g.surf(10, 1, (u, v) => { const a = u * Math.PI; return [Math.cos(a) * 1.25 * v, Math.sin(a) * 1.45 * v - 0.2, 0.2]; }, { flip: true });
      g.m('bark_willow'); g.c(0.8); g.moss(0.5);
      for (let k = 0; k < 4; k++) { const z = 0.7 - k * 0.6, s = 1 + k * 0.08; g.tube(spline([[-2.6, -0.4, z + 1.2], [-1.6, 0.6, z + 0.3], [-0.9, 1.6 * s, z], [0.2, 1.9 * s, z - 0.2], [1.2, 1.4 * s, z], [1.7, 0.5, z + 0.4], [2.8, -0.4, z + 1.0]], g.seg(14, 6)), (t) => 0.28 + 0.2 * Math.abs(t - 0.5) * 2 - k * 0.02, { seg: g.seg(8, 4) }); }
      g.moss(0);
    });
    // the knot
    g.m('bark_willow'); g.c(1, 0.95, 0.85); g.ball(knot[0], knot[1], knot[2], 0.42, 10, 1.1);
    if (g.hi) { g.push(); g.transform(knot, Math.atan2(knot[0], knot[2])); g.rotateX(Math.PI / 2); g.torus(0, 0.3, 0, 0.3, 0.1, 12, 5); g.m('endgrain'); g.c(0.5); g.ball(0, 0.36, 0, 0.16, 8, 0.6); g.pop(); }
    g.c(1);
    if (g.lo) return;
    // gouges, splintered branches, stones
    for (let i = 0; i < 26; i++) {
      const a = R() * TAU, r = R.range(6, RAD + 4), x = Math.cos(a) * r, z = Math.sin(a) * r, b = R() * TAU, l = R.range(0.8, 3.2);
      const x2 = x + Math.cos(b) * l, z2 = z + Math.sin(b) * l;
      if (S.clear(cx + x, cz + z) < 0.5) continue;
      log(g, [x, F.g(x, z) + 0.12, z], [x2, F.g(x2, z2) + 0.1 + (i % 4 === 0 ? 0.4 : 0), z2], R.range(0.05, 0.16), { mat: 'bark_willow', seg: 5 });
    }
    for (let i = 0; i < 9; i++) { const a = R() * TAU, r = R.range(5, RAD); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (S.clear(cx + x, cz + z) > 1) rock(g, x, F.g(x, z) - 0.1, z, R.range(0.3, 0.9)); }
  }, { lods: [120, 400, 1500], ground: false, shadow: 200 });
  F.cyl(0, -2, 0, 3.4, 12);
  S.col(ctx.collision.addSphere([cx, cy + HT * 0.65, cz], RAD * 0.55, { tag: 'grounds:willow', walkable: false }));
  S.occupy(cx, cz, RAD + 6);

  // warning board where the track enters the clearing
  if (path) {
    const sm = path.samples; let k = q.i; while (k > 0 && Math.hypot(sm[k][0] - cx, sm[k][2] - cz) < 38) k--;
    const a = sm[k], b = sm[k + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, x = a[0] - (dz / l) * 2.2, z = a[2] + (dx / l) * 2.2, y = S.H(x, z);
    S.chunk(x, z, (g) => g.in(x, y, z, Math.atan2(-dx, -dz) + 0.3, () => { g.rotateZ(0.06); g.m('timber_grey'); g.beam([0, -0.5, 0], [0, 1.9, 0], 0.12); signBoard(g, 'keepout', 0, 1.6, 1.3, 0.1); }), 'small');
  }

  // ---- animation ----
  const B = T.bones, N = B.length;
  const M = B.map(ident), tmp = ident(), tmp2 = ident(), tmp3 = ident();
  for (const b of B) if (b.dir) { const h = norm([b.dir[0], 0, b.dir[2]]); b.side = [h[2], 0, -h[0]]; } // positive rotation about `side` lowers the limb
  const st = { ag: 0, target: 0, provoke: 0, calm: 0, t: 0, tx: cx + 20, tz: cz, whoosh: 0, acc: 0, enabled: true };
  const U = S.shading.U;

  const pose = () => {
    const t = st.t, ag = st.ag, wind = 0.6 + (ctx.world.wind?.strength || 0.3) * 1.2;
    const ta = Math.atan2(st.tz - cz, st.tx - cx);
    for (const arm of T.arms) {
      let da = arm.a - ta; da = Math.atan2(Math.sin(da), Math.cos(da));
      arm.face = smoothstep(1.9, 0.6, Math.abs(da)); arm.da = da;
      // strike cycle: slow wind-up, violent slam, recover
      const cyc = (t * arm.rate * 0.75 + arm.ph / TAU) % 1;
      let s; if (cyc < 0.55) s = -0.6 * smoothstep(0, 0.55, cyc); else if (cyc < 0.68) { const u = (cyc - 0.55) / 0.13; s = -0.6 + 1.8 * u * u; } else s = 1.2 - 1.2 * smoothstep(0.68, 1, cyc) + Math.sin((cyc - 0.68) * 60) * 0.08 * (1 - smoothstep(0.68, 0.85, cyc));
      arm.strike = s; arm.slam = cyc >= 0.68 && (arm.cyc ?? 0) < 0.68; arm.cyc = cyc;
    }
    for (let i = 1; i < N; i++) {
      const b = B[i], p = b.p;
      if (b.kind === 'trunk') {
        const idle = 0.012 * b.k * wind;
        let ax = Math.sin(t * 0.5 + b.ph) * idle, az = Math.cos(t * 0.41 + b.ph) * idle;
        // lean into the intruder and shudder
        const lean = ag * 0.1 * b.k * (0.7 + 0.3 * Math.sin(t * 2.3));
        ax += Math.cos(ta) * lean + Math.sin(t * 11 + b.ph) * 0.012 * ag; az += Math.sin(ta) * lean + Math.cos(t * 9.3) * 0.012 * ag;
        const m = Math.hypot(ax, az) || 1e-6;
        // tilting +Y toward (ax,az): axis = up x (ax,0,az) = (az,0,-ax)
        rotAbout(tmp, az / m, 0, -ax / m, m, p[0], p[1], p[2]);
        rotAbout(tmp2, 0, 1, 0, Math.sin(t * 1.7) * 0.06 * ag * b.k, p[0], p[1], p[2]);
        mulA(tmp3, tmp, tmp2);
      } else {
        const arm = b.arm, j = b.j / b.n;
        const whip = b.kind === 'whip', bough = b.kind === 'bough';
        let pitch = Math.sin(t * 0.7 * b.f + b.ph - j * 2) * (0.018 + j * 0.03) * wind * (bough ? 1.6 : 1);
        let yaw = Math.sin(t * 0.53 * b.f + b.ph * 1.3 - j) * (0.015 + j * 0.025) * wind;
        if (ag > 0.001) {
          const lag = Math.sin(t * (5 + b.f * 3) + b.ph - j * 3);
          if (bough) { pitch += lag * 0.3 * ag; yaw += Math.cos(t * 6.1 * b.f + b.ph) * 0.25 * ag; }
          else {
            const drive = (0.5 + 0.5 * arm.face) * ag;
            const amp = whip ? 0.2 : arm.inner ? 0.14 : 0.17;
            pitch += arm.strike * amp * (arm.strike < 0 ? 1.4 : 1) * drive * (b.j === 0 ? 1.3 : 0.8) + lag * 0.05 * ag * (0.5 + j);
            yaw += clamp(arm.da, -1, 1) * 0.12 * arm.face * ag + Math.sin(t * 3.1 * b.f + arm.ph - j * 2.5) * (whip ? 0.25 : 0.2) * ag;
          }
        }
        rotAbout(tmp, b.side[0], 0, b.side[2], pitch, p[0], p[1], p[2]);
        rotAbout(tmp2, 0, 1, 0, yaw, p[0], p[1], p[2]);
        mulA(tmp3, tmp2, tmp);
      }
      mulA(M[i], M[b.parent], tmp3);
    }
    const f = bones.data; let o = bones.offset;
    for (let i = 0; i < N; i++, o += 12) f.set(M[i], o);
    bones.markDirty();
    U[0] = ag;
  };

  const sense = () => {
    const c = ctx.camera.position, d = Math.hypot(c[0] - cx, c[2] - cz), dy = c[1] - cy;
    const near = d < RAD + 16 && dy < HT + 15;
    if (near) { st.tx = c[0]; st.tz = c[2]; }
    st.target = st.calm > 0 || !st.enabled ? 0 : st.provoke > 0 ? 1 : near ? clamp(1.25 - (d - RAD * 0.6) / (RAD + 6), 0.45, 1) : 0;
    return d;
  };
  const update = (dt) => {
    st.t += dt; st.provoke = Math.max(0, st.provoke - dt); st.calm = Math.max(0, st.calm - dt);
    const d = sense();
    const was = st.ag;
    st.ag += (st.target - st.ag) * (1 - Math.exp(-(st.target > st.ag ? 3 : 0.8) * dt));
    if (st.ag < 0.001 && st.target === 0) st.ag = 0;
    if (was < 0.2 && st.ag >= 0.2) ctx.events.emit('willow:thrash', { position: [cx, cy, cz], active: true });
    if (was >= 0.2 && st.ag < 0.2) ctx.events.emit('willow:thrash', { position: [cx, cy, cz], active: false });
    st.acc += dt;
    if (d > 1500 || (d > 500 && st.acc < 0.1)) return;
    st.acc = 0; pose();
    st.whoosh -= dt;
    if (st.ag > 0.5) for (const arm of T.arms) if (arm.slam && arm.face > 0.5 && !arm.inner) {
      const r = arm.reach * 0.9, x = cx + Math.cos(arm.a) * r, z = cz + Math.sin(arm.a) * r, p = [x, S.H(x, z) + 0.3, z];
      if (st.whoosh <= 0) { st.whoosh = 0.7; ctx.events.emit('audio:play', { name: 'whoosh', position: p, volume: 0.8 }); ctx.events.emit('fx:burst', { kind: 'dust', position: p }); }
      ctx.particles?.emit?.({ position: [x, cy + 8, z], count: 6, speed: 4, life: 3, size: 0.12, sizeEnd: 0.1, color: [0.3, 0.3, 0.1], intensity: 1, additive: false, shape: 'leaf', gravity: 1.5, drag: 1.5, turbulence: 1 });
    }
  };
  S.updaters.push(update);
  S.settlers.push(() => { sense(); st.ag = st.target; pose(); });
  (S.always ||= []).push((dt) => { if (dt === 0 && ctx.isCapture) { sense(); if (Math.abs(st.target - st.ag) > 0.01) { st.ag = st.target; pose(); } } });

  const api = {
    get position() { return [cx, cy, cz]; }, get agitation() { return st.ag; }, radius: RAD + 16,
    provoke(sec = 8, target) { st.provoke = sec; st.calm = 0; if (target) { st.tx = target[0]; st.tz = target[2]; } else { st.tx = ctx.camera.position[0]; st.tz = ctx.camera.position[2]; } if (ctx.isCapture) { sense(); st.ag = 1; st.t += 0.37; pose(); S.shading.flush(); } },
    calm(sec = 30) { st.calm = sec; st.provoke = 0; if (ctx.isCapture) { st.ag = 0; st.target = 0; pose(); S.shading.flush(); } },
    setEnabled(v) { st.enabled = !!v; },
  };
  S.api.willow = api; S.api.provokeWillow = (s, t) => api.provoke(s, t); S.api.calmWillow = (s) => api.calm(s);
  ctx.events.on('willow:provoke', (e) => api.provoke(e?.duration || 8, e?.position));
  ctx.interact.register({ id: 'grounds.willow_knot', kind: 'secret', position: F.w(...knot), radius: 0.8, prompt: '按树结 Press the knot', state: { open: false, locked: true }, tags: ['grounds', 'press_knot'],
    actions: { use: () => { api.calm(40); ctx.events.emit('audio:play', { name: 'secret_open', position: F.w(...knot) }); }, open: () => api.calm(40), unlock: () => api.calm(40) } });

  const door = F.w(fd[0] * 6, F.g(fd[0] * 6, fd[2] * 6), fd[2] * 6);
  S.renav('ext:whomping_willow', door);
  S.place('whomping_willow', W.name, door, { radius: RAD, knot: F.w(...knot), tunnel: F.w(...mouth), reach: RAD + 16 });
  S.view('willow', [cx + 30, cy + 4, cz + 34], [cx, cy + 10, cz], 58);
  S.view('willow_near', [cx + fd[0] * 24 - fd[2] * 10, cy + 3, cz + fd[2] * 24 + fd[0] * 10], [cx, cy + 8, cz], 68);
  S.view('willow_far', [cx + 90, cy + 45, cz + 150], [cx, cy + 8, cz], 40);
}
