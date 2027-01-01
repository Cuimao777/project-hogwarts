// Hufflepuff common room: hand-painted rugs and a badger tapestry.
// Drawn by the shared halls shader through a per-batch bind group.
import { rng } from '../../../engine/math.js';
import { HOUSE } from '../art.js';
import { startPaint, takePaint } from '../paintjobs.js';

const S = 1024, M = S / 2, TAU = Math.PI * 2;

function path(g, pts, close = true) {
  const n = pts.length, P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), k1 = b[2] ? 0 : 1 / 6, k2 = c[2] ? 0 : 1 / 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1, c[0] - (d[0] - b[0]) * k2, c[1] - (d[1] - b[1]) * k2, c[0], c[1]);
  }
  if (close) g.closePath();
}
function limb(g, pts) {
  const s = [], n = pts.length, P = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < 6; j++) { const u = j / 6, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); s.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u))); }
  s.push(pts[n - 1]);
  const L = [], R = [];
  s.forEach((p, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const w = Math.max(0, p[2]) / 2; L.push([p[0] - ty * w, p[1] + tx * w]); R.push([p[0] + ty * w, p[1] - tx * w]); });
  g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  const e = s[s.length - 1]; if (e[2] > 0.5) { const a = s[s.length - 2], an = Math.atan2(e[1] - a[1], e[0] - a[0]); g.arc(e[0], e[1], e[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
  const f = s[0]; if (f[2] > 0.5) { const a = s[1], an = Math.atan2(f[1] - a[1], f[0] - a[0]); g.arc(f[0], f[1], f[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  g.closePath();
}
function badger(g, x, y, size, flip, [fill, line, dark, accent]) {
  const C = {
    g, fill, line, dark, accent,
    part(fn, col = fill, lw = 9) { fn(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = lw; g.stroke(); g.fillStyle = col; g.fill(); },
    stroke(pts, lw = 5, col = line) { path(g, pts, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); },
    limb(pts, col, lw) { C.part(() => limb(g, pts), col, lw); },
    poly(pts, col, lw) { C.part(() => path(g, pts), col, lw); },
    tuft(px, py, a, len, w, col = fill, bend = 0.3) { const c = Math.cos(a), s = Math.sin(a); C.limb([[px, py, w], [px + c * len * 0.5 - s * len * bend * 0.5, py + s * len * 0.5 + c * len * bend * 0.5, w * 0.8], [px + c * len - s * len * bend, py + s * len + c * len * bend, 0]], col, 6); },
  };
  g.save(); g.translate(x, y); g.scale((flip ? -1 : 1) * size / 1000, size / 1000); g.translate(-500, -560);
  HOUSE.hufflepuff.beast(C); g.restore();
}
const circ = (g, x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (col) { g.fillStyle = col; g.fill(); } };
const ring = (g, r, w, col) => { g.beginPath(); g.arc(M, M, r, 0, TAU); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
function leaf(g, x, y, len, w, a, col) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -w, len, 0); g.quadraticCurveTo(len * 0.45, w, 0, 0); g.fillStyle = col; g.fill(); g.restore(); }
function rose(g, x, y, r, n, a, b, c) { for (let i = 0; i < n; i++) leaf(g, x, y, r, r * (2.6 / n + 0.12), (i / n) * TAU, a); if (b) circ(g, x, y, r * 0.38, b); if (c) circ(g, x, y, r * 0.18, c); }
function around(g, n, r, fn, off = 0) { for (let i = 0; i < n; i++) { g.save(); g.translate(M, M); g.rotate(((i + off) / n) * TAU); g.translate(r, 0); fn(i); g.restore(); } }
function lobed(g, r, n, k, col, stroke, lw = 4) { g.beginPath(); for (let i = 0; i <= 360; i++) { const t = (i / 360) * TAU, rr = r * (1 + k * Math.cos(t * n)); g.lineTo(M + Math.cos(t) * rr, M + Math.sin(t) * rr); } g.closePath(); if (col) { g.fillStyle = col; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } }
function wave(g, r, amp, n, col, lw) { g.beginPath(); for (let i = 0; i <= 720; i++) { const t = (i / 720) * TAU, rr = r + amp * Math.sin(t * n); g.lineTo(M + Math.cos(t) * rr, M + Math.sin(t) * rr); } g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
function diamond(g, x, y, w, h, col) { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.closePath(); g.fillStyle = col; g.fill(); }

let GRAIN = null;
function grain() {
  if (GRAIN) return GRAIN;
  const c = new OffscreenCanvas(256, 256), g = c.getContext('2d'), R = rng('hufgrain');
  for (const [col, n] of [['rgba(0,0,0,0.12)', 260], ['rgba(255,240,220,0.08)', 260]]) {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < n; i++) g.rect(R() * 256, R() * 256, 2 + R() * 3, 2);
    g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); for (let y = 0; y < 256; y += 4) g.rect(0, y, 256, 1.5); g.fill();
  return (GRAIN = c);
}
function age(g, R, k = 1) {
  for (let i = 0; i < 18; i++) {
    const x = R() * S, y = R() * S, r = 80 + R() * 220, gr = g.createRadialGradient(x, y, 0, x, y, r), c = R() < 0.55 ? '25,15,6' : '230,205,160';
    gr.addColorStop(0, `rgba(${c},${(0.06 + R() * 0.12) * k})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // abrash
  for (let y = 0; y < S; y += 6 + R() * 26) { g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R() * 0.07 * k})` : `rgba(255,235,200,${R() * 0.05 * k})`; g.fillRect(0, y, S, 3 + R() * 24); }
  g.fillStyle = g.createPattern(grain(), 'repeat'); g.fillRect(0, 0, S, S);
}

/** Great central rug: sunflower medallion in a field of vines. */
function rugSun(g) {
  const R = rng('hufsun'), bg = '#7e6232', dk = '#3c3128', cr = '#ab9874', ol = '#5a5636', ru = '#74492e', gd = '#9a7c40';
  g.fillStyle = dk; g.fillRect(0, 0, S, S);
  ring(g, 500, 8, gd); ring(g, 488, 4, cr);
  // outer border
  ring(g, 448, 70, dk); wave(g, 448, 16, 24, ol, 5);
  around(g, 48, 448, (i) => { g.translate(i % 2 ? 14 : -14, 0); rose(g, 0, 0, 15, 8, i % 2 ? gd : ru, cr, dk); });
  around(g, 48, 448, (i) => { leaf(g, 0, 0, 20, 8, i % 2 ? 2.4 : 0.7, ol); }, 0.5);
  ring(g, 410, 6, cr); ring(g, 400, 12, ru); around(g, 160, 400, () => circ(g, 0, 0, 3, cr));
  circ(g, M, M, 392, bg);
  // field of scrolling vines
  g.save(); circ(g, M, M, 390); g.clip();
  for (let j = 0; j < 4; j++) {
    const r = 232 + j * 44, n = 14 + j * 3;
    wave(g, r, 13, n, ol, 4);
    around(g, n, r, (i) => { rose(g, 13, 0, 15, 8, j % 2 ? ru : dk, cr, ru); leaf(g, 0, 18, 20, 8, 1.2, ol); leaf(g, 0, -18, 20, 8, -1.2, ol); }, 0.25);
    around(g, n, r, () => { circ(g, -13, 0, 6, cr); circ(g, -13, 0, 3, ru); leaf(g, -4, 10, 16, 6, 2.2, ol); leaf(g, -4, -10, 16, 6, -2.2, ol); }, 0.75);
  }
  g.restore();
  // medallion
  lobed(g, 196, 16, 0.06, cr); lobed(g, 186, 16, 0.06, dk);
  around(g, 16, 150, () => rose(g, 0, 0, 16, 8, gd, ru, cr));
  around(g, 16, 165, () => diamond(g, 0, 0, 9, 6, cr), 0.5);
  circ(g, M, M, 124, gd);
  around(g, 20, 60, () => leaf(g, 0, 0, 62, 16, 0, '#b4924a'));
  around(g, 20, 60, () => leaf(g, 0, 0, 48, 12, 0, ru), 0.5);
  circ(g, M, M, 66, dk); ring(g, 66, 5, cr);
  for (let i = 0; i < 90; i++) { const a = i * 2.4, r = 6.2 * Math.sqrt(i); circ(g, M + Math.cos(a) * r, M + Math.sin(a) * r, 3.2, i % 3 ? '#6a4a2a' : gd); }
  age(g, R);
}
/** Hearth rug: honeycomb lattice. */
function rugComb(g) {
  const R = rng('hufcomb'), bg = '#6a4a2e', dk = '#362c24', cr = '#a89470', gd = '#96783a', ol = '#58563a';
  g.fillStyle = dk; g.fillRect(0, 0, S, S);
  ring(g, 498, 10, gd);
  around(g, 72, 462, (i) => { diamond(g, 0, 0, 24, 17, i % 2 ? gd : bg); diamond(g, 0, 0, 10, 7, i % 2 ? dk : cr); });
  ring(g, 430, 8, cr); ring(g, 418, 10, ol);
  circ(g, M, M, 412, bg);
  g.save(); circ(g, M, M, 410); g.clip();
  const h = 46, hex = (x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const x = M + i * h * 1.5, y = M + (j + (i & 1) * 0.5) * h * 1.732;
    hex(x, y, h - 5); g.fillStyle = (i + j * 2 + 30) % 3 === 0 ? '#7c5630' : '#664428'; g.fill(); g.strokeStyle = '#86693a'; g.lineWidth = 4; g.stroke();
    if ((i * 7 + j * 3 + 60) % 4 === 0) rose(g, x, y, 22, 6, cr, dk); else rose(g, x, y, 15, 6, dk, gd);
  }
  g.restore();
  lobed(g, 150, 12, 0.08, gd); lobed(g, 138, 12, 0.08, dk);
  around(g, 12, 100, () => leaf(g, -30, 0, 60, 18, 0, gd));
  rose(g, M, M, 60, 10, cr, bg, gd);
  age(g, R, 1.2);
}
/** Kilim for the study corner, painted for a 4:3 rug. */
function kilim(g) {
  const R = rng('hufkilim'), pal = ['#3a2f26', '#9a7834', '#b5a27c', '#7a4a2c', '#5c5a38'];
  g.save(); g.scale(1, 4 / 3); const W = S, H = 768;
  g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
  const fr = (i, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(i, i, W - 2 * i, H - 2 * i); };
  fr(14, 8, pal[1]); fr(30, 6, pal[2]); fr(96, 8, pal[1]); fr(110, 5, pal[2]);
  const edge = (x0, y0, x1, y1) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 44); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; diamond(g, x, y, 18, 18, i % 2 ? pal[3] : pal[4]); diamond(g, x, y, 7, 7, pal[2]); } };
  edge(63, 63, W - 63, 63); edge(63, H - 63, W - 63, H - 63); edge(63, 63, 63, H - 63); edge(W - 63, 63, W - 63, H - 63);
  g.fillStyle = '#8a6a30'; g.fillRect(116, 116, W - 232, H - 232);
  g.save(); g.beginPath(); g.rect(116, 116, W - 232, H - 232); g.clip();
  const step = (x, y, r, c) => { for (let i = -6; i <= 6; i++) { const w = (r * (7 - Math.abs(i))) / 7; g.fillStyle = c; g.fillRect(x - w, y + (i * r) / 7 - r / 14, w * 2, r / 7 + 1); } };
  for (let i = -1; i <= 1; i++) { const x = W / 2 + i * 260; step(x, H / 2, 150, pal[0]); step(x, H / 2, 118, pal[2]); step(x, H / 2, 96, pal[3]); step(x, H / 2, 56, pal[0]); step(x, H / 2, 28, pal[1]); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = W / 2 + (i - 1.5) * 260; step(x, H / 2 + s * 250, 110, pal[4]); step(x, H / 2 + s * 250, 70, pal[0]); step(x, H / 2 + s * 250, 34, pal[2]); }
  g.restore(); g.restore();
  age(g, R, 1.2);
}
/** Millefleur tapestry with two badgers beneath a tree. */
function tapestry(g) {
  const R = rng('huftap'), dk = '#3a3226', gd = '#c09a44', cr = '#d4c29a', ol = '#56643a', ol2 = '#7a8048';
  g.save(); g.scale(1, 4 / 3); const W = S, H = 768;
  g.fillStyle = dk; g.fillRect(0, 0, W, H);
  const fr = (i, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(i, i, W - 2 * i, H - 2 * i); };
  fr(10, 8, gd); fr(70, 8, gd);
  const edge = (x0, y0, x1, y1) => { g.strokeStyle = ol2; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 50), a = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; leaf(g, x, y, 26, 10, a + 0.7, ol2); leaf(g, x, y, 26, 10, a - 0.7, ol2); rose(g, x, y, 15, 8, i % 2 ? gd : '#9a5a30', cr); } };
  edge(40, 40, W - 40, 40); edge(40, H - 40, W - 40, H - 40); edge(40, 40, 40, H - 40); edge(W - 40, 40, W - 40, H - 40);
  g.save(); g.beginPath(); g.rect(76, 76, W - 152, H - 152); g.clip();
  const gr = g.createLinearGradient(0, 76, 0, H - 76); gr.addColorStop(0, '#a88a50'); gr.addColorStop(0.6, '#8e7444'); gr.addColorStop(1, '#5e5a36'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // sun
  for (let i = 0; i < 24; i++) leaf(g, W / 2, 300, i % 2 ? 260 : 330, 18, (i / 24) * TAU, 'rgba(230,200,120,0.3)');
  circ(g, W / 2, 300, 150, '#c8a458');
  // hill
  path(g, [[60, 560], [300, 500], [512, 520], [760, 495], [980, 560], [980, 720, 1], [60, 720, 1]]); g.fillStyle = '#56603a'; g.fill();
  // tree
  g.fillStyle = '#5e4430'; limb(g, [[512, 560, 70], [505, 440, 44], [515, 330, 34], [512, 250, 16]]); g.fill();
  for (const s of [-1, 1]) { limb(g, [[510, 380, 22], [512 + s * 80, 320, 14], [512 + s * 150, 250, 6]]); g.fill(); limb(g, [[512, 540, 30], [512 + s * 50, 565, 16], [512 + s * 90, 575, 4]]); g.fill(); }
  for (let i = 0; i < 260; i++) { const a = R() * TAU, r = Math.sqrt(R()); const x = W / 2 + Math.cos(a) * r * 230, y = 240 + Math.sin(a) * r * 120; leaf(g, x, y, 34, 14, R() * TAU, [ol, ol2, '#3c4a2a', '#7c7c44'][i % 4]); }
  for (let i = 0; i < 26; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.9; circ(g, W / 2 + Math.cos(a) * r * 220, 240 + Math.sin(a) * r * 110, 10, '#c89a30'); }
  // flowers
  for (let i = 0; i < 150; i++) { const x = 80 + R() * (W - 160), y = 90 + R() * (H - 180); if (Math.hypot(x - W / 2, (y - 250) * 1.6) < 260 || Math.abs(x - W / 2) < 40) continue; g.strokeStyle = ol2; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 26); g.stroke(); leaf(g, x + 2, y + 20, 16, 6, -0.5, ol2); leaf(g, x + 2, y + 22, 16, 6, 3.6, ol2); rose(g, x, y, 10, 6, [cr, '#8a4a2c', '#e0c070'][i % 3], dk); }
  const bc = ['#3a342e', '#16120e', '#5a5248', '#e4d8bc'];
  badger(g, 290, 545, 370, true, bc); badger(g, 734, 545, 370, false, bc);
  g.restore(); g.restore();
  age(g, R, 0.8);
}

// name: [painter, kind, fallback, size]
const ART = { sun: [rugSun, 3, 'art_rug_braid', 5], comb: [rugComb, 3, 'art_rug_braid', 4], kilim: [kilim, 3, 'art_rug_warm', 3.5], tap: [tapestry, 0, 'art_crest_hufflepuff', 2.5] };

export function bakeHuf(name) {
  const g = new OffscreenCanvas(S, S).getContext('2d', { alpha: false });
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.save(); ART[name][0](g); g.restore();
  return g.getImageData(0, 0, S, S).data;
}
const job = () => ['huf', import.meta.url, 'bakeHuf', bakeHuf, Object.keys(ART).map((n) => [n])];
export const prewarmHufArt = () => { if (typeof OffscreenCanvas !== 'undefined') startPaint(...job()); };

export async function createArt(W, room) {
  const ctx = W.ctx, sh = W.mats.shader;
  const fb = { live: false, kit: room.f, mat: (n) => ART[n][2] };
  if (!ctx.gpu || !sh?.makeBindGroup || typeof OffscreenCanvas === 'undefined') return fb;
  try {
    const names = Object.keys(ART);
    const fill = async (w) => { (await takePaint(...job())).forEach((d, i) => w.put(i, d)); GRAIN = null; };
    const arr = W.mats.store.create('halls.huf.art', S, names.length, { refill: fill });
    try { await fill(arr); } catch (e) { arr.abort(); throw e; }
    arr.finish();
    names.forEach((name, i) => {
      const [, kind, , size] = ART[name];
      const id = 'art_huf_' + name; // 'art_' prefix lets the shared rug helpers map 0..1
      // uploaded as sRGB and decoded as gamma 2, so pull the level down a little
      if (!W.mats.ids.has(id)) W.mats.variant(id, kind === 3 ? 'art_rug_warm' : 'art_tap_red', { color: [0.78, 0.78, 0.78], params: [i, 1 / size, 3, kind], params2: [0, 0, 0, 0] });
    });
    room.kitCfg.hufart = { tier: 1, shadow: false, opts: { bindGroup: arr.bind(sh) } };
    return { live: true, kit: room.kit('hufart'), mat: (nm) => 'art_huf_' + nm };
  } catch (e) { console.warn('[halls] huf art failed', e); return fb; }
}
