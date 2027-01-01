// Procedurally painted parchment, wood and brass for the interface.
import { rng } from '../util.js';

/** Tileable value-noise fbm on a grid, fast enough for UI textures. */
export function makeNoise(seed, period = 64) {
  const R = rng(seed), g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = R();
  const n = (x, y, p) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p, y0 = (((yi % p) + p) % p) * period, y1 = ((((yi + 1) % p) + p) % p) * period;
    const a = g[y0 + (x0 % period)], b = g[y0 + (x1 % period)], c = g[y1 + (x0 % period)], d = g[y1 + (x1 % period)];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (u, v, base = 4, oct = 4) => { let s = 0, a = 0.5, t = 0, p = base; for (let i = 0; i < oct; i++) { s += n(u * p, v * p, Math.min(p, period)) * a; t += a; a *= 0.5; p *= 2; } return s / t; };
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function parchmentCanvas(w = 512, h = 512, { seed = 7, edges = true, base = [222, 203, 164] } = {}) {
  const c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  const N = makeNoise(seed), N2 = makeNoise(seed + 11), R = rng(seed * 3);
  // low-frequency fields computed coarsely
  const q = 4, cw = Math.ceil(w / q) + 1, ch = Math.ceil(h / q) + 1, lo = new Float32Array(cw * ch), mid = new Float32Array(cw * ch);
  const asp = w / h;
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const u = (i * q) / w, v = (j * q) / h;
    lo[j * cw + i] = N(u * asp, v, 3, 5); mid[j * cw + i] = N2(u * asp, v, 12, 3);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const fi = i / q, fj = j / q, i0 = fi | 0, j0 = fj | 0, tx = fi - i0, ty = fj - j0, k = j0 * cw + i0;
    const a = (lo[k] * (1 - tx) + lo[k + 1] * tx) * (1 - ty) + (lo[k + cw] * (1 - tx) + lo[k + cw + 1] * tx) * ty;
    const b = (mid[k] * (1 - tx) + mid[k + 1] * tx) * (1 - ty) + (mid[k + cw] * (1 - tx) + mid[k + cw + 1] * tx) * ty;
    let s = (a - 0.5) * 70 + (b - 0.5) * 26 + (R() - 0.5) * 9;
    let burn = 0;
    if (edges) {
      const e = Math.min(i, j, w - 1 - i, h - 1 - j) / Math.min(w, h);
      burn = Math.max(0, 1 - (e + (a - 0.5) * 0.08 + (b - 0.5) * 0.03) / 0.09); burn = burn * burn * 0.62;
      const cx = i / w - 0.5, cy = j / h - 0.5; s -= (cx * cx + cy * cy) * 30;
    }
    const o = (j * w + i) * 4;
    d[o] = base[0] + s * 0.8 - burn * 95; d[o + 1] = base[1] + s - burn * 105; d[o + 2] = base[2] + s * 1.2 - burn * 100; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // fibres
  x.lineWidth = 0.6;
  for (let i = 0; i < (w * h) / 900; i++) {
    const px = R() * w, py = R() * h, a = R() * 6.28, l = 3 + R() * 10;
    x.strokeStyle = R() < 0.5 ? 'rgba(120,85,45,.10)' : 'rgba(255,245,220,.14)';
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a + 0.6) * l * 0.5, py + Math.sin(a + 0.6) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  // foxing and tide marks
  for (let i = 0; i < (w * h) / 14000; i++) {
    const px = R() * w, py = R() * h, r = 1 + R() * R() * 14;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(130,80,30,${0.05 + R() * 0.12})`); g.addColorStop(0.8, 'rgba(130,80,30,.06)'); g.addColorStop(1, 'rgba(130,80,30,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  return c;
}

export function woodCanvas(w = 512, h = 512, seed = 3) {
  // Quarter-sawn dark walnut: long, quiet grain running horizontally.
  const c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  const N = makeNoise(seed), M = makeNoise(seed + 5), R = rng(seed);
  const rows = new Float32Array(h); let acc = 0.5;
  for (let j = 0; j < h; j++) { acc += (R() - 0.5) * 0.5; acc = acc * 0.8 + 0.1; rows[j] = acc; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = i / w, v = j / h;
    const warp = N(u, v, 2, 3) - 0.5;
    const vv = v + warp * 0.06;
    const band = M(u * 0.5, vv * 6, 4, 3);
    const ring = Math.pow(Math.abs(Math.sin((vv * 9 + band * 1.5) * Math.PI)), 6);
    const streak = rows[(((Math.floor(vv * h)) % h) + h) % h];
    const t = 0.5 + (band - 0.5) * 0.9 + (streak - 0.5) * 0.35 - ring * 0.18 + (R() - 0.5) * 0.06;
    const o = (j * w + i) * 4;
    d[o] = 22 + t * 26; d[o + 1] = 14 + t * 16; d[o + 2] = 9 + t * 10; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

let cache = null;
export function uiTextures() {
  if (cache) return cache;
  const url = (c) => `url(${c.toDataURL('image/jpeg', 0.86)})`;
  cache = { parchment: url(parchmentCanvas(640, 640)), paper: url(parchmentCanvas(256, 256, { seed: 21, edges: false })), wood: url(woodCanvas(512, 512)) };
  return cache;
}
