// Painted stand-in portraits and landscapes, rendered through the shared surface shader with a private bind group.
import { rng } from '../../../engine/math.js';
import { startPaint, takePaint } from '../paintjobs.js';

const S = 1024, C = 512, PX = 256, TAU = Math.PI * 2; // C = design units, PX = pixels per cell
const cv = (w, h = w) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sh = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

function blob(g, x, y, rx, ry, c, a = 1, soft = 0.5, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, css(c, a)); gr.addColorStop(Math.max(0, 1 - soft), css(c, a)); gr.addColorStop(1, css(c, 0));
  g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
}
function shape(g, pts, fill) {
  g.beginPath(); const n = pts.length;
  const m = (i) => { const a = pts[(i + n) % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  g.moveTo(...m(0));
  for (let i = 1; i <= n; i++) { const p = pts[i % n], q = m(i); if (p[2]) { g.lineTo(p[0], p[1]); g.lineTo(...q); } else g.quadraticCurveTo(p[0], p[1], ...q); }
  g.closePath(); if (fill) { g.fillStyle = typeof fill === 'string' || fill instanceof CanvasGradient ? fill : css(fill); g.fill(); }
}
function stroke(g, pts, c, w, a = 1) {
  g.strokeStyle = css(c, a); g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); g.stroke();
}
function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), Array.isArray(c) ? css(c) : c)); return gr; }

/** Brush texture: a shared tile of soft strokes, overlaid on every canvas. */
let GRAIN = null;
function grain() {
  if (GRAIN) return GRAIN;
  const [c, g] = cv(PX), R = rng('entgrain');
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, PX, PX); g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = R() * PX, y = R() * PX, a = (Math.sin(x * 0.03) + Math.cos(y * 0.04)) * 1.2 + R() * 0.8, l = 2 + R() * 7, v = 70 + R() * 116;
    g.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},0.5)`; g.lineWidth = 1 + R() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return (GRAIN = c);
}

/** Loosen the image with a few dabs, then varnish. */
function painterly(g, R, focus) {
  const k = PX / C, src = g.getImageData(0, 0, PX, PX).data;
  const at = (x, y) => ((Math.max(0, Math.min(PX - 1, (y * k) | 0)) * PX) + Math.max(0, Math.min(PX - 1, (x * k) | 0))) * 4;
  g.lineCap = 'round';
  const pass = (n, len, w, inside) => {
    for (let i = 0; i < n; i++) {
      let x = R() * C, y = R() * C;
      if (inside && focus) { x = focus[0] + (R() - 0.5) * focus[2] * 2; y = focus[1] + (R() - 0.5) * focus[3] * 2; }
      else if (focus && Math.abs(x - focus[0]) < focus[2] * 0.8 && Math.abs(y - focus[1]) < focus[3] * 0.8) continue;
      const p = at(x, y), gx = src[at(x + 5, y) + 1] - src[p + 1], gy = src[at(x, y + 5) + 1] - src[p + 1];
      const a = Math.abs(gx) + Math.abs(gy) > 6 ? Math.atan2(gy, gx) + Math.PI / 2 : R() * 3;
      const l = len * (0.3 + R() * 0.5), m = 0.9 + R() * 0.2;
      g.strokeStyle = `rgba(${(src[p] * m) | 0},${(src[p + 1] * m) | 0},${(src[p + 2] * m) | 0},0.6)`; g.lineWidth = w * (0.6 + R() * 0.8);
      g.beginPath(); g.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  };
  pass(420, 24, 10, false); pass(260, 12, 5, false); if (focus) pass(160, 8, 3.5, true);
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55; g.drawImage(grain(), 0, 0, C, C); g.globalAlpha = 1;
  g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,0.38)'; g.fillRect(0, 0, C, C);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(235,205,150,0.4)'; g.fillRect(0, 0, C, C); g.globalCompositeOperation = 'source-over';
  const v = g.createRadialGradient(C * 0.48, C * 0.42, C * 0.2, C / 2, C / 2, C * 0.75); v.addColorStop(0, 'rgba(10,6,2,0)'); v.addColorStop(1, 'rgba(10,6,2,0.75)');
  g.fillStyle = v; g.fillRect(0, 0, C, C);
}

const SITTERS = [
  { bg: '#3a3020', robe: '#5a1a16', trim: '#b08a40', hair: '#b8b0a0', skin: '#c89878', beard: 2, hat: 'point', hatC: '#4a1614', sex: 'm' },
  { bg: '#2c3428', robe: '#1e3a2c', trim: '#a8a8a0', hair: '#1c1612', skin: '#c0a088', beard: 1, sex: 'm', bald: true, collar: 'high' },
  { bg: '#28303c', robe: '#22345a', trim: '#a8743c', hair: '#1a1410', skin: '#d0a88c', sex: 'f', long: true, tiara: true },
  { bg: '#4a3a22', robe: '#9a7028', trim: '#3a2a18', hair: '#8a4a22', skin: '#d8aa88', sex: 'f', long: true, stout: true },
  { bg: '#3a2a2a', robe: '#3c2440', trim: '#c0a060', hair: '#d0ccc4', skin: '#d0a890', sex: 'f', bun: true, ruff: true },
  { bg: '#40342a', robe: '#2a2622', trim: '#8a2a20', hair: '#5a3a22', skin: '#c89470', beard: 1, sex: 'm', ruff: true, hat: 'cap', hatC: '#1e1a18' },
  { bg: '#2e2a24', robe: '#6a6c70', trim: '#7a1a14', hair: '#6a4a2a', skin: '#c09070', beard: 3, sex: 'm', armour: true },
  { bg: '#34382a', robe: '#4a5a2a', trim: '#c8b080', hair: '#c8a060', skin: '#dcb098', sex: 'f', long: true, hat: 'point', hatC: '#3a4a22' },
  { bg: '#2a2420', robe: '#6a3a1a', trim: '#d0b070', hair: '#8a8478', skin: '#b88868', beard: 2, sex: 'm', stout: true, hat: 'cap', hatC: '#5a1a14' },
  { bg: '#3c3030', robe: '#7a3a48', trim: '#e0d0b0', hair: '#3a2418', skin: '#d8ac90', sex: 'f', bun: true, collar: 'lace' },
  { bg: '#262c30', robe: '#30343c', trim: '#9098a0', hair: '#2a2018', skin: '#a87858', sex: 'm', beard: 3, collar: 'high' },
  { bg: '#443626', robe: '#8a8070', trim: '#5a3a20', hair: '#e0dcd0', skin: '#c8a088', sex: 'f', long: true, old: true },
  { bg: '#2e3038', robe: '#2a3a6a', trim: '#c0c0c8', hair: '#d8d4cc', skin: '#d0a488', beard: 2, sex: 'm', hat: 'point', hatC: '#24305a', specs: true },
  { bg: '#3a3024', robe: '#24403a', trim: '#8a2a2a', hair: '#2a2420', skin: '#d4b098', sex: 'f', bun: true, hat: 'point', hatC: '#1c2a24', specs: true, collar: 'high' },
  { bg: '#44382a', robe: '#7a6a50', trim: '#6a2a1a', hair: '#c8c0b0', skin: '#d8a080', beard: 3, sex: 'm', stout: true, bald: true },
  { bg: '#2a2a26', robe: '#1e1c1c', trim: '#d0c8b8', hair: '#141210', skin: '#c8b49a', sex: 'm', long: true, collar: 'high', thin: true },
  { bg: '#4a3428', robe: '#8a4a2a', trim: '#d8c090', hair: '#b8b0a4', skin: '#d8a888', sex: 'f', stout: true, hat: 'cap', hatC: '#6a5a3a' },
  { bg: '#30342e', robe: '#5a4a3a', trim: '#a08a60', hair: '#7a6a58', skin: '#c09878', beard: 3, sex: 'm', thin: true, specs: true },
  { bg: '#262a34', robe: '#3a2a5a', trim: '#d0b060', hair: '#161210', skin: '#8a5a3c', sex: 'm', hat: 'cap', hatC: '#4a3a6a', collar: 'high' },
  { bg: '#3c2c24', robe: '#6a5a2a', trim: '#2a3a5a', hair: '#a05a2a', skin: '#dcb4a0', sex: 'f', long: true, collar: 'lace' },
  { bg: '#34302a', robe: '#4a1e2a', trim: '#c8a860', hair: '#e4e0d8', skin: '#c89880', beard: 1, sex: 'm', ruff: true, stout: true, hat: 'point', hatC: '#3a1a24' },
  { bg: '#2c3230', robe: '#6a7a80', trim: '#e0d8c8', hair: '#c8b890', skin: '#d8b8a4', sex: 'f', bun: true, tiara: true, thin: true },
  { bg: '#3a3428', robe: '#3a4a2a', trim: '#c0a060', hair: '#4a3020', skin: '#a87858', beard: 1, sex: 'm', hat: 'cap', hatC: '#2a3420' },
  { bg: '#402e2e', robe: '#a06a78', trim: '#e8d8d0', hair: '#6a5a50', skin: '#d8a898', sex: 'f', stout: true, ruff: true, bun: true },
];

function portrait(g, o, seed) {
  const R = rng(seed), bg = rgb(o.bg), robe = rgb(o.robe), trim = rgb(o.trim), hair = rgb(o.hair), skin = rgb(o.skin);
  const dark = [18, 12, 8];
  g.fillStyle = css(sh(bg, 0.5)); g.fillRect(0, 0, C, C);
  blob(g, 200, 190, 260, 260, sh(bg, 1.5), 1, 1);
  // backdrop: curtain or arch
  const back = R();
  if (back < 0.3) {
    const cc = mix(robe, [60, 20, 15], 0.5);
    for (let i = 0; i < 6; i++) { const x = 380 + i * 26; g.fillStyle = lin(g, x - 14, 0, x + 14, 0, [sh(cc, 0.3), sh(cc, 0.9), sh(cc, 0.35)]); g.fillRect(x - 14, 0, 28, C); }
  } else if (back < 0.55) { // bookshelves
    for (let r = 0; r < 4; r++) {
      let x = 20; const y = 60 + r * 90;
      while (x < 200) { const w = 8 + R() * 12, h = 50 + R() * 25; g.fillStyle = css(sh(mix([90, 50, 30], [50, 60, 50], R()), 0.5 + R() * 0.5)); g.fillRect(x, y + 75 - h, w - 1, h); x += w; }
      g.fillStyle = 'rgba(30,20,12,0.9)'; g.fillRect(10, y + 75, 200, 10);
    }
    blob(g, 110, 220, 160, 240, dark, 0.5, 1);
  } else if (back < 0.75) { // column
    g.fillStyle = lin(g, 60, 0, 150, 0, [sh(bg, 0.5), sh(bg, 1.7), sh(bg, 0.4)]); g.fillRect(60, 0, 90, C);
    g.fillStyle = css(sh(bg, 1.3)); g.fillRect(45, 70, 120, 24); g.fillRect(45, 330, 120, 20);
  } else if (back < 0.95) {
    shape(g, [[40, 330, 1], [40, 150], [110, 70], [180, 150], [180, 330, 1]], lin(g, 0, 80, 0, 330, [[90, 100, 105], [150, 140, 110], [60, 64, 50]]));
    blob(g, 110, 300, 90, 40, [50, 56, 40], 0.9, 0.6);
  }
  const zoom = o.hat === 'point' ? 1.0 : 1.05 + R() * 0.35;
  g.save(); g.translate(256, 200); g.scale(zoom, zoom); g.translate(-256, -200);
  const cx = 256 + (R() - 0.5) * 20, hy = 200, turn = (R() < 0.5 ? -1 : 1) * (0.25 + R() * 0.3);
  const bw = o.stout ? 195 : o.thin ? 135 : o.sex === 'f' ? 150 : 170;
  // hair behind
  if (o.long) shape(g, [[cx - 70, hy - 60], [cx, hy - 100], [cx + 70, hy - 60], [cx + 95, hy + 150], [cx, hy + 170], [cx - 95, hy + 150]], sh(hair, 0.6));
  // body
  const body = [[cx - 40, hy + 85], [cx - bw * 0.75, hy + 120], [cx - bw, hy + 220], [cx - bw - 20, 560, 1], [cx + bw + 20, 560, 1], [cx + bw, hy + 220], [cx + bw * 0.75, hy + 120], [cx + 40, hy + 85]];
  shape(g, body, lin(g, cx - bw, hy + 100, cx + bw, 520, [sh(robe, 1.35), robe, sh(robe, 0.35)]));
  g.save(); shape(g, body); g.clip();
  for (let i = 0; i < 14; i++) { const x = cx + (R() - 0.5) * bw * 2; stroke(g, [[x * 0.5 + cx * 0.5, hy + 130], [x, hy + 230], [x + (R() - 0.5) * 40, 520]], i % 2 ? sh(robe, 1.5) : sh(robe, 0.4), 10 + R() * 14, 0.35); }
  if (o.armour) {
    for (let i = 0; i < 4; i++) stroke(g, [[cx - 90, hy + 190 + i * 30], [cx, hy + 215 + i * 30], [cx + 90, hy + 190 + i * 30]], [30, 30, 34], 5, 0.6);
    blob(g, cx - 50, hy + 180, 30, 50, [220, 220, 215], 0.5, 1);
    for (const s of [-1, 1]) blob(g, cx + s * 130, hy + 160, 55, 45, s < 0 ? [150, 150, 155] : [70, 70, 75], 0.9, 0.4);
    stroke(g, [[cx - 120, hy + 130], [cx + 100, 520]], trim, 34, 0.9);
  } else {
    const style = R.int(0, 2);
    if (style === 0) for (const s of [-1, 1]) stroke(g, [[cx + s * 45, hy + 95], [cx + s * 30 + turn * 20, hy + 200], [cx + s * 22 + turn * 20, 530]], sh(trim, s < 0 ? 0.9 : 0.5), 12, 0.7);
    if (style === 1) shape(g, [[cx - bw, hy + 200], [cx - 60, hy + 100], [cx, hy + 170], [cx + 60, hy + 100], [cx + bw, hy + 200], [cx, hy + 230]], lin(g, cx - bw, 0, cx + bw, 0, [sh(mix(trim, robe, 0.5), 1), sh(mix(trim, robe, 0.5), 0.3)]));
    if (style === 2) { stroke(g, [[cx - 110, hy + 120], [cx + 20, hy + 220], [cx + 120, 540]], sh(mix(trim, robe, 0.4), 0.8), 50, 0.8); }
    if (R() < 0.25) { stroke(g, [[cx - 70, hy + 120], [cx, hy + 230], [cx + 70, hy + 120]], [190, 150, 70], 5, 0.9); blob(g, cx, hy + 205, 14, 16, [210, 170, 80], 1, 0.3); }
  }
  blob(g, cx + bw * 0.8, 420, 160, 240, dark, 0.75, 1); blob(g, cx, 560, 300, 120, dark, 0.6, 1);
  g.restore();
  // hands with an attribute
  const hx = cx + turn * 60, hyy = 440;
  const attr = R.int(0, 3);
  if (attr === 0) { shape(g, [[hx - 50, hyy - 30, 1], [hx + 50, hyy - 40, 1], [hx + 55, hyy + 30, 1], [hx - 45, hyy + 40, 1]], [90, 40, 25]); stroke(g, [[hx - 45, hyy + 36], [hx + 52, hyy + 27]], [200, 185, 150], 7); }
  if (attr === 1) stroke(g, [[hx, hyy], [hx + 90, hyy - 110]], [70, 50, 30], 6);
  if (attr === 2) { shape(g, [[hx - 60, hyy - 14, 1], [hx + 60, hyy - 24, 1], [hx + 62, hyy + 4, 1], [hx - 58, hyy + 14, 1]], [200, 185, 150]); }
  stroke(g, [[cx - bw * 0.8, hy + 200], [cx - bw * 0.6, hyy + 10], [hx - 20, hyy + 5]], sh(robe, 1.1), 60);
  blob(g, hx, hyy, 30, 20, sh(skin, 0.85), 1, 0.35, -0.2);
  // neck
  shape(g, [[cx - 24, hy + 40], [cx + 24, hy + 40], [cx + 30, hy + 110], [cx, hy + (o.sex === 'f' ? 140 : 115)], [cx - 30, hy + 110]], lin(g, cx - 30, 0, cx + 30, 0, [sh(skin, 0.8), sh(skin, 0.45)]));
  blob(g, cx, hy + 70, 34, 20, sh(skin, 0.3), 0.7, 0.8);
  if (o.ruff) for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI; blob(g, cx + Math.cos(a) * 62, hy + 92 + Math.sin(a) * 16, 16, 14, sh([225, 218, 200], 1 - (Math.cos(a) + 1) * 0.25), 1, 0.4); }
  if (o.collar === 'high') for (const s of [-1, 1]) shape(g, [[cx + s * 20, hy + 115], [cx + s * 60, hy + 40, 1], [cx + s * 75, hy + 120]], sh(robe, s < 0 ? 1.3 : 0.6));
  if (o.collar === 'lace') shape(g, [[cx - 80, hy + 120], [cx, hy + 150], [cx + 80, hy + 120], [cx + 40, hy + 100], [cx, hy + 130], [cx - 40, hy + 100]], [215, 205, 185]);

  // head
  const fw = (o.stout ? 60 : o.thin ? 45 : o.sex === 'f' ? 48 : 52) + (R() - 0.5) * 6, fh = 66 + R() * 8, fx = cx + turn * 22;
  if (o.bun) blob(g, cx - turn * 30, hy - 78, 34, 28, hair, 1, 0.3);
  blob(g, cx - turn * fw * 1.9 * 0.5 - Math.sign(turn) * 6, hy + 5, 10, 16, sh(skin, 0.7), 1, 0.3);
  const face = [[cx, hy - fh], [cx + fw * 0.9, hy - fh * 0.7], [cx + fw, hy], [cx + fw * 0.8 + turn * 8, hy + fh * 0.6], [cx + turn * 14, hy + fh * 1.05], [cx - fw * 0.8 + turn * 8, hy + fh * 0.6], [cx - fw, hy], [cx - fw * 0.9, hy - fh * 0.7]];
  shape(g, face, lin(g, cx - fw, hy - 30, cx + fw, hy + 30, [sh(skin, 1.08), skin, mix(skin, [70, 35, 25], 0.65)]));
  g.save(); shape(g, face); g.clip();
  blob(g, cx + fw * 0.85, hy + 10, fw * 0.95, fh * 1.3, [50, 25, 16], 0.75, 1); blob(g, cx, hy + fh * 1.1, fw, 30, [50, 25, 16], 0.4, 1);
  blob(g, fx - 18, hy - 35, 26, 18, sh(skin, 1.2), 0.5, 1);
  for (const s of [-1, 1]) { blob(g, fx + s * 26, hy + 18, 16, 12, [190, 90, 70], 0.25, 1); blob(g, fx + s * 20, hy - 6, 15, 10, [90, 50, 35], 0.4, 1); }
  g.restore();
  // features
  for (const s of [-1, 1]) {
    const ex = fx + s * 20 * (1 - Math.abs(turn) * 0.3 * (s * turn > 0 ? 1 : -0.3)), ey = hy - 4;
    shape(g, [[ex - 10, ey, 1], [ex, ey - 6], [ex + 10, ey, 1], [ex, ey + 5]], [170, 150, 135]);
    blob(g, ex + turn * 4, ey, 4.5, 4.5, [50, 35, 25], 1, 0.2);
    stroke(g, [[ex - 11, ey], [ex, ey - 7], [ex + 11, ey - 1]], [60, 35, 25], 2.5, 0.9);
    stroke(g, [[ex - 12, ey - 13 + (s > 0 ? -1 : 2)], [ex, ey - 17], [ex + 12, ey - 13 + (s < 0 ? -1 : 2)]], sh(hair, 0.7), o.sex === 'm' ? 5 : 3, 0.85);
  }
  if (o.specs) for (const s of [-1, 1]) { g.strokeStyle = 'rgba(190,160,100,0.8)'; g.lineWidth = 2.5; g.beginPath(); g.arc(fx + s * 20, hy - 3, 13, 0, TAU); g.stroke(); }
  stroke(g, [[fx + 4, hy - 6], [fx + 8 + turn * 6, hy + 18], [fx + turn * 8, hy + 24]], [110, 60, 40], 5, 0.45);
  stroke(g, [[fx - 2, hy - 4], [fx + turn * 6 - 1, hy + 18]], sh(skin, 1.2), 4, 0.5);
  blob(g, fx + turn * 8, hy + 26, 9, 4, [90, 45, 30], 0.5, 0.8);
  const my = hy + 40, mx = fx + turn * 6;
  if (o.beard) {
    const L = o.beard === 2 ? 150 : o.beard === 1 ? 95 : 0;
    if (L) {
      shape(g, [[cx - fw, hy + 5], [mx - 20, my - 8], [mx + 20, my - 8], [cx + fw, hy + 5], [cx + fw * 0.8, hy + 70], [mx, hy + L + 20], [cx - fw * 0.8, hy + 70]], lin(g, cx - fw, 0, cx + fw, 0, [sh(hair, 1.15), hair, sh(hair, 0.5)]));
      for (let i = 0; i < 18; i++) { const x = (R() - 0.5) * fw * 1.7; stroke(g, [[cx + x, hy + 40 + R() * 20], [cx + x * 0.7 + (R() - 0.5) * 10, hy + 60 + L * 0.4], [mx + x * 0.2, hy + L * (0.7 + R() * 0.4)]], sh(hair, 0.6 + R() * 0.7), 3, 0.5); }
    }
    for (const s of [-1, 1]) stroke(g, [[mx, my - 9], [mx + s * 16, my - 8], [mx + s * 26, my + 6]], sh(hair, s < 0 ? 1.1 : 0.7), 9);
  }
  stroke(g, [[mx - 13, my], [mx, my + 2], [mx + 13, my]], o.sex === 'f' ? [140, 60, 55] : [100, 50, 40], o.sex === 'f' ? 5 : 3.5, 0.85);
  // hair front
  if (!o.bald) {
    const hc = lin(g, cx - fw, hy - fh, cx + fw, hy, [sh(hair, 1.3), hair, sh(hair, 0.5)]);
    if (o.sex === 'f') for (const s of [-1, 1]) shape(g, [[fx, hy - fh - 12], [cx + s * fw * 1.15, hy - fh * 0.6], [cx + s * (fw + 14), hy + (o.long ? 120 : 20)], [cx + s * (fw - 4), hy + (o.long ? 60 : 0)], [cx + s * fw * 0.75, hy - fh * 0.45], [fx, hy - fh * 0.72]], hc);
    else shape(g, [[cx - fw - 8, hy + 10], [cx - fw - 6, hy - fh * 0.7], [cx, hy - fh - 18], [cx + fw + 6, hy - fh * 0.7], [cx + fw + 8, hy + 10], [cx + fw - 6, hy - fh * 0.4], [fx, hy - fh * 0.7], [cx - fw + 6, hy - fh * 0.4]], hc);
    for (let i = 0; i < 20; i++) { const s = i % 2 ? 1 : -1; stroke(g, [[fx + s * 5, hy - fh - 6], [cx + s * fw, hy - fh * 0.6], [cx + s * (fw + 4), hy + (o.long ? 90 : 5) * R()]], sh(hair, 0.7 + R() * 0.8), 2.5, 0.45); }
  } else blob(g, cx - 15, hy - 50, 22, 12, sh(skin, 1.25), 0.5, 1);
  if (o.tiara) { stroke(g, [[cx - 40, hy - 48], [fx, hy - 62], [cx + 40, hy - 48]], [200, 200, 210], 5); blob(g, fx, hy - 62, 6, 8, [60, 90, 200], 1, 0.3); }
  if (o.hat) {
    const hc = rgb(o.hatC);
    if (o.hat === 'point') {
      shape(g, [[cx - 62, hy - 45, 1], [cx - 20, hy - 150], [cx + 30, hy - 200, 1], [cx + 30, hy - 130], [cx + 62, hy - 45, 1]], lin(g, cx - 60, 0, cx + 60, 0, [sh(hc, 1.6), hc, sh(hc, 0.5)]));
      stroke(g, [[cx - 58, hy - 56], [cx, hy - 64], [cx + 58, hy - 56]], trim, 9);
      shape(g, [[cx - 105, hy - 40], [cx, hy - 66], [cx + 105, hy - 40], [cx, hy - 34]], lin(g, cx - 100, 0, cx + 100, 0, [sh(hc, 1.5), sh(hc, 0.5)]));
    } else {
      shape(g, [[cx - 70, hy - 40], [cx - 75, hy - 85], [cx, hy - 105], [cx + 80, hy - 80], [cx + 65, hy - 40]], lin(g, cx - 70, 0, cx + 70, 0, [sh(hc, 1.6), sh(hc, 0.6)]));
      blob(g, cx - 30, hy - 62, 8, 8, [210, 170, 80], 1, 0.3);
    }
  }
  g.restore();
  // chiaroscuro
  g.fillStyle = lin(g, 150, 0, 480, 200, ['rgba(15,8,4,0)', 'rgba(15,8,4,0.15)', 'rgba(15,8,4,0.6)']); g.fillRect(0, 0, C, C);
  painterly(g, R, [256 + (cx - 256) * zoom, 200, 80 * zoom, 95 * zoom]);
}

const LANDS = [
  { sky: ['#3c4a5c', '#c8a878'], hills: ['#6a6a78', '#4e5448', '#34382a', '#1e2018'], castle: true },
  { sky: ['#2a3040', '#8a90a0'], hills: ['#5a6070', '#3e4650', '#2a3034', '#181c1e'], lake: true },
  { sky: ['#4a3a40', '#e0a060'], hills: ['#7a5a60', '#5a4438', '#3a2c22', '#201810'], castle: true, lake: true },
  { sky: ['#56687a', '#d8ccb0'], hills: ['#7a8494', '#5e6a50', '#46502e', '#2a2c1a'] },
];
function landscape(g, o, seed) {
  const R = rng(seed), [s0, s1] = o.sky.map(rgb), H = o.hills.map(rgb);
  g.fillStyle = lin(g, 0, 0, 0, 300, [s0, mix(s0, s1, 0.5), s1]); g.fillRect(0, 0, C, C);
  blob(g, 330, 230, 160, 120, sh(s1, 1.2), 0.7, 1);
  for (let i = 0; i < 40; i++) { const y = 40 + R() * 180; blob(g, R() * C, y, 50 + R() * 80, 10 + R() * 18, mix(sh(s0, 0.8), sh(s1, 1.1), R()), 0.35, 1); }
  H.forEach((c, l) => {
    let y = 220 + l * 55; const pts = [[-20, 540, 1]];
    for (let x = -20; x <= 540; x += 40) { y += (R() - 0.5) * (70 - l * 12); y += (220 + l * 60 - y) * 0.2; pts.push([x, y]); }
    pts.push([540, 540, 1]);
    shape(g, pts, lin(g, 0, 180 + l * 55, 0, 330 + l * 60, [mix(c, s1, 0.35 - l * 0.08), c]));
    if (l === 1 && o.castle) {
      const cc = mix(c, s0, 0.3);
      for (let i = 0; i < 9; i++) { const x = 200 + i * 16 + R() * 6, h = 30 + R() * 60, w = 8 + R() * 10; g.fillStyle = css(cc); g.fillRect(x, 290 - h - 20, w, h + 40); shape(g, [[x - 2, 272 - h, 1], [x + w / 2, 250 - h - R() * 15, 1], [x + w + 2, 272 - h, 1]], sh(cc, 0.8)); if (R() < 0.6) { g.fillStyle = 'rgba(255,200,120,0.8)'; g.fillRect(x + w / 2, 285 - h, 2, 4); } }
    }
    if (l === 2 && o.lake) { g.fillStyle = lin(g, 0, 340, 0, 420, [mix(s1, c, 0.3), mix(s0, c, 0.5)]); g.fillRect(0, 345, C, 90); for (let i = 0; i < 40; i++) { const x = R() * C, yy = 350 + R() * 80; stroke(g, [[x, yy], [x + 20 + R() * 30, yy]], sh(s1, 1.1), 1.5, 0.4); } }
  });
  // framing trees
  for (const side of [0, 1]) for (let i = 0; i < 3; i++) {
    const x = side ? 470 - i * 40 + R() * 20 : 30 + i * 45 + R() * 20, h = 160 + R() * 160 - i * 50;
    if (side && i > 0) continue;
    stroke(g, [[x, 520], [x + 8, 520 - h * 0.6], [x - 5, 520 - h]], [30, 24, 18], 10 - i * 2);
    for (let j = 0; j < 26; j++) blob(g, x + (R() - 0.5) * 110, 520 - h + (R() - 0.3) * 120, 18 + R() * 16, 12 + R() * 10, mix([22, 26, 16], [80, 80, 45], R() * R()), 0.8, 0.6);
  }
  painterly(g, R, null);
}

const N = SITTERS.length + LANDS.length;
export const ART_COUNT = N, ART_PX = PX;
export function paintCell(g, i) {
  g.setTransform(PX / C, 0, 0, PX / C, 0, 0);
  if (i < SITTERS.length) portrait(g, SITTERS[i], 'entp' + i); else landscape(g, LANDS[i - SITTERS.length], 'entl' + i);
}

let EC = null;
/** Paint every cell of layer L into one rgba layer. */
export function bakeEnt(L) {
  if (!EC) { const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); lut[i] = Math.round(Math.sqrt(l) * 255); } EC = [cv(PX)[1], lut]; }
  const [g, lut] = EC, per = S / PX, perL = per * per, out = new Uint8Array(S * S * 4);
  for (let q = 0; q < perL && L * perL + q < N; q++) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.save(); paintCell(g, L * perL + q); g.restore();
    const d = g.getImageData(0, 0, PX, PX).data, ox = (q % per) * PX, oy = Math.floor(q / per) * PX;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const p = (y * PX + x) * 4, o = ((oy + y) * S + ox + x) * 4;
      out[o] = lut[d[p]]; out[o + 1] = lut[d[p + 1]]; out[o + 2] = lut[d[p + 2]];
    }
  }
  return out;
}
const LAYERS = Math.ceil(N / ((S / PX) ** 2));
const job = () => ['ent', import.meta.url, 'bakeEnt', bakeEnt, Array.from({ length: LAYERS }, (_, i) => [i])];
export const prewarmEntArt = () => { if (typeof OffscreenCanvas !== 'undefined') startPaint(...job()); };

/** Shared per world. Returns { portraits:[art], lands:[art], kit(room), bindGroup } */
export function entArt(W) {
  if (W.entArt) return W.entArt;
  W.entArt = (async () => {
    const ctx = W.ctx, shd = W.mats.shader;
    const fb = { live: false, portraits: ['art_helga', 'art_land1', 'art_fatlady', 'art_land2'], lands: ['art_land1', 'art_land2'], kit: (room) => room.f, bindGroup: null };
    if (!ctx.gpu || !shd?.makeBindGroup || typeof OffscreenCanvas === 'undefined') return fb;
    try {
      const per = S / PX, perL = per * per;
      const fill = async (w) => { (await takePaint(...job())).forEach((d, i) => w.put(i, d)); EC = null; };
      const arr = W.mats.store.create('halls.ent.art', S, LAYERS, { refill: fill });
      const names = [];
      for (let i = 0; i < N; i++) {
        const L = Math.floor(i / perL), q = i % perL, ox = q % per, oy = Math.floor(q / per);
        const id = 'ent_art' + L;
        if (!W.mats.ids.has(id)) W.mats.variant(id, 'art_land1', { color: [1, 1, 1], roughness: 0.55, bump: 0.15, specular: 0.3, params: [L, 1 / 3, 3, 1], params2: [0, 0, 0, 0.03] });
        // uv rect in art space (v up)
        const e = 0.003, u = 1 / per;
        names.push({ mat: id, uv: [ox * u + e, 1 - (oy + 1) * u + e, (ox + 1) * u - e, 1 - oy * u - e] });
      }
      const load = () => fill(arr).then(() => { arr.finish(); });
      // in live play the portraits are not needed for the first frame
      if (ctx.isCapture) { try { await load(); } catch (e) { arr.abort(); throw e; } }
      else if (ctx.defer) ctx.defer(load);
      else load().catch((e) => console.warn('[halls] ent art failed', e));
      const api = { live: true, bindGroup: arr.bind(shd), portraits: names.slice(0, SITTERS.length), lands: names.slice(SITTERS.length), kit: (room) => { room.kitCfg.ent_art = { tier: 1, shadow: false, opts: { bindGroup: api.bindGroup } }; return room.kit('ent_art'); } };
      arr.onRebind = (a, b) => { api.bindGroup = b; };
      return api;
    } catch (e) { console.warn('[halls] ent art failed', e); return fb; }
  })();
  return W.entArt;
}
