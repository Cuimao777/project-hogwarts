// Weekly timetable and per-person daily plans.
import { rng, hashf, hashString, weighted, clamp, cap, WEEKDAYS } from './util.js';
import { SUBJECTS } from './people.js';
import { HOUSES } from '../contract.js';
import { PROFILE } from './router.js';

// Lesson periods. Bells ring on these boundaries.
export const PERIODS = [[9, 10.5], [11.25, 12.75], [14.25, 15.75]];
export const BELLS = [
  ...PERIODS.flatMap(([a, b], i) => [{ h: a, kind: 'lesson_start', period: i }, { h: b, kind: 'lesson_end', period: i }]),
  { h: 18, kind: 'hour', label: 'dinner' }, { h: 21.5, kind: 'curfew' },
];
export const WEEKEND_BELLS = [{ h: 11, kind: 'hour', label: 'match' }, { h: 18, kind: 'hour', label: 'dinner' }, { h: 22, kind: 'curfew' }];

export const ACTS = {
  sleep: { label: 'Sleeping', prio: 3, dwell: 0 },
  wake: { label: 'Getting up', prio: 1, dwell: 4 },
  breakfast: { label: 'Breakfast in the Great Hall', prio: 2, dwell: 22, meal: true },
  lunch: { label: 'Lunch in the Great Hall', prio: 2, dwell: 20, meal: true },
  dinner: { label: 'Dinner in the Great Hall', prio: 2, dwell: 24, meal: true },
  feast: { label: 'Feast in the Great Hall', prio: 3, dwell: 30, meal: true },
  lesson: { label: 'Lesson', prio: 3, dwell: 25, fixed: true },
  teach: { label: 'Teaching', prio: 3, dwell: 25, fixed: true },
  astronomy: { label: 'Astronomy on the tower', prio: 3, dwell: 25, fixed: true },
  flying: { label: 'Flying lesson', prio: 3, dwell: 25, fixed: true, out: true },
  break: { label: 'Break', prio: 0, dwell: 8 },
  chat: { label: 'Chatting with friends', prio: 1, dwell: 15 },
  read: { label: 'Reading', prio: 1, dwell: 15 },
  library: { label: 'Studying in the library', prio: 1, dwell: 20 },
  homework: { label: 'Doing homework', prio: 1, dwell: 15 },
  practice: { label: 'Practising spells', prio: 1, dwell: 15 },
  quidditch: { label: 'Quidditch practice', prio: 2, dwell: 30, out: true, fly: true },
  match: { label: 'Quidditch match', prio: 2, dwell: 30, out: true, fly: true },
  spectate: { label: 'Watching Quidditch', prio: 1, dwell: 25, out: true },
  broom: { label: 'Flying for fun', prio: 1, dwell: 20, out: true, fly: true },
  lake: { label: 'Walking by the Black Lake', prio: 1, dwell: 25, out: true },
  stroll: { label: 'Taking a stroll', prio: 1, dwell: 15 },
  lounge: { label: 'Relaxing on the lawn', prio: 1, dwell: 15, out: true },
  snow: { label: 'Playing in the snow', prio: 1, dwell: 15, out: true },
  common: { label: 'Evening in the common room', prio: 2, dwell: 10 },
  dorm: { label: 'Resting in the dormitory', prio: 1, dwell: 10 },
  post: { label: 'Sending a letter from the Owlery', prio: 1, dwell: 10 },
  patrol: { label: 'Night patrol', prio: 2, dwell: 10 },
  sneak: { label: 'Sneaking through secret passages', prio: 2, dwell: 10 },
  window: { label: 'Reading by the window', prio: 3, dwell: 20 },
  work: { label: 'Working', prio: 2, dwell: 15 },
  rounds: { label: 'Making the rounds', prio: 1, dwell: 10 },
  tend: { label: 'Tending the grounds', prio: 1, dwell: 15 },
  visit: { label: 'Visiting the gamekeeper', prio: 1, dwell: 15, out: true },
  detention: { label: 'Detention', prio: 3, dwell: 20, fixed: true },
  infirmary: { label: 'Recovering in the hospital wing', prio: 3, dwell: 30 },
  club: { label: 'Club meeting', prio: 1, dwell: 15 },
  shelter: { label: 'Sheltering from the weather', prio: 1, dwell: 8 },
};

const SEASON = {
  // outdoor affinity, study affinity, quidditch, lake
  spring: { out: 1.0, study: 1.25, quid: 1.0, lake: 1.0, wake: 0 },
  summer: { out: 1.5, study: 1.3, quid: 0.6, lake: 1.8, wake: -0.2 },
  autumn: { out: 1.0, study: 1.0, quid: 1.2, lake: 0.9, wake: 0 },
  winter: { out: 0.28, study: 1.1, quid: 0.6, lake: 0.35, wake: 0.25 },
};

export class Scheduler {
  constructor(sim) {
    this.sim = sim; this.plan = sim.plan; this.places = sim.places; this.router = sim.router;
    this._survey();
  }

  // ------------------------------------------------------------------ geography survey
  _survey() {
    const P = this.plan, R = this.router;
    const hall = R.node('great_hall');
    this.hubs = {};
    const hub = (k, id) => { const n = R.node(id); if (n) this.hubs[k] = { node: n.i, tree: R.tree(n.i, PROFILE.STAFF) }; };
    hub('hall', 'great_hall');
    for (const h of HOUSES) hub(h, h + '_common');
    this.reach = (id) => { const p = this.places.peek(id); return p && p.node >= 0 ? this.hubs.hall.tree.dist[p.node] : Infinity; };
    const PL = this.places, I = this.sim.services.get('interiors');
    const real = I && !I.placeholder && typeof I.isBuilt === 'function';
    const built = (r) => { if (!real) return true; try { return !!I.isBuilt(r.id); } catch { return true; } };
    const ok = (r) => r && !PL.peek(r.id)?.dropped && this.reach(r.id) < 2000;
    const anyBuilt = real && P.rooms.some((r) => !r.named && r.kind === 'classroom' && built(r));
    const usable = (r) => ok(r) && (!anyBuilt || built(r));
    this.anyBuilt = anyBuilt;
    const generic = P.rooms.filter((r) => !r.named && !r.virtual && r.floor >= 0 && r.floor <= 7 && Math.min(...r.size) >= 8.5 && usable(r));
    const byDist = (a, b) => this.reach(a.id) - this.reach(b.id);
    let cls = generic.filter((r) => r.kind === 'classroom' && r.area >= 150).sort(byDist);
    if (anyBuilt) {
      // prefer rooms that really seat a class; probing is lazy on the interiors side, so stop once there are enough
      const good = [], fair = [];
      for (const r of cls.slice(0, 80)) { const n = (PL._call(r.id, 'getSeats') || []).length; if (n >= 28) good.push(r); else if (n >= 14) fair.push(r); if (good.length >= 30) break; }
      if (good.length + fair.length >= 8) cls = good.concat(fair);
    }
    if (cls.length < 16) cls = cls.concat(P.rooms.filter((r) => !r.named && r.kind === 'classroom' && r.area >= 110 && ok(r) && !cls.includes(r)).sort(byDist));
    this.classrooms = cls.map((r) => r.id);
    this.allStudies = generic.filter((r) => r.kind === 'study' && r.area >= 80).map((r) => r.id);
    this.allDisused = generic.filter((r) => r.kind === 'disused' && r.area >= 100).map((r) => r.id).filter((_, i) => i % 2 === 0);
    this.studies = generic.filter((r) => r.kind === 'study' && r.area >= 80).sort(byDist).slice(0, 24).map((r) => r.id);
    this.disused = generic.filter((r) => r.kind === 'disused' && r.area >= 100).sort(byDist).slice(0, 24).map((r) => r.id);
    this.quarters = P.rooms.filter((r) => r.kind === 'quarters' && usable(r) && r.floor >= 0).sort(byDist).map((r) => r.id);
    this.offices = P.rooms.filter((r) => r.kind === 'office' && !r.named && usable(r)).sort(byDist).map((r) => r.id);
    this.galleries = P.rooms.filter((r) => r.kind === 'gallery' && ok(r)).sort(byDist).slice(0, 10).map((r) => r.id);
    this.corridors = P.rooms.filter((r) => r.kind === 'corridor' && !r.underground && Math.max(...r.size) > 25 && Math.min(...r.size) >= 3.5 && !r.tags.includes('forbidden') && usable(r) && this.reach(r.id) < 480).map((r) => r.id);
    this.courts = P.courtyards.filter((c) => c.id !== 'outer_ward' && this.places.map.get(c.id)?.cap > 8).map((c) => c.id);
    this.secrets = P.stairs.filter((s) => s.hidden && s.key !== 'servants_stair' && ok(P.roomById[s.a]) && ok(P.roomById[s.b])).map((s) => ({ id: s.id, name: s.name, a: s.a, b: s.b }));
    for (const id of ['erised_classroom', 'trophy_room', 'kitchens', 'restricted_section', 'clock_room']) if (P.roomById[id] && this.reach(id) < 2000) (this.lairs ||= []).push(id);
    this.lairs ||= [];
    for (const r of P.rooms) if (r.kind === 'attic' && this.lairs.length < 9 && ok(r)) this.lairs.push(r.id);
    void hall;
    this.distCache = new Map(); this.distGen = 0;
  }

  /** Approximate walking distance between two places. */
  dist(a, b) {
    if (a === b) return 0;
    return this.distP(this.places.peek(a), this.places.peek(b));
  }
  distP(A, B) {
    if (!A || !B || A.node < 0 || B.node < 0) return 1e4;
    if (A === B) return 0;
    let row = A._dist;
    if (row !== undefined && row.gen === this.distGen) { const v = row.get(B.idx); if (v !== undefined) return v; }
    else row = A._dist = Object.assign(new Map(), { gen: this.distGen });
    const key = A.idx < B.idx ? A.idx * 4096 + B.idx : B.idx * 4096 + A.idx;
    let d = this.distCache.get(key);
    if (d !== undefined) { row.set(B.idx, d); return d; }
    const t = this.trees?.get(B.node) || this.trees?.get(A.node);
    if (t) d = t.dist[t.dest === B.node ? A.node : B.node];
    else {
      // estimate through hubs, blended with straight-line distance
      const e = Math.hypot(A.center[0] - B.center[0], A.center[2] - B.center[2]) * 1.35 + Math.abs(A.center[1] - B.center[1]) * 3.2;
      let via = Infinity;
      const HT = this._hubT || (this._hubT = Object.values(this.hubs).map((h) => h.tree.dist));
      for (let i = 0; i < HT.length; i++) { const T = HT[i]; via = Math.min(via, T[A.node] + T[B.node]); }
      d = Math.min(via, Math.max(e, 10));
      if (!(via < Infinity)) d = 1e4;
    }
    this.distCache.set(key, d); row.set(B.idx, d);
    return d;
  }
  exact(id) {
    const p = this.places.peek(id); if (!p || p.node < 0) return;
    this.trees ||= new Map();
    if (!this.trees.has(p.node)) this.trees.set(p.node, this.router.tree(p.node, PROFILE.STAFF));
  }

  // ------------------------------------------------------------------ setup per population
  setup(pop) {
    this.pop = pop;
    const P = this.plan, R = rng('npcs:setup');
    this.week = new Map(); this._local = new Map();
    // homes and offices for staff
    const office = { head: 'headmaster_office', deputy: 'mcgonagall_study', potions: 'potions_office', charms: 'flitwick_office', dada: 'dada_office', matron: 'matron_office', caretaker: 'filch_office', librarian: 'library', nurse: 'hospital_wing', clerk: 'library' };
    let qi = 0, oi = 0;
    const usedRooms = new Set();
    const spare = this.classrooms.slice();
    const takeNear = (anchor, minArea = 170) => {
      let best = -1, bd = Infinity;
      for (let i = 0; i < Math.min(spare.length, this.anyBuilt ? 24 : 70); i++) { const r = P.roomById[spare[i]]; if (r.area < minArea) continue; const d = this.dist(anchor, r.id) + this.reach(r.id) * 0.5; if (d < bd) { bd = d; best = i; } }
      if (best < 0) best = 0;
      return spare.splice(best, 1)[0];
    };
    this.teachers = [];
    for (const s of pop.staff) {
      s.home = s.role === 'gamekeeper' ? 'hagrid_hut' : s.role === 'headmaster' ? 'headmaster_office' : this.quarters[qi++ % Math.max(1, this.quarters.length)] || 'staff_room';
      s.office = office[s.key] || office[s.role] || (s.role === 'professor' || s.role === 'coach' ? this.offices[oi++ % Math.max(1, this.offices.length)] : null) || 'staff_room';
      if (!P.roomById[s.office]) s.office = 'staff_room';
      if (s.subject && SUBJECTS[s.subject]) {
        const S = SUBJECTS[s.subject];
        let room = S.rooms.find((r) => !usedRooms.has(r) && this.places.peek(r) && this.reach(r) < 2000);
        if (s.subject === 'flying') room = this.places.map.has('flying_meadow') ? 'flying_meadow' : 'flying_lawn';
        if (!room) {
          if (S.outdoor) { if (s.subject === 'herbology') room = 'vegetable_patch'; else { s.subject = 'charms'; s.title = 'Charms Tutor'; room = takeNear('entrance_hall'); } }
          else room = takeNear(['entrance_hall', 'ext_c', 'keep.2.corr_e', 'keep.4.corr_w', 'keep.1.corr_s', 'ext_w', 'keep.3.corr_n'].map((x) => (x === 'ext_c' ? 'courtyard' : x === 'ext_w' ? 'west_court' : x))[this.teachers.length % 7]);
        }
        if (s.subject === 'potions' && !S.rooms.includes(room)) { const alt = ['dungeon_classroom_2', 'dungeon_3'].find((r) => !usedRooms.has(r)); if (alt) room = alt; }
        usedRooms.add(room);
        s.classroom = room;
        this.teachers.push(s);
      }
      s.haunts = [s.office, s.classroom, 'great_hall', s.role === 'gamekeeper' ? 'pumpkin_patch' : 'staff_room'].filter(Boolean);
    }
    this.spareRooms = spare;
    this.hallSeats = Math.max(100, (this.places.get('great_hall')?.seats.filter((s) => !s.staff).length) || 560);
    this.exact('great_hall'); this.exact('library');
    for (const t of this.teachers) this.exact(t.classroom);
    for (const c of this.courts) this.exact(c);
    for (const h of HOUSES) this.exact(h + '_common');
    for (const id of ['front_lawn', 'lawn_east', 'entrance_hall']) this.exact(id);
    this.distCache.clear(); this.distGen++;

    // nearest indoor/outdoor haunts
    this.practiceRooms = [...this.disused.slice(0, 10), ...spare.slice(0, 8)];
    for (const c of pop.cohorts) {
      c.dorm = `${c.house}_dorm_${c.year}`; c.common = `${c.house}_common`;
      c.commute = this.dist(c.dorm, 'great_hall');
      const near = (list, n, from = c.common) => list.slice().sort((a, b) => this.dist(from, a) - this.dist(from, b)).slice(0, n);
      c.courts = near(this.courts, 3);
      c.studies = near(this.studies, 4);
      c.practice = near(this.practiceRooms, 4);
      const electives = ['runes', 'arithmancy', 'divination', 'muggle_studies', 'creatures'];
      c.electives = c.year >= 3 ? [electives[c.i % 5], electives[(c.i + 2) % 5]] : [];
      for (const cl of c.cliques) {
        const Q = rng(cl.seed);
        cl.haunts = [Q() < 0.5 ? 'courtyard' : Q.pick(c.courts), Q.pick(c.studies) || 'library', Q.pick(c.practice) || c.common, Q() < 0.5 ? 'front_lawn' : 'lawn_east'];
        if (Q() < 0.3 && this.galleries.length) cl.haunts[1] = Q.pick(this.galleries);
        for (const p of cl.members) {
          p.home = c.dorm;
          p.haunts = [c.common, ...cl.haunts.slice(0, 3)];
          if (p.personality.studious > 0.65) p.haunts.push('library');
          if (p.team) p.haunts.push('quidditch_pitch');
          if (p.personality.curious > 0.7) p.haunts.push('shore_walk');
          if (p.reader) p.haunts.unshift('hero_study');
          p.haunts = [...new Set(p.haunts.filter((h) => this.places.peek(h)))];
        }
      }
    }
    void R;
  }

  // ------------------------------------------------------------------ weekly timetable
  timetable(season) {
    let W = this.week.get(season);
    if (W) return W;
    const R = rng('npcs:week:' + season);
    W = { lessons: [], byCohort: new Map(), byTeacher: new Map(), astro: [] };
    const cohorts = this.pop.cohorts.filter((c) => c.members.length);
    for (const c of cohorts) { W.byCohort.set(c.i, [[], [], [], [], []]); c._count = {}; }
    for (const t of this.teachers) W.byTeacher.set(t.id, [[], [], [], [], []]);
    const day = this.teachers.filter((t) => t.subject !== 'astronomy');
    const compressed = this.sim.secPerHour < 110;
    const trek = (t) => SUBJECTS[t.subject].outdoor && t.subject !== 'flying';
    // metres a student can cover between the morning lessons on a longer day
    const hop = this.sim.execSpeed * this.sim.secPerHour * 0.62, hop2 = this.sim.execSpeed * this.sim.secPerHour * 0.6;
    const book = (c, t, d, k, o = {}) => {
      const L = { day: d, period: k, start: PERIODS[k][0], end: PERIODS[k][1], subject: t.subject, place: t.classroom, teacher: t.id, cohort: c.i, exam: season === 'summer' && (c.year === 5 || c.year === 7 || d >= 3), ...o };
      W.lessons.push(L); W.byCohort.get(c.i)[d][k] = L; W.byTeacher.get(t.id)[d][k] = L; return L;
    };
    for (let d = 0; d < 5; d++) {
      const prev = new Map(), hold = new Set();
      if (compressed) {
        // The grounds are far away on a short day: field lessons take a whole morning, or an afternoon after a free period.
        const field = day.filter(trek);
        field.forEach((t, i) => {
          const S = SUBJECTS[t.subject];
          const cands = cohorts.filter((c) => (!S.elective || c.electives.includes(t.subject)) && !prev.get(c.i) && (c._count[t.subject] || 0) < (S.elective ? 1 : 2) && !W.byCohort.get(c.i)[d].some(Boolean));
          cands.sort((a, b) => (a._count[t.subject] || 0) - (b._count[t.subject] || 0) || hashf(a.i, d, 5) - hashf(b.i, d, 5));
          const c = cands[0]; if (!c) return;
          c._count[t.subject] = (c._count[t.subject] || 0) + 1; c._total = (c._total || 0) + 1;
          if ((i + d) % 3 === 2) { book(c, t, d, 2, { trek: true }); hold.add(c.i); }
          else { book(c, t, d, 0, { trek: true, double: true }); book(c, t, d, 1, { trek: true, double: true }); prev.set(c.i, t.classroom); prev.set(c.i + ':s' + t.subject, true); }
        });
      }
      for (let k = 0; k < PERIODS.length; k++) {
        const free = new Set(day.filter((t) => !W.byTeacher.get(t.id)[d][k] && !(compressed && trek(t))));
        const order = cohorts.slice().sort((a, b) => hashf(a.i, d, k) - hashf(b.i, d, k));
        // cohorts with fewest lessons first
        order.sort((a, b) => (a._total || 0) % 3 - (b._total || 0) % 3);
        if (k === 1 && compressed) {
          // On short days some classes run as a double period in the same room.
          for (const c of order) {
            const L0 = W.byCohort.get(c.i)[d][0]; if (!L0 || L0.trek || L0.subject === 'flying' || hashf(c.i, d, 77) > 0.45) continue;
            const t = day.find((t) => t.id === L0.teacher); if (!t || !free.has(t)) continue;
            free.delete(t);
            const L = { ...L0, period: 1, start: PERIODS[1][0], end: PERIODS[1][1], double: true }; L0.double = true;
            W.lessons.push(L); W.byCohort.get(c.i)[d][1] = L; W.byTeacher.get(t.id)[d][1] = L; prev.set(c.i + ':s' + t.subject, true);
          }
        }
        for (const c of order) {
          if (W.byCohort.get(c.i)[d][k]) continue;
          if (k === 1 && hold.has(c.i)) continue;
          // free periods: seniors often, others occasionally in the afternoon
          const freeP = c.year >= 6 ? 0.4 : k === 2 ? (compressed ? 0.4 : 0.25) : 0.06;
          if (R() < freeP && !(k === 0 && c.year < 6)) continue;
          const from = k === 1 ? prev.get(c.i) || 'great_hall' : 'great_hall';
          let best = null, bs = -Infinity;
          for (const t of free) {
            const S = SUBJECTS[t.subject];
            if (t.subject === 'flying' && (c.year > 2 || (c.year === 2 && k !== 2))) continue;
            if (S.elective && !c.electives.includes(t.subject)) continue;
            if (S.outdoor && t.subject !== 'flying' && k === 1) continue; // long treks belong in the last slot
            if (compressed && t.subject === 'flying' && k === 1) continue;
            if (prev.get(c.i + ':s' + t.subject)) continue;
            const n = c._count[t.subject] || 0;
            const target = t.subject === 'flying' ? 1 : S.elective ? 2 : t.subject === 'herbology' || t.subject === 'history' ? 2 : 3;
            if (n >= target + 1) continue;
            const dist = this.dist(from, t.classroom);
            let s = (target - n) * 1.2 + R() * 1.5 + (t.senior ? 0.6 : 0);
            s -= dist / (k === 1 ? (compressed ? 40 : Math.max(50, hop * 0.2)) : compressed ? (k === 2 ? 70 : 110) : k === 2 ? Math.max(90, hop2 * 0.4) : 200);
            if (compressed && k === 1 && prev.get(c.i) && dist > 230) s -= 4;
            if (compressed && k === 2 && dist > 330) s -= 3;
            if (!compressed && k === 1 && prev.get(c.i) && dist > hop) s -= 6;
            if (!compressed && k === 2 && dist > hop2 && !(S.outdoor && t.subject !== 'flying')) s -= 3;
            if (!compressed && k === 0 && S.outdoor && t.subject !== 'flying' && dist > hop * 1.6) s -= 4;
            if (k === 0) s -= this.dist(c.common, t.classroom) / 400;
            if (t.subject === 'flying') s += 2.5;
            if (S.outdoor && t.subject !== 'flying') s += k === 2 ? 4.5 : 1.5;
            if (season === 'winter' && S.outdoor) s -= 0.8;
            if (s > bs) { bs = s; best = t; }
          }
          if (!best) continue;
          if (k === 1 && prev.get(c.i) && this.dist(from, best.classroom) > (compressed ? 260 : hop * 1.15)) {
            // nothing close enough: extend the first lesson instead
            const L0 = W.byCohort.get(c.i)[d][0], t0 = day.find((t) => t.id === L0?.teacher);
            if (t0 && free.has(t0) && L0.subject !== 'flying') { free.delete(t0); L0.double = true; book(c, t0, d, 1, { double: true }); continue; }
            if (c.year >= 3) continue;
          }
          free.delete(best);
          c._count[best.subject] = (c._count[best.subject] || 0) + 1; c._total = (c._total || 0) + 1;
          const L = { day: d, period: k, start: PERIODS[k][0], end: PERIODS[k][1], subject: best.subject, place: best.classroom, teacher: best.id, cohort: c.i, exam: season === 'summer' && (c.year === 5 || c.year === 7 || d >= 3) };
          W.lessons.push(L); W.byCohort.get(c.i)[d][k] = L; W.byTeacher.get(best.id)[d][k] = L;
          prev.set(c.i, best.classroom); prev.set(c.i + ':s' + best.subject, true);
        }
      }
      // astronomy: one cohort each weeknight (two houses of one year share on alternate weeks -> one per night)
      const astro = this.teachers.find((t) => t.subject === 'astronomy');
      const c = cohorts.find((c) => c.year === 1 + ((d * 3) % 5) && c.house === HOUSES[d % 4]) || cohorts[d % Math.max(1, cohorts.length)];
      W.astro[d] = astro && c ? { day: d, subject: 'astronomy', place: 'astronomy_deck', teacher: astro.id, cohort: c.i, start: 23, end: 24.75 } : null;
    }
    for (const c of cohorts) { delete c._count; delete c._total; }
    this.week.set(season, W);
    return W;
  }

  // ------------------------------------------------------------------ helpers for plans
  /** Hours of walking between two places at the planning pace. */
  travelH(a, b) { return this.dist(a, b) / (this.slow ? this.sim.slowSpeed : this.sim.execSpeed) / this.sim.secPerHour; }

  context(day) {
    const W = this.sim.world, wd = ((day % 7) + 7) % 7, season = W.seasonName;
    const S = SEASON[season] || SEASON.autumn;
    const weekNo = Math.floor(day / 7);
    const feast = (wd === 6) || (season === 'winter' && wd === 4) || (season === 'autumn' && wd === 2 && weekNo % 2 === 1) || (season === 'summer' && wd === 4);
    const feastName = season === 'winter' && wd === 4 ? 'Christmas Feast' : season === 'summer' && wd === 4 ? 'End-of-Term Feast' : season === 'autumn' && wd === 2 ? "Hallowe'en Feast" : 'Sunday Feast';
    const matchDay = wd === 5 && !(season === 'summer' && weekNo % 2);
    const mi = (weekNo + ['autumn', 'winter', 'spring', 'summer'].indexOf(season)) % 6;
    const pairs = [[0, 1], [2, 3], [0, 3], [1, 2], [0, 2], [1, 3]];
    return { day, wd, season, S, weekend: wd >= 5, feast, feastName, week: this.timetable(season), match: matchDay ? pairs[Math.abs(mi)].map((i) => HOUSES[i]) : null, wet: this.sim.wetness || 0 };
  }

  quidTeams(ctx, slot) {
    // which houses train in a slot
    const d = ctx.wd;
    if (slot === 'dawn') return ctx.weekend ? [] : d % 2 === 0 || ctx.S.quid > 1 ? [HOUSES[d % 4]] : [];
    if (slot === 'afternoon') return [HOUSES[(d + 1) % 4], ...(ctx.S.quid >= 1 ? [HOUSES[(d + 3) % 4]] : [])];
    if (slot === 'evening') return ctx.season === 'winter' ? [] : [HOUSES[(d + 2) % 4]];
    return [];
  }

  // ------------------------------------------------------------------ daily plan
  planFor(p, ctx, slow = false) {
    this.slow = slow || !!this.sim.viewAll;
    const B = p.isStaff ? this._staffPlan(p, ctx) : this._studentPlan(p, ctx);
    this.slow = false;
    return normalize(B, p.home);
  }

  _studentPlan(p, ctx) {
    const c = p.cohort, cl = p.clique, T = p.personality, S = ctx.S;
    const G = rng(cl.seed ^ Math.imul(ctx.day + 11, 2654435761)); // shared by the clique
    const I = rng((p.appearance.seed ^ Math.imul(ctx.day + 7, 40503)) >>> 0); // individual
    const B = [];
    const add = (start, end, act, place, o) => { if (end - start > 0.05) B.push({ start, end, act, place, ...o }); return B[B.length - 1]; };
    const jit = (G() - 0.5) * 0.5 + (I() - 0.5) * 0.12 - (T.earlyBird - 0.5) * 0.3;
    const compressed = this.sim.secPerHour < 110;
    const lessons = ctx.weekend ? [] : ctx.week.byCohort.get(c.i)?.[ctx.wd] || [];
    const astroPrev = ctx.wd >= 1 && ctx.wd <= 5 ? ctx.week.astro[ctx.wd - 1] : null;
    const astro = !ctx.weekend ? ctx.week.astro[ctx.wd] : null;
    const hadAstro = astroPrev && astroPrev.cohort === c.i, hasAstro = astro && astro.cohort === c.i;

    // ---- small hours
    let t = 0;
    if (hadAstro) { add(0, 0.75, 'astronomy', 'astronomy_deck', { subject: 'astronomy', label: 'Astronomy on the tower' }); t = 0.75; }
    else {
      const night = this._nightDuty(p, ctx.day - 1);
      if (night && night.end > 24) { add(0, night.end - 24, night.act, night.place, night.o); t = night.end - 24; }
    }
    if (p.reader === 2) { B.length = 0; add(0, 6, 'window', 'hero_study', { label: 'Reading through the small hours by the window' }); t = 6; }
    if (p.reader === 1) { B.length = 0; add(0, 1.5, 'window', 'hero_study'); t = 1.5; }

    // a few patients
    if (!p.reader && !p.team && hashf(p.id, ctx.day, 99) < 0.006) { B.length = 0; add(0, 24, 'infirmary', 'hospital_wing'); return B; }

    // ---- morning
    const dawnTeam = p.team && this.quidTeams(ctx, 'dawn').includes(p.team) && !hadAstro;
    const commuteH = clamp(this.travelH(c.dorm, 'great_hall'), 0.1, 2.2);
    // sittings: the Hall seats about 600, so cohorts arrive in waves
    // spread evenly inside each house, since each house has its own table
    const sitting = (c.year * 0.618 + (cl.id % 7) * 0.143 + ctx.day * 0.29) % 1;
    const crowd = clamp(this.pop.students.length / this.hallSeats, 1, 4);
    const stay = (base) => (crowd > 1.05 ? Math.max(0.4, base / Math.sqrt(crowd)) + G() * 0.2 : 0);
    const trek0 = lessons[0]?.trek;
    let bStart = (ctx.weekend ? 8.4 + sitting * 1.6 : 6.9 + sitting * (crowd > 1.2 ? 1.25 : 0.9)) + jit * 0.3 + S.wake * 0.3 + (hadAstro ? 0.4 : 0);
    if (!ctx.weekend) bStart = clamp(bStart, 6.8, 8.2);
    if (trek0) bStart = 6.8 + G() * 0.2;
    let wake = Math.max(bStart - commuteH - 0.3, t + 0.5, ctx.weekend ? 6.5 : 5.2);
    if (p.reader === 2) { wake = 10.5; }
    if (p.reader === 1) wake = Math.max(wake, 7.2);
    if (dawnTeam) {
      add(t, 5.6, 'sleep', c.dorm); add(5.6, 5.75, 'wake', c.dorm);
      add(5.75, 7.6, 'quidditch', 'quidditch_pitch', { label: 'Dawn Quidditch practice' });
      add(7.6, 8.9, 'breakfast', 'great_hall');
      t = 8.9;
    } else {
      add(t, wake, 'sleep', c.dorm);
      const wl = clamp(bStart - commuteH - wake, 0.25, 0.5);
      add(wake, wake + wl, 'wake', c.dorm);
      t = wake + wl;
      const skip = !ctx.weekend && G() < 0.06 && !compressed;
      const bEnd = ctx.weekend ? Math.max(bStart, t) + 1.3 + G() * 0.5 : 8.75 + G() * 0.2;
      if (p.reader === 2) { /* slept in */ }
      else if (skip) { add(t, bEnd, 'read', c.common, { label: 'Skipping breakfast to read' }); t = bEnd; }
      else { add(t, bEnd, 'breakfast', 'great_hall', { stay: stay(1.3) }); t = bEnd; }
    }
    let here = B[B.length - 1].place;

    const leisure = (a, b, kind, toward) => {
      if (b - a < 0.2) { if (B.length) B[B.length - 1].end = b; return; }
      const ch = this._leisure(p, ctx, G, I, here, a, b, kind, toward);
      add(a, b, ch.act, ch.place, ch.o); here = ch.place;
    };
    const split = (a, b, kind, toward, maxLen = 2.2) => {
      const len = b - a; const n = Math.max(1, Math.round(len / (compressed || this.sim.secPerHour < 300 ? maxLen * 1.5 : maxLen)));
      let s = a;
      for (let i = 0; i < n; i++) { const e = i === n - 1 ? b : s + (len / n) * (0.85 + G() * 0.3); leisure(s, Math.min(e, b), kind, i === n - 1 ? toward : null); s = Math.min(e, b); }
    };

    const dinnerAt = p.reader === 1 ? 17.3 : ctx.feast ? 18.25 + sitting * 0.3 : (crowd > 1.2 ? 17.35 : 17.6) + (1 - sitting) * (crowd > 1.2 ? 1.9 : 0.8) + jit * 0.2;
    const dinnerEnd = ctx.feast ? 20.4 : dinnerAt + (compressed ? 1.35 : 1.25) + G() * 0.25;

    if (!ctx.weekend) {
      // ---- school day
      for (let k = 0; k < PERIODS.length; k++) {
        const [a, b] = PERIODS[k], L = lessons[k];
        if (k === 2) {
          // lunch
          const ls = PERIODS[1][1];
          const far = this.travelH(here, 'great_hall');
          const back = L ? this.travelH('great_hall', L.place) : 0.3;
          const packed = here !== 'great_hall' && ((!compressed && L && far + back > 1.35) || (this.slow && L && far + back > 1.6) || (far + back > (this.slow ? 1.9 : 2.1) && G() < 0.75) || G() < clamp((crowd - 1) * 0.4, 0.08, 0.6) * Math.max(0.7, Math.min(1.2, S.out)));
          if (t < ls) { B[B.length - 1].end = ls; t = ls; }
          if (packed && !ctx.feast) {
            const ch = L?.trek ? L.place : this._nearby(here, G, S, ctx, true, L?.place);
            add(t, a, 'lunch', ch, { packed: true, excursion: !!L?.trek, label: 'Packed lunch with friends' }); here = ch;
          } else {
            const end = L ? a : a + 0.2 + G() * 0.5;
            const stag = ((c.i % 3) * 0.12);
            void stag;
            if (!L && sitting > 0.5 && crowd > 1.2 && !this.slow) { const w = t + 0.5; const ch = this._nearby(here, G, S, ctx, false, 'great_hall'); add(t, w, 'chat', ch, { label: 'Waiting for the lunch rush to pass' }); add(w, end + 0.4, 'lunch', 'great_hall', { stay: stay(1.1) }); here = 'great_hall'; t = end + 0.4; }
            else { add(t, end, 'lunch', 'great_hall', { stay: stay(1.1) }); here = 'great_hall'; t = end; }
          }
        }
        if (L) {
          const sub = SUBJECTS[L.subject];
          if (a - t > 0.25) {
            if (k === 0) { B[B.length - 1].end = a; }
            else if (k === 1 && L.double) { add(t, a, 'break', here, { label: 'Break during a double lesson' }); }
            else if (k === 1) { const ch = this.travelH(here, L.place) > (compressed ? 0.35 : 0.3) ? L.place : this._nearby(here, G, S, ctx, false, L.place); add(t, a, 'break', ch, { label: ch === L.place && ch !== here ? 'Heading over early for the next lesson' : ch === here || !this.places.peek(ch)?.outdoor ? 'Break between lessons' : `Break in ${this.places.peek(ch).name}` }); }
            else leisure(t, a, 'day', L.place);
          } else if (B.length) B[B.length - 1].end = a;
          const act = L.subject === 'flying' ? 'flying' : 'lesson';
          add(a, b, act, L.place, { subject: L.subject, teacher: L.teacher, period: k, exam: L.exam, excursion: !!L.trek, label: L.exam ? `${sub.name} ${k === 2 ? 'practical exam' : 'exam'}` : `${L.double ? 'Double ' : ''}${sub.name}${act === 'flying' ? ' lesson' : ''}` });
          t = b; here = L.place;
        } else {
          const nextL = lessons[k + 1];
          if (k === 1 && lessons[0]) { /* flows on */ }
          const endT = k === 0 ? (nextL ? PERIODS[1][0] : PERIODS[0][1] + 0.4) : b;
          if (k === 2) { break; }
          if (k === 1 && nextL?.trek) { add(t, b, 'stroll', nextL.place, { excursion: true, label: `Setting off early for ${SUBJECTS[nextL.subject].name}` }); t = b; here = nextL.place; continue; }
          split(t, endT, 'free', nextL ? nextL.place : k >= 1 || !nextL ? 'great_hall' : null);
          t = endT;
        }
      }
      // ---- after lessons
      const team = p.team && this.quidTeams(ctx, 'afternoon').includes(p.team);
      if (team) { const s0 = Math.max(t, 15.75); if (s0 > t) leisure(t, s0, 'day'); add(s0, Math.max(dinnerAt, s0 + 2), 'quidditch', 'quidditch_pitch'); t = B[B.length - 1].end; here = 'quidditch_pitch'; }
      else split(t, dinnerAt, 'afternoon', 'great_hall');
      t = Math.max(t, dinnerAt);
    } else {
      // ---- weekend
      const lunchAt = 12.4 + jit * 0.5 + sitting * 1.0;
      if (ctx.match) {
        const playing = p.team && ctx.match.includes(p.team) && p.position !== 'reserve';
        const keen = ctx.match.includes(p.house) ? 0.75 : 0.3;
        const fan = G() < keen * (0.6 + cl.traits.athletic * 0.8) * (compressed ? 0.6 : 1);
        const label = `${cap(ctx.match[0])} v ${cap(ctx.match[1])}`;
        if (playing || (p.team && ctx.match.includes(p.team))) {
          if (B[B.length - 1].end > 10.5) { B[B.length - 1].end = 10.5; t = 10.5; }
          add(t, 13.5, playing ? 'match' : 'spectate', 'quidditch_pitch', { label: `Quidditch: ${label}`, side: ctx.match.indexOf(p.team) }); t = 13.5; here = 'quidditch_pitch';
          add(t, 15, 'lunch', 'great_hall', { label: 'Late lunch after the match' }); t = 15; here = 'great_hall';
        } else if (fan) {
          if (t > 10.8) { B[B.length - 1].end = t = Math.max(B[B.length - 1].start + 0.5, 10.8); }
          add(t, 13.5, 'spectate', 'quidditch_pitch', { label: `Watching ${label}`, excursion: compressed }); t = 13.5; here = 'quidditch_pitch';
          add(t, 15.2, 'lunch', 'great_hall', { label: 'Late lunch after the match' }); t = 15.2; here = 'great_hall';
        }
      }
      if (t < lunchAt) {
        if (p.team && !ctx.match && ctx.wd === 6 && (HOUSES.indexOf(p.team) + ctx.day) % 2 === 0) { add(t, lunchAt, 'quidditch', 'quidditch_pitch'); here = 'quidditch_pitch'; t = lunchAt; }
        else { split(t, lunchAt, 'weekend', 'great_hall', 2.6); t = lunchAt; }
        add(t, t + 1.3, 'lunch', 'great_hall', { stay: stay(1.2) }); t += 1.3; here = 'great_hall';
      }
      if (p.team && !ctx.match && this.quidTeams(ctx, 'afternoon').includes(p.team) && dinnerAt - t > 1.5) { add(t, dinnerAt, 'quidditch', 'quidditch_pitch'); here = 'quidditch_pitch'; }
      else split(t, dinnerAt, 'weekend', 'great_hall', 2.8);
      t = Math.max(t, dinnerAt);
    }

    // ---- dinner & evening
    const reader = p.reader === 1;
    let dEnd = reader ? Math.min(dinnerEnd, t + 0.8) : dinnerEnd;
    add(t, dEnd, ctx.feast ? 'feast' : 'dinner', 'great_hall', ctx.feast ? { label: ctx.feastName } : { stay: reader ? 0 : stay(1.4) });
    t = dEnd; here = 'great_hall';
    if (reader) { add(t, 24, 'window', 'hero_study'); return B; }
    if (p.reader === 2) { const st = clamp(24.5 - this.travelH(c.common, 'hero_study') - 0.5, t + 0.5, 23.5); add(t, st, 'common', c.common); add(st, 24, 'window', 'hero_study', { label: 'Reading through the small hours by the window' }); return B; }

    const curfew = (ctx.weekend ? 22 : 21.5) + (p.year >= 5 ? 0.4 : p.year <= 2 ? -0.5 : 0) + (T.diligent - 0.5) * -0.5;
    let bed = clamp(22.6 + (0.5 - T.earlyBird) * 1.6 + (p.year - 4) * 0.12 + (ctx.wd === 4 || ctx.wd === 5 ? 0.4 : 0) + (I() - 0.5) * 0.5, 21.6, 23.9);
    const duty = this._nightDuty(p, ctx.day);

    if (hasAstro) {
      const leave = this.slow ? Math.max(t, 22.6 - this.travelH(here, 'astronomy_deck') * 1.2) : 22.75;
      if (leave > t + 0.4) { split(t, leave, 'evening', 'astronomy_deck'); t = leave; }
      add(t, 24, 'astronomy', 'astronomy_deck', { subject: 'astronomy', label: 'Astronomy on the tower' });
      return B;
    }
    if (p.team && this.quidTeams(ctx, 'evening').includes(p.team) && !ctx.weekend) { add(t, 21.3, 'quidditch', 'quidditch_pitch', { label: 'Evening Quidditch practice' }); t = 21.3; here = 'quidditch_pitch'; }
    else if (!ctx.weekend && T.mischief > 0.7 && I() < 0.12) { add(t, 21, 'detention', I() < 0.5 ? 'trophy_room' : 'potions_classroom', { label: 'Detention' }); t = 21; here = B[B.length - 1].place; }
    else if (curfew - t > 0.8) {
      const goHomeEarly = G() < (this.slow ? 1 : compressed ? 0.5 : 0.2);
      if (!goHomeEarly) { const e = Math.min(curfew, t + 1.2 + G() * 1.0); leisure(t, e, 'evening', c.common); if (B[B.length - 1].act === 'common') B.pop(); else t = e; }
    }
    if (duty) {
      if (duty.start > t) add(t, duty.start, 'common', c.common);
      add(Math.max(t, duty.start), 24, duty.act, duty.place, duty.o);
      return B;
    }
    bed = Math.max(bed, Math.min(23.9, t + 0.6));
    add(t, bed, 'common', c.common, { label: 'Back in the common room' });
    add(bed, 24, 'sleep', c.dorm);
    return B;
  }

  /** Patrols and sneaking that straddle midnight, keyed by the evening's day number. */
  _nightDuty(p, day) {
    if (p.reader) return null;
    const wd = ((day % 7) + 7) % 7;
    if (p.reader === 2) return null;
    if (p.role === 'prefect') {
      // one pair on duty each night, rotating
      const slot = (p.year - 5) * 4 + HOUSES.indexOf(p.house);
      const on = ((day % 12) + 12) % 12;
      if (slot === on || (slot === (on + 6) % 12) || (p.head && wd === 4)) {
        const route = this.patrolRoute(slot + day), lateShift = slot !== on;
        return { act: 'patrol', start: lateShift ? 23.5 : 21.75, end: lateShift ? 28 : 25.5, place: route[0], o: { route, label: 'Prefect night patrol' } };
      }
      return null;
    }
    const cl = p.clique, m = cl.traits.mischief * 0.6 + cl.traits.bold * 0.4;
    const r = hashf(cl.seed, day, 5);
    if (p.year >= 2 && r < 0.006 + Math.max(0, m - 0.5) * 0.12 && cl.members.indexOf(p) < 3) {
      const Q = rng(cl.seed + day * 31);
      const route = [];
      if (this.secrets.length) { const s = Q.pick(this.secrets); route.push(s.a, s.b); }
      if (this.lairs.length) route.push(Q() < 0.35 && this.lairs.includes('kitchens') ? 'kitchens' : Q.pick(this.lairs));
      if (this.secrets.length > 1) { const s = Q.pick(this.secrets); route.push(s.b, s.a); }
      if (!route.length) return null;
      const st = 22.6 + Q() * 0.8;
      return { act: 'sneak', start: st, end: 25 + Q() * 1.8, place: route[0], o: { route, label: route.includes('kitchens') ? 'Sneaking down to the kitchens' : 'Exploring secret passages' } };
    }
    return null;
  }

  patrolRoute(seed) {
    const Q = rng(seed * 977 + 13);
    const pool = this.corridors; const out = [];
    const named = ['charms_corridor', 'trophy_room', 'ror_corridor', 'east_wing_corridor', 'armour_gallery', 'dungeon_corridor', 'kitchen_corridor', 'library'].filter((r) => this.plan.roomById[r]);
    for (let i = 0; i < 6; i++) out.push(i % 2 && pool.length ? Q.pick(pool) : Q.pick(named));
    out.splice(Q.int(0, 6), 0, 'entrance_hall');
    return out;
  }

  _nearby(here, G, S, ctx, meal, toward) {
    const budget = (this.slow ? this.sim.slowSpeed : this.sim.execSpeed) * this.sim.secPerHour * (meal ? 0.55 : this.sim.relaxed ? 0.18 : 0.3);
    // the candidate list depends only on these inputs, so cliques and classmates share it
    const C0 = this._near || (this._near = new Map());
    if (this._nearGen !== this.distGen || C0.size > 4000) { C0.clear(); this._nearGen = this.distGen; }
    const key = here + '|' + (toward || '') + '|' + (meal ? 1 : 0) + '|' + ctx.season + ctx.wet + '|' + budget;
    let cands = C0.get(key);
    if (!cands) { cands = this._nearbyList(here, S, ctx, meal, toward, budget); C0.set(key, cands); }
    if (!cands.length) { const r = this.plan.roomById[here]; return r && r.connections.find((n) => this.plan.roomById[n] && !this.plan.roomById[n].virtual) || here; }
    return weighted(G, cands).id;
  }
  _nearbyList(here, S, ctx, meal, toward, budget) {
    const cands = [], direct = toward ? this.dist(here, toward) : 0;
    const consider = (id, w) => { const d0 = this.dist(here, id); if (!(d0 < budget * (toward ? 1.5 : 1))) return; const d = d0 + (toward ? this.dist(id, toward) : 0); if (d - direct < budget) cands.push({ id, w: w / (1 + (d - direct * 0.5) / 80) }); };
    const outK = S.out * (1 - ctx.wet * 0.9);
    for (const c of this.courts) consider(c, (c === 'courtyard' ? 9 : 2.5) * outK);
    if (meal) { consider('front_lawn', 2 * outK); consider('lawn_east', 1.5 * outK); }
    consider('entrance_hall', 1.2);
    const r = this.plan.roomById[here];
    if (r) for (const n of r.connections) { const q = this.plan.roomById[n]; if (q && (q.kind === 'corridor' || q.kind === 'landing') && !q.virtual) cands.push({ id: n, w: meal ? 0.15 : 0.8 }); }
    const loc = this.localTo(here);
    if (loc.gallery) consider(loc.gallery, 1);
    for (const s of loc.study) consider(s, meal ? 1.5 : 0.5);
    if (meal) for (const s of loc.practice) consider(s, 0.8);
    if (meal && r && r.kind === 'classroom') cands.push({ id: here, w: 0.8 });
    return cands;
  }

  localTo(here) {
    this._local ||= new Map();
    let L = this._local.get(here); if (L) return L;
    const near = (list, n, max) => list.map((id) => [id, this.dist(here, id)]).filter((e) => e[1] < max && e[0] !== here).sort((x, y) => x[1] - y[1]).slice(0, n).map((e) => e[0]);
    L = { study: near(this.allStudies, 3, 220), practice: near([...new Set(this.practiceRooms.concat(this.allDisused))], 3, 220), court: near(this.courts, 1, 260)[0], gallery: near(this.galleries, 1, 220)[0] };
    this._local.set(here, L); return L;
  }

  _leisure(p, ctx, G, I, here, a, b, kind, toward) {
    const cl = p.clique, c = p.cohort, S = ctx.S, len = b - a;
    // sometimes an individual goes their own way
    const solo = I() < 0.12 + (0.5 - p.personality.social) * 0.3;
    const R = solo ? I : G, T = solo ? p.personality : cl.traits;
    const out = S.out * (1 - 0.85 * ctx.wet) * (kind === 'evening' ? (ctx.season === 'summer' ? 0.6 : ctx.season === 'spring' ? 0.2 : 0.06) : 1);
    const exam = (ctx.season === 'summer' || ctx.season === 'spring') && (p.year === 5 || p.year === 7) ? 1.8 : 1;
    const study = S.study * exam * (0.4 + T.studious * 1.4);
    const sq = this.sim.squeeze > 2;
    const psp = this.slow ? this.sim.slowSpeed : this.sim.planSpeed;
    const budget = psp * this.sim.secPerHour * len * (sq || this.sim.secPerHour < 300 ? 0.45 : 0.55);
    const PL = this.places, hereP = PL.peek(here), toP = toward ? PL.peek(toward) : null;
    const half = toward ? this.distP(hereP, toP) * 0.5 : 0, toK = sq ? 1 : 0.7, over = budget * (sq || this.sim.secPerHour < 300 ? 1.25 : 1.6), norm = Math.max(150, budget);
    let n = 0, total = 0;
    const opt = (act, place, w, label, flyK = 1) => {
      if (!place || w <= 0) return;
      const P = PL.peek(place); if (!P) return;
      let d = this.distP(hereP, P) * flyK + (toward ? Math.max(0, this.distP(P, toP) * flyK - half) * toK : 0);
      if (d > budget) { if (d > over) return; w *= 0.25; }
      const c = OPTS[n] || (OPTS[n] = { act: '', place: '', w: 0, label: null, P: null });
      c.act = act; c.place = place; c.w = w / (1 + d / norm); c.label = label; c.P = P; n++;
      if (c.w > 0) total += c.w;
    };
    const court = R() < 0.7 ? 'courtyard' : cl.haunts[0];
    const winter = ctx.season === 'winter';
    // landmark destinations are worth a longer walk
    const lm = this.slow ? 0.85 : 0.6;
    opt('chat', court, (solo ? 0.3 : 4.5) * out * (0.5 + T.social), CHAT_IN, court === 'courtyard' ? lm : 1);
    if (winter) opt('snow', R() < 0.5 ? 'courtyard' : cl.haunts[3], 1.6 * (1 - ctx.wet * 0.7) * (kind === 'evening' ? 0.1 : 1) * (1.3 - p.year * 0.12));
    opt('lounge', cl.haunts[3], (winter ? 0 : 2.2) * out * (kind === 'free' ? 0.5 : 1), undefined, 0.8);
    opt('read', R() < 0.5 ? court : cl.haunts[3], (winter ? 0 : 0.9) * out * study, 'Reading outdoors');
    opt('library', 'library', (a > 20 ? 0 : a > 19.3 ? 1.2 : 2.4) * study * (kind === 'weekend' ? 0.8 : 1.1), undefined, lm);
    opt('read', cl.haunts[1], 0.5 * study);
    opt('homework', kind === 'evening' || R() < 0.4 ? c.common : c.studies[(cl.id + 1) % Math.max(1, c.studies.length)], (kind === 'evening' ? 1.6 : 0.4) * study);
    opt('practice', R() < 0.35 && out > 0.5 ? 'north_court' : cl.haunts[2], 0.6 * (0.4 + T.ambition + T.bold * 0.5) * (kind === 'evening' ? 0.8 : 1));
    if (kind !== 'evening') opt('chat', c.common, 0.8 * (0.5 + T.social) + (1 - Math.min(1, out)) * 1.6, 'Chatting in the common room');
    else opt('common', c.common, 2.2 * (0.5 + T.social), 'Back in the common room');
    const loc = this.localTo(here);
    if (loc.study.length) opt(R() < 0.5 ? 'read' : 'homework', loc.study[cl.id % loc.study.length], (0.6 + (1 - Math.min(1, out)) * 0.8) * study);
    if (loc.practice.length) opt('practice', loc.practice[cl.id % loc.practice.length], 0.45 * (0.4 + T.ambition + T.bold * 0.5));
    if (loc.court) opt('chat', loc.court, (solo ? 0.2 : 1.2) * out * (0.5 + T.social), CHAT_IN);
    if (loc.gallery) opt('chat', loc.gallery, 0.5 + (1 - Math.min(1, out)) * 1.5, CHAT_IN);
    opt('chat', 'entrance_hall', 0.35 * (1.4 - Math.min(1, out)), 'Chatting in the Entrance Hall');
    if (this.galleries.length) opt('stroll', this.galleries[cl.id % this.galleries.length], 0.4 + (1 - Math.min(1, out)) * 1.0, 'Wandering the galleries');
    if (kind !== 'free') {
      // each day a handful of groups make the long excursion to the shore regardless
      const excursion = (sq || this.sim.secPerHour < 300) && !this.slow && kind !== 'evening' && len > 1.8 && (kind !== 'weekend' || (a > 12.5) === (hashf(cl.seed, ctx.day, 22) < 0.7)) && hashf(cl.seed, ctx.day, 21) < 0.09 * S.lake * (kind === 'weekend' ? 1.8 : 1);
      if (excursion && ctx.wet < 0.5 && !solo && this.places.peek('shore_walk')) return { act: 'lake', place: 'shore_walk', o: { label: ACTS.lake.label, excursion: true } };
      opt('lake', 'shore_walk', (kind === 'evening' ? 0.3 : 1.5) * S.lake * (1 - ctx.wet) * (0.5 + T.curious) * (kind === 'weekend' ? 1.6 : 1), undefined, 0.8);
      if (p.year >= 2 && !p.team) opt('broom', this.places.map.has('flying_lawn') && R() < 0.5 ? 'flying_lawn' : 'flying_meadow', (T.athletic > 0.55 ? 0.5 : 0.05) * T.athletic * out * (kind === 'evening' ? 0.1 : 1), undefined, 0.35);
      if (kind === 'weekend' || kind === 'afternoon') opt('visit', 'hagrid_hut', 0.12 * out * (p.house === 'gryffindor' ? 2 : 1));
      if (this.places.map.has('quidditch_pitch') && !p.team && kind === 'afternoon') opt('spectate', 'quidditch_pitch', 0.25 * T.athletic * out, 'Watching Quidditch practice', 0.7);
    }
    opt('post', 'owlery', 0.18 * (0.5 + T.kind));
    if (kind === 'evening' || kind === 'afternoon') opt('club', this.spareRooms[(c.i >> 2) % 6] , 0.5 * (0.5 + T.curious), CLUBS[(c.i >> 2) % 7]);
    opt('stroll', 'lake_terrace', 0.4 * out, 'Looking out over the lake');
    if (!n) {
      // nothing affordable: stay close
      const near = this._nearby(here, R, S, ctx, false, toward);
      const pl = this.places.peek(near);
      if (kind === 'evening') return { act: 'common', place: c.common, o: { label: 'Heading back to the common room early' } };
      if (here === 'great_hall' || !pl) { const L2 = this.localTo('entrance_hall'); const alt = ['entrance_hall', 'entrance_hall', ...L2.study, ...L2.practice][cl.id % (2 + L2.study.length + L2.practice.length)]; return { act: alt === 'entrance_hall' ? 'chat' : 'read', place: alt, o: { label: `${alt === 'entrance_hall' ? 'Chatting' : 'Reading'} in ${this.places.peek(alt).name}` } }; }
      return { act: solo || T.studious > 0.6 ? 'read' : 'chat', place: near, o: { label: `${solo || T.studious > 0.6 ? 'Reading' : 'Chatting'} in ${pl.name}` } };
    }
    let pick = OPTS[0];
    if (total > 0) {
      let x = R() * total; pick = OPTS[n - 1];
      for (let i = 0; i < n; i++) { x -= Math.max(0, OPTS[i].w); if (x <= 0) { pick = OPTS[i]; break; } }
    }
    const label = pick.label === CHAT_IN ? (pick.P._chat ||= `Chatting in ${pick.P.name}`) : pick.label;
    return { act: pick.act, place: pick.place, o: label ? { label } : undefined };
  }

  // ------------------------------------------------------------------ staff
  _staffPlan(p, ctx) {
    const R = rng(p.appearance.seed ^ (ctx.day * 7919));
    const B = []; let t = 0;
    const add = (end, act, place, o) => { end = Math.min(24, end); if (end > t + 0.01) { B.push({ start: t, end, act, place, ...o }); t = end; } };
    const home = p.home, j = (R() - 0.5) * 0.5;
    const dinner = (s = 18, e = 19.6) => { add(e + (ctx.feast ? 0.8 : 0), ctx.feast ? 'feast' : 'dinner', 'great_hall', ctx.feast ? { label: ctx.feastName } : { label: 'Dinner at the High Table' }); };
    const route = this.patrolRoute(p.id * 3 + ctx.day);
    switch (p.role) {
      case 'caretaker':
        add(4.5, 'patrol', route[0], { route, label: 'Prowling the corridors' });
        add(10.5, 'sleep', home); add(11, 'wake', home);
        add(12.5, 'work', p.office, { label: 'Filing confiscated items' });
        add(13.5, 'lunch', 'kitchens', { label: 'Lunch from the kitchens' });
        add(17.5, 'rounds', 'entrance_hall', { route: ['entrance_hall', ...route.slice(1, 4)], label: 'Checking for troublemakers' });
        add(19, 'dinner', 'kitchens', { label: 'Supper by the kitchens' });
        add(21, 'work', p.office, { label: 'Polishing chains and candlesticks' });
        add(24, 'patrol', route[0], { route, label: 'Prowling the corridors' });
        return B;
      case 'gamekeeper':
        add(5.8, 'sleep', 'hagrid_hut'); add(7, 'tend', 'pumpkin_patch', { label: 'Tending the pumpkins' });
        add(8.5, 'breakfast', 'hagrid_hut', { label: 'Breakfast in the hut', packed: true });
        add(12, 'rounds', 'vegetable_patch', { route: ['vegetable_patch', 'front_lawn', 'paddock'], label: 'Walking the grounds' });
        add(13.5, 'lunch', 'hagrid_hut', { label: 'Lunch in the hut', packed: true });
        add(17, 'tend', R() < 0.5 ? 'paddock' : 'pumpkin_patch', { label: 'Seeing to the creatures and crops' });
        if (ctx.feast || ctx.wd === 4) { add(18, 'rounds', 'entrance_hall', { route: ['entrance_hall'], label: 'Heading up to the castle' }); dinner(18, 20); }
        else add(20, 'dinner', 'hagrid_hut', { label: 'Supper in the hut', packed: true });
        add(22.5, 'patrol', 'pumpkin_patch', { route: ['pumpkin_patch', 'paddock', 'hagrid_hut'], label: 'Evening rounds of the grounds' });
        add(24, 'sleep', 'hagrid_hut');
        return B;
      case 'groundsman':
        add(6.3 + j, 'sleep', home); add(7.6, 'breakfast', 'kitchens', { label: 'Breakfast in the kitchens' });
        add(12.3, 'tend', p.id % 2 ? 'vegetable_patch' : 'greenhouse_3', { label: 'Working in the gardens' });
        add(13.5, 'lunch', 'kitchens', { label: 'Lunch in the kitchens' });
        add(17.5, 'tend', p.id % 2 ? 'herb_court' : 'front_lawn', { label: 'Tending the grounds' });
        add(19, 'dinner', 'kitchens', { label: 'Supper in the kitchens' }); add(22, 'common', 'staff_room', { label: 'Evening in the staff room' }); add(24, 'sleep', home);
        return B;
      case 'porter': case 'steward': {
        const post = p.title === 'Bell Warden' ? ['clock_room', 'entrance_hall'] : ['entrance_hall', 'great_hall', ...route.slice(1, 3)];
        add(6 + j, 'sleep', home); add(7.5, 'breakfast', 'kitchens', { label: 'Breakfast in the kitchens' });
        const rr = post.filter((r) => r !== 'great_hall'); const k0 = p.id % rr.length; rr.push(...rr.splice(0, k0));
        add(12.5, 'rounds', rr[0], { route: rr, label: `${p.title}'s rounds` });
        add(13.5, 'lunch', 'kitchens', { label: 'Lunch in the kitchens' });
        const r2 = this.patrolRoute(p.id + ctx.day + 50).slice(1, 5); add(18, 'rounds', r2[0], { route: r2, label: 'Afternoon rounds' });
        add(19.5, 'dinner', 'kitchens', { label: 'Supper in the kitchens' });
        add(22.5, 'work', 'entrance_hall', { label: 'Keeping watch in the Entrance Hall' }); add(24, 'sleep', home);
        return B;
      }
      case 'matron': case 'nurse':
        add(p.role === 'nurse' ? 2 : 0, 'work', 'hospital_wing', { label: 'Night shift in the hospital wing' });
        add(6.8 + (p.role === 'nurse' ? 3 : 0), 'sleep', home); add(t + 1.2, 'breakfast', 'great_hall');
        add(13, 'work', 'hospital_wing', { label: 'Tending patients' }); add(14, 'lunch', 'great_hall');
        add(18.3, 'work', R() < 0.7 ? 'hospital_wing' : p.office, { label: 'Brewing remedies' }); dinner(18.3, 19.5);
        add(23, 'work', 'hospital_wing', { label: 'Evening rounds in the ward' });
        if (p.role === 'nurse') add(24, 'work', 'hospital_wing', { label: 'Night shift in the hospital wing' }); else add(24, 'sleep', home);
        return B;
      case 'librarian': case 'clerk':
        add(7 + j, 'sleep', home); add(8.3, 'breakfast', 'great_hall');
        add(13.2, 'work', 'library', { label: 'Shelving and shushing' }); add(14.2, 'lunch', 'great_hall');
        add(18, 'work', 'library', { label: 'Guarding the stacks' }); dinner(18, 19);
        add(21, 'work', 'library', { label: 'Closing up the library' }); add(22.5, 'read', home, { label: 'Reading in quarters' }); add(24, 'sleep', home);
        return B;
    }
    // teachers & head
    const lessons = ctx.weekend ? [] : ctx.week.byTeacher.get(p.id)?.[ctx.wd] || [];
    const astroT = p.subject === 'astronomy';
    const onDuty = !astroT && p.role === 'professor' && (p.id + ctx.day) % 9 === 0;
    const wasDuty = !astroT && p.role === 'professor' && (p.id + ctx.day - 1) % 9 === 0;
    if (astroT && ctx.wd >= 1 && ctx.wd <= 5) add(0.75, 'teach', 'astronomy_deck', { subject: 'astronomy', label: 'Teaching Astronomy' });
    if (wasDuty) { const r0 = this.patrolRoute(p.id * 3 + ctx.day - 1); add(1.5, 'patrol', r0[0], { route: r0, label: 'Night rounds' }); }
    add((ctx.weekend ? 7.8 : 6.7) + j + (astroT ? 2.5 : 0), 'sleep', home);
    add(t + 0.3, 'wake', home);
    const table = (k) => (p.senior || hashf(p.id, ctx.day, k) < 0.3 ? 'great_hall' : 'staff_room');
    const tl = (k, m) => (table(k) === 'great_hall' ? `${m} at the High Table` : `${m} in the staff room`);
    if (this.slow && lessons[0] && this.travelH(home, 'great_hall') + this.travelH('great_hall', lessons[0].place) > 2) add(8.9, 'breakfast', home, { label: 'Breakfast in quarters', packed: true });
    else if (!astroT) add(ctx.weekend ? 10 : 8.9, 'breakfast', table(0), { label: tl(0, 'Breakfast') });
    const office = (end, lbl) => add(end, 'work', p.office, { label: lbl || (p.role === 'headmaster' ? 'Affairs of the school' : R() < 0.5 ? 'Marking essays' : 'Preparing lessons') });
    if (p.role === 'headmaster') {
      office(11.5); add(12.8, 'rounds', 'entrance_hall', { route: ['courtyard', 'entrance_hall', route[2]], label: 'A stroll through the castle' });
      add(14, 'lunch', 'great_hall'); office(16.5, 'Correspondence and curious instruments');
      add(18, 'common', 'staff_room', { label: 'Tea in the staff room' });
    } else if (!ctx.weekend) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = PERIODS[k], L = lessons[k];
        if (k === 2 && (this.slow || this.sim.relaxed) && L && this.travelH(B[B.length - 1].place, 'great_hall') + this.travelH('great_hall', L.place) > (this.sim.relaxed ? 1.25 : 1.5)) add(a - 0.1, 'lunch', B[B.length - 1].place, { label: 'Sandwiches at the desk', packed: true });
        else if (k === 2) { if (L?.trek) add(a - 0.1, 'lunch', L.place, { label: 'Packed lunch on the grounds', packed: true, excursion: true }); else add(a - 0.1, 'lunch', table(1), { label: tl(1, 'Lunch') }); }
        if (k === 1 && lessons[2]?.trek && !L) { add(b, 'rounds', lessons[2].place, { route: [lessons[2].place], excursion: true, label: 'Setting up the field lesson' }); continue; }
        if (L) { if (k === 1) add(a, 'work', L.place, { label: 'Preparing the classroom' }); else if (a > t) B[B.length - 1].end = t = a; add(b, 'teach', L.place, { excursion: !!L.trek, subject: L.subject, period: k, cohort: L.cohort, exam: L.exam, label: `${L.exam ? 'Invigilating' : 'Teaching'} ${SUBJECTS[L.subject].name}` }); }
        else if (k === 1 || R() < 0.4) add(b, 'common', 'staff_room', { label: 'Coffee in the staff room' }); else office(b);
      }
      if (p.role === 'coach') add(18, 'work', 'quidditch_pitch', { label: 'Supervising Quidditch practice', fly: true });
      else if (R() < (p.senior ? 0.35 : 0.15)) { const rr = [route[1], route[2], this.courts[p.id % this.courts.length] || 'courtyard', route[3]]; add(18, 'rounds', rr[0], { route: rr, label: 'Keeping an eye on the corridors' }); }
      else office(18);
    } else {
      if (ctx.match && (p.role === 'coach' || ctx.match.includes(p.house) && p.senior)) add(13.5, 'spectate', 'quidditch_pitch', { label: p.role === 'coach' ? 'Refereeing the match' : 'Watching the match', fly: p.role === 'coach', excursion: this.sim.secPerHour < 110 });
      else office(12.8);
      add(t + 1.3, 'lunch', table(1), { label: tl(1, 'Lunch') });
      if (R() < (p.senior ? 0.5 : 0.25)) { const rr = [ctx.season === 'winter' ? this.courts[p.id % this.courts.length] || 'courtyard' : p.id % 2 ? 'front_lawn' : 'lawn_east', this.courts[(p.id + 1) % this.courts.length] || 'west_court', route[2]]; add(18, 'rounds', rr[0], { route: rr, label: 'Weekend constitutional' }); } else add(18, 'read', R() < 0.5 ? 'library' : 'staff_room', { label: 'Quiet reading' });
    }
    if (ctx.feast || table(2) === 'great_hall') dinner(18, 19.6 + j); else add(19.6 + j, 'dinner', 'staff_room', { label: tl(2, 'Dinner') });
    if (astroT && !ctx.weekend) { office(22.6, 'Charting the planets'); add(24, 'teach', 'astronomy_deck', { subject: 'astronomy', label: 'Teaching Astronomy' }); return B; }
    if (onDuty) { office(22); add(24, 'patrol', route[0], { route, label: 'Night rounds' }); return B; }
    if (R() < 0.5) add(21.5 + j, 'common', 'staff_room', { label: 'Evening in the staff room' }); else office(21.8 + j, 'Late work by candlelight');
    const bed = 22.8 + R() * 1.1;
    add(bed, 'read', p.role === 'headmaster' ? p.office : home, { label: 'Reading before bed' });
    add(24, 'sleep', home);
    return B;
  }
}

const OPTS = [], CHAT_IN = Symbol('chat'), CLUBS = ['Charms Club', 'Gobstones Club', 'Wizard Chess Club', 'Duelling Club', 'Choir practice', 'Transfiguration Society', 'Herbology Society'];

function normalize(B, home) {
  const out = [];
  let t = 0;
  for (const b of B) {
    const s = Math.max(t, 0), e = Math.min(24, b.end);
    if (e - s < 0.02) continue;
    b.start = s; b.end = e; b.i = out.length;
    const A = ACTS[b.act] || ACTS.chat;
    b.label ||= A.label; b.prio = A.prio;
    out.push(b); t = e;
  }
  if (!out.length) out.push({ start: 0, end: 24, act: 'sleep', place: home, i: 0, label: ACTS.sleep.label, prio: 3 });
  out[out.length - 1].end = 24;
  return out;
}

export function blockAt(plan, h) {
  for (let i = 0; i < plan.length; i++) if (h < plan[i].end) return i;
  return plan.length - 1;
}
export { WEEKDAYS, hashString };
