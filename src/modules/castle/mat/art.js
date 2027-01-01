// Canvas-painted artwork: stained glass, clock dial, heraldic banners.
import { rng } from '../../../engine/math.js';

export const ART = { glassA: 0, glassB: 1, glassRose: 2, glassC: 3, clock: 4, gryff: 5, slyth: 6, raven: 7, huff: 8, school: 9, pennant: 10 };
const N = 1024;
const JEWEL = { ruby: '#b3121c', blue: '#1638a8', cobalt: '#2a55c8', gold: '#e0a020', amber: '#d06a10', green: '#1c7a3a', teal: '#1a7a80', violet: '#5a2a8a', pale: '#c8c0a0', white: '#e8dcc0' };

function canvas() { const c = new OffscreenCanvas(N, N); return [c, c.getContext('2d', { willReadFrequently: true })]; }

// Stained glass is painted twice: colour, and a lead mask kept in alpha (1 = glass).
function glassPanel(seed, scheme) {
  const R = rng(seed);
  const [c, g] = canvas(), [mc, m] = canvas();
  m.fillStyle = '#fff'; m.fillRect(0, 0, N, N); m.strokeStyle = '#000'; m.fillStyle = '#000';
  const both = (fn, col, lw = 7) => { g.beginPath(); fn(g); g.fillStyle = col; g.fill(); m.beginPath(); fn(m); m.lineWidth = lw; m.stroke(); };
  const line = (fn, lw = 6) => { m.beginPath(); fn(m); m.lineWidth = lw; m.stroke(); };
  // grisaille mottling
  const medallion = (cx, cy, r, idx) => {
    both((k) => k.arc(cx, cy, r, 0, 7), scheme.ring, 10);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; line((k) => { k.moveTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84); k.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }, 5); }
    both((k) => k.arc(cx, cy, r * 0.84, 0, 7), idx % 2 ? scheme.field2 : scheme.field, 8);
    // radiating ground
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; line((k) => { k.moveTo(cx, cy); k.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84); }, 3); }
    const motif = (idx + scheme.motif) % 4;
    if (motif === 0) { // star
      both((k) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? r * 0.28 : r * 0.7; k.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } k.closePath(); }, JEWEL.gold, 7);
      both((k) => k.arc(cx, cy, r * 0.16, 0, 7), JEWEL.white, 5);
    } else if (motif === 1) { // robed figure with halo
      both((k) => k.arc(cx, cy - r * 0.42, r * 0.24, 0, 7), JEWEL.gold, 6);
      both((k) => { k.moveTo(cx - r * 0.16, cy - r * 0.22); k.lineTo(cx + r * 0.16, cy - r * 0.22); k.lineTo(cx + r * 0.36, cy + r * 0.66); k.lineTo(cx - r * 0.36, cy + r * 0.66); k.closePath(); }, scheme.robe, 7);
      both((k) => { k.moveTo(cx - r * 0.05, cy - r * 0.2); k.lineTo(cx + r * 0.2, cy - r * 0.1); k.lineTo(cx + r * 0.05, cy + r * 0.6); k.lineTo(cx - r * 0.2, cy + r * 0.6); k.closePath(); }, scheme.robe2, 5);
      both((k) => k.ellipse(cx, cy - r * 0.4, r * 0.11, r * 0.14, 0, 0, 7), JEWEL.pale, 5);
      both((k) => k.rect(cx + r * 0.3, cy - r * 0.6, r * 0.06, r * 1.25), JEWEL.amber, 4);
      both((k) => k.arc(cx + r * 0.33, cy - r * 0.62, r * 0.08, 0, 7), JEWEL.white, 4);
    } else if (motif === 2) { // quatrefoil flower
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; both((k) => k.ellipse(cx + Math.cos(a) * r * 0.38, cy + Math.sin(a) * r * 0.38, r * 0.3, r * 0.16, a, 0, 7), i % 2 ? scheme.robe : JEWEL.gold, 6); }
      both((k) => k.arc(cx, cy, r * 0.18, 0, 7), JEWEL.ruby, 6);
    } else { // tower under crescent
      both((k) => { k.moveTo(cx - r * 0.25, cy + r * 0.7); k.lineTo(cx - r * 0.2, cy - r * 0.1); k.lineTo(cx, cy - r * 0.6); k.lineTo(cx + r * 0.2, cy - r * 0.1); k.lineTo(cx + r * 0.25, cy + r * 0.7); k.closePath(); }, JEWEL.pale, 7);
      for (let i = 0; i < 3; i++) both((k) => k.rect(cx - r * 0.05, cy + i * r * 0.2 - r * 0.02, r * 0.1, r * 0.13), JEWEL.gold, 4);
      both((k) => k.arc(cx + r * 0.45, cy - r * 0.3, r * 0.14, 0, 7), JEWEL.gold, 5);
      both((k) => k.arc(cx + r * 0.51, cy - r * 0.34, r * 0.11, 0, 7), idx % 2 ? scheme.field2 : scheme.field, 3);
    }
  };
  // The panel is mapped 1:2, so draw squashed vertically by drawing into a half-height transform.
  return { c, g, m, mc, both, line, medallion, R };
}

function stained(seed, scheme) {
  // paint at 512x1024 logical inside the square by scaling x2
  const P = glassPanel(seed, scheme), { g, m, both, line } = P;
  for (const k of [g, m]) { k.setTransform(2, 0, 0, 1, 0, 0); }
  g.fillStyle = scheme.bg; g.fillRect(0, 0, 512, N); m.fillStyle = '#fff'; m.fillRect(0, 0, 512, N);
  const R = P.R;
  for (let j = 0; j <= 34; j++) for (let i = -1; i <= 13; i++) {
    const cx = i * 40 + (j % 2) * 20, cy = j * 30;
    both((k) => { k.moveTo(cx, cy - 30); k.lineTo(cx + 20, cy); k.lineTo(cx, cy + 30); k.lineTo(cx - 20, cy); k.closePath(); }, R() < 0.1 ? scheme.bg2 : R() < 0.5 ? scheme.bg : scheme.bg3, 3);
  }
  for (const x0 of [0, 512 - 44]) for (let j = 0; j < 32; j++) both((k) => k.rect(x0, j * 32, 44, 32), j % 4 === 0 ? JEWEL.pale : j % 2 ? scheme.border : scheme.border2, 4);
  for (let i = 0; i < 2; i++) {
    const cy = 256 + i * 512;
    // canopy arch over each medallion
    both((k) => { k.moveTo(70, cy + 230); k.lineTo(70, cy - 60); k.quadraticCurveTo(80, cy - 200, 256, cy - 245); k.quadraticCurveTo(432, cy - 200, 442, cy - 60); k.lineTo(442, cy + 230); k.closePath(); }, i ? scheme.field : scheme.field2, 7);
    for (let a = 0; a < 9; a++) line((k) => { k.moveTo(70 + a * 46, cy - 250); k.lineTo(70 + a * 46 + 20, cy + 230); }, 2.5);
    for (let a = 0; a < 10; a++) line((k) => { k.moveTo(70, cy - 220 + a * 48); k.lineTo(442, cy - 200 + a * 48); }, 2.5);
    P.medallion(256, cy + 10, 165, i);
    for (const sx of [110, 402]) both((k) => k.arc(sx, cy + 195, 26, 0, 7), JEWEL.gold, 5);
  }
  line((k) => { k.moveTo(0, 2); k.lineTo(512, 2); k.moveTo(0, 512); k.lineTo(512, 512); }, 12);
  return finishGlass(P);
}

function finishGlass({ g, m, R }) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  // streaky antique glass and painted shading
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 900; i++) { const v = 150 + R() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},0.35)`; g.beginPath(); g.ellipse(R() * N, R() * N, 10 + R() * 50, 4 + R() * 20, R() * 3, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const a = g.getImageData(0, 0, N, N).data, b = m.getImageData(0, 0, N, N).data;
  const out = new Uint8Array(N * N * 4);
  for (let i = 0; i < a.length; i += 4) { const k = b[i] / 255; out[i] = a[i] * (0.15 + 0.85 * k); out[i + 1] = a[i + 1] * (0.15 + 0.85 * k); out[i + 2] = a[i + 2] * (0.15 + 0.85 * k); out[i + 3] = b[i]; }
  return out;
}

function roseGlass() {
  const P = glassPanel('rose', { bg: JEWEL.blue, bg2: JEWEL.ruby, bg3: JEWEL.cobalt }), { g, m, both, line, R } = P;
  m.fillStyle = '#fff'; m.fillRect(0, 0, N, N);
  const c = N / 2, cols = [JEWEL.blue, JEWEL.ruby, JEWEL.cobalt, JEWEL.green, JEWEL.violet];
  const rings = [0, 100, 170, 230, 290, 350, 400, 450, 520, 760];
  for (let r = 0; r < rings.length - 1; r++) {
    const n = r < 1 ? 8 : r < 4 ? 32 : 64;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const col = r === 0 ? JEWEL.gold : (r === 3 || r === 6) && i % 2 ? JEWEL.gold : r % 2 ? cols[(Math.floor(i / (n / 16)) + r) % 3] : (i % 4 === 0 ? JEWEL.amber : cols[(r + (i % 2)) % 5]);
      both((k) => { k.arc(c, c, rings[r + 1], a0, a1); k.arc(c, c, rings[r], a1, a0, true); k.closePath(); }, R() < 0.06 ? JEWEL.pale : col, 4);
    }
  }
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * Math.PI * 2; both((k) => k.arc(c + Math.cos(a) * 200, c + Math.sin(a) * 200, 22, 0, 7), i % 2 ? JEWEL.gold : JEWEL.white, 5); }
  void line;
  return finishGlass(P);
}

function clockDial() {
  const [, g] = canvas(), [, m] = canvas(), c = N / 2;
  m.fillStyle = '#000'; m.fillRect(0, 0, N, N);
  const grd = g.createRadialGradient(c, c, 50, c, c, 512); grd.addColorStop(0, '#2c3a5c'); grd.addColorStop(0.6, '#1a2440'); grd.addColorStop(1, '#10162a');
  g.fillStyle = grd; g.fillRect(0, 0, N, N);
  const gold = (fn, w) => { for (const [k, col] of [[g, '#d8a848'], [m, '#fff']]) { k.beginPath(); fn(k); if (w) { k.strokeStyle = col; k.lineWidth = w; k.stroke(); } else { k.fillStyle = col; k.fill(); } } };
  // chapter ring in pale enamel so it reads from afar
  g.beginPath(); g.arc(c, c, 470, 0, 7); g.arc(c, c, 330, 0, 7, true); g.fillStyle = '#d9cba6'; g.fill();
  gold((k) => k.arc(c, c, 478, 0, 7), 22); gold((k) => k.arc(c, c, 326, 0, 7), 12); gold((k) => k.arc(c, c, 200, 0, 7), 6);
  const rom = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.fillStyle = '#15110c'; g.font = 'bold 92px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; g.save(); g.translate(c, c); g.rotate(a); g.fillRect(i % 5 ? -2 : -6, -462, i % 5 ? 4 : 12, i % 5 ? 14 : 22); if (i % 5 === 0) { g.translate(0, -388); g.scale(0.8, 1); g.fillText(rom[i / 5], 0, 0); } g.restore(); }
  const R = rng('dial');
  for (let i = 0; i < 70; i++) { const a = R() * 7, r = 60 + R() * 250; gold((k) => k.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 2 + R() * 4, 0, 7)); }
  gold((k) => { for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 50 : 120; k.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } k.closePath(); });
  gold((k) => k.ellipse(c, c + 60, 250, 250, 0, 0, 7), 0.1);
  gold((k) => k.arc(c + 150, c - 150, 46, 0, 7));
  for (const [k, col] of [[g, '#1c2744'], [m, '#000']]) { k.beginPath(); k.arc(c + 170, c - 165, 40, 0, 7); k.fillStyle = col; k.fill(); }
  const a = g.getImageData(0, 0, N, N).data, b = m.getImageData(0, 0, N, N).data, out = new Uint8Array(a);
  for (let i = 3; i < out.length; i += 4) out[i] = b[i - 3];
  return out;
}

// ---- heraldry (original, simplified charges) ----
function charge(g, kind, cx, cy, s, col) {
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  const P = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
  const E = (x, y, rx, ry, r = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, 7); g.fill(); };
  const L = (pts, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.lineTo(...pts[pts.length - 1]); g.stroke(); };
  if (kind === 'lion') { // rampant beast
    E(0.05, 0.1, 0.2, 0.42, -0.35); E(-0.12, -0.5, 0.27, 0.27);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; P([[-0.12 + Math.cos(a - 0.25) * 0.22, -0.5 + Math.sin(a - 0.25) * 0.22], [-0.12 + Math.cos(a) * 0.4, -0.5 + Math.sin(a) * 0.4], [-0.12 + Math.cos(a + 0.25) * 0.22, -0.5 + Math.sin(a + 0.25) * 0.22]]); }
    P([[-0.3, -0.62], [-0.62, -0.55], [-0.6, -0.45], [-0.42, -0.44], [-0.56, -0.36], [-0.3, -0.36]]);
    L([[-0.1, -0.2], [-0.45, -0.2], [-0.6, -0.3]], 0.13); L([[-0.05, -0.05], [-0.4, 0.1], [-0.62, 0.05]], 0.13);
    L([[0.15, 0.4], [-0.15, 0.55], [-0.3, 0.85]], 0.15); L([[0.2, 0.4], [0.4, 0.65], [0.3, 0.95]], 0.15);
    L([[0.2, 0.35], [0.75, 0.3], [0.55, -0.2], [0.7, -0.55]], 0.07); E(0.7, -0.6, 0.08, 0.13, 0.4);
    for (const [x, y] of [[-0.64, -0.32], [-0.66, 0.04], [-0.34, 0.88], [0.26, 0.97]]) E(x, y, 0.1, 0.08);
  } else if (kind === 'serpent') {
    L([[0.3, 0.95], [-0.6, 0.8], [-0.5, 0.4], [0.5, 0.35], [0.55, -0.1], [-0.45, -0.15], [-0.4, -0.6], [0.1, -0.7]], 0.17);
    E(0.22, -0.7, 0.22, 0.14, -0.2); L([[0.4, -0.72], [0.62, -0.78]], 0.03); L([[0.6, -0.78], [0.7, -0.86]], 0.03); L([[0.6, -0.78], [0.72, -0.72]], 0.03);
  } else if (kind === 'eagle') {
    E(0, 0.05, 0.17, 0.42); E(0, -0.45, 0.14, 0.15); P([[0.08, -0.52], [0.32, -0.44], [0.1, -0.38]]);
    for (const d of [-1, 1]) {
      P([[d * 0.1, -0.2], [d * 0.5, -0.6], [d * 0.95, -0.75], [d * 0.8, -0.3], [d * 0.5, 0.05], [d * 0.12, 0.15]]);
      for (let i = 0; i < 6; i++) { const t = i / 5; E(d * (0.9 - t * 0.6), -0.45 + t * 0.6, 0.07, 0.3 - t * 0.08, d * (0.5 - t * 0.3)); }
      L([[d * 0.1, 0.35], [d * 0.3, 0.6]], 0.08);
    }
    P([[-0.1, 0.35], [0.1, 0.35], [0.28, 0.9], [0, 0.8], [-0.28, 0.9]]);
  } else if (kind === 'badger') {
    E(0, 0.1, 0.6, 0.36, -0.1); E(-0.55, 0.05, 0.3, 0.2, 0.25); P([[-0.7, -0.05], [-1.0, 0.2], [-0.65, 0.25]]);
    for (const x of [-0.38, -0.15, 0.25, 0.45]) { g.fillRect(x - 0.08, 0.3, 0.16, 0.35); }
    E(0.65, 0.05, 0.18, 0.09, 0.3); E(-0.45, -0.15, 0.07, 0.08);
  } else if (kind === 'tower') {
    g.fillRect(-0.25, -0.3, 0.5, 1.1); P([[-0.35, -0.3], [0, -1.0], [0.35, -0.3]]);
    for (const d of [-1, 1]) { g.fillRect(d * 0.55 - 0.14, 0.1, 0.28, 0.7); P([[d * 0.55 - 0.2, 0.1], [d * 0.55, -0.35], [d * 0.55 + 0.2, 0.1]]); }
  } else if (kind === 'star') {
    const pts = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, r = i % 2 ? 0.3 : i % 4 ? 0.65 : 1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } P(pts);
  }
  g.restore();
}

function banner(seed, field, metal, kind, o = {}) {
  // banners are ~1:2.5; paint in a 400x1000 logical space stretched to the square
  const [, g] = canvas(), R = rng(seed);
  g.setTransform(N / 400, 0, 0, N / 1000, 0, 0);
  g.fillStyle = field; g.fillRect(0, 0, 400, 1000);
  if (o.quarter) { const q = o.quarter; [[0, 0], [200, 0], [0, 500], [200, 500]].forEach(([x, y], i) => { g.fillStyle = q[i][0]; g.fillRect(x, y, 200, 500); }); }
  g.strokeStyle = metal; g.lineWidth = 14; g.strokeRect(26, 26, 348, 948); g.lineWidth = 4; g.strokeRect(46, 46, 308, 908);
  g.fillStyle = metal;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(60 + i * 35, 70); g.lineTo(77 + i * 35, 100); g.lineTo(60 + i * 35, 130); g.lineTo(43 + i * 35, 100); g.fill(); }
  if (o.quarter) o.quarter.forEach((q, i) => charge(g, q[2], 110 + (i % 2) * 180, 300 + (i >> 1) * 330, 70, q[1]));
  else {
    charge(g, kind, 200, 420, 135, metal);
    charge(g, 'star', 200, 200, 40, metal);
    g.beginPath(); g.moveTo(60, 700); g.lineTo(200, 620); g.lineTo(340, 700); g.lineTo(340, 740); g.lineTo(200, 660); g.lineTo(60, 740); g.fill();
    charge(g, 'star', 200, 800, 50, metal);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return weather(g, R);
}
function weather(g, R) {
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 500; i++) { const v = 170 + R() * 85 | 0; g.fillStyle = `rgba(${v},${v * 0.97 | 0},${v * 0.92 | 0},0.25)`; g.beginPath(); g.ellipse(R() * N, R() * N, 20 + R() * 120, 20 + R() * 160, 0, 0, 7); g.fill(); }
  const gr = g.createLinearGradient(0, 0, 0, N); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(150,140,130,1)'); g.fillStyle = gr; g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'source-over';
  const d = new Uint8Array(g.getImageData(0, 0, N, N).data); for (let i = 3; i < d.length; i += 4) d[i] = 255; return d;
}
function pennant() {
  // four horizontal strips, one per house; fly along x
  const [, g] = canvas(), R = rng('pennant');
  const H = [['#7c1512', '#c9972e', 'lion'], ['#17452c', '#a9adb0', 'serpent'], ['#1b2f63', '#b07a3c', 'eagle'], ['#c79a22', '#1c1a18', 'badger']];
  H.forEach(([f, m, k], i) => {
    const y = i * 256; g.fillStyle = f; g.fillRect(0, y, N, 256); g.fillStyle = m; g.fillRect(0, y + 14, N, 16); g.fillRect(0, y + 226, N, 16); g.fillRect(330, y, 18, 256);
    g.save(); g.translate(170, y + 128); g.scale(1.3, 1); charge(g, k, 0, 0, 85, m); g.restore();
    for (let j = 0; j < 4; j++) charge(g, 'star', 450 + j * 150, y + 128, 50 - j * 8, m);
  });
  return weather(g, R);
}

export function paintArt() {
  const J = JEWEL;
  return [
    stained('g1', { bg: J.blue, bg2: J.ruby, bg3: J.cobalt, border: J.ruby, border2: J.gold, ring: J.gold, field: '#8e1420', field2: '#1d3f9a', robe: J.green, robe2: J.gold, motif: 1 }),
    stained('g2', { bg: '#7a1424', bg2: J.gold, bg3: '#a01c22', border: J.blue, border2: J.gold, ring: J.pale, field: J.blue, field2: '#174a8a', robe: J.amber, robe2: J.violet, motif: 0 }),
    roseGlass(),
    stained('g3', { bg: '#1d5a6a', bg2: J.amber, bg3: '#23607e', border: J.amber, border2: J.ruby, ring: J.gold, field: '#5a2a7a', field2: '#8a2a1a', robe: J.cobalt, robe2: J.pale, motif: 2 }),
    clockDial(),
    banner('b1', '#7c1512', '#c9972e', 'lion'),
    banner('b2', '#17452c', '#a9adb0', 'serpent'),
    banner('b3', '#1b2f63', '#b07a3c', 'eagle'),
    banner('b4', '#c79a22', '#1c1a18', 'badger'),
    banner('b5', '#3a1f3a', '#c9a04a', 'tower', { quarter: [['#7c1512', '#c9972e', 'lion'], ['#17452c', '#a9adb0', 'serpent'], ['#c79a22', '#1c1a18', 'badger'], ['#1b2f63', '#b07a3c', 'eagle']] }),
    pennant(),
  ];
}

/** Every layer with its mip chain. */
export function paintArtMips() {
  return paintArt().map((d) => {
    const chain = [d]; let cur = d, n = N;
    while (n > 1) {
      const h = n >> 1, nx = new Uint8Array(h * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const i = (y * 2 * n + x * 2) * 4, o = (y * h + x) * 4; for (let c = 0; c < 4; c++) nx[o + c] = (cur[i + c] + cur[i + 4 + c] + cur[i + n * 4 + c] + cur[i + n * 4 + 4 + c] + 2) >> 2; }
      chain.push(nx); cur = nx; n = h;
    }
    return chain;
  });
}

let painting = null;
/** Paint the artwork in a worker ahead of makeArtTexture(). */
export function prepareArt() {
  if (painting || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
  painting = new Promise((res) => {
    let w;
    const end = (v) => { w?.terminate(); res(v); };
    try { w = new Worker(new URL('./artWorker.js', import.meta.url), { type: 'module' }); } catch { res(null); return; }
    w.onmessage = (e) => end(Array.isArray(e.data) && e.data.length === Object.keys(ART).length && e.data.every((c) => c.length === 11 && c[0].length === N * N * 4) ? e.data : null);
    w.onerror = (e) => { e.preventDefault?.(); end(null); };
    w.postMessage(1);
  });
}
export async function takeArt() { const p = painting; painting = null; return p ? p : null; }

export function makeArtTexture(gpu, chains) {
  const layers = chains || paintArtMips(), mips = 11;
  const tex = gpu.createTexture({ label: 'castle.art', size: [N, N, layers.length], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  layers.forEach((chain, l) => chain.forEach((cur, k) => {
    const n = N >> k;
    gpu.device.queue.writeTexture({ texture: tex, mipLevel: k, origin: [0, 0, l] }, cur, { bytesPerRow: n * 4 }, [n, n, 1]);
  }));
  return tex.createView({ dimension: '2d-array' });
}
