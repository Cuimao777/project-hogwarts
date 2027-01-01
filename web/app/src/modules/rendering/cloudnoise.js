// Tileable 3D and 2D noise for clouds, generated on the GPU at load.
import { buildLayout, LAYOUT_N } from './cloudlayout.js';

export const GEN = /* wgsl */`
fn hu(v: vec3u) -> u32 { var h = (v.x * 0x8da6b343u) ^ (v.y * 0xd8163841u) ^ (v.z * 0xcb1ab31fu); h ^= h >> 15u; h *= 0x2c1b3c6du; h ^= h >> 12u; h *= 0x297a2d39u; h ^= h >> 15u; return h; }
fn h3(c: vec3i, per: vec3i, seed: u32) -> vec3f {
  let w = vec3u(((c % per) + per) % per);
  let a = hu(w + vec3u(seed * 131u, seed * 71u, seed * 17u)); let b = hu(vec3u(a, seed, 7u)); let d = hu(vec3u(b, a, 3u));
  return vec3f(f32(a & 0xffffu), f32(b & 0xffffu), f32(d & 0xffffu)) / 65535.0;
}
fn worley(p: vec3f, per: i32, seed: u32) -> f32 {
  let q = p * f32(per); let i = vec3i(floor(q)); let f = fract(q); var d = 1.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec3i(x, y, z); let r = vec3f(o) + h3(i + o, vec3i(per), seed) - f; d = min(d, dot(r, r));
  } } }
  return 1.0 - saturate(sqrt(d));
}
// Rounded domes of varied radius, smoothly merged: cauliflower billows.
fn domes(p: vec3f, per: i32, seed: u32) -> f32 {
  let q = p * f32(per); let i = vec3i(floor(q)); let f = fract(q); var acc = 0.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec3i(x, y, z); let hh = h3(i + o, vec3i(per), seed);
    let r = vec3f(o) + 0.15 + hh * 0.7 - f;
    let rad = 0.62 + 0.4 * fract(hh.x * 7.31 + hh.y * 3.17);
    let v = saturate(1.0 - dot(r, r) / (rad * rad));
    acc = max(acc, sqrt(v) * (0.6 + 0.4 * fract(hh.z * 5.13)));
  } } }
  return acc;
}
fn grad(c: vec3i, per: vec3i, seed: u32) -> vec3f { return normalize(h3(c, per, seed) * 2.0 - 1.0 + 1e-4); }
fn perlinA(p: vec3f, per: vec3i, seed: u32) -> f32 {
  let q = p * vec3f(per); let i = vec3i(floor(q)); let f = fract(q); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var acc: array<f32, 8>;
  for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1); acc[k] = dot(grad(i + o, per, seed), f - vec3f(o)); }
  return mix(mix(mix(acc[0], acc[1], u.x), mix(acc[2], acc[3], u.x), u.y), mix(mix(acc[4], acc[5], u.x), mix(acc[6], acc[7], u.x), u.y), u.z);
}
fn pfbmA(p: vec3f, per: vec3i, oct: i32, seed: u32) -> f32 { var s = 0.0; var a = 0.5; var n = 0.0; var f = per; for (var i = 0; i < oct; i++) { s += a * perlinA(p, f, seed + u32(i)); n += a; a *= 0.5; f *= 2; } return s / n; }
fn pfbm(p: vec3f, per: i32, oct: i32, seed: u32) -> f32 { return pfbmA(p, vec3i(per), oct, seed); }
fn wfbm(p: vec3f, per: i32, seed: u32) -> f32 { return worley(p, per, seed) * 0.625 + worley(p, per * 2, seed + 1u) * 0.25 + worley(p, per * 4, seed + 2u) * 0.125; }
fn remap(v: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return c + (v - a) / (b - a) * (d - c); }
// worley fbm sits around 0.5 +- 0.12; stretch to fill 0..1
fn wn(v: f32) -> f32 { return saturate((v - 0.5) * 2.6 + 0.5); }
fn pn(v: f32) -> f32 { return saturate(v * 2.2 + 0.5); }

// 2D helpers
fn h2(c: vec2i, per: vec2i, seed: u32) -> vec3f { return h3(vec3i(c, 0), vec3i(per, 1), seed); }
fn domes2(p: vec2f, per: vec2i, seed: u32) -> f32 {
  let q = p * vec2f(per); let i = vec2i(floor(q)); let f = fract(q); var acc = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec2i(x, y); let hh = h2(i + o, per, seed);
    let r = vec2f(o) + 0.15 + hh.xy * 0.7 - f;
    let rad = 0.65 + 0.4 * hh.z;
    let v = sqrt(saturate(1.0 - dot(r, r) / (rad * rad))) * (0.55 + 0.45 * fract(hh.z * 9.7 + hh.x * 3.3));
    let k = 0.12; let m = max(k - abs(acc - v), 0.0) / k; acc = max(acc, v) + m * m * k * 0.25 * step(0.001, v);
  } }
  return acc;
}
fn perlin2(p: vec2f, per: vec2i, seed: u32) -> f32 {
  let q = p * vec2f(per); let i = vec2i(floor(q)); let f = fract(q); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var acc: array<f32, 4>;
  for (var k = 0; k < 4; k++) { let o = vec2i(k & 1, k >> 1); let a = h2(i + o, per, seed).x * 6.2831853; acc[k] = dot(vec2f(cos(a), sin(a)), f - vec2f(o)); }
  return mix(mix(acc[0], acc[1], u.x), mix(acc[2], acc[3], u.x), u.y);
}
fn fbm2p(p: vec2f, per: vec2i, oct: i32, seed: u32) -> f32 { var s = 0.0; var a = 0.5; var n = 0.0; var f = per; for (var i = 0; i < oct; i++) { s += a * perlin2(p, f, seed + u32(i)); n += a; a *= 0.5; f *= 2; } return s / n; }
`;

const K_BASE = GEN + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / 128.0;
  let per = pn(pfbm(p, 4, 5, 1u));
  let w0 = wn(wfbm(p, 4, 10u));
  // perlin-worley: billowy perlin
  let pw = saturate(remap(per, (w0 - 1.0) * 0.6, 1.0, 0.0, 1.0) * 0.55 + w0 * 0.45);
  let pw2 = saturate(remap(pw, 0.2, 0.9, 0.0, 1.0));
  // cauliflower: nested domes, slightly warped
  let wp = p + vec3f(pfbm(p, 4, 2, 200u), pfbm(p, 4, 2, 210u), pfbm(p, 4, 2, 220u)) * 0.06;
  let d0 = domes(wp, 4, 230u); let d1 = domes(wp, 8, 240u); let d2 = domes(wp, 16, 250u); let d3 = domes(wp, 32, 260u);
  let bil = saturate((d0 * 0.5 + d1 * 0.28 + d2 * 0.15 + d3 * 0.07 - 0.6) * 2.6 + 0.5);
  let bil2 = saturate((domes(wp, 6, 270u) * 0.55 + domes(wp, 12, 280u) * 0.3 + domes(wp, 24, 290u) * 0.15 - 0.62) * 2.3 + 0.5);
  textureStore(outT, id, vec4f(pw2, bil, bil2, pn(pfbm(p, 6, 4, 40u))));
}`;
const K_DETAIL = GEN + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / 64.0;
  let wv = vec3f(pfbm(p, 3, 2, 300u), pfbm(p, 3, 2, 310u), pfbm(p, 3, 2, 320u));
  let q = p + wv * 0.08;
  let bil = saturate((domes(q, 4, 330u) * 0.55 + domes(q, 8, 340u) * 0.3 + domes(q, 16, 350u) * 0.15 - 0.62) * 2.4 + 0.5);
  // wispy: strongly warped, ridged filaments
  let q2 = p + wv * 0.3;
  let wisp = saturate(1.0 - abs(pfbm(q2, 4, 4, 360u)) * 5.0) * 0.5 + pn(pfbm(q2, 5, 3, 370u)) * 0.5;
  let fine = saturate((domes(q, 8, 380u) * 0.6 + domes(q, 16, 390u) * 0.4 - 0.62) * 2.2 + 0.5);
  textureStore(outT, id, vec4f(bil, saturate(wisp), fine, pn(pfbm(p, 4, 2, 80u))));
}`;

// Weather map from the authored layout. r field, g height, b tower, a dome
const K_WEATHER = GEN + /* wgsl */`
@group(0) @binding(0) var<storage, read> LAY: array<vec4f>;
@group(0) @binding(1) var outT: texture_storage_2d<rgba16float, write>;
const LN: i32 = ${LAYOUT_N};
fn lay(c: vec2i) -> vec4f { let w = ((c % LN) + LN) % LN; return LAY[w.y * LN + w.x]; }
fn layS(uv: vec2f) -> vec4f {
  let q = uv * f32(LN) - 0.5; let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(lay(i), lay(i + vec2i(1, 0)), f.x), mix(lay(i + vec2i(0, 1)), lay(i + vec2i(1, 1)), f.x), f.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 1024.0;
  let warp = vec2f(fbm2p(uv, vec2i(12), 3, 400u), fbm2p(uv, vec2i(12), 3, 410u)) * 0.035;
  let l = layS(uv + warp);
  let n = fbm2p(uv + warp, vec2i(24), 4, 420u);
  let cells = domes2(uv + warp, vec2i(40), 430u) * 0.65 + domes2(uv + warp, vec2i(80), 440u) * 0.35;
  let f = l.r + n * 0.7 + (cells - 0.65) * 0.8;
  let hgt = l.g * clamp(1.0 + (cells - 0.65) * 1.2, 0.6, 1.4) + n * 0.1;
  textureStore(outT, id.xy, vec4f(f, hgt, l.b, l.a));
}`;

// Deck / sea structure. r broad swells, g billow clusters, b turbulent streaks, a medium undulation
const K_DECK = GEN + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 1024.0;
  let w1 = vec2f(fbm2p(uv, vec2i(3), 3, 500u), fbm2p(uv, vec2i(3), 3, 510u));
  let q = uv + w1 * 0.12;
  // long rolling swells: anisotropic, gently ridged
  let s0 = fbm2p(q, vec2i(3, 5), 3, 520u);
  let wave = sin((q.y * 6.0 + q.x * 2.0 + s0 * 1.5) * 6.2831853);
  let swell = saturate(0.5 + s0 * 1.5 + wave * 0.16);
  let w2 = vec2f(fbm2p(uv, vec2i(8), 3, 530u), fbm2p(uv, vec2i(8), 3, 540u));
  let q2 = uv + w2 * 0.03;
  let cl = domes2(q2, vec2i(10), 550u) * 0.5 + domes2(q2, vec2i(20), 560u) * 0.32 + domes2(q2, vec2i(40), 570u) * 0.18;
  let w3 = vec2f(fbm2p(uv, vec2i(5), 4, 580u), fbm2p(uv, vec2i(5), 4, 590u));
  let q3 = uv + w3 * 0.16;
  let st = fbm2p(q3, vec2i(4, 10), 6, 600u);
  let ridge = 1.0 - abs(fbm2p(q3 + 0.3, vec2i(6, 12), 4, 610u)) * 4.0;
  let turb = saturate(0.5 + st * 1.6 + (ridge - 0.5) * 0.25);
  let med = saturate(0.5 + fbm2p(uv + w2 * 0.08, vec2i(7), 5, 620u) * 1.9);
  textureStore(outT, id.xy, vec4f(swell, saturate((cl - 0.67) * 3.0 + 0.5), turb, med));
}`;
const K_MIP3 = /* wgsl */`
@group(0) @binding(0) var src: texture_3d<f32>;
@group(0) @binding(1) var dst: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(dst); if (any(id >= dim)) { return; }
  var s = vec4f(0.0); let b = vec3i(id) * 2;
  for (var k = 0; k < 8; k++) { s += textureLoad(src, b + vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1), 0); }
  textureStore(dst, id, s / 8.0);
}`;
const K_MIP2 = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(dst); if (any(id.xy >= dim)) { return; }
  let b = vec2i(id.xy) * 2;
  textureStore(dst, id.xy, (textureLoad(src, b, 0) + textureLoad(src, b + vec2i(1, 0), 0) + textureLoad(src, b + vec2i(0, 1), 0) + textureLoad(src, b + vec2i(1, 1), 0)) * 0.25);
}`;

export async function createCloudNoise(kit) {
  const o = { globals: false };
  const [kb, kd, kw, kk, m3, m2] = await Promise.all([
    kit.kernel('cn.base', K_BASE, ['W:rgba8unorm'], o), kit.kernel('cn.detail', K_DETAIL, ['W:rgba8unorm'], o),
    kit.kernel('cn.weather', K_WEATHER, ['b', 'w:rgba16float'], o), kit.kernel('cn.deck', K_DECK, ['w:rgba16float'], o),
    kit.kernel('cn.mip3', K_MIP3, ['3', 'W:rgba8unorm'], o), kit.kernel('cn.mip2', K_MIP2, ['t', 'w:rgba16float'], o),
  ]);
  if (!kb || !kd || !kw || !kk || !m3 || !m2) return null;
  const lay = buildLayout();
  const lb = kit.gpu.createBuffer({ label: 'cloudLayout', data: lay.data, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
  const base = kit.tex('cloudBase', 128, 128, 'rgba8unorm', { d: 128, mips: 6 });
  const detail = kit.tex('cloudDetail', 64, 64, 'rgba8unorm', { d: 64, mips: 5 });
  const weather = kit.tex('cloudWeather', 1024, 1024, 'rgba16float', { mips: 7 });
  const deck = kit.tex('cloudDeck', 1024, 1024, 'rgba16float', { mips: 7 });
  const mv = (t, i) => t.createView({ baseMipLevel: i, mipLevelCount: 1 });
  const enc = kit.device.createCommandEncoder(); const pass = enc.beginComputePass();
  kb.run(pass, kb.bind(mv(base, 0)), 32, 32, 32);
  kd.run(pass, kd.bind(mv(detail, 0)), 16, 16, 16);
  kw.run(pass, kw.bind(lb, mv(weather, 0)), 128, 128);
  kk.run(pass, kk.bind(mv(deck, 0)), 128, 128);
  for (const [t, n, s] of [[base, 6, 128], [detail, 5, 64]]) for (let i = 1; i < n; i++) { const g = Math.ceil((s >> i) / 4); m3.run(pass, m3.bind(mv(t, i - 1), mv(t, i)), g, g, g); }
  for (const t of [weather, deck]) for (let i = 1; i < 7; i++) { const g = Math.ceil((1024 >> i) / 8); m2.run(pass, m2.bind(mv(t, i - 1), mv(t, i)), g, g); }
  pass.end(); kit.device.queue.submit([enc.finish()]);
  kit.device.queue.onSubmittedWorkDone().then(() => lb.destroy());
  return { base, detail, weather, deck, table: lay.table };
}
