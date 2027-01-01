// What people do once they get somewhere, and how they react to the world.
import { ACTS } from './schedule.js';
import { SUBJECTS } from './people.js';
import { SEG, PROFILE } from './router.js';
import { line, actZh, placeZh } from './speech.js';
import { grandSeat } from './grounds.js';
import { clamp, damp, turnTo, wrapAngle, hashf, TAU, now } from './util.js';

const STATE = { sleep: 'sleeping', wake: 'waking', breakfast: 'eating', lunch: 'eating', dinner: 'eating', feast: 'feast', lesson: 'lesson', teach: 'teaching', astronomy: 'stargazing',
  flying: 'flying_lesson', break: 'break', chat: 'chatting', read: 'reading', library: 'studying', homework: 'homework', practice: 'practising', quidditch: 'quidditch', match: 'quidditch',
  spectate: 'watching', broom: 'flying', lake: 'lake_walk', stroll: 'strolling', lounge: 'lounging', snow: 'leisure', common: 'relaxing', dorm: 'resting', post: 'post', patrol: 'patrolling',
  sneak: 'sneaking', window: 'reading', work: 'working', rounds: 'patrolling', tend: 'chores', visit: 'socialising', detention: 'detention', infirmary: 'resting', club: 'socialising', shelter: 'sheltering' };

const q_needs = (s) => s.seated;
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const SOCIAL = new Set(['chat', 'break', 'common', 'lounge', 'shelter', 'visit', 'club', 'snow']);
const STUDY = new Set(['read', 'library', 'homework', 'window']);

export class Behaviour {
  constructor(sim) { this.sim = sim; this.reset(); }
  reset() { this.postT = 0; this.lastPostT = undefined; this.events = []; this.cliqueSpot = new Map(); this.meteorT = -100; this.thunderT = -100; this.magicT = 0; this.patrolT = 0; }
  get R() { return this.sim.rand; }
  line(a, kind) { return line(kind, this.sim.rand(), a.p); }

  // ------------------------------------------------------------------ task shaping
  isOutdoor(id) { const p = this.sim.places.peek(id); return !!p && p.outdoor; }

  taskFor(a, b) {
    const sim = this.sim;
    const t = { act: b.act, place: b.place, block: b, label: b.label, route: b.route, subject: b.subject };
    if (b.act === 'sneak') t.secret = true;
    if (b.excursion) t.trek = true;
    else if (a.plan && b.i > 0 && a.plan[b.i - 1]?.excursion && a.plan[b.i] === b) t.trek = true;
    if (b.act === 'patrol' || b.act === 'rounds' || b.act === 'sneak') { t.leg = 0; t.noBoost = false; if (b.act !== 'sneak') t.speed = a.p.role === 'caretaker' ? 1.15 : 1.35; }
    if (b.route && sim.raining && !a.p.isStaff) t.route = b.route;
    const pl = sim.places.peek(b.place);
    if (pl && pl.outdoor && !pl.room && sim.raining && !(pl.glass && !sim.heavy)) return this.weatherAdjust(a, t) || t;
    if (pl && pl.room?.outdoor && sim.heavy && (b.act === 'astronomy' || b.act === 'teach')) { t.place = 'astronomy_classroom'; t.redirected = true; t.label = 'Astronomy theory (storm outside)'; }
    return t;
  }

  /** Returns a replacement task when weather rules out an outdoor one. */
  weatherAdjust(a, t) {
    const sim = this.sim, b = t.block, P = a.p.personality, pl = sim.places.peek(t.place);
    const heavy = sim.heavy;
    switch (t.act) {
      case 'lesson': case 'teach': case 'flying': {
        if (!heavy && t.act !== 'flying') return null;
        if (!heavy && t.act === 'flying' && sim.rain < 0.3) return null;
        const key = (b?.teacher ?? a.id) * 7 + (b?.period ?? 0);
        const rooms = sim.sched.spareRooms; if (!rooms.length) return null;
        const room = t.subject === 'herbology' && !heavy ? t.place : rooms[(key + 8) % Math.min(rooms.length, 30)];
        return { ...t, act: t.act === 'teach' ? 'teach' : 'lesson', place: room, redirected: true, indoorAlt: true, label: `${SUBJECTS[t.subject]?.name || 'Lesson'} theory (indoors, bad weather)` };
      }
      case 'quidditch': case 'match':
        if (heavy && (sim.world.weather.storm > 0.6 || sim.world.weatherTarget?.storm > 0.6 || sim.world.weather.snowfall > 0.7) && !(t.act === 'match')) break;
        if (t.act === 'match' || P.bold + a.r1 * 0.5 > (heavy ? 1.0 : 0.5)) return null;
        break;
      case 'spectate': if (b?.label?.includes(' v ') && (!heavy || a.r1 < 0.5)) return null; break;
      case 'tend': case 'rounds': case 'patrol': case 'work': case 'sleep': case 'breakfast': case 'dinner':
        if (a.p.role === 'gamekeeper') return t.act === 'tend' && heavy ? { ...t, act: 'work', place: 'hagrid_hut', redirected: true, label: 'Waiting out the storm in the hut', inside: true } : null;
        if (t.act === 'work' || t.act === 'patrol') { if (!heavy) return null; }
        break;
      default:
        // a hardy few stay out under a charm in light rain
        if (!heavy && (a.p.year >= 4 || a.p.isStaff) && a.r2 < 0.12 + P.bold * 0.1 && t.act !== 'broom' && t.act !== 'lounge') return { ...t, shieldOk: true };
    }
    const dest = this.indoorAlt(a, pl, t);
    const act = t.act === 'lunch' ? 'lunch' : t.act === 'read' || t.act === 'lake' && P.studious > 0.5 ? 'read' : t.act === 'practice' || t.act === 'broom' || t.act === 'quidditch' ? 'practice' : a.p.isStaff ? 'work' : 'chat';
    let place = dest;
    if (act === 'lunch') place = 'great_hall';
    else if (act === 'practice' && a.p.cohort) place = a.p.cohort.practice[a.p.clique.id % a.p.cohort.practice.length] || dest;
    else if (a.p.isStaff) place = a.p.office || 'staff_room';
    return { act, place, block: b, redirected: true, label: act === 'lunch' ? 'Lunch indoors out of the rain' : `${ACTS[act].label} (indoors, ${sim.world.weather.snowfall > 0.5 ? 'snow' : 'rain'})` };
  }

  indoorAlt(a, pl, t) {
    const sim = this.sim, c = a.p.cohort, k = a.p.clique.id;
    if (!c) return a.p.office || 'staff_room';
    const opts = [];
    if (pl?.shelter?.length) for (const s of pl.shelter) opts.push(s);
    opts.push(c.studies[k % Math.max(1, c.studies.length)], sim.sched.galleries[k % Math.max(1, sim.sched.galleries.length)], 'library', c.common, sim.sched.spareRooms[(k >> 1) % 12]);
    const pick = opts.filter(Boolean);
    // prefer somewhere reasonably close to the original plan
    const h = hashf(k, sim.day, 17);
    const near = pick.filter((id) => sim.sched.dist(pl.id, id) < 260);
    const L = near.length ? near : pick;
    // corridors fill quickly; spread across the options
    return L[Math.floor(h * L.length) % L.length];
  }

  substitute(a, b, here) {
    const sim = this.sim, S = sim.sched;
    if (a.p.isStaff) return null;
    const hp = S.places.peek(here); if (!hp) return null;
    if (sim.hour > 19.5 || sim.hour < 6) return { act: 'common', place: a.p.cohort.common, block: b, sub: true, label: 'Heading back to the common room' };
    let place = null;
    const cands = [a.p.cohort.common, ...a.p.haunts, 'entrance_hall', 'library', ...S.courts];
    if (hp.room) for (const n of hp.room.connections) cands.push(n);
    let best = 1e9;
    const maxD = sim.walkSpeed * 25;
    for (const c of cands) {
      const p = sim.places.peek(c); if (!p || c === 'great_hall' || c === 'quidditch_pitch' || p.kind === 'dorm' || c === 'hero_study') continue;
      if (p.outdoor && sim.raining) continue;
      if (p.house && p.house !== a.p.house) continue;
      if (p.room && !['corridor', 'gallery', 'study', 'common', 'library', 'disused', 'landing'].includes(p.kind) && c !== 'entrance_hall') continue;
      const d = S.dist(here, c) + hashf(a.p.clique.id, p.idx) * 30 + (p.kind === 'corridor' ? 25 : 0);
      if (d < best) { best = d; place = c; }
    }
    if (!place || best > maxD + 60) { if (hp.kind === 'corridor' || hp.kind === 'courtyard' || hp.kind === 'common' || hp.kind === 'study') place = here; else return null; }
    const p = sim.places.peek(place);
    const act = STUDY.has(b.act) || a.p.personality.studious > 0.7 ? 'read' : b.act === 'break' ? 'break' : 'chat';
    return { act, place, block: b, sub: true, label: `${act === 'read' ? 'Reading' : 'Chatting'} in ${p.name}` };
  }

  goalZh(a) {
    const t = a.task; if (!t) return '';
    if (a.hold?.kind === 'wait') return '等楼梯转回来';
    if (a.hold?.kind === 'grumble') return '抱怨楼梯又变了';
    if (a.hold?.kind === 'nopath') return '无路可走，原地等待';
    if (a.hold?.kind === 'trip') return '被机关台阶卡住了';
    if (t.queued && a.mode === 'act') return '在大礼堂等座位';
    const z = actZh(t), pl = a.dest?.final?.place || a.dest?.place || a.place;
    const going = a.mode === 'move' || a.mode === 'path' || a.mode === 'hold' || a.fl?.mode === 'commute';
    if (!going || ['patrol', 'sneak', 'rounds'].includes(t.act) || t.stroll) return z;
    if (t.flee) return '跑去' + placeZh(pl) + '躲雨';
    if (a.goal.startsWith('Detouring')) return '绕路前往' + placeZh(pl);
    return '前往' + placeZh(pl) + ' · ' + z;
  }

  goalText(a, t, place, going) {
    const L = t.label || ACTS[t.act]?.label || t.act;
    if (!going) return L;
    if (t.act === 'patrol' || t.act === 'sneak' || t.act === 'rounds' || t.act === 'stroll' && t.leg) return `${L} (${place.name})`;
    if (t.run && t.flee) return `Running for cover in ${place.name}`;
    if (a.place === place && a.mode === 'act' && !t.route) return L;
    if (t.act === 'sleep' || (t.act === 'common' && !a.p.isStaff)) return `Heading back to ${place.name}`;
    if (t.act === 'breakfast' && place.id === 'great_hall') return 'Going down to breakfast';
    return `On the way to ${place.name}: ${L}`;
  }

  canStay(a, t) {
    const s = a.spot, k = t.act;
    if (k === 'sleep' || a.asleep || k === 'wake' || a.hidden) return k === 'sleep' && s.kind === 'bed';
    if (ACTS[k]?.fly || k === 'flying' || t.route) return false;
    if (s.teacher) return k === 'work' ? !a.place.desk || s === a.place.desk : k === 'teach' && s === a.place.teacher;
    if (k === 'teach') return false;
    if (k === 'lesson' || ACTS[k]?.meal) return s.seated || !a.place.room;
    return true;
  }

  // ------------------------------------------------------------------ spots
  chooseSpot(a, t, pl) {
    const P = this.sim.places, k = t.act, p = a.p;
    if (t.spot) return P.alloc(pl, a, { spot: t.spot, reserved: true, teacher: true });
    if (t.pos) return null;
    const rnd = hashf(p.clique.seed, pl.idx, this.sim.day);
    const key = p.clique.id * 8192 + pl.idx;
    const anchor = this.cliqueSpot.get(key);
    const nearA = anchor && anchor.owner && anchor.owner.p?.clique === p.clique ? anchor : null;
    let s = null;
    const pref = { rnd: nearA ? rnd : (rnd + (t.leg || 0) * 0.37) % 1, dry: !pl.room && (this.sim.snowy || this.sim.raining) };
    if (nearA) { pref.near = [nearA.x, nearA.z]; pref.group = nearA.group; }

    if (pl.id === 'great_hall') {
      if (k === 'rounds' || k === 'patrol' || k === 'sneak') return null;
      // year groups keep to their own stretch of table
      if (!pref.near && p.cohort && pl.byHouse?.[p.house]?.length) {
        const arr = pl.byHouse[p.house]; let z0 = Infinity, z1 = -Infinity;
        if (!arr.zr) { for (const q of arr) { z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } arr.zr = [z0, z1, arr[0].x]; }
        const u = clamp(((p.year - 0.5) / 7) * 0.8 + 0.1 + (rnd - 0.5) * 0.25, 0, 1);
        pref.near = [arr.zr[2], arr.zr[1] + (arr.zr[0] - arr.zr[1]) * u];
        if (t.spread) { delete pref.near; }
      }
      if (p.isStaff) { if (p.role === 'headmaster') pref.spot = pl.byHouse.staff?.[0]; s = P.alloc(pl, a, { ...pref, staff: true, near: null, rnd: p.senior ? 0.02 : a.r1 }); }
      else s = P.alloc(pl, a, { ...pref, house: p.house, anyHouse: !!t.anyHouse });
      if (!s && a.followed) s = this.yieldSpot(a, (p.isStaff ? pl.byHouse.staff : pl.byHouse[p.house]) || []);
    } else switch (k) {
      case 'sleep': case 'infirmary':
        s = P.alloc(pl, a, { bed: true, rnd: a.r1 });
        if (!s && a.followed) s = this.yieldSpot(a, pl.beds);
        break;
      case 'wake': case 'dorm':
        s = P.alloc(pl, a, k === 'wake' && a.place === pl && pl.room ? { near: [a.x, a.z], noSeat: true } : { rnd: a.r2, noSeat: k === 'wake' }); break;
      case 'window':
        if (pl.hero && (!pl.hero.owner || pl.hero.owner === a)) { if (pl.hero.owner === a) s = pl.hero; else s = P.alloc(pl, a, { spot: pl.hero, reserved: true }); }
        else if (pl.heroSpot2) s = P.alloc(pl, a, { spot: pl.heroSpot2, reserved: true, seat: true });
        else s = P.alloc(pl, a, { seat: true });
        break;
      case 'teach':
        s = P.alloc(pl, a, { teacher: true, rnd: a.r1 }); break;
      case 'lesson': case 'detention': {
        // keen students sit at the front
        if (pl.seats.length && !nearA) { const n = pl.seats.length; const f = clamp(1 - p.personality.diligent * 0.7 - p.personality.studious * 0.3 + (rnd - 0.5) * 0.5, 0, 0.999); const q = pl.seats[Math.floor(f * n)]; pref.near = [q.x, q.z]; }
        s = P.alloc(pl, a, { ...pref, group: null, seat: true });
        if ((!s || !s.seated) && a.followed) { const y = this.yieldSpot(a, pl.seats); if (y) { if (s) P.release(s); s = y; } }
        break;
      }
      case 'flying': case 'quidditch': case 'match': case 'broom':
        s = P.alloc(pl, a, { rnd: a.r1, noSeat: true }); break;
      case 'spectate':
        if (pl.grand && !t.block?.fly && (t.grand || t.block?.label?.includes(' v ') || hashf(p.clique.seed, 8) < 0.5)) { s = grandSeat(P, pl, a, nearA, rnd); if (s) break; }
        s = P.alloc(pl, a, { ...pref, crowd: true, rnd: (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].indexOf(p.house) * 0.25 + rnd * 0.25 + 1) % 1 }); break;
      case 'astronomy':
        s = P.alloc(pl, a, { rnd: a.r1, seat: !!pl.room && !pl.outdoor }); break;
      case 'read': case 'library': case 'homework':
        s = P.alloc(pl, a, { ...pref, seat: true, group: nearA?.group?.seated ? nearA.group : null });
        if (!s && a.followed) s = this.yieldSpot(a, pl.seats);
        break;
      case 'practice': case 'tend': case 'post':
        s = P.alloc(pl, a, { rnd: (rnd + a.r1 * 0.15) % 1, near: nearA ? [nearA.x + 2.5, nearA.z + 1] : null, noSeat: true, dry: pref.dry }); break;
      case 'work':
        if (t.inside) return null;
        s = pl.desk && !pl.desk.owner && p.classroom === pl.id ? P.alloc(pl, a, { spot: pl.desk }) : pl.teacher && !pl.teacher.owner && p.classroom === pl.id ? P.alloc(pl, a, { teacher: true }) : P.alloc(pl, a, { rnd: a.r1, seat: ['office', 'quarters', 'staff', 'study'].includes(pl.kind) }); break;
      case 'patrol': case 'sneak': case 'rounds': case 'stroll':
        return null;
      case 'lake':
        if (hashf(p.clique.seed, this.sim.day, 4) < 0.6) return null; // walkers
        s = P.alloc(pl, a, { ...pref, chat: true, seat: a.r3 < 0.4 }); break;
      default:
        if (p.role === 'gamekeeper' && pl.id === 'hagrid_hut') return null;
        // some friends spend their free time strolling round the court together
        if (pl.kind === 'courtyard' && (k === 'chat' || k === 'break') && !t.staged && !a.stage && t.block && !nearA && p.clique.members?.length > 1 && !this.sim.raining && hashf(p.clique.seed, this.sim.day, t.block.i || 0) < 0.16) { t.wander = true; t.amble = true; return null; }
        if (k === 'break' && this.sim.relaxed && t.block && a.plan?.[t.block.i + 1]?.place === pl.id && pl.seats.length) { s = P.alloc(pl, a, { ...pref, group: null, seat: true }); if (s) break; }
        s = P.alloc(pl, a, { ...pref, chat: true, seat: !!ACTS[k]?.meal || (pl.room ? a.r3 < 0.75 || k === 'common' : !!pl.dressed && rnd < 0.45) || (k === 'lounge') });
        if (!s && a.followed && (k === 'common' || k === 'chat')) s = this.yieldSpot(a, pl.seats) || this.yieldSpot(a, pl.stands);
    }
    if (s && !nearA) this.cliqueSpot.set(key, s);
    return s;
  }

  /** Make room for someone the viewer is following by quietly displacing an unseen occupant. */
  yieldSpot(a, list) {
    const s = list.find((q) => q.owner && q.owner !== a && !q.owner.followed && !q.owner.stage && !q.reserved && !q.teacher && (q.owner.mode !== 'act' ? q.owner.camD > 25 || q.kind !== 'bed' : q.kind === 'bed' && q.owner.camD > 25));
    if (!s) return null;
    const o = s.owner; this.sim.places.release(s); o.spot = null; if (o.dest) o.dest.spot = null;
    if (o.mode === 'act') { o.hidden = true; o.anim = 'sleep'; }
    s.owner = a; s.place.used++;
    if (o.mode !== 'act' && o.task && q_needs(s)) { const t = o.task; if (s.place.id === 'great_hall' && !o.p.isStaff) { t.deferred = true; t.pos = o.dest.pos; } }
    return s;
  }

  // ------------------------------------------------------------------ Great Hall turnover
  deferSeat(a, t, pl) {
    if (pl.id !== 'great_hall' || a.p.isStaff || !ACTS[t.act]?.meal || t.spot || t.staged || a.stage || t.noSpill || t.onArrive || !pl.byHouse) return false;
    if (a.room === 'great_hall') return false;
    const H = this.sim.places.hall;
    return Math.hypot(a.x - H.room.center[0], a.z - H.crossN) > 60 || Math.abs(a.y - H.y) > 4;
  }
  hallLobby(a) {
    const H = this.sim.places.hall, R = this.R;
    const z = Math.max(H.z0 + 0.8, H.crossN - 0.5 - R() * Math.max(0.5, H.crossN - H.z0 - 1.5));
    return [H.x0 + 3 + R() * (H.x1 - H.x0 - 6), H.y, z];
  }
  canQueue(a, t, pl) {
    if (pl.id !== 'great_hall' || a.p.isStaff || !ACTS[t.act]?.meal || t.staged || a.stage || t.noSpill || t.spilled || t.queued) return false;
    return (this.queueN?.[a.p.house] || 0) < 30;
  }
  claimSeat(a, instant) {
    const sim = this.sim, t = a.task, pl = a.dest.place;
    const keep = t.pos; t.pos = null;
    const s = this.chooseSpot(a, t, pl);
    if (!s) t.pos = keep;
    if (s) {
      t.deferred = false; t.queued = 0;
      a.spot = s; const pos = [s.x, s.y, s.z]; a.dest = { place: pl, pos, spot: s };
      if (instant) { sim.place_(a, pos); return true; }
      a.route = null; sim.travel(a, pl, pos, { noFly: true });
      return true;
    }
    if (a.mode === 'move') return false; // carry on to the lobby
    if (!t.queued) t.queued = sim.time;
    a.anim = a.baseAnim = 'wait'; a.seated = false; a.seatKind = 'stand'; a.prop = null; a.subT = 1 + this.R() * 2; a.yaw = (a.r1 - 0.5) * 1.5;
    a.goal = 'Waiting for a seat in the Great Hall';
    sim.setState(a, 'waiting');
    return true;
  }
  queueTick(a, t) {
    const sim = this.sim, pl = a.place;
    if (this.claimSeat(a, false)) return;
    a.subT = 1.5 + this.R() * 2;
    if (sim.time - t.queued > 22 + a.p.personality.patience * 20) {
      const alt = this.overflowTask(a, { ...t, pos: null, deferred: false }, pl);
      if (alt) { alt.queued = 0; sim.assign(a, alt); }
    }
  }
  mealStay(a) {
    const sim = this.sim, t = a.task, base = t.block.stay * sim.secPerHour;
    if (a.place?.id !== 'great_hall' || !this.pressure) return base;
    const pr = this.pressure[a.p.house] || 0, q = this.queueN[a.p.house] || 0;
    const k = q > 0 ? 0.5 : pr > 0.95 ? 0.7 : pr > 0.8 ? 0.85 : pr < 0.55 ? 1.5 : 1;
    return Math.max(Math.min(base, 14), base * k * (0.85 + a.r3 * 0.3));
  }
  hallCensus() {
    const pl = this.sim.places.map.get('great_hall'); if (!pl?.byHouse) return;
    this.pressure = {}; this.queueN = {};
    for (const h in pl.byHouse) { let n = 0; const L = pl.byHouse[h]; for (const s of L) if (s.owner) n++; this.pressure[h] = n / L.length; }
    for (const a of this.sim.agents) if (a.task?.queued && a.mode === 'act') this.queueN[a.p.house] = (this.queueN[a.p.house] || 0) + 1;
  }

  // ------------------------------------------------------------------ travel dressing
  dress(a) {
    const sim = this.sim, t = a.task, k = t?.act;
    if (a.p.isStaff) { a.outfit = 'school'; return; }
    if ((k === 'quidditch' || k === 'match') && a.p.team) { a.outfit = 'quidditch'; return; }
    const season = sim.world.seasonName;
    const outside = !a.indoors || (t && a.mode !== 'act' && a.dest?.place?.outdoor);
    if (k === 'window' || a.p.reader) { a.outfit = 'school'; return; }
    if (season === 'winter' || sim.snowy) a.outfit = outside || a.r1 < 0.15 ? 'winter' : 'school';
    else if (season === 'summer') a.outfit = (k === 'lesson' && a.r1 < 0.5) || (k === 'spectate' && a.r1 < 0.6) ? 'school' : a.r2 < 0.7 ? 'summer' : 'school';
    else a.outfit = 'school';
  }

  prepareTravel(a, t, pl) {
    const sim = this.sim, k = t.act;
    a.gait = k === 'sneak' ? 'sneak' : 'walk';
    a.prop = null; a.lantern = false; a.baseProp = null;
    const night = sim.world.night > 0.5;
    if (k === 'patrol') { if (a.p.role === 'caretaker' || a.p.role === 'gamekeeper' || a.r1 < 0.4) { a.prop = 'lantern'; a.lantern = true; } else { a.prop = 'wand'; a.lantern = true; } }
    else if (k === 'sneak') { a.prop = 'wand'; a.lantern = a.r1 < 0.6; }
    else if (ACTS[k]?.fly || k === 'flying' || t.block?.fly || a.carryBroom) a.prop = 'broom';
    else if ((k === 'lesson' || k === 'library' || k === 'read' || k === 'homework') && a.r2 < 0.45) a.prop = 'book';
    else if (k === 'post') a.prop = 'letter';
    else if (a.p.role === 'caretaker' && night) { a.prop = 'lantern'; a.lantern = true; }
    if (k === 'rounds' && a.p.role === 'gamekeeper' && night) { a.prop = 'lantern'; a.lantern = true; }
    a.carryBroom = !!(ACTS[k]?.fly || k === 'flying');
    if (a.shield && !sim.raining) a.shield = 0;
    if (sim.raining && !a.indoors) this.rainGait(a);
    else if (a.indoors) a.shield = 0;
    const m = a.mode; a.mode = 'path'; this.dress(a); a.mode = m;
  }

  segChanged(a, ty) {
    const sim = this.sim;
    if (a.indoors) { if (a.gait === 'cower' || a.gait === 'shield') { a.gait = 'walk'; if (a.shield) this.dropShield(a); if (a.prop === 'wand' && !a.lantern) a.prop = null; } if (a.task?.run && a.task.flee) { a.task.run = false; a.hurry = 0; } }
    else if (sim.raining && ty === SEG.OUT && a.gait === 'walk') this.rainGait(a);
  }

  canShield(a) { const p = a.p; if (p.role === 'caretaker' || p.role === 'gamekeeper') return false; if (p.isStaff) return a.r3 < 0.85; return p.year >= 3 ? a.r3 < p.year * 0.025 + p.personality.studious * 0.07 : a.r3 < 0.03; }

  rainGait(a) {
    const sim = this.sim;
    if (a.gait === 'sneak' || a.p.role === 'gamekeeper') return;
    if (a.shield || this.canShield(a) || a.task?.shieldOk) { this.raiseShield(a); a.gait = 'shield'; }
    else if (sim.rain > 0.15 || sim.badTarget > 0.3) { a.gait = a.r1 < 0.45 ? 'cower' : 'walk'; if (!a.p.isStaff && a.task && !a.task.stroll) a.hurry = Math.max(a.hurry, 0.8); if (a.task && sim.heavy && !a.p.isStaff) a.task.run = true; }
  }
  raiseShield(a) {
    if (a.shield) return;
    a.shield = 1; a.shieldT = this.sim.time; if (!a.lantern) a.prop = 'wand';
    if (a.mode === 'act') {
      if (a.seated) { a.seated = false; a.baseAnim = 'idle'; if (a.spot && a.seatKind !== 'floor') { a.x += Math.sin(a.yaw) * 0.45; a.z += Math.cos(a.yaw) * 0.45; } a.seatKind = 'stand'; a.seatHeight = 0; }
      a.anim = 'shield';
    }
    this.sim.fx?.shield?.(a, true);
    if (a.seen && this.R() < 0.5) this.sim.say(a, 'shield');
  }
  dropShield(a) { if (!a.shield) return; a.shield = 0; this.sim.fx?.shield?.(a, false); if (a.anim === 'shield' && a.mode === 'act') { a.anim = a.baseAnim || 'idle'; a.prop = a.baseProp; } }

  /** Long outdoor legs for flyers are flown. Returns true if flight handling took over. */
  maybeFly(a, t, pl, pos, startRoom, frac) {
    const sim = this.sim;
    const pb = t.block && a.plan ? a.plan[t.block.i - 1] : null;
    const flyer = ACTS[t.act]?.fly || t.block?.fly || a.wasFlying || (pb && (ACTS[pb.act]?.fly || pb.fly) && !startRoom);
    if (!flyer || sim.lapse >= 2) return false;
    const fromOut = !startRoom, toOut = !pl.room;
    if (!fromOut && !toOut) return false;
    const gate = sim.places.map.get('lawn_east') || sim.places.map.get('front_lawn'); if (!gate) return false;
    // take-off / landing point on the lawn side facing the destination
    const pick = (ref) => { const g = ref[0] < -20 ? sim.places.map.get('front_lawn') || gate : gate; const n = sim.router.nodes[g.node]; const x = n.x + (a.r1 - 0.5) * 16 + (g.center[0] - n.x) * 0.5, z = n.z + (a.r2 - 0.5) * 16 + (g.center[2] - n.z) * 0.5; return { g, p: [x, sim.terrain.heightAt(x, z), z] }; };
    let A, B;
    if (fromOut && toOut) { if (Math.hypot(pos[0] - a.x, pos[2] - a.z) < 220) return false; A = { p: [a.x, a.y, a.z] }; B = { p: pos }; }
    else if (toOut) { A = pick(pos); B = { p: pos }; if (Math.hypot(A.p[0] - pos[0], A.p[2] - pos[2]) < 220) return false; }
    else { A = { p: [a.x, a.y, a.z] }; B = pick([a.x, a.y, a.z]); if (Math.hypot(B.p[0] - a.x, B.p[2] - a.z) < 220) return false; }
    a.wasFlying = false;
    const dest = a.dest;
    const fly = (f0 = 0) => {
      a.route = null; a.x = A.p[0]; a.y = A.p[1]; a.z = A.p[2];
      sim._setRoom(a, null); this.dropShield(a); a.gait = 'walk';
      a.yaw = Math.atan2(B.p[0] - a.x, B.p[2] - a.z);
      sim.flight.mount(a, 'commute', { dest: B.p, lane: (a.r3 - 0.5) * 20, ground: a.y });
      a.fl.cb = () => {
        a.mode = 'act'; a.prop = 'broom'; a.dest = dest; sim._setRoom(a, null);
        if (toOut) { a.wasFlying = false; sim._arrive(a, false); }
        else { a.place = B.g; a.carryBroom = true; sim.travel(a, pl, pos, { noFly: true }); a.carryBroom = false; }
      };
      a.mode = 'fly'; sim.setState(a, 'flying');
      if (f0 > 0) { a.x = A.p[0] + (B.p[0] - A.p[0]) * f0; a.z = A.p[2] + (B.p[2] - A.p[2]) * f0; a.y = Math.max(sim.terrain.heightAt(a.x, a.z), 0) + 25; a.fl.phase = 'air'; a.fl.ground = a.y - 25; a.snap++; }
    };
    if (fromOut) { fly(frac || 0); return true; }
    if (frac !== undefined) { if (frac < 0.4) return false; fly((frac - 0.4) / 0.6); return true; }
    // walk out to the lawn first
    const outer = a.task;
    sim.travel(a, A.g, A.p, { noFly: true });
    a.dest = { place: A.g, pos: A.p, spot: null, final: dest };
    const prevArrive = outer.onArrive;
    outer.onArrive = () => { outer.onArrive = prevArrive; a.dest = dest; fly(0); return false; };
    return true;
  }

  // ------------------------------------------------------------------ arriving
  begin(a, instant) {
    const sim = this.sim, t = a.task, pl = a.place, s = a.spot, k = t.act, R = this.R;
    a.baseAnim = 'idle'; a.baseProp = null;
    a.seated = false; a.seatKind = s ? s.kind : 'stand'; a.seatHeight = s ? s.h : 0; a.prop = null; a.lookW = 0; a.hidden = false; a.asleep = false;
    a.tableHeight = s?.work || 0; a.hero = null; a.plate = null;
    a.subT = 2 + R() * 8; a.actT = instant ? R() * 20 : 0; a.gait = 'walk'; a.hurry = 0;
    if (instant) a.arrivedAt = sim.time - 30;
    if (!(k === 'patrol' || k === 'sneak')) a.lantern = false;
    if (a.indoors || !sim.raining) this.dropShield(a);
    this.dress(a);
    let anim = 'idle';
    const sit = () => { if (s && s.seated) { a.seated = true; return true; } return false; };
    const overflowHide = !s && pl.room && !t.pos;

    switch (k) {
      case 'sleep': case 'infirmary':
        a.asleep = k === 'sleep';
        if (s) { anim = 'sleep'; a.seatHeight = s.h; if (k === 'infirmary' && R() < 0.5) { anim = 'read'; a.seated = true; a.prop = 'book'; } }
        else if (a.followed && pl.room) {
          // someone being watched beds down on the spot rather than vanishing
          anim = 'sleep'; a.seatKind = 'floor'; a.seatHeight = 0;
        }
        else if (pl.room || pl.id === 'hagrid_hut') { a.hidden = true; anim = 'sleep'; }
        else anim = 'sleep';
        break;
      case 'wake':
        anim = 'wake'; a.subT = 3 + R() * 3;
        if (overflowHide && !a.followed && pl.beds.length + pl.stands.length < 40 && a.r1 < 0.6) a.hidden = true;
        break;
      case 'breakfast': case 'lunch': case 'dinner': case 'feast':
        if (a.p.role === 'gamekeeper' && pl.id === 'hagrid_hut') { a.hidden = true; break; }
        if (sit()) { const r = R(); anim = r < 0.62 ? 'eat' : r < 0.82 ? 'talk' : r < 0.94 ? 'listen' : 'sit'; if (anim === 'eat' && R() < 0.25) a.prop = 'goblet'; this.settleAtTable(a, s); }
        else if (pl.id === 'great_hall') {
          anim = 'talk';
        } else anim = 'eat';
        if (!instant) { a.meals++; if (R() < 0.3) a.remember(sim, 'meal', `Enjoyed ${t.label.replace(/^(Breakfast|Lunch|Dinner|Packed|Late|Supper|Sandwiches)/, (m) => m.toLowerCase())}`, 0.3); }
        a.lastMeal = t.label;
        break;
      case 'lesson': case 'detention':
        sit();
        // overflow in a small classroom: some sit on the floor
        if (!a.seated && s && k === 'lesson' && pl.room && pl.source === 'interiors' && a.r2 < 0.5) { a.seated = true; a.seatKind = 'floor'; a.seatHeight = 0.12; }
        anim = this.lessonAnim(a, t);
        if (overflowHide && !a.followed && pl.seats.length && a.r1 < 0.7 && pl.source !== 'fallback') a.hidden = true;
        break;
      case 'teach':
        anim = 'teach'; a.prop = SUBJECTS[t.subject]?.act === 'cast' ? 'wand' : null;
        if (pl.kind === 'flying') a.prop = null;
        break;
      case 'astronomy': sit(); anim = 'watch'; break;
      case 'read': case 'window': sit(); anim = 'read'; a.prop = 'book';
        if (a.seated && s.hero) { a.hero = s.hero; a.x = s.x; a.z = s.z; a.yaw = s.yaw; }
        break;
      case 'library': case 'homework':
        if (sit()) { anim = R() < 0.55 ? 'write' : 'read'; a.prop = anim === 'write' ? 'quill' : 'book'; }
        else { anim = 'read'; a.prop = 'book'; }
        break;
      case 'practice': anim = 'cast'; a.prop = 'wand'; break;
      case 'flying': case 'quidditch': case 'match': case 'broom':
        a.prop = 'broom'; anim = 'idle';
        if (pl.field) {
          const mode = k === 'flying' ? 'lesson' : k === 'broom' ? 'free' : k === 'match' ? 'match' : 'drill';
          if (instant && (k !== 'flying' || R() < 0.6)) { this.takeOff(a, mode, true); return; }
          a.subT = k === 'flying' ? 3 + R() * 10 : 0.5 + R() * 3; t.takeoff = mode;
        }
        break;
      case 'spectate':
        sit(); anim = this.fanAnim(a);
        if (t.block?.fly && pl.field) { this.takeOff(a, 'drill', instant, 'ref'); return; }
        break;
      case 'work':
        if (t.block?.fly && pl.field) { this.takeOff(a, 'drill', instant, 'ref'); return; }
        if (t.inside || (pl.id === 'hagrid_hut')) { a.hidden = true; break; }
        if (sit()) { anim = R() < 0.6 ? 'write' : 'read'; a.prop = anim === 'write' ? 'quill' : 'book'; }
        else anim = pl.kind === 'hospital' ? 'tend' : pl.kind === 'library' ? (R() < 0.5 ? 'read' : 'idle') : pl.teacher === s && s ? 'write' : 'idle';
        if (anim === 'read') a.prop = 'book';
        if (anim === 'write') anim = 'read', a.prop = 'book';
        break;
      case 'tend': anim = 'tend'; break;
      case 'post': anim = 'receive'; a.prop = 'letter'; break;
      case 'patrol': case 'sneak': case 'rounds':
        anim = k === 'patrol' ? 'watch' : 'idle'; a.subT = k === 'sneak' ? 4 + R() * 6 : 1.5 + R() * 4;
        if (k === 'patrol') a.prop = a.p.role === 'caretaker' || a.p.role === 'gamekeeper' || a.r1 < 0.4 ? 'lantern' : 'wand';
        if (k === 'sneak') a.prop = 'wand';
        if (instant && t.route) a.subT = R() * 2;
        break;
      case 'lake': case 'stroll':
        if (s) { anim = sit() ? (R() < 0.5 ? 'talk' : 'sit') : (s.group ? 'listen' : 'watch'); }
        else { anim = 'watch'; a.subT = instant ? R() * 3 : 3 + R() * 6; t.wander = true; }
        break;
      case 'snow': anim = R() < 0.5 ? 'cheer' : 'talk'; break;
      default:
        if (a.p.role === 'gamekeeper' && pl.id === 'hagrid_hut' && k !== 'visit') { anim = 'idle'; }
        if (t.amble && !s) { anim = 'talk'; a.subT = instant ? R() * 2 : 0.4 + R() * 1.6; break; }
        sit();
        anim = s?.group ? (a.seated ? 'sit' : 'listen') : a.seated ? (R() < 0.4 ? 'read' : 'sit') : (R() < 0.3 ? 'watch' : 'idle');
        if (anim === 'read') a.prop = 'book';
        if (k === 'common' && a.seated && R() < 0.3) { anim = 'read'; a.prop = 'book'; }
    }
    a.anim = anim; a.baseAnim = anim; a.baseProp = a.prop;
    if (s?.group && SOCIAL.has(k) && anim !== 'read') { this.converse(a, true); a.baseAnim = a.anim; }
    if (pl.glass) this.dropShield(a);
    else if (!a.indoors && sim.raining && !a.hidden && (t.shieldOk || this.canShield(a)) && !a.seated) { this.raiseShield(a); }
    if (s && !s.group && !s.seated && instant === false && k !== 'lesson') a.yaw = s.yaw;
    sim.setState(a, t.state || STATE[k] || k);
    if (!instant && t.block && !t.leg && !t.stroll && k !== 'sleep' && k !== 'wake' && k !== 'break') {
      if (k === 'lesson' || k === 'flying' || k === 'quidditch' || k === 'match' || k === 'feast' || k === 'astronomy') a.remember(sim, 'did', `${k === 'lesson' ? 'Attended' : 'Joined'} ${t.label}`, 0.6);
      else if (k === 'teach') a.remember(sim, 'did', `Taught ${SUBJECTS[t.subject]?.name || 'a lesson'}`, 0.6);
      else if (!ACTS[k]?.meal && !t.remembered) {
        t.remembered = true;
        const f = a.p.friends.length ? sim.agents[a.p.friends[Math.floor(R() * a.p.friends.length)]] : null;
        const withF = f && f.dest?.place === pl ? f.p.first : null;
        const m = { chat: withF ? `Chatted with ${withF} in ${pl.name}` : `Chatted in ${pl.name}`, library: `Studied in ${pl.name}`, read: `Read a chapter ${pl.outdoor ? 'at' : 'in'} ${pl.name}`, homework: 'Worked on an essay', practice: R() < 0.7 ? 'Got a tricky charm to work' : 'Singed a sleeve practising spells',
          lake: 'Walked along the shore of the Black Lake', lounge: withF ? `Lounged on the grass with ${withF}` : 'Lounged on the grass', snow: 'Had a snowball fight', club: `Went to ${t.label}`, detention: 'Served detention', spectate: 'Watched Quidditch from the touchline', post: 'Sent a letter home', visit: 'Had tea with the gamekeeper',
          common: withF && R() < 0.5 ? `Spent time with ${withF} in ${pl.name}` : null, work: R() < 0.6 ? t.label : null, sneak: 'Slipped out after curfew', patrol: 'Set out on night patrol', tend: `${t.label}`, window: 'Found the quiet window seat free', stroll: `${t.label}` }[k];
        if (m) a.remember(sim, k === 'chat' || k === 'common' ? 'chat' : 'did', m, 0.4);
      }
    }
  }

  /** Nobody sits dead centre on a long bench: shuffle along it, scoot in toward the plate and turn a little. */
  settleAtTable(a, s) {
    if (!s || !s.reach || s.reach < 0.3 || s.reach > 1) return;
    const sc = a.p.appearance.height / 1.72, h1 = hashf(a.id, s.i, 1), h2 = hashf(a.id, s.i, 2), h3 = hashf(a.id, s.i, 3);
    // neighbours drift toward one another in twos
    const pair = (s.i & 1 ? -1 : 1) * (hashf(s.i >> 1, 7) < 0.6 ? 0.10 : -0.04);
    const lat = pair + (h1 - 0.5) * 0.12;
    const fwd = clamp(s.reach - 0.47 * sc + (h2 - 0.5) * 0.08, -0.04, 0.13);
    const turn = (h3 - 0.5) * 0.3 + pair * 0.8;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), lx = fz, lz = -fx; // left of the sitter
    a.x = s.x + fx * fwd + lx * lat; a.z = s.z + fz * fwd + lz * lat;
    a.yaw = s.yaw + turn;
    // plate in the diner's own frame
    const px = s.x + fx * s.reach - a.x, pz = s.z + fz * s.reach - a.z, c = Math.cos(a.yaw), n = Math.sin(a.yaw);
    a.plate = [px * c - pz * n, px * n + pz * c];
  }

  fanAnim(a) {
    const r = this.R(), keen = a.task?.staged || a.task?.block?.label?.includes(' v ') ? 1 : 0.6;
    if (r < 0.22 * keen) return 'cheer';
    if (r < 0.36) return 'talk';
    if (a.seated) return r < 0.7 ? 'sit' : 'listen';
    return r < 0.62 ? 'watch' : r < 0.78 ? 'idle' : r < 0.9 ? 'listen' : 'lookup';
  }

  takeOff(a, mode, instant, role) {
    const sim = this.sim, t = a.task;
    t.takeoff = null;
    const side = t.block?.side ?? t.side ?? (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].indexOf(a.p.house) & 1);
    sim.flight.mount(a, mode, { place: a.place, airborne: instant, side: Math.max(0, side), ...(role ? { role } : {}) });
    if (a.fl.role === 'reserve') a.fl.role = 'chaser';
    a.mode = 'fly'; a.wasFlying = mode !== 'lesson';
    this.dropShield(a);
    sim.setState(a, STATE[t.act] || 'flying');
  }

  /** No room left: choose a neighbouring space instead. */
  overflowTask(a, t, pl) {
    const sim = this.sim, k = t.act;
    if (t.spilled || a.stage || t.noSpill || t.staged || !pl.room) return null;
    if (a.followed && (pl.kind === 'common' || pl.id === 'great_hall' && a.p.isStaff)) return null; // squeeze in anyway
    const c = a.p.cohort, id = a.p.clique.id; let place = null, act = k, label = null;
    if (pl.id === 'great_hall') {
      if (!ACTS[k]?.meal) return null;
      if (a.p.isStaff) { place = 'high_table_chamber'; label = 'Eating in the chamber off the Hall'; }
      else { const L = sim.sched.localTo('entrance_hall'); const opts = ['entrance_hall', 'antechamber', ...L.study, ...L.practice].filter((x) => sim.plan.roomById[x]); place = opts[(id + (t.tries || 0)) % opts.length]; label = `${cap1(k === 'feast' ? 'supper' : k)} just outside the crowded Hall`; }
    } else if (!c) return null;
    else if (!(SOCIAL.has(k) || k === 'read' || k === 'library' || k === 'homework')) return null;
    else if (pl.kind === 'common') { place = c.dorm; act = 'dorm'; label = 'Quiet time in the dormitory'; }
    else if (pl.kind === 'library' || pl.kind === 'study') { const L = sim.sched.localTo(pl.id).study; place = L[id % Math.max(1, L.length)] || c.studies[(id + 1) % c.studies.length] || c.common; label = `Studying in ${sim.places.peek(place)?.name}`; }
    else { const n = pl.room.connections.filter((x) => { const r = sim.plan.roomById[x]; return r && !r.virtual && ['corridor', 'hall', 'landing', 'gallery'].includes(r.kind) && x !== 'great_hall'; }); const L = sim.sched.localTo(pl.id); const opts = [...n, ...L.study, ...L.practice]; place = opts[id % Math.max(1, opts.length)]; if (place) label = `${ACTS[k].label.split(' in ')[0]} in ${sim.places.peek(place).name}`; }
    if (!place || place === pl.id) return null;
    return { act, place, block: t.block, spilled: true, label: label || t.label };
  }

  finishMeal(a) {
    const sim = this.sim, b = a.task.block;
    if (a.p.isStaff || a.stage) return;
    const next = a.plan[a.bi + 1]; if (!next) { a.task = { ...a.task, block: { ...b, stay: 0 } }; return; }
    if ((next.go - sim.hour) * sim.secPerHour < 12) { if ((this.queueN?.[a.p.house] || 0) > 0 && a.place?.id === 'great_hall') { a.bi = a.bi + 1; a.block = next; sim.assign(a, this.taskFor(a, next)); } else a.arrivedAt = sim.time - 5; return; }
    const L = sim.sched.localTo('great_hall');
    const id = a.p.clique.id, r = hashf(id, sim.day, a.bi);
    let place, act = 'chat';
    const toward = sim.places.peek(next.place);
    if (next.act === 'common' || next.act === 'sleep' || (b.act === 'dinner' && r < 0.8) || (ACTS[next.act]?.fixed && (next.go - sim.hour) * sim.secPerHour < 30)) { sim.thinkBudget--; a.bi = a.bi + 1; a.block = next; sim.assign(a, this.taskFor(a, next)); return; }
    if (a.followed && ACTS[next.act]?.fixed) { a.bi = a.bi + 1; a.block = next; sim.assign(a, this.taskFor(a, next)); return; }
    if (a.followed && (next.go - sim.hour) * sim.secPerHour < 50) { a.arrivedAt = sim.time; return; }
    if (!sim.raining && r < 0.3 && b.act !== 'dinner') place = r < 0.18 ? 'west_court' : r < 0.23 ? 'front_lawn' : 'courtyard';
    else if (toward && ACTS[next.act]?.fixed && r < 0.7) { a.bi = a.bi + 1; a.block = next; sim.assign(a, this.taskFor(a, next)); return; }
    else { const opts = ['entrance_hall', ...L.study, ...L.practice, ...(L.gallery ? [L.gallery] : [])]; place = opts[id % opts.length]; if (place !== 'entrance_hall') act = r < 0.8 ? 'read' : 'chat'; }
    sim.assign(a, { act, place, block: b, sub: true, after: true, label: `${act === 'read' ? 'Reading' : 'Chatting'} after ${b.act}` });
  }

  lessonAnim(a, t) {
    const R = this.R, S = SUBJECTS[t.subject]; let act = t.block?.exam && t.block.period < 2 ? 'write' : S?.act || 'write';
    if (t.indoorAlt) act = 'write';
    if (t.act === 'detention') act = a.seated ? 'write' : 'tend';
    const r = R();
    // class rhythm: lecture phases alternate with practice phases
    const phase = Math.floor((this.sim.time + (a.place?.idx || 0) * 13) / 25) % 3;
    let anim;
    if (act === 'cast') anim = phase === 0 ? (r < 0.6 ? 'listen' : 'write') : r < 0.6 ? 'cast' : r < 0.8 ? 'listen' : 'read';
    else if (act === 'tend') anim = r < (phase === 0 ? 0.3 : 0.75) ? 'tend' : r < 0.9 ? 'listen' : 'write';
    else if (act === 'watch') anim = r < 0.7 ? 'watch' : 'listen';
    else anim = r < 0.5 ? 'write' : r < 0.8 ? 'listen' : r < 0.93 ? 'read' : (t.subject === 'history' && a.p.personality.studious < 0.4 && a.seated ? 'sleep' : 'talk');
    if ((!a.seated || a.seatKind === 'floor') && anim === 'write') anim = a.seated ? 'read' : 'listen';
    if (!a.seated && anim === 'sleep') anim = 'idle';
    a.prop = anim === 'cast' ? 'wand' : anim === 'write' ? 'quill' : anim === 'read' ? 'book' : null;
    return anim;
  }

  // ------------------------------------------------------------------ conversation
  converse(a, init) {
    const g = a.spot?.group; if (!g || a.shield) return;
    const sim = this.sim;
    if (sim.time > (g.until || 0) || !g.spots[g.speaker]?.owner) {
      const occ = []; g.spots.forEach((s, i) => { if (s.owner && s.owner.mode === 'act' && s.owner.spot === s) occ.push(i); });
      g.n = occ.length;
      if (occ.length) {
        // chattier members hold the floor more often
        let best = occ[0], bw = -1;
        for (const i of occ) { const o = g.spots[i].owner; const w = this.R() * (0.4 + o.p.personality.social) * (i === g.speaker ? 0.4 : 1); if (w > bw) { bw = w; best = i; } }
        g.speaker = best;
      }
      g.until = sim.time + 2.5 + this.R() * 5;
      g.laugh = this.R() < 0.08;
    }
    const sp = g.spots[g.speaker]?.owner;
    if (a.baseProp === 'book' && a.baseAnim === 'read') return;
    if (!sp || (g.n || 0) < 2 || sp.mode !== 'act') { a.anim = a.seated ? 'sit' : 'idle'; a.lookW = 0; if (!sp || sp.mode !== 'act') g.until = 0; return; }
    if (sp === a) {
      a.anim = 'talk';
      const o = g.spots.find((s) => s.owner && s.owner !== a && s.owner.mode === 'act')?.owner;
      if (o) this.look(a, o.x, o.y + this.eye(o), o.z, 0.8);
    } else {
      a.anim = g.laugh && a.r1 < 0.5 && !a.seated ? 'cheer' : a.seated ? (a.r2 < 0.5 ? 'listen' : 'sit') : 'listen';
      if (g.laugh && a.anim === 'cheer') a.anim = 'talk';
      this.look(a, sp.x, sp.y + this.eye(sp), sp.z, 0.85);
    }
  }
  eye(o) { const h = o.p.appearance.height; return o.seated ? o.seatHeight + h * 0.42 : h * 0.93; }
  look(a, x, y, z, w = 1) { a.lookX = x; a.lookY = y; a.lookZ = z; a.lookW = w; }

  // ------------------------------------------------------------------ ticking
  tick(a, el) {
    const sim = this.sim, t = a.task; if (!t) return;
    if (a.react) { this.reactTick(a, el); if (a.react) return; }
    if (a.mode === 'move') { if (a.tier === 0) { if (t.abreast && !a.glanceOn) this.abreast(a, t); this.glance(a, el); this.passBy(a, el); } return; }
    if (a.mode !== 'act' || t.hold || t.again) return;
    a.actT += el; a.subT -= el;
    const k = t.act, R = this.R;

    if (a.tier === 0 && !a.hidden) {
      if (a.spot?.group && (SOCIAL.has(k) || k === 'lake' || t.social) && !a.glanceOn) this.converse(a);
      this.glance(a, el);
      if (a.anim === 'cast' && k !== 'snow' && a.camD < 45 && R() < el * 0.35) sim.fx?.spark?.(a);
    } else if (a.lookW && !a.glanceOn && a.tier === 1) a.lookW = 0;

    if (a.subT > 0) return;
    if (t.deferred && t.queued) { this.queueTick(a, t); return; }
    a.subT = 5 + R() * 10;
    if (a.shield && !a.seated && !t.takeoff) { a.anim = 'shield'; a.prop = 'wand'; return; }
    switch (k) {
      case 'wake': a.anim = a.anim !== 'wake' && R() < 0.25 ? 'wake' : 'idle'; break;
      case 'breakfast': case 'lunch': case 'dinner': case 'feast': {
        if (t.postUntil > sim.time) { a.anim = 'read'; a.prop = 'letter'; a.lookW = 0; break; }
        a.prop = null; a.lookW = 0;
        if (!a.seated) { a.anim = R() < 0.5 ? 'eat' : 'talk'; break; }
        const r = R(), soc = a.p.personality.social;
        a.anim = r < 0.62 - soc * 0.25 + a.hunger * 0.2 ? 'eat' : r < 0.86 ? 'talk' : r < 0.95 ? 'listen' : k === 'breakfast' ? 'read' : k === 'feast' ? 'cheer' : 'sit';
        if (a.anim === 'read') a.prop = 'book';
        if (a.anim === 'eat' && R() < 0.3) a.prop = 'goblet';
        if ((a.anim === 'talk' || a.anim === 'listen') && a.tier === 0 && a.spot?.group) { const o = a.spot.group.spots[Math.floor(R() * a.spot.group.spots.length)].owner; if (o && o !== a) this.look(a, o.x, o.y + this.eye(o), o.z, 0.7); if (a.anim === 'talk' && R() < 0.05) sim.say(a, 'chat'); }
        break;
      }
      case 'lesson': case 'detention':
        a.anim = this.lessonAnim(a, t);
        if (a.tier === 0) { const tc = a.place.teacher; if (tc && (a.anim === 'listen' || a.anim === 'watch')) this.look(a, tc.x, tc.y + 1.6, tc.z, 0.8); else a.lookW = 0; }
        break;
      case 'teach': {
        const S = SUBJECTS[t.subject];
        a.anim = R() < 0.7 ? 'teach' : S?.act === 'cast' ? 'cast' : 'idle';
        if (a.anim === 'cast') a.prop = 'wand';
        if (R() < 0.15) sim.say(a, 'teach');
        break;
      }
      case 'library': case 'homework':
        if (a.seated) { const r = R(); a.anim = r < 0.5 ? 'write' : r < 0.85 ? 'read' : r < 0.93 ? 'sit' : a.fatigue > 0.7 ? 'sleep' : 'listen'; a.prop = a.anim === 'write' ? 'quill' : a.anim === 'read' ? 'book' : null; }
        break;
      case 'read': case 'window':
        if (k === 'window' && a.place.hero && !a.place.hero.owner && !a.stage) { const nt = { ...t, spot: a.place.hero }; a.task = null; sim.assign(a, nt); return; }
        if (k === 'read' && a.seated && R() < 0.15) { a.anim = a.anim === 'read' ? 'sit' : 'read'; a.prop = a.anim === 'read' ? 'book' : null; }
        else if (a.anim !== 'read') { a.anim = 'read'; a.prop = 'book'; }
        break;
      case 'practice':
        a.anim = R() < 0.75 ? 'cast' : R() < 0.5 ? 'cheer' : 'grumble';
        if (a.anim !== 'cast') { a.subT = 2.5; if (R() < 0.2) sim.say(a, 'cast'); }
        break;
      case 'flying': case 'quidditch': case 'match': case 'broom':
        if (t.takeoff) this.takeOff(a, t.takeoff, false);
        break;
      case 'spectate': a.anim = this.fanAnim(a); a.subT = a.anim === 'cheer' ? 2.5 + R() * 3 : 4 + R() * 8; break;
      case 'astronomy': a.anim = R() < 0.7 ? 'watch' : R() < 0.5 ? 'lookup' : 'write'; if (!a.seated && a.anim === 'write') a.anim = 'listen'; break;
      case 'patrol': case 'sneak': case 'rounds': this.nextLeg(a, t); break;
      case 'lake': case 'stroll': if (t.wander) this.wander(a, t); else if (!a.spot?.group) a.anim = R() < 0.7 ? (a.seated ? 'sit' : 'watch') : a.seated ? 'read' : 'idle'; break;
      case 'snow': a.anim = ['cheer', 'talk', 'cast', 'tend', 'listen'][Math.floor(R() * 5)]; a.subT = 2 + R() * 4; if (a.anim === 'cast' && a.tier === 0) sim.fx?.snowball?.(a); break;
      case 'tend': a.anim = a.anim === 'tend' && R() < 0.3 ? 'idle' : 'tend'; break;
      case 'work':
        if (!a.seated && !a.hidden && a.place.room && (a.place.kind === 'library' || a.place.kind === 'hospital') && R() < 0.5) this.wander(a, t);
        else if (a.seated) { a.anim = R() < 0.6 ? 'write' : 'read'; a.prop = a.anim === 'write' ? 'quill' : 'book'; }
        break;
      case 'post': a.anim = a.anim === 'receive' ? 'watch' : 'idle'; a.prop = null; break;
      default:
        if (t.amble && !a.spot) { const w = this.cliqueSpot.get('w' + a.p.clique.id); if (w && w.by !== a && w.place === a.place && w.by.task?.amble && w.by.mode === 'act' && sim.time - w.t < 40 && (t.waited = (t.waited || 0) + 1) < 8) { a.subT = 0.4; break; } t.waited = 0; this.wander(a, t); break; }
        if (SOCIAL.has(k)) {
          if (a.tier === 1 && a.spot?.group) a.anim = R() < 0.35 ? 'talk' : a.seated ? 'sit' : 'listen';
          else if (a.anim === 'talk' && R() < 0.12) { sim.say(a, 'chat'); const o = a.spot?.group?.spots.find((s) => s.owner && s.owner !== a)?.owner; if (o && R() < 0.5) a.remember(sim, 'chat', `Chatted with ${o.p.name}`, 0.4); }
          if (k === 'common' && a.seated && R() < 0.1) { if (a.baseAnim === 'read') { a.baseAnim = a.anim = 'sit'; a.baseProp = a.prop = null; } else { a.baseAnim = a.anim = R() < 0.5 ? 'read' : 'write'; a.baseProp = 'book'; a.prop = a.anim === 'read' ? 'book' : 'quill'; if (a.anim === 'write') a.baseAnim = 'read'; } }
        }
    }
  }

  nextLeg(a, t) {
    if (!t.route || !t.route.length) { a.subT = 10; return; }
    if (t.act === 'patrol' && this.R() < 0.3) this.sim.say(a, 'patrol');
    if (t.act === 'sneak' && this.R() < 0.4) this.sim.say(a, 'sneak');
    t.leg = ((t.leg || 0) + 1) % t.route.length;
    const nt = { ...t, place: t.route[t.leg], onArrive: null };
    if (t.route.length === 1) { this.wander(a, t); return; }
    this.sim.assign(a, nt);
  }

  /** Friends out for a stroll keep pace and chat. */
  abreast(a, t) {
    const L = t.pal; if (!L) return;
    if (!L.task?.abreast || L.mode !== 'move' || !L.route || Math.hypot(L.x - a.x, L.z - a.z) > 6) { t.speed = 1.25 / a.pace; if (a.gait === 'talk') a.gait = 'walk'; return; }
    const r = L.route, ahead = (a.x - L.x) * r.dir[L.seg * 2] + (a.z - L.z) * r.dir[L.seg * 2 + 1];
    t.speed = (1.25 * clamp(1 - ahead * 0.3, 0.65, 1.5)) / a.pace;
    const ph = Math.floor(this.sim.time / 4 + L.r1 * 10) % 3, sp = ph === 0 ? a : ph === 1 ? L : null;
    for (const [m, o] of [[a, L], [L, a]]) {
      if (m.gait === 'walk' || m.gait === 'talk') m.gait = m === sp && !this.sim.raining ? 'talk' : 'walk';
      if (sp) this.look(m, o.x + Math.sin(o.yaw) * 0.6, o.y + this.eye(o), o.z + Math.cos(o.yaw) * 0.6, 0.7); else m.lookW = 0;
    }
  }

  wander(a, t) {
    const sim = this.sim, pl = a.place, R = this.R;
    let pos;
    // companions follow the same wander target
    const key = 'w' + a.p.clique.id;
    let w = this.cliqueSpot.get(key);
    if (w && w.place === pl && sim.time - w.t < 25 && w.by !== a) {
      if (t.amble) {
        // walk abreast of the friend in front
        const dx = w.pos[0] - a.x, dz = w.pos[2] - a.z, l = Math.hypot(dx, dz) || 1; w.n = (w.n || 0) + 1;
        const o = (w.n % 2 ? 0.85 : -0.85) * Math.ceil(w.n / 2);
        pos = [w.pos[0] + (dz / l) * o, w.pos[1], w.pos[2] - (dx / l) * o];
        if (pl.yard && !sim.router.space.isFree(pl.yard.g, pos[0], pos[2])) pos = w.pos.slice();
        w.pal = a;
      } else pos = [w.pos[0] + (a.r1 - 0.5) * 2.4, w.pos[1], w.pos[2] + (a.r2 - 0.5) * 2.4];
    }
    else {
      if (pl.wander) {
        const W = pl.wander; let i = t.wi ?? Math.floor(hashf(a.p.clique.seed, sim.day) * W.length * 0.6);
        let dir = t.wdir || 1; i += dir * (4 + Math.floor(R() * 8));
        const max = Math.floor(W.length * 0.8); if (i >= max) { i = max - 1; dir = -1; } if (i < 0) { i = Math.min(3, W.length - 1); dir = 1; }
        t.wi = i; t.wdir = dir; pos = [W[i][0], W[i][1], W[i][2] + 2 + R() * 5];
      } else { pos = sim.places.loose(pl, R(), R()); if (t.amble) for (let i = 0; i < 4 && Math.hypot(pos[0] - a.x, pos[2] - a.z) < 12; i++) pos = sim.places.loose(pl, R(), R()); }
      w = { place: pl, pos, t: sim.time, by: a, wi: t.wi, wdir: t.wdir }; this.cliqueSpot.set(key, w);
    }
    if (!pl.room) { pos = [pos[0], sim.terrain.heightAt(pos[0], pos[2]), pos[2]]; if (pos[1] < 0.3) pos = [w.pos[0], w.pos[1], w.pos[2]]; }
    const nt = { ...t, place: pl.id, pos, stroll: true, wi: w.wi, wdir: w.wdir, onArrive: null };
    if (t.act === 'work') { nt.noSpill = true; }
    if (t.amble) { nt.speed = 1.25 / a.pace; nt.noBoost = true; nt.abreast = true; nt.pal = w.by !== a ? w.by : null; }
    sim.assign(a, nt);
  }

  /** Friends wave and rivals bristle when they pass in a corridor. */
  passBy(a, el) {
    const sim = this.sim;
    if (a.passT) { a.passT -= el; if (a.passT <= 0) { a.passT = 0; if (!a.glanceOn) a.lookW = 0; } return; }
    if (a.camD > 22 || a.glanceOn || a.p.isStaff || sim.time < (a.passCool || 0) || this.R() > el * 0.8) return;
    if (!this._pass(a, a.p.rivals, true)) this._pass(a, a.p.friends, false);
  }
  _pass(a, list, rival) {
    const sim = this.sim, ax = a.x, az = a.z;
    {
      for (let k = 0; k < list.length; k++) {
        const o = sim.agents[list[k]];
        if (!o) continue;
        const dx = o.x - ax, dz = o.z - az;
        if (dx > 5 || dx < -5 || dz > 5 || dz < -5) continue;
        if (o.hidden || o.asleep || o.fl || Math.abs(o.y - a.y) > 1.5) continue;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > 5 || d < 0.5) continue;
        if (!rival && o.dest && a.dest && o.dest.place === a.dest.place) continue; // walking together anyway
        if ((dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d < 0) continue;
        this.look(a, o.x, o.y + this.eye(o), o.z, 0.9); a.passT = 1.6; a.passCool = sim.time + 20 + a.r1 * 20;
        if (rival) { a.mood = Math.max(0, a.mood - 0.05); if (sim.say(a, 'rival')) a.remember(sim, 'rival', 'Traded barbs with ' + o.p.name, 0.8); }
        else { a.mood = Math.min(1, a.mood + 0.03); if (this.R() < 0.5 && sim.say(a, 'friend')) a.remember(sim, 'chat', 'Bumped into ' + o.p.first, 0.3); }
        return true;
      }
      return false;
    }
  }

  glance(a, el) {
    const sim = this.sim;
    if (a.asleep || a.hidden || (a.hero && a.stage)) return;
    const P = sim.player || sim.cam;
    const dx = P[0] - a.x, dz = P[2] - a.z, dy = P[1] - a.y;
    if (!a.glanceOn && (dx > 6 || dx < -6 || dz > 6 || dz < -6)) return;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (a.glanceOn) {
      a.glanceT -= el;
      if (a.glanceT <= 0 || d > 9) { a.glanceOn = false; a.lookW = 0; a.glanceCool = sim.time + 8 + a.r1 * 15; }
      else this.look(a, P[0], sim.player ? P[1] + 1.6 : P[1], P[2], 0.9);
      return;
    }
    if (d > 6 || Math.abs(dy) > 3 || sim.time < (a.glanceCool || 0)) return;
    const facing = (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / (d || 1);
    if (facing < -0.3) return;
    if (this.R() < el * (0.25 + a.p.personality.curious * 0.6)) {
      a.glanceOn = true; a.glanceT = 1.5 + this.R() * 2.5;
      this.look(a, P[0], sim.player ? P[1] + 1.6 : P[1], P[2], 0.9);
      if (d < 3.5 && this.R() < 0.15 + a.p.personality.social * 0.2) {
        const met = a.recalls('player');
        if (sim.say(a, met && this.R() < 0.5 ? 'again' : (sim.world.night > 0.6 && sim.hour > 21) || sim.hour < 5 ? 'greetNight' : 'greet')) a.remember(sim, 'player', 'Met a visitor wandering the castle', 1.5);
      }
    } else a.glanceCool = sim.time + 1;
  }

  actStep(a, dt) {
    // standing characters turn gently toward what holds their attention
    if (a.faceYaw !== undefined && a.faceYaw !== null && !a.seated) a.yaw = turnTo(a.yaw, a.faceYaw, 3 * dt);
    if (this.sim.cold && !a.indoors) this.breathe(a, dt);
  }
  breathe(a, dt) {
    a.breathT -= dt * (a.speed > 2.5 ? 1.8 : 1);
    if (a.breathT <= 0) { a.breathT = 2.6 + a.r2 * 1.6; if (a.camD < 28) { this.sim.fx?.breath?.(a); if (a.camD < 12 && !a.p.isStaff && this.R() < 0.02) this.sim.say(a, 'cold'); } }
  }
  stride(a, moved, dt) {
    const sim = this.sim;
    if (a.indoors) { if (a.camD < 10) { a.stepAcc += moved; if (a.stepAcc > 0.75) { a.stepAcc = 0; sim.fx?.step?.(a, false); } } return; }
    if (sim.cold) this.breathe(a, dt);
    a.stepAcc += moved;
    const strideL = (a.speed > 2.7 ? 1.15 : 0.72) * (a.p.appearance.height / 1.7);
    if (a.stepAcc >= strideL) {
      a.stepAcc = 0; a.foot ^= 1;
      if (sim.snowy && a.camD < 30 && (this.printBudget = (this.printBudget ?? 20) - 1) > 0 && a.route && a.route.type[a.seg] === SEG.OUT) {
        const off = (a.foot ? 0.11 : -0.11), c = Math.cos(a.yaw), s = Math.sin(a.yaw);
        sim.stats.footprints++;
        sim.events.emit('surface:footprint', { position: [a.x + c * off, a.y, a.z - s * off], yaw: a.yaw, size: +(1.15 * a.p.appearance.height / 1.75).toFixed(2), foot: a.foot ? 'left' : 'right', source: 'npc' });
      }
      if (a.camD < 10) sim.fx?.step?.(a, true);
    }
  }

  // ------------------------------------------------------------------ extreme time-lapse
  tickLapse(a, el) {
    // Days pass in seconds: keep a representative, slowly drifting crowd instead of strobing everyone.
    const sim = this.sim;
    if (a.lapseUntil > sim.time && a.task) { if (a.mode === 'act') { a.subT -= el; } return; }
    if (sim.thinkBudget <= 0) return;
    sim.thinkBudget -= 1;
    a.lapseUntil = sim.time + 6 + a.r1 * 10;
    const c = a.p.cohort; const r = this.R();
    let t;
    const out = !sim.raining;
    if (!c) t = { act: 'work', place: a.p.office || 'staff_room', label: 'Working' };
    else if (a.p.reader === 1) t = { act: 'window', place: 'hero_study', label: ACTS.window.label };
    else if (r < 0.16 && out) t = { act: r < 0.03 && sim.snowy ? 'snow' : 'chat', place: r < 0.09 ? 'courtyard' : sim.sched.courts[a.p.clique.id % sim.sched.courts.length], label: 'In the courtyard' };
    else if (r < 0.24 && out) t = { act: 'stroll', place: r < 0.2 ? 'front_lawn' : 'courtyard', label: 'Crossing the grounds', wander: true };
    else if (r < 0.26 && out && a.p.team) t = { act: 'quidditch', place: 'quidditch_pitch', label: ACTS.quidditch.label };
    else if (r < 0.5) t = { act: 'lunch', place: 'great_hall', label: 'In the Great Hall' };
    else if (r < 0.6) t = { act: 'common', place: c.common, label: ACTS.common.label };
    else if (r < 0.7) t = { act: 'rounds', place: 'entrance_hall', route: ['entrance_hall', ...sim.sched.corridors.slice((a.id % 10), (a.id % 10) + 3)], label: 'Hurrying to class', leg: 0 };
    else t = { act: 'dorm', place: c.dorm, label: ACTS.dorm.label };
    t.lapse = true;
    a.bi = -1; a.override = null;
    if (a.task?.lapse && a.task.placeId === t.place) return;
    sim._drop(a); a.mode = 'act';
    sim.assign(a, t, { instant: true });
  }

  // ------------------------------------------------------------------ blocked routes
  onBlocked(a, k) {
    const sim = this.sim, r = a.route, E = r.edges[k], P = a.p.personality;
    const name = E.stair?.name || (E.door ? 'a doorway' : 'the passage');
    // where along the route does the obstacle begin?
    let at = r.edgeStart[k], ahead = false;
    for (let i = a.seg; i < r.n; i++) if (r.ei[i] === k && r.type[i] !== SEG.WALK && r.type[i] !== SEG.OUT) { at = r.cum[i]; ahead = true; break; } else if (r.ei[i] > k) break;
    if (!ahead && r.ei[a.seg] === k) {
      // already across the flight and walking off its far landing
      for (let i = a.seg - 1; i >= 0 && r.ei[i] === k; i--) if (r.type[i] !== SEG.WALK && r.type[i] !== SEG.OUT) {
        let j = a.seg; while (j < r.n && r.ei[j] === k) j++;
        if (j >= r.n) return;
        a.rideK = k; this.truncate(a, j); return;
      }
    }
    let onIt = r.ei[a.seg] === k && r.type[a.seg] !== SEG.WALK && r.type[a.seg] !== SEG.OUT;
    if (!onIt && r.ei[a.seg] === k && E.src.state === 'moving') { const W = sim.env.collision?.world || sim.env.collision; if (W?.dynamic?.size) onIt = !!W.groundAt(a.x, a.z, a.y + 1, { terrain: false }).collider?.dynamic; }
    a.remember(sim, 'blocked', `Found ${name} ${E.src.state === 'moving' || E.kind === 'moving' ? 'moving' : 'blocked'}`, 1.3);
    if (onIt) { this.rideOut(a, k, E); return; }
    const dist = at - a.s;
    a.blocked = k; a.mood = Math.max(0, a.mood - 0.1);
    const moving = E.src.state === 'moving' || E.kind === 'moving';
    const fooled = a.memory.filter((m) => m.kind === 'blocked').length > 1;
    let choice;
    const x = this.R();
    const pWait = (moving ? 0.45 : 0.25) * (0.4 + P.patience * 1.2) * (fooled ? 0.6 : 1) * (a.hurry > 0.5 ? 0.5 : 1);
    const pGrumble = 0.15 + P.temper * 0.35;
    if (a.p.isStaff) choice = x < 0.7 ? 'detour' : 'wait';
    else if (dist > 90) choice = x < 0.85 ? 'detour' : 'wait';   // far away: news travels, quietly reroute
    else choice = x < pWait ? 'wait' : x < pWait + pGrumble ? 'grumble' : 'detour';
    a.blockChoice = choice; a.blockName = name;
    if (!a.seen && a.tier === 1 && !sim.opts.allEvents) {
      // unobserved: resolve cheaply but keep the same mix of outcomes
      if (choice === 'wait') { sim.stats.waits++; a.stopAt = Math.max(a.s, at - 1 - a.r1 * 3); }
      else { if (choice === 'grumble') sim.stats.grumbles++; this.detour(a); }
      return;
    }
    if (choice === 'detour') {
      if (dist < 25 && this.R() < 0.5) this.holdFor(a, 'notice', 0.4 + a.r2 * 0.8, 'idle');
      else this.detour(a);
      return;
    }
    if (choice === 'grumble') sim.stats.grumbles++; else sim.stats.waits++;
    a.stopAt = Math.max(a.s, at - 0.8 - a.r1 * 4);
    if (choice === 'grumble') a.stopAt = Math.max(a.s, Math.min(a.stopAt, a.s + a.r2 * 6));
  }

  rideOut(a, k, E) {
    // Caught on the flight itself: ride it if it is moving under us, otherwise hurry off the far end.
    const sim = this.sim, r = a.route;
    let i = a.seg;
    while (i < r.n && r.ei[i] === k) i++;
    const C = sim.env.collision, W = C?.world || C;
    if (W?.dynamic?.size && E.src.state === 'moving') {
      const g = W.groundAt(a.x, a.z, a.y + 1, { terrain: false });
      if (g.collider?.dynamic) { a.mode = 'hold'; a.hold = { kind: 'ride', col: g.collider, t: 20, lx: a.x - g.collider.center[0], ly: a.y - g.collider.center[1], lz: a.z - g.collider.center[2], yaw0: g.collider.yaw, edge: E }; a.anim = 'wait'; a.speed = 0; sim.setState(a, 'waiting'); return; }
    }
    a.blocked = -1; a.hurry = 1;
    // finish crossing, then replan from the far side
    a.rideK = k;
    this.truncate(a, i);
  }
  truncate(a, i) {
    // stop at the end of the current flight and replan there
    const r = a.route; a.stopAt = Math.min(r.cum[Math.min(i, r.n)], r.len - 0.01); a.blockChoice = 'crossed'; a.blocked = a.rideK;
    if (a.stopAt <= a.s) a.stopAt = a.s;
  }

  holdFor(a, kind, t, anim) { a.mode = 'hold'; a.hold = { kind, t }; a.anim = anim; a.speed = a.v = a.vx = a.vz = 0; this.sim.setState(a, kind === 'wait' ? 'waiting' : kind === 'grumble' ? 'grumble' : kind === 'react' ? a.state : 'blocked'); }

  reachBlock(a) {
    const sim = this.sim, c = a.blockChoice;
    a.stopAt = Infinity; a.speed = a.v = 0; a.vx = a.vz = 0;
    if (c === 'crossed') { a.blocked = -1; const r = a.route; const k = a.rideK; a.seg = Math.min(r.n - 1, a.seg); this.replanFrom(a, r.seq[k]); return; }
    if (c === 'wait') {
      this.holdFor(a, 'wait', 6 + a.p.personality.patience * 14 + a.r2 * 4, 'wait');
      a.goal = `Waiting for ${a.blockName}`;
      if (this.R() < 0.3) sim.say(a, 'wait');
    } else {
      this.holdFor(a, 'grumble', 2 + a.r1 * 2.5, 'grumble');
      a.goal = `Grumbling about ${a.blockName}`;
      sim.say(a, 'grumble', !!sim.opts.allEvents);
    }
  }
  replanFrom(a, node) {
    const sim = this.sim;
    a.route = null; a.blocked = -1; a.mode = 'act';
    sim.stats.repaths++; a.repaths++;
    a.forceFrom = node;
    sim.travel(a, a.dest.place, a.dest.pos, { noFly: true });
  }

  detour(a) {
    const sim = this.sim;
    sim.stats.detours++;
    const knows = !a.p.isStaff && a.p.year >= 3 && (a.p.personality.mischief + a.p.personality.curious) * 0.5 + a.r2 * 0.4 > 0.75;
    const talk = a.seen && this.R() < 0.35;
    a.goal = `Detouring around ${a.blockName || 'an obstacle'}`;
    const r = a.route;
    if (r && a.blocked >= 0) { a.forceFrom = a.blocked === 0 ? r.from : r.seq[a.blocked - 1]; const e = r.ei[a.seg]; if (e < a.blocked && !(e < 0 && a.blocked === 0)) a.forceFrom = null; if (e > a.blocked) a.forceFrom = null;
      if (a.forceFrom != null && e >= 0) {
        // turn back the way we came rather than cutting across to the node
        const back = []; let i = a.seg, crossed = false;
        while (i >= 0 && r.ei[i] === e) { if (r.type[i] !== SEG.WALK && r.type[i] !== SEG.OUT) { crossed = true; break; } back.push({ p: [r.xyz[i * 3], r.xyz[i * 3 + 1], r.xyz[i * 3 + 2]], t: r.type[i], w: Math.min(r.hw[i], 0.6), r: r.rooms[i] }); i--; }
        if (crossed) { a.forceFrom = r.seq[e]; const on = []; for (let j = a.seg; j < r.n && r.ei[j] === e; j++) on.push({ p: [r.xyz[j * 3 + 3], r.xyz[j * 3 + 4], r.xyz[j * 3 + 5]], t: r.type[j], w: Math.min(r.hw[j], 0.6), r: r.rooms[j] }); a.carry = on; }
        else if (back.length > 1) a.carry = back;
      } }
    a.detoured = sim.time;
    sim.repath(a, { secret: knows, then: talk ? (nr) => sim.say(a, nr.edges.some((e) => e.secret) ? 'secret' : 'detour') : undefined });
    sim.setState(a, 'rerouting');
  }
  unblocked(a) {
    a.blocked = -1; a.stopAt = Infinity;
    if (a.mode === 'hold' && a.hold && ['wait', 'grumble', 'notice'].includes(a.hold.kind)) { a.mode = 'move'; a.hold = null; a.delay = a.r1 * 0.8; }
    if (a.task && a.dest) a.goal = this.goalText(a, a.task, a.dest.place, true);
    this.sim.setState(a, 'walking');
  }
  noRoute(a, destNode) {
    const sim = this.sim;
    a.route = a.route || null;
    a.mode = 'hold'; a.hold = { kind: 'nopath', t: 8 + a.r1 * 8, n: (a.noPathN = (a.noPathN || 0) + 1) };
    a.anim = 'wait'; a.speed = a.v = a.vx = a.vz = 0;
    a.goal = 'Stuck: no way through';
    sim.setState(a, 'waiting');
    if (a.noPathN === 1) { sim.say(a, 'stuck'); a.remember(sim, 'stuck', 'Was stranded with no way through', 1.5); }
  }
  holdStep(a, dt) {
    const h = a.hold, sim = this.sim; if (!h) { a.mode = a.route ? 'move' : 'act'; return; }
    h.t -= dt;
    if (h.kind === 'ride') {
      const c = h.col, dyaw = c.yaw - h.yaw0, cs = Math.cos(dyaw), sn = Math.sin(dyaw);
      a.x = c.center[0] + h.lx * cs + h.lz * sn; a.z = c.center[2] - h.lx * sn + h.lz * cs; a.y = c.center[1] + h.ly;
      const live = sim.nav.edges.get(h.edge.id);
      if ((live && live.enabled && h.t < 19.5) || h.t <= 0) {
        a.hold = null; a.route = null; a.mode = 'act';
        if (sim.nav.version !== sim.router.version) sim._onNav(null);
        if (!this.walkOff(a, sim.router.edgeIndex.get(h.edge.id))) { const n = sim.router.nearest(a.x, a.y, a.z, (n) => Math.abs(n.y - a.y) < 3); a.forceFrom = n ? n.i : null; }
        sim.repath(a);
      }
      return;
    }
    if (h.kind === 'react') { if (h.t <= 0) this.endReact(a); return; }
    if (h.t > 0) return;
    switch (h.kind) {
      case 'notice': case 'grumble': a.hold = null; a.mode = 'move'; this.detour(a); break;
      case 'wait': a.hold = null; a.mode = 'move'; if (this.R() < 0.5) sim.say(a, 'grumble'); this.detour(a); break;
      case 'trip': a.hold = null; a.mode = 'move'; sim.setState(a, 'walking'); break;
      case 'nopath':
        a.hold = null;
        if (h.n >= 4 && !a.seen && a.dest) { a.noPathN = 0; sim.stats.teleportsHidden++; sim.place_(a, a.dest.pos); break; }
        sim.repath(a, { secret: h.n >= 2 });
        break;
      default: a.hold = null; a.mode = a.route ? 'move' : 'act';
    }
  }
  /** After riding a moving stair, leave it along its new line toward whichever end suits the journey. */
  walkOff(a, e) {
    const sim = this.sim, R = sim.router;
    if (!e || e.dead || !e.open || !e.geo || e.geo.length < 2 || !a.dest) return false;
    const G = e.geo; let k = 0, bd = Infinity;
    for (let i = 0; i < G.length; i++) { const p = G[i].p, d = Math.hypot(p[0] - a.x, p[1] - a.y, p[2] - a.z); if (d < bd) { bd = d; k = i; } }
    if (bd > 6) return false;
    const tree = R.tree(a.destNode ?? a.dest.place.node, a.profile, 0);
    const len = (dir) => { let l = 0; for (let i = k; G[i + dir]; i += dir) l += Math.hypot(G[i].p[0] - G[i + dir].p[0], G[i].p[1] - G[i + dir].p[1], G[i].p[2] - G[i + dir].p[2]); return l; };
    const ca = len(-1) + tree.dist[e.a], cb = len(1) + tree.dist[e.b];
    if (!isFinite(Math.min(ca, cb))) return false;
    const dir = ca < cb ? -1 : 1, lead = [];
    for (let i = k; G[i + dir]; i += dir) { const g = dir > 0 ? G[i + 1] : G[i]; lead.push({ p: G[i + dir].p, t: g.t, w: Math.min(g.w, 0.6), r: g.r }); }
    if (!lead.length) return false;
    a.forceFrom = dir > 0 ? e.b : e.a; a.carry = lead;
    return true;
  }
  trickStep(a, E) {
    if (a.p.isStaff || a.tier !== 0 && !this.sim.opts.allEvents) return;
    const p = a.p.year === 1 ? 0.15 : a.p.year === 2 ? 0.06 : 0.01;
    if (this.R() < p && !a.recalls('trick')) { this.holdFor(a, 'trip', 3 + this.R() * 3, 'grumble'); this.sim.setState(a, 'blocked'); this.sim.say(a, 'trick'); a.remember(this.sim, 'trick', `Caught by the trick step on ${E.stair.name}`, 2); }
  }

  // ------------------------------------------------------------------ world reactions
  onWeather(e) { /* handled through the blended weather state in _readWeather */ }

  onRain(on) {
    const sim = this.sim;
    if (sim.rainQ) this.rainStep(true);
    if (on && sim.opts.live && sim.thinkMs < Infinity && !sim.staging.active.size) {
      // in live play the nearest people react first and the rest over the next few frames
      sim.rainQ = { L: sim.agents.slice().sort((p, q) => p.camD - q.camD), i: 0 };
      this.rainStep();
      return;
    }
    for (const a of sim.agents) this._rain(a, on);
  }
  rainStep(all) {
    const Q = this.sim.rainQ, until = now() + 1.5;
    while (Q.i < Q.L.length) {
      const a = Q.L[Q.i++], out = a.dest && a.dest.place.outdoor;
      this._rain(a, true);
      // only those bound outdoors cost anything to redirect
      if (!all && (out || (Q.i & 15) === 0) && now() > until) return;
    }
    this.sim.rainQ = null;
  }
  _rain(a, on) {
    const sim = this.sim;
    {
      if (a.stage && !a.stage.weather) { if (!a.indoors && a.mode !== 'fly') { if (on && this.canShield(a)) this.raiseShield(a); else if (!on) this.dropShield(a); } return; }
      const t = a.task; if (!t) return;
      if (!on) {
        this.dropShield(a);
        if (a.gait === 'cower' || a.gait === 'shield') { a.gait = 'walk'; if (a.prop === 'wand' && !a.lantern) a.prop = null; }
        if (t.run) t.run = false;
        if (t.redirected || t.flee) { a.override = null; a.bi = -1; a.thinkT = 2 + a.r1 * 10; }
        return;
      }
      if (a.stage) {
        if (a.indoors || a.fl || !a.place) return;
        const sh = this.canShield(a); if (sh) this.raiseShield(a);
        const shelter = this.shelterFor(a);
        if (shelter && !(sh && a.r2 < 0.5)) { sim.assign(a, { act: 'shelter', place: shelter, label: 'Sheltering from the rain', run: !sh, flee: true, delay: 0.1 + a.r2 * 1.2, staged: true, noSpill: true, temp: true }); a.gait = sh ? 'shield' : a.r1 < 0.45 ? 'cower' : 'walk'; a.anim = sh ? 'shield' : a.r3 < 0.5 ? 'lookup' : 'cower'; if (sh) a.prop = 'wand'; else if (this.R() < 0.3) sim.say(a, 'rain'); }
        return;
      }
      const destOut = a.dest && a.dest.place.outdoor && !a.dest.place.room;
      if (!destOut) { if (!a.indoors && a.mode === 'move') this.rainGait(a); return; }
      if (t.block) {
        const base = { act: t.block.act, place: t.block.place, block: t.block, label: t.block.label, route: t.block.route, subject: t.block.subject };
        const nt = this.weatherAdjust(a, t.sub ? { ...t } : base);
        if (!a.indoors) a.remember(sim, 'rain', sim.heavy ? 'Caught in a downpour' : 'Caught in the rain', 0.8);
        if (nt && nt.redirected) {
          const caught = !a.indoors && a.mode !== 'fly';
          if (caught) {
            const shelter = this.shelterFor(a);
            const shielded = this.canShield(a);
            if (shielded) this.raiseShield(a);
            const go = { ...nt, run: !shielded && !a.p.isStaff, flee: true, delay: 0.2 + a.r2 * 1.8 + (shielded ? 1 : 0) };
            if (shielded) go.hurry = 0.3;
            if (shelter && sim.sched.dist(shelter, nt.place) > 60) {
              // duck into the nearest doorway first, then carry on inside
              const sp = sim.places.get(shelter);
              const first = { act: 'shelter', place: shelter, block: t.block, label: `Sheltering in ${sp.name}`, run: go.run, flee: true, delay: go.delay, temp: true, noSpill: true };
              a.override = { until: sim.absHour + (25 + a.r3 * 30) / sim.secPerHour, bi: sim.desiredIndex(a), day: sim.day };
              sim.assign(a, first);
            } else sim.assign(a, go);
            if (shielded) { a.gait = 'shield'; a.prop = 'wand'; a.anim = 'shield'; } else { a.gait = a.r1 < 0.45 ? 'cower' : 'walk'; if (a.mode === 'move' || a.mode === 'path') a.anim = a.r3 < 0.5 ? 'lookup' : 'cower'; if (this.R() < 0.3) sim.say(a, 'rain'); }
            sim.setState(a, shielded ? 'shield' : 'cower');
          } else sim.assign(a, nt);
        } else {
          if (nt) t.shieldOk = nt.shieldOk;
          if (!a.indoors) { if (a.mode === 'move') this.rainGait(a); else if (a.mode === 'act' && (t.shieldOk || this.canShield(a))) this.raiseShield(a); }
        }
      }
    }
  }
  shelterFor(a) {
    const pl = a.place || a.dest?.place;
    let best = null, bd = 1e9;
    const c = pl?.court;
    if (c) for (const id of c.doors) { const d = this.sim.plan.door(id); if (!d) continue; const dd = Math.hypot(d.pos[0] - a.x, d.pos[2] - a.z) + hashf(a.p.clique.id, id.length + d.pos[0]) * 15; if (dd < bd) { bd = dd; best = d.a; } }
    else if (pl?.shelter?.length && Math.hypot(a.x, a.z + 90) < 200) best = pl.shelter[0];
    return best;
  }

  // ---- crowd reactions
  crowdReact(e) {
    const sim = this.sim; sim.touch();
    const kind = e.kind || 'lookup';
    const pos = e.position || e.pos || sim.cam;
    const radius = e.radius || (kind === 'lookup' ? 80 : 40);
    if (sim.settling) sim.settleNear(pos, Math.max(radius, 31), kind === 'lookup');
    const dur = e.duration || { lookup: 7, cheer: 5, flee: 8, gather: 20 }[kind] || 6;
    let room = sim.plan.roomAt(pos[0], pos[1], pos[2]);
    let n = 0, list;
    if (kind === 'lookup') {
      // the focus may hang high above the crowd: measure horizontally, within the same space
      const gh = sim.plan.room('great_hall');
      if (!room && gh && sim.plan.contains(gh, pos[0], pos[2]) && pos[1] > gh.y - 1 && pos[1] < gh.y + 120) room = gh;
      list = sim.agents.filter((a) => !a.hidden && Math.hypot(a.x - pos[0], a.z - pos[2]) < radius && (room ? a.room === room.id || (a.room === 'stair_well' && room.id === 'stair_well') : (!a.indoors || (e.anywhere && Math.abs(a.y - pos[1]) < 30)) && a.y < pos[1] + 40));
      if (!room && !list.length) list = sim.query(pos, radius);
    } else list = sim.query(pos, radius);
    for (const a of list) {
      if (a.asleep || a.mode === 'fly' || a.fl) continue;
      if (room && a.room && a.room !== room.id && kind !== 'lookup' && Math.abs(a.y - pos[1]) > 4) continue;
      const P = a.p.personality;
      const willing = e.force ? 1 : kind === 'cheer' ? 0.55 + P.social * 0.5 : kind === 'gather' ? 0.3 + P.curious * 0.6 : kind === 'lookup' ? 0.7 + P.curious * 0.4 : 1.1 - P.bold * 0.4;
      if (this.R() > willing) continue;
      const d = Math.hypot(a.x - pos[0], a.z - pos[2]);
      this.react(a, kind, pos, dur * (0.7 + this.R() * 0.6), 0.1 + this.R() * 1.2 + d * 0.015, n);
      n++;
    }
    return n;
  }

  react(a, kind, pos, dur, delay, n = 0) {
    const sim = this.sim;
    if (a.voiceHold && kind !== 'flee') return;
    if (a.react) this.endReact(a, true);
    if (kind === 'gather' || kind === 'flee') {
      if (a.stage && kind === 'gather' && a.seated) kind = 'lookup';
      else if (a.seated && kind === 'flee' && a.stage) kind = 'lookup';
      else return this.displace(a, kind, pos, dur, delay, n);
    }
    a.react = { kind, pos, t: dur, delay, prev: a.anim, prevProp: a.prop, prevState: a.state, on: false };
  }
  startReact(a) {
    const r = a.react, sim = this.sim; r.on = true;
    r.prev = a.anim; r.prevState = a.state;
    if (a.mode === 'move') { a.mode = 'hold'; a.hold = { kind: 'react', t: r.t + 1 }; a.speed = a.v = a.vx = a.vz = 0; }
    const [x, y, z] = r.pos;
    if (r.kind === 'lookup') {
      a.anim = 'lookup';
      const high = y > a.y + 6;
      this.look(a, high ? x : a.x + Math.sin(a.yaw) * 6 + (x - a.x) * 0.3, high ? y : a.y + 14, high ? z : a.z + Math.cos(a.yaw) * 6 + (z - a.z) * 0.3, 1);
      sim.setState(a, 'lookup');
    } else if (r.kind === 'cheer') { a.anim = 'cheer'; this.look(a, x, y + 1.5, z, 0.8); sim.setState(a, 'cheer'); }
    else if (r.kind === 'watch') { if (a.mode !== 'act' || !a.seated) a.anim = r.anim || 'watch'; this.look(a, x, y + 1.2, z, 1); }
    if (!a.seated && Math.hypot(x - a.x, z - a.z) > 1.5 && r.kind !== 'lookup') { r.yaw0 = a.yaw; a.faceYaw = Math.atan2(x - a.x, z - a.z); if (a.mode === 'hold') a.yaw = a.faceYaw; }
    if (this.R() < 0.08 && r.kind !== 'watch') sim.say(a, r.kind);
    if (r.kind === 'lookup' && this.R() < 0.3) a.remember(sim, 'wonder', 'Saw something marvellous in the sky', 1);
    if (r.kind === 'cheer' && this.R() < 0.3) a.remember(sim, 'cheer', 'Cheered with the crowd', 0.8);
  }
  reactTick(a, el) {
    const r = a.react;
    if (!r.on) { r.delay -= el; if (r.delay <= 0) this.startReact(a); return; }
    r.t -= el; if (r.t <= 0) this.endReact(a);
  }
  endReact(a, silent) {
    const r = a.react; if (!r) return; a.react = null;
    if (!r.on) return;
    a.lookW = 0; a.faceYaw = r.yaw0 ?? null;
    if (a.mode === 'hold' && a.hold?.kind === 'react') { a.mode = 'move'; a.hold = null; a.faceYaw = null; }
    else if (a.mode === 'act') { a.anim = r.prev; a.subT = Math.min(a.subT, 1 + a.r1 * 3); }
    if (!silent) this.sim.setState(a, r.prevState);
  }

  displace(a, kind, pos, dur, delay, n) {
    const sim = this.sim;
    if (a.stage) { a.react = { kind: 'watch', pos, t: dur, delay, on: false }; return; }
    const room = sim.plan.roomAt(pos[0], pos[1] + 0.5, pos[2]) ;
    let target, place;
    const ang = n * 2.39996 + a.r1;
    if (kind === 'gather') {
      const rad = 2.2 + Math.sqrt(n) * 0.75 + a.r2;
      target = [pos[0] + Math.cos(ang) * rad, pos[1], pos[2] + Math.sin(ang) * rad];
    } else {
      let dx = a.x - pos[0], dz = a.z - pos[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      target = [a.x + dx * 25 + (a.r1 - 0.5) * 8, a.y, a.z + dz * 25 + (a.r2 - 0.5) * 8];
    }
    const here = a.roomRec;
    if (kind === 'gather') {
      if (room && room.id !== 'stair_well') { place = sim.places.get(room.id); target = sim.router.clampToRoom(room, target, 0.8); }
      else if (!room) { place = this.outPlaceNear(pos); target[1] = sim.terrain.heightAt(target[0], target[2]); }
    } else {
      if (here) {
        const opts = here.connections.map((id) => sim.plan.roomById[id]).filter((r) => r && !r.virtual && r.kind !== 'secret');
        const pickR = opts.sort((p, q) => Math.hypot(q.center[0] - pos[0], q.center[1] - pos[2]) - Math.hypot(p.center[0] - pos[0], p.center[1] - pos[2]))[Math.floor(a.r1 * Math.min(2, opts.length))];
        if (pickR) { place = sim.places.get(pickR.id); target = sim.places.loose(place, a.r1, a.r2); }
        else { place = sim.places.get(here.id); if (place) target = sim.router.clampToRoom(here, target, 1); }
      } else { place = this.outPlaceNear(target); target[1] = sim.terrain.heightAt(target[0], target[2]); }
    }
    if (!place || place.node < 0) return;
    a.override = { until: sim.absHour + Math.max(dur + 10, 1) / sim.secPerHour * (sim.rate > 0 ? sim.rate * sim.secPerHour : 1), untilT: sim.time + dur + (kind === 'gather' ? 10 : 4), bi: sim.desiredIndex(a), day: sim.day, sticky: true };
    const t = { act: kind === 'gather' ? 'chat' : 'shelter', place: place.id, pos: target, temp: true, run: kind === 'flee', hurry: kind === 'gather' ? 0.5 : 1, delay, noBoost: true, noSpill: true,
      label: kind === 'gather' ? 'Gathering to see what is happening' : 'Fleeing', state: kind === 'gather' ? 'gathering' : 'fleeing',
      onArrive: (ag) => { ag.anim = kind === 'gather' ? (this.R() < 0.3 ? 'talk' : 'watch') : 'cower'; ag.seated = false; ag.prop = null; ag.faceYaw = Math.atan2(pos[0] - ag.x, pos[2] - ag.z); ag.yaw = ag.faceYaw; this.look(ag, pos[0], pos[1] + 1.2, pos[2], 1); ag.subT = 1e9; ag.task.hold = true; sim.setState(ag, kind === 'gather' ? 'gathering' : 'fleeing'); return false; } };
    a.remember(sim, kind, kind === 'gather' ? 'Joined a gathering crowd' : 'Fled from a disturbance', 1.2);
    if (this.R() < 0.15) sim.say(a, kind);
    sim.assign(a, t);
    sim.setState(a, kind === 'gather' ? 'gathering' : 'fleeing');
  }
  outPlaceNear(p) {
    let best = null, bd = 1e9;
    for (const pl of this.sim.places.list) { if (pl.room || pl.node < 0) continue; const d = Math.hypot(pl.center[0] - p[0], pl.center[2] - p[2]); if (d < bd) { bd = d; best = pl; } }
    if (best && bd < best.radius + 60) return best;
    // ad-hoc outdoor place bound to the nearest nav node
    const n = this.sim.router.nearest(p[0], p[1], p[2]); if (!n) return best;
    const id = 'adhoc:' + n.id;
    return this.sim.places.map.get(id) || this.sim.places._make(id, { name: 'the grounds', kind: 'adhoc', node: n.i, center: [n.x, n.y, n.z], outdoor: !n.room, room: null, built: true, radius: 30 });
  }

  onMeteor(e) {
    const sim = this.sim; if (sim.time - this.meteorT < 20 || sim.world.night < 0.4) return; this.meteorT = sim.time;
    const c = sim.plan.anchor('great_hall_ceiling');
    let n = 0;
    for (const a of sim.agents) {
      if (a.hidden || a.asleep || a.fl || a.react) continue;
      if (a.room === 'great_hall' ? this.R() < 0.6 : (!a.indoors && this.R() < 0.5)) {
        const pos = a.room === 'great_hall' && c ? [c.pos[0] + (a.r1 - 0.5) * 10, c.pos[1], a.z + 10] : [a.x + 30, a.y + 60, a.z - 40];
        this.react(a, 'lookup', pos, 4 + this.R() * 3, 0.5 + this.R() * 2.5); n++;
      }
    }
  }
  onLightning(e) {
    const sim = this.sim; if (sim.time - this.thunderT < 15) return; this.thunderT = sim.time;
    for (const a of sim.near) if (!a.indoors && !a.fl && a.mode === 'act' && !a.react && this.R() < 0.3 * (1.2 - a.p.personality.bold)) { this.react(a, 'lookup', [a.x + 20, a.y + 40, a.z], 2, 0.2 + this.R()); if (this.R() < 0.2) sim.say(a, 'thunder'); }
  }
  onMagic(e) {
    const sim = this.sim; const pos = e.position || e.target || e.origin;
    if (!pos || e.source === 'npc' || e.npc || e.isPlayer === false || e.player === false || sim.time - this.magicT < 1.5 || typeof pos[0] !== 'number') return;
    if (e.source === undefined && sim.fx?.recentCast?.(pos)) return;
    this.magicT = sim.time;
    let n = 0;
    for (const a of sim.near) {
      if (n > 8 || a.react || a.asleep || a.fl || a.mode !== 'act') continue;
      if (Math.hypot(a.x - pos[0], a.y - pos[1], a.z - pos[2]) < 10 && this.R() < 0.6) { this.react(a, 'watch', pos, 2.5 + this.R() * 2, this.R() * 0.6); n++; if (n === 1) { sim.say(a, 'magic'); a.remember(sim, 'magic', `Watched someone cast ${e.spell || 'a spell'}`, 1); } }
    }
  }
  /** Onlookers turn to watch a surfacing squid or a summoned ghost. */
  onWonder(e, range) {
    const sim = this.sim, pos = e.position;
    if (!pos || typeof pos[0] !== 'number' || sim.lapse >= 2 || e.mode === 'shadow') return;
    const room = sim.plan.roomAt(pos[0], pos[1], pos[2]);
    let n = 0;
    for (const a of sim.agents) {
      if (a.hidden || a.asleep || a.fl || a.react || a.mode !== 'act' || a.task?.hold || Math.abs(a.x - pos[0]) > range || Math.abs(a.z - pos[2]) > range) continue;
      if (room ? a.room !== room.id : a.indoors) continue;
      if (Math.hypot(a.x - pos[0], a.z - pos[2]) > range || this.R() > 0.4 + a.p.personality.curious * 0.5) continue;
      this.react(a, 'watch', [pos[0], pos[1] + (room ? 0.3 : 2), pos[2]], 5 + this.R() * 4, 0.3 + this.R() * 1.5);
      if (!room && this.R() < 0.5) a.remember(sim, 'wonder', 'Saw the giant squid rise from the lake', 1.4);
      if (++n > 60) break;
    }
  }
  /** The caretaker's cat has spotted someone: he comes to look. */
  onAlert(e) {
    const sim = this.sim, pos = e.position;
    if (!pos || typeof pos[0] !== 'number' || sim.lapse >= 2 || sim.time - (this.alertT ?? -999) < 60) return;
    const a = sim.agents.find((q) => q.p.role === 'caretaker');
    if (a && a.pend) sim.settleOne(a);
    if (!a || a.stage || a.hidden || a.asleep || a.fl || !['patrol', 'rounds', 'work'].includes(a.task?.act)) return;
    const room = sim.plan.roomAt(pos[0], pos[1] + 0.5, pos[2]);
    if (!room || room.id === 'stair_well' || Math.hypot(a.x - pos[0], a.y - pos[1], a.z - pos[2]) > 160) return;
    const pl = sim.places.get(room.id); if (!pl || pl.node < 0) return;
    this.alertT = sim.time;
    a.override = { until: sim.absHour + 1, untilT: sim.time + 75, bi: 0, day: sim.day, sticky: true, anyDay: true };
    a.remember(sim, 'did', 'Followed the cat to ' + pl.name, 1);
    sim.assign(a, { act: 'patrol', place: pl.id, pos: sim.router.clampToRoom(room, [pos[0], room.y, pos[2]], 0.8), label: 'Investigating a noise in ' + pl.name, temp: true, noSpill: true, speed: 1.9, route: [pl.id] });
  }
  onStairsMoving(e) { /* nav:changed drives the response */ }
  onLessonEnd() {
    // throw classroom doors open as the bell goes
    const sim = this.sim, seen = new Set();
    for (const a of sim.agents) {
      if (a.task?.act !== 'lesson' || !a.place?.room || seen.has(a.place.id) || a.mode !== 'act') continue;
      seen.add(a.place.id);
      for (const d of sim.plan.doorsOf(a.place.id)) if (!['open', 'arch', 'bridge', 'passage'].includes(d.kind) && (a.camD < 150 || sim.opts.allEvents)) sim.openDoor(d, null, 20);
    }
  }
  onExternalBell(e) {
    const sim = this.sim;
    if (sim.settling && (e.kind === 'lesson_end' || e.kind === 'alarm')) sim.settleAll();
    if (e.kind === 'lesson_end') {
      // a cinematic bell: release anyone in class nearby a little early
      this.onLessonEnd();
      for (const a of sim.agents) if (a.task?.act === 'lesson' && !a.stage && a.block && a.plan[a.bi + 1] && a.mode === 'act') {
        const nb = a.plan[a.bi + 1];
        if (nb.go - sim.hour < 1.0) { nb.go = Math.min(nb.go, sim.hour + a.r1 * 0.08); a.planKey = null; }
      }
    } else if (e.kind === 'alarm') {
      for (const a of sim.agents) if (!a.p.isStaff && !a.stage && a.p.cohort) { a.override = { until: sim.absHour + 1, bi: 0, day: sim.day, sticky: true }; sim.assign(a, { act: 'common', place: a.p.cohort.common, label: 'Alarm! Back to the common room', hurry: 1, run: true, temp: true }); }
    }
  }

  owlPost(e) {
    const sim = this.sim; sim.touch();
    const room = e.room || 'great_hall';
    const one = e.npc ?? e.npcId ?? e.recipient ?? e.to;
    if (one != null && sim.byId.has(one)) { sim.settleOne(sim.byId.get(one)); this.events.push({ t: sim.time + (e.delay || 0), a: sim.byId.get(one), kind: 'post' }); return [one]; }
    if (this.lastPostT !== undefined && sim.time - this.lastPostT < 20 && sim.time >= this.lastPostT) return this.lastPost;
    this.lastPostT = sim.time;
    // real owls hand each letter over themselves (deliverPost / owl:delivered)
    if (sim.services.get('owls') && !sim.services.get('owls').placeholder) { this.lastPost = []; return this.lastPost; }
    if (sim.settling) sim.settleAt(room);
    const cands = sim.agents.filter((a) => a.room === room && a.mode === 'act' && !a.hidden && a.task);
    const n = Math.min(cands.length, Math.max(1, Math.round((e.count || 40))));
    // friends of the day's recipients; deterministic-ish spread
    const out = [];
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(this.R() * (cands.length - i)); [cands[i], cands[j]] = [cands[j], cands[i]];
      const a = cands[i];
      const delay = 1 + this.R() * 16;
      this.events.push({ t: sim.time + delay, a, kind: 'post' });
      out.push(a.id);
    }
    this.lastPost = out;
    return out;
  }

  postNear(p) {
    let a = null, bd = 9;
    for (const o of this.sim.agents) { if (o.hidden || o.mode !== 'act' || !o.seated) continue; const d = (o.x - p[0]) ** 2 + (o.z - p[2]) ** 2; if (d < bd && Math.abs(o.y - p[1]) < 4) { bd = d; a = o; } }
    if (a) this.events.push({ t: this.sim.time + 0.4, a, kind: 'post' });
    return !!a;
  }

  update(dt) {
    const sim = this.sim;
    this.printBudget = Math.min(30, (this.printBudget ?? 20) + dt * 40);
    // reactions need finer timing than think() for nearby agents
    const near = sim.near;
    for (let i = 0; i < near.length; i++) { const a = near[i]; if (a.react && !a.react.on) { a.react.delay -= dt; if (a.react.delay <= 0) this.startReact(a); } }
    if (this.events.length) {
      let w = 0;
      for (let i = 0; i < this.events.length; i++) {
        const ev = this.events[i];
        if (ev.t > sim.time) { this.events[w++] = ev; continue; }
        const a = ev.a;
        if (ev.kind === 'post' && a.mode === 'act' && a.task && !a.react) {
          a.anim = 'receive'; a.prop = 'letter'; a.task.postUntil = sim.time + 14 + a.r1 * 12; a.subT = 3.5;
          this.look(a, a.x + Math.sin(a.yaw) * 2, a.y + 6, a.z + Math.cos(a.yaw) * 2, 1);
          a.mood = Math.min(1, a.mood + 0.15);
          a.remember(sim, 'post', ['Got a letter from home', 'Received a parcel by owl', 'The morning paper arrived', 'A friend sent a note by owl'][Math.floor(a.r2 * 3.99 + sim.day) % 4], 1);
          sim.setState(a, 'owl_post');
          if (this.R() < 0.15) sim.say(a, 'post');
          sim.events.emit('npc:post', { id: a.id, position: [a.x, a.y + 1.2, a.z] });
        }
      }
      this.events.length = w;
    }
    // timed overrides and patrols catching sneaks
    this.patrolT -= dt;
    if (this.patrolT <= 0) {
      this.patrolT = 1;
      this.hallCensus();
      const hunters = [], prey = [];
      for (const a of sim.agents) {
        if (a.override?.untilT && sim.time > a.override.untilT) { a.override = null; a.bi = -1; a.faceYaw = null; a.lookW = 0; a.thinkT = 0; }
        if (a.state === 'owl_post' && a.anim !== 'receive') sim.setState(a, STATE[a.task?.act] || 'idle');
        const k = a.task?.act; if (k === 'patrol') hunters.push(a); else if (k === 'sneak' && !a.hidden) prey.push(a);
      }
      for (const s of prey) for (const h of hunters) {
        if (Math.abs(s.y - h.y) < 2 && Math.hypot(s.x - h.x, s.z - h.z) < 9) {
          if (this.R() < 0.35 + s.p.personality.mischief * 0.3) { if (!s.task.escaped) { s.task.escaped = true; s.remember(sim, 'escape', `Nearly caught by ${h.p.name}`, 2); s.task.speed = 3; } break; }
          sim.say(h, 'caught', !!s.seen || !!sim.opts.allEvents);
          s.remember(sim, 'caught', `Caught out of bed by ${h.p.name}`, 3); h.remember(sim, 'caught', `Caught ${s.p.name} out after hours`, 2);
          s.mood = 0.2;
          s.override = { until: sim.absHour + 4, bi: 0, day: sim.day, sticky: false, untilT: 0 };
          s.override.sticky = true; s.override.until = (Math.floor((sim.absHour - 12) / 24) + 1) * 24 + 5.5; s.override.anyDay = true;
          sim.assign(s, { act: 'sleep', place: s.p.home, label: 'Sent back to bed', hurry: 0.6, secret: true });
          break;
        }
      }
    }
  }
}
