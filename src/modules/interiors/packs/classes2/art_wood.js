// Painted foliage for Classroom Eleven. Cutout layers keep straight alpha.
import { rng, TAU, PI, rgba, noiseTile, poly, circle, smoothPath } from './paint.js';

const S = 1024;
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const GREENS = [[58, 88, 36], [72, 102, 40], [48, 76, 38], [88, 110, 46], [64, 96, 50]];

function leaf(g, x, y, a, len, wid, col, kind = 0) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(0, 0);
  if (kind === 1) { // oak lobes
    const n = 14; for (let i = 1; i <= n; i++) { const t = i / n, w = Math.sin(Math.pow(t, 0.8) * PI) * wid * (0.72 + 0.28 * Math.cos(t * PI * 8)); g.lineTo(t * len, -w); }
    for (let i = n; i >= 0; i--) { const t = i / n, w = Math.sin(Math.pow(t, 0.8) * PI) * wid * (0.72 + 0.28 * Math.cos(t * PI * 8)); g.lineTo(t * len, w); }
  } else { g.bezierCurveTo(len * 0.2, -wid * 1.3, len * 0.65, -wid * 1.1, len, 0); g.bezierCurveTo(len * 0.65, wid * 1.1, len * 0.2, wid * 1.3, 0, 0); }
  g.closePath();
  if (len > 30) { const gr = g.createLinearGradient(0, -wid, len, wid); gr.addColorStop(0, rgba(mixc(col, [20, 30, 10], 0.3))); gr.addColorStop(0.6, rgba(col)); gr.addColorStop(1, rgba(mixc(col, [170, 180, 80], 0.25))); g.fillStyle = gr; } else g.fillStyle = rgba(col);
  g.fill();
  g.fillStyle = 'rgba(10,20,5,0.18)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.2, wid * 1.3, len * 0.65, wid * 1.1, len, 0); g.closePath(); g.fill();
  g.strokeStyle = rgba(mixc(col, [190, 200, 120], 0.4), 0.6); g.lineWidth = Math.max(1, len * 0.025); poly(g, [[0, 0], [len * 0.92, 0]]); g.stroke();
  if (len > 40) { g.lineWidth = 1; g.strokeStyle = rgba(mixc(col, [190, 200, 120], 0.3), 0.35); for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { poly(g, [[len * i * 0.15, 0], [len * (i * 0.15 + 0.14), s * wid * 0.7]]); g.stroke(); } }
  g.restore();
}

/** A spray of leaves on branching twigs, rooted at bottom centre of the cell. */
function spray(g, R, cx, cy, size, kind, n, len, pal = GREENS) {
  g.save(); g.beginPath(); g.rect(cx - size / 2, cy - size / 2, size, size); g.clip();
  g.lineCap = 'round';
  const leaves = [];
  const twig = (x, y, a, L, w, depth) => {
    const pts = [[x, y]]; let px = x, py = y, pa = a;
    for (let i = 0; i < 6; i++) { pa += (R() - 0.5) * 0.3; px += Math.cos(pa) * L / 6; py += Math.sin(pa) * L / 6; pts.push([px, py]);
      if (i > 0 || depth) for (const s of [-1, 1]) for (let q = 0; q < 2; q++) if (R() < n) leaves.push([px - Math.cos(pa) * q * L / 12, py - Math.sin(pa) * q * L / 12, pa + s * (0.4 + R() * 0.8), len * (0.75 + R() * 0.5)]);
      if (depth < 2 && i > 0 && i < 5 && R() < 0.75) twig(px, py, pa + (i % 2 ? 1 : -1) * (0.5 + R() * 0.5), L * 0.55, w * 0.6, depth + 1);
    }
    leaves.push([px, py, pa, len]);
    g.strokeStyle = '#3e3024'; g.lineWidth = w; poly(g, pts); g.stroke();
  };
  twig(cx, cy + size * 0.47, -PI / 2, size * 0.72, size * 0.016, 0);
  leaves.sort(() => R() - 0.5);
  leaves.forEach(([x, y, a, l], i) => {
    const ex = x + Math.cos(a) * l - cx, ey = y + Math.sin(a) * l - cy, lim = size * 0.47;
    if (Math.abs(ex) > lim || Math.abs(ey) > lim) { a = Math.atan2(-ey * 0.2 - (y - cy), -(x - cx)) + (R() - 0.5) * 2; if (Math.hypot(x - cx, y - cy) > lim) return; }
    const k = 0.7 + 0.45 * (i / leaves.length);
    leaf(g, x, y, a, l, l * (kind === 1 ? 0.3 : 0.27), R.pick(pal).map((v) => v * k), kind);
  });
  g.restore();
}
function leaves(g) {
  g.clearRect(0, 0, S, S); const R = rng(700);
  spray(g, R, 256, 256, 512, 0, 0.95, 40);
  spray(g, R, 768, 256, 512, 1, 0.9, 48);
  spray(g, R, 256, 768, 512, 0, 1.0, 32, [[76, 106, 42], [90, 116, 48], [66, 96, 42]]);
  // dense clump for distant masses
  g.save(); g.beginPath(); g.rect(512, 512, 512, 512); g.clip();
  for (let i = 0; i < 900; i++) {
    const a = R() * TAU, r = Math.sqrt(R()) * 190 * (0.85 + 0.15 * Math.sin(a * 5)), x = 768 + Math.cos(a) * r, y = 768 + Math.sin(a) * r;
    const k = 0.55 + 0.6 * (i / 900) - (y - 768) / 900, l = 26 + R() * 16;
    leaf(g, x, y, R() * TAU, l, l * 0.28, R.pick(GREENS).map((v) => v * k), 0);
  }
  g.restore();
}

function ferns(g) {
  g.clearRect(0, 0, S, S); const R = rng(701);
  // fern frond, left half, root at bottom
  g.save(); g.beginPath(); g.rect(0, 0, 512, 1024); g.clip(); g.lineCap = 'round';
  const spine = (t) => [256 + Math.sin(t * 2.5) * 14, 1010 - t * 990];
  g.strokeStyle = '#5a6a2c'; g.lineWidth = 7; poly(g, Array.from({ length: 30 }, (_, i) => spine(i / 29))); g.stroke();
  for (let i = 0; i < 30; i++) {
    const t = 0.1 + (i / 30) * 0.88, [x, y] = spine(t), L = 225 * Math.sin(Math.min(1, t * 1.15 + 0.12) * PI) ** 0.8 * (1 - t * 0.35) + 12;
    for (const s of [-1, 1]) {
      const a = (s > 0 ? 0 : PI) - s * (0.25 + t * 0.4), col = mixc([58, 96, 32], [104, 132, 48], t * 0.7 + R() * 0.3);
      const m = Math.max(3, Math.floor(L / 13));
      g.strokeStyle = rgba(col); g.lineWidth = 3; poly(g, [[x, y], [x + Math.cos(a) * L, y + Math.sin(a) * L]]); g.stroke();
      for (let k = 0; k < m; k++) { const u = k / m, px = x + Math.cos(a) * L * u, py = y + Math.sin(a) * L * u, pl = (1 - u * 0.75) * Math.min(24, L * 0.2 + 6);
        g.fillStyle = rgba(mixc(col, [30, 50, 15], R() * 0.25));
        for (const q of [-1, 1]) { const b = a + q * 0.9; g.beginPath(); g.ellipse(px + Math.cos(b) * pl * 0.5, py + Math.sin(b) * pl * 0.5, pl * 0.6, Math.max(2.5, pl * 0.26), b, 0, TAU); g.fill(); } }
    }
  }
  g.restore();
  // grass tuft, top right
  g.save(); g.beginPath(); g.rect(512, 0, 512, 512); g.clip();
  for (let i = 0; i < 150; i++) {
    const x = 768 + (R() - 0.5) * 220, h = 120 + R() * R() * 360 + 60, lean = (x - 768) * 0.9 + (R() - 0.5) * 200, w = 3 + R() * 4;
    const col = mixc([54, 82, 32], [112, 124, 60], R() * 0.8), tx = Math.max(520, Math.min(1016, x + lean)), ty = 508 - h * 0.85, cx = x + lean * 0.15, cy = 508 - h * 0.95;
    const gr = g.createLinearGradient(0, 508, 0, ty); gr.addColorStop(0, rgba(mixc(col, [20, 28, 10], 0.6))); gr.addColorStop(1, rgba(col));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 510); g.quadraticCurveTo(cx - w * 0.5, cy, tx, ty); g.quadraticCurveTo(cx + w * 0.5, cy + w, x + w, 510); g.fill();
  }
  g.restore();
  // hanging ivy strands, bottom right, rooted at top
  g.save(); g.beginPath(); g.rect(512, 512, 512, 512); g.clip();
  for (let i = 0; i < 6; i++) {
    const x0 = 580 + i * 75 + (R() - 0.5) * 30, L = 250 + R() * 230, pts = smoothPath([[x0, 512], [x0 + (R() - 0.5) * 50, 512 + L * 0.35], [x0 + (R() - 0.5) * 60, 512 + L * 0.7], [x0 + (R() - 0.5) * 50, 512 + L]], 8);
    g.strokeStyle = '#3c3424'; g.lineWidth = 3; poly(g, pts); g.stroke();
    pts.forEach((p, k) => { const t = k / pts.length, s = k % 2 ? 1 : -1, l = 34 * (1 - t * 0.55); leaf(g, p[0], p[1], PI / 2 + s * (0.6 + R() * 0.6), l, l * 0.36, mixc([44, 76, 32], [84, 112, 44], R())); });
  }
  g.restore();
}

/** Tileable moss carpet with leaf litter. */
function floor(g) {
  const R = rng(702), n1 = noiseTile(256, 4, 71, 5), n2 = noiseTile(256, 16, 72, 3), n3 = noiseTile(512, 64, 73, 2);
  const im = g.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = ((y >> 2) << 8) + (x >> 2), a = n1[i], b = n2[i], c = n3[((y >> 1) << 9) + (x >> 1)];
    const m = Math.max(0, Math.min(1, (a - 0.3) * 3 + (b - 0.5) * 1.2));
    const moss = mixc([46, 64, 26], [88, 104, 42], Math.max(0, Math.min(1, (b - 0.3) * 1.8)) * (0.6 + c * 0.6));
    const soil = [60, 50, 34];
    const k = 0.65 + 0.7 * c, o = (y * S + x) * 4;
    d[o] = (soil[0] + (moss[0] - soil[0]) * m) * k; d[o + 1] = (soil[1] + (moss[1] - soil[1]) * m) * k; d[o + 2] = (soil[2] + (moss[2] - soil[2]) * m) * k; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const wrap = (x, y, r, fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < S + r) fn(x + ox, y + oy); };
  // moss sprigs
  g.lineCap = 'round';
  for (let b = 0; b < 6; b++) {
    g.strokeStyle = b < 3 ? `rgba(${120 + b * 15},${140 + b * 10},60,0.35)` : 'rgba(20,34,10,0.4)'; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < 2500; i++) { const x = R() * S, y = R() * S; if (n1[((y >> 2) << 8) + (x >> 2)] < 0.42) continue; const a = R() * TAU; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); }
    g.stroke();
  }
  // litter
  for (let i = 0; i < 180; i++) {
    const x = R() * S, y = R() * S, a = n1[((y >> 2) << 8) + (x >> 2)]; if (a > 0.5 && R() < 0.85) continue;
    const col = R.pick([[92, 70, 42], [80, 62, 38], [104, 86, 52], [74, 68, 40]]), an = R() * TAU, l = 16 + R() * 16;
    wrap(x, y, 50, (X, Y) => leaf(g, X, Y, an, l, l * 0.28, col));
  }
  for (let i = 0; i < 40; i++) { const x = R() * S, y = R() * S, an = R() * TAU, l = 40 + R() * 80; g.strokeStyle = 'rgba(60,44,30,0.9)'; g.lineWidth = 3 + R() * 3; wrap(x, y, 130, (X, Y) => { poly(g, [[X, Y], [X + Math.cos(an) * l, Y + Math.sin(an) * l]]); g.stroke(); }); }
  // clover-like ground cover
  for (let i = 0; i < 160; i++) { const x = R() * S, y = R() * S, col = mixc([60, 100, 36], [96, 128, 50], R()); wrap(x, y, 20, (X, Y) => { g.fillStyle = rgba(col, 0.9); for (let k = 0; k < 3; k++) { circle(g, X + Math.cos(k * 2.1) * 6, Y + Math.sin(k * 2.1) * 6, 6); g.fill(); } }); }
}

function rings(g) {
  const R = rng(703), c = 512;
  g.fillStyle = '#4a3a2a'; g.fillRect(0, 0, S, S);
  const ph = [R() * 6, R() * 6, R() * 6];
  const ring = (r) => { g.beginPath(); for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU, k = 1 + 0.04 * Math.sin(a * 3 + ph[0]) + 0.025 * Math.sin(a * 5 + ph[1]) + 0.01 * Math.sin(a * 11 + ph[2] + r * 0.02); const x = c + 14 * (1 - r / 500) + Math.cos(a) * r * k, y = c + Math.sin(a) * r * k; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
  ring(480); g.fillStyle = '#a88a62'; g.fill();
  for (let r = 470; r > 6; r -= 5 + R() * 11) {
    const t = r / 470; ring(r); g.fillStyle = rgba(mixc([128, 92, 58], [176, 146, 104], Math.min(1, t * 1.3)).map((v) => v * (0.92 + R() * 0.14))); g.fill();
    g.strokeStyle = 'rgba(80,52,30,0.55)'; g.lineWidth = 1.5 + R() * 2.5; g.stroke();
  }
  g.strokeStyle = 'rgba(50,32,20,0.8)';
  for (let i = 0; i < 7; i++) { const a = R() * TAU, r0 = 60 + R() * 200, r1 = r0 + 100 + R() * 200; g.lineWidth = 2 + R() * 4; poly(g, Array.from({ length: 8 }, (_, k) => { const r = r0 + ((r1 - r0) * k) / 7, b = a + (R() - 0.5) * 0.03; return [c + Math.cos(b) * r, c + Math.sin(b) * r]; })); g.stroke(); }
  // weathering and moss creeping in from the rim
  const gr = g.createRadialGradient(c, c, 250, c, c, 500); gr.addColorStop(0, 'rgba(60,60,50,0.15)'); gr.addColorStop(1, 'rgba(50,48,36,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) { const a = R() * 2.6 + 0.5, r = 400 + R() * 110 - (Math.sin(a * 4) * 30); g.fillStyle = rgba(mixc([50, 74, 26], [96, 112, 42], R()), 0.8); circle(g, c + Math.cos(a) * r, c + Math.sin(a) * r, 4 + R() * 12); g.fill(); }
}

export const WOOD_ART = { leaves, ferns, floor, rings };
export const WOOD_CUT = new Set(['leaves', 'ferns']);
