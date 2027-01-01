// Caustics traced from the FFT wave field: a dense grid of light rays is refracted through the
// surface and splatted onto a receiver plane; intensity is the area compression of each cell.
import { bgl, ubuf } from './util.js';

const G = 256, SIZE = 512, MIPS = 8, MARGIN = 0.15;

const CODE = /* wgsl */`
@group(0) @binding(0) var<uniform> P: vec4f; // x focus distance (in tile units), y slope gain, z layer, w lod
@group(0) @binding(1) var slopeT: texture_2d_array<f32>;
@group(0) @binding(2) var smp: sampler;
struct VO { @builtin(position) pos: vec4f, @location(0) a: vec2f, @location(1) b: vec2f };
@vertex fn vs(@builtin(vertex_index) vi: u32) -> VO {
  let n = ${G}u;
  let cell = vi / 6u; let c = vi % 6u;
  var off = array<vec2u, 6>(vec2u(0, 0), vec2u(1, 0), vec2u(1, 1), vec2u(0, 0), vec2u(1, 1), vec2u(0, 1));
  let g = vec2f(vec2u(cell % n, cell / n) + off[c]) / f32(n);
  let uv = g * ${1 + 2 * MARGIN} - ${MARGIN};
  // tent-filtered slopes keep the focal lines smooth
  let e = exp2(P.w) / 256.0 * 0.75;
  var s = vec2f(0.0);
  for (var k = 0; k < 4; k++) { let o = vec2f(f32(k & 1) * 2.0 - 1.0, f32(k >> 1u) * 2.0 - 1.0) * e; s += textureSampleLevel(slopeT, smp, uv + o, i32(P.z), P.w).xy; }
  s *= 0.25 * P.y;
  let s2 = textureSampleLevel(slopeT, smp, vec2f(uv.y, uv.x) * 2.0 + 0.37, i32(P.z), P.w).yx * P.y * 0.3;
  let q = uv + (s + s2) * P.x;
  var o: VO; o.a = uv; o.b = q;
  o.pos = vec4f(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let ax = dpdx(i.a); let ay = dpdy(i.a);
  let bx = dpdx(i.b); let by = dpdy(i.b);
  let A = abs(ax.x * ay.y - ax.y * ay.x); let B = abs(bx.x * by.y - bx.y * by.x);
  let I = min(A / max(B, A / 12.0), 12.0);
  return vec4f(I, I, I, 1.0);
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO { var o: VO; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2f(p.x, 1.0 - p.y); return o; }
@fragment fn fs(i: VO) -> @location(0) vec4f { return textureSampleLevel(src, smp, i.uv, 0.0); }`;

export async function createBlit(gpu, format = 'rgba16float') {
  const L = bgl(gpu.device, ['t', 'smp'], GPUShaderStage.FRAGMENT);
  const { module } = gpu.shader(MIP, 'water.blit');
  const pipe = await gpu.renderPipeline({ label: 'water.blit', layout: gpu.device.createPipelineLayout({ bindGroupLayouts: [L] }), vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format }] } });
  return {
    chain(t, mips, layer = 0) {
      const steps = [];
      for (let m = 1; m < mips; m++) {
        const a = t.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: m - 1, mipLevelCount: 1 });
        const b = t.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
        steps.push([b, gpu.bindGroup(L, [a, gpu.samplers.linear])]);
      }
      return (enc) => { for (const [v, bg] of steps) { const p = enc.beginRenderPass({ colorAttachments: [{ view: v, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end(); } };
    },
  };
}

export async function createCaustics(ctx, fft, blit) {
  const { gpu, device } = ctx;
  const T = GPUTextureUsage;
  const t = gpu.createTexture({ label: 'water.caustics', size: [SIZE, SIZE, 2], format: 'rgba16float', mipLevelCount: MIPS, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT });
  const L = bgl(device, ['u', 'ta', 'smp']);
  const { module, ok } = gpu.shader(CODE, 'water.caustics');
  if (!(await ok)) throw new Error('caustics');
  const add = { srcFactor: 'one', dstFactor: 'one' };
  const pipe = await gpu.renderPipeline({ label: 'water.caustics', layout: device.createPipelineLayout({ bindGroupLayouts: [L] }), vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: { color: add, alpha: add } }] } });
  // layer 0: crisp mid-scale caustics; layer 1: broad, soft focusing for light shafts
  const cfg = [[0.085, 1.0, 2, 2.5], [0.11, 1.0, 1, 3.0]];
  const layers = cfg.map((c, i) => {
    const u = ubuf(gpu, 'caust', 16); gpu.write(u, new Float32Array(c));
    return { view: t.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, mipLevelCount: 1 }), bg: gpu.bindGroup(L, [u, fft.slopeView, gpu.samplers.repeat3d]), mip: blit.chain(t, MIPS, i) };
  });
  let last = -1;
  return {
    tex: t, view: t.createView({ dimension: '2d-array' }),
    run(enc, time) {
      if (time === last) return; last = time;
      for (const l of layers) {
        const p = gpu.beginRenderPass(enc, 'water.caustics', { colorAttachments: [{ view: l.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
        p.setPipeline(pipe); p.setBindGroup(0, l.bg); p.draw(G * G * 6); p.end();
        l.mip(enc);
      }
    },
  };
}
