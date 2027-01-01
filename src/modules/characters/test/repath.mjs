// Disables a busy staircase mid-flow and checks that students wait, grumble or detour and still arrive.
// usage: node src/modules/characters/test/repath.mjs [--out file]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { makeSim } from './harness.mjs';

const out = []; const log = (s = '') => { out.push(s); console.log(s); };
const H = makeSim({ hour: 10.5, allEvents: true, viewAll: true });
const { sim, W } = H;
sim.setCamera([18, 80, -20], [0, 0, 1]);
sim.staging.stage('class_change', { count: 300 });
H.run(1, 0.1);

// busiest stair edge ahead of walkers
const use = new Map();
for (const a of sim.agents) {
  if (a.mode !== 'move' || !a.route) continue;
  const r = a.route;
  for (let k = 0; k < r.edges.length; k++) { const e = r.edges[k]; if (e.stair && r.edgeStart[k] > a.s + 4 && r.edgeStart[k] < a.s + 80) use.set(e, (use.get(e) || 0) + 1); }
}
const [edge] = [...use].sort((a, b) => b[1] - a[1])[0];
log(`Busiest stair ahead of walkers: ${edge.id} (${edge.stair.name}, ${edge.kind}) with ${use.get(edge)} students approaching`);

const affected = sim.agents.filter((a) => a.mode === 'move' && a.route && a.route.edges.includes(edge) && a.route.edgeStart[a.route.edges.indexOf(edge)] > a.s + 1)
  .map((a) => ({ a, route: a.route, dest: a.dest, before: a.route.len - a.s, task: a.task }));
const says0 = H.log.says.length, st0 = { ...sim.stats };
W.nav.setEdgeEnabled(edge.id, false, 'moving');
H.step(0.1);
const choices = {};
for (const f of affected) { f.choice = f.a.blockChoice; choices[f.choice] = (choices[f.choice] || 0) + 1; }
log(`Disabled ${edge.id}. ${affected.length} students affected. Reactions: ${JSON.stringify(choices)}`);
assert(affected.length > 5, 'expected several affected students');

// trace the closest student of each kind
const gap = (f) => f.route.edgeStart[f.route.edges.indexOf(edge)] - f.a.s;
const sample = ['wait', 'grumble', 'detour'].map((c) => affected.filter((f) => f.choice === c).sort((p, q) => gap(p) - gap(q))[0]).filter(Boolean);
const trace = new Map(sample.map((f) => [f, []]));
let crossed = 0;
const watch = (sec) => H.run(sec, 0.1, () => {
  for (const f of affected) {
    const a = f.a;
    if (!f.done && a.task !== f.task) f.done = true;
    if (!f.done && a.mode === 'act') f.done = true;
    if (a.route && a.route !== f.route && a.route.edges.includes(edge) && !edge.open) crossed++;
    const tr = trace.get(f);
    if (tr) { const s = `${a.state}: ${a.goal}`; if (tr[tr.length - 1]?.s !== s && tr.length < 8) tr.push({ s, t: sim.time }); }
  }
});
watch(12);
const waiting = affected.filter((f) => f.a.state === 'waiting').length;
const rerouted = affected.filter((f) => f.a.repaths > 0).length;
log(`After 12 s: ${rerouted} rerouted, ${waiting} waiting at the stair.`);
const ex = affected.find((f) => f.a.route && f.a.route !== f.route && f.a.repaths);
if (ex) {
  const names = (r) => r.edges.filter((e) => e.stair).map((e) => e.stair.key || e.stair.id).join(' > ');
  log(`Example ${ex.a.p.name}:\n  before: ${names(ex.route)}\n  after:  ${names(ex.a.route)}`);
}
watch(30);
log(`After 42 s: ${affected.filter((f) => f.a.repaths > 0).length}/${affected.length} rerouted, ${affected.filter((f) => f.done).length} arrived.`);
W.nav.setEdgeEnabled(edge.id, true, 'open');
watch(150);
const arrived = affected.filter((f) => f.done).length;
log(`After re-enabling and 150 s more: ${arrived}/${affected.length} reached their destination.`);
for (const [f, tr] of trace) { log(`\n${f.a.p.name} [${f.choice}] (${f.a.p.nature})`); for (const e of tr) log(`  t=${e.t.toFixed(1)}  ${e.s}`); }
const said = H.log.says.slice(says0).filter((s) => ['grumble', 'wait', 'detour', 'secret', 'stuck'].includes(s.kind));
log(`\nnpc:say lines (${said.length}):`); for (const s of said.slice(0, 10)) log(`  ${s.name} (${s.kind}): "${s.text}"`);
log(`\nstats: repaths=${sim.stats.repaths - st0.repaths} waits=${sim.stats.waits - st0.waits} grumbles=${sim.stats.grumbles - st0.grumbles} detours=${sim.stats.detours - st0.detours}`);
assert.equal(crossed, 0, 'no new route may use the disabled edge');
assert(rerouted > 0, 'expected reroutes');
assert(arrived > affected.length * 0.8, 'most students should arrive');

// second scenario: a moving stair that comes back while students wait
const use2 = new Map();
for (const a of sim.agents) { if (a.mode !== 'move' || !a.route) continue; const r = a.route; for (let k = 0; k < r.edges.length; k++) { const e = r.edges[k]; if (e.stair && r.edgeStart[k] > a.s + 2 && r.edgeStart[k] < a.s + 15) use2.set(e, (use2.get(e) || 0) + 1); } }
const e2 = [...use2].sort((a, b) => b[1] - a[1])[0]?.[0];
if (e2) {
  W.nav.setEdgeEnabled(e2.id, false, 'moving'); H.run(8, 0.1);
  const w = sim.agents.filter((a) => a.hold?.kind === 'wait');
  W.nav.setEdgeEnabled(e2.id, true, 'open'); H.run(1.5, 0.1);
  log(`\nSecond case ${e2.id}: ${w.length} waited; ${w.filter((a) => a.mode !== 'hold').length} resumed when the stair returned.`);
}
log('\nPASS');
const i = process.argv.indexOf('--out'); if (i > 0) fs.writeFileSync(process.argv[i + 1], out.join('\n'));
