// Shared vocabulary for bespoke buildings.
import { TAU, clamp, hash, lerp, Geo } from '../../core/geo.js';
import * as K from '../../kit/parts.js';
import * as L from '../kitlib.js';
import * as W from '../walls.js';
import { opening, PROF, surroundProfile, hoodProfile, bar, circle, foil, arc, curve, offsetPath, voussoirs, spandrels } from '../../kit/arch.js';
import { tracery, emitTracery, roseTracery } from '../../kit/tracery.js';
import { grow } from '../windows.js';

export { TAU, clamp, hash, lerp, Geo, K, L, W, opening, PROF, surroundProfile, hoodProfile, bar, circle, foil, arc, curve, offsetPath, voussoirs, spandrels, tracery, emitTracery, roseTracery, grow };
export * from '../roofs.js';
export * from '../towers.js';
export * from '../ranges.js';
export { foundation, BURY } from '../found.js';

export const D2R = Math.PI / 180;
/** u on a round facade for a plan angle in degrees (0=east, 90=south). */
export const uAt = (F, deg) => { const a = deg * D2R; return F.locate(F.c[0] + Math.cos(a) * F.r, F.c[1] + Math.sin(a) * F.r)[0]; };
export const polar = (c, deg, r) => [c[0] + Math.cos(deg * D2R) * r, c[1] + Math.sin(deg * D2R) * r];
/** yaw facing outward at plan angle deg */
export const yawAt = (deg) => Math.atan2(Math.cos(deg * D2R), Math.sin(deg * D2R));
export const face = (B, side) => B.F.find((F) => F.side === side);
export const uOf = (F, x, z) => F.locate(x, z)[0];

/** Add a decorative recessed opening to a facade during planning. */
export function deco(F, u, y, kind, w, h, o = {}) {
  const op = opening(kind, w, h, w > 4 ? 8 : 5, o.arch || {});
  return F.addHole(u, y, op, { deco: { kind, w, h, ...o }, margin: o.margin ?? 0.3 });
}
/** Emit all decorative openings of a facade. */
export function emitDeco(C, B, F) {
  const g = C.g, st = B.st;
  for (const h of F.holes) {
    if (!h.deco) continue;
    const o = h.deco, op = g.lod ? opening(o.kind, o.w, o.h, g.lod > 1 ? 2 : 3, o.arch || {}) : h.op, d = o.d ?? 0.5;
    F.at(g, h.x, h.y, 0);
    const fill = o.fill || 'blind', v0 = g.nv;
    g.mat(o.trim || st.trim);
    if (g.lod >= 2) g.sweep(op.path, [[0, -d, 0.5], [0.1, 0.02, 0.9]], { closed: op.closed });
    else g.sweep(op.path, g.lod ? [[0, -d, 0.55], [0, -0.1, 0.8], [0.12, 0.05], [0.25, 0.03], [0.27, -0.3]] : [[0, -d, 0.5], [0, -0.2, 0.65], [0.06, -0.12, 0.8], [0.1, 0.0], [0.16, 0.08], [0.24, 0.08], [0.3, 0.02], [0.32, -0.3]], { closed: op.closed });
    if (!op.round) { g.ao(0.75).floor(-o.w / 2, -d, o.w / 2, 0, 0).ao(1); if (g.lod < 2 && o.sill !== false) g.box(-o.w / 2 - 0.35, -0.22, -0.3, o.w / 2 + 0.35, 0, 0.16, 'z'); }
    if (fill === 'glass') L.glaze(C, op, -d + 0.01, { lit: o.lit ?? 0.8, group: o.group, gain: o.gain, glow: o.glow ?? 1.2, flags: (o.flags || 0) | (o.tr && o.tr !== 'single' ? 128 : 0), art: o.art, lightW: o.lightW, v0 });
    else if (fill === 'dark') g.mat('dark').fill(op.outline(), -d);
    else if (fill === 'glow') { g.mat('lamp_dim').group(o.group || 'castle:lamps').fill(op.outline(), -d); g.group(null); }
    else if (fill === 'infill') g.mat('infill').ao(0.8).fill(op.outline(), -d).ao(1);
    else if (fill === 'door') K.oakDoor(g, op, -d);
    else g.mat(o.back || st.wall).ao(0.6).tint(0.85).fill(op.outline(), -d).reset();
    g.mat(o.trim || st.trim);
    if (o.tr && g.lod < 2) {
      if (op.round) emitTracery(g, roseTracery(o.w / 2, o.h / 2, o.tr, { lod: g.lod }), clamp(o.w * 0.03, 0.08, 0.25), 0.3, -d + 0.25);
      else emitTracery(g, tracery(op, o.tr, { lod: g.lod, lights: o.lights }).bars, clamp(0.08 + o.w * 0.025, 0.1, 0.3), 0.25, -d + 0.22);
    }
    if (o.statue !== undefined) L.statueAt(C, 0, 0, -d * 0.45, o.h * 0.68, o.statue === true ? undefined : o.statue);
    if (o.fn) o.fn(g, op, h);
    g.pop();
  }
}

/** Row of applied blind arches along a planar span. */
export function blindArcade(C, B, F, u0, u1, y, h, o = {}) {
  const g = C.g; if (g.lod >= 2 && !o.far) return;
  const st = B.st, bay = o.bay ?? 1.6, n = Math.max(1, Math.round((u1 - u0) / bay)), bw = (u1 - u0) / n, p = o.p ?? 0.18;
  const op = opening(o.kind || 'lancet', bw - (o.pier ?? 0.3), h, g.L(4, 2, 2), o.arch || {});
  for (let i = 0; i < n; i++) {
    const u = u0 + (i + 0.5) * bw;
    if (o.force !== true && (!F.clear(u - bw / 2, y, u + bw / 2, y + h, 0.05) || !F.exposed(u, y + h / 2))) continue;
    F.at(g, u, y, (o.d || 0) + 0.04);
    if (o.lit && hash(u, y, F.uoff) < o.lit) L.glaze(C, op, 0.03, { lit: 1, gain: 1.1, glow: 0.8 });
    else g.mat(o.back || st.wall).ao(0.62).tint(0.85).fill(op.path, 0.02).reset();
    g.mat(st.trim);
    if (g.lod < 2) g.sweep(op.path, g.lod ? [[0, 0, 0.6], [0.06, p], [0.16, p], [0.16, -0.2]] : [[0, 0, 0.55], [0, p * 0.6, 0.7], [0.05, p], [0.12, p], [0.16, p * 0.6], [0.16, -0.25]]);
    if (o.shafts && g.lod === 0) { g.mat(o.shafts === true ? st.trim : o.shafts); K.shaft(g, -bw / 2, 0, op.spring, p, 0.08, o.cap || 'leaf', st.trim); }
    g.pop();
  }
  if (o.base !== false && g.lod < 2) { g.mat(st.trim); for (const [a, b] of F.spans(u0, u1, y - 0.3, y, { holes: !o.force })) F.mould(g, a, b, PROF.string(y - 0.12, p + 0.05, g.lod), { d: o.d }); }
}

/** Gable wall triangle with holes, in the current frame (x centred, base y=0). */
export function gableWall(g, hw, h, holes, z = 0) {
  // horizontal strips clipped to the triangle
  const ys = new Set([0, h]); for (const q of holes) { ys.add(clamp(q.y, 0, h)); ys.add(clamp(q.y + q.op.h, 0, h)); }
  const Y = [...ys].sort((a, b) => a - b), X = (y) => hw * (1 - y / h);
  for (let j = 0; j < Y.length - 1; j++) {
    const a = Y[j], b = Y[j + 1], mid = (a + b) / 2, row = holes.filter((q) => q.y < mid && q.y + q.op.h > mid).sort((p, q) => p.x - q.x);
    let l = null;
    const seg = (xa, xb, la, lb) => { // la/lb: left edge at a/b ; xa/xb right edge
      if (xa - la < 1e-4 && xb - lb < 1e-4) return; g.quad([la, a, z], [xa, a, z], [xb, b, z], [lb, b, z]); };
    let la = -X(a), lb = -X(b);
    for (const q of row) { seg(q.x - q.op.w / 2, q.x - q.op.w / 2, la, lb); la = lb = q.x + q.op.w / 2; }
    seg(X(a), X(b), la, lb);
  }
  for (const q of holes) spandrels(g, q.op, z, q.x, q.y);
}
/** Recessed opening inside a custom wall in the current frame. */
export function recess(C, op, x, y, o = {}) {
  const g = C.g, d = o.d ?? 0.5; g.at(x, y, o.z || 0);
  const v0 = g.nv;
  g.mat(o.trim || 'trim');
  g.sweep(op.path, g.lod ? [[0, -d, 0.55], [0.12, 0.03]] : [[0, -d, 0.5], [0, -0.15, 0.7], [0.08, 0.02], [0.18, 0.08], [0.28, 0.02]], { closed: op.closed });
  if (!op.round) g.floor(-op.w / 2, -d, op.w / 2, 0, 0);
  const fill = o.fill || 'glass';
  if (fill === 'glass') L.glaze(C, op, -d + 0.01, { lit: o.lit ?? 0.9, group: o.group, gain: o.gain, glow: o.glow ?? 1.2, flags: (o.flags || 0) | (o.tr && o.tr !== 'single' ? 128 : 0), art: o.art, lightW: o.lightW, v0 });
  else if (fill === 'dark') g.mat('dark').fill(op.outline(), -d);
  else if (fill === 'glow') { g.mat(o.glowMat || 'lamp_soft').group(o.group || 'castle:lamps').fill(op.outline(), -d); g.group(null); }
  else if (fill !== 'none') g.mat(o.back || 'earlyEnglish').ao(0.6).fill(op.outline(), -d).ao(1);
  g.mat(o.trim || 'trim');
  if (o.tr && (g.lod < 2 || op.w > 4)) {
    if (op.round) emitTracery(g, roseTracery(op.w / 2, op.h / 2, o.tr, { lod: g.lod }), clamp(op.w * 0.03, 0.08, 0.25), 0.3, -d + 0.25);
    else emitTracery(g, tracery(op, o.tr, { lod: g.lod, lights: o.lights }).bars, clamp(0.08 + op.w * 0.025, 0.1, 0.3), 0.25, -d + 0.22);
  }
  g.pop();
}

/** Clock dial facing +Z centred at origin. */
export function clockFace(C, R, o = {}) {
  const g = C.g, n = g.L(48, 24, 16);
  g.mat('clock').user(0, R);
  const c = g.v(0, 0, 0.05, 0, 0, 1, 0, 0);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.v(Math.cos(a) * R, Math.sin(a) * R, 0.05, 0, 0, 1, Math.cos(a), Math.sin(a)); }
  for (let i = 0; i < n; i++) g.tri(c, c + 1 + i, c + 1 + ((i + 1) % n));
  g.user(0, 0);
  g.mat(o.trim || 'trim_pale');
  const ring = circle(0, 0, R, n);
  g.sweep(ring, g.lod ? [[0, 0, 0.6], [0.1 * R * 0.3, 0.4], [R * 0.18, 0.3], [R * 0.2, -0.5]] : [[0, 0, 0.6], [0, 0.25, 0.7], [R * 0.04, 0.4], [R * 0.08, 0.45], [R * 0.11, 0.3, 0.8], [R * 0.15, 0.42], [R * 0.2, 0.3], [R * 0.22, -0.6]], { closed: true });
  g.mat('gilt').sweep(circle(0, 0, R * 0.97, n), [[-R * 0.03, 0.06], [0, 0.16], [R * 0.03, 0.06]], { closed: true });
  g.ball(0, 0, 0.35, R * 0.06, 8);
  if (C.rec) {
    const base = g.mat4();
    for (const [len, wdt, z, k] of [[0.55, 0.07, 0.22, 12], [0.82, 0.045, 0.3, 1]]) {
      const h = new Geo(256, 0); h.mat('iron');
      const L1 = R * len, w1 = R * wdt;
      h.slab([[-w1 * 0.6, -L1 * 0.2], [w1 * 0.6, -L1 * 0.2], [w1 * 0.4, L1 * 0.7], [w1 * 1.6, L1 * 0.78], [0, L1], [-w1 * 1.6, L1 * 0.78], [-w1 * 0.4, L1 * 0.7]], z, z + 0.06, { back: true });
      h.mat('gilt').slab([[-w1 * 0.2, 0], [w1 * 0.2, 0], [w1 * 0.15, L1 * 0.75], [-w1 * 0.15, L1 * 0.75]], z + 0.06, z + 0.08);
      C.dyn.push({ name: 'hand', kind: 'clock', geo: h, matrix: (_, hour) => rotZ(base, -((hour % k) / k) * TAU) });
    }
    L.glowAt(C, 0, 0, 1, 3, 'castle:lamps', [1, 0.75, 0.45]);
  }
}
export function rotZ(m, a) { const c = Math.cos(a), s = Math.sin(a), o = new Float32Array(m); for (let i = 0; i < 3; i++) { o[i] = m[i] * c + m[4 + i] * s; o[4 + i] = -m[i] * s + m[4 + i] * c; } return o; }
export function rotX(m, a) { const c = Math.cos(a), s = Math.sin(a), o = new Float32Array(m); for (let i = 0; i < 3; i++) { o[4 + i] = m[4 + i] * c + m[8 + i] * s; o[8 + i] = -m[4 + i] * s + m[8 + i] * c; } return o; }

/** Swinging bell hung from the current origin. */
export function bell(C, R) {
  if (!C.rec) return;
  const base = C.g.mat4();
  const g = new Geo(2048, 0), H = R * 1.7;
  g.mat('oak_h').box(-R * 1.1, -0.18 * R, -0.18 * R, R * 1.1, 0.22 * R, 0.18 * R);
  g.mat('bellmetal');
  const y = -0.35 * R - H;
  g.lathe([[R, 0], [R * 1.02, H * 0.06], [R * 0.86, H * 0.2], [R * 0.66, H * 0.45], [R * 0.6, H * 0.8], [R * 0.52, H * 0.95], [R * 0.3, H], [0, H]].map((p) => [p[0], p[1] + y]), { seg: 20, crease: 50 });
  g.lathe([[0, H * 0.9], [R * 0.5, H * 0.8], [R * 0.58, H * 0.4], [R * 0.92, 0]].map((p) => [p[0], p[1] + y]), { seg: 16 });
  for (const t of [0.25, 0.75]) { const rr = t < 0.5 ? R * 0.83 : R * 0.61; g.lathe([[rr, y + H * t - 0.05], [rr + 0.05 * R, y + H * t], [rr - 0.02, y + H * t + 0.06]], { seg: 20 }); }
  g.cyl(0, y + H, 0, R * 0.15, R * 0.15, 0.4 * R, 8);
  g.mat('iron').cyl(0, y, 0, 0.05 * R, 0.05 * R, H * 0.8, 6); g.ball(0, y + 0.05, 0, R * 0.16, 8);
  C.dyn.push({ name: 'bell', kind: 'bell', geo: g, matrix: (a) => rotX(base, a) });
}

/** Clustered pier / shaft bundle on a wall. */
export function cluster(g, x, y0, y1, z, r, mat, trim) {
  g.mat(mat);
  if (g.lod >= 2) { g.box(x - r, y0, z - r, x + r, y1, z + r, 'zyY'); return; }
  for (const [dx, dz, k] of [[0, r * 0.5, 0.6], [-r * 0.7, 0, 0.45], [r * 0.7, 0, 0.45]]) g.cyl(x + dx, y0, z + dz, r * k, r * k, y1 - y0, g.L(8, 5), { top: false });
  g.mat(trim);
  for (let y = y0; y <= y1 + 0.01; y += Math.max(4, (y1 - y0) / Math.max(1, Math.round((y1 - y0) / 8)))) g.box(x - r * 1.3, y - 0.12, z - r, x + r * 1.3, y + 0.12, z + r * 1.25, 'z');
}

/** Reserve a box in front of a facade during planning. */
export function reserve(C, F, u0, u1, d, y0, y1) {
  const p = F.P((u0 + u1) / 2, 0, d / 2), n = F.N((u0 + u1) / 2);
  C.site.occupy({ center: [p[0], p[2]], size: [u1 - u0, d], yaw: Math.atan2(n[0], n[1]), y0, y1 });
  F.take(u0, y0, u1, y1);
}
