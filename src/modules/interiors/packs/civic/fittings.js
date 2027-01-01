// Larger built-in pieces: hearths, cabinets, bookcases, light fittings, joinery.
import { M, mat, PI, HP, TAU, lerp, clamp, curve, smooth, qbez, memo, put, latheZ, latheX, ringZ, discZ, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, drawer, frame, mouldBox, rosette, scroll, beamSweep, opening, shift, archPts, offset2, topAt, light, flameAt, taper, CANDLE, AMBER, FIRE, rng } from './common.js';
import { remedyRow, BOOKS, bookStack, book, crock, CROCKS } from './props.js';

// ------------------------------------------------------------------ hearth
/**
 * Carved chimneypiece on the wall of the current frame. Returns {top, d, w}.
 * o: {w,h,d,mat,breast,breastMat,over:'wood'|'stone'|null,overMat,light,r,style}
 */
export function hearth(R, o = {}) {
  const w = o.w || 2.6, h = o.h || 1.6, d = o.d || 0.6, ow = o.ow || w * 0.56, oh = o.oh || h * 0.68, top = o.top ?? R.h, m = o.mat || 'sstone';
  R.solid(0, d / 2, w, d, 3, 0);
  R.geo((g, r) => {
    const pts = opening(o.shape || 'tudor', ow, oh, 7, oh * 0.35);
    // hearthstone
    M(g, o.slab || 'flags_dark'); g.bmm(-w / 2 - 0.15, 0, 0, w / 2 + 0.15, 0.05, d + 0.6, 0.015, { skip: 'y' });
    M(g, m);
    g.wallHole(-w / 2, w / 2, 0, h, pts, d);
    for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d], [s * w / 2, h, d], [s * w / 2, h, 0], [s, 0, 0]);
    g.archMould(pts, 'archivolt', 0.14, 0.07, d);
    // jambs with consoles
    const jw = (w - ow) / 2;
    for (const s of [-1, 1]) {
      const cx = s * (ow / 2 + jw / 2 + 0.05), pw = Math.min(0.26, jw - 0.16);
      g.bmm(cx - pw / 2 - 0.03, 0.05, d - 0.02, cx + pw / 2 + 0.03, 0.3, d + 0.14, 0.015);
      g.bmm(cx - pw / 2, 0.3, d - 0.02, cx + pw / 2, h - 0.42, d + 0.09, 0.015);
      field(g, cx - pw / 2 + 0.04, 0.4, cx + pw / 2 - 0.04, h - 0.5, d + 0.09, 0.025, 0.015);
      g.in(cx, h - 0.14, d, -HP, () => g.prism([[0, -0.32], [0.08, -0.32], [0.1, -0.24], [0.16, -0.16], [0.2, -0.06], [0.2, 0], [0, 0]], -pw / 2, pw / 2, { bevel: 0.012 }));
    }
    // frieze and shelf
    const fy = (oh + 0.14 + h - 0.14) / 2, fh = h - 0.14 - oh - 0.14;
    if (fh > 0.12) { M(g, o.frieze || m); g.bb(0, fy, d + 0.015, ow * 0.9, fh * 0.8, 0.03, 0.01); M(g, m); rosette(g, 0, fy, d + 0.03, Math.min(0.1, fh * 0.4)); }
    mouldBox(g, -w / 2, 0, w / 2, d + 0.06, h - 0.16, 'cornice', 0.12, 0.16, false);
    g.bx(-w / 2, h - 0.16, d - 0.01, w / 2, h, d + 0.06, 'zy');
    g.bmm(-w / 2 - 0.16, h, 0, w / 2 + 0.16, h + 0.08, d + 0.22, 0.02);
    // firebox
    g.m('soot'); g.reveal(pts, d, 0.06, { aoIn: 0.45 }); g.ao(0.5); g.fill(pts, 0.06); g.ao(1);
    M(g, 'iron'); g.bb(0, oh * 0.38, 0.08, ow * 0.6, oh * 0.6, 0.03, 0.01);
    // grate and dogs
    const gz = d * 0.55;
    for (const s of [-1, 1]) { g.bx(s * ow * 0.28 - 0.02, 0.05, 0.15, s * ow * 0.28 + 0.02, 0.16, d - 0.08); turned(g, s * ow * 0.28, 0.05, d - 0.08, 0.36, 0.025, 0, 6); }
    for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * ow * 0.5; g.rod([x, 0.14, gz + 0.16], [x, 0.34, gz + 0.2], 0.01, 0.01, 4, false); }
    g.rod([-ow * 0.27, 0.32, gz + 0.2], [ow * 0.27, 0.32, gz + 0.2], 0.014, 0.014, 4);
    M(g, 'brass'); for (const s of [-1, 1]) blob(g, s * ow * 0.28, 0.45, d - 0.08, 0.045, 1, 1, 1, 8);
    // fender
    if (o.fender !== false) { const fw = w / 2 - 0.05, fz = d + 0.5; g.mouldPath([[-fw, d + 0.15], [-fw, fz], [fw, fz], [fw, d + 0.15]], 0.05, [[0, 0], [0.02, 0], [0.02, 0.12], [0, 0.12], [0, 0]], 0.02, 0.12); for (const s of [-1, 1]) blob(g, s * (fw + 0.01), 0.2, fz + 0.01, 0.03); }
    M(g, o.cold ? 'black' : 'coals'); g.surf(8, 4, (u, v) => [(u - 0.5) * ow * 0.55, 0.08 + Math.sin(u * PI) * Math.sin(v * PI) * 0.16 + 0.02 * Math.sin(u * 30 + v * 20), gz + (v - 0.5) * 0.36], { facing: [0, 1, 0] });
    g.m('bark').c(0.45);
    g.rod([-ow * 0.26, 0.26, gz - 0.05], [ow * 0.26, 0.28, gz + 0.05], 0.065, 0.06, 7); g.rod([-ow * 0.22, 0.36, gz + 0.1], [ow * 0.2, 0.33, gz - 0.08], 0.055, 0.055, 7); g.rod([-ow * 0.05, 0.24, gz - 0.12], [ow * 0.24, 0.42, gz + 0.06], 0.05, 0.045, 7); g.c(1);
    // chimney breast
    if (top > h + 0.3) {
      const bw = w / 2 - (o.inset ?? 0.12), bd = o.bd ?? d - 0.18;
      M(g, o.breastMat || R.style.wall); g.bx(-bw, h + 0.08, 0, bw, top, bd, 'yYz');
      if (o.over) o.over(g, bw, h + 0.08, bd, top);
    }
    if (!o.cold) R.fx.wallStain(0, oh + 0.1, d + 0.075, ow * 0.8, 0.5, 0.25);
  });
  let l = null;
  if (!o.cold) {
    const gz = d * 0.55;
    const fs = [R.sprite('fire', 0, 0.22, gz, ow * 0.3, oh * 0.6, { i: 1.1, min: 0.7 }), R.sprite('fire', ow * 0.1, 0.22, gz - 0.06, ow * 0.2, oh * 0.45, { i: 0.8, min: 0.7 }), R.sprite('fire', -ow * 0.12, 0.22, gz + 0.05, ow * 0.16, oh * 0.38, { i: 0.7, min: 0.7 })];
    l = R.light(0, o.ly ?? 0.8, d + (o.out ?? 0.55), { i: o.light || 26, r: o.r || 11, color: FIRE, flicker: 0.18, mode: 'fire', size: 0.6, vol: 0.15 });
    R.glow(0, 0.03, d + 1.1, 2.0, [0, 1, 0], FIRE, 0.1, { min: 0.7 });
    R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
  }
  return { y: h + 0.08, d, w, z: d * 0.6 + 0.1, light: l, bd: o.bd ?? d - 0.18 };
}

// ------------------------------------------------------------------ joinery
/** Run of framed and fielded panelling on the z=0 wall. */
export function panelling(g, x0, x1, y0, y1, o = {}) {
  const m = o.mat || 'dark', W = x1 - x0; if (W < 0.25) return;
  const n = Math.max(1, Math.round(W / (o.pitch || 0.75))), pw = W / n, H = y1 - y0;
  const rows = o.rows || (H > 2.2 ? [0.32, 0.68] : H > 1.5 ? [0.4, 0.6] : [1]);
  const sk = y0 < 0.05 ? 0.22 : 0.06, z = o.z || 0, st = 0.055;
  M(g, m); g.c(0.8); g.vrect(x0, y0, x1, y1, z + 0.015); g.c(1);
  const inner = H - sk - 0.08;
  let y = y0 + sk;
  // rails
  g.bx(x0, y1 - 0.08 - st, z, x1, y1 - 0.04, z + 0.04, 'zy');
  for (let j = 0; j < rows.length; j++) {
    const rh = inner * rows[j];
    g.bx(x0, y, z, x1, y + st, z + 0.04, 'z');
    for (let i = 0; i <= n; i++) { const x = clamp(x0 + i * pw, x0 + st / 2, x1 - st / 2); g.bx(x - st / 2 - (i && i < n ? st / 2 : 0), y + st, z, x + st / 2 + (i && i < n ? st / 2 : 0), y + rh - (j === rows.length - 1 ? st : 0), z + 0.04, 'zyY'); }
    for (let i = 0; i < n; i++) {
      const a = x0 + i * pw + st + 0.01, b = x0 + (i + 1) * pw - st - 0.01, c = y + st + 0.01, d = y + rh - (j === rows.length - 1 ? st : 0) - 0.01;
      if (b - a < 0.15 || d - c < 0.15) continue;
      g.jit(0.18);
      if (o.linen && d - c > 0.5) linenfold(g, a, c, b, d, z + 0.015);
      else field(g, a + 0.015, c + 0.015, b - 0.015, d - 0.015, z + 0.015, Math.min(0.06, (b - a) * 0.18), 0.022);
    }
    g.c(1); y += rh;
  }
  if (y0 < 0.05) g.mould(x0, x1, 0, 'plinth', 0.075, sk, z);
  if (o.cap !== false) g.mould(x0, x1, y1 - 0.07, o.capProf || 'dado', 0.1, 0.12, z);
}
function linenfold(g, a, c, b, d, z) {
  const n = Math.max(2, Math.round((b - a) / 0.11)), w = (b - a) / n;
  for (let i = 0; i < n; i++) { const x = a + i * w; g.surf(4, 1, (u, v) => [x + u * w, lerp(c + 0.04, d - 0.04, v), z + 0.022 * Math.sin(u * PI)], { facing: [0, 0, 1] }); g.face([x, c + 0.04, z], [x + w, c + 0.04, z], [x + w / 2, c, z], null, [0, 0, 1]); }
}
/** Flat pilaster. */
export function pilaster(g, x, y0, y1, w = 0.3, d = 0.08, m = 'dark', o = {}) {
  M(g, m);
  g.bmm(x - w / 2 - 0.03, y0, 0, x + w / 2 + 0.03, y0 + 0.3, d + 0.04, 0.012, { skip: 'y' });
  g.bmm(x - w / 2, y0 + 0.3, 0, x + w / 2, y1 - 0.25, d, 0.01);
  if (o.flute !== false && !g.lod) for (let i = -1; i <= 1; i++) g.bx(x + i * w * 0.26 - w * 0.06, y0 + 0.45, d, x + i * w * 0.26 + w * 0.06, y1 - 0.4, d + 0.015, 'z');
  if (o.capMat) M(g, o.capMat);
  mouldBox(g, x - w / 2, 0, x + w / 2, d, y1 - 0.28, 'cavetto', 0.06, 0.2, false);
  g.bmm(x - w / 2 - 0.07, y1 - 0.08, 0, x + w / 2 + 0.07, y1, d + 0.07, 0.01);
  g.bx(x - w / 2, y1 - 0.28, 0, x + w / 2, y1 - 0.08, d, 'zyY');
}

// ------------------------------------------------------------------ storage
/** Row of modelled book spines, cheap. */
export function spines(g, x0, x1, y, z, hMax, R, o = {}) {
  let x = x0;
  while (x < x1 - 0.03) {
    const q = R();
    if (q < 0.05 && x1 - x > 0.4) { bookStack(g, x + 0.17, y, z - 0.12, R.int(2, 4), R, 0.95); x += 0.36; continue; }
    if (q < 0.07) { x += 0.08; continue; }
    const run = R.int(3, 9), base = R.pick(BOOKS), hh = hMax * (0.68 + R() * 0.3), same = R() < 0.4;
    for (let i = 0; i < run && x < x1 - 0.03; i++) {
      const t = same ? 0.045 : 0.028 + R() * 0.04, h = same ? hh : hMax * (0.65 + R() * 0.33), zf = z - R() * 0.025;
      if (x + t > x1) break;
      M(g, 'leather'); g.jit(0.35, same ? base : R.pick(BOOKS));
      g.bx(x, y, zf - 0.2, x + t - 0.003, y + h, zf, 'yz');
      if (!o.plain && (same || R() < 0.5)) { M(g, 'gilt', 0.8); g.vrect(x + 0.005, y + h * 0.8, x + t - 0.008, y + h * 0.84, zf + 0.002); g.vrect(x + 0.005, y + h * 0.14, x + t - 0.008, y + h * 0.17, zf + 0.002); }
      x += t;
    }
  }
  g.c(1);
}
/**
 * Bookcase / dresser with its back at z=0. o.fill(g,xa,xb,y,h,z,R,i,j) or 'books'.
 */
export function bookcase(g, x0, x1, h, o = {}) {
  const m = o.mat || 'dark', d = o.d || 0.38, base = o.base ?? 0.8, R = o.R || g.R, W = x1 - x0;
  const nb = Math.max(1, Math.round(W / (o.bay || 1.1))), bw = W / nb, bd = base > 0.3 ? d + 0.1 : d;
  M(g, m);
  g.bmm(x0 - 0.02, 0, 0, x1 + 0.02, 0.12, bd + 0.02, 0.012, { skip: 'y' });
  let y0 = 0.12;
  if (base > 0.3) {
    g.bx(x0, 0.12, 0, x1, base - 0.04, bd, 'zyY');
    for (let i = 0; i < nb; i++) {
      const cx = x0 + (i + 0.5) * bw;
      if (o.drawers) { const k = o.drawers, dh = (base - 0.2) / k; for (let j = 0; j < k; j++) for (let q = 0; q < (o.dcols || 2); q++) { const dc = o.dcols || 2, dw = (bw - 0.06) / dc; M(g, m); g.jit(0.15); drawer(g, cx - (bw - 0.06) / 2 + dw * (q + 0.5), 0.16 + dh * (j + 0.5), dw - 0.02, dh - 0.02, bd); if (o.labels) { g.m('parchment').c(0.7); g.vrect(cx - (bw - 0.06) / 2 + dw * (q + 0.5) - 0.04, 0.16 + dh * (j + 0.5) + dh * 0.15, cx - (bw - 0.06) / 2 + dw * (q + 0.5) + 0.04, 0.16 + dh * (j + 0.5) + dh * 0.15 + 0.035, bd + 0.023); } } M(g, m); }
      else { for (const s of [-1, 1]) { panel(g, cx + s * bw / 4, (0.12 + base) / 2 - 0.02, bw / 2 - 0.05, base - 0.24, bd); M(g, 'brass'); knob(g, cx + s * 0.06, base * 0.6, bd + 0.018); M(g, m); } }
    }
    M(g, o.topMat || m); g.bmm(x0 - 0.03, base - 0.04, 0, x1 + 0.03, base, bd + 0.04, 0.012); M(g, m);
    y0 = base;
  }
  if (h <= y0 + 0.2) return { y: y0, d: bd };
  M(g, o.back || m, o.backTint ?? 0.6); g.ao(0.7); g.vrect(x0, y0, x1, h, 0.02); g.ao(1); M(g, m);
  for (let i = 0; i <= nb; i++) { const x = clamp(x0 + i * bw, x0 + 0.03, x1 - 0.03); g.bmm(x - 0.03, y0, 0, x + 0.03, h, d, 0.008); if (o.cols !== false) g.bx(x - 0.04, y0, d, x + 0.04, h, d + 0.02, 'zyY'); }
  const ns = o.ns || Math.max(1, Math.round((h - y0) / (o.shelf || 0.4))), sh = (h - y0) / ns;
  for (let j = 1; j <= ns; j++) { const y = y0 + j * sh; g.bx(x0 + 0.03, y - 0.03, 0.02, x1 - 0.03, y, d - 0.01, 'zxX'); }
  // cornice
  g.bx(x0 - 0.02, h, 0, x1 + 0.02, h + 0.14, d + 0.03, 'z');
  mouldBox(g, x0 - 0.02, 0, x1 + 0.02, d + 0.03, h, 'cornice', 0.08, 0.14, false);
  g.bx(x0 - 0.1, h + 0.14, 0, x1 + 0.1, h + 0.17, d + 0.11, 'z');
  for (let i = 0; i < nb; i++) for (let j = 0; j < ns; j++) {
    const xa = x0 + i * bw + 0.06, xb = x0 + (i + 1) * bw - 0.06, y = y0 + j * sh;
    if (typeof o.fill === 'function') o.fill(g, xa, xb, y, sh - 0.03, d, R, i, j);
    else if (o.fill === 'tex' || (o.texAbove && y > o.texAbove)) { g.m('books_dark').c(1).ao(0.85); const hh = Math.min(sh - 0.04, 0.38); g.shelfRow(xa, xb, y, hh, d - 0.08, R.int(0, 3), R() * 5); g.ao(1); g.m('pages').c(0.3); g.hrect(xa, 0.05, xb, d - 0.08, y + hh * 0.75); g.c(1); }
    else if (o.fill !== null) spines(g, xa, xb, y, d - 0.06, Math.min(sh - 0.05, 0.32), R, o);
  }
  if (o.glazed) {
    for (let i = 0; i < nb; i++) {
      const xa = x0 + i * bw + 0.04, xb = x0 + (i + 1) * bw - 0.04, nd = bw > 0.8 ? 2 : 1, dw = (xb - xa) / nd;
      for (let k = 0; k < nd; k++) glazedDoor(g, xa + k * dw, xa + (k + 1) * dw, y0 + 0.01, h - 0.03, d + 0.005, m, k === 0 && nd === 2 ? 1 : -1, o.gothic);
    }
  }
  g.c(1);
  return { y: y0, d: bd, sh, ns };
}
export function glazedDoor(g, xa, xb, y0, y1, z, m, side = 1, gothic = false) {
  const f = 0.04; M(g, m);
  g.bx(xa, y0, z - 0.012, xa + f, y1, z + 0.012); g.bx(xb - f, y0, z - 0.012, xb, y1, z + 0.012);
  g.bx(xa + f, y0, z - 0.012, xb - f, y0 + f * 1.4, z + 0.012, 'xX'); g.bx(xa + f, y1 - f, z - 0.012, xb - f, y1, z + 0.012, 'xX');
  const iw = xb - xa - 2 * f, ih = y1 - y0 - f * 2.4, cx = (xa + xb) / 2, yb = y0 + f * 1.4;
  if (gothic) {
    const pts = shift(archPts('gothic', iw, ih, 5), cx, yb);
    g.sweep(pts.slice(1, -1).map((p) => [p[0], p[1], z]), [[-0.008, -0.01], [0.008, -0.01], [0.008, 0.01], [-0.008, 0.01]], { closed: true, side: [0, 0, 1] });
    g.bx(cx - 0.008, yb, z - 0.008, cx + 0.008, yb + ih - iw * 0.5, z + 0.008, 'yY');
  } else {
    g.bx(cx - 0.008, yb, z - 0.008, cx + 0.008, yb + ih, z + 0.008, 'yY');
  }
  const nr = Math.max(1, Math.round(ih / 0.45));
  for (let i = 1; i < nr; i++) { const y = yb + (ih * i) / nr; if (gothic && y > yb + ih - iw * 0.6) continue; g.bx(xa + f, y - 0.008, z - 0.008, xb - f, y + 0.008, z + 0.008, 'xX'); }
  M(g, 'brass'); knob(g, side > 0 ? xb - 0.025 : xa + 0.025, y0 + Math.min(0.5, ih * 0.4), z + 0.012, 0.012);
  M(g, 'glass'); g.vrect(xa + f, yb, xb - f, yb + ih, z);
}
/** Apothecary cabinet full of remedies. */
export function remedyCabinet(g, x0, x1, h, R, o = {}) {
  return bookcase(g, x0, x1, h, { mat: 'oak', d: 0.34, base: 0.95, drawers: 4, dcols: 3, labels: true, shelf: 0.36, R, back: o.back || 'paints', backTint: 0.8, fill: (g, xa, xb, y, sh, d, R) => remedyRow(g, xa, xb, y, d * 0.62, sh, R, { back: d >= 0.34, ...(o.row || {}) }), ...o });
}

// ------------------------------------------------------------------ light fittings
/** Two-branch wall sconce at (x,y) on the current wall. */
export function wallSconce(R, x, y, z = 0, o = {}) {
  const n = o.n || 2, xs = n === 1 ? [0] : n === 2 ? [-0.17, 0.17] : [-0.22, 0, 0.22], m = o.mat || 'brass';
  R.geo(() => put(R.d, memo(`sconce${n}${m}${o.shade ? 1 : 0}`, (g) => {
    M(g, m);
    g.in(0, 0, 0, [HP, 0, 0], () => g.lathe([[0.08, 0], [0.075, 0.015], [0.04, 0.03], [0.02, 0.05], [0, 0.055]], { seg: 12 }), [0.8, 1, 1.8]);
    for (const a of xs) {
      const zz = a === 0 && n === 3 ? 0.28 : 0.22;
      pipe(g, [[0, -0.02, 0.04], [a * 0.4, -0.12, 0.12], [a * 0.9, -0.08, zz], [a, 0.04, zz]], 0.011, 5, 3);
      g.lathe([[0.01, 0.03], [0.05, 0.06], [0.048, 0.068], [0.022, 0.065], [0.022, 0.1]], { x: a, z: zz, seg: 8 });
    }
    M(g, 'wax'); for (const a of xs) g.cyl(a, 0.1, a === 0 && n === 3 ? 0.28 : 0.22, 0.016, 0.015, 0.16, 6);
  }), x, y, z));
  const fs = xs.map((a) => flameAt(R, x + a, y + 0.26, z + (a === 0 && n === 3 ? 0.28 : 0.22)));
  const l = o.light ? light(R, x, y + 0.45, z + (o.out ?? 0.7), o.light, o.r || 8, { flicker: 0.1, ...(o.lo || {}) }) : null;
  if (o.glow !== 0) R.glow(x, y + 0.35, z + 0.02, o.glow || 0.8, [0, 0, 1], CANDLE, 0.06);
  if (o.use) R.flame(fs, { light: l });
  return l;
}

/** Branched brass chandelier. y = height of the main ring. */
export function brassChandelier(R, x, y, z, o = {}) {
  const r = o.r || 0.8, tiers = o.tiers || 2, n0 = o.n || 8, m = o.mat || 'brass', top = o.top ?? R.h;
  const T = []; for (let t = 0; t < tiers; t++) T.push({ r: r * (1 - t * 0.38), y: t * r * 0.55, n: Math.max(4, n0 - t * 3) });
  const hubTop = (tiers - 1) * r * 0.55 + 0.5;
  R.geo((g) => {
    put(g, memo(`chand${r}${tiers}${n0}${m}`, (g) => {
      M(g, m);
      const prof = [[0, -0.5], [0.04, -0.44], [0.03, -0.38], [0.12, -0.28], [0.14, -0.2], [0.08, -0.1], [0.04, -0.05]];
      for (const t of T) prof.push([0.07, t.y - 0.02 + 0.0], [0.09, t.y + 0.04], [0.04, t.y + 0.1], [0.06, t.y + 0.2], [0.03, t.y + 0.3]);
      prof.push([0.05, hubTop - 0.1], [0.015, hubTop]);
      g.lathe(prof.filter((p, i) => i === 0 || p[1] > prof[i - 1][1]), { seg: 12, crease: 60 });
      for (const t of T) for (let i = 0; i < t.n; i++) g.in(0, t.y, 0, (i / t.n) * TAU + t.y, () => {
        M(g, m);
        pipe(g, [[0, 0.02, 0.06], [0, -0.14, t.r * 0.35], [0, -0.12, t.r * 0.7], [0, 0.0, t.r * 0.95], [0, 0.1, t.r]], 0.014, 5, 3);
        if (!g.lod) g.tube(curve(8, (q) => { const a = q * 5; return [0, 0.02 + Math.sin(a) * 0.06 * (1 - q * 0.6) + 0.06, t.r * 0.45 + Math.cos(a) * 0.07 * (1 - q * 0.6)]; }), 0.007, { seg: 3 });
        g.lathe([[0.012, 0.09], [0.06, 0.12], [0.058, 0.13], [0.026, 0.125], [0.026, 0.17]], { z: t.r, seg: 8 });
        if (o.drops) { M(g, 'drop', [0.9, 0.85, 0.75]); gem(g, 0, -0.24, t.r * 0.55, 0.025, 2); M(g, m); g.rod([0, -0.14, t.r * 0.55], [0, -0.2, t.r * 0.55], 0.003, 0.003, 3, false); }
        taper(g, 0, 0.17, t.r, 0.18, 0.018);
      });
    }), x, y, z);
    M(g, m); chainV(g, x, y + hubTop, top, z);
  });
  for (const t of T) for (let i = 0; i < t.n; i++) { const a = (i / t.n) * TAU + t.y; flameAt(R, x + Math.sin(a) * t.r, y + t.y + 0.35, z + Math.cos(a) * t.r, { w: 0.028, h: 0.085 }); }
  R.sprite('halo', x, y + 0.4, z, r * 1.7, r * 1.1, { i: o.halo ?? 0.12, color: CANDLE });
  return o.light === 0 ? null : light(R, x, y + 0.1, z, o.light || 30, o.range || 13, { size: r * 0.6, flicker: 0.05, ...(o.lo || {}) });
}
export function chainV(g, x, y0, y1, z, r = 0.014) {
  if (y1 - y0 < 0.02) return;
  g.rod([x, y0, z], [x, y1 + 0.05, z], r, r, 4, false);
  if (!g.lod) for (let y = y0 + 0.3; y < y1 - 0.2; y += 0.9) gem(g, x, y, z, r * 2.6, 1.8);
}
/** Iron corona. */
export function corona(R, x, y, z, o = {}) {
  const r = o.r || 1, n = o.n || 10, m = o.mat || 'iron', top = o.top ?? R.h, hub = y + r * 1.1;
  R.geo((g) => {
    put(g, memo(`corona${r}${n}${m}`, (g) => {
      M(g, m);
      g.lathe([[r - 0.015, -0.07], [r + 0.015, -0.07], [r + 0.015, 0.07], [r - 0.015, 0.07], [r - 0.015, -0.07]], { seg: 32 });
      g.torus(0, 0.075, 0, r, 0.022, 32, 4); g.torus(0, -0.075, 0, r, 0.022, 32, 4);
      for (let i = 0; i < n; i++) g.in(0, 0, 0, (i / n) * TAU, () => {
        M(g, m); g.lathe([[0.01, 0.08], [0.06, 0.11], [0.06, 0.12], [0, 0.115]], { z: r, seg: 8 });
        g.in(0, 0, 0, PI / n, () => { g.prism([[-0.04, 0.08], [0.04, 0.08], [0, 0.2]], r - 0.008, r + 0.008); pendant(g, 0, -0.08, r, 0.025, 5); });
        taper(g, 0, 0.115, r, 0.2, 0.024);
      });
      M(g, m);
      for (let i = 0; i < 4; i++) { const a = i * HP + PI / n; g.rod([Math.sin(a) * r, 0.05, Math.cos(a) * r], [0, r * 1.1, 0], 0.012, 0.012, 4, false); g.tube(qbez([Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * r * 0.4, -0.1, Math.cos(a) * r * 0.4], [0, -0.4, 0], 6), 0.014, { seg: 4 }); }
      pendant(g, 0, -0.36, 0, 0.06); blob(g, 0, r * 1.1, 0, 0.05);
    }), x, y, z);
    M(g, m); chainV(g, x, hub, top, z, 0.018);
  });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; flameAt(R, x + Math.sin(a) * r, y + 0.315, z + Math.cos(a) * r, { w: 0.032, h: 0.1 }); }
  R.sprite('halo', x, y + 0.3, z, r * 1.8, r, { i: o.halo ?? 0.12, color: CANDLE });
  return o.light === 0 ? null : light(R, x, y, z, o.light || 30, o.range || 13, { size: r * 0.6, ...(o.lo || {}) });
}
/** Hanging glazed lantern. y = centre. */
export function hangLamp(R, x, y, z, o = {}) {
  const s = o.s || 1, m = o.mat || 'iron', top = o.top ?? R.h, col = o.col || [1, 0.72, 0.42];
  R.geo((g) => {
    put(g, memo(`hlamp${m}${col}`, (g) => {
      M(g, m);
      const k = 6;
      g.lathe([[0, -0.42], [0.03, -0.36], [0.02, -0.32], [0.1, -0.26], [0.13, -0.22], [0.13, -0.2], [0, -0.2]], { seg: k, flat: true });
      g.lathe([[0, 0.2], [0.17, 0.2], [0.19, 0.22], [0.12, 0.28], [0.06, 0.36], [0.03, 0.4], [0.03, 0.46], [0, 0.48]], { seg: k, flat: true });
      for (let i = 0; i < k; i++) { const a = (i / k) * TAU; g.rod([Math.cos(a) * 0.125, -0.21, -Math.sin(a) * 0.125], [Math.cos(a) * 0.165, 0.21, -Math.sin(a) * 0.165], 0.01, 0.01, 4, false); }
      g.lathe([[0.15, -0.01], [0.15, 0.01]], { seg: k });
      ringZ(g, 0, 0.52, 0, 0.045, 0.01, 10, 4);
      M(g, 'lampsoft', col); g.lathe([[0.118, -0.2], [0.158, 0.2]], { seg: k });
    }), x, y, z, 0, s);
    M(g, m); chainV(g, x, y + 0.55 * s, top, z, 0.012);
  });
  R.sprite('halo', x, y, z, 0.8 * s, 0.8 * s, { i: o.halo ?? 0.16, color: o.color || CANDLE });
  return o.light === 0 ? null : light(R, x, y - 0.1, z, o.light || 16, o.r || 10, { color: o.color || CANDLE, size: 0.3, ...(o.lo || {}) });
}
