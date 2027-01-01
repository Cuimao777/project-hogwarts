// Shared plumbing for the rendering module: parameter block layout, GPU helpers, quality presets.

// rxBuf layout. The first PARAMS entries are per-frame parameters; tables follow.
export const PARAM_NAMES = [
  'SUN_TOA',      // rgb top-of-atmosphere sun irradiance (scene units), w = mie scale
  'MOON_TOA',     // rgb moon irradiance for scattering, w = haze
  'ATMO',         // x cam altitude km, y ap range km, z ap strength, w ozone
  'SKY_TINT',     // rgb multiplier on sky, w saturation
  'SKY_GRAD',     // rgb extra inscatter for AP per unit opacity, w AP sun scale
  'SKY_NIGHT',    // rgb night zenith base, w horizon boost
  'SKY_NIGHT2',   // rgb night horizon base, w
  'SKY_OC',       // rgb overcast dome, w overcast blend
  'SKY_GLOW',     // rgb art glow around sun azimuth, w width
  'SKY_GLOW2',    // rgb anti-solar glow (belt of venus), w
  'SUN_DISK',     // rgb disk radiance, w angular radius
  'CLOUD0',       // x base (m), y thickness (m), z coverage, w density
  'CLOUD1',       // xy wind offset (m), z type (0 stratus..1 cumulus), w storm towers
  'CLOUD2',       // x cloud sea, y cirrus, z darkness, w erosion
  'CLOUD3',       // x shadow strength, y ambient, z silver, w evolution
  'CLOUD4',       // x shape scale 1/m, y fade distance, z extinction, w max march
  'CLOUD_SUN',    // rgb light reaching cloud layer, w = 1 if moon
  'CLOUD_DIR',    // xyz light dir for clouds, w
  'CLOUD_AMB',    // rgb ambient top, w bottom ambient scale
  'CLOUD_GND',    // rgb bounce from below, w
  'CIRRUS',       // rgb cirrus light, w altitude
  'CSM',          // cloud shadow map: xy center, z 1/extent, w plane y
  'FOG0',         // x density, y falloff, z base height, w anisotropy
  'FOG1',         // x lake mist density, y mist height, z valley mist density, w noise
  'FOG2',         // rgb albedo, w ambient scale
  'FOG3',         // x froxel far, y froxel near, z local light scatter, w interior dust
  'FOG4',         // x sun scatter scale, y indoor dust sun scale, z ground fog height, w enabled
  'FOG5',         // rgb fog ambient, w far fog scale
  'FOG6',         // rgb sun in fog, w shaft boost
  'FOG7',         // x haze density (uniform), y mountain mist, z mist top, w
  'FOGWIND',      // xyz drift offset, w time
  'FLASH',        // xyz bolt centre, w intensity
  'FLASH2',       // rgb colour, w radius
  'FLASH3',       // xyz ground strike, w scene flash
  'FLASH4',       // xyz direction from camera to flash, w
  'NIGHT',        // x star intensity, y milky way, z rotation, w moon halo
  'NIGHT2',       // x celestial tilt, y twinkle, z, w
  'MOON',         // xyz moon dir, w angular radius
  'MOON2',        // x phase angle, y brightness, z earthshine, w
  'TERR',         // terrain map: x0, z0, 1/size, enabled
  'TERR2',        // x far shadow strength, y sky vis strength, z, w
  'NEAR',         // near map: x0, z0, 1/size, enabled
  'GRID',         // room grid origin x, z, 1/cell, enabled
  'GRID2',        // dims x, z, list offset, leak
  'GRID3',        // pocket grid origin x, z, 1/cell, enabled
  'GRID4',        // dims x, z, offset, list offset
  'GI',           // x bounce, y interior scale, z sky vis, w ambient floor
  'GI2',          // origin of light volume xyz, w 1/cell
  'GI3',          // dims, w strength
  'GI4',          // x direct split, y, z, w
  'AMB_UP',       // rgb sky irradiance from above, w
  'AMB_SIDE',     // rgb side, w
  'AMB_DOWN',     // rgb ground bounce, w
  'AMB_SUN',      // rgb directional bounce/side tint toward sun, w
  'AMB_IN',       // rgb default interior ambient, w
  'CAMROOM',      // x room index of camera, y interior blend, z underwater, w
  'SCREEN',       // x contact on, y ssr on, z frame, w noise frame
  'SCREEN2',      // x ssgi, y, z, w
  'WET',          // x puddle level, y drip, z rain, w rainbow
  'PRINT',        // footprint map: xy origin, z 1/size, w enabled
  'SNOW',         // x sparkle, y frost, z dew, w
  'QUAL',         // x shadow taps, y pcss, z specular aa, w light quality
  'QUAL2',        // x, y, z, w
  'VIEWS',        // x main has clouds, y pano valid, z, w
  'MISC',         // x exposure, y sky exposure comp, z, w
  'METEOR_N',     // x count
  'DBG',
  'CLOUD5',       // x field threshold, y deck blend, z storm, w rain curtains
  'CLOUD6',       // x tower gain, y wisp, z golden, w evening sea
  'CLOUD7',       // rgb underside tint / haze, w
  'CLOUD8',       // rgb haze colour toward sun, w
  'CLOUD9',       // x sky layer base, y thickness, z coverage
  'FOG8',         // x valley haze density, y haze height, z start distance, w
  'FOG9',         // rgb haze colour, w sun share
  'FOG10',        // rgb haze glow toward sun, w layering
  'FOG11',        // x blizzard sheets, y, z, w
  'LOOK',         // x day, y golden, z dawn, w night
  'IN0',          // interior lights: x hook on, y near gain, z far gain, w upward attenuation
  'IN1',          // x local shadow taps, y ambient contrast, z leak masking in custom shaders, w fill light gain
  'IN2',          // x bounce directionality, y uniform bounce share, z direct-light occlusion, w indoor blend
  'SNOW2',        // x extra roof hold, y drift, z blue shade, w
];
export const P = Object.fromEntries(PARAM_NAMES.map((n, i) => [n, i]));
export const MAX_METEORS = 12;
export const METEOR_BASE = 96;           // 2 vec4 each
export const PARAM_COUNT = 128;
export const ROOM_STRIDE = 8;
export const MAX_ROOMS = 2048;
export const ROOM_BASE = PARAM_COUNT;
export const LIGHT_BASE = ROOM_BASE + MAX_ROOMS * ROOM_STRIDE; // 1 vec4 per light
export const MAX_L = 16384;
export const LSH_BASE = LIGHT_BASE + MAX_L; // 3 vec4 per local shadow slot
export const MAX_LSH = 8;
export const BUF_COUNT = LSH_BASE + MAX_LSH * 3;

export const PARAMS_WGSL = Object.entries(P).map(([n, i]) => `const RX_${n}: u32 = ${i}u;`).join('\n') + `
const RX_METEOR_BASE: u32 = ${METEOR_BASE}u;
const RX_ROOM_BASE: u32 = ${ROOM_BASE}u;
const RX_ROOM_STRIDE: u32 = ${ROOM_STRIDE}u;
const RX_LIGHT_BASE: u32 = ${LIGHT_BASE}u;
const RX_LSH_BASE: u32 = ${LSH_BASE}u;
fn rxP(i: u32) -> vec4f { return rxBuf[i]; }
`;

export class Params {
  constructor(gpu) {
    this.gpu = gpu;
    this.data = new Float32Array(BUF_COUNT * 4);
    this.buffer = gpu.createBuffer({ label: 'rxBuf', size: BUF_COUNT * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
  }
  set(name, x = 0, y = 0, z = 0, w = 0) {
    const o = (typeof name === 'number' ? name : P[name]) * 4, d = this.data;
    if (o !== o) throw new Error('bad param ' + name);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = w;
  }
  set3(name, v, w = 0) { this.set(name, v[0], v[1], v[2], w); }
  setC(name, i, v) { this.data[P[name] * 4 + i] = v; }
  get(name) { const o = P[name] * 4; return Array.from(this.data.subarray(o, o + 4)); }
  upload(start = 0, count = PARAM_COUNT) { this.gpu.device.queue.writeBuffer(this.buffer, start * 16, this.data.buffer, start * 16, count * 16); }
}

export const QUALITY = {
  low:    { name: 'low', shadowSize: 2048, shadowTaps: 6, pcss: 0, cloudScale: 0.25, cloudSteps: 56, froxel: [96, 54, 48], aoScale: 0.5, aoDirs: 2, ssr: 0, contact: 0, precip: 0.5, bloom: 5, lsh: 0, lshTaps: 1, trees: 0.55, chars: 0.5, shadowEvery: [2, 4, 8, 16], shadowMin: 2, refl: 0.6 },
  medium: { name: 'medium', shadowSize: 2048, shadowTaps: 8, pcss: 0, cloudScale: 0.33, cloudSteps: 76, froxel: [128, 72, 64], aoScale: 0.5, aoDirs: 2, ssr: 1, contact: 1, precip: 0.75, bloom: 6, lsh: 3, lshTaps: 4, trees: 0.8, chars: 0.75, shadowEvery: [1, 3, 6, 12], shadowMin: 1.5, refl: 0.8 },
  high:   { name: 'high', shadowSize: 2048, shadowTaps: 12, pcss: 1, cloudScale: 0.5, cloudSteps: 96, froxel: [160, 90, 64], aoScale: 0.5, aoDirs: 3, ssr: 1, contact: 1, precip: 1, bloom: 6, lsh: 6, lshTaps: 6, trees: 1, chars: 1, shadowEvery: [1, 2, 4, 8], shadowMin: 1, refl: 1 },
  ultra:  { name: 'ultra', shadowSize: 4096, shadowTaps: 16, pcss: 1, cloudScale: 0.5, cloudSteps: 128, froxel: [192, 108, 96], aoScale: 1, aoDirs: 3, ssr: 2, contact: 1, precip: 1.5, bloom: 7, lsh: 8, lshTaps: 10, trees: 1.1, chars: 1.3, shadowEvery: [1, 1, 2, 4], shadowMin: 1, refl: 1.25 },
};

// ---- GPU helpers ----
const VIS = () => GPUShaderStage.COMPUTE | GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX;
/** layout spec string list: 'u' uniform, 'b' ro storage, 'B' rw storage, 't' tex2d, 'T' unfilterable, 'd' depth, 'D' depth array,
 *  '3' tex3d, 'a' tex array, 'c' cube, 's' sampler, 'S' comparison, 'w:fmt' storage 2d, 'W:fmt' storage 3d, 'A:fmt' storage array */
export function layout(device, spec, vis = GPUShaderStage.COMPUTE) {
  return device.createBindGroupLayout({ entries: spec.map((s, binding) => {
    const [k, fmt] = s.split(':');
    const e = { binding, visibility: vis };
    switch (k) {
      case 'u': e.buffer = { type: 'uniform' }; break;
      case 'b': e.buffer = { type: 'read-only-storage' }; break;
      case 'B': e.buffer = { type: 'storage' }; break;
      case 't': e.texture = {}; break;
      case 'T': e.texture = { sampleType: 'unfilterable-float' }; break;
      case 'U': e.texture = { sampleType: 'unfilterable-float', viewDimension: '3d' }; break;
      case 'd': e.texture = { sampleType: 'depth' }; break;
      case 'D': e.texture = { sampleType: 'depth', viewDimension: '2d-array' }; break;
      case '3': e.texture = { viewDimension: '3d' }; break;
      case 'a': e.texture = { viewDimension: '2d-array' }; break;
      case 'c': e.texture = { viewDimension: 'cube' }; break;
      case 's': e.sampler = {}; break;
      case 'S': e.sampler = { type: 'comparison' }; break;
      case 'w': e.storageTexture = { format: fmt, access: 'write-only' }; break;
      case 'W': e.storageTexture = { format: fmt, access: 'write-only', viewDimension: '3d' }; break;
      case 'A': e.storageTexture = { format: fmt, access: 'write-only', viewDimension: '2d-array' }; break;
      default: throw new Error('bad layout spec ' + s);
    }
    return e;
  }) });
}
void VIS;

export class Kit {
  constructor(ctx) { this.ctx = ctx; this.gpu = ctx.gpu; this.device = ctx.device; this.r = ctx.renderer; this.ok = true; }
  /** Compute kernel. globals=true puts engine globals at group 0 and `spec` at group 1. */
  async kernel(label, code, spec, { globals = true, entry = 'main', lib } = {}) {
    const bgl = layout(this.device, spec);
    const pl = globals ? this.r.createPipelineLayout(bgl) : this.device.createPipelineLayout({ bindGroupLayouts: [bgl] });
    const src = (globals ? (lib ?? this.r.libraryWGSL()) : (lib || '')) + '\n' + code;
    const pipe = await this.gpu.compute(label, src, { layout: pl, entryPoint: entry });
    if (!pipe) { this.ok = false; return null; }
    return this._wrap(pipe, bgl, globals, label);
  }
  async fullscreen(label, code, spec, { globals = true, lib, ...o } = {}) {
    const bgl = layout(this.device, spec, GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX);
    const pl = globals ? this.r.createPipelineLayout(bgl) : this.device.createPipelineLayout({ bindGroupLayouts: [bgl] });
    const src = (globals ? (lib ?? this.r.libraryWGSL()) : (lib || '')) + '\n' + code;
    const pipe = await this.gpu.fullscreen(label, src, { layout: pl, ...o });
    if (!pipe) { this.ok = false; return null; }
    return this._wrap(pipe, bgl, globals, label);
  }
  _wrap(pipe, bgl, globals, label) {
    const gpu = this.gpu;
    const k = { pipe, bgl, group: globals ? 1 : 0, label, cache: new Map() };
    k.bind = (...res) => gpu.bindGroup(bgl, res, 0, label);
    k.run = (pass, bg, x, y = 1, z = 1, g0) => {
      pass.setPipeline(pipe); if (globals) pass.setBindGroup(0, g0); pass.setBindGroup(k.group, bg);
      pass.dispatchWorkgroups(x, y, z); gpu.frame.dispatches++;
    };
    k.draw = (enc, target, bg, { g0, load = 'clear', depth, label: l } = {}) => {
      const targets = Array.isArray(target) ? target : [target];
      const d = { colorAttachments: targets.map((view) => ({ view, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] })) };
      if (depth) d.depthStencilAttachment = depth;
      const pass = gpu.beginRenderPass(enc, l || label, d);
      pass.setPipeline(pipe); if (globals) pass.setBindGroup(0, g0); pass.setBindGroup(k.group, bg); pass.draw(3); pass.end(); gpu.countDraw(1);
    };
    return k;
  }
  /** Custom vertex/fragment pipeline with globals at group 0. */
  async pipeline(label, code, spec, { lib, vs = 'vs', fs = 'fs', blend, format = 'rgba16float', depth, topology = 'triangle-list' } = {}) {
    const bgl = spec ? layout(this.device, spec, GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX) : null;
    const pl = bgl ? this.r.createPipelineLayout(bgl) : this.r.createPipelineLayout();
    const { module, ok } = this.gpu.shader((lib ?? this.r.libraryWGSL()) + '\n' + code, label);
    if (!(await ok)) { this.ok = false; return null; }
    const pipe = await this.gpu.renderPipeline({ label, layout: pl, vertex: { module, entryPoint: vs },
      fragment: { module, entryPoint: fs, targets: [{ format, ...(blend ? { blend } : {}) }] },
      primitive: { topology }, ...(depth ? { depthStencil: depth } : {}) });
    if (!pipe) { this.ok = false; return null; }
    return this._wrap(pipe, bgl, true, label);
  }
  tex(label, w, h, format = 'rgba16float', { d, dim, mips = 1, storage = true, render = false, layers } = {}) {
    let usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC;
    if (storage) usage |= GPUTextureUsage.STORAGE_BINDING;
    if (render) usage |= GPUTextureUsage.RENDER_ATTACHMENT;
    const depth = d || layers || 1;
    const t = this.gpu.createTexture({ label, size: [Math.max(1, w | 0), Math.max(1, h | 0), depth], format, usage, mipLevelCount: mips, dimension: d ? '3d' : '2d', tag: 'rendering' });
    t.view = t.createView(layers || dim === '2d-array' ? { dimension: '2d-array' } : {});
    t.w = Math.max(1, w | 0); t.h = Math.max(1, h | 0);
    return t;
  }
  ubo(label, floats) {
    const data = new Float32Array(Math.ceil(floats / 4) * 4);
    const buf = this.gpu.createBuffer({ label, size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, tag: 'rendering' });
    return { buf, data, u32: new Uint32Array(data.buffer), upload: () => this.gpu.write(buf, data) };
  }
}

export const groups = (n, s = 8) => Math.ceil(n / s);
export const all = (...a) => a.every(Boolean);

/** Shared WGSL helpers available everywhere (added as a library before chunks). */
export const LIB_WGSL = PARAMS_WGSL + /* wgsl */`
fn rxIGN(p: vec2f) -> f32 { return ign(p + 5.588238 * (rxP(RX_SCREEN).w % 64.0)); }
fn rxLuma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn rxHG(c: f32, g: f32) -> f32 { let g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }
fn rxRemap(v: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return c + (v - a) / (b - a) * (d - c); }
fn rxSat(c: vec3f, s: f32) -> vec3f { return max(mix(vec3f(rxLuma(c)), c, s), vec3f(0.0)); }
// equirect-style mapping helpers for sky domes
fn rxDirToPano(d: vec3f) -> vec2f {
  let u = atan2(d.z, d.x) / TAU + 0.5;
  let e = asin(clamp(d.y, -1.0, 1.0)) / (PI * 0.5);
  return vec2f(u, 0.5 - 0.5 * sign(e) * sqrt(abs(e)));
}
fn rxPanoToDir(uv: vec2f) -> vec3f {
  let a = (uv.x - 0.5) * TAU; let s = (0.5 - uv.y) * 2.0; let e = sign(s) * s * s * PI * 0.5;
  return vec3f(cos(e) * cos(a), sin(e), cos(e) * sin(a));
}
fn rxScreenUV(p: vec3f) -> vec3f {
  let c = view.viewProj * vec4f(p, 1.0);
  let n = c.xy / max(c.w, 1e-5);
  return vec3f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5, c.w);
}
`;
