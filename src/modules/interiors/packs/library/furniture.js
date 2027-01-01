// Built furniture for the reading hall.
import { candle, candles, candelabra, flameAt, CANDLE, BOOK_COLS } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, rng, v3, m4, OAK, OAK2, GILT, BRASS, AMBER, LAMPC, SPINES, tmpl, put, q4, fz, fzn, fy, fyn, fx, fxn, fbox, rail, stile, fieldPanel, panelling, bar2, ring2, foil, circle2, disc2, archPts, shift, opening, offset2, finial, pinnacle, rosette, bracket, colonette, books3d, bookRun, flatBook, bookPile, press, starPts, mouldRect, ease, sfx } from './common.js';
import { tome, openBook, shade, CANDELABRUM } from './props.js';
import { lanternGeo } from './fittings.js';

export const LEATHERS = [[0.3, 0.07, 0.05], [0.08, 0.17, 0.1], [0.25, 0.13, 0.06]];
export const tintBook = (r) => { const c = r.pick(SPINES); return [Math.min(1, c[0] * 1.15), Math.min(1, c[1] * 1.15), Math.min(1, c[2] * 1.15)]; };

// ------------------------------------------------------------------ reading table
function tableGeo(L, D) {
  return tmpl(`table:${L}:${D}`, (g) => {
    const h = 0.78, hl = L / 2, hd = D / 2;
    g.m(OAK2).wear(0.1);
    g.grain = 'x';
    g.bmm(-hl, h - 0.06, -hd, hl, h, hd, 0.02, { soft: 0.6 });
    g.grain = 'auto'; g.wear(0);
    g.m(OAK); g.bmm(-hl + 0.04, h - 0.1, -hd + 0.04, hl - 0.04, h - 0.06, hd - 0.04, 0.015);
    // leather insets
    const n = Math.round(L / 0.95), pw = (L - 0.3) / n;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = -hl + 0.15 + i * pw + 0.05, b = a + pw - 0.1, z0 = s > 0 ? 0.2 : -hd + 0.08, z1 = s > 0 ? hd - 0.08 : -0.2;
      g.m(GILT).c(0.6); fy(g, a - 0.012, z0 - 0.012, b + 0.012, z1 + 0.012, h + 0.002);
      g.c(1).m('leather_green'); fy(g, a, z0, b, z1, h + 0.004);
    }
    // apron with drawers
    g.m(OAK); g.bx(-hl + 0.12, h - 0.24, -hd + 0.12, hl - 0.12, h - 0.1, hd - 0.12, 'Y');
    for (const s of [0, PI]) g.in(0, 0, 0, s, () => { for (let i = 0; i < n; i++) { const cx = -hl + 0.15 + (i + 0.5) * pw; g.m(OAK2); fbox(g, cx - pw / 2 + 0.12, h - 0.225, hd - 0.12, cx + pw / 2 - 0.12, h - 0.115, hd - 0.105, 0.008); g.m(BRASS); g.bx(cx - 0.04, h - 0.18, hd - 0.105, cx + 0.04, h - 0.165, hd - 0.09); } });
    // trestle standards
    const k = Math.max(2, Math.round(L / 2.4) + 1);
    for (let i = 0; i < k; i++) {
      const x = lerp(-hl + 0.35, hl - 0.35, i / (k - 1));
      g.in(x, 0, 0, PI / 2, () => {
        g.m(OAK);
        const w = hd - 0.1;
        const half = [[w, 0], [w, 0.07], [w - 0.08, 0.12], [0.2, 0.16], [0.13, 0.26], [0.17, 0.36], [0.12, 0.46], [0.2, 0.52], [w - 0.05, 0.56], [w - 0.05, 0.6]];
        const poly = [...half, ...half.slice().reverse().map(([a, b]) => [-a, b])];
        g.prism(poly, -0.05, 0.05, { bevel: 0.012 });
        g.m(OAK2); for (const s of [-1, 1]) g.bx(s * w - 0.07 - s * 0.05, 0, -0.07, s * w + 0.07 - s * 0.05, 0.06, 0.07, 'y');
      });
    }
    g.m(OAK); g.bmm(-hl + 0.3, 0.2, -0.04, hl - 0.3, 0.3, 0.04, 0.012);
    // central upstand carrying the lamps
    g.m(OAK); g.bmm(-hl + 0.35, h, -0.11, hl - 0.35, h + 0.1, 0.11, 0.015, { skip: 'y' });
    g.m(OAK2); g.bmm(-hl + 0.33, h + 0.1, -0.13, hl - 0.33, h + 0.13, 0.13, 0.01);
    g.m(GILT).c(0.7); for (const s of [-1, 1]) g.bx(-hl + 0.4, h + 0.045, s * 0.11 - 0.003, hl - 0.4, h + 0.055, s * 0.11 + 0.003, 'yY'); g.c(1);
  });
}

/** Long reading table along local x. */
export function readingTable(R, x, z, yaw, L, o = {}) {
  const D = 1.4, r = R.sub('table' + o.id), n = Math.round(L / 0.95), pw = (L - 0.3) / n;
  const leather = o.leather || LEATHERS[o.id % 2];
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, L, D, 0.78, 0, { shadow: 0.5 });
    R.geo((g) => put(g, tableGeo(L, D), 0, 0, 0));
    const nl = Math.max(2, Math.round(L / 1.9));
    const lampX = [];
    for (let i = 0; i < nl; i++) {
      const lx = lerp(-L / 2 + 0.95, L / 2 - 0.95, i / (nl - 1)); lampX.push(lx);
      R.prop('library_twinlamp', lx, 0.91, 0, 0);
      R.glow(lx, 0.79, 0.42, 0.62, [0, 1, 0], LAMPC, 0.12); R.glow(lx, 0.79, -0.42, 0.62, [0, 1, 0], LAMPC, 0.12);
      R.sprite('halo', lx, 1.25, 0, 0.5, 0.5, { i: 0.08, color: [0.9, 0.8, 0.45] });
    }
    const nLights = o.lights ?? 2;
    for (let i = 0; i < nLights; i++) { const lx = nLights === 1 ? 0 : lerp(-L / 4, L / 4, i / (nLights - 1)); R.light(lx, 1.7, 0, { i: o.i || 5, r: o.r || 5.5, color: LAMPC, flicker: 0.01, size: 0.5, vol: 0.06 }); }
    // candles between lamps on the upstand
    for (let i = 0; i < nl - 1; i++) {
      const cx = (lampX[i] + lampX[i + 1]) / 2;
      if ((i + o.id) % 2 === 0) candle(R, cx, 0.91, 0, { lit: r() < 0.25 ? false : undefined });
      else R.prop(r() < 0.5 ? 'inkwell' : 'hourglass', cx, 0.91, 0, r() * 6);
    }
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const cx = -L / 2 + 0.15 + (i + 0.5) * pw;
      const out = r() < 0.15 ? 0.25 : 0;
      R.prop('library_chair', cx + (r() - 0.5) * 0.12, 0, s * (D / 2 + 0.22 + r() * 0.12 + out), (s > 0 ? PI : 0) + (r() - 0.5) * (0.25 + out * 2), { tint: leather });
      R.shadow(cx, s * (D / 2 + 0.28), 0.4, 0.4, 0.3);
      const face = s > 0 ? 0 : PI, y = 0.784, pz = s * 0.43;
      const k = r();
      if (k < 0.3) { R.prop(r() < 0.7 ? 'library_open' : 'library_open2', cx + (r() - 0.5) * 0.1, y, pz, face + (r() - 0.5) * 0.4); if (r() < 0.6) R.prop('library_sheet', cx + 0.33, y, pz + s * 0.05, r() * 3); if (r() < 0.5) R.movable('library_vol', cx - 0.34, y, pz - s * 0.08, r() * 3, { tint: tintBook(r) }); }
      else if (k < 0.48) { R.prop('library_pile', cx - 0.15, y, pz - s * 0.05, r() * 6); R.movable('book', cx + 0.2, y, pz + s * 0.05, r() * 3, { tint: tintBook(r) }); }
      else if (k < 0.62) { R.prop('papers', cx, y, pz, r() * 3); R.prop('inkwell', cx + 0.25, y, pz - s * 0.15, r() * 6); R.movable('library_vol', cx - 0.28, y, pz, r() * 3, { tint: tintBook(r) }); }
      else if (k < 0.72) { R.movable('library_folio', cx, y, pz, face + PI / 2 + (r() - 0.5) * 0.6, { tint: tintBook(r) }); R.prop('scroll', cx + 0.3, y, pz, r() * 3); }
      else if (k < 0.8) { R.prop('library_scrolls', cx - 0.1, y, pz - s * 0.05, PI / 2 + (r() - 0.5) * 0.5); R.prop('library_sheet', cx + 0.25, y, pz, r()); }
      else if (k < 0.9) { R.movable('book', cx - 0.1, y, pz, r() * 3, { tint: tintBook(r) }); R.movable('tome', cx + 0.2, y, pz - s * 0.05, r() * 3, { tint: tintBook(r) }); }
      if (r() < 0.1) R.prop('library_satchel', cx + 0.42, 0, s * (D / 2 + 0.25), r() * 3, { tint: r.pick(LEATHERS) });
    }
  });
}

// ------------------------------------------------------------------ floor candelabrum
export function floorCandles(R, x, z, o = {}) {
  const y = o.y || 0;
  R.prop('library_candelabrum', x, y, z, 0);
  const fs = CANDELABRUM.map(([a, b, c]) => flameAt(R, x + a, y + b, z + c, { w: 0.026, h: 0.08 }));
  fs.push(R.sprite('halo', x, y + 1.85, z, 0.5, 0.5, { i: 0.1, color: CANDLE }));
  const l = o.light === false ? null : R.light(x, y + 2.3, z, { i: o.light || 7, r: o.r || 7, color: CANDLE, flicker: 0.1, vol: 0.08 });
  R.flame(fs, { light: l, lit: o.lit });
  return l;
}

// ------------------------------------------------------------------ librarian's desk
/** Bowed librarian's desk. Origin = anchor on the desktop. Front (public side) faces +z. */
export function librarianDesk(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    const h = 0.78;
    // plan: front edge is an arc. centre of arc behind the desk.
    const cz = -2.6, rf = 3.15, rb = 2.15, A = 0.78; // half angle
    const P = (r, a) => [Math.sin(a) * r, cz + Math.cos(a) * r];
    const arc = (r, n = 16, a0 = -A, a1 = A) => curve(n, (t) => P(r, lerp(a0, a1, t)));
    const band = (r0, r1, a0 = -A, a1 = A, n = 16) => [...arc(r1, n, a0, a1), ...arc(r0, n, a1, a0)];
    // colliders
    for (let i = 0; i < 7; i++) { const a = lerp(-A, A, (i + 0.5) / 7), p = P((rf + rb) / 2, a); R.solid(p[0], p[1], ((rf * 2 * A) / 7) * 0.95, rf - rb - 0.05, h, a, { shadow: 0.5 }); }
    // low return counter closing the back, with a way in on one side
    R.solid(-0.75, -2.75, 2.4, 0.56, 1.0);
    R.solid(-1.85, -1.6, 0.44, 1.9, 1.0);
    R.geo((g, rnd) => {
      // body: two pedestals and a modesty front, open kneehole at the back
      const seg = (r0, r1, a0, a1, y0, y1, n = 6) => g.slab(band(r0, r1, a0, a1, n), y0, y1, { smooth: true });
      g.m(OAK);
      seg(rb + 0.05, rf - 0.02, -A, A, 0, 0.12, 16);
      seg(rf - 0.2, rf - 0.06, -A, A, 0.12, h - 0.06, 16);
      for (const s of [-1, 1]) { const a0 = s < 0 ? -A : 0.24, a1 = s < 0 ? -0.24 : A; seg(rb + 0.08, rf - 0.1, a0, a1, 0.12, h - 0.06); }
      // rear return: a dwarf bookcase behind the librarian
      g.in(-0.75, 0, -2.75, 0, () => {
        g.in(0, 0, 0, PI, () => press(g, -1.15, 1.15, 0, 0.95, rnd, { d: 0.25, nb: 2, crown: false, base: 0.12, near: 2, pil: false }));
        press(g, -1.15, 1.15, 0, 0.95, rnd, { d: 0.25, nb: 2, crown: false, base: 0.12, near: 2, pil: false });
        g.m(OAK2); g.bmm(-1.2, 0.95, -0.3, 1.2, 1.0, 0.3, 0.015);
        for (const s of [-1, 1]) { g.m(OAK); g.bmm(s * 1.15 - 0.04, 0, -0.28, s * 1.15 + 0.04, 0.95, 0.28, 0.01, { skip: 'y' }); }
      });
      g.in(-1.85, 0, -1.62, 0, () => { g.m(OAK); g.bmm(-0.2, 0, -0.9, 0.2, 0.95, 0.95, 0.015, { skip: 'y' }); g.m(OAK2); g.bmm(-0.25, 0.95, -0.9, 0.25, 0.995, 0.95, 0.015); g.in(-0.2, 0, 0, -PI / 2, () => panelling(g, -0.85, 0.85, 0.12, 0.9, 0, { nx: 3, ny: 1 })); });
      // top
      g.m(OAK2); g.slab(band(rb, rf + 0.04, -A - 0.012, A + 0.012, 20), h - 0.06, h, { bottom: true, bevel: 0.015, smooth: true });
      g.m('leather_green'); g.hfill(band(rb + 0.1, rf - 0.32, -A + 0.03, A - 0.03, 16), h + 0.003);
      // front panels following the arc
      const np = 9;
      for (let i = 0; i < np; i++) {
        const a = lerp(-A, A, (i + 0.5) / np), p = P(rf - 0.06, a), w = ((rf * 2 * A) / np) * 0.98;
        g.in(p[0], 0, p[1], a, () => {
          g.m(OAK2); fbox(g, -w / 2, 0.12, -0.03, w / 2, h - 0.07, 0.012, 0.01);
          g.m(OAK); const pts = shift(archPts('tudor', w - 0.16, 0.42, 4), 0, 0.2);
          g.fill(pts, 0.016); g.m(OAK2); bar2(g, pts, 0.03, 0.03, 0.025);
          rosette(g, 0, 0.4, 0.016, i === 4 ? 0.12 : 0.06);
        });
      }
      // raised front ledge (transaction counter) on the wings, leaving the centre low
      for (const s of [-1, 1]) {
        const a0 = s < 0 ? -A : 0.2, a1 = s < 0 ? -0.2 : A;
        g.m(OAK); seg(rf - 0.26, rf - 0.04, a0, a1, h, h + 0.26, 8);
        g.m(OAK2); g.slab(band(rf - 0.3, rf + 0.05, a0 - 0.008, a1 + 0.008, 8), h + 0.26, h + 0.3, { bottom: true, bevel: 0.01, smooth: true });
        for (let i = 0; i < 4; i++) { const a = lerp(a0, a1, (i + 0.5) / 4), p = P(rf - 0.04, a); g.in(p[0], h, p[1], a, () => { g.m('library_carve'); g.face([-0.17, 0.05, 0.006], [0.17, 0.05, 0.006], [0.17, 0.22, 0.006], [-0.17, 0.22, 0.006], [0, 0, 1], [[0, 0], [0.6, 0], [0.6, 0.3], [0, 0.3]]); }); }
        // brass gallery rail
        g.m(BRASS); g.tube(arc(rf - 0.02, 8, a0, a1).map(([px, pz]) => [px, h + 0.42, pz]), 0.012, { seg: 6 });
        for (let i = 0; i <= 6; i++) { const p = P(rf - 0.02, lerp(a0 + 0.01, a1 - 0.01, i / 6)); g.cyl(p[0], h + 0.3, p[1], 0.008, 0.008, 0.12, 5, 0); }
        // drawers on the librarian side
        for (let i = 0; i < 2; i++) { const a = lerp(s < 0 ? -A : 0.24, s < 0 ? -0.24 : A, (i + 0.5) / 2), p = P(rb + 0.08, a); g.in(p[0], 0, p[1], a + PI, () => { for (let j = 0; j < 3; j++) { g.m(OAK2); fbox(g, -0.19, 0.16 + j * 0.18, -0.02, 0.19, 0.32 + j * 0.18, 0.015, 0.008); g.m(BRASS).bx(-0.04, 0.23 + j * 0.18, 0.015, 0.04, 0.25 + j * 0.18, 0.03); } }); }
      }
      // end pedestals carry lamp standards
      for (const s of [-1, 1]) {
        const p = P(rf - 0.14, s * (A - 0.05));
        g.m(BRASS).lathe([[0.09, 0], [0.09, 0.03], [0.04, 0.07], [0.05, 0.14], [0.025, 0.24], [0.02, 0.36], [0.04, 0.4], [0.02, 0.44], [0.06, 0.5]], { x: p[0], y: h + 0.3, z: p[1], seg: 10 });
        g.in(p[0], h + 0.86, p[1], 0, () => lanternGeo(g, 0.95));
      }
      // great ledger at the anchor
      g.in(0, h + 0.004, -0.08, PI, () => {
        g.m(OAK); g.in(0, 0, 0, -PI / 2, () => g.prism([[-0.24, 0], [0.24, 0], [0.24, 0.02], [-0.24, 0.1]], -0.36, 0.36));
        g.in(0, 0.062, 0, [0.165, 0, 0], () => openBook(g, 0.32, 0.44, [0.35, 0.06, 0.04], { th: 0.05 }));
      });
      // date stamp, card tray, bell
      g.in(0.62, h, -0.12, 0.3, () => {
        g.m(OAK2).bb(0, 0.05, 0, 0.36, 0.1, 0.16, 0.01);
        g.m('parchment'); for (let i = 0; i < 14; i++) g.bx(-0.16 + i * 0.023, 0.1, -0.06, -0.155 + i * 0.023, 0.15 + (i % 4) * 0.006, 0.06, 'y');
      });
      g.in(-0.6, h, 0.12, 0, () => { g.m(OAK).cyl(0, 0, 0, 0.06, 0.06, 0.02, 12); g.m(BRASS).lathe([[0.055, 0.02], [0.05, 0.05], [0.03, 0.075], [0.008, 0.08], [0.008, 0.1], [0.015, 0.105], [0, 0.11]], { seg: 12 }); });
      g.in(-0.75, h, -0.15, 0.2, () => { g.m(OAK2).bb(0, 0.01, 0, 0.24, 0.02, 0.1, 0.005); for (let i = 0; i < 4; i++) { g.m('walnut').lathe([[0.02, 0.02], [0.02, 0.04], [0.008, 0.06], [0.016, 0.1], [0, 0.11]], { x: -0.08 + i * 0.053, seg: 6 }); } });
    });
    const at = (r, a) => P(r, a);
    // lamps and things on the ledge
    for (const s of [-1, 1]) {
      const p = at(rf - 0.14, s * (A - 0.05));
      R.sprite('halo', p[0], h + 1.0, p[1], 0.5, 0.5, { i: 0.14, color: CANDLE });
      const q = at(rf - 0.14, s * 0.45);
      if (s < 0) { R.prop('library_pile', q[0], h + 0.3, q[1], 0.4); const q2 = at(rf - 0.14, s * 0.29); R.movable('library_folio', q2[0], h + 0.3, q2[1], s * 0.29 + PI / 2, { tint: [0.4, 0.08, 0.06], s: 0.8 }); }
      else { R.prop('library_deskglobe', q[0], h + 0.3, q[1], 1); const q2 = at(rf - 0.14, s * 0.6); R.prop('library_scrolls', q2[0], h + 0.3, q2[1], s * 0.6 + PI / 2, { s: 0.8 }); }
    }
    R.light(0, 2.7, 0.2, { i: 14, r: 7.5, color: LAMPC, flicker: 0.03, size: 0.6, vol: 0.06 });
    R.light(-0.6, 2.3, -3.6, { i: 6, r: 5, color: LAMPC, flicker: 0.03, size: 0.5, vol: 0.05 });
    { const p = at(rb + 0.4, -0.5); R.prop('library_lamp', p[0], h, p[1], -0.5 + PI); R.glow(p[0], h + 0.01, p[1] - 0.1, 0.5, [0, 1, 0], LAMPC, 0.15); }
    { const p = at(rb + 0.35, 0.5); candles(R, p[0], h, p[1], { light: 3, yaw: 0.5 }); }
    { const p = at(rb + 0.3, 0.66); R.movable('tome', p[0], h, p[1], 0.8, { tint: [0.1, 0.2, 0.12] }); }
    { const p = at(rb + 0.3, -0.67); R.prop('library_pile', p[0], h, p[1], 2); }
    R.prop('inkwell', 0.45, h, 0.12, 0.5);
    R.prop('papers', -0.95, h + 0.003, -0.3, 0.4);
    R.prop('library_pile', -1.5, 1.0, -2.75, 0.3); R.movable('library_folio', -0.6, 1.0, -2.75, 1.4, { tint: [0.3, 0.16, 0.07] }); R.prop('library_lamp', -1.05, 1.0, -2.7, PI); candles(R, 0.1, 1.0, -2.75, { light: false, yaw: 1 });
    candelabra(R, -1.85, 1.0, -1.9, PI / 2, { light: false }); R.movable('book', -1.85, 1.0, -1.3, 0.2, { tint: [0.1, 0.14, 0.3] });
    R.prop('chair_tall', 0, 0, -1.05, 0.12, { tint: [0.35, 0.06, 0.05], seatOpts: { teacher: true, staff: true } });
    // self-writing quill over the ledger
    R.mover(0.12, h + 0.13, -0.1, 0, (g) => {
      g.in(0, 0, 0, [0.35, 0, -0.45], () => {
        g.m('bone').rod([0, 0, 0], [0, 0.36, 0], 0.004, 0.002, 4, false);
        g.m('feather').c(0.85, 0.8, 0.72);
        g.surf(2, 6, (u, v) => [(u - 0.5) * 0.09 * Math.sin(Math.min(1, v * 1.1 + 0.05) * PI) , 0.08 + v * 0.3, -Math.abs(u - 0.5) * 0.03 - v * v * 0.04], { twoSided: true, facing: [0, 0, 1] });
      });
    }, (t) => { const line = (t * 0.25) % 1, row = Math.floor(t * 0.25) % 6; const lift = line > 0.9 ? Math.sin((line - 0.9) * 10 * PI) * 0.04 : 0; const u = Math.min(1, line / 0.9); return { x: 0.1 - u * 0.2 + (line > 0.9 ? (line - 0.9) * 2 : 0), y: lift + row * 0.004 + Math.abs(Math.sin(t * 13)) * 0.006, z: -0.1 + row * 0.03 + Math.sin(t * 17) * 0.006, rz: Math.sin(t * 9) * 0.08 }; }, { key: 'library_quill' });
  });
}

// ------------------------------------------------------------------ window seat
export function windowSeat(R, w, o = {}) {
  const d = 0.62, hw = w / 2;
  R.solid(0, d / 2, w, d, 0.45, 0, { shadow: 0.35 });
  const n = Math.max(2, Math.round(w / 1.0));
  for (let i = 0; i < n; i++) R.seat(-hw + (w * (i + 0.5)) / n, 0.36, 0, 'bench', { height: 0.5 });
  R.geo((g, rnd) => {
    g.m(OAK); g.bx(-hw, 0, 0, hw, 0.4, d - 0.04, 'yz');
    g.m(OAK2); panelling(g, -hw + 0.05, hw - 0.05, 0.08, 0.38, d - 0.04, { nx: n * 2, ny: 1, f: 0.05 });
    g.bmm(-hw - 0.03, 0.39, 0, hw + 0.03, 0.44, d + 0.02, 0.015);
    for (const s of [-1, 1]) { g.m(OAK); g.in(s * (hw + 0.02), 0, 0, -PI / 2, () => g.prism([[0, 0], [d + 0.04, 0], [d + 0.04, 0.62], [d - 0.05, 0.7], [0.25, 0.72], [0.12, 0.95], [0, 1.0]], -0.04, 0.04, { bevel: 0.01 })); }
    g.m('velvet').c(o.tint || [0.36, 0.07, 0.05]);
    g.soft(0, 0.48, d / 2 + 0.02, w - 0.06, 0.1, d - 0.06, 0.04, 0.015, 1);
    for (let i = 0; i < 3; i++) { const x = (i - 1) * (hw - 0.35) + (rnd() - 0.5) * 0.2; if (i === 1 && rnd() < 0.6) continue; g.c(rnd.pick([[0.5, 0.36, 0.12], [0.1, 0.22, 0.14], [0.4, 0.1, 0.07], [0.12, 0.16, 0.32]])); g.in(x, 0.7, 0.14, [-0.3, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3], () => g.soft(0, 0, 0, 0.42, 0.4, 0.14, 0.06, 0.04, 1)); }
    g.c(1);
  });
}

// ------------------------------------------------------------------ lectern / display
export function eagleLectern(g) {
  g.m(OAK);
  g.lathe([[0.36, 0], [0.36, 0.08], [0.28, 0.12], [0.26, 0.2], [0.14, 0.28], [0.1, 0.5], [0.14, 0.62], [0.09, 0.75], [0.08, 1.0], [0.16, 1.08]], { seg: 8, flat: true });
  g.in(0, 1.14, 0, [0.38, 0, 0], () => {
    g.m(OAK2).bb(0, 0, 0, 0.78, 0.04, 0.56, 0.012); g.bb(0, 0.04, 0.27, 0.78, 0.06, 0.03, 0.01);
    g.in(0, 0.02, 0, 0, () => openBook(g, 0.33, 0.46, [0.3, 0.07, 0.05], { th: 0.05 }));
  });
}

/** Self-turning page for a lectern built by eagleLectern. */
export function turningPage(R, x, y, z, yaw, o = {}) {
  const w = o.w || 0.32, d = o.d || 0.45, tilt = o.tilt ?? 0.38;
  const T = m4.compose([0, 0, 0], [tilt, 0, 0]);
  R.mover(x, y, z, yaw, (g) => { g.m('paper').c(o.col || [0.85, 0.8, 0.72]); g.surf(4, 1, (u, v) => [u * w, Math.sin(u * PI) * 0.03, d / 2 - v * d], { twoSided: true, facing: [0, 1, 0], uv: (u, v) => [u, v] }); }, (t) => {
    const per = o.per || 5, u = ((t + (o.ph || 0)) % per) / per, k = ease(u * 2.5);
    const a = u > 0.8 ? lerp(PI - 0.08, 0.08, ease((u - 0.8) * 5)) : lerp(0.08, PI - 0.08, k);
    return { matrix: m4.multiply(T, m4.compose([0, 0, 0], [0, 0, a])) };
  }, { key: 'library_page' + w + (o.col ? 'c' : '') });
}

/** Low glazed display table for manuscripts. */
export function displayCase(R, x, z, yaw, id) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.8, 0.8, 1.1);
    R.geo((g, rnd) => {
      g.m(OAK);
      for (const i of [-1, 1]) for (const j of [-1, 1]) g.lathe([[0.03, 0], [0.045, 0.08], [0.03, 0.15], [0.055, 0.4], [0.03, 0.62], [0.045, 0.7], [0.045, 0.8]], { x: i * 0.8, z: j * 0.32, seg: 8 });
      g.bmm(-0.82, 0.18, -0.33, 0.82, 0.22, 0.33, 0.01);
      g.bmm(-0.9, 0.78, -0.4, 0.9, 0.92, 0.4, 0.015);
      g.m('velvet_red'); fy(g, -0.85, -0.35, 0.85, 0.35, 0.925);
      g.m(BRASS); for (const i of [-1, 1]) for (const j of [-1, 1]) g.bx(i * 0.88 - 0.012, 0.92, j * 0.38 - 0.012, i * 0.88 + 0.012, 1.18, j * 0.38 + 0.012);
      for (const j of [-1, 1]) { g.bx(-0.89, 1.17, j * 0.38 - 0.012, 0.89, 1.195, j * 0.38 + 0.012); g.bx(j * 0.88 - 0.012, 1.17, -0.38, j * 0.88 + 0.012, 1.195, 0.38); }
      g.in(-0.4, 0.93, 0, [0.15, 0.1, 0], () => openBook(g, 0.24, 0.34, [0.3, 0.1, 0.05]));
      g.in(0.35, 0.93, 0.02, -0.2, () => tome(g, 0.26, 0.08, 0.36, [0.1, 0.14, 0.3], { clasp: true, metal: 'gold' }));
      g.m('parchment').rod([0.62, 0.96, -0.25], [0.75, 0.96, 0.2], 0.035, 0.035, 8);
      for (let i = 0; i < 3; i++) bookPile(g, -0.5 + i * 0.5, 0.22, 0, 3 + i, rnd);
      g.m('glass'); g.bx(-0.88, 0.92, -0.38, 0.88, 1.18, 0.38, 'y');
    });
  });
}

/** Card catalogue cabinet, back at z=0. */
export function catalogue(g, w = 1.8, h = 1.5) {
  const d = 0.55, hw = w / 2;
  g.m(OAK);
  for (const i of [-1, 1]) for (const z of [0.08, d - 0.08]) g.lathe([[0.03, 0], [0.05, 0.1], [0.035, 0.3], [0.05, 0.45]], { x: i * (hw - 0.08), z, seg: 8 });
  g.bmm(-hw, 0.45, 0, hw, h, d, 0.015);
  g.m(OAK2).bmm(-hw - 0.04, h, 0, hw + 0.04, h + 0.06, d + 0.05, 0.015);
  g.bmm(-hw - 0.02, 0.72, d - 0.02, hw + 0.02, 0.75, d + 0.03, 0.01);
  const nx = Math.round(w / 0.2), ny = Math.floor((h - 0.8) / 0.14), cw = (w - 0.08) / nx;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = -hw + 0.04 + i * cw, y = 0.78 + j * 0.14, pull = (i * 7 + j * 3) % 23 === 0 ? 0.22 : 0;
    g.m(OAK2).jit(0.2); fbox(g, x + 0.008, y + 0.008, d, x + cw - 0.008, y + 0.132, d + 0.02 + pull, 0.006);
    if (pull) { g.m('parchment'); fy(g, x + 0.03, d, x + cw - 0.03, d + pull, y + 0.134); }
    g.c(1).m(BRASS); fz(g, x + cw / 2 - 0.04, y + 0.07, x + cw / 2 + 0.04, y + 0.11, d + 0.022 + pull);
    g.bx(x + cw / 2 - 0.015, y + 0.03, d + 0.02 + pull, x + cw / 2 + 0.015, y + 0.045, d + 0.035 + pull, 'z');
    g.m('parchment'); fz(g, x + cw / 2 - 0.03, y + 0.078, x + cw / 2 + 0.03, y + 0.102, d + 0.024 + pull);
  }
  g.m(OAK2); for (let i = 0; i < 3; i++) fieldPanel(g, -hw + 0.06 + (i * (w - 0.12)) / 3, 0.5, -hw + 0.02 + ((i + 1) * (w - 0.12)) / 3, 0.69, d, 0.015, 0.03);
}
