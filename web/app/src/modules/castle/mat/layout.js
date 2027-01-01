// Tileable block layouts shared by the texture baker and the near-field geometric relief.
import { rng } from '../../../engine/math.js';

/**
 * Each layout tiles over `size` metres and is a list of axis-aligned blocks.
 * blocks: Float32Array [x0,y0,x1,y1, seed, ...] in metres. x may exceed `size` (wraps).
 */
export const LAYOUTS = {
  ashlar:   { size: 8,  kind: 'coursed', ch: [0.27, 0.48], bw: [0.5, 1.35], joint: 0.007, bevel: 0.022, rough: 0.25, chip: 0.35, bulge: 0.004, depth: 0.012, split: 0.05, wobble: 0.004 },
  norman:   { size: 8,  kind: 'coursed', ch: [0.22, 0.34], bw: [0.28, 0.62], joint: 0.012, bevel: 0.024, rough: 0.5, chip: 0.7, bulge: 0.004, depth: 0.016, split: 0.12, wobble: 0.012 },
  snecked:  { size: 8,  kind: 'snecked', ch: [0.36, 0.56], bw: [0.35, 0.95], joint: 0.013, bevel: 0.022, rough: 0.6, chip: 0.7, bulge: 0.004, depth: 0.018, split: 0.5, wobble: 0.012 },
  rubble:   { size: 8,  kind: 'snecked', ch: [0.24, 0.44], bw: [0.24, 0.8], joint: 0.017, bevel: 0.012, rough: 0.9, chip: 0.9, bulge: 0.0, depth: 0.02, split: 0.55, wobble: 0.016, round: 0.006, facet: 0.045 },
  cyclopean:{ size: 12, kind: 'snecked', ch: [0.7, 1.3], bw: [0.9, 2.4], joint: 0.02, bevel: 0.036, rough: 0.9, chip: 0.6, bulge: 0.008, depth: 0.042, split: 0.35, wobble: 0.035, round: 0.02, facet: 0.08 },
  flags:    { size: 8,  kind: 'snecked', ch: [0.6, 1.0], bw: [0.5, 1.3], joint: 0.014, bevel: 0.03, rough: 0.4, chip: 0.6, bulge: 0.004, depth: 0.015, split: 0.3, wobble: 0.012, floor: 1 },
  slate:    { size: 4,  kind: 'slate', ch: [0.14, 0.25], bw: [0.15, 0.5], joint: 0.007, depth: 0.014 },
  stoneslate:{ size: 6, kind: 'slate', ch: [0.26, 0.36], bw: [0.3, 0.7], joint: 0.012, depth: 0.035, heavy: 1 },
  fishscale:{ size: 4,  kind: 'slate', ch: [0.16, 0.16], bw: [0.25, 0.25], joint: 0.005, depth: 0.012, scale: 1 },
  lead:     { size: 6,  kind: 'sheet', bw: 0.6, ch: 2.0, depth: 0.03 },
  copper:   { size: 6,  kind: 'sheet', bw: 0.5, ch: 1.5, depth: 0.02, copper: 1 },
  planks:   { size: 4,  kind: 'planks', bw: [0.16, 0.26], depth: 0.01 },
};
export const LAYOUT_NAMES = Object.keys(LAYOUTS);

function fillSpan(R, total, lo, hi) {
  const out = []; let s = 0;
  while (s < total - lo * 0.5) { const v = R.range(lo, hi); out.push(v); s += v; }
  const k = total / s; return out.map((v) => v * k);
}

const cache = new Map();
export function getLayout(name) {
  if (cache.has(name)) return cache.get(name);
  const D = LAYOUTS[name], S = D.size, R = rng('layout:' + name), B = [];
  const push = (x0, y0, x1, y1) => B.push(x0, y0, x1, y1, R());
  if (D.kind === 'coursed' || D.kind === 'snecked') {
    let y = 0;
    for (const h of fillSpan(R, S, D.ch[0], D.ch[1])) {
      let x = R() * S;
      for (const w of fillSpan(R, S, D.bw[0], D.bw[1])) {
        if (R() < D.split) {
          const f = R.range(0.35, 0.65), ym = y + h * f;
          if (D.kind === 'snecked' && w > D.bw[0] * 1.3 && R() < 0.7) {
            const xm = x + w * R.range(0.35, 0.65);
            push(x, y, xm, ym); push(xm, y, x + w, ym); push(x, ym, x + w, y + h);
          } else { push(x, y, x + w, ym); push(x, ym, x + w, y + h); }
        } else push(x, y, x + w, y + h);
        x += w;
      }
      y += h;
    }
  } else if (D.kind === 'slate') {
    let y = 0, row = 0;
    const rows = fillSpan(R, S, D.ch[0], D.ch[1]);
    for (const h of rows) {
      if (D.scale) { const n = Math.round(S / D.bw[0]), w = S / n; for (let i = 0; i < n; i++) push((i + (row % 2) * 0.5) * w, y, (i + 1 + (row % 2) * 0.5) * w, y + h); }
      else { let x = R() * S; for (const w of fillSpan(R, S, D.bw[0], D.bw[1])) { push(x, y, x + w, y + h); x += w; } }
      y += h; row++;
    }
  } else if (D.kind === 'sheet') {
    const n = Math.round(S / D.bw), m = Math.round(S / D.ch), w = S / n, h = S / m;
    for (let i = 0; i < n; i++) { const off = (i % 2) * h * 0.5; for (let j = 0; j < m; j++) push(i * w, j * h + off, (i + 1) * w, (j + 1) * h + off); }
  } else if (D.kind === 'planks') {
    let x = 0;
    for (const w of fillSpan(R, S, D.bw[0], D.bw[1])) { const off = R() * S; const a = R.range(1.5, 2.5); push(x, off, x + w, off + a); push(x, off + a, x + w, off + S); x += w; }
  }
  // normalise origins into [0,S)
  const blocks = new Float32Array(B), n = blocks.length / 5;
  for (let i = 0; i < n; i++) {
    const o = i * 5;
    const sx = Math.floor(blocks[o] / S) * S, sy = Math.floor(blocks[o + 1] / S) * S;
    blocks[o] -= sx; blocks[o + 2] -= sx; blocks[o + 1] -= sy; blocks[o + 3] -= sy;
  }
  const L = { name, index: LAYOUT_NAMES.indexOf(name), ...D, blocks, count: n };
  cache.set(name, L);
  return L;
}

/** Rasterise block indices into an N x N grid (row 0 = y 0). */
export function rasterIds(L, N) {
  const ids = new Uint16Array(N * N), k = N / L.size, b = L.blocks;
  for (let i = 0; i < L.count; i++) {
    const o = i * 5;
    const x0 = Math.round(b[o] * k), x1 = Math.round(b[o + 2] * k), y0 = Math.round(b[o + 1] * k), y1 = Math.round(b[o + 3] * k);
    for (let y = y0; y < y1; y++) { const row = (((y % N) + N) % N) * N; for (let x = x0; x < x1; x++) ids[row + (((x % N) + N) % N)] = i; }
  }
  return ids;
}
