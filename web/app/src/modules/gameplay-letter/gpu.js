// Thin WebGPU helpers.
export const TAG = 'gameplay-letter';
const VF = () => GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;

/** Layout from a spec string list: u uniform, ud dynamic uniform, b storage, B rw storage, t tex, ta array, t3 3d, tc cube, d depth, da depth array, s sampler, sc comparison. */
export function layout(device, spec, vis = VF()) {
  return device.createBindGroupLayout({
    entries: spec.map((k, binding) => {
      const e = { binding, visibility: vis };
      switch (k) {
        case 'u': e.buffer = { type: 'uniform' }; break;
        case 'ud': e.buffer = { type: 'uniform', hasDynamicOffset: true }; break;
        case 'b': e.buffer = { type: 'read-only-storage' }; break;
        case 'B': e.buffer = { type: 'storage' }; break;
        case 't': e.texture = {}; break;
        case 'tu': e.texture = { sampleType: 'unfilterable-float' }; break;
        case 'ta': e.texture = { viewDimension: '2d-array' }; break;
        case 't3': e.texture = { viewDimension: '3d' }; break;
        case 'tc': e.texture = { viewDimension: 'cube' }; break;
        case 'd': e.texture = { sampleType: 'depth' }; break;
        case 'da': e.texture = { sampleType: 'depth', viewDimension: '2d-array' }; break;
        case 's': e.sampler = {}; break;
        case 'sc': e.sampler = { type: 'comparison' }; break;
        default: throw new Error('bad layout spec ' + k);
      }
      return e;
    }),
  });
}

export class Kit {
  constructor(ctx) {
    this.ctx = ctx; this.gpu = ctx.gpu; this.device = ctx.device; this.res = [];
    const d = this.device;
    this.sRepeat = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', maxAnisotropy: 8 });
    this.sClamp = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
    this.sLin = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.sRep3 = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    this.sCmp = d.createSampler({ magFilter: 'linear', minFilter: 'linear', compare: 'less-equal' });
  }
  keep(r) { this.res.push(r); return r; }
  layout(spec, vis) { return layout(this.device, spec, vis); }
  pl(...l) { return this.device.createPipelineLayout({ bindGroupLayouts: l }); }
  buf(label, size, usage, data) { return this.keep(this.gpu.createBuffer({ label: 'letter.' + label, size, usage: usage | GPUBufferUsage.COPY_DST, data, tag: TAG })); }
  ubo(label, floats) {
    const data = new Float32Array(Math.ceil(floats / 4) * 4), buf = this.buf(label, data.byteLength, GPUBufferUsage.UNIFORM);
    return { buf, data, up: () => this.gpu.write(buf, data), set: (i, a = 0, b = 0, c = 0, d = 0) => { const o = i * 4; data[o] = a; data[o + 1] = b; data[o + 2] = c; data[o + 3] = d; }, v3: (i, v, w = 0) => { const o = i * 4; data[o] = v[0]; data[o + 1] = v[1]; data[o + 2] = v[2]; data[o + 3] = w; } };
  }
  sbo(label, data) { return this.buf(label, data.byteLength, GPUBufferUsage.STORAGE, data); }
  tex(label, w, h, o = {}) {
    const { format = 'rgba8unorm', layers = 1, mips = 1, dim = '2d', usage } = o;
    const U = GPUTextureUsage;
    const t = this.keep(this.gpu.createTexture({ label: 'letter.' + label, size: [Math.max(1, w | 0), Math.max(1, h | 0), layers], format, mipLevelCount: mips, dimension: dim, usage: usage ?? (U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT), tag: TAG }));
    return t;
  }
  bg(l, entries) {
    return this.device.createBindGroup({
      layout: l, entries: entries.map((r, binding) => ({ binding, resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r })),
    });
  }
  async mod(label, code) {
    const { module, ok } = this.gpu.shader(code, 'letter.' + label, TAG);
    if (!(await ok)) throw new Error('shader ' + label + ' failed');
    return module;
  }
  async pipe(desc) {
    const p = await this.gpu.renderPipeline({ ...desc, label: 'letter.' + desc.label }, TAG);
    if (!p) throw new Error('pipeline ' + desc.label + ' failed');
    return p;
  }
  async fs(label, code, lay, o = {}) {
    const p = await this.gpu.fullscreen('letter.' + label, code, { layout: lay, source: TAG, ...o });
    if (!p) throw new Error('pipeline ' + label + ' failed');
    return p;
  }
  draw(enc, label, target, pipe, groups, load = 'clear') {
    const p = this.gpu.beginRenderPass(enc, 'letter.' + label, { colorAttachments: (Array.isArray(target) ? target : [target]).map((view) => ({ view, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] })) });
    p.setPipeline(pipe); groups.forEach((g, i) => g && p.setBindGroup(i, g)); p.draw(3); p.end();
    this.gpu.countDraw(1);
  }
  mesh(label, g) {
    const d = g.build ? g.build() : g;
    return { vb: this.buf(label + '.vb', d.vertices.byteLength, GPUBufferUsage.VERTEX, d.vertices), ib: this.buf(label + '.ib', d.indices.byteLength, GPUBufferUsage.INDEX, d.indices), n: d.indices.length };
  }

  async initMips() {
    if (this._mip) return;
    const code = `@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: sampler;
      @fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(t, s, i.uv, 0.0); }`;
    const L = this.layout(['t', 's'], GPUShaderStage.FRAGMENT), PL = this.pl(L);
    const fm = ['rgba8unorm', 'rgba8unorm-srgb', 'rgba16float'];
    const ps = await Promise.all(fm.map((format) => this.fs('mip', code, PL, { format })));
    this._mip = { L, p: Object.fromEntries(fm.map((f, i) => [f, ps[i]])) };
  }
  genMips(tex, enc) {
    const own = !enc; enc ||= this.device.createCommandEncoder();
    const pipe = this._mip.p[tex.format];
    for (let l = 0; l < tex.depthOrArrayLayers; l++) for (let m = 1; m < tex.mipLevelCount; m++) {
      const src = tex.createView({ dimension: '2d', baseMipLevel: m - 1, mipLevelCount: 1, baseArrayLayer: l, arrayLayerCount: 1 });
      const dst = tex.createView({ dimension: '2d', baseMipLevel: m, mipLevelCount: 1, baseArrayLayer: l, arrayLayerCount: 1 });
      const p = enc.beginRenderPass({ colorAttachments: [{ view: dst, loadOp: 'clear', storeOp: 'store' }] });
      p.setPipeline(pipe); p.setBindGroup(0, this.bg(this._mip.L, [src, this.sLin])); p.draw(3); p.end();
    }
    if (own) this.device.queue.submit([enc.finish()]);
  }
  /** Upload a canvas (or list of same-size canvases as an array) with mips. */
  canvasTex(label, cv, o = {}) {
    const list = Array.isArray(cv) ? cv : [cv], w = list[0].width, h = list[0].height;
    const mips = o.mips === false ? 1 : Math.floor(Math.log2(Math.max(w, h))) + 1;
    const t = this.tex(label, w, h, { format: o.srgb === false ? 'rgba8unorm' : 'rgba8unorm-srgb', layers: list.length, mips });
    list.forEach((c, i) => this.upload(t, c, i));
    if (mips > 1) this.genMips(t);
    return t;
  }
  upload(t, c, layer = 0) { this.device.queue.copyExternalImageToTexture({ source: c }, { texture: t, origin: [0, 0, layer] }, [c.width, c.height]); }
  destroy() { for (const r of this.res) r.destroy(); this.res = []; }
}

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })]; }
