// Small helpers shared across the landscape module.
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

export function lin(hex) {
  const h = parseInt(hex.replace('#', ''), 16);
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
}
/** WGSL vec3f literal from an sRGB hex. */
export const C = (hex, k = 1) => `vec3f(${lin(hex).map((v) => (v * k).toFixed(4)).join(', ')})`;
export const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(6)));

const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
export const pack4 = (a, b, c, d) => (u8(a) | (u8(b) << 8) | (u8(c) << 16) | (u8(d) << 24)) >>> 0;
const s8 = (x) => Math.round(clamp(x, -1, 1) * 127) & 255;
export const spack4 = (a, b, c, d) => (s8(a) | (s8(b) << 8) | (s8(c) << 16) | (s8(d) << 24)) >>> 0;

/** Fast raw geometry writer in the engine's 64-byte vertex layout. */
export class Geo {
  constructor(vc = 1024, ic = vc * 3) { this._v(vc); this.idx = new Uint32Array(ic); this.n = 0; this.m = 0; this.mat = 0; this.col = 0xffffffff; this.ext = 0x000000ff; this.tan = 0; this.u0 = 0; this.u1 = 0; }
  _v(c) { const b = new ArrayBuffer(c * 64); if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf, 0, this.n * 64)); this.buf = b; this.f = new Float32Array(b); this.u = new Uint32Array(b); this.cap = c; }
  v(x, y, z, nx, ny, nz, s = 0, t = 0) {
    if (this.n >= this.cap) this._v(this.cap * 2);
    const o = this.n * 16, F = this.f, U = this.u;
    F[o] = x; F[o + 1] = y; F[o + 2] = z; U[o + 3] = this.mat; F[o + 4] = nx; F[o + 5] = ny; F[o + 6] = nz; U[o + 7] = this.ext;
    F[o + 8] = s; F[o + 9] = t; U[o + 10] = this.col; U[o + 11] = this.tan; U[o + 12] = 0; U[o + 13] = 0; F[o + 14] = this.u0; F[o + 15] = this.u1;
    return this.n++;
  }
  tri(a, b, c) {
    if (this.m + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.m++] = a; this.idx[this.m++] = b; this.idx[this.m++] = c;
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  build(bounds) {
    const vertices = this.n === this.cap ? this.buf : this.buf.slice(0, this.n * 64);
    return { vertices, indices: this.idx.slice(0, this.m), vertexCount: this.n, bounds };
  }
}

export function toHalf(arr) {
  if (typeof Float16Array !== 'undefined') return new Uint16Array(new Float16Array(arr).buffer);
  const out = new Uint16Array(arr.length), fb = new Float32Array(1), ib = new Uint32Array(fb.buffer);
  for (let i = 0; i < arr.length; i++) {
    fb[0] = arr[i]; const x = ib[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
    out[i] = e <= 0 ? s : e >= 31 ? s | 0x7c00 : s | (e << 10) | (m >>> 13);
  }
  return out;
}

export const mipCount = (n) => Math.floor(Math.log2(n)) + 1;

/** Upload an rgba8 2D texture or array. layers: array of Uint8Array. */
export function tex2D(gpu, label, w, h, data, { format = 'rgba8unorm', layers = 1, mips = 1, usage = 0, bpp = 4 } = {}) {
  const t = gpu.createTexture({ label, size: [w, h, layers], format, mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | usage });
  if (data) {
    const list = Array.isArray(data) ? data : [data];
    list.forEach((d, i) => gpu.device.queue.writeTexture({ texture: t, origin: [0, 0, i] }, d, { bytesPerRow: w * bpp, rowsPerImage: h }, [w, h, 1]));
  }
  return t;
}

let mipPipe = {};
/** Generate mips for an rgba8unorm (or other renderable) texture array by blitting. */
export async function genMips(gpu, tex, format = 'rgba8unorm', mode = 'avg') {
  const key = format + mode;
  if (!mipPipe[key]) mipPipe[key] = gpu.fullscreen('land.mip.' + key, `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  ${mode === 'cutout' ? `
  // alpha-weighted colour; coverage is restored by the sampling threshold
  let d = vec2f(textureDimensions(src)); let p = vec2i(i.pos.xy) * 2;
  var c = vec3f(0.0); var a = 0.0; var cs = vec3f(0.0);
  for (var k = 0; k < 4; k++) { let s = textureLoad(src, p + vec2i(k & 1, k >> 1), 0); c += s.rgb * s.a; cs += s.rgb; a += s.a; }
  let rgb = select(cs * 0.25, c / max(a, 1e-4), a > 1e-3);
  return vec4f(rgb, a * 0.25);` : 'return textureSampleLevel(src, smp, i.uv, 0.0);'}
}`, { format });
  const pipe = await mipPipe[key];
  const enc = gpu.device.createCommandEncoder();
  for (let l = 0; l < tex.depthOrArrayLayers; l++) for (let m = 1; m < tex.mipLevelCount; m++) {
    const s = tex.createView({ dimension: '2d', baseMipLevel: m - 1, mipLevelCount: 1, baseArrayLayer: l, arrayLayerCount: 1 });
    const d = tex.createView({ dimension: '2d', baseMipLevel: m, mipLevelCount: 1, baseArrayLayer: l, arrayLayerCount: 1 });
    const p = enc.beginRenderPass({ colorAttachments: [{ view: d, loadOp: 'clear', storeOp: 'store' }] });
    p.setPipeline(pipe); p.setBindGroup(0, gpu.bindGroup(pipe, mode === 'cutout' ? [s] : [s, gpu.samplers.linear])); p.draw(3); p.end();
  }
  gpu.device.queue.submit([enc.finish()]);
}
