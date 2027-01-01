// Tileable bark textures generated on the GPU. A: rgb albedo (sqrt encoded), a height. B: normal xy, rough, ao.
import { TNOISE } from '../texgen.js';
import { genMips, mipCount } from '../util.js';

const GEN = TNOISE + /* wgsl */`
@group(0) @binding(0) var<uniform> U: vec4u;
@group(0) @binding(1) var<storage, read_write> O: array<vec4f>;
fn bark(uv: vec2f, l: u32) -> vec4f {
  let w = vec2f(fb(uv, 4, 3, 11u + l), fb(uv, 4, 3, 21u + l));
  let fine = fb(uv, 32, 3, 5u);
  var h = 0.5; var c = vec3f(0.1);
  switch l {
    case 0u: { // furrowed oak: long interlacing ridges
      let q = uv + w * vec2f(0.04, 0.02) + vec2f(fb(uv, 8, 2, 31u) * 0.012, 0.0);
      let r = rg(q, vec2i(14, 3), 4, 1u);
      let r2 = rg(q + 0.3, vec2i(28, 8), 3, 2u);
      let fib = fba(q, vec2i(64, 8), 3, 32u);
      let crack = smoothstep(0.25, 0.4, fba(q, vec2i(12, 24), 2, 33u));
      h = sat(1.15 - r * 1.25 + (0.6 - r2) * 0.5 + fib * 0.25 - crack * 0.15);
      h = smoothstep(0.0, 1.0, h);
      c = mix(vec3f(0.06, 0.054, 0.047), vec3f(0.15, 0.138, 0.122), h) * (0.9 + fb(uv, 6, 3, 34u) * 0.5);
    }
    case 1u: { // pine plates
      let q = uv + w * vec2f(0.06, 0.04) + vec2f(fb(uv, 12, 3, 35u), fb(uv, 12, 3, 36u)) * 0.035;
      let e = vorEdge(q, vec2i(13, 6), 3u);
      let f = fba(q, vec2i(24, 12), 4, 4u);
      let fl = rg(q, vec2i(24, 8), 3, 37u);
      h = sat(smoothstep(0.0, 0.3, e.x) * (0.4 + 0.3 * e.y) + 0.15 + f * 0.45 + (fl - 0.6) * 0.5);
      c = mix(vec3f(0.08, 0.062, 0.052), vec3f(0.23, 0.195, 0.17), h) * (0.9 + e.y * 0.2);
    }
    case 2u: { // birch
      let len = fba(uv, vec2i(6, 48), 3, 6u);
      let lent = smoothstep(0.22, 0.32, len);
      let patch_ = smoothstep(0.12, 0.3, fba(uv + w * 0.1, vec2i(4, 6), 5, 7u));
      let band = fba(uv, vec2i(2, 24), 3, 8u);
      h = sat(0.6 + band * 0.2 - lent * 0.3 - patch_ * 0.3 + fine * 0.1);
      c = mix(vec3f(0.62, 0.60, 0.56) * (0.85 + band * 0.3), vec3f(0.05, 0.045, 0.04), max(lent, patch_));
      c = mix(c, vec3f(0.45, 0.36, 0.30), smoothstep(0.1, 0.3, fba(uv, vec2i(3, 12), 2, 9u)) * 0.4);
    }
    case 3u: { // smooth beech
      let m = fb(uv + w * 0.1, 6, 5, 10u);
      let hz = fba(uv, vec2i(4, 32), 3, 12u);
      h = sat(0.5 + m * 0.4 + hz * 0.15 + fine * 0.1);
      c = vec3f(0.20, 0.20, 0.185) * (0.75 + m * 0.6 + hz * 0.15);
      c = mix(c, vec3f(0.27, 0.28, 0.24), smoothstep(0.1, 0.35, fb(uv, 8, 5, 13u)) * 0.4);
      c *= 0.9 + 0.2 * sat(fba(uv, vec2i(24, 4), 3, 38u) + 0.5);
    }
    case 4u: { // flaky spruce
      let q = uv + w * 0.04 + vec2f(fb(uv, 16, 2, 39u), fb(uv, 16, 2, 40u)) * 0.02;
      let e = vorEdge(q, vec2i(18, 14), 14u);
      h = sat(0.25 + smoothstep(0.0, 0.25, e.x) * (0.35 + 0.3 * e.y) + fine * 0.25 + fba(q, vec2i(32, 6), 3, 41u) * 0.3);
      c = mix(vec3f(0.04, 0.03, 0.025), vec3f(0.17, 0.12, 0.095), h) * (0.8 + e.y * 0.4);
    }
    default: { // gnarled
      let q = uv + w * vec2f(0.07, 0.03) + vec2f(sin(uv.y * 6.2831) * 0.03 + fb(uv, 8, 2, 43u) * 0.012, 0.0);
      let r = rg(q, vec2i(12, 3), 4, 15u);
      let r2 = rg(q + 0.5, vec2i(26, 7), 3, 42u);
      let fib = fba(q, vec2i(64, 8), 3, 44u);
      let k = vor(q, vec2i(4, 3), 16u, 1.0);
      let knot = (1.0 - smoothstep(0.0, 0.25, k.d1)) * step(0.75, k.id);
      h = smoothstep(0.0, 1.0, sat(1.15 - r * 1.25 + (0.6 - r2) * 0.45 + fib * 0.25));
      h = mix(h, 0.6 + 0.15 * sin(k.d1 * 40.0), knot * 0.6);
      c = mix(vec3f(0.05, 0.045, 0.04), vec3f(0.125, 0.115, 0.102), h) * (0.92 + fb(uv, 6, 3, 45u) * 0.4);
    }
  }
  return vec4f(c, h);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  O[(id.z * U.x + id.y) * U.x + id.x] = bark((vec2f(id.xy) + 0.5) / f32(U.x), id.z);
}`;
const FIN = /* wgsl */`
@group(0) @binding(0) var<uniform> U: vec4u;
@group(0) @binding(1) var<storage, read> O: array<vec4f>;
@group(0) @binding(2) var A: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(3) var B: texture_storage_2d_array<rgba8unorm, write>;
fn at(p: vec2i, l: i32) -> vec4f { let n = i32(U.x); let q = (p + n) % n; return O[(l * n + q.y) * n + q.x]; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let l = i32(id.z); let c = at(p, l);
  let dx = at(p + vec2i(1, 0), l).a - at(p - vec2i(1, 0), l).a; let dy = at(p + vec2i(0, 1), l).a - at(p - vec2i(0, 1), l).a;
  let n = normalize(vec3f(-dx * 3.5, -dy * 3.5, 1.0));
  textureStore(A, p, l, vec4f(sqrt(c.rgb), c.a));
  textureStore(B, p, l, vec4f(n.xy * 0.5 + 0.5, 0.85, 0.4 + 0.6 * c.a));
}`;

export async function generateBark(gpu, N = 512, background) {
  const L = 6, usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
  const mk = (label) => gpu.createTexture({ label, size: [N, N, L], format: 'rgba8unorm', mipLevelCount: mipCount(N), usage });
  const A = mk('land.barkA'), B = mk('land.barkB');
  const fill = (async () => {
  const [p1, p2] = await Promise.all([gpu.compute('land.bark', GEN), gpu.compute('land.barkFin', FIN)]);
  const u = gpu.createBuffer({ data: new Uint32Array([N, 0, 0, 0]), usage: GPUBufferUsage.UNIFORM });
  const buf = gpu.createBuffer({ size: N * N * L * 16, usage: GPUBufferUsage.STORAGE });
  const enc = gpu.device.createCommandEncoder(), pass = enc.beginComputePass();
  const v = (t) => t.createView({ dimension: '2d-array', mipLevelCount: 1 });
  pass.setPipeline(p1); pass.setBindGroup(0, gpu.bindGroup(p1, [u, buf])); pass.dispatchWorkgroups(N / 8, N / 8, L);
  pass.setPipeline(p2); pass.setBindGroup(0, gpu.bindGroup(p2, [u, buf, v(A), v(B)])); pass.dispatchWorkgroups(N / 8, N / 8, L);
  pass.end(); gpu.device.queue.submit([enc.finish()]);
  await Promise.all([genMips(gpu, A), genMips(gpu, B)]);
  buf.destroy();
  })();
  if (background) background(fill); else await fill;
  return { A: A.createView({ dimension: '2d-array' }), B: B.createView({ dimension: '2d-array' }) };
}
