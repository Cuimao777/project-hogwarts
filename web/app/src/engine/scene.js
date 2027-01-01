// Scene: meshes, instanced batches with LODs, GPU-driven culling, bone palettes.
import { GrowBuffer } from './gpu.js';
import { m4, sphereInFrustum } from './math.js';
import { MeshBuilder, computeBounds, VERTEX_STRIDE } from './geometry.js';
import { reportWarning } from './errors.js';

export const INSTANCE_STRIDE = 24; // floats (96 bytes)
const INVALID = 0xffffffff;
export const MAX_CULL_VIEWS = 12;
export const MAX_LODS = 4;
export const LAYERS = { default: 1, interior: 2, exterior: 4, fx: 8, noReflect: 16, hidden: 32, portalOnly: 64, characters: 128, user0: 256, user1: 512, user2: 1024, user3: 2048 };
export const DEFAULT_VIEW_MASK = 0xffffffff & ~(LAYERS.hidden | LAYERS.portalOnly);

const F_SHADOW = 1, F_ENABLED = 2, F_NOCULL = 4, F_SHADOW_ONLY = 8, F_NO_SHELTER = 16, F_NO_OCCLUDE = 32;

export function layerMask(l) {
  if (l === undefined || l === null) return LAYERS.default;
  if (typeof l === 'number') return l;
  if (typeof l === 'string') l = [l];
  return l.reduce((m, k) => m | (LAYERS[k] ?? 0), 0) || 1;
}

const CULL_COMMON = /* wgsl */`
struct CullBatch { sphere: vec4f, lod: vec4f, a: vec4u, b: vec4f };
// a: firstSlot, lodCount, layers, flags   b: maxDist, minDist, shadowMaxDist, pad
struct CullView { planes: array<vec4f, 6>, lodOrigin: vec4f, info: vec4u, params: vec4f };
// info: x layerMask, y mode (0 camera, 1 shadow, 2 shelter, 3 local shadow), z output index, w layers that always occlude in mode 3
// params: x minRadius, y distance scale
struct CullGlobals { counts: vec4u, views: array<CullView, ${MAX_CULL_VIEWS}> }; // counts: instances, views, slots, draws ; 
struct Inst { m0: vec4f, m1: vec4f, m2: vec4f, c: vec4f, p: vec4f, ids: vec4u };
`;

const cullWGSL = (ext) => CULL_COMMON + /* wgsl */`
@group(0) @binding(0) var<uniform> G: CullGlobals;
@group(0) @binding(1) var<storage, read> insts: array<Inst>;
@group(0) @binding(2) var<storage, read> batches: array<CullBatch>;
@group(0) @binding(3) var<storage, read> slotOffsets: array<vec4u>; // x offset, y capacity
@group(0) @binding(4) var<storage, read_write> counters: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> visible: array<u32>;
@group(0) @binding(6) var<uniform> strides: vec4u; // x visible stride

// index of the cull view being tested (0 = main view); readable inside customCull
var<private> cullViewIndex: u32;
// false for batches created with { occlusionCull: false }
var<private> cullOccludable: bool;
${ext || 'fn customCull(center: vec3f, radius: f32, mode: u32, layers: u32) -> bool { return true; }'}

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid: vec3u, @builtin(num_workgroups) nw: vec3u) {
  let i = gid.x + gid.y * nw.x * 64u;
  if (i >= G.counts.x) { return; }
  let inst = insts[i];
  if (inst.ids.x == 0xffffffffu) { return; }
  let b = batches[inst.ids.x];
  let flags = b.a.w;
  if ((flags & ${F_ENABLED}u) == 0u) { return; }
  let lc = vec4f(b.sphere.xyz, 1.0);
  let c = vec3f(dot(inst.m0, lc), dot(inst.m1, lc), dot(inst.m2, lc));
  let sx = length(vec3f(inst.m0.x, inst.m1.x, inst.m2.x));
  let sy = length(vec3f(inst.m0.y, inst.m1.y, inst.m2.y));
  let sz = length(vec3f(inst.m0.z, inst.m1.z, inst.m2.z));
  let r = b.sphere.w * max(sx, max(sy, sz)) + b.b.w;
  for (var v = 0u; v < G.counts.y; v++) {
    let cv = G.views[v];
    if ((cv.info.x & b.a.z) == 0u) { continue; }
    let mode = cv.info.y;
    if (mode == 3u) {
      if ((flags & ${F_SHADOW_ONLY | F_NOCULL}u) != 0u) { continue; }
      if ((flags & ${F_SHADOW}u) == 0u && (cv.info.w & b.a.z) == 0u) { continue; }
    } else {
      if (mode == 0u && (flags & ${F_SHADOW_ONLY}u) != 0u) { continue; }
      if (mode >= 1u && (flags & ${F_SHADOW}u) == 0u) { continue; }
    }
    if (mode == 2u && (flags & ${F_NO_SHELTER}u) != 0u) { continue; }
    if (r < cv.params.x) { continue; }
    let d = max(distance(c, cv.lodOrigin.xyz) - r * 0.5, 0.0) * cv.lodOrigin.w;
    if (mode != 2u) {
      if (d > b.b.x * cv.params.y || d < b.b.y) { continue; }
      if (mode == 1u && d > b.b.z) { continue; }
    }
    if ((flags & ${F_NOCULL}u) == 0u) {
      var inside = true;
      for (var p = 0u; p < 6u; p++) {
        let pl = cv.planes[p];
        if (dot(pl.xyz, c) + pl.w < -r) { inside = false; break; }
      }
      if (!inside) { continue; }
      cullViewIndex = v;
      cullOccludable = (flags & ${F_NO_OCCLUDE}u) == 0u;
      if (!customCull(c, r, mode, b.a.z)) { continue; }
    }
    var lod = 0u;
    let n = b.a.y;
    for (var k = 0u; k + 1u < n; k++) { if (d > b.lod[k]) { lod = k + 1u; } }
    if (mode == 2u) { lod = n - 1u; }
    let slot = b.a.x + lod;
    let so = slotOffsets[slot];
    let o = atomicAdd(&counters[cv.info.z * G.counts.z + slot], 1u);
    if (o < so.y) { visible[cv.info.z * strides.x + so.x + o] = i | (lod << 28u); }
  }
}
`;

const FINALIZE_WGSL = CULL_COMMON + /* wgsl */`
@group(0) @binding(0) var<uniform> G: CullGlobals;
@group(0) @binding(1) var<storage, read> draws: array<vec4u>; // indexCount, firstIndex, slot, visible offset (or 0xffffffff)
@group(0) @binding(2) var<storage, read> counters: array<u32>;
@group(0) @binding(3) var<storage, read_write> args: array<u32>;
@group(0) @binding(4) var<storage, read> slotOffsets: array<vec4u>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let d = gid.x; let v = gid.y;
  if (d >= G.counts.w || v >= G.counts.y) { return; }
  let dr = draws[d];
  let o = (v * G.counts.w + d) * 5u;
  args[o] = dr.x;
  args[o + 1u] = min(counters[v * G.counts.z + dr.z], slotOffsets[dr.z].y);
  args[o + 2u] = dr.y;
  args[o + 3u] = 0u;
  args[o + 4u] = select(dr.w, 0u, dr.w == 0xffffffffu);
}
`;

export class Mesh {
  constructor(scene, geo, opts = {}) {
    const gpu = scene.gpu;
    this.scene = scene;
    this.name = opts.name || 'mesh';
    this.owner = gpu.owner;
    if (geo instanceof MeshBuilder) geo = geo.build();
    if (!geo.bounds) geo.bounds = computeBounds(geo.vertices, geo.vertexCount);
    this.bounds = geo.bounds;
    this.vertexCount = geo.vertexCount;
    let indices = geo.indices instanceof Uint32Array ? geo.indices : new Uint32Array(geo.indices);
    this.triangleCount = indices.length / 3;

    // Split into submeshes by render class.
    const mats = scene.materials;
    const override = opts.material !== undefined ? mats.get(mats.id(opts.material)) : null;
    const u32 = new Uint32Array(geo.vertices);
    const keyOf = (mid) => {
      const m = override || mats.list[mid] || mats.list[0];
      return m;
    };
    const groups = new Map();
    const cache = new Map();
    const classify = (mid) => {
      let g = cache.get(mid);
      if (g) return g;
      const m = keyOf(mid);
      const rc = opts.renderClass || m.renderClass;
      const ds = opts.doubleSided ?? m.doubleSided;
      const cs = opts.castShadow ?? (opts.renderClass ? (rc === 'opaque' || rc === 'cutout' || rc === 'skywindow') : m.castShadow);
      const sh = opts.shader || m.shader || null;
      const key = `${rc}|${ds}|${cs}|${sh ? sh.id : 0}`;
      g = groups.get(key);
      if (!g) { g = { renderClass: rc, doubleSided: ds, castShadow: cs, shader: sh, count: 0, first: 0 }; groups.set(key, g); }
      cache.set(mid, g);
      return g;
    };
    const nt = Math.floor(indices.length / 3);
    let triG = null, lastId = -1, g = null;
    const gl = [];
    for (let t = 0; t < nt; t++) {
      const mid = u32[indices[t * 3] * 16 + 3] & 0xffff;
      if (mid !== lastId) {
        lastId = mid; g = classify(mid);
        if (g.gi === undefined) { g.gi = gl.length; gl.push(g); if (gl.length === 2) triG = new Uint16Array(nt); }
        if (!g.fn && (override || mats.list[mid])?.def?.fn) g.fn = true;
      }
      if (triG) triG[t] = g.gi;
      g.count += 3;
    }
    if (gl.length > 1) {
      let off = 0;
      for (const q of gl) { q.first = off; q.cur = off; off += q.count; }
      const out = new Uint32Array(indices.length);
      for (let t = 0; t < nt; t++) { const q = gl[triG[t]]; out[q.cur++] = indices[t * 3]; out[q.cur++] = indices[t * 3 + 1]; out[q.cur++] = indices[t * 3 + 2]; }
      indices = out;
    }
    this.submeshes = gl.map(({ cur, gi, ...q }) => q);
    this.indices = indices; // kept on CPU for wireframe / picking
    if (opts.keepCPU) this.vertices = geo.vertices;
    const U = GPUBufferUsage;
    this.vbuf = gpu.createBuffer({ label: this.name + '.vb', data: new Uint8Array(geo.vertices, 0, Math.max(0, this.vertexCount * VERTEX_STRIDE)), usage: U.VERTEX | U.STORAGE });
    this.ibuf = gpu.createBuffer({ label: this.name + '.ib', data: indices, usage: U.INDEX | U.STORAGE });
  }
  getWire() {
    if (this.wire) return this.wire;
    const I = this.indices, L = new Uint32Array(I.length * 2);
    for (let i = 0, j = 0; i < I.length; i += 3) { L[j++] = I[i]; L[j++] = I[i + 1]; L[j++] = I[i + 1]; L[j++] = I[i + 2]; L[j++] = I[i + 2]; L[j++] = I[i]; }
    this.wire = { buf: this.scene.gpu.createBuffer({ label: 'wire', data: L, usage: GPUBufferUsage.INDEX }), count: L.length };
    return this.wire;
  }
  destroy() { this.vbuf.destroy(); this.ibuf.destroy(); this.wire?.buf.destroy(); this.destroyed = true; this.scene.meshes.delete(this); }
}

const _m = new Float32Array(16);
const EXACT_MAX = 24, DYN_EXACT_MAX = 12, DYN_CULL_MAX = 256;
let _tmpC = new Float32Array(4096);
const _acc = new Float64Array(16 * 8);

export class Batch {
  constructor(scene, index) { this.scene = scene; this.index = index; }

  _o(i) { return (this.start + i) * INSTANCE_STRIDE; }
  _dirty(i, n = 1) { this.scene.instances.markDirty(this.start + i, n); this._boundsDirty = true; }

  /** Set transform of instance i from a column-major mat4. */
  setMatrix(i, m) {
    const f = this.scene.instances.f32, o = this._o(i);
    f[o] = m[0]; f[o + 1] = m[4]; f[o + 2] = m[8]; f[o + 3] = m[12];
    f[o + 4] = m[1]; f[o + 5] = m[5]; f[o + 6] = m[9]; f[o + 7] = m[13];
    f[o + 8] = m[2]; f[o + 9] = m[6]; f[o + 10] = m[10]; f[o + 11] = m[14];
    this._dirty(i); return this;
  }
  setTransform(i, pos, rot = 0, scale = 1) { return this.setMatrix(i, m4.compose(pos, rot, scale, _m)); }
  /** Fast path without allocations. */
  setTRS(i, x, y, z, yaw = 0, s = 1, sy = s) {
    const f = this.scene.instances.f32, o = this._o(i), c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
    f[o] = c; f[o + 1] = 0; f[o + 2] = n; f[o + 3] = x;
    f[o + 4] = 0; f[o + 5] = sy; f[o + 6] = 0; f[o + 7] = y;
    f[o + 8] = -n; f[o + 9] = 0; f[o + 10] = c; f[o + 11] = z;
    this._dirty(i); return this;
  }
  setPosition(i, x, y, z) { const f = this.scene.instances.f32, o = this._o(i); f[o + 3] = x; f[o + 7] = y; f[o + 11] = z; this._dirty(i); return this; }
  getPosition(i) { const f = this.scene.instances.f32, o = this._o(i); return [f[o + 3], f[o + 7], f[o + 11]]; }
  setColor(i, r, g, b, a = 1) { if (Array.isArray(r)) [r, g, b, a = 1] = r; const f = this.scene.instances.f32, o = this._o(i) + 12; f[o] = r; f[o + 1] = g; f[o + 2] = b; f[o + 3] = a; this.scene.instances.markDirty(this.start + i); return this; }
  setParams(i, x = 0, y = 0, z = 0, w = 0) { if (Array.isArray(x)) [x, y = 0, z = 0, w = 0] = x; const f = this.scene.instances.f32, o = this._o(i) + 16; f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = w; this.scene.instances.markDirty(this.start + i); return this; }
  setMaterial(i, mat) { const id = mat == null ? INVALID : this.scene.materials.id(mat); this.scene.instances.u32[this._o(i) + 21] = id; this.scene.instances.markDirty(this.start + i); if (id !== INVALID) this.scene._noteMaterial(this, id); return this; }
  setLightGroup(i, g) { this.scene.instances.u32[this._o(i) + 22] = g == null ? 0 : this.scene.resolveGroup(g); this.scene.instances.markDirty(this.start + i); return this; }
  setBoneBase(i, base) { this.scene.instances.u32[this._o(i) + 23] = typeof base === 'object' ? base.base : base; this.scene.instances.markDirty(this.start + i); return this; }
  setVisible(i, vis) { this._hidden[i] = vis ? 0 : 1; this.scene.instances.u32[this._o(i) + 20] = vis && i < this.count ? this.index : INVALID; this.scene.instances.markDirty(this.start + i); this._boundsDirty = true; return this; }
  /** Raw access: returns Float32Array view offset. Call markDirty after writing. */
  get data() { return this.scene.instances.f32; }
  get dataOffset() { return this.start * INSTANCE_STRIDE; }
  markDirty(start = 0, n = this.count) { this._dirty(start, n); }

  setCount(n) {
    n = Math.max(0, Math.min(this.capacity, n | 0));
    if (n === this.count) return this;
    const u = this.scene.instances.u32, a = Math.min(n, this.count), b = Math.max(n, this.count);
    for (let i = a; i < b; i++) u[this._o(i) + 20] = i < n && !this._hidden[i] ? this.index : INVALID;
    this.count = n; this._dirty(a, b - a); return this;
  }
  set enabled(v) { v = !!v; const ch = v !== this._enabled; if (ch) { if (!v) this.scene.occluderEpoch = (this.scene.occluderEpoch || 0) + 1; else this.scene.visEpoch = (this.scene.visEpoch || 0) + 1; } this._enabled = v; this.scene._writeBatch(this); if (ch) this.scene._changed(this); }
  get enabled() { return this._enabled; }
  set visible(v) { this.enabled = v; }
  get visible() { return this._enabled; }
  setMaxDistance(d) { this.maxDistance = d; this.scene._writeBatch(this); }
  setLayers(l) { this.layers = layerMask(l); this.scene._writeBatch(this); }
  remove() { this.scene.removeBatch(this); }

  computeWorldBounds() {
    this._boundsDirty = false;
    this._cl = null;
    if (this.noCull || this.count === 0) { this.sphere = null; return; }
    if (this.dynamic) { this.sphere = null; if (this.count <= DYN_CULL_MAX) this._cluster(); return; }
    const f = this.scene.instances.f32, [cx, cy, cz, r] = this.localSphere;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < this.count; i++) {
      const o = this._o(i);
      const x = f[o] * cx + f[o + 1] * cy + f[o + 2] * cz + f[o + 3], y = f[o + 4] * cx + f[o + 5] * cy + f[o + 6] * cz + f[o + 7], z = f[o + 8] * cx + f[o + 9] * cy + f[o + 10] * cz + f[o + 11];
      const s = Math.sqrt(Math.max(f[o] ** 2 + f[o + 4] ** 2 + f[o + 8] ** 2, f[o + 1] ** 2 + f[o + 5] ** 2 + f[o + 9] ** 2, f[o + 2] ** 2 + f[o + 6] ** 2 + f[o + 10] ** 2));
      const R = r * s + this.padding;
      if (x - R < x0) x0 = x - R; if (y - R < y0) y0 = y - R; if (z - R < z0) z0 = z - R;
      if (x + R > x1) x1 = x + R; if (y + R > y1) y1 = y + R; if (z + R > z1) z1 = z + R;
    }
    this.sphere = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2];
    // large batches that keep moving fall back to the coarse sphere
    if (this.count > 512 && this._clAt !== undefined && (this.scene._frame || 0) - this._clAt < 30) { this._clLater = true; return; }
    this._clAt = this.scene._frame || 0; this._clLater = false;
    this._cluster();
  }

  /**
   * Summarise instance bounds for CPU rejection. Each cluster is 8 floats: centre of the centres' box, half diagonal
   * of that box, largest and smallest instance radius. Small batches keep one cluster per instance, which mirrors the GPU exactly.
   */
  _cluster() {
    const f = this.scene.instances.f32, u = this.scene.instances.u32, L = this.localSphere, n = this.count;
    const cx = L[0], cy = L[1], cz = L[2], r = L[3], pad = this.padding, base = this.start * INSTANCE_STRIDE;
    const exact = n <= (this.dynamic ? DYN_EXACT_MAX : EXACT_MAX);
    const K = exact ? n : this.dynamic ? 1 : Math.min(8, Math.ceil(n / 24));
    let C = this._clBuf;
    if (!C || C.length < K * 8) C = this._clBuf = new Float64Array(K * 8);
    let T = _tmpC; if (T.length < n * 4) T = _tmpC = new Float32Array(n * 8);
    let m = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0, o = base; i < n; i++, o += INSTANCE_STRIDE) {
      if (u[o + 20] === INVALID) continue;
      const x = f[o] * cx + f[o + 1] * cy + f[o + 2] * cz + f[o + 3], y = f[o + 4] * cx + f[o + 5] * cy + f[o + 6] * cz + f[o + 7], z = f[o + 8] * cx + f[o + 9] * cy + f[o + 10] * cz + f[o + 11];
      const R = r * Math.sqrt(Math.max(f[o] * f[o] + f[o + 4] * f[o + 4] + f[o + 8] * f[o + 8], f[o + 1] * f[o + 1] + f[o + 5] * f[o + 5] + f[o + 9] * f[o + 9], f[o + 2] * f[o + 2] + f[o + 6] * f[o + 6] + f[o + 10] * f[o + 10])) + pad;
      if (!isFinite(x + y + z + R)) { this._cl = null; return; }
      const k = m++ * 4; T[k] = x; T[k + 1] = y; T[k + 2] = z; T[k + 3] = R;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    this._cl = C;
    if (exact) {
      for (let i = 0; i < m; i++) { const k = i * 8, t = i * 4; C[k] = T[t]; C[k + 1] = T[t + 1]; C[k + 2] = T[t + 2]; C[k + 3] = 0; C[k + 4] = T[t + 3]; C[k + 5] = T[t + 3]; }
      this._clN = m; return;
    }
    // split along the two longest horizontal axes into a coarse grid
    const gx = K === 1 ? 1 : x1 - x0 >= z1 - z0 ? Math.ceil(K / 2) : 2, gz = K === 1 ? 1 : Math.max(1, Math.floor(K / gx)), G = gx * gz;
    if (C.length < G * 8) C = this._cl = this._clBuf = new Float64Array(G * 8);
    const A = _acc; for (let g = 0; g < G; g++) { const k = g * 8; A[k] = A[k + 1] = A[k + 2] = A[k + 7] = Infinity; A[k + 3] = A[k + 4] = A[k + 5] = A[k + 6] = -Infinity; }
    const sx = gx / Math.max(1e-6, x1 - x0), sz = gz / Math.max(1e-6, z1 - z0);
    for (let i = 0; i < m; i++) {
      const t = i * 4, x = T[t], y = T[t + 1], z = T[t + 2], R = T[t + 3];
      const k = G === 1 ? 0 : (Math.min(gx - 1, ((x - x0) * sx) | 0) * gz + Math.min(gz - 1, ((z - z0) * sz) | 0)) * 8;
      if (x < A[k]) A[k] = x; if (y < A[k + 1]) A[k + 1] = y; if (z < A[k + 2]) A[k + 2] = z;
      if (x > A[k + 3]) A[k + 3] = x; if (y > A[k + 4]) A[k + 4] = y; if (z > A[k + 5]) A[k + 5] = z;
      if (R > A[k + 6]) A[k + 6] = R; if (R < A[k + 7]) A[k + 7] = R;
    }
    let c = 0;
    for (let g = 0; g < G; g++) {
      const k = g * 8; if (A[k] > A[k + 3]) continue;
      const o = c++ * 8, hx = (A[k + 3] - A[k]) / 2, hy = (A[k + 4] - A[k + 1]) / 2, hz = (A[k + 5] - A[k + 2]) / 2;
      C[o] = A[k] + hx; C[o + 1] = A[k + 1] + hy; C[o + 2] = A[k + 2] + hz; C[o + 3] = Math.sqrt(hx * hx + hy * hy + hz * hz); C[o + 4] = A[k + 6]; C[o + 5] = A[k + 7];
    }
    this._clN = c;
  }
}

export class Scene {
  constructor(gpu, materials) {
    this.gpu = gpu; this.materials = materials;
    this.resolveGroup = (g) => (typeof g === 'number' ? g : 0);
    this.meshes = new Set();
    this.batches = [];
    this.freeBatch = [];
    this.instances = new GrowBuffer(gpu, 'instances', INSTANCE_STRIDE, 16384, GPUBufferUsage.STORAGE);
    this.instances.u32.fill(0);
    this.instHigh = 0;
    this.freeRanges = [];
    this.cullBatches = new GrowBuffer(gpu, 'cullBatches', 16, 1024);
    this.bones = new GrowBuffer(gpu, 'bones', 12, 1024);
    this.boneHigh = 1; this.freeBones = [];
    this.bones.f32.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]); this.bones.markDirty(0);
    this.layoutDirty = true;
    this.draws = []; this.slots = [];
    this.cullGlobals = new ArrayBuffer(16 + MAX_CULL_VIEWS * 144);
    this.cullU = gpu.createBuffer({ label: 'cullGlobals', size: this.cullGlobals.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.strideU = gpu.createBuffer({ label: 'cullStrides', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.stats = { triangles: 0, shadowTriangles: 0, visibleInstances: 0, instances: 0, batches: 0 };
    this.readbacks = [];
    this.lodBias = 1;
    this.firstInstance = !!gpu.has?.('indirect-first-instance');
    this.changes = []; this.changeSeq = 0; // recent geometry changes, see changedNear()
    this.shelterEpoch = 0;
    this.live = [];
    this._stamp = 0;
    this.byClass = {};
    gpu.shared?.push(() => {
      const out = {}, B = INSTANCE_STRIDE * 4;
      for (const b of this.batches) if (b) out[b.owner] = (out[b.owner] || 0) + b.capacity * B;
      return out;
    });
  }

  _noteMaterial(b, id) {
    if (!this.materials.list[id]?.def?.fn) return;
    for (const l of b.lods) for (const sm of l.mesh.submeshes) this.onMaterialFn?.(sm);
  }
  _changed(b) {
    if (b.castShadow && b.shelter && !b.dynamic) this.shelterEpoch++;
    if (b.dynamic || b.noCull) return;
    const s = b.sphere || [b.getPosition(0)[0], b.getPosition(0)[1], b.getPosition(0)[2], b.localSphere[3] * 2 + b.padding];
    if (b._boundsDirty && b.count) { const p = b.getPosition(0); this.changes.push([++this.changeSeq, p[0], p[1], p[2], b.count > 1 ? 1e9 : Math.hypot(b.localSphere[0], b.localSphere[1], b.localSphere[2]) + b.localSphere[3] * 2 + 2]); }
    else this.changes.push([++this.changeSeq, s[0], s[1], s[2], s[3]]);
    if (this.changes.length > 512) { this._dropped = this.changes[255][0]; this.changes.splice(0, 256); }
  }
  /** Has static geometry within `radius` of p been added, removed, shown or hidden since change number `since`? */
  changedNear(since, p, radius) {
    if (since === this.changeSeq) return false;
    if (since < (this._dropped || 0)) return true;
    for (let i = this.changes.length - 1; i >= 0; i--) {
      const c = this.changes[i]; if (c[0] <= since) break;
      const dx = c[1] - p[0], dy = c[2] - p[1], dz = c[3] - p[2], r = c[4] + radius;
      if (dx * dx + dy * dy + dz * dz < r * r) return true;
    }
    return false;
  }

  async init() {
    const d = this.gpu.device, C = GPUShaderStage.COMPUTE;
    const e = (binding, type) => ({ binding, visibility: C, buffer: { type } });
    this.cullLayout = d.createBindGroupLayout({ entries: [e(0, 'uniform'), e(1, 'read-only-storage'), e(2, 'read-only-storage'), e(3, 'read-only-storage'), e(4, 'storage'), e(5, 'storage'), e(6, 'uniform')] });
    this.cullPL = d.createPipelineLayout({ bindGroupLayouts: [this.cullLayout] });
    [this.cullPipe, this.finPipe] = await Promise.all([
      this.gpu.compute('cull', cullWGSL(), { layout: this.cullPL }),
      this.gpu.compute('cullFinalize', FINALIZE_WGSL),
    ]);
  }

  /** Install a custom GPU visibility test: WGSL defining fn customCull(center: vec3f, radius: f32, mode: u32, layers: u32) -> bool.
   *  Optional extra bind group layout + getter for group 1 (e.g. a Hi-Z pyramid). */
  async setCullingExtension(wgsl, extraLayout = null, getExtraGroup = null) {
    const layout = extraLayout ? this.gpu.device.createPipelineLayout({ bindGroupLayouts: [this.cullLayout, extraLayout] }) : this.cullPL;
    const p = await this.gpu.compute('cull.custom', cullWGSL(wgsl), { layout });
    if (p) { this.cullPipe = p; this.cullExtra = getExtraGroup; }
    return !!p;
  }

  createMesh(geo, opts) {
    if (geo instanceof Mesh) return geo;
    const m = new Mesh(this, geo, opts);
    this.meshes.add(m);
    return m;
  }

  _alloc(n) {
    for (let i = 0; i < this.freeRanges.length; i++) {
      const r = this.freeRanges[i];
      if (r.n >= n) { const s = r.s; r.s += n; r.n -= n; if (!r.n) this.freeRanges.splice(i, 1); return s; }
    }
    const s = this.instHigh; this.instHigh += n;
    if (this.instances.ensure(this.instHigh)) this.layoutDirty = true;
    return s;
  }

  /**
   * Add an instanced batch.
   * meshOrLods: Mesh | MeshBuilder | geometry | [{mesh, distance}]  (distance = max distance for that LOD)
   * opts: { name, instances: [{position, rotation, scale, matrix, color, params, material, lightGroup, bones}],
   *         count, capacity, dynamic, castShadow, layers, maxDistance, minDistance, shadowDistance, boundsPadding,
   *         noCull, occlusionCull, shadowOnly, shelter, view (secondary view sampled as viewTex), bindGroup, shader, material, renderClass, doubleSided }
   */
  addInstances(meshOrLods, opts = {}) {
    let lods = Array.isArray(meshOrLods) ? meshOrLods : [{ mesh: meshOrLods, distance: Infinity }];
    if (lods.length > MAX_LODS) { reportWarning('scene', `max ${MAX_LODS} LODs`); lods = lods.slice(0, MAX_LODS); }
    const mo = { name: opts.name, shader: opts.shader, material: opts.meshMaterial, renderClass: opts.renderClass, doubleSided: opts.doubleSided };
    lods = lods.map((l) => ({ mesh: this.createMesh(l.mesh || l, mo), distance: l.distance ?? Infinity }));
    const list = opts.instances || [];
    const capacity = Math.max(1, opts.capacity ?? opts.count ?? list.length);
    const index = this.freeBatch.length ? this.freeBatch.pop() : this.batches.length;
    const b = new Batch(this, index);
    Object.assign(b, {
      name: opts.name || lods[0].mesh.name, owner: this.gpu.owner, lods, capacity, count: 0,
      start: this._alloc(capacity), dynamic: !!opts.dynamic, castShadow: opts.castShadow ?? true,
      layers: layerMask(opts.layers), maxDistance: opts.maxDistance ?? (isFinite(lods[lods.length - 1].distance) ? lods[lods.length - 1].distance : 1e9),
      minDistance: opts.minDistance ?? 0, shadowDistance: opts.shadowDistance ?? 1e9, padding: opts.boundsPadding ?? 0,
      noCull: !!opts.noCull, occlusionCull: opts.occlusionCull ?? true, shadowOnly: !!opts.shadowOnly, shelter: opts.shelter ?? !opts.dynamic,
      view: opts.view || null, bindGroup: opts.bindGroup || null, _enabled: opts.visible ?? true, sortBias: opts.sortBias || 0,
      userData: opts.userData || {},
    });
    if (!b.castShadow || !lods.some((l) => l.mesh.submeshes.some((s) => s.castShadow))) b.castShadow = false;
    const bb = lods[0].mesh.bounds;
    let r = bb.radius;
    for (const l of lods) r = Math.max(r, l.mesh.bounds.radius + Math.hypot(...l.mesh.bounds.center.map((c, k) => c - bb.center[k])));
    b.localSphere = opts.bounds || [...bb.center, r];
    b._hidden = new Uint8Array(capacity);
    const f = this.instances.f32, u = this.instances.u32;
    const defMat = opts.material !== undefined ? this.materials.id(opts.material) : INVALID;
    const defGrp = opts.lightGroup !== undefined ? this.resolveGroup(opts.lightGroup) : 0;
    const defBone = opts.bones !== undefined ? (opts.bones.base ?? opts.bones) : 0;
    for (let i = 0; i < capacity; i++) {
      const o = (b.start + i) * INSTANCE_STRIDE;
      f.fill(0, o, o + 24);
      f[o] = f[o + 5] = f[o + 10] = 1; f[o + 12] = f[o + 13] = f[o + 14] = f[o + 15] = 1;
      u[o + 20] = INVALID; u[o + 21] = defMat; u[o + 22] = defGrp; u[o + 23] = defBone + (opts.bonesPerInstance ? i * opts.bonesPerInstance : 0);
    }
    this.instances.markDirty(b.start, capacity);
    b.setCount(opts.count ?? list.length);
    for (let i = 0; i < Math.min(list.length, capacity); i++) this._applyInstance(b, i, list[i]);
    this.batches[index] = b;
    this.cullBatches.ensure(index + 1);
    this.layoutDirty = true;
    b._boundsDirty = true; b._cl = null; b._clN = 0; b._vs = 0; b._vm = 0; b._clBuf = null; b._clAt = undefined; b._clLater = false;
    if (defMat !== INVALID) this._noteMaterial(b, defMat);
    if (this.onMaterialFn) for (const l of lods) for (const sm of l.mesh.submeshes) if (sm.fn) this.onMaterialFn(sm);
    this._changed(b);
    return b;
  }
  _applyInstance(b, i, it) {
    if (!it) return;
    if (it instanceof Float32Array && it.length === 16) { b.setMatrix(i, it); return; }
    if (Array.isArray(it)) { b.setTransform(i, it); return; }
    if (it.matrix) b.setMatrix(i, it.matrix); else b.setTransform(i, it.position || [0, 0, 0], it.rotation ?? it.yaw ?? 0, it.scale ?? 1);
    if (it.color) b.setColor(i, it.color);
    if (it.params) b.setParams(i, it.params);
    if (it.material !== undefined) b.setMaterial(i, it.material);
    if (it.lightGroup !== undefined) b.setLightGroup(i, it.lightGroup);
    if (it.bones !== undefined) b.setBoneBase(i, it.bones);
  }

  /** Add a single object (static merged geometry or one movable object). */
  add(mesh, opts = {}) {
    return this.addInstances(mesh, { ...opts, instances: [{ position: opts.position, rotation: opts.rotation ?? opts.yaw, scale: opts.scale, matrix: opts.matrix, color: opts.color, params: opts.params }] });
  }

  removeBatch(b) {
    if (!b || this.batches[b.index] !== b) return;
    for (let i = 0; i < b.capacity; i++) this.instances.u32[(b.start + i) * INSTANCE_STRIDE + 20] = INVALID;
    this.instances.markDirty(b.start, b.capacity);
    this.freeRanges.push({ s: b.start, n: b.capacity });
    this.batches[b.index] = null; this.freeBatch.push(b.index);
    this.cullBatches.u32.fill(0, b.index * 16, b.index * 16 + 16); this.cullBatches.markDirty(b.index);
    b.removed = true;
    this._changed(b);
    this.layoutDirty = true;
  }
  removeByOwner(owner) { for (const b of this.batches) if (b && b.owner === owner) this.removeBatch(b); }

  /** Allocate `count` bone matrices (initialized to identity). */
  allocBones(count) {
    let base;
    const fi = this.freeBones.findIndex((r) => r.n >= count);
    if (fi >= 0) { base = this.freeBones[fi].s; this.freeBones[fi].s += count; this.freeBones[fi].n -= count; if (!this.freeBones[fi].n) this.freeBones.splice(fi, 1); }
    else { base = this.boneHigh; this.boneHigh += count; this.bones.ensure(this.boneHigh); }
    const bones = this.bones;
    const h = {
      base, count,
      set(i, m) {
        const f = bones.f32, o = (base + i) * 12;
        f[o] = m[0]; f[o + 1] = m[4]; f[o + 2] = m[8]; f[o + 3] = m[12];
        f[o + 4] = m[1]; f[o + 5] = m[5]; f[o + 6] = m[9]; f[o + 7] = m[13];
        f[o + 8] = m[2]; f[o + 9] = m[6]; f[o + 10] = m[10]; f[o + 11] = m[14];
        bones.markDirty(base + i);
      },
      get data() { return bones.f32; },
      offset: base * 12,
      markDirty: () => bones.markDirty(base, count),
      free: () => this.freeBones.push({ s: base, n: count }),
    };
    for (let i = 0; i < count; i++) bones.f32.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], (base + i) * 12);
    bones.markDirty(base, count);
    return h;
  }

  _writeBatch(b) {
    if (b.firstSlot === undefined || b.removed) return;
    const f = this.cullBatches.f32, u = this.cullBatches.u32, o = b.index * 16;
    f.set(b.localSphere, o);
    for (let k = 0; k < 4; k++) f[o + 4 + k] = Math.min(b.lods[k]?.distance ?? 1e9, 1e9);
    u[o + 8] = b.firstSlot; u[o + 9] = b.lods.length; u[o + 10] = b.layers >>> 0;
    u[o + 11] = (b.castShadow ? F_SHADOW : 0) | (b._enabled ? F_ENABLED : 0) | (b.noCull ? F_NOCULL : 0) | (b.shadowOnly ? F_SHADOW_ONLY : 0) | (b.shelter ? 0 : F_NO_SHELTER) | (b.occlusionCull === false ? F_NO_OCCLUDE : 0);
    f[o + 12] = Math.min(b.maxDistance, 1e9); f[o + 13] = b.minDistance; f[o + 14] = Math.min(b.shadowDistance, 1e9); f[o + 15] = b.padding;
    this.cullBatches.markDirty(b.index);
  }

  _grow(key, label, bytes, usage) {
    const old = this[key];
    if (old && old.size >= bytes) return false;
    old?.destroy();
    const size = Math.ceil((bytes * 1.25 + 1024) / 256) * 256;
    this[key] = this.gpu.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST, tag: 'engine' });
    return true;
  }

  _rebuild() {
    this.layoutDirty = false;
    const gpu = this.gpu, U = GPUBufferUsage;
    this.slots = []; this.draws = []; this.live = [];
    let vis = 0, nb = 0, ni = 0;
    for (const b of this.batches) {
      if (!b) continue;
      nb++; ni += b.capacity; this.live.push(b);
      b.firstSlot = this.slots.length;
      for (let li = 0; li < b.lods.length; li++) {
        const l = b.lods[li], slot = this.slots.length;
        this.slots.push({ offset: vis, capacity: b.capacity, batch: b, lod: li, tris: l.mesh.triangleCount });
        for (const sm of l.mesh.submeshes) this.draws.push({ id: this.draws.length, batch: b, mesh: l.mesh, sub: sm, slot, offset: vis, lod: li, bit: 1 << li, pe: null });
        vis += b.capacity;
      }
      this._writeBatch(b);
    }
    this.stats.batches = nb; this.stats.instances = ni;
    // group draws to minimise state changes
    const order = { opaque: 0, cutout: 1, skywindow: 2, portal: 3, water: 4, transparent: 5, additive: 6 };
    for (const d of this.draws) { d.mesh._id ||= (this._mid = (this._mid || 0) + 1); d._k = (order[d.sub.renderClass] ?? 7) * 1e10 + (d.sub.shader?.id || 0) * 1e7 + (d.sub.doubleSided ? 5e6 : 0) + (d.mesh._id % 5e6); }
    this.sorted = this.draws.slice().sort((a, b) => a._k - b._k);
    this.byClass = {};
    for (const d of this.sorted) (this.byClass[d.sub.renderClass] ||= []).push(d);

    const nS = Math.max(1, this.slots.length), nD = Math.max(1, this.draws.length);
    this.nSlots = nS; this.nDraws = nD; this.visStride = Math.max(64, Math.ceil(vis / 64) * 64);
    if (!this._sd || this._sd.length < nS * 4) this._sd = new Uint32Array(Math.ceil(nS * 1.25) * 4 + 64);
    if (!this._dd || this._dd.length < nD * 4) this._dd = new Uint32Array(Math.ceil(nD * 1.25) * 4 + 64);
    const sd = this._sd, dd = this._dd;
    for (let i = 0; i < this.slots.length; i++) { sd[i * 4] = this.slots[i].offset; sd[i * 4 + 1] = this.slots[i].capacity; }
    for (let i = 0; i < this.draws.length; i++) { const d = this.draws[i]; dd[i * 4] = d.sub.count; dd[i * 4 + 1] = d.sub.first; dd[i * 4 + 2] = d.slot; dd[i * 4 + 3] = this.firstInstance ? d.offset : 0xffffffff; }
    let fresh = this._grow('slotBuf', 'slots', nS * 16, U.STORAGE);
    fresh = this._grow('drawBuf', 'draws', nD * 16, U.STORAGE) || fresh;
    const cb = nS * 4 * MAX_CULL_VIEWS;
    if (this._grow('counterBuf', 'counters', cb, U.STORAGE | U.COPY_DST | U.COPY_SRC)) {
      fresh = true;
      for (const r of this.readbacks) { r.dead = true; if (!r.busy) r.buf.destroy(); }
      this.readbacks = [0, 1].map(() => ({ buf: gpu.device.createBuffer({ size: this.counterBuf.size, usage: U.MAP_READ | U.COPY_DST }), busy: false }));
    }
    fresh = this._grow('visBuf', 'visible', this.visStride * 4 * MAX_CULL_VIEWS, U.STORAGE | U.VERTEX) || fresh;
    fresh = this._grow('argBuf', 'indirect', nD * 20 * MAX_CULL_VIEWS, U.STORAGE | U.INDIRECT) || fresh;
    gpu.write(this.slotBuf, sd, 0, nS * 16); gpu.write(this.drawBuf, dd, 0, nD * 16);
    gpu.write(this.strideU, new Uint32Array([this.visStride, 0, 0, 0]));
    const ver = this.instances.version * 4096 + this.cullBatches.version;
    if (fresh || ver !== this._bgVer || !this.cullBG) {
      this._bgVer = ver;
      this.cullBG = gpu.bindGroup(this.cullLayout, [this.cullU, this.instances.buffer, this.cullBatches.buffer, this.slotBuf, this.counterBuf, this.visBuf, this.strideU]);
      this.finBG = gpu.bindGroup(this.finPipe, [this.cullU, this.drawBuf, this.counterBuf, this.argBuf, this.slotBuf]);
    }
    this.layoutVersion = (this.layoutVersion || 0) + 1;
  }

  prepare() {
    if (this.layoutDirty) this._rebuild();
    const L = this.live, fr = this._frame || 0;
    for (let i = 0; i < L.length; i++) {
      const b = L[i];
      if (b._boundsDirty) { if (!b.dynamic || b._enabled) b.computeWorldBounds(); }
      else if (b._clLater && fr - b._clAt >= 30) b.computeWorldBounds();
    }
    this.instances.flush(); this.cullBatches.flush(); this.bones.flush();
  }

  /** views: [{planes, lodOrigin, mask, mode, minRadius, distScale}] */
  cull(encoder, views) {
    const f = (this._cf ||= new Float32Array(this.cullGlobals)), u = (this._cu ||= new Uint32Array(this.cullGlobals));
    const nv = Math.min(views.length, MAX_CULL_VIEWS);
    u[0] = this.instHigh; u[1] = nv; u[2] = this.nSlots; u[3] = this.nDraws;
    for (let i = 0; i < nv; i++) {
      const v = views[i], o = 4 + i * 36;
      f.set(v.planes, o);
      f[o + 24] = v.lodOrigin[0]; f[o + 25] = v.lodOrigin[1]; f[o + 26] = v.lodOrigin[2]; f[o + 27] = (v.lodScale || 1) * this.lodBias;
      u[o + 28] = v.mask >>> 0; u[o + 29] = v.mode || 0; u[o + 30] = i; u[o + 31] = (v.force || 0) >>> 0;
      f[o + 32] = v.minRadius || 0; f[o + 33] = v.distScale || 1;
      v.cullIndex = i; v.stamp = ++this._stamp;
    }
    this.gpu.write(this.cullU, u);
    // respect visibility overrides installed by modules, except the known tightening one this path already covers
    this._foreign = !this._castleCull && (this.batchVisible !== Scene.prototype.batchVisible || this.lodVisible !== Scene.prototype.lodVisible);
    encoder.clearBuffer(this.counterBuf, 0, this.nSlots * 4 * nv);
    if (!this.draws.length || !nv) return;
    const pass = this.gpu.beginComputePass(encoder, 'cull');
    pass.setPipeline(this.cullPipe); pass.setBindGroup(0, this.cullBG);
    if (this.cullExtra) pass.setBindGroup(1, this.cullExtra());
    const groups = Math.ceil(this.instHigh / 64);
    pass.dispatchWorkgroups(Math.min(groups, 65535), Math.ceil(groups / 65535));
    pass.setPipeline(this.finPipe); pass.setBindGroup(0, this.finBG);
    pass.dispatchWorkgroups(Math.ceil(this.nDraws / 64), nv);
    pass.end();
    this.gpu.frame.dispatches += 2;
    this._frame = (this._frame || 0) + 1;
    if (this._frame % 10 === 1 || this.forceStats) {
      const rb = this.readbacks.find((r) => !r.busy);
      if (rb) {
        encoder.copyBufferToBuffer(this.counterBuf, 0, rb.buf, 0, this.nSlots * 4 * nv);
        this._pendingRB = { rb, modes: views.slice(0, nv).map((v) => v.mode || 0), slots: this.slots, nS: this.nSlots };
      }
    }
  }
  afterSubmit() {
    const p = this._pendingRB; this._pendingRB = null;
    if (!p) return;
    p.rb.busy = true;
    const done = () => { p.rb.busy = false; if (p.rb.dead) p.rb.buf.destroy(); };
    p.rb.buf.mapAsync(GPUMapMode.READ).then(() => {
      const a = new Uint32Array(p.rb.buf.getMappedRange());
      let tris = 0, sh = 0, vis = 0, other = 0;
      p.modes.forEach((mode, v) => {
        for (let s = 0; s < p.slots.length; s++) {
          const c = a[v * p.nS + s]; if (!c) continue;
          const t = c * p.slots[s].tris;
          if (v === 0) { tris += t; vis += c; } else if (mode >= 1) sh += t; else other += t;
        }
      });
      Object.assign(this.stats, { triangles: tris, shadowTriangles: sh, secondaryTriangles: other, visibleInstances: vis });
      p.rb.buf.unmap(); done();
    }).catch(done);
  }

  /** Bit mask of the LODs of batch b that may be visible in cull view v this frame (0 = none). Cached per view. */
  lodMask(b, v) {
    if (b._vs === v.stamp) return b._vm;
    b._vs = v.stamp;
    return (b._vm = this._lodMask(b, v));
  }
  _lodMask(b, v) {
    if (!b._enabled || b.count === 0 || !(b.layers & v.mask)) return 0;
    const mode = v.mode || 0;
    if (mode === 3) { if (b.shadowOnly || b.noCull || (!b.castShadow && !((v.force || 0) & b.layers))) return 0; }
    else {
      if (mode === 0 && b.shadowOnly) return 0;
      if (mode >= 1 && !b.castShadow) return 0;
      if (mode === 2 && !b.shelter) return 0;
    }
    const L = b.lods, n = L.length, all = (1 << n) - 1;
    const C = b._cl;
    if (!C || b.noCull || this.looseCull || this._foreign) {
      if (!this.batchVisible(b, v)) return 0;
      if (n === 1) return 1;
      let m = 0; const d = (this._probe ||= { batch: null, lod: 0 }); d.batch = b;
      for (let i = 0; i < n; i++) { d.lod = i; if (this.lodVisible(d, v)) m |= 1 << i; }
      return m;
    }
    const pl = v.planes, o = v.lodOrigin, k = (v.lodScale || 1) * this.lodBias, minR = v.minRadius || 0;
    let maxD = b.maxDistance * (v.distScale || 1); if (mode === 1 && b.shadowDistance < maxD) maxD = b.shadowDistance;
    const minD = b.minDistance;
    let mask = 0;
    const want = mode === 2 ? 1 << (n - 1) : all;
    for (let c = 0, e = b._clN * 8; c < e; c += 8) {
      const x = C[c], y = C[c + 1], z = C[c + 2], ext = C[c + 3], rMax = C[c + 4];
      if (rMax < minR * 0.999) continue;
      const eps = 0.02 + (Math.abs(x) + Math.abs(y) + Math.abs(z)) * 2e-6;
      const R = ext + rMax + eps;
      let out = false;
      for (let i = 0; i < 24; i += 4) if (pl[i] * x + pl[i + 1] * y + pl[i + 2] * z + pl[i + 3] < -R) { out = true; break; }
      if (out) continue;
      if (mode === 2) return want;
      const dx = x - o[0], dy = y - o[1], dz = z - o[2], dist = Math.sqrt(dx * dx + dy * dy + dz * dz), tol = eps + dist * 1e-4;
      const near = Math.max(dist - ext - rMax * 0.5 - tol, 0) * k;
      if (near > maxD) continue;
      const far = Math.max(dist + ext - C[c + 5] * 0.5 + tol, 0) * k;
      if (far < minD) continue;
      if (n === 1) return 1;
      let lo = 0, hi = 0;
      for (let i = 0; i + 1 < n; i++) { const t = L[i].distance; if (near > t) lo = i + 1; if (far > t) hi = i + 1; }
      mask |= ((1 << (hi + 1)) - 1) & ~((1 << lo) - 1);
      if (mask === all) break;
    }
    return mask;
  }

  /** CPU coarse rejection mirroring the GPU test at batch granularity. */
  batchVisible(b, v) {
    if (!b._enabled || b.count === 0 || !(b.layers & v.mask)) return false;
    const mode = v.mode || 0;
    if (mode === 3) { if (b.shadowOnly || b.noCull || (!b.castShadow && !((v.force || 0) & b.layers))) return false; }
    else {
      if (mode === 0 && b.shadowOnly) return false;
      if (mode >= 1 && !b.castShadow) return false;
    }
    if (mode === 2 && !b.shelter) return false;
    const s = b.sphere;
    if (!s) return true;
    if (!sphereInFrustum(v.planes, s[0], s[1], s[2], s[3])) return false;
    if (mode !== 2) {
      const d = Math.max(Math.hypot(s[0] - v.lodOrigin[0], s[1] - v.lodOrigin[1], s[2] - v.lodOrigin[2]) - s[3] * 1.5, 0) * (v.lodScale || 1) * this.lodBias;
      if (d > b.maxDistance * (v.distScale || 1)) return false;
      if (mode === 1 && d > b.shadowDistance) return false;
    }
    return true;
  }
  lodVisible(d, v) {
    const b = d.batch, s = b.sphere;
    if (!s || b.lods.length === 1) return true;
    if (v.mode === 2) return d.lod === b.lods.length - 1;
    const k = (v.lodScale || 1) * this.lodBias;
    const c = Math.hypot(s[0] - v.lodOrigin[0], s[1] - v.lodOrigin[1], s[2] - v.lodOrigin[2]);
    const near = Math.max(c - s[3] * 1.5, 0) * k, far = (c + s[3]) * k;
    if (d.lod < b.lods.length - 1 && near > b.lods[d.lod].distance) return false;
    if (d.lod > 0 && far < b.lods[d.lod - 1].distance) return false;
    return true;
  }
  /** Bind the per-view instance list once per pass (when indirect first-instance is available). */
  bindView(pass, v) { if (this.firstInstance) pass.setVertexBuffer(1, this.visBuf, v.cullIndex * this.visStride * 4, this.visStride * 4); }
  drawItem(pass, d, v) {
    if (!this.firstInstance) pass.setVertexBuffer(1, this.visBuf, (v.cullIndex * this.visStride + d.offset) * 4, d.batch.capacity * 4);
    pass.drawIndexedIndirect(this.argBuf, (v.cullIndex * this.nDraws + d.id) * 20);
    this.gpu.frame.drawCalls++;
  }
}
