// Painted art for the Transfiguration classroom and the Deputy Head's study.
import { rng, TAU, PI, SERIF, HAND, SCRIPTF, canvas, rgba, noiseTile, noiseCanvas, overlay, parchment, scribble, text, poly, circle, smoothPath, arcPts } from './paint.js';

const S = 1024;

// ------------------------------------------------------------------ tartan
function tartan(g, sett, pal, seed) {
  // sett: [[key, threads], ...] half sett, mirrored
  const half = []; for (const [k, n] of sett) for (let i = 0; i < n; i++) half.push(k);
  const full = [...half, ...half.slice().reverse()];
  const N = full.length, im = g.createImageData(S, S), d = im.data, R = rng(seed);
  const jit = Float32Array.from({ length: 512 }, () => 0.9 + R() * 0.2);
  const nz = noiseTile(256, 4, seed, 3);
  const idx = Int32Array.from({ length: S }, (_, i) => Math.floor((i / S) * N));
  const cols = full.map((k) => pal[k]);
  for (let y = 0; y < S; y++) {
    const wy = cols[idx[y]], ty = y >> 2;
    for (let x = 0; x < S; x++) {
      const wx = cols[idx[x]], tx = x >> 2;
      const over = ((tx + ty) & 3) < 2; // 2/2 twill
      const a = over ? wx : wy, b = over ? wy : wx;
      const k = (over ? jit[tx & 511] : jit[(ty + 97) & 511]) * (0.9 + 0.2 * nz[((y >> 2) << 8) + (x >> 2)]) * (((x + y) & 3) === 0 ? 0.93 : 1.02);
      const o = (y * S + x) * 4;
      d[o] = (a[0] * 0.72 + b[0] * 0.28) * k; d[o + 1] = (a[1] * 0.72 + b[1] * 0.28) * k; d[o + 2] = (a[2] * 0.72 + b[2] * 0.28) * k; d[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
}
const PAL = { R: [112, 32, 28], r: [84, 26, 24], G: [32, 58, 42], g: [26, 44, 34], B: [30, 36, 56], K: [22, 21, 22], Y: [150, 122, 62], W: [160, 152, 136], A: [96, 94, 90], a: [58, 58, 60], O: [130, 84, 40] };

// ------------------------------------------------------------------ line drawings of lesson subjects, in a unit box (y down, centred)
const SUBJ = {
  mouse: (p) => {
    p([[-0.45, 0.2], [-0.4, -0.05], [-0.15, -0.22], [0.15, -0.18], [0.35, -0.05], [0.5, 0.1], [0.35, 0.18], [0.1, 0.22], [-0.3, 0.24], [-0.45, 0.2]]);
    p.c(0.14, -0.24, 0.11); p.d(0.3, -0.02); p([[-0.45, 0.2], [-0.65, 0.25], [-0.8, 0.12], [-0.85, -0.05], [-0.75, -0.12]]);
    p.l(0.45, 0.08, 0.65, 0.02); p.l(0.45, 0.11, 0.66, 0.14); p.l(0.15, 0.22, 0.2, 0.3); p.l(-0.2, 0.24, -0.15, 0.31);
  },
  goblet: (p) => {
    p([[-0.28, -0.45], [-0.27, -0.2], [-0.15, -0.02], [0, 0.03], [0.15, -0.02], [0.27, -0.2], [0.28, -0.45]]);
    p.e(0, -0.45, 0.28, 0.06); p.l(-0.03, 0.03, -0.03, 0.36); p.l(0.03, 0.03, 0.03, 0.36); p.c(0, 0.16, 0.06);
    p([[-0.03, 0.36], [-0.22, 0.45], [0.22, 0.45], [0.03, 0.36]]); p([[-0.27, -0.3], [0, -0.25], [0.27, -0.3]]);
  },
  snuffbox: (p) => {
    p.l(-0.4, -0.1, 0.25, -0.1); p.l(0.25, -0.1, 0.25, 0.3); p.l(0.25, 0.3, -0.4, 0.3); p.l(-0.4, 0.3, -0.4, -0.1);
    p.L([[-0.4, -0.1], [-0.22, -0.3], [0.43, -0.3], [0.25, -0.1]]); p.L([[0.43, -0.3], [0.43, 0.1], [0.25, 0.3]]);
    p.L([[-0.4, 0.02], [0.25, 0.02], [0.43, -0.18]]); p.e(0.02, -0.2, 0.14, 0.05);
  },
  tortoise: (p) => {
    p([[-0.4, 0.15], [-0.35, -0.1], [-0.15, -0.28], [0.12, -0.28], [0.32, -0.1], [0.38, 0.15]]); p.l(-0.45, 0.15, 0.43, 0.15); p.l(-0.38, 0.22, 0.36, 0.22);
    p([[0.38, 0.1], [0.5, 0.0], [0.62, -0.05], [0.7, 0.03], [0.62, 0.12], [0.5, 0.14], [0.38, 0.2]]); p.d(0.62, 0.02);
    p.L([[-0.3, 0.22], [-0.32, 0.38], [-0.18, 0.38], [-0.17, 0.22]]); p.L([[0.15, 0.22], [0.17, 0.38], [0.31, 0.38], [0.28, 0.22]]);
    p.L([[-0.12, -0.12], [0.1, -0.12], [0.18, 0.0], [0.1, 0.1], [-0.12, 0.1], [-0.2, 0.0], [-0.12, -0.12]]);
    p.l(-0.12, -0.12, -0.18, -0.26); p.l(0.1, -0.12, 0.15, -0.26); p.l(-0.2, 0, -0.38, 0.02); p.l(0.18, 0, 0.36, 0.02);
  },
  teapot: (p) => {
    p.e(0, 0.08, 0.34, 0.28); p([[-0.16, -0.17], [-0.08, -0.26], [0.08, -0.26], [0.16, -0.17]]); p.c(0, -0.31, 0.05);
    p([[0.3, 0.15], [0.45, 0.05], [0.52, -0.15], [0.62, -0.2]]); p([[0.33, -0.02], [0.42, -0.06], [0.5, -0.2], [0.62, -0.2]]);
    p([[-0.3, -0.08], [-0.5, -0.1], [-0.52, 0.12], [-0.3, 0.22]]); p.l(-0.2, 0.36, 0.2, 0.36); p([[-0.34, 0.06], [0, 0.13], [0.34, 0.06]]);
  },
  match: (p) => { p.L([[-0.45, 0.03], [0.3, 0.03]]); p.l(-0.45, -0.03, 0.3, -0.03); p.l(-0.45, -0.03, -0.45, 0.03); p.e(0.38, 0, 0.1, 0.07); },
  needle: (p) => { p.L([[-0.45, -0.02], [0.5, 0], [-0.45, 0.02], [-0.45, -0.02]]); p.e(-0.36, 0, 0.05, 0.012); p([[-0.36, 0], [-0.5, -0.2], [-0.3, -0.3], [-0.1, -0.15], [0.1, -0.28]]); },
  beetle: (p) => {
    p.e(0, 0.08, 0.25, 0.33); p.l(0, -0.2, 0, 0.41); p([[-0.2, -0.12], [0, -0.18], [0.2, -0.12]]); p([[-0.14, -0.22], [-0.1, -0.36], [0.1, -0.36], [0.14, -0.22]]);
    for (const s of [-1, 1]) { p.L([[s * 0.22, -0.05], [s * 0.4, -0.15], [s * 0.45, -0.3]]); p.L([[s * 0.25, 0.1], [s * 0.45, 0.12], [s * 0.5, 0.25]]); p.L([[s * 0.2, 0.28], [s * 0.38, 0.38], [s * 0.4, 0.5]]); p([[s * 0.06, -0.36], [s * 0.12, -0.48], [s * 0.22, -0.5]]); }
  },
  button: (p) => { p.c(0, 0, 0.36); p.c(0, 0, 0.27); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.c(a * 0.08, b * 0.08, 0.04); },
  hedgehog: (p) => {
    const pts = []; for (let i = 0; i <= 22; i++) { const a = PI * (1.05 + (i / 22) * 0.85), r = i % 2 ? 0.36 : 0.46; pts.push([Math.cos(a) * r - 0.05, Math.sin(a) * r * 0.85 + 0.15]); } p.L(pts);
    p([[0.3, 0.0], [0.45, 0.1], [0.58, 0.2], [0.4, 0.25], [-0.4, 0.25], [-0.45, 0.12]]); p.d(0.4, 0.13); p.d(0.58, 0.2); p.l(-0.2, 0.25, -0.2, 0.33); p.l(0.2, 0.25, 0.22, 0.33);
  },
  pincushion: (p) => {
    p([[-0.38, 0.25], [-0.4, 0.0], [-0.2, -0.18], [0.2, -0.18], [0.4, 0.0], [0.38, 0.25], [-0.38, 0.25]]); p([[-0.1, -0.19], [-0.18, 0.05], [-0.15, 0.25]]); p([[0.1, -0.19], [0.18, 0.05], [0.15, 0.25]]);
    for (const [x, a] of [[-0.25, -0.5], [-0.05, -0.1], [0.15, 0.3], [0.28, 0.7]]) { const y = -0.15 + Math.abs(x) * 0.3, X = x + Math.sin(a) * 0.28, Y = y - Math.cos(a) * 0.28; p.l(x, y, X, Y); p.c(X, Y, 0.035); }
  },
  owl: (p) => {
    p([[0, 0.45], [-0.25, 0.3], [-0.28, 0], [-0.22, -0.2], [-0.26, -0.45], [-0.1, -0.36], [0.1, -0.36], [0.26, -0.45], [0.22, -0.2], [0.28, 0], [0.25, 0.3], [0, 0.45]]);
    p.c(-0.1, -0.2, 0.08); p.c(0.1, -0.2, 0.08); p.d(-0.1, -0.2); p.d(0.1, -0.2); p.L([[-0.03, -0.12], [0, -0.04], [0.03, -0.12]]);
    p([[-0.25, 0], [-0.14, 0.15], [-0.12, 0.38]]); p([[0.25, 0], [0.14, 0.15], [0.12, 0.38]]);
    for (let i = 0; i < 3; i++) p.L([[-0.05, 0.08 + i * 0.09], [0, 0.12 + i * 0.09], [0.05, 0.08 + i * 0.09]]);
  },
  glasses: (p) => { for (const s of [-1, 1]) { p.L([[s * 0.1, -0.2], [s * 0.32, -0.2], [s * 0.4, 0.25], [s * 0.04, 0.25], [s * 0.1, -0.2]]); p.e(s * 0.22, 0.25, 0.18, 0.05); p.e(s * 0.21, -0.22, 0.1, 0.03); } p.l(-0.1, -0.05, 0.1, -0.05); p.l(0, -0.2, 0, 0.1); p.l(0.4, 0.1, 0.55, 0.1); p.l(0.55, 0.1, 0.55, 0.55); },
  cat: (p) => {
    p([[-0.2, 0.45], [-0.3, 0.2], [-0.18, -0.1], [-0.14, -0.2], [-0.2, -0.3], [-0.16, -0.5], [-0.06, -0.4], [0.06, -0.4], [0.16, -0.5], [0.2, -0.3], [0.14, -0.2], [0.16, -0.05], [0.2, 0.25], [0.18, 0.45], [-0.2, 0.45]]);
    p([[-0.25, 0.42], [-0.5, 0.42], [-0.55, 0.25], [-0.45, 0.18]]); p.d(-0.07, -0.3); p.d(0.07, -0.3); p.l(0.02, 0.1, 0.02, 0.45); p.l(0.1, 0.1, 0.1, 0.45);
    p.l(-0.12, -0.25, -0.3, -0.27); p.l(0.12, -0.25, 0.3, -0.27);
  },
  rabbit: (p) => {
    p([[-0.35, 0.35], [-0.38, 0.1], [-0.2, -0.08], [0.05, -0.08], [0.12, -0.25], [0.3, -0.28], [0.42, -0.15], [0.3, -0.03], [0.22, 0.05], [0.25, 0.35], [-0.35, 0.35]]);
    p([[0.15, -0.26], [0.05, -0.55], [0.12, -0.6], [0.22, -0.28]]); p([[0.22, -0.28], [0.25, -0.58], [0.32, -0.56], [0.29, -0.28]]); p.c(-0.42, 0.22, 0.08); p.d(0.3, -0.17); p([[-0.2, 0.1], [-0.05, 0.2], [-0.1, 0.35]]);
  },
  slipper: (p) => { p([[-0.45, 0.15], [-0.45, -0.1], [-0.2, -0.05], [0.0, -0.2], [0.3, -0.12], [0.48, 0.05], [0.45, 0.15], [-0.45, 0.15]]); p.l(-0.45, 0.2, 0.46, 0.2); p.c(0.12, -0.22, 0.1); },
  snail: (p) => { p.c(-0.05, -0.02, 0.28); const s = []; for (let i = 0; i < 40; i++) { const a = i * 0.35, r = 0.26 * (1 - i / 42); s.push([-0.05 + Math.cos(a) * r, -0.02 + Math.sin(a) * r]); } p.L(s); p([[-0.45, 0.28], [0.4, 0.28], [0.5, 0.05], [0.42, -0.02], [0.25, 0.15]]); p.l(0.45, 0, 0.55, -0.2); p.l(0.42, 0, 0.42, -0.22); },
  bird: (p) => { p([[-0.5, 0.15], [-0.2, 0.0], [0.0, -0.12], [0.15, -0.3], [0.3, -0.28], [0.36, -0.18], [0.3, 0.05], [0.1, 0.2], [-0.2, 0.15], [-0.5, 0.25], [-0.5, 0.15]]); p.L([[0.35, -0.22], [0.48, -0.18], [0.35, -0.14]]); p.d(0.25, -0.2); p([[0.15, -0.05], [-0.1, 0.0], [-0.3, 0.12], [0.05, 0.1], [0.15, -0.05]]); p.l(0.05, 0.2, 0.05, 0.35); p.l(-0.05, 0.18, -0.07, 0.35); },
};

function pen(g, x, y, s, R, wob = 0.006, fill = null) {
  const T = ([u, v]) => [x + u * s, y + v * s];
  const st = (pts, close) => { const q = pts.map(([u, v]) => T([u + (R() - 0.5) * wob, v + (R() - 0.5) * wob])); poly(g, q, close); if (fill && close) { g.fillStyle = fill; g.fill(); } g.stroke(); };
  const p = (pts) => { const closed = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]; st(smoothPath(closed ? pts.slice(0, -1) : pts, 6, closed), closed); };
  p.L = (pts) => { const closed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]; st(pts, closed); };
  p.l = (a, b, c, d) => st([[a, b], [(a + c) / 2, (b + d) / 2], [c, d]]);
  p.c = (u, v, r) => st(arcPts(u, v, r, 0, TAU, 28), true);
  p.e = (u, v, a, b) => st(arcPts(u, v, a, 0, TAU, 28, b), true);
  p.d = (u, v) => { const [X, Y] = T([u, v]); g.save(); g.fillStyle = g.strokeStyle; circle(g, X, Y, Math.max(2, s * 0.018)); g.fill(); g.restore(); };
  return p;
}
const subj = (g, name, x, y, s, R, fill) => SUBJ[name](pen(g, x, y, s, R, 0.005, fill));

// ------------------------------------------------------------------ chalkboards (drawn at 2048 x 1024, squeezed into the layer)
function board(g, seed, fn) {
  const W = 2048, H = 1024, R = rng(seed);
  g.save(); g.scale(0.5, 1);
  g.fillStyle = '#1c2421'; g.fillRect(0, 0, W, H);
  overlay(g, W, H, noiseCanvas(seed, 5, 5, 256, [150, 160, 155]), 0.13, 'source-over');
  // eraser sweeps
  g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = `rgba(170,180,175,${0.015 + R() * 0.025})`; g.lineWidth = 60 + R() * 80;
    const x = R() * W, y = R() * H; g.beginPath(); g.arc(x, y + 200, 200 + R() * 250, -2.6 + R(), -1.2 + R()); g.stroke();
  }
  // ghost of an earlier lesson
  g.strokeStyle = 'rgba(200,205,200,0.05)'; g.lineWidth = 5;
  circle(g, 500 + R() * 1000, 500, 300); g.stroke(); scribble(g, R, 900, 200, 1800, 700, 60, 'rgba(200,205,200,0.05)', { w: 5 });
  const [cc, c] = canvas(S, S); c.scale(0.5, 1);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const chalk = (col = '235,235,225', a = 0.85, w = 4.5) => { c.strokeStyle = `rgba(${col},${a})`; c.fillStyle = `rgba(${col},${a})`; c.lineWidth = w; };
  chalk();
  const api = {
    c, R, chalk,
    title(s, x = W / 2, y = 105) { text(c, s, x, y, 74, { font: HAND, align: 'center', col: 'rgba(240,240,230,0.9)', max: W - 200 }); chalk('235,235,225', 0.6, 4); c.beginPath(); c.moveTo(x - 520, y + 28); c.quadraticCurveTo(x, y + 40, x + 520, y + 24); c.stroke(); },
    say(s, x, y, size = 40, o = {}) { text(c, s, x, y, size, { font: HAND, col: o.col || 'rgba(232,232,222,0.82)', align: o.align, rot: o.rot, max: o.max }); },
    subj(n, x, y, s, col) { chalk(col, 0.88, 5); subj(c, n, x, y, s, R); chalk(col, 0.3, 3); subj(c, n, x + 2, y + 1, s * 1.01, R); },
    arrow(x0, y0, x1, y1, bend = -40, col = '235,200,120') {
      chalk(col, 0.85, 5); const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + bend;
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
      const a = Math.atan2(y1 - my, x1 - mx); poly(c, [[x1 - Math.cos(a - 0.45) * 34, y1 - Math.sin(a - 0.45) * 34], [x1, y1], [x1 - Math.cos(a + 0.45) * 34, y1 - Math.sin(a + 0.45) * 34]]); c.stroke();
    },
    wand(x, y, s, k = 0) { // wand movement diagram
      chalk('150,200,230', 0.85, 5);
      const P = [[[0, 0.3], [0.3, -0.3], [0.5, 0.2], [0.8, -0.2], [1, 0.1]], [[0, 0], [0.4, -0.35], [0.6, 0], [0.4, 0.3], [0.2, 0], [1, -0.1]], [[0, 0.2], [0.25, -0.25], [0.5, 0.25], [0.75, -0.25], [1, 0]]][k % 3].map(([u, v]) => [x + u * s, y + v * s]);
      const q = smoothPath(P, 10); c.setLineDash([16, 12]); poly(c, q); c.stroke(); c.setLineDash([]);
      const a = q[q.length - 1], b = q[q.length - 4], an = Math.atan2(a[1] - b[1], a[0] - b[0]);
      poly(c, [[a[0] - Math.cos(an - 0.5) * 26, a[1] - Math.sin(an - 0.5) * 26], a, [a[0] - Math.cos(an + 0.5) * 26, a[1] - Math.sin(an + 0.5) * 26]]); c.stroke();
      circle(c, q[0][0], q[0][1], 9); c.fill();
    },
  };
  fn(api);
  // chalk grain
  c.globalCompositeOperation = 'destination-out';
  c.globalAlpha = 0.55; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) c.drawImage(noiseCanvas(77, 64, 2, 256, [0, 0, 0], 3), i * 256, j * 256);
  g.drawImage(cc, 0, 0);
  // dust along the bottom
  const gr = g.createLinearGradient(0, H - 90, 0, H); gr.addColorStop(0, 'rgba(200,200,190,0)'); gr.addColorStop(1, 'rgba(200,200,190,0.16)'); g.fillStyle = gr; g.fillRect(0, H - 90, W, 90);
  g.restore();
}

const YEL = '235,205,130', RED = '225,140,125', BLU = '150,200,230';
const boards = {
  board_a: (g) => board(g, 101, (B) => {
    const { c, R } = B;
    B.title('The Transfiguration Formula');
    B.say('t = (w × c)(v × a) / Z', 110, 270, 76, { col: `rgba(${YEL},0.9)` });
    ['w  —  bodyweight', 'c  —  concentration', 'v  —  wand power', 'a  —  viciousness', 'Z  —  the unknown factor'].forEach((s, i) => B.say(s, 130, 370 + i * 62, 42));
    scribble(c, R, 120, 680, 860, 960, 52, 'rgba(230,230,220,0.6)', { w: 3.5 });
    // transformation circle
    const cx = 1480, cy = 590;
    B.chalk('235,235,225', 0.7, 4); circle(c, cx, cy, 330); c.stroke(); circle(c, cx, cy, 300); c.stroke();
    for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; poly(c, [[cx + Math.cos(a) * 300, cy + Math.sin(a) * 300], [cx + Math.cos(a) * (i % 3 ? 315 : 330), cy + Math.sin(a) * (i % 3 ? 315 : 330)]]); c.stroke(); }
    const tri = [0, 1, 2].map((i) => [cx + Math.cos(-PI / 2 + (i * TAU) / 3) * 300, cy + Math.sin(-PI / 2 + (i * TAU) / 3) * 300]);
    B.chalk(YEL, 0.7, 4); poly(c, tri, true); c.stroke(); c.strokeRect(cx - 150, cy - 150, 300, 300);
    B.chalk('235,235,225', 0.5, 3); circle(c, cx, cy, 150); c.stroke();
    B.subj('cat', cx, cy + 10, 230);
    B.subj('goblet', cx - 400, cy + 250, 150); B.subj('owl', cx + 410, cy + 240, 160);
    B.say('w', cx + 20, cy - 340, 44, { col: `rgba(${YEL},0.9)` }); B.say('v', tri[1][0] + 30, tri[1][1] + 10, 44, { col: `rgba(${YEL},0.9)` }); B.say('a', tri[2][0] - 60, tri[2][1] + 10, 44, { col: `rgba(${YEL},0.9)` });
  }),
  board_b: (g) => board(g, 102, (B) => {
    const { c, R } = B;
    B.title('Cross-Species Switches');
    const rows = [['mouse', 'snuffbox', 'Vera Verto'], ['tortoise', 'teapot', 'mind the spout'], ['hedgehog', 'pincushion', 'no quills, please']];
    rows.forEach(([a, b, s], i) => {
      const y = 290 + i * 270;
      B.subj(a, 330, y, 250); B.arrow(560, y, 800, y, -50); B.subj(b, 1010, y, 230);
      B.say(s, 680, y + 80, 32, { align: 'center', col: `rgba(${YEL},0.85)` });
      B.wand(1280, y, 300, i);
      scribble(c, R, 1640, y - 80, 1960, y + 90, 44, 'rgba(230,230,220,0.6)', { w: 3.2 });
    });
  }),
  board_c: (g) => board(g, 103, (B) => {
    const { c, R } = B;
    B.title("Gamp's Law of Elemental Transfiguration");
    B.say('The Five Principal Exceptions', 110, 230, 50, { col: `rgba(${YEL},0.9)` });
    ['I.    Food cannot be created from nothing', 'II.   ...', 'III.', 'IV.', 'V.'].forEach((s, i) => { B.say(s, 130, 320 + i * 90, 40); if (i) scribble(c, R, 240, 280 + i * 90, 900, 360 + i * 90, 50, 'rgba(230,230,220,0.65)', { w: 3.5, indent: false }); });
    B.say('Homework: two rolls of parchment by Thursday', 120, 880, 40, { col: `rgba(${RED},0.9)` });
    B.chalk(RED, 0.7, 4); poly(c, [[120, 905], [1000, 898]]); c.stroke();
    // four branches
    const cx = 1520, cy = 590;
    B.chalk('235,235,225', 0.75, 4); circle(c, cx, cy, 110); c.stroke();
    B.say('Four', cx, cy - 8, 40, { align: 'center' }); B.say('Branches', cx, cy + 40, 36, { align: 'center' });
    [['Transformation', -1, -1, 'beetle'], ['Vanishment', 1, -1, 'snail'], ['Conjuration', -1, 1, 'bird'], ['Untransfiguration', 1, 1, 'goblet']].forEach(([s, i, j, n]) => {
      const x = cx + i * 270, y = cy + j * 210;
      B.arrow(cx + i * 85, cy + j * 75, x - i * 110, y - j * 70, 0);
      B.subj(n, x, y - 20, 170); B.say(s, x, y + 120, 36, { align: 'center', col: `rgba(${BLU},0.9)` });
    });
  }),
  board_d: (g) => board(g, 104, (B) => {
    const { c, R } = B;
    B.title('First Year: Match into Needle');
    B.subj('match', 420, 330, 480); B.arrow(760, 330, 1180, 330, -70); B.subj('needle', 1560, 340, 520);
    B.say('one firm, decisive wave', 970, 430, 38, { align: 'center', col: `rgba(${YEL},0.9)` });
    B.wand(200, 640, 520, 2);
    B.say('Do NOT wiggle.', 250, 860, 48, { col: `rgba(${RED},0.9)` });
    B.subj('beetle', 1080, 720, 260); B.arrow(1240, 720, 1420, 720, -30); B.subj('button', 1580, 720, 240);
    scribble(c, R, 1760, 560, 1990, 940, 46, 'rgba(230,230,220,0.6)', { w: 3.2 });
  }),
};

// ------------------------------------------------------------------ parchment charts
const INK = 'rgba(48,30,18,0.9)', RINK = 'rgba(130,30,20,0.9)';
function chartFrame(g, R, title) {
  parchment(g, S, S, R);
  g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(40, 40, S - 80, S - 80); g.lineWidth = 2; g.strokeRect(54, 54, S - 108, S - 108);
  for (const [x, y] of [[54, 54], [S - 54, 54], [54, S - 54], [S - 54, S - 54]]) { g.fillStyle = RINK; poly(g, [[x, y - 16], [x + 16, y], [x, y + 16], [x - 16, y]], true); g.fill(); }
  text(g, title, S / 2, 130, 54, { style: 'italic', weight: 'bold', align: 'center', col: RINK, max: 860 });
  g.strokeStyle = INK; g.lineWidth = 2; poly(g, [[200, 155], [824, 155]]); g.stroke();
  g.lineCap = 'round'; g.lineJoin = 'round';
}
function chartA(g) {
  const R = rng(201); chartFrame(g, R, 'Tabula Transmutationum');
  const rows = [['mouse', 'goblet', 'Mus → Calix'], ['owl', 'glasses', 'Strix → Perspicillum'], ['rabbit', 'slipper', 'Cuniculus → Solea'], ['snail', 'teapot', 'Cochlea → Urceus']];
  const fills = ['rgba(120,100,80,0.45)', 'rgba(180,140,50,0.5)', 'rgba(140,100,60,0.5)', 'rgba(170,130,60,0.5)', 'rgba(150,130,110,0.5)', 'rgba(140,40,40,0.5)', 'rgba(150,110,60,0.5)', 'rgba(70,100,140,0.45)'];
  rows.forEach(([a, b, s], i) => {
    const y = 270 + i * 190;
    g.strokeStyle = INK; g.lineWidth = 3.5; subj(g, a, 230, y, 170, R, fills[i * 2]);
    g.strokeStyle = INK; subj(g, b, 560, y, 160, R, fills[i * 2 + 1]);
    g.strokeStyle = RINK; g.lineWidth = 4; poly(g, [[350, y], [450, y]]); g.stroke(); poly(g, [[430, y - 14], [452, y], [430, y + 14]]); g.stroke();
    text(g, s, 680, y - 40, 28, { style: 'italic', col: RINK, max: 270 });
    scribble(g, R, 680, y - 25, 950, y + 70, 24, 'rgba(48,30,18,0.75)');
  });
}
function chartB(g) {
  const R = rng(202); chartFrame(g, R, 'De Arte Animagorum');
  const cx = 512, cy = 540;
  g.strokeStyle = INK; g.lineWidth = 3; circle(g, cx, cy, 330); g.stroke(); circle(g, cx, cy, 180); g.stroke(); g.lineWidth = 1.5; circle(g, cx, cy, 318); g.stroke();
  const names = ['cat', 'owl', 'beetle', 'mouse', 'bird', 'tortoise'];
  names.forEach((n, i) => {
    const a = -PI / 2 + (i / 6) * TAU, x = cx + Math.cos(a) * 250, y = cy + Math.sin(a) * 250;
    g.fillStyle = 'rgba(225,205,165,1)'; circle(g, x, y, 82); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    g.strokeStyle = INK; g.lineWidth = 3; subj(g, n, x, y, 115, R, ['rgba(110,105,100,0.55)', 'rgba(150,110,70,0.55)', 'rgba(50,90,60,0.6)', 'rgba(130,110,90,0.55)', 'rgba(160,60,40,0.55)', 'rgba(100,110,50,0.55)'][i]);
    g.strokeStyle = RINK; g.setLineDash([8, 8]); poly(g, [[cx + Math.cos(a + 0.52) * 180, cy + Math.sin(a + 0.52) * 180], [cx + Math.cos(a + 0.52) * 318, cy + Math.sin(a + 0.52) * 318]]); g.stroke(); g.setLineDash([]);
  });
  // central robed figure
  g.strokeStyle = INK; g.lineWidth = 4; g.fillStyle = 'rgba(40,90,60,0.5)';
  poly(g, smoothPath([[cx, cy - 60], [cx + 50, cy - 30], [cx + 80, cy + 130], [cx - 80, cy + 130], [cx - 50, cy - 30]], 6, true), true); g.fill(); g.stroke();
  g.fillStyle = 'rgba(220,180,140,0.9)'; circle(g, cx, cy - 85, 28); g.fill(); g.stroke();
  g.fillStyle = 'rgba(30,60,40,0.8)'; poly(g, [[cx - 50, cy - 102], [cx + 50, cy - 102], [cx + 8, cy - 170]], true); g.fill(); g.stroke();
  poly(g, [[cx + 45, cy - 20], [cx + 120, cy - 70]]); g.stroke();
  for (const [x, y] of [[80, 180], [790, 180], [80, 820], [790, 820]]) scribble(g, R, x, y, x + 155, y + 130, 22, 'rgba(48,30,18,0.75)');
  text(g, 'Registrum Ministerii Magici', cx, 945, 30, { style: 'italic', align: 'center', col: RINK });
}

/** Gilded wheel of transmutation on dark green (for the great roundel). */
function wheel(g) {
  const R = rng(203), cx = 512, cy = 512, G = 'rgba(214,170,90,0.95)';
  g.fillStyle = '#16261e'; g.fillRect(0, 0, S, S); overlay(g, S, S, noiseCanvas(5, 6, 4), 0.5);
  g.strokeStyle = G; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [r, w] of [[490, 8], [470, 3], [400, 5], [250, 5], [236, 2], [120, 4]]) { g.lineWidth = w; circle(g, cx, cy, r); g.stroke(); }
  const motto = 'FORMA  MUTATUR  ✦  MATERIA  MANET  ✦  MENS  REGIT  ✦  ';
  g.font = `bold 44px ${SERIF}`; g.fillStyle = G; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...motto].forEach((ch, i) => { const a = (i / motto.length) * TAU; g.save(); g.translate(cx + Math.cos(a) * 436, cy + Math.sin(a) * 436); g.rotate(a + PI / 2); g.fillText(ch, 0, 0); g.restore(); });
  const names = ['mouse', 'goblet', 'tortoise', 'teapot', 'beetle', 'button', 'owl', 'glasses'];
  names.forEach((n, i) => {
    const a = -PI / 2 + (i / 8) * TAU, b = a + TAU / 16;
    g.lineWidth = 3; poly(g, [[cx + Math.cos(b) * 250, cy + Math.sin(b) * 250], [cx + Math.cos(b) * 400, cy + Math.sin(b) * 400]]); g.stroke();
    g.lineWidth = 4; subj(g, n, cx + Math.cos(a) * 325, cy + Math.sin(a) * 325, 105, R, 'rgba(214,170,90,0.18)');
  });
  g.lineWidth = 4;
  for (let k = 0; k < 2; k++) { poly(g, [0, 1, 2, 3].map((i) => [cx + Math.cos((i / 4) * TAU + k * PI / 4) * 236, cy + Math.sin((i / 4) * TAU + k * PI / 4) * 236]), true); g.stroke(); }
  g.fillStyle = 'rgba(214,170,90,0.8)';
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 70 : 112; poly(g, [[cx + Math.cos(a - 0.15) * 30, cy + Math.sin(a - 0.15) * 30], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a + 0.15) * 30, cy + Math.sin(a + 0.15) * 30]], true); g.fill(); }
}

// ------------------------------------------------------------------ oil paintings of the Highlands
function ridge(R, base, amp, rough = 0.5, n = 128) {
  const h = new Float32Array(n + 1); h[0] = R() - 0.5; h[n] = R() - 0.5;
  for (let s = n; s > 1; s >>= 1) for (let i = s >> 1; i < n; i += s) h[i] = (h[i - (s >> 1)] + h[i + (s >> 1)]) / 2 + (R() - 0.5) * Math.pow(s / n, 1 - rough * 0.5) * 1.6;
  return Array.from(h, (v, i) => [(i / n) * 1400 - 60, base + v * amp]);
}
function landscape(g, seed, kind) {
  const R = rng(seed), W = 1280, H = 960;
  g.save(); g.scale(S / W, S / H);
  const dusk = kind === 1;
  const sky = g.createLinearGradient(0, 0, 0, 560);
  if (dusk) { sky.addColorStop(0, '#3d4a5c'); sky.addColorStop(0.6, '#a08a6c'); sky.addColorStop(1, '#d9b27a'); } else { sky.addColorStop(0, '#56687a'); sky.addColorStop(0.65, '#a9ada6'); sky.addColorStop(1, '#d6ccb0'); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const sx = dusk ? 820 : 420;
  const sun = g.createRadialGradient(sx, 400, 10, sx, 400, 420); sun.addColorStop(0, 'rgba(255,230,170,0.8)'); sun.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = sun; g.fillRect(0, 0, W, H);
  // clouds
  for (let i = 0; i < 26; i++) {
    const x = R() * W, y = 60 + R() * 300, w = 120 + R() * 260;
    for (let k = 0; k < 14; k++) {
      const cx = x + (R() - 0.5) * w, cy = y + (R() - 0.5) * 40, r = 30 + R() * 60, lit = cy < y;
      const q = g.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, lit ? (dusk ? 'rgba(240,190,130,0.22)' : 'rgba(240,235,220,0.25)') : 'rgba(70,72,85,0.2)'); q.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(cx, cy); g.scale(1.8, 0.7); g.translate(-cx, -cy); g.fillStyle = q; g.fillRect(cx - r, cy - r, r * 2, r * 2); g.restore();
    }
  }
  const layers = dusk ? [[330, 260, '#7d7480'], [400, 220, '#5d5560'], [470, 150, '#403c3c']] : [[320, 280, '#7f8a96'], [390, 240, '#66707a'], [460, 160, '#4f5a4c']];
  layers.forEach(([b, a, col], i) => {
    const r = ridge(R, b, a, 0.45);
    if (i === 1) for (const p of r) p[1] -= 150 * Math.exp(-(((p[0] - (dusk ? 350 : 900)) / 220) ** 2));
    poly(g, [...r, [W + 80, H], [-80, H]], true); g.fillStyle = col; g.fill();
    g.save(); g.clip();
    for (let k = 0; k < 260; k++) { const p = r[(R() * 128) | 0], y = p[1] + R() * 160; g.strokeStyle = R() < 0.5 ? 'rgba(255,230,190,0.07)' : 'rgba(20,20,30,0.1)'; g.lineWidth = 6 + R() * 14; poly(g, [[p[0], y], [p[0] + (p[0] < sx ? 30 : -30), y + 50 + R() * 40]]); g.stroke(); }
    const mist = g.createLinearGradient(0, b - 40, 0, b + 160); mist.addColorStop(0, 'rgba(220,210,190,0)'); mist.addColorStop(1, 'rgba(220,210,190,0.35)'); g.fillStyle = mist; g.fillRect(0, b - 200, W, 500);
    g.restore();
  });
  if (!dusk) {
    // loch
    const wtr = g.createLinearGradient(0, 540, 0, 800); wtr.addColorStop(0, '#b9b6a4'); wtr.addColorStop(1, '#3c4a52'); g.fillStyle = wtr; g.fillRect(0, 545, W, 300);
    for (let i = 0; i < 500; i++) { const y = 548 + R() * R() * 260, x = R() * W; g.fillStyle = R() < 0.5 ? 'rgba(240,230,200,0.18)' : 'rgba(40,50,60,0.2)'; g.fillRect(x, y, 20 + R() * 90, 2 + (y - 548) * 0.02); }
    // distant castle on a crag
    g.fillStyle = '#3e4448'; poly(g, [[760, 560], [820, 500], [960, 495], [1040, 560]], true); g.fill();
    for (const [x, w, h] of [[840, 30, 70], [870, 50, 50], [915, 26, 100], [940, 30, 60]]) { g.fillRect(x, 505 - h, w, h); poly(g, [[x - 4, 505 - h], [x + w / 2, 470 - h], [x + w + 4, 505 - h]], true); g.fill(); }
    g.fillStyle = 'rgba(255,210,120,0.8)'; for (let i = 0; i < 8; i++) g.fillRect(845 + R() * 120, 440 + R() * 55, 3, 6);
  } else {
    g.fillStyle = '#4a4030'; g.fillRect(0, 560, W, 400);
    { const sp = smoothPath([[700, 565], [660, 610], [740, 670], [640, 760], [690, 980]], 10), L = [], Rr = [];
      sp.forEach((p, i) => { const w = 4 + (i / sp.length) ** 1.5 * 110; L.push([p[0] - w, p[1]]); Rr.unshift([p[0] + w, p[1]]); });
      const gr = g.createLinearGradient(0, 560, 0, 960); gr.addColorStop(0, 'rgba(215,175,120,0.75)'); gr.addColorStop(1, 'rgba(90,80,80,0.8)'); g.fillStyle = gr; poly(g, [...L, ...Rr], true); g.fill();
      for (let i = 0; i < 200; i++) { const k = (R() * sp.length) | 0, p = sp[k], w = 4 + (k / sp.length) ** 1.5 * 110; g.fillStyle = 'rgba(240,210,160,0.15)'; g.fillRect(p[0] + (R() - 0.5) * w * 1.6, p[1], 6 + w * 0.3, 2); } }
  }
  // foreground banks
  const bank = (pts, col) => { poly(g, [...smoothPath(pts, 10), [pts[pts.length - 1][0], H + 20], [pts[0][0], H + 20]], true); g.fillStyle = col; g.fill(); };
  bank([[-20, 600], [250, 660], [520, 800], [800, 980]], '#3a3a22'); bank([[1300, 680], [1050, 760], [700, 900], [500, 980]], '#33301e');
  g.fillStyle = '#2e2c1a'; g.fillRect(0, 880, W, 100);
  for (let i = 0; i < 2600; i++) {
    const x = R() * W, y = 640 + R() * 330; const lim = x < 700 ? 600 + x * 0.42 : 980 - (x - 500) * 0.38; if (y < lim + 10) continue;
    const s = 2 + (y - 600) * 0.04, t = R();
    g.fillStyle = t < 0.3 ? `rgba(120,70,100,${0.3 + R() * 0.3})` : t < 0.7 ? `rgba(${90 + R() * 50},${85 + R() * 30},40,0.4)` : 'rgba(20,22,12,0.4)';
    g.fillRect(x, y, s * 1.6, s);
  }
  // scots pines
  const pine = (x, y, h) => {
    g.strokeStyle = '#2a1e16'; g.lineWidth = h * 0.035; g.lineCap = 'round'; poly(g, smoothPath([[x, y], [x + 8, y - h * 0.4], [x - 6, y - h]], 6)); g.stroke();
    for (let i = 0; i < 9; i++) { const t = 0.5 + (i / 9) * 0.5, s = i % 2 ? 1 : -1, bx = x + s * h * (0.25 - t * 0.15) * (0.6 + R() * 0.6), by = y - h * t; g.lineWidth = h * 0.012; poly(g, [[x, by + 20], [bx, by]]); g.stroke();
      for (let k = 0; k < 40; k++) { g.fillStyle = R() < 0.2 ? 'rgba(90,90,50,0.7)' : 'rgba(28,38,26,0.8)'; g.beginPath(); g.ellipse(bx + (R() - 0.5) * h * 0.22, by + (R() - 0.5) * h * 0.07, h * 0.04, h * 0.02, 0, 0, TAU); g.fill(); } }
  };
  pine(150, 720, 480); pine(270, 740, 330); if (dusk) pine(1120, 820, 420);
  if (dusk) { // stag
    g.fillStyle = '#1e1712'; const x = 900, y = 800; g.beginPath(); g.ellipse(x, y, 48, 22, 0, 0, TAU); g.fill();
    g.strokeStyle = '#1e1712'; g.lineWidth = 8; for (const d of [-36, -26, 28, 38]) { poly(g, [[x + d, y + 10], [x + d * 1.05, y + 70]]); g.stroke(); }
    g.lineWidth = 18; poly(g, [[x - 36, y - 8], [x - 56, y - 52]]); g.stroke(); g.beginPath(); g.ellipse(x - 66, y - 56, 18, 10, -0.3, 0, TAU); g.fill();
    g.lineWidth = 4; for (const s of [-1, 1]) { poly(g, [[x - 58, y - 62], [x - 58 + s * 22, y - 95], [x - 58 + s * 18, y - 125]]); g.stroke(); poly(g, [[x - 58 + s * 16, y - 86], [x - 58 + s * 36, y - 100]]); g.stroke(); poly(g, [[x - 58 + s * 21, y - 105], [x - 58 + s * 6, y - 122]]); g.stroke(); }
  }
  // brushwork and varnish
  for (let i = 0; i < 1500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,240,210,0.025)' : 'rgba(30,20,10,0.04)'; g.fillRect(R() * W, R() * H, 14 + R() * 30, 5 + R() * 6); }
  g.fillStyle = 'rgba(120,80,20,0.14)'; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 850); v.addColorStop(0, 'rgba(20,12,5,0)'); v.addColorStop(1, 'rgba(20,12,5,0.7)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.restore();
}

// ------------------------------------------------------------------ small decals
function at(g, x, y, w, h, fn) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); }
function smalls(g) {
  const R = rng(301);
  g.fillStyle = '#222'; g.fillRect(0, 0, S, S);
  // clock face (top-left)
  at(g, 0, 0, 512, 512, () => {
    g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, 512, 512); overlay(g, 512, 512, noiseCanvas(8, 5, 4, 256, [120, 90, 50]), 0.3, 'source-over');
    g.strokeStyle = '#2a2018'; g.lineWidth = 4; circle(g, 256, 256, 236); g.stroke(); g.lineWidth = 2; circle(g, 256, 256, 214); g.stroke(); circle(g, 256, 256, 140); g.stroke();
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; g.lineWidth = i % 5 ? 2 : 7; poly(g, [[256 + Math.cos(a) * 214, 256 + Math.sin(a) * 214], [256 + Math.cos(a) * 236, 256 + Math.sin(a) * 236]]); g.stroke(); }
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = (i / 12) * TAU - PI / 2; text(g, n, 256 + Math.cos(a) * 178, 256 + Math.sin(a) * 178, 40, { align: 'center', base: 'middle', col: '#2a2018', rot: a + PI / 2, weight: 'bold' }); });
    text(g, 'Tempus Fugit', 256, 190, 24, { align: 'center', style: 'italic', col: '#5a4030' });
  });
  // biscuit tin lid (top-right)
  at(g, 512, 0, 512, 512, () => {
    const [tc, t] = canvas(S); tartanSmall(t);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) g.drawImage(tc, i * 256, j * 256, 256, 256);
    g.strokeStyle = '#d8b060'; g.lineWidth = 14; circle(g, 256, 256, 236); g.stroke();
    g.fillStyle = '#e6d8b4'; g.beginPath(); g.ellipse(256, 256, 170, 110, 0, 0, TAU); g.fill(); g.lineWidth = 8; g.stroke();
    text(g, 'Ginger', 256, 240, 58, { align: 'center', style: 'italic', weight: 'bold', col: '#7a1a14' });
    text(g, 'Newts', 256, 300, 58, { align: 'center', style: 'italic', weight: 'bold', col: '#1e4030' });
  });
  // notice (row 2 left)
  at(g, 0, 512, 256, 256, () => {
    g.save(); g.scale(0.75, 1); parchment(g, 342, 256, R); g.restore(); g.fillStyle = '#cbb48a'; g.fillRect(0, 0, 256, 256); overlay(g, 256, 256, noiseCanvas(3, 4, 4, 256, [120, 80, 40]), 0.3, 'source-over');
    text(g, 'NOTICE', 128, 44, 30, { align: 'center', weight: 'bold', col: RINK }); scribble(g, R, 24, 60, 232, 200, 18, INK); text(g, 'M. McG.', 150, 232, 22, { font: SCRIPTF, col: INK });
  });
  at(g, 256, 512, 256, 256, () => {
    g.fillStyle = '#d6c4a0'; g.fillRect(0, 0, 256, 256); overlay(g, 256, 256, noiseCanvas(4, 4, 4, 256, [120, 80, 40]), 0.25, 'source-over');
    g.strokeStyle = INK; g.lineWidth = 2.5; subj(g, 'tortoise', 70, 80, 90, R); subj(g, 'teapot', 190, 80, 80, R); scribble(g, R, 22, 140, 234, 240, 16, INK);
  });
  // matchbox labels
  [['SAFETY', 'MATCHES', '#8a2a1c', '#e0c890'], ['LUCIFERS', 'No. 7', '#23405a', '#d8c8a0']].forEach(([a, b, c1, c2], i) => at(g, i * 256, 768, 256, 256, () => {
    g.fillStyle = c2; g.fillRect(0, 0, 256, 256); g.strokeStyle = c1; g.lineWidth = 12; g.strokeRect(14, 14, 228, 228);
    g.fillStyle = c1; for (let k = 0; k < 12; k++) { const an = (k / 12) * TAU; poly(g, [[128 + Math.cos(an) * 20, 128 + Math.sin(an) * 20], [128 + Math.cos(an + 0.2) * 55, 128 + Math.sin(an + 0.2) * 55], [128 + Math.cos(an + 0.4) * 20, 128 + Math.sin(an + 0.4) * 20]], true); g.fill(); }
    circle(g, 128, 128, 24); g.fill();
    text(g, a, 128, 62, 36, { align: 'center', weight: 'bold', col: c1, max: 200 }); text(g, b, 128, 222, 36, { align: 'center', weight: 'bold', col: c1, max: 200 });
  }));
  // small portrait of a tabby
  at(g, 512, 512, 512, 512, () => {
    const bg = g.createRadialGradient(256, 220, 20, 256, 256, 360); bg.addColorStop(0, '#5a4a30'); bg.addColorStop(1, '#17120c'); g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#6a1a18'; g.beginPath(); g.ellipse(256, 470, 200, 60, 0, 0, TAU); g.fill();
    g.fillStyle = '#7d7568'; g.beginPath(); g.ellipse(256, 350, 105, 130, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(256, 200, 92, 78, 0, 0, TAU); g.fill();
    for (const s of [-1, 1]) { poly(g, [[256 + s * 85, 180], [256 + s * 80, 95], [256 + s * 25, 135]], true); g.fill(); }
    g.strokeStyle = 'rgba(40,36,32,0.7)'; g.lineWidth = 9; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { poly(g, smoothPath([[256 + s * 100, 280 + i * 28], [256 + s * 70, 290 + i * 28], [256 + s * 50, 285 + i * 28]])); g.stroke(); }
    for (const d of [-24, 0, 24]) { poly(g, [[256 + d, 128], [256 + d * 0.8, 165]]); g.stroke(); }
    g.fillStyle = '#b8b0a0'; g.beginPath(); g.ellipse(256, 350, 45, 90, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(256, 232, 36, 24, 0, 0, TAU); g.fill();
    for (const s of [-1, 1]) { g.strokeStyle = '#2a2622'; g.lineWidth = 5; g.strokeRect(256 + s * 38 - 24, 180, 48, 34); g.fillStyle = '#a8b040'; g.beginPath(); g.ellipse(256 + s * 38, 197, 14, 11, 0, 0, TAU); g.fill(); g.fillStyle = '#111'; g.fillRect(256 + s * 38 - 3, 187, 6, 20); }
    g.fillStyle = '#8a5048'; poly(g, [[246, 220], [266, 220], [256, 232]], true); g.fill();
    for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,240,220,0.04)' : 'rgba(0,0,0,0.06)'; g.fillRect(R() * 512, R() * 512, 10, 4); }
  });
}
const SETT_RED = [['R', 24], ['K', 2], ['R', 2], ['K', 2], ['R', 4], ['W', 2], ['R', 8], ['G', 16], ['B', 8], ['G', 4], ['Y', 2], ['K', 6], ['R', 6], ['B', 10]];
const SETT_GREEN = [['G', 22], ['R', 2], ['G', 6], ['K', 10], ['B', 14], ['K', 2], ['B', 2], ['K', 2], ['B', 8], ['K', 8], ['G', 10], ['Y', 2], ['G', 4]];
const SETT_GREY = [['A', 20], ['K', 4], ['A', 4], ['K', 4], ['a', 18], ['R', 2], ['a', 6], ['W', 2], ['a', 10], ['K', 12], ['O', 2], ['K', 4]];
let smallT = null;
function tartanSmall(t) { if (!smallT) { const [c, q] = canvas(S); tartan(q, SETT_RED, PAL, 1); smallT = c; } t.drawImage(smallT, 0, 0); }

/** Heraldic hanging: 1:2, drawn 512 x 1024 stretched. */
function banner(g) {
  const R = rng(401), W = 512, H = 1024;
  g.save(); g.scale(2, 1);
  g.fillStyle = '#1d3a2a'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(200,160,80,0.10)';
  for (let y = 0; y < H; y += 64) for (let x = (y / 64) % 2 ? 32 : 0; x < W + 64; x += 64) { poly(g, [[x, y - 14], [x + 10, y], [x, y + 14], [x - 10, y]], true); g.fill(); }
  g.strokeStyle = '#a8843e'; g.lineWidth = 10; g.strokeRect(26, 26, W - 52, H - 52); g.lineWidth = 3; g.strokeRect(44, 44, W - 88, H - 88);
  // shield
  const sh = [[136, 300], [376, 300], [376, 470], [340, 580], [256, 650], [172, 580], [136, 470]];
  const path = () => { g.beginPath(); g.moveTo(136, 300); g.lineTo(376, 300); g.lineTo(376, 460); g.quadraticCurveTo(370, 590, 256, 650); g.quadraticCurveTo(142, 590, 136, 460); g.closePath(); };
  void sh;
  g.save(); path(); g.clip(); const [tc, t] = canvas(S); tartanSmall(t); g.drawImage(tc, 120, 290, 280, 380); g.restore();
  path(); g.strokeStyle = '#c09a4a'; g.lineWidth = 10; g.stroke();
  // thistle crest
  const thistle = (x, y, s) => {
    g.strokeStyle = '#b8924a'; g.fillStyle = '#b8924a'; g.lineWidth = 8 * s; g.lineCap = 'round';
    poly(g, [[x, y + 90 * s], [x, y]]); g.stroke();
    for (const d of [-1, 1]) { poly(g, [[x, y + 70 * s], [x + d * 30 * s, y + 40 * s], [x + d * 40 * s, y + 48 * s], [x + d * 62 * s, y + 14 * s], [x + d * 36 * s, y + 62 * s]], true); g.fill(); }
    g.beginPath(); g.ellipse(x, y, 28 * s, 30 * s, 0, 0, TAU); g.fill();
    g.strokeStyle = '#8a4a78'; g.lineWidth = 6 * s; for (let i = -5; i <= 5; i++) { poly(g, [[x + i * 3 * s, y - 20 * s], [x + i * 9 * s, y - 70 * s + Math.abs(i) * 3 * s]]); g.stroke(); }
  };
  thistle(256, 190, 1.3); thistle(256, 800, 1.0);
  g.fillStyle = '#d0aa58'; circle(g, 256, 450, 62); g.fill(); g.strokeStyle = '#3a2a14'; g.lineWidth = 5; g.lineJoin = 'round'; subj(g, 'cat', 262, 452, 110, R, '#3a2a14');
  // weave
  for (let y = 0; y < H; y += 4) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y, W, 2); }
  overlay(g, W, H, noiseCanvas(9, 5, 4), 0.35);
  g.restore();
}

/** Bordered tartan carpet, 3:2. */
function rugMcg(g) {
  const [tc, t] = canvas(S); tartan(t, SETT_GREEN, PAL, 2);
  const W = 1536, H = 1024; g.save(); g.scale(S / W, 1);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.drawImage(tc, i * 400, j * 400, 400, 400);
  g.fillStyle = 'rgba(20,16,12,0.25)'; g.fillRect(0, 0, W, H);
  const band = (m, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(m, m, W - 2 * m, H - 2 * m); };
  band(60, 120, '#4e1c18'); band(14, 28, '#1a1a1c'); band(118, 8, '#8a6e3c'); band(34, 5, '#8a6e3c'); band(140, 4, '#8a6e3c');
  g.fillStyle = '#8e7240';
  const dia = (x, y) => { poly(g, [[x, y - 22], [x + 22, y], [x, y + 22], [x - 22, y]], true); g.fill(); g.fillStyle = '#1c3a28'; poly(g, [[x, y - 10], [x + 10, y], [x, y + 10], [x - 10, y]], true); g.fill(); g.fillStyle = '#8e7240'; };
  for (let x = 76; x <= W - 70; x += (W - 152) / 20) { dia(x, 76); dia(x, H - 76); }
  for (let y = 76; y <= H - 70; y += (H - 152) / 13) { dia(76, y); dia(W - 76, y); }
  overlay(g, W, H, noiseCanvas(21, 6, 5), 0.4);
  g.restore();
}

export const MCG_ART = {
  tartan_red: (g) => tartan(g, SETT_RED, PAL, 1),
  tartan_green: (g) => tartan(g, SETT_GREEN, PAL, 2),
  tartan_grey: (g) => tartan(g, SETT_GREY, PAL, 3),
  ...boards,
  chart_a: chartA, chart_b: chartB, wheel,
  paint_loch: (g) => landscape(g, 501, 0), paint_glen: (g) => landscape(g, 502, 1),
  smalls, banner, rug_mcg: rugMcg,
};
