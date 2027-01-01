// Node-side validation of the master plan, terrain, nav and collision. `npm test`
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createWorld } from '../src/world/index.js';
import { WorldState, DEFAULT_DAY_LENGTH } from '../src/engine/worldState.js';
import { FALLBACK_MODULES, CORE_MODULES } from '../src/modules/manifest.js';
import { discoverModules, ROOT } from './server.mjs';

const t0 = performance.now();
const { plan, terrain, nav, collision } = createWorld({ emit() {} });
console.log(`world built in ${(performance.now() - t0).toFixed(0)} ms`);
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL', msg); } };

const required = ['great_hall', 'entrance_hall', 'stair_well', 'kitchens', 'potions_classroom', 'dungeon_classroom_1', 'dada_classroom', 'charms_classroom', 'runes_classroom',
  'library', 'restricted_section', 'headmaster_office', 'hospital_wing', 'gryffindor_common', 'slytherin_common', 'ravenclaw_common', 'hufflepuff_common',
  'ror_corridor', 'owlery', 'astronomy_deck', 'belfry', 'cellars', 'hero_study', 'divination_classroom'];
for (const id of required) {
  check(plan.room(id), `room ${id} exists`);
  const p = nav.findPath('ext:front_steps', id);
  check(p, `path to ${id}`);
}
for (const id of ['keep', 'astronomy_tower', 'gryffindor_tower', 'ravenclaw_tower', 'west_tower', 'bell_tower', 'great_hall']) check(plan.building(id), `building ${id}`);
for (const id of ['greenhouses', 'quidditch_pitch', 'hagrid_hut', 'whomping_willow']) { check(plan.grounds[id], id); check(nav.findPath('ext:front_steps', 'ext:' + id), `path to ${id}`); }
check(nav.findPath('ext:front_steps', 'ext:hogsmeade'), 'path to hogsmeade');
check(nav.findPath('ext:harbour_landing', 'entrance_hall'), 'harbour to entrance');
check(plan.findRooms({ kind: 'attic' }).length > 0, 'attics');
check(plan.findRooms({ kind: 'dorm' }).length >= 28, 'dorms');
check(plan.stairs.length === 142, '142 stairs');
check(new Set(plan.stairs.map((s) => s.id)).size === 142, 'unique stair ids');

// unreachable rooms
const seen = new Set(['entrance_hall']), q = ['entrance_hall'];
while (q.length) for (const { node } of nav.neighbors(q.pop())) if (!seen.has(node.id)) { seen.add(node.id); q.push(node.id); }
const lost = plan.rooms.filter((r) => !r.magical && !seen.has(r.id));
check(lost.length === 0, `unreachable rooms: ${lost.slice(0, 10).map((r) => r.id)} (${lost.length})`);

// tallest tower
const top = (b) => Math.max(b.apexY, ...plan.buildings.filter((t) => t.parent === b.id).map((t) => t.apexY));
const ranked = plan.buildings.filter((b) => !b.parent).sort((a, b) => top(b) - top(a));
check(ranked[0].id === 'astronomy_tower', 'astronomy tower tallest: ' + ranked.slice(0, 3).map((b) => b.id));

// geometry sanity
for (const w of plan.windows.filter((w) => w.tags.includes('underwater'))) {
  check(w.pos[1] + w.height / 2 < plan.waterLevel, `${w.id} below water`);
  const g = terrain.heightAt(w.pos[0] + w.normal[0] * 4, w.pos[2] + w.normal[2] * 4);
  check(g < w.sill, `${w.id} not buried (terrain ${g.toFixed(1)})`);
}
for (const w of plan.windows.filter((w) => w.room === 'hufflepuff_common' || w.hero)) {
  const g = terrain.heightAt(w.pos[0] + w.normal[0] * 4, w.pos[2] + w.normal[2] * 4);
  check(g < w.pos[1], `${w.id} clear of terrain (${g.toFixed(1)} vs ${w.pos[1]})`);
}
for (const b of plan.buildings) if (b.tier !== 'minor' && !b.underground && b.baseY >= plan.G - 1 && b.foundationY < b.baseY) {
  const g = terrain.heightAt(...b.center); check(g > b.baseY - 12, `${b.id} stands on ground (${g.toFixed(1)})`);
}
for (const r of plan.rooms) if (r.underground && r.floor <= -2 && r.building !== 'slytherin_vault') { const g = terrain.heightAt(...r.center); check(g > r.y + r.height, `${r.id} is underground (${g.toFixed(1)})`); }
for (const p of plan.boatRoute.path.slice(0, -1)) check(terrain.heightAt(p[0], p[2]) < -1, `boat route wet at ${p}`);
const m = plan.harbour.mouth;
check(terrain.heightAt(m.pos[0] - m.dir[0] * 15, m.pos[2] - m.dir[2] * 15) < 0, 'water outside harbour mouth');
check(terrain.heightAt(m.pos[0] + m.dir[0] * 25, m.pos[2] + m.dir[2] * 25) > 15, 'cliff behind harbour mouth');
check(plan.roomAt(plan.anchor('great_hall_center').pos.map((v, i) => v + (i === 1 ? 2 : 0)))?.id === 'great_hall', 'roomAt');

// dynamic nav
const mv = plan.stairs.find((s) => s.moving);
const before = nav.findPath(mv.a, mv.b);
nav.setEdgeEnabled(`${mv.id}.0`, false, 'moving');
check(!nav.isPathValid(before) || !before.edges.some((e) => e.stairId === mv.id), 'path invalidation');
check(nav.findPath(mv.a, mv.b), 'reroute around moving stair');
nav.setEdgeEnabled(`${mv.id}.0`, true);

// collision
const c = collision.addBox([5000, 0, 5000], [2, 1, 2], { dynamic: true });
collision.addRamp([5010, 0, 5000], [5020, 5, 5000], 3);
check(Math.abs(collision.groundHeight(5015, 5000, 10) - 2.5) < 0.01, 'ramp height');
const hit = collision.raycast([4990, 0, 5000], [1, 0, 0], 50, { terrain: false });
check(hit && Math.abs(hit.distance - 8) < 1e-3, 'raycast box');
const body = { position: [5000, 1, 5000], velocity: [0, 0, 0] };
collision.moveCharacter(body, 0.016); collision.move(c, [5001, 0.5, 5000]); collision.moveCharacter(body, 0.016);
check(Math.abs(body.position[0] - 5001) < 1e-6 && Math.abs(body.position[1] - 1.5) < 1e-6, 'moving platform carry');

// terrain cutting through a built cellar must not lift walkers off its floor
{
  let spot = null;
  for (const r of plan.rooms) {
    if (r.virtual || r.outdoor || r.magical || spot) continue;
    for (let u = -0.8; u <= 0.8 && !spot; u += 0.2) for (let v = -0.8; v <= 0.8 && !spot; v += 0.2) {
      const p = plan.pointInRoom(r, u, v), t = terrain.heightAt(p[0], p[2]);
      if (t > r.y + 0.3 && t < r.y + r.height - 0.5 && plan.roomAt(p[0], r.y + 0.3, p[2]) === r) spot = { r, p, t };
    }
  }
  check(spot, 'a room pierced by terrain exists');
  if (spot) {
    const { r, p, t } = spot, maxY = t + 0.5;
    check(Math.abs(collision.groundHeight(p[0], p[2], maxY) - t) < 1e-6, 'unbuilt cellar keeps terrain');
    const fl = collision.addBox([p[0], r.y - 0.25, p[2]], [1, 0.25, 1]);
    const g = collision.groundAt(p[0], p[2], maxY);
    check(g.collider === fl && Math.abs(g.y - r.y) < 1e-6, `built floor wins over terrain in ${r.id}`);
    check(Math.abs(collision.groundAt(p[0], p[2], maxY, { terrain: true }).y - t) < 1e-6, 'terrain:true opts out');
    check(Math.abs(collision.groundHeight(p[0], p[2]) - t) < 1e-6, 'unbounded query keeps terrain');
    collision.remove(fl);
  }
  const o = plan.anchor('hogsmeade').pos, ot = terrain.heightAt(o[0], o[2]);
  const under = collision.addBox([o[0], ot - 3, o[2]], [1, 0.25, 1]);
  check(Math.abs(collision.groundHeight(o[0], o[2], ot + 1) - ot) < 1e-6, 'outdoor terrain unaffected by buried colliders');
  collision.remove(under);
}

// day length
{
  const W = new WorldState({ emit() {} });
  check(W.dayLength === 4800 && DEFAULT_DAY_LENGTH === 4800, 'default day length is 4800 s');
  const h0 = W.totalHours; for (let i = 0; i < 200; i++) W.update(1, i);
  check(Math.abs(W.totalHours - h0 - 1) < 1e-6, 'one in-world hour lasts 200 s');
  let ev = 0; const Q = new WorldState({ emit: (t) => { if (t === 'season:changed') ev++; } });
  Q.setSeason('spring', { quiet: true }); Q.setSeason('winter', { quiet: true });
  check(ev === 0 && Q.seasonName === 'winter', 'quiet season change');
  Q.setSeason('summer'); check(ev === 1, 'season change event');
  const a = Q.strike({ seed: 7 }).seed, b = Q.strike({ seed: 7, strokes: [[0, 0.5, 0.2]] });
  check(a === b.seed && b.strokes.length === 1 && Math.abs(b.flash - 0.5) < 1e-6, 'seeded strike with custom strokes');
}

// modules: fallback list covers everything published, and every entry point parses
{
  const mods = await discoverModules();
  check(mods.length > 0, 'modules discovered');
  for (const id of mods) check(FALLBACK_MODULES.includes(id), `FALLBACK_MODULES lists '${id}' (src/modules/manifest.js)`);
  for (const id of [...CORE_MODULES, 'gameplay-cinema', 'gameplay-letter', 'gameplay-voice', 'gameplay-touch']) check(FALLBACK_MODULES.includes(id), `FALLBACK_MODULES lists '${id}'`);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  const files = [path.join(ROOT, 'src/main.js'), ...walk(path.join(ROOT, 'src/engine')), ...walk(path.join(ROOT, 'src/world')), ...mods.map((id) => path.join(ROOT, 'src/modules', id, 'index.js'))];
  const vm = await import('node:vm');
  if (vm.SourceTextModule) {
    for (const f of files) { try { new vm.SourceTextModule(fs.readFileSync(f, 'utf8'), { identifier: f }); } catch (e) { check(false, `${path.relative(ROOT, f)}: ${e.message}`); } }
  } else {
    const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', `const vm=require('vm'),fs=require('fs');for(const f of JSON.parse(fs.readFileSync(0,'utf8'))){try{new vm.SourceTextModule(fs.readFileSync(f,'utf8'))}catch(e){console.log(f+': '+e.message)}}`], { input: JSON.stringify(files), encoding: 'utf8' });
    for (const l of (r.stdout || '').split('\n').filter(Boolean)) check(false, 'syntax ' + l);
  }
  // no movement binding may sit on Ctrl
  for (const f of [path.join(ROOT, 'src/engine/flyCamera.js'), ...walk(path.join(ROOT, 'src/modules/gameplay'))]) check(!/down\([^)]*Control(Left|Right)/.test(fs.readFileSync(f, 'utf8')), `${path.relative(ROOT, f)} binds Ctrl`);
}

await (await import('./selftest-cache.mjs')).cacheChecks(check);

const gh = nav.findPath('gryffindor_common', 'great_hall');
console.log({ buildings: plan.buildings.length, major: plan.buildings.filter((b) => b.tier !== 'minor').length, rooms: plan.rooms.length, named: plan.rooms.filter((r) => r.named).length,
  doors: plan.doors.length, windows: plan.windows.length, stairs: plan.stairs.length, moving: plan.stairs.filter((s) => s.moving).length, navNodes: nav.nodes.size, navEdges: nav.edges.size,
  anchors: Object.keys(plan.anchors).length, viewpoints: Object.keys(plan.viewpoints).length, gryffindorToHall: gh && Math.round(gh.length) + 'm' });
console.log(fails ? `${fails} FAILED` : 'all checks passed');
process.exitCode = fails ? 1 : 0;
