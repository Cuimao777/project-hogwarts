// Behavioural checks for the NPC simulation and public API.
// usage: node src/modules/characters/test/suite.mjs [--out file]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { makeSim, census, DEFAULT_DAY_LENGTH } from './harness.mjs';
import { createApi } from '../sim/api.js';
import { ANIMS, PROPS, OUTFITS, ARCHETYPES } from '../contract.js';

const out = []; const log = (s = '') => { out.push(s); console.log(s); };
let failed = 0;
const test = (name, fn) => { const t = performance.now(); try { const r = fn(); log(`ok    ${name}${r ? ' — ' + r : ''} (${(performance.now() - t).toFixed(0)} ms)`); } catch (e) { failed++; log(`FAIL  ${name}: ${e.stack || e}`); } };
const count = (sim, f) => sim.agents.reduce((n, a) => n + (f(a) ? 1 : 0), 0);
const sane = (sim) => { for (const a of sim.agents) { assert(Number.isFinite(a.x + a.y + a.z + a.yaw + a.speed), `bad transform on ${a.p.name} (${a.mode} ${a.goal})`); assert(ANIMS.includes(a.anim), 'anim ' + a.anim); assert(a.prop == null || PROPS.includes(a.prop), 'prop ' + a.prop); assert(OUTFITS.includes(a.outfit)); } };
const top = (sim, n = 6) => census(sim).split(' ').slice(0, n).join(' ');

const H = makeSim({ hour: 9.5 });
const { sim, world, events } = H;
const api = createApi(sim);
const jump = (h) => { H.step(0.05); H.run(0.3, 0.05); world.setTime(h); sim.flush(); return sim.stats.lastJumpMs; };

test('population is individually identified', () => {
  const P = sim.pop.people;
  assert(P.length >= 1000);
  assert.equal(new Set(P.map((p) => p.name)).size, P.length, 'unique names');
  for (const h of ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) for (let y = 1; y <= 7; y++) assert(P.some((p) => p.house === h && p.year === y));
  for (const r of ['professor', 'prefect', 'caretaker', 'gamekeeper', 'headmaster']) assert(P.some((p) => p.role === r), r);
  for (const p of P) { assert(ARCHETYPES.includes(p.appearance.archetype)); assert(p.haunts.length && p.home); }
  return `${P.length} people, ${sim.pop.staff.length} staff, ${P.filter((p) => p.role === 'prefect').length} prefects`;
});

test('time jumps repopulate plausibly', () => {
  const ms = [];
  ms.push(jump(3)); assert(count(sim, (a) => a.asleep) > 900, 'asleep at 3');
  ms.push(jump(7.75)); const b = count(sim, (a) => a.room === 'great_hall' && a.seated); assert(b > 250, 'breakfast ' + b);
  ms.push(jump(10)); const l = count(sim, (a) => a.task.act === 'lesson' && a.mode === 'act'); assert(l > 500, 'lessons ' + l);
  ms.push(jump(10.7)); const w = count(sim, (a) => a.mode === 'move'); assert(w > 100, 'class change ' + w);
  ms.push(jump(17)); const o = count(sim, (a) => !a.indoors); assert(o > 100, 'outdoors ' + o);
  ms.push(jump(22.5)); assert(count(sim, (a) => a.task.act === 'window' && a.mode === 'act') >= 1, 'window reader');
  sane(sim);
  assert(Math.max(...ms) < 1500);
  return `breakfast ${b}, lessons ${l}, walking at 10:42 ${w}, outdoors at 17:00 ${o}; worst ${Math.max(...ms).toFixed(0)} ms`;
});

test('same-day jumps reuse plans and held clocks use the default day', () => {
  jump(10); const a = sim.agents[300], plan = a.plan;
  jump(13); assert.equal(a.plan, plan, 'plan kept');
  const fresh = sim.sched.planFor(a.p, sim.dayCtx());
  assert.deepEqual(plan.map((b) => [b.act, b.place, b.start]), fresh.map((b) => [b.act, b.place, b.start]));
  const held = makeSim({ dayLength: 0, population: 60 });
  assert.equal(held.sim.secPerHour, DEFAULT_DAY_LENGTH / 24);
});

test('live jumps place the nearby crowd at once and the rest shortly after', () => {
  const L = makeSim({ hour: 9, live: true }), S = L.sim, A = createApi(S);
  const hall = S.places.get('great_hall');
  S.setCamera([hall.center[0], hall.center[1] + 2, hall.center[2] - 20], [0, 0, 1]);
  L.run(0.2, 1 / 60);
  L.world.setTime(13.2); L.step(1 / 60);
  assert(S.settling, 'distant people deferred');
  const seated = count(S, (a) => a.room === 'great_hall' && a.seated);
  assert(seated > 150, 'hall filled on the first frame: ' + seated);
  const c = A.census(); assert(c.byPlace.great_hall >= seated && c.walking > 0, 'census covers everyone');
  const far = S.agents.find((a) => a.pend); assert(A.get(far.id).activity && !far.pend, 'get places one person');
  assert.equal(A.list({ role: 'caretaker', limit: 1 }).length, 1);
  let n = 0; while (S.settling && n++ < 1500) L.step(1 / 60);
  assert(!S.settling && !S.agents.some((a) => a.pend || !a.task), 'everyone placed');
  sane(S);
  // staging completes placement immediately
  L.run(0.2, 1 / 60); L.world.setTime(16); L.step(1 / 60);
  const h = A.stage('feast'); assert(h.ok && h.count > 300 && !S.settling && !S.agents.some((a) => a.pend));
  L.run(0.2, 1 / 60); L.world.setTime(18); L.step(1 / 60);
  assert(!S.settling && h.count > 300, 'jumps during a staged scene are immediate');
  h.release();
  L.run(0.2, 1 / 60); L.world.setTime(10.6);
  const h2 = A.stage('class_change'); assert(h2.ok && !S.settling && !S.pendingJump); h2.release();
  // a jump into another day, then a season change and rain under the per-frame allowance
  L.run(0.2, 1 / 60); L.world.day = 1; L.world.setTime(16.9); L.step(1 / 60);
  S.setCamera([92, 66, -20], [0, 0, 1]);
  assert(A.query([92, 64, -12], 60).length > 0, 'queries elsewhere place people on demand');
  let m = 0; while (S.settling && m++ < 1500) L.step(1 / 60);
  assert(!S.settling && !S.agents.some((a) => a.pend || !a.task || a.planDay !== 1), 'everyone placed on the new day');
  L.run(1.5, 1 / 30); L.world.setSeason('spring'); L.step(1 / 30);
  for (let k = 0; k < 15 && count(S, (a) => a.planStale) > 50; k++) L.run(1, 1 / 30);
  assert(count(S, (a) => a.planStale) < 100, 'replanning after a season change completes');
  L.world.setWeather('rain', 0); L.run(4, 1 / 30);
  assert(!S.rainQ && count(S, (a) => a.task?.flee) > 20, 'rain reaction completes'); sane(S);
  L.world.setWeather('clear', 0); L.run(1, 1 / 30);
  // filmed or offline frames place everyone at once
  S.mustSync = () => true; L.world.setTime(10.6); L.step(1 / 60);
  assert(!S.settling && !S.agents.some((a) => a.pend || !a.task)); S.mustSync = null;
  return `${seated} seated at once, all placed after ${n} frames`;
});

test('API', () => {
  jump(16.8);
  const n = api.nearest([92, 64, -12]); assert(n && n.id > 0 && n.name && n.position.length === 3 && n.forward && n.state && n.goal);
  assert.equal(api.get(n.id).name, n.name);
  assert(api.query(n.position, 30).length > 0);
  assert(api.list({ house: 'slytherin', year: 3 }).length > 10);
  const s = api.getSchedule(n.id); assert(s.length > 5 && s[0].start === 0 && s[s.length - 1].end === 24);
  assert(api.getSchedule(n.id, 1).length > 3);
  const I = api.inspect(n.id); for (const k of ['schedule', 'memory', 'friends', 'rivals', 'goal', 'haunts', 'personality', 'appearance', 'sleep', 'meal', 'timetable', 'reactions']) assert(k in I, k);
  JSON.stringify(I);
  const prof = api.inspect('deputy'); assert(Object.values(prof.timetable).flat().some((x) => x.place), 'teacher timetable');
  const o = [n.position[0], n.position[1] + 1.2, n.position[2] - 3];
  assert(api.pick(o, [0, -0.05, 1]));
  assert(api.talk(n.id));
  assert(api.density(n.position, 30) > 0);
  assert(api.follow(n.id)); assert.equal(api.following, n.id); api.follow(null);
  assert(api.sendTo(n.id, 'entrance_hall')); H.run(2);
  log('\n' + api.inspect(sim.agents.find((a) => a.p.team).id).text + '\n');
  return I.goal;
});

test('staging', () => {
  jump(14);
  const res = [];
  for (const s of api.stages) { const h = api.stage(s, { position: [18, 70, -20] }); assert(h.ok && h.count > 0, s); H.run(1.5); sane(sim); res.push(`${s}:${h.count}`); if (s === 'feast') assert(count(sim, (a) => a.room === 'great_hall' && a.seated) > 300); h.release(); assert(!h.active); }
  const h = api.stage('feast'); jump(20); assert(h.count > 300, 'survives a time jump'); h.release();
  assert(!sim.agents.some((a) => a.stage));
  return res.join(' ');
});

test('crowd reactions', () => {
  jump(16.9);
  const c = [92, 64, -12]; sim.setCamera([92, 66, -20], [0, 0, 1]); H.run(0.5);
  const r = [];
  for (const kind of ['lookup', 'cheer', 'gather', 'flee']) { const n = api.react(kind, kind === 'lookup' ? [92, 120, 20] : c, kind === 'lookup' ? 120 : 40); H.run(3); assert(n > 0, kind); r.push(`${kind}:${n}`); H.run(35, 0.25); }
  sane(sim);
  return r.join(' ');
});

test('sudden rain', () => {
  jump(16.9); H.run(1);
  const before = count(sim, (a) => !a.indoors && a.mode === 'act');
  world.setWeather('rain', 3); H.run(6);
  const run = count(sim, (a) => a.task?.flee), sh = count(sim, (a) => a.shield);
  assert(run > 20 && sh > 5, `run ${run} shield ${sh}`);
  H.run(60, 0.25); sane(sim);
  const after = count(sim, (a) => !a.indoors && a.mode === 'act');
  assert(after < before * 0.6, `${before} -> ${after}`);
  world.setWeather('clear', 0); H.run(3);
  assert(!sim.raining);
  return `${run} ran for cover, ${sh} shields; outdoors ${before} -> ${after}`;
});

test('seasons, weekends and snow', () => {
  const r = [];
  for (const [season, day] of [['winter', 1], ['spring', 5], ['summer', 4], ['autumn', 6], ['winter', 5]]) {
    world.day = day; world.setSeason(season); jump(12); H.run(1); jump(16.8); H.run(2); sane(sim);
    r.push(`${season}/${day}: out ${count(sim, (a) => !a.indoors)}`);
    if (day === 5) { jump(12); assert(count(sim, (a) => a.fl) >= 10, 'match flyers'); }
  }
  world.day = 2; world.setSeason('winter'); world.overrides.snowCover = 1; jump(10.55);
  sim.setCamera([92, 66, -12], [0, 0, 1]); const h = api.stage('courtyard'); H.run(10, 1 / 30); h.release();
  assert(sim.stats.footprints > 0, 'footprints');
  delete world.overrides.snowCover; world.setSeason('autumn'); world.day = 0; jump(9);
  return r.join(', ') + `, footprints ${sim.stats.footprints}`;
});

test('heavy time-lapse', () => {
  const r = [];
  for (const dl of [300, 48, 10, 3]) {
    world.dayLength = dl; const t = performance.now(); H.run(20, 1 / 30); sane(sim);
    r.push(`${dl}s/day L${sim.lapse} ${((performance.now() - t) / 600).toFixed(2)}ms`);
    world.dayLength = 0; const L = sim.lapse; H.run(0.5, 1 / 30); if (L >= 2) assert.equal(sim.lapse, L, 'pause holds');
  }
  world.dayLength = DEFAULT_DAY_LENGTH; H.run(1, 1 / 30); assert.equal(sim.lapse, 0); assert(!sim.agents.some((a) => a.task?.lapse));
  // scripted lapse through setTime every frame
  world.dayLength = 0; let hr = world.hour; const j0 = sim.stats.jumps;
  for (let i = 0; i < 300; i++) { hr = (hr + 0.05) % 24; world.setTime(hr); H.step(1 / 30); }
  assert(sim.stats.jumps - j0 <= 2, 'stream treated as jumps'); assert(sim.lapse >= 2);
  H.run(3, 1 / 30); assert.equal(sim.lapse, 0); sane(sim);
  world.dayLength = DEFAULT_DAY_LENGTH;
  return r.join(', ');
});

test('watched characters are not teleported', () => {
  jump(10.3);
  const who = sim.agents.filter((a) => a.task.act === 'lesson' && a.mode === 'act').filter((_, i) => i % 97 === 0);
  for (const a of who) a.followed = true;
  const prev = who.map((a) => [a.x, a.y, a.z, a.hidden]); let worst = 0;
  H.run(world.dayLength / 6, 0.2, () => who.forEach((a, i) => { const p = prev[i]; const d = Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]); if (!a.hidden && !p[3] && !a.fl && d > worst) worst = d; prev[i] = [a.x, a.y, a.z, a.hidden]; }));
  for (const a of who) a.followed = false;
  assert(worst < 4, 'jump of ' + worst);
  return `${who.length} followed for 4 h, largest step ${worst.toFixed(2)} m`;
});

test('setPopulation', () => {
  const name = api.get(100).name;
  const t = performance.now(); assert.equal(api.setPopulation(2000), 2000); const ms = performance.now() - t;
  assert.equal(api.get(100).name, name, 'identities persist');
  H.run(5); sane(sim);
  api.setPopulation(0); H.run(1); api.stage('feast').release(); api.stage('class_change').release(); api.stage('courtyard').release();
  api.setPopulation(50); H.run(2); sane(sim);
  api.setPopulation(1040);
  return `2000 in ${ms.toFixed(0)} ms`;
});

test('external seats are used', () => {
  const room = H.W.plan.room('charms_classroom');
  const seats = Array.from({ length: 30 }, (_, i) => ({ pos: [room.center[0] - 3 + (i % 6), room.y, room.center[1] - 2 + Math.floor(i / 6)], yaw: 0, kind: 'chair', height: 0.5 }));
  const G = makeSim({ hour: 10, population: 300, services: { interiors: { isBuilt: () => true, getSeats: (id) => (id === room.id ? seats : []), getSpawnPoints: (id) => (id === room.id ? [{ pos: [room.center[0], room.y, room.center[1] + 4], yaw: 3, teacher: true }] : []) } } });
  G.sim.staging.stage('lesson', { room: room.id });
  const n = count(G.sim, (a) => a.room === room.id && a.seated && a.seatHeight === 0.5);
  assert(n > 0);
  return `${n} seated`;
});

test('creature hooks', () => {
  jump(23);
  const c = sim.agents.find((a) => a.p.role === 'caretaker');
  const r = sim.plan.room('entrance_hall');
  events.emit('creature:alert', { kind: 'cat', position: [r.center[0], r.y, r.center[1]] });
  H.run(2);
  const alerted = /Investigating/.test(c.goal);
  jump(16.9);
  const o = sim.agents.find((a) => !a.indoors && a.mode === 'act' && !a.hidden && !a.room);
  events.emit('squid:appear', { position: [o.x + 40, o.y, o.z], mode: 'surface' });
  const n = count(sim, (a) => a.react?.kind === 'watch');
  assert(n > 0, 'onlookers');
  H.run(12); sane(sim);
  return `${n} onlookers, caretaker ${alerted ? 'investigating' : 'out of range'}`;
});

log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
const i = process.argv.indexOf('--out'); if (i > 0) fs.writeFileSync(process.argv[i + 1], out.join('\n'));
process.exitCode = failed ? 1 : 0;
void events; void top;
