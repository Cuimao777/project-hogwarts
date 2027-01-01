// Shared materials and modelling helpers for the clock pack (owlery, clock room, belfry, astronomy).
import { Geo, TAU, clamp, lerp, curve, v3, m4, rng, defineMat, opening, W_CASTLE, smoothstep } from '../../lib.js';

import { subtractAll } from '../../layout/poly.js';

export const PI = Math.PI, HP = Math.PI / 2;
export const AMBER = [1.0, 0.6, 0.28], MOON = [0.55, 0.68, 1.0];

// ---------------------------------------------------------------- materials
// Slightly reduced metalness keeps large cast parts readable in dim interiors.
defineMat('clock_brass', 'metal', [0.72, 0.47, 0.17], { rough: 0.34, metal: 0.9, size: 0.7, bump: 0.35 });
defineMat('clock_brass_old', 'metal', [0.52, 0.34, 0.14], { rough: 0.45, metal: 0.85, size: 0.8, bump: 0.5 });
defineMat('clock_gilt', 'metal', [0.9, 0.62, 0.24], { rough: 0.32, metal: 0.85, size: 0.6, bump: 0.3 });
defineMat('clock_polished', null, [0.8, 0.52, 0.2], { rough: 0.3, metal: 0.95 });
defineMat('clock_iron', 'metal', [0.13, 0.12, 0.115], { rough: 0.5, metal: 0.7, bump: 0.6 });
defineMat('clock_iron_green', null, [0.035, 0.055, 0.047], { rough: 0.45, metal: 0.5 });
defineMat('clock_steel', 'metal', [0.45, 0.45, 0.47], { rough: 0.34, metal: 0.9, bump: 0.4 });
defineMat('clock_copper', 'metal', [0.62, 0.3, 0.17], { rough: 0.4, metal: 0.9, size: 0.7, bump: 0.4 });
defineMat('clock_bronze', null, [0.62, 0.38, 0.17], { rough: 0.36, metal: 0.9 });
defineMat('clock_bronze_dark', null, [0.36, 0.23, 0.12], { rough: 0.46, metal: 0.85 });
defineMat('clock_verdigris', 'metal', [0.12, 0.2, 0.16], { rough: 0.7, metal: 0.4 });
defineMat('clock_timber', 'wood', [0.11, 0.072, 0.045], { rough: 0.78, wood: true, macro: 0.6, size: 2.4 });
defineMat('clock_timber_grey', 'wood', [0.13, 0.11, 0.09], { rough: 0.85, wood: true, macro: 0.7, size: 2.0 });
defineMat('clock_timber_dark', 'wood', [0.07, 0.048, 0.033], { rough: 0.8, wood: true, macro: 0.6, size: 2.4 });
defineMat('clock_perch', 'wood', [0.2, 0.155, 0.11], { rough: 0.75, wood: true, macro: 0.4 });
defineMat('clock_straw', 'straw', [0.26, 0.2, 0.11], { rough: 0.9, macro: 1 });
defineMat('clock_straw_old', 'straw', [0.18, 0.14, 0.085], { rough: 0.9, macro: 1, size: 1.1 });
defineMat('clock_guano', 'plaster', [0.42, 0.41, 0.37], { rough: 0.8, size: 0.6 });
defineMat('clock_dial', 'plaster', [0.1, 0.08, 0.05], { mode: 'glow', emit: 0.8, size: 3, bump: 0.2 });
defineMat('clock_black', 'metal', [0.025, 0.024, 0.024], { rough: 0.6, metal: 0.2 });
defineMat('clock_dial_day', 'plaster', [0.5, 0.36, 0.2], { mode: 'window', emit: 0.5, p: 1, size: 3, bump: 0.2 });
defineMat('clock_enamel', null, [0.5, 0.46, 0.38], { rough: 0.3 });
defineMat('clock_sky', null, [0.004, 0.007, 0.022], { mode: 'stars', emit: 0.9 });
defineMat('clock_navy', 'plaster', [0.018, 0.028, 0.07], { rough: 0.8, macro: 0.6 });
defineMat('clock_navy_wood', 'wood', [0.03, 0.045, 0.09], { rough: 0.5, wood: true, macro: 0.3 });
defineMat('clock_lapis', 'marble', [0.012, 0.02, 0.06], { mode: 'marble', color2: [0.12, 0.1, 0.08], rough: 0.25, size: 2 });
defineMat('clock_star', null, [0, 0, 0], { mode: 'glow', emit: 2.4 });
defineMat('clock_dim', null, [0.1, 0.08, 0.05], { mode: 'glow', emit: 0.3 });
defineMat('clock_planet', null, [0.4, 0.4, 0.4], { mode: 'glow', emit: 0.3, rough: 0.5 });
defineMat('clock_sun', null, [0.3, 0.15, 0.05], { mode: 'glow', emit: 1.3 });
defineMat('clock_swirl', null, [0.1, 0.1, 0.1], { mode: 'swirl', emit: 0.5, rough: 0.15 });
defineMat('clock_lampglow', null, [0.4, 0.3, 0.2], { mode: 'glow', emit: 1.5, grouped: 1 });
defineMat('clock_globe', 'marble', [0.03, 0.06, 0.14], { mode: 'marble', color2: [0.5, 0.38, 0.18], rough: 0.3, size: 1.2 });
defineMat('clock_chalk', null, [0.5, 0.5, 0.47], { rough: 0.9 });
defineMat('clock_ink', null, [0.06, 0.04, 0.03], { rough: 0.9 });
defineMat('clock_lens', null, [0.03, 0.05, 0.08], { rough: 0.05, spec: 1, metal: 0.6 });
defineMat('clock_rope', 'wicker', [0.30, 0.23, 0.14], { rough: 0.95, size: 0.2 });

// ---------------------------------------------------------------- misc
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const pol = (a, r, y = 0) => [Math.cos(a) * r, y, Math.sin(a) * r];
/** yaw facing outward along polar angle a (x=cos, z=sin) */
export const yawOut = (a) => Math.atan2(Math.cos(a), Math.sin(a));
export const yawIn = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

const cache = new Map();
/** Cached prebuilt geometry for stamping. */
export function tpl(key, fn, lod = 0) {
  const k = key + ':' + lod; let g = cache.get(k);
  if (!g) { g = new Geo(512, { lod, rng: rng(key) }); fn(g, g.R); cache.set(k, g); }
  return g;
}
export function put(g, src, x, y, z, rot = 0, s = 1, tint) { g.push(m4.compose([x, y, z], rot, s)); g.stamp(src, tint); g.pop(); }

/** Stair core info in room space. */
export function coreOf(R) {
  const b = R.obstacles.find((o) => o.r && o.core) || R.obstacles.find((o) => o.r);
  const s = R.stairs[0];
  if (!b) return { x: 1e3, z: 1e3, r: 0, up: false, mx: 0, mz: 0, R: 0, d: () => 1e3 };
  return { x: b.x, z: b.z, r: b.r, R: b.core?.R ?? b.r - 0.15, up: R.stairs.some((q) => q.up), mx: s?.x ?? b.x, mz: s?.z ?? b.z, d: (x, z) => Math.hypot(x - b.x, z - b.z) - b.r };
}

/** Outline of a window as the shell cuts it (origin bottom centre). */
export function winOutline(R, w) {
  let shape = R.style.winShape || w.shape;
  if (shape === 'gothic' && w.h / w.w < 1.35) shape = 'drop'; if (shape === 'lancet' && w.h / w.w < 2) shape = 'gothic';
  const grow = w.see && W_CASTLE.on ? 0.12 : 0;
  const ww = w.w + grow * 2, hh = Math.min(w.h + grow, R.h - w.sill - 0.05);
  const pts = opening(shape, ww, hh, 7, hh * (shape === 'lancet' ? 0.6 : 0.55));
  const spring = pts.length > 4 ? pts[1][1] : hh;
  /** half width of the opening at height y */
  const half = (y) => {
    if (y <= spring) return ww / 2;
    let best = 0;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (a[0] > 1e-6 || b[0] > 1e-6) continue; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) best = Math.max(best, -lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]))); }
    return best;
  };
  return { pts, w: ww, h: hh, spring, half, shape };
}

/** Flat ceiling / floor polygon set with the stair holes removed. */
export function holedFill(R, g, y, up, holes) {
  // Imported lazily through a tiny local clipper: we reuse the space pieces.
  const S = R.S; let ps = S.pieces;
  for (const h of holes) ps = subtractAll(ps, h);
  for (const p of ps) {
    const q = p.map((v) => S.F.l(v[0], v[1])), b = g.vcount;
    for (const v of q) g.vertex(v[0], y, v[1], 0, up ? 1 : -1, 0, v[0], v[1]);
    for (let i = 1; i < q.length - 1; i++) up ? g.tri(b, b + i + 1, b + i) : g.tri(b, b + i, b + i + 1);
  }
}

// ---------------------------------------------------------------- primitives
/** Run fn with the lathe axis (+Y) turned to +Z. */
export const zAxis = (g, x, y, z, fn) => g.in(x, y, z, [HP, 0, 0], fn);
/** Run fn with the lathe axis turned to +X. */
export const xAxis = (g, x, y, z, fn) => g.in(x, y, z, [0, 0, -HP], fn);

/** Annulus in local XY (axis Z) with chamfered edges. */
export function hoop(g, r0, r1, z0, z1, seg = 32, bev = 0, arc = TAU, phase = 0) {
  const b = Math.min(bev, (r1 - r0) * 0.4, (z1 - z0) * 0.4);
  const p = b > 0 && !g.lod ? [[r0 + b, z0], [r1 - b, z0], [r1, z0 + b], [r1, z1 - b], [r1 - b, z1], [r0 + b, z1], [r0, z1 - b], [r0, z0 + b], [r0 + b, z0]] : [[r0, z0], [r1, z0], [r1, z1], [r0, z1], [r0, z0]];
  return g.in(0, 0, 0, [HP, 0, 0], () => g.lathe(p, { seg, crease: 30, arc, phase }));
}
/** Horizontal annulus (axis Y). */
export function ringY(g, r0, r1, y0, y1, seg = 32, o = {}) {
  const b = Math.min(o.bev || 0, (r1 - r0) * 0.4, (y1 - y0) * 0.4);
  const p = b > 0 ? [[r0 + b, y0], [r1 - b, y0], [r1, y0 + b], [r1, y1 - b], [r1 - b, y1], [r0 + b, y1], [r0, y1 - b], [r0, y0 + b], [r0 + b, y0]] : [[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]];
  return g.lathe(p, { seg, crease: 30, ...o });
}
/** Flat annulus in XY facing +Z. */
export function annulus(g, r0, r1, z, seg = 32, a0 = 0, a1 = TAU, dir = 1) {
  const base = g.vcount;
  for (let i = 0; i <= seg; i++) { const a = lerp(a0, a1, i / seg), c = Math.cos(a), s = Math.sin(a); g.vertex(c * r0, s * r0, z, 0, 0, dir, c * r0, s * r0); g.vertex(c * r1, s * r1, z, 0, 0, dir, c * r1, s * r1); }
  for (let i = 0; i < seg; i++) { const k = base + i * 2; if (dir > 0) g.quadIdx(k, k + 1, k + 3, k + 2); else g.quadIdx(k, k + 2, k + 3, k + 1); }
  return g;
}
/** Flat annulus on the floor plane. */
export function annulusY(g, r0, r1, y, seg = 48, a0 = 0, a1 = TAU, dir = 1, cx = 0, cz = 0) {
  const base = g.vcount;
  for (let i = 0; i <= seg; i++) { const a = lerp(a0, a1, i / seg), c = Math.cos(a), s = Math.sin(a); g.vertex(cx + c * r0, y, cz + s * r0, 0, dir, 0, cx + c * r0, cz + s * r0); g.vertex(cx + c * r1, y, cz + s * r1, 0, dir, 0, cx + c * r1, cz + s * r1); }
  for (let i = 0; i < seg; i++) { const k = base + i * 2; if (dir > 0) g.quadIdx(k, k + 2, k + 3, k + 1); else g.quadIdx(k, k + 1, k + 3, k + 2); }
  return g;
}
/** Disc in XY facing +Z. */
export function discZ(g, x, y, z, r, seg = 24, dir = 1) {
  const c = g.vertex(x, y, z, 0, 0, dir, x, y);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; g.vertex(px, py, z, 0, 0, dir, px, py); }
  for (let i = 0; i < seg; i++) dir > 0 ? g.tri(c, c + 1 + i, c + 2 + i) : g.tri(c, c + 2 + i, c + 1 + i);
  return g;
}
/** Flat stroke in XY. */
export function stroke(g, x0, y0, x1, y1, w, z = 0) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
  const b = g.vertex(x0 - nx, y0 - ny, z, 0, 0, 1, x0, y0);
  g.vertex(x1 - nx, y1 - ny, z, 0, 0, 1, x1, y1); g.vertex(x1 + nx, y1 + ny, z, 0, 0, 1, x1, y1); g.vertex(x0 + nx, y0 + ny, z, 0, 0, 1, x0, y0);
  return g.quadIdx(b, b + 1, b + 2, b + 3);
}
/** Flat stroke on the floor plane. */
export function strokeY(g, x0, z0, x1, z1, w, y, dir = 1) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
  return g.face([x0 - nx, y, z0 - nz], [x1 - nx, y, z1 - nz], [x1 + nx, y, z1 + nz], [x0 + nx, y, z0 + nz], [0, dir, 0]);
}
/** N-pointed star in XY. */
export function starZ(g, x, y, r, z = 0, n = 4, inner = 0.35, rot = 0, dir = 1) {
  const c = g.vertex(x, y, z, 0, 0, dir, x, y), m = n * 2;
  for (let i = 0; i < m; i++) { const a = rot + (i / m) * TAU, rr = i % 2 ? r * inner : r; g.vertex(x + Math.cos(a) * rr, y + Math.sin(a) * rr, z, 0, 0, dir, 0, 0); }
  for (let i = 0; i < m; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % m); dir > 0 ? g.tri(c, a, b) : g.tri(c, b, a); }
  return g;
}
/** Chamfered timber between two points (cheaper than bb: 16 tris + caps). */
export function timber(g, a, b, w, h = w, o = {}) {
  return g.along(a, b, (len) => {
    const hw = w / 2, hh = h / 2, c = Math.min(o.c ?? Math.min(w, h) * 0.14, hw * 0.5, hh * 0.5);
    const P = [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]];
    let u = g.R() * 3; const v0 = g.R() * 3, w0 = g._wear;
    for (let i = 0; i < 8; i++) {
      const p = P[i], q = P[(i + 1) % 8], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l;
      g.wear(i % 2 ? Math.min(1, w0 + 0.4) : w0);
      // profile in (x,z); outward normal (dz, -dx)
      const k = g.vertex(p[0], 0, p[1], nx, 0, nz, u, v0);
      g.vertex(p[0], len, p[1], nx, 0, nz, u, v0 + len); g.vertex(q[0], len, q[1], nx, 0, nz, u + l, v0 + len); g.vertex(q[0], 0, q[1], nx, 0, nz, u + l, v0);
      g.quadIdx(k, k + 1, k + 2, k + 3); u += l;
    }
    g.wear(w0);
    if (o.caps !== false) for (const [y, s] of [[0, -1], [len, 1]]) {
      const k = g.vcount; for (const p of P) g.vertex(p[0], y, p[1], 0, s, 0, p[0], p[1]);
      for (let i = 1; i < 7; i++) s > 0 ? g.tri(k, k + i + 1, k + i) : g.tri(k, k + i, k + i + 1);
    }
  }, o.up);
}
/** Curved timber brace along a path. */
export function brace(g, path, w, h, side) {
  const a = w / 2, b = h / 2, c = Math.min(a, b) * 0.3;
  return g.sweep(path, [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]], { closed: true, side, crease: 30 });
}
/** Quarter-round brace from a (on a post) curving up to b (under a beam). */
export function knee(g, a, b, w, h = w * 1.2, n = 5) {
  const ctrl = [a[0], b[1], a[2]];
  const path = curve(n, (t) => { const s = 1 - t; return [0, 1, 2].map((k) => s * s * a[k] + 2 * s * t * ctrl[k] + t * t * b[k]); });
  let side = v3.cross([b[0] - a[0], 0, b[2] - a[2]], [0, 1, 0]); side = v3.norm(side);
  return brace(g, path, w, h, side);
}
/** Slightly irregular pole. */
export function pole(g, a, b, r, seg = 6, wob = 0.01, n = 4) {
  const ph = g.R() * 6;
  const p = curve(n, (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * PI) * wob, lerp(a[2], b[2], t)]);
  g.tube(p, (t) => r * (1 + 0.1 * Math.sin(t * 9 + ph)), { seg });
  return p;
}
/** Coil of rope lying on the floor. */
export function coil(g, x, y, z, r = 0.25, turns = 4, th = 0.018) {
  g.m('clock_rope');
  const n = turns * 12;
  g.tube(curve(n, (t) => { const a = t * turns * TAU, rr = r * (0.75 + 0.25 * Math.sin(t * 5)) - t * 0.04; return [x + Math.cos(a) * rr, y + th + t * turns * th * 1.5, z + Math.sin(a) * rr]; }), th, { seg: 5 });
}
/** Iron strap around a vertical post. */
export function strap(g, x, y, z, w, d = w, h = 0.08) { g.m('clock_iron'); g.bb(x, y, z, w + 0.03, h, d + 0.03, 0.008); }

/** Turned finial / knob. */
export function finial(g, x, y, z, s = 0.1, seg = 8) {
  g.lathe([[s * 0.5, 0], [s * 0.5, s * 0.3], [s * 0.25, s * 0.5], [s * 0.6, s * 1.0], [s * 0.55, s * 1.4], [s * 0.2, s * 1.8], [0, s * 2.6]], { x, y, z, seg });
}

// ---------------------------------------------------------------- gears
/**
 * Spur gear in local XY, axis +Z, centred at origin. Tooth 0 points along +X.
 * N teeth, module m (pitch radius = m*N/2), thickness t.
 * o: {mat, spokes, rim, hub, solid, curve, tint, axle:[z0,z1], escape}
 */
export function gear(g, N, m, t, o = {}) {
  const rp = (m * N) / 2, ra = rp + m * (o.escape ? 1.6 : 1.0), rf = rp - m * (o.escape ? 1.8 : 1.25);
  const rimW = o.rim ?? clamp(rp * 0.13, m * 1.6, 0.3), ri = o.solid || rp < m * 7 ? 0 : rf - rimW;
  const z0 = -t / 2, z1 = t / 2, pitch = TAU / N;
  g.m(o.mat || 'clock_brass'); if (o.tint) g.c(o.tint);
  // outline of one tooth: [angle offset in pitches, radius]
  const T = o.escape ? [[-0.5, rf], [-0.35, rf], [0.22, ra], [0.28, ra], [0.34, rf], [0.5, rf]]
    : o.cheap ? [[-0.5, rf], [-0.27, rf], [-0.12, ra], [0.12, ra], [0.27, rf], [0.5, rf]]
      : [[-0.5, rf], [-0.3, rf], [-0.24, rp - m * 0.2], [-0.13, ra], [0.13, ra], [0.24, rp - m * 0.2], [0.3, rf], [0.5, rf]];
  const bev = o.cheap || g.lod ? 0 : Math.min(t * 0.18, m * 0.25);
  const inner = ri || Math.min(rf * 0.3, 0.001);
  const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const w0 = g._wear;
  for (let i = 0; i < N; i++) {
    const a0 = i * pitch;
    const pts = T.map(([f, r]) => P(a0 + f * pitch, r));
    // side walls
    for (let k = 0; k < pts.length - 1; k++) {
      const p = pts[k], q = pts[k + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l < 1e-6) continue;
      const nx = dy / l, ny = -dx / l;
      const b = g.vertex(p[0], p[1], z0, nx, ny, 0, 0, z0);
      g.vertex(q[0], q[1], z0, nx, ny, 0, l, z0); g.vertex(q[0], q[1], z1 - bev, nx, ny, 0, l, z1); g.vertex(p[0], p[1], z1 - bev, nx, ny, 0, 0, z1);
      g.quadIdx(b, b + 1, b + 2, b + 3);
    }
    // faces: fan from an inner point per tooth
    const ia = P(a0 - pitch / 2, inner), ib = P(a0 + pitch / 2, inner);
    for (const [z, d] of [[z1, 1], [z0, -1]]) {
      if (d < 0 && o.back === false) continue;
      const sh = d > 0 && bev ? bev : 0;
      const F = sh ? T.map(([f, r]) => P(a0 + f * pitch * (r > rf + 1e-6 ? 1 - (sh / rp) / pitch * 1.5 : 1), r - sh)) : pts;
      const c = g.vertex(ia[0], ia[1], z, 0, 0, d, ia[0], ia[1]);
      g.vertex(ib[0], ib[1], z, 0, 0, d, ib[0], ib[1]);
      for (const p of F) g.vertex(p[0], p[1], z, 0, 0, d, p[0], p[1]);
      const tri = (a, b, e) => (d > 0 ? g.tri(a, b, e) : g.tri(a, e, b));
      const L = F.length, mid = L >> 1;
      for (let k = 0; k < mid; k++) tri(c, c + 2 + k, c + 3 + k);
      tri(c, c + 2 + mid, c + 1);
      for (let k = mid; k < L - 1; k++) tri(c + 1, c + 2 + k, c + 3 + k);
      if (sh) {
        g.wear(Math.min(1, w0 + 0.5));
        for (let k = 0; k < L - 1; k++) {
          const p = pts[k], q = pts[k + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l < 1e-6) continue;
          const nx = (dy / l) * 0.7, ny = (-dx / l) * 0.7;
          const b = g.vertex(p[0], p[1], z1 - bev, nx, ny, 0.7, 0, 0);
          g.vertex(q[0], q[1], z1 - bev, nx, ny, 0.7, l, 0); g.vertex(F[k + 1][0], F[k + 1][1], z1, nx, ny, 0.7, l, bev); g.vertex(F[k][0], F[k][1], z1, nx, ny, 0.7, 0, bev);
          g.quadIdx(b, b + 1, b + 2, b + 3);
        }
        g.wear(w0);
      }
    }
  }
  const hub = o.hub ?? clamp(rp * 0.16, 0.03, 0.4);
  if (ri) {
    const seg = clamp(Math.round(N * 0.8), 16, 64);
    // inner wall of rim
    g.in(0, 0, 0, [HP, 0, 0], () => g.lathe([[ri, z1], [ri, z0]], { seg, crease: 30 }));
    if (o.flange !== false && rp > 0.35 && !o.cheap) { // raised rib on the rim
      const rr = ri + rimW * 0.45;
      hoop(g, rr - rimW * 0.18, rr + rimW * 0.18, z1 - 0.005, z1 + t * 0.18, seg, t * 0.05);
    }
    const ns = o.spokes ?? (rp > 1.4 ? 8 : rp > 0.7 ? 6 : rp > 0.35 ? 5 : 4), sw = o.sw ?? clamp(rp * 0.09, 0.02, 0.2), st = t * 0.7;
    const bend = o.curve ?? 0;
    for (let i = 0; i < ns; i++) {
      const a = (i / ns) * TAU + (o.phase || 0);
      if (o.cheap) { g.in(0, 0, 0, [0, 0, a], () => g.bx(hub * 0.8, -sw / 2, -st / 2, ri + 0.01, sw / 2, st / 2, 'xX')); continue; }
      const path = curve(bend ? 6 : 2, (u) => { const r = lerp(hub * 0.7, ri + rimW * 0.3, u), aa = a + bend * Math.sin(u * PI) ; return [Math.cos(aa) * r, Math.sin(aa) * r, 0]; });
      const c = sw * 0.2;
      g.sweep(path, [[-st / 2, -sw / 2 + c], [-st / 2 + c, -sw / 2], [st / 2 - c, -sw / 2], [st / 2, -sw / 2 + c], [st / 2, sw / 2 - c], [st / 2 - c, sw / 2], [-st / 2 + c, sw / 2], [-st / 2, sw / 2 - c]], { closed: true, side: [0, 0, 1], scale: (u) => 1.25 - 0.45 * u, crease: 30 });
    }
    if (o.inner && rp > 0.8) hoop(g, ri * 0.55, ri * 0.55 + sw * 0.6, -st * 0.4, st * 0.4, 32);
  }
  // hub
  if (o.hubMat) g.m(o.hubMat).c(1);
  const hl = t * 0.5 + hub * 0.35;
  if (o.cheap) zAxis(g, 0, 0, 0, () => g.cyl(0, -hl, 0, hub, hub, hl * 2, 10, 3));
  else {
    zAxis(g, 0, 0, 0, () => g.lathe([[0, -hl], [hub * 0.9, -hl], [hub, -hl + hub * 0.1], [hub, hl - hub * 0.1], [hub * 0.9, hl], [hub * 0.55, hl], [hub * 0.5, hl + hub * 0.15], [0, hl + hub * 0.15]], { seg: hub > 0.15 ? 16 : 10 }));
    if (hub > 0.12) { g.m('clock_iron'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; zAxis(g, Math.cos(a) * hub * 0.75, Math.sin(a) * hub * 0.75, hl, () => g.cyl(0, -0.005, 0, hub * 0.08, hub * 0.07, hub * 0.1, 6)); } }
  }
  if (o.axle) { g.m(o.axleMat || 'clock_steel').c(1); const ar = o.ar || hub * 0.4; zAxis(g, 0, 0, 0, () => g.cyl(0, o.axle[0], 0, ar, ar, o.axle[1] - o.axle[0], 10, 3)); }
  g.c(1);
  return rp;
}

/**
 * Gear train solver. Gears live in a shared XY plane.
 * add(x,y,N,m,z) root; mesh(parent, N, angleDeg, o) ; coax(parent, N, m, z, o)
 */
export class Train {
  constructor(speed = 0.2) { this.list = []; this.speed = speed; }
  root(x, y, N, m, z = 0, o = {}) { const q = { x, y, N, m, z, r: (m * N) / 2, k: o.k ?? 1, ph: o.ph || 0, o }; this.list.push(q); return q; }
  mesh(p, N, deg, o = {}) {
    const m = p.m, r = (m * N) / 2, th = (deg * PI) / 180, d = p.r + r;
    const pa = TAU / p.N, pb = TAU / N;
    const f = (((th - p.ph) / pa) % 1 + 1) % 1;
    const q = { x: p.x + Math.cos(th) * d, y: p.y + Math.sin(th) * d, N, m, z: o.z ?? p.z, r, k: -p.k * (p.N / N), ph: th + PI - (0.5 - f) * pb, o, parent: p };
    this.list.push(q); return q;
  }
  coax(p, N, m, z, o = {}) { const q = { x: p.x, y: p.y, N, m, z, r: (m * N) / 2, k: p.k, ph: o.ph ?? 0.3, o, host: p }; (p.kids ||= []).push(q); this.list.push(q); return q; }
}

// ---------------------------------------------------------------- roman numerals
const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
/** Roman numeral centred at origin in XY, height h. draw(x0,y0,x1,y1,w) */
export function roman(n, h, draw) {
  const s = ROMAN[n % 12], W = { I: 0.22, V: 0.62, X: 0.6 }, gap = 0.08;
  let tot = 0; for (const c of s) tot += W[c] + gap; tot -= gap;
  let x = -tot / 2; const y0 = -h / 2, y1 = h / 2, th = h * 0.13, tn = h * 0.07;
  for (const c of s) {
    const w = W[c], a = x * h, b = (x + w) * h, cx = (a + b) / 2;
    if (c === 'I') draw(cx, y0, cx, y1, th);
    else if (c === 'V') { draw(a + th * 0.3, y1, cx, y0, th); draw(b - tn * 0.3, y1, cx, y0, tn); }
    else { draw(a + th * 0.3, y1, b - th * 0.3, y0, th); draw(b - tn * 0.3, y1, a + tn * 0.3, y0, tn); }
    x += w + gap;
  }
  draw((-tot / 2) * h - th * 0.4, y1, (tot / 2) * h + th * 0.4, y1, tn * 0.8);
  draw((-tot / 2) * h - th * 0.4, y0, (tot / 2) * h + th * 0.4, y0, tn * 0.8);
}

/** Clock hand pointing +Y from origin. */
export function hand(g, L, w, t, kind = 'min') {
  const tail = L * 0.22;
  if (kind === 'hour') {
    g.prism([[-w * 0.5, -tail], [w * 0.5, -tail], [w * 0.4, L * 0.5], [w * 1.7, L * 0.68], [w * 1.2, L * 0.82], [0, L], [-w * 1.2, L * 0.82], [-w * 1.7, L * 0.68], [-w * 0.4, L * 0.5]], -t / 2, t / 2, { bevel: t * 0.2 });
  } else {
    g.prism([[-w * 0.5, -tail], [w * 0.5, -tail], [w * 0.35, L * 0.72], [w * 1.1, L * 0.8], [0, L], [-w * 1.1, L * 0.8], [-w * 0.35, L * 0.72]], -t / 2, t / 2, { bevel: t * 0.2 });
  }
  g.in(0, -tail, 0, 0, () => hoop(g, w * 0.7, w * 1.3, -t / 2, t / 2, 16));
  g.in(0, L * 0.3, 0, 0, () => hoop(g, w * 0.6, w * 1.05, -t * 0.4, t * 0.4, 14));
}

/** Current hour of the day. */
export const hourOf = (W) => W?.ctx?.world?.hour ?? 10.15;

// ---------------------------------------------------------------- bells
/** Bell hanging with its crown at y=0, mouth at y=-H, mouth radius r. */
export function bell(g, r, o = {}) {
  const H = r * 1.62, seg = o.seg || (r > 0.8 ? 40 : r > 0.4 ? 28 : 16);
  // outer profile from lip up to crown, in units of r
  const out = [[0.93, 0.0], [1.0, 0.02], [1.01, 0.07], [0.97, 0.12], [0.88, 0.22], [0.78, 0.36], [0.69, 0.52], [0.63, 0.7], [0.595, 0.9], [0.575, 1.1], [0.565, 1.3], [0.555, 1.42], [0.52, 1.52], [0.44, 1.59], [0.3, 1.62], [0, 1.625]];
  const inn = [[0, 1.5], [0.3, 1.5], [0.46, 1.45], [0.5, 1.3], [0.52, 1.0], [0.56, 0.72], [0.64, 0.5], [0.74, 0.33], [0.8, 0.2], [0.86, 0.1], [0.93, 0.0]];
  const S = (p) => p.map(([a, b]) => [a * r, b * r - H]);
  const rAt = (y) => { for (let i = 1; i < out.length; i++) if (out[i][1] >= y) { const a = out[i - 1], b = out[i]; return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); } return 0; };
  g.m(o.mat || 'clock_bronze'); if (o.tint) g.c(o.tint);
  // darker patina toward the shoulder, rubbed brighter at the sound bow
  if (o.simple || o.tint) g.lathe(S(out), { seg, smooth: true });
  else {
    const prof = S(out), ph = r * 7;
    g.surf(seg, prof.length - 1, (u, v) => { const p = prof[Math.round(v * (prof.length - 1))], a = u * TAU; return [Math.cos(a) * p[0], p[1], -Math.sin(a) * p[0]]; }, {
      wrap: true, su: TAU * r, sv: H,
      onVertex: (q, u, v) => { const n = noise2(Math.cos(u * TAU) * 3 + ph, Math.sin(u * TAU) * 3 + v * 2.5), k = (1 - 0.4 * v * v) * (0.78 + 0.22 * n); q.c(k, k * (0.97 + 0.03 * n), k * 0.95); },
    });
    g.c(1);
  }
  g.ao(0.45).c(0.6, 0.55, 0.5); g.lathe(S(inn), { seg: Math.round(seg * 0.6), smooth: true }); g.ao(1).c(1);
  if (o.simple) return H;
  // moulding wires
  g.m(o.wire || 'clock_bronze');
  for (const y of [0.16, 0.2, 0.42, 1.12, 1.16, 1.36, 1.4]) { const rr = rAt(y) * r, e = r * 0.014; g.lathe([[rr - e, y * r - H - e], [rr + e, y * r - H], [rr - e, y * r - H + e]], { seg }); }
  // inscription band
  const yb = 1.2 * r - H, rb = rAt(1.26) * r;
  g.m('clock_bronze_dark'); g.cyl(0, yb, 0, rb + r * 0.004, rAt(1.33) * r + r * 0.004, r * 0.13, seg, 0);
  if (r > 0.35) {
    g.m('clock_gilt').c(0.75);
    const n = Math.round(r * 40);
    for (let i = 0; i < n; i++) {
      if (g.R() < 0.15) continue;
      const a = (i / n) * TAU, hh = r * (0.05 + g.R() * 0.04), ww = r * (0.02 + g.R() * 0.03);
      g.in(Math.cos(a) * (rb + r * 0.006), yb + r * 0.065, Math.sin(a) * (rb + r * 0.006), yawOut(a), () => g.bx(-ww / 2, -hh / 2, -r * 0.01, ww / 2, hh / 2, r * 0.008, 'z'));
    }
    // medallions on the waist
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + PI / 4, y = 0.8, rr = rAt(y) * r;
      g.in(Math.cos(a) * rr, y * r - H, Math.sin(a) * rr, [ -0.14, yawOut(a), 0], () => {
        g.m('clock_bronze').c(1); hoop(g, r * 0.1, r * 0.13, -r * 0.02, r * 0.02, 16);
        g.m('clock_gilt').c(0.7); starZ(g, 0, 0, r * 0.09, r * 0.012, 8, 0.45);
      });
    }
    // frieze of hanging leaves under the band
    g.m('clock_bronze').c(0.9);
    const nf = Math.round(r * 22);
    for (let i = 0; i < nf; i++) { const a = (i / nf) * TAU, rr = rAt(1.05) * r; g.in(Math.cos(a) * rr, 1.08 * r - H, Math.sin(a) * rr, yawOut(a), () => g.fill([[-r * 0.05, 0.02 * r], [0, -0.1 * r], [r * 0.05, 0.02 * r]], r * 0.012)); }
  }
  g.c(1);

  return H;
}
export function clapper(g, r) {
  const H = r * 1.62;
  g.m('clock_iron');
  g.lathe([[0, -H - r * 0.12], [r * 0.03, -H - r * 0.08], [r * 0.04, -H + r * 0.05], [r * 0.11, -H + r * 0.16], [r * 0.12, -H + r * 0.22], [r * 0.1, -H + r * 0.28], [r * 0.035, -H + r * 0.36], [r * 0.03, -r * 0.1], [0, -r * 0.1]], { seg: 10 });
}

// ---------------------------------------------------------------- lanterns & lights
/** Caged iron lantern, origin at its base. Returns nothing; flame at y≈0.12*s. */
export function lanternGeo(g, s = 1, mat = 'clock_iron', glow = [1, 0.62, 0.28]) {
  g.in(0, 0, 0, 0, () => {
    g.m(mat);
    g.lathe([[0, -0.06], [0.03, -0.04], [0.1, 0], [0.11, 0.03], [0.1, 0.04], [0, 0.04]], { seg: 6, flat: true });
    g.lathe([[0.1, 0.28], [0.14, 0.29], [0.06, 0.38], [0.03, 0.4], [0.035, 0.44], [0, 0.47]], { seg: 6, flat: true });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.rod([Math.cos(a) * 0.1, 0.03, -Math.sin(a) * 0.1], [Math.cos(a) * 0.1, 0.29, -Math.sin(a) * 0.1], 0.008, 0.008, 4, false); }
    g.torus(0, 0.16, 0, 0.1, 0.006, 6, 3);
    g.in(0, 0.5, 0, [HP, 0, 0], () => g.torus(0, 0, 0, 0.035, 0.007, 10, 4));
    g.m('wax').cyl(0, 0.04, 0, 0.03, 0.028, 0.1, 8);
    g.m('lamp').c(glow).lathe([[0, 0.14], [0.018, 0.165], [0, 0.22]], { seg: 6 });
    g.m('clock_lampglow').c(glow[0] * 0.55, glow[1] * 0.42, glow[2] * 0.3).lathe([[0.03, 0.08], [0.05, 0.15], [0.035, 0.24], [0, 0.26]], { seg: 6 });
    g.c(1).m('glass_tint').c(1, 0.75, 0.45, 0.4).cyl(0, 0.04, 0, 0.095, 0.095, 0.24, 6, 0); g.c(1);
  }, s);
}
const lanternT = (mat) => tpl('lantern' + mat, (g) => lanternGeo(g, 1, mat));

/** Hanging lantern with its base at y, chain up to `top`. */
export function hangLamp(R, x, y, z, top, o = {}) {
  const s = o.s || 1.6, col = o.color || AMBER;
  R.geo((g) => { put(g, lanternT(o.mat || 'clock_iron'), x, y, z, 0.3, s); g.m('clock_iron'); const a = y + 0.53 * s; if (top - a > 0.05) { if (o.chain) g.chain([x, a, z], [x, top, z], 0.1); else g.rod([x, a, z], [x, top + 0.05, z], 0.014, 0.014, 4, false); } });
  return lampLight(R, x, y + 0.17 * s, z, s, { ...o, color: col });
}
export function lampLight(R, x, y, z, s, o = {}) {
  const col = o.color || AMBER;
  const f = R.sprite('candle', x, y - 0.03 * s, z, 0.03 * s, 0.1 * s, { i: 1.2, min: o.min });
  const h = R.sprite('halo', x, y, z, (o.halo || 0.55) * s, 1, { i: o.hi ?? 0.3, color: col, min: o.min });
  const lo = o.off || [0, -0.1, 0];
  const l = o.i === 0 ? null : R.light(x + lo[0], y + lo[1], z + lo[2], { i: o.i || 14, r: o.r || 11, color: col, flicker: 0.07, min: o.min, mode: o.mode, size: 0.3 });
  if (o.interact) R.flame([f, h], { light: l, kind: 'torch' });
  return l;
}
/** Lantern on a wall bracket; frame wall at z=0. */
export function bracketLamp(R, x, y, z, yaw, o = {}) {
  const s = o.s || 1.3, reach = o.reach || 0.55;
  return R.at(x, y, z, yaw, () => {
    R.geo((g) => {
      const top = 0.53 * s + 0.08;
      g.m('clock_iron'); g.bb(0, top - 0.2, 0.015, 0.1, 0.6, 0.03, 0.01);
      g.bar([0, top, 0], [0, top, reach + 0.08], 0.03, 0.03, 0.006);
      g.tube(curve(6, (t) => [0, top - 0.45 + 0.45 * Math.sin(t * HP), (reach * 0.85) * (1 - Math.cos(t * HP))]), 0.013, { seg: 4 });
      g.in(0, top - 0.1, 0.12, [0, HP, 0], () => g.in(0, 0, 0, [HP, 0, 0], () => g.torus(0, 0, 0, 0.08, 0.01, 10, 3)));
      put(g, lanternT(o.mat || 'clock_iron'), 0, 0, reach, 0, s);
    });
    R.glow(0, 0.2 * s, 0.03, 1.5, [0, 0, 1], o.color || AMBER, 0.1, { min: o.min });
    return lampLight(R, 0, 0.17 * s, reach, s, { ...o, off: [0, 0, 0.35], interact: o.interact ?? true });
  });
}
/** Standing lantern. */
export function standLamp(R, x, y, z, o = {}) {
  const s = o.s || 1;
  R.geo(() => put(R.d, lanternT(o.mat || 'clock_iron'), x, y + 0.05 * s, z, 0.4, s));
  return lampLight(R, x, y + 0.22 * s, z, s, { i: 6, r: 7, off: [0, 0.25, 0], interact: true, ...o });
}

// ---------------------------------------------------------------- railings & stairs
/** Iron guard rail along a polyline on the walking surface. */
export function ironRail(g, path, o = {}) {
  const h = o.h || 1.05, up = (dy) => path.map((p) => [p[0], p[1] + dy, p[2]]);
  g.m(o.mat || 'clock_iron');
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = v3.dist(a, b); if (L < 0.05) continue;
    const A = (t, dy) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + dy, lerp(a[2], b[2], t)];
    g.m(o.top || 'clock_brass_old'); g.rod(A(0, h), A(1, h), 0.03, 0.03, 8);
    g.m(o.mat || 'clock_iron'); g.rod(A(0, h * 0.5), A(1, h * 0.5), 0.014, 0.014, 5, false); g.rod(A(0, 0.1), A(1, 0.1), 0.018, 0.018, 5, false);
    const n = Math.max(1, Math.round(L / (o.every || 1.3)));
    for (let k = 0; k <= n; k++) { if (k === 0 && i) continue; const p = A(k / n, 0); g.bb(p[0], p[1] + h / 2, p[2], 0.05, h, 0.05, 0.01); g.bb(p[0], p[1] + 0.02, p[2], 0.12, 0.04, 0.12, 0.01); g.ball(p[0], p[1] + h + 0.04, p[2], 0.04, 6); }
    if (o.bars !== false) { const m = Math.round(L / 0.22); for (let k = 1; k < m; k++) { const p = A(k / m, 0); g.bx(p[0] - 0.01, p[1] + 0.1, p[2] - 0.01, p[0] + 0.01, p[1] + h, p[2] + 0.01, 'yY'); } }
  }
  void up;
}
/** Timber guard rail. */
export function woodRail(g, path, o = {}) {
  const h = o.h || 1.05, mat = o.mat || 'clock_timber';
  g.m(mat);
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = v3.dist(a, b); if (L < 0.05) continue;
    const A = (t, dy) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + dy, lerp(a[2], b[2], t)];
    g.jit(0.15); timber(g, A(0, h), A(1, h), 0.1, 0.08); timber(g, A(0, h * 0.52), A(1, h * 0.52), 0.05, 0.1); timber(g, A(0, 0.12), A(1, 0.12), 0.06, 0.1);
    const n = Math.max(1, Math.round(L / (o.every || 1.6)));
    for (let k = 0; k <= n; k++) {
      const p = A(k / n, 0); if (k || !i) { g.jit(0.15); timber(g, [p[0], p[1] - 0.15, p[2]], [p[0], p[1] + h + 0.1, p[2]], 0.12); g.lathe([[0.07, 0], [0.07, 0.03], [0, 0.1]], { x: p[0], y: p[1] + h + 0.1, z: p[2], seg: 4, phase: PI / 4, flat: true }); }
      if (o.cross && k < n) { timber(g, A(k / n, 0.15), A((k + 1) / n, h - 0.05), 0.04, 0.07); timber(g, A(k / n, h - 0.05), A((k + 1) / n, 0.15), 0.04, 0.07); }
    }
  }
  g.c(1);
}
/** Collider for a guard rail segment (axis-aligned or not). */
export function railCol(R, a, b, h = 1.1) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 0.05) return;
  R.solid((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, L, 0.1, h, Math.atan2(-dz, dx), { y: Math.min(a[1], b[1]), walk: false, shadow: false });
}
/** Walkable flight with ramp collision and sloped side guards. */
export function flight(R, a, b, w, o = {}) {
  R.ramp(a, b, w);
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), nx = (-dz / L) * w / 2, nz = (dx / L) * w / 2;
  const side = (s) => [[a[0] + nx * s, a[1], a[2] + nz * s], [b[0] + nx * s, b[1], b[2] + nz * s]];
  for (const s of o.sides || [-1, 1]) {
    const [p, q] = side(s), n = Math.ceil(L / 0.8);
    for (let i = 0; i < n; i++) { const u = v3.lerp(p, q, i / n), v = v3.lerp(p, q, (i + 1) / n); railCol(R, u, v, 1.1 + (v[1] - u[1])); }
  }
  return side;
}

/** Plank deck over a rectangle, top at y. */
export function deck(g, x0, z0, x1, z1, y, o = {}) {
  const alongX = o.alongX ?? (x1 - x0 > z1 - z0), mat = o.mat || 'wood_raw';
  g.m(mat);
  const W = alongX ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(W / 0.24)), pw = W / n;
  for (let i = 0; i < n; i++) {
    g.jit(0.25, o.tint ?? 0.9); const dy = (g.R() - 0.5) * 0.008;
    if (alongX) g.bmm(x0, y - 0.06, z0 + i * pw + 0.006, x1, y + dy, z0 + (i + 1) * pw - 0.006, 0.01);
    else g.bmm(x0 + i * pw + 0.006, y - 0.06, z0, x0 + (i + 1) * pw - 0.006, y + dy, z1, 0.01);
  }
  g.c(1).m(o.beam || 'clock_timber_dark');
  const L = alongX ? x1 - x0 : z1 - z0, k = Math.max(1, Math.round(L / 1.2));
  for (let i = 0; i <= k; i++) { const t = clamp((i / k) * L, 0.06, L - 0.06); if (alongX) g.bx(x0 + t - 0.06, y - 0.24, z0, x0 + t + 0.06, y - 0.06, z1, 'Y'); else g.bx(x0, y - 0.24, z0 + t - 0.06, x1, y - 0.06, z0 + t + 0.06, 'Y'); }
}

/** Smooth 2D value noise for organic placement. */
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const h = (i, j) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(ix, iy), h(ix + 1, iy), u), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), u), v);
}
export { smoothstep, clamp, lerp, curve, v3, m4, TAU };
