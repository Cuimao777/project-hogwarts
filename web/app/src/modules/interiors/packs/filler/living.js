// Offices, studies and living quarters.
import { Frame, PI, HP, yawTo } from './space.js';
import { carpet, standLight, rug, rugIn, roundRug, dress, candlesIn, brew, ornament, ornaments, shelfRun, curtains, hearth, litter, blackboard } from './decor.js';
import { spot, tableSet, roundSet, lounge, pair, nook, deskSet, chessSet, cushions, stacks, divider, exhibit, centre, musicSet, workSet, cluster, bedSet, infill, IN, lineWalls, wallRun, accents, underWindows } from './groups.js';
import { grove, wallLounge, vignette, upperWalls, E, dE, SC, at, inward, faceIn, faceMid, focus, B, BR, lattice, wallDesk, wallRow, deskIsland, bench, one, cauldronSet, stove, scopes, perch, wallExhibit, lines, hangs, medallion, rugFill, partition } from './common.js';
import { sigil } from './classroom.js';
import { BREWS, ct } from './mats.js';

const BOOKS = ['f_books', 'f_books_b', 'f_books', 'f_books_n', 'f_books_t'];
const books = (C) => (C.h > 4.6 && C.ceil.ys > 3.8 && C.chance(0.4) ? 'f_books_t' : C.pick(['f_books', 'f_books_b']));
const G = {
  lounge: B(lounge), pair: B(pair), nook: B(nook), chess: B(chessSet), cush: BR(cushions),
  study: B(tableSet, { set: 'study', light: 'lamp' }), studyL: B(tableSet, { table: 'f_trestle', set: 'scholar', light: 'candelabra', rug: true, ends: false }),
  round: BR(roundSet, { set: 'study', light: 'lamp', rug: true }), roundL: BR(roundSet, { table: 'f_round_l', set: 'scholar', rug: true, light: 'candelabra' }),
  tea: BR(roundSet, { table: 'f_clothed', set: 'tea', seats: 3, rug: true, chair: 'f_chair_c' }),
  meal: B(tableSet, { set: 'meal', rug: true, light: 'candelabra' }),
  stack: B(stacks, { name: 'f_stack', n: 2 }), stack1: B(stacks, { name: 'f_stack', n: 1 }),
  small: (C, x, z, y) => nook(C, x, z, y, { ...IN, gap: 0.5 }) || one(C, x, z, y, { ...IN, gap: 0.5, n: ['f_fern', 'f_globe', 'f_booktower', 'f_palm'], pad: 0.3 }), stackL: B(stacks, { name: 'f_stack_l', n: 1, light: 'lamp' }),
  div: B(divider), globe: (C, x, z) => centre(C, x, z, 'f_globe', IN), armil: (C, x, z) => centre(C, x, z, 'f_armil', IN),
  music: B(musicSet), harp: (C, x, z) => centre(C, x, z, 'f_harp', { ...IN, pad: 1 }),
  desk: B(deskSet, { set: 'scholar', chair: 'f_chair_d', pri: 1.5 }),
  chaise: (C, x, z, y) => { const F = spot(C, x, z, 2.7, 1.9, y, { ...IN, gap: 0.6 }); if (!F) return null; rugIn(C, F, 0, 0, 3.3, 2.5); C.put(F, 'f_chaise', -0.25, -0.35, 0); C.put(F, 'f_side', 1.05, -0.4, 0); candlesIn(C, F, 1.05, 0.62, -0.4, { pri: 1.1 }); C.put(F, 'f_pouf', 0.5, 0.55, 0.3); C.on(F, 'f_c_books', -0.7, 0.01, 0.5); return F; },
  harpC: (C, x, z, y) => { const F = spot(C, x, z, 2.4, 2.2, y, { ...IN, h: 1.8 }); if (!F) return null; roundRug(C, F.x, F.z, 1.8); C.put(F, 'f_harp', -0.3, -0.2, 0.5); C.put(F, 'f_stool', 0.25, 0.25, 0); C.put(F, 'f_stand', 0.8, -0.5, -0.8); standLight(C, F.X(-0.95, 0.6), F.Z(-0.95, 0.6), { force: true, pri: 1.1 }); return F; },
  flowers: (C, x, z) => { const F = spot(C, x, z, 1.6, 1.6, 0, { ...IN, gap: 0.6 }); if (!F) return null; roundRug(C, F.x, F.z, 1.7); C.put(F, 'f_clothed', 0, 0, 0, { t: C.ca }); C.on(F, 'f_c_flowers', 0, 0.77, 0, 0, { s: 1.5 }); candlesIn(C, F, 0.35, 0.77, 0.2, { pri: 1.3 }); C.on(F, 'f_c_books', -0.35, 0.77, -0.1); return F; },
  plant: (C, x, z, y) => grove(C, x, z, y),
  pile: (C, x, z) => cluster(C, x, z, 'f_bookpile', { extra: ['f_booktower', 'f_bundles', 'f_trolley'], max: 1 }),
  lectern: (C, x, z, y) => one(C, x, z, y, { ...IN, n: 'f_lectern', pad: 1, rug: true }),
  exhibit: (C, x, z, y) => exhibit(C, x, z, y, { max: 1, gap: 0.9 }),
  carrels: B(deskIsland, { t: 'f_carrel', n: 2 }), scribes: B(deskIsland, { t: 'f_scribe', n: 3 }), drafts: B(deskIsland, { t: 'f_draft', n: 1 }),
  lab: B(workSet, { table: 'f_labbench', brew: true, glow: true, per: 1 }), pot: BR(cauldronSet, { light: 6, pri: 1.5 }),
  map: B(tableSet, { table: 'f_trestle', set: 'map', ends: false, skip: 0.4 }),
  cases: B(stacks, { name: 'f_case', n: 2, aisle: 1.4 }),
  art: B(workSet, { table: 'f_table', set: 'art', chair: 'f_stool', per: 1 }),
  cards: BR(roundSet, { table: 'f_clothed', set: ['f_c_coins', 'f_c_tea', 'f_c_study3'], rug: true }),
  dummies: (C, x, z, y) => { const F = spot(C, x, z, 2.4, 5, y, { ...IN, h: 1.9 }); if (!F) return null; rugIn(C, F, 0, 0, 2.2, 5, { style: 'border' }); C.put(F, 'f_dummy', -0.4, 1.8, PI); C.put(F, 'f_dummy', 0.5, -1.6, 0.3); return F; },
  planter: B(stacks, { name: 'f_planter', n: 2, aisle: 1.2 }),
  herb: B(workSet, { table: 'f_workbench', set: 'herb', per: 1, light: 'candle' }),
  bath: (C, x, z, y) => { const F = spot(C, x, z, 3.2, 2.6, y, { ...IN, h: 1.9 }); if (!F) return null; rugIn(C, F, 0, 0.3, 2.6, 2); C.put(F, 'f_bath', 0, 0, 0); C.put(F, 'f_screen', 0, -1.0, 0); C.put(F, 'f_side', 1.25, 0.4, 0); candlesIn(C, F, 1.25, 0.62, 0.4, { pri: 1 }); return F; },
  sit: (C, x, z, y) => { const F = spot(C, x, z, 3, 2.4, y, IN); if (!F) return null; rugIn(C, F, 0, 0, 3.2, 2.6); C.put(F, 'f_settle', 0, -0.8, 0); C.put(F, 'f_low', 0, 0.4, 0); dress(C, F.sub(0, 0.4), 1, 0.55, 0.44, 'meal', { n: 1, light: 'candle' }); C.put(F, 'f_stool', 1.1, 0.6, 0); return F; },
  wheel: (C, x, z, y) => { const F = spot(C, x, z, 2, 1.6, y, IN); if (!F) return null; C.put(F, 'f_wheel', 0.3, 0, 0); C.put(F, 'f_chair_b', -0.6, 0.3, 1.9); C.item('basket', F.X(0.6, 0.55), 0, F.Z(0.6, 0.55)); return F; },
  seance: BR(roundSet, { table: 'f_clothed', set: ['f_c_magic', 'crystal_ball', 'f_c_tea'], rug: true, seats: 3 }),
  files: B(stacks, { name: 'f_files', double: true, n: 1, names: ['f_files'] }),
  easels: (C, x, z, y) => { const F = spot(C, x, z, 2.8, 2.4, y, { ...IN, h: 1.9 }); if (!F) return null; C.put(F, 'f_easel', -0.7, -0.5, 0.4); C.put(F, 'f_easel_b', 0.8, -0.3, -0.5); C.put(F, 'f_stool', -0.4, 0.5, 0); C.put(F, 'f_side', 0.3, 0.8, 0); C.on(F, 'f_c_art', 0.3, 0.62, 0.8, 0, { s: 0.8 }); return F; },
};
export { G };

/** Place a bound builder somewhere chosen by score. */
export function place(C, fn, score, o = {}) {
  const p = C.best(o.w || 2.4, o.d || 2.4, o.yaw ?? (C.circ ? faceMid(C) : C.chance(0.5) ? 0 : HP), score, { gap: o.gap ?? 0.6, h: o.h ?? 1, edge: 0.4 });
  if (!p) return null;
  return fn(C, p[0], p[1], p[2]);
}
const fill = (C, list, per = 30, hi = 8, o = {}) => infill(C, list, { max: C.n(per * 0.85, 1, hi + 2), minR: 1.5, small: G.small, ...o });
const walls = (C, list, per = 16, hi = 14, o) => lineWalls(C, list, C.n(per, 3, hi), o);
const finish = (C, orn, o = {}) => {
  if (o.curtains !== false && C.chance(o.curtains ?? 0.8)) curtains(C, { max: 5 });
  if (o.under !== false) underWindows(C, o.under || ['seat', 'plants', 'f_books_l', 'f_console'], 0.7);
  if (C.chance(0.5)) C.wprop('coat_rack', { near: E(C), max: 5, front: 0.2 });
  accents(C, o.acc || ['f_fern', 'f_palm', 'f_globe'], C.n(40, 1, 6));
  ornaments(C, C.shuffle(orn), C.n(o.per || 20, 3, o.maxO || 10));
  if (o.upper !== false) upperWalls(C, o.upper);
  if (C.area > 110 && o.rugs !== false) rugFill(C, C.area > 220 ? 3 : 2);
  if (C.area > 70 && o.rugs !== false) carpet(C, C.area > 150 ? 3 : C.area > 100 ? 2 : 1);
};
const fire = (C, p = 0.8, o = {}) => (C.chance(p) && C.D > 4.5 ? hearth(C, o) : null);

// ------------------------------------------------------------------ offices
const OFFICE = {
  scholar: { set: 'scholar', walls: [...BOOKS, ['f_books_l', 'scholar'], 'f_scrolls', 'f_clock'], orn: ['chart', 'picture', 'salon', 'tapestry'], run: 0.9, main: [G.study, G.globe, G.lounge], fill: [G.study, G.stack1, G.pile, G.lounge, G.globe, G.stackL, G.round], acc: ['f_booktower', 'f_globe', 'f_bookpile', 'f_lectern'] },
  alchemist: { set: 'potion', walls: ['f_jars', 'f_apoth', 'f_jars', 'f_books', 'f_rk_potion'], orn: ['shelf', 'chart', 'shelf'], shelf: 'potion', main: [G.pot, G.lab], fill: [G.lab, G.pot, B(stacks, { name: 'f_jars', double: true }), G.pair], acc: ['f_cauldrons', 'f_barrel', 'f_pots'], over: 'herbs', hearth: 0.5 },
  astronomer: { set: 'astro', walls: ['f_books', 'f_scrolls', ['f_planchest', 'astro'], 'f_books_b', 'f_clock'], orn: ['stars', 'stars', 'chart'], main: [G.armil], fill: [G.globe, G.armil, B(tableSet, { set: 'astro', rug: true }), G.pair, G.chaise], acc: ['f_scope', 'f_globe', 'f_armil'] },
  naturalist: { set: 'herb', walls: ['f_tier', 'f_vit_spec', 'f_books', 'f_tank', 'f_planter', ['f_books_l', 'herb']], orn: ['botanic', 'antlers', 'botanic', 'shelf'], shelf: 'herb', main: [G.herb, G.plant], fill: [G.planter, G.plant, G.herb, B(one, { n: 'f_skeleton', pad: 0.6 }), G.lounge], acc: ['f_fern', 'f_tree', 'f_cage', 'f_palm'], under: 'plants' },
  duellist: { set: ['f_c_magic', 'f_c_study2', 'f_c_map'], walls: ['f_weapons', 'f_vit_trophy', 'f_armour', 'f_books', 'f_target', 'f_coffer'], orn: ['arms', 'banner', 'arms', 'antlers'], main: [G.dummies, G.chess], fill: [G.dummies, G.chess, G.cases, G.pair], acc: ['f_dummy', 'f_armour', 'f_cage'], over2: 'arms' },
  registrar: { set: 'office', walls: ['f_files', 'f_files', 'f_rk_archive', 'f_scrolls', 'f_files', 'f_bureau'], orn: ['notices', 'clock', 'notices', 'picture'], main: [G.files, G.desk], fill: [G.files, G.desk, G.carrels, G.pile, B(stacks, { name: 'f_rk_archive', double: true })], acc: ['f_bundles', 'f_booktower', 'f_trolley'], hearth: 0.4 },
  parlour: { set: ['f_c_tea', 'f_c_study', 'f_c_flowers'], walls: ['f_vit_china', ['f_sideboard', 'home'], 'f_bureau', 'f_books', 'f_clock', ['f_console', 'home']], orn: ['salon', 'picture', 'mirror', 'damask'], main: [G.tea, G.lounge], fill: [G.lounge, G.tea, G.music, G.chess, G.chaise, G.plant], acc: ['f_palm', 'f_topiary', 'f_fern'], hearth: 1 },
  antiquarian: { set: 'magic', walls: ['f_vit_curio', 'f_case', 'f_vit_curio', 'f_books_b', 'f_statue_d', 'f_coffer'], orn: ['tapestry', 'chart', 'picture'], main: [G.cases, G.exhibit], fill: [G.cases, G.exhibit, (C, x, z) => centre(C, x, z, C.pick(['f_statue', 'f_statue_c', 'f_obelisk']), IN), G.study, G.armil], acc: ['f_rune', 'f_statue_c', 'f_globe', 'f_frames'] },
  maestro: { set: 'study', walls: ['f_instr', 'f_instr', ['f_books_l', 'study'], 'f_books'], orn: ['music', 'damask', 'picture'], main: [G.music], fill: [G.harp, G.lounge, (C, x, z) => cluster(C, x, z, 'f_drum', { extra: ['f_cello', 'f_drum', 'f_stand'] }), G.tea], acc: ['f_cello', 'f_harp', 'f_drum'] },
  mystic: { set: ['f_c_magic', 'f_c_tea', 'crystal_ball'], walls: ['f_vit_china', 'f_hutch', ['f_books_l', 'magic'], 'f_vit_curio'], orn: ['damask', 'stars', 'tapestry', 'mirror'], main: [G.seance, G.cush], fill: [G.cush, G.seance, G.chaise, G.div, G.lounge], acc: ['f_palm', 'f_fern', 'f_cage'], hearth: 1 },
};

/** The owner's desk, facing the door. */
function mainDesk(C, o) {
  const vis = C.area > 70 ? C.pick([1, 2, 2]) : C.pick([0, 1]);
  const yawFn = faceIn(C);
  const score = (x, z, q) => dE(C, x, z) * 0.8 + Math.min(q.ins, 3) + C.r() * 2.5;
  const base = { set: o.set, so: { staff: true }, pri: 3, weight: 2 };
  let F = deskSet(C, null, null, 0, { ...base, ...at(score, { gap: 0.5 }), yawFn, visitors: vis });
  F ||= deskSet(C, null, null, 0, { ...base, score, yawFn, visitors: 0, gap: 0.1, edge: 0.1 });
  F ||= wallDesk(C, { set: o.set, pri: 3 });
  if (F) {
    C.focus = [F.x, 1.1, F.z]; C.viewDir = F.yaw + C.jit(0.6);
    // something behind the sitter
    const back = F.p(0, -3);
    if (o.back) wallRun(C, o.back, 2, { near: back, max: 6 });
    if (C.chance(0.5)) C.tryIn(F, C.pick(['f_booktower', 'f_globe', 'f_fern']), 1.9 * C.r.sign(), 0, 0, { max: 0.6, gap: 0.1 });
  }
  return F;
}

export function office(C) {
  const A = OFFICE[C.arch] || OFFICE.scholar, arch = C.arch;
  C.brew = C.pick(BREWS);
  const first = A.walls.find((w) => typeof w === 'string' && C.size(w)[0] > 1.1);
  const deskFirst = C.chance(0.6);
  const D = deskFirst ? mainDesk(C, { set: A.set, back: C.chance(0.6) ? first : null }) : null;
  const H = fire(C, A.hearth ?? 0.75, { over: A.over2, seats: C.area < 60 ? 'single' : undefined });
  if (!D && !deskFirst) mainDesk(C, { set: A.set, back: first });
  if (arch === 'maestro' && C.chance(0.6)) C.wprop('f_organ', { front: 1 });
  if (arch === 'astronomer') { scopes(C, 2); medallion(C, C.cx, C.cz, 2.2, { m2: 'filler_navy', n: 16 }); }
  if (arch === 'registrar' && C.area > 80) place(C, B(bench, { t: 'f_counter', set: 'office', light: 'lamp', pad: 1.6, fill: (F, y) => { dress(C, F, 2.3, 0.55, y, 'office', { light: 'lamp', n: 2, pri: 1.5 }); C.put(F, 'f_stool_hi', 0.4, -0.7, 0, { so: { staff: true } }); } }), SC.near(C));
  if (arch === 'mystic' && C.chance(0.6)) sigil(C, C.cx, C.cz, 1.6);
  if (arch === 'naturalist') { const p = C.any(1, 1, 0, { h: 1.7, gap: 0.5 }); if (p) perch(C, p[0], p[1]); }
  if (arch === 'duellist') for (const s of [-1, 1]) C.wprop('f_armour', { near: [C.entry.x + s * 2.5 * C.entry.nz, C.entry.z - s * 2.5 * C.entry.nx], max: 5 });
  if (arch === 'antiquarian') for (let i = 0; i < 2; i++) wallExhibit(C, { set: ['bust', 'f_bust', 'f_amphora', 'f_abstract'] });
  if (arch === 'scholar' && C.chance(0.4)) { const F = C.wall(2.8, 0.2, { flat: true, y0: 0.9, h: 2.6 }); if (F) blackboard(C, F, 2.5, 1.3, 1.1, { kind: C.pick(['geo', 'grid', 'orbit']) }); }

  if (C.chance(A.run ?? 0.35)) shelfRun(C, { len: C.range(5, 14), fill: arch === 'alchemist' ? 'jars' : 'books' });
  // signature grouping
  if (C.area > 55) for (const m of C.shuffle(A.main)) if (place(C, m, SC.apart(C), { w: 2.6, d: 2.6 })) break;
  if (!H && C.area > 50 && !(C.chance(0.6) && wallLounge(C))) place(C, C.chance(0.5) ? G.lounge : G.pair, SC.apart(C));
  if (C.area > 110 && arch !== 'alchemist' && arch !== 'registrar') vignette(C, { set: A.set, orn: A.orn[0] === 'shelf' ? 'chart' : A.orn[0] });
  if (C.area > 160 && C.L / C.D > 1.3 && C.chance(0.5)) partition(C, inward(C), C.range(-0.1, 0.25), 'f_stack_l');
  if (first) wallRun(C, first, C.r.int(2, 3));
  fill(C, A.fill, 32, 7);
  walls(C, A.walls, 16, 14);
  if (A.over) lines(C, A.over, C.n(70, 1, 3));
  if (arch === 'naturalist') hangs(C, 'f_hangpot', 3, 2.8, 1);
  if (arch === 'registrar' && C.mess > 0.5) litter(C, 'f_litter', 3);
  if (A.shelf) ornaments(C, 'shelf', 2, { set: A.shelf });
  finish(C, A.orn, { acc: A.acc, under: A.under, rugs: arch !== 'alchemist', upper: arch === 'duellist' ? 'shields' : arch === 'parlour' ? 'plates' : arch === 'alchemist' ? false : undefined });
}

// ------------------------------------------------------------------ studies
export function study(C) {
  const arch = C.arch, F = inward(C);
  const along = F.yaw + HP; // table long axis along the room
  let orn = ['picture', 'chart', 'tapestry', 'notices'], wl = [...BOOKS, ['f_books_l', 'study']], acc, extra = [G.pair, G.nook, G.stackL, G.globe];
  const H = fire(C, { lounge: 1, games: 0.9, reading: 0.7, carrels: 0.5, stacks: 0.4, scriptorium: 0.4, atelier: 0.5, maps: 0.6, recital: 0.6 }[arch] ?? 0.7, arch === 'lounge' ? { seats: C.pick(['sofa', 'trio', 'sofa']), front: 3.4 } : {});
  const run = (len) => shelfRun(C, { len, h: Math.min(3.8, C.h - 1) });

  switch (arch) {
    case 'reading': {
      run(C.range(6, 16));
      const t = C.L > 12 && C.chance(0.6) ? 'f_trestle_l' : 'f_trestle', light = C.pick(['lamp', 'lamp', 'candelabra']);
      const rot = C.chance(0.7) ? HP : 0;
      const tl = t === 'f_trestle_l' ? 6.2 : 4.8; const n = lattice(C, F, rot ? 3.9 : tl, rot ? tl : 3.9, (x, z, y) => focus(C, tableSet(C, x, z, y, { table: t, ends: false, light, set: 'study', max: 1.2, anywhere: false, gap: 0.8, skip: 0.1 * C.mess, rug: C.chance(0.4), pri: 2 })), { rot, max: C.n(32, 1, 6), order: (c) => Math.hypot(c[0], c[1]) });
      if (!n) focus(C, tableSet(C, C.cx, C.cz, along, { light, set: 'study', pri: 2 }) || roundSet(C, C.cx, C.cz, { light }));
      extra = [G.pair, G.globe, G.lectern, G.stackL, G.nook];
      break;
    }
    case 'carrels': {
      wallRow(C, 'f_carrel', C.n(18, 3, 8), { near: C.wins[0] ? [C.wins[0].x, C.wins[0].z] : undefined, sp: 0.15 });
      const n = lattice(C, F, 4.6, 4.8, (x, z, y) => focus(C, deskIsland(C, x, z, y, { t: 'f_carrel', n: 2, max: 1, anywhere: false, gap: 0.8 })), { rot: C.chance(0.5) ? HP : 0, max: C.n(38, 1, 5), shuffle: true });
      if (!n) focus(C, place(C, G.carrels, SC.mid(C)));
      run(6); extra = [G.round, G.stack, G.nook, G.stackL];
      break;
    }
    case 'lounge': {
      if (C.chance(0.5)) run(C.range(4, 10));
      focus(C, lounge(C, null, null, 0, at(SC.apart(C), { yawFn: faceMid(C) })));
      wallLounge(C); if (C.area > 140) wallLounge(C);
      fill(C, [G.lounge, G.round, G.cush, G.chess, G.pair, G.chaise, G.stackL], 24, 8);
      wl = ['f_books', ['f_books_l', 'home'], ['f_sideboard', 'tea'], 'f_clock', 'f_books_b', 'f_daybed'];
      orn = ['tapestry', 'banner', 'salon', 'notices', 'picture']; extra = [G.nook, G.pair, G.plant];
      acc = ['f_fern', 'f_palm', 'f_booktower'];
      break;
    }
    case 'stacks': {
      run(C.range(8, 20));
      const rot = C.chance(0.6) ? 0 : HP, name = C.chance(0.75) ? 'f_stack' : 'f_stack_l';
      const half = C.r.sign();
      lattice(C, F, rot ? 2.7 : 3.8, rot ? 3.8 : 2.7, (x, z, y) => stacks(C, x, z, y, { name, max: 0.6, anywhere: false, gap: 0.9 }), { rot, max: C.n(16, 2, 9), order: (c) => -c[1] * half + C.r() });
      focus(C, place(C, C.pick([G.study, G.round, G.lectern]), SC.apart(C)));
      extra = [G.study, G.lectern, G.pair, G.pile]; acc = ['f_trolley', 'f_globe', 'f_bookpile', 'f_lectern'];
      break;
    }
    case 'games': {
      const ch = C.pick(['f_chair_c', 'f_chair_d', 'f_chair_b']);
      if (C.chance(0.5)) lattice(C, F, 3.4, 3.8, (x, z, y) => focus(C, chessSet(C, x, z, y, { chair: ch, max: 0.8, anywhere: false, gap: 0.8 })), { max: C.n(28, 2, 6), shuffle: true, rot: C.chance(0.5) ? HP : 0 });
      else for (let i = 0; i < C.n(35, 2, 5); i++) focus(C, chessSet(C, null, null, C.chance(0.5) ? 0 : HP, at(SC.apart(C), { chair: ch })));
      place(C, G.cards, SC.apart(C));
      fill(C, [G.cards, G.lounge, G.cush, B(tableSet, { set: ['f_c_coins', 'f_c_meal'], light: 'candelabra' })], 45, 3);
      wl = ['f_vit_trophy', ['f_sideboard', 'meal'], 'f_books', 'f_vit_curio', 'f_clock']; orn = ['banner', 'arms', 'notices', 'picture'];
      break;
    }
    case 'scriptorium': {
      const rot = C.chance(0.5) ? 0 : HP;
      if (C.chance(0.5)) lattice(C, F, 1.9, 2.6, (x, z, y) => { const S = spot(C, x, z, 1.0, 1.5, y, { max: 0, anywhere: false, gap: 0.3, h: 1.2 }); if (!S) return null; C.put(S, 'f_scribe', 0, 0.3, 0); C.put(S, 'f_stool_hi', 0, -0.45, 0); if (C.chance(0.3)) candlesIn(C, S, -0.32, 1.115, 0.66, { kind: 'bare', pri: 1 }); return focus(C, S); }, { rot, max: C.n(9, 4, 14), order: (c) => Math.hypot(c[0], c[1]) });
      else { wallRow(C, 'f_scribe', C.n(16, 3, 8), { sp: 0.5 }); fill(C, [G.scribes], 40, 3); }
      place(C, B(one, { n: 'f_press2', pad: 0.8 }), SC.apart(C));
      place(C, G.lectern, SC.mid(C));
      lines(C, 'papers', 2);
      wl = ['f_scrolls', 'f_scrolls', 'f_books_t', 'f_books', ['f_planchest', 'study']]; orn = ['tapestry', 'chart']; extra = [G.study, G.pile];
      break;
    }
    case 'atelier': {
      const S = spot(C, null, null, 4.4, 4.4, C.r() * 3, at(SC.win(C), { h: 1.9, gap: 0.3 }));
      if (S) {
        roundRug(C, S.x, S.z, 2.3);
        const m = C.pick(['f_statue_b', 'f_mannequin', 'f_clothed', 'f_chaise']);
        C.put(S, m, 0, 0, 0); if (m === 'f_clothed') { C.on(S, 'f_amphora', 0, 0.775, 0, 0, { s: 0.6 }); C.on(S, 'fruitbowl', 0.3, 0.775, 0.15); }
        const n = C.r.int(2, 4); for (let i = 0; i < n; i++) { const a = (i / n) * 3.6 - 1.8; C.put(S, i % 2 ? 'f_easel' : 'f_easel_b', Math.sin(a) * 1.6, Math.cos(a) * 1.6, a); if (C.chance(0.6)) C.put(S, 'f_stool', Math.sin(a) * 2.3, Math.cos(a) * 2.3, a + PI); }
        focus(C, S, 1.3);
      } else focus(C, place(C, G.easels, SC.win(C)));
      place(C, G.art, SC.apart(C));
      fill(C, [G.easels, G.art, G.chaise, G.exhibit, G.drafts], 40, 4);
      wl = ['f_frames', 'f_frames', ['f_planchest', 'art'], 'f_rk_crock', ['f_drawers', 'art']]; orn = ['salon', 'picture', 'salon', 'picture'];
      acc = ['f_mannequin', 'f_statue_b', 'f_easel', 'f_palm'];
      break;
    }
    case 'maps': {
      focus(C, tableSet(C, null, null, along, at(SC.mid(C), { table: C.area > 120 ? 'f_trestle_l' : 'f_trestle', set: 'map', ends: false, skip: 0.5, rug: true, light: 'candelabra', pri: 2.5, n: 5 })) || tableSet(C, C.cx, C.cz, 0, { set: 'map' }));
      place(C, G.globe, SC.apart(C));
      wallRow(C, 'f_draft', C.n(40, 1, 3), { sp: 0.6 });
      fill(C, [G.drafts, G.armil, G.map, B(one, { n: 'f_mapstand', pad: 0.6 })], 45, 3);
      wl = [['f_planchest', 'map'], 'f_scrolls', ['f_planchest', 'map'], 'f_books']; orn = ['land', 'chart', 'land', 'stars']; acc = ['f_globe', 'f_rolls', 'f_mapstand'];
      break;
    }
    case 'recital': {
      const O = C.chance(0.5) ? C.wprop('f_organ', { far: E(C), front: 1.2, center: true }) : null;
      const M = musicSet(C, O ? O.X(2.5, 2.5) : null, O ? O.Z(2.5, 2.5) : null, 0, at(SC.far(C), { yawFn: faceIn(C) }));
      const T = M || O;
      if (T) {
        C.focus = [T.x, 1.2, T.z];
        const S = new Frame(T.x, T.z, yawTo(T.x, T.z, C.cx, C.cz) + (Math.hypot(T.x - C.cx, T.z - C.cz) < 1 ? 1 : 0));
        const ch = C.pick(['f_chair_c', 'f_chair_b', 'f_chair_d']);
        for (let r = 0; r < C.n(40, 2, 4); r++) for (let i = -3; i <= 3; i++) { const rad = 3.4 + r * 1.3, a = i * (0.85 / rad); C.tryIn(S, ch, Math.sin(a) * rad, Math.cos(a) * rad, a + PI + C.jit(0.1), { gap: 0.1 }); }
      }
      wl = ['f_instr', 'f_instr', ['f_books_l', 'study']]; orn = ['music', 'damask', 'tapestry']; acc = ['f_harp', 'f_cello', 'f_drum']; extra = [G.harp, G.pair];
      break;
    }
  }
  if (!H && !C.lamps.length) place(C, G.nook, SC.any(C));
  if (C.chance(0.7) && wl.includes('f_books')) wallRun(C, books(C), C.r.int(2, 4));
  fill(C, extra, 40, 5);
  walls(C, wl, 18, 12);
  finish(C, orn, { acc, curtains: arch === 'atelier' ? 0 : 0.6, per: arch === 'atelier' || arch === 'maps' ? 14 : 22, maxO: 12 });
}

// ------------------------------------------------------------------ quarters
const HOME = ['f_wardrobe', ['f_drawers', 'home'], 'f_wash', ['f_books_l', 'home'], 'f_press', 'f_trunk', 'f_books', 'f_bureau'];
const HORN = ['picture', 'tapestry', 'picture', 'mirror', 'salon', 'shelf'];

/** Beds in a row along the walls. */
function bedRow(C, name, n, o = {}) {
  const [w, h, d] = C.size(name), pitch = w + (o.gap ?? 1.1);
  let k = 0, last = o.near || null;
  const t = o.t || C.ca;
  for (let i = 0; i < n; i++) {
    const F = C.wgroup(pitch, d + (o.foot === false ? 0.1 : 0.7), { h: Math.max(h, 1.2), near: last || undefined, far: last ? undefined : E(C), front: 0.6, pad: 0, gap: 0, jit: 0.1, tries: 16 });
    if (!F) break;
    last = [F.x, F.z];
    const bx = -pitch / 2 + w / 2 + 0.05;
    C.put(F, name, bx, d / 2 + 0.08, 0, { t: o.mix ? C.cloth(i) : t });
    const nx = bx + w / 2 + 0.4;
    if (o.screen && i % 2) C.put(F, 'f_screen', nx + 0.2, 1.1, HP);
    else { C.put(F, 'f_night', nx, 0.3, 0); if (i % 2 === 0) candlesIn(C, F, nx, 0.65, 0.3, { kind: 'one', pri: 1.2 }); else C.topIn(F, nx, 0.65, 0.3); }
    if (o.foot !== false) C.put(F, o.footP || 'f_trunk', bx, d + 0.42, 0);
    if (!k) focus(C, F.sub(0, 1.2));
    k++;
  }
  return k;
}

export function quarters(C) {
  const arch = C.arch, F = inward(C), far = E(C);
  let wl = HOME, orn = HORN, extra = [G.tea, G.pair, G.desk, G.chaise, G.div, G.chess], acc = ['f_fern', 'f_palm'], nfill = C.n(28, 1, 7);
  const bed = (n, o = {}) => { const b = bedSet(C, n, { far, ...o }) || bedSet(C, 'f_bed', { far }) || (C.wprop('f_daybed', { front: 0.3 })); if (b && !C.focus) { C.focus = [b.X(0, 1.2), 1.1, b.Z(0, 1.2)]; C.viewDir = b.yaw + C.jit(0.7); } return b; };
  const near = (b, n, o = {}) => C.wprop(n, { near: b ? [b.x, b.z] : undefined, front: 0.6, ...o });

  switch (arch) {
    case 'suite': {
      const b = bed(C.pick(['f_poster', 'f_poster', 'f_halfbed']), { center: true });
      if (b) { ornament(C, C.pick(['tapestry', 'damask']), { near: [b.x, b.z], max: 1.5, y0: 2.75, h: 1.4 }); near(b, 'f_wardrobe'); }
      const H = fire(C, 0.9, { score: (x, z) => -dE(C, x, z) * 0.5, seats: C.pick(['sofa', 'trio', 'pair']) });
      if (b && C.chance(0.7)) { const q = b.p(2.8 * C.r.sign(), 1.8); divider(C, q[0], q[1], b.yaw + HP, { kind: C.pick(['f_screen_w', 'f_screen']), gap: 0.4, max: 1.5 }); }
      if (C.area > 110) place(C, H ? C.pick([G.meal, G.bath, G.lounge]) : G.lounge, SC.apart(C));
      place(C, G.desk, SC.win(C));
      vignette(C);
      near(b, C.pick(['f_vanity', 'f_mirror']));
      break;
    }
    case 'twin': {
      const n = C.pick(['f_bed', 'f_poster_s', 'f_bed']);
      const b = bed(n, { sideSign: 1, t: C.ca });
      if (b) { bedSet(C, n, { near: [b.x, b.z], sideSign: -1, t: C.chance(0.5) ? C.ca : C.cb }); near(b, 'f_wardrobe'); }
      fire(C, 0.6);
      if (C.area > 100) wallLounge(C);
      wallDesk(C); if (C.chance(0.6)) wallDesk(C);
      extra = [G.round, G.chess, G.cush, G.pair, G.div];
      break;
    }
    case 'dormitory': {
      const n = C.area > 120 && C.chance(0.5) ? 'f_poster_s' : C.pick(['f_bed', 'f_cot', 'f_bed']);
      const k = bedRow(C, n, C.n(14, 3, 10), { gap: 1.2, mix: C.chance(0.3) });
      if (!k) bed('f_bed');
      const p = C.best(3.4, 3.4, 0, SC.mid(C), { gap: 0.4 });
      if (p) {
        roundRug(C, p[0], p[1], 2.2);
        if (C.chance(0.6) && stove(C, p[0], p[1])) { for (let i = 0; i < 4; i++) { const a = i * HP + 0.7; C.try(C.pick(['f_chair_b', 'f_pouf', 'f_club']), p[0] + Math.sin(a) * 1.5, p[1] + Math.cos(a) * 1.5, a + PI, { gap: 0.1 }); } }
        else roundSet(C, p[0], p[1], { set: 'study', rug: false });
      }
      wl = ['f_wardrobe', 'f_wash', ['f_drawers', 'study'], 'f_press']; orn = ['banner', 'notices', 'picture', 'pegs'];
      extra = [G.round, G.cush, G.chess]; nfill = C.n(70, 0, 2);
      if (C.mess > 0.5) litter(C, ['f_satchel', 'f_spill'], 4, { path: 0.8 });
      break;
    }
    case 'bedsit': {
      const b = C.chance(0.4) ? focus(C, C.wprop('f_daybed', { far, front: 0.8 })) : bed(C.pick(['f_bed', 'f_bed_d', 'f_halfbed']));
      if (!b) bed('f_bed');
      fire(C, 0.7, { seats: C.pick(['single', 'pair']) });
      if (!place(C, G.desk, SC.win(C))) wallDesk(C);
      wallRun(C, books(C), 2);
      wl = [...HOME, 'f_books', 'f_books_b', 'f_books_n']; extra = [G.study, G.stackL, G.nook, G.pile, G.globe, G.chess]; acc = ['f_booktower', 'f_globe', 'f_fern'];
      orn = ['chart', 'picture', 'shelf', 'notices'];
      break;
    }
    case 'rustic': {
      const H = fire(C, 1, { seats: 'settle', over: C.pick(['antlers', 'panel', 'arms']), mat: 'trim' });
      if (H) { C.tryIn(H, 'f_woodpile', 3, 0.4, 0, { max: 1.5 }); C.tryIn(H, 'cauldron', -1.9, 1.2, 0, { max: 0.8 }); }
      bed(C.pick(['f_bed', 'f_bed_d']), { t: C.ca });
      wallLounge(C, { sofa: 'f_settle', set: 'meal', orn: 'antlers' });
      tableSet(C, null, null, F.yaw + HP, at(SC.apart(C), { table: C.area > 100 ? 'f_trestle' : 'f_table', bench: true, ends: false, set: 'meal', pri: 2 }));
      lines(C, C.pick(['herbs', 'pots']), C.n(60, 1, 2));
      wl = ['f_hutch', 'f_hutch', 'f_press', 'f_coffer', 'f_wash', ['f_table', 'meal'], 'f_barrels']; orn = ['antlers', 'pegs', 'shelf', 'tapestry'];
      extra = [G.wheel, G.sit, B(one, { n: 'f_loom', pad: 0.8 }), G.chess]; acc = ['f_pots', 'f_hamper', 'f_barrel'];
      break;
    }
    case 'boudoir': {
      const bn = C.area > 100 ? 'f_poster' : C.pick(['f_halfbed', 'f_poster']), b = bed(bn, { center: true, foot: true });
      if (b && bn === 'f_halfbed') ornament(C, 'damask', { near: [b.x, b.z], max: 1.5, y0: 2.75, h: 1.4 });
      near(b, 'f_vanity', { front: 0.9 }); near(b, 'f_mirror'); near(b, 'f_wardrobe');
      if (b && C.area > 90) { const q = b.p(3.0 * C.r.sign(), 1.8); divider(C, q[0], q[1], b.yaw + HP, { kind: 'f_screen_w', gap: 0.4, max: 1.5 }); }
      const H = fire(C, 1, { over: 'mirror', seats: C.area > 100 ? 'trio' : 'pair' });
      if (!H || C.area > 130) wallLounge(C, { orn: 'salon' });
      vignette(C, { t: 'f_console', flank: 'f_torchere', orn: 'mirror' });
      if (C.area > 90) place(C, H ? G.flowers : G.lounge, SC.mid(C));
      place(C, G.chaise, SC.win(C)); place(C, G.tea, SC.apart(C));
      if (C.area > 100) place(C, G.bath, SC.apart(C));
      if (C.area > 130) place(C, G.harpC, SC.apart(C));
      wl = [['f_drawers', 'home'], 'f_vit_china', ['f_console', 'home'], 'f_bureau', 'f_books', ['f_sideboard', 'home'], 'f_books_b']; orn = ['salon', 'tapestry', 'mirror', 'damask', 'picture'];
      extra = [G.lounge, G.pair, G.nook, G.chess]; acc = ['f_palm', 'f_mannequin', 'f_topiary', 'f_fern'];
      break;
    }
    case 'infirmary': {
      const white = ct([0.4, 0.4, 0.38]);
      const k = bedRow(C, 'f_cot', C.n(14, 3, 12), { gap: 1.4, t: C.chance(0.5) ? white : C.ca, screen: true, foot: false });
      if (!k) bed('f_cot', { t: white });
      place(C, B(deskSet, { set: 'potion', chair: 'f_chair_d', so: { staff: true }, rug: false }), SC.near(C));
      wl = ['f_apoth', 'f_jars', 'f_press', 'f_wash', ['f_sideboard', 'potion'], 'f_rk_linen']; orn = ['botanic', 'clock', 'shelf'];
      extra = [B(workSet, { table: 'f_table', set: 'potion', per: 1, chair: 'f_stool', light: 'lamp' }), G.pair]; nfill = C.n(80, 0, 2); acc = ['f_fern', 'f_trolley'];
      break;
    }
    case 'bachelor': {
      bed(C.pick(['f_bed', 'f_cot', 'f_bed_d']), { stands: 1 });
      if (!fire(C, 0.5, { seats: 'single', over: 'arms' })) { const p = C.any(1, 1, 0, { h: 2.6, gap: 1 }); if (p) stove(C, p[0], p[1]); }
      const hobby = C.pick(['arms', 'craft', 'astro', 'games']);
      if (hobby === 'arms') { wl = ['f_weapons', 'f_coffer', 'f_wardrobe', 'f_armour', 'f_wash']; place(C, B(one, { n: 'f_dummy', pad: 1.5 }), SC.apart(C)); orn = ['arms', 'antlers', 'banner']; }
      else if (hobby === 'craft') { wl = [['f_workbench', 'craft'], 'f_rk_boxes', 'f_trunk', 'f_cupboard']; place(C, B(workSet, { per: 1 }), SC.win(C)); orn = ['chart', 'shelf', 'notices']; }
      else if (hobby === 'astro') { scopes(C, 1); place(C, G.armil, SC.apart(C)); wallDesk(C, { set: 'astro' }); orn = ['stars', 'chart', 'land']; }
      else { place(C, G.chess, SC.apart(C)); place(C, G.cards, SC.apart(C)); wl = ['f_vit_trophy', 'f_brooms', 'f_wardrobe', ['f_sideboard', 'meal']]; orn = ['banner', 'notices', 'arms']; }
      litter(C, ['f_satchel', 'f_spill', 'f_litter'], Math.round(C.mess * 5), { path: 0.8 });
      extra = [G.pair, B(tableSet, { table: 'f_table_sq', set: 'meal', skip: 0.3 }), G.pile]; acc = ['f_trunks', 'f_bookpile', 'f_hamper'];
      break;
    }
    case 'family': {
      const b = bed('f_bed_d', { center: C.chance(0.5) });
      const c = bedSet(C, 'f_bed', { far, t: C.cb }); if (c && C.area > 150) bedSet(C, 'f_cot', { near: [c.x, c.z], t: C.cc });
      if (b) divider(C, b.X(0, 4.2), b.Z(0, 4.2), b.yaw, { kind: C.pick(['f_screen_w', 'f_stack_l']), n: 1, gap: 0.5 });
      fire(C, 0.9, { seats: 'sofa', front: 3.2 });
      vignette(C, { t: 'f_sideboard', set: 'meal' });
      place(C, G.meal, SC.apart(C));
      wl = [...HOME, 'f_hutch', ['f_sideboard', 'meal']]; extra = [G.cush, G.wheel, G.chess, G.music, G.round];
      break;
    }
  }
  const cosy = arch !== 'infirmary' && arch !== 'dormitory';
  if (cosy) nfill = C.n(22, 1, 9);
  infill(C, extra, { max: nfill, minR: cosy ? 1.5 : 1.7, small: G.small });
  walls(C, wl, cosy ? 13 : 17, cosy ? 16 : 12);
  finish(C, orn, { acc, per: cosy ? 15 : 20, maxO: cosy ? 13 : 10, rugs: arch === 'infirmary' ? false : undefined, upper: arch === 'rustic' ? 'plates' : arch === 'boudoir' ? 'swags' : arch === 'infirmary' || arch === 'dormitory' ? (arch === 'dormitory' ? 'pennants' : false) : undefined, curtains: arch === 'infirmary' ? 0.3 : arch === 'boudoir' ? 1 : 0.9, under: arch === 'rustic' ? ['f_bench', 'plants'] : undefined });
}
