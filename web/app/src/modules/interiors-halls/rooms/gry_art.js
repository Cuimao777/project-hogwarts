// Extra woven and paper artwork for the Gryffindor common room.
// Rendered through the shared halls shader with a per-batch bind group, so no extra shader is compiled.
import { rng } from '../../../engine/math.js';
import { HOUSE } from '../art.js';
import { startPaint, takePaint } from '../paintjobs.js';

const S = 1024, TAU = Math.PI * 2;
const cv = (w = S, h = S) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };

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
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const poly = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
function star(g, x, y, r, n = 5, k = 0.45, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
function leaf(g, x, y, len, w, a) { const c = Math.cos(a), s = Math.sin(a), mx = x + c * len * 0.45, my = y + s * len * 0.45; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx - s * w, my + c * w, x + c * len, y + s * len); g.quadraticCurveTo(mx + s * w, my - c * w, x, y); }
function rose(g, x, y, r, n, fill, inner) { g.fillStyle = fill; for (let i = 0; i < n; i++) { leaf(g, x, y, r, r * 0.5, (i / n) * TAU); g.fill(); } if (inner) { g.fillStyle = inner; circ(g, x, y, r * 0.32); g.fill(); } }
let BLOB = null;
function mottle(g, R, n, a, w = S, h = S) {
  if (!BLOB) BLOB = ['20,12,5', '255,235,200'].map((c) => { const [cv2, q] = cv(64, 64), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(1, `rgba(${c},0)`); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); return cv2; });
  for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = 60 + R() * 220, b = BLOB[R() < 0.7 ? 0 : 1]; g.globalAlpha = a * R(); g.drawImage(b, x - r, y - r, r * 2, r * 2); }
  g.globalAlpha = 1;
}

const LIONS = new Map();
function lion(g, cx, cy, size, o = {}) {
  const fill = o.fill || '#c49a48', line = o.line || '#3a1c0e', dark = o.dark || '#94702e', accent = o.accent || '#d8ccb0';
  const key = fill + line + dark + accent;
  let im = LIONS.get(key);
  if (!im) { const [c, q] = cv(800, 800); q.scale(0.7, 0.7); q.translate(70, 70); lionRaw(q, fill, line, dark, accent); LIONS.set(key, (im = c)); }
  g.save(); g.translate(cx, cy); if (o.flip) g.scale(-1, 1); g.scale(size / 1000, size / 1000);
  g.drawImage(im, -610, -610, 800 / 0.7, 800 / 0.7); g.restore();
}
function lionRaw(g, fill, line, dark, accent) {
  const C = {
    g, fill, line, dark, accent,
    part(fn, col = fill, lw = 9) { fn(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = lw; g.stroke(); g.fillStyle = col; g.fill(); },
    stroke(pts, lw = 5, col = line) { path(g, pts, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); },
    limb(pts, col, lw) { C.part(() => limb(g, pts), col, lw); },
    poly(pts, col, lw) { C.part(() => path(g, pts), col, lw); },
    tuft(x, y, a, len, w, col = fill, bend = 0.3) { const c = Math.cos(a), s = Math.sin(a); C.limb([[x, y, w], [x + c * len * 0.5 - s * len * bend * 0.5, y + s * len * 0.5 + c * len * bend * 0.5, w * 0.8], [x + c * len - s * len * bend, y + s * len + c * len * bend, 0]], col, 6); },
  };
  HOUSE.gryffindor.beast(C);
}

// shared grain overlay so each piece gets fibre noise cheaply
let GRAIN = null;
function grain() {
  if (GRAIN) return GRAIN;
  const [c, g] = cv(256, 256), R = rng('grygrain'), im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) { const row = R(); for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4, v = R() * 0.6 + row * 0.4, w = ((x >> 1) + (y >> 1)) & 1; const on = v > 0.5; im.data[i] = im.data[i + 1] = im.data[i + 2] = on ? 255 : 0; im.data[i + 3] = Math.abs(v - 0.5) * 70 + (w ? 14 : 0); } }
  g.putImageData(im, 0, 0); return (GRAIN = c);
}
function weave(g, R, a = 1, fade = 0.16) {
  g.fillStyle = `rgba(120,98,70,${fade})`; g.fillRect(0, 0, S, S);
  g.globalAlpha = a; g.fillStyle = g.createPattern(grain(), 'repeat'); g.fillRect(0, 0, S, S); g.globalAlpha = 1;
  mottle(g, R, 26, 0.24);
}

/** Paint in a virtual W x H space squeezed into the square layer. */
function virt(g, W, H, fn) { g.save(); g.scale(S / W, S / H); fn(); g.restore(); }

function border(g, W, H, b, pal, R) {
  g.strokeStyle = pal.bd; g.lineWidth = b; g.strokeRect(b / 2, b / 2, W - b, H - b);
  g.strokeStyle = pal.gold; g.lineWidth = 7; g.strokeRect(8, 8, W - 16, H - 16); g.strokeRect(b - 6, b - 6, W - 2 * b + 12, H - 2 * b + 12);
  const run = (len, tf) => { g.save(); tf(); const n = Math.round(len / (b * 0.9)); for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * len; g.fillStyle = pal.leaf2; leaf(g, x, 0, b * 0.5, b * 0.16, 0.35); g.fill(); leaf(g, x, 0, b * 0.5, b * 0.16, Math.PI - 0.35); g.fill(); rose(g, x, 0, b * 0.27, 6, i % 2 ? pal.fl1 : pal.fl2, pal.gold); } g.restore(); };
  run(W - 2 * b, () => g.translate(b, b / 2)); run(W - 2 * b, () => g.translate(b, H - b / 2));
  run(H - 2 * b, () => { g.translate(b / 2, b); g.rotate(Math.PI / 2); }); run(H - 2 * b, () => { g.translate(W - b / 2, b); g.rotate(Math.PI / 2); });
  for (const [x, y] of [[b / 2, b / 2], [W - b / 2, b / 2], [b / 2, H - b / 2], [W - b / 2, H - b / 2]]) { g.fillStyle = pal.gold; star(g, x, y, b * 0.36, 8, 0.55); g.fill(); g.fillStyle = pal.bd; circ(g, x, y, b * 0.12); g.fill(); }
}
function mille(g, R, x0, y0, x1, y1, n, pal, s = 1) {
  // batched by colour to keep the number of draw calls low
  const stems = [new Path2D(), new Path2D()], leaves = [new Path2D(), new Path2D()], fl = [new Path2D(), new Path2D(), new Path2D()], mid = new Path2D();
  const lf = (p, x, y, len, w, a) => { const c = Math.cos(a), sn = Math.sin(a), mx = x + c * len * 0.45, my = y + sn * len * 0.45; p.moveTo(x, y); p.quadraticCurveTo(mx - sn * w, my + c * w, x + c * len, y + sn * len); p.quadraticCurveTo(mx + sn * w, my - c * w, x, y); };
  const dot = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
  for (let i = 0; i < n; i++) {
    const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), h = (16 + R() * 16) * s, q = R() < 0.5 ? 0 : 1;
    stems[q].moveTo(x, y + h); stems[q].lineTo(x, y);
    lf(leaves[q], x, y + h * 0.7, 15 * s, 6 * s, -0.5); lf(leaves[q], x, y + h * 0.8, 15 * s, 6 * s, -2.6);
    if (R() < 0.7) { const c = fl[(R() * 3) | 0], r = (5 + R() * 5) * s; for (let j = 0; j < 5; j++) dot(c, x + Math.cos(j * 1.257) * r * 0.6, y + Math.sin(j * 1.257) * r * 0.6, r * 0.5); dot(mid, x, y, r * 0.35); }
  }
  g.lineWidth = 3 * s;
  [pal.leaf, pal.leaf2].forEach((c, i) => { g.strokeStyle = c; g.fillStyle = c; g.stroke(stems[i]); g.fill(leaves[i]); });
  [pal.fl1, pal.fl2, pal.fl3 || pal.gold].forEach((c, i) => { g.fillStyle = c; g.fill(fl[i]); });
  g.fillStyle = pal.gold; g.fill(mid);
}
function tree(g, R, x, y, h, pal, fruit) {
  g.fillStyle = '#4a3424'; limb(g, [[x, y, h * 0.09], [x + 8, y - h * 0.4, h * 0.06], [x - 6, y - h * 0.8, h * 0.035]]); g.fill();
  for (const s of [-1, 1]) { limb(g, [[x, y - h * 0.45, h * 0.03], [x + s * h * 0.15, y - h * 0.62, h * 0.015]]); g.fill(); }
  const cy = y - h * 0.78, rr = h * 0.3;
  for (let i = 0; i < 12; i++) { const a = R() * TAU, r = R() * rr * 0.6; g.fillStyle = i % 2 ? pal.leaf : pal.leaf2; circ(g, x + Math.cos(a) * r, cy + Math.sin(a) * r, rr * (0.35 + R() * 0.2)); g.fill(); }
  for (const [col, cnt] of [['rgba(210,190,130,0.3)', 44], [pal.leaf, 88], ['rgba(20,20,10,0.35)', 88]]) {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < cnt; i++) { const a = R() * TAU, r = Math.sqrt(R()) * rr * 1.05, px = x + Math.cos(a) * r, py = cy + Math.sin(a) * r, b = R() * TAU, c = Math.cos(b), sn = Math.sin(b), mx = px + c * 9, my = py + sn * 9; g.moveTo(px, py); g.quadraticCurveTo(mx - sn * 8, my + c * 8, px + c * 20, py + sn * 20); g.quadraticCurveTo(mx + sn * 8, my - c * 8, px, py); }
    g.fill();
  }
  if (fruit) for (let i = 0; i < 22; i++) { const a = R() * TAU, r = Math.sqrt(R()) * rr * 0.85; g.fillStyle = fruit; circ(g, x + Math.cos(a) * r, cy + Math.sin(a) * r, 9); g.fill(); }
}
function shieldP(g, x, y, w, h) { g.beginPath(); g.moveTo(x - w / 2, y - h / 2); g.lineTo(x + w / 2, y - h / 2); g.lineTo(x + w / 2, y); g.quadraticCurveTo(x + w / 2, y + h * 0.35, x, y + h / 2); g.quadraticCurveTo(x - w / 2, y + h * 0.35, x - w / 2, y); g.closePath(); }
function scrollBand(g, x, y, w, h, text, pal) {
  for (const s of [-1, 1]) { g.fillStyle = '#a89878'; poly(g, [[x + s * w * 0.4, y - h * 0.2], [x + s * w * 0.6, y - h * 0.2], [x + s * w * 0.55, y + h * 0.3], [x + s * w * 0.6, y + h * 0.8], [x + s * w * 0.4, y + h * 0.8]]); g.fill(); }
  g.beginPath(); g.moveTo(x - w / 2, y - h / 2); g.quadraticCurveTo(x, y - h * 0.1, x + w / 2, y - h / 2); g.lineTo(x + w / 2, y + h / 2); g.quadraticCurveTo(x, y + h * 0.9, x - w / 2, y + h / 2); g.closePath();
  g.fillStyle = '#cdbd98'; g.fill(); g.strokeStyle = '#4a3020'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#3a1a10'; g.font = `italic bold ${h * 0.52}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + h * 0.2, w * 0.9);
}
function tower(g, x, y, w, h, wall, roof) {
  g.fillStyle = wall; g.fillRect(x - w / 2, y - h, w, h);
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x + w * 0.1, y - h, w * 0.4, h);
  g.fillStyle = roof; poly(g, [[x - w * 0.62, y - h], [x, y - h - w * 1.5], [x + w * 0.62, y - h]]); g.fill();
  g.fillStyle = '#2a1c14'; for (let i = 0; i < Math.floor(h / 70); i++) g.fillRect(x - 6, y - h + 30 + i * 70, 12, 26);
}
function knight(g, x, y, s, pal, flip) {
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s);
  const F = (pts, c) => { path(g, pts); g.fillStyle = c; g.fill(); g.strokeStyle = '#2a1a10'; g.lineWidth = 4; g.stroke(); };
  const L = (pts, c) => { limb(g, pts); g.strokeStyle = '#2a1a10'; g.lineWidth = 7; g.stroke(); g.fillStyle = c; g.fill(); };
  F([[-30, -330], [-110, -200], [-130, -20, 1], [20, -30]], pal.cloak || '#6a1c16'); // cloak
  L([[-15, -170, 34], [-30, -90, 28], [-40, -10, 22]], '#8a8478'); L([[15, -170, 34], [35, -90, 28], [45, -10, 22]], '#9a9488');
  L([[-20, -320, 26], [-60, -250, 22], [-70, -200, 20]], '#8a8478');
  F([[-45, -340], [45, -340], [40, -230], [55, -130, 1], [-55, -130, 1], [-40, -230]], pal.coat || '#8a2418');
  g.fillStyle = pal.gold; g.fillRect(-44, -240, 88, 12); star(g, 0, -290, 24, 4, 0.4); g.fill();
  // sword raised
  g.fillStyle = '#c8c4b8'; g.strokeStyle = '#2a1a10'; g.lineWidth = 3; poly(g, [[92, -330], [104, -330], [150, -560], [138, -540]]); g.fill(); g.stroke();
  g.fillStyle = pal.gold; g.fillRect(70, -345, 60, 10);
  L([[25, -320, 26], [80, -290, 22], [98, -330, 20]], '#9a9488');
  F([[-28, -350], [-30, -400], [0, -425], [30, -400], [28, -350]], '#a09a8c');
  g.fillStyle = '#1a1410'; g.fillRect(-5, -392, 32, 7);
  L([[0, -420, 16], [-30, -450, 22], [-70, -430, 4]], pal.gold);
  g.restore();
}

const PALS = {
  red: { bg: '#5a1a16', bg2: '#3e1412', bd: '#2e1a16', gold: '#b8924a', leaf: '#3c4a2c', leaf2: '#5c6440', fl1: '#c8b898', fl2: '#a8483a', fl3: '#6a7a90' },
  blue: { bg: '#232c3c', bg2: '#1a2030', bd: '#5a1a16', gold: '#b8924a', leaf: '#34463a', leaf2: '#56664a', fl1: '#c8b8a0', fl2: '#a84a3a', fl3: '#c09a50' },
  green: { bg: '#2c3426', bg2: '#1e261c', bd: '#5e1c16', gold: '#b8924a', leaf: '#4a5a34', leaf2: '#6a7044', fl1: '#cbb898', fl2: '#b04a36', fl3: '#c09a50' },
  ochre: { bg: '#6a4a26', bg2: '#4a3018', bd: '#4a1612', gold: '#c8a45a', leaf: '#3e4a2e', leaf2: '#5e6a40', fl1: '#d0c0a0', fl2: '#9a3024', fl3: '#4a5a78' },
};

// wide armorial tapestry: two lions supporting a shield (aspect 1.5)
function tapArms(g) {
  const R = rng('gArms'), W = 1536, H = 1024, p = PALS.red;
  virt(g, W, H, () => {
    g.fillStyle = p.bg; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(90, 90, W - 180, H - 180); g.clip();
    g.fillStyle = '#3a3a26'; g.beginPath(); g.ellipse(W / 2, 900, 620, 190, 0, 0, TAU); g.fill();
    mille(g, R, 100, 100, W - 100, H - 100, 520, p, 1.2);
    tree(g, R, 230, 860, 620, p, '#b0503a'); tree(g, R, W - 230, 860, 620, p, '#b0503a');
    // tent canopy
    g.fillStyle = '#2a3048'; path(g, [[W / 2 - 260, 800, 1], [W / 2 - 200, 300], [W / 2, 170], [W / 2 + 200, 300], [W / 2 + 260, 800, 1]]); g.fill();
    g.fillStyle = 'rgba(200,160,80,0.5)'; for (let i = 0; i < 60; i++) { const x = W / 2 + (R() - 0.5) * 380, y = 330 + R() * 450; star(g, x, y, 9, 4, 0.4); g.fill(); }
    g.fillStyle = p.gold; path(g, [[W / 2 - 230, 320, 1], [W / 2, 150, 1], [W / 2 + 230, 320, 1]]); g.fill();
    g.fillStyle = '#7a2018'; for (let i = 0; i < 9; i++) { circ(g, W / 2 - 200 + i * 50, 322, 25); g.fill(); }
    lion(g, W / 2 - 330, 560, 470, { flip: true, fill: '#c09a50' }); lion(g, W / 2 + 330, 560, 470, { fill: '#c09a50' });
    shieldP(g, W / 2, 540, 280, 340); g.fillStyle = '#7a1c14'; g.fill(); g.strokeStyle = p.gold; g.lineWidth = 16; g.stroke();
    g.save(); shieldP(g, W / 2, 540, 280, 340); g.clip(); g.fillStyle = p.gold; g.fillRect(W / 2 - 150, 470, 300, 50); g.fillRect(W / 2 - 25, 360, 50, 360); g.restore();
    for (const [dx, dy] of [[-75, -115], [75, -115], [-65, 40], [65, 40]]) { g.fillStyle = '#d8c8a0'; star(g, W / 2 + dx, 540 + dy, 26, 5); g.fill(); }
    scrollBand(g, W / 2, 830, 620, 70, 'Fortuna Audaces Iuvat', p);
    g.restore();
    border(g, W, H, 90, p, R);
  });
  weave(g, R);
}
// knight and castle (aspect 1.5)
function tapKnight(g) {
  const R = rng('gKnight'), W = 1536, H = 1024, p = PALS.blue;
  virt(g, W, H, () => {
    g.fillStyle = p.bg; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(90, 90, W - 180, H - 180); g.clip();
    for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(210,180,110,0.6)'; star(g, 100 + R() * 1336, 100 + R() * 380, 5 + R() * 9, 4, 0.35); g.fill(); }
    g.fillStyle = '#c8b080'; circ(g, 330, 230, 55); g.fill(); g.fillStyle = p.bg; circ(g, 355, 215, 48); g.fill();
    g.fillStyle = '#3a3e3a'; g.beginPath(); g.moveTo(700, 700); g.quadraticCurveTo(1050, 330, 1500, 560); g.lineTo(1500, 1000); g.lineTo(700, 1000); g.fill();
    [[960, 520, 70, 200], [1060, 480, 90, 280], [1170, 480, 70, 330], [1260, 510, 80, 220], [1350, 560, 60, 160]].forEach(([x, y, w, h]) => tower(g, x, y, w, h, '#a89878', '#6a2a20'));
    g.fillStyle = '#98886a'; g.fillRect(930, 400, 450, 140); for (let i = 0; i < 15; i++) g.fillRect(930 + i * 31, 385, 18, 16);
    g.fillStyle = '#2a1c14'; g.beginPath(); g.arc(1150, 540, 40, Math.PI, 0); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? p.leaf : '#46563c'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 48) g.lineTo(x, 560 + i * 100 + Math.sin(x * 0.006 + i * 2) * 45); g.lineTo(W, H); g.fill(); }
    g.strokeStyle = '#8a7a5a'; g.lineWidth = 40; path(g, [[1150, 540], [1050, 680], [800, 760], [700, 1000]], false); g.stroke();
    mille(g, R, 100, 600, W - 100, H - 90, 380, p, 1.2);
    tree(g, R, 210, 880, 560, p, '#c0a050');
    knight(g, 520, 880, 1.05, { ...p, coat: '#8a2418', cloak: '#a07a34' });
    lion(g, 1000, 760, 330, { fill: '#c09a50' });
    g.restore();
    border(g, W, H, 90, p, R);
  });
  weave(g, R);
}
// verdure with a great lion (aspect 1)
function tapWood(g) {
  const R = rng('gWood'), W = 1024, H = 1024, p = PALS.green;
  g.fillStyle = p.bg; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(85, 85, W - 170, H - 170); g.clip();
  g.fillStyle = '#5a5a44'; g.fillRect(0, 0, W, 420);
  for (let i = 0; i < 6; i++) tree(g, R, 150 + i * 150, 560 + (i % 2) * 40, 420 + R() * 80, { ...p, leaf: '#2e3c28', leaf2: '#3e4c30' });
  for (let i = 0; i < 3; i++) { g.fillStyle = i % 2 ? '#3a4a2c' : '#44522e'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 48) g.lineTo(x, 540 + i * 130 + Math.sin(x * 0.01 + i) * 30); g.lineTo(W, H); g.fill(); }
  mille(g, R, 90, 560, W - 90, H - 90, 300, p, 1.2);
  // fence
  g.fillStyle = '#8a6a44'; g.fillRect(90, 600, 850, 10); g.fillRect(90, 640, 850, 10); for (let x = 100; x < 940; x += 46) g.fillRect(x, 580, 10, 90);
  lion(g, 512, 610, 560, { fill: '#c4a058' });
  tree(g, R, 170, 960, 700, p, '#b04a36'); tree(g, R, 870, 960, 640, p, '#c8a050');
  g.restore();
  border(g, W, H, 85, p, R);
  weave(g, R);
}
// tall hanging: tree of life with heraldry (aspect 0.7)
function tapTree(g) {
  const R = rng('gTree'), W = 720, H = 1024, p = PALS.ochre;
  virt(g, W, H, () => {
    g.fillStyle = '#4a1814'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(70, 70, W - 140, H - 140); g.clip();
    mille(g, R, 70, 70, W - 70, H - 70, 260, p, 1.1);
    g.fillStyle = '#6a4c30'; limb(g, [[360, 960, 60], [350, 700, 40], [370, 450, 30], [360, 200, 14]]); g.fill();
    const cols = [['#7a1c14', p.gold], ['#2a3450', '#c8b898'], ['#b8924a', '#7a1c14'], ['#34463a', p.gold]];
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1, y = 760 - i * 95, x = 360 + s * 150;
      g.fillStyle = '#6a4c30'; limb(g, [[360, y + 90, 20], [360 + s * 80, y + 70, 14], [x, y + 20, 8]]); g.fill();
      g.fillStyle = p.leaf2; for (let j = 0; j < 9; j++) { leaf(g, x, y, 95, 26, (j / 9) * TAU); g.fill(); }
      const [a, b] = cols[i % 4]; shieldP(g, x, y, 100, 120); g.fillStyle = a; g.fill(); g.strokeStyle = p.gold; g.lineWidth = 7; g.stroke();
      g.fillStyle = b; if (i % 3 === 0) { star(g, x, y - 8, 30, 5); g.fill(); } else if (i % 3 === 1) { poly(g, [[x - 45, y + 15], [x, y - 30], [x + 45, y + 15], [x + 45, y + 35], [x, y - 10], [x - 45, y + 35]]); g.fill(); } else { g.fillRect(x - 8, y - 55, 16, 100); g.fillRect(x - 45, y - 20, 90, 16); }
    }
    rose(g, 360, 170, 60, 10, p.gold, '#7a1c14');
    g.restore();
    border(g, W, H, 70, p, R);
  });
  weave(g, R);
}
// house banner 1:2 with lion and lettering
function banner(g) {
  const R = rng('gBan'), W = 512, H = 1024;
  for (const [c, k] of [[g, 0]]) virt(c, W, H, () => {
    const gold = k ? '#fff' : '#c89a40';
    if (!k) { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#561210'); gr.addColorStop(0.4, '#721a14'); gr.addColorStop(1, '#561210'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = 2; c.beginPath(); for (let i = -H; i < W + H; i += 64) { c.moveTo(i, 0); c.lineTo(i + H, H); c.moveTo(i, 0); c.lineTo(i - H, H); } c.stroke(); }
    c.fillStyle = gold; c.fillRect(22, 0, 14, H); c.fillRect(W - 36, 0, 14, H); c.fillRect(48, 0, 4, H); c.fillRect(W - 52, 0, 4, H); c.fillRect(22, 30, W - 44, 12);
    for (let i = -1; i <= 1; i++) { star(c, W / 2 + i * 110, 110 + Math.abs(i) * 20, i ? 22 : 34, 5); c.fill(); }
    c.strokeStyle = gold; c.lineWidth = 8; circ(c, W / 2, 400, 195); c.stroke(); c.lineWidth = 3; circ(c, W / 2, 400, 180); c.stroke();
    lion(c, W / 2, 400, 360, k ? { fill: '#fff', dark: '#bbb', line: '#000', accent: '#444' } : { fill: '#d0a040', dark: '#a87a28' });
    c.fillStyle = gold; c.font = 'bold 62px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('GRYFFINDOR', W / 2, 670, 390);
    c.lineWidth = 16; for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(110, 790 + i * 50); c.lineTo(W / 2, 730 + i * 50); c.lineTo(W - 110, 790 + i * 50); c.stroke(); }
  });
  weave(g, R, 0.6, 0.06);
}
// overmantel: great lion in a cartouche (aspect 1.25)
function mantle(g) {
  const R = rng('gMantle'), W = 1280, H = 1024;
  for (const [c, k] of [[g, 0]]) virt(c, W, H, () => {
    const gold = k ? '#fff' : '#c49640';
    if (!k) { const gr = c.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 700); gr.addColorStop(0, '#7a1a14'); gr.addColorStop(1, '#3e0c0c'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(210,160,70,0.28)'; for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) { star(c, x * 90 + (y % 2) * 45, y * 90, 16, 4, 0.35, 0); c.fill(); } }
    c.strokeStyle = gold; c.lineWidth = 22; c.strokeRect(40, 40, W - 80, H - 80); c.lineWidth = 6; c.strokeRect(78, 78, W - 156, H - 156);
    c.fillStyle = gold; for (const [x, y] of [[150, 150], [W - 150, 150], [150, H - 150], [W - 150, H - 150]]) { star(c, x, y, 50, 8, 0.45); c.fill(); }
    // laurel
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const a = Math.PI / 2 + s * (0.25 + i * 0.165), x = W / 2 + Math.cos(a) * 400, y = H / 2 + Math.sin(a) * 400; c.fillStyle = k ? '#999' : i % 2 ? '#a8843a' : '#8a6a2e'; leaf(c, x, y, 80, 24, a + s * 1.2); c.fill(); leaf(c, x, y, 70, 20, a + s * 2.0); c.fill(); }
    lion(c, W / 2, H / 2, 760, k ? { fill: '#fff', dark: '#bbb', line: '#000', accent: '#444' } : { fill: '#d4a444', dark: '#a87a28' });
  });
  weave(g, R, 0.6, 0.08);
}

function scribble(g, R, x0, y0, x1, y1, lh, col = 'rgba(40,26,16,0.8)') {
  g.strokeStyle = col; g.lineWidth = Math.max(1.2, lh * 0.13); g.lineCap = 'round'; g.beginPath();
  for (let y = y0 + lh; y < y1; y += lh) { let x = x0; const end = R() < 0.2 ? x0 + (x1 - x0) * (0.3 + R() * 0.5) : x1; while (x < end - 8) { const w = Math.min(end - x, lh * (1 + R() * 2.5)); g.moveTo(x, y); for (let t = 6; t < w; t += 6) g.lineTo(x + t, y - (R() * lh * 0.45)); x += w + lh * 0.5; } }
  g.stroke();
}
// notice board 1.5:1
function notices(g) {
  const R = rng('gNot'), W = 1536, H = 1024;
  virt(g, W, H, () => {
    g.fillStyle = '#5a4030'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#3e2a20'; g.beginPath(); for (let i = 0; i < 900; i++) g.rect(R() * W, R() * H, 3, 3); g.fill();
    const items = [
      ['QUIDDITCH', 'TRYOUTS', '#d8c49a', '#8a1a14', 'hoops'], ['Hogsmeade', 'Weekend', '#d6c8a8', '#2a1a10'], ['LOST', 'Trevor the toad', '#cfc0a0', '#2a3a1a', 'toad'],
      ['NOTICE', 'from the Head', '#e0d4b8', '#5a1a4a', 'seal'], ['D.A.', 'meets tonight', '#cdbb94', '#7a1a14'], ['For Sale', 'Used cauldron', '#c8b890', '#1a2a4a'],
      ['GO GO', 'GRYFFINDOR!', '#8a2018', '#e0b050', 'poster'], ['Prefects', 'Rota', '#d8ccb0', '#2a1a10', 'grid'], ['O.W.L.', 'Revision', '#d0c4a4', '#1a2a4a'],
      ['Frog Choir', 'Auditions', '#c4c4a8', '#2a4a2a'], ['Weasleys\'', 'Wizard Wheezes', '#c88a40', '#5a1a5a', 'burst'], ['Forbidden', 'Forest: OUT OF BOUNDS', '#d8c8a8', '#8a1a14', 'seal'],
      ['Lost', 'one left glove', '#d0b8a0', '#2a1a10'], ['Exploding', 'Snap Club', '#d8c8a0', '#8a3a14', 'burst'], ['Chess', 'Tournament', '#d4c8ac', '#2a1a10', 'grid'], ['Butterbeer', 'this Saturday', '#d8c090', '#6a3a10'],
    ];
    const sheet = (x, y, w, h, it, rot) => {
      const [t1, t2, bg, fg, kind] = it;
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-w / 2 + 7, -h / 2 + 9, w, h);
      g.fillStyle = bg; g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = 'rgba(90,60,30,0.35)'; g.lineWidth = 6; g.strokeRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `bold ${Math.round(w * 0.17 / 4) * 4}px Georgia, serif`; g.fillText(t1, 0, -h / 2 + w * 0.24, w - 24);
      g.font = `italic bold ${Math.round(w * 0.1 / 4) * 4}px Georgia, serif`; g.fillText(t2, 0, -h / 2 + w * 0.38, w - 24);
      let y0 = -h / 2 + w * 0.44;
      if (kind === 'hoops') { g.strokeStyle = fg; g.lineWidth = 6; for (let i = -1; i <= 1; i++) { const yy = y0 + 50 + Math.abs(i) * 25; circ(g, i * 60, yy, 24); g.stroke(); g.beginPath(); g.moveTo(i * 60, yy + 24); g.lineTo(i * 60, y0 + 150); g.stroke(); } y0 += 160; }
      else if (kind === 'poster') { lion(g, 0, y0 + 110, 230, { fill: '#e0b050' }); y0 += 230; }
      else if (kind === 'toad') { g.fillStyle = '#5a6a3a'; g.beginPath(); g.ellipse(0, y0 + 50, 50, 32, 0, 0, TAU); g.fill(); circ(g, -22, y0 + 22, 12); g.fill(); circ(g, 22, y0 + 22, 12); g.fill(); y0 += 95; }
      else if (kind === 'burst') { g.fillStyle = fg; g.globalAlpha = 0.7; star(g, 0, y0 + 55, 55, 10, 0.55); g.fill(); g.globalAlpha = 1; y0 += 115; }
      else if (kind === 'grid') { g.strokeStyle = fg; g.lineWidth = 2; for (let i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(-w / 2 + 20, y0 + i * 26); g.lineTo(w / 2 - 20, y0 + i * 26); g.stroke(); } for (let i = 0; i <= 4; i++) { const xx = -w / 2 + 20 + (i * (w - 40)) / 4; g.beginPath(); g.moveTo(xx, y0); g.lineTo(xx, y0 + 156); g.stroke(); } y0 += 165; }
      scribble(g, R, -w / 2 + 22, y0, w / 2 - 22, h / 2 - (kind === 'seal' ? 60 : 16), 17, kind === 'poster' ? 'rgba(230,190,100,0.8)' : undefined);
      if (kind === 'seal') { g.fillStyle = '#8a1a14'; circ(g, w / 4, h / 2 - 36, 22); g.fill(); }
      g.fillStyle = R.pick(['#a02018', '#c09030', '#2a4a8a']); circ(g, 0, -h / 2 + 12, 8); g.fill();
      g.restore();
    };
    for (let i = 0; i < 14; i++) sheet(120 + ((i * 0.618) % 1) * 1300, 120 + ((i * 0.382 + 0.1) % 1) * 780, 190, 230, items[(i * 5 + 1) % 16 === 6 || (i * 5 + 1) % 16 === 0 ? 4 : (i * 5 + 1) % 16], (R() - 0.5) * 0.5);
    const big = [[230, 290, 330, 420, 0], [1300, 300, 320, 420, 6]];
    let n = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
      const x = 150 + c * 247 + (R() - 0.5) * 50, y = 190 + r * 320 + (R() - 0.5) * 50;
      if (big.some(([bx, by]) => Math.abs(bx - x) < 200 && Math.abs(by - y) < 230)) continue;
      let it = items[(n++ * 7 + 1) % 16]; if (it[4] === 'poster' || it[4] === 'hoops') it = items[3];
      const w = 190 + R() * 60; sheet(x, y, w, w * (1.15 + R() * 0.3), it, (R() - 0.5) * 0.25);
    }
    for (const [x, y, w, h, i] of big) sheet(x, y, w, h, items[i], (R() - 0.5) * 0.1);
  });
  mottle(g, R, 14, 0.15);
}
// atlas of signs and small pictures
export const ATLAS = {
  dorms: [0, 0, 1024, 200], tactics: [0, 200, 640, 420], poster: [640, 200, 384, 512], news: [0, 620, 320, 404],
  motto: [320, 620, 320, 404], plaque: [640, 712, 384, 312],
};
export const atlasUV = (n) => { const [x, y, w, h] = ATLAS[n]; return [(x + 3) / S, 1 - (y + h - 3) / S, (x + w - 3) / S, 1 - (y + 3) / S]; };
function atlas(g) {
  const R = rng('gAtlas');
  g.fillStyle = '#3a2618'; g.fillRect(0, 0, S, S);
  const cell = (n, fn) => { const [x, y, w, h] = ATLAS[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const txt = (t, x, y, px, col, mw, st = 'bold') => { g.fillStyle = col; g.font = `${st} ${px}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, mw); };
  cell('dorms', (w, h) => { g.fillStyle = '#4a1410'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c09a48'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); txt('Dormitories', w / 2, h / 2 + 4, 104, '#d0a850', w - 260, 'italic bold'); g.fillStyle = '#c09a48'; for (const x of [80, w - 80]) { star(g, x, h / 2, 34, 4, 0.4); g.fill(); } });
  cell('tactics', (w, h) => {
    g.fillStyle = '#23282a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(230,225,210,0.75)'; g.fillStyle = 'rgba(230,225,210,0.8)'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(w / 2, h / 2 + 20, 270, 150, 0, 0, TAU); g.stroke(); circ(g, w / 2, h / 2 + 20, 30); g.stroke();
    for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { circ(g, w / 2 + s * 220, h / 2 + 20 + i * 40, 10); g.stroke(); }
    txt('Beat Slytherin!', w / 2, 40, 40, 'rgba(230,225,210,0.85)', 500, 'italic');
    for (let i = 0; i < 7; i++) { const x = 160 + R() * 320, y = 140 + R() * 180; g.strokeStyle = i % 2 ? 'rgba(220,120,100,0.85)' : 'rgba(230,225,210,0.8)'; circ(g, x, y, 11); g.stroke(); g.setLineDash([10, 8]); g.beginPath(); g.moveTo(x, y); const ex = x + 60 + R() * 60, ey = y + (R() - 0.5) * 100; g.quadraticCurveTo(x + 40, y - 50, ex, ey); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(ex - 14, ey - 10); g.lineTo(ex, ey); g.lineTo(ex - 14, ey + 10); g.stroke(); }
  });
  cell('poster', (w, h) => { g.fillStyle = '#7a1c14'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(220,170,70,0.25)'; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; poly(g, [[w / 2, 250], [w / 2 + Math.cos(a) * 500, 250 + Math.sin(a) * 500], [w / 2 + Math.cos(a + 0.2) * 500, 250 + Math.sin(a + 0.2) * 500]]); g.fill(); } g.strokeStyle = '#d0a040'; g.lineWidth = 10; g.strokeRect(16, 16, w - 32, h - 32); txt('GRYFFINDOR', w / 2, 70, 54, '#e0b450', w - 60); lion(g, w / 2, 260, 300, { fill: '#e0b450' }); txt('QUIDDITCH CUP', w / 2, 450, 40, '#e0b450', w - 60); });
  cell('news', (w, h) => { g.fillStyle = '#cfc4aa'; g.fillRect(0, 0, w, h); txt('The Daily Prophet', w / 2, 40, 36, '#1e1812', w - 30, 'italic bold'); g.fillStyle = '#1e1812'; g.fillRect(15, 66, w - 30, 3); txt('STRANGE SIGHTINGS', w / 2, 92, 24, '#1e1812', w - 40); g.fillStyle = '#6a645a'; g.fillRect(20, 115, 140, 130); g.fillStyle = '#3a3630'; circ(g, 90, 165, 26); g.fill(); g.fillRect(55, 195, 70, 50); scribble(g, R, 172, 110, w - 18, 250, 11); scribble(g, R, 20, 255, 150, h - 15, 11); scribble(g, R, 170, 255, w - 18, h - 15, 11); });
  cell('motto', (w, h) => { g.fillStyle = '#c8b48c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6a2a1a'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28); txt('Where dwell', w / 2, 70, 38, '#7a1a14', w - 50, 'italic bold'); txt('the brave', w / 2, 115, 38, '#7a1a14', w - 50, 'italic bold'); txt('at heart', w / 2, 160, 38, '#7a1a14', w - 50, 'italic bold'); lion(g, w / 2, 280, 190, { fill: '#a8802e' }); });
  cell('plaque', (w, h) => { g.fillStyle = '#2e1e14'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b08a40'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); txt('Captains of', w / 2, 50, 34, '#c8a050', w - 50, 'italic bold'); txt('Quidditch', w / 2, 90, 40, '#c8a050', w - 50); ['J. Potter', 'C. Weasley', 'O. Wood', 'A. Johnson', 'H. Potter'].forEach((n, i) => txt(n, w / 2, 140 + i * 32, 24, '#b89a60', w - 60, 'italic')); });
  mottle(g, R, 10, 0.15);
}
// kilim-style rug 1:1.4
function kilim(g) {
  const R = rng('gKilim'), W = 768, H = 1024, c = ['#68221a', '#9a7440', '#2e2a2e', '#a89878', '#6e4228', '#44504c'];
  virt(g, W, H, () => {
    g.fillStyle = c[2]; g.fillRect(0, 0, W, H);
    g.fillStyle = c[1]; g.fillRect(20, 20, W - 40, H - 40); g.fillStyle = c[0]; g.fillRect(30, 30, W - 60, H - 60);
    for (let y = 50; y < H - 40; y += 40) for (const x of [52, W - 52]) { g.fillStyle = c[3]; poly(g, [[x, y - 14], [x + 14, y], [x, y + 14], [x - 14, y]]); g.fill(); }
    for (let x = 92; x < W - 80; x += 40) for (const y of [52, H - 52]) { g.fillStyle = c[3]; poly(g, [[x, y - 14], [x + 14, y], [x, y + 14], [x - 14, y]]); g.fill(); }
    g.fillStyle = c[2]; g.fillRect(76, 76, W - 152, H - 152); g.fillStyle = c[4]; g.fillRect(86, 86, W - 172, H - 172);
    const dia = (x, y, rx, ry, col) => { g.fillStyle = col; const n = 8; g.beginPath(); for (let q = 0; q < 4; q++) for (let i = 0; i < n; i++) { const t = i / n, t2 = (i + 1) / n; const P = (u) => [[u, 1 - u], [1 - u, -u], [-u, u - 1], [u - 1, u]][q]; const a = P(t), b = P(t2); g.lineTo(x + a[0] * rx, y + a[1] * ry); g.lineTo(x + b[0] * rx, y + a[1] * ry); } g.closePath(); g.fill(); };
    for (let i = 0; i < 3; i++) { const y = 240 + i * 272; dia(W / 2, y, 270, 150, c[0]); dia(W / 2, y, 210, 116, c[1]); dia(W / 2, y, 160, 88, c[5]); dia(W / 2, y, 100, 56, c[3]); dia(W / 2, y, 50, 28, c[0]); for (const s of [-1, 1]) { dia(W / 2 + s * 250, y + 136, 40, 40, c[1]); dia(W / 2 + s * 250, y + 136, 20, 20, c[2]); } }
    for (let y = 0; y < H; y += 6) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,230,200'},${R() * 0.06})`; g.fillRect(0, y, W, 5 + R() * 20); }
  });
  weave(g, R, 1, 0.12);
}

// round Persian carpet with a lobed medallion
function roundel(g) {
  const R = rng('gRound'), c = 512, red = '#5a1e18', red2 = '#481814', navy = '#2c2c36', gold = '#9a7c4c', cream = '#9c8c70', rust = '#74402a', teal = '#46504c';
  g.fillStyle = red2; g.fillRect(0, 0, S, S);
  const disc = (r, col) => { g.fillStyle = col; circ(g, c, c, r); g.fill(); };
  const ringS = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; circ(g, c, c, r); g.stroke(); };
  const around = (n, r, fn, off = 0) => { for (let i = 0; i < n; i++) { const a = ((i + off) / n) * TAU; g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(a + Math.PI / 2); fn(i); g.restore(); } };
  const lobed = (r, n, amp, col) => { g.beginPath(); for (let i = 0; i <= 240; i++) { const a = (i / 240) * TAU, rr = r * (1 + amp * Math.cos(a * n) + amp * 0.4 * Math.cos(a * n * 2)); g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.closePath(); g.fillStyle = col; g.fill(); };
  disc(508, navy); ringS(500, 5, gold); ringS(486, 16, rust);
  around(110, 486, () => { g.fillStyle = cream; poly(g, [[0, -5], [5, 0], [0, 5], [-5, 0]]); g.fill(); });
  ringS(475, 4, gold);
  g.strokeStyle = teal; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 480; i++) { const a = (i / 480) * TAU, r = 446 + Math.sin(a * 32) * 13; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.stroke();
  around(64, 446, (i) => { rose(g, 0, i % 2 ? -7 : 7, 12, 6, i % 2 ? rust : cream, gold); }, 0.5);
  ringS(417, 4, gold); ringS(407, 12, rust);
  around(140, 407, () => { g.fillStyle = cream; circ(g, 0, 0, 3); g.fill(); });
  disc(400, red);
  // fine field of blossoms and tendrils
  g.strokeStyle = 'rgba(160,120,70,0.35)'; g.lineWidth = 2;
  for (let k = 0; k < 11; k++) { const r = 150 + k * 23; g.beginPath(); for (let i = 0; i <= 240; i++) { const a = (i / 240) * TAU, rr = r + Math.sin(a * 24 + k) * 6; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.stroke(); }
  for (let k = 0; k < 11; k++) { const r = 150 + k * 23, n = Math.round((r * TAU) / 24); around(n, r, (i) => { const q = (i + k) % 4; g.fillStyle = q === 0 ? gold : q === 1 ? teal : q === 2 ? rust : '#7a5a48'; star(g, 0, 0, 7, 6, 0.5, 0); g.fill(); g.fillStyle = red2; circ(g, 0, 0, 2); g.fill(); }, (k % 2) * 0.5); }
  around(24, 400, () => { g.fillStyle = gold; g.beginPath(); g.arc(0, 0, 34, 0, Math.PI); g.fill(); g.fillStyle = navy; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI); g.fill(); rose(g, 0, 12, 10, 5, rust, cream); });
  around(8, 185, () => { g.fillStyle = gold; poly(g, [[0, -34], [14, 0], [0, 26], [-14, 0]]); g.fill(); g.fillStyle = navy; poly(g, [[0, -26], [9, 0], [0, 18], [-9, 0]]); g.fill(); });
  lobed(165, 16, 0.06, gold); lobed(159, 16, 0.06, navy); lobed(118, 8, 0.1, cream); lobed(112, 8, 0.1, rust);
  around(32, 140, (i) => { g.fillStyle = i % 2 ? cream : gold; leaf(g, 0, 8, 16, 6, -Math.PI / 2); g.fill(); });
  around(16, 88, (i) => rose(g, 0, 0, 11, 6, i % 2 ? cream : navy, gold));
  lobed(62, 8, 0.12, gold); lobed(56, 8, 0.12, red2);
  g.fillStyle = gold; star(g, c, c, 40, 12, 0.6); g.fill(); disc(16, teal); disc(6, cream);
  for (let y = 0; y < S; y += 6) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,230,200'},${R() * 0.06})`; g.fillRect(0, y, S, 6 + R() * 24); }
  weave(g, R, 1, 0.16);
}

// name: [painter, kind, aspect w/h, fallback, opts]
export const GART = {
  arms: [tapArms, 0, 1.5, 'art_tap_red', { size: 4 }],
  knight: [tapKnight, 0, 1.5, 'art_tap_red', { size: 4 }],
  wood: [tapWood, 0, 1, 'art_tap_red', { size: 3 }],
  tree: [tapTree, 0, 0.7, 'art_crest_gryffindor', { size: 3 }],
  banner: [banner, 0, 0.5, 'art_banner_gryffindor', { size: 2, metal: 0.45, trans: 0.2 }],
  mantle: [mantle, 0, 1.25, 'art_crest_gryffindor', { size: 2.5, metal: 0.5, self: 0.04 }],
  notices: [notices, 2, 1.5, 'art_notices', { size: 2, tint: [0.72, 0.7, 0.68] }],
  atlas: [atlas, 2, 1, 'art_manuscript', { size: 1.5, tint: [0.8, 0.8, 0.8] }],
  kilim: [kilim, 3, 0.75, 'art_rug_warm', { size: 3 }],
  roundel: [roundel, 3, 1, 'art_rug_round_red', { size: 5 }],
};
export function paintGry(name) { const [c, g] = cv(); GART[name][0](g); return c; }

let LUT = null, CTX = null;
/** Paint one layer and encode it for the shared shader (gamma 2, alpha = metal mask). */
export function bakeGry(name) {
  if (!LUT) { LUT = new Uint8Array(256); for (let i = 0; i < 256; i++) { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); LUT[i] = Math.round(Math.sqrt(l) * 255); } }
  const g = CTX || (CTX = cv()[1]);
  const [fn, , , , o] = GART[name];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.save(); fn(g); g.restore();
  const d = g.getImageData(0, 0, S, S).data, metal = !!o.metal, L = LUT;
  for (let p = 0; p < d.length; p += 4) {
    const r = d[p], gr = d[p + 1];
    d[p + 3] = metal ? (gr > 70 ? Math.min(255, (gr - 70) * 6) : 0) : 0;
    d[p] = L[r]; d[p + 1] = L[gr]; d[p + 2] = L[d[p + 2]];
  }
  return d;
}

const job = () => ['gry', import.meta.url, 'bakeGry', bakeGry, Object.keys(GART).map((n) => [n]), { split: 2 }];
/** Start painting early so it overlaps with the rest of start-up. */
export function prewarmGryArt() {
  if (typeof window === 'undefined' || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
  startPaint(...job());
}

/**
 * Build the texture array and materials. Painting runs in background workers; await `ready` when the
 * result is needed immediately. Returns { mat(name), live, bindGroup, ready }.
 */
export function createGryArt(W) {
  const ctx = W.ctx, sh = W.mats.shader;
  const fallback = { live: false, mat: (n) => GART[n][3], bindGroup: null, ready: Promise.resolve() };
  if (!ctx.gpu || !sh?.makeBindGroup || typeof OffscreenCanvas === 'undefined' || ctx.params?.get('grynoart')) return fallback;
  try {
    const names = Object.keys(GART);
    const fill = async (w) => { (await takePaint(...job())).forEach((d, i) => w.put(i, d)); CTX = GRAIN = BLOB = null; LIONS.clear(); };
    const arr = W.mats.store.create('halls.gry.art', S, names.length, { refill: fill });
    names.forEach((name, i) => {
      const [, kind, , , o] = GART[name], id = 'gry_art_' + name;
      if (!W.mats.ids.has(id)) W.mats.variant(id, 'art_tap_red', {
        color: o.tint || [1, 1, 1], roughness: [0.88, 0.45, 0.85, 0.95][kind], bump: [0.6, 0.25, 0.3, 0.8][kind], specular: 0.3,
        sheen: kind === 0 ? 0.4 : kind === 3 ? 0.3 : 0, translucency: o.trans ?? 0, params: [i, 1 / (o.size || 2), 3, kind], params2: [o.metal ?? 0, 0, 0, o.self ?? 0],
      });
    });
    const ready = fill(arr).then(() => { arr.finish(); }).catch((e) => console.warn('[halls] gry art failed', e));
    return { live: true, mat: (nm) => 'gry_art_' + nm, bindGroup: arr.bind(sh), ready };
  } catch (e) { console.warn('[halls] gry art failed', e); return fallback; }
}
