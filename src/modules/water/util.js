// Shared helpers for the water module: GPU plumbing, half floats, uniform layout.
import { UniformBlock } from '../../engine/uniforms.js';

export const NWAVES = 24;
export const NRINGS = 12;
export const NSWELLS = 4;
export const NHULLS = 12;
export const NDRY = 8;
export const NGLINTS = 24;
export const NWAKES = 16;
export const NWIN = 12;

export const WATER_BLOCK = new UniformBlock('LkU', [
  ['reflVP', 'mat4x4f'],
  ['reflInvVP', 'mat4x4f'],
  ['reflCam', 'vec4f'],    // xyz secondary camera, w mode (0 none, 1 reflection, 2 refraction-up)
  ['reflInfo', 'vec4f'],   // w, h, near, mips
  ['time', 'vec4f'],       // x wrapped sim time, y dt, z level, w cam height above surface
  ['cam', 'vec4f'],        // xyz main camera, w mode (0 above, 1 below, 2 straddle, 3 dry room)
  ['sea', 'vec4f'],        // x sea state 0..1.5, y Hs, z choppiness, w rain
  ['wind', 'vec4f'],       // xy dir, z strength, w gustiness
  ['drift', 'vec4f'],      // xy accumulated drift (m), zw mist drift
  ['casc', 'vec4f'],       // cascade slope scales
  ['cascL', 'vec4f'],      // cascade tile sizes
  ['field', 'vec4f'],      // x0 z0 1/sx 1/sz
  ['simA', 'vec4f'],       // ripple sim: center x z, 1/size, active
  ['simB', 'vec4f'],       // wake field: center x z, 1/size, active
  ['env', 'vec4f'],        // x leaves, y mist, z ice, w foam
  ['absorb', 'vec4f'],     // rgb extinction /m, w turbidity
  ['scatter', 'vec4f'],    // rgb scattering albedo, w caustic strength
  ['light', 'vec4f'],      // rgb downwelling irradiance at surface, w key fraction
  ['lightDirW', 'vec4f'],  // refracted light dir (pointing up toward source), w godray strength
  ['tune', 'vec4f'],       // x glitter, y distort, z refl gain, w debug
  ['tune2', 'vec4f'],      // x exposure adapt underwater, y ior, z meniscus, w underwater fog scale
  ['counts', 'vec4f'],     // rings, swells, hulls, dry
  ['counts2', 'vec4f'],    // glints, wakes, windows, waves
  ['misc', 'vec4f'],       // x harbour shelter at cam, y near plane for mask, z quality, w wave sharpen
  ['amb', 'vec4f'],        // rgb ambient irradiance/pi from the sky
  ['ext', 'vec4f'],        // rgb view extinction underwater, w max view distance
  ['scatW', 'vec4f'],      // rgb underwater scattering albedo, w window glow
  ['misc2', 'vec4f'],      // x bed detail, y bed gain, z geometry gain underwater, w village y
  ['misc3', 'vec4f'],      // x interior caustics, yzw spare
  ['downK', 'vec4f'],
  ['envp', 'vec4f'],       // envelope phases, zw spare
  ['village', 'vec4f'],    // x z radius glow
  ['below', 'vec4f'],      // x tiled capture, y wobble, z absorption, w rim
  ['look', 'vec4f'],       // x shadow depression angle, y deep mood, z spray, w night
  ['mass', 'vec4f', 2],    // submerged mass: x z dirx dirz | halfLen halfWid depth strength
  ['waves', 'vec4f', NWAVES],      // kx kz amp phase
  ['rings', 'vec4f', NRINGS * 2],  // x z age amp | radius speed wavelength life
  ['swells', 'vec4f', NSWELLS * 2],// x z dirx dirz | len width amp phase
  ['hulls', 'vec4f', NHULLS * 2],  // x y z yaw | halfLen halfWid pitch roll
  ['dry', 'vec4f', NDRY * 2],      // cx cy cz yaw | hx hy hz round
  ['glints', 'vec4f', NGLINTS * 2],// x y z size | r g b 0
  ['wakes', 'vec4f', NWAKES * 2],  // x z dirx dirz | speed size strength age
  ['horizon', 'vec4f', 128],
  ['wins', 'vec4f', NWIN * 2],     // x y z w | nx nz h intensity
]);

export const U_WGSL = WATER_BLOCK.wgsl;

// ---- half float ----
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = v; const x = u32[0];
  const s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 112; let m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return s; m = (m | 0x800000) >> (1 - e); return s | ((m + 0x1000) >> 13); }
  if (e >= 31) return s | 0x7bff;
  return s | ((e << 10) + ((m + 0x1000) >> 13));
}
export function halfArray(src) { const o = new Uint16Array(src.length); for (let i = 0; i < src.length; i++) o[i] = toHalf(src[i]); return o; }

// ---- layout helpers ----
export function bgl(device, spec, vis = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT) {
  return device.createBindGroupLayout({ entries: spec.map((t, binding) => {
    const [type, fmt] = t.split(':');
    switch (type) {
      case 'u': return { binding, visibility: vis, buffer: { type: 'uniform' } };
      case 's': return { binding, visibility: vis, buffer: { type: 'read-only-storage' } };
      case 'rw': return { binding, visibility: vis, buffer: { type: 'storage' } };
      case 't': return { binding, visibility: vis, texture: { sampleType: 'float' } };
      case 'ta': return { binding, visibility: vis, texture: { sampleType: 'float', viewDimension: '2d-array' } };
      case 't3': return { binding, visibility: vis, texture: { sampleType: 'float', viewDimension: '3d' } };
      case 'tu': return { binding, visibility: vis, texture: { sampleType: 'unfilterable-float' } };
      case 'd': return { binding, visibility: vis, texture: { sampleType: 'depth' } };
      case 'smp': return { binding, visibility: vis, sampler: { type: 'filtering' } };
      case 'w': return { binding, visibility: vis, texture: undefined, storageTexture: { access: 'write-only', format: fmt || 'rgba16float' } };
      case 'wa': return { binding, visibility: vis, storageTexture: { access: 'write-only', format: fmt || 'rgba16float', viewDimension: '2d-array' } };
    }
    throw new Error('bad binding ' + t);
  }).map((e) => { if (!e.texture) delete e.texture; return e; }) });
}
export const cbgl = (device, spec) => bgl(device, spec, GPUShaderStage.COMPUTE);

export function tex(gpu, label, w, h, format = 'rgba16float', o = {}) {
  const T = GPUTextureUsage;
  return gpu.createTexture({ label: 'water.' + label, size: [w, h, o.layers || 1], format, mipLevelCount: o.mips || 1,
    usage: o.usage ?? (T.TEXTURE_BINDING | T.RENDER_ATTACHMENT | T.COPY_DST | T.COPY_SRC), dimension: o.dimension || '2d' });
}
export const stex = (gpu, label, w, h, format = 'rgba16float', o = {}) => tex(gpu, label, w, h, format, { ...o, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });

export const ubuf = (gpu, label, size) => gpu.createBuffer({ label: 'water.' + label, size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
export const sbuf = (gpu, label, size, data) => gpu.createBuffer({ label: 'water.' + label, size, data, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });

export async function cpipe(gpu, label, code, layout, entryPoint = 'main', constants) {
  const { module, ok } = gpu.shader(code, 'water.' + label);
  const desc = { label: 'water.' + label, layout: gpu.device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint, constants } };
  if (gpu._checked) {
    const q = await gpu._checked(ok, () => gpu.device.createComputePipelineAsync(desc), 'water', `Compute pipeline "${desc.label}"`);
    if (!q) throw new Error('water compute pipeline failed: ' + label);
    return q;
  }
  if (!(await ok)) throw new Error('water compute shader failed: ' + label);
  const p = await gpu.computePipeline(desc);
  if (!p) throw new Error('water compute pipeline failed: ' + label);
  return p;
}

/** Pipelines that include the engine library; rebuilt if another module changes chunks later. */
export class LibPipes {
  constructor(ctx) { this.ctx = ctx; this.list = []; this.key = this.sig(); }
  sig() { const r = this.ctx.renderer; return Object.values(r.chunks).join('\n').length + ':' + (r.extraLib?.length || 0) + ':' + Object.values(r.chunks).map((c) => c.length).join(','); }
  async add(label, code, build, { lighting = true } = {}) {
    const h = { label, code, build, lighting, pipe: null };
    this.list.push(h);
    h.pipe = await this._build(h);
    if (!h.pipe) throw new Error('water pipeline failed: ' + label);
    return h;
  }
  async _build(h) {
    const { gpu, renderer } = this.ctx;
    const { module, ok } = gpu.shader('diagnostic(off, derivative_uniformity);\n' + renderer.libraryWGSL({ lighting: h.lighting }) + '\n' + h.code, 'water.' + h.label, 'water');
    // compile while validation is in flight
    const built = Promise.resolve().then(() => h.build(module)).catch(() => null);
    if (!(await ok)) return null;
    return built;
  }
  check() {
    const r = this.ctx.renderer;
    if (r.generation === this.gen) return;
    this.gen = r.generation;
    const k = this.sig(); if (k === this.key) return;
    this.key = k;
    const p = Promise.all(this.list.map(async (h) => { const np = await this._build(h); if (np) h.pipe = np; }));
    r._track?.(p);
  }
}

export const FS_VS = /* wgsl */`
struct LkFS { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn lkVsFS(@builtin(vertex_index) i: u32) -> LkFS {
  var o: LkFS; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2f(p.x, 1.0 - p.y); return o;
}`;

export function fsPipe(ctx, pipes, label, code, layout, o = {}) {
  return pipes.add(label, FS_VS + code, (module) => ctx.gpu.renderPipeline({
    label: 'water.' + label, layout,
    vertex: { module, entryPoint: 'lkVsFS' },
    fragment: { module, entryPoint: o.entry || 'lkFs', targets: o.targets || [{ format: o.format || 'rgba16float', ...(o.blend ? { blend: o.blend } : {}) }], constants: o.constants },
    primitive: { topology: 'triangle-list' },
    ...(o.depth ? { depthStencil: o.depth } : {}),
  }, 'water'), { lighting: o.lighting ?? true });
}

export function drawFS(gpu, enc, label, target, pipe, groups, load = 'clear') {
  const p = gpu.beginRenderPass(enc, label, { colorAttachments: [{ view: target, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
  p.setPipeline(pipe); groups.forEach((g, i) => g && p.setBindGroup(i, g)); p.draw(3); p.end(); gpu.countDraw(1);
}

export const toVec = (p) => {
  if (!p) return null;
  if (Array.isArray(p) || ArrayBuffer.isView(p)) return p.length === 2 ? [p[0], 0, p[1]] : [p[0], p[1], p[2]];
  if (typeof p === 'object' && 'x' in p) return [p.x, p.y ?? 0, p.z ?? 0];
  if (p.position) return toVec(p.position);
  if (p.pos) return toVec(p.pos);
  return null;
};
