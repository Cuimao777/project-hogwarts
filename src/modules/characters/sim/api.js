// Public `npcs` service.
import { fmtHour, cap, WEEKDAYS } from './util.js';
import { ACTS, PERIODS, BELLS, WEEKEND_BELLS } from './schedule.js';
import { SUBJECTS, describe } from './people.js';
import { STAGES } from './stage.js';
import { MAX_POP } from './sim.js';
import { actZh, placeZh } from './speech.js';

const HAIR = ['black', 'dark brown', 'brown', 'auburn', 'ginger', 'dark blond', 'blond', 'grey', 'white'];
const ROLE_OUT = { groundsman: 'staff', porter: 'staff', steward: 'staff', clerk: 'staff' };
const r2 = (v) => Math.round(v * 100) / 100;
const FIXED = new Set(['house', 'year', 'role', 'staff', 'team', 'name', 'sex', 'id', 'key']);
const toArr = (p) => (Array.isArray(p) || ArrayBuffer.isView(p) ? [p[0], p[1], p[2]] : p && typeof p === 'object' ? [p.x, p.y, p.z] : null);

export function createApi(sim, extra = {}) {
  const find = (id) => {
    sim.touch();
    const a = lookup(id);
    if (a && a.pend) sim.settleOne(a);
    return a;
  };
  const lookup = (id) => {
    if (id && typeof id === 'object') id = id.id;
    if (typeof id === 'string') { if (/^\d+$/.test(id)) id = +id; else { const q = id.toLowerCase(); return sim.agents.find((a) => a.p.key === q || a.p.name.toLowerCase() === q) || sim.agents.find((a) => a.p.name.toLowerCase().includes(q)) || null; } }
    return sim.byId.get(id) || null;
  };
  const placeName = (id) => sim.places.peek(id)?.name || id;
  const byIdx = (i) => sim.agents[i];
  const goalOf = (a) => {
    const lang = sim.opts.lang || 'both', zh = sim.behave.goalZh(a);
    if (lang === 'en' || !zh) return a.goal;
    if (lang === 'zh') return zh;
    return zh + ' | ' + a.goal.replace(/[()（）]/g, '').replace(/\s+/g, ' ');
  };

  const view = (a, withPath = true) => {
    const p = a.p;
    return {
      id: a.id, name: p.name, house: p.house, year: p.year, role: p.head ? (p.sex === 'f' ? 'head_girl' : 'head_boy') : ROLE_OUT[p.role] || p.role, job: p.role, title: p.title,
      position: [a.x, a.y, a.z], forward: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], yaw: a.yaw, velocity: [a.vx, a.vy, a.vz], speed: a.speed,
      state: a.state, activity: a.task?.act || null, anim: a.anim, goal: goalOf(a), goalEn: a.goal, room: a.room, place: a.mode === 'act' || a.mode === 'fly' && !a.indoors && a.fl?.mode !== 'commute' ? a.place?.id || null : null,
      destination: a.dest?.final?.place?.id || a.dest?.place?.id || null, indoors: a.indoors, hidden: a.hidden, seated: a.seated, height: p.appearance.height,
      path: withPath ? sim.routePoints(a) : undefined,
    };
  };

  const matcher = (f) => {
    if (!f) return () => true;
    if (typeof f === 'function') return (a) => f(view(a, false));
    if (typeof f === 'string') { const q = f.toLowerCase(); return (a) => a.p.house === q || a.p.role === q || a.state === q || a.task?.act === q || a.room === q || a.p.name.toLowerCase().includes(q); }
    return (a) => {
      for (const k in f) {
        const v = f[k]; if (v === undefined || k === 'limit' || k === 'full') continue;
        let x;
        switch (k) {
          case 'state': x = a.state; break; case 'room': x = a.room; break; case 'activity': case 'act': x = a.task?.act; break;
          case 'staff': x = a.p.isStaff; break; case 'indoors': x = a.indoors; break; case 'hidden': case 'visible': x = k === 'visible' ? !a.hidden : a.hidden; break;
          case 'moving': x = a.mode === 'move'; break; case 'place': x = a.place?.id; break; case 'team': x = a.p.team || null; break;
          case 'name': if (!a.p.name.toLowerCase().includes(String(v).toLowerCase())) return false; continue;
          default: x = a.p[k];
        }
        if (Array.isArray(v) ? !v.includes(x) : x !== v) return false;
      }
      return true;
    };
  };

  const blockView = (a, b) => ({
    start: r2(b.start), end: r2(b.end), time: `${fmtHour(b.start)}-${fmtHour(b.end)}`, depart: fmtHour(b.go ?? b.start),
    activity: b.act, label: b.label, labelZh: actZh(b), place: b.place, placeName: placeName(b.place), placeZh: placeZh(sim.places.peek(b.place)), subject: b.subject ? SUBJECTS[b.subject]?.name || b.subject : undefined,
    teacher: b.teacher !== undefined ? byIdx(b.teacher)?.p.name : undefined, current: a.block === b,
  });

  const schedule = (a, dayOffset = 0) => {
    sim.ensurePlan(a);
    if (!dayOffset) return a.plan.map((b) => blockView(a, b));
    const ctx = sim.sched.context(sim.day + dayOffset);
    return sim.sched.planFor(a.p, ctx).map((b) => blockView(a, b));
  };
  const timetable = (a) => {
    const W = sim.sched.timetable(sim.world.seasonName);
    const T = a.p.isStaff ? W.byTeacher.get(a.p.id) : W.byCohort.get(a.p.cohort.i);
    const out = {};
    for (let d = 0; d < 5; d++) {
      out[WEEKDAYS[d]] = PERIODS.map(([s, e], k) => { const L = T?.[d]?.[k]; return L ? { time: `${fmtHour(s)}-${fmtHour(e)}`, subject: SUBJECTS[L.subject].name, place: L.place, placeName: placeName(L.place), with: a.p.isStaff ? `${cap(sim.pop.cohorts[L.cohort].house)} year ${sim.pop.cohorts[L.cohort].year}` : byIdx(L.teacher)?.p.name } : { time: `${fmtHour(s)}-${fmtHour(e)}`, subject: 'Free period' }; });
      const A = W.astro[d]; if (A && (A.teacher === a.p.id || A.cohort === a.p.cohort?.i)) out[WEEKDAYS[d]].push({ time: '23:00-00:45', subject: 'Astronomy', place: A.place, placeName: placeName(A.place) });
    }
    return out;
  };
  const person = (i) => { const o = byIdx(i); return o ? { id: o.id, name: o.p.name, house: o.p.house, year: o.p.year, doing: o.goal } : null; };
  const needs = (a) => ({
    asleep: a.asleep, fatigue: r2(a.fatigue), energy: r2(1 - a.fatigue), rest: a.asleep ? 'asleep' : a.fatigue > 0.75 ? 'exhausted' : a.fatigue > 0.5 ? 'tired' : 'rested',
    hunger: r2(a.hunger), appetite: a.hunger > 0.7 ? 'hungry' : a.hunger > 0.4 ? 'peckish' : 'fed', mealsToday: a.meals, lastMeal: a.lastMeal, eating: a.mode === 'act' && !!ACTS[a.task?.act]?.meal,
    mood: r2(a.mood), feeling: a.mood > 0.7 ? 'cheerful' : a.mood > 0.45 ? 'content' : a.mood > 0.3 ? 'irritable' : 'miserable', wet: r2(a.wet),
  });

  let pollId = -1, pollN = 0, pollF = 0, autoFollow = null;

  const api = {
    count: () => sim.agents.length,
    get(id) {
      const a = find(id); if (!a) return null;
      // opt-in: treat repeated polling of one nearby agent as following (gameplay announces it with gameplay:follow)
      if (!sim.opts.autoFollow) return view(a);
      if (a.id === pollId) { if (sim.frame !== pollF) { pollN = sim.frame - pollF < 40 ? pollN + 1 : 0; pollF = sim.frame; } if (pollN === 60 && a.camD < 15 && !sim.agents.some((o) => o.followed)) { sim.follow(a, true); autoFollow = a; } }
      else if (sim.frame - pollF > 40 || pollN < 5) { pollId = a.id; pollN = 0; pollF = sim.frame; }
      return view(a);
    },
    query(pos, r = 10, filter) {
      sim.touch(); const p = toArr(pos); if (!p) return [];
      if (sim.settling) sim.settleNear(p, r);
      const m = matcher(filter);
      return sim.query(p, r, m).map((a) => [a, Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2])]).sort((x, y) => x[1] - y[1]).map(([a, d]) => ({ ...view(a, !!filter?.full), distance: d }));
    },
    nearest(pos, filter) {
      sim.touch(); const p = toArr(pos) || sim.cam; const m = matcher(filter);
      let best = null, bd = Infinity;
      const scan = () => { best = null; bd = Infinity; for (const a of sim.agents) { if (a.hidden) continue; const d = (a.x - p[0]) ** 2 + (a.y - p[1]) ** 2 + (a.z - p[2]) ** 2; if (d < bd && m(a)) { bd = d; best = a; } } };
      scan();
      if (sim.settling && !(bd < 900)) {
        // look further out among those still waiting to be placed
        for (let r = 60; sim.settling && bd > r * r * 0.5; r *= 3) { if (r > 1500) sim.settleAll(); else sim.settleNear(p, r); scan(); }
      }
      return best ? { ...view(best), distance: Math.sqrt(bd) } : null;
    },
    list(filter) {
      sim.touch(); const m = matcher(filter), lim = filter?.limit || Infinity, out = [];
      if (sim.settling) {
        // fixed traits can be tested before anyone is placed
        const fixed = filter && typeof filter === 'object' ? Object.fromEntries(Object.entries(filter).filter(([k]) => FIXED.has(k))) : null;
        const pre = fixed ? matcher(fixed) : null;
        for (const a of sim.agents) {
          if (a.pend) { if (pre && !pre(a)) continue; sim.settleOne(a); }
          if (m(a)) { out.push(view(a, !!filter?.full)); if (out.length >= lim) break; }
        }
        return out;
      }
      for (const a of sim.agents) { if (m(a)) { out.push(view(a, !!filter?.full)); if (out.length >= lim) break; } }
      return out;
    },
    setPopulation(n) { sim.touch(); autoFollow = null; return sim.setPopulation(n); },
    maxPopulation: MAX_POP,
    getSchedule(id, o) { const a = find(id); return a ? schedule(a, typeof o === 'number' ? o : o?.dayOffset || 0) : null; },
    getTimetable(id) { const a = find(id); return a ? timetable(a) : null; },

    inspect(id) {
      const a = find(id); if (!a) return null;
      const p = a.p, ap = p.appearance, n = needs(a);
      const sched = schedule(a);
      const memory = a.memory.slice().reverse().map((m) => ({ time: fmtHour(m.t), hoursAgo: r2(sim.absHour - m.t), kind: m.kind, text: m.text }));
      const friends = p.friends.map(person).filter(Boolean), rivals = p.rivals.map(person).filter(Boolean);
      const haunts = (p.haunts || []).map((h) => ({ id: h, name: placeName(h) }));
      const look = { ...ap, summary: `${ap.age} years, ${ap.height.toFixed(2)} m, ${ap.build < 0.3 ? 'slight' : ap.build > 0.7 ? 'sturdy' : 'average'} build, ${HAIR[ap.hairColor]} hair${ap.glasses ? ', glasses' : ''}${ap.beard ? ', beard' : ''}`, outfit: a.outfit };
      const who = p.isStaff ? p.title : `${p.title === `Year ${p.year} student` ? '' : p.title + ', '}${cap(p.house)}, year ${p.year}`;
      const where = a.room ? sim.plan.room(a.room)?.name || a.room : a.fl?.mode === 'commute' ? 'the air above the grounds' : a.place && a.mode !== 'move' ? a.place.name : 'the grounds';
      const text = [
        `${p.name} — ${who}`, `${cap(p.nature)}. ${look.summary}.`,
        p.team ? `Quidditch ${p.position}${p.captain ? ' and captain' : ''} for ${cap(p.team)}.` : null,
        `Now: ${a.goal} [${a.state}] in ${where}`,
        `Feeling ${n.feeling}, ${n.rest}, ${n.appetite}. Last meal: ${n.lastMeal || 'none'}.`,
        `Friends: ${friends.map((f) => f.name).join(', ') || 'none'}`, rivals.length ? `Rivals: ${rivals.map((f) => f.name).join(', ')}` : null,
        `Haunts: ${haunts.map((h) => h.name).join(', ')}`,
        `Remembers: ${memory.map((m) => `${m.time} ${m.text}`).join('; ') || 'nothing notable'}`,
        'Today:', ...sched.map((b) => ` ${b.current ? '>' : ' '} ${b.time}  ${b.label} (${b.placeName})`),
      ].filter(Boolean).join('\n');
      return { ...view(a), goalZh: sim.behave.goalZh(a), firstName: p.first, lastName: p.last, sex: p.sex, age: ap.age, description: who, location: where, home: p.home, homeName: placeName(p.home),
        appearance: look, personality: { ...p.personality, summary: describe(p.personality) }, needs: n, sleep: { asleep: n.asleep, fatigue: n.fatigue, status: n.rest }, meal: { hunger: n.hunger, status: n.appetite, mealsToday: n.mealsToday, lastMeal: n.lastMeal, eating: n.eating },
        friends, rivals, haunts, memory, schedule: sched, timetable: timetable(a),
        quidditch: p.team ? { team: p.team, position: p.position, captain: !!p.captain } : null, subject: p.subject ? SUBJECTS[p.subject]?.name : null,
        reactions: { patience: p.personality.patience, temper: p.personality.temper, curiosity: p.personality.curious, bravery: p.personality.bold, castsRainShield: sim.behave.canShield(a), lastBlockReaction: a.blockChoice || null, repaths: a.repaths },
        lastSaid: a.lastSaid || null, tier: a.tier === 0 ? 'full' : 'coarse', text };
    },

    /** Ray pick. Returns the npc view plus {distance, point} or null. */
    pick(origin, dir, maxDist = 200) {
      sim.touch();
      if (origin && origin.origin) { maxDist = dir && typeof dir === 'number' ? dir : maxDist; dir = origin.dir; origin = origin.origin; }
      const o = toArr(origin); let d = toArr(dir); if (!o || !d) return null;
      if (sim.settling && maxDist <= 60) sim.settleNear(o, maxDist);
      const l = Math.hypot(d[0], d[1], d[2]) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
      let best = null, bt = maxDist;
      for (const a of sim.agents) {
        if (a.hidden) continue;
        const h = a.p.appearance.height;
        const y0 = a.fl ? a.y - 0.5 : a.y, y1 = a.fl ? a.y + 0.8 : a.seated ? a.y + a.seatHeight + h * 0.5 : a.anim === 'sleep' ? a.y + a.seatHeight + 0.3 : a.y + h;
        const cy = (y0 + y1) / 2, rx = a.x - o[0], ry = cy - o[1], rz = a.z - o[2];
        const t = rx * d[0] + ry * d[1] + rz * d[2]; if (t < 0 || t > bt) continue;
        // closest approach to the vertical axis
        const py = Math.min(y1, Math.max(y0, o[1] + d[1] * t));
        const qx = a.x - o[0], qy = py - o[1], qz = a.z - o[2], t2 = qx * d[0] + qy * d[1] + qz * d[2];
        const ex = qx - d[0] * t2, ey = qy - d[1] * t2, ez = qz - d[2] * t2;
        const rad = (a.anim === 'sleep' && !a.seated ? 0.8 : 0.38) + t2 * 0.004;
        if (ex * ex + ey * ey + ez * ez < rad * rad && t2 < bt) { bt = t2; best = a; }
      }
      return best ? { ...view(best), distance: bt, point: [o[0] + d[0] * bt, o[1] + d[1] * bt, o[2] + d[2] * bt] } : null;
    },

    stage(name, opts) { const h = sim.staging.stage(name, opts); return wrap(h); },
    stages: STAGES.slice(),
    releaseAll() { sim.staging.releaseAll(); },

    follow(id) { autoFollow = null; if (id == null || id === false) { for (const a of sim.agents) a.followed = false; return null; } const a = find(id); if (a) sim.follow(a, true); return a ? view(a) : null; },
    get following() { return sim.agents.find((a) => a.followed)?.id ?? null; },
    talk(id) { const a = find(id); return a ? sim.talk(a) : null; },
    setLanguage(l) { sim.opts.lang = ['en', 'zh', 'both'].includes(l) ? l : 'both'; return sim.opts.lang; },
    say(id, text) { const a = find(id); return a ? sim.say(a, 'chat', true, text) : false; },
    react(kind, position, radius, o = {}) { return sim.behave.crowdReact({ kind, position: toArr(position), radius, ...o }); },
    /** Send someone somewhere for `minutes` of world time. */
    sendTo(id, place, o = {}) {
      const a = find(id); if (!a) return false;
      let pl = place, pos;
      if (typeof place !== 'string') { pos = toArr(place); const r = sim.plan.roomAt(pos[0], pos[1] + 0.5, pos[2]); pl = r && r.id !== 'stair_well' ? r.id : sim.behave.outPlaceNear(pos)?.id; }
      if (!sim.places.get(pl)) return false;
      a.override = { until: sim.absHour + (o.minutes ?? 60) / 60, untilT: sim.rate > 0 ? 0 : sim.time + (o.seconds ?? 60), sticky: true, anyDay: true, day: sim.day, bi: 0 };
      return sim.assign(a, { act: o.activity || 'chat', place: pl, pos, label: o.label || `Going to ${placeName(pl)}`, temp: true, run: !!o.run, noSpill: true }, { instant: !!o.instant });
    },
    repopulate() { sim.repopulate(); return sim.stats.lastJumpMs; },
    census() { sim.touch(); const c = { total: sim.agents.length, walking: 0, flying: 0, outdoors: 0, asleep: 0, byActivity: {}, byPlace: {} }; for (const a of sim.agents) {
      if (a.pend === 1) {
        const b = a.plan[a.bi], pl = a.pguess, k = b ? b.act : 'none';
        if (!pl && a.pto) c.walking++; else if (pl) { c.byPlace[pl.id] = (c.byPlace[pl.id] || 0) + 1; if (k === 'sleep') c.asleep++; }
        const at = pl || a.pto; if (at && at.outdoor) c.outdoors++;
        c.byActivity[k] = (c.byActivity[k] || 0) + 1; continue;
      }
      if (a.pend) { c.byActivity.none = (c.byActivity.none || 0) + 1; continue; }
      if (a.mode === 'move' || a.mode === 'path') c.walking++; if (a.fl) c.flying++; if (!a.indoors && !a.hidden) c.outdoors++; if (a.asleep) c.asleep++; const k = a.task?.act || 'none'; c.byActivity[k] = (c.byActivity[k] || 0) + 1; if (a.mode === 'act' && a.place) c.byPlace[a.place.id] = (c.byPlace[a.place.id] || 0) + 1; } return c; },
    bells() { const wd = ((sim.day % 7) + 7) % 7; return { weekday: WEEKDAYS[wd], bells: (wd >= 5 ? WEEKEND_BELLS : BELLS).map((b) => ({ ...b, time: fmtHour(b.h) })) }; },
    today() { const c = sim.dayCtx(); return { weekday: WEEKDAYS[c.wd], season: c.season, feast: c.feast ? c.feastName : null, match: c.match, raining: sim.raining }; },
    /** Recipients chosen for the latest owl delivery (lets the owl team target real students). */
    postRecipients(n = 20) { sim.touch(); if (sim.settling) sim.settleAt('great_hall'); const L = sim.agents.filter((a) => a.room === 'great_hall' && a.seated && !a.p.isStaff); const out = []; const step = Math.max(1, L.length / Math.max(1, n)); for (let i = 0; i < Math.min(n, L.length); i++) { const a = L[Math.floor((i * step + (sim.day * 31) % L.length) % L.length)]; out.push({ id: a.id, position: [a.x, a.y + 1.1, a.z] }); } return out; },
    /** Hand post to one student (id) or to whoever sits nearest a position. */
    deliverPost(who) {
      if (who && typeof who === 'object' && who.id === undefined) { const p = toArr(who.position || who); return p ? sim.behave.postNear(p) : false; }
      const a = find(who);
      if (!a) return false; sim.behave.events.push({ t: sim.time, a, kind: 'post' }); return true;
    },
    /** 0..1 liveliness of the crowd around a point (for ambience). */
    density(pos, r = 22) {
      const p = toArr(pos) || sim.cam; let n = 0;
      for (const a of sim.agents) { if (a.hidden || a.asleep) continue; const dx = a.x - p[0], dz = a.z - p[2]; if (dx * dx + dz * dz > r * r || Math.abs(a.y - p[1]) > 8) continue; const k = a.task?.act; n += k === 'library' || k === 'read' || k === 'homework' || k === 'sneak' ? 0.15 : k === 'lesson' ? 0.5 : 1; }
      return 1 - Math.exp(-Math.max(0, n - 1) / 28);
    },
    /** Let the owner of the Great Hall extend local routing: wrap(base) returns (a, b) => waypoints. */
    wrapHallRouter(wrapFn) {
      const P = sim.places; if (!P.hall || typeof wrapFn !== 'function') return false;
      const base = P.hallRoute.bind(P), fn = wrapFn(base); if (typeof fn !== 'function') return false;
      P.hallRoute = (a, b) => { try { return fn(a, b) || []; } catch { return base(a, b); } };
      sim.router.setHall(P.hall); return true;
    },
    stats() { return { ...sim.stats, initMs: Math.round(sim.initMs || 0), router: { ...sim.router.stats, queued: sim.router.queue.length, cached: sim.router.trees.size }, lapse: sim.lapse, population: sim.agents.length, externalSeatRooms: sim.places.external, render: extra.renderStats?.() }; },
    options: sim.opts,
    get sim() { return sim; },
    _tick() { if (autoFollow && (sim.frame - pollF > 300 || pollId !== autoFollow.id)) { autoFollow.followed = false; autoFollow = null; } },
    ...extra.api,
  };
  const wrap = (h) => ({ id: h.id, name: h.name, ok: h.ok, get count() { return h.members.length; }, get ids() { return h.members.map((a) => a.id); }, get active() { return !h.released && h.ok; }, release: () => h.release() }); 
  return api;
}
