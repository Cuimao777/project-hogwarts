// Camera pipeline: TAA, motion blur, bokeh depth of field, histogram auto exposure,
// physically-weighted bloom, filmic tonemapping and per-look grading.
import { groups, all } from './common.js';
import { mix, lerp, clamp } from './util.js';

const HEAD = /* wgsl */`
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn ign2(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
`;

// ------------------------------------------------------------------ TAA
const TAA = HEAD + /* wgsl */`
struct TU { a: vec4f, b: vec4f, reproj: mat4x4f, invVP: mat4x4f };
// a: w, h, 1/w, 1/h   b: blend, reset, exposure, sharpen-independent
@group(0) @binding(0) var<uniform> U: TU;
@group(0) @binding(1) var cur: texture_2d<f32>;
@group(0) @binding(2) var hist: texture_2d<f32>;
@group(0) @binding(3) var depthT: texture_depth_2d;
@group(0) @binding(4) var smp: sampler;
@group(0) @binding(5) var outH: texture_storage_2d<rgba16float, write>;
@group(0) @binding(6) var outC: texture_storage_2d<rgba16float, write>;

fn tm(c: vec3f) -> vec3f { let e = c * U.b.z; return e / (1.0 + max(e.r, max(e.g, e.b))); }
fn itm(c: vec3f) -> vec3f { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3) / U.b.z; }
fn ycc(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn rgb(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
fn ld(p: vec2i) -> vec3f { var c = textureLoad(cur, clamp(p, vec2i(0), vec2i(U.a.xy) - 1), 0).rgb; if (any(c != c)) { c = vec3f(0.0); } return ycc(tm(clamp(c, vec3f(0.0), vec3f(6e4)))); }
fn catmull(uv: vec2f) -> vec4f {
  let sp = uv * U.a.xy; let tc = floor(sp - 0.5) + 0.5; let f = sp - tc;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let t12 = (tc + w2 / w12) * U.a.zw; let t0 = (tc - 1.0) * U.a.zw; let t3 = (tc + 2.0) * U.a.zw;
  var r = textureSampleLevel(hist, smp, vec2f(t12.x, t0.y), 0.0) * (w12.x * w0.y);
  r += textureSampleLevel(hist, smp, vec2f(t0.x, t12.y), 0.0) * (w0.x * w12.y);
  r += textureSampleLevel(hist, smp, t12, 0.0) * (w12.x * w12.y);
  r += textureSampleLevel(hist, smp, vec2f(t3.x, t12.y), 0.0) * (w3.x * w12.y);
  r += textureSampleLevel(hist, smp, vec2f(t12.x, t3.y), 0.0) * (w12.x * w3.y);
  let ws = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(r / ws, vec4f(0.0));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let dim = vec2i(U.a.xy);
  if (any(p >= dim)) { return; }
  let c0 = ld(p);
  var m1 = vec3f(0.0); var m2 = vec3f(0.0); var mn = c0; var mx = c0;
  var dmax = -1.0; var dp = p;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = clamp(p + vec2i(x, y), vec2i(0), dim - 1);
    let c = ld(q); m1 += c; m2 += c * c; mn = min(mn, c); mx = max(mx, c);
    let d = textureLoad(depthT, q, 0); if (d > dmax) { dmax = d; dp = q; }
  } }
  m1 /= 9.0; let sd = sqrt(max(m2 / 9.0 - m1 * m1, vec3f(0.0)));
  let uv = (vec2f(p) + 0.5) * U.a.zw;
  var outc = c0; var age = 1.0;
  if (U.b.y < 0.5) {
    let duv = (vec2f(dp) + 0.5) * U.a.zw;
    let ndc = vec4f(duv.x * 2.0 - 1.0, 1.0 - duv.y * 2.0, max(dmax, 1e-7), 1.0);
    let pc = U.reproj * ndc;
    let puv = vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5);
    let vel = puv - duv; let huv = uv + vel;
    if (pc.w > 0.0 && all(huv > vec2f(0.0)) && all(huv < vec2f(1.0))) {
      let speed = length(vel * U.a.xy);
      var h4: vec4f;
      if (speed < 0.01) { h4 = textureLoad(hist, p, 0); } else { h4 = catmull(huv); }
      var h = ycc(tm(h4.rgb));
      let still = 1.0 - saturate(speed * 0.5);
      let g = mix(1.0, 1.6, still) * U.b.w;
      let lo = max(m1 - sd * g, mn - sd * 0.5 * still); let hi = min(m1 + sd * g, mx + sd * 0.5 * still);
      // clip toward the box centre
      let ctr = (lo + hi) * 0.5; let ext = (hi - lo) * 0.5 + 1e-5;
      let v = h - ctr; let a = abs(v / ext); let ma = max(a.x, max(a.y, a.z));
      if (ma > 1.0) { h = ctr + v / ma; }
      age = min(h4.a + 1.0, 32.0);
      let alpha = max(mix(U.b.x * 2.0, U.b.x, still), 1.0 / age);
      outc = mix(h, c0, alpha);
    }
  }
  let o = max(itm(max(rgb(outc), vec3f(0.0))), vec3f(0.0));
  textureStore(outH, p, vec4f(o, age));
  textureStore(outC, p, vec4f(o, 1.0));
}`;

// ------------------------------------------------------------------ motion blur
const MB = HEAD + /* wgsl */`
struct MU { a: vec4f, b: vec4f, reproj: mat4x4f };
@group(0) @binding(0) var<uniform> U: MU;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var depthT: texture_depth_2d;
@group(0) @binding(3) var smp: sampler;
fn velAt(uv: vec2f, d: f32) -> vec2f {
  let pc = U.reproj * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, max(d, 1e-7), 1.0);
  if (pc.w <= 0.0) { return vec2f(0.0); }
  var v = (uv - vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5)) * U.b.x;
  let l = length(v * U.a.xy); let mx = U.a.y * 0.04;
  if (l > mx) { v *= mx / l; }
  return v;
}
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let d0 = textureLoad(depthT, vec2i(i.pos.xy), 0);
  let v = velAt(i.uv, d0);
  let c0 = textureSampleLevel(src, smp, i.uv, 0.0).rgb;
  if (length(v * U.a.xy) < 0.75) { return vec4f(c0, 1.0); }
  let j = ign2(i.pos.xy + U.b.y);
  var acc = c0; var ws = 1.0;
  for (var k = 0; k < 20; k++) {
    let t = (f32(k) + j) / 20.0 - 0.5;
    let uv = clamp(i.uv + v * t, vec2f(0.001), vec2f(0.999));
    let d = textureLoad(depthT, vec2i(uv * U.a.xy), 0);
    // reject foreground samples that move differently
    let w = select(1.0, saturate(length(velAt(uv, d) * U.a.xy) / max(length(v * U.a.xy), 1e-3)), d > d0 * 1.05);
    acc += textureSampleLevel(src, smp, uv, 0.0).rgb * w; ws += w;
  }
  return vec4f(acc / ws, 1.0);
}`;

// ------------------------------------------------------------------ DOF
const DOFC = HEAD + /* wgsl */`
struct DU { a: vec4f, b: vec4f, c: vec4f }; // a: focus, fstop, focal, sensor  b: w, h (full), near, maxCoc(px)  c: blades, exposure, frame
@group(0) @binding(0) var<uniform> U: DU;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var depthT: texture_depth_2d;
@group(0) @binding(3) var smp: sampler;
fn zAt(uv: vec2f) -> f32 { return U.b.z / max(textureLoad(depthT, vec2i(clamp(uv, vec2f(0.0), vec2f(0.9999)) * U.b.xy), 0), 1e-9); }
fn coc(z: f32) -> f32 {
  let f = U.a.z; let S = max(U.a.x, f * 1.05);
  let c = (f * f) / (U.a.y * (S - f)) * (z - S) / z;
  return clamp(c / U.a.w * U.b.y * 0.5, -U.b.w, U.b.w); // radius in full-res pixels
}
`;
const DOF_PRE = DOFC + /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let t = 0.5 / U.b.xy; var acc = vec3f(0.0); var ws = 0.0; var cc = 0.0;
  for (var k = 0; k < 4; k++) {
    let uv = i.uv + vec2f(f32(k & 1) - 0.5, f32(k >> 1) - 0.5) * t * 2.0;
    let c = min(textureSampleLevel(src, smp, uv, 0.0).rgb, vec3f(200.0 / U.c.y));
    let z = coc(zAt(uv));
    let w = 1.0 / (1.0 + lum(c) * U.c.y * 0.1);
    acc += c * w; ws += w;
    if (abs(z) > abs(cc)) { cc = z; }
  }
  return vec4f(acc / ws, cc);
}`;
// tile max of near coc, then dilate
const DOF_TILE = DOFC + /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let dim = vec2i(textureDimensions(src)); let b = vec2i(i.pos.xy) * 8;
  var n = 0.0; var f = 0.0;
  for (var y = 0; y < 8; y++) { for (var x = 0; x < 8; x++) { let c = textureLoad(src, min(b + vec2i(x, y), dim - 1), 0).a; n = max(n, -c); f = max(f, c); } }
  return vec4f(n, f, 0.0, 1.0);
}`;
const DOF_DIL = DOFC + /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let dim = vec2i(textureDimensions(src)); let b = vec2i(i.pos.xy);
  var n = 0.0; let f = textureLoad(src, b, 0).g;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let c = textureLoad(src, clamp(b + vec2i(x, y), vec2i(0), dim - 1), 0).r;
    if (c > (max(abs(f32(x)), abs(f32(y))) - 1.0) * 16.0) { n = max(n, c); }
  } }
  return vec4f(n, f, 0.0, 1.0);
}`;
const DOF_GATHER = DOFC + /* wgsl */`
@group(0) @binding(4) var tiles: texture_2d<f32>;
struct GO { @location(0) far: vec4f, @location(1) near: vec4f };
fn bokeh(k: i32, n: i32, rot: f32) -> vec2f {
  let r = sqrt((f32(k) + 0.5) / f32(n)); let a = f32(k) * 2.39996 + rot;
  // polygonal aperture
  let seg = 6.2831853 / U.c.x; let pa = (a + 0.3) % seg - seg * 0.5;
  let poly = mix(1.0, cos(seg * 0.5) / cos(pa), 0.7);
  return vec2f(cos(a), sin(a)) * r * poly;
}
@fragment fn fs(i: FullscreenOut) -> GO {
  var o: GO;
  let c = textureSampleLevel(src, smp, i.uv, 0.0);
  let tl = textureSampleLevel(tiles, smp, i.uv, 0.0).rg;
  let px = 1.0 / U.b.xy; let rot = ign2(i.pos.xy) * 6.283;
  let N = 48;
  // far field
  let cf = max(c.a, 0.0);
  if (cf > 0.5) {
    var acc = c.rgb; var ws = 1.0;
    for (var k = 0; k < N; k++) {
      let b = bokeh(k, N, rot) * cf;
      let s = textureSampleLevel(src, smp, i.uv + b * px, 0.0);
      let w = saturate(s.a - length(b) + 1.0);
      acc += s.rgb * w; ws += w;
    }
    o.far = vec4f(acc / ws, saturate(cf - 0.5));
  } else { o.far = vec4f(c.rgb, 0.0); }
  // near field
  let cn = tl.r;
  o.near = vec4f(0.0);
  if (cn > 0.5) {
    var acc = vec3f(0.0); var ws = 0.0; var cov = 0.0;
    for (var k = 0; k < N; k++) {
      let b = bokeh(k, N, rot) * cn;
      let s = textureSampleLevel(src, smp, i.uv + b * px, 0.0);
      let sc = -s.a;
      let w = saturate(sc - length(b) + 1.0) * step(0.5, sc);
      acc += s.rgb * w; ws += w;
      cov += w * min((cn * cn) / max(sc * sc, 1.0), 4.0);
    }
    if (ws > 0.0) { let a = saturate(cov / f32(N) * 1.6); o.near = vec4f(acc / ws * a, a); }
  }
  return o;
}`;
const DOF_COMP = DOFC + /* wgsl */`
@group(0) @binding(4) var farT: texture_2d<f32>;
@group(0) @binding(5) var nearT: texture_2d<f32>;
fn tent(t: texture_2d<f32>, uv: vec2f) -> vec4f {
  let o = 0.75 / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, smp, uv + o, 0.0) + textureSampleLevel(t, smp, uv - o, 0.0) + textureSampleLevel(t, smp, uv + vec2f(o.x, -o.y), 0.0) + textureSampleLevel(t, smp, uv + vec2f(-o.x, o.y), 0.0)) * 0.25;
}
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  var c = textureSampleLevel(src, smp, i.uv, 0.0).rgb;
  let cc = coc(zAt(i.uv));
  let f = tent(farT, i.uv); let n = tent(nearT, i.uv);
  c = mix(c, f.rgb, saturate((cc - 0.5) / 1.5));
  c = c * (1.0 - n.a) + n.rgb;
  return vec4f(c, 1.0);
}`;

// ------------------------------------------------------------------ exposure
const EXPO_U = /* wgsl */`
struct EU { a: vec4f, b: vec4f, c: vec4f };
// a: base exposure (no bias), bias mul, dt, adapt speed   b: strength, min corr (ev), max corr (ev), key   c: snap, hold, 0, 0
`;
const K_HIST = HEAD + EXPO_U + /* wgsl */`
@group(0) @binding(0) var<uniform> U: EU;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> hist: array<atomic<u32>, 128>;
var<workgroup> lh: array<atomic<u32>, 128>;
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li < 128u) { atomicStore(&lh[li], 0u); }
  workgroupBarrier();
  let uv = (vec2f(id.xy) + 0.5) / vec2f(256.0, 144.0);
  if (uv.y < 1.0) {
    let dim = vec2f(textureDimensions(src));
    let c = textureLoad(src, vec2i(uv * dim), 0).rgb;
    let l = lum(c);
    if (l == l) {
      let b = u32(clamp((log2(max(l, 1e-6)) + 16.0) / 24.0 * 127.0, 0.0, 127.0));
      let q = (uv - vec2f(0.5, 0.55)) * vec2f(1.0, 1.2);
      let w = u32(1.0 + 7.0 * saturate(1.0 - dot(q, q) * 2.5));
      atomicAdd(&lh[b], w);
    }
  }
  workgroupBarrier();
  if (li < 128u) { let v = atomicLoad(&lh[li]); if (v > 0u) { atomicAdd(&hist[li], v); } }
}`;
const K_ADAPT = EXPO_U + /* wgsl */`
@group(0) @binding(0) var<uniform> U: EU;
@group(0) @binding(1) var<storage, read_write> hist: array<u32, 128>;
@group(0) @binding(2) var<storage, read_write> ex: array<vec4f, 2>; // [0] x final exposure, y adapted ev corr, z init, w avg log lum
@compute @workgroup_size(1) fn main() {
  var tot = 0.0; for (var i = 1; i < 128; i++) { tot += f32(hist[i]); }
  let lo = tot * 0.15; let hi = tot * 0.85;
  var run = 0.0; var s = 0.0; var ws = 0.0;
  for (var i = 0; i < 128; i++) {
    let h = f32(hist[i]); hist[i] = 0u;
    if (i == 0) { continue; }
    let take = max(min(run + h, hi) - max(run, lo), 0.0); run += h;
    s += take * ((f32(i) + 0.5) / 127.0 * 24.0 - 16.0); ws += take;
  }
  var e = ex[0];
  let avg = select(e.w, s / ws, ws > 0.0);
  let measured = avg + log2(U.a.x);
  var corr = clamp((log2(U.b.w) - measured) * U.b.x, U.b.y, U.b.z);
  if (ws <= 0.0) { corr = 0.0; }
  var cur = e.y;
  if (e.z < 0.5 || U.c.x > 0.5) { cur = corr; }
  else if (U.c.y < 0.5) {
    let d = corr - cur;
    let sp = U.a.w * select(0.6, 1.2, d < 0.0); // adapt to bright faster than to dark
    cur += d * (1.0 - exp(-U.a.z * sp));
  }
  ex[0] = vec4f(U.a.x * exp2(cur) * U.a.y, cur, 1.0, avg);
}`;

// ------------------------------------------------------------------ bloom
const BL = HEAD + /* wgsl */`
@group(0) @binding(0) var<uniform> U: array<vec4f, 2>; // threshold, knee, scatter, clamp
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var<storage, read> ex: array<vec4f, 2>;
fn S(uv: vec2f) -> vec3f { return textureSampleLevel(src, smp, uv, 0.0).rgb; }
`;
const down = (first) => BL + /* wgsl */`
fn pre(c: vec3f) -> vec3f {
  ${first ? `var x = min(c * ex[0].x, vec3f(U[0].w)); if (any(x != x)) { x = vec3f(0.0); }
  let l = max(x.r, max(x.g, x.b)); let th = U[0].x; let kn = th * U[0].y + 1e-4;
  var sf = clamp(l - th + kn, 0.0, 2.0 * kn); sf = sf * sf / (4.0 * kn);
  return x * max(sf, l - th) / max(l, 1e-4);` : 'return c;'}
}
fn kw(c: vec3f) -> f32 { return ${first ? '1.0 / (1.0 + lum(c))' : '1.0'}; }
fn grp(a: vec3f, b: vec3f, c: vec3f, d: vec3f) -> vec4f { let m = (a + b + c + d) * 0.25; let w = kw(m); return vec4f(m * w, w); }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); let uv = i.uv;
  let a = pre(S(uv + t * vec2f(-2, -2))); let b = pre(S(uv + t * vec2f(0, -2))); let c = pre(S(uv + t * vec2f(2, -2)));
  let d = pre(S(uv + t * vec2f(-2, 0))); let e = pre(S(uv)); let f = pre(S(uv + t * vec2f(2, 0)));
  let g = pre(S(uv + t * vec2f(-2, 2))); let h = pre(S(uv + t * vec2f(0, 2))); let k = pre(S(uv + t * vec2f(2, 2)));
  let j = pre(S(uv + t * vec2f(-1, -1))); let l = pre(S(uv + t * vec2f(1, -1))); let m = pre(S(uv + t * vec2f(-1, 1))); let n = pre(S(uv + t * vec2f(1, 1)));
  let r = grp(j, l, m, n) * 0.5 + (grp(a, b, d, e) + grp(b, c, e, f) + grp(d, e, g, h) + grp(e, f, h, k)) * 0.125;
  return vec4f(r.rgb / r.a, 1.0);
}`;
const UP = BL + /* wgsl */`
@group(0) @binding(4) var low: texture_2d<f32>;
fn Lw(uv: vec2f) -> vec3f { return textureSampleLevel(low, smp, uv, 0.0).rgb; }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(low)); let uv = i.uv;
  var c = Lw(uv) * 4.0;
  c += (Lw(uv + vec2f(t.x, 0)) + Lw(uv - vec2f(t.x, 0)) + Lw(uv + vec2f(0, t.y)) + Lw(uv - vec2f(0, t.y))) * 2.0;
  c += Lw(uv + t) + Lw(uv - t) + Lw(uv + vec2f(t.x, -t.y)) + Lw(uv + vec2f(-t.x, t.y));
  return vec4f(mix(S(uv), c / 16.0, U[0].z), 1.0);
}`;

// ------------------------------------------------------------------ final
const FINAL = HEAD + /* wgsl */`
@group(0) @binding(0) var<uniform> G: array<vec4f, 12>;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var<storage, read> ex: array<vec4f, 2>;
@group(0) @binding(4) var bloomT: texture_2d<f32>;
// G0 w,h,1/w,1/h  G1 bloom, vignette, grain, time  G2 wb rgb, saturation  G3 lift rgb, contrast  G4 gamma rgb, vibrance
// G5 gain rgb, sharpen  G6 shadow tint, split  G7 highlight tint, fade  G8 tonemapper, ca, scotopic, 0  G9 bloom tint, 0

fn h12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn acesFit(x: vec3f) -> vec3f {
  let m1 = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  let m2 = mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  let v = m1 * x; return clamp(m2 * ((v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)), vec3f(0.0), vec3f(1.0));
}
fn agx(c: vec3f) -> vec3f {
  let m = mat3x3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  let mi = mat3x3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  var v = clamp((log2(max(m * c, vec3f(1e-10))) + 12.47393) / 16.5, vec3f(0.0), vec3f(1.0));
  let x = v; let x2 = v * v; let x4 = x2 * x2;
  v = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  return pow(max(mi * v, vec3f(0.0)), vec3f(2.2));
}
// Filmic: ACES-fit contrast with a path to white for very bright saturated sources (flames, sunsets).
fn filmic(c: vec3f) -> vec3f {
  let l = lum(c);
  let pk = max(c.r, max(c.g, c.b));
  let desat = saturate((pk - 1.5) / 12.0) * 0.6;
  let x = mix(c, vec3f(l), desat);
  let a = acesFit(x * 1.15);
  let g = agx(x * 1.6);
  return mix(a, g, 0.25);
}
fn toSRGB(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let uv = i.uv; let p = vec2i(i.pos.xy); let e = ex[0].x;
  var c = textureLoad(src, p, 0).rgb;
  let q = uv - 0.5;
  if (G[8].y > 0.0) {
    let o = q * dot(q, q) * G[8].y * 0.02;
    c.r = textureSampleLevel(src, smp, uv - o, 0.0).r; c.b = textureSampleLevel(src, smp, uv + o, 0.0).b;
  }
  // contrast-adaptive sharpening in tonemapped space
  if (G[5].w > 0.0) {
    let dim = vec2i(G[0].xy) - 1;
    let n = textureLoad(src, clamp(p + vec2i(0, -1), vec2i(0), dim), 0).rgb; let s = textureLoad(src, clamp(p + vec2i(0, 1), vec2i(0), dim), 0).rgb;
    let w = textureLoad(src, clamp(p + vec2i(-1, 0), vec2i(0), dim), 0).rgb; let ea = textureLoad(src, clamp(p + vec2i(1, 0), vec2i(0), dim), 0).rgb;
    let f = 1.0 / (1.0 + lum(c) * e);
    let mn = min(c, min(min(n, s), min(w, ea))); let mx = max(c, max(max(n, s), max(w, ea)));
    let amp = saturate(1.0 - (lum(mx) - lum(mn)) * e * f);
    c = clamp(c + (c - (n + s + w + ea) * 0.25) * G[5].w * amp, mn, mx);
  }
  c = max(c, vec3f(0.0)) * e;
  c += textureSampleLevel(bloomT, smp, uv, 0.0).rgb * G[1].x * G[9].rgb;
  // scene-referred grade
  c *= G[2].rgb;
  var l = lum(c);
  // scotopic shift: dim night tones lose chroma and lean blue, lights keep theirs
  if (G[8].z > 0.0) { let k = G[8].z * (1.0 - smoothstep(0.02, 0.35, l)); c = mix(c, vec3f(l) * vec3f(0.75, 0.95, 1.35), k); }
  // contrast around mid grey in log space
  c = 0.18 * pow(max(c, vec3f(1e-6)) / 0.18, vec3f(G[3].w));
  l = lum(c);
  let mx = max(c.r, max(c.g, c.b)); let mn = min(c.r, min(c.g, c.b));
  let chroma = (mx - mn) / max(mx, 1e-5);
  c = max(mix(vec3f(l), c, G[2].w * (1.0 + G[4].w * (1.0 - chroma))), vec3f(0.0));
  // split toning
  let sw = 1.0 - smoothstep(0.0, 0.35, l); let hw = smoothstep(0.2, 1.5, l);
  c *= mix(vec3f(1.0), G[6].rgb, sw * G[6].w) * mix(vec3f(1.0), G[7].rgb, hw * G[6].w);
  // vignette (optical, cos^4-like)
  let asp = G[0].x / G[0].y; let vq = q * vec2f(asp, 1.0) * 1.1;
  let vig = 1.0 / (1.0 + dot(vq, vq)); 
  c *= mix(1.0, vig * vig * 1.0 + 0.0, G[1].y) ;
  var o: vec3f;
  if (G[8].x > 1.5) { o = acesFit(c * 1.1); } else if (G[8].x > 0.5) { o = agx(c * 1.3); } else { o = filmic(c); }
  o = toSRGB(clamp(o, vec3f(0.0), vec3f(1.0)));
  // display-referred lift / gamma / gain
  o = clamp(o * G[5].rgb + G[3].rgb * (1.0 - o), vec3f(0.0), vec3f(1.0));
  o = pow(o, 1.0 / max(G[4].rgb, vec3f(0.1)));
  let t = fract(G[1].w * 7.13) * 113.0;
  let n = h12(i.pos.xy + t) + h12(i.pos.yx * 1.37 + t + 7.1) - 1.0;
  let gl = lum(o);
  o += n * (G[1].z * (1.0 - abs(gl - 0.45) * 1.2) + 1.0 / 255.0);
  return vec4f(clamp(o, vec3f(0.0), vec3f(1.0)) * G[7].w, 1.0);
}`;

// ------------------------------------------------------------------ looks
const BASE = { exposure: 0, contrast: 1.06, saturation: 1.05, vibrance: 0.1, temperature: 0, tint: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1],
  shadows: [1, 1, 1], highlights: [1, 1, 1], split: 1, vignette: 1, bloom: 1, grain: 1, sharpen: 0.35, aberration: 0, fade: 1, scotopic: 0 };
const LOOKS = {
  day:      { contrast: 1.13, saturation: 1.1, vibrance: 0.18, temperature: 0.05, shadows: [0.93, 0.99, 1.09], highlights: [1.05, 1.0, 0.94] },
  golden:   { contrast: 1.18, saturation: 1.12, vibrance: 0.25, temperature: 0.26, shadows: [0.86, 0.96, 1.18], highlights: [1.18, 1.0, 0.78] },
  dawn:     { contrast: 1.08, saturation: 1.1, vibrance: 0.25, temperature: 0.14, shadows: [0.92, 0.97, 1.12], highlights: [1.16, 1.02, 0.86], lift: [0.004, 0.005, 0.012], bloom: 1.4 },
  blue:     { contrast: 1.06, saturation: 1.05, vibrance: 0.1, temperature: -0.08, shadows: [0.88, 0.97, 1.15], highlights: [1.06, 1.0, 0.94] },
  night:    { contrast: 1.1, saturation: 1.05, vibrance: 0.1, temperature: -0.05, shadows: [0.9, 0.98, 1.12], highlights: [1.08, 1.0, 0.9], scotopic: 0.15 },
  overcast: { contrast: 1.12, saturation: 0.82, vibrance: 0.05, temperature: -0.06, tint: -0.02, shadows: [0.93, 1.0, 1.06], highlights: [0.98, 1.0, 1.02] },
  storm:    { contrast: 1.24, saturation: 0.8, temperature: -0.12, tint: -0.03, shadows: [0.88, 1.0, 1.1], highlights: [0.97, 1.0, 1.05], vignette: 1.4 },
  interior: { contrast: 1.12, saturation: 1.05, vibrance: 0.1, temperature: 0.02, shadows: [0.97, 0.98, 1.03], highlights: [1.05, 1.0, 0.94], vignette: 1.1 },
  neutral:  { contrast: 1, saturation: 1, vibrance: 0, split: 0 },
  noir:     { contrast: 1.3, saturation: 0, vignette: 1.5, grain: 2 },
  sepia:    { contrast: 1.05, saturation: 0.15, gain: [1.08, 0.98, 0.82], lift: [0.04, 0.025, 0.01] },
  cold:     { temperature: -0.3, saturation: 0.85, contrast: 1.1 },
  warm:     { temperature: 0.3, saturation: 1.1 },
  dream:    { contrast: 0.9, saturation: 1.1, bloom: 3, lift: [0.03, 0.03, 0.05], vignette: 1.3 },
};
const full = (l) => ({ ...BASE, ...l });
function blendLook(a, b, t) {
  if (t <= 0) return a; const o = {};
  for (const k in BASE) o[k] = Array.isArray(BASE[k]) ? mix(a[k], b[k], t) : lerp(a[k], b[k], t);
  return o;
}
const LOOKF = Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, full(v)]));

function autoLook(X, W) {
  let g = LOOKF.night;
  g = blendLook(g, LOOKF.day, X.day);
  g = blendLook(g, LOOKF.blue, X.blue);
  g = blendLook(g, X.morning ? LOOKF.dawn : LOOKF.golden, Math.max(X.golden, (X.eve || 0) * 0.8));
  g = blendLook(g, LOOKF.overcast, X.ocBlend * 0.8 * (1 - X.night * 0.6));
  g = blendLook(g, LOOKF.storm, X.storm * 0.7);
  return blendLook(g, LOOKF.interior, W.interior * 0.85);
}
const v3of = (v, d) => (v === undefined ? d : typeof v === 'number' ? [v, v, v] : v);

// double-precision reprojection: prevVP * inverse(curVP)
function inv4(m) {
  const inv = new Float64Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  for (let i = 0; i < 16; i++) inv[i] /= det || 1;
  return inv;
}
function mul4(a, b) { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }

export async function createPost(kit, lib, S) {
  const { ctx, gpu, r } = kit, post = ctx.post;
  const g = { globals: false };
  const RT = { storage: false, render: true };
  const D4 = ['u', 't', 'd', 's'];
  const K = await Promise.all([
    kit.kernel('taa', TAA, ['u', 't', 't', 'd', 's', 'w:rgba16float', 'w:rgba16float'], g),
    kit.fullscreen('mblur', MB, D4, g),
    kit.fullscreen('dof.pre', DOF_PRE, D4, g), kit.fullscreen('dof.tile', DOF_TILE, D4, g), kit.fullscreen('dof.dil', DOF_DIL, D4, g),
    kit.fullscreen('dof.gather', DOF_GATHER, [...D4, 't'], { ...g, targets: [{ format: 'rgba16float' }, { format: 'rgba16float' }] }),
    kit.fullscreen('dof.comp', DOF_COMP, [...D4, 't', 't'], g),
    kit.kernel('expo.hist', K_HIST, ['u', 't', 'B'], g), kit.kernel('expo.adapt', K_ADAPT, ['u', 'B', 'B'], g),
    kit.fullscreen('bloom.d0', down(true), ['u', 't', 's', 'b'], g), kit.fullscreen('bloom.d', down(false), ['u', 't', 's', 'b'], g),
    kit.fullscreen('bloom.up', UP, ['u', 't', 's', 'b', 't'], g),
    kit.fullscreen('final', FINAL, ['u', 't', 's', 'b', 't'], { ...g, format: 'rgba8unorm' }),
    kit.fullscreen('present', `@group(0) @binding(0) var t: texture_2d<f32>; @fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureLoad(t, vec2i(i.pos.xy), 0); }`, ['t'], { ...g, format: gpu.format }),
  ]);
  if (!all(...K)) return null;
  const [kTAA, fMB, fPre, fTile, fDil, fGat, fComp, kHist, kAdapt, fD0, fD, fUp, fFin, fPres] = K;
  const smp = gpu.samplers.linear;
  const uT = kit.ubo('taaU', 40), uM = kit.ubo('mbU', 24), uD = kit.ubo('dofU', 12), uE = kit.ubo('expoU', 12), uB = kit.ubo('bloomU', 8), uF = kit.ubo('finalU', 48);
  const histB = gpu.createBuffer({ label: 'hist', size: 512, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
  const exB = gpu.createBuffer({ label: 'expo', size: 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, tag: 'rendering' });
  const gAdapt = kAdapt.bind(uE.buf, histB, exB);
  Object.assign(post.settings, { bloom: 0.08, bloomThreshold: 1.0, vignette: 0.35, saturation: 1.0, contrast: 1.0, grain: 0.012, autoExposure: 0.6, sharpen: 1, motionBlur: 0 });

  let T = null, frame = 0, taaReset = true, prevVP = null, curVP = null, reproj = new Float32Array(16), look = LOOKF.day, over = null, overW = 1, env = null, moving = false;
  let bloomLevels = 6;
  const meterS = { exposure: 1, base: 1, correction: 0, luminance: 0.18, log2Luminance: -2.47, valid: false };
  let meterBusy = false, meterAt = -100;

  function ensure(w, h, view) {
    if (T && T.w === w && T.h === h && T.ver === view.version && T.levels === bloomLevels) return T;
    if (T) T.tex.forEach((t) => t.destroy());
    const tex = []; const mk = (...a) => { const t = kit.tex(...a); tex.push(t); return t; };
    T = { w, h, ver: view.version, levels: bloomLevels, tex, cache: new Map(), i: 0 };
    T.h0 = [mk('taaH0', w, h), mk('taaH1', w, h)]; T.taaOut = mk('taaOut', w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), tw = Math.ceil(hw / 8), th = Math.ceil(hh / 8);
    T.dPre = mk('dofPre', hw, hh, 'rgba16float', RT); T.dT0 = mk('dofT0', tw, th, 'rgba16float', RT); T.dT1 = mk('dofT1', tw, th, 'rgba16float', RT);
    T.dFar = mk('dofFar', hw, hh, 'rgba16float', RT); T.dNear = mk('dofNear', hw, hh, 'rgba16float', RT);
    T.dn = []; T.up = [];
    let bw = hw, bh = hh;
    for (let i = 0; i < bloomLevels && bw >= 2 && bh >= 2; i++) { T.dn.push(mk('bl' + i, bw, bh, 'rgba16float', RT)); T.up.push(mk('bu' + i, bw, bh, 'rgba16float', RT)); bw >>= 1; bh >>= 1; }
    const n = T.dn.length;
    T.gDn = T.dn.map((t, i) => (i ? fD.bind(uB.buf, T.dn[i - 1].view, smp, exB) : null));
    T.gUp = T.dn.map((t, i) => (i < n - 1 ? fUp.bind(uB.buf, t.view, smp, exB, i === n - 2 ? T.dn[n - 1].view : T.up[i + 1].view) : null));
    T.bloom = n > 1 ? T.up[0].view : n ? T.dn[0].view : r.dummy.black;
    T.ldr = mk('ldr', w, h, 'rgba8unorm', RT); T.gPres = fPres.bind(T.ldr.view);
    T.gTile = fTile.bind(uD.buf, T.dPre.view, view.depthView, smp); T.gDil = fDil.bind(uD.buf, T.dT0.view, view.depthView, smp);
    T.gGat = fGat.bind(uD.buf, T.dPre.view, view.depthView, smp, T.dT1.view);
    taaReset = true;
    return T;
  }
  const cached = (key, src, fn) => { let m = T.cache.get(src); if (!m) T.cache.set(src, (m = {})); return (m[key] ||= fn()); };

  // ---- effects ----
  post.addEffect({ name: 'taa', slot: 'taa', enabled: () => api.taa, execute(c) {
    ensure(c.width, c.height, c.view);
    const i = T.i; T.i ^= 1;
    uT.data.set([c.width, c.height, 1 / c.width, 1 / c.height, 0.08, taaReset ? 1 : 0, Math.max(r.exposure, 0.05), 1]);
    uT.data.set(reproj, 8); uT.upload(); taaReset = false;
    const bg = cached('taa' + i, c.input, () => kTAA.bind(uT.buf, c.input, T.h0[i].view, c.depth, smp, T.h0[i ^ 1].view, T.taaOut.view));
    const p = gpu.beginComputePass(c.encoder, 'post.taa'); kTAA.run(p, bg, groups(c.width), groups(c.height)); p.end();
    c.encoder.copyTextureToTexture({ texture: T.taaOut }, { texture: c.outputTex }, [c.width, c.height]);
  } });
  const shutter = (cam) => cam.shutter || post.settings.motionBlur || 0;
  post.addEffect({ name: 'motionBlur', slot: 'motionBlur', enabled: (cam) => shutter(cam) > 0, execute(c) {
    if (!moving || (ctx.clock.frozen && !c.camera.shutter)) return false;
    ensure(c.width, c.height, c.view);
    uM.data.set([c.width, c.height, 1 / c.width, 1 / c.height, shutter(c.camera), frame % 16, 0, 0]); uM.data.set(reproj, 8); uM.upload();
    fMB.draw(c.encoder, c.output, cached('mb', c.input, () => fMB.bind(uM.buf, c.input, c.depth, smp)), { label: 'post.motionBlur' });
  } });
  post.addEffect({ name: 'dof', slot: 'dof', enabled: (cam) => cam.aperture > 0, execute(c) {
    ensure(c.width, c.height, c.view);
    const cam = c.camera;
    uD.data.set([cam.focusDistance, cam.aperture, cam.focalLength / 1000, 0.024, c.width, c.height, c.view.near, Math.min(40, c.height * 0.03), 7, Math.max(r.exposure, 0.05), frame % 16, 0]); uD.upload();
    fPre.draw(c.encoder, T.dPre.view, cached('dp', c.input, () => fPre.bind(uD.buf, c.input, c.depth, smp)), { label: 'post.dof' });
    fTile.draw(c.encoder, T.dT0.view, T.gTile, { label: 'post.dof' });
    fDil.draw(c.encoder, T.dT1.view, T.gDil, { label: 'post.dof' });
    fGat.draw(c.encoder, [T.dFar.view, T.dNear.view], T.gGat, { label: 'post.dof' });
    fComp.draw(c.encoder, c.output, cached('dc', c.input, () => fComp.bind(uD.buf, c.input, c.depth, smp, T.dFar.view, T.dNear.view)), { label: 'post.dof' });
  } });

  const grade = () => {
    if (!over) return look;
    const tgt = { ...(over.preset ? { ...look, ...LOOKS[over.preset] } : look), ...over.v };
    return blendLook(look, tgt, overW);
  };

  const backend = {
    execute(c) {
      ensure(c.width, c.height, c.view);
      const s = c.settings, G = grade(), X = env?.X, inside = ctx.world.interior;
      // exposure: wider authority indoors, where content varies most between teams
      const day = X ? X.day : 1;
      const strength = clamp(s.autoExposure * lerp(0.8, 1.35, inside), 0, 1);
      const minC = Math.log2(Math.max(s.minExposure, 0.05)) - inside * 1.5, ik = (env?.ik || 0) * inside, maxC = Math.log2(Math.max(s.maxExposure, 0.1)) + inside * 1.0 + ik * 0.4;
      const key = lerp(lerp(0.075, 0.17, day), lerp(0.11, 0.15, day) * lerp(1, 0.95, env?.ik || 0), inside) * (X ? lerp(1, 0.82, Math.max(X.ocBlend, ctx.world.weather.fog * 0.8) * day * (1 - inside)) * lerp(1, 0.8, X.storm * day) * lerp(1, 1.5, ctx.world.effectiveSnow * day * (1 - inside)) : 1);
      const hold = ctx.world.lightning.flash > 0.02 && !c.snap ? 1 : 0;
      uE.data.set([c.baseExposure, Math.pow(2, c.bias + G.exposure), c.dt, s.adaptSpeed, strength, minC, maxC, key, c.snap || s.adaptSpeed <= 0 ? 1 : 0, hold, 0, 0]); uE.upload();
      // meter the scene before user effects (fades, letterbox) so they cannot pump exposure
      const meter = c.view.colorView;
      const p = gpu.beginComputePass(c.encoder, 'post.exposure');
      kHist.run(p, cached('h', meter, () => kHist.bind(uE.buf, meter, histB)), 16, 9); kAdapt.run(p, gAdapt, 1); p.end();

      const bloom = s.bloom * G.bloom;
      if (bloom > 0 && T.dn.length) {
        uB.data.set([s.bloomThreshold, 0.6, 0.62, 40]); uB.upload();
        fD0.draw(c.encoder, T.dn[0].view, cached('b0', c.input, () => fD0.bind(uB.buf, c.input, smp, exB)), { label: 'post.bloom' });
        for (let i = 1; i < T.dn.length; i++) fD.draw(c.encoder, T.dn[i].view, T.gDn[i], { label: 'post.bloom' });
        for (let i = T.dn.length - 2; i >= 0; i--) fUp.draw(c.encoder, T.up[i].view, T.gUp[i], { label: 'post.bloom' });
      }
      const tp = G.temperature, tn = G.tint;
      const wb = [1 + tp * 0.25 + tn * 0.05, 1 - tn * 0.15, 1 - tp * 0.25 + tn * 0.05];
      const wl = wb[0] * 0.2126 + wb[1] * 0.7152 + wb[2] * 0.0722;
      uF.data.set([c.width, c.height, 1 / c.width, 1 / c.height,
        bloom > 0 ? bloom * 2.2 : 0, clamp(s.vignette * G.vignette * 1.6, 0, 1), s.grain * G.grain, ctx.clock.time % 100,
        wb[0] / wl, wb[1] / wl, wb[2] / wl, G.saturation * s.saturation,
        ...G.lift, G.contrast * s.contrast, ...G.gamma, G.vibrance, ...G.gain, api.taa ? G.sharpen * (s.sharpen ?? 1) : 0,
        ...G.shadows, G.split, ...G.highlights, s.fade * G.fade,
        s.tonemapper, G.aberration, G.scotopic, 0, 1.0, 0.97, 0.94, 0]);
      uF.upload();
      fFin.draw(c.encoder, T.ldr.view, cached('f', c.input, () => fFin.bind(uF.buf, c.input, smp, exB, T.bloom)), { label: 'post.tonemap' });
      fPres.draw(c.encoder, c.outView, T.gPres, { label: 'post.output' });
    },
    present(enc, out) { if (T) fPres.draw(enc, out, T.gPres, { label: 'post.output' }); },
  };
  post.setBackend(backend);
  // a custom tonemapper from another module takes precedence: hand back to the built-in chain
  const origTM = post.setTonemapper.bind(post);
  post.setTonemapper = async (w) => { const ok = await origTM(w); if (ok) post.setBackend(null); return ok; };

  const api = {
    taa: true,
    setTAA(on) { api.taa = !!on; r.settings.jitter = api.taa; r.settings.jitterSamples = 8; taaReset = true; },
    setQuality(q) { bloomLevels = q.bloom; },
    looks: Object.keys(LOOKS),
    /** setGrade({preset?, weight?, exposure, contrast, saturation, temperature, tint, lift, gamma, gain, shadows, highlights, vignette, bloom, grain, ...}) ; null resets. */
    setGrade(g) {
      if (!g) { over = null; return grade(); }
      if (typeof g === 'string') g = { preset: g };
      const v = {};
      const alias = { temp: 'temperature', warmth: 'temperature', whiteBalance: 'temperature', shadowTint: 'shadows', highlightTint: 'highlights', chromaticAberration: 'aberration', exposureBias: 'exposure', ev: 'exposure' };
      for (let [k, val] of Object.entries(g)) {
        k = alias[k] || k;
        if (k === 'filter' || k === 'colorFilter') { v.gain = v3of(val, [1, 1, 1]); continue; }
        if (!(k in BASE) || val == null) continue;
        v[k] = Array.isArray(BASE[k]) ? v3of(val, BASE[k]) : +val;
      }
      const preset = g.preset || g.look || g.name;
      over = { v, preset: LOOKS[preset] ? preset : null, src: { ...g } };
      overW = clamp(g.weight ?? g.intensity ?? g.amount ?? 1, 0, 1);
      return grade();
    },
    getGrade: () => ({ ...grade() }),
    getOverride: () => (over ? { ...over.src } : null),
    prepare(e) {
      env = e; frame++;
      meterS.base = e.E.exposure;
      if (!meterS.valid) meterS.exposure = e.E.exposure;
      if (api._want !== undefined && frame - api._want < 600 && !meterBusy && frame - meterAt >= 8) {
        meterBusy = true; meterAt = frame;
        api.readExposure().then((a) => {
          if (a[2] > 0.5 && isFinite(a[0]) && isFinite(a[3])) Object.assign(meterS, { exposure: a[0], correction: a[1], luminance: Math.pow(2, a[3]), log2Luminance: a[3], valid: true });
        }).catch(() => {}).finally(() => { meterBusy = false; });
      }
      const v = r.mainView;
      curVP = mul4(v.proj, v.view); // unjittered
      if (e.reset || !prevVP) { taaReset = true; prevVP = curVP; if (e.reset) post.resetExposure(); }
      const m = mul4(prevVP, inv4(curVP));
      moving = false;
      for (let i = 0; i < 16; i++) { reproj[i] = m[i]; if (Math.abs(m[i] - (i % 5 === 0 ? 1 : 0)) > 1e-6) moving = true; }
      if (!moving) for (let i = 0; i < 16; i++) reproj[i] = i % 5 === 0 ? 1 : 0;
      prevVP = curVP;
      look = autoLook(e.X, e.W);
    },
    /** Latest metered exposure. Reading it starts a light background poll. */
    meter() {
      api._want = frame;
      return meterS;
    },
    async readExposure() {
      const b = gpu.device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const enc = gpu.device.createCommandEncoder(); enc.copyBufferToBuffer(exB, 0, b, 0, 16); gpu.device.queue.submit([enc.finish()]);
      await b.mapAsync(GPUMapMode.READ); const a = Array.from(new Float32Array(b.getMappedRange().slice(0))); b.destroy(); return a;
    },
  };
  api.setTAA(!ctx.params.has('notaa'));
  return api;
}
