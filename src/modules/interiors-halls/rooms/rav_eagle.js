// Sculpted bronze eagle for the Ravenclaw door knocker (also reused as an ornament).
// Origin on the mounting plane, +Z outward. About 0.56 m across at scale 1.
import { v3, lerp, saturate, smoothstep as ss, PI, TAU, spline, rng } from '../kit.js';
import { G, G2, lut, grid, path, loft, limb } from './rav_geo.js';

/** One carved feather from a to b. n = outward normal. */
function feather(k, a, b, w, n, o = {}) {
  const D = v3.sub(b, a), L = v3.len(D), T = v3.scale(D, 1 / L);
  const S = v3.norm(v3.cross(T, n)), N = v3.cross(S, T);
  const nu = o.nu || 4, nv = o.nv || 6, bend = o.bend || 0, lift = o.lift ?? 0.15, th = o.th ?? 0.22, round = o.round ?? 0.5;
  grid(k, nu, nv, (u, v, q) => {
    const s = u * 2 - 1;
    const prof = Math.pow(Math.sin(PI * Math.min(1, 0.12 + v * 0.88)), round) * (v > 0.6 ? 1 : 0.75 + 0.25 * (v / 0.6));
    const ww = w * 0.5 * Math.max(0.02, prof) * (s > 0 ? 1 : (o.asym ?? 0.8));
    const along = v * L, side = s * ww + bend * L * v * v;
    const ridgeH = (1 - Math.abs(s)) * w * th * prof + (Math.abs(s) < 0.01 ? w * 0.06 : 0);
    const up = ridgeH + lift * L * Math.sin(v * PI) * 0.3 - (o.curl || 0) * L * v * v;
    q.x = a[0] + T[0] * along + S[0] * side + N[0] * up;
    q.y = a[1] + T[1] * along + S[1] * side + N[1] * up;
    q.z = a[2] + T[2] * along + S[2] * side + N[2] * up;
    q.ao = 0.4 + 0.6 * ss(0, 0.6, v) * (1 - 0.35 * Math.abs(s));
    q.wear = (1 - Math.abs(s)) * 0.7 * v;
    q.c = (0.6 + 0.4 * ss(0.1, 0.8, v)) * (1 - 0.2 * Math.abs(s));
    q.s = u * w; q.t = along;
  }, { face: N, both: !!o.both });
}

function wing(k, sg, res, o) {
  // leading edge of the wing: shoulder -> wrist -> tip
  const sp = o.spread ?? 1;
  const E = spline([[0.035, 0.06, 0.055], [0.09, 0.1, 0.05], [0.135, 0.16, 0.042], [0.16, 0.22, 0.036], [0.175, 0.26, 0.032]].map(([x, y, z]) => [sg * x * sp, y, z]), 6);
  const at = (t) => { const f = saturate(t) * (E.length - 1), i = Math.min(E.length - 2, f | 0); return v3.lerp(E[i], E[i + 1], f - i); };
  const N = v3.norm([sg * 0.15, 0.05, 1]);
  const dirAt = (t) => { // feather direction fans from downward at the root to outward/up at the tip
    const ang = lerp(-1.5, 0.75, Math.pow(t, 1.1));
    return [sg * Math.cos(ang), Math.sin(ang), -0.04];
  };
  const lenAt = (t) => 0.12 + 0.06 * Math.sin(t * PI * 0.75) + 0.03 * t;
  const nv = res > 0.7 ? 7 : 4, nu = res > 0.7 ? 4 : 2;
  // under-web so no gaps show
  grid(k, 12, 4, (u, v, q) => {
    const p = at(u), d = dirAt(u), L = lenAt(u) * 0.75 * v;
    q.x = p[0] + d[0] * L; q.y = p[1] + d[1] * L; q.z = p[2] - 0.012 - 0.01 * v; q.ao = 0.4; q.c = 0.5;
  }, { face: [0, 0, 1], both: !!o.both });
  const row = (n, t0, t1, start, len, w, z, ex = {}) => {
    for (let i = n - 1; i >= 0; i--) {
      const t = lerp(t0, t1, n === 1 ? 0 : i / (n - 1)), p = at(t), d = dirAt(t), L = lenAt(t);
      const a = [p[0] + d[0] * L * start, p[1] + d[1] * L * start, p[2] + z + (n - i) * 0.0006];
      const b = [a[0] + d[0] * L * len, a[1] + d[1] * L * len, a[2] + d[2] * L * len - 0.006];
      feather(k, a, b, w, N, { nu, nv, bend: -sg * 0.06 * t, ...ex, both: o.both });
    }
  };
  row(res > 0.7 ? 14 : 9, 0.08, 1.0, 0.25, 0.85, 0.05, -0.008, { round: 0.4, curl: 0.03 });
  row(res > 0.7 ? 11 : 7, 0.06, 0.92, 0.12, 0.5, 0.04, 0.0, { round: 0.4 });
  if (res > 0.7) row(10, 0.05, 0.85, 0.02, 0.32, 0.036, 0.008, { round: 0.35, nv: 4 });
  // covert mass along the leading edge
  const F = path([at(0), at(0.25), at(0.5), at(0.75), at(0.97)].map((p, i) => { const d = dirAt(i / 4); return [p[0] + d[0] * 0.015, p[1] + d[1] * 0.015, p[2] + 0.008]; }), 14, [0, 0, 1]);
  loft(k, F, 10, (t, a, q) => {
    const r = lerp(0.034, 0.006, Math.pow(t, 0.9)) * (t < 0.08 ? 0.6 + 5 * t : 1);
    const sc = Math.sin(t * 60 + Math.sin(a * 3) * 2) ;
    q.ao = 0.75 + 0.25 * sc; q.wear = 0.5 * Math.max(0, Math.cos(a)); q.c = 0.75 + 0.25 * Math.max(0, Math.cos(a));
    return [r * 1.1, r * 0.6 * (1 + 0.06 * sc)];
  });
}

/** Eagle head in its own frame, beak toward +Z. */
function eagleHead(k, res) {
  // skull + beak as one loft along Z with a shaped cross-section
  const P = lut([ // t, y centre, half width, up, down
    [0.0, -0.012, 0.028, 0.03, 0.04],
    [0.15, -0.002, 0.037, 0.038, 0.044],
    [0.35, 0.003, 0.039, 0.036, 0.04],
    [0.52, 0.002, 0.03, 0.03, 0.032],
    [0.64, 0.0, 0.019, 0.027, 0.022],
    [0.78, -0.002, 0.015, 0.024, 0.016],
    [0.9, -0.008, 0.011, 0.018, 0.014],
    [0.97, -0.02, 0.006, 0.012, 0.014],
    [1.0, -0.034, 0.001, 0.002, 0.002],
  ], 64);
  const c = [0, 0, 0, 0];
  grid(k, res > 0.7 ? 28 : 14, res > 0.7 ? 26 : 14, (u, v, q) => {
    const a = (u - 0.5) * TAU; // 0 = top
    P(v, c);
    const s = Math.sin(a), co = Math.cos(a), aa = Math.abs(a);
    const beak = ss(0.58, 0.68, v);
    let x = c[1] * s, y = c[0] + (co > 0 ? c[2] : c[3]) * co;
    // keel on the culmen
    x *= 1 - beak * 0.35 * Math.max(0, co);
    // flat crown
    if (co > 0) y -= (1 - beak) * 0.006 * co * co;
    // brow shelf and eye socket
    const brow = G2(aa - 0.95, v - 0.47, 0.22, 0.11), sock = G2(aa - 1.3, v - 0.48, 0.22, 0.065);
    x += Math.sign(s) * (0.011 * brow - 0.007 * sock);
    y += 0.003 * brow;
    // gape line
    const gape = G(aa - 2.0, 0.1) * ss(0.5, 0.6, v) * ss(0.95, 0.85, v);
    x *= 1 - 0.25 * gape;
    // hackles
    const hk = (1 - beak) * ss(0.45, 0.1, v) * Math.sin(a * 12 + v * 20);
    x *= 1 + 0.05 * hk; y += 0.002 * hk;
    q.x = x; q.y = y; q.z = lerp(-0.05, 0.085, v);
    q.ao = 1 - 0.6 * sock - 0.6 * gape - 0.15 * Math.max(0, -hk); q.c = 1 - 0.5 * saturate(sock + gape) - 0.2 * Math.max(0, -co) * (1 - beak);
    q.wear = 0.3 + 0.6 * beak + 0.3 * brow;
    q.s = u * 0.2; q.t = v * 0.15;
  }, { wrap: true, face: (x, y, z) => [x, y, 0.01] });
  for (const s of [-1, 1]) {
    k.keep(() => { k.c(0.5); k.ball(s * 0.028, 0.008, 0.015, 0.007, 1, 8); });
  }
}

export function buildEagle(k, o = {}) {
  const res = o.res || 1, R = rng('eagle');
  k.m(o.mat || 'rav_bronze');
  if (o.plate !== false) {
    // lozenge backplate with a moulded rim
    const out = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, r = 1 + 0.03 * Math.cos(a * 12); out.push([Math.cos(a) * 0.12 * r, Math.sin(a) * 0.19 * r]); }
    k.keep(() => { k.c(0.7); k.occ(0.8); k.slab(out, 0, 0.014, { bevel: 0.006 }); });
    k.tbar(out.map(([x, y]) => [x * 0.86, y * 0.9]), 0.012, 0.01, 0.014, { loop: true });
  }
  // tail fan
  for (let i = -3; i <= 3; i++) {
    const ang = -PI / 2 + i * 0.17, L = 0.17 - Math.abs(i) * 0.008;
    const a = [i * 0.006, -0.06, 0.04 + (3 - Math.abs(i)) * 0.003];
    feather(k, a, [a[0] + Math.cos(ang) * L, a[1] + Math.sin(ang) * L, a[2] - 0.012], 0.04, [0, 0, 1], { nv: res > 0.7 ? 6 : 4, round: 0.35, both: o.both });
  }
  wing(k, 1, res, o); wing(k, -1, res, o);
  // body
  const F = path([[0, -0.1, 0.045], [0, -0.04, 0.065], [0, 0.03, 0.075], [0, 0.09, 0.072], [0, 0.135, 0.07], [0, 0.165, 0.075]], res > 0.7 ? 30 : 14, [0, 0, 1]);
  const BR = lut([[0, 0.012, 0.01], [0.15, 0.035, 0.028], [0.4, 0.058, 0.045], [0.6, 0.06, 0.048], [0.78, 0.04, 0.036], [0.92, 0.032, 0.032], [1, 0.026, 0.026]], 64);
  loft(k, F, res > 0.7 ? 32 : 16, (t, a, q) => {
    const [w, d] = BR(t);
    // scalloped breast plumage
    const rows = t * 11, ri = Math.floor(rows), fr = rows - ri;
    const col = (a / TAU) * 10 + (ri % 2) * 0.5, fc = col - Math.floor(col) - 0.5;
    const sc = saturate(fr * 0.8 + Math.abs(fc) * 1.4 - 0.2);
    const m = 1 + 0.06 * (1 - sc) * ss(0.05, 0.2, t);
    q.ao = 0.5 + 0.5 * (1 - sc); q.wear = 0.5 * (1 - sc) * Math.max(0, Math.cos(a)); q.c = 0.7 + 0.3 * (1 - sc);
    return [w * m, d * m];
  });
  // layered breast and neck plumage
  if (res > 0.7) for (let r = 0; r < 6; r++) {
    const t = 0.3 + r * 0.12, f = F.at(t), [w, d] = BR(t), n = r > 3 ? 7 : 6;
    for (let i = 0; i < n; i++) {
      const a = lerp(-1.9, 1.9, (i + (r % 2) * 0.5) / n), c = Math.sin(a), s = Math.cos(a);
      const p0 = [c * w * 0.92, f.p[1] + 0.012, f.p[2] + s * d * 0.92];
      const L = 0.04 + R() * 0.008;
      feather(k, p0, [c * w * 1.08, p0[1] - L, f.p[2] + s * d * 1.1 + 0.002], 0.03, v3.norm([c, 0.2, s]), { nv: 3, nu: 2, round: 0.6, lift: 0.2 });
    }
  }
  // head turned to the side
  k.tf(0, 0.178, 0.076, [0.1, o.headYaw ?? 1.0, 0], () => eagleHead(k, res), 1.0);

  // legs and talons
  const gy = -0.115, gz = 0.085;
  for (const s of [-1, 1]) {
    limb(k, [[s * 0.03, -0.02, 0.07], [s * 0.05, -0.06, 0.09], [s * 0.052, -0.09, 0.092]], 0.026, 0.014, { n: 8, seg: 10, mod: (t, a, q) => { const m = Math.sin(a * 6 + t * 15); q.ao = 0.75 + 0.25 * m; return 1 + 0.1 * m; } });
    limb(k, [[s * 0.052, -0.085, 0.092], [s * 0.05, gy + 0.012, gz + 0.004]], 0.009, 0.008, { n: 3, seg: 6 });
    for (let i = -1; i <= 1; i++) {
      const x = s * 0.05 + i * 0.011;
      limb(k, [[x, gy + 0.014, gz], [x + i * 0.003, gy + 0.012, gz + 0.016], [x + i * 0.004, gy - 0.004, gz + 0.02], [x + i * 0.004, gy - 0.018, gz + 0.01]], 0.0055, 0.0015, { n: 6, seg: 5, ref: [1, 0, 0] });
    }
  }
  if (o.ring !== false) buildRing(k, [0, gy, gz], o);
  return [0, gy, gz];
}

/** Knocker ring hanging from pivot p. */
export function buildRing(k, p, o = {}) {
  const R = 0.085;
  k.m(o.mat || 'rav_bronze');
  const pts = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU; pts.push([p[0] + Math.sin(a) * R, p[1] - R + Math.cos(a) * R, p[2] - 0.03 * (1 - Math.cos(a)) * 0.5]); }
  const F = path(pts, 64, [0, 0, 1], false);
  loft(k, F, 10, (t, a, q) => {
    const bot = G(t - 0.5, 0.12);
    const tw = Math.sin(a * 4 + t * 160);
    const r = (0.011 + 0.008 * bot) * (1 + 0.1 * tw * (1 - bot));
    q.wear = 0.4 + 0.5 * bot; q.ao = 0.85 + 0.15 * tw; q.c = 0.75 + 0.25 * Math.max(bot, 0.5 + 0.5 * tw);
    return r;
  }, { poles: false });
  // striker boss
  k.ball(p[0], p[1] - 2 * R, p[2] - 0.03, 0.024, 1, 12);
}
export const RING_PIVOT = [0, -0.115, 0.085];
