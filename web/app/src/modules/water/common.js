// WGSL shared by every water pass. Group 1 layout is fixed (see COMMON_SPEC).
import { U_WGSL } from './util.js';
import { WAVES_WGSL } from './waves.js';
import { CASC_MSS } from './fft.js';
import { HULL_WGSL } from './hull.js';
import { HORIZON_WGSL } from './horizon.js';

export const COMMON_SPEC = ['u', 't', 'ta', 'ta', 'ta', 'ta', 't', 't', 'smp'];

export const commonWGSL = (harbourWGSL, group = 1) => U_WGSL + /* wgsl */`
@group(${group}) @binding(0) var<uniform> lkU: LkU;
@group(${group}) @binding(1) var lkFieldT: texture_2d<f32>;
@group(${group}) @binding(2) var lkSlopeT: texture_2d_array<f32>;
@group(${group}) @binding(3) var lkAuxT: texture_2d_array<f32>;
@group(${group}) @binding(4) var lkBakeT: texture_2d_array<f32>;
@group(${group}) @binding(5) var lkCaustT: texture_2d_array<f32>;
@group(${group}) @binding(6) var lkSimA: texture_2d<f32>;
@group(${group}) @binding(7) var lkSimB: texture_2d<f32>;
@group(${group}) @binding(8) var lkAniso: sampler;
const LK_MSS: f32 = ${CASC_MSS};

fn lkField(p: vec2f) -> vec4f { return textureSampleLevel(lkFieldT, linearClamp, (p - lkU.field.xy) * lkU.field.zw, 0.0); }
fn lkBake(uv: vec2f, l: i32, lod: f32) -> vec4f { return textureSampleLevel(lkBakeT, linearRepeat, uv, l, lod); }
fn lkSat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
` + harbourWGSL + WAVES_WGSL + HULL_WGSL + HORIZON_WGSL + /* wgsl */`

fn lkSimMask(p: vec2f, s: vec4f) -> f32 {
  if (s.w < 0.5) { return 0.0; }
  let r = abs(p - s.xy) * s.z;
  return 1.0 - smoothstep(0.40, 0.48, max(r.x, r.y));
}
fn lkRipple(p: vec2f) -> vec4f {
  let m = lkSimMask(p, lkU.simA); if (m <= 0.0) { return vec4f(0.0); }
  return textureSampleLevel(lkSimA, linearRepeat, p * lkU.simA.z, 0.0) * m;
}
fn lkWake(p: vec2f) -> vec4f {
  let m = lkSimMask(p, lkU.simB); if (m <= 0.0) { return vec4f(0.0); }
  return textureSampleLevel(lkSimB, linearRepeat, p * lkU.simB.z, 0.0) * m;
}

// ---- dry volumes ----
fn lkDryLocal(p: vec3f, i: i32) -> vec3f {
  let a = lkU.dry[i * 2]; let r = p - a.xyz; let c = cos(a.w); let s = sin(a.w);
  return vec3f(r.x * c - r.z * s, r.y, r.x * s + r.z * c);
}
fn lkInDry(p: vec3f) -> bool {
  let n = i32(lkU.counts.w);
  for (var i = 0; i < n; i++) {
    let b = lkU.dry[i * 2 + 1]; let l = lkDryLocal(p, i);
    if (abs(l.y) > b.y) { continue; }
    if (b.w > 0.5) { if (length(l.xz) < b.x) { return true; } }
    else if (abs(l.x) < b.x && abs(l.z) < b.z) { return true; }
  }
  return false;
}
// distance along the ray at which it leaves the union of dry boxes (0 if it starts outside)
fn lkDryExit(ro: vec3f, rd: vec3f) -> f32 {
  let n = i32(lkU.counts.w);
  var t = 0.0;
  for (var it = 0; it < 4; it++) {
    var best = t;
    for (var i = 0; i < n; i++) {
      let a = lkU.dry[i * 2]; let b = lkU.dry[i * 2 + 1];
      let c = cos(a.w); let s = sin(a.w);
      let o = lkDryLocal(ro, i);
      let d = vec3f(rd.x * c - rd.z * s, rd.y, rd.x * s + rd.z * c);
      let inv = 1.0 / select(d, vec3f(1e-6), abs(d) < vec3f(1e-6));
      let t0 = (-b.xyz - o) * inv; let t1 = (b.xyz - o) * inv;
      let tn = min(t0, t1); let tf = max(t0, t1);
      let e = max(max(tn.x, tn.y), tn.z); let x = min(min(tf.x, tf.y), tf.z);
      if (e <= t + 0.05 && x > best) { best = x; }
    }
    if (best <= t) { break; }
    t = best;
  }
  return t;
}

// ---- hull exclusion ----
fn lkInHullI(p: vec3f, inset: f32) -> bool {
  let n = i32(lkU.counts.z);
  for (var i = 0; i < n; i++) {
    let a = lkU.hulls[i * 2]; let b = lkU.hulls[i * 2 + 1];
    let r = p - a.xyz;
    if (dot(r.xz, r.xz) > b.x * b.x * 1.3) { continue; }
    let c = cos(a.w); let s = sin(a.w);
    // inverse of R = Ry*Rx*Rz
    var l = vec3f(r.x * c - r.z * s, r.y, r.x * s + r.z * c);
    let cp = cos(b.z); let sp = sin(b.z);
    l = vec3f(l.x, l.y * cp + l.z * sp, -l.y * sp + l.z * cp);
    let cr = cos(b.w); let sr = sin(b.w);
    l = vec3f(l.x * cr + l.y * sr, -l.x * sr + l.y * cr, l.z);
    if (lkHullInside(l, inset)) { return true; }
  }
  return false;
}
fn lkInHull(p: vec3f) -> bool { return lkInHullI(p, 0.008); }

// ---- water optics ----
fn lkHG(mu: f32, g: f32) -> f32 { let g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }

// Downwelling light remaining at depth d (art-directed so the deep zones stay legible).
fn lkDown(d: f32) -> vec3f {
  let k = lkU.downK.rgb;
  let dd = max(d, 0.0);
  return exp(-k * (dd / (1.0 + dd * 0.022)));
}
fn lkSun2Surf(p: vec3f) -> vec2f {
  let L = lkU.lightDirW.xyz; let d = max(lkU.time.z - p.y, 0.0);
  return p.xz + L.xz / max(L.y, 0.2) * d;
}
fn lkCaustic(p: vec3f, lod: f32) -> vec3f {
  let q = lkSun2Surf(p);
  let d = max(lkU.time.z - p.y, 0.0);
  let uv = q / 6.5;
  let l = lod + clamp(d * 0.12 - 0.2, 0.0, 4.0);
  let o = vec2f(0.0012, 0.0008) * (1.0 + d * 0.1);
  let c = vec3f(textureSampleLevel(lkCaustT, linearRepeat, uv + o, 0, l).r, textureSampleLevel(lkCaustT, linearRepeat, uv, 0, l).r, textureSampleLevel(lkCaustT, linearRepeat, uv - o, 0, l).r);
  let c2 = textureSampleLevel(lkCaustT, linearRepeat, vec2f(q.y, -q.x) / 8.9 + 0.31, 0, l + 0.5).r;
  return c * (0.55 + 0.45 * c2);
}
`;
