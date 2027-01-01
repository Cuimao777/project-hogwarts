// Follows several students through a full school day and logs every change of state.
// usage: node src/modules/characters/test/day.mjs [--daylength 4800] [--day 0] [--season autumn] [--follow] [--out file]
import fs from 'node:fs';
import { makeSim, census, DEFAULT_DAY_LENGTH } from './harness.mjs';
import { fmtHour } from '../sim/util.js';
import { PERIODS } from '../sim/schedule.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const dayLength = +arg('daylength', DEFAULT_DAY_LENGTH), day = +arg('day', 0), season = arg('season', 'autumn');
const followAll = process.argv.includes('--follow');
const out = [];
const log = (s = '') => { out.push(s); console.log(s); };

const H = makeSim({ hour: 5, day, dayLength, season });
const sim = H.sim;
const houses = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'];
const tracked = houses.map((h, i) => sim.agents.find((a) => a.p.house === h && a.p.year === [1, 3, 5, 4][i] && !a.p.reader && a.plan.some((b) => b.act === 'lesson' || b.act === 'flying')) || sim.agents.find((a) => a.p.house === h && a.p.year));
const seeker = sim.agents.find((a) => a.p.position === 'seeker' && a.plan.some((b) => b.act === 'quidditch' || b.act === 'match'));
if (seeker) tracked.push(seeker);
const prof = sim.agents.find((a) => a.p.key === 'deputy'); tracked.push(prof);
if (followAll) { for (const a of tracked) { a.followed = true; a.seen = true; } sim.repopulate(); }

log(`# Full-day trace  dayLength=${dayLength}s  weekday=${day}  season=${season}  ${followAll ? '(tracked agents observed: real walking pace)' : '(tracked agents unobserved)'}`);
log(`population ${sim.agents.length}, init ${H.initMs.toFixed(0)} ms, repopulate ${sim.stats.lastJumpMs.toFixed(0)} ms\n`);

const T = tracked.map((a) => ({ a, last: '', lines: [], acts: new Set(), walk: 0, still: 0, maxJump: 0, px: a.x, py: a.y, pz: a.z }));
for (const t of T) {
  const p = t.a.p;
  log(`## ${p.name} — ${p.house || ''} ${p.year ? 'year ' + p.year : ''} ${p.title} (${p.nature})`);
  log('plan: ' + t.a.plan.map((b) => `${fmtHour(b.start)} ${b.label} @${b.place}`).join(' | '));
}
log('');
const end = sim.absHour + 24, dt = dayLength > 3000 ? 0.25 : 0.2;
let nextCensus = sim.absHour + 1, t0 = performance.now(), steps = 0;
const seenActs = {};
// punctuality: who is in class 10 minutes after each opening bell
const punct = []; let walkSum = 0, samples = 0, nextBell = 0;
while (sim.absHour < end) {
  H.step(dt); steps++;
  if (steps % 20 === 0 && sim.hour >= 7 && sim.hour < 21) { walkSum += sim.stats.moving / sim.agents.length; samples++; }
  if (nextBell < PERIODS.length && sim.day === day && sim.hour >= PERIODS[nextBell][0] + 1 / 6) {
    let due = 0, there = 0;
    for (const a of sim.agents) { const b = a.plan?.find((q) => q.act === 'lesson' && q.period === nextBell); if (!b) continue; due++; if (a.mode === 'act' && a.task?.block === b) there++; }
    if (due) punct.push(`${fmtHour(PERIODS[nextBell][0])} ${there}/${due} (${((100 * there) / due).toFixed(0)}%)`);
    nextBell++;
  }
  for (const t of T) {
    const a = t.a;
    const moving = a.mode === 'move' || a.mode === 'path' || a.mode === 'hold';
    const key = moving ? `-> ${a.goal}` : `${a.state} @ ${a.place?.id} : ${a.goal}`;
    if (moving) t.walk += dt; else { t.still += dt; t.acts.add(a.task?.act); }
    const j = Math.hypot(a.x - t.px, a.y - t.py, a.z - t.pz); if (!a.hidden && j > t.maxJump && a.mode !== 'fly') t.maxJump = j;
    t.px = a.x; t.py = a.y; t.pz = a.z;
    if (key !== t.last) {
      t.last = key;
      if (!(moving && t.a.task?.stroll)) t.lines.push(`  ${fmtHour(sim.hour)}  ${moving ? 'WALK ' : '     '}${key}${moving ? '' : `  [${a.anim}${a.seated ? ', seated' : ''}${a.hidden ? ', out of sight' : ''}]`}`);
    }
  }
  if (sim.absHour >= nextCensus) {
    nextCensus += 1;
    for (const a of sim.agents) if (a.task && a.mode !== 'move') seenActs[a.task.act] = (seenActs[a.task.act] || 0) + 1;
    const hall = sim.agents.filter((a) => a.room === 'great_hall' && a.seated).length;
    const outside = sim.agents.filter((a) => !a.indoors && !a.hidden).length;
    log(`[${fmtHour(sim.hour)}] hall=${hall} outdoors=${outside} | ${census(sim)}`);
  }
}
const ms = performance.now() - t0;
for (const t of T) {
  log(`\n## ${t.a.p.name} (${t.a.p.house}, ${t.a.p.title})`);
  for (const l of t.lines) log(l);
  log(`  time walking ${(100 * t.walk / (t.walk + t.still)).toFixed(0)}%, distance ${(t.a.odo / 1000).toFixed(2)} km, largest single-step move ${t.maxJump.toFixed(1)} m`);
  log(`  activities done: ${[...t.acts].join(', ')}`);
  log(`  memory: ${t.a.memory.map((m) => `${fmtHour(m.t)} ${m.text}`).join('; ')}`);
}
log(`\nbells: ${H.log.bells.map((b) => `${fmtHour(b.hour)} ${b.kind}`).join(', ')}`);
log(`activities observed across the school: ${Object.keys(seenActs).sort().join(', ')}`);
log(`events: ${JSON.stringify(H.log.counts)}`);
log(`in class 10 min after the bell: ${punct.join(', ') || 'no lessons'}; average share of the school walking 07:00-21:00: ${((100 * walkSum) / Math.max(1, samples)).toFixed(0)}%`);
log(`stats: skipped=${sim.stats.skipped} substituted=${sim.stats.substituted} routes=${sim.router.stats.routes} trees=${sim.router.stats.trees} avg step ${(ms / steps).toFixed(2)} ms`);
const file = arg('out'); if (file) fs.writeFileSync(file, out.join('\n'));
