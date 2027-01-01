// One-off courtyard structures, emitted in world space or in a local frame.
import { opening, PROF, circle, arc, curve, hoodProfile } from '../../kit/arch.js';
import * as K from '../../kit/parts.js';
import * as L from '../kitlib.js';
import { TAU, clamp, lerp, sat, hash, stone, gbox, gquad, wood, plank, lathe, polyBlock, discUp, ringUp, rod, lump, quadN, triN, quad2, flat, flatConcave, slabPoly, ngon, runLoop, inset, area2, pieces, frame2, vary, yawTo } from './util.js';
import { COL, paint, clump, shrub, herb, HERBS, bucket, barrel, crate, defProp } from './props.js';
import { useLight, seat } from './cloister.js';
import { TONES, paver, ring, annulus, course, kerb, strip, patch, rectP, PM } from './paving.js';
import { M, hasCustom } from './mats.js';
import { hedge } from './green.js';

const TAG = 'castle.court';

function panel(g, w, h, kind = 'pointed', o = {}) {
  if (g.lod) return;
  const op = opening(kind, w, h, 3, o);
  g.ao(0.6).tint(0.78).fill(op.path, 0.006).reset();
  g.sweep(op.path, [[0, 0.035, 0.75], [0.07, 0]]);
}
/** Water surface over a polygon. */
function water(g, P, y) { g.mat('pool'); flat(g, P, y); }
/** Falling stream of water along a parabola. */
export function jet(g, a, b, lift = 0.3, r = 0.035, splash = 0.45) {
  if (g.lod > 1) return;
  const cust = hasCustom(), n = g.lod ? 5 : 8, P = [], seed = hash(a[0], a[1], b[2]);
  for (let i = 0; i <= n; i++) { const t = i / n; P.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t * t) + lift * 4 * t * (1 - t), lerp(a[2], b[2], t)]); }
  if (!cust) { g.mat('ice').tube(P, (t) => r * (1 - t * 0.35), 4); return; }
  g.mat(M('jet')).reset();
  let dx = b[0] - a[0], dz = b[2] - a[2]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  // crossed ribbons that widen and wander as the stream breaks up
  const ribbons = g.lod ? 2 : 3, N = g.lod ? 6 : 12;
  for (let k = 0; k < ribbons; k++) {
    const base = g.nv, an = (k / ribbons) * Math.PI + seed * 3, ca = Math.cos(an), sa = Math.sin(an), sd = (seed + k * 0.37) % 1;
    let acc = 0, prev = a;
    for (let i = 0; i <= N; i++) {
      const t = i / N, wob = Math.sin(t * 7 + sd * 20) * r * 1.2 * t;
      const p = [lerp(a[0], b[0], t) - dz * wob, lerp(a[1], b[1], t * t) + lift * 4 * t * (1 - t), lerp(a[2], b[2], t) + dx * wob];
      acc += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); prev = p;
      const t1 = Math.min(1, t + 0.02), t0 = Math.max(0, t - 0.02), th = dl * (t1 - t0), tv = (b[1] - a[1]) * (t1 * t1 - t0 * t0) + lift * 4 * (t1 * (1 - t1) - t0 * (1 - t0)), tl = Math.hypot(th, tv) || 1;
      const uh = -tv / tl, uv = th / tl;
      const rr = r * (1.3 + t * 4.2) * (k === 2 ? 0.75 : 1);
      const ex = -dz * ca + dx * uh * sa, ey = uv * sa, ez = dx * ca + dz * uh * sa;
      g.user(t, sd);
      g.v(p[0] - ex * rr, p[1] - ey * rr, p[2] - ez * rr, dx * 0.7, 0.7, dz * 0.7, -1, acc);
      g.v(p[0] + ex * rr, p[1] + ey * rr, p[2] + ez * rr, dx * 0.7, 0.7, dz * 0.7, 1, acc);
    }
    for (let i = 0; i < N; i++) { const v = base + i * 2; g.qi(v, v + 1, v + 3, v + 2); }
  }
  if (splash > 0 && g.lod === 0) {
    g.mat(M('mist')).user(0, seed);
    const w = splash * 0.6, h = splash * 0.7;
    for (let k = 0; k < 2; k++) {
      const an = seed * 6 + k * 1.57, ex = Math.cos(an) * w, ez = Math.sin(an) * w, v = g.nv;
      g.v(b[0] - ex, b[1], b[2] - ez, 0, 1, 0, -1, 0); g.v(b[0] + ex, b[1], b[2] + ez, 0, 1, 0, 1, 0); g.v(b[0] + ex, b[1] + h, b[2] + ez, 0, 1, 0, 1, 1); g.v(b[0] - ex, b[1] + h, b[2] - ez, 0, 1, 0, -1, 1);
      g.qi(v, v + 1, v + 2, v + 3);
    }
  }
  if (splash > 0 && g.lod === 0) {
    g.mat(M('foam')).user(0, seed);
    const R = splash, y = b[1] + 0.012, v = g.v(b[0], y, b[2], 0, 1, 0, 0.001, 0);
    for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU; g.v(b[0] + Math.sin(an) * R, y, b[2] + Math.cos(an) * R, 0, 1, 0, Math.sin(an), Math.cos(an)); }
    for (let i = 0; i < 8; i++) g.tri(v, v + 1 + i, v + 1 + ((i + 1) % 8));
  }
  g.user(0, 0);
}
/** Broken veil of water spilling over a bowl's rim. */
function veil(g, r0, y0, r1, y1, lobes, seed) {
  if (g.lod > 0 || !hasCustom()) return;
  g.mat(M('jet')).reset();
  const n = lobes * 4, m = 5, base = g.nv, H = y0 - y1;
  for (let j = 0; j <= m; j++) {
    const t = j / m, r = lerp(r0, r1, Math.sqrt(t)), y = y0 - H * t;
    g.user(t, 2 + seed);
    for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; g.v(Math.sin(a) * r, y, Math.cos(a) * r, Math.sin(a), 0, Math.cos(a), (i / n) * TAU * r0, H * t); }
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const v = base + j * (n + 1) + i; g.qi(v, v + n + 1, v + n + 2, v + 1);
  }
  g.user(0, 0);
}
/** Lobed bowl profile helper: lathe with scalloped radius. */
function bowl(g, prof, lobes, amp, seg, y = 0) {
  const n = g.lod ? Math.max(8, lobes * 2) : seg;
  let acc = 0; const V = [0]; for (let i = 1; i < prof.length; i++) { acc += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); V.push(acc); }
  const maxR = Math.max(...prof.map((p) => p[0]));
  g.grid(n, prof.length - 1, (u, v, i, j) => { const a = u * TAU, [r, h] = prof[j], k = 1 + (g.lod ? 0 : amp * Math.cos(a * lobes) * (r / maxR)); return [Math.sin(a) * r * k, y + h, Math.cos(a) * r * k]; }, { wrapU: true, uv: (u, v, p, i, j) => [u * maxR * 5, V[j]] });
}

// ====================================================================== fountain
/** Tiered gothic fountain. R = outer basin radius. */
export function fountain(K0, it) {
  const C = K0.C, g = C.g, lod = g.lod, R = it.R, trim = it.trim || 'trim_warm', wall = it.wm || 'decorated';
  const n = 8, ph = Math.PI / 8, ap = Math.cos(Math.PI / 8);
  g.at(it.x, K0.fy, it.z, it.yaw);
  const oct = (r) => runLoop(ngon(0, 0, r, n, ph));
  // stepped plinth
  g.mat('steps');
  g.run(oct(R + 1.0), [[0, -0.2, 0.7], [0, 0.13], [-0.03, 0.16], [-0.5, 0.16], [-0.5, 0.29], [-0.53, 0.32], [-1.1, 0.32]], { closed: true });
  C.pillar(0, -0.5, 0, (R + 1.0) * ap, 0.66, TAG); C.pillar(0, -0.5, 0, (R + 0.5) * ap, 0.82, TAG);
  // basin wall
  const y0 = 0.32, yb = 1.0, t = 0.38;
  g.mat(wall).damp(0.2); g.run(oct(R), [[0, y0, 0.7], [0, yb - 0.15]], { closed: true }); g.damp(0);
  g.mat(trim);
  g.run(oct(R), lod ? [[0, yb - 0.15], [0.08, yb - 0.08], [0.08, yb], [-t, yb], [-t, y0 + 0.1, 0.6]] : [[-0.02, yb - 0.2, 0.7], [0.06, yb - 0.15], [0.1, yb - 0.08], [0.08, yb - 0.02], [0.03, yb], [-t + 0.03, yb], [-t - 0.02, yb - 0.05], [-t, yb - 0.12], [-t, y0 + 0.05, 0.5]], { closed: true });
  if (lod < 2) g.damp(0.2).run(oct(R), [[0.1, y0], [0.1, y0 + 0.1], [0, y0 + 0.18]], { closed: true });
  g.damp(0);
  const fw = 2 * R * Math.sin(Math.PI / 8);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    g.at(Math.sin(a) * R * ap, y0 + 0.2, Math.cos(a) * R * ap, a);
    const k = 2; for (let j = 0; j < k; j++) { g.at((j - (k - 1) / 2) * (fw - 0.5) / k, 0, 0); panel(g, (fw - 0.5) / k - 0.25, 0.26, 'tudor', { rise: 0.12 }); g.pop(); }
    g.pop();
    // corner piers with finials
    const c = a + ph, cx = Math.sin(c) * (R - 0.12), cz = Math.cos(c) * (R - 0.12);
    g.at(cx, y0, cz, c);
    g.mat(trim); stone(g, -0.24, 0, -0.24, 0.24, yb - y0 + 0.12, 0.24, 0.03);
    if (i % 2 === 0) {
      g.cbox(-0.17, yb - y0 + 0.12, -0.17, 0.17, yb - y0 + 0.5, 0.17, 0.02, 'y');
      g.taper(0, 0, yb - y0 + 0.5, yb - y0 + 0.62, 0.4, 0.4, 0.26, 0.26);
      if (lod < 2) g.lathe([[0.1, 0], [0.07, 0.08], [0.15, 0.2], [0.12, 0.32], [0, 0.38]], { y: yb - y0 + 0.62, seg: g.L(10, 6) });
      if (i === 2) L.perch(C, 0, yb - y0 + 1.0, 0);
    }
    g.pop();
  }
  const wy = yb - 0.14;
  water(g, ngon(0, 0, (R - t * 0.8), n, ph), wy);
  C.pillar(0, -0.5, 0, R * ap + 0.1, 1.6, TAG);

  // ---- central stem, first stage
  g.mat(M('basin')).damp(0.25);
  g.lathe([[1.05, y0], [1.05, wy + 0.1], [0.85, wy + 0.3], [0.62, wy + 0.45]], { seg: 8, a0: ph, flat: true });
  g.damp(0.1);
  const s1 = 2.35;
  g.lathe([[0.5, wy + 0.4], [0.46, s1]], { seg: 8, a0: ph, flat: true });
  g.damp(0);
  if (lod < 2) for (let i = 0; i < 8; i++) { const a = ph + (i / 8) * TAU; g.mat('shaft').cyl(Math.sin(a) * 0.56, wy + 0.42, Math.cos(a) * 0.56, 0.07, 0.07, s1 - wy - 0.5, g.L(6, 4), { top: false }); }
  g.mat(M('basin'));
  g.lathe([[0.5, wy + 0.4], [0.7, wy + 0.45], [0.7, wy + 0.55], [0.5, wy + 0.62]], { seg: 8, a0: ph, flat: true });
  g.lathe([[0.46, s1 - 0.2], [0.7, s1 - 0.1], [0.72, s1], [0.6, s1 + 0.05]], { seg: 8, a0: ph, flat: true });
  // bronze spouts on the stem
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4, sx = Math.sin(a), sz = Math.cos(a), yy = 1.75;
    if (lod < 2) { g.mat('bronze'); g.tube([[sx * 0.4, yy, sz * 0.4], [sx * 0.75, yy + 0.05, sz * 0.75], [sx * 0.95, yy - 0.02, sz * 0.95]], (q) => 0.09 - q * 0.04, 6); if (!lod) g.ball(sx * 0.55, yy + 0.02, sz * 0.55, 0.15, 8); }
    jet(g, [sx * 0.95, yy - 0.02, sz * 0.95], [sx * (R * 0.7), wy, sz * (R * 0.7)], 0.22, 0.035, 0.6);
  }
  // ---- first bowl
  const b1 = Math.min(2.0, R * 0.52), h1 = s1 + 0.75;
  g.mat(M('basin')).tint(0.95, 1.0, 1.1);
  bowl(g, lod ? [[0.55, s1], [b1 * 0.7, s1 + 0.3], [b1, h1 - 0.1], [b1, h1], [b1 - 0.15, h1], [b1 - 0.3, h1 - 0.2]] : [[0.55, s1], [0.75, s1 + 0.08], [b1 * 0.62, s1 + 0.25], [b1 * 0.85, s1 + 0.42], [b1 * 0.97, h1 - 0.18], [b1 * 1.04, h1 - 0.12], [b1 * 1.05, h1 - 0.04], [b1, h1], [b1 - 0.12, h1], [b1 - 0.16, h1 - 0.06], [b1 - 0.3, h1 - 0.25]], 12, 0.035, 36);
  g.tint(1);
  g.damp(0); g.mat('pool'); discUp(g, 0, h1 - 0.08, 0, b1 - 0.14, g.L(24, 12, 8));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, sx = Math.sin(a), sz = Math.cos(a);
    if (lod === 0) { g.mat('bronze'); g.at(sx * b1, h1 - 0.08, sz * b1, a); g.box(-0.07, -0.05, -0.1, 0.07, 0.02, 0.14, 'z'); g.pop(); }
    if (lod === 0 || i % 2 === 0) jet(g, [sx * (b1 + 0.1), h1 - 0.07, sz * (b1 + 0.1)], [sx * (b1 + 0.5), wy, sz * (b1 + 0.5)], 0.08, 0.03, 0.5);
  }
  veil(g, b1 * 1.04, h1 - 0.02, b1 + 0.3, wy, 12, 0.3);
  // ---- second stage
  const s2 = h1 + 1.0;
  g.mat(M('basin'));
  lathe(g, [[0.5, h1 - 0.2], [0.5, h1 + 0.05], [0.36, h1 + 0.15], [0.3, h1 + 0.4], [0.38, h1 + 0.55], [0.28, h1 + 0.7], [0.26, s2, 1]], 8, { flat: true, a0: ph, min: 8 });
  const b2 = b1 * 0.55, h2 = s2 + 0.45;
  g.mat(M('basin')).tint(0.95, 1.0, 1.1);
  bowl(g, lod ? [[0.26, s2], [b2, h2 - 0.08], [b2, h2], [b2 - 0.2, h2 - 0.15]] : [[0.26, s2], [0.4, s2 + 0.06], [b2 * 0.7, s2 + 0.18], [b2 * 0.95, h2 - 0.12], [b2 * 1.05, h2 - 0.07], [b2 * 1.03, h2], [b2 - 0.1, h2], [b2 - 0.2, h2 - 0.15]], 8, 0.05, 24);
  g.tint(1); g.damp(0); g.mat('pool'); discUp(g, 0, h2 - 0.06, 0, b2 - 0.1, g.L(16, 10, 6));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 8, sx = Math.sin(a), sz = Math.cos(a); jet(g, [sx * b2, h2 - 0.05, sz * b2], [sx * (b2 + 0.4), h1 - 0.08, sz * (b2 + 0.4)], 0.08, 0.025, 0.3); }
  veil(g, b2 * 1.05, h2 - 0.02, b2 + 0.25, h1 - 0.08, 8, 0.7);
  // ---- crown
  g.mat(M('basin'));
  g.lathe([[0.42, h2 - 0.15], [0.42, h2 + 0.25], [0.5, h2 + 0.32], [0.5, h2 + 0.42], [0, h2 + 0.42]], { seg: 8, a0: ph, flat: true });
  const topY = h2 + 0.42;
  if (L.hasSculpt()) L.statueAt(C, 0, topY, 0, 2.3, it.statue ?? 5);
  else { g.lathe([[0.3, topY], [0.22, topY + 0.6], [0.3, topY + 0.7], [0.2, topY + 0.8], [0, topY + 2.2]], { seg: 8, a0: ph, flat: true }); g.mat('gilt').ball(0, topY + 2.2, 0, 0.12, 8); }
  C.pillar(0, 0, 0, 0.8, topY + 2, TAG);
  C.anchor('fountain_' + K0.id, 0, 0, 0, ['fountain'], { extra: { radius: +(R + 1).toFixed(2), height: +(topY + 2.3).toFixed(2) } });
  L.perch(C, 0, topY + 2.35, 0);
  if (C.rec && useLight(K0)) L.lamp(C, 0, 3.6, R + 0.5, { i: 10, r: 11, glow: 0.3, color: [1, 0.72, 0.45] });
  g.pop();
}

// ====================================================================== well
export function well(K0, it) {
  const C = K0.C, g = C.g, lod = g.lod, r = 1.25, t = 0.38, h = 1.05, y0 = 0.3;
  g.at(it.x, K0.fy, it.z, it.yaw);
  // round stepped base
  g.mat('steps');
  g.lathe([[r + 1.0, -0.2], [r + 1.0, 0.12], [r + 0.97, 0.15], [r + 0.55, 0.15], [r + 0.55, 0.27], [r + 0.52, y0], [r - 0.1, y0]], { seg: 12, flat: true, faceUV: true });
  C.pillar(0, -0.5, 0, r + 1.0, 0.65, TAG); C.pillar(0, -0.5, 0, r + 0.55, 0.8, TAG);
  // twelve-sided coursed drum
  const n = 12;
  g.mat('romanesque').damp(0.15).lathe([[r + 0.04, y0], [r, y0 + 0.12], [r, h - 0.1]], { seg: n, flat: true }); g.damp(0);
  g.mat('trim').damp(0.05);
  g.lathe(lod ? [[r, h - 0.14], [r + 0.08, h - 0.1], [r + 0.08, h], [r - t, h], [r - t, 0.1]] : [[r - 0.02, h - 0.16], [r + 0.07, h - 0.13], [r + 0.1, h - 0.07], [r + 0.07, h - 0.01], [r + 0.02, h + 0.01], [r - t + 0.04, h + 0.01], [r - t, h - 0.04], [r - t, 0.1]], { seg: n, flat: true, faceUV: true, onRing: (q, i) => q.ao(i > (lod ? 3 : 6) ? 0.35 : 1).tint(i > (lod ? 3 : 6) ? 0.5 : 1) });
  g.reset();
  g.mat('pool'); discUp(g, 0, 0.12, 0, r - t + 0.02, 12);
  C.pillar(0, -0.5, 0, r + 0.08, 1.7, TAG);

  // timber frame
  const px = r - 0.18, eave = 2.9, ridge = 4.1;
  for (const s of [-1, 1]) {
    plank(g, s * px - 0.1, h - 0.1, -0.1, s * px + 0.1, eave + 0.1, 0.1, 'oak');
    plank(g, s * px - 0.08, eave - 0.08, -1.25, s * px + 0.08, eave + 0.08, 1.25, 'oak');
    for (const k of [-1, 1]) { wood(g, [s * px, eave - 0.7, 0], [s * px, eave - 0.05, k * 0.7], 0.1, 0.1, { mat: 'oak' }); wood(g, [s * px, eave, k * 1.2], [s * px, ridge - 0.05, 0], 0.1, 0.14, { mat: 'oak' }); }
    wood(g, [s * px, eave, 0], [s * px, ridge - 0.05, 0], 0.1, 0.1, { mat: 'oak' });
    wood(g, [s * px, eave - 0.6, 0], [s * (px - 0.55), eave + 0.02, 0], 0.09, 0.09, { mat: 'oak' });
    if (!lod) { g.mat('iron'); g.box(s * px - 0.115, h + 0.15, -0.115, s * px + 0.115, h + 0.22, 0.115, 'yY'); g.box(s * px - 0.115, 1.55, -0.115, s * px + 0.115, 1.62, 0.115, 'yY'); }
  }
  plank(g, -px, eave - 0.07, -0.07, px, eave + 0.07, 0.07, 'oak');
  for (const k of [-1, 1]) plank(g, -1.6, eave + 0.02, k * 1.15 - 0.06, 1.6, eave + 0.14, k * 1.15 + 0.06, 'oak');
  plank(g, -1.75, ridge - 0.12, -0.06, 1.75, ridge + 0.02, 0.06, 'oak');
  // roof
  const ex = 1.8, ez = 1.65, ey = eave - 0.22, ry = ridge + 0.12;
  for (const k of [-1, 1]) {
    g.mat('stoneslate');
    quadN(g, [-ex, ey, k * ez], [ex, ey, k * ez], [ex, ry, 0], [-ex, ry, 0], [0, 1, k]);
    g.mat('timber').ao(0.6); quadN(g, [-ex, ey - 0.08, k * ez], [ex, ey - 0.08, k * ez], [ex, ry - 0.1, 0], [-ex, ry - 0.1, 0], [0, -1, 0]); g.ao(1);
    g.mat('timber_h'); quadN(g, [-ex, ey - 0.1, k * ez], [ex, ey - 0.1, k * ez], [ex, ey, k * ez], [-ex, ey, k * ez], [0, 0, k]);
    if (lod < 2) for (const s of [-1, 1]) wood(g, [s * ex, ey - 0.06, k * ez], [s * ex, ry - 0.04, 0], 0.06, 0.18);
    if (!lod) for (let i = -2; i <= 2; i++) wood(g, [i * 0.75, ey - 0.14, k * (ez - 0.05)], [i * 0.75, ry - 0.16, 0], 0.07, 0.1, { open: true });
    C.ice([-ex, ey - 0.1, k * ez], [ex, ey - 0.1, k * ez], 0.5);
  }
  g.mat('trim').slabX([[-0.22, ry - 0.12], [0.22, ry - 0.12], [0.05, ry + 0.1], [-0.05, ry + 0.1]], -ex - 0.03, ex + 0.03);
  C.addVane(1.2, ry + 0.05, 0, 0.45, 1);
  L.perch(C, -1.2, ry + 0.1, 0);
  // winch
  const wy = 1.85;
  g.push().move(0, wy, 0).rotZ(-Math.PI / 2);
  g.mat('oak').cyl(0, -px + 0.1, 0, 0.13, 0.13, px * 2 - 0.2, g.L(10, 6, 5), { bottom: true });
  g.mat('iron').cyl(0, -px - 0.3, 0, 0.03, 0.03, px * 2 + 0.65, 5);
  paint(g, COL.rope);
  if (lod === 0) { const P = []; for (let i = 0; i <= 10; i++) P.push([i % 2 ? 0.168 : 0.15, -0.45 + i * 0.064]); g.lathe(P, { seg: 8 }); } else g.cyl(0, -0.45, 0, 0.16, 0.16, 0.64, 6);
  g.tint(1); g.pop();
  // crank
  g.mat('iron'); const cx = px + 0.32;
  g.beam([cx, wy, 0], [cx, wy - 0.3, 0.25], 0.04, 0.05);
  wood(g, [cx, wy - 0.3, 0.25], [cx + 0.3, wy - 0.3, 0.25], 0.05, 0.05, { mat: 'oak' });
  if (lod < 2) { // ratchet wheel on the other side
    g.push().move(-px - 0.25, wy, 0).rotZ(Math.PI / 2);
    g.mat('oak').lathe([[0.36, -0.03], [0.42, -0.03], [0.42, 0.03], [0.36, 0.03], [0.36, -0.03]], { seg: g.L(14, 8) });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; wood(g, [0, 0, 0], [Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55], 0.04, 0.04, { mat: 'oak' }); }
    g.pop();
  }
  // rope and bucket
  paint(g, COL.rope); g.cyl(0.1, 1.55, 0.15, 0.018, 0.018, wy - 1.55, 4, { top: false }); g.tint(1);
  bucket(g, 0.1, 1.12, 0.15, 1.15);
  if (lod < 2) { bucket(g, -0.6, h + 0.01, 0.95, 1.1); bucket(g, 1.5, y0, 1.0 - 0.9 + 0.2, 1.2, false); }
  C.anchor('well_' + K0.id, 0, 0, 0, ['well'], { extra: { radius: r + 1, height: ry } });
  if (C.rec) { C.put('lhead', 0, eave - 0.55, 0.0, { s: 0.7, group: 'castle:lamps' }); g.mat('iron').box(-0.01, eave - 0.2, -0.01, 0.01, eave, 0.01, 'yY'); L.lamp(C, 0, eave - 0.6, 0.4, { light: useLight(K0), i: 12, r: 11 }); }
  g.pop();
}

// ====================================================================== sundial
export function sundial(K0, it) {
  const C = K0.C, g = C.g, lod = g.lod, trim = 'trim_pale';
  g.at(it.x, K0.fy, it.z, 0); // gnomon points north (-Z)
  g.mat('steps');
  polyBlock(g, 1.9, -0.2, 0.16, 8, 0.03); polyBlock(g, 1.45, 0.16, 0.32, 8, 0.03); polyBlock(g, 1.0, 0.32, 0.48, 8, 0.03);
  C.pillar(0, -0.5, 0, 1.75, 0.66, TAG); C.pillar(0, -0.5, 0, 1.33, 0.82, TAG); C.pillar(0, -0.5, 0, 0.92, 0.98, TAG);
  g.mat(trim);
  polyBlock(g, 0.5, 0.48, 0.68, 8, 0.04);
  lathe(g, [[0.36, 0.68], [0.36, 0.74], [0.24, 0.82], [0.3, 0.98], [0.27, 1.1], [0.16, 1.28], [0.17, 1.36], [0.3, 1.44, 1], [0.3, 1.48]], 12);
  if (lod === 0) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; g.tube([[Math.sin(a) * 0.42, 0.68, Math.cos(a) * 0.42], [Math.sin(a) * 0.45, 0.85, Math.cos(a) * 0.45], [Math.sin(a) * 0.3, 1.05, Math.cos(a) * 0.3], [Math.sin(a) * 0.2, 1.3, Math.cos(a) * 0.2]], 0.04, 5); }
  polyBlock(g, 0.58, 1.46, 1.58, 8, 0.03);
  g.mat('bronze').cyl(0, 1.58, 0, 0.46, 0.46, 0.025, g.L(24, 12, 8));
  if (lod === 0) {
    g.mat('brass').tint(0.8); ringUp(g, 0, 1.608, 0, 0.36, 0.39, 24); ringUp(g, 0, 1.608, 0, 0.42, 0.435, 24);
    for (let i = -6; i <= 6; i++) { const a = Math.PI + (i / 12) * Math.PI * 1.3; g.at(0, 1.608, 0.12, a); g.floor(-0.008, 0.12, 0.008, i % 3 ? 0.3 : 0.36, 0.002); g.pop(); }
    g.tint(1);
  }
  // gnomon: style rises toward north at ~57 degrees
  g.mat('bronze');
  const L1 = 0.3, H1 = L1 * 1.5;
  g.slabX([[0.18, 1.6], [0.18 - L1, 1.6], [0.18 - L1, 1.6 + H1]], -0.012, 0.012);
  if (lod === 0) { g.mat('gilt').tint(0.8).ball(0, 1.6 + H1, 0.18 - L1, 0.025, 6); g.tint(1); }
  C.pillar(0, 0, 0, 0.5, 1.9, TAG);
  C.anchor('sundial_' + K0.id, 0, 0, 0, ['sundial'], {});
  L.perch(C, 0, 1.6 + H1, 0.18 - L1);
  g.pop();
}

// ====================================================================== raised beds
/** Raised bed over a convex world polygon. */
export function bed(K0, P, o = {}) {
  const C = K0.C, g = C.g, lod = g.lod, y = K0.fy, h = o.h ?? 0.5, t = o.th ?? 0.22;
  const loop = runLoop(P);
  if (o.wood) {
    g.mat('timber_h'); g.run(loop, [[0, y - 0.1, 0.7], [0, y + h], [-0.08, y + h], [-0.08, y + h - 0.1, 0.6]], { closed: true });
    if (lod < 2) for (const p of inset(P, 0.02)) plank(g, p[0] - 0.07, y - 0.1, p[1] - 0.07, p[0] + 0.07, y + h + 0.08, p[1] + 0.07);
  } else {
    g.mat(o.wm || 'rubble').damp(0.2); g.run(loop, [[0, y - 0.1, 0.65], [0, y + h - 0.1]], { closed: true }); g.damp(0);
    g.mat(o.trim || 'trim');
    if (lod === 0 && o.stones !== false) {
      // individual coping stones
      const Q = inset(P, t), n = P.length;
      for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n], c = Q[i], d = Q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const O = inset(P, -0.04), oa = O[i], ob = O[(i + 1) % n];
        for (const [s0, s1] of pieces(l, 0.7, 1.2, a[0] + i)) {
          const f0 = s0 / l + 0.006 / l, f1 = s1 / l - 0.006 / l, M = (p, q, f) => [lerp(p[0], q[0], f), lerp(p[1], q[1], f)];
          const k = 0.88 + hash(s0, a[1], i) * 0.2; g.tint(k);
          slabPoly(g, [M(oa, ob, f0), M(oa, ob, f1), M(c, d, f1), M(c, d, f0)], y + h - 0.11, y + h + (k - 0.98) * 0.05, 0.025);
        }
      }
      g.tint(0.6); g.run(runLoop(inset(P, 0.01)), [[0, y + h - 0.12], [-0.01, y + h - 0.03], [-t + 0.03, y + h - 0.03]], { closed: true }); g.tint(1);
    } else g.run(loop, [[0, y + h - 0.12, 0.7], [0.04, y + h - 0.1], [0.04, y + h], [-t, y + h], [-t, y + h - 0.12, 0.6]], { closed: true });
  }
  const inner = inset(P, o.wood ? 0.07 : t - 0.02);
  g.mat(PM(o.fill || 'soil')); flat(g, inner, y + h - 0.08);
  // planting
  if (C.rec && o.plants !== false) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const F = o.F || frame2(P[0][0], P[0][1], 0);
    for (const p of inner) { const l = F.l(p[0], p[1]); x0 = Math.min(x0, l[0]); x1 = Math.max(x1, l[0]); z0 = Math.min(z0, l[1]); z1 = Math.max(z1, l[1]); }
    const sp = o.sp ?? 0.85, kinds = o.kinds || HERBS, core = inset(inner, 0.18), sg = area2(core) > 0 ? 1 : -1;
    const inside = (x, z) => core.every((a, i) => { const b = core[(i + 1) % core.length]; return ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) * sg >= 0; });
    const nx = Math.max(1, Math.round((x1 - x0 - 0.3) / sp)), nz = Math.max(1, Math.round((z1 - z0 - 0.3) / sp));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const r = hash(i, j, P[0][0]), [x, z] = F.w(x0 + ((i + 0.5) / nx) * (x1 - x0) + (r - 0.5) * 0.12, z0 + ((j + 0.5) / nz) * (z1 - z0) + (hash(j, i, 3) - 0.5) * 0.12);
      if (!inside(x, z)) continue;
      const kind = o.mix ? kinds[Math.floor(r * kinds.length)] : kinds[(o.rows === 'x' ? i : j) % kinds.length];
      const name = kind.startsWith('shrub') || kind === 'obelisk' ? kind : 'h_' + kind;
      C.put(defProp(C, name), x, y + h - 0.1, z, { yaw: r * TAU, s: (o.ps ?? 1) * (0.85 + hash(i, j, 7) * 0.35) });
    }
  }
  if (C.rec) {
    let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; }
    C.anchor(`bed_${K0.id}_${(K0.nBed = (K0.nBed || 0) + 1)}`, cx, y + h - 0.08, cz, ['planter', 'bed'], { extra: { outline: inner.map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]) } });
    polyCollider(C, P, y - 0.5, y + Math.max(h, 0.6));
  }
}
/** Approximate a convex polygon with box colliders. */
export function polyCollider(C, P, y0, y1) {
  if (!C.rec) return;
  const g = C.g;
  if (P.length === 4) {
    const [a, b, , d] = P, ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - a[0], vz = d[1] - a[1], lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
    if (Math.abs((ux * vx + uz * vz) / (lu * lv)) < 0.05) { g.at((b[0] + d[0]) / 2, 0, (b[1] + d[1]) / 2, Math.atan2(-uz, ux)); C.solid(-lu / 2, y0, -lv / 2, lu / 2, y1, lv / 2, TAG); g.pop(); return; }
  }
  // slice along the longest edge
  let best = 0, ang = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); } }
  const F = frame2(P[0][0], P[0][1], ang), Q = P.map((p) => F.l(p[0], p[1]));
  const z0 = Math.min(...Q.map((q) => q[1])), z1 = Math.max(...Q.map((q) => q[1])), n = clamp(Math.ceil((z1 - z0) / 1.0), 1, 8);
  g.at(P[0][0], 0, P[0][1], ang);
  for (let k = 0; k < n; k++) {
    const za = lerp(z0, z1, k / n), zb = lerp(z0, z1, (k + 1) / n), zm = (za + zb) / 2; let xa = 1e9, xb = -1e9;
    for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if ((a[1] > zm) !== (b[1] > zm)) { const x = a[0] + ((b[0] - a[0]) * (zm - a[1])) / (b[1] - a[1]); xa = Math.min(xa, x); xb = Math.max(xb, x); } }
    if (xb - xa > 0.2) C.solid(xa, y0, za, xb, y1, zb, TAG);
  }
  g.pop();
}

/** Kerbed lawn or gravel panel, nearly flush. */
export function lawn(K0, P, o = {}) {
  const g = K0.C.g, y = K0.fy, h = o.h ?? 0.1, w = o.w ?? 0.3;
  const loop = P;
  const inner = inset(P, w * 0.8);
  g.mat(PM(o.mat || 'turf')); if (o.tone) g.tint(o.tone);
  if (g.lod === 0) {
    // gently crowned
    let cx = 0, cz = 0; for (const p of inner) { cx += p[0] / inner.length; cz += p[1] / inner.length; }
    const c = g.v(cx, y + h - 0.01, cz, 0, 1, 0), cw = area2(inner) > 0;
    g.ao(0.8); for (const p of inner) g.v(p[0], y + h - 0.05, p[1], 0, 1, 0); g.ao(1);
    for (let i = 0; i < inner.length; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % inner.length); if (cw) g.tri(c, b, a); else g.tri(c, a, b); }
  } else flat(g, inner, y + h - 0.04);
  g.reset();
  if (o.kerb !== false) kerb(K0, g, inset(loop, w / 2), { w, h, closed: true, tone: o.kerb });
  if (o.hedges) for (const H of o.hedges) {
    const hh = o.hh ?? 0.5, hw = o.hw ?? 0.45;
    hedge(g, H, y + h - 0.04, hh, hw, { col: o.hcol });
    if (K0.C.rec) for (let i = 1; i < H.length; i++) { const a = H[i - 1], b = H[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.8) continue; g.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])); K0.C.solid(-l / 2, -0.3, -hw / 2, l / 2, hh + 0.1, hw / 2, TAG); g.pop(); }
  }
}

// ====================================================================== platforms and steps
/** Raised rectangular dais in frame F with steps on chosen sides. */
export function dais(K0, it) {
  const C = K0.C, g = C.g, { hx, hz, h } = it, lod = g.lod;
  g.at(it.x, K0.fy, it.z, it.yaw);
  const n = Math.max(1, Math.round(h / 0.17)), tr = it.tread ?? 0.4;
  if (it.allRound) {
    for (let i = 0; i < n; i++) {
      const e = (n - 1 - i) * tr, y1 = (h * (i + 1)) / n;
      g.mat('steps');
      const loop = [[-hx - e, hz + e], [hx + e, hz + e], [hx + e, -hz - e], [-hx - e, -hz - e]];
      g.run(loop, lod ? [[0, -0.2, 0.7], [0, y1], [-tr - 0.01, y1]] : [[0, y1 - h / n - (i ? 0 : 0.2), 0.7], [0, y1 - 0.03], [-0.03, y1], [-tr - 0.01, y1]], { closed: true });
      C.solid(-hx - e, -0.5, -hz - e, hx + e, y1, hz + e, TAG);
    }
  } else {
    g.mat(it.wm || 'earlyEnglish'); gbox(g, -hx, -0.3, -hz, hx, h - 0.12, hz, { damp: 0.4 });
    g.mat(it.trim || 'trim');
    g.run([[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]], [[-0.02, h - 0.16, 0.7], [0.06, h - 0.12], [0.06, h - 0.03], [0.03, h], [-0.4, h]], { closed: true });
    C.solid(-hx, -0.5, -hz, hx, h, hz, TAG);
    for (const s of it.steps || [0]) { // side index 0:+z 1:+x 2:-z 3:-x
      const yaw = (s * Math.PI) / 2, d = s % 2 ? hx : hz, w = Math.min(it.sw ?? 3, (s % 2 ? hz : hx) * 2 - 0.6), run = n * tr;
      g.at(0, 0, 0, yaw); g.at(0, 0, d + run);
      K.steps(g, w, h, { tread: tr, riser: h / n });
      C.ramp([0, 0, 0.1], [0, h, -run], w, TAG);
      if (it.cheeks !== false) for (const k of [-1, 1]) { g.mat(it.trim || 'trim').cbox(k * (w / 2 + 0.2) - 0.2, -0.3, -run, k * (w / 2 + 0.2) + 0.2, h + 0.12, 0.05, 0.03, 'y'); C.solid(k * (w / 2 + 0.2) - 0.2, -0.5, -run, k * (w / 2 + 0.2) + 0.2, h + 0.12, 0.05, TAG); }
      g.pop(); g.pop();
    }
  }
  const e = it.allRound ? tr : 0.4;
  g.mat(PM(it.top || 'flags'));
  g.tangent(1, 0, 0, 1);
  const i = g.v(-hx + e - 0.01, h, hz - e + 0.01, 0, 1, 0, -hx, -hz); g.v(hx - e + 0.01, h, hz - e + 0.01, 0, 1, 0, hx, -hz); g.v(hx - e + 0.01, h, -hz + e - 0.01, 0, 1, 0, hx, hz); g.v(-hx + e - 0.01, h, -hz + e - 0.01, 0, 1, 0, -hx, hz);
  g.qi(i, i + 1, i + 2, i + 3); g.tan = 0;
  g.pop();
}
/** Round stepped platform. */
export function roundDais(K0, it) {
  const C = K0.C, g = C.g, { r, h } = it, n = Math.max(1, Math.round(h / 0.17)), tr = 0.42, sides = it.sides || 0, seg = sides || g.L(40, 24, 12);
  g.at(it.x, K0.fy, it.z, it.yaw || 0);
  const prof = [[r + (n - 1) * tr, -0.2]];
  for (let i = 0; i < n; i++) { const rr = r + (n - 1 - i) * tr, y1 = (h * (i + 1)) / n; prof.push([rr, y1 - 0.03], [rr - 0.03, y1], [i < n - 1 ? rr - tr : rr - 0.4, y1]); C.pillar(0, -0.5, 0, rr * (sides ? Math.cos(Math.PI / sides) : 1), y1 + 0.5, TAG); }
  g.mat('steps').lathe(prof, { seg, flat: !!sides, a0: sides ? Math.PI / sides : 0 });
  g.mat(PM(it.top || 'flags')).lathe([[r - 0.39, h], [0, h]], { seg, flat: !!sides, a0: sides ? Math.PI / sides : 0 });
  g.pop();
}

// ====================================================================== walls and rails
/** Low coped wall along a polyline. */
export function lowWall(K0, P, o = {}) {
  const C = K0.C, g = C.g, h = o.h ?? 0.9, t = o.th ?? 0.5, y = o.y ?? K0.fy, lod = g.lod;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
    g.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
    const e = o.ext ?? t / 2;
    g.mat(o.wm || 'rubble'); gbox(g, -l / 2 - e * 0.9, -(o.drop ?? 0.8), -t / 2, l / 2 + e * 0.9, h, t / 2, { damp: 0.3 });
    g.mat(o.trim || 'trim').damp(0.1);
    if (lod === 0 && o.rough) { for (const [s0, s1] of pieces(l, 0.18, 0.35, a[0])) { const k = hash(s0, a[1]); g.tint(0.8 + k * 0.3); g.mat('carved').box(-l / 2 + s0 + 0.01, h - 0.02, -t / 2 - 0.03, -l / 2 + s1 - 0.01, h + 0.14 + k * 0.1, t / 2 + 0.03, 'y'); } g.tint(1); }
    else g.mould(-l / 2 - e, l / 2 + e, PROF.coping(h, t, Math.max(lod, 1)), { z: t / 2 });
    g.damp(0);
    C.solid(-l / 2, -0.8, -t / 2, l / 2, h + 0.15, t / 2, TAG);
    g.pop();
  }
  if (o.piers !== false) for (let i = 0; i < P.length; i++) {
    if (o.pierEvery && i % o.pierEvery && i !== P.length - 1) continue;
    const p = P[i], q = P[Math.min(i + 1, P.length - 1)], r = P[Math.max(i - 1, 0)];
    g.at(p[0], y, p[1], Math.atan2(-(q[1] - r[1]), q[0] - r[0]));
    pier(g, t * 0.5 + 0.15, h + 0.45, o);
    g.pop();
  }
}
export function pier(g, hw, h, o = {}) {
  g.mat(o.wm || 'rubble'); gbox(g, -hw, -(o.drop ?? 0.8), -hw, hw, h, hw, { damp: 0.3 });
  g.mat(o.trim || 'trim'); stone(g, -hw - 0.07, h, -hw - 0.07, hw + 0.07, h + 0.14, hw + 0.07, 0.03);
  if (o.cap === 'ball') { g.taper(0, 0, h + 0.14, h + 0.24, hw * 1.6, hw * 1.6, hw, hw); if (g.lod < 2) g.ball(0, h + 0.24 + hw * 0.6, 0, hw * 0.7, g.L(10, 6)); }
  else if (o.cap !== 'flat') g.taper(0, 0, h + 0.14, h + 0.14 + hw * 0.7, hw * 2, hw * 2, 0.05, 0.05);
  return h + 0.14;
}

/** Stone balustrade with turned balusters along a polyline. */
export function balustrade(K0, P, y, o = {}) {
  const C = K0.C, g = C.g, lod = g.lod, trim = o.trim || 'trim_pale', h = 1.05;
  const kit = C.def('ct_baluster', (q) => {
    q.mat('$trim');
    if (q.lod) { q.box(-0.06, 0, -0.06, 0.06, 0.66, 0.06, 'yY'); return; }
    q.box(-0.1, 0, -0.1, 0.1, 0.07, 0.1, 'y');
    q.lathe([[0.085, 0.07], [0.065, 0.14], [0.1, 0.28], [0.05, 0.5], [0.085, 0.67]], { seg: 6, crease: 60 });
  }, { dist: [30, 100], shadowDist: 40 });
  const prev = C.pal; C.pal = C.T.palette(trim, trim, 'slate', trim);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue;
    g.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
    g.mat(trim);
    g.mould(-l / 2, l / 2, lod ? [[0.17, -0.05], [0.17, 0.2], [-0.17, 0.2], [-0.17, -0.05]] : [[0.18, -0.05, 0.7], [0.18, 0.14], [0.14, 0.2], [-0.14, 0.2], [-0.18, 0.14], [-0.18, -0.05, 0.7]]);
    g.mould(-l / 2, l / 2, lod ? [[-0.18, h - 0.18], [0.18, h - 0.18], [0.18, h], [-0.18, h], [-0.18, h - 0.18]] : [[-0.13, h - 0.19, 0.7], [0.13, h - 0.19, 0.7], [0.19, h - 0.13], [0.2, h - 0.07], [0.15, h - 0.01], [0, h + 0.01], [-0.15, h - 0.01], [-0.2, h - 0.07], [-0.19, h - 0.13], [-0.13, h - 0.19, 0.7]]);
    if (lod >= 2) g.ao(0.75).box(-l / 2, 0.2, -0.05, l / 2, h - 0.18, 0.05, 'yY').ao(1);
    const nb = Math.max(1, Math.round(l / 3.2)), bl = l / nb;
    for (let k = 0; k < nb; k++) {
      const x0 = -l / 2 + k * bl;
      if (k > 0) { stone(g, x0 - 0.2, 0, -0.2, x0 + 0.2, h + 0.06, 0.2, 0.03); }
      if (C.rec) { const m = Math.max(1, Math.floor((bl - 0.5) / 0.34)); for (let j = 0; j < m; j++) C.put(kit, x0 + 0.25 + ((j + 0.5) / m) * (bl - 0.5), 0.2, 0); }
    }
    C.solid(-l / 2, -0.5, -0.2, l / 2, h + 0.1, 0.2, TAG);
    g.pop();
  }
  C.pal = prev;
  P.forEach((p, i) => {
    const q = P[Math.min(i + 1, P.length - 1)], r = P[Math.max(i - 1, 0)];
    g.at(p[0], y, p[1], Math.atan2(-(q[1] - r[1]), q[0] - r[0]));
    g.mat(trim);
    g.cbox(-0.3, -0.05, -0.3, 0.3, 0.3, 0.3, 0.03, 'y'); g.cbox(-0.25, 0.3, -0.25, 0.25, h + 0.1, 0.25, 0.025, 'y'); g.cbox(-0.32, h + 0.1, -0.32, 0.32, h + 0.24, 0.32, 0.03);
    const cap = o.caps?.[i] ?? o.cap ?? 'ball';
    if (cap === 'ball') { g.lathe([[0.16, 0], [0.1, 0.1], [0.2, 0.22], [0.22, 0.34], [0.15, 0.48], [0, 0.53]], { y: h + 0.24, seg: g.L(10, 6, 4) }); }
    else if (cap === 'lamp') { g.mat('iron').cyl(0, h + 0.24, 0, 0.08, 0.05, 0.5, 6); C.put('lhead', 0, h + 1.1, 0, { group: 'castle:lamps', s: 0.8 }); L.lamp(C, 0, h + 1.2, 0, { light: useLight(K0), i: 14, r: 12 }); }
    else if (cap === 'beast') L.beastAt(C, 0, h + 0.24, 0, 1.1, i, o.face ?? 0);
    else if (cap === 'urn') { g.lathe([[0.14, 0], [0.08, 0.12], [0.24, 0.3], [0.26, 0.45], [0.12, 0.6], [0.05, 0.75], [0, 0.85]], { y: h + 0.24, seg: g.L(10, 6, 4) }); }
    if (i % 2 === 1) L.perch(C, 0, h + (cap === 'lamp' ? 1.8 : 0.8), 0);
    g.pop();
  });
}

/** Reflecting pool over a convex polygon. */
export function pool(K0, P, o = {}) {
  const C = K0.C, g = C.g, y = K0.fy, h = o.h ?? 0.45, t = 0.4, loop = runLoop(P);
  g.mat(o.trim || 'trim').damp(0.15);
  g.run(loop, g.lod ? [[0.3, y - 0.1], [0.3, y + 0.15], [0, y + 0.15], [0, y + h], [-t, y + h], [-t, y + 0.1]] : [[0.35, y - 0.1, 0.7], [0.35, y + 0.12], [0.32, y + 0.15], [0.05, y + 0.15, 0.8], [0.05, y + 0.22], [0, y + 0.26], [0, y + h - 0.12], [0.06, y + h - 0.08], [0.06, y + h - 0.03], [0.02, y + h], [-t + 0.02, y + h], [-t - 0.02, y + h - 0.04], [-t, y + h - 0.1], [-t, y + 0.05, 0.5]], { closed: true });
  g.damp(0);
  water(g, inset(P, t - 0.03), y + h - 0.1);
  polyCollider(C, P, y - 0.5, y + Math.max(h, 0.6));
  if (g.lod === 0 && o.lilies) { // lily pads
    let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; }
    for (let i = 0; i < o.lilies; i++) { const k = Math.floor(hash(i, cx) * P.length), f = 0.3 + hash(i, cz, 2) * 0.4, x = lerp(cx, P[k][0], f) + (hash(i, 3) - 0.5), z = lerp(cz, P[k][1], f) + (hash(i, 4) - 0.5); g.mat(M('leaf')).tint(COL.leaf2[0] * (0.8 + hash(i, 5) * 0.4), COL.leaf2[1] * (0.8 + hash(i, 5) * 0.4), COL.leaf2[2]); g.lathe([[0.16 + hash(i, 6) * 0.1, y + h - 0.09], [0, y + h - 0.09]], { x, z, seg: 8, a0: i, a1: i + 5.6 }); if (i % 3 === 0) { g.mat(M('leaf')).tint(COL.white); g.lathe([[0.02, 0], [0.07, 0.06], [0, 0.03]], { x, y: y + h - 0.09, z, seg: 6 }); } }
    g.tint(1);
  }
}

/** Timber lean-to shelter against a wall. Local frame: x along, back at z=0, front at z=d. */
export function shelter(K0, it) {
  const C = K0.C, g = C.g, lod = g.lod, { w, d } = it, hw = w / 2, hf = it.hf ?? 2.7, hb = it.hb ?? 3.9;
  g.at(it.x, K0.fy, it.z, it.yaw);
  const Y = (z) => lerp(hb, hf, z / d), n = Math.max(1, Math.round(w / 3));
  for (let i = 0; i <= n; i++) {
    const x = -hw + (i / n) * w;
    g.mat('trim').damp(0.4); stone(g, x - 0.2, -0.2, d - 0.2, x + 0.2, 0.35, d + 0.2, 0.03); g.damp(0);
    plank(g, x - 0.1, 0.35, d - 0.1, x + 0.1, hf, d + 0.1);
    plank(g, x - 0.09, -0.1, 0.05, x + 0.09, hb, 0.23);
    wood(g, [x, Y(0) - 0.2, 0], [x, Y(d + 0.5) - 0.2, d + 0.5], 0.12, 0.18);
    if (lod < 2) { for (const s of [-1, 1]) if ((s > 0 && i < n) || (s < 0 && i > 0)) wood(g, [x, hf - 0.7, d], [x + s * 0.65, hf - 0.1, d], 0.09, 0.09); wood(g, [x, hf - 0.6, d], [x, Y(d - 0.7) - 0.25, d - 0.7], 0.09, 0.09); }
    C.pillar(x, 0, d, 0.18, hf, TAG);
  }
  plank(g, -hw - 0.2, hf - 0.2, d - 0.09, hw + 0.2, hf, d + 0.09);
  plank(g, -hw - 0.2, hb - 0.3, 0.05, hw + 0.2, hb - 0.1, 0.23);
  if (lod === 0) for (let x = -hw + 0.6; x < hw; x += 0.7) wood(g, [x, Y(0) - 0.08, 0], [x, Y(d + 0.5) - 0.08, d + 0.5], 0.07, 0.12, { open: true });
  const e = 0.4, z1 = d + 0.55;
  g.mat(it.roof || 'slate'); g.quad([-hw - e, Y(z1), z1], [hw + e, Y(z1), z1], [hw + e, Y(-0.1), -0.1], [-hw - e, Y(-0.1), -0.1]);
  g.mat('timber').ao(0.55); g.quad([-hw - e, Y(-0.1) - 0.04, -0.1], [hw + e, Y(-0.1) - 0.04, -0.1], [hw + e, Y(z1) - 0.04, z1], [-hw - e, Y(z1) - 0.04, z1]); g.ao(1);
  g.mat('timber_h').rect(-hw - e, Y(z1) - 0.14, hw + e, Y(z1), z1);
  if (it.back) { g.mat('timber'); g.box(-hw, -0.2, -0.02, hw, hb - 0.1, 0.05, 'y'); for (const s of [-1, 1]) g.slabX([[0, -0.2], [d, -0.2], [d, 1.2], [0, 1.2]], s * hw - 0.04, s * hw + 0.04); C.solid(-hw, 0, -0.05, hw, hb, 0.1, TAG); }
  C.ice([-hw - e, Y(z1) - 0.14, z1], [hw + e, Y(z1) - 0.14, z1], 0.6);
  g.pop();
}

/** Monument: a market cross or memorial column on steps. */
export function cross(K0, it) {
  const C = K0.C, g = C.g, lod = g.lod, trim = it.trim || 'trim';
  g.at(it.x, K0.fy, it.z, it.yaw || 0);
  g.mat('steps');
  for (let i = 0; i < 3; i++) { const r = 2.2 - i * 0.5; polyBlock(g, r, -0.2 + i * 0.2, 0.2 * (i + 1), 8, 0.03); C.pillar(0, -0.5, 0, r * 0.92, 0.7 + i * 0.2, TAG); }
  g.mat(trim); polyBlock(g, 0.7, 0.6, 1.3, 8, 0.05); polyBlock(g, 0.5, 1.3, 1.5, 8, 0.04);
  g.lathe([[0.3, 1.5], [0.22, 5.0]], { seg: 8, a0: Math.PI / 8, flat: true });
  if (lod < 2) for (const y of [2.6, 3.8]) g.lathe([[0.26, y], [0.32, y + 0.06], [0.26, y + 0.14]], { seg: 8, a0: Math.PI / 8, flat: true });
  g.lathe([[0.22, 5.0], [0.45, 5.25], [0.45, 5.4], [0.36, 5.45]], { seg: 8, a0: Math.PI / 8, flat: true });
  g.lathe([[0.36, 5.45], [0.36, 6.3]], { seg: 4, a0: Math.PI / 4, flat: true });
  for (let i = 0; i < 4; i++) { g.at(0, 5.55, 0, (i * TAU) / 4); g.move(0, 0, 0.255); panel(g, 0.3, 0.65); g.pop(); }
  g.lathe([[0.42, 6.3], [0.42, 6.4], [0, 7.6]], { seg: 4, a0: Math.PI / 4, flat: true });
  g.mat('bronze').ball(0, 7.65, 0, 0.1, 6);
  C.pillar(0, 0, 0, 0.65, 6, TAG);
  L.perch(C, 0, 7.75, 0);
  g.pop();
}
