// Heightfield-marched sun visibility for terrain beyond the shadow cascades.
import { LAND_UNIFORMS } from './shared.wgsl.js';
import { LAND_DATA } from './shared.wgsl.js';

const N = 1024;
export async function createFarShadow(ctx, land, enabled = true) {
  const gpu = ctx.gpu;
  if (!enabled) return { tex: gpu.createTexture({ label: 'land.farShadow', size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }), update() {} };
  const tex = gpu.createTexture({ label: 'land.farShadow', size: [N, N], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST });
  gpu.device.queue.writeTexture({ texture: tex }, new Uint8Array(N * N * 4).fill(255), { bytesPerRow: N * 4 }, [N, N]);
  const data = LAND_DATA.slice(0, LAND_DATA.indexOf('struct LandFields'));
  const pipe = await gpu.compute('land.farShadow', `
struct LandU { ${LAND_UNIFORMS.map((n) => `${n}: vec4f`).join(', ')} };
@group(0) @binding(0) var<uniform> land: LandU;
@group(0) @binding(1) var<storage, read> landH: array<f32>;
@group(0) @binding(2) var<uniform> L: vec4f;
@group(0) @binding(3) var outT: texture_storage_2d<rgba8unorm, write>;
${data}
fn march(p: vec2f, t0: f32, tmax: f32) -> f32 {
  let o = vec3f(p.x, max(landHeight(p), 0.0) + t0 * 0.3, p.y);
  var vis = 1.0; var t = t0;
  for (var i = 0; i < 56; i++) {
    let q = o + L.xyz * t;
    if (q.y > 2200.0 || t > tmax) { break; }
    let d = q.y - landHeight(q.xz);
    vis = min(vis, clamp(0.5 + d / (t * 0.035 + 1.0), 0.0, 1.0));
    if (vis <= 0.0) { break; }
    t = t * 1.11 + t0 * 0.5;
  }
  return vis;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let y = id.y + u32(L.w); if (y >= ${N}u) { return; }
  let uv = (vec2f(f32(id.x), f32(y)) + 0.5) / ${N}.0;
  let a = march(land.fld0.xy + uv / land.fld0.z, 10.0, 7000.0);
  let b = march(land.fld1.xy + uv / land.fld1.z, 40.0, 14000.0);
  textureStore(outT, vec2u(id.x, y), vec4f(a, b, 0.0, 1.0));
}`);
  const ub = gpu.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const bg = pipe && gpu.bindGroup(pipe, [land.ubuf, land.hbuf, ub, tex.createView()]);
  let cur = [0, 0, 0], row = -1, job = null;
  const run = (enc, y0, rows) => {
    gpu.write(ub, new Float32Array([job[0], job[1], job[2], y0]));
    const p = enc.beginComputePass(); p.setPipeline(pipe); p.setBindGroup(0, bg); p.dispatchWorkgroups(N / 8, rows / 8); p.end();
  };
  return {
    tex,
    update(L, immediate) {
      if (!pipe) return;
      const d = 1 - (L[0] * cur[0] + L[1] * cur[1] + L[2] * cur[2]);
      if (row < 0 && d > 2e-5) { job = [L[0], Math.max(L[1], 0.03), L[2]]; cur = [...L]; row = 0; if (d > 2e-3) immediate = true; }
      if (row < 0) return;
      const enc = gpu.device.createCommandEncoder();
      const rows = immediate ? N - row : 128;
      run(enc, row, rows); row += rows; if (row >= N) row = -1;
      gpu.device.queue.submit([enc.finish()]);
    },
  };
}
