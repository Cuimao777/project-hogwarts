export const PAINT_COMMON = /* wgsl */`
const PI = 3.14159265;
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.3, 0.59, 0.11)); }
fn h11(p: f32) -> f32 { var x = fract(p * 0.1031); x *= x + 33.33; x *= x + x; return fract(x); }
fn h12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn h13(p: vec3f) -> f32 { var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
fn h22(p: vec2f) -> vec2f { var p3 = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
fn vn2(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2f(1, 0)), u.x), mix(h12(i + vec2f(0, 1)), h12(i + vec2f(1, 1)), u.x), u.y);
}
fn vn3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(h13(i), h13(i + vec3f(1, 0, 0)), u.x), mix(h13(i + vec3f(0, 1, 0)), h13(i + vec3f(1, 1, 0)), u.x), u.y);
  let b = mix(mix(h13(i + vec3f(0, 0, 1)), h13(i + vec3f(1, 0, 1)), u.x), mix(h13(i + vec3f(0, 1, 1)), h13(i + vec3f(1, 1, 1)), u.x), u.y);
  return mix(a, b, u.z);
}
fn fbm(p0: vec2f, o: i32) -> f32 {
  var p = p0; var a = 0.5; var s = 0.0; var n = 0.0;
  for (var i = 0; i < o; i++) { s += a * vn2(p); n += a; a *= 0.5; p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 17.1; }
  return s / n;
}
fn fbm3(p0: vec3f, o: i32) -> f32 {
  var p = p0; var a = 0.5; var s = 0.0; var n = 0.0;
  for (var i = 0; i < o; i++) { s += a * vn3(p); n += a; a *= 0.5; p = p * 2.03 + vec3f(17.1, 3.7, 9.2); }
  return s / n;
}
fn rot(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }
fn sdE(p: vec3f, r: vec3f) -> f32 { let k0 = length(p / r); let k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-5); }
fn sdCap(p: vec3f, a: vec3f, b: vec3f, r0: f32, r1: f32) -> f32 {
  let pa = p - a; let ba = b - a; let h = sat(dot(pa, ba) / dot(ba, ba));
  return length(pa - ba * h) - mix(r0, r1, h);
}
fn sdBox(p: vec3f, b: vec3f, r: f32) -> f32 { let q = abs(p) - b + r; return length(max(q, vec3f(0))) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
fn sdTor(p: vec3f, R: f32, r: f32) -> f32 { return length(vec2f(length(p.xz) - R, p.y)) - r; }
fn g2(p: vec2f, c: vec2f, r: vec2f) -> f32 { let d = (p - c) / r; return exp(-dot(d, d)); }
`;
