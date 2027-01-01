// End-to-end check of dist/hogwarts-lite.html over file://.
// node lite/build/verify.mjs [--shots captures/lite] [--quick] [--res 1920x1080] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { open, sleep, ROOT } from './harness.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const [W, H_] = opt('res', '1920x1080').split('x').map(Number);
const shots = opt('shots', null), quick = args.includes('--quick');
const report = { size: fs.statSync(path.join(ROOT, 'dist/hogwarts-lite.html')).size, checks: 0, failures: [], perf: [] };
const check = (name, ok, info) => { report.checks++; if (!ok) { report.failures.push(name); console.log('  FAIL', name, info === undefined ? '' : JSON.stringify(info)); } else if (!quick) console.log('  ok  ', name); };

// ---- no WebGPU
{
  const H = await open({ width: 1280, height: 720, wait: false, quiet: true, init: "Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined });" });
  await sleep(800);
  const t = await H.ev("document.getElementById('fatal').className === 'on' ? document.getElementById('fatal').innerText : ''");
  check('message when WebGPU is missing', /WebGPU/.test(t) && /Chrome/.test(t), t);
  await H.shot('tmp/lite/nogpu.jpg');
  await H.close();
}

const H = await open({ width: W, height: H_ });
const st = () => H.ev(() => { const h = hogwarts, E = h.engine, w = E.world, m = h.service('magic'); return { hour: w.hour, weather: w.weatherName, season: w.seasonName, phase: w.season, day: w.dayLength, frozen: E.clock.frozen, cam: h.getCamera(), view: h.lite.view, cls: h.lite.root.className, lumos: m.lumosActive, pat: m.patronus.active, fx: m.stats, sel: h.lite.spells.selected, q: h.service('atmosphere').quality, res: E.renderer.width, wand: h.lite.spells.wandMode }; });
const until = async (fn, ms = 6000) => { const t = Date.now(); let s; do { s = await st(); if (fn(s)) return s; await sleep(150); } while (Date.now() - t < ms); return s; };
const ids = (prefix) => H.ev((p) => [...document.querySelectorAll(`[data-id^="${p}"]`)].map((e) => e.dataset.id), prefix);
const tab = (t) => H.click('tab:' + t);

try {
  report.loadMs = H.loadMs;
  report.boot = await H.ev('({...hogwarts.getBoot(), lite: __lite.stats})');
  console.log(`loaded in ${(H.loadMs / 1000).toFixed(1)} s`, JSON.stringify(report.boot.phases), report.boot.modules.map((m) => `${m.id} ${m.initMs}`).join(', '));
  for (const m of report.boot.modules) check(`module ${m.id} running`, m.state === 'running' && !m.error, m);
  check('workers started', report.boot.lite.workers > 0);
  await sleep(2500);

  const perf = async (label) => {
    await sleep(1500);
    const live = await H.ev(() => { const f = hogwarts.engine.perf.frames.slice(-60); return +(1000 * f.reduce((a, b) => a + b, 0) / f.length).toFixed(2); });
    let best = null;
    for (let i = 0; i < 2; i++) { const r = await H.ev('hogwarts.benchmark(1.5)'); if (!best || r.fps > best.fps) best = r; }
    const row = { label, res: best.resolution.join('x'), liveMs: live, frameMs: +(1000 / best.fps).toFixed(2), fps: best.fps, gpuMs: best.gpuMs, cpuMs: best.cpuMs, draws: best.drawCalls, tris: best.triangles, vramMB: best.vramMB };
    report.perf.push(row); console.log('  perf', JSON.stringify(row));
  };
  const shot = async (name) => { if (shots) { await H.mouse('mouseMoved', W - 5, H_ / 2, { button: 'none' }); console.log('  shot', await H.shot(`${shots}/${name}.jpg`, 92)); } };

  await perf('establishing, afternoon');
  await shot('01_afternoon');

  // ---- camera
  let a = await st();
  await H.key('KeyW', 600); await sleep(300); let b = await st();
  const moved = Math.hypot(...a.cam.position.map((v, i) => v - b.cam.position[i]));
  check('W moves the camera', moved > 3, moved);
  for (const k of ['KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyQ']) { a = await st(); await sleep(500); a = await st(); await H.key(k, 350); b = await st(); check(k + ' moves', Math.hypot(...a.cam.position.map((v, i) => v - b.cam.position[i])) > 0.5); }
  a = await st(); await H.drag(W * 0.6, H_ * 0.5, W * 0.5, H_ * 0.45); await sleep(400); b = await st();
  check('drag looks around', Math.abs(a.cam.yaw - b.cam.yaw) > 5 && !b.pat, [a.cam.yaw, b.cam.yaw]);
  const sp0 = await H.ev('hogwarts.engine.activeController.speed');
  await H.b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W * 0.6, y: H_ * 0.5, deltaX: 0, deltaY: -120 }); await sleep(200);
  check('wheel changes speed', (await H.ev('hogwarts.engine.activeController.speed')) > sp0);
  check('no Ctrl bindings', !(await H.ev("hogwarts.engine.input.listActions().some(a => /Control|Ctrl/.test(a.code))")));

  // ---- sky
  await H.click('pace:hold'); check('hold time', (await st()).day === 0);
  await H.slide('time', 0.5); b = await st(); check('time slider', Math.abs(b.hour - 12) < 0.8, b.hour);
  for (const id of await ids('time:')) { a = await st(); await H.click(id); await sleep(2600); b = await st(); check(id, Math.abs(a.hour - b.hour) > 0.3, [a.hour, b.hour]); }
  await H.click('pace:fast'); check('fast time', (await st()).day === 240);
  await H.click('pace:slow'); check('slow time', (await st()).day === 2400);
  await H.click('pace:hold');
  for (const id of await ids('season:')) { await H.click(id); check(id, (await st()).season === id.split(':')[1]); }
  await H.slide('season', 0.3); b = await st(); check('season slider', Math.abs(b.phase - 0.3) < 0.05, b.phase);
  await H.click('season:autumn');
  for (const id of await ids('weather:')) { await H.click(id); check(id, (await st()).weather === id.split(':')[1]); }
  await H.click('weather:partlycloudy');

  // ---- views
  await tab('views');
  const views = await ids('view:');
  for (const id of quick ? views.slice(0, 3) : views) {
    await H.click(id); await sleep(250); b = await st();
    const want = await H.ev((v) => hogwarts.engine.viewpoints.get(v).position, id.slice(5));
    check(id, b.view === id.slice(5) && Math.hypot(...want.map((v, i) => v - b.cam.position[i])) < 0.5);
  }
  await H.click('view:establishing');

  // ---- more
  await tab('more');
  for (const id of await ids('fx:')) {
    await H.click(id); await sleep(300);
    if (id === 'fx:fleet') check(id, await H.ev("hogwarts.service('boats').list().some(b => b.fleet || b.state === 'sailing')"));
    else if (id === 'fx:meteor') check(id, (await st()).weather === 'starry' || (await st()).hour > 18);
    else if (id === 'fx:lights') { check(id, await H.ev("document.querySelector('[data-id=\"fx:lights\"]').classList.contains('sel')")); await H.click(id); }
    else check(id, (await H.ev('hogwarts.getErrors().length')) === 0);
  }
  await H.click('act:freeze'); check('freeze button', (await st()).frozen);
  await H.click('act:freeze'); check('unfreeze button', !(await st()).frozen);
  await H.ev("window.__dl = 0; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl++; };");
  const dl = async (n) => { for (let i = 0; i < 40 && (await H.ev('window.__dl')) < n; i++) await sleep(200); return (await H.ev('window.__dl')) === n; };
  await H.click('act:shot'); check('snapshot', await dl(1));
  await H.click('act:hide'); check('hide button', (await st()).cls.includes('off'));
  await H.key('KeyH'); await sleep(500); check('H restores UI', !(await st()).cls.includes('off'));
  for (const m of ['on', 'off', 'auto']) { await H.click('wand:' + m); await sleep(600); b = await st(); const vis = await H.ev('hogwarts.service("magic").wandVisible'); check('wand ' + m, b.wand === m && (m === 'auto' || !!vis === (m === 'on')), vis); }
  for (const q of ['low', 'medium', 'ultra', 'high']) { await H.click('quality:' + q); await sleep(500); check('quality ' + q, (await st()).q === q); }
  a = await st(); await H.slide('scale', 0.5); await sleep(300); b = await st(); check('resolution slider', b.res < a.res, [a.res, b.res]);
  await H.slide('scale', 1); await H.ev("(()=>{const s=document.querySelector('[data-id=scale]');s.value=1;s.dispatchEvent(new Event('input'))})()");
  await H.click('act:stats'); await sleep(500); check('stats', /fps/.test(await H.ev("document.querySelector('.lt-stats').textContent")));
  await H.click('act:stats');
  await H.click('act:help'); check('help opens', (await st()).cls.includes('helping'));
  await H.shot('tmp/lite/help.jpg');
  await H.click('help:close'); check('help closes', !(await st()).cls.includes('helping'));

  // ---- keys and chrome
  await H.click('close'); await sleep(500); check('panel closes', !(await st()).cls.includes('open'));
  await H.click('help'); check('help chip', (await st()).cls.includes('helping'));
  await H.key('Escape');
  await H.click('open'); await sleep(400); check('panel opens', (await st()).cls.includes('open'));
  await H.key('Tab'); check('Tab closes', !(await st()).cls.includes('open'));
  await H.key('Space'); check('Space freezes', (await st()).frozen); await H.key('Space');
  a = await st(); await H.key('KeyV'); check('V next view', (await st()).view !== a.view);
  a = await st(); await H.key('KeyT'); await sleep(1500); check('T advances time', Math.abs((await st()).hour - a.hour) > 1);
  a = await st(); await H.key('KeyN'); check('N weather', (await st()).weather !== a.weather);
  a = await st(); await H.key('KeyJ'); check('J season', (await st()).season !== a.season);
  await H.key('KeyP'); check('P snapshot', await dl(2));
  await H.key('F3'); check('F3 stats', await H.ev("document.querySelector('.lt-stats').classList.contains('on')")); await H.key('F3');
  await H.key('Slash'); check('? help', (await st()).cls.includes('helping')); await H.key('Slash');

  // ---- spells
  await H.ev(() => { const h = hogwarts; h.service('magic').clear(); h.service('boats')?.clear?.(); h.lite.goView('lite_shore'); h.setSeason('autumn'); h.setWeather('moonlit', 0); h.setTime(21.5); window.__fx = []; h.engine.events.on('magic:effect', (e) => window.__fx.push(e.spell)); });
  await sleep(1500);
  const seen = (id) => H.ev((id) => window.__fx.includes(id), id);
  const waitFx = async (id, ms = 7000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await seen(id)) return true; await sleep(150); } return false; };
  const spells = (await ids('spell:')).map((s) => s.slice(6)).filter((s) => s !== 'clear');
  for (const id of spells) {
    await H.ev('window.__fx.length = 0'); a = await st();
    await H.click('spell:' + id);
    let ok;
    if (id === 'lumos') ok = (await until((s) => s.lumos)).lumos;
    else if (id === 'patronus') ok = (await until((s) => s.pat)).pat;
    else if (id === 'fireworks') { await sleep(1500); ok = (await H.ev('hogwarts.engine.renderer.particles.liveCount')) > 200; }
    else if (id === 'tempestas') ok = (await until((s) => s.weather !== a.weather)).weather !== a.weather;
    else if (id === 'incendio') { await sleep(500); ok = (await seen(id)) || (await st()).fx.effects > a.fx.effects || (await H.ev('!!hogwarts.lite.spells.last.h')); }
    else ok = await waitFx(id);
    check('spell ' + id, ok);
    await H.shot(`tmp/lite/v_${id}.jpg`, 80);
    await H.click('spell:clear'); await sleep(id === 'patronus' ? 2500 : 600);
  }
  check('clear douses lumos', !(await until((s) => !s.lumos)).lumos);
  await H.ev("hogwarts.service('magic').clear(); hogwarts.setWeather('moonlit', 0); window.__fx.length = 0");
  await H.key('Digit1'); check('key 1 casts lumos', (await until((s) => s.lumos)).lumos);
  await H.clickAt(W * 0.6, H_ * 0.5, 'right'); check('right click douses', !(await until((s) => !s.lumos)).lumos);
  await H.key('Digit3'); await sleep(300); await H.ev('window.__fx.length = 0');
  await H.clickAt(W * 0.4, H_ * 0.5); check('left click casts', await waitFx('lumina'));
  await H.key('Digit4'); await sleep(3500); await H.ev('window.__fx.length = 0');
  await H.drag(W * 0.3, H_ * 0.3, W * 0.45, H_ * 0.55, 'left', 20); check('drag writes runes', await waitFx('runes'));
  await H.key('KeyX'); await H.ev("hogwarts.service('magic').clear(); hogwarts.lite.spells.select('patronus')");

  // ---- gallery
  const stage = (o) => H.ev(async (o) => { const h = hogwarts, L = h.lite; h.service('magic').clear(); h.freeze(false); L.goView(o.view); await h.apply({ season: o.season, weather: o.weather, time: o.time }); L.setOpen(!!o.open); document.querySelector('.lt-toast').classList.remove('on'); document.querySelector('.lt-hint').classList.add('gone'); }, o);
  if (shots) {
    await stage({ view: 'lite_shore', season: 'autumn', weather: 'moonlit', time: 21.5 });
    await sleep(1500); await H.ev("hogwarts.lite.spells.cast('lumina', hogwarts.engine.camera.ray(0.3, 0.62).dir)"); await sleep(1500); await H.click('spell:patronus'); await sleep(2300);
    await H.key('Space'); await H.ev("document.querySelector('.lt-frozen').style.display='none'"); await sleep(600);
    await shot('02_patronus_night'); await H.key('Space');
    await stage({ view: 'castle_entrance', season: 'autumn', weather: 'clear', time: 20.5 });
    await sleep(1200); await H.click('spell:lumos'); await H.click('spell:runes'); await sleep(4200);
    await shot('03_runes_lumos');
    await stage({ view: 'lake_low', season: 'summer', weather: 'partlycloudy', time: 19.6 });
    await sleep(1200); await H.click('spell:tempestas'); await sleep(1700);
    await H.key('Space'); await sleep(500); await shot('04_tempestas'); await H.key('Space');
    await stage({ view: 's5_year', season: 'winter', weather: 'aftersnow', time: 11, open: true });
    await sleep(600); await tab('views'); await sleep(3500); await shot('05_winter');
    await stage({ view: 'establishing', season: 'autumn', weather: 'clear', time: 21 });
    await H.ev("hogwarts.service('boats')?.fleet(8, 'boat_crossing', { lantern: true, startAt: 0.55 })");
    await sleep(1500); await H.click('spell:fireworks'); await sleep(3200);
    await H.key('Space'); await sleep(500); await shot('06_fireworks'); await H.key('Space');
  }
  await stage({ view: 'castle_south', season: 'autumn', weather: 'rain', time: 21 });
  await perf('castle_south, rainy night');
  await stage({ view: 'land_forest', season: 'summer', weather: 'partlycloudy', time: 13 });
  await perf('land_forest, day');

  const errs = await H.ev('hogwarts.getErrors()');
  check('no engine errors', !errs.length, errs);
  check('no console errors', !H.errors().length, H.errors());
  const missing = await H.ev('__lite.missing'); check('no missing files', !missing.length, missing);
  const ext = H.requests.filter((u) => !u.startsWith(H.url.split('?')[0])); check('no external requests', !ext.length, ext);
  report.warnings = H.b.logs.filter((l) => l.level === 'warning').map((l) => l.text.slice(0, 200));
} catch (e) { report.failures.push(String(e.stack || e)); console.log(e); }
finally { await H.close(); }
if (opt('json')) fs.writeFileSync(path.resolve(ROOT, opt('json')), JSON.stringify(report, null, 1));
console.log(`${report.checks - report.failures.length}/${report.checks} checks passed`);
process.exit(report.failures.length ? 1 : 0);
