#!/usr/bin/env node
// Full-world benchmark: load breakdown, VRAM per module and frame times along a representative route.
// Runs the game in live (non-capture) mode so streaming and deferral behave as they do for a player.
//   node tools/bench.mjs [--res 1920x1080] [--quality high] [--frames 300] [--repeat 1] [--only a,b]
//                        [--out file.json] [--load-only] [--reload] [--capture] [--presets] [--root dir] [--params k=v] [--ab]
// --ab [rev] interleaves runs with tight culling, paged uploads and staggered shadows switched off (marked *); --warm visits the route once first.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2), o = {};
for (let i = 0; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, '');
  if (argv[i + 1] && !argv[i + 1].startsWith('--')) o[k] = argv[++i]; else o[k] = true;
}
if (o.help) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(0); }
const toolsDir = o.root ? path.resolve(o.root, 'tools') : path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const { startServer } = await import(pathToFileURL(path.join(toolsDir, 'server.mjs')).href);
const { launchBrowser } = await import(pathToFileURL(path.join(toolsDir, 'browser.mjs')).href);

const [W, H] = String(o.res || '1920x1080').split('x').map(Number);
const FRAMES = +(o.frames || 300), REPEAT = +(o.repeat || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function gpuState() {
  try {
    const r = spawnSync('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 5000 });
    const [util, used, total] = r.stdout.trim().split(',').map(Number);
    return { util, usedMB: used, totalMB: total };
  } catch { return null; }
}

// Injected before any page script: records boot phases and raw WebGPU allocations/pipelines.
const PROBE = `(() => {
  const P = window.__bench = { phases: [], pipes: [], raw: {}, rawTotal: 0, t0: performance.now() };
  const BPP = { r8unorm: 1, r8uint: 1, rg8unorm: 2, r16float: 2, r16uint: 2, depth16unorm: 2, rgba16float: 8, rgba16uint: 8, rg32float: 8, rg32uint: 8, rgba32float: 16, rgba32uint: 16 };
  const owner = () => window.hogwarts?.engine?.gpu?.owner || 'engine';
  const D = GPUDevice.prototype;
  const track = (res, bytes, label) => {
    const k = owner(); P.raw[k] = (P.raw[k] || 0) + bytes; P.rawTotal += bytes;
    const rec = { k, bytes, label: label || '' }; (P.live ||= new Set()).add(rec);
    const d = res.destroy.bind(res); let alive = true;
    res.destroy = () => { if (alive) { alive = false; P.raw[k] -= bytes; P.rawTotal -= bytes; P.live.delete(rec); } d(); };
    return res;
  };
  const cb = D.createBuffer; D.createBuffer = function (d) { return track(cb.call(this, d), d.size, d.label); };
  const ct = D.createTexture; D.createTexture = function (d) {
    const s = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height ?? 1, d.size.depthOrArrayLayers ?? 1];
    let b = s[0] * (s[1] ?? 1) * (s[2] ?? 1) * (BPP[d.format] || 4) * (d.sampleCount || 1);
    if ((d.mipLevelCount || 1) > 1) b *= 1.333;
    return track(ct.call(this, d), b, d.label);
  };
  for (const m of ['createRenderPipelineAsync', 'createComputePipelineAsync', 'createRenderPipeline', 'createComputePipeline']) {
    const f = D[m];
    D[m] = function (d) {
      const rec = { k: owner(), label: d.label || '', t: performance.now(), sync: !m.endsWith('Async'), ms: 0 };
      P.pipes.push(rec);
      const r = f.call(this, d);
      if (rec.sync) rec.ms = performance.now() - rec.t; else r.then(() => (rec.ms = performance.now() - rec.t), () => {});
      return r;
    };
  }
  let api;
  Object.defineProperty(window, 'hogwarts', { configurable: true, get: () => api, set(v) {
    api = v; P.phases.push(['script', performance.now()]);
    const at = v.attach;
    v.attach = (E) => {
      P.phases.push(['engine', performance.now()]);
      const aw = E.attachWorld.bind(E); E.attachWorld = (w) => { P.phases.push(['world', performance.now()]); return aw(w); };
      const ld = E.modules.load.bind(E.modules); E.modules.load = async (a) => { const t = performance.now(); await ld(a); P.phases.push(['modules', performance.now()]); P.loadStart = t; };
      const ini = E.modules._init.bind(E.modules); E.modules._init = (m) => { if (!P.firstInit) P.firstInit = performance.now(); return ini(m); };
      const em = E.events.emit.bind(E.events); E.events.emit = (t, p) => { if (t === 'engine:ready') P.phases.push(['ready-event', performance.now()]); return em(t, p); };
      return at(E);
    };
  } });
  const poll = () => { if (api?.status === 'ready') P.phases.push(['ready', performance.now()]); else setTimeout(poll, 5); };
  poll();
})()`;

// In-page route runner.
function pageLib() {
  const h = window.hogwarts, E = h.engine, R = E.renderer, P = E.plan, cam = E.camera;
  const idle = () => E.gpu.device.queue.onSubmittedWorkDone();
  const V = (n, alt) => E.viewpoints.get(n) || E.viewpoints.get(alt) || E.viewpoints.get('establishing');
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const G = P.G, C = [30, G + 50, -20];
  const glide = (n, dist, alt, lift = 0) => {
    const v = V(n, alt), d = [v.target[0] - v.position[0], 0, v.target[2] - v.position[2]], l = Math.hypot(d[0], d[2]) || 1;
    const end = add(v.position, [(d[0] / l) * dist, lift, (d[2] / l) * dist]);
    return (t) => ({ p: lerp(v.position, end, t), q: add(v.target, [(d[2] / l) * dist * 0.6 * t, 0, (-d[0] / l) * dist * 0.6 * t]), fov: v.fov });
  };
  const spline = (pts, fov) => (t) => {
    const u = Math.min(0.9999, t) * (pts.length - 1), i = Math.floor(u), f = u - i;
    return { p: lerp(pts[i][0], pts[i + 1][0], f), q: lerp(pts[i][1], pts[i + 1][1], f), fov };
  };
  const walk = (from, to, maxLen, skip = 0) => {
    const path = E.nav.findPath(P.roomById[from].centerFloor, P.roomById[to].centerFloor);
    const pts = path ? path.points : [P.roomById[from].centerFloor, P.roomById[to].centerFloor];
    const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])));
    const at = (s) => { s = Math.max(0, Math.min(acc[acc.length - 1] - 1e-3, s)); let i = 1; while (i < acc.length - 1 && acc[i] < s) i++; return lerp(pts[i - 1], pts[i], (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1])); };
    const len = Math.min(maxLen, acc[acc.length - 1] - skip - 4);
    return (t) => { const s = skip + len * t; return { p: add(at(s), [0, 1.7, 0]), q: add(at(s + 4), [0, 1.6, 0]), fov: 70 }; };
  };
  const route = P.boatRoute.path, hi = P.boatRoute.hiddenIndex, ri = P.boatRoute.revealIndex;
  const up = (p, y) => [p[0], y, p[2]];
  const sw = P.roomById.stair_well, gh = P.roomById.great_hall, hw = P.anchors.hero_window;
  const off = (d, s, y) => [hw.pos[0] + hw.normal[0] * d + hw.normal[2] * s, hw.pos[1] + y, hw.pos[2] + hw.normal[2] * d - hw.normal[0] * s];
  const orbit = (r, y, a0, a1, fov) => (t) => { const a = a0 + (a1 - a0) * t; return { p: [C[0] + Math.sin(a) * r, y, C[2] + Math.cos(a) * r], q: [C[0], G + 20, C[2]], fov }; };
  const day = { weather: 'partlycloudy', season: 'autumn' };
  const SEG = [
    { id: 'lake_reveal', env: { time: 18.2, ...day }, path: spline([[up(lerp(route[hi + 1], route[ri - 1], 0.5), 3), C], [up(route[ri - 1], 4), C], [up(lerp(route[ri - 1], route[ri], 0.6), 14), C]], 55) },
    { id: 'aerial', env: { time: 14, ...day }, path: orbit(560, 320, -0.85, -0.6, 50) },
    { id: 'courtyard', env: { time: 13, ...day }, stage: ['courtyard'], path: glide('npcs_courtyard', 6, 'courtyard') },
    { id: 'entrance_hall', env: { time: 17, ...day }, path: spline([[[0, G + 1.7, -87], [0, G + 4, -56]], [[1.5, G + 1.7, -74], [-8, G + 5, -56]]], 70) },
    { id: 'great_hall', env: { time: 19, ...day }, stage: ['feast'], path: spline([[[gh.center[0], G + 2.4, gh.center[1] - 38], [gh.center[0], G + 6, gh.center[1] + 40]], [[gh.center[0], G + 3.2, gh.center[1] - 22], [gh.center[0] + 3, G + 7, gh.center[1] + 40]]], 70) },
    { id: 'corridors', env: { time: 10.9, ...day }, stage: ['class_change', { room: 'charms_corridor', here: true }], path: walk('entrance_hall', 'library', 22, 28) },
    { id: 'stairwell', env: { time: 10.9, ...day }, stage: ['class_change'], path: (t) => { const a = t * 1.2, y = G + 8 + t * 22; return { p: [sw.center[0] + Math.cos(a) * 3, y, sw.center[1] + Math.sin(a) * 3], q: [sw.center[0] - Math.cos(a + 0.8) * 8, y + 10, sw.center[1] - Math.sin(a + 0.8) * 8], fov: 75 }; } },
    { id: 'forest', env: { time: 11, ...day }, path: glide('land_forest', 12, 'west') },
    { id: 'storm', env: { time: 17, weather: 'thunderstorm', season: 'autumn' }, strike: true, path: glide('establishing', 60) },
    { id: 'blizzard', env: { time: 21, weather: 'blizzard', season: 'winter' }, path: spline([[off(160, 60, 40), off(0, 0, 10)], [off(100, 35, 22), off(0, 0, 6)]], 55) },
    { id: 'winter', env: { time: 11, weather: 'clear', season: 'winter' }, path: glide('front', 40) },
  ];
  // corridor crowd should be where the camera walks
  const corr = SEG.find((s) => s.id === 'corridors'), cp = corr.path(0.5).p;
  corr.stage = ['class_change', { position: cp, here: true }];

  // per-module timing
  const modT = {}, call = E.modules._call.bind(E.modules);
  E.modules._call = (m, hook, dt) => { const ms = call(m, hook, dt); modT[m.id] = (modT[m.id] || 0) + ms; return ms; };
  let simT = 0, renT = 0;
  const sim = E.simulate.bind(E); E.simulate = (dt) => { const t = performance.now(); sim(dt); simT = performance.now() - t; };
  const ren = R.render.bind(R); R.render = (...a) => { const t = performance.now(); ren(...a); renT = performance.now() - t; };

  const place = (s, t) => { const c = s.path(t); cam.position = c.p; cam.lookAt(c.q); cam.fov = c.fov || 60; };
  const stats = (a) => {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y), n = s.length, k = Math.max(1, Math.round(n / 100));
    const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;
    return { avg: +mean(a).toFixed(2), p10: +s[Math.floor(n * 0.1)].toFixed(2), p50: +s[n >> 1].toFixed(2), p99: +s[Math.min(n - 1, Math.floor(n * 0.99))].toFixed(2), worst1: +mean(s.slice(n - k)).toFixed(2), max: +s[n - 1].toFixed(1) };
  };

  window.__route = {
    ids: SEG.map((s) => s.id),
    hold() { E.manual = true; E.clock.fixedStep = 1 / 60; const g = h.service('gameplay'); if (g?.active) { g.suspend(true); g.setUIVisible?.(false); } E.clock.freeze(false); },
    async enter(id) {
      const s = SEG.find((x) => x.id === id), n = h.service('npcs');
      try { n?.releaseAll?.(); } catch {}
      place(s, 0); cam.cut = true; E.events.emit('camera:cut', {});
      await h.apply({ ...s.env, dayLength: 4800 });
      place(s, 0); cam.cut = true;
      let staged = 0;
      if (s.stage && n?.stage) { try { const r = n.stage(s.stage[0], s.stage[1] || {}); staged = r?.count ?? 0; } catch (e) { staged = String(e); } }
      const t0 = performance.now(); let first = 0;
      for (let i = 0; i < 60; i++) {
        place(s, 0); const t = performance.now(); E.frame(1 / 60); if (i < 5) first = Math.max(first, performance.now() - t);
        if (R.pending.size) await R.whenIdle();
        if (i % 6 === 5) await idle();
      }
      await idle();
      return { staged, enterMs: Math.round(performance.now() - t0), cutMs: Math.round(first), room: E.world.interiorRoom };
    },
    async run(id, frames) {
      const N = frames;
      const s = SEG.find((x) => x.id === id);
      const ft = [], cpu = [], gpu = [], gsum = [], mods = {}, passes = {}, spikes = [];
      let simSum = 0, renSum = 0, draws = 0, tris = 0;
      const T = E.gpu.timer;
      T.onSample = (ms) => { gpu.push(ms); gsum.push(T.passSum); for (const k in T.results) (passes[k] ||= []).push(T.results[k]); };
      const pipes0 = window.__bench.pipes.length;
      await idle();
      // Frames are submitted as fast as the GPU takes them, at most three in flight. Waiting outside E.frame()
      // keeps GPU back-pressure out of the CPU figure. Each frame time is the interval between submissions.
      const t0 = performance.now(); let last = t0; const q = [];
      const ch = new MessageChannel(); let wake = null; ch.port1.onmessage = () => wake();
      for (let i = 0; i < frames; i++) {
        const a = performance.now();
        if (i > 0) ft.push(a - last);
        last = a;
        if (i > 60 && a - t0 > 20000) { frames = i; break; }
        for (const k in modT) modT[k] = 0;
        place(s, i / N);
        if (s.strike && i === Math.floor(N / 3)) h.lightning({});
        const lv = R.scene.layoutVersion, pc = window.__bench.pipes.length;
        const c0 = performance.now();
        E.frame(1 / 60);
        const b = performance.now();
        cpu.push(b - c0); simSum += simT; renSum += renT; draws += E.gpu.frame.drawCalls; tris += R.scene.stats.triangles + E.gpu.frame.triangles;
        for (const k in modT) mods[k] = (mods[k] || 0) + modT[k];
        if (b - c0 > 25) spikes.push({ i, cpu: +(b - c0).toFixed(1), sim: +simT.toFixed(1), ren: +renT.toFixed(1), rebuild: R.scene.layoutVersion !== lv, pipes: window.__bench.pipes.length - pc, top: Object.entries(modT).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' ') });
        q.push(idle());
        if (q.length >= 3) await q.shift();
        else await new Promise((r) => { wake = r; ch.port2.postMessage(0); });
      }
      await idle();
      const total = performance.now() - t0;
      await new Promise((r) => setTimeout(r, 30));
      T.onSample = null;
      const F = stats(ft), st = h.getStats();
      const r2 = (o, d, min) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / d).toFixed(2)]).filter(([, v]) => v >= min).sort((x, y) => y[1] - x[1]));
      return {
        fps: +((frames * 1000) / total).toFixed(1), frameMs: +(total / frames).toFixed(2), low1: +(1000 / F.worst1).toFixed(1),
        frame: F, cpu: stats(cpu), gpu: stats(gpu), gpuSum: stats(gsum),
        hitches: ft.filter((v) => v > Math.max(33.4, F.p50 * 2)).length, over50: ft.filter((v) => v > 50).length, cpuOver25: cpu.filter((v) => v > 25).length,
        sim: +(simSum / frames).toFixed(2), ren: +(renSum / frames).toFixed(2),
        draws: Math.round(draws / frames), mtris: +(tris / frames / 1e6).toFixed(2), newPipes: window.__bench.pipes.length - pipes0,
        frames, mods: r2(mods, frames, 0.05),
        // median per pass, weighted by how often the pass runs, so contention spikes do not dominate
        passes: r2(Object.fromEntries(Object.entries(passes).map(([k, v]) => { v.sort((x, y) => x - y); return [k, (v[v.length >> 1] * v.length) / Math.max(1, gpu.length)]; })), 1, 0.15),
        spikes: spikes.sort((x, y) => y.cpu - x.cpu).slice(0, 4), vramMB: st.vramMB, npcsNear: st.custom.npcsNear, lights: st.lights, room: st.room,
      };
    },
    async legacy(on) {
      R.scene.looseCull = on; R.immediate = on; h.service('atmosphere')?.shadows?.invalidate?.();
      for (const B of [R.scene.instances, R.scene.cullBatches, R.scene.bones]) {
        if (!on) { delete B.flush; continue; }
        B.flush = function () { // one upload spanning every dirty element, as before
          if (this.dirtyMax <= this.dirtyMin) return;
          const b = this.stride * 4, end = Math.min(this.dirtyMax, this.capacity);
          E.gpu.device.queue.writeBuffer(this.buffer, this.dirtyMin * b, this.f32.buffer, this.dirtyMin * b, (end - this.dirtyMin) * b);
          this.pages?.fill(0); this.dirtyMin = Infinity; this.dirtyMax = 0;
        };
      }
      for (let i = 0; i < 20; i++) { E.frame(1 / 60); if (i % 5 === 4) await idle(); }
      await idle();
    },
    async preset(q, w, hh) { h.service('atmosphere')?.setQuality?.(q); E.setResolution(w, hh); for (let i = 0; i < 40; i++) { E.frame(1 / 60); if (R.pending.size) await R.whenIdle(); if (i % 8 === 7) await idle(); } await idle(); },
  };
}

function loadInfo() {
  const h = window.hogwarts, E = h.engine, P = window.__bench, st = h.getStats();
  const ph = Object.fromEntries(P.phases.map(([k, t]) => [k, Math.round(t)]));
  const pipes = {};
  for (const p of P.pipes) { const r = (pipes[p.k] ||= { n: 0, sync: 0, ms: 0 }); r.n++; if (p.sync) r.sync++; r.ms += Math.round(p.ms); }
  const mb = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / 1048576).toFixed(1)]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]));
  const top = [...P.live].sort((a, b) => b.bytes - a.bytes).slice(0, 60).map((r) => `${r.k}/${r.label}:${(r.bytes / 1048576).toFixed(1)}`);
  const byLabel = {};
  for (const r of P.live) { const k = r.k + '/' + r.label.replace(/[\d_.:-]+/g, '#'); byLabel[k] = (byLabel[k] || 0) + r.bytes; }
  return {
    phases: ph, importMs: Math.round(P.firstInit - P.loadStart), boot: E.boot || null,
    modules: E.modules.list(), pipes, vramMB: st.vramMB, vramByOwner: st.vramByOwner, rawMB: Math.round(P.rawTotal / 1048576), rawByOwner: mb(P.raw),
    top, byLabel: Object.fromEntries(Object.entries(mb(byLabel)).slice(0, 70)),
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    instances: st.instances, batches: st.batches, pipelines: st.pipelines, custom: st.custom,
  };
}

const server = await startServer({ random: true });
const result = { date: new Date().toISOString(), res: [W, H], quality: o.quality || 'high', frames: FRAMES, gpuBefore: gpuState(), segments: {} };
const browser = await launchBrowser({ width: W, height: H, uncapped: true, extraArgs: ['--enable-precise-memory-info'] });
const errors = [];
browser.onLog = (l) => { if ((l.level === 'error' || l.level === 'exception') && errors.length < 60) { errors.push(l.text.slice(0, 300)); console.error(`[${l.level}] ${l.text.slice(0, 300)}`); } };
const save = () => { if (o.out) { fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, JSON.stringify(result, null, 1)); } };
const call = (fn, ...a) => browser.eval(`(${fn})(...${JSON.stringify(a)})`, 300000);
try {
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
  const q = new URLSearchParams(o.params || '');
  q.set('w', W); q.set('h', H); q.set('notitle', '1'); q.set('view', 'establishing'); q.set('time', '14'); q.set('weather', 'partlycloudy'); q.set('season', 'autumn');
  if (o.quality) q.set('quality', o.quality);
  if (o.capture) q.set('capture', '1');
  if (o.modules) q.set('modules', o.modules);
  if (o.exclude) q.set('exclude', o.exclude);
  const load = async () => {
    const t0 = Date.now();
    await browser.goto(server.url + '?' + q);
    for (;;) {
      const st = await browser.eval(`window.hogwarts ? window.hogwarts.status : 'none'`, 240000);
      if (st === 'ready') break;
      if (st === 'error') throw new Error(await browser.eval('window.hogwarts.fatal'));
      if (Date.now() - t0 > 600000) throw new Error('load timeout');
      await sleep(100);
    }
    await sleep(20);
    const info = await call(loadInfo);
    info.wallMs = Date.now() - t0;
    console.log(`load ${(info.phases.ready / 1000).toFixed(1)}s  phases ${JSON.stringify(info.phases)} import ${info.importMs}ms  vram ${info.vramMB}MB (raw ${info.rawMB}) heap ${info.heapMB}MB`);
    console.log(info.modules.map((m) => `${m.id}:${(m.initMs / 1000).toFixed(1)}${m.state !== 'running' ? '!' + m.state : ''}`).join(' '));
    const B = info.boot || {};
    if (B.cache || B.precompile || B.lazy) console.log(`cache ${B.cache?.hits ?? 0} hits (${B.cache?.baked ?? 0} baked), ${B.cache?.misses ?? 0} misses | precompile ${B.precompile ? `${B.precompile.hits} hits from ${B.precompile.source}` : 'off'} | ${B.lazy ? B.lazy.deferred + ' pipelines deferred' : 'no deferral'}`);
    return info;
  };
  result.load = await load();
  result.gpuLoaded = gpuState();
  save();
  if (o.reload) {
    // let the page store what it learnt on this visit, as a real second start would find it
    await browser.eval(`(async () => { const E = hogwarts.engine, pc = E.gpu.precompile; if (!E.flushCache) return; await new Promise((r) => setTimeout(r, 1000)); if (pc) await pc.save(); await E.flushCache(); await new Promise((r) => setTimeout(r, 500)); await E.flushCache(); })()`, 60000).catch(() => {});
    result.reload = await load(); save();
  }
  if (!o['load-only']) {
    await call(pageLib);
    await browser.eval('__route.hold()');
    await browser.eval('hogwarts.engine.renderer.whenIdle().then(() => true)', 300000); // pipelines deferred past the first frame
    const ids = (await browser.eval('__route.ids')).filter((i) => !o.only || o.only.split(',').includes(i));
    if (o.warm) for (const id of ids) await browser.eval(`__route.enter('${id}')`, 300000); // visit everything once so first-visit streaming does not favour the second run
    for (const id of ids) {
      const seg = (result.segments[id] = { ...(await browser.eval(`__route.enter('${id}')`, 300000)), runs: [], gpuState: gpuState() });
      if (o.ab) seg.legacy = [];
      for (let r = 0; r < REPEAT * (o.ab ? 2 : 1); r++) {
        const old = !!o.ab && ((r % 4 === 0 || r % 4 === 3) !== (o.ab === 'rev')); // A B B A
        if (o.ab) await browser.eval(`__route.legacy(${old})`, 120000);
        const m = await browser.eval(`__route.run('${id}', ${FRAMES})`, 300000);
        (old ? seg.legacy : seg.runs).push(m);
        console.log(`${(id + (old ? '*' : '')).padEnd(14)} ${String(m.fps).padStart(6)} fps  low1 ${String(m.low1).padStart(5)}  cpu ${m.cpu.avg}/${m.cpu.p50} (sim ${m.sim} ren ${m.ren})  gpu ${m.gpu?.p50} sum ${m.gpuSum?.p50}  hitch ${m.hitches}  draws ${m.draws}  ${m.mtris}Mtri  cut ${seg.cutMs}ms  room ${m.room} staged ${seg.staged}`);
        console.log('   ' + Object.entries(m.mods).slice(0, 5).map(([k, v]) => `${k}=${v}`).join(' ') + ' | ' + Object.entries(m.passes).slice(0, 6).map(([k, v]) => `${k}=${v}`).join(' '));
        for (const s of m.spikes.slice(0, 2)) console.log('   spike', JSON.stringify(s));
      }
      if (o.ab) await browser.eval('__route.legacy(false)', 120000);
      save();
    }
    if (o.presets) {
      result.presets = {};
      for (const id of String(o.presets === true ? 'aerial,courtyard,great_hall' : o.presets).split(',')) {
        await browser.eval(`__route.enter('${id}')`, 300000);
        const row = (result.presets[id] = {});
        for (const [qq, w, hh] of [['low', 1920, 1080], ['medium', 1920, 1080], ['high', 1920, 1080], ['ultra', 1920, 1080], ['high', 2560, 1440]]) {
          await browser.eval(`__route.preset('${qq}', ${w}, ${hh})`, 300000);
          let m = await browser.eval(`__route.run('${id}', 120)`, 300000);
          for (let r = 1; r < REPEAT; r++) { const k = await browser.eval(`__route.run('${id}', 120)`, 300000); if (k.fps > m.fps) m = k; } // best of the repeats
          row[`${qq}@${hh}`] = { fps: m.fps, low1: m.low1, cpu: m.cpu.p50, gpu: m.gpu?.p50, gpuSum: m.gpuSum?.p50, vramMB: m.vramMB, mtris: m.mtris, draws: m.draws };
          console.log(`  ${id} ${qq}@${hh}: ${m.fps} fps low1 ${m.low1} cpu ${m.cpu.p50} gpu ${m.gpu?.p50} sum ${m.gpuSum?.p50} vram ${m.vramMB}`);
        }
        await browser.eval(`__route.preset('high', ${W}, ${H})`, 300000);
        save();
      }
    }
    result.end = await call(loadInfo);
    delete result.end.phases;
  }
  result.errors = (await browser.eval('hogwarts.getErrors().map(e => e.source + ": " + String(e.message).slice(0, 300))')).slice(0, 60);
} catch (e) { console.error(e); result.fatal = String(e.stack || e); process.exitCode = 1; }
finally { await browser.close(); await server.close(); }
await sleep(1500);
result.gpuAfter = gpuState();
result.consoleErrors = errors;
save();
console.log('gpu before/after', JSON.stringify(result.gpuBefore), JSON.stringify(result.gpuAfter), 'errors', result.errors?.length);
