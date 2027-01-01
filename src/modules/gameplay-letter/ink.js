// Handwritten ink, rasterised from system fonts and given a writing order by
// propagating along the strokes, so that lines appear as if penned.
import { rng, clamp, sat, noise2 } from './util.js';

export const LINES = [
  { en: "Sorry we're late.", zh: '对不起，我们来晚了。' },
  { en: 'We never forgot you.', zh: '我们从未忘记你。' },
];

export const HAND_EN = `'Monotype Corsiva', 'Apple Chancery', 'Snell Roundhand', 'Segoe Script', 'Brush Script MT', 'Garamond', 'Palatino Linotype', Georgia, cursive`;
export const HAND_ZH = `'STKaiti', 'Kaiti SC', 'KaiTi', 'STXingkai', 'Xingkai SC', 'BiauKai', 'Noto Serif SC', 'Songti SC', serif`;
export const SERIF = `'Garamond', 'EB Garamond', 'Palatino Linotype', 'Book Antiqua', Georgia, 'Noto Serif SC', 'Source Han Serif SC', 'STSong', 'Songti SC', 'SimSun', serif`;

export const isCJK = (s) => /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\u3040-\u30ff]/.test(s);

export function cleanName(n) {
  let s = String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  if (chars.length > 28) s = chars.slice(0, 28).join('').trim();
  return s;
}
export function defaultName() {
  const zh = globalThis.hogwartsLang ? globalThis.hogwartsLang.get() === 'zh' : typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '');
  return zh ? '亲爱的朋友' : 'Dear Friend';
}

// Atlas layout in pixels. Letter occupies the top, envelope the strip below.
export const INK_W = 2048, INK_H = 2048;
export const LETTER_ASPECT = 0.30 / 0.21;
export const ENV_ASPECT = 0.17 / 0.12;
export const R_LETTER = [0, 0, 2048, 1434];
export const R_ENV = [0, 1440, 860, 607];
export const R_SEAL = [1024, 1472, 512, 512];

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }

function fontFor(s, px) { return isCJK(s) ? `${px}px ${HAND_ZH}` : `${px}px ${HAND_EN}`; }

/** Draw a line glyph by glyph with a human wobble. Returns [{x0,x1,ch}] in canvas px. */
function handLine(g, text, cx, base, px, maxW, R, o = {}) {
  const cjk = isCJK(text);
  const chars = Array.from(text);
  const track = (o.track ?? (cjk ? 0.12 : 0.0));
  const measure = (size) => {
    g.font = fontFor(text, size);
    const ws = chars.map((ch) => { g.font = isCJK(ch) || /[，。、]/.test(ch) ? `${size}px ${HAND_ZH}` : `${size}px ${HAND_EN}`; return g.measureText(ch).width; });
    return ws;
  };
  let size = px, ws = measure(size);
  const total = () => ws.reduce((a, b) => a + b + size * track, -size * track) - (cjk && /[。，]$/.test(text) ? size * 0.45 : 0);
  if (total() > maxW) { size *= maxW / total(); ws = measure(size); }
  const W = total();
  let x = cx - W / 2;
  const out = [];
  const hand = o.hand ?? 1;
  const drift = (R() < 0.5 ? -1 : 1) * (0.008 + R() * 0.01) * hand, ph = R() * 6;
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let wordY = 0, wordK = 1, wordR = 0, press = 1;
  chars.forEach((ch, i) => {
    const w = ws[i];
    if (!ch.trim() || i === 0 || cjk) { wordY = (R() - 0.5) * 0.05; wordK = 1 + (R() - 0.5) * 0.05; wordR = (R() - 0.5) * 0.03; press = 0.7 + R() * 0.8; }
    if (ch.trim()) {
      const zh = isCJK(ch) || /[，。、]/.test(ch);
      g.save();
      const u = (x - (cx - W / 2)) / Math.max(W, 1);
      // the baseline wanders and slopes gently across the line
      const wave = (Math.sin(u * 4.2 + ph) * 0.035 + Math.sin(u * 9 + ph * 2) * 0.012) * size;
      const dy = ((R() - 0.5) * (zh ? 0.07 : 0.035) + wordY) * size * hand + (wave + drift * (u - 0.5) * W) * hand;
      g.translate(x + w / 2, base + dy);
      g.rotate(((R() - 0.5) * (zh ? 0.1 : 0.06) + wordR + drift) * hand);
      const k = 1 + ((R() - 0.5) * (zh ? 0.1 : 0.06) + wordK - 1) * hand;
      g.transform(k * (1 + (R() - 0.5) * 0.05 * hand), 0, (R() - 0.5) * 0.08 * hand, k, 0, 0);
      g.font = zh ? `${size}px ${HAND_ZH}` : `${size}px ${HAND_EN}`;
      g.fillText(ch, -w / 2, 0);
      // nib weight, varying with the pressure of the hand
      g.lineWidth = size * (o.weight ?? (zh ? 0.02 : 0.014)) * (0.6 + 0.6 * press * (0.7 + R() * 0.6));
      g.strokeText(ch, -w / 2, 0);
      g.restore();
      out.push({ x0: x, x1: x + w, ch, zh });
      press = Math.max(0.5, press - 0.08);
    }
    x += w + size * track + (R() - 0.5) * size * (cjk ? 0.05 : 0.012) * hand;
  });
  return { glyphs: out, x0: cx - W / 2, x1: cx + W / 2, size };
}

/**
 * Compute a writing order for one line mask.
 * mask: Float32Array w*h. Returns Float32Array of times in [0,1] (or -1 outside).
 */
function writeOrder(mask, w, h, glyphs, cjk) {
  const N = w * h, T = new Float32Array(N).fill(-1), comp = new Int32Array(N).fill(-1);
  const inside = (i) => mask[i] > 0.12;
  // connected components
  const comps = [];
  const stack = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0 || !inside(s)) continue;
    const id = comps.length, px = []; let sp = 0; stack[sp++] = s; comp[s] = id;
    let sx = 0, sy = 0, minx = w, maxx = 0, miny = h, maxy = 0;
    while (sp) {
      const i = stack[--sp]; px.push(i); const x = i % w, y = (i / w) | 0;
      sx += x; sy += y; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X; if (comp[j] < 0 && inside(j)) { comp[j] = id; stack[sp++] = j; }
      }
    }
    comps.push({ id, px, cx: sx / px.length, cy: sy / px.length, minx, maxx, miny, maxy });
  }
  // assign to glyphs
  for (const c of comps) {
    let best = 0, bd = 1e9;
    glyphs.forEach((gl, i) => { const m = (gl.x0 + gl.x1) / 2, d = Math.abs(c.cx - m); if (d < bd) { bd = d; best = i; } });
    c.g = best;
  }
  comps.sort((a, b) => a.g - b.g || (cjk ? (a.cx * 0.8 + a.cy) - (b.cx * 0.8 + b.cy) : (a.minx + (a.px.length < 60 ? 12 : 0)) - (b.minx + (b.px.length < 60 ? 12 : 0))));

  // geodesic distance from a seed, bucket queue
  const D = new Float32Array(N).fill(1e9);
  let clock = 0, lastG = -1;
  const raw = new Float32Array(N);
  for (const c of comps) {
    if (c.g !== lastG) { if (lastG >= 0) clock += cjk ? 10 : (glyphs[c.g] && glyphs[lastG] && glyphs[c.g].x0 - glyphs[lastG].x1 > 8 ? 14 : 3); lastG = c.g; }
    let seed = c.px[0], bs = 1e9;
    for (const i of c.px) {
      const x = i % w, y = (i / w) | 0;
      const sc = cjk ? x + y * 0.9 : x + y * 0.35;
      if (sc < bs) { bs = sc; seed = i; }
    }
    // Dijkstra-lite with integer costs
    const buckets = [[seed]]; D[seed] = 0; let maxd = 0;
    for (let d = 0; d < buckets.length; d++) {
      const b = buckets[d]; if (!b) continue;
      for (let q = 0; q < b.length; q++) {
        const i = b[q]; if (D[i] < d) continue;
        if (d > maxd) maxd = d;
        const x = i % w, y = (i / w) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X; if (comp[j] !== c.id) continue;
          const nd = d + (dx && dy ? 3 : 2);
          if (nd < D[j]) { D[j] = nd; (buckets[nd] ||= []).push(j); }
        }
      }
    }
    const len = Math.max(maxd / 2, 6);
    const dur = cjk ? Math.min(len, 60) * 0.8 + 4 : len;
    for (const i of c.px) raw[i] = clock + (D[i] / 2 / len) * dur;
    clock += cjk ? dur * 0.75 : dur * 0.85;
  }
  for (let i = 0; i < N; i++) if (comp[i] >= 0) T[i] = raw[i] / Math.max(clock, 1);
  // dilate so filtering and faint edges get sensible times
  for (let pass = 0; pass < 4; pass++) {
    const src = T.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; if (src[i] >= 0) continue;
      let m = -1;
      for (const j of [i - 1, i + 1, i - w, i + w]) if (src[j] >= 0 && (m < 0 || src[j] < m)) m = src[j];
      T[i] = m;
    }
  }
  return T;
}

// Texture channels: r = ink, g = writing time, b = line id (0 static, 1..4 animated), a = decoration / relief
export class Ink {
  constructor() {
    this.data = new Uint8Array(INK_W * INK_H * 4);
    this.pens = []; // per line: array of [u,v] pen positions over time
    this.buildLetter();
    this.buildSeal();
  }
  put(x, y, r, g, b) { const o = (y * INK_W + x) * 4; this.data[o] = r; this.data[o + 1] = g; this.data[o + 2] = b; }

  line(id, text, cx, base, px, maxW, cjk, R) {
    const top = Math.floor(base - px * 1.2), H = Math.ceil(px * 1.75), W = INK_W;
    const [, g] = cv(W, H);
    const L = handLine(g, text, cx, base - top, px, maxW, R);
    const img = g.getImageData(0, 0, W, H).data;
    // half resolution propagation
    const S = 2, w = W / S, h = Math.floor(H / S), m = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let a = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) a = Math.max(a, img[((y * S + j) * W + x * S + i) * 4 + 3]);
      m[y * w + x] = a / 255;
    }
    const T = writeOrder(m, w, h, L.glyphs.map((q) => ({ x0: q.x0 / S, x1: q.x1 / S })), cjk);
    // pen path
    const K = 96, acc = Array.from({ length: K }, () => [0, 0, 0]);
    for (let i = 0; i < w * h; i++) if (m[i] > 0.3 && T[i] >= 0) { const k = Math.min(K - 1, Math.floor(T[i] * K)); acc[k][0] += (i % w) * S; acc[k][1] += ((i / w) | 0) * S + top; acc[k][2]++; }
    let last = [L.x0 / INK_W, base / R_LETTER[3]];
    this.pens[id - 1] = acc.map((a) => (last = a[2] ? [a[0] / a[2] / INK_W, a[1] / a[2] / R_LETTER[3]] : last));
    for (let y = 0; y < h * S; y++) for (let x = 0; x < W; x++) {
      let a = img[(y * W + x) * 4 + 3]; const t = T[((y / S) | 0) * w + ((x / S) | 0)];
      if (t < 0) continue;
      // uneven flow of ink along the line
      if (a > 0) a = Math.round(a * (0.88 + 0.12 * sat(0.5 + noise2(x / 90, (y + top) / 60, id) * 1.2 + noise2(x / 14, y / 14, id + 9) * 0.4)));
      const o = ((top + y) * INK_W + x) * 4;
      if (a >= this.data[o] || !this.data[o + 2]) { this.data[o] = Math.max(a, this.data[o]); this.data[o + 1] = Math.round(sat(t) * 255); this.data[o + 2] = id * 50; }
    }
  }

  buildLetter() {
    const R = rng(77), cx = INK_W / 2;
    this.line(1, LINES[0].en, cx - 14, 440, 190, 1560, false, R);
    this.line(2, LINES[0].zh, cx + 10, 610, 112, 1300, true, R);
    this.line(3, LINES[1].en, cx + 6, 960, 190, 1600, false, R);
    this.line(4, LINES[1].zh, cx - 8, 1130, 112, 1300, true, R);
  }

  buildSeal() {
    const [x0, y0, w, h] = R_SEAL, [, g] = cv(w, h);
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = 14; g.beginPath(); g.arc(w / 2, h / 2, w * 0.42, 0, 7); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w * 0.37, 0, 7); g.stroke();
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; g.beginPath(); g.arc(w / 2 + Math.cos(a) * w * 0.395, h / 2 + Math.sin(a) * w * 0.395, 3.5, 0, 7); g.fill(); }
    crest(g, w / 2, h / 2 + 10, w * 0.27, 16, true);
    const [, g2] = cv(w, h); g2.filter = 'blur(3px)'; g2.drawImage(g.canvas, 0, 0);
    const d = g2.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.data[((y0 + y) * INK_W + x0 + x) * 4 + 3] = d[(y * w + x) * 4];
  }

  setName(name) {
    const [x0, y0, w, h] = R_ENV, [, g] = cv(w, h), R = rng(name);
    const cjk = isCJK(name);
    const L = handLine(g, name, w / 2, h * (cjk ? 0.815 : 0.79), cjk ? 140 : 140, w * 0.80, R, { track: cjk ? 0.1 : 0, weight: cjk ? 0.03 : 0.016, hand: 0.6 });
    // flourish beneath
    g.strokeStyle = '#fff'; g.lineCap = 'round';
    const fw = Math.min(w * 0.36, Math.max(120, (L.x1 - L.x0) * 0.5)), fy = h * 0.9;
    for (let i = 0; i < 40; i++) {
      const t0 = i / 40, t1 = (i + 1) / 40, P = (t) => [w / 2 - fw + 2 * fw * t, fy + Math.sin(t * Math.PI * 2) * 5 - t * 6];
      g.lineWidth = 1 + 4 * Math.sin(t0 * Math.PI); g.beginPath(); g.moveTo(...P(t0)); g.lineTo(...P(t1)); g.stroke();
    }
    const d = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.put(x0 + x, y0 + y, d[(y * w + x) * 4 + 3], 0, 0);
    this.name = name;
  }

  pen(id, t) { const p = this.pens[id]; return p[clamp(Math.floor(t * p.length), 0, p.length - 1)]; }
}

/** An original device: three spires over water beneath a star. */
function crest(g, cx, cy, r, lw, solid = false) {
  g.save(); g.translate(cx, cy); g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round';
  const spire = (x, w, top, base) => {
    g.beginPath(); g.moveTo(x - w, base); g.lineTo(x - w, top + r * 0.45); g.lineTo(x - w * 1.25, top + r * 0.45); g.lineTo(x, top); g.lineTo(x + w * 1.25, top + r * 0.45); g.lineTo(x + w, top + r * 0.45); g.lineTo(x + w, base); g.closePath();
    if (solid) g.fill(); else g.stroke();
  };
  const base = r * 0.42;
  spire(0, r * 0.17, -r * 0.62, base); spire(-r * 0.45, r * 0.13, -r * 0.25, base); spire(r * 0.45, r * 0.13, -r * 0.25, base);
  g.beginPath(); g.rect(-r * 0.62, r * 0.18, r * 1.24, base - r * 0.18); if (solid) g.fill(); else g.stroke();
  if (solid) { g.save(); g.fillStyle = '#000'; for (const [x, y] of [[0, 0.0], [-0.45, 0.25], [0.45, 0.25]]) { g.beginPath(); g.ellipse(x * r, y * r, r * 0.045, r * 0.09, 0, 0, 7); g.fill(); } g.beginPath(); g.moveTo(-r * 0.1, base + 1); g.lineTo(-r * 0.1, r * 0.3); g.arc(0, r * 0.3, r * 0.1, Math.PI, 0); g.lineTo(r * 0.1, base + 1); g.fill(); g.restore(); }
  for (let i = 0; i < 2; i++) { const y = base + r * (0.2 + i * 0.2), hw = r * (0.7 - i * 0.25); g.beginPath(); for (let k = 0; k <= 20; k++) { const t = k / 20; g.lineTo(-hw + 2 * hw * t, y + Math.sin(t * 12) * r * 0.04); } g.stroke(); }
  // star
  g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.06 : r * 0.2; g.lineTo(Math.cos(a) * q, -r * 0.92 + Math.sin(a) * q); } g.closePath(); g.fill();
  g.restore();
}
