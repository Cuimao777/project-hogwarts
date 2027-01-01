// Shared GPU particle pool. Bursts are expanded and simulated in compute; rendered as soft billboards.
import { toLinear } from './math.js';
import { BLEND } from './gpu.js';

const MAX_BURSTS = 1024;
const SHAPES = { glow: 0, smoke: 1, spark: 2, flake: 3, streak: 4, leaf: 5, ring: 6 };

const COMMON = /* wgsl */`
struct Particle { pos: vec3f, age: f32, vel: vec3f, life: f32, color: vec4f, a: vec4f, b: vec4f, c: vec4f };
// a: size0, size1, drag, gravity   b: wind influence, turbulence, additive(0..1), shape   c: seed, stretch, fadeIn, unused
`;

const SIM = /* wgsl */`
struct Burst { pos: vec4f, vel: vec4f, spread: vec4f, color0: vec4f, color1: vec4f, a: vec4f, b: vec4f, c: vec4f, d: vec4u };
// pos.w radius(sphere) ; vel.w speed jitter ; spread.xyz box half extents, w life jitter ; c: life, stretch, fadeIn, radial speed ; d: start, count, seed, offset
@group(1) @binding(0) var<storage, read_write> parts: array<Particle>;
@group(1) @binding(1) var<storage, read_write> ends: array<vec4f>;
@group(1) @binding(2) var<storage, read> bursts: array<Burst>;
@group(1) @binding(3) var<uniform> simInfo: vec4u; // x burst count, y pool size, z total spawn, w high water

fn rnd(s: ptr<function, u32>) -> f32 { *s = uhash(*s + 0x9e3779b9u); return f32(*s & 0xffffffu) / 16777216.0; }
fn rndDir(s: ptr<function, u32>) -> vec3f { let z = rnd(s) * 2.0 - 1.0; let a = rnd(s) * TAU; let r = sqrt(max(0.0, 1.0 - z * z)); return vec3f(r * cos(a), z, r * sin(a)); }

@compute @workgroup_size(64) fn spawn(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x; if (i >= simInfo.z) { return; }
  // binary search burst
  var lo = 0u; var hi = simInfo.x - 1u;
  while (lo < hi) { let mid = (lo + hi + 1u) / 2u; if (bursts[mid].d.w <= i) { lo = mid; } else { hi = mid - 1u; } }
  let B = bursts[lo];
  let k = i - B.d.w;
  var s = uhash(B.d.z * 7919u + k);
  let dir = rndDir(&s);
  var p: Particle;
  let box = (vec3f(rnd(&s), rnd(&s), rnd(&s)) * 2.0 - 1.0) * B.spread.xyz;
  p.pos = B.pos.xyz + dir * B.pos.w * pow(rnd(&s), 0.333) + box;
  p.vel = B.vel.xyz + rndDir(&s) * B.vel.w * rnd(&s) + dir * B.c.w;
  p.age = 0.0;
  p.life = max(0.01, B.c.x * (1.0 + (rnd(&s) * 2.0 - 1.0) * B.spread.w));
  p.color = B.color0;
  let sj = 0.75 + 0.5 * rnd(&s);
  p.a = vec4f(B.a.xy * sj, B.a.zw);
  p.b = B.b;
  p.c = vec4f(rnd(&s), B.c.y, B.c.z, 0.0);
  let idx = (B.d.x + k) % simInfo.y;
  parts[idx] = p; ends[idx] = B.color1;
}

@compute @workgroup_size(64) fn simulate(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x; if (i >= simInfo.w) { return; }
  var p = parts[i];
  if (p.age >= p.life) { return; }
  let dt = world.time.y;
  p.age += dt;
  var v = p.vel;
  v.y -= p.a.w * dt;
  if (p.b.x > 0.0) { let w = windAt(p.pos); v += (w - v) * saturate1(p.b.x * dt); }
  if (p.b.y > 0.0) {
    let q = p.pos * 0.35 + vec3f(p.c.x * 10.0, world.time.x * 0.2, 0.0);
    v += (tnoise3(q * 0.25).rgb - 0.5) * p.b.y * 4.0 * dt;
  }
  v *= exp(-p.a.z * dt);
  p.vel = v; p.pos += v * dt;
  parts[i] = p;
}
`;

const DRAW = /* wgsl */`
@group(1) @binding(0) var<storage, read> parts: array<Particle>;
@group(1) @binding(1) var<storage, read> ends: array<vec4f>;
@group(1) @binding(2) var depthTex: texture_depth_2d;
struct VO { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) color: vec4f, @location(2) @interpolate(flat) info: vec4f, @location(3) wpos: vec3f, @location(4) @interpolate(flat) lit: vec3f,
  @location(5) @interpolate(flat) sun: vec4f, @location(6) @interpolate(flat) ldir: vec3f, @location(7) @interpolate(flat) fog: vec4f };

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var o: VO;
  let p = parts[ii];
  if (p.age >= p.life || p.life <= 0.0) { o.clip = vec4f(2, 2, 2, 1); return o; }
  let t = p.age / p.life;
  var corners = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let c = corners[vi];
  let shape = u32(p.b.w);
  // smoke billows out quickly, then drifts wider
  let size = select(mix(p.a.x, p.a.y, t), mix(p.a.x, p.a.y, 1.0 - (1.0 - t) * (1.0 - t)) * 1.15, shape == 1u);
  var right = view.camRight.xyz; var up = view.camUp.xyz;
  var ext = vec2f(size);
  if (p.c.y > 0.0) {
    let toCam = normalize(view.camPos.xyz - p.pos);
    let sp = length(p.vel);
    if (sp > 1e-3) { up = p.vel / sp; let r = cross(up, toCam); if (dot(r, r) > 1e-6) { right = normalize(r); } ext.y = size + sp * p.c.y; }
  } else if (shape == 1u || shape == 5u) {
    let a = p.c.x * TAU + p.age * (p.c.x - 0.5) * select(0.6, 5.0, shape == 5u);
    let r2 = right * cos(a) + up * sin(a); up = up * cos(a) - right * sin(a); right = r2;
    if (shape == 5u) { ext.x *= 0.4 + 0.6 * abs(sin(p.age * 3.0 + p.c.x * 20.0)); }
  }
  let wp = p.pos + right * c.x * ext.x + up * c.y * ext.y;
  o.clip = view.viewProj * vec4f(wp, 1.0);
  o.uv = c; o.wpos = wp;
  var col = mix(p.color, ends[ii], t);
  o.info = vec4f(p.b.z, p.b.w, p.c.x, size);
  if (shape == 1u) {
    let tc = view.camPos.xyz - p.pos; let dist = length(tc); let V = tc / max(dist, 1e-4);
    // dense smoke is compressed so overlapping puffs never turn into solid blobs
    col.a = col.a / (1.0 + col.a * 1.2) * 1.3;
    col.a *= smoothstep(0.0, max(p.c.z, 0.08), t) * (1.0 - smoothstep(0.45, 1.0, t)) * smokeFade(dist, size);
    o.color = col;
    var SL: SmokeLight; SL.amb = vec3f(1.0); SL.sun = vec3f(0.0);
    if (p.b.z < 0.99 && col.a > 0.002) {
      SL = smokeLight(p.pos, V, world.camInterior.w);
      let ndc = o.clip.xy / max(o.clip.w, 1e-4);
      let fc = clamp(vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5), vec2f(0), vec2f(0.999)) * view.viewport.xy;
      let ci = clusterIndex(fc, dot(p.pos - view.camPos.xyz, view.camFwd.xyz));
      let cnt = min(clusterCount(ci), 12u);
      var acc = vec3f(0.0);
      for (var k = 0u; k < cnt; k++) { let l = clusterLight(ci, k); acc += l.color.rgb * lightAttenuation(l, p.pos) * 0.22; }
      SL.amb += min(acc, vec3f(6.0)) + vec3f(0.7, 0.8, 1.0) * world.lightning.x * 0.4;
    }
    o.lit = SL.amb; o.sun = vec4f(SL.sun, t);
    let Ld = world.lightDir.xyz;
    o.ldir = vec3f(dot(Ld, right), dot(Ld, up), dot(Ld, V));
    o.fog = vec4f(0, 0, 0, 1);
    if (world.render.y > 0.5 && col.a > 0.002) { o.fog = fogEval(view.camPos.xyz, p.pos); }
    return o;
  }
  col.a *= smoothstep(0.0, max(p.c.z, 1e-3), t) * (1.0 - smoothstep(0.7, 1.0, t));
  // near fade
  col.a *= smoothstep(0.1, 0.6 + size, distance(wp, view.camPos.xyz));
  o.color = col;
  var lit = vec3f(1.0);
  if (p.b.z < 0.99) {
    let n = normalize(view.camPos.xyz - p.pos + vec3f(0, 0.5, 0));
    lit = ambientDiffuse(p.pos, vec3f(0, 1, 0), world.camInterior.w) + world.lightColor.rgb * (0.25 * sunShadow(p.pos, n, vec2f(0))) ;
    let ndc = o.clip.xy / max(o.clip.w, 1e-4);
    let fc = clamp(vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5), vec2f(0), vec2f(0.999)) * view.viewport.xy;
    let ci = clusterIndex(fc, dot(p.pos - view.camPos.xyz, view.camFwd.xyz));
    let cnt = min(clusterCount(ci), 16u);
    for (var k = 0u; k < cnt; k++) { let l = clusterLight(ci, k); lit += l.color.rgb * lightAttenuation(l, p.pos) * 0.25; }
    lit += vec3f(world.lightning.x * 2.0);
  }
  o.lit = lit;
  return o;
}

@fragment fn fs(i: VO) -> @location(0) vec4f {
  let r = length(i.uv);
  let shape = u32(i.info.y);
  if (shape == 1u) {
    let den = smokeDensity(i.uv, i.info.z, i.sun.w);
    let gap = linearDepth(textureLoad(depthTex, vec2i(i.clip.xy), 0)) - linearDepth(i.clip.z);
    let al = saturate1(den.x * i.color.a * smokeSoft(gap, i.info.w));
    if (al < 0.002) { discard; }
    var SL: SmokeLight; SL.amb = i.lit; SL.sun = i.sun.rgb;
    let lc = smokeShade(SL, i.uv, i.ldir, den, i.color.rgb) * i.fog.a + i.fog.rgb;
    return vec4f(mix(lc, i.color.rgb * i.fog.a, i.info.x) * al, al * (1.0 - i.info.x));
  }
  var a = 0.0;
  switch (shape) {
    case 0u: { a = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r)); }
    case 1u: { let n = tnoise(i.uv * 0.25 + i.info.z * 7.0).r; a = saturate1((1.0 - r) * 1.6 - (n - 0.3) * 1.2) * smoothstep(1.0, 0.5, r); }
    case 2u: { a = exp(-r * r * 12.0) + exp(-r * r * 3.0) * 0.15; a *= 1.0 - smoothstep(0.8, 1.0, r); }
    case 3u: { a = smoothstep(1.0, 0.3, r); }
    case 4u: { a = (1.0 - abs(i.uv.x)) * (1.0 - i.uv.y * i.uv.y); }
    case 5u: { let q = vec2f(i.uv.x * 1.8, i.uv.y); a = smoothstep(1.0, 0.85, abs(q.x) + q.y * q.y); }
    default: { a = smoothstep(0.15, 0.0, abs(r - 0.8)); }
  }
  // soft intersection
  let sd = linearDepth(textureLoad(depthTex, vec2i(i.clip.xy), 0));
  let pd = linearDepth(i.clip.z);
  a *= saturate1((sd - pd) / max(i.info.w, 0.05));
  let alpha = saturate1(a * i.color.a);
  if (alpha < 0.002) { discard; }
  let add = i.info.x;
  var f = vec4f(0, 0, 0, 1);
  if (world.render.y > 0.5) { f = fogEval(view.camPos.xyz, i.wpos); }
  let litc = i.color.rgb * i.lit * f.a + f.rgb;
  let addc = i.color.rgb * f.a;
  let rgb = mix(litc, addc, add) * alpha;
  return vec4f(rgb, alpha * (1.0 - add));
}
`;

export class ParticleSystem {
  constructor(renderer, capacity = 131072) {
    this.r = renderer; this.gpu = renderer.gpu; this.capacity = capacity;
    const U = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.buf = this.gpu.createBuffer({ label: 'particles', size: capacity * 96, usage: U });
    this.endBuf = this.gpu.createBuffer({ label: 'particleEnds', size: capacity * 16, usage: U });
    this.burstData = new ArrayBuffer(MAX_BURSTS * 144);
    this.bf = new Float32Array(this.burstData); this.bu = new Uint32Array(this.burstData);
    this.burstBuf = this.gpu.createBuffer({ label: 'bursts', size: this.burstData.byteLength, usage: U });
    this.infoU = this.gpu.createBuffer({ label: 'pinfo', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.head = 0; this.high = 0; this.nb = 0; this.nspawn = 0; this.seed = 1;
    this.emitters = new Set();
    this.alive = []; // [expireTime, count] for approximate live count
    this.liveCount = 0; this.time = 0;
    this.enabled = true;
  }
  async init() {
    const d = this.gpu.device, C = GPUShaderStage.COMPUTE, VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    this.simL = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: C, buffer: { type: 'storage' } }, { binding: 1, visibility: C, buffer: { type: 'storage' } },
      { binding: 2, visibility: C, buffer: { type: 'read-only-storage' } }, { binding: 3, visibility: C, buffer: { type: 'uniform' } }] });
    this.drawL = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: VF, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: VF, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
    this.simBG = this.gpu.bindGroup(this.simL, [this.buf, this.endBuf, this.burstBuf, this.infoU]);
    const lib = this.r.libraryWGSL({ lighting: false });
    const { module } = this.gpu.shader(lib + COMMON + SIM, 'particleSim');
    const pl = d.createPipelineLayout({ bindGroupLayouts: [this.r.globalLayout, this.simL] });
    [this.pSpawn, this.pSim] = await Promise.all([
      this.gpu.computePipeline({ label: 'pSpawn', layout: pl, compute: { module, entryPoint: 'spawn' } }),
      this.gpu.computePipeline({ label: 'pSim', layout: pl, compute: { module, entryPoint: 'simulate' } }),
    ]);
    this.drawPL = d.createPipelineLayout({ bindGroupLayouts: [this.r.globalLayout, this.drawL] });
  }
  async buildDraw() {
    const { module, ok } = this.gpu.shader(this.r.libraryWGSL() + COMMON + DRAW, 'particleDraw');
    if (!(await ok)) return false;
    const p = await this.gpu.renderPipeline({
      label: 'particles', layout: this.drawPL,
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: BLEND.premult }] },
      primitive: { topology: 'triangle-list' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' },
    });
    if (p) this.pDraw = p;
    return !!p;
  }

  /**
   * Spawn a burst.
   * { position, count=16, radius=0, box=[x,y,z], velocity=[0,1,0], speed=1 (random), radial=0,
   *   life=2, lifeJitter=0.3, size=0.1, sizeEnd, color=[1,1,1], colorEnd, alpha=1, alphaEnd=0, intensity=1,
   *   drag=0.5, gravity=0, wind=0, turbulence=0, additive=true|0..1, shape='glow'|'smoke'|'spark'|'flake'|'streak'|'leaf'|'ring', stretch=0, fadeIn=0.1 }
   */
  emit(o) {
    const count = Math.min(o.count ?? 16, 16384) | 0;
    if (count <= 0 || this.nb >= MAX_BURSTS || !this.enabled) return;
    const i = this.nb++, f = this.bf, u = this.bu, b = i * 36;
    const p = o.position || [0, 0, 0], v = o.velocity || [0, 0, 0], bx = o.box || [0, 0, 0];
    const I = o.intensity ?? 1, c0 = toLinear(o.color ?? [1, 1, 1]), c1 = o.colorEnd !== undefined ? toLinear(o.colorEnd) : c0;
    const I1 = o.intensityEnd ?? I, a0 = o.alpha ?? 1, a1 = o.alphaEnd ?? a0;
    const size = o.size ?? 0.1, life = o.life ?? 2;
    const add = o.additive === undefined ? 1 : +o.additive;
    f[b] = p[0]; f[b + 1] = p[1]; f[b + 2] = p[2]; f[b + 3] = o.radius ?? 0;
    f[b + 4] = v[0]; f[b + 5] = v[1]; f[b + 6] = v[2]; f[b + 7] = o.speed ?? 0.5;
    f[b + 8] = bx[0]; f[b + 9] = bx[1]; f[b + 10] = bx[2]; f[b + 11] = o.lifeJitter ?? 0.3;
    f[b + 12] = c0[0] * I; f[b + 13] = c0[1] * I; f[b + 14] = c0[2] * I; f[b + 15] = a0;
    f[b + 16] = c1[0] * I1; f[b + 17] = c1[1] * I1; f[b + 18] = c1[2] * I1; f[b + 19] = a1;
    f[b + 20] = size; f[b + 21] = o.sizeEnd ?? size; f[b + 22] = o.drag ?? 0.5; f[b + 23] = o.gravity ?? 0;
    f[b + 24] = o.wind ?? 0; f[b + 25] = o.turbulence ?? 0; f[b + 26] = add; f[b + 27] = SHAPES[o.shape] ?? (typeof o.shape === 'number' ? o.shape : 0);
    f[b + 28] = life; f[b + 29] = o.stretch ?? (o.shape === 'streak' ? 0.05 : 0); f[b + 30] = o.fadeIn ?? 0.1; f[b + 31] = o.radial ?? 0;
    u[b + 32] = this.head; u[b + 33] = count; u[b + 34] = this.seed++ ; u[b + 35] = this.nspawn;
    this.head = (this.head + count) % this.capacity;
    this.high = Math.min(this.capacity, this.high + count);
    this.nspawn += count;
    const exp = this.time + life;
    const last = this.alive[this.alive.length - 1];
    if (last && Math.abs(last[0] - exp) < 0.25) last[1] += count; else this.alive.push([exp, count]);
  }

  /** Persistent emitter: same fields as emit plus { rate (per second), enabled, maxDistance, duration, follow: ()=>[x,y,z] }. */
  createEmitter(o) {
    const e = { rate: 10, enabled: true, maxDistance: 400, duration: Infinity, ...o, acc: Math.random(), age: 0, owner: this.gpu.owner };
    e.remove = e.stop = () => this.emitters.delete(e);
    e.burst = (n) => this.emit({ ...e, count: n });
    this.emitters.add(e);
    return e;
  }
  /** Ready-made chimney plume using the shared smoke look. { position, scale=1, strength=1, color, ...emitter fields } */
  createPlume(o = {}) {
    const s = o.scale ?? 1, k = o.strength ?? 1;
    return this.createEmitter({ rate: 6, radius: 0.15 * s, velocity: [0, 3 * Math.sqrt(s), 0], speed: 0.25 * s, life: 12, lifeJitter: 0.25,
      size: 0.4 * s, sizeEnd: 3.6 * s, color: [0.66, 0.66, 0.68], alpha: 0.6 * k, alphaEnd: 0.1 * k, additive: false, shape: 'smoke',
      drag: 0.2, gravity: -0.6, wind: 0.25, turbulence: 0.5, fadeIn: 0.06, maxDistance: 1500, ...o });
  }
  removeByOwner(owner) { for (const e of [...this.emitters]) if (e.owner === owner) this.emitters.delete(e); }
  clear() { this._clear = true; this.alive = []; this.liveCount = 0; }

  update(dt, camPos) {
    this.time += dt;
    if (dt > 0) for (const e of this.emitters) {
      e.age += dt;
      if (e.age > e.duration) { this.emitters.delete(e); continue; }
      if (!e.enabled || e.rate <= 0) continue;
      if (e.follow) e.position = e.follow();
      const p = e.position;
      if (Math.hypot(p[0] - camPos[0], p[1] - camPos[1], p[2] - camPos[2]) > e.maxDistance) continue;
      e.acc += e.rate * dt;
      const n = Math.floor(e.acc);
      if (n > 0) { e.acc -= n; e.count = n; this.emit(e); }
    }
    if (this.alive.length) {
      let n = 0; this.alive = this.alive.filter((a) => { if (a[0] < this.time) return false; n += a[1]; return true; });
      this.liveCount = Math.min(n, this.capacity);
    } else this.liveCount = 0;
  }

  simulate(enc, view, dt) {
    if (this._clear) { enc.clearBuffer(this.buf); this._clear = false; this.high = this.nspawn; this.head = this.nspawn % this.capacity; for (let i = 0; i < this.nb; i++) this.bu[i * 36 + 32] = this.bu[i * 36 + 35] % this.capacity; }
    if (!this.high || !this.pSim) return;
    if (!this.nb && dt <= 0) return;
    this.gpu.write(this.infoU, new Uint32Array([this.nb, this.capacity, this.nspawn, this.high]));
    if (this.nb) this.gpu.device.queue.writeBuffer(this.burstBuf, 0, this.burstData, 0, this.nb * 144);
    const pass = this.gpu.beginComputePass(enc, 'particles.sim');
    pass.setBindGroup(0, view.globalBG); pass.setBindGroup(1, this.simBG);
    if (this.nb) { pass.setPipeline(this.pSpawn); pass.dispatchWorkgroups(Math.ceil(this.nspawn / 64)); }
    if (dt > 0) { pass.setPipeline(this.pSim); pass.dispatchWorkgroups(Math.ceil(this.high / 64)); }
    pass.end();
    this.nb = 0; this.nspawn = 0;
  }
  draw(pass, view) {
    if (!this.high || !this.pDraw || !this.enabled) return;
    if (view._pVer !== view.version) { view._pBG = this.gpu.bindGroup(this.drawL, [this.buf, this.endBuf, view.depthCopyView]); view._pVer = view.version; }
    pass.setPipeline(this.pDraw); pass.setBindGroup(1, view._pBG);
    pass.draw(6, this.high);
    this.gpu.countDraw(this.liveCount * 2);
  }
}
