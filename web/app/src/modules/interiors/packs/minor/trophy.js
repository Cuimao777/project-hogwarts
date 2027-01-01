// The Trophy Room.
import { candle } from '../../lib.js';
import { PI, HP, TAU, lerp, clamp, curve, opening, shift, sides, uOf, wallMap, stampAt, HOUSES, CANDLE, LAMPC, mul, ringV, band, annulusY, starRelief, ell, boss, limb, spindle, turned, finial, knob, scroll, leaf, rosette, pinnacle, fbox, panel, frameRect, wrapMould, bar2, circ, zAxis, fxAt, lines, eased, moverK, spriteI, motes, pooled, cloth } from './common.js';
import { shell, coffers, cornice, wainscotAll, doorSurrounds, windowSurrounds, floorBorder, medallion, runner, inscription, windowLight, pilaster, foil, eachWall } from './arch.js';
import { girandole, brassChandelier, banner, framed, drapes, candelabrum, torchere, lectern, candleGroup } from './fittings.js';
import { TROPHIES, GOLD, SILVER, BRONZE, ROSEGOLD, OLDGOLD, shieldG, statue, tableG, benchG } from './props.js';
import { artQuad } from './shader.js';

const WOOD = 'minor_mahog', DARK = 'minor_walnut';
const METALS = [GOLD, GOLD, GOLD, SILVER, SILVER, SILVER, OLDGOLD, BRONZE, ROSEGOLD];
const FLAT = new Set(['minor_salver', 'minor_charger', 'minor_shield', 'minor_medals']);
const CUPS = new Set(['minor_cup', 'minor_urncup', 'minor_chalice', 'minor_loving', 'minor_tankard', 'minor_ewer', 'minor_column_t', 'minor_figure', 'minor_wings']);
const SMALL = new Set(['minor_chalice', 'minor_tankard', 'minor_bowlcup', 'minor_knight', 'minor_crown', 'minor_loving']);
const TALL = [], FLATS = [], SM = [];

/** Crowd a shelf with trophies: a tall back row and a lower front row tucked between. */
function stock(R, rnd, x0, x1, y, z, hMax, o = {}) {
  if (!TALL.length) for (const t of TROPHIES) { if (FLAT.has(t.n)) FLATS.push(t); else { TALL.push(t); if (CUPS.has(t.n)) TALL.push(t); } if (SMALL.has(t.n)) SM.push(t); }
  const two = o.rows === 2, dep = o.dep || 0.5;
  const pickM = () => (o.metal && rnd() < 0.5 ? o.metal : rnd.pick(METALS));
  let x = x0 + 0.01 + rnd() * 0.03, last = null, k = 0;
  while (x < x1 - 0.12) {
    const flat = rnd() < (o.flat ?? 0.25);
    const pool = (flat ? FLATS : TALL).filter((t) => t.h * 0.8 <= hMax && t.w * 0.85 < x1 - x && t !== last);
    if (!pool.length) break;
    const t = rnd.pick(pool); last = t;
    const want = (o.s || 1.2) * (0.9 + rnd() * 0.4) * (t.h < 0.3 && !flat ? 1.3 : 1);
    const s = Math.min(hMax / t.h, want, (x1 - x) / t.w, (dep * (two ? 0.7 : 0.95)) / t.d);
    const w = t.w * s, cx = x + w / 2;
    const dz = two ? -dep * 0.2 + (flat ? -0.02 : rnd() * 0.04) : flat ? -0.06 * (o.zig ?? 1) - 0.02 : (k % 2 ? 0.07 : -0.06) * (o.zig ?? 1);
    R.prop(t.n, cx, y, z + dz, (rnd() - 0.5) * (flat ? 0.25 : 0.8), { s, tint: pickM() });
    x += w * (o.zig === 0 || flat ? 0.95 : 0.78) + (o.gap ?? 0.0) + rnd() * 0.03; k++;
  }
  if (two) {
    x = x0 + 0.05 + rnd() * 0.15; last = null;
    while (x < x1 - 0.12) {
      const t = rnd.pick(SM); if (t === last) continue; last = t;
      const s = Math.min((hMax * 0.5) / t.h, 0.8 + rnd() * 0.3), w = t.w * s;
      if (x + w > x1) break;
      R.prop(t.n, x + w / 2, y, z + dep * 0.24 + (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 1.2, { s, tint: pickM() });
      x += w + 0.02 + rnd() * 0.1;
    }
  }
}

/** Crystal display cabinet against the wall. */
function vitrine(R, x, w, o = {}) {
  const h = o.h || 2.6, d = o.d || 0.62, b = o.b ?? 0.7, n = o.n || 3, back = o.back || [0.05, 0.12, 0.09];
  const rnd = R.sub('vit' + (o.key || x + ':' + w));
  const nb = Math.max(1, Math.round(w / 1.3)), bw = w / nb, sh = (h - b) / n;
  R.solid(x, d / 2, w, d, h, 0, { walk: false });
  R.geo((g) => g.in(x, 0, 0, () => {
    const x0 = -w / 2, x1 = w / 2;
    // base cupboard
    g.m(WOOD); g.bx(x0, 0, 0, x1, b - 0.05, d, 'yzY');
    wrapMould(g, x0, x1, 0, d, 0, 'plinth', 0.03, 0.14);
    g.bmm(x0 - 0.03, b - 0.05, 0, x1 + 0.03, b, d + 0.04, 0.012);
    const nd = Math.max(1, Math.round(w / 0.65)), dw = w / nd;
    for (let i = 0; i < nd; i++) {
      const cx = x0 + (i + 0.5) * dw; g.m(WOOD); panel(g, cx, b / 2 + 0.05, d, dw - 0.1, b - 0.3, 0.016);
      g.m('minor_gilt').c(0.85); frameRect(g, cx - dw / 2 + 0.13, 0.28, cx + dw / 2 - 0.13, b - 0.18, d + 0.016, 0.012, 0.008); g.c(1);
      knob(g, cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.07), b * 0.62, d + 0.01, 0.014);
    }
    // velvet back and deck
    g.m('minor_velvet').c(back); g.vgrid(x0 + 0.02, b, x1 - 0.02, h, 0.03, 2, n * 2, (px, py) => 0.6 + 0.4 * Math.abs(Math.sin(((py - b) / sh) * PI)));
    g.hrect(x0 + 0.02, 0.03, x1 - 0.02, d - 0.02, b + 0.004); g.c(1);
    // slender gilt-bronze frame
    for (let i = 0; i <= nb; i++) {
      const px = clamp(x0 + i * bw, x0 + 0.025, x1 - 0.025), outer = i === 0 || i === nb;
      g.m(outer ? WOOD : 'minor_brass');
      const t = outer ? 0.028 : 0.014;
      g.bx(px - t, b, d - t * 2, px + t, h, d, 'yY');
      if (outer) { g.bx(px - t, b, 0, px + t, h, t * 2, 'yYz'); g.m('minor_gilt'); g.cyl(px, b + 0.05, d + 0.005, 0.016, 0.016, h - b - 0.1, 6, 0); for (const yy of [b, h - 0.08]) g.cyl(px, yy, d + 0.005, 0.026, 0.026, 0.08, 6); }
    }
    g.m('minor_brass');
    g.bx(x0, b, d - 0.03, x1, b + 0.03, d, 'y'); g.bx(x0, h - 0.03, d - 0.03, x1, h, d, 'Y');
    for (let i = 0; i < nb; i++) {
      const cx = x0 + (i + 0.5) * bw, aw = bw - 0.08;
      // arched glazing head
      const pts = shift(opening('segmental', aw, 0.22, 5, 0.2).slice(1, -1), cx, h - 0.24);
      bar2(g, pts, 0.016, 0.016, d - 0.015);
      if (n > 1) knob(g, cx + aw / 2 - 0.06, b + sh * 1.1, d, 0.013);
    }
    // glass shelves with bright edges
    for (let j = 1; j < n; j++) {
      const y = b + j * sh;
      g.m('minor_glass'); g.hrect(x0 + 0.04, 0.04, x1 - 0.04, d - 0.05, y - 0.005);
      g.m('minor_glassedge'); g.vrect(x0 + 0.04, y - 0.016, x1 - 0.04, y, d - 0.05);
      g.m('minor_brass'); g.bx(x0 + 0.04, y - 0.02, 0.03, x1 - 0.04, y, 0.05, 'z');
      for (const s of [-1, 1]) g.bx(s * (w / 2 - 0.04) - 0.01, y - 0.02, 0.04, s * (w / 2 - 0.04) + 0.01, y, d - 0.05);
    }
    // glazing
    g.m('minor_glass'); g.vrect(x0 + 0.04, b + 0.02, x1 - 0.04, h - 0.02, d - 0.015);
    for (const s of [-1, 1]) g.face([s * (w / 2 - 0.025), b, 0.05], [s * (w / 2 - 0.025), b, d - 0.05], [s * (w / 2 - 0.025), h, d - 0.05], [s * (w / 2 - 0.025), h, 0.05], [s, 0, 0]);
    // crown
    g.m(WOOD); g.bx(x0 - 0.01, h, 0, x1 + 0.01, h + 0.16, d + 0.01, 'z');
    wrapMould(g, x0 - 0.01, x1 + 0.01, 0, d + 0.01, h + 0.06, 'cornice', 0.07, 0.12);
    g.m('minor_gilt').c(0.8).mould(x0, x1, h + 0.02, 'torus', 0.015, 0.025, d + 0.01); g.c(1);
    g.m('minor_lamplow').c(1, 0.75, 0.5); g.hrect(x0 + 0.1, d - 0.14, x1 - 0.1, d - 0.1, h - 0.004, false); g.c(1);
    if (o.crest !== false) {
      g.m('minor_gilt');
      for (const s of [-1, 1]) finial(g, s * (w / 2 - 0.03), h + 0.18, d - 0.02, 0.2, 0.035, 6);
      if (o.arms) { g.in(0, h + 0.18, d - 0.12, () => { g.in(0, 0.24, 0, () => shieldG(g, o.arms, 0.4, 0.5, 'minor_gilt')); g.m('minor_gilt'); for (const s of [-1, 1]) { limb(g, [[s * 0.15, 0.05, 0], [s * 0.4, 0.12, 0], [s * 0.6, 0.04, 0]], 0.02, 0.012, 5); scroll(g, s * 0.62, 0.1, 0, 0.06, 0.014, -HP, s, 1.2, 4); } }); }
      else { g.m(WOOD); const cw = Math.min(w * 0.6, 1.2); g.prism(circ(0, h + 0.17, cw / 2, 10, 0, PI, 0.2), d - 0.12, d - 0.06, { bevel: 0.01 }); g.m('minor_gilt'); for (let i = 0; i <= 6; i++) leaf(g, 0, h + 0.19, d - 0.06, 0.25 + (i / 6) * (PI - 0.5), 0.17, 0.035, 0.02, 3); }
    }
  }));
  for (let i = 0; i < nb; i++) for (let j = 0; j < n; j++) {
    const xa = x - w / 2 + i * bw + 0.05, y = b + j * sh + (j ? 0 : 0.005);
    stock(R, rnd, xa, xa + bw - 0.1, y, d * 0.5, sh - (j === n - 1 ? 0.08 : 0.04), { metal: o.metal, flat: j === 1 ? 0.45 : 0.22, rows: 2, dep: d - 0.1 });
    // a soft wash on the velvet behind each shelf
    if (!R.dry) R.glow(xa + bw / 2 - 0.05, y + sh * 0.6, 0.04, Math.min(0.6, bw * 0.5), [0, 0, 1], [1, 0.7, 0.4], 0.012);
  }
  if (o.light) R.light(x, 3.4, d + 1.9, { i: o.light * 1.8, r: o.r || 6.5, color: LAMPC, flicker: 0.02, size: 1.2, vol: 0, dir: [0, -1, -1.05], angle: 48 });
}

/** Low table vitrine for medals. */
function medalTable(R, x, z, yaw, w, key) {
  const d = 0.8, h = 0.82, rnd = R.sub(key);
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, w, d, 1.15, 0, { walk: false });
    R.geo((g, r2) => {
      tableG(g, w, d, h, WOOD, { drawers: 2 });
      g.m('minor_velvet').c(0.28, 0.03, 0.04); g.prism([[-w / 2 + 0.06, h], [w / 2 - 0.06, h], [w / 2 - 0.06, h + 0.03], [-w / 2 + 0.06, h + 0.03]], -d / 2 + 0.06, d / 2 - 0.06);
      g.in(0, h + 0.03, 0, HP, () => g.prism([[-0.3, 0], [0.3, 0], [0, 0.14]], -w / 2 + 0.1, w / 2 - 0.1)); g.c(1);
      // rows of medals on both slopes
      const cnt = Math.floor((w - 0.3) / 0.13);
      for (const s of [-1, 1]) g.in(0, h + 0.1, s * 0.15, [0, s > 0 ? 0 : PI, 0], () => g.in(0, 0, 0, [-(HP - 0.436), 0, 0], () => {
        for (let i = 0; i < cnt; i++) {
          const mx = (i - (cnt - 1) / 2) * 0.13, H = HOUSES[(r2() * 4) | 0];
          g.m('minor_cloth').c(mul(H.cloth, 1.6)); g.vrect(mx - 0.018, 0.0, mx + 0.018, 0.12, 0.006);
          g.m(r2.pick(['minor_gold', 'minor_silver', 'minor_gold', 'minor_bronze'])).c(1);
          stampAt(g, 'medal' + g.matName + (i % 3), (q) => { q.m(g.matName); zAxis(q, 0, 0, 0, () => q.lathe([[0.04, 0], [0.04, 0.01], [0.032, 0.01], [0.03, 0.006], [0, 0.008]], { seg: 12 })); starRelief(q, 0, 0, 0.008, 0.024, [5, 8, 6][i % 3], 0.5, 0.008); }, mx, -0.04, 0.004);
        }
      }));
      const top = h + 0.36, hw = w / 2 - 0.03, hd = d / 2 - 0.03;
      g.m('minor_brass');
      for (const i of [-1, 1]) for (const j of [-1, 1]) { g.bx(i * hw - 0.012, h, j * hd - 0.012, i * hw + 0.012, top, j * hd + 0.012, 'yY'); finial(g, i * hw, top, j * hd, 0.08, 0.018, 6); }
      for (const y of [h + 0.012, top]) { for (const j of [-1, 1]) g.bx(-hw, y - 0.012, j * hd - 0.012, hw, y + 0.012, j * hd + 0.012); for (const i of [-1, 1]) g.bx(i * hw - 0.012, y - 0.012, -hd, i * hw + 0.012, y + 0.012, hd); }
      g.m('minor_glass'); g.bx(-hw, h, -hd, hw, top, hd, 'y');
    });
    void rnd;
  });
}

/** Freestanding four-sided crystal case. */
function island(R, x, z, yaw, key, house) {
  const w = 2.2, d = 0.9, b = 0.75, h = 2.15, rnd = R.sub(key);
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, w, d, h, 0, { walk: false });
    R.geo((g) => {
      g.m(WOOD); g.bx(-w / 2, 0, -d / 2, w / 2, b - 0.05, d / 2, 'yY');
      wrapMould(g, -w / 2, w / 2, -d / 2, d / 2, 0, 'plinth', 0.03, 0.14, true);
      g.bmm(-w / 2 - 0.04, b - 0.05, -d / 2 - 0.04, w / 2 + 0.04, b, d / 2 + 0.04, 0.012);
      for (const s of [0, PI]) g.in(0, 0, 0, s, () => { for (let i = 0; i < 3; i++) { const cx = (i - 1) * (w / 3); g.m(WOOD); panel(g, cx, b / 2 + 0.05, d / 2, w / 3 - 0.12, b - 0.32, 0.016); g.m('minor_gilt'); rosette(g, cx, b / 2 + 0.05, d / 2 + 0.016, 0.07, 6); } });
      for (const s of [-1, 1]) g.in(0, 0, 0, s * HP, () => { g.m(WOOD); panel(g, 0, b / 2 + 0.05, w / 2, d - 0.16, b - 0.32, 0.016); });
      g.m('minor_velvet').c(mul(house.cloth, 0.7)); g.hrect(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, b + 0.004);
      g.bx(-w / 2 + 0.25, b, -0.02, w / 2 - 0.25, 1.45, 0.02, 'y'); g.c(1);
      g.m('minor_brass'); g.bb(0, 1.46, 0, w - 0.48, 0.025, 0.06, 0.006);
      for (const i of [-1, 1]) for (const j of [-1, 1]) { g.cyl(i * (w / 2 - 0.02), b, j * (d / 2 - 0.02), 0.02, 0.02, h - b, 8, 0); g.ball(i * (w / 2 - 0.02), b + 0.7, j * (d / 2 - 0.02), 0.03, 6); }
      g.bx(-0.01, b, d / 2 - 0.03, 0.01, h, d / 2 - 0.01, 'yY'); g.bx(-0.01, b, -d / 2 + 0.01, 0.01, h, -d / 2 + 0.03, 'yY');
      for (const y of [1.45]) { g.m('minor_glass'); g.hrect(-w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.04, y - 0.005); g.m('minor_brass'); g.bx(-w / 2 + 0.04, y - 0.02, -d / 2 + 0.04, w / 2 - 0.04, y, d / 2 - 0.04, 'yY'); }
      g.m('minor_glass'); g.bx(-w / 2 + 0.02, b, -d / 2 + 0.02, w / 2 - 0.02, h, d / 2 - 0.02, 'yY');
      g.m(WOOD); g.bx(-w / 2, h, -d / 2, w / 2, h + 0.14, d / 2); wrapMould(g, -w / 2, w / 2, -d / 2, d / 2, h + 0.02, 'cornice', 0.07, 0.13, true);
      g.m('minor_gilt'); for (const i of [-1, 1]) for (const j of [-1, 1]) finial(g, i * (w / 2 - 0.04), h + 0.15, j * (d / 2 - 0.04), 0.2, 0.035, 6);
      g.m('minor_lamplow').c(1, 0.75, 0.5); g.hrect(-w / 2 + 0.2, -0.03, w / 2 - 0.2, 0.03, h - 0.004, false); g.c(1);
    });
    const hm = house.metal === 'minor_gold' ? GOLD : house.metal === 'minor_silver' ? SILVER : OLDGOLD;
    for (const s of [0, PI]) R.at(0, 0, 0, s, () => {
      stock(R, rnd, -w / 2 + 0.08, w / 2 - 0.08, b + 0.005, 0.23, 0.62, { metal: hm, flat: 0.4, rows: 2, dep: 0.36, s: 1.25 });
      stock(R, rnd, -w / 2 + 0.1, w / 2 - 0.1, 1.45, 0.2, 0.64, { flat: 0, s: 1.25, zig: 0.8, dep: 0.36, metal: hm });
    });
  });
}

/** The great cup. */
function greatCup(g) {
  g.m('minor_gold');
  g.lathe([[0.24, 0], [0.24, 0.03], [0.2, 0.06], [0.12, 0.1], [0.07, 0.18], [0.055, 0.26], [0.1, 0.31], [0.11, 0.35], [0.1, 0.39], [0.055, 0.44], [0.07, 0.5], [0.16, 0.56], [0.25, 0.66], [0.3, 0.8], [0.31, 0.95], [0.3, 1.05], [0.34, 1.14], [0.35, 1.17], [0.33, 1.175], [0.29, 1.05], [0.26, 0.8], [0.15, 0.64], [0, 0.6]], { seg: 64, crease: 50, rmod: (t, v, y) => (y > 0.52 && y < 0.85 ? 1 + 0.035 * Math.cos(t * TAU * 16) : 1) });
  g.torus(0, 0.82, 0, 0.305, 0.014, 32, 5); g.torus(0, 1.04, 0, 0.305, 0.012, 32, 5); g.torus(0, 0.06, 0, 0.21, 0.015, 24, 5);
  for (const s of [-1, 1]) {
    limb(g, [[s * 0.3, 1.08, 0], [s * 0.42, 1.3, 0], [s * 0.54, 1.28, 0], [s * 0.56, 1.08, 0], [s * 0.46, 0.86, 0], [s * 0.36, 0.7, 0], [s * 0.2, 0.6, 0]], 0.03, 0.022, 8, 4);
    scroll(g, s * 0.47, 1.2, 0, 0.07, 0.016, HP, -s, 1.2, 5);
    scroll(g, s * 0.33, 0.6, 0, 0.06, 0.014, HP, s, 1.1, 5);
    for (let i = 0; i < 4; i++) leaf(g, s * 0.5, 0.95 + i * 0.07, 0.02, s > 0 ? 0.6 + i * 0.3 : PI - 0.6 - i * 0.3, 0.12, 0.03, 0.02, 3);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + PI / 8;
    g.in(Math.cos(a) * 0.312, 0.93, Math.sin(a) * 0.312, Math.atan2(Math.cos(a), Math.sin(a)), () => {
      g.m('minor_gold'); ringV(g, 0, 0, 0.005, 0.06, 0.01, 14, 4);
      g.m('minor_gem').c(HOUSES[i % 4].gem); boss(g, 0, 0, 0, 0.045, 0.05, 0.03, 10); g.c(1);
    });
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.m('minor_gem').c(HOUSES[i % 4].gem); g.ball(Math.cos(a) * 0.11, 0.35, Math.sin(a) * 0.11, 0.022, 6); }
  g.c(1);
}

function centrepiece(R, x, z) {
  R.at(x, 0, z, 0, () => {
    const oct = (r) => circ(0, 0, r, 8, PI / 8, PI / 8 + TAU).slice(0, 8);
    R.post(0, 0, 1.25, 1.2, { walk: false });
    R.geo((g) => {
      g.m('minor_marbled'); g.slab(oct(1.35), 0, 0.16, { bevel: 0.02 }); g.slab(oct(1.12), 0.16, 0.32, { bevel: 0.02 });
      g.m('minor_marble').c(0.8); g.slab(oct(0.78), 0.32, 0.42, { bevel: 0.02 }); g.slab(oct(0.66), 0.42, 1.05); g.slab(oct(0.74), 1.05, 1.12, { bevel: 0.02 }); g.slab(oct(0.82), 1.12, 1.2, { bevel: 0.02, bottom: true }); g.c(1);
      g.m('minor_gilt'); g.slab(oct(0.675), 0.98, 1.02, { top: false }); g.slab(oct(0.675), 0.45, 0.49, { top: false });
      const ap = 0.66 * Math.cos(PI / 8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.in(Math.cos(a) * ap, 0.735, Math.sin(a) * ap, Math.atan2(Math.cos(a), Math.sin(a)), () => {
          if (i % 2 === 0) g.in(0, 0, 0.03, () => shieldG(g, 'arms_' + HOUSES[i / 2].id, 0.32, 0.4, 'minor_gilt'));
          else { g.m('minor_gilt'); rosette(g, 0, 0, 0, 0.14, 8); }
        });
      }
      g.m('minor_velvet').c(0.3, 0.03, 0.04); g.lathe([[0.5, 1.2], [0.5, 1.24], [0.46, 1.27], [0, 1.27]], { seg: 24 }); g.c(1);
      // crystal lantern
      const r = 0.74, y0 = 1.2, y1 = 2.85, P = oct(r);
      g.m('minor_gilt');
      for (let i = 0; i < 8; i++) {
        const [px, pz] = P[i], [qx, qz] = P[(i + 1) % 8];
        g.m('minor_gilt'); g.cyl(px, y0, pz, 0.022, 0.02, y1 - y0, 8, 0);
        g.lathe([[0.04, y0], [0.04, y0 + 0.05], [0.022, y0 + 0.1]], { x: px, z: pz, seg: 8 }); g.lathe([[0.022, y1 - 0.1], [0.04, y1 - 0.04], [0.04, y1]], { x: px, z: pz, seg: 8 });
        finial(g, px, y1 + 0.08, pz, 0.26, 0.035, 6);
        const L = Math.hypot(qx - px, qz - pz), mx = (px + qx) / 2, mz = (pz + qz) / 2;
        g.in(mx, 0, mz, Math.atan2(mx, mz), () => {
          g.m('minor_gilt'); bar2(g, shift(opening('gothic', L - 0.04, 0.5, 6, 0.42).slice(1, -1), 0, y1 - 0.5), 0.022, 0.022, 0);
          g.bb(0, y1 + 0.04, 0, L + 0.02, 0.08, 0.05, 0.01); g.bb(0, y0 + 0.02, 0, L, 0.04, 0.04, 0.008);
          g.m('minor_glass'); g.vrect(-L / 2, y0, L / 2, y1, 0);
        });
        // dome ribs
        g.m('minor_gilt'); g.tube(curve(8, (t) => { const k = Math.cos(t * HP) * (1 - 0.1 * t); return [px * k, y1 + 0.08 + Math.sin(t * HP) * 0.62, pz * k]; }), 0.016, { seg: 5 });
      }
      g.m('minor_gilt'); g.lathe([[0.1, y1 + 0.66], [0.12, y1 + 0.72], [0.05, y1 + 0.8]], { seg: 10 }); finial(g, 0, y1 + 0.8, 0, 0.4, 0.07, 8);
      // velvet rope
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + PI / 8, b = a + TAU / 8, rr = 1.75;
        const A = [Math.cos(a) * rr, 0, Math.sin(a) * rr], B = [Math.cos(b) * rr, 0, Math.sin(b) * rr];
        stampAt(g, 'stanchion', (q) => { q.m('minor_brass'); q.lathe([[0.13, 0], [0.13, 0.02], [0.04, 0.07], [0.022, 0.12], [0.02, 0.85], [0.035, 0.88], [0.02, 0.9]], { seg: 10 }); q.ball(0, 0.94, 0, 0.045, 8); }, A[0], 0, A[2]);
        g.m('minor_velvet').c(0.35, 0.03, 0.04); g.sag([A[0], 0.86, A[2]], [B[0], 0.86, B[2]], 0.2, 0.022, 8, 6); g.c(1);
      }
    });
    R.post(0, 0, 1.8, 0.95, { walk: false, shadow: false });
    const st = R.state('cup', { on: false, spin: 0 });
    const fx = fxAt(R, 0, 2.2, 0);
    const glow = R.light(0, 4.3, 0, { i: 8, r: 6, color: [1, 0.75, 0.4], mode: 'always', flicker: 0.05, vol: 0.3 });
    glow.on = st.on ? 1 : 0;
    const sp = R.sprite('sparkle', 0, 2.1, 0, 0.7, 1.2, { color: [1, 0.8, 0.45], i: st.on ? 1 : 0.12, always: true });
    R.mover(0, 1.27, 0, 0, greatCup, (t, dt, m) => {
      const k = eased(m, st.on ? 1 : 0, dt, 0.8);
      st.spin += dt * (0.12 + k * 0.9);
      glow.on = k; spriteI(R.W, sp, 0.12 + k * 0.9);
      return { ry: st.spin, y: k * 0.12 + Math.sin(t * 1.5) * 0.015 * k, s: 0.95 };
    }, { key: 'minor_greatcup' });
    R.use(0, 1.9, 0, '瞻仰学院杯 Admire the House Cup', (c, s) => {
      st.on = !st.on; fx.sound(st.on ? 'magic_chime' : 'clink', 0.6); if (st.on) { fx.burst('sparkle', [1, 0.8, 0.4], 1.4); fx.sound('cheer', 0.25); }
      lines(fx, s, [['学院杯缓缓升起，宝石里流转着四个学院的颜色。', 'The House Cup rises, its gems alive with the colours of all four houses.'], ['杯座上刻满了几百年来获胜学院的名字。', 'Centuries of winning houses are engraved around its foot.'], ['金杯落回天鹅绒上，光彩渐渐平息。', 'The cup settles back onto the velvet and its glow subsides.']]);
    }, { id: 'cup', r: 1.0 });
    R.light(1.6, 4.6, -1.8, { i: 18, r: 8, color: [1, 0.8, 0.58], dir: [-1.6, -2.6, 1.8], angle: 24, size: 0.6, flicker: 0, vol: 0.5 });
    R.light(-1.8, 3.6, 1.6, { i: 6, r: 5, color: [1, 0.75, 0.5], flicker: 0.02, size: 1.0, vol: 0 });
  });
}

/** Tiered reredos of trophies on the far wall. */
function reredos(R, w) {
  const hw = w / 2;
  R.solid(0, 0.45, w, 0.9, 3, 0, { walk: false });
  const rnd = R.sub('reredos');
  const tiers = [[0.85, 0.85, 0.62], [1.5, 0.6, 0.4], [2.15, 0.36, 0.2]];
  R.geo((g) => {
    g.m(DARK); g.bx(-hw, 0, 0, hw, 0.8, 0.9, 'yzY'); wrapMould(g, -hw, hw, 0, 0.9, 0, 'plinth', 0.04, 0.16);
    g.bmm(-hw - 0.04, 0.8, 0, hw + 0.04, 0.85, 0.94, 0.012);
    for (let i = 0; i < 5; i++) { const cx = -hw + ((i + 0.5) * w) / 5; g.m(WOOD); panel(g, cx, 0.48, 0.9, w / 5 - 0.12, 0.52, 0.018); if (i === 2) artQuad(g, 'plaque', cx - 0.2, 0.4, cx + 0.2, 0.6, 0.925); else { g.m('minor_gilt'); rosette(g, cx, 0.48, 0.918, 0.1, 8); } }
    const iw = hw - 0.4;
    g.m('minor_velvet').c(0.26, 0.03, 0.04);
    g.hrect(-iw, 0.05, iw, 0.88, 0.855);
    g.bx(-iw + 0.1, 0.85, 0.05, iw - 0.1, 1.5, 0.58, 'yz'); g.bx(-iw + 0.3, 1.5, 0.05, iw - 0.3, 2.15, 0.34, 'yz'); g.c(1);
    g.m('minor_gilt'); g.bb(0, 1.5, 0.58, iw * 2 - 0.18, 0.03, 0.03, 0.008); g.bb(0, 2.15, 0.34, iw * 2 - 0.58, 0.03, 0.03, 0.008);
    // arched back
    const aw = iw * 2, ah = 3.5, pts = shift(opening('gothic', aw, ah, 10, 1.3), 0, 0.85);
    g.m('minor_wallblue').c(0.9); g.fill(pts, 0.03); g.c(1);
    g.m(DARK); g.wallHole(-hw, hw, 0.85, 4.55, pts, 0.3, { depth: 0.28, aoIn: 0.6 });
    for (const s of [-1, 1]) g.face([s * hw, 0.85, 0], [s * hw, 0.85, 0.3], [s * hw, 4.55, 0.3], [s * hw, 4.55, 0], [s, 0, 0]);
    g.archMould(pts, 'archivolt', 0.2, 0.1, 0.3);
    g.m('minor_gilt'); g.archMould(pts, 'archivoltS', 0.05, 0.05, 0.36);
    g.m(DARK); wrapMould(g, -hw, hw, 0, 0.3, 4.5, 'cornice', 0.12, 0.18); g.hrect(-hw, 0, hw, 0.3, 4.68);
    for (const s of [-1, 1]) {
      const px = s * (hw - 0.12);
      g.m(DARK); fbox(g, px - 0.12, 0.85, 0.3, px + 0.12, 4.5, 0.42, 0.02);
      g.m('minor_gilt'); g.cyl(px, 1.0, 0.44, 0.035, 0.035, 3.3, 8, 0); for (const y of [0.95, 2.6, 4.25]) g.cyl(px, y, 0.44, 0.055, 0.055, 0.1, 8, 3);
      pinnacle(g, px, 4.68, 0.3, 0.5, 0.12);
      rosette(g, s * (hw - 0.65), 4.1, 0.3, 0.2, 8);
    }
    g.in(0, 3.55, 0.1, () => { shieldG(g, 'crest', 0.8, 1.0, 'minor_gilt'); g.m('minor_gilt'); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; spindle(g, [Math.cos(a) * 0.45, Math.sin(a) * 0.5, -0.04], [Math.cos(a) * (i % 2 ? 0.7 : 0.85), Math.sin(a) * (i % 2 ? 0.68 : 0.75), -0.04], 0.035, 4, { sz: 0.3, up: [0, 0, 1] }); } });
  });
  const iw = hw - 0.45;
  stock(R, rnd, -iw, iw, 0.855, 0.74, 0.6, { flat: 0.15, zig: 0.3, dep: 0.3 });
  stock(R, rnd, -iw + 0.1, iw - 0.1, 1.5, 0.46, 0.62, { flat: 0.1, zig: 0.2, s: 1.15, dep: 0.26 });
  R.prop('minor_urncup', 0, 2.15, 0.2, 0, { s: 1.45, tint: GOLD });
  stock(R, rnd, -iw + 0.3, -0.3, 2.15, 0.2, 0.75, { flat: 0, zig: 0.2, s: 1.25, metal: GOLD, dep: 0.28 });
  stock(R, rnd, 0.3, iw - 0.3, 2.15, 0.2, 0.75, { flat: 0, zig: 0.2, s: 1.25, metal: SILVER, dep: 0.28 });
  void tiers;
  R.light(0, 3.6, 2.6, { i: 30, r: 8, color: [1, 0.8, 0.58], dir: [0, -0.55, -1], angle: 42, size: 0.5, flicker: 0.02, vol: 0.2 });
}

function champion(R, x, z, yaw, pose, mat, o = {}) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 0.8, 0.8, 2.5, 0, { walk: false });
    R.geo((g) => {
      g.m('minor_marbled'); g.blk(0, 0, 0, 0.86, 0.18, 0.86, 0.02, { skip: 'y' }); g.blk(0, 0.18, 0, 0.76, 0.08, 0.76, 0.025);
      g.m('minor_marble').c(0.75); g.blk(0, 0.26, 0, 0.64, 0.62, 0.64, 0.015); g.c(1);
      g.m('minor_marbled'); g.blk(0, 0.88, 0, 0.74, 0.06, 0.74, 0.02); g.blk(0, 0.94, 0, 0.8, 0.08, 0.8, 0.015);
      artQuad(g, 'plaque', -0.16, 0.5, 0.16, 0.66, 0.325);
      stampAt(g, `champ${pose}${mat}`, (q) => { q.m(mat); statue(q, pose, o); }, 0, 1.02, 0, 0, 0.95);
    });
  });
}

function build(R) {
  const S = sides(R), M = { n: wallMap(R, S.n), s: wallMap(R, S.s), e: wallMap(R, S.e), w: wallMap(R, S.w) };
  const CZ = 0.4;

  // ---- architecture
  coffers(R, { cell: 2.45, dep: 0.34, mat: DARK, panel: 'minor_navy', orn: 'minor_gilt', star: true });
  cornice(R, { top: R.h - 0.3, h: 0.26, d: 0.16, mat: DARK, gilt: 'minor_gilt', dentil: true });
  doorSurrounds(R, { mat: 'minor_trim', mw: 0.3, hood: true, key: true });
  windowSurrounds(R, { mat: 'minor_trim', mw: 0.2 });
  floorBorder(R, 0, 0.9, 'minor_walnut', { tint: [0.8, 0.8, 0.8] });
  floorBorder(R, 0.9, 0.12, 'minor_ebony');
  floorBorder(R, 1.06, 0.03, 'minor_inlay', { y: 0.008 });
  R.geo((g) => { medallion(g, 0, CZ, 3.0, { n: 16, ground: 'minor_marble', gt: [0.36, 0.34, 0.31] }); runner(g, [[0, R.z0 + 0.5], [0, CZ - 3.1]], 1.7, 'minor_runner'); });

  // ---- far wall: reredos between the windows
  const wins = R.windows.slice().sort((a, b) => a.x - b.x);
  const gx0 = wins[0] ? wins[0].x + wins[0].w / 2 + 0.45 : -3.2, gx1 = wins[1] ? wins[1].x - wins[1].w / 2 - 0.45 : 1.2;
  const rw = Math.min(4.2, gx1 - gx0), rx = (gx0 + gx1) / 2, ru = uOf(S.s, rx, R.z1);
  M.s.take(ru - rw / 2, ru + rw / 2, 0, 5.4);
  S.s.at(ru, () => reredos(R, rw));
  for (const w of R.windows) drapes(R, w, { w: 0.5, gap: 0.22, tint: [0.05, 0.08, 0.22], top: 5.0 });

  centrepiece(R, 0, CZ);

  // ---- wall cases
  const backs = [[0.22, 0.03, 0.035], [0.03, 0.12, 0.07], [0.04, 0.07, 0.2], [0.2, 0.13, 0.03]];
  let hi = 0;
  const fillWall = (w, map, o = {}) => {
    for (const [a, b] of map.spans(0, 2.8, { m: 0.35, edge: o.edge ?? 0.75, min: 1.1 })) {
      const L = b - a, n = Math.max(1, Math.round(L / 3.0)), seg = L / n;
      for (let i = 0; i < n; i++) {
        const u = a + (i + 0.5) * seg, cw = Math.min(seg - (n > 1 ? 0.7 : 0.1), 2.8), H = HOUSES[hi % 4], k = hi++;
        map.take(u - cw / 2, u + cw / 2, 0, 3.2);
        w.at(u, () => {
          vitrine(R, 0, cw, { key: 'v' + k, back: backs[k % 4], arms: 'arms_' + H.id, metal: [GOLD, SILVER, BRONZE, OLDGOLD][k % 4], light: k % 2 === 0 ? 7 : 0, crest: true });
        });
        if (i > 0) { const pu = a + i * seg; map.take(pu - 0.25, pu + 0.25, 0, 5); w.at(pu, () => { R.geo((g) => pilaster(g, 0, 0, R.h - 0.56, 0.36, 0.1, { mat: DARK, capMat: 'minor_gilt' })); girandole(R, 0, 2.0, { z: 0.12, light: 7, n: 2 }); }); }
      }
    }
    // low cases beneath portraits
    const low = map.spans(0, 1.5, { m: 0.3, edge: o.edge ?? 0.75, min: 1.0, skip: ['portrait'] });
    for (const [a, b] of low) {
      const top = map.above(a, b, 0.5, 0.1), u = (a + b) / 2, cw = Math.min(b - a, 3.2), k = hi++;
      if (top < 1.3) continue;
      map.take(u - cw / 2, u + cw / 2, 0, 1.6);
      w.at(u, () => vitrine(R, 0, cw, { key: 'l' + k, h: Math.min(1.55, top - 0.35), b: 0.7, n: 1, crest: false, back: backs[k % 4], light: 5 }));
    }
  };

  // statues flanking the far corners and the door
  const east = wins[1] ? (wins[1].x + wins[1].w / 2 + R.x1) / 2 : 5.3;
  champion(R, east + 0.3, R.z1 - 0.8, PI + 0.3, 1, 'minor_bronze', { cup: true, wreath: true, long: false });
  M.s.take(uOf(S.s, east + 0.3, R.z1) - 0.8, uOf(S.s, east + 0.3, R.z1) + 0.8, 0, 5);
  S.s.at(uOf(S.s, east + 0.3, R.z1), () => R.geo((g) => banner(g, 'banner_school', 0, 4.75, 1.5, { h: 3.0 })));
  R.light(east - 0.6, 3.8, R.z1 - 2.6, { i: 14, r: 6, color: LAMPC, dir: [0.9, -1.8, 1.8], angle: 30, flicker: 0, vol: 0.1 });
  champion(R, R.x0 + 0.85, R.z1 - 0.85, PI * 0.75, 0, 'minor_sculpt', { beard: true, hat: true });
  R.light(R.x0 + 2.4, 3.8, R.z1 - 2.4, { i: 8, r: 5, color: LAMPC, dir: [-1.5, -1.8, 1.5], angle: 30, flicker: 0, vol: 0 });
  M.s.take(uOf(S.s, R.x0 + 1, R.z1) - 1, uOf(S.s, R.x0 + 1, R.z1) + 1); M.w.take(uOf(S.w, R.x0, R.z1 - 0.8) - 0.8, uOf(S.w, R.x0, R.z1 - 0.8) + 0.8, 0, 3);
  champion(R, R.x0 + 0.85, R.z0 + 0.85, PI * 0.25, 2, 'minor_sculpt', { wreath: true });
  M.n.take(-7.4, -5.9, 0, 3.2); M.w.take(uOf(S.w, R.x0, R.z0 + 0.8) - 0.8, uOf(S.w, R.x0, R.z0 + 0.8) + 0.8, 0, 3);

  // honour boards and banners beside the door
  for (const s of [-1, 1]) {
    const u = s * 1.95;
    if (M.n.free(u, 0.6, 0.5, 4.8)) { M.n.take(u - 0.6, u + 0.6); S.n.at(u, () => { R.geo((g) => banner(g, 'banner_' + HOUSES[s < 0 ? 0 : 1].id, 0, 4.6, 1.15)); }); }
  }
  for (const s of [-1, 1]) torchere(R, s * 1.75, R.z0 + 0.45, { light: s < 0 ? 9 : 0 });
  S.n.at(0, () => R.geo((g) => { g.in(0, 4.05, 0.06, () => shieldG(g, 'crest', 0.7, 0.88, 'minor_gilt')); }));
  M.n.take(-0.5, 0.5, 3, 5);
  // polishing station for detentions
  {
    const u = 4.6; M.n.take(u - 1.6, u + 1.6, 0, 5);
    S.n.at(u, () => {
      R.geo((g) => { framed(g, 'honours', -0.75, 2.6, 1.15, { mat: DARK, f: 0.1, inner: 'minor_gilt' }); framed(g, 'honours', 0.75, 2.6, 1.15, { mat: DARK, f: 0.1, inner: 'minor_gilt', tint: [0.9, 0.85, 0.8] }); g.in(0, 0, 0.5, () => tableG(g, 2.2, 0.75, 0.8, 'minor_oak', { drawers: 2 })); });
      R.solid(0, 0.5, 2.2, 0.75, 0.8);
      R.prop('minor_cup', -0.7, 0.8, 0.45, 0.4, { s: 1.3, tint: [0.55, 0.52, 0.48] });
      R.prop('minor_tankard', 0.15, 0.8, 0.6, 2, { s: 1.2, tint: SILVER });
      R.prop('minor_salver', 0.6, 0.8, 0.35, -0.3, { s: 1.2, tint: SILVER });
      R.movable('minor_chalice', -0.25, 0.8, 0.65, 0, { s: 1.2, tint: GOLD });
      R.geo(() => { const g = R.d; g.m('minor_cloth').c(0.5, 0.45, 0.38); g.surf(6, 6, (a, b) => [-0.1 + a * 0.3 - 0.3, 0.805 + 0.02 * Math.sin(a * 9) * Math.sin(b * 7) + 0.02, 0.3 + b * 0.25], { facing: [0, 1, 0] }); g.c(1); g.m('minor_enamel').c(0.2, 0.3, 0.5); g.cyl(0.9, 0.8, 0.7, 0.05, 0.05, 0.08, 10); g.c(1); });
      candle(R, -0.95, 0.8, 0.3, { light: 3.5 });
      R.movable('stool', 0.3, 0, 1.35, 0.5);
      R.prop('bucket', 1.45, 0, 0.4, 0);
      R.breakable('urn', -1.5, 0, 0.4, 0, { s: 1.0 });
      const fx = fxAt(R, -0.7, 1.2, 0.5);
      R.use(-0.7, 1.2, 0.5, '擦拭奖杯 Polish the trophy', (c, s) => { fx.sound('clink', 0.5); fx.burst('sparkle', [0.9, 0.9, 1], 0.6); lines(fx, s, [['“对学校的特殊贡献奖”。擦了二十遍，还是不够亮。', '"Special Award for Services to the School." Polished twenty times and still not bright enough.'], ['不许用魔法——这是管理员定的规矩。', 'No magic allowed. That is the caretaker\'s rule.']]); }, { id: 'polish', r: 0.5 });
      R.light(0, 3.6, 1.6, { i: 7, r: 5, color: LAMPC, flicker: 0.02, vol: 0 });
    });
  }

  fillWall(S.w, M.w); fillWall(S.e, M.e); fillWall(S.n, M.n, { edge: 0.3 });
  wainscotAll(R, 1.1, { mat: DARK, skip: ['armour'], gilt: 'minor_gilt' });

  // shields and crossed pennants high on the side walls
  for (const w of [S.w, S.e]) {
    const map = wallMap(R, w); let k = w === S.w ? 0 : 2;
    for (let u = -4.6; u <= 4.7; u += 1.15) {
      if (!map.free(u, 0.4, 3.55, 4.6, { skip: ['used'], m: 0.2 }) || map.items.some((it) => it.k === 'used' && it.y1 >= 5 && Math.abs((it.u0 + it.u1) / 2 - u) < 0.5)) continue;
      const H = HOUSES[k++ % 4];
      w.at(u, () => R.geo((g) => g.in(0, 4.05, 0.06, () => {
        g.m('minor_gilt'); for (const s of [-1, 1]) { g.rod([-s * 0.4, -0.5, -0.03], [s * 0.4, 0.5, -0.03], 0.012, 0.012, 5); g.in(s * 0.4, 0.5, -0.03, [0, 0, -s * 0.67], () => g.lathe([[0.01, 0], [0.035, 0.05], [0, 0.16]], { seg: 4, flat: true })); }
        shieldG(g, 'arms_' + H.id, 0.56, 0.7, 'minor_gilt');
      })));
    }
  }

  // ---- floor: island cases and hanging banners
  island(R, -4.25, -0.6, HP, 'i1', HOUSES[0]);
  island(R, 4.25, -0.6, HP, 'i2', HOUSES[2]);
  medalTable(R, -4.2, 3.0, HP, 1.8, 'm1');
  medalTable(R, 4.2, 3.0, HP, 1.8, 'm2');

  // house banners hang in pairs either side of the great cup
  const hang = [[-3.75, 3.9, 0], [-2.35, 3.6, 1], [2.35, 3.6, 2], [3.75, 3.9, 3]];
  R.geo((g) => { for (const [x, z, i] of hang) g.in(x, 0, z, PI + x * 0.12, () => banner(g, 'banner_' + HOUSES[i].id, 0, 4.8, 0.85, { z: 0, two: true, hang: R.h, sway: 0.4 })); });

  // bench and visitors' book
  R.at(4.3, 0, -3.3, 0, () => { R.solid(0, 0, 1.8, 0.46, 0.5); R.geo((g) => benchG(g, 1.8, DARK, { cushion: [0.3, 0.04, 0.04] })); for (const s of [-0.45, 0.45]) R.seat(s, 0, 0, 'bench', { height: 0.5 }); R.movable('tome', 0.6, 0.52, 0, 0.4, { tint: [0.4, 0.1, 0.08] }); });
  lectern(R, -2.6, -3.0, 0.9, { mat: DARK, cloth: [0.3, 0.04, 0.04] });
  { const fx = fxAt(R, -2.6, 1.3, -3.0); R.use(-2.6, 1.3, -3.0, '翻阅荣誉簿 Read the honours book', (c, s) => { fx.sound('page', 0.6); lines(fx, s, [['“一八九二年，级长名录。”纸页已经泛黄。', '"1892, roll of prefects." The pages have yellowed.'], ['有一页被人反复摩挲，边角都起了毛。', 'One page has been handled so often its corners are worn soft.']]); }, { id: 'book' }); }
  R.breakable('urn', 2.9, 0, R.z0 + 0.4, 0, { s: 1.1 });

  brassChandelier(R, -4.2, 3.85, 0.6, { r: 0.55, n: 8, light: 16, range: 10, top: R.h - 0.3, drop: 0.5, size: 1.2 });
  brassChandelier(R, 4.2, 3.85, 0.6, { r: 0.55, n: 8, light: 16, range: 10, top: R.h - 0.3, drop: 0.5, size: 1.2 });
  windowLight(R, { day: 12, moon: 16, r: 9, shaft: 0.3 });
  motes(R, 0, 2.5, CZ, [6, 3, 6], { rate: 4 });

  R.node(0, -2.4);
  R.view([2.4, 1.75, -4.8], [-1.2, 2.0, 3.5], 72);
  R.view([-1.6, 1.75, 4.9], [3.0, 1.9, -3.5], 70);
  R.view([-5.3, 1.65, -3.4], [-7.2, 1.65, -1.0], 62);
}

export const trophyDef = pooled({
  style: shell({ wall: 'minor_wallgreen', trim: 'minor_trim', floor: 'minor_parquet', ceiling: 'custom', ceilAt: () => 5.1 }),
  look: { min: 0.8, bounce: [0.04, 0.027, 0.017], day: 0.2, base: [0.005, 0.006, 0.01], haze: 0.004, topFall: 0.6, grime: 0.3 },
  reroute: true, fixtures: false, build,
});
void [candelabrum, candleGroup, eachWall, band, annulusY, starRelief, ell, boss, bar2, foil, cloth, moverK, CANDLE, curve];
