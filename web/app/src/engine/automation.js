// window.hogwarts — automation & debugging API.
import { getErrors, clearErrors } from './errors.js';
import { catmullRom, v3, smoothstep } from './math.js';

export function createAutomation(api) {
  let E = null;
  const need = () => { if (!E) throw new Error('engine not ready'); return E; };
  const idle = () => E.gpu.device.queue.onSubmittedWorkDone();

  async function readPixels() {
    const { data, w, h, bpr } = await E.readback();
    const out = new Uint8ClampedArray(w * h * 4), bgr = E.gpu.format.startsWith('bgra');
    for (let y = 0; y < h; y++) {
      const row = data.subarray(y * bpr, y * bpr + w * 4);
      out.set(row, y * w * 4);
    }
    if (bgr) for (let i = 0; i < out.length; i += 4) { const t = out[i]; out[i] = out[i + 2]; out[i + 2] = t; out[i + 3] = 255; }
    return new ImageData(out, w, h);
  }

  Object.assign(api, {
    attach(engine) { E = engine; api.engine = engine; api.adapter = engine.gpu.info; },

    // ---- state ----
    setCamera(o) { need().camera.set(o); E.events.emit('camera:cut', {}); return E.camera.getState(); },
    getCamera() { return need().camera.getState(); },
    view(name, applyEnv = false) { if (!need().gotoView(name, { applyEnv })) throw new Error(`Unknown viewpoint '${name}'. Known: ${[...E.viewpoints.keys()].join(', ')}`); return true; },
    setTime(t) { need().world.setTime(t); E.renderer.refreshEnvironment(); },
    setWeather(w, transition = 0) { if (!need().world.setWeather(w, transition)) throw new Error(`Unknown weather '${w}'`); E.renderer.refreshEnvironment(); },
    setSeason(s) { need().world.setSeason(s); E.world.update(0, E.clock.time); E.renderer.refreshEnvironment(); },
    setOverride(k, v) { if (v === null || v === undefined) delete need().world.overrides[k]; else need().world.overrides[k] = v; E.world.update(0, E.clock.time); },
    freeze(f = true) { need().clock.freeze(f); return E.clock.frozen; },
    setTimeScale(s) { need().clock.timeScale = s; },
    setDayLength(sec) { need().world.dayLength = sec; },
    setDebug(mode) { if (!need().renderer.setDebugMode(mode)) throw new Error(`Unknown debug mode '${mode}'`); },
    debugLayer(name, on = true) { return need().renderer.debug.toggle(name, on); },
    lightning(o) { return need().world.strike(o).position; },
    emit(type, payload) { need().events.emit(type, payload); },
    service(name) { return need().services.get(name); },

    /** Advance the simulation by `seconds` without rendering. */
    advance(seconds, step = 1 / 30) {
      need();
      const n = Math.ceil(seconds / step), saved = E.clock.dt;
      for (let i = 0; i < n; i++) {
        const dt = Math.min(step, seconds - i * step);
        E.clock.dt = dt; E.clock.time += dt; E.simulate(dt);
        E.renderer.simulateOnly(E.camera, E.world, E.clock);
      }
      E.clock.dt = saved;
    },

    async apply(s = {}) {
      need();
      const W = E.world;
      if (s.width && s.height) E.setResolution(s.width, s.height);
      if (s.season !== undefined) W.setSeason(s.season);
      if (s.weather !== undefined) api.setWeather(s.weather, s.transition || 0);
      if (s.time !== undefined) W.setTime(s.time);
      if (s.dayLength !== undefined) W.dayLength = s.dayLength;
      if (s.dayRate !== undefined) W.dayLength = s.dayRate;
      if (s.snow !== undefined) api.setOverride('snowCover', s.snow);
      if (s.wet !== undefined) api.setOverride('wetness', s.wet);
      if (s.timeScale !== undefined) E.clock.timeScale = s.timeScale;
      if (s.view) api.view(s.view, !!s.applyEnv);
      const c = {};
      for (const k of ['position', 'target', 'yaw', 'pitch', 'roll', 'fov', 'exposure', 'aperture', 'near']) if (s[k] !== undefined) c[k] = s[k];
      if (s.focal !== undefined) c.focalLength = s.focal;
      if (s.focus !== undefined) c.focusDistance = s.focus;
      if (Object.keys(c).length) E.camera.set(c);
      if (s.debug !== undefined) api.setDebug(s.debug);
      if (s.layers) for (const l of [].concat(s.layers)) api.debugLayer(l, true);
      if (s.settings) Object.assign(E.renderer.settings, s.settings);
      if (s.post) Object.assign(E.renderer.post.settings, s.post);
      W.update(0, E.clock.time);
      if (s.sim) api.advance(s.sim);
      if (s.freeze !== undefined) E.clock.freeze(s.freeze);
      E.renderer.refreshEnvironment(); E.renderer.post.resetExposure();
      return api.getState();
    },
    getState() { need(); return { time: E.world.hour, camera: E.camera.getState(), world: E.world.snapshot(), frozen: E.clock.frozen, timeScale: E.clock.timeScale, simTime: E.clock.time, debug: E.renderer.debugMode, controller: E.activeController?.name || null }; },
    getStats() { return need().getStats(); },
    /** Load timings: {totalMs, phases:{engine, world, modules, pipelines, firstFrame}, modules:[{id, initMs, startMs}]} */
    getBoot() { need(); return { ...E.boot, modules: E.modules.list() }; },
    getErrors() { return getErrors(); },
    clearErrors,
    list() {
      need();
      return { viewpoints: [...E.viewpoints.keys()], modules: E.modules.list(), available: E.modules.available, weathers: Object.keys(E.world.presets),
        debugModes: Object.keys(E.renderer.debugModes), debugLayers: E.renderer.debug.list(), services: E.services.list(), controllers: [...E.controllers.keys()], materials: E.renderer.materials.names().length };
    },

    // ---- stepping & capture ----
    /** Render n frames (fixed 1/60 step) and wait for the GPU. Holds time of day steady. */
    async settle(n = 30) {
      need();
      await E.renderer.whenIdle();
      const dl = E.world.dayLength; E.world.dayLength = 0;
      E.renderer.scene.forceStats = true;
      for (let i = 0; i < Math.max(1, n); i++) {
        if (i === n - 1 || i === 2) E.renderer.post.resetExposure();
        if (i === 1) E.renderer.refreshEnvironment();
        E.frame(1 / 60);
        if (E.renderer.pending.size) await E.renderer.whenIdle();
        if (i % 8 === 7) await idle();
      }
      E.renderer.scene.forceStats = false;
      E.world.dayLength = dl;
      await idle(); await new Promise((r) => setTimeout(r, 30));
      return true;
    },
    async step(n = 1) { need().clock.step(n); for (let i = 0; i < n; i++) E.frame(1 / 60); await idle(); },
    beginFixedStep(dt = 1 / 30) { need().manual = true; E.clock.fixedStep = dt; },
    async stepFrames(n = 1) { need(); for (let i = 0; i < n; i++) { E.frame(E.clock.fixedStep || 1 / 60); if (E.renderer.pending.size) await E.renderer.whenIdle(); } await idle(); },
    endFixedStep() { need().clock.fixedStep = 0; E.manual = E.capture; },

    /** Place the camera along a smooth path through named viewpoints (or [{position,target,fov}]). t in 0..1. */
    setCameraPath(path, t, ease = true) {
      need();
      const pts = path.map((p) => (typeof p === 'string' ? E.viewpoints.get(p) : p));
      if (pts.some((p) => !p)) throw new Error('Unknown viewpoint in path');
      const u = ease ? smoothstep(0, 1, t) * 0.5 + t * 0.5 : t;
      const pos = catmullRom(pts.map((p) => p.position), u);
      const tgt = catmullRom(pts.map((p) => p.target || v3.add(p.position, [0, 0, -1])), u);
      const fov = catmullRom(pts.map((p) => [p.fov || 55]), u)[0];
      E.camera.position = pos; E.camera.lookAt(tgt); E.camera.fov = fov;
    },

    async captureBlob({ format = 'png', quality = 0.92 } = {}) {
      need();
      const img = await readPixels();
      const c = new OffscreenCanvas(img.width, img.height); c.getContext('2d').putImageData(img, 0, 0);
      return c.convertToBlob({ type: format === 'jpeg' || format === 'jpg' ? 'image/jpeg' : 'image/png', quality });
    },
    async capture(o) { const b = await api.captureBlob(o); return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }); },
    /** Save a screenshot into captures/ through the dev server. Optional higher resolution. */
    async screenshot(name = `shot-${Date.now()}.png`, { width, height } = {}) {
      need();
      const prev = E.fixedSize, wasManual = E.manual;
      if (width) { E.manual = true; E.setResolution(width, height); const fz = E.clock.frozen; E.clock.frozen = true; const n = E.renderer.settings.jitter ? 24 : 8; for (let i = 0; i < n; i++) { E.frame(1 / 60); if (i % 8 === 7) await idle(); } E.clock.frozen = fz; }
      const blob = await api.captureBlob({ format: /jpe?g$/i.test(name) ? 'jpeg' : 'png' });
      if (width) { E.fixedSize = prev; E._resize(); E.manual = wasManual; }
      try { const r = await fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob }); if (r.ok) return (await r.json()).saved; } catch {}
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); return name;
    },

    /** Measure throughput over `seconds` of real time. Renders back-to-back, bounded by GPU completion. */
    async benchmark(seconds = 5) {
      need();
      const wasManual = E.manual; E.manual = true;
      await E.renderer.whenIdle();
      for (let i = 0; i < 20; i++) E.frame(1 / 60);
      await idle();
      const times = [], gpu = [];
      E.gpu.timer.onSample = (ms) => gpu.push(ms);
      E.renderer.scene.forceStats = true;
      const t0 = performance.now(); let last = t0, inflight = 0, cpu = 0;
      const dl = E.world.dayLength; E.world.dayLength = 0;
      const q = []; let prev = t0;
      while (performance.now() - t0 < seconds * 1000) {
        const now = performance.now();
        E.frame(Math.min(0.1, Math.max(1e-4, (now - prev) / 1000))); prev = now; cpu += E.perf.cpuLast;
        inflight++;
        q.push(idle().then(() => { inflight--; const t = performance.now(); times.push(t - last); last = t; }));
        if (inflight >= 3) await q.shift();
      }
      await idle();
      const total = (performance.now() - t0) / 1000;
      E.world.dayLength = dl; E.gpu.timer.onSample = null; E.renderer.scene.forceStats = false;
      await new Promise((r) => setTimeout(r, 50));
      const st = E.getStats();
      const s = times.slice().sort((a, b) => b - a), k = Math.max(1, Math.floor(s.length / 100));
      E.manual = wasManual;
      return { ...st, frames: times.length, seconds: +total.toFixed(2), fps: +(times.length / total).toFixed(1), avgFps: +(times.length / total).toFixed(1),
        low1Fps: +(1000 / (s.slice(0, k).reduce((a, b) => a + b, 0) / k)).toFixed(1),
        gpuMs: gpu.length ? +(gpu.reduce((a, b) => a + b, 0) / gpu.length).toFixed(2) : null, cpuMs: +(cpu / Math.max(1, times.length)).toFixed(2) };
    },
  });
  return api;
}
