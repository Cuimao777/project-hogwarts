// Forward+ clustered renderer with reversed-Z infinite depth, GPU-driven instancing,
// cascaded shadows, secondary views and extensible passes.
import { m4, v3, frustumPlanes, DEG } from './math.js';
import { VIEW_BLOCK, WORLD_BLOCK, MAX_CASCADES, MAX_WIND_SOURCES, USER_SLOTS } from './uniforms.js';
import { STRUCTS_WGSL, NOISE_WGSL, WIND_WGSL, GLOBAL_BINDINGS_WGSL, HELPERS_WGSL, LIGHT_HOOK_WGSL, SURFACE_WGSL } from './shaders/common.js';
import { PATTERNS_WGSL } from './shaders/materials.js';
import { FALLBACK_CHUNKS, CHUNK_ORDER } from './shaders/fallbacks.js';
import { SMOKE_WGSL } from './shaders/smoke.js';
import { SCENE_BINDINGS_WGSL, VERTEX_WGSL, DEFAULT_HOOKS, meshMainWGSL, alphaTestWGSL } from './shaders/mesh.js';
import { VERTEX_LAYOUT, setGeometryResolvers } from './geometry.js';
import { MaterialLibrary, RENDER_CLASSES } from './materials.js';
import { Scene, DEFAULT_VIEW_MASK, LAYERS, layerMask, MAX_CULL_VIEWS } from './scene.js';
import { LightSystem, CLUSTER } from './lights.js';
import { PostChain } from './post.js';
import { ParticleSystem } from './particles.js';
import { DebugDraw } from './debugDraw.js';
import { createNoiseTextures } from './noise.js';
import { BLEND, FULLSCREEN_WGSL } from './gpu.js';
import { reportError, reportWarning } from './errors.js';

export const HDR_FORMAT = 'rgba16float';
export const DEPTH_FORMAT = 'depth32float';
export const NORMAL_FORMAT = 'rgba16float';

export const DEBUG_MODES = { none: 0, normals: 1, depth: 2, albedo: 3, material: 4, shadows: 5, lod: 6, ao: 7, roughness: 8, lights: 9, cascades: 10, shelter: 11, vertex: 12, uv: 13, lighting: 14, lightgroups: 15, wireframe: 100 };
const PASS_SLOT = { main: 0, pre: 1, shadow: 2, lshadow: 3, debug: 4, wire: 5 };
const SHADOW_CLASSES = ['opaque', 'cutout', 'skywindow', 'water', 'transparent'], PRE_CLASSES = ['opaque', 'skywindow', 'portal', 'cutout'], MAIN_CLASSES = ['opaque', 'cutout', 'skywindow', 'portal'];
const NO_CLIP = [0, 0, 0, 1];
const MESH_BUFFERS = [VERTEX_LAYOUT, { arrayStride: 4, stepMode: 'instance', attributes: [{ shaderLocation: 10, offset: 0, format: 'uint32' }] }];
const VIEW_KINDS = { main: 0, reflection: 1, portal: 2, shadow: 3, custom: 4 };
export const EXT_SLOTS = { rxBuf: 'buf', rxGrid: 'buf', rxViewA: '2d', rxViewB: '2d', rxTexA: '2d', rxTexB: '2d', rxTexC: '2d', rxArr: '2d-array', rxViewVol: '3d', rxVolA: '3d', rxVolB: '3d', rxShadow: 'depth-array' };
const EXT_NAMES = Object.keys(EXT_SLOTS);
export const PASS_STAGES = ['preCompute', 'compute', 'afterShadows', 'afterPrepass', 'afterOpaque', 'afterSky', 'afterWater', 'transparent', 'afterTransparent', 'overlay', 'afterPost'];

const SKY_PASS = /* wgsl */`
@vertex fn vsSky(@builtin(vertex_index) i: u32) -> FullscreenOut {
  var o: FullscreenOut; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2f(p.x, 1.0 - p.y); return o;
}
@fragment fn fsSky(i: FullscreenOut) -> @location(0) vec4f {
  if (view.info.y != 0u && view.info.x == 0u) { return vec4f(0.05, 0.05, 0.07, 1); }
  let d = viewRay(i.uv);
  var c = skyBackground(d, i.pos.xy);
  if (any(c != c)) { c = vec3f(0); }
  return vec4f(min(c, vec3f(60000.0)), 1);
}`;

const ENV_PASS = /* wgsl */`
@group(1) @binding(0) var<uniform> face: vec4f; // x face, y roughness
@fragment fn fsEnv(i: FullscreenOut) -> @location(0) vec4f {
  let p = vec2f(i.uv.x * 2.0 - 1.0, 1.0 - i.uv.y * 2.0);
  var d: vec3f;
  switch (u32(face.x)) {
    case 0u: { d = vec3f(1, p.y, -p.x); } case 1u: { d = vec3f(-1, p.y, p.x); }
    case 2u: { d = vec3f(p.x, 1, -p.y); } case 3u: { d = vec3f(p.x, -1, p.y); }
    case 4u: { d = vec3f(p.x, p.y, 1); } default: { d = vec3f(-p.x, p.y, -1); }
  }
  d = normalize(d);
  var c = skyRadiance(d);
  if (face.y > 0.0) {
    // cheap prefilter: blend toward a cosine-blurred hemisphere estimate
    let t = normalize(cross(d, select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(d.y) > 0.95))); let b = cross(d, t);
    var acc = c; let k = face.y * 1.1;
    for (var j = 0; j < 8; j++) { let a = f32(j) * 2.39996; let r = sqrt((f32(j) + 0.5) / 8.0) * k; acc += skyRadiance(normalize(d + (t * cos(a) + b * sin(a)) * r)); }
    c = acc / 9.0;
  }
  return vec4f(min(c, vec3f(1000.0)), 1);
}`;

class RenderView {
  constructor(r, o) {
    this.r = r; this.name = o.name || 'view'; this.kind = o.kind || 'custom'; this.opts = o;
    this.owner = r.gpu.owner;
    this.block = VIEW_BLOCK.clone();
    this.ubo = r.gpu.createBuffer({ label: 'view.' + this.name, size: VIEW_BLOCK.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, tag: 'engine' });
    this.isShadow = this.kind === 'shadow';
    if (!this.isShadow) this.grid = r.lights.createGrid();
    this.view = m4.create(); this.proj = m4.create(); this.viewProj = m4.create(); this.prevViewProj = m4.create();
    this.invView = m4.create(); this.invProj = m4.create(); this.invViewProj = m4.create();
    this.position = [0, 0, 0]; this.near = 0.05; this.planes = new Float32Array(24);
    this.clipPlane = o.clipPlane || null;
    this.mask = o.layers !== undefined ? (typeof o.layers === 'number' ? o.layers : layerMask(o.layers)) : DEFAULT_VIEW_MASK;
    this.enabled = o.enabled ?? true;
    this.scale = o.scale ?? 1; this.fixedSize = o.width ? [o.width, o.height || o.width] : null;
    this.every = o.every || 1; this.lodScale = o.lodScale || 1; this.distScale = o.distScale || 1;
    this.features = { ao: false, transparent: true, water: this.kind !== 'reflection', particles: true, sky: true, ...(o.features || {}) };
    if (this.kind === 'main') this.features.ao = true;
    this.version = 0; this.rendered = false; this.frame = 0;
    this.info = new Float32Array(20);
    this.infoU = r.gpu.createBuffer({ label: 'viewInfo', size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, tag: 'engine' });
    this.cull = { planes: this.planes, mode: 0 };
    this.jitter = [0, 0];
  }
  /** Set camera matrices. position derived from the view matrix if omitted. */
  setMatrices(view, proj, position, near) {
    this.view.set(view); this.proj.set(proj);
    m4.invert(this.view, this.invView);
    this.position = position ? [...position] : [this.invView[12], this.invView[13], this.invView[14]];
    this.near = near ?? (proj[14] || 0.05);
  }
  setLookAt(eye, target, fovDeg = 60, near = 0.05, up = [0, 1, 0]) {
    this.setMatrices(m4.lookAt(eye, target, up), m4.perspectiveReversedInf(fovDeg * DEG, this.width / this.height, near), eye, near);
  }
  _finalize(prev) {
    if (prev) this.prevViewProj.set(this.viewProj);
    const P = this.projJ || (this.projJ = m4.create());
    P.set(this.proj);
    P[8] -= this.jitter[0]; P[9] -= this.jitter[1];
    m4.multiply(P, this.view, this.viewProj);
    if (!prev) this.prevViewProj.set(this.viewProj);
    m4.invert(P, this.invProj); m4.invert(this.viewProj, this.invViewProj);
    frustumPlanes(this.viewProj, this.planes);
  }
  _upload(r) {
    const b = this.block, iv = this.invView, P = this.projJ || this.proj;
    b.set('view', this.view).set('proj', P).set('viewProj', this.viewProj).set('invViewProj', this.invViewProj).set('invView', iv).set('invProj', this.invProj).set('prevViewProj', this.prevViewProj);
    const t = 1 / Math.abs(P[5] || 1), asp = Math.abs(P[5] / (P[0] || 1));
    b.set('camPos', this.position[0], this.position[1], this.position[2], this.near);
    b.set('camFwd', -iv[8], -iv[9], -iv[10], t);
    const sx = P[0] < 0 ? -1 : 1;
    b.set('camRight', iv[0] * sx, iv[1] * sx, iv[2] * sx, asp);
    b.set('camUp', iv[4], iv[5], iv[6], 2 * Math.atan(t));
    const w = this.width || 1, h = this.height || 1;
    b.set('viewport', w, h, 1 / w, 1 / h);
    b.set('clipPlane', this.clipPlane || NO_CLIP);
    const pj = this.prevJitter || this.jitter;
    b.set('jitter', this.jitter[0], this.jitter[1], pj[0], pj[1]);
    b.set('clusterZ', LightSystem.clusterZ());
    b.set('clusterDim', CLUSTER.x, CLUSTER.y, CLUSTER.z, CLUSTER.maxPerCluster);
    b.set('info', VIEW_KINDS[this.kind] ?? 4, this.kind === 'main' ? r.debugMode : 0, this.clipPlane ? 1 : 0, r.frameIndex);
    b.set('params', r.exposure, this.lodScale, this.clearance || 0, 0);
    r.gpu.write(this.ubo, b.f32);
  }
  resize(w, h) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (w === this.width && h === this.height) return;
    this._free();
    this.width = w; this.height = h; this.version++;
    const g = this.r.gpu, T = GPUTextureUsage, base = T.RENDER_ATTACHMENT | T.TEXTURE_BINDING | T.COPY_SRC | T.COPY_DST;
    const mk = (l, format, usage = base) => g.createTexture({ label: `${this.name}.${l}`, size: [w, h], format, usage, tag: this.kind === 'main' ? 'engine' : this.owner || 'engine' });
    this.color = mk('hdr', HDR_FORMAT); this.colorView = this.color.createView();
    this.colorCopy = mk('hdrCopy', HDR_FORMAT); this.colorCopyView = this.colorCopy.createView();
    this.depth = mk('depth', DEPTH_FORMAT); this.depthView = this.depth.createView();
    this.depthCopy = mk('depthCopy', DEPTH_FORMAT); this.depthCopyView = this.depthCopy.createView();
    this.normal = mk('normal', NORMAL_FORMAT); this.normalView = this.normal.createView();
    this.aoView = null; this.globalKey = -1; this.passCache = new Map();
    this.opts.onResize?.(this);
  }
  _free() { for (const k of ['color', 'colorCopy', 'depth', 'depthCopy', 'normal']) { this[k]?.destroy(); this[k] = null; } }
  destroy() { this._free(); this.ubo.destroy(); this.grid?.destroy(); this.infoU.destroy(); this.r.views = this.r.views.filter((v) => v !== this); this.destroyed = true; }
}

export class Renderer {
  constructor(gpu) {
    this.gpu = gpu; this.device = gpu.device;
    this.materials = new MaterialLibrary(gpu);
    this.lights = new LightSystem(gpu);
    this.lights.onError = reportError;
    this.scene = new Scene(gpu, this.materials);
    this.scene.resolveGroup = (g) => this.lights.groupId(g);
    setGeometryResolvers((m) => this.materials.id(m), (g) => this.lights.groupId(g));
    this.world = WORLD_BLOCK.clone();
    this.worldU = gpu.createBuffer({ label: 'world', size: WORLD_BLOCK.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.chunks = { ...FALLBACK_CHUNKS, patterns: PATTERNS_WGSL };
    this.chunkOwner = {};
    this.extraLib = [];
    this.customDebug = [];
    this.debugModes = { ...DEBUG_MODES };
    this.debugMode = 0; this.debugName = 'none';
    this.shaders = []; this.pipelines = new Map(); this.modules = new Map(); this.pending = new Set();
    this.generation = 1;
    this._epoch = 1; this._fnEpoch = 1; this._rev = 0; this._fnShaders = new Set();
    this.compile = { started: 0, done: 0, queued: 0 };
    this._bgQueue = []; this._bgActive = 0; this.bgLimit = 6;
    this.passes = []; this.views = [];
    this.frameIndex = 0; this.exposure = 1;
    this.settings = { shadows: true, ao: true, aoStrength: 1, inShaderFog: true, giStrength: 1, renderScale: 1, shadowSize: 2048, cascades: 4, shelterSize: 2048, shelterExtent: 600, shelter: true, jitter: false, envSize: 64 };
    this.userSlots = new Map();
    this.globalKey = 0;
    this.shadowProvider = null; // { update(ctx) -> [{view, proj, split, texel, minRadius}], softness }
    this.aoProvider = null;     // { render(ctx) -> GPUTextureView }
    this.skyProvider = null;    // { render(ctx) }
    this.width = gpu.canvas.width; this.height = gpu.canvas.height;
  }

  async init() {
    const g = this.gpu, d = this.device;
    this._createLayouts();
    this._createDummies();
    const noise = await createNoiseTextures(g);
    this.noise = noise;
    this.globals = { gData: this.dummy.storage, gTex0: this.dummy.black, gTex1: this.dummy.black, gTex2: this.dummy.black, gTex3: this.dummy.black, gTexArray: this.dummy.array, gTex3D: this.dummy.tex3d, gTex3D1: this.dummy.tex3d };
    this.globalOwners = {};
    this.configureShadows({});
    this._createEnv();
    this.mainView = new RenderView(this, { name: 'main', kind: 'main' });
    this.shadowViews = Array.from({ length: MAX_CASCADES + 1 }, (_, i) => new RenderView(this, { name: 'shadow' + i, kind: 'shadow' }));
    this.post = new PostChain(this);
    this.particles = new ParticleSystem(this);
    this.debug = new DebugDraw(g);
    this.defaultShader = { id: 0, name: 'default', hooks: {}, layout: this.meshLayout, owner: 'engine' };
    this.materials.validateFunction = (fn) => this._validate(this._meshSource(this.defaultShader, [fn]), 'matfn_' + fn.name, fn.owner);
    // custom material functions only touch the shaders that draw materials using them
    this.materials.onFunctionsChanged = () => { this._fnEpoch++; this._epoch++; };
    this.scene.onMaterialFn = (sm) => { const sh = sm.shader; if (sh && !this._fnShaders.has(sh.id)) { this._fnShaders.add(sh.id); this._epoch++; } };
    await Promise.all([this.scene.init(), this.lights.init(), this.post.init(), this.particles.init(), this.debug.init()]);
    this.resize(this.width, this.height, true);
  }

  // ------------------------------------------------------------------ layouts & resources
  _createLayouts() {
    const d = this.device, ALL = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE, VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const U = (binding, vis = ALL) => ({ binding, visibility: vis, buffer: { type: 'uniform' } });
    const S = (binding, vis = ALL) => ({ binding, visibility: vis, buffer: { type: 'read-only-storage' } });
    const T = (binding, viewDimension = '2d', sampleType = 'float', vis = ALL) => ({ binding, visibility: vis, texture: { sampleType, viewDimension } });
    const Sm = (binding, type = 'filtering') => ({ binding, visibility: ALL, sampler: { type } });
    this.globalLayout = d.createBindGroupLayout({ label: 'global', entries: [
      U(0), U(1), S(2), S(3), S(4), S(5), T(6, '2d-array', 'depth'), Sm(7, 'comparison'), T(8, '2d', 'depth'), T(9), Sm(10), Sm(11),
      T(12), T(13, 'cube'), T(14, '3d'), S(15), T(16), T(17), T(18), T(19), T(20, '2d-array'), T(21, '3d'), T(22, '3d'),
      ...EXT_NAMES.map((n, i) => (EXT_SLOTS[n] === 'buf' ? S(23 + i) : (EXT_SLOTS[n] === 'depth-array' ? T(23 + i, '2d-array', 'depth') : T(23 + i, EXT_SLOTS[n]))))] });
    this.sceneLayout = d.createBindGroupLayout({ label: 'scene', entries: [S(0, VF), S(1, VF)] });
    this.passLayout = d.createBindGroupLayout({ label: 'pass', entries: [T(0, '2d', 'float', VF), T(1, '2d', 'depth', VF), T(2, '2d', 'float', VF), T(3, '2d', 'float', VF), U(4, VF)] });
    this.meshLayout = d.createPipelineLayout({ bindGroupLayouts: [this.globalLayout, this.sceneLayout, this.passLayout] });
    this.globalOnlyLayout = d.createPipelineLayout({ bindGroupLayouts: [this.globalLayout] });
  }
  _createDummies() {
    const g = this.gpu, T = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT;
    const solid = (rgba) => { const t = g.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: T }); this.device.queue.writeTexture({ texture: t }, new Uint8Array(rgba), {}, [1, 1]); return t.createView(); };
    const depth = g.createTexture({ size: [1, 1, 1], format: DEPTH_FORMAT, usage: T });
    const cube = g.createTexture({ size: [1, 1, 6], format: 'rgba8unorm', usage: T });
    const t3 = g.createTexture({ size: [1, 1, 1], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    const enc = this.device.createCommandEncoder();
    enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end();
    this.device.queue.submit([enc.finish()]);
    this.dummy = {
      black: solid([0, 0, 0, 1]), white: solid([255, 255, 255, 255]), clear: solid([0, 0, 0, 0]),
      depth: depth.createView(), depthArray: depth.createView({ dimension: '2d-array' }), array: g.createTexture({ size: [1, 1, 1], format: 'rgba8unorm', usage: T }).createView({ dimension: '2d-array' }),
      cube: cube.createView({ dimension: 'cube' }), tex3d: t3.createView(),
      storage: g.createBuffer({ size: 256, usage: GPUBufferUsage.STORAGE }), uniform: g.createBuffer({ size: 256, usage: GPUBufferUsage.UNIFORM }),
    };
    this.emptyPassBG = g.bindGroup(this.passLayout, [this.dummy.black, this.dummy.depth, this.dummy.black, this.dummy.black, this.dummy.uniform]);
  }

  /** (Re)allocate shadow maps. {size, cascades, shelterSize, shelterExtent} */
  configureShadows(o = {}) {
    const S = this.settings;
    if (o.size) S.shadowSize = o.size; if (o.cascades) S.cascades = Math.min(MAX_CASCADES, o.cascades);
    if (o.shelterSize) S.shelterSize = o.shelterSize; if (o.shelterExtent) S.shelterExtent = o.shelterExtent;
    this.shadowTex?.destroy(); this.shelterTex?.destroy();
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    this.shadowTex = this.gpu.createTexture({ label: 'shadowMap', size: [S.shadowSize, S.shadowSize, S.cascades], format: DEPTH_FORMAT, usage, tag: 'engine' });
    this.shadowArrayView = this.shadowTex.createView({ dimension: '2d-array' });
    this.shadowLayerViews = Array.from({ length: S.cascades }, (_, i) => this.shadowTex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
    this.shelterTex = this.gpu.createTexture({ label: 'shelterMap', size: [S.shelterSize, S.shelterSize], format: DEPTH_FORMAT, usage, tag: 'engine' });
    this.shelterView = this.shelterTex.createView();
    this.shelterState = null;
    this.globalKey++;
  }
  _createEnv() {
    const n = this.settings.envSize; this.envMips = 5;
    this.envTex = this.gpu.createTexture({ label: 'envCube', size: [n, n, 6], format: HDR_FORMAT, mipLevelCount: this.envMips, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.envView = this.envTex.createView({ dimension: 'cube' });
    this.envLayout = this.device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} }] });
    this.envFaces = [];
    for (let m = 0; m < this.envMips; m++) for (let f = 0; f < 6; f++) {
      const u = this.gpu.createBuffer({ data: new Float32Array([f, m / (this.envMips - 1), 0, 0]), usage: GPUBufferUsage.UNIFORM });
      this.envFaces.push({ view: this.envTex.createView({ dimension: '2d', baseArrayLayer: f, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 }), bg: this.gpu.bindGroup(this.envLayout, [u]) });
    }
    this.envDirty = this.envFaces.length; this.envCursor = 0;
  }
  /** Force a full refresh of the environment cubemap on the next frame. */
  refreshEnvironment() { this.envDirty = this.envFaces.length; }

  /**
   * Bind a shared global resource visible to all scene shaders.
   * slot: 'gTex0'..'gTex3' (2d), 'gTexArray', 'gTex3D', 'gTex3D1', 'gData' (storage buffer of vec4f), 'env' (cube).
   */
  setGlobalResource(slot, res) {
    if (slot === 'env') { this.envOverride = res; this.globalKey++; return; }
    if (!(slot in this.globals)) throw new Error(`Unknown global slot '${slot}'`);
    const own = this.globalOwners[slot];
    if (own && own !== this.gpu.owner) reportWarning('renderer', `global slot ${slot} owned by ${own}, overwritten by ${this.gpu.owner}`);
    this.globalOwners[slot] = this.gpu.owner;
    this.globals[slot] = res instanceof GPUTexture ? res.createView(slot === 'gTexArray' ? { dimension: '2d-array' } : {}) : res;
    this.globalKey++;
  }
  /**
   * Bind an extension resource (rendering workstream). Pass a view to bind per view; omit for all views. res=null clears.
   */
  setExtResource(slot, res, view = null) {
    const kind = EXT_SLOTS[slot]; if (!kind) throw new Error(`Unknown ext slot '${slot}'`);
    if (res instanceof GPUTexture) res = res.createView(kind === '2d-array' || kind === 'depth-array' ? { dimension: '2d-array' } : {});
    const tgt = view ? (view.ext ||= {}) : (this.ext ||= {});
    if (tgt[slot] === res) return;
    tgt[slot] = res;
    if (view) view.extKey = (view.extKey || 0) + 1; else this.globalKey++;
  }
  /** Global bind group for `view` with some extension slots replaced by dummies (so a pass may write them). 'all' excludes every ext texture. */
  extBindGroup(view, exclude = [], { ao = false } = {}) {
    const ex = exclude === 'all' ? EXT_NAMES.filter((n) => EXT_SLOTS[n] !== 'buf') : exclude;
    const key = `${this.globalKey}.${this.materials.buf.version}.${this.lights.groups.version}.${view.extKey || 0}`;
    if (view._extCacheKey !== key || view._extAO !== view.aoView) { view._extCache = new Map(); view._extCacheKey = key; view._extAO = view.aoView; }
    const k = ex.join(',') + (ao ? '+ao' : '');
    let bg = view._extCache.get(k);
    if (!bg) { bg = this._globalBG(view, { noInputs: !ao, exclude: ex }); view._extCache.set(k, bg); }
    return bg;
  }
  /** Register fn({views, camera, world, clock, renderer}) called each frame after view matrices are final, before uniforms upload. */
  onBeforeRender(fn) { (this.beforeRender ||= []).push(fn); return () => { this.beforeRender = this.beforeRender.filter((f) => f !== fn); }; }

  /** Claim a named vec4 in world.user[i]. Returns the index. In WGSL use USER_<NAME> (a const u32) after shaders rebuild, or the literal index. */
  userSlot(name) {
    if (!this.userSlots.has(name)) {
      if (this.userSlots.size >= USER_SLOTS) throw new Error('Out of world.user slots');
      this.userSlots.set(name, this.userSlots.size); this.invalidateShaders();
    }
    return this.userSlots.get(name);
  }
  setUser(name, x, y = 0, z = 0, w = 0) { const i = typeof name === 'number' ? name : this.userSlot(name); if (typeof x === 'number') this.world.setAt('user', i, x, y, z, w); else this.world.setAt('user', i, x[0], x[1] ?? 0, x[2] ?? 0, x[3] ?? 0); }

  _globalBG(view, { shadow = false, env = true, noInputs = false, exclude = null } = {}) {
    let G = this.globals; const D = this.dummy, s = this.gpu.samplers;
    if (exclude) for (const n of exclude) if (n in G) { if (G === this.globals) G = { ...G }; G[n] = n === 'gData' ? D.storage : n === 'gTexArray' ? D.array : n.startsWith('gTex3D') ? D.tex3d : D.black; }
    return this.gpu.bindGroup(this.globalLayout, [
      view.ubo, this.worldU, this.materials.buf.buffer, this.lights.buffer, view.grid || D.storage, this.lights.groups.buffer,
      shadow ? D.depthArray : this.shadowArrayView, s.shadow, shadow ? D.depth : this.shelterView,
      (!noInputs && view.aoView) || D.white, s.linear, s.repeat3d, this.noise.noise2d,
      env ? (this.envOverride || this.envView) : D.cube, this.noise.noise3d,
      G.gData, G.gTex0, G.gTex1, G.gTex2, G.gTex3, G.gTexArray, G.gTex3D, G.gTex3D1,
      ...EXT_NAMES.map((n) => {
        const kind = EXT_SLOTS[n];
        if (kind === 'depth-array') return (!shadow && !(exclude && exclude.includes(n)) && (view.ext?.[n] || this.ext?.[n])) || D.depthArray;
        const r = exclude && exclude.includes(n) ? null : (view.ext?.[n] || this.ext?.[n]);
        return r || (kind === 'buf' ? D.storage : kind === '3d' ? D.tex3d : kind === '2d-array' ? D.array : D.clear);
      }),
    ], 0, 'global.' + view.name);
  }
  _ensureViewBG(view) {
    const key = `${this.globalKey}.${this.materials.buf.version}.${this.lights.groups.version}.${view.extKey || 0}`;
    if (view.globalKey !== key || view._aoBound !== view.aoView) {
      view.globalBG = this._globalBG(view, { shadow: view.isShadow });
      if (!view.isShadow) view.inputBG = this._globalBG(view, { noInputs: true });
      view.globalKey = key; view._aoBound = view.aoView;
    }
    return key;
  }

  // ------------------------------------------------------------------ shader composition
  /** Replace an overridable chunk ('sky','shadow','weather','ambient','lighting','fog','vertexAnim','patterns'). Validated; reverts on error. */
  async overrideChunk(name, code) {
    if (!(name in this.chunks)) throw new Error(`Unknown chunk '${name}'. Known: ${Object.keys(this.chunks)}`);
    const prev = this.chunks[name];
    this.chunks[name] = code; this._lib = null;
    const ok = await this._validate(this._meshSource(this.defaultShader), 'chunk_' + name, this.gpu.owner);
    if (!ok) { this.chunks[name] = prev; this._lib = null; return false; }
    this.chunkOwner[name] = this.gpu.owner;
    this.invalidateShaders();
    return true;
  }
  /** Override several chunks atomically (they may depend on each other). */
  async overrideChunks(map) {
    const prev = { ...this.chunks };
    Object.assign(this.chunks, map); this._lib = null;
    const ok = await this._validate(this._meshSource(this.defaultShader), 'chunks_' + Object.keys(map).join('_'), this.gpu.owner);
    if (!ok) { this.chunks = prev; this._lib = null; return false; }
    for (const k in map) this.chunkOwner[k] = this.gpu.owner;
    this.invalidateShaders();
    return true;
  }
  /** Append shared WGSL helper functions available to every scene shader compiled afterwards. */
  async addLibrary(name, code) {
    const entry = { name, code, owner: this.gpu.owner };
    this.extraLib.push(entry);
    if (!(await this._validate(this.libraryWGSL(), 'lib_' + name, entry.owner))) { this.extraLib.splice(this.extraLib.indexOf(entry), 1); return false; }
    this.invalidateShaders();
    return true;
  }
  async _validate(code, label, owner) { return this.gpu.shader(code, label, owner).ok; }
  invalidateShaders() { this.generation++; this._epoch++; this._stagesDirty = true; }

  /** Full WGSL prelude: structs, group(0) bindings, noise, wind, helpers and all chunks. */
  libraryWGSL({ lighting = true } = {}) {
    let s = STRUCTS_WGSL + NOISE_WGSL + GLOBAL_BINDINGS_WGSL + WIND_WGSL + HELPERS_WGSL + SURFACE_WGSL;
    for (const [n, i] of this.userSlots) s += `const USER_${n.replace(/\W/g, '_').toUpperCase()}: u32 = ${i}u;\n`;
    for (const l of this.extraLib) s += `// lib ${l.name}\n${l.code}\n`;
    if (!this.extraLib.some((l) => l.code.includes('fn lightHook('))) s += LIGHT_HOOK_WGSL;
    if (lighting) {
      for (const c of CHUNK_ORDER) s += `// chunk ${c}\n${this.chunks[c]}\n`;
      s += SMOKE_WGSL;
      // optional hook a chunk may define to refine the roughness written by the prepass
      if (!CHUNK_ORDER.some((c) => this.chunks[c].includes('fn prepassSurface'))) s += 'fn prepassSurface(p: vec3f, n: vec3f, m: Material) -> f32 { return m.pbr.x; }\n';
    }
    return s;
  }
  _usesFns(sh) { return !sh.id || this._fnShaders.has(sh.id) || this.allFns; }
  _meshSource(sh, fnList, debug = true) {
    const h = { ...DEFAULT_HOOKS, ...sh.hooks };
    if (!fnList && sh.id && !this._usesFns(sh)) fnList = [];
    const dbg = debug ? `fn customDebug(mode: u32, si: SurfaceInput, s: Surface) -> vec3f {\n${this.customDebug.map((d) => `if (mode == ${d.id}u) {\n${d.code}\n}`).join('\n')}\nreturn vec3f(1, 0, 1);\n}\n` : '';
    return this.libraryWGSL() + SCENE_BINDINGS_WGSL + VERTEX_WGSL + this.materials.functionsWGSL(fnList) + dbg +
      `const ALPHA_FROM_SURFACE: bool = ${sh.hooks.surface ? 'true' : 'false'};\nconst CUSTOM_SHADE: bool = ${sh.hooks.shade ? 'true' : 'false'};\n` +
      (sh.code || '') + '\n' + [h.vertex, h.surface, h.shade, h.alpha || ''].join('\n') + '\n' + alphaTestWGSL(!!h.alpha) + meshMainWGSL(debug);
  }

  /**
   * Create a custom mesh shader. All hooks optional WGSL function definitions:
   *   vertex:  fn customVertex(v: ptr<function, VertexData>)
   *   surface: fn customSurface(si: SurfaceInput, s: ptr<function, Surface>)
   *   shade:   fn customShade(si: SurfaceInput, s: Surface) -> vec4f
   *   alpha:   fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32
   *   code:    extra top-level WGSL (helpers, @group(3) bindings)
   *   bindings: [{ type:'uniform'|'storage'|'texture'|'texture3d'|'textureArray'|'depth'|'sampler', resource }] bound at @group(3) @binding(i)
   *   blend: optional GPUBlendState override; depthWrite: optional bool
   * Resolves to a shader handle (falls back to the default shader if compilation fails; check .failed).
   */
  async createShader(def) {
    const sh = { id: this.shaders.length + 1, name: def.name || 'custom', code: def.code || '', hooks: {}, owner: this.gpu.owner, blend: def.blend, depthWrite: def.depthWrite, layout: this.meshLayout, cull: def.cull };
    for (const k of ['vertex', 'surface', 'shade', 'alpha']) if (def[k]) sh.hooks[k] = def[k];
    if (def.bindings?.length) {
      const vis = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
      sh.bgl = this.device.createBindGroupLayout({ entries: def.bindings.map((b, i) => {
        switch (b.type) {
          case 'uniform': return { binding: i, visibility: vis, buffer: { type: 'uniform' } };
          case 'storage': return { binding: i, visibility: vis, buffer: { type: 'read-only-storage' } };
          case 'sampler': return { binding: i, visibility: vis, sampler: {} };
          case 'depth': return { binding: i, visibility: vis, texture: { sampleType: 'depth' } };
          case 'unfilterable': return { binding: i, visibility: vis, texture: { sampleType: 'unfilterable-float' } };
          case 'texture3d': return { binding: i, visibility: vis, texture: { viewDimension: '3d' } };
          case 'textureArray': return { binding: i, visibility: vis, texture: { viewDimension: '2d-array' } };
          case 'cube': return { binding: i, visibility: vis, texture: { viewDimension: 'cube' } };
          default: return { binding: i, visibility: vis, texture: {} };
        }
      }) });
      sh.bindings = def.bindings.map((b) => b.resource);
      sh.makeBindGroup = (resources) => this.gpu.bindGroup(sh.bgl, resources);
      sh.setBinding = (i, res) => { sh.bindings[i] = res; sh.bindGroup = sh.makeBindGroup(sh.bindings); };
      if (sh.bindings.every((b) => b)) sh.bindGroup = sh.makeBindGroup(sh.bindings);
      sh.layout = this.device.createPipelineLayout({ bindGroupLayouts: [this.globalLayout, this.sceneLayout, this.passLayout, sh.bgl] });
    }
    this.shaders.push(sh);
    const src = this._meshSource(sh, undefined, false), key = this._srcKey(sh);
    const mod = this.gpu.shader(src, 'mesh.' + sh.name, sh.owner);
    if (await mod.ok) this.modules.set(sh.id, { gen: this.generation, key, src, module: mod.module, ok: mod.ok, rev: ++this._rev });
    else { sh.failed = true; }
    return sh;
  }

  /** Register a custom debug view. code: WGSL body returning vec3f, with si and s in scope. */
  registerDebugMode(name, code) {
    const id = 20 + this.customDebug.length;
    this.customDebug.push({ id, name, code }); this.debugModes[name] = id; this._dbgEpoch = (this._dbgEpoch || 0) + 1; this._epoch++;
    return id;
  }
  setDebugMode(name) {
    const k = String(name || 'none').toLowerCase();
    const alias = { off: 'none', normal: 'normals', shadow: 'shadows', materials: 'material', wire: 'wireframe', lit: 'none' }[k] || k;
    if (!(alias in this.debugModes)) { reportWarning('renderer', `unknown debug mode '${name}'`); return false; }
    this.debugName = alias; this.debugMode = this.debugModes[alias]; if (this.debugMode && this.debugMode !== 100) this._warmDebug(); return true;
  }

  _track(p) { this.pending.add(p); p.finally(() => this.pending.delete(p)); return p; }
  /** Wait until all pending pipelines are compiled. */
  async whenIdle() {
    if (this.lazy) this.lazy.flush();
    this._refreshStages();
    this.prewarm();
    this._flushBackground();
    for (let i = 0; i < 20 && this.pending.size; i++) { await Promise.allSettled([...this.pending]); this.prewarm(); this._flushBackground(); }
  }
  prewarm(background = false) {
    if (!background && this.scene.layoutDirty) this.scene.prepare();
    const seen = new Set();
    const one = (sub, cast) => {
      const rc = sub.renderClass, k = ((sub.shader ? sub.shader.id : 0) * 16 + (RENDER_CLASSES[rc] ?? 0)) * 4 + (sub.doubleSided ? 2 : 0) + (sub.castShadow && cast ? 1 : 0);
      if (seen.has(k)) return; seen.add(k);
      this._entry(sub, 'main', background);
      if (rc === 'opaque' || rc === 'cutout' || rc === 'skywindow' || rc === 'portal') this._entry(sub, 'pre', background);
      if (sub.castShadow && cast) this._entry(sub, 'shadow', background);
    };
    if (background) { for (const b of this.scene.batches) if (b) for (const l of b.lods) for (const sm of l.mesh.submeshes) one(sm, b.castShadow); }
    else for (const d of this.scene.draws) one(d.sub, d.batch.castShadow);
    if (!background && this.debugMode && this.debugMode !== 100) this._warmDebug();
  }
  /** Begin compiling pipelines for geometry added so far, a few at a time, while other modules are still loading. */
  prewarmBackground() { this._refreshStages(); if (this.lazy) this.lazy.early(); else this.prewarm(true); }
  _warmDebug() {
    if (this.scene.layoutDirty) this.scene.prepare();
    for (const d of this.scene.draws) { const rc = d.sub.renderClass; if (rc === 'opaque' || rc === 'cutout' || rc === 'water') this._entry(d.sub, 'debug'); }
  }
  _pump() {
    while (this._bgActive < this.bgLimit && this._bgQueue.length) {
      const job = this._bgQueue.shift(); this._bgActive++; this.compile.queued = this._bgQueue.length;
      job().finally(() => { this._bgActive--; this._pump(); });
    }
    this.compile.queued = this._bgQueue.length;
  }
  _flushBackground() { const q = this._bgQueue.splice(0); this.compile.queued = 0; for (const job of q) job(); }

  _srcKey(sh, debug) { return `${this.generation}.${this._usesFns(sh) ? this._fnEpoch : 0}.${debug ? 1 + (this._dbgEpoch || 0) : 0}`; }
  _module(sh, debug = false) {
    const id = debug ? -1 - sh.id : sh.id, key = this._srcKey(sh, debug);
    let m = this.modules.get(id);
    if (m && m.key === key) return m;
    const src = this._meshSource(sh, undefined, debug);
    if (m && m.src === src) { m.key = key; m.gen = this.generation; return m; }
    const { module, ok } = this.gpu.shader(src, 'mesh.' + sh.name + (debug ? '.debug' : ''), sh.owner);
    m = { gen: this.generation, key, src, module, ok, rev: ++this._rev };
    this.modules.set(id, m);
    return m;
  }

  _pipeline(sub, pass) { return this._entry(sub, pass).pipe; }
  _entry(sub, pass, background = false) {
    let e;
    const sh = sub.shader && !sub.shader.failed ? sub.shader : this.defaultShader;
    const rc = sub.renderClass;
    // shadow & opaque prepass variants can be shared
    const isSh = pass === 'shadow' || pass === 'lshadow';
    const variant = isSh ? (rc === 'cutout' ? 'cutout' : 'opaque') : pass === 'wire' ? 'opaque' : rc;
    const ds = isSh || pass === 'wire' ? true : sub.doubleSided;
    const key = `${sh.id}|${pass}|${variant}|${ds ? 1 : 0}`;
    e = this.pipelines.get(key);
    if (!e) { e = { pipe: null, gen: 0, rev: 0, epoch: 0 }; this.pipelines.set(key, e); }
    e.epoch = this._epoch; e.gen = this.generation;
    const mod = this._module(sh, pass === 'debug');
    if (e.rev === mod.rev) return e;
    const rev = (e.rev = mod.rev), { module, ok } = mod;
    const kind = RENDER_CLASSES[variant];
    const constants = { PASS_KIND: kind };
    const buffers = MESH_BUFFERS;
    const desc = { label: `${sh.name}.${pass}.${variant}`, layout: sh.layout, vertex: { module, entryPoint: 'vsMain', buffers }, primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: ds ? 'none' : (sh.cull || 'back') } };
    if (pass === 'shadow') {
      desc.depthStencil = { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less-equal', depthBias: 2, depthBiasSlopeScale: 1.5 };
      if (this.gpu.has('depth-clip-control')) desc.primitive.unclippedDepth = true;
      if (variant === 'cutout') desc.fragment = { module, entryPoint: 'fsShadowClip', targets: [], constants };
    } else if (pass === 'lshadow') {
      desc.depthStencil = { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less-equal', depthBias: 2, depthBiasSlopeScale: 1.5 };
      desc.fragment = { module, entryPoint: 'fsShadowLocal', targets: [], constants };
    } else if (pass === 'pre') {
      desc.depthStencil = { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' };
      desc.fragment = { module, entryPoint: 'fsPrepass', targets: [{ format: NORMAL_FORMAT }], constants };
    } else if (pass === 'wire') {
      desc.primitive = { topology: 'line-list' };
      desc.depthStencil = { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' };
      desc.fragment = { module, entryPoint: 'fsWire', targets: [{ format: HDR_FORMAT }] };
    } else {
      let blend, write = false, cmp = 'greater-equal';
      if (rc === 'transparent') blend = BLEND.premult;
      else if (rc === 'additive') blend = BLEND.additive;
      else if (rc === 'water') { write = true; cmp = 'greater'; }
      if (sh.blend !== undefined && sh.blend !== null) blend = typeof sh.blend === 'string' ? BLEND[sh.blend] : sh.blend;
      if (sh.depthWrite !== undefined && rc === 'water') write = sh.depthWrite;
      desc.depthStencil = { format: DEPTH_FORMAT, depthWriteEnabled: write, depthCompare: cmp };
      desc.fragment = { module, entryPoint: 'fsMain', targets: [{ format: HDR_FORMAT, ...(blend ? { blend } : {}) }], constants };
    }
    this.compile.started++;
    const run = async () => {
      try {
        if (e.rev !== rev) return;
        const p = await this.gpu._checked(ok, () => this.device.createRenderPipelineAsync(desc), sh.owner, `Pipeline "${desc.label}"`);
        if (e.rev === rev && p) e.pipe = p;
      } finally { this.compile.done++; }
    };
    if (this.lazy && (pass === 'main' || pass === 'pre' || pass === 'shadow') && !e.pipe) {
      const j = this.lazy.add(e, sub, pass, desc.label, sh.owner, run); j.desc = desc;
      if (this.lazy.phase === 'live') { j.late = true; this.lazy.held.unshift(this.lazy.held.pop()); this.lazy.pump(); }
    } else if (background) {
      this._track(new Promise((res) => this._bgQueue.push(() => run().finally(res))));
      this._pump();
    } else this._track(run());
    return e;
  }

  _refreshStages() {
    if (!this._stagesDirty) return;
    this._stagesDirty = false;
    const lib = this.libraryWGSL();
    if (lib === this._stageLib) return;
    this._stageLib = lib;
    const g = this.gpu;
    this._track((async () => {
      const { module, ok } = g.shader(lib + FULLSCREEN_WGSL + SKY_PASS + ENV_PASS, 'skyStages', this.chunkOwner.sky || 'engine');
      if (!(await ok)) return;
      const [sky, env] = await Promise.all([
        g.renderPipeline({ label: 'sky', layout: this.globalOnlyLayout, vertex: { module, entryPoint: 'vsSky' }, fragment: { module, entryPoint: 'fsSky', targets: [{ format: HDR_FORMAT }] },
          depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'equal' } }),
        g.renderPipeline({ label: 'env', layout: this.device.createPipelineLayout({ bindGroupLayouts: [this.globalLayout, this.envLayout] }), vertex: { module, entryPoint: 'vsFullscreen' }, fragment: { module, entryPoint: 'fsEnv', targets: [{ format: HDR_FORMAT }] } }),
        this.particles.buildDraw(),
      ]);
      if (lib !== this._stageLib) return;
      if (sky) this.skyPipe = sky;
      if (env) { this.envPipe = env; this.refreshEnvironment(); }
    })());
  }

  // ------------------------------------------------------------------ extension points
  /**
   * Add a custom pass. stage in PASS_STAGES.
   * execute(ctx): ctx = { encoder, view, renderer, gpu, width, height, colorView, depthView, normalView, colorCopyView, depthCopyView, globalBG, dt, camera, beginPass(opts) }
   * For stage 'transparent', ctx.pass is an open render pass (HDR + read-only depth, group 0 bound).
   * views: 'main' (default) | 'all' | array of kinds.
   */
  addPass(def) {
    if (!PASS_STAGES.includes(def.stage)) throw new Error(`Unknown pass stage '${def.stage}'. Use one of ${PASS_STAGES.join(', ')}`);
    const p = { order: 0, enabled: true, views: 'main', name: 'pass', owner: this.gpu.owner, ...def };
    p.remove = () => { this.passes = this.passes.filter((x) => x !== p); };
    this.passes.push(p); this.passes.sort((a, b) => a.order - b.order);
    return p;
  }
  /** Pipeline layout whose group(0) is the engine globals; pass extra bind group layouts for groups 1+. */
  createPipelineLayout(...extra) { return this.device.createPipelineLayout({ bindGroupLayouts: [this.globalLayout, ...extra] }); }
  setShadowProvider(p) { this.shadowProvider = p; }
  /**
   * Extra depth-only jobs for local lights (rendering workstream). p.update({camera, world, renderer, frame, budget}) returns up to
   * `budget` jobs [{view, proj, position, target (depth32float view), size, clearance, mask, force, minRadius, lodScale, filter(draw)}].
   * Each job gets `incomplete = true` if some pipelines were still compiling.
   */
  setLocalShadowProvider(p) { this.localShadowProvider = p; }
  setAOProvider(p) { this.aoProvider = p; if (!p) this.mainView.aoView = null; }
  setSkyProvider(p) { this.skyProvider = p; }

  /**
   * Create a secondary view rendered into its own HDR texture.
   * { name, kind:'reflection'|'portal'|'custom', scale | width,height, layers, enabled: bool | (camera)=>bool, every,
   *   clipPlane, features:{ao,transparent,water,particles,sky}, update(view, camera, renderer), lodOrigin }
   * Attach to geometry with scene.add(mesh, { view }).
   */
  createView(o) {
    const v = new RenderView(this, o);
    v.dormant = !!o.lazy; // allocate full-size targets on first use
    this._sizeView(v);
    this.views.push(v);
    return v;
  }
  _sizeView(v) { if (v.dormant) v.resize(16, 16); else if (v.fixedSize) v.resize(...v.fixedSize); else v.resize(this.width * v.scale, this.height * v.scale); }

  /** Planar reflection view for a horizontal plane at height y. Sample with viewTexAt(reflectionUV(si.fragCoord)). */
  createReflectionView({ y = 0, scale = 0.5, clipOffset = 0.05, ...o } = {}) {
    const v = this.createView({ name: 'reflection', kind: 'reflection', scale, layers: DEFAULT_VIEW_MASK & ~LAYERS.noReflect & ~LAYERS.interior, lodScale: 2, ...o,
      update: (view, cam) => {
        const h = view.planeY;
        // mirror world about y=h, then flip X in projection to preserve winding
        const R = m4.create(); R[5] = -1; R[13] = 2 * h;
        const V = m4.multiply(cam.view, R);
        const P = cam.proj.slice(); P[0] = -P[0];
        view.setMatrices(V, P, [cam.position[0], 2 * h - cam.position[1], cam.position[2]], cam.near);
        view.clipPlane = [0, 1, 0, -(h - clipOffset)];
        o.update?.(view, cam);
      } });
    v.planeY = y;
    return v;
  }

  /**
   * Portal view. `from` and `to` are frames {position, yaw} (yaw radians; the portal's front faces local +Z).
   * Looking into the front of `from` shows the world as seen looking out of the front of `to`.
   */
  createPortalView({ from, to, scale = 1, ...o }) {
    const v = this.createView({ name: 'portal', kind: 'portal', scale, ...o,
      update: (view, cam) => {
        const A = m4.compose(view.from.position, view.from.yaw || 0);
        const B = m4.compose(view.to.position, (view.to.yaw || 0) + Math.PI);
        const X = m4.multiply(B, m4.invert(A)); // world(from) -> world(to)
        view.portalTransform = X;
        const V = m4.multiply(cam.view, m4.invert(X));
        view.setMatrices(V, cam.proj, m4.transformPoint(X, cam.position), cam.near);
        const yaw = view.to.yaw || 0, n = [Math.sin(yaw), 0, Math.cos(yaw)];
        view.clipPlane = [n[0], n[1], n[2], -v3.dot(n, view.to.position) + 0.01];
        o.update?.(view, cam);
      } });
    v.from = from; v.to = to;
    return v;
  }

  // ------------------------------------------------------------------ frame
  resize(w, h, force) {
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    if (!force && w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    this.mainView.resize(w, h);
    for (const v of this.views) this._sizeView(v);
    this.post.resize(w, h);
    for (const p of this.passes) { try { p.resize?.(w, h); } catch (e) { reportError(p.owner, e); } }
  }

  _writeWorld(W, clock) {
    const b = this.world, E = W.env, w = W.weather, S = this.settings;
    b.set('time', clock.time, clock.dt, clock.realTime, clock.realDt);
    b.set('clock', W.hour, W.hour / 24, clock.timeScale, clock.frozen ? 1 : 0);
    b.set('sunDir', ...W.sunDir, W.sunDir[1]);
    b.set('sunColor', ...v3.scale(E.sunColor, E.sunIntensity), E.sunIntensity);
    b.set('moonDir', ...W.moonDir, W.moonPhase);
    b.set('moonColor', ...v3.scale(E.moonColor, E.moonIntensity), E.moonIntensity);
    b.set('lightDir', ...E.lightDir, E.shadowStrength);
    b.set('lightColor', ...E.lightColor, E.lightIsMoon ? 1 : 0);
    b.set('skyZenith', ...E.skyZenith, E.ambient);
    b.set('skyHorizon', ...E.skyHorizon, W.night);
    b.set('groundColor', ...E.ground, W.daylight);
    b.set('wind', W.wind.dir[0], W.wind.dir[1], W.wind.strength, W.wind.gust);
    b.set('windOffset', W.wind.offset[0], W.wind.offset[1], 0, W.wind.turbulence);
    b.set('weather', w.cloudCover, w.rain, w.snowfall, w.fog);
    b.set('weather2', W.effectiveWetness, W.effectiveSnow, W.overrides.wetness ?? W.puddles, w.storm);
    b.set('weather3', w.cloudDensity, W.cloudOffset[0], W.cloudOffset[1], w.mist);
    const sw = W.seasonW;
    b.set('season', W.season, W.temperature, saturate1(1 - sw[3] * 1.1 - sw[0] * 0.25), sw[2]);
    b.set('seasonW', sw[0], sw[1], sw[2], sw[3]);
    const L = W.lightning;
    b.set('lightning', L.flash, ...L.dir);
    b.set('lightningPos', ...L.position, L.seed);
    b.set('fogColor', ...E.fogColor, E.fogDensity);
    b.set('fogParams', E.fogFalloff, E.fogBase, E.fogAnisotropy, E.fogMax);
    b.set('fogParams2', E.aerial, E.fogStart, E.fogNoise, w.overcast);
    b.set('world', W.waterLevel, this.exposure, this.frameIndex % 4096, W.interior);
    b.set('camInterior', ...E.interiorAmbient, W.interior);
    const n = Math.min(W.wind.sources.length, MAX_WIND_SOURCES);
    for (let i = 0; i < n; i++) {
      const s = W.wind.sources[i], d = s.direction || [0, 0, 0];
      const fade = isFinite(s.life) ? Math.min(1, (s.life - s.age) / Math.min(1, s.life * 0.5)) : 1;
      b.setAt('windSrcPos', i, ...s.position, s.radius); b.setAt('windSrcDir', i, d[0], d[1], d[2], s.strength * fade);
    }
    b.set('counts', this.lights.count, n, (w.starBoost * 100) | 0, (w.overcast * 1000) | 0);
    b.set('render', S.ao ? S.aoStrength : 0, S.inShaderFog ? 1 : 0, this.envMips, S.giStrength);
  }

  _ctx(enc, view, extra) {
    const r = this;
    return {
      encoder: enc, view, renderer: r, gpu: r.gpu, device: r.device, width: view.width, height: view.height,
      colorView: view.colorView, colorTex: view.color, depthView: view.depthView, depthTex: view.depth, normalView: view.normalView,
      colorCopyView: view.colorCopyView, depthCopyView: view.depthCopyView, globalBG: view.globalBG, inputBG: view.inputBG,
      camera: r.camera, world: r.worldState, clock: r.clock, dt: r.clock.dt, frame: r.frameIndex,
      /** Begin a render pass on this view's HDR target. depth: 'read' | 'write' | null */
      beginPass(label, { depth = 'read', load = 'load', target = view.colorView } = {}) {
        const d = { colorAttachments: [{ view: target, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
        if (depth === 'read') d.depthStencilAttachment = { view: view.depthView, depthReadOnly: true };
        else if (depth === 'write') d.depthStencilAttachment = { view: view.depthView, depthLoadOp: 'load', depthStoreOp: 'store' };
        return r.gpu.beginRenderPass(enc, label, d);
      },
      copyColor() { enc.copyTextureToTexture({ texture: view.color }, { texture: view.colorCopy }, [view.width, view.height]); return view.colorCopyView; },
      copyDepth() { enc.copyTextureToTexture({ texture: view.depth }, { texture: view.depthCopy }, [view.width, view.height]); return view.depthCopyView; },
      ...extra,
    };
  }
  _runPasses(stage, enc, view, extra) {
    let ctx;
    for (const p of this.passes) {
      if (p.stage !== stage || !p.enabled) continue;
      if (p.views !== 'all' && !(p.views === view.kind || (Array.isArray(p.views) && p.views.includes(view.kind)))) continue;
      ctx ||= this._ctx(enc, view, extra);
      try { p.execute(ctx); } catch (e) { p.enabled = false; reportError(p.owner, e, `pass '${p.name}' (${stage}) disabled`); }
      if (extra?.pass) extra.pass.setBindGroup(0, view.globalBG);
    }
  }
  _hasPass(stage) { return this.passes.some((p) => p.stage === stage && p.enabled); }

  _drawList(pass, list, view, kind, passBG) {
    if (!list || !list.length) return;
    const sc = this.scene, cv = view.cull, slot = PASS_SLOT[kind], epoch = this._epoch;
    const isShadow = kind === 'shadow', isLocal = kind === 'lshadow', wire = kind === 'wire';
    const useView = !isShadow && !isLocal && kind !== 'pre', withScene = passBG !== this.emptyPassBG;
    let curPipe = null, curMesh = null, curBG = null, cur3 = null, bound = false;
    for (let i = 0, n = list.length; i < n; i++) {
      const d = list[i], b = d.batch, sub = d.sub;
      if (isShadow && !sub.castShadow) continue;
      const m = b._vs === cv.stamp ? b._vm : sc.lodMask(b, cv);
      if (!(m & d.bit)) continue;
      if (b.view === view) continue;
      if (isLocal && ((!sub.castShadow && !((cv.force || 0) & b.layers)) || (cv.filter && !cv.filter(d)))) continue;
      const pe = d.pe || (d.pe = [null, null, null, null, null, null]);
      let e = pe[slot];
      if (!e || e.epoch !== epoch) e = pe[slot] = this._entry(sub, kind);
      let pipe = e.pipe;
      if (!pipe) {
        if (e.job && this.lazy) this.lazy.want(e.job);
        if (cv.job) cv.job.incomplete = true;
        // keep the surface on screen while its debug variant compiles
        if (kind === 'debug') pipe = this._pipeline(sub, 'main');
        if (!pipe) continue;
      }
      const sh = sub.shader && !sub.shader.failed ? sub.shader : null;
      if (sh && sh.bgl) { const g3 = b.bindGroup || sh.bindGroup; if (!g3) continue; if (g3 !== cur3) { pass.setBindGroup(3, g3); cur3 = g3; } }
      if (pipe !== curPipe) { pass.setPipeline(pipe); curPipe = pipe; }
      const bg = b.view && useView ? this._passBG(view, b.view, withScene) : passBG;
      if (bg !== curBG) { pass.setBindGroup(2, bg); curBG = bg; }
      if (d.mesh !== curMesh) { pass.setVertexBuffer(0, d.mesh.vbuf); pass.setIndexBuffer(wire ? d.mesh.getWire().buf : d.mesh.ibuf, 'uint32'); curMesh = d.mesh; }
      if (wire) {
        // wireframe draws every instance range non-indirectly only when counts are known on CPU; use full capacity via a static index list
        this._drawWire(pass, d);
      } else {
        if (!bound) { sc.bindView(pass, cv); bound = true; }
        sc.drawItem(pass, d, cv);
      }
    }
  }
  _drawWire(pass, d) {
    if (d.sub !== d.mesh.submeshes[0] || d.lod !== Math.min(d.batch.lods.length - 1, d.batch.capacity > 200 ? 1 : 0)) return;
    const b = d.batch;
    if (!this._iota || this._iotaN < this.scene.instHigh) {
      this._iota?.destroy(); this._iotaN = this.scene.instances.capacity;
      const a = new Uint32Array(this._iotaN); for (let i = 0; i < a.length; i++) a[i] = i;
      this._iota = this.gpu.createBuffer({ label: 'iota', data: a, usage: GPUBufferUsage.VERTEX, tag: 'engine' });
    }
    pass.setVertexBuffer(1, this._iota, b.start * 4, b.count * 4);
    pass.drawIndexed(d.mesh.wire.count, b.count);
    this.gpu.countDraw(0);
  }

  _passBG(view, src, withScene) {
    if (!src) { const k = withScene ? '_bgS' : '_bgN'; if (view[k + 'c'] === view.passCache) return view[k]; view[k + 'c'] = view.passCache; return (view[k] = this._makePassBG(view, null, withScene)); }
    return this._makePassBG(view, src, withScene);
  }
  _makePassBG(view, src, withScene) {
    const key = (src ? src.name + src.version + ':' + this.views.indexOf(src) + (src.rendered ? 'r' : 'n') : '-') + (withScene ? 's' : '');
    let bg = view.passCache.get(key);
    if (!bg) {
      const ok = src && src.rendered && !src.destroyed;
      bg = this.gpu.bindGroup(this.passLayout, [withScene ? view.colorCopyView : this.dummy.black, withScene ? view.depthCopyView : this.dummy.depth,
        ok ? src.colorView : this.dummy.black, withScene || !view.isShadow ? view.normalView : this.dummy.black, ok ? src.infoU : this.dummy.uniform]);
      view.passCache.set(key, bg);
    }
    return bg;
  }

  render(camera, W, clock, target) {
    if (this.lazy && this.lazy.guard(camera)) return;
    const g = this.gpu;
    this.camera = camera; this.worldState = W; this.clock = clock;
    g.frame.drawCalls = 0; g.frame.triangles = 0; g.frame.dispatches = 0; g.frame.passes = 0;
    this._refreshStages();
    this.frameIndex++;
    this.exposure = W.env.exposure;

    // main view
    const mv = this.mainView;
    camera.update(this.width / this.height);
    mv.setMatrices(camera.view, camera.proj, camera.position, camera.near);
    mv.prevJitter = mv.jitter;
    if (this.settings.jitter && this.debugMode === 0) {
      const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
      const k = (this.frameIndex % (this.settings.jitterSamples || 8)) + 1; mv.jitter = [((halton(k, 2) - 0.5) * 2) / this.width, ((halton(k, 3) - 0.5) * 2) / this.height];
    } else mv.jitter = [0, 0];
    mv._finalize(mv.rendered && !camera.cut);
    mv.cut = !!camera.cut || !mv.rendered;
    camera.cut = false;

    this.lights.update(clock.dt, clock.time, camera.position, W.night);
    this.materials.flush();
    this.particles.update(clock.dt, camera.position);
    this.scene.prepare();
    if (this.lazy) this.lazy.frame();
    const skey = this.scene.instances.version * 65536 + this.scene.bones.version;
    if (skey !== this._skey) { this.sceneBG = g.bindGroup(this.sceneLayout, [this.scene.instances.buffer, this.scene.bones.buffer]); this._skey = skey; }

    this._writeWorld(W, clock);

    // gather views
    const lodScale = Math.tan((camera.fov * DEG) / 2) / Math.tan((55 * DEG) / 2);
    const mc = mv.cull; mc.lodOrigin = camera.position; mc.mask = mv.mask; mc.mode = 0; mc.lodScale = lodScale; mc.planes = mv.planes;
    const cullViews = [mv.cull];
    const active = [];

    // shadows
    let cascades = [];
    const S = this.settings;
    if (S.shadows && this.shadowProvider && W.env.shadowStrength > 0.001) {
      try { cascades = this.shadowProvider.update({ camera, world: W, renderer: this, size: S.shadowSize, count: S.cascades, lightDir: W.env.lightDir, frame: this.frameIndex }) || []; }
      catch (e) { reportError('shadows', e); this.shadowProvider = null; }
    }
    if (cascades.length > S.cascades) cascades = cascades.slice(0, S.cascades);
    const splits = [0, 0, 0, 0], texels = [1, 1, 1, 1];
    const shadowJobs = [];
    cascades.forEach((c, i) => {
      const sv = this.shadowViews[i];
      splits[i] = c.split; texels[i] = c.texel;
      if (c.skip && sv.rendered) { this.world.setAt('shadowMats', i, sv.viewProj); return; }
      sv.setMatrices(c.view, c.proj, c.position || camera.position, 1);
      sv.width = sv.height = S.shadowSize; sv._finalize(false);
      this.world.setAt('shadowMats', i, sv.viewProj);
      Object.assign(sv.cull, { planes: sv.planes, lodOrigin: camera.position, mask: c.mask ?? DEFAULT_VIEW_MASK, mode: 1, lodScale: lodScale * (c.lodScale || 1), minRadius: c.minRadius || 0 });
      cullViews.push(sv.cull); shadowJobs.push([sv, this.shadowLayerViews[i], 'shadow' + i]);
    });
    this.world.set('shadowSplits', ...splits).set('shadowTexel', ...texels);
    this.world.set('shadowParams', 1 / S.shadowSize, cascades.length, this.shadowProvider?.softness ?? 1, cascades.length ? 1 : 0);

    // shelter (top-down occlusion) map, re-rendered when the camera moves far or the scene changes
    if (S.shelter) {
      const ext = S.shelterExtent, st = this.shelterState, p = camera.position;
      const moved = !st || Math.hypot(p[0] - st.x, p[2] - st.z) > ext * 0.2 || Math.abs(p[1] - st.y) > 150;
      // geometry streaming in and out refreshes the map at most a few times a second
      const changed = st && st.ver !== this.scene.shelterEpoch && (this.immediate || this.frameIndex - st.frame >= 20 || mv.cut);
      if ((moved || changed || this.shelterDirty) && !this.pending.size) {
        const snap = ext / 16, x = Math.round(p[0] / snap) * snap, z = Math.round(p[2] / snap) * snap, top = Math.round(p[1]) + 700, range = 1400;
        const sv = this.shadowViews[MAX_CASCADES];
        const V = m4.lookAt([x, top, z], [x, top - 1, z], [0, 0, -1]);
        sv.setMatrices(V, m4.ortho(-ext / 2, ext / 2, -ext / 2, ext / 2, 0, range), [x, top, z], 1);
        sv.width = sv.height = S.shelterSize; sv._finalize(false);
        Object.assign(sv.cull, { planes: sv.planes, lodOrigin: [x, p[1], z], mask: DEFAULT_VIEW_MASK & ~LAYERS.fx & ~LAYERS.characters, mode: 2, lodScale: 1, minRadius: 0.3 });
        cullViews.push(sv.cull); shadowJobs.push([sv, this.shelterView, 'shelter']);
        this.shelterState = { x, y: p[1], z, ver: this.scene.shelterEpoch, frame: this.frameIndex };
        this.shelterDirty = false;
        this.world.set('shelterMat', sv.viewProj).set('shelterParams', 1, range, ext / S.shelterSize, 0);
      }
    } else this.world.set('shelterParams', 0, 1, 1, 0);

    for (const v of this.views) {
      if (cullViews.length >= MAX_CULL_VIEWS) break;
      let on = false;
      try {
        on = typeof v.enabled === 'function' ? v.enabled(camera) : v.enabled;
        if (!on) { v.activeNow = false; continue; }
        if (v.dormant) { v.dormant = false; this._sizeView(v); }
        if (v.rendered && v.every > 1 && this.frameIndex % v.every !== 0 && !mv.cut) continue;
        v.opts.update?.(v, camera, this);
      } catch (e) { v.enabled = false; reportError(v.owner, e, `view '${v.name}' disabled`); continue; }
      v._finalize(v.rendered && !mv.cut);
      Object.assign(v.cull, { planes: v.planes, lodOrigin: v.opts.lodOrigin === 'main' || v.kind === 'reflection' ? camera.position : v.position, mask: v.mask, mode: 0, lodScale: lodScale * v.lodScale, distScale: v.distScale });
      cullViews.push(v.cull); active.push(v);
    }

    this.activeViews = active;
    if (this.beforeRender) for (const fn of this.beforeRender) { try { fn({ views: active, mainView: mv, camera, world: W, clock, renderer: this, cascades }); } catch (e) { reportError('renderer', e, 'onBeforeRender'); } }
    g.write(this.worldU, this.world.f32);
    mv._upload(this);
    for (const v of active) v._upload(this);
    const localJobs = [];
    if (this.localShadowProvider && S.shadows && cullViews.length < MAX_CULL_VIEWS) {
      let jobs = [];
      try { jobs = this.localShadowProvider.update({ camera, world: W, renderer: this, frame: this.frameIndex, budget: MAX_CULL_VIEWS - cullViews.length }) || []; }
      catch (e) { reportError('localShadows', e); this.localShadowProvider = null; }
      const pool = (this.localShadowViews ||= []);
      for (let i = 0; i < jobs.length && cullViews.length < MAX_CULL_VIEWS; i++) {
        const j = jobs[i], sv = pool[i] || (pool[i] = new RenderView(this, { name: 'lshadow' + i, kind: 'shadow' }));
        sv.setMatrices(j.view, j.proj, j.position, j.near || 0.1);
        sv.width = sv.height = j.size; sv.clearance = j.clearance || 0; sv._finalize(false);
        Object.assign(sv.cull, { planes: sv.planes, lodOrigin: j.position, mask: j.mask ?? DEFAULT_VIEW_MASK, force: j.force || 0, mode: 3, lodScale: j.lodScale || 1, minRadius: j.minRadius || 0, filter: j.filter || null, job: j });
        cullViews.push(sv.cull); localJobs.push(sv); sv._upload(this);
      }
    }
    for (const [v] of shadowJobs) v._upload(this);
    const gkey = this._ensureViewBG(mv);
    for (const v of active) this._ensureViewBG(v);
    for (const [v] of shadowJobs) this._ensureViewBG(v);
    for (const v of localJobs) this._ensureViewBG(v);

    g.timer.begin();
    const enc = this.device.createCommandEncoder({ label: 'frame' });
    this.scene.cull(enc, cullViews);
    if (this._hasPass('preCompute')) this._runPasses('preCompute', enc, mv);

    // environment probe
    if (this.envPipe && !this.envOverride) {
      if (this._envKey !== gkey) { this._envBG = this._globalBG(mv, { env: false, noInputs: true }); this._envKey = gkey; }
      const n = this.envDirty > 0 ? this.envFaces.length : 3;
      this.envDirty = 0;
      for (let i = 0; i < n; i++) {
        const f = this.envFaces[this.envCursor++ % this.envFaces.length];
        const p = enc.beginRenderPass({ colorAttachments: [{ view: f.view, loadOp: 'clear', storeOp: 'store' }] });
        p.setPipeline(this.envPipe); p.setBindGroup(0, this._envBG); p.setBindGroup(1, f.bg); p.draw(3); p.end();
      }
    }

    const cp = g.beginComputePass(enc, 'lightClusters');
    this.lights.dispatch(cp, mv);
    for (const v of active) this.lights.dispatch(cp, v);
    cp.end();
    this.particles.simulate(enc, mv, clock.dt);
    this._runPasses('compute', enc, mv);

    for (const [sv, att, label] of shadowJobs) {
      const pass = g.beginRenderPass(enc, label, { colorAttachments: [], depthStencilAttachment: { view: att, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      pass.setBindGroup(0, sv.globalBG); pass.setBindGroup(1, this.sceneBG); pass.setBindGroup(2, this.emptyPassBG);
      for (const rc of SHADOW_CLASSES) this._drawList(pass, this.scene.byClass[rc], sv, 'shadow', this.emptyPassBG);
      try { this.shadowProvider?.drawExtra?.(pass, sv, label); } catch (e) { reportError('shadows', e); }
      pass.end(); sv.rendered = true;
    }
    for (const sv of localJobs) {
      const pass = g.beginRenderPass(enc, 'localShadow', { colorAttachments: [], depthStencilAttachment: { view: sv.cull.job.target, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      pass.setBindGroup(0, sv.globalBG); pass.setBindGroup(1, this.sceneBG); pass.setBindGroup(2, this.emptyPassBG);
      this._drawList(pass, this.scene.byClass.opaque, sv, 'lshadow', this.emptyPassBG); this._drawList(pass, this.scene.byClass.cutout, sv, 'lshadow', this.emptyPassBG);
      pass.end(); sv.cull.job = null;
    }
    this._runPasses('afterShadows', enc, mv);

    for (const v of active) {
      this._renderView(enc, v);
      v.info.set(v.viewProj); v.info[16] = 1; v.info[17] = v.width; v.info[18] = v.height;
      g.write(v.infoU, v.info);
    }
    for (const v of this.views) if (v.activeNow === false && v.rendered) { v.info[16] = 0; g.write(v.infoU, v.info); }
    for (const v of active) v.activeNow = true;

    this._renderView(enc, mv);
    this.debug.render(enc, mv);
    this._runPasses('overlay', enc, mv);

    const out = target || g.context.getCurrentTexture().createView();
    this.post.execute(enc, mv, out, { exposure: this.exposure, dt: clock.realDt, time: clock.realTime, debug: this.debugMode !== 0, camera });
    if (this._hasPass('afterPost')) this._runPasses('afterPost', enc, mv, { outputView: out });

    g.timer.end(enc);
    this.beforeSubmit?.(enc);
    this.device.queue.submit([enc.finish()]);
    g.timer.afterSubmit();
    this.scene.afterSubmit();
  }

  _renderView(enc, v) {
    const g = this.gpu, bc = this.scene.byClass, tag = v.kind === 'main' ? '' : (v._tag ||= v.name + '.');
    const wire = v.kind === 'main' && this.debugMode === 100;
    const dbg = v.kind === 'main' && this.debugMode !== 0 && !wire, mk = dbg ? 'debug' : 'main';
    const bind = (p) => { p.setBindGroup(0, v.globalBG); p.setBindGroup(1, this.sceneBG); p.setBindGroup(2, this.emptyPassBG); };

    // 1. depth + normal prepass
    let p = g.beginRenderPass(enc, tag + 'prepass', {
      colorAttachments: [{ view: v.normalView, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
      depthStencilAttachment: { view: v.depthView, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    bind(p);
    if (!wire) for (const rc of PRE_CLASSES) this._drawList(p, bc[rc], v, 'pre', this.emptyPassBG);
    p.end();

    // 2. ambient occlusion
    if (v.features.ao && this.aoProvider && this.settings.ao && !wire) {
      try { v.aoView = this.aoProvider.render(this._ctx(enc, v)) || null; } catch (e) { reportError('ao', e); this.aoProvider = null; v.aoView = null; }
    } else v.aoView = null;
    this._ensureViewBG(v);
    this._runPasses('afterPrepass', enc, v);
    this._ensureViewBG(v);

    // 3. opaque forward + sky
    p = g.beginRenderPass(enc, tag + 'opaque', {
      colorAttachments: [{ view: v.colorView, loadOp: 'clear', storeOp: 'store', clearValue: wire ? [0.02, 0.02, 0.03, 1] : [0, 0, 0, 1] }],
      depthStencilAttachment: { view: v.depthView, depthReadOnly: true } });
    bind(p);
    if (wire) { for (const rc in bc) this._drawList(p, bc[rc], v, 'wire', this.emptyPassBG); p.end(); v.rendered = true; return; }
    for (const rc of MAIN_CLASSES) this._drawList(p, bc[rc], v, rc === 'opaque' || rc === 'cutout' ? mk : 'main', this.emptyPassBG);
    const customSky = this.skyProvider && v.features.sky;
    const lateSky = customSky || this._hasPass('afterOpaque');
    if (!lateSky && v.features.sky && this.skyPipe) { p.setPipeline(this.skyPipe); p.draw(3); g.countDraw(1); }
    p.end();
    if (lateSky) {
      this._runPasses('afterOpaque', enc, v);
      if (customSky) { try { this.skyProvider.render(this._ctx(enc, v)); } catch (e) { reportError('sky', e); this.skyProvider = null; } }
      else if (v.features.sky && this.skyPipe) this.drawSky(enc, v);
    }
    this._runPasses('afterSky', enc, v);

    // 4. copies for refraction / soft particles
    const doWater = v.features.water && bc.water?.length;
    const doTrans = v.features.transparent && (bc.transparent?.length || bc.additive?.length || (v.features.particles && this.particles.high) || this._hasPass('transparent'));
    if (doWater || doTrans || this._hasPass('afterTransparent') || this._hasPass('afterWater')) {
      enc.copyTextureToTexture({ texture: v.color }, { texture: v.colorCopy }, [v.width, v.height]);
      enc.copyTextureToTexture({ texture: v.depth }, { texture: v.depthCopy }, [v.width, v.height]);
    }
    const sbg = this._passBG(v, null, true);

    // 5. water / refractive
    if (doWater) {
      p = g.beginRenderPass(enc, tag + 'water', { colorAttachments: [{ view: v.colorView, loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: v.depthView, depthLoadOp: 'load', depthStoreOp: 'store' } });
      bind(p); this._drawList(p, bc.water, v, mk, sbg); p.end();
    }
    this._runPasses('afterWater', enc, v);

    // 6. translucency
    if (doTrans) {
      if (doWater) enc.copyTextureToTexture({ texture: v.depth }, { texture: v.depthCopy }, [v.width, v.height]);
      p = g.beginRenderPass(enc, tag + 'transparent', { colorAttachments: [{ view: v.colorView, loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: v.depthView, depthReadOnly: true } });
      bind(p);
      if (bc.transparent?.length && !dbg) {
        const c = v.position, sc = this.scene, f = sc.instances.f32, sorted = (this._sorted ||= []);
        sorted.length = 0;
        for (const d of bc.transparent) {
          const b = d.batch;
          if (!(sc.lodMask(b, v.cull) & d.bit)) continue;
          const s = b.sphere, o = b.start * 24;
          const x = (s ? s[0] : f[o + 3]) - c[0], y = (s ? s[1] : f[o + 7]) - c[1], z = (s ? s[2] : f[o + 11]) - c[2];
          d._dist = Math.sqrt(x * x + y * y + z * z) - b.sortBias;
          sorted.push(d);
        }
        sorted.sort(farFirst);
        this._drawList(p, sorted, v, 'main', sbg);
      }
      if (!dbg) this._drawList(p, bc.additive, v, 'main', sbg);
      if (v.features.particles && !(v.kind === 'main' && this.debugMode)) this.particles.draw(p, v);
      this._runPasses('transparent', enc, v, { pass: p });
      p.end();
    }
    this._runPasses('afterTransparent', enc, v);
    v.rendered = true;
  }

  /** Advance GPU simulation (particles, compute passes) without drawing. */
  simulateOnly(camera, W, clock) {
    this.camera = camera; this.worldState = W; this.clock = clock;
    const mv = this.mainView;
    if (!mv.projJ) { camera.update(this.width / this.height); mv.setMatrices(camera.view, camera.proj, camera.position, camera.near); mv._finalize(false); mv._upload(this); }
    this.materials.flush(); this.lights.groups.flush();
    this._ensureViewBG(mv);
    this.particles.update(clock.dt, camera.position);
    if (!this.particles.high && !this._hasPass('compute')) return;
    this._writeWorld(W, clock);
    this.gpu.write(this.worldU, this.world.f32);
    const enc = this.device.createCommandEncoder();
    this.particles.simulate(enc, mv, clock.dt);
    this._runPasses('compute', enc, mv, { simulateOnly: true });
    this.device.queue.submit([enc.finish()]);
  }

  /** Draw the built-in background sky into pixels where depth == 0. */
  drawSky(enc, v) {
    if (!this.skyPipe) return;
    const p = this.gpu.beginRenderPass(enc, 'sky', { colorAttachments: [{ view: v.colorView, loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: v.depthView, depthReadOnly: true } });
    p.setPipeline(this.skyPipe); p.setBindGroup(0, v.globalBG); p.draw(3); p.end(); this.gpu.countDraw(1);
  }

  removeByOwner(owner) {
    this.scene.removeByOwner(owner); this.lights.removeByOwner(owner); this.particles.removeByOwner(owner);
    for (const pr of [...this.lights.providers]) if (pr.owner === owner) this.lights.providers.delete(pr);
    this.passes = this.passes.filter((p) => p.owner !== owner);
    this.post.effects = this.post.effects.filter((p) => p.owner !== owner);
    for (const v of [...this.views]) if (v.owner === owner) v.destroy();
  }
}
const saturate1 = (x) => Math.max(0, Math.min(1, x));
const farFirst = (a, b) => b._dist - a._dist || a.id - b.id;
export { LAYERS };
