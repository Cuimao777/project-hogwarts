// Built-in decoration: rugs, wall hangings, boards, hearths, shelving runs, practical lights.
import { TAU, clamp, lerp, curve, fireplace, CANDLES3, CANDELABRA, flameAt } from '../../lib.js';
import { Frame, box, hit, PI, HP, TOP } from './space.js';
import { ct, mul, mix, grey, CLOTH, BREWS, CANDLE, WARM } from './mats.js';
import { X, both, stroke, poly, circle, star, diamond, hdiamond, hring, vband, vdisc, hfit, frame, painting, stack, blob, cached } from './model.js';
import { STUBS } from './kit_theme.js';

const wood = (g, C, k = 1, m = 'filler_wood') => g.m(m).c(mul(C.wood, k));
const wood2 = (g, C, k = 1, m = 'filler_wood') => g.m(m).c(mul(C.wood2, k));
const cloth = (g, alb, m = 'filler_cloth') => g.m(m).c(ct(alb));
export { wood, wood2, cloth };

// ------------------------------------------------------------------ rugs
function rugOk(C, b) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const lx = i * b.hw, lz = j * b.hd, x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c; if (C.inside(x, z) < 0.15) return false; if (C.obs.length) for (const o of C.obs) if (!o.col && C.obsD(x, z) < 0.2) return false; }
  for (const o of C.obs) if (!o.col && Math.hypot(o.x - b.x, o.z - b.z) < o.R + Math.min(b.hw, b.hd)) return false;
  for (const r of C.rugs) if (hit(b, r, 0.1)) return false;
  return true;
}
/** Lay a rug, shrinking until it fits. */
export function rug(C, x, z, w, d, yaw = 0, o = {}) {
  let b = null;
  for (let k = 0; k < 4; k++) { const q = box(x, z, w, d, yaw); if (rugOk(C, q)) { b = q; break; } w *= 0.85; d *= 0.85; if (Math.min(w, d) < 1) return false; }
  if (!b) return false;
  C.rugs.push(b);
  let style = o.style ?? (C.chance(0.25) ? C.pick(['persian', 'carpet', 'carpet', 'kilim', 'border', 'lattice']) : C.plan.rug);
  if (style === 'persian' && !C.pal.red && !o.style) style = 'carpet';
  const fade = o.fade ?? (C.plan.worn ? 0.55 : 0);
  const tone = (c, k) => grey(mul(c, k), Math.min(0.9, 0.3 + fade));
  const A = tone(o.a || C.pal.a, 0.7), Bc = tone(mix(o.b || C.pal.b, o.a || C.pal.a, 0.35), 0.7), Cc = tone(mix(C.pal.c, A, 0.55), 0.8), Dk = mul(A, 0.5);
  const seed = C.r();
  const F = new Frame(x, z, w > d ? yaw + HP : yaw), hw = Math.min(w, d) / 2, hd = Math.max(w, d) / 2;
  const carpet = C.pal.carpet;
  C.geo(F, (g) => {
    const y = 0.012, R4 = (a, c, e, f, l, col, m = 'filler_weave') => { cloth(g, col, m); g.hrect(a, c, e, f, y + l * 0.0015); };
    if (style === 'persian' || style === 'carpet') {
      if (style === 'persian') g.m('rug').c(fade ? mul(C.pal.rug, 0.6) : mul(C.pal.rug, 0.9)); else g.m(carpet).c(fade ? 0.75 : 1);
      const n = Math.max(1, Math.round(hd / hw / 1.6));
      for (let i = 0; i < n; i++) hfit(g, 0, y, -hd + ((i + 0.5) * 2 * hd) / n, hw * 2, (hd * 2) / n);
    } else {
      const bw = clamp(hw * 0.18, 0.14, 0.42);
      R4(-hw, -hd, hw, hd, 0, Dk);
      R4(-hw + bw * 0.2, -hd + bw * 0.2, hw - bw * 0.2, hd - bw * 0.2, 1, Bc);
      R4(-hw + bw * 0.3, -hd + bw * 0.3, hw - bw * 0.3, hd - bw * 0.3, 2, mul(Dk, 1.2), 'filler_damask');
      const iw = hw - bw, id = hd - bw;
      R4(-iw - bw * 0.12, -id - bw * 0.12, iw + bw * 0.12, id + bw * 0.12, 3, Bc);
      R4(-iw, -id, iw, id, 4, A, style === 'kilim' ? 'filler_weave' : 'filler_damask');
      const yy = y + 0.008;
      // border motifs
      cloth(g, mix(Bc, Dk, 0.4), 'filler_weave');
      const mb = hw - bw * 0.6, md = hd - bw * 0.6, s = bw * 0.2;
      for (let t = -md + s * 2; t < md - s; t += s * 3.2) both((k) => hdiamond(g, k * mb, y + 0.0045, t, s, s * 1.2));
      for (let t = -mb + s * 3; t < mb - s * 2; t += s * 3.2) both((k) => hdiamond(g, t, y + 0.0045, k * md, s * 1.2, s));
      if (style === 'kilim') {
        const n = Math.max(2, Math.round(id / iw) + 1), st = (id * 2) / n;
        for (let i = 0; i < n; i++) {
          const cz = -id + (i + 0.5) * st, rz = st * 0.46, rx = Math.min(iw * 0.85, rz * 1.6);
          [[1, Bc], [0.78, Dk], [0.6, A], [0.4, Cc], [0.2, Dk]].forEach(([k, c], l) => { cloth(g, c, 'filler_weave'); hdiamond(g, 0, yy + l * 0.0012, cz, rx * k, rz * k); });
          cloth(g, Bc, 'filler_weave'); both((k) => { hdiamond(g, k * iw * 0.8, yy, cz - st / 2 + 0.001 + (i ? 0 : st * 0.2), iw * 0.12, rz * 0.35); });
        }
      } else if (style === 'stripe') {
        const n = Math.floor((id * 2) / 0.16);
        for (let i = 0; i < n; i++) { const z0 = -id + (i * id * 2) / n, k = (i + ((seed * 7) | 0)) % 7; if (k % 2) continue; R4(-iw, z0, iw, z0 + ((id * 2) / n) * (k === 0 ? 1 : 0.45), 5, k === 0 ? Bc : k === 4 ? Cc : Dk); }
      } else if (style === 'lattice') {
        const nx = Math.max(3, Math.round((iw * 2) / 0.36)), nz = Math.max(3, Math.round((id * 2) / 0.36)), sx = (iw * 2) / nx, sz = (id * 2) / nz;
        cloth(g, mix(A, Bc, 0.6), 'filler_weave'); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) hdiamond(g, -iw + (i + 0.5) * sx, yy, -id + (j + 0.5) * sz, sx * 0.4, sz * 0.4);
        cloth(g, Dk, 'filler_weave'); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) hdiamond(g, -iw + (i + 0.5) * sx, yy + 0.0015, -id + (j + 0.5) * sz, sx * 0.18, sz * 0.18);
      } else {
        const r = Math.min(iw, id) * 0.6;
        cloth(g, Bc, 'filler_weave'); hdiamond(g, 0, yy, 0, r, r * 1.35); cloth(g, Dk, 'filler_damask'); hdiamond(g, 0, yy + 0.0015, 0, r * 0.9, r * 1.22);
        cloth(g, A, 'filler_damask'); hdiamond(g, 0, yy + 0.003, 0, r * 0.55, r * 0.75); cloth(g, Cc, 'filler_weave'); hring(g, 0, yy + 0.0045, 0, r * 0.22, r * 0.28, 16);
        cloth(g, Dk, 'filler_damask'); for (const i of [-1, 1]) for (const j of [-1, 1]) g.face([i * iw, yy, j * id], [i * (iw - r * 0.8), yy, j * id], [i * iw, yy, j * (id - r * 0.8)], null, [0, 1, 0]);
      }
    }
    if (style !== 'border') { cloth(g, mul(CLOTH.cream, 0.55), 'filler_weave'); both((s) => g.hrect(-hw + 0.03, s > 0 ? hd : -hd - 0.06, hw - 0.03, s > 0 ? hd + 0.06 : -hd, y - 0.004)); }
  }, 120);
  return true;
}
/** Cover the largest bare stretches of floor, walking routes included. */
export function carpet(C, n = 2, max = 5.5) {
  const grid = C.grid(); if (!grid.length) return 0;
  let k = 0;
  for (let i = 0; i < n; i++) {
    let best = null, br = 1.1;
    for (let j = 0; j < grid.length; j += grid.length > 300 ? 2 : 1) {
      const q = grid[j]; let r = q.ins; if (r <= br) continue;
      for (const b of C.rugs) { const dx = q.x - b.x, dz = q.z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.hw, lz = Math.abs(dx * b.s + dz * b.c) - b.hd; r = Math.min(r, Math.hypot(Math.max(lx, 0), Math.max(lz, 0))); if (r <= br) break; }
      if (r > br) { br = r; best = q; }
    }
    if (!best) break;
    const s = Math.min(max, 4.6, br * 1.7), style = C.pal.red ? 'persian' : 'carpet';
    if (rug(C, best.x, best.z, s, s * 0.72, C.w >= C.dp ? 0 : HP, { style }) || rug(C, best.x, best.z, s * 0.72, s, C.w >= C.dp ? 0 : HP, { style })) k++; else break;
  }
  return k;
}
export const rugIn = (C, F, lx, lz, w, d, o) => rug(C, F.X(lx, lz), F.Z(lx, lz), w, d, F.yaw, o);

export function roundRug(C, x, z, r, o = {}) {
  for (let k = 0; k < 4 && !rugOk(C, box(x, z, r * 1.6, r * 1.6, 0)); k++) r *= 0.85;
  if (r < 0.7 || !rugOk(C, box(x, z, r * 1.6, r * 1.6, 0))) return false;
  C.rugs.push(box(x, z, r * 1.6, r * 1.6, 0));
  const fade = C.plan.worn ? 0.5 : 0, tone = (c, k) => grey(mul(c, k), 0.3 + fade);
  const A = tone(o.a || C.pal.a, 0.7), Bc = tone(mix(o.b || C.pal.b, o.a || C.pal.a, 0.4), 0.72), Cc = tone(mix(C.pal.c, A, 0.55), 0.8), Dk = mul(A, 0.5);
  const n = C.pick([12, 16, 20]), kind = o.kind || C.pick(['star', 'rings', 'braid']);
  C.raw((g) => {
    const y = 0.012, seg = r > 2.5 ? 40 : 28;
    cloth(g, Dk, 'filler_weave'); g.disc(x, y, z, r, seg);
    cloth(g, Bc, 'filler_weave'); hring(g, x, y + 0.0015, z, r * 0.95, r * 0.97, seg);
    cloth(g, A, 'filler_damask'); g.disc(x, y + 0.002, z, r * 0.84, seg);
    cloth(g, Bc, 'filler_weave'); hring(g, x, y + 0.003, z, r * 0.83, r * 0.85, seg);
    const m = Math.round(r * 14);
    for (let i = 0; i < m; i++) { const a = (i / m) * TAU; g.in(x + Math.cos(a) * r * 0.9, 0, z + Math.sin(a) * r * 0.9, -a, () => hdiamond(g, 0, y + 0.002, 0, r * 0.035, r * 0.12)); }
    if (kind === 'braid') { for (let i = 1; i < 9; i++) { cloth(g, [A, Bc, mix(A, Cc, 0.5), Dk][i % 4], 'filler_weave'); hring(g, x, y + 0.004, z, r * (i * 0.09 - 0.04), r * i * 0.09, 24); } return; }
    cloth(g, mix(A, Bc, 0.6), 'filler_weave'); hring(g, x, y + 0.004, z, r * 0.72, r * 0.74, seg);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, d = PI / n, L = kind === 'star' ? (i % 2 ? 0.48 : 0.68) * r : 0.6 * r;
      cloth(g, i % 2 ? Dk : mix(A, Bc, 0.7), 'filler_weave');
      g.face([x + Math.cos(a - d) * r * 0.2, y + 0.005, z + Math.sin(a - d) * r * 0.2], [x + Math.cos(a) * L, y + 0.005, z + Math.sin(a) * L], [x + Math.cos(a + d) * r * 0.2, y + 0.005, z + Math.sin(a + d) * r * 0.2], [x, y + 0.005, z], [0, 1, 0]);
    }
    cloth(g, Dk, 'filler_weave'); g.disc(x, y + 0.006, z, r * 0.2, 16); cloth(g, Cc, 'filler_weave'); g.disc(x, y + 0.007, z, r * 0.1, 12);
  }, 500);
  return true;
}

// ------------------------------------------------------------------ practical lights
/** Candles on a surface. Registers a light candidate. */
export function candles(C, x, y, z, o = {}) {
  const R = C.R, kind = o.kind || (C.chance(0.6) ? 'three' : 'one');
  let fs;
  const so = { min: o.min };
  if (kind === 'one') { C.item('candlestick', x, y, z, 0); fs = [flameAt(R, x, y + 0.34, z, so)]; }
  else if (kind === 'bare') { C.item('candle', x, y, z, 0); fs = [flameAt(R, x, y + 0.18, z, so)]; }
  else if (kind === 'candelabra') { const yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw); C.item('candelabra', x, y, z, yaw); fs = CANDELABRA.map(([a, h]) => flameAt(R, x + a * c, y + h, z - a * s, so)); }
  else if (kind === 'stubs') { C.item('f_stubs', x, y, z, 0); fs = STUBS.slice(0, 4).map(([a, b, h]) => flameAt(R, x + a, y + h, z + b, { min: o.min, i: 0.6 })); }
  else { const yaw = C.r() * TAU, c = Math.cos(yaw), s = Math.sin(yaw); C.item('candles3', x, y, z, yaw); fs = CANDLES3.map(([a, b, h]) => flameAt(R, x + a * c + b * s, y + h, z - a * s + b * c, so)); }
  const it = C.nFlame < 5 || o.force ? R.flame(fs, { lit: o.lit }) : null;
  if (it) C.nFlame++;
  const li = o.i || (kind === 'candelabra' ? 7 : 4.5);
  if (o.light !== false) C.lamps.push({ x, y: y + 0.6 + Math.max(0, li - 5) * 0.08, z, i: li, r: o.r || 5.5, color: o.color || CANDLE, pri: o.pri ?? 1, item: it, fl: 0.12, min: o.min });
  return fs;
}
export const candlesIn = (C, F, lx, y, lz, o) => candles(C, F.X(lx, lz), y, F.Z(lx, lz), o);
export function lamp(C, x, y, z, o = {}) {
  C.item(o.kind || C.plan.lamp || 'f_lamp', x, y, z, o.yaw ?? 0);
  C.lamps.push({ x, y: y + 0.5, z, i: o.i || 6, r: o.r || 6, color: o.color || [1, 0.66, 0.36], pri: o.pri ?? 1, fl: 0.02 });
}
export const lampIn = (C, F, lx, y, lz, o = {}) => lamp(C, F.X(lx, lz), y, F.Z(lx, lz), { yaw: F.yaw, ...o });
export function lantern(C, x, y, z, o = {}) {
  C.item('lantern', x, y, z, 0, { s: o.s || 1 });
  C.R.sprite('halo', x, y + 0.15, z, 0.45, 0.45, { i: 0.2, color: WARM, min: o.min });
  C.lamps.push({ x, y: y + 0.9, z, i: (o.i || 8) * 0.85, r: o.r || 7, color: o.color || WARM, pri: o.pri ?? 1, fl: 0.06, min: o.min });
}
/** Standing light. */
export function standLight(C, x, z, o = {}) {
  const kind = o.kind || C.plan.stand || 'f_torchere';
  if (!o.force && !C.fits(x, z, 0.45, 0.45, 0, { h: 1.7, gap: 0.05 })) return false;
  C.prop(kind, x, z, 0);
  let it = null;
  if (kind === 'f_torchere') { const fs = [0, 1, 2, 3].map((i) => flameAt(C.R, x + Math.cos(i * HP) * 0.2, 1.7, z + Math.sin(i * HP) * 0.2, { w: 0.028, h: 0.085 })); if (C.nFlame < 6) { it = C.R.flame(fs); C.nFlame++; } }
  C.lamps.push({ x, y: 1.95, z, i: o.i || 10, r: o.r || 7.5, color: CANDLE, pri: o.pri ?? 1.5, item: it, fl: kind === 'f_torchere' ? 0.1 : 0.02 });
  return true;
}
export function glowAt(C, x, y, z, color, o = {}) { C.lamps.push({ x, y, z, i: o.i || 5, r: o.r || 5, color, pri: o.pri ?? 1.2, fl: o.fl ?? 0.1, mode: o.mode || 'always' }); }

/** Bubbling cauldron. */
export function brew(C, x, y, z, o = {}) {
  const col = o.color || C.brew || C.pick(BREWS), big = !!o.big, s = o.s || 1;
  if (y > 0.05) C.item('f_cauldron', x, y, z, 0, { t: col, s: s * 0.75 }); else C.prop(big ? 'f_bigcaul' : 'f_cauldron', x, z, 0, { t: col, s });
  const h = big ? 1.0 : y > 0.05 ? 0.37 * s : 0.5 * s, k = big ? 2 : s;
  if (o.fumes !== false && C.R.rec.sprites.length < 120) C.R.sprite('wisp', x, y + h, z, 0.28 * k, 1.1 * k, { color: mix(col, [0.8, 0.8, 0.8], 0.3), i: 0.22, a: 0.7, always: true });
  if (o.light) glowAt(C, x, y + h + 0.6, z, mix(col, [1, 0.8, 0.6], 0.45), { i: (o.light === true ? 5 : o.light) * 0.6, r: big ? 6 : 4, pri: o.pri ?? 1.3 });
}

// ------------------------------------------------------------------ clutter
export const SETS = {
  study: ['f_c_study', 'f_c_study2', 'f_c_study3', 'f_c_books', 'f_c_scrolls'],
  scholar: ['f_c_study', 'f_c_study2', 'f_c_books', 'f_c_scrolls', 'f_c_magic'],
  potion: ['f_c_potion', 'f_c_potion2', 'f_c_potion', 'f_c_study3'],
  craft: ['f_c_tools', 'f_c_gear', 'f_c_tools'],
  meal: ['f_c_meal', 'f_c_meal', 'f_c_tea'],
  tea: ['f_c_tea', 'f_c_books', 'f_c_flowers'],
  map: ['f_c_map', 'f_c_map', 'f_c_scrolls', 'f_c_study3'],
  herb: ['f_c_pots', 'f_c_herb', 'f_c_herb', 'f_bloom', 'f_cactus', 'f_sprig'],
  art: ['f_c_art', 'f_c_art', 'f_c_study3'],
  magic: ['f_c_magic', 'f_c_study2', 'f_c_books', 'f_orrery'],
  office: ['f_c_study2', 'f_c_coins', 'f_c_scrolls', 'f_c_study'],
  home: ['f_c_flowers', 'f_c_books', 'f_c_tea', 'f_sprig'],
  astro: ['f_c_map', 'f_orrery', 'f_c_study3', 'f_c_scrolls'],
  none: [],
};
/**
 * Dress a table top in frame F. Reserves one spot for an interactable and optionally a light.
 * o: {n, light:'candle'|'lamp'|false, pri, fill}
 */
export function dress(C, F, w, d, y, set = 'study', o = {}) {
  const list = Array.isArray(set) ? set : SETS[set] || SETS.study;
  const nx = Math.max(1, Math.floor(w / 0.72)), nz = Math.max(1, Math.floor(d / 0.55));
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cells.push([-w / 2 + ((i + 0.5) * w) / nx, -d / 2 + ((j + 0.5) * d) / nz]);
  const order = C.shuffle(cells);
  let k = 0;
  if (o.light && order.length) {
    let c = order[k++];
    if (o.lightAt === 'mid') { c = [0, 0]; }
    else if (o.lightAt) c = o.lightAt;
    if (o.lightAt) k--;
    const [lx, lz] = c;
    if (o.light === 'lamp') lampIn(C, F, lx, y, lz, { pri: o.pri, kind: o.lampKind });
    else if (o.light === 'lantern') lantern(C, F.X(lx, lz), y, F.Z(lx, lz), { pri: o.pri });
    else candlesIn(C, F, lx, y, lz, { pri: o.pri, kind: o.light === 'candle' ? undefined : o.light, yaw: F.yaw, light: o.lit });
    if (o.lightAt) for (let i = order.length - 1; i >= 0; i--) if (Math.hypot(order[i][0] - lx, order[i][1] - lz) < 0.4) order.splice(i, 1);
  }
  if (k < order.length && o.keep !== false) { const c = order[k++]; C.topIn(F, c[0], y, c[1]); }
  const fill = o.fill ?? 0.5 + C.mess * 0.5;
  let n = o.n ?? Math.max(1, Math.round(cells.length * fill));
  if (!list.length) return;
  for (; k < order.length && n > 0; k++, n--) {
    if (!C.rich()) break;
    const c = order[k], name = C.pick(list), jx = Math.max(0, (w / nx - 0.7) / 2), jz = Math.max(0, (d / nz - 0.45) / 2);
    C.on(F, name, c[0] + C.jit(jx + 0.03), y, c[1] + C.jit(jz + 0.03), (C.chance(0.5) ? 0 : PI) + C.jit(0.25));
  }
}
/** Dress the top of a placed wall prop. */
export function dressTop(C, G, set = 'home', o = {}) {
  if (!G) return G;
  const y = o.y ?? G.topY; if (!y) return G;
  dress(C, G, G.w - 0.15, Math.min(G.d, 0.6), y, set, { n: 1 + (C.chance(0.5) ? 1 : 0), ...o });
  return G;
}
/** Wall prop plus dressing on its top. */
export function side(C, name, set, o = {}) {
  const G = C.wprop(name, o); if (!G) return null;
  const y = TOP.get(name);
  if (y && y < 1.8) { G.topY = y; dressTop(C, G, set, o.d || {}); }
  return G;
}

// ------------------------------------------------------------------ wall decoration
function emblem(g, kind, x, y, z, r) {
  switch (kind) {
    case 0: star(g, x, y, z, r, 8, 0.5); break;
    case 1: vband(g, x, y, z, r * 0.7, r * 0.9, 16); star(g, x, y, z, r * 0.55, 5, 0.45); break;
    case 2: for (let i = 0; i < 3; i++) { const yy = y + (i - 1) * r * 0.55; stroke(g, x - r * 0.8, yy - r * 0.3, x, yy + r * 0.3, r * 0.22, z); stroke(g, x, yy + r * 0.3, x + r * 0.8, yy - r * 0.3, r * 0.22, z); } break;
    case 3: diamond(g, x, y, z, r * 0.6, r); both((s) => diamond(g, x + s * r * 0.75, y, z, r * 0.2, r * 0.35)); break;
    case 4: vdisc(g, x, y, z, r * 0.45, 12); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stroke(g, x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.12, z); } break;
    case 5: for (let i = -1; i <= 1; i++) diamond(g, x + i * r * 0.6, y + (i ? -r * 0.3 : r * 0.35), z, r * 0.28, r * 0.4); break;
    default: vband(g, x, y, z, r * 0.55, r * 0.9, 12, 0.6, 4.6); star(g, x + r * 0.35, y + r * 0.2, z, r * 0.3, 5);
  }
}
/** Heraldic banner hanging from y+h. */
export function banner(C, F, y, w, h, o = {}) {
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  let A = grey(o.a || C.pal.a, 0.15); if (lum(A) > 0.16) A = mul(A, 0.16 / lum(A));
  const Bc = mul(o.b || (C.pal.b[0] + C.pal.b[1] > 0.3 && lum(C.pal.b) > lum(A) * 1.8 ? C.pal.b : CLOTH.ochre), 0.85), em = o.em ?? C.plan.emblem;
  const tail = o.tail ?? (C.plan.tail === 2 && !C.plan.worn ? 0 : C.plan.tail);
  const z = o.z ?? 0.12, two = !!o.two;
  C.geo(F, (g) => {
    g.m('filler_iron').c(1); g.rod([-w / 2 - 0.1, y + h + 0.03, z], [w / 2 + 0.1, y + h + 0.03, z], 0.02, 0.02, 5);
    if (!two) both((s) => X(g, s * (w / 2 - 0.05), y + h + 0.03, z / 2, 0.03, 0.03, z));
    const drop = Math.min(w * 0.35, h * 0.25);
    const hem = (u) => (tail === 0 ? Math.abs(u - 0.5) * 2 * drop : tail === 1 ? (0.5 - Math.abs(u - 0.5)) * 2 * drop : tail === 2 ? Math.abs(((u * 3 + 1e-6) % 1) - 0.5) * drop * 0.8 : 0);
    const nu = tail === 2 ? 12 : 6;
    cloth(g, A, 'filler_weave');
    g.surf(nu, 1, (u, v) => [(u - 0.5) * w, y + (v ? h : hem(u)), z], { facing: [0, 0, 1], twoSided: two, su: w, sv: h });
    const face = () => {
      cloth(g, Bc, 'filler_weave');
      const e = w * 0.07, t = w * 0.045, top = y + h - 0.06;
      // border that follows the hem
      const at = (u) => y + hem(u) + e;
      for (let i = 0; i < nu; i++) {
        const u0 = lerp(0.07, 0.93, i / nu), u1 = lerp(0.07, 0.93, (i + 1) / nu), x0 = (u0 - 0.5) * w, x1 = (u1 - 0.5) * w;
        g.face([x0, at(u0), 0.006], [x1, at(u1), 0.006], [x1, at(u1) + t, 0.006], [x0, at(u0) + t, 0.006], [0, 0, 1]);
      }
      g.vrect(-w * 0.43, at(0.07), -w * 0.43 + t, top, 0.007); g.vrect(w * 0.43 - t, at(0.93), w * 0.43, top, 0.007);
      g.vrect(-w * 0.43, top - t, w * 0.43, top, 0.007);
      const lo = y + drop + e, r = Math.min(w * 0.27, (top - lo) * 0.36);
      emblem(g, em, 0, lerp(lo, top, 0.55), 0.008, r);
    };
    g.in(0, 0, z, 0, face); if (two) g.in(0, 0, z, PI, face);
  }, two ? 160 : 100);
}
export function tapestry(C, F, y, w, h, o = {}) {
  const t = o.t || mix([1, 1, 1], C.pal.rug, 0.5), k = C.plan.worn ? 0.6 : 0.95;
  C.geo(F, (g) => {
    g.m('filler_brass').c(0.8); g.rod([-w / 2 - 0.12, y + h + 0.04, 0.1], [w / 2 + 0.12, y + h + 0.04, 0.1], 0.022, 0.022, 6);
    both((s) => { g.ball(s * (w / 2 + 0.14), y + h + 0.04, 0.1, 0.045, 6); X(g, s * w * 0.4, y + h + 0.04, 0.05, 0.03, 0.03, 0.1); });
    const z = 0.1;
    // hanging tabs
    cloth(g, mul(C.pal.a, 0.6), 'filler_weave');
    const tabs = Math.max(3, Math.round(w / 0.5));
    for (let i = 0; i < tabs; i++) { const x = -w / 2 + 0.08 + ((w - 0.16) * i) / (tabs - 1); g.vrect(x - 0.03, y + h - 0.02, x + 0.03, y + h + 0.065, z + 0.026); }
    if (!o.damask) {
      const ph = g.R() * 6, folds = Math.max(2, Math.round(w / 0.9));
      g.m('tapestry').c(mul(t, k));
      g.surf(folds * 4, 2, (u, v) => [(u - 0.5) * w, y + v * h, z + Math.sin(u * folds * TAU + ph) * 0.012 * (1.2 - v)], { facing: [0, 0, 1], uv: (u, v) => [u, v] });
      return;
    }
    // woven hanging: dark ground, a panel of patterned carpet and a bound edge
    const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    let A = C.pal.a; if (lum(A) > 0.14) A = mul(A, 0.14 / lum(A));
    const trim = mul(mix(CLOTH.ochre, C.pal.b, 0.3), 0.8), b = clamp(Math.min(w, h) * 0.09, 0.1, 0.22);
    cloth(g, mul(A, 0.55), 'filler_weave'); g.vrect(-w / 2, y, w / 2, y + h, z);
    cloth(g, trim, 'filler_weave'); g.vrect(-w / 2 + b * 0.3, y + b * 0.3, w / 2 - b * 0.3, y + h - b * 0.3, z + 0.004);
    cloth(g, mul(A, 0.8), 'filler_damask'); g.vrect(-w / 2 + b * 0.45, y + b * 0.45, w / 2 - b * 0.45, y + h - b * 0.45, z + 0.008);
    cloth(g, trim, 'filler_weave'); g.vrect(-w / 2 + b, y + b, w / 2 - b, y + h - b, z + 0.012);
    const iw = w - b * 2.3, ih = h - b * 2.3, x0 = -iw / 2, y0 = y + b * 1.15;
    g.m(C.pal.red ? 'rug' : C.pal.carpet).c(C.pal.red ? mul(C.pal.rug, 0.85 * k) : [k, k, k]);
    if (iw > ih) g.face([x0, y0, z + 0.016], [x0 + iw, y0, z + 0.016], [x0 + iw, y0 + ih, z + 0.016], [x0, y0 + ih, z + 0.016], [0, 0, 1], [[0, 0], [0, 1], [1, 1], [1, 0]]);
    else g.fitV(x0, y0, x0 + iw, y0 + ih, z + 0.016);
    // fringe
    cloth(g, mul(trim, 0.8), 'filler_weave'); g.vrect(-w / 2 + 0.02, y - 0.035, w / 2 - 0.02, y, z);
    for (let x = -w / 2 + 0.04; x < w / 2 - 0.04; x += 0.06) g.vrect(x, y - 0.1, x + 0.025, y - 0.035, z);
  }, 260);
}
const PAINTS = ['hills', 'sea', 'castle', 'still', 'figure', 'hills', 'castle', 'figure'];
/** Framed painting centred at height y. */
export function picture(C, F, y, w, h, o = {}) {
  const v = (C.r() * 8) | 0, fr = o.frame || C.plan.frame || 'filler_gilt';
  const qw = Math.round(w * 10) / 10, qh = Math.round(h * 10) / 10;
  C.geo(F, (g) => {
    const src = cached(`pic${v}_${o.kind || ''}_${qw}_${qh}_${fr}`, (q, R) => { q.m(fr).c(0.75); frame(q, qw, qh, clamp(qw * 0.08, 0.05, 0.12), 0.06); painting(q, qw, qh, 0.02, R, o.kind || PAINTS[v]); });
    g.in(o.x || 0, y, o.z ?? 0.03, o.tilt ? [0, 0, o.tilt] : 0, () => g.stamp(src, o.dim ? [o.dim, o.dim, o.dim] : [1, 1, 1]));
  }, 460);
}
/** Hanging chart or map on rollers. */
export function chart(C, F, y, w, h, o = {}) {
  const kind = o.kind || C.pick(['chart', 'chart', 'stars', 'land', 'land']);
  C.geo(F, (g, R) => {
    wood(g, C); for (const yy of [y, y + h]) g.rod([-w / 2 - 0.06, yy, 0.07], [w / 2 + 0.06, yy, 0.07], 0.03, 0.03, 6);
    g.m('rope'); stroke(g, -w * 0.3, y + h, 0, y + h + 0.3, 0.012, 0.06); stroke(g, w * 0.3, y + h, 0, y + h + 0.3, 0.012, 0.06);
    const z = 0.07;
    if (kind === 'chart') { g.m('filler_chart').c(0.8 + R() * 0.2); g.fitV(-w / 2, y, w / 2, y + h, z); }
    else if (kind === 'stars') {
      g.m('filler_navy').c(1); g.vrect(-w / 2, y, w / 2, y + h, z);
      g.m('filler_gilt').c(0.9); const r = Math.min(w, h) * 0.42, cy = y + h / 2;
      vband(g, 0, cy, z + 0.004, r, r + 0.015, 24); vband(g, 0, cy, z + 0.004, r * 0.6, r * 0.6 + 0.01, 20);
      let p = null; for (let i = 0; i < 16; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.95, q = [Math.cos(a) * d, cy + Math.sin(a) * d]; star(g, q[0], q[1], z + 0.006, 0.02 + R() * 0.03, 4, 0.35); if (p && i % 4) stroke(g, p[0], p[1], q[0], q[1], 0.006, z + 0.005); p = q; }
    } else if (kind === 'botanic') {
      g.m('filler_parch').c(1); g.vrect(-w / 2, y, w / 2, y + h, z);
      const n = Math.max(1, Math.round(w / 0.5));
      for (let i = 0; i < n; i++) { const cx = -w / 2 + ((i + 0.5) * w) / n; g.m('filler_matte').c(0.12, 0.2, 0.06); stroke(g, cx, y + h * 0.15, cx + 0.03, y + h * 0.8, 0.012, z + 0.004); for (let k = 0; k < 5; k++) { const s = k % 2 ? 1 : -1, yy = y + h * (0.25 + k * 0.1); g.face([cx, yy, z + 0.005], [cx + s * 0.08, yy + 0.01, z + 0.005], [cx + s * 0.14, yy + 0.09, z + 0.005], [cx + s * 0.05, yy + 0.07, z + 0.005], [0, 0, 1]); } g.c(R.pick([[0.6, 0.15, 0.1], [0.7, 0.5, 0.1], [0.3, 0.25, 0.5]])); star(g, cx + 0.03, y + h * 0.82, z + 0.006, 0.07, 6, 0.5); g.m('filler_ink').c(1); g.vrect(cx - 0.1, y + h * 0.07, cx + 0.1, y + h * 0.08, z + 0.004); }
    } else if (kind === 'music') {
      g.m('filler_parch').c(1); g.vrect(-w / 2, y, w / 2, y + h, z); g.m('filler_ink');
      for (let s = 0; s < 3; s++) { const y0 = y + h * (0.18 + s * 0.28); for (let l = 0; l < 5; l++) g.vrect(-w * 0.44, y0 + l * 0.035, w * 0.44, y0 + l * 0.035 + 0.006, z + 0.004); for (let k = 0; k < 9; k++) { const nx = -w * 0.38 + (k * w * 0.8) / 9, ny = y0 + ((R() * 8) | 0) * 0.018; diamond(g, nx, ny, z + 0.006, 0.022, 0.016); g.vrect(nx + 0.014, ny, nx + 0.022, ny + 0.1, z + 0.006); } }
    } else {
      g.m('filler_parch').c(0.95); g.vrect(-w / 2, y, w / 2, y + h, z);
      g.m('filler_matte').c(0.3, 0.36, 0.34); g.vrect(-w / 2 + 0.06, y + 0.06, w / 2 - 0.06, y + h - 0.06, z + 0.003);
      for (let i = 0; i < 3; i++) {
        const cx = (R() - 0.5) * w * 0.55, cy = y + h * (0.3 + R() * 0.4), r = Math.min(w, h) * (0.14 + R() * 0.12), p = blob(r, R, 14, 1.3, 0.9, 0.45).map(([a, b]) => [clamp(cx + a, -w / 2 + 0.07, w / 2 - 0.07), clamp(cy + b, y + 0.07, y + h - 0.07)]);
        g.m('filler_matte').c(R.pick([[0.5, 0.42, 0.26], [0.4, 0.42, 0.24], [0.52, 0.36, 0.24]]));
        for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; g.face([cx, cy, z + 0.006 + i * 0.001], [a[0], a[1], z + 0.006 + i * 0.001], [b[0], b[1], z + 0.006 + i * 0.001], null, [0, 0, 1]); }
        g.m('filler_ink').c(1); poly(g, [...p, p[0]], 0.01, z + 0.011);
      }
      g.m('filler_ink').c(1); for (let i = 1; i < 6; i++) g.vrect(-w / 2 + (i * w) / 6, y + 0.06, -w / 2 + (i * w) / 6 + 0.004, y + h - 0.06, z + 0.0045); for (let i = 1; i < 4; i++) g.vrect(-w / 2 + 0.06, y + (i * h) / 4, w / 2 - 0.06, y + (i * h) / 4 + 0.004, z + 0.0045);
      g.m('wool_red'); star(g, w * 0.36, y + h * 0.2, z + 0.013, 0.1, 4, 0.3);
    }
  }, 250);
}
/** Notice board with pinned papers. */
export function notices(C, F, y, w = 1.4, h = 1.0) {
  C.geo(F, (g, R) => {
    g.in(0, y + h / 2, 0.02, 0, () => {
      wood(g, C); frame(g, w, h, 0.06, 0.05); cloth(g, mul(C.pal.a, 0.7)); g.vrect(-w / 2, -h / 2, w / 2, h / 2, 0.02);
      const n = Math.round(w * h * 7);
      for (let i = 0; i < n; i++) { const pw = 0.16 + R() * 0.14, ph = pw * 1.3, px = (R() - 0.5) * (w - pw - 0.05), py = (R() - 0.5) * (h - ph - 0.05); g.in(px, py, 0.025 + i * 0.0015, [0, 0, (R() - 0.5) * 0.3], () => { g.m(i % 4 ? 'filler_paper' : 'filler_parch').c(0.75 + R() * 0.25); g.fitV(-pw / 2, -ph / 2, pw / 2, ph / 2, 0, 0.5); }); }
    });
  }, 260);
}
/** Wall-mounted blackboard with chalk work. */
export function blackboard(C, F, w, h = 1.4, y = 1.0, o = {}) {
  const kind = o.kind || C.pick(['text', 'geo', 'music', 'grid', 'orbit', 'text']);
  C.geo(F, (g, R) => {
    wood(g, C); g.bmm(-w / 2 - 0.08, y - 0.08, 0, w / 2 + 0.08, y + h + 0.08, 0.07, 0.015);
    g.bmm(-w / 2 - 0.1, y - 0.12, 0, w / 2 + 0.1, y - 0.07, 0.18, 0.01);
    if (o.crest !== false) { g.bmm(-w / 2 - 0.16, y + h + 0.08, 0, w / 2 + 0.16, y + h + 0.18, 0.14, 0.02); }
    const z = 0.074, n = Math.max(1, Math.round(w / (h * 2)));
    if (kind === 'text') { g.m('board').c(1); for (let i = 0; i < n; i++) { const a = -w / 2 + (i * w) / n, b = a + w / n; if (i % 2) g.face([a, y, z], [b, y, z], [b, y + h, z], [a, y + h, z], [0, 0, 1], [[1, 0], [0, 0], [0, 1], [1, 1]]); else g.fitV(a, y, b, y + h, z); } }
    else {
      g.m('filler_slate').c(1); g.vrect(-w / 2, y, w / 2, y + h, z);
      g.m('filler_chalk').c(0.75); const zz = z + 0.004, lw = 0.012;
      // lines of script on the left third
      const tx = -w / 2 + 0.15, tw = w * 0.3;
      for (let l = 0; l < 7; l++) { let x = tx; const yy = y + h - 0.2 - l * 0.16, e = tx + tw * (0.5 + R() * 0.5); while (x < e) { const ww = 0.06 + R() * 0.16; g.vrect(x, yy, x + ww, yy + 0.025, zz); x += ww + 0.05; } }
      const cx = w * 0.15, cy = y + h / 2, r = Math.min(h * 0.38, w * 0.25);
      if (kind === 'geo') { poly(g, circle(cx, cy, r, 24), lw, zz); const k = 3 + ((R() * 4) | 0); poly(g, circle(cx, cy, r, k, HP, HP + TAU), lw, zz); poly(g, circle(cx, cy, r * 0.5, k, -HP, -HP + TAU), lw, zz); stroke(g, cx - r * 1.3, cy, cx + r * 1.3, cy, lw, zz); }
      else if (kind === 'orbit') { for (let i = 1; i <= 4; i++) { poly(g, circle(cx, cy, r * i * 0.4, 24, 0, TAU, r * i * 0.24), lw * 0.8, zz); const a = R() * 6; vdisc(g, cx + Math.cos(a) * r * i * 0.4, cy + Math.sin(a) * r * i * 0.24, zz, 0.03 + i * 0.006, 8); } vdisc(g, cx, cy, zz, 0.07, 10); }
      else if (kind === 'music') { for (let s = 0; s < 2; s++) { const y0 = y + 0.3 + s * 0.55; for (let l = 0; l < 5; l++) g.vrect(cx - w * 0.25, y0 + l * 0.06, cx + w * 0.3, y0 + l * 0.06 + 0.008, zz); for (let k = 0; k < 10; k++) { const nx = cx - w * 0.22 + (k * w * 0.5) / 10, ny = y0 + ((R() * 9) | 0) * 0.03; vdisc(g, nx, ny, zz, 0.03, 6); g.vrect(nx + 0.022, ny, nx + 0.032, ny + 0.18, zz); } } }
      else { const m = 5, s = (r * 2) / m; for (let i = 0; i <= m; i++) { stroke(g, cx - r + i * s, cy - r, cx - r + i * s, cy + r, lw, zz); stroke(g, cx - r, cy - r + i * s, cx + r, cy - r + i * s, lw, zz); } for (let i = 0; i < 9; i++) diamond(g, cx - r + (((R() * m) | 0) + 0.5) * s, cy - r + (((R() * m) | 0) + 0.5) * s, zz, s * 0.25); stroke(g, cx + r * 1.2, cy - r, cx + r * 1.2, cy + r, lw, zz); poly(g, curve(10, (t) => [cx + r * 1.2 + t * r * 0.9, cy - r * 0.8 + t * t * r * 1.6]), lw, zz); }
    }
    g.m('filler_chalk').c(1); X(g, w * 0.2, y - 0.06, 0.13, 0.08, 0.02, 0.02); g.m('filler_canvas').c(0.6); X(g, -w * 0.25, y - 0.05, 0.13, 0.14, 0.04, 0.06);
  }, 500);
}
/** Shield with crossed weapons. */
export function arms(C, F, y, o = {}) {
  const A = o.a || C.pal.a, em = o.em ?? C.plan.emblem;
  C.geo(F, (g) => {
    g.m('filler_steel').c(0.9); both((s) => { g.in(0, y, 0.05, [0, 0, s * 0.7], () => { g.prism([[-0.035, -0.5], [0.035, -0.5], [0.03, 0.6], [0, 0.75], [-0.03, 0.6]], 0, 0.015); X(g, 0, -0.5, 0.01, 0.26, 0.04, 0.04); X(g, 0, -0.62, 0.01, 0.04, 0.22, 0.04); }); });
    const sh = [[-0.3, 0.35], [0.3, 0.35], [0.3, 0.0], [0.2, -0.25], [0, -0.42], [-0.2, -0.25], [-0.3, 0.0]].map(([a, b]) => [a, b + y]);
    g.m('filler_gilt').c(0.8); g.prism(sh, 0.07, 0.11);
    cloth(g, A, 'filler_weave'); g.fill(sh.map(([a, b]) => [a * 0.86, y + (b - y) * 0.86]), 0.113);
    cloth(g, C.pal.b[1] > 0.15 ? C.pal.b : CLOTH.ochre, 'filler_weave'); emblem(g, em, 0, y + 0.03, 0.117, 0.18);
  }, 200);
}
/** Bracket shelf with odds and ends. */
export function wallShelf(C, F, y, w = 1.4, set = 'study') {
  C.geo(F, (g) => { wood(g, C); g.bmm(-w / 2, y - 0.04, 0, w / 2, y, 0.28, 0.01); both((s) => g.bar([s * w * 0.35, y - 0.3, 0.02], [s * w * 0.35, y - 0.04, 0.22], 0.04, 0.04, 0)); }, 80);
  const n = Math.max(1, Math.floor(w / 0.45));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    if (set === 'study') C.on(F, C.pick(['books_row', 'f_c_books', 'f_c_scrolls']), x, y, 0.15, 0, { s: 0.8 });
    else if (set === 'potion') { C.on(F, 'jar', x - 0.08, y, 0.15); C.on(F, 'bottle', x + 0.1, y, 0.14); }
    else if (set === 'herb') C.on(F, C.pick(['f_sprig', 'f_cactus', 'f_bloom']), x, y, 0.15);
    else if (i === 0) C.on(F, 'vase', x, y, 0.15, 0, { s: 0.6 }); else C.on(F, C.pick(['f_c_books', 'jug', 'hourglass', 'f_sprig']), x, y, 0.15, 0, { s: 0.85 });
  }
}
export function wallClock(C, F, y) {
  C.geo(F, (g) => { wood(g, C); g.in(0, y, 0, [HP, 0, 0], () => g.cyl(0, 0, 0, 0.32, 0.32, 0.08, 16)); g.m('filler_ivory').c(0.9); vdisc(g, 0, y, 0.083, 0.26, 16); g.m('filler_ink').c(1); for (let i = 0; i < 12; i++) { const a = i * 0.5236; stroke(g, Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, Math.cos(a) * 0.24, y + Math.sin(a) * 0.24, 0.015, 0.086); } stroke(g, 0, y, 0.1, y + 0.14, 0.018, 0.088); stroke(g, 0, y, -0.12, y + 0.03, 0.022, 0.088); }, 150);
}
export function mirrorOn(C, F, y, w = 0.8, h = 1.1) {
  C.geo(F, (g) => g.in(0, y, 0.02, 0, () => { g.m('filler_gilt').c(0.8); frame(g, w, h, 0.09, 0.06); g.m('filler_mirror').c(1); g.vrect(-w / 2, -h / 2, w / 2, h / 2, 0.02); }), 200);
}
export function antlers(C, F, y) {
  C.geo(F, (g) => { wood(g, C); g.prism([[-0.2, y + 0.25], [0.2, y + 0.25], [0.18, y - 0.1], [0, y - 0.28], [-0.18, y - 0.1]], 0, 0.05); g.m('bone').c(0.8); g.ball(0, y, 0.12, 0.1, 8, 1.3, 0.9, 1); both((s) => { g.tube([[s * 0.06, y + 0.08, 0.12], [s * 0.3, y + 0.2, 0.25], [s * 0.45, y + 0.5, 0.3], [s * 0.4, y + 0.75, 0.35]], (t) => 0.03 - t * 0.022, { seg: 4 }); for (let i = 0; i < 3; i++) g.rod([s * (0.25 + i * 0.09), y + 0.18 + i * 0.16, 0.24 + i * 0.03], [s * (0.2 + i * 0.12), y + 0.42 + i * 0.17, 0.36], 0.018, 0.006, 4, false); }); }, 200);
}
export function pegs(C, F, w = 1.4) { // coat pegs with cloaks
  const cols = [C.pick([CLOTH.charcoal, CLOTH.umber, C.pal.a]), C.pick([CLOTH.charcoal, CLOTH.slate, C.pal.b]), CLOTH.charcoal];
  C.geo(F, (g, R) => { wood(g, C); g.bmm(-w / 2, 1.7, 0, w / 2, 1.82, 0.04, 0.01); const n = Math.round(w / 0.45); for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n; wood(g, C); g.rod([x, 1.76, 0.03], [x, 1.8, 0.14], 0.015, 0.015, 4); if (R() < 0.7) { cloth(g, cols[i % 3]); g.in(x, 0, 0.14, 0, () => g.lathe([[0.24, 0.6], [0.2, 1.1], [0.15, 1.55], [0.04, 1.8]], { seg: 8, rmod: (t) => 1 + 0.15 * Math.sin(t * 30) }), [1, 1, 0.5]); } } }, 250);
}

/** Generic wall ornament of a given kind at a free spot. */
export function ornament(C, kind, o = {}) {
  const top = Math.min(C.h - 0.6, 4.6);
  const dado = C.R.style.dado ? C.R.style.dadoH : 0;
  let w, h, y0;
  switch (kind) {
    case 'banner': w = o.w || C.range(0.9, 1.3); h = o.h || C.range(2.0, 2.8); y0 = o.y0 ?? Math.max(1.2, Math.min(top - h - 0.1, 1.6 + C.r() * 0.5)); break;
    case 'tapestry': case 'damask': w = o.w || C.range(1.8, 3.2); h = o.h || C.range(1.8, 2.6); y0 = o.y0 ?? Math.max(1.0, Math.min(dado + 0.2, 1.5)); break;
    case 'picture': w = o.w || C.pick([0.6, 0.8, 1.0, 1.2, 1.6]); h = o.h || (w > 1.1 ? w * 0.7 : C.chance(0.5) ? w * 1.25 : w * 0.75); h = Math.round(h * 10) / 10; y0 = o.y0 ?? Math.max(1.3, dado + 0.25) + C.r() * 0.2; break;
    case 'salon': w = 2.6; h = 1.9; y0 = o.y0 ?? Math.max(1.25, dado + 0.2); break;
    case 'chart': case 'stars': case 'botanic': case 'music': case 'land': w = o.w || C.range(1.2, 2.0); h = o.h || Math.min(w, 1.5) * C.range(0.75, 1); y0 = o.y0 ?? Math.max(1.3, dado + 0.2); break;
    case 'notices': w = 1.4; h = 1.0; y0 = 1.2; break;
    case 'arms': w = 1.2; h = 1.3; y0 = o.y0 ?? Math.max(1.7, dado + 0.3); break;
    case 'shelf': w = 1.4; h = 0.8; y0 = o.y0 ?? 1.5; break;
    case 'clock': w = 0.7; h = 0.7; y0 = o.y0 ?? 2.6; break;
    case 'mirror': w = 1.0; h = 1.3; y0 = o.y0 ?? 1.3; break;
    case 'antlers': w = 1.1; h = 1.1; y0 = o.y0 ?? 2.2; break;
    case 'pegs': w = 1.4; h = 1.3; y0 = 0.6; break;
    case 'ivy': w = 1.6; h = 3; y0 = 0; break;
    default: return null;
  }
  if (C.ceil.type === 'rib' || C.ceil.type === 'groin' || C.ceil.type === 'barrel' || C.ceil.type === 'dome') { const lim = C.ceil.ys + (C.ceil.rise || 0) * 0.5; if (y0 + h > lim) { const d = y0 + h - lim; if (kind === 'banner' || kind === 'tapestry' || kind === 'damask') { h = Math.max(1.3, h - d); y0 = Math.max(0.9, Math.min(y0, lim - h)); } else y0 = Math.max(1.1, y0 - d); } }
  if (y0 + h > top) { h = Math.min(h, top - 1.0); y0 = Math.max(0.8, top - h); if (h < 0.6) return null; }
  const F = C.wall(w + 0.2, 0.1, { flat: true, y0: y0 - 0.1, h: y0 + h + (kind === 'chart' ? 0.35 : 0.12), near: o.near, max: o.max, score: o.score, walls: o.walls, pad: o.pad ?? 0.25, tries: 5, check: (G) => clearFront(C, G, w, y0) });
  if (!F) return null;
  switch (kind) {
    case 'banner': banner(C, F, y0, w, h, o); break;
    case 'tapestry': tapestry(C, F, y0, w, h); break;
    case 'damask': tapestry(C, F, y0, w, h, { damask: true }); break;
    case 'picture': picture(C, F, y0 + h / 2, w, h, { tilt: C.plan.worn ? C.jit(0.08) : 0, dim: C.plan.worn ? 0.6 : 0 }); break;
    case 'salon': picture(C, F, y0 + 0.95, 1.0, 1.3); picture(C, F, y0 + 1.35, 0.6, 0.5, { x: -0.95 }); picture(C, F, y0 + 0.55, 0.5, 0.6, { x: -0.95 }); picture(C, F, y0 + 1.3, 0.5, 0.6, { x: 0.95 }); picture(C, F, y0 + 0.5, 0.6, 0.5, { x: 0.95 }); break;
    case 'chart': chart(C, F, y0, w, h); break;
    case 'stars': case 'botanic': case 'music': case 'land': chart(C, F, y0, w, h, { kind }); break;
    case 'notices': notices(C, F, y0, w, h); break;
    case 'arms': arms(C, F, y0 + 0.65, o); break;
    case 'shelf': wallShelf(C, F, y0 + 0.3, w, o.set || 'study'); break;
    case 'clock': wallClock(C, F, y0 + 0.35); break;
    case 'mirror': mirrorOn(C, F, y0 + 0.65); break;
    case 'antlers': antlers(C, F, y0 + 0.3); break;
    case 'pegs': pegs(C, F, w); break;
    case 'ivy': C.item('f_ivy', F.X(0, 0.05), 0, F.Z(0, 0.05), F.yaw); break;
  }
  return F;
}
function clearFront(C, F, w, y0) {
  const x = F.X(0, 0.4), z = F.Z(0, 0.4);
  if (C.obs.length && C.obsD(x, z) < 0.6) return false;
  const b = box(x, z, w, 0.8, F.yaw);
  for (const q of C.occ) if (q.h > y0 + 0.05 && hit(b, q)) return false;
  return true;
}
export function ornaments(C, kinds, n, o) { let k = 0, miss = 0; for (let i = 0; i < n && miss < 3 && C.rich(); i++) { if (ornament(C, Array.isArray(kinds) ? kinds[i % kinds.length] : kinds, o)) { k++; miss = 0; } else miss++; } return k; }

/** Curtains beside windows, only where the wall beside is clear. */
export function curtains(C, o = {}) {
  const col = o.col || C.pal.a, max = o.max ?? 6; let n = 0;
  for (const w of C.wins) {
    if (n >= max) break;
    if (C.round || !w.fW || w.shape === 'oculus' || w.shape === 'circle' || w.shape === 'rose') continue;
    const W = w.fW, cw = clamp(w.w * 0.28, 0.4, 0.7), hw = w.w / 2 + 0.22, top = Math.min(w.top + 0.3, W.top(w.fu) - 0.1);
    if (top < w.sill + 1.5) continue;
    const ext = hw + cw;
    if (Math.abs(w.fu) + ext > W.len / 2 - 0.05) continue;
    if (W.feat.some((f) => f.o !== w && f.u1 > w.fu - ext && f.u0 < w.fu + ext && f.y0 < top)) continue;
    if (W.used.some((f) => f.u1 > w.fu - ext && f.u0 < w.fu + ext && f.y1 > 0.3 && !(f.u0 > w.fu - hw && f.u1 < w.fu + hw))) continue;
    W.used.push({ u0: w.fu - ext, u1: w.fu + ext, y0: 0, y1: top });
    const F = new Frame(w.x, w.z, w.yaw), bot = o.short ? w.sill - 0.15 : 0.04, torn = o.torn;
    n++;
    C.geo(F, (g, R) => {
      g.m(torn ? 'filler_iron' : 'filler_brass').c(0.8); g.rod([-ext - 0.05, top, 0.18], [ext + 0.05, top, 0.18], 0.022, 0.022, 6);
      both((s) => { g.ball(s * (ext + 0.07), top, 0.18, 0.045, 6); X(g, s * (ext - 0.1), top, 0.09, 0.03, 0.03, 0.18); });
      cloth(g, torn ? grey(col, 0.6) : col, 'filler_velvet');
      both((s) => {
        if (torn && s > 0 && R() < 0.5) return;
        const a = s < 0 ? -ext : hw - cw * 0.25, b = a + cw * 1.25;
        g.drape(a, b, bot + (torn ? R() * 0.5 : 0), top, 0.18, { folds: 4, nv: 4, amp: 0.05, gather: torn ? null : (v) => 0.5 + 0.5 * Math.min(1, Math.abs(v - 0.36) * 2.4), anchor: s < 0 ? 0 : 1, hem: torn ? (u) => 0.25 * Math.abs(Math.sin(u * 9)) : null });
      });
      if (!torn) { cloth(g, mul(col, 0.85), 'filler_velvet'); g.drape(-ext, ext, top - 0.32, top + 0.08, 0.27, { folds: Math.round(ext * 5), nv: 1, amp: 0.025, hem: (u) => -0.08 * Math.abs(Math.sin(u * PI * 3)) }); }
    }, 500);
  }
  return n;
}

// ------------------------------------------------------------------ hearth
/** Fireplace with a seating arrangement. Returns the wall frame. */
export function hearth(C, o = {}) {
  const w = o.w || (C.area > 120 ? 2.6 : 2.2), d = 0.65, h = o.h || 1.6;
  const front = o.front ?? 2.6;
  let F = C.wall(w + 0.5, d, { h: 3.2, front, full: true, center: true, near: o.near, far: o.far, score: o.score, walls: o.walls, pad: 0.2, tries: 20 });
  let fr = front;
  if (!F && front > 1.2) { fr = 1.2; F = C.wall(w + 0.5, d, { h: 3.0, front: fr, full: true, center: true, near: o.near, far: o.far, score: o.score, walls: o.walls, tries: 20 }); }
  if (!F) return null;
  const R = C.R, C0 = C.ceil;
  let top = C0.type === 'rib' || C0.type === 'groin' ? Math.max(R.ceilAt(clamp(F.x, R.x0 + 0.01, R.x1 - 0.01), clamp(F.z, R.z0 + 0.01, R.z1 - 0.01)), C0.ys) + 0.2 : R.h + 0.1;
  if (C0.type === 'dome' || C0.type === 'cone' || C0.type === 'barrel') top = C0.ys + 0.3;
  const mat = o.mat || C.plan.hearth || R.style.trim || 'trim';
  const shape = C.pick(['tudor', 'segmental', 'round', 'tudor']);
  const over = o.over ?? C.pick(['picture', 'mirror', 'arms', 'panel', 'picture']);
  const breast = C.round ? -F.inset - 0.05 : 0;
  const style = R.style;
  const bm = /damask|filler_wall|filler_navy/.test(style.wall) ? (C.chance(0.5) ? 'stone_warm' : 'plaster') : style.wall;
  R.at(F.x, 0, F.z, F.yaw, () => {
    fireplace(R, 0, 0, 0, { w, h, depth: d, top, mat: /oak|wood/.test(mat) ? 'trim' : mat, shape, cold: o.cold, light: o.light || 24, r: 11, breastMat: bm === style.wall ? undefined : bm });
  });
  if (C.round) C.geo(F, (g) => { g.m(bm).c(bm === style.wall ? style.tint || [1, 1, 1] : [1, 1, 1]); g.bx(-w / 2 + 0.15, 0, breast - 0.1, w / 2 - 0.15, top, 0.01, 'yYz'); }, 10);
  C.tris += 900;
  if (!o.cold) { C.nFlame++; C.fixed = (C.fixed || 0) + 1; }
  C.occupy(F.X(0, d / 2), F.Z(0, d / 2), w + 0.2, d + 0.1, F.yaw, 3);
  C.occupy(F.X(0, d + 0.4), F.Z(0, d + 0.4), w * 0.7, 0.8, F.yaw, 0.1);
  // overmantel
  const G = F.sub(0, d - 0.2), oy = h + 0.95;
  if (top > oy + 0.8) {
    if (over === 'picture') picture(C, G, oy, 1.2, 0.9, { z: 0.01, dim: o.cold ? 0.6 : 0 });
    else if (over === 'mirror') mirrorOn(C, G, oy, 1.1, 0.9);
    else if (over === 'arms') arms(C, G, oy);
    else if (over === 'antlers') antlers(C, G, oy - 0.2);
    else C.geo(G, (g) => { wood(g, C, 1, 'filler_panel'); g.bx(-w / 2 + 0.3, h + 0.3, 0, w / 2 - 0.3, h + 1.6, 0.05, 'z'); wood(g, C); g.bmm(-w / 2 + 0.22, h + 1.6, 0, w / 2 - 0.22, h + 1.72, 0.12, 0.02); g.m('filler_gilt').c(0.8); emblem(g, C.plan.emblem, 0, h + 0.95, 0.056, 0.35); }, 150);
  }
  const my = h + 0.12;
  if (!o.cold) {
    candlesIn(C, F, -w * 0.33, my, d * 0.6, { kind: C.chance(0.5) ? 'candelabra' : 'one', yaw: F.yaw, light: false });
    if (C.chance(0.5)) candlesIn(C, F, w * 0.33, my, d * 0.6, { kind: 'one', light: false }); else C.topIn(F, w * 0.33, my, d * 0.6);
    C.topIn(F, 0, my, d * 0.6);
  } else C.topIn(F, w * 0.3, my, d * 0.6);
  if (C.chance(0.6)) C.tryIn(F, 'logs', (w / 2 + 0.55) * C.r.sign(), 0.35, 0, { gap: 0.02 });
  F.front = fr; F.hw = w; F.hd = d;
  C.groups.push({ x: F.X(0, 1.8), z: F.Z(0, 1.8), r: 2, w: 1.5 });
  if (!C.focus) C.focus = [F.X(0, 0.5), 1.3, F.Z(0, 0.5)];
  if (o.seats !== false) fireside(C, F, o);
  return F;
}
export function fireside(C, F, o = {}) {
  const d = F.hd || 0.65;
  rugIn(C, F, 0, d + 1.7, 3.4, 2.5);
  const kind = o.seats || C.pick(['pair', 'pair', 'sofa', 'single', 'trio', 'settle']);
  const ch = o.chair || C.plan.armchair || 'f_wing';
  const t1 = C.ca, t2 = C.chance(0.5) ? C.ca : C.cb;
  const put = (n, x, z, yaw, t) => C.tryIn(F, n, x, z, yaw, { t, gap: 0.02, max: 0.5 });
  if (kind === 'sofa' || kind === 'settle') {
    if (put(kind === 'sofa' ? 'f_sofa' : 'f_settle', 0, d + 2.7, PI, kind === 'sofa' ? t1 : undefined)) { if (put('f_low', 0, d + 1.6, 0)) dress(C, F.sub(0, d + 1.6), 1.0, 0.6, 0.44, 'tea', { n: 1 }); const s = C.r.sign(); put(ch, 1.8 * s, d + 1.5, -s * 1.9, t2); return; }
  }
  if (kind === 'single') { const s = C.r.sign(); put(ch, s * 1.0, d + 1.7, PI + s * 0.7, t1); if (put('f_side', s * 1.75, d + 1.5, 0)) { C.on(F, 'f_c_books', s * 1.75, 0.62, d + 1.5); } return; }
  const a = put(ch, -1.25, d + 1.75, PI - 0.75, t1), b = put(ch, 1.25, d + 1.75, PI + 0.75, t2);
  if (kind === 'trio' || (a && b && C.chance(0.5))) { if (C.tryIn(F, 'f_low_r', 0, d + 1.75, 0, { gap: 0 })) { C.on(F, 'f_c_tea', 0.1, 0.41, d + 1.75); C.topIn(F, -0.2, 0.41, d + 1.7); } }
  else if (put('f_side', -1.95, d + 2.2, 0)) candlesIn(C, F, -1.95, 0.62, d + 2.2, { kind: 'one', pri: 0.5 });
  if (kind === 'trio') put('f_pouf', 0, d + 2.7, 0);
}

// ------------------------------------------------------------------ built-in shelving runs
/** Fill long free wall stretches with built-in shelving. */
export function shelfRun(C, o = {}) {
  if (C.round) return 0;
  const h = o.h || Math.min(3.4, C.h - 1.2), d = o.d || 0.42, fill = o.fill || 'books';
  let budget = o.len ?? 8, made = 0;
  const walls = o.walls || C.shuffle(C.walls);
  for (const W of walls) {
    if (budget < 1.5) break;
    for (const [a, b] of C.spans(W, 0, h + 0.2, { edge: 0.3 })) {
      if (budget < 1.5) break;
      // walk the span in bays, keeping contiguous fitting bays
      const bay = 1.3, n = Math.floor((b - a) / bay); if (n < 2) continue;
      const start = a + (b - a - n * bay) / 2;
      let run = [];
      const flush = () => {
        if (run.length >= 2) {
          const u0 = run[0], u1 = run[run.length - 1] + bay, len = u1 - u0, p = W.pt((u0 + u1) / 2), F = new Frame(p[0], p[1], W.yaw);
          const hh = Math.min(h, W.top(u0) - 0.3, W.top(u1) - 0.3);
          W.used.push({ u0, u1, y0: 0, y1: hh + 0.2 });
          C.solidIn(F, 0, d / 2 + 0.03, len, d, hh);
          builtIn(C, F, len, hh, d, fill, run.length);
          made += len; budget -= len;
        }
        run = [];
      };
      for (let i = 0; i < n; i++) {
        const u = start + i * bay, p = W.pt(u + bay / 2, d / 2 + 0.05), q = W.pt(u + bay / 2, d + 0.6);
        const ok = run.length * bay < budget && Math.min(W.top(u), W.top(u + bay)) > 2.6 && C.fits(p[0], p[1], bay, d, W.yaw, { h: 2.4, wall: true, gap: 0.02 }) && C.fits(q[0], q[1], bay * 0.8, 0.8, W.yaw, { h: 0.5, noPath: true, noKeep: true, noZone: true });
        if (ok) run.push(u); else flush();
      }
      flush();
    }
  }
  return made;
}
export function builtIn(C, F, len, h, d, fill, nb) {
  const base = fill === 'books' && h > 2.6 ? 0.8 : 0.14, bw = len / nb;
  C.geo(F, (g, R) => {
    const x0 = -len / 2, x1 = len / 2;
    wood(g, C, 0.6); g.ao(0.6); g.vrect(x0, 0, x1, h, 0.04); g.ao(1);
    wood(g, C);
    if (base > 0.3) { wood(g, C, 0.95, 'filler_panel'); g.bx(x0, 0, 0.04, x1, base, d + 0.08, 'yz'); wood(g, C); g.bmm(x0 - 0.02, base - 0.04, 0.04, x1 + 0.02, base, d + 0.12, 0.012); }
    else g.bx(x0, 0, 0.04, x1, base, d, 'yz');
    for (let i = 0; i <= nb; i++) { const x = x0 + i * bw; g.bx(x - 0.04, base, 0.04, x + 0.04, h, d, 'yzY'); }
    const ns = Math.max(2, Math.round((h - base) / 0.42)), sh = (h - base) / ns;
    for (let j = 1; j < ns; j++) { const y = base + j * sh; g.bx(x0, y - 0.03, 0.04, x1, y, d - 0.01, 'zxX'); }
    g.bx(x0 - 0.04, h - 0.03, 0.04, x1 + 0.04, h + 0.02, d, 'z');
    g.mould(x0 - 0.08, x1 + 0.08, h, 'ovolo', 0.1, 0.16, d - 0.02); g.bx(x0 - 0.08, h, 0.04, x1 + 0.08, h + 0.16, d - 0.02, 'yzZ');
    for (let i = 0; i < nb; i++) for (let j = 0; j < ns; j++) {
      const xa = x0 + i * bw + 0.04, xb = xa + bw - 0.08, y = base + j * sh, hh = Math.min(sh - 0.04, 0.4), k = R();
      if (fill === 'empty' && k < 0.7) continue;
      const mat = fill === 'jars' ? 'jars' : fill === 'empty' || fill === 'dark' ? 'books_dark' : 'books';
      const cut = fill === 'empty' ? lerp(xa + 0.3, xb, R()) : k < 0.12 ? lerp(xa + 0.4, xb - 0.4, R()) : xb;
      g.m(mat).c(0.7 + R() * 0.3).ao(0.85); g.shelfRow(xa, cut, y, hh, d - 0.1, (R() * 4) | 0, R() * 5); g.ao(1);
      if (mat !== 'jars') { g.m('pages').c(0.3); g.hrect(xa, 0.06, cut, d - 0.1, y + hh * 0.66); }
      if (cut < xb) { g.m('leather_brown').c(0.6); g.bx(cut - 0.01, y, 0.1, cut, y + hh * 0.7, d - 0.1, 'yzZ'); if (xb - cut > 0.4 && fill !== 'empty') stack(g, (cut + xb) / 2, y, d - 0.22, 3, R); }
    }
  }, 300 + nb * 250);
  if (fill === 'books' && h > 3 && len > 3 && C.chance(0.6)) { const x = C.jit(len / 2 - 0.8); C.item('ladder', F.X(x, d + 0.55), 0, F.Z(x, d + 0.55), F.yaw, { rot: [-0.17, 0, 0], s: [1, Math.min(1.1, h / 3), 1] }); }
}

// ------------------------------------------------------------------ overhead dressing
export function canHang(C, x, z, r = 0.8) {
  if (C.inside(x, z) < r + 0.3) return false;
  if (C.obs.length && C.obsD(x, z) < r + 0.4) return false;
  for (const h of C.choles) if (Math.hypot(h.x - x, h.z - z) < h.R + r + 0.3) return false;
  for (const h of C.hangs) if (Math.hypot(h[0] - x, h[1] - z) < h[2] + r) return false;
  return true;
}
export function hangTop(C, x, z) { const t = C.ceil.type; if (t === 'beams' || t === 'flatbeams' || t === 'coffer' || t === 'radial') return C.h; return C.circ ? C.R.ceilAt(x, z) : C.R.ceilAt(clamp(x, C.R.x0 + 0.01, C.R.x1 - 0.01), clamp(z, C.R.z0 + 0.01, C.R.z1 - 0.01)); }
/** Something suspended from the ceiling. */
export function hang(C, name, x, y, z, hook, o = {}) {
  if (!canHang(C, x, z, o.r ?? 0.4)) return false;
  const top = hangTop(C, x, z); if (top < y + hook + 0.1) return false;
  C.hangs.push([x, z, o.r ?? 0.4]);
  C.item(name, x, y, z, o.yaw, o);
  C.raw((g, R, d) => { d.m(o.rope ? 'rope' : 'filler_iron'); d.rod([x, y + hook * (o.s || 1) - 0.02, z], [x, top, z], 0.01, 0.01, 3, false); }, 8);
  return true;
}
/** A drying rail or garland line between two points with things hanging from it. */
export function line(C, ax, az, bx, bz, y, kind = 'herbs') {
  const L = Math.hypot(bx - ax, bz - az); if (L < 1.5) return false;
  const n = Math.floor(L / (kind === 'herbs' ? 0.7 : kind === 'cloth' ? 1.1 : 0.8));
  for (let i = 0; i <= 4; i++) { const t = i / 4; if (!canHang(C, lerp(ax, bx, t), lerp(az, bz, t), 0.3)) return false; }
  for (let i = 0; i <= n; i++) C.hangs.push([lerp(ax, bx, i / n), lerp(az, bz, i / n), 0.4]);
  const yaw = Math.atan2(bx - ax, bz - az) - HP, F = new Frame((ax + bx) / 2, (az + bz) / 2, yaw);
  const ta = hangTop(C, ax, az), tb = hangTop(C, bx, bz);
  C.geo(F, (g, R) => {
    if (kind === 'herbs' || kind === 'pots') { wood(g, C, 0.9, 'filler_woodr'); g.bx(-L / 2, y, -0.04, L / 2, y + 0.08, 0.04); g.m('filler_iron').c(1); g.rod([-L / 2 + 0.2, y, 0], [-L / 2 + 0.2, ta, 0], 0.012, 0.012, 3, false); g.rod([L / 2 - 0.2, y, 0], [L / 2 - 0.2, tb, 0], 0.012, 0.012, 3, false); }
    else { g.m('rope').c(1); g.sag([-L / 2, y, 0], [L / 2, y, 0], 0.25, 0.012, 8, 3); g.rod([-L / 2, y, 0], [-L / 2, ta, 0], 0.01, 0.01, 3, false); g.rod([L / 2, y, 0], [L / 2, tb, 0], 0.01, 0.01, 3, false); }
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = -L / 2 + t * L, yy = y - 0.25 * 4 * t * (1 - t);
      if (kind === 'cloth') { if (R() < 0.2) continue; const w = (L / n) * 0.8, h = 0.7 + R() * 0.7; cloth(g, R.pick([CLOTH.cream, [0.4, 0.38, 0.34], C.pal.a, C.pal.b, CLOTH.slate])); g.wind(0.3); g.drape(x - w / 2, x + w / 2, yy - h, yy, 0, { folds: 3, nv: 1, amp: 0.03 }); g.wind(0); }
      else if (kind === 'bunting') { for (let k = 0; k < 2; k++) { const tt = (i + k * 0.5 + 0.25) / n, xx = -L / 2 + tt * L, y2 = y - 0.25 * 4 * tt * (1 - tt); cloth(g, [C.pal.a, C.pal.b, C.pal.c][(i * 2 + k) % 3]); g.face([xx - 0.15, y2, 0], [xx + 0.15, y2, 0], [xx, y2 - 0.35, 0], null, [0, 0, 1]); g.face([xx - 0.15, y2, 0], [xx + 0.15, y2, 0], [xx, y2 - 0.35, 0], null, [0, 0, -1]); } }
      else if (kind === 'papers') { g.m('filler_paper').c(0.8 + R() * 0.2); for (let k = 0; k < 2; k++) { const xx = x + (k - 0.5) * 0.38; g.card([xx - 0.14, yy - 0.4, 0], [xx + 0.14, yy - 0.4, 0.02], [xx + 0.14, yy, 0], [xx - 0.14, yy, 0], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]); } }
      else if (kind === 'pots') { const l = 0.15 + R() * 0.3; g.m('filler_iron').c(1); g.rod([x, y, 0], [x, y - l, 0], 0.008, 0.008, 3, false); g.m(i % 3 ? 'filler_copper' : 'filler_iron').c(0.9); const r = 0.12 + R() * 0.1; g.lathe([[0, 0], [r, 0.02], [r * 1.05, r * 1.2], [r * 0.95, r * 1.2], [0, 0.05]], { x, y: y - l - r * 1.2, seg: 8 }); }
      else if (kind === 'candles') { for (let k = 0; k < 3; k++) { g.m('wax').c(0.5); g.cyl(x + (k - 1) * 0.07, yy - 0.35, 0, 0.015, 0.015, 0.3, 4, 3); } }
    }
  }, 300);
  if (kind === 'herbs') for (let i = 0; i < n; i++) if (C.chance(0.75) && C.rich(-3000)) { const s = C.range(0.8, 1.25), lx = -L / 2 + ((i + 0.5) * L) / n; C.item(C.chance(0.5) ? 'f_herbs' : 'f_herbs_b', F.X(lx, 0), y - 0.68 * s, F.Z(lx, 0), undefined, { s }); }
  return true;
}

// ------------------------------------------------------------------ floor wear
export function grime(C, n = 6, a = 0.4) {
  if (C.dry) return;
  const g = C.grid(); if (!g.length) return;
  const R = C.R.g.R;
  for (let i = 0; i < n; i++) { const q = g[(R() * g.length) | 0]; C.R.fx.stain(q.x, 0.004, q.z, 0.8 + R() * 1.8, a * (0.5 + R() * 0.5)); }
}
export function webs(C, n = 4, size = 1.1) {
  if (C.dry || C.round) return;
  const R = C.R.g.R; let k = 0;
  for (const W of C.walls) {
    if (k >= n) break; if (W.len < 2) continue;
    for (const s of [-1, 1]) {
      if (k >= n || R() < 0.3) continue;
      const u = s * (W.len / 2 - 0.03), p = W.pt(u, 0.03), y = Math.min(W.top(u - s * 0.5), C.h - 0.3);
      if (W.feat.some((f) => f.kind !== 'brace' && f.kind !== 'shaft' && u > f.u0 - 0.5 && u < f.u1 + 0.5)) continue;
      const r = size * (0.7 + R() * 0.6);
      C.R.fx.web([p[0], y, p[1]], [-s * W.tx, 0, -s * W.tz], [0, -1, 0], r, 0.5);
      C.R.fx.web([p[0], y, p[1]], [W.nx, 0, W.nz], [-s * W.tx * 0.7, -0.7, -s * W.tz * 0.7], r * 0.8, 0.5);
      k++;
    }
  }
}
export function wallGrime(C, n = 5) {
  if (C.dry || C.round) return;
  const R = C.R.g.R;
  for (let i = 0; i < n; i++) {
    const W = C.walls[(R() * C.walls.length) | 0]; if (!W || W.len < 3) continue;
    const u = (R() - 0.5) * (W.len - 2.5); if (W.feat.some((f) => (f.kind === 'door' || f.kind === 'win') && u > f.u0 - 1 && u < f.u1 + 1)) continue;
    const p = W.pt(u), top = Math.min(W.top(u), 4.5);
    C.R.fx.in(p[0], 0, p[1], W.yaw, () => C.R.fx.wallStain(0, top - 1.2, 0.045, 1.5 + R() * 1.5, 2.4, 0.35 + R() * 0.3));
  }
}
/** Loose floor scatter that avoids nothing but walls and furniture. */
export function litter(C, names, n, o = {}) {
  const g = C.grid(); if (!g.length) return;
  for (let i = 0, k = 0; i < n * 3 && k < n; i++) {
    const q = g[(C.r() * g.length) | 0], x = q.x + C.jit(0.4), z = q.z + C.jit(0.4);
    if (!C.free(x, z, o.r ?? 0.5, { keep: o.keep ?? true, path: o.path })) continue;
    C.item(Array.isArray(names) ? C.pick(names) : names, x, o.y || 0, z, undefined, o.s ? { s: o.s } : undefined); k++;
  }
}
