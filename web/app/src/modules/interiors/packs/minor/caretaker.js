// The caretaker's office.
import { cobwebs } from '../../lib.js';
import { PI, HP, TAU, lerp, clamp, curve, smooth, sides, uOf, wallMap, stampAt, CANDLE, FIRE, OLDSPINES, mul, ringV, circ, band, discZ, ell, boss, limb, spindle, turned, finial, knob, fbox, panel, frameRect, wrapMould, timber, bar2, chain, blobPoly, fanY, fxAt, lines, eased, spriteI, motes, pooled, zAxis, xAxis, books, bookStack, flatBook, sheet, scrollG, openBookG, cloth } from './common.js';
import { shell, timberCeiling, wainscotAll, doorSurrounds, rug, eachWall } from './arch.js';
import { framed, pinned, noticeBoard, bookcase, wallClock, candleGroup, waxG, bracketLamp, lanternG } from './fittings.js';
import { tableG, writingDeskG, chairG } from './props.js';
import { art, artQuad } from './shader.js';

const WOOD = 'minor_oakd', CW = 0.56, CD = 0.7, DH = 0.36;
const labelUV = (i) => { const c = i % 4, r = (i >> 2) % 4; return [c / 4, 1 - (r + 1) / 4, (c + 1) / 4, 1 - r / 4]; };

function drawerFront(g, i, o = {}) {
  g.m(o.mat || 'minor_oak'); fbox(g, -CW / 2 + 0.04, 0.015, -0.02, CW / 2 - 0.04, DH - 0.015, 0.012, 0.008);
  g.m('minor_brass').c(0.8); g.bx(-0.09, 0.2, 0.012, 0.09, 0.3, 0.018, 'z');
  g.tube([[-0.07, 0.13, 0.012], [-0.06, 0.12, 0.045], [0.06, 0.12, 0.045], [0.07, 0.13, 0.012]], 0.008, { seg: 4 }); g.c(1);
  artQuad(g, 'labels', -0.08, 0.21, 0.08, 0.29, 0.02, labelUV(i));
}
function drawerBody(g, len = 0.55) {
  g.m('minor_oak').c(0.8); g.bx(-CW / 2 + 0.06, 0.03, -len, CW / 2 - 0.06, 0.05, -0.02); for (const s of [-1, 1]) g.bx(s * (CW / 2 - 0.07) - 0.01, 0.03, -len, s * (CW / 2 - 0.07) + 0.01, 0.26, -0.02); g.bx(-CW / 2 + 0.06, 0.03, -len, CW / 2 - 0.06, 0.26, -len + 0.02); g.c(1);
  for (let k = 0; k < 12; k++) { const z = -0.06 - k * 0.04, h = 0.24 + ((k * 7) % 5) * 0.012; g.m('minor_parch').c(0.6 + ((k * 3) % 4) * 0.1, 0.55 + ((k * 3) % 4) * 0.08, 0.4); g.bx(-0.19, 0.05, z - 0.012, 0.19, h, z + 0.012, 'y'); }
  g.c(1);
}
/** A rank of filing cabinets; front faces +Z, back at z=0. */
function cabinets(R, x, n, rows = 5, o = {}) {
  const w = n * CW, h = 0.1 + rows * DH, r = R.sub('cab' + (o.key || x));
  R.solid(x, CD / 2, w, CD, h, 0, { walk: false });
  const open = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) open.push(r() < (o.open ?? 0.08) && j < 4 ? 0.12 + r() * 0.25 : 0);
  const lab = (r() * 15) | 0;
  R.geo((g) => g.in(x - w / 2, 0, 0, () => {
    for (let i = 0; i < n; i++) {
      const hh = h - (o.vary && (i * 7 + n) % 3 === 0 ? DH : 0), nr = Math.round((hh - 0.1) / DH);
      g.in(i * CW + CW / 2, 0, 0, () => {
        const ck = 1 - ((i + lab) % 3) * 0.12;
        stampAt(g, 'carc' + nr, (q) => { q.m(WOOD); q.bx(-CW / 2 + 0.003, 0, 0, CW / 2 - 0.003, hh, CD - 0.02, 'y'); q.bmm(-CW / 2, hh, 0, CW / 2, hh + 0.04, CD + 0.02, 0.01); q.bx(-CW / 2, 0, CD - 0.02, CW / 2, 0.1, CD, 'yz'); }, 0, 0, 0, 0, 1, [ck, ck, ck]);
        for (let j = 0; j < nr; j++) {
          if (o.skip && o.skip(i, j)) { g.m('black').vrect(-CW / 2 + 0.04, 0.1 + j * DH + 0.015, CW / 2 - 0.04, 0.1 + (j + 1) * DH - 0.015, CD - 0.015); continue; }
          const L = (lab + i * 3 + j) % 15, out = open[i * rows + j];
          const tk = 0.7 + ((i * 5 + j * 3 + lab) % 7) * 0.05;
          stampAt(g, 'drw' + L, (q) => drawerFront(q, L), 0, 0.1 + j * DH, CD - 0.02 + out, 0, 1, [tk, tk * 0.96, tk * 0.92]);
          if (out) { stampAt(g, 'drwb', (q) => drawerBody(q), 0, 0.1 + j * DH, CD - 0.02 + out); g.m('black').vrect(-CW / 2 + 0.04, 0.1 + j * DH + 0.015, CW / 2 - 0.04, 0.1 + (j + 1) * DH - 0.015, CD - 0.015); }
        }
      });
    }
  }));
  // clutter on top
  const boxes = [];
  for (let i = 0; i < n; i++) {
    const hh = h - (o.vary && (i * 7 + n) % 3 === 0 ? DH : 0) + 0.04, cx = x - w / 2 + (i + 0.5) * CW, q = r(), yaw = r() * 3, zc = CD / 2 + 0.1;
    if (o.bare) continue;
    if (q < 0.3) R.prop('minor_files', cx, hh, zc, yaw); else if (q < 0.48) R.prop('minor_papers', cx, hh, zc, yaw, { s: 1.2 }); else if (q < 0.58) R.prop('minor_scrolls', cx, hh, zc, yaw); else if (q < 0.8) boxes.push([cx, hh, zc, (yaw - 1.5) * 0.25, i + lab]);
  }
  if (boxes.length) R.geo((g) => { for (const [bx, by, bz, byaw, k] of boxes) g.in(bx, by, bz, byaw, () => deedBoxG(g, 0.4, 0.24, 0.28, k)); });
  return h + 0.04;
}

/** Tin deed box with a paper label. */
function deedBoxG(g, w, h, d, k = 0) {
  stampAt(g, `deed${w}${h}${d}${k % 4}`, (q) => {
    q.m('minor_enamel').c([[0.06, 0.065, 0.06], [0.05, 0.1, 0.07], [0.14, 0.05, 0.04], [0.12, 0.09, 0.06]][k % 4]);
    q.blk(0, 0, 0, w, h * 0.7, d, 0.01, { skip: 'y' }); q.blk(0, h * 0.7, 0, w + 0.012, h * 0.3, d + 0.012, 0.012);
    q.m('minor_brass').c(0.7); q.bx(-w / 2 - 0.008, h * 0.67, -d / 2 - 0.008, w / 2 + 0.008, h * 0.72, d / 2 + 0.008, 'yY'); q.bx(-0.02, h * 0.56, d / 2, 0.02, h * 0.76, d / 2 + 0.015, 'z'); q.c(1);
    artQuad(q, 'labels', -0.07, h * 0.16, 0.07, h * 0.5, d / 2 + 0.003, labelUV((k % 4) * 3 + 1));
  }, 0, 0, 0);
}
/** Bundle of files tied with tape. */
function bundle(g, x, y, z, r, hMax = 0.3) {
  let yy = y; const n = 3 + ((r() * 6) | 0);
  for (let i = 0; i < n && yy < y + hMax - 0.05; i++) { const t = 0.03 + r() * 0.03, k = 0.5 + r() * 0.35; g.m('minor_parch').c(k, k * 0.92, k * 0.8); g.in(x + (r() - 0.5) * 0.02, yy, z + (r() - 0.5) * 0.02, (r() - 0.5) * 0.2, () => g.bx(-0.12, 0, -0.15, 0.12, t - 0.003, 0.15, 'y')); yy += t; }
  g.m('wool_red').c(0.6); g.bx(x - 0.008, y, z - 0.165, x + 0.008, yy + 0.004, z + 0.165, 'y'); g.c(1);
}
/** Fill one shelf with the overflow of centuries of records. */
function archiveFill(g, a, b, y, h, d, r) {
  let x = a + 0.02;
  while (x < b - 0.2) {
    const k = r(), left = b - x;
    if (k < 0.3 && left > 0.46) { const bh = Math.min(h - 0.06, 0.26); g.in(x + 0.22, y, d * 0.55, (r() - 0.5) * 0.15, () => deedBoxG(g, 0.4, Math.round(bh * 50) / 50, 0.28, (r() * 4) | 0)); x += 0.45; }
    else if (k < 0.55 && left > 0.32) { bundle(g, x + 0.15, y, d * 0.55, r, h - 0.03); x += 0.31; }
    else if (k > 0.93) x += 0.15;
    else { const w = Math.min(left, 0.5 + r() * 0.7); books(g, x, x + w, y, d - 0.05, Math.min(h - 0.04, 0.36), { rnd: r, cols: OLDSPINES, gaps: 0.04, stacks: 0.15 }); x += w + 0.03; }
  }
  g.c(1);
}
/** Open shelving high on the wall, packed with old records. */
function upperShelves(g, x, y0, w, rows, r, o = {}) {
  const d = o.d || 0.4, sh = o.sh || 0.46, top = y0 + rows * sh, nb = Math.max(1, Math.round(w / 1.2)), bw = w / nb;
  g.in(x, 0, 0, () => {
    g.m(WOOD).c(0.7).ao(0.6); g.vrect(-w / 2, y0, w / 2, top, 0.02); g.ao(1).c(1);
    for (let i = 0; i <= nb; i++) { const px = clamp(-w / 2 + i * bw, -w / 2 + 0.025, w / 2 - 0.025); g.bx(px - 0.025, y0 - 0.04, 0, px + 0.025, top, d, 'zyY'); if (o.brackets !== false) g.in(px, 0, 0, -HP, () => g.prism([[0, y0 - 0.04], [d - 0.05, y0 - 0.04], [0, y0 - 0.34]], -0.02, 0.02)); }
    for (let j = 0; j <= rows; j++) g.bx(-w / 2, y0 + j * sh - 0.04, 0.02, w / 2, y0 + j * sh, d + 0.005, 'z');
    g.bmm(-w / 2 - 0.04, top, 0, w / 2 + 0.04, top + 0.06, d + 0.05, 0.012);
    for (let i = 0; i < nb; i++) for (let j = 0; j < rows; j++) archiveFill(g, -w / 2 + i * bw + 0.03, -w / 2 + (i + 1) * bw - 0.03, y0 + j * sh, sh - 0.04, d, r);
  });
  return top + 0.06;
}
function sign(g, name, x, y, w, z = 0, hang = 0) {
  const h = w / 6;
  g.m(WOOD); fbox(g, x - w / 2 - 0.04, y - h / 2 - 0.04, z, x + w / 2 + 0.04, y + h / 2 + 0.04, z + 0.04, 0.012);
  if (z > 0) g.vrect(x - w / 2 - 0.04, y - h / 2 - 0.04, x + w / 2 + 0.04, y + h / 2 + 0.04, z, -1);
  artQuad(g, name, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z + 0.043);
  if (hang) { g.m('minor_iron'); for (const s of [-0.38, 0.38]) chain(g, [x + s * w, y + h / 2 + 0.03, z + 0.02], [x + s * w, hang, z + 0.02], 0.07); }
}
/** A teetering tower of ledgers and bundles on the floor. */
function heap(R, x, z, n = 4, key = '') {
  const r = R.sub('heap' + key + x + z), P = [];
  for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = i ? 0.3 + r() * 0.2 : 0; P.push([x + Math.cos(a) * d, z + Math.sin(a) * d, (i ? 0.25 : 0.55) + r() * 0.4, r()]); }
  R.geo((g, q) => { for (const [px, pz, h, k] of P) { if (k < 0.55) bookStack(g, px, 0, pz, Math.round(h / 0.065), 1.25, q, OLDSPINES); else bundle(g, px, 0, pz, q, h); } });
  R.post(x, z, 0.4, 0.6, { shadow: 0.4 });
}
/** Confiscated racing broom. */
function racingBroom(g, len = 1.6) {
  g.m('minor_mahog'); limb(g, [[0, 0.45, 0], [0, 1.0, 0.01], [0.01, len - 0.15, 0], [0.02, len, 0.05]], 0.022, 0.016, 6);
  g.m('minor_brass'); g.cyl(0, 0.5, 0, 0.035, 0.028, 0.1, 8); g.rod([-0.12, 0.72, 0], [0.12, 0.72, 0], 0.01, 0.01, 4);
  g.m('minor_stalk').c(0.6, 0.5, 0.4); g.lathe([[0.05, 0], [0.09, 0.15], [0.08, 0.35], [0.03, 0.52]], { seg: 12, rmod: (t) => 1 + 0.08 * Math.sin(t * TAU * 6) }); g.c(1);
}
/** Stocks, kept ready in hope. */
function stocks(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.7, 0.9, 1.0, 0, { walk: false });
    R.geo((g) => {
      g.m('minor_timber');
      for (const s of [-1, 1]) { timber(g, [s * 0.75, 0, 0.1], [s * 0.75, 1.05, 0.1], 0.14); timber(g, [s * 0.75, 0.06, -0.55], [s * 0.75, 0.06, 0.45], 0.12); timber(g, [s * 0.75, 0.1, 0.4], [s * 0.75, 0.4, 0.12], 0.07); }
      g.bmm(-0.7, 0.3, 0.06, 0.7, 0.55, 0.14, 0.015); g.bmm(-0.7, 0.56, 0.06, 0.7, 0.8, 0.14, 0.015);
      g.m('black'); for (const hx of [-0.45, -0.2, 0.2, 0.45]) { discZ(g, hx, 0.555, 0.143, 0.07, 12); discZ(g, hx, 0.555, 0.057, 0.07, 12, -1); }
      g.m('minor_iron'); for (const hx of [-0.62, 0]) g.bb(hx, 0.555, 0.15, 0.05, 0.4, 0.015, 0.004); g.bb(0.6, 0.5, 0.17, 0.08, 0.1, 0.04, 0.01); ringV(g, 0.6, 0.57, 0.17, 0.03, 0.008, 8, 3);
      g.m('minor_timber'); g.bmm(-0.8, 0.36, -0.6, 0.8, 0.43, -0.3, 0.015); for (const s of [-1, 1]) timber(g, [s * 0.75, 0.1, -0.45], [s * 0.75, 0.37, -0.45], 0.1);
    });
  });
}

function manacles(g, len = 1.2) {
  g.m('minor_steel').c(0.55);
  ringV(g, 0, 0, 0, 0.05, 0.012, 10, 4);
  chain(g, [0, -0.04, 0], [0, -len * 0.6, 0], 0.08);
  for (const s of [-1, 1]) {
    chain(g, [0, -len * 0.6, 0], [s * 0.16, -len, 0], 0.07);
    g.in(s * 0.17, -len - 0.1, 0, [HP, s * 0.5, 0], () => { g.lathe([[0.075, -0.03], [0.09, -0.03], [0.09, 0.03], [0.075, 0.03], [0.075, -0.03]], { seg: 12, crease: 30 }); g.bb(0.1, 0, 0, 0.04, 0.05, 0.04, 0.008); });
  }
}
function oilLamp(g) {
  g.m('minor_brass');
  g.lathe([[0, -0.12], [0.03, -0.1], [0.02, -0.06], [0.1, -0.02], [0.13, 0.05], [0.1, 0.11], [0.04, 0.14], [0.04, 0.18]], { seg: 14 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13], [0, 0.75, 0], 0.006, 0.006, 3, false); }
  g.m('minor_enamel').c(0.12, 0.25, 0.15); g.lathe([[0.3, 0.36], [0.28, 0.39], [0.08, 0.52], [0.06, 0.56]], { seg: 20 });
  g.m('minor_lamplow').c(0.4, 0.3, 0.2); g.lathe([[0.3, 0.36], [0.28, 0.39], [0.08, 0.52]], { seg: 20, inward: true });
  g.m('minor_lamp').c(0.8, 0.55, 0.3); g.lathe([[0.035, 0.18], [0.06, 0.25], [0.05, 0.32], [0.03, 0.42], [0.03, 0.5]], { seg: 12, smooth: true }); g.c(1);
}
function stove(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.post(0, 0, 0.45, 1.3, { walk: false });
    R.geo((g) => {
      g.m('minor_dflags'); g.blk(0, 0, 0, 1.3, 0.05, 1.3, 0.01, { skip: 'y' });
      // sooty stone backing
      g.m('minor_rubble').c(0.8); g.bx(-0.95, 0, -0.97, 0.95, 3.0, -0.85, 'yz'); g.c(1);
      g.m('minor_dtrim'); g.bmm(-1.02, 3.0, -0.97, 1.02, 3.12, -0.75, 0.02);
      R.fx.wallStain(0, 2.4, -0.84, 1.6, 2.6, 0.6);
      g.m('minor_iron');
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; limb(g, [[Math.cos(a) * 0.2, 0.35, Math.sin(a) * 0.2], [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], [Math.cos(a) * 0.32, 0.05, Math.sin(a) * 0.32]], 0.04, 0.03, 6); }
      g.lathe([[0, 0.28], [0.25, 0.3], [0.28, 0.36], [0.24, 0.42], [0.34, 0.6], [0.36, 0.78], [0.3, 0.98], [0.24, 1.05], [0.3, 1.08], [0.3, 1.13], [0.12, 1.18], [0.1, 1.3]], { seg: 18 });
      g.cyl(0, 1.3, 0, 0.1, 0.1, R.h - 1.3, 10, 0); for (const y of [2, 3, 4]) g.torus(0, y, 0, 0.105, 0.015, 10, 3);
      g.bb(0, 0.75, 0.35, 0.26, 0.22, 0.06, 0.02);
      g.m('minor_coals'); g.vrect(-0.09, 0.68, 0.09, 0.82, 0.383);
      g.m('minor_iron'); for (const k of [-0.03, 0.03]) g.bx(k - 0.008, 0.68, 0.38, k + 0.008, 0.82, 0.395);
    });
    R.prop('kettle', 0.17, 1.13, 0.1, 0.5, { s: 0.8 });
    const l = R.light(0, 0.8, 0.9, { i: 12, r: 8, color: FIRE, flicker: 0.2, mode: 'fire' });
    const f = R.sprite('halo', 0, 0.75, 0.45, 0.5, 0.5, { i: 0.3, color: FIRE, min: 0.7 });
    R.flame(f, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
    R.glow(0, 0.06, 0.9, 1.2, [0, 1, 0], FIRE, 0.12, { min: 0.7 });
  });
}
function mopBucket(g) {
  g.m('minor_pewter'); g.lathe([[0.15, 0], [0.2, 0.34], [0.19, 0.34], [0.14, 0.02], [0, 0.02]], { seg: 14 });
  g.tube(circ(0, 0.33, 0.2, 8, 0, PI).map((p) => [p[0], p[1] - (p[1] - 0.33) * 0.5, (p[1] - 0.33) * 0.8]), 0.006, { seg: 3 });
  g.m('minor_puddle').c(1); g.disc(0, 0.26, 0, 0.18, 12);
  g.m('wood_raw'); g.rod([0.02, 0.2, 0], [0.3, 1.5, -0.1], 0.015, 0.015, 6);
  g.m('minor_cloth').c(0.4, 0.38, 0.33); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.rod([0.04, 0.36, 0], [Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14], 0.02, 0.015, 4, false); } g.c(1);
}

function build(R) {
  const S = sides(R), M = { n: wallMap(R, S.n), s: wallMap(R, S.s), e: wallMap(R, S.e), w: wallMap(R, S.w) };
  const beams = timberCeiling(R, { axis: 'z', n: 5, bw: 0.26, bd: 0.34, mat: 'minor_timber', boards: 'planks_dark', brace: 0.7, corbel: 'minor_dtrim', canBrace: (x, z) => (x > 0 ? z > 3 : z > 3.5) });
  // short corbels where the long braces give way to shelving
  R.geo((g) => { g.m('minor_dtrim'); for (const z of beams) for (const s of [-1, 1]) { if (s > 0 ? z > 3 : z > 3.5) continue; g.in(s > 0 ? R.x1 : R.x0, 0, z, -s * HP, () => { g.bmm(-0.16, R.h - 0.5, 0, 0.16, R.h - 0.34, 0.3, 0.02); g.bmm(-0.13, R.h - 0.64, 0, 0.13, R.h - 0.5, 0.18, 0.02); }); } });
  doorSurrounds(R, { mat: 'minor_dtrim', mw: 0.22, cols: false });
  const Wd = (z) => uOf(S.w, R.x0, z), E = (z) => uOf(S.e, R.x1, z), Sx = (x) => uOf(S.s, x, R.z1), Nx = (x) => uOf(S.n, x, R.z0);

  // ---- ranks of records along the walls
  S.w.at(Wd(0.6), () => {
    const top = cabinets(R, 0, 9, 6, { key: 'w1', bare: true, skip: (i, j) => i === 4 && j === 3 });
    R.geo((g, r) => { const t2 = upperShelves(g, 0, top + 0.04, 5.0, 3, r, { brackets: false, sh: 0.44 }); sign(g, 'sign_rec', 0, t2 + 0.32, 2.6, 0.3); g.m('minor_iron'); for (const s of [-1, 1]) g.bx(s - 0.02, t2, 0.3, s + 0.02, t2 + 0.1, 0.34); });
  });
  M.w.take(Wd(0.6) - 2.6, Wd(0.6) + 2.6, 0, 3);
  // the confiscated and highly dangerous drawer
  S.w.at(Wd(0.6), () => {
    const st = R.state('drawer', { open: false }), fx = fxAt(R, 0, 1.4, 1.0), y = 0.1 + 3 * DH;
    R.mover(0, y, CD - 0.02, 0, (g) => { drawerFront(g, 15, { mat: 'minor_redwood' }); drawerBody(g); g.m('minor_iron'); g.bb(0.16, 0.12, 0.03, 0.06, 0.07, 0.03, 0.008); ringV(g, 0.16, 0.17, 0.03, 0.022, 0.006, 8, 3); g.m('minor_parch').c(0.8, 0.7, 0.5); g.bx(-0.15, 0.27, -0.4, 0.15, 0.28, -0.1); }, (t, dt, m) => ({ z: 0.45 * eased(m, st.open ? 1 : 0, dt, 2.2) }),
      { id: 'drawer', prompt: '拉开没收物品抽屉 Open the confiscations drawer', useY: 0.18, r: 0.4, use: () => { st.open = !st.open; fx.sound('creak', 0.6, 1.3); if (st.open) { fx.sound('page', 0.6); fx.burst('dust', [0.5, 0.45, 0.4], 0.5); lines(fx, st, [['“没收物品，高度危险。”里面只有几张空白的旧羊皮纸。', '"Confiscated: Highly Dangerous." Inside lie only a few blank sheets of old parchment.'], ['抽屉深处有个信封，上面写着“速成魔法入门函授课程”。', 'At the back lies an envelope marked "Beginners\' Correspondence Course in Quick Magic".']]); } } });
  });
  S.w.at(Wd(4.4), () => cabinets(R, 0, 4, 5, { key: 'w2', vary: true })); M.w.take(Wd(4.4) - 1.2, Wd(4.4) + 1.2, 0, 2.5);
  S.s.at(Sx(-2.4), () => { cabinets(R, 0, 7, 6, { key: 's1' }); R.geo((g) => { framed(g, 'castleplan', 0.2, 3.75, 2.7, { mat: WOOD, f: 0.08, tint: [0.8, 0.78, 0.72] }); pinned(g, 'notice1', -1.65, 3.5, 0.4, 0.08, 0.012, [0.8, 0.75, 0.7]); pinned(g, 'notice3', 1.95, 3.7, 0.4, -0.1, 0.012, [0.8, 0.75, 0.7]); }); }); M.s.take(Sx(-2.4) - 2, Sx(-2.4) + 2, 0, 3);
  S.s.at(Sx(2.4), () => { cabinets(R, 0, 6, 5, { key: 's2', vary: true }); R.geo((g, r) => upperShelves(g, 0, 2.85, 3.6, 3, r)); }); M.s.take(Sx(2.4) - 1.8, Sx(2.4) + 1.8, 0, 2.5);
  S.n.at(Nx(2.6), () => { cabinets(R, 0, 6, 5, { key: 'n1', vary: true }); R.geo((g, r) => upperShelves(g, 0, 2.85, 3.6, 3, r)); }); M.n.take(Nx(2.6) - 1.8, Nx(2.6) + 1.8, 0, 2.5);
  S.w.at(Wd(4.4), () => R.geo((g) => { pinned(g, 'rules', -0.3, 3.2, 0.7, -0.04, 0.012, [0.75, 0.72, 0.66]); pinned(g, 'notice1', 0.5, 3.0, 0.4, 0.1, 0.012, [0.75, 0.72, 0.66]); pinned(g, 'notice3', 0.55, 3.6, 0.36, -0.06, 0.012, [0.75, 0.72, 0.66]); }));
  // a corner cupboard of ledgers closing the south-west gap
  S.s.at(Sx(-4.95), () => bookcase(R, 0, 0.95, 3.2, { mat: WOOD, d: 0.45, shelf: 0.42, fill: (g, a, b, y, h, d, i, j, r) => { archiveFill(g, a, b, y, h, d, r); return true; } }));
  // a free-standing double rank making a cramped aisle
  R.at(-1.6, 0, 3.75, 0, () => { cabinets(R, 0, 6, 4, { key: 'i1', vary: true }); R.at(0, 0, 0, PI, () => cabinets(R, 0, 6, 4, { key: 'i2', vary: true })); });

  // ---- the desk beneath the single oil lamp
  const dx = -1.4, dz = -1.6;
  R.geo((g) => rug(g, dx, dz, 2.6, 3.4, HP, 'minor_rug3', { tint: [0.6, 0.55, 0.5] }));
  R.at(dx, 0, dz, HP + 0.15, () => {
    R.solid(0, 0, 2.0, 0.95, 0.78);
    R.geo((g, r) => {
      g.in(0, 0, 0, PI, () => writingDeskG(g, 2.0, 0.95, WOOD, { leather: [0.12, 0.08, 0.05] }));
      g.in(0, 0.783, -0.12, PI, () => openBookG(g, 0.5, 0.34, OLDSPINES[1]));
      for (let i = 0; i < 7; i++) sheet(g, (r() - 0.5) * 1.5, 0.786 + i * 0.002, (r() - 0.5) * 0.6, r() * 3, 0.21, 0.28, [0.6, 0.55, 0.46]);
      // letter rack along the front edge
      g.in(0.15, 0.783, 0.36, PI, () => { g.m(WOOD); g.bx(-0.25, 0, -0.08, 0.25, 0.2, -0.06); g.bx(-0.25, 0, -0.08, 0.25, 0.015, 0.08); for (let i = 0; i <= 4; i++) g.bx(-0.25 + i * 0.125 - 0.006, 0, -0.08, -0.25 + i * 0.125 + 0.006, 0.18, 0.08); g.m('minor_parch').c(0.6); for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) g.bx(-0.22 + i * 0.125 + k * 0.025, 0.015, -0.05, -0.21 + i * 0.125 + k * 0.025, 0.13 + ((i + k) % 3) * 0.03, 0.07); g.c(1); });
      bundle(g, 0.1, 0, 0, r, 0.3);
      bookStack(g, -0.75, 0.783, 0.2, 5, 1.2, r, OLDSPINES);
      // a tin of polish and a ring of keys
      g.m('minor_pewter'); g.cyl(0.5, 0.783, 0.3, 0.05, 0.05, 0.07, 10);
      g.m('minor_iron'); g.torus(0.45, 0.79, -0.25, 0.06, 0.006, 12, 3); for (let i = 0; i < 5; i++) g.in(0.45, 0.792, -0.25, i * 0.5, () => { g.bx(0.05, 0, -0.005, 0.16, 0.008, 0.005); g.bx(0.13, 0, 0, 0.155, 0.008, 0.025); });
    });
    R.prop('minor_files', 0.75, 0.783, 0.1, 0.4); R.prop('inkwell', 0.32, 0.783, 0.05, 0); R.prop('tankard', -0.45, 0.783, -0.3, 1);
    R.movable('tome', -0.7, 0.783, -0.2, 0.5, { tint: [0.25, 0.18, 0.1] });
    candleGroup(R, -0.35, 0.783, 0.3, { n: 2, s: 0.8, light: 2.5, r: 4 });
    R.prop('minor_armchair', 0.05, 0, -1.05, 0.2, { tint: [0.3, 0.2, 0.12], seatOpts: { staff: true } });
    R.movable('stool', -1.5, 0, 0.6, 0.5);
  });
  R.geo((g) => { g.in(dx, 2.35, dz, () => oilLamp(g)); g.m('minor_iron'); chain(g, [dx, 3.1, dz], [dx, R.h, dz], 0.08); });
  R.sprite('halo', dx, 2.6, dz, 0.8, 0.8, { i: 0.22, color: CANDLE });
  R.light(dx, 2.3, dz, { i: 15, r: 9, color: [1, 0.66, 0.36], dir: [0, -1, 0], angle: 62, flicker: 0.05, size: 0.3, vol: 0.4 });
  R.light(dx, 2.4, dz, { i: 10, r: 11, color: [1, 0.62, 0.32], flicker: 0.06, size: 0.4, vol: 0.2 });

  // ---- chains and manacles, well polished
  const st = R.state('chains', {});
  const hangs = [[-3.9, -3.7, 1.5], [0.4, -3.7, 1.2], [1.6, -1.2, 1.6], [-3.2, 1.35, 1.3], [1.2, 1.35, 1.0], [0.2, 3.9, 1.4]];
  const fxC = fxAt(R, 0, 3, -1);
  hangs.forEach(([x, , len], i) => {
    const z = beams.reduce((a, b) => (Math.abs(b - hangs[i][1]) < Math.abs(a - hangs[i][1]) ? b : a));
    R.mover(x, R.h - 0.34, z, i, (g) => manacles(g, len), (t, dt, m) => { if (m.n === undefined) m.n = st.n || 0; if ((st.n || 0) !== m.n) { m.n = st.n; m.k = 1; } m.k = Math.max(0, m.k - dt * 0.3); const a = 0.015 + m.k * 0.25; return { rx: Math.sin(t * 3.2 + i) * a, rz: Math.cos(t * 2.7 + i * 2) * a * 0.7 }; }, { key: 'minor_man' + len, pad: 2 });
  });
  // wall board of restraints
  S.w.at(Wd(-4.2), () => {
    R.geo((g) => {
      g.m('minor_timber'); fbox(g, -1.3, 1.0, 0, 1.3, 2.9, 0.05, 0.015);
      g.m('minor_iron'); for (const y of [1.08, 2.82]) { g.bx(-1.3, y - 0.03, 0.05, 1.3, y + 0.03, 0.06, 'z'); for (let i = 0; i < 9; i++) boss(g, -1.2 + i * 0.3, y, 0.06, 0.015, 0.015, 0.01, 5); }
      // canes and a coil of rope above the board
      g.m('wood_raw').c(0.7); for (let i = 0; i < 5; i++) g.rod([-1.1, 3.25 + i * 0.07, 0.08 + (i % 2) * 0.03], [1.0 - i * 0.08, 3.27 + i * 0.07, 0.08 + (i % 2) * 0.03], 0.012, 0.006, 5); g.c(1);
      g.m('minor_iron'); for (const s of [-0.7, 0.6]) g.bb(s, 3.4, 0.06, 0.04, 0.45, 0.12, 0.005);
      g.m('rope'); for (let i = 0; i < 4; i++) g.tube(circ(0.9, 4.0, 0.2 + i * 0.012, 16, 0, TAU, 0.26 + i * 0.01).map((p) => [p[0], p[1], 0.05 + i * 0.03]), 0.016, { seg: 5 });
      g.m('minor_steel').c(0.5); chain(g, [-1.2, 4.3, 0.08], [0.5, 4.3, 0.08], 0.1, 0.35); chain(g, [-1.2, 4.3, 0.1], [-0.35, 4.3, 0.1], 0.09, 0.5); chain(g, [-0.35, 4.3, 0.1], [0.5, 4.3, 0.1], 0.09, 0.5);
      for (let i = 0; i < 5; i++) { const x = -1.0 + i * 0.5; g.m('minor_iron'); g.rod([x, 2.7, 0.05], [x, 2.72, 0.14], 0.012, 0.012, 4); stampAt(g, 'wman' + (i % 2), (q) => manacles(q, 0.9 + (i % 2) * 0.3), x, 2.68, 0.12); }
      g.m('minor_steel').c(0.5); chain(g, [-1.2, 1.25, 0.1], [1.2, 1.25, 0.1], 0.1, 0.25);
      g.in(0, 0, 0.4, () => tableG(g, 2.0, 0.6, 0.8, WOOD));
      for (let i = 0; i < 4; i++) { g.m('minor_enamel').c([[0.4, 0.1, 0.08], [0.1, 0.2, 0.35], [0.5, 0.4, 0.1], [0.15, 0.3, 0.15]][i]); g.cyl(-0.7 + i * 0.16, 0.8, 0.3 + (i % 2) * 0.1, 0.06, 0.06, 0.1 + (i % 2) * 0.06, 10); } g.c(1);
      g.m('minor_cloth').c(0.45, 0.4, 0.33); ell(g, 0.3, 0.82, 0.45, 0.15, 0.03, 0.1, 8); g.c(1);
      g.m('minor_steel').c(0.6); g.in(0.65, 0.83, 0.4, () => band(g, 0, 0, 0, 0.09, 0.06, 0.015, 12));
    });
    R.solid(0, 0.4, 2.0, 0.6, 0.8);
    R.use(0, 1.8, 0.2, '晃动镣铐 Rattle the manacles', () => { st.n = (st.n || 0) + 1; fxC.sound('armour', 0.8, 1.2); fxC.sound('clink', 0.7, 0.7); lines(fxC, st, [['镣铐擦得锃亮，上足了油。管理员一直盼着能再用上它们。', 'The manacles are polished and well oiled. The caretaker lives in hope of using them again.']]); }, { id: 'chains', r: 0.9 });
    R.light(0, 2.8, 1.8, { i: 5, r: 5, color: [1, 0.7, 0.45], flicker: 0.05, vol: 0 });
  });
  M.w.take(Wd(-4.2) - 1.4, Wd(-4.2) + 1.4, 0, 3);

  // ---- stove corner and the cat's basket
  stove(R, -1.6, -5.3, 0); M.n.take(Nx(-1.6) - 1.0, Nx(-1.6) + 1.0);
  // the caretaker's corner: a dresser of crockery and a grimy still life
  S.n.at(Nx(-3.9), () => {
    bookcase(R, 0, 1.8, 2.3, { mat: WOOD, base: 0.85, shelf: 0.48, d: 0.36, fill: (g, a, b, y, h, d, i, j, r) => {
      for (let x = a + 0.12; x < b - 0.1; x += 0.2 + r() * 0.06) {
        const k = r();
        if (k < 0.4) { g.m('minor_pewter'); g.in(x, y + 0.13, 0.1, [-0.2, 0, 0], () => zAxis(g, 0, 0, 0, () => g.lathe([[0, 0], [0.08, 0], [0.12, 0.02], [0.08, 0.008], [0, 0.008]], { seg: 12 }))); }
        else if (k < 0.7) { g.m('minor_enamel').c(r.pick([[0.35, 0.3, 0.22], [0.2, 0.14, 0.1], [0.15, 0.18, 0.2]])); g.lathe([[0.06, 0], [0.08, 0.08], [0.07, 0.18], [0.05, 0.2], [0.055, 0.23], [0, 0.23]], { x, y, z: d * 0.55, seg: 10 }); }
        else { g.m('minor_pewter'); g.cyl(x, y, d * 0.55, 0.045, 0.04, 0.12, 8); }
        g.c(1);
      }
      return true;
    } });
    R.geo((g, r) => { framed(g, 'stilllife', 0.1, 3.5, 1.0, { mat: 'minor_oldgilt', f: 0.09, roll: 0.03, tint: [0.8, 0.75, 0.7] }); g.in(-0.5, 2.44, 0.2, 0.2, () => deedBoxG(g, 0.4, 0.24, 0.28, 2)); bundle(g, 0.55, 2.44, 0.2, r, 0.25); });
  });
  M.n.take(Nx(-3.9) - 1, Nx(-3.9) + 1, 0, 3);
  R.prop('logs', -0.4, 0, -5.8, 0.1);
  R.prop('minor_armchair', -3.1, 0, -4.5, 1.3, { tint: [0.25, 0.2, 0.12], seat: false });
  R.prop('table_side', -3.2, 0, -3.6, 0); R.prop('teapot', -3.2, 0.62, -3.6, 0.5); R.prop('teacup', -3.08, 0.62, -3.5, 0);
  R.geo((g) => rug(g, -2.0, -4.3, 1.8, 2.4, HP + 0.1, 'minor_rug', { tint: [0.55, 0.5, 0.45] }));
  R.at(-0.3, 0, -4.4, 0.3, () => {
    R.geo((g) => { g.m('wicker'); g.lathe([[0.3, 0], [0.36, 0.16], [0.38, 0.18], [0.34, 0.18], [0.3, 0.05], [0, 0.05]], { seg: 16 }); g.m('minor_cloth').c(0.35, 0.12, 0.1); ell(g, 0, 0.09, 0, 0.3, 0.06, 0.3, 12); g.c(1); g.m('porcelain'); g.lathe([[0.06, 0], [0.1, 0.03], [0.095, 0.035], [0, 0.01]], { x: 0.55, z: 0.2, seg: 12 }); g.m('minor_enamel').c(0.9); g.disc(0.55, 0.025, 0.2, 0.08, 10); g.c(1); });
    R.shadow(0, 0, 0.7, 0.7);
    const fx = fxAt(R, 0, 0.3, 0);
    R.use(0, 0.3, 0, '查看猫篮 Look in the cat basket', (c, s) => { fx.sound('cat', 0.5); lines(fx, s, [['篮子里落着几根灰扑扑的猫毛。它的主人多半正在走廊里巡逻。', 'A few dusty hairs in the basket. Its owner is probably patrolling the corridors.']]); }, { id: 'cat', r: 0.5 });
  });

  // ---- confiscated oddments
  S.e.at(E(-3.6), () => bookcase(R, 0, 3.2, 2.6, { mat: WOOD, base: 0.8, shelf: 0.45, d: 0.45, fill: (g, a, b, y, h, d, i, j, r) => {
    let x = a + 0.05;
    while (x < b - 0.2) {
      const k = (r() * 6) | 0, z = d * 0.55, c = r.pick([[0.6, 0.1, 0.08], [0.15, 0.4, 0.15], [0.6, 0.45, 0.1], [0.15, 0.2, 0.5], [0.4, 0.15, 0.35]]);
      if (k === 0) { g.m('minor_enamel').c(c); g.lathe([[0, 0], [0.12, 0.01], [0.13, 0.0], [0.12, 0.025], [0, 0.035]], { x: x + 0.13, y, z, seg: 14 }); x += 0.3; } // flying disc
      else if (k === 1) { for (let q = 0; q < 4; q++) { g.m('minor_matte').c(0.2, 0.15, 0.08); g.ball(x + 0.06 + (q % 2) * 0.09, y + 0.045 + (q > 2 ? 0.07 : 0), z + (q === 2 ? 0.08 : 0), 0.045, 6); } x += 0.25; }
      else if (k === 2) { g.m('wood_raw').c(1); g.rod([x + 0.08, y, z], [x + 0.08, y + 0.15, z], 0.012, 0.012, 5); for (const s of [-1, 1]) g.rod([x + 0.08, y + 0.15, z], [x + 0.08 + s * 0.06, y + 0.27, z], 0.01, 0.01, 4); x += 0.2; }
      else if (k === 3) { for (let q = 0; q < 3; q++) { g.m('minor_enamel').c(mul(c, 0.7 + q * 0.15)); g.cyl(x + 0.04 + q * 0.07, y, z, 0.025, 0.025, 0.2, 8); g.cyl(x + 0.04 + q * 0.07, y + 0.2, z, 0.03, 0, 0.06, 8); } x += 0.26; }
      else if (k === 4) { g.m('minor_leather').c(c); g.blk(x + 0.12, y, z, 0.22, 0.14, 0.16, 0.01); g.m('minor_parch').c(1); g.vrect(x + 0.07, y + 0.05, x + 0.17, y + 0.1, z + 0.083); x += 0.28; }
      else { g.m('minor_enamel').c(c); g.ball(x + 0.1, y + 0.1, z, 0.1, 10); x += 0.25; }
      g.c(1);
    }
    return true;
  } }));
  M.e.take(E(-3.6) - 1.7, E(-3.6) + 1.7, 0, 3);
  S.e.at(E(-3.6), () => {
    R.geo((g, r) => {
      sign(g, 'sign_conf', 0, 3.25, 2.6);
      // confiscated brooms racked overhead
      g.m(WOOD); for (const s of [-0.55, 0.55]) g.bb(s, 4.05, 0.1, 0.05, 0.8, 0.2, 0.01);
      for (let i = 0; i < 3; i++) g.in(-0.85 + i * 0.1, 3.8 + i * 0.26, 0.14, [0, 0, -HP + (i - 1) * 0.03], () => racingBroom(g, 1.6));
      g.in(-1.2, 2.74, 0.25, 0.3, () => deedBoxG(g, 0.4, 0.24, 0.28, 1)); bundle(g, 1.1, 2.74, 0.25, r, 0.22);
    });

  });
  S.e.at(E(1.33), () => wallClock(R, 0, 3.95, 0.35, { mat: WOOD }));

  // notices and cleaning gear by the door
  S.e.at(E(4.2), () => {
    R.geo((g) => {
      pinned(g, 'rules', -0.5, 2.0, 0.9, 0.02, 0.012); noticeBoard(g, 0.75, 1.95, 1.0, 0.8, { mat: WOOD, names: ['notice1', 'notice3', 'notice1'] });
      g.m(WOOD); g.bb(0, 1.25, 0.03, 2.4, 0.1, 0.05, 0.01);
      // the caretaker's coat on a peg
      g.m('minor_cloth').c(0.16, 0.12, 0.09); g.in(1.0, 0, 0.14, 0, () => g.lathe([[0.26, 0.35], [0.24, 0.7], [0.2, 1.05], [0.08, 1.25], [0.03, 1.3]], { seg: 12, smooth: true, rmod: (t) => 1 + 0.1 * Math.sin(t * TAU * 6) }), [1, 1, 0.45]); g.c(1);
      g.in(-0.6, 0, 0.5, () => mopBucket(g));
    });
    R.post(-0.6, 0.5, 0.22, 0.4);
    R.prop('broom', 0.1, 0, 0.25, 0, { rot: [-0.15, 0, 0] }); R.prop('broom', 0.4, 0, 0.25, 0.5, { rot: [-0.15, 0, 0.1] });
    R.prop('bucket', -1.1, 0, 0.4, 0);
  });
  M.e.take(E(4.2) - 1.3, E(4.2) + 1.3, 0, 3);
  S.e.at(E(-0.8), () => R.geo((g) => { g.m(WOOD); fbox(g, -0.4, 1.3, 0, 0.4, 2.0, 0.04, 0.01); for (let i = 0; i < 12; i++) { const x = -0.3 + (i % 6) * 0.12, y = 1.85 - ((i / 6) | 0) * 0.3; g.m(i % 3 ? 'minor_iron' : 'minor_brass'); ringV(g, x, y, 0.06, 0.025, 0.006, 8, 3); g.bx(x - 0.006, y - 0.16, 0.055, x + 0.006, y - 0.02, 0.065); g.bx(x, y - 0.16, 0.055, x + 0.03, y - 0.12, 0.065); } }));

  // overflow: crates, ladders, heaps of paper
  R.prop('ladder', -5.5 + 1.3, 0, -1.2, HP, { rot: [-0.22, 0, 0] });
  R.prop('minor_crate', 4.5, 0, -1.2, 0.2); R.prop('minor_files', 4.5, 0.7, -1.2, 1.0); R.prop('minor_crate', 3.75, 0, -1.4, -0.2, { s: 0.8 });
  R.breakable('bottle', 3.7, 0.56, -1.45, 0, { tint: [0.3, 0.4, 0.2], s: 1.3 }); R.breakable('jar', 3.85, 0.56, -1.3, 0, { tint: [0.5, 0.4, 0.2] });
  stocks(R, 2.0, -3.6, 0.5);
  // notices and spare manacles in the gaps
  S.n.at(Nx(0.15), () => R.geo((g) => { pinned(g, 'notice1', -0.2, 2.4, 0.42, 0.05, 0.012, [0.75, 0.72, 0.66]); pinned(g, 'notice3', 0.25, 2.2, 0.36, -0.08, 0.014, [0.75, 0.72, 0.66]); pinned(g, 'rules', 0, 3.7, 0.7, 0.03, 0.012, [0.75, 0.72, 0.66]); }));
  S.s.at(Sx(0.15), () => R.geo((g) => { for (let i = 0; i < 2; i++) stampAt(g, 'wman' + i, (q) => manacles(q, 0.9 + i * 0.3), (i - 0.5) * 0.5, 4.3, 0.1); g.m(WOOD); g.bb(0, 4.38, 0.05, 1.0, 0.12, 0.1, 0.01); }));
  heap(R, 0.6, 3.8, 4); heap(R, -1.3, -0.05, 3); heap(R, 0.4, -5.0, 3); heap(R, -4.3, -2.4, 3);
  // a sorting table heaped with files
  R.at(2.75, 0, 3.75, 0.15, () => {
    R.solid(0, 0, 1.3, 0.7, 0.8);
    R.geo((g, r) => { tableG(g, 1.3, 0.7, 0.8, WOOD); bundle(g, -0.4, 0.8, 0, r, 0.35); bundle(g, -0.1, 0.8, -0.12, r, 0.25); g.in(0.35, 0.8, 0.05, 0.4, () => deedBoxG(g, 0.4, 0.24, 0.28, 3)); bookStack(g, 0.2, 0, 0, 5, 1.2, r, OLDSPINES); g.in(0.0, 0.8, 0.2, () => lanternG(g, 0.6)); });
    R.light(0, 1.5, 0.3, { i: 3, r: 5, color: CANDLE, flicker: 0.06 });
  });
  R.prop('minor_files', -3.7, 0, 3.4, 0.3, { s: 1.5 }); R.prop('minor_papers', -3.75, 0, 4.1, 0.8, { s: 1.6 });
  R.geo((g, r) => {
    const drifts = [[0.7, 3.2], [-2.6, -0.2], [1.6, 2.9], [-4.2, 1.5], [2.4, -4.9], [0.2, 0.6]];
    for (let i = 0; i < 30; i++) { const c = drifts[i % drifts.length]; sheet(R.d, c[0] + (r() - 0.5) * 1.6, 0.02 + i * 0.0004, c[1] + (r() - 0.5) * 1.6, r() * 6, 0.21, 0.28, [0.55, 0.5, 0.42]); }
    for (let i = 0; i < 5; i++) bookStack(R.d, -0.1 + (i % 2) * 0.4 + r() * 0.05, 0, 5.3 + (i >> 1) * 0.4, 4 + ((r() * 6) | 0), 1.3, r, OLDSPINES);
    g.m('minor_puddle'); fanY(g, 4.0, 0.008, 3.4, blobPoly(0.5, r, 12, 1, 1.3, 0.4));
    for (let i = 0; i < 8; i++) R.fx.stain(lerp(-4, 4, r()), 0, lerp(-5, 5, r()), 0.8 + r(), 0.35);
  });
  eachWall(R, (g, map, w) => { for (let i = 0; i < 4; i++) R.fx.wallStain((g.R() - 0.5) * (w.len - 2), 3.8, 0.012, 1.5 + g.R(), 2.4, 0.4); });
  wainscotAll(R, 1.1, { mat: 'minor_greenwood' });
  cobwebs(R, 4, 1.2);
  R.light(-3.2, 3.0, 1.0, { i: 7, r: 7, color: [1, 0.68, 0.4], flicker: 0.04, vol: 0.05 });
  R.light(-1.5, 3.4, 4.6, { i: 5, r: 6, color: [1, 0.68, 0.4], flicker: 0.04, vol: 0.05 });
  S.e.at(E(2.75), () => bracketLamp(R, 0, 2.2, { light: 6, r: 7 }));
  R.light(3.0, 3.0, -3.6, { i: 5, r: 6, color: [1, 0.68, 0.4], flicker: 0.04, vol: 0.05 });
  motes(R, dx, 1.8, dz, [3, 2, 3], { rate: 5 });

  R.node(1.5, 1.2);
  R.view([3.3, 1.8, 1.9], [-3, 1.8, -1.8], 72);
  R.view([2.4, 1.85, -1.9], [-4.5, 1.8, 3.0], 72);
  R.view([-2.6, 1.6, 1.9], [-5.2, 1.5, 0.4], 62);
}

export const caretakerDef = pooled({
  style: shell({ wall: 'minor_dingy', trim: 'minor_dtrim', floor: 'minor_dboards', ceiling: 'custom', ceilAt: () => 5.05 }),
  look: { min: 0.7, bounce: [0.03, 0.022, 0.013], day: 0.02, base: [0.006, 0.006, 0.006], haze: 0.01, topFall: 0.45, grime: 1 },
  reroute: true, fixtures: false, build,
});
