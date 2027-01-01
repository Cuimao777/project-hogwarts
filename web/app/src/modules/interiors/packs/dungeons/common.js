// Shared materials, palettes and small helpers for the dungeons pack.
import { defineMat, Geo, TAU, clamp, lerp, curve, smooth, v3, rng, archFn, archPts, opening, shift, offset2 } from '../../lib.js';

export const PI = Math.PI;

// ------------------------------------------------------------------ materials
defineMat('dungeons_stone', 'bigashlar', [0.092, 0.108, 0.115], { rough: 0.8, macro: 1, size: 4.6 });
defineMat('dungeons_ashlar', 'ashlar', [0.098, 0.112, 0.118], { rough: 0.82, macro: 1 });
defineMat('dungeons_vault', 'ashlar', [0.1, 0.11, 0.116], { rough: 0.9, macro: 1, size: 2.6 });
defineMat('dungeons_trim', 'trim', [0.12, 0.132, 0.136], { rough: 0.75, macro: 0.8, size: 3, bump: 0.7 });
defineMat('dungeons_carve', 'carving', [0.13, 0.138, 0.136], { rough: 0.8, macro: 0.5 });
defineMat('dungeons_floor', 'flags', [0.075, 0.083, 0.088], { rough: 0.55, macro: 1 });
defineMat('dungeons_floorwet', 'flags', [0.075, 0.083, 0.088], { rough: 0.15, macro: 1, bump: 0.4 });
defineMat('dungeons_wetfloor', 'flags', [0.075, 0.078, 0.08], { rough: 0.5, macro: 1, size: 4 });
defineMat('dungeons_wetpatch', 'flags', [0.075, 0.078, 0.08], { rough: 0.15, macro: 1, size: 4, bump: 0.4 });
defineMat('dungeons_rubble', 'rubble', [0.13, 0.128, 0.122], { rough: 0.85, macro: 1 });
defineMat('dungeons_rubble_warm', 'rubble', [0.15, 0.13, 0.11], { rough: 0.88, macro: 1 });
defineMat('dungeons_wood', 'wood', [0.07, 0.047, 0.032], { rough: 0.6, wood: true, macro: 0.5 });
defineMat('dungeons_woodtop', 'wood', [0.105, 0.074, 0.05], { rough: 0.62, wood: true, macro: 0.6 });
defineMat('dungeons_blackwood', 'wood', [0.045, 0.032, 0.026], { rough: 0.45, wood: true, macro: 0.3 });
defineMat('dungeons_iron', 'metal', [0.075, 0.074, 0.072], { rough: 0.6, metal: 0.6 });
defineMat('dungeons_rust', 'metal', [0.085, 0.062, 0.05], { rough: 0.7, metal: 0.55 });
defineMat('dungeons_castiron', 'metal', [0.07, 0.07, 0.072], { rough: 0.6, metal: 0.6, size: 0.6, bump: 0.5 });
defineMat('dungeons_pewter', 'metal', [0.26, 0.26, 0.255], { rough: 0.5, metal: 0.85, size: 0.5 });
defineMat('dungeons_brass', 'metal', [0.5, 0.36, 0.17], { rough: 0.42, metal: 1, size: 0.5 });
defineMat('dungeons_copper', 'metal', [0.62, 0.34, 0.22], { rough: 0.4, metal: 1, size: 0.6 });
defineMat('dungeons_verdigris', 'metal', [0.12, 0.22, 0.18], { rough: 0.6, metal: 0.5 });
defineMat('dungeons_oldbone', 'trim', [0.42, 0.37, 0.28], { rough: 0.7, size: 0.5, bump: 0.5 });
// preserved things
defineMat('dungeons_flesh', 'leather', [0.8, 0.8, 0.8], { rough: 0.4, size: 0.25, bump: 0.6, trans: 0.5 });
defineMat('dungeons_brine', null, [0.12, 0.12, 0.12], { mode: 'glassT', rough: 0.06, opacity: 0.22, cls: 'transparent' });
defineMat('dungeons_brine2', null, [0.16, 0.16, 0.16], { mode: 'glassT', rough: 0.06, opacity: 0.3, cls: 'transparent' });
defineMat('dungeons_glass', null, [0.08, 0.1, 0.09], { mode: 'glassT', rough: 0.05, opacity: 0.08, cls: 'transparent' });
defineMat('dungeons_glowjar', null, [0.8, 0.8, 0.8], { mode: 'crystal', rough: 0.3, emit: 0.26, spec: 0.3 });
defineMat('dungeons_lining', null, [0.12, 0.12, 0.12], { mode: 'glow', rough: 0.8, emit: 0.3, spec: 0 });
defineMat('dungeons_dimjar', null, [0.16, 0.16, 0.16], { mode: 'glow', rough: 0.14, emit: 0.07, spec: 0.6 });
defineMat('dungeons_litjar', null, [0.2, 0.2, 0.2], { mode: 'glow', rough: 0.14, emit: 0.32, spec: 0.6 });
defineMat('dungeons_brew', null, [0.1, 0.1, 0.1], { mode: 'liquid', emit: 0.32, rough: 0.6, spec: 0.1 });
defineMat('dungeons_ember', null, [0, 0, 0], { mode: 'glow', emit: 0.5 });
defineMat('dungeons_jet', null, [0.05, 0.08, 0.1], { mode: 'glassT', rough: 0.05, opacity: 0.35, cls: 'transparent' });
defineMat('dungeons_water', null, [0.01, 0.02, 0.022], { mode: 'glow', rough: 0.3, emit: 0.012, spec: 0.12 });
defineMat('dungeons_sculpt', 'trim', [0.1, 0.112, 0.112], { rough: 0.75, macro: 0.5, size: 1.2, bump: 0.35 });
defineMat('dungeons_puddle', null, [0.012, 0.013, 0.014], { rough: 0.08, spec: 0.5 });
defineMat('dungeons_crock', null, [0.24, 0.21, 0.18], { rough: 0.4, spec: 0.45 });
defineMat('dungeons_lamp', null, [0.3, 0.24, 0.18], { mode: 'glow', emit: 1.0, grouped: 1, floorGlow: 0.6 });
defineMat('dungeons_coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.2, size: 0.6, rough: 0.9 });
defineMat('dungeons_chalk', null, [0.55, 0.55, 0.52], { rough: 0.95 });
defineMat('dungeons_moon', null, [0.3, 0.35, 0.4], { mode: 'glow', emit: 1.6 });
defineMat('dungeons_velvet', 'cloth', [0.022, 0.022, 0.03], { rough: 0.85, sheen: 0.4, size: 0.3 });
defineMat('dungeons_slate', 'trim', [0.07, 0.075, 0.078], { rough: 0.6, size: 1.2 });
defineMat('dungeons_cork', 'bark', [0.3, 0.2, 0.12], { rough: 0.9, size: 0.2 });
defineMat('dungeons_spec', null, [0.45, 0.45, 0.45], { mode: 'glow', rough: 0.4, emit: 0.09, spec: 0.4, trans: 0.4 });
defineMat('dungeons_brew2', null, [0.1, 0.1, 0.1], { mode: 'swirl', emit: 0.9, rough: 0.1 });
defineMat('dungeons_herb', 'leaves', [0.4, 0.4, 0.36], { rough: 0.85, trans: 0.2, size: 0.5 });

// ------------------------------------------------------------------ palettes
// Brew colours: restrained, alchemical.
export const BREWS = [
  [0.18, 0.70, 0.24], // verdigris green
  [0.90, 0.42, 0.06], // amber
  [0.10, 0.55, 0.52], // teal
  [0.55, 0.65, 0.10], // bile
  [0.85, 0.20, 0.06], // rust red
  [0.22, 0.40, 0.85], // moon blue
  [0.85, 0.62, 0.22], // pale gold
];
// Preserving fluids.
export const BRINES = [[0.78, 0.50, 0.12], [0.42, 0.58, 0.14], [0.75, 0.34, 0.08], [0.22, 0.52, 0.32], [0.62, 0.54, 0.24], [0.62, 0.20, 0.10], [0.26, 0.46, 0.50], [0.55, 0.60, 0.18]];
export const FLESH = [[0.46, 0.34, 0.26], [0.45, 0.20, 0.16], [0.28, 0.30, 0.18], [0.55, 0.46, 0.36], [0.30, 0.20, 0.16], [0.42, 0.28, 0.30]];
export const BOTTLES = [[0.20, 0.42, 0.22], [0.55, 0.30, 0.10], [0.18, 0.30, 0.45], [0.45, 0.12, 0.10], [0.40, 0.42, 0.18], [0.16, 0.36, 0.36], [0.50, 0.46, 0.36]];
export const TOMES = [[0.30, 0.08, 0.06], [0.08, 0.16, 0.10], [0.22, 0.14, 0.07], [0.12, 0.10, 0.09], [0.10, 0.12, 0.2], [0.32, 0.24, 0.12]];
export const TORCH = [1.0, 0.55, 0.25], CANDLE = [1.0, 0.62, 0.32], COLD = [0.42, 0.64, 0.9], GHOST = [0.35, 0.6, 1.0];

export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ------------------------------------------------------------------ geometry helpers
const cache = new Map();
/** Cached prebuilt geometry for stamping. */
export function cached(key, fn, lod = 0) {
  const k = key + ':' + lod; let g = cache.get(k);
  if (!g) { g = new Geo(512, { lod, rng: rng(key) }); fn(g, g.R); cache.set(k, g); }
  return g;
}
/** Stamp cached geometry at a transform. */
export function put(g, key, fn, x, y, z, yaw = 0, s = 1, tint) {
  if (g.dry) return;
  const src = cached(key, fn, g.lod);
  g.in(x, y, z, yaw, () => g.stamp(src, tint || [1, 1, 1]), s);
}
/** Multiply vertex colours emitted since 'from'. fn(x,y,z,nx,ny,nz) in builder space. */
export function shadeCol(g, from, fn) {
  if (g.dry) return;
  const f = g.f32, w = g.u32;
  for (let i = from; i < g.vcount; i++) {
    const o = i << 4, k = clamp(fn(f[o], f[o + 1], f[o + 2], f[o + 4], f[o + 5], f[o + 6]), 0, 1), c = w[o + 10];
    w[o + 10] = (((c & 255) * k) | ((((c >> 8) & 255) * k) << 8) | ((((c >> 16) & 255) * k) << 16) | (c & 0xff000000)) >>> 0;
  }
}
/** Radial-gradient disc (brew surfaces). */
export function glowDisc(g, x, y, z, r, seg = 16, col = [1, 1, 1], edge = 0.3) {
  if (g.dry) return;
  g.c(col); const c = g.vertex(x, y, z, 0, 1, 0, 0, 0);
  const rings = [[0.6, 0.8], [1, edge]];
  for (const [rr, k] of rings) { g.c(mul(col, k)); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, px = Math.cos(a) * r * rr, pz = -Math.sin(a) * r * rr; g.vertex(x + px, y, z + pz, 0, 1, 0, px, pz); } }
  const W = seg + 1;
  for (let i = 0; i < seg; i++) { g.tri(c, c + 1 + i, c + 2 + i); const a = c + 1 + i, b = a + W; g.tri(a, b, b + 1); g.tri(a, b + 1, a + 1); }
  g.c(1);
}
/** Deepen a brew colour for emissive surfaces. */
export const deep = (c, k = 1) => c.map((v) => Math.min(1, Math.max(0.02, Math.pow(v, 2.6) * k)));
/** Ellipsoid. */
export function ell(g, x, y, z, rx, ry, rz, seg = 10, rot) {
  const rings = Math.max(3, Math.round(g.seg(seg) / 2)), p = [];
  for (let i = 0; i <= rings; i++) { const a = -PI / 2 + (PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a), Math.sin(a)]); }
  return g.in(x, y, z, rot || 0, () => g.lathe(p, { seg, smooth: true }), [rx, ry, rz]);
}
/** Tapered smooth tube through control points. */
export function limb(g, pts, r0, r1 = r0, seg = 6, n = 3, rf) {
  const path = n > 1 && pts.length > 2 ? smooth(pts, g.lod ? 1 : n) : pts;
  return g.tube(path, rf || ((t) => lerp(r0, r1, t)), { seg });
}
/** Cheap chain. */
export function chain(g, a, b, link = 0.1, drop = 0) {
  if (g.dry) return;
  const L = v3.dist(a, b) + drop * 0.8, n = Math.max(2, Math.round(L / (link * 0.78)));
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  if (g.lod > 0 || n > 60) { if (drop) g.sag(a, b, drop, link * 0.2, 8, 4); else g.rod(a, b, link * 0.2, link * 0.2, 4, false); return; }
  const src = linkGeo(g.matName || 'dungeons_iron');
  for (let i = 0; i < n; i++) g.along(at(i / n), at((i + 1) / n), (len) => g.in(0, len / 2, 0, (i % 2) * PI / 2, () => g.stamp(src), link));
}
const linkGeo = (mat) => cached('link_' + mat, (g) => {
  g.m(mat);
  // elongated link in XY, length 1.25 along Y
  const p = [];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU; const c = Math.cos(a), s = Math.sin(a); p.push([c * 0.3, s * 0.42 + Math.sign(s) * 0.16 * Math.min(1, Math.abs(s) * 3), 0]); }
  g.tube(p, 0.1, { seg: 3 });
});
/** Vertical ring (in XY plane). */
export function ring(g, x, y, z, R, r, seg = 12, tseg = 4, yaw = 0) { return g.in(x, y, z, [PI / 2, yaw, 0], () => g.torus(0, 0, 0, R, r, seg, tseg)); }

/** Height of an arch outline at x. */
export function topAt(pts, x) {
  let y = 0;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); }
  return y;
}
/** Half width of a centred arch outline at height y. */
export function halfAt(pts, y) {
  let w = 0;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) w = Math.max(w, Math.abs(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])))); }
  return w;
}

/** Irregular puddle outline. */
export function blobPoly(r, rnd, n = 14, sx = 1, sz = 1, wob = 0.3) {
  const p1 = rnd() * 6, p2 = rnd() * 6, p3 = rnd() * 6, out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 + wob * (0.55 * Math.sin(a * 2 + p1) + 0.3 * Math.sin(a * 3 + p2) + 0.2 * Math.sin(a * 5 + p3)); out.push([Math.cos(a) * r * k * sx, Math.sin(a) * r * k * sz]); }
  return out;
}
export function puddle(R, x, z, r, sx = 1.4, sz = 1, yaw = 0) {
  const P = R.P(x, 0, z), fl = R.style.floor;
  const mat = fl === 'dungeons_wetfloor' ? 'dungeons_wetpatch' : 'dungeons_floorwet';
  const ca = Math.cos(yaw), sa = Math.sin(yaw); void P;
  R.geo((g, rnd) => {
    const poly = blobPoly(r, rnd, 22, sx, sz, 0.45);
    // world-aligned UVs so the wet flags continue the floor
    const fan = (poly, ox, oz, y, rings) => {
      const n = poly.length, base = g.vcount;
      const at = (i, k) => { const p = poly[i], lx = (p[0] * k + ox), lz = (p[1] * k + oz); return [x + lx * ca + lz * sa, z - lx * sa + lz * ca]; };
      const V = (q) => { const w = g.xf(q[0], y, q[1]); g.vertex(q[0], y, q[1], 0, 1, 0, w[0], w[2]); };
      let q = at(0, 0); g.c(rings[0][1]); V(q);
      for (let j = 1; j < rings.length; j++) { g.c(rings[j][1]); for (let i = 0; i < n; i++) { q = at(i, rings[j][0]); V(q); } }
      for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % n); g.tri(base, b, a); for (let j = 1; j < rings.length - 1; j++) { const o = (j - 1) * n; g.tri(a + o, b + o, b + o + n); g.tri(a + o, b + o + n, a + o + n); } }
    };
    g.m(mat); fan(poly, 0, 0, 0.006, [[0, 0.3], [0.55, 0.34], [0.75, 0.6], [1.2, 0.95]]);
    for (let i = 0; i < 2; i++) { const a = rnd() * TAU, d = r * 1.4; fan(blobPoly(r * (0.16 + rnd() * 0.14), rnd, 10), Math.cos(a) * d * sx, Math.sin(a) * d * sz, 0.006, [[0, 0.35], [0.6, 0.4], [1.1, 0.95]]); }
    g.c(1);
    R.fx.stain(x, 0.004, z, r * Math.max(sx, sz) * 1.4, 0.4);
  });
}

/** Flat stroke in local XY (chalk / ink lines). */
export function stroke(g, pts, w, z) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
    g.face([a[0] - nx, a[1] - ny, z], [b[0] - nx, b[1] - ny, z], [b[0] + nx, b[1] + ny, z], [a[0] + nx, a[1] + ny, z], [0, 0, 1]);
  }
}
export const circ = (cx, cy, r, n = 20, a0 = 0, a1 = TAU, ry = r) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });

/** Iron bars filling an arch opening (pts centred outline in local XY). */
export function bars(g, pts, z, o = {}) {
  const x0 = pts[0][0], x1 = pts[pts.length - 1][0], y0 = pts[0][1], pitch = o.pitch || 0.16, t = o.t || 0.022;
  const n = Math.max(1, Math.round((x1 - x0) / pitch));
  g.m(o.mat || 'dungeons_iron');
  for (let i = 1; i < n; i++) { const x = lerp(x0, x1, i / n), top = topAt(pts, x); if (top - y0 < 0.05) continue; g.bx(x - t, y0, z - t, x + t, top + 0.02, z + t, 'yY'); }
  const cx = (x0 + x1) / 2, loc = pts.map((p) => [p[0] - cx, p[1]]);
  for (const y of o.rails || []) { const hw = halfAt(loc, y); if (hw > 0.05) g.bx(cx - hw, y - 0.03, z - t * 1.5, cx + hw, y + 0.03, z + t * 1.5, 'xX'); }
}

// ------------------------------------------------------------------ runtime helpers
/** Returns a callback that plays a sound and/or burst at a point captured now. */
export function cue(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  return {
    p,
    sound(name, volume = 0.6) { W.ctx?.events.emit('audio:play', { name, position: p, volume }); },
    burst(kind, color, scale = 1) {
      const ctx = W.ctx; if (!ctx) return;
      if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position: p, color, scale });
      else ctx.particles?.emit({ position: p, count: 30, speed: 1.2 * scale, velocity: [0, 1, 0], life: 1.4, size: 0.05, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], intensity: 2.5, gravity: kind === 'splash' ? 6 : -0.3, drag: 1.5, shape: 'spark', radius: 0.2 * scale });
    },
    puff(color, n = 14, s = 1) { W.ctx?.particles?.emit({ position: p, count: n, speed: 0.6 * s, velocity: [0, 0.9 * s, 0], life: 2.6, size: 0.25 * s, sizeEnd: 1.1 * s, color, alpha: 0.35, alphaEnd: 0, intensity: 0.5, additive: 0.4, gravity: -0.2, drag: 1.2, shape: 'smoke', radius: 0.25 * s, turbulence: 0.5 }); },
  };
}
export function recolor(W, s, c) { if (!s) return; s.c = c; if (W.R) W.R.dirty = true; }
export function setSprite(W, s, on) { if (!s) return; s.on = on ? 1 : 0; W.R?.writeSprite(s); }
/** Eased 0..1 follower stored on a mover. */
export function follow(m, target, dt, rate = 2) { if (m.kk === undefined) m.kk = target; m.kk += clamp(target - m.kk, -dt * rate, dt * rate); const k = m.kk; return k * k * (3 - 2 * k); }

/** Tighten every light of a room into a distinct pool (the engine's bounce flattens wide lights). */
export function moody(def, kr = 0.65, ki = 1.3, look) {
  const build = def.build;
  return { ...def, look: look ? { ...def.look, ...look } : def.look, build(R) {
    const L = R.light;
    R.light = function (x, y, z, o = {}) {
      if (o.keepR) return L.call(this, x, y, z, o);
      const i = o.i ?? 12, r = o.r ?? clamp(4 + i * 0.45, 3, 22);
      return L.call(this, x, y, z, { ...o, i: i * ki, r: o.dir ? r * 0.85 : Math.max(Math.min(r, 3), r * kr) });
    };
    build(R);
  } };
}

/** Ceiling height at a point in the current frame. */
export const ceilHere = (R, x, z) => { const p = R.P(x, 0, z); return R.ceilAt(p[0], p[2]) - R.fr.y; };

export { TAU, clamp, lerp, curve, smooth, v3, rng, archFn, archPts, opening, shift, offset2, Geo };
