// Entry point of the standalone edition. Mirrors src/main.js, with the lite camera and overlay.
import { Engine, onError, reportError } from '../src/engine/engine.js';
import { createAutomation } from '../src/engine/automation.js';
import { createLoader } from '../src/engine/loader.js';
import { setupWorld, scheduledLight } from '../src/world/index.js';
import { prepareData, hookTerrain, timings } from './data.js';
import { createCamera } from './camera.js';
import { createUI } from './ui.js';
import { DEFAULTS } from './presets.js';
import { liteProfile, liteScale, createLiteTouch } from './touch.js';

const R = globalThis.__lite;
const params = new URLSearchParams(location.search);
const profile = liteProfile(params);
const api = createAutomation({ status: 'loading', version: 'lite-' + R.config.build });
window.hogwarts = api;
let resolveReady; api.ready = new Promise((r) => (resolveReady = r));

const boot = document.getElementById('boot'), msg = document.getElementById('bootmsg'), errBox = document.getElementById('errors');
const capture = params.has('capture');
if (capture) { boot.style.display = 'none'; if (!params.has('ui')) document.getElementById('ui').style.display = 'none'; }

onError((e) => {
  if (/Device lost/.test(e.message)) { R.fail('lost', e.message); return; }
  if (capture || !params.has('errors') || params.get('errors') === '0') return;
  errBox.style.display = 'block';
  errBox.textContent += `[${e.source}] ${e.message.split('\n').slice(0, 8).join('\n')}\n\n`;
});
errBox.onclick = () => { errBox.style.display = 'none'; errBox.textContent = ''; };
const list = (k) => (params.get(k) ? params.get(k).split(',').map((s) => s.trim()).filter(Boolean) : null);

let loader = null;
if (!capture) { try { loader = createLoader(boot, msg); const sub = boot.querySelector('.ld-sub'); if (sub) sub.textContent = '霍格沃茨 · 精简版'; } catch (e) { console.warn(e); } }
const phases = { script: Math.round(performance.now()) };
let mark = performance.now();
const lap = (k) => { const t = performance.now(); phases[k] = Math.round(t - mark); mark = t; };

async function main() {
  const canvas = document.getElementById('view');
  prepareData();
  const engine = await Engine.create(canvas, params);
  lap('engine');
  engine.boot.phases = phases;
  api.attach(engine);
  liteScale(engine, profile);
  if (loader) loader.attach(engine); else engine.onProgress = (t) => { msg.textContent = t + '…'; };

  // integrated GPUs start on a lighter preset
  if (!params.has('rq') && !params.has('quality') && !engine.gpu.info.isDiscrete) params.set('rq', 'medium');
  // keep very large or high-DPI windows near a 1440p pixel budget
  if (!params.has('scale') && !engine.fixedSize) {
    const dpr = Math.min(devicePixelRatio || 1, 2), px = innerWidth * innerHeight * dpr * dpr, budget = engine.gpu.info.isDiscrete ? 2560 * 1440 : 1600 * 900;
    if (px > budget * 1.05) { engine.renderer.settings.renderScale = Math.sqrt(budget / px); engine._resize(); }
  }

  setupWorld(engine);
  hookTerrain(engine.terrain);
  // Without students to switch them on, keep the library and a few more windows lit through the evening.
  const rl = engine.services.get('roomLights');
  if (rl?.schedule) rl.schedule.fn = (group, room, hour, night) => {
    const v = scheduledLight(group, room, hour, night);
    if (room?.kind === 'library') { const late = hour < 12 ? hour + 24 : hour; return Math.max(v, (late < 24.5 ? 0.9 : 0.3) * Math.min(1, Math.max(0, (night - 0.15) / 0.45))); }
    return v;
  };
  lap('world');

  const W = engine.world;
  if (capture) W.dayLength = 0;
  W.setSeason(params.get('season') || DEFAULTS.season);
  W.setWeather(params.get('weather') || DEFAULTS.weather, 0);
  W.setTime(params.get('time') || DEFAULTS.time);
  if (params.has('daylength')) W.dayLength = +params.get('daylength');
  W.update(0, 0);

  const cam = createCamera(engine);
  engine.registerController('fly', cam);
  engine.setController('fly');
  const defView = params.get('view') || DEFAULTS.view;
  engine.gotoView(engine.viewpoints.has(defView) ? defView : DEFAULTS.view);

  // Stand in for the gameplay module so that magic and boats leave input and UI to the overlay.
  engine.services.provide('gameplay', { mode: 'fly', lite: true }, 'lite');

  const only = params.has('modules') ? list('modules') || [] : null;
  await engine.modules.load({ only, exclude: list('exclude') || [], core: params.has('nocore') ? [] : ['rendering'], fallback: R.modules });
  lap('modules');
  Object.assign(engine.boot, { importMs: Math.round(engine.modules.timing.importMs), startMs: Math.round(engine.modules.timing.startMs), compiledEarly: engine.renderer.compile.done, data: timings });
  if (loader) loader.compile();
  await engine.renderer.whenIdle();
  lap('pipelines');
  loader?.first();

  const st = {};
  if (params.has('view')) st.view = params.get('view');
  const vec = (k) => params.get(k).split(',').map(Number);
  if (params.has('cam')) st.position = vec('cam');
  if (params.has('look')) st.target = vec('look');
  for (const k of ['yaw', 'pitch', 'fov', 'exposure', 'snow', 'wet']) if (params.has(k)) st[k] = +params.get(k);
  if (params.has('debug')) st.debug = params.get('debug');
  if (params.has('freeze')) st.freeze = true;
  try { await api.apply(st); } catch (e) { reportError('url', e.message); }
  cam.adapt();

  engine.events.emit('engine:ready', {});
  engine.frame(0);
  await engine.renderer.whenIdle();
  engine.frame(1 / 60);
  await engine.gpu.device.queue.onSubmittedWorkDone();
  lap('firstFrame');
  engine.boot.totalMs = Math.round(performance.now());
  engine.boot.pipelines = engine.renderer.compile.done;

  if (!capture || params.has('ui')) {
    try { api.lite = createUI(engine, api, cam, { view: defView }); } catch (e) { reportError('lite', e, 'overlay failed'); }
    try { const t = createLiteTouch(engine, api, cam, api.lite, profile); if (t) api.lite.touch = t; } catch (e) { reportError('lite', e, 'touch controls failed'); }
  }
  api.status = 'ready';
  resolveReady(api);
  if (loader) loader.finish(); else { boot.classList.add('done'); setTimeout(() => boot.remove(), 1300); }
  engine.start();
  engine.runDeferred();
}

main().catch((e) => {
  console.error(e);
  api.status = 'error'; api.fatal = String(e?.stack || e);
  window.__hogwartsFatal = api.fatal;
  loader?.fail('');
  R.fail(/WebGPU|adapter/i.test(String(e?.message)) ? 'gpu' : 'boot', String(e?.message || e));
  resolveReady(api);
});
