// Procedurally baked tileable textures: foam lace, macro noise, lakebed pebbles, cracks.
import { NOISE_WGSL } from '../../engine/shaders/common.js';
import { cbgl, cpipe, stex } from './util.js';

export const TILE_NOISE = /* wgsl */`
fn tw2(i: vec2f, p: vec2f) -> vec2f { return i - p * floor(i / p); }
fn th2(i: vec2f, s: f32) -> vec2f {
  let q = vec2u(vec2i(i) + vec2i(4096)) ;
  let h = uhash((q.x * 1597334677u) ^ uhash(q.y * 3812015801u + u32(s) * 2654435761u));
  return vec2f(f32(h & 0xffffu), f32(h >> 16u)) / 65535.0;
}
fn tgn(x: vec2f, per: vec2f, s: f32) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a0 = th2(tw2(i, per), s).x * 6.2831853; let a1 = th2(tw2(i + vec2f(1, 0), per), s).x * 6.2831853;
  let a2 = th2(tw2(i + vec2f(0, 1), per), s).x * 6.2831853; let a3 = th2(tw2(i + vec2f(1, 1), per), s).x * 6.2831853;
  return mix(mix(dot(vec2f(cos(a0), sin(a0)), f), dot(vec2f(cos(a1), sin(a1)), f - vec2f(1, 0)), u.x),
             mix(dot(vec2f(cos(a2), sin(a2)), f - vec2f(0, 1)), dot(vec2f(cos(a3), sin(a3)), f - vec2f(1, 1)), u.x), u.y) * 1.4;
}
fn tfbm(uv: vec2f, per: f32, oct: i32, s: f32) -> f32 {
  var a = 0.5; var r = 0.0; var p = per; var n = 0.0;
  for (var i = 0; i < oct; i++) { r += a * tgn(uv * p, vec2f(p), s + f32(i) * 7.0); n += a; a *= 0.5; p *= 2.0; }
  return r / n;
}
// x F1, y F2-F1, z id, w F2
fn twor(x: vec2f, per: f32, s: f32) -> vec4f {
  let i = floor(x); let f = fract(x);
  var d1 = 9.0; var d2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec2f(f32(k), f32(y)); let c = tw2(i + g, vec2f(per));
    let o = th2(c, s); let r = g + o - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = th2(c, s + 91.0).x; } else if (d < d2) { d2 = d; }
  } }
  return vec4f(sqrt(d1), sqrt(d2) - sqrt(d1), id, sqrt(d2));
}
`;

const GEN = NOISE_WGSL + TILE_NOISE + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_2d_array<rgba8unorm, write>;
const S = 1024.0;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / S;
  var o = vec4f(0.0);
  if (id.z == 0u) {
    // foam: warped cellular lace at several scales
    let w = vec2f(tfbm(uv, 6.0, 4, 1.0), tfbm(uv, 6.0, 4, 20.0));
    let w2 = vec2f(tfbm(uv, 24.0, 3, 40.0), tfbm(uv, 24.0, 3, 60.0));
    let q = uv + w * 0.06 + w2 * 0.012;
    let c1 = twor(q * 10.0, 10.0, 3.0); let c2 = twor(q * 23.0, 23.0, 5.0); let c3 = twor((uv + w2 * 0.01) * 57.0, 57.0, 8.0); let c4 = twor(uv * 128.0, 128.0, 9.0);
    let l1 = 1.0 - smoothstep(0.0, 0.55, c1.y); let l2 = 1.0 - smoothstep(0.0, 0.5, c2.y); let l3 = 1.0 - smoothstep(0.0, 0.6, c3.y);
    let n = tfbm(uv + w * 0.1, 8.0, 6, 77.0) * 0.5 + 0.5;
    let lace = saturate1(l1 * 0.45 + l2 * 0.4 + l3 * 0.3 + (n - 0.5) * 0.9 - 0.12);
    let bub = saturate1((1.0 - c3.x * 1.3) * 0.6 + (1.0 - c4.x * 1.4) * 0.5);
    o = vec4f(lace, bub, saturate1(n * 1.3 - 0.15), saturate1(tfbm(uv, 64.0, 3, 5.0) * 0.9 + 0.5));
  } else if (id.z == 1u) {
    // macro variation
    let a = tfbm(uv, 4.0, 7, 101.0); let b = tfbm(uv, 4.0, 7, 131.0);
    let w = vec2f(a, b) * 0.08;
    let c = tfbm(uv + w, 8.0, 6, 151.0);
    let r = 1.0 - abs(tfbm(uv + w, 6.0, 5, 171.0)) * 2.2;
    o = vec4f(saturate1(a * 1.1 + 0.5), saturate1(b * 1.1 + 0.5), saturate1(c * 1.1 + 0.5), saturate1(r));
  } else if (id.z == 2u) {
    // lakebed shingle: height, tint, cavity, grain. Rounded pebbles of mixed size.
    let w = vec2f(tfbm(uv, 8.0, 3, 201.0), tfbm(uv, 8.0, 3, 211.0)) * 0.03;
    var h = 0.0; var tint = 0.5;
    for (var k = 0; k < 3; k++) {
      let per = 9.0 * pow(2.0, f32(k)) + f32(k) * 3.0;
      let x = (uv + w) * per; let i = floor(x); let f = fract(x);
      for (var yy = -1; yy <= 1; yy++) { for (var xx = -1; xx <= 1; xx++) {
        let g = vec2f(f32(xx), f32(yy)); let c = tw2(i + g, vec2f(per));
        let r1 = th2(c, 300.0 + f32(k)); let r2 = th2(c, 400.0 + f32(k));
        var d = g + 0.2 + r1 * 0.6 - f;
        let an = r2.x * 6.283; let cs = vec2f(cos(an), sin(an));
        d = vec2f(d.x * cs.x - d.y * cs.y, d.x * cs.y + d.y * cs.x);
        d.y *= 1.0 + r2.y * 0.7;
        let rad = 0.45 + 0.35 * r2.x;
        let t = length(d) / rad;
        let ph = sqrt(max(0.0, 1.0 - t * t)) * (1.0 - f32(k) * 0.3) * (0.6 + 0.4 * r1.x);
        if (ph > h) { h = ph; tint = r2.y * 0.7 + r1.y * 0.3; }
      } }
    }
    let grain = tfbm(uv, 96.0, 3, 230.0) * 0.5 + 0.5;
    o = vec4f(saturate1(h), tint, smoothstep(0.0, 0.35, h), saturate1(grain));
  } else {
    // ice cracks and silt ripples
    let w = vec2f(tfbm(uv, 5.0, 5, 501.0), tfbm(uv, 5.0, 5, 511.0));
    let jw = vec2f(tfbm(uv, 32.0, 2, 515.0), tfbm(uv, 32.0, 2, 517.0)) * 0.006 + vec2f(tfbm(uv, 3.0, 1, 518.0), tfbm(uv, 3.0, 1, 519.0)) * 0.04;
    let c1 = twor((uv + jw) * 5.0, 5.0, 520.0);
    let c2 = twor((uv + jw * 1.5) * 13.0, 13.0, 530.0);
    let crack = max((1.0 - smoothstep(0.0, 0.014, c1.y)) * (0.4 + 0.6 * smoothstep(-0.25, 0.1, w.y)) + (1.0 - smoothstep(0.0, 0.08, c1.y)) * 0.18, (1.0 - smoothstep(0.0, 0.02, c2.y)) * 0.7 * smoothstep(0.0, 0.25, w.x));
    let frost = tfbm(uv + w * 0.1, 12.0, 6, 540.0) * 0.5 + 0.5;
    let ph = (uv.y * 14.0 + w.x * 2.5 + tfbm(uv, 10.0, 2, 550.0) * 0.6) * 6.2831853;
    let rip = pow(0.5 + 0.5 * sin(ph + 0.6 * sin(ph)), 1.5);
    o = vec4f(crack, saturate1(frost * 1.2 - 0.1), rip, c1.z);
  }
  textureStore(outT, id.xy, id.z, o);
}`;

export async function createTextures(ctx, mipper) {
  const { gpu, device } = ctx;
  const S = 1024, mips = 11, layers = 4;
  const t = stex(gpu, 'baked', S, S, 'rgba8unorm', { layers, mips });
  const L = cbgl(device, ['wa:rgba8unorm']);
  const p = await cpipe(gpu, 'bake', GEN, L);
  const enc = device.createCommandEncoder(); const pass = enc.beginComputePass();
  pass.setPipeline(p); pass.setBindGroup(0, gpu.bindGroup(L, [t.createView({ dimension: '2d-array', baseMipLevel: 0, mipLevelCount: 1 })]));
  pass.dispatchWorkgroups(S / 8, S / 8, layers);
  mipper.chain(t, layers, mips, S, 'rgba8unorm')(pass);
  pass.end(); device.queue.submit([enc.finish()]);
  return { tex: t, view: t.createView({ dimension: '2d-array' }) };
}
