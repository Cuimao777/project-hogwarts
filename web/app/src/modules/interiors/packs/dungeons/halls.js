// The lesser dungeons: one parametric dresser, a theme per room.
import { cobwebs, candelabra, bookRow, blindArcade } from '../../lib.js';
import { PI, TAU, lerp, clamp, curve, v3, opening, shift, archPts, archFn, BREWS, BRINES, BOTTLES, TOMES, COLD, GHOST, TORCH, mul, mix, ell, limb, chain, ring, stroke, circ, cue, follow, bars, puddle, topAt, halfAt, put, setSprite, recolor } from './common.js';
import { JARS, TJARS, skullGeo, workTable } from './props.js';
import { dtorch, dcandles, ghostCandles, ghostFlame, corona, hangLantern, hangRod, brew, greatCauldron, jarRow, jarPress, jarTint, pier, respond, arcade, voussoirs, vaultGrid, buildVault, shackles, hangChain, floorGrate, damp, blackboard, glyph, chalkAlchemy } from './dress.js';
import { masterDesk, masterChair, specimenTank, alembic, storeCupboard, stoneDais, herbRack, beastSkeleton, gargoyleHead, gargoyle } from './pieces.js';
import { cell, tomb, statue, effigy, ossuaryWall, skullPile, boneChandelier, brazier, stoneBench, banner, seatedSkeleton } from './crypt.js';
import { drawers } from './office.js';
import { sides, bays, wallTop, nearDoor, cut, spans, responds, doorCase, wallTorches, frontFrame, uOf } from './util.js';

// ====================================================================== shared scaffolding
/** Common pass: structure, door cases, grime. Then the theme. */
function dress(theme, o = {}) {
  return (R) => {
    const rnd = R.sub('theme'), F = frontFrame(R);
    const ctx = { R, rnd, F, S: sides(R), budget: { n: o.brk ?? 10 } };
    if (o.responds !== false) ctx.responds = responds(R, o.responds || {}); else ctx.responds = [];
    const C = R.cell.ceil;
    if (C.type === 'barrel') R.geo((g) => { // seal and mould the springing line
      g.m(R.style.trim);
      for (const w of R.walls) {
        if ((Math.abs(w.nz) > 0.7) === !!C.alongX) w.at(0, () => { g.bx(-w.len / 2, C.ys - 0.25, -0.05, w.len / 2, C.ys + 0.3, 0.12, 'z'); g.mould(-w.len / 2, w.len / 2, C.ys - 0.3, 'string', 0.14, 0.3, 0.1); });
        else { const f = archFn(C.pointed); g.rib(curve(24, (t) => { const p = w.pt((t - 0.5) * w.len, 0.12); return [p[0], C.ys + C.rise * f(clamp(t * 2 - 1, -1, 1)) + 0.12, p[1]]; }), 0.5, 0.4, 'beam'); }
      }
    });
    for (const d of R.doors) if (d.kind === 'heavy') { doorCase(R, d); if (d.wall) d.wall.used.push([d.u - d.w / 2 - 0.7, d.u + d.w / 2 + 0.7]); }
    theme(ctx);
    // grime on whatever wall is left bare
    for (const w of R.walls) if (w.len > 2) w.at(0, () => R.geo((g, r) => { for (const [a, b] of w.free({ margin: 0.3, h: 2 })) if (b - a > 1.2) damp(R, a + 0.4, b - 0.4, Math.min(3.5, R.cell.ceil.ys), Math.ceil((b - a) / 4), r); }));
    R.geo((g, r) => {
      for (let i = 0; i < R.area / 18; i++) { const x = lerp(R.x0 + 1, R.x1 - 1, r()), z = lerp(R.z0 + 1, R.z1 - 1, r()); R.fx.stain(x, 0, z, 0.6 + r() * 1.5, 0.2 + r() * 0.3); }
      if (o.mist) R.fx.mist(R.cx, 0.3, R.cz, R.w, R.dp, o.mistCol || [0.3, 0.4, 0.45], o.mist);
    });
    for (let i = 0; i < (o.puddles || 0); i++) { const x = lerp(R.x0 + 1.5, R.x1 - 1.5, rnd()), z = lerp(R.z0 + 1.5, R.z1 - 1.5, rnd()); puddle(R, x, z, 0.4 + rnd() * 0.5, 1.5, 1, rnd() * 3); }
    cobwebs(R, 4, 1.1);
    if (!R.rec.views.length) F.run(() => { R.view([F.door[0] * 0.6 + F.hw * 0.25, 2.0, -F.hd + 1.3], [-F.hw * 0.1, 1.4, F.hd], 72); R.view([-F.hw * 0.7, 2.3, F.hd - 1.6], [F.hw * 0.3, 1.0, -F.hd], 72); });
  };
}
/** Fill free wall spans with a repeating builder fn(width, i) in a centred wall frame. */
function alongWalls(R, walls, fn, o = {}) {
  let i = 0;
  for (const w of walls) for (const [a, b] of spans(w, { min: o.min ?? 1.5, margin: o.margin ?? 0.5, edge: o.edge ?? 0.3 })) {
    const max = o.max || 6, n = Math.ceil((b - a) / max), len = (b - a) / n;
    for (let k = 0; k < n; k++) { const u = a + (k + 0.5) * len, ww = Math.min(len - (o.pad ?? 0.2), o.cap || 99); const p = w.pt(u, (o.d || 0.5) / 2 + 0.02); if (o.d && !R.fits(p[0], p[1], ww, o.d, w.yaw, { wall: true, gap: 0 })) continue; const top = Math.min(wallTop(R, w, u - ww / 2), wallTop(R, w, u + ww / 2)); w.used.push([u - ww / 2, u + ww / 2]); w.at(u, () => fn(ww, i++, top, w, u)); }
  }
}
const sideWalls = (F, R) => R.walls.filter((w) => w !== F.front && w !== F.back);

/** Two-seat student bench with clutter; students at local -z. */
function pairTable(R, rnd, x, z, yaw, i, o = {}) {
  R.at(x, 0, z, yaw, () => {
    R.prop('dg_table_s', 0, 0, 0, 0);
    const y = 0.86;
    for (const s of [-1, 1]) {
      const sx = s * 0.55 + (rnd() - 0.5) * 0.1, sz = -0.92 - rnd() * 0.1;
      R.prop('dg_stool', sx, 0, sz, rnd() * 3, { seat: false }); R.seat(sx, sz, 0, 'stool', { height: 0.52 });
      if (!R.dry) R.fx.blob(sx, 0, sz, 0.3, 0.4);
    }
    if (o.brew) {
      const c = o.cols[i % o.cols.length];
      brew(R, -0.5, y, 0.15, { color: c, s: 1.0, pot: i % 3 ? 'dg_pot' : 'dg_pot_pewter', stir: i % 2 ? 1 : 0, light: i % 2 === 0 ? 4 : 0, r: 6, bubbles: i % 2 === 0, halo: i % 2 === 0, fh: 1.0, fi: 0.25 });
      if (i % 3 === 0) brew(R, 0.55, y, 0.18, { color: o.cols[(i + 1) % o.cols.length], s: 0.85, stir: -1, bubbles: false, halo: false, fh: 0.7, fi: 0.18 });
      else R.prop('dg_pot_cold', 0.6, y, 0.2, i, { s: 0.85 });
      R.prop(['dg_mortar', 'dg_board', 'dg_scales', 'dg_vials'][i % 4], 0.05, y, -0.25, rnd() - 0.5, { tint: c });
      R.prop(i % 2 ? 'papers' : 'dg_bowl', -0.6, y, -0.32, rnd(), { s: 0.85, tint: [0.45, 0.3, 0.2] });
      if (i % 2) R.movable('book', 0.6, y, -0.3, 1.4, { tint: rnd.pick(TOMES) }); else { const t = jarTint(rnd); R.breakable(rnd.pick(TJARS), 0.1, y, 0.3, PI, { tint: t, s: 0.8, color: t }); }
    } else {
      for (const s of [-1, 1]) { const k = rnd(); if (k < 0.35) R.prop('book_open', s * 0.55, y, -0.2, PI + rnd() - 0.5); else if (k < 0.6) R.prop('papers', s * 0.55, y, -0.2, rnd()); else if (k < 0.8) R.movable('book', s * 0.55, y, -0.2, rnd() * 3, { tint: rnd.pick(TOMES) }); else R.prop('scroll', s * 0.55, y, -0.25, rnd()); }
      o.top?.(R, rnd, y, i);
    }
  });
}
function teacherDesk(R, x, y, z, o = {}) {
  R.at(x, y, z, PI, () => { // desk front faces local -Z of the caller => toward students
    R.solid(0, 0, 2.3, 1.1, 0.9, 0, { walk: false });
    R.geo((g) => { masterDesk(g, 2.2, 1.0); g.in(0, 0, -0.95, 0.1, () => masterChair(g, o.cloth || 'velvet_red'), [1, 0.8, 1]); });
    R.seat(0, -0.95, 0, 'chair', { height: 0.44, teacher: true });
    candelabra(R, -0.8, 0.845, 0.2, 0, { light: 5, r: 6 });
    R.prop('dg_stand', 0, 0.845, 0.05, 0); R.prop('books', 0.75, 0.845, -0.15, 0.5); R.movable('tome', 0.6, 0.845, 0.22, 1.3, { tint: TOMES[0] }); R.prop('dg_skull', -0.75, 0.845, -0.2, 0.4);
  });
  R.spawn(x + 1.9, z - 0.3, PI, { y, teacher: true });
}

// ====================================================================== Dungeon Five: the messy second lab
function lab2({ R, rnd, F, budget }) {
  const cols = [BREWS[1], BREWS[3], BREWS[2], BREWS[0], BREWS[4]];
  F.run(() => {
    const { hw, hd } = F;
    R.at(0, 0, hd, PI, () => {
      R.geo((g, r) => blackboard(g, r, 0, 1.35, 4.0, 1.7, 0.1, { kinds: [2, 0] }));
      stoneDais(R, -2.6, 2.6, 0, 3.1, 0.3);
    });
    teacherDesk(R, -0.3, 0.3, hd - 1.6, { cloth: 'velvet_green' });
    greatCauldron(R, -5.6, hd - 2.0, { s: 0.85, id: 'five', cols: [BREWS[3], BREWS[1], BREWS[4]], light: 10, r: 11, gantry: 2.7, fumes: 0.8 });
    alembic(R, 5.6, hd - 1.5, PI, { color: BREWS[1], light: 5 });
    R.prop('dg_crock', 7.4, 0, hd - 1.4, 1); R.prop('dg_keg', 7.6, 0, hd - 2.1, 0); R.prop('dg_crock', -7.5, 0, hd - 1.4, 2, { s: 1.3 });
    let i = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const x = (c - 1.5) * 3.75 + (c > 1 ? 0.2 : -0.2), z = hd - 5.5 - r * 2.9;
      if (Math.abs(x) + 1.1 > hw - 0.9) continue;
      pairTable(R, rnd, x + (rnd() - 0.5) * 0.15, z + (rnd() - 0.5) * 0.15, (rnd() - 0.5) * 0.08, i++, { brew: true, cols });
    }
    // a melted cauldron disaster
    R.geo((g, r) => g.in(-hw + 1.6, 0, -hd + 2.2, 0, () => { g.m('dungeons_brew').c(0.25, 0.3, 0.04); g.in(0, 0, 0, 0, () => g.hfill(curve(15, (t) => { const a = t * TAU, k = 0.9 + 0.25 * Math.sin(a * 3) + 0.1 * Math.sin(a * 7); return [Math.cos(a) * k, Math.sin(a) * k * 0.8]; }).slice(0, 15), 0.012)); g.c(1).m('dungeons_pewter').lathe([[0.5, 0], [0.42, 0.08], [0.3, 0.12], [0.26, 0.3], [0.2, 0.36], [0.16, 0.2], [0, 0.15]], { seg: 14, rmod: (u, v) => 1 + 0.25 * Math.sin(u * 19 + v * 4) }); R.fx.stain(0, 0.004, 0, 1.8, 0.7); void r; }));
    R.sprite('smoke', -hw + 1.6, 0.2, -hd + 2.2, 0.5, 2.2, { color: [0.3, 0.32, 0.25], i: 0.08, a: 0.4, always: true });
    R.post(-hw + 1.6, -hd + 2.2, 0.5, 0.5);
    for (const s of [-1, 1]) corona(R, s * hw * 0.66, 3.1, -1.2, { r: 0.8, n: 8, light: 8, range: 11 });
    herbRack(R, 0, 3.5, hd - 3.9, 3.4, 0, rnd, 8); herbRack(R, -hw + 1.6, 3.2, -1, 3, PI / 2, rnd, 7);
    R.view([0.6, 2.3, -hd + 1.3], [-0.6, 1.3, hd], 72); R.view([-hw + 1.3, 2.4, hd - 4.0], [hw * 0.4, 1, -hd * 0.5], 72);
    R.node(0, -1);
  });
  { const u = uOf(F.front, ...F.toW(0, F.hd)); F.front.used.push([u - 3, u + 3]); }
  alongWalls(R, [F.front], (w, i) => { if (i % 2) { R.solid(0, 0.27, w, 0.55, 1.2); R.geo((g, r) => drawers(g, r, -w / 2, w / 2, 1.1)); jarRow(R, rnd, -w / 2 + 0.1, w / 2 - 0.1, 1.15, 0.25, 0.4, { fine: 0.3, gap: 0.3, brk: 0.5, budget }); } else jarPress(R, -w / 2, w / 2, { h: 2.8, fine: 0.3, brk: 0.2, budget, glow: 0.15, texAbove: 2.2, key: 'f' + i }); }, { d: 0.6, max: 4, min: 1.6 });
  alongWalls(R, sideWalls(F, R), (w, i) => { jarPress(R, -w / 2, w / 2, { h: 2.8, fine: 0.25, brk: 0.2, budget, glow: 0.15, texAbove: 1.8, key: 's' + i, gap: 0.12 }); }, { d: 0.6, max: 4.5, min: 2.4, cap: 3.6 });
  alongWalls(R, [F.back], (w, i) => { if (i === 0 && w > 2.6) storeCupboard(R, { id: 'five', w: 2.2 }); else { R.prop('barrel', -0.5, 0, 0.45, 1); R.prop('barrel', 0.3, 0, 0.45, 2); R.prop('dg_keg', 0.95, 0, 0.4, 0); R.prop('sack', -1.1, 0, 0.5, 0); } }, { d: 0.9, min: 2.6, max: 5, cap: 3 });
}

// ====================================================================== duelling hall
function duelling({ R, rnd, F }) {
  const HOUSE = [[[0.35, 0.05, 0.04], [0.6, 0.42, 0.1]], [[0.04, 0.16, 0.08], [0.5, 0.5, 0.5]], [[0.05, 0.08, 0.25], [0.45, 0.3, 0.15]], [[0.5, 0.36, 0.06], [0.05, 0.05, 0.05]]];
  F.run(() => {
    const { hw, hd } = F, L = hd * 2 - 6.4, zc = -0.1, W = 2.6, H = 0.5;
    // the piste runs down the room
    R.floor(-W / 2, zc - L / 2, W / 2, zc + L / 2, H, { th: H });
    for (const s of [-1, 1]) R.ramp([0, 0, zc + s * (L / 2 + 1.1)], [0, H, zc + s * (L / 2 - 0.05)], 1.6);
    R.geo((g) => {
      g.m('dungeons_blackwood').bmm(-W / 2, 0, zc - L / 2, W / 2, H - 0.06, zc + L / 2, 0.02, { skip: 'y' });
      g.m('boards_dark').bmm(-W / 2 - 0.05, H - 0.07, zc - L / 2 - 0.05, W / 2 + 0.05, H, zc + L / 2 + 0.05, 0.015);
      g.m('velvet_blue').c(0.6, 0.6, 0.7).hrect(-W / 2 + 0.3, zc - L / 2 + 0.2, W / 2 - 0.3, zc + L / 2 - 0.2, H + 0.004); g.c(1);
      g.m('gold').c(0.6); for (const s of [-1, 1]) g.hrect(s * (W / 2 - 0.36) - 0.03, zc - L / 2 + 0.25, s * (W / 2 - 0.36) + 0.03, zc + L / 2 - 0.25, H + 0.007);
      g.in(0, H + 0.008, zc, [-PI / 2, 0, 0], () => { stroke(g, circ(0, 0, 0.7, 32), 0.05, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; stroke(g, [[Math.cos(a) * 0.2, Math.sin(a) * 0.2], [Math.cos(a) * (i % 2 ? 0.45 : 0.65), Math.sin(a) * (i % 2 ? 0.45 : 0.65)]], 0.05, 0); } for (const s of [-1, 1]) stroke(g, circ(0, s * (L / 2 - 1.3), 0.45, 20), 0.04, 0); });
      g.c(1);
      for (const s of [-1, 1]) { for (let z = zc - L / 2 + 0.6; z < zc + L / 2 - 0.3; z += 1.2) { g.m('dungeons_wood').bb(s * (W / 2 + 0.01), H / 2 - 0.03, z, 0.04, H - 0.2, 1.0, 0.01); } g.m('dungeons_wood'); for (let k = 1; k < 3; k++) { const z0 = zc + s * (L / 2 + (k - 1) * 0.36), z1 = z0 + s * 0.36; g.bmm(-0.8, 0, Math.min(z0, z1), 0.8, H - k * (H / 3), Math.max(z0, z1), 0.015, { skip: 'y' }); } }
    });
    // spectators on stepped benches either side
    for (const s of [-1, 1]) {
      const yaw = -s * PI / 2;
      for (let k = 0; k < 2; k++) {
        const x = s * (3.6 + k * 1.5), y = k * 0.4, len = L - 1.6;
        if (k) { R.floor(Math.min(x - 0.7, x + 0.7), zc - len / 2 - 0.2, Math.max(x - 0.7, x + 0.7), zc + len / 2 + 0.2, y, { th: y }); R.geo((g) => { g.m('dungeons_ashlar').bmm(x - 0.7, 0, zc - len / 2 - 0.2, x + 0.7, y, zc + len / 2 + 0.2, 0.03, { skip: 'y' }); }); for (const e of [-1, 1]) { R.ramp([x, 0, zc + e * (len / 2 + 1.0)], [x, y, zc + e * (len / 2 + 0.15)], 1.3); R.geo((g) => g.m('dungeons_trim').bmm(x - 0.65, 0, Math.min(zc + e * (len / 2 + 0.2), zc + e * (len / 2 + 0.6)), x + 0.65, y / 2, Math.max(zc + e * (len / 2 + 0.2), zc + e * (len / 2 + 0.6)), 0.02, { skip: 'y' })); } }
        for (const e of [-1, 1]) stoneBench(R, x, zc + e * (len / 4 + 0.1), len / 2 - 0.5, yaw, { y, n: 3 });
      }
    }
    // master's chair at the head
    R.at(0, 0, hd - 0.75, PI, () => { R.geo((g) => masterChair(g, 'velvet_red')); });
    R.solid(0, hd - 0.75, 0.7, 0.7, 1.5, 0, { walk: false });
    R.seat(0, hd - 0.75, PI, 'chair', { height: 0.52, teacher: true });
    R.spawn(2.3, zc + L / 2 - 0.5, -PI / 2, { teacher: true });
    // sparring dummies that rock when struck
    for (const s of [-1, 1]) {
      const x = s * 2.8, z = hd - 1.2, st = R.state('dum' + s, { k: 0 }), q = cue(R, x, 1.3, z);
      R.post(x, z, 0.35, 1.8, { walk: false });
      R.geo((g) => { g.m('dungeons_iron').lathe([[0.35, 0], [0.35, 0.06], [0.1, 0.12], [0.05, 0.3]], { x, z, seg: 10 }); });
      const hit = () => { st.k = 1; q.sound('knock', 0.8); q.burst('dust', [0.5, 0.4, 0.25], 0.6); };
      R.mover(x, 0.2, z, PI, (g) => {
        g.m('dungeons_iron').tube(curve(30, (t) => [Math.cos(t * 40) * 0.06, t * 0.4, Math.sin(t * 40) * 0.06]), 0.012, { seg: 3 });
        g.m('dungeons_wood').cyl(0, 0.4, 0, 0.04, 0.04, 1.2, 6); g.rod([-0.5, 1.15, 0], [0.5, 1.15, 0], 0.035, 0.035, 6);
        g.m('leather_brown').lathe([[0.16, 0.6], [0.2, 0.8], [0.25, 1.1], [0.2, 1.25], [0.06, 1.3]], { seg: 10, smooth: true });
        g.m('steel').c(0.6); for (const e of [-1, 1]) ell(g, e * 0.27, 1.2, 0, 0.13, 0.09, 0.13, 8);
        g.lathe([[0.13, 1.32], [0.15, 1.45], [0.13, 1.58], [0.05, 1.66], [0, 1.67]], { seg: 10 }); g.c(1).m('black').bx(-0.09, 1.48, 0.12, 0.09, 1.51, 0.152);
        g.in(0, 0.98, 0.235, [PI / 2, 0, 0], () => { g.m('paint').c(0.5, 0.45, 0.35).disc(0, 0, 0, 0.14, 14); g.c(0.4, 0.05, 0.04).disc(0, 0.004, 0, 0.09, 12); g.c(0.5, 0.45, 0.35).disc(0, 0.008, 0, 0.04, 8); });
        g.m('wool_red').c(1); g.in(-0.5, 1.15, 0.08, 0, () => g.prism([[-0.22, 0.25], [0.22, 0.25], [0.2, -0.1], [0, -0.35], [-0.2, -0.1]], 0, 0.04, { bevel: 0.01 }));
      }, (t, dt) => { st.k = Math.max(0, st.k - dt * 0.6); return { rx: Math.sin(t * 14) * 0.25 * st.k, rz: Math.sin(t * 1.3 + s) * 0.01 }; }, { key: 'dg_dummy', state: st, useY: 1.1, r: 0.6, kind: 'target', prompt: '击打假人 Strike the dummy', use: hit, actions: { hit, break: hit } });
    }
    for (const s of [-1, 1]) { brazier(R, s * 2.5, zc - L / 2 + 1.2, { light: 9, r: 11, s: 0.8 }); brazier(R, s * 1.4, hd - 0.8, { light: 9, r: 9, s: 0.85 }); }
    corona(R, 0, 3.3, zc - 2.4, { r: 0.9, n: 10, light: 12, range: 13 }); corona(R, 0, 3.3, zc + 2.8, { r: 0.9, n: 10, light: 12, range: 13 });
    // carved dais for the master's chair
    R.at(0, 0, hd, PI, () => { R.geo((g) => { g.m(R.style.trim); const p = opening('pointed', 2.0, 3.6, 8, 1.3); g.archMould(p, 'archivolt', 0.25, 0.15, 0); g.m('velvet_red').c(0.3).fill(p, 0.02); g.c(1); }); });
    // scoreboard
    R.at(-hw + 2.2, 0, hd, PI, () => { R.geo((g, r) => blackboard(g, r, 0, 1.5, 2.4, 1.2, 0.1, { tex: true })); R.prop('chest', 0, 0, 0.5, 0); R.movable('tome', 0.2, 0.55, 0.5, 1.2, { tint: TOMES[0] }); });
    R.at(hw - 2.2, 0, hd, PI, () => { R.prop('table', 0, 0, 0.7, 0); dcandles(R, -0.55, 0.78, 0.6, { light: 3 }); R.prop('trophy', 0.0, 0.78, 0.55, 0, { s: 1.3 }); R.prop('trophy_silver', 0.45, 0.78, 0.6, 0); R.breakable('urn', 0.8, 0.78, 0.5, 0, { s: 0.5 }); R.movable('book', -0.2, 0.78, 0.95, 0.5, { tint: TOMES[0] }); R.breakable('jug', -0.85, 0.78, 0.95, 0, { tint: [0.5, 0.4, 0.3] }); R.breakable('flask', 0.5, 0.78, 0.95, 0, { tint: BREWS[4], color: BREWS[4] }); R.geo((g) => banner(g, 0, 1.6, 0, 1.1, 1.8, mul(HOUSE[0][0], 0.7), HOUSE[0][1], 1)); });
    R.movable('stool', -hw + 1.2, 0, -hd + 1.2, 0.3); R.movable('chair', -hw + 2.0, 0, -hd + 0.9, 0.8); R.breakable('urn', hw - 1.0, 0, -hd + 1.0, 0, { s: 1.3 }); R.breakable('urn', hw - 1.8, 0, -hd + 0.7, 1);
    R.view([-1.6, 2.4, -hd + 1.0], [0.6, 1.2, hd], 72); R.view([-hw + 1.0, 2.8, hd - 2.5], [2, 0.8, -2], 72);
    R.node(2.4, 0);
  });
  let k = 0;
  for (const w of R.walls) { const b = [-w.len / 2, 0, w.len / 2]; for (let i = 0; i < b.length - 1; i++) for (const f of [0.3, 0.7]) { const u = lerp(b[i], b[i + 1], f); if (nearDoor(w, u, 1.6)) continue; if (w === F.front && Math.abs(u) > 3.5) continue; const [c, ch] = HOUSE[k % 4], top = Math.min(3.6, wallTop(R, w, u) - 0.3), kk = k++; w.at(u, () => R.geo((g) => banner(g, 0, top - 2.0, 0, 1.1, 2.0, mul(c, 0.7), mul(ch, 0.8), kk))); } }
  for (const w of sideWalls(F, R)) w.at(0, () => { R.solid(0, 0.2, 2.4, 0.4, 1.5); R.geo((g) => weaponRack(g)); });
  void rnd;
}
function weaponRack(g) {
  g.m('dungeons_wood'); for (const s of [-1, 1]) { g.bb(s * 1.1, 0.8, 0.2, 0.1, 1.6, 0.1, 0.01); g.bb(s * 1.1, 0.05, 0.2, 0.12, 0.1, 0.45, 0.01); } g.bb(0, 1.4, 0.2, 2.3, 0.1, 0.08, 0.01); g.bb(0, 0.3, 0.25, 2.3, 0.08, 0.2, 0.01);
  for (let i = 0; i < 7; i++) g.in(-0.85 + i * 0.28, 0.32, 0.3, [-0.08, 0, 0], () => { if (i % 3 === 2) { g.m('dungeons_woodtop').cyl(0, 0, 0, 0.02, 0.02, 1.7, 6); return; } g.m('steel').c(0.7).prism([[-0.03, 0.9], [0.03, 0.9], [0.025, 0.1], [0, 0], [-0.025, 0.1]], -0.006, 0.006); g.c(1).m('dungeons_brass').bb(0, 0.92, 0, 0.22, 0.03, 0.04, 0.005); g.m('leather_black').cyl(0, 0.93, 0, 0.018, 0.018, 0.18, 6); g.m('dungeons_brass').ball(0, 1.13, 0, 0.03, 6); });
}

// ====================================================================== Dungeon Two: cells
function cells({ R, rnd, F }) {
  F.run(() => {
    const { hw, hd } = F, d = 3.9, n = 4, z0 = -hd + 3.2, cw = (hd - z0) / n;
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      // wall frame on side s: local +x runs toward -z*s... for s=-1 (left wall) yaw=+PI/2 => local +x = -z
      const z = z0 + (i + 0.5) * cw, yaw = -s * PI / 2, first = s < 0 ? i === n - 1 : i === 0;
      R.at(s * hw, 0, z, yaw, () => cell(R, cw, d, { i: i + (s > 0 ? 10 : 0), h: 2.9, skip: first ? [] : [-1], open: (i === 1 && s < 0) || (i === 2 && s > 0), live: i === 1 || i === 2, kind: (i + (s > 0 ? 1 : 0)) % 3 }));
    }
    // gaoler's post by the door
    const gx = F.door[0] > 0 ? -hw + 2.2 : hw - 2.2;
    R.at(gx, 0, -hd + 1.5, 0, () => {
      R.prop('dg_table_s', 0, 0, 0, 0, { s: [0.8, 1, 0.9] });
      dcandles(R, -0.5, 0.86, 0, { light: 4 }); R.prop('book_open', 0.1, 0.86, 0, 0.2); R.prop('tankard', 0.55, 0.86, 0.1, 0); R.prop('bread', 0.5, 0.86, -0.2, 1);
      R.prop('dg_stool', 0.1, 0, -0.9, 0, { seatOpts: { staff: true } });
      R.movable('book', -0.4, 0.86, 0.3, 1, { tint: TOMES[2] });
    });
    R.at(gx, 0, -hd, 0, () => R.geo((g) => { g.m('dungeons_wood').bb(0, 1.9, 0.04, 1.4, 0.5, 0.06, 0.01); g.m('dungeons_rust'); for (let i = 0; i < 5; i++) { const x = -0.5 + i * 0.25; ring(g, x, 1.9, 0.1, 0.07, 0.01, 10, 3); for (let k = 0; k < 3; k++) { g.bx(x - 0.04 + k * 0.035, 1.62 - (k % 2) * 0.04, 0.1, x - 0.025 + k * 0.035, 1.84, 0.115); g.bx(x - 0.04 + k * 0.035, 1.63 - (k % 2) * 0.04, 0.1, x - 0.0 + k * 0.035, 1.67 - (k % 2) * 0.04, 0.115); } } }));
    const ox = -gx * 0.9;
    R.prop('barrel', ox, 0, -hd + 0.6, 0); R.prop('crate', ox + 0.9 * Math.sign(gx), 0, -hd + 0.6, 0.2); R.prop('bucket', ox, 0, -hd + 1.4, 0);
    // interrogation: a winch and hanging cage mid-way, brazier
    brazier(R, -1.3, hd - 1.3, { light: 10, r: 11, s: 0.9 });
    // the rack
    R.at(1.0, 0, hd - 2.4, 0.15, () => {
      R.solid(0, 0, 1.1, 2.3, 0.9, 0, { walk: false });
      R.geo((g) => {
        g.m('dungeons_wood'); for (const s of [-1, 1]) { g.bb(s * 0.45, 0.75, 0, 0.12, 0.16, 2.3, 0.02); for (const e of [-1, 1]) g.bb(s * 0.45, 0.4, e * 0.9, 0.14, 0.8, 0.14, 0.02); g.bb(s * 0.45, 0.25, 0, 0.08, 0.08, 1.8, 0.01); }
        for (let i = 0; i < 6; i++) { g.jit(0.3); g.bb(0, 0.8, -0.6 + i * 0.24, 0.8, 0.05, 0.2, 0.01); } g.c(1);
        for (const e of [-1, 1]) g.rod([-0.6, 0.9, e * 1.0], [0.6, 0.9, e * 1.0], 0.08, 0.08, 8);
        for (let i = 0; i < 4; i++) { const a = i * PI / 4; g.rod([0.62, 0.9 + Math.cos(a) * 0.4, 1.0 + Math.sin(a) * 0.4], [0.62, 0.9 - Math.cos(a) * 0.4, 1.0 - Math.sin(a) * 0.4], 0.02, 0.02, 5); }
        g.m('dungeons_rust'); for (const s of [-1, 1]) for (const e of [-1, 1]) chain(g, [s * 0.2, 0.95, e * 0.95], [s * 0.22, 0.85, e * 0.5], 0.08);
      });
    });
    R.at(0, 0, hd, PI, () => R.geo((g) => {
      shackles(g, -1.6, 2.3, 0.4, 0.9); shackles(g, 1.6, 2.3, 0.4, 0.9);
      const p = shift(opening('round', 1.4, 1.6, 6), 0, 2.6); g.m('dungeons_moon').c(0.08, 0.13, 0.2).fill(p, 0.02); g.c(1).m(R.style.trim).archMould(p, 'archivoltS', 0.18, 0.1, 0); bars(g, p, 0.06, { pitch: 0.2, rails: [3.3] });
      R.fx.shaft([0, 3.4, 0.1], [0.6, 0, 0], [0, 0.7, 0], [0, -3.2, 5], { kind: 'beam', color: [0.5, 0.7, 1], a: 0.8, minK: 1, layers: 5, spread: 1.8 });
    }));
    R.light(0, 3.0, hd - 1.6, { i: 14, r: 8, color: COLD, mode: 'always', dir: [0, -0.7, -0.7], angle: 38, keepR: true, flicker: 0, vol: 0.6 });
    hangLantern(R, 0, 3.0, z0 + cw * 1.2, { light: 8, r: 10 });
    R.geo((g, r) => { floorGrate(g, 0, 1.5, 0.9, 0.9); g.m('dungeons_slate').c(0.5).hrect(-0.12, z0, 0.12, hd - 4, 0.004); g.c(1); for (let i = 0; i < 4; i++) { const x = (i % 2 ? 1 : -1) * 1.2, z = z0 + 1 + i * 2.6, top = R.ceilAt(...F.toW(x, z)); hangChain(g, x, z, top, Math.min(1.4, top - 2.4)); } void r; });
    // dim light inside two cells
    R.light(-hw + 1.8, 2.2, z0 + cw * 1.5, { i: 2.5, r: 5, color: COLD, mode: 'always', flicker: 0.05 });
    R.light(hw - 1.8, 2.2, z0 + cw * 2.5, { i: 2.5, r: 5, color: [1, 0.6, 0.3], mode: 'always', flicker: 0.1 });
    R.view([0.7, 1.8, -hd + 2.0], [-0.5, 1.5, hd], 74); R.view([-1.4, 1.9, hd - 3.4], [2, 1.2, -3], 74);
    R.node(0, 0);
  });
  void rnd;
}

// ====================================================================== Dungeon Three: anatomy & dark creatures theatre
function theatre({ R, rnd, F }) {
  F.run(() => {
    const { hw, hd } = F, cz = 0.6;
    // central examination slab
    R.solid(0, cz, 1.3, 2.5, 1.0, 0, { walk: false });
    R.geo((g) => g.in(0, 0, cz, 0, () => {
      g.m('dungeons_trim'); g.bmm(-0.6, 0, -1.1, 0.6, 0.15, 1.1, 0.03); for (const s of [-1, 1]) g.bmm(-0.35, 0.15, s * 0.7 - 0.15, 0.35, 0.8, s * 0.7 + 0.15, 0.03);
      g.m('dungeons_trim').c(0.9).bmm(-0.65, 0.8, -1.25, 0.65, 0.95, 1.25, 0.03); g.c(1);
      // laid-out skeleton of something large and winged
      g.in(0, 0.95, 0, 0, () => {
        g.m('bone').c(0.6);
        for (let i = 0; i < 16; i++) g.ball(Math.sin(i * 0.4) * 0.05, 0.04, -0.6 + i * 0.1, 0.045 - i * 0.0015, 6, 0.8);
        for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.tube(curve(6, (t) => [s * Math.sin(t * 2.6) * (0.2 + 0.05 * Math.sin(i)), 0.04 + Math.sin(t * PI) * 0.16, -0.45 + i * 0.09 + t * 0.05]), 0.012, { seg: 4 });
        for (const s of [-1, 1]) { limb(g, [[s * 0.15, 0.05, -0.5], [s * 0.5, 0.08, -0.7], [s * 0.55, 0.05, -0.1]], 0.02, 0.015, 5, 1); for (let k = 0; k < 3; k++) limb(g, [[s * 0.55, 0.05, -0.1], [s * (0.6 - k * 0.1), 0.03, 0.5 + k * 0.15]], 0.012, 0.005, 4, 1); limb(g, [[s * 0.1, 0.05, 0.3], [s * 0.3, 0.1, 0.55], [s * 0.25, 0.04, 0.9]], 0.025, 0.015, 5, 1); }
        ell(g, 0, 0.1, -0.85, 0.12, 0.1, 0.16, 10); ell(g, 0, 0.07, -1.05, 0.07, 0.05, 0.14, 8); g.c(1).m('black'); for (const s of [-1, 1]) g.ball(s * 0.09, 0.13, -0.9, 0.04, 6);
      });
      g.m('steel'); for (let i = 0; i < 5; i++) g.bx(0.42 + (i % 2) * 0.02, 0.95, 0.7 + i * 0.08, 0.58, 0.96, 0.715 + i * 0.08);
    }));
    // tiered semicircle of benches behind the slab (toward the door side), open at the front
    // continuous curved tiers in two wings, split by a central gangway
    const tiers = [[2.7, 0, 4], [3.6, 0.4, 5], [4.5, 0.8, 4]];
    const A0 = 0.2, A1 = 1.75;
    for (const s of [-1, 1]) {
      const th0 = PI + (s > 0 ? A0 : -A1), th1 = PI + (s > 0 ? A1 : -A0);
      tiers.forEach(([r, y, n], k) => {
        const a0 = s > 0 ? th0 + k * -0.03 : th0 + 0.1 * k, a1 = s > 0 ? th1 - 0.1 * k : th1 + 0.03 * k;
        const arc = { z: cz, seg: 14, arc: a1 - a0, phase: a0 - PI / 2 };
        R.geo((g) => {
          g.m('dungeons_ashlar').c(0.85);
          if (y) g.lathe([[r - 0.45, 0], [r - 0.45, y], [r + 0.45, y], [r + 0.45, 0]].map((p, i, A) => A[A.length - 1 - i]), arc);
          g.c(1).m('dungeons_trim');
          if (y) g.lathe([[r - 0.41, y + 0.01], [r - 0.48, y + 0.01], [r - 0.48, y - 0.07]].reverse(), arc);
          g.c(0.8).lathe([[r - 0.2, y], [r - 0.2, y + 0.38], [r + 0.2, y + 0.38], [r + 0.2, y]].reverse(), arc);
          g.c(0.8).m('dungeons_wood').lathe([[r - 0.25, y + 0.38], [r - 0.25, y + 0.46], [r + 0.25, y + 0.46], [r + 0.25, y + 0.38], [r - 0.25, y + 0.38]].reverse(), arc);
          g.m('dungeons_ashlar').c(0.8);
          for (const [a, e] of [[a0, -1], [a1, 1]]) g.in(0, 0, cz, a, () => g.in(0, 0, 0, e * PI / 2, () => { const X = (v) => -e * v; const q = (r0, r1, y0, y1) => g.vrect(Math.min(X(r0), X(r1)), y0, Math.max(X(r0), X(r1)), y1, 0); if (y) q(r - 0.45, r + 0.45, 0, y); q(r - 0.22, r + 0.22, y, y + 0.44); }));
          g.c(1);
          if (k === 2) { // balustrade behind the top tier
            g.m('dungeons_wood'); const rb = r + 0.4;
            g.lathe([[rb + 0.05, y + 0.9], [rb + 0.05, y + 0.98], [rb - 0.05, y + 0.98], [rb - 0.05, y + 0.9], [rb + 0.05, y + 0.9]], arc);
            for (let i = 0; i <= 16; i++) { const a = lerp(a0, a1, i / 16), big = i % 4 === 0; g.cyl(Math.sin(a) * rb, y, cz + Math.cos(a) * rb, big ? 0.05 : 0.02, big ? 0.05 : 0.02, 0.92, big ? 6 : 4, 0); if (big) g.ball(Math.sin(a) * rb, y + 1.03, cz + Math.cos(a) * rb, 0.06, 6); }
          }
        });
        const m = 5;
        for (let i = 0; i < m; i++) { const a = lerp(a0, a1, (i + 0.5) / m), len = ((a1 - a0) * r) / m + 0.1; R.at(Math.sin(a) * r, 0, cz + Math.cos(a) * r, a + PI, () => { if (y) R.floor(-len / 2, -0.45, len / 2, 0.45, y, { th: y }); R.solid(0, 0, len, 0.45, 0.46, 0, { y }); }); }
        for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n); R.seat(Math.sin(a) * r, cz + Math.cos(a) * r, a + PI, 'bench', { height: 0.46, y }); }
      });
    }
    // lecturer
    teacherDesk(R, -2.8, 0, hd - 2.0, { cloth: 'velvet_blue' });
    R.at(-3.0, 0, hd, PI, () => R.geo((g, r) => blackboard(g, r, 0, 1.4, 3.6, 1.7, 0.1, { kinds: [1] })));
    // caged specimens and tanks at the front right
    specimenTank(R, 2.6, hd - 1.3, { kind: 'squid', color: [0.3, 0.6, 0.55], r: 0.45, h: 1.6, light: 4 });
    specimenTank(R, 4.3, hd - 1.5, { kind: 'toad', color: [0.6, 0.6, 0.25], r: 0.36, h: 1.2, light: false });
    specimenTank(R, hw - 2.0, hd - 3.2, { kind: 'eel', color: [0.7, 0.35, 0.2], r: 0.36, h: 1.4, light: 3 });
    // suspended skeleton
    R.geo((g) => g.in(0.3, 3.5, cz - 2.6, 0, () => { const S = beastSkeleton(g, 6.5, 0); g.m('dungeons_iron'); for (const t of [0.2, 0.6]) { const p = S(t), w = F.toW(0.3 + p[0] * 0.7, cz - 2.6 + p[2] * 0.7); hangRod(g, p[0], p[1], p[2], (R.ceilAt(w[0], w[1]) - 3.5) / 0.7 + 0.1, 0.5); } }, 0.7));
    R.light(0, 2.9, cz, { i: 12, r: 7, keepR: true, color: [0.85, 0.9, 1.0], dir: [0, -1, 0], angle: 45, flicker: 0.02, vol: 0.5, mode: 'always' });
    R.geo((g) => { g.m('dungeons_iron').lathe([[0.6, 3.0], [0.62, 3.06], [0.2, 3.36], [0.05, 3.4]], { z: cz, seg: 16 }); g.lathe([[0.58, 3.0], [0.2, 3.32]], { z: cz, seg: 16, inward: true }); hangRod(g, 0, 3.38, cz, R.ceilAt(...F.toW(0, cz)) + 0.1, 0.4); g.m('glow').c(0.8, 0.85, 1).ball(0, 3.1, cz, 0.13, 10); g.c(1); });
    R.view([2.4, 2.3, hd - 3.0], [-1.0, 1.3, -1.5], 74); R.view([0.3, 2.9, -hd + 1.6], [-0.2, 1.0, cz + 2], 74);
    R.node(1.8, cz + 1.5);
  });
  const mark = (x, z, half) => { const p = F.toW(x, z); for (const w of R.walls) { const q = w.pt(uOf(w, p[0], p[1])); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) { const u = uOf(w, p[0], p[1]); w.used.push([u - half, u + half]); } } };
  mark(-3.0, F.hd, 2.2); mark(3.5, F.hd, 2.0);
  for (const s of [-1, 1]) {
    mark(s * F.hw, -1.0, 3.8);
    // anatomical charts above the tiers
    R.at(s * F.hw, 0, -1.0, -s * PI / 2, () => R.geo((g) => { for (const x of [-1.7, 1.7]) { g.m('dungeons_blackwood').bb(x, 2.5, 0.03, 1.4, 1.1, 0.05, 0.01); g.m('chart').c(0.5, 0.46, 0.4).fitV(x - 0.63, 2.02, x + 0.63, 2.98, 0.06); g.c(1); } }));
  }
  alongWalls(R, sideWalls(F, R), (w, i) => jarPress(R, -w / 2, w / 2, { h: 2.7, d: 0.36, fine: 0.45, brk: 0.2, budget: { n: 3 }, glow: 0.15, texAbove: 1.8, key: 't' + i, mat: 'dungeons_blackwood' }), { d: 0.5, max: 5, min: 1.8, cap: 3.2, margin: 0.2 });
  wallTorches(R, 4, { light: 8, r: 11, y: 2.2 });
  F.run(() => { for (const s of [-1, 1]) R.at(s * F.hw, 0, -1.0, -s * PI / 2, () => dtorch(R, 0, 2.3, 0, 0, { light: 5, r: 9 })); });
  void rnd;
}

// ====================================================================== Dungeon Four: ossuary (irregular plan)
function ossuary({ R, rnd }) {
  const cx = 3.6, cz = R.cz;
  // our own vault over the clear eastern rectangle; coved stone elsewhere
  const X = [-2.6, 1.75, 6.1, R.x1], Z = [R.z0, R.z0 + R.dp / 3, R.z0 + (2 * R.dp) / 3, R.z1];
  const V = vaultGrid(X, Z, 3.0, 1.95, 0.2);
  R.ceilAt = (x, z) => (x > X[0] ? V.at(x, z) : R.h - 0.1);
  for (let i = 1; i < 3; i++) for (let j = 1; j < 3; j++) R.post(X[i], Z[j], 0.45, 3, { force: true });
  R.geo((g) => {
    g.m(R.style.ceil).c(0.8); for (const p of R.S.pieces) g.hfill(p.map((q) => R.F.l(q[0], q[1])), R.h - 0.02, false); g.c(1);
    buildVault(g, V, { rw: 0.24, aw: 0.5, ad: 0.3, n: 6, web: 'dungeons_vault' });
    // close the open western edge of the vault with a spandrel wall
    g.m(R.style.wall);
    for (let j = 0; j < 3; j++) for (let k = 0; k < 10; k++) { const a = lerp(Z[j], Z[j + 1], k / 10), b = lerp(Z[j], Z[j + 1], (k + 1) / 10), ya = V.edge(k / 5 - 1), yb = V.edge((k + 1) / 5 - 1); for (const s of [-1, 1]) g.face([X[0] + s * 0.25, ya, a], [X[0] + s * 0.25, yb, b], [X[0] + s * 0.25, R.h, b], [X[0] + s * 0.25, R.h, a], [s, 0, 0]); }
    for (let j = 0; j < 3; j++) { g.m(R.style.trim).rib(curve(14, (t) => [X[0], V.edge(t * 2 - 1) + 0.05, lerp(Z[j], Z[j + 1], t)]), 0.6, 0.3, 'beam'); }
    for (let i = 0; i < 3; i++) for (let j = 1; j < 3; j++) pier(g, X[i], Z[j], 0.32, V.ys, { cap: 0.45, leaves: false, seg: 14 });
    for (let i = 0; i < 3; i++) { g.in(X[i], 0, R.z0, 0, () => respond(g, 0, 0.6, 0.4, V.ys)); g.in(X[i], 0, R.z1, PI, () => respond(g, 0, 0.6, 0.4, V.ys)); }
    for (let j = 1; j < 3; j++) g.in(R.x1, 0, Z[j], -PI / 2, () => respond(g, 0, 0.6, 0.4, V.ys));
    // beams over the irregular western part
    g.m(R.style.trim); for (const z of [-5.5, 6]) g.bmm(R.x0, R.h - 0.4, z - 0.2, X[0], R.h, z + 0.2, 0.03);
  });
  for (let j = 1; j < 3; j++) R.post(X[0], Z[j], 0.45, 3, { force: true });

  // bone walls in each bay
  for (let i = 0; i < 3; i++) { const xm = (X[i] + X[i + 1]) / 2, w = (X[i + 1] - X[i]) / 2 - 0.5; R.at(xm, 0, R.z0, 0, () => ossuaryWall(R, -w, w, 2.5, { fine: i === 1 })); R.at(xm, 0, R.z1, PI, () => ossuaryWall(R, -w, w, 2.5)); }
  for (const j of [0, 2]) { const zm = (Z[j] + Z[j + 1]) / 2, w = (Z[j + 1] - Z[j]) / 2 - 0.5; R.at(R.x1, 0, zm, -PI / 2, () => ossuaryWall(R, -w, w, 2.5, { fine: true })); }
  // altar of bones on the east wall
  R.at(R.x1, 0, cz, -PI / 2, () => {
    R.solid(0, 0.7, 3.2, 1.4, 1.2, 0, { walk: false });
    R.geo((g) => {
      arcade(g, -2.1, 2.1, (x) => V.alongZ(cz + x) + 0.2, 0.5, [{ x: 0, w: 2.8, y0: 1.1, h: 3.0, shape: 'round', rise: 1.4 }], { wall: R.style.wall, trim: R.style.trim, back: 'black', mw: 0.25 });
      g.m(R.style.trim).bmm(-1.5, 0, 0.3, 1.5, 1.0, 1.3, 0.04, { skip: 'y' }); g.bmm(-1.65, 1.0, 0.3, 1.65, 1.12, 1.42, 0.03);
      g.m('dungeons_carve').vrect(-1.3, 0.15, 1.3, 0.9, 1.305);
      // great skull wheel
      g.in(0, 2.6, 0.2, 0, () => { g.m('dungeons_oldbone'); ring(g, 0, 0, 0, 0.9, 0.05, 28, 5); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.rod([0, 0, 0], [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0], 0.035, 0.03, 5); } });
    });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; R.prop('dg_skull_lo', Math.cos(a) * 0.9, 2.5 + Math.sin(a) * 0.9, 0.3, 0, { s: 1.3 }); }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 7 - r * 2; i++) R.prop(r === 3 ? 'dg_skull' : 'dg_skull_lo', (i - (6 - r * 2) / 2) * 0.24, 1.12 + r * 0.2, 0.75, 0, { s: 1.35 });
    const st = R.state('oracle', { k: 0, on: false }), q = cue(R, 0, 2.6, 0.5);
    const eyes = [-1, 1].map((s) => { const e = R.sprite('orb', s * 0.085, 2.6 + 0.02, 0.62, 0.07, 0.07, { color: [0.4, 1, 0.6], i: 2, always: true }); e.on = st.on ? 1 : 0; return e; });
    const L = R.light(0, 2.4, 1.6, { i: 6, r: 8, color: [0.4, 0.9, 0.6], mode: 'always', flicker: 0.2 }); L.on = st.on ? 1 : 0.25;
    R.mover(0, 2.3, 0.4, 0, (g) => g.in(0, 0, 0, 0, () => skullGeo(g, false, 'bone'), 3), (t, dt) => { st.k = Math.max(0, st.k - dt * 0.4); return { y: st.on ? 0.05 + Math.sin(t * 2) * 0.04 : 0, ry: Math.sin(t * 0.8) * (st.on ? 0.4 : 0), rz: Math.sin(t * 30) * 0.05 * st.k }; }, { state: st, useY: 0.3, r: 0.7, prompt: '唤醒骸骨 Wake the bones', use: (m, c, W) => { st.on = !st.on; st.k = 1; for (const e of eyes) setSprite(W, e, st.on); L.on = st.on ? 1 : 0.25; q.sound(st.on ? 'ghost' : 'knock', 0.7); if (st.on) q.puff([0.4, 0.9, 0.6], 10, 0.8); } });
    for (const s of [-1, 1]) { dcandles(R, s * 1.25, 1.12, 1.0, { light: s > 0 ? 5 : 0, r: 7, n: 5, s: 1.3 }); dcandles(R, s * 1.9, 0, 1.6, { n: 4, s: 1.5 }); }
    R.breakable('urn', -1.3, 0, 2.3, 0, { s: 1.2, tint: [0.4, 0.4, 0.38] }); R.breakable('urn', 1.4, 0, 2.4, 1, { s: 1.0, tint: [0.4, 0.4, 0.38] });
  });
  boneChandelier(R, (X[1] + X[2]) / 2, 3.0, cz, { r: 0.9, light: 10, range: 12 });
  for (const z of [(Z[0] + Z[1]) / 2, (Z[2] + Z[3]) / 2]) dcandles(R, (X[1] + X[2]) / 2 - 1.9, 0, z + 0.6, { s: 1.5, n: 5, light: 3, r: 7 });
  tomb(R, (X[1] + X[2]) / 2, (Z[0] + Z[1]) / 2 + 0.2, PI / 2, { kind: 2, live: 'oss', glow: [0.4, 0.9, 0.6] });
  tomb(R, (X[1] + X[2]) / 2, (Z[2] + Z[3]) / 2 - 0.2, PI / 2, { kind: 1 });
  skullPile(R, (X[2] + X[3]) / 2 + 0.6, Z[0] + 1.6, 0.9); skullPile(R, (X[2] + X[3]) / 2 + 0.6, Z[3] - 1.6, 0.9);
  skullPile(R, -0.6, Z[0] + 1.5, 0.8);
  for (const [x, z] of [[X[1], Z[1]], [X[2], Z[2]], [X[1], Z[2]], [X[2], Z[1]]]) dcandles(R, x + 0.75, 0, z + (z < cz ? 0.5 : -0.5), { s: 1.4, n: 4 });
  // western antechamber around the stair drum
  const W0 = R.x0;
  R.at(-6.6, 0, R.z0, 0, () => ossuaryWall(R, -2.8, 2.8, 2.5));
  R.at(-6.4, 0, R.z1, PI, () => ossuaryWall(R, -2.6, 2.6, 2.5));
  skullPile(R, W0 + 1.6, R.z0 + 1.8, 0.9); skullPile(R, -5.5, -4.6, 0.7);
  for (let i = 0; i < 6; i++) { const x = lerp(W0 + 1, -3.5, rnd()), z = lerp(R.z0 + 1, -3.8, rnd()); if (R.inside(x, z) > 0.8) R.prop('dg_bones', x, 0, z, rnd() * 6); }
  hangLantern(R, -6.5, 3.0, -5.2, { light: 6, r: 8, top: R.h });
  dtorch(R, -9.6, 2.2, R.z1, PI, { light: 8 }); dtorch(R, W0, 2.2, 2.2, PI / 2, { light: 6, r: 7 });
  dtorch(R, X[0] - 0.42, 2.1, Z[1], -PI / 2, { light: 6, r: 7, stain: false, glow: false });
  R.prop('chest', -6.4, 0, R.z1 - 1.0, PI); R.movable('skull', -6.4, 0.55, R.z1 - 1.0, 2.5);
  R.node(cx, cz);
  R.view([-2.2, 1.8, cz + 0.9], [R.x1, 1.9, cz - 0.2], 74); R.view([8.5, 2.0, R.z1 - 3.2], [0, 1.3, -3], 74);
}

// ====================================================================== Founders' Vault: crypt
function crypt({ R, rnd, F }) {
  const C = R.cell.ceil;
  // own piers on the vault grid (built-in columns disabled for control)
  const P = [];
  for (let i = 1; i < C.nx; i++) for (let j = 1; j < C.nz; j++) P.push([R.x0 + i * C.bx, R.z0 + j * C.bz]);
  for (const [x, z] of P) { R.post(x, z, 0.6, C.ys, { force: true }); R.geo((g) => pier(g, x, z, 0.45, C.ys, { cap: 0.6, mat: 'trim_dark' })); }
  const FIG = 'trim';
  F.run(() => {
    const { hw, hd } = F;
    // processional way
    R.geo((g) => { g.m('dungeons_slate').c(0.6); for (let z = -hd + 1; z < hd - 6.8; z += 1.6) for (const s of [-1, 1]) g.hrect(s > 0 ? 0.9 : -1.5, z, s > 0 ? 1.5 : -0.9, z + 1.5, 0.005); g.m('dungeons_floor').c(0.7); for (let z = -hd + 1; z < hd - 6.8; z += 1.6) { g.jit(0.3, 0.9); g.hrect(-0.8, z, 0.8, z + 1.5, 0.005); } g.c(1); });
    // sanctuary at the far end
    R.at(0, 0, hd, PI, () => {
      stoneDais(R, -5.4, 5.4, 0, 4.2, 0.54, { sx0: -1.8, sx1: 1.8, floor: 'flags_dark' });
      R.solid(0, 0.4, 10.8, 0.8, 4, 0, { shadow: false });
      const ops = [-3.9, -1.2, 1.2, 3.9].map((x) => ({ x, w: 1.6, y0: 1.1, h: 3.2, shape: 'round', rise: 0.8 }));
      R.geo((g) => {
        arcade(g, -5.4, 5.4, (x) => R.ceilAt(...F.toW(-x, hd - 0.8)) + 0.3, 0.8, ops, { wall: 'stone_big', tint: [0.7, 0.7, 0.7], trim: 'trim_dark', back: 'runestone', backTint: [0.5, 0.5, 0.5], voussoirs: 0.3, mould: false, mw: 0.2 });
        ops.forEach((op, i) => { g.m('trim').blk(op.x, 1.1, 0.42, 0.9, 0.3, 0.7, 0.03); g.in(op.x, 1.4, 0.42, 0, () => statue(g, FIG, i), 1.05); });
        g.m('gold').c(0.6); ops.forEach((op, i) => glyph(g, op.x, 0.8, 0.13, 0.81, [0, 6, 4, 5][i], 0.035)); g.c(1);
      });
      const HC = [[0.9, 0.3, 0.15], [0.95, 0.7, 0.2], [0.3, 0.5, 0.95], [0.25, 0.75, 0.4]];
      // the founders' reliquary: four flames to wake
      const st = R.state('relic', { on: false });
      R.at(0, 0.54, 2.8, 0, () => {
        R.post(0, 0, 0.8, 1.2, { walk: false });
        R.geo((g) => { g.m('trim'); g.lathe([[0.85, 0], [0.85, 0.15], [0.6, 0.25], [0.45, 0.4], [0.4, 0.8], [0.7, 0.95], [0.75, 1.1], [0.6, 1.12], [0.5, 1.0], [0, 1.0]], { seg: 8, flat: true }); g.m('gold').c(0.7).torus(0, 1.03, 0, 0.72, 0.03, 24, 4); g.c(1); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; g.m('dungeons_brass').lathe([[0.08, 1.0], [0.03, 1.1], [0.1, 1.2], [0, 1.18]], { x: Math.cos(a) * 0.35, z: Math.sin(a) * 0.35, seg: 8 }); } });
        const fl = HC.map((c, i) => { const a = (i / 4) * TAU + PI / 4; return ghostFlame(R, Math.cos(a) * 0.35, 1.22, Math.sin(a) * 0.35, 1.8, c); }).flat();
        for (const f of fl) f.on = st.on ? 1 : 0;
        const L = R.light(0, 2.2, 0, { i: 14, r: 12, color: [1, 0.8, 0.55], mode: 'always', flicker: 0.06, vol: 0.5 }); L.on = st.on ? 1 : 0.5;
        const q = cue(R, 0, 1.8, 0);
        R.mover(0, 1.75, 0, 0, (g) => { g.m('gold'); for (let i = 0; i < 3; i++) g.in(0, 0, 0, [i * 1.05, i * 0.7, 0], () => g.torus(0, 0, 0, 0.32 - i * 0.06, 0.015, 28, 4)); g.m('crystal').c(1, 0.8, 0.5).lathe([[0, -0.14], [0.08, 0], [0, 0.14]], { seg: 6, flat: true }); },
          (t, dt, m) => { const k = follow(m, st.on ? 1 : 0, dt, 0.8); m.a = (m.a || 0) + dt * (0.3 + k * 2); L.on = 0.5 + 0.5 * k; return { ry: m.a + t * 0.1, rx: Math.sin(t * 0.5) * 0.3 * k, y: Math.sin(t) * 0.05 + k * 0.3 }; },
          { state: st, useY: -0.3, r: 0.9, prompt: '唤醒创始者圣物 Awaken the founders\' relic', use: (m, c, W) => { st.on = !st.on; for (const f of fl) setSprite(W, f, st.on); q.sound(st.on ? 'magic_chime' : 'whoosh', 0.7); if (st.on) { q.burst('sparkle', [1, 0.8, 0.5], 1.5); q.sound('bell', 0.3); } } });
      });
      R.at(0, 0.54, 0, 0, () => { for (const s of [-1, 1]) brazier(R, s * 4.4, 3.3, { light: 10, r: 10 }); });
      R.light(0, 4.0, 3.8, { i: 14, r: 7, keepR: true, color: [1, 0.8, 0.6], dir: [0, -0.5, -0.85], angle: 55, flicker: 0.03, vol: 0.3 });
    });
    // tombs in the side bays
    const bz = hd * 2 / 4; let k = 0;
    for (const s of [-1, 1]) for (const z of [-bz / 2, bz / 2]) {
      const x = s * (hw * 2 / 3 - 0.45);
      tomb(R, x, z, 0, { kind: k % 3, mat: 'trim_dark', body: 'dungeons_carve', fig: 'trim', live: k === 1 ? 'f1' : null });
      for (const e of [-1, 1]) dcandles(R, x - s * 1.1, 0, z + e * 1.2, { s: 1.5, n: 4, light: e > 0 ? 3.5 : 0, r: 8 });
      k++;
    }
    for (const z of [-bz * 1.5, bz / 2]) corona(R, 0, 4.2, z, { r: 1.0, n: 10, light: 14, range: 13, mat: 'bronze', drop: 1.2 });
    R.view([0.6, 2.0, -hd + 1.2], [-0.2, 2.3, hd], 66); R.view([-hw + 1.8, 2.6, hd - 6.2], [3, 1.2, -hd * 0.5], 72);
    R.node(0, 0);
  });
  // arcosolia along the side walls
  alongWalls(R, sideWalls(F, R), (w, i, top, wl, u) => {
    if (F.toL(...wl.pt(u))[1] > F.hd / 2) return;
    const n = Math.max(1, Math.floor(w / 3.2)), ow = Math.min(2.6, w / n - 0.6), H = Math.min(3.6, top + 0.2);
    R.solid(0, 0.45, w, 0.9, 3, 0, { shadow: false });
    const ops = Array.from({ length: n }, (_, j) => ({ x: -w / 2 + ((j + 0.5) / n) * w, w: ow, y0: 0.7, h: Math.min(2.3, H - 1.1), shape: 'round', rise: Math.min(1.1, ow / 2) }));
    R.geo((g) => { arcade(g, -w / 2, w / 2, H, 0.9, ops, { wall: R.style.wall, tint: [0.7, 0.7, 0.7], trim: R.style.trim, back: 'dungeons_rubble', mw: 0.2 }); for (const op of ops) { g.m('carving').c(0.7).bx(op.x - ow / 2 + 0.1, 0.7, 0.1, op.x + ow / 2 - 0.1, 1.15, 0.8, 'y'); g.c(1).m('trim').bmm(op.x - ow / 2 + 0.05, 1.15, 0.08, op.x + ow / 2 - 0.05, 1.25, 0.85, 0.02); if (ow > 2.2) g.in(op.x, 1.25, 0.46, PI / 2, () => effigy(g, 'trim', i % 3), 0.85); } });
    for (const op of ops) { if (ow <= 2.2) R.breakable('urn', op.x, 1.25, 0.45, 0, { s: 0.9 }); dcandles(R, op.x + ow / 2 - 0.05, 0, 1.15, { s: 1.2, n: 3, interact: false }); }
  }, { max: 7, min: 3, d: 0.9, edge: 0.4 });
  alongWalls(R, [F.back], (w, i) => { R.solid(0, 0.5, 1.2, 1.0, 3); R.geo((g) => { g.m('trim').blk(0, 0, 0.55, 1.1, 0.9, 1.0, 0.04); g.blk(0, 0.9, 0.55, 1.2, 0.12, 1.1, 0.03); g.in(0, 1.02, 0.55, 0, () => statue(g, 'trim', i + 2)); }); }, { d: 1.1, cap: 1.4, min: 1.6, max: 8 });
  void rnd;
}

// ====================================================================== The Roomy Dungeon: a deathday party
function ghostHall({ R, rnd, F }) {
  const C = R.cell.ceil, BLUE = [0.35, 0.55, 1.0];
  const P = [];
  for (let i = 1; i < C.nx; i++) for (let j = 1; j < C.nz; j++) P.push([R.x0 + i * C.bx, R.z0 + j * C.bz]);
  for (const [x, z] of P) {
    R.post(x, z, 0.65, C.ys, { force: true });
    R.geo((g) => {
      pier(g, x, z, 0.48, C.ys, { cap: 0.7 });
      // black velvet swagged round the pier
      g.m('dungeons_velvet');
      g.surf(24, 3, (u, v) => { const a = u * TAU, r = 0.74 + 0.03 * Math.sin(a * 16); return [x + Math.cos(a) * r, C.ys - 0.72 - v * (0.7 + 0.5 * Math.abs(Math.sin(a * 2))), z + Math.sin(a) * r]; }, { wrap: true, twoSided: true });
      g.m('silver').c(0.5).torus(x, C.ys - 0.75, z, 0.74, 0.03, 20, 4); g.c(1);
    });
  }
  // drapes on every wall
  for (const w of R.walls) {
    const b = bays(R, w);
    w.at(0, () => R.geo((g, r) => {
      for (let i = 0; i < b.length - 1; i++) {
        const iv = cut([[b[i] + 0.5, b[i + 1] - 0.5]], w.doors.map((d) => [d.u0 - 1.2, d.u1 + 1.2]));
        for (const [a, e] of iv) {
          if (e - a < 1.5) continue;
          const top = C.ys + 0.6;
          g.m('dungeons_velvet').c(1); g.drape(a, e, 0.02, top, 0.22, { amp: 0.09, folds: Math.round((e - a) / 0.45), nv: 3, twoSided: false });
          g.m('dungeons_iron').rod([a, top, 0.22], [e, top, 0.22], 0.03, 0.03, 5);
          const n = Math.max(1, Math.round((e - a) / 2.4));
          g.m('velvet').c(0.03, 0.04, 0.09);
          for (let k = 0; k < n; k++) { const p = lerp(a, e, k / n), q = lerp(a, e, (k + 1) / n); g.surf(10, 4, (u, v) => [lerp(p, q, u), top + 0.1 - v * (0.25 + 0.75 * Math.sin(u * PI)), 0.36 + 0.06 * Math.sin(v * 9) * Math.sin(u * PI) + 0.05 * v], { facing: [0, 0, 1] }); g.m('silver').c(0.4).lathe([[0, -0.4], [0.06, -0.3], [0.03, -0.1], [0.05, 0]], { x: p, y: top - 0.1, z: 0.42, seg: 6 }); g.c(0.03, 0.04, 0.09).m('velvet'); }
          g.c(1);
        }
      }
      void r;
    }));
  }
  F.run(() => {
    const { hw, hd } = F;
    // the banquet of mouldering food down one side
    const banquet = (x, z, len, yaw, seed) => R.at(x, 0, z, yaw, () => {
      const r = R.sub('bq' + seed);
      R.solid(0, 0, len, 1.5, 1.0, 0, { walk: false });
      R.geo((g, q) => {
        g.m('cloth_black'); g.bmm(-len / 2, 0.86, -0.75, len / 2, 0.92, 0.75, 0.02); g.m('dungeons_velvet');
        for (const s of [0, 1, 2, 3]) g.in(0, 0, 0, (s * PI) / 2, () => { const L = s % 2 ? 1.5 : len, D = s % 2 ? len / 2 : 0.75; g.drape(-L / 2, L / 2, 0.05, 0.9, D, { amp: 0.025, folds: Math.round(L / 0.3), nv: 1, twoSided: false }); });
        // rotten fare on tarnished platters
        const rot = [[0.16, 0.2, 0.1], [0.22, 0.2, 0.14], [0.12, 0.16, 0.12], [0.25, 0.22, 0.2], [0.2, 0.14, 0.1]];
        for (let px = -len / 2 + 0.7; px < len / 2 - 0.5; px += 1.1 + q() * 0.4) {
          const k = q.int(0, 4), pz = (q() - 0.5) * 0.4;
          g.m('pewter').c(0.5).in(px, 0.92, pz, 0, () => g.lathe([[0, 0.01], [0.3, 0.01], [0.36, 0.04], [0.35, 0.045], [0, 0.02]], { seg: 14 }), [1.3, 1, 0.9]); g.c(1);
          g.m('dungeons_flesh').c(q.pick(rot));
          if (k === 0) { ell(g, px, 1.02, pz, 0.36, 0.09, 0.13, 10); g.prism([[px + 0.3, 1.02], [px + 0.48, 1.12], [px + 0.48, 0.93]], pz - 0.01, pz + 0.01); }
          else if (k === 1) { g.lathe([[0.25, 0], [0.26, 0.14], [0.2, 0.17], [0.16, 0.17], [0.16, 0.3], [0, 0.32]], { x: px, y: 0.94, z: pz, seg: 12, rmod: (u, v) => 1 + 0.08 * Math.sin(u * 30 + v * 6) }); }
          else if (k === 2) ell(g, px, 1.08, pz, 0.28, 0.17, 0.22, 10);
          else if (k === 3) for (let i = 0; i < 6; i++) ell(g, px + (q() - 0.5) * 0.5, 1.0 + (i > 3 ? 0.08 : 0), pz + (q() - 0.5) * 0.3, 0.1, 0.07, 0.09, 6);
          else { g.m('dungeons_oldbone'); for (let i = 0; i < 6; i++) g.tube(curve(5, (t) => [px - 0.2 + i * 0.08, 0.96 + Math.sin(t * PI) * 0.2, pz - 0.15 + t * 0.3]), 0.012, { seg: 3 }); }
          g.c(0.3, 0.38, 0.25); for (let i = 0; i < 3; i++) ell(g, px + (q() - 0.5) * 0.3, 1.1 + q() * 0.05, pz + (q() - 0.5) * 0.2, 0.07, 0.03, 0.06, 5);
          g.c(1);
        }
      });
      for (let px = -len / 2 + 0.4, i = 0; px < len / 2; px += 2.3, i++) { ghostCandles(R, px, 0.92, i % 2 ? 0.5 : -0.5, { light: i % 2 === 0 ? 5 : 0, r: 7, s: 1.2 }); R.prop('goblet', px + 0.5, 0.92, (r() - 0.5) * 1.0, 0); }
      for (let px = -len / 2 + 1.5; px < len / 2 - 1; px += 3) R.sprite('wisp', px, 1.1, 0, 0.4, 1.0, { color: [0.35, 0.5, 0.3], i: 0.1, always: true });
    });
    banquet(-hw + 4.6, 0.5, 13, PI / 2, 1);
    banquet(hw - 4.6, 3.0, 9, PI / 2, 2);

    // orchestra dais at the far end with self-playing saws
    R.at(0, 0, hd, PI, () => {
      stoneDais(R, -5.5, 5.5, 0.4, 4.4, 0.5, { sx0: -2, sx1: 2, mat: 'dungeons_trim' });
      R.geo((g) => { g.m('dungeons_velvet').hrect(-5.3, 0.5, 5.3, 4.0, 0.505); });
      const st = R.state('orch', { on: true, k: 0 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - 0.5) * 2.2, x = Math.sin(a) * 4.2, z = 3.6 - Math.cos(a) * 2.4 + 0.2;
        R.at(x, 0.5, z, -a * 0.8, () => {
          R.geo((g) => { g.m('dungeons_blackwood').in(0, 0, 0, 0, () => { g.bb(0, 0.45, 0, 0.45, 0.05, 0.42, 0.01); for (const p of [-1, 1]) for (const q of [-1, 1]) g.bx(p * 0.19 - 0.02, 0, q * 0.18 - 0.02, p * 0.19 + 0.02, q < 0 ? 1.1 : 0.45, q * 0.18 + 0.02); g.bb(0, 1.0, -0.18, 0.42, 0.16, 0.03, 0.01); }); g.m('dungeons_iron'); g.rod([0.1, 0, 0.75], [0.1, 1.1, 0.75], 0.012, 0.012, 4); for (let k = 0; k < 3; k++) g.rod([0.1, 0.25, 0.75], [0.1 + Math.cos(k * 2.1) * 0.25, 0, 0.75 + Math.sin(k * 2.1) * 0.25], 0.01, 0.01, 3); g.in(0.1, 1.15, 0.75, [0, PI, 0], () => g.in(0, 0, 0, [-0.6, 0, 0], () => { g.bb(0, 0, 0, 0.45, 0.32, 0.015, 0.003); g.m('paper').c(0.5).fitV(-0.2, -0.13, 0.2, 0.13, 0.012, 0.5); })); g.c(1); });
          R.mover(0, 1.05, 0.15, 0, (g) => { // musical saw and bow
            g.m('silver').c(0.7).surf(10, 1, (u, v) => [u * 0.7 - 0.35, (v - 0.5) * lerp(0.16, 0.05, u), Math.sin(u * PI * 1.5) * 0.12], { twoSided: true, facing: [0, 0, 1] });
            g.c(1).m('dungeons_wood').bb(-0.42, 0, 0, 0.14, 0.14, 0.03, 0.01); g.m('ebony').rod([0.05, -0.35, 0.16], [0.05, 0.35, -0.1], 0.006, 0.006, 4);
          }, (t) => (st.on ? { y: Math.sin(t * 1.5 + i) * 0.06, rz: Math.sin(t * 2.2 + i * 1.3) * 0.25, ry: Math.sin(t * 0.7 + i) * 0.3, x: Math.sin(t * 3 + i) * 0.05 } : { y: -0.5, rx: 1.4 }), { key: 'dg_saw' });
        });
      }
      const q = cue(R, 0, 1.8, 3.6);
      R.geo((g) => { g.m('dungeons_blackwood').lathe([[0.3, 0.5], [0.3, 0.56], [0.06, 0.65], [0.05, 1.6], [0.1, 1.65]], { z: 3.7, seg: 8 }); g.in(0, 1.7, 3.7, [-0.5, 0, 0], () => g.bb(0, 0, 0, 0.6, 0.04, 0.45, 0.01)); });
      R.post(0, 3.7, 0.3, 1.3, { y: 0.5 });
      R.mover(0.3, 2.0, 3.5, 0, (g) => { g.m('bone').rod([0, 0, 0], [0, 0.1, -0.4], 0.008, 0.003, 5); }, (t) => (st.on ? { rx: Math.sin(t * 4) * 0.5, rz: Math.sin(t * 2) * 0.6, x: Math.sin(t * 2) * 0.15 } : { y: -0.25 }), { state: st, useY: -0.3, r: 0.8, prompt: '指挥幽灵乐队 Conduct the ghost orchestra', use: () => { st.on = !st.on; q.sound(st.on ? 'ghost' : 'whoosh', 0.8); if (st.on) q.burst('sparkle', BLUE, 1.5); } });
      R.at(0, 0.5, 0, 0, () => { for (const s of [-1, 1]) brazier(R, s * 5.0, 3.9, { ghost: true, light: 12, r: 12 }); });
    });
    // tombstone-shaped cake
    R.at(hw - 5.2, 0, -hd + 6.2, -0.9, () => {
      R.post(0, 0, 0.9, 1.5, { walk: false });
      R.geo((g) => {
        g.m('dungeons_velvet').lathe([[0.95, 0.03], [0.85, 0.5], [0.85, 0.85], [0, 0.86]], { seg: 20, rmod: (u, v) => 1 + 0.04 * Math.sin(u * 80) * (1 - v) });
        g.m('matte').c(0.32, 0.33, 0.34); g.bmm(-0.6, 0.86, -0.3, 0.6, 1.0, 0.3, 0.03); g.prism(shift(archPts('round', 0.95, 1.15, 8), 0, 1.0), -0.14, 0.14, { bevel: 0.03 });
        g.c(0.12); for (let i = 0; i < 5; i++) stroke(g, [[-0.3 + (i % 2) * 0.08, 1.85 - i * 0.14], [0.3 - (i % 3) * 0.07, 1.85 - i * 0.14]], 0.035, 0.145); g.c(1);
        g.in(0, 1.98, 0.15, 0, () => skullGeo(g, false, 'dungeons_oldbone'), 0.7);
      });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; ghostCandles(R, Math.cos(a) * 0.68, 0.86, Math.sin(a) * 0.68 * (Math.abs(Math.sin(a)) < 0.5 ? 1 : 0.75), { s: 0.6, n: 2, light: i ? 0 : 5 }); }
    });
    // dance floor
    R.geo((g) => g.in(0, 0.006, 0, 0, () => {
      g.m('marble_dark').disc(0, 0, 0, 5.2, 48);
      g.in(0, 0.004, 0, [-PI / 2, 0, 0], () => { g.m('silver').c(0.5); for (const r of [5.0, 4.6, 2.2]) stroke(g, circ(0, 0, r, 64), 0.05, 0); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; stroke(g, [[Math.cos(a) * 2.2, Math.sin(a) * 2.2], [Math.cos(a) * 4.6, Math.sin(a) * 4.6]], 0.025, 0); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = a + (3 * TAU) / 8; stroke(g, [[Math.cos(a) * 2.2, Math.sin(a) * 2.2], [Math.cos(b) * 2.2, Math.sin(b) * 2.2]], 0.03, 0); } g.c(1); });
    }));
    // midnight chandelier and drifting candle ring
    corona(R, 0, 4.4, 0, { r: 2.0, n: 16, ghost: true, light: 40, range: 16, color: BLUE, halo: 0.12, drop: 1.4 });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, r = 3.4 + (i % 3) * 0.7, y = 3.0 + ((i * 0.618) % 1) * 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r; R.geo((g) => g.m('gloss').c(0.03).cyl(x, y - 0.35, z, 0.03, 0.028, 0.35, 6, 3).c(1)); ghostFlame(R, x, y, z, 1.3, BLUE); }
    for (const [x, z] of [[-hw * 0.66, -hd * 0.66], [hw * 0.66, hd * 0.66], [-hw * 0.66, hd * 0.66]]) corona(R, x, 4.2, z, { r: 1.0, n: 8, ghost: true, light: 12, range: 14, color: BLUE, drop: 0.8 });
    for (const s of [-1, 1]) brazier(R, s * 3.2 + F.door[0] * 0.5, -hd + 2.2, { ghost: true, light: 9, r: 10 });
    // will-o'-wisps
    for (let i = 0; i < 8; i++) R.sprite('orb', (rnd() - 0.5) * hw * 1.4, 1.5 + rnd() * 2.2, (rnd() - 0.2) * hd * 1.0, 0.12 + rnd() * 0.1, 0.2, { color: [0.5, 0.7, 1], i: 0.4, always: true });
    for (const [x, z] of [[-2.5, 1.5], [2.2, 2.8]]) R.sprite('wisp', x, 0.1, z, 0.7, 2.6, { color: [0.4, 0.55, 0.9], i: 0.08, always: true });
    // mourners' chairs in loose groups, and standing candelabra
    for (const [x, z, a] of [[-6.5, -8.2, 0.6], [6.8, -8.6, -0.6], [-7.2, 8.6, 2.4], [7.4, 9.2, -2.4]]) R.at(x, 0, z, a, () => {
      R.prop('table_round', 0, 0, 0, 0); ghostCandles(R, 0, 0.76, 0, { s: 0.8, n: 3, light: z < 0 ? 4 : 0, r: 8 });
      R.prop('goblet', 0.3, 0.76, 0.1, 0); R.breakable('vase', -0.28, 0.76, -0.1, 0, { s: 0.7, tint: [0.2, 0.22, 0.3] });
      for (const q of [1.6, 3.4, 4.9]) R.prop('chair_tall', Math.sin(q) * 1.0, 0, Math.cos(q) * 1.0, q + PI + (rnd() - 0.5) * 0.5, { tint: [0.04, 0.04, 0.07] });
    });
    for (const [x, z] of P) { const [lx, lz] = F.toL(x, z), ix = lx - Math.sign(lx) * 1.1, iz = lz - Math.sign(lz) * 0.4; R.post(ix, iz, 0.2, 1.7); R.geo((g) => { g.m('dungeons_iron').lathe([[0.22, 0], [0.2, 0.05], [0.04, 0.2], [0.025, 1.0], [0.05, 1.05], [0.025, 1.1], [0.025, 1.6], [0.2, 1.68], [0, 1.68]], { x: ix, z: iz, seg: 8 }); }); ghostCandles(R, ix, 1.68, iz, { n: 4, s: 1.1 }); }
    // a few seats for the living, well away from the food
    R.movable('tome', hw - 4.6, 0.92, -1.1, 0.4, { tint: [0.1, 0.1, 0.14] }); R.movable('chair', -3.6, 0, -9.5, 2.2);
    R.view([2.2, 2.2, -hd + 1.8], [-1.5, 2.4, hd * 0.6], 74); R.view([-hw + 7.5, 2.4, hd - 6.2], [4, 1.8, -4], 74); R.view([-hw + 7.6, 1.8, -5], [-hw + 4.4, 1.0, 2], 65);
  });
  R.nodes.forEach((n, i) => R.node(clamp(n.x, R.x0 + 7.5, R.x1 - 7.5), n.z, i));
}

// ====================================================================== registry
const cold = { min: 0.6, bounce: [0.006, 0.008, 0.01], base: [0.003, 0.005, 0.007], fill: [0.002, 0.005, 0.007], damp: 0.5, grime: 1, haze: 0.012, topFall: 0.4 };
const warm = { ...cold, bounce: [0.012, 0.009, 0.006], fill: [0.003, 0.003, 0.003] };
const st = (o) => ({ wall: 'dungeons_stone', trim: 'dungeons_trim', floor: 'dungeons_floor', ceil: 'dungeons_vault', ceiling: 'groin', shafts: false, plinth: false, columns: false, doorArch: 'round', ...o });
const def = (style, look, theme, o) => ({ style: st(style), look, reroute: true, fixtures: false, build: dress(theme, o) });

export const hallDefs = {
  dungeon_hall: def({ wall: 'stone_dark', ceiling: 'rib', nx: 3, nz: 3, rise: 2.6, pointed: 0.7, rw: 0.34, floor: 'dungeons_floor', floorTint: [0.8, 0.8, 0.85], ceilTint: [0.6, 0.65, 0.8] }, { ...cold, damp: 0.1, bounce: [0.008, 0.014, 0.03], base: [0.003, 0.005, 0.012], fill: [0.003, 0.006, 0.016], haze: 0.02 }, ghostHall, { mist: 0.18, mistCol: [0.25, 0.35, 0.6], responds: { w: 0.8, d: 0.5 } }),
  dungeon_classroom_1: def({ wall: 'dungeons_rubble_warm', trim: 'trim_dark', floor: 'flags_dark', ceil: 'stone_dark', ceiling: 'barrel', rise: 1.5, pointed: 0.1, bay: 4.4 }, warm, lab2, {}),
  dungeon_classroom_2: def({ wall: 'stone_big_dark', ceiling: 'barrel', rise: 1.6, pointed: 0.3, bay: 3.85, floor: 'flags_dark' }, warm, duelling, { responds: false }),
  dungeon_2: def({ wall: 'rubble_dark', trim: 'trim_dark', floor: 'dungeons_wetfloor', ceil: 'rubble_dark', ceiling: 'barrel', rise: 1.6, pointed: 0.1, bay: 3.05 }, { ...cold, damp: 1 }, cells, { puddles: 5, mist: 0.14 }),
  dungeon_3: def({ wall: 'dungeons_ashlar', ceiling: 'barrel', rise: 1.5, pointed: 0.3, bay: 3.85 }, cold, theatre, {}),
  dungeon_4: def({ wall: 'dungeons_rubble', ceiling: 'custom', floor: 'flags_dark' }, { ...warm, damp: 0.4 }, ossuary, { mist: 0.1 }),
  undercroft_vault: def({ wall: 'stone_big', tint: [0.7, 0.7, 0.7], trim: 'trim_dark', ceil: 'vault', ceilTint: [0.65, 0.65, 0.65], floor: 'flags_dark', ceiling: 'groin', nx: 4, nz: 3, rise: 2.4, pointed: 0.1, groinRibs: true, rw: 0.36 }, { ...warm, haze: 0.02 }, crypt, { mist: 0.1, responds: { w: 0.8, d: 0.5 } }),
};
void blindArcade; void bookRow; void v3; void archFn; void BRINES; void BOTTLES; void GHOST; void TORCH; void mul; void mix; void chain; void ring; void halfAt; void topAt; void put; void recolor; void workTable; void chalkAlchemy; void gargoyleHead; void gargoyle; void seatedSkeleton;
