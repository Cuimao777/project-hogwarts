// Engine assembly: owns subsystems, the frame loop, module contexts and stats.
import { GPU } from './gpu.js';
import { Renderer, HDR_FORMAT, DEPTH_FORMAT, NORMAL_FORMAT } from './renderer.js';
import { Camera } from './camera.js';
import { Clock } from './clock.js';
import { WorldState } from './worldState.js';
import { EventBus, ServiceRegistry } from './events.js';
import { Input } from './input.js';
import { ModuleHost } from './modules.js';
import { MeshBuilder, gothicArch, triangulate } from './geometry.js';
import { LAYERS } from './scene.js';
import { BLEND, FULLSCREEN_WGSL } from './gpu.js';
import * as math from './math.js';
import { reportError, getErrors, onError } from './errors.js';
import { createCache, cacheStats, loadVersions, flushCache } from './cache.js';
import { installPrecompiler } from './precompile.js';
import { LazyPipes, openingKey, lazyAllowed } from './lazyPipes.js';

export class Engine {
  static async create(canvas, params) {
    const e = new Engine();
    e.canvas = canvas; e.params = params;
    e.capture = params.has('capture');
    if (!params.has('nocache')) loadVersions();
    e.gpu = await GPU.create(canvas);
    e.gpu.precompile = installPrecompiler(e.gpu, params);
    if (e.gpu.precompile && lazyAllowed(params)) e.gpu.precompile.lazyKey = openingKey(params);
    e.events = new EventBus();
    e.services = new ServiceRegistry();
    e.clock = new Clock();
    e.clock.onFreeze = (frozen) => e.events.emit(frozen ? 'time:freeze' : 'time:resume', { time: e.clock.time });
    e.world = new WorldState(e.events);
    e.camera = new Camera();
    e.input = new Input(canvas);
    e.renderer = new Renderer(e.gpu);
    e.renderer.immediate = e.capture;
    if (params.has('loosecull')) e.renderer.scene.looseCull = true;
    await e.renderer.init();
    e.renderer.lights.onGroupChanged = (g) => e.events.emit('light:group', { id: g.name, index: g.id, intensity: g.target });
    e.modules = new ModuleHost(e);
    e.statProviders = new Map();
    e.controls = new Map(); // debug/sandbox controls registered by modules
    e.viewpoints = new Map();
    e.controllers = new Map();
    e.activeController = null;
    e.uiRoot = document.getElementById('ui') || document.body;
    e.perf = { frames: [], cpu: 0, fps: 0, avgFps: 0, low1: 0, last: performance.now(), hitches: 0, worst: 0 };
    e.boot = { phases: {} };
    e.deferred = [];
    e.fixedSize = params.has('w') ? [+params.get('w'), +(params.get('h') || 1080)] : null;
    e.manual = e.capture;
    e.systems = [];
    e.worldHooks = {};
    e._resize();
    addEventListener('resize', () => e._resize());
    return e;
  }

  _resize() {
    let w, h;
    if (this.fixedSize) [w, h] = this.fixedSize;
    else {
      const dpr = Math.min(devicePixelRatio || 1, 2) * (+this.params.get('scale') || this.renderer.settings.renderScale || 1);
      w = Math.round(innerWidth * dpr); h = Math.round(innerHeight * dpr);
    }
    w = Math.max(16, Math.min(8192, w)); h = Math.max(16, Math.min(8192, h));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.renderer.resize(w, h);
  }
  setResolution(w, h) { this.fixedSize = w ? [w, h] : null; this._resize(); }

  /** Attach world-level services (plan, terrain, collision, nav, interact). */
  attachWorld(w) {
    Object.assign(this, w);
    for (const [k, v] of Object.entries(w)) this.services.provide(k, v, 'engine');
  }

  registerViewpoint(name, vp) { this.viewpoints.set(name, { name, ...vp }); return vp; }
  gotoView(name, { applyEnv = false } = {}) {
    const vp = typeof name === 'string' ? this.viewpoints.get(name) : name;
    if (!vp) return false;
    this.camera.set({ roll: 0, fov: 55, exposure: 0, aperture: 0, ...vp, position: vp.position, target: vp.target });
    if (applyEnv) {
      if (vp.time !== undefined) this.world.setTime(vp.time);
      if (vp.weather) this.world.setWeather(vp.weather, 0);
      if (vp.season !== undefined) this.world.setSeason(vp.season);
    }
    this.events.emit('camera:cut', { view: vp.name });
    return true;
  }

  /** Camera controllers (free fly, walk, broom, cinematic...). ctrl = { update(realDt, camera, input), enter?(), exit?() } */
  registerController(name, ctrl, owner = 'engine') { ctrl.owner = owner; ctrl.name = name; this.controllers.set(name, ctrl); return ctrl; }
  setController(name) {
    const c = name ? this.controllers.get(name) : null;
    if (name && !c) return false;
    this.activeController?.exit?.(this.camera);
    this.activeController = c || null;
    c?.enter?.(this.camera);
    this.events.emit('controller:changed', { name });
    return true;
  }

  createContext(id) {
    const e = this, r = this.renderer;
    const own = (o) => ({ ...o, owner: id });
    const ctx = {
      id, engine: e, params: e.params, isCapture: e.capture,
      gpu: e.gpu, device: e.gpu.device, renderer: r, scene: r.scene, materials: r.materials, lights: r.lights,
      particles: r.particles, post: r.post, debug: r.debug,
      camera: e.camera, clock: e.clock, world: e.world,
      plan: e.plan, terrain: e.terrain, nav: e.nav,
      math, MeshBuilder, gothicArch, triangulate, LAYERS, BLEND,
      formats: { hdr: HDR_FORMAT, depth: DEPTH_FORMAT, normal: NORMAL_FORMAT, output: e.gpu.format },
      FULLSCREEN_WGSL,
      mesh: (cap) => new MeshBuilder(cap),
      collision: e.collision && {
        world: e.collision, layers: e.collisionLayers,
        add: (d) => e.collision.add(own(d)),
        addBox: (c, h, o) => e.collision.addBox(c, h, own(o)),
        addAABB: (a, b, o) => e.collision.addAABB(a, b, own(o)),
        addCylinder: (b, rad, h, o) => e.collision.addCylinder(b, rad, h, own(o)),
        addSphere: (c, rad, o) => e.collision.addSphere(c, rad, own(o)),
        addRamp: (a, b, w, o) => e.collision.addRamp(a, b, w, own(o)),
        addWall: (a, b, y0, y1, t, o) => e.collision.addWall(a, b, y0, y1, t, own(o)),
        remove: (c) => e.collision.remove(c), removeByTag: (t) => e.collision.removeByTag(t),
        move: (c, p, yaw) => e.collision.move(c, p, yaw),
        groundAt: (...a) => e.collision.groundAt(...a), groundHeight: (...a) => e.collision.groundHeight(...a),
        raycast: (...a) => e.collision.raycast(...a), query: (...a) => e.collision.query(...a),
        resolve: (...a) => e.collision.resolve(...a), moveCharacter: (...a) => e.collision.moveCharacter(...a),
        addGroundProvider: (fn) => { e.collision.groundProviders.push(fn); return () => { e.collision.groundProviders = e.collision.groundProviders.filter((f) => f !== fn); }; },
      },
      interact: e.interact && {
        registry: e.interact,
        register: (o) => e.interact.register(own(o)), unregister: (i) => e.interact.unregister(i), get: (i) => e.interact.get(i),
        query: (...a) => e.interact.query(...a), all: (f) => e.interact.all(f), raycast: (...a) => e.interact.raycast(...a),
        act: (...a) => e.interact.act(...a), can: (...a) => e.interact.can(...a),
      },
      events: { on: (t, fn) => e.events.on(t, fn, id), once: (t, fn) => e.events.once(t, fn, id), emit: (t, p) => e.events.emit(t, p) },
      services: { provide: (n, api) => e.services.provide(n, api, id), get: (n) => e.services.get(n), has: (n) => e.services.has(n), use: (n, fn) => e.services.use(n, fn, id) },
      input: {
        raw: e.input, mouse: e.input.mouse, down: (...c) => e.input.down(...c),
        on: (t, fn, pri = 0) => e.input.on(t, fn, pri, id),
        bind: (name, code, fn, desc) => e.input.bind(name, code, fn, desc, id),
        unbind: (n) => e.input.unbind(n), lockPointer: () => e.input.lockPointer(), unlockPointer: () => e.input.unlockPointer(),
        listActions: () => e.input.listActions(),
      },
      /** Persistent cache for generated data: await ctx.cache.get('key', () => make(), {deps}). Invalidated when sources change. */
      cache: createCache(id, !e.params.has('nocache')),
      /** Report progress (0..1) inside this module's init to the loading screen. */
      progress: (f, label) => e.onLoad?.({ phase: 'sub', id, f: Math.max(0, Math.min(1, +f || 0)), label }),
      /** Run non-critical work after the first frame in live play. In capture mode it runs at once and loading waits for it. */
      defer: (fn) => e.defer(id, fn),
      /** Let GPU-only work (texture bakes, pipeline compiles) finish while later modules initialise.
       *  Loading waits for it before the first frame; a rejection disables the module as a failed init would. */
      background: (p) => { const q = Promise.resolve(p).catch((err) => { const m = e.modules.get(id); if (m && m.state !== 'failed') e.modules._fail(m, err, 'init'); else if (!m) reportError(id, err); }); r._track(q); (e.modules.background ||= []).push(q); return q; },
      /** Register a stat shown in the debug panel. fn returns number|string. Standard keys: 'buildings','npcs','animals','particles'. */
      stats: (key, fn) => { e.statProviders.set(key, { fn, owner: id }); },
      /** Register a tweakable control for the debug/sandbox panel. {type:'range'|'toggle'|'button'|'select', label, min, max, step, options, get, set, action} */
      control: (key, def) => { e.controls.set(`${id}.${key}`, { id: `${id}.${key}`, group: id, ...def }); e.events.emit('controls:changed', {}); },
      addViewpoint: (name, vp) => e.registerViewpoint(name, vp),
      gotoView: (n, o) => e.gotoView(n, o),
      registerController: (name, c) => e.registerController(name, c, id),
      setController: (n) => e.setController(n),
      /** Per-frame system run with sim dt (or real dt with {realTime:true}). */
      addSystem: (fn, o = {}) => { const s = { fn, owner: id, ...o }; e.systems.push(s); return () => { e.systems = e.systems.filter((x) => x !== s); }; },
      ui: {
        root: e.uiRoot,
        /** Create a container element owned by this module. */
        panel: (cls = '', css = '') => { const d = document.createElement('div'); d.className = cls; d.dataset.owner = id; d.style.cssText = css; e.uiRoot.appendChild(d); return d; },
      },
      loadText: async (url) => { const r = await fetch(new URL(url, new URL(`../modules/${id}/`, import.meta.url))); if (!r.ok) throw new Error(`load ${url}: ${r.status}`); return r.text(); },
      /** List files in a directory relative to the module (dev server only; returns fallback otherwise). */
      listFiles: async (dir, fallback = []) => { try { const r = await fetch(`/__list?dir=${encodeURIComponent(`src/modules/${id}/${dir}`)}`); return r.ok ? (await r.json()).filter((f) => !f.dir).map((f) => f.name) : fallback; } catch { return fallback; } },
      hasModule: (m) => e.modules.isRunning(m) || e.modules.get(m)?.state === 'loaded',
      error: (err) => reportError(id, err),
      log: (...a) => console.log(`[${id}]`, ...a),
    };
    return ctx;
  }

  defer(owner, fn) {
    const run = async () => {
      const prev = this.gpu.owner; this.gpu.owner = owner;
      try { return await fn(); } catch (err) { reportError(owner, err, 'in deferred work'); } finally { if (this.gpu.owner === owner) this.gpu.owner = prev; }
    };
    if (this.capture || this._booted) { const p = run(); if (this.capture) this.renderer._track(p); return p; }
    return new Promise((res) => this.deferred.push({ owner, run: () => run().then(res) }));
  }
  /** Live play only: let loading wait just for the pipelines the opening view needs (?nolazy disables). */
  deferFarPipelines() {
    if (this.capture || !lazyAllowed(this.params)) return false;
    this.renderer.lazy = this._lazy = new LazyPipes(this.renderer, this.camera, this.params);
    this._lazy.canHold = () => !this.manual;
    return true;
  }
  /** Resolves once pending cache writes have finished. */
  flushCache() { return flushCache(); }
  /**
   * Bring up the first frame when far pipelines are deferred. 'place' applies the opening camera (engine:ready).
   * Resolves when everything visible from there is compiled.
   */
  async bootVisible(place, onFirst) {
    const r = this.renderer, L = this._lazy;
    await L.idle(); // texture bakes and other tracked work
    await place();
    await new Promise((res) => setTimeout(res, 0));
    // let modules react to the opening camera without drawing anything incomplete
    const own = Object.getOwnPropertyDescriptor(r, 'render'); r.render = () => {};
    try { this.frame(0, { render: false }); } finally { if (own) Object.defineProperty(r, 'render', own); else delete r.render; }
    const indoor = this.world.interior > 0.5, pc = this.gpu.precompile;
    if (indoor && pc?.deferred?.length) {
      // opened indoors after all: give held-back content the head start it would have had
      pc.unblock();
      const p = this.services.get('portraits')?.ready;
      if (p?.then) { await Promise.race([p.catch(() => {}), new Promise((res) => setTimeout(res, 8000))]); this.frame(0, { render: false }); }
    }
    try { L.select(this.camera, indoor); } catch (err) { console.warn('[engine] pipeline selection failed:', err); await r.whenIdle(); }
    await L.idle();
    onFirst?.();
    this.camera.cut = true;
    for (let i = 0; i < 4; i++) {
      L.missedNow = 0;
      this.frame(0);
      if (r.lazy) await L.idle(); else await r.whenIdle();
      if (!L.missedNow) break;
      r.shelterDirty = true; this.camera.cut = true;
      try { r.shadowProvider?.invalidate?.(); } catch {}
      r.post.resetExposure?.();
    }
    this.boot.lazy = L.stats;
    L.last = [...this.camera.position];
  }
  /** Start deferred work, one job per frame. */
  async runDeferred() {
    this._booted = true;
    const pc = this.gpu.precompile;
    if (this._lazy && this.renderer.lazy) this._lazy.release();
    if (pc) { this.boot.precompile = pc.stats; pc.settle(); if (pc.bake) pc.saveNow = () => (pc.saved ||= pc.save()); else if (!this.capture) setTimeout(() => pc.save().catch(() => {}), 1500); }
    this.boot.cache = cacheStats;
    while (this.deferred.length) {
      await new Promise((r) => setTimeout(r, 30));
      const j = this.deferred.shift(); if (j) j.run();
    }
  }

  cleanupOwner(id) {
    this.deferred = this.deferred.filter((j) => j.owner !== id);
    this.renderer.removeByOwner(id);
    this.events.removeByOwner(id); this.services.removeByOwner(id); this.input.removeByOwner(id);
    this.collision?.removeByOwner(id); this.interact?.removeByOwner(id);
    this.systems = this.systems.filter((s) => s.owner !== id);
    for (const [k, v] of this.statProviders) if (v.owner === id) this.statProviders.delete(k);
    for (const [k, v] of this.controls) if (v.group === id) this.controls.delete(k);
    for (const el of this.uiRoot.querySelectorAll(`[data-owner="${id}"]`)) el.remove();
  }

  /** Advance simulation by dt without rendering. */
  simulate(dt) {
    this.world.update(dt, this.clock.time);
    this.modules.update(dt, 'update');
    for (const s of this.systems) {
      if (s.realTime || (dt <= 0 && !s.always)) continue;
      this._system(s, dt);
    }
    this.modules.update(dt, 'lateUpdate');
    this.nav?.flush();
    this.collision?.endFrame();
  }

  _system(s, dt) {
    const t0 = performance.now();
    this.gpu.owner = s.owner;
    try { s.fn(dt); } catch (err) { reportError(s.owner, err); this.systems = this.systems.filter((x) => x !== s); }
    this.gpu.owner = 'engine';
    const m = s._m || (s._m = this.modules.get(s.owner));
    if (m) m.cpuMs += (performance.now() - t0) * 0.1;
  }

  frame(realDt, { render = true } = {}) {
    const t0 = performance.now();
    const dt = this.clock.tick(realDt);
    for (const s of this.systems) if (s.realTime) this._system(s, this.clock.realDt);
    if (this.activeController && !this.manual) {
      try { this.activeController.update(this.clock.realDt, this.camera, this.input); }
      catch (err) { reportError(this.activeController.owner, err, 'controller disabled'); this.activeController = null; }
    }
    this.simulate(dt);
    this.worldHooks.preRender?.(this);
    // render() updates the camera itself
    if (render) this.renderer.render(this.camera, this.world, this.clock);
    else this.camera.update(this.renderer.width / this.renderer.height);
    this.input.endFrame();
    const cpu = performance.now() - t0;
    const P = this.perf;
    P.cpu += (cpu - P.cpu) * 0.1; P.cpuLast = cpu;
    if (realDt > 0) { P.frames.push(realDt); if (P.frames.length > 600) P.frames.shift(); }
    if (!this.manual && this.clock.frame > 30) { if (realDt > 0.05) P.hitches++; if (realDt > P.worst) P.worst = realDt; }
  }

  /** Read back the final image of the last rendered frame. */
  async readback() {
    const r = this.renderer, d = this.gpu.device;
    if (!r.mainView.rendered) this.frame(0);
    const w = r.width, h = r.height, bpr = Math.ceil((w * 4) / 256) * 256;
    if (!this._rb || this._rb.w !== w || this._rb.h !== h) {
      this._rb?.tex.destroy();
      const tex = d.createTexture({ size: [w, h], format: this.gpu.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
      this._rb = { tex, view: tex.createView(), w, h };
    }
    const buf = d.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = d.createCommandEncoder();
    r.post.present(enc, this._rb.view);
    if (r._hasPass('afterPost')) r._runPasses('afterPost', enc, r.mainView, { outputView: this._rb.view });
    enc.copyTextureToBuffer({ texture: this._rb.tex }, { buffer: buf, bytesPerRow: bpr }, [w, h]);
    d.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const data = new Uint8Array(buf.getMappedRange().slice(0));
    buf.unmap(); buf.destroy();
    return { data, w, h, bpr };
  }

  start() {
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const dt = Math.max(0, (now - last) / 1000); last = now;
      if (this.manual || this.gpu.lost || this._lazy?.hold) return;
      try { this.frame(dt); } catch (err) { reportError('engine', err); if ((this._fatal = (this._fatal || 0) + 1) > 20) this.manual = true; }
    };
    requestAnimationFrame(loop);
  }

  getStats() {
    const f = this.perf.frames.slice(-300), g = this.gpu, r = this.renderer;
    const sum = f.reduce((a, b) => a + b, 0);
    const recent = f.slice(-30), rs = recent.reduce((a, b) => a + b, 0);
    const sorted = f.slice().sort((a, b) => b - a), k = Math.max(1, Math.floor(sorted.length / 100));
    const low = sorted.slice(0, k).reduce((a, b) => a + b, 0) / k;
    const custom = {};
    for (const [key, p] of this.statProviders) { try { custom[key] = p.fn(); } catch { custom[key] = 'err'; } }
    const W = this.world;
    return {
      fps: rs ? +(recent.length / rs).toFixed(1) : 0,
      avgFps: sum ? +(f.length / sum).toFixed(1) : 0,
      low1Fps: low ? +(1 / low).toFixed(1) : 0,
      gpuMs: g.timer.enabled ? +g.timer.total.toFixed(2) : null,
      gpuPasses: Object.fromEntries(Object.entries(g.timer.results).map(([a, b]) => [a, +b.toFixed(3)])),
      cpuMs: +this.perf.cpu.toFixed(2),
      drawCalls: g.frame.drawCalls,
      triangles: r.scene.stats.triangles + g.frame.triangles,
      shadowTriangles: r.scene.stats.shadowTriangles,
      secondaryTriangles: r.scene.stats.secondaryTriangles || 0,
      visibleInstances: r.scene.stats.visibleInstances,
      instances: r.scene.stats.instances, batches: r.scene.stats.batches,
      pipelines: g.pipelineCount,
      resolution: [r.width, r.height],
      vramMB: +(g.vram / 1048576).toFixed(1),
      vramByOwner: Object.fromEntries(Object.entries(g.vramReport()).filter(([, v]) => v > 0).map(([a, b]) => [a, +(b / 1048576).toFixed(1)])),
      gpuPassMs: g.timer.enabled ? +(g.timer.passSum || 0).toFixed(2) : null,
      hitches: this.perf.hitches,
      lights: r.lights.count, lightsTotal: r.lights.lights.length + (r.lights.provided || 0), lightsSubmitted: r.lights.rawCount || 0,
      particles: Object.entries(custom).reduce((a, [k, v]) => (k.startsWith('extraParticles') ? a + (+v || 0) : a), r.particles.liveCount),
      buildings: (+custom.buildings || 0) + (+custom.groundsBuildings || 0), castleBuildings: +custom.buildings || 0, groundsBuildings: +custom.groundsBuildings || 0, npcs: custom.npcs ?? 0, animals: custom.animals ?? 0,
      position: this.camera.position.map((v) => +v.toFixed(2)),
      room: W.interiorRoom,
      weather: W.weatherName, time: W.timeString, hour: +W.hour.toFixed(3), day: W.day,
      season: W.seasonName, seasonPhase: +W.season.toFixed(3),
      wetness: +W.effectiveWetness.toFixed(2), snow: +W.effectiveSnow.toFixed(2),
      frozen: this.clock.frozen, simTime: +this.clock.time.toFixed(2),
      gpu: `${g.info.vendor} ${g.info.description || g.info.architecture}`,
      custom,
      cache: { ...cacheStats },
      modules: Object.fromEntries(this.modules.mods.map((m) => [m.id, m.state === 'running' ? +m.cpuMs.toFixed(2) : m.state])),
    };
  }
}
export { getErrors, onError, reportError };
