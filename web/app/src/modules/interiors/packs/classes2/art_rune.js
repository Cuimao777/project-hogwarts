// Painted art for the Ancient Runes classroom.
// Carving layers are data: R = groove depth, G = glowing core, B = ochre pigment.
import { rng, TAU, PI, HAND, canvas, rgba, noiseCanvas, overlay, parchment, scribble, text, poly, circle, smoothPath, arcPts, drawRune, runeRow, runePath } from './paint.js';

const S = 1024;

/** Carve helper: fn(g, pass) is run three times with additive blending. pass: 'cut' | 'glow' | 'paint'. */
function carve(g, w, h, fn, o = {}) {
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.save(); g.scale(S / w, S / h); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  const k = o.k || 1;
  // soft groove: several widths approximate a V cut
  const C = {
    g,
    cut(draw, width = 10, glow = 0, paint = 0) {
      for (const [m, a] of [[1.5, 0.22], [1.1, 0.3], [0.7, 0.3], [0.35, 0.25]]) { g.strokeStyle = g.fillStyle = `rgba(255,0,0,${a})`; g.lineWidth = width * m * k; draw(g, 'cut'); }
      if (glow) { g.strokeStyle = g.fillStyle = `rgba(0,255,0,${glow})`; g.lineWidth = width * 0.42 * k; draw(g, 'glow'); }
      if (paint) { g.strokeStyle = g.fillStyle = `rgba(0,0,255,${paint})`; g.lineWidth = width * 0.8 * k; draw(g, 'paint'); }
    },
  };
  fn(C);
  g.restore();
}
const line = (pts, close) => (g) => { poly(g, pts, close); g.stroke(); };
const offsetPath = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d]; });

/** Serpent band carrying runes. */
function serpent(C, seed, ctrl, bw = 70, glow = 1, paint = 0.5) {
  const pts = smoothPath(ctrl, 14), n = pts.length;
  const taper = (i) => Math.min(1, 0.25 + (i / (n * 0.12)));
  const side = (s) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = (s * bw * taper(i)) / 2; return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d]; });
  C.cut(line(side(1)), 9, 0, paint); C.cut(line(side(-1)), 9, 0, paint);
  // head
  const e = pts[n - 1], f = pts[n - 4], a = Math.atan2(e[1] - f[1], e[0] - f[0]), c = Math.cos(a), s = Math.sin(a);
  const T = (u, v) => [e[0] + (u * c - v * s) * bw, e[1] + (u * s + v * c) * bw];
  C.cut(line(smoothPath([T(0, -0.5), T(0.5, -0.7), T(1.2, -0.35), T(1.5, -0.1), T(0.9, 0.05), T(1.4, 0.3), T(0.6, 0.6), T(0, 0.5)], 6)), 9, 0, paint);
  C.cut((g) => { const q = T(0.5, -0.25); circle(g, q[0], q[1], bw * 0.12); g.stroke(); }, 8, glow);
  C.cut(line(smoothPath([T(0.1, -0.55), T(-0.3, -1.0), T(-0.7, -0.9)], 6)), 7, 0, paint);
  const body = pts.slice(Math.floor(n * 0.1), n - 3);
  C.cut((g) => runePath(g, rng(seed), body, bw * 0.62), 8, glow, paint * 0.6);
}
function knot(C, cx, cy, r, glow = 0.8) {
  // triquetra-like interlace
  for (let i = 0; i < 3; i++) {
    const a = -PI / 2 + (i * TAU) / 3, pts = [];
    for (let k = 0; k <= 40; k++) { const t = (k / 40) * TAU, u = Math.cos(t) * r * 0.62 + r * 0.38, v = Math.sin(t) * r * 0.3 * (1 - 0.3 * Math.cos(t)); pts.push([cx + u * Math.cos(a) - v * Math.sin(a), cy + u * Math.sin(a) + v * Math.cos(a)]); }
    C.cut(line(pts), 9, glow * 0.6, 0.4);
  }
  C.cut((g) => { circle(g, cx, cy, r * 0.5); g.stroke(); }, 8, glow, 0.3);
}
function stave(C, cx, cy, r, seed, glow = 1) {
  // eight-armed stave
  const R = rng(seed), v = (R() * 3) | 0;
  C.cut((g) => { circle(g, cx, cy, r * 0.22); g.stroke(); }, 8, glow);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a), T = (u, w) => [cx + (u * c - w * s) * r, cy + (u * s + w * c) * r];
    C.cut((g) => {
      g.beginPath(); const L = (...q) => q.forEach((p, k) => { const [x, y] = T(...p); k ? g.lineTo(x, y) : g.moveTo(x, y); });
      L([0.22, 0], [1, 0]);
      if (v === 0 || i % 2) { for (const u of [0.45, 0.58, 0.71]) L([u, -0.1], [u, 0.1]); L([1.08, -0.14], [0.9, -0.14], [0.9, 0.14], [1.08, 0.14]); L([1, 0], [1.1, 0]); }
      else { L([0.7, -0.14], [0.85, 0], [0.7, 0.14]); L([1, -0.12], [1, 0.12]); }
      g.stroke();
    }, 8, glow);
  }
}

const SW = 512, SH = 1024;
const stones = {
  stone_a: (g) => carve(g, SW, SH, (C) => {
    serpent(C, 11, [[300, 900], [200, 930], [120, 820], [115, 560], [130, 330], [256, 190], [382, 330], [397, 560], [392, 780]], 78);
    knot(C, 256, 420, 95); C.cut((q) => drawRune(q, 23, 256, 640, 150), 14, 1);
    C.cut((q) => drawRune(q, 25, 256, 800, 70), 9, 0.7);
  }),
  stone_b: (g) => carve(g, SW, SH, (C) => {
    // figure-of-eight serpent
    serpent(C, 12, [[150, 880], [130, 700], [256, 560], [380, 420], [350, 250], [256, 200], [160, 260], [140, 420], [256, 560], [380, 700], [360, 860]], 70, 0.9);
    C.cut((q) => drawRune(q, 14, 256, 380, 120), 13, 1); C.cut((q) => drawRune(q, 16, 256, 760, 110), 13, 1);
  }),
  stone_c: (g) => carve(g, SW, SH, (C) => {
    stave(C, 256, 330, 150, 3);
    C.cut((q) => { circle(q, 256, 330, 185); q.stroke(); }, 8, 0, 0.6);
    for (let i = 0; i < 6; i++) { const y = 580 + i * 62; C.cut(line([[100, y - 31], [412, y - 31]]), 5, 0, 0.3); C.cut((q) => runeRow(q, rng(40 + i), 105, 410, y, 40), 7, i % 3 === 1 ? 1 : 0.25, 0.5); }
    C.cut(line([[100, 921], [412, 921]]), 5, 0, 0.3);
  }),
  stone_d: (g) => carve(g, SW, SH, (C) => {
    // great tree with two serpents
    C.cut(line(smoothPath([[256, 900], [250, 700], [262, 500], [256, 230]], 8)), 16, 0.8, 0.3);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const y = 640 - i * 85, w = 150 - i * 18;
      C.cut(line(smoothPath([[256, y], [256 + s * w * 0.5, y - 30], [256 + s * w, y - 110], [256 + s * w * 0.8, y - 150]], 8)), 9, 0.5, 0.3);
      C.cut((q) => drawRune(q, i * 5 + (s > 0 ? 2 : 7), 256 + s * w * 0.62, y - 5 + 28, 34), 6, 1);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) C.cut(line(smoothPath([[256, 860], [256 + s * (50 + i * 40), 900 + i * 10], [256 + s * (90 + i * 45), 960 - i * 20]], 8)), 9, 0.3, 0.3);
    knot(C, 256, 760, 70, 1);
  }),
};

function tablet(g, seed, kind) {
  carve(g, S, S, (C) => {
    if (kind === 0) {
      C.cut((q) => q.strokeRect(40, 40, S - 80, S - 80), 12, 0, 0.3); C.cut((q) => q.strokeRect(66, 66, S - 132, S - 132), 6);
      for (let i = 0; i < 11; i++) { const y = 130 + i * 76; C.cut(line([[90, y + 38], [934, y + 38]]), 5); C.cut((q) => runeRow(q, rng(seed + i), 100, 924, y, 50), 9, (i * 7 + seed) % 4 === 0 ? 1 : 0.0, 0.35); }
    } else {
      C.cut((q) => q.strokeRect(40, 40, S - 80, S - 80), 12, 0, 0.3);
      // grid of syllabary cells
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        const x = 92 + i * 140, y = 92 + j * 140;
        C.cut((q) => q.strokeRect(x + 6, y + 6, 128, 128), 5, 0, 0.2);
        C.cut((q) => drawRune(q, (i * 6 + j + seed) % 36, x + 70, y + 70, 88), 13, (i * 5 + j * 3) % 7 === 0 ? 1 : 0, 0.5);
      }
    }
  });
}
/** Horizontally tileable frieze: four strips of 1024 x 256. */
function frieze(g) {
  carve(g, S, S, (C) => {
    for (let r = 0; r < 4; r++) {
      const y = r * 256 + 128, R = rng(70 + r), ids = Array.from({ length: 10 }, () => { const k = (R() * 32) | 0; return k === 10 ? 3 : k; });
      C.cut(line([[-20, y - 100], [S + 20, y - 100]]), 12, 0, 0.4); C.cut(line([[-20, y + 100], [S + 20, y + 100]]), 12, 0, 0.4);
      if (r === 3) { // interlace
        for (const ph of [0, PI]) C.cut(line(Array.from({ length: 129 }, (_, i) => [(i / 128) * S, y + Math.sin((i / 128) * TAU * 6 + ph) * 60])), 14, ph ? 0 : 0.6, 0.4);
        continue;
      }
      ids.forEach((k, i) => C.cut((q) => drawRune(q, k, (i + 0.5) * 102.4, y, 130), 16, r === 0 ? 1 : r === 1 ? (i % 3 === 0 ? 1 : 0.15) : 0, 0.4));
    }
  });
}
function greatCircle(g) {
  carve(g, S, S, (C) => {
    const c = 512;
    for (const [r, w, gl] of [[496, 10, 0], [482, 5, 0.6], [400, 8, 0.8], [388, 4, 0], [270, 8, 0.8], [150, 7, 1], [138, 4, 0]]) C.cut((q) => { circle(q, c, c, r); q.stroke(); }, w, gl, 0.3);
    C.cut((q) => runePath(q, rng(90), arcPts(c, c, 441, 0, TAU - 0.02, 180), 52, { adv: 0.86 }), 8, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, b = a + TAU / 24;
      C.cut(line([[c + Math.cos(b) * 272, c + Math.sin(b) * 272], [c + Math.cos(b) * 388, c + Math.sin(b) * 388]]), 5, 0, 0.3);
      C.cut((q) => drawRune(q, 24 + i, c + Math.cos(a) * 330, c + Math.sin(a) * 330, 74, a + PI / 2), 10, i % 2 ? 0.2 : 1, 0.4);
    }
    for (let k = 0; k < 2; k++) C.cut(line([0, 1, 2].map((i) => [c + Math.cos((i / 3) * TAU + k * PI / 3) * 268, c + Math.sin((i / 3) * TAU + k * PI / 3) * 268]), true), 7, 0.7, 0.3);
    stave(C, c, c, 112, 5, 1);
  });
}
/** Glyph atlas for floating runes: R core, G halo. */
function glyphs(g) {
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  const n = S / 6;
  for (let i = 0; i < 36; i++) {
    const x = (i % 6 + 0.5) * n, y = (Math.floor(i / 6) + 0.5) * n;
    g.save(); g.beginPath(); g.rect(x - n / 2, y - n / 2, n, n); g.clip();
    g.filter = 'blur(9px)'; g.strokeStyle = 'rgb(0,255,0)'; g.lineWidth = 20; drawRune(g, i, x, y, 108);
    g.filter = 'none'; g.strokeStyle = 'rgb(255,0,0)'; g.lineWidth = 11; drawRune(g, i, x, y, 108);
    g.restore();
  }
  g.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------------ manuscripts
const INK = 'rgba(45,28,16,0.9)', RINK = 'rgba(135,35,20,0.9)';
function page(g, x, y, w, h, seed, fn) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); const R = rng(seed); parchment(g, w, h, R); g.lineCap = 'round'; g.lineJoin = 'round'; fn(R, w, h); g.restore(); }
function script(g) {
  // c (top-left): interlinear translation
  page(g, 0, 0, 512, 512, 1, (R) => { for (let i = 0; i < 7; i++) { const y = 70 + i * 60; g.strokeStyle = INK; g.lineWidth = 3.2; runeRow(g, R, 50, 462, y, 26); scribble(g, R, 55, y + 14, 440, y + 40, 20, 'rgba(135,35,20,0.8)', { indent: false }); } });
  // d (top-right): dictionary spread
  page(g, 512, 0, 512, 512, 2, (R) => {
    for (let col = 0; col < 2; col++) for (let i = 0; i < 9; i++) { const x = 50 + col * 220, y = 70 + i * 46; g.strokeStyle = RINK; g.lineWidth = 3.5; drawRune(g, col * 9 + i, x + 14, y, 30); scribble(g, R, x + 44, y - 22, x + 195, y + 22, 15, INK, { indent: false }); }
  });
  // a (bottom-left): columns of runes
  page(g, 0, 512, 512, 512, 3, (R) => {
    g.strokeStyle = 'rgba(135,35,20,0.5)'; g.lineWidth = 2; g.strokeRect(40, 40, 432, 432);
    for (let i = 0; i < 9; i++) { g.strokeStyle = i === 0 ? RINK : INK; g.lineWidth = 3.4; runeRow(g, R, 60, 455, 80 + i * 44, 28); }
  });
  // b (bottom-right): stave diagram with notes
  page(g, 512, 512, 512, 512, 4, (R) => {
    g.strokeStyle = INK; g.lineWidth = 3; circle(g, 256, 200, 140); g.stroke(); circle(g, 256, 200, 100); g.stroke();
    g.lineWidth = 2.6; runePath(g, R, arcPts(256, 200, 120, 0, TAU - 0.05, 90), 24, { adv: 0.9 });
    g.strokeStyle = RINK; g.lineWidth = 5; drawRune(g, 27, 256, 200, 120);
    scribble(g, R, 60, 360, 452, 470, 22, INK);
  });
}
function rchart(g) {
  page(g, 0, 0, S, S, 8, (R) => {
    g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(36, 36, S - 72, S - 72); g.lineWidth = 2; g.strokeRect(50, 50, S - 100, S - 100);
    text(g, 'Syllabarium Runicum', 512, 125, 60, { align: 'center', style: 'italic', weight: 'bold', col: RINK });
    const names = ['fehu', 'uruz', 'thurs', 'ansuz', 'raidho', 'kenaz', 'gebo', 'wunjo', 'hagal', 'naudiz', 'isa', 'jera', 'eihwaz', 'perthro', 'algiz', 'sowilo', 'tiwaz', 'berkana', 'ehwaz', 'mannaz', 'laguz', 'ingwaz', 'dagaz', 'othala'];
    for (let i = 0; i < 24; i++) {
      const x = 92 + (i % 6) * 140, y = 170 + Math.floor(i / 6) * 165;
      g.strokeStyle = 'rgba(60,40,20,0.5)'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, 132, 157);
      g.strokeStyle = i % 6 === (Math.floor(i / 6) * 2) % 6 ? RINK : INK; g.lineWidth = 8; drawRune(g, i, x + 70, y + 68, 92);
      text(g, names[i], x + 70, y + 146, 26, { align: 'center', style: 'italic', col: INK });
    }
    scribble(g, R, 100, 850, 924, 960, 26, INK);
  });
}
function rboard(g) {
  const W = 2048, H = 1024, R = rng(55);
  g.save(); g.scale(0.5, 1); g.fillStyle = '#20242a'; g.fillRect(0, 0, W, H);
  overlay(g, W, H, noiseCanvas(56, 5, 5, 256, [150, 155, 165]), 0.14, 'source-over');
  const [cc, c] = canvas(S, S); c.scale(0.5, 1); c.lineCap = 'round'; c.lineJoin = 'round';
  const W1 = 'rgba(232,232,225,0.85)', Y1 = 'rgba(235,200,130,0.9)', B1 = 'rgba(150,205,215,0.9)';
  text(c, 'Ehwaz & Eihwaz: do not confuse them', W / 2, 110, 66, { font: HAND, align: 'center', col: W1 });
  c.strokeStyle = Y1; c.lineWidth = 12; drawRune(c, 18, 260, 360, 260); drawRune(c, 12, 700, 360, 260);
  text(c, 'ehwaz = partnership', 260, 580, 40, { font: HAND, align: 'center', col: W1 }); text(c, 'eihwaz = defence', 720, 580, 40, { font: HAND, align: 'center', col: W1 });
  c.strokeStyle = B1; c.lineWidth = 6;
  for (let i = 0; i < 10; i++) { const x = 1080 + (i % 5) * 180, y = 280 + Math.floor(i / 5) * 210; drawRune(c, i, x, y, 110); text(c, String(i), x, y + 115, 40, { font: HAND, align: 'center', col: W1 }); }
  c.strokeStyle = W1; c.lineWidth = 7; runeRow(c, R, 140, 1900, 760, 80);
  scribble(c, R, 150, 830, 1500, 960, 56, 'rgba(235,200,130,0.7)', { w: 4 });
  c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 0.5; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) c.drawImage(noiseCanvas(77, 64, 2, 256, [0, 0, 0], 3), i * 256, j * 256);
  g.drawImage(cc, 0, 0); g.restore();
}
/** Charcoal rubbings of rune stones, two 1:2 sheets. */
function rubbing(g) {
  for (let k = 0; k < 2; k++) {
    const [cv, c] = canvas(S); (k ? stones.stone_b : stones.stone_a)(c);
    const src = c.getImageData(0, 0, S, S).data;
    const [pv, p] = canvas(512, 1024), R = rng(600 + k); parchment(p, 512, 1024, R, [205, 192, 165]);
    const im = p.getImageData(0, 0, 512, 1024), d = im.data;
    for (let y = 0; y < 1024; y++) for (let x = 0; x < 512; x++) {
      const u = (x - 256) / 215, v = y / 1024, top = 0.08 + 0.22 * u * u;
      if (Math.abs(u) > 1 || v < top || v > 0.95) continue;
      const cut = src[(y * S + x * 2) * 4] / 255, edge = Math.min(1, (1 - Math.abs(u)) * 8, (v - top) * 20, (0.95 - v) * 20);
      const grain = 0.55 + 0.45 * Math.sin((x + y * 0.6) * 0.9) * 0.5 + R() * 0.3;
      const a = Math.max(0, Math.min(0.85, (0.8 - cut * 1.3) * grain * edge));
      const o = (y * 512 + x) * 4; d[o] = d[o] * (1 - a) + 30 * a; d[o + 1] = d[o + 1] * (1 - a) + 28 * a; d[o + 2] = d[o + 2] * (1 - a) + 28 * a;
    }
    p.putImageData(im, 0, 0); g.drawImage(pv, k * 512, 0); void cv;
  }
}

export const RUNE_ART = { ...stones, tablet: (g) => tablet(g, 20, 0), tablet_b: (g) => tablet(g, 5, 1), frieze, circle: greatCircle, glyphs, script, rchart, rboard, rubbing };
export const RUNE_DATA = new Set(['stone_a', 'stone_b', 'stone_c', 'stone_d', 'tablet', 'tablet_b', 'frieze', 'circle', 'glyphs']);
