export { v3, lerp, smoothstep, saturate, clamp, m4, rng } from '../../engine/math.js';
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
export const sat = (c, s) => { const l = lum(c); return [Math.max(0, l + (c[0] - l) * s), Math.max(0, l + (c[1] - l) * s), Math.max(0, l + (c[2] - l) * s)]; };
export const norm1 = (c) => { const m = Math.max(c[0], c[1], c[2], 1e-9); return [c[0] / m, c[1] / m, c[2] / m]; };
