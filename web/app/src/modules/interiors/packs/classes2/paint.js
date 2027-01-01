// Canvas painting helpers shared by the art layers.
import { rng } from '../../../../engine/math.js';
import { rune } from './glyphs.js';
export { rng, rune };
export const TAU = Math.PI * 2, PI = Math.PI;
export const SERIF = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
export const HAND = '"Segoe Print", "Ink Free", "Bradley Hand ITC", "Segoe Script", cursive';
export const SCRIPTF = '"Lucida Handwriting", "Segoe Script", "Brush Script MT", cursive';

export const canvas = (w, h = w) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
export const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// tileable value noise for pixel work
export function noiseTile(n, cells, seed, oct = 4) {
  const R = rng(seed), out = new Float32Array(n * n);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const c = cells << o, g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = R();
    const k = c / n;
    for (let y = 0; y < n; y++) {
      const fy = y * k, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), r0 = (iy % c) * c, r1 = ((iy + 1) % c) * c;
      for (let x = 0; x < n; x++) {
        const fx = x * k, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), i1 = (ix + 1) % c;
        const a = g[r0 + ix], b = g[r0 + i1], d = g[r1 + ix], e = g[r1 + i1];
        out[y * n + x] += amp * (a + (b - a) * sx + (d - a + (a - b - d + e) * sx) * sy);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
const ncache = new Map();
/** A small greyscale noise canvas, cached. */
export function noiseCanvas(seed = 1, cells = 6, oct = 5, n = 256, col = null, contrast = 1.6) {
  const key = [seed, cells, oct, n, col, contrast].join();
  if (ncache.has(key)) return ncache.get(key);
  const [c, g] = canvas(n), t = noiseTile(n, cells, seed, oct), im = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = Math.max(0, Math.min(1, (t[i] - 0.5) * contrast + 0.5));
    if (col) { im.data[i * 4] = col[0]; im.data[i * 4 + 1] = col[1]; im.data[i * 4 + 2] = col[2]; im.data[i * 4 + 3] = v * 255; }
    else { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v * 255; im.data[i * 4 + 3] = 255; }
  }
  g.putImageData(im, 0, 0); ncache.set(key, c); return c;
}
export function overlay(g, w, h, cv, alpha, op = 'multiply', x = 0, y = 0) {
  g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = op; g.imageSmoothingEnabled = true; g.drawImage(cv, x, y, w, h); g.restore();
}

export function parchment(g, w, h, R, base = [214, 192, 150]) {
  g.fillStyle = rgba(base); g.fillRect(0, 0, w, h);
  overlay(g, w, h, noiseCanvas(11, 4, 5, 256, [120, 80, 40]), 0.35, 'source-over');
  overlay(g, w, h, noiseCanvas(12, 32, 3, 256, [110, 80, 50]), 0.12, 'source-over');
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  gr.addColorStop(0, 'rgba(90,55,20,0)'); gr.addColorStop(1, 'rgba(90,55,20,0.55)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) { const x = R() * w, y = R() * h, r = 4 + R() * 30; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(120,70,25,0.16)'); q.addColorStop(1, 'rgba(120,70,25,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
}

/** Cursive scribble filling a box. */
export function scribble(g, R, x0, y0, x1, y1, lh, col, o = {}) {
  g.save(); g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  const xh = lh * 0.3; let y = y0 + lh * 0.8, first = true;
  while (y < y1) {
    let x = x0 + (first && o.indent !== false ? lh : 0); first = false;
    const last = R() < 0.14, end = last ? x0 + (x1 - x0) * (0.3 + R() * 0.5) : x1;
    g.lineWidth = (o.w || Math.max(1, lh * 0.075)) * (0.85 + R() * 0.3);
    g.beginPath();
    while (x < end - lh * 0.6) {
      const n = 2 + Math.floor(R() * 7); let px = x; const by = y + (R() - 0.5) * xh * 0.2;
      g.moveTo(px, by);
      for (let i = 0; i < n && px < end; i++) {
        const w = xh * (0.65 + R() * 0.5), t = R(), sl = xh * 0.35;
        if (t < 0.13) { g.bezierCurveTo(px + w * 0.6 + sl, by - xh, px + w + sl * 2, by - xh * 2.5, px + w * 0.5 + sl * 2, by - xh * 2.3); g.bezierCurveTo(px + sl, by - xh * 2.1, px + w * 0.2, by - xh * 0.3, px + w, by); }
        else if (t < 0.22) { g.bezierCurveTo(px + w + sl, by - xh * 1.3, px - sl * 0.2, by - xh * 1.2, px + w * 0.4, by - xh * 0.2); g.bezierCurveTo(px + w * 1.2, by + xh * 1.7, px - w * 0.2, by + xh * 1.7, px + w, by); }
        else if (t < 0.5) { g.bezierCurveTo(px + w * 0.3 + sl, by - xh * 1.4, px + w * 0.6 + sl, by - xh * 1.3, px + w * 0.5, by - xh * 0.1); g.quadraticCurveTo(px + w * 0.8 + sl, by - xh * 1.4, px + w, by); }
        else if (t < 0.75) { g.bezierCurveTo(px + w * 1.1 + sl, by - xh * 1.2, px + sl * 0.5, by - xh * 1.5, px + w * 0.15, by - xh * 0.4); g.quadraticCurveTo(px + w * 0.4, by + xh * 0.2, px + w, by); }
        else { g.quadraticCurveTo(px + w * 0.5 + sl, by - xh * 1.6, px + w * 0.6, by - xh * 0.2); g.lineTo(px + w, by); }
        px += w;
      }
      x = px + xh * (0.9 + R() * 0.6);
    }
    g.stroke();
    if (last) first = true;
    y += lh;
  }
  g.restore();
}

export function text(g, s, x, y, size, o = {}) {
  g.save(); g.font = `${o.style || ''} ${o.weight || ''} ${size}px ${o.font || SERIF}`.trim();
  g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'alphabetic'; g.fillStyle = o.col || g.fillStyle;
  if (o.rot) { g.translate(x, y); g.rotate(o.rot); x = 0; y = 0; }
  if (o.max) g.fillText(s, x, y, o.max); else g.fillText(s, x, y);
  g.restore();
}

/** Draw a rune centred at (x,y) with height h, rotated by rot. Strokes with the current style. */
export function drawRune(g, i, x, y, h, rot = 0, sx = 1) {
  const c = Math.cos(rot), s = Math.sin(rot);
  g.beginPath();
  for (const pl of rune(i)) pl.forEach(([u, v], k) => { const a = u * h * sx, b = (0.5 - v) * h, X = x + a * c - b * s, Y = y + a * s + b * c; k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
  g.stroke();
}
export function runeRow(g, R, x0, x1, y, h, o = {}) {
  const adv = h * (o.adv || 0.72); let x = x0 + adv / 2, n = 0;
  while (x < x1 - adv * 0.4) {
    if (o.words !== false && n > 2 && R() < 0.14) { g.beginPath(); g.arc(x - adv * 0.2, y - h * 0.18, h * 0.05, 0, TAU); g.stroke(); g.beginPath(); g.arc(x - adv * 0.2, y + h * 0.18, h * 0.05, 0, TAU); g.stroke(); x += adv * 0.5; n = 0; continue; }
    let k = (R() * 30) | 0; if (k === 10 && R() < 0.7) k = 16;
    drawRune(g, k, x, y + (R() - 0.5) * h * 0.05, h * (0.94 + R() * 0.08), (R() - 0.5) * 0.06);
    x += adv; n++;
  }
}
/** Runes along a polyline. */
export function runePath(g, R, pts, h, o = {}) {
  const adv = h * (o.adv || 0.75); let acc = o.start ?? adv / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay); if (L < 1e-6) continue;
    while (acc < L) { const t = acc / L; let k = (R() * 28) | 0; if (k === 10) k = 14; drawRune(g, k, ax + (bx - ax) * t, ay + (by - ay) * t, h, Math.atan2(by - ay, bx - ax) + (o.flip ? PI : 0)); acc += adv; }
    acc -= L;
  }
}
export const arcPts = (cx, cy, r, a0, a1, n = 48, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
export function poly(g, pts, close) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); }
export function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
export function smoothPath(pts, n = 8, closed = false) {
  const out = [], N = pts.length, P = (i) => pts[closed ? (i + N) % N : Math.max(0, Math.min(N - 1, i))];
  for (let i = 0; i < (closed ? N : N - 1); i++) for (let j = 0; j < n; j++) {
    const u = j / n, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)));
  }
  out.push(closed ? out[0] : pts[N - 1]); return out;
}
