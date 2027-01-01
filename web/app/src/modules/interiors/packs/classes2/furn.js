// Joinery, seating, light fittings and wall dressing shared across the pack.
import { flameAt, column } from '../../lib.js';
import { PI, HP, TAU, c2, AMBER, WARM, FIRE, lerp, curve, mul, jit, st, ell, limb, turned, finial, knob, frame, panel, wrapMould, ringV, ringY, zAxis, artV, artH, auv, cloth, tassel, books, sheet, opening } from './util.js';

// ------------------------------------------------------------------ seating
/** High-backed master's chair facing +Z. */
export function masterChair(g, o = {}) {
  const W = o.wood || c2('oakd'), up = o.up || c2('tartang'), h = o.h || 1.55;
  g.m(W);
  g.bb(0, 0.42, 0, 0.6, 0.07, 0.54, 0.015);
  for (const s of [-1, 1]) {
    g.bb(s * 0.28, h / 2, -0.25, 0.065, h, 0.065, 0.012); finial(g, s * 0.28, h, -0.25, 0.16, 0.035);
    g.bb(s * 0.28, 0.08, 0.24, 0.065, 0.16, 0.065, 0.01); turned(g, s * 0.28, 0.16, 0.24, 0.24, 0.03, 'bal'); turned(g, s * 0.28, 0.45, 0.24, 0.24, 0.026, 'bal');
    g.bb(s * 0.29, 0.71, 0.02, 0.075, 0.04, 0.6, 0.015); ell(g, s * 0.29, 0.7, 0.32, 0.04, 0.035, 0.04, 6);
    g.bb(s * 0.28, 0.14, 0, 0.035, 0.04, 0.48, 0.008);
  }
  g.bb(0, 0.14, 0.24, 0.52, 0.05, 0.03, 0.008); g.bb(0, 0.35, 0.25, 0.52, 0.08, 0.03, 0.008);
  g.bb(0, (0.5 + h) / 2, -0.26, 0.52, h - 0.55, 0.03, 0.01);
  g.prism([[-0.3, h - 0.06], [0.3, h - 0.06], [0.3, h + 0.02], [0.16, h + 0.08], [0, h + 0.2], [-0.16, h + 0.08], [-0.3, h + 0.02]], -0.28, -0.22, { bevel: 0.012 });
  g.m(c2('gilt')); zAxis(g, 0, h + 0.05, -0.22, () => g.lathe([[0.05, 0], [0.04, 0.015], [0, 0.025]], { seg: 10 }));
  g.m(up).c(o.tint || [1, 1, 1]);
  g.soft(0, 0.49, 0.01, 0.52, 0.08, 0.48, 0.03, 0.012, 2);
  g.soft(0, 0.62 + (h - 0.75) / 2, -0.23, 0.42, h - 0.78, 0.05, 0.02, 0.012, 2);
  g.c(1);
}

/** Wing-back armchair in tartan, facing +Z. */
export function wingChair(g, mat = c2('tartan'), W = c2('walnut')) {
  g.m(W);
  for (const s of [-1, 1]) { turned(g, s * 0.33, 0, 0.32, 0.2, 0.035, 'vase'); g.bb(s * 0.33, 0.1, -0.3, 0.06, 0.2, 0.06, 0.01); }
  g.m(mat);
  g.soft(0, 0.3, 0.02, 0.8, 0.22, 0.78, 0.05, 0, 2);
  g.soft(0, 0.45, 0.07, 0.56, 0.13, 0.66, 0.05, 0.02, 2);
  g.in(0, 0.78, -0.33, [-0.14, 0, 0], () => {
    g.soft(0, 0, 0, 0.74, 0.86, 0.16, 0.07, 0.03, 2);
    ell(g, 0, 0.42, 0, 0.3, 0.1, 0.08, 10);
    for (const s of [-1, 1]) g.in(s * 0.36, 0.12, 0.14, [0, s * 0.25, 0], () => g.soft(0, 0, 0, 0.1, 0.56, 0.36, 0.045, 0.01, 2));
  });
  for (const s of [-1, 1]) { g.soft(s * 0.35, 0.52, 0.04, 0.13, 0.3, 0.74, 0.05, 0, 2); g.rod([s * 0.37, 0.67, -0.25], [s * 0.37, 0.67, 0.42], 0.085, 0.085, 10); }
}

/** Upright, unwelcoming visitor's chair. */
export function stiffChair(g, W = c2('oakd'), up = c2('tartan')) {
  g.m(W);
  g.bb(0, 0.44, 0, 0.46, 0.05, 0.44, 0.01);
  for (const s of [-1, 1]) {
    g.bb(s * 0.21, 0.58, -0.2, 0.045, 1.16, 0.045, 0.008); finial(g, s * 0.21, 1.16, -0.2, 0.08, 0.022, 6);
    turned(g, s * 0.21, 0, 0.2, 0.42, 0.022, 'leg', 6);
    g.bx(s * 0.21 - 0.012, 0.14, -0.2, s * 0.21 + 0.012, 0.17, 0.2);
  }
  g.bx(-0.21, 0.2, -0.012, 0.21, 0.225, 0.012);
  g.bb(0, 1.1, -0.2, 0.42, 0.1, 0.035, 0.01); g.bb(0, 0.6, -0.2, 0.4, 0.05, 0.03, 0.008);
  g.bb(0, 0.84, -0.205, 0.3, 0.46, 0.02, 0.006);
  g.m(up); g.soft(0, 0.485, 0.01, 0.42, 0.05, 0.4, 0.02, 0.008, 1); g.soft(0, 0.84, -0.185, 0.26, 0.4, 0.03, 0.012, 0.005, 1);
}

// ------------------------------------------------------------------ desks & tables
/** Heavy pedestal desk. Sitter at -Z, show front toward +Z. Top at 0.82. */
export function sternDesk(g, w = 2.3, d = 1.05, o = {}) {
  const W = o.wood || c2('oakd'), hw = w / 2, hd = d / 2, pw = 0.62;
  g.m(W);
  g.bb(0, 0.79, 0, w + 0.08, 0.06, d + 0.08, 0.018);
  wrapMould(g, hw, -hd, hd, 0.71, 'ovolo', 0.035, 0.05, true);
  g.m(o.inlay || 'leather_green'); g.bx(-hw + 0.14, 0.82, -hd + 0.12, hw - 0.14, 0.823, hd - 0.12, 'y');
  g.m(c2('gilt')).c(0.7); for (const s of [-1, 1]) { g.hrect(-hw + 0.17, s * (hd - 0.15) - 0.005, hw - 0.17, s * (hd - 0.15) + 0.005, 0.8245); g.hrect(s * (hw - 0.17) - 0.005, -hd + 0.15, s * (hw - 0.17) + 0.005, hd - 0.15, 0.8245); } g.c(1);
  g.m(W);
  for (const s of [-1, 1]) {
    const x = s * (hw - pw / 2 - 0.03);
    g.bmm(x - pw / 2, 0.1, -hd + 0.03, x + pw / 2, 0.76, hd - 0.03, 0.012);
    g.bmm(x - pw / 2 - 0.02, 0, -hd + 0.01, x + pw / 2 + 0.02, 0.11, hd - 0.01, 0.015, { skip: 'y' });
    for (let i = 0; i < 3; i++) { const y = 0.22 + i * 0.2; g.m(W).bb(x, y, -hd + 0.02, pw - 0.08, 0.17, 0.025, 0.008); g.m(c2('brass')); g.bb(x, y, -hd + 0.002, 0.12, 0.018, 0.02, 0.005); }
    g.m(W);
    panel(g, x, 0.43, hd - 0.03, pw - 0.14, 0.5, 0.025);
    g.in(x + s * pw / 2, 0, 0, s * HP, () => panel(g, 0, 0.43, 0, d - 0.24, 0.5, 0.025));
    for (const e of [-1, 1]) turned(g, x + e * (pw / 2 - 0.01), 0.11, hd - 0.03, 0.6, 0.025, 'col', 6);
  }
  const iw = hw - pw - 0.03;
  g.bmm(-iw, 0.12, hd - 0.12, iw, 0.76, hd - 0.07, 0.01); g.bmm(-iw, 0.64, -hd + 0.04, iw, 0.76, hd - 0.1, 0.008);
  panel(g, 0, 0.42, hd - 0.07, iw * 2 - 0.16, 0.46, 0.025);
  g.m(c2('carvew')); g.vrect(-iw + 0.16, 0.27, iw - 0.16, 0.57, hd - 0.07 + 0.027);
  g.m(c2('gilt')); zAxis(g, 0, 0.42, hd - 0.045, () => { g.lathe([[0.11, 0], [0.1, 0.015], [0.07, 0.02], [0, 0.035]], { seg: 16 }); });
  g.m(c2('brass')); g.bb(0, 0.7, -hd + 0.03, 0.14, 0.018, 0.02, 0.005);
}

/** Refectory-style table with turned legs. */
export function oakTable(g, w, d, h = 0.8, o = {}) {
  const W = o.wood || c2('oak'), hw = w / 2, hd = d / 2;
  g.m(W);
  const n = Math.max(2, Math.round(d / 0.3));
  for (let i = 0; i < n; i++) { g.jit(0.12); g.bb(0, h - 0.03, -hd + (i + 0.5) * (d / n), w, 0.06, d / n - 0.003, 0.012); }
  g.c(0.85);
  g.bx(-hw + 0.1, h - 0.17, -hd + 0.1, hw - 0.1, h - 0.06, hd - 0.1, 'Y');
  const xs = w > 2.8 ? [-hw + 0.16, 0, hw - 0.16] : [-hw + 0.16, hw - 0.16];
  for (const x of xs) { for (const s of [-1, 1]) { g.bb(x, 0.07, s * (hd - 0.14), 0.1, 0.14, 0.1, 0.012); turned(g, x, 0.14, s * (hd - 0.14), h - 0.3, 0.045, 'vase'); } g.bb(x, 0.16, 0, 0.06, 0.06, d - 0.28, 0.01); }
  g.bb(0, 0.16, 0, w - 0.32, 0.06, 0.06, 0.01);
  g.c(1);
}

/** Low cupboard run against a wall (back at z=0). */
export function sideboard(g, x0, x1, h = 0.9, d = 0.55, o = {}) {
  const W = o.wood || c2('oakd'), n = Math.max(1, Math.round((x1 - x0) / 0.6)), bw = (x1 - x0) / n;
  g.m(W);
  g.bmm(x0, 0.1, 0, x1, h - 0.05, d - 0.03, 0.01, { skip: 'y' });
  g.bmm(x0 - 0.01, 0, 0, x1 + 0.01, 0.12, d - 0.01, 0.012, { skip: 'y' });
  g.bmm(x0 - 0.03, h - 0.05, 0, x1 + 0.03, h, d + 0.02, 0.015);
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * bw;
    g.m(W).jit(0.12);
    if (o.drawers) { for (let j = 0; j < 3; j++) { const y = 0.14 + ((h - 0.22) * (j + 0.5)) / 3; g.m(W).bb(x, y, d - 0.02, bw - 0.05, (h - 0.22) / 3 - 0.03, 0.025, 0.008); g.m(c2('brass')); knob(g, x, y, d - 0.01); } }
    else { g.bb(x, h - 0.14, d - 0.02, bw - 0.05, 0.13, 0.025, 0.008); panel(g, x, (h - 0.22 + 0.14) / 2, d - 0.03, bw - 0.07, h - 0.4, 0.025); g.m(c2('brass')).c(1); knob(g, x, h - 0.14, d - 0.01); knob(g, x + (i % 2 ? -1 : 1) * (bw / 2 - 0.09), h * 0.48, d - 0.01, 0.015); }
  }
  g.c(1);
}

/** Tall bookcase with cornice and pilasters, back at z=0. */
export function bookPress(g, x0, x1, h, o = {}) {
  const W = o.wood || c2('oakd'), d = o.d || 0.42, base = o.base ?? 0.85, Wd = x1 - x0;
  const nb = Math.max(1, Math.round(Wd / (o.bay || 1.15))), bw = Wd / nb;
  if (base > 0.2) sideboard(g, x0, x1, base, d + 0.12, { wood: W, drawers: o.drawers });
  else { g.m(W).bmm(x0, 0, 0, x1, base, d + 0.02, 0.012, { skip: 'y' }); }
  const H = h - base, ns = Math.max(1, Math.round(H / (o.shelf || 0.4))), sh = H / ns;
  g.m(W).c(0.6); g.vrect(x0, base, x1, h, 0.02); g.c(1);
  for (let i = 0; i <= nb; i++) {
    const x = x0 + i * bw; g.m(W).bmm(x - 0.045, base, 0, x + 0.045, h, d, 0.01);
    if (!g.lod) { g.lathe([[0.04, 0], [0.028, 0.08], [0.028, H - 0.2], [0.045, H - 0.1], [0.045, H]], { x, y: base, z: d, seg: 6, arc: PI, phase: PI }); }
  }
  for (let j = 1; j <= ns; j++) { const y = base + j * sh; g.bx(x0, y - 0.03, 0.02, x1, y, d - 0.01, 'z'); }
  g.bmm(x0 - 0.06, h, 0, x1 + 0.06, h + 0.14, d + 0.02, 0.01);
  wrapMould(g, Wd / 2 + 0.06, 0, d + 0.02, h + 0.1, 'cornice', 0.1, 0.16, false, (x0 + x1) / 2);
  g.bx(x0 - 0.06, h + 0.14, 0, x1 + 0.06, h + 0.26, d + 0.02, 'y');
  if (o.crest !== false) for (let i = 0; i <= nb; i++) { g.m(W); finial(g, x0 + i * bw, h + 0.26, d - 0.04, 0.24, 0.045); }
  for (let i = 0; i < nb; i++) for (let j = 0; j < ns; j++) {
    const xa = x0 + i * bw + 0.05, xb = xa + bw - 0.1, y = base + j * sh;
    if (o.onShelf && o.onShelf(g, xa, xb, y, sh - 0.03, d, i, j)) continue;
    if (y < (o.fineTo ?? 2.3)) books(g, xa, xb, y, d - 0.06, Math.min(0.34, sh - 0.06), { fine: y > 0.8 && y < 2.0 && o.fine !== false, cols: o.cols });
    else { const hh = Math.min(sh - 0.05, 0.4); g.m(o.tex || 'books').ao(0.85).jit(0.2, 0.85); g.shelfRow(xa, xb, y, hh, d - 0.1, (g.R() * 4) | 0, g.R() * 5); g.ao(1); g.m('pages').c(0.3).hrect(xa, 0.05, xb, d - 0.1, y + hh * 0.72); g.c(1); }
  }
}

/** Raised-panel wainscot with stiles. */
export function wainscot(g, x0, x1, h = 1.5, o = {}) {
  const W = o.wood || c2('oakd'), y0 = o.y0 || 0, n = Math.max(1, Math.round((x1 - x0) / (o.pitch || 0.75))), w = (x1 - x0) / n, rows = o.rows || (h > 1.9 ? 2 : 1);
  if (x1 - x0 < 0.15) return;
  g.m(W).c(0.8); g.vrect(x0, y0, x1, y0 + h, 0.025); g.c(1);
  const rh = (h - 0.32) / rows;
  for (let i = 0; i <= n; i++) g.bx(x0 + i * w - 0.04, y0 + 0.2, 0.02, x0 + i * w + 0.04, y0 + h - 0.05, 0.05, 'zyY');
  for (let j = 0; j <= rows; j++) { const y = y0 + 0.24 + j * rh; g.bx(x0, y - 0.04, 0.02, x1, y + 0.04, 0.048, 'z'); }
  if (w > 0.3) for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const cx = x0 + (i + 0.5) * w, cy = y0 + 0.24 + (j + 0.5) * rh;
    if (o.linen) { for (let k = -1; k <= 1; k++) g.bb(cx + k * (w - 0.2) / 3, cy, 0.035, (w - 0.2) / 3 - 0.01, rh - 0.16, 0.025, 0.012); }
    else g.bb(cx, cy, 0.035, w - 0.2, rh - 0.2, 0.03, 0.014);
  }
  g.mould(x0, x1, y0 + h - 0.06, 'dado', 0.1, 0.13, 0); g.mould(x0, x1, y0, 'plinth', 0.08, 0.22, 0);
}

// ------------------------------------------------------------------ wall dressing
export function painting(g, x, y, w, h, art, o = {}) {
  const f = o.f || Math.min(0.14, 0.06 + w * 0.04);
  g.in(x, y, o.z || 0, 0, () => {
    g.m(o.frame || c2('gilt')).c(o.ft ?? 0.8); frame(g, -w / 2, -h / 2, w / 2, h / 2, 0.01, f, f * 0.6);
    g.m(c2('oakd')).c(1); g.bx(-w / 2 - f * 0.8, -h / 2 - f * 0.8, 0, w / 2 + f * 0.8, h / 2 + f * 0.8, 0.015, 'zZ');
    g.m(o.mat || c2('oil')); artV(g, art, -w / 2, -h / 2, w / 2, h / 2, 0.02);
  });
}
/** Hanging chart on rollers. (x,y) centre. */
export function chart(g, x, y, w, h, art, o = {}) {
  g.in(x, y, o.z || 0, 0, () => {
    const z = 0.07;
    g.m(o.mat || c2('paper')).c(o.tint || [1, 1, 1]);
    g.surf(4, 6, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, z + Math.sin(v * PI) * 0.012 + Math.sin(u * 7) * 0.004], { facing: [0, 0, 1], uv: (u, v) => auv(art, u, v) });
    g.c(1).m(o.wood || c2('oakd'));
    for (const s of [-1, 1]) { g.rod([-w / 2 - 0.06, s * h / 2, z], [w / 2 + 0.06, s * h / 2, z], 0.025, 0.025, 8); }
    g.m(c2('brass')); for (const s of [-1, 1]) for (const e of [-1, 1]) g.ball(e * (w / 2 + 0.08), s * h / 2, z, 0.035, 6);
    g.m('rope'); g.tube([[-w * 0.3, h / 2, z], [0, h / 2 + 0.3, 0.02], [w * 0.3, h / 2, z]], 0.007, { seg: 3 });
    tassel(g, 0, -h / 2 - 0.02, z, 0.8);
  });
}
/** Long hanging banner from a rod; y = top. */
export function banner(g, x, y, w, h, o = {}) {
  const z = o.z || 0.14;
  g.m(c2('iron')); g.rod([x - w / 2 - 0.15, y, z], [x + w / 2 + 0.15, y, z], 0.022, 0.022, 6);
  for (const s of [-1, 1]) { g.rod([x + s * (w / 2 + 0.05), y, 0], [x + s * (w / 2 + 0.05), y, z], 0.015, 0.015, 4, false); g.m(c2('gilt')).ball(x + s * (w / 2 + 0.18), y, z, 0.045, 6); g.m(c2('iron')); }
  const tail = o.tail ?? w * 0.35;
  const P = (u, v) => [x + (u - 0.5) * w, y - (1 - v) * (h - tail * (o.swallow ? 1 - Math.abs(u - 0.5) * 2 : Math.abs(u - 0.5) * 2)), z + Math.sin(u * 11 + 1) * 0.025 * (1.1 - v)];
  g.m(o.mat || (o.art ? c2('weave') : c2('tartanbig')));
  g.surf(10, 10, P, { facing: [0, 0, 1], twoSided: true, uv: o.art ? (u, v) => auv(o.art, u, v) : (u, v) => [u * w, v * h], ao: (u) => 0.8 + 0.2 * Math.sin(u * 11 + 1) });
  if (!o.art) { g.m(c2('fringe')); for (const s of [0.04, 0.96]) g.surf(1, 10, (u, v) => { const p = P(s + (u - 0.5) * 0.05, v); return [p[0], p[1], p[2] + 0.008]; }, { facing: [0, 0, 1] }); g.surf(10, 1, (u, v) => { const p = P(u, 0.93 + v * 0.025); return [p[0], p[1], p[2] + 0.008]; }, { facing: [0, 0, 1] }); }
  const b = P(o.swallow ? 0 : 0.5, 0); tassel(g, b[0], b[1], b[2], 1.2); if (o.swallow) { const c = P(1, 0); tassel(g, c[0], c[1], c[2], 1.2); }
}
/** Curtains for a window in its wall frame. */
export function drapes(g, wo, o = {}) {
  const cw = o.w || 0.6, top = o.top || wo.top + 0.25, bot = o.bot ?? 0.04, hw = wo.w / 2 + 0.22, z = o.z || 0.24;
  g.m(c2('brass')); g.rod([-hw - cw - 0.1, top, z], [hw + cw + 0.1, top, z], 0.025, 0.025, 6);
  for (const s of [-1, 1]) { g.ball(s * (hw + cw + 0.14), top, z, 0.055, 8); g.rod([s * (hw + cw * 0.5), top, 0], [s * (hw + cw * 0.5), top, z], 0.015, 0.015, 4, false); }
  const tie = (o.tie ?? 1.3) / (top - bot);
  for (const s of [-1, 1]) {
    g.m(o.mat || c2('tartangbig')).c(o.tint || [1, 1, 1]);
    const a = s < 0 ? -hw - cw : hw - 0.15, b = a + cw + 0.15;
    cloth(g, a, b, bot, top, z, { folds: 5, amp: 0.06, nv: 10, anchor: s < 0 ? 0.15 : 0.85, gather: (v) => 0.45 + 0.55 * Math.min(1, Math.abs(v - tie) * (v > tie ? 1.8 : 3)), ph: s * 2, twoSided: true });
    g.c(1).m(c2('fringe')); const tx = s < 0 ? a + (cw + 0.15) * 0.3 : b - (cw + 0.15) * 0.3; g.torus(tx, bot + tie * (top - bot), z, (cw + 0.15) * 0.27, 0.02, 12, 4); tassel(g, tx - s * 0.12, bot + tie * (top - bot), z + 0.12, 1.3);
  }
  if (o.pelmet !== false) {
    g.m(o.mat || c2('tartangbig')).c(o.tint || [1, 1, 1]);
    const n = Math.max(2, Math.round((hw + cw) * 2 / 1.1));
    cloth(g, -hw - cw - 0.08, hw + cw + 0.08, top - 0.3, top + 0.12, z + 0.14, { amp: 0.02, nv: 2, folds: n * 4, hem: (u) => -0.16 * Math.abs(Math.sin(u * PI * n)) });
    g.c(1).m(c2('fringe')); g.surf(n * 8, 1, (u, v) => [lerp(-hw - cw - 0.08, hw + cw + 0.08, u), top - 0.3 - 0.16 * Math.abs(Math.sin(u * PI * n)) - 0.07 * (1 - v), z + 0.15], { facing: [0, 0, 1] });
  }
  g.c(1);
}
/** Bordered rug. */
export function rug(g, x, z, w, d, yaw = 0, o = {}) {
  g.in(x, o.y || 0, z, yaw, () => {
    const hw = w / 2, hd = d / 2, y = 0.014;
    if (o.art) { g.m(c2('weave')).c(o.tint || [1, 1, 1]); artH(g, o.art, -hw, -hd, hw, hd, y); }
    else {
      const b = o.border ?? 0.22;
      g.m(o.edge || c2('cloth')).c(o.edgeCol || [0.12, 0.03, 0.025]); g.hrect(-hw, -hd, hw, hd, y - 0.003);
      g.m(c2('cloth')).c(0.26, 0.19, 0.09); g.hrect(-hw + b * 0.7, -hd + b * 0.7, hw - b * 0.7, hd - b * 0.7, y - 0.0015);
      g.m(o.mat || c2('tartanbig')).c(o.tint || [0.8, 0.8, 0.8]); g.hrect(-hw + b, -hd + b, hw - b, hd - b, y);
    }
    g.c(0.5).m('wool_brown').bx(-hw, 0, -hd, hw, y - 0.004, hd, 'yY'); g.c(1);
    if (o.fringe !== false) { g.m(c2('cloth')).c(0.5, 0.45, 0.36); for (const s of [-1, 1]) for (let q = -hd + 0.03; q < hd; q += 0.05) g.hrect(Math.min(s * hw, s * (hw + 0.07)), q, Math.max(s * hw, s * (hw + 0.07)), q + 0.025, 0.006); g.c(1); }
  });
}

// ------------------------------------------------------------------ light fittings
/** Cluster of pillar candles with drips. */
export function pillarCandles(R, x, y, z, o = {}) {
  const r = R.sub('pc' + x.toFixed(2) + z.toFixed(2) + y.toFixed(1)), n = o.n || 3, s = o.s || 1, list = [];
  for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.5, d = i ? 0.075 * s : 0; list.push([x + Math.cos(a) * d, z + Math.sin(a) * d, (i ? 0.08 + r() * 0.12 : 0.24 + r() * 0.06) * s, (0.028 + r() * 0.012) * s]); }
  R.geo(() => {
    const g = R.d;
    if (o.dish !== false) { g.m(o.dish || c2('brass')); g.lathe([[0, 0], [0.12 * s, 0], [0.14 * s, 0.018], [0.13 * s, 0.02], [0.11 * s, 0.008], [0, 0.008]], { x, y, z, seg: 14 }); }
    g.m('wax');
    for (const [cx, cz, h, rr] of list) { g.lathe([[rr * 1.25, 0], [rr, 0.02], [rr, h], [rr * 0.8, h + 0.006], [0, h - 0.008]], { x: cx, y: y + 0.006, z: cz, seg: 8 }); g.cyl(cx + rr * 0.8, y + h * 0.5, cz + rr * 0.5, rr * 0.25, rr * 0.2, h * 0.5, 4, 0); }
  });
  const fs = list.map(([cx, cz, h]) => flameAt(R, cx, y + h + 0.006, cz, { w: 0.022 * Math.max(1, s * 0.9), h: 0.065 * Math.max(1, s * 0.9), min: o.min }));
  const l = o.light ? R.light(x, y + 0.5 * s, z, { i: o.light, r: o.r || 5.5, color: o.color || AMBER, flicker: 0.12 }) : null;
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return l;
}

/** Brass corona chandelier. */
export function corona(R, x, y, z, top, o = {}) {
  const r = o.r || 1.0, n = o.n || 10, tiers = o.tiers || 2, mat = o.mat || c2('brass');
  const T = []; for (let t = 0; t < tiers; t++) T.push({ r: r * (1 - t * 0.45), y: t * r * 0.75, n: Math.max(4, Math.round(n * (1 - t * 0.45))) });
  const hub = (tiers - 1) * r * 0.75 + r * 1.0;
  R.geo((g) => g.in(x, y, z, 0, () => {
    g.m(mat);
    g.lathe([[0, -0.75], [0.05, -0.62], [0.03, -0.5], [0.14, -0.32], [0.16, -0.2], [0.08, -0.05], [0.05, 0.1], [0.09, 0.2], [0.04, 0.3], [0.035, hub - 0.2], [0.08, hub - 0.1], [0.03, hub + 0.05], [0, hub + 0.1]], { seg: 10 });
    for (const q of T) {
      ringY(g, q.r - 0.025, q.r + 0.025, q.y - 0.07, q.y + 0.05, 40, 0.01);
      g.torus(0, q.y + 0.07, 0, q.r, 0.018, 40, 4); g.torus(0, q.y - 0.09, 0, q.r, 0.015, 40, 4);
      for (let i = 0; i < q.n; i++) {
        const a = (i / q.n) * TAU;
        g.in(0, q.y, 0, a, () => {
          if (i % 2 === 0) limb(g, [[0, -0.15, 0.1], [0, -0.3, q.r * 0.5], [0, -0.05, q.r]], 0.016, 0.014, 4, 4);
          limb(g, [[0, 0, q.r], [0, -0.04, q.r + 0.1], [0, 0.06, q.r + 0.14]], 0.012, 0.012, 4, 2);
          g.lathe([[0.01, 0.05], [0.06, 0.08], [0.06, 0.09], [0.03, 0.09], [0.03, 0.12]], { z: q.r + 0.14, seg: 8 });
          g.in(0, 0, 0, PI / q.n, () => { g.lathe([[0, -0.26], [0.025, -0.16], [0.01, -0.08]], { z: q.r, seg: 5 }); g.lathe([[0.015, 0.07], [0.02, 0.12], [0, 0.24]], { z: q.r, seg: 4 }); });
        });
      }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.rod([Math.sin(a) * q.r, q.y + 0.05, Math.cos(a) * q.r], [0, q.y + r * 1.0, 0], 0.01, 0.01, 4, false); }
    }
    g.m('wax'); for (const q of T) for (let i = 0; i < q.n; i++) { const a = (i / q.n) * TAU; g.cyl(Math.sin(a) * (q.r + 0.14), q.y + 0.11, Math.cos(a) * (q.r + 0.14), 0.024, 0.022, 0.2, 6); }
    g.m(c2('iron')); const L = top - y - hub;
    if (L > 0) { g.rod([0, hub, 0], [0, hub + L + 0.1, 0], 0.016, 0.016, 5, false); for (let k = 0.5; k < L; k += 0.9) g.ball(0, hub + k, 0, 0.04, 6, 1.5); }
  }));
  for (const q of T) for (let i = 0; i < q.n; i++) { const a = (i / q.n) * TAU; flameAt(R, x + Math.sin(a) * (q.r + 0.14), y + q.y + 0.31, z + Math.cos(a) * (q.r + 0.14), { w: 0.032, h: 0.1 }); }
  R.sprite('halo', x, y + 0.4, z, r * 1.9, 1, { i: 0.14, color: AMBER });
  return o.light === false ? null : R.light(x, y - (o.drop ?? 0.4), z, { i: o.light || 24, r: o.range || 12, color: o.color || WARM, flicker: 0.04, size: r * 0.7 });
}

/** Three-branch wall sconce in the current wall frame. */
export function wallSconce(R, x, y, z = 0, o = {}) {
  const arms = o.n === 1 ? [[0, 0.1]] : [[-0.22, 0.06], [0, 0.16], [0.22, 0.06]];
  R.geo(() => st(R.d, 'sconce' + (o.n || 3) + (o.mat || ''), (g) => {
    g.m(o.mat || c2('brass'));
    zAxis(g, 0, 0, 0, () => g.lathe([[0.1, 0], [0.09, 0.02], [0.04, 0.04], [0, 0.06]], { seg: 12 }), [0.8, 1, 1.8]);
    for (const [a, h] of arms) { limb(g, [[0, -0.05, 0.04], [a * 0.5, -0.14, 0.16], [a, h - 0.08, 0.26], [a, h, 0.26]], 0.012, 0.011, 5, 3); g.lathe([[0.01, h - 0.02], [0.05, h + 0.01], [0.05, h + 0.02], [0.025, h + 0.02], [0.025, h + 0.05]], { x: a, z: 0.26, seg: 8 }); }
    g.m('wax'); for (const [a, h] of arms) g.cyl(a, h + 0.04, 0.26, 0.019, 0.018, 0.17, 6);
  }, x, y, z));
  const fs = arms.map(([a, h]) => flameAt(R, x + a, y + h + 0.21, z + 0.26));
  const l = o.light ? R.light(x, y + 0.45, z + 0.7, { i: o.light, r: o.r || 8, color: o.color || AMBER, flicker: 0.1 }) : null;
  if (o.glow !== false) R.glow(x, y + 0.4, z + 0.03, 1.2, [0, 0, 1], AMBER, 0.08);
  if (o.interact !== false) R.flame(fs, { light: l });
  return l;
}

/** Standing branched candelabrum. */
export function floorCandelabrum(R, x, z, o = {}) {
  const y = o.y || 0, h = o.h || 1.6, n = 5;
  const arm = (i) => { const a = (i / (n - 1)) * TAU + 0.6; return i === n - 1 ? [0, h + 0.22, 0] : [Math.cos(a) * 0.26, h, Math.sin(a) * 0.26]; };
  R.post(x, z, 0.2, h, { y, shadow: 0.3 });
  R.geo(() => st(R.g, 'fcand' + h + (o.mat || ''), (g) => {
    g.m(o.mat || c2('brass'));
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { limb(g, [[0, 0.3, 0.02], [0, 0.15, 0.12], [0, 0.05, 0.26], [0, 0.02, 0.3]], 0.025, 0.018, 5, 3); g.ball(0, 0.025, 0.3, 0.03, 6); });
    g.lathe([[0.03, 0.2], [0.07, 0.3], [0.03, 0.42], [0.022, 0.8], [0.05, 0.9], [0.022, 1.0], [0.02, h - 0.3], [0.06, h - 0.2], [0.02, h - 0.1], [0.02, h + 0.2]], { seg: 8 });
    for (let i = 0; i < n; i++) { const [a, b, c] = arm(i); if (i < n - 1) limb(g, [[0, h - 0.2, 0], [a * 0.6, h - 0.25, c * 0.6], [a, h - 0.1, c], [a, h, c]], 0.011, 0.011, 4, 3); g.lathe([[0.01, b - 0.02], [0.05, b + 0.01], [0.025, b + 0.02], [0.025, b + 0.05]], { x: a, z: c, seg: 8 }); }
    g.m('wax'); for (let i = 0; i < n; i++) { const [a, b, c] = arm(i); g.cyl(a, b + 0.04, c, 0.02, 0.019, 0.2, 6); }
  }, x, y, z));
  const fs = []; for (let i = 0; i < n; i++) { const [a, b, c] = arm(i); fs.push(flameAt(R, x + a, y + b + 0.24, z + c, { w: 0.026, h: 0.08 })); }
  const l = o.light === false ? null : R.light(x, y + h + 0.6, z, { i: o.light || 9, r: o.r || 8, color: o.color || AMBER, flicker: 0.1 });
  R.sprite('halo', x, y + h + 0.3, z, 0.6, 1, { i: 0.12, color: AMBER });
  R.flame(fs, { light: l });
  return l;
}

/** Banker's lamp with a green glass shade. */
export function deskLamp(R, x, y, z, yaw = 0, o = {}) {
  R.geo(() => st(R.d, 'desklamp', (g) => {
    g.m(c2('brass')); g.lathe([[0.09, 0], [0.09, 0.015], [0.05, 0.03], [0.015, 0.05], [0.012, 0.36], [0, 0.37]], { seg: 12 });
    g.rod([0, 0.33, 0], [0, 0.36, 0.08], 0.01, 0.01, 5);
    g.in(0, 0.36, 0.1, 0, () => {
      g.m('gloss').c(0.03, 0.16, 0.07);
      g.surf(10, 2, (u, v) => { const a = u * PI; return [(v - 0.5) * 0.3, Math.sin(a) * 0.08, Math.cos(a) * 0.08]; }, { facing: [0, 1, 0] });
      for (const s of [-1, 1]) g.in(s * 0.15, 0, 0, s * HP, () => g.fill(curve(10, (t) => [Math.cos(t * PI) * 0.08, Math.sin(t * PI) * 0.08]), 0));
      g.m(c2('lamp')).c(1, 0.7, 0.4); g.hrect(-0.14, -0.07, 0.14, 0.07, 0.005, false);
    });
  }, x, y, z, yaw));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  R.sprite('halo', x + 0.1 * s, y + 0.33, z + 0.1 * c, 0.3, 1, { i: 0.15, color: AMBER });
  return o.light === false ? null : R.light(x + 0.15 * s, y + 0.28, z + 0.15 * c, { i: o.light || 3, r: o.r || 4.5, color: WARM, flicker: 0.01 });
}

// ------------------------------------------------------------------ hearth
/** Carved stone fireplace with overmantel. Frame: wall at z=0. Returns mantel height. */
export function grandHearth(R, o = {}) {
  const w = o.w || 3.0, h = o.h || 1.65, d = o.d || 0.75, ow = w * 0.56, oh = h * 0.7, top = o.top || R.h, S = o.stone || c2('trim'), W = o.wood || c2('oakd');
  R.solid(0, d / 2, w + 0.2, d, 3);
  R.geo((g) => {
    const pts = opening(o.shape || 'tudor', ow, oh, 8, oh * 0.38);
    g.m(S); g.wallHole(-w / 2, w / 2, 0, h, pts, d);
    for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d], [s * w / 2, h, d], [s * w / 2, h, 0], [s, 0, 0]);
    g.archMould(pts, 'archivolt', 0.18, 0.09, d);
    g.m('soot'); g.reveal(pts, d, 0.1, { aoIn: 0.4 }); g.fill(pts, 0.1);
    g.m(c2('iron')); g.in(0, 0.1, 0.11, 0, () => { g.bb(0, 0.4, 0.01, ow * 0.6, 0.75, 0.03, 0.01); ringV(g, 0, 0.45, 0.03, 0.2, 0.02, 16, 4); });
    // jambs
    g.m(S);
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.17);
      g.blk(x, 0, d + 0.06, 0.36, 0.3, 0.26, 0.02, { skip: 'y' });
      column(g, x, 0.3, d + 0.08, 0.075, h - 0.62, { seg: 10, leaves: false, plinth: false });
      g.blk(x, h - 0.32, d + 0.07, 0.34, 0.2, 0.26, 0.02);
      g.bmm(x - 0.14, 0.3, d - 0.01, x + 0.14, h - 0.3, d + 0.03, 0.01);
    }
    g.m('carving').c(o.carve || [1, 1, 1]); g.vrect(-ow / 2 + 0.1, oh + 0.2, ow / 2 - 0.1, h - 0.14, d + 0.005); g.c(1);
    g.m(W); wrapMould(g, w / 2, 0, d + 0.12, h - 0.14, 'cornice', 0.12, 0.16); g.bmm(-w / 2 - 0.16, h + 0.02, 0, w / 2 + 0.16, h + 0.1, d + 0.28, 0.02);
    g.bmm(-w / 2, h - 0.14, d - 0.02, w / 2, h + 0.02, d + 0.12, 0.01);
    // hearthstone and fender
    g.m('flags_dark'); g.bmm(-w / 2 - 0.15, 0, 0, w / 2 + 0.15, 0.05, d + 0.7, 0.015, { skip: 'y' });
    g.m(c2('brass'));
    const fp = [[-ow / 2 - 0.15, d + 0.2], [-ow / 2 - 0.15, d + 0.5], [ow / 2 + 0.15, d + 0.5], [ow / 2 + 0.15, d + 0.2]];
    g.sweep(fp.map((p) => [p[0], 0.2, p[1]]), [[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]], { closed: true });
    g.sweep(fp.map((p) => [p[0], 0.08, p[1]]), [[-0.015, -0.03], [0.015, -0.03], [0.015, 0.03], [-0.015, 0.03]], { closed: true });
    for (let i = 0; i <= 12; i++) { const x = lerp(-ow / 2 - 0.15, ow / 2 + 0.15, i / 12); g.cyl(x, 0.08, d + 0.5, 0.01, 0.01, 0.12, 4, 0); }
    for (const s of [-1, 1]) g.ball(s * (ow / 2 + 0.15), 0.25, d + 0.5, 0.04, 8);
    // fire basket and logs
    g.m(c2('iron'));
    for (const s of [-1, 1]) { g.cyl(s * ow * 0.3, 0.05, d - 0.12, 0.025, 0.02, 0.4, 6); g.m(c2('brass')).ball(s * ow * 0.3, 0.48, d - 0.12, 0.045, 8); g.m(c2('iron')); }
    for (let i = 0; i < 3; i++) g.rod([-ow * 0.28, 0.16 + i * 0.07, d - 0.2], [ow * 0.28, 0.16 + i * 0.07, d - 0.2], 0.012, 0.012, 4, false);
    for (let i = -3; i <= 3; i++) g.rod([i * ow * 0.08, 0.12, 0.2], [i * ow * 0.08, 0.14, d - 0.2], 0.012, 0.012, 4, false);
    g.m(c2('coals')); ell(g, 0, 0.12, d * 0.5, ow * 0.28, 0.09, d * 0.25, 10);
    g.m('bark').c(0.45);
    g.rod([-ow * 0.27, 0.24, d * 0.45], [ow * 0.27, 0.26, d * 0.55], 0.075, 0.065, 7); g.rod([-ow * 0.24, 0.34, d * 0.62], [ow * 0.2, 0.3, d * 0.38], 0.065, 0.06, 7); g.rod([-ow * 0.1, 0.25, d * 0.32], [ow * 0.26, 0.38, d * 0.55], 0.06, 0.05, 7); g.c(1);
    // chimney breast with panelling
    const bw = w / 2 - 0.12, bd = d - 0.25;
    g.m(o.breast || W); g.bx(-bw, h + 0.1, 0, bw, top, bd, 'yYz');
    g.m(W);
    for (const s of [-1, 1]) { g.bmm(s * bw - 0.09, h + 0.1, bd - 0.05, s * bw + 0.09, top - 0.3, bd + 0.08, 0.015); g.lathe([[0.06, 0], [0.045, 0.1], [0.045, top - h - 0.8], [0.07, top - h - 0.65]], { x: s * bw, y: h + 0.2, z: bd + 0.08, seg: 8, arc: PI, phase: PI }); }
    wrapMould(g, bw + 0.09, 0, bd + 0.08, top - 0.42, 'cornice', 0.14, 0.24);
    g.bx(-bw - 0.09, top - 0.42, 0, bw + 0.09, top, bd + 0.08, 'yz');
    frame(g, -bw + 0.25, h + 0.55, bw - 0.25, top - 0.65, bd, 0.08, 0.05);
    if (o.over) o.over(g, bw, h + 0.1, bd, top);
    // fire irons
    g.in(w / 2 + 0.45, 0, 0.4, 0, () => {
      g.m(c2('brass')); g.lathe([[0.14, 0], [0.14, 0.02], [0.03, 0.06], [0.015, 0.1], [0.015, 0.75], [0.06, 0.76], [0.02, 0.8], [0.03, 0.85], [0, 0.88]], { seg: 10 });
      for (let i = 0; i < 3; i++) { const a = i * 2.1, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07; g.m(c2('iron')).rod([x, 0.1, z], [x * 0.8, 0.72, z * 0.8], 0.008, 0.008, 4); g.m(c2('brass')).ball(x * 0.8, 0.74, z * 0.8, 0.02, 6); }
    });
  });
  const fs = [R.sprite('fire', 0, 0.18, d * 0.52, ow * 0.34, oh * 0.62, { i: 1.1, min: 0.7 }), R.sprite('fire', ow * 0.12, 0.18, d * 0.45, ow * 0.22, oh * 0.48, { i: 0.8, min: 0.7 }), R.sprite('fire', -ow * 0.13, 0.18, d * 0.5, ow * 0.2, oh * 0.42, { i: 0.8, min: 0.7 })];
  const l = R.light(0, 0.75, d + 0.6, { i: o.light || 26, r: o.r || 12, color: FIRE, flicker: 0.18, mode: 'fire', size: 0.5 });
  R.glow(0, 0.07, d + 1.1, 2.4, [0, 1, 0], FIRE, 0.1, { min: 0.7 });
  R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
  return { top: h + 0.1, d, w, light: l };
}

/** Log basket. */
export function logBasket(g) {
  g.m('wicker'); g.lathe([[0, 0], [0.26, 0], [0.32, 0.36], [0.3, 0.36], [0.25, 0.04], [0, 0.04]], { seg: 14 }); g.torus(0, 0.36, 0, 0.31, 0.025, 14, 4);
  for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? 0.15 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, t = 0.5 + (i % 3) * 0.08; g.m('bark'); g.rod([x, 0.05, z], [x * 1.3, t, z * 1.3], 0.06, 0.055, 7); g.m('wood_raw'); g.along([x, 0.05, z], [x * 1.3, t, z * 1.3], (l) => g.disc(0, l + 0.003, 0, 0.048, 7)); }
}

// ------------------------------------------------------------------ small desk things
export function wand(g) { g.m(c2('walnut')); g.along([-0.17, 0.012, 0], [0.17, 0.008, 0], (l) => g.lathe([[0, 0], [0.012, 0.005], [0.013, 0.03], [0.009, 0.05], [0.012, 0.09], [0.008, 0.11], [0.004, l], [0, l]], { seg: 6 })); }
export function satchel(g, col = [1, 1, 1]) {
  g.m('leather_brown').c(col); g.soft(0, 0.14, 0, 0.38, 0.28, 0.12, 0.03, 0.01, 1); g.c(mul(col, 0.8)); g.soft(0, 0.19, 0.065, 0.39, 0.2, 0.02, 0.01, 0, 1);
  g.m(c2('brass')).c(1); for (const s of [-1, 1]) g.bx(s * 0.1 - 0.015, 0.1, 0.075, s * 0.1 + 0.015, 0.13, 0.082);
  g.m('leather_brown'); limb(g, [[-0.19, 0.24, 0], [-0.26, 0.1, 0.05], [-0.1, 0.01, 0.2], [0.15, 0.01, 0.18], [0.25, 0.1, 0.05], [0.19, 0.24, 0]], 0.01, 0.01, 4, 2);
}
export function spectacles(g) { g.m(c2('silver')); for (const s of [-1, 1]) { g.in(s * 0.035, 0.022, 0, 0, () => { for (const [a, b, c, d] of [[-0.025, -0.018, 0.025, -0.018], [0.025, -0.018, 0.025, 0.018], [0.025, 0.018, -0.025, 0.018], [-0.025, 0.018, -0.025, -0.018]]) g.rod([a, b, 0], [c, d, 0], 0.002, 0.002, 3, false); }); g.rod([s * 0.06, 0.035, 0], [s * 0.06, 0.003, -0.13], 0.002, 0.002, 3, false); } g.rod([-0.01, 0.03, 0], [0.01, 0.03, 0], 0.002, 0.002, 3, false); }
export function paperStack(g, n = 6) { g.m('parchment'); for (let i = 0; i < n; i++) g.in(jit(g.R, 0.006), i * 0.006, jit(g.R, 0.006), jit(g.R, 0.05), () => { g.jit(0.15); g.bx(-0.105, 0, -0.14, 0.105, 0.005, 0.14, 'y'); }); g.c(1); sheet(g, 0, n * 0.006 + 0.001, 0, 0); }
export function lecternG(g, W = c2('oakd')) {
  g.m(W); g.lathe([[0.3, 0], [0.3, 0.06], [0.2, 0.1], [0.1, 0.18], [0.07, 0.4], [0.11, 0.55], [0.06, 0.7], [0.06, 0.95], [0.12, 1.05]], { seg: 8 });
  g.in(0, 1.12, 0, [0.38, 0, 0], () => { g.bb(0, 0, 0, 0.66, 0.04, 0.48, 0.01); g.bb(0, 0.04, 0.23, 0.66, 0.05, 0.03, 0.008); });
}
export function openTome(g, s = 1, art) {
  g.in(0, 0, 0, 0, () => {
    g.m('leather').c(0.3, 0.08, 0.05); g.bx(-0.27, 0, -0.18, 0.27, 0.012, 0.18); g.c(1);
    for (const k of [-1, 1]) {
      const f = (u) => 0.02 + 0.045 * Math.sin(Math.min(1, u * 1.4) * 2.0) ;
      g.m(art ? c2('paper2') : 'paper');
      g.surf(6, 1, (u, v) => [k * u * 0.25, f(u), 0.17 - v * 0.34], { facing: [0, 1, 0], uv: (u, v) => (art ? auv(art[k > 0 ? 1 : 0], k > 0 ? u : 1 - u, v) : [(k > 0 ? u : 1 - u) * 0.5, v * 0.5]) });
      g.m('pages').c(0.85); g.bx(Math.min(k * 0.03, k * 0.25), 0.012, -0.17, Math.max(k * 0.03, k * 0.25), 0.04, 0.17, 'yY'); g.c(1);
    }
    g.m('wool_red'); g.bx(0.0, 0.03, 0.1, 0.015, 0.034, 0.26);
  }, s);
}
