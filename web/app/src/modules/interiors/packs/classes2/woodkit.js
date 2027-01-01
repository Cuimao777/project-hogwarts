// Trees, foliage, stumps and undergrowth for the enchanted clearing.
import { PI, HP, TAU, c2, ART, clamp, lerp, smoothstep, curve, smooth, v3, rng, noise, fbm, mul, jit, st, ell, limb, auv, artDiscH } from './util.js';
import { LEAF, FERN, RINGS } from './layers.js';

const BARK = c2('bark'), BARKG = c2('barkg'), MATTE = c2('fmatte');

/**
 * Organic tube along a smoothed path with fluting and per-vertex moss.
 * o: {seg, n, r(t)->radius, flute, flutes, seed, moss(t, n, p)->0..1, ao(t), flat, cap}
 */
export function bough(g, ctrl, r0, r1, o = {}) {
  if (g.dry) return g;
  const seg = g.seg(o.seg || 8, 4), n = g.lod ? Math.max(1, (o.n || 3) >> 1) : o.n || 3;
  const P = n > 1 && ctrl.length > 2 ? smooth(ctrl, n) : ctrl, N = P.length;
  const seed = o.seed || 0, fl = o.flute || 0, nf = o.flutes || 5, flat = o.flat || 1;
  let T = v3.norm(v3.sub(P[1], P[0]));
  let S = v3.norm(v3.cross(T, Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const base = g.vcount, W = seg + 1; let acc = 0;
  const circ = Math.max(0.3, r0 * TAU);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), p = P[i];
    T = v3.norm(v3.sub(P[Math.min(N - 1, i + 1)], P[Math.max(0, i - 1)]));
    S = v3.norm(v3.mad(S, T, -v3.dot(S, T)));
    const U = v3.cross(S, T);
    if (i) acc += v3.dist(p, P[i - 1]);
    const r = o.r ? o.r(t, p) : lerp(r0, r1, t);
    const ao = o.ao ? o.ao(t, p) : 1, fk = fl * (o.fluteAt ? o.fluteAt(t, p) : 1);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU, c = Math.cos(a), sn = Math.sin(a);
      let k = 1;
      if (fl) k += fk * (Math.sin(a * nf + seed + acc * 0.4) * 0.6 + Math.sin(a * 2 + acc * 1.7 + seed * 3) * 0.45 + Math.sin(a * 3 - acc * 2.9 + seed) * 0.3);
      const dx = S[0] * c + U[0] * sn, dy = S[1] * c + U[1] * sn, dz = S[2] * c + U[2] * sn;
      const x = p[0] + (S[0] * c + U[0] * sn * flat) * r * k, y = p[1] + (S[1] * c + U[1] * sn * flat) * r * k, z = p[2] + (S[2] * c + U[2] * sn * flat) * r * k;
      g.extra(ao, 0, 0, o.moss ? clamp(o.moss(t, dy, x, y, z, dx, dz), 0, 1) : 0);
      g.vertex(x, y, z, dx, dy, dz, (s / seg) * circ, acc);
    }
  }
  g.extra(1, 0, 0, 0);
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * W + s; g.quadIdx(a, a + W, a + W + 1, a + 1); }
  return g;
}

// ------------------------------------------------------------------ foliage cards
const SPRAYS = [LEAF.a, LEAF.b, LEAF.c];
/**
 * A foliage card rooted at p, growing along `dir`, spanning `side`. Bent along its length.
 * nrm: shading normal.
 */
export function card(g, rect, p, dir, side, len, wid, o = {}) {
  const segs = o.segs || 2, bend = o.bend ?? 0.15, nrm = o.nrm || [0, 1, 0], wind = o.wind ?? 0.6, ao0 = o.ao0 ?? 0.6, ao1 = o.ao1 ?? 1;
  const fn = v3.norm(v3.cross(side, dir));
  if (!ART.live) { fallbackCard(g, rect, p, dir, side, len, wid, fn, nrm); return; }
  const b = g.vcount, anchor = o.center ? -0.5 : 0;
  for (let j = 0; j <= segs; j++) {
    const v = j / segs, t = v + anchor, off = bend * len * (o.center ? (v - 0.5) * (v - 0.5) * 4 - 0.5 : v * v);
    const cx = p[0] + dir[0] * len * t + fn[0] * off, cy = p[1] + dir[1] * len * t + fn[1] * off, cz = p[2] + dir[2] * len * t + fn[2] * off;
    g.extra(lerp(ao0, ao1, o.center ? 1 - Math.abs(v - 0.5) : v), wind * (o.center ? 0.6 + 0.4 * Math.abs(v - 0.5) * 2 : v), 0, 0);
    for (let i = 0; i < 2; i++) { const s = (i - 0.5) * wid, uv = auv(rect, i, o.flipV ? 1 - v : v); g.vertex(cx + side[0] * s, cy + side[1] * s, cz + side[2] * s, nrm[0], nrm[1], nrm[2], uv[0], uv[1]); }
  }
  for (let j = 0; j < segs; j++) { const a = b + j * 2; g.quadIdx(a, a + 1, a + 3, a + 2); }
  g.extra(1, 0, 0, 0);
}
function fallbackCard(g, rect, p, dir, side, len, wid, fn, nrm) {
  // a few opaque leaf diamonds in place of the cutout
  const at = (u, v) => [p[0] + dir[0] * len * v + side[0] * wid * u, p[1] + dir[1] * len * v + side[1] * wid * u, p[2] + dir[2] * len * v + side[2] * wid * u];
  const k = rect === FERN.fern || rect === FERN.grass ? 0.5 : 1;
  for (const [u, v, s] of [[0, 0.45, 0.42], [-0.22, 0.7, 0.26], [0.22, 0.62, 0.26]]) {
    const q = [at(u, v - s), at(u + s * k, v), at(u, v + s), at(u - s * k, v)];
    g.face(q[0], q[1], q[2], q[3], fn); g.face(q[0], q[1], q[2], q[3], [-fn[0], -fn[1], -fn[2]]);
  }
}
const perp = (d, a) => { const h = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; const s = v3.norm(v3.cross(d, h)), u = v3.cross(s, d); return v3.add(v3.scale(s, Math.cos(a)), v3.scale(u, Math.sin(a))); };
const leafTint = (R, k = 1) => { const v = (0.72 + R() * 0.28) * k, w = R(); return [Math.min(1, v * (0.88 + w * 0.18)), v, Math.min(1, v * (1.1 - w * 0.3))]; };

/** Cluster of leaf sprays around a point. */
export function clump(g, R, c, rad, n = 7, o = {}) {
  g.m(c2('leaf'));
  const flat = o.flat ?? 0.6, k = o.k ?? 1, set = o.set || SPRAYS;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, e = (R() - 0.5) * 1.6;
    const d = v3.norm([Math.cos(a) * Math.cos(e), Math.sin(e) * flat - (o.droop || 0), Math.sin(a) * Math.cos(e)]);
    const len = rad * (1.1 + R() * 0.6), p = [c[0] - d[0] * len * 0.3 + jit(R, rad * 0.3), c[1] - d[1] * len * 0.3 + jit(R, rad * 0.2), c[2] - d[2] * len * 0.3 + jit(R, rad * 0.3)];
    g.c(leafTint(R, k));
    card(g, set[(R() * set.length) | 0], p, d, perp(d, jit(R, o.roll ?? 0.9)), len, len, { nrm: v3.norm([d[0] * 0.6, 0.8, d[2] * 0.6]), bend: 0.12 + R() * 0.12, ao0: o.ao0 ?? 0.55, ao1: o.ao1 ?? 1, wind: o.wind ?? 0.7 });
  }
  if (o.core !== false) for (let i = 0; i < (o.core || 2); i++) {
    const a = R() * TAU + i * 1.6, d = v3.norm([Math.cos(a), jit(R, 0.4), Math.sin(a)]);
    g.c(leafTint(R, k * 0.85));
    card(g, LEAF.d, c, d, perp(d, (o.upright ? 1.2 : 0.35 + i * 0.7) + jit(R, 0.3)), rad * 1.35, rad * 1.35, { center: true, bend: 0.25, ao0: 0.65, ao1: 0.85, nrm: [0, 1, 0] });
  }
  g.c(1);
}
/** Hanging ivy. */
export function ivy(g, R, p, yaw, len, wid = len * 0.8) {
  g.m(c2('leaf')).c(leafTint(R, 0.9));
  const side = [Math.cos(yaw), 0, -Math.sin(yaw)];
  card(g, FERN.ivy, p, [0, -1, 0], side, len, wid, { flipV: true, segs: 3, bend: 0.06, nrm: [Math.sin(yaw), 0.5, Math.cos(yaw)], ao0: 0.6, ao1: 1, wind: 1 });
  g.c(1);
}

// ------------------------------------------------------------------ trees
/**
 * A tree. Returns nothing; foliage clumps are appended through o.leaf(c, rad).
 * o: {h, r, lean:[x,z], seed, grey, branches, reach, dir (preferred branch angle), spread, top}
 */
export function tree(g, x, z, o = {}) {
  const R = rng(o.seed || 1), h = o.h || 5.4, r = o.r || 0.35, lean = o.lean || [jit(R, 0.4), jit(R, 0.4)], seed = (o.seed || 1) * 3.1;
  const mat = o.grey ? BARKG : BARK, fork = o.fork || 2.6 + R() * 0.8;
  const at = (y) => { const t = y / h; return [x + lean[0] * t * t * 1.5 + Math.sin(y * 0.9 + seed) * 0.06 * r * 3 * t, y, z + lean[1] * t * t * 1.5 + Math.cos(y * 0.7 + seed) * 0.06 * r * 3 * t]; };
  const mossDir = R() * TAU, mx = Math.cos(mossDir), mz = Math.sin(mossDir);
  g.m(mat).c(o.tint || [1, 1, 1]);
  const ctrl = [-0.1, 0.25, 0.7, 1.5, 2.5, 3.5, 4.5, h + 0.1].filter((y, i, a) => y < h || i === a.length - 1).map(at);
  const flare = o.flare ?? 0.7;
  bough(g, ctrl, r, r * 0.6, {
    seg: r > 0.5 ? 18 : r > 0.25 ? 12 : 7, n: 3, seed, flute: o.grey ? 0.08 : 0.12, flutes: r > 0.5 ? 7 : 5,
    fluteAt: (t, p) => 0.6 + 1.6 * Math.exp(-Math.max(0, p[1]) * 2.2),
    r: (t, p) => r * (1 - 0.35 * clamp(p[1] / h, 0, 1)) * (1 + flare * Math.exp(-Math.max(0, p[1]) * 3.2)),
    moss: (t, dy, px, py, pz, dx, dz) => (o.moss ?? 0.8) * (1 - smoothstep(0.2, 2.6, py)) * (0.55 + 0.45 * (dx * mx + dz * mz)) + 0.12,
    ao: (t, p) => 0.55 + 0.45 * smoothstep(0, 1.2, p[1]) - 0.3 * smoothstep(3.5, 5.4, p[1]),
  });
  // roots
  const nr = o.roots ?? (r > 0.5 ? 7 : r > 0.25 ? 5 : 3);
  for (let i = 0; i < nr; i++) {
    const a = (i / nr) * TAU + R() * 0.7, L = r * (2.2 + R() * 1.8) * (o.rootLen || 1), c = Math.cos(a), s = Math.sin(a), w = jit(R, 0.4);
    if (o.rootOk && !o.rootOk(x + c * L, z + s * L)) continue;
    const q = (d, y, k = 0) => [x + c * d - s * k, y, z + s * d + c * k];
    bough(g, [q(r * 0.5, r * 1.3), q(r * 1.15, r * 0.45, w * 0.2), q(r + L * 0.45, 0.07, w), q(r * 0.6 + L, -0.06, w * 1.6)], r * 0.42, r * 0.06, { seg: 6, n: 3, seed: seed + i, flute: 0.15, flutes: 3, moss: (t, dy) => 0.5 + dy * 0.5, ao: () => 0.75 });
  }
  // boughs
  const nb = o.branches ?? 4, reach = o.reach || 2.6, tips = [];
  for (let i = 0; i < nb; i++) {
    const a = o.dir !== undefined ? o.dir + ((i / Math.max(1, nb - 1)) - 0.5) * (o.spread || 2.4) + jit(R, 0.25) : (i / nb) * TAU + R();
    const y0 = fork + (i / nb) * 1.3 + R() * 0.3, L = reach * (0.7 + R() * 0.5), c = Math.cos(a), s = Math.sin(a), p0 = at(Math.min(y0, h - 0.8));
    const top = Math.min(o.top || 4.9, 5.2), w = jit(R, 0.5);
    let e = [p0[0] + c * L - s * w, Math.min(top, p0[1] + 0.9 + R() * 0.8), p0[2] + s * L + c * w];
    if (o.clampP) e = o.clampP(e);
    const m1 = [lerp(p0[0], e[0], 0.35), lerp(p0[1], e[1], 0.6), lerp(p0[2], e[2], 0.35)], m2 = [lerp(p0[0], e[0], 0.7) + s * w * 0.5, lerp(p0[1], e[1], 0.95) + 0.1, lerp(p0[2], e[2], 0.7) - c * w * 0.5];
    const br = r * (0.5 - (i / nb) * 0.15);
    g.m(mat).c(o.tint || [1, 1, 1]);
    bough(g, [p0, m1, m2, e], br, 0.025, { seg: r > 0.5 ? 9 : 6, n: 3, seed: seed + i * 2, flute: 0.08, flutes: 3, r: (t) => lerp(br, 0.025, Math.pow(t, 0.8)), moss: (t, dy) => 0.25 + Math.max(0, dy) * 0.6 * (1 - t), ao: () => 0.8 });
    tips.push([e, 1], [m2, 0.8]);
    for (let k = 0; k < 2; k++) {
      const b = a + (k ? 0.7 : -0.7) + jit(R, 0.3), l2 = L * (0.35 + R() * 0.2), f = k ? m2 : v3.lerp(m1, m2, 0.5);
      let e2 = [f[0] + Math.cos(b) * l2, Math.min(top + 0.1, f[1] + jit(R, 0.4)), f[2] + Math.sin(b) * l2];
      if (o.clampP) e2 = o.clampP(e2);
      bough(g, [f, [lerp(f[0], e2[0], 0.5), lerp(f[1], e2[1], 0.5) + 0.12, lerp(f[2], e2[2], 0.5)], e2], br * 0.4, 0.012, { seg: 4, n: 2, ao: () => 0.75 });
      tips.push([e2, 0.8]);
    }
  }
  g.c(1);
  if (o.leaf) for (const [p, k] of tips) o.leaf(p, k, R);
  return { at, tips };
}

// ------------------------------------------------------------------ ground cover
export function fern(g, R, s = 1, n = 8) {
  g.m(c2('leaf'));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.5, L = s * (0.6 + R() * 0.4), up = 0.7 + R() * 0.6, c = Math.cos(a), sn = Math.sin(a);
    g.c(leafTint(R));
    if (!ART.live) { const d = v3.norm([c, up * 0.6, sn]); fallbackCard(g, FERN.fern, [0, 0, 0], d, [-sn, 0, c], L, L * 0.5, [0, 1, 0]); continue; }
    const segs = 4, b = g.vcount, W = L * 0.5;
    for (let j = 0; j <= segs; j++) {
      const t = j / segs, d = L * t * 0.85, y = L * (up * t - (up * 0.75) * t * t) + 0.02;
      g.extra(0.5 + 0.5 * t, t * 0.8, 0, 0);
      for (let k = 0; k < 2; k++) { const q = (k - 0.5) * W, uv = auv(FERN.fern, k, t); g.vertex(c * d - sn * q, y + (k ? 0.02 : -0.02) * t, sn * d + c * q, c * 0.3, 0.95, sn * 0.3, uv[0], uv[1]); }
    }
    for (let j = 0; j < segs; j++) { const q = b + j * 2; g.quadIdx(q, q + 1, q + 3, q + 2); }
  }
  g.extra(1, 0, 0, 0); g.c(1);
}
export function tuft(g, R, s = 0.5, n = 4) {
  g.m(c2('leaf'));
  const a0 = R() * 3;
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU, c = Math.cos(a), sn = Math.sin(a); g.c(leafTint(R, 0.9)); card(g, FERN.grass, [c * 0.05, -0.03, sn * 0.05], v3.norm([c * 0.45, 1, sn * 0.45]), [-sn, 0, c], s * (0.7 + R() * 0.4), s * 1.5, { segs: 2, bend: 0.1, ao0: 0.5, wind: 0.8 }); }
  g.c(1);
}
export function shrub(g, R, s = 1) {
  g.m(BARK); for (let i = 0; i < 4; i++) { const a = i * 1.7; limb(g, [[0, 0, 0], [Math.cos(a) * 0.2 * s, 0.4 * s, Math.sin(a) * 0.2 * s], [Math.cos(a) * 0.4 * s, 0.8 * s, Math.sin(a) * 0.4 * s]], 0.025 * s, 0.008, 4, 2); }
  clump(g, R, [0, 0.6 * s, 0], 0.7 * s, 12, { flat: 0.9, droop: -0.35, core: 3, upright: true, ao0: 0.5 });
}
/** Mossy rock. */
export function rock(g, x, y, z, rx, ry, rz, seed = 0, moss = 0.8) {
  const k = seed % 6;
  st(g, 'rock' + k + moss, (q) => {
    q.m(c2('rock'));
    q.surf(12, 7, (u, v) => {
      const a = u * TAU, b = lerp(-0.35, HP, v), c = Math.cos(b);
      const n = 1 + 0.3 * fbm(Math.cos(a) * 1.1 * (0.4 + c) + k * 7, Math.sin(a) * 1.1 * (0.4 + c) + b * 1.3, k) ;
      const yy = Math.sin(b); return [Math.cos(a) * c * n, (yy > 0.6 ? 0.6 + (yy - 0.6) * 0.6 : yy) * n, Math.sin(a) * c * n];
    }, { facing: [0, 1, 0], wrap: true, su: 4, sv: 2, onVertex: (qq, u, v) => qq.extra(0.5 + 0.5 * smoothstep(0.1, 0.6, v), 0, 0, moss * smoothstep(0.3, 0.8, v)) });
    q.extra(1, 0, 0, 0);
  }, x, y, z, seed * 2.1, [rx, ry, rz]);
}
/** Cushion of moss. */
export function mossPad(g, x, y, z, r, h, seed = 0) {
  st(g, 'mpad' + (seed % 4), (q) => {
    q.m(c2('moss'));
    q.surf(14, 4, (u, v) => { const a = u * TAU, rr = Math.cos(v * HP) * (1 + 0.3 * noise(Math.cos(a) * 1.5 + 5, Math.sin(a) * 1.5, seed % 4)); return [Math.cos(a) * rr, Math.sin(v * HP) * 1.3 - 0.3, Math.sin(a) * rr]; }, { facing: [0, 1, 0], wrap: true, ao: (u, v) => 0.85 + 0.15 * v });
  }, x, y, z, seed, [r, h, r * 0.85]);
}

export function mushroom(g, x, y, z, s, col, glow) {
  g.m(MATTE).c(0.62, 0.56, 0.45); g.cyl(x, y, z, 0.014 * s, 0.01 * s, 0.07 * s, 5, 0);
  if (glow) g.m(c2('dim')).c(col); else g.m(MATTE).c(col);
  g.lathe([[0.012 * s, 0.06 * s], [0.045 * s, 0.062 * s], [0.04 * s, 0.08 * s], [0.02 * s, 0.097 * s], [0, 0.1 * s]], { x, y, z, seg: 8, smooth: true });
  g.c(1);
}
export function mushrooms(g, R, n = 6, col = [0.4, 0.2, 0.08], glow = false, spread = 0.15) {
  for (let i = 0; i < n; i++) { const a = R() * TAU, d = R() * spread; g.in(Math.cos(a) * d, 0, Math.sin(a) * d, [jit(R, 0.25), 0, jit(R, 0.25)], () => mushroom(g, 0, -0.01, 0, 0.7 + R() * 1.1, mul(col, 0.8 + R() * 0.3), glow)); }
}
/** Bracket fungi on a trunk surface, growing toward +z. */
export function brackets(g, R, n = 4) {
  for (let i = 0; i < n; i++) { const s = 0.5 + R() * 0.6; g.m(MATTE).c(mul([0.36, 0.27, 0.17], 0.7 + R() * 0.4)); g.in(jit(R, 0.12), i * 0.09 + R() * 0.04, -0.03, 0, () => g.lathe([[0, -0.01], [0.12, 0], [0.11, 0.02], [0, 0.04]], { seg: 8, arc: PI, phase: PI }), [s, s, s * 0.8]); }
  g.c(1);
}
/** Small woodland flowers. */
export function flowers(g, R, col, n = 9, kind = 0) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.15 + R() * 0.18, lx = jit(R, 0.05), lz = jit(R, 0.05);
    g.m(MATTE).c(0.08, 0.16, 0.04); g.rod([x, 0, z], [x + lx, h, z + lz], 0.005, 0.004, 3, false);
    g.face([x, 0, z], [x + 0.08, 0.08, z + 0.03], [x + 0.14, 0.1, z], [x + 0.08, 0.08, z - 0.03], [0, 1, 0]);
    g.c(mul(col, 0.8 + R() * 0.25));
    if (kind) for (let k = 0; k < 3; k++) g.lathe([[0.016, 0], [0, 0.03]], { x: x + lx + k * 0.014, y: h - k * 0.04 - 0.02, z: z + lz, seg: 4 });
    else for (let k = 0; k < 5; k++) { const b = (k / 5) * TAU, c = Math.cos(b), s = Math.sin(b), px = x + lx, pz = z + lz; g.face([px, h, pz], [px + c * 0.025 - s * 0.012, h + 0.008, pz + s * 0.025 + c * 0.012], [px + c * 0.04, h + 0.012, pz + s * 0.04], [px + c * 0.025 + s * 0.012, h + 0.008, pz + s * 0.025 - c * 0.012], [0, 1, 0]); }
  }
  g.c(1);
}

// ------------------------------------------------------------------ stumps & logs
export function stump(g, r, h, seed, o = {}) {
  const R = rng(seed), ph = R() * 6, seg = g.lod ? 10 : 16;
  const wob = (a) => 1 + 0.09 * Math.sin(a * 2 + ph) + 0.05 * Math.sin(a * 3 + ph * 2) + 0.03 * Math.sin(a * 7 + ph);
  const md = R() * TAU, nr = 4 + (seed % 3), tilt = o.tilt ?? 0.03;
  const ty = (a) => Math.cos(a - ph) * tilt * r;
  g.m(o.grey ? BARKG : BARK).c(o.tint || [1, 1, 1]);
  const rows = [[-0.05, 1.5], [0.03, 1.32], [0.1, 1.15], [0.2, 1.05], [h * 0.7, 1.0], [h - 0.025, 0.99], [h, 0.95]];
  const b = g.vcount;
  for (const [y, k] of rows) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * TAU, c = Math.cos(a), s = -Math.sin(a), low = 1 - clamp(y / 0.2, 0, 1), rr = r * k * wob(a) * (1 + low * 0.3 * Math.pow(Math.max(0, Math.sin(a * nr + ph)), 1.5));
    g.extra(0.6 + 0.4 * clamp(y / 0.3, 0, 1), 0, 0, (o.moss ?? 0.7) * clamp(0.5 + 0.6 * Math.cos(a - md), 0, 1) * (1 - 0.4 * (y / h)));
    g.vertex(c * rr, y + (y > h * 0.5 ? ty(a) : 0), s * rr, c, 0.25 * low + (y === h ? 0.8 : 0), s, (i / seg) * r * TAU, y);
  }
  g.extra(1, 0, 0, 0);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const q = b + j * (seg + 1) + i; g.quadIdx(q, q + 1, q + seg + 2, q + seg + 1); }
  // cut face
  g.m(c2('rings')).c(o.top || [0.9, 0.9, 0.9]);
  const c0 = auv(RINGS.cut, 0.5, 0.5), t0 = g.vertex(0, h - 0.004, 0, 0, 1, 0, c0[0], c0[1]);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, c = Math.cos(a), s = -Math.sin(a), rr = r * 0.95 * wob(a), uv = auv(RINGS.cut, 0.5 + Math.cos(a + ph) * 0.47, 0.5 + Math.sin(a + ph) * 0.47); g.vertex(c * rr, h + ty(a), s * rr, 0, 1, 0, uv[0], uv[1]); }
  for (let i = 0; i < seg; i++) g.tri(t0, t0 + 1 + i, t0 + 2 + i);
  g.c(1);
  if (o.roots !== false && !g.lod) { g.m(o.grey ? BARKG : BARK); for (let i = 0; i < 3; i++) { const a = ph + i * 2.1 + R(), c = Math.cos(a), s = Math.sin(a), L = r * (1.5 + R() * 0.4); bough(g, [[c * r * 0.8, 0.12, s * r * 0.8], [c * r * 1.2, 0.04, s * r * 1.2], [c * L, -0.04, s * L]], r * 0.28, r * 0.1, { seg: 5, n: 2, moss: () => 0.6, ao: () => 0.7 }); } }
  if (o.fungus) g.in(Math.cos(md) * r, h * 0.3, -Math.sin(md) * r, Math.atan2(Math.cos(md), -Math.sin(md)), () => brackets(g, R, 3));
}
/** Fallen trunk along x. */
export function log(g, len, r, seed, o = {}) {
  const R = rng(seed), pts = curve(4, (t) => [(t - 0.5) * len, r * 0.8 + Math.sin(t * 3 + seed) * 0.03, Math.sin(t * 2.5 + seed) * 0.08]);
  g.m(BARK);
  bough(g, pts, r, r * 0.85, { seg: 12, n: 3, seed, flute: 0.08, flutes: 5, moss: (t, dy) => (o.moss ?? 0.9) * smoothstep(-0.2, 0.8, dy), ao: () => 0.9 });
  for (const [p, s, k] of [[pts[0], -1, 1], [pts[4], 1, 0.85]]) g.in(p[0] + s * 0.005, p[1], p[2], s * HP, () => { g.m(c2('rings')).c(0.7); g.in(0, 0, 0, [HP, 0, 0], () => artDiscH(g, RINGS.cut, 0, 0, 0, r * k * 0.97, 14, seed)); });
  g.c(1);
  if (o.stubs !== false) for (let i = 0; i < 3; i++) { const x = jit(R, len * 0.4), a = jit(R, 1.2); g.m(BARK); bough(g, [[x, r, 0], [x + 0.1, r + Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.8]], r * 0.25, r * 0.12, { seg: 5, n: 1 }); }
}

// ------------------------------------------------------------------ small crafted things
function herbBundle(g, col = [0.3, 0.36, 0.24]) {
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.012 + (i % 3) * 0.008; g.m(MATTE).c(mul(col, 0.7 + (i % 4) * 0.1)); g.rod([Math.cos(a) * d * 0.5, 0.03 + Math.sin(a) * d * 0.5, -0.16], [Math.cos(a) * d * 1.8, 0.04 + Math.sin(a) * d * 1.5, 0.14 + (i % 3) * 0.02], 0.008, 0.016, 4); }
  g.m(c2('fcloth')).c(0.5, 0.4, 0.25); g.rod([0, 0.032, -0.06], [0, 0.032, -0.03], 0.03, 0.03, 8, false); g.c(1);
}
function woodBowl(g, fill) {
  g.m(c2('fwood')); g.lathe([[0, 0], [0.07, 0], [0.13, 0.04], [0.16, 0.1], [0.145, 0.1], [0.11, 0.05], [0, 0.025]], { seg: 14, smooth: true });
  if (fill) for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 0.02 + (i / 14) * 0.1; g.m(MATTE).c(mul(fill, 0.7 + ((i * 7) % 5) * 0.08)); ell(g, Math.cos(a) * d, 0.07 + (1 - i / 14) * 0.04, Math.sin(a) * d, 0.025, 0.02, 0.025, 5); }
  g.c(1);
}
function pinecone(g) { g.m(MATTE).c(0.22, 0.13, 0.07); g.in(0, 0.035, -0.05, [HP, 0, 0], () => g.lathe(curve(8, (t) => [0.035 * Math.sin(t * PI) * (1 + (Math.round(t * 8) % 2) * 0.25), t * 0.11]), { seg: 7, flat: true })); g.c(1); }

export function registerWoodKit(K) {
  const D = (n, size, f, o = {}) => K.def('c2_' + n, f, { size, ...o });
  for (let i = 0; i < 4; i++) D('stump' + i, [0.6, 0.45, 0.6], (g) => stump(g, [0.24, 0.28, 0.22, 0.26][i], [0.44, 0.42, 0.46, 0.43][i], 20 + i * 7, { grey: false, tint: i === 2 ? [0.85, 0.85, 0.85] : [1, 1, 1], fungus: i === 3, moss: 0.55 + i * 0.15, tilt: 0.06, top: [[0.9, 0.88, 0.85], [0.8, 0.78, 0.75], [0.95, 0.92, 0.88], [0.75, 0.75, 0.7]][i] }), { seat: { kind: 'stool', h: 0.44 }, kind: 'seat', dist: 50 });
  D('logseat', [0.5, 0.4, 0.5], (g) => stump(g, 0.2, 0.36, 77, { moss: 0.3 }), { kind: 'seat' });
  D('herbs', [0.1, 0.08, 0.34], (g) => herbBundle(g), { kind: 'prop' });
  D('herbs2', [0.1, 0.08, 0.34], (g) => herbBundle(g, [0.42, 0.36, 0.2]), { kind: 'prop' });
  D('wbowl', [0.32, 0.12, 0.32], (g) => woodBowl(g, [0.35, 0.05, 0.06]), { kind: 'prop' });
  D('wbowl2', [0.32, 0.12, 0.32], (g) => woodBowl(g, [0.3, 0.36, 0.2]), { kind: 'prop' });
  D('cones', [0.25, 0.08, 0.25], (g) => { for (let i = 0; i < 3; i++) g.in(Math.cos(i * 2.1) * 0.07, 0, Math.sin(i * 2.1) * 0.07, i * 2, () => pinecone(g)); }, { kind: 'prop' });
  D('wstool', [0.5, 0.7, 0.5], (g) => stump(g, 0.22, 0.68, 91, { moss: 0.6 }), { solid: { r: 0.24, h: 0.68 } });
  // ground cover as instances; built lazily after the shader state is known
  for (let i = 0; i < 3; i++) D('fern' + i, [1.4, 0.7, 1.4], (g, R) => fern(g, R, 0.8 + i * 0.2, 7 + i * 2), { dist: 45, cast: false });
  for (let i = 0; i < 2; i++) D('tuft' + i, [0.6, 0.5, 0.6], (g, R) => tuft(g, R, 0.4 + i * 0.2), { dist: 40, cast: false });
  for (let i = 0; i < 2; i++) D('shrub' + i, [1.6, 1.3, 1.6], (g, R) => shrub(g, R, 1 + i * 0.3), { dist: 50, cast: false });
  D('shroom', [0.35, 0.2, 0.35], (g, R) => mushrooms(g, R, 6, [0.42, 0.22, 0.09]));
  D('shroom2', [0.35, 0.2, 0.35], (g, R) => mushrooms(g, R, 5, [0.5, 0.1, 0.05]));
  D('gshroom', [0.4, 0.2, 0.4], (g, R) => mushrooms(g, R, 8, [0.16, 0.28, 0.22], true, 0.2), { dist: 40 });
  D('gshroom2', [0.4, 0.2, 0.4], (g, R) => mushrooms(g, R, 7, [0.45, 0.33, 0.18], true, 0.18), { dist: 40 });
  D('flower', [0.7, 0.35, 0.7], (g, R) => flowers(g, R, [0.6, 0.58, 0.52], 8), { dist: 35 });
  D('flower2', [0.7, 0.35, 0.7], (g, R) => flowers(g, R, [0.3, 0.32, 0.6], 10, 1), { dist: 35 });
  D('flower3', [0.7, 0.35, 0.7], (g, R) => flowers(g, R, [0.7, 0.58, 0.25], 8), { dist: 35 });
  D('fsatchel', [0.4, 0.3, 0.2], (g) => { g.m(c2('fcloth')).c(0.3, 0.2, 0.12); g.soft(0, 0.13, 0, 0.36, 0.26, 0.14, 0.05, 0.02, 1); g.c(0.22, 0.14, 0.08); g.soft(0, 0.19, 0.075, 0.37, 0.17, 0.03, 0.012, 0, 1); g.c(1); }, { kind: 'prop' });
}
