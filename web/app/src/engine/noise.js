// GPU-generated tileable noise textures shared by all shaders.
import { NOISE_WGSL } from './shaders/common.js';

const GEN = NOISE_WGSL + /* wgsl */`
fn wrap2(i: vec2f, p: f32) -> vec2f { return i - p * floor(i / p); }
fn wrap3(i: vec3f, p: f32) -> vec3f { return i - p * floor(i / p); }
fn pnoise2(x: vec2f, per: f32, seed: f32) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let o = vec2f(seed * 17.0, seed * 31.0);
  let g00 = hash22(wrap2(i, per) + o) * 2.0 - 1.0; let g10 = hash22(wrap2(i + vec2f(1, 0), per) + o) * 2.0 - 1.0;
  let g01 = hash22(wrap2(i + vec2f(0, 1), per) + o) * 2.0 - 1.0; let g11 = hash22(wrap2(i + vec2f(1, 1), per) + o) * 2.0 - 1.0;
  return mix(mix(dot(g00, f), dot(g10, f - vec2f(1, 0)), u.x), mix(dot(g01, f - vec2f(0, 1)), dot(g11, f - vec2f(1, 1)), u.x), u.y);
}
fn pfbm2(uv: vec2f, per: f32, seed: f32) -> f32 {
  var s = 0.0; var a = 0.5; var p = per;
  for (var i = 0; i < 6; i++) { s += a * pnoise2(uv * p, p, seed + f32(i)); a *= 0.5; p *= 2.0; }
  return saturate1(s * 1.1 + 0.5);
}
fn pworley2(x: vec2f, per: f32) -> f32 {
  let i = floor(x); let f = fract(x); var d = 9.0; var d2 = 9.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec2f(f32(k), f32(y)); let r = g + hash22(wrap2(i + g, per) + 3.0) - f; let q = dot(r, r);
    if (q < d) { d2 = d; d = q; } else if (q < d2) { d2 = q; }
  } }
  return sqrt(d2) - sqrt(d);
}
fn pnoise3(x: vec3f, per: f32, seed: f32) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f); let o = vec3f(seed * 13.0);
  var r = 0.0;
  let a = mix(mix(hash13(wrap3(i, per) + o), hash13(wrap3(i + vec3f(1, 0, 0), per) + o), u.x), mix(hash13(wrap3(i + vec3f(0, 1, 0), per) + o), hash13(wrap3(i + vec3f(1, 1, 0), per) + o), u.x), u.y);
  let b = mix(mix(hash13(wrap3(i + vec3f(0, 0, 1), per) + o), hash13(wrap3(i + vec3f(1, 0, 1), per) + o), u.x), mix(hash13(wrap3(i + vec3f(0, 1, 1), per) + o), hash13(wrap3(i + vec3f(1, 1, 1), per) + o), u.x), u.y);
  r = mix(a, b, u.z); return r;
}
fn pworley3(x: vec3f, per: f32) -> f32 {
  let i = floor(x); let f = fract(x); var d = 9.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec3f(f32(k), f32(y), f32(z)); let r = g + hash33(wrap3(i + g, per)) - f; d = min(d, dot(r, r));
  } } }
  return sqrt(d);
}
`;

export async function createNoiseTextures(gpu) {
  const U = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
  const t2 = gpu.createTexture({ label: 'noise2d', size: [512, 512], format: 'rgba8unorm', usage: U, mipLevelCount: 1 });
  const t3 = gpu.createTexture({ label: 'noise3d', size: [64, 64, 64], dimension: '3d', format: 'rgba8unorm', usage: U });
  const [p2, p3] = await Promise.all([
    gpu.compute('genNoise2', GEN + `
@group(0) @binding(0) var outT: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 512.0;
  let r = pfbm2(uv, 8.0, 1.0); let g = pfbm2(uv, 8.0, 11.0);
  let b = saturate1(pworley2(uv * 12.0, 12.0) * 1.5);
  let a = saturate1(pnoise2(uv * 64.0, 64.0, 5.0) * 0.9 + pnoise2(uv * 128.0, 128.0, 6.0) * 0.5 + 0.5);
  textureStore(outT, id.xy, vec4f(r, g, b, a));
}`),
    gpu.compute('genNoise3', GEN + `
@group(0) @binding(0) var outT: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec3f(id) + 0.5) / 64.0;
  var f = 0.0; var g = 0.0; var a = 0.5; var p = 4.0; var n = 0.0;
  for (var i = 0; i < 4; i++) { f += a * pnoise3(uv * p, p, 1.0); g += a * pnoise3(uv * p, p, 7.0); n += a; a *= 0.5; p *= 2.0; }
  let w = 1.0 - saturate1(pworley3(uv * 6.0, 6.0));
  let w2 = 1.0 - saturate1(pworley3(uv * 12.0, 12.0));
  textureStore(outT, id, vec4f(saturate1((f / n - 0.5) * 1.8 + 0.5), saturate1((g / n - 0.5) * 1.8 + 0.5), w, w2));
}`),
  ]);
  const enc = gpu.device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(p2); pass.setBindGroup(0, gpu.bindGroup(p2, [t2.createView()])); pass.dispatchWorkgroups(64, 64);
  pass.setPipeline(p3); pass.setBindGroup(0, gpu.bindGroup(p3, [t3.createView()])); pass.dispatchWorkgroups(16, 16, 16);
  pass.end();
  gpu.device.queue.submit([enc.finish()]);
  return { noise2d: t2, noise3d: t3 };
}
