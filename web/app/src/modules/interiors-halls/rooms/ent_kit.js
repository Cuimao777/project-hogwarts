// Shared helpers for the Entrance Hall and the chamber off the Great Hall.
import { Kit, PROF, TURN, opening, archHead, archRise, offset2, outlineTop, spline, bez, qbez, arc2, circle2, foil, wallM, basis, v3, v2, m4, lerp, clamp, saturate, smoothstep, PI, TAU, rng, noise2, hexLin } from '../kit.js';
import { wallFor, wallU, wallPt, wallYaw, shiftP, circleCW, capital, columnBase, corbel } from '../arch.js';
import * as P from '../props.js';

export const TORCH = [1.0, 0.5, 0.2];

// ------------------------------------------------------------------ materials
export function defineMats(W) {
  const M = W.mats;
  const def = (n, ...a) => { if (!M.ids.has(n)) M.define(n, ...a); };
  def('ent_stone', 'ashlar', 6.0, '#7a766f', '#58564f', 0.86, { mac: 0.42, bump: 1.3 });
  def('ent_stone2', 'ashlar', 5.0, '#6f6b65', '#53514c', 0.86, { mac: 0.38, bump: 1.2 });
  def('ent_trim', 'trim', 2.6, '#8c867b', '#736e65', 0.78, { mac: 0.25, wear: 0.7 });
  def('ent_gilt', 'organic', 0.5, [0.42, 0.28, 0.11], [0.3, 0.2, 0.08], 0.42, { metal: 0.75, val: 0.4, bump: 0.3, grime: 0.6, wear: 0.3 });
  def('ent_gilt2', 'organic', 0.5, [0.3, 0.2, 0.09], [0.2, 0.13, 0.06], 0.48, { metal: 0.7, val: 0.4, bump: 0.3, grime: 0.6, wear: 0.3 });
  def('ent_trim2', 'trim', 2.6, '#7d6a58', '#6a5a4c', 0.8, { mac: 0.2, wear: 0.7 });
  def('ent_carved', 'carved', 1.3, '#94897a', '#7c7366', 0.8, { mac: 0.15 });
  def('ent_flag', 'trim', 3.4, '#6a6762', '#52504c', 0.6, { mac: 0.38, rv: 1.6, bump: 1.4, wear: 0.4 });
  def('ent_flagw', 'trim', 3.4, '#726e68', '#5b5853', 0.44, { mac: 0.32, rv: 1.6, bump: 1.0, wear: 0.4 });
  def('ent_flag2', 'trim', 3.0, '#4c4a47', '#3e3c3a', 0.5, { mac: 0.25, rv: 1.4, bump: 1.0 });
  def('ent_inlay', 'marble', 2.0, '#847f76', '#625f59', 0.42, { mac: 0.15 });
  def('ent_marble', 'marble', 3.6, '#c4bdb0', '#847f78', 0.22, { mac: 0.08, grime: 0.35 });
  def('ent_checker', 'checker', 3.2, '#9a948a', '#4a4642', 0.32, { mac: 0.12 });
  def('ent_wrought', 'hammered', 1.0, [0.07, 0.068, 0.066], [0.06, 0.04, 0.03], 0.5, { mode: 'metal', x: 0.5, metal: 0.6 });
  def('ent_marble_g', 'marble', 2.6, '#2c3a33', '#7f9484', 0.22, { grime: 0.2 });
  def('ent_marble_r', 'marble', 2.6, '#6a3a2e', '#b09a88', 0.24, { grime: 0.2 });
  def('ent_gem', 'flat', 1, [0.95, 0.95, 0.95], [0.95, 0.95, 0.95], 0.08, { mode: 'gem', x: 0.75, spec: 1.0, metal: 0.5 });
  def('ent_gemcore', 'flat', 1, [0.9, 0.9, 0.9], [0.9, 0.9, 0.9], 0.3, { mode: 'gem', x: 0.35, spec: 0.6, metal: 0.2 });
  def('ent_beam', 'wood', 3.0, '#4a3828', '#30241a', 0.75, { mac: 0.2 });
  def('ent_ceil', 'planks', 3.2, '#3a2c22', '#261d16', 0.8, { mac: 0.25 });
  def('ent_iron', 'hammered', 1.0, [0.17, 0.165, 0.16], [0.1, 0.06, 0.04], 0.55, { mode: 'metal', x: 0.55, metal: 0.8 });
  def('ent_door', 'wood', 2.6, '#5c4129', '#3c2a1b', 0.62, { mac: 0.22, wear: 0.9 });
  def('ent_door2', 'wood', 2.4, '#6a4628', '#46301c', 0.5, { mac: 0.18, wear: 0.9 });
  def('ent_far', 'flat', 1, [0.02, 0.02, 0.02], null, 0.9, { mode: 'glow', em: [1, 0.55, 0.25], ei: 0.16, grp: 0.3, fl: 0.08, rim: 0 });
  if (!M.ids.has('ent_glass') && W.fx?.glass && W.ctx.materials) {
    M.ids.set('ent_glass', W.ctx.materials.register('halls_ent_glass', { interior: true, shader: W.fx.glass, renderClass: 'transparent', color: [0.7, 0.75, 0.75], opacity: 0.07, emissive: [0.9, 0.85, 0.8], emissiveIntensity: 0.012 }));
  } else if (!M.ids.has('ent_glass')) M.ids.set('ent_glass', M.ids.get('glass'));
}

export const coreLive = (room) => {
  const s = room.ctx.services?.get('interiors');
  return !!s && !s.placeholder;
};

// ------------------------------------------------------------------ slots
// Known enchanted placements, used to keep the architecture clear and to hang stand-ins when that service is absent.
const KNOWN = {
  entrance_hall: [
    [-14, 10.09, -0.05, 1, 0, 2.68, 2.18], [-14, 10.29, -2.4, 1, 0, 0.82, 1], [-14, 10.04, 2.41, 1, 0, 1.04, 1.04],
    [14, 9.99, 2.15, -1, 0, 2.58, 3.43], [14, 9.82, 4.56, -1, 0, 1.04, 1.04], [14, 9.72, -0.32, -1, 0, 1.16, 1.51],
    [6.25, 9.95, -16, 0, 1, 1.71, 2.33], [-11.25, 10.14, -16, 0, 1, 1.47, 2.34],
    [-14, 10.04, 7.65, 1, 0, 2.58, 3.43], [-14, 10.34, 5.14, 1, 0, 1.23, 1.5],
    [-14, 3.2, 5.55, 1, 0, 1.71, 2.33], [-14, 2.86, 3.94, 1, 0, 0.82, 1], [-14, 3.11, -12.3, 1, 0, 2.68, 2.18], [14, 3.19, -5.9, -1, 0, 1.64, 2.14],
    [-4.9, 0, -15.2, 0, 1, 1.1, 2.7, 1], [4.9, 0, -15.2, 0, 1, 1.1, 2.7, 1],
  ],
  high_table_chamber: [
    [7.5, 2.48, -2.3, -1, 0, 1.88, 1.43], [7.5, 2.26, -4, -1, 0, 0.82, 1], [-7.5, 2.46, -4.35, 1, 0, 0.82, 1], [-7.5, 2.25, -3.07, 1, 0, 1.04, 1.04],
    [7.5, 2.66, 3.65, -1, 0, 1.23, 1.66], [7.5, 3.01, 2.27, -1, 0, 0.82, 1], [2.7, 2.49, -5.5, 0, 1, 0.82, 1], [3.98, 2.37, -5.5, 0, 1, 1.04, 1.04],
  ],
};
/** Slots to respect. live=true when the enchanted service owns them. */
export function slotsFor(room) {
  const has = { portrait: !!room.ctx.services?.get('portraits'), armour: !!room.ctx.services?.get('armour') };
  const out = room.slots.map((s) => ({ kind: s.kind, l: s.l, n: s.n, width: s.width || 1, height: s.height || 1, live: true, cy: s.kind === 'armour' || s.anchor === 'base' ? s.l[1] + (s.height || 2) / 2 : s.l[1] }));
  for (const [x, y, z, nx, nz, w, h, a] of KNOWN[room.id] || []) {
    const kind = a ? 'armour' : 'portrait';
    if (has[kind]) continue;
    out.push({ kind, l: [x, y, z], n: [nx, nz], width: w, height: h, live: false, cy: a ? y + h / 2 : y });
  }
  return out;
}
export function slotBlocked(slots, x, y, z, r = 0.4, h = 1) {
  for (const s of slots) if (Math.hypot(s.l[0] - x, s.l[2] - z) < s.width / 2 + r && Math.abs(s.cy - y) < s.height / 2 + h / 2) return true;
  return false;
}
/** Slot rectangles on a wall, in wall coords. */
export function wallSlots(slots, w) {
  return slots.filter((s) => s.n[0] * w.n[0] + s.n[1] * w.n[1] > 0.7 && Math.abs((s.l[0] - w.c[0]) * w.n[0] + (s.l[2] - w.c[1]) * w.n[1]) < 1.5)
    .map((s) => { const u = wallU(w, s.l[0], s.l[2]); return { u, u0: u - s.width / 2, u1: u + s.width / 2, y0: s.cy - s.height / 2, y1: s.cy + s.height / 2, s }; });
}

// ------------------------------------------------------------------ 2D helpers
export const rectP = (x0, y0, x1, y1) => [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
/** Resample a polyline to n+1 evenly spaced points. */
export function resample(pts, n) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = acc[acc.length - 1], out = []; let j = 0;
  for (let i = 0; i <= n; i++) {
    const t = (L * i) / n; while (j < pts.length - 2 && acc[j + 1] < t) j++;
    const f = clamp((t - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]), 0, 1);
    out.push([lerp(pts[j][0], pts[j + 1][0], f), lerp(pts[j][1], pts[j + 1][1], f)]);
  }
  return out;
}
/** Opening outline with a fixed point layout so that different shapes can be lofted. */
export function archN(w, h, kind, k, n = 24) {
  const rise = Math.min(h, archRise(w, kind, k)), s = h - rise;
  let head = archHead(w, kind, k, 16); const r0 = archRise(w, kind, k);
  head = resample(head.map(([x, y]) => [x, (y * rise) / (r0 || 1) + s]), n);
  return [[-w / 2, 0], ...head, [w / 2, 0]];
}
export const headOf = (out) => (out[1][0] === out[0][0] ? out.slice(1, -1) : out);
export const springOf = (out) => (Math.abs(out[1][0] - out[0][0]) < 1e-6 ? out[1][1] : out[0][1]);

/** Flat band between two outlines. */
export function band(k, A, B, z, s = 1) {
  for (let i = 0; i < A.length - 1; i++) k.face([A[i][0], A[i][1], z], [A[i + 1][0], A[i + 1][1], z], [B[i + 1][0], B[i + 1][1], z], [B[i][0], B[i][1], z], [0, 0, s]);
}

/** Individually cut voussoirs around an arch head. */
export function voussoirs(k, head, t, z0, z1, o = {}) {
  let L = 0; for (let i = 1; i < head.length; i++) L += Math.hypot(head[i][0] - head[i - 1][0], head[i][1] - head[i - 1][1]);
  let n = o.n || Math.max(5, Math.round(L / (o.size || t * 0.75))); if (n % 2 === 0) n++;
  const A = resample(head, n * 2), B = offset2(A, t), R = k.R;
  const base = k.mname, tint0 = k.tint.slice();
  for (let i = 0; i < n; i++) {
    const a = i * 2, g = 0.04;
    const key = o.key && i === (n >> 1);
    const p = (P0, j, f) => v2.lerp(P0[j], P0[j + (f > 0 ? 1 : -1)], Math.abs(f));
    const a0 = p(A, a, g), a1 = A[a + 1], a2 = p(A, a + 2, -g);
    let b0 = p(B, a, g), b1 = B[a + 1], b2 = p(B, a + 2, -g);
    if (key) { const e = (q, r) => v2.lerp(q, r, 1.25); b0 = e(a0, b0); b1 = e(a1, b1); b2 = e(a2, b2); }
    const v = 0.86 + R() * 0.14;
    if (o.alt && i % 2) k.m(o.alt, v); else k.m(base, tint0[0] * v, tint0[1] * v, tint0[2] * v);
    k.jitterUV();
    k.slab([a0, a1, a2, b2, b1, b0], z0, z1 + (key ? 0.05 : (R() - 0.5) * 0.012), { bevel: o.bevel ?? 0.018, back: !!o.back });
  }
  k.m(base, tint0[0], tint0[1], tint0[2]); k.uvOff = [0, 0];
}

/** Norman chevron (zigzag) moulding along a 2D path. */
export function chevron(k, path, off, amp, z, r = 0.03, pitch = 0.22) {
  let L = 0; for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  const n = Math.max(4, Math.round(L / pitch) * 2);
  const A = resample(path, n), O1 = offset2(A, off), O2 = offset2(A, off + amp);
  const pts = A.map((_, i) => { const q = i % 2 ? O2[i] : O1[i]; return [q[0], q[1], z]; });
  k.sweep([[-r, -r * 0.5], [-r * 0.6, r], [r * 0.6, r], [r, -r * 0.5]], pts, { ref: [0, 0, 1], inside: [0, -r], crease: 60 });
}

/** Billet / dogtooth row along a path. */
export function billets(k, path, off, z, s = 0.08, pitch = 0.24) {
  let L = 0; for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  const n = Math.max(2, Math.round(L / pitch)), A = offset2(resample(path, n * 2), off);
  for (let i = 1; i < n * 2; i += 2) {
    const p = A[i], t = v2.norm(v2.sub(A[i + 1], A[i - 1])), nn = [-t[1], t[0]];
    const c = [p[0], p[1], z], tip = [p[0], p[1], z + s * 0.8];
    const q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [c[0] + (t[0] * a + nn[0] * b) * s * 0.7, c[1] + (t[1] * a + nn[1] * b) * s * 0.7, z]);
    for (let j = 0; j < 4; j++) { const u = q[j], v = q[(j + 1) % 4]; k.face(u, v, tip, null, [(u[0] + v[0]) / 2 - c[0], (u[1] + v[1]) / 2 - c[1], s]); }
  }
}

/** Engaged shaft with base and cushion/scalloped capital. */
export function shaft(k, x, y0, y1, z, r, o = {}) {
  const seg = o.seg || 10, ch = o.ch ?? r * 2.6, bh = r * 1.6;
  const mat = k.mname, t = k.tint.slice();
  k.lathe2(x, y0, z, [[r * 1.55, 0], [r * 1.55, bh * 0.3], [r * 1.6, bh * 0.45], [r * 1.45, bh * 0.62], [r * 1.2, bh * 0.68], [r * 1.25, bh * 0.85], [r, bh]], { seg, crease: 55 });
  if (o.shaftMat) k.m(o.shaftMat, o.shaftTint ?? 1);
  const len = y1 - y0 - bh - ch;
  if (o.twist) k.lathe2(x, y0 + bh, z, Array.from({ length: 13 }, (_, i) => [r, (len * i) / 12]), { seg: 16, crease: 80, mod: (a, tt) => 1 + 0.12 * Math.sin(a * 4 + tt * len * 9) });
  else k.lathe2(x, y0 + bh, z, [[r, 0], [r * 0.96, len]], { seg, crease: 60 });
  k.m(mat, t[0], t[1], t[2]);
  for (const f of o.rings || []) k.lathe2(x, y0 + bh + len * f - r * 0.4, z, [[r, 0], [r * 1.3, r * 0.25], [r * 1.3, r * 0.55], [r, r * 0.8]], { seg, crease: 60 });
  const yc = y1 - ch;
  k.lathe2(x, yc, z, [[r, 0], [r * 1.18, ch * 0.05], [r * 1.18, ch * 0.12], [r * 1.02, ch * 0.16], [r * 1.15, ch * 0.4], [r * 1.5, ch * 0.62], [r * 1.6, ch * 0.72]], { seg: 12, crease: 60, mod: (a, tt, i) => (i > 3 ? 1 + 0.07 * Math.cos(a * 6) : 1) });
  k.rb(x, yc + ch * 0.85, z, r * 3.3, ch * 0.3, r * 3.3, r * 0.15);
}

/** Recessed Romanesque portal of several orders, built forward from the wall plane.
 *  Frame: origin bottom centre on the wall, +z into the room. */
export function portal(k, w, h, o = {}) {
  const kind = o.kind || 'round', kk = o.k ?? 0, orders = o.orders ?? 2, st = o.step ?? 0.28, dp = o.depth ?? 0.26;
  const mat = o.mat || 'ent_trim', alt = o.alt;
  const mk = (e) => archN(w + 2 * e, h + e, kind, kind === 'round' ? 0 : kk + e, o.n || 24);
  for (let i = 0; i < orders; i++) {
    const e0 = i * st, e1 = e0 + st, A = mk(e0), B = mk(e1), z = dp * (i + 1), s = springOf(A);
    k.m(mat);
    // jambs
    for (const sg of [-1, 1]) {
      const cx = sg * (w / 2 + e0 + st / 2);
      k.m(o.body || mat, 0.92); k.rb(cx + sg * st * 0.1, s / 2, z / 2 - dp * 0.2, st * 0.8, s, z - dp * 0.4, 0.02, 1, 'zy');
      k.m(mat);
      k.rb(cx, 0.16, z / 2, st * 1.02, 0.32, z + 0.04, 0.025, 1, 'zy');
      shaft(k, cx, 0.32, s - 0.02, z - st * 0.42, st * 0.3, { shaftMat: o.shaftMat, twist: o.twist && i === 0 });
    }
    // impost
    for (const sg of [-1, 1]) k.rb(sg * (w / 2 + e0 + st / 2), s, z / 2 + 0.02, st + 0.06, 0.1, z + 0.08, 0.02, 1, 'z');
    const hA = headOf(A), hB = headOf(B);
    k.reveal(hA, z - dp, hA, z, { aoA: 0.75, aoB: 0.9 });
    if (i === orders - 1 && o.chevron !== false) {
      k.keep(() => { k.occ(0.8); band(k, hA, hB, z - 0.03); });
      k.reveal(offset2(hA, 0), z, hA, z - 0.03);
      chevron(k, hA, st * 0.18, st * 0.6, z - 0.02, st * 0.13, st * 0.9);
      k.archMould(offset2(hA, st * 0.9), PROF.roll(st * 2.2), z - 0.04);
    } else if (o.voussoir !== false && i === 0) voussoirs(k, hA, st, z - dp, z, { alt, key: true });
    else { band(k, hA, hB, z - 0.06); k.archMould(offset2(hA, st * 0.15), PROF.roll(st * 4.5), z - 0.08); }
    if (i === orders - 1) {
      k.m(o.body || mat, 0.9);
      k.reveal(hB, 0, hB, z - 0.03, { out: true });
      for (const sg of [-1, 1]) k.rectZY(0, 0, z - dp * 0.4, s, sg * (w / 2 + e1), sg);
    }
  }
  k.m(mat);
  return { w: w + 2 * st * orders, h: h + st * orders, d: dp * orders };
}

/** Rosette / patera in the XY plane. */
export function rosette(k, x, y, z, r, n = 8) {
  k.tf(x, y, z, [PI / 2, 0, 0], () => {
    k.lathe2(0, 0, 0, [[r, 0], [r, r * 0.12], [r * 0.85, r * 0.2], [r * 0.8, r * 0.12], [r * 0.6, r * 0.3], [r * 0.3, r * 0.32], [r * 0.2, r * 0.45], [0, r * 0.48]], { seg: n * 2, fixed: true, crease: 60, mod: (a, t, i) => (i > 3 && i < 7 ? 1 + 0.18 * Math.cos(a * n) : 1) });
  });
}

// ------------------------------------------------------------------ balustrade
const BAL = [[0.75, 0], [1.0, 0.05], [0.95, 0.1], [0.7, 0.14], [0.98, 0.3], [0.92, 0.42], [0.55, 0.62], [0.42, 0.76], [0.62, 0.8], [0.45, 0.85], [0.6, 0.93], [0.85, 0.97], [0.85, 1]];
const balCache = new Map();
function balKit(mat, r, h, seg) {
  const key = `${mat}|${r}|${h}|${seg}`;
  let b = balCache.get(key);
  if (!b) {
    b = new Kit(256); b.m(mat);
    b.turn(0, 0, 0, r, h, BAL, seg, { pen: (i, t) => b.occ(0.7 + 0.3 * Math.sin(t * PI)) });
    balCache.set(key, b);
  }
  return b;
}
export const RAIL = (w = 0.3, h = 0.16) => [[-w * 0.36, 0], [-w * 0.4, h * 0.25], [-w * 0.5, h * 0.4], [-w * 0.5, h * 0.7], [-w * 0.42, h * 0.95], [-w * 0.25, h], [w * 0.25, h], [w * 0.42, h * 0.95], [w * 0.5, h * 0.7], [w * 0.5, h * 0.4], [w * 0.4, h * 0.25], [w * 0.36, 0]];

/** Balustrade along a polyline of base points. */
export function balustrade(k, path, o = {}) {
  const H = o.h || 1.05, mat = o.mat || 'ent_marble', w = o.w || 0.3, pitch = o.pitch || 0.3, plinth = o.plinth ?? 0.16, rh = 0.16;
  k.m(o.baseMat || mat);
  const pw = w * 0.5;
  k.sweep([[-pw, -0.02 - (o.skirt || 0)], [-pw, plinth * 0.6], [-pw * 0.85, plinth * 0.75], [-pw * 0.85, plinth], [pw * 0.85, plinth], [pw * 0.85, plinth * 0.75], [pw, plinth * 0.6], [pw, -0.02 - (o.skirt || 0)]], path, { ref: [0, 1, 0], inside: [0, plinth * 0.3], caps: !!o.caps });
  k.m(o.railMat || mat);
  k.sweep(RAIL(w, rh), path.map((p) => [p[0], p[1] + H - rh, p[2]]), { ref: [0, 1, 0], closed: true, caps: !!o.caps, crease: 50 });
  const bh = +(H - rh - plinth + 0.04).toFixed(3), r = o.r || 0.075;
  const B = balKit(o.balMat || mat, r, bh, o.seg || 8);
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.round(L / pitch));
    for (let j = 0; j < n; j++) {
      const p = v3.lerp(a, b, (j + 0.5) / n);
      k.put(B, p[0], p[1] + plinth - 0.02, p[2], 0);
    }
  }
}

/** Square panelled pedestal. */
export function pedestal(k, x, y, z, w, h, o = {}) {
  const mat = o.mat || 'ent_marble';
  k.m(mat); k.jitterUV();
  k.rb(x, y + 0.12, z, w * 1.22, 0.24, w * 1.22, 0.03, 1, 'y');
  k.rb(x, y + 0.28, z, w * 1.1, 0.1, w * 1.1, 0.03);
  k.rb(x, y + h / 2, z, w, h - 0.4, w, 0.025, 1, 'yY');
  k.rb(x, y + h - 0.2, z, w * 1.1, 0.1, w * 1.1, 0.03);
  k.rb(x, y + h - 0.08, z, w * 1.26, 0.16, w * 1.26, 0.035);
  if (o.panel !== false) for (let i = 0; i < 4; i++) k.tf(x, y, z, (i * PI) / 2, () => {
    k.m(o.inlay || 'ent_marble_g'); k.rb(0, h / 2 + 0.03, w / 2, w * 0.62, h - 0.85, 0.02, 0.008, 1, 'z');
    if (o.boss) { k.m(o.boss); rosette(k, 0, h / 2 + 0.03, w / 2 + 0.005, w * 0.2, 8); }
  });
  k.m(mat); k.uvOff = [0, 0];
}

// ------------------------------------------------------------------ fire
/** Fire effect + light. Returns handles. */
export function flame(room, p, o = {}) {
  const s = o.s || 1, dir = o.dir || [0, 0];
  const w = room.W(p);
  const fl = [];
  if (o.wide) {
    fl.push(room.fxW('torch', [w[0], w[1] - 0.04 * s, w[2]], 0.5 * s, 0.85 * s, { flag: 3, i: o.fi ?? 0.8, color: o.color }));
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; fl.push(room.fxW('torch', [w[0] + Math.cos(a) * 0.11 * s, w[1] - 0.05 * s, w[2] + Math.sin(a) * 0.11 * s], 0.3 * s, 0.5 * s, { flag: 3, i: 0.6, color: o.color })); }
  } else fl.push(room.fxW('torch', w, 0.4 * s, 0.72 * s, { flag: 3, i: o.fi ?? 0.85, color: o.color }));
  fl.push(room.fxW('halo', [w[0], w[1] + 0.3 * s, w[2]], 2.4 * s, 2.4 * s, { color: o.halo || [0.09, 0.04, 0.012], flag: 3 }));
  if (o.embers) fl.push(room.fxW('embers', [w[0], w[1] + 0.3 * s, w[2]], 0.3 * s, 1.6 * s, { flag: 3, i: 0.6 }));
  const lights = [];
  if (o.i) {
    const off = o.off ?? 0.7;
    lights.push(room.light(p[0] + dir[0] * off, p[1] + (o.up ?? 0.4), p[2] + dir[1] * off, { i: o.i, r: o.r || 14, color: o.lc || TORCH, flicker: 0.13, size: o.size || 0.45, mode: 'torch', vol: o.vol ?? 0.6 }));
  }
  if (o.interact !== false) room.candleItem(w, fl, lights, 'torch');
  return { fl, lights };
}

/** Big wrought-iron cresset on a scrolled bracket. Wall frame, +z out. Returns flame position in the frame. */
export function cresset(k, s = 1) {
  k.tf(0, 0, 0, 0, () => {
    k.m('ent_iron');
    k.slab([[0, -0.55], [0.07, -0.35], [0.1, -0.1], [0.13, 0.05], [0.09, 0.25], [0, 0.45], [-0.09, 0.25], [-0.13, 0.05], [-0.1, -0.1], [-0.07, -0.35]], 0, 0.035, { bevel: 0.012 });
    for (const y of [-0.35, 0.28]) k.ball(0, y, 0.04, 0.025, 1, 6);
    const R = 0.62;
    k.bar([0, 0.1, 0.02], [0, 0.1, R], 0.04, 0.05);
    k.pipe(bez([0, -0.42, 0.02], [0, -0.4, 0.35], [0, 0.0, 0.3], [0, 0.09, R - 0.08], 8), 0.018, 5);
    const curl = (cz, cy, r, sg) => { const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * 7, rr = r * (1 - i / 15); pts.push([0, cy + Math.sin(a) * rr * sg, cz + Math.cos(a) * rr]); } k.pipe(pts, 0.011, 4); };
    curl(0.16, -0.05, 0.1, 1); curl(0.3, 0.19, 0.08, -1);
    // basket
    k.tf(0, 0.05, R, 0, () => {
      k.lathe2(0, -0.12, 0, [[0, -0.1], [0.03, -0.05], [0.04, 0.05], [0.08, 0.12], [0.1, 0.14]], { seg: 8 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), d = Math.sin(a); k.pipe([[c * 0.08, 0.02, d * 0.08], [c * 0.17, 0.14, d * 0.17], [c * 0.2, 0.3, d * 0.2], [c * 0.24, 0.4, d * 0.24]], 0.012, 4); }
      k.torus(0, 0.14, 0, 0.17, 0.014, 14, 4); k.torus(0, 0.3, 0, 0.2, 0.016, 14, 4);
      k.m('coal'); k.blob(0, 0.24, 0, 0.17, 0.13, 0.17, 0.25, 3, 8);
    });
  }, s);
  return [0, 0.3 * s, 0.62 * s];
}

/** Brazier bowl on a stem; base at origin. Returns flame height. */
export function brazier(k, s = 1, mat = 'bronze') {
  k.tf(0, 0, 0, 0, () => {
    k.m(mat);
    k.lathe2(0, 0, 0, [[0.22, 0], [0.22, 0.04], [0.14, 0.08], [0.07, 0.16], [0.1, 0.22], [0.06, 0.28], [0.08, 0.34], [0.2, 0.4], [0.32, 0.52], [0.38, 0.66], [0.41, 0.68], [0.41, 0.72], [0.36, 0.72], [0.3, 0.6]], { seg: 20, crease: 55, mod: (a, t, i) => (i >= 7 && i <= 9 ? 1 + 0.04 * Math.cos(a * 10) : 1) });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), d = Math.sin(a); k.pipe(bez([c * 0.1, 0.3, d * 0.1], [c * 0.5, 0.35, d * 0.5], [c * 0.5, 0.7, d * 0.5], [c * 0.4, 0.8, d * 0.4], 6), 0.018, 5); k.ball(c * 0.4, 0.82, d * 0.4, 0.03, 1.3, 6); }
    k.m('coal'); k.blob(0, 0.66, 0, 0.32, 0.12, 0.32, 0.2, 5, 10);
  }, s);
  return 0.68 * s;
}

// ------------------------------------------------------------------ paintings
/** Framed picture, outer size w x h, centre at origin on the wall. art = material name or {mat, uv}; o.canvas = kit for the canvas. */
export function picture(k, w, h, art, o = {}) {
  const f = o.frame || clamp(Math.min(w, h) * 0.1, 0.06, 0.2), iw = w - 2 * f, ih = h - 2 * f;
  const ck = o.canvas || k, mat = art.mat || art, R4 = art.uv || [0, 0, 1, 1];
  if (ck !== k) ck.push(o.M);
  ck.m(mat, o.tint ?? 1);
  let u0 = 0, u1 = 1, v0 = 0, v1 = 1;
  if (!o.stretch) { if (iw > ih) { const c = (1 - ih / iw) * (o.top ? 0.6 : 1), t = o.top ?? 0.5; v0 = c * t; v1 = 1 - c * (1 - t); } else { const c = (1 - iw / ih) / 2; u0 = c; u1 = 1 - c; } }
  if (o.flip) [u0, u1] = [u1, u0];
  [u0, u1] = [lerp(R4[0], R4[2], u0), lerp(R4[0], R4[2], u1)]; [v0, v1] = [lerp(R4[1], R4[3], v0), lerp(R4[1], R4[3], v1)];
  const z = 0.035;
  if (o.oval) {
    const n = 28, c = ck.vertex(0, 0, z, 0, 0, 1, (u0 + u1) / 2, (v0 + v1) / 2);
    for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, cx = Math.cos(a), cy = Math.sin(a); ck.vertex(cx * iw / 2, cy * ih / 2, z, 0, 0, 1, lerp(u0, u1, cx * 0.5 + 0.5), lerp(v0, v1, cy * 0.5 + 0.5)); }
    for (let i = 0; i < n; i++) ck.t(c, c + 1 + i, c + 2 + i);
    if (ck !== k) ck.pop();
    k.m(o.frameMat || 'ent_gilt');
    k.mould(arc2(0, 0, iw / 2, 0, -TAU, n, ih / 2).slice(0, n), [[-0.005, 0.03], [0, 0.06], [f * 0.3, 0.075], [f * 0.5, 0.06], [f * 0.8, 0.09], [f, 0.07], [f, 0]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 55 });
    return;
  }
  const a = ck.vertex(-iw / 2, -ih / 2, z, 0, 0, 1, u0, v0); ck.vertex(iw / 2, -ih / 2, z, 0, 0, 1, u1, v0); ck.vertex(iw / 2, ih / 2, z, 0, 0, 1, u1, v1); ck.vertex(-iw / 2, ih / 2, z, 0, 0, 1, u0, v1); ck.q(a, a + 1, a + 2, a + 3);
  if (ck !== k) ck.pop();
  k.m(o.frameMat || 'ent_gilt');
  const d = clamp(f * 0.7, 0.06, 0.14);
  const loop = [[0, -ih / 2], [-iw / 2, -ih / 2], [-iw / 2, ih / 2], [iw / 2, ih / 2], [iw / 2, -ih / 2]];
  if (o.liner) {
    k.mould(loop, [[f * 0.2, d * 0.55], [f * 0.3, d * 0.6], [f * 0.55, d * 0.8], [f * 0.75, d], [f * 0.92, d * 0.9], [f, d * 0.6], [f, 0]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 50 });
    k.keep(() => { k.m(o.liner); k.mould(loop, [[-0.005, 0.03], [0, d * 0.6], [f * 0.12, d * 0.72], [f * 0.24, d * 0.55]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 50 }); });
  } else k.mould(loop, [[-0.005, 0.03], [0, d * 0.6], [f * 0.15, d * 0.75], [f * 0.3, d * 0.6], [f * 0.55, d * 0.8], [f * 0.75, d], [f * 0.92, d * 0.9], [f, d * 0.6], [f, 0]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 50 });
  if (w > 1.3) for (const sx of [-1, 1]) for (const sy of [-1, 1]) rosette(k, sx * (iw / 2 + f * 0.6), sy * (ih / 2 + f * 0.6), d * 0.8, f * 0.42, 6);
}

const FRAMES = [['ent_gilt'], ['ent_gilt2'], ['walnut', 'ent_gilt'], ['ent_gilt'], ['ebony', 'ent_gilt'], ['ent_gilt2'], ['oak_dark', 'ent_gilt2']];
/** Hangs pictures from the art set, cycling through it. */
export function hanger(room, A, kit = room.f) {
  let pi = 1 + Math.floor(room.R() * 20), li = 0, n = 0;
  const ck = A.kit(room), np = A.portraits.length;
  const hang = (x, y, z, yaw, w, h, o = {}) => {
    const land = o.land ?? w > h * 1.1;
    let art = o.art;
    if (!art) { if (land) art = A.lands[li++ % A.lands.length]; else { art = A.portraits[(pi++ * 7) % np]; if (art === A.portraits[0] && np > 8) art = A.portraits[(pi++ * 7) % np]; } }
    const M = m4.compose([x, y, z], yaw), fr = FRAMES[(n * 3 + (n >> 2)) % FRAMES.length];
    n++;
    const target = o.kit || kit, canvas = o.canvas || ck;
    target.tm(M, () => picture(target, w, h, art, { canvas, M, flip: n % 2 === 0, frameMat: fr[0], liner: fr[1], top: land ? 0 : 0.8, ...o }));
  };
  return hang;
}

/** Daylight shafts that vanish after dusk. list: [[a, b, opts]] */
export function dayShafts(room, list) {
  const W = room.world, n0 = room.shafts ? room.shafts.length : 0;
  for (const [a, b, o] of list) room.shaft(a, b, o);
  const mine = room.shafts.splice(n0); if (!room.shafts.length) room.shafts = null;
  if (!mine.length) return;
  const b = room.addBatch(room.ctx.scene.addInstances(W.tplMesh(room._shaftT), { name: `halls.${room.id}.ent_shafts`, instances: mine, layers: 'interior', castShadow: false, lightGroup: room.gid, maxDistance: 160 }), 1);
  let on = null;
  room.updaters.push(() => { const v = (W.env?.dayK || 0) > 0.15; if (v !== on) { on = v; room.toggle(b, v); } });
}

// ------------------------------------------------------------------ misc geometry
/** Bevelled floor slab. */
export function flagstone(k, x0, z0, x1, z1, y, o = {}) {
  const g = o.gap ?? 0.008, b = o.bev ?? 0.025, R = k.R;
  x0 += g; z0 += g; x1 -= g; z1 -= g;
  if (x1 - x0 < 0.08 || z1 - z0 < 0.08) return;
  const ou = R() * 9, ov = R() * 9, sw = R() < 0.5;
  const tx = (R() - 0.5) * 0.012, tz = (R() - 0.5) * 0.012, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const Y = (x, z) => y + (x - cx) * tx + (z - cz) * tz;
  const U = (x, z) => (sw ? [z + ou, x + ov] : [x + ou, z + ov]);
  const ao = o.ao || (() => 1);
  const V = (x, yy, z, nx, ny, nz, a) => { const [u, v] = U(x, z); k.occ(a); return k.v(x, yy, z, nx, ny, nz, u, v); };
  const I = [[x0 + b, z0 + b], [x1 - b, z0 + b], [x1 - b, z1 - b], [x0 + b, z1 - b]], O = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const A = I.map(([x, z]) => ao(x, z));
  const t = I.map(([x, z], i) => V(x, Y(x, z), z, -tx, 1, -tz, A[i]));
  k.q(t[0], t[1], t[2], t[3]);
  const N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  k.edge(0.5);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, [nx, nz] = N[i];
    const a = V(I[i][0], Y(I[i][0], I[i][1]), I[i][1], nx * 0.5, 0.86, nz * 0.5, A[i]);
    const c = V(I[j][0], Y(I[j][0], I[j][1]), I[j][1], nx * 0.5, 0.86, nz * 0.5, A[j]);
    const d = V(O[j][0], y - b * 0.8, O[j][1], nx * 0.8, 0.6, nz * 0.8, A[j] * 0.7);
    const e = V(O[i][0], y - b * 0.8, O[i][1], nx * 0.8, 0.6, nz * 0.8, A[i] * 0.7);
    k.q(a, c, d, e);
  }
  k.edge(0); k.occ(1);
}

/** Lay coursed flagstones over a rectangle. */
export function flagField(k, x0, z0, x1, z1, y, o = {}) {
  const R = k.R, mat = o.mat || 'ent_flag', [r0, r1] = o.row || [0.8, 1.4], [c0, c1] = o.col || [0.9, 2.0];
  const along = o.alongX;
  const A0 = along ? x0 : z0, A1 = along ? x1 : z1, B0 = along ? z0 : x0, B1 = along ? z1 : x1;
  let a = A0;
  while (a < A1 - 0.01) {
    let d = R.range(r0, r1); if (A1 - a - d < r0 * 0.6) d = A1 - a;
    let b = B0, first = true;
    while (b < B1 - 0.01) {
      let l = R.range(c0, c1) * (first ? R.range(0.5, 1) : 1); first = false;
      if (B1 - b - l < c0 * 0.55) l = B1 - b;
      const v = R.range(o.v0 ?? 0.72, o.v1 ?? 1.0), w = R.range(-0.05, 0.05);
      k.m(o.pick ? o.pick(R) : mat, Math.min(1, v * (1 + w)), v, Math.min(1, v * (1 - w)));
      const yy = y + R.range(-0.004, 0.004);
      if (along) flagstone(k, a, b, a + d, b + l, yy, o); else flagstone(k, b, a, b + l, a + d, yy, o);
      b += l;
    }
    a += d;
  }
}

/** Wall collider helper that leaves gaps at several heights. cuts: [{u0,u1,y0,y1}] */
export function wallColliders(room, w, H, cuts, y0 = 0) {
  const ys = [...new Set([y0, H, ...cuts.flatMap((c) => [clamp(c.y0, y0, H), clamp(c.y1, y0, H)])])].sort((a, b) => a - b);
  for (let i = 0; i < ys.length - 1; i++) {
    const a = ys[i], b = ys[i + 1], m = (a + b) / 2; if (b - a < 0.02) continue;
    const cs = cuts.filter((c) => c.y0 <= m && c.y1 >= m).sort((p, q) => p.u0 - q.u0);
    let u = -w.len / 2 - 0.2;
    const emit = (p, q) => { if (q - p < 0.03) return; const A = wallPt(w, p, -0.2), B = wallPt(w, q, -0.2); room.colWall(A[0], A[1], B[0], B[1], a, b, 0.4); };
    for (const c of cs) { emit(u, c.u0); u = Math.max(u, c.u1); }
    emit(u, w.len / 2 + 0.2);
  }
}

/** Run fn in a wall frame. */
export const onWall = (k, w, u, y, fn, off = 0) => { const [x, z] = wallPt(w, u, off); return k.tf(x, y, z, wallYaw(w), fn); };

/** Subtract intervals. */
export function spans(a, b, cuts) {
  const out = []; let c = a;
  for (const [p, q] of cuts.slice().sort((m, n) => m[0] - n[0])) { if (p > c + 0.05) out.push([c, Math.min(p, b)]); c = Math.max(c, q); if (c >= b) break; }
  if (c < b - 0.05) out.push([c, b]);
  return out.filter(([p, q]) => q - p > 0.05);
}

/** Stand-in suit of plate on a plinth, used only when the armour service is absent. */
export function standInArmour(k) {
  k.m('ent_trim', 0.85); k.rb(0, 0.12, 0, 0.95, 0.24, 0.85, 0.03, 1, 'y'); k.rb(0, 0.29, 0, 0.82, 0.1, 0.72, 0.025);
  const st = () => k.m('steel', 0.62, 0.62, 0.64), dk = () => k.m('iron', 0.8);
  k.tf(0, 0.34, 0, 0, () => {
    for (const s of [-1, 1]) {
      const x = s * 0.14;
      st();
      k.tf(x, 0, 0.05, s * 0.15, () => { k.ell(0, 0.05, 0.04, 0.07, 0.06, 0.17, 10); for (let i = 0; i < 3; i++) k.ell(0, 0.07 - i * 0.01, 0.06 + i * 0.05, 0.072 - i * 0.006, 0.05, 0.03, 8); });
      k.lathe2(x, 0.08, 0, [[0.055, 0], [0.06, 0.1], [0.078, 0.26], [0.07, 0.36], [0.062, 0.42]], { seg: 12, sz: 1.1 });
      k.ell(x, 0.53, 0.02, 0.08, 0.08, 0.09, 10); k.ell(x + s * 0.07, 0.53, 0, 0.02, 0.07, 0.07, 8);
      k.lathe2(x, 0.56, 0, [[0.07, 0], [0.085, 0.12], [0.1, 0.3], [0.1, 0.38]], { seg: 12 });
      // tasset
      for (let i = 0; i < 3; i++) k.tf(x * 1.05, 0.95 - i * 0.07, 0.1 + i * 0.01, [-0.25, s * 0.3, 0], () => k.rb(0, 0, 0, 0.2, 0.09, 0.03, 0.012));
      // pauldron
      for (let i = 0; i < 3; i++) k.ell(s * (0.25 + i * 0.025), 1.46 - i * 0.06, 0, 0.14 - i * 0.02, 0.1 - i * 0.02, 0.15 - i * 0.02, 12);
      const sh = [s * 0.29, 1.38, 0], el = [s * 0.33, 1.12, 0.04], hd = s > 0 ? [0.3, 1.08, 0.3] : [-0.3, 0.9, 0.08];
      k.rod(sh, el, 0.06, 10, 0.052); k.ell(el[0], el[1], el[2], 0.07, 0.07, 0.07, 10);
      k.rod(el, hd, 0.052, 10, 0.045); k.along(hd, v3.sub(hd, el), () => { k.lathe2(0, -0.08, 0, [[0.07, 0], [0.05, 0.07], [0.055, 0.12], [0.03, 0.17], [0, 0.18]], { seg: 10 }); });
    }
    dk(); k.lathe2(0, 0.86, 0, [[0.2, 0], [0.17, 0.2], [0.2, 0.6], [0.08, 0.75]], { seg: 12, sz: 0.7 });
    st();
    for (let i = 0; i < 3; i++) k.lathe2(0, 0.93 + i * 0.06, 0, [[0.235 - i * 0.02, 0], [0.215 - i * 0.02, 0.075]], { seg: 16, sz: 0.75 });
    k.lathe2(0, 1.1, 0, [[0.175, 0], [0.18, 0.08], [0.215, 0.2], [0.235, 0.3], [0.22, 0.38], [0.14, 0.44], [0.09, 0.46]], { seg: 18, sz: 0.72, crease: 60, mod: (a) => 1 + 0.12 * Math.pow(Math.max(0, Math.sin(a)), 8) });
    k.lathe2(0, 1.53, 0, [[0.13, 0], [0.1, 0.05], [0.09, 0.1]], { seg: 12 });
    // helm
    k.lathe2(0, 1.6, 0, [[0.1, 0], [0.125, 0.05], [0.135, 0.16], [0.13, 0.24], [0.1, 0.31], [0.05, 0.345], [0, 0.355]], { seg: 16, sz: 1.15, crease: 60 });
    k.lathe2(0, 1.66, 0.02, [[0.12, 0], [0.15, 0.07], [0.135, 0.12]], { seg: 10, sz: 1.2, arc: PI * 0.8, phase: PI * 0.1, flat: true, fixed: true });
    k.m('black'); k.lathe2(0, 1.785, 0.005, [[0.137, 0], [0.136, 0.022]], { seg: 10, sz: 1.17, arc: PI * 0.7, phase: PI * 0.15 });
    k.m('ent_gilt'); k.pipe(arc2(0, 1.8, 0.16, 0.2, PI - 0.2, 10).map(([z, y]) => [0, y, z * 1.1]), 0.012, 5);
    k.torus(0, 1.1, 0, 0.18, 0.012, 16, 4, { sz: 0.74 });
    // halberd in the right hand
    k.m('oak_dark'); k.cyl(0.3, 0, 0.32, 0.018, 0.018, 2.15, 6);
    k.m('steel', 0.7);
    k.tf(0.3, 1.95, 0.32, 0, () => { k.slab([[0, 0.45], [0.035, 0.2], [0, 0.15], [-0.035, 0.2]], -0.008, 0.008, { back: true }); k.slab([[0.01, 0.12], [0.2, 0.2], [0.24, 0.05], [0.2, -0.1], [0.01, -0.02]], -0.006, 0.006, { back: true }); k.slab([[-0.01, 0.08], [-0.14, 0.03], [-0.01, 0]], -0.006, 0.006, { back: true }); });
    // shield on the left
    k.tf(-0.36, 0.95, 0.12, -0.9, () => P.shield(k, 0.95, 'art_arms', { rim: 'iron' }));
  });
  k.mark('cyl', 0, 0, 0, { r: 0.45, h: 2.2 });
}

/** Outline the core interiors team cuts for a foreign doorway. */
export function coreOutline(D) {
  const w = D.w, h = D.h, kind = D.d?.kind;
  const r = kind === 'great_door' || kind === 'double' ? Math.min(w * 0.75, h * 0.5) : kind === 'arch' || kind === 'open' || kind === 'passage' ? Math.min(w * 0.6, h * 0.45) : Math.min(w * 0.62, h * 0.4);
  return archN(w, h, 'rise', r, 24);
}
/** Re-sample any opening outline onto the archN layout. */
export function toN(out, n = 24) {
  const head = out[1][1] > out[0][1] + 1e-4 && Math.abs(out[1][0] - out[0][0]) < 1e-4 ? out.slice(1, -1) : out;
  return [out[0], ...resample(head, n), out[out.length - 1]];
}

/** Passage tunnel for a plan doorway, built in the room's own kit (the shared builder double-transforms). */
export function passage(room, D, out, o = {}) {
  const k = room.k, len = D.len;
  if (len < 0.05) return;
  const A = room.L([D.a.p[0], D.y, D.a.p[1]]), ax = room.Ld(D.axis), yaw = Math.atan2(ax[0], ax[1]);
  let hw = 0; for (const p of out) hw = Math.max(hw, Math.abs(p[0]));
  const e0 = -(o.e0 ?? 0.02), e1 = len + (o.e1 ?? (D.B?.shape === 'round' ? 0.35 : 0.02));
  k.tf(A[0], A[1], A[2], yaw, () => {
    k.m(o.wall || 'ent_stone2', o.tint ?? 0.9);
    const segs = Math.max(1, Math.ceil(len / 1.5));
    let sec = () => out;
    if (o.to) { const A2 = toN(out), B2 = toN(o.to); sec = (z) => { const t = smoothstep(0.15, 0.85, z / len); return A2.map((p, i) => [lerp(p[0], B2[i][0], t), lerp(p[1], B2[i][1], t)]); }; }
    const ns = o.to ? segs * 2 : segs;
    for (let i = 0; i < ns; i++) { const za = lerp(e0, e1, i / ns), zb = lerp(e0, e1, (i + 1) / ns); k.reveal(sec(za), za, sec(zb), zb, { aoA: 0.85, aoB: 0.85 }); }
    k.m(o.floor || 'flag', 0.85);
    k.gridXZ(-hw - 0.15, e0 - 0.25, hw + 0.15, e1 + 0.25, 0.003, 3, segs * 2, (x) => k.occ(lerp(0.65, 1, smoothstep(0, 0.8, hw - Math.abs(x)))));
    k.occ(1);
    if (o.ribs) {
      k.m(o.trim || 'ent_trim', 0.9);
      const list = Array.isArray(o.ribs) ? o.ribs : []; if (!Array.isArray(o.ribs)) for (let z = 0.7; z < len - 0.5; z += o.ribs) list.push(z);
      for (const z of list) { const out = sec(z), inner = offset2(out, -(o.ribD || 0.1)); k.reveal(out, z - 0.2, inner, z - 0.15); k.reveal(inner, z - 0.15, inner, z + 0.15); k.reveal(inner, z + 0.15, out, z + 0.2); }
    }
    if (o.dress) o.dress(k, len, out);
  });
  const mx = A[0] + ax[0] * len / 2, mz = A[2] + ax[1] * len / 2;
  room.col(mx, A[1] - 0.5, mz, hw * 2 + 0.6, 0.5, len + 1.0, yaw);
  if (len > 0.3) for (const s of [-1, 1]) {
    const px = -ax[1] * s * (D.w / 2 + 0.2), pz = ax[0] * s * (D.w / 2 + 0.2);
    room.colWall(A[0] + px, A[2] + pz, A[0] + px + ax[0] * len, A[2] + pz + ax[1] * len, A[1], A[1] + D.h, 0.4);
  }
}
