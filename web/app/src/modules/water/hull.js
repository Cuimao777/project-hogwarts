// Parametric hull lines shared by the boat model, buoyancy and the water exclusion test.
// Local frame: +Z bow, +Y up, +X port (left when facing the bow), origin on the design waterline amidships.

export const HULL = { half: 2.3, beam: 0.78, keel: -0.25, sheer: 0.42, skin: 0.016 };

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// t: 0 stern .. 1 bow
export function halfBreadth(t) {
  if (t >= 0.45) { const u = Math.min(1, (t - 0.45) / 0.55); return HULL.beam * Math.pow(Math.max(0, 1 - Math.pow(u, 2.0)), 0.78); }
  const a = (0.45 - t) / 0.45; return HULL.beam * (1 - 0.56 * Math.pow(a, 2.2));
}
export function sheerY(t) {
  const u = t - 0.42;
  return u > 0 ? HULL.sheer + 0.75 * u * u + 0.16 * Math.pow(u / 0.58, 5) : HULL.sheer + 0.62 * u * u;
}
export function keelY(t) {
  let y = HULL.keel;
  if (t > 0.7) { const u = (t - 0.7) / 0.3; y += 0.5 * Math.pow(u, 2.8); }
  if (t < 0.3) { const u = (0.3 - t) / 0.3; y += 0.17 * u * u; }
  return y;
}
export const vee = (t) => ss(0.55, 0.95, t);
/** Normalised half breadth at normalised height h (0 keel .. 1 sheer). Invertible-friendly closed form. */
export function profile(t, h) {
  const v = vee(t), aft = ss(0.3, 0.0, t);
  const p = 2.6 - 1.3 * v - 0.5 * aft, q = 0.62 + 0.5 * v + 0.25 * aft;
  const x = Math.pow(Math.max(0, 1 - Math.pow(1 - h, p)), q);
  return x * (0.94 + 0.06 * h + 0.05 * v * h * h);
}
/** Fore-and-aft rake: the stem and transom lean outward with height. */
export function rake(t) { return 0.16 * ss(0.75, 1, t) - 0.16 * ss(0.25, 0, t); }
export const tToZ = (t) => (t * 2 - 1) * HULL.half;
export const zToT = (z) => (z / HULL.half) * 0.5 + 0.5;

/** Point on the moulded surface. */
export function hullPoint(t, h) {
  const k = keelY(t), s = sheerY(t);
  return [halfBreadth(t) * profile(t, h), k + (s - k) * h, tToZ(t) + rake(t) * h];
}
/** Half breadth at station t and absolute height y. */
export function breadthAt(t, y) {
  const k = keelY(t), s = sheerY(t);
  if (y <= k) return 0;
  return halfBreadth(t) * profile(t, Math.min(1, (y - k) / (s - k)));
}
export function section(t, s) { const p = hullPoint(t, s); return [p[0], p[1]]; }

const f = (v) => v.toFixed(4);
// Inner volume for masking water inside the hull. Mirrors the functions above.
export const HULL_WGSL = /* wgsl */`
fn lkHullB(t: f32) -> f32 {
  if (t >= 0.45) { let u = min(1.0, (t - 0.45) / 0.55); return ${f(HULL.beam)} * pow(max(0.0, 1.0 - u * u), 0.78); }
  let a = (0.45 - t) / 0.45; return ${f(HULL.beam)} * (1.0 - 0.56 * pow(a, 2.2));
}
fn lkHullS(t: f32) -> f32 {
  let u = t - 0.42;
  if (u > 0.0) { let w = u / 0.58; let w2 = w * w; return ${f(HULL.sheer)} + 0.75 * u * u + 0.16 * w2 * w2 * w; }
  return ${f(HULL.sheer)} + 0.62 * u * u;
}
fn lkHullK(t: f32) -> f32 {
  var y = ${f(HULL.keel)};
  if (t > 0.7) { y += 0.5 * pow((t - 0.7) / 0.3, 2.8); }
  if (t < 0.3) { let u = (0.3 - t) / 0.3; y += 0.17 * u * u; }
  return y;
}
fn lkHullInside(l: vec3f, inset: f32) -> bool {
  if (l.y > 1.1 || l.y < -0.3) { return false; }
  var t = clamp(l.z / ${f(HULL.half)} * 0.5 + 0.5, 0.0, 1.0);
  var k = lkHullK(t); var s = lkHullS(t);
  var h = clamp((l.y - k) / (s - k), 0.0, 1.0);
  let rk = 0.16 * smoothstep(0.75, 1.0, t) - 0.16 * (1.0 - smoothstep(0.0, 0.25, t));
  t = (l.z - rk * h) / ${f(HULL.half)} * 0.5 + 0.5;
  if (t < 0.006 || t > 0.995) { return false; }
  k = lkHullK(t); s = lkHullS(t);
  if (l.y < k + inset || l.y > s + 0.25) { return false; }
  h = clamp((l.y - k) / (s - k), 0.0, 1.0);
  let v = smoothstep(0.55, 0.95, t); let aft = 1.0 - smoothstep(0.0, 0.3, t);
  let p = 2.6 - 1.3 * v - 0.5 * aft; let q = 0.62 + 0.5 * v + 0.25 * aft;
  let x = pow(max(0.0, 1.0 - pow(max(1.0 - h, 1e-4), p)), q) * (0.94 + 0.06 * h + 0.05 * v * h * h);
  return abs(l.x) < lkHullB(t) * x - inset;
}`;
