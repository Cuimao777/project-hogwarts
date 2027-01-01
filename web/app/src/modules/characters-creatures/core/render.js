// GPU side of the creature system: shared shader, vertex side-table, appearance table, skinned batches.
import { packGeo } from './pack.js';
import { takeTextures as bakeTextures } from './textures.js';
import { CR_COMMON, CR_LIB, CR_VERTEX, CR_SURFACE, crShade, CR_ALPHA, LOOK_STRIDE, LS } from './shader.js';
import { writeInstance } from './rig.js';
import { col } from './util.js';


export class CreatureRenderer {
  /** Allocates buffers at once; `ready` resolves when textures and the shared shader are compiled. */
  static begin(ctx, maxLooks = 4096) {
    const R = new CreatureRenderer();
    R.ctx = ctx;
    // newer lighting finds rooms and shades sheen by itself
    R.modern = /rxFindRoom/.test(ctx.renderer.chunks?.lighting || '');
    R.tex = {}; const tex = bakeTextures(ctx, R.tex);
    R.vcap = 1 << 20; R.vcount = 0; R.vdata = new Uint32Array(R.vcap * 4); R.vdirty = 0;
    R.vbuf = ctx.gpu.createBuffer({ label: 'creatures.verts', size: R.vdata.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    R.maxLooks = maxLooks; R.lookCount = 1; R.freeLooks = [];
    R.looks = new Float32Array(maxLooks * LOOK_STRIDE * 4);
    R.lbuf = ctx.gpu.createBuffer({ label: 'creatures.looks', size: R.looks.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    R.lmin = Infinity; R.lmax = 0;
    R.mcap = 1 << 17; R.mcount = 1; R.mdata = new Float32Array(R.mcap * 8); R.mdirty = 0;
    R.mbuf = ctx.gpu.createBuffer({ label: 'creatures.morph', size: R.mdata.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    R.bindings = [{ type: 'storage', resource: R.vbuf }, { type: 'storage', resource: R.lbuf }, { type: 'textureArray', resource: R.tex.view }, { type: 'storage', resource: R.mbuf }];
    R.shaders = [];
    R.cutMats = new Map();
    R.herds = [];
    R.setLook(0, {});
    const shader = R.makeShader('creatures', {});
    R.ready = Promise.all([tex, shader]).then(([t, sh]) => R._finish(t, sh));
    return R;
  }
  static create(ctx, maxLooks) { return CreatureRenderer.begin(ctx, maxLooks).ready; }
  _finish(tex, shader) {
    const R = this, ctx = this.ctx;
    R.shader = shader;
    const M = ctx.materials;
    R.matOpaque = M.register('creatures_body', { color: [1, 1, 1], roughness: 0.7, snow: 0, wet: 0, moss: 0, subsurface: true, shader: R.shader });
    R.matDouble = M.register('creatures_body2s', { color: [1, 1, 1], roughness: 0.7, snow: 0, wet: 0, shader: R.shader, doubleSided: true });
    return R;
  }
  async makeShader(name, o) {
    const sh = await this.ctx.renderer.createShader({
      name, code: CR_COMMON + CR_LIB + (o.code || ''), bindings: this.bindings,
      vertex: o.vertex || CR_VERTEX, surface: o.surface || CR_SURFACE, shade: o.shade || crShade(this.modern), alpha: o.alpha === undefined ? CR_ALPHA : o.alpha,
      blend: o.blend, depthWrite: o.depthWrite,
    });
    this.shaders.push(sh);
    // buffers may have been filled in or replaced while this compiled
    if (sh.bindings && sh.bindings[0] !== this.vbuf) sh.setBinding?.(0, this.vbuf);
    if (sh.bindings && sh.bindings[3] !== this.mbuf) sh.setBinding?.(3, this.mbuf);
    return sh;
  }
  cutMat(texPerM) {
    const key = Math.round(Math.log2(texPerM) * 2);
    let m = this.cutMats.get(key);
    if (m === undefined) {
      m = this.ctx.materials.register('creatures_cards_' + key, { color: [1, 1, 1], roughness: 0.8, snow: 0, wet: 0, shader: this.shader, renderClass: 'cutout', doubleSided: true, alphaCutoff: 0.5, params: [2 ** (key / 2), 0, 0, 0] });
      this.cutMats.set(key, m);
    }
    return m;
  }

  // ---------- appearance ----------
  allocLook(def) {
    const i = this.freeLooks.length ? this.freeLooks.pop() : this.lookCount < this.maxLooks ? this.lookCount++ : this.maxLooks - 1;
    this.setLook(i, def || {});
    return i;
  }
  freeLook(i) { if (i > 0) this.freeLooks.push(i); }
  look(i) { return this.looks.subarray(i * LOOK_STRIDE * 4, (i + 1) * LOOK_STRIDE * 4); }
  touch(i) { if (i < this.lmin) this.lmin = i; if (i + 1 > this.lmax) this.lmax = i + 1; }
  setSlot(i, slot, a, b = 0, c = 0, d = 0) {
    const o = (i * LOOK_STRIDE + slot) * 4, L = this.looks;
    if (Array.isArray(a)) { L[o] = a[0] ?? 0; L[o + 1] = a[1] ?? 0; L[o + 2] = a[2] ?? 0; L[o + 3] = a[3] ?? b; }
    else { L[o] = a; L[o + 1] = b; L[o + 2] = c; L[o + 3] = d; }
    this.touch(i);
  }
  setLook(i, d) {
    const o = i * LOOK_STRIDE * 4, L = this.looks;
    L.fill(0, o, o + LOOK_STRIDE * 4);
    const C = (slot, c, w = 0) => { const v = col(c); L.set([v[0], v[1], v[2], w], o + slot * 4); };
    const V = (slot, v) => { if (v) L.set([v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? 0], o + slot * 4); };
    const dorsal = d.dorsal ?? [0.3, 0.25, 0.2];
    C(LS.DORSAL, dorsal, d.scale ?? 1);
    C(LS.VENTRAL, d.ventral ?? dorsal, d.pattern ?? 1);
    C(LS.ACCENT, d.accent ?? dorsal, d.style ?? 0);
    C(LS.DARK, d.dark ?? [0.03, 0.025, 0.02], d.darkAmt ?? 0.5);
    C(LS.PALE, d.pale ?? [0.7, 0.68, 0.62], d.paleAmt ?? 0);
    C(LS.KERATIN, d.keratin ?? [0.08, 0.07, 0.06], d.tip ?? 0.5);
    C(LS.IRIS, d.iris ?? [0.3, 0.15, 0.03], d.pupil ?? 0.35);
    C(LS.X1, d.x1 ?? dorsal, d.x1w ?? 0); C(LS.X2, d.x2 ?? dorsal, d.x2w ?? 0); C(LS.X3, d.x3 ?? d.ventral ?? dorsal, d.x3w ?? 0); C(LS.X4, d.x4 ?? d.dark ?? [0.05, 0.04, 0.03], d.x4w ?? 0);
    V(LS.P0, d.p0); V(LS.P1, d.p1 ?? [4, 0.6, 0.5, 0.5]); V(LS.P2, d.p2 ?? [1, 0, 0, 0]); V(LS.P3, d.p3 ?? [0, 1, 0, 0]);
    V(LS.S0, [d.rough ?? 0.75, d.sheen ?? 0.5, d.trans ?? 0.15, d.irid ?? 0]);
    V(LS.S1, [d.seed ?? Math.random() * 10, d.glow ?? 0, d.pupilShape ?? 0, d.eyeGlow ?? 0]);
    V(LS.D0, d.d0 ?? [0, 0, 0, 0]); V(LS.D1, d.d1 ?? [0.01, 0.5, 1, Math.random() * 10]); V(LS.D2, d.d2 ?? [0, 0, 0, 0]);
    V(LS.G0, d.g0); V(LS.G1, d.g1); V(LS.G2, d.g2); V(LS.G3, d.g3);
    this.touch(i);
    return i;
  }

  // ---------- meshes ----------
  _reserve(n) {
    if (this.vcount + n <= this.vcap) return;
    while (this.vcount + n > this.vcap) this.vcap *= 2;
    const nd = new Uint32Array(this.vcap * 4); nd.set(this.vdata); this.vdata = nd;
    const old = this.vbuf;
    this.vbuf = this.ctx.gpu.createBuffer({ label: 'creatures.verts', size: nd.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.bindings[0].resource = this.vbuf;
    for (const s of this.shaders) s.setBinding?.(0, this.vbuf);
    old.destroy(); this.vdirty = 0;
  }
  _reserveM(n) {
    if (this.mcount + n <= this.mcap) return;
    while (this.mcount + n > this.mcap) this.mcap *= 2;
    const nd = new Float32Array(this.mcap * 8); nd.set(this.mdata); this.mdata = nd;
    const old = this.mbuf;
    this.mbuf = this.ctx.gpu.createBuffer({ label: 'creatures.morph', size: nd.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.bindings[3].resource = this.mbuf;
    for (const s of this.shaders) s.setBinding?.(3, this.mbuf);
    old.destroy(); this.mdirty = 0;
  }
  /** Convert a Geo (or one pre-packed by packGeo) into an engine mesh. o: { name, texPerM, mats:[opaque, cutout, double] } */
  mesh(g, o = {}) { return this.upload(this.stage(g, o), o); }
  /** First half of mesh(): rebase the packed vertices into the shared tables. */
  stage(g, o = {}) {
    const p = g.packed ? g : packGeo(g), n = p.n;
    this._reserve(n);
    const base = this.vcount;
    const buf = p.buf, f = new Float32Array(buf), u = new Uint32Array(buf);
    const mats = o.mats || [o.doubleSided ? this.matDouble : this.matOpaque, this.cutMat(o.texPerM || 4000), this.matDouble];
    for (let i = 0; i < n; i++) { const k = i * 16; u[k + 3] = mats[u[k + 3]] ?? mats[0]; f[k + 14] = base + i; }
    const V = this.vdata;
    V.set(p.V, base * 4);
    if (p.M) {
      const nm = p.M.length / 8, mb = this.mcount;
      this._reserveM(nm);
      this.mdata.set(p.M, mb * 8); this.mcount += nm;
      const add = (mb - 1) * 1024;
      for (let i = base * 4 + 2, e = (base + n) * 4; i < e; i += 4) if (V[i] >= 1024) V[i] += add;
    }
    this.vcount += n;
    return p;
  }
  upload(p, o = {}) {
    const geo = { vertices: p.buf, indices: p.indices, vertexCount: p.n, bounds: p.bounds };
    return this.ctx.scene.createMesh(geo, { name: 'creatures.' + (o.name || 'mesh') });
  }
  /** Make room now for models that will be installed during play, so that no shared buffer has to grow then. */
  headroom(models) {
    if (models <= 0) return;
    this._reserve(models * 22000);
    try { this.ctx.scene.allocBones(models * 1200).free?.(); } catch {}
  }
  /** herd() in slices, for background installs. Yields 'commit' just before the batch is added to the scene. */
  *herdSteps(name, lods, o = {}) {
    const L = [];
    for (let i = 0; i < lods.length; i++) {
      const mo = { name: `${name}.${i}`, ...o, ...(lods[i].opts || {}) };
      const p = this.stage(lods[i].geo, mo); this.flush(); yield 'stage';
      L.push({ mesh: this.upload(p, mo), distance: lods[i].distance });
      if (i < lods.length - 1) yield 'mesh';
    }
    yield 'commit';
    return this.herd(name, L, o);
  }

  /** lods: [{geo|mesh, distance}] */
  herd(name, lods, o = {}) {
    const L = lods.map((l, i) => ({ mesh: l.mesh || this.mesh(l.geo, { name: `${name}.${i}`, ...o, ...(l.opts || {}) }), distance: l.distance ?? Infinity }));
    const h = new Herd(this, name, L, o);
    this.herds.push(h);
    return h;
  }

  flush() {
    const gpu = this.ctx.gpu;
    if (this.vcount > this.vdirty) { gpu.write(this.vbuf, this.vdata.subarray(this.vdirty * 4, this.vcount * 4), this.vdirty * 16); this.vdirty = this.vcount; }
    if (this.mcount > this.mdirty) { gpu.write(this.mbuf, this.mdata.subarray(this.mdirty * 8, this.mcount * 8), this.mdirty * 32); this.mdirty = this.mcount; }
    if (this.lmax > this.lmin) {
      const s = LOOK_STRIDE * 4;
      gpu.write(this.lbuf, this.looks.subarray(this.lmin * s, this.lmax * s), this.lmin * s * 4);
      this.lmin = Infinity; this.lmax = 0;
    }
  }
}

/** A skinned instanced batch refilled every frame with the visible creatures. */
export class Herd {
  constructor(R, name, lods, o) {
    this.R = R; this.name = name; this.cap = o.capacity || 16; this.nb = o.bones || 1;
    const scene = R.ctx.scene;
    this.bones = scene.allocBones(this.cap * this.nb);
    this.batch = scene.addInstances(lods, {
      name: 'creatures.' + name, capacity: this.cap, count: 0, dynamic: true, bones: this.bones, bonesPerInstance: this.nb,
      layers: o.layers || 'characters', castShadow: o.castShadow ?? true, shadowDistance: o.shadowDistance ?? 80,
      boundsPadding: o.pad ?? 0.5, maxDistance: o.maxDistance, bounds: o.bounds,
    });
    this.n = 0; this.tris = lods.map((l) => l.mesh.triangleCount);
  }
  begin() { this.n = 0; }
  /** Returns slot or -1. */
  push(p, q, s, look, interior = 0, z = 0, w = 0) {
    if (this.n >= this.cap) return -1;
    const i = this.n++, f = this.batch.data, o = this.batch.dataOffset + i * 24;
    if (Array.isArray(s)) writeInstance(f, o, p, q, s[0], s[1], s[2]); else writeInstance(f, o, p, q, s);
    f[o + 16] = look; f[o + 17] = interior; f[o + 18] = z; f[o + 19] = w;
    return i;
  }
  pose(i, pose) { pose.write(this.bones.data, this.bones.offset + i * this.nb * 12); }
  raw(i, arr) { this.bones.data.set(arr, this.bones.offset + i * this.nb * 12); }
  end() {
    this.batch.setCount(this.n);
    if (this.n) { this.batch.markDirty(0, this.n); this.R.ctx.scene.bones.markDirty(this.bones.base, this.n * this.nb); }
  }
}
