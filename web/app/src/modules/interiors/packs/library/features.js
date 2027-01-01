// One-off showpieces of the library.
import { candle, candles, sconce, flameAt, CANDLE } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, rng, v3, m4, OAK, OAK2, GILT, BRASS, AMBER, SPINES, tmpl, put, q4, fz, fzn, fy, fyn, fx, fxn, fbox, rail, stile, fieldPanel, panelling, bar2, ring2, foil, circle2, disc2, archPts, archHalf, shift, opening, offset2, finial, pinnacle, rosette, bracket, colonette, books3d, bookRun, booksTex, bookPile, press, crown, annulus, starPts, ease, approach, sagPts, ibar, bez, smooth } from './common.js';
import { G, UNDER } from './layout.js';
import { tome, openBook } from './props.js';
import { lanternGeo, hoop } from './fittings.js';

// ------------------------------------------------------------------ clock faces
function clockFace(g, r, o = {}) {
  g.m(o.face || 'parchment').c(o.faceCol || [0.95, 0.9, 0.8]); disc2(g, 0, 0, r, 0, 40); g.c(1);
  g.m(GILT); ring2(g, 0, 0, r, r * 0.07, r * 0.08, 0.01, 40); ring2(g, 0, 0, r * 0.78, r * 0.015, 0.01, 0.005, 40);
  g.m(o.ink || 'ebony');
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    if (i % 5 && r < 0.4) continue;
    g.in(0, 0, 0, [0, 0, -a], () => {
      if (i % 5 === 0) {
        const n = i / 5 || 12, marks = [1, 1, 2, 3, 2, 1, 2, 3, 4, 2, 1, 2, 3][n];
        for (let k = 0; k < marks; k++) { const x = (k - (marks - 1) / 2) * r * 0.045; fz(g, x - r * 0.012, r * 0.81, x + r * 0.012, r * 0.94, 0.006); }
      } else fz(g, -r * 0.005, r * 0.74, r * 0.005, r * 0.775, 0.006);
    });
  }
}
function hand(g, len, w, mat = 'ebony') {
  g.m(mat);
  g.prism([[-w * 0.5, -len * 0.2], [w * 0.5, -len * 0.2], [w * 0.35, len * 0.7], [w * 1.4, len * 0.78], [0, len], [-w * 1.4, len * 0.78], [-w * 0.35, len * 0.7]], 0, 0.012);
  g.prism(circle2(0, 0, w * 1.3, 10).slice(0, -1), 0, 0.016);
}
function clockHands(R, x, y, z, r, key, mat) {
  const hour = () => R.W.ctx?.world?.hour ?? 10.15;
  R.mover(x, y, z, 0, (g) => hand(g, r * 0.55, r * 0.05, mat), () => ({ rz: -((hour() % 12) / 12) * TAU }), { key: key + 'h' });
  R.mover(x, y, z + 0.02, 0, (g) => hand(g, r * 0.85, r * 0.035, mat), () => ({ rz: -(hour() % 1) * TAU }), { key: key + 'm' });
}

// ------------------------------------------------------------------ longcase clock
export function longClock(R, x, z) {
  // stands proud of the shelving; kept below... it rises in front of the upper shelves
  R.at(x, 0, z + 0.4, 0, () => {
    R.solid(0, 0.2, 0.7, 0.45, 2.6);
    R.geo((g) => {
      g.m('walnut');
      g.bmm(-0.36, 0, -0.4, 0.36, 0.7, 0.36, 0.02, { skip: 'y' });
      g.bmm(-0.27, 0.7, -0.4, 0.27, 1.95, 0.3, 0.015);
      g.bmm(-0.38, 1.95, -0.4, 0.38, 2.75, 0.36, 0.02);
      g.m(OAK2); g.mould(-0.4, 0.4, 0.66, 'ovolo', 0.05, 0.08, 0.34); g.mould(-0.42, 0.42, 2.72, 'cornice', 0.08, 0.12, 0.34); g.mould(-0.38, 0.38, 0, 'plinth', 0.04, 0.14, 0.36);
      fieldPanel(g, -0.26, 0.2, 0.26, 0.6, 0.36, 0.02, 0.05);
      g.m('black'); fz(g, -0.17, 0.9, 0.17, 1.8, 0.302);
      g.m(BRASS); bar2(g, [[-0.18, 0.89], [-0.18, 1.81], [0.18, 1.81], [0.18, 0.89]], 0.025, 0.03, 0.31, true);
      for (const s of [-1, 1]) { colonette(g, s * 0.33, 1.98, 0.38, 0.025, 0.72, BRASS); finial(g, s * 0.3, 2.84, 0.2, 0.5, GILT); }
      g.m('walnut'); g.prism([[-0.36, 2.84], [0.36, 2.84], [0.2, 2.95], [0, 3.1], [-0.2, 2.95]], -0.3, 0.3);
      finial(g, 0, 3.08, 0.1, 0.6, GILT);
      g.in(0, 2.35, 0.365, 0, () => clockFace(g, 0.27));
    });
    clockHands(R, 0, 2.35, 0.38, 0.27, 'library_lc', 'ebony');
    R.mover(0, 1.78, 0.32, 0, (g) => { g.m(BRASS); g.bx(-0.006, -0.65, 0, 0.006, 0, 0.008); g.in(0, -0.68, 0, [PI / 2, 0, 0], () => g.lathe([[0, 0], [0.09, 0.005], [0.08, 0.02], [0, 0.03]], { seg: 16 })); }, (t) => ({ rz: Math.sin(t * PI) * 0.12 }), { key: 'library_pend' });
  });
}

// ------------------------------------------------------------------ west frontispiece
/** Monumental astronomical clock and rose set in the upper west wall. Frame on the wall, origin at floor. */
export function westFront(R, FW, ceil) {
  const cy = G + 3.2, cr = 1.85, d = 0.5;
  R.solid(0, 0.35, FW * 2, 0.7, 3, 0, { y: G, shadow: false });
  R.geo((g, rnd) => {
    // back board following the vault
    const outline = [[-FW, G], [FW, G]];
    const N = 20, head = (u) => Math.min(ceil(u) - 0.6, cy + cr + 0.55 - 1.9 * Math.pow(Math.abs(u) / FW, 3));
    for (let i = 0; i <= N; i++) { const u = lerp(FW, -FW, i / N); outline.push([u, head(u)]); }
    g.m(OAK); g.prism(outline, 0, 0.25, { back: false });
    g.m('library_vault2'); g.fill(outline.map(([u, y], i) => [u * 0.97, i < 2 ? G + 0.9 : y - 0.12]), 0.255);
    const crest = outline.slice(2).reverse();
    g.m(OAK2); g.band(crest, offset2(crest, 0.2), 0, 0.45, { back: false }); g.archMould(crest, 'archivolt', 0.22, 0.12, 0.45);
    // flanking buttress piers
    for (const s of [-1, 1]) {
      const x = s * (FW - 0.25);
      g.m(OAK); g.bmm(x - 0.25, G, 0, x + 0.25, head(x) - 0.1, 0.6, 0.03, { skip: 'y' });
      colonette(g, x - 0.12, G + 0.9, 0.62, 0.06, 2.6, OAK2, true); colonette(g, x + 0.12, G + 0.9, 0.62, 0.06, 2.6, OAK2, true);
      g.m(OAK2); g.bmm(x - 0.32, G, 0, x + 0.32, G + 0.9, 0.7, 0.03, { skip: 'y' }); g.bmm(x - 0.32, G + 3.5, 0, x + 0.32, G + 3.7, 0.72, 0.03);
      pinnacle(g, x, G + 3.7, 0.5, 1.6, OAK2);
      // subsidiary dials (moon and seasons) in the lower spandrels
      g.in(s * 2.4, G + 1.6, 0.27, 0, () => {
        g.m(OAK2); g.band(circle2(0, 0, 0.5, 28), circle2(0, 0, 0.62, 28), -0.02, 0.12, { back: false });
        clockFace(g, 0.5, { face: 'library_vault', faceCol: [1, 1, 1], ink: GILT });
        g.m(GILT);
        if (s < 0) { g.prism(starPts(0, 0, 0.14, 0.3, 12), 0, 0.03, { back: false }); }
        else { const cr2 = [...circle2(0, 0, 0.26, 14, PI * 0.3, PI * 1.7), ...circle2(0.12, 0, 0.2, 12, PI * 1.55, PI * 0.45)]; g.prism(cr2, 0, 0.03, { back: false }); }
      });
      // upper spandrel tracery
      g.in(s * 2.55, G + 3.75, 0.27, 0, () => { g.m(GILT).c(0.8); ring2(g, 0, 0, 0.3, 0.04, 0.04, 0.02, 20); bar2(g, foil(0, 0, 0.26, 4, 24, 0.3, PI / 4), 0.03, 0.03, 0.02, true); g.c(1); });
    }
    // inscription band on the plinth
    g.m('ebony'); fbox(g, -1.3, G + 0.3, 0.56, 1.3, G + 0.62, 0.6, 0.01);
    g.m(GILT); for (let i = 0; i < 22; i++) { const x = -1.15 + i * 0.105; if (i % 6 !== 5) fz(g, x, G + 0.41, x + 0.06, G + 0.51, 0.602); }
    // plinth cupboards
    g.m(OAK); g.bx(-FW, G, 0, FW, G + 0.85, 0.55, 'yz');
    g.m(OAK2); panelling(g, -FW + 0.6, FW - 0.6, G + 0.1, G + 0.82, 0.55, { nx: 8, ny: 1 }); g.bmm(-FW, G + 0.84, 0, FW, G + 0.9, 0.66, 0.02);
    // dial surround
    g.in(0, cy, 0.25, 0, () => {
      g.m('library_sky'); g.fill(circle2(0, 0, cr, 48).slice(0, -1), 0.03, 1, (p) => [p[0] * 1.5, p[1] * 1.5]);
      const c0 = circle2(0, 0, cr, 48), c1 = circle2(0, 0, cr + 0.3, 48);
      g.m(OAK2); g.band(c0, c1, 0, d - 0.2, { back: false });
      g.archMould(c0, 'archivolt', 0.3, 0.12, d - 0.2);
      // chapter ring
      const ring = circle2(0, 0, cr * 0.8, 48);
      g.m('parchment').c(0.85, 0.78, 0.62); for (let i = 0; i < 48; i++) { const a = ring[i], b = ring[i + 1], k = 1.25; g.face([a[0], a[1], 0.06], [a[0] * k, a[1] * k, 0.06], [b[0] * k, b[1] * k, 0.06], [b[0], b[1], 0.06], [0, 0, 1]); }
      g.c(1).m(GILT); ring2(g, 0, 0, cr * 0.8, 0.05, 0.05, 0.07, 48); ring2(g, 0, 0, cr, 0.06, 0.06, 0.07, 48);
      g.m('ebony');
      for (let i = 0; i < 60; i++) g.in(0, 0, 0.065, [0, 0, (-i / 60) * TAU], () => {
        if (i % 5) { fz(g, -0.006, cr * 0.95, 0.006, cr * 0.985, 0); return; }
        const n = i / 5 || 12, rom = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n], y0 = cr * 0.835, y1 = cr * 0.935, sp = 0.055;
        [...rom].forEach((ch, k) => { const x = (k - (rom.length - 1) / 2) * sp; const st = (xa, ya, xb, yb) => g.face([xa - 0.011, ya, 0], [xa + 0.011, ya, 0], [xb + 0.011, yb, 0], [xb - 0.011, yb, 0], [0, 0, 1]); if (ch === 'I') st(x, y0, x, y1); else if (ch === 'V') { st(x, y0, x - 0.025, y1); st(x, y0, x + 0.025, y1); } else { st(x - 0.025, y0, x + 0.025, y1); st(x + 0.025, y0, x - 0.025, y1); } });
      });
      // sunburst rays around the dial
      g.m(GILT).c(0.85);
      for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; if (Math.sin(a) < -0.7) continue; const L = (i % 2 ? 0.18 : 0.34) * (Math.sin(a) > 0.8 ? 0.6 : 1); g.in(0, 0, 0.02, [0, 0, a - PI / 2], () => g.prism([[-0.06, cr + 0.28], [0.06, cr + 0.28], [0, cr + 0.28 + L]], 0, 0.05, { back: false })); }
      g.c(1);
    });
  });
  // rotating zodiac and hands
  R.mover(0, cy, 0.36, 0, (g) => {
    g.m(GILT);
    ring2(g, 0, 0.28, cr * 0.58, 0.05, 0.03, 0, 48); ring2(g, 0, 0.28, cr * 0.46, 0.025, 0.03, 0, 40);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * cr * 0.52, 0.28 + Math.sin(a) * cr * 0.52, 0, [0, 0, a], () => { g.prism(starPts(0, 0, 0.03, 0.075, i % 2 ? 4 : 6), -0.01, 0.015); }); g.in(0, 0.28, 0, [0, 0, a + TAU / 24], () => g.bx(cr * 0.46, -0.008, -0.01, cr * 0.58, 0.008, 0.01)); }
    for (let i = 0; i < 6; i++) g.in(0, 0, 0, [0, 0, (i / 6) * TAU], () => bar2(g, curve(10, (t) => [lerp(0.1, cr * 0.78, t), Math.sin(t * PI) * 0.25]), 0.018, 0.02, -0.01));
  }, (t) => ({ rz: t * 0.03 }), { key: 'library_zodiac', pad: 2 });
  clockHands(R, 0, cy, 0.42, cr * 0.95, 'library_gc', GILT);
  R.geo((g) => { g.m(GILT); g.in(0, cy, 0.47, [PI / 2, 0, 0], () => g.lathe([[0.16, -0.1], [0.16, 0], [0.1, 0.08], [0, 0.1]], { seg: 16 })); });
}

// ------------------------------------------------------------------ east frontispiece
/** The great mappa mundi in a traceried oak screen rising to the vault. */
export function eastFront(R, FW, y0, top) {
  const cy = y0 + 4.1, cr = 1.62;
  R.geo((g) => {
    const head = curve(16, (t) => { const u = lerp(-FW, FW, t); return [u, top(u)]; });
    const outline = [[-FW, y0], [FW, y0], ...head.slice().reverse()];
    g.m(OAK); g.prism(outline, 0, 0.12, { back: false });
    g.m('library_vault'); g.fill([[-FW + 0.3, y0 + 1.2], [FW - 0.3, y0 + 1.2], ...head.slice().reverse().map(([u, y]) => [clamp(u, -FW + 0.3, FW - 0.3), y - 0.2])], 0.125);
    g.m(OAK2); g.band(head.map(([u, y]) => [u, y - 0.22]), head.map(([u, y]) => [u, y + 0.1]), 0, 0.42, { back: false });
    // lower blind arcade
    g.m(OAK); g.bx(-FW, y0, 0, FW, y0 + 1.5, 0.2, 'yz');
    g.m(OAK2); g.mould(-FW, FW, y0 + 1.45, 'cornice', 0.14, 0.16, 0.2);
    const n = 6, w = (FW * 2 - 0.8) / n;
    for (let i = 0; i < n; i++) {
      const x = -FW + 0.4 + (i + 0.5) * w, pts = shift(opening('lancet', w - 0.14, 1.2, 5, 0.45), x, y0 + 0.15);
      g.m('library_carve').c(0.8); g.fill(pts, 0.205); g.c(1).m(OAK2); bar2(g, pts, 0.045, 0.05, 0.22);
      rosette(g, x, y0 + 0.75, 0.205, 0.07);
    }
    for (const s of [-1, 1]) {
      const x = s * (FW - 0.2);
      g.m(OAK); g.bmm(x - 0.2, y0, 0, x + 0.2, top(x), 0.5, 0.03, { skip: 'y' });
      colonette(g, x, y0 + 0.5, 0.52, 0.08, 5.6, OAK2, true);
      g.m(OAK2); g.bmm(x - 0.26, y0, 0, x + 0.26, y0 + 0.5, 0.62, 0.03, { skip: 'y' }); g.bmm(x - 0.26, y0 + 6.1, 0, x + 0.26, y0 + 6.3, 0.64, 0.03);
      g.m(GILT).c(0.8); g.bx(x - 0.22, y0 + 3.0, 0.4, x + 0.22, y0 + 3.06, 0.64); g.c(1);
      // spandrel foils
      for (const [dy, r] of [[-1.95, 0.3], [1.95, 0.3]]) g.in(s * 1.45, cy + dy, 0.13, 0, () => {
        g.m(OAK2); g.band(circle2(0, 0, r, 20), circle2(0, 0, r + 0.08, 20), 0, 0.1, { back: false });
        g.m('library_vault2'); disc2(g, 0, 0, r, 0.01, 20);
        g.m(GILT).c(0.85); bar2(g, foil(0, 0, r * 0.9, 4, 24, 0.3, PI / 4), 0.035, 0.04, 0.04, true); g.c(1);
        rosette(g, 0, 0, 0.01, r * 0.35);
      });
    }
    // crest over the disc
    g.in(0, cy + cr + 0.62, 0.13, 0, () => {
      g.m(GILT).c(0.9);
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * PI; g.in(0, 0, 0, [0, 0, a - PI / 2], () => g.prism([[-0.05, 0.3], [0.05, 0.3], [0, i % 2 ? 0.6 : 0.85]], 0, 0.05, { back: false })); }
      g.in(0, 0, 0, [PI / 2, 0, 0], () => g.lathe([[0.3, 0], [0.26, 0.08], [0.14, 0.16], [0, 0.2]], { seg: 16 }));
      g.c(1);
    });
    // inscription tablet
    g.m('ebony'); fbox(g, -1.0, y0 + 1.72, 0.12, 1.0, y0 + 2.0, 0.2, 0.01);
    g.m(GILT); for (let i = 0; i < 18; i++) { const x = -0.88 + i * 0.1; if (i % 5 !== 4) fz(g, x, y0 + 1.82, x + 0.055, y0 + 1.9, 0.202); }
    // the map itself
    g.in(0, cy, 0.12, 0, () => {
      const k = 0.47 / cr;
      g.m('chart').c(0.55, 0.48, 0.4); g.fill(circle2(0, 0, cr, 48).slice(0, -1), 0.04, 1, (p) => [0.5 + p[0] * k, 0.5 + p[1] * k]); g.c(1);
      const c0 = circle2(0, 0, cr, 48), c1 = circle2(0, 0, cr + 0.28, 48);
      g.m(OAK2); g.band(c0, c1, 0, 0.24, { back: false }); g.archMould(c0, 'archivolt', 0.28, 0.12, 0.24);
      g.m(GILT); ring2(g, 0, 0, cr - 0.02, 0.06, 0.06, 0.08, 48);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; rosette(g, Math.cos(a) * (cr + 0.15), Math.sin(a) * (cr + 0.15), 0.35, 0.07); }
      // graticule
      g.m(GILT).c(0.6);
      for (const k of [0.35, 0.62]) ring2(g, 0, 0, cr * k, 0.015, 0.01, 0.05, 40);
      g.c(1);
    });
  });
  // a gilt compass star turning slowly over the map
  R.mover(0, cy, 0.26, 0, (g) => {
    g.m(GILT);
    for (let i = 0; i < 8; i++) g.in(0, 0, 0, [0, 0, (i / 8) * TAU], () => { const L = i % 2 ? 0.55 : 0.95; g.face([-0.1, 0.1, 0], [0, 0.1, 0.08], [0, L, 0], null, v3.norm([-0.6, 0, 0.8])); g.face([0.1, 0.1, 0], [0, 0.1, 0.08], [0, L, 0], null, v3.norm([0.6, 0, 0.8])); });
    ring2(g, 0, 0, 1.3, 0.035, 0.03, 0, 48);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0, 0, () => g.prism(starPts(0, 0, 0.035, 0.09, 4), -0.01, 0.03)); }
    g.in(0, 0, 0, [PI / 2, 0, 0], () => g.lathe([[0.16, -0.1], [0.16, 0.04], [0.1, 0.12], [0, 0.14]], { seg: 16 }));
  }, (t) => ({ rz: -t * 0.04 }), { key: 'library_mappa', pad: 2 });
  R.light(0, cy + 0.4, 5.0, { i: 11, r: 10, color: [1, 0.76, 0.52], flicker: 0.02, size: 1, dir: [0, -0.08, -1], angle: 38, vol: 0.05 });
}

// ------------------------------------------------------------------ portal to the Restricted Section
export function gatePortal(R, spec, gw) {
  const { w, h, pts } = spec;
  for (const s of [-1, 1]) R.solid(s * (w / 2 + (gw - w / 2) / 2), 0.3, gw - w / 2, 0.6, 3);
  R.geo((g) => {
    const d = 0.5;
    g.m('stone_dark');
    g.wallHole(-gw, gw, 0, UNDER, pts, d, { depth: d });
    for (const s of [-1, 1]) g.face([s * gw, 0, 0], [s * gw, 0, d], [s * gw, UNDER, d], [s * gw, UNDER, 0], [s, 0, 0]);
    g.m('trim_dark'); g.archMould(pts, 'archivolt', 0.42, 0.2, d);
    g.m('library_runeglow').c(0.8);
    const o1 = offset2(pts, 0.44), o2 = offset2(pts, 0.62);
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); g.face([o1[i][0], Math.max(0, o1[i][1]), d + 0.01], [o2[i][0], Math.max(0, o2[i][1]), d + 0.01], [o2[i + 1][0], Math.max(0, o2[i + 1][1]), d + 0.01], [o1[i + 1][0], Math.max(0, o1[i + 1][1]), d + 0.01], [0, 0, 1], [[acc, 0], [acc, 0.3], [acc + l, 0.3], [acc + l, 0]]); acc += l; }
    g.c(1);
    for (const s of [-1, 1]) {
      const x = s * (gw - 0.17);
      g.m('trim_dark'); g.bmm(x - 0.17, 0, d - 0.05, x + 0.17, UNDER, d + 0.16, 0.03, { skip: 'y' });
      g.bmm(x - 0.22, 0, d - 0.05, x + 0.22, 0.45, d + 0.24, 0.03, { skip: 'y' });
      g.bmm(x - 0.22, UNDER - 0.4, d - 0.05, x + 0.22, UNDER, d + 0.24, 0.03);
      colonette(g, x, 0.45, d + 0.16, 0.09, UNDER - 0.85, 'marble_dark', true);
      // spandrel roundels
      g.in(s * (w / 2 - 0.05), UNDER - 0.62, d, 0, () => { g.m('trim_dark'); ring2(g, 0, 0, 0.3, 0.07, 0.08, 0.04, 20); g.m('library_iron'); bar2(g, foil(0, 0, 0.25, 3, 18, 0.35, PI / 2), 0.035, 0.05, 0.04, true); });
    }
    const ky = h + 0.2;
    g.in(0, ky, d + 0.12, 0, () => {
      g.m('trim_dark'); g.prism([[-0.22, -0.3], [0.22, -0.3], [0.34, 0.42], [-0.34, 0.42]], -0.12, 0.14, { bevel: 0.03 });
      // iron-bound book emblem
      g.m('bronze'); g.bb(0, 0.08, 0.16, 0.26, 0.34, 0.05, 0.01); g.m('library_iron'); g.bx(-0.14, 0.06, 0.14, 0.14, 0.1, 0.2); g.bx(-0.02, -0.1, 0.14, 0.02, 0.26, 0.2);
    });
  });
  for (const s of [-1, 1]) {
    const x = s * (gw - 0.17);
    R.geo((g) => { g.m('library_iron'); g.tube(curve(8, (t) => [x, 2.75 + 0.35 * Math.sin(t * 2.6), 0.72 + 0.5 * t]), 0.02, { seg: 5 }); g.rod([x, 2.88, 1.22], [x, 2.8, 1.22], 0.012, 0.012, 4, false); g.in(x, 2.2, 1.22, 0, () => lanternGeo(g, 1.15, [0.2, 0.36, 0.42], 'library_coldglow', 'library_iron')); });
    R.sprite('halo', x, 2.4, 1.22, 0.6, 0.6, { i: 0.14, color: [0.5, 0.75, 0.85], always: true });
  }
  R.light(0, 2.9, 2.0, { i: 8, r: 6.5, color: [0.55, 0.75, 0.95], mode: 'always', flicker: 0.08, vol: 0.15 });
}

export const gateOpen = (W) => !!W?.doors?.get?.('door_restricted')?.open;
/** Smoothed 0..1 follower of the restricted door. */
export function follow(m, W, dt, rate = 1.2) {
  const goal = gateOpen(W) ? 1 : 0;
  if (m.kk === undefined || (dt === 0 && W?.ctx?.isCapture) || W?.ctx?.clock?.frozen) m.kk = goal;
  else m.kk = approach(m.kk, goal, dt * rate);
  return m.kk;
}

/** Velvet rope on brass stanchions; unhooks and falls aside when door_restricted opens. Frame: +z into the library. */
export function ropeBarrier(R, w) {
  const hw = w / 2 - 0.1, z = 1.0, y = 0.95;
  R.geo((g) => {
    const t = tmpl('stanchion', (q) => { q.m(BRASS); q.lathe([[0.16, 0], [0.16, 0.03], [0.1, 0.06], [0.035, 0.1], [0.025, 0.2], [0.022, y - 0.05], [0.04, y], [0.03, y + 0.03], [0.055, y + 0.08], [0.04, y + 0.13], [0, y + 0.15]], { seg: 12 }); });
    for (const s of [-1, 1]) put(g, t, s * hw, 0, z);
  });
  for (const s of [-1, 1]) R.post(s * hw, z, 0.12, 1.1, { shadow: 0.3 });
  const L = hw * 2, sagY = (t) => -0.3 * 4 * t * (1 - t);
  const rope = (g, pts) => { g.m('velvet_red').c(0.6); g.tube(pts, (t) => 0.03 + 0.004 * Math.sin(t * 160), { seg: 8 }); g.c(1).m(BRASS); for (const p of [pts[0], pts[pts.length - 1]]) g.ball(p[0], p[1], p[2], 0.042, 8); };
  const notice = (g) => {
    g.m(OAK); g.bb(0, -0.2, 0, 0.44, 0.26, 0.025, 0.008);
    for (const f of [1, -1]) { g.m('parchment').c(0.85); g.vrect(-0.19, -0.3, 0.19, -0.1, f * 0.014, f); g.c(1).m('wool_red'); g.vrect(-0.14, -0.16, 0.14, -0.13, f * 0.016, f); g.m('ebony'); for (let i = 0; i < 3; i++) g.vrect(-0.13, -0.2 - i * 0.03, 0.13 - (i % 2) * 0.07, -0.19 - i * 0.03, f * 0.016, f); }
  };
  // taut rope, hinged on the left stanchion
  R.mover(-hw + 0.04, y, z, 0, (g) => {
    rope(g, curve(40, (t) => [(L - 0.08) * t, sagY(t), 0]));
    g.in(L / 2 - 0.04, -0.3, 0, 0, () => { notice(g); g.m(BRASS); for (const q of [-0.14, 0.14]) g.rod([q, -0.08, 0], [q, 0.01, 0], 0.006, 0.006, 4, false); });
  }, (t, dt, m) => {
    const k = follow(m, R.W, dt, 1.8), e = k * k;
    if (k >= 0.98) return { s: 0.001 };
    // fall: rotate down while gathering toward the post
    const len = lerp(1, 0.34, ease(k * 1.3));
    return { rz: -1.45 * e, ry: -0.5 * e, s: [len, lerp(1, 0.6, e), 1] };
  }, { key: 'library_rope', pad: 3 });
  // fallen rope
  R.mover(-hw + 0.04, y, z, 0, (g) => {
    const pts = [[0, 0, 0], [0.06, -0.2, 0.03], [0.08, -0.55, 0.06], [0.1, -0.85, 0.1], [0.2, -0.915, 0.25], [0.45, -0.918, 0.4], [0.6, -0.918, 0.7], [0.45, -0.918, 1.0], [0.15, -0.918, 1.05], [0.0, -0.918, 0.85], [0.1, -0.918, 0.6]];
    rope(g, smoothPts(pts));
    g.in(0.75, -0.935, 0.45, [-PI / 2, 0.6, 0], () => notice(g));
  }, (t, dt, m) => ({ s: follow(m, R.W, dt, 1.8) >= 0.98 ? 1 : 0.001 }), { key: 'library_rope2', pad: 2 });
}
const smoothPts = (p) => smooth(p, 5).map((q) => [q[0], Math.max(q[1], -0.92), q[2]]);
