// Layout helpers shared by the room builders.
import { TAU, clamp, lerp } from '../../lib.js';
import { Frame, box, hit, PI, HP, yawTo, snap90, TOP } from './space.js';
import { ornament, banner, picture, wood, lampIn, standLight, rugIn, roundRug, dress, lantern, glowAt, brew, line, hang, canHang, hangTop, cloth } from './decor.js';
import { spot, IN, pair, nook } from './groups.js';
import { FIRE } from './mats.js';
import { both, hring, flatBlob, mound } from './model.js';

export const E = (C) => [C.entry.x, C.entry.z];
export const dE = (C, x, z) => Math.hypot(x - C.entry.x, z - C.entry.z);
export const dC = (C, x, z) => Math.hypot(x - C.cx, z - C.cz);
export const dW = (C, x, z) => { let m = 30; for (const w of C.wins) m = Math.min(m, Math.hypot(w.x - x, w.z - z)); return m; };
export const dG = (C, x, z) => { let m = 30; for (const g of C.groups) m = Math.min(m, Math.hypot(g.x - x, g.z - z) - g.r); return m; };

/** Scores for choosing where a group goes. */
export const SC = {
  far: (C) => (x, z) => dE(C, x, z) + C.r() * 2,
  near: (C) => (x, z) => -dE(C, x, z) + C.r() * 2,
  mid: (C) => (x, z) => -dC(C, x, z) * 1.2 + C.r() * 1.5,
  win: (C) => (x, z) => (C.wins.length ? -dW(C, x, z) : dE(C, x, z) * 0.5) + C.r() * 2,
  apart: (C) => (x, z) => Math.min(dG(C, x, z), 7) + C.r() * 2.5,
  any: (C) => () => C.r() * 5,
  to: (C, tx, tz, j = 1.5) => (x, z) => -Math.hypot(x - tx, z - tz) + C.r() * j,
};
/** Options that place a group by score. */
export const at = (score, o = {}) => ({ score, gap: 0.8, ...o });

/** Axis frame whose +Z points away from the entrance. */
export function inward(C) {
  let yaw;
  if (C.circ) yaw = yawTo(C.entry.x, C.entry.z, 0, 0);
  else {
    const long = C.w >= C.dp ? HP : 0;
    const e = yawTo(C.entry.x, C.entry.z, C.cx, C.cz);
    const aspect = C.L / Math.max(C.D, 0.1);
    yaw = aspect > 1.25 ? long : snap90(e);
    const F = C.axis(yaw);
    if (F.l(C.entry.x, C.entry.z)[1] > 0) yaw += PI;
  }
  return C.axis(yaw);
}
export const faceIn = (C) => (x, z) => C.faceSnap(x, z, C.entry.x, C.entry.z);
export const faceMid = (C) => (x, z) => C.faceSnap(x, z, C.cx, C.cz);
export const focus = (C, F, y = 1.1) => { if (F && !C.focus) C.focus = [F.x, y, F.z]; return F; };

/** A group builder bound to options, for infill. */
export const B = (fn, o = {}) => (C, x, z, yaw) => fn(C, x, z, yaw, { ...IN, ...o });
export const BR = (fn, o = {}) => (C, x, z) => fn(C, x, z, { ...IN, ...o });

/** Walk a lattice over the main axis and call fn(x,z,yaw,i,j) at each cell. */
export function lattice(C, F, px, pz, fn, o = {}) {
  const ext = C.rect ? 0 : 2.5, hw = F.hw + ext - (o.mx ?? 1), hl = F.hl + ext - (o.mz ?? 1);
  const nx = o.nx ?? Math.max(1, Math.floor((hw * 2) / px) + (o.plus ?? 0)), nz = o.nz ?? Math.max(1, Math.floor((hl * 2) / pz) + (o.plus ?? 0));
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cells.push([(i - (nx - 1) / 2) * px + (o.ox || 0) + (o.stag && j % 2 ? px / 2 : 0), (j - (nz - 1) / 2) * pz + (o.oz || 0), i, j]);
  const order = o.order ? cells.sort((a, b) => o.order(a) - o.order(b)) : o.shuffle ? C.shuffle(cells) : cells;
  let n = 0;
  for (const [lx, lz, i, j] of order) {
    if (n >= (o.max ?? 99) || !C.rich(500)) break;
    if (fn(F.X(lx, lz), F.Z(lx, lz), F.yaw + (o.rot || 0), i, j)) n++;
  }
  return n;
}

/** Desk pushed against a wall (or under a window), sitter facing the wall. */
export function wallDesk(C, o = {}) {
  const t = o.table || C.pick(['f_table_s', 'f_wdesk_b', 'f_table_s', 'f_carrel']);
  const [w, h, d] = C.size(t);
  let F = null;
  if (o.win !== false && t !== 'f_carrel') for (const win of C.shuffle(C.wins)) {
    if (win.sill < h - 0.05) continue;
    const G = new Frame(win.x, win.z, win.yaw);
    if (C.fits(G.X(0, 0.1 + (d + 0.8) / 2), G.Z(0, 0.1 + (d + 0.8) / 2), w, d + 0.8, G.yaw, { h, wall: true, gap: 0.1 })) { F = G; if (win.fW) win.fW.used.push({ u0: win.fu - w / 2, u1: win.fu + w / 2, y0: 0, y1: h }); break; }
  }
  F ||= C.wall(w + 0.1, d + 0.8, { h: Math.max(h, 1.1), near: o.near, far: o.far, score: o.score, tries: 12 });
  if (!F) return null;
  const G = F.sub(0, d / 2 + 0.1, PI);
  C.put(G, t, 0, 0, 0);
  C.put(G, o.chair || C.plan.chair, C.jit(0.1), -d / 2 - 0.35, C.jit(0.25));
  C.occupy(F.X(0, (d + 0.8) / 2), F.Z(0, (d + 0.8) / 2), w, d + 0.8, F.yaw, 1);
  const top = TOP.get(t);
  if (top) dress(C, G.sub(0, t === 'f_wdesk_b' || t === 'f_carrel' ? -0.1 : 0), w - 0.2, 0.5, top, o.set || 'study', { light: o.light ?? 'lamp', pri: o.pri ?? 1.2, n: 1 });
  return G;
}
/** Row of single work places along a wall: carrels, scribe desks, drafting tables. */
export function wallRow(C, t, n, o = {}) {
  const [w, h, d] = C.size(t), ch = o.chair || (t === 'f_scribe' || t === 'f_draft' ? 'f_stool_hi' : C.plan.chair);
  let k = 0, last = o.near;
  for (let i = 0; i < n; i++) {
    const F = C.wall(w + (o.sp ?? 0.3), d + 0.75, { h: Math.max(h, 1.1), near: last, pad: 0.02, tries: 10, jit: 0.2 });
    if (!F) break;
    last = [F.x, F.z];
    const G = F.sub(0, d / 2 + 0.1, PI);
    C.put(G, t, 0, 0, 0); C.put(G, ch, 0, -d / 2 - 0.35, C.jit(0.2));
    C.occupy(F.X(0, (d + 0.75) / 2), F.Z(0, (d + 0.75) / 2), w, d + 0.75, F.yaw, 1.2);
    const top = TOP.get(t);
    if (top) dress(C, G.sub(0, -0.1), w - 0.3, 0.45, top, o.set || 'study', { light: i % 2 ? false : o.light || 'lamp', n: 1, pri: 1 });
    k++;
  }
  return k;
}
/** Island of back-to-back single desks. */
export function deskIsland(C, x, z, yaw, o = {}) {
  const t = o.t || 'f_carrel', [w, h, d] = C.size(t), n = o.n || 2, ch = o.chair || (t === 'f_scribe' || t === 'f_draft' ? 'f_stool_hi' : C.plan.chair);
  const F = spot(C, x, z, n * (w + 0.1), d * 2 + 1.5, yaw, { h, ...o }); if (!F) return null;
  for (const s of [0, 1]) for (let i = 0; i < n; i++) {
    const G = F.sub((i - (n - 1) / 2) * (w + 0.1), (s ? 1 : -1) * (d / 2 + 0.03), s ? PI : 0);
    C.put(G, t, 0, 0, 0); C.put(G, ch, C.jit(0.08), -d / 2 - 0.35, C.jit(0.25));
    const top = TOP.get(t);
    if (top) dress(C, G.sub(0, -0.1), w - 0.3, 0.45, top, o.set || 'study', { light: (i + s) % 2 ? false : 'lamp', n: 1, pri: 1.2 });
  }
  return F;
}
/** A free-standing table without (or with few) seats. */
export function bench(C, x, z, yaw, o = {}) {
  const t = o.t || 'f_trestle', [w, , d] = C.size(t);
  const F = spot(C, x, z, w + 0.1, d + (o.pad ?? 0.3), yaw, { h: 1.2, ...o }); if (!F) return null;
  if (o.rug) rugIn(C, F, 0, 0, w + 1.6, d + 1.8);
  C.put(F, t, 0, 0, 0);
  const top = TOP.get(t);
  if (o.fill) o.fill(F, top, w, d); else dress(C, F, w - 0.2, d - 0.15, top, o.set || 'craft', { light: o.light ?? 'lantern', n: o.n ?? Math.max(2, Math.round(w * 1.3)), pri: o.pri });
  return F;
}
/** Single prop as a group. */
export function one(C, x, z, yaw, o = {}) {
  const n = Array.isArray(o.n) ? C.pick(o.n) : o.n, [w, h, d] = C.size(n), pad = o.pad ?? 0.2;
  const F = spot(C, x, z, w + pad, d + pad, yaw + (o.jit ? C.jit(o.jit) : 0), { h, ...o }); if (!F) return null;
  if (o.rug) rugIn(C, F, 0, 0, w + 1.8, d + 1.8);
  C.put(F, n, 0, 0, 0, o.po || {});
  return F;
}
/** Loose heap of several props packed around a main piece. */
export function heap(C, x, z, yaw, o = {}) {
  const list = o.names, main = o.main || C.pick(list), [mw, mh, md] = C.size(main);
  const s = Math.max(o.size || 3, Math.max(mw, md) + 0.2);
  let F = null, S = s;
  for (const k of [1, 0.8]) { S = Math.max(s * k, Math.max(mw, md) + 0.1); F = spot(C, x, z, S, S * 0.85, yaw, { h: Math.min(o.h ?? 1.4, Math.max(mh, 1)), ...o }); if (F) break; }
  if (!F) return null;
  const placed = [];
  const add = (n, lx, lz, a) => {
    const [w, h, d] = C.size(n), sh = o.pack ?? 0.9, b = box(lx, lz, w * sh, d * sh, a);
    const ext = Math.abs(b.c) * b.hw + Math.abs(b.s) * b.hd, ext2 = Math.abs(b.s) * b.hw + Math.abs(b.c) * b.hd;
    if (placed.length && (Math.abs(lx) + ext > S / 2 + 0.15 || Math.abs(lz) + ext2 > S * 0.425 + 0.15)) return false;
    if (placed.some((p) => hit(b, p, 0.02))) return false;
    if (h > 1.3 && C.ceilAt(F.X(lx, lz), F.Z(lx, lz)) < h + 0.1) return false;
    placed.push(b);
    C.put(F, n, lx, lz, a, { occ: true, ...(o.po || {}) });
    if (TOP.get(n) && TOP.get(n) < 1.3 && placed.length % 2 === 0) C.topIn(F, lx, TOP.get(n), lz);
    return true;
  };
  add(main, C.jit(0.2), o.pack ? 0 : -S * 0.425 + md / 2 + 0.05, C.jit(o.tidy ? 0.05 : 0.25));
  const k = (o.k || 5) + 2;
  for (let i = 0; i < 26 && placed.length < k; i++) {
    const n = C.pick(list), a = o.tidy ? (C.chance(0.6) ? 0 : HP) + C.jit(0.08) : C.r() * TAU;
    add(n, C.jit(S / 2), C.jit(S * 0.425), a);
  }
  return F;
}

/** A bed of greenery. */
export function grove(C, x, z, yaw, o = {}) {
  if (typeof o !== 'object') o = {};
  let F = null, s = o.size || 2.6;
  for (const k of [1, 0.75, 0.55]) { s = (o.size || 2.6) * k; F = spot(C, x, z, s, s * 0.9, yaw, { ...IN, h: k < 0.7 ? 1.9 : 2.4, gap: 0.6, ...o }); if (F) break; }
  if (!F) return null;
  const main = s < 1.8 ? C.pick(['f_palm', 'f_shrub']) : o.main || C.pick(['f_tree', 'f_palm', 'f_tree', 'f_shrub']);
  C.put(F, main, C.jit(0.15), C.jit(0.1), C.r() * TAU);
  const n = s < 1.8 ? 2 : s < 2.3 ? 4 : 6, a0 = C.r() * TAU, r = s * 0.34;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + C.jit(0.25), d = r * C.range(0.9, 1.15);
    const nm = C.pick(o.names || ['f_fern', 'f_fern', 'f_shrub', 'f_topiary', 'f_fern', 'f_palm']);
    C.put(F, nm, Math.cos(a) * d, Math.sin(a) * d * 0.9, C.r() * TAU, { s: C.range(0.75, 1.0) });
  }
  return F;
}
/** Timber frame with two roosting bars and a few owls. */
export function roost(C, x, z, yaw, o = {}) {
  const F = spot(C, x, z, 2.5, 1.1, yaw, { ...IN, h: 2.5, ...o }); if (!F) return null;
  C.put(F, 'f_roost', 0, 0, 0);
  for (let i = 0; i < 6; i++) if (C.chance(0.5)) C.on(F, 'owl', ((i % 3) - 1) * 0.7 + C.jit(0.12), i < 3 ? 1.98 : 1.28, i < 3 ? -0.15 : 0.18, C.jit(0.5) + (C.chance(0.3) ? PI : 0));
  return F;
}
/** Iron brazier. */
export function brazier(C, x, z, o = {}) {
  const p = o.force ? [x, z] : C.find(x, z, 0.9, 0.9, 0, { h: 1.2, gap: 0.4, max: o.max ?? 2 }); if (!p) return null;
  [x, z] = p;
  C.post(x, z, 0.42, 1.1);
  C.raw((g) => {
    g.m('filler_iron').c(1);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.tube([[x + Math.cos(a) * 0.4, 0, z + Math.sin(a) * 0.4], [x + Math.cos(a) * 0.15, 0.5, z + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.3, 0.95, z + Math.sin(a) * 0.3]], 0.025, { seg: 4 }); }
    g.lathe([[0, 0.8], [0.25, 0.85], [0.42, 1.05], [0.44, 1.1], [0.4, 1.1], [0.2, 0.92], [0, 0.9]], { x, z, seg: 12 });
    g.m('filler_coals').c(0.5).ball(x, 1.0, z, 0.36, 8, 0.3);
  }, 250);
  const f = C.R.sprite('fire', x, 1.02, z, 0.28, 0.55, { i: 0.6, color: o.tint, min: 0.6 });
  const it = C.R.flame(f, { kind: 'torch', tags: ['brazier'] }); C.nFlame++;
  C.lamps.push({ x, y: 2.1, z, i: (o.i || 18) * 0.8, r: o.r || 11, color: o.color || FIRE, pri: o.pri ?? 3, item: it, fl: 0.2, mode: 'fire' });
  C.groups.push({ x, z, r: 1, w: 1 });
  return new Frame(x, z, 0);
}
/** Pot-bellied stove with a flue to the ceiling. */
export function stove(C, x, z, o = {}) {
  const p = o.force ? [x, z] : C.find(x, z, 0.9, 0.9, 0, { h: 2.6, gap: 0.5, max: o.max ?? 2.5 }); if (!p) return null;
  if (!canHang(C, p[0], p[1], 0.2)) return null;
  C.hangs.push([p[0], p[1], 0.5]);
  C.prop('f_stove', p[0], p[1], o.yaw ?? yawTo(p[0], p[1], C.cx, C.cz));
  const top = hangTop(C, p[0], p[1]);
  if (top > 2.6) C.raw((g) => { g.m('filler_iron').c(1); g.cyl(p[0], 2.55, p[1], 0.08, 0.08, top - 2.5, 10, 0); }, 20);
  glowAt(C, p[0], 1.2, p[1] + 0.01, FIRE, { i: 10, r: 8, pri: 2.5, mode: 'fire', fl: 0.15 });
  return new Frame(p[0], p[1], 0);
}
/** Big cauldron station. */
export function cauldronSet(C, x, z, o = {}) {
  const F = spot(C, x, z, 1.8, 1.8, 0, { h: 1.2, ...o }); if (!F) return null;
  brew(C, F.x, 0, F.z, { big: true, light: o.light ?? 9, pri: o.pri ?? 2.5, color: o.color });
  C.R.sprite('fire', F.x, 0.05, F.z, 0.4, 0.35, { i: 0.8, always: true });
  return F;
}
/** Telescope in front of windows. */
export function scopes(C, n = 2) {
  let k = 0;
  for (const w of C.shuffle(C.wins)) {
    if (k >= n) break;
    const x = w.x + w.nx * 1.5, z = w.z + w.nz * 1.5;
    if (C.try('f_scope', x, z, w.yaw + PI + C.jit(0.3), { max: 0.6, noZone: true, gap: 0.2 })) k++;
  }
  return k;
}
/** Owl on a perch. */
export function perch(C, x, z, o = {}) {
  const yaw = C.r() * TAU, p = o.force ? [x, z] : C.try('f_perch', x, z, yaw, { max: o.max ?? 1.5, gap: 0.3 });
  if (!p) return null;
  if (o.force) C.prop('f_perch', x, z, yaw);
  if (o.owl ?? C.chance(0.7)) C.item('owl', p[0] + Math.cos(yaw) * 0.15, 1.62, p[1] - Math.sin(yaw) * 0.15, yaw + C.jit(0.5), { t: C.pick([[0.8, 0.78, 0.72], [0.45, 0.32, 0.2], [0.5, 0.45, 0.4], [0.3, 0.22, 0.15]]) });
  return p;
}
/** Plinth against a wall. */
export function wallExhibit(C, o = {}) {
  const pl = o.plinth || C.plan.plinth;
  const G = C.wprop(pl, { h: 1.9, off: 0.15, pad: o.pad ?? 0.5, front: o.front ?? 0.5, clear: o.clear, near: o.near, far: o.far, tries: o.tries ?? 8, max: o.max });
  if (!G) return null;
  const y = TOP.get(pl), what = o.what || C.pick(o.set || ['bust', 'f_bust', 'f_amphora']);
  if (what === 'vase!') { C.R.breakable('f_amphora', G.x, y, G.z, G.yaw, { s: 0.75, tint: C.tintOf('f_amphora') }); C.nBreak++; C.tris += 220; }
  else C.item(what, G.x, y, G.z, G.yaw, { s: what === 'f_amphora' ? 0.75 : what.startsWith('trophy') ? 1.3 : what === 'crystal_ball' ? 1.6 : what === 'bust' ? 1.1 : 1 });
  return G;
}
/** Overhead lines across the room. */
export function lines(C, kind, n = 2, o = {}) {
  const F = o.F || C.axis(C.w >= C.dp ? HP : 0);
  const y = o.y || Math.min(kind === 'cloth' ? 3.9 : 3.7, C.ceilAt(C.cx, C.cz) - 0.7);
  if (y < (kind === 'cloth' ? 3.6 : 3.2)) return 0;
  const half = Math.min(o.half || 3.5, F.hw - 1.2); if (half < 1) return 0;
  let k = 0;
  for (let i = 0; i < n * 2 && k < n; i++) {
    const lz = lerp(-F.hl + 2, F.hl - 2, ((i * 0.618 + C.r() * 0.2 + 0.3) % 1)), lx = C.jit(Math.max(0, F.hw - half - 1));
    const a = F.p(lx - half, lz), b = F.p(lx + half, lz);
    if (line(C, a[0], a[1], b[0], b[1], y, kind)) k++;
  }
  return k;
}
export function hangs(C, name, n, y, hook, o = {}) {
  const g = C.grid(); if (!g.length) return;
  let k = 0;
  for (let i = 0; i < n * 4 && k < n; i++) { const q = g[(C.r() * g.length) | 0]; if (q.ins > 1.2 && hang(C, name, q.x, y + C.jit(0.25), q.z, hook, { r: 0.7, ...o })) k++; }
}
/** Banners hung across a room from the ceiling. */
export function crossBanners(C, F, n, banner) {
  const y = Math.min(C.ceilAt(C.cx, C.cz) - 0.4, 5);
  if (y < 4.2) return;
  for (let i = 0; i < n; i++) {
    const lz = lerp(-F.hl * 0.6, F.hl * 0.6, n === 1 ? 0.5 : i / (n - 1)), lx = (i % 2 ? 1 : -1) * Math.min(F.hw * 0.45, 3);
    const G = F.sub(lx, lz, PI);
    if (!canHang(C, G.x, G.z, 0.7)) continue;
    C.hangs.push([G.x, G.z, 0.7]);
    const h = Math.min(1.8, y - 2.6), top = hangTop(C, G.x, G.z);
    banner(C, G, y - h - 0.3, 1.0, h, { two: true, z: 0 });
    C.geo(G, (g) => { g.m('filler_iron').c(1); both((s) => g.rod([s * 0.4, y - 0.28, 0], [s * 0.4, top, 0], 0.01, 0.01, 3, false)); }, 12);
  }
}
/** Low inlaid floor medallion. */
export function medallion(C, x, z, r, o = {}) {
  if (C.inside(x, z) < r + 0.2) r = C.inside(x, z) - 0.3;
  if (r < 1 || (C.obs.length && C.obsD(x, z) < r)) return false;
  const n = o.n || C.pick([8, 12, 16]), m1 = o.m1 || 'filler_brass', m2 = o.m2 === 'filler_navy' || !o.m2 ? 'filler_inlay' : o.m2;
  C.rugs.push(box(x, z, r * 1.5, r * 1.5, 0));
  C.raw((g) => {
    g.m(m2).c(1); g.disc(x, 0.008, z, r, 36);
    g.m(m1).c(0.55); hring(g, x, 0.011, z, r * 0.95, r * 0.97, 36); hring(g, x, 0.011, z, r * 0.9, r * 0.91, 36); hring(g, x, 0.011, z, r * 0.55, r * 0.565, 28); hring(g, x, 0.011, z, r * 0.74, r * 0.75, 32);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = (PI / n) * 0.7, L = r * (i % 2 ? 0.55 : 0.86); g.m(i % 2 ? 'filler_stone' : m1).c(i % 2 ? 0.7 : 0.5); g.face([x, 0.013 + (i % 2) * 0.001, z], [x + Math.cos(a - d) * r * 0.25, 0.013 + (i % 2) * 0.001, z + Math.sin(a - d) * r * 0.25], [x + Math.cos(a) * L, 0.013 + (i % 2) * 0.001, z + Math.sin(a) * L], [x + Math.cos(a + d) * r * 0.25, 0.013 + (i % 2) * 0.001, z + Math.sin(a + d) * r * 0.25], [0, 1, 0]); }
  }, 300);
  return true;
}
/** Flat irregular patches on the floor. */
export function patches(C, mat, n, r0 = 0.8, r1 = 2, o = {}) {
  const g = C.grid(); if (!g.length) return;
  const pts = [];
  for (let i = 0; i < n; i++) { const q = g[(C.r() * g.length) | 0]; const r = Math.min(C.range(r0, r1), q.ins / 1.3); if (r > 0.3) pts.push([q.x, q.z, r]); }
  C.raw((G, R, d) => { pts.forEach(([x, z, r], i) => { d.m(mat).c(o.k ?? 1); if (o.h) mound(d, x, z, r, o.h * (0.6 + R() * 0.6), R, 1, 0.7 + R() * 0.5); else flatBlob(d, x, 0.006 + (i % 5) * 0.0015, z, r, R, 1, 0.6 + R() * 0.6, 14, 0.3); }); }, n * (o.h ? 30 : 14));
  return pts;
}
/** Put a compact grouping on a rug wherever a large stretch of floor is still bare. */
export function rugFill(C, n = 2) {
  for (let i = 0; i < n; i++) {
    if (!C.rich(600)) break;
    const p = C.open(1.7); if (!p) break;
    const yaw = C.faceSnap(p[0], p[1]), o = { max: 1.5, anywhere: false, gap: 0.6 };
    const k = C.r.int(0, 3);
    let F = null;
    if (k === 0) F = pair(C, p[0], p[1], yaw, o);
    else if (k === 1) { F = spot(C, p[0], p[1], 2.3, 1.9, yaw, o); if (F) { rugIn(C, F, 0, 0.1, 2.8, 2.3); C.put(F, C.plan.armchair || 'f_wing', -0.45, -0.2, 0.3, { t: C.cb }); C.put(F, 'f_pouf', -0.2, 0.65, 0); C.put(F, 'f_side', 0.6, -0.3, 0); lampIn(C, F, 0.6, 0.62, -0.3, { pri: 0.8 }); C.put(F, 'f_fern', 0.8, 0.55, 0, { s: 0.8 }); } }
    else if (k === 2) { F = spot(C, p[0], p[1], 2.4, 1.6, yaw, o); if (F) { rugIn(C, F, 0, 0, 2.9, 2.1); C.put(F, 'f_chaise', -0.2, -0.2, 0); C.put(F, 'f_side', 1.0, 0.45, 0, { s: 0.9 }); C.on(F, 'f_c_books', 1.0, 0.56, 0.45, undefined, { s: 0.8 }); } }
    else { F = spot(C, p[0], p[1], 1.9, 1.9, yaw, o); if (F) { roundRug(C, F.x, F.z, 1.5); C.put(F, 'f_low_r', 0, 0, 0); for (let j = 0; j < 3; j++) { const a = j * 2.1; C.put(F, j ? 'f_pouf' : 'f_cushion', Math.sin(a) * 0.8, Math.cos(a) * 0.8, a + PI); } C.on(F, 'f_c_tea', 0, 0.41, 0); } }
    if (!F) F = nook(C, p[0], p[1], yaw, o) || one(C, p[0], p[1], yaw, { ...o, n: ['f_shrub', 'f_globe', 'f_booktower'], pad: 0.3 });
    if (!F) C.spend(p[0], p[1], 1.5);
  }
}
/** Partition across a long room, leaving a passage. */
export function partition(C, F, t, kind = 'f_screen_w') {
  const w = C.size(kind)[0], lz = t * F.hl;
  let k = 0;
  const n = Math.floor((F.hw * 2) / (w + 0.1));
  const skip = (C.r() * n) | 0;
  for (let i = 0; i < n; i++) {
    if (i === skip || (n > 4 && i === (skip + 3) % n)) continue;
    const lx = (i - (n - 1) / 2) * (w + 0.1);
    if (C.tryIn(F, kind, lx, lz, 0, { gap: 0.02 })) { k++; if (kind === 'f_stack_l') C.on(F, C.pick(['f_c_books', 'f_sprig', 'f_c_flowers']), lx + C.jit(0.6), 1.3, lz); }
  }
  return k;
}

// ------------------------------------------------------------------ composed arrangements
/** A sofa or settle backed onto a wall with a low table and flanking chairs. */
export function wallLounge(C, o = {}) {
  const sofa = o.sofa || 'f_sofa', [w, , d] = C.size(sofa);
  const F = C.wgroup(w + 1.6, 2.5, { h: 1.3, near: o.near, far: o.far, score: o.score, weight: 1.2, tries: 12 }); if (!F) return null;
  rugIn(C, F, 0, 1.7, w + 1.4, 2.4);
  C.put(F, sofa, 0, d / 2 + 0.12, 0, sofa === 'f_sofa' ? { t: C.ca } : {});
  const low = C.chance(0.6) ? 'f_low' : 'f_low_r';
  C.put(F, low, 0, 1.75, 0); dress(C, F.sub(0, 1.75), 0.9, 0.55, TOP.get(low), o.set || 'tea', { n: 1, light: C.chance(0.5) ? 'candle' : false });
  const s = C.r.sign();
  C.put(F, 'f_side', s * (w / 2 + 0.4), 0.45, 0); lampIn(C, F, s * (w / 2 + 0.4), 0.62, 0.45, { pri: 1.3 });
  if (C.chance(0.5)) standLight(C, F.X(-s * (w / 2 + 0.4), 0.45), F.Z(-s * (w / 2 + 0.4), 0.45), { force: true, pri: 0.8 }); else C.put(F, C.pick(['f_fern', 'f_booktower']), -s * (w / 2 + 0.42), 0.5, 0);
  if (C.chance(0.7)) C.tryIn(F, C.plan.armchair, s * 1.5, 2.9, -s * 2.4, { t: C.cb, max: 0.5, gap: 0.05 });
  ornament(C, o.orn || C.pick(['picture', 'salon', 'tapestry']), { near: [F.x, F.z], max: 1.2, y0: 1.5 });
  return F;
}
/** Sideboard or console flanked by chairs or plants, with something hung above. */
export function vignette(C, o = {}) {
  const t = o.t || C.pick(['f_sideboard', 'f_console', 'f_drawers', 'f_books_l', 'f_coffer']), [w, , d] = C.size(t);
  const fl = o.flank || C.pick(['f_chair_c', 'f_chair_d', 'f_fern', 'f_topiary', 'f_torchere', 'f_wing']);
  const fw = Math.max(0.6, C.size(fl)[0]);
  const F = C.wgroup(w + fw * 2 + 0.5, Math.max(d, 0.8) + 0.1, { h: 1.8, front: 0.5, near: o.near, far: o.far, tries: 10 }); if (!F) return null;
  C.put(F, t, 0, d / 2 + 0.08, 0);
  const top = TOP.get(t); if (top) dress(C, F.sub(0, d / 2 + 0.08), w - 0.2, 0.45, top, o.set || 'home', { n: 2, light: C.chance(0.6) ? C.pick(['candelabra', 'lamp', 'candle']) : false, lightAt: 'mid', pri: 1.2 });
  for (const s of [-1, 1]) { const x = s * (w / 2 + fw / 2 + 0.2), z = Math.max(0.4, C.size(fl)[2] / 2 + 0.12); if (fl === 'f_torchere') standLight(C, F.X(x, z), F.Z(x, z), { force: true, kind: fl, pri: 0.8 }); else C.put(F, fl, x, z, -s * 0.15, fl === 'f_chair_c' || fl === 'f_wing' ? { t: C.cb } : {}); }
  ornament(C, o.orn || C.pick(['picture', 'mirror', 'salon', 'tapestry']), { near: [F.x, F.z], max: 1.0 });
  return F;
}
/** Break up tall bare walls: a high rail with plates, shields, pennants or a second tier of pictures. */
export function upperWalls(C, kind) {
  if (C.round || C.h < 4.8) return;
  const t = C.ceil.type; if (t !== 'beams' && t !== 'flatbeams' && t !== 'coffer' && t !== 'flat') return;
  kind ||= C.pick(C.kind === 'quarters' ? ['swags', 'pictures', 'swags', 'rail'] : ['plates', 'pictures', 'pictures', 'none', 'rail', 'rail', 'pennants']);
  if (kind === 'none') return;
  const y = 3.35;
  let budget = C.perim * (kind === 'pennants' || kind === 'shields' ? 0.35 : 0.6);
  for (const W of C.shuffle(C.walls)) {
    if (budget <= 0 || W.len < 3) continue;
    for (const [a, b] of C.spans(W, y - 0.1, y + 1.0, { edge: 0.4 })) {
      const L = b - a; if (L < 2.2 || budget <= 0) continue;
      const p = W.pt((a + b) / 2), F = new Frame(p[0], p[1], W.yaw);
      if (C.obs.length && C.obsD(F.X(0, 0.4), F.Z(0, 0.4)) < 0.5) continue;
      budget -= L; W.used.push({ u0: a, u1: b, y0: y - 0.1, y1: y + 1 });
      const n = Math.max(1, Math.floor(L / (kind === 'plates' ? 0.55 : kind === 'pictures' ? 2.0 : 2.4)));
      if (kind === 'pictures') { for (let i = 0; i < n && C.rich(2000); i++) picture(C, F, y + 0.45, 0.6, 0.7, { x: -L / 2 + ((i + 0.5) * L) / n, dim: C.plan.worn ? 0.6 : 0 }); continue; }
      if (kind === 'swags') {
        const m = Math.max(1, Math.round(L / 1.8)), sw = L / m, yt = Math.min(C.h - 0.75, 4.3);
        if (yt < y + 0.4) continue;
        C.geo(F, (g) => {
          g.m('filler_gilt').c(0.7); g.bx(-L / 2, yt, 0, L / 2, yt + 0.07, 0.12, 'z');
          cloth(g, C.pal.a.map((v) => v * 0.55), 'filler_velvet');
          for (let i = 0; i < m; i++) {
            const x0 = -L / 2 + i * sw;
            g.surf(10, 6, (u, v) => { const s = Math.sin(u * PI); return [x0 + u * sw, yt - (1 - v) * (0.1 + 0.34 * s), 0.05 + 0.07 * s * (1 - v * 0.6) + 0.02 * Math.sin(v * 18.8)]; }, { facing: [0, 0, 1], ao: (u, v) => 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(v * 18.8)) });
          }
          g.m('filler_gilt').c(0.8);
          for (let i = 0; i <= m; i++) { const x = -L / 2 + i * sw; g.cyl(x, yt - 0.42, 0.1, 0.035, 0.012, 0.16, 5); g.bx(x - 0.006, yt - 0.27, 0.095, x + 0.006, yt, 0.105); }
        }, 60 * m + 200);
        continue;
      }
      if (kind === 'pennants') { for (let i = 0; i < n; i++) banner(C, F.sub(-L / 2 + ((i + 0.5) * L) / n, 0), y - 0.1, 0.6, 1.05, {}); continue; }
      C.geo(F, (g) => {
        wood(g, C); g.bmm(-L / 2, y - 0.05, 0, L / 2, y, kind === 'plates' ? 0.14 : 0.07, 0.01);
        if (kind === 'rail') { g.m('filler_gilt').c(0.6); g.vrect(-L / 2, y - 0.16, L / 2, y - 0.13, 0.01); return; }
        for (let i = 0; i < n; i++) {
          const x = -L / 2 + ((i + 0.5) * L) / n;
          if (kind === 'plates') { g.m(i % 3 ? 'filler_glaze' : 'filler_pewter').c(i % 3 ? [0.45, 0.52, 0.7] : [0.9, 0.9, 0.9]); g.in(x, y + 0.17, 0.06, [HP - 0.15, 0, 0], () => g.lathe([[0, 0], [0.1, 0], [0.16, 0.03], [0, 0.01]], { seg: 10 })); }
          else { cloth(g, i % 2 ? C.pal.a : C.pal.b, 'filler_weave'); g.in(x, y + 0.45, 0.02, [HP, 0, 0], () => g.cyl(0, 0, 0, 0.3, 0.3, 0.04, 12)); g.m('filler_brass').c(0.8); g.in(x, y + 0.45, 0.06, [HP, 0, 0], () => { g.torus(0, 0, 0, 0.3, 0.025, 12, 3); g.ball(0, 0, 0, 0.08, 6, 0.6); }); }
        }
      }, 60 + n * 80);
    }
  }
}
