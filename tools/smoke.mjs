#!/usr/bin/env node
// Full-world smoke test: loads every published module, visits a few places and fails on any module error.
//   node tools/smoke.mjs [--modules a,b] [--exclude a,b] [--out dir] [--timeout sec] [--live]
// --live boots without ?capture so deferred loading and time-sliced streaming are exercised too.
import fs from 'node:fs';
import path from 'node:path';
import { openCapture } from './capture.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', null), live = process.argv.includes('--live');
let fails = 0;
const check = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) fails++; };

const t0 = Date.now();
let cap;
try {
  cap = await openCapture({ width: 960, height: 540, modules: arg('modules'), exclude: arg('exclude'), quiet: true, timeout: +arg('timeout', 600), live, params: live ? 'notitle=1&view=establishing' : '' });
} catch (e) { console.error('FAIL world failed to load: ' + e.message); process.exit(1); }

const reported = new Set();
async function errors(where) {
  const errs = await cap.engineErrors();
  const fresh = errs.filter((e) => { const k = e.source + e.message.slice(0, 200); if (reported.has(k)) return false; reported.add(k); return true; });
  check(!fresh.length, `no errors ${where}`);
  for (const e of fresh.slice(0, 12)) console.error(`     [${e.source}] ${String(e.message).split('\n').slice(0, 6).join('\n       ')}`);
}

try {
  if (live) await cap.eval('hogwarts.engine.manual = true; hogwarts.service("gameplay")?.suspend?.(true); true');
  const L = await cap.eval('hogwarts.list()');
  console.log(`loaded ${L.modules.length} modules in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  check(L.modules.length > 0, 'modules loaded');
  if (!arg('modules') && !arg('exclude')) check(L.modules.length === L.available.length, `all ${L.available.length} published modules present`);
  for (const m of L.modules) check(m.state === 'running' && !m.error, `${m.id} running (${(m.initMs / 1000).toFixed(1)} s)${m.error ? ': ' + m.error : ''}`);
  await errors('during load');

  const has = (v) => L.viewpoints.includes(v);
  const stops = [
    { view: 'establishing', time: 14, weather: 'partlycloudy', season: 'autumn' },
    { view: 'courtyard', time: 12 },
    { view: 'great_hall', time: 19, stage: 'feast' },
    { view: 'stair_well', time: 10.5, stage: 'class_change' },
    { view: 'slytherin_common', time: 13 },
    { view: has('land_forest') ? 'land_forest' : 'west', time: 11 },
    { view: has('water_under_castle') ? 'water_under_castle' : 'lake', time: 13 },
    { view: 'lake', time: 17, weather: 'thunderstorm' },
    { view: 'front', time: 21, weather: 'blizzard', season: 'winter' },
  ];
  for (const { stage, ...st } of stops) {
    if (!has(st.view)) { check(false, `viewpoint '${st.view}' exists`); continue; }
    await cap.apply(st);
    if (stage) await cap.eval(`(() => { const n = hogwarts.service('npcs'); n?.releaseAll?.(); n?.stage?.(${JSON.stringify(stage)}); return true; })()`, 300000);
    await cap.eval('hogwarts.apply({ sim: 1 }); true', 300000);
    await cap.settle(12);
    // a frame that is uniformly black or white means something upstream broke
    const img = await cap.eval(`(async () => { const { data } = await hogwarts.engine.readback(); let s = 0, s2 = 0, n = 0; for (let i = 0; i < data.length; i += 4 * 97) { const v = (data[i] + data[i + 1] + data[i + 2]) / 3; s += v; s2 += v * v; n++; } const m = s / n; return { m, sd: Math.sqrt(Math.max(0, s2 / n - m * m)) }; })()`);
    check(img.m > 1 && img.m < 254 && img.sd > 1, `${st.view} renders (mean ${img.m.toFixed(0)}, sd ${img.sd.toFixed(0)})`);
    if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, st.view + '.jpg'), await cap.grab('jpeg', 85)); }
    await errors(`at ${st.view}`);
  }
  await cap.eval(`hogwarts.service('npcs')?.releaseAll?.(); true`);

  const S = await cap.stats();
  const on = (id) => L.modules.some((m) => m.id === id);
  check(S.drawCalls > 0 && S.triangles > 0 && S.vramMB > 0, `stats populated (${S.drawCalls} draws, ${S.vramMB} MB)`);
  if (on('characters')) check(S.npcs > 0, `npcs counted: ${S.npcs}`);
  if (on('characters-creatures')) check(S.animals > 0, `animals counted: ${S.animals}`);
  if (on('castle')) check(S.buildings > 0, `buildings counted: ${S.buildings}`);
  if (on('rendering')) check(S.particles > 0, `particles counted in a blizzard: ${S.particles}`);
  const bad = Object.entries(S.custom).filter(([, v]) => v === 'err').map(([k]) => k);
  check(!bad.length, 'stat providers healthy ' + bad.join(' '));

  for (const mode of ['wireframe', 'normals', 'depth', 'material', 'shadows', 'lod']) { await cap.apply({ debug: mode }); await cap.settle(2); }
  await cap.apply({ debug: 'none' });
  for (const l of L.debugLayers) {
    const n = JSON.stringify(l.name || l);
    await cap.eval(`hogwarts.debugLayer(${n}, true); true`); await cap.settle(1);
    // a layer whose builder throws switches itself off
    if (!(await cap.eval(`hogwarts.engine.renderer.debug.layers.get(${n}).enabled`))) check(false, `debug layer ${n} draws`);
    await cap.eval(`hogwarts.debugLayer(${n}, false); true`);
  }
  const stepped = await cap.eval(`(async () => { const c = hogwarts.engine.clock; c.freeze(true); const t = c.time; hogwarts.engine.frame(1 / 60); const held = c.time === t; await hogwarts.step(1); const d = c.time - t; c.freeze(false); return held && d > 0; })()`);
  check(stepped, 'freeze and single step');
  if (!arg('modules') && !arg('exclude')) {
    // without the discovery endpoint the fallback list must find the same modules and skip absent ones
    const fb = await cap.eval(`(async () => {
      const { ModuleHost } = await import('/src/engine/modules.js'), { FALLBACK_MODULES } = await import('/src/modules/manifest.js');
      const real = window.fetch; window.fetch = (u, o) => (String(u).includes('/__modules') ? Promise.resolve(new Response('', { status: 404 })) : real(u, o));
      const host = new ModuleHost({ gpu: {}, renderer: null });
      try { await host.load({ exclude: [...FALLBACK_MODULES], fallback: [...FALLBACK_MODULES, 'no-such-module'] }); } finally { window.fetch = real; }
      return host.available;
    })()`);
    const miss = L.available.filter((id) => !fb.includes(id));
    check(!miss.length && !fb.includes('no-such-module'), 'fallback module discovery ' + miss.join(' '));
  }
  await errors('in debug views');

  const end = await cap.eval('hogwarts.list().modules');
  const dead = end.filter((m) => m.state !== 'running');
  check(!dead.length, 'every module still running ' + dead.map((m) => m.id).join(' '));
  const thrown = cap.errors.filter((e) => e.level === 'exception');
  check(!thrown.length, 'no uncaught exceptions ' + thrown.slice(0, 5).map((e) => e.text).join('\n'));
} catch (e) { check(false, String(e.stack || e)); }
finally { await cap.close(); }
console.log(fails ? `${fails} FAILED` : 'full-world smoke test passed');
process.exitCode = fails ? 1 : 0;
