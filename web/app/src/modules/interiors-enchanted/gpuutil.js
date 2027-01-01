// Small GPU helpers: mip generation, readback for debugging.

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(src, smp, i.uv, 0.0); }
`;
const mipPipes = new Map();
export async function mipPipeline(gpu, format) {
  if (!mipPipes.has(format)) mipPipes.set(format, gpu.fullscreen('ench_mip_' + format, MIP, { format }));
  return mipPipes.get(format);
}
export const mipCount = (w, h) => Math.floor(Math.log2(Math.max(w, h))) + 1;

/** Generate mips for layers [l0, l0+n) of a texture. */
export function genMips(gpu, pipe, tex, l0 = 0, n = 1, enc = null) {
  const own = !enc;
  enc ||= gpu.device.createCommandEncoder();
  for (let l = l0; l < l0 + n; l++) {
    for (let m = 1; m < tex.mipLevelCount; m++) {
      const s = tex.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m - 1, mipLevelCount: 1 });
      const d = tex.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
      const p = enc.beginRenderPass({ colorAttachments: [{ view: d, loadOp: 'clear', storeOp: 'store' }] });
      p.setPipeline(pipe); p.setBindGroup(0, gpu.bindGroup(pipe, [s, gpu.samplers.linear])); p.draw(3); p.end();
    }
  }
  if (own) gpu.device.queue.submit([enc.finish()]);
}

export async function readbackURL(gpu, tex, layer = 0, w = tex.width, h = tex.height, x = 0, y = 0, bg = [40, 40, 40]) {
  const d = gpu.device, bpr = Math.ceil((w * 4) / 256) * 256;
  const buf = d.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = d.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: tex, origin: [x, y, layer] }, { buffer: buf, bytesPerRow: bpr }, [w, h]);
  d.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const src = new Uint8Array(buf.getMappedRange());
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = src[j * bpr + i * 4 + 3] / 255, o = (j * w + i) * 4;
    for (let k = 0; k < 3; k++) out[o + k] = src[j * bpr + i * 4 + k] + bg[k] * (1 - a);
    out[o + 3] = 255;
  }
  buf.unmap(); buf.destroy();
  const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
  const b = await c.convertToBlob({ type: 'image/png' });
  return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
}
