// Hand-authored procedural artwork painted with Canvas2D: heraldry, rugs, tapestries, star charts, manuscripts.
import { rng } from '../../engine/math.js';

const S = 1024;
const TAU = Math.PI * 2;
const cv = (w = S, h = S) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };

// ------------------------------------------------------------------ helpers
function path(g, pts, close = true, smooth = true) {
  g.beginPath();
  const n = pts.length;
  if (!smooth) { pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); return; }
  const P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    if (b[2] || c[2]) { // sharp corner marker
      if (b[2] && c[2]) { g.lineTo(c[0], c[1]); continue; }
      const k1 = b[2] ? 0 : 1 / 6, k2 = c[2] ? 0 : 1 / 6;
      g.bezierCurveTo(b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1, c[0] - (d[0] - b[0]) * k2, c[1] - (d[1] - b[1]) * k2, c[0], c[1]); continue;
    }
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (close) g.closePath();
}
function sample(pts, n = 12) {
  const o = [], L = pts.length, P = (i) => pts[Math.max(0, Math.min(L - 1, i))];
  for (let i = 0; i < L - 1; i++) for (let j = 0; j < n; j++) {
    const u = j / n, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    o.push([0, 1, 2].map((k) => { const A = a[k] ?? 0, B = b[k] ?? 0, C = c[k] ?? 0, D = d[k] ?? 0; return 0.5 * (2 * B + (C - A) * u + (2 * A - 5 * B + 4 * C - D) * u * u + (3 * B - A - 3 * C + D) * u * u * u); }));
  }
  o.push([...pts[L - 1]]); return o;
}
/** tapered limb through [x,y,w] points */
function limb(g, pts, n = 8) {
  const s = sample(pts, n), L = [], R = [];
  for (let i = 0; i < s.length; i++) {
    const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = Math.max(0, s[i][2]) / 2;
    L.push([s[i][0] - ty * w, s[i][1] + tx * w]); R.push([s[i][0] + ty * w, s[i][1] - tx * w]);
  }
  g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  const e = s[s.length - 1]; if (e[2] > 0.5) { const a = s[s.length - 2]; const an = Math.atan2(e[1] - a[1], e[0] - a[0]); g.arc(e[0], e[1], e[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
  const f = s[0]; if (f[2] > 0.5) { const a = s[1]; const an = Math.atan2(f[1] - a[1], f[0] - a[0]); g.arc(f[0], f[1], f[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  g.closePath();
  return s;
}
function star(g, x, y, r, n = 5, k = 0.45, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath();
}
function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function leafP(g, x, y, len, w, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.4, -w, len, 0); g.quadraticCurveTo(len * 0.4, w, 0, 0); g.restore();
}
function rosette(g, x, y, r, n, fill, inner) {
  g.fillStyle = fill;
  for (let i = 0; i < n; i++) { leafP(g, x, y, r, r * 0.45, (i / n) * TAU); g.fill(); }
  if (inner) { g.fillStyle = inner; circ(g, x, y, r * 0.3); g.fill(); }
}
function mottle(g, R, n, alpha, w = S, h = S, dark = true) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = 40 + R() * 220;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = dark && R() < 0.7 ? '20,12,5' : '255,240,210';
    gr.addColorStop(0, `rgba(${c},${alpha * R()})`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
function speckle(g, R, n, alpha, w = S, h = S) {
  for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.6})`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
}
function vignette(g, a = 0.5, w = S, h = S) {
  const gr = g.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(15,8,2,${a})`); g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

// ------------------------------------------------------------------ heraldic beasts, drawn in a 1000x1000 box facing left
// Each painter calls `part(drawFn, shade)` so outlines and fills stay consistent.
function beastCtx(g, fill, line, dark, accent) {
  const C = {
    g, fill, line, dark, accent,
    part(fn, col = fill, lw = 9) { fn(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = lw; g.stroke(); g.fillStyle = col; g.fill(); },
    stroke(pts, lw = 5, col = line) { path(g, pts, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); },
    limb(pts, col, lw) { C.part(() => limb(g, pts), col, lw); },
    poly(pts, col, lw) { C.part(() => path(g, pts), col, lw); },
    tuft(x, y, a, len, w, col = fill, bend = 0.3) {
      const c = Math.cos(a), s = Math.sin(a);
      C.limb([[x, y, w], [x + c * len * 0.5 - s * len * bend * 0.5, y + s * len * 0.5 + c * len * bend * 0.5, w * 0.8], [x + c * len - s * len * bend, y + s * len + c * len * bend, 0]], col, 6);
    },
  };
  return C;
}

function lion(C) {
  const { g, fill, dark, accent, line } = C;
  const paw = (x, y, a, col) => {
    for (let i = -1; i <= 1; i++) {
      const b = a + i * 0.55, px = x + Math.cos(b) * 34, py = y + Math.sin(b) * 34;
      C.limb([[px, py, 20], [px + Math.cos(b + 0.3) * 26, py + Math.sin(b + 0.3) * 26, 12], [px + Math.cos(b + 0.6) * 44, py + Math.sin(b + 0.6) * 44, 0]], accent, 5);
      C.limb([[x, y, 34], [px, py, 30]], col, 7);
    }
    C.part(() => circ(g, x, y, 30), col, 0.1);
  };
  // tail
  C.limb([[640, 640, 34], [760, 640, 30], [820, 540, 28], [790, 420, 26], [830, 320, 24], [800, 230, 20]]);
  C.limb([[815, 500, 20], [880, 470, 16], [900, 400, 10]]);
  for (let i = 0; i < 5; i++) C.tuft(800, 240, -2.4 + i * 0.4, 110 - Math.abs(i - 2) * 15, 40, fill, 0.25);
  for (let i = 0; i < 3; i++) C.tuft(900, 405, -2.0 + i * 0.5, 60, 26);
  C.tuft(800, 600, 0.2, 70, 26); C.tuft(800, 360, -2.6, 60, 22, fill, -0.3);
  // far hind leg (raised)
  C.limb([[560, 610, 120], [450, 640, 90], [370, 600, 60], [330, 690, 44], [270, 720, 40]], dark);
  C.tuft(350, 640, 1.2, 60, 26, dark); paw(262, 722, 2.9, dark);
  // far foreleg
  C.limb([[470, 420, 90], [380, 470, 66], [300, 500, 50], [220, 480, 42]], dark);
  C.tuft(330, 510, 1.6, 60, 26, dark); paw(212, 478, 3.3, dark);
  // body
  C.poly([[420, 300], [520, 290], [580, 380], [610, 480], [670, 580], [660, 680], [580, 700], [520, 640], [500, 560], [450, 490], [400, 420]]);
  C.stroke([[520, 470], [545, 520], [550, 570]], 5); C.stroke([[490, 480], [510, 520]], 4); C.stroke([[560, 450], [580, 500]], 4);
  // near hind leg
  C.limb([[600, 630, 150], [610, 720, 110], [680, 790, 64], [650, 870, 48], [600, 910, 44]]);
  C.tuft(690, 790, 0.6, 70, 30); C.tuft(670, 840, 0.9, 50, 24); paw(592, 915, 2.9, fill);
  C.stroke([[570, 640], [590, 700], [640, 760]], 5);
  // mane back
  for (let i = 0; i < 11; i++) { const a = -1.5 + i * 0.33; C.tuft(480 + Math.cos(a) * 70, 300 + Math.sin(a) * 80, a + 0.3, 120 + (i % 2) * 30, 60, fill, 0.35); }
  for (let i = 0; i < 5; i++) C.tuft(430 + i * 12, 360 + i * 25, 1.9 - i * 0.15, 80, 44, fill, -0.3);
  // near foreleg raised high
  C.limb([[480, 380, 100], [390, 370, 74], [320, 330, 56], [250, 270, 46]]);
  C.tuft(350, 365, 1.9, 70, 30); C.tuft(300, 330, 2.2, 55, 26); paw(242, 262, -2.5, fill);
  C.stroke([[450, 370], [390, 360], [330, 325]], 5);
  // tongue
  C.limb([[380, 285, 18], [320, 290, 16], [280, 270, 14], [270, 235, 4]], accent, 5);
  // head
  C.part(() => circ(g, 480, 300, 95), fill, 8);
  C.poly([[470, 190], [420, 185], [380, 205], [320, 215], [300, 235], [310, 262], [370, 262, 1], [395, 285, 1], [370, 305, 1], [325, 305], [330, 330], [390, 340], [450, 350], [520, 320], [540, 250]]);
  C.poly([[455, 200], [470, 150, 1], [500, 200]]); // ear
  g.fillStyle = accent; path(g, [[370, 264, 1], [396, 285, 1], [372, 304, 1], [350, 285]]); g.fill();
  g.fillStyle = '#f0e6d0'; for (const [x, y, d] of [[322, 262, 1], [345, 263, 1], [335, 305, -1]]) { g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.lineTo(x, y + 18 * d); g.fill(); }
  g.fillStyle = line; path(g, [[300, 222], [325, 218], [312, 240]]); g.fill();
  path(g, [[375, 228, 1], [400, 220], [420, 232, 1], [398, 238]]); g.fillStyle = '#f4ecd8'; g.fill(); g.lineWidth = 5; g.strokeStyle = line; g.stroke();
  g.fillStyle = line; circ(g, 396, 229, 6); g.fill();
  C.stroke([[368, 214], [400, 206], [430, 222]], 7);
  for (let i = 0; i < 8; i++) { const a = -1.0 + i * 0.36; C.tuft(470 + Math.cos(a) * 50, 280 + Math.sin(a) * 55, a + 0.4, 95, 46, fill, 0.35); }
  for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.45; C.tuft(455 + Math.cos(a) * 30, 275 + Math.sin(a) * 40, a + 0.5, 70, 36, fill, 0.3); }
}

function eagle(C) {
  const { g, fill, dark, accent, line } = C;
  const side = (s) => {
    g.save(); g.translate(500, 0); g.scale(s, 1);
    // primary feathers
    for (let i = 0; i < 9; i++) {
      const t = i / 8, x = 150 + t * 190, y = 330 - Math.sin(t * 2.2) * 150 + t * 20;
      const a = 1.75 - t * 1.55, len = 230 + t * 90 - (i > 6 ? (i - 6) * 30 : 0);
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      C.limb([[x, y, 40], [x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + 10, 58], [ex, ey + 10, 30], [ex + Math.cos(a) * 30, ey + Math.sin(a) * 30 + 12, 0]], i % 2 ? dark : fill, 7);
      C.stroke([[x, y], [x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + 10], [ex, ey + 10]], 4);
    }
    for (let i = 0; i < 8; i++) {
      const t = i / 7, x = 110 + t * 220, y = 320 - Math.sin(t * 2.0) * 140;
      const a = 1.7 - t * 1.3, len = 130;
      C.limb([[x, y, 50], [x + Math.cos(a) * len * 0.6, y + Math.sin(a) * len * 0.6, 56], [x + Math.cos(a) * len, y + Math.sin(a) * len, 0]], fill, 7);
    }
    C.limb([[60, 380, 90], [140, 300, 100], [240, 210, 90], [330, 170, 60], [370, 190, 20]]);
    for (let i = 0; i < 6; i++) { const t = i / 5; C.stroke([[120 + t * 180, 320 - t * 130], [140 + t * 180, 345 - t * 130], [160 + t * 180, 325 - t * 130]], 4); }
    // leg
    C.limb([[50, 560, 80], [130, 640, 70], [190, 700, 40]]);
    for (let i = 0; i < 4; i++) C.tuft(120 + i * 20, 650 + i * 15, 1.6 - i * 0.3, 60, 34, fill, 0.2);
    C.limb([[185, 695, 30], [250, 760, 24]], accent, 6);
    for (const a of [-0.3, 0.5, 1.3, 2.6]) {
      const ex = 250 + Math.cos(a) * 60, ey = 760 + Math.sin(a) * 60;
      C.limb([[250, 760, 22], [ex, ey, 16]], accent, 5);
      C.limb([[ex, ey, 16], [ex + Math.cos(a + 0.4) * 22, ey + Math.sin(a + 0.4) * 22, 10], [ex + Math.cos(a + 0.8) * 36, ey + Math.sin(a + 0.8) * 36, 0]], line, 3);
    }
    g.restore();
  };
  // tail
  for (let i = -3; i <= 3; i++) { const a = Math.PI / 2 + i * 0.2, len = 300 - Math.abs(i) * 25; C.limb([[500 + i * 10, 600, 40], [500 + Math.cos(a) * len * 0.6, 620 + Math.sin(a) * len * 0.6, 60], [500 + Math.cos(a) * len, 620 + Math.sin(a) * len, 36], [500 + Math.cos(a) * (len + 30), 620 + Math.sin(a) * (len + 30), 0]], i % 2 ? dark : fill, 7); C.stroke([[500 + i * 10, 640], [500 + Math.cos(a) * len, 620 + Math.sin(a) * len]], 4); }
  g.save(); g.translate(500, 480); g.scale(0.92, 0.92); g.translate(-500, -480);
  side(1); side(-1);
  g.restore();
  // body
  C.poly([[500, 300], [580, 340], [600, 440], [570, 560], [530, 660], [500, 690], [470, 660], [430, 560], [400, 440], [420, 340]]);
  for (let r = 0; r < 6; r++) for (let i = -2; i <= 2; i++) { const w = 2 - Math.max(0, r - 3) * 0.6; if (Math.abs(i) > w) continue; const x = 500 + i * 32 + (r % 2) * 14 - 7, y = 400 + r * 42; C.stroke([[x - 14, y], [x, y + 20], [x + 14, y]], 4); }
  // neck & head
  C.limb([[500, 360, 120], [500, 280, 90], [490, 220, 90]]);
  for (let i = 0; i < 6; i++) C.tuft(450 + i * 20, 320, 1.9 - i * 0.15, 70, 36, fill, 0.1);
  for (let i = 0; i < 4; i++) C.tuft(530, 180 + i * 25, -0.3 + i * 0.35, 80, 36, fill, 0.3);
  C.limb([[420, 250, 14], [370, 262, 12], [345, 250, 3]], accent, 4);
  C.poly([[440, 195], [380, 200], [350, 225], [352, 262, 1], [372, 240], [430, 240]], accent, 7);
  C.poly([[430, 255], [380, 262], [385, 275], [440, 280]], accent, 6);
  C.poly([[420, 200], [470, 165], [540, 180], [560, 240], [530, 300], [470, 300], [430, 270]]);
  path(g, [[445, 215, 1], [470, 208], [490, 218, 1], [468, 228]]); g.fillStyle = '#f4ecd8'; g.fill(); g.lineWidth = 5; g.strokeStyle = line; g.stroke();
  g.fillStyle = line; circ(g, 466, 218, 7); g.fill();
  C.stroke([[435, 205], [470, 198], [505, 212]], 8);
}

function serpent(C) {
  const { g, fill, dark, accent, line } = C;
  const pts = [[640, 930, 4], [520, 900, 22], [430, 930, 30], [360, 880, 40], [420, 800, 54], [600, 800, 66], [720, 720, 76], [680, 610, 84], [500, 590, 90], [330, 540, 92], [300, 420, 92], [420, 350, 90], [580, 360, 86], [660, 280, 80], [600, 190, 72], [480, 190, 70]];
  const s = limb(g, pts, 14);
  g.lineJoin = 'round'; g.strokeStyle = line; g.lineWidth = 12; g.stroke(); g.fillStyle = fill; g.fill();
  const nrm = (i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  // belly
  g.save(); limb(g, pts, 14); g.clip();
  g.beginPath(); s.forEach((p, i) => { const n = nrm(i); const x = p[0] + n[0] * p[2] * 0.42, y = p[1] + n[1] * p[2] * 0.42; i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.strokeStyle = dark; g.lineWidth = 40; g.stroke();
  for (let i = 10; i < s.length - 2; i += 3) {
    const p = s[i], n = nrm(i), w = p[2] / 2;
    g.strokeStyle = line; g.lineWidth = 3.5; g.globalAlpha = 0.7;
    g.beginPath(); g.moveTo(p[0] + n[0] * w, p[1] + n[1] * w); g.lineTo(p[0] + n[0] * w * 0.35, p[1] + n[1] * w * 0.35); g.stroke();
    const q = s[i + 2] || p;
    g.beginPath(); g.moveTo(p[0] - n[0] * w * 0.8, p[1] - n[1] * w * 0.8); g.lineTo(q[0] - n[0] * w * 0.3, q[1] - n[1] * w * 0.3); g.lineTo(p[0] + n[0] * w * 0.2, p[1] + n[1] * w * 0.2); g.stroke();
    g.globalAlpha = 1;
  }
  g.restore();
  // head
  g.save(); g.translate(470, 190); g.rotate(-0.12);
  C.stroke([[-120, 20], [-190, 30], [-230, 15]], 8, accent); C.stroke([[-190, 30], [-232, 48]], 8, accent);
  C.poly([[40, -40], [-30, -62], [-110, -40], [-160, -22], [-165, 5, 1], [-70, 12, 1], [-150, 50, 1], [-140, 68], [-50, 60], [40, 40]]);
  g.fillStyle = '#f4f0e6'; g.strokeStyle = line; g.lineWidth = 3;
  for (const x of [-150, -125]) { g.beginPath(); g.moveTo(x - 8, 6); g.lineTo(x + 8, 7); g.lineTo(x, 38); g.closePath(); g.fill(); g.stroke(); }
  path(g, [[-95, -22, 1], [-70, -34], [-45, -24, 1], [-70, -14]]); g.fillStyle = accent; g.fill(); g.lineWidth = 5; g.stroke();
  g.fillStyle = line; g.fillRect(-73, -32, 6, 17);
  C.stroke([[-110, -30], [-70, -46], [-30, -34]], 8);
  circ(g, -148, -14, 5); g.fillStyle = line; g.fill();
  g.restore();
}

function badger(C) {
  const { g, fill, dark, accent, line } = C;
  const white = accent;
  const claws = (x, y, a) => { for (let i = -1.5; i <= 1.5; i++) { const b = a + i * 0.3; C.limb([[x + Math.cos(b) * 20, y + Math.sin(b) * 20, 16], [x + Math.cos(b + 0.2) * 60, y + Math.sin(b + 0.2) * 60, 0]], white, 5); } };
  // far legs
  C.limb([[380, 560, 110], [330, 680, 80], [270, 760, 64]], dark); claws(255, 775, 2.6);
  C.limb([[680, 560, 130], [640, 690, 84], [600, 790, 64]], dark); claws(585, 805, 2.8);
  // tail
  C.limb([[780, 470, 70], [870, 470, 60], [930, 520, 10]]);
  // body
  C.poly([[300, 420], [420, 330], [580, 310], [720, 350], [810, 450], [800, 570], [700, 640], [520, 650], [380, 620], [300, 560]]);
  // fur strokes
  const R = rng(5);
  for (let i = 0; i < 70; i++) { const x = 360 + R() * 400, y = 370 + R() * 230; if (Math.hypot((x - 560) / 230, (y - 480) / 140) > 1) continue; C.stroke([[x, y], [x + 22, y + 8], [x + 40, y + 22]], 4, dark); }
  for (let i = 0; i < 12; i++) { const t = i / 11, a = -2.3 + t * 2.0; C.tuft(560 + Math.cos(a) * 250, 490 + Math.sin(a) * 165, a + 1.2, 50, 30, fill, 0.2); }
  // near legs
  C.limb([[700, 540, 160], [730, 660, 100], [760, 760, 70], [730, 810, 66]]); claws(705, 825, 2.9);
  C.limb([[420, 540, 130], [420, 670, 90], [400, 790, 70]]); claws(380, 810, 2.7);
  // head
  C.part(() => circ(g, 330, 380, 34), fill); C.part(() => circ(g, 330, 380, 18), white, 3);
  C.poly([[380, 400], [300, 370], [220, 410], [120, 490], [100, 525], [130, 550], [230, 570], [330, 580], [400, 520]], white);
  g.save(); path(g, [[380, 400], [300, 370], [220, 410], [120, 490], [100, 525], [130, 550], [230, 570], [330, 580], [400, 520]]); g.clip();
  limb(g, [[130, 505, 16], [230, 470, 60], [320, 440, 80], [420, 450, 110]]); g.fillStyle = fill; g.fill();
  limb(g, [[200, 580, 30], [320, 570, 70], [420, 560, 90]]); g.fill();
  g.restore();
  g.fillStyle = '#000'; circ(g, 108, 522, 20); g.fill();
  g.fillStyle = white; circ(g, 235, 478, 12); g.fill(); g.fillStyle = '#000'; circ(g, 232, 479, 7); g.fill();
  C.stroke([[130, 545], [190, 540], [230, 548]], 5);
}

export const HOUSE = {
  gryffindor: { field: '#7c1410', field2: '#5c0d0c', charge: '#d4a23a', dark: '#a87a24', line: '#3a1a08', accent: '#e8dcc0', beast: lion },
  slytherin: { field: '#17402a', field2: '#0f2e1e', charge: '#c4c8c8', dark: '#8e9496', line: '#1c2224', accent: '#3f8a50', beast: serpent },
  ravenclaw: { field: '#1a2c5c', field2: '#121f44', charge: '#b07a3c', dark: '#8a5a28', line: '#2a180a', accent: '#d8b070', beast: eagle },
  hufflepuff: { field: '#c8962a', field2: '#a87a1e', charge: '#2a2622', dark: '#45403a', line: '#0e0c0a', accent: '#e6dcc4', beast: badger },
};

function drawBeast(g, m, house, cx, cy, size, o = {}) {
  const H = HOUSE[house];
  for (const [ctx, isMask] of [[g, false], [m, true]]) {
    if (!ctx) continue;
    ctx.save(); ctx.translate(cx - size / 2, cy - size / 2); ctx.scale(size / 1000, size / 1000);
    const metal = house !== 'hufflepuff';
    const C = isMask ? beastCtx(ctx, metal ? '#fff' : '#000', '#000', metal ? '#bbb' : '#000', '#444') : beastCtx(ctx, o.charge || H.charge, o.line || H.line, o.dark || H.dark, o.accent || H.accent);
    H.beast(C); ctx.restore();
  }
}

function diaper(g, col, step = 64, w = S, h = S) {
  g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
  for (let i = -h; i < w + h; i += step) { g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, 0); g.lineTo(i - h, h); }
  g.stroke();
  g.fillStyle = col;
  for (let y = 0; y < h / step + 1; y++) for (let x = 0; x < w / step + 1; x++) { circ(g, x * step + step / 2, y * step, 4); g.fill(); circ(g, x * step, y * step + step / 2, 4); g.fill(); }
}
function both(g, m, fn) { fn(g, false); if (m) fn(m, true); }

// Banners are painted in a tall virtual space (512 x 1536) and squeezed into the square layer.
function banner(house) {
  return (g, m) => {
    const H = HOUSE[house], R = rng(house), W = 512, Hh = 1536;
    g.fillStyle = H.field; g.fillRect(0, 0, S, S);
    both(g, m, (c, k) => {
      c.save(); c.scale(S / W, S / Hh);
      const gold = k ? (house === 'hufflepuff' ? '#000' : '#fff') : H.charge;
      if (!k) {
        const gr = c.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, H.field2); gr.addColorStop(0.3, H.field); gr.addColorStop(1, H.field2);
        c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
        diaper(c, 'rgba(0,0,0,0.13)', 64, W, Hh);
      }
      c.strokeStyle = gold; c.lineWidth = 14; c.strokeRect(26, 26, W - 52, Hh - 52);
      c.lineWidth = 4; c.strokeRect(48, 48, W - 96, Hh - 96);
      c.fillStyle = gold;
      for (let y = 90; y < Hh - 80; y += 64) for (const x of [26, W - 26]) { star(c, x, y, 16, 4, 0.5, 0); c.fill(); }
      // chief band
      c.fillRect(48, 90, W - 96, 10); c.fillRect(48, 230, W - 96, 10);
      for (let i = 0; i < 3; i++) { star(c, 136 + i * 120, 165, 40, 5, 0.45); c.fill(); }
      // lower chevrons
      c.lineWidth = 22; c.lineJoin = 'miter';
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(90, 1130 + i * 80); c.lineTo(W / 2, 1040 + i * 80); c.lineTo(W - 90, 1130 + i * 80); c.stroke(); }
      rosette(c, W / 2, 1380, 50, 8, gold, k ? '#000' : H.field);
      c.restore();
    });
    both(g, m, (c, k) => { c.save(); c.scale(S / W, S / Hh); drawBeast(k ? null : c, k ? c : null, house, W / 2, 640, 440); c.restore(); });
    mottle(g, R, 40, 0.18); speckle(g, R, 3000, 0.08);
  };
}
function crest(house) {
  return (g, m) => {
    const H = HOUSE[house], R = rng(house + 'c');
    g.fillStyle = H.field; g.fillRect(0, 0, S, S);
    diaper(g, 'rgba(0,0,0,0.14)', 96);
    both(g, m, (c, k) => { c.strokeStyle = k ? (house === 'hufflepuff' ? '#000' : '#fff') : H.charge; c.lineWidth = 26; c.strokeRect(40, 40, S - 80, S - 80); c.lineWidth = 6; c.strokeRect(76, 76, S - 152, S - 152); });
    drawBeast(g, m, house, S / 2, S / 2, 800);
    mottle(g, R, 30, 0.15); vignette(g, 0.35);
  };
}
function shieldPath(g, x, y, w, h) {
  g.beginPath(); g.moveTo(x - w / 2, y - h / 2); g.lineTo(x + w / 2, y - h / 2); g.lineTo(x + w / 2, y);
  g.quadraticCurveTo(x + w / 2, y + h * 0.35, x, y + h / 2); g.quadraticCurveTo(x - w / 2, y + h * 0.35, x - w / 2, y); g.closePath();
}
function arms(g, m) {
  const R = rng('arms'), W = 768, Hh = 1024;
  g.fillStyle = '#3a1420'; g.fillRect(0, 0, S, S);
  both(g, m, (c, k) => {
    c.save(); c.scale(S / W, S / Hh);
    const gold = k ? '#fff' : '#c9a04a';
    if (!k) { diaper(c, 'rgba(255,220,150,0.06)', 64, W, Hh); }
    c.strokeStyle = gold; c.lineWidth = 16; c.strokeRect(24, 24, W - 48, Hh - 48); c.lineWidth = 4; c.strokeRect(46, 46, W - 92, Hh - 92);
    // mantling
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = -1.2 + i * 0.3; c.save(); c.translate(W / 2, 470); c.scale(s, 1);
      limb(c, [[150, 0, 30], [Math.cos(a) * 250 + 40, Math.sin(a) * 300, 50], [Math.cos(a + 0.25) * 320 + 10, Math.sin(a + 0.25) * 380, 0]]);
      c.fillStyle = k ? '#888' : i % 2 ? '#8a6a2a' : '#a8843a'; c.fill(); c.restore();
    }
    const cx = W / 2, cy = 480, w = 440, h = 540;
    c.save(); shieldPath(c, cx, cy, w, h); c.clip();
    const q = [['gryffindor', -1, -1], ['slytherin', 1, -1], ['hufflepuff', -1, 1], ['ravenclaw', 1, 1]];
    for (const [hs, sx, sy] of q) {
      c.fillStyle = k ? '#000' : HOUSE[hs].field; c.fillRect(cx + (sx < 0 ? -w / 2 : 0), cy + (sy < 0 ? -h / 2 : -20), w / 2, h / 2 + 20);
      drawBeast(k ? null : c, k ? c : null, hs, cx + sx * (sy < 0 ? 112 : 100), cy + (sy < 0 ? -150 : 95), sy < 0 ? 200 : 170);
    }
    c.fillStyle = gold; c.fillRect(cx - 9, cy - h / 2, 18, h); c.fillRect(cx - w / 2, cy - 29, w, 18);
    c.restore();
    shieldPath(c, cx, cy, w, h); c.strokeStyle = gold; c.lineWidth = 16; c.stroke();
    // inescutcheon with H
    shieldPath(c, cx, cy - 15, 130, 150); c.fillStyle = k ? '#000' : '#e0d2b0'; c.fill(); c.lineWidth = 10; c.stroke();
    c.fillStyle = k ? '#000' : '#2a1a10'; c.font = 'bold 110px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', cx, cy - 18);
    // crown of stars
    c.fillStyle = gold; for (let i = -2; i <= 2; i++) { star(c, cx + i * 80, 130 + Math.abs(i) * 18, i ? 22 : 36, 5); c.fill(); }
    // motto scroll
    path(c, [[130, 850], [260, 830], [384, 850], [508, 830], [638, 850], [620, 880, 1], [638, 915], [508, 895], [384, 915], [260, 895], [130, 915], [148, 880, 1]]);
    c.fillStyle = k ? '#000' : '#d8c8a0'; c.fill(); c.strokeStyle = gold; c.lineWidth = 6; c.stroke();
    if (!k) { c.fillStyle = '#2a1a10'; c.font = 'italic bold 30px Georgia, serif'; c.fillText('Draco dormiens nunquam titillandus', cx, 874, 460); }
    c.restore();
  });
  mottle(g, R, 30, 0.18);
}

// ------------------------------------------------------------------ rugs
function rug(seed, pal) {
  return (g) => {
    const R = rng(seed), [bg, bd, a, b, c, d] = pal;
    g.fillStyle = bd; g.fillRect(0, 0, S, S);
    const frame = (i, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(i + w / 2, i + w / 2, S - 2 * i - w, S - 2 * i - w); };
    frame(8, 10, a); frame(22, 8, c); frame(130, 8, c); frame(142, 10, a);
    // border vine
    const run = (fn) => { for (let s = 0; s < 4; s++) { g.save(); g.translate(S / 2, S / 2); g.rotate((s * Math.PI) / 2); g.translate(-S / 2, -S / 2); fn(); g.restore(); } };
    run(() => {
      g.strokeStyle = b; g.lineWidth = 5; g.beginPath(); for (let x = 80; x <= S - 80; x += 8) g.lineTo(x, 80 + Math.sin(x / 27.5) * 26); g.stroke();
      for (let x = 130, i = 0; x < S - 120; x += 86.4, i++) { rosette(g, x, 80, 30, 8, i % 2 ? a : d, bd); g.fillStyle = c; leafP(g, x + 30, 70, 30, 10, -0.6); g.fill(); leafP(g, x + 30, 92, 30, 10, 0.6); g.fill(); }
      for (let x = 30; x < S - 30; x += 16) { g.fillStyle = (x / 16) % 2 < 1 ? a : bd; g.fillRect(x, 22, 8, 8); }
    });
    for (const [x, y] of [[80, 80], [S - 80, 80], [80, S - 80], [S - 80, S - 80]]) { g.fillStyle = bd; g.fillRect(x - 48, y - 48, 96, 96); rosette(g, x, y, 46, 8, d, a); }
    g.fillStyle = bg; g.fillRect(152, 152, S - 304, S - 304);
    g.save(); g.beginPath(); g.rect(152, 152, S - 304, S - 304); g.clip();
    // field motifs
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      const px = 170 + x * 62 + (y % 2) * 31, py = 170 + y * 62;
      g.strokeStyle = c; g.globalAlpha = 0.55; g.lineWidth = 3; g.beginPath(); g.moveTo(px - 31, py); g.quadraticCurveTo(px, py - 40, px + 31, py); g.quadraticCurveTo(px, py + 40, px - 31, py); g.stroke(); g.globalAlpha = 1;
      rosette(g, px, py, 15, 6, (x + y) % 3 ? b : d, bd);
      g.fillStyle = a; leafP(g, px + 10, py + 14, 20, 7, 0.8); g.fill(); leafP(g, px - 10, py + 14, 20, 7, 2.3); g.fill();
    }
    // spandrels
    for (const [x, y] of [[152, 152], [S - 152, 152], [152, S - 152], [S - 152, S - 152]]) {
      star(g, x, y, 230, 16, 0.86); g.fillStyle = bd; g.fill(); g.strokeStyle = a; g.lineWidth = 8; g.stroke();
      star(g, x, y, 170, 16, 0.8); g.strokeStyle = c; g.lineWidth = 4; g.stroke();
      rosette(g, x, y, 130, 16, b, d);
    }
    // medallion
    const M = S / 2;
    for (const s of [-1, 1]) { g.save(); g.translate(M, M + s * 270); star(g, 0, 0, 60, 4, 0.6, 0); g.fillStyle = bd; g.fill(); g.strokeStyle = a; g.lineWidth = 6; g.stroke(); rosette(g, 0, 0, 28, 8, d, a); g.restore(); }
    g.fillStyle = a; g.fillRect(M - 4, M - 240, 8, 480);
    const lobed = (r, n, k) => { g.beginPath(); for (let i = 0; i <= 256; i++) { const t = (i / 256) * TAU, rr = r * (1 + k * Math.cos(t * n)) * (1 + 0.12 * Math.cos(t * 4)); g.lineTo(M + Math.cos(t) * rr, M + Math.sin(t) * rr); } g.closePath(); };
    lobed(215, 16, 0.05); g.fillStyle = a; g.fill();
    lobed(203, 16, 0.05); g.fillStyle = bd; g.fill();
    for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU; rosette(g, M + Math.cos(t) * 165, M + Math.sin(t) * 165, 20, 6, i % 2 ? d : c, bg); }
    lobed(130, 8, 0.1); g.fillStyle = c; g.fill(); lobed(120, 8, 0.1); g.fillStyle = bg; g.fill();
    rosette(g, M, M, 105, 12, b, bd); rosette(g, M, M, 60, 8, d, a); star(g, M, M, 26, 8, 0.5); g.fillStyle = bd; g.fill();
    g.restore();
    // abrash & wear
    for (let y = 0; y < S; y += 6) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,230,200'},${R() * 0.07})`; g.fillRect(0, y, S, 6 + R() * 30); }
    for (let i = 0; i < 14; i++) { const x = 250 + R() * 520, y = 250 + R() * 520, r = 80 + R() * 160; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(190,160,120,0.16)'); gr.addColorStop(1, 'rgba(190,160,120,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    mottle(g, R, 30, 0.2); speckle(g, R, 9000, 0.12);
  };
}
function roundRug(seed, pal, kind) {
  return (g, m) => {
    const R = rng(seed), [bg, bd, a, b, c] = pal, M = S / 2;
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    if (kind === 'braid') {
      for (let r = 510, i = 0; r > 10; r -= 22, i++) {
        g.strokeStyle = pal[(i * 7 + ((i / 3) | 0)) % pal.length]; g.lineWidth = 22; circ(g, M, M, r - 11); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 3; const n = Math.floor(r / 3);
        g.beginPath(); for (let k = 0; k < n; k++) { const t = (k / n) * TAU; g.moveTo(M + Math.cos(t) * (r - 21), M + Math.sin(t) * (r - 21)); g.lineTo(M + Math.cos(t + 0.04) * (r - 11), M + Math.sin(t + 0.04) * (r - 11)); g.lineTo(M + Math.cos(t) * (r - 1), M + Math.sin(t) * (r - 1)); } g.stroke();
      }
    } else if (kind === 'stars') {
      both(g, m, (q, k) => {
        const R2 = rng(seed); const col = k ? '#fff' : a;
        q.strokeStyle = col; for (const [r, w] of [[495, 14], [470, 4], [380, 6], [370, 2], [150, 5]]) { q.lineWidth = w; circ(q, M, M, r); q.stroke(); }
        q.fillStyle = col;
        for (let i = 0; i < 72; i++) { const t = (i / 72) * TAU; q.save(); q.translate(M, M); q.rotate(t); q.fillRect(380, -1.5, i % 6 ? 14 : 90, 3); q.restore(); }
        for (let i = 0; i < 12; i++) { const t = ((i + 0.5) / 12) * TAU; star(q, M + Math.cos(t) * 428, M + Math.sin(t) * 428, 24, 5 + (i % 3), 0.45, t); q.fill(); }
        star(q, M, M, 140, 16, 0.35, 0); q.fill(); star(q, M, M, 90, 8, 0.5, 0.2); q.fillStyle = k ? '#666' : b; q.fill();
        q.fillStyle = col;
        for (let i = 0; i < 160; i++) { const t = R2() * TAU, r = 165 + R2() * 195; star(q, M + Math.cos(t) * r, M + Math.sin(t) * r, 3 + R2() * R2() * 14, 4, 0.35, 0); q.fill(); }
        q.lineWidth = 1.5; q.globalAlpha = 0.6;
        for (let i = 0; i < 7; i++) { let t = (i / 7) * TAU, r = 260; q.beginPath(); for (let j = 0; j < 6; j++) { q.lineTo(M + Math.cos(t) * r, M + Math.sin(t) * r); t += 0.12 + R2() * 0.08; r = 190 + R2() * 150; } q.stroke(); }
        q.globalAlpha = 1;
      });
    } else {
      for (const [r, w, col] of [[490, 30, bd], [470, 6, a], [400, 6, a], [392, 4, c]]) { g.strokeStyle = col; g.lineWidth = w; circ(g, M, M, r); g.stroke(); }
      g.strokeStyle = bd; g.lineWidth = 64; circ(g, M, M, 435); g.stroke();
      for (let i = 0; i < 32; i++) { const t = (i / 32) * TAU; rosette(g, M + Math.cos(t) * 435, M + Math.sin(t) * 435, 24, 8, i % 2 ? a : c, bd); }
      for (let ring = 0; ring < 3; ring++) { const r = 340 - ring * 70, n = 24 - ring * 6; for (let i = 0; i < n; i++) { const t = ((i + ring * 0.5) / n) * TAU; g.fillStyle = b; leafP(g, M + Math.cos(t) * (r - 25), M + Math.sin(t) * (r - 25), 55, 16, t); g.fill(); rosette(g, M + Math.cos(t + 0.13) * r, M + Math.sin(t + 0.13) * r, 14, 6, c, bd); } }
      star(g, M, M, 170, 16, 0.85); g.fillStyle = bd; g.fill(); g.strokeStyle = a; g.lineWidth = 8; g.stroke();
      rosette(g, M, M, 130, 12, b, c); rosette(g, M, M, 70, 8, a, bd);
    }
    mottle(g, R, 30, 0.2); speckle(g, R, 8000, 0.1);
  };
}

// ------------------------------------------------------------------ tapestries
function tapestry(seed, pal, theme) {
  return (g) => {
    const R = rng(seed), [bg, bg2, leaf, leaf2, fl1, fl2, bd, fig] = pal;
    const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, bg); gr.addColorStop(1, bg2); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.save(); g.beginPath(); g.rect(90, 90, S - 180, S - 180); g.clip();
    // rolling hills
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? leaf : leaf2; g.globalAlpha = 0.35 + i * 0.15; g.beginPath(); g.moveTo(0, S); for (let x = 0; x <= S; x += 32) g.lineTo(x, 480 + i * 110 + Math.sin(x * 0.008 + i * 2 + seed.length) * 50); g.lineTo(S, S); g.fill(); }
    g.globalAlpha = 1;
    if (theme !== 'hunt') { // distant castle
      g.fillStyle = fig; g.globalAlpha = 0.5;
      for (let i = 0; i < 7; i++) { const x = 560 + i * 38, h = 60 + R() * 120; g.fillRect(x, 520 - h, 30, h + 60); g.beginPath(); g.moveTo(x - 6, 520 - h); g.lineTo(x + 15, 470 - h); g.lineTo(x + 36, 520 - h); g.fill(); }
      g.globalAlpha = 1;
    }
    // millefleurs
    for (let i = 0; i < 900; i++) {
      const x = 90 + R() * 850, y = 90 + R() * 850; if (y < 520 && R() < 0.6) continue;
      g.strokeStyle = R() < 0.5 ? leaf : leaf2; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 18); g.lineTo(x, y); g.stroke();
      g.fillStyle = g.strokeStyle; leafP(g, x, y + 12, 14, 5, -0.5); g.fill(); leafP(g, x, y + 12, 14, 5, -2.6); g.fill();
      if (R() < 0.6) rosette(g, x, y, 7 + R() * 5, 5, R() < 0.5 ? fl1 : fl2, '#d8b860');
    }
    // trees
    const tree = (x, y, h) => {
      g.fillStyle = '#4a3424'; limb(g, [[x, y, 34], [x + 8, y - h * 0.5, 24], [x - 6, y - h, 14]]); g.fill();
      for (let i = 0; i < 9; i++) { const a = R() * TAU, r = R() * 90; const cx = x + Math.cos(a) * r, cy = y - h + Math.sin(a) * r * 0.8; g.fillStyle = i % 2 ? leaf : leaf2; circ(g, cx, cy, 60 + R() * 30); g.fill(); }
      for (let i = 0; i < 160; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 150; g.fillStyle = R() < 0.12 ? fl1 : R() < 0.5 ? leaf : 'rgba(220,210,150,0.25)'; leafP(g, x + Math.cos(a) * r, y - h + Math.sin(a) * r * 0.85, 18, 7, R() * TAU); g.fill(); }
    };
    tree(230, 820, 420); tree(800, 840, 380);
    // central beast
    const C = beastCtx(g, fig, '#2a1c14', bd, fl1);
    g.save(); g.translate(300, 380); g.scale(0.44, 0.44);
    if (theme === 'serpent') serpent(C); else if (theme === 'hunt') lion(C); else eagle(C);
    g.restore();
    g.restore();
    // border
    g.strokeStyle = bd; g.lineWidth = 90; g.strokeRect(45, 45, S - 90, S - 90);
    g.strokeStyle = '#b89a58'; g.lineWidth = 6; g.strokeRect(10, 10, S - 20, S - 20); g.strokeRect(88, 88, S - 176, S - 176);
    for (let s = 0; s < 4; s++) { g.save(); g.translate(S / 2, S / 2); g.rotate((s * Math.PI) / 2); for (let x = -420; x <= 420; x += 60) { g.fillStyle = leaf2; leafP(g, x, -S / 2 + 48, 40, 12, 0.3); g.fill(); leafP(g, x, -S / 2 + 48, 40, 12, 2.8); g.fill(); rosette(g, x, -S / 2 + 48, 20, 6, (x / 60) % 2 ? fl1 : fl2, '#d8b860'); } g.restore(); }
    // weave rows + fading
    for (let y = 0; y < S; y += 3) { g.fillStyle = `rgba(0,0,0,${0.06 + R() * 0.08})`; g.fillRect(0, y, S, 1.5); }
    g.fillStyle = 'rgba(120,100,70,0.18)'; g.fillRect(0, 0, S, S);
    mottle(g, R, 40, 0.25);
  };
}

// ------------------------------------------------------------------ celestial dome
function starDome(g, m) {
  const R = rng('dome'), M = S / 2;
  const gr = g.createRadialGradient(M, M, 0, M, M, M); gr.addColorStop(0, '#0c1634'); gr.addColorStop(0.7, '#13224a'); gr.addColorStop(1, '#1c2c58');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) { const t = R() * 2 - 1, x = M + t * 450, y = M + t * 200 + Math.sin(t * 3) * 60 + (R() - 0.5) * 120, r = 60 + R() * 100; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(120,140,200,0.10)'); q.addColorStop(1, 'rgba(120,140,200,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  both(g, m, (c, k) => {
    const R2 = rng('dome2'); const gold = k ? '#fff' : '#d8b468';
    c.strokeStyle = k ? '#555' : 'rgba(200,160,90,0.55)';
    for (const r of [120, 250, 380, 470, 500]) { c.lineWidth = r > 400 ? 5 : 2; circ(c, M, M, r); c.stroke(); }
    c.lineWidth = 1.5; for (let i = 0; i < 24; i++) { const t = (i / 24) * TAU; c.beginPath(); c.moveTo(M + Math.cos(t) * 60, M + Math.sin(t) * 60); c.lineTo(M + Math.cos(t) * 470, M + Math.sin(t) * 470); c.stroke(); }
    c.lineWidth = 3; circ(c, M + 70, M - 40, 330); c.stroke(); circ(c, M + 70, M - 40, 300); c.stroke();
    for (let i = 0; i < 180; i++) { const t = (i / 180) * TAU, l = i % 5 ? 10 : 28; c.beginPath(); c.moveTo(M + Math.cos(t) * 470, M + Math.sin(t) * 470); c.lineTo(M + Math.cos(t) * (470 + l), M + Math.sin(t) * (470 + l)); c.stroke(); }
    // constellations
    for (let i = 0; i < 16; i++) {
      let t = (i / 16) * TAU + R2() * 0.2, r = 170 + R2() * 230; let x = M + Math.cos(t) * r, y = M + Math.sin(t) * r; const pts = [[x, y]];
      let dir = R2() * TAU;
      for (let j = 0; j < 6; j++) { dir += (R2() - 0.5) * 2; x += Math.cos(dir) * 35; y += Math.sin(dir) * 35; pts.push([x, y]); }
      if (!k) { c.fillStyle = 'rgba(190,150,90,0.10)'; c.beginPath(); c.ellipse(pts[3][0], pts[3][1], 90, 50, dir, 0, TAU); c.fill(); }
      c.strokeStyle = k ? '#777' : 'rgba(220,190,130,0.7)'; c.lineWidth = 2; path(c, pts, false, false); c.stroke();
      c.fillStyle = gold; for (const p of pts) { star(c, p[0], p[1], 7 + R2() * 8, 6, 0.4); c.fill(); }
    }
    c.fillStyle = gold;
    for (let i = 0; i < 900; i++) { const t = R2() * TAU, r = Math.sqrt(R2()) * 465, s = R2(); const x = M + Math.cos(t) * r, y = M + Math.sin(t) * r; if (s > 0.93) { star(c, x, y, 9 + R2() * 8, 8, 0.3, 0); c.fill(); } else { circ(c, x, y, 0.8 + s * 2.2); c.fill(); } }
    star(c, M, M, 110, 16, 0.4, 0); c.fill(); star(c, M, M, 70, 16, 0.6, 0.2); c.fillStyle = k ? '#888' : '#a87c3c'; c.fill();
  });
}

// ------------------------------------------------------------------ manuscripts
function handwriting(g, R, x0, y0, x1, y1, lh, col = 'rgba(30,20,14,0.9)', o = {}) {
  g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  const xh = lh * 0.28;
  let y = y0 + lh, para = 0;
  while (y < y1) {
    let x = x0 + (para === 0 ? lh * 1.2 : 0);
    const end = R() < 0.15 ? x0 + (x1 - x0) * (0.3 + R() * 0.5) : x1;
    const slope = (R() - 0.5) * 0.01;
    while (x < end - lh) {
      const n = 2 + Math.floor(R() * 8), word = Math.min(n, Math.floor((end - x) / (xh * 0.9)));
      if (word < 1) break;
      g.lineWidth = (o.w || Math.max(1, lh * 0.07)) * (0.8 + R() * 0.4);
      g.beginPath(); let px = x, py = y + (x - x0) * slope; g.moveTo(px, py);
      for (let i = 0; i < word; i++) {
        const w = xh * (0.7 + R() * 0.5), t = R(), by = y + (px - x0) * slope + (R() - 0.5) * xh * 0.15, sl = xh * 0.35;
        if (t < 0.14) { g.bezierCurveTo(px + w * 0.6 + sl, by - xh, px + w + sl * 2, by - xh * 2.6, px + w * 0.5 + sl * 2, by - xh * 2.4); g.bezierCurveTo(px + sl, by - xh * 2.2, px + w * 0.2, by - xh * 0.3, px + w, by); }
        else if (t < 0.24) { g.bezierCurveTo(px + w + sl, by - xh * 1.3, px - sl * 0.2, by - xh * 1.2, px + w * 0.4, by - xh * 0.2); g.bezierCurveTo(px + w * 1.2, by + xh * 1.8, px - w * 0.2, by + xh * 1.8, px + w, by); }
        else if (t < 0.5) { g.bezierCurveTo(px + w * 0.3 + sl, by - xh * 1.4, px + w * 0.6 + sl, by - xh * 1.3, px + w * 0.5, by - xh * 0.1); g.quadraticCurveTo(px + w * 0.8 + sl, by - xh * 1.4, px + w, by); }
        else if (t < 0.75) { g.bezierCurveTo(px + w * 1.1 + sl, by - xh * 1.2, px + sl * 0.5, by - xh * 1.5, px + w * 0.15, by - xh * 0.4); g.quadraticCurveTo(px + w * 0.4, by + xh * 0.2, px + w, by - xh * 0.1); }
        else { g.quadraticCurveTo(px + w * 0.5 + sl, by - xh * 1.6, px + w * 0.6, by - xh * 0.2); g.lineTo(px + w, by); }
        px += w;
        if (R() < 0.08) { g.moveTo(px - w * 0.3 + sl, by - xh * 1.6); g.lineTo(px - w * 0.25 + sl, by - xh * 1.62); g.moveTo(px, by); }
      }
      g.stroke(); x = px + xh * (0.8 + R() * 0.6);
      if (o.stop && y > o.stop && x > x0 + (x1 - x0) * 0.55) return [px, y];
    }
    para = end < x1 ? 0 : para + 1; y += lh * (0.95 + R() * 0.1);
  }
  return [x1, y];
}
function parchmentBase(g, R, tone = '#d9c7a0') {
  g.fillStyle = tone; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 50; i++) { const x = R() * S, y = R() * S, r = 50 + R() * 200; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(140,100,50,${R() * 0.12})`); gr.addColorStop(1, 'rgba(140,100,50,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const e = g.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.72); e.addColorStop(0, 'rgba(120,80,30,0)'); e.addColorStop(1, 'rgba(110,70,25,0.5)'); g.fillStyle = e; g.fillRect(0, 0, S, S);
  speckle(g, R, 2500, 0.06);
}
function manuscript(g) { // the hero desk sheet: 3:4 squeezed
  const R = rng('ms'); parchmentBase(g, R, '#dccaa4');
  g.save(); g.scale(S / 768, 1);
  g.fillStyle = '#7a1c14'; g.font = 'italic bold 92px Georgia, serif'; g.fillText('O', 80, 190);
  g.strokeStyle = 'rgba(122,28,20,0.8)'; g.lineWidth = 2; g.strokeRect(70, 105, 92, 100);
  for (let i = 0; i < 12; i++) { leafP(g, 116, 155, 60, 8, (i / 12) * TAU); g.stroke(); }
  handwriting(g, R, 180, 100, 690, 215, 36, 'rgba(28,18,12,0.92)', { w: 2.6 });
  const end = handwriting(g, R, 80, 215, 690, 900, 36, 'rgba(28,18,12,0.92)', { w: 2.6, stop: 640 });
  // marginal diagram
  g.strokeStyle = 'rgba(60,35,20,0.6)'; g.lineWidth = 1.6; circ(g, 560, 860, 80); g.stroke(); circ(g, 560, 860, 50); g.stroke(); star(g, 560, 860, 80, 7, 0.4); g.stroke();
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(25,16,10,0.8)'; circ(g, end[0] + 20 + R() * 80, end[1] + (R() - 0.3) * 60, 1 + R() * 4); g.fill(); }
  g.restore();
}
function bookPages(g) {
  const R = rng('pages'); parchmentBase(g, R, '#d6c6a2');
  for (const s of [0, 1]) {
    const x0 = s * 512;
    if (s === 0) { g.fillStyle = '#8a2018'; g.fillRect(x0 + 70, 110, 80, 80); g.fillStyle = '#d8b050'; g.font = 'bold 70px Georgia, serif'; g.fillText('A', x0 + 85, 175); handwriting(g, R, x0 + 165, 100, x0 + 450, 200, 20); handwriting(g, R, x0 + 70, 200, x0 + 450, 920, 20); }
    else { handwriting(g, R, x0 + 60, 100, x0 + 440, 480, 20); g.strokeStyle = 'rgba(50,30,20,0.8)'; g.lineWidth = 2.5; for (let i = 1; i < 6; i++) { circ(g, x0 + 250, 690, i * 32); g.stroke(); g.fillStyle = i % 2 ? '#8a2018' : '#2a3a6a'; circ(g, x0 + 250 + Math.cos(i * 2) * i * 32, 690 + Math.sin(i * 2) * i * 32, 9); g.fill(); } }
  }
  const gr = g.createLinearGradient(400, 0, 624, 0); gr.addColorStop(0, 'rgba(60,40,20,0)'); gr.addColorStop(0.5, 'rgba(60,40,20,0.55)'); gr.addColorStop(1, 'rgba(60,40,20,0)'); g.fillStyle = gr; g.fillRect(400, 0, 224, S);
}
function notices(g) {
  const R = rng('notices'); g.fillStyle = '#6a4c30'; g.fillRect(0, 0, S, S); speckle(g, R, 12000, 0.2);
  const titles = ['NOTICE', 'TRYOUTS', 'Lost', 'Hogsmeade', 'Dueling Club', 'For Sale', 'Choir', 'Prefects'];
  for (let i = 0; i < 14; i++) {
    const w = 200 + R() * 130, h = 240 + R() * 140, x = 150 + (i % 4) * 240 + (R() - 0.5) * 80, y = 170 + Math.floor(i / 4) * 230 + (R() - 0.5) * 60;
    g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 0.3);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
    g.fillStyle = R.pick(['#d8c8a4', '#cbb890', '#e0d4b8', '#c9b48a', '#d0b0a0', '#b8c0b0']); g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = R.pick(['#2a1a10', '#7a1a14', '#1a2a5a']); g.font = `bold ${26 + R() * 14}px Georgia, serif`; g.textAlign = 'center'; g.fillText(R.pick(titles), 0, -h / 2 + 60, w - 30);
    if (R() < 0.4) { star(g, 0, 10, 50, 6, 0.5); g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1; handwriting(g, R, -w / 2 + 20, 70, w / 2 - 20, h / 2 - 15, 16); }
    else handwriting(g, R, -w / 2 + 20, -h / 2 + 80, w / 2 - 20, h / 2 - 15, 16);
    g.fillStyle = '#a02018'; circ(g, 0, -h / 2 + 14, 8); g.fill();
    g.restore();
  }
}
function chart(g) {
  const R = rng('chart'); parchmentBase(g, R, '#cdbb94');
  g.strokeStyle = 'rgba(50,32,20,0.75)'; g.fillStyle = 'rgba(50,32,20,0.85)';
  g.lineWidth = 4; g.strokeRect(40, 40, S - 80, S - 80); g.lineWidth = 1.5; g.strokeRect(54, 54, S - 108, S - 108);
  for (let r = 80; r <= 420; r += 68) { g.lineWidth = r > 400 ? 4 : 1.5; circ(g, 512, 512, r); g.stroke(); }
  for (let i = 0; i < 24; i++) { const t = (i / 24) * TAU; g.beginPath(); g.moveTo(512, 512); g.lineTo(512 + Math.cos(t) * 420, 512 + Math.sin(t) * 420); g.lineWidth = i % 2 ? 0.8 : 2; g.stroke(); }
  for (let i = 0; i < 300; i++) { const t = R() * TAU, r = Math.sqrt(R()) * 410; star(g, 512 + Math.cos(t) * r, 512 + Math.sin(t) * r, 2 + R() * R() * 10, 5); g.fill(); }
  g.strokeStyle = 'rgba(130,30,20,0.7)'; g.lineWidth = 3; circ(g, 580, 470, 300); g.stroke();
  for (const [x, y] of [[130, 130], [894, 130], [130, 894], [894, 894]]) { star(g, x, y, 60, 8, 0.3); g.stroke(); circ(g, x, y, 40); g.stroke(); }
}
function mapArt(g) {
  const R = rng('map'); parchmentBase(g, R, '#c8b48a');
  g.lineWidth = 3; g.strokeStyle = 'rgba(60,40,25,0.8)';
  for (let k = 0; k < 5; k++) {
    const cx = 200 + R() * 620, cy = 200 + R() * 620, r = 90 + R() * 160, pts = [];
    for (let i = 0; i < 40; i++) { const t = (i / 40) * TAU, rr = r * (0.7 + 0.3 * Math.sin(t * 3 + k) + R() * 0.2); pts.push([cx + Math.cos(t) * rr, cy + Math.sin(t) * rr]); }
    path(g, pts); g.fillStyle = 'rgba(120,110,60,0.35)'; g.fill(); g.stroke();
    for (let i = 0; i < 14; i++) { const x = cx + (R() - 0.5) * r, y = cy + (R() - 0.5) * r; g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x, y - 18); g.lineTo(x + 12, y); g.stroke(); }
  }
  g.lineWidth = 1; g.strokeStyle = 'rgba(60,40,25,0.3)'; for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU; g.beginPath(); g.moveTo(800, 800); g.lineTo(800 + Math.cos(t) * 1400, 800 + Math.sin(t) * 1400); g.stroke(); }
  g.fillStyle = 'rgba(120,30,20,0.8)'; star(g, 800, 800, 90, 8, 0.25); g.fill();
  g.strokeStyle = 'rgba(50,30,20,0.9)'; g.lineWidth = 8; g.strokeRect(30, 30, S - 60, S - 60);
}

// ------------------------------------------------------------------ paintings
function figure(g, o) {
  const { bg, bg2, robe, robe2, hair, skin = '#d8a888', w = 1, hat, cup } = o;
  const R = rng(robe + bg);
  const gr = g.createRadialGradient(450, 380, 50, 512, 512, 700); gr.addColorStop(0, bg); gr.addColorStop(1, bg2); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // backdrop curtain & landscape hint
  g.fillStyle = 'rgba(90,110,80,0.35)'; g.beginPath(); g.ellipse(250, 620, 300, 160, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(60,20,20,0.6)'; path(g, [[700, -10, 1], [1040, -10, 1], [1040, 1040, 1], [820, 1040, 1], [860, 600], [800, 300]]); g.fill();
  for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 14; path(g, [[740 + i * 50, 0], [830 + i * 35, 400], [880 + i * 30, 1000]], false); g.stroke(); }
  g.save(); g.translate(512, 0); g.scale(w, 1);
  // hair back
  g.fillStyle = hair; path(g, [[-120, 330], [-110, 220], [0, 170], [110, 220], [125, 330], [150, 520], [-150, 520]]); g.fill();
  // body
  const bgd = g.createLinearGradient(-300, 500, 300, 1000); bgd.addColorStop(0, robe); bgd.addColorStop(1, robe2);
  g.fillStyle = bgd; path(g, [[-60, 470], [-200, 540], [-290, 700], [-340, 1060, 1], [340, 1060, 1], [290, 700], [200, 540], [60, 470]]); g.fill();
  for (let i = -4; i <= 4; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.18)'; g.lineWidth = 22; path(g, [[i * 40, 640], [i * 55, 820], [i * 70, 1040]], false); g.stroke(); }
  g.fillStyle = skin; path(g, [[-130, 520], [0, 640], [130, 520], [50, 480], [40, 400], [-40, 400], [-50, 480]]); g.fill();
  g.fillStyle = 'rgba(90,40,30,0.25)'; g.beginPath(); g.ellipse(10, 450, 50, 30, 0, 0, TAU); g.fill();
  g.strokeStyle = '#d8c8a0'; g.lineWidth = 16; path(g, [[-140, 515], [0, 650], [140, 515]], false); g.stroke();
  g.strokeStyle = '#c8a040'; g.lineWidth = 10; path(g, [[-200, 800], [0, 840], [200, 800]], false); g.stroke();
  // arms
  g.fillStyle = robe2; limb(g, [[-230, 600, 110], [-270, 800, 110], [-120, 860, 80]]); g.fill(); limb(g, [[230, 600, 110], [280, 780, 110], [170, cup ? 700 : 860, 80]]); g.fill();
  g.fillStyle = skin; g.beginPath(); g.ellipse(-90, 862, 48, 32, 0.2, 0, TAU); g.fill(); g.beginPath(); g.ellipse(150, cup ? 690 : 862, 44, 32, -0.3, 0, TAU); g.fill();
  if (cup) { g.fillStyle = '#d8a838'; path(g, [[110, 600, 1], [190, 600, 1], [175, 650], [155, 665], [170, 700, 1], [130, 700, 1], [145, 665], [125, 650]]); g.fill(); g.strokeStyle = '#d8a838'; g.lineWidth = 7; circ(g, 105, 625, 16); g.stroke(); circ(g, 195, 625, 16); g.stroke(); }
  // face
  const fg = g.createRadialGradient(-30, 320, 10, 0, 340, 130); fg.addColorStop(0, '#ecc4a4'); fg.addColorStop(1, '#b07c60');
  g.fillStyle = fg; g.beginPath(); g.ellipse(0, 340, 88, 112, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(200,80,70,0.25)'; circ(g, -48, 375, 24); g.fill(); circ(g, 48, 375, 24); g.fill();
  for (const s of [-1, 1]) {
    g.fillStyle = '#f0e6dc'; g.beginPath(); g.ellipse(s * 36, 335, 17, 8, 0, 0, TAU); g.fill();
    g.fillStyle = '#3a2a20'; circ(g, s * 36, 335, 7); g.fill();
    g.strokeStyle = hair; g.lineWidth = 6; path(g, [[s * 16, 314], [s * 36, 306], [s * 58, 314]], false); g.stroke();
    g.strokeStyle = 'rgba(80,40,30,0.6)'; g.lineWidth = 3; path(g, [[s * 18, 334], [s * 36, 325], [s * 54, 334]], false); g.stroke();
  }
  g.strokeStyle = 'rgba(120,60,40,0.5)'; g.lineWidth = 5; path(g, [[4, 335], [12, 375], [0, 382]], false); g.stroke();
  g.fillStyle = '#a04840'; path(g, [[-24, 405], [0, 400], [24, 405], [0, 416]]); g.fill();
  g.fillStyle = hair; path(g, [[-105, 360], [-100, 250], [0, 205], [100, 250], [105, 360], [80, 280], [20, 250], [-60, 270]]); g.fill();
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; g.fillStyle = i % 3 ? hair : 'rgba(255,230,180,0.12)'; circ(g, s * (100 + R() * 30), 300 + (i >> 1) * 32, 26); g.fill(); }
  if (hat) { g.fillStyle = '#d8b048'; star(g, 0, 240, 26, 4, 0.5); g.fill(); g.strokeStyle = '#d8b048'; g.lineWidth = 8; path(g, [[-90, 270], [0, 245], [90, 270]], false); g.stroke(); }
  g.restore();
  brush(g, R); vignette(g, 0.7);
}
function brush(g, R) { for (let i = 0; i < 2500; i++) { g.strokeStyle = R() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,240,220,0.04)'; g.lineWidth = 3 + R() * 6; const x = R() * S, y = R() * S, a = R() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); g.stroke(); } g.fillStyle = 'rgba(90,60,20,0.12)'; g.fillRect(0, 0, S, S); }
function landscape(seed, sky, hill) {
  return (g) => {
    const R = rng(seed); const gr = g.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) { const x = R() * S, y = 100 + R() * 350, r = 60 + R() * 120; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,240,220,0.18)'); q.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let l = 0; l < 5; l++) {
      g.fillStyle = hill[l % hill.length]; g.globalAlpha = 0.45 + l * 0.14; g.beginPath(); g.moveTo(0, S); let y = 450 + l * 90;
      for (let x = 0; x <= S; x += 16) { y += (R() - 0.5) * (40 - l * 6); y += (450 + l * 100 - y) * 0.05; g.lineTo(x, y); } g.lineTo(S, S); g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(200,190,170,0.35)'; g.beginPath(); g.ellipse(500, 720, 300, 40, 0, 0, TAU); g.fill();
    for (let i = 0; i < 9; i++) { const x = i < 5 ? 60 + R() * 200 : 780 + R() * 200, y = 900 + R() * 80, h = 200 + R() * 300; g.fillStyle = '#1e2418'; g.beginPath(); g.moveTo(x - 50, y); g.lineTo(x, y - h); g.lineTo(x + 50, y); g.fill(); }
    brush(g, R); vignette(g, 0.6);
  };
}
function clockFace(g) {
  g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, S, S); g.strokeStyle = '#2a2018'; g.fillStyle = '#2a2018';
  g.lineWidth = 14; circ(g, 512, 512, 470); g.stroke(); g.lineWidth = 5; circ(g, 512, 512, 440); g.stroke(); circ(g, 512, 512, 320); g.stroke();
  const N = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.font = 'bold 80px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  N.forEach((n, i) => { g.save(); g.translate(512, 512); g.rotate((i / 12) * TAU); g.fillText(n, 0, -380); g.restore(); });
  for (let i = 0; i < 60; i++) { g.save(); g.translate(512, 512); g.rotate((i / 60) * TAU); g.fillRect(-3, -440, 6, i % 5 ? 14 : 26); g.restore(); }
  g.lineCap = 'round'; g.lineWidth = 22; g.beginPath(); g.moveTo(512, 512); g.lineTo(380, 400); g.stroke(); g.lineWidth = 14; g.beginPath(); g.moveTo(512, 512); g.lineTo(700, 300); g.stroke();
  vignette(g, 0.5);
}
function spines(g, m) { // atlas of book spines: 16 columns
  const R = rng('spines'); const cols = ['#5a1a14', '#1e3a2a', '#1c2a48', '#5a3a1c', '#3a2418', '#6a4a20', '#2a1a24', '#7a5a3a', '#40201a', '#243a3a'];
  for (let i = 0; i < 16; i++) {
    const x = i * 64, c = cols[i % cols.length];
    g.fillStyle = c; g.fillRect(x, 0, 64, S);
    const gr = g.createLinearGradient(x, 0, x + 64, 0); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = gr; g.fillRect(x, 0, 64, S);
    const bands = 3 + Math.floor(R() * 4);
    for (let b = 0; b <= bands; b++) { const y = 80 + (b / bands) * 860; g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x, y, 64, 14); both(g, m, (q, k) => { q.fillStyle = k ? '#fff' : '#b08a40'; q.fillRect(x + 6, y + 20, 52, 5); if (b === 1) for (let l = 0; l < 4; l++) q.fillRect(x + 14, y + 50 + l * 22, 36 - (l % 2) * 10, 9); }); }
    if (R() < 0.5) { g.fillStyle = 'rgba(20,10,5,0.5)'; g.fillRect(x + 8, 560, 48, 120); }
  }
  speckle(g, R, 6000, 0.1);
}
function globe(g) {
  const R = rng('globe'); g.fillStyle = '#8a8a6a'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 9; k++) { const cx = R() * S, cy = 250 + R() * 500, r = 80 + R() * 130, pts = []; for (let i = 0; i < 24; i++) { const t = (i / 24) * TAU, rr = r * (0.6 + R() * 0.5); pts.push([cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 1.3]); } path(g, pts); g.fillStyle = '#c0a878'; g.fill(); g.strokeStyle = '#5a4028'; g.lineWidth = 3; g.stroke(); }
  g.strokeStyle = 'rgba(60,40,20,0.4)'; g.lineWidth = 2; for (let i = 0; i < S; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  mottle(g, R, 30, 0.25);
}
function runner(g) { // long carpet runner, tiles along v
  const R = rng('runner'); g.fillStyle = '#5e1410'; g.fillRect(0, 0, S, S);
  for (const x of [0, S - 150]) { g.fillStyle = '#2a1a20'; g.fillRect(x, 0, 150, S); g.fillStyle = '#b08a40'; g.fillRect(x + 14, 0, 12, S); g.fillRect(x + 124, 0, 12, S); for (let y = 32; y < S; y += 64) rosette(g, x + 75, y, 28, 4, '#a8843c', '#5e1410'); }
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { const cx = 272 + x * 240, cy = 128 + y * 256; g.strokeStyle = 'rgba(190,150,70,0.6)'; g.lineWidth = 6; star(g, cx, cy, 110, 4, 0.7, 0); g.stroke(); rosette(g, cx, cy, 50, 8, '#8a5a2a', '#c09a50'); }
  mottle(g, R, 20, 0.2); speckle(g, R, 8000, 0.12);
}
function chessboard(g) { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#3a2418' : '#c8b088'; g.fillRect(x * 128, y * 128, 128, 128); } speckle(g, rng(3), 4000, 0.1); }

const ART = {
  banner_gryffindor: [banner('gryffindor'), { kind: 'cloth', metal: 0.7, size: 6, trans: 0.25 }],
  banner_slytherin: [banner('slytherin'), { kind: 'cloth', metal: 0.7, size: 6, trans: 0.25 }],
  banner_ravenclaw: [banner('ravenclaw'), { kind: 'cloth', metal: 0.7, size: 6, trans: 0.25 }],
  banner_hufflepuff: [banner('hufflepuff'), { kind: 'cloth', metal: 0, size: 6, trans: 0.25, tint: [0.8, 0.8, 0.8] }],
  crest_gryffindor: [crest('gryffindor'), { kind: 'cloth', metal: 0.6 }],
  crest_slytherin: [crest('slytherin'), { kind: 'cloth', metal: 0.6 }],
  crest_ravenclaw: [crest('ravenclaw'), { kind: 'cloth', metal: 0.6 }],
  crest_hufflepuff: [crest('hufflepuff'), { kind: 'cloth', tint: [0.8, 0.8, 0.8] }],
  arms: [arms, { kind: 'cloth', metal: 0.6, size: 6, trans: 0.2 }],
  rug_red: [rug('r1', ['#6e1a14', '#1e2238', '#b8924a', '#8a4a2a', '#a89878', '#3e5a5a']), { kind: 'rug', size: 4 }],
  rug_red2: [rug('r2', ['#5a1612', '#3a1a14', '#a88444', '#7a2a1a', '#9a7a58', '#2e3e50']), { kind: 'rug', size: 4 }],
  rug_green: [rug('r3', ['#16301f', '#101614', '#8a8c88', '#2e4a38', '#5a6a60', '#6a6e70']), { kind: 'rug', size: 4 }],
  rug_blue: [rug('r4', ['#1a2648', '#3a2a1c', '#a8844a', '#3a4a70', '#8a8070', '#6a3a2a']), { kind: 'rug', size: 4 }],
  rug_warm: [rug('r5', ['#7a4a1e', '#2e2018', '#c0a060', '#8a6a2a', '#b0a080', '#5a2a1a']), { kind: 'rug', size: 4 }],
  rug_round_red: [roundRug('rr', ['#6a1812', '#2a1a1a', '#b08a48', '#8a3a20', '#a08a68']), { kind: 'rug', size: 5 }],
  rug_round_stars: [roundRug('rs', ['#121c3c', '#0c1430', '#b89858', '#7a6040', '#888'], 'stars'), { kind: 'rug', size: 8, metal: 0.5 }],
  rug_braid: [roundRug('rb', ['#8a6a2a', '#5a4024', '#a8843a', '#3a2e22', '#7a4a24', '#b09a68'], 'braid'), { kind: 'rug', size: 4 }],
  runner: [runner, { kind: 'rug', size: 3 }],
  tap_red: [tapestry('t1', ['#4a1a18', '#5a2a1c', '#3a4a2a', '#56603a', '#c8b8a0', '#b04a3a', '#3a1414', '#c09a50'], 'hunt'), { kind: 'cloth', size: 3 }],
  tap_green: [tapestry('t2', ['#14241e', '#1a2a22', '#2a3e30', '#3e5040', '#a8aca8', '#6a7a70', '#10181a', '#a0a4a4'], 'serpent'), { kind: 'cloth', size: 3 }],
  tap_blue: [tapestry('tap3', ['#1c2844', '#2a3450', '#34483a', '#4e6048', '#c8b890', '#a06a4a', '#2a2030', '#b08a58'], 'castle'), { kind: 'cloth', size: 3 }],
  dome: [starDome, { kind: 'paint', metal: 0.6, glow: 0.5, size: 20, rough: 0.8, self: 0.03 }],
  manuscript: [manuscript, { kind: 'paper', size: 0.3, tint: [0.85, 0.85, 0.85] }],
  pages: [bookPages, { kind: 'paper', size: 0.4, tint: [0.85, 0.85, 0.85] }],
  notices: [notices, { kind: 'paper', size: 1.5, tint: [0.8, 0.8, 0.8] }],
  chart: [chart, { kind: 'paper', size: 1, tint: [0.8, 0.8, 0.8] }],
  map: [mapArt, { kind: 'paper', size: 1.5, tint: [0.8, 0.8, 0.8] }],
  fatlady: [(g) => figure(g, { bg: '#6a5a48', bg2: '#2a2018', robe: '#d88a9a', robe2: '#8a4a5a', hair: '#4a2c1a', w: 1.35 }), { kind: 'paint', size: 2 }],
  helga: [(g) => figure(g, { bg: '#7a6440', bg2: '#2e2414', robe: '#c89a3a', robe2: '#5a4020', hair: '#9a4a20', w: 1.15, cup: true }), { kind: 'paint', size: 1.5 }],
  land1: [landscape('l1', ['#4a5a6a', '#c8b090'], ['#5a6070', '#4a5040', '#3a4028', '#2e3020']), { kind: 'paint', size: 1.5 }],
  land2: [landscape('l2', ['#3a3448', '#d09060'], ['#6a5060', '#4a4038', '#3a3024', '#2a2418']), { kind: 'paint', size: 1.5 }],
  clock: [clockFace, { kind: 'paint', size: 0.5 }],
  spines: [spines, { kind: 'paint', metal: 0.8, size: 0.3, rough: 0.6 }],
  globe: [globe, { kind: 'paint', size: 1, rough: 0.35 }],
  chess: [chessboard, { kind: 'paint', size: 0.5, rough: 0.3 }],
};

// sRGB -> gamma2
const LUT = new Uint8Array(256); for (let i = 0; i < 256; i++) { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); LUT[i] = Math.round(Math.sqrt(l) * 255); }
let scratch = null;
/** Paint one layer: rgb in gamma 2, alpha = metal/glow mask. */
export function bakeArt(name) {
  scratch ||= [cv()[1], cv()[1]];
  const [g, m] = scratch, [fn, meta] = ART[name];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const useMask = !!(meta.metal || meta.glow);
  if (useMask) { m.setTransform(1, 0, 0, 1, 0, 0); m.globalAlpha = 1; m.fillStyle = '#000'; m.fillRect(0, 0, S, S); m.save(); }
  g.save();
  try { fn(g, useMask ? m : null); } catch (e) { console.warn('[halls] art', name, e); }
  g.restore(); if (useMask) m.restore();
  const d = g.getImageData(0, 0, S, S).data, md = useMask ? m.getImageData(0, 0, S, S).data : null;
  for (let p = 0; p < d.length; p += 4) { d[p] = LUT[d[p]]; d[p + 1] = LUT[d[p + 1]]; d[p + 2] = LUT[d[p + 2]]; d[p + 3] = md ? md[p] : 0; }
  return d;
}
function bakeInWorkers(names, count, onLayer) {
  const queue = names.slice(), done = new Set();
  const run = () => new Promise((res) => {
    let w;
    try { w = new Worker(new URL('./artworker.js', import.meta.url), { type: 'module' }); } catch (e) { res(); return; }
    let over = false;
    const end = () => { if (over) return; over = true; clearTimeout(timer); w.terminate(); res(); };
    const timer = setTimeout(end, 30000);
    const next = () => { const n = queue.shift(); if (n) w.postMessage(n); else end(); };
    w.onmessage = (e) => { if (over) return; if (e.data.buf) { done.add(e.data.name); onLayer(e.data.name, new Uint8Array(e.data.buf)); } next(); };
    w.onerror = (e) => { e.preventDefault?.(); end(); };
    next();
  });
  return Promise.all(Array.from({ length: count }, run)).then(() => done);
}
const workerCount = () => Math.max(1, Math.min(8, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) - 2));
// the slowest paintings go first so that no worker is left with one at the end
const SLOW = ['spines', 'arms', 'banner_slytherin', 'crest_gryffindor'];

/** Paint every layer in background workers. Layers are held until attach(fn) supplies a receiver. */
export function startArt() {
  const names = Object.keys(ART), got = new Map();
  let sink = (n, d) => got.set(n, d);
  const order = [...SLOW.filter((n) => ART[n]), ...names.filter((n) => !SLOW.includes(n))];
  const p = typeof Worker !== 'undefined' ? bakeInWorkers(order, workerCount(), (n, d) => sink(n, d)) : Promise.resolve(new Set());
  return { attach(fn) { for (const [n, d] of got) fn(n, d); got.clear(); sink = fn; return p; } };
}

async function fillArt(w, index, job) {
  const put = (name, d) => w.put(index[name].layer, d);
  const done = await (job || startArt()).attach(put);
  for (const name of Object.keys(ART)) if (!done.has(name)) put(name, bakeArt(name));
  scratch = null;
}

/** `store` comes from texstore.js; `job` is an optional earlier startArt(). */
export async function buildArt(store, job = startArt()) {
  const names = Object.keys(ART), index = {};
  names.forEach((name, i) => { index[name] = { layer: i, ...ART[name][1] }; });
  const arr = store.create('halls.art', S, names.length, { refill: (w) => fillArt(w, index) });
  await fillArt(arr, index, job);
  arr.finish();
  return { get view() { return arr.view; }, index, get tex() { return arr.tex; }, arr };
}
export const ART_NAMES = Object.keys(ART);
export function paintArt(name) { const [c, g] = cv(); ART[name][0](g, null); return c; }
