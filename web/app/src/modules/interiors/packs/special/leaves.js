// Bespoke door leaves. Each is modelled centred on x=0, base at y=0, front face toward +Z.
import { m4, lerp, clamp, TAU, curve, offset2, opening, shift, bookRow, BOOK_COLS } from '../../lib.js';
import { topAt } from './util.js';

const key = (kind, spec, ...rest) => `sp|${kind}|${spec.w.toFixed(2)}|${spec.h.toFixed(2)}|${spec.shape}|${rest.join('|')}`;
const M = () => new Float32Array(16);

// ---- motions (local frame of the door; +Z is the front)
export const slideX = (dist, back = 0.16) => { const m = M(); return (e) => m4.compose([dist * clamp((e - 0.12) / 0.88, 0, 1), 0, -back * clamp(e / 0.15, 0, 1)], 0, 1, m); };
export const sink = (dist, back = 0.12) => { const m = M(); return (e) => m4.compose([0, -dist * clamp((e - 0.1) / 0.9, 0, 1), -back * clamp(e / 0.12, 0, 1)], 0, 1, m); };
export const lift = (dist) => { const m = M(); return (e) => m4.compose([0, dist * e, 0], 0, 1, m); };
/** Swing about a vertical hinge at x = hx. Positive angle carries the free edge toward +Z. */
export const swing = (hx, ang, hz = 0) => {
  const a = M(), b = M(), o = M(), s = hx < 0 ? -1 : 1;
  return (e) => { m4.compose([hx, 0, hz], s * ang * e, 1, a); m4.compose([-hx, 0, -hz], 0, 1, b); return m4.multiply(a, b, o); };
};
export const gather = (hx, to = 0.22) => { const m = M(); return (e) => { const k = lerp(1, to, e); return m4.compose([hx * (1 - k), 0, 0], 0, [k, 1, 1 + e * 1.6], m); }; };

// ---- stone slab that continues the surrounding masonry
export function stoneLeaf(spec, o = {}) {
  const { w, h } = spec, hw = w / 2, th = o.th || 0.22, mat = o.mat || 'stone', uv = o.uv || [0, 0];
  return {
    key: key('stone', spec, mat, uv.map((v) => v.toFixed(2)).join(','), o.mark || '', o.plinth || ''),
    motion: o.motion || slideX((o.side || -1) * w * 0.98, o.plinth ? 0.16 : th * 0.6),
    build(g) {
      g.m(mat).c(o.tint || [1, 1, 1]);
      const pts = spec.pts.map(([x, y]) => [x * 0.996, Math.max(0.005, y * 0.998)]);
      g.fill(pts, 0, 1, (p) => [p[0] + uv[0], p[1] + uv[1]]);
      g.c(1).prism(pts, -th, -0.004, { front: false });
      if (o.plinth) { g.m(o.plinth).mould(-hw + 0.005, hw - 0.005, 0, 'plinth', 0.08, 0.35, 0); }
      // hairline joint
      g.m('black').c(1); g.ao(0.3);
      const inner = offset2(pts, -0.008);
      for (let i = 0; i < pts.length - 1; i++) g.face([pts[i][0], pts[i][1], 0.002], [pts[i + 1][0], pts[i + 1][1], 0.002], [inner[i + 1][0], inner[i + 1][1], 0.002], [inner[i][0], inner[i][1], 0.002], [0, 0, 1]);
      g.ao(1);
      // one proud block with a worn hollow: the tell
      const bx = hw * 0.45, by = 1.25;
      g.m(o.trim || 'trim').c(0.75); g.bb(bx, by, 0.012, 0.3, 0.18, 0.03, 0.012); g.c(1);
      g.m('black'); g.in(bx, by, 0.028, [Math.PI / 2, 0, 0], () => g.disc(0, 0, 0, 0.035, 10));
      // iron pull on the back
      g.m('iron'); g.in(0, 1.2, -th - 0.02, [Math.PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.08, 0.014, 12, 4));
      if (o.mark === 'cellar') { g.m('iron_rust'); for (const y of [0.5, h - 0.6]) g.bx(-hw + 0.1, y, -th - 0.02, hw - 0.1, y + 0.08, -th); }
    },
  };
}

// ---- raised-and-fielded joinery
export function panelFace(g, x0, x1, y0, y1, z, mat = 'oak_dark', o = {}) {
  const w = x1 - x0, h = y1 - y0, cols = o.cols || Math.max(1, Math.round(w / 0.75)), rows = o.rows || (h > 2 ? 3 : h > 1.2 ? 2 : 1), st = 0.09;
  g.m(mat);
  g.bx(x0, y0, z - 0.04, x1, y1, z, 'z');
  const cw = (w - st) / cols, rh = (h - st - 0.1) / rows;
  for (let i = 0; i <= cols; i++) g.bmm(x0 + i * cw, y0, z, x0 + i * cw + st, y1, z + 0.025, 0.006);
  for (let j = 0; j <= rows; j++) { const y = y0 + 0.1 + j * rh; g.bmm(x0, j ? y : y0, z, x1, y + st, z + 0.024, 0.006); }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const cx = x0 + st + cw * (i + 0.5) - st / 2, cy = y0 + 0.1 + st + rh * (j + 0.5) - st / 2, pw = cw - st, ph = rh - st;
    g.jit(0.12);
    if (o.linen && !g.lod) { const n = Math.max(2, Math.round(pw / 0.11)); for (let k = 0; k < n; k++) g.in(cx - pw / 2 + (pw * (k + 0.5)) / n, cy - ph / 2 + 0.05, z, 0, () => g.cyl(0, 0, 0, pw / n / 2, pw / n / 2, ph - 0.1, 6, 3), [1, 1, 0.45]); }
    else { g.bb(cx, cy, z + 0.008, pw - 0.08, ph - 0.08, 0.02, 0.01); if (!g.lod) g.bb(cx, cy, z + 0.02, pw - 0.2, ph - 0.2, 0.016, 0.008); }
    g.c(1);
  }
}
export function panelLeaf(spec, o = {}) {
  const { w, h } = spec, hw = w / 2, mat = o.mat || 'oak_dark';
  return {
    key: key('panel', spec, mat, o.linen ? 'l' : ''),
    motion: o.motion || slideX((o.side || -1) * w * 0.97, 0.14),
    build(g) {
      g.m(mat).c(0.8); g.bx(-hw, 0.005, -0.1, hw, h - 0.005, -0.03); g.c(1);
      panelFace(g, -hw + 0.005, hw - 0.005, 0.005, h - 0.005, -0.03, mat, { linen: o.linen, cols: 2 });
      g.in(0, 0, -0.1, Math.PI, () => panelFace(g, -hw + 0.005, hw - 0.005, 0.005, h - 0.005, 0.04, mat, { cols: 2 }));
      // carved rosette that turns
      g.m(o.knob || 'brass').c(0.8); g.in(hw - 0.16, 1.2, 0.0, [Math.PI / 2, 0, 0], () => g.lathe([[0.05, 0], [0.045, 0.012], [0.02, 0.02], [0.025, 0.04], [0, 0.05]], { seg: 10, rmod: (t) => 1 + 0.12 * Math.cos(t * TAU * 6) })); g.c(1);
    },
  };
}

// ---- hanging tapestry drawn aside
export function tapestryLeaf(spec, o = {}) {
  const w = spec.w + (o.over ?? 0.5), h = spec.h + 0.15, hw = w / 2, z = o.z ?? 0.1, side = o.side || -1;
  return {
    key: key('tapestry', spec, w.toFixed(2), (o.tint || []).join(',')),
    motion: gather(side * hw, 0.2),
    build(g) {
      const fn = (u, v) => [lerp(-hw, hw, u), lerp(0.06, h, v) + 0.02 * Math.sin(u * 9) * (1 - v), z + (Math.sin(u * TAU * 4.5) * 0.025 + Math.sin(u * 31) * 0.006) * (1.15 - v * 0.8)];
      g.m('tapestry').c(o.tint || [1, 1, 1]);
      g.wind(0.12);
      g.surf(g.lod ? 10 : 28, g.lod ? 3 : 10, fn, { facing: [0, 0, 1], uv: (u, v) => [u, v], ao: (u) => 0.82 + 0.18 * Math.sin(u * TAU * 4.5) });
      g.m('wool_brown').c(0.7);
      g.surf(g.lod ? 6 : 16, 4, (u, v) => { const p = fn(u, v); p[2] -= 0.012; return p; }, { facing: [0, 0, -1] });
      if (!g.lod) { g.m('wool_gold').c(0.7); for (let i = 0; i <= 40; i++) { const p = fn(i / 40, 0); g.bx(p[0] - 0.008, p[1] - 0.05, p[2] - 0.008, p[0] + 0.008, p[1], p[2] + 0.004, 'Y'); } }
      g.wind(0); g.c(1);
      g.m('brass').c(0.7); for (let i = 0; i <= 8; i++) g.in(lerp(-hw + 0.05, hw - 0.05, i / 8), h + 0.02, z, [0, 0, Math.PI / 2], () => g.torus(0, 0, 0, 0.035, 0.008, 8, 3));
    },
  };
}
export function tapestryRod(g, w, h, z = 0.1) {
  g.m('iron'); g.rod([-w / 2 - 0.15, h + 0.02, z], [w / 2 + 0.15, h + 0.02, z], 0.022, 0.022, 8);
  g.m('brass').c(0.75);
  for (const s of [-1, 1]) { g.ball(s * (w / 2 + 0.18), h + 0.02, z, 0.045, 8); g.m('iron').bar([s * (w / 2 + 0.08), h + 0.02, -0.02], [s * (w / 2 + 0.08), h + 0.02, z], 0.03); g.m('brass'); }
  g.c(1);
}

// ---- bookcase (for corridors; the library keeps the stock leaf its joinery was matched to)
export function bookcase(g, w, h, d = 0.32, o = {}) {
  const hw = w / 2, mat = o.mat || 'walnut';
  g.m(mat); g.bx(-hw, 0, -d, hw, h, -d + 0.03);
  g.bmm(-hw, 0, -d, hw, 0.14, 0.01, 0.012, { skip: 'y' });
  for (const s of [-1, 1]) g.bmm(s * hw - 0.04, 0, -d, s * hw + 0.04, h, 0.02, 0.01);
  const n = Math.max(3, Math.round((h - 0.25) / 0.4)), sh = (h - 0.25) / n;
  for (let i = 0; i <= n; i++) { const y = 0.14 + i * sh; g.m(mat).bx(-hw + 0.04, y - 0.03, -d + 0.03, hw - 0.04, y, 0, 'z'); }
  g.m(mat).bmm(-hw - 0.03, h - 0.11, -d, hw + 0.03, h, 0.05, 0.015);
  for (let i = 0; i < n; i++) {
    const y = 0.14 + i * sh;
    if (o.pull && i === Math.min(n - 1, 3)) {
      bookRow(g, -hw + 0.05, 0.1, y, -0.13, sh - 0.07, { cheap: g.lod > 0 });
      bookRow(g, 0.2, hw - 0.05, y, -0.13, sh - 0.07, { cheap: g.lod > 0 });
      g.in(0.15, y, -0.2, [0.35, 0, 0], () => { g.m('leather').c(0.7, 0.08, 0.05).bb(0, 0.14, 0.1, 0.06, 0.28, 0.2, 0.008); g.m('gold').c(0.9); for (const k of [0.06, 0.14, 0.22]) g.bx(-0.032, k, 0.195, 0.032, k + 0.015, 0.204); g.c(1); });
    } else if (g.lod || i > 4) { g.m('books').jit(0.2); g.shelfRow(-hw + 0.05, hw - 0.05, y, Math.min(0.38, sh - 0.04), -0.06, i, i * 0.61); g.c(1); }
    else bookRow(g, -hw + 0.05, hw - 0.05, y, -0.14, sh - 0.07, { cols: BOOK_COLS });
  }
}
export function booksLeaf(spec, o = {}) {
  const side = o.side || -1;
  return { key: key('books', spec, o.mat || ''), motion: o.motion || swing(side * spec.w / 2, 1.6, 0), build(g) { bookcase(g, spec.w - 0.02, spec.h - 0.02, 0.3, { pull: true, mat: o.mat }); } };
}

// ---- dresser of crockery for the kitchens
export function dresserLeaf(spec, o = {}) {
  const { w, h } = spec, hw = w / 2 - 0.01, H = h - 0.02;
  return {
    key: key('dresser', spec), motion: o.motion || swing(-spec.w / 2, 1.55, 0),
    build(g) {
      const d = 0.3;
      g.m('oak'); g.bx(-hw, 0, -d, hw, H, -d + 0.03);
      g.bmm(-hw, 0, -d, hw, 0.9, 0, 0.015, { skip: 'y' });
      for (const s of [-1, 1]) { g.bb(s * hw / 2, 0.47, 0.005, hw - 0.14, 0.66, 0.03, 0.012); g.bmm(s * hw - 0.035, 0.9, -d, s * hw + 0.035, H, -0.05, 0.01); }
      g.m('brass').c(0.8); for (const s of [-1, 1]) g.ball(s * 0.08, 0.55, 0.04, 0.025, 8); g.c(1);
      g.m('oak_light').bmm(-hw - 0.02, 0.9, -d, hw + 0.02, 0.95, 0.04, 0.012);
      g.m('oak').bmm(-hw - 0.03, H - 0.12, -d, hw + 0.03, H, 0.0, 0.015);
      const n = 3, sh = (H - 1.07) / n;
      for (let i = 0; i < n; i++) {
        const y = 0.95 + i * sh;
        if (i) { g.m('oak').bx(-hw, y - 0.03, -d, hw, y, -0.06); }
        g.m('oak_dark').bx(-hw, y + 0.1, -0.08, hw, y + 0.125, -0.065);
        const k = 4;
        for (let j = 0; j < k; j++) {
          const x = lerp(-hw + 0.2, hw - 0.2, j / (k - 1)), r = Math.min(0.15, sh * 0.36);
          if (i === 0) { g.m(j % 2 ? 'copper' : 'pewter'); g.lathe([[0, 0], [0.06, 0], [0.09, 0.08], [0.07, 0.18], [0.05, 0.22], [0.065, 0.26], [0.05, 0.26]], { x, y, z: -0.15, seg: 10 }); }
          else { g.m(j % 2 ? 'pewter' : 'ceramic').c(j % 2 ? [1, 1, 1] : [0.75, 0.8, 0.9]); g.in(x, y + r, -0.2, [Math.PI / 2 - 0.2, 0, 0], () => g.lathe([[0, 0], [r * 0.6, 0], [r, 0.025], [r, 0.032], [r * 0.6, 0.01], [0, 0.01]], { seg: 14 })); g.c(1); }
        }
      }
    },
  };
}

// ---- moon slab: two leaves parting down the middle
export function crescent(g, x, y, z, r, th = 0.02) {
  const pts = [], n = 16;
  for (let i = 0; i <= n; i++) { const a = lerp(0.9, TAU - 0.9, i / n); pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  for (let i = n - 1; i > 0; i--) { const a = lerp(1.25, TAU - 1.25, i / n); pts.push([x + r * 0.42 + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78]); }
  g.prism(pts, z, z + th, { back: false });
}
export function star(g, x, y, z, r, n = 4, th = 0.015) {
  const pts = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU + Math.PI / 2, q = i % 2 ? r * 0.35 : r; pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
  g.prism(pts, z, z + th, { back: false });
}
export function moonLeaf(spec, o = {}) {
  const { w, h } = spec, hw = w / 2, ms = [M(), M()];
  return {
    key: key('moon', spec), parts: 2,
    motion: (e, d, i) => m4.compose([(i ? 1 : -1) * hw * 1.02 * clamp((e - 0.1) / 0.9, 0, 1), 0, -0.1 * clamp(e / 0.12, 0, 1)], 0, 1, ms[i]),
    build(g, s, i) {
      const sg = i ? 1 : -1;
      const side = spec.pts.filter((p) => p[0] < -1e-4).map(([x, y]) => [x * -sg, Math.max(0.005, y)]);
      const poly = [[0, 0.005], ...side, [0, topAt(spec.pts, 0) || h]];
      g.m(o.mat || 'stone_cold'); g.prism(poly, -0.24, 0, { bevel: 0.012 });
      // inlaid silver tracery; glows by moonlight
      const edge = offset2(spec.pts, -0.14).filter((p) => p[0] * sg > 0.02);
      g.m('special_moon').c(0.55, 0.7, 1.0);
      if (edge.length > 1) g.sweep(edge.map((p) => [p[0], Math.max(0.15, p[1]), 0.004]), [[-0.012, -0.012], [0.012, -0.012], [0.012, 0.012], [-0.012, 0.012]], { closed: true, side: [0, 0, 1] });
      const cy = Math.min(1.75, h * 0.6), R = hw * 0.62;
      g.sweep(curve(16, (t) => { const a = -Math.PI / 2 + t * Math.PI; return [sg * Math.max(0.012, Math.cos(a) * R), cy + Math.sin(a) * R, 0.004]; }), [[-0.014, -0.014], [0.014, -0.014], [0.014, 0.014], [-0.014, 0.014]], { closed: true, side: [0, 0, 1] });
      if (i === 0) crescent(g, -0.2, cy, 0, 0.17, 0.012);
      else { star(g, 0.2, cy + 0.08, 0, 0.11); star(g, 0.3, cy - 0.14, 0, 0.06); star(g, 0.12, cy - 0.2, 0, 0.045); }
      for (let k = 0; k < 4; k++) star(g, sg * (0.18 + ((k * 0.37) % 0.4)), 0.45 + k * 0.2 + (i ? 0.1 : 0), 0, 0.035 + (k % 2) * 0.02, 4, 0.008);
      g.c(1);
      g.m('silver').c(0.6); g.bx(sg > 0 ? 0.03 : -0.06, 0.2, -0.26, sg > 0 ? 0.06 : -0.03, h - 0.3, -0.24); g.c(1);
    },
  };
}

// ---- wrought-iron gate
export function ironGate(g, w, h, pts, o = {}) {
  const hw = w / 2, mat = o.mat || 'iron', top = (x) => (pts ? topAt(pts, clamp(x, -hw + 0.01, hw - 0.01)) : h) - 0.03;
  const y0 = o.y0 || 0.04;
  g.m(mat);
  const n = Math.max(4, Math.round(w / 0.17));
  for (let i = 0; i <= n; i++) {
    const x = lerp(-hw + 0.04, hw - 0.04, i / n), t = top(x), r = i === 0 || i === n ? 0.035 : 0.018;
    g.bx(x - r, y0, -r, x + r, t, r, 'yY');
    if (o.spikes) g.cyl(x, y0 - 0.16, 0, 0.001, r * 1.2, 0.16, 4, 0);
  }
  const spring = Math.min(top(-hw + 0.05), top(hw - 0.05));
  for (const y of [y0 + 0.12, y0 + 0.5, spring * 0.55, spring - 0.08]) if (y < spring) g.bx(-hw + 0.02, y - 0.03, -0.03, hw - 0.02, y + 0.03, 0.03);
  if (pts) g.sweep(pts.filter((p) => p[1] > spring - 0.2).map((p) => [p[0] * 0.97, p[1] - 0.04, 0]), [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]], { closed: true, side: [0, 0, 1] });
  if (!g.lod) {
    const m = Math.max(2, Math.round(n / 2)), cw = (w - 0.1) / m;
    for (let i = 0; i < m; i++) g.in(-hw + 0.05 + cw * (i + 0.5), y0 + 0.31, 0, [Math.PI / 2, 0, 0], () => g.torus(0, 0, 0, Math.min(0.15, cw / 2 - 0.02), 0.014, 12, 4));
  }
  if (o.boss !== false) {
    const y = spring * 0.55 + 0.02;
    g.m(o.bossMat || 'brass').c(0.8);
    g.in(0, y, 0, [Math.PI / 2, 0, 0], () => { g.lathe([[0, -0.06], [0.2, -0.05], [0.24, 0], [0.2, 0.05], [0, 0.06]], { seg: 16 }); });
    g.c(1);
    if (o.emblem) for (const s of [1, -1]) g.in(0, y, s * 0.055, s > 0 ? 0 : Math.PI, () => o.emblem(g));
  }
}
export function gateLeaf(spec, o = {}) {
  return { key: key('gate', spec, o.kind || ''), motion: o.motion || sink(spec.h + 0.1, 0), build(g) { ironGate(g, spec.w - 0.06, spec.h, spec.pts, o); } };
}
export { opening, shift };
/** Bars telescope down into the floor. */
export const withdraw = (y0 = 0.2) => { const m = M(); return (e) => { const k = Math.max(0.02, 1 - e); return m4.compose([0, y0 * (1 - k) - e * 0.45, 0], 0, [1, k, 1], m); }; };
