// Procedural surfaces and line icons for the overlay, in the manner of the full game's interface.

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise(seed, P = 64) {
  const R = rng(seed), g = Float32Array.from({ length: P * P }, R);
  const n = (x, y, p) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = xi % p, x1 = (xi + 1) % p, y0 = (yi % p) * P, y1 = ((yi + 1) % p) * P;
    const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (u, v, base, oct) => { let s = 0, a = 0.5, t = 0, p = base; for (let i = 0; i < oct; i++) { s += n(u * p, v * p, Math.min(p, P)) * a; t += a; a *= 0.5; p *= 2; } return s / t; };
}
function paint(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data, o = [0, 0, 0];
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { fn(i / w, j / h, o, i, j); d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = 255; }
  x.putImageData(img, 0, 0);
  return `url(${c.toDataURL('image/jpeg', 0.85)})`;
}
export function paintTextures() {
  const N = noise(3), M = noise(8), R = rng(5);
  const rows = new Float32Array(256); let acc = 0.5; for (let j = 0; j < 256; j++) { acc = (acc + (R() - 0.5) * 0.5) * 0.8 + 0.1; rows[j] = acc; }
  const wood = paint(256, 256, (u, v, o) => {
    const vv = v + (N(u, v, 2, 3) - 0.5) * 0.06 + 1, band = M(u, (vv * 4) % 1, 4, 3);
    const ring = Math.pow(Math.abs(Math.sin((vv * 9 + band * 1.5) * Math.PI)), 6), streak = rows[Math.floor(vv * 256) & 255];
    const t = 0.5 + (band - 0.5) * 0.9 + (streak - 0.5) * 0.35 - ring * 0.18 + (R() - 0.5) * 0.06;
    o[0] = 22 + t * 26; o[1] = 14 + t * 16; o[2] = 9 + t * 10;
  });
  const A = noise(7), B = noise(18);
  const paper = paint(320, 320, (u, v, o) => {
    const a = A(u, v, 3, 4), b = B(u, v, 12, 2), e = Math.min(u, v, 1 - u, 1 - v);
    let burn = Math.max(0, 1 - (e + (a - 0.5) * 0.08 + (b - 0.5) * 0.03) / 0.09); burn = burn * burn * 0.62;
    const s = (a - 0.5) * 70 + (b - 0.5) * 26 + (R() - 0.5) * 8 - ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 30;
    o[0] = 222 + s * 0.8 - burn * 95; o[1] = 203 + s - burn * 105; o[2] = 164 + s * 1.2 - burn * 100;
  });
  return { wood, paper };
}

export const corner = (rot) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><g transform='rotate(${rot} 14 14)' fill='none' stroke='#b8955a' stroke-width='1.1'><path d='M2 26V8Q2 2 8 2h18'/><path d='M6 18V10q0-4 4-4h8' opacity='.6'/><path d='M6 6l3 0-3 3z' fill='#b8955a'/><circle cx='11' cy='11' r='1.2' fill='#b8955a' stroke='none'/></g></svg>`)}")`;

export const flourish = `<svg class="orn" viewBox="0 0 320 16" fill="none" stroke="currentColor" stroke-width="1"><path d="M10 8h128M182 8h128" opacity=".7"/><path d="M160 2l6 6-6 6-6-6z"/><path d="M150 8c-6-6-12-6-16 0 4 6 10 6 16 0zM170 8c6-6 12-6 16 0-4 6-10 6-16 0z" opacity=".8"/><circle cx="160" cy="8" r="1.6" fill="currentColor" stroke="none"/></svg>`;

export const ICONS = {
  lumos: '<path d="M4 20L14 10"/><circle cx="16" cy="8" r="2.2"/><path d="M16 2.5v1.6M21.5 8h-1.6M19.9 4.1l-1.1 1.1M12.1 4.1l1.1 1.1M19.9 11.9l-1.1-1.1"/>',
  patronus: '<path d="M2.5 9c3.5-3.5 7-2 9.5 3 2.5-5 6-6.5 9.5-3-3.5-.5-6.5 1.5-9.5 6-3-4.5-6-6.5-9.5-6z"/><path d="M12 12c0-3 .5-5 2.5-6.5M12 15l-1.5 6M12 15l1.5 6"/>',
  lumina: '<circle cx="8" cy="9" r="1.8"/><circle cx="16" cy="6.5" r="1.2"/><circle cx="15" cy="15" r="2.2"/><circle cx="7" cy="17.5" r="1"/><path d="M10 10.5c1.5 1 2 2 3 3M4 13c1-5 5-9 10-9.5" opacity=".6"/>',
  runes: '<circle cx="12" cy="12" r="9"/><path d="M12 4.5l6.5 11.2h-13z"/><path d="M12 9v9" opacity=".7"/>',
  ventus: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12.5h15a3 3 0 1 1-3 3"/><path d="M5 17h6"/>',
  tempestas: '<path d="M7 15H6.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 16.8 6.5 4.3 4.3 0 0 1 17.5 15H17"/><path d="M12.5 11l-3 5h4l-2.5 5.5"/>',
  incendio: '<path d="M12 21c-4 0-6.5-2.8-6.5-6.3 0-3 2-4.7 3-7.2.8 1.3 1.3 2.2 1.5 3.5 1.5-2.5 2.5-5 1.5-8 4 2.5 7 7 7 11.5 0 3.7-2.7 6.5-6.5 6.5z"/><path d="M12 21c-1.7-.8-2.5-2.2-2.5-3.6 0-1.6 1.5-2.6 2.5-4.4 1 1.8 2.5 2.8 2.5 4.4 0 1.4-.8 2.8-2.5 3.6z" opacity=".7"/>',
  fireworks: '<path d="M12 3v4M12 15v4M4 11h4M16 11h4M6.3 5.3l2.8 2.8M14.9 13.9l2.8 2.8M17.7 5.3l-2.8 2.8M9.1 13.9l-2.8 2.8"/><path d="M12 19v3" opacity=".5"/>',
  clear: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
};
