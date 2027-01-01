// Shared helpers for the towers pack: polar layout, curved joinery, cloth, small turned parts, interaction glue.
import { Geo, TAU, PI, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, hashString, scaleProf, PROFILES, defineMat, W_CASTLE, opening, shift, archPts, offset2 } from '../../lib.js';

export { TAU, PI, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, scaleProf, opening, shift, archPts, offset2 };
export const D2R = PI / 180;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const pol = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
export const p3 = (a, r, y, cx = 0, cz = 0) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
/** yaw whose +Z points along polar angle a */
export const yawOut = (a) => Math.atan2(Math.cos(a), Math.sin(a));
/** yaw whose +Z points back toward the centre from polar angle a */
export const yawIn = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// ------------------------------------------------------------------ materials
const M = defineMat;
M('towers_gilt', 'metal', [0.78, 0.56, 0.25], { rough: 0.36, metal: 0.85 });
M('towers_silver', 'metal', [0.78, 0.79, 0.8], { rough: 0.3, metal: 0.8 });
M('towers_brass', 'metal', [0.66, 0.47, 0.22], { rough: 0.38, metal: 0.85 });
M('towers_copper', 'metal', [0.72, 0.36, 0.22], { rough: 0.34, metal: 0.85 });
M('towers_iron', 'metal', [0.06, 0.055, 0.05], { rough: 0.5, metal: 0.6 });
M('towers_walnut', 'wood', [0.11, 0.058, 0.03], { rough: 0.36, wood: true, macro: 0.3 });
M('towers_oak', 'wood', [0.13, 0.078, 0.04], { rough: 0.45, wood: true, macro: 0.3 });
M('towers_ebony', 'wood', [0.032, 0.026, 0.024], { rough: 0.3, wood: true, macro: 0.2 });
M('towers_carved', 'carving', [0.12, 0.065, 0.034], { rough: 0.42, size: 0.5 });
M('towers_carved_black', 'carving', [0.04, 0.034, 0.032], { rough: 0.35, size: 0.45 });
M('towers_floor', 'parquet', [0.11, 0.065, 0.038], { rough: 0.32, macro: 0.7 });
M('towers_stone', 'ashlar', [0.17, 0.14, 0.11], { rough: 0.85, macro: 1, size: 3.4 });
M('towers_trim', 'trim', [0.25, 0.205, 0.155], { rough: 0.75, macro: 0.6 });
M('towers_step', 'trim', [0.13, 0.11, 0.09], { rough: 0.5, macro: 0.5 });
M('towers_tread', 'trim', [0.2, 0.17, 0.135], { rough: 0.6, macro: 0.5 });
M('towers_vault', 'plaster', [0.035, 0.05, 0.1], { rough: 0.8, macro: 0.8 });
M('towers_stars', null, [0.012, 0.02, 0.05], { mode: 'stars', emit: 0.8 });
M('towers_rune', 'runes', [0.3, 0.3, 0.3], { rough: 0.7, size: 0.45 });
M('towers_pensieve', null, [0.1, 0.1, 0.1], { mode: 'swirl', emit: 1.6, rough: 0.1 });
M('towers_memory', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.08, emit: 0.9, spec: 0.8 });
M('towers_orb', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.05, emit: 0.32, spec: 0.9 });
M('towers_ruby', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.08, emit: 0.5, spec: 0.9 });
M('towers_ember', null, [0, 0, 0], { mode: 'glow', emit: 2.2 });
M('towers_sun', null, [0.6, 0.4, 0.2], { mode: 'glow', emit: 1.1 });
M('towers_felt', 'leather', [0.12, 0.078, 0.048], { rough: 0.9, size: 0.25, sheen: 0.25 });
M('towers_plume', null, [0.8, 0.8, 0.8], { rough: 0.6, sheen: 0.2, emit: 0.2, spec: 0.3 });
M('towers_silk', 'cloth', [0.7, 0.7, 0.7], { rough: 0.55, sheen: 1.0, size: 0.35, trans: 0.3 });
M('towers_shade', null, [0.4, 0.2, 0.15], { mode: 'glow', emit: 1.5, grouped: 1, floorGlow: 0.5 });
M('towers_shade2', null, [0.4, 0.2, 0.15], { mode: 'glow', emit: 0.95, grouped: 1, floorGlow: 0.5 });
M('towers_wall', 'damask', [0.13, 0.03, 0.028], { rough: 0.8, sheen: 0.3, size: 1.1, macro: 0.6 });
M('towers_chintz', 'cloth', [0.62, 0.56, 0.5], { rough: 0.6, sheen: 0.4, size: 0.4 });
M('towers_paisley', 'cloth', [0.6, 0.6, 0.6], { rough: 0.7, sheen: 0.7, size: 0.4 });
for (const n of ['kilim', 'kilim2', 'kilim3', 'kilim4', 'roundrug']) M('towers_' + n, 'cloth', [0.3, 0.08, 0.06], { rough: 0.95, sheen: 0.3, size: 0.5 });
M('towers_brocade', 'damask', [0.6, 0.6, 0.6], { rough: 0.65, sheen: 0.8, size: 0.5 });
M('towers_drape', 'cloth', [0.6, 0.6, 0.6], { rough: 0.85, sheen: 1.0, size: 0.6, trans: 0.15 });
M('towers_velvet', 'cloth', [0.6, 0.6, 0.6], { rough: 0.85, sheen: 0.35, size: 0.3 });
M('towers_fringe', 'straw', [0.45, 0.32, 0.14], { rough: 0.7, size: 0.25, sheen: 0.5 });
M('towers_china', null, [0.72, 0.7, 0.66], { rough: 0.14 });
M('towers_ash', 'plaster', [0.2, 0.19, 0.18], { rough: 1, size: 0.6 });
M('towers_glass', null, [0.25, 0.28, 0.28], { mode: 'glassT', rough: 0.05, opacity: 0.04, cls: 'transparent' });
M('towers_gauze', null, [0.8, 0.8, 0.8], { mode: 'glassT', rough: 0.6, opacity: 0.4, cls: 'transparent' });
M('towers_marble', 'marble', [0.26, 0.23, 0.2], { mode: 'marble', color2: [0.2, 0.17, 0.14], rough: 0.3 });
M('towers_inlay', 'marble', [0.05, 0.05, 0.055], { mode: 'marble', color2: [0.25, 0.22, 0.18], rough: 0.3 });

// ------------------------------------------------------------------ cached stamps
const cache = new Map();
export function stampOf(key, fn) {
  let g = cache.get(key);
  if (!g) { g = new Geo(512, { rng: rng(hashString(key)) }); fn(g, g.R); cache.set(key, g); }
  return g;
}
export function put(g, src, x, y, z, yaw = 0, s = 1, tint) { g.push(m4.compose([x, y, z], yaw, s)); g.stamp(src, tint || [1, 1, 1]); g.pop(); return g; }

// ------------------------------------------------------------------ curved architecture
/** Horizontal moulding on a circle. inward=true projects toward the centre. */
export function arcMould(g, r, a0, a1, y, prof = 'string', d = 0.1, h = 0.15, o = {}) {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / (o.step || 0.6)));
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1), inward = o.inward !== false;
  const P = typeof prof === 'string' ? scaleProf(prof, d, h) : prof;
  const path = curve(n, (t) => p3(inward ? lerp(lo, hi, t) : lerp(hi, lo, t), r, y, o.cx || 0, o.cz || 0));
  return g.sweep(path, P, { up: [0, 1, 0], center: [-d, h / 2], crease: 50, caps: !!o.caps, loop: Math.abs(hi - lo) > 6.28 });
}
/** Cylindrical band. */
export function arcWall(g, r, a0, a1, y0, y1, o = {}) {
  const n = Math.max(1, Math.ceil((Math.abs(a1 - a0) * r) / (o.step || 0.7))), s = o.out ? 1 : -1, cx = o.cx || 0, cz = o.cz || 0;
  const rows = o.rows || [y0, y1], base = g.vcount, W = n + 1, ao0 = g._ao;
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n), c = Math.cos(a), z = Math.sin(a);
    if (o.ao) g.ao(ao0 * o.ao[j]);
    g.vertex(cx + c * r, rows[j], cz + z * r, c * s, 0, z * s, a * r * -s, rows[j]);
  }
  g.ao(ao0);
  const flip = (s > 0) === (a1 > a0);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const k = base + j * W + i; if (flip) g.quadIdx(k, k + W, k + W + 1, k + 1); else g.quadIdx(k, k + 1, k + W + 1, k + W); }
  return g;
}
/** Annular sector slab. */
export function arcSlab(g, r0, r1, a0, a1, y0, y1, o = {}) {
  const n = o.n || Math.max(2, Math.ceil((Math.abs(a1 - a0) * r1) / (o.step || 0.6))), cx = o.cx || 0, cz = o.cz || 0;
  const P = (a, r, y) => p3(a, r, y, cx, cz);
  for (let i = 0; i < n; i++) {
    const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n);
    if (o.top !== false) g.face(P(a, r0, y1), P(a, r1, y1), P(b, r1, y1), P(b, r0, y1), [0, 1, 0]);
    if (o.bottom !== false) g.face(P(a, r0, y0), P(a, r1, y0), P(b, r1, y0), P(b, r0, y0), [0, -1, 0]);
  }
  if (o.inner !== false && r0 > 0.01) arcWall(g, r0, a0, a1, y0, y1, { cx, cz, step: o.step });
  if (o.outer) arcWall(g, r1, a0, a1, y0, y1, { cx, cz, out: true, step: o.step });
  if (o.ends !== false) for (const [a, s] of [[a0, -1], [a1, 1]]) { const k = s * Math.sign(a1 - a0); g.face(P(a, r0, y0), P(a, r1, y0), P(a, r1, y1), P(a, r0, y1), [-Math.sin(a) * k, 0, Math.cos(a) * k]); }
  return g;
}
/** Flat annulus on the floor. */
export function annulus(g, r0, r1, y, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, n = o.n || Math.max(8, Math.ceil((Math.abs(a1 - a0) * r1) / 0.4)), cx = o.cx || 0, cz = o.cz || 0;
  for (let i = 0; i < n; i++) {
    const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n), m = (a + b) / 2;
    if (o.skip && o.skip(cx + Math.cos(m) * (r0 + r1) / 2, cz + Math.sin(m) * (r0 + r1) / 2)) continue;
    g.face(p3(a, r0, y, cx, cz), p3(a, r1, y, cx, cz), p3(b, r1, y, cx, cz), p3(b, r0, y, cx, cz), [0, o.down ? -1 : 1, 0]);
  }
  return g;
}
/** Run fn in a frame on the circle at angle a, radius r, +Z toward the centre. */
export const onRing = (g, a, r, y, fn) => g.in(Math.cos(a) * r, y, Math.sin(a) * r, yawIn(a), fn);
export const atRing = (R, a, r, y, fn) => R.at(Math.cos(a) * r, y, Math.sin(a) * r, yawIn(a), fn);
/** Radius at which a flat-backed object of width w touches the round wall. */
export const chordR = (r, w) => Math.sqrt(Math.max(0, r * r - (w * w) / 4)) - 0.02;

// ------------------------------------------------------------------ wall occupancy for round rooms
export function ringMap(R) {
  const r = R.r, grow = W_CASTLE.on ? 0.12 : 0;
  const wins = R.windows.map((w) => ({ w, a: Math.atan2(w.z, w.x), half: (w.w / 2 + grow + 0.02) / r, y0: w.sill, y1: w.top + grow, ww: w.w + grow * 2, hh: w.h + grow }));
  for (const w of wins) { w.halfA = Math.asin(Math.min(0.95, (w.ww / 2 + 0.02) / r)); w.chord = r * Math.cos(w.halfA); }
  wins.sort((p, q) => p.a - q.a);
  const slots = R.slots.map((s) => ({ s, a: Math.atan2(s.z, s.x), half: s.w / 2 / r, y0: s.y0, y1: s.y1 }));
  const used = [];
  const bays = wins.map((w, i) => { const nx = wins[(i + 1) % wins.length]; const a0 = w.a + w.halfA, a1 = nx.a - nx.halfA + (i === wins.length - 1 ? TAU : 0); return { i, a0, a1, a: (a0 + a1) / 2, len: (a1 - a0) * r, slots: slots.filter((s) => Math.abs(wrap(s.a - (a0 + a1) / 2)) < (a1 - a0) / 2) }; });
  const hit = (q, a, half, y0, y1, m) => Math.abs(wrap(a - q.a)) * r < half + q.half * r + m && q.y0 < y1 + m * 0.5 && q.y1 > y0 - m * 0.5;
  const map = {
    r, wins, slots, bays, used,
    /** Is the wall patch at angle a, half width `half` metres, y0..y1 free? */
    free(a, half, y0, y1, o = {}) {
      const m = o.m ?? 0.2;
      if (!o.ignoreWins) for (const w of wins) if (hit({ a: w.a, half: w.halfA, y0: w.y0 - 0.15, y1: w.y1 + 0.25 }, a, half, y0, y1, o.wm ?? 0.3)) return false;
      for (const s of slots) if (hit(s, a, half, y0, y1, m)) return false;
      for (const u of used) if (hit(u, a, half, y0, y1, o.um ?? 0.05)) return false;
      return true;
    },
    take(a, half, y0 = 0, y1 = 99) { used.push({ a, half: half / r, y0, y1 }); },
    /** Free angular intervals within [a0,a1] for the height band. */
    spans(a0, a1, y0, y1, o = {}) {
      const m = o.m ?? 0.25, cuts = [];
      const add = (q, mm) => { if (q.y0 < y1 && q.y1 > y0) { const c = a0 + wrap(q.a - (a0 + a1) / 2) + (a1 - a0) / 2, h = q.half + mm / r; if (c + h > a0 && c - h < a1) cuts.push([c - h, c + h]); } };
      for (const s of slots) add(s, m);
      for (const u of used) add(u, 0.05);
      if (o.wins) for (const w of wins) add({ a: w.a, half: w.halfA, y0: w.y0 - 0.15, y1: w.y1 + 0.3 }, 0.3);
      cuts.sort((p, q) => p[0] - q[0]);
      const out = []; let t = a0;
      for (const [c0, c1] of cuts) { if (c0 > t) out.push([t, Math.min(c0, a1)]); t = Math.max(t, c1); }
      if (t < a1) out.push([t, a1]);
      return out.filter(([p, q]) => (q - p) * r > (o.min ?? 0.3));
    },
    bayAt(a) { let b = bays[0], d = 9; for (const q of bays) { const k = Math.abs(wrap(q.a - a)); if (k < d) { d = k; b = q; } } return b; },
    winAt(a) { let b = wins[0], d = 9; for (const q of wins) { const k = Math.abs(wrap(q.a - a)); if (k < d) { d = k; b = q; } } return b; },
    /** Highest free y below any slot over this patch. */
    ceilOver(a, half, m = 0.2) { let y = 99; for (const s of slots) if (Math.abs(wrap(a - s.a)) * r < half + s.half * r + m) y = Math.min(y, s.y0); return y; },
  };
  return map;
}

/** Describe the open helix core inside a round room, in room-local terms. */
export function coreInfo(R) {
  const ob = R.obstacles.find((b) => b.core && b.r);
  if (!ob) return null;
  const c = ob.core, S = R.S;
  const la = (a) => { const d = R.F.ld(Math.cos(a), Math.sin(a)); return Math.atan2(d[1], d[0]); };
  const up = c.flights.find((h) => Math.abs(h.y0 - S.y) < 0.1), down = c.flights.find((h) => Math.abs(h.y1 - S.y) < 0.1);
  const conv = (h) => {
    if (!h) return null;
    const a0 = la(h.a0), a1 = la(h.a0 + 0.1), sgn = Math.sign(wrap(a1 - a0)) || 1;
    const sw = h.sweep * sgn, y0 = h.y0 - S.y, y1 = h.y1 - S.y;
    const Y = (t) => y0 + (y1 - y0) * clamp((t - h.f0) / (1 - h.f0 - h.f1), 0, 1);
    const n = Math.max(4, h.steps), dt = (1 - h.f0 - h.f1) / n;
    return { a0, sw, y0, y1, f0: h.f0, f1: h.f1, n, dt, rise: (y1 - y0) / n, Y, A: (t) => a0 + sw * t, tAt: (y) => h.f0 + ((y - y0) / (y1 - y0)) * (1 - h.f0 - h.f1) };
  };
  const mouth = la(c.angle);
  return { x: ob.x, z: ob.z, R: c.R, r0: c.r0, block: ob.r, mouth, gap: Math.max(0.62, 0.95 / c.R) + 0.1, up: conv(up), down: conv(down), P: (a, r, y) => p3(a, r, y, ob.x, ob.z), dist: (x, z) => Math.hypot(x - ob.x, z - ob.z) };
}

// ------------------------------------------------------------------ small modelled parts
/** Turned spindle profile helper: list of [r, t] with t in 0..1. */
export function turned(g, x, y, z, h, r, kind = 'bal', seg = 8) {
  const K = {
    bal: [[1.2, 0], [1.2, 0.08], [0.8, 0.12], [1.35, 0.3], [1.1, 0.42], [0.6, 0.7], [0.75, 0.82], [1.1, 0.86], [0.8, 0.9], [1, 1]],
    slim: [[0.7, 0], [0.9, 0.04], [0.6, 0.1], [0.8, 0.5], [1.3, 0.62], [0.8, 0.7], [1.2, 0.76], [0.9, 0.8], [1.1, 1]],
    col: [[1.5, 0], [1.5, 0.06], [1.1, 0.1], [1.3, 0.14], [1, 0.18], [0.9, 0.86], [1.2, 0.9], [1.5, 1]],
    finial: [[1, 0], [0.6, 0.15], [1.1, 0.35], [1, 0.5], [0.4, 0.65], [0.5, 0.75], [0, 1]],
    knob: [[0.5, 0], [0.5, 0.3], [1, 0.6], [0.8, 0.9], [0, 1]],
    vase: [[1.3, 0], [1.3, 0.05], [0.7, 0.12], [1.4, 0.35], [1.2, 0.5], [0.55, 0.72], [0.6, 0.9], [1.2, 1]],
  }[kind];
  return g.lathe(K.map(([a, b]) => [a * r, b * h]), { x, y, z, seg });
}
export const finial = (g, x, y, z, h = 0.2, r = 0.04, seg = 8) => turned(g, x, y, z, h, r, 'finial', seg);
/** Gothic pinnacle. */
export function pinnacle(g, x, y, z, h, w) {
  g.blk(x, y, z, w, h * 0.45, w, w * 0.08, { skip: 'y' });
  g.blk(x, y + h * 0.43, z, w * 1.2, h * 0.05, w * 1.2, w * 0.06);
  g.lathe([[w * 0.62, 0], [w * 0.5, h * 0.06], [w * 0.08, h * 0.46], [w * 0.2, h * 0.48], [0, h * 0.56]], { x, y: y + h * 0.47, z, seg: 4, phase: PI / 4, flat: true });
}
/** Vertical torus (in local XY). */
export const ringV = (g, x, y, z, R, r, seg = 20, tseg = 5, yaw = 0) => g.in(x, y, z, [PI / 2, yaw, 0], () => g.torus(0, 0, 0, R, r, seg, tseg));
/** Flat band ring in XZ. */
export const hoop = (g, x, y, z, R, w, t, seg = 32) => g.lathe([[R - t, -w / 2], [R, -w / 2], [R, w / 2], [R - t, w / 2], [R - t, -w / 2]], { x, y, z, seg, crease: 30 });
/** Disc facing +Z. */
export const discV = (g, x, y, z, r, seg = 16) => g.in(x, y, z, [PI / 2, 0, 0], () => g.disc(0, 0, 0, r, seg));
/** Disc with centred UVs scaled by k (for swirl). */
export function swirlDisc(g, x, y, z, r, k = 2, seg = 28, rings = 4) {
  const base = g.vcount;
  g.vertex(x, y, z, 0, 1, 0, 0, 0);
  for (let j = 1; j <= rings; j++) for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU, q = (j / rings) * r, px = Math.cos(a) * q, pz = -Math.sin(a) * q; g.vertex(x + px, y, z + pz, 0, 1, 0, px * k, pz * k); }
  for (let i = 0; i < seg; i++) g.tri(base, base + 1 + i, base + 1 + ((i + 1) % seg));
  for (let j = 1; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + 1 + (j - 1) * seg + i, b = base + 1 + (j - 1) * seg + ((i + 1) % seg); g.quadIdx(a, a + seg, b + seg, b); }
}
/** Disc mapped with a fitted texture. */
export function fitDisc(g, x, y, z, r, seg = 32, k = 0.5) {
  const c = g.vertex(x, y, z, 0, 1, 0, 0.5, 0.5);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, px = Math.cos(a), pz = -Math.sin(a); g.vertex(x + px * r, y, z + pz * r, 0, 1, 0, 0.5 + px * k, 0.5 - pz * k); }
  for (let i = 0; i < seg; i++) g.tri(c, c + 1 + i, c + 2 + i);
}
/** Sphere with lat-long UVs in a 0..k range. */
export function globe(g, x, y, z, r, seg = 20, su = 2, sv = 1) {
  return g.surf(seg, seg >> 1, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI * 0.999; return [x + Math.cos(b) * Math.cos(a) * r, y + Math.sin(b) * r, z - Math.cos(b) * Math.sin(a) * r]; }, { wrap: true, su, sv });
}
/** Gear wheel in local XY. */
export function gear(g, r, teeth, th = 0.01, spokes = 4) {
  const pts = [];
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * TAU, d = TAU / teeth; for (const [f, k] of [[0, 0.86], [0.2, 1], [0.5, 1], [0.7, 0.86]]) pts.push([Math.cos(a + d * f) * r * k, Math.sin(a + d * f) * r * k]); }
  if (!spokes) return g.prism(pts, -th / 2, th / 2);
  const inner = pts.map(([px, py]) => { const l = Math.hypot(px, py); return [(px / l) * r * 0.68, (py / l) * r * 0.68]; });
  g.band([...inner, inner[0]], [...pts, pts[0]], -th / 2, th / 2);
  for (let i = 0; i < spokes; i++) g.in(0, 0, 0, [0, 0, (i / spokes) * PI], () => g.bx(-r * 0.7, -r * 0.06, -th * 0.35, r * 0.7, r * 0.06, th * 0.35));
  g.in(0, 0, 0, [PI / 2, 0, 0], () => g.cyl(0, -th, 0, r * 0.18, r * 0.18, th * 2, 8, 3));
}
/** Tapered tube along a smoothed path. */
export const limb = (g, pts, r0, r1 = r0, seg = 6, n = 4) => g.tube(pts.length > 2 ? smooth(pts, n) : pts, (t) => lerp(r0, r1, t), { seg });
/** Cabriole / scroll leg in the local ZY plane, foot toward +Z. */
export function scrollLeg(g, h, out, r = 0.025, seg = 6) {
  const pts = smooth([[0, h, 0.02], [0, h * 0.8, out * 0.45], [0, h * 0.5, out * 0.5], [0, h * 0.2, out * 0.8], [0, r, out]], 4);
  g.tube(pts, (t) => r * (1.3 - 0.6 * t + 0.3 * Math.sin(t * 9) * 0.3), { seg });
  g.ball(0, r * 1.1, out, r * 1.4, 6);
}
/** Moulded rectangular frame in local XY. */
export function frameRect(g, x0, y0, x1, y1, z, w = 0.05, d = 0.03) {
  const pts = [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  return g.sweep(pts.map((p) => [p[0], p[1], z]), [[0, 0], [d * 0.7, w * 0.15], [d, w * 0.5], [d * 0.6, w * 0.85], [0, w]], { side: [0, 0, 1], center: [-d, w / 2], loop: true, crease: 50 });
}
/** Raised panel on a +Z face. */
export function panel(g, cx, cy, z, w, h, d = 0.02) {
  g.bb(cx, cy, z + d * 0.3, w, h, d * 0.8, d * 0.35);
  if (w > 0.2 && h > 0.2) g.bb(cx, cy, z + d * 0.7, w - 0.1, h - 0.1, d * 0.8, d * 0.4);
}
/** Cornice wrapping the front and sides of a box whose back is at z0. */
export function wrapMould(g, hw, z0, z1, y, prof, d, h, all = false) {
  // travelling so that the profile projects outward: side = cross(t, up). t=+X => side=+Z.
  const pts = all ? [[-hw, z0], [-hw, z1], [hw, z1], [hw, z0], [-hw, z0]] : [[-hw, z0], [-hw, z1], [hw, z1], [hw, z0]];
  return g.mouldPath(pts, y, prof, d, h, { loop: all });
}
/** Star polygon. */
export function starPts(n, r0, r1, ph = PI / 2) { const o = []; for (let i = 0; i < n * 2; i++) { const a = ph + (i / (n * 2)) * TAU, r = i % 2 ? r0 : r1; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; }
/** Feather / leaf blade along a path, width across `side`. */
export function blade(g, path, w, side, o = {}) {
  const n = path.length - 1, wf = o.wf || ((t) => Math.sin(Math.min(1, t * 1.05 + 0.08) * PI) ** 0.7);
  const at = (v) => { const f = clamp(v, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)); return v3.lerp(path[i], path[i + 1], f - i); };
  return g.surf(2, n, (u, v) => { const p = at(v), s = (u - 0.5) * 2 * w * wf(v), cup = (o.cup ?? 0.3) * Math.abs(u - 0.5) * w * wf(v); const c = o.cupDir || [0, 1, 0]; return [p[0] + side[0] * s + c[0] * cup, p[1] + side[1] * s + c[1] * cup, p[2] + side[2] * s + c[2] * cup]; }, { twoSided: true, onVertex: o.col ? (gg, u, v) => gg.c(o.col(v, u)) : undefined, facing: o.cupDir || [0, 1, 0] });
}
/** Ellipsoid along an axis from a to b. */
export function spindle(g, a, b, r, seg = 8, o = {}) {
  return g.along(a, b, (len) => {
    const k = o.k || 6, pk = o.peak ?? 0.5;
    const prof = curve(k, (t) => { const q = t < pk ? (t / pk) * 0.5 : 0.5 + ((t - pk) / (1 - pk)) * 0.5; return [Math.max(t === 0 || t === 1 ? 0 : 0.0005, Math.sin(q * PI) ** (o.pow || 0.7) * r), t * len]; });
    if (o.sx || o.sz) g.in(0, 0, 0, 0, () => g.lathe(prof, { seg, smooth: true }), [o.sx || 1, 1, o.sz || 1]); else g.lathe(prof, { seg, smooth: true });
  }, o.up);
}

// ------------------------------------------------------------------ cloth
/** Swag between two points in local XY at z. */
export function swag(g, x0, x1, y, drop, z, o = {}) {
  const w = x1 - x0, folds = o.folds || 4, depth = o.depth || 0.12, band = o.band || drop * 0.8;
  const nu = o.nu || Math.max(8, Math.round(w * 8)), nv = o.nv || folds * 3;
  return g.surf(nu, nv, (u, v) => {
    const s = Math.sin(u * PI), sag = Math.pow(s, 0.8);
    const top = y - drop * (1 - band / drop) * sag * (o.topSag ?? 1) - (o.topDrop || 0) * sag;
    const bot = y - drop * sag - 0.04;
    const yy = lerp(bot, Math.max(top, bot + 0.03), v);
    const f = Math.sin(v * folds * TAU) * 0.5 + 0.5;
    return [lerp(x0, x1, u), yy, z + (depth * Math.sin(v * PI * 0.9 + 0.15) + f * 0.035) * (0.25 + 0.75 * sag)];
  }, { facing: [0, 0, 1], twoSided: o.twoSided ?? false, su: w, sv: band, ao: (u, v) => 0.62 + 0.38 * (Math.sin(v * folds * TAU) * 0.5 + 0.5) });
}
/** Tassel hanging from (x,y,z). */
export function tassel(g, x, y, z, s = 1) {
  put(g, stampOf('tassel', (q) => { q.m('towers_fringe'); q.lathe([[0.035, -0.16], [0.03, -0.1], [0.014, -0.05], [0.022, -0.03], [0.012, -0.01], [0.004, 0]], { seg: 6, rmod: (t, v) => 1 + (v < 0.3 ? 0.15 * Math.sin(t * 40) : 0) }); }), x, y, z, 0, s);
}
/** Round tablecloth with folds. */
export function roundCloth(g, r, h, drop, o = {}) {
  const folds = o.folds || 14, seg = o.seg || folds * 4, amp = o.amp || 0.025, ph = o.ph || 0;
  const hem = o.hem || (() => 0);
  g.surf(seg, 5, (u, v) => {
    const a = u * TAU;
    let rr, y;
    const f = Math.sin(a * folds + ph) * 0.75 + Math.sin(a * folds * 0.5 + 1.3 + ph) * 0.25;
    if (v < 0.8) { const t = 1 - v / 0.8; rr = r + 0.012 + t * (o.flare ?? 0.05) + f * amp * (0.2 + t); y = h - 0.01 - t * (drop + hem(a)); }
    else { const t = (v - 0.8) / 0.2; rr = (r + 0.012) * (1 - t) * 0.999 + 0.0005; y = h + 0.004 - (1 - t) * 0.012 * (t < 0.01 ? 1 : 0); }
    return [Math.cos(a) * rr, y, -Math.sin(a) * rr];
  }, { wrap: true, su: r * TAU, sv: drop + r, ao: (u, v) => (v < 0.8 ? 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(u * TAU * folds + ph)) : 1), uv: o.uv, onVertex: o.onVertex });
}
/** Hanging cloth with richer folds; gather optional. */
export function cloth(g, x0, x1, y0, y1, z, o = {}) {
  const w = x1 - x0, folds = o.folds || Math.max(3, Math.round(w / 0.2)), amp = o.amp ?? 0.06, ph = o.ph ?? 1.7;
  const nu = o.nu || folds * 4, nv = o.nv || 6;
  const F = (u, v) => Math.sin(u * folds * TAU + ph + v * 0.8) * 0.7 + Math.sin(u * folds * 1.63 * TAU + ph * 2.1) * 0.3;
  return g.surf(nu, nv, (u, v) => {
    const k = o.gather ? o.gather(v) : 1, an = o.anchor ?? 0.5;
    const x = x0 + w * (an + (u - an) * k) + (o.shift ? o.shift(v) : 0);
    const y = lerp(y0 + (o.hem ? o.hem(u) : 0), y1, v);
    const pool = o.pool ? Math.max(0, 1 - v * 8) * o.pool : 0;
    return [x, y, z + F(u, v) * amp * (1.25 - 0.5 * v) / Math.max(0.55, k) + pool + (o.bulge || 0) * Math.sin(v * PI)];
  }, { facing: [0, 0, 1], twoSided: !!o.twoSided, su: w * 1.3, sv: y1 - y0, uv: o.uv, ao: (u, v) => 0.6 + 0.4 * (0.5 + 0.5 * F(u, v)), onVertex: o.onVertex });
}

// ------------------------------------------------------------------ books
export const LEATHERS = [[0.36, 0.07, 0.05], [0.09, 0.17, 0.1], [0.09, 0.11, 0.22], [0.3, 0.17, 0.07], [0.42, 0.3, 0.14], [0.14, 0.09, 0.06], [0.24, 0.1, 0.12], [0.5, 0.42, 0.3], [0.2, 0.12, 0.06]];
/** Cheap but dimensional row of books, spines at z. */
export function books(g, x0, x1, y, z, hMax = 0.3, o = {}) {
  const R = g.R; let x = x0 + 0.005;
  const cols = o.cols || LEATHERS;
  while (x < x1 - 0.05) {
    const roll = R();
    if (roll < (o.stacks ?? 0.07) && x1 - x > 0.4) { // lying stack
      let yy = y; const n = 2 + ((R() * 4) | 0), w = 0.2 + R() * 0.08;
      for (let i = 0; i < n && yy < y + hMax - 0.06; i++) { const t = 0.035 + R() * 0.03, ww = w - R() * 0.04, ox = x + 0.02 + R() * 0.03; g.m('leather').c(mulc(R.pick(cols), 0.8 + R() * 0.3)); g.bx(ox, yy, z - 0.18, ox + ww, yy + t - 0.003, z - R() * 0.02, 'yz'); yy += t; }
      x += w + 0.06; continue;
    }
    if (roll > 0.975) { x += 0.08 + R() * 0.1; continue; }
    const run = 1 + ((R() * (R() < 0.4 ? 7 : 2)) | 0), base = R.pick(cols), hh = hMax * (0.68 + R() * 0.32), tt = 0.028 + R() * 0.04, zf = z - R() * 0.035;
    for (let i = 0; i < run && x < x1 - 0.05; i++) {
      const t = Math.min(tt * (0.85 + R() * 0.3), x1 - x), h = hh * (0.96 + R() * 0.05), d = Math.min(0.24, h * 0.72);
      if (t < 0.015) break;
      g.m('leather').c(mulc(base, 0.75 + R() * 0.35));
      const a = x + 0.002, b = x + t - 0.002, m = (a + b) / 2, e = Math.min(0.008, t * 0.2);
      if (o.fine) {
        g.face([a, y, zf - e], [m, y, zf], [m, y + h, zf], [a, y + h, zf - e], [-0.5, 0, 0.87]);
        g.face([m, y, zf], [b, y, zf - e], [b, y + h, zf - e], [m, y + h, zf], [0.5, 0, 0.87]);
        g.face([a, y, zf - d], [a, y, zf - e], [a, y + h, zf - e], [a, y + h, zf - d], [-1, 0, 0]);
        g.face([b, y, zf - d], [b, y, zf - e], [b, y + h, zf - e], [b, y + h, zf - d], [1, 0, 0]);
        g.face([a, y + h, zf - d], [b, y + h, zf - d], [b, y + h, zf - e * 0.5], [a, y + h, zf - e * 0.5], [0, 1, 0]);
        if (t > 0.035) { g.m('towers_gilt').c(0.75); g.vrect(a + 0.004, y + h * 0.8, b - 0.004, y + h * 0.84, zf + 0.001); if (R() < 0.5) g.vrect(a + 0.004, y + h * 0.14, b - 0.004, y + h * 0.17, zf + 0.001); }
      } else g.bx(a, y, zf - d, b, y + h, zf, 'yz');
      x += t;
    }
  }
  g.c(1);
}
/** A stack of lying books. Returns top. */
export function bookStack(g, x, y, z, n = 4, s = 1, R = g.R) {
  let yy = y;
  for (let i = 0; i < n; i++) {
    const w = (0.2 + R() * 0.1) * s, d = w * 1.35, t = (0.035 + R() * 0.04) * s;
    g.in(x + (R() - 0.5) * 0.04, yy, z + (R() - 0.5) * 0.04, (R() - 0.5) * 1.2, () => flatBook(g, w, t, d, R.pick(LEATHERS)));
    yy += t;
  }
  return yy;
}
export function flatBook(g, w, t, d, col) {
  g.m('leather').c(col);
  g.bx(-w / 2, 0, -d / 2, w / 2, 0.006, d / 2, 'y'); g.bx(-w / 2, t - 0.006, -d / 2, w / 2, t, d / 2); g.bx(-w / 2, 0, -d / 2, -w / 2 + 0.012, t, d / 2, 'yY');
  g.m('pages').c(0.85).bx(-w / 2 + 0.012, 0.006, -d / 2 + 0.006, w / 2 - 0.006, t - 0.006, d / 2 - 0.006, 'yYx'); g.c(1);
}
/** Loose sheet of parchment. */
export function sheet(g, x, y, z, yaw, w = 0.21, d = 0.28, mat = 'paper') {
  g.in(x, y, z, yaw, () => { g.m(mat); g.face([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0.004, -d / 2], [-w / 2, 0.002, -d / 2], [0, 1, 0], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]); });
}
export function scrollG(g, x, y, z, yaw, len = 0.3, r = 0.028) {
  g.in(x, y + r, z, yaw, () => { g.m('parchment').c(0.9); g.rod([-len / 2, 0, 0], [len / 2, 0, 0], r, r, 7); g.m('wool_red').c(1).rod([-0.012, 0, 0], [0.012, 0, 0], r * 1.08, r * 1.08, 7, false); });
}

// ------------------------------------------------------------------ interaction glue
/** World-anchored effects usable from interaction callbacks. */
export function fxAt(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  return {
    p,
    sound(name, volume = 0.6) { try { W.ctx?.events.emit('audio:play', { name, position: p, volume }); } catch (e) { /* optional */ } },
    burst(kind, color, scale = 1, dy = 0) {
      const ctx = W.ctx; if (!ctx) return; const q = [p[0], p[1] + dy, p[2]];
      try {
        if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position: q, color, scale });
        else ctx.particles?.emit({ position: q, count: 40, speed: 1.0 * scale, velocity: [0, 0.8, 0], life: 1.8, size: 0.04, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], alphaEnd: 0, intensity: 2.5, gravity: -0.3, drag: 1.5, shape: 'spark', radius: 0.25 * scale });
      } catch (e) { /* optional */ }
    },
    emit(o) { try { W.ctx?.particles?.emit({ position: p, ...o }); } catch (e) { /* optional */ } },
    say(zh, en, secs = 5) { try { const ctx = W.ctx; if (ctx && !ctx.isCapture) ctx.services.get('gameplay')?.subtitle?.([zh, en], secs); } catch (e) { /* optional */ } },
  };
}
/** Change a sprite's intensity at runtime. */
export function spriteI(W, s, i) { if (!s) return; if (Math.abs(s.i - i) < 0.01) return; s.i = i; W.R?.writeSprite(s); }
export function spriteMove(W, s, dx, dy, dz) { if (!s || s.wx === undefined) return; s.o ||= [s.wx, s.wy, s.wz]; s.wx = s.o[0] + dx; s.wy = s.o[1] + dy; s.wz = s.o[2] + dz; W.R?.moveSprite(s); }
/** Eased 0..1 follower stored on an object. */
export const follow = (cur, target, dt, k = 3) => cur + (target - cur) * (1 - Math.exp(-k * dt));

/** Tighten every light of a room into a distinct pool; wide overlapping lights read flat. */
export function pooled(def, kr = 0.75, ki = 1.25, vol = 0.25) {
  const build = def.build;
  return { ...def, build(R) {
    const L = R.light;
    R.light = function (x, y, z, o = {}) {
      const i = o.i ?? 12, r = o.r ?? clamp(4 + i * 0.45, 3, 22);
      if (o.keepR || o.mode === 'day') return L.call(this, x, y, z, { vol, ...o });
      return L.call(this, x, y, z, { vol, ...o, i: i * ki, r: o.dir ? r * 0.85 : Math.max(Math.min(r, 2.6), r * kr) });
    };
    build(R);
  } };
}

/** Collider for an arc-shaped object. */
export function arcSolid(R, r0, r1, a0, a1, h, o = {}) {
  const rm = (r0 + r1) / 2, n = Math.max(1, Math.ceil((Math.abs(a1 - a0) * rm) / (o.seg || 1.2)));
  for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n), w = (Math.abs(a1 - a0) * rm) / n + 0.05; R.solid(Math.cos(a) * rm, Math.sin(a) * rm, w, r1 - r0, h, yawIn(a), o); }
}
export function arcFloor(R, r0, r1, a0, a1, y, th = 0.25) {
  const rm = (r0 + r1) / 2, n = Math.max(1, Math.ceil((Math.abs(a1 - a0) * rm) / 1.0));
  for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n), w = (Math.abs(a1 - a0) * r1) / n + 0.05; R.at(Math.cos(a) * rm, 0, Math.sin(a) * rm, yawIn(a), () => R.floor(-w / 2, -(r1 - r0) / 2, w / 2, (r1 - r0) / 2, y, { th, occ: false })); }
}
export { PROFILES, Geo };
