// Reusable furniture groupings. Each takes a centre and returns the frame or null.
import { TAU, clamp } from '../../lib.js';
import { Frame, PI, HP, yawTo, snap90, TOP } from './space.js';
import { rug, rugIn, roundRug, dress, candlesIn, lampIn, lantern, standLight, brew, side } from './decor.js';
import { GLAZES } from './mats.js';

const J = (C, a = 0.15) => C.jit(a * (0.4 + C.mess));

/** Find room for a w x d group near (x,z); falls back to anywhere. */
export function spot(C, x, z, w, d, yaw, o = {}) {
  const fo = { h: o.h ?? 1, gap: o.gap ?? 0.5, max: o.max ?? 3, clear: o.clear, edge: o.edge ?? 0.3, weight: o.weight, step: 0.6 };
  if (C.relax) { fo.gap *= 0.6; fo.edge = 0.15; fo.clear = 0.62; if (fo.max > 0) fo.max = Math.max(fo.max, 1.8); }
  let F = x === null ? null : C.group(x, z, w, d, yaw, fo);
  if (!F && o.anywhere !== false) {
    const p = C.best(w, d, o.yawFn || yaw, o.score || ((px, pz) => (x === null ? C.r() * 5 : -Math.hypot(px - x, pz - z)) + C.r()), { ...fo, tries: 30 });
    if (p) F = C.claim(p[0], p[1], w, d, p[2], fo);
  }
  return F;
}
const chairAt = (C, F, n, x, z, yaw, o = {}) => C.put(F, n, x + J(C, 0.04), z + J(C, 0.05), yaw + J(C, 0.18), o);
export const chairOf = (C) => C.plan.chair || 'f_chair';

/** Rectangular table with chairs. */
export function tableSet(C, x, z, yaw, o = {}) {
  const t = o.table || 'f_table', [w, , d] = C.size(t), top = TOP.get(t) || 0.78;
  const ends = o.ends ?? w < 3.5, oneSide = o.oneSide;
  const F = spot(C, x, z, w + (ends ? 1.3 : 0.2), d + (oneSide ? 0.75 : 1.4), yaw, o); if (!F) return null;
  const G = oneSide ? F.sub(0, 0.35) : F;
  if (o.rug) rugIn(C, F, 0, 0, w + 2, d + 2.2);
  C.put(G, t, 0, 0, 0);
  const n = o.per ?? Math.max(1, Math.floor(w / 0.85)), ch = o.chair || chairOf(C);
  for (const s of oneSide ? [-1] : [-1, 1]) {
    if (o.bench) { const b = w > 2.6 ? 'f_bench' : 'f_bench_s', k = w > 3.6 ? 2 : 1; for (let i = 0; i < k; i++) C.put(G, b, (i - (k - 1) / 2) * 2.0, s * (d / 2 + 0.28), s > 0 ? PI : 0); continue; }
    for (let i = 0; i < n; i++) { if (o.skip && C.chance(o.skip)) continue; chairAt(C, G, o.mixed ? C.pick(o.mixed) : ch, (i - (n - 1) / 2) * (w / n), s * (d / 2 + 0.3), s > 0 ? PI : 0, o.t ? { t: o.t } : {}); }
  }
  if (ends && !oneSide) for (const s of [-1, 1]) if (!o.skip || !C.chance(o.skip)) chairAt(C, G, ch, s * (w / 2 + 0.32), 0, -s * HP);
  dress(C, G, w - 0.2, d - 0.15, top, o.set || 'study', { light: o.light ?? 'candle', lightAt: o.light === false ? undefined : 'mid', pri: o.pri, n: o.n, lampKind: o.lampKind });
  return G;
}
/** Round table with chairs. */
export function roundSet(C, x, z, o = {}) {
  const t = o.table || 'f_round', r = C.size(t)[0] / 2, top = TOP.get(t) || 0.77, R2 = r + 0.65;
  const F = spot(C, x, z, R2 * 1.8, R2 * 1.8, C.r() * TAU, o); if (!F) return null;
  if (o.rug !== false && (o.rug || C.chance(0.5))) roundRug(C, F.x, F.z, R2 + 0.3);
  C.put(F, t, 0, 0, 0, o.tt ? { t: o.tt } : {});
  const n = o.seats || (r > 0.8 ? 6 : 4), ch = o.chair || chairOf(C);
  for (let i = 0; i < n; i++) { if (o.skip && i && C.chance(o.skip)) continue; const a = (i / n) * TAU + J(C, 0.1), d = r + (ch === 'f_wing' || ch === 'f_club' ? 0.5 : 0.32); C.put(F, ch, Math.sin(a) * d, Math.cos(a) * d, a + PI + J(C, 0.15)); }
  dress(C, F, r * 1.4, r * 1.3, top, o.set || 'study', { light: o.light ?? 'candle', lightAt: 'mid', pri: o.pri, n: o.n ?? 2 });
  return F;
}
/** Lounge: sofa and armchairs around a low table. */
export function lounge(C, x, z, yaw, o = {}) {
  const F = spot(C, x, z, 4.0, 3.6, yaw, o); if (!F) return pair(C, x, z, yaw, o);
  rugIn(C, F, 0, 0, 4.0, 3.4);
  const ch = o.chair || C.plan.armchair || 'f_wing', v = o.v ?? C.r.int(0, 3);
  const low = v === 2 ? 'f_low_r' : 'f_low';
  C.put(F, low, 0, 0.1, 0);
  if (v === 3) { for (const [a, b, y] of [[-1.3, -0.8, 0.9], [1.3, -0.8, -0.9], [-1.3, 1.0, 2.2], [1.3, 1.0, -2.2]]) C.put(F, ch, a, b, y + J(C), { t: a * b > 0 ? C.ca : C.cb }); }
  else {
    C.put(F, 'f_sofa', 0, -1.25, 0, { t: C.ca });
    if (v === 0) { C.put(F, ch, -1.5, 0.3, HP + 0.3, { t: C.cb }); C.put(F, ch, 1.5, 0.3, -HP - 0.3, { t: C.cb }); }
    else if (v === 1) { C.put(F, 'f_sofa', 0, 1.4, PI, { t: C.chance(0.5) ? C.ca : C.cb }); }
    else { C.put(F, ch, -1.45, 0.5, HP + 0.5, { t: C.cb }); C.put(F, 'f_pouf', 1.2, 0.6, 0); C.put(F, 'f_pouf', 0.6, 1.3, 0); }
  }
  dress(C, F.sub(0, 0.1), 0.9, 0.55, TOP.get(low), o.set || 'tea', { n: 1, light: o.light ?? (C.chance(0.5) ? 'candle' : false), pri: o.pri });
  if (v !== 3) { C.put(F, 'f_side', 1.45, -1.3, 0); if (C.chance(0.6)) lampIn(C, F, 1.45, 0.62, -1.3, { pri: o.pri ?? 1.2 }); else C.on(F, 'f_c_books', 1.45, 0.62, -1.3); }
  if (C.chance(0.5)) standLight(C, F.X(-1.5, -1.35), F.Z(-1.5, -1.35), { force: true, pri: 0.8 });
  return F;
}
/** Two armchairs and a side table. */
export function pair(C, x, z, yaw, o = {}) {
  const F = spot(C, x, z, 2.7, 1.6, yaw, { gap: 0.3, ...o }); if (!F) return null;
  const ch = o.chair || C.plan.armchair || 'f_wing';
  if (o.rug !== false) rugIn(C, F, 0, 0.2, 3.0, 2.0);
  C.put(F, ch, -0.85, 0, 0.45 + J(C), { t: C.ca }); C.put(F, ch, 0.85, 0, -0.45 + J(C), { t: C.chance(0.6) ? C.ca : C.cb });
  C.put(F, 'f_side', 0, -0.3, 0);
  if (o.light === false) C.on(F, 'f_c_tea', 0, 0.62, -0.3, undefined, { s: 0.8 }); else if (C.chance(0.5)) lampIn(C, F, 0, 0.62, -0.3, { pri: o.pri }); else candlesIn(C, F, 0, 0.62, -0.3, { pri: o.pri });
  return F;
}
/** A single reading chair. */
export function nook(C, x, z, yaw, o = {}) {
  const F = spot(C, x, z, 1.9, 1.5, yaw, { gap: 0.2, max: 2, ...o }); if (!F) return null;
  C.put(F, o.chair || C.plan.armchair || 'f_wing', -0.35, 0, 0.2, { t: C.cloth(C.r.int(0, 1)) });
  C.put(F, 'f_side', 0.55, -0.2, 0); candlesIn(C, F, 0.55, 0.62, -0.2, { kind: 'one', pri: 0.7 });
  if (C.chance(0.6)) C.put(F, 'f_booktower', 0.6, 0.45, C.r() * 3, { s: 0.6 }); else C.item('f_satchel', F.X(0.55, 0.4), 0, F.Z(0.55, 0.4));
  return F;
}
/** Writing desk; the sitter faces +Z of the frame. */
export function deskSet(C, x, z, yaw, o = {}) {
  const vis = o.visitors ?? 0, t = o.desk || C.pick(['f_wdesk', 'f_wdesk', 'f_wdesk_b']);
  const d = vis ? 3.3 : 2.1;
  const F = spot(C, x, z, 2.5, d, yaw, { gap: 0.3, ...o }); if (!F) return null;
  const G = F.sub(0, vis ? -0.6 : 0);
  if (o.rug !== false) rugIn(C, G, 0, vis ? 0.5 : 0, 3.2, vis ? 3.8 : 2.6);
  C.put(G, t, 0, 0.35, 0);
  C.put(G, o.chair || 'f_master', 0, -0.5, J(C, 0.2), { so: o.so, t: C.ca });
  const top = TOP.get(t) || 0.8;
  dress(C, G.sub(0, t === 'f_wdesk_b' ? 0.25 : 0.35), 1.5, t === 'f_wdesk_b' ? 0.5 : 0.75, top, o.set || 'office', { light: o.light ?? C.pick(['candle', 'lamp', 'candelabra']), pri: o.pri ?? 2.5, n: o.n ?? 2 });
  for (let i = 0; i < vis; i++) chairAt(C, G, o.vchair || 'f_chair_c', vis === 1 ? 0.2 : (i - 0.5) * 1.0, 1.55, PI + (vis === 1 ? 0 : (i - 0.5) * 0.4), { t: C.cb });
  return G;
}
export function chessSet(C, x, z, yaw, o = {}) {
  const F = spot(C, x, z, 1.2, 2.3, yaw, { gap: 0.3, ...o }); if (!F) return null;
  C.put(F, 'f_chess', 0, 0, 0); const ch = o.chair || C.pick(['f_chair_c', 'f_chair_d', chairOf(C)]);
  chairAt(C, F, ch, 0, -0.8, 0); chairAt(C, F, ch, 0, 0.8, PI);
  if (C.chance(0.5)) rugIn(C, F, 0, 0, 1.8, 2.6);
  return F;
}
/** Floor cushions around a low table. */
export function cushions(C, x, z, o = {}) {
  const F = spot(C, x, z, 2.8, 2.8, C.r() * 3, { h: 0.5, ...o }); if (!F) return null;
  roundRug(C, F.x, F.z, 1.7);
  C.put(F, 'f_low_r', 0, 0, 0);
  const n = o.seats || 5;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + J(C, 0.2); C.put(F, C.chance(0.5) ? 'f_pouf' : 'f_cushion', Math.sin(a) * 1.05, Math.cos(a) * 1.05, a + PI); }
  candlesIn(C, F, 0.1, 0.41, 0, { pri: o.pri ?? 1 }); C.on(F, o.item || C.pick(['f_c_tea', 'f_c_books', 'crystal_ball']), -0.18, 0.41, 0.1, undefined, { s: 0.8, t: [0.5, 0.6, 0.9] });
  return F;
}
/** Double-sided shelving island(s). */
export function stacks(C, x, z, yaw, o = {}) {
  const n = o.n || 1, name = o.name || 'f_stack', [w, h, d] = C.size(name), pitch = d + (o.aisle ?? 1.5);
  const dbl = !!o.double, dd = dbl ? d * 2 : d;
  const F = spot(C, x, z, w, n * dd + (n - 1) * (pitch - d), yaw, { h, gap: 0.9, ...o });
  if (!F) return n > 1 ? stacks(C, x, z, yaw, { ...o, n: n - 1 }) : null;
  for (let i = 0; i < n; i++) {
    const lz = (i - (n - 1) / 2) * (dd + pitch - d), nm = Array.isArray(o.names) ? C.pick(o.names) : name;
    if (dbl) { C.put(F, nm, 0, lz + d / 2, 0); C.put(F, Array.isArray(o.names) ? C.pick(o.names) : nm, 0, lz - d / 2, PI); }
    else C.put(F, nm, 0, lz, 0);
    if (TOP.get(nm) && TOP.get(nm) < 1.6) dress(C, F.sub(0, lz), w - 0.3, 0.6, TOP.get(nm), o.set || 'study', { n: 1, light: i === 0 ? o.light : false });
  }
  return F;
}
/** A divider: screen, low shelf or planter. */
export function divider(C, x, z, yaw, o = {}) {
  const kind = o.kind || C.pick(['f_screen_w', 'f_stack_l', 'f_screen']);
  const [w, h, d] = C.size(kind), n = o.n || 1;
  const F = spot(C, x, z, w * n + 0.1, Math.max(d, 0.5), yaw, { h, gap: 0.8, max: 2, anywhere: false, ...o }); if (!F) return null;
  for (let i = 0; i < n; i++) { const lx = (i - (n - 1) / 2) * (w + 0.05); C.put(F, kind, lx, 0, 0); if (kind === 'f_stack_l') C.on(F, C.pick(['f_c_books', 'f_sprig', 'f_c_scrolls', 'f_orrery']), lx + C.jit(0.5), 1.3, 0); }
  return F;
}
/** Plinth with an exhibit. */
export function exhibit(C, x, z, yaw = 0, o = {}) {
  const pl = o.plinth || C.plan.plinth || 'f_plinth';
  const p = o.force ? [x, z] : C.try(pl, x, z, yaw, { max: o.max ?? 1, gap: o.gap ?? 0.6 });
  if (!p) return null;
  if (o.force) C.prop(pl, x, z, yaw);
  const y = TOP.get(pl), what = o.what || C.pick(o.set || ['bust', 'f_bust', 'f_amphora', 'f_abstract', 'f_orrery', 'trophy']);
  if (what === 'vase!') { C.R.breakable('f_amphora', p[0], y, p[1], yaw, { s: 0.75, tint: C.pick(GLAZES) }); C.nBreak++; }
  else C.item(what, p[0], y, p[1], yaw, { s: what === 'f_amphora' ? 0.75 : what === 'trophy' || what === 'trophy_silver' ? 1.3 : what === 'crystal_ball' ? 1.6 : what === 'bust' ? 1.1 : 1, t: what === 'crystal_ball' ? [0.5, 0.6, 0.9] : what === 'tome' ? [0.4, 0.1, 0.08] : undefined });
  return p;
}
/** Centrepiece on a rug. */
export function centre(C, x, z, name, o = {}) {
  const [w, h, d] = C.size(name), s = Math.max(w, d) + (o.pad ?? 0.6);
  const F = spot(C, x, z, s, s, o.yaw ?? C.r() * TAU, { h, gap: 0.6, ...o }); if (!F) return null;
  if (o.rug !== false) roundRug(C, F.x, F.z, s / 2 + 0.8, o.rugO);
  C.put(F, name, 0, 0, 0, o.t ? { t: o.t } : {});
  return F;
}
/** Music corner. */
export function musicSet(C, x, z, yaw, o = {}) {
  const F = spot(C, x, z, 3.4, 3.4, yaw, { h: 1.6, ...o }); if (!F) return null;
  rugIn(C, F, 0, 0, 3.4, 3.4);
  C.put(F, 'f_harpsi', -0.6, -0.3, 0.3);
  const H = F.sub(-0.6, -0.3, 0.3); C.put(H, 'f_bench_s', 0, 1.65, PI, { s: [0.7, 1.05, 1] });
  C.put(F, C.chance(0.6) ? 'f_harp' : 'f_cello', 1.1, -0.6, -0.6);
  C.put(F, 'f_stand', 0.9, 0.6, 0.4, { occ: true });
  return F;
}
/** Work table with stools. */
export function workSet(C, x, z, yaw, o = {}) {
  const t = o.table || 'f_workbench', [w, , d] = C.size(t), top = TOP.get(t);
  const F = spot(C, x, z, w + 0.2, d + 1.3, yaw, o); if (!F) return null;
  C.put(F, t, 0, 0, 0);
  const n = o.per ?? 2;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) if (!o.skip || !C.chance(o.skip)) C.put(F, o.chair || 'f_stool_hi', (i - (n - 1) / 2) * (w / n) + J(C, 0.1), s * (d / 2 + 0.35), s > 0 ? PI : 0);
  if (o.brew) { for (const s of [-1, 1]) brew(C, F.X(s * w * 0.25, 0), top, F.Z(s * w * 0.25, 0), { fumes: C.chance(0.5), light: o.glow && s > 0 ? 4 : 0, color: o.glow ? undefined : C.brew }); dress(C, F, 0.6, d - 0.2, top, 'potion', { n: 1 }); }
  else dress(C, F, w - 0.2, d - 0.2, top, o.set || 'craft', { light: o.light ?? 'lantern', pri: o.pri, n: o.n ?? 3 });
  return F;
}
/** Cluster of loose props. */
export function cluster(C, x, z, names, o = {}) {
  const main = Array.isArray(names) ? names[0] : names, [w, , d] = C.size(main);
  const yaw = o.yaw ?? (C.circ ? C.r() * TAU : snap90(C.r() * 6) + C.jit(o.jit ?? 0.3));
  const p = C.try(main, x, z, yaw, { max: o.max ?? 2, gap: o.gap ?? 0.4 }); if (!p) return null;
  const F = new Frame(p[0], p[1], yaw);
  C.groups.push({ x: p[0], z: p[1], r: Math.max(w, d) / 2, w: 0.6 });
  const extra = o.extra || [];
  const k = o.k ?? C.r.int(1, 3);
  for (let i = 0; i < k && extra.length; i++) {
    const n = C.pick(extra), [ew, , ed] = C.size(n), a = C.r() * TAU, r = Math.max(w, d) / 2 + Math.max(ew, ed) / 2 + 0.05;
    C.try(n, p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, C.r() * TAU, { gap: 0.03, max: 0.6 });
  }
  if (TOP.get(main) && TOP.get(main) < 1.2) C.top(p[0], TOP.get(main), p[1]);
  return F;
}
/** Bed with nightstands, head to the wall. */
export function bedSet(C, name, o = {}) {
  const [w, h, d] = C.size(name), ns = o.stands ?? (w > 1.4 ? 2 : 1), foot = o.foot ?? C.chance(0.7);
  const W = w + ns * 0.62 + 0.2, D = d + (foot ? 0.75 : 0.1);
  let F = C.wgroup(W, D, { h: Math.max(h, 1.3), front: 0.5, near: o.near, far: o.far, score: o.score, walls: o.walls, center: o.center, weight: 1.5, tries: 20 });
  let k = ns, ft = foot;
  if (!F) { k = 0; ft = false; F = C.wgroup(w + 0.1, d + 0.1, { h: Math.max(h, 1.2), front: 0.3, near: o.near, far: o.far, tries: 20, weight: 1.5 }); }
  if (!F) return null;
  const off = k === 1 ? 0.3 * (o.sideSign || C.r.sign()) : 0;
  if (o.rug !== false && w > 1.3) rugIn(C, F, off, d * 0.75, w + 1.8, d * 0.9);
  else if (o.rug !== false && C.chance(0.5)) rugIn(C, F, off, d + 0.2, 1.6, 1.2);
  C.put(F, name, off, d / 2 + 0.08, 0, { t: o.t || C.ca });
  const sides = k === 2 ? [-1, 1] : k === 1 ? [-Math.sign(off)] : [];
  sides.forEach((s, i) => {
    const x = off + s * (w / 2 + 0.33);
    C.put(F, 'f_night', x, 0.3, 0);
    if (i === 0) { if (C.chance(0.4)) lampIn(C, F, x, 0.65, 0.3, { pri: o.pri ?? 1.5 }); else candlesIn(C, F, x, 0.65, 0.3, { kind: 'one', pri: o.pri ?? 1.5 }); }
    else if (C.chance(0.5)) C.on(F, 'f_c_books', x, 0.65, 0.3, undefined, { s: 0.8 }); else C.topIn(F, x, 0.65, 0.3);
  });
  if (ft) { const c = w > 1.4 ? C.pick(['f_coffer', 'f_ottoman', 'f_trunk']) : 'f_trunk'; C.put(F, c, off, d + 0.45, 0, c === 'f_ottoman' ? { t: C.cb } : {}); if (c !== 'f_ottoman') C.topIn(F, off + 0.2, TOP.get(c), d + 0.45); }
  return F;
}

/** Fill remaining open floor with a rotation of group builders. */
export function infill(C, builders, o = {}) {
  const max = o.max ?? 6, minR = o.minR ?? 1.8;
  let made = 0, fails = 0;
  const list = o.ordered ? builders : C.shuffle(builders);
  for (let i = 0; made < max && fails < 4 && i < max * 2 + 3; i++) {
    if (!C.rich(800)) break;
    const p = C.open(minR, o); if (!p) break;
    const yaw = o.yaw ? o.yaw(p[0], p[1]) : C.circ ? yawTo(p[0], p[1], C.cx, C.cz) : (C.chance(0.5) ? 0 : HP) + (C.chance(0.5) ? PI : 0);
    let ok = null;
    C.relax = 0;
    for (let k = 0; k < Math.min(4, list.length) && !ok; k++) ok = list[(i + k) % list.length](C, p[0], p[1], yaw, p[2]);
    if (!ok) { C.relax = 1; for (let k = 0; k < Math.min(3, list.length) && !ok; k++) ok = list[(i + k + 1) % list.length](C, p[0], p[1], yaw + HP, p[2]); }
    if (!ok && o.small) ok = o.small(C, p[0], p[1], yaw, p[2]);
    C.relax = 0;
    if (ok) { made++; fails = 0; } else { C.spend(p[0], p[1], 1.2); fails++; }
  }
  return made;
}
/** Standard options for infill builders. */
export const IN = { max: 1.2, anywhere: false, gap: 0.7 };

/** Line walls with a weighted list of props. */
export function lineWalls(C, names, n, o = {}) {
  let k = 0, miss = 0, last = null, run = 0;
  const hug = o.hug ?? 0.55;
  for (let i = 0; i < n * 2 && k < n && miss < 3; i++) {
    if (!C.rich(300)) break;
    const e = o.seq ? names[i % names.length] : C.pick(names);
    const [name, set] = Array.isArray(e) ? e : [e, o.set];
    const wo = { front: o.front ?? 0.6, pad: o.pad ?? 0.2, ...(o.wo || {}) };
    if (last && !wo.near && run < 3 && C.chance(hug)) { wo.near = last; wo.max = 5; wo.jit = 0.3; run++; } else run = 0;
    const G = set ? side(C, name, set, wo) : C.wprop(name, wo);
    if (!G && wo.max && !o.wo?.max) { last = null; continue; }
    if (G) { k++; miss = 0; last = [G.x, G.z]; if (!set && TOP.get(name) && TOP.get(name) < 1.5) C.top(G.x, TOP.get(name), G.z); o.then?.(G, name); } else miss++;
  }
  return k;
}
/** A contiguous run of the same wall prop. */
export function wallRun(C, names, n, o = {}) {
  const first = Array.isArray(names) ? names[0] : names, [w, h, d] = C.size(first);
  if (C.round) return lineWalls(C, [].concat(names), n, { front: 0.6, pad: 0.1, wo: o });
  for (let m = n; m >= 1; m = m > 2 ? m - 1 - (m > 3 ? 1 : 0) : m - 1) {
    const F = C.wall(w * m + 0.05 * m, d, { h, front: o.front ?? 0.7, tries: 6, ...o });
    if (!F) continue;
    for (let i = 0; i < m; i++) { const nm = Array.isArray(names) ? names[i % names.length] : names; C.put(F, nm, (i - (m - 1) / 2) * (w + 0.05), d / 2 + 0.07, 0); }
    return m;
  }
  return 0;
}
/** Scatter a few single props near walls or anywhere. */
export function accents(C, names, n, o = {}) {
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (!C.rich(200)) break;
    const nm = C.pick(names), [w, h, d] = C.size(nm);
    if (o.wall !== false && C.chance(o.wallP ?? 0.7)) { const F = C.wall(Math.max(w, d), Math.max(w, d), { h, off: 0.15, pad: 0.3, tries: 6 }); if (F) { C.put(F, nm, 0, Math.max(w, d) / 2 + 0.15, C.jit(o.jit ?? 0.6), { occ: true }); k++; continue; } }
    const p = C.any(w, d, null, { h, gap: o.gap ?? 0.6, tries: 10, edge: 0.4 });
    if (p) { C.prop(nm, p[0], p[1], p[2], { occ: true }); k++; }
  }
  return k;
}
/** Plants or seats under windows. */
export function underWindows(C, kind, p = 0.6) {
  for (const w of C.wins) {
    if (!C.chance(p) || !C.rich(200)) continue;
    const F = new Frame(w.x, w.z, w.yaw), k = Array.isArray(kind) ? C.pick(kind) : kind;
    if (k === 'seat') {
      const len = clamp(w.w, 1.3, 2.4), h = Math.min(0.45, w.sill - 0.1);
      if (!C.fits(F.X(0, 0.35), F.Z(0, 0.35), len, 0.55, F.yaw, { h, wall: true })) continue;
      C.solidIn(F, 0, 0.33, len, 0.52, h);
      C.geo(F, (g) => { g.m('filler_panel').c(C.wood); g.bx(-len / 2, 0, 0.06, len / 2, h - 0.08, 0.56, 'yz'); g.m('filler_wood').c(C.wood); g.bmm(-len / 2 - 0.03, h - 0.1, 0.05, len / 2 + 0.03, h - 0.06, 0.6, 0.01); g.m('filler_velvet').c(C.ca); g.bb(0, h - 0.02, 0.33, len - 0.06, 0.1, 0.48, 0.04, { soft: 0.9, wear: 0 }); g.c(C.cb); for (const s of [-1, 1]) g.in(s * (len / 2 - 0.25), h + 0.18, 0.25, [-0.2, -s * 0.5, 0], () => g.bb(0, 0, 0, 0.36, 0.36, 0.12, 0.05, { soft: 0.9, wear: 0 })); }, 200);
      C.seatIn(F, 0, 0.35, 0, 'bench', { height: h + 0.03 });
    } else if (k === 'plants') { for (const s of [-1, 1]) C.tryIn(F, C.pick(['f_fern', 'f_fern', 'plant']), s * w.w * 0.3, 0.5, C.r() * 3, { gap: 0.05, noZone: true }); }
    else { const [pw, ph, pd] = C.size(k); if (ph > w.sill + 0.1) continue; if (C.tryIn(F, k, 0, pd / 2 + 0.15, 0, { gap: 0.05 }) && TOP.get(k)) dress(C, F.sub(0, pd / 2 + 0.15), pw - 0.3, 0.4, TOP.get(k), k === 'f_books_l' ? 'study' : 'home', { n: 1 }); }
  }
}
