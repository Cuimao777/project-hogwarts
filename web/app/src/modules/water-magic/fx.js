// Immediate-mode effects renderer plus retained swarms, CPU particles and dynamic lights.
import { LAYOUT, COMMON, STRAND, SPRITE, VOLUME, DISTORT, SHELL } from './fxshaders.js';
import { R, rand, v3, clamp, saturate, smoothstep, toLinear, basis, TAU, randDir } from './util.js';

export const ST = { FIL: 0, WISP: 1, FIRE: 2, WIND: 3, RUNE: 4, BOLT: 5, SMOKE: 6, DASH: 7, SOFT: 8 };
export const SP = { MOTE: 0, GLINT: 1, STREAK: 2, SMOKE: 3, LEAF: 4, RING: 5, FLAME: 6, GLOW: 7, PAPER: 8, DROP: 9, FLAKE: 10, SHARD: 11, MIX: 12 };
export const SW = { BURST: 0, SWARM: 1, VORTEX: 2, GATHER: 3, FLOW: 4, DRIFT: 5, EMBER: 6, RING: 7, ORBIT: 8, DRIP: 9 };
export const VO = { GLOW: 0, BEAM: 1, MIST: 2, RING: 3, SIGIL: 4, SCORCH: 5, CAUSTIC: 6, FIRE: 7 };
export const DI = { HAZE: 0, SHOCK: 1, LENS: 2, SHIMMER: 3 };
const ONESHOT = new Set([0, 3, 7]);
const UP = [0, 1, 0], ZERO = [0, 0, 0];

export class FX {
  constructor(ctx) {
    this.ctx = ctx;
    this.data = new Float32Array(LAYOUT.total * 4);
    this.u = new Float32Array(16);
    this.n = { strand: 0, sprite: 0, swarm: 0, volume: 0, distort: 0, shell: 0 };
    this.swarmTotal = 0; this.tubes = false;
    this.swarms = []; this.parts = []; this.lights = []; this.frameLights = [];
    this.extra = []; // custom draw hooks (pass, c) => void
    this.time = 0; this.gain = 1; this.lightGain = 1; this.day = 0; this.intensity = 1; this.lightScale = 1; this.density = 1;
    this.dirty = true; this.maxParts = 5000; this.seedN = 1;
    this.camPos = [0, 0, 0];
  }

  async init() {
    const { gpu, renderer: r, device } = this.ctx;
    this.ubo = gpu.createBuffer({ label: 'magic.u', size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.sbo = gpu.createBuffer({ label: 'magic.data', size: this.data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    this.bgl = device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: VF, buffer: { type: 'uniform' } }, { binding: 1, visibility: VF, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: VF, texture: { sampleType: 'depth' } }, { binding: 3, visibility: VF, texture: {} }] });
    this.layout = r.createPipelineLayout(this.bgl);
    this.gen = -1; this.pipes = {};
    // spells are not needed for the opening shot: in live play their pipelines compile after the first frame
    if (this.ctx.defer && !this.ctx.isCapture) { this.gen = r.generation; this._rebuilding = true; this.ready = this.ctx.defer(() => this.build().finally(() => (this._rebuilding = false))); }
    else await (this.ready = this.build());
    r.addPass({ name: 'magic.fx', stage: 'afterTransparent', order: 50, views: ['main', 'reflection'], execute: (c) => {
      if (c.view.kind === 'main') { this._late = this._underwater(); if (this._late) return; }
      this.render(c);
    } });
    // Under water the lake composites its fog over everything drawn so far, using the depth behind each pixel.
    // Draw after that composite and apply the water's extinction per effect instead.
    r.addPass({ name: 'magic.fx.under', stage: 'afterTransparent', order: 920, views: 'main', execute: (c) => { if (this._late) this.render(c); } });
    this.ctx.lights.addProvider((w) => this.writeLights(w));
  }

  async build() {
    const { gpu, renderer: r, formats, BLEND } = this.ctx;
    this.gen = r.generation;
    const lib = r.libraryWGSL() + COMMON;
    const mk = async (label, code, entries) => {
      const { module, ok } = gpu.shader(lib + code, 'magic.' + label, this.ctx.id);
      if (!(await ok)) return {};
      const out = {};
      await Promise.all(entries.map(async ([name, vs, fs, depth, cull]) => {
        out[name] = await gpu.renderPipeline({ label: 'magic.' + name, layout: this.layout, vertex: { module, entryPoint: vs },
          fragment: { module, entryPoint: fs, targets: [{ format: formats.hdr, blend: BLEND.premult }] },
          primitive: { topology: 'triangle-list', cullMode: cull || 'none' },
          depthStencil: { format: formats.depth, depthWriteEnabled: false, depthCompare: depth ? 'greater' : 'always' } }, this.ctx.id);
      }));
      return out;
    };
    const res = await Promise.all([
      mk('strand', STRAND, [['strand', 'vsStrand', 'fsStrand', true], ['tube', 'vsTube', 'fsStrand', true, 'back']]),
      mk('sprite', SPRITE, [['sprite', 'vsSprite', 'fsSprite', true], ['swarm', 'vsSwarm', 'fsSprite', true]]),
      mk('volume', VOLUME, [['volume', 'vsVol', 'fsVol', false]]),
      mk('distort', DISTORT, [['distort', 'vsDist', 'fsDist', false]]),
      mk('shell', SHELL, [['shell', 'vsShell', 'fsShell', true]]),
    ]);
    this.pipes = Object.assign({}, ...res);
  }

  // ------------------------------------------------------------ frame building
  begin() {
    for (const k in this.n) this.n[k] = 0;
    this.swarmTotal = 0; this.tubes = false; this.frameLights.length = 0;
    this.camPos = this.ctx.camera.position;
  }

  /** Begin a strand. Returns false if full. Then call pt() repeatedly and end(). */
  strand(style = 0, seed = 0, tube = false) {
    this._st = style; this._seed = seed; this._s0 = this.n.strand; this._arc = 0; this._tube = tube ? 4 : 0;
    if (tube) this.tubes = true;
    return this.n.strand < LAYOUT.strand.n - 2;
  }
  pt(x, y, z, w, c, a, ex = 0) {
    const i = this.n.strand; if (i >= LAYOUT.strand.n || !(a === a) || !(w === w) || !isFinite(x + y + z)) return;
    const d = this.data, o = (LAYOUT.strand.o + i * 3) * 4;
    let fl = this._tube;
    if (i > this._s0) { const p = o - 12; const dx = x - d[p], dy = y - d[p + 1], dz = z - d[p + 2]; this._arc += Math.sqrt(dx * dx + dy * dy + dz * dz); d[p + 9] += 32; fl |= 1; }
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = w;
    d[o + 4] = c[0]; d[o + 5] = c[1]; d[o + 6] = c[2]; d[o + 7] = a;
    d[o + 8] = this._arc; d[o + 9] = this._st + 16 * fl; d[o + 10] = this._seed; d[o + 11] = ex;
    this.n.strand++;
  }
  ptv(p, w, c, a, ex = 0) { this.pt(p[0], p[1], p[2], w, c, a, ex); }
  /** Convenience: sample fn(u, out) -> fills out {p:[x,y,z], w, a, c?} over n segments. */
  curve(n, style, seed, color, fn, tube = false) {
    if (this.n.strand + n + 1 >= LAYOUT.strand.n) return;
    this.strand(style, seed, tube);
    const o = this._o ||= { p: [0, 0, 0], w: 0.01, a: 1, c: color };
    o.p = this._cp ||= [0, 0, 0];
    for (let i = 0; i <= n; i++) { o.c = color; fn(i / n, o, i); this.pt(o.p[0], o.p[1], o.p[2], o.w, o.c, o.a); }
  }
  /** Circle / arc in the plane perpendicular to nrm. */
  ring(c, nrm, r, w, color, a, { style = 0, seg = 48, from = 0, to = TAU, seed = 0, wobble = 0, taper = false } = {}) {
    const [T, B] = basis(nrm);
    this.curve(seg, style, seed, color, (u, o) => {
      const an = from + (to - from) * u, rr = r * (1 + wobble * Math.sin(an * 5 + seed * 10 + this.time));
      const cs = Math.cos(an) * rr, sn = Math.sin(an) * rr;
      o.p[0] = c[0] + T[0] * cs + B[0] * sn; o.p[1] = c[1] + T[1] * cs + B[1] * sn; o.p[2] = c[2] + T[2] * cs + B[2] * sn;
      const k = taper ? Math.sin(u * Math.PI) : 1; o.w = w * (0.3 + 0.7 * k); o.a = a * k;
    });
  }

  sprite(kind, p, size, c, a, axis = ZERO, seed = 0.5, life = 0, ex = 0) {
    if (this.n.sprite >= LAYOUT.sprite.n || a <= 0.001 || size <= 0) return;
    const d = this.data, o = (LAYOUT.sprite.o + this.n.sprite++ * 4) * 4;
    d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = size;
    d[o + 4] = c[0]; d[o + 5] = c[1]; d[o + 6] = c[2]; d[o + 7] = a;
    d[o + 8] = axis[0]; d[o + 9] = axis[1]; d[o + 10] = axis[2]; d[o + 11] = kind;
    d[o + 12] = seed; d[o + 13] = life; d[o + 14] = ex; d[o + 15] = 0;
  }
  glow(p, size, c, a) { this.sprite(SP.GLOW, p, size, c, a); }
  mote(p, size, c, a) { this.sprite(SP.MOTE, p, size, c, a); }
  glint(p, size, c, a, seed = 0.5) { this.sprite(SP.GLINT, p, size, c, a, ZERO, seed); }

  _v4(o, x, y, z, w) { const d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = w; }
  volume(kind, p, r, c, a, axis = UP, P = null, P2 = null, X = null) {
    if (this.n.volume >= LAYOUT.volume.n || (a <= 0.0005 && !(X && X[0] > 0) && kind !== VO.SCORCH)) return;
    const o = (LAYOUT.volume.o + this.n.volume++ * 6) * 4, d = this.data;
    this._v4(o, p[0], p[1], p[2], r); this._v4(o + 4, c[0], c[1], c[2], a); this._v4(o + 8, axis[0], axis[1], axis[2], kind);
    for (let k = 0; k < 4; k++) { d[o + 12 + k] = P ? P[k] || 0 : 0; d[o + 16 + k] = P2 ? P2[k] || 0 : 0; d[o + 20 + k] = X ? X[k] || 0 : 0; }
  }
  /** Volumetric in-scatter halo around a point. */
  halo(p, r, c, a, core = r * 0.08) { this.volume(VO.GLOW, p, r, c, a, UP, [core]); }
  beam(p, q, r, c, a, core = r * 0.1, taper = 1) { this.volume(VO.BEAM, p, r, c, a, q, [core, taper]); }

  distort(kind, p, r, strength, prog = 0, seed = 0, sy = 1) {
    if (this.n.distort >= LAYOUT.distort.n || strength <= 0.001) return;
    const o = (LAYOUT.distort.o + this.n.distort++ * 4) * 4;
    this._v4(o, p[0], p[1], p[2], r); this._v4(o + 4, kind, strength, prog, seed); this._v4(o + 8, 0, 0, 0, sy); this._v4(o + 12, 0, 0, 0, 0);
  }
  shell(kind, p, r, c, a, { open = 1, seed = 0, rain = 0, ys = 1, arc = Math.PI, age = 0, ribs = 8, x = [0, 0, 0, 0] } = {}) {
    if (this.n.shell >= LAYOUT.shell.n || a <= 0.001) return;
    const o = (LAYOUT.shell.o + this.n.shell++ * 5) * 4;
    this._v4(o, p[0], p[1], p[2], r); this._v4(o + 4, c[0], c[1], c[2], a); this._v4(o + 8, open, kind, seed, rain);
    this._v4(o + 12, ys, arc, age, ribs); this._v4(o + 16, x[0], x[1], x[2], x[3]);
  }

  // ------------------------------------------------------------ lights
  /** Immediate light for this frame. */
  light(p, c, I, r = 8, size = 0.15) {
    if (I <= 0.01 || this.frameLights.length > 400) return;
    this.frameLights.push(p[0], p[1], p[2], r, c[0] * I, c[1] * I, c[2] * I, Math.max(size, Math.sqrt(I) * 0.16));
  }
  /** Retained light with envelope. */
  spawnLight({ position, color = [1, 0.8, 0.55], intensity = 10, radius = 10, life = 1, attack = 0.05, fade, flicker = 0, size = 0.2, follow, raw = false } = {}) {
    const L = { position: position ? [position[0], position[1], position[2]] : [0, 0, 0], color: toLinear(color), intensity, radius, life: life ?? Infinity, attack, fade: fade ?? Math.min(life || 1, Math.max(0.2, (life || 1) * 0.6)), flicker, size, follow, raw, age: 0, seed: R() * 100, level: 0 };
    if (!isFinite(L.life) && fade === undefined) L.fade = 0.5;
    L.remove = L.stop = (f) => { if (f === 0) { L.dead = true; return; } L.fade = f ?? L.fade; L.life = Math.min(L.life, L.age + L.fade); };
    L.kill = () => { L.dead = true; };
    if (this.lights.length > 256) this.lights.shift();
    this.lights.push(L); this.dirty = true;
    return L;
  }
  _env(L) {
    let e = L.attack > 0 ? smoothstep(0, L.attack, L.age) : 1;
    if (isFinite(L.life)) { const rem = saturate((L.life - L.age) / Math.max(L.fade, 1e-3)); e *= rem * rem; }
    return e;
  }
  writeLights(w) {
    const k = this.lightScale * this.lightGain;
    const f = this.frameLights;
    for (let i = 0; i < f.length; i += 8) w.push(f[i], f[i + 1], f[i + 2], f[i + 3], f[i + 4] * k, f[i + 5] * k, f[i + 6] * k, f[i + 7], 1);
    for (const L of this.lights) {
      if (L.dead) continue;
      let e = this._env(L);
      if (L.flicker) e *= 1 + L.flicker * (Math.sin(this.time * 13 + L.seed) * 0.5 + Math.sin(this.time * 29 + L.seed * 2) * 0.3);
      L.level = e;
      const I = L.intensity * e * k; if (I <= 0.005) continue;
      const kk = L.raw ? 1 / Math.max(k, 1e-4) : 1; w.push(L.position[0], L.position[1], L.position[2], L.radius, L.color[0] * I * kk, L.color[1] * I * kk, L.color[2] * I * kk, L.raw ? L.size : Math.max(L.size, Math.sqrt(L.intensity) * 0.16), 1);
    }
  }

  // ------------------------------------------------------------ swarms
  /**
   * swarm({mode, pos, axis, count, kind, color, color2, intensity, size, p:[..], target, aux, gravity, drag, speed, floor,
   *        life (per particle), duration, stagger, stretch, fadeIn, fadeOut, mix, delay})
   */
  swarm(o) {
    const mode = o.mode ?? 0, life = o.life ?? 1.5, stagger = o.stagger ?? 0;
    const one = ONESHOT.has(mode);
    const s = { mode, pos: (o.pos || ZERO).slice(), axis: o.axis || (mode === 7 || mode === 8 ? UP : ZERO), target: o.target || ZERO, aux: o.aux || ZERO,
      count: Math.max(1, Math.round((o.count ?? 100) * this.density)), kind: o.kind ?? SP.MOTE, color: o.color || [1, 1, 1], color2: o.color2 || o.color || [1, 1, 1],
      intensity: o.intensity ?? 2, size: o.size ?? 0.03, p: o.p || [0, 0, 0, 0], gravity: o.gravity ?? 0, drag: o.drag ?? 1.5, speed: o.speed ?? 2,
      floor: o.floor ?? -1e5, life, stagger, stretch: o.stretch ?? 0.05, mix: o.mix ? 1 : 0, age: -(o.delay || 0),
      duration: o.duration ?? (one ? life * 1.5 + stagger : 5), fadeIn: o.fadeIn ?? (one ? 0 : 0.4), fadeOut: o.fadeOut ?? (one ? 0 : 1), alpha: 1,
      seed: (this.seedN = (this.seedN * 16807) % 100003) % 9973, follow: o.follow, one };
    s.stop = (f = 0.6) => { if (s.duration > s.age + f) { s.duration = Math.max(0, s.age) + f; s.fadeOut = f; } };
    s.kill = () => { s.dead = true; };
    if (this.swarms.length >= LAYOUT.swarm.n) { const i = this.swarms.findIndex((q) => q.one || q.cheap); this.swarms.splice(i >= 0 ? i : 0, 1); }
    s.cheap = !!o.cheap;
    this.swarms.push(s); this.dirty = true;
    return s;
  }
  _writeSwarms() {
    let total = 0; const d = this.data;
    for (const s of this.swarms) {
      if (s.age < 0 || s.dead) continue;
      let f = s.alpha;
      if (s.fadeIn > 0) f *= smoothstep(0, s.fadeIn, s.age);
      if (s.fadeOut > 0) f *= 1 - smoothstep(s.duration - s.fadeOut, s.duration, s.age);
      if (f <= 0.002) continue;
      if (this.n.swarm >= LAYOUT.swarm.n || total + s.count > 200000) break;
      const o = (LAYOUT.swarm.o + this.n.swarm++ * 10) * 4;
      this._v4(o, s.pos[0], s.pos[1], s.pos[2], s.age);
      this._v4(o + 4, s.axis[0], s.axis[1], s.axis[2], s.duration);
      this._v4(o + 8, s.color[0], s.color[1], s.color[2], s.intensity);
      this._v4(o + 12, s.color2[0], s.color2[1], s.color2[2], s.size);
      this._v4(o + 16, s.p[0] || 0, s.p[1] || 0, s.p[2] || 0, s.p[3] || 0);
      this._v4(o + 20, s.target[0], s.target[1], s.target[2], s.seed);
      this._v4(o + 24, s.mode, s.count, total, s.kind);
      this._v4(o + 28, s.gravity, s.drag, s.speed, s.floor);
      this._v4(o + 32, s.aux[0] || 0, s.aux[1] || 0, s.aux[2] || 0, s.mix);
      this._v4(o + 36, f, s.stretch, s.stagger, s.life);
      total += s.count;
    }
    this.swarmTotal = total;
  }

  // ------------------------------------------------------------ CPU particles
  /** emit({p, v, life, size, size1, c, c1, a, kind, drag, grav, floor, bounce, turb, stretch, attract}) */
  emit(o) {
    if (this.parts.length >= this.maxParts) return null;
    const q = { x: o.p[0], y: o.p[1], z: o.p[2], vx: o.v ? o.v[0] : 0, vy: o.v ? o.v[1] : 0, vz: o.v ? o.v[2] : 0, t: -(o.delay || 0), life: o.life ?? 1,
      s0: o.size ?? 0.03, s1: o.size1 ?? o.size ?? 0.03, c0: o.c || [1, 1, 1], c1: o.c1 || o.c || [1, 1, 1], a: o.a ?? 1, kind: o.kind ?? 0,
      drag: o.drag ?? 1, g: o.grav ?? 0, floor: o.floor ?? -1e9, bounce: o.bounce ?? 0.35, turb: o.turb ?? 0, stretch: o.stretch ?? 0.04, seed: R(),
      att: o.att || null, k: o.k ?? 4, fin: o.fadeIn ?? 0.08, tw: o.twinkle || 0, wind: o.wind || 0 };
    this.parts.push(q); return q;
  }
  burst(p, n, o = {}) {
    n = Math.round(n * this.density);
    for (let i = 0; i < n; i++) {
      let d = randDir();
      if (o.dir) d = v3.norm(v3.lerp(d, o.dir, o.cone ?? 0.5));
      const sp = (o.speed ?? 2) * rand(0.3, 1.2), r = (o.radius ?? 0) * Math.cbrt(R());
      const v = [d[0] * sp + (o.v ? o.v[0] : 0), d[1] * sp + (o.v ? o.v[1] : 0), d[2] * sp + (o.v ? o.v[2] : 0)];
      this.emit({ ...o, p: [p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], v, life: (o.life ?? 1) * rand(0.5, 1.3), size: (o.size ?? 0.03) * rand(0.6, 1.4), size1: o.size1, delay: (o.delay || 0) + (o.stagger ? R() * o.stagger : 0), c: o.cs ? o.cs[i % o.cs.length] : o.c });
    }
  }
  _stepParts(dt) {
    const P = this.parts, W = this.ctx.world.wind; let n = 0;
    const wx = W.dir[0] * W.strength * 6, wz = W.dir[1] * W.strength * 6;
    for (let i = 0; i < P.length; i++) {
      const q = P[i]; q.t += dt;
      if (q.t >= q.life) continue;
      P[n++] = q;
      if (q.t < 0) continue;
      q.vy -= q.g * dt;
      if (q.turb) { const s = q.seed * 50, t = this.time * 1.3; q.vx += Math.sin(q.y * 2.1 + t + s) * q.turb * dt; q.vy += Math.sin(q.z * 2.3 + t * 1.1 + s * 1.7) * q.turb * dt * 0.6; q.vz += Math.sin(q.x * 1.9 + t * 0.9 + s * 2.3) * q.turb * dt; }
      if (q.att) { const A = q.att; q.vx += (A[0] - q.x) * q.k * dt; q.vy += (A[1] - q.y) * q.k * dt; q.vz += (A[2] - q.z) * q.k * dt; }
      if (q.wind) { const k = Math.min(1, q.wind * dt); q.vx += (wx - q.vx) * k; q.vz += (wz - q.vz) * k; }
      const dr = Math.exp(-q.drag * dt); q.vx *= dr; q.vy *= dr; q.vz *= dr;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < q.floor) { q.y = q.floor; if (q.vy < 0) { q.vy = -q.vy * q.bounce; q.vx *= 0.7; q.vz *= 0.7; } }
    }
    P.length = n;
  }
  _drawParts() {
    const p = [0, 0, 0], c = [0, 0, 0], ax = [0, 0, 0];
    for (const q of this.parts) {
      if (q.t < 0) continue;
      const u = q.t / q.life;
      let a = q.a * Math.min(1, u / q.fin) * (1 - smoothstep(0.5, 1, u));
      if (q.tw) a *= 1 - q.tw * (0.5 + 0.5 * Math.sin(q.t * 14 + q.seed * 90));
      for (let k = 0; k < 3; k++) c[k] = q.c0[k] + (q.c1[k] - q.c0[k]) * u;
      p[0] = q.x; p[1] = q.y; p[2] = q.z;
      if (q.kind === SP.STREAK || q.kind === SP.DROP) { ax[0] = q.vx * q.stretch; ax[1] = q.vy * q.stretch; ax[2] = q.vz * q.stretch; }
      else if (q.kind === SP.LEAF || q.kind === SP.PAPER || q.kind === SP.SHARD) { const t = q.t * (2 + q.seed * 4) + q.seed * 40; if (q.y <= q.floor + 0.005) { ax[0] = 0.05; ax[1] = 1; ax[2] = 0; } else { ax[0] = Math.sin(t); ax[1] = Math.cos(t * 0.7); ax[2] = Math.sin(t * 1.3 + 1); } }
      else if (q.kind === SP.FLAME) { ax[0] = q.vx * 0.05; ax[1] = q.s0 * 3; ax[2] = q.vz * 0.05; }
      else if (q.kind === SP.RING) { ax[0] = 0; ax[1] = 1; ax[2] = 0; }
      else ax[0] = ax[1] = ax[2] = 0;
      this.sprite(q.kind, p, q.s0 + (q.s1 - q.s0) * u, c, a, ax, q.seed, u, q.kind === SP.FLAME ? 1 : 0);
    }
  }

  update(dt) {
    this.time += dt;
    for (const s of this.swarms) { s.age += dt; if (s.follow) { const p = s.follow(); if (p) { s.pos[0] = p[0]; s.pos[1] = p[1]; s.pos[2] = p[2]; } } }
    if (this.swarms.some((s) => s.dead || s.age > s.duration)) this.swarms = this.swarms.filter((s) => !s.dead && s.age <= s.duration);
    for (const L of this.lights) { L.age += dt; L.level = this._env(L); if (L.follow) { const p = typeof L.follow === 'function' ? L.follow() : L.follow; if (p) L.position = [p[0], p[1], p[2]]; } }
    if (this.lights.some((L) => L.dead || L.age > L.life)) this.lights = this.lights.filter((L) => !L.dead && L.age <= L.life);
    this._stepParts(dt);
  }
  end() {
    this._drawParts(); this._writeSwarms();
    const g = this.ctx.gpu;
    for (const k in this.n) { const L = LAYOUT[k], n = this.n[k]; if (n) g.device.queue.writeBuffer(this.sbo, L.o * 16, this.data.buffer, L.o * 16, n * L.s * 16); }
    this.dirty = false;
  }
  clear() { this.swarms = []; this.parts = []; this.lights = []; this.dirty = true; }
  get count() { return this.swarmTotal + this.parts.length + this.n.sprite * 0 + Math.max(0, this.n.sprite - this.parts.length); }

  computeGain() {
    const W = this.ctx.world, ex = clamp(W.env.exposure || 1, 0.05, 40);
    // Author in exposed units; compensate most of the exposure so effects read day and night.
    const day = W.daylight * (1 - W.interior) * (1 - 0.5 * W.weather.overcast);
    // mgU.c.y: authored -> exposed scale, used for highlight shaping
    this.exposed = (0.62 + day * 1.1) * this.intensity * (1 + 0.3 * this.ctx.world.interior);
    this.gain = (Math.pow(1 / ex, 0.92) * (0.62 + day * 1.1)) * this.intensity;
    // Lights stay closer to physical units, with mild compensation.
    this.lightGain = 0.6 * clamp(Math.pow(2.2 / ex, 0.6), 0.4, 3);
    this.day = day;
    // Follow the camera's adaptation part of the way, so effects keep their weight in dim and bright rooms alike.
    const corr = this.meter ? this.meter.corr * saturate(W.interior || 0) : 0;
    this.gain *= Math.pow(2, -corr * 0.5); this.exposed *= Math.pow(2, corr * 0.5);
    const avg = this.meter ? Math.pow(2, this.meter.avg) : 0.1 / ex;
    this.fill = clamp(avg, 0.02 / ex, 0.6 / ex) * 3.2 * (W.interior || 0);
  }
  /** True while the lake's underwater composite runs over the main view. */
  _underwater() {
    const w = this.ctx.services.get('water');
    if (!w || w.fallback || this.ctx.camera.position[1] > (w.level ?? 0) + 4) return false;
    const mode = w.state?.cameraMode;
    if (mode !== 'under' && mode !== 'waterline') return false;
    if (w.settings?.earlyComp) return false;
    return this.ctx.renderer.passes.some((p) => p.name === 'water.under' && p.enabled && p.order < 920);
  }
  /** Follow the renderer's exposure meter. */
  pollMeter(every = 8) {
    const frame = (this._mf = (this._mf || 0) + 1);
    if (this._metering || (this._meterF !== undefined && frame - this._meterF < every) || !(this.ctx.world.interior > 0)) return;
    const atmo = this.ctx.services.get('atmosphere');
    if (typeof atmo?.getExposure === 'function') {
      this._meterF = frame;
      let m = null; try { m = atmo.getExposure(); } catch {}
      if (m?.valid && isFinite(m.correction) && isFinite(m.log2Luminance)) this.meter = { corr: clamp(m.correction, -2, 2), avg: m.log2Luminance };
      return;
    }
    const post = atmo?._debug?.post; if (typeof post?.readExposure !== 'function') return;
    this._meterF = frame; this._metering = true;
    Promise.resolve().then(() => post.readExposure()).then((a) => {
      if (a && a[2] > 0.5 && isFinite(a[1]) && isFinite(a[3])) this.meter = { corr: clamp(a[1], -2, 2), avg: a[3] };
    }).catch(() => {}).finally(() => { this._metering = false; });
  }

  _bg(view) {
    if (view._mgVer !== view.version) { view._mgBG = this.ctx.gpu.bindGroup(this.bgl, [this.ubo, this.sbo, view.depthCopyView, view.colorCopyView]); view._mgVer = view.version; }
    return view._mgBG;
  }

  render(c) {
    const r = this.ctx.renderer, n = this.n;
    if (r.debugMode && c.view.kind === 'main') return;
    const any = n.strand || n.sprite || n.swarm || n.volume || n.distort || n.shell || this.extra.some((e) => e.active());
    if (!any) { if (c.view.kind === 'main') this.pollMeter(20); return; }
    if (this.gen !== r.generation && !this._rebuilding) { this._rebuilding = true; this.build().finally(() => (this._rebuilding = false)); for (const e of this.extra) e.rebuild?.(); }
    const main = c.view.kind === 'main';
    if (main || this._uf !== c.frame) {
      if (main) this.pollMeter(6);
      this.computeGain(); this._uf = c.frame;
      const u = this.u;
      u[0] = this.gain; u[1] = this.time; u[2] = 0.12 + 0.45 * this.day; u[3] = this.day;
      u[4] = n.swarm; u[5] = n.strand; u[6] = this.ctx.world.interior; u[7] = 0;
      u[8] = this.forceFog ? 1 : 0; u[9] = Math.max(0.05, this.exposed);
      // c.z: water extinction per metre while drawing under the surface; c.w: water level
      const ws = this._late ? this.ctx.services.get('water') : null;
      u[10] = ws ? 0.075 / Math.max(0.2, ws.settings?.clarity || 1) : 0; u[11] = ws ? ws.level ?? 0 : 0;
      u[12] = this.fill; u[13] = this.fill * 0.9; u[14] = this.fill * 0.78;
      this.ctx.gpu.write(this.ubo, u);
    }
    const P = this.pipes, g = this.ctx.gpu, bg = this._bg(c.view);
    if (main && n.distort && P.distort) c.copyColor();
    for (const e of this.extra) if (e.pre && e.active()) e.pre(c, bg);
    const pass = c.beginPass(main ? 'magic.fx' : 'magic.fx.refl', { depth: 'read' });
    pass.setBindGroup(0, c.globalBG); pass.setBindGroup(1, bg);
    const draw = (pipe, verts, count) => { if (pipe && count) { pass.setPipeline(pipe); pass.draw(verts, count); g.countDraw((verts / 3) * count); } };
    if (main) draw(P.distort, 6, n.distort);
    draw(P.volume, 6, n.volume);
    for (const e of this.extra) if (e.active()) { e.draw(pass, c, bg); pass.setBindGroup(0, c.globalBG); pass.setBindGroup(1, bg); }
    draw(P.shell, 40 * 14 * 6, n.shell);
    if (this.tubes) draw(P.tube, 48, n.strand);
    draw(P.strand, 6, n.strand);
    draw(P.swarm, 6, this.swarmTotal);
    draw(P.sprite, 6, n.sprite);
    pass.end();
  }
}
