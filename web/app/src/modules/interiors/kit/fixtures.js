// Light fixtures and composite helpers built on the Room context. Coordinates are in the current R frame.
import { TAU, curve, lerp, clamp, archPts } from '../core/geo.js';
import { CANDLES3, CANDELABRA, BOOK_COLS, POTION_COLS } from './props.js';
import { opening, shift } from '../fabric/arch.js';

export const WARM = [1.0, 0.56, 0.26], CANDLE = [1.0, 0.6, 0.3], FIRE = [1.0, 0.48, 0.2];
const PI = Math.PI;

/** Single candle flame (+ optional light). */
export function flameAt(R, x, y, z, o = {}) { return R.sprite('candle', x, y - 0.005, z, o.w || 0.022, o.h || 0.065, { i: o.i || 1, min: o.min, always: o.always, color: o.color }); }

/** Candle in a brass stick, or bare. o: {light:number|false, bare, lit, interact} */
export function candle(R, x, y, z, o = {}) {
  const h = o.bare ? 0.18 : 0.34;
  R.prop(o.bare ? 'candle' : 'candlestick', x, y, z, 0);
  const f = flameAt(R, x, y + h, z, o);
  const l = o.light === false || o.light === undefined ? null : R.light(x, y + h + 0.15, z, { i: o.light === true ? 2.5 : o.light, r: o.r || 5, color: CANDLE, flicker: 0.12 });
  if (o.interact !== false) R.flame(f, { light: l, lit: o.lit });
  return f;
}
export function candles(R, x, y, z, o = {}) {
  const yaw = o.yaw ?? R.rng() * TAU, c = Math.cos(yaw), s = Math.sin(yaw);
  R.prop('candles3', x, y, z, yaw);
  const fs = CANDLES3.map(([a, b, h]) => flameAt(R, x + a * c + b * s, y + h, z - a * s + b * c, o));
  const l = o.light === false ? null : R.light(x, y + 0.45, z, { i: o.light || 3.5, r: o.r || 6, color: CANDLE, flicker: 0.12 });
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return fs;
}
export function candelabra(R, x, y, z, yaw = 0, o = {}) {
  R.prop('candelabra', x, y, z, yaw);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const fs = CANDELABRA.map(([a, h]) => flameAt(R, x + a * c, y + h, z - a * s, o));
  const l = o.light === false ? null : R.light(x, y + 0.8, z, { i: o.light || 6, r: o.r || 8, color: CANDLE, flicker: 0.1 });
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return fs;
}
export function candleStand(R, x, z, o = {}) {
  R.prop('candle_stand', x, 0, z, 0);
  const f = flameAt(R, x, 1.6, z, { w: 0.03, h: 0.09, ...o });
  const l = o.light === false ? null : R.light(x, 1.9, z, { i: o.light || 7, r: o.r || 8, color: CANDLE, flicker: 0.1 });
  R.flame(f, { light: l, lit: o.lit });
}
export function lamp(R, x, y, z, o = {}) {
  R.prop('orb_lamp', x, y, z, 0, { tint: o.tint || [1, 0.7, 0.4] });
  return o.light === false ? null : R.light(x, y + 0.3, z, { i: o.light || 5, r: o.r || 6, color: o.color || CANDLE, flicker: 0.02 });
}

/** Wall torch. In the current frame the wall is z=0 at (x,z) facing yaw; prefer torchOn(R, wallFeature). */
export function torch(R, x, y, z, yaw = 0, o = {}) {
  return R.at(x, y, z, yaw, () => {
    R.geo((g) => {
      const d = R.d; d.m('iron');
      d.bb(0, 0, 0.015, 0.12, 0.3, 0.03, 0.01); d.bar([0, -0.08, 0.02], [0, 0.02, 0.26], 0.025, 0.025, 0.005);
      d.torus(0, 0.04, 0.28, 0.045, 0.012, 10, 4);
      d.in(0, -0.2, 0.22, [0.25, 0, 0], () => { d.m('oak_dark').cyl(0, 0, 0, 0.022, 0.035, 0.5, 8, 3); d.m('cloth_black').cyl(0, 0.42, 0, 0.045, 0.05, 0.14, 8); d.m('iron').lathe([[0.03, 0.4], [0.07, 0.5], [0.075, 0.56]], { seg: 6 }); });
      R.fx.wallStain(0, 0.9, 0.012, 0.7, 1.4, 0.5);
    });
    const f = R.sprite('torch', 0, 0.3, 0.36, 0.13, 0.42, { i: 1, min: o.min, color: o.tint });
    const h = R.sprite('halo', 0, 0.5, 0.4, 0.9, 0.9, { i: 0.22, color: o.color || FIRE, min: o.min });
    const l = o.light === false ? null : R.light(0, 0.6, 0.75, { i: o.light || 16, r: o.r || 12, color: o.color || WARM, flicker: 0.16, min: o.min });
    R.glow(0, 0.5, 0.02, 1.6, [0, 0, 1], o.color || FIRE, 0.12);
    if (o.interact !== false) R.flame([f, h], { light: l, kind: 'torch', lit: o.lit });
    return l;
  });
}
/** Wall sconce with 1-3 candles. */
export function sconce(R, x, y, z, yaw = 0, o = {}) {
  return R.at(x, y, z, yaw, () => {
    const n = o.n || 2, xs = n === 1 ? [0] : n === 2 ? [-0.16, 0.16] : [-0.2, 0, 0.2];
    R.geo(() => {
      const d = R.d; d.m(o.mat || 'brass');
      d.in(0, 0, 0, [PI / 2, 0, 0], () => d.lathe([[0.09, 0], [0.07, 0.02], [0, 0.04]], { seg: 10 }), [0.8, 1, 1.6]);
      for (const a of xs) { d.tube(curve(5, (t) => [a * t, -0.08 * Math.sin(t * PI) + 0.05 * t, 0.03 + 0.2 * Math.sin(t * 1.57)]), 0.012, { seg: 5 }); d.lathe([[0.01, 0.04], [0.045, 0.07], [0, 0.07]], { x: a, z: 0.23, seg: 8 }); }
      d.m('wax'); for (const a of xs) d.cyl(a, 0.07, 0.23, 0.018, 0.017, 0.16, 6);
    });
    const fs = xs.map((a) => flameAt(R, a, 0.23, 0.23, o));
    const l = o.light === false ? null : R.light(0, 0.4, 0.6, { i: o.light || 9, r: o.r || 9, color: o.color || CANDLE, flicker: 0.1, min: o.min });
    R.glow(0, 0.35, 0.02, 1.1, [0, 0, 1], CANDLE, 0.1);
    if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
    return l;
  });
}
/** Hanging lantern on a wall bracket. */
export function wallLantern(R, x, y, z, yaw = 0, o = {}) {
  return R.at(x, y, z, yaw, () => {
    R.geo(() => { const d = R.d.m('iron'); d.bb(0, 0.3, 0.015, 0.1, 0.4, 0.03); d.bar([0, 0.45, 0], [0, 0.45, 0.45], 0.025); d.bar([0, 0.15, 0], [0, 0.45, 0.3], 0.02); });
    R.prop('lantern', 0, 0.05, 0.42, 0);
    R.sprite('halo', 0, 0.2, 0.42, 0.6, 0.6, { i: 0.25, color: o.color || WARM });
    return o.light === false ? null : R.light(0, 0.2, 0.7, { i: o.light || 10, r: o.r || 10, color: o.color || WARM, flicker: 0.06 });
  });
}
/** Iron ring chandelier hanging with its ring at y from a ceiling at `top`. */
export function chandelier(R, x, y, z, o = {}) {
  const r = o.r || 0.9, n = o.n || Math.round(r * 9), top = o.top ?? R.ceilAt(...(([p]) => [p[0], p[2]])([R.P(x, 0, z)]));
  const ceil = top - R.fr.y, tiers = o.tiers || 1;
  R.geo(() => {
    const g = R.g; g.m(o.mat || 'iron');
    for (let t = 0; t < tiers; t++) {
      const rr = r * (1 - t * 0.4), yy = y + t * r * 0.7;
      g.lathe([[rr - 0.02, -0.06], [rr + 0.02, -0.06], [rr + 0.02, 0.06], [rr - 0.02, 0.06], [rr - 0.02, -0.06]], { x, y: yy, z, seg: 28 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.rod([x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr], [x, yy + r * 1.1, z], 0.012, 0.012, 4, false); g.rod([x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr], [x, yy - 0.1, z], 0.015, 0.015, 4, false); }
    }
    g.rod([x, y + r * 1.1, z], [x, Math.max(ceil, y + r * 1.2) + 0.1, z], 0.018, 0.018, 5, false);
    g.lathe([[0, -0.45], [0.06, -0.3], [0.03, -0.15], [0.08, 0], [0.03, 0.1], [0.02, r * 1.1]], { x, y, z, seg: 8 });
    for (let t = 0; t < tiers; t++) { const rr = r * (1 - t * 0.4), yy = y + t * r * 0.7, m = Math.max(4, Math.round(n * (1 - t * 0.4))); for (let i = 0; i < m; i++) { const a = (i / m) * TAU, cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr; g.m(o.mat || 'iron').cyl(cx, yy + 0.06, cz, 0.02, 0.05, 0.03, 6); g.m('wax').cyl(cx, yy + 0.09, cz, 0.022, 0.02, 0.18, 6); } }
  });
  for (let t = 0; t < tiers; t++) { const rr = r * (1 - t * 0.4), yy = y + t * r * 0.7, m = Math.max(4, Math.round(n * (1 - t * 0.4))); for (let i = 0; i < m; i++) { const a = (i / m) * TAU; flameAt(R, x + Math.cos(a) * rr, yy + 0.27, z + Math.sin(a) * rr, { w: 0.03, h: 0.09 }); } }
  R.sprite('halo', x, y + 0.3, z, r * 1.8, r, { i: 0.16, color: o.color || CANDLE });
  return o.light === false ? null : R.light(x, y - 0.1, z, { i: o.light || 22 + r * 14, r: o.range || 10 + r * 6, color: o.color || CANDLE, flicker: 0.05, size: r * 0.6 });
}
/** Lantern hanging on a chain. */
export function hangingLantern(R, x, y, z, o = {}) {
  const p = R.P(x, 0, z), ceil = (o.top ?? R.ceilAt(p[0], p[2])) - R.fr.y, s = o.s || 1.4;
  R.geo(() => R.g.m('iron').rod([x, y + 0.38 * s, z], [x, ceil + 0.1, z], 0.012, 0.012, 4, false));
  R.prop('lantern', x, y, z, 0, { s });
  R.sprite('halo', x, y + 0.15 * s, z, 0.7 * s, 0.7, { i: 0.25, color: o.color || WARM });
  return o.light === false ? null : R.light(x, y, z, { i: o.light || 14, r: o.r || 12, color: o.color || WARM, flicker: 0.06 });
}
export function brazier(R, x, z, o = {}) {
  const y = o.y || 0;
  R.geo(() => { const g = R.g.m('iron'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.tube([[x + Math.cos(a) * 0.4, y, z + Math.sin(a) * 0.4], [x + Math.cos(a) * 0.15, y + 0.5, z + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.3, y + 0.95, z + Math.sin(a) * 0.3]], 0.025, { seg: 5 }); } g.lathe([[0, 0.8], [0.25, 0.85], [0.42, 1.05], [0.44, 1.1], [0.4, 1.1], [0.2, 0.92], [0, 0.9]], { x, y, z, seg: 14 }); g.m('coals').ball(x, y + 1.0, z, 0.36, 10, 0.3); });
  R.post(x, z, 0.4, 1.1, { y });
  const f = R.sprite('fire', x, y + 1.02, z, 0.36, 0.7, { i: 1, color: o.tint, min: 0.6 });
  const l = R.light(x, y + 1.7, z, { i: o.light || 22, r: o.r || 13, color: o.color || FIRE, flicker: 0.2, mode: 'fire' });
  R.flame(f, { light: l, kind: 'torch', tags: ['brazier'] });
  return l;
}

/**
 * Fireplace against a wall. Frame: origin on the floor at the wall, +Z into the room.
 * o: {w, h, depth, mat, top (chimney breast height), style, light, cold, over (fn for overmantel)}
 */
export function fireplace(R, x, z, yaw, o = {}) {
  const w = o.w || 2.4, h = o.h || 1.7, d = o.depth || 0.7, ow = w * 0.62, oh = h * 0.72, top = o.top ?? R.h;
  return R.at(x, 0, z, yaw, () => {
    R.solid(0, d / 2, w, d, Math.min(top, 3), 0);
    R.geo((g) => {
      const mat = o.mat || 'trim', pts = opening(o.shape || 'tudor', ow, oh, 6, oh * 0.4);
      g.m(mat); g.wallHole(-w / 2, w / 2, 0, h, pts, d, {});
      for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d], [s * w / 2, h, d], [s * w / 2, h, 0], [s, 0, 0]);
      g.archMould(pts, 'archivolt', 0.16, 0.08, d);
      g.m('soot'); g.reveal(pts, d, 0.08, { aoIn: 0.5 }); g.fill(pts, 0.08);
      g.m(mat); g.bmm(-w / 2 - 0.1, h, 0, w / 2 + 0.1, h + 0.12, d + 0.12, 0.025); g.mould(-w / 2, w / 2, h - 0.14, 'ovolo', 0.08, 0.14, d);
      for (const s of [-1, 1]) g.bmm(s * (w / 2 - 0.12) - 0.1, 0, d - 0.02, s * (w / 2 - 0.12) + 0.1, h - 0.14, d + 0.08, 0.02);
      g.m('flags_dark').bmm(-w / 2 - 0.1, 0, 0, w / 2 + 0.1, 0.05, d + 0.55, 0.015);
      if (top > h + 0.3 && o.breast !== false) { g.m(o.breastMat || R.style.wall).c(o.breastMat ? [1, 1, 1] : R.style.tint); g.bx(-w / 2 + 0.15, h + 0.12, 0, w / 2 - 0.15, top, d - 0.2, 'yYz'); g.c(1); }
      // dogs and logs
      g.m('iron'); for (const s of [-1, 1]) { g.bx(s * ow * 0.25 - 0.02, 0.05, 0.15, s * ow * 0.25 + 0.02, 0.14, d - 0.1); g.cyl(s * ow * 0.25, 0.05, d - 0.1, 0.025, 0.02, 0.35, 6); g.ball(s * ow * 0.25, 0.42, d - 0.1, 0.04, 6); }
      g.m(o.cold ? 'black' : 'coals').ball(0, 0.06, d * 0.5, ow * 0.3, 10, 0.25, 1, 0.6);
      g.m('bark').c(0.5); g.rod([-ow * 0.3, 0.2, d * 0.45], [ow * 0.3, 0.22, d * 0.55], 0.07, 0.06, 7); g.rod([-ow * 0.25, 0.3, d * 0.6], [ow * 0.2, 0.26, d * 0.35], 0.06, 0.06, 7); g.rod([-ow * 0.1, 0.2, d * 0.3], [ow * 0.28, 0.34, d * 0.5], 0.055, 0.05, 7); g.c(1);
      if (o.over) o.over(g, w, h, d);
    });
    if (o.cold) return null;
    const fs = [R.sprite('fire', 0, 0.15, d * 0.5, ow * 0.36, oh * 0.62, { i: 1.1, min: 0.7, color: o.tint }), R.sprite('fire', ow * 0.12, 0.15, d * 0.42, ow * 0.22, oh * 0.45, { i: 0.8, min: 0.7, color: o.tint })];
    const l = R.light(0, 0.7, d + 0.5, { i: o.light || 26, r: o.r || 13, color: o.color || FIRE, flicker: 0.18, mode: 'fire', size: 0.5 });
    R.glow(0, 0.03, d + 1.0, 2.2, [0, 1, 0], o.color || FIRE, 0.12, { min: 0.7 });
    R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
    return l;
  });
}

// ------------------------------------------------------------------ composites
export const pickBook = (R) => R.rng.pick(BOOK_COLS);
/** A few loose items on a table top centred at (x,y,z) spanning w x d. */
export function clutter(R, x, y, z, w = 1.2, d = 0.6, kind = 'study', n = 4) {
  const r = R.rng, sets = { study: ['book', 'books', 'book_open', 'papers', 'inkwell', 'scroll', 'papers'], feast: ['plate', 'goblet', 'bread', 'jug', 'fruitbowl', 'tankard', 'cheese'], potion: ['flask', 'bottle', 'jar', 'mortar', 'scales', 'book_open'], tea: ['teapot', 'teacup', 'teacup', 'book'], magic: ['skull', 'crystal_ball', 'hourglass', 'tome', 'flask'] };
  const set = sets[kind] || sets.study, used = [];
  for (let i = 0; i < n; i++) {
    const px = x + (r() - 0.5) * w, pz = z + (r() - 0.5) * d, name = r.pick(set), yaw = r() * TAU;
    if (used.some((u) => Math.hypot(u[0] - px, u[1] - pz) < 0.28)) continue; used.push([px, pz]);
    const tint = name === 'book' || name === 'tome' ? r.pick(BOOK_COLS) : /flask|bottle|jar/.test(name) ? r.pick(POTION_COLS).map((v) => v * 0.6) : name === 'crystal_ball' ? [0.5, 0.6, 0.9] : name === 'jug' ? [0.7, 0.6, 0.5] : undefined;
    R.prop(name, px, y, pz, yaw, { tint });
  }
}
/** Table with chairs around. */
export function diningSet(R, x, z, yaw = 0, o = {}) {
  R.at(x, 0, z, yaw, () => {
    const long = o.long, L = long ? 4 : 2, D = long ? 1.1 : 0.95, n = long ? 4 : 2;
    R.prop(long ? 'table_long' : 'table', 0, 0, 0, 0);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const cx = (i - (n - 1) / 2) * 0.9; R.prop(o.chair || 'chair', cx + (R.rng() - 0.5) * 0.1, 0, s * (D / 2 + 0.3 + R.rng() * 0.15), (s > 0 ? PI : 0) + (R.rng() - 0.5) * 0.3, { tint: o.tint }); }
    clutter(R, 0, long ? 0.8 : 0.78, 0, L * 0.8, D * 0.6, o.kind || 'study', o.n ?? n * 2);
  });
}
/** Hanging banner/tapestry on a wall at local (x,y) with y = bottom. */
export function hanging(R, x, y, z, yaw, w, h, o = {}) {
  R.geo(() => R.g.in(x, y, z, yaw, () => {
    const g = R.g; g.m(o.rod || 'brass').rod([-w / 2 - 0.12, h + 0.03, 0.08], [w / 2 + 0.12, h + 0.03, 0.08], 0.02, 0.02, 6);
    for (const s of [-1, 1]) g.ball(s * (w / 2 + 0.14), h + 0.03, 0.08, 0.04, 6);
    g.m(o.mat || 'tapestry').c(o.tint || [1, 1, 1]);
    const fit = !o.mat || o.mat === 'tapestry' || o.mat === 'rug';
    g.wind(o.sway ?? 0.15);
    g.surf(10, 6, (u, v) => [(u - 0.5) * w, v * h + (o.point ? (1 - v) * Math.abs(u - 0.5) * w * 0.6 : 0), 0.08 + Math.sin(u * 18) * 0.012 * (1.2 - v)], { facing: [0, 0, 1], uv: fit ? (u, v) => [u, v] : (u, v) => [u * w, v * h], twoSided: !!o.twoSided });
    g.wind(0); g.c(1);
  }));
}
/** Curtains either side of a window (R.windows entry). */
export function curtains(R, win, o = {}) {
  const tint = o.tint || [0.4, 0.08, 0.06], cw = o.w || Math.max(0.45, win.w * 0.3), top = Math.min(win.top + 0.3, R.h - 0.2), bot = o.short ? win.sill - 0.1 : 0.03;
  R.geo(() => R.g.in(win.x, 0, win.z, win.yaw, () => {
    const g = R.g, hw = win.w / 2 + 0.15;
    g.m('brass').rod([-hw - cw, top, 0.16], [hw + cw, top, 0.16], 0.02, 0.02, 6);
    g.m(o.mat || 'velvet').c(tint);
    for (const s of [-1, 1]) { const a = s < 0 ? -hw - cw * 0.8 : hw - cw * 0.3, b = a + cw * 1.1; g.drape(a, b, bot, top, 0.16, { amp: 0.05, gather: o.tie === false ? null : (v) => 0.55 + 0.45 * Math.min(1, Math.abs(v - 0.38) * 2.2), anchor: s < 0 ? 0 : 1 }); }
    if (o.valance !== false) g.drape(-hw - cw, hw + cw, top - 0.35, top + 0.08, 0.24, { amp: 0.03, nv: 1 });
    g.c(1);
  }));
}
/** Framed picture (non-living) on a wall; (x,y,z) centre. */
export function picture(R, x, y, z, yaw, w = 1, h = 0.8, o = {}) {
  R.geo(() => R.d.in(x, y, z, yaw, () => {
    const g = R.d, f = 0.07; g.m(o.frame || 'gold').c(0.8);
    g.bb(0, h / 2 + f / 2, 0.03, w + 2 * f, f, 0.06, 0.015); g.bb(0, -h / 2 - f / 2, 0.03, w + 2 * f, f, 0.06, 0.015); g.bb(-w / 2 - f / 2, 0, 0.03, f, h, 0.06, 0.015); g.bb(w / 2 + f / 2, 0, 0.03, f, h, 0.06, 0.015);
    g.m(o.mat || 'chart').c(o.tint || [1, 1, 1]).fitV(-w / 2, -h / 2, w / 2, h / 2, 0.02); g.c(1);
  }));
}
/** Cobwebs in the upper corners of a rectangular room. */
export function cobwebs(R, n = 4, size = 0.9) {
  if (R.dry || !R.rect) return;
  const cs = [[R.x0, R.z0, 1, 1], [R.x1, R.z0, -1, 1], [R.x1, R.z1, -1, -1], [R.x0, R.z1, 1, -1]];
  for (let i = 0; i < n; i++) { const [x, z, a, b] = cs[(i + (R.seed & 3)) % 4], y = Math.min(R.h, R.cell.ceil.ys < R.h ? R.cell.ceil.ys : R.h) - 0.05; R.fx.web([x + a * 0.02, y, z + b * 0.02], [a, 0, 0], [0, -1, 0], size * (0.7 + 0.5 * R.g.R())); R.fx.web([x + a * 0.02, y, z + b * 0.02], [0, 0, b], [a * 0.7, -0.7, 0], size * 0.8); }
}
/** Bubbling cauldron with glow and fumes. */
export function cauldron(R, x, y, z, o = {}) {
  const s = o.s || 1, col = o.color || R.rng.pick(POTION_COLS);
  R.prop('cauldron', x, y, z, R.rng() * 6, { s });
  R.geo(() => R.d.m('liquid').c(col).disc(x, y + 0.44 * s, z, 0.215 * s, 14).c(1));
  if (o.fumes !== false) R.sprite('wisp', x, y + 0.45 * s, z, 0.3 * s, 1.3 * s, { color: col, i: 0.35, a: 0.8, always: true });
  if (o.light) R.light(x, y + 0.9 * s, z, { i: o.light === true ? 4 : o.light, r: o.r || 5, color: col, mode: 'always', flicker: 0.15 });
  if (o.fire) R.sprite('fire', x, y, z, 0.2 * s, 0.25 * s, { always: true, i: 0.8 });
}
