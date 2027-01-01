// Canvas2D painters for the pack's artwork atlas. Only executed in the browser.
import { rng } from '../../lib.js';

const TAU = Math.PI * 2;
const SERIF = 'Georgia, "Times New Roman", serif';
const HAND = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
const SCRIPT = '"Palatino Linotype", "Book Antiqua", Georgia, serif';

// ------------------------------------------------------------------ helpers
function path(g, pts, close = true, sm = true) {
  g.beginPath(); const n = pts.length;
  if (!sm) { pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); return; }
  const P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), k1 = b[2] ? 0 : 1 / 6, k2 = c[2] ? 0 : 1 / 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1, c[0] - (d[0] - b[0]) * k2, c[1] - (d[1] - b[1]) * k2, c[0], c[1]);
  }
  if (close) g.closePath();
}
function sample(pts, n = 8) {
  const o = [], L = pts.length, P = (i) => pts[Math.max(0, Math.min(L - 1, i))];
  for (let i = 0; i < L - 1; i++) for (let j = 0; j < n; j++) {
    const u = j / n, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    o.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)));
  }
  o.push(pts[L - 1]); return o;
}
function limbP(g, pts, n = 6) {
  const s = sample(pts, n), L = [], R = [];
  s.forEach((p, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const w = Math.max(0, p[2]) / 2; L.push([p[0] - ty * w, p[1] + tx * w]); R.push([p[0] + ty * w, p[1] - tx * w]); });
  g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  const e = s[s.length - 1]; if (e[2] > 1) { const a = s[s.length - 2], an = Math.atan2(e[1] - a[1], e[0] - a[0]); g.arc(e[0], e[1], e[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
  const f = s[0]; if (f[2] > 1) { const a = s[1], an = Math.atan2(f[1] - a[1], f[0] - a[0]); g.arc(f[0], f[1], f[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  g.closePath(); return s;
}
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); };
const dot = (g, x, y, r, c) => { circ(g, x, y, r); g.fillStyle = c; g.fill(); };
const ringS = (g, x, y, r, c, w) => { circ(g, x, y, r); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const frame = (g, x, y, w, h, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(x, y, w, h); };
const line = (g, pts, c, w) => { path(g, pts, false, false); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
function star(g, x, y, r, n = 5, k = 0.45, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
function leafP(g, x, y, len, w, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, -w, len, 0); g.quadraticCurveTo(len * 0.4, w, 0, 0); g.restore(); }
function rose(g, x, y, r, n, c, c2) { g.fillStyle = c; for (let i = 0; i < n; i++) { leafP(g, x, y, r, r * 0.45, (i / n) * TAU); g.fill(); } if (c2) dot(g, x, y, r * 0.3, c2); }
function text(g, s, x, y, size, c, o = {}) {
  g.font = `${o.i ? 'italic ' : ''}${o.b ? 'bold ' : ''}${size}px ${o.f || SERIF}`; g.fillStyle = c; g.textAlign = o.a || 'center'; g.textBaseline = 'middle';
  if (o.max) g.fillText(s, x, y, o.max); else g.fillText(s, x, y);
}
function mottle(g, R, w, h, n, a, col = '20,12,5') {
  for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = (0.08 + R() * 0.25) * Math.max(w, h), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${a * R()})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
}
function vignette(g, w, h, a = 0.5) { g.save(); g.translate(w / 2, h / 2); g.scale(w / 2, h / 2); const gr = g.createRadialGradient(0, 0, 0.5, 0, 0, 1.45); gr.addColorStop(0, 'rgba(15,8,2,0)'); gr.addColorStop(1, `rgba(15,8,2,${a})`); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore(); }
function speckle(g, R, w, h, n, a = 0.12) { for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.6 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.6})`; g.fillRect(R() * w, R() * h, 1 + R() * 2.5, 1 + R() * 2.5); } }
function parchment(g, R, w, h, c = '#c9b48a') { rect(g, 0, 0, w, h, c); mottle(g, R, w, h, 14, 0.25, '90,60,25'); mottle(g, R, w, h, 6, 0.2, '255,245,220'); vignette(g, w, h, 0.45); }
function scribble(g, R, x, y, w, lines, lh, c, lw = 2, fill = 1) {
  g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath();
  for (let i = 0; i < lines; i++) {
    const yy = y + i * lh, end = x + w * (i === lines - 1 ? 0.4 + R() * 0.4 : (0.85 + R() * 0.15) * fill); let xx = x;
    while (xx < end - lh) { const wl = Math.min(end - xx, lh * (0.8 + R() * 2.6)); g.moveTo(xx, yy); for (let t = 0; t < wl; t += lh * 0.22) g.lineTo(xx + t, yy - (R() < 0.12 ? lh * 0.5 : R() * lh * 0.28)); xx += wl + lh * 0.45; }
  }
  g.stroke();
}
function slate(g, R, w, h, c = '#262b29') {
  rect(g, 0, 0, w, h, c);
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(220,225,220,${0.015 + R() * 0.035})`; g.lineWidth = 20 + R() * 50; g.beginPath(); const x = R() * w, y = R() * h; g.arc(x, y, 60 + R() * 160, R() * 3, 3 + R() * 2); g.stroke(); }
  speckle(g, R, w, h, 500, 0.08);
}
const CHALK = 'rgba(225,225,215,0.82)', CHALK2 = 'rgba(225,225,215,0.5)', CHALKY = 'rgba(235,205,130,0.8)', CHALKR = 'rgba(225,140,120,0.8)', CHALKB = 'rgba(150,190,230,0.8)';
function chalkText(g, s, x, y, size, c = CHALK, a = 'left') { text(g, s, x, y, size, c, { f: HAND, a }); }
function wobble(g, R, pts, c = CHALK, w = 3, j = 1.5) { g.beginPath(); pts.forEach((p, i) => { const x = p[0] + (R() - 0.5) * j * 2, y = p[1] + (R() - 0.5) * j * 2; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); }
const cpts = (x, y, r, n = 40, a0 = 0, a1 = TAU, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });
function poly(g, x, y, r, n, step = 1, rot = -Math.PI / 2) { const o = []; for (let i = 0; i <= n; i++) { const a = rot + (((i * step) % n) / n) * TAU; o.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return o; }

// ------------------------------------------------------------------ heraldic beasts in a 1000 box
function beast(g, fill, line_, dark, acc) {
  const C = {
    part(fn, col = fill, lw = 10) { fn(); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = line_; g.lineWidth = lw; g.stroke(); g.fillStyle = col; g.fill(); },
    limb(p, col, lw) { C.part(() => limbP(g, p), col, lw); },
    poly(p, col, lw) { C.part(() => path(g, p), col, lw); },
    st(p, lw = 6, col = line_) { path(g, p, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); },
    tuft(x, y, a, len, w, col = fill, b = 0.3) { const c = Math.cos(a), s = Math.sin(a); C.limb([[x, y, w], [x + c * len * 0.5 - s * len * b * 0.5, y + s * len * 0.5 + c * len * b * 0.5, w * 0.8], [x + c * len - s * len * b, y + s * len + c * len * b, 0]], col, 7); },
  };
  return C;
}
function lion(g, f, l, d, acc) {
  const C = beast(g, f, l, d, acc);
  const paw = (x, y, a, col = f) => { for (let i = -1; i <= 1; i++) { const b = a + i * 0.6, px = x + Math.cos(b) * 36, py = y + Math.sin(b) * 36; C.limb([[px, py, 22], [px + Math.cos(b + 0.4) * 40, py + Math.sin(b + 0.4) * 40, 0]], acc, 5); C.limb([[x, y, 36], [px, py, 30]], col, 7); } dot(g, x, y, 30, col); };
  C.limb([[630, 630, 36], [770, 620, 30], [820, 500, 28], [780, 390, 26], [820, 270, 22]]);
  for (let i = 0; i < 5; i++) C.tuft(820, 280, -2.5 + i * 0.42, 120 - Math.abs(i - 2) * 18, 42, f, 0.25);
  C.tuft(815, 520, -0.6, 80, 28); C.tuft(790, 400, -2.7, 70, 24, f, -0.3);
  C.limb([[560, 610, 120], [440, 650, 90], [360, 610, 60], [320, 700, 46], [260, 725, 42]], d); paw(255, 728, 2.9, d);
  C.limb([[470, 430, 90], [370, 480, 66], [290, 505, 50], [215, 485, 44]], d); paw(208, 483, 3.3, d);
  C.poly([[420, 300], [520, 290], [585, 390], [615, 490], [675, 590], [660, 690], [575, 705], [515, 640], [495, 560], [445, 490], [400, 420]]);
  C.st([[520, 470], [548, 525], [552, 575]]); C.st([[560, 450], [585, 505]]);
  C.limb([[600, 630, 150], [615, 725, 108], [685, 795, 64], [650, 870, 50], [600, 905, 46]]); C.tuft(695, 795, 0.6, 70, 30); paw(592, 910, 2.9);
  for (let i = 0; i < 10; i++) { const a = -1.5 + i * 0.36; C.tuft(480 + Math.cos(a) * 70, 300 + Math.sin(a) * 80, a + 0.3, 125 + (i % 2) * 30, 62, f, 0.35); }
  for (let i = 0; i < 4; i++) C.tuft(430 + i * 14, 370 + i * 28, 1.9 - i * 0.15, 85, 46, f, -0.3);
  C.limb([[480, 385, 100], [390, 372, 74], [320, 330, 56], [255, 270, 48]]); C.tuft(350, 368, 1.9, 70, 30); paw(248, 262, -2.5);
  C.limb([[380, 285, 18], [315, 292, 16], [275, 268, 14], [268, 232, 4]], '#b3261e', 5);
  C.part(() => circ(g, 480, 300, 95));
  C.poly([[470, 190], [420, 185], [380, 205], [320, 215], [300, 235], [310, 262], [370, 262, 1], [395, 285, 1], [370, 305, 1], [325, 305], [330, 330], [390, 340], [450, 350], [520, 320], [540, 250]]);
  C.poly([[455, 200], [470, 150, 1], [500, 200]]);
  path(g, [[300, 222], [326, 218], [312, 242]]); g.fillStyle = l; g.fill();
  path(g, [[375, 228, 1], [400, 219], [422, 232, 1], [398, 239]]); g.fillStyle = '#f0e8d0'; g.fill(); g.strokeStyle = l; g.lineWidth = 6; g.stroke(); dot(g, 396, 229, 7, l);
  for (let i = 0; i < 7; i++) { const a = -1.0 + i * 0.4; C.tuft(475 + Math.cos(a) * 50, 285 + Math.sin(a) * 55, a + 0.4, 95, 48, f, 0.35); }
}
function eagle(g, f, l, d, acc) {
  const C = beast(g, f, l, d, acc);
  for (let i = -3; i <= 3; i++) { const a = Math.PI / 2 + i * 0.2, L = 300 - Math.abs(i) * 25; C.limb([[500 + i * 10, 600, 40], [500 + Math.cos(a) * L * 0.6, 620 + Math.sin(a) * L * 0.6, 60], [500 + Math.cos(a) * L, 620 + Math.sin(a) * L, 30], [500 + Math.cos(a) * (L + 30), 620 + Math.sin(a) * (L + 30), 0]], i % 2 ? d : f, 8); }
  for (const s of [1, -1]) {
    g.save(); g.translate(500, 480); g.scale(s * 0.9, 0.9); g.translate(0, -480);
    for (let i = 0; i < 9; i++) { const t = i / 8, x = 150 + t * 190, y = 330 - Math.sin(t * 2.2) * 150 + t * 20, a = 1.75 - t * 1.55, L = 230 + t * 90 - (i > 6 ? (i - 6) * 30 : 0), c = Math.cos(a), sn = Math.sin(a); C.limb([[x, y, 40], [x + c * L * 0.5, y + sn * L * 0.5 + 10, 58], [x + c * L, y + sn * L + 10, 30], [x + c * (L + 30), y + sn * (L + 30) + 12, 0]], i % 2 ? d : f, 8); }
    for (let i = 0; i < 7; i++) { const t = i / 6, x = 110 + t * 220, y = 320 - Math.sin(t * 2) * 140, a = 1.7 - t * 1.3; C.limb([[x, y, 52], [x + Math.cos(a) * 80, y + Math.sin(a) * 80, 58], [x + Math.cos(a) * 135, y + Math.sin(a) * 135, 0]], f, 8); }
    C.limb([[60, 380, 90], [140, 300, 100], [240, 210, 90], [330, 170, 60], [370, 190, 20]]);
    C.limb([[50, 560, 80], [130, 640, 70], [190, 700, 40]]);
    C.limb([[185, 695, 30], [250, 760, 24]], acc, 6);
    for (const a of [-0.3, 0.5, 1.3, 2.6]) C.limb([[250, 760, 22], [250 + Math.cos(a) * 55, 760 + Math.sin(a) * 55, 14], [250 + Math.cos(a + 0.3) * 80, 760 + Math.sin(a + 0.3) * 80, 0]], acc, 5);
    g.restore();
  }
  C.poly([[500, 300], [580, 340], [600, 440], [570, 560], [530, 660], [500, 690], [470, 660], [430, 560], [400, 440], [420, 340]]);
  for (let r = 0; r < 5; r++) for (let i = -1; i <= 1; i++) { const x = 500 + i * 38 + (r % 2) * 12 - 6, y = 410 + r * 44; C.st([[x - 15, y], [x, y + 20], [x + 15, y]], 5); }
  C.limb([[500, 360, 120], [500, 280, 90], [490, 220, 90]]);
  for (let i = 0; i < 4; i++) C.tuft(530, 180 + i * 25, -0.3 + i * 0.35, 85, 38);
  C.poly([[440, 195], [380, 200], [350, 225], [352, 262, 1], [372, 240], [430, 240]], acc, 7);
  C.poly([[430, 255], [380, 262], [385, 275], [440, 280]], acc, 6);
  C.poly([[420, 200], [470, 165], [540, 180], [560, 240], [530, 300], [470, 300], [430, 270]]);
  path(g, [[445, 215, 1], [470, 206], [492, 218, 1], [468, 229]]); g.fillStyle = '#f0e8d0'; g.fill(); g.strokeStyle = l; g.lineWidth = 6; g.stroke(); dot(g, 466, 218, 8, l);
}
function serpent(g, f, l, d, acc) {
  const C = beast(g, f, l, d, acc);
  const pts = [[640, 930, 4], [520, 900, 24], [430, 925, 32], [365, 875, 42], [425, 800, 56], [600, 800, 68], [720, 720, 78], [680, 610, 86], [500, 590, 92], [330, 540, 94], [300, 420, 94], [420, 350, 92], [580, 360, 88], [660, 280, 82], [600, 190, 74], [480, 190, 72]];
  const s = limbP(g, pts, 10); g.lineJoin = 'round'; g.strokeStyle = l; g.lineWidth = 14; g.stroke(); g.fillStyle = f; g.fill();
  const nrm = (i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  g.save(); limbP(g, pts, 10); g.clip();
  g.beginPath(); s.forEach((p, i) => { const n = nrm(i); g.lineTo(p[0] + n[0] * p[2] * 0.42, p[1] + n[1] * p[2] * 0.42); }); g.strokeStyle = d; g.lineWidth = 42; g.stroke();
  g.strokeStyle = l; g.lineWidth = 4; g.globalAlpha = 0.6; g.beginPath();
  for (let i = 8; i < s.length - 3; i += 3) { const p = s[i], n = nrm(i), w = p[2] / 2, q = s[i + 2]; g.moveTo(p[0] + n[0] * w, p[1] + n[1] * w); g.lineTo(p[0] + n[0] * w * 0.35, p[1] + n[1] * w * 0.35); g.moveTo(p[0] - n[0] * w * 0.8, p[1] - n[1] * w * 0.8); g.lineTo(q[0] - n[0] * w * 0.3, q[1] - n[1] * w * 0.3); g.lineTo(p[0] + n[0] * w * 0.2, p[1] + n[1] * w * 0.2); }
  g.stroke(); g.restore();
  g.save(); g.translate(470, 190); g.rotate(-0.12);
  C.st([[-120, 20], [-190, 30], [-230, 15]], 9, acc); C.st([[-190, 30], [-232, 48]], 9, acc);
  C.poly([[40, -40], [-30, -62], [-110, -40], [-160, -22], [-165, 5, 1], [-70, 12, 1], [-150, 50, 1], [-140, 68], [-50, 60], [40, 40]]);
  for (const x of [-148, -122]) { path(g, [[x - 8, 8], [x + 8, 9], [x, 38]], true, false); g.fillStyle = '#f4f0e6'; g.fill(); }
  path(g, [[-95, -22, 1], [-70, -35], [-45, -24, 1], [-70, -13]]); g.fillStyle = acc; g.fill(); g.strokeStyle = l; g.lineWidth = 6; g.stroke(); rect(g, -73, -32, 6, 18, l);
  g.restore();
}
function badger(g, f, l, d, acc) {
  const C = beast(g, f, l, d, acc), R = rng(5);
  const claws = (x, y, a) => { for (let i = -1; i <= 1; i++) { const b = a + i * 0.35; C.limb([[x + Math.cos(b) * 20, y + Math.sin(b) * 20, 18], [x + Math.cos(b + 0.2) * 62, y + Math.sin(b + 0.2) * 62, 0]], acc, 5); } };
  C.limb([[380, 560, 110], [330, 680, 80], [270, 760, 64]], d); claws(255, 775, 2.6);
  C.limb([[680, 560, 130], [640, 690, 84], [600, 790, 64]], d); claws(585, 805, 2.8);
  C.limb([[780, 470, 70], [870, 470, 60], [930, 520, 10]]);
  C.poly([[300, 420], [420, 330], [580, 310], [720, 350], [810, 450], [800, 570], [700, 640], [520, 650], [380, 620], [300, 560]]);
  for (let i = 0; i < 50; i++) { const x = 380 + R() * 380, y = 380 + R() * 210; if (Math.hypot((x - 560) / 220, (y - 480) / 130) < 1) C.st([[x, y], [x + 22, y + 8], [x + 40, y + 22]], 5, d); }
  C.limb([[700, 540, 160], [730, 660, 100], [760, 760, 70], [730, 810, 66]]); claws(705, 825, 2.9);
  C.limb([[420, 540, 130], [420, 670, 90], [400, 790, 70]]); claws(380, 810, 2.7);
  C.part(() => circ(g, 330, 380, 34)); dot(g, 330, 380, 18, acc);
  const H = [[380, 400], [300, 370], [220, 410], [120, 490], [100, 525], [130, 550], [230, 570], [330, 580], [400, 520]];
  C.poly(H, acc);
  g.save(); path(g, H); g.clip(); g.fillStyle = f; limbP(g, [[130, 505, 16], [230, 470, 60], [320, 440, 80], [420, 450, 110]]); g.fill(); limbP(g, [[200, 580, 30], [320, 570, 70], [420, 560, 90]]); g.fill(); g.restore();
  dot(g, 108, 522, 20, '#000'); dot(g, 235, 478, 12, acc); dot(g, 232, 479, 7, '#000');
}
export const HERALD = {
  gryffindor: { field: '#7a1612', field2: '#5a0e0d', charge: '#d0a03c', dark: '#a37826', line: '#3a1a08', acc: '#e6d8bc', fn: lion, name: 'GRYFFINDOR' },
  slytherin: { field: '#18402b', field2: '#0f2e1f', charge: '#bcc0c0', dark: '#8a9092', line: '#1c2224', acc: '#3f8a50', fn: serpent, name: 'SLYTHERIN' },
  ravenclaw: { field: '#1c2d5a', field2: '#132043', charge: '#b07c40', dark: '#8a5c2a', line: '#2a180a', acc: '#d8b070', fn: eagle, name: 'RAVENCLAW' },
  hufflepuff: { field: '#c09030', field2: '#a2761f', charge: '#2a2622', dark: '#4a443c', line: '#0e0c0a', acc: '#e6dcc4', fn: badger, name: 'HUFFLEPUFF' },
};
function drawBeast(g, h, cx, cy, size, o = {}) { const H = HERALD[h]; g.save(); g.translate(cx - size / 2, cy - size / 2); g.scale(size / 1000, size / 1000); H.fn(g, o.charge || H.charge, o.line || H.line, o.dark || H.dark, o.acc || H.acc); g.restore(); }
function diaper(g, w, h, c, step = 48) { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); for (let i = -h; i < w + h; i += step) { g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, 0); g.lineTo(i - h, h); } g.stroke(); g.fillStyle = c; for (let y = 0; y <= h / step; y++) for (let x = 0; x <= w / step; x++) { circ(g, x * step, y * step + step / 2, 3.5); g.fill(); } }
function shieldP(g, cx, cy, w, h) { g.beginPath(); g.moveTo(cx - w / 2, cy - h / 2); g.lineTo(cx + w / 2, cy - h / 2); g.lineTo(cx + w / 2, cy - h * 0.2); g.quadraticCurveTo(cx + w / 2, cy + h * 0.3, cx, cy + h / 2); g.quadraticCurveTo(cx - w / 2, cy + h * 0.3, cx - w / 2, cy - h * 0.2); g.closePath(); }
function crest(g, cx, cy, w, h) {
  const hs = ['gryffindor', 'slytherin', 'hufflepuff', 'ravenclaw'];
  g.save(); shieldP(g, cx, cy, w, h); g.clip();
  hs.forEach((k, i) => { const x = cx + (i % 2 ? 0 : -w / 2), y = cy + (i < 2 ? -h / 2 : 0); rect(g, x, y, w / 2, h / 2, HERALD[k].field); drawBeast(g, k, x + w / 4 + (i > 1 ? (i % 2 ? -w * 0.04 : w * 0.04) : 0), y + h * (i < 2 ? 0.25 : 0.2), w * (i < 2 ? 0.42 : 0.34)); });
  rect(g, cx - w * 0.02, cy - h / 2, w * 0.04, h, '#c9a040'); rect(g, cx - w / 2, cy - w * 0.02, w, w * 0.04, '#c9a040');
  g.restore();
  shieldP(g, cx, cy, w, h); g.strokeStyle = '#c9a040'; g.lineWidth = w * 0.05; g.stroke();
  shieldP(g, cx, cy, w * 0.3, h * 0.3); g.fillStyle = '#3a2a4a'; g.fill(); g.lineWidth = w * 0.025; g.stroke();
  text(g, 'H', cx, cy - h * 0.01, w * 0.22, '#e0b850', { b: true });
}

// ------------------------------------------------------------------ painters
const P = {};
const def = (name, w, h, kind, fb, fn) => { P[name] = { w, h, kind, fb, fn }; };

for (const k of Object.keys(HERALD)) {
  const H = HERALD[k];
  def('banner_' + k, 384, 768, 'cloth', H.field, (g, R, w, h) => {
    rect(g, 0, 0, w, h, H.field); diaper(g, w, h, H.field2, 48);
    const tr = k === 'hufflepuff' ? '#2a2622' : H.charge;
    frame(g, 18, 18, w - 36, h - 36, tr, 8); frame(g, 32, 32, w - 64, h - 64, tr, 2.5);
    rect(g, 32, 32, w - 64, 70, H.field2); rect(g, 32, 100, w - 64, 5, tr);
    for (let i = 0; i < 5; i++) { star(g, 72 + i * 60, 66, 15, 5); g.fillStyle = tr; g.fill(); }
    drawBeast(g, k, w / 2, 320, 300);
    for (let i = 0; i < 2; i++) { line(g, [[60, 540 + i * 40], [w / 2, 600 + i * 40], [w - 60, 540 + i * 40]], tr, i ? 6 : 16); }
    mottle(g, R, w, h, 10, 0.3); vignette(g, w, h, 0.4);
  });
  def('arms_' + k, 256, 320, 'paint', H.field, (g, R, w, h) => {
    rect(g, 0, 0, w, h, H.field); diaper(g, w, h, H.field2, 32);
    shieldP(g, w / 2, h / 2, w - 24, h - 24); g.strokeStyle = k === 'hufflepuff' ? '#2a2622' : H.charge; g.lineWidth = 8; g.stroke();
    drawBeast(g, k, w / 2, h * 0.42, 190); mottle(g, R, w, h, 5, 0.25);
  });
}
def('banner_school', 384, 768, 'cloth', '#3a2a3a', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#3b2638'); diaper(g, w, h, '#2c1c2b', 48);
  frame(g, 18, 18, w - 36, h - 36, '#c9a040', 8); frame(g, 32, 32, w - 64, h - 64, '#c9a040', 2.5);
  crest(g, w / 2, 320, 250, 310);
  for (let i = 0; i < 3; i++) { star(g, w / 2 + (i - 1) * 80, 110 - (i === 1 ? 20 : 0), 20, 8, 0.4); g.fillStyle = '#c9a040'; g.fill(); }
  path(g, [[70, 530], [w / 2, 560], [w - 70, 530], [w - 80, 580], [w / 2, 610], [80, 580]]); g.fillStyle = '#cdbb90'; g.fill();
  text(g, 'DRACO DORMIENS', w / 2, 578, 20, '#3a2410', { b: true, max: 200 });
  mottle(g, R, w, h, 10, 0.3); vignette(g, w, h, 0.4);
});
def('crest', 384, 480, 'paint', '#6a4a30', (g, R, w, h) => { rect(g, 0, 0, w, h, '#3b2638'); crest(g, w / 2, h / 2, w - 16, h - 16); mottle(g, R, w, h, 5, 0.2); });

// generic knightly arms
const TINCT = ['#7a1c16', '#1f3566', '#c49a3a', '#bdb8aa', '#24221f', '#234a2e', '#4a2a50'];
for (let i = 0; i < 8; i++) {
  const pairs = [[0, 2], [1, 3], [2, 4], [3, 0], [5, 2], [4, 3], [1, 2], [6, 3]];
  const [a, b] = pairs[i].map((q) => TINCT[q]);
  def('arms' + i, 192, 240, 'paint', a, (g, R, w, h) => {
    rect(g, 0, 0, w, h, a); g.fillStyle = b;
    switch (i) {
      case 0: line(g, [[-10, 170], [w / 2, 70], [w + 10, 170]], b, 40); break;
      case 1: rect(g, w / 2 - 20, 0, 40, h, b); rect(g, 0, 70, w, 40, b); break;
      case 2: line(g, [[0, -10], [w, h - 20]], b, 46); break;
      case 3: for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) rect(g, x * 32, y * 32, 32, 32, b); break;
      case 4: rect(g, 0, 0, w / 2, h * 0.45, b); rect(g, w / 2, h * 0.45, w / 2, h, b); break;
      case 5: for (let y = 30; y < h; y += 60) rect(g, 0, y, w, 28, b); break;
      case 6: for (const [x, y] of [[52, 60], [140, 60], [96, 150]]) { star(g, x, y, 30, 5); g.fill(); } break;
      default: line(g, [[0, 0], [w, h]], b, 34); line(g, [[w, 0], [0, h]], b, 34);
    }
    mottle(g, R, w, h, 6, 0.35); speckle(g, R, w, h, 200, 0.15);
  });
}
for (let i = 0; i < 4; i++) {
  const [a, b] = [[0, 2], [1, 3], [5, 2], [4, 2]][i].map((q) => TINCT[q]);
  def('pennon' + i, 256, 640, 'cloth', a, (g, R, w, h) => {
    rect(g, 0, 0, w, h, a); diaper(g, w, h, 'rgba(0,0,0,0.15)', 40);
    frame(g, 14, 14, w - 28, h - 28, b, 7);
    if (i === 0) { for (let k = 0; k < 3; k++) line(g, [[40, 230 + k * 90], [w / 2, 160 + k * 90], [w - 40, 230 + k * 90]], b, 26); }
    else if (i === 1) { rect(g, w / 2 - 18, 60, 36, 420, b); rect(g, 40, 170, w - 80, 36, b); }
    else if (i === 2) { for (let k = 0; k < 3; k++) rose(g, w / 2, 150 + k * 130, 46, 6, b, a); }
    else { g.save(); g.translate(w / 2, 260); rect(g, -9, -150, 18, 230, b); path(g, [[-9, 80], [9, 80], [0, 130]], true, false); g.fillStyle = b; g.fill(); rect(g, -60, -120, 120, 18, b); dot(g, 0, -160, 16, b); g.restore(); }
    mottle(g, R, w, h, 8, 0.35); vignette(g, w, h, 0.4);
  });
}

// honour roll
def('honours', 384, 576, 'paint', '#2a1c12', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#2b1d13'); mottle(g, R, w, h, 8, 0.3);
  frame(g, 12, 12, w - 24, h - 24, '#b8923e', 4);
  text(g, 'ROLL OF HONOUR', w / 2, 52, 28, '#c9a44a', { b: true });
  text(g, 'Head Boys & Head Girls', w / 2, 88, 18, '#b8923e', { i: true });
  const A = ['A.', 'B.', 'C.', 'E.', 'F.', 'G.', 'H.', 'M.', 'O.', 'R.', 'T.', 'W.'], B = ['Ashcombe', 'Blackwood', 'Coldwell', 'Dunmore', 'Fairweather', 'Greaves', 'Holloway', 'Kestrel', 'Larkspur', 'Mossop', 'Penhallow', 'Rushmere', 'Thistlewood', 'Wrenfield', 'Yarrow'];
  for (let i = 0; i < 16; i++) { const y = 128 + i * 27; text(g, String(1890 + i * 6), 40, y, 17, '#b8923e', { a: 'left' }); text(g, R.pick(A) + ' ' + R.pick(B), 110, y, 17, '#c9a44a', { a: 'left' }); }
});
def('plaque', 256, 128, 'paint', '#a08040', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#b08c44'); frame(g, 6, 6, w - 12, h - 12, '#4a3412', 3);
  text(g, 'SPECIAL AWARD', w / 2, 38, 22, '#3a2810', { b: true }); text(g, 'for Services to the School', w / 2, 68, 16, '#3a2810', { i: true }); scribble(g, R, 60, 98, 136, 1, 16, '#3a2810', 2);
});

// ------------------------------------------------------------------ history
function coast(R, cx, cy, rx, ry, n = 60, rough = 0.25) { const ph = [R() * 6, R() * 6, R() * 6, R() * 6]; return Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = 1 + rough * (Math.sin(a * 2 + ph[0]) * 0.6 + Math.sin(a * 3 + ph[1]) * 0.5 + Math.sin(a * 7 + ph[2]) * 0.3 + Math.sin(a * 13 + ph[3]) * 0.2) + (R() - 0.5) * 0.06; return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; }); }
function compass(g, x, y, r, c = '#4a3018', c2 = '#8a2a1a') {
  ringS(g, x, y, r * 0.8, c, 2);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, L = i % 2 ? r * 0.6 : r; path(g, [[x + Math.cos(a) * L, y + Math.sin(a) * L], [x + Math.cos(a + 0.4) * r * 0.2, y + Math.sin(a + 0.4) * r * 0.2], [x, y]], true, false); g.fillStyle = c; g.fill(); path(g, [[x + Math.cos(a) * L, y + Math.sin(a) * L], [x + Math.cos(a - 0.4) * r * 0.2, y + Math.sin(a - 0.4) * r * 0.2], [x, y]], true, false); g.fillStyle = c2; g.fill(); }
}
function oldMap(seed, title) {
  return (g, R, w, h) => {
    R = rng(seed); parchment(g, R, w, h, '#c4ad80');
    rect(g, 30, 30, w - 60, h - 60, 'rgba(90,110,105,0.28)');
    const ink = '#3e2a16';
    g.save(); g.beginPath(); g.rect(30, 30, w - 60, h - 60); g.clip();
    const cx = w * (0.2 + R() * 0.6), cy = h * 0.7;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; line(g, [[cx, cy], [cx + Math.cos(a) * w, cy + Math.sin(a) * w]], 'rgba(90,50,20,0.25)', 1.5); }
    const lands = [];
    for (let i = 0; i < 4; i++) lands.push(coast(R, w * (0.15 + i * 0.24 + R() * 0.1), h * (0.3 + R() * 0.4), w * (0.1 + R() * 0.1), h * (0.18 + R() * 0.2), 70, 0.35));
    const tints = ['rgba(150,110,50,0.5)', 'rgba(110,120,60,0.45)', 'rgba(150,70,50,0.4)', 'rgba(120,100,70,0.5)'];
    lands.forEach((L, i) => {
      for (let k = 3; k > 0; k--) { path(g, L); g.strokeStyle = 'rgba(50,70,70,0.12)'; g.lineWidth = k * 9; g.stroke(); }
      path(g, L); g.fillStyle = '#cdb88c'; g.fill(); g.fillStyle = tints[i]; g.fill(); g.strokeStyle = ink; g.lineWidth = 2.5; g.stroke();
      g.save(); path(g, L); g.clip();
      const mx = L.reduce((s, p) => s + p[0], 0) / L.length, my = L.reduce((s, p) => s + p[1], 0) / L.length;
      for (let k = 0; k < 9; k++) { const x = mx + (R() - 0.5) * 160, y = my + (R() - 0.5) * 160; if (k < 5) { line(g, [[x - 12, y + 8], [x, y - 10], [x + 12, y + 8]], ink, 2); line(g, [[x, y - 10], [x + 4, y + 8]], ink, 1.2); } else { dot(g, x, y, 7, 'rgba(60,80,40,0.7)'); line(g, [[x, y], [x, y + 12]], ink, 2); } }
      path(g, [[mx - 20, my - 60], [mx, my - 20], [mx - 15, my + 20], [mx + 30, my + 80], [mx + 60, my + 160]], false); g.strokeStyle = 'rgba(50,80,100,0.7)'; g.lineWidth = 2.5; g.stroke();
      g.restore();
      rect(g, mx - 5, my - 5, 10, 10, '#8a2a1a'); scribble(g, R, mx + 10, my, 60, 1, 12, ink, 1.8);
    });
    g.restore();
    compass(g, cx, cy, 46);
    frame(g, 30, 30, w - 60, h - 60, ink, 4); frame(g, 20, 20, w - 40, h - 40, ink, 2);
    for (let x = 30; x < w - 40; x += 40) { rect(g, x, 22, 20, 6, ink); rect(g, x, h - 28, 20, 6, ink); }
    rect(g, w / 2 - 190, 44, 380, 50, '#d6c49a'); frame(g, w / 2 - 190, 44, 380, 50, ink, 3);
    text(g, title, w / 2, 70, 24, ink, { f: SCRIPT, b: true, max: 350 });
    vignette(g, w, h, 0.4);
  };
}
def('map1', 768, 512, 'paper', '#b09a70', oldMap(11, 'The Known Wizarding World'));
def('map2', 768, 512, 'paper', '#b09a70', oldMap(27, 'Territories of the Giant Wars'));
def('map3', 512, 640, 'paper', '#b09a70', oldMap(5, 'Goblin Rebellions'));
def('timeline', 1024, 256, 'paper', '#b09a70', (g, R, w, h) => {
  parchment(g, R, w, h); const ink = '#3e2a16'; frame(g, 10, 10, w - 20, h - 20, ink, 3);
  line(g, [[40, 128], [w - 40, 128]], ink, 5);
  const ev = [['993', 'Founding'], ['1289', 'Convention'], ['1294', 'Tournament'], ['1612', 'Rebellion'], ['1631', 'Code of Wands'], ['1692', 'Statute'], ['1752', 'Uprising'], ['1811', 'Beings']];
  for (let i = 0; i <= 40; i++) line(g, [[50 + i * 23, 120], [50 + i * 23, 136]], ink, 1.5);
  ev.forEach(([y, s], i) => { const x = 80 + i * 123, up = i % 2 ? 1 : -1; dot(g, x, 128, 9, '#8a2a1a'); line(g, [[x, 128], [x, 128 + up * 40]], ink, 2); text(g, y, x, 128 + up * 58, 24, '#7a2014', { b: true }); text(g, s, x, 128 + up * 86, 17, ink, { i: true }); });
});
def('tree', 512, 640, 'paper', '#b09a70', (g, R, w, h) => {
  parchment(g, R, w, h); const ink = '#3e2a16'; frame(g, 16, 16, w - 32, h - 32, ink, 3);
  text(g, 'Lineage of the Founders', w / 2, 56, 28, ink, { f: SCRIPT, i: true, b: true });
  const node = (x, y, d, sp) => {
    if (d < 4) for (const s of [-1, 1]) { if (d > 1 && R() < 0.25) continue; const nx = x + s * sp, ny = y + 110; path(g, [[x, y], [x, y + 55], [nx, y + 55], [nx, ny]], false); g.strokeStyle = '#5a4a20'; g.lineWidth = 8 - d * 1.6; g.stroke(); node(nx, ny, d + 1, sp / 2); }
    g.beginPath(); g.ellipse(x, y, 26 - d * 3, 20 - d * 2, 0, 0, TAU); g.fillStyle = ['#7a2a1c', '#2a4a30', '#2a3a60', '#a07a2a'][(R() * 4) | 0]; g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke();
  };
  node(w / 2, 130, 0, 120);
});
def('board_hist', 1024, 512, 'chalk', '#262b29', (g, R, w, h) => {
  slate(g, R, w, h);
  chalkText(g, 'The Goblin Rebellions, 1612 – 1752', 50, 60, 40);
  wobble(g, R, [[50, 90], [700, 88]], CHALK, 3);
  ['1. Causes of unrest', '2. The uprising at Hogsmeade', '3. Ownership of goblin-wrought silver', '4. The Statute of Secrecy, 1692', '5. Consequences for the Ministry'].forEach((s, i) => chalkText(g, s, 60, 140 + i * 52, 28, i === 3 ? CHALKY : CHALK));
  chalkText(g, 'Essay: 18 inches by Friday', 60, 440, 30, CHALKR);
  wobble(g, R, [[700, 160], [980, 160]], CHALK2); for (let i = 0; i < 5; i++) { const x = 720 + i * 60; wobble(g, R, [[x, 148], [x, 172]]); }
  chalkText(g, '1612', 700, 200, 22); chalkText(g, '1752', 920, 200, 22);
  wobble(g, R, [...coast(R, 840, 340, 120, 90, 30, 0.3), [960, 340]], CHALK2, 3);
  for (let i = 0; i < 4; i++) { const x = 790 + R() * 100, y = 300 + R() * 80; wobble(g, R, [[x - 8, y - 8], [x + 8, y + 8]], CHALKR); wobble(g, R, [[x + 8, y - 8], [x - 8, y + 8]], CHALKR); }
});
def('board_old', 1024, 512, 'chalk', '#2a2c2a', (g, R, w, h) => {
  slate(g, R, w, h, '#2c2e2b');
  chalkText(g, 'Transfiguration — Thursday', 70, 80, 38, 'rgba(220,220,210,0.3)');
  scribble(g, R, 80, 160, 420, 6, 44, 'rgba(220,220,210,0.22)', 3);
  wobble(g, R, cpts(760, 270, 130), 'rgba(220,220,210,0.25)', 3); wobble(g, R, poly(g, 760, 270, 130, 3), 'rgba(220,220,210,0.25)', 3);
  mottle(g, R, w, h, 12, 0.25, '150,145,135');
});
// ------------------------------------------------------------------ tapestries and oils
function foliage(g, R, x, y, r, cols, n = 60, s = 1) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.85;
    const lit = clamp01(0.5 - (py - y) / r * 0.35 - (px - x) / r * 0.25 + (R() - 0.5) * 0.4);
    g.fillStyle = cols[Math.min(cols.length - 1, (lit * cols.length) | 0)];
    leafP(g, px, py, (10 + R() * 10) * s, (4 + R() * 3) * s, R() * TAU); g.fill();
  }
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function tapTree(g, R, x, y, h, cols, fruit) {
  limbP(g, [[x, y, h * 0.09], [x + 6, y - h * 0.3, h * 0.06], [x - 4, y - h * 0.6, h * 0.045]]); g.fillStyle = '#4a3622'; g.fill(); g.strokeStyle = '#2a1c10'; g.lineWidth = 2; g.stroke();
  for (const s of [-1, 1]) { limbP(g, [[x, y - h * 0.4, h * 0.035], [x + s * h * 0.12, y - h * 0.55, h * 0.02], [x + s * h * 0.18, y - h * 0.7, 2]]); g.fillStyle = '#4a3622'; g.fill(); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; dot(g, x + Math.cos(a) * h * 0.14, y - h * 0.75 + Math.sin(a) * h * 0.1, h * 0.15, cols[0]); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; foliage(g, R, x + Math.cos(a) * h * 0.13, y - h * 0.76 + Math.sin(a) * h * 0.1, h * 0.16, cols, 70, h / 220); }
  if (fruit) for (let i = 0; i < 12; i++) { const a = R() * TAU, d = R() * h * 0.22; dot(g, x + Math.cos(a) * d, y - h * 0.75 + Math.sin(a) * d * 0.8, h * 0.018, fruit); }
}
function millefleur(g, R, x0, y0, x1, y1, n) {
  const fl = ['#c8b890', '#a8442e', '#c09a40', '#6a7a9a', '#b8a0a0'];
  for (let i = 0; i < n; i++) {
    const x = lerpN(x0, x1, R()), y = lerpN(y0, y1, R()), h = 14 + R() * 18;
    line(g, [[x, y], [x + (R() - 0.5) * 6, y - h]], '#5e6a3a', 2);
    g.fillStyle = '#6a7440'; leafP(g, x, y - h * 0.3, 10, 4, -0.6); g.fill(); leafP(g, x, y - h * 0.5, 10, 4, -2.5); g.fill();
    rose(g, x, y - h, 5 + R() * 3, 5, fl[(R() * fl.length) | 0], '#3a2a14');
  }
}
const lerpN = (a, b, t) => a + (b - a) * t;
function tapBorder(g, R, w, h, bg = '#5a1e16', fg = '#b08c44') {
  const b = 34;
  g.strokeStyle = bg; g.lineWidth = b; g.strokeRect(b / 2, b / 2, w - b, h - b);
  frame(g, 5, 5, w - 10, h - 10, fg, 3); frame(g, b - 3, b - 3, w - 2 * b + 6, h - 2 * b + 6, fg, 3);
  const run = (x, y, L, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); for (let t = 0; t <= L; t += 4) g.lineTo(t, Math.sin(t / 14) * 6); g.strokeStyle = '#7a7a40'; g.lineWidth = 2.5; g.stroke(); for (let t = 10; t < L; t += 22) { g.fillStyle = '#6e7a3c'; leafP(g, t, Math.sin(t / 14) * 6, 11, 4, (t / 22) % 2 < 1 ? -0.8 : 0.8); g.fill(); if (((t / 22) | 0) % 3 === 0) rose(g, t + 8, 0, 7, 5, fg, '#3a1a10'); } g.restore(); };
  run(b, b / 2, w - 2 * b, 0); run(b, h - b / 2, w - 2 * b, 0); run(b / 2, b, h - 2 * b, Math.PI / 2); run(w - b / 2, b, h - 2 * b, Math.PI / 2);
  for (const [x, y] of [[b / 2, b / 2], [w - b / 2, b / 2], [b / 2, h - b / 2], [w - b / 2, h - b / 2]]) { rect(g, x - 13, y - 13, 26, 26, '#2a3450'); rose(g, x, y, 12, 8, fg, bg); }
}
function weave(g, R, w, h) {
  for (let y = 0; y < h; y += 3) rect(g, 0, y, w, 1, 'rgba(0,0,0,0.13)');
  for (let i = 0; i < 900; i++) rect(g, R() * w, R() * h, 4 + R() * 14, 2, R() < 0.5 ? 'rgba(255,240,210,0.06)' : 'rgba(0,0,0,0.1)');
  rect(g, 0, 0, w, h, 'rgba(120,100,70,0.12)'); mottle(g, R, w, h, 16, 0.3); vignette(g, w, h, 0.45);
}
const INK = '#241810';
function shape(g, pts, c, lw = 2.5, sm = true) { path(g, pts, true, sm); g.fillStyle = c; g.fill(); if (lw) { g.strokeStyle = INK; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } }
function tlimb(g, pts, c, lw = 2.5) { limbP(g, pts); g.fillStyle = c; g.fill(); if (lw) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); } }
/** Robed figure, feet at (x,y), about 100*s tall. */
function tapFig(g, x, y, s, robe, o = {}) {
  g.save(); g.translate(x, y); g.scale(s * (o.dir || 1), s);
  const skin = o.skin || '#c8a888', trim = o.trim || '#b08c44', hair = o.hair || '#4a2c18';
  if (o.staff) { line(g, [[26, 4], [24, -112]], '#3a2614', 4); dot(g, 24, -116, 6, trim); }
  if (o.long) shape(g, [[-10, -92], [10, -92], [14, -60], [-14, -60]], hair);
  shape(g, [[-17, 0], [-12, -40], [-11, -70], [0, -75], [11, -70], [12, -40], [17, 0]], robe);
  for (const k of [-7, 0, 7]) { path(g, [[k * 0.5, -45], [k, -20], [k * 1.5, -2]], false); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 2; g.stroke(); }
  line(g, [[-15, -6], [15, -6]], trim, 4); line(g, [[-11, -46], [11, -46]], trim, 4);
  if (o.cape) shape(g, [[-14, -68], [0, -76], [14, -68], [12, -56], [0, -60], [-12, -56]], o.cape);
  tlimb(g, [[-10, -66, 10], [-16, -50, 9], [-12, -38, 9]], robe); dot(g, -11, -34, 4, skin);
  const hx = o.hx ?? 24, hy = o.hy ?? -56;
  tlimb(g, [[9, -66, 10], [17, -52, 9], [hx, hy, 9]], robe); dot(g, hx + 3, hy - 1, 4.5, skin);
  if (o.wand) { line(g, [[hx + 3, hy], [hx + 20, hy - 16]], '#2a1a10', 2.5); star(g, hx + 23, hy - 19, 9, 8, 0.4); g.fillStyle = '#e0c070'; g.fill(); }
  if (o.sword) { line(g, [[hx + 2, hy], [hx + 14, hy - 44]], '#c8c8c0', 4); line(g, [[hx - 5, hy - 8], [hx + 12, hy - 3]], trim, 4); }
  g.beginPath(); g.ellipse(1, -85, 9, 11, 0, 0, TAU); g.fillStyle = skin; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
  shape(g, [[-10, -84], [-8, -96], [2, -99], [11, -92], [4, -90], [-4, -88], [-6, -78]], hair, 1.5);
  if (o.beard) shape(g, [[-6, -82], [10, -82], [6, -64], [2, -56], [-3, -66]], o.beard, 1.5);
  if (o.helm) { shape(g, [[-11, -86], [-8, -99], [2, -103], [11, -96], [12, -87]], '#8a8a88'); line(g, [[6, -87], [6, -80]], '#6a6a68', 3); }
  if (o.hat) shape(g, [[-16, -92], [-6, -96], [-2, -124], [8, -96], [17, -92]], o.hat);
  if (o.crown) shape(g, [[-8, -94], [-9, -104], [-4, -99], [1, -106], [5, -99], [10, -104], [9, -94]], trim, 1.5, false);
  dot(g, 5, -86, 1.4, INK);
  if (o.shield) { shieldP(g, -8, -44, 26, 34); g.fillStyle = o.shield; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); line(g, [[-8, -60], [-8, -30]], trim, 4); line(g, [[-20, -50], [4, -50]], trim, 4); }
  g.restore();
}
function tapHorse(g, x, y, s, c, dir = 1, cap) {
  g.save(); g.translate(x, y); g.scale(s * dir, s);
  for (const [lx, k] of [[-30, -6], [24, 8]]) tlimb(g, [[lx, -50, 12], [lx + k, -25, 8], [lx + k * 1.6, 0, 7]], '#00000055');
  for (const [lx, k] of [[-30, -6], [24, 8]]) tlimb(g, [[lx, -50, 12], [lx + k, -25, 8], [lx + k * 1.6, 0, 7]], c);
  tlimb(g, [[-40, -66, 10], [-56, -50, 12], [-54, -24, 4]], '#3a2a1c');
  tlimb(g, [[-40, -62, 30], [0, -60, 32], [30, -64, 32]], c);
  tlimb(g, [[30, -68, 26], [46, -96, 18], [52, -104, 16]], c);
  tlimb(g, [[50, -106, 18], [66, -96, 13], [74, -88, 10]], c);
  shape(g, [[46, -110], [48, -122], [54, -112]], c, 2);
  tlimb(g, [[26, -80, 8], [38, -100, 9], [46, -112, 6]], '#3a2a1c', 1.5);
  dot(g, 58, -102, 2, INK);
  for (const [lx, k] of [[-36, 6], [30, 14]]) tlimb(g, [[lx, -54, 13], [lx + k, -28, 8], [lx + k * 0.6, k > 10 ? -10 : 0, 7]], c);
  if (cap) { shape(g, [[-44, -78], [0, -76], [40, -80], [46, -36], [0, -32], [-48, -36]], cap); line(g, [[-46, -40], [44, -40]], '#b08c44', 4); for (let i = -1; i <= 1; i++) rose(g, i * 26, -56, 8, 5, '#b08c44'); }
  g.restore();
}
function tapCastle(g, R, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const st = '#9a8c74', st2 = '#7c705c', rf = '#3a4460';
  const tower = (tx, top, w, roof = true) => { shape(g, [[tx - w / 2, 0], [tx - w / 2, top], [tx + w / 2, top], [tx + w / 2, 0]], st, 2.5, false); rect(g, tx + w * 0.15, top + 2, w * 0.33, -top - 4, st2); for (let yy = top + 12; yy < -4; yy += 12) line(g, [[tx - w / 2 + 2, yy], [tx + w / 2 - 2, yy]], 'rgba(40,30,20,0.25)', 1.2); for (let yy = top + 18; yy < -20; yy += 34) shape(g, [[tx - 4, yy + 14], [tx - 4, yy], [tx, yy - 6], [tx + 4, yy], [tx + 4, yy + 14]], '#2a2018', 0, false); if (roof) { shape(g, [[tx - w / 2 - 5, top], [tx, top - w * 1.5], [tx + w / 2 + 5, top]], rf, 2.5, false); line(g, [[tx, top - w * 1.5], [tx, top - w * 1.5 - 18]], INK, 2); shape(g, [[tx, top - w * 1.5 - 18], [tx + 16, top - w * 1.5 - 13], [tx, top - w * 1.5 - 8]], '#8a2a1c', 1, false); } };
  tower(-20, -170, 40); tower(50, -130, 30); tower(-80, -120, 28);
  shape(g, [[-120, 0], [-120, -70], [120, -70], [120, 0]], st, 2.5, false);
  for (let i = -120; i < 120; i += 20) shape(g, [[i, -70], [i, -82], [i + 11, -82], [i + 11, -70]], st, 2, false);
  for (let yy = -58; yy < 0; yy += 12) { line(g, [[-118, yy], [118, yy]], 'rgba(40,30,20,0.25)', 1.2); for (let i = -110 + (yy % 24 ? 10 : 0); i < 118; i += 22) line(g, [[i, yy], [i, yy + 12]], 'rgba(40,30,20,0.2)', 1); }
  tower(-120, -100, 34); tower(120, -100, 34);
  shape(g, [[-18, 0], [-18, -30], [0, -48], [18, -30], [18, 0]], '#2a2018', 2.5);
  g.restore();
}
const GREENS = ['#1e2a1c', '#2c3c26', '#3e5030', '#56663a', '#7a8048'];
def('tapestry_war', 1024, 680, 'cloth', '#4a3a2c', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#2a3040');
  for (let i = 0; i < 70; i++) { star(g, R() * w, 40 + R() * 220, 3 + R() * 4, 6, 0.5); g.fillStyle = 'rgba(200,170,100,0.55)'; g.fill(); }
  shape(g, [[0, 300], [200, 230], [420, 270], [640, 200], [1024, 260], [1024, 700, 1], [0, 700, 1]], '#3a4634', 0);
  tapCastle(g, R, 700, 290, 0.95);
  shape(g, [[0, 360], [260, 320], [520, 350], [760, 300], [1024, 340], [1024, 700, 1], [0, 700, 1]], '#2e3a26', 0);
  millefleur(g, R, 30, 340, w - 30, h - 30, 260);
  tapTree(g, R, 110, 420, 300, GREENS, '#a8442e'); tapTree(g, R, 330, 360, 200, GREENS); tapTree(g, R, 930, 430, 280, GREENS, '#c09a40');
  // standards
  for (const [x, c] of [[230, '#7a1c16'], [470, '#1f3566']]) { line(g, [[x, 560], [x, 250]], '#3a2614', 5); shape(g, [[x, 256], [x + 70, 262], [x + 56, 285], [x + 72, 310], [x, 306]], c, 2.5, false); star(g, x + 28, 282, 14, 5); g.fillStyle = '#c09a40'; g.fill(); }
  for (let i = 0; i < 6; i++) tapFig(g, 150 + i * 62 + R() * 10, 470 + (i % 2) * 18, 1.25, ['#7a2a1c', '#2a3a60', '#8a6a2a'][i % 3], { helm: true, shield: ['#2a3a60', '#8a6a2a', '#7a2a1c'][i % 3], sword: i % 2, hx: 22, hy: -62 });
  for (let i = 0; i < 5; i++) tapFig(g, 640 + i * 58, 480 + (i % 2) * 20, 0.95, ['#4a4030', '#5a4a2a', '#3a4030'][i % 3], { dir: -1, skin: '#8a8a60', hair: '#2a2a20', sword: true, hx: 24, hy: -66, trim: '#6a5a40' });
  tapHorse(g, 300, 620, 1.5, '#c8bca4', 1, '#7a1c16'); tapFig(g, 300, 540, 1.2, '#8a8a88', { helm: true, cape: '#7a1c16', sword: true, hx: 26, hy: -80, shield: '#7a1c16' });
  tapFig(g, 520, 630, 1.9, '#3a2a50', { beard: '#c8c0b0', hair: '#c8c0b0', hat: '#3a2a50', wand: true, hx: 26, hy: -78, staff: false });
  for (let i = 0; i < 40; i++) { const t = i / 40; dot(g, 615 + t * 130 + (R() - 0.5) * 20, 445 - Math.sin(t * 3) * 30 + (R() - 0.5) * 24, 2 + R() * 4, 'rgba(230,190,100,0.8)'); }
  tapFig(g, 800, 625, 1.3, '#5a3a2a', { dir: -1, skin: '#8a8a60', hair: '#1a1a14', crown: true, sword: true, hx: 24, hy: -70, shield: '#4a4a44' });
  tapBorder(g, R, w, h); weave(g, R, w, h);
});
def('tapestry_found', 1024, 680, 'cloth', '#3a3a2c', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#26304a');
  for (let i = 0; i < 90; i++) { star(g, R() * w, 40 + R() * 260, 3 + R() * 5, 8, 0.4); g.fillStyle = 'rgba(210,180,110,0.6)'; g.fill(); }
  for (let i = 0; i < 24; i++) { const a = Math.PI + (i / 23) * Math.PI; line(g, [[512 + Math.cos(a) * 150, 300 + Math.sin(a) * 150], [512 + Math.cos(a) * 420, 300 + Math.sin(a) * 420]], 'rgba(200,160,80,0.16)', 10); }
  shape(g, [[200, 400], [340, 320], [512, 300], [690, 320], [830, 400]], '#4a4a40', 3);
  tapCastle(g, R, 512, 320, 1.15);
  shape(g, [[0, 400], [300, 370], [512, 385], [720, 370], [1024, 400], [1024, 700, 1], [0, 700, 1]], '#2c3a2a', 0);
  rect(g, 0, 400, w, 40, 'rgba(60,80,110,0.6)'); for (let i = 0; i < 60; i++) rect(g, R() * w, 404 + R() * 34, 20 + R() * 30, 2, 'rgba(180,190,200,0.35)');
  shape(g, [[0, 450], [512, 430], [1024, 450], [1024, 700, 1], [0, 700, 1]], '#33402a', 0);
  millefleur(g, R, 30, 450, w - 30, h - 30, 240);
  tapTree(g, R, 100, 520, 380, GREENS, '#c09a40'); tapTree(g, R, 924, 520, 380, GREENS, '#a8442e');
  const F = [['gryffindor', 250, 1, { beard: '#8a4a20', hair: '#8a4a20', sword: true, hx: 26, hy: -64 }], ['hufflepuff', 410, 1, { long: true, hair: '#a0602a', hx: 24, hy: -58, cup: true }], ['ravenclaw', 614, -1, { long: true, hair: '#1e1a18', crown: true, wand: true, hx: 24, hy: -70 }], ['slytherin', 774, -1, { beard: '#b8b4a8', hair: '#b8b4a8', staff: true, hx: 22, hy: -58 }]];
  for (const [k, x, d, o] of F) {
    const H = HERALD[k];
    tapFig(g, x, 625, 2.3, H.field, { dir: d, cape: H.charge, trim: k === 'hufflepuff' ? '#2a2622' : H.charge, ...o });
    if (o.cup) { shape(g, [[x + 52, 470], [x + 76, 470], [x + 66, 488], [x + 62, 488]], '#d0a840', 2, false); line(g, [[x + 64, 488], [x + 64, 500]], '#d0a840', 4); }
    const sx = x + (d > 0 ? -10 : 10), sy = 250 + (Math.abs(x - 512) < 200 ? -90 : 40);
    if (Math.abs(x - 512) > 200) { shieldP(g, sx, sy, 90, 110); g.fillStyle = H.field; g.fill(); g.strokeStyle = '#c09a40'; g.lineWidth = 5; g.stroke(); drawBeast(g, k, sx, sy - 8, 70); }
  }
  tapBorder(g, R, w, h, '#4a1a18'); weave(g, R, w, h);
});
def('tapestry_hunt', 1024, 680, 'cloth', '#3a2a24', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#5a2420'); millefleur(g, R, 30, 60, w - 30, h - 20, 520);
  g.beginPath(); g.ellipse(512, 560, 360, 80, 0, 0, TAU); g.fillStyle = '#26344a'; g.fill();
  g.save(); g.clip(); millefleur(g, R, 150, 490, 880, 650, 90); g.restore();
  tapTree(g, R, 170, 560, 440, GREENS, '#c09a40'); tapTree(g, R, 860, 560, 440, GREENS, '#c8b890'); tapTree(g, R, 512, 520, 420, GREENS, '#a8442e');
  tapHorse(g, 480, 590, 1.9, '#d8d0bc', 1);
  shape(g, [[480 + 56 * 1.9, 590 - 110 * 1.9], [480 + 84 * 1.9, 590 - 146 * 1.9], [480 + 62 * 1.9, 590 - 106 * 1.9]], '#d0b060', 2, false);
  tapFig(g, 730, 600, 2.1, '#26344a', { dir: -1, long: true, hair: '#a07a30', crown: true, hx: 26, hy: -60 });
  g.save(); g.translate(190, 470); g.scale(0.16, 0.16); lion(g, '#c09a40', INK, '#9a7430', '#e0d4b8'); g.restore();
  tapBorder(g, R, w, h, '#1e2a40'); weave(g, R, w, h);
});

function brush(g, R, x0, y0, x1, y1, n, col, len = 14, a = 0, wd = 4, alpha = 0.25) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = lerpN(x0, x1, R()), y = lerpN(y0, y1, R()), an = a + (R() - 0.5) * 0.8, l = len * (0.5 + R()); g.strokeStyle = `rgba(${col(x, y, R)},${alpha * (0.5 + R())})`; g.lineWidth = wd * (0.6 + R() * 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); }
}
function ridge(g, R, w, h, y, amp, col, seedF = 1) { const p1 = R() * 6, p2 = R() * 6, p3 = R() * 6; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y - amp * (0.5 * Math.sin(x * 0.006 * seedF + p1) + 0.3 * Math.sin(x * 0.017 * seedF + p2) + 0.12 * Math.sin(x * 0.05 + p3) + (R() - 0.5) * 0.04)); g.lineTo(w, h); g.closePath(); g.fillStyle = col; g.fill(); }
function oilCastle(g, R, x, y, s, col, lit, win) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const T = [[-70, 60, 18], [-48, 95, 22], [-20, 130, 26], [10, 80, 50], [45, 110, 20], [68, 70, 16], [-5, 160, 14]];
  for (const [tx, th, tw] of T) { rect(g, tx - tw / 2, -th, tw, th + 20, col); rect(g, tx - tw / 2, -th, tw * 0.3, th + 20, lit); path(g, [[tx - tw / 2 - 3, -th], [tx, -th - tw * 1.6], [tx + tw / 2 + 3, -th]], true, false); g.fillStyle = col; g.fill(); path(g, [[tx - tw / 2 - 3, -th], [tx, -th - tw * 1.6], [tx - tw * 0.15, -th]], true, false); g.fillStyle = lit; g.fill(); for (let i = 0; i < 4; i++) if (R() < 0.6) rect(g, tx + (R() - 0.5) * tw * 0.6, -R() * th, 3, 6, win); }
  rect(g, -85, -30, 170, 50, col); g.restore();
}
function oilTree(g, R, x, y, r, dark, mid, lit) {
  rect(g, x - r * 0.06, y, r * 0.12, r * 1.3, `rgb(${dark})`);
  for (let i = 0; i < 160; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.9; const k = 0.5 - (py - y) / r * 0.4 - (px - x) / r * 0.3 + (R() - 0.5) * 0.5; dot(g, px, py, r * (0.06 + R() * 0.1), `rgba(${k < 0.4 ? dark : k < 0.75 ? mid : lit},0.75)`); }
}
function varnish(g, R, w, h) { mottle(g, R, w, h, 10, 0.22, '60,40,10'); rect(g, 0, 0, w, h, 'rgba(110,80,30,0.12)'); vignette(g, w, h, 0.75); for (let i = 0; i < 30; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 40; y += (R() - 0.5) * 40; g.lineTo(x, y); } g.strokeStyle = 'rgba(20,12,5,0.12)'; g.lineWidth = 1; g.stroke(); } }
def('landscape', 768, 540, 'oil', '#4a4a38', (g, R, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, 300); gr.addColorStop(0, '#3c4652'); gr.addColorStop(0.6, '#8a8676'); gr.addColorStop(1, '#c4ae84'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const cx = R() * w, cy = 50 + R() * 150; for (let k = 0; k < 40; k++) { const px = cx + (R() - 0.5) * 200, py = cy + (R() - 0.5) * 40; dot(g, px, py, 12 + R() * 26, py < cy ? 'rgba(220,205,175,0.10)' : 'rgba(70,70,75,0.10)'); } }
  ridge(g, R, w, h, 250, 90, '#7a7a78'); ridge(g, R, w, h, 290, 60, '#5e6254', 1.4);
  path(g, [[330, 380], [400, 300], [600, 290], [700, 380]]); g.fillStyle = '#3e3a32'; g.fill();
  oilCastle(g, R, 500, 305, 1.05, '#3a3632', '#6e6454', '#e0b060');
  const lg = g.createLinearGradient(0, 360, 0, 470); lg.addColorStop(0, '#9a9078'); lg.addColorStop(1, '#4a4c48'); g.fillStyle = lg; g.fillRect(0, 365, w, 120);
  brush(g, R, 0, 370, w, 470, 260, () => (R() < 0.5 ? '200,185,150' : '50,52,50'), 30, 0, 2.5, 0.3);
  ridge(g, R, w, h, 470, 30, '#3a3a24', 1.2);
  brush(g, R, 0, 450, w, h, 500, () => (R() < 0.5 ? '90,84,48' : '30,30,18'), 12, -1.3, 3, 0.4);
  oilTree(g, R, 90, 250, 110, '22,26,16', '44,50,28', '86,84,50'); oilTree(g, R, 210, 330, 70, '22,26,16', '44,50,28', '86,84,50'); oilTree(g, R, 720, 360, 70, '22,26,16', '44,50,28', '80,78,48');
  varnish(g, R, w, h);
});
def('landscape2', 768, 540, 'oil', '#4a4030', (g, R, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, 300); gr.addColorStop(0, '#2a2e40'); gr.addColorStop(0.55, '#7a5a50'); gr.addColorStop(1, '#d09a58'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const sg = g.createRadialGradient(470, 270, 5, 470, 270, 260); sg.addColorStop(0, 'rgba(255,210,140,0.9)'); sg.addColorStop(0.15, 'rgba(240,170,100,0.5)'); sg.addColorStop(1, 'rgba(200,120,80,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, 320);
  brush(g, R, 0, 60, w, 240, 160, (x, y) => (y > 150 ? '220,150,100' : '60,50,64'), 70, 0, 8, 0.25);
  ridge(g, R, w, h, 290, 50, '#5a4648');
  path(g, [[0, 330], [0, 170, 1], [140, 180], [260, 230], [330, 320]]); g.fillStyle = '#2a2220'; g.fill();
  oilCastle(g, R, 130, 200, 0.9, '#2a2220', '#4a3830', '#f0b860');
  const lg = g.createLinearGradient(0, 305, 0, h); lg.addColorStop(0, '#8a6448'); lg.addColorStop(1, '#1c1a1c'); g.fillStyle = lg; g.fillRect(0, 308, w, h);
  for (let i = 0; i < 160; i++) { const y = 312 + R() * 200, sp = 30 + (y - 310) * 0.6; rect(g, 470 + (R() - 0.5) * sp * 2, y, 10 + R() * 40, 2.5, 'rgba(240,180,110,0.4)'); }
  for (let i = 0; i < 7; i++) { const x = 300 + i * 62 + R() * 20, y = 370 + (i % 3) * 34 + R() * 10, s = 0.7 + (y - 360) / 120; path(g, [[x - 26 * s, y], [x + 26 * s, y], [x + 16 * s, y + 10 * s], [x - 16 * s, y + 10 * s]], true, false); g.fillStyle = '#16110e'; g.fill(); for (let k = -1; k <= 1; k++) dot(g, x + k * 10 * s, y - 5 * s, 5 * s, '#16110e'); const gl = g.createRadialGradient(x + 22 * s, y - 16 * s, 0, x + 22 * s, y - 16 * s, 22 * s); gl.addColorStop(0, 'rgba(255,210,120,1)'); gl.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = gl; g.fillRect(x - 5, y - 45 * s, 60 * s, 60 * s); }
  brush(g, R, 0, h - 90, 200, h, 120, () => '20,18,14', 50, -1.5, 3, 0.8);
  varnish(g, R, w, h);
});
def('stilllife', 512, 640, 'oil', '#3a2c20', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#1e1812'); const bg = g.createRadialGradient(200, 260, 10, 240, 300, 360); bg.addColorStop(0, '#5a4630'); bg.addColorStop(1, '#16110c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  rect(g, 0, 440, w, 200, '#3a2618'); rect(g, 0, 440, w, 8, '#6a4a2c');
  path(g, [[60, 445], [300, 440], [330, 640], [40, 640]]); g.fillStyle = '#5a1c18'; g.fill(); brush(g, R, 60, 450, 310, 640, 60, () => '20,5,5', 60, 1.5, 8, 0.4);
  for (let i = 0; i < 3; i++) { rect(g, 300 - i * 8, 400 - i * 36, 150, 36, ['#4a2a1a', '#2a3a2a', '#6a4a24'][i]); rect(g, 300 - i * 8, 400 - i * 36, 150, 5, 'rgba(255,220,160,0.2)'); for (let k = 0; k < 4; k++) rect(g, 320 - i * 8 + k * 32, 404 - i * 36, 4, 28, '#a08040'); }
  const cg = g.createLinearGradient(170, 0, 270, 0); cg.addColorStop(0, '#5a3c14'); cg.addColorStop(0.35, '#e0b860'); cg.addColorStop(1, '#4a3010');
  path(g, [[160, 250, 1], [280, 250, 1], [262, 320], [228, 345], [226, 410], [262, 440, 1], [178, 440, 1], [214, 410], [212, 345], [178, 320]]); g.fillStyle = cg; g.fill();
  for (const [x, y, r, c] of [[110, 420, 30, '150,40,30'], [150, 432, 22, '170,120,40'], [380, 300, 26, '120,130,50']]) { const fg = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r); fg.addColorStop(0, `rgb(${c})`); fg.addColorStop(1, '#1a0e08'); g.fillStyle = fg; circ(g, x, y, r); g.fill(); }
  rect(g, 120, 200, 16, 150, '#c8b898'); rect(g, 130, 200, 6, 150, '#8a7a60'); const fl = g.createRadialGradient(128, 180, 2, 128, 180, 90); fl.addColorStop(0, 'rgba(255,230,170,1)'); fl.addColorStop(0.12, 'rgba(255,180,90,0.6)'); fl.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = fl; g.fillRect(30, 80, 200, 200);
  varnish(g, R, w, h);
});

// ------------------------------------------------------------------ arithmancy
const SQ3 = [[4, 9, 2], [3, 5, 7], [8, 1, 6]], SQ4 = [[16, 3, 2, 13], [5, 10, 11, 8], [9, 6, 7, 12], [4, 15, 14, 1]];
function magicSq(g, R, x, y, s, M, c, lw = 3, chalk = true) {
  const n = M.length, d = s / n;
  for (let i = 0; i <= n; i++) { wobble(g, R, [[x + i * d, y], [x + i * d, y + s]], c, lw, chalk ? 1.5 : 0); wobble(g, R, [[x, y + i * d], [x + s, y + i * d]], c, lw, chalk ? 1.5 : 0); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) text(g, String(M[i][j]), x + (j + 0.5) * d, y + (i + 0.52) * d, d * 0.5, c, { f: chalk ? HAND : SCRIPT });
}
def('board_arith', 1024, 512, 'chalk', '#22262a', (g, R, w, h) => {
  slate(g, R, w, h, '#20252a');
  chalkText(g, 'Agrippan Reduction', 40, 50, 36);
  for (let i = 0; i < 9; i++) { const x = 60 + i * 52; chalkText(g, String(i + 1), x, 110, 30, CHALKY, 'center'); for (let k = 0; k < 3; k++) { const ch = i + k * 9; if (ch < 26) chalkText(g, String.fromCharCode(65 + ch), x, 155 + k * 38, 26, CHALK, 'center'); } }
  wobble(g, R, [[35, 132], [505, 132]], CHALK2);
  chalkText(g, '7 + 3 + 9 = 19 → 1 + 9 = 10 → 1', 40, 300, 28);
  chalkText(g, 'φ = (1 + √5) / 2 ≈ 1.618', 40, 350, 28, CHALKB);
  chalkText(g, 'Σ k = n(n+1)/2      1 1 2 3 5 8 13 21', 40, 400, 26);
  chalkText(g, 'Character · Heart · Social', 40, 455, 26, CHALK2);
  magicSq(g, R, 560, 50, 180, SQ3, CHALK);
  chalkText(g, '= 15', 760, 140, 30, CHALKY);
  wobble(g, R, cpts(860, 340, 130)); wobble(g, R, poly(g, 860, 340, 130, 7, 3), CHALKB, 2.5); wobble(g, R, poly(g, 860, 340, 130, 7, 2), CHALK2, 2);
  poly(g, 860, 340, 152, 7).slice(0, 7).forEach((p, i) => chalkText(g, String(i + 1), p[0], p[1], 22, CHALKY, 'center'));
  magicSq(g, R, 560, 280, 150, SQ4, CHALK2, 2);
});
def('board_arith2', 768, 512, 'chalk', '#22262a', (g, R, w, h) => {
  slate(g, R, w, h, '#20252a');
  for (let r = 0; r < 8; r++) { let v = 1; for (let k = 0; k <= r; k++) { chalkText(g, String(v), 220 + (k - r / 2) * 50, 70 + r * 50, 26, v % 2 ? CHALK : CHALKB, 'center'); v = (v * (r - k)) / (k + 1); } }
  wobble(g, R, [[470, 420], [470, 150], [700, 420], [470, 420]]);
  chalkText(g, 'a² + b² = c²', 520, 100, 34, CHALKY);
  chalkText(g, '3', 440, 290, 28); chalkText(g, '4', 580, 450, 28); chalkText(g, '5', 600, 270, 28);
  wobble(g, R, cpts(547, 343, 77), CHALK2, 2);
});
function numChart(seed, kind) {
  return (g, R, w, h) => {
    R = rng(seed); const dark = kind === 2; const ink = dark ? '#c8a860' : '#3a2814', acc = dark ? '#e0c080' : '#8a2a1a';
    if (dark) { rect(g, 0, 0, w, h, '#1a2238'); mottle(g, R, w, h, 8, 0.3); } else parchment(g, R, w, h);
    frame(g, 14, 14, w - 28, h - 28, ink, 4); frame(g, 24, 24, w - 48, h - 48, ink, 1.5);
    text(g, ['Tabula Numerorum', 'De Harmonia Septem', 'Rota Fortunae'][kind], w / 2, 64, 32, ink, { f: SCRIPT, i: true, b: true });
    const cx = w / 2, cy = 290, r = 180;
    if (kind === 0) {
      magicSq(g, R, cx - 160, 120, 320, SQ4, ink, 3, false);
      for (let i = 0; i < 9; i++) { text(g, String(i + 1), 76 + i * 45, 490, 30, acc, { f: SCRIPT, b: true }); for (let k = 0; k < 3; k++) if (i + k * 9 < 26) text(g, String.fromCharCode(65 + i + k * 9), 76 + i * 45, 530 + k * 28, 20, ink); }
    } else {
      const n = kind === 1 ? 7 : 12;
      ringS(g, cx, cy, r, ink, 4); ringS(g, cx, cy, r * 0.8, ink, 2); ringS(g, cx, cy, r * 0.3, acc, 3);
      line(g, poly(g, cx, cy, r * 0.8, n, kind === 1 ? 3 : 5), acc, 2.5); line(g, poly(g, cx, cy, r * 0.8, n, kind === 1 ? 2 : 4), ink, 1.5);
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / n) * TAU; text(g, String(i + 1), cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9, 24, ink, { f: SCRIPT, b: true }); dot(g, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, 6, acc); }
      if (kind === 2) for (let i = 0; i < 60; i++) dot(g, 40 + R() * (w - 80), 100 + R() * (h - 140), 1 + R() * 2, 'rgba(230,210,160,0.6)');
      scribble(g, R, 60, 510, w - 120, 4, 24, ink, 2);
    }
  };
}
def('num1', 512, 640, 'paper', '#b09a70', numChart(3, 0));
def('num2', 512, 640, 'paper', '#b09a70', numChart(4, 1));
def('num3', 512, 640, 'paper', '#1a2238', numChart(5, 2));
def('numfloor', 1024, 1024, 'inlay', '#6a5a40', (g, R, w) => {
  const c = w / 2; rect(g, 0, 0, w, w, '#1c2230'); mottle(g, R, w, w, 16, 0.3, '80,90,120');
  const gold = '#b08a40';
  for (const [r, lw] of [[500, 14], [470, 4], [380, 8], [360, 3], [150, 6], [60, 5]]) ringS(g, c, c, r, gold, lw);
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i / 9) * TAU; g.save(); g.translate(c + Math.cos(a) * 424, c + Math.sin(a) * 424); g.rotate(a + Math.PI / 2); text(g, ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][i], 0, 0, 54, gold, { b: true }); g.restore(); const b = a + TAU / 18; line(g, [[c + Math.cos(b) * 380, c + Math.sin(b) * 380], [c + Math.cos(b) * 470, c + Math.sin(b) * 470]], gold, 4); }
  line(g, poly(g, c, c, 360, 9, 4), gold, 6); line(g, poly(g, c, c, 360, 9, 3), '#8a6a34', 4); line(g, poly(g, c, c, 360, 9, 3, -Math.PI / 2 + TAU / 9), '#8a6a34', 4); line(g, poly(g, c, c, 360, 9, 3, -Math.PI / 2 + (2 * TAU) / 9), '#8a6a34', 4);
  star(g, c, c, 140, 9, 0.45); g.fillStyle = '#6a2420'; g.fill(); g.strokeStyle = gold; g.lineWidth = 5; g.stroke();
  dot(g, c, c, 56, gold);
});
def('digits', 1024, 128, 'glow', '#c8a050', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#000');
  for (let i = 0; i < 8; i++) { g.shadowColor = '#fff'; g.shadowBlur = 12; text(g, String([1, 2, 3, 4, 5, 7, 8, 9][i]), 64 + i * 128, 68, 100, '#fff', { f: SCRIPT, b: true }); }
  g.shadowBlur = 0;
});

// ------------------------------------------------------------------ muggle studies
const WORLD = [
  [[-165, 65], [-140, 70], [-95, 72], [-80, 62], [-60, 55], [-70, 42], [-81, 30], [-80, 25], [-90, 30], [-97, 26], [-97, 18], [-87, 21], [-83, 10], [-78, 8], [-92, 15], [-105, 20], [-112, 30], [-117, 33], [-124, 40], [-125, 49], [-140, 60], [-165, 60]],
  [[-55, 60], [-42, 60], [-20, 72], [-20, 82], [-60, 82], [-55, 70]],
  [[-78, 8], [-62, 10], [-50, 0], [-35, -7], [-40, -22], [-48, -27], [-58, -38], [-65, -42], [-68, -54], [-74, -50], [-72, -30], [-70, -18], [-81, -5]],
  [[-10, 36], [-9, 43], [-2, 44], [-4, 48], [5, 52], [9, 54], [8, 57], [11, 58], [5, 60], [12, 66], [25, 71], [40, 67], [60, 70], [80, 73], [105, 77], [140, 72], [180, 68], [170, 60], [160, 60], [156, 51], [155, 59], [140, 54], [135, 43], [129, 35], [126, 38], [121, 40], [122, 31], [118, 24], [108, 21], [109, 12], [104, 9], [100, 13], [103, 2], [98, 8], [98, 16], [92, 22], [87, 21], [80, 13], [77, 8], [72, 20], [67, 25], [57, 26], [56, 26], [59, 22], [52, 16], [44, 13], [35, 28], [35, 36], [27, 37], [26, 40], [23, 37], [20, 40], [13, 45], [18, 40], [15, 38], [10, 44], [3, 43], [-5, 36]],
  [[-17, 21], [-10, 30], [-6, 36], [10, 37], [11, 33], [20, 31], [32, 31], [43, 12], [51, 12], [40, -3], [40, -15], [35, -24], [28, -33], [19, -35], [12, -17], [13, -6], [9, 4], [-8, 4], [-17, 14]],
  [[114, -22], [122, -17], [131, -12], [136, -12], [142, -11], [146, -19], [153, -27], [150, -37], [140, -38], [135, -34], [130, -32], [115, -34]],
  [[-5, 50], [1, 51], [0, 54], [-3, 58.5], [-6, 57], [-3, 54.5], [-5, 52]],
  [[130, 31], [136, 34], [141, 36], [142, 44], [140, 40], [132, 35]],
  [[95, 5], [106, -6], [104, -5]], [[109, 1], [117, 7], [118, 0], [114, -4]], [[44, -25], [50, -13], [47, -25]],
];
function worldMap(g, w, h, sea, lands, ink, grid) {
  rect(g, 0, 0, w, h, sea);
  const X = (lo) => ((lo + 180) / 360) * w, Y = (la) => ((90 - la) / 180) * h;
  for (let lo = -180; lo <= 180; lo += 30) line(g, [[X(lo), 0], [X(lo), h]], grid, 1.5);
  for (let la = -60; la <= 60; la += 30) line(g, [[0, Y(la)], [w, Y(la)]], grid, la ? 1.5 : 3);
  WORLD.forEach((L, i) => { path(g, L.map(([a, b]) => [X(a), Y(b)])); g.fillStyle = lands[i % lands.length]; g.fill(); g.strokeStyle = ink; g.lineWidth = 2.5; g.stroke(); });
  rect(g, 0, Y(-72), w, h - Y(-72), lands[1 % lands.length]);
}
def('worldmap', 1024, 576, 'paper', '#8a9a90', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#d8ccb0'); g.save(); g.translate(24, 60); worldMap(g, w - 48, h - 84, '#8fa6a8', ['#c8b07a', '#a8b07a', '#c89a7a', '#b8a878', '#d0b888'], '#5a4a38', 'rgba(60,70,80,0.3)'); g.restore();
  text(g, 'THE WORLD', w / 2, 32, 34, '#3a3028', { b: true }); frame(g, 24, 60, w - 48, h - 84, '#3a3028', 4);
  dot(g, 24 + ((-3 + 180) / 360) * (w - 48), 60 + ((90 - 56) / 180) * (h - 84), 7, '#b02020');
  mottle(g, R, w, h, 8, 0.15);
});
def('globe', 1024, 512, 'paint', '#6a8a90', (g, R, w, h) => { worldMap(g, w, h, '#6f8f9a', ['#c4a868', '#9aa868', '#c08a64', '#b0a070', '#c8b080'], '#5a4a38', 'rgba(40,50,60,0.35)'); });
def('oldglobe', 1024, 512, 'paint', '#a08a60', (g, R, w, h) => { worldMap(g, w, h, '#a89870', ['#b08a50', '#8a8a58', '#a87050'], '#4a3018', 'rgba(70,45,20,0.4)'); mottle(g, R, w, h, 16, 0.3, '80,50,20'); });
def('board_mug', 1024, 512, 'chalk', '#24302a', (g, R, w, h) => {
  slate(g, R, w, h, '#24302a');
  chalkText(g, 'Electricity in the Muggle Home', 50, 58, 40);
  wobble(g, R, [[50, 88], [660, 90]]);
  ['Why do Muggles need plugs?', 'V = I × R', 'Fuses, switches & sockets', 'Do NOT lick the battery.'].forEach((s, i) => chalkText(g, s, 60, 150 + i * 62, 30, i === 3 ? CHALKR : i === 1 ? CHALKY : CHALK));
  chalkText(g, 'Homework: explain a toaster', 60, 440, 28, CHALK2);
  wobble(g, R, [[640, 180], [760, 180]]); wobble(g, R, [[820, 180], [960, 180], [960, 420], [820, 420]]); wobble(g, R, [[790, 420], [640, 420], [640, 180]]);
  wobble(g, R, cpts(790, 180, 30)); wobble(g, R, [[770, 160], [810, 200]], CHALKY); wobble(g, R, [[810, 160], [770, 200]], CHALKY);
  wobble(g, R, [[790, 390], [790, 450]], CHALK, 5); wobble(g, R, [[815, 405], [815, 435]], CHALK, 8);
  chalkText(g, '+', 760, 385, 30); chalkText(g, '−', 830, 385, 30);
});
function poster(bg, fg, title, draw) {
  return (g, R, w, h) => { rect(g, 0, 0, w, h, bg); frame(g, 12, 12, w - 24, h - 24, fg, 4); text(g, title, w / 2, 50, 30, fg, { b: true, max: w - 50 }); g.save(); g.translate(w / 2, h * 0.48); draw(g, fg, R); g.restore(); scribble(g, R, 40, h - 90, w - 80, 3, 20, fg, 2); mottle(g, R, w, h, 6, 0.2); };
}
def('poster_plug', 320, 448, 'paper', '#c8b890', poster('#d8ccb0', '#2a3a50', 'THE THREE-PIN PLUG', (g, c) => {
  g.beginPath(); g.roundRect(-80, -90, 160, 170, 24); g.strokeStyle = c; g.lineWidth = 6; g.stroke(); rect(g, -10, -70, 20, 44, c); rect(g, -56, 10, 34, 18, c); rect(g, 22, 10, 34, 18, c);
  path(g, [[0, -30], [20, 40], [0, 120]], false); g.strokeStyle = '#4a8a3a'; g.lineWidth = 7; g.stroke(); path(g, [[-40, 20], [-20, 70], [-6, 120]], false); g.strokeStyle = '#2a5aa0'; g.stroke(); path(g, [[40, 20], [20, 70], [6, 120]], false); g.strokeStyle = '#8a4a20'; g.stroke();
}));
def('poster_bulb', 320, 448, 'paper', '#b08a40', poster('#c89a3a', '#2a2018', 'LET THERE BE LIGHT', (g, c) => {
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(g, [[Math.cos(a) * 85, Math.sin(a) * 85 - 20], [Math.cos(a) * 115, Math.sin(a) * 115 - 20]], c, 5); }
  dot(g, 0, -20, 68, '#f0e0b0'); ringS(g, 0, -20, 68, c, 6); rect(g, -30, 40, 60, 60, c); for (let i = 0; i < 3; i++) rect(g, -30, 52 + i * 16, 60, 4, '#c89a3a'); line(g, [[-15, 40], [-15, -20], [-5, -35], [5, -20], [15, -35], [15, 40]], c, 4);
}));
def('poster_train', 320, 448, 'paper', '#8a3a2a', poster('#8a3a2a', '#e8d8b0', 'TRAVEL BY RAIL', (g, c) => {
  rect(g, -110, -20, 150, 60, c); rect(g, 30, -70, 70, 110, c); rect(g, -90, -60, 24, 40, c); for (let i = 0; i < 4; i++) { dot(g, -85 + i * 55, 55, 22, c); dot(g, -85 + i * 55, 55, 10, '#8a3a2a'); } for (let i = 0; i < 4; i++) dot(g, -70 + i * 30, -80 - i * 12, 14 + i * 5, 'rgba(240,230,210,0.6)'); rect(g, -130, 82, 260, 6, c);
}));
def('poster_phone', 320, 448, 'paper', '#4a6a60', poster('#4a6a60', '#ece0c4', 'THE TELEPHONE', (g, c) => {
  path(g, [[-100, 80], [100, 80], [60, -20], [-60, -20]], true, false); g.fillStyle = c; g.fill(); dot(g, 0, 35, 36, '#4a6a60'); for (let i = 0; i < 8; i++) dot(g, Math.cos(i * 0.7) * 24, 35 + Math.sin(i * 0.7) * 24, 6, c);
  path(g, [[-110, -30], [-90, -70], [90, -70], [110, -30]], false); g.strokeStyle = c; g.lineWidth = 30; g.lineCap = 'round'; g.stroke();
}));
def('poster_bike', 320, 448, 'paper', '#c0b8a0', poster('#cfc6ae', '#7a2a20', 'THE BICYCLE', (g, c) => {
  ringS(g, -70, 40, 50, c, 6); ringS(g, 70, 40, 50, c, 6); line(g, [[-70, 40], [-10, 40], [45, -30], [-35, -30], [-70, 40]], c, 7); line(g, [[-10, 40], [-40, -50]], c, 7); line(g, [[70, 40], [40, -60], [60, -65]], c, 7); line(g, [[-58, -52], [-25, -52]], c, 10);
}));
def('testcard', 256, 192, 'screen', '#808080', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#777'); for (let x = 0; x < w; x += 32) rect(g, x, 0, 2, h, '#ddd'); for (let y = 0; y < h; y += 32) rect(g, 0, y, w, 2, '#ddd');
  g.save(); circ(g, w / 2, h / 2, 80); g.clip(); ['#ccc', '#cc3', '#3cc', '#3c3', '#c3c', '#c33', '#33c'].forEach((c, i) => rect(g, 48 + i * 23, 0, 23, 110, c)); for (let i = 0; i < 6; i++) rect(g, 48 + i * 27, 110, 27, 90, `rgb(${i * 50},${i * 50},${i * 50})`); g.restore(); ringS(g, w / 2, h / 2, 80, '#eee', 3);
});
def('record', 256, 256, 'paper', '#7a5a40', (g, R, w, h) => { rect(g, 0, 0, w, h, '#b0603a'); dot(g, 128, 120, 80, '#e0b050'); for (let i = 0; i < 6; i++) rect(g, 0, 130 + i * 14, w, 6 + i, '#3a2a40'); text(g, 'GREATEST HITS', 128, 26, 24, '#f0e0c0', { b: true }); });

// ------------------------------------------------------------------ caretaker
def('rules', 384, 576, 'paper', '#b8a888', (g, R, w, h) => {
  parchment(g, R, w, h, '#bfae8c'); const ink = '#2a1c12';
  text(g, 'FORBIDDEN', w / 2, 50, 44, '#7a1a12', { b: true }); text(g, 'within the Castle', w / 2, 92, 22, ink, { i: true });
  line(g, [[40, 115], [w - 40, 115]], ink, 2);
  for (let i = 0; i < 14; i++) { text(g, i * 31 + 1 + '.', 36, 140 + i * 28, 16, ink, { a: 'left' }); scribble(g, R, 80, 146 + i * 28, 260, 1, 16, ink, 2); }
  text(g, '— by order of the Caretaker', w - 36, 545, 16, ink, { i: true, a: 'right' });
});
def('notice1', 256, 320, 'paper', '#b8a888', (g, R, w, h) => { parchment(g, R, w, h); text(g, 'NOTICE', w / 2, 44, 34, '#2a1c12', { b: true }); scribble(g, R, 30, 90, w - 60, 9, 22, '#2a1c12', 2.2); dot(g, w - 50, h - 36, 16, '#7a1a12'); });
def('notice2', 256, 320, 'paper', '#b8a888', (g, R, w, h) => { parchment(g, R, w, h, '#c8bca0'); text(g, 'TRY-OUTS', w / 2, 44, 34, '#7a1a12', { b: true }); text(g, 'Saturday, 11 o’clock', w / 2, 84, 18, '#2a1c12', { i: true }); for (let i = 0; i < 3; i++) { ringS(g, 78 + i * 50, 150 - (i === 1 ? 20 : 0), 18, '#a07a20', 5); line(g, [[78 + i * 50, 168 - (i === 1 ? 20 : 0)], [78 + i * 50, 230]], '#a07a20', 5); } scribble(g, R, 30, 260, w - 60, 2, 22, '#2a1c12', 2.2); });
def('notice3', 256, 320, 'paper', '#b8a888', (g, R, w, h) => { parchment(g, R, w, h, '#b8b09a'); text(g, 'LOST', w / 2, 44, 40, '#2a1c12', { b: true }); g.beginPath(); g.ellipse(128, 150, 60, 40, 0, 0, TAU); g.fillStyle = '#5a6a3a'; g.fill(); dot(g, 105, 115, 14, '#5a6a3a'); dot(g, 150, 115, 14, '#5a6a3a'); dot(g, 105, 115, 6, '#111'); dot(g, 150, 115, 6, '#111'); text(g, 'One toad. Answers to nothing.', w / 2, 225, 15, '#2a1c12', { i: true }); scribble(g, R, 40, 260, w - 80, 2, 20, '#2a1c12', 2); });
def('labels', 512, 256, 'paper', '#b8a888', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#c4b494');
  const L = 'ABCDEFGHIJKLMNOP';
  for (let i = 0; i < 16; i++) { const x = (i % 4) * 128, y = ((i / 4) | 0) * 64; frame(g, x + 4, y + 4, 120, 56, '#4a3420', 2); text(g, i === 15 ? 'HIGHLY' : `${L[i]} – ${L[i]}z`, x + 64, y + (i === 15 ? 22 : 24), 22, i === 15 ? '#8a1a12' : '#2a1c12', { b: true }); if (i === 15) text(g, 'CONFIDENTIAL', x + 64, y + 44, 14, '#8a1a12', { b: true }); else scribble(g, R, x + 24, y + 50, 80, 1, 10, '#4a3420', 1.5); }
});
def('keepout', 512, 192, 'paint', '#6a5038', (g, R, w, h) => { rect(g, 0, 0, w, h, '#6a5036'); for (let i = 0; i < 30; i++) rect(g, 0, R() * h, w, 2, 'rgba(30,20,10,0.3)'); text(g, 'KEEP OUT', w / 2, h / 2 + 4, 92, '#8a1c14', { b: true, f: HAND, max: w - 40 }); mottle(g, R, w, h, 8, 0.4); });

// ------------------------------------------------------------------ misc
def('clock', 256, 256, 'paint', '#c8bca0', (g, R, w) => {
  const c = w / 2; rect(g, 0, 0, w, w, '#cfc3a5'); ringS(g, c, c, 112, '#2a2018', 4); ringS(g, c, c, 100, '#2a2018', 2);
  const N = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; line(g, [[c + Math.cos(a) * 100, c + Math.sin(a) * 100], [c + Math.cos(a) * (i % 5 ? 106 : 112), c + Math.sin(a) * (i % 5 ? 106 : 112)]], '#2a2018', i % 5 ? 1.5 : 4); }
  N.forEach((s, i) => { const a = (i / 12) * TAU - Math.PI / 2; g.save(); g.translate(c + Math.cos(a) * 82, c + Math.sin(a) * 82); g.rotate(a + Math.PI / 2); text(g, s, 0, 0, 22, '#2a2018', { b: true }); g.restore(); });
  vignette(g, w, w, 0.5);
});
def('inscript', 2000, 56, 'engrave', '#a08040', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#fff');
  const s = 'ERISED STRA EHRU OYT UBE CAFRU OYT ON WOHSI', step = (w - 40) / s.length;
  for (let i = 0; i < s.length; i++) { if (s[i] === ' ') { star(g, 20 + (i + 0.5) * step, h / 2, 7, 4, 0.4); g.fillStyle = '#000'; g.fill(); } else text(g, s[i], 20 + (i + 0.5) * step, h / 2 + 3, 50, '#000', { b: true, f: '"Trajan Pro", "Times New Roman", serif' }); }
});
def('motto', 1024, 96, 'engrave', '#a08040', (g, R, w, h) => { rect(g, 0, 0, w, h, '#fff'); text(g, 'DRACO DORMIENS NUNQUAM TITILLANDUS', w / 2, h / 2 + 3, 50, '#000', { b: true, max: w - 30 }); });
def('motto2', 1024, 96, 'engrave', '#a08040', (g, R, w, h) => { rect(g, 0, 0, w, h, '#fff'); text(g, 'FORTUNA · AUDACES · IUVAT', w / 2, h / 2 + 3, 60, '#000', { b: true, max: w - 30 }); });
def('motto3', 1024, 96, 'engrave', '#a08040', (g, R, w, h) => { rect(g, 0, 0, w, h, '#fff'); text(g, 'NUMERI · REGUNT · MUNDUM', w / 2, h / 2 + 3, 60, '#000', { b: true, max: w - 30 }); });
def('motto4', 1024, 96, 'engrave', '#a08040', (g, R, w, h) => { rect(g, 0, 0, w, h, '#fff'); text(g, 'HISTORIA · MAGISTRA · VITAE', w / 2, h / 2 + 3, 58, '#000', { b: true, max: w - 30 }); });
def('score', 384, 512, 'paper', '#c0b090', (g, R, w, h) => {
  parchment(g, R, w, h, '#cbbd9c'); const ink = '#2a2018';
  for (let s = 0; s < 6; s++) { const y = 60 + s * 72; for (let i = 0; i < 5; i++) line(g, [[30, y + i * 9], [w - 30, y + i * 9]], ink, 1.3); for (let x = 50; x < w - 40; x += 22 + R() * 14) { const yy = y + ((R() * 10) | 0) * 4.5 - 4; g.beginPath(); g.ellipse(x, yy, 5, 4, -0.3, 0, TAU); g.fillStyle = ink; g.fill(); line(g, [[x + 4, yy], [x + 4, yy - 26]], ink, 1.5); } }
});
def('chess', 256, 256, 'paint', '#806040', (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) rect(g, i * 32, j * 32, 32, 32, (i + j) % 2 ? '#4a2c1a' : '#c8b088'); });
def('stained', 256, 640, 'glasswin', '#6a5040', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#8a8470');
  const cols = ['#7a2a20', '#2a4070', '#a07a2a', '#2e5a3a'];
  for (let y = -40; y < h + 40; y += 40) for (let x = -40; x < w + 40; x += 40) { const o = ((y / 40) % 2) * 20; path(g, [[x + o, y - 28], [x + o + 20, y], [x + o, y + 28], [x + o - 20, y]], true, false); g.fillStyle = R() < 0.12 ? cols[(R() * 4) | 0] : `rgb(${150 + R() * 40},${140 + R() * 35},${110 + R() * 30})`; g.fill(); g.strokeStyle = '#111'; g.lineWidth = 4; g.stroke(); }
  frame(g, 10, 0, w - 20, h, '#7a2a20', 20); frame(g, 22, 0, w - 44, h, '#111', 4);
  dot(g, w / 2, 300, 80, '#2a4070'); ringS(g, w / 2, 300, 80, '#111', 6); crest(g, w / 2, 300, 90, 110);
});
def('welcome', 768, 192, 'cloth', '#5a2a20', (g, R, w, h) => { rect(g, 0, 0, w, h, '#5a1e1a'); frame(g, 10, 10, w - 20, h - 20, '#c09a48', 6); text(g, 'Welcome, First Years', w / 2, h / 2, 62, '#d0aa58', { i: true, f: SCRIPT, max: w - 80 }); mottle(g, R, w, h, 6, 0.3); });


// blue-and-white porcelain wrap
def('porcelain', 1024, 512, 'glaze', '#c8ccd4', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#dcdcd4'); const B = '#1e3470', B2 = 'rgba(40,70,140,0.55)', B3 = 'rgba(60,90,160,0.3)';
  const wrapD = (fn) => { for (const o of [-w, 0, w]) { g.save(); g.translate(o, 0); fn(); g.restore(); } };
  for (const y of [20, 34, 150, 160, 400, 410, 490]) rect(g, 0, y, w, y % 20 ? 3 : 6, B);
  for (let i = 0; i < 32; i++) { const x = i * 32 + 16; path(g, [[x - 15, 40], [x + 15, 40], [x + 10, 100], [x, 140, 1], [x - 10, 100]]); g.strokeStyle = B; g.lineWidth = 3; g.stroke(); g.fillStyle = B3; g.fill(); leafP(g, x, 48, 70, 8, Math.PI / 2); g.fillStyle = B2; g.fill(); }
  for (let i = 0; i < 24; i++) { const x = (i + 0.5) * (w / 24); path(g, [[x - 19, 486], [x - 17, 440], [x, 418, 1], [x + 17, 440], [x + 19, 486]]); g.strokeStyle = B; g.lineWidth = 3; g.stroke(); path(g, [[x - 10, 482], [x - 9, 446], [x, 432, 1], [x + 9, 446], [x + 10, 482]]); g.fillStyle = B2; g.fill(); }
  wrapD(() => {
    // scrolling vine and peonies
    const pts = []; for (let x = -64; x <= w + 64; x += 16) pts.push([x, 280 + Math.sin((x / w) * TAU * 4) * 60]);
    path(g, pts, false); g.strokeStyle = B; g.lineWidth = 6; g.stroke();
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) * 128, up = i % 2 ? 1 : -1, y = 280 + up * 40;
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + i; leafP(g, x + Math.cos(a) * 30, y + Math.sin(a) * 30, 40, 12, a + 0.4); g.fillStyle = k % 2 ? B2 : B; g.fill(); }
      for (let ring = 0; ring < 3; ring++) { const r = 40 - ring * 11, n = 9 - ring * 2; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + ring; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.32, a, 0, TAU); g.fillStyle = ring === 1 ? '#dcdcd4' : B3; g.fill(); g.fillStyle = ring === 2 ? B : 'rgba(30,52,112,0.25)'; g.fill(); g.strokeStyle = B; g.lineWidth = 2.5; g.stroke(); } }
      dot(g, x, y, 6, '#dcdcd4');
    }
  });
  mottle(g, R, w, h, 8, 0.12, '120,100,70');
});
// dosser cloths behind the suits of armour
for (let i = 0; i < 3; i++) {
  const [a, b] = [['#5a1614', '#b08a40'], ['#1c2848', '#a8a8a0'], ['#1e3a28', '#b08a40']][i];
  def('dosser' + i, 384, 768, 'cloth', a, (g, R, w, h) => {
    rect(g, 0, 0, w, h, a); diaper(g, w, h, 'rgba(0,0,0,0.22)', 64);
    for (let y = 0; y < 13; y++) for (let x = 0; x < 7; x++) { const px = x * 64 + (y % 2) * 32, py = y * 64 + 32; g.globalAlpha = 0.55; if (i === 0) rose(g, px, py, 11, 4, b, a); else if (i === 1) { star(g, px, py, 11, 6, 0.45); g.fillStyle = b; g.fill(); } else { g.fillStyle = b; for (const an of [-1.57, -0.6, -2.5]) { leafP(g, px, py + 8, 20, 6, an); g.fill(); } } g.globalAlpha = 1; }
    frame(g, 16, -20, w - 32, h + 4, b, 10); frame(g, 32, -20, w - 64, h - 12, b, 3);
    mottle(g, R, w, h, 12, 0.4); vignette(g, w, h, 0.5);
  });
}
def('roundel', 384, 384, 'paint', '#7a1612', (g, R, w) => { rect(g, 0, 0, w, w, '#7a1612'); diaper(g, w, w, '#5a0e0d', 40); ringS(g, w / 2, w / 2, w / 2 - 14, '#d0a03c', 10); drawBeast(g, 'gryffindor', w / 2, w / 2 + 6, 290); mottle(g, R, w, w, 6, 0.25); });
// floor inlay of the four houses
def('housefloor', 1024, 1024, 'inlay', '#6a5a48', (g, R, w) => {
  const c = w / 2; rect(g, 0, 0, w, w, '#8a8070'); mottle(g, R, w, w, 30, 0.25, '60,50,40'); mottle(g, R, w, w, 16, 0.2, '200,190,170');
  dot(g, c, c, 508, '#2a2826'); dot(g, c, c, 470, '#7c7264'); ringS(g, c, c, 488, '#b08a40', 6);
  ['gryffindor', 'ravenclaw', 'hufflepuff', 'slytherin'].forEach((k, i) => {
    const a = (i / 4) * TAU - Math.PI / 4, H = HERALD[k];
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, 440, a - Math.PI / 4 + 0.03, a + Math.PI / 4 - 0.03); g.closePath(); g.fillStyle = k === 'hufflepuff' ? '#8a6c34' : H.field; g.globalAlpha = 0.75; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#8a7040'; g.lineWidth = 5; g.stroke();
    g.save(); g.translate(c + Math.cos(a) * 300, c + Math.sin(a) * 300); g.rotate(a + Math.PI / 2); g.globalAlpha = 0.8; drawBeast(g, k, 0, 0, 200); g.restore();
  });
  dot(g, c, c, 170, '#2a2826'); ringS(g, c, c, 170, '#b08a40', 8);
  star(g, c, c, 160, 8, 0.35); g.fillStyle = '#8a8070'; g.fill(); star(g, c, c, 110, 8, 0.4, -Math.PI / 2 + Math.PI / 8); g.fillStyle = '#b08a40'; g.fill(); dot(g, c, c, 30, '#5a1c18');
  // jointing of the inlaid slabs and centuries of wear
  g.strokeStyle = 'rgba(30,25,20,0.35)'; g.lineWidth = 2;
  for (const r of [240, 370]) { circ(g, c, c, r); g.stroke(); }
  for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; line(g, [[c + Math.cos(a) * 170, c + Math.sin(a) * 170], [c + Math.cos(a) * 470, c + Math.sin(a) * 470]], 'rgba(30,25,20,0.22)', 2); }
  rect(g, 0, 0, w, w, 'rgba(110,100,85,0.14)');
  mottle(g, R, w, w, 30, 0.28, '60,50,40'); mottle(g, R, w, w, 12, 0.15, '170,160,140'); speckle(g, R, w, w, 2500, 0.14);
});
def('castleplan', 768, 512, 'paper', '#a89878', (g, R, w, h) => {
  parchment(g, R, w, h, '#b8a684'); const ink = '#3a2a1c'; frame(g, 16, 16, w - 32, h - 32, ink, 3);
  text(g, 'Plan of the Castle — Caretaker’s Rounds', w / 2, 44, 24, ink, { i: true, f: SCRIPT });
  const rooms = []; for (let i = 0; i < 26; i++) { const x = 70 + ((R() * 12) | 0) * 50, y = 90 + ((R() * 7) | 0) * 52, rw = 50 * (1 + ((R() * 2) | 0)), rh = 52; rooms.push([x, y, rw, rh]); rect(g, x, y, rw, rh, 'rgba(120,100,70,0.25)'); frame(g, x, y, rw, rh, ink, 3); scribble(g, R, x + 8, y + 28, rw - 16, 1, 10, ink, 1.2); }
  for (const [x, y] of [[90, 110], [680, 120], [100, 430], [660, 420]]) { dot(g, x, y, 34, '#b8a684'); ringS(g, x, y, 34, ink, 4); }
  g.setLineDash([8, 6]); path(g, rooms.slice(0, 10).map((r) => [r[0] + 25, r[1] + 26]), false); g.strokeStyle = '#8a1a12'; g.lineWidth = 3; g.stroke(); g.setLineDash([]);
  for (let i = 0; i < 6; i++) { const r = rooms[i * 4]; line(g, [[r[0] + 15, r[1] + 15], [r[0] + 35, r[1] + 35]], '#8a1a12', 4); line(g, [[r[0] + 35, r[1] + 15], [r[0] + 15, r[1] + 35]], '#8a1a12', 4); }
});
def('sign_conf', 768, 128, 'paint', '#4a3420', (g, R, w, h) => { rect(g, 0, 0, w, h, '#4a3420'); for (let i = 0; i < 40; i++) rect(g, 0, R() * h, w, 2, 'rgba(20,10,5,0.25)'); frame(g, 8, 8, w - 16, h - 16, '#a08860', 3); text(g, 'CONFISCATED PROPERTY', w / 2, h / 2 + 3, 52, '#c8b088', { b: true, max: w - 60 }); mottle(g, R, w, h, 6, 0.4); });
def('sign_rec', 768, 128, 'paint', '#4a3420', (g, R, w, h) => { rect(g, 0, 0, w, h, '#3a2a1c'); for (let i = 0; i < 40; i++) rect(g, 0, R() * h, w, 2, 'rgba(20,10,5,0.25)'); frame(g, 8, 8, w - 16, h - 16, '#a08860', 3); text(g, 'RECORDS OF MISCONDUCT', w / 2, h / 2 + 3, 50, '#c8b088', { b: true, max: w - 60 }); mottle(g, R, w, h, 6, 0.4); });

// The vision in the mirror: r = near figures, g = the crowd behind, b = soft light caught on faces and shoulders.
def('vision', 768, 1024, 'mask', '#000000', (g, R, w, h) => {
  rect(g, 0, 0, w, h, '#000');
  const layer = () => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d')]; };
  // One robed figure, feet at origin, about 180 units tall, turned a little toward +x.
  const person = (c, L, x, y, s, o = {}) => {
    const fem = !!o.fem, sh = fem ? 17 : 22, wa = fem ? 11.5 : 15, hip = fem ? 17 : 17, hem = fem ? 27 : 23;
    for (const q of [c, L]) { q.save(); q.translate(x, y); q.scale(s * (o.dir || 1), s); q.rotate(o.lean || 0); }
    c.fillStyle = '#fff';
    const F = (pts) => { path(c, pts); c.fill(); };
    const A = (pts) => { limbP(c, pts); c.fill(); };
    const hx = 1.5, tilt = o.tilt || 0;
    // hair behind
    c.save(); c.translate(hx, -156); c.rotate(tilt);
    if (fem) F([[-11, -14], [-9, -26], [0, -30], [9, -26], [12, -14], [13, 2], [17, 22], [12, 34], [-12, 34], [-17, 22], [-13, 2]]);
    c.restore();
    // robe
    F([[-hem, 6, 1], [-hem + 3, -30], [-hip - 1, -70], [-hip, -92], [-wa, -110], [-sh + 4, -126], [-sh, -138], [-sh + 3, -145], [-8, -149], [-4.5, -153], [4.5, -153], [8, -149], [sh - 3, -145], [sh, -138], [sh - 4, -126], [wa, -110], [hip, -92], [hip + 1, -70], [hem - 3, -30], [hem, 6, 1]]);
    // cloak flaring from the shoulders
    if (o.cloak) F([[-sh + 2, -143], [-sh - 6, -110], [-hem - 8, -40], [-hem - 10, 4, 1], [hem + 6, 4, 1], [hem + 4, -40], [sh + 4, -110], [sh - 2, -143]]);
    // arms
    A([[-sh + 4, -139, 12], [-sh - 2, -114, 10], [-sh - 1, -92, 11]]);
    circ(c, -sh - 0.5, -85, 3.8); c.fill();
    let hand = [sh + 1, -85];
    if (o.arm === 'around') { A([[sh - 4, -139, 12], [sh + 14, -128, 10], [sh + 34, -132, 9]]); hand = [sh + 39, -133]; }
    else if (o.arm === 'wave') { A([[sh - 4, -139, 12], [sh + 14, -128, 10], [sh + 20, -150, 9]]); hand = [sh + 21, -157]; }
    else if (o.arm === 'chest') { A([[sh - 4, -139, 12], [sh + 3, -116, 10], [sh - 10, -118, 10]]); hand = [sh - 16, -120]; }
    else if (o.arm === 'out') { A([[sh - 4, -139, 12], [sh + 10, -120, 10], [sh + 24, -116, 10]]); hand = [sh + 30, -115]; }
    else A([[sh - 4, -139, 12], [sh + 2, -114, 10], [sh + 1, -92, 11]]);
    c.beginPath(); c.ellipse(hand[0], hand[1], 3.6, 5, 0.3, 0, TAU); c.fill();
    c.fillRect(hx - 4.2, -162, 8.4, 14);
    c.save(); c.translate(hx, -156); c.rotate(tilt);
    F([[0, -28], [8, -24], [10, -14], [8.5, -6], [4, -1], [0, 0], [-4, -1], [-8.5, -6], [-10, -14], [-8, -24]]);
    if (!fem) F([[-11.5, -12], [-12, -22], [-5, -30], [4, -30.5], [11, -24], [11.5, -13], [6, -20], [-6, -20]]);
    c.restore();
    // soft modelling light from the upper left of the figure's facing side
    const k = o.light ?? 1;
    const glow = (gx, gy, r, a, sy = 1) => { L.save(); L.translate(gx, gy); L.scale(1, sy); const gr = L.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(255,255,255,${a * k})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); L.fillStyle = gr; L.fillRect(-r, -r, r * 2, r * 2); L.restore(); };
    L.save(); L.translate(hx, -156); L.rotate(tilt); glow(2.5, -12, 10, 0.95, 1.25); glow(0, -27, 9, 0.35, 0.5); L.restore();
    glow(sh * 0.55, -141, 13, 0.6, 0.6); glow(-sh * 0.5, -142, 10, 0.3, 0.6);
    glow(3, -124, 12, 0.35, 1.4); glow(hand[0], hand[1], 6, 0.5);
    glow(hip * 0.5, -80, 12, 0.3, 2.6); glow(-hip * 0.3, -60, 9, 0.16, 3);
    if (fem) glow(12, -150, 7, 0.35, 2.5);
    for (const q of [c, L]) q.restore();
  };
  const compose = (list, blur, chan, fade0, fade1) => {
    const [mc, m] = layer(), [lc, l] = layer();
    for (const [x, y, s, o] of list) person(m, l, x, y, s, o);
    // keep the light inside the silhouettes
    l.globalCompositeOperation = 'destination-in'; l.drawImage(mc, 0, 0);
    const out = (src, color, b) => {
      const [tc, t] = layer();
      t.filter = `blur(${b}px)`; t.drawImage(src, 0, 0); t.filter = 'none';
      t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, 0, w, h);
      t.globalCompositeOperation = 'destination-out';
      const gr = t.createLinearGradient(0, fade0, 0, fade1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); t.fillStyle = gr; t.fillRect(0, fade0, w, h - fade0);
      g.globalCompositeOperation = 'lighter'; g.drawImage(tc, 0, 0); g.globalCompositeOperation = 'source-over';
    };
    out(mc, chan, blur); out(lc, '#00f', blur * 1.5 + 2);
  };
  const far = [];
  for (let i = 0; i < 10; i++) far.push([90 + i * 65 + (R() - 0.5) * 30, 640 + R() * 40, 1.35 + R() * 0.3, { fem: R() < 0.5, dir: R() < 0.5 ? 1 : -1, light: 0.25, cloak: R() < 0.4 }]);
  compose(far, 9, 'rgb(0,150,0)', 520, 660);
  compose([[120, 830, 2.5, { fem: true, light: 0.5, arm: 'chest', tilt: 0.1 }], [660, 840, 2.6, { dir: -1, light: 0.5, arm: 'wave', cloak: true }], [395, 720, 2.0, { fem: true, light: 0.4, cloak: true }]], 5, 'rgb(0,220,0)', 640, 830);
  compose([[270, 1060, 4.1, { arm: 'around', lean: 0.02, tilt: 0.12 }], [500, 1065, 3.8, { fem: true, dir: -1, arm: 'out', lean: 0.04, tilt: 0.14 }]], 2.2, '#f00', 780, 1040);
});

export const PAINTERS = P;
