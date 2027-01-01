// GPU smoke test of engine features and failure isolation. `node tools/selftest-gpu.mjs [--out dir]`
import { openCapture } from './capture.mjs';
const oi = process.argv.indexOf('--out'), out = oi > 0 ? process.argv[oi + 1] : 'captures/selftest';
const cap = await openCapture({ width: 1280, height: 720, modules: '_selftest,_selftest_broken', params: 'manylights', quiet: true });
let fails = 0; const check = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) fails++; };
try {
  const r = await cap.eval(`(() => { const h = hogwarts, l = h.list(); return { mods: l.modules, ok: h.service('selftest')?.shaderOk, errs: h.getErrors() }; })()`);
  check(r.mods.find((m) => m.id === '_selftest')?.state === 'running', 'selftest module running');
  check(r.mods.find((m) => m.id === '_selftest_broken')?.state === 'failed', 'broken module isolated');
  check(r.ok, 'custom shader compiled');
  const unexpected = r.errs.filter((e) => e.source !== '_selftest_broken');
  check(!unexpected.length, 'no unexpected errors ' + unexpected.map((e) => e.message).join('\n'));
  await cap.shot({ view: 'selftest', time: 15, weather: 'clear', season: 'summer', sim: 3 }, `${out}/day.jpg`);
  const st = await cap.stats();
  check(st.lights >= 4000, `clustered lights active: ${st.lights}`);
  check(st.triangles > 1000 && st.drawCalls > 5, `draw stats ${st.drawCalls} draws ${st.triangles} tris`);
  check(st.particles > 50, `particles alive: ${st.particles}`);
  check(await cap.eval(`hogwarts.service('selftest').passCalls() > 0 && hogwarts.service('selftest').view.rendered`), 'custom pass + portal view ran');
  await cap.shot({ time: 22, season: 'winter' }, `${out}/night_winter.jpg`);
  for (const m of ['normals', 'depth', 'shadows', 'wireframe', 'lights', 'shelter', 'selftest']) await cap.shot({ debug: m, time: 15 }, ['normals', 'wireframe', 'shelter'].includes(m) ? `${out}/${m}.jpg` : null, { settle: 3 });
  await cap.apply({ debug: 'none', season: 'summer' });
  await cap.eval(`hogwarts.setCamera({ aperture: 1.4, focusDistance: 16, focalLength: 50 }); hogwarts.engine.camera.shutter = 0.5;`);
  await cap.shot({}, `${out}/dof.jpg`, { settle: 5 });
  // freeze semantics
  const f = await cap.eval(`(async () => { const h = hogwarts; h.freeze(true); const t = h.getState().simTime; await h.settle(5); const t1 = h.getState().simTime; await h.step(2); const t2 = h.getState().simTime; h.freeze(false); return [t, t1, t2]; })()`);
  check(f[0] === f[1] && f[2] > f[1], 'freeze holds sim time; step advances');
  const late = (await cap.engineErrors()).filter((e) => e.source !== '_selftest_broken');
  check(!late.length, 'no errors during run ' + late.map((e) => e.message).join('\n'));
} finally { await cap.close(); }
process.exitCode = fails ? 1 : 0;
