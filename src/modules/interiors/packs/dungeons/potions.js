// The Potions Classroom: a broad vaulted nave between two arcaded aisles lined with specimen jars.
import { candelabra } from '../../lib.js';
import { PI, TAU, lerp, clamp, opening, shift, archPts, BREWS, BRINES, BOTTLES, TOMES, COLD, mul, mix, ell, ring, halfAt, topAt, stroke, circ, puddle, limb, curve, chain, deep } from './common.js';
import { JARS, TJARS, ISLAND } from './props.js';
import { dtorch, dcandles, corona, hangLantern, hangRod, brew, greatCauldron, jarRow, jarPress, jarTint, pier, respond, arcade, vaultGrid, buildVault, floorGrate, blackboard, glyph } from './dress.js';
import { gargoyleFountain, gargoyleHead, masterDesk, masterChair, specimenTank, alembic, storeCupboard, stoneDais, herbRack, beastSkeleton } from './pieces.js';

export const CLASS_H = 8;
const X0 = -10, X1 = 9.6, Z0 = -12, Z1 = 11.6, CX = -0.2;
const NAVE = 5.5;
const XS = [X0, CX - NAVE, CX + NAVE, X1];
const ZS = [Z0, -6.4, -0.4, 5.6, Z1];
const V = vaultGrid(XS, ZS, 4.5, 3.45, 0.4);

export const classroomDef = {
  style: { wall: 'dungeons_stone', trim: 'dungeons_trim', floor: 'dungeons_floor', ceil: 'dungeons_vault', ceiling: 'custom', ceilAt: V.at, plinth: false, shafts: false, cornice: false, doorArch: 'round' },
  look: { min: 0.7, bounce: [0.006, 0.014, 0.018], base: [0.003, 0.007, 0.009], fill: [0.004, 0.011, 0.013], damp: 0.5, grime: 1, haze: 0.012, topFall: 0.35 },
  reroute: true, fixtures: false,
  build: buildClassroom,
};

const GREEN = [0.16, 0.72, 0.24], AMBER = [0.95, 0.42, 0.06], TEAL = [0.08, 0.58, 0.55], BILE = [0.55, 0.68, 0.1], EMBER = [0.9, 0.2, 0.05], MOON = [0.2, 0.4, 0.9];
const TABLE_COLS = [[GREEN, BILE], [AMBER, EMBER], [TEAL, GREEN], [GREEN, TEAL], [BILE, GREEN], [TEAL, MOON]];
const AD = 0.6;
const WARMISH = [1.0, 0.72, 0.5];

/** One bay of arcaded specimen shelving in the current wall frame. */
function shelfBay(R, w, topFn, key, budget, o = {}) {
  const n = o.n || 2, gapW = 0.62, step = (w + 0.2) / n, ow = step - gapW;
  const ops = [];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 - 0.1 + step * (i + 0.5), rise = Math.min(1.2, ow * 0.6);
    let h = o.h || 4.3;
    // keep the arch head under the vault
    for (let k = 0; k < 20; k++) { const pts = opening('pointed', ow, h, 6, rise); if (pts.every((p) => 0.9 + p[1] < topFn(x + p[0]) - 0.45)) break; h -= 0.15; }
    ops.push({ x, w: ow, y0: 0.9, h, shape: 'pointed', rise });
  }
  const r2 = R.sub(key);
  R.solid(0, AD / 2 + 0.04, w, AD + 0.08, 3);
  const mk = (g) => arcade(g, -w / 2, w / 2, (x) => topFn(x) + 0.3, AD, ops, { mw: 0.18, md: 0.1, back: 'dungeons_blackwood', backTint: [1, 1, 1], seg: 8 });
  let built; if (R.dry) built = mk(R.g); else R.geo((g) => { built = mk(g); });
  for (const op of built) {
    const rows = []; for (let y = op.y0; y < op.y0 + op.h - 0.6; y += 0.5) rows.push(y);
    R.geo((g) => {
      g.m('dungeons_wood');
      for (const y of rows.slice(1)) { const hw = halfAt(op.loc, y - op.y0 - 0.04); g.bmm(op.x - hw, y - 0.045, 0.02, op.x + hw, y, AD - 0.1, 0.01); }
      const dw = op.w / 2;
      for (let i = 0; i < 2; i++) {
        const cx = op.x - op.w / 2 + (i + 0.5) * dw, sg = i ? 1 : -1;
        g.m('dungeons_wood').jit(0.2); g.bb(cx, 0.42, AD + 0.02, dw - 0.06, 0.62, 0.04, 0.012); g.c(0.7).bb(cx, 0.42, AD + 0.045, dw - 0.26, 0.42, 0.02, 0.01);
        g.c(1).m('dungeons_iron'); ring(g, cx - sg * (dw / 2 - 0.12), 0.5, AD + 0.07, 0.035, 0.008, 8, 3);
        for (const yy of [0.24, 0.6]) g.bb(cx + sg * (dw / 2 - 0.2), yy, AD + 0.06, 0.34, 0.04, 0.015, 0.004);
      }
    });
    rows.forEach((y, j) => {
      const hw = Math.min(halfAt(op.loc, y - op.y0 + 0.01), halfAt(op.loc, y - op.y0 + 0.4)) - 0.05; if (hw < 0.2) return;
      const eye = j < 3, row = r2.int(0, 3), off = r2() * 3;
      if (j >= 2) R.geo((g) => { g.m('jars').c(j > 4 ? 0.55 : 0.4).shelfRow(op.x - hw, op.x + hw, y, 0.42, j > 4 ? 0.22 : 0.08, row, off); g.c(1); });
      if (j >= 5) return;
      jarRow(R, r2, op.x - hw, op.x + hw, y, 0.35, 0.43, { fine: eye ? (o.fine ?? 0.55) : 0, brk: j < 2 ? 0.16 : 0, budget, glow: 0.14, gap: eye ? 0.04 : 0.4, s: 1.12 });
    });
  }
  return built;
}

/** Cold light falling from a barred vent. Wall frame, on the arcade face. */
function vent(R, x, y, o = {}) {
  const r = o.r || 0.45;
  R.at(x, 0, AD, 0, () => {
    R.geo((g) => {
      g.m('dungeons_trim'); ring(g, 0, y, 0.08, r + 0.08, 0.09, 28, 6); ring(g, 0, y, 0.04, r + 0.22, 0.05, 28, 5);
      g.in(0, y, 0.02, [PI / 2, 0, 0], () => { g.m('dungeons_moon').c(0.3, 0.45, 0.62).disc(0, 0, 0, r + 0.02, 24); g.c(1); });
      g.m('dungeons_iron'); for (let i = -3; i <= 3; i++) { const q = (i / 3.6) * r, h = Math.sqrt(r * r - q * q) + 0.03; g.bx(q - 0.018, y - h, 0.05, q + 0.018, y + h, 0.09); } g.bx(-r - 0.03, y - 0.022, 0.05, r + 0.03, y + 0.022, 0.1);
      R.fx.shaft([0, y, 0.1], [r, 0, 0], [0, r, 0], [0.8, -y + 0.3, o.run || 7], { kind: 'beam', color: [0.45, 0.75, 1.0], a: o.a ?? 1, minK: 1, layers: 6, spread: 2.2 });
    });
    R.glow(0, y, 0.15, 1.5, [0, 0, 1], COLD, 0.1, { always: true });
    R.glow(0.8, 0.02, o.run || 7, 2.4, [0, 1, 0], COLD, 0.06, { always: true });
    // the pool where the beam lands: a short-range light keeps the engine bounce down
    if (o.light) R.light(0.6, 3.0, 5.0, { i: o.light, r: 6, color: COLD, mode: 'always', flicker: 0, dir: [0.1, -0.75, 0.65], angle: 40, vol: 0.5, size: 0.8, keepR: true });
  });
}

const TOOLS = ['dg_scales', 'dg_mortar', 'dg_board', 'dg_vials', 'dg_retort', 'stand', 'dg_mortar', 'dg_scales', 'dg_board', 'dg_vials'];
function tool(R, rnd, name, x, y, z, yaw) {
  const tw = yaw + (rnd() - 0.5) * 0.6;
  if (name === 'stand') R.prop('dg_stand', x, y, z, yaw + (rnd() - 0.5) * 0.3, { s: 0.85 });
  else if (name === 'dg_vials' || name === 'dg_retort') R.prop(name, x, y, z, tw, { tint: rnd.pick(BREWS) });
  else R.prop(name, x, y, z, name === 'dg_mortar' ? rnd() * 6 : tw, { s: name === 'dg_board' ? 0.9 : 1.05 });
}

/** Shared brewing island for four, long axis along local x. */
function island(R, rnd, x, z, yaw, idx) {
  const [c1, c2] = TABLE_COLS[idx % TABLE_COLS.length], y = ISLAND.h;
  R.at(x, 0, z, yaw, () => {
    R.prop('dg_island', 0, 0, 0, 0);
    const pots = ['dg_pot', 'dg_pot_pewter', 'dg_pot', 'dg_pot_brass'];
    const n = 3;
    for (let k = 0; k < n; k++) {
      const px = (k - 1) * 0.82 + (rnd() - 0.5) * 0.08, pz = (k % 2 ? 0.06 : -0.06);
      const big = k === 1;
      brew(R, px, y + 0.005, pz, { color: big ? c1 : k ? c2 : c1, s: big ? 1.22 : 0.95 + rnd() * 0.12, pot: pots[(idx + k) % 4], stir: big || (idx + k) % 2 ? (k % 2 ? -1 : 1) : 0, light: big ? 5 : 0, r: 6, ly: 1.0, bubbles: big || idx % 2 === 0, steam: big, halo: big, fh: big ? 1.4 : 0.7 + rnd() * 0.4, fi: big ? 0.32 : 0.2 });
    }
    // a pair of end posts carrying a rail with hanging bundles over alternate islands
    if (idx === 2 || idx === 5) {
      R.geo((g) => {
        g.m('dungeons_iron');
        for (const s of [-1, 1]) { g.rod([s * 1.3, y, 0], [s * 1.3, y + 1.25, 0], 0.018, 0.016, 6); g.cyl(s * 1.3, y, 0, 0.06, 0.03, 0.06, 8); limb(g, [[s * 1.3, y + 0.95, 0], [s * 1.22, y + 1.15, 0], [s * 1.0, y + 1.22, 0]], 0.01, 0.01, 4, 3); g.ball(s * 1.3, y + 1.28, 0, 0.03, 6); }
        g.rod([-1.3, y + 1.22, 0], [1.3, y + 1.22, 0], 0.014, 0.014, 5);
        for (let i = 0; i < 4; i++) { const hx = -0.95 + i * 0.63; if (i === 1 || i === 2) { g.m('dungeons_copper'); g.rod([hx, y + 1.22, 0], [hx, y + 0.95, 0], 0.006, 0.006, 4); g.lathe([[0, y + 0.88], [0.04, y + 0.9], [0.05, y + 0.95], [0, y + 0.92]], { x: hx, seg: 8 }); g.m('dungeons_iron'); } }
      });
      for (const hx of [-1.05, -0.8, 0.95]) R.prop('dg_herbs', hx, y + 1.22, 0, rnd() * 6, { s: 0.6 + rnd() * 0.2, tint: rnd.pick([[0.35, 0.4, 0.2], [0.5, 0.42, 0.25], [0.42, 0.28, 0.18]]) });
    }
    let q = 0;
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const px = e * 0.68, face = s < 0 ? 0 : PI; // facing the table centre
      const sx = px + (rnd() - 0.5) * 0.15, sz = s * (1.13 + rnd() * 0.1);
      R.prop('dg_stool', sx, 0, sz, rnd() * 3, { seat: false });
      R.seat(sx, sz, face, 'stool', { height: 0.52 });
      if (!R.dry) R.fx.blob(sx, 0, sz, 0.3, 0.45);
      const zz = s * 0.55, side = rnd.sign();
      tool(R, rnd, TOOLS[(idx * 4 + q * 3 + idx) % TOOLS.length], px + side * 0.3, y, zz, face);
      const f = rnd(), ox = px - side * 0.22;
      if (f < 0.25) R.prop('papers', ox, y, zz, face + rnd() - 0.5, { s: 0.85 });
      else if (f < 0.5) { R.prop('dg_bowl', ox, y, zz, 0, { tint: rnd.pick([[0.5, 0.2, 0.15], [0.4, 0.45, 0.2], [0.6, 0.55, 0.42], [0.3, 0.22, 0.16]]) }); R.prop('dg_cj2', ox - side * 0.2, y, zz - s * 0.08, face + PI, { tint: mul(rnd.pick(BOTTLES), 1.4), s: 0.8 }); }
      else if (f < 0.75) R.movable('book', ox, y, zz, face + PI / 2 + (rnd() - 0.5) * 0.6, { tint: rnd.pick(TOMES) });
      else { R.prop('book_open', ox, y, zz, face + PI + (rnd() - 0.5) * 0.4, { s: 0.9 }); }
      if (rnd() < 0.35) R.prop('dg_satchel', sx + e * 0.45, 0, sz - s * 0.05, rnd() * 3);
      q++;
    }
    // clutter between places and at the ends
    for (const s of [-1, 1]) {
      const j = rnd.pick(TJARS), t = jarTint(rnd);
      R.breakable(j, (rnd() - 0.5) * 0.1, y, s * 0.52, rnd() * 6, { tint: t, s: 0.8, color: t });
    }
    for (const e of [-1, 1]) {
      R.prop(rnd.pick(['dg_gj3', 'dg_cj0', 'dg_gj2', 'dg_cj4']), e * 1.27, y + 0.005, 0.22 * e, rnd() * 6, { tint: mul(deep(c2, 1.6), 0.6), s: 0.85 });
      R.prop('dg_cj3', e * 1.25, y + 0.005, -0.22 * e, rnd() * 6, { tint: mul(rnd.pick(BOTTLES), 1.5), s: 0.8 });
    }
    for (let i = 0; i < 4; i++) { const e = i % 2 ? 1 : -1, s = i < 2 ? 1 : -1; if (i === 1 && idx % 2 === 0) continue; R.prop(rnd.pick(['dg_cj2', 'dg_cj3', 'dg_bowl', 'dg_cj0']), e * 1.27, y, s * 0.56, rnd() * 6, { s: 0.8, tint: mul(rnd.pick(BOTTLES), 1.6) }); }
    if (idx % 2) dcandles(R, -0.41, y + 0.005, 0.24, { s: 0.6, n: 3 }); else R.prop('dg_skull', 1.25, y, 0.55, 2.5);
    R.shadow(0, 0, 3.3, 2.0, 0.5);
    R.prop(idx % 2 ? 'bucket' : 'dg_crock', 0, 0, (idx % 2 ? 1 : -1) * 1.05, idx, { s: 0.85, tint: [0.5, 0.42, 0.34] });
    R.prop('dg_crock', -0.6, 0.218, 0.05, 0, { s: 0.42, tint: [0.6, 0.5, 0.4] });
    R.prop('books', 0.5, 0.218, -0.1, 1.3, { s: 0.9 });
    if (!R.dry) { R.fx.stain(0.3, y - 0.004, 0.55, 0.3, 0.5); R.fx.stain(-0.5, y - 0.004, -0.55, 0.3, 0.5); }
  });
}

function buildClassroom(R) {
  const rnd = R.sub('layout');
  const budget = { n: 36 };

  // ------------------------------------------------------------ structure
  const piers = [];
  for (let i = 1; i < 3; i++) for (let j = 1; j < 4; j++) piers.push([XS[i], ZS[j]]);
  for (const [x, z] of piers) R.post(x, z, 0.62, 4.5, { force: true });
  for (let j = 1; j < 4; j++) { R.solid(X0 + 0.4, ZS[j], 0.8, 1.0, 3); R.solid(X1 - 0.4, ZS[j], 0.8, 1.0, 3); }
  const GZ = -6.55; // great cauldron
  R.geo((g) => {
    buildVault(g, V, { rw: 0.3, aw: 0.75, ad: 0.5, tierceron: true, ridge: false, n: 6, tint: [0.85, 0.9, 0.95] });
    for (const [x, z] of piers) pier(g, x, z, 0.46, V.ys, { cap: 0.7 });
    for (let j = 1; j < 4; j++) { g.in(X0, 0, ZS[j], PI / 2, () => respond(g, 0, 0.9, 0.8, V.ys, { cap: 0.6, shaft: 'dungeons_ashlar' })); g.in(X1, 0, ZS[j], -PI / 2, () => respond(g, 0, 0.9, 0.8, V.ys, { cap: 0.6, shaft: 'dungeons_ashlar' })); }
    for (let i = 1; i < 3; i++) { g.in(XS[i], 0, Z0, 0, () => respond(g, 0, 0.9, 0.7, V.ys, { cap: 0.6, shaft: 'dungeons_ashlar' })); g.in(XS[i], 0, Z1, PI, () => respond(g, 0, 0.9, 0.7, V.ys, { cap: 0.6, shaft: 'dungeons_ashlar' })); }
    g.m('dungeons_trim');
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) g.lathe([[0.75, 0], [0.75, 0.5], [0.6, 0.65], [0.6, V.ys - 0.5], [0.85, V.ys - 0.15], [0.85, V.ys + 0.4]], { x, z, seg: 16 });
    g.m('dungeons_slate');
    for (const s of [-1, 1]) g.hrect(CX + s * 0.8 - 0.06, GZ + 2.0, CX + s * 0.8 + 0.06, Z1 - 0.4, 0.004);
    for (let i = 1; i < 3; i++) g.hrect(XS[i] - 0.14, Z0, XS[i] + 0.14, Z1, 0.005);
    // ritual circle around the great cauldron
    g.in(CX, 0.006, GZ, 0, () => {
      g.m('dungeons_trim').c(0.7).disc(0, 0, 0, 2.05, 48); g.m('dungeons_slate').c(1).disc(0, 0.003, 0, 1.9, 48);
      g.in(0, 0.006, 0, [-PI / 2, 0, 0], () => {
        g.m('dungeons_brass').c(0.6); stroke(g, circ(0, 0, 1.8, 56), 0.04, 0); stroke(g, circ(0, 0, 1.45, 48), 0.025, 0);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.in(Math.cos(a) * 1.625, Math.sin(a) * 1.625, 0, [0, 0, a - PI / 2], () => glyph(g, 0, 0, 0.1, 0, i, 0.02)); }
        g.c(1);
      });
    });
    floorGrate(g, CX, 4.0, 0.7, 0.7); floorGrate(g, CX, -0.4, 0.7, 0.7);
  });

  // ------------------------------------------------------------ arcades of specimens
  // West frame (yaw +PI/2): local +x = world -z. East frame (yaw -PI/2): local +x = world +z.
  for (let j = 0; j < 4; j++) {
    const za = ZS[j] + 0.45, zb = ZS[j + 1] - 0.45, zc = (za + zb) / 2, w = zb - za;
    if (j > 0) R.at(X0, 0, zc, PI / 2, () => { shelfBay(R, w, (x) => V.alongZ(zc - x), 'w' + j, budget, { h: 3.5 }); vent(R, 0, 6.25, { light: j === 1 || j === 2 ? 16 : 0, a: j === 3 ? 0.7 : 1 }); });
    if (j < 3) R.at(X1, 0, zc, -PI / 2, () => shelfBay(R, w, (x) => V.alongZ(zc + x), 'e' + j, budget, { fine: 0.45, h: 4.6 }));
  }

  // ------------------------------------------------------------ master's end
  const DH = 0.5, DZ = -8.9;
  stoneDais(R, XS[1] + 0.45, XS[2] - 0.45, Z0, DZ, DH, { steps: [[CX - 4.6, CX - 2.4], [CX + 2.4, CX + 4.6]] });
  R.at(CX, 0, Z0, 0, () => {
    const w = NAVE * 2 - 0.9;
    R.solid(0, 0.28, w, 0.56, 4, 0, { shadow: false });
    const ops = [{ x: -4.0, w: 1.3, y0: 1.45, h: 3.3, shape: 'gothic', rise: 1.05 }, { x: 0, w: 5.8, y0: DH, h: 6.3, shape: 'pointed', rise: 2.8, back: 'dungeons_ashlar' }, { x: 4.0, w: 1.3, y0: 1.45, h: 3.3, shape: 'gothic', rise: 1.05 }];
    let built; const mk = (g) => arcade(g, -w / 2, w / 2, (x) => V.alongX(CX + x) + 0.3, 0.55, ops, { mw: 0.26, md: 0.13, back: 'dungeons_blackwood', seg: 10 });
    if (R.dry) built = mk(R.g); else R.geo((g) => { built = mk(g); });
    const side = [built[0], built[2]];
    R.geo((g, r) => {
      g.m('dungeons_trim');
      g.archMould(shift(opening('pointed', 5.4, 6.1, 10, 2.65), 0, DH), 'archivoltS', 0.2, 0.2, 0.03);
      // panelled dado inside the recess
      g.m('panel_dark').vrect(-2.7, DH, 2.7, 1.75, 0.04); g.m('dungeons_blackwood').mould(-2.7, 2.7, 1.72, 'dado', 0.1, 0.1, 0.03);
      blackboard(g, r, 0, 2.05, 4.5, 2.0, 0.12, { kinds: [0, 1] });
      g.in(0, 5.35, 0.03, 0, () => {
        g.m('dungeons_trim'); ring(g, 0, 0, 0.05, 0.82, 0.07, 40, 6); ring(g, 0, 0, 0.05, 0.54, 0.04, 32, 5);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.rod([Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0.04], [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.04], 0.025, 0.025, 4, false); }
        g.m('dungeons_slate').in(0, 0, 0.01, [PI / 2, 0, 0], () => g.disc(0, 0, 0, 0.8, 40));
        g.m('dungeons_brass').c(0.9);
        for (let i = 0; i < 3; i++) { const a = PI / 2 + (i * TAU) / 3, b = a + TAU / 3; g.rod([Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.05], [Math.cos(b) * 0.52, Math.sin(b) * 0.52, 0.05], 0.02, 0.02, 5); }
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) glyph(g, s * (1.25 + (i === 1 ? 0.4 : 0) + (i === 0 ? 0.5 : 0)), (i - 1) * 0.36 - 0.25, 0.13, 0.01, i + (s > 0 ? 4 : 0), 0.03);
        g.c(1).m('crystal').c(0.25, 0.75, 0.38); ell(g, 0, -0.03, 0.07, 0.14, 0.14, 0.08, 14); g.c(1);
      });
      for (const op of side) { g.m('dungeons_wood'); for (let y = op.y0 + 0.52; y < op.y0 + op.h - 0.5; y += 0.52) { const hw = halfAt(op.loc, y - op.y0 - 0.04); g.bmm(op.x - hw, y - 0.04, 0.02, op.x + hw, y, 0.45, 0.01); } }
      for (const s of [-1, 1]) { g.m('dungeons_trim').in(s * 3.17, 4.3, 0.55, 0, () => g.lathe([[0.02, -0.4], [0.12, -0.25], [0.2, -0.05], [0.22, 0.05], [0, 0.05]], { seg: 8, arc: PI, phase: PI })); gargoyleHead(g, s * 3.17, 4.52, 0.72, 1.15); }
    });
    R.sprite('halo', 0, 5.32, 0.35, 0.9, 1, { color: GREEN, i: 0.18, always: true });
    const r3 = R.sub('front');
    for (const op of side) for (let y = op.y0; y < op.y0 + op.h - 0.5; y += 0.52) { const hw = halfAt(op.loc, y - op.y0 + 0.4) - 0.03; if (hw > 0.15) jarRow(R, r3, op.x - hw, op.x + hw, y, 0.26, 0.45, { fine: 0.75, glow: 0.7, s: 1.15, gap: 0.02 }); }
  });
  R.mover(CX - 1.35, 3.05, Z0 + 0.15, 0, (g) => { g.m('dungeons_chalk').in(0, 0, 0, [1.2, 0, 0.3], () => g.cyl(0, 0, 0, 0.012, 0.01, 0.1, 6, 3)); }, (t) => { const k = (t * 0.06) % 1, line = Math.floor(k * 6), u = (k * 6) % 1; return { x: -0.7 + u * 1.3 + Math.sin(t * 23) * 0.01, y: 0.55 - line * 0.24 + Math.sin(t * 17) * 0.025, z: 0.01 }; }, { pad: 2 });

  R.at(CX - 1.25, DH, -9.85, 0.06, () => {
    R.solid(0, 0, 2.7, 1.2, 0.9, 0, { walk: false });
    R.geo((g) => { masterDesk(g, 2.6, 1.1); g.in(-0.2, 0, -0.98, 0.15, () => masterChair(g), [1, 0.82, 1]); });
    R.seat(-0.2, -0.98, 0, 'chair', { height: 0.45, teacher: true });
    const y = 0.845;
    R.prop('dg_stand', -0.1, y, 0.08, 0.1, { s: 1.2 });
    R.prop('papers', 0.5, y, -0.22, 0.3); R.prop('inkwell', 0.82, y, -0.1, 0);
    R.prop('dg_skull', 1.02, y, 0.25, -0.5, { s: 1.1 });
    R.prop('books', -0.95, y, -0.25, 0.4); R.movable('tome', 0.55, y, 0.22, 1.2, { tint: TOMES[1] });
    R.prop('hourglass', -0.55, y, 0.3, 0, { s: 1.3 });
    R.breakable('dg_tjar_5', 1.08, y, -0.28, 0.3, { tint: BRINES[0], color: BRINES[0] });
    candelabra(R, -1.0, y, 0.22, 0.2, { light: 5, r: 6 });
  });
  R.spawn(CX + 0.9, -9.4, 0, { y: DH, teacher: true });
  R.at(CX + 2.75, DH, -10.55, -0.25, () => {
    R.prop('dg_table_s', 0, 0, 0, 0);
    brew(R, -0.55, 0.86, 0.05, { color: AMBER, pot: 'dg_pot_brass', s: 1.15, stir: 1, light: 4, steam: true });
    R.prop('dg_retort', 0.2, 0.86, 0.15, 0.2, { tint: TEAL, s: 1.4 }); R.prop('dg_scales', 0.75, 0.86, -0.15, -0.3, { s: 1.2 });
    R.prop('dg_vials', 0.2, 0.86, -0.3, 0.1, { tint: GREEN }); R.prop('dg_mortar', 0.8, 0.86, 0.28, 1);
  });
  R.at(0, DH, 0, 0, () => specimenTank(R, CX - 4.0, -10.4, { kind: 'squid', color: [0.4, 0.7, 0.42], b: 0.8, h: 1.5, r: 0.4, light: 3, lz: 0.9 }));
  R.light(CX, 4.6, -8.6, { i: 14, r: 6.5, color: [1.0, 0.78, 0.58], dir: [0, -0.5, -0.87], angle: 45, flicker: 0.03, vol: 0.1, keepR: true });

  // ------------------------------------------------------------ teaching floor
  greatCauldron(R, CX, GZ, { s: 1.0, id: 'master', cols: [GREEN, AMBER, MOON, EMBER], light: 12, r: 10, fumes: 0.75 });
  let idx = 0;
  for (const z of [-2.6, 1.9, 6.4]) for (const s of [-1, 1]) island(R, rnd, CX + s * 2.6, z, PI / 2 + (rnd() - 0.5) * 0.03, idx++);

  // ------------------------------------------------------------ aisles
  R.at(X0, 0, -9.2, PI / 2, () => gargoyleFountain(R, { h: 4.6 }));
  R.prop('dg_keg', X0 + 2.3, 0, Z0 + 1.0, 0.4, { s: 1.2 }); dcandles(R, X0 + 2.3, 0.72, Z0 + 1.0, { light: 4, r: 7, s: 1.1 });
  R.at((X0 + XS[1]) / 2 + 0.12, 0, Z0, 0, () => jarPress(R, -1.4, 1.4, { h: 3.6, key: 'nw', crest: true, fine: 0.7, brk: 0.2, budget, glow: 0.2 }));
  puddle(R, X0 + 2.75, -7.7, 0.4, 1.3, 0.8, 0.5);

  R.at((X1 + XS[2]) / 2, 0, Z0, 0, () => {
    // still-room recess: soot-blackened arch, copper pipework climbing into the vault
    const ax0 = (X1 + XS[2]) / 2;
    R.geo((g) => {
      arcade(g, -1.7, 1.7, (x) => V.alongX(ax0 + x) + 0.3, 0.35, [{ x: 0, w: 2.5, y0: 0, h: 4.4, shape: 'round', rise: 1.25 }], { mw: 0.2, back: 'soot', backTint: [1, 1, 1] });
      g.m('dungeons_copper');
      for (const [px, top, r] of [[-0.95, 3.4, 0.04], [-0.8, 3.0, 0.025], [0.95, 3.6, 0.035]]) { limb(g, [[px, 0.9, 0.5], [px, 1.3, 0.14], [px, top, 0.14], [px * 0.5, top + 0.4, 0.14], [0, top + 0.5, 0.14]], r, r, 6, 3); for (let y = 1.6; y < top; y += 0.8) g.cyl(px, y, 0.14, r * 1.4, r * 1.4, 0.05, 6, 3); }
      g.tube([[0, 3.3, 0.14], [0, 3.9, 0.14], [0, 4.1, 0.0]], 0.07, { seg: 8 });
      g.m('dungeons_brass'); g.cyl(0, 3.25, 0.14, 0.1, 0.1, 0.1, 8, 3);
      ring(g, -0.95, 1.9, 0.24, 0.09, 0.012, 12, 3); g.rod([-1.04, 1.9, 0.24], [-0.86, 1.9, 0.24], 0.008, 0.008, 3);
      g.m('dungeons_wood'); g.bb(0.1, 2.75, 0.2, 1.5, 0.04, 0.3, 0.01);
    });
    jarRow(R, R.sub('ne'), -0.6, 0.8, 2.77, 0.2, 0.4, { fine: 0, glow: 0.5, gap: 0.1 });
    alembic(R, -0.35, 1.15, 0, { color: AMBER, light: 5 });
  });
  specimenTank(R, X1 - 1.45, -8.0, { kind: 'eel', color: [0.8, 0.55, 0.22], b: 0.9, h: 1.6, r: 0.38, light: false });
  R.prop('dg_keg', X1 - 1.05, 0, -10.3, 1); R.prop('dg_crock', X1 - 1.1, 0, -9.6, 0, { tint: [0.5, 0.45, 0.38] });

  const ax = [(X0 + XS[1]) / 2 + 0.3, (X1 + XS[2]) / 2 - 0.3];
  herbRack(R, ax[0], 3.7, -3.4, 3.4, PI / 2, rnd, 9);
  herbRack(R, ax[1], 3.7, 2.6, 3.4, PI / 2, rnd, 9);
  hangLantern(R, ax[0], 3.1, 2.6, { light: 6, r: 7.5, s: 1.2 });
  hangLantern(R, ax[1], 3.1, -3.4, { light: 7, r: 7.5, s: 1.2 });
  hangLantern(R, ax[0], 3.1, 8.6, { light: 5, r: 7, s: 1.1 });
  hangLantern(R, ax[1], 3.1, 8.6, { light: 5, r: 7, s: 1.1 });
  // low cool fill so the specimens under the herb racks read
  R.light(ax[1] - 0.3, 2.3, 2.6, { i: 4, r: 6.5, color: [0.55, 0.8, 0.7], flicker: 0.03, vol: 0.1 });
  R.light(ax[0] + 0.3, 2.3, -3.4, { i: 4, r: 6.5, color: [0.55, 0.8, 0.7], flicker: 0.03, vol: 0.1 });

  // rolling ladders against the arcades
  const ladder = (x, z, yaw) => R.geo((g) => g.in(x, 0, z, yaw, () => g.in(0, 0, 1.25, [-0.2, 0, 0], () => { g.m('dungeons_woodtop'); for (const s of [-1, 1]) g.bb(s * 0.24, 1.9, 0, 0.05, 3.8, 0.08, 0.01); for (let y = 0.3; y < 3.7; y += 0.32) g.rod([-0.24, y, 0], [0.24, y, 0], 0.018, 0.018, 5, false); g.m('dungeons_brass'); for (const s of [-1, 1]) g.in(s * 0.24, 0.05, 0, [0, 0, PI / 2], () => g.cyl(0, -0.02, 0, 0.06, 0.06, 0.04, 8, 3)); })));
  ladder(X1, 3.9, -PI / 2); ladder(X0, -2.0, PI / 2);

  // ingredient sorting in the aisles, tucked by the piers
  const stores = (x, z, k) => {
    R.prop('barrel', x, 0, z, k); R.prop(k % 2 ? 'dg_keg' : 'crate', x + 0.1, 0, z + 0.85, k * 0.7, { s: k % 2 ? 1 : 0.8 });
    const j = TJARS[(k * 3) % TJARS.length], t = jarTint(rnd); R.breakable(j, x, 0.95, z, k, { tint: t, s: 1.2, color: t });
    R.prop('sack', x - 0.55, 0, z + 0.5, k);
  };
  stores(X1 - 1.15, -5.3, 1); stores(X0 + 1.15, 6.75, 2);

  // south-east: student stores
  R.at(X1, 0, 8.6, -PI / 2, () => storeCupboard(R, { id: 'a', w: 2.6 }));
  R.prop('barrel', X1 - 0.55, 0, 6.6, 0.3); R.prop('dg_pot_cold', X1 - 0.55, 0.95, 6.6, 0.5, { s: 0.9 });
  R.prop('crate', X1 - 0.75, 0, 10.7, 0.2, { s: 0.9 }); R.movable('cauldron', X1 - 0.75, 0.72, 10.7, 0.5, { s: 0.8 });

  // ------------------------------------------------------------ entrance wall (yaw PI: local +x = world -x)
  const door = R.doors[0] || { x: 2, z: Z1, w: 1.9, h: 3 };
  R.at(door.x, 0, Z1, PI, () => {
    R.geo((g) => {
      g.m('dungeons_trim');
      g.archMould(opening('round', door.w + 0.44, door.h + 0.22, 10, 0.92), 'archivolt', 0.36, 0.2, 0);
      for (const s of [-1, 1]) { g.blk(s * (door.w / 2 + 0.4), 0, 0.14, 0.5, 0.5, 0.36, 0.03); g.blk(s * (door.w / 2 + 0.4), door.h - 0.78, 0.14, 0.52, 0.16, 0.34, 0.03); }
      g.prism([[-0.2, door.h + 0.18], [0.2, door.h + 0.18], [0.28, door.h + 0.75], [-0.28, door.h + 0.75]], 0, 0.28, { bevel: 0.03 });
      gargoyleHead(g, 0, door.h + 1.25, 0.15, 1.4);
    });
    dtorch(R, -2.1, 2.3, 0, 0, { light: 8 }); dtorch(R, 2.1, 2.3, 0, 0, { light: false });
  });
  R.at(CX - 2.85, 0, Z1, PI, () => jarPress(R, -2.0, 2.0, { h: 3.8, key: 's1', crest: true, fine: 0.4, brk: 0.15, budget, texAbove: 2.8 }));
  R.at((X0 + XS[1]) / 2 + 0.12, 0, Z1, PI, () => jarPress(R, -1.4, 1.4, { h: 3.4, key: 'sw', crest: true, fine: 0.3, budget, texAbove: 2.4 }));
  R.at((X1 + XS[2]) / 2 - 0.4, 0, Z1, PI, () => {
    R.solid(0, 0.4, 2.5, 0.8, 2.2);
    R.geo((g) => { g.m('dungeons_wood'); for (const x of [-1.2, 0, 1.2]) for (const z of [0.1, 0.72]) g.bb(x, 1.1, z, 0.09, 2.2, 0.09, 0.012); for (const y of [0.15, 0.85, 1.55, 2.2]) g.bb(0, y - 0.03, 0.41, 2.55, 0.06, 0.75, 0.012); g.bar([-1.2, 0.2, 0.08], [0, 1.5, 0.08], 0.06, 0.03); g.bar([1.2, 0.2, 0.08], [0, 1.5, 0.08], 0.06, 0.03); });
    for (const y of [0.15, 0.85, 1.55]) for (let i = 0; i < 4; i++) if (rnd() < 0.8) R.prop('dg_pot_cold', -0.9 + i * 0.6, y, 0.42, rnd() * 6, { s: 0.8 + rnd() * 0.2 });
  });
  R.movable('stool', CX - 4.6, 0, 10.3, 0.4); R.movable('cauldron', CX - 1.6, 0, 10.6, 1);
  R.light(CX - 2.8, 2.8, 9.8, { i: 4, r: 6.5, color: WARMISH, flicker: 0.05, vol: 0.1 });
  // ingredient trolley left by the rear benches
  R.at(CX - 3.3, 0, 9.75, 0.12, () => {
    R.solid(0, 0, 1.3, 0.7, 1.0, 0, { walk: false });
    R.geo((g) => {
      g.m('dungeons_woodtop'); for (const y of [0.3, 0.85]) g.bb(0, y, 0, 1.2, 0.04, 0.62, 0.01);
      g.m('dungeons_wood'); for (const s of [-1, 1]) for (const q of [-1, 1]) g.bb(s * 0.56, 0.55, q * 0.27, 0.05, 0.85, 0.05, 0.008);
      g.bb(0, 0.92, -0.3, 1.2, 0.1, 0.02, 0.005); g.rod([0.56, 0.97, -0.27], [0.72, 1.0, -0.27], 0.015, 0.015, 5); g.rod([0.56, 0.97, 0.27], [0.72, 1.0, 0.27], 0.015, 0.015, 5); g.rod([0.72, 1.0, -0.3], [0.72, 1.0, 0.3], 0.018, 0.018, 6);
      g.m('dungeons_iron'); for (const s of [-1, 1]) for (const q of [-1, 1]) g.in(s * 0.5, 0.08, q * 0.3, [PI / 2, 0, 0], () => g.cyl(0, -0.02, 0, 0.08, 0.08, 0.04, 10, 3));
    });
    for (let i = 0; i < 4; i++) { const t = jarTint(rnd); R.breakable(TJARS[i + 1], -0.42 + i * 0.28, 0.87, (i % 2 ? 0.1 : -0.1), i, { tint: t, color: t, s: 0.9 }); }
    R.prop('dg_crock', -0.3, 0.32, 0, 0, { s: 0.7 }); R.prop('books', 0.25, 0.32, 0.05, 0.4);
  });
  // caged oddities hung in the aisles
  for (const [x, z, k] of [[ax[0], -0.4, 0], [ax[1], 5.6, 1]]) {
    const y = 3.0, top = V.at(x, z) - 0.4;
    R.geo((g) => {
      g.m('dungeons_iron'); hangRod(g, x, y + 0.85, z, top + 0.1, 0.8);
      g.in(x, y, z, 0, () => {
        g.lathe([[0, -0.04], [0.3, -0.04], [0.32, 0], [0.3, 0.03], [0, 0.03]], { seg: 12 });
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.tube(curve(6, (t) => { const rr = t < 0.6 ? 0.3 : 0.3 * Math.cos(((t - 0.6) / 0.4) * PI / 2); return [Math.cos(a) * rr, t < 0.6 ? t : 0.6 + 0.25 * Math.sin(((t - 0.6) / 0.4) * PI / 2), Math.sin(a) * rr]; }), 0.008, { seg: 3 }); }
        g.torus(0, 0.3, 0, 0.3, 0.01, 14, 3); g.torus(0, 0.6, 0, 0.3, 0.01, 14, 3);
      });
    });
    R.prop(k ? 'dg_skull' : 'dg_bones', x, y + 0.03, z, k, { s: k ? 1.3 : 0.5 });
  }

  // ------------------------------------------------------------ overhead
  for (const s of [-1, 1]) { corona(R, CX + s * 2.6, 4.1, -2.6, { r: 0.85, n: 8, light: 6, range: 10, color: WARMISH, drop: 0.8 }); corona(R, CX + s * 2.6, 4.1, 3.4, { r: 0.85, n: 8, light: 5, range: 10, color: WARMISH, drop: 0.8 }); }
  R.geo((g) => g.in(CX - 0.3, 5.6, 8.6, 0, () => {
    const S = beastSkeleton(g, 7, 0);
    g.m('dungeons_iron'); for (const t of [0.15, 0.45, 0.75]) { const p = S(t); hangRod(g, p[0], p[1], p[2], V.at(CX - 0.3 + p[0], 8.6 + p[2]) - 5.6 + 0.1, 0.6); }
  }));
  piers.forEach(([x, z], i) => { const s = x < CX ? 1 : -1; if (i % 3 === 1) return; dtorch(R, x + s * 0.58, 2.6, z, s * PI / 2, { light: i === 0 || i === 5 ? 4.5 : false, r: 7, stain: false, glow: false }); });

  R.geo((g, r) => {
    R.fx.mist(CX, 0.3, 0, 18, 22, [0.3, 0.45, 0.48], 0.1);
    for (let i = 0; i < 16; i++) R.fx.stain(lerp(X0 + 1, X1 - 1, r()), 0, lerp(Z0 + 4, Z1 - 1, r()), 0.6 + r() * 1.4, 0.25 + r() * 0.25);
  });

  R.node(CX, 1.5);
  R.view([CX + 1.3, 2.7, 10.6], [CX - 0.6, 2.0, -8], 68);
  R.view([CX - 3.9, 2.6, -7.6], [CX + 1.6, 1.3, 5], 70);
  R.view([X0 + 5.0, 2.1, -7.7], [X0 + 0.8, 2.0, -9.5], 62);
  R.view([CX + 0.4, 1.85, 4.6], [CX - 3.0, 1.05, 1.8], 62);
}
void clamp; void archPts; void mix; void topAt; void JARS; void chain;
