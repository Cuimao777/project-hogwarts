// The Potions Master's office and his locked private store.
import { candelabra, fireplace, bookRow, cobwebs } from '../../lib.js';
import { PI, TAU, lerp, curve, opening, shift, archPts, BREWS, BRINES, BOTTLES, TOMES, mul, mix, ell, limb, chain, ring, stroke, circ, cue, follow, bars, recolor } from './common.js';
import { JARS, TJARS, specimenJar, skullGeo } from './props.js';
import { respond, arcade, dcandles, hangLantern, hangRod, corona, brew, greatCauldron, jarRow, jarPress, jarTint, glyph, lanternGeo } from './dress.js';
import { masterDesk, masterChair, specimenTank, alembic, herbRack, gargoyleHead, beastSkeleton } from './pieces.js';
import { sides, doorCase } from './util.js';

const DARKBOOKS = [[0.2, 0.06, 0.05], [0.06, 0.12, 0.08], [0.16, 0.1, 0.05], [0.08, 0.07, 0.06], [0.1, 0.1, 0.14]];

// ====================================================================== office
export const officeDef = {
  style: { wall: 'dungeons_ashlar', trim: 'dungeons_trim', floor: 'dungeons_floor', ceil: 'dungeons_vault', ceiling: 'rib', nx: 1, nz: 2, rise: 1.5, pointed: 0.3, shafts: false, plinth: false, rw: 0.26, tint: [0.8, 0.85, 0.82], ceilTint: [0.75, 0.8, 0.78] },
  look: { min: 0.6, bounce: [0.006, 0.006, 0.005], base: [0.002, 0.0035, 0.0035], fill: [0.001, 0.003, 0.0025], damp: 0.2, grime: 0.9, haze: 0.006, topFall: 0.35 },
  reroute: true, fixtures: false, build: office,
};

function office(R) {
  const rnd = R.sub('office'), S = sides(R), budget = { n: 16 };
  const { x0, x1, z0, z1 } = R;
  const press = (a, b, key, o = {}) => jarPress(R, a, b, { h: 3.15, mat: 'dungeons_blackwood', top: 'dungeons_wood', key, fine: 0.7, brk: 0.12, budget, glow: 0.1, k: 0.9, texAbove: 2.6, pitch: 0.47, gap: 0.03, ...o });
  const mixed = (xa, xb, y, hm, i, j, r) => { if ((i + j) % 3 !== 1) return false; R.geo((g) => { if (y < 2) bookRow(g, xa + 0.02, xb - 0.02, y, 0.24, Math.min(0.34, hm), { cols: DARKBOOKS, cheap: true }); else { g.m('books_dark').shelfRow(xa, xb, y, Math.min(0.4, hm), 0.3, j, i * 0.7); } }); return true; };

  // ---- west wall: hearth between presses. Frame at x0 yaw +PI/2: local x = -z.
  R.at(x0, 0, 0.6, PI / 2, () => {
    fireplace(R, 0, 0, 0, { w: 2.8, h: 1.75, depth: 0.8, mat: 'dungeons_trim', shape: 'tudor', top: 5.2, light: 12, r: 12, color: [1, 0.5, 0.22], breastMat: 'dungeons_ashlar', over: (g, w, h, d) => {
      g.m('dungeons_trim');
      const p = shift(archPts('tudor', 1.5, 1.25, 6), 0, h + 0.4);
      g.m('dungeons_slate').fill(p, d - 0.19); g.m('dungeons_trim').archMould(p, 'archivoltS', 0.12, 0.08, d - 0.2);
      // coiled serpent relief
      g.m('dungeons_verdigris');
      const sp = curve(40, (t) => [Math.sin(t * TAU * 1.25) * 0.36 * (1 - t * 0.3), h + 0.52 + t * 0.85, d - 0.15]);
      g.tube(sp, (t) => 0.015 + 0.05 * Math.sin(Math.min(1, t * 1.2) * 1.6), { seg: 7 });
      const e = sp[40]; ell(g, e[0], e[1] + 0.04, e[2] + 0.02, 0.07, 0.1, 0.05, 8);
      g.m('dungeons_iron'); // crane and hanging pot in the hearth
      g.rod([-0.75, 0.3, 0.25], [-0.75, 1.15, 0.25], 0.02, 0.02, 5); g.rod([-0.75, 1.1, 0.25], [-0.1, 1.1, 0.4], 0.018, 0.018, 5);
    } });
    R.prop('dg_pot_cold', -0.25, 0.62, 0.38, 0.3, { s: 0.7 });
    R.geo((g) => { g.m('dungeons_iron'); chain(g, [-0.25, 1.1, 0.38], [-0.25, 0.86, 0.38], 0.06); });
    const my = 1.87;
    dcandles(R, -1.05, my, 0.72, { s: 0.9 });
    R.prop('dg_skull', 0.95, my, 0.72, -0.3);
    R.breakable('dg_jar_b', 0.55, my, 0.72, 0, { tint: BRINES[3], color: BRINES[3], s: 0.9 });
    R.prop('dg_gj3', -0.6, my, 0.72, 0, { tint: mul(BREWS[0], 0.5), s: 1.2 });
    R.prop('logs', 1.95, 0, 0.45, PI / 2, { s: 0.8 });
    // fireside
    R.rug(0, 2.7, 3.6, 2.8, 0, [0.3, 0.42, 0.34]);
    R.prop('armchair', -1.2, 0, 2.8, R.face(-1.2, 2.8, 0.3, 0.6), { tint: [0.05, 0.1, 0.07], seatOpts: { staff: true } });
    R.prop('chair_tall', 1.35, 0, 2.5, R.face(1.35, 2.5, -0.2, 0.8), { tint: [0.05, 0.09, 0.06] });
    R.prop('books', 1.75, 0, 1.5, 0.7); R.prop('books', 1.95, 0, 1.85, 1.9, { s: 0.8 });
    R.prop('table_side', -1.9, 0, 1.75, 0); R.prop('goblet', -1.95, 0.62, 1.7, 0); R.movable('tome', -1.85, 0.62, 1.85, 0.6, { tint: TOMES[0], s: 0.8 });
  });
  R.at(x0, 0, 0, PI / 2, () => { // local x = -z
    press(-z1 + 0.7, -0.6 - 1.75, 'w1');
    press(-0.6 + 2.45, -z0 - 0.7, 'w2', { fill: mixed });
  });

  // ---- east wall
  R.at(x1, 0, 0, -PI / 2, () => { // local x = z
    press(z0 + 0.7, -1.6, 'e1', { fill: mixed });
    press(1.4, z1 - 0.7, 'e2');
    // tall specimen between
    R.geo((g) => { arcade(g, -1.5, 1.3, (x) => R.ceilAt(x1 - 0.3, x) + 0.3, 0.3, [{ x: -0.1, w: 1.9, y0: 0, h: 3.5, shape: 'pointed', rise: 1.2 }], { wall: 'dungeons_ashlar', back: 'velvet_green', backTint: [0.7, 0.7, 0.7], mw: 0.18 }); gargoyleHead(g, -0.1, 3.95, 0.4, 0.8); });
    specimenTank(R, -0.1, 0.85, { kind: 'hand', color: [0.5, 0.62, 0.28], r: 0.38, h: 1.35, b: 0.85, light: 3, range: 6, lz: 0.8 });
  });

  // ---- north & south walls flanking the doors
  R.at(0, 0, z0, 0, () => { press(x0 + 0.1, -1.75, 'n1', { fine: 0.6 }); press(1.75, x1 - 0.1, 'n2', { fill: (xa, xb, y, hm, i, j) => { if (i === 0 && j === 1) return true; return false; } }); });
  R.at(0, 0, z1, PI, () => { press(-x1 + 0.1, -1.75, 's1', { fine: 0.5, fill: mixed }); press(1.75, -x0 - 0.1, 's2', { fine: 0.5 }); });
  for (const d of R.doors) doorCase(R, d);

  // hidden release for the store: a lone jar that turns
  const store = R.doors.find((d) => d.to === 'potions_store');
  {
    const nb = Math.max(1, Math.round((x1 - 0.1 - 1.75) / 1.25)), bw = (x1 - 0.1 - 1.75) / nb, ns = Math.max(1, Math.floor((3.15 - 0.85 - 0.1) / 0.47)), sh = (3.15 - 0.85 - 0.1) / ns;
    const jx = 1.75 + bw / 2, jy = 0.85 + sh, jz = z0 + 0.24;
    const st = R.state('release', { on: false }), q = cue(R, jx, jy + 0.2, jz);
    R.mover(jx, jy, jz, 0, (g) => specimenJar(g, g.R, { r: 0.12, h: 0.34, kind: 'eyes', lid: 'brass', fluid: [0.3, 0.8, 0.4], backMat: 'dungeons_litjar', backK: 0.8 }), (t, dt, m) => { const k = follow(m, st.on ? 1 : 0, dt, 1.5); return { ry: k * PI, y: Math.sin(k * PI) * 0.05 }; },
      { id: 'release', state: st, useY: 0.2, r: 0.35, prompt: '转动标本罐 Turn the specimen jar', use: (m, c, W) => {
        st.on = !st.on; q.sound('clink', 0.6); q.sound('secret_open', 0.5);
        const d = store && W.doors?.get(store.id);
        if (d) { if (st.on) { d.locked = d.state.locked = false; W.doors.set(d, true, 'force'); } else { W.doors.set(d, false, 'force'); d.locked = d.state.locked = true; } }
      } });
    R.sprite('halo', jx, jy + 0.18, jz + 0.1, 0.35, 0.35, { color: [0.3, 0.8, 0.4], i: 0.12, always: true });
    R.prop('dg_skull', jx - 0.36, jy, jz, 0.3); R.prop('books', jx + 0.36, jy, jz, 0.2, { s: 0.9 });
  }
  if (store) R.onWall(store, () => R.geo((g) => { // iron-studded lintel plate
    g.m('dungeons_iron').bb(0, store.h + 0.85, 0.04, 1.2, 0.3, 0.05, 0.01); g.m('dungeons_brass'); for (let i = 0; i < 5; i++) glyph(g, (i - 2) * 0.22, store.h + 0.85, 0.08, 0.07, i + 2, 0.015);
  }));

  // ---- desk on the east side, master facing west across the room
  R.at(2.75, 0, -3.3, -PI / 2 - 0.25, () => {
    R.rug(0, 0.4, 3.8, 3.4, 0, [0.36, 0.4, 0.34]);
    R.solid(0, 0, 2.5, 1.15, 0.9, 0, { walk: false });
    R.geo((g) => { masterDesk(g, 2.4, 1.05); g.in(0, 0, -0.95, 0, () => masterChair(g), [1, 0.85, 1]); });
    R.seat(0, -0.95, 0, 'chair', { height: 0.46, teacher: true, staff: true });
    const y = 0.845;
    R.prop('papers', 0.1, y, -0.2, 0.2); R.prop('papers', -0.3, y + 0.004, -0.15, -0.4); R.prop('inkwell', 0.5, y, -0.25, 0);
    R.prop('book_open', 0.55, y, 0.15, PI + 0.3); R.prop('books', -0.85, y, -0.2, 0.3);
    R.movable('book', -0.5, y, 0.2, 1.1, { tint: TOMES[3] }); R.movable('tome', 0.95, y, -0.1, 0.2, { tint: TOMES[1] });
    for (let i = 0; i < 3; i++) R.prop('scroll', -0.05, y + (i === 2 ? 0.05 : 0), 0.2 + (i === 2 ? 0.032 : i * 0.064), 0.05, { s: 0.9 });
    candelabra(R, -0.9, y, 0.22, 0, { light: 5, r: 7 });
    R.breakable('dg_tjar_9', 0.98, y, 0.28, 0.2, { tint: BRINES[5], color: BRINES[5], s: 0.8 });
    // a hard chair for unfortunate students
    R.prop('chair', 0.3, 0, 1.45, PI - 0.2);
    R.prop('books', -1.6, 0, -0.3, 0.3); R.prop('books', -1.65, 0, 0.15, 1.2, { s: 0.9 }); R.prop('dg_crock', 1.65, 0, -0.7, 0.5, { tint: [0.6, 0.7, 0.6] });
  });

  // ---- private brewing bench, south-east
  R.at(3.2, 0, 3.3, -PI / 2 + 0.08, () => {
    R.prop('dg_table_s', 0, 0, 0, 0);
    R.prop('dg_stool', 0.5, 0, 0.95, 1, { seat: false });
    R.breakable('dg_tjar_3', -0.05, 0.86, -0.3, 0, { tint: BRINES[2], color: BRINES[2], s: 0.9 });
    brew(R, -0.45, 0.86, 0, { color: BREWS[2], pot: 'dg_pot_pewter', s: 1.1, stir: 1, light: 4, r: 6.5, steam: true });
    R.prop('dg_retort', 0.35, 0.86, -0.15, 0.3, { tint: BREWS[1], s: 1.3 }); R.prop('dg_scales', 0.75, 0.86, 0.2, 0.4);
    R.prop('dg_mortar', 0.2, 0.86, 0.28, 1); R.prop('dg_vials', -0.9, 0.86, 0.35, 0.1, { tint: BREWS[0], s: 0.8 });
    R.prop('dg_board', 0.75, 0.86, -0.28, 0.2, { s: 0.8 });
  });
  // lectern with a chained grimoire
  R.at(-3.0, 0, -4.9, 0.6, () => {
    R.prop('lectern', 0, 0, 0, 0);
    R.geo((g) => { g.in(0, 1.15, 0, [0.4, 0, 0], () => { g.m('leather_black').bb(0, 0.03, 0, 0.5, 0.03, 0.36, 0.008); g.m('pages').c(0.7); for (const s of [-1, 1]) g.bb(s * 0.12, 0.06, 0, 0.23, 0.04, 0.33, 0.01); g.c(1).m('paper').c(0.6).hrect(-0.23, -0.16, 0.23, 0.16, 0.082); g.c(1); }); g.m('dungeons_iron'); chain(g, [0.2, 1.1, 0.1], [0.06, 0.5, 0.05], 0.05, 0.08); });
    R.prop('table_side', 0.75, 0, -0.1, 0.3); dcandles(R, 0.75, 0.62, -0.1, { light: 3, r: 6 });
    R.prop('books', -0.6, 0, -0.2, 0.5); R.prop('scroll', -0.55, 0, 0.2, 1);
  });
  // a reading corner in the south-west: chest, stacked tomes, a tall candlestand
  R.at(-4.2, 0, 5.2, 0.3, () => {
    R.prop('chest', 0, 0, 0, PI); R.prop('books', -0.2, 0.55, 0, 0.3); R.movable('tome', 0.25, 0.55, 0, 1.1, { tint: TOMES[2] });
    R.prop('dg_crock', 0.9, 0, -0.1, 0, { s: 1.2 }); R.prop('dg_pot_cold', -0.95, 0, 0.1, 1);
  });
  R.at(-1.9, 0, -2.75, 0, () => { // display vitrine on legs
    R.solid(0, 0, 1.3, 0.75, 1.1, 0.3, { walk: false });
    R.at(0, 0, 0, 0.3, () => {
      R.geo((g) => {
        g.m('dungeons_blackwood'); for (const s of [-1, 1]) for (const q of [-1, 1]) g.lathe([[0.03, 0], [0.04, 0.1], [0.025, 0.4], [0.045, 0.7], [0.04, 0.85]], { x: s * 0.58, z: q * 0.3, seg: 6 });
        g.bb(0, 0.9, 0, 1.3, 0.12, 0.74, 0.015); g.bb(0, 0.25, 0, 1.15, 0.03, 0.6, 0.008);
        g.m('velvet_green').c(0.6).hrect(-0.6, -0.32, 0.6, 0.32, 0.963); g.c(1);
        g.m('dungeons_brass'); for (const s of [-1, 1]) { for (const q of [-1, 1]) g.bx(s * 0.62 - 0.01, 0.96, q * 0.34 - 0.01, s * 0.62 + 0.01, 1.36, q * 0.34 + 0.01); g.bx(-0.62, 1.35, s * 0.34 - 0.01, 0.62, 1.37, s * 0.34 + 0.01); g.bx(s * 0.62 - 0.01, 1.35, -0.34, s * 0.62 + 0.01, 1.37, 0.34); }
        g.m('dungeons_glass').bx(-0.62, 0.96, -0.34, 0.62, 1.36, 0.34, 'y');
      });
      for (let i = 0; i < 4; i++) R.prop(TJARS[i], -0.42 + i * 0.28, 0.963, (i % 2 ? 0.08 : -0.08), i * 1.3, { tint: BRINES[i * 2 % 8], s: 0.85 });
      R.prop('books', 0.2, 0.265, 0, 0.4);
    });
  });

  corona(R, 0.1, 3.1, -0.1, { r: 0.7, n: 6, light: 5, range: 9, color: [1, 0.62, 0.34], top: R.ceilAt(0.1, -0.1) - 0.2 });
  R.light(2.6, 2.4, -5.2, { i: 2, r: 6, color: [0.5, 0.75, 0.55], flicker: 0.02, vol: 0.1 });
  R.light(-2.6, 2.4, 5.0, { i: 2, r: 6, color: [0.5, 0.75, 0.55], flicker: 0.02, vol: 0.1 });
  cobwebs(R, 3, 0.8);
  R.node(0, 0.5);
  R.view([1.9, 1.75, 4.9], [-2.4, 1.45, -1.6], 72);
  R.view([-1.6, 1.9, -5.2], [2.6, 1.2, 2.5], 72);
  R.view([-0.6, 1.6, 2.6], [-5.4, 1.5, 0.4], 68);
  void rnd; void S;
}

// ====================================================================== store
export const storeDef = {
  style: { wall: 'dungeons_rubble', trim: 'dungeons_trim', floor: 'dungeons_floor', ceil: 'dungeons_vault', ceilTint: [0.8, 0.8, 0.8], ceiling: 'groin', nx: 2, nz: 2, rise: 1.6, columns: false, shafts: false, plinth: false },
  look: { min: 0.5, bounce: [0.005, 0.006, 0.005], base: [0.002, 0.0035, 0.0035], fill: [0.001, 0.003, 0.0025], damp: 0.4, grime: 1, haze: 0.008, topFall: 0.35 },
  reroute: true, fixtures: false, build: store,
};

/** Apothecary chest of many small drawers. Wall frame. */
export function drawers(g, rnd, x0, x1, h, d = 0.5, mat = 'dungeons_wood') {
  g.m(mat).bmm(x0, 0, 0, x1, h, d - 0.03, 0.012, { skip: 'y' });
  g.m('dungeons_woodtop').bmm(x0 - 0.03, h, 0, x1 + 0.03, h + 0.05, d + 0.03, 0.012);
  const nc = Math.max(2, Math.round((x1 - x0) / 0.36)), nr = Math.max(2, Math.round((h - 0.12) / 0.24)), cw = (x1 - x0 - 0.06) / nc, rh = (h - 0.14) / nr;
  for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
    const cx = x0 + 0.03 + (i + 0.5) * cw, cy = 0.1 + (j + 0.5) * rh, out = rnd() < 0.05 ? 0.12 + rnd() * 0.1 : 0;
    g.m(mat).jit(0.35);
    if (out) { g.bx(cx - cw / 2 + 0.02, cy - rh / 2 + 0.02, d - 0.05, cx + cw / 2 - 0.02, cy + rh / 2 - 0.04, d + out, 'Yz'); g.m('matte').c(rnd.pick([[0.3, 0.25, 0.1], [0.15, 0.2, 0.08], [0.35, 0.12, 0.06], [0.4, 0.38, 0.3]])).hrect(cx - cw / 2 + 0.03, d - 0.05, cx + cw / 2 - 0.03, d + out - 0.01, cy + rh / 2 - 0.07); g.m(mat).c(0.8); }
    g.bx(cx - cw / 2 + 0.01, cy - rh / 2 + 0.01, d - 0.03 + out, cx + cw / 2 - 0.01, cy + rh / 2 - 0.01, d + out, 'z');
    g.c(0.4).m('parchment').vrect(cx - 0.06, cy + 0.01, cx + 0.06, cy + 0.06, d + out + 0.003);
    g.c(1).m('dungeons_brass').bx(cx - 0.015, cy - 0.05, d + out, cx + 0.015, cy - 0.02, d + out + 0.025, 'z');
  }
  g.c(1);
}

/** Open-backed double rack. */
function rack(R, rnd, x, z, len, yaw, o = {}) {
  R.at(x, 0, z, yaw, () => {
    const h = 2.5, d = 0.8;
    R.solid(0, 0, len, d, h);
    const ys = [0.2, 0.75, 1.25, 1.75, 2.25];
    R.geo((g) => {
      g.m('dungeons_wood'); const n = Math.round(len / 1.4);
      for (let i = 0; i <= n; i++) { const px = -len / 2 + (i / n) * len; for (const s of [-1, 1]) g.bb(px, h / 2, s * (d / 2 - 0.04), 0.08, h, 0.08, 0.012); g.bb(px, h, 0, 0.08, 0.08, d + 0.1, 0.01); }
      for (const y of ys) { g.jit(0.2); g.bb(0, y - 0.025, 0, len + 0.06, 0.05, d - 0.02, 0.01); }
      g.c(0.6).bx(-len / 2, 0.2, -0.015, len / 2, 2.2, 0.015); g.c(1);
    });
    for (const s of [0, 1]) R.at(0, 0, 0, s * PI, () => ys.forEach((y, j) => {
      if (j === 0) { for (let px = -len / 2 + 0.35; px < len / 2 - 0.3; px += 0.6 + rnd() * 0.3) R.prop(rnd() < 0.5 ? 'dg_crock' : 'sack', px, y, 0.2, rnd() * 6, { s: 0.7, tint: [0.55, 0.45, 0.36] }); return; }
      if (j === 4) { for (let px = -len / 2 + 0.4; px < len / 2 - 0.3; px += 0.9) if (rnd() < 0.6) R.prop(rnd.pick(['basket', 'dg_crock', 'books']), px, y, 0.15, rnd() * 6, { s: 0.7, tint: [0.5, 0.45, 0.4] }); return; }
      jarRow(R, rnd, -len / 2 + 0.06, len / 2 - 0.06, y, 0.22, 0.42, { fine: o.fine ?? 0.3, glow: 0.15, brk: 0.2, budget: o.budget, gap: 0.08 });
    }));
  });
}

function store(R) {
  const rnd = R.sub('store'), budget = { n: 18 };
  const { x0, x1, z0, z1 } = R;
  // central pier carrying the vault crossing
  R.post(R.cx, R.cz, 0.4, 3.4, { force: true });
  R.geo((g) => {
    g.m('dungeons_trim'); const y = R.cell.ceil.ys;
    g.blk(R.cx, 0, R.cz, 0.95, 0.35, 0.95, 0.04, { skip: 'y' });
    g.lathe([[0.45, 0.35], [0.45, 0.45], [0.34, 0.6], [0.32, y - 0.5], [0.38, y - 0.45], [0.36, y - 0.38], [0.55, y - 0.12]], { x: R.cx, z: R.cz, seg: 16 });
    g.blk(R.cx, y - 0.14, R.cz, 1.15, 0.2, 1.15, 0.03);
  });

  // north wall: caged vault of rare ingredients in the middle, presses either side
  R.at(R.cx, 0, z0, 0, () => {
    const w = 3.6, d = 1.5;
    R.solid(0, d / 2, w, d, 3);
    const st = R.state('cage', { open: false, locked: true });
    R.geo((g) => {
      g.m('dungeons_trim');
      for (const s of [-1, 1]) { g.bmm(s * w / 2 - 0.15, 0, 0, s * w / 2 + 0.15, 3.0, d, 0.03, { skip: 'y' }); }
      g.bmm(-w / 2 - 0.2, 2.9, 0, w / 2 + 0.2, 3.25, d + 0.08, 0.03);
      g.m('dungeons_blackwood').vrect(-w / 2, 0, w / 2, 2.9, 0.03);
      g.m('dungeons_wood'); for (const y of [0.5, 1.05, 1.6, 2.15]) g.bmm(-w / 2 + 0.15, y - 0.04, 0.03, w / 2 - 0.15, y, 0.5, 0.01);
      g.m('velvet_green').c(0.7).vrect(-w / 2 + 0.15, 0.5, w / 2 - 0.15, 2.7, 0.04); g.c(1);
      // fixed grilles either side of the gate
      for (const s of [-1, 1]) { const a = s < 0 ? -w / 2 + 0.15 : 0.6, b = s < 0 ? -0.6 : w / 2 - 0.15; bars(g, [[a, 0], [a, 2.9], [b, 2.9], [b, 0]], d - 0.08, { pitch: 0.14, t: 0.016, rails: [0.1, 1.0, 2.0, 2.85] }); for (const x of [a, b]) g.bb(x, 1.45, d - 0.08, 0.06, 2.9, 0.06, 0.01); for (let i = 0; i < 3; i++) ring(g, lerp(a, b, (i + 0.5) / 3), 2.42, d - 0.08, 0.14, 0.012, 12, 3); }
      g.m('dungeons_iron').bb(0, 2.6, d - 0.08, 1.2, 0.06, 0.06, 0.01); bars(g, [[-0.6, 2.6], [-0.6, 2.9], [0.6, 2.9], [0.6, 2.6]], d - 0.08, { pitch: 0.14, t: 0.016 });
      // plinth with the prize phial
      g.m('marble_dark').lathe([[0.3, 0], [0.3, 0.1], [0.16, 0.2], [0.12, 0.8], [0.24, 0.95], [0.24, 1.0], [0, 1.0]], { z: 0.95, seg: 8, flat: true });
      g.m('gold').lathe([[0.07, 1.0], [0.07, 1.02], [0.02, 1.05]], { z: 0.95, seg: 10 });
      g.m('crystal').c(1, 0.7, 0.2).lathe([[0, 1.04], [0.06, 1.08], [0.07, 1.14], [0.02, 1.22], [0.015, 1.3], [0, 1.3]], { z: 0.95, seg: 12, smooth: true }); g.c(1);
    });
    for (const y of [0.5, 1.05, 1.6, 2.15]) jarRow(R, rnd, -w / 2 + 0.2, w / 2 - 0.2, y, 0.28, 0.46, { fine: 0.5, glow: 0.45, gap: 0.1, s: 1.1 });
    R.sprite('sparkle', 0, 1.3, 0.95, 0.3, 0.3, { color: [1, 0.75, 0.3], i: 0.8, always: true });
    R.sprite('halo', 0, 1.15, 0.95, 0.5, 0.5, { color: [1, 0.7, 0.25], i: 0.2, always: true });
    R.light(0, 2.3, 1.0, { i: 5, r: 5, color: [1, 0.7, 0.35], mode: 'always', flicker: 0.05, vol: 0.3 });
    const q = cue(R, 0, 1.3, d);
    const open = () => { st.locked = false; st.open = true; q.sound('creak', 0.7); q.sound('magic_chime', 0.4); q.burst('sparkle', [1, 0.75, 0.3], 0.8); };
    R.mover(-0.58, 0, d - 0.08, 0, (g) => {
      g.m('dungeons_iron'); bars(g, [[0, 0.05], [0, 2.55], [1.16, 2.55], [1.16, 0.05]], 0, { pitch: 0.14, t: 0.016, rails: [0.1, 1.0, 2.0, 2.52] });
      for (const x of [0.02, 1.14]) g.bb(x, 1.3, 0, 0.05, 2.5, 0.05, 0.01);
      g.m('dungeons_brass').bb(1.02, 1.15, 0.04, 0.16, 0.2, 0.06, 0.015); ring(g, 1.02, 1.3, 0.04, 0.05, 0.012, 10, 4);
    }, (t, dt, m) => ({ ry: -1.7 * follow(m, st.open ? 1 : 0, dt, 1.0) }), { id: 'cage', state: st, kind: 'gate', useY: 1.2, r: 1.0, pad: 1.5, prompt: () => (st.open ? '关上铁笼 Close the cage' : '打开珍稀药材笼 Open the rare stores'), use: () => { if (st.open) { st.open = false; q.sound('door_close', 0.5); } else open(); }, actions: { unlock: () => { open(); return true; } } });
    jarPress(R, x0 - R.cx + 0.1, -w / 2 - 0.35, { h: 3.0, key: 'sn1', fine: 0.35, glow: 0.2, brk: 0.2, budget, texAbove: 2.3 });
    jarPress(R, w / 2 + 0.35, x1 - R.cx - 0.1, { h: 3.0, key: 'sn2', fine: 0.35, glow: 0.2, brk: 0.2, budget, texAbove: 2.3 });
  });

  // west: long bank of drawers with shelves over
  R.at(x0, 0, R.cz, PI / 2, () => {
    const a = -R.dp / 2 + 0.8, b = R.dp / 2 - 0.8;
    R.solid(0, 0.27, b - a, 0.55, 2.5);
    R.geo((g, r) => { drawers(g, r, a, b, 1.1); g.m('dungeons_wood'); for (const y of [1.65, 2.15, 2.65]) { g.bb(0, y - 0.02, 0.17, b - a, 0.04, 0.34, 0.008); for (let x = a + 0.2; x < b; x += 1.6) g.bar([x, y - 0.3, 0.02], [x, y - 0.04, 0.28], 0.04, 0.04, 0.005); } });
    for (const y of [1.65, 2.15]) jarRow(R, rnd, a, b, y, 0.18, 0.42, { fine: y < 2 ? 0.3 : 0, glow: 0.12, gap: 0.15, brk: 0.2, budget });
    R.geo((g) => { g.m('jars').c(0.5).shelfRow(a, b, 2.65, 0.4, 0.15, 2, 0.3); g.c(1); });
    for (let x = a + 0.5; x < b - 0.4; x += 1.3 + rnd()) { const k = rnd.int(0, 4), t = jarTint(rnd); if (k === 0) R.prop('dg_scales', x, 1.15, 0.3, 0.2); else if (k === 1) R.prop('dg_mortar', x, 1.15, 0.3, rnd() * 6, { s: 1.3 }); else if (k === 2) R.breakable(rnd.pick(JARS), x, 1.15, 0.3, 0, { tint: t, color: t }); else if (k === 3) R.prop('dg_bowl', x, 1.15, 0.3, 0, { s: 1.4, tint: [0.45, 0.3, 0.15] }); else R.prop('books', x, 1.15, 0.28, 1); }
  });
  // east: casks on a stillage and more presses
  R.at(x1, 0, R.cz, -PI / 2, () => {
    jarPress(R, -R.dp / 2 + 0.8, 0.2, { h: 3.0, key: 'se', fine: 0.3, glow: 0.15, brk: 0.2, budget, texAbove: 2.3 });
    R.solid(2.2, 0.55, 3.4, 1.1, 1.6);
    R.geo((g) => {
      g.m('dungeons_wood'); for (const z of [0.3, 0.85]) g.bb(2.2, 0.3, z, 3.4, 0.12, 0.12, 0.015); for (const x of [0.7, 2.2, 3.7]) g.bb(x, 0.15, 0.57, 0.14, 0.3, 0.9, 0.015);
      const cask = (x, y) => g.in(x, y, 0.12, [PI / 2, 0, 0], () => { g.m('dungeons_woodtop').jit(0.3).lathe(curve(6, (t) => [0.3 + 0.08 * Math.sin(t * PI), t * 0.95]), { seg: 14, smooth: true }); g.c(0.8).disc(0, 0.93, 0, 0.3, 14); g.disc(0, 0.02, 0, 0.3, 14, -1); g.c(1).m('dungeons_iron'); for (const t of [0.12, 0.3, 0.7, 0.88]) { const r = 0.305 + 0.08 * Math.sin(t * PI); g.cyl(0, t * 0.95 - 0.02, 0, r, r, 0.04, 14, 0); } g.m('dungeons_brass').cyl(0, 0.93, 0.15, 0.025, 0.02, 0.14, 6); });
      for (let i = 0; i < 4; i++) cask(1.0 + i * 0.8, 0.72); for (let i = 0; i < 3; i++) cask(1.4 + i * 0.8, 1.4);
    });
  });
  // south wall beside the door
  R.at(0, 0, z1, PI, () => {
    R.solid(3.4, 0.3, 2.6, 0.6, 1.2); R.geo((g, r) => drawers(g, r, 2.1, 4.7, 1.2));
    R.prop('dg_skull', 2.6, 1.25, 0.3, 0.3); R.prop('dg_vials', 3.4, 1.25, 0.3, 0, { tint: BREWS[4], s: 1.2 }); dcandles(R, 4.2, 1.25, 0.3, { light: 3 });
    R.prop('crate', -2.6, 0, 0.55, 0.1); R.prop('crate', -3.5, 0, 0.6, -0.15, { s: 0.9 }); R.prop('crate', -2.7, 0.8, 0.55, 0.4, { s: 0.7, solid: false });
    R.prop('sack', -4.3, 0, 0.5, 1); R.prop('sack', -4.6, 0, 1.0, 2); R.breakable('urn', -4.2, 0, 1.6, 0, { s: 1.1 });
  });

  rack(R, rnd, -2.75, 0.6, 3.6, PI / 2, { budget });
  // weighing table and a slow simmer
  R.at(2.9, 0, 1.6, -PI / 2, () => {
    R.prop('dg_table_s', 0, 0, 0, 0);
    R.prop('dg_scales', -0.6, 0.86, 0, 0.2, { s: 1.5 }); R.prop('dg_board', 0.1, 0.86, 0.15, -0.2, { s: 1.3 }); R.prop('dg_stand', 0.7, 0.86, -0.15, PI, { s: 1.1 });
    R.prop('dg_bowl', 0.0, 0.86, -0.28, 0, { s: 1.3, tint: [0.5, 0.15, 0.1] }); R.movable('tome', 0.65, 0.86, 0.3, 1.4, { tint: TOMES[4] });
    R.breakable('dg_tjar_1', -0.85, 0.86, 0.3, 0, { tint: BRINES[1], color: BRINES[1] });
  });
  greatCauldron(R, 2.75, -1.75, { s: 0.62, id: 'store', cols: [BREWS[4], BREWS[3], BREWS[5]], light: 6, r: 7.5, gantry: 2.3, fumes: 0.8 });
  herbRack(R, -2.75, 3.3, -2.4, 3.0, 0, rnd, 8);
  herbRack(R, -2.75, 3.4, 2.4, 2.4, 0, rnd, 6);
  hangLantern(R, -1.5, 2.9, 1.6, { light: 5, r: 8 });
  hangLantern(R, -1.6, 2.9, -2.3, { light: 4, r: 7.5 });
  hangLantern(R, 2.4, 3.0, 0.4, { light: 4, r: 7.5 });
  R.light(-4.2, 2.3, 0.5, { i: 2.5, r: 7, color: [1, 0.7, 0.45], flicker: 0.03, vol: 0.1 });
  // sacks and casks heaped round the pier foot
  R.prop('dg_keg', R.cx - 0.85, 0, R.cz + 0.2, 0); R.prop('sack', R.cx - 0.8, 0, R.cz - 0.4, 1, { s: 0.9 }); R.prop('dg_crock', R.cx + 0.8, 0, R.cz + 0.3, 0); R.prop('basket', R.cx + 0.75, 0, R.cz - 0.3, 0);
  R.movable('cauldron', -1.6, 0, -1.2, 0.5, { s: 0.9 });
  cobwebs(R, 4, 1.0);
  R.node(0, 2.2);
  R.view([1.7, 1.8, 3.6], [-0.4, 1.4, -4], 74);
  R.view([-4.4, 1.9, 3.5], [-3.0, 1.3, -3], 72);
}
void respond; void opening; void mix; void ell; void limb; void stroke; void circ; void recolor; void skullGeo; void hangRod; void lanternGeo; void alembic; void gargoyleHead; void BOTTLES;
