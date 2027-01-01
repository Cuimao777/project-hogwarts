// Device creation, tracked resources, pipeline helpers and GPU timing.
import { reportError, reportWarning } from './errors.js';

const WANTED_FEATURES = [
  'timestamp-query', 'float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable',
  'indirect-first-instance', 'depth-clip-control', 'shader-f16', 'texture-compression-bc',
  'bgra8unorm-storage', 'clip-distances', 'subgroups', 'depth32float-stencil8', 'texture-formats-tier1',
];
const WANTED_LIMITS = {
  maxStorageBuffersPerShaderStage: 16,
  maxStorageBuffersInVertexStage: 16,
  maxStorageBuffersInFragmentStage: 16,
  maxSampledTexturesPerShaderStage: 48,
  maxStorageTexturesPerShaderStage: 8,
  maxSamplersPerShaderStage: 16,
  maxStorageBufferBindingSize: 1 << 30,
  maxBufferSize: 1 << 30,
  maxTextureDimension2D: 8192,
  maxTextureArrayLayers: 512,
  maxColorAttachmentBytesPerSample: 64,
  maxComputeWorkgroupStorageSize: 32768,
  maxComputeInvocationsPerWorkgroup: 512,
  maxInterStageShaderVariables: 20,
  maxVertexAttributes: 24,
  maxDynamicUniformBuffersPerPipelineLayout: 10,
};

const BPP = {
  r8unorm: 1, r8snorm: 1, r8uint: 1, r8sint: 1, stencil8: 1,
  rg8unorm: 2, rg8snorm: 2, rg8uint: 2, rg8sint: 2, r16float: 2, r16uint: 2, r16sint: 2, r16unorm: 2, r16snorm: 2, depth16unorm: 2,
  rgba16float: 8, rgba16uint: 8, rgba16sint: 8, rgba16unorm: 8, rgba16snorm: 8, rg32float: 8, rg32uint: 8, rg32sint: 8, 'depth32float-stencil8': 8,
  rgba32float: 16, rgba32uint: 16, rgba32sint: 16,
};
/** Bytes a texture occupies, counting each mip level. */
export function textureBytes(d) {
  const s = Array.isArray(d.size) || ArrayBuffer.isView(d.size) ? d.size : [d.size.width, d.size.height ?? 1, d.size.depthOrArrayLayers ?? 1];
  let w = s[0], h = s[1] ?? 1, l = s[2] ?? 1;
  const f = d.format || '';
  const bpp = BPP[f] || (/^bc[14]/.test(f) ? 0.5 : /^bc/.test(f) ? 1 : 4);
  let bytes = 0;
  for (let m = 0, n = d.mipLevelCount || 1; m < n; m++) {
    bytes += w * h * l * bpp;
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); if (d.dimension === '3d') l = Math.max(1, l >> 1);
  }
  return Math.round(bytes * (d.sampleCount || 1));
}

export class GPU {
  static async create(canvas) {
    if (!navigator.gpu) throw new Error('WebGPU is not available in this browser. Use a recent Chrome or Edge.');
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('No WebGPU adapter found.');
    const info = adapter.info || {};
    const requiredFeatures = WANTED_FEATURES.filter((f) => adapter.features.has(f));
    const requiredLimits = {};
    for (const [k, v] of Object.entries(WANTED_LIMITS)) {
      if (adapter.limits[k] !== undefined) requiredLimits[k] = Math.min(v, adapter.limits[k]);
    }
    let device;
    try { device = await adapter.requestDevice({ requiredFeatures, requiredLimits }); }
    catch (e) {
      reportWarning('gpu', 'requestDevice with extended limits failed, retrying: ' + e.message);
      const a2 = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      device = await a2.requestDevice({ requiredFeatures: requiredFeatures.filter((f) => !f.includes('tier')) });
    }
    const g = new GPU();
    g.adapter = adapter;
    g.device = device;
    g.info = {
      vendor: info.vendor || '', architecture: info.architecture || '', device: info.device || '',
      description: info.description || '', isFallback: !!(info.isFallbackAdapter ?? adapter.isFallbackAdapter),
      features: requiredFeatures,
    };
    g.info.isDiscrete = /nvidia|amd|radeon/i.test(g.info.vendor) && !g.info.isFallback;
    if (!/nvidia/i.test(g.info.vendor)) reportWarning('gpu', `WebGPU adapter is "${g.info.vendor} ${g.info.architecture}", not NVIDIA. Set your browser to "High performance" in Windows Graphics settings.`);
    g.features = new Set(requiredFeatures.filter((f) => device.features.has(f)));
    g.limits = device.limits;
    g.canvas = canvas;
    g.context = canvas.getContext('webgpu');
    g.format = navigator.gpu.getPreferredCanvasFormat();
    g.context.configure({ device, format: g.format, alphaMode: 'opaque', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    device.addEventListener('uncapturederror', (ev) => { reportError('webgpu', ev.error.message); });
    device.lost.then((l) => { g.lost = true; if (l.reason !== 'destroyed') reportError('webgpu', 'Device lost: ' + l.message); });
    g.timer = new GPUTimer(g);
    g._initShared();
    return g;
  }

  constructor() {
    this.vram = 0;
    this.vramByTag = {};
    this.owner = 'engine';
    this.ownerPrefixes = new Map(); // label prefix -> module id, for resources allocated outside their owner's hooks
    this.shared = [];               // [{bytes: () => ({owner: bytes})}] splits of shared engine buffers
    this.pipelineCount = 0;
    this.resourceCount = 0;
    this.frame = { drawCalls: 0, triangles: 0, dispatches: 0, passes: 0 };
  }

  has(f) { return this.features.has(f); }

  /** Attribute resources whose label starts with `prefix` to `owner`, whenever they are allocated. */
  claimLabels(owner, ...prefixes) { for (const p of prefixes) this.ownerPrefixes.set(p, owner); }
  ownerOf(label) {
    if (label && this.ownerPrefixes.size) for (const [p, o] of this.ownerPrefixes) if (label.startsWith(p)) return o;
    return this.owner;
  }
  /** VRAM per owner with shared engine buffers (instances, bones) charged to the modules using them. */
  vramReport() {
    const out = { ...this.vramByTag };
    for (const fn of this.shared) for (const [o, b] of Object.entries(fn())) { if (o === 'engine' || !(b > 0)) continue; out[o] = (out[o] || 0) + b; out.engine = (out.engine || 0) - b; }
    return out;
  }

  _track(res, bytes, tag) {
    tag = tag || this.owner;
    this.vram += bytes; this.resourceCount++;
    this.vramByTag[tag] = (this.vramByTag[tag] || 0) + bytes;
    const destroy = res.destroy.bind(res);
    let alive = true;
    res.byteSize = bytes;
    res.destroy = () => {
      if (!alive) return;
      alive = false;
      this.vram -= bytes; this.resourceCount--; this.vramByTag[tag] -= bytes;
      destroy();
    };
    return res;
  }

  /** createBuffer({label, size, usage, data, tag}). `data` implies COPY_DST and sets size. */
  createBuffer({ label, size, usage, data, tag }) {
    if (data) { size = Math.max(size || 0, data.byteLength); usage |= GPUBufferUsage.COPY_DST; }
    size = Math.max(16, Math.ceil(size / 4) * 4);
    const buf = this.device.createBuffer({ label, size, usage });
    if (data && data.byteLength) this.write(buf, data);
    return this._track(buf, size, tag || this.ownerOf(label));
  }

  write(buf, data, offset = 0, byteLength) {
    const len = byteLength ?? data.byteLength;
    if (len <= 0) return;
    if (ArrayBuffer.isView(data)) this.device.queue.writeBuffer(buf, offset, data.buffer, data.byteOffset, len);
    else this.device.queue.writeBuffer(buf, offset, data, 0, len);
  }

  createTexture(desc) {
    const { tag, ...d } = desc;
    const tex = this.device.createTexture(d);
    return this._track(tex, textureBytes(d), tag || this.ownerOf(d.label));
  }

  /** Compile WGSL and report errors with source context. Returns {module, ok: Promise<boolean>}. */
  shader(code, label = 'shader', source = this.owner) {
    this.device.pushErrorScope('validation');
    const module = this.device.createShaderModule({ label, code });
    this.device.popErrorScope().catch(() => {});
    if (this.precompile?.trusted(module)) return { module, ok: Promise.resolve(true) };
    const ok = module.getCompilationInfo().then((info) => {
      const errs = info.messages.filter((m) => m.type === 'error');
      if (!errs.length) return true;
      const lines = code.split('\n');
      const msg = errs.slice(0, 6).map((m) => `  ${label}:${m.lineNum}:${m.linePos} ${m.message}\n    > ${(lines[m.lineNum - 1] || '').trim()}`).join('\n');
      reportError(source, `WGSL compile error in ${label}\n${msg}`);
      return false;
    });
    return { module, ok };
  }

  /** Async pipeline creation that never throws; resolves to null on failure. */
  async renderPipeline(desc, source = this.owner) {
    try {
      const p = await this._owned(source, () => this.device.createRenderPipelineAsync(desc));
      this.pipelineCount++;
      return p;
    } catch (e) { reportError(source, `Pipeline "${desc.label}" failed: ${e.message}`); return null; }
  }
  async computePipeline(desc, source = this.owner) {
    try {
      const p = await this._owned(source, () => this.device.createComputePipelineAsync(desc));
      this.pipelineCount++;
      return p;
    } catch (e) { reportError(source, `Compute pipeline "${desc.label}" failed: ${e.message}`); return null; }
  }

  /** Convenience: compile + create a compute pipeline. */
  async compute(label, code, { layout = 'auto', entryPoint = 'main', constants, source } = {}) {
    source ??= this.owner;
    const { module, ok } = this.shader(code, label, source);
    return this._checked(ok, () => this.device.createComputePipelineAsync({ label, layout, compute: { module, entryPoint, constants } }), source, `Compute pipeline "${label}"`);
  }
  _owned(source, make) { const pc = this.precompile; if (!pc) return make(); pc.ownerHint = source; try { return make(); } finally { pc.ownerHint = null; } }
  /** Start compiling at once instead of waiting a round trip for validation; errors are reported in the usual order. */
  async _checked(ok, make, source, what) {
    let p = null, err = null;
    try { p = await this._owned(source, make); } catch (e) { err = e; }
    if (!(await ok)) return null;
    if (err) { reportError(source, `${what} failed: ${err.message}`); return null; }
    this.pipelineCount++;
    return p;
  }

  /** Convenience: fullscreen triangle pipeline. `code` must define fn fs(in: FullscreenOut) -> @location(0) vec4f (or more targets). */
  async fullscreen(label, code, { format = 'rgba16float', targets, blend, layout = 'auto', entryPoint = 'fs', depthStencil, constants, source } = {}) {
    source ??= this.owner;
    const { module, ok } = this.shader(FULLSCREEN_WGSL + code, label, source);
    return this._checked(ok, () => this.device.createRenderPipelineAsync({
      label, layout,
      vertex: { module, entryPoint: 'vsFullscreen' },
      fragment: { module, entryPoint, constants, targets: targets || [{ format, ...(blend ? { blend } : {}) }] },
      primitive: { topology: 'triangle-list' },
      ...(depthStencil ? { depthStencil } : {}),
    }), source, `Pipeline "${label}"`);
  }

  /** bindGroup(layoutOrPipeline, [res0, res1, ...] | {binding: res}, groupIndex) */
  bindGroup(layout, entries, group = 0, label) {
    if (layout.getBindGroupLayout) layout = layout.getBindGroupLayout(group);
    const list = Array.isArray(entries) ? entries.map((r, i) => [i, r]) : Object.entries(entries).map(([k, r]) => [Number(k), r]);
    return this.device.createBindGroup({
      label,
      layout,
      entries: list.filter(([, r]) => r != null).map(([binding, r]) => ({
        binding,
        resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r,
      })),
    });
  }

  /** Run fn inside validation + OOM error scopes. Returns {result, error}.
   *  With {defer:true} the scopes are popped without waiting; `checked` then resolves to the error (or null). */
  async scoped(source, fn, { defer = false } = {}) {
    this.device.pushErrorScope('out-of-memory');
    this.device.pushErrorScope('validation');
    let result, thrown;
    try { result = await fn(); } catch (e) { thrown = e; }
    const pv = this.device.popErrorScope(), po = this.device.popErrorScope();
    const checked = Promise.all([pv, po]).then(([v, o]) => { const err = v || o; if (err) reportError(source, 'WebGPU: ' + err.message); return err; });
    if (defer && !thrown) return { result, error: null, checked };
    const err = await checked;
    if (thrown) throw thrown;
    return { result, error: err };
  }

  /** Begin a render pass with timing + stats. */
  beginRenderPass(encoder, label, desc) {
    const ts = this.timer.writes(label);
    this.frame.passes++;
    return encoder.beginRenderPass({ label, ...desc, ...(ts ? { timestampWrites: ts } : {}) });
  }
  beginComputePass(encoder, label) {
    const ts = this.timer.writes(label);
    this.frame.passes++;
    return encoder.beginComputePass({ label, ...(ts ? { timestampWrites: ts } : {}) });
  }
  countDraw(tris = 0, n = 1) { this.frame.drawCalls += n; this.frame.triangles += tris; }

  _initShared() {
    const d = this.device;
    this.samplers = {
      linear: d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }),
      repeat: d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', maxAnisotropy: 8 }),
      repeat3d: d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' }),
      nearest: d.createSampler({ magFilter: 'nearest', minFilter: 'nearest' }),
      shadow: d.createSampler({ magFilter: 'linear', minFilter: 'linear', compare: 'less-equal' }),
    };
  }
}

export const FULLSCREEN_WGSL = /* wgsl */`
struct FullscreenOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vsFullscreen(@builtin(vertex_index) i: u32) -> FullscreenOut {
  var o: FullscreenOut;
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec2f(p.x, 1.0 - p.y);
  return o;
}
`;

export const BLEND = {
  alpha: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
  premult: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
  additive: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
  multiply: { color: { srcFactor: 'dst', dstFactor: 'zero' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
};

/** Growable storage buffer with a CPU mirror. */
export class GrowBuffer {
  constructor(gpu, label, strideFloats, capacity, usage = GPUBufferUsage.STORAGE) {
    this.gpu = gpu; this.label = label; this.stride = strideFloats; this.usage = usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
    this.version = 0;
    this.page = Math.max(1, Math.round(16384 / (strideFloats * 4))); // elements per dirty page (~16 KB)
    this._alloc(capacity);
    this.dirtyMin = Infinity; this.dirtyMax = 0;
  }
  _alloc(cap) {
    const old = this.u32;
    this.capacity = cap;
    this.f32 = new Float32Array(cap * this.stride);
    this.u32 = new Uint32Array(this.f32.buffer);
    if (old) this.u32.set(old);
    this.pages = new Uint8Array(Math.ceil(cap / this.page));
    if (this.buffer) this.buffer.destroy();
    this.buffer = this.gpu.createBuffer({ label: this.label, size: this.f32.byteLength, usage: this.usage, tag: 'engine' });
    this.version++;
  }
  ensure(n) {
    if (n <= this.capacity) return false;
    // large buffers grow by half so that a few extra elements do not double a 50 MB allocation
    let c = this.capacity; while (c < n) c = c * this.stride * 4 >= 8 << 20 ? Math.ceil((c * 1.5) / 1024) * 1024 : c * 2;
    this._alloc(c);
    this.markDirty(0, c);
    return true;
  }
  markDirty(start, count = 1) {
    if (start < this.dirtyMin) this.dirtyMin = start;
    if (start + count > this.dirtyMax) this.dirtyMax = start + count;
    if (count <= 0) return;
    const P = this.page, a = (start / P) | 0, b = Math.min(this.pages.length - 1, ((start + count - 1) / P) | 0);
    for (let i = a; i <= b; i++) this.pages[i] = 1;
  }
  /** Upload dirty ranges, merging neighbours so that scattered writes do not resend the whole buffer. */
  flush() {
    if (this.dirtyMax <= this.dirtyMin) return;
    const b = this.stride * 4, end = Math.min(this.dirtyMax, this.capacity), q = this.gpu.device.queue, buf = this.f32.buffer;
    const P = this.page, pages = this.pages, lo = this.dirtyMin;
    const a = (lo / P) | 0, z = ((end - 1) / P) | 0;
    if (z - a <= 4) q.writeBuffer(this.buffer, lo * b, buf, lo * b, (end - lo) * b);
    else {
      let i = a, runs = 0;
      while (i <= z) {
        if (!pages[i]) { i++; continue; }
        let j = i, last = i;
        while (j <= z && j - last <= 4) { if (pages[j]) last = j; j++; }
        if (++runs > 24) last = z;
        const s = Math.max(lo, i * P), e = Math.min(end, (last + 1) * P);
        q.writeBuffer(this.buffer, s * b, buf, s * b, (e - s) * b);
        i = last + 1;
      }
      if (!runs) q.writeBuffer(this.buffer, lo * b, buf, lo * b, (end - lo) * b);
    }
    pages.fill(0, a, z + 1);
    this.dirtyMin = Infinity; this.dirtyMax = 0;
  }
}

class GPUTimer {
  constructor(gpu) {
    this.gpu = gpu;
    this.enabled = gpu.has('timestamp-query');
    this.max = 128;
    this.results = {};
    this.total = 0;
    this.labels = [];
    this.active = false;
    if (!this.enabled) return;
    const d = gpu.device;
    this.querySet = d.createQuerySet({ type: 'timestamp', count: this.max * 2 });
    this.resolve = d.createBuffer({ size: this.max * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.ring = [0, 1, 2, 3].map(() => ({ buf: d.createBuffer({ size: this.max * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), busy: false }));
  }
  begin() { this.labels.length = 0; this.slot = this.enabled ? this.ring.find((r) => !r.busy) : null; this.active = !!this.slot; }
  writes(label) {
    if (!this.active || this.labels.length >= this.max) return null;
    const i = this.labels.length;
    this.labels.push(label);
    return { querySet: this.querySet, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 };
  }
  end(encoder) {
    this.pending = null;
    if (!this.active || !this.labels.length) return;
    const n = this.labels.length;
    encoder.resolveQuerySet(this.querySet, 0, n * 2, this.resolve, 0);
    encoder.copyBufferToBuffer(this.resolve, 0, this.slot.buf, 0, n * 16);
    this.pending = { slot: this.slot, labels: this.labels.slice() };
    this.active = false;
  }
  afterSubmit() {
    const p = this.pending; this.pending = null;
    if (!p) return;
    p.slot.busy = true;
    p.slot.buf.mapAsync(GPUMapMode.READ).then(() => {
      const a = new BigUint64Array(p.slot.buf.getMappedRange());
      const res = {};
      let sum = 0, first = null, last = 0n;
      for (let i = 0; i < p.labels.length; i++) {
        const b = a[i * 2], e = a[i * 2 + 1];
        if (e < b || b === 0n) continue;
        const ms = Number(e - b) / 1e6;
        if (ms > 1000) continue;
        res[p.labels[i]] = (res[p.labels[i]] || 0) + ms;
        sum += ms;
        if (first === null || b < first) first = b;
        if (e > last) last = e;
      }
      p.slot.buf.unmap();
      p.slot.busy = false;
      this.results = res;
      this.passSum = sum;
      this.total = first === null ? 0 : Number(last - first) / 1e6;
      this.samples = (this.samples || 0) + 1;
      this.onSample?.(this.total);
    }).catch(() => { p.slot.busy = false; });
  }
}
