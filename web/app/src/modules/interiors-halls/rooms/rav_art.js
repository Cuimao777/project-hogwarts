// Woven and embroidered artwork for the Ravenclaw common room, drawn through the shared halls shader
// with a per-batch bind group (no extra shader).
import { rng } from '../../../engine/math.js';
import { HOUSE } from '../art.js';
import { startPaint, takePaint } from '../paintjobs.js';

const S = 1024, TAU = Math.PI * 2, H = S / 2;
const cv = (w = S, h = S) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };

// ------------------------------------------------------------------ drawing helpers
function path(g, pts, close = true) {
  g.beginPath(); const n = pts.length, P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), k1 = b[2] ? 0 : 1 / 6, k2 = c[2] ? 0 : 1 / 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1, c[0] - (d[0] - b[0]) * k2, c[1] - (d[1] - b[1]) * k2, c[0], c[1]);
  }
  if (close) g.closePath();
}
function limb(g, pts, n = 5) {
  const s = [], L = pts.length, P = (i) => pts[Math.max(0, Math.min(L - 1, i))];
  for (let i = 0; i < L - 1; i++) for (let j = 0; j < n; j++) { const u = j / n, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); s.push([0, 1, 2].map((k) => { const A = a[k] ?? 0, B = b[k] ?? 0, C = c[k] ?? 0, D = d[k] ?? 0; return 0.5 * (2 * B + (C - A) * u + (2 * A - 5 * B + 4 * C - D) * u * u + (3 * B - A - 3 * C + D) * u * u * u); })); }
  s.push([...pts[L - 1]]);
  const A = [], B = [];
  for (let i = 0; i < s.length; i++) { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const w = Math.max(0, s[i][2] || 0) / 2; A.push([s[i][0] - ty * w, s[i][1] + tx * w]); B.push([s[i][0] + ty * w, s[i][1] - tx * w]); }
  g.beginPath(); A.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  const e = s[s.length - 1]; if (e[2] > 0.5) { const a = s[s.length - 2], an = Math.atan2(e[1] - a[1], e[0] - a[0]); g.arc(e[0], e[1], e[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  for (let i = B.length - 1; i >= 0; i--) g.lineTo(B[i][0], B[i][1]);
  const f = s[0]; if (f[2] > 0.5) { const a = s[1], an = Math.atan2(f[1] - a[1], f[0] - a[0]); g.arc(f[0], f[1], f[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  g.closePath();
}
function eagle(g, cx, cy, size, pal) {
  const [fill, dark, line, accent] = pal;
  const C = {
    g, fill, line, dark, accent,
    part(fn, col = fill, lw = 9) { fn(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = lw; g.stroke(); g.fillStyle = col; g.fill(); },
    stroke(pts, lw = 5, col = line) { path(g, pts, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); },
    limb(pts, col, lw) { C.part(() => limb(g, pts), col, lw); },
    poly(pts, col, lw) { C.part(() => path(g, pts), col, lw); },
    tuft(x, y, a, len, w, col = fill, bend = 0.3) { const c = Math.cos(a), s = Math.sin(a); C.limb([[x, y, w], [x + c * len * 0.5 - s * len * bend * 0.5, y + s * len * 0.5 + c * len * bend * 0.5, w * 0.8], [x + c * len - s * len * bend, y + s * len + c * len * bend, 0]], col, 6); },
  };
  g.save(); g.translate(cx, cy); g.scale(size / 1000, size / 1000); g.translate(-500, -540);
  HOUSE.ravenclaw.beast(C); g.restore();
}
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const ring = (g, x, y, r, w, col) => { g.strokeStyle = col; g.lineWidth = w; circ(g, x, y, r); g.stroke(); };
const disc = (g, x, y, r, col) => { g.fillStyle = col; circ(g, x, y, r); g.fill(); };
function star(g, x, y, r, n = 5, k = 0.45, rot = -Math.PI / 2, alt = 1) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * k : (i / 2) % 2 ? r * alt : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath();
}
/** Two-tone faceted compass star. */
function rose(g, x, y, r, n, k, c1, c2, rot = -Math.PI / 2, alt = 1) {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU, rr = i % 2 ? r * alt : r, h = Math.PI / n;
    const tx = x + Math.cos(a) * rr, ty = y + Math.sin(a) * rr;
    for (const [s, c] of [[-1, c1], [1, c2]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.lineTo(x + Math.cos(a + s * h) * r * k, y + Math.sin(a + s * h) * r * k); g.closePath(); g.fill();
    }
  }
}
function leaf(g, x, y, len, w, a) { const c = Math.cos(a), s = Math.sin(a), mx = x + c * len * 0.45, my = y + s * len * 0.45; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx - s * w, my + c * w, x + c * len, y + s * len); g.quadraticCurveTo(mx + s * w, my - c * w, x, y); }
function crescent(g, x, y, r, rot, col) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = col; g.beginPath();
  g.arc(0, 0, r, 0.35 * Math.PI, 1.65 * Math.PI); g.arc(r * 0.42, 0, r * 0.86, 1.5 * Math.PI, 0.5 * Math.PI, true); g.closePath(); g.fill(); g.restore();
}
function mottle(g, R, n, a, w = S, h = S) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = 80 + R() * 200, c = R() < 0.6 ? '6,8,20' : '150,160,200';
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},${a * R()})`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
function abrash(g, R, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,10' : '160,170,210'},${R() * a})`; g.fillRect(0, R() * S, S, 6 + R() * 40); } }
const wrap4 = (x, y, r, fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy; if (X > -r && X < S + r && Y > -r && Y < S + r) fn(X, Y); } };

const NAVY = '#141d3e', NAVY2 = '#1b2850', NAVY3 = '#26386a', DEEP = '#0e1530', BRZ = '#9a7644', BRZ2 = '#74562f', PALE = '#b39a6c', SLATE = '#4a5c8a';

// ------------------------------------------------------------------ central medallion
function medallion(g) {
  const R = rng('ravMed');
  g.fillStyle = NAVY; g.fillRect(0, 0, S, S);
  const c = H;
  disc(g, c, c, 510, DEEP);
  ring(g, c, c, 500, 7, BRZ);
  // outer guard: running laurel
  ring(g, c, c, 474, 3, BRZ2);
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * TAU, x = c + Math.cos(a) * 474, y = c + Math.sin(a) * 474;
    g.fillStyle = i % 2 ? BRZ : BRZ2;
    leaf(g, x, y, 26, 9, a + Math.PI / 2 + (i % 2 ? 0.55 : -0.55)); g.fill();
  }
  ring(g, c, c, 448, 6, BRZ); ring(g, c, c, 438, 2.5, PALE);
  disc(g, c, c, 436, NAVY);
  // zodiac band
  disc(g, c, c, 436, NAVY2);
  disc(g, c, c, 352, NAVY);
  ring(g, c, c, 352, 6, BRZ); ring(g, c, c, 342, 2.5, BRZ2);
  g.strokeStyle = BRZ2; g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, l = i % 10 === 0 ? 84 : i % 5 === 0 ? 18 : 9; g.moveTo(c + Math.cos(a) * 436, c + Math.sin(a) * 436); g.lineTo(c + Math.cos(a) * (436 - l), c + Math.sin(a) * (436 - l)); }
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU, x = c + Math.cos(a) * 390, y = c + Math.sin(a) * 390;
    disc(g, x, y, 28, DEEP); ring(g, x, y, 28, 3, BRZ2);
    g.fillStyle = i % 2 ? BRZ : PALE;
    if (i % 3 === 0) crescent(g, x, y, 17, a, BRZ);
    else { star(g, x, y, 19, [8, 6, 5][i % 3], 0.42, a); g.fill(); }
    for (const s of [-1, 1]) { const b = a + s * 0.17; g.fillStyle = SLATE; star(g, c + Math.cos(b) * 390, c + Math.sin(b) * 390, 13, 4, 0.4, b); g.fill(); }
  }
  // heavens
  g.strokeStyle = 'rgba(110,130,180,0.35)'; g.lineWidth = 2;
  for (const r of [200, 270]) { circ(g, c, c, r); g.stroke(); }
  g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.moveTo(c + Math.cos(a) * 150, c + Math.sin(a) * 150); g.lineTo(c + Math.cos(a) * 340, c + Math.sin(a) * 340); } g.stroke();
  g.save(); g.setLineDash([8, 8]); ring(g, c + 40, c - 20, 250, 3, 'rgba(160,125,75,0.5)'); g.restore();
  for (const col of ['#6a6a78', '#8a7656']) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 130; i++) { const a = R() * TAU, r = 150 + Math.sqrt(R()) * 185, s = 2 + R() * 3; g.rect(c + Math.cos(a) * r, c + Math.sin(a) * r, s, s); } g.fill(); }
  for (let k = 0; k < 7; k++) {
    let a = (k / 7) * TAU + R() * 0.4, r = 210 + R() * 70; const pts = [];
    for (let i = 0; i < 6; i++) { pts.push([c + Math.cos(a) * r, c + Math.sin(a) * r]); a += 0.08 + R() * 0.1; r = Math.max(175, Math.min(320, r + (R() - 0.5) * 70)); }
    g.strokeStyle = 'rgba(150,160,200,0.55)'; g.lineWidth = 2.5; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    for (const p of pts) { g.fillStyle = PALE; star(g, p[0], p[1], 7 + R() * 7, 8, 0.4, 0, 0.6); g.fill(); }
  }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.1; g.fillStyle = i % 2 ? SLATE : BRZ; star(g, c + Math.cos(a) * 318, c + Math.sin(a) * 318, 11, 4, 0.35, a); g.fill(); }
  // centre
  disc(g, c, c, 160, DEEP); ring(g, c, c, 160, 6, BRZ); ring(g, c, c, 150, 2.5, BRZ2);
  for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; g.fillStyle = NAVY3; leaf(g, c + Math.cos(a) * 60, c + Math.sin(a) * 60, 86, 12, a); g.fill(); }
  rose(g, c, c, 140, 16, 0.3, BRZ, BRZ2, -Math.PI / 2, 0.68);
  rose(g, c, c, 70, 8, 0.4, PALE, BRZ, -Math.PI / 2 + Math.PI / 8);
  disc(g, c, c, 22, NAVY2); ring(g, c, c, 22, 4, PALE); g.fillStyle = PALE; star(g, c, c, 13, 8, 0.45); g.fill();
  abrash(g, R, 20, 0.05); mottle(g, R, 12, 0.18);
}

// ------------------------------------------------------------------ tileable star field
function field(g) {
  const R = rng('ravField');
  g.fillStyle = NAVY; g.fillRect(0, 0, S, S);
  // faint ogee trellis
  const n = 4, p = S / n;
  g.strokeStyle = 'rgba(60,80,140,0.4)'; g.lineWidth = 4;
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) {
    const x = i * p, y = j * p;
    g.beginPath(); g.moveTo(x + p / 2, y); g.quadraticCurveTo(x + p * 0.62, y + p * 0.38, x + p, y + p / 2); g.quadraticCurveTo(x + p * 0.62, y + p * 0.62, x + p / 2, y + p); g.quadraticCurveTo(x + p * 0.38, y + p * 0.62, x, y + p / 2); g.quadraticCurveTo(x + p * 0.38, y + p * 0.38, x + p / 2, y); g.stroke();
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i + 0.5) * p, y = (j + 0.5) * p, alt = (i + j) % 2;
    g.fillStyle = '#1a264c'; star(g, x, y, 62, 8, 0.6, 0.39); g.fill();
    if (alt) { rose(g, x, y, 34, 8, 0.4, '#56689a', '#3a4c80', 0, 0.7); disc(g, x, y, 7, BRZ); }
    else rose(g, x, y, 40, 8, 0.36, BRZ, BRZ2, -Math.PI / 2, 0.62);
    wrap4(i * p, j * p, 30, (X, Y) => { rose(g, X, Y, 24, 4, 0.4, BRZ, BRZ2, 0); g.fillStyle = SLATE; star(g, X, Y, 16, 4, 0.4, 0.785); g.fill(); });
    wrap4(i * p + p / 2, j * p, 20, (X, Y) => disc(g, X, Y, 5, SLATE));
    wrap4(i * p, j * p + p / 2, 20, (X, Y) => disc(g, X, Y, 5, SLATE));
  }
  for (const col of ['#806a4a', '#46568a']) {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 110; i++) {
      const x = 14 + R() * (S - 28), y = 14 + R() * (S - 28), r = 4 + R() * 8, q = r * 0.3;
      g.moveTo(x + r, y); g.lineTo(x + q, y + q); g.lineTo(x, y + r); g.lineTo(x - q, y + q); g.lineTo(x - r, y); g.lineTo(x - q, y - q); g.lineTo(x, y - r); g.lineTo(x + q, y - q); g.closePath();
    }
    g.fill();
  }
  abrash(g, R, 16, 0.03);
}

// ------------------------------------------------------------------ silk hangings: two 1:2 panels
function panel(g, x0, kind) {
  const W = 512, R = rng('ravSilk' + kind);
  g.save(); g.beginPath(); g.rect(x0, 0, W, S); g.clip(); g.translate(x0, 0);
  const B = '#a87a40', B2 = '#7c5628', B3 = '#c8a064', F = '#1b3168', F2 = '#142654';
  g.fillStyle = B2; g.fillRect(0, 0, W, S);
  g.fillStyle = F2; g.fillRect(14, 14, W - 28, S - 28);
  g.strokeStyle = B3; g.lineWidth = 4; g.strokeRect(14, 14, W - 28, S - 28);
  // border ornament
  const orn = (x, y, i) => { g.fillStyle = i % 2 ? B : B3; star(g, x, y, i % 2 ? 11 : 14, i % 2 ? 4 : 8, 0.42, 0, 0.65); g.fill(); };
  for (let i = 0; i < 22; i++) { const y = 40 + (i * (S - 80)) / 21; orn(40, y, i); orn(W - 40, y, i); }
  for (let i = 1; i < 10; i++) { const x = 40 + (i * (W - 80)) / 10; orn(x, 40, i); orn(x, S - 40, i); }
  g.fillStyle = B; g.fillRect(64, 64, W - 128, S - 128);
  g.fillStyle = F; g.fillRect(72, 72, W - 144, S - 144);
  g.strokeStyle = B3; g.lineWidth = 2; g.strokeRect(82, 82, W - 164, S - 164);
  // tone-on-tone damask
  g.fillStyle = '#22397a';
  for (let j = 0; j < 14; j++) for (let i = 0; i < 6; i++) { const x = 100 + i * 62 + (j % 2) * 31, y = 110 + j * 62; if (x < W - 90) { star(g, x, y, 13, 4, 0.4, 0); g.fill(); } }
  const cx = W / 2;
  if (kind === 0) {
    // eagle beneath an arch of stars
    g.strokeStyle = B; g.lineWidth = 6;
    g.beginPath(); g.moveTo(104, 900); g.lineTo(104, 400); g.arc(cx, 400, cx - 104, Math.PI, 0); g.lineTo(W - 104, 900); g.closePath();
    g.fillStyle = F2; g.fill(); g.stroke();
    g.fillStyle = '#6a6a80';
    for (let i = 0; i < 40; i++) { const x = 125 + R() * (W - 250), y = 380 + R() * 500; star(g, x, y, 3 + R() * 4, 4, 0.4); g.fill(); }
    rose(g, cx, 335, 50, 12, 0.35, B3, B, -Math.PI / 2, 0.65);
    eagle(g, cx, 545, 290, [B, B2, '#2a1a0c', B3]);
    // chevrons
    g.strokeStyle = B; g.lineWidth = 13; g.lineJoin = 'miter';
    for (let i = 0; i < 3; i++) { const y = 745 + i * 40; g.beginPath(); g.moveTo(cx - 100, y + 40); g.lineTo(cx, y - 18); g.lineTo(cx + 100, y + 40); g.stroke(); }
    for (const s of [-1, 1]) { g.fillStyle = B3; star(g, cx + s * 130, 250, 20, 8, 0.4, 0, 0.6); g.fill(); }
  } else {
    // armillary heavens
    const cy = 520;
    disc(g, cx, cy, 165, F2); ring(g, cx, cy, 165, 8, B); ring(g, cx, cy, 150, 2.5, B3);
    g.strokeStyle = B; g.lineWidth = 5;
    for (const [rx, ry, a] of [[150, 50, 0], [150, 50, 0.6], [150, 50, -0.6], [60, 150, 0]]) { g.beginPath(); g.ellipse(cx, cy, rx, ry, a, 0, TAU); g.stroke(); }
    g.strokeStyle = B3; g.lineWidth = 12; g.beginPath(); g.ellipse(cx, cy, 140, 36, -0.41, 0, TAU); g.stroke();
    rose(g, cx, cy, 48, 12, 0.45, B3, B);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.fillStyle = B3; star(g, cx + Math.cos(a) * 165, cy + Math.sin(a) * 165, 12, 4, 0.4, a); g.fill(); }
    crescent(g, cx, 290, 40, -Math.PI / 2, B3);
    for (const s of [-1, 1]) { rose(g, cx + s * 110, 310, 24, 8, 0.4, B3, B, 0, 0.6); }
    // constellation column
    const pts = [[-120, 760], [-40, 730], [30, 790], [110, 760], [90, 870], [-10, 850], [-100, 880]];
    g.strokeStyle = 'rgba(200,160,100,0.7)'; g.lineWidth = 3; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x, y) : g.moveTo(cx + x, y))); g.stroke();
    pts.forEach(([x, y], i) => rose(g, cx + x, y, i % 2 ? 20 : 30, 8, 0.38, B3, B, 0, 0.6));
  }
  g.restore();
}
function silk(g) { panel(g, 0, 0); panel(g, 512, 1); }

// ------------------------------------------------------------------ atlas: inscriptions and carpet border
export const ATLAS = {
  motto: [0, 0, 1024, 400], name: [0, 400, 1024, 140], border: [0, 540, 1024, 128], dorms: [0, 668, 512, 120],
};
/** [u0, v0, u1, v1] in mesh uv (v up). */
export const atlasUV = (n, e = 3) => { const [x, y, w, h] = ATLAS[n]; return [(x + e) / S, 1 - (y + h - e) / S, (x + w - e) / S, 1 - (y + e) / S]; };
function atlas(g) {
  g.fillStyle = '#18264a'; g.fillRect(0, 0, S, S);
  const cell = (n, fn) => { const [x, y, w, h] = ATLAS[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const txt = (t, x, y, px, col, mw, st = 'bold', sp = 0) => {
    g.fillStyle = col; g.font = `${st} ${px}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = sp + 'px';
    g.fillText(t, x + sp / 2, y, mw); if ('letterSpacing' in g) g.letterSpacing = '0px';
  };
  const GOLD = '#c89a58';
  cell('motto', (w, h) => {
    g.fillStyle = '#1a2a54'; g.fillRect(0, 0, w, h);
    g.strokeStyle = GOLD; g.lineWidth = 6; g.strokeRect(18, 18, w - 36, h - 36); g.lineWidth = 2; g.strokeRect(32, 32, w - 64, h - 64);
    txt('WIT BEYOND MEASURE', w / 2, 130, 78, GOLD, w - 140, 'bold', 6);
    txt('IS MAN\u2019S GREATEST TREASURE', w / 2, 232, 62, GOLD, w - 130, 'bold', 3);
    g.fillStyle = GOLD; star(g, w / 2, 318, 22, 8, 0.4, 0, 0.6); g.fill();
    g.fillRect(w / 2 - 260, 316, 220, 4); g.fillRect(w / 2 + 40, 316, 220, 4);
  });
  cell('name', (w, h) => { g.fillStyle = '#1a2a54'; g.fillRect(0, 0, w, h); txt('ROWENA RAVENCLAW', w / 2, h / 2 + 4, 84, GOLD, w - 60, 'bold', 10); });
  cell('border', (w, h) => {
    g.fillStyle = DEEP; g.fillRect(0, 0, w, h);
    g.fillStyle = BRZ; g.fillRect(0, 6, w, 8); g.fillRect(0, h - 14, w, 8);
    g.fillStyle = BRZ2; g.fillRect(0, 22, w, 3); g.fillRect(0, h - 25, w, 3);
    g.strokeStyle = SLATE; g.lineWidth = 4; g.beginPath();
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h / 2 + Math.sin((x / w) * TAU * 8) * 22); g.stroke();
    for (let i = 0; i < 8; i++) { const x = (i + 0.5) * 128; disc(g, x, h / 2, 26, DEEP); rose(g, x, h / 2, 28, 8, 0.4, BRZ, BRZ2, 0, 0.65); }
  });
  cell('dorms', (w, h) => { g.fillStyle = '#1a2a54'; g.fillRect(0, 0, w, h); g.strokeStyle = GOLD; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); txt('Dormitories', w / 2, h / 2 + 3, 60, GOLD, w - 130, 'italic bold'); g.fillStyle = GOLD; for (const x of [44, w - 44]) { star(g, x, h / 2, 18, 8, 0.4, 0, 0.6); g.fill(); } });
}

// name: [painter, kind, fallback, opts]
export const RART = {
  medallion: [medallion, 3, 'rav_rug', { size: 9, metal: 0.12 }],
  field: [field, 3, 'rav_carpet', { size: 3.6, metal: 0.1 }],
  silk: [silk, 0, 'rav_silk', { size: 3.2, metal: 0.35, trans: 0.15, rough: 0.55, sheen: 0.9 }],
  atlas: [atlas, 1, 'rav_paint', { size: 1.5, metal: 0.5, rough: 0.5 }],
};
export function paintRav(name) { const [c, g] = cv(); RART[name][0](g); return c; }

let RC = null;
export function bakeRav(name) {
  if (!RC) { const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); lut[i] = Math.round(Math.sqrt(l) * 255); } RC = [cv()[1], lut]; }
  const [g, lut] = RC;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  g.save(); RART[name][0](g); g.restore();
  const d = g.getImageData(0, 0, S, S).data, u = new Uint32Array(d.buffer, d.byteOffset, d.length >> 2);
  for (let p = 0; p < u.length; p++) {
    const v = u[p], r = v & 255, gg = (v >> 8) & 255, b = (v >> 16) & 255;
    // warm, bright thread is metallic
    let m = (r - b - 25) * 5; m = m < 0 ? 0 : m > 255 ? 255 : m;
    u[p] = (lut[r] | (lut[gg] << 8) | (lut[b] << 16) | (m << 24)) >>> 0;
  }
  return d;
}
const job = () => ['rav', import.meta.url, 'bakeRav', bakeRav, Object.keys(RART).map((n) => [n])];
export const prewarmRavArt = () => { if (typeof OffscreenCanvas !== 'undefined') startPaint(...job()); };

/** Build the texture array and materials. Returns { live, mat(name), kit } */
export async function createRavArt(W, room) {
  const ctx = W.ctx, sh = W.mats.shader;
  const fallback = { live: false, mat: (n) => RART[n][2], kit: null };
  if (!ctx.gpu || !sh?.makeBindGroup || typeof OffscreenCanvas === 'undefined' || ctx.params?.get('ravnoart')) return fallback;
  try {
    const names = Object.keys(RART);
    const fill = async (w) => { (await takePaint(...job())).forEach((d, i) => w.put(i, d)); RC = null; };
    const arr = W.mats.store.create('halls.rav.art', S, names.length, { refill: fill });
    try { await fill(arr); } catch (e) { arr.abort(); throw e; }
    arr.finish();
    names.forEach((name, i) => {
      const [, kind, , o] = RART[name];
      const id = 'rav_art_' + name;
      if (!W.mats.ids.has(id)) W.mats.variant(id, 'art_tap_blue', {
        color: o.tint || [1, 1, 1], roughness: o.rough ?? [0.88, 0.45, 0.85, 0.95][kind], bump: [0.5, 0.2, 0.3, 0.7][kind], specular: 0.3,
        sheen: o.sheen ?? (kind === 3 ? 0.25 : 0), translucency: o.trans ?? 0, params: [i, 1 / (o.size || 2), 3, kind], params2: [o.metal ?? 0, 0, 0, 0],
      });
    });
    // the carpet border lives in the atlas but should read as wool
    if (!W.mats.ids.has('rav_art_border')) W.mats.variant('rav_art_border', 'rav_art_atlas', { roughness: 0.95, bump: 0.7, sheen: 0.25, params: [names.indexOf('atlas'), 1 / 6, 3, 3], params2: [0.1, 0, 0, 0] });
    const kit = room.kit('ravart');
    room.kitCfg.ravart = { tier: 0, shadow: false, opts: { bindGroup: arr.bind(sh) } };
    return { live: true, mat: (nm) => 'rav_art_' + nm, kit };
  } catch (e) { console.warn('[halls] rav art failed', e); return fallback; }
}

/** Run fn(artKit) under the same transform as src. */
export function withArt(art, src, fn) {
  const k = art.kit; if (!k) return false;
  const m = k._m, id = k._ident;
  k._m = src._m; k._ident = src._ident;
  try { fn(k); } finally { k._m = m; k._ident = id; }
  return true;
}
/** Flat textured quad in local XY centred at (x,y). */
export function artQuad(k, mat, uv, x, y, z, w, h) {
  k.m(mat);
  const a = k.vertex(x - w / 2, y - h / 2, z, 0, 0, 1, uv[0], uv[1]);
  k.vertex(x + w / 2, y - h / 2, z, 0, 0, 1, uv[2], uv[1]); k.vertex(x + w / 2, y + h / 2, z, 0, 0, 1, uv[2], uv[3]); k.vertex(x - w / 2, y + h / 2, z, 0, 0, 1, uv[0], uv[3]);
  k.q(a, a + 1, a + 2, a + 3);
}
