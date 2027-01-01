// Core crowd simulation: population, time keeping, schedule execution, movement tiers.
import { Router, PROFILE, SEG, SEG_PACE, ROUTE_VARIANTS, segAt, sampleRoute, widthAt, widthLeft, firstBlocked, makeRoute } from './router.js';
import { Places } from './places.js';
import { generatePeople, STAFF_COUNT } from './people.js';
import { Scheduler, ACTS, BELLS, WEEKEND_BELLS, blockAt } from './schedule.js';
import { Flight } from './flight.js';
import { Behaviour } from './behave.js';
import { Lighting } from './lighting.js';
import { Staging } from './stage.js';
import { LINES } from './speech.js';
import { rng, clamp, lerp, damp, wrapAngle, turnTo, hashf, now, fmtHour } from './util.js';
import { DEFAULT_DAY_LENGTH } from '../../../engine/worldState.js';

export const MAX_POP = 2400;
const _p = [0, 0, 0], _q = [0, 0, 0];
const NO_TERRAIN = { terrain: false };
const hyp = (x, y) => Math.sqrt(x * x + y * y);

export class Agent {
  constructor(p, index) {
    this.p = p; this.id = p.id + 1; this.index = index; // public ids start at 1
    // renderer contract
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.vx = this.vy = this.vz = 0;
    this.anim = 'idle'; this.seated = false; this.seatHeight = 0.45; this.seatKind = 'stand'; this.slope = 0; this.pitch = 0; this.roll = 0;
    this.lookX = 0; this.lookY = 0; this.lookZ = 0; this.lookW = 0; this.outfit = 'school'; this.prop = null; this.indoors = true; this.lightGroup = null;
    this.hidden = false; this.snap = 0; this.energy = clamp(0.25 + p.personality.social * 0.4 + p.personality.bold * 0.3 + (p.isStaff ? -0.2 : 0.1), 0, 1); this.vis = null;
    // simulation
    const h = (k) => hashf(p.appearance.seed, k);
    this.r1 = h(1); this.r2 = h(2); this.r3 = h(3);
    this.lane = 0.15 + this.r1 * 0.75; // fraction of half width, to the right
    this.pace = (p.isStaff ? 1 : 0.93 + hashf(p.clique.seed, 11) * 0.14) * (p.isStaff ? (p.role === 'caretaker' ? 0.8 : p.role === 'headmaster' ? 0.8 : 0.92) : 0.92 + p.personality.athletic * 0.12 + (this.r2 - 0.5) * 0.1) * (0.9 + 0.1 * clamp((p.appearance.height - 1.3) / 0.5, 0, 1.2));
    this.variant = p.clique.id % ROUTE_VARIANTS;
    this.profile = p.isStaff ? PROFILE.STAFF : PROFILE.STUDENT;
    this.mode = 'act'; this.state = 'idle'; this.goal = '';
    this.plan = null; this.planDay = -1e9; this.bi = -1; this.block = null; this.task = null;
    this.place = null; this.spot = null; this.room = null; this.node = -1;
    this.route = null; this.s = 0; this.seg = 0; this.lat = 0; this.latV = 0; this.v = 0; this.want = 0; this.mult = 1;
    this.dest = null; this.reqId = 0;
    this.tier = 1; this.seen = false; this.camD = 1e9;
    this.thinkT = this.r3; this.acc = 0; this.actT = 0; this.subT = 0; this.arrivedAt = 0; this.holdT = 0; this.hold = null;
    this.react = null; this.fl = null; this.stage = null; this.override = null;
    this.memory = []; this.fatigue = 0.2; this.hunger = 0.3; this.mood = 0.6; this.asleep = false; this.meals = 0; this.lastMeal = null; this.wet = 0;
    this.shield = 0; this.hurry = 0; this.gait = 'walk'; this.stepAcc = 0; this.foot = 0; this.breathT = this.r1 * 3; this.sayT = -100; this.glanceT = 0;
    this.doorDone = -1; this.routeI = 0; this.followed = false; this.lantern = false; this.baseAnim = 'idle'; this.baseProp = null; this.post = false; this.waitSince = 0; this.repaths = 0;
    this.odo = 0; this.tableHeight = 0;
    // declared up front so that every agent keeps the same object layout
    this.delay = 0; this.spT = 0; this.spSeg = -1; this.spV = 0; this.gaitV = 0; this.avoid = 0; this.avPush = 0; this.avSlow = 1;
    this.stopAt = Infinity; this.blocked = -1; this.segMark = null; this.nextDoor = -1; this.leaves = null; this.gy = undefined; this.gT = 0; this.routeT = 0;
    this.roomRec = null; this._roomSet = false; this.inTunnel = false; this.faceYaw = null; this.hero = null; this.plate = null; this.tuck = null;
    this.glanceOn = false; this.glanceCool = 0; this.passT = 0; this.passCool = 0; this.planStale = false; this.planKey = null; this.planSlow = false;
    this.pendingTask = null; this.forceFrom = null; this.carry = null; this.noPathN = 0; this.destNode = undefined;
    this.carryBroom = false; this.wasFlying = false; this.shieldT = 0; this.lapseUntil = 0; this.mate = null; this.pal = null;
    this.ball = 0; this.throwK = 0; this.flyRole = 0;
    this.pend = 0; this.px = 0; this.py = 0; this.pz = 0; this.prio = 0; this.pguess = null; this.pguessR = 0; this.pto = null; this.pnode = null;
    this.lastSaid = undefined; this.lastSay = null; this.talkT = -9; this.talkEcho = false; this.trickDone = -1; this.secretDone = -1;
    this.rideK = -1; this.blockChoice = null; this.blockName = null; this.detoured = 0;
    this.stageFrom = null; this.stageEnd = undefined; this.mateSide = 0; this._wasHidden = false; this.cleared = false;
    this.diP = null; this.diI = 0; this.visRoom = undefined; this.visGen = -1; this.visHop = -1; this.visFlag = 0;
    this.voiceHold = null; this.voiceMouth = undefined; // set by the voice service
  }
  remember(sim, kind, text, w = 1) {
    const m = this.memory;
    const last = m[m.length - 1];
    if (last && last.kind === kind && last.text === text) { last.t = sim.absHour; return; }
    m.push({ t: sim.absHour, kind, text, w });
    if (m.length > 8) { let k = 0, lo = Infinity; for (let i = 0; i < m.length - 1; i++) { const s = m[i].w - (sim.absHour - m[i].t) * 0.08; if (s < lo) { lo = s; k = i; } } m.splice(k, 1); }
  }
  recalls(kind, sub) { for (let i = this.memory.length - 1; i >= 0; i--) { const m = this.memory[i]; if (m.kind === kind && (!sub || m.text.includes(sub))) return m; } return null; }
}

export class Simulation {
  constructor(env, opts = {}) {
    this.env = env; this.plan = env.plan; this.world = env.world; this.terrain = env.terrain; this.nav = env.nav;
    this.events = env.events || { emit() {}, on() { return () => {}; } };
    this.services = env.services || { get() {} };
    this.rand = rng(opts.seed || 20260901);
    this.opts = { pace: 1, offscreenBoost: true, nearRadius: 60, maxNear: 360, chatter: true, doors: true, lights: true, ...opts };
    this.agents = []; this.byId = new Map();
    this.time = 0; this.frame = 0;
    this.cam = [0, -1000, 0]; this.camF = [0, 0, -1]; this.player = null;
    this.stats = { near: 0, moving: 0, repaths: 0, waits: 0, detours: 0, grumbles: 0, jumps: 0, lastJumpMs: 0, says: 0, bells: 0, doors: 0, teleportsHidden: 0, cpuMs: 0, footprints: 0, skipped: 0, substituted: 0 };
    this.onAdd = null; this.onRemove = null; this.onReset = null; this.fx = null;
    this.router = new Router(env.nav, env.plan, env.terrain, env.collision);
    this.places = new Places(env, this.router);
    if (this.router.yard) this.router.yard.near = (q) => Math.abs(q[0] - this.cam[0]) + Math.abs(q[2] - this.cam[2]) < 200;
    try { const I = this.services.get('interiors'); const L = !I?.placeholder && I?.listDoors?.(); if (Array.isArray(L) && L.length && L[0]?.pos) { this.router.mapDoors(L); this.realDoors = new Map(L.map((d) => [d.id, d])); } } catch (e) { console.warn('[npcs] doors', e); }
    this._pace();
    this.sched = new Scheduler(this);
    this.flight = new Flight(this);
    this.behave = new Behaviour(this);
    this.lighting = new Lighting(this);
    this.staging = new Staging(this);
    this.absHour = this.world.day * 24 + this.world.hour;
    this.rate = 1 / this.secPerHour; // observed in-world hours per sim second
    this.lapse = 0; // 0 normal, 1 brisk, 2 heavy, 3 extreme
    this.pendingJump = true; this.lastSet = -100; this.setStreak = 0; this.extAdv = 0;
    this.doors = new Map();
    this.grid = new Map(); this.near = [];
    this.slowT = 0; this.ctxDay = null; this.season = this.world.seasonName;
    this.wetness = 0; this.raining = false;
    this.sayBudget = 4;
    this.viewAll = !!opts.viewAll; // tests: treat everyone as observed
    // live play spreads time jumps and replanning over several frames; capture and tests stay synchronous
    this.settling = false; this.settleQ = null; this.settleLeft = 0; this.mustSync = null; this.syncCam = null; this.rainQ = null;
    this.thinkSpent = 0; this.thinkMs = Infinity; this._cursor = 0; this._kDt = -1; this._jumpFrame = -1; this._backlog = 0; this._quick = false; this._legs = 0;
    this._readWeather(true);
    this.setPopulation(opts.population ?? 1040, true);
    this._bind();
  }

  // ------------------------------------------------------------------ setup
  _pace() {
    const W = this.world, dl = W.dayLength > 0 ? W.dayLength : this._dl || (W.secondsPerHour > 0 ? W.secondsPerHour * 24 : DEFAULT_DAY_LENGTH);
    // Under heavy time-lapse keep planning with a sane day length.
    this._dl = dl;
    this.secPerHour = clamp(dl, 1200, 86400) / 24;
    this.squeeze = clamp(220 / this.secPerHour, 1, 3.7);
    const k = (this.squeeze - 1) / 2.7; // 0 relaxed .. 1 default compressed
    this.walkSpeed = lerp(1.45, 2.1, k);
    this.hurrySpeed = lerp(2.9, 3.8, k);
    this.boost = this.opts.offscreenBoost ? lerp(1, 3.0, k) : 1;
    // speed assumed when timing departures, and when choosing how far to roam
    this.execSpeed = this.walkSpeed * (this.viewAll ? 1.25 : Math.max(1.1, this.boost * 0.95));
    this.slowSpeed = this.walkSpeed * lerp(1.0, 1.2, k);
    this.planSpeed = this.walkSpeed * (this.viewAll ? 1.3 : lerp(1.1, 2.3, k) * (this.opts.offscreenBoost ? 1 : 0.6));
    this.relaxed = this.secPerHour >= 110;
    if (this.relaxed) {
      // Longer days: the castle is still several hundred metres across, so keep a purposeful stride
      // and a gentler off-screen catch-up that fades out as the day approaches real time.
      const u = clamp(Math.log(this.secPerHour / 110) / Math.log(600 / 110), 0, 1);
      this.walkSpeed = lerp(1.8, 1.5, u);
      this.hurrySpeed = lerp(3.5, 3.1, u);
      const reach = 480 * Math.pow(this.secPerHour / 110, 0.6); // metres covered per in-world hour, unobserved
      this.boost = this.opts.offscreenBoost ? clamp(reach / this.secPerHour / (this.walkSpeed * 0.95), 1, 2.6) : 1;
      this.execSpeed = this.walkSpeed * (this.viewAll ? 1.15 : this.boost > 1 ? Math.max(1.0, this.boost * 0.85) : 1.0);
      this.slowSpeed = this.walkSpeed * 1.12;
      this.planSpeed = this.walkSpeed * (this.viewAll ? 1.15 : Math.max(1.05, this.boost * 0.75));
    }
  }

  setPopulation(n, initial = false) {
    n = clamp(Math.round(+n || 0), 0, MAX_POP);
    if (!initial && n === this.agents.length) return n;
    this.staging?.releaseAll(true);
    this.settling = false; this.settleQ = null; this.settleU = null; this.settleLeft = 0; this.rainQ = null; this._pk = null;
    for (const a of this.agents) { this._drop(a); this.onRemove?.(a); }
    this.router.queue.length = 0;
    this.flight.games.clear();
    this.pop = generatePeople(n);
    this.sched.setup(this.pop);
    this.agents = this.pop.people.map((p, i) => new Agent(p, i));
    this.byId = new Map(this.agents.map((a) => [a.id, a]));
    for (const a of this.agents) this.onAdd?.(a);
    this.ctxDay = null;
    if (!initial) this.repopulate();
    return n;
  }

  _bind() {
    const E = this.events;
    E.on('time:set', () => this._onTimeSet());
    E.on('season:changed', () => { this.seasonDirty = true; });
    E.on('nav:changed', (e) => this._onNav(e));
    E.on('weather:changed', (e) => this.behave.onWeather(e));
    E.on('crowd:react', (e) => this.behave.crowdReact(e || {}));
    E.on('owl:deliver', (e) => this.behave.owlPost(e || {}));
    E.on('sky:meteor', (e) => this.behave.onMeteor(e || {}));
    E.on('weather:lightning', (e) => this.behave.onLightning(e || {}));
    E.on('magic:effect', (e) => this.behave.onMagic(e || {}));
    E.on('bell:ring', (e) => { if (!this._ringing) this.behave.onExternalBell(e || {}); });
    E.on('stairs:moving', (e) => this.behave.onStairsMoving(e || {}));
    E.on('door:changed', (e) => { const d = e && this.doors.get(e.id); if (d && !e.open) d.open = false; });
    E.on('terrain:changed', () => { this.terrainDirty = true; });
    E.on('gameplay:follow', (e) => { const a = e && e.id != null ? this.byId.get(e.id) : null; if (a) this.follow(a, true); else for (const o of this.agents) o.followed = false; });
    E.on('gameplay:inspect', (e) => { const a = e && this.byId.get(e.id); if (a) queueMicrotask(() => this.talk(a)); });
    E.on('squid:appear', (e) => this.behave.onWonder(e || {}, 160));
    E.on('ghost:summoned', (e) => this.behave.onWonder(e || {}, 9));
    E.on('creature:alert', (e) => this.behave.onAlert(e || {}));
    E.on('owl:delivered', (e) => { if (e && e.recipient == null && e.position) this.behave.postNear(e.position); });
  }

  _onTimeSet() {
    const W = this.world, t = W.day * 24 + W.hour;
    const ref = this.pendingJump || this.lastSetT === undefined || this.frame - this.lastSet > 3 ? this.absHour : this.lastSetT;
    const d = t - ref;
    const recent = this.frame - this.lastSet <= 3;
    const sameFrame = this.frame === this.lastSet;
    this.lastSet = this.frame; this.lastSetT = t;
    if (Math.abs(d) < 1e-6) { if (!recent) this.setStreak = 0; return; }
    const fwd = ((d % 24) + 24) % 24;
    // Scripted time-lapses call setTime every frame with small forward steps.
    const consistent = recent && !sameFrame && fwd < 6 && (this.lastFwd === undefined || Math.abs(fwd - this.lastFwd) < Math.max(0.05, this.lastFwd * 0.5));
    this.setStreak = consistent ? this.setStreak + 1 : 0;
    this.lastFwd = fwd;
    const stream = !this.pendingJump && ((recent && !sameFrame && fwd <= 0.3) || (this.setStreak >= 3 && fwd < 6) || (!recent && fwd < 0.02));
    if (stream) { this.extAdv += fwd; this.streaming = true; return; }
    this.streaming = false;
    this.pendingJump = true; this.extAdv = 0;
  }

  /** Make sure a pending time jump has been fully applied (staging right after setTime). */
  flush() { if (this.pendingJump) this.repopulate(); else if (this.settling) this.settleAll(); }
  /** The same for queries, which in live play accept that distant people are still being placed. */
  touch() { if (this.pendingJump) this._jump(); else if (this.settling && !this.canDefer()) this.settleAll(); }

  get hour() { const h = this.absHour - this.day * 24; return h < 0 ? 0 : h; }
  get day() { return Math.floor(this.absHour / 24 + 1e-9); }

  // ------------------------------------------------------------------ frame
  setCamera(pos, fwd) { this.cam[0] = pos[0]; this.cam[1] = pos[1]; this.cam[2] = pos[2]; if (fwd) { this.camF[0] = fwd[0]; this.camF[1] = fwd[1]; this.camF[2] = fwd[2]; } }

  update(dt) {
    const t0 = now();
    this.frame++;
    const W = this.world;
    if (W.dayLength >= 600 && W.dayLength !== this._dl) { const before = this.secPerHour < 110; this._pace(); if (before !== this.secPerHour < 110) { this.sched.week.clear(); this.plansDirty = true; } }

    if (this.nav.version !== this.router.version) this._onNav(null);
    if (this.pendingJump) this._jump();
    else this._advanceClock(dt);
    if (this.seasonDirty) { this.seasonDirty = false; if (W.seasonName !== this.season) { this.season = W.seasonName; this._onSeason(); } }
    if (this.plansDirty) { this.plansDirty = false; this.replanAll(); }
    if (this.settling) { if (!this.canDefer()) this.settleAll(); else if (this._jumpFrame !== this.frame) this._settleStep(dt); }
    if (dt <= 0) { this._tiers(true); return; }

    // large steps (time scale): substep movement modestly
    this.time += dt;
    this.sayBudget = Math.min(6, this.sayBudget + dt * 1.5);
    // in live play decisions and route building share a time allowance per frame
    // (fast-forwarded and filmed frames keep the original, unbounded pacing)
    const bounded = this.opts.live && dt <= 0.25 && !(this.mustSync && this.mustSync());
    const stretch = dt > 0.025 ? Math.min(4, dt * 40) : 1;
    this.router.deadline = bounded ? t0 + 3 * stretch : 0;
    this.router.stretch = stretch;
    this.router.pump(this.lapse >= 2 ? 1.5 : 0.7, this.lapse >= 2 ? 8 : 4);
    // a lasting backlog earns a little more time, so that nobody falls far behind
    this.thinkSpent = 0; this.thinkMs = bounded ? (this.lapse >= 2 ? 2 : 1.0) * stretch * (1 + Math.min(1.5, this._backlog * 0.4)) : Infinity;
    if (this.rainQ) this.behave.rainStep();

    this.slowT -= dt;
    if (this.slowT <= 0) { this.slowT = 0.5; this._slow(0.5); }
    this._tiers(false);
    this._buildGrid();
    this.flight.update(Math.min(dt, 0.25));

    const A = this.agents, n = A.length;
    const thinkEvery = this.lapse >= 2 ? 0.25 : 0.5;
    let moving = 0;
    // coarse agents update in 4 interleaved slices
    const slice = this.frame & 3;
    this.thinkBudget = this.lapse >= 2 ? 24 : 40;
    // rotate the starting point so that a spent allowance does not always fall on the same people
    const start = bounded && n ? this._cursor % n : 0;
    let cut = -1;
    const cold = this.cold, thinkMs = this.thinkMs;
    for (let j = 0; j < n; j++) {
      let i = start + j; if (i >= n) i -= n;
      const a = A[i];
      if (a.pend) continue;
      const tt = (a.thinkT -= dt);
      if (tt <= 0 && this.thinkBudget > 0) {
        if (this.thinkSpent > thinkMs && !a.followed) { if (cut < 0) cut = i; }
        else {
          const el = thinkEvery - tt; a.thinkT = thinkEvery * (0.8 + a.r2 * 0.4) * (a.tier ? 1.6 : 1);
          if (bounded) { const t = now(); this.think(a, el < 5 ? el : 5); this.thinkSpent += now() - t; }
          else this.think(a, el < 5 ? el : 5);
        }
      }
      const mode = a.mode;
      if (a.tier === 0) {
        if (mode === 'move') {
          if (dt >= 0.2 && a.followed) { const m = Math.min(8, Math.ceil(dt / 0.1)); for (let k = 0; k < m; k++) this._step(a, dt / m); } // fast-forward while following
          else this._move(a, dt);
          if (a.mode === 'move') moving++;
        }
        else if (mode === 'act') { if ((a.faceYaw != null && !a.seated) || (cold && !a.indoors)) this.behave.actStep(a, dt); }
        else this._step(a, dt);
      } else if (mode === 'act') { if (a.acc !== 0) a.acc = 0; }
      else {
        a.acc += dt;
        if ((i & 3) === slice || a.acc > 1) { this._step(a, a.acc); a.acc = 0; }
        if (a.mode === 'move') moving++;
      }
    }
    if (cut >= 0) { this._cursor = cut; this._backlog += dt; } else this._backlog = 0;
    this.stats.moving = moving;
    this.behave.update(dt);
    this.staging.update(dt);
    this.router.deadline = 0; this.thinkMs = Infinity;
    this.stats.cpuMs += (now() - t0 - this.stats.cpuMs) * 0.05;
  }

  _advanceClock(dt) {
    const W = this.world;
    const prev = this.absHour;
    let adv;
    const wt = W.day * 24 + W.hour;
    if (this.extAdv > 0 || (this.streaming && this.frame - this.lastSet <= 3)) {
      // follow externally driven time, unwrapped
      let d = (((wt - prev) % 24) + 24) % 24; if (d > 20) d = 0;
      adv = d; this.extAdv = 0; this.lastSetT = wt;
    } else {
      let d = wt - prev;
      if (this.unwrapped) { d = (((wt - prev) % 24) + 24) % 24; if (d > 12) d -= 24; }
      const expect = W.dayLength > 0 ? (dt * 24) / W.dayLength : 0;
      if (Math.abs(d - expect) > 0.25) {
        // discontinuous change without an event
        if (d > 0 && d < 3 && this.frame - (this.lastDisc ?? -100) <= 3) { adv = d; this.lastDisc = this.frame; }
        else { this.lastDisc = this.frame; this._jump(); return; }
      } else adv = Math.max(0, d);
    }
    if (Math.abs(prev + adv - wt) > 1e-3) this.unwrapped = true;
    this.absHour = prev + adv;
    if (dt > 0) {
      const inst = adv / dt;
      this.rate = inst > this.rate * 3 || this.lapse ? lerp(this.rate, inst, 0.25) : lerp(this.rate, inst, 0.1);
      if (this.frame < 3) this.rate = inst;
    }
    // lapse level relative to real seconds
    // hours per simulated second; a faster clock alone speeds walkers and calendar alike
    const perSim = this.rate;
    const nominal = !this.streaming && W.dayLength > 0 ? 24 / W.dayLength : perSim;
    const q = this.streaming || this.frame - (this.lastDisc ?? -100) < 10 ? perSim : nominal;
    let L = q > 1.5 ? 3 : q > 0.12 ? 2 : q > 0.045 ? 1 : 0;
    // a paused time-lapse (dayLength 0) holds its level; it ends when a normal day length returns
    if (!this.streaming && !(W.dayLength > 0) && this.lapse >= 2 && this.lapseByClock) L = this.lapse;
    if (dt > 0 && L !== this.lapse) {
      this.lapseHold = (this.lapseHold || 0) + 1;
      if (this.lapseHold > (this.streaming ? 20 : 3) || L > this.lapse) {
        const was = this.lapse; this.lapse = L; this.lapseHold = 0; this.lapseByClock = !this.streaming && W.dayLength > 0;
        if (was >= 2 && L < 2) { this.streaming = false; this._jump(); this.lapse = L; return; }
      }
    } else if (L === this.lapse) this.lapseHold = 0;
    if (this.streaming && this.frame - this.lastSet > 30) this.streaming = false;
    if (adv > 0) this._bells(prev, this.absHour);
  }

  _bells(a, b) {
    if (this.lapse >= 2 || b - a > 1) { this._postCheck(a, b, true); return; }
    const day = Math.floor(b / 24), wd = ((day % 7) + 7) % 7;
    for (const B of wd >= 5 ? WEEKEND_BELLS : BELLS) {
      const t = day * 24 + B.h;
      if (t > a && t <= b) this.ring(B.kind, B);
    }
    this._postCheck(a, b, false);
  }
  _postCheck(a, b, quiet) {
    const day = Math.floor(b / 24), wd = ((day % 7) + 7) % 7, t = day * 24 + (wd >= 5 ? 9.25 : 8);
    if (t > a && t <= b && !quiet) { this.events.emit('owl:deliver', { room: 'great_hall', count: 60, source: 'npcs' }); }
  }
  ring(kind, B = {}) {
    this._ringing = true; this.stats.bells++;
    try { this.events.emit('bell:ring', { kind, hour: B.h ?? +this.hour.toFixed(2), period: B.period, label: B.label, source: 'npcs' }); } finally { this._ringing = false; }
    if (kind === 'lesson_end') this.behave.onLessonEnd();
  }

  _slow(dt) {
    this._readWeather(false);
    const ch = this.router.refreshConditions();
    if (ch.length) this._revalidate(ch);
    // doors
    for (const [id, d] of this.doors) {
      if (d.open && d.mine && this.time - d.t > d.keep) {
        const dd = d.rec || this.plan.doorById[id];
        if (dd && this.player && Math.hypot(dd.pos[0] - this.player[0], dd.pos[1] - this.player[1], dd.pos[2] - this.player[2]) < 6) { d.t = this.time; continue; }
        d.open = false; d.mine = false; this.events.emit('door:close', { id, source: 'npc' });
      }
    }
    this.lighting.update(dt);
    if (this.terrainDirty) { this.terrainDirty = false; for (const p of this.places.list) if (p.outdoor && !p.room) for (const s of [...p.stands, ...p.seats]) if (!s.fixed) s.y = this.places.groundY(s.x, s.z, p.kind === 'courtyard' ? p.center[1] : undefined); }
    // late-arriving interior seats
    this._seatPoll = (this._seatPoll || 0) + dt;
    if (this._seatPoll > 5) { this._seatPoll = 0; this._pollSeats(); }
  }
  _pollSeats() {
    let k = 0;
    for (const p of this.places.list) {
      if (!p.room || !p.built || p.source !== 'fallback' || p.used === 0 && p.id !== 'great_hall') continue;
      if ((p.polls = (p.polls || 0) + 1) > 6 && p.id !== 'great_hall') continue;
      if (++k > 100) break;
      if (!this.places._call(p.id, 'getSeats')) continue;
      const who = this.agents.filter((a) => a.place === p || a.dest?.place === p);
      for (const a of who) { if (a.spot) { a.spot.owner = null; a.spot = null; } }
      p.used = 0;
      this.places.refresh(p.id);
      this.fx?.furnitureChanged?.();
      for (const a of who) if (a.task) { const t = a.task; a.task = null; t.spot = null; this.assign(a, t, { instant: a.mode === 'act' }); }
    }
  }

  _readWeather(init) {
    const w = this.world.weather, tg = this.world.weatherTarget || w;
    const bad = Math.max(w.rain, w.storm, w.snowfall > 0.7 ? w.snowfall : 0);
    const badT = Math.max(tg.rain || 0, tg.storm || 0, (tg.snowfall || 0) > 0.7 ? tg.snowfall : 0);
    this.rain = w.rain; this.bad = bad; this.badTarget = badT;
    const was = this.raining;
    if (!this.raining && (bad > 0.22 || (badT > 0.5 && bad > 0.08))) this.raining = true;
    else if (this.raining && bad < 0.12 && badT < 0.2) this.raining = false;
    this.heavy = this.raining && Math.max(bad, badT) > 0.6;
    this.wetness = this.raining ? (this.heavy ? 1 : 0.6) : 0;
    if (!init && was !== this.raining) { if (this.settling) this.settleAll(); this.behave.onRain(this.raining); }
    const temp = this.world.temperature ?? 10;
    this.cold = temp < 4 || (this.world.effectiveSnow || 0) > 0.4;
    this.snowy = (this.world.effectiveSnow || 0) > 0.25;
  }

  _onSeason() {
    this.ctxDay = null;
    if (this.lapse >= 3) { /* cosmetic only */ }
    else if (this.lapse >= 1) { this.plansDirty = true; }
    else if (this.time - (this.lastJumpT ?? -100) < 1 || this.world.dayLength === 0 && this.env.isCapture) this._jump();
    else this.replanAll();
    this.lastSeasonFrame = this.frame;
    for (const a of this.agents) this.behave.dress(a);
  }

  // ------------------------------------------------------------------ plans
  dayCtx(day = this.day) {
    if (!this.ctxDay || this.ctxDay.day !== day || this.ctxDay.season !== this.world.seasonName) { this.ctxDay = this.sched.context(day); }
    return this.ctxDay;
  }
  ensurePlan(a, force = false) {
    const day = this.day;
    if (a.plan && a.planDay === day && !force) return a.plan;
    const ctx = this.dayCtx(day);
    a.planKey = this._planKey(); a.planSlow = a.followed;
    const plan = this.sched.planFor(a.p, ctx, a.followed);
    // departure times with look-ahead
    const P = a.p.personality;
    const slack = ((1 - P.diligent) * 0.12 - 0.03) + (hashf(a.p.clique.seed, 3) - 0.5) * 0.08;
    for (let i = 0; i < plan.length; i++) {
      const b = plan[i]; b.day = day;
      if (i === 0) { b.go = 0; b.travel = 0; continue; }
      const q = plan[i - 1];
      const A = ACTS[b.act], QA = ACTS[q.act];
      let tr = q.place === b.place ? 0 : this.travelHours(q.place, b.place, b, q, a.followed);
      b.travel = tr;
      let lead = 0;
      if (tr > 0) {
        if (QA.fixed && A.fixed) lead = 0;                       // nobody walks out of a lesson early
        else if (QA.fixed) lead = 0;
        else if (A.fixed) lead = this.relaxed ? tr * 1.12 + 0.07 : tr * 1.05 + 0.06;
        else if (q.act === 'wake' || q.act === 'sleep') lead = 0;
        else if (b.act === 'sleep' || b.act === 'common') lead = tr * 0.35;
        else lead = tr * (this.relaxed ? 0.7 : 0.6);
        const keep = q.act === 'wake' ? 0.08 : A.fixed && (this.squeeze > 2 || this.relaxed) ? Math.min((q.end - q.start) * 0.4, Math.max(0.15, (QA.dwell * 0.8) / this.secPerHour)) : Math.min((q.end - q.start) * 0.5, Math.max(0.25, (QA.dwell * 1.5) / this.secPerHour));
        lead = clamp(lead - (A.fixed ? slack * 0.5 : slack), 0, Math.max(0, q.end - Math.max(q.start, q.go + (q.travel || 0) * (this.relaxed ? 1 : 0.8)) - keep));
      }
      let delay = b.delay || 0;
      // classes file out over a quarter of a minute or so, friends together
      const tight = this.relaxed && (A.fixed || (i + 1 < plan.length && ACTS[plan[i + 1].act].fixed && b.end - b.start < 1));
      if (QA.fixed && tr > 0) delay += ((hashf(a.p.clique.seed, i) * (tight ? 10 : 13) + a.r1 * 2.5) * (a.p.isStaff ? 0.5 : 1)) / Math.max(this.secPerHour, 60) + (this.secPerHour > 120 && !tight ? hashf(a.p.clique.seed, i) * 0.04 : 0);
      else if (tr > 0 && !tight) delay += (hashf(a.p.clique.seed, i + 50) * 8 + a.r2 * 2) / Math.max(this.secPerHour, 60);
      b.go = Math.max(q.go + 0.01, b.start - lead + delay);
    }
    const old = a.block;
    a.plan = plan; a.planDay = day;
    if (old) {
      // carry on seamlessly across midnight or a replan
      const i = this.desiredIndex(a);
      const nb = plan[i];
      if (a.task && !a.task.temp && old.act === nb.act && (old.place === nb.place || old.route)) { a.bi = i; a.block = nb; a.task.block = nb; }
      else a.bi = -1;
    }
    return plan;
  }
  travelHours(from, to, b, q, slow = false) {
    let d = this.sched.dist(from, to);
    if (d > 5000) d = 600;
    const fly = (b && (ACTS[b.act]?.fly || b.fly)) || (q && (ACTS[q.act]?.fly || q.fly));
    const base = slow ? this.slowSpeed : this.execSpeed;
    const sp = fly && d > 250 ? base + 5 : (b?.excursion || q?.excursion) && !slow ? Math.max(base, Math.min(base * 1.7, 11)) : base;
    return d / sp / this.secPerHour;
  }
  desiredIndex(a, h = this.hour) {
    const P = a.plan, n = P.length - 1; let i = 0;
    // departure times only rise along an untouched plan, so the last answer is a fair place to start
    if (a.diP === P && a.planKey !== null) { i = a.diI; if (i > 0 && !(P[i].go <= h)) i = 0; }
    while (i < n && P[i + 1].go <= h) i++;
    a.diP = P; a.diI = i;
    return i;
  }
  replanAll() { this.ctxDay = null; this._pk = null; for (const a of this.agents) { a.planStale = true; a.planKey = null; } }

  // ------------------------------------------------------------------ decisions
  think(a, el) {
    // needs
    const hrs = el * Math.max(this.rate, 0);
    if (a.asleep) a.fatigue = Math.max(0, a.fatigue - hrs * 0.14); else { a.fatigue = Math.min(1, a.fatigue + hrs * 0.05); a.hunger = Math.min(1, a.hunger + hrs * 0.13); }
    if (a.mode === 'act' && a.task && ACTS[a.task.act]?.meal) a.hunger = Math.max(0, a.hunger - hrs * 0.9 - 0.002);
    a.mood = damp(a.mood, clamp(0.75 - a.hunger * 0.3 - a.fatigue * 0.25 - a.wet * 0.3, 0.1, 1), 0.05, el);
    if (a.indoors || !this.raining || a.shield) a.wet = Math.max(0, a.wet - el * 0.01); else a.wet = Math.min(1, a.wet + el * 0.05 * (this.rain + 0.2));

    if (a.voiceHold) return; // in conversation
    if (a.stage) { this.behave.tick(a, el); return; }
    if (this.lapse >= 3) { this.behave.tickLapse(a, el); return; }
    if (a.planDay !== this.day || a.planStale) { if (this.thinkBudget > 4 || !a.plan || a.followed) { this.thinkBudget -= 2; this.ensurePlan(a, true); a.planStale = false; } else if (a.plan) { this.behave.tick(a, el); return; } }

    const di = this.desiredIndex(a);
    if (a.override) {
      const o = a.override;
      const live = o.untilT ? this.time < o.untilT : this.absHour < o.until;
      if (live && (o.sticky || o.bi === di) && (o.anyDay || o.day === this.day)) { this.behave.tick(a, el); return; }
      a.override = null; a.bi = -1; a.faceYaw = null; a.lookW = 0;
    }
    if (di > a.bi || (di < a.bi && !a.task)) this._transition(a, di); // a.bi > di: set off early, carry on
    else if (a.mode === 'act' && a.task?.sub && !a.task.temp && a.plan[a.bi + 1] && ACTS[a.plan[a.bi + 1].act].fixed && this.lapse < 2 && this.time - a.arrivedAt > 6 && this._dueToLeave(a)) this._transition(a, a.bi + 1);
    else if (a.mode === 'act' && a.task?.block?.stay && !a.task.temp && !a.task.after && !a.task.sub && !a.task.deferred && this.lapse < 2 && this.time - a.arrivedAt > this.behave.mealStay(a)) this.behave.finishMeal(a);
    else if (a.mode === 'move') { this._urgency(a); if (a.task?.deferred && a.room === 'great_hall') this.behave.claimSeat(a, false); }
    this.behave.tick(a, el);
  }

  /** Someone idling away from the planned spot sets off for the next lesson in time. */
  _dueToLeave(a) {
    const n = a.plan[a.bi + 1], here = a.place?.id;
    if (!here || here === n.place) return false;
    if (a.task.leaveAt === undefined) a.task.leaveAt = n.start - this.travelHours(here, n.place, n, null, a.followed) * 1.1 - 0.05;
    return this.hour >= a.task.leaveAt;
  }

  _transition(a, di) {
    const P = a.plan, h = this.hour;
    let b = P[di];
    const cur = a.task;
    // elastic commitment for those running behind
    if (cur && !cur.temp && a.bi >= 0 && di > a.bi && this.lapse < 2 && cur.block) {
      const CA = ACTS[cur.act] || ACTS.chat, late = h - b.start;
      const tol = (CA.fixed ? 0.5 : 0.9) * clamp(this.squeeze / 2, 0.6, 1.6) * (a.followed ? 2.2 : 1);
      if (a.mode === 'act') {
        const stayed = this.time - a.arrivedAt;
        const minD = CA.fixed && ACTS[b.act].fixed ? CA.dwell * 0.6 : CA.dwell;
        const k = a.followed ? (CA.meal && this.secPerHour > 110 ? 2.5 : ACTS[b.act].fixed ? 0.8 : 1.4) : a.seen ? 1 : ACTS[b.act].fixed ? 0.3 : 0.5;
        if (stayed < minD * k && late < tol && !(CA.fixed && !a.seen)) return;
      } else if ((a.mode === 'move' || a.mode === 'hold' || a.mode === 'path') && CA.prio >= 2 && a.route && late < tol) {
        const remain = (a.route.len - a.s) / (this.walkSpeed * a.mult) ;
        if (remain < (a.followed ? 150 : 50) && cur.place !== b.place) return; // nearly there: see it through
      }
    }
    // choose the block to pursue
    let idx = di, skips = null;
    if (this.lapse < 2) {
      for (let guard = 0; guard < 3; guard++) {
        b = P[idx];
        const here = this.hereId(a);
        if (!here || here === b.place || b.act === 'sleep' || idx === P.length - 1 || (b.excursion && (!a.followed || P[idx + 1]?.excursion))) break;
        if (idx === a.bi && cur) return;
        const slow = a.followed || this.viewAll || (a.seen && a.camD < 30);
        const tr = this.travelHours(here, b.place, b, cur?.block, slow);
        const next = P[idx + 1];
        const left = (next ? Math.max(next.go, b.end) : 24) - h - tr;
        const A = ACTS[b.act];
        const need = A.prio >= 3 ? -0.3 : A.prio === 2 ? 0.1 : A.prio === 0 ? 0.1 : 0.25;
        if (left >= Math.min(need, (b.end - b.start) * 0.4) || b.route) break;
        if (A.prio <= 1 && next && h < next.go - 0.3) {
          // not worth the walk: do something similar nearby
          const sub = this.behave.substitute(a, b, here);
          if (sub) { this.stats.substituted++; a.bi = idx; a.block = b; this.thinkBudget--; this.assign(a, sub); return; }
        }
        if (A.prio >= 2 && left > (a.followed ? -1.2 : -0.6) && slow) break;
        if (A.prio >= 2 && a.followed && ACTS[next.act]?.prio < 2 && left > -2) break;
        (skips ||= []).push(b);
        idx++;
      }
      b = P[idx];
    }
    if (idx === a.bi && cur) return;
    if (skips) for (const q of skips) { this.stats.skipped++; if (ACTS[q.act].prio >= 2) a.remember(this, 'missed', `Missed ${q.label}`, 1.5); }
    this.thinkBudget--;
    a.bi = idx; a.block = b;
    this.assign(a, this.behave.taskFor(a, b));
  }

  hereId(a) {
    if (a.mode === 'act' && a.place) return a.place.id;
    if (a.room && this.places.map.has(a.room)) return a.room;
    if (a.room) return a.room;
    return a.place?.id || a.dest?.place?.id || null;
  }

  _urgency(a) {
    const t = a.task; if (!t || !a.route) return;
    const b = t.block;
    let hurry = t.hurry || 0;
    if (b && !t.stroll) {
      const A = ACTS[b.act];
      const remainS = ((a.route.len - a.s) / (this.walkSpeed * a.pace));
      let due = A.fixed ? b.start + 0.05 : b.start + Math.max(0.3, (b.end - b.start) * 0.35);
      const nx = a.followed && !A.fixed && a.plan?.[b.i + 1];
      if (nx && ACTS[nx.act].fixed) due = Math.min(due, nx.start - nx.travel - 0.4);
      const avail = ((due - this.hour + (b.day - this.day) * 24)) * this.secPerHour;
      if (A.prio >= 1 && remainS > 15) {
        const ratio = remainS / Math.max(avail, 1);
        if (this.relaxed && A.fixed && ratio > 1.0) hurry = Math.max(hurry, clamp((ratio - 0.95) * 2.5, 0, 1) * (0.7 + a.p.personality.diligent * 0.4));
        else if (ratio > 1.15) hurry = Math.max(hurry, clamp((ratio - 1.1) * 1.5, 0, 1) * (A.fixed ? 1 : nx && ACTS[nx.act].fixed ? 0.9 : A.prio >= 2 ? 0.45 : 0.3) * (0.5 + a.p.personality.diligent * 0.6));
      }
      if (hurry > 0.75 && A.fixed && !a.p.isStaff && this.hour > b.start && !t.saidLate) { t.saidLate = true; a.remember(this, 'late', `Ran late for ${b.label}`, 1); if (a.seen) this.say(a, 'late'); }
    }
    a.hurry = hurry;
  }

  // ------------------------------------------------------------------ tasks
  /** task: { act, place, block?, label, pref?, temp?, hurry?, route?, stroll?, spot? } */
  assign(a, task, o = {}) {
    if (a.pend) this.settleOne(a);
    const place = typeof task.place === 'string' ? this.places.get(task.place) : task.place;
    if (!place || place.node < 0) { if (!a.task) { a.task = { act: 'idle', place: a.place?.id }; } return false; }
    task.placeId = place.id;
    // already on the way there
    if (a.mode === 'move' && a.task && a.dest?.place === place && !a.dest.final && !o.instant && !task.pos && !task.spot && !task.onArrive && !a.task.onArrive && !task.route && !a.task.route && a.task.act !== task.act && (a.task.act === 'break' || a.task.sub) && a.spot && (a.spot.seated || !place.room) && !ACTS[task.act]?.fly && task.act !== 'flying' && task.act !== 'teach') {
      a.task = task; a.goal = this.behave.goalText(a, task, place, true); this._urgency(a); return true;
    }
    // already there doing something compatible
    if (a.mode === 'act' && a.place === place && a.spot && !task.spot && !o.instant && this.behave.canStay(a, task)) {
      a.task = task; a.arrivedAt = this.time; a.goal = this.behave.goalText(a, task, place, false); this.behave.begin(a, false); return true;
    }
    if (a.fl && !o.instant) {
      // finish flying first
      a.pendingTask = task; a.task = task;
      if (a.fl.phase !== 'land' || a.fl.mode !== 'commute') this.flight.land(a, () => { const t = a.pendingTask; a.pendingTask = null; a.mode = 'act'; if (t) { a.task = null; this._go(a, t, this.places.get(t.placeId), {}); } });
      else { const prev = a.fl.cb; a.fl.cb = () => { const t = a.pendingTask; a.pendingTask = null; a.mode = 'act'; a.task = null; if (t) this._go(a, t, this.places.get(t.placeId), {}); else prev?.(); }; }
      return true;
    }
    return this._go(a, task, place, o);
  }

  _go(a, task, place, o) {
    const wasHidden = a.hidden;
    this._releaseSpot(a);
    a.hero = null; a.plate = null;
    a.react = null; a.hold = null; a.reqId++; a.faceYaw = null; a.glanceOn = false; a.forceFrom = null; a.carry = null; a.lookW = 0;
    if (a.fl) this.flight.dismount(a);
    a.task = task;
    let spot = null;
    if (!o.instant && this.lapse < 2 && this.behave.deferSeat(a, task, place)) { task.deferred = true; task.pos = this.behave.hallLobby(a); }
    else { if (task.deferred) { task.deferred = false; task.pos = null; } spot = this.behave.chooseSpot(a, task, place); }
    if (!spot && !task.pos && !o.instant && this.lapse < 2 && this.behave.canQueue(a, task, place)) { task.queued = this.time; task.deferred = true; task.pos = this.behave.hallLobby(a); }
    if (!spot && !task.pos && !task.spilled && !task.noSpill && place.room) {
      const alt = this.behave.overflowTask(a, task, place);
      if (alt) { const ap = this.places.get(alt.place); if (ap && ap.node >= 0) { alt.placeId = ap.id; a.hidden = wasHidden; return this._go(a, alt, ap, o); } }
    }
    let pos;
    if (spot) pos = [spot.x, spot.y, spot.z];
    else if (task.pos) pos = task.pos;
    else pos = this.places.loose(place, this.rand(), this.rand());
    a.spot = spot;
    a.dest = { place, pos, spot };
    a.goal = this.behave.goalText(a, task, place, true);
    if (o.instant || (this.lapse >= 2 && !o.walk && !task.staged && !(a.seen && Math.hypot(pos[0] - a.x, pos[2] - a.z) < (a.camD < 40 ? 80 : 30)))) {
      if (!o.instant) this.stats.lapseJumps = (this.stats.lapseJumps || 0) + 1;
      this.place_(a, pos); return true;
    }
    if (wasHidden) { a.hidden = false; a.snap++; }
    this.behave.prepareTravel(a, task, place);
    // stand up
    const delay = (a.seated || a.anim === 'sleep' ? 0.5 + a.r1 * 0.8 : 0) + (task.delay || 0);
    a.seated = false; a.asleep = false; a.lookW = 0; a.tableHeight = 0;
    if (a.anim === 'sleep' || a.anim === 'fly') a.anim = 'idle';
    this.travel(a, place, pos, { delay, lead: o.lead });
    return true;
  }

  _releaseSpot(a) { if (a.spot) { if (a.spot.owner === a) this.places.release(a.spot); a.spot = null; } }
  _drop(a) { a.hero = null; a.plate = null; this._releaseSpot(a); if (a.fl) this.flight.dismount(a); a.route = null; a.reqId++; a.hold = null; a.react = null; }

  /** Teleport to destination and begin the activity. */
  place_(a, pos) {
    a.route = null; a.hold = null; a.reqId++;
    a.x = pos[0]; a.y = pos[1]; a.z = pos[2]; a.vx = a.vy = a.vz = a.speed = a.v = 0; a.slope = 0; a.snap++;
    this._arrive(a, true);
  }

  _arrive(a, instant) {
    const d = a.dest; if (!d) return;
    a.route = null; a.mode = 'act'; a.place = d.place; a.speed = a.v = a.vx = a.vy = a.vz = 0; a.slope = 0; a.hurry = 0; a.mult = 1;
    a.arrivedAt = this.time; a.actT = 0;
    this._setRoom(a, d.place.room);
    a.node = d.place.node;
    if (d.spot) { a.yaw = d.spot.yaw; }
    a.goal = this.behave.goalText(a, a.task, d.place, false);
    a.noPathN = 0;
    if (a.task.deferred && this.behave.claimSeat(a, instant)) return;
    if (a.task.onArrive) { const f = a.task.onArrive; a.task.onArrive = null; if (f(a) === false) return; }
    this.behave.begin(a, instant);
  }

  _setRoom(a, r) {
    const id = r ? (r.virtual && r.parent ? r.parent : r.id) : null;
    if (id === a.room && a._roomSet) return;
    a._roomSet = true; a.room = id; a.roomRec = r || null;
    a.indoors = !!r && !r.outdoor;
    a.lightGroup = r ? r.lightGroup : null;
  }
  setState(a, s) {
    if (a.state === s) return;
    a.state = s;
    if ((a.tier === 0 || a.followed || this.opts.allEvents) && this.lapse < 2) this.events.emit('npc:state', { id: a.id, state: s, room: a.room });
  }

  say(a, kind, force = false, text) {
    if (!this.opts.chatter && !force) return false;
    if (!force) {
      if (this.lapse >= 2 || a.hidden) return false;
      if (!a.followed && !this.opts.allEvents && (a.camD > 30 || this.sayBudget < 1)) return false;
      if (this.time - a.sayT < 6) return false;
      this.sayBudget--;
    }
    a.sayT = this.time; this.stats.says++;
    const L = text ? (Array.isArray(text) ? text : [String(text), '']) : this.behave.line(a, kind);
    const lang = this.opts.lang || 'both';
    const t = !L[1] || lang === 'en' ? L[0] : lang === 'zh' ? L[1] : `${L[1]} ${L[0]}`;
    a.lastSaid = t;
    a.lastSay = { id: a.id, text: t, en: L[0], zh: L[1], position: [a.x, a.y + a.p.appearance.height + 0.2, a.z], kind, name: a.p.name };
    if (text) a.lastSay.custom = true;
    this.events.emit('npc:say', { ...a.lastSay });
    return true;
  }

  // ------------------------------------------------------------------ travel
  startNode(a) {
    const R = this.router;
    if (a.forceFrom != null) { const f = a.forceFrom; a.forceFrom = null; return f; }
    if (a.route && a.route.edges.length) {
      const r = a.route, e = r.ei[a.seg];
      if (e >= r.edges.length) return r.dest;
      if (e < 0) return r.from;
      // on an edge: continue from whichever end keeps us legal
      const t = r.type[a.seg];
      const to = r.seq[e], from = e === 0 ? r.from : r.seq[e - 1];
      if (t === SEG.WALK || t === SEG.OUT) {
        const A = R.nodes[from], B = R.nodes[to];
        const here = r.rooms[a.seg];
        if (here && A.room === here && B.room !== here) return from;
        if (here && B.room === here) return to;
        return Math.hypot(A.x - a.x, A.z - a.z) < Math.hypot(B.x - a.x, B.z - a.z) ? from : to;
      }
      return to;
    }
    if (a.roomRec) { const n = R.nearestInRoom(a.roomRec.id, a.x, a.z); if (n) return n.i; }
    if (a.place && !a.place.room && Math.hypot(a.place.center[0] - a.x, a.place.center[2] - a.z) < a.place.radius * 1.5 + 10) return a.place.node;
    const n = R.nearest(a.x, a.y, a.z); return n ? n.i : a.node;
  }

  travel(a, place, pos, o = {}) {
    const R = this.router;
    // carry over: if mid-stair, finish the flight before turning off
    const forced = a.forceFrom != null;
    let lead = null, from = this.startNode(a), start = [a.x, a.y, a.z];
    let startRoom = a.roomRec;
    if (a.carry) { if (forced) { lead = a.carry; startRoom = R.nodes[from].room; } a.carry = null; }
    if (a.route && !forced) {
      const r = a.route, t = r.type[a.seg];
      if (t !== SEG.WALK && t !== SEG.OUT && r.ei[a.seg] >= 0 && r.ei[a.seg] < r.edges.length) {
        lead = []; const e = r.ei[a.seg]; let i = a.seg;
        while (i < r.n && r.ei[i] === e && r.type[i] !== SEG.WALK && r.type[i] !== SEG.OUT) { lead.push({ p: [r.xyz[i * 3 + 3], r.xyz[i * 3 + 4], r.xyz[i * 3 + 5]], t: r.type[i], w: r.hw[i], r: r.rooms[i] }); i++; }
        from = r.seq[e]; startRoom = i < r.n ? r.rooms[i] : R.nodes[from].room;
      }
    }
    const task = a.task;
    // same open space: walk straight there
    const endRoom = place.room || null;
    const direct = !lead && !forced && !task.viaGraph && !(this.places.accessAt(pos) || this.places.accessAt(start)) && ((startRoom && endRoom && startRoom === endRoom && !startRoom.virtual && startRoom.id !== 'stair_well') || (!startRoom && !endRoom && Math.hypot(pos[0] - a.x, pos[2] - a.z) < 160 && (a.place === place || Math.hypot(pos[0] - a.x, pos[2] - a.z) < 40)));
    a.mode = 'path'; a.waitSince = this.time; a.delay = o.delay || 0;
    this.setState(a, task.act === 'sneak' ? 'sneaking' : task.act === 'patrol' ? 'patrolling' : task.run ? 'running' : task.stroll ? 'strolling' : 'walking');
    if (direct) {
      const inYard = !startRoom && R.yard && (R.yard.at(start) || R.yard.at(pos));
      const yr = inYard && Math.abs(start[0] - this.cam[0]) + Math.abs(start[2] - this.cam[2]) < 220 ? R.yard.route(start, pos) : null;
      const mid = yr || (startRoom?.id === 'great_hall' ? this.places.hallRoute(start, pos) : !startRoom ? this._drape(start, pos) : (a.tier === 0 || a.camD < 60) && !o.sync ? R.space.route(startRoom, start, pos) : []);
      const t = startRoom && !startRoom.outdoor ? SEG.WALK : SEG.OUT;
      const Q = [{ p: start, t, w: 0, r: startRoom, e: -1 }, ...mid.map((p) => ({ p, t, w: yr ? 0.3 : 0.6, r: startRoom, e: -1 })), { p: pos, t, w: yr ? 0.3 : inYard ? 0.6 : startRoom ? 0.5 : 1.5, r: startRoom, e: -1 }];
      this._setRoute(a, makeRoute(Q, [], from, [], null, R));
      return;
    }
    // broom commute
    if (!o.noFly && this.behave.maybeFly(a, task, place, pos, startRoom)) return;

    const profile = task.secret ? PROFILE.SECRET : a.profile;
    let destNode = place.node;
    if (endRoom && endRoom.id !== 'great_hall') { const n = R.nearestInRoom(endRoom.id, pos[0], pos[2]); if (n) destNode = n.i; }
    const variant = this.lapse >= 2 || o.sync || task.via != null || task.run ? 0 : a.variant;
    const id = ++a.reqId;
    const go = (tree) => {
      if (a.reqId !== id) return;
      if (task.via != null && !o.noVia) tree = R.through(from, task.via, tree, profile) || tree;
      const fine = !o.coarse && (a.tier === 0 || a.followed || a.camD < 80 || Math.hypot(pos[0] - this.cam[0], pos[1] - this.cam[1], pos[2] - this.cam[2]) < 50);
      let route = this.buildRoute(tree, from, start, pos, startRoom, endRoom, lead, fine);
      if (!route && profile !== PROFILE.SECRET && !o.noFallback) {
        // try harder: staff passages / secrets are a last resort only for those who know them
        if (a.p.isStaff || a.p.year >= 5) route = this.buildRoute(R.tree(destNode, PROFILE.SECRET, 0), from, start, pos, startRoom, endRoom, lead);
      }
      if (!route) { this.behave.noRoute(a, destNode); return; }
      if (fine && !route.unmeasured && !this._legs) this._refine(route, 0, route.n);
      this._setRoute(a, route);
      o.then?.(route);
    };
    a.destNode = destNode;
    if (o.sync) go(R.tree(destNode, profile, variant));
    else { if (!R.hasTree(destNode, profile, variant)) { if (a.route || a.anim !== 'shield') a.anim = task.flee ? 'cower' : 'idle'; a.speed = a.v = 0; } R.request(destNode, profile, variant, go, a.tier === 0 ? 1 : 0); }
  }

  _drape(s, e) {
    const l = Math.hypot(e[0] - s[0], e[2] - s[2]), n = Math.floor(l / 8), out = [];
    for (let i = 1; i < n; i++) { const x = lerp(s[0], e[0], i / n), z = lerp(s[2], e[2], i / n); out.push([x, this.terrain.heightFast(x, z), z]); }
    return out;
  }

  buildRoute(tree, from, start, end, startRoom, endRoom, carry, fine = false) {
    const A = !startRoom && !carry ? this.places.accessAt(start) : null, B = !endRoom ? this.places.accessAt(end) : null;
    if (!A && !B) return this._buildRoute(tree, from, start, end, startRoom, endRoom, carry, fine);
    // spots reached by a fixed approach (stand stairs, glasshouse aisles)
    const pre = A ? A.via.slice().reverse() : [], post = B ? B.via.slice() : [];
    const same = A && B && A.via[0] === B.via[0];
    if (same) while (pre.length > 1 && post.length > 1 && pre[pre.length - 1] === post[0] && pre[pre.length - 2] === post[1]) { pre.pop(); post.shift(); }
    if (same && pre[pre.length - 1] === post[0]) post.shift();
    const s0 = pre.length ? pre[pre.length - 1] : start, e0 = post.length ? post[0] : end;
    const ref = A || B, high = (p) => Math.abs(p[1] - this.terrain.heightFast(p[0], p[2])) > 1;
    const kind = (p, q) => (ref.place.glass ? (p[1] === ref.y && q[1] === ref.y ? SEG.BRIDGE : SEG.OUT) : Math.abs(q[1] - p[1]) > 0.4 && (high(p) || high(q)) ? SEG.STAIR : high(p) || high(q) ? SEG.BRIDGE : SEG.OUT);
    const Q = [{ p: start, t: 0, w: 0, r: null, e: -1 }];
    const add = (p, e) => { const l = Q[Q.length - 1].p, t = kind(l, p); Q.push({ p, t, w: t === SEG.OUT ? 0.6 : 0.15, r: null, e }); };
    for (const p of pre) add(p, -1);
    if (same) { for (const p of post) add(p, 0); add(end, 0); return makeRoute(Q, [], from, [], null, this.router); }
    const mid = this._buildRoute(tree, from, s0, e0, startRoom, endRoom, carry, fine);
    if (!mid) return null;
    const M = explode(mid);
    for (let i = 1; i < M.length; i++) Q.push(M[i]);
    for (let i = 1; i < post.length; i++) add(post[i], mid.edges.length);
    if (B) add(end, mid.edges.length);
    const out = makeRoute(Q, mid.edges, from, mid.seq, tree, this.router); out.unmeasured = mid.unmeasured; out.drape = true;
    return out;
  }

  _buildRoute(tree, from, start, end, startRoom, endRoom, carry, fine = false) {
    const R = this.router, H = this.places.hall;
    let lead = null, tail = null;
    const s0 = carry && carry.length ? carry[carry.length - 1].p : start;
    if (H && (startRoom === H.room || endRoom === H.room)) {
      const edges = R.edgePath(tree, from);
      if (!edges) return null;
      if (!edges.length || (startRoom === H.room && endRoom === H.room)) {
        const Q = [{ p: start, t: 0, w: 0, r: H.room, e: -1 }, ...this.places.hallRoute(start, end).map((p) => ({ p, t: 0, w: 0.6, r: H.room, e: -1 })), { p: end, t: 0, w: 0.3, r: H.room, e: -1 }];
        return makeRoute(Q, [], from, [], tree, R);
      }
      // splice local aisle paths directly onto the doorway used
      let u = from; const seq = edges.map((e) => (u = e.a === u ? e.b : e.a));
      let k0 = 0, k1 = edges.length;
      const inHall = (i) => R.nodes[i].room === H.room;
      if (startRoom === H.room) while (k0 < k1 - 1 && inHall(seq[k0])) k0++;
      if (endRoom === H.room) while (k1 - 1 > k0 && inHall(k1 >= 2 ? seq[k1 - 2] : from)) k1--;
      const f2 = k0 ? seq[k0 - 1] : from;
      const sub = edges.slice(k0, k1), sq = seq.slice(k0, k1);
      const route = this._assemble(sub, f2, sq, tree, s0, end, startRoom, endRoom, fine);
      return carry && carry.length ? this._prepend(route, start, carry) : route;
    }
    const route = R.build(tree, from, s0, end, { startRoom, endRoom, lead, tail, fine, legs: this._legs });
    if (route && !endRoom) this._fixOutdoor(route);
    return route && carry && carry.length ? this._prepend(route, start, carry) : route;
  }

  _assemble(edges, from, seq, tree, start, end, startRoom, endRoom, fine) {
    const R = this.router, H = this.places.hall;
    // Build through a shim tree restricted to this edge list.
    const shim = { dest: seq[seq.length - 1], profile: tree.profile, variant: tree.variant, gen: tree.gen, dist: { [from]: 0 }, next: {} };
    let u = from; edges.forEach((e, i) => { shim.next[u] = e.i; u = seq[i]; });
    const Q = [];
    let s = start, e2 = end, pre = null, post = null;
    const first = edges[0], last = edges[edges.length - 1];
    const doorSide = (e) => { const g = e.geo; // index of the point just inside the hall
      const idx = []; for (let i = 1; i < g.length; i++) if (g[i].t === SEG.DOOR) idx.push(i);
      if (!idx.length) return null;
      const hallAtA = R.nodes[e.a].room === H.room;
      return hallAtA ? idx[0] - 1 : idx[idx.length - 1]; };
    if (startRoom === H.room && first.door) { const i = doorSide(first, true); if (i !== null) { s = first.geo[i].p; pre = this.places.hallRoute(start, s); } }
    if (endRoom === H.room && last.door) { const i = doorSide(last, false); if (i !== null) { e2 = last.geo[i].p; post = this.places.hallRoute(e2, end); } }
    const r = R.build(shim, from, s, e2, { startRoom, endRoom, fine, legs: this._legs });
    if (!r) return null;
    // explode, trim the in-hall legs, re-wrap
    const pts = explode(r);
    let i0 = 0, i1 = pts.length - 1;
    if (pre) { while (i0 < i1 - 1 && pts[i0 + 1].r === H.room && pts[i0 + 1].t === SEG.WALK) i0++; }
    if (post) { while (i1 > i0 + 1 && pts[i1].r === H.room && pts[i1].t === SEG.WALK) i1--; }
    if (pre) { Q.push({ p: start, t: 0, w: 0, r: H.room, e: -1 }); for (const p of pre) Q.push({ p, t: 0, w: 0.7, r: H.room, e: -1 }); Q.push({ p: pts[i0].p, t: 0, w: 0.7, r: H.room, e: -1 }); }
    else Q.push(pts[0]);
    for (let i = i0 + 1; i <= i1; i++) Q.push(pts[i]);
    if (post) { for (const p of post) Q.push({ p, t: 0, w: 0.7, r: H.room, e: edges.length }); Q.push({ p: end, t: 0, w: 0.2, r: H.room, e: edges.length }); }
    const out = makeRoute(Q, edges, from, seq, shim, R);
    if (!endRoom) this._fixOutdoor(out);
    return out;
  }

  _prepend(r, start, carry) {
    const pts = explode(r);
    const Q = [{ p: start, t: carry[0].t, w: 0, r: carry[0].r, e: -1 }, ...carry.map((c) => ({ ...c, e: -1 })), ...pts.slice(1)];
    const out = makeRoute(Q, r.edges, r.from, r.seq, { dest: r.dest, profile: r.profile, variant: r.variant, gen: r.gen }, this.router);
    return out;
  }

  /** Drape long straight outdoor legs (from corner cutting) over the terrain. */
  _fixOutdoor(r) { r.drape = true; }

  _setRoute(a, r) {
    a.route = r; a.s = 0; a.seg = 0; a.gy = undefined; a.gT = 0; a.spT = 0; a.avoid = 0; a.avPush = 0; a.avSlow = 1; a.lat = 0; a.mode = 'move'; a.doorDone = -1; a.hold = null; a.stopAt = Infinity; a.blocked = -1;
    a.routeT = this.time;
    if (a.delay > 0 && a.tier === 0) { if (!a.task?.flee || a.anim === 'walk' || a.anim === 'run') a.anim = a.task?.flee ? 'cower' : 'idle'; } else a.delay = 0;
    this._urgency(a);
  }

  // ------------------------------------------------------------------ per-step
  _tiers(force) {
    if (!force && (this.frame & 7) !== 1 && !this.tierDirty) return;
    this.tierDirty = false;
    const cx = this.cam[0], cy = this.cam[1], cz = this.cam[2], fx = this.camF[0], fy = this.camF[1], fz = this.camF[2];
    const R = this.opts.nearRadius, R2 = R * R;
    const near = this.near; near.length = 0;
    const camRoom = this.world.interiorRoom;
    const A = this.agents;
    for (let n = 0; n < A.length; n++) {
      const a = A[n];
      if (a.pend) continue;
      const dx = a.x - cx, dy = a.y - cy, dz = a.z - cz, d2 = dx * dx + dy * dy + dz * dz;
      a.camD = Math.sqrt(d2);
      const facing = (dx * fx + dy * fy + dz * fz) / (a.camD || 1);
      let vis = a.camD < 12 || facing > 0.35;
      if (vis && a.indoors) vis = camRoom ? (a.room === camRoom || a.camD < 30) && Math.abs(dy) < 8 || a.room === camRoom : a.camD < 25;
      else if (vis && camRoom && a.camD > 40) vis = false;
      a.seen = this.viewAll || a.followed || (!a.hidden && vis && a.camD < (a.indoors ? 90 : 220));
      const lim = a.indoors ? R2 : R2 * 2.2;
      if ((d2 < lim && !a.hidden && (!a.indoors || Math.abs(dy) < 14 || a.room === camRoom)) || a.followed) near.push(a); else if (a.tier === 0) { a.tier = 1; a.acc = 0; }
    }
    if (near.length > this.opts.maxNear) { near.sort((p, q) => p.camD - q.camD); for (let i = this.opts.maxNear; i < near.length; i++) { near[i].tier = 1; } near.length = this.opts.maxNear; }
    const S = this.router.space;
    const live = S.live;
    for (const a of near) {
      if (a.tier === 1) { if (a.acc > 0) { this._step(a, a.acc); a.acc = 0; } a.tier = 0; }
      const r = a.route;
      if (live && r && !r.refined && (force || r.refAt === undefined || a.seg - r.refAt >= 6 || (r.refWait && !S.busy))) { r.refAt = a.seg; r.refWait = this._refine(r, a.seg); }
    }
    this.stats.near = near.length;
  }

  /** Narrow the lanes of a coarsely planned route once it comes into view. */
  _refine(r, from, span = 16) {
    const R = this.router, S = R.space; if (r.refined || !S.live) return;
    const X = r.xyz;
    let pending = false;
    const end = Math.min(r.n, from + span);
    for (let i = from; i < end; i++) {
      if (r.ok[i]) continue;
      const ty = r.type[i];
      if (r.hw[i] <= 0.3 || ty === SEG.OUT || ty === SEG.TUNNEL || ty === SEG.LIFT) { r.ok[i] = 1; continue; }
      const e = r.edges[r.ei[i]];
      if (e && !e.measured) { if (S.busy) { pending = true; continue; } R.measure(e); }
      let w = r.hw[i], l = r.lo[i];
      if (ty === SEG.WALK) {
        if (S.solid(r.rooms[i])) {
          // reuse the edge's own measurement when this segment is one of its legs
          let hit = false;
          if (e) for (let j = 1; j < e.geo.length; j++) {
            const g = e.geo[j], p = g.p, q = e.geo[j - 1].p;
            if (near2(p, X, i + 1) && near2(q, X, i)) { w = g.wr ?? g.w; l = g.wl ?? g.w; hit = true; break; }
            if (near2(p, X, i) && near2(q, X, i + 1)) { w = g.wl ?? g.w; l = g.wr ?? g.w; hit = true; break; }
          }
          if (!hit) {
            _p[0] = X[i * 3]; _p[1] = X[i * 3 + 1]; _p[2] = X[i * 3 + 2]; _q[0] = X[i * 3 + 3]; _q[1] = X[i * 3 + 4]; _q[2] = X[i * 3 + 5];
            const v = S.halfWidthCached(_p, _q, r.hw[i]);
            if (v < 0) { pending = true; continue; }
            w = l = v;
          }
        }
      } else if (e && (ty === SEG.DOOR || ty === SEG.STAIR)) { for (let j = 1; j < e.geo.length; j++) if (e.geo[j].t === ty && e.geo[j].l > 3) w = Math.min(w, e.geo[j].w); l = w; }
      r.hw[i] = Math.min(r.hw[i], w); r.lo[i] = Math.min(r.lo[i], l); r.ok[i] = 1;
      const m = Math.max(r.hw[i], r.lo[i]);
      r.jw[i] = Math.min(r.jw[i], m); r.jw[i + 1] = Math.min(r.jw[i + 1], m);
    }
    if (!pending && end >= r.n) r.refined = true;
    return pending;
  }

  _buildGrid() {
    const n = this.agents.length;
    const G = this.gridH || (this.gridH = new Int32Array(4096));
    if (!this.gridN || this.gridN.length < n) { this.gridN = new Int32Array(n + 64); this.gridP = new Float64Array((n + 64) * 4); }
    const N = this.gridN, P = this.gridP, L = this.near;
    G.fill(-1);
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      if (a.hidden || a.fl || a.seated) continue;
      const x = a.x, z = a.z, o = a.index;
      const k = cellKey(Math.floor(x * 0.5), Math.floor(z * 0.5));
      N[o] = G[k]; G[k] = o;
      P[o * 4] = x; P[o * 4 + 1] = a.y; P[o * 4 + 2] = z;
    }
  }

  _step(a, dt) {
    if (dt <= 0) return;
    switch (a.mode) {
      case 'move': this._move(a, dt); break;
      case 'fly': if (a.fl) { if (dt > 0.3) { const n = Math.min(8, Math.ceil(dt / 0.3)); for (let i = 0; i < n && a.fl; i++) this.flight.step(a, dt / n); } else this.flight.step(a, dt); } break;
      case 'hold': this.behave.holdStep(a, dt); break;
      case 'act': if (a.tier === 0) this.behave.actStep(a, dt); break;
      case 'path': a.speed = 0; a.vx = a.vz = 0; if (this.time - a.waitSince > 0.3 && a.anim !== 'idle' && a.anim !== 'cower' && a.anim !== 'shield' && a.anim !== 'lookup') a.anim = 'idle'; break;
    }
  }

  /** Smoothing factors shared by everyone stepping with the same dt. */
  _rates(dt) {
    const e = (l) => 1 - Math.exp(-l * dt);
    this._kDt = dt;
    this._k = { a: e(3.5), b: e(6), c: e(8), d: e(10), e: e(18), r: Math.exp(-dt * 0.6) };
    return this._k;
  }

  speedFor(a) {
    const t = a.task, r = a.route, ty = r.type[a.seg];
    let v;
    if (t?.speed) v = t.speed * a.pace;
    else if (t?.stroll) v = 1.25 * a.pace;
    else if (a.gait === 'sneak') v = 1.3 * a.pace * (this.squeeze > 2 ? 1.3 : 1);
    else {
      v = this.walkSpeed * a.pace;
      const len = r.len;
      if (len < 25) v = Math.min(v, 1.4 * a.pace);
      // someone being followed keeps up a purposeful stride on long hauls
      const hu = a.followed && this.squeeze > 2 && len > 120 ? Math.max(a.hurry, a.p.isStaff ? 0.8 : 0.3) : a.followed && this.relaxed && this.secPerHour < 400 && len > 150 ? Math.max(a.hurry, a.p.isStaff ? 0.6 : 0.22) : a.hurry;
      if (hu > 0) v = lerp(v, (a.p.isStaff ? (a.followed ? 2.6 : 2.3) : this.hurrySpeed) * a.pace, hu * (a.r3 < 0.25 && !t?.run && !a.followed ? 0.45 : 1));
    }
    if (t?.run) v = Math.max(v, 3.6 + a.r2 * 1.0);
    v *= SEG_PACE[ty] * this.opts.pace;
    if (ty === SEG.SPIRAL && this.relaxed && this.secPerHour < 500) { const e = r.edges[r.ei[a.seg]]; if (e && e.longClimb) v *= 1.5; }
    else if (ty === SEG.SPIRAL && this.squeeze > 1.5) { const e = r.edges[r.ei[a.seg]]; v *= 1 + (this.squeeze - 1.5) * (e && e.longClimb ? 0.9 : 0.4); } // long tower climbs are taken briskly
    if (ty === SEG.STAIR && v > 2.6) v = 2.6 + (v - 2.6) * 0.4;
    if (ty === SEG.SPIRAL && a.seen && v > 5) v = 5 * this.opts.pace;
    // off-screen catch-up
    let m = 1;
    if (!a.seen && this.boost > 1 && !t?.stroll && !t?.noBoost) {
      m = t?.act === 'patrol' || t?.act === 'sneak' || t?.act === 'rounds' ? Math.min(this.boost, 1.8) : this.boost * (0.85 + a.hurry * 0.15) * (0.92 + hashf(a.p.clique.seed, 12) * 0.16);
      // ease in and out of the catch-up so that nobody surges just out of frame
      if (a.camD < 70 && a.tier === 0) m = lerp(1, m, clamp((a.camD - 15) / 55, 0.25, 1));
    }
    else if (a.seen && !a.indoors && a.camD > 90 && !a.followed && !this.viewAll) m = lerp(1, Math.min(this.boost, 1.8), clamp((a.camD - 90) / 120, 0, 1));

    if (this.lapse === 1) m *= clamp(this.rate * this.secPerHour, 1, 4);
    else if (this.lapse >= 2) m *= 6;
    if (!a.seen && this.boost > 1.2 && (t?.trek || t?.block?.excursion) && !t?.stroll) m = Math.max(m, 11 / Math.max(v, 0.5));
    else if (m > 1 && this.lapse === 0 && v * m > 9) m = Math.max(1, 9 / v);
    a.mult = m; a.gaitV = v;
    return v * m;
  }

  _move(a, dt) {
    const r = a.route;
    if (!r) { a.mode = 'act'; return; }
    if (a.delay > 0) { a.delay -= dt; a.speed = 0; return; }
    let i = a.seg;
    const ty = r.type[i];
    a.spT -= dt;
    if (a.spT <= 0 || a.spSeg !== ty) { a.spT = 0.25 + a.r1 * 0.2; a.spSeg = ty; a.spV = this.speedFor(a); }
    let target = a.spV;
    const near = a.tier === 0 && dt < 0.2;
    const s0 = a.s, C = r.cum;
    const ja = r.jw[i] + (s0 - C[i]) * 0.45, jb = r.jw[i + 1] + (C[i + 1] - s0) * 0.45, jm = ja < jb ? ja : jb;
    let hw = r.hw[i], lo = r.lo[i];
    let w = hw < jm ? hw : jm, wl = lo < jm ? lo : jm;
    if (near && !r.refined && !r.ok[i] && ty !== SEG.OUT && this.router.space.live) {
      if (((this.frame + a.index) & 3) === 0) { this._refine(r, i, 4); hw = r.hw[i]; lo = r.lo[i]; w = widthAt(r, s0, i); wl = widthLeft(r, s0, i); }
      if (!r.ok[i]) { if (w > 0.5) w = 0.5; if (wl > 0.5) wl = 0.5; }
    }
    let wantLat = hw > 0.05 ? a.lane * (hw < 3 ? hw : 3) : 0;
    if (ty === SEG.OUT && hw >= 1.5) wantLat = (a.lane - 0.35) * 1.6 * hw * 0.8;
    else if (lo > hw + 0.3 || hw > lo + 0.3) wantLat = -lo + (hw + lo) * (0.35 + a.lane * 0.65); // lopsided gallery
    const task = a.task;
    if (task && (task.abreast || task.cross)) wantLat = 0; // companions walk on their own parallel lines
    wantLat = wantLat < -wl ? -wl : wantLat > w ? w : wantLat;

    if (near) {
      const K = dt === this._kDt ? this._k : this._rates(dt);
      // ---- local avoidance in path space
      const fx = r.dir[i * 2], fz = r.dir[i * 2 + 1], rx = -fz, rz = fx;
      const ax = a.x, ay = a.y, az = a.z;
      let push = 0, slow = 1;
      const ph = this.frame + a.index, cd = a.camD;
      if ((ph & 1) === 0 ? (cd < 35 || (ph & 3) === 0 || !this.opts.live) : cd < 15) {
        const gx = Math.floor(ax * 0.5), gz = Math.floor(az * 0.5), G = this.gridH, N = this.gridN, P = this.gridP, AG = this.agents, me = a.index;
        for (let ox = -1; ox <= 1; ox++) {
          const hx = Math.imul(gx + ox, 73856093);
          for (let oz = -1; oz <= 1; oz++) {
            for (let oi = G[(hx ^ Math.imul(gz + oz, 19349663)) & 4095]; oi >= 0; oi = N[oi]) {
              const q = oi * 4, dx = P[q] - ax, dz = P[q + 2] - az;
              if (dx > 2.2 || dx < -2.2 || dz > 2.2 || dz < -2.2 || oi === me) continue;
              const dy = P[q + 1] - ay; if (dy > 1.6 || dy < -1.6) continue;
              const ahead = dx * fx + dz * fz, side = dx * rx + dz * rz;
              const d2 = dx * dx + dz * dz;
              const inLane = ahead > 0 && ahead < 2.2 && side < 0.6 && side > -0.6;
              if (d2 >= 0.5625 && !inLane) continue;
              const o = AG[oi];
              if (d2 < 0.5625) { const d = Math.sqrt(d2) || 0.01; push -= (side / d) * (0.75 - d) * 2.5 + (side < 0.05 && side > -0.05 ? (a.id > o.id ? 0.6 : -0.6) : 0); }
              if (inLane) {
                const mv = o.mode === 'move', om = mv ? o.vx * fx + o.vz * fz : 0;
                if (o.seated) continue;
                const urgency = 1 - ahead / 2.2;
                if (om < -0.3) push += (side > 0.1 ? -1 : 1) * urgency * 1.6;       // oncoming: pass on the right
                else {
                  if (!mv || om < a.v * 0.9) push += (side > 0 ? -1 : 1) * urgency * 1.2;
                  if (ahead < 1.1 && mv) { const k = clamp(0.35 + (ahead - 0.4) + (om > 0 ? om : 0) / (target > 0.1 ? target : 0.1) * 0.5, 0.35, 1); if (k < slow) slow = k; }
                }
              }
            }
          }
        }
        a.avPush = push; a.avSlow = slow;
      } else { push = a.avPush; slow = a.avSlow; }
      // give the player, or a camera at head height, a little room
      if (cd < 6) {
        const ob = this.player || (this.opts.avoidCamera !== false && !a.followed ? this.cam : null);
        if (ob) { const dx = ob[0] - ax, dz = ob[2] - az, d = hyp(dx, dz), dy = ob[1] - ay; if (d < 2.6 && dy > -0.5 && dy < 2.6) { const side = dx * rx + dz * rz, ah = dx * fx + dz * fz; if (ah > -0.5 && Math.abs(side) < 1.2) push -= (Math.abs(side) < 0.05 ? (a.r1 < 0.5 ? 1 : -1) : Math.sign(side)) * (2.6 - d) * 1.4; if (ah > 0 && d < 1 && this.player) slow = Math.min(slow, 0.5); } }
      }
      const av = push ? clamp(a.avoid + push * dt * 2.2, -1.4, 1.4) : a.avoid * K.r;
      a.avoid = av;
      const lim = w > 0.15 ? w : 0.15, limL = wl > 0.15 ? wl : 0.15, st = 1.1 * dt;
      let lat = a.lat + clamp(clamp(wantLat + av, -limL, lim) - a.lat, -st, st);
      if (lat > lim + 0.3) lat += (lim - lat) * K.b; else if (lat < -limL - 0.3) lat += (-limL - lat) * K.b;
      a.lat = lat;
      target *= slow;
      // ease into arrival
      const left = r.len - s0; if (left < 1.5 && 0.6 + left < target) target = 0.6 + left;
      a.v += (target - a.v) * (target > a.v ? K.a : K.b);
    } else { a.v = target; a.lat = wantLat; }

    let ns = s0 + a.v * dt;
    if (ns >= a.stopAt) { ns = Math.max(s0, a.stopAt); a.s = ns; this._pose(a, dt, near); this.behave.reachBlock(a); return; }
    const moved = ns - s0;
    a.odo += moved;
    if (ns >= r.len) {
      a.s = r.len; a.x = r.xyz[r.n * 3]; a.y = r.xyz[r.n * 3 + 1]; a.z = r.xyz[r.n * 3 + 2];
      this._arrive(a, false); return;
    }
    a.s = ns;
    let ni = i;
    if (ns > C[i + 1] || ns < C[i]) ni = segAt(r, ns, i);
    if (ni !== i || a.segMark !== r) { a.seg = ni; a.segMark = r; this._enterSeg(a, r, ni); if (a.mode !== 'move') return; }
    if (a.nextDoor > 0 && C[a.nextDoor] - ns < 5) { const e2 = r.ei[a.nextDoor]; a.nextDoor = -1; if (e2 >= 0 && e2 < r.edges.length && a.doorDone !== e2) { a.doorDone = e2; this.openDoor(r.edges[e2].door, a); } }
    this._pose(a, dt, near);
    if (near) {
      const P = this.gridP, q = a.index * 4; P[q] = a.x; P[q + 1] = a.y; P[q + 2] = a.z;
      if (!a.indoors || a.camD < 10) this.behave.stride(a, moved, dt);
      if (a.leaves && ((this.frame + a.index) & 7) === 0) for (const d of a.leaves) if (Math.abs(d.pos[0] - a.x) < 4 && Math.abs(d.pos[2] - a.z) < 4 && Math.abs(d.pos[1] - a.y) < 2) this.openDoor(d, a);
    }
  }

  _pose(a, dt, near) {
    const r = a.route, s = a.s, C = r.cum, D = r.dir, X = r.xyz;
    let i = a.seg;
    if (s > C[i + 1] || s < C[i]) i = a.seg = segAt(r, s, i);
    const fromStart = s - C[i], toEnd = C[i + 1] - s, len = C[i + 1] - C[i];
    let u = len > 0 ? fromStart / len : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const o = i * 3;
    const px = X[o] + (X[o + 3] - X[o]) * u, pz = X[o + 2] + (X[o + 5] - X[o + 2]) * u;
    let y = X[o + 1] + (X[o + 4] - X[o + 1]) * u;
    let fx = D[i * 2], fz = D[i * 2 + 1];
    // blend direction across joints for smoother offsets
    if (toEnd < 1 && i < r.n - 1) { const k = 0.5 * (1 - toEnd); fx += (D[i * 2 + 2] - fx) * k; fz += (D[i * 2 + 3] - fz) * k; const l = Math.sqrt(fx * fx + fz * fz) || 1; fx /= l; fz /= l; }
    else if (fromStart < 1 && i > 0) { const k = 0.5 * (1 - fromStart); fx += (D[i * 2 - 2] - fx) * k; fz += (D[i * 2 - 1] - fz) * k; const l = Math.sqrt(fx * fx + fz * fz) || 1; fx /= l; fz /= l; }
    const x = px - fz * a.lat, z = pz + fx * a.lat;
    const ty = r.type[i];
    if (ty === SEG.OUT && !r.rooms[i]) {
      if (near || len > 14) {
        if (near) { a.gT -= dt; if (a.gT <= 0 || a.gy === undefined) { a.gT = a.camD < 30 ? (this.opts.live && a.camD > 12 ? 0.05 : 0) : 0.1; a.gy = this.groundAt(x, z, y); } y = a.gy; }
        else { if ((this.frame & 4) || a.gy === undefined || Math.abs(a.gy - y) > 3) a.gy = this.terrain.heightFast(x, z); y = deckBlend(y, a.gy); }
      }
    } else if (a.gy !== undefined) a.gy = undefined;
    const gv0 = a.gaitV;
    if (near) {
      const K = dt === this._kDt ? this._k : this._rates(dt);
      const v = a.v, ax = a.x, ay = a.y, az = a.z;
      // corner rounding: chase the path point
      const ex = x - ax, ez = z - az, e2 = ex * ex + ez * ez;
      let vx, vz;
      if (e2 < 36) {
        const k = K.d, f = v * dt * (1 - k) * 0.9;
        let mx = ex * k + fx * f, mz = ez * k + fz * f;
        const st2 = mx * mx + mz * mz, cap = (v * 1.6 + 1.5) * dt;
        if (st2 > cap * cap) { const c = cap / Math.sqrt(st2); mx *= c; mz *= c; }
        vx = a.vx + (mx / dt - a.vx) * K.c; vz = a.vz + (mz / dt - a.vz) * K.c;
        const dy = y - ay, ady = dy < 0 ? -dy : dy;
        a.vx = vx; a.vz = vz; a.vy += (clamp(dy / dt, -3, 3) - a.vy) * K.b;
        a.x = ax + mx; a.z = az + mz; a.y = ady > 4 ? y : ay + dy * (ady > 1 ? K.c : K.e);
      } else { a.x = x; a.y = y; a.z = z; a.vx = vx = fx * v; a.vz = vz = fz * v; }
      const hs = Math.sqrt(vx * vx + vz * vz);
      const want = hs > 0.4 ? Math.atan2(vx, vz) : Math.atan2(fx, fz);
      const maxStep = (3 + hs * 1.5) * dt;
      let d = want - a.yaw;
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      if (d > Math.PI || d < -Math.PI) a.yaw = turnTo(a.yaw, want, maxStep);
      else a.yaw = d <= maxStep && d >= -maxStep ? want : wrapAngle(a.yaw + (d > 0 ? maxStep : -maxStep));
      if (a.mult > 1.05) a.speed = Math.min(hs, gv0 * 1.3);
      else { const cap = v * 1.3 + 0.2; a.speed += ((hs < cap ? hs : cap) - a.speed) * K.d; }
    } else {
      a.x = x; a.y = y; a.z = z; a.yaw = Math.atan2(fx, fz);
      const gv = gv0 || a.v; a.vx = fx * gv; a.vz = fz * gv; a.vy = 0; a.speed = gv * (ty === SEG.SPIRAL ? 0.7 : 1);
    }
    if (ty === SEG.WALK) a.slope = 0;
    else a.slope = ty === SEG.STAIR ? clamp(r.slope[i], -1.5, 1.5) : ty === SEG.SPIRAL ? clamp(r.slope[i], -0.9, 0.9) : ty === SEG.OUT || ty === SEG.DOOR ? clamp(r.slope[i], -0.6, 0.6) * (Math.abs(r.slope[i]) > 0.2 && ty === SEG.DOOR ? 1 : 0.5) : 0;
    const g = gv0 || 1.5;
    a.anim = ty === SEG.LIFT ? 'idle' : a.gait === 'walk' ? (g > (a.anim === 'run' ? 2.7 : 3.0) ? 'run' : 'walk') : a.gait;
    if (ty === SEG.LIFT) a.speed = 0;
  }

  groundAt(x, z, ref) {
    const C = this.env.collision;
    let y = this.terrain.heightFast(x, z);
    if (C && this.useColGround) {
      const W = C.world || C;
      const g = W.groundAt(x, z, Math.max(y, ref) + 0.6, NO_TERRAIN);
      if (g.y > y - 0.3 && g.y > -1e8 && !(g.collider && typeof g.collider.tag === 'string' && g.collider.tag.startsWith('shell:'))) { if (g.y >= y || !isFinite(y)) return g.y; }
    }
    return deckBlend(ref, y); // a path well above the ground is a deck or causeway
  }

  _enterSeg(a, r, i) {
    const ty = r.type[i];
    const room = r.rooms[i];
    if (ty === SEG.TUNNEL) { if (!a.hidden) { a.hidden = true; a.inTunnel = true; } }
    else if (a.inTunnel) { a.inTunnel = false; a.hidden = false; a.snap++; }
    if (ty !== SEG.DOOR || room) this._setRoom(a, ty === SEG.OUT ? (room && room.outdoor ? room : null) : room);
    if (ty === SEG.BRIDGE && !room) { a.indoors = false; }
    const e = r.ei[i];
    if (e >= 0 && e < r.edges.length) {
      const E = r.edges[e];
      a.node = r.seq[e];
      a.leaves = E.leaves || r.edges[e + 1]?.leaves || null;
      if (E.leaves && r.edges[e + 1]?.leaves) a.leaves = E.leaves.concat(r.edges[e + 1].leaves);
      if (E.door && a.doorDone !== e && !(this.realDoors && (E.leaves || this.realDoors.has(E.door.id)))) {
        if (ty === SEG.DOOR || r.cum[i + 1] - a.s < 6) { a.doorDone = e; if (E.leaf) this.openDoor(E.door, a); }
      }
      if (E.trick && ty !== SEG.WALK && a.trickDone !== E.i) { a.trickDone = E.i; this.behave.trickStep(a, E); }
      if (E.secret && a.secretDone !== E.i) { a.secretDone = E.i; a.remember(this, 'secret', `Used a secret way: ${E.stair?.name || this.plan.passages.find((p) => p.id === E.src.passageId)?.name || 'hidden passage'}`, 1.2); }
    }
    else a.leaves = e < 0 ? r.edges[0]?.leaves || null : null;
    a.nextDoor = -1;
    for (let j = i + 1; j < Math.min(r.n, i + 3); j++) if (r.type[j] === SEG.DOOR) { const e2 = r.ei[j]; if (e2 >= 0 && e2 < r.edges.length && a.doorDone !== e2 && r.edges[e2].leaf && !(this.realDoors && (r.edges[e2].leaves || this.realDoors.has(r.edges[e2].door.id)))) { a.nextDoor = j; } break; }
    this.behave.segChanged(a, ty);
  }

  openDoor(d, a, keep) {
    if (!this.opts.doors || this.lapse >= 2) return;
    let s = this.doors.get(d.id);
    if (!s) this.doors.set(d.id, (s = { open: false, t: -99, mine: false, keep: 5, rec: d }));
    const big = d.kind === 'great_door' || d.kind === 'double';
    s.keep = keep || (big ? 25 : 6);
    if (s.open && this.time - s.t < 4) { s.t = this.time; return; }
    const wasOpen = s.open;
    s.t = this.time;
    if (wasOpen && this.time - (s.emit || -99) < 20) return;
    // far from the camera only the principal doors are worth announcing
    if (a && a.tier === 1 && !big && a.camD > 120 && !this.opts.allEvents) return;
    if (!s.open) {
      let st = null;
      try { st = this.services.get('halls')?.getDoor?.(d.id) || this.services.get('interiors')?.getDoor?.(d.id); } catch { st = null; }
      if (st && st.open) { s.open = true; s.mine = false; s.emit = this.time; return; }
    }
    if (s.open && !s.mine) { s.emit = this.time; return; }
    s.open = true; s.mine = true; s.emit = this.time; this.stats.doors++;
    this.events.emit('door:open', { id: d.id, source: 'npc' });
  }

  // ------------------------------------------------------------------ nav changes
  _onNav(e) {
    const ch = this.router.sync();
    if (ch && this.router.reshaped?.length) {
      const set = new Set(this.router.reshaped);
      for (const a of this.agents) if (a.mode === 'move' && a.route && a.blocked < 0 && (a.tier === 0 || a.camD < 100) && a.route.edges.some((x, k) => set.has(x) && k >= a.route.ei[a.seg])) this.travel(a, a.dest.place, a.dest.pos, { noFly: true });
    }
    if (ch && ch.length) this._revalidate(ch, e);
  }
  _revalidate(changed, evt) {
    const R = this.router;
    // queued requests pick up fresh trees automatically
    const closed = changed.filter((e) => e.dead || !e.open);
    const opened = changed.some((e) => !e.dead && e.open);
    for (const a of this.agents) {
      if (a.hold && a.hold.kind === 'nopath') { if (opened) a.hold.t = Math.min(a.hold.t, 0.5 + a.r1 * 2); continue; }
      if (!a.route || !a.route.edges.length) continue;
      if (a.mode !== 'move' && a.mode !== 'hold') continue;
      const r = a.route;
      if (a.blocked >= 0) {
        const k = firstBlocked(r, a.s, R);
        if (k < 0) this.behave.unblocked(a); else if (k !== a.blocked) { a.blocked = k; }
        continue;
      }
      if (!closed.length && !changed.some((e) => r.edges.includes(e))) continue;
      const k = firstBlocked(r, a.s, R);
      if (k < 0) continue;
      this.behave.onBlocked(a, k);
    }
  }

  repath(a, o = {}) {
    if (!a.dest) return;
    this.stats.repaths++; a.repaths++;
    if (o.secret) a.task.secret = true;
    a.blocked = -1; a.stopAt = Infinity; a.hold = null;
    this.travel(a, a.dest.place, a.dest.pos, { noFly: true, noVia: true, sync: o.sync, then: o.then });
  }

  // ------------------------------------------------------------------ repopulation
  /** May a time jump place distant people over the following frames? */
  canDefer() {
    if (!this.opts.live || this.viewAll || this.staging.active.size) return false;
    return !this.mustSync || !this.mustSync();
  }
  /** A time jump noticed while running or through a query. */
  _jump() { this.repopulate(this.canDefer()); }

  /** Place everyone for the current hour. With `defer`, only those who may be in view are placed at once. */
  repopulate(defer = false) {
    const t0 = now();
    const W = this.world;
    this.pendingJump = false; this.extAdv = 0; this.unwrapped = false; this.streamT = null;
    this.absHour = W.day * 24 + W.hour;
    this.rate = W.dayLength > 0 ? 24 / W.dayLength : 0;
    this.lapse = this.rate > 1.5 ? 3 : this.rate > 0.12 ? 2 : this.rate > 0.045 ? 1 : 0; this.lapseByClock = this.lapse >= 2;
    this.season = W.seasonName; this.seasonDirty = false; this.plansDirty = false;
    this.router.sync(); this.router.refreshConditions(); this.router.queue.length = 0;
    this.raining = false; this._readWeather(true);
    if (this.badTarget > 0.3) { this.raining = true; this.heavy = this.badTarget > 0.6; this.wetness = this.heavy ? 1 : 0.6; }
    this.ctxDay = null;
    this.stats.jumps++; this.lastJumpT = this.time; this._jumpFrame = this.frame;
    this.behave.reset();
    this.rainQ = null;
    const staged = this.staging.capture();
    for (const a of this.agents) { this._drop(a); a.task = null; a.block = null; a.bi = -1; a.override = null; a.pendingTask = null; a.hidden = false; a.inTunnel = false; a.shield = 0; a.tableHeight = 0; a.seated = false; a.asleep = false; a.lookW = 0; a.prop = null; a.gait = 'walk'; a.lantern = false; a.dest = null; a.place = null; a._roomSet = false; a.room = null; a.roomRec = null; a.pitch = a.roll = 0; a.delay = 0; a.pend = 0; }
    for (const p of this.places.list) {
      if (!p.built || (defer && p.used <= 0)) continue;
      p.used = 0;
      let L = p.seats; for (let i = 0; i < L.length; i++) L[i].owner = null;
      L = p.beds; for (let i = 0; i < L.length; i++) L[i].owner = null;
      L = p.stands; for (let i = 0; i < L.length; i++) L[i].owner = null;
      if (p.staffSeats) for (const s of p.staffSeats) s.owner = null;
    }
    this.flight.games.clear();
    const h = this.hour;
    this._travellers = 0; this._fineBudget = 60; this._jumpH = h;
    this.settleQ = null; this.settleU = null; this.settling = false;
    this._planKey();
    if (defer && !staged.length) {
      this._deferAll(t0);
      this.lighting.update(0, true);
      this.tierDirty = true; this._tiers(true);
      this.onReset?.();
      this.stats.lastJumpMs = now() - t0;
      return;
    }
    this.router.space.frame(40);
    // staff first so teachers get their spots; then everyone in a stable shuffled order
    for (const a of this.agents) {
      this._jumpPlan(a);
      this._settle(a, h);
    }
    this.staging.restore(staged);
    this.lighting.update(0, true);
    this.tierDirty = true; this._tiers(true);
    this.onReset?.();
    this.stats.lastJumpMs = now() - t0;
  }

  /** Everything a day's plans depend on, apart from the day and the person. */
  _planKey() {
    const c = this.dayCtx();
    const K = this._pk;
    if (!K || K.ctx.day !== c.day || K.ctx.season !== c.season || K.ctx.wet !== c.wet || K.ctx.week !== c.week || K.sph !== this.secPerHour || K.sp !== this.execSpeed || K.all !== this.viewAll) this._pk = { ctx: c, sph: this.secPerHour, sp: this.execSpeed, all: this.viewAll };
    return this._pk;
  }
  _planFresh(a) { return !!a.plan && a.planKey === this._pk && a.planSlow === a.followed; }
  /** Plans are deterministic, so one made earlier for the same day and conditions is reused. */
  _jumpPlan(a) {
    a.planStale = false;
    if (this._planFresh(a)) return;
    a.plan = null;
    this.ensurePlan(a, true);
  }

  _settle(a, h) {
    this.seedNeeds(a, h);
    const i = this.desiredIndex(a, h);
    const b = a.plan[i];
    a.bi = i; a.block = b;
    const task = this.behave.taskFor(a, b);
    const prev = i > 0 ? a.plan[i - 1] : null;
    const el = h - b.go;
    if (prev && b.travel > 0.05 && el < b.travel && this._travellers < (this.opts.maxJumpTravellers ?? 700) && !task.redirected && prev.place !== task.place) {
      const from = this.places.get(prev.place);
      if (from && from.node >= 0 && this._enRoute(a, task, from, clamp(el / b.travel, 0.03, 0.97))) { this._travellers++; return; }
    }
    this.assign(a, task, { instant: true });
  }

  // ---- deferred placement
  /** Where an agent will roughly be once placed. Fills a.px/py/pz and returns the place (or null mid-route). */
  _guess(a, h, exact) {
    const i = this.desiredIndex(a, h), b = a.plan[i], prev = i > 0 ? a.plan[i - 1] : null;
    a.bi = i;
    let id = b.place;
    if (this.raining) id = this.behave.taskFor(a, b).place;
    const to = this.places.peek(id);
    if (!to) { a.px = a.x; a.py = -1e4; a.pz = a.z; a.pguess = null; return; }
    const el = h - b.go;
    if (prev && b.travel > 0.05 && el < b.travel && id === b.place && prev.place !== id) {
      const from = this.places.peek(prev.place);
      if (from && from.node >= 0 && to.node >= 0) {
        const f = clamp(el / b.travel, 0.03, 0.97);
        a.pguess = null; a.pto = to;
        if (!(exact && this._guessRoute(a, from, to, f))) {
          a.px = from.center[0] + (to.center[0] - from.center[0]) * f; a.py = from.center[1] + (to.center[1] - from.center[1]) * f; a.pz = from.center[2] + (to.center[2] - from.center[2]) * f;
          a.pguessR = 25 + Math.min(60, Math.hypot(to.center[0] - from.center[0], to.center[2] - from.center[2]) * 0.25);
        }
        return;
      }
    }
    a.px = to.center[0]; a.py = to.center[1]; a.pz = to.center[2]; a.pguess = to; a.pguessR = to.radius;
  }
  _guessRoute(a, from, to, f) {
    const R = this.router;
    const key = from.idx * 8192 + to.idx;
    let path = this._paths.get(key);
    if (path === undefined) {
      // any tree rooted at either end will do for an estimate
      const known = this.sched.trees;
      let tree = R.hasTree(to.node, 0, 0) ? R.tree(to.node, 0, 0) : known?.get(to.node), start = from.node, back = false;
      if (!tree && known?.has(from.node)) { tree = known.get(from.node); start = to.node; back = true; }
      if (!tree) { if (this._guessTrees-- <= 0) return false; tree = R.tree(to.node, 0, 0); }
      const edges = R.edgePath(tree, start);
      path = null;
      if (edges && edges.length) {
        const n = [start], l = []; let u = start, acc = 0;
        for (const e of edges) { u = e.a === u ? e.b : e.a; n.push(u); l.push(e.len); }
        if (back) { n.reverse(); l.reverse(); }
        path = { n, c: [0] }; for (const x of l) path.c.push((acc += x));
      }
      this._paths.set(key, path);
    }
    if (!path) return false;
    // the same stagger along the route that _enRoute applies
    const len = path.c[path.c.length - 1];
    const s = len * clamp(f + ((hashf(a.p.clique.seed, 13) - 0.5) * 24 + (a.r3 - 0.5) * 5) / Math.max(len, 30), 0.02, 0.98);
    let k = 1; while (k < path.c.length - 1 && path.c[k] < s) k++;
    const A = R.nodes[path.n[k - 1]], B = R.nodes[path.n[k]], l = path.c[k] - path.c[k - 1], u = l > 0 ? (s - path.c[k - 1]) / l : 0;
    a.px = A.x + (B.x - A.x) * u; a.py = A.y + (B.y - A.y) * u; a.pz = A.z + (B.z - A.z) * u;
    a.pguessR = 14; a.pnode = (u < 0.5 ? A.room || B.room : B.room || A.room);
    return true;
  }

  /** Lower is more urgent; Infinity when the agent is unlikely to be seen from here. */
  _urgencyOf(a) {
    if (a.followed || a.p.reader) return -1;
    const c = this.cam, dx = a.px - c[0], dy = a.py - c[1], dz = a.pz - c[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), gap = Math.max(0, d - a.pguessR);
    const pl = a.pguess, room = pl ? pl.room : a.pguessR === 14 ? a.pnode : null;
    const indoors = !!room && !room.outdoor;
    // people standing or sitting cost a fraction of those caught mid-route; those behind the viewer can wait
    const bias = (pl ? 0 : 20) + (d > 15 && dx * this.camF[0] + dy * this.camF[1] + dz * this.camF[2] < 0 ? 15 : 0);
    const V = this.visibility;
    if (indoors) {
      const id = room.virtual && room.parent ? room.parent : room.id;
      if (V && V.enabled) {
        if (V.cur) {
          if (id === V.cur) return (pl ? 0 : gap * 0.5) + bias;
          const hop = V.set.get(id), ady = Math.abs(dy), tall = V.cur === 'stair_well' || id === 'stair_well';
          if (hop !== undefined && gap < (hop > 1 && !tall ? 80 : 110) && (ady < 12 + (pl ? 0 : 6) || tall)) return gap + bias + hop * 8;
          if (gap > (pl ? 20 : 30)) return V.always.has(id) && gap < 150 ? gap + bias + 20 : Infinity;
          return gap + bias + 10;
        }
        if (gap > 22 && !V.outside.has(id) && !(V.always.has(id) && d < 400) && !(V.gap && gap < 50)) return Infinity;
      } else if (gap > 45 || (Math.abs(dy) > 14 && gap > 15)) return Infinity;
      return gap + bias;
    }
    if (!pl && a.pguessR !== 14) return gap < (V?.cur ? 50 : 120) ? gap + 10 + bias : Infinity; // rough guess mid-route
    if (V && V.enabled && V.cur && !V.gap) {
      if (gap < 60) return gap + bias + 10;
      // glimpsed through doors and windows
      return gap < (this._outlook ? 220 : 120) ? gap * 0.5 + 60 + bias : Infinity;
    }
    return gap < 300 ? gap * 0.5 + bias : Infinity;
  }

  _view(fresh) {
    const V = this.visibility; this._outlook = false;
    if (!V) return;
    if (fresh) V.cur = undefined; V.collect(this.cam, false);
    if (V.cur) for (const [id, hop] of V.set) if (hop <= 1 && (V.ext.has(id) || V.see.has(id))) { this._outlook = true; break; }
  }

  _deferAll(t0) {
    const h = this._jumpH, A = this.agents;
    this.syncCam?.();
    this._view(true);
    if (this._pathsGen !== this.router.gen || !this._paths) { this._paths = new Map(); this._pathsGen = this.router.gen; }
    this._guessTrees = 12;
    this._fineBudget = 40; this.router.space.frame(2.5);
    const urgent = [], later = [], unplanned = [];
    const planUntil = t0 + 10;
    let planned = true;
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      a.pend = 1; a.hidden = true; a.mode = 'act'; a.speed = a.v = a.vx = a.vy = a.vz = 0; a.tier = 1; a.acc = 0; a.seen = false; a.camD = 1e9; a.faceYaw = null;
      a.pguess = null; a.pto = null; a.pnode = null; a.pguessR = 0; a.px = a.x; a.py = a.y; a.pz = a.z;
      const must = a.p.isStaff || a.followed || a.p.reader;
      if (!this._planFresh(a)) {
        if (!must && planned && (i & 15) === 0 && now() > planUntil) planned = false;
        if (!must && !planned) { a.pend = 2; a.prio = 1e6 + i; unplanned.push(a); continue; }
      }
      this._jumpPlan(a);
      this._guess(a, h, true);
      const u = this._urgencyOf(a);
      if (u < Infinity) { a.prio = (a.p.isStaff ? -0.5 : 0) + u; urgent.push(a); }
      else { a.prio = 1e3 + Math.hypot(a.px - this.cam[0], a.pz - this.cam[2]); later.push(a); }
    }
    urgent.sort((p, q) => p.prio - q.prio || p.index - q.index);
    later.sort((p, q) => p.prio - q.prio || p.index - q.index);
    // those in plain view are placed now; the far edge of a large crowd may follow a few frames late
    const until = Math.max(now() + 8, t0 + 16), hard = until + 12;
    const rest = [];
    let late = false, over = false;
    this._quick = true;
    try {
      for (let k = 0; k < urgent.length; k++) {
        const a = urgent[k];
        if (k > 0 && a.prio >= 0) {
          if (!over) { const t = now(); if (t > hard) over = true; else if (t > until) late = true; }
          // past the allowance only close neighbours and cheap stationary people are still placed
          if (over || (late && a.prio > 30 && (a.pto || a.prio > 120))) { rest.push(a); continue; }
        }
        this._settleNow(a);
      }
    } finally { this._quick = false; }
    this.settleQ = rest.length ? rest.concat(later) : later;
    this.settleU = unplanned.length ? unplanned : null; this.settleUI = 0;
    this.settleI = 0; this.settleLeft = this.settleQ.length + unplanned.length; this.settleCam = this.cam.slice(); this.settleT = 0;
    this.settling = this.settleLeft > 0;
    if (!this.settling) this.settleQ = null;
  }

  _settleNow(a) {
    if (!a.pend) return;
    if (a.pend === 2) this._jumpPlan(a);
    a.pend = 0; a.hidden = false; a.bi = -1; a.pguess = a.pto = a.pnode = null;
    this._settle(a, this._jumpH);
    if (this.settleQ) this.settleLeft--;
  }
  /** Place one agent that is still waiting. */
  settleOne(a) { if (a && a.pend) { this._settleNow(a); this.tierDirty = true; if (this.settleLeft <= 0) this._settled(); } }

  _settled() {
    this.settleQ = null; this.settleU = null; this.settling = false; this.settleLeft = 0;
    this.lighting.update(0, true);
    this.tierDirty = true;
  }
  /** Finish any deferred placement at once. */
  settleAll() {
    if (!this.settling) return;
    this.router.space.frame(30);
    const Q = this.settleQ;
    for (let i = this.settleI; i < Q.length; i++) this._settleNow(Q[i]);
    if (this.settleU) for (let i = this.settleUI; i < this.settleU.length; i++) this._settleNow(this.settleU[i]);
    this._settled();
    this._tiers(true);
  }
  /** Place whoever is likely to be within r of pos. */
  settleNear(pos, r, flat = false) {
    if (!this.settling) return;
    const c = this.settleCam;
    // the neighbourhood of the camera was placed on the jump itself
    if (!flat && r <= 30 && Math.hypot(pos[0] - c[0], pos[1] - c[1], pos[2] - c[2]) + r < 45) return;
    if (this.settleU) this._planRest(Infinity);
    const Q = this.settleQ;
    let any = false;
    for (let i = this.settleI; i < Q.length; i++) {
      const a = Q[i]; if (!a.pend) continue;
      if (a.pend === 2) { this._jumpPlan(a); a.pend = 1; this._guess(a, this._jumpH, true); }
      const lim = r + a.pguessR, dx = a.px - pos[0], dy = flat ? 0 : a.py - pos[1], dz = a.pz - pos[2];
      if (dx * dx + dy * dy + dz * dz < lim * lim) { this._settleNow(a); any = true; }
    }
    if (any) { this.tierDirty = true; if (this.settleLeft <= 0) this._settled(); }
  }
  /** Place everyone expected at one place. */
  settleAt(id) {
    if (!this.settling) return;
    if (this.settleU) this._planRest(Infinity);
    const Q = this.settleQ;
    for (let i = this.settleI; i < Q.length; i++) {
      const a = Q[i]; if (!a.pend) continue;
      if (a.pend === 2) { this._jumpPlan(a); a.pend = 1; this._guess(a, this._jumpH, true); }
      if (a.pguess?.id === id) this._settleNow(a);
    }
    this.tierDirty = true; if (this.settleLeft <= 0) this._settled();
  }

  /** Plan for those skipped on the jump itself and merge them into the queue by urgency. */
  _planRest(until) {
    const U = this.settleU, h = this._jumpH;
    while (this.settleUI < U.length) {
      const a = U[this.settleUI++];
      if (a.pend !== 2) continue;
      this._jumpPlan(a); a.pend = 1; this._guess(a, h, true);
      if (until !== Infinity && (this.settleUI & 7) === 0 && now() > until) return false;
    }
    this.settleU = null;
    this._order(this.settleQ.slice(this.settleI).concat(U));
    return true;
  }
  _order(list) {
    const rest = list.filter((a) => a.pend);
    for (const a of rest) { const u = this._urgencyOf(a); a.prio = u < Infinity ? u : 1e4 + Math.hypot(a.px - this.cam[0], a.pz - this.cam[2]); }
    rest.sort((p, q) => p.prio - q.prio || p.index - q.index);
    this.settleQ = rest; this.settleI = 0;
  }

  _settleStep(dt) {
    this.settleT += dt;
    let cutNow = false;
    if (Math.hypot(this.cam[0] - this.settleCam[0], this.cam[1] - this.settleCam[1], this.cam[2] - this.settleCam[2]) > 25) {
      // the camera has moved on: bring whoever is now in view to the front
      this.settleCam = this.cam.slice();
      this._view(false);
      this._order(this.settleQ.slice(this.settleI));
      cutNow = true;
    }
    // finish within a couple of seconds even on a slow machine
    const scale = dt > 0.05 ? Math.min(4, dt * 30) : 1;
    let head = this.settleQ[this.settleI];
    const pressing = head && head.pend === 1 && head.prio < 300;
    const until = now() + (cutNow ? 8 : pressing ? (head.prio < 60 ? 5 : 3.5) : this.settleU ? 4 : clamp(1.5 + this.settleT, 1.5, 4)) * scale;
    this.router.space.frame(0.5);
    let n = 0;
    this._quick = true;
    try {
      for (;;) {
        const L = this.settleQ;
        if (this.settleU && (this.settleI >= L.length || L[this.settleI].prio >= 300)) { if (!this._planRest(until)) break; continue; }
        if (this.settleI >= L.length) break;
        const a = L[this.settleI++];
        if (!a.pend) continue;
        this._settleNow(a);
        n++;
        if (now() > until) break;
      }
    } finally { this._quick = false; }
    if ((!this.settleU && this.settleI >= this.settleQ.length) || this.settleLeft <= 0) this._settled();
    else if (n) this.tierDirty = true;
  }

  seedNeeds(a, h) {
    let slept = 0, lastMeal = -6, meals = 0, woke = 7;
    a.memory = a.memory.filter((m) => m.t <= this.absHour && m.t > this.absHour - 24);
    if (!a.memory.length) {
      // recall a little of what the day has held so far
      const day0 = this.absHour - h;
      for (const b of a.plan) {
        if (b.start + 0.3 > h) break;
        const f = a.p.friends.length ? this.agents[a.p.friends[(b.i + a.id) % a.p.friends.length]] : null;
        const r = hashf(a.id, b.i, this.day);
        let m = null, kind = 'did';
        if (b.act === 'lesson' && !(a.plan[b.i - 2]?.subject === b.subject)) m = r < 0.15 ? `Earned house points in ${b.label}` : `Attended ${b.label}`;
        else if (b.act === 'teach') m = b.label.replace('Teaching', 'Taught');
        else if (b.act === 'breakfast' && r < 0.2) { m = 'Got a letter from home'; kind = 'post'; }
        else if (ACTS[b.act].meal && r < 0.5 && f) { m = `Had ${b.act} with ${f.p.first}`; kind = 'meal'; }
        else if (b.act === 'chat' && f) { m = `Chatted with ${f.p.first}`; kind = 'chat'; }
        else if (b.act === 'library') m = 'Studied in the library';
        else if (b.act === 'practice') m = r < 0.7 ? 'Got a tricky charm to work' : 'Singed a sleeve practising spells';
        else if (b.act === 'quidditch' || b.act === 'match' || b.act === 'flying') m = `Joined ${b.label}`;
        else if (b.act === 'work' && r < 0.6) m = b.label;
        if (m) { a.memory.push({ t: day0 + b.start + 0.2, kind, text: m, w: 0.5 }); if (a.memory.length > 6) a.memory.shift(); }
      }
    }
    for (const b of a.plan) {
      if (b.start > h) break;
      if (ACTS[b.act].meal) { lastMeal = Math.min(h, b.start + 0.5); meals++; a.lastMeal = b.label; }
      if (b.act === 'sleep') { slept += Math.min(h, b.end) - b.start; woke = Math.min(h, b.end); }
    }
    if (!meals) a.lastMeal = 'Dinner (yesterday)';
    a.meals = meals;
    a.hunger = clamp((h - lastMeal) * 0.13 + (meals ? 0 : -0.2), 0.05, 1);
    a.fatigue = clamp(h < 5 ? 0.9 - slept * 0.12 : 0.1 + (h - woke) * 0.05, 0.05, 1);
    a.mood = 0.55 + a.r2 * 0.3; a.wet = 0;
  }

  _enRoute(a, task, from, frac) {
    const to = this.places.get(task.place); if (!to || to.node < 0) return false;
    const p0 = task.from || this.places.loose(from, a.r1, a.r2);
    a.x = p0[0]; a.y = p0[1]; a.z = p0[2]; a.place = from; a._roomSet = false; this._setRoom(a, from.room); a.mode = 'act'; a.route = null;
    a.task = task;
    let spot = null;
    if (this.lapse < 2 && this.behave.deferSeat(a, task, to)) { task.deferred = true; task.placeId = to.id; task.pos = this.behave.hallLobby(a); }
    else spot = this.behave.chooseSpot(a, task, to);
    if (!spot && !task.pos && to.room && this.behave.overflowTask(a, task, to)) { const alt = this.behave.overflowTask(a, task, to); this.assign(a, alt, { instant: true }); return true; }
    const pos = spot ? [spot.x, spot.y, spot.z] : task.pos || this.places.loose(to, this.rand(), this.rand());
    a.spot = spot; a.dest = { place: to, pos, spot };
    a.goal = this.behave.goalText(a, task, to, true);
    this.behave.prepareTravel(a, task, to);
    if (this.behave.maybeFly(a, task, to, pos, from.room, frac)) return true;
    if (this._quick) {
      // deferred jumps probe only the end of the route that lies near the viewer; lanes are fitted afterwards
      const c = this.cam, ns = Math.abs(p0[0] - c[0]) + Math.abs(p0[2] - c[2]) < 60, ne = Math.abs(pos[0] - c[0]) + Math.abs(pos[2] - c[2]) < 60;
      this._legs = ns && ne ? 3 : ns ? 1 : 2;
      try { this.travel(a, to, pos, { sync: true, noFly: true, coarse: !(ns || ne) || (this._fineBudget -= 1) < 0 }); } finally { this._legs = 0; }
    } else this.travel(a, to, pos, { sync: true, noFly: true, coarse: (this._fineBudget = (this._fineBudget ?? 0) - 1) < 0 });
    if (a.mode !== 'move' || !a.route) { this.place_(a, pos); return true; }
    const r = a.route;
    if (!task.staged) frac = clamp(frac + ((hashf(a.p.clique.seed, 13) - 0.5) * 24 + (a.r3 - 0.5) * 5) / Math.max(r.len, 30), 0.02, 0.98);
    a.s = r.len * frac; a.seg = segAt(r, a.s, 0); a.segMark = r; a.delay = 0;
    a.lat = Math.min(a.lane * r.hw[a.seg], widthAt(r, a.s, a.seg));
    this.speedFor(a); a.v = a.gaitV;
    const tier = a.tier; a.tier = 1; a.gy = undefined;
    this._enterSeg(a, r, a.seg);
    if (a.mode === 'move') this._pose(a, 0.016, false);
    a.tier = tier; a.snap++;
    return true;
  }

  /** Player interaction. */
  talk(a) {
    if (a.pend) this.settleOne(a);
    if (this.time - (a.talkT ?? -9) < 1.5) { if (a.lastSaid && !a.talkEcho) { a.talkEcho = true; this.events.emit('npc:say', { ...a.lastSay }); } return a.lastSaid; }
    a.talkT = this.time; a.talkEcho = false;
    if (a.asleep) { this.say(a, 'sleep', true); return a.lastSaid; }
    const P = this.player || this.cam;
    const met = a.memory.filter((m) => m.kind === 'player').length;
    const night = this.hour >= 21.5 || this.hour < 6, r = this.rand();
    let kind = night && !a.p.isStaff ? 'greetNight' : 'greet';
    if (a.task?.act === 'patrol' && night) kind = 'patrol';
    else if (a.task?.act === 'sneak') kind = 'm_sneak';
    else if (!a.p.isStaff && (met || r < 0.35)) {
      const m = a.memory.slice().reverse().find((m) => LINES['m_' + m.kind]);
      kind = m && r < 0.7 ? 'm_' + m.kind : r < 0.85 ? (a.plan?.[a.bi + 1] ? 'm_next' : 'm_end') : met ? 'again' : kind;
    }
    this.say(a, kind, true);
    a.remember(this, 'player', 'Talked with a visitor', 2);
    if (!a.fl && a.mode !== 'fly') { if (a.react) this.behave.endReact(a, true); a.react = { kind: 'watch', anim: 'talk', pos: [P[0], P[1] - (this.player ? -0.4 : 1.2), P[2]], t: 4, delay: 0, on: false }; this.behave.startReact(a); if (a.seated) a.anim = 'talk'; }
    return a.lastSaid;
  }

  onGoal(g) {
    if (g.place.id !== 'quidditch_pitch' || this.lapse >= 2) return;
    let n = 0;
    for (const a of this.agents) if (a.place === g.place && a.mode === 'act' && a.task?.act === 'spectate' && !a.react && this.rand() < 0.6) { this.behave.react(a, 'cheer', [g.f.x, g.f.y + 12, g.f.z], 2.5 + this.rand() * 2, this.rand()); if (++n > 200) break; }
  }

  /** Mark an agent as being watched closely: never sped up, plans adapt to walking pace. */
  follow(a, on = true) {
    for (const o of this.agents) if (o.followed && o !== a && on) { o.followed = false; }
    if (!a) return;
    if (a.pend) this.settleOne(a);
    if (a.followed === on) return;
    a.followed = on; this.tierDirty = true;
    if (on && a.hidden && a.mode === 'act' && a.place?.room && a.task && !a.stage) { const t = a.task; a.task = null; this.assign(a, t, { instant: true }); }
    if (on && a.plan && this.squeeze > 1.3) {
      // re-plan the remainder of the day around real walking pace, keeping what is under way
      const cur = a.block, keepTask = a.task;
      const fresh = a.planDay;
      this.ensurePlan(a, true);
      if (cur && keepTask && a.bi < 0 && cur.day === fresh) {
        const j = a.plan.findIndex((b) => b.act === cur.act && b.place === cur.place && Math.abs(b.start - cur.start) < 1.5);
        if (j >= 0) { a.bi = j; a.block = a.plan[j]; keepTask.block = a.plan[j]; }
      }
    }
  }

  // ------------------------------------------------------------------ queries
  query(pos, r, fn) {
    const out = [], r2 = r * r;
    for (const a of this.agents) { if (a.hidden) continue; const dx = a.x - pos[0], dy = a.y - pos[1], dz = a.z - pos[2], d = dx * dx + dy * dy + dz * dz; if (d <= r2 && (!fn || fn(a))) out.push(a); }
    return out;
  }
  routePoints(a, max = 200) {
    const r = a.route; if (!r) return [];
    const out = [[a.x, a.y, a.z]];
    const step = Math.max(1, Math.ceil((r.n - a.seg) / max));
    for (let i = a.seg + 1; i <= r.n; i += step) out.push([r.xyz[i * 3], r.xyz[i * 3 + 1], r.xyz[i * 3 + 2]]);
    return out;
  }
}

const deckBlend = (ref, y) => { const d = ref - y; return d <= 0.8 ? y : d >= 2.4 ? ref : y + d * ((d - 0.8) / 1.6); };
const near2 = (p, X, i) => Math.abs(p[0] - X[i * 3]) < 0.1 && Math.abs(p[2] - X[i * 3 + 2]) < 0.1;
const cellKey = (x, z) => (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & 4095;

export function explode(r) {
  const pts = [{ p: [r.xyz[0], r.xyz[1], r.xyz[2]], t: r.type[0], w: 0, r: r.rooms[0], e: -1 }];
  for (let i = 0; i < r.n; i++) { const q = { p: [r.xyz[i * 3 + 3], r.xyz[i * 3 + 4], r.xyz[i * 3 + 5]], t: r.type[i], w: r.hw[i], r: r.rooms[i], e: r.ei[i], m: !!r.ok[i] }; if (r.lo[i] !== r.hw[i]) { q.wr = r.hw[i]; q.wl = r.lo[i]; } pts.push(q); }
  return pts;
}
export { STAFF_COUNT, fmtHour, blockAt };
