// HDR post chain: [taa] -> [motionBlur] -> [dof] -> [custom...] -> exposure + bloom -> tonemap -> [fxaa] -> output.
import { reportError } from './errors.js';

export const POST_ORDER = { taa: 100, motionBlur: 200, dof: 300, custom: 400, preTonemap: 500 };

const COMMON = /* wgsl */`
struct Post { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f };
// a: exposure, bloomStrength, bloomThreshold, dt   b: w, h, 1/w, 1/h   c: autoExposure on, minExp, maxExp, adaptSpeed
// d: vignette, saturation, contrast, debug   e: grain, time, tonemapper, fade
@group(0) @binding(0) var<uniform> P: Post;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
`;

const DOWN = COMMON + /* wgsl */`
@group(0) @binding(3) var<storage, read> expo: vec4f;
override FIRST: bool = false;
fn karis(c: vec3f) -> f32 { return 1.0 / (1.0 + lum(c)); }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src));
  let uv = i.uv;
  let a = textureSampleLevel(src, smp, uv + t * vec2f(-1, -1), 0).rgb;
  let b = textureSampleLevel(src, smp, uv + t * vec2f(1, -1), 0).rgb;
  let c = textureSampleLevel(src, smp, uv + t * vec2f(-1, 1), 0).rgb;
  let d = textureSampleLevel(src, smp, uv + t * vec2f(1, 1), 0).rgb;
  let e = textureSampleLevel(src, smp, uv, 0).rgb;
  if (FIRST) {
    let ex = expo.x;
    let A = min(a * ex, vec3f(60)); let B = min(b * ex, vec3f(60)); let C = min(c * ex, vec3f(60)); let D = min(d * ex, vec3f(60));
    let w = vec4f(karis(A), karis(B), karis(C), karis(D));
    var col = (A * w.x + B * w.y + C * w.z + D * w.w) / (w.x + w.y + w.z + w.w);
    let l = max(col.r, max(col.g, col.b));
    let th = P.a.z; let knee = th * 0.6;
    var soft = clamp(l - th + knee, 0.0, 2.0 * knee); soft = soft * soft / (4.0 * knee + 1e-4);
    col *= max(soft, l - th) / max(l, 1e-4);
    return vec4f(col, 1);
  }
  let f = textureSampleLevel(src, smp, uv + t * vec2f(-2, 0), 0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(2, 0), 0).rgb
        + textureSampleLevel(src, smp, uv + t * vec2f(0, -2), 0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(0, 2), 0).rgb;
  return vec4f((a + b + c + d) * 0.125 + e * 0.25 + f * 0.0625, 1);
}`;

const UP = COMMON + /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); let uv = i.uv;
  var c = textureSampleLevel(src, smp, uv, 0).rgb * 4.0;
  c += (textureSampleLevel(src, smp, uv + vec2f(t.x, 0), 0).rgb + textureSampleLevel(src, smp, uv - vec2f(t.x, 0), 0).rgb + textureSampleLevel(src, smp, uv + vec2f(0, t.y), 0).rgb + textureSampleLevel(src, smp, uv - vec2f(0, t.y), 0).rgb) * 2.0;
  c += textureSampleLevel(src, smp, uv + t, 0).rgb + textureSampleLevel(src, smp, uv - t, 0).rgb + textureSampleLevel(src, smp, uv + vec2f(t.x, -t.y), 0).rgb + textureSampleLevel(src, smp, uv + vec2f(-t.x, t.y), 0).rgb;
  return vec4f(c / 16.0, 1);
}`;

const EXPOSURE = /* wgsl */`
struct Post { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f };
@group(0) @binding(0) var<uniform> P: Post;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> expo: vec4f; // x final exposure, y adapted log lum, z init flag
var<workgroup> acc: array<f32, 256>;
var<workgroup> wacc: array<f32, 256>;
@compute @workgroup_size(256) fn main(@builtin(local_invocation_index) li: u32) {
  let dim = vec2f(textureDimensions(src));
  var s = 0.0; var ws = 0.0;
  for (var k = 0u; k < 8u; k++) {
    let n = li * 8u + k;
    let uv = (vec2f(f32(n % 64u), f32(n / 64u)) + 0.5) / vec2f(64, 32);
    let c = textureLoad(src, vec2i(uv * dim), 0).rgb;
    let l = clamp(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 1e-5, 100.0);
    let w = 1.0 - 0.6 * length(uv - 0.5);
    s += log2(l) * w; ws += w;
  }
  acc[li] = s; wacc[li] = ws;
  workgroupBarrier();
  for (var st = 128u; st > 0u; st >>= 1u) { if (li < st) { acc[li] += acc[li + st]; wacc[li] += wacc[li + st]; } workgroupBarrier(); }
  if (li == 0u) {
    let avg = acc[0] / wacc[0];
    var cur = expo.y;
    if (expo.z < 0.5 || P.c.w <= 0.0) { cur = avg; } else { cur = mix(cur, avg, 1.0 - exp(-P.a.w * P.c.w)); }
    var e = P.a.x;
    if (P.c.x > 0.001) {
      // partial adaptation around the model's base exposure
      let measured = exp2(cur) * P.a.x;
      let corr = clamp(pow(0.16 / max(measured, 1e-5), P.c.x * 0.5), P.c.y, P.c.z);
      e *= corr;
    }
    expo = vec4f(e, cur, 1.0, avg);
  }
}`;

export const DEFAULT_TONEMAP = /* wgsl */`
// AgX-like filmic curve (minimal AgX fit) with a gentle look.
fn agxContrast(x: vec3f) -> vec3f { let x2 = x * x; let x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
fn tonemapAgX(c: vec3f) -> vec3f {
  let m = mat3x3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  let mi = mat3x3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  var v = m * max(c, vec3f(1e-10));
  v = clamp((log2(v) + 12.47393) / 16.5, vec3f(0), vec3f(1));
  v = agxContrast(v);
  return mi * v; // display encoded
}
fn tonemapACES(x: vec3f) -> vec3f {
  let m1 = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  let m2 = mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  let v = m1 * x; let r = m2 * ((v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081));
  return pow(clamp(r, vec3f(0), vec3f(1)), vec3f(1.0 / 2.2));
}
// Input: exposed linear HDR. Output: display-encoded 0..1.
fn tonemap(c: vec3f, mode: f32) -> vec3f {
  if (mode > 0.5) { return tonemapAgX(c * 1.3); }
  return tonemapACES(c * 1.1);
}
// Display-space grade hook.
fn grade(c: vec3f, uv: vec2f) -> vec3f { return c; }
`;

const tonemapWGSL = (tm) => COMMON + tm + /* wgsl */`
@group(0) @binding(3) var bloomTex: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> expo: vec4f;
fn h12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  var c = textureSampleLevel(src, smp, i.uv, 0).rgb;
  if (P.d.w > 0.5) { return vec4f(clamp(c, vec3f(0), vec3f(1)), 1); }
  c = c * expo.x + textureSampleLevel(bloomTex, smp, i.uv, 0).rgb * P.a.y;
  let q = i.uv - 0.5;
  c *= mix(1.0, saturate(1.0 - dot(q, q) * 1.1), P.d.x);
  var o = tonemap(c, P.e.z);
  let l = lum(o);
  o = mix(vec3f(l), o, P.d.y);
  o = clamp((o - 0.5) * P.d.z + 0.5, vec3f(0), vec3f(1));
  o = grade(o, i.uv);
  let n = h12(i.pos.xy + fract(P.e.y) * 91.7) + h12(i.pos.yx * 1.3 + 7.1) - 1.0;
  o += n * (P.e.x + 1.0 / 255.0);
  return vec4f(clamp(o, vec3f(0), vec3f(1)) * P.e.w, 1);
}`;

const FXAA = COMMON + /* wgsl */`
override ON: bool = true;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let t = P.b.zw; let uv = i.uv;
  let M = textureSampleLevel(src, smp, uv, 0).rgb;
  if (!ON) { return vec4f(M, 1); }
  let NW = lum(textureSampleLevel(src, smp, uv + vec2f(-1, -1) * t, 0).rgb);
  let NE = lum(textureSampleLevel(src, smp, uv + vec2f(1, -1) * t, 0).rgb);
  let SW = lum(textureSampleLevel(src, smp, uv + vec2f(-1, 1) * t, 0).rgb);
  let SE = lum(textureSampleLevel(src, smp, uv + vec2f(1, 1) * t, 0).rgb);
  let m = lum(M);
  let lo = min(m, min(min(NW, NE), min(SW, SE))); let hi = max(m, max(max(NW, NE), max(SW, SE)));
  if (hi - lo < max(0.03, hi * 0.1)) { return vec4f(M, 1); }
  var dir = vec2f(-((NW + NE) - (SW + SE)), (NW + SW) - (NE + SE));
  let red = max((NW + NE + SW + SE) * 0.03125, 1.0 / 128.0);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), vec2f(-8), vec2f(8)) * t;
  let A = 0.5 * (textureSampleLevel(src, smp, uv + dir * (1.0 / 3.0 - 0.5), 0).rgb + textureSampleLevel(src, smp, uv + dir * (2.0 / 3.0 - 0.5), 0).rgb);
  let B = A * 0.5 + 0.25 * (textureSampleLevel(src, smp, uv - dir * 0.5, 0).rgb + textureSampleLevel(src, smp, uv + dir * 0.5, 0).rgb);
  let lb = lum(B);
  return vec4f(select(B, A, lb < lo || lb > hi), 1);
}`;

export class PostChain {
  constructor(renderer) {
    this.r = renderer; this.gpu = renderer.gpu;
    this.settings = { bloom: 0.06, bloomThreshold: 1.2, autoExposure: 0.6, minExposure: 0.6, maxExposure: 1.8, adaptSpeed: 2.5, vignette: 0.35, saturation: 1.05, contrast: 1.04, grain: 0.008, tonemapper: 0, fxaa: true, fade: 1, exposureBias: 0 };
    this.effects = [];
    this.data = new Float32Array(20);
    this.ubo = this.gpu.createBuffer({ label: 'post', size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.expo = this.gpu.createBuffer({ label: 'exposure', size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC, data: new Float32Array([1, 0, 0, 0]) });
    this.snap = false;
  }
  async init() {
    const g = this.gpu, add = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
    const F = GPUShaderStage.FRAGMENT;
    const base = [{ binding: 0, visibility: F, buffer: {} }, { binding: 1, visibility: F, texture: {} }, { binding: 2, visibility: F, sampler: {} }];
    this.lA = g.device.createBindGroupLayout({ entries: [...base, { binding: 3, visibility: F, buffer: { type: 'read-only-storage' } }] });
    this.lB = g.device.createBindGroupLayout({ entries: [...base, { binding: 3, visibility: F, texture: {} }, { binding: 4, visibility: F, buffer: { type: 'read-only-storage' } }] });
    const A = { layout: g.device.createPipelineLayout({ bindGroupLayouts: [this.lA] }) };
    this.lBpl = g.device.createPipelineLayout({ bindGroupLayouts: [this.lB] });
    [this.pDown0, this.pDown, this.pUp, this.pExpo, this.pTone, this.pFxaa, this.pCopy] = await Promise.all([
      g.fullscreen('bloomDown0', DOWN, { ...A, constants: { FIRST: 1 } }),
      g.fullscreen('bloomDown', DOWN, { ...A, constants: { FIRST: 0 } }),
      g.fullscreen('bloomUp', UP, { ...A, blend: add }),
      g.compute('exposure', EXPOSURE),
      g.fullscreen('tonemap', tonemapWGSL(DEFAULT_TONEMAP), { format: 'rgba8unorm', layout: this.lBpl }),
      g.fullscreen('fxaa', FXAA, { ...A, format: g.format, constants: { ON: 1 } }),
      g.fullscreen('blit', FXAA, { ...A, format: g.format, constants: { ON: 0 } }),
    ]);
  }
  /**
   * Install a replacement for exposure+bloom+tonemap+output. backend = { execute(ctx), present(enc, outView) }.
   * ctx: { encoder, input, inputTex, outView, view, exposure, dt, time, camera, snap, settings, width, height }.
   * Effects registered with addEffect still run first. Debug views keep using the built-in path.
   */
  setBackend(b) { this.backend = b; }
  /** Replace tonemapping. wgsl must define fn tonemap(c: vec3f, mode: f32) -> vec3f and fn grade(c: vec3f, uv: vec2f) -> vec3f. */
  async setTonemapper(wgsl) {
    const p = await this.gpu.fullscreen('tonemap.custom', tonemapWGSL(wgsl), { format: 'rgba8unorm', layout: this.lBpl });
    if (p) this.pTone = p;
    return !!p;
  }

  /**
   * Add an HDR effect. { name, slot: 'taa'|'motionBlur'|'dof'|'custom'|'preTonemap', order, enabled,
   *   execute(ctx) } where ctx = { encoder, input (view), output (view), inputTex, outputTex, depth, normal, view, width, height, camera, dt }.
   * The effect must write the full output. Return false to skip (input passes through).
   * Adding a second effect to a named slot (taa/motionBlur/dof) replaces the first.
   */
  addEffect(e) {
    const slot = e.slot || 'custom';
    if (['taa', 'motionBlur', 'dof'].includes(slot)) this.effects = this.effects.filter((x) => x.slot !== slot);
    const fx = { enabled: true, order: POST_ORDER[slot] ?? 400, owner: this.gpu.owner, ...e, slot };
    fx.remove = () => { this.effects = this.effects.filter((x) => x !== fx); };
    this.effects.push(fx); this.effects.sort((a, b) => a.order - b.order);
    return fx;
  }
  getEffect(name) { return this.effects.find((e) => e.name === name || e.slot === name); }

  /** Helper to build a simple fullscreen HDR effect from WGSL. Bindings: 0 src, 1 sampler, 2 depth, 3 uniform (array<vec4f,8>), group(1) = engine globals. */
  async createEffect({ name, slot, order, code, params = () => [], enabled = true, globals = false }) {
    const g = this.gpu, F = GPUShaderStage.FRAGMENT;
    const bgl = g.device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: F, texture: {} }, { binding: 1, visibility: F, sampler: {} },
      { binding: 2, visibility: F, texture: { sampleType: 'depth' } }, { binding: 3, visibility: F, buffer: {} },
    ] });
    const layout = g.device.createPipelineLayout({ bindGroupLayouts: globals ? [this.r.globalLayout, bgl] : [bgl] });
    const gi = globals ? 1 : 0;
    const head = (globals ? this.r.libraryWGSL() : '') + `
@group(${gi}) @binding(0) var fxSrc: texture_2d<f32>;
@group(${gi}) @binding(1) var fxSmp: sampler;
@group(${gi}) @binding(2) var fxDepth: texture_depth_2d;
@group(${gi}) @binding(3) var<uniform> fxParams: array<vec4f, 8>;
`;
    const pipe = await g.fullscreen('fx.' + name, head + code, { layout });
    if (!pipe) return null;
    const ubo = g.createBuffer({ label: name, size: 128, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const arr = new Float32Array(32); let cache = new Map(), ver = -1;
    return this.addEffect({ name, slot, order, enabled, execute: (c) => {
      const p = params(c) || []; arr.fill(0); arr.set(p.slice ? p.slice(0, 32) : p); g.write(ubo, arr);
      if (ver !== this.version) { cache = new Map(); ver = this.version; }
      let bg = cache.get(c.input); if (!bg) { bg = g.bindGroup(bgl, [c.input, g.samplers.linear, c.depth, ubo]); cache.set(c.input, bg); }
      const pass = g.beginRenderPass(c.encoder, 'post.' + name, { colorAttachments: [{ view: c.output, loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(pipe);
      if (globals) pass.setBindGroup(0, c.view.globalBG);
      pass.setBindGroup(gi, bg); pass.draw(3); pass.end(); g.countDraw(1);
    } });
  }

  resize(w, h) {
    this.targets?.forEach((t) => t.destroy());
    const g = this.gpu, U = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST;
    this.w = w; this.h = h; this.version = (this.version || 0) + 1; this.cache = new Map();
    const mk = (label, W, H, format = 'rgba16float') => { const t = g.createTexture({ label, size: [Math.max(1, W), Math.max(1, H)], format, usage: U, tag: 'engine' }); return t; };
    this.ping = [mk('postA', w, h), mk('postB', w, h)];
    this.pingV = this.ping.map((t) => t.createView());
    this.ldr = mk('ldr', w, h, 'rgba8unorm'); this.ldrV = this.ldr.createView();
    this.mips = []; let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < 6 && mw >= 4 && mh >= 4; i++) { const t = mk('bloom' + i, mw, mh); this.mips.push({ t, v: t.createView() }); mw >>= 1; mh >>= 1; }
    this.targets = [...this.ping, this.ldr, ...this.mips.map((m) => m.t)];
  }
  _bg(key, pipe, entries) { let b = this.cache.get(key); if (!b) { b = this.gpu.bindGroup(pipe, entries); this.cache.set(key, b); } return b; }
  _bgA(key, v) { return this._bg(key, this.lA, [this.ubo, v, this.gpu.samplers.linear, this.expo]); }
  _fs(enc, label, pipe, target, bg, load = 'clear') {
    const p = this.gpu.beginRenderPass(enc, label, { colorAttachments: [{ view: target, loadOp: load, storeOp: 'store' }] });
    p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end(); this.gpu.countDraw(1);
  }
  resetExposure() { this.snap = true; }

  execute(enc, view, outView, { exposure, dt, time, debug, camera }) {
    const S = this.settings, g = this.gpu, smp = g.samplers.linear;
    let input = view.colorView, inputTex = view.color, key = 'src', pi = 0;
    if (!debug) {
      for (const fx of this.effects) {
        const en = typeof fx.enabled === 'function' ? fx.enabled(camera) : fx.enabled;
        if (!en) continue;
        try {
          const r = fx.execute({ encoder: enc, input, inputTex, output: this.pingV[pi], outputTex: this.ping[pi], depth: view.depthView, normal: view.normalView, view, width: this.w, height: this.h, camera, dt, renderer: this.r });
          if (r === false) continue;
          input = this.pingV[pi]; inputTex = this.ping[pi]; key = 'p' + pi; pi ^= 1;
        } catch (e) { fx.enabled = false; reportError(fx.owner, e, `post effect '${fx.name}' disabled`); }
      }
    }
    this._usedBackend = false;
    if (this.backend && !debug) {
      try {
        this.backend.execute({ encoder: enc, input, inputTex, outView, view, exposure: exposure * Math.pow(2, S.exposureBias + (camera?.exposure || 0)), baseExposure: exposure,
          bias: S.exposureBias + (camera?.exposure || 0), dt, time, camera, snap: this.snap, settings: S, width: this.w, height: this.h, renderer: this.r });
        this.snap = false; this._usedBackend = true; return;
      } catch (e) { reportError('post', e, 'post backend disabled'); this.backend = null; }
    }
    const d = this.data;
    d.set([exposure * Math.pow(2, S.exposureBias + (camera?.exposure || 0)), S.bloom, S.bloomThreshold, dt,
      this.w, this.h, 1 / this.w, 1 / this.h,
      S.autoExposure, S.minExposure, S.maxExposure, this.snap ? 0 : S.adaptSpeed,
      S.vignette, S.saturation, S.contrast, debug ? 1 : 0,
      S.grain, time, S.tonemapper, S.fade]);
    this.snap = false;
    g.write(this.ubo, d);

    const cp = g.beginComputePass(enc, 'post.exposure');
    cp.setPipeline(this.pExpo); cp.setBindGroup(0, this._bg('e' + key, this.pExpo, [this.ubo, input, this.expo])); cp.dispatchWorkgroups(1); cp.end();

    if (!debug && this.mips.length) {
      this._fs(enc, 'post.bloom', this.pDown0, this.mips[0].v, this._bgA('d' + key, input));
      for (let i = 1; i < this.mips.length; i++) this._fs(enc, 'post.bloom', this.pDown, this.mips[i].v, this._bgA('dn' + i, this.mips[i - 1].v));
      for (let i = this.mips.length - 1; i > 0; i--) this._fs(enc, 'post.bloom', this.pUp, this.mips[i - 1].v, this._bgA('up' + i, this.mips[i].v), 'load');
    }
    this._fs(enc, 'post.tonemap', this.pTone, this.ldrV, this._bg('t' + key, this.lB, [this.ubo, input, smp, this.mips[0]?.v || this.r.dummy.black, this.expo]));
    this._lastFx = S.fxaa && !debug;
    this.present(enc, outView);
  }
  present(enc, outView) { if (this._usedBackend && this.backend) return this.backend.present(enc, outView); this._fs(enc, 'post.output', this._lastFx ? this.pFxaa : this.pCopy, outView, this._bgA('f', this.ldrV)); }
}
