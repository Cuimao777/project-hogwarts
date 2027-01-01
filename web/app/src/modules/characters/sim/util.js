export { rng, hashString, hash2, clamp, lerp, saturate, smoothstep, damp } from '../../../engine/math.js';

export const TAU = Math.PI * 2;
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const turnTo = (a, b, maxStep) => { const d = wrapAngle(b - a); return Math.abs(d) <= maxStep ? b : wrapAngle(a + Math.sign(d) * maxStep); };
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function fmtHour(h) {
  h = ((h % 24) + 24) % 24;
  let H = Math.floor(h), M = Math.round((h - H) * 60);
  if (M === 60) { H = (H + 1) % 24; M = 0; }
  return `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`;
}

export function hashf(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function weighted(r, items, w = (i) => i.w) {
  let t = 0; for (const i of items) t += Math.max(0, w(i));
  if (t <= 0) return items[0];
  let x = r() * t;
  for (const i of items) { x -= Math.max(0, w(i)); if (x <= 0) return i; }
  return items[items.length - 1];
}

export const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
