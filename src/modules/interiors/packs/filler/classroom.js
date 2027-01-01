// Classrooms: a teaching front plus one of many seating archetypes.
import { TAU, clamp, lerp } from '../../lib.js';
import { Frame, box, PI, HP, yawTo, snap90, TOP, angDiff } from './space.js';
import { rugIn, roundRug, dress, candlesIn, brew, blackboard, ornament, ornaments, shelfRun, curtains, line, hang, hearth, glowAt } from './decor.js';
import { tableSet, workSet, stacks, infill, IN, lineWalls, wallRun, accents, underWindows, exhibit, centre, cushions, pair, cluster, spot } from './groups.js';
import { BREWS } from './mats.js';
import { upperWalls, crossBanners, grove } from './common.js';
import { banner, carpet, standLight } from './decor.js';
import { hring, hstroke } from './model.js';

// ------------------------------------------------------------------ seat units (local frame: students face +Z)
// Each unit: w, d (footprint), n seats, ox/oz footprint offset, build(C, F, K)
const J = (C, a) => C.jit(a * (0.3 + C.mess));
function deskClutter(C, F, x, y, z, set, p = 0.75) {
  if (!C.chance(p * (0.5 + C.mess)) || !C.rich(-6000)) return;
  C.on(F, C.pick(set), x + C.jit(0.05), y, z, C.jit(0.3));
}
const STUDY = ['f_c_study', 'f_c_study2', 'f_c_study3', 'f_c_books'];

function units(C, K) {
  const ch = K.chair, st = K.stool, cl = K.clutter || STUDY;
  const bag = (F, x, z) => { if (C.chance(0.12 * C.mess * 2)) C.item('f_satchel', F.X(x, z), 0, F.Z(x, z), F.yaw + C.jit(1)); };
  return {
    desk2: { w: 1.45, d: 1.25, n: 2, build(F) { C.put(F, 'f_desk2', 0, 0.3, 0); for (const s of [-0.36, 0.36]) { C.put(F, ch, s + J(C, 0.04), -0.33 - C.r() * 0.06, J(C, 0.2)); deskClutter(C, F, s, 0.775, 0.28, cl); } bag(F, 0, -0.4); } },
    desk2b: { w: 1.45, d: 1.2, n: 2, build(F) { C.put(F, 'f_desk2', 0, 0.28, 0); C.put(F, 'f_bench_s', 0, -0.36, J(C, 0.04)); deskClutter(C, F, -0.35, 0.775, 0.26, cl); deskClutter(C, F, 0.35, 0.775, 0.26, cl); } },
    form: { w: 1.52, d: 1.15, n: 2, build(F) { C.put(F, 'f_deskform', 0, 0, 0); C.occupy(F.x, F.z, 1.5, 1.1, F.yaw, 0.8); deskClutter(C, F, -0.36, 0.78, 0.24, cl); deskClutter(C, F, 0.36, 0.78, 0.24, cl); } },
    desk1: { w: 0.8, d: 1.2, n: 1, build(F) { C.put(F, 'f_desk1', 0, 0.3, 0); C.put(F, ch, J(C, 0.04), -0.32, J(C, 0.2)); deskClutter(C, F, 0, 0.77, 0.3, cl); } },
    desk3: { w: 2.42, d: 1.2, n: 4, build(F) { C.put(F, 'f_desk3', 0, 0.3, 0); C.put(F, 'f_bench', 0, -0.36, 0, { s: [1.3, 1, 1], seat: false }); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.58; C.seatIn(F, x, -0.36, 0, 'bench', { height: 0.46 }); if (i % 2 === 0 || C.mess > 0.6) deskClutter(C, F, x + 0.2, 0.78, 0.3, cl, 0.6); } } },
    pew: { w: 2.22, d: 0.75, n: 3, build(F) { C.put(F, 'f_pew', 0, 0, 0); } },
    bench3: { w: 1.82, d: 0.6, n: 3, build(F) { C.put(F, 'f_bench', 0, 0, 0); } },
    bench2: { w: 1.32, d: 0.6, n: 2, build(F) { C.put(F, 'f_bench_s', 0, 0, 0); } },
    scribe: { w: 0.95, d: 1.35, n: 1, build(F) { C.put(F, 'f_scribe', 0, 0.28, 0); C.put(F, 'f_stool_hi', 0, -0.42, 0); } },
    scribe2: { w: 1.9, d: 1.35, n: 2, build(F) { for (const s of [-0.48, 0.48]) { C.put(F, 'f_scribe', s, 0.28, 0); C.put(F, 'f_stool_hi', s, -0.42, 0); } } },
    draft: { w: 1.55, d: 1.55, n: 2, build(F) { C.put(F, 'f_draft', 0, 0.28, 0); for (const s of [-0.38, 0.38]) C.put(F, 'f_stool_hi', s, -0.55, 0); } },
    music: { w: 0.75, d: 1.15, n: 1, build(F) { C.put(F, ch, 0, -0.3, 0); C.put(F, 'f_stand', 0.05, 0.35, PI, { occ: true }); } },
    music2: { w: 1.4, d: 1.15, n: 2, build(F) { for (const s of [-0.36, 0.36]) C.put(F, ch, s, -0.3, -s * 0.3); C.put(F, 'f_stand', 0, 0.35, PI, { occ: true }); } },
    easel: { w: 1.0, d: 1.5, n: 1, build(F) { C.put(F, C.chance(0.5) ? 'f_easel' : 'f_easel_b', 0, 0.35, PI); C.put(F, st, 0, -0.5, 0); } },
    easel2: { w: 1.9, d: 1.5, n: 2, build(F) { for (const s of [-0.48, 0.48]) { C.put(F, s < 0 ? 'f_easel' : 'f_easel_b', s, 0.35, PI + s * 0.15); C.put(F, st, s, -0.5, 0); } } },
    // shared tables
    tab4: { w: 1.9, d: 2.2, n: 4, build(F) { C.put(F, 'f_table', 0, 0, 0); for (const s of [-1, 1]) for (const x of [-0.45, 0.45]) C.put(F, ch, x + J(C, 0.05), s * 0.78, (s > 0 ? PI : 0) + J(C, 0.2)); dress(C, F, 1.6, 0.75, 0.78, K.set || 'study', { n: 3, light: K.tlight && C.chance(0.5) ? K.tlight : false, keep: C.chance(0.3) }); } },
    tab6: { w: 3.1, d: 2.2, n: 6, build(F) { C.put(F, 'f_table', 0, 0, 0); for (const s of [-1, 1]) { for (const x of [-0.45, 0.45]) C.put(F, ch, x, s * 0.78, (s > 0 ? PI : 0) + J(C, 0.2)); C.put(F, ch, s * 1.25, 0, -s * HP); } dress(C, F, 1.6, 0.75, 0.78, K.set || 'study', { n: 3, light: K.tlight && C.chance(0.5) ? K.tlight : false, keep: C.chance(0.3) }); } },
    long8: { w: 3.05, d: 2.1, n: 8, build(F) { C.put(F, 'f_trestle', 0, 0, 0); for (const s of [-1, 1]) { C.put(F, 'f_bench', 0, s * 0.8, s > 0 ? PI : 0, { s: [1.5, 1, 1], seat: false }); for (let i = 0; i < 4; i++) C.seatIn(F, (i - 1.5) * 0.68, s * 0.8, s > 0 ? PI : 0, 'bench', { height: 0.46 }); } dress(C, F, 2.8, 0.8, 0.8, K.set || 'study', { n: 4, light: K.tlight || 'candle', lightAt: 'mid', pri: 1.2 }); } },
    long6: { w: 3.05, d: 2.2, n: 6, build(F) { C.put(F, 'f_trestle', 0, 0, 0); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) C.put(F, ch, (i - 1) * 0.92 + J(C, 0.05), s * 0.83, (s > 0 ? PI : 0) + J(C, 0.2)); dress(C, F, 2.8, 0.8, 0.8, K.set || 'study', { n: 4, light: K.tlight || 'candle', lightAt: 'mid', pri: 1.2 }); } },
    long10: { w: 4.45, d: 2.4, n: 10, build(F) { C.put(F, 'f_trestle_l', 0, 0, 0); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) C.put(F, ch, (i - 2) * 0.85 + J(C, 0.05), s * 0.9, (s > 0 ? PI : 0) + J(C, 0.2)); dress(C, F, 4.1, 0.9, 0.8, K.set || 'study', { n: 6, light: K.tlight || 'candelabra', lightAt: 'mid', pri: 1.5 }); } },
    round4: { w: 2.4, d: 2.4, n: 4, build(F) { C.put(F, K.rtable || 'f_round', 0, 0, 0); for (let i = 0; i < 4; i++) { const a = i * HP + 0.78; C.put(F, ch, Math.sin(a) * 0.97, Math.cos(a) * 0.97, a + PI + J(C, 0.2)); } dress(C, F, 0.9, 0.85, 0.77, K.set || 'study', { n: 1, light: K.tlight || false, lightAt: 'mid', keep: C.chance(0.4) }); } },
    round6: { w: 3.0, d: 3.0, n: 6, build(F) { C.put(F, 'f_round_l', 0, 0, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; C.put(F, ch, Math.sin(a) * 1.27, Math.cos(a) * 1.27, a + PI + J(C, 0.15)); } dress(C, F, 1.3, 1.2, 0.78, K.set || 'study', { n: 2, light: K.tlight || 'candle', lightAt: 'mid' }); } },
    cush4: { w: 2.3, d: 2.3, n: 4, build(F) { C.put(F, 'f_low_r', 0, 0, 0); for (let i = 0; i < 4; i++) { const a = i * HP + 0.78; C.put(F, 'f_pouf', Math.sin(a) * 0.9, Math.cos(a) * 0.9, a + PI); } C.on(F, 'crystal_ball', 0, 0.41, 0, 0, { t: [0.55, 0.6, 0.85], s: 1.3 }); if (C.chance(0.5)) candlesIn(C, F, 0.25, 0.41, 0.1, { kind: 'bare', pri: 0.8 }); } },
    work4: { w: 2.3, d: 2.1, n: 4, build(F) { C.put(F, 'f_workbench', 0, 0, 0); for (const s of [-1, 1]) for (const x of [-0.55, 0.55]) C.put(F, 'f_stool_hi', x + J(C, 0.08), s * 0.8, s > 0 ? PI : 0); dress(C, F, 2.0, 0.75, 0.9, K.set || 'craft', { n: 4, keep: C.chance(0.3) }); } },
    work6: { w: 3.05, d: 2.1, n: 6, build(F) { C.put(F, 'f_trestle', 0, 0, 0); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) C.put(F, st, (i - 1) * 0.95 + J(C, 0.08), s * 0.8, s > 0 ? PI : 0); if (K.brew) labTop(C, F, 3, 0.8); else dress(C, F, 2.8, 0.8, 0.8, K.set || 'craft', { n: 6, keep: C.chance(0.4) }); } },
    lab4: { w: 2.45, d: 2.2, n: 4, build(F) { C.put(F, 'f_labbench', 0, 0, 0); for (const s of [-1, 1]) for (const x of [-0.6, 0.6]) C.put(F, 'f_stool_hi', x + J(C, 0.08), s * 0.88, s > 0 ? PI : 0); labTop(C, F, 2.4, 0.9); } },
    lab6: { w: 2.45, d: 2.2, n: 6, build(F) { C.put(F, 'f_labbench', 0, 0, 0); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) C.put(F, 'f_stool_hi', (i - 1) * 0.78, s * 0.88, s > 0 ? PI : 0); labTop(C, F, 2.4, 0.9); } },
  };
}
function labTop(C, F, w, y) {
  C._brews = (C._brews || 0) + 1;
  for (const s of [-1, 1]) brew(C, F.X(s * w * 0.27, 0), y, F.Z(s * w * 0.27, 0), { color: C.chance(0.5) ? C.brew : C.pick(BREWS), fumes: C.chance(0.45), light: s > 0 && C._brews % 4 === 1 ? 5 : 0 });
  C.on(F, C.pick(['f_c_potion', 'f_c_potion2']), 0, y, 0, HP + C.jit(0.3), { s: 0.9 });
}

// ------------------------------------------------------------------ archetypes
// layout: rows | arc | horseshoe | grid | long | facing | ring
export const CLASS = {
  rows: { layout: 'rows', units: ['desk2', 'desk2b', 'form'], board: 'text', walls: ['f_books', 'f_books_l', 'f_cupboard', 'f_books_b'], orn: ['chart', 'notices', 'picture', 'clock'], acc: ['f_globe', 'f_fern', 'globe'] },
  exam: { layout: 'rows', units: ['desk1'], dense: 'desk2', board: 'grid', walls: ['f_books', 'f_files', 'f_cupboard'], orn: ['clock', 'banner', 'notices'], acc: ['f_lectern', 'f_clock'] , tidy: true },
  lecture: { layout: 'rows', units: ['desk3', 'form'], board: 'text', walls: ['f_books_t', 'f_books', 'f_books_b'], orn: ['banner', 'tapestry', 'picture'], acc: ['f_statue_d', 'f_globe'], run: true },
  horseshoe: { layout: 'arc', units: ['desk2', 'desk2b'], board: 'geo', walls: ['f_books', 'f_vit_curio', 'f_books_l'], orn: ['chart', 'tapestry', 'banner'], acc: ['f_armil', 'f_fern'], demo: true },
  circle: { layout: 'ring', units: ['bench2', 'desk2b'], board: 'orbit', walls: ['f_books', 'f_scrolls', 'f_vit_curio'], orn: ['stars', 'banner', 'damask'], acc: ['f_armil', 'f_rune'] },
  collegiate: { layout: 'facing', units: ['desk3', 'pew'], board: 'text', walls: ['f_books_t', 'f_books_b'], orn: ['banner', 'arms', 'tapestry'], acc: ['f_statue', 'f_lectern'], run: true },
  seminar: { layout: 'long', units: ['long10', 'long8'], board: 'text', walls: ['f_books_b', 'f_books', 'f_scrolls'], orn: ['picture', 'chart', 'salon'], acc: ['f_globe', 'f_lectern'], run: true, tlight: 'candle' },
  islands: { layout: 'grid', units: ['round6', 'tab6', 'round4'], dense: 'tab4', board: 'geo', walls: ['f_books', 'f_books_l', 'f_vit_curio', 'f_cupboard'], orn: ['notices', 'chart', 'picture'], acc: ['f_fern', 'f_globe', 'f_trolley'], tlight: 'lamp' },
  workshop: { layout: 'grid', units: ['work4', 'work6'], dense: 'work6', set: 'craft', board: 'grid', walls: ['f_rk_boxes', 'f_workbench', 'f_lumber', 'f_cupboard', 'f_rk_crock'], orn: ['chart', 'shelf', 'notices'], acc: ['f_anvil', 'f_loom', 'f_press2', 'f_wheel', 'f_horse'], rough: true },
  music: { layout: 'arc', units: ['music2', 'music'], dense: 'music2', board: 'music', walls: ['f_instr', 'f_books_l', 'f_instr'], orn: ['music', 'damask', 'tapestry'], acc: ['f_drum', 'f_cello', 'f_harp'] },
  herbarium: { layout: 'grid', units: ['work6', 'work4'], dense: 'work6', set: 'herb', board: 'text', walls: ['f_tier', 'f_planter', 'f_apoth', 'f_tier'], orn: ['botanic', 'botanic', 'shelf'], acc: ['f_tree', 'f_palm', 'f_fern'] },
  maps: { layout: 'rows', units: ['draft'], dense: 'tab4', alt: 'long8', set: 'map', clutter: ['f_c_map', 'f_c_scrolls'], board: 'geo', walls: ['f_planchest', 'f_scrolls', 'f_books', 'f_planchest'], orn: ['land', 'chart', 'land'], acc: ['f_globe', 'f_globe', 'f_mapstand', 'f_rolls'] },
  alchemy: { layout: 'grid', units: ['lab4', 'work6'], dense: 'lab6', set: 'potion', brew: true, board: 'text', walls: ['f_jars', 'f_apoth', 'f_jars', 'f_rk_potion'], orn: ['shelf', 'chart'], acc: ['f_cauldrons', 'f_barrels', 'f_bigcaul'] },
  scriptorium: { layout: 'rows', units: ['scribe2', 'scribe'], dense: 'desk3', clutter: ['f_c_scrolls', 'f_c_study3'], board: 'text', walls: ['f_scrolls', 'f_books_t', 'f_books'], orn: ['tapestry', 'chart'], acc: ['f_lectern', 'f_bookpile', 'f_press2'], run: true },
  stars: { layout: 'ring', units: ['round4', 'round4', 'desk2b'], dense: 'cush4', set: 'astro', rtable: 'f_clothed', board: 'orbit', walls: ['f_books', 'f_scrolls', 'f_planchest'], orn: ['stars', 'stars', 'chart'], acc: ['f_scope', 'f_armil', 'f_globe'], tlight: 'candle' },
  studio: { layout: 'ring', units: ['easel2', 'easel'], dense: 'tab4', alt: 'work6', set: 'art', board: 'geo', walls: ['f_frames', 'f_rk_crock', 'f_planchest'], orn: ['salon', 'picture', 'picture'], acc: ['f_statue_b', 'f_mannequin', 'f_easel'] },
  practice: { layout: 'facing', units: ['bench3', 'pew'], board: 'geo', walls: ['f_weapons', 'f_vit_trophy', 'f_target'], orn: ['arms', 'banner', 'banner'], acc: ['f_dummy', 'f_armour', 'f_target'], wide: true },
  beasts: { layout: 'horseshoe', units: ['desk2b', 'desk3'], board: 'text', walls: ['f_vit_spec', 'f_jars', 'f_tank', 'f_books'], orn: ['antlers', 'chart', 'botanic'], acc: ['f_cage', 'f_perch', 'f_skeleton'] },
  seance: { layout: 'grid', units: ['cush4', 'round4'], dense: 'cush4', set: 'tea', rtable: 'f_clothed', board: 'orbit', walls: ['f_vit_china', 'f_hutch', 'f_books_l'], orn: ['damask', 'tapestry', 'stars'], acc: ['f_palm', 'f_fern'], tlight: 'candle' },
  tutorial: { layout: 'grid', units: ['tab6', 'round6', 'long8', 'tab4'], board: 'text', walls: ['f_books', 'f_books_b', 'f_books_l', 'f_books_n'], orn: ['chart', 'picture', 'tapestry'], acc: ['f_globe', 'f_fern', 'f_booktower'], tlight: 'candelabra', run: true },
  runes: { layout: 'horseshoe', units: ['desk2', 'desk3'], dense: 'desk3', board: 'grid', walls: ['f_books_t', 'f_scrolls', 'f_case'], orn: ['chart', 'tapestry'], acc: ['f_rune', 'f_rune', 'f_obelisk'], run: true },
};

// ------------------------------------------------------------------ planning
class Planner {
  constructor(C, clear) { this.C = C; this.base = C.occ.length; this.list = []; this.n = 0; this.o = { h: 0.9, gap: 0.02, clear, edge: 0.35 }; }
  add(U, x, z, yaw) {
    const b = box(x, z, U.w, U.d, yaw, 0.9);
    if (!this.C.fitsB(b, this.o)) return false;
    this.C.occ.push(b); this.list.push({ U, x, z, yaw }); this.n += U.n; return true;
  }
  addIn(U, F, lx, lz, yaw = 0) { return this.add(U, F.X(lx, lz), F.Z(lx, lz), F.yaw + yaw); }
  done() { this.C.occ.length = this.base; return this; }
}

function layout(C, P, A, U, S, cap, tight, small) {
  const F = S.F, z0 = S.front, hw = S.hw, zb = S.back;
  const gx = tight ? 0.12 : 0.55, gz = tight ? 0.3 : 0.5;
  const full = () => P.n >= cap;
  const kind = A.layout;
  if (kind === 'rows' || kind === 'grid') {
    const grid = kind === 'grid';
    const px = U.w + (grid ? (tight ? 0.7 : 1.15) : U.n >= 4 ? (tight ? 0.5 : 0.9) : gx + (U.n === 1 ? 0.25 : 0.1));
    const pz = U.d + (grid ? (tight ? 0.7 : 1.05) : gz);
    const rot = grid && S.rot ? HP : 0, ux = rot ? pz : px, uz = rot ? px : pz, uw = rot ? U.d : U.w, ud = rot ? U.w : U.d;
    const span = hw * 2 - 0.8;
    let cols = Math.max(1, Math.floor((span + (ux - uw)) / ux));
    const maxCols = grid ? 6 : Math.max(2, Math.ceil((cap * 0.45) / U.n) + (tight ? 4 : 0));
    cols = Math.min(cols, tight ? 99 : maxCols);
    const aisle = !grid && cols >= 2 && !tight ? 0.9 : !grid && cols >= 4 ? 0.7 : 0;
    if (aisle && cols * ux + aisle > span + (ux - uw)) cols--;
    const stag = grid && S.stag && !tight;
    for (let r = 0; r < 30 && !full(); r++) {
      const z = z0 - ud / 2 - r * uz; if (z - ud / 2 < zb) break;
      const order = []; for (let c = 0; c < cols; c++) order.push(c);
      order.sort((a, b) => Math.abs(a - (cols - 1) / 2) - Math.abs(b - (cols - 1) / 2));
      for (const c of order) {
        if (full()) break;
        let x = (c - (cols - 1) / 2) * ux + S.shift;
        if (aisle) x += (c < cols / 2 ? -0.5 : 0.5) * aisle * (cols % 2 ? 0 : 1) + (cols % 2 ? Math.sign(c - (cols - 1) / 2) * aisle * 0.6 : 0);
        if (stag && r % 2) x += ux / 2;
        if (!P.addIn(U, F, x, z, rot) && tight) { if (!P.addIn(U, F, x + 0.4, z, rot) && !P.addIn(U, F, x - 0.4, z, rot) && small) P.addIn(small, F, x, z, rot); }
      }
    }
  } else if (kind === 'arc' || kind === 'ring' || kind === 'horseshoe') {
    const ring = kind === 'ring';
    const cz = ring ? S.mid : z0 + (kind === 'horseshoe' ? -0.5 : 1.2), cx = S.shift;
    const r0 = ring ? (tight ? 1.8 : 2.3) + U.d / 2 : (tight ? 2.2 : 3.0) + U.d / 2;
    const step = U.d + (tight ? 0.35 : 0.6), half = ring ? PI : kind === 'horseshoe' ? 1.75 : tight ? 1.45 : 1.2;
    if (kind === 'horseshoe') {
      // straight-sided U
      for (let k = 0; k < 6 && !full(); k++) {
        const rad = (tight ? 1.6 : 2.2) + U.d / 2 + k * (U.d + gz + 0.1), len = (tight ? 3.5 : 3.0) + k * 0.0;
        const depth = Math.max(U.w, Math.min(len + 1, z0 - zb - rad - 1));
        const m = Math.max(1, Math.floor((depth + k * step) / (U.w + 0.1)));
        for (let i = 0; i < m && !full(); i++) for (const s of [-1, 1]) { if (full()) break; const z = z0 - U.w / 2 - i * (U.w + 0.1); if (!P.addIn(U, F, cx + s * rad, z, -s * HP) && small && tight) P.addIn(small, F, cx + s * rad, z, -s * HP); }
        const zb2 = z0 - m * (U.w + 0.1) - U.d / 2 - 0.1, q = Math.max(1, Math.floor((rad * 2 + U.d) / (U.w + 0.1)));
        for (let i = 0; i < q && !full(); i++) P.addIn(U, F, cx + (i - (q - 1) / 2) * (U.w + 0.1), zb2, 0);
      }
      return;
    }
    for (let k = 0; k < 9 && !full(); k++) {
      const r = r0 + k * step, da = (U.w + (tight ? 0.1 : 0.3)) / r;
      const m = Math.max(1, Math.floor((2 * half) / da));
      const idx = []; for (let i = 0; i < m; i++) idx.push(i);
      idx.sort((a, b) => Math.abs(a - (m - 1) / 2) - Math.abs(b - (m - 1) / 2));
      for (const i of idx) {
        if (full()) break;
        const a = ring ? (i / m) * TAU + k * 0.3 : (i - (m - 1) / 2) * da + (!tight && m > 3 ? Math.sign(i - (m - 1) / 2) * 0.12 : 0);
        if (ring && Math.abs(angDiff(a, PI)) < 0.5 / Math.max(1, r / 3) + 0.2) continue; // gap toward the front
        const lx = cx + Math.sin(a) * r, lz = cz - Math.cos(a) * r;
        if (!P.addIn(U, F, lx, lz, -a) && small && tight) P.addIn(small, F, lx, lz, -a);
      }
    }
  } else if (kind === 'long') {
    // tables running toward the front, or across; try a few offsets so a nav path does not empty a whole column
    const across = S.rot, L = across ? U.w : U.d, Wd = across ? U.d : U.w, rot = across ? 0 : HP;
    let px = Wd + (tight ? 0.8 : 1.2); const pz = L + (tight ? 0.8 : 1.3);
    const cols = clamp(Math.floor((hw * 2 - 1.4 - Wd) / px) + 1, 1, tight ? 8 : 5);
    if (!tight && cols > 1) px = clamp((hw * 2 - 2.6 - Wd) / (cols - 1), px, Wd + 3);
    const mid = U.w > 4 ? S.mid6 : null;
    let bestL = null, bestN = -1;
    const base = C.occ.length, l0 = P.list.length, n0 = P.n;
    for (const off of [0, 0.25, -0.25, 0.5]) {
      for (let r = 0; r < 8 && !full(); r++) {
        const z = z0 - L / 2 - 0.3 - r * pz;
        if (z - L / 2 < zb) break;
        for (let c = 0; c < cols && !full(); c++) {
          const x = (c - (cols - 1) / 2 + off) * px + S.shift * 0.5;
          if (P.addIn(U, F, x, z, rot) || P.addIn(U, F, x + 0.6, z, rot) || P.addIn(U, F, x - 0.6, z, rot) || P.addIn(U, F, x, z - 0.7, rot)) continue;
          if (mid && (P.addIn(mid, F, x, z, rot) || P.addIn(mid, F, x, z - (across ? 0 : 0.7), rot) || P.addIn(mid, F, x + (across ? 0.7 : 0), z, rot))) continue;
          if (small) P.addIn(small, F, x, z, rot);
        }
      }
      if (P.n > bestN + (bestN > 0 ? 2 : 0)) { bestN = P.n; bestL = { occ: C.occ.slice(base), list: P.list.slice(l0) }; }
      C.occ.length = base; P.list.length = l0; P.n = n0;
      if (bestN >= cap) break;
    }
    for (const b of bestL.occ) C.occ.push(b);
    for (const q of bestL.list) P.list.push(q);
    P.n = bestN;
  } else if (kind === 'facing') {
    const gapC = (A.wide ? 2.2 : 1.3) * (tight ? 0.6 : 1), step = U.d + (tight ? 0.3 : 0.5);
    const len = Math.min(z0 - zb, tight ? 40 : 4 + cap * 0.22);
    const m = Math.max(1, Math.floor(len / (U.w + 0.15)));
    for (let k = 0; k < 8 && !full(); k++) {
      const x = gapC + U.d / 2 + k * step; if (x > hw + 2) break;
      for (let i = 0; i < m && !full(); i++) for (const s of [-1, 1]) { if (full()) break; const z = z0 - 0.3 - U.w / 2 - i * (U.w + (tight ? 0.1 : 0.5)); if (!P.addIn(U, F, S.shift + s * x, z, -s * HP) && small && tight) P.addIn(small, F, S.shift + s * x, z, -s * HP); }
    }
  }
}
/** Greedy top-up anywhere in the room, facing the teacher. */
function topUp(C, P, U, T, need, small) {
  const g = C.grid().slice().sort((a, b) => Math.hypot(a.x - T[0], a.z - T[1]) - Math.hypot(b.x - T[0], b.z - T[1]));
  P.o.gap = 0.25;
  for (const u of small ? [U, small] : [U]) for (const q of g) {
    if (P.n >= need) return;
    if (q.ins < Math.min(u.w, u.d) / 2 + 0.3 || q.pd < Math.min(u.w, u.d) / 2 + P.o.clear) continue;
    const yaw = snap90(yawTo(q.x, q.z, T[0], T[1]));
    P.add(u, q.x, q.z, yaw);
  }
}

// ------------------------------------------------------------------ front of class
function fronts(C) {
  const out = [];
  const yaws = C.circ ? [0, 1, 2, 3, 4, 5].map((i) => yawTo(C.entry.x, C.entry.z, 0, 0) + [0, 0.8, -0.8, 1.6, -1.6, PI][i]) : [0, HP, PI, -HP];
  for (const yaw of yaws) {
    const F = C.axis(yaw);
    let hl = F.hl, hw = F.hw;
    if (C.circ) { hl = C.rad * 0.86; hw = C.rad * 0.9; }
    const e = F.l(C.entry.x, C.entry.z);
    let s = C.r() * 2;
    s += (-e[1] / hl) * 3;                       // teach away from the door
    if (hl > hw) s += 1.2 * Math.min(2, hl / hw - 0.6); // prefer the long axis
    // windows on the front wall are awkward; side light is nice
    for (const w of C.wins) { const d = w.nx * F.s + w.nz * F.c; if (d < -0.7) s -= 1.5; else if (Math.abs(d) < 0.3) s += 0.4; }
    for (const d of C.doors) { const l = F.l(d.x, d.z); if (l[1] > hl - 2.5 && Math.abs(l[0]) < 3) s -= 4; }
    out.push({ F, hl, hw, s });
  }
  return out.sort((a, b) => b.s - a.s);
}
/** Locate the teaching station for a front. */
function station(C, fr, compact) {
  const { F, hl, hw } = fr;
  const depth = compact ? 2.6 : 3.4, width = compact ? 2.2 : 3.2;
  for (const back of [0, 0.8, 1.6, 2.6]) for (const sx of [0, 1.2, -1.2, 2.4, -2.4, 3.6, -3.6]) {
    if (Math.abs(sx) > hw - 1.2 && sx) continue;
    const zf = hl - back - (C.circ ? 0.6 : 0.15), zc = zf - depth / 2;
    const x = F.X(sx, zc), z = F.Z(sx, zc);
    if (C.fits(x, z, width, depth - 0.2, F.yaw, { h: 1.2, clear: 0.6, edge: 0.05, noZone: true })) return { F, sx, zf, depth, width, compact, back };
  }
  return null;
}

export function classroom(C) {
  const P = C.plan, A0 = CLASS[P.arch] || CLASS.rows;
  const big = Math.max(C.area, C.R.room.area || 0) >= 150;
  const need = big ? 30 : 0;
  const want = big ? clamp(Math.round(30 + (C.area - 150) * (A0.layout === 'long' ? 0.3 : 0.08) + C.r() * 4), 30, 44) : clamp(Math.round(C.area / 4.2), 6, 28);
  C.brew = C.pick(BREWS);
  const K = { chair: P.chair, stool: P.stool, set: A0.set, clutter: A0.clutter, tlight: A0.tlight, brew: A0.brew, rtable: A0.rtable };
  const U = units(C, K);
  const fr = fronts(C);
  let pool = A0.units; if (C.area < 100) { const sm = pool.filter((k) => U[k].n <= 6 && U[k].w < 3.2); pool = sm.length ? sm : [A0.layout === 'long' || A0.layout === 'grid' ? 'tab4' : 'desk2b']; }
  const u0 = U[C.pick(pool)], rot = C.chance(A0.layout === 'long' ? 0.35 : 0.4), stag = C.chance(0.4);
  const small = u0.n >= 4 ? (A0.layout === 'rows' || A0.layout === 'facing' || A0.layout === 'horseshoe' ? U.desk2b : U.tab4) : u0.n === 2 ? U.desk1 : null;

  const attempt = (f, A, u, tight, sm, cap) => {
    const st = station(C, f, tight || C.area < 90); if (!st) return null;
    const pl = new Planner(C, tight ? 0.6 : 0.7);
    const ext = C.rect || C.circ ? 0 : 3, alongZ = Math.abs(f.F.c) > 0.7;
    const extW = ext ? Math.max(1.5, ((alongZ ? C.bw : C.bd) - f.hw * 2) * 0.6) : 0, extL = ext ? Math.max(3, (alongZ ? C.bd : C.bw) - f.hl * 2) : 0;
    const S = { F: f.F, front: st.zf - st.depth - (tight ? 0.4 : C.area < 90 ? 0.6 : 1.0), hw: f.hw + (tight || C.area < 110 ? extW : ext * 0.5), back: -f.hl - (tight || C.area < 110 ? extL : ext), shift: st.sx * 0.6, rot, stag, mid6: U.long6 };
    S.mid = lerp(S.front, -f.hl, 0.45);
    if (A.layout === 'ring') S.mid = Math.max(-f.hl + 3, Math.min(S.front - 3, S.mid));
    // keep the station itself out of the seating
    C.occ.push(box(f.F.X(st.sx, st.zf - st.depth / 2), f.F.Z(st.sx, st.zf - st.depth / 2), st.width, st.depth, f.F.yaw));
    layout(C, pl, A, u, S, cap, tight, sm);
    if (tight && pl.n < need) topUp(C, pl, u, f.F.p(st.sx, st.zf - 1.5), need, sm || U.desk2b);
    pl.done();
    return { st, S, pl, A, u };
  };

  let best = null;
  const consider = (r) => { if (r && (!best || r.pl.n > best.pl.n)) best = r; return best && best.pl.n >= Math.max(need, Math.min(want, need || want * 0.6)); };
  const cap = want + 1;
  outer: {
    if (A0.layout === 'ring' && C.L / C.D > 1.45) { const gA = { ...A0, layout: u0.n >= 4 ? 'grid' : 'arc' }; for (const f of fr.slice(0, 2)) if (consider(attempt(f, gA, u0, false, null, cap))) break outer; }
    for (const f of fr.slice(0, 3)) if (consider(attempt(f, A0, u0, false, null, cap))) break outer;
    if (!need) {
      if (!best || best.pl.n < Math.min(want * 0.5, 10)) {
        for (const f of fr) if (consider(attempt(f, A0, u0, true, small, cap))) break outer;
        const alt = A0.layout === 'grid' || A0.layout === 'long' ? U.tab4 : u0 === U.music || u0 === U.music2 ? U.music2 : u0 === U.easel || u0 === U.easel2 ? U.easel : U.desk2b;
        for (const f of fr.slice(0, 2)) if (consider(attempt(f, alt === U.tab4 ? { ...A0, layout: 'grid' } : { ...A0, layout: 'rows' }, alt, true, U.desk1, cap))) break outer;
        if (best && best.pl.n < 6) { const pl = best.pl; for (const q of pl.list) C.occ.push(box(q.x, q.z, q.U.w, q.U.d, q.yaw, 0.9)); const st = best.st; C.occ.push(box(st.F.X(st.sx, st.zf - st.depth / 2), st.F.Z(st.sx, st.zf - st.depth / 2), st.width, st.depth, st.F.yaw)); topUp(C, pl, U.desk2b, st.F.p(st.sx, st.zf - 1.5), Math.min(want, 8), U.desk1); pl.done(); }
      }
      break outer;
    }
    for (const f of fr.slice(0, 3)) if (consider(attempt(f, A0, u0, true, small, cap))) break outer;
    if (best && best.pl.n >= 28) break outer;
    const du = U[A0.dense || 'desk3'];
    const dA = A0.dense && /tab|work|lab|long|cush/.test(A0.dense) ? { ...A0, layout: A0.dense.startsWith('long') ? 'long' : 'grid' } : A0.layout === 'grid' || A0.layout === 'long' ? { ...A0, layout: 'rows' } : A0;
    for (const f of fr.slice(0, 3)) if (consider(attempt(f, dA, du, true, du.n > 2 ? U.desk2b : U.desk1, cap))) break outer;
    if (best && best.pl.n >= 28) break outer;
    if (A0.alt) for (const f of fr.slice(0, 2)) if (consider(attempt(f, { ...A0, layout: 'long' }, U[A0.alt], true, U.tab4, cap))) break outer;
    for (const f of fr.slice(0, 3)) if (consider(attempt(f, { ...A0, layout: 'rows' }, U.desk3, true, U.desk2b, cap))) break outer;
    for (const f of fr.slice(0, 2)) if (consider(attempt(f, { ...A0, layout: 'rows' }, U.form, true, U.desk1, cap))) break outer;
    for (const f of fr.slice(0, 2)) if (consider(attempt(f, { ...A0, layout: 'rows' }, U.bench3, true, U.bench2, cap))) break outer;
  }

  if (!best) { fallback(C, U, want); return; }
  const { st, S, pl, A } = best;
  C.used = A.layout + ':' + Object.keys(U).find((k) => U[k] === best.u);
  const T = teach(C, st, A0, S);
  // demo piece in the middle of rings and arcs
  if (A.layout === 'ring' || A.layout === 'arc' || A.layout === 'horseshoe') {
    const lz = A.layout === 'ring' ? S.mid : S.front - (A.layout === 'horseshoe' ? 1.8 : 0.6);
    demo(C, S.F.X(S.shift, lz), S.F.Z(S.shift, lz), S.F.yaw + PI, P.arch, A.layout === 'ring');
    if (A.layout === 'ring') { C.focus = [S.F.X(S.shift, lz), 1.2, S.F.Z(S.shift, lz)]; C.viewDir = undefined; C.viewFar = 1.35; }
  }
  if (A.layout === 'facing') {
    const len = Math.min(10, S.front - S.back - 1);
    if (len > 3) { rugIn(C, S.F, S.shift, S.front - len / 2 - 0.3, A0.wide ? 2.6 : 1.8, len, { style: C.pal.red ? 'persian' : 'carpet' }); if (A0.wide) for (let i = 0; i < 2; i++) C.tryIn(S.F, 'f_dummy', S.shift + (i ? 0.6 : -0.6), S.front - 2.5 - i * 3.5, PI + C.jit(0.5), { max: 0.8 }); }
  }
  for (const q of pl.list) { const F = new Frame(q.x, q.z, q.yaw); q.U.build(F); C.occupy(q.x, q.z, q.U.w, q.U.d, q.yaw, 0.9); }
  if (pl.list.length) { let sx = 0, sz = 0; for (const q of pl.list) { sx += q.x; sz += q.z; } C.groups.push({ x: sx / pl.list.length, z: sz / pl.list.length, r: 4, w: 3 }); }
  // a few loose tops among the desks for interactables
  for (const q of pl.list.slice(0, 12)) if (q.U === U.desk1 || q.U === U.desk3) { if (C.tops.length < 6 && C.chance(0.3)) C.topIn(new Frame(q.x, q.z, q.yaw), q.U === U.desk3 ? 0.9 : 0.25, 0.78, 0.42, 0.1); }
  periphery(C, A0, st, S, T);
}

function teach(C, st, A, S) {
  const F = st.F.sub(st.sx, st.zf, PI); // origin at the front wall, +Z toward the class
  const arch = C.plan.arch;
  // board
  const bw = clamp(st.F.hw * 0.7, 2.4, 4.6);
  let B = null;
  const wallNear = [F.x, F.z];
  const noBoard = arch === 'seance' || (arch === 'music' && C.chance(0.5));
  if (arch === 'music' && noBoard && !st.compact) { const G = C.wprop('f_organ', { near: wallNear, max: 5, front: 0.2 }); if (G) { B = G; C.hasOrgan = true; } }
  if (!B && !noBoard) {
    for (const w of [bw, bw * 0.7, 2.0]) { B = C.wall(w + 0.3, 0.2, { flat: true, y0: 0.8, h: 2.75, near: wallNear, max: 4.5, jit: 0.1 }); if (B) { blackboard(C, B, w, 1.45, 1.05, { kind: C.chance(0.7) ? A.board : undefined }); break; } }
    if (B) for (const s of [-1, 1]) { const p = B.p(s * (bw / 2 + 1.0), 0); if (C.chance(0.75)) ornament(C, arch === 'maps' ? 'land' : arch === 'stars' ? 'stars' : arch === 'herbarium' ? 'botanic' : C.pick(['banner', 'chart', 'banner']), { near: p, max: 2.5 }); }
  }
  if (!B && noBoard) B = ornament(C, 'tapestry', { near: wallNear, max: 5, w: 3, h: 2.4 });
  let dz = st.compact ? 1.5 : C.hasOrgan ? 2.5 : 2.0;
  if (!B) { C.put(F, arch === 'maps' || st.compact ? 'f_mapstand' : 'f_board', 0, 0.35, 0); dz = Math.max(dz, 1.9); if (st.compact) dz = 1.75; }
  const side = C.r.sign(), dx = st.compact ? 0 : -side * 0.5;
  const G = F.sub(dx, dz);
  const kind = A.brew ? 'lab' : A.rough || arch === 'herbarium' ? 'bench' : C.pick(['desk', 'desk', 'table']);
  if (arch === 'music' && !st.compact && !C.hasOrgan && C.chance(0.7)) {
    C.put(F, 'f_harpsi', 0.3, 1.9, -HP); C.put(F, 'f_bench_s', -1.35, 1.9, HP, { s: [0.6, 1.05, 1], seat: false });
    C.seatIn(F, -1.35, 1.9, HP, 'bench', { teacher: true, height: 0.48 });
  } else if (kind === 'lab' || kind === 'bench') {
    const t = kind === 'lab' ? 'f_labbench' : 'f_table';
    C.put(G, t, 0, 0.2, 0, st.compact && kind === 'lab' ? { s: [0.85, 1, 0.8] } : {});
    C.put(G, 'f_stool_hi', 0, -0.75, 0, { so: { teacher: true } });
    if (kind === 'lab') { brew(C, G.X(0.6, 0.2), 0.9, G.Z(0.6, 0.2), { light: 6, pri: 2.5, s: 1.3 }); C.on(G, 'f_alembic', -0.5, 0.9, 0.2, 0); C.topIn(G, 0, 0.9, 0.3); }
    else dress(C, G.sub(0, 0.2), 1.6, 0.7, 0.78, A.set, { light: 'candle', pri: 2.5, n: 2 });
  } else {
    const t = kind === 'desk' ? 'f_wdesk' : 'f_table';
    if (!st.compact) rugIn(C, G, 0, 0, 3.4, 2.6);
    C.put(G, t, 0, 0.2, 0);
    C.put(G, C.chance(0.7) ? 'f_master' : 'f_chair_d', 0, -0.68, C.jit(0.15), { so: { teacher: true } });
    dress(C, G.sub(0, 0.2), 1.5, 0.7, TOP.get(t), A.set && A.set !== 'tea' ? A.set : 'scholar', { light: C.pick(['candle', 'candelabra', 'lamp']), pri: 2.5, n: 2 });
  }
  C.occupy(F.X(0, st.depth / 2), F.Z(0, st.depth / 2), st.width, st.depth, F.yaw, 1);
  // standing place for the teacher
  let sp = null;
  for (const [x, z] of [[side * 1.5, dz + 0.6], [-side * 1.5, dz + 0.6], [side * 1.9, dz], [0, dz + 1.1], [side * 1.2, dz + 1.2], [-side * 2, dz + 0.4], [side * 2.4, dz + 1]]) { const p = F.p(x, z); if (C.inside(p[0], p[1]) > 0.5 && !C.R.rec.cols.some((c) => Math.hypot(c.x - p[0], c.z - p[1]) < (c.r || Math.max(c.w, c.d) / 2) + 0.3)) { sp = p; break; } }
  sp ||= F.p(0, st.depth + 0.3);
  C.seat(sp[0], sp[1], F.yaw, 'stand', { teacher: true });
  C.reserve(sp[0], sp[1], 0.8, 0.8);
  if (!st.compact && C.chance(0.5)) C.tryIn(F, 'f_lectern', side * 2.3, dz + 0.2, PI + side * 0.3, { max: 0.6 });
  C.focus = [F.X(0, 1.0), 1.4, F.Z(0, 1.0)];
  C.viewDir = F.yaw + C.jit(0.45);
  C.groups.push({ x: G.x, z: G.z, r: 2, w: 2 });
  return sp;
}

function demo(C, x, z, yaw, arch, ring) {
  if (ring) roundRug(C, x, z, 2.2, { kind: 'star' }); else if (C.chance(0.7)) roundRug(C, x, z, 1.5);
  const put = (n, o) => C.try(n, x, z, yaw, { max: 0.6, gap: 0.1, ...o });
  switch (arch) {
    case 'music': if (!put('f_harp')) put('f_drum'); C.try('f_stand', x + Math.sin(yaw) * 0.9, z + Math.cos(yaw) * 0.9, yaw + PI, { max: 0.5 }); break;
    case 'stars': case 'circle': put(C.chance(0.6) || arch === 'stars' ? 'f_armil' : 'f_globe', { s: ring ? 1.4 : 1 }); if (arch === 'stars') glowAt(C, x, 2.2, z, [0.5, 0.65, 1], { i: 6, r: 7, pri: 1.5 }); break;
    case 'studio': if (C.chance(0.5)) put(C.pick(['f_statue_b', 'f_statue'])); else { const p = put('f_clothed'); if (p) { C.item('f_amphora', p[0], 0.775, p[1], 0, { s: 0.6 }); C.item('fruitbowl', p[0] + 0.3, 0.775, p[1] + 0.1); } } break;
    case 'beasts': put(C.pick(['f_skeleton', 'f_cage'])); break;
    case 'runes': put('f_rune'); sigil(C, x, z, 1.6); break;
    default: {
      const k = C.r.int(0, 3);
      if (k === 0) sigil(C, x, z, 1.5);
      else if (k === 1) exhibit(C, x, z, yaw, { max: 0.5, gap: 0.1 });
      else if (k === 2) { const p = put('f_table_s'); if (p) dress(C, new Frame(p[0], p[1], yaw), 1, 0.6, 0.76, 'magic', { n: 1, light: 'candle' }); }
      else put('f_dummy');
    }
  }
}
export function sigil(C, x, z, r, col) {
  const c = col || [0.9, 0.7, 0.4], k = C.r.int(5, 8);
  C.raw((g, R, d) => {
    d.m(col ? 'filler_sigil' : 'filler_chalk').c(col ? c : [0.7, 0.7, 0.7]);
    hring(d, x, 0.03, z, r, r + 0.07, 40); hring(d, x, 0.03, z, r * 0.82, r * 0.82 + 0.045, 36); hring(d, x, 0.03, z, r * 0.3, r * 0.3 + 0.04, 20);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; hstroke(d, x + Math.cos(a) * r * 0.88, z + Math.sin(a) * r * 0.88, x + Math.cos(a + 0.05) * r * 0.96, z + Math.sin(a + 0.05) * r * 0.96, 0.03, 0.03); }
    const step = k === 6 || k === 8 ? (k === 6 ? 2 : 3) : 2;
    for (let i = 0; i < k; i++) { const a = (i / k) * TAU, b = ((i + step) / k) * TAU; hstroke(d, x + Math.cos(a) * r * 0.82, z + Math.sin(a) * r * 0.82, x + Math.cos(b) * r * 0.82, z + Math.sin(b) * r * 0.82, 0.045, 0.031); }
  }, 200);
}

function periphery(C, A, st, S, T) {
  const arch = C.plan.arch;
  // themed centrepieces for leftover floor in big rooms
  const extra = {
    rows: [(C, x, z, y) => tableSet(C, x, z, y, { ...IN, set: 'study' }), (C, x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_stack_l', n: 1 }), (C, x, z) => centre(C, x, z, 'f_globe', IN)],
    workshop: [(C, x, z, y) => workSet(C, x, z, y, { ...IN, per: 1 }), (C, x, z, y) => centre(C, x, z, C.pick(['f_loom', 'f_press2']), { ...IN, yaw: y, rug: false }), (C, x, z, y) => cluster(C, x, z, 'f_lumber', { yaw: y, extra: ['f_crate', 'f_anvil', 'barrel'] })],
    herbarium: [(C, x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_planter', n: 2, aisle: 1.3 }), (C, x, z) => centre(C, x, z, 'f_parterre', { ...IN, rug: false, pad: 0.2 }), (C, x, z, y) => grove(C, x, z, y), (C, x, z, y) => grove(C, x, z, y), (C, x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_tier', double: true }), (C, x, z) => centre(C, x, z, 'f_tree', { ...IN, rug: false }), (C, x, z) => centre(C, x, z, 'f_fountain', { ...IN, rug: false })],
    alchemy: [(C, x, z) => { const F = spot(C, x, z, 2, 2, 0, IN); if (F) brew(C, F.x, 0, F.z, { big: true, light: 8, pri: 2 }); return F; }, (C, x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_jars', double: true })],
    music: [(C, x, z, y) => centre(C, x, z, 'f_harp', { ...IN, yaw: y }), (C, x, z, y) => cluster(C, x, z, 'f_drum', { extra: ['f_drum', 'f_cello'] })],
    maps: [(C, x, z, y) => tableSet(C, x, z, y, { ...IN, table: 'f_trestle', set: 'map', ends: false }), (C, x, z) => centre(C, x, z, 'f_globe', IN)],
    practice: [(C, x, z, y) => cluster(C, x, z, 'f_dummy', { extra: ['f_dummy', 'f_target'], k: 2, yaw: y })],
    beasts: [(C, x, z, y) => centre(C, x, z, 'f_skeleton', { ...IN, yaw: y, rug: false }), (C, x, z) => cluster(C, x, z, 'f_cage', { extra: ['f_bale', 'f_perch'] })],
    seance: [(C, x, z) => cushions(C, x, z, IN), (C, x, z, y) => pair(C, x, z, y, IN)],
    studio: [(C, x, z, y) => centre(C, x, z, C.pick(['f_statue', 'f_statue_c']), { ...IN, yaw: y }), (C, x, z, y) => workSet(C, x, z, y, { ...IN, table: 'f_table', set: 'art', chair: 'f_stool' })],
    stars: [(C, x, z) => centre(C, x, z, 'f_armil', IN), (C, x, z, y) => cluster(C, x, z, 'f_scope', { extra: ['f_scope'], yaw: y })],
    runes: [(C, x, z) => centre(C, x, z, 'f_obelisk', IN), (C, x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_case' })],
  };
  if (arch === 'alchemy') { const p = C.best(1.6, 1.6, 0, (x, z) => -Math.hypot(x - T[0], z - T[1]), { h: 1.2, gap: 0.5 }); if (p) brew(C, p[0], 0, p[1], { big: true, light: 8, pri: 2 }); }
  if (arch === 'music') { if (!C.hasOrgan) C.wprop('f_organ', { front: 0.8 }); accents(C, ['f_harp', 'f_drum'], 2); }
  if (A.run && C.chance(0.7)) shelfRun(C, { len: C.range(4, 10), h: Math.min(3.6, C.h - 1) });
  if ((arch === 'seminar' || arch === 'seance' || arch === 'rows') && C.area > 140 && C.chance(0.3)) hearth(C, { seats: arch === 'seance' ? 'pair' : false, front: 1.4 });

  const nW = C.n(18, 3, 14);
  const same = A.walls.filter((w) => C.size(w)[0] === C.size(A.walls[0])[0]);
  if (C.chance(0.8)) wallRun(C, same, C.r.int(2, 4));
  if (C.area > 130 && C.chance(0.6)) wallRun(C, same, C.r.int(2, 3));
  if (C.area > 110) {
    const keep = (x, z) => { const l = S.F.l(x, z); return l[1] < S.front - 1.5 || Math.abs(l[0] - st.sx) > 4.5; };
    infill(C, extra[arch] || extra.rows, { max: C.n(40, 1, 6), minR: 1.8, filter: keep, small: (C, x, z, y) => stacks(C, x, z, y, { ...IN, gap: 0.8, name: arch === 'herbarium' ? 'f_planter' : A.rough || A.brew ? 'f_case' : 'f_stack_l', n: 1 }) });
  }
  lineWalls(C, A.walls.map((w) => (TOP.get(w) && TOP.get(w) < 1.5 ? [w, A.set || 'study'] : w)), nW);
  accents(C, A.acc.filter((n) => n !== 'f_skeleton' && n !== 'f_bigcaul'), C.n(35, 2, 7));
  if (C.chance(0.8)) underWindows(C, arch === 'herbarium' ? 'plants' : ['f_books_l', 'f_bench', 'plants'], 0.7);

  // overhead
  const F = S.F, y = Math.min(3.6, C.ceilAt(C.cx, C.cz) - 0.9);
  if (y > 3) {
    const kind = arch === 'herbarium' || arch === 'alchemy' ? 'herbs' : arch === 'scriptorium' ? 'papers' : arch === 'workshop' ? 'pots' : arch === 'seance' ? 'bunting' : null;
    if (kind) for (let i = 0; i < 2; i++) { const lz = S.front - 1.5 - i * 3.2, half = Math.min(3.5, F.hw - 1.5); if (lz < -F.hl + 1) break; const a = F.p(S.shift - half, lz), b = F.p(S.shift + half, lz); line(C, a[0], a[1], b[0], b[1], y + 0.2, kind); }
    if (!kind && (arch === 'collegiate' || arch === 'practice' || arch === 'lecture' || C.chance(0.15))) crossBanners(C, F, 3, banner);
    if (arch === 'herbarium') for (let i = 0; i < 5; i++) { const g = C.pick(C.grid()); if (g) hang(C, 'f_hangpot', g.x, 2.9, g.z, 1.0, { r: 0.6 }); }
  }
  if (arch === 'seance') {
    carpet(C, C.n(30, 2, 5), 6);
    for (let i = 0; i < 3; i++) { const W = C.wall(0.5, 0.5, { h: 1.8, off: 0.2, tries: 6 }); if (W) standLight(C, W.X(0, 0.45), W.Z(0, 0.45), { kind: 'f_torchere', force: true, pri: 1.2 }); }
  }
  if (arch === 'seance' || (C.chance(0.25) && !A.rough)) curtains(C, { max: 4 });
  ornaments(C, C.shuffle(A.orn), C.n(22, 3, 11));
  if (!A.rough && arch !== 'alchemy' && arch !== 'herbarium') upperWalls(C, arch === 'practice' || arch === 'collegiate' ? 'shields' : C.pick(['pennants', 'rail', 'none', 'none', 'pictures']));
  if (C.chance(0.5)) ornament(C, 'notices', { near: [C.entry.x, C.entry.z], max: 6 });
}

function fallback(C, U, want) {
  // no room for a proper front: find any spot for the teacher and pack seats around
  const yf = (x, z) => C.faceSnap(x, z), sc = (x, z) => Math.hypot(x - C.entry.x, z - C.entry.z);
  const fo = { h: 1, clear: 0.55, edge: 0.05 };
  const p = C.best(1.3, 1.7, yf, sc, fo);
  C.used = 'fallback';
  const n = C.R.nodes[0] || { x: C.cx, z: C.cz };
  let T = [n.x, n.z];
  if (p) {
    const F = new Frame(p[0], p[1], p[2]);
    C.put(F, 'f_table_s', 0, 0.4, 0); C.put(F, 'f_chair_d', 0, -0.45, 0, { so: { teacher: true } });
    C.occupy(p[0], p[1], 1.3, 1.7, p[2], 1);
    dress(C, F.sub(0, 0.4), 1, 0.6, 0.76, 'study', { light: 'candle', n: 1, pri: 2 });
    T = p;
    const B = C.wall(2.3, 0.2, { flat: true, y0: 0.9, h: 2.6, near: F.p(0, -2), max: 5 }); if (B) blackboard(C, B, 2.0, 1.2, 1.15);
  } else C.seat(n.x, n.z, 0, 'chair', { teacher: true });
  let sp = [n.x, n.z];
  for (let i = 0; i < 12; i++) { const a = i * 0.5236, x = T[0] + Math.cos(a) * 1.5, z = T[1] + Math.sin(a) * 1.5; if (C.free(x, z, 0.35, { keep: true })) { sp = [x, z]; break; } }
  C.seat(sp[0], sp[1], yawTo(sp[0], sp[1], C.cx, C.cz), 'stand', { teacher: true });
  C.reserve(sp[0], sp[1], 0.7, 0.7);
  const pl = new Planner(C, 0.55); pl.o.edge = 0.2;
  // try an orderly block first
  const yaw = snap90(yawTo(C.cx, C.cz, T[0], T[1])), G = new Frame(C.cx, C.cz, yaw);
  for (let r = -6; r <= 6 && pl.n < want; r++) for (const c of [0, -1, 1, -2, 2, -3, 3]) if (pl.n < want) pl.addIn(U.desk2b, G, c * 1.7, 6 - (r + 6) * 1.6);
  if (pl.n < want) topUp(C, pl, U.desk2b, T, want, U.desk1);
  pl.done();
  for (const q of pl.list) { q.U.build(new Frame(q.x, q.z, q.yaw)); C.occupy(q.x, q.z, q.U.w, q.U.d, q.yaw, 0.9); }
  C.focus = [T[0], 1.2, T[1]];
  lineWalls(C, ['f_books', 'f_books_l', 'f_books_n'], 3);
  ornaments(C, ['chart', 'notices'], 3);
}
