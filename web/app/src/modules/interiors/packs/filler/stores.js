// Storerooms and cellars.
import { clamp } from '../../lib.js';
import { PI, HP } from './space.js';
import { dress, candles, candlesIn, lantern, ornament, ornaments, shelfRun, webs, grime, litter } from './decor.js';
import { spot, stacks, infill, IN, lineWalls, wallRun, accents, tableSet, centre } from './groups.js';
import { E, SC, at, inward, focus, lattice, bench, one, heap, cauldronSet, brazier, lines, perch } from './common.js';
import { BREWS } from './mats.js';

const FOOD = ['f_c_meal', 'cheese', 'bread', 'f_c_meal'];
const STORE = {
  provisions: { racks: ['f_rk_food', 'f_rk_food', 'f_rk_boxes'], piles: ['f_sackpile', 'f_barrels', 'f_crates', 'f_sacks', 'f_kegs'], small: ['f_produce', 'f_barrel', 'f_crate', 'f_sacks', 'f_hamper'], set: FOOD, over: 'herbs', lay: ['heaps', 'rows', 'mixed'] },
  apothecary: { racks: ['f_rk_potion', 'f_jars', 'f_apoth', 'f_jars'], piles: ['f_cauldrons', 'f_pots', 'f_crates'], small: ['f_pots', 'f_barrel', 'f_crate'], set: 'potion', over: 'herbs', run: 'jars', lay: ['rows', 'counter', 'mixed'], feat: 'pot' },
  textiles: { racks: ['f_rk_linen', 'f_rk_linen', 'f_press'], piles: ['f_trunks', 'f_crates', 'f_rolls'], small: ['f_rolls', 'f_hamper', 'f_mannequin', 'f_trunk'], set: ['f_c_tools', 'f_c_art'], over: 'cloth', lay: ['rows', 'mixed', 'counter'], feat: 'loom' },
  brooms: { racks: ['f_brooms', 'f_brooms', 'f_rk_boxes'], piles: ['f_trunks', 'f_crates', 'f_bulk'], small: ['f_trunk', 'f_crate', 'f_bale', 'f_hamper'], set: 'craft', over: 'bunting', lay: ['mixed', 'counter', 'heaps'], feat: 'brooms' },
  archive: { racks: ['f_rk_archive', 'f_rk_archive', 'f_files', 'f_scrolls'], piles: ['f_bundles', 'f_bookpile', 'f_crates'], small: ['f_bundles', 'f_booktower', 'f_trolley', 'f_crate'], set: 'office', run: 'dark', lay: ['rows', 'rows', 'counter'], over: 'papers' },
  furniture: { racks: ['f_wardrobe', 'f_cupboard', 'f_deskstack', 'f_deskstack2', 'f_hutch', 'f_press'], piles: ['f_chairpile', 'f_deskstack2', 'f_sheet_l', 'f_sheet'], small: ['f_oldchair', 'f_sheet', 'f_olddesk', 'f_screen', 'f_mirror', 'f_clock'], set: 'craft', lay: ['heaps', 'mixed'], feat: 'chairs' },
  chandlery: { racks: ['f_rk_candle', 'f_rk_candle', 'f_rk_boxes'], piles: ['f_crates', 'f_barrels', 'f_woodpile'], small: ['f_barrel', 'f_crate', 'f_torchere', 'f_pots'], set: ['f_c_wax', 'f_c_wax', 'candelabra'], over: 'candles', lay: ['rows', 'counter', 'mixed'], feat: 'candles' },
  armoury: { racks: ['f_weapons', 'f_rk_arms', 'f_weapons', 'f_armour'], piles: ['f_crates', 'f_bulk', 'f_crates_t', 'f_weapons'], small: ['f_armour', 'f_dummy', 'f_coffer', 'f_crate', 'f_target', 'f_barrel'], set: 'craft', lay: ['rows', 'mixed', 'counter'], feat: 'anvil' },
  crockery: { racks: ['f_rk_crock', 'f_rk_crock', 'f_hutch', 'f_vit_china'], piles: ['f_pots', 'f_cauldrons', 'f_crates'], small: ['f_pots', 'f_crate', 'f_hamper', 'f_cauldrons'], set: ['f_c_tea', 'jug', 'f_c_meal', 'vase'], over: 'pots', lay: ['rows', 'counter', 'mixed'] },
  mason: { racks: ['f_lumber', 'f_rk_boxes', 'f_woodpile', 'f_scaffold'], piles: ['f_blocks', 'f_lumber', 'f_sackpile', 'f_column'], small: ['f_blocks', 'f_barrel', 'f_horse', 'f_sacks', 'f_statue_d'], set: 'craft', lay: ['heaps', 'mixed'], feat: 'cart' },
  luggage: { racks: ['f_trunks', 'f_rk_boxes', 'f_trunks', 'f_coffer'], piles: ['f_trunks', 'f_crates_t', 'f_bulk'], small: ['f_trunk', 'f_hamper', 'f_coffer', 'f_cage', 'f_crate'], set: ['f_satchel', 'f_c_scrolls', 'cage'], lay: ['heaps', 'rows', 'counter'], feat: 'cart' },
  curios: { racks: ['f_vit_curio', 'f_vit_spec', 'f_frames', 'f_sheet_t', 'f_rk_boxes', 'f_clock'], piles: ['f_sheet_f', 'f_statue_c', 'f_crates', 'f_sheet'], small: ['f_globe', 'f_armil', 'f_cage', 'f_mirror', 'f_harp', 'f_sheet', 'f_rune'], set: 'magic', lay: ['heaps', 'mixed', 'rows'], feat: 'cases' },
};

const rackOf = (C, A) => { const r = A.racks.filter((n) => n.startsWith('f_rk') || n === 'f_jars' || n === 'f_wine' || n === 'f_casks' || n === 'f_brooms' || n === 'f_weapons' || n === 'f_files'); return r.length ? r : null; };
const island = (C, A, x, z, y, o = {}) => {
  const r = rackOf(C, A);
  if (!r) return heap(C, x, z, y, { names: [...A.piles, ...A.small], main: C.pick(A.piles), size: 2.8, ...o });
  const n = C.pick(r);
  return stacks(C, x, z, y, { name: n, double: n !== 'f_casks', names: r.filter((q) => C.size(q)[0] === C.size(n)[0]), ...o });
};
const pile = (C, A, x, z, y, o = {}) => heap(C, x, z, y, { names: A.small, main: C.pick(A.piles), size: C.range(2.6, 3.4), k: 6, tidy: C.mess < 0.5, ...o });

function feature(C, A, F) {
  const put = (fn, sc = SC.apart(C)) => { const p = C.best(2.4, 2.4, F.yaw, sc, { gap: 0.6, h: 1.2 }); return p ? fn(p[0], p[1], p[2]) : null; };
  switch (A.feat) {
    case 'pot': return put((x, z) => cauldronSet(C, x, z, IN), SC.mid(C));
    case 'loom': put((x, z, y) => one(C, x, z, y, { ...IN, n: 'f_wheel', pad: 0.6 })); return put((x, z, y) => one(C, x, z, y, { ...IN, n: 'f_loom', pad: 0.8 }), SC.mid(C));
    case 'anvil': return put((x, z, y) => { const S = spot(C, x, z, 2.8, 2, y, IN); if (S) { C.put(S, 'f_anvil', -0.1, 0, 0); brazier(C, S.X(1.0, 0.3), S.Z(1.0, 0.3), { force: true, i: 10 }); C.put(S, 'f_barrel', -1.05, -0.4, 0); } return S; }, SC.mid(C));
    case 'cart': return put((x, z, y) => one(C, x, z, y, { ...IN, n: 'f_cart', jit: 0.5 }));
    case 'cases': return put((x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_case', n: 2 }));
    case 'chairs': return put((x, z, y) => heap(C, x, z, y, { ...IN, names: ['f_oldchair', 'f_chair', 'f_stool', 'f_wing', 'f_side'], main: 'f_table', size: 3.4, k: 7, po: { seat: false } }));
    case 'candles': return put((x, z, y) => bench(C, x, z, y, { ...IN, t: 'f_table', fill: (S, h) => { candlesIn(C, S, 0, h, -0.1, { kind: 'candelabra', yaw: S.yaw, pri: 2.5, i: 6, r: 7 }); C.on(S, 'f_c_wax', -0.58, h, 0.05, 0.2, { s: 0.8 }); C.on(S, 'f_c_wax', 0.6, h, -0.05, 2.9, { s: 0.8 }); candlesIn(C, S, 0.1, h, 0.28, { kind: 'three', light: false }); } }), SC.mid(C));
    case 'brooms': return put((x, z, y) => { const S = spot(C, x, z, 3, 2.4, y, { ...IN, h: 1.8 }); if (S) { C.put(S, 'f_brooms', 0, 0.22, 0); C.put(S, 'f_brooms', 0, -0.22, PI); C.put(S, 'f_trunk', 0, 0.9, 0); C.on(S, 'f_c_tools', 0, 0.55, 0.9, 0); } return S; }, SC.mid(C));
  }
  return null;
}

/** Fill the perimeter tightly. */
function perimeter(C, A, k = 1) {
  const n = clamp(Math.round((C.perim / 2.6) * C.dens * k), 4, 22);
  const main = A.racks[0];
  for (let i = 0; i < 4; i++) if (C.rich(6000)) wallRun(C, i ? C.pick(A.racks) : main, C.r.int(2, 4), { front: 0.8 });
  lineWalls(C, [...A.racks, ...A.racks, ...A.piles], n, { front: 0.7, pad: 0.12 });
  lineWalls(C, A.small.filter((s) => C.size(s)[1] < 1.2), Math.round(n / 3), { front: 0.4, pad: 0.1 });
}

export function store(C) {
  const A = STORE[C.arch] || STORE.provisions, F = inward(C);
  C.brew = C.pick(BREWS);
  const lay = C.area < 60 ? 'mixed' : C.pick(A.lay);
  C.used = lay;
  const work = (sc, t = 'f_table') => bench(C, null, null, F.yaw + HP, at(sc, { t, set: A.set, light: 'lantern', pri: 2.5, gap: 0.7 }));

  if (lay === 'counter') {
    focus(C, bench(C, null, null, 0, at(SC.near(C), { t: 'f_counter', set: ['f_c_coins', 'f_c_scrolls', 'scales'], light: 'lantern', pri: 2.5, pad: 1.8, yawFn: (x, z) => C.faceSnap(x, z, C.entry.x, C.entry.z), fill: (S, y) => { dress(C, S, 2.3, 0.55, y, ['f_c_coins', 'f_c_scrolls', 'scales'], { light: 'lantern', pri: 2.5, n: 2 }); C.put(S, 'f_stool_hi', -0.5, -0.75, 0); } })));
  } else focus(C, work(lay === 'rows' ? SC.near(C) : SC.mid(C), C.pick(['f_table', 'f_trestle', 'f_workbench'])));
  if (A.run && C.chance(0.6)) shelfRun(C, { len: C.range(5, 12), fill: A.run, h: 3 });
  if (A.feat) focus(C, feature(C, A, F));
  perimeter(C, A, lay === 'heaps' ? 0.6 : 1);

  const rot = C.chance(0.5) ? 0 : HP;
  if (lay === 'rows' || lay === 'counter') {
    const r = rackOf(C, A);
    if (r) lattice(C, F, rot ? 2.7 : 3.3, rot ? 3.3 : 2.7, (x, z, y) => island(C, A, x, z, y, { max: 0.6, anywhere: false, gap: 1.0 }), { rot, max: C.n(18, 1, 9), order: (c) => -c[1] + C.r() * 2 });
    else lattice(C, F, 4, 4, (x, z, y) => pile(C, A, x, z, y, { max: 0.6, anywhere: false, gap: 1 }), { max: C.n(25, 1, 6), shuffle: true });
  } else if (lay === 'heaps') {
    lattice(C, F, 3.9, 3.7, (x, z, y) => pile(C, A, x, z, y + C.jit(0.3), { max: 1, anywhere: false, gap: 0.8 }), { max: C.n(16, 2, 10), shuffle: true, stag: C.chance(0.5) });
  }
  infill(C, [(C, x, z, y) => pile(C, A, x, z, y, IN), (C, x, z, y) => island(C, A, x, z, y, IN), (C, x, z, y) => pile(C, A, x, z, y, { ...IN, size: 2 })], { max: C.n(lay === 'mixed' ? 16 : 28, 2, 10), minR: 1.5 });
  accents(C, A.small, C.n(22, 2, 7), { gap: 0.7 });
  if (A.over && C.chance(0.8)) lines(C, A.over, C.n(50, 1, 3));
  if (C.arch === 'luggage') { const p = C.any(1, 1, 0, { h: 1.8, gap: 0.6 }); if (p) perch(C, p[0], p[1]); }
  if (C.arch === 'archive') litter(C, ['f_litter', 'f_spill'], 3, { path: 0.8 });
  if (C.arch === 'armoury' || C.arch === 'brooms') ornaments(C, ['banner', 'arms'], 2);
  if (C.chance(0.6)) ornament(C, 'notices', { near: E(C), max: 6 });
  // a lantern left on a crate
  const t = C.tops.find((q) => q.y < 1); if (t && C.lamps.length < 3) { C.tops.splice(C.tops.indexOf(t), 1); lantern(C, t.x, t.y, t.z, { pri: 1.5 }); }
  grime(C, 5, 0.35); webs(C, 2, 0.9);
}

// ------------------------------------------------------------------ cellars
const CELLAR = {
  wine: { racks: ['f_caskrow', 'f_wine', 'f_caskrow', 'f_tun', 'f_bulk'], piles: ['f_kegs', 'f_bulk', 'f_vat', 'f_bulk', 'f_tun'], small: ['f_barrel', 'f_crate', 'f_pots'], set: ['bottle', 'f_c_meal', 'goblet', 'jug'] },
  larder: { racks: ['f_rk_boxes', 'f_rk_food', 'f_bulk', 'f_sacks'], piles: ['f_bulk', 'f_kegs', 'f_sacks', 'f_crates'], small: ['f_produce', 'f_barrel', 'f_hamper', 'f_pots'], set: FOOD },
  brewery: { racks: ['f_tun', 'f_caskrow', 'f_jars', 'f_vat'], piles: ['f_kegs', 'f_sackpile', 'f_vat'], small: ['f_barrel', 'f_sacks', 'f_cauldrons'], set: 'potion' },
  vault: { racks: ['f_coffer', 'f_vit_curio', 'f_statue_d', 'f_rk_archive', 'f_armour'], piles: ['f_coffer', 'f_trunks', 'f_bulk'], small: ['f_coffer', 'f_trunk', 'f_pots', 'f_statue_c'], set: ['f_c_coins', 'f_c_magic', 'trophy'] },
  oubliette: { racks: ['f_cage', 'f_weapons', 'f_sarcoph', 'f_brokencase'], piles: ['f_heap', 'f_cage', 'f_bulk'], small: ['f_cage', 'f_crate', 'f_barrel', 'f_rune', 'f_bale'], set: ['skull', 'f_c_magic', 'f_c_tools'] },
};

export function cellar(C) {
  const arch = CELLAR[C.arch] ? C.arch : 'wine', A = CELLAR[arch];
  C.brew = arch === 'brewery' ? [0.8, 0.5, 0.15] : C.pick(BREWS);
  // big cellars hold several trades, one per quarter
  const zones = C.area > 400 ? [A, ...C.shuffle(Object.values(CELLAR).filter((z) => z !== A && z !== CELLAR.oubliette)).slice(0, 2)] : [A];
  const zoneAt = (x) => zones[clamp(Math.floor(((x - C.bx0) / C.bw) * zones.length), 0, zones.length - 1)];
  const F = inward(C);

  // heart of the cellar
  const heart = (x, z) => {
    if (arch === 'wine' || arch === 'larder') return tableSet(C, x, z, F.yaw, { table: 'f_trestle', bench: true, ends: false, set: A.set, light: 'candelabra', pri: 3, gap: 1 });
    if (arch === 'brewery') return cauldronSet(C, x, z, { light: 12, pri: 3, gap: 1 });
    if (arch === 'vault') { const S = centre(C, x, z, C.pick(['f_sarcoph', 'f_obelisk', 'f_statue']), { rug: false, pad: 1.5, gap: 1 }); if (S) for (const s of [-1, 1]) brazier(C, S.X(s * 2.6, 0), S.Z(s * 2.6, 0), { i: 16 }); return S; }
    const S = brazier(C, x, z, { max: 5 }); if (S) for (let i = 0; i < 4; i++) C.try('f_cage', S.x + Math.cos(i * 1.57) * 3, S.z + Math.sin(i * 1.57) * 3, 0, { max: 1, gap: 0.5 }); return S;
  };
  focus(C, heart(C.cx, C.cz));

  C.budget = Math.min(C.budget, 36000);
  const Cc = C.ceil, cells = [];
  if (Cc.cols && Cc.nx) for (let i = 0; i < Cc.nx; i++) for (let j = 0; j < Cc.nz; j++) cells.push([C.R.x0 + (i + 0.5) * Cc.bx, C.R.z0 + (j + 0.5) * Cc.bz]);
  const bay = (x, z, y) => {
    const Z = zoneAt(x, z), k = C.r(), o = { ...IN, gap: 0.9, max: 1.5 };
    if (Z === CELLAR.brewery && k < 0.3) return cauldronSet(C, x, z, { ...o, light: 6, pri: 1.2 });
    if (Z === CELLAR.oubliette && k < 0.5) return one(C, x, z, y, { ...o, n: ['f_sarcoph', 'f_cage', 'f_column'], pad: 0.4 });
    if (Z === CELLAR.vault && k < 0.4) return one(C, x, z, y, { ...o, n: ['f_case', 'f_statue', 'f_obelisk'], pad: 0.4 });
    if (k < 0.3 && (Z === CELLAR.wine || Z === CELLAR.brewery)) return one(C, x, z, y, { ...o, n: ['f_caskrow', 'f_tun', 'f_vat'] });
    if (k < 0.4) return one(C, x, z, y, { ...o, n: Z === CELLAR.larder ? 'f_cart' : 'f_kegs', jit: 0.3 });
    if (k < 0.85) return one(C, x, z, y, { ...o, n: Z.piles, jit: 0.15 });
    return pile(C, Z, x, z, y, { ...o, size: 3, k: 4 });
  };
  const y0 = C.chance(0.5) ? 0 : HP;
  // bays between the columns first, then the walls
  for (const [x, z] of C.shuffle(cells)) { if (!C.rich(10000)) break; const s = C.r.sign(); bay(x + s * 1.3, z - 1.2, y0); bay(x - s * 1.2, z + 1.4, y0 + (C.chance(0.4) ? HP : 0)); }
  infill(C, [(C, x, z, y) => bay(x, z, y)], { max: C.n(25, 3, 20), minR: 1.8 });
  for (let i = 0; i < 5 && C.rich(4000); i++) { const Z = zones[i % zones.length]; wallRun(C, i % 2 ? C.pick(Z.racks) : Z.racks[0], C.r.int(1, 3), { front: 1 }); }
  lineWalls(C, zones.flatMap((z) => [...z.racks, ...z.piles]), clamp(Math.round(C.perim / 3.5), 4, 24), { front: 0.8, pad: 0.2, hug: 0.8 });
  for (const [x, z] of Cc.cols || []) if (C.chance(0.6) && C.rich(500)) { const a = C.r() * 6; C.try(C.pick(['f_barrel', 'f_crate', 'f_sacks']), x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5, a, { gap: 0.3 }); }
  accents(C, A.small, C.n(50, 2, 10), { gap: 0.9 });
  if (arch === 'larder') lines(C, 'herbs', 3, { y: Math.min(3.4, (Cc.ys || 4) - 0.2) });
  for (const t of C.tops.splice(0, 3)) candles(C, t.x, t.y, t.z, { kind: 'three', pri: 1.5, i: 7, r: 7 });
  grime(C, 10, 0.45); webs(C, 4, 1.3);
  C.inter = { moves: 3, breaks: 3 };
}
