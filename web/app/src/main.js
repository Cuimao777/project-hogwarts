import { tr } from './i18n/lang.js';
import { Engine, onError, reportError } from './engine/engine.js';
import { createAutomation } from './engine/automation.js';
import { createFlyController } from './engine/flyCamera.js';
import { setupWorld } from './world/index.js';
import { CORE_MODULES, FALLBACK_MODULES } from './modules/manifest.js';
import { createLoader } from './engine/loader.js';

const params = new URLSearchParams(location.search);
const api = createAutomation({ status: 'loading', version: '0.1.0' });
window.hogwarts = api;
let resolveReady; api.ready = new Promise((r) => (resolveReady = r));

const boot = document.getElementById('boot'), msg = document.getElementById('bootmsg'), errBox = document.getElementById('errors');
const capture = params.has('capture');
if (capture) { boot.style.display = 'none'; if (!params.has('ui')) document.getElementById('ui').style.display = 'none'; }

onError((e) => {
  if (capture || params.get('errors') === '0') return;
  errBox.style.display = 'block';
  errBox.textContent += `[${e.source}] ${e.message.split('\n').slice(0, 8).join('\n')}\n\n`;
});
errBox.title = tr('点击关闭', 'Click to dismiss');
errBox.onclick = () => { errBox.style.display = 'none'; errBox.textContent = ''; };

const list = (k) => (params.get(k) ? params.get(k).split(',').map((s) => s.trim()).filter(Boolean) : null);

let loader = null;
if (!capture) { try { loader = createLoader(boot, msg); } catch (e) { console.warn(e); } }
const phases = { script: Math.round(performance.now()) };
let mark = performance.now();
const lap = (k) => { const t = performance.now(); phases[k] = Math.round(t - mark); mark = t; };

async function main() {
  const canvas = document.getElementById('view');
  const engine = await Engine.create(canvas, params);
  lap('engine');
  engine.boot.phases = phases;
  api.attach(engine);
  if (loader) loader.attach(engine); else engine.onProgress = (t) => { msg.textContent = t + '…'; };

  setupWorld(engine);
  lap('world');

  // Environment defaults from URL, applied before modules load so they can read them.
  const W = engine.world;
  if (capture) W.dayLength = 0;
  if (params.has('season')) W.setSeason(params.get('season'));
  if (params.has('weather')) W.setWeather(params.get('weather'), 0);
  if (params.has('time')) W.setTime(params.get('time'));
  if (params.has('daylength')) W.dayLength = +params.get('daylength');
  W.update(0, 0);

  engine.registerController('fly', createFlyController(engine));
  engine.setController('fly');
  const defView = params.get('view') || engine.plan?.defaultView;
  if (defView && engine.viewpoints.has(defView)) engine.gotoView(defView);

  // Minimal built-in bindings. The gameplay module may rebind or remove these by name.
  const I = engine.input;
  I.bind('freeze', 'Space', () => engine.clock.toggle(), 'Freeze / resume time');
  I.bind('step', 'Period', () => { engine.clock.freeze(true); engine.clock.step(1); }, 'Step one frame');
  I.bind('screenshot', 'F9', () => api.screenshot(), 'Save screenshot');

  const only = params.has('modules') ? list('modules') || [] : null;
  const lazy = engine.deferFarPipelines();
  await engine.modules.load({ only, exclude: list('exclude') || [], core: params.has('nocore') ? [] : CORE_MODULES, fallback: FALLBACK_MODULES });

  lap('modules');
  Object.assign(engine.boot, { importMs: Math.round(engine.modules.timing.importMs), startMs: Math.round(engine.modules.timing.startMs), compiledEarly: engine.renderer.compile.done });
  if (loader) loader.compile(); else msg.textContent = 'Raising the towers…';
  if (!lazy) {
    await engine.renderer.whenIdle();
    lap('pipelines');
    loader?.first();
  }

  const st = {};
  if (params.has('view')) st.view = params.get('view');
  const vec = (k) => params.get(k).split(',').map(Number);
  if (params.has('cam')) st.position = vec('cam');
  if (params.has('look')) st.target = vec('look');
  for (const k of ['yaw', 'pitch', 'fov', 'exposure', 'snow', 'wet']) if (params.has(k)) st[k] = +params.get(k);
  if (params.has('debug')) st.debug = params.get('debug');
  if (params.has('freeze')) st.freeze = true;
  const place = async () => {
    try { await api.apply(st); } catch (e) { reportError('url', e.message); }
    engine.events.emit('engine:ready', {});
  };
  if (lazy) await engine.bootVisible(place, () => { lap('pipelines'); loader?.first(); });
  else {
    await place();
    engine.frame(0);
    await engine.renderer.whenIdle();
  }
  engine.frame(1 / 60);
  if (lazy && engine.renderer.lazy && engine.renderer.pending.size) { await engine.renderer.lazy.idle(); engine.frame(0); }
  await engine.gpu.device.queue.onSubmittedWorkDone();
  lap('firstFrame');
  engine.boot.totalMs = Math.round(performance.now());
  engine.boot.pipelines = engine.renderer.compile.done;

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
  const text = tr('无法启动：', 'Unable to start: ') + (e?.message || e);
  if (loader) loader.fail(text); else msg.textContent = text;
  resolveReady(api);
});
