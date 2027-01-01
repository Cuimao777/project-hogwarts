// Canvas-painted artwork packed into one atlas: stained glass, charts, dials, paintings.
import { rng } from '../../lib.js';

export const ATLAS = 2048;
// name: [x, y, w, h] in pixels
export const ART = {
  mermaid: [0, 0, 1280, 960],
  sea1: [1280, 0, 384, 960],
  sea2: [1664, 0, 384, 960],
  rose: [0, 960, 512, 512],
  dial: [512, 960, 256, 256],
  crest: [768, 960, 256, 256],
  herb1: [1024, 960, 256, 352],
  herb2: [1280, 960, 256, 352],
  anat: [1536, 960, 256, 352],
  notice: [1792, 960, 256, 192],
  ooo: [1792, 1152, 256, 160],
  land1: [512, 1216, 512, 352],
  land2: [0, 1472, 512, 352],
  tap: [1024, 1312, 384, 512],
  tap2: [1408, 1312, 384, 512],
  ward: [1792, 1312, 256, 512],
  news: [512, 1568, 256, 320],
  chess: [768, 1568, 256, 256],
  moon: [0, 1824, 224, 224],
  sign: [224, 1824, 288, 224],
  labels: [1024, 1824, 1024, 224],
  still: [768, 1824, 256, 224],
};
/** Atlas uv for a point (u right, v up) inside a named picture. */
export function artUV(name, u, v) { const [x, y, w, h] = ART[name], e = 3; return [(x + e + u * (w - 2 * e)) / ATLAS, (y + e + (1 - v) * (h - 2 * e)) / ATLAS]; }
export const artAspect = (name) => ART[name][2] / ART[name][3];

const TAU = Math.PI * 2, PI = Math.PI;
const LEAD = '#0c0a08';
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
const mixh = (a, b, t) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

function path(g, pts, close = true) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); }
function blob(g, pts, close = true) {
  const n = pts.length, P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (close) g.closePath();
}
function spline(pts, n = 8) {
  const out = [], L = pts.length;
  for (let i = 0; i < L - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(L - 1, i + 2)];
    for (let j = 0; j < n; j++) { const u = j / n; out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u))); }
  }
  out.push(pts[L - 1]); return out;
}
/** Outline of a tapered ribbon along a centreline. wf(t) half width. */
function ribbon(c, wf) {
  const L = [], R = [], N = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = wf(i / (c.length - 1)); N.push([-dy, dx]);
    L.push([c[i][0] - dy * w, c[i][1] + dx * w]); R.push([c[i][0] + dy * w, c[i][1] - dx * w]);
  }
  return { L, R, N, out: [...L, ...R.slice().reverse()], at: (i, k) => { const w = wf(i / (c.length - 1)); return [c[i][0] + N[i][0] * w * k, c[i][1] + N[i][1] * w * k]; } };
}
function piece(g, fill, lw = 5) { g.fillStyle = fill; g.fill(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = LEAD; g.lineWidth = lw; g.stroke(); }
function line(g, pts, col = LEAD, lw = 4, smooth = false) { if (smooth) blob(g, pts, false); else path(g, pts, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); }
function grad(g, x0, y0, x1, y1, stops) { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => (Array.isArray(s) ? q.addColorStop(s[0], s[1]) : q.addColorStop(i / (stops.length - 1), s))); return q; }
function rgrad(g, x, y, r0, r1, stops) { const q = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((s, i) => (Array.isArray(s) ? q.addColorStop(s[0], s[1]) : q.addColorStop(i / (stops.length - 1), s))); return q; }
function mottle(g, w, h, R, n = 300, a = 0.08, r = 40) {
  for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, rr = r * (0.3 + R()); g.fillStyle = rgrad(g, x, y, 0, rr, [R() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,240,${a})`, 'rgba(0,0,0,0)']); g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
}
/** Irregular jittered grid of glass panes. */
function panes(g, x0, y0, x1, y1, nx, ny, R, col, lw = 4, jit = 0.3) {
  const P = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = i === 0 || j === 0 || i === nx || j === ny ? 0 : jit; P.push([x0 + ((i + (R() - 0.5) * 2 * e) / nx) * (x1 - x0), y0 + ((j + (R() - 0.5) * 2 * e) / ny) * (y1 - y0)]); }
  const at = (i, j) => P[j * (nx + 1) + i];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
    path(g, q); const c = col(cx, cy, R); piece(g, grad(g, q[0][0], q[0][1], q[2][0], q[2][1], [mixh(c, '#ffffff', 0.12), mixh(c, '#000000', 0.18)]), lw);
  }
}

// ------------------------------------------------------------------ mermaid window
const ramp = (stops, t) => { t = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1); const i = Math.floor(t); return mixh(stops[i], stops[i + 1], t - i); };
const SKY = (t) => ramp(['#16306e', '#2a5a9c', '#4f93b4', '#c9b98a', '#f0b860', '#e58a48'], t);
const SEA = (t) => ramp(['#3a9aa8', '#1f7a94', '#15567e', '#0e3560', '#0b2348'], t);

/** Glass piece with a soft inner glow and darker edges, like antique glass. */
function glassP(g, shape, c, cx, cy, r, lw = 4, lift = 0.22) {
  shape(); g.fillStyle = rgrad(g, cx, cy, 0, r, [mixh(c, '#fff8e0', lift), c, mixh(c, '#0a0610', 0.28)]); g.fill();
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = LEAD; g.lineWidth = lw; g.stroke();
}
/** Flowing bands of glass. yf(x, row) gives the top of a row. */
function flow(g, x0, x1, rows, yf, R, col, o = {}) {
  const lw = o.lw || 3.5;
  for (let r = 0; r < rows; r++) {
    let x = x0 - R() * 100;
    while (x < x1) {
      const w = (o.w || 110) * (0.6 + R() * 0.9), sk = (o.skew ?? 18) * (R() - 0.3), top = [], bot = [];
      const n = 8;
      for (let k = 0; k <= n; k++) { const xx = x + (w * k) / n; top.push([xx, yf(xx, r)]); bot.push([xx + sk, yf(xx + sk, r + 1) + (o.over || 0)]); }
      const cx = x + w / 2, cy = (top[4][1] + bot[4][1]) / 2, c = col(cx, cy, r / rows, R);
      const Q = [...top, ...bot.reverse()];
      path(g, Q);
      g.fillStyle = grad(g, 0, top[4][1], 0, Q[12][1], [mixh(c, o.hi || '#fff4d8', o.lift ?? 0.25), c, mixh(c, '#080818', 0.25)]); g.fill();
      g.lineJoin = 'round'; g.strokeStyle = LEAD; g.lineWidth = lw; g.stroke();
      if (o.crest && R() < o.crest) line(g, top.slice(1, 7).map((p) => [p[0] + 4, p[1] + (o.crestOff || 7)]), 'rgba(225,250,245,0.5)', o.crestW || 3, true);
      x += w;
    }
  }
}
function waves(g, x0, x1, y0, y1, rows, R, amp = 14) {
  g.fillStyle = grad(g, 0, y0, 0, y1, [SEA(0.1), SEA(0.5), SEA(0.9)]); g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const ph = Array.from({ length: rows + 2 }, () => [R() * 6, 0.008 + R() * 0.008]);
  const yf = (x, r) => { const t = r / rows, A = amp * (0.35 + t * 1.3); return y0 + (y1 - y0) * Math.pow(t, 1.35) + Math.sin(x * ph[r][1] + ph[r][0]) * A + Math.sin(x * ph[r][1] * 2.7 + ph[r][0] * 2) * A * 0.25; };
  flow(g, x0, x1, rows, yf, R, (x, y, t, R) => mixh(SEA(t + (R() - 0.5) * 0.18), R() < 0.5 ? '#2fa596' : '#2a4c9a', R() * 0.4), { w: 130, skew: 50, over: 30, hi: '#c8fff0', lift: 0.3, crest: 0.55, lw: 3.5 });
}
function sunburst(g, cx, cy, R0, R1, n, R, cA, cB) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, rm = R0 + (R1 - R0) * (0.35 + R() * 0.2);
    for (const [ra, rb, k] of [[R0, rm, 0], [rm, R1, 1]]) {
      g.beginPath(); g.arc(cx, cy, ra, a0, a1); g.arc(cx, cy, rb, a1, a0, true); g.closePath();
      const c = i % 2 ? cA : cB;
      piece(g, rgrad(g, cx, cy, ra, rb, [mixh(c, '#fff6d0', k ? 0.1 : 0.4), mixh(c, '#7a3a10', k ? 0.35 : 0.1)]), 4);
    }
  }
}
function fish(g, x, y, s, rot, c1, c2) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  blob(g, [[-38, 0], [-70, -26], [-62, 0], [-70, 26]]); piece(g, c2, 3.5 / s);
  blob(g, [[5, -16], [-15, -34], [-24, -12]]); piece(g, c2, 3 / s);
  blob(g, [[50, 2], [22, -20], [-18, -13], [-44, 0], [-18, 13], [22, 20]]); piece(g, grad(g, 0, -22, 0, 22, [c1, c2]), 3.5 / s);
  line(g, [[20, -17], [12, 0], [20, 17]], LEAD, 2.5 / s, true);
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0 - i * 11, 0, 8, -1.2, 1.2); g.strokeStyle = 'rgba(40,15,0,0.5)'; g.lineWidth = 2 / s; g.stroke(); }
  circ(g, 33, -4, 3.5); g.fillStyle = LEAD; g.fill();
  g.restore();
}
function kelp(g, x, y, h, R, c) {
  const ph = R() * 6, pts = []; for (let i = 0; i <= 10; i++) pts.push([x + Math.sin(i * 0.8 + ph) * (8 + i * 3), y - (h * i) / 10]);
  const cc = spline(pts, 4), rb = ribbon(cc, (t) => (13 * Math.sin(Math.min(1, t * 0.92 + 0.12) * PI) + 2) * (0.8 + 0.25 * Math.sin(t * 22)));
  path(g, rb.out); piece(g, grad(g, x, y, x, y - h, [mixh(c, '#001010', 0.5), c, mixh(c, '#e8f0a0', 0.3)]), 3.5);
  line(g, cc.slice(0, -6), 'rgba(10,25,10,0.55)', 2);
}
function shell(g, x, y, r, c1, c2, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a0 = PI + 0.15 + (i / n) * (PI - 0.3), a1 = PI + 0.15 + ((i + 1) / n) * (PI - 0.3), am = (a0 + a1) / 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a0) * r, Math.sin(a0) * r); g.quadraticCurveTo(Math.cos(am) * r * 1.15, Math.sin(am) * r * 1.15, Math.cos(a1) * r, Math.sin(a1) * r); g.closePath();
    piece(g, rgrad(g, 0, 0, 0, r, [c2, c1]), Math.max(2, r * 0.05));
  }
  path(g, [[-r * 0.25, -r * 0.05], [r * 0.25, -r * 0.05], [r * 0.18, r * 0.2], [-r * 0.18, r * 0.2]]); piece(g, c2, Math.max(2, r * 0.05));
  g.restore();
}
function star5(g, x, y, r, c, rot = 0) { const p = []; for (let i = 0; i < 10; i++) { const a = rot + (i / 10) * TAU, rr = i % 2 ? r * 0.42 : r; p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); } path(g, p); piece(g, c, Math.min(3.5, r * 0.2)); }
const lerp2 = (a, b, t) => a + (b - a) * t;
function pearl(g, x, y, r) { circ(g, x, y, r); g.fillStyle = rgrad(g, x - r * 0.3, y - r * 0.3, 0, r * 1.2, ['#ffffff', '#e8dcc8', '#a89888']); g.fill(); g.strokeStyle = LEAD; g.lineWidth = Math.max(1.5, r * 0.3); g.stroke(); }

/** Outline of the mermaid opening in unit coords: a wide elliptical arch. */
export function mermaidArch(n = 24) {
  // returns points from bottom-left over the top to bottom-right, in [-0.5,0.5] x [0,1]
  const spring = 0.5, pts = [[-0.5, 0]];
  for (let i = 0; i <= n; i++) { const a = PI - (i / n) * PI; pts.push([Math.cos(a) * 0.5, spring + Math.sin(a) * (1 - spring)]); }
  pts.push([0.5, 0]); return pts;
}

/** A curling breaker: crest at (x,y), rolling in direction dir. */
function breaker(g, x, y, s, dir, R, c) {
  g.save(); g.translate(x, y); g.scale(s * dir, s);
  const lw = 4 / s;
  const body = [[-260, 120], [-200, 60], [-120, 10], [-50, -50], [20, -80], [80, -70], [110, -35], [95, -5], [70, -20], [50, -30], [30, -5], [40, 40], [110, 80], [220, 120], [-20, 135]];
  blob(g, body); piece(g, grad(g, 0, -80, 0, 120, [mixh(c, '#d0fff0', 0.4), c, mixh(c, '#050a20', 0.45)]), lw);
  g.save(); blob(g, body); g.clip();
  for (let i = 1; i < 6; i++) {
    const o = i * 26;
    const pts = [[-280, 130 + o * 0.2], [-190 + o, 70 + o * 0.5], [-100 + o, 20 + o * 0.8], [-30 + o * 0.6, -40 + o], [20, -70 + o * 1.1], [70 - o * 0.3, -60 + o]];
    line(g, pts, i % 2 ? LEAD : 'rgba(220,255,245,0.45)', i % 2 ? lw * 0.8 : 3 / s, true);
  }
  g.restore();
  // foam claws along the crest
  const crest = spline([[-150, 28], [-60, -44], [20, -80], [80, -70], [110, -35], [96, -6]], 5);
  for (let i = 2; i < crest.length - 1; i += 2) {
    const [px, py] = crest[i], r = (8 + R() * 7) * (0.6 + i / crest.length);
    blob(g, [[px - r, py + r * 0.4], [px - r * 0.3, py - r], [px + r * 1.2, py - r * 0.6], [px + r * 1.3, py + r * 0.5], [px + r * 0.3, py + r * 0.3]]);
    piece(g, grad(g, px, py - r, px, py + r, ['#fbfffb', '#b8e0dc']), lw * 0.7);
  }
  for (let i = 0; i < 7; i++) { circ(g, 100 + R() * 80, -90 + R() * 90, 3 + R() * 5); piece(g, '#e8fbf6', lw * 0.6); }
  g.restore();
}

function mermaid(g, W, H) {
  const R = rng('mermaid2');
  const hz = 520;
  const hx = 560, hy = 262; // head
  g.fillStyle = '#10203a'; g.fillRect(0, 0, W, H);

  // ---- sky: concentric flowing rings around the sun behind her head
  g.save(); g.beginPath(); g.rect(0, 0, W, hz + 10); g.clip();
  const rings = [0, 120, 175, 235, 300, 370, 450, 540, 640, 760, 900];
  for (let r = rings.length - 2; r >= 1; r--) {
    const r0 = rings[r], r1 = rings[r + 1], n = 10 + r * 5, off = R() * 3;
    for (let i = 0; i < n; i++) {
      const a0 = off + (i / n) * TAU, a1 = off + ((i + 1) / n) * TAU, am = (a0 + a1) / 2, tw = 0.12;
      const wob = (a, rr) => rr + Math.sin(a * 5 + r) * rr * 0.025;
      const P = (a, rr) => [hx + Math.cos(a) * wob(a, rr), hy + Math.sin(a) * wob(a, rr)];
      const Q = []; for (let k = 0; k <= 4; k++) Q.push(P(a0 + ((a1 - a0) * k) / 4, r0 - 6)); for (let k = 4; k >= 0; k--) Q.push(P(a0 + tw + ((a1 - a0) * k) / 4, r1 + 6));
      const [cx, cy] = P(am + tw / 2, (r0 + r1) / 2);
      if (cy > hz + 80 || cx < -100 || cx > W + 100 || cy < -100) continue;
      const t = r / (rings.length - 2);
      let c = ramp(['#f8d878', '#f4b850', '#ee9a48', '#e88a60', '#b88a98', '#5a8ab4', '#2f62a0', '#1e4688'], t * 1.1 + (R() - 0.5) * 0.08);
      c = mixh(c, SKY(cy / hz), 0.15 + t * 0.45);
      if (r < 4 && i % 2) c = mixh(c, '#fff0b0', 0.35);
      path(g, Q); piece(g, rgrad(g, hx, hy, r0, r1, [mixh(c, '#fff2c8', 0.25), c, mixh(c, '#201030', 0.15)]), 3.5);
    }
  }
  // sun disc with a ring of flame tongues
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, L = i % 2 ? 158 : 190, w = 0.13;
    const P = (da, rr) => [hx + Math.cos(a + da) * rr, hy + Math.sin(a + da) * rr];
    g.beginPath(); g.moveTo(...P(-w, 118)); g.quadraticCurveTo(...P(-w * 0.2, L * 0.85), ...P(0.06, L)); g.quadraticCurveTo(...P(w * 0.9, L * 0.8), ...P(w, 118)); g.closePath();
    piece(g, rgrad(g, hx, hy, 118, L, ['#fbe39a', '#eea040']), 3);
  }
  circ(g, hx, hy, 122); piece(g, rgrad(g, hx - 20, hy - 20, 10, 125, ['#fff6d6', '#f8d888', '#eeb458']), 5);
  circ(g, hx, hy, 104); g.strokeStyle = 'rgba(150,90,20,0.45)'; g.lineWidth = 2.5; g.stroke();
  // long drifting cloud ribbons
  for (const [cx, cy, L, th] of [[150, 400, 260, 20], [250, 455, 200, 14], [1010, 380, 280, 22], [930, 450, 220, 14], [1110, 300, 160, 12], [230, 320, 150, 11]]) {
    const cc = spline([[cx - L / 2, cy + 6], [cx - L / 4, cy - 6], [cx, cy + 4], [cx + L / 4, cy - 8], [cx + L / 2, cy]], 6);
    const rb = ribbon(cc, (t) => th * Math.pow(Math.sin(t * PI), 0.7) * (0.8 + 0.3 * Math.sin(t * 14)) + 1);
    path(g, rb.out); piece(g, grad(g, 0, cy - th, 0, cy + th, ['#fbe6c0', '#e0a088']), 3);
  }
  // far headland and a sail
  blob(g, [[820, hz + 10], [900, hz - 30], [980, hz - 44], [1060, hz - 70], [1160, hz - 60], [1300, hz - 90], [1300, hz + 20]]); piece(g, grad(g, 0, hz - 90, 0, hz, ['#7a6a98', '#4a4a78']), 3.5);
  g.save(); g.translate(250, hz + 4); g.scale(0.8, 0.8);
  blob(g, [[-50, -20], [50, -22], [34, 0], [-36, 0]]); piece(g, '#6a3018', 4);
  blob(g, [[2, -120], [30, -70], [44, -30], [2, -32]]); piece(g, '#f6e8c8', 4); blob(g, [[-6, -100], [-6, -32], [-40, -30], [-20, -60]]); piece(g, '#dcc49a', 4);
  g.restore();
  for (const [x, y, s] of [[300, 250, 1], [350, 215, 0.7], [960, 250, 0.9], [1010, 280, 0.6]]) line(g, [[x - 24 * s, y], [x - 12 * s, y - 10 * s], [x, y], [x + 12 * s, y - 10 * s], [x + 24 * s, y]], LEAD, 3.5, true);
  g.restore();

  // ---- sea
  waves(g, 0, W, hz, H + 60, 12, R, 15);
  line(g, [[0, hz], [W, hz]], LEAD, 5);
  for (let i = 0; i < 40; i++) { const y = hz + 8 + Math.pow(R(), 1.5) * 160, x = hx + 60 + (R() - 0.5) * (420 - (y - hz) * 1.5); ell(g, x, y, 10 + R() * 26, 2.5 + (y - hz) * 0.02); g.fillStyle = 'rgba(255,214,130,0.6)'; g.fill(); }
  breaker(g, 880, 600, 0.6, -1, R, '#2a8a9c');
  breaker(g, 170, 690, 0.85, 1, R, '#1c6f90');

  for (let i = 0; i < 6; i++) { kelp(g, 70 + i * 38 + R() * 20, H, 150 + R() * 170, R, ['#3f7f48', '#6a8f3a', '#2f6f5a'][i % 3]); kelp(g, W - 80 - i * 36, H, 110 + R() * 150, R, ['#3f7a4a', '#7a8a3a', '#2f6f5a'][i % 3]); }
  fish(g, 250, 820, 1.0, -0.25, '#f0a040', '#c04a28'); fish(g, 170, 880, 0.7, -0.15, '#f5d060', '#d0802a');

  // ---- rock: stacked boulders
  const boulder = (cx, cy, rx, ry, base, n = 11) => {
    const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R() * 0.2, k = 0.84 + R() * 0.24; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k * (Math.sin(a) > 0 ? 1.3 : 1)]); }
    path(g, pts); piece(g, base, 5);
    g.save(); path(g, pts); g.clip();
    // irregular facets on a jittered lattice
    const nx = Math.max(3, Math.round(rx / 38)), ny = Math.max(3, Math.round(ry / 30)), L = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) L.push([cx + ((i + (R() - 0.5) * 0.8) / nx * 2.6 - 1.3) * rx, cy + ((j + (R() - 0.5) * 0.8) / ny * 3 - 1.3) * ry]);
    const at = (i, j) => L[j * (nx + 1) + i];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      const tris = R() < 0.4 ? [[a, b, c, d]] : R() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const q of tris) {
        const mx = q.reduce((s, p) => s + p[0], 0) / q.length, my = q.reduce((s, p) => s + p[1], 0) / q.length;
        const lit = Math.max(0, Math.min(1, 0.55 - ((mx - cx) / rx) * 0.25 - ((my - cy) / ry) * 0.4 + (R() - 0.5) * 0.3));
        const col = ramp(['#221c2e', base, '#b49c8a'], lit);
        path(g, q); piece(g, grad(g, mx - 20, my - 30, mx + 20, my + 30, [mixh(col, '#ffe8d0', 0.15), col, mixh(col, '#100c20', 0.25)]), 3);
      }
    }
    for (let i = 0; i < 5; i++) { const x = cx + (R() - 0.5) * rx * 1.2, y = cy - ry * (0.55 + R() * 0.35); g.fillStyle = rgrad(g, x, y, 0, rx * 0.3, ['rgba(90,130,60,0.6)', 'rgba(90,130,60,0)']); g.fillRect(x - rx * 0.3, y - rx * 0.3, rx * 0.6, rx * 0.6); }
    g.restore(); path(g, pts); g.strokeStyle = LEAD; g.lineWidth = 5.5; g.stroke();
  };
  boulder(560, 760, 230, 150, '#6a5a66', 13);
  boulder(420, 700, 110, 80, '#74626a');
  boulder(720, 830, 150, 110, '#5c4e60');
  boulder(330, 850, 150, 100, '#5a4c5c');
  boulder(540, 880, 170, 90, '#4e4456');
  star5(g, 500, 790, 24, '#e0603a', 0.3); shell(g, 330, 850, 26, '#f6d8c0', '#d08068', -0.3);

  // ---- the mermaid
  const skin = '#f2c8a4', skinL = '#fbe0c6', skinD = '#cf8f70', ink = 'rgba(110,55,35,0.7)';
  const hairL = '#f8d27a', hair = '#dc8a2c', hairD = '#9a4a16';
  const strand = (pts, w, c0 = hairL, c1 = hair, c2 = hairD, lw = 3.5) => {
    const cc = spline(pts, 10), rb = ribbon(cc, (t) => w * Math.min(1, 0.55 + t * 3) * Math.pow(1 - t, 0.75) * (0.9 + 0.15 * Math.sin(t * 11)) + 0.5);
    const e = pts[pts.length - 1];
    path(g, rb.out); piece(g, grad(g, pts[0][0], pts[0][1], e[0], e[1], [c0, c1, c2]), lw);
    for (const k of [-0.4, 0.1, 0.5]) line(g, cc.slice(3, -8).map((_, i) => rb.at(i + 3, k)), k === 0.1 ? 'rgba(255,240,180,0.45)' : 'rgba(110,50,10,0.5)', 2);
    return rb;
  };
  // hair streaming behind, to the right on the sea wind
  const mass = [[hx - 30, hy - 58], [hx + 20, hy - 70], [hx + 90, hy - 40], [hx + 170, hy + 10], [hx + 260, hy + 50], [hx + 340, hy + 110], [hx + 380, hy + 170], [hx + 320, hy + 170], [hx + 320, hy + 240], [hx + 260, hy + 230], [hx + 240, hy + 300], [hx + 180, hy + 280], [hx + 150, hy + 350], [hx + 80, hy + 330], [hx - 40, hy + 320], [hx - 110, hy + 290], [hx - 100, hy + 190], [hx - 80, hy + 100], [hx - 64, hy]];
  blob(g, mass); piece(g, grad(g, hx, hy - 60, hx + 300, hy + 300, [hair, '#c06a20', hairD]), 4.5);
  g.save(); blob(g, mass); g.clip();
  for (let i = 0; i < 22; i++) {
    const k = i / 21, ex = hx - 130 + k * 540, ey = hy + 330 - Math.max(0, k - 0.3) * 260 + (R() - 0.5) * 40, sx = hx - 30 + k * 60;
    const pts = [[sx, hy - 60], [lerp2(sx, ex, 0.3) + 10, hy + 30 - k * 40], [lerp2(sx, ex, 0.55) - 15, lerp2(hy + 150, hy + 40, k)], [lerp2(sx, ex, 0.8) + 15, lerp2(hy + 250, hy + 110, k)], [ex, ey]];
    const cc = spline(pts, 8), rb = ribbon(cc, (t) => 16 * (1 - t * 0.6));
    path(g, rb.out); g.fillStyle = ['rgba(250,205,110,0.4)', 'rgba(130,55,10,0.35)', 'rgba(235,150,50,0.4)'][i % 3]; g.fill();
    line(g, cc, i % 4 === 0 ? LEAD : 'rgba(100,45,10,0.55)', i % 4 === 0 ? 3 : 2);
  }
  g.restore();
  const back = [
    [[hx - 20, hy - 50], [hx - 66, hy + 20], [hx - 78, hy + 110], [hx - 112, hy + 190], [hx - 104, hy + 260], [hx - 140, hy + 310]],
    [[hx + 20, hy - 55], [hx + 90, hy + 30], [hx + 120, hy + 140], [hx + 170, hy + 230], [hx + 180, hy + 310], [hx + 230, hy + 345]],
    [[hx + 25, hy - 55], [hx + 110, hy + 10], [hx + 170, hy + 100], [hx + 245, hy + 165], [hx + 280, hy + 245], [hx + 340, hy + 270]],
    [[hx + 25, hy - 58], [hx + 120, hy - 20], [hx + 210, hy + 45], [hx + 300, hy + 95], [hx + 360, hy + 160], [hx + 425, hy + 165]],
    [[hx + 15, hy - 62], [hx + 120, hy - 48], [hx + 220, hy - 5], [hx + 310, hy + 30], [hx + 380, hy + 80], [hx + 440, hy + 75]],
  ];
  back.forEach((p, i) => strand(p, 26, i % 2 ? '#f0b850' : hairL, i % 2 ? '#cc7a26' : hair, hairD));

  // limbs
  const limb = (pts, wf, lw = 4) => {
    const c = spline(pts, 10), rb = ribbon(c, wf);
    path(g, rb.out); piece(g, skin, lw);
    g.save(); path(g, rb.out); g.clip();
    line(g, c.map((_, i) => rb.at(i, 0.75)), 'rgba(190,110,80,0.45)', wf(0.3) * 0.9);
    line(g, c.map((_, i) => rb.at(i, -0.35)), 'rgba(255,240,225,0.5)', wf(0.3) * 0.5);
    g.restore();
    return rb;
  };
  const hand = (x, y, rot, s = 1, flip = 1) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s * flip);
    blob(g, [[-6, -8], [12, -11], [30, -9], [42, -3], [40, 3], [26, 6], [14, 10], [-6, 8]]); piece(g, skin, 3);
    blob(g, [[8, 6], [20, 14], [26, 12], [16, 4]]); piece(g, skin, 2.5);
    for (const k of [-4, 0, 3]) line(g, [[24, k], [39, k * 0.6]], ink, 1.5);
    g.restore();
  };

  // spine of the figure: neck -> waist -> hip -> tail
  const neck = [hx + 4, hy + 62], sh = [hx + 2, hy + 100], waist = [hx - 8, hy + 250], hip = [hx + 10, hy + 320];
  // supporting arm (behind)
  limb([[sh[0] - 48, sh[1] + 12], [sh[0] - 78, sh[1] + 80], [sh[0] - 100, sh[1] + 150], [sh[0] - 122, sh[1] + 215], [sh[0] - 140, sh[1] + 272]], (t) => 15 - t * 7 + Math.sin(t * PI * 2) * 1.5);
  hand(sh[0] - 142, sh[1] + 276, 2.8, 1.05, -1);

  // torso
  const torso = [[neck[0] - 13, neck[1] - 20], [neck[0] + 13, neck[1] - 20], [neck[0] + 16, neck[1] + 14], [sh[0] + 50, sh[1] - 6], [sh[0] + 62, sh[1] + 16], [sh[0] + 50, sh[1] + 50], [sh[0] + 46, sh[1] + 80], [waist[0] + 34, waist[1] - 10], [waist[0] + 40, waist[1] + 30], [hip[0] + 56, hip[1] + 10], [hip[0] - 40, hip[1] + 30], [waist[0] - 42, waist[1] + 30], [waist[0] - 36, waist[1] - 10], [sh[0] - 44, sh[1] + 85], [sh[0] - 50, sh[1] + 50], [sh[0] - 62, sh[1] + 18], [sh[0] - 50, sh[1] - 4], [neck[0] - 16, neck[1] + 14]];
  blob(g, torso); piece(g, grad(g, sh[0] - 60, sh[1], sh[0] + 60, sh[1] + 120, [skinL, skin, skinD]), 4.5);
  g.save(); blob(g, torso); g.clip();
  g.fillStyle = rgrad(g, neck[0], neck[1] - 10, 2, 34, ['rgba(170,90,60,0.6)', 'rgba(170,90,60,0)']); g.fillRect(neck[0] - 40, neck[1] - 40, 80, 80);
  line(g, [[sh[0] + 50, sh[1] + 60], [waist[0] + 36, waist[1]], [hip[0] + 50, hip[1]]], 'rgba(180,100,70,0.35)', 22, true);
  g.restore();
  line(g, [[sh[0] - 30, sh[1] + 2], [sh[0] - 16, sh[1] + 8], [sh[0] - 6, sh[1] + 8]], ink, 2, true); line(g, [[sh[0] + 30, sh[1]], [sh[0] + 16, sh[1] + 7], [sh[0] + 6, sh[1] + 8]], ink, 2, true);
  line(g, [[waist[0] + 2, waist[1] - 4], [waist[0] + 3, waist[1] + 4]], ink, 2.5);

  // tail in a long S
  const tc = spline([[waist[0] + 2, waist[1] + 22], [hip[0] + 14, hip[1] + 10], [hip[0] + 90, hip[1] + 66], [hx + 200, 668], [hx + 285, 715], [hx + 335, 790], [hx + 400, 830], [hx + 465, 812], [hx + 495, 765]], 12);
  const tw = (t) => (t < 0.13 ? 38 + Math.sin((t / 0.13) * PI / 2) * 20 : 10 + 48 * Math.pow(1 - (t - 0.13) / 0.87, 1.35));
  const tr = ribbon(tc, tw), NT = tc.length;
  // fluke
  const te = tc[NT - 1], tp = tc[NT - 4], ta = Math.atan2(te[1] - tp[1], te[0] - tp[0]);
  g.save(); g.translate(te[0], te[1]); g.rotate(ta - 0.1); g.scale(0.95, 0.95);
  for (const s of [-1, 1]) {
    const fl = [[-12, 0], [30, s * 22], [70, s * 70], [120, s * 118], [168, s * 128], [150, s * 96], [150, s * 70], [124, s * 52], [118, s * 26], [84, 0]];
    blob(g, fl); piece(g, grad(g, 0, 0, 150, s * 110, ['#1f8a86', '#58c0a0', '#c8e8a0']), 4.5);
    g.save(); blob(g, fl); g.clip();
    for (let i = 0; i < 9; i++) { const k = i / 8; line(g, [[0, 0], [50 + k * 10, s * (10 + k * 40)], [110 + k * 60, s * (10 + k * 125)]], i % 3 === 0 ? LEAD : 'rgba(10,60,50,0.5)', i % 3 === 0 ? 3 : 2, true); }
    g.restore();
  }
  g.restore();
  // side fins
  for (const [t, s, L] of [[0.22, 1, 0.8], [0.45, -1, 1.0]]) {
    const i = Math.floor(t * NT), a = tr.at(i, s * 0.85), b = tr.at(i + 12, s * 0.85), m1 = tr.at(i + 7, s * (1 + 0.8 * L)), m2 = tr.at(i + 18, s * (1 + 1.3 * L)), m3 = tr.at(i + 14, s * 1.35);
    blob(g, [a, m1, m2, m3, b]); piece(g, grad(g, a[0], a[1], m2[0], m2[1], ['#1f8a86', '#a8e0b0']), 3.5);
    for (let k = 1; k < 5; k++) line(g, [tr.at(i + k * 2, s), m2], 'rgba(5,50,45,0.5)', 2);
  }
  path(g, tr.out); piece(g, grad(g, hip[0], hip[1], te[0], te[1], ['#3aae94', '#1c8a8a', '#1c6290', '#2a9a8a']), 6);
  g.save(); path(g, tr.out); g.clip();
  for (let i = NT - 3; i > 0; i -= 2) {
    const t = i / NT, w = tw(t), a = tc[i], b = tc[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const n = Math.max(2, Math.round(w / 8));
    for (let k = -n - 1; k <= n + 1; k++) {
      const o = (k + ((i >> 1) % 2) * 0.5) / n; if (Math.abs(o) > 1.15) continue;
      const p = tr.at(i, Math.sin(Math.max(-1.1, Math.min(1.1, o)) * 1.3) / Math.sin(1.3)), r = (w / n) * 0.8 + 2.5;
      const c = mixh(ramp(['#8ad8b0', '#3aae94', '#1c7a8c', '#184a78'], (o + 1) / 2 + (R() - 0.5) * 0.15), R() < 0.08 ? '#e8c860' : ramp(['#2aa890', '#3a5aa8', '#2a9a8a'], t), 0.35);
      g.beginPath(); g.arc(p[0], p[1], r, ang - PI / 2, ang + PI / 2); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(5,30,40,0.6)'; g.lineWidth = 1.8; g.stroke();
    }
  }
  line(g, tc.map((_, i) => tr.at(i, 0.8)), 'rgba(0,15,40,0.35)', 20);
  line(g, tc.map((_, i) => tr.at(i, -0.45)), 'rgba(230,255,230,0.22)', 10);
  for (let i = 14; i < NT - 6; i += 14) line(g, [tr.at(i, -1.1), tr.at(i + 3, 0), tr.at(i, 1.1)], 'rgba(10,10,10,0.7)', 3, true);
  g.restore();
  line(g, tr.L, LEAD, 5.5); line(g, tr.R, LEAD, 5.5);
  // scales fading up the waist and a pearl girdle
  for (let i = 0; i < 30; i++) { const o = (R() - 0.5) * 1.9, p = tr.at(1, o), up = R() * R() * 34 * (0.5 + Math.abs(o)); g.beginPath(); g.arc(p[0], p[1] - up, 5 + R() * 3, 0, PI); g.fillStyle = 'rgba(60,170,150,0.75)'; g.fill(); }
  for (let row = 0; row < 2; row++) for (let k = 0; k <= 12; k++) { const o = k / 6 - 1, p = tr.at(2, o * 1.02), sag = (1 - o * o) * (10 + row * 16); pearl(g, p[0] + sag * 0.3, p[1] + sag, row ? 4.5 : 6); }
  { const p = tr.at(2, 0); blob(g, [[p[0] + 3, p[1] + 8], [p[0] + 13, p[1] + 24], [p[0] + 5, p[1] + 36], [p[0] - 5, p[1] + 24]]); piece(g, '#d8405a', 3); }

  // bodice
  const bod = [[sh[0] - 47, sh[1] + 52], [sh[0] - 24, sh[1] + 40], [sh[0] + 1, sh[1] + 56], [sh[0] + 26, sh[1] + 40], [sh[0] + 49, sh[1] + 52], [sh[0] + 44, sh[1] + 88], [waist[0] + 2, waist[1] - 34], [sh[0] - 43, sh[1] + 90]];
  blob(g, bod); piece(g, grad(g, sh[0] - 40, sh[1] + 40, sh[0] + 40, sh[1] + 110, ['#7ad0b0', '#2a9a90', '#1a6a80']), 4);
  g.save(); blob(g, bod); g.clip();
  for (let j = 8; j >= 0; j--) for (let i = -6; i <= 6; i++) { g.beginPath(); g.arc(sh[0] + i * 11 + (j % 2) * 5.5, sh[1] + 44 + j * 9, 7, 0, PI); g.strokeStyle = 'rgba(5,50,50,0.45)'; g.lineWidth = 1.6; g.stroke(); }
  g.restore();
  shell(g, sh[0] - 23, sh[1] + 80, 22, '#fbe4d0', '#dc9480', -0.25); shell(g, sh[0] + 25, sh[1] + 80, 22, '#fbe4d0', '#dc9480', 0.25);
  for (let i = 0; i <= 12; i++) { const a = PI * (0.08 + (0.84 * i) / 12); pearl(g, neck[0] + Math.cos(a) * 22, neck[1] + 16 + Math.sin(a) * 34, 3.8); }
  blob(g, [[neck[0], neck[1] + 52], [neck[0] + 6, neck[1] + 62], [neck[0], neck[1] + 70], [neck[0] - 6, neck[1] + 62]]); piece(g, '#3a8ad8', 2.5);

  // front locks
  strand([[hx - 30, hy - 40], [hx - 52, hy + 20], [hx - 50, hy + 90], [hx - 72, hy + 150], [hx - 62, hy + 220], [hx - 86, hy + 262]], 20);
  strand([[hx + 30, hy - 40], [hx + 56, hy + 20], [hx + 62, hy + 100], [hx + 92, hy + 170], [hx + 96, hy + 240], [hx + 130, hy + 290]], 22);

  // head, three-quarter turn toward her mirror
  g.save(); g.translate(hx, hy); g.rotate(0.1); g.scale(1.08, 1.08);
  const face = [[-4, -50], [22, -44], [34, -18], [34, 6], [28, 26], [16, 42], [6, 48], [-8, 44], [-24, 28], [-34, 4], [-35, -22], [-24, -42]];
  blob(g, face); piece(g, rgrad(g, -6, -4, 4, 58, [skinL, skin, skinD]), 4);
  g.save(); blob(g, face); g.clip();
  g.fillStyle = grad(g, 10, 0, 36, 0, ['rgba(180,100,70,0)', 'rgba(180,100,70,0.4)']); g.fillRect(0, -60, 50, 120);
  for (const x of [-16, 24]) { g.fillStyle = rgrad(g, x, 16, 0, 11, ['rgba(225,110,95,0.4)', 'rgba(225,110,95,0)']); g.fillRect(x - 12, 4, 24, 24); }
  g.restore();
  const eye = (x, w, d) => {
    g.beginPath(); g.moveTo(x - w, 3); g.quadraticCurveTo(x, -5, x + w, 2); g.quadraticCurveTo(x, 7, x - w, 3); g.fillStyle = '#fff6ea'; g.fill();
    circ(g, x + 2, 2, 3.6); g.fillStyle = '#1f6a78'; g.fill(); circ(g, x + 2, 2, 1.7); g.fillStyle = '#10181a'; g.fill(); circ(g, x + 1, 0.8, 1); g.fillStyle = '#fff'; g.fill();
    g.beginPath(); g.moveTo(x - w - (d < 0 ? 3 : 0), 2); g.quadraticCurveTo(x, -6, x + w + (d > 0 ? 3 : 0), 1); g.strokeStyle = '#2a140a'; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.moveTo(x - w * 0.7, 5); g.quadraticCurveTo(x, 8, x + w * 0.8, 4.5); g.strokeStyle = ink; g.lineWidth = 1.2; g.stroke();
    line(g, [[x - w, -9], [x + d * 2, -13], [x + w + 1, -9]], '#8a4a18', 2.6, true);
  };
  eye(-10, 9, -1); eye(19, 7, 1);
  line(g, [[7, 2], [10, 12], [12, 19], [7, 21]], ink, 2.2, true);
  blob(g, [[-2, 30], [4, 27.5], [7, 29], [10, 27.5], [15, 29.5], [7, 35]]); g.fillStyle = '#c04c40'; g.fill();
  line(g, [[-3, 29.5], [7, 31], [16, 29]], '#6a2018', 1.6, true);
  // crown of hair
  const crown = [[-40, 22], [-46, -16], [-34, -50], [-4, -64], [28, -56], [44, -30], [44, 0], [40, 18], [33, -14], [22, -32], [8, -36], [-8, -26], [-26, -16], [-34, 6]];
  blob(g, crown); piece(g, grad(g, -40, -60, 40, 10, [hairL, hair, hairD]), 4);
  g.save(); blob(g, crown); g.clip();
  for (let i = 0; i < 7; i++) line(g, [[8, -36], [-6 - i * 3, -44 - i * 3 + i * 4], [-28 - i * 2, -34 + i * 2], [-40, 10]], i % 3 ? 'rgba(120,55,10,0.55)' : 'rgba(255,240,180,0.5)', 2, true);
  for (let i = 0; i < 5; i++) line(g, [[9, -36], [22 + i * 3, -50 + i * 2], [36 + i * 2, -30], [42, 10]], 'rgba(120,55,10,0.55)', 2, true);
  g.restore();
  for (let i = 0; i < 7; i++) pearl(g, -34 + i * 11, -30 - Math.sin((i / 6) * PI) * 16, 3.8);
  star5(g, -28, -36, 13, '#f0805a', 0.4);
  g.restore();

  // raised arm holding a hand mirror
  const S0 = [sh[0] + 50, sh[1] + 14], E0 = [sh[0] + 118, sh[1] + 78], H0 = [sh[0] + 168, sh[1] - 6];
  g.save(); g.translate(H0[0] + 6, H0[1] - 8); g.rotate(0.3);
  path(g, [[-4, 26], [4, 26], [5, -30], [-5, -30]]); piece(g, '#d8a038', 3);
  ell(g, 0, -64, 30, 38); piece(g, grad(g, -30, -100, 30, -30, ['#f8d878', '#c88828']), 4);
  ell(g, 0, -64, 22, 30); piece(g, grad(g, -20, -90, 20, -35, ['#f4fbff', '#9cc8dc', '#e0f0f4']), 3);
  line(g, [[-10, -78], [6, -60]], 'rgba(255,255,255,0.8)', 4);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; circ(g, Math.cos(a) * 26, -64 + Math.sin(a) * 34, 2.5); g.fillStyle = '#fff4d0'; g.fill(); }
  g.restore();
  limb([S0, [sh[0] + 84, sh[1] + 50], E0, [sh[0] + 146, sh[1] + 40], H0], (t) => 14.5 - t * 6.5 + Math.sin(t * PI * 2) * 1.2);
  circ(g, S0[0] - 3, S0[1] + 2, 13); g.fillStyle = mixh(skin, skinD, 0.45); g.fill();
  g.save(); g.translate(H0[0] + 6, H0[1] - 6); g.rotate(0.3);
  blob(g, [[-10, -10], [8, -12], [11, 0], [8, 12], [-8, 12], [-12, 0]]); piece(g, skin, 3);
  for (const k of [-5, 1, 7]) line(g, [[-4, k], [9, k]], ink, 1.4);
  g.restore();
  for (const k of [0, 7]) line(g, [[H0[0] - 22 + k * 0.5, H0[1] + 18 - k], [H0[0] - 6 + k * 0.5, H0[1] + 28 - k]], '#e8b040', 5);

  // surf breaking over the foot of the rock
  for (let row = 0; row < 3; row++) {
    const y0 = 858 + row * 22, x0 = 120 - row * 80, x1 = 960 + row * 200, top = [];
    for (let x = x0; x <= x1; x += 26) { const env = Math.sin(((x - x0) / (x1 - x0)) * PI); top.push([x, y0 + 40 * (1 - env) - (row ? 0 : 18 * env) + ((x / 26) % 2 < 1 ? -8 : 6) * (0.5 + R())]); }
    const sm = spline(top, 3);
    path(g, [...sm, [x1, H + 20], [x0, H + 20]]);
    piece(g, grad(g, 0, y0 - 20, 0, y0 + 50, row === 0 ? ['#f6fcf8', '#b4dcd8'] : row === 1 ? ['#c4e4e0', '#6aaab4'] : ['#7ab8c0', '#2f7a94']), 3.5);
    for (let i = 3; i < sm.length - 6; i += 6) { const p = sm[i]; g.beginPath(); g.arc(p[0], p[1] + 14, 9, PI * 1.1, PI * 2.3); g.strokeStyle = 'rgba(40,90,110,0.55)'; g.lineWidth = 2.5; g.stroke(); if (i % 12 === 3) line(g, [p, [p[0] + 10, p[1] + 40]], LEAD, 2.5); }
  }

  // antique glass texture
  mottle(g, W, H, R, 600, 0.07, 50);
  for (let i = 0; i < 500; i++) { circ(g, R() * W, R() * H, 0.8 + R() * 1.6); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill(); }

  // border following the arch
  const A = mermaidArch(48).map(([u, v]) => [(u + 0.5) * W, (1 - v) * H]);
  const inset = (d) => A.map((p, i) => { const a = A[Math.max(0, i - 1)], b = A[Math.min(A.length - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); dx /= l; dy /= l; let x = p[0] - dy * d, y = p[1] + dx * d; if (i === 0 || i === A.length - 1) y = H - d; return [x, y]; });
  const BW = 44, I = inset(BW);
  g.beginPath(); g.rect(0, 0, W, H); I.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = '#14285a'; g.fill('evenodd');
  const bc = (i) => (i % 6 === 0 ? '#b8322a' : i % 2 ? '#1c468c' : '#227a80');
  const cellB = (q, i) => { path(g, q); const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2; glassP(g, () => path(g, q), bc(i), cx, cy, 34, 3.5); if (i % 6 === 3) pearl(g, cx, cy, 8); else if (i % 6 === 0) { path(g, [[cx, cy - 10], [cx + 8, cy], [cx, cy + 10], [cx - 8, cy]]); piece(g, '#e8b040', 2.5); } };
  for (let i = 1; i < A.length - 2; i++) cellB([A[i], A[i + 1], I[i + 1], I[i]], i);
  const side = (H - BW - H / 2) / 8;
  for (let k = 0; k < 8; k++) for (const x of [0, W - BW]) { const y = H / 2 + k * side; cellB([[x, y], [x + BW, y], [x + BW, y + side], [x, y + side]], k + 2); }
  for (let k = 0; k < 24; k++) { const x = (k * W) / 24; cellB([[x, H - BW], [x + W / 24, H - BW], [x + W / 24, H], [x, H]], k); }
  path(g, inset(BW + 8)); g.strokeStyle = '#d8a040'; g.lineWidth = 10; g.stroke();
  path(g, I); g.strokeStyle = LEAD; g.lineWidth = 6; g.stroke();
  path(g, inset(BW + 14)); g.lineWidth = 4; g.stroke();
  path(g, A); g.lineWidth = 14; g.stroke();
}

function seaLight(g, W, H, v) {
  const R = rng('sea' + v), hz = 400;
  flow(g, 0, W, 10, (x, r) => (r / 10) * (hz + 10) + (r && r < 10 ? Math.sin(x * 0.015 + r) * 10 : 0), R, (x, y, t, R) => (v ? ramp(['#101c48', '#1c3470', '#3a5a98', '#8a7aa0', '#d89a80'], t + (R() - 0.5) * 0.1) : SKY(t + (R() - 0.5) * 0.1)), { w: 90 });
  if (v) {
    for (let i = 0; i < 9; i++) star5(g, 60 + R() * 260, 90 + R() * 230, 6 + R() * 7, '#f8e090', R());
    circ(g, W / 2, 210, 84); piece(g, rgrad(g, W / 2, 210, 50, 84, ['#5a7ab8', '#2c4888']), 4);
    circ(g, W / 2, 210, 56); piece(g, rgrad(g, W / 2 - 15, 195, 5, 60, ['#fffbe8', '#e8d8a8']), 4);
    g.save(); circ(g, W / 2, 210, 54); g.clip(); circ(g, W / 2 + 26, 198, 48); piece(g, '#3a5a98', 4); g.restore();
  } else {
    sunburst(g, W / 2, 220, 44, 108, 16, R, '#f2c25a', '#e08a40'); circ(g, W / 2, 220, 46); piece(g, rgrad(g, W / 2, 220, 5, 46, ['#fff4c8', '#f0b040']), 4);
  }
  waves(g, 0, W, hz, H + 60, 12, R, 10);
  line(g, [[0, hz], [W, hz]], LEAD, 5);
  for (let i = 0; i < 5; i++) kelp(g, 60 + i * 66, H, 180 + R() * 200, R, ['#3f7f48', '#7a8a3a', '#2f6f5a'][i % 3]);
  // leaping dolphin
  g.save(); if (!v) { g.translate(W, 0); g.scale(-1, 1); }
  const c = spline([[312, 575], [290, 530], [240, 490], [175, 492], [120, 540], [95, 610], [92, 665]], 8);
  const rb = ribbon(c, (t) => (t < 0.06 ? 5 + t * 60 : t < 0.3 ? 12 + 22 * Math.sin(((t - 0.06) / 0.24) * PI / 2) : 6 + 28 * Math.pow(1 - (t - 0.3) / 0.7, 1.1)));
  const c1 = v ? '#8aa8c8' : '#f0a080', c2 = v ? '#2c4a80' : '#b83a3a';
  const e = c[c.length - 1];
  blob(g, [[e[0], e[1] - 10], [e[0] - 50, e[1] + 40], [e[0], e[1] + 22], [e[0] + 50, e[1] + 40]]); piece(g, c2, 4);
  { const a = rb.at(18, 0.8), b = rb.at(27, 0.8), m = rb.at(30, 2.0); blob(g, [a, rb.at(23, 1.6), m, b]); piece(g, c2, 4); }
  path(g, rb.out); piece(g, c2, 5);
  g.save(); path(g, rb.out); g.clip();
  line(g, c.map((_, i) => rb.at(i, -0.6)), mixh(c1, '#ffffff', 0.4), 26); line(g, c.map((_, i) => rb.at(i, 0.1)), c1, 16);
  for (let i = 13; i < c.length - 4; i += 7) line(g, [rb.at(i, -1.2), rb.at(i + 2, 0), rb.at(i, 1.2)], 'rgba(10,10,20,0.6)', 3, true);
  g.restore(); path(g, rb.out); g.strokeStyle = LEAD; g.lineWidth = 5; g.stroke();
  circ(g, c[8][0], c[8][1] - 2, 4.5); g.fillStyle = LEAD; g.fill();
  for (let i = 0; i < 10; i++) { circ(g, 70 + R() * 60 + (i % 2) * 200, 640 + R() * 60, 4 + R() * 6); piece(g, '#e8fbf6', 2.5); }
  g.restore();
  fish(g, W / 2 + (v ? 30 : -30), 770, 0.9, v ? PI : 0, '#f5d060', '#d88a2a');
  shell(g, W / 2, 890, 56, '#f6d8c0', '#d08068');
  mottle(g, W, H, R, 160, 0.07, 40);
  const bc = (i) => (i % 6 === 0 ? '#b8322a' : i % 2 ? '#1c468c' : '#227a80');
  for (let k = 0; k < 20; k++) for (const x of [0, W - 28]) { g.beginPath(); g.rect(x, (k * H) / 20, 28, H / 20); piece(g, bc(k), 3.5); }
  for (let k = 0; k < 8; k++) { g.beginPath(); g.rect((k * W) / 8, H - 28, W / 8, 28); piece(g, k % 2 ? '#d8a040' : '#1c468c', 3.5); }
}

function rose(g, W) {
  const R = rng('rose'), c = W / 2;
  g.fillStyle = '#223'; g.fillRect(0, 0, W, W);
  const ring = (r0, r1, n, cols, off = 0) => { for (let i = 0; i < n; i++) { const a0 = off + (i / n) * TAU, a1 = off + ((i + 1) / n) * TAU; g.beginPath(); g.arc(c, c, r0, a0, a1); g.arc(c, c, r1, a1, a0, true); g.closePath(); const k = cols[i % cols.length]; piece(g, rgrad(g, c, c, r0, r1, [mixh(k, '#ffffff', 0.25), mixh(k, '#000000', 0.2)]), 4); } };
  ring(200, 256, 32, ['#d8c890', '#b8c8b0']);
  ring(110, 205, 12, ['#2f5f9a', '#3f7a6a']);
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; g.save(); g.translate(c + Math.cos(a) * 158, c + Math.sin(a) * 158); g.rotate(a); blob(g, [[-40, 0], [0, -24], [40, 0], [0, 24]]); piece(g, i % 2 ? '#e8b850' : '#c8483a', 4); circ(g, 0, 0, 9); piece(g, '#f8f0d8', 3); g.restore(); }
  ring(70, 112, 16, ['#e8c060', '#f0e0b0']);
  circ(g, c, c, 72); piece(g, rgrad(g, c, c, 5, 72, ['#fff6d8', '#f0d090']), 5);
  // healer's emblem: crossed bone and wand
  g.save(); g.translate(c, c);
  g.rotate(0.7); path(g, [[-4, -55], [4, -55], [6, 55], [-6, 55]]); piece(g, '#8a5a2a', 3);
  g.rotate(-1.4); path(g, [[-7, -40], [7, -40], [7, 40], [-7, 40]]); for (const s of [-1, 1]) for (const q of [-1, 1]) { g.moveTo(q * 8 + 10, s * 44); g.arc(q * 8, s * 44, 10, 0, TAU); }
  g.fillStyle = '#fbf6e8'; g.fill(); g.strokeStyle = LEAD; g.lineWidth = 3; g.stroke(); g.fillRect(-6, -42, 12, 84);
  g.restore();
  circ(g, c, c, 252); g.strokeStyle = LEAD; g.lineWidth = 10; g.stroke();
  mottle(g, W, W, R, 120, 0.07, 30);
}
function wardLight(g, W, H) {
  const R = rng('ward');
  g.fillStyle = '#b8b49a'; g.fillRect(0, 0, W, H);
  const s = 36;
  for (let j = -1; j < H / (s * 0.75) + 1; j++) for (let i = -1; i < W / s + 1; i++) {
    const x = i * s + (((j % 2) + 2) % 2) * s / 2, y = j * s * 0.75;
    path(g, [[x, y - s * 0.75], [x + s / 2, y], [x, y + s * 0.75], [x - s / 2, y]]);
    const c = mixh(mixh('#cfc8a8', '#a9b8a8', R()), '#8a8468', R() * 0.3); piece(g, c, 2.5);
    for (let k = 0; k < 4; k++) { const a = k * PI / 2; ell(g, x + Math.cos(a) * 5, y + Math.sin(a) * 6, 4, 2.5, a); g.fillStyle = 'rgba(110,90,50,0.45)'; g.fill(); }
  }
  for (const sg of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) pts.push([W / 2 + sg * (40 + Math.sin(i * 1.1) * 30), H - i * 44]); line(g, pts, 'rgba(90,70,40,0.5)', 3, true); pts.forEach((p, i) => { ell(g, p[0] + (i % 2 ? 12 : -12), p[1], 11, 6, i); g.strokeStyle = 'rgba(90,70,40,0.5)'; g.lineWidth = 2; g.stroke(); }); }
  for (let k = 0; k < 16; k++) for (const x of [0, W - 26]) { g.beginPath(); g.rect(x, k * 32, 26, 32); piece(g, k % 4 === 0 ? '#c89a40' : k % 2 ? '#8a3428' : '#34507a', 3); }
  for (const y of [120, 400]) for (let k = 1; k < 9; k++) { g.beginPath(); g.rect(k * 25.6, y, 25.6, 16); piece(g, k % 2 ? '#c89a40' : '#3f6a58', 3); }
  const cx = W / 2, cy = 268;
  const ves = (w, h) => { g.beginPath(); g.moveTo(cx, cy - h); g.quadraticCurveTo(cx + w * 1.9, cy, cx, cy + h); g.quadraticCurveTo(cx - w * 1.9, cy, cx, cy - h); g.closePath(); };
  ves(92, 124); piece(g, '#b88a38', 4); ves(78, 108); piece(g, rgrad(g, cx, cy, 10, 110, ['#4a6a9a', '#22386a']), 4);
  g.save(); ves(78, 108); g.clip();
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; line(g, [[cx, cy], [cx + Math.cos(a) * 130, cy + Math.sin(a) * 130]], LEAD, 2.5); }
  line(g, [[cx, cy + 90], [cx - 4, cy], [cx, cy - 70]], '#1a2a14', 8, true); line(g, [[cx, cy + 90], [cx - 4, cy], [cx, cy - 70]], '#6a9a50', 4, true);
  for (let i = 0; i < 4; i++) for (const sg of [-1, 1]) { const y = cy + 60 - i * 26, L = 46 - i * 7; blob(g, [[cx, y], [cx + sg * L * 0.5, y - 22], [cx + sg * L, y - 20], [cx + sg * L * 0.55, y - 2]]); piece(g, i % 2 ? '#5f9a58' : '#7aa860', 3); }
  for (const [dx, dy] of [[0, -72], [-20, -50], [20, -52], [-10, -30], [12, -28]]) { for (let k = 0; k < 5; k++) { const a = k * TAU / 5; circ(g, cx + dx + Math.cos(a) * 7, cy + dy + Math.sin(a) * 7, 6); piece(g, '#e8c8d0', 1.8); } circ(g, cx + dx, cy + dy, 4); g.fillStyle = '#d8a030'; g.fill(); }
  g.restore();
  for (const y of [70, 465]) { circ(g, cx, y, 30); piece(g, '#8a3428', 4); star5(g, cx, y, 20, '#d8b050', -PI / 2); }
  mottle(g, W, H, R, 80, 0.08, 30);
}

// ------------------------------------------------------------------ paper & dials
function paper(g, W, H, R, base = '#d9c9a4') {
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  mottle(g, W, H, R, 60, 0.06, 50);
  g.fillStyle = rgrad(g, W / 2, H / 2, Math.min(W, H) * 0.3, Math.max(W, H) * 0.75, ['rgba(90,60,20,0)', 'rgba(90,60,20,0.45)']); g.fillRect(0, 0, W, H);
}
function scribble(g, x, y, w, n, R, lh = 9, col = 'rgba(50,35,20,0.7)') {
  g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
  for (let i = 0; i < n; i++) { let xx = x; const end = x + w * (i === n - 1 ? 0.5 : 0.85 + R() * 0.15); while (xx < end) { const l = 8 + R() * 22; g.moveTo(xx, y + i * lh); for (let k = 0; k < l; k += 3) g.lineTo(xx + k, y + i * lh + (R() - 0.5) * 4); xx += l + 6; } }
  g.stroke();
}
function text(g, s, x, y, size, col = '#3a2a18', font = 'Georgia, serif', style = 'italic') { g.font = `${style} ${size}px ${font}`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }

function dial(g, W) {
  const c = W / 2;
  g.fillStyle = '#6a5028'; g.fillRect(0, 0, W, W);
  circ(g, c, c, 126); g.fillStyle = rgrad(g, c, c, 20, 126, ['#efe6cc', '#d8cba8', '#a89870']); g.fill();
  g.strokeStyle = '#2a2018'; g.lineWidth = 2; circ(g, c, c, 112); g.stroke(); circ(g, c, c, 104); g.stroke(); circ(g, c, c, 74); g.stroke();
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, r0 = i % 5 ? 106 : 102; line(g, [[c + Math.cos(a) * r0, c + Math.sin(a) * r0], [c + Math.cos(a) * 112, c + Math.sin(a) * 112]], '#2a2018', i % 5 ? 1.5 : 3.5); }
  const N = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  N.forEach((s, i) => { g.save(); g.translate(c, c); g.rotate((i / 12) * TAU); text(g, s, 0, -89, 19, '#1e1810', 'Georgia, serif', 'bold'); g.restore(); });
  circ(g, c, c, 70); g.fillStyle = rgrad(g, c, c, 5, 70, ['#c8a860', '#9a7a40']); g.fill();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; line(g, [[c + Math.cos(a) * 20, c + Math.sin(a) * 20], [c + Math.cos(a) * 66, c + Math.sin(a) * 66]], 'rgba(70,50,20,0.4)', 1.5); }
  circ(g, c, c - 38, 16); g.fillStyle = '#e8dcc0'; g.fill(); g.strokeStyle = '#2a2018'; g.lineWidth = 1.5; g.stroke();
}
function moonDial(g, W) {
  const c = W / 2, R = rng('moon');
  g.fillStyle = rgrad(g, c, c, 10, c, ['#2a3a6a', '#101830']); g.fillRect(0, 0, W, W);
  for (let i = 0; i < 60; i++) { circ(g, R() * W, R() * W, R() * 1.8 + 0.5); g.fillStyle = '#e8d090'; g.fill(); }
  for (const s of [-1, 1]) { circ(g, c + s * 55, c, 28); g.fillStyle = rgrad(g, c + s * 55 - 8, c - 8, 2, 30, ['#fff0b0', '#c89838']); g.fill(); circ(g, c + s * 55 - 8, c - 5, 3); g.fillStyle = '#6a4a18'; g.fill(); circ(g, c + s * 55 + 8, c - 5, 3); g.fill(); g.beginPath(); g.arc(c + s * 55, c + 4, 10, 0.3, PI - 0.3); g.strokeStyle = '#6a4a18'; g.lineWidth = 2.5; g.stroke(); }
}
function crest(g, W) {
  const c = W / 2;
  g.fillStyle = '#2a1c12'; g.fillRect(0, 0, W, W);
  const sh = () => { g.beginPath(); g.moveTo(48, 36); g.lineTo(208, 36); g.lineTo(208, 120); g.quadraticCurveTo(208, 200, 128, 236); g.quadraticCurveTo(48, 200, 48, 120); g.closePath(); };
  g.save(); sh(); g.clip();
  [['#8a1e18', 0, 0], ['#1f5a34', 1, 0], ['#c8962a', 0, 1], ['#24407a', 1, 1]].forEach(([k, i, j]) => { g.fillStyle = k; g.fillRect(i * c, j * 125, c, 140); });
  g.fillStyle = 'rgba(230,190,90,0.85)';
  for (const [x, y] of [[88, 80], [168, 80], [92, 165], [164, 165]]) { star5(g, x, y, 20, '#d8b050', -PI / 2); }
  g.restore();
  sh(); g.strokeStyle = '#d8b050'; g.lineWidth = 8; g.stroke();
  line(g, [[c, 36], [c, 236]], '#d8b050', 5); line(g, [[48, 125], [208, 125]], '#d8b050', 5);
  g.fillStyle = '#e8dcc0'; g.fillRect(c - 26, 99, 52, 52); g.strokeStyle = '#d8b050'; g.lineWidth = 4; g.strokeRect(c - 26, 99, 52, 52);
  text(g, 'H', c, 127, 44, '#2a1c12', 'Georgia, serif', 'bold');
}
function herb(g, W, H, v) {
  const R = rng('herb' + v); paper(g, W, H, R);
  g.strokeStyle = 'rgba(60,40,20,0.6)'; g.lineWidth = 2; g.strokeRect(12, 12, W - 24, H - 24);
  text(g, v ? 'Artemisia' : 'Dictamnus', W / 2, 36, 24);
  const cx = W / 2;
  line(g, [[cx, 290], [cx - 6, 200], [cx + 5, 130], [cx, 80]], '#4a5a2a', 4, true);
  for (let i = 0; i < 6; i++) line(g, [[cx, 285], [cx + (R() - 0.5) * 30, 300], [cx + (R() - 0.5) * 70, 318]], '#6a4a2a', 2, true);
  for (let i = 0; i < 7; i++) {
    const y = 270 - i * 26, s = i % 2 ? 1 : -1, L = 70 - i * 6;
    g.save(); g.translate(cx, y); g.rotate(s > 0 ? -0.5 : PI + 0.5);
    if (v) for (let k = 0; k < 5; k++) { ell(g, 12 + k * L / 5, (k % 2 ? 7 : -7), 11, 5, k % 2 ? 0.6 : -0.6); g.fillStyle = 'rgba(110,130,100,0.8)'; g.fill(); g.strokeStyle = '#3a4a30'; g.lineWidth = 1.2; g.stroke(); }
    else { blob(g, [[0, 0], [L * 0.4, -14], [L, 0], [L * 0.4, 14]]); g.fillStyle = 'rgba(90,120,50,0.8)'; g.fill(); g.strokeStyle = '#34401c'; g.lineWidth = 1.5; g.stroke(); line(g, [[0, 0], [L, 0]], '#34401c', 1.2); }
    g.restore();
  }
  for (let i = 0; i < (v ? 14 : 5); i++) {
    const x = cx + (R() - 0.5) * (v ? 50 : 60), y = 70 + R() * (v ? 60 : 40);
    if (v) { circ(g, x, y, 5); g.fillStyle = '#c8a040'; g.fill(); g.strokeStyle = '#6a5020'; g.lineWidth = 1; g.stroke(); }
    else { for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; ell(g, x + Math.cos(a) * 8, y + Math.sin(a) * 8, 8, 5, a); g.fillStyle = 'rgba(190,110,140,0.85)'; g.fill(); g.strokeStyle = '#6a3040'; g.lineWidth = 1; g.stroke(); } circ(g, x, y, 3); g.fillStyle = '#d8b040'; g.fill(); }
  }
  scribble(g, 26, 120, 50, 6, R); scribble(g, W - 76, 200, 50, 6, R); scribble(g, 60, 326, 136, 1, R);
}
function anat(g, W, H) {
  const R = rng('anat'); paper(g, W, H, R, '#d6c49c');
  g.strokeStyle = 'rgba(60,40,20,0.6)'; g.lineWidth = 2; g.strokeRect(10, 10, W - 20, H - 20);
  text(g, 'De Ossibus', W / 2, 30, 22);
  const cx = W / 2, B = '#5a3a22';
  const bone = (a, b, w = 4) => { line(g, [a, b], B, w + 2.5); line(g, [a, b], '#efe4c8', w - 0.5); for (const p of [a, b]) { circ(g, p[0], p[1], w * 0.8); g.fillStyle = '#efe4c8'; g.fill(); g.strokeStyle = B; g.lineWidth = 1.3; g.stroke(); } };
  ell(g, cx, 72, 17, 20); g.fillStyle = '#efe4c8'; g.fill(); g.strokeStyle = B; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#efe4c8'; g.fillRect(cx - 10, 86, 20, 12); g.strokeRect(cx - 10, 88, 20, 10);
  for (const s of [-1, 1]) { circ(g, cx + s * 7, 73, 4.5); g.fillStyle = B; g.fill(); }
  for (let i = 0; i < 14; i++) { g.fillStyle = '#efe4c8'; g.fillRect(cx - 4, 100 + i * 7, 8, 5); g.strokeStyle = B; g.lineWidth = 1; g.strokeRect(cx - 4, 100 + i * 7, 8, 5); }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const y = 118 + i * 8, w = 22 + Math.sin((i / 7) * PI) * 10; line(g, [[cx, y], [cx + s * w, y + 4], [cx + s * (w - 6), y + 14]], B, 2.5, true); }
  for (const s of [-1, 1]) {
    bone([cx + s * 4, 110], [cx + s * 38, 114], 3); bone([cx + s * 40, 118], [cx + s * 52, 165], 4); bone([cx + s * 53, 170], [cx + s * 62, 212], 3.5);
    for (let k = 0; k < 4; k++) line(g, [[cx + s * 62, 214], [cx + s * (60 + k * 4), 232]], B, 1.8);
    blob(g, [[cx, 196], [cx + s * 28, 186], [cx + s * 26, 210], [cx + s * 6, 220]]); g.fillStyle = '#efe4c8'; g.fill(); g.strokeStyle = B; g.lineWidth = 1.8; g.stroke();
    bone([cx + s * 18, 216], [cx + s * 20, 270], 5); bone([cx + s * 20, 276], [cx + s * 20, 326], 4); bone([cx + s * 20, 330], [cx + s * 34, 334], 3);
    line(g, [[cx + s * 30, 140 + s * 10], [cx + s * 80, 120 + s * 10]], 'rgba(120,30,20,0.6)', 1.2);
  }
  scribble(g, 20, 60, 50, 7, R); scribble(g, W - 70, 250, 50, 7, R); scribble(g, 20, 260, 60, 5, R);
}
function notice(g, W, H) {
  const R = rng('notice'); g.fillStyle = '#6a4a2c'; g.fillRect(0, 0, W, H); mottle(g, W, H, R, 80, 0.15, 12);
  for (let i = 0; i < 11; i++) {
    const x = 30 + (i % 4) * 62 + (R() - 0.5) * 14, y = 36 + Math.floor(i / 4) * 60 + (R() - 0.5) * 10, w = 44 + R() * 20, h = 50 + R() * 20;
    g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 0.25);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-w / 2 + 3, -h / 2 + 3, w, h);
    g.fillStyle = ['#e0d4b4', '#d8c8a0', '#c8b8c0', '#e8e0c8', '#c8d0b8'][i % 5]; g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = ['#7a2018', '#203a6a', '#2a2a2a'][i % 3]; g.fillRect(-w / 2 + 6, -h / 2 + 8, w - 12, 5);
    scribble(g, -w / 2 + 6, -h / 2 + 22, w - 14, Math.floor((h - 28) / 7), R, 7);
    circ(g, 0, -h / 2 + 4, 3); g.fillStyle = '#b02a20'; g.fill();
    g.restore();
  }
}
function ooo(g, W, H) {
  const R = rng('ooo'); g.fillStyle = '#b8ab8a'; g.fillRect(0, 0, W, H); mottle(g, W, H, R, 80, 0.15, 30);
  g.strokeStyle = '#5a1a14'; g.lineWidth = 5; g.strokeRect(10, 10, W - 20, H - 20);
  text(g, 'OUT OF', W / 2, 58, 44, '#6a1a14', 'Georgia, serif', 'bold'); text(g, 'ORDER', W / 2, 108, 50, '#6a1a14', 'Georgia, serif', 'bold');
  for (let i = 0; i < 8; i++) { const x = R() * W; g.fillStyle = grad(g, 0, 0, 0, H, ['rgba(60,50,20,0.4)', 'rgba(60,50,20,0)']); g.fillRect(x, 0, 6 + R() * 14, H); }
}
function news(g, W, H) {
  const R = rng('news'); paper(g, W, H, R, '#d8d0bc');
  text(g, 'The Daily Prophet', W / 2, 26, 25, '#1e1a16', 'Georgia, serif', 'bold');
  line(g, [[14, 44], [W - 14, 44]], '#1e1a16', 2);
  g.fillStyle = '#2a2622'; g.fillRect(20, 54, W - 40, 12);
  g.fillStyle = grad(g, 0, 76, 0, 180, ['#8a8478', '#4a463e']); g.fillRect(20, 76, 130, 104);
  circ(g, 85, 118, 18); g.fillStyle = '#b8b0a0'; g.fill(); path(g, [[60, 108], [88, 78], [110, 108]]); g.fillStyle = '#2a2622'; g.fill(); ell(g, 85, 180, 40, 40); g.fill();
  g.fillStyle = '#d8d0bc'; g.fillRect(20, 180, 130, 50);
  scribble(g, 160, 80, 76, 14, R, 7.5); for (let i = 0; i < 3; i++) scribble(g, 20 + i * 75, 196, 66, 15, R, 7.5);
}
function chess(g, W) {
  g.fillStyle = '#3a2414'; g.fillRect(0, 0, W, W);
  const s = (W - 32) / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#4a2c18' : '#c8b088'; g.fillRect(16 + i * s, 16 + j * s, s, s); }
  g.strokeStyle = '#b08a40'; g.lineWidth = 3; g.strokeRect(12, 12, W - 24, W - 24);
}
function sign(g, W, H) {
  const R = rng('sign'); g.fillStyle = '#1f2a24'; g.fillRect(0, 0, W, H); mottle(g, W, H, R, 60, 0.08, 30);
  g.strokeStyle = '#c8a050'; g.lineWidth = 5; g.strokeRect(12, 12, W - 24, H - 24); g.lineWidth = 1.5; g.strokeRect(22, 22, W - 44, H - 44);
  text(g, 'SILENCE', W / 2, 80, 46, '#d8b868', 'Georgia, serif', 'bold');
  text(g, 'in the Infirmary', W / 2, 128, 26, '#d8c8a0');
  text(g, 'By order of the Matron', W / 2, 170, 17, '#b8a880');
}
function labels(g, W, H) {
  const R = rng('labels'); const names = ['Dittany', 'Skele-Gro', 'Pepperup', 'Murtlap', 'Wiggenweld', 'Mandrake', 'Calming', 'Sleep', 'Burn Salve', 'Antidote', 'Blood Rep.', 'Feverfew', 'Valerian', 'Comfrey', 'Yarrow', 'Willow'];
  for (let i = 0; i < 16; i++) {
    const x = (i % 8) * 128, y = Math.floor(i / 8) * 112;
    g.fillStyle = mixh('#e4d8b8', '#c8b48a', R()); g.fillRect(x, y, 128, 112);
    g.strokeStyle = ['#7a2a20', '#2a4a6a', '#2a5a3a', '#4a3a20'][i % 4]; g.lineWidth = 4; g.strokeRect(x + 8, y + 10, 112, 92);
    text(g, names[i], x + 64, y + 46, 19, '#2a2018'); scribble(g, x + 24, y + 70, 80, 2, R, 10);
  }
}

// ------------------------------------------------------------------ paintings
function strokes(g, W, H, R, n, colAt, len = 14, a = 0.25) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H, an = (R() - 0.5) * 0.6; g.strokeStyle = colAt(x, y); g.globalAlpha = a; g.lineWidth = 2 + R() * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * len, y + Math.sin(an) * len); g.stroke(); }
  g.globalAlpha = 1;
}
/** Re-lay the picture as loose brush dabs sampled from itself. */
function painterly(g, W, H, R, n = 2500, len = 8) {
  const img = g.getImageData(0, 0, W, H).data;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = Math.floor(R() * W), y = Math.floor(R() * H), o = (y * W + x) * 4, k = 0.9 + R() * 0.2;
    g.strokeStyle = `rgba(${img[o] * k | 0},${img[o + 1] * k | 0},${img[o + 2] * k | 0},0.55)`;
    const l = len * (0.5 + R()), an = (R() - 0.5) * 1.2; g.lineWidth = 1.5 + R() * len * 0.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke();
  }
}
function ridge(g, W, H, y, amp, R, col, f = 0.01) { const ph = R() * 9, ph2 = R() * 9; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, y - amp * (0.5 + 0.3 * Math.sin(x * f + ph) + 0.15 * Math.sin(x * f * 3.1 + ph2) + 0.05 * Math.sin(x * f * 9 + ph))); g.lineTo(W, H); g.fillStyle = col; g.fill(); }
function glowAt(g, x, y, r, c, a = 0.5) { g.fillStyle = rgrad(g, x, y, 0, r, [`rgba(${c},${a})`, `rgba(${c},0)`]); g.fillRect(x - r, y - r, r * 2, r * 2); }
function tree(g, x, y, s, R, c1, c2) {
  line(g, [[x, y], [x + 4 * s, y - 60 * s], [x - 6 * s, y - 110 * s]], '#2a1e14', 9 * s, true);
  for (const d of [-1, 1]) line(g, [[x, y - 70 * s], [x + d * 25 * s, y - 95 * s], [x + d * 40 * s, y - 120 * s]], '#2a1e14', 4 * s, true);
  const clumps = Array.from({ length: 14 }, () => { const a = R() * TAU, r = Math.sqrt(R()) * 42 * s; return [x + Math.cos(a) * r * 1.1, y - 118 * s + Math.sin(a) * r * 0.85, (20 + R() * 14) * s]; });
  clumps.sort((a, b) => b[1] - a[1]);
  for (const [cx, cy, cr] of clumps) for (let i = 0; i < 70; i++) {
    const a = R() * TAU, r = Math.sqrt(R()) * cr, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * 0.8;
    const l = Math.max(0, Math.min(1, 0.45 + (px - cx) / cr * 0.35 - (py - cy) / cr * 0.45 + (R() - 0.5) * 0.4));
    ell(g, px, py, (3 + R() * 5) * s, (2 + R() * 3) * s, R() * 3); g.fillStyle = mixh(c1, c2, l); g.fill();
  }
}
function clouds(g, W, y0, y1, R, n, dark, light) {
  for (let i = 0; i < n; i++) {
    const x = R() * W, y = y0 + R() * (y1 - y0), w = 40 + R() * 80;
    for (let k = 0; k < 14; k++) { const px = x + (R() - 0.5) * w * 1.6, py = y + (R() - 0.5) * w * 0.3; glowAt(g, px, py + 6, w * 0.35, dark, 0.25); glowAt(g, px + 4, py - 4, w * 0.28, light, 0.22); }
  }
}
function varnish(g, W, H, R) {
  g.fillStyle = 'rgba(120,80,20,0.12)'; g.fillRect(0, 0, W, H);
  g.fillStyle = rgrad(g, W / 2, H / 2, H * 0.3, W * 0.7, ['rgba(60,40,10,0.0)', 'rgba(20,12,4,0.65)']); g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(20,12,5,0.1)'; g.lineWidth = 1; for (let i = 0; i < 50; i++) { let x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 30; y += (R() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
}
function land1(g, W, H) {
  const R = rng('land1');
  g.fillStyle = grad(g, 0, 0, 0, H * 0.65, ['#46566a', '#9a9a88', '#e2c08a']); g.fillRect(0, 0, W, H);
  glowAt(g, 400, 170, 200, '255,225,160', 0.6);
  clouds(g, W, 30, 130, R, 9, '90,90,100', '250,225,180');
  ridge(g, W, H, 215, 100, R, grad(g, 0, 120, 0, 220, ['#8a8490', '#b0a090']), 0.012); ridge(g, W, H, 232, 60, R, '#64685a', 0.02);
  // castle on a crag
  path(g, [[240, 240], [262, 205], [275, 180], [300, 168], [385, 166], [405, 190], [430, 240]]); g.fillStyle = grad(g, 250, 0, 420, 0, ['#3a3634', '#6a5c4c']); g.fill();
  for (const [x, w, h] of [[282, 16, 46], [298, 44, 32], [340, 14, 78], [356, 22, 50], [316, 11, 62], [376, 12, 36]]) {
    g.fillStyle = grad(g, x, 0, x + w, 0, ['#4a4440', '#9a8468']); g.fillRect(x, 172 - h, w, h);
    path(g, [[x - 2, 172 - h], [x + w / 2, 172 - h - w * 1.3], [x + w + 2, 172 - h]]); g.fillStyle = '#3c3c44'; g.fill();
  }
  g.fillStyle = '#f0c070'; for (let i = 0; i < 16; i++) g.fillRect(286 + R() * 95, 125 + R() * 42, 2, 4);
  g.fillStyle = grad(g, 0, 225, 0, 310, ['#c8b088', '#6a6c64', '#3a4040']); g.fillRect(0, 230, W, 90);
  g.fillStyle = 'rgba(50,45,40,0.35)'; g.fillRect(270, 232, 130, 30);
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,235,190,0.25)'; g.fillRect(R() * W, 234 + R() * 70, 8 + R() * 30, 1.5); }
  ridge(g, W, H, 330, 60, R, grad(g, 0, 280, 0, 350, ['#5a5a30', '#2e2c1a']), 0.008); ridge(g, W, H, 365, 40, R, '#26221a', 0.015);
  painterly(g, W, H, R, 3000, 10);
  tree(g, 80, 325, 1.6, R, '#161c10', '#7a7438'); tree(g, 180, 312, 0.8, R, '#1a2012', '#6a6a36'); tree(g, 475, 335, 1.1, R, '#161c10', '#5e5c30');
  varnish(g, W, H, R);
}
function land2(g, W, H) {
  const R = rng('land2');
  g.fillStyle = grad(g, 0, 0, 0, H * 0.6, ['#262e3a', '#5e6668', '#c0b090']); g.fillRect(0, 0, W, H);
  glowAt(g, 340, 150, 160, '255,238,200', 0.8);
  clouds(g, W, 10, 120, R, 12, '25,30,40', '150,145,130');
  g.fillStyle = grad(g, 0, 200, 0, H, ['#7a7a6c', '#2e3a38', '#121a1a']); g.fillRect(0, 200, W, H - 200);
  for (let i = 0; i < 260; i++) { const y = 204 + Math.pow(R(), 1.3) * 150, x = R() * W, k = (y - 200) / 150; line(g, [[x, y], [x + 12 + k * 30, y - 3 - k * 8], [x + 26 + k * 60, y]], R() < 0.25 ? 'rgba(230,225,200,0.4)' : 'rgba(15,25,25,0.45)', 1.5 + k * 4, true); }
  painterly(g, W, H, R, 2500, 12);
  g.save(); g.translate(230, 250); g.rotate(-0.1);
  blob(g, [[-85, -22], [-60, -10], [60, -12], [95, -24], [65, 16], [-65, 16]]); g.fillStyle = grad(g, 0, -20, 0, 16, ['#4a3020', '#1a100a']); g.fill(); g.fillStyle = '#a07a40'; g.fillRect(-70, -6, 140, 3);
  line(g, [[80, -18], [130, -40]], '#1e140c', 3);
  for (const [x, h] of [[-45, 115], [8, 150], [52, 105]]) {
    line(g, [[x, -10], [x, -h]], '#1e140c', 3.5);
    for (let k = 0; k < 3; k++) { const y = -h + 14 + k * (h / 3.7), w = 16 + k * 7, hh = h / 4.4; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.quadraticCurveTo(x + w + 12, y + hh / 2, x + w + 4, y + hh); g.quadraticCurveTo(x + 6, y + hh - 6, x - w + 2, y + hh); g.quadraticCurveTo(x - w + 10, y + hh / 2, x - w, y); g.fillStyle = grad(g, x - w, 0, x + w, 0, ['#7a6c56', '#c8b890', '#e6d8b4']); g.fill(); }
    line(g, [[x, -h], [x + 50, -14]], 'rgba(30,20,10,0.5)', 1); line(g, [[x, -h], [x - 40, -14]], 'rgba(30,20,10,0.5)', 1);
  }
  g.restore();
  for (let i = 0; i < 30; i++) glowAt(g, 150 + R() * 170, 266 + R() * 10, 10 + R() * 10, '230,230,215', 0.3);
  path(g, [[0, H], [0, 140], [30, 150], [48, 175], [70, 230], [100, 270], [120, 310], [170, H]]); g.fillStyle = grad(g, 0, 0, 150, 0, ['#14110e', '#3a3028']); g.fill();
  strokes(g, W, H, R, 300, () => (R() < 0.5 ? '#d8c8a0' : '#202830'), 14, 0.08);
  varnish(g, W, H, R);
}
function bloom(g, x, y, r, c, R) {
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + ring, d = r * (0.6 - ring * 0.22), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.85;
    const l = 0.5 - Math.cos(a) * 0.25 - Math.sin(a) * 0.3 + ring * 0.1;
    ell(g, px, py, r * (0.5 - ring * 0.1), r * (0.36 - ring * 0.07), a + 1.57);
    g.fillStyle = l > 0.5 ? mixh(c, '#fff0d8', (l - 0.5) * 0.9) : mixh(c, '#1a0a08', (0.5 - l) * 1.2); g.fill();
  }
  circ(g, x, y, r * 0.15); g.fillStyle = mixh(c, '#2a1a08', 0.6); g.fill();
}
function still(g, W, H) {
  const R = rng('still');
  g.fillStyle = rgrad(g, W * 0.35, H * 0.35, 10, W * 0.75, ['#4e4230', '#241c14', '#120e0a']); g.fillRect(0, 0, W, H);
  g.fillStyle = grad(g, 0, 160, 0, H, ['#5e4228', '#3a2818', '#1a100a']); g.fillRect(0, 162, W, 70);
  g.fillStyle = 'rgba(200,160,110,0.25)'; g.fillRect(0, 176, W, 2);
  ell(g, 140, 172, 40, 6); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fill();
  // leaves
  for (let i = 0; i < 26; i++) { const a = PI + R() * PI, d = 30 + R() * 40, x = 128 + Math.cos(a) * d * 1.2, y = 92 + Math.sin(a) * d; line(g, [[128, 100], [x, y]], '#2e3a1c', 2); ell(g, x, y, 11, 4.5, a); g.fillStyle = mixh('#1e2a14', '#5a6a34', R()); g.fill(); }
  blob(g, [[114, 172], [102, 140], [108, 120], [120, 108], [118, 94], [138, 94], [136, 108], [148, 120], [154, 140], [142, 172]]); g.fillStyle = grad(g, 102, 0, 154, 0, ['#8a8c94', '#c8c4bc', '#5a6480', '#1c2030']); g.fill();
  for (let i = 0; i < 5; i++) line(g, [[108 + i * 3, 125 + i * 8], [128, 130 + i * 8], [148 - i * 3, 125 + i * 8]], 'rgba(40,60,120,0.6)', 2, true);
  const cols = ['#9a3428', '#d8c8a8', '#c88a3a', '#b86a70', '#c8b8c0', '#7a2a30'];
  const B = Array.from({ length: 17 }, (_, i) => { const a = PI * (1.05 + R() * 0.9), d = 15 + R() * 42; return [128 + Math.cos(a) * d * 1.25, 88 + Math.sin(a) * d * 1.05, 9 + R() * 6, cols[i % 6]]; });
  B.sort((a, b) => a[1] - b[1]); for (const b of B) bloom(g, b[0], b[1], b[2], b[3], R);
  for (const [x, y, r, c] of [[72, 166, 12, '#c0a040'], [182, 166, 12, '#a8482a'], [200, 170, 10, '#c08838']]) { ell(g, x + 8, y + r * 0.8, r * 1.2, 4); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fill(); circ(g, x, y, r); g.fillStyle = rgrad(g, x - r * 0.4, y - r * 0.4, 1, r * 1.3, [mixh(c, '#fff4d8', 0.5), c, '#1a1008']); g.fill(); }
  for (let i = 0; i < 12; i++) { const x = 60 + (i % 4) * 6 + R() * 3 - Math.floor(i / 4) * 3, y = 172 + Math.floor(i / 4) * 5 - 12; circ(g, x - 14, y, 4); g.fillStyle = rgrad(g, x - 15, y - 1, 0.5, 5, ['#8a7a9a', '#3a2a48', '#140c18']); g.fill(); }
  painterly(g, W, H, R, 900, 4);
  varnish(g, W, H, R);
}
function tapestry(g, W, H, v) {
  const R = rng('tap' + v);
  const ground = v ? '#5e2420' : '#1f3040', edge = v ? '#2a3a2c' : '#5a2620', gold = '#b08c48', cream = '#cfc0a0';
  g.fillStyle = edge; g.fillRect(0, 0, W, H); g.fillStyle = ground; g.fillRect(40, 40, W - 80, H - 80);
  // millefleur
  for (let i = 0; i < 150; i++) {
    const x = 48 + R() * (W - 96), y = 50 + R() * (H - 96), c = ['#cfc0a0', '#b8705e', '#c8a050', '#8094b0'][i % 4];
    for (let k = -1; k <= 1; k++) { line(g, [[x, y + 10], [x + k * 5, y - 4 - (k ? 0 : 4)]], '#56704a', 1.6); circ(g, x + k * 5, y - 5 - (k ? 0 : 4), 2.6); g.fillStyle = c; g.fill(); }
    ell(g, x - 5, y + 6, 5, 2, 0.5); g.fillStyle = '#4a6440'; g.fill(); ell(g, x + 5, y + 6, 5, 2, -0.5); g.fill();
  }
  // border vine
  const per = (t) => { const w = W - 40, h = H - 40; let d = (t % 1) * 2 * (w + h); if (d < w) return [20 + d, 20, 0]; if ((d -= w) < h) return [W - 20, 20 + d, HP2]; if ((d -= h) < w) return [W - 20 - d, H - 20, PI]; d -= w; return [20, H - 20 - d, -HP2]; };
  for (let i = 0; i < 160; i++) { const [x, y, a] = per(i / 160), o = Math.sin(i * 0.8) * 7; g.save(); g.translate(x, y); g.rotate(a); ell(g, 0, o, 6, 3, o * 0.1); g.fillStyle = i % 2 ? '#6a7a48' : '#8a8a50'; g.fill(); if (i % 5 === 0) { circ(g, 0, -o, 5); g.fillStyle = i % 10 ? cream : gold; g.fill(); circ(g, 0, -o, 2); g.fillStyle = '#6a2a20'; g.fill(); } g.restore(); }
  g.strokeStyle = gold; g.lineWidth = 3; g.strokeRect(40, 40, W - 80, H - 80); g.strokeRect(5, 5, W - 10, H - 10); g.lineWidth = 1.5; g.strokeRect(46, 46, W - 92, H - 92);
  const cx = W / 2;
  ell(g, cx, 400, 135, 48); g.fillStyle = grad(g, 0, 350, 0, 450, ['#4a6a3c', '#2a4028']); g.fill(); g.strokeStyle = gold; g.lineWidth = 2.5; g.stroke();
  for (let i = 0; i < 80; i++) { const a = R() * TAU, r = Math.sqrt(R()); circ(g, cx + Math.cos(a) * r * 125, 400 + Math.sin(a) * r * 42, 2); g.fillStyle = [cream, '#c8a050', '#b8705e'][i % 3]; g.fill(); }
  // tree of life
  const trunk = ribbon(spline([[cx, 400], [cx - 5, 320], [cx + 4, 240], [cx, 130]], 6), (t) => 12 - t * 9);
  path(g, trunk.out); g.fillStyle = '#6a4c30'; g.fill();
  for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, y = 310 - i * 17; line(g, [[cx, y], [cx + s * 50, y - 18], [cx + s * (115 - i * 7), y - 55]], '#6a4c30', 5, true); }
  ell(g, cx, 205, 118, 100); g.fillStyle = '#2c4230'; g.fill();
  for (let i = 0; i < 700; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 128, x = cx + Math.cos(a) * r, y = 205 + Math.sin(a) * r * 0.85; ell(g, x, y, 7, 3.6, R() * 3); g.fillStyle = ['#3e5a36', '#5a7a44', '#34504a', '#7a8a50', '#4a6a50'][i % 5]; g.fill(); if (i % 22 === 0) { circ(g, x, y, 6); g.fillStyle = v ? '#c89040' : '#b04a38'; g.fill(); } }
  // unicorn / stag
  const beast = (x, y, s, col, shade) => {
    g.save(); g.translate(x, y); g.scale(s, Math.abs(s));
    const leg = (a, b, c, k) => { line(g, [a, b, c], k, 6, true); line(g, [c, [c[0] + 2, c[1] + 3]], '#3a2a1a', 6); };
    leg([-22, 6], [-28, 28], [-24, 48], shade); leg([20, 6], [26, 26], [22, 48], shade);
    line(g, [[-34, -6], [-46, 6], [-46, 30]], shade, 7, true);
    blob(g, [[-36, -4], [-26, -15], [0, -12], [22, -16], [34, -6], [28, 10], [0, 12], [-26, 12]]); g.fillStyle = grad(g, 0, -16, 0, 14, [col, shade]); g.fill();
    leg([-28, 6], [-34, 28], [-32, 50], col); leg([26, 6], [34, 24], [40, 40], col);
    blob(g, [[18, -12], [30, -34], [38, -46], [48, -40], [40, -20], [34, 2]]); g.fillStyle = col; g.fill();
    blob(g, [[36, -46], [46, -48], [62, -34], [60, -28], [46, -32], [38, -36]]); g.fill();
    path(g, [[38, -46], [36, -56], [43, -48]]); g.fill();
    circ(g, 48, -40, 1.8); g.fillStyle = '#2a1a10'; g.fill();
    line(g, [[36, -48], [28, -34], [20, -16]], shade, 5, true);
    if (v) { for (const o of [0, 7]) { line(g, [[42 + o, -48], [38 + o, -66], [28 + o, -80]], gold, 2.5); line(g, [[39 + o, -60], [50 + o, -70]], gold, 2.2); line(g, [[34 + o, -72], [40 + o, -84]], gold, 2.2); } }
    else { line(g, [[47, -47], [66, -74]], gold, 3.5); line(g, [[26, -22], [40, -16]], '#8a2a20', 4); }
    g.restore();
  };
  beast(cx - 72, 360, 1, v ? '#a87a48' : '#ddd4c0', v ? '#7a5430' : '#b0a48c'); beast(cx + 78, 366, -0.92, v ? '#c0b090' : '#b09060', v ? '#94846a' : '#84683e');
  g.globalAlpha = 0.14; g.fillStyle = '#000'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1); g.globalAlpha = 0.06; for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, H); g.globalAlpha = 1;
  mottle(g, W, H, R, 100, 0.1, 60);
}
const HP2 = PI / 2;

const OIL = new Set(['land1', 'land2', 'still']);
export function paintAtlas() {
  const cv = new OffscreenCanvas(ATLAS, ATLAS), g = cv.getContext('2d', { alpha: false });
  g.fillStyle = '#201810'; g.fillRect(0, 0, ATLAS, ATLAS);
  const F = { mermaid, sea1: (g, w, h) => seaLight(g, w, h, 0), sea2: (g, w, h) => seaLight(g, w, h, 1), rose, dial, crest, herb1: (g, w, h) => herb(g, w, h, 0), herb2: (g, w, h) => herb(g, w, h, 1), anat, notice, ooo, land1, land2, tap: (g, w, h) => tapestry(g, w, h, 0), tap2: (g, w, h) => tapestry(g, w, h, 1), ward: wardLight, news, chess, moon: moonDial, sign, labels, still };
  for (const [k, [x, y, w, h]] of Object.entries(ART)) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
    try {
      if (OIL.has(k)) { const oc = new OffscreenCanvas(w, h); F[k](oc.getContext('2d', { alpha: false, willReadFrequently: true }), w, h); g.drawImage(oc, 0, 0); }
      else F[k](g, w, h);
    } catch (e) { console.warn('[civic] art ' + k, e); }
    g.restore();
  }
  return cv;
}
