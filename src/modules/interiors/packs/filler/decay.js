// Disused rooms and attics.
import { TAU, clamp, lerp } from '../../lib.js';
import { Frame, PI, HP, TOP, yawTo } from './space.js';
import { rugIn, candles, candlesIn, lantern, glowAt, brew, ornaments, curtains, hearth, blackboard, webs, grime, wallGrime, litter, line, canHang, cloth } from './decor.js';
import { spot, infill, IN, lineWalls, wallRun, tableSet } from './groups.js';
import { SC, at, inward, focus, B, lattice, bench, one, heap, perch, lines, patches, roost } from './common.js';
import { sigil } from './classroom.js';
import { X, both, mound, flatBlob, bush, foliage } from './model.js';
import { mul, grey, ct, GREENS, FIRE } from './mats.js';

const NOS = { seat: false };
const faded = (C, c) => ct(grey(mul(c, 0.8), 0.55));
const old = (C, x, z, y, names, o = {}) => heap(C, x, z, y, { ...IN, gap: 0.7, names, main: names.find((n) => C.size(n)[0] > 0.9 && C.chance(0.6)), size: 2.4, k: 3, po: NOS, ...o });
const JUNK = ['f_oldchair', 'f_toppled', 'f_crate', 'f_trunk', 'f_sheet', 'f_olddesk'];

/** Remains of a classroom: rows gone ragged. */
function oldRows(C, F, keep = 0.6, o = {}) {
  const ch = o.t;
  return lattice(C, F, 2.3, 2.0, (x, z, y) => {
    if (!C.chance(keep)) return null;
    const a = y + C.jit(o.jit ?? 0.25);
    const p = C.try('f_olddesk', x + C.jit(0.2), z + C.jit(0.2), a, { gap: 0.3, t: ch }); if (!p) return null;
    const G = new Frame(p[0], p[1], a);
    for (const s of [-0.33, 0.33]) { const k = C.r(); if (k < 0.45) C.tryIn(G, 'f_oldchair', s, -0.65, C.jit(0.6), { gap: 0, seat: false, t: ch }); else if (k < 0.65) C.tryIn(G, 'f_toppled', s, -0.9, C.r() * 6, { gap: 0, t: ch }); }
    if (C.chance(0.2)) C.on(G, C.pick(['f_c_books', 'f_c_study3', 'papers']), C.jit(0.3), 0.77, 0); else if (C.chance(0.2)) C.top(p[0], 0.77, p[1]);
    return G;
  }, { max: o.max ?? C.n(10, 4, 16), shuffle: true, oz: -0.8 });
}
function oldBoard(C, F) {
  const p = F.p(0, F.hl);
  const W = C.wall(3.2, 0.2, { flat: true, y0: 0.9, h: 2.7, near: p, max: 8 });
  if (W) { blackboard(C, W, 2.9, 1.3, 1.1, { kind: C.pick(['text', 'geo', 'grid']) }); C.focus ||= [W.x, 1.4, W.z]; C.viewDir = W.yaw + C.jit(0.5); return W; }
  return null;
}
/** A shaft of light falling through a broken ceiling. */
function breach(C, x, z, r = 1.3) {
  if (!canHang(C, x, z, r) || C.R.under) return false;
  const t = C.ceil.type; if (t !== 'flat' && t !== 'beams' && t !== 'flatbeams') return false;
  const y = C.h - 0.03, F = new Frame(x, z, C.w >= C.dp ? 0 : HP);
  C.hangs.push([x, z, r]);
  C.geo(F, (g, R) => {
    // ragged opening with daylight beyond, snapped joists across it
    const n = 14, pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = r * (0.75 + R() * 0.4); pts.push([Math.cos(a) * k * 1.2, Math.sin(a) * k * 0.85]); }
    g.m('filler_rooflight').c(0.35, 0.4, 0.5);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.face([0, 0, 0], [a[0], 0, a[1]], [b[0], 0, b[1]], null, [0, -1, 0]); }
    g.m('plaster_grey').c(0.5);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], k = 1.25 + R() * 0.3; g.face([a[0] * 0.95, -0.02, a[1] * 0.95], [b[0] * 0.95, -0.02, b[1] * 0.95], [b[0] * k, -0.01, b[1] * k], [a[0] * k, -0.01, a[1] * k], [0, -1, 0]); }
    g.m('filler_woodr').c(0.22, 0.2, 0.18);
    for (let i = -2; i <= 2; i++) {
      const px = i * r * 0.42, e = r * 1.05;
      if (i === 0 || i === 2) g.bar([px, -0.1, -e], [px, -0.12, e], 0.1, 0.16, 0);
      else { g.bar([px, -0.1, -e], [px + 0.05, -0.3 - R() * 0.7, -e * R() * 0.3], 0.1, 0.14, 0); g.bar([px, -0.1, e], [px - 0.05, -0.15 - R() * 0.5, e * (0.2 + R() * 0.4)], 0.1, 0.14, 0); }
    }
  }, 200, y);
  C.fx(null, (f) => f.shaft([x, y, z], [r * 0.7, 0, 0], [0, 0, r * 0.5], [0.8, -y, 0.5], { kind: 'beam', color: [0.6, 0.68, 0.85], a: 0.14, minK: 0.6 }));
  C.lamps.push({ x: x + 0.5, y: 2.6, z: z + 0.3, i: 12, r: 10, color: [0.65, 0.72, 0.95], pri: 3, fl: 0, mode: 'always' });
  return true;
}
/** Wild growth bursting through the floor. */
function growth(C, x, z, o = {}) {
  const s = o.s || 1, F = spot(C, x, z, 1.6 * s, 1.6 * s, 0, { h: 1.5, ...IN, ...o }); if (!F) return null;
  const top = Math.min(C.ceilAt(F.x, F.z) - 0.6, 3.6 * s), tree = o.tree ?? C.chance(0.6);
  C.post(F.x, F.z, tree ? 0.35 : 0.6 * s, tree ? 2.5 : 0.8);
  C.geo(F, (g, R) => {
    g.m('filler_soil').c(1); mound(g, 0, 0, 1.1 * s, 0.25, R); g.m('filler_moss').c(1); mound(g, 0.3, 0.2, 0.8 * s, 0.3, R);
    if (tree) {
      g.m('bark').c(0.8);
      const lean = (R() - 0.5) * 0.8;
      g.tube([[0, 0, 0], [lean * 0.3, top * 0.3, 0.1], [lean, top * 0.6, 0], [lean * 0.8, top * 0.8, 0.2]], (t) => 0.22 * (1 - t) + 0.05, { seg: 7 });
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(); g.tube([[0, 0.4, 0], [Math.cos(a) * 0.6, 0.15, Math.sin(a) * 0.6], [Math.cos(a) * 1.5, -0.02, Math.sin(a) * 1.5]], (t) => 0.1 * (1 - t) + 0.02, { seg: 4 }); }
      for (let i = 0; i < 8; i++) { const a = i * 2.4, r = i ? 0.5 + R() * 0.8 : 0, px = lean + Math.cos(a) * r, pz = Math.sin(a) * r, py = top * (0.65 + R() * 0.25); g.m('bark').c(0.8); g.rod([lean, top * 0.55, 0], [px, py, pz], 0.06, 0.03, 4, false); foliage(g, px, py, pz, 0.7 + R() * 0.3, R, 18, 0.65); }
    }
    bush(g, 0, 0.15, 0, 1.2 * s, 16, R, 0.9); bush(g, 0.6, 0.05, -0.4, 0.8, 8, R, 0.8);
    if (!tree) for (let i = 0; i < 3; i++) foliage(g, Math.cos(i * 2.1) * 0.35, 0.45 + i * 0.15, Math.sin(i * 2.1) * 0.35, 0.5 * s, R, 12);
  }, tree ? 1400 : 500);
  return F;
}
function campfire(C, x, z) {
  C.occupy(x, z, 1, 1, 0, 0.3);
  C.raw((g, R) => { g.m('filler_ash').c(1); flatBlob(g, x, 0.03, z, 0.5, R); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.m('filler_stone').c(0.6 + R() * 0.3); g.ball(x + Math.cos(a) * 0.45, 0.06, z + Math.sin(a) * 0.45, 0.1, 5, 0.7); } g.m('filler_coals').c(1); g.ball(x, 0.04, z, 0.3, 7, 0.3); g.m('filler_char'); for (let i = 0; i < 3; i++) g.rod([x + Math.cos(i * 2) * 0.3, 0.05, z + Math.sin(i * 2) * 0.3], [x, 0.35, z], 0.04, 0.03, 5); }, 300);
  const f = C.R.sprite('fire', x, 0.1, z, 0.3, 0.6, { min: 0.8 });
  const it = C.R.flame(f, { kind: 'torch' }); C.nFlame++;
  C.lamps.push({ x, y: 1.0, z, i: 16, r: 10, color: FIRE, pri: 3, item: it, fl: 0.25, mode: 'fire' });
}
/** Squatters' camp. */
function camp(C, x, z, o = {}) {
  const F = spot(C, x, z, 4.6, 4.2, C.r() * TAU, { h: 1, gap: 0.3, ...o });
  if (!F) { const S = spot(C, x, z, 2.6, 2.4, C.r() * 3, { h: 0.8, gap: 0.1 }); if (!S) return null; C.put(S, 'f_pallet', -0.7, 0, 0); C.put(S, 'f_crate', 0.7, -0.5, 0.3); candlesIn(C, S, 0.7, 0.7, -0.5, { kind: 'stubs', pri: 3, i: 10, r: 8, min: 0.8 }); C.put(S, 'f_cushion', 0.7, 0.6, 0); return S; }
  rugIn(C, F, 0, 0, 3.4, 3, { style: C.pick(['kilim', 'stripe', 'persian']), fade: 0.35 });
  if (o.fire ?? C.chance(0.5)) campfire(C, F.x, F.z);
  else { C.put(F, 'f_crate', 0, 0, 0.3); candlesIn(C, F, -0.1, 0.7, 0, { kind: 'stubs', pri: 3, i: 12, r: 9, min: 0.8 }); C.topIn(F, 0.25, 0.7, 0.1); }
  C.put(F, 'f_pallet', -1.7, 0.2, 0.15); C.put(F, 'f_pallet', 1.6, -0.5, -0.3);
  C.put(F, 'f_cushion', 0.2, 1.3, PI); C.put(F, 'f_pouf', -0.5, -1.3, 0.3); C.put(F, 'f_oldchair', 0.6, -1.4, -0.4);
  C.on(F, 'f_satchel', -1.0, 0, 1.5); C.on(F, 'f_c_books', 0.9, 0, 1.2); C.on(F, C.pick(['f_c_meal', 'f_c_potion', 'f_c_map']), 0.1, 0.03, -0.85);
  C.put(F, 'f_trunk', 1.5, 1.4, 0.4);
  return F;
}
function ritual(C, x, z, o = {}) {
  // the circle itself is flat, so only its heart needs clear floor
  const r = o.r || 2.6;
  const p = C.best(1.5, 1.5, 0, (px, pz, q) => -Math.hypot(px - C.cx, pz - C.cz) + Math.min(q.ins, r + 1) * 2 + C.r(), { h: 1.5, gap: 0.6, edge: Math.min(r, C.D / 2 - 1.2) > 0.5 ? Math.min(r * 0.8, C.D / 2 - 1.2) : 0.3 }) || C.best(1.4, 1.4, 0, SC.mid(C), { h: 1.2 });
  if (!p) return null;
  const F = C.claim(p[0], p[1], 1.5, 1.5, 0, { h: 1.2, weight: 3 });
  const R2 = Math.min(r, C.inside(F.x, F.z) - 0.3);
  const col = C.pick([[0.9, 0.35, 0.15], [0.3, 0.7, 0.6], [0.45, 0.55, 0.95], [0.85, 0.65, 0.3]]);
  sigil(C, F.x, F.z, R2 * 0.9, col);
  C.R.glow(F.x, 0.04, F.z, R2 * 1.2, [0, 1, 0], col, 0.07, { always: true });
  const n = C.pick([6, 7, 8]), a0 = C.r() * 6; let lit = 0;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU, px = F.x + Math.cos(a) * (R2 + 0.5), pz = F.z + Math.sin(a) * (R2 + 0.5);
    if (i % 2 === 0) C.try('f_rune', px, pz, yawTo(px, pz, F.x, F.z), { s: 0.85, gap: 0.2 });
    const qx = F.x + Math.cos(a + 0.35) * R2, qz = F.z + Math.sin(a + 0.35) * R2;
    if (C.free(qx, qz, 0.3, { path: 0.6 })) { candles(C, qx, 0, qz, { kind: 'stubs', pri: lit ? 0.5 : 2.5, i: 8, r: 7, min: 0.8, light: lit < 2 }); C.occupy(qx, qz, 0.5, 0.5, 0, 0.3); lit++; }
  }
  C.spend(F.x, F.z, R2 + 0.6);
  const k = C.r.int(0, 2);
  if (k === 0) { C.prop('f_plinth_d', F.x, F.z, 0); C.item('tome', F.x, 0.9, F.z, C.r() * 3, { s: 1.4 }); }
  else if (k === 1) brew(C, F.x, 0, F.z, { big: true, color: col });
  else { C.prop('f_lectern', F.x, F.z, a0); }
  C.R.sprite('orb', F.x, 1.9, F.z, 0.35, 0.35, { color: col, i: 1, always: true });
  C.R.sprite('sparkle', F.x, 1.2, F.z, r * 0.6, 1.5, { color: col, i: 0.5, always: true });
  glowAt(C, F.x, 2.0, F.z, col, { i: 9, r: 8, pri: 3 });
  return F;
}

export function disused(C) {
  const arch = C.arch, F = inward(C);
  C.ca = faded(C, C.pal.a); C.cb = faded(C, C.pal.b); C.cc = faded(C, C.pal.c);
  let wl = ['f_brokencase', 'f_deskstack', 'f_deskstack2', 'f_cupboard', 'f_sheet_t'], extra = [(C, x, z, y) => old(C, x, z, y, JUNK)], lit = ['f_litter', 'f_spill', 'f_debris'], orn = ['picture', 'chart'], nfill = C.n(24, 2, 8), nw = C.n(20, 3, 11);

  switch (arch) {
    case 'abandoned': {
      oldBoard(C, F);
      const p = F.p(C.jit(1), F.hl - 2.2); const T = one(C, p[0], p[1], F.yaw + C.jit(0.3), { n: 'f_table', max: 2, gap: 0.2 });
      if (T) { C.on(T, 'f_c_books', 0.4, 0.78, 0); C.topIn(T, -0.4, 0.78, 0); C.tryIn(T, 'f_toppled', 0, 0.9, 1); focus(C, T); }
      if (C.chance(0.6)) { oldRows(C, F, C.range(0.6, 0.9), { max: C.n(8, 5, 20) }); }
      else { // shoved against the walls
        for (let i = 0; i < 3; i++) wallRun(C, C.pick([['f_deskstack', 'f_deskstack'], 'f_deskstack2']), 3, { front: 0.5 });
        oldRows(C, F, 0.2, { jit: 1.2, max: 5 });
      }
      extra = [(C, x, z, y) => old(C, x, z, y, ['f_oldchair', 'f_toppled', 'f_olddesk'], { main: C.pick(['f_chairpile', 'f_deskstack2']) })];
      wl = ['f_brokencase', 'f_deskstack', 'f_cupboard', 'f_books_l']; orn = ['chart', 'notices', 'clock'];
      break;
    }
    case 'shrouded': {
      hearth(C, { cold: true, seats: false, front: 1.5, over: C.pick(['picture', 'mirror', 'panel']) });
      const S = spot(C, null, null, 4, 3.4, F.yaw, at(SC.mid(C), { gap: 0.4 }));
      if (S) { rugIn(C, S, 0, 0, 4.4, 3.8); C.put(S, 'f_sheet_l', 0, -1, 0); C.put(S, 'f_sheet', -1.4, 0.6, 1.3); C.put(S, 'f_sheet', 1.4, 0.7, -1.6); C.put(S, 'f_low', 0, 0.5, 0.1); C.topIn(S, 0.2, 0.44, 0.5); C.on(S, 'f_c_books', -0.25, 0.44, 0.5); focus(C, S); }
      curtains(C, { torn: true, max: 4 });
      wl = ['f_sheet_t', 'f_sheet_l', 'f_sheet_t', 'f_clock', 'f_frames', 'f_sheet_f'];
      extra = [(C, x, z, y) => old(C, x, z, y, ['f_sheet', 'f_sheet_f', 'f_sheet'], { main: 'f_sheet_l', size: 3 }), B(one, { n: ['f_sheet_f', 'f_harpsi', 'f_sheet_l'], jit: 0.6, pad: 0.6 })];
      lit = ['f_litter', 'f_leaves']; orn = ['picture', 'tapestry', 'mirror'];
      break;
    }
    case 'collapse': {
      const S = one(C, null, null, C.r() * 3, at(SC.mid(C), { n: 'f_heap', gap: 0.3 }));
      if (S) { focus(C, S); breach(C, S.x, S.z, 1.5); C.try('f_beam', S.x + 2.2, S.z, C.r() * 3, { max: 2 }); }
      extra = [B(one, { n: ['f_beam', 'f_column', 'f_heap'], jit: 1.5, gap: 0.6 }), (C, x, z, y) => old(C, x, z, y, ['f_toppled', 'f_blocks', 'f_olddesk', 'f_crate'])];
      oldRows(C, F, 0.2, { jit: 1, max: 4 });
      wl = ['f_brokencase', 'f_blocks', 'f_deskstack2', 'f_lumber']; lit = ['f_debris', 'f_planks', 'f_debris', 'rubble'];
      break;
    }
    case 'overgrown': {
      const S = growth(C, null, null, { anywhere: true, score: SC.mid(C), tree: true, s: 1.2, gap: 0.5 });
      if (S) { focus(C, S, 1.6); if (!breach(C, S.x, S.z, 1.4)) glowAt(C, S.x + 1, 2.8, S.z, [0.55, 0.8, 0.6], { i: 10, r: 9, pri: 2.5 }); }
      ornaments(C, 'ivy', C.n(10, 5, 14), { pad: 0.3 });
      patches(C, 'filler_moss', C.n(10, 5, 16), 0.7, 1.8, { h: 0.04 });
      oldRows(C, F, 0.25, { jit: 0.8, max: 5 });
      extra = [(C, x, z) => growth(C, x, z, { s: C.range(0.7, 1.1) }), (C, x, z) => growth(C, x, z, { tree: false }), B(one, { n: ['f_column', 'f_statue_d', 'f_stonebench'], jit: 1, po: NOS })];
      wl = ['f_brokencase', 'f_planter', 'f_stonebench']; nw = 3; lit = ['f_leaves', 'f_leaves', 'f_debris']; orn = ['ivy'];
      const m = C.pick([[0.3, 0.8, 0.6], [0.4, 0.6, 1.0], [0.9, 0.6, 0.25]]);
      for (let i = 0; i < 6; i++) { const p = C.any(0.6, 0.6, 0, { gap: 0.1 }); if (p) { C.item('f_mush', p[0], 0, p[1], undefined, { t: m, s: C.range(0.8, 1.5) }); if (i < 2) glowAt(C, p[0], 0.8, p[1], m, { i: 4, r: 5 }); } }
      break;
    }
    case 'hideout': {
      C.ca = ct(C.pal.a); C.cb = ct(C.pal.b);
      focus(C, camp(C, null, null, { score: SC.far(C) }), 0.8);
      if (C.chance(0.6)) lines(C, C.pick(['bunting', 'cloth', 'papers']), 1);
      if (C.area > 110) { const p = C.open(2); if (p) tableSet(C, p[0], p[1], F.yaw, { ...IN, mixed: ['f_oldchair', 'f_chair_b', 'f_stool'], set: C.pick(['study', 'potion', 'meal']), light: 'candle', pri: 2, skip: 0.3 }); }
      for (let i = 0; i < 2; i++) wallRun(C, 'f_deskstack2', 2);
      oldRows(C, F, 0.2, { jit: 1, max: 4 });
      orn = ['notices', 'banner', 'chart']; lit = ['f_litter', 'f_spill', 'f_satchel'];
      break;
    }
    case 'hoard': {
      const all = ['f_chairpile', 'f_deskstack', 'f_bookpile', 'f_trunks', 'f_crates_t', 'f_sheet_t', 'f_statue_d', 'f_wardrobe', 'f_cauldrons', 'f_frames', 'f_globe', 'f_armour', 'f_harp', 'f_clock', 'f_sheet_f', 'f_bundles', 'f_cage'];
      const small = ['f_oldchair', 'f_booktower', 'f_crate', 'f_trunk', 'f_sheet', 'f_rolls', 'f_pots', 'f_mirror', 'f_mannequin', 'f_drum'];
      const H = (C, x, z, y) => old(C, x, z, y, small, { main: C.pick(all), size: 2.8, k: 6, gap: 0.7, h: 2.3 });
      lattice(C, F, 3.6, 3.4, (x, z, y) => focus(C, H(C, x, z, y + C.jit(0.4))), { shuffle: true, max: C.n(14, 3, 12), stag: true, plus: 1 });
      wl = all.filter((n) => C.size(n)[2] < 1.2); nw = C.n(14, 4, 14); extra = [H, (C, x, z, y) => old(C, x, z, y, small, { main: C.pick(['f_bookpile', 'f_trunks', 'f_crates']), size: 2, k: 3, gap: 0.6 })]; nfill = 8;
      lit = ['f_spill', 'f_litter', 'shards'];
      break;
    }
    case 'scorched': {
      const ch = [0.12, 0.1, 0.09]; C.wood = ch; C.wood2 = ch;
      const p = C.best(2.5, 2.5, 0, SC.mid(C)) || [C.cx, C.cz];
      C.focus = [p[0], 0.8, p[1]];
      oldRows(C, F, 0.5, { t: ch, jit: 0.7 });
      const S = one(C, p[0], p[1], C.r() * 3, { n: 'f_chairpile', po: { t: ch }, max: 3 });
      patches(C, 'filler_ash', C.n(12, 5, 14), 0.8, 2.2);
      // lingering embers
      for (let i = 0; i < 3; i++) { const q = i === 0 && S ? [S.x + 1.3, S.z] : C.any(0.8, 0.8, 0, { gap: 0.1 }); if (!q || !C.free(q[0], q[1], 0.3)) continue; C.raw((g, R, d) => { d.m('filler_coals').c(1); mound(d, q[0], q[1], 0.4, 0.1, R); }, 30); C.R.sprite('smoke', q[0], 0.1, q[1], 0.4, 2, { i: 0.5, a: 0.5, always: true, color: [0.3, 0.3, 0.3] }); glowAt(C, q[0], 0.6, q[1], [1, 0.35, 0.1], { i: 7, r: 6, pri: 2.5, fl: 0.3 }); }
      C.raw((g, R, d, fx) => { for (let i = 0; i < 8; i++) { const W = C.walls[(R() * C.walls.length) | 0]; if (!W) break; const u = (R() - 0.5) * W.len * 0.8, q = W.pt(u); fx.in(q[0], 0, q[1], W.yaw, () => fx.wallStain(0, 2.2, 0.05, 3, 4.4, 0.8)); } }, 0);
      wl = ['f_brokencase', 'f_deskstack', 'f_deskstack2']; extra = [(C, x, z, y) => old(C, x, z, y, ['f_toppled', 'f_olddesk', 'f_oldchair'], { main: 'f_deskstack2' })];
      lit = ['f_debris', 'f_planks']; orn = [];
      break;
    }
    case 'ritual': {
      focus(C, ritual(C, 0, 0, { r: clamp(C.D * 0.24, 1.6, 3.2) }), 0.9);
      for (let i = 0; i < 2; i++) wallRun(C, 'f_deskstack2', 2);
      wl = ['f_brokencase', 'f_jars', 'f_sheet_f', 'f_deskstack']; extra = [(C, x, z, y) => old(C, x, z, y, ['f_booktower', 'f_bookpile', 'f_toppled', 'f_crate']), B(one, { n: ['f_rune', 'f_obelisk', 'f_sarcoph'], jit: 1 })];
      orn = ['stars', 'chart']; lit = ['f_litter', 'f_spill'];
      break;
    }
    case 'repairs': {
      for (let i = 0; i < C.n(70, 1, 3); i++) focus(C, C.wprop('f_scaffold', { front: 0.8, off: 0.1 }), 1.8);
      const W = bench(C, null, null, F.yaw, at(SC.mid(C), { t: 'f_workbench', set: 'craft', pri: 2.5 })); focus(C, W);
      oldRows(C, F, 0.25, { jit: 0.8, max: 5 });
      patches(C, 'filler_dust', 4, 0.6, 1.2, { k: 0.6 });
      extra = [B(one, { n: ['f_lumber', 'f_horse', 'f_blocks', 'f_scaffold'], jit: 0.4 }), (C, x, z, y) => old(C, x, z, y, ['f_sacks', 'f_barrel', 'f_crate', 'f_sheet'], { main: 'f_blocks' })];
      wl = ['f_lumber', 'f_sheet_t', 'f_blocks', 'f_deskstack2', 'f_frames']; lit = ['f_planks', 'f_debris', 'bucket']; orn = [];
      for (let i = 0; i < 2; i++) { const L = C.wall(0.8, 1, { h: 3, flat: false }); if (L) C.item('ladder', L.X(0, 0.75), 0, L.Z(0, 0.75), L.yaw, { rot: [-0.22, 0, 0] }); }
      break;
    }
    case 'flooded': {
      patches(C, 'filler_puddle', C.n(12, 5, 12), 0.8, 2.2);
      C.raw((g, R, d, fx) => { for (let i = 0; i < 3; i++) fx.mist(C.cx + (R() - 0.5) * C.w * 0.4, 0.25 + i * 0.2, C.cz + (R() - 0.5) * C.dp * 0.4, C.w * 0.7, C.dp * 0.7, [0.5, 0.6, 0.65], 0.25); }, 0);
      const S = one(C, null, null, C.r() * 3, at(SC.mid(C), { n: C.pick(['f_fountain', 'f_statue_d', 'f_column']), gap: 0.4 })); focus(C, S);
      if (S) glowAt(C, S.x, 2.6, S.z + 1, [0.4, 0.65, 0.75], { i: 10, r: 10, pri: 2.5 });
      oldRows(C, F, 0.3, { jit: 0.9, max: 7 });
      for (let i = 0; i < 7; i++) { const p = C.any(0.6, 0.6, 0, { gap: 0.1 }); if (p) C.item('f_mush', p[0], 0, p[1], undefined, { t: [0.3, 0.7, 0.8] }); }
      patches(C, 'filler_moss', 6, 0.5, 1.2, { h: 0.06 });
      extra = [(C, x, z, y) => old(C, x, z, y, ['f_barrel', 'f_crate', 'f_toppled', 'f_pots'], { main: C.pick(['f_barrels', 'f_crates', 'f_heap']) })];
      wl = ['f_brokencase', 'f_barrels', 'f_crates']; lit = ['f_planks', 'f_debris']; orn = ['ivy'];
      break;
    }
  }
  lineWalls(C, wl, nw, { front: 0.5, pad: 0.4 });
  infill(C, extra, { max: nfill, minR: 1.8 });
  litter(C, lit, C.n(11, 5, 18), { r: 0.6 });
  if (orn.length) ornaments(C, orn, C.n(50, 1, 4));
  if (C.plan.mood === 'dark') { // someone left a light
    const t = C.tops.shift();
    if (t) candles(C, t.x, t.y, t.z, { kind: 'three', pri: 2, i: 7, r: 7, min: 0.7 });
    else { const p = C.any(0.6, 0.6, 0, { gap: 0.3 }); if (p) { candles(C, p[0], 0, p[1], { kind: 'stubs', pri: 2, i: 8, r: 7, min: 0.7 }); C.occupy(p[0], p[1], 0.6, 0.6, 0, 0.3); } }
  }
  grime(C, 8, 0.5); wallGrime(C, 6); webs(C, 6, 1.4);
}

// ------------------------------------------------------------------ attics
const ATTIC = {
  lumber: { low: ['f_trunk', 'f_crate', 'f_coffer', 'f_sacks', 'f_hamper', 'f_sheet', 'f_barrel'], tall: ['f_trunks', 'f_crates', 'f_sheet_l', 'f_chairpile', 'f_deskstack2', 'f_frames', 'f_bulk', 'f_sheet'], big: ['f_sheet_f', 'f_sheet_t', 'f_crates_t', 'f_wardrobe', 'f_harp'] },
  archive: { low: ['f_bundles', 'f_bookpile', 'f_coffer', 'f_crate'], tall: ['f_files', 'f_bundles', 'f_bookpile', 'f_planchest', 'f_trolley'], big: ['f_rk_archive', 'f_brokencase', 'f_scrolls', 'f_stack'] },
  roost: { low: ['f_bale', 'f_sacks', 'f_crate', 'f_bale', 'f_bale'], tall: ['f_bales', 'f_cage', 'f_sackpile', 'f_bales', 'f_crates', 'f_perch', 'f_bales', 'f_perch'], big: ['f_roost', 'f_cage', 'f_perch', 'f_bales'] },
  refuge: { low: ['f_trunk', 'f_hamper', 'f_bookpile', 'f_crate'], tall: ['f_trunks', 'f_sheet', 'f_frames', 'f_crates'], big: ['f_sheet_t', 'f_screen', 'f_brokencase'] },
  laundry: { low: ['f_hamper', 'f_sacks', 'f_bale', 'f_trunk'], tall: ['f_rolls', 'f_press', 'f_bath', 'f_hamper'], big: ['f_rk_linen', 'f_loom', 'f_screen'] },
};
export function attic(C) {
  const A = ATTIC[C.arch] || ATTIC.lumber, arch = C.arch;
  const F = C.axis(C.w >= C.dp ? HP : 0); // +Z along the ridge
  const roof = C.ceil.type === 'roof';
  const collar = roof ? C.ceil.ys + C.ceil.rise * 0.55 : C.h - 1;
  // keep a wandering lane down the middle
  const lane = C.jit(0.3);
  for (let z = -F.hl; z < F.hl; z += 4) C.reserve(F.X(lane + Math.sin(z * 0.2) * 0.3, z + 2), F.Z(lane, z + 2), 1.1, 4.2, F.yaw);

  // roof lights
  const nl = clamp(Math.round(F.hl / 7), 2, 4);
  for (let i = 0; i < nl; i++) {
    const lz = lerp(-F.hl, F.hl, (i + 0.5 + C.jit(0.2)) / nl), s = i % 2 ? 1 : -1, lx = s * F.hw * 0.55;
    const x = F.X(lx, lz), z = F.Z(lx, lz), y = C.R.ceilAt(x, z);
    if (roof) {
      const G = F.sub(lx, lz, s > 0 ? -HP : HP), slope = Math.atan2(C.ceil.rise, F.hw);
      // G faces the ridge; the slope rises toward +Z
      C.geo(G, (g) => g.in(0, 0, 0, [-slope, 0, 0], () => { g.m('filler_rooflight').c(0.8, 0.85, 1); g.hrect(-0.6, -0.8, 0.6, 0.8, -0.06, false); g.m('filler_woodr').c(0.3); both((k) => { X(g, k * 0.64, -0.1, 0, 0.1, 0.14, 1.8); X(g, 0, -0.1, k * 0.84, 1.38, 0.14, 0.1); }); X(g, 0, -0.09, 0, 0.05, 0.06, 1.6); X(g, 0, -0.09, 0, 1.2, 0.06, 0.05); }), 80, y);
      C.fx(null, (f) => f.shaft([x, y - 0.2, z], [F.s * 0.5, 0, F.c * 0.5], [F.c * 0.5, 0, -F.s * 0.5], [-s * F.c * 1.5, -y + 0.2, s * F.s * 1.5], { kind: 'beam', color: [0.6, 0.68, 0.9], a: 0.12, minK: 0.5 }));
    }
    C.R.light(x - s * F.c, Math.min(y - 1.0, 2.8), z + s * F.s, { i: 9, r: 11, color: [0.7, 0.74, 0.9], mode: 'always', flicker: 0, size: 1 });
    C.fixed = (C.fixed || 0) + 1;
  }

  // focal scenes along the length
  const scenes = clamp(Math.round(F.hl / 6), 2, 4);
  for (let i = 0; i < scenes; i++) {
    const lz = lerp(-F.hl * 0.75, F.hl * 0.75, scenes === 1 ? 0.5 : i / (scenes - 1)), s = C.r.sign(), p = F.p(s * F.hw * 0.45, lz);
    let S = null;
    if (arch === 'refuge') S = camp(C, p[0], p[1], { fire: false, max: 4 });
    else if (arch === 'roost' && i % 2 === 0 && (S = roost(C, p[0], p[1], F.yaw + (s > 0 ? -HP : HP), { max: 4, anywhere: true, gap: 0.4 }))) { C.item('f_straw', S.X(0, 1.0), 0, S.Z(0, 1.0)); const q = C.tryIn(S, 'f_crate', 1.9, 0, 0.3, { max: 0.8 }); if (q) lantern(C, q[0], 0.7, q[1], { pri: 2 }); }
    else if (arch === 'roost') { S = spot(C, p[0], p[1], 2.4, 2.4, 0, { h: 1.8, max: 4 }); if (S) { perch(C, S.X(-0.6, 0), S.Z(-0.6, 0), { force: true, owl: true }); perch(C, S.X(0.6, 0.5), S.Z(0.6, 0.5), { force: true }); C.put(S, 'f_bale', 0.5, -0.7, 0.3); lantern(C, S.X(0.5, -0.7), 0.54, S.Z(0.5, -0.7), { pri: 2 }); } }
    else S = bench(C, p[0], p[1], F.yaw + HP, { t: 'f_table', set: arch === 'archive' ? 'office' : arch === 'laundry' ? ['f_c_tools', 'jug'] : 'magic', light: 'lantern', pri: 2, max: 4 });
    if (S && i === 0) { C.focus = [S.x, 1, S.z]; }
  }
  // goods tucked under the eaves, taller things further in
  const step = 1.9 / C.dens;
  const e0 = F.l(C.entry.x, C.entry.z)[1];
  const zs = []; for (let z = -F.hl + 1.2; z < F.hl - 1.2; z += step * C.range(0.8, 1.2)) zs.push(z);
  zs.sort((a, b) => Math.abs(a - e0) - Math.abs(b - e0));
  for (const z of zs) for (const s of [-1, 1]) {
    if (!C.rich(600)) break;
    if (C.chance(0.12)) continue;
    const face = s > 0 ? -HP : HP;
    const lo = C.pick(A.low), d0 = C.size(lo)[2];
    const q = C.tryIn(F, lo, s * (F.hw - d0 / 2 - 0.2), z + C.jit(0.3), face + C.jit(0.3), { gap: 0.08, max: 0.5 });
    if (q && TOP.get(lo) && C.chance(0.25)) C.top(q[0], TOP.get(lo), q[1]);
    const n = C.chance(0.3) ? C.pick(A.big) : C.pick(A.tall);
    const [, h1, d1] = C.size(n);
    // slide inward until it clears the rafters
    let off = F.hw - 1.0 - d1 / 2;
    for (let k = 0; k < 6 && off > 1.2; k++, off -= 0.4) { const r = F.p(s * off, z + C.jit(0.3)); if (C.ceilAt(r[0], r[1]) < h1 + 0.5) continue; if (n === 'f_roost') { if (roost(C, r[0], r[1], F.yaw + face + C.jit(0.2), { gap: 0.3, max: 0.6 })) break; continue; }
      if (n === 'f_perch') perch(C, r[0], r[1], { max: 0.5 }); else if (C.try(n, r[0], r[1], F.yaw + face + C.jit(0.5), { gap: 0.15, max: 0.5 })) break; else if (k > 3) break; if (n === 'f_perch') break; }
  }
  if (arch === 'laundry' || arch === 'refuge') for (let z = -F.hl + 4; z < F.hl - 4; z += arch === 'laundry' ? 5 : 12) { const a = F.p(-F.hw * 0.4, z), b = F.p(F.hw * 0.4, z + C.jit(1)); line(C, a[0], a[1], b[0], b[1], Math.min(collar - 0.3, 3.3), arch === 'laundry' ? 'cloth' : 'bunting'); }
  if (arch === 'roost') {
    for (let i = 0, k = 0; i < 60 && k < 18 && C.rich(300); i++) { const q = F.p(C.r.sign() * C.range(1.2, Math.max(1.4, F.hw - 1)), C.jit(F.hl - 1.5)); if (C.inside(q[0], q[1]) > 1.2) { C.item('f_straw', q[0], 0, q[1], undefined, { s: C.range(0.8, 1.4) }); k++; } }
    if (roof) { const L = F.hl * 2, n = Math.max(2, Math.round(L / 3.2)); for (let i = 1; i < n; i++) if (C.chance(0.5)) { const lz = (C.w >= C.dp ? 1 : -1) * (-L / 2 + 0.2 + ((L - 0.4) * i) / n); C.on(F, 'owl', C.jit(F.hw * 0.35), collar + 0.12, lz, C.chance(0.5) ? 0 : PI, { t: C.pick([[0.8, 0.78, 0.72], [0.45, 0.32, 0.2], [0.5, 0.45, 0.4]]) }); } }
    litter(C, 'feather', 30, { r: 0.2 });
  }
  litter(C, arch === 'archive' ? ['f_litter', 'f_spill'] : ['f_litter', 'f_planks', 'f_toppled'], C.n(40, 4, 12), { r: 0.5 });
  grime(C, 12, 0.45); webs(C, 6, 1.2);
  C.inter = { moves: 3, breaks: 3 };
  // long view down the ridge
  const e = F.l(C.entry.x, C.entry.z), dir = e[1] > 0 ? -1 : 1, v = F.p(lane, clamp(e[1] + dir * 2.5, -F.hl + 2, F.hl - 2)), t = F.p(lane * 0.5 + 0.8, clamp(e[1] + dir * 16, -F.hl, F.hl));
  C.R.view([v[0], 1.9, v[1]], [t[0], 1.3, t[1]], 72);
}
