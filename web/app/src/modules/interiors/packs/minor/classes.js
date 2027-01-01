// History of Magic and Arithmancy classrooms.
import { m4, PI, HP, TAU, lerp, clamp, curve, smooth, opening, shift, offset2, sides, uOf, wallMap, stampAt, CANDLE, LAMPC, GHOSTC, SPINES, OLDSPINES, mul, ringV, circ, band, discZ, annulusY, annulusZ, starRelief, starPts, ell, boss, limb, spindle, turned, finial, knob, scroll, leaf, rosette, fbox, panel, frameRect, wrapMould, bar2, stroke, chain, fxAt, lines, eased, moverK, spriteI, motes, pooled, follow, zAxis, xAxis, books, bookStack, flatBook, sheet, scrollG, openBookG, cloth, timber } from './common.js';
import { shell, timberCeiling, coffers, cornice, wainscotAll, doorSurrounds, windowSurrounds, windowLight, floorBorder, rug, runner, inscription, pilaster, blindArch, medallion, even } from './arch.js';
import { girandole, brassChandelier, corona, banner, tapestry, framed, chart, blackboard, drapes, bookcase, pigeonholes, hearth, lectern, globeG, globeStand, wallClock, candleGroup, candelabrum, torchere, noticeBoard, hangingLamp } from './fittings.js';
import { tableG, benchG, statue, bustG, shieldG } from './props.js';
import { deskRows, platform, teacherDesk } from './classroom.js';
import { art, artQuad } from './shader.js';

/** Spinning globe on a stand. */
export function spinningGlobe(R, x, z, name, r = 0.45, o = {}) {
  const y = o.y || r + 0.75;
  R.post(x, z, r * 1.2, y + r, { walk: false });
  R.geo((g) => g.in(x, 0, z, 0.5, () => globeStand(g, r, y, o.mat)));
  const st = R.state('globe' + (o.id || ''), { v: 0.08, a: 0 }), fx = fxAt(R, x, y, z), tilt = m4.compose([0, 0, 0], [0, 0, 0.41]), out = new Float32Array(16), spin = new Float32Array(16);
  R.mover(x, y, z, 0.5, (g) => globeG(g, r, name), (t, dt) => { st.v = follow(st.v, 0.08, dt, 0.5); st.a += st.v * dt; return { matrix: m4.multiply(tilt, m4.compose([0, 0, 0], st.a, 1, spin), out) }; }, { key: `minor_globe${name}${r}` });
  R.use(x, y, z, '转动地球仪 Spin the globe', (c, s) => { st.v = 6; fx.sound('whoosh', 0.4, 1.3); fx.sound('creak', 0.3, 1.5); if (o.lines) lines(fx, s, o.lines); }, { id: 'globe' + (o.id || ''), r: r + 0.2 });
}

// ====================================================================== history
function hourglassG(g, s = 1) {
  g.in(0, 0, 0, 0, () => {
    g.m('minor_walnut'); for (const k of [-1, 1]) g.lathe(k > 0 ? [[0, 0.5], [0.36, 0.5], [0.38, 0.54], [0.36, 0.6], [0, 0.6]] : [[0, -0.6], [0.36, -0.6], [0.38, -0.54], [0.36, -0.5], [0, -0.5]], { seg: 6, flat: true });
    g.m('minor_brass'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; turned(g, Math.cos(a) * 0.31, -0.5, Math.sin(a) * 0.31, 1.0, 0.025, 'bal', 6); }
    g.m('minor_straw').c(1, 0.85, 0.6); g.lathe([[0, -0.48], [0.2, -0.47], [0.2, -0.4], [0, -0.28]], { seg: 14 }); g.lathe([[0.02, -0.04], [0.17, 0.16], [0.19, 0.24], [0, 0.22]], { seg: 14 }); g.cyl(0, -0.3, 0, 0.006, 0.006, 0.28, 4, 0); g.c(1);
    g.m('minor_glass'); const P = [[0, -0.5], [0.18, -0.49], [0.24, -0.38], [0.2, -0.22], [0.03, -0.03], [0.03, 0.03], [0.2, 0.22], [0.24, 0.38], [0.18, 0.49], [0, 0.5]]; g.lathe(P, { seg: 18, smooth: true });
  }, s);
}
function relicCase(R, w, kind) {
  R.solid(0, 0.35, w, 0.65, 2.2, 0, { walk: false });
  R.geo((g, q) => {
    const d = 0.62, b = 0.85, h = 2.3;
    g.m('minor_oakd'); g.bx(-w / 2, 0, 0, w / 2, b, d, 'yz'); g.mould(-w / 2, w / 2, 0, 'plinth', 0.03, 0.12, d);
    for (let i = 0; i < 3; i++) panel(g, -w / 2 + ((i + 0.5) * w) / 3, 0.47, d, w / 3 - 0.1, 0.56, 0.015);
    g.m('minor_velvet').c(0.2, 0.05, 0.04); g.vrect(-w / 2, b, w / 2, h, 0.03); g.hrect(-w / 2, 0.03, w / 2, d, b + 0.004); g.c(1);
    g.m('minor_oakd'); for (const s of [-1, 1]) g.bb(s * (w / 2 - 0.03), (b + h) / 2, d - 0.03, 0.06, h - b, 0.06, 0.01);
    g.bx(-w / 2, 1.55, 0.03, w / 2, 1.58, d - 0.05, 'z'); g.bx(-w / 2, h, 0, w / 2, h + 0.14, d, 'z'); wrapMould(g, -w / 2, w / 2, 0, d, h, 'cornice', 0.07, 0.14);
    g.m('minor_glass'); g.vrect(-w / 2 + 0.05, b, w / 2 - 0.05, h, d - 0.03); for (const s of [-1, 1]) g.face([s * (w / 2 - 0.03), b, 0.03], [s * (w / 2 - 0.03), b, d - 0.05], [s * (w / 2 - 0.03), h, d - 0.05], [s * (w / 2 - 0.03), h, 0.05], [s, 0, 0]);
    // coins, tablets and scrolls
    for (let i = 0; i < 14; i++) { g.m(q() < 0.6 ? 'minor_gold' : 'minor_silver'); g.cyl((q() - 0.5) * 0.5, b + 0.005 + (i % 3) * 0.006, 0.3 + (q() - 0.5) * 0.3, 0.025, 0.025, 0.006, 8); }
    g.m('minor_dtrim'); g.in(-w / 2 + 0.35, 1.58, 0.25, [-0.2, 0.2, 0], () => { g.prism(opening('round', 0.36, 0.5, 6), -0.04, 0.04, { bevel: 0.01 }); g.m('runestone'); g.fill(shift(opening('round', 0.28, 0.4, 6), 0, 0.05), 0.043); });
  });
  if (kind === 0) { R.prop('minor_amphora', w / 2 - 0.4, 0.855, 0.32, 0.3, { s: 0.85 }); R.prop('minor_helm', -w / 2 + 0.4, 0.855, 0.32, 0.4, { s: 1.2 }); R.prop('minor_crown', 0.3, 1.58, 0.3, 0, { s: 1.3, tint: [0.8, 0.6, 0.3] }); R.prop('minor_casket', w / 2 - 0.35, 1.58, 0.3, -0.3, { s: 1.2, tint: [0.7, 0.5, 0.3] }); }
  else { R.prop('minor_chalice', w / 2 - 0.35, 0.855, 0.32, 0, { s: 1.5, tint: [0.85, 0.85, 0.85] }); R.prop('skull', -w / 2 + 0.4, 0.855, 0.32, 0.5, { s: 1.3 }); R.prop('minor_scrolls', 0.35, 1.58, 0.3, 0.2); R.prop('minor_ewer', w / 2 - 0.3, 1.58, 0.3, 0.4, { s: 1.2, tint: [0.6, 0.4, 0.22] }); }
}

function history(R) {
  const S = sides(R), M = { n: wallMap(R, S.n), s: wallMap(R, S.s), e: wallMap(R, S.e), w: wallMap(R, S.w) };
  const WOOD = 'minor_oakd';
  // beam grid; the ceiling itself is drawn once the walls are dressed so that braces avoid the hangings
  const beams = even(R.x0, R.x1, 9).slice(1, -1), bay = (i) => (beams[i] + beams[i + 1]) / 2;
  const clearAt = (x, z, y) => { const w = z < 0 ? S.n : S.s; return wallMap(R, w).free(uOf(w, x, z), 0.25, y - 0.3, R.h, { m: 0.2 }); };
  doorSurrounds(R, { mat: 'minor_trim', mw: 0.26, hood: true });
  windowSurrounds(R, { mat: 'minor_trim', mw: 0.2 });
  for (const w of R.windows) { drapes(R, w, { tint: [0.26, 0.08, 0.05], w: 0.55, top: 4.95 }); const u = w.u; M.s.take(u - w.w / 2 - 0.75, u + w.w / 2 + 0.75); }

  // ---- teaching end
  const F = S.e;
  M.e.take(-6, 6);
  F.at(0, () => {
    platform(R, 9, 2.8, 0.25);
    R.geo((g) => {
      blackboard(g, 'board_hist', 0, 2.35, 4.4, { mat: WOOD });
      inscription(g, 'motto4', 0, 4.15, 3.6, { stone: true });
      chart(g, 'map3', -3.45, 2.65, 1.5); chart(g, 'tree', 3.45, 2.65, 1.5);
      for (const s of [-1, 1]) pilaster(g, s * 4.75, 0, R.h - 0.48, 0.4, 0.12, { mat: WOOD, capMat: 'minor_gilt' });
      // panelled dado behind the platform and a carved crest over the board
      g.m(WOOD); for (let i = 0; i < 12; i++) panel(g, -4.125 + i * 0.75, 0.68, 0.01, 0.68, 0.7, 0.02); g.mould(-4.5, 4.5, 1.05, 'dado', 0.07, 0.1);
      g.m('minor_gilt'); for (const s of [-1, 1]) { scroll(g, s * 0.35, 3.72, 0.06, 0.1, 0.02, s > 0 ? PI : 0, -s, 1.2, 4); } rosette(g, 0, 3.76, 0.04, 0.12, 8);
      // a ghost's worth of accumulated paperwork
      g.in(3.3, 0.25, 0.6, () => { tableG(g, 1.2, 0.6, 0.8, WOOD); });
    });
    R.solid(3.3, 0.6, 1.2, 0.6, 0.8, 0, { y: 0.25 });
    R.prop('minor_files', 3.0, 1.05, 0.6, 0.2); R.prop('minor_papers', 3.55, 1.05, 0.6, -0.3); R.prop('minor_scrolls', 3.6, 1.17, 0.6, 0.5, { s: 0.8 });
    teacherDesk(R, -1.6, 0.25, 1.6, 0, { mat: WOOD, tint: [0.3, 0.2, 0.08], extra: () => { R.prop('minor_papers', 0.0, 0.783, 0.28, 0.1, { s: 0.8 }); } });
    lectern(R, 1.3, 2.1, PI, { y: 0.25, mat: WOOD });
    R.light(0, 3.8, 3.2, { i: 14, r: 8, color: LAMPC, dir: [0, -0.5, -1], angle: 50, flicker: 0.02, vol: 0.1 });
    // ghostly lecturer's chill
    const st = R.state('ghost', { on: false }), fx = fxAt(R, 1.3, 1.8, 1.6);
    const wisp = R.sprite('wisp', 1.3, 0.6, 1.4, 0.5, 2.0, { color: GHOSTC, i: 0.12, a: 0.6, always: true });
    const gl = R.light(1.3, 2.0, 1.6, { i: 6, r: 6, color: GHOSTC, mode: 'always', flicker: 0.08 }); gl.on = 0.2;
    R.update((dt, t, W) => { const k = eased(gl, st.on ? 1 : 0, dt, 0.8); gl.on = 0.2 + 0.8 * k; spriteI(W, wisp, 0.12 + 0.8 * k); });
    R.use(1.3, 1.6, 2.1, '翻看讲义 Leaf through the lecture notes', (c, s) => { st.on = !st.on; fx.sound('page', 0.6); if (st.on) fx.sound('ghost', 0.5); lines(fx, s, [['一个单调的声音从黑板后面飘来：“……一六一二年的妖精叛乱……”', 'A droning voice seeps through the blackboard: "...the goblin rebellion of 1612..."'], ['讲义已经积了厚厚一层灰，内容一百年没改过。', 'The notes lie under a century of dust. Not a word has changed.'], ['你忽然觉得眼皮发沉。', 'Your eyelids grow strangely heavy.']]); }, { id: 'notes', r: 0.6 });
    for (const s of [-1, 1]) girandole(R, s * 2.6, 4.05, { n: 1, mat: 'minor_brass', light: 0 });
    // seating: 4 x 4 double desks
    R.at(0, 0, 5.0, 0, () => deskRows(R, [-3.55, -1.75, 1.75, 3.55], 4, { pitch: 1.75, splay: 0.02 }));
  });
  for (const s of [-1, 1]) F.at(s * 5.45, () => { R.prop('minor_pedestal', 0, 0, 0.45, 0); R.prop(s < 0 ? 'minor_bust' : 'minor_bust2', 0, 1.15, 0.45, 0); R.geo((g) => banner(g, s < 0 ? 'pennon1' : 'pennon3', 0, 4.5, 0.7, { h: 1.8, sway: 0.2 })); });

  // ---- north wall: timeline, maps, bookcases, fitted between the beams
  const N = S.n, nU = (x) => uOf(N, x, R.z0);
  const onN = (x, half, y0, y1, fn) => { M.n.take(nU(x) - half, nU(x) + half, y0, y1); N.at(nU(x), fn); };
  // the long timeline runs beneath the braces
  onN(beams[5], 3.1, 1.4, 3.2, () => {
    R.geo((g) => { chart(g, 'timeline', 0, 2.35, 5.8); g.in(0, 0, 0.35, () => benchG(g, 3.0, WOOD)); });
    R.solid(0, 0.35, 3.0, 0.46, 0.46); R.prop('minor_files', -0.9, 0.445, 0.35, 0.3); R.movable('book', 0.6, 0.445, 0.35, 1.2, { tint: [0.3, 0.2, 0.1] }); R.prop('minor_satchel', 1.9, 0, 0.3, 0.2, { tint: [0.3, 0.16, 0.08] });
  });
  for (const [i, k] of [[4, 0], [5, 4]]) N.at(nU(bay(i)), () => R.geo((g) => { for (let j = -1; j <= 1; j++) g.in(j * 0.95, 3.95 + (j ? 0 : 0.08), 0.05, () => shieldG(g, 'arms' + (k + j + 1), 0.56, 0.7, 'minor_gilt')); }));
  onN(bay(6), 1.4, 1.4, 3.6, () => {
    R.geo((g) => { chart(g, 'map1', 0, 2.55, 2.6); g.in(0, 0, 0.35, () => tableG(g, 1.8, 0.55, 0.85, WOOD, { drawers: 2 })); });
    R.solid(0, 0.35, 1.8, 0.55, 0.85); R.prop('minor_scrolls', -0.5, 0.85, 0.35, 0.2); R.prop('minor_files', 0.1, 0.85, 0.35, 0.5); candleGroup(R, 0.6, 0.85, 0.35, { light: 4 });
  });
  onN(beams[7] + 1.72, 1.2, 0, 2.6, () => { relicCase(R, 2.2, 0); wallClock(R, 0, 3.6, 0.45, { seg: 8 }); });
  onN(bay(3), 1.4, 1.4, 3.6, () => {
    R.geo((g) => { chart(g, 'map2', 0, 2.55, 2.6); });
    bookcase(R, 0, 2.4, 1.1, { mat: WOOD, shelf: 0.33, cols: [...SPINES, ...OLDSPINES] });
    R.prop('minor_amphora', -0.8, 1.24, 0.22, 0, { s: 0.5 }); R.prop('minor_files', 0.6, 1.24, 0.22, 1.4);
  });
  onN(bay(2), 1.2, 0, 4.4, () => { relicCase(R, 2.2, 1); R.geo((g) => framed(g, 'landscape', 0, 3.6, 1.8, { f: 0.12 })); });
  onN(-10.3, 0.5, 1.4, 2.8, () => { R.geo((g) => noticeBoard(g, 0, 2.15, 0.9, 1.1)); });
  R.prop('coat_rack', -6.9, 0, R.z0 + 0.45, 0);
  for (const [i, l] of [[3, 0], [4, 7], [6, 7], [7, 6]]) N.at(nU(beams[i]), () => girandole(R, 0, 2.3, { n: 2, mat: 'minor_brass', light: l }));

  // ---- south wall between windows
  const sU = (x) => uOf(S.s, x, R.z1);
  S.s.at(sU(-2.6), () => { bookcase(R, 0, 6.6, 3.0, { mat: WOOD, base: 0.85, pilaster: true, arches: true, cheapAbove: 2.4, tex: 'books' }); R.geo((g) => { for (const x of [-1.95, 1.5]) g.in(x, 3.14, 0.22, () => { g.m('minor_marble'); bustG(g, { beard: x < 0, turn: -x * 0.15 }); }); }); });
  M.s.take(sU(-2.6) - 3.4, sU(-2.6) + 3.4, 0, 3.2);
  S.s.at(sU(8.15), () => R.geo((g) => { tapestry(g, 'tapestry_war', 0, 4.3, 3.8); g.in(0, 0, 0.35, () => benchG(g, 2.4, WOOD, { cushion: [0.28, 0.1, 0.05] })); }));
  S.s.at(sU(8.15), () => R.solid(0, 0.35, 2.4, 0.46, 0.5));
  M.s.take(sU(8.15) - 2.0, sU(8.15) + 2.0, 1.5, 4.5);
  S.s.at(sU(2.0), () => { R.prop('minor_pedestal', 0, 0, 0.45, 0); R.prop('minor_bust', 0, 1.15, 0.45, 0); R.geo((g) => framed(g, 'stilllife', 0, 3.1, 0.9, { f: 0.09 })); });
  M.s.take(sU(2.0) - 0.6, sU(2.0) + 0.6, 2.4, 3.8);
  S.s.at(sU(-7.1), () => { R.prop('minor_pedestal', 0, 0, 0.45, 0); R.prop('minor_bust3', 0, 1.15, 0.45, 0); R.geo((g) => chart(g, 'map3', 0, 3.2, 1.1)); });
  M.s.take(sU(-7.1) - 0.65, sU(-7.1) + 0.65, 2.4, 4.2);

  // ---- west end: the archive
  const Wd = S.w;
  M.w.take(-6, 6);
  Wd.at(0, () => {
    hearth(R, 0, { w: 2.8, h: 1.8, d: 0.7, mat: 'minor_trim', breast: 'minor_ochre', light: 22, over: (g, w, h, d) => g.in(0, 0, d, () => framed(g, 'landscape2', 0, h + 1.3, 1.9, { f: 0.14, crest: true })) });
    candelabrum(R, -1.0, 1.9, 0.6, 0, { n: 3, light: 0 }); R.prop('hourglass', 1.0, 1.9, 0.6, 0, { s: 1.4 });
    for (const s of [-1, 1]) { bookcase(R, s * 3.75, 3.6, 3.8, { mat: WOOD, base: 0.8, pilaster: true, cheapAbove: 2.4, tex: 'books', cols: [...SPINES, ...OLDSPINES] }); }
    R.geo((g) => rug(g, 0, 3.2, 3.4, 4.4, HP, 'minor_rug'));
    for (const s of [-1, 1]) R.prop('minor_armchair', s * 1.3, 0, 3.0, PI + s * 0.6, { tint: [0.35, 0.12, 0.07], seat: false });
    R.at(0, 0, 3.3, () => { R.prop('table_side', 0, 0, 0, 0); R.prop('teacup', 0.05, 0.62, 0, 0); R.movable('book', -0.08, 0.62, 0.08, 0.4, { tint: [0.2, 0.3, 0.15], s: 0.9 }); });
  });
  N.at(nU(-13.4), () => { pigeonholes(R, 0, 4.2, 2.9, { mat: WOOD }); R.prop('minor_scrolls', -1.2, 3.02, 0.22, 0.3); R.prop('minor_files', 1.3, 3.02, 0.22, 1.2); }); M.n.take(nU(-13.4) - 2.2, nU(-13.4) + 2.2, 0, 3.1);
  N.at(nU(bay(0)), () => R.geo((g) => framed(g, 'landscape2', 0, 4.0, 1.5, { f: 0.1 }))); M.n.take(nU(bay(0)) - 0.9, nU(bay(0)) + 0.9, 3.3, 4.7);
  S.s.at(sU(-13.6), () => { pigeonholes(R, 0, 3.6, 2.9, { mat: WOOD }); R.prop('minor_scrolls', 0.9, 3.02, 0.22, -0.3); }); M.s.take(sU(-13.6) - 1.9, sU(-13.6) + 1.9, 0, 3.1);
  S.s.at(sU(bay(0)), () => R.geo((g) => { for (let j = -1; j <= 1; j++) g.in(j * 0.95, 4.0, 0.05, () => shieldG(g, 'arms' + (j + 4), 0.56, 0.7, 'minor_gilt')); }));
  R.prop('ladder', -12.0, 0, R.z0 + 0.95, 0, { rot: [-0.2, 0, 0] });

  // map table
  R.at(-6.2, 0, 1.6, 0, () => {
    R.solid(0, 0, 3.0, 1.5, 0.9);
    R.geo((g, r) => {
      tableG(g, 3.0, 1.5, 0.9, 'minor_oak', { lr: 0.06, drawers: 3 });
      art(g, 'map1'); g.fit([-1.05, 0.906, 0.6], [0.75, 0.906, 0.6], [0.75, 0.906, -0.6], [-1.05, 0.906, -0.6], [0, 1, 0]);
      for (let i = 0; i < 9; i++) { const x = -0.9 + r() * 1.5, z = -0.45 + r() * 0.9; g.m('minor_enamel').c(i % 2 ? [0.6, 0.06, 0.05] : [0.08, 0.15, 0.5]); g.lathe([[0.025, 0], [0.012, 0.03], [0.018, 0.05], [0, 0.07]], { x, y: 0.906, z, seg: 6 }); } g.c(1);
      for (let i = 0; i < 4; i++) scrollG(g, 1.0 + (i % 3) * 0.1 + (i === 3 ? 0.05 : 0), 0.9 + (i === 3 ? 0.052 : 0), -0.25, HP + (r() - 0.5) * 0.1, 0.5, 0.03);
    });
    candleGroup(R, 1.25, 0.9, 0.5, { light: 5, r: 6 });
    R.prop('minor_stool', -0.8, 0, 1.15, 0, { seat: false }); R.movable('minor_stool', 0.7, 0, -1.2, 0);
    R.breakable('minor_amphora', -1.9, 0, 0.3, 0, { s: 1.2 });
  });
  spinningGlobe(R, -2.2, 3.6, 'oldglobe', 0.5, { lines: [['褪色的地图上，国境线自己悄悄挪动了几分。', 'On the faded map the borders quietly shift themselves.'], ['“此处有龙。”', '"Here be dragons."']] });

  // the great hourglass
  R.at(-2.4, 0, -2.6, 0.4, () => {
    R.post(0, 0, 0.55, 2.4, { walk: false });
    R.geo((g) => {
      g.m('minor_trim'); g.lathe([[0.6, 0], [0.6, 0.15], [0.5, 0.2], [0.42, 0.3], [0.4, 0.75], [0.5, 0.8], [0.5, 0.9], [0, 0.9]], { seg: 8, flat: true });
      g.m('minor_brass'); for (const s of [-1, 1]) { limb(g, [[s * 0.3, 0.9, 0], [s * 0.55, 1.1, 0], [s * 0.58, 1.7, 0]], 0.035, 0.03, 8); g.rod([s * 0.6, 1.7, 0], [s * 0.4, 1.7, 0], 0.03, 0.03, 8); g.ball(s * 0.6, 1.7, 0, 0.06, 8); }
    });
    const st = R.state('glass', { n: 0, a: 0 }), fx = fxAt(R, 0, 1.7, 0);
    R.mover(0, 1.7, 0, 0, (g) => { hourglassG(g, 1.15); g.m('minor_brass'); g.torus(0, 0, 0, 0.36, 0.025, 20, 5); }, (t, dt) => { st.a = follow(st.a, st.n * PI, dt, 3); return { rz: st.a }; }, { id: 'glass', prompt: '翻转大沙漏 Turn the great hourglass', useY: 0, r: 0.8, use: () => { st.n++; fx.sound('creak', 0.5); fx.sound('tick', 0.6); fx.burst('sparkle', [1, 0.8, 0.5], 0.8); lines(fx, st, [['金沙重新流淌。据说每一粒沙都是被遗忘的一年。', 'The golden sand runs again. Each grain, they say, is a forgotten year.']]); } });
  });

  timberCeiling(R, { axis: 'x', pos: beams, bw: 0.3, bd: 0.4, mat: 'minor_timber', boards: 'minor_plaster', tint: [0.7, 0.65, 0.58], brace: 0.9, canBrace: clearAt, stub: true, moulded: true, purlins: 2 });
  R.geo((g) => { for (const x of beams) for (const z of [-2.8, 0.2, 3.2]) stampAt(g, 'hboss', (q) => { q.m('minor_gilt').c(0.75); q.in(0, 0, 0, [HP, 0, 0], () => rosette(q, 0, 0, 0, 0.15, 8)); }, x, R.h - 0.47, z); });
  wainscotAll(R, 1.25, { mat: WOOD, style: 'field' });
  cornice(R, { top: R.h - 0.28, h: 0.2, d: 0.12, mat: WOOD });
  R.geo((g) => runner(g, [[0.5, R.cz], [R.x1 - 3.3, R.cz]], 1.5, 'minor_runner', { tint: [0.8, 0.75, 0.7] }));

  for (const [i, z] of [[5, -2.4], [5, 2.8], [7, -2.4], [7, 2.8]]) brassChandelier(R, beams[i], 3.75, z, { r: 0.6, n: 6, light: 16, range: 10, top: R.h - 0.45 });
  brassChandelier(R, beams[2], 3.7, 1.4, { r: 0.65, n: 6, light: 16, range: 10, top: R.h - 0.45 });
  windowLight(R, { day: 18, moon: 18, r: 11 });
  motes(R, 5, 2.5, 2, [10, 3, 6], { rate: 6 });

  R.node(-5, -2.5);
  R.view([0.2, 2.2, -2.2], [12, 1.8, 1.0], 70);
  R.view([11.2, 2.2, 3.6], [-4, 1.7, -1.6], 70);
  R.view([-8.5, 1.7, -3.0], [-16, 1.6, 1.0], 70);
}

export const historyDef = pooled({
  style: shell({ wall: 'minor_ochre', tint: [0.85, 0.8, 0.75], trim: 'minor_trim', floor: 'minor_boards', ceiling: 'custom', ceilAt: () => 5.0 }),
  look: { min: 0.8, bounce: [0.05, 0.034, 0.02], day: 0.25, base: [0.006, 0.007, 0.011], haze: 0.005, topFall: 0.6, grime: 0.5 },
  reroute: true, fixtures: false, build: history,
});

// ====================================================================== arithmancy
function digitQuad(g, i, s, x = 0, y = 0, z = 0) {
  art(g, 'digits');
  const u0 = (i % 8) / 8, u1 = u0 + 1 / 8;
  g.face([x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z], [0, 0, 1], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
  g.face([x + s, y - s, z - 0.002], [x - s, y - s, z - 0.002], [x - s, y + s, z - 0.002], [x + s, y + s, z - 0.002], [0, 0, -1], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
}
/** Platonic-ish wire solid. */
function wireSolid(g, kind, r, t = 0.012) {
  let V, E;
  if (kind === 0) { V = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((p) => p.map((c) => c * 0.6)); E = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]; }
  else if (kind === 1) { V = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) V.push([a * 0.6, b * 0.6, c * 0.6]); E = []; for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) E.push([i, i | k]); }
  else if (kind === 2) { V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; E = []; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if ((i >> 1) !== (j >> 1)) E.push([i, j]); }
  else { const p = 1.618; V = []; for (const a of [-1, 1]) for (const b of [-1, 1]) V.push([0, a, b * p], [a, b * p, 0], [b * p, 0, a]); V = V.map((q) => q.map((c) => c * 0.52)); E = []; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]) < 1.1) E.push([i, j]); }
  const P = V.map((q) => q.map((c) => c * r));
  for (const [a, b] of E) g.rod(P[a], P[b], t, t, 4, false);
  for (const p of P) g.ball(p[0], p[1], p[2], t * 2.2, 5);
}
function greatAbacus(R) {
  const w = 2.6, h = 2.5;
  R.solid(0, 0, w, 0.6, h, 0, { walk: false });
  R.geo((g) => {
    g.m('minor_walnut');
    for (const s of [-1, 1]) { g.bb(s * w / 2, 0.05, 0, 0.12, 0.1, 0.7, 0.02); g.bb(s * w / 2, h / 2, 0, 0.1, h, 0.1, 0.015); finial(g, s * w / 2, h, 0, 0.25, 0.06, 8); for (const k of [-1, 1]) g.bar([s * w / 2, 0.08, k * 0.3], [s * w / 2, 0.6, 0], 0.05, 0.05); }
    for (const y of [0.7, h - 0.08, 1.95]) g.bb(0, y, 0, w, y === 1.95 ? 0.05 : 0.1, 0.09, 0.015);
    g.bb(0, 0.25, 0, w, 0.07, 0.07, 0.012);
    for (let i = 0; i < 4; i++) { const pts = shift(opening('gothic', w / 4 - 0.1, 0.36, 5, 0.2), -w / 2 + ((i + 0.5) * w) / 4, 0.29); bar2(g, pts, 0.03, 0.04); }
    g.prism([[-0.7, h - 0.03], [0.7, h - 0.03], [0.4, h + 0.12], [0, h + 0.3], [-0.4, h + 0.12]], -0.03, 0.03, { bevel: 0.01 });
    g.m('minor_gilt'); g.bb(0, h - 0.08, 0.047, w * 0.5, 0.04, 0.01, 0.003); starRelief(g, 0, h + 0.1, 0.03, 0.1, 7, 0.45, 0.03);
  });
  const cols = 9;
  R.geo((g) => { g.m('minor_brass'); for (let i = 0; i < cols; i++) { const x = -w / 2 + ((i + 0.5) * w) / cols; g.rod([x, 0.7, 0], [x, h - 0.1, 0], 0.007, 0.007, 4, false); } });
  const st = R.state('abacus', { n: 0 });
  const bead = (q, c) => { q.m('minor_enamel').c(c); q.lathe([[0.02, -0.045], [0.07, -0.03], [0.1, -0.01], [0.1, 0.01], [0.07, 0.03], [0.02, 0.045]], { seg: 14, smooth: true }); };
  for (let i = 0; i < cols; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / cols;
    R.geo((g) => { for (let k = 0; k < 2; k++) g.in(x, 0.8 + k * 0.095, 0, () => bead(g, [0.45, 0.07, 0.05])); g.in(x, h - 0.2, 0, () => bead(g, [0.6, 0.45, 0.15])); });
    R.mover(x, 1.0, 0, 0, (g) => { for (let k = 0; k < 3; k++) g.in(0, k * 0.095, 0, () => bead(g, i % 2 ? [0.08, 0.16, 0.45] : [0.7, 0.65, 0.55])); }, (t, dt, m) => { const on = ((i * 7 + st.n * 5 + ((i * st.n) % 3)) % 4) / 3; m.v = follow(m.v ?? on, on, dt, 5 + (i % 3)); return { y: m.v * 0.62 }; }, { key: 'minor_beads' + (i % 2) });
  }
  const fx = fxAt(R, 0, 1.5, 0);
  R.use(0, 1.5, 0, '拨动大算盘 Work the great abacus', (c, s) => { st.n++; fx.sound('clink', 0.6, 1.4); fx.sound('tick', 0.7); lines(fx, s, [['算珠噼啪作响，自己排成了一个幻方的和。', 'The beads clack into place, spelling out the sum of a magic square.'], ['七，最有魔力的数字。', 'Seven: the most powerfully magical number.']]); }, { id: 'abacus', r: 1.0 });
}

function arithmancy(R) {
  const S = sides(R), M = { n: wallMap(R, S.n), s: wallMap(R, S.s), e: wallMap(R, S.e), w: wallMap(R, S.w) };
  const WOOD = 'minor_walnut';
  // teaching wall is the north side; the engine hangs over the open floor before it
  const fx0 = 1.2;
  coffers(R, { xs: even(R.x0, R.x1, 9), zs: even(R.z0, R.z1, 6), dep: 0.3, mat: WOOD, panel: 'minor_stars', orn: 'minor_gilt', star: true });
  cornice(R, { top: R.h - 0.3, h: 0.24, d: 0.15, mat: WOOD, gilt: 'minor_gilt' });
  doorSurrounds(R, { mat: 'minor_trim', mw: 0.26, key: true, colMat: 'minor_marbled' });
  windowSurrounds(R, { mat: 'minor_trim', mw: 0.24 });
  for (const w of R.windows) { drapes(R, w, { tint: [0.05, 0.08, 0.22], w: 0.6, top: 4.85 }); M.e.take(w.u - w.w / 2 - 0.8, w.u + w.w / 2 + 0.8); }

  const u0 = uOf(S.n, fx0, R.z0);
  M.n.take(u0 - 5.2, u0 + 5.2);
  S.n.at(u0, () => {
    platform(R, 9.6, 2.5, 0.25, { mat: WOOD, top: 'minor_dboards' });
    R.geo((g) => {
      blackboard(g, 'board_arith', -0.9, 2.3, 4.2, { mat: WOOD });
      blackboard(g, 'board_arith2', 3.05, 2.3, 2.4, { mat: WOOD });
      inscription(g, 'motto3', -0.9, 4.1, 3.4, { stone: true });
      framed(g, 'num3', -4.0, 2.4, 1.2, { f: 0.07 });
      // a gilt enneagram over the second board and panelling behind the platform
      g.m('minor_gilt'); const E9 = circ(3.05, 3.95, 0.42, 9, HP, HP + TAU).slice(0, 9); for (let j = 0; j < 9; j++) { const a = E9[j], b = E9[(j + 4) % 9]; stroke(g, [a, b], 0.025, 0.02); boss(g, a[0], a[1], 0.01, 0.04, 0.04, 0.03, 6); } ringV(g, 3.05, 3.95, 0.02, 0.46, 0.015, 32, 4);
      g.m(WOOD); for (let i = 0; i < 12; i++) panel(g, -4.4 + i * 0.8, 0.66, 0.01, 0.72, 0.66, 0.02); g.mould(-4.8, 4.8, 1.02, 'dado', 0.07, 0.1);
      for (const s of [-1, 1]) pilaster(g, s * 5.0, 0, R.h - 0.54, 0.36, 0.12, { mat: WOOD, capMat: 'minor_gilt' });
    });
    lectern(R, 3.9, 1.6, PI - 0.5, { y: 0.25, mat: WOOD });
    teacherDesk(R, -3.0, 0.25, 1.55, 0.12, { mat: WOOD, tint: [0.06, 0.1, 0.3], leather: [0.05, 0.08, 0.2], extra: () => { R.prop('minor_abacus', 0.1, 0.783, 0.3, 0.1, { s: 1.2 }); R.prop('scales', -0.3, 0.783, 0.3, 0, { s: 0.8 }); } });
  });

  // ---- the number engine
  const ex = fx0 + 0.8, ez = R.z0 + 4.75;
  R.geo((g) => { art(g, 'numfloor'); const P = circ(0, 0, 2.0, 48).slice(0, 48); const c = g.vertex(ex, 0.008, ez, 0, 1, 0, 0.5, 0.5); for (const p of P) g.vertex(ex + p[0], 0.008, ez + p[1], 0, 1, 0, p[0] / 4 + 0.5, 0.5 - p[1] / 4); for (let i = 0; i < 48; i++) g.tri(c, c + 1 + ((i + 1) % 48), c + 1 + i); g.m('minor_inlay'); annulusY(g, ex, 0.01, ez, 2.0, 2.07, 48); });
  {
    const st = R.state('engine', { on: false, sp: 0.3, a: 0 }), fx = fxAt(R, ex, 3.2, ez), Y = 3.45;
    R.update((dt) => { st.sp = follow(st.sp, st.on ? 1.6 : 0.25, dt, 1.2); st.a += st.sp * dt; });
    R.geo((g) => {
      g.m('minor_bronze'); chain(g, [ex, Y + 1.5, ez], [ex, R.h, ez], 0.1); g.lathe([[0, 0], [0.12, 0.06], [0.2, 0.12], [0.22, 0.16]], { x: ex, y: R.h - 0.16, z: ez, seg: 12 });
      // fixed meridian carrying the gimbals
      g.in(ex, Y, ez, 0.6, () => {
        ringV(g, 0, 0, 0, 1.4, 0.024, 48, 6);
        finial(g, 0, 1.4, 0, 0.14, 0.06, 8); turned(g, 0, -1.62, 0, 0.22, 0.07, 'drop', 10);
        g.m('minor_gold'); for (let j = 0; j < 36; j++) { const a = (j / 36) * TAU, l = j % 4 ? 0.04 : 0.08; g.rod([Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0], [Math.cos(a) * (1.42 + l), Math.sin(a) * (1.42 + l), 0], 0.01, 0.008, 4, false); }
      });
    });
    const rings = [[1.22, 0.45, 1], [0.98, -0.9, -1.4], [0.74, 1.3, 2]];
    rings.forEach(([r, tilt, k], i) => R.mover(ex, Y, ez, 0, (g) => {
      g.m('minor_bronze'); band(g, 0, 0, 0, r, 0.1, 0.02, 48);
      g.m('minor_gilt'); g.torus(0, 0.055, 0, r, 0.012, 48, 4); g.torus(0, -0.055, 0, r, 0.012, 48, 4);
      for (let j = 0; j < 9; j++) { const a = (j / 9) * TAU; g.in(Math.cos(a) * (r + 0.005), 0, Math.sin(a) * (r + 0.005), Math.atan2(Math.cos(a), Math.sin(a)), () => { g.m(j % 3 ? 'minor_gilt' : 'minor_gem'); if (j % 3 === 0) g.c(0.3, 0.5, 1); boss(g, 0, 0, 0, 0.04, 0.04, 0.03, 8); g.c(1); }); }
      g.m('minor_ink'); for (let j = 0; j < 72; j++) { if (j % 8 === 0) continue; const a = (j / 72) * TAU; g.in(Math.cos(a) * (r + 0.003), 0, Math.sin(a) * (r + 0.003), Math.atan2(Math.cos(a), Math.sin(a)), () => g.vrect(-0.004, -0.045, 0.004, j % 4 ? -0.015 : 0.01, 0)); }
      if (i === 0) { g.m('minor_brass'); const P = circ(0, 0, r, 9).slice(0, 9); for (let j = 0; j < 9; j++) { const a = P[j], b = P[(j + 4) % 9]; g.rod([a[0], 0, a[1]], [b[0], 0, b[1]], 0.006, 0.006, 3, false); } }
    }, () => ({ ry: st.a * k, rx: tilt + Math.sin(st.a * 0.3 + i) * 0.2 }), { key: 'minor_ring' + i, pad: 2 }));
    R.mover(ex, Y, ez, 0, (g) => { g.m('minor_gilt'); wireSolid(g, 3, 0.42, 0.014); g.m('minor_glow').c(1, 0.8, 0.5); g.ball(0, 0, 0, 0.11, 12); }, (t, dt, m) => { moverK(m, 0.4 + 0.5 * eased(m, st.on ? 1 : 0, dt)); return { ry: -st.a, rx: st.a * 0.6 }; }, { key: 'minor_core' });
    R.mover(ex, Y - 0.2, ez, 0, (g) => { g.c(1, 0.78, 0.45); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.in(Math.cos(a) * 1.95, Math.sin(i * 2.1) * 0.3, Math.sin(a) * 1.95, Math.atan2(Math.cos(a), Math.sin(a)), () => digitQuad(g, i, 0.22)); } }, (t, dt, m) => { const k = eased(m, st.on ? 1 : 0, dt, 0.8); moverK(m, 0.5 + 0.8 * k); return { ry: st.a * 0.5, y: Math.sin(t) * 0.06, s: 0.95 + 0.15 * k }; }, { key: 'minor_digits', pad: 3 });
    const L = R.light(ex, Y - 1.9, ez + 0.6, { i: 8, r: 9, color: [1, 0.78, 0.5], mode: 'always', flicker: 0.03, size: 1.2, vol: 0.3 });
    R.update((dt) => { L.on = 0.7 + 0.6 * eased(L, st.on ? 1 : 0, dt); });
    // control pedestal
    R.at(ex - 2.8, 0, ez - 0.4, 1.2, () => {
      R.post(0, 0, 0.3, 1.2, { walk: false });
      R.geo((g) => { g.m('minor_marbled'); g.lathe([[0.32, 0], [0.32, 0.1], [0.2, 0.18], [0.14, 0.9], [0.3, 1.0], [0.3, 1.06], [0, 1.06]], { seg: 9, flat: true }); g.m('minor_brass'); g.torus(0, 1.07, 0, 0.26, 0.02, 24, 4); g.torus(0, 0.5, 0, 0.175, 0.015, 18, 4); g.cyl(0, 1.06, 0, 0.02, 0.012, 0.1, 6); g.in(0, 1.34, 0, () => wireSolid(g, 2, 0.2, 0.012)); g.m('minor_gem').c(0.3, 0.5, 1); g.ball(0, 1.34, 0, 0.05, 8); g.c(1); });
      R.use(0, 1.3, 0, '启动数理仪 Set the number engine turning', (c, s) => { st.on = !st.on; fx.sound(st.on ? 'magic_chime' : 'tick', 0.6); if (st.on) fx.burst('magic', [1, 0.8, 0.5], 1.3); lines(fx, s, [['铜环飞旋，金色的数字在空中排成新的序列。', 'The brass rings whirl and golden numerals fall into a new order.'], ['“万物皆数。”', '"All things are number."']]); }, { id: 'engine', r: 0.6 });
    });
  }

  // ---- seating in a shallow arc: 5 x 3 double desks
  R.at(fx0, 0, R.z0 + 7.5, 0, () => deskRows(R, [-4.7, -3.0, 0, 3.0, 4.7], 3, { pitch: 1.5, desk: 'minor_desk_i', chair: 'minor_chair_d', splay: 0.035, arc: 0.035, kit: (R2, x, y, z, r) => { const q = r(); if (q < 0.3) { R2.prop('minor_abacus', x, y, z - 0.08, (r() - 0.5) * 0.4); R2.prop('papers', x + 0.05, y, z + 0.14, r(), { s: 0.7 }); } else if (q < 0.9) R2.prop('minor_kit' + ((r() * 4) | 0), x, y, z, (r() - 0.5) * 0.2); } }));

  // ---- walls
  const E = (z) => uOf(S.e, R.x1, z), Wd = (z) => uOf(S.w, R.x0, z), Sx = (x) => uOf(S.s, x, R.z1), Nx = (x) => uOf(S.n, x, R.z0);
  S.e.at(E(-3.3), () => greatAbacus(R), 0.7); M.e.take(E(-3.3) - 1.5, E(-3.3) + 1.5, 0, 3);
  S.e.at(E(-3.3), () => wallClock(R, 0, 3.95, 0.4));
  S.e.at(E(5.3), () => { R.prop('minor_pedestal', 0, 0, 0.4, 0); R.prop('minor_bust', 0, 1.15, 0.4, 0); R.geo((g) => chart(g, 'num2', 0, 3.3, 1.0)); });
  // west: bookcases and charts
  S.w.at(Wd(3.8), () => bookcase(R, 0, 4.2, 3.6, { mat: WOOD, base: 0.85, pilaster: true, arches: true, cheapAbove: 2.8, tex: 'minor_oldbooks' })); M.w.take(Wd(3.8) - 2.2, Wd(3.8) + 2.2);
  S.w.at(Wd(-4.4), () => { R.geo((g) => { chart(g, 'num1', 0, 2.7, 1.6); g.in(0, 0, 0.35, () => tableG(g, 1.8, 0.55, 0.85, WOOD, { drawers: 2 })); for (let i = 0; i < 3; i++) { g.m('minor_brass'); g.cyl(-0.6 + i * 0.6, 0.85, 0.35, 0.08, 0.06, 0.03, 10); g.cyl(-0.6 + i * 0.6, 0.88, 0.35, 0.01, 0.01, 0.12, 5); g.in(-0.6 + i * 0.6, 1.13, 0.35, i, () => wireSolid(g, i, 0.15, 0.008)); } }); R.solid(0, 0.35, 1.8, 0.55, 0.85); });
  M.w.take(Wd(-4.4) - 1, Wd(-4.4) + 1, 0, 4);
  // south (rear)
  S.s.at(Sx(fx0), () => { bookcase(R, 0, 6.0, 1.25, { mat: WOOD, shelf: 0.38 }); R.geo((g) => { chart(g, 'num2', -2.2, 2.9, 1.5); chart(g, 'num3', 0, 2.95, 1.7); chart(g, 'num1', 2.2, 2.9, 1.5); }); R.prop('minor_abacus', -1.2, 1.39, 0.22, 0.2, { s: 1.5 }); R.movable('minor_abacus', 1.3, 1.39, 0.22, -0.2, { s: 1.4 }); R.breakable('vase', 2.5, 1.39, 0.22, 0, { s: 0.8 }); candleGroup(R, -2.5, 1.39, 0.22, { light: 4 }); R.prop('hourglass', 0.2, 1.39, 0.22, 0, { s: 1.3 }); });
  M.s.take(Sx(fx0) - 3.1, Sx(fx0) + 3.1);
  S.s.at(Sx(-6.3), () => pigeonholes(R, 0, 3.2, 2.8, { mat: WOOD })); M.s.take(Sx(-6.3) - 1.7, Sx(-6.3) + 1.7);
  S.s.at(Sx(7.3), () => { bookcase(R, 0, 2.6, 3.4, { mat: WOOD, base: 0.85, pilaster: true, arches: true, cheapAbove: 2.6, tex: 'minor_oldbooks' }); }); M.s.take(Sx(7.3) - 1.4, Sx(7.3) + 1.4);
  // north-west: a cabinet of calculating instruments beneath a chart
  S.n.at(Nx(-6.6), () => {
    bookcase(R, 0, 2.6, 1.15, { mat: WOOD, shelf: 0.35 });
    R.geo((g) => {
      framed(g, 'num2', 0, 3.05, 1.4, { f: 0.08 });
      for (const s of [-1, 1]) { g.m('minor_gilt'); ringV(g, s * 1.25, 3.05, 0.02, 0.3, 0.015, 24, 4); const P = circ(s * 1.25, 3.05, 0.28, s < 0 ? 5 : 7, HP, HP + TAU).slice(0, -1), n = P.length; for (let j = 0; j < n; j++) stroke(g, [P[j], P[(j + (s < 0 ? 2 : 3)) % n]], 0.02, 0.02); }
      // Napier's bones and a brass sector
      for (let i = 0; i < 8; i++) { g.m('minor_bone'); g.bx(-0.3 + i * 0.06, 1.29, 0.1, -0.25 + i * 0.06, 1.32, 0.32, 'y'); }
    });
    R.prop('scales', 0.8, 1.29, 0.22, 0.2); R.prop('minor_abacus', -0.9, 1.29, 0.22, 0.1, { s: 1.3 });
  });
  M.n.take(Nx(-6.6) - 1.5, Nx(-6.6) + 1.5, 0, 4);
  S.n.at(Nx(8.0), () => { R.geo((g) => framed(g, 'num1', 0, 3.2, 1.2, { f: 0.08 })); R.prop('minor_pedestal', 0, 0, 0.45, 0); R.prop('minor_bust2', 0, 1.15, 0.45, 0); });
  for (const [w, u, l] of [[S.s, Sx(-3.3), 5], [S.s, Sx(5.1), 5], [S.n, Nx(-4.6), 5], [S.e, E(-0.6), 5]]) { const q = wallMap(R, w).near(u, 0.25, 1.8, 3, { max: 1.5 }); if (q !== null) { wallMap(R, w).take(q - 0.3, q + 0.3, 1.8, 3); w.at(q, () => girandole(R, 0, 2.3, { n: 2, light: l })); } }
  // a scholar's statue in the north-west corner
  R.at(-8.35, 0, 0.6, HP, () => {
    R.post(0, 0, 0.45, 2.6, { walk: false });
    R.geo((g) => { g.m('minor_marbled'); g.lathe([[0.5, 0], [0.5, 0.15], [0.4, 0.22], [0.36, 0.8], [0.46, 0.88], [0.46, 0.96], [0, 0.96]], { seg: 8, flat: true }); g.m('minor_brass'); g.lathe([[0.375, 0.6], [0.375, 0.66]], { seg: 8, flat: true }); stampAt(g, 'aristat', (q) => { q.m('minor_marble'); statue(q, 2, { wreath: true }); }, 0, 0.96, 0, 0, 0.95); });
  });

  // study corner by the door side
  R.at(-6.6, 0, 2.6, 0, () => {
    R.post(0, 0, 0.7, 0.78);
    R.geo((g) => { rug(g, 0, 0, 2.6, 3.4, 0, 'minor_rug2'); g.m(WOOD); g.lathe([[0.4, 0], [0.4, 0.05], [0.1, 0.15], [0.08, 0.5], [0.14, 0.65], [0.72, 0.73], [0.72, 0.78], [0, 0.78]], { seg: 24 }); art(g, 'chess'); g.fit([-0.25, 0.785, 0.25], [0.25, 0.785, 0.25], [0.25, 0.785, -0.25], [-0.25, 0.785, -0.25], [0, 1, 0]); for (let i = 0; i < 12; i++) { g.m(i < 6 ? 'minor_ebony' : 'minor_bone'); g.lathe([[0.018, 0], [0.01, 0.03], [0.014, 0.045], [0, 0.06 + (i % 3) * 0.015]], { x: -0.22 + ((i * 5) % 8) * 0.0625, y: 0.785, z: -0.22 + ((i * 3) % 8) * 0.0625, seg: 6 }); } });
    R.prop('minor_chair_d', 0, 0, 1.05, PI + 0.2, { seat: false }); R.movable('minor_chair_d', 0.1, 0, -1.05, 0.3);
    candleGroup(R, 0.45, 0.78, 0.2, { n: 2, s: 0.8, light: 3 });
  });
  R.breakable('urn', -8.6, 0, -5.95, 0, { s: 0.9 });
  R.prop('minor_scrolls', 8.9, 0, -0.9, 0.4);

  // hanging solids
  [[-5.4, -3.8, 0], [7.6, -2.0, 1], [-6.6, 2.6, 2], [7.8, 3.4, 3]].forEach(([x, z, k], i) => {
    const y = 3.5 + (i % 2) * 0.3;
    R.geo((g) => g.m('minor_brass').rod([x, y + 0.3, z], [x, R.h, z], 0.006, 0.006, 3, false));
    R.mover(x, y, z, 0, (g) => { g.m('minor_brass'); g.rod([0, 0, 0], [0, 0.34, 0], 0.006, 0.006, 3, false); g.in(0, 0, 0, [0.5, 0, 0.4], () => wireSolid(g, k, 0.36, 0.012)); }, (t) => ({ ry: t * 0.3 + i }), { key: 'minor_solid' + k });
  });

  wainscotAll(R, 1.2, { mat: WOOD, style: 'gothic', gilt: 'minor_gilt' });
  floorBorder(R, 0.7, 0.1, 'minor_ebony'); floorBorder(R, 0.84, 0.025, 'minor_inlay', { y: 0.008 });
  for (const x of [-3.4, 6.4]) brassChandelier(R, x, 3.7, 0.6, { r: 0.6, n: 8, light: 20, range: 11, top: R.h - 0.3, drop: 0.6, size: 1.0 });
  R.light(fx0 - 0.5, 3.9, R.z0 + 3.4, { i: 12, r: 8, color: LAMPC, dir: [0, -0.5, -1], angle: 55, flicker: 0.02, vol: 0.1 });
  windowLight(R, { day: 20, moon: 24, r: 12 });
  motes(R, ex, 3, ez, [4, 2, 4], { rate: 4 });

  R.node(-5.5, -1.5);
  R.view([-3.6, 2.3, 5.4], [3.0, 2.1, -3.5], 72);
  R.view([8.0, 2.2, -1.0], [-4, 1.8, 3.4], 70);
  R.view([ex - 3.6, 1.7, ez + 2.6], [ex, 3.0, ez], 68);
}

export const arithDef = pooled({
  style: shell({ wall: 'minor_wallslate', trim: 'minor_trim', floor: 'minor_parquet', floorTint: [0.8, 0.8, 0.85], ceiling: 'custom', ceilAt: () => 5.1 }),
  look: { min: 0.8, bounce: [0.04, 0.03, 0.024], day: 0.25, base: [0.006, 0.008, 0.014], haze: 0.005, topFall: 0.6, grime: 0.35 },
  reroute: true, fixtures: false, build: arithmancy,
});
