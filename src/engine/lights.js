// Dynamic lights, light groups and clustered light assignment.
import { GrowBuffer } from './gpu.js';
import { toLinear, v3 } from './math.js';
import { VIEW_BLOCK } from './uniforms.js';

export const CLUSTER = { x: 16, y: 9, z: 24, maxPerCluster: 255, near: 0.5, far: 1500 };
export const MAX_LIGHTS = 16384;

const CLUSTER_WGSL = VIEW_BLOCK.wgsl + /* wgsl */`
struct Light { posRadius: vec4f, color: vec4f, dir: vec4f, extra: vec4f };
@group(0) @binding(0) var<uniform> view: ViewUniforms;
@group(0) @binding(1) var<storage, read> lights: array<Light>;
@group(0) @binding(2) var<storage, read_write> grid: array<u32>;
@group(0) @binding(3) var<uniform> info: vec4u;
var<workgroup> cnt: atomic<u32>;
var<workgroup> bmin: vec3f;
var<workgroup> bmax: vec3f;
var<workgroup> total: u32;
var<workgroup> offs: array<u32, 64>;

fn sliceDepth(k: f32) -> f32 { return view.clusterZ.x * pow(view.clusterZ.y / view.clusterZ.x, k / f32(view.clusterDim.z)); }

@compute @workgroup_size(64) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  let dim = view.clusterDim;
  let ci = (wg.z * dim.y + wg.y) * dim.x + wg.x;
  let stride = dim.w + 1u;
  let base = ci * stride;
  if (li == 0u) {
    atomicStore(&cnt, 0u);
    let x0 = f32(wg.x) / f32(dim.x) * 2.0 - 1.0; let x1 = f32(wg.x + 1u) / f32(dim.x) * 2.0 - 1.0;
    let y0 = 1.0 - f32(wg.y + 1u) / f32(dim.y) * 2.0; let y1 = 1.0 - f32(wg.y) / f32(dim.y) * 2.0;
    var zn = sliceDepth(f32(wg.z)); var zf = sliceDepth(f32(wg.z + 1u));
    if (wg.z == 0u) { zn = 0.0; }
    if (wg.z == dim.z - 1u) { zf = 100000.0; }
    let px = view.proj[0][0]; let py = view.proj[1][1];
    // account for off-center / mirrored projections
    let ox = view.proj[2][0]; let oy = view.proj[2][1];
    let ax = (x0 + ox) / px; let bx = (x1 + ox) / px; let ay = (y0 + oy) / py; let by = (y1 + oy) / py;
    let xs = vec4f(ax * zn, bx * zn, ax * zf, bx * zf); let ys = vec4f(ay * zn, by * zn, ay * zf, by * zf);
    bmin = vec3f(min(min(xs.x, xs.y), min(xs.z, xs.w)), min(min(ys.x, ys.y), min(ys.z, ys.w)), -zf);
    bmax = vec3f(max(max(xs.x, xs.y), max(xs.z, xs.w)), max(max(ys.x, ys.y), max(ys.z, ys.w)), -zn);
  }
  workgroupBarrier();
  let lo = bmin; let hi = bmax;
  for (var i = li; i < info.x; i += 64u) {
    let l = lights[i].posRadius;
    let c = (view.view * vec4f(l.xyz, 1.0)).xyz;
    let q = clamp(c, lo, hi) - c;
    if (dot(q, q) <= l.w * l.w) {
      let k = atomicAdd(&cnt, 1u);
      if (k < dim.w) { grid[base + 1u + k] = i; }
    }
  }
  workgroupBarrier();
  if (li == 0u) { total = atomicLoad(&cnt); }
  let tot = workgroupUniformLoad(&total);
  if (tot > dim.w) {
    // overflow: refill deterministically, keeping an even subset of the candidates
    let keep = f32(dim.w) / f32(tot);
    if (li == 0u) { atomicStore(&cnt, 0u); }
    workgroupBarrier();
    let chunk = (info.x + 63u) / 64u;
    var mine = 0u;
    for (var i = li * chunk; i < min(info.x, (li + 1u) * chunk); i++) {
      let l = lights[i].posRadius;
      let c = (view.view * vec4f(l.xyz, 1.0)).xyz;
      let q = clamp(c, lo, hi) - c;
      if (dot(q, q) <= l.w * l.w && (i < info.y || fract(f32(i) * 0.61803399) < keep)) { mine++; }
    }
    offs[li] = mine;
    workgroupBarrier();
    if (li == 0u) { var s = 0u; for (var k = 0u; k < 64u; k++) { let m = offs[k]; offs[k] = s; s += m; } atomicStore(&cnt, s); }
    workgroupBarrier();
    var o = offs[li];
    if (mine > 0u) {
      for (var i = li * chunk; i < min(info.x, (li + 1u) * chunk); i++) {
        let l = lights[i].posRadius;
        let c = (view.view * vec4f(l.xyz, 1.0)).xyz;
        let q = clamp(c, lo, hi) - c;
        if (dot(q, q) <= l.w * l.w && (i < info.y || fract(f32(i) * 0.61803399) < keep)) { if (o < dim.w) { grid[base + 1u + o] = i; } o++; }
      }
    }
    workgroupBarrier();
  }
  if (li == 0u) { grid[base] = min(atomicLoad(&cnt), dim.w); }
}
`;

class Light {
  constructor(sys, o) {
    this.sys = sys; this.owner = sys.gpu.owner;
    this.position = [0, 0, 0]; this.color = [1, 0.7, 0.4]; this.intensity = 10; this.radius = 10;
    this.enabled = true; this.direction = null; this.angle = 45; this.penumbra = 0.3;
    this.size = 0.1; this.group = 0; this.flicker = 0; this.volumetric = 1; this.specular = 1;
    this.nightOnly = false; this.seed = Math.random() * 100; this.tag = o.tag;
    this.set(o);
  }
  set(o) {
    for (const k in o) {
      if (k === 'color') this.color = toLinear(o.color);
      else if (k === 'position') this.position = [o.position[0], o.position[1], o.position[2]];
      else if (k === 'group') this.group = o.group == null ? 0 : this.sys.groupId(o.group);
      else if (k === 'direction') this.direction = o.direction ? v3.norm(o.direction) : null;
      else this[k] = o[k];
    }
    return this;
  }
  remove() { this.sys.remove(this); }
}

export class LightSystem {
  constructor(gpu) {
    this.gpu = gpu;
    this.lights = [];
    this.data = new Float32Array(MAX_LIGHTS * 16);
    this.buffer = gpu.createBuffer({ label: 'lights', size: this.data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.count = 0;
    this.infoU = gpu.createBuffer({ label: 'lightInfo', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.groups = new GrowBuffer(gpu, 'lightGroups', 4, 1024);
    this.groupList = [];
    this.groupByName = new Map();
    this.maxDistance = 2500;
    this.group('_none', { intensity: 1 });
    this.providers = new Set();
  }
  async init() { this.pipe = await this.gpu.compute('clusterLights', CLUSTER_WGSL); }

  /** add({position, color, intensity, radius, direction?, angle?, penumbra?, size?, group?, flicker?, enabled?, nightOnly?, volumetric?}) */
  add(o) { const l = new Light(this, o); this.lights.push(l); return l; }
  remove(l) { const i = this.lights.indexOf(l); if (i >= 0) this.lights.splice(i, 1); l.removed = true; }
  removeByOwner(owner) { this.lights = this.lights.filter((l) => l.owner !== owner); }

  /**
   * Bulk light provider for very large dynamic sets (e.g. thousands of candles), avoiding per-light objects.
   * fn(writer) is called every frame; writer.push(x,y,z,radius,r,g,b,size?) .
   */
  addProvider(fn) { const p = { fn, owner: this.gpu.owner }; this.providers.add(p); return () => this.providers.delete(p); }

  // ---- light groups ----
  /** Get or create a named light group. Returns the group record {id, name, intensity, color, enabled}. */
  group(name, init) {
    if (typeof name === 'number') return this.groupList[name];
    let g = this.groupByName.get(name);
    if (!g) {
      g = { id: this.groupList.length, name, intensity: 1, target: 1, color: [1, 1, 1], enabled: true, fade: 0, ...(init || {}) };
      if (init?.color) g.color = toLinear(init.color);
      g.target = g.intensity;
      this.groupList.push(g); this.groupByName.set(name, g);
      this.groups.ensure(g.id + 1); this._writeGroup(g);
    }
    return g;
  }
  groupId(name) { return typeof name === 'number' ? name : this.group(name).id; }
  /** Set group intensity (0 = off). fade seconds for a smooth transition. */
  setGroup(name, intensity, { fade = 0, color, manual = true } = {}) {
    const g = this.group(name); if (!g) return;
    if (typeof intensity === 'boolean') intensity = intensity ? 1 : 0;
    g.target = intensity; g.fade = fade;
    if (manual) g.manual = true;
    if (color) g.color = toLinear(color);
    if (fade <= 0) { g.intensity = intensity; }
    this._writeGroup(g);
    this.onGroupChanged?.(g);
    return g;
  }
  getGroup(name) { const g = typeof name === 'number' ? this.groupList[name] : this.groupByName.get(name); return g ? g.intensity : 0; }
  _writeGroup(g) {
    const o = g.id * 4, f = this.groups.f32, k = g.enabled ? g.intensity : 0;
    f[o] = g.color[0] * k; f[o + 1] = g.color[1] * k; f[o + 2] = g.color[2] * k; f[o + 3] = k;
    this.groups.markDirty(g.id);
  }

  update(dt, time, camPos, night) {
    for (const g of this.groupList) {
      if (g.intensity !== g.target) {
        const step = g.fade > 0 ? dt / g.fade : 1e9;
        g.intensity = g.intensity < g.target ? Math.min(g.target, g.intensity + step) : Math.max(g.target, g.intensity - step);
        this._writeGroup(g);
      }
    }
    this.groups.flush();
    const d = this.data; let n = 0;
    for (const l of this.lights) {
      if (!l.enabled || l.intensity <= 0 || n >= MAX_LIGHTS) continue;
      const p = l.position;
      const dx = p[0] - camPos[0], dy = p[1] - camPos[1], dz = p[2] - camPos[2];
      const md = (l.maxDistance || this.maxDistance) + l.radius;
      if (dx * dx + dy * dy + dz * dz > md * md) continue;
      let k = l.intensity, r = l.color[0], g = l.color[1], b = l.color[2];
      if (l.group) { const G = this.groupList[l.group]; const gi = G.enabled ? G.intensity : 0; if (gi <= 0.001) continue; k *= gi; r *= G.color[0]; g *= G.color[1]; b *= G.color[2]; }
      if (l.nightOnly) { k *= night; if (k <= 0.001) continue; }
      if (l.flicker) { const s = l.seed; k *= 1 + l.flicker * (Math.sin(time * 11 + s) * 0.5 + Math.sin(time * 23.7 + s * 1.3) * 0.3 + Math.sin(time * 5.3 + s * 2.1) * 0.4); }
      const o = n * 16;
      d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = l.radius;
      d[o + 4] = r * k; d[o + 5] = g * k; d[o + 6] = b * k; d[o + 7] = l.size;
      if (l.direction) {
        const outer = (l.angle * Math.PI) / 180;
        d[o + 8] = l.direction[0]; d[o + 9] = l.direction[1]; d[o + 10] = l.direction[2]; d[o + 11] = Math.cos(outer);
        d[o + 12] = Math.cos(outer * (1 - l.penumbra));
      } else { d[o + 8] = 0; d[o + 9] = -1; d[o + 10] = 0; d[o + 11] = -2; d[o + 12] = -1; }
      d[o + 13] = l.group; d[o + 14] = l.volumetric; d[o + 15] = l.specular;
      n++;
    }
    const n0 = n;
    if (this.providers.size) {
      const w = this._writer ||= { push(x, y, z, radius, r, g, b, size = 0.05, vol = 1) {
        if (this.n >= MAX_LIGHTS) return; const o = this.n++ * 16, d = this.d;
        d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = size;
        d[o + 8] = 0; d[o + 9] = -1; d[o + 10] = 0; d[o + 11] = -2; d[o + 12] = -1; d[o + 13] = 0; d[o + 14] = vol; d[o + 15] = 1;
      } };
      w.n = n; w.d = d;
      for (const p of this.providers) { try { p.fn(w); } catch (e) { this.providers.delete(p); this.onError?.(p.owner, e); } }
      n = w.n;
    }
    this.provided = n - n0;
    this.rawCount = n; this.priority = 0;
    // Optional hook (rendering workstream): may rewrite `data` in place and return the new count.
    if (this.filter) { try { n = Math.min(MAX_LIGHTS, this.filter(d, n, camPos) ?? n); } catch (e) { this.filter = null; this.onError?.('lights', e); } }
    this.count = n;
    if (n) this.gpu.write(this.buffer, d, 0, n * 64);
    const iu = (this._iu ||= new Uint32Array(4)); iu[0] = n; iu[1] = this.priority; this.gpu.write(this.infoU, iu);
  }

  createGrid() {
    const n = CLUSTER.x * CLUSTER.y * CLUSTER.z;
    return this.gpu.createBuffer({ label: 'clusterGrid', size: n * (CLUSTER.maxPerCluster + 1) * 4, usage: GPUBufferUsage.STORAGE });
  }
  static clusterZ() {
    const s = CLUSTER.z / Math.log(CLUSTER.far / CLUSTER.near);
    return [CLUSTER.near, CLUSTER.far, s, -Math.log(CLUSTER.near) * s];
  }
  dispatch(pass, view) {
    if (!view._clusterBG) view._clusterBG = this.gpu.bindGroup(this.pipe, [view.ubo, this.buffer, view.grid, this.infoU]);
    pass.setPipeline(this.pipe); pass.setBindGroup(0, view._clusterBG);
    pass.dispatchWorkgroups(CLUSTER.x, CLUSTER.y, CLUSTER.z);
    this.gpu.frame.dispatches++;
  }
}
