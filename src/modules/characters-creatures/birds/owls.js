// The owl population: persistent individuals, daily rhythm, post rounds, staging and possession.
import { buildOwl } from './owl.js';
import { BirdPoser, defaultBirdState } from './birdPose.js';
import { SPECIES, owlLook } from './owlSpecies.js';
import { owlName, TEMPERS, SPECIES_ZH } from './owlNames.js';
import { Perches } from './perches.js';
import { Mail, pickMail } from './mail.js';
import { makeFlyer, placeFlyer, steer, flapCycle } from '../core/flight.js';
import { qEuler, qMul, qRot } from '../core/rig.js';
import { LS } from '../core/shader.js';
import { rng, clamp, sat, lerp, smooth, damp, dampAngle, wrapAngle, approach, dist, TAU, PI, inHours } from '../core/util.js';

const hyp = Math.hypot;

export class Owls {
  constructor(sys, count = 320, prebuilt = {}) {
    this.sys = sys; this.ctx = sys.ctx; this.R = sys.R; this.air = sys.air;
    const ctx = this.ctx, P = (this.P = ctx.plan);
    this.rand = rng('owls-of-hogwarts');
    this.models = {};
    this.owls = []; this.byId = new Map();
    this.time = 0; this.activity = 1; this.logs = new Map();
    this.owlery = P.room('owlery'); this.hall = P.room('great_hall');
    this.home = [this.owlery.center[0], this.owlery.y + 6, this.owlery.center[1]];
    this.perches = new Perches(ctx, this.air);
    this.mail = new Mail(this.R);
    this.count0 = count;
    this.queue = []; // delayed launches
    this.lastPost = -1e9; this.postDay = -1;
    this.stats = { delivered: 0, flights: 0, visible: 0, flown: 0, relocated: 0 };
    this.followed = undefined; this.tracked = null; this.trackedT = 0; this.muster = null;
    this.soundT = 0;
    this.maxDist = 700;

    // species allocation
    const kinds = Object.keys(SPECIES), alloc = [];
    for (const k of kinds) for (let i = 0; i < Math.round(SPECIES[k].share * count); i++) alloc.push(k);
    while (alloc.length < count) alloc.push('tawny');
    alloc.length = count;
    for (let i = alloc.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [alloc[i], alloc[j]] = [alloc[j], alloc[i]]; }
    // lead with a handsome mix so low ids are good picks
    ['snowy', 'barn', 'eagle', 'tawny', 'screech', 'brown'].forEach((k, i) => { const j = alloc.indexOf(k, i); if (j > i) [alloc[i], alloc[j]] = [alloc[j], alloc[i]]; });
    for (const k of kinds) {
      const M = prebuilt[k] || buildOwl(k);
      const n = alloc.filter((a) => a === k).length;
      M.herd = this.R.herd('owl_' + k, M.geos.map((geo, i) => ({ geo, distance: [6.5, 28, this.maxDist][i] })), { capacity: n + 12, bones: M.skel.count, texPerM: 5000, shadowDistance: 35, pad: 0.4 });
      M.poser = new BirdPoser(M.rig);
      // baked cycles for distant fliers
      const bake = (s) => { const a = new Float32Array(M.skel.count * 12); M.poser.solve({ ...defaultBirdState(), tail: 0.55, ...s }).write(a, 0); return a; };
      M.cyc = [0, 1].map((carry) => Array.from({ length: 16 }, (_, i) => bake({ flap: 0.85, phase: (i / 16) * TAU, carry })));
      M.glide = [0, 1].map((carry) => bake({ carry }));
      this.models[k] = M;
    }
    this.alloc = alloc;
    this.findHaunts();
  }

  start() {
    this.perches.build(this.count0);
    const roosts = this.perches.roosts.filter((p) => p.kind === 'roost');
    const sills = this.perches.roosts.filter((p) => p.kind === 'sill');
    // bigger owls prefer sturdier, higher or lower? just spread; keep ~8% living wild on the roofs
    let ri = 0;
    this.alloc.forEach((k, i) => {
      const o = this.create(k, i);
      let home = null;
      if (i % 23 === 5 && sills.length) home = sills.find((s) => !s.owner) || null;
      if (!home && (i % 12 !== 7) && ri < roosts.length) home = roosts[ri++];
      if (!home) home = this.perches.freeNear(this.perches.outdoor, this.home[0] + 80, 120, this.home[2] - 20, 260) || roosts[ri++] || this.perches.outdoor.find((p) => !p.owner);
      if (!home) home = this.perches.add({ pos: [this.home[0] + this.rand.sym(5), this.owlery.y, this.home[2] + this.rand.sym(5)], yaw: this.rand() * TAU, room: 'owlery', kind: 'floor' });
      home.owner = o; o.home = home;
    });
    this.settle();
  }

  /** Interiors may stream the owlery in later and publish roost anchors then. */
  adoptLatePerches() {
    const fresh = this.perches.poll();
    if (!fresh) return;
    let i = 0;
    for (const o of this.owls) {
      if (o.temp || !o.home?.dead) continue;
      const p = fresh[i++ % fresh.length];
      const was = o.perch === o.home;
      o.home = p; p.owner = o;
      if (was && this.isTracked(o)) { o.perch = null; o.mode = 'fly'; o.f.speed = 3; o.st.perch = 0; o.st.fold = 0; this.goPerch(o, p, 'home', 'approaching'); }
      else if (was) this.sit(o, p);
      else if (o.claim?.dead) { o.claim = null; if (o.mode === 'fly') this.goHome(o); }
    }
  }

  create(kind, i, o = {}) {
    const R = this.rand, D = SPECIES[kind], M = this.models[kind];
    const temper = R.pick(TEMPERS);
    const tb = { placid: [-0.2, 0], curious: [0.1, 0.25], aloof: [-0.1, -0.1], restless: [0.35, 0.1], dignified: [-0.15, 0.2], skittish: [0.2, -0.4], affectionate: [0, 0.35], grumpy: [-0.1, 0.1] }[temper];
    const scale = D.size * R.range(0.9, 1.1) * (o.scale || 1);
    const nm = owlName(R, i);
    const owl = {
      id: o.id ?? i, kind: 'owl', species: kind, D, M, name: nm.name, nameZh: nm.nameZh, temper, scale,
      energy: sat(D.energy + tb[0] + R.sym(0.2)), bold: sat(D.bold + tb[1] + R.sym(0.2)), night: sat(D.night + R.sym(0.2)),
      shift: R.sym(0.8), courier: R() < ({ snowy: 0.95, eagle: 0.85, barn: 0.75, brown: 0.55, tawny: 0.4, screech: 0.15 }[kind] ?? 0.55),
      look: this.R.allocLook(owlLook(kind, R, o.morph, M.rig)),
      f: makeFlyer({ cruise: D.speed * R.range(0.9, 1.12), turn: 1.7 / Math.sqrt(scale) * R.range(0.9, 1.15), flapHz: D.flapHz * R.range(0.92, 1.08), agility: R.range(0.85, 1.2), clear: 5, margin: 5, glideBias: 0.45 + scale * 0.2 }),
      st: defaultBirdState(), mode: 'perched', state: 'roosting', task: 'rest', legs: [], leg: null, t: 0, think: R() * 5,
      perch: null, home: null, room: null, carry: null, yaw: 0,
      idle: 'sit', idleT: R() * 4, lookYaw: 0, lookPitch: 0, lookRoll: 0, lookT: 0, blinkT: R() * 4, blink: 0,
      acc: 0, tier: 0, cache: null, cacheT: 0, wet: 0, ctrl: null, temp: !!o.temp, seed: R() * 100, script: null,
    };
    owl.f.seed = owl.seed;
    this.owls.push(owl); this.byId.set(owl.id, owl);
    return owl;
  }
  remove(o) {
    this.dropPerch(o);
    const i = this.owls.indexOf(o); if (i >= 0) this.owls.splice(i, 1);
    this.byId.delete(o.id); this.R.freeLook(o.look);
  }

  findHaunts() {
    const P = this.P, air = this.air, G = P.grounds;
    const g = (x, z, h) => [x, air.ground(x, z) + h, z];
    this.towers = P.buildings.filter((b) => b.kind === 'tower' && b.tier !== 'minor' && !b.underground).map((b) => ({ id: b.id, x: b.center[0], z: b.center[1], r: (b.radius || Math.max(...b.size) / 2), top: b.topY, apex: b.apexY }));
    this.fields = [
      { c: g(G.front_lawn.center[0], G.front_lawn.center[1], 14), r: 90 }, { c: g(-330, -120, 14), r: 110 }, { c: g(-420, -330, 16), r: 120 },
      { c: g(G.flying_lawn.center[0], G.flying_lawn.center[1], 14), r: 90 }, { c: g(-150, -380, 16), r: 130 }, { c: g(-560, -60, 18), r: 90 },
      { c: g(250, -180, 16), r: 90 }, { c: g(-300, 60, 12), r: 80 },
    ];
    const po = P.village.landmarks.post_office;
    this.far = [{ id: 'hogsmeade', c: g(po[0], po[1], 25) }, { id: 'station', c: g(P.station.center[0], P.station.center[1], 25) }, { id: 'beyond', c: g(900, -900, 60) }, { id: 'west', c: g(-900, 250, 60) }];
    this.castleC = P.anchor('castle_center').pos;
  }

  // ------------------------------------------------------------------ following
  /** Mark one owl as followed (null clears). A followed owl is never relocated or rescaled. */
  follow(id) {
    const o = id === null || id === undefined ? null : this.byId.get(id) ?? this.byId.get(+id);
    this.followed = o ? o.id : undefined;
    if (o) { o.acc = 0; o.cacheT = 0; }
    return !!o || id === null || id === undefined;
  }
  isTracked(o) { return !!o.ctrl || o.id === this.followed || o.id === this.tracked || this.logs.has(o.id); }
  /** Someone polling the same single owl over successive steps is tracking it. */
  polled(o) {
    if (o.temp || o.ctrl || o.task === 'flyby') return;
    const now = this.time;
    if (o.pollT === now) return;
    // a burst over many owls within one step is a survey, not tracking
    if (this.pollStep !== now) { this.pollStep = now; this.pollBurst = 0; }
    if (++this.pollBurst > 3) { this.surveyT = now; this.tracked = null; return; }
    o.pollN = o.pollT !== undefined && now - o.pollT < 12 && now >= o.pollT ? o.pollN + 1 : 1;
    o.pollT = now;
    if (o.id === this.tracked) { this.trackedT = now; return; }
    if (o.pollN >= 3 && !(now - (this.surveyT ?? -99) < 1.5)) {
      const cur = this.tracked !== null ? this.byId.get(this.tracked) : null;
      if (!cur || now - this.trackedT > 1) { this.tracked = o.id; this.trackedT = now; o.cacheT = 0; }
    }
  }
  scanPolls() { if (this.tracked !== null && this.time - this.trackedT > 12) this.tracked = null; }

  // ------------------------------------------------------------------ helpers
  setState(o, s) {
    if (o.state === s) return;
    o.state = s;
    const L = this.logs.get(o.id);
    if (L) L.push({ t: +this.time.toFixed(1), time: this.ctx.world.timeString, state: s, task: o.task, pos: [o.f.x, o.f.y, o.f.z].map(Math.round), room: o.room, carry: o.carry });
  }
  dropPerch(o) { if (o.perch) this.perches.release(o.perch, o); if (o.claim) this.perches.release(o.claim, o); o.perch = null; o.claim = null; }
  standY(o) { return o.M.rig.stand * o.scale; }
  sit(o, p) {
    this.dropPerch(o);
    this.perches.claim(p, o); o.perch = p; o.room = p.room; o.mode = 'perched'; o.legs = []; o.leg = null; o.t = 0;
    o.yaw = p.yaw + (p.kind === 'roost' ? 0 : 0);
    const f = o.f; f.x = p.pos[0]; f.y = p.pos[1] + this.standY(o); f.z = p.pos[2]; f.vx = f.vy = f.vz = 0; f.speed = 0; f.yaw = o.yaw; f.pitch = f.roll = f.turn = 0; f.flap = 0; f.dive = 0;
    Object.assign(o.st, { perch: 1, fold: 1, flap: 0, flare: 0, legs: 0, sweep: 0, tail: 0.1, bank: 0, carry: 0, bodyPitch: 0, stretchL: 0, stretchR: 0 });
    o.cacheT = 0;
  }
  launchAt(o, p, yaw, speed, room = null) {
    this.dropPerch(o);
    placeFlyer(o.f, p, yaw, speed ?? o.f.cruise);
    o.mode = 'fly'; o.room = room; o.legs = []; o.leg = null; o.t = 0; o.yaw = yaw;
    Object.assign(o.st, { perch: 0, fold: 0, flare: 0, legs: 0, sweep: 0, tail: 0.6, crouch: 0, lean: 0, stretchL: 0, stretchR: 0, headYaw: 0, headPitch: 0, headRoll: 0, blink: 0 });
  }
  sound(name, o, vol = 0.6, range = 60) {
    if (this.soundT > 0) return;
    const c = this.ctx.camera.position;
    if (hyp(o.f.x - c[0], o.f.y - c[1], o.f.z - c[2]) > range) return;
    this.soundT = 0.35 + Math.random() * 0.5;
    this.ctx.events.emit('audio:play', { name, position: [o.f.x, o.f.y, o.f.z], volume: vol });
  }

  /** Fraction of the population that wants to be airborne. */
  wakefulness(o) {
    const W = this.ctx.world, h = (W.hour + o.shift + 24) % 24;
    const night = W.night;
    // owls wake at dusk; a few fly by day. Couriers are busier in the morning.
    let a = lerp(0.05 + (1 - o.night) * 0.12, 0.3, night);
    if (inHours(h, 6.5, 9.5) && o.courier) a = Math.max(a, 0.16);
    const dusk = 1 - Math.abs(night - 0.5) * 2; a += dusk * 0.12;
    a *= 0.5 + o.energy;
    const w = W.weather; a *= 1 - 0.75 * sat(w.storm + w.rain * 0.4 + Math.max(0, w.wind - 0.9));
    return sat(a * this.activity);
  }

  // ------------------------------------------------------------------ tasks
  run(o, task, legs) {
    o.task = task; o.legs = legs; o.leg = null; o.taskT = 0;
    if (o.room && legs[0] && !legs[0].inside && legs[0].t !== 'exit') {
      const g = this.pickGate(o.room, o, legs[0].p || legs[0].c);
      if (g) o.legs.unshift({ t: 'exit', g });
    }
    if (o.mode === 'perched') this.takeoff(o);
    else if (o.mode === 'land') { o.mode = 'fly'; }
    this.next(o);
  }
  next(o) {
    o.leg = o.legs.shift() || null; o.legT = 0;
    if (o.leg?.state) this.setState(o, o.leg.state);
    if (o.leg?.init) o.leg.init(o, o.leg);
  }
  pickGate(room, o, toward) {
    const G = this.perches.gates[room]; if (!G || !G.length) return null;
    let best = null, bs = 1e9;
    for (const g of G) {
      let s = hyp(g.mid[0] - o.f.x, g.mid[2] - o.f.z) * 0.5 + Math.random() * 8 + Math.max(0, g.busy - this.time) * 10;
      if (toward) s += hyp(g.far[0] - toward[0], g.far[2] - toward[2]) * 0.3;
      if (s < bs) { bs = s; best = g; }
    }
    best.busy = Math.max(best.busy, this.time) + 0.6;
    return best;
  }
  takeoff(o) {
    const p = o.perch;
    o.from = p; this.dropPerch(o);
    o.mode = 'takeoff'; o.t = 0; o.f.yaw = o.yaw; o.f.speed = 0; o.f.flap = 0.3; o.f.phase = 0.3;
    o.idle = 'sit'; this.stats.flights++;
    this.setState(o, 'takeoff');
    this.sound('wings', o, 0.5, 25);
  }
  goHome(o, state = 'returning') {
    let p = o.home;
    if (!p || (p.taken && p.taken !== o)) p = this.perches.freeNear(this.perches.roosts, ...this.home) || this.perches.outdoor.find((q) => !q.taken);
    if (!p) return this.taskRoam(o);
    this.goPerch(o, p, 'home', state);
  }
  goPerch(o, p, task = 'perch', state = 'cruising') {
    if (o.claim) this.perches.release(o.claim, o);
    const legs = [];
    if (p.room && p.room !== o.room) {
      const g = this.pickGate(p.room, o, [o.f.x, o.f.y, o.f.z]);
      if (!g) { p = this.perches.freeNear(this.perches.outdoor, o.f.x, o.f.y, o.f.z) ; if (!p) return this.taskRoam(o); }
      else legs.push(...this.route(o, g.far, state), { t: 'enter', g, state: 'approaching' });
    } else if (!p.room) legs.push(...this.route(o, [p.pos[0], p.pos[1] + 6, p.pos[2]], state));
    legs.push({ t: 'land', perch: p, inside: !!p.room, state: 'approaching' });
    this.run(o, task, legs);
    o.claim = this.perches.claim(p, o);
  }
  /** Long hops get a loose intermediate waypoint so paths bow naturally and clear the castle mass. */
  route(o, p, state) {
    const a = [o.f.x, o.f.y, o.f.z], d = hyp(p[0] - a[0], p[2] - a[2]);
    const legs = [];
    if (d > 160) {
      const n = Math.min(3, Math.floor(d / 160));
      const nx = -(p[2] - a[2]) / d, nz = (p[0] - a[0]) / d, bow = (Math.random() - 0.5) * 0.35 * d;
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 1), k = Math.sin(t * PI) * bow;
        const x = lerp(a[0], p[0], t) + nx * k, z = lerp(a[2], p[2], t) + nz * k;
        const y = Math.max(lerp(a[1], p[1], t), this.air.ceiling(x, z) + 18, this.air.ground(x, z) + 25);
        legs.push({ t: 'goto', p: [x, y, z], r: 30, state });
      }
    } else if (d > 40 && !this.air.clear(a, p, 2) && Math.random() < 0.5) {
      // sometimes climb over rather than thread through
      const m = [(a[0] + p[0]) / 2, 0, (a[2] + p[2]) / 2]; m[1] = Math.max(a[1], p[1], this.air.maxAlong(a, p) + 8);
      if (m[1] - Math.max(a[1], p[1]) < 45) legs.push({ t: 'goto', p: m, r: 14, state });
    }
    legs.push({ t: 'goto', p, r: d > 160 ? 12 : 8, state, soft: true });
    return legs;
  }

  taskRoam(o) {
    // weave between towers
    const legs = [], n = 3 + ((Math.random() * 4) | 0);
    let cur = [o.f.x, o.f.y, o.f.z];
    for (let i = 0; i < n; i++) {
      let best = null;
      for (let k = 0; k < 8; k++) {
        const T = this.towers[(Math.random() * this.towers.length) | 0], d = hyp(T.x - cur[0], T.z - cur[2]);
        if (d < 40 || d > 220) continue;
        const a = Math.random() * TAU, r = T.r + 10 + Math.random() * 14;
        const p = [T.x + Math.cos(a) * r, T.top - 25 + Math.random() * 45, T.z + Math.sin(a) * r];
        if (this.air.dist(...p) < 8) continue;
        best = p; break;
      }
      if (!best) continue;
      const diveDown = i > 0 && cur[1] - best[1] > -5 && Math.random() < 0.18 + o.energy * 0.2;
      if (diveDown) {
        const q = [best[0], Math.max(this.air.ceiling(best[0], best[2]) + 10, best[1] - 40), best[2]];
        if (this.air.dist(...q) > 8 && cur[1] - q[1] > 20) { legs.push({ t: 'goto', p: q, r: 10, state: 'diving', dive: true }); cur = q; continue; }
      }
      legs.push({ t: 'goto', p: best, r: 14, state: 'roaming' }); cur = best;
    }
    if (Math.random() < 0.5) { const T = Math.random() < 0.5 ? { x: this.home[0], z: this.home[2], r: 10, top: this.home[1] + 10 } : this.towers[(Math.random() * this.towers.length) | 0]; legs.push({ t: 'orbit', c: [T.x, T.top + 5 + Math.random() * 15, T.z], r: T.r + 16 + Math.random() * 15, dur: 10 + Math.random() * 20, dir: Math.random() < 0.5 ? 1 : -1, state: 'circling' }); }
    if (!legs.length) legs.push({ t: 'orbit', c: [this.home[0], this.home[1] + 15, this.home[2]], r: 30, dur: 15, dir: 1, state: 'circling' });
    this.run(o, 'roam', legs);
  }
  taskHunt(o) {
    const F = this.fields[(Math.random() * this.fields.length) | 0];
    const c = [F.c[0] + (Math.random() - 0.5) * F.r, 0, F.c[2] + (Math.random() - 0.5) * F.r]; c[1] = this.air.ground(c[0], c[2]) + 12;
    const legs = this.route(o, [c[0], c[1] + 10, c[2]], 'outbound');
    legs.push({ t: 'quarter', c, r: F.r * 0.7, dur: 30 + Math.random() * 40, state: 'hunting' });
    this.run(o, 'hunt', legs);
  }
  taskPost(o) {
    // carry a letter out to the village or beyond and come back later
    const F0 = this.far[(Math.random() * this.far.length) | 0];
    o.carry = pickMail();
    // turn back at the edge of the grounds' horizon rather than crossing the whole map
    const dx = F0.c[0] - this.home[0], dz = F0.c[2] - this.home[2], dl = hyp(dx, dz), L = Math.min(dl, 380 + Math.random() * 200);
    const F = { c: [this.home[0] + (dx / dl) * L, 0, this.home[2] + (dz / dl) * L] }; F.c[1] = this.air.ceiling(F.c[0], F.c[2]) + 30;
    const legs = this.route(o, F.c, 'delivering');
    legs.push({ t: 'call', fn: () => { o.carry = Math.random() < 0.5 ? pickMail() : null; } });
    legs.push({ t: 'orbit', c: F.c, r: 30, dur: 8 + Math.random() * 15, dir: 1, state: 'circling' });
    this.run(o, 'post', legs);
  }
  taskVisit(o) {
    const p = this.perches.freeNear(this.perches.outdoor, o.f.x, o.f.y, o.f.z, 350, (q) => !q.owner || q.owner === o);
    if (!p) return this.taskRoam(o);
    this.goPerch(o, p, 'visit', 'cruising');
  }
  taskStairs(o) {
    const g = this.perches.gates.stair_well?.[0], r = this.P.room('stair_well');
    if (!g || !r) return this.taskRoam(o);
    const c = [r.center[0], 0, r.center[1]], lo = r.y + 15 + Math.random() * 20;
    const legs = [...this.route(o, g.far, 'cruising'), { t: 'enter', g, state: 'approaching' },
      { t: 'spiral', c, r: 6, y0: g.mid[1] - 5, y1: lo, dur: 14, inside: true, state: 'diving' },
      { t: 'spiral', c, r: 6.5, y0: lo, y1: g.mid[1] - 4, dur: 26, inside: true, state: 'circling' }, { t: 'exit', g }];
    this.run(o, 'stairs', legs);
  }

  /** Closed-loop regulation: compare the airborne fraction with the desired one. */
  regulate() {
    let air = 0, want = 0, n = 0;
    for (const o of this.owls) { if (o.temp || o.ctrl || o.task === 'deliver' || o.task === 'flyby') continue; n++; want += this.wakefulness(o); if (o.mode !== 'perched') air++; }
    this.want = want / Math.max(1, n); this.aloft = air / Math.max(1, n);
    this.gain = clamp(Math.exp((this.want - this.aloft) / Math.max(0.03, this.want) * 2.5), 0.05, 6);
  }
  decide(o) {
    const w = this.wakefulness(o), gain = this.gain ?? 1;
    if (o.script) return this.decideScript(o);
    if (o.pendingPost) { if (o.mode === 'fly') { const f = o.f; o.leg = { t: 'orbit', c: [f.x, f.y, f.z], r: 20, dur: 5, dir: 1, state: 'circling' }; o.legT = 0; } return; }
    if (o.mode === 'perched') {
      const away = o.perch !== o.home;
      if (away) { if (Math.random() < 0.5 + (1 - w) * 0.5) return Math.random() < w * Math.min(1.5, gain) ? this.choose(o) : this.goHome(o); o.think = 10 + Math.random() * 20; return; }
      // expected airborne stint ~70 s; choose launch probability to approach fraction w
      const slot = 6, p = (w / Math.max(0.05, 1 - w)) * (slot / 110) * gain;
      if (Math.random() < p) return this.choose(o);
      o.think = slot * (0.6 + Math.random() * 0.8);
      return;
    }
    // finished a task in the air
    if (o.task === 'muster') { if (this.muster && this.time < this.muster.until) return this.holdNear(o); o.task = 'home'; }
    if (o.carry && o.task !== 'post') o.carry = null;
    if (o.task === 'post' || o.task === 'deliver') { if (o.task === 'deliver' && Math.random() < 0.15) return this.taskRoam(o); o.carry = o.task === 'post' ? o.carry : null; return this.goHome(o); }
    if (Math.random() < Math.min(0.85, w * 1.2 * gain)) return this.choose(o);
    this.goHome(o);
  }
  choose(o) {
    const W = this.ctx.world, r = Math.random(), night = W.night > 0.5;
    if (night) { if (r < 0.5) return this.taskHunt(o); if (r < 0.68) return this.taskRoam(o); if (r < 0.86) return this.taskVisit(o); if (r < 0.97 || !o.courier) return o.courier ? this.taskPost(o) : this.taskRoam(o); return this.taskStairs(o); }
    if (o.courier && r < 0.3) return this.taskPost(o);
    if (r < 0.68) return this.taskRoam(o);
    if (r < 0.93) return this.taskVisit(o);
    if (r < 0.96) return this.taskStairs(o);
    return this.taskHunt(o);
  }

  // ------------------------------------------------------------------ delivery
  recipients(room, n) {
    const out = [], S = this.ctx.services;
    try {
      if (room.id === 'great_hall') for (const r of S.get('npcs')?.postRecipients?.(n) || []) if (r?.position) out.push({ id: r.id, p: r.position.slice(), npc: true });
    } catch {}
    if (out.length < n) {
      let seats = [];
      try { seats = S.get('interiors')?.getSeats?.(room.id) || []; if (!seats.length) seats = S.get('halls')?.getSeats?.(room.id) || []; } catch {}
      for (let i = 0; seats.length && out.length < n && i < n * 2; i++) { const s = seats[(Math.random() * seats.length) | 0]; if (s?.pos) out.push({ p: [s.pos[0], s.pos[1] + 1.1, s.pos[2]] }); }
    }
    const T = room.layout?.tables;
    while (out.length < n) {
      if (T?.length) { const t = T[(Math.random() * T.length) | 0], u = Math.random(); out.push({ p: [lerp(t.from[0], t.to[0], u) + (Math.random() - 0.5), t.from[1] + 0.85, lerp(t.from[2], t.to[2], u)], table: true }); }
      else { const p = this.P.pointInRoom(room, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2); out.push({ p: [p[0], p[1] + 0.9, p[2]] }); }
    }
    return out;
  }

  deliver(e = {}) {
    let room = this.P.room(e.room || 'great_hall') || this.hall;
    let n = clamp(Math.round(e.count ?? 60), 1, 200);
    // a single letter for one named student or one spot
    let one = null;
    const who = e.npc ?? e.npcId ?? e.recipient ?? e.to;
    if (who !== undefined && who !== null) { try { const a = this.ctx.services.get('npcs')?.get?.(who); if (a?.position) { one = { id: who, p: [a.position[0], a.position[1] + 1.1, a.position[2]] }; if (a.room && this.P.room(a.room)) room = this.P.room(a.room); } } catch {} }
    else if (toV(e.position || e.target)) { const p = toV(e.position || e.target); one = { p }; const r = this.P.roomAt(p[0], p[1] + 0.5, p[2]); if (r) room = r; }
    if (one) n = 1;
    if (e.source === 'npcs' || e.source === 'creatures') {
      if (this.time - this.lastPost < 120 && this.lastPostRoom === room.id) return 0;
      if (room === this.hall) n = Math.max(n, 90);
    }
    if (e.source === 'creatures' && e.pre === undefined) { this.selfEmit = true; try { this.ctx.events.emit('owl:deliver', { room: room.id, count: n, source: 'creatures' }); } finally { this.selfEmit = false; } }
    this.lastPost = this.time; this.lastPostRoom = room.id;
    const gates = this.perches.gates[room.id];
    const rec = one ? [one] : this.recipients(room, n);
    // When someone is watching from inside the hall, let a good share of the post come down near them.
    const focus = one ? null : this.hallFocus(room);
    if (focus) {
      const near = rec.filter((r) => hyp(r.p[0] - focus[0], r.p[2] - focus[2]) < 22);
      const T = room.layout?.tables;
      for (let i = 0; i < rec.length; i++) {
        if (Math.random() > 0.45) continue;
        if (near.length > 3 && Math.random() < 0.6) { rec[i] = { ...near[(Math.random() * near.length) | 0] }; continue; }
        if (T?.length) { const t = T[(Math.random() * T.length) | 0], z = clamp(focus[2] + (Math.random() - 0.5) * 34, Math.min(t.from[2], t.to[2]), Math.max(t.from[2], t.to[2])); rec[i] = { p: [t.from[0] + (Math.random() - 0.5), t.from[1] + 0.85, z], table: true }; }
      }
    }
    // The daily post flies in for real; requested and staged deliveries arrive at once.
    const natural = e.pre === undefined && (e.natural ?? (e.staged !== undefined ? !e.staged : e.source === 'creatures' || e.source === 'npcs'));
    const pool = this.owls.filter((o) => !o.temp && !o.script && o.task !== 'deliver' && o.task !== 'flyby' && !(natural && o.task === 'summon') && !this.isTracked(o));
    const gc = gates?.[0]?.far;
    const rank = (o) => (o.courier ? 0 : 1000) + ((o.seed * 7 + this.time) % 1) * 60 + (natural && gc ? (o.task === 'muster' ? -2000 : Math.min(600, hyp(o.f.x - gc[0], o.f.z - gc[2]))) : 0);
    const keyed = pool.map((o) => [rank(o), o]).sort((a, b) => a[0] - b[0]);
    const chosen = keyed.slice(0, n).map((k) => k[1]);
    if (natural) this.muster = null;
    const spread = e.spread ?? clamp(n * 0.2, 3, 14);
    chosen.forEach((o, i) => {
      const delay = (i / chosen.length) * spread + Math.random() * 0.8;
      if (!gates) { // no way in: bring it to the nearest outside perch area instead
        this.queue.push({ at: this.time + delay, fn: () => { if (!o.ctrl) this.taskPost(o); } }); return;
      }
      let g = gates[(i * 5 + ((Math.random() * 3) | 0)) % gates.length];
      if (natural) g = this.nearGate(gates, o);
      const was = o.task; o.task = 'deliver'; o.pendingPost = !!natural;
      this.queue.push({ at: this.time + delay * 0.75, o, fn: () => { o.pendingPost = false; if (o.ctrl || (natural && o.task !== 'deliver')) return; if (this.isTracked(o) && !natural) { o.task = was; return; } this.startDelivery(o, room, g, rec[i], { pre: e.pre, natural, focus, lead: i === 0 ? 0 : 0.5 + Math.random() * 2.5 }); } });
    });
    return chosen.length;
  }
  nearGate(gates, o) {
    let best = gates[0], bs = 1e9;
    for (const g of gates) { const s = hyp(g.far[0] - o.f.x, g.far[2] - o.f.z) + Math.random() * 50; if (s < bs) { bs = s; best = g; } }
    return best;
  }
  /** Ahead of breakfast, couriers leave their roosts and gather in the sky outside the hall. */
  startMuster(n, secs) {
    const gates = this.perches.gates.great_hall; if (!gates?.length) return;
    const gc = gates[0].far;
    const pool = this.owls.filter((o) => o.courier && !o.temp && !o.script && !this.isTracked(o) && (o.task === 'rest' || o.task === 'roam' || o.task === 'visit' || o.task === 'home' || o.task === 'hunt'));
    pool.sort((a, b) => hyp(a.f.x - gc[0], a.f.z - gc[2]) - hyp(b.f.x - gc[0], b.f.z - gc[2]));
    const M = (this.muster = { until: this.time + secs + 40, day: this.ctx.world.day });
    if (pool.length < n) for (const o of this.owls) if (!o.courier && !o.temp && !o.script && !this.isTracked(o) && o.task === 'rest' && pool.length < n) pool.push(o);
    for (const o of pool.slice(0, n)) {
      const eta = hyp(o.f.x - gc[0], o.f.z - gc[2]) / (o.f.cruise * 1.3) + 8;
      const delay = Math.max(0, secs - eta - 6) * Math.random() + Math.random() * 4;
      this.queue.push({ at: this.time + delay, fn: () => {
        if (this.muster !== M || o.ctrl || o.task === 'deliver' || o.task === 'flyby' || o.task === 'summon' || o.mode === 'land') return;
        o.carry = pickMail(); o.stay = 0; if (o.claim) { this.perches.release(o.claim, o); o.claim = null; }
        this.holdNear(o);
      } });
    }
  }
  holdNear(o) {
    const gates = this.perches.gates.great_hall, g = this.nearGate(gates, o);
    const out = 45 + (o.seed % 1) * 40, side = ((o.seed * 3.1) % 1 - 0.5) * 70;
    const c = [g.far[0] + g.n[0] * out - g.n[2] * side, 0, g.far[2] + g.n[2] * out + g.n[0] * side];
    c[1] = Math.max(g.far[1] + 18 + (o.seed % 7) * 3, this.air.ceiling(c[0], c[2]) + 14);
    const legs = hyp(c[0] - o.f.x, c[2] - o.f.z) > 50 ? this.route(o, c, 'inbound') : [];
    for (const l of legs) { l.speed = 1.3; l.r = Math.max(l.r, 20); }
    legs.push({ t: 'orbit', c, r: 18 + (o.seed % 5) * 3, dur: 12, dir: o.seed % 2 < 1 ? 1 : -1, state: 'circling' });
    this.run(o, 'muster', legs);
  }

  /** The stretch of a big room the observer is looking at, or null. */
  hallFocus(room) {
    if (room.height <= 15) return null;
    const cam = this.ctx.camera, c = cam.position, b = room.bounds;
    if (c[0] < b.min[0] - 2 || c[0] > b.max[0] + 2 || c[2] < b.min[2] - 2 || c[2] > b.max[2] + 2 || c[1] < room.y - 2 || c[1] > room.y + room.height) return null;
    return this.clampRoom(room, [c[0] + cam.forward[0] * 20, room.y + 3, c[2] + cam.forward[2] * 20], 4);
  }
  startDelivery(o, room, g, rc, opt = {}) {
    if (o.ctrl || !this.byId.has(o.id)) return;
    const f = o.f, dGate = hyp(f.x - g.far[0], f.y - g.far[1], f.z - g.far[2]);
    const cam = this.ctx.camera.position, camD = hyp(f.x - cam[0], f.y - cam[1], f.z - cam[2]);
    const inView = camD < 250 && !(o.room === 'owlery' && this.ctx.world.interiorRoom !== 'owlery');
    let direct = false, move = false, reach = 0;
    if (this.isTracked(o)) move = false;
    else if (opt.natural) {
      // fly the whole way; only a courier stranded far off and unseen is brought within reach
      const stuck = o.room && o.room !== room.id && !this.perches.gates[o.room]?.length;
      move = stuck || (dGate > 420 && !inView); reach = 160;
    } else move = opt.pre !== undefined || ((!inView || dGate > 60) && !(o.mode === 'fly' && dGate < 50 && !o.room));
    if (move) {
      // join the inbound stream that drops over the roofs into the approach corridor
      const lead = opt.lead || 0, back = reach + 4 + lead * 7 + Math.random() * 6, side = (Math.random() - 0.5) * (10 + lead * 6 + reach * 0.5);
      const p = [g.far[0] + g.n[0] * back - g.n[2] * side, g.far[1] + 3 + lead * 5 + Math.random() * 4 + reach * 0.2, g.far[2] + g.n[2] * back + g.n[0] * side];
      p[1] = Math.max(p[1], this.air.maxAlong(p, g.far) + 5);
      direct = !reach && this.air.clear(p, g.far, 1);
      this.launchAt(o, p, Math.atan2(g.far[0] - p[0], g.far[2] - p[2]), f.cruise);
      f.pitch = reach ? 0 : -0.4;
      this.stats.relocated++;
    } else this.stats.flown++;
    if (opt.natural) { o.stay = 0; if (o.claim) { this.perches.release(o.claim, o); o.claim = null; } }
    o.carry = (opt.natural && o.carry) || pickMail();
    const top = Math.min(room.y + room.height - 6, (room.ceiling?.springY ?? room.y + room.height) - 2);
    const rnd = (h0, h1) => { const p = this.P.pointInRoom(room, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.6); p[1] = Math.min(top, room.y + lerp(h0, h1, Math.random())); return p; };
    const big = room.height > 15;
    const legs = [];
    if (o.room !== room.id) {
      const far = hyp(f.x - g.far[0], f.z - g.far[2]);
      const way = far > (opt.natural ? 90 : 160) ? this.route(o, g.far, 'delivering') : [];
      if (opt.natural) {
        for (const l of way) l.speed = 1.35;
        // come in from the open side of the wall
        if (way.length) { const a = [g.far[0] + g.n[0] * 30, g.far[1] + 14, g.far[2] + g.n[2] * 30]; a[1] = Math.max(a[1], this.air.ceiling(a[0], a[2]) + 8); way[way.length - 1] = { t: 'goto', p: a, r: 14, state: 'delivering', speed: 1.3, soft: true }; }
      }
      legs.push(...way, { t: 'enter', g, state: 'delivering', direct, hurry: opt.natural ? 1.3 : 1 });
    }
    const loops = big ? 1 + ((Math.random() * 2.4) | 0) : 0;
    const TB = big ? room.layout?.tables : null;
    if (TB?.length) {
      // drop out of the rafters and sweep low along the aisles, beneath the candles
      const z0 = Math.min(...TB.map((t) => Math.min(t.from[2], t.to[2]))), z1 = Math.max(...TB.map((t) => Math.max(t.from[2], t.to[2])));
      const xs = TB.map((t) => t.from[0]).sort((a, b) => a - b), aisles = [xs[0] - 3, ...xs.slice(1).map((x, i) => (x + xs[i]) / 2), xs[xs.length - 1] + 3];
      const low = (x, z, h0 = 2.4, h1 = 3.8) => [x + (Math.random() - 0.5) * 1.6, room.y + lerp(h0, h1, Math.random()), clamp(z, z0 - 5, z1 + 4)];
      const fz = opt.focus && Math.random() < 0.6 ? opt.focus[2] : null;
      let z = g.in[2] + (Math.random() - 0.5) * 20, dir = rc.p[2] > z ? -1 : 1;
      if (Math.abs(rc.p[2] - z) < 15) dir = z > (z0 + z1) / 2 ? -1 : 1;
      if (fz !== null) { dir = fz > g.in[2] ? 1 : -1; z = lerp(g.in[2], fz, 0.5) - dir * 18; }
      const n = 2 + ((Math.random() * 2.5) | 0);
      for (let i = 0; i < n; i++) {
        z += dir * (16 + Math.random() * 14);
        if (fz !== null && Math.abs(z - fz) > 24) { dir = z > fz ? -1 : 1; z = fz - dir * (8 + Math.random() * 14); }
        if (z < z0 - 5 || z > z1 + 4) { dir = -dir; z = clamp(z, z0 - 5, z1 + 4) + dir * 8; }
        const x = aisles[1 + ((Math.random() * (aisles.length - 2)) | 0)] ?? aisles[0];
        legs.push({ t: 'goto', p: i === 0 ? low(x, z, 4, 7) : low(x, z), r: 4, inside: true, state: 'delivering', speed: 0.85, timeout: 9, dive: i === 0 });
      }
      const back = rc.p[2] > z ? -1 : 1;
      legs.push({ t: 'goto', p: low(rc.p[0], rc.p[2] + back * 9, 2.6, 3.2), r: 3, inside: true, state: 'delivering', speed: 0.75, timeout: 8 });
    } else for (let i = 0; i < loops; i++) {
      let p = rnd(i ? 5 : 7, i ? 11 : 16);
      // sweep along the length of the hall
      if (i === 0) { const along = (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 20); p = this.clampRoom(room, [g.in[0] - g.n[0] * (8 + Math.random() * 12) - g.n[2] * along, p[1] + 4, g.in[2] - g.n[2] * (8 + Math.random() * 12) + g.n[0] * along], 4); }
      legs.push({ t: 'goto', p, r: 6, inside: true, state: 'delivering', speed: 0.9, timeout: 10 });
    }
    if (rc.npc || (!rc.table && big)) { // aim over the table in front of the sitter
      const T = room.layout?.tables; let best = null, bd = 3;
      if (T) for (const t of T) { const ax = t.to[0] - t.from[0], az = t.to[2] - t.from[2], l2 = ax * ax + az * az || 1, u = sat(((rc.p[0] - t.from[0]) * ax + (rc.p[2] - t.from[2]) * az) / l2), x = t.from[0] + ax * u, z = t.from[2] + az * u, d = hyp(x - rc.p[0], z - rc.p[2]); if (d < bd) { bd = d; best = [lerp(rc.p[0], x, 0.75), t.from[1] + 0.85, lerp(rc.p[2], z, 0.75)]; } }
      if (best) { rc.p = best; rc.table = true; }
    }
    const floorY = rc.table ? rc.p[1] - 0.05 : rc.npc ? rc.p[1] - 0.3 : room.y + (rc.p[1] - room.y > 1 ? 0.8 : 0);
    legs.push({ t: 'goto', p: [rc.p[0], rc.p[1] + (big ? 1.6 : 1.2), rc.p[2]], r: 2.2, inside: true, state: 'delivering', speed: 0.7, timeout: 14, precise: true });
    legs.push({ t: 'call', inside: true, fn: () => this.dropMail(o, rc, floorY) });
    if (big && Math.random() < 0.2) {
      // linger on the table for a crust of toast
      const tp = { id: -1, pos: [rc.p[0], rc.table ? rc.p[1] - 0.05 : room.y + 0.78, rc.p[2]], yaw: Math.random() * TAU, room: room.id, kind: 'table', temp: true };
      tp.fx = Math.sin(tp.yaw); tp.fz = Math.cos(tp.yaw);
      if (rc.table) legs.push({ t: 'land', perch: tp, inside: true, state: 'landing', stay: 8 + Math.random() * 12 });
    }
    const leave = this.leaveLegs(room, g, rnd, big);
    if (opt.focus && big && Math.random() < 0.6) leave[0] = { t: 'goto', p: this.clampRoom(room, [opt.focus[0] + (Math.random() - 0.5) * 14, room.y + 2.6 + Math.random() * 2.5, opt.focus[2] + (Math.random() - 0.5) * 24], 4), r: 4, inside: true, state: 'returning', speed: 0.85, timeout: 8 };
    legs.push(...leave);
    this.run(o, 'deliver', legs);
  }
  leaveLegs(room, g, rnd, big) {
    const G = this.perches.gates[room.id], out = G[(Math.random() * G.length) | 0] || g;
    const legs = [];
    if (big) { if (Math.random() < 0.6) legs.push({ t: 'goto', p: rnd(3, 6), r: 5, inside: true, state: 'returning', speed: 0.85, timeout: 8 }); legs.push({ t: 'goto', p: rnd(8, 16), r: 6, inside: true, state: 'returning', speed: 0.9 }); }
    legs.push({ t: 'exit', g: out, state: 'returning' });
    return legs;
  }
  dropMail(o, rc, floorY) {
    if (!o.carry) return;
    const f = o.f;
    this.mail.drop(o.carry, [f.x, f.y - 0.15 * o.scale, f.z], [f.vx, f.vy, f.vz], floorY, o.room ? 1 : 0, f.yaw);
    this.ctx.events.emit('owl:delivered', { id: o.id, kind: o.carry, position: rc.p.slice(), recipient: rc.id ?? null, room: o.room });
    if (rc.npc) { try { this.ctx.services.get('npcs')?.deliverPost?.(rc.id); } catch {} }
    o.carry = null; this.stats.delivered++; o.dropT = 0.6;
    this.setState(o, 'dropping');
  }

  // ------------------------------------------------------------------ staging
  pickFor(p, filter) {
    // prefer an owl nobody is watching
    const cam = this.ctx.camera.position; let best = null, bs = -1e9;
    for (let i = 0; i < 40; i++) {
      const o = this.owls[(Math.random() * this.owls.length) | 0];
      if (o.ctrl || o.temp || o.script || o.task === 'flyby' || o.task === 'deliver' || this.isTracked(o) || (filter && !filter(o))) continue;
      const dc = hyp(o.f.x - cam[0], o.f.y - cam[1], o.f.z - cam[2]);
      const hidden = (o.room && o.room !== this.ctx.world.interiorRoom) || dc > 300;
      const s = (hidden ? 1000 : dc) + Math.random() * 100 - (this.logs.has(o.id) ? 5000 : 0);
      if (s > bs) { bs = s; best = o; }
    }
    return best || this.owls.find((o) => !o.temp && !this.isTracked(o) && (!filter || filter(o))) || this.owls.find((o) => !o.temp && !this.isTracked(o));
  }
  flyby(e = {}, forced) {
    const cam = this.ctx.camera, near = toV(e.near ?? e.position) || cam.position.slice();
    const n = clamp(Math.round(e.count || 1), 1, 40);
    let first = null;
    for (let i = 0; i < n; i++) {
      const o = forced || (e.id !== undefined && this.byId.get(e.id)) || this.pickFor(near, e.species ? (q) => q.species === e.species : i === 0 ? (q) => q.scale > 0.9 : null);
      if (!o || o.ctrl) continue;
      const at = i ? [near[0] + (Math.random() - 0.5) * 8, near[1] + Math.random() * 4, near[2] + (Math.random() - 0.5) * 8] : near.slice();
      const go = () => this.doFlyby(o, at, e);
      if (i === 0) go(); else { o.task = 'flyby'; this.queue.push({ at: this.time + i * 0.3 + Math.random() * 0.4, fn: () => { if (!this.isTracked(o)) go(); else if (o.task === 'flyby') o.task = 'rest'; } }); }
      first ||= o;
      if (forced) break;
    }
    return first ? first.id : null;
  }
  doFlyby(o, near, e) {
    const cam = this.ctx.camera;
    let room = this.P.roomAt(near[0], near[1], near[2]); if (room?.outdoor) room = null;
    const target = toV(e.target);
    let d = toV(e.dir);
    if (!d && target) d = [target[0] - near[0], target[1] - near[1], target[2] - near[2]];
    const isCam = hyp(near[0] - cam.position[0], near[1] - cam.position[1], near[2] - cam.position[2]) < 1.5;
    if (room && room.id === 'stair_well' && !d) {
      // spectacle 4: plunge down the well past the viewer
      const c = [clamp(near[0] + 2.5, room.bounds.min[0] + 6, room.bounds.max[0] - 6), 0, clamp(near[2] + 1.5, room.bounds.min[2] + 6, room.bounds.max[2] - 6)];
      const y0 = Math.min(room.y + room.height - 6, near[1] + 45), y1 = Math.max(room.y + 4, near[1] - 25);
      this.launchAt(o, [c[0], y0, c[2]], Math.random() * TAU, 14, room.id); o.f.pitch = -1.1;
      const cc = [room.center[0], 0, room.center[1]];
      this.run(o, 'flyby', [{ t: 'goto', p: [c[0], near[1], c[2]], r: 4, inside: true, dive: true, state: 'diving', speed: 1.3 }, { t: 'goto', p: [cc[0], y1, cc[2]], r: 5, inside: true, dive: true, state: 'flyby' },
        { t: 'spiral', c: cc, r: 6, y0: y1, y1: room.y + room.height - 12, dur: 40, inside: true, state: 'circling' }]);
      return;
    }
    if (!d) { const cf = cam.forward, r = cam.right, s = Math.random() < 0.5 ? 1 : -1; d = isCam ? [cf[0] * 0.8 + r[0] * 0.6 * s, 0, cf[2] * 0.8 + r[2] * 0.6 * s] : [r[0] * s, 0, r[2] * s]; }
    let l = hyp(d[0], d[1], d[2]) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
    const pass = isCam ? [near[0] + cam.right[0] * 0.8, near[1] + 1.1, near[2] + cam.right[2] * 0.8] : near;
    const speed = e.speed || o.f.cruise * 1.15;
    let lead = e.lead ?? (room ? 8 : speed * 1.8);
    const start = [pass[0] - d[0] * lead, pass[1] - d[1] * lead + (room ? 0.5 : 2), pass[2] - d[2] * lead];
    if (room) this.clampRoom(room, start, 1.5); else start[1] = Math.max(start[1], this.air.ground(start[0], start[2]) + 1.5);
    this.launchAt(o, start, Math.atan2(pass[0] - start[0], pass[2] - start[2]), speed, room?.id || null);
    if (e.carry) o.carry = typeof e.carry === 'string' ? e.carry : 'letter';
    const after = target || [pass[0] + d[0] * 80, pass[1] + d[1] * 80 + 8, pass[2] + d[2] * 80];
    if (room && !target) { after[0] = pass[0] + d[0] * 10; after[1] = pass[1] + 2; after[2] = pass[2] + d[2] * 10; this.clampRoom(room, after, 2); }
    const legs = [{ t: 'goto', p: pass, r: 1.5, inside: !!room, precise: true, noAvoid: true, state: 'flyby', speed: speed / o.f.cruise, timeout: 8, minClear: 0.5 },
      { t: 'goto', p: after, r: room ? 3 : 8, inside: !!room, state: 'flyby', speed: speed / o.f.cruise, timeout: 20, noAvoid: !target, minClear: 1 }];
    if (room && !this.perches.gates[room.id]) legs.push({ t: 'orbit', c: [room.center[0], Math.min(room.y + room.height - 1, pass[1] + 1), room.center[1]], r: Math.max(1.5, Math.min(...room.size) / 2 - 1.5), dur: 6, dir: 1, inside: true, state: 'circling' }, { t: 'vanish' , inside: true});
    this.run(o, 'flyby', legs);
  }
  clampRoom(room, p, m) {
    const b = room.bounds;
    p[0] = clamp(p[0], b.min[0] + m, b.max[0] - m); p[2] = clamp(p[2], b.min[2] + m, b.max[2] - m); p[1] = clamp(p[1], room.y + Math.min(m, 1), room.y + room.height - Math.min(m, 1));
    return p;
  }
  summon(e = {}) {
    const p = toV(e.position ?? e.near ?? e.target) || (() => { const c = this.ctx.camera; return [c.position[0] + c.forward[0] * 6, c.position[1], c.position[2] + c.forward[2] * 6]; })();
    if (e.land || e.perch) {
      const o = (e.id !== undefined && this.byId.get(e.id)) || this.pickFor(p); if (!o) return null;
      const room = this.P.roomAt(p[0], p[1] + 0.3, p[2]);
      const perch = { id: -1, pos: p.slice(), yaw: e.yaw ?? Math.atan2(this.ctx.camera.position[0] - p[0], this.ctx.camera.position[2] - p[2]), room: room && !room.outdoor ? room.id : null, kind: 'summon', temp: true, follow: e.follow };
      perch.fx = Math.sin(perch.yaw); perch.fz = Math.cos(perch.yaw);
      const a = perch.yaw + (Math.random() - 0.5), L = perch.room ? 5 : 30;
      const s = [p[0] + Math.sin(a) * L, p[1] + (perch.room ? 1 : 8), p[2] + Math.cos(a) * L];
      if (perch.room) this.clampRoom(room, s, 1);
      const pre = [];
      if (o.id === this.followed && !o.ctrl) {
        o.stay = 0; if (o.claim) { this.perches.release(o.claim, o); o.claim = null; }
        if (perch.room && perch.room !== o.room) { const g = this.pickGate(perch.room, o, [o.f.x, o.f.y, o.f.z]); if (!g) return null; pre.push(...this.route(o, g.far, 'approaching'), { t: 'enter', g, state: 'approaching' }); }
        else if (!perch.room) pre.push(...this.route(o, [p[0], p[1] + 6, p[2]], 'approaching'));
      } else if (hyp(o.f.x - p[0], o.f.z - p[2]) > 80 || o.room !== perch.room) this.launchAt(o, s, Math.atan2(p[0] - s[0], p[2] - s[2]), 8, perch.room);
      if (e.carry) o.carry = typeof e.carry === 'string' ? e.carry : 'letter';
      this.run(o, 'summon', [...pre, { t: 'land', perch, inside: !!perch.room, state: 'approaching', stay: e.duration ?? 30 }]);
      return o.id;
    }
    return this.flyby({ ...e, near: p });
  }

  // scripted spawns from creatures.spawn
  spawn(kind, o = {}) {
    const sp = SPECIES[kind] ? kind : SPECIES[o.species] ? o.species : ['snowy', 'barn', 'tawny', 'eagle'][(Math.random() * 4) | 0];
    this.tmpN = (this.tmpN || 0) + 1;
    const owl = this.create(sp, 1000 + this.tmpN, { id: 'owl_s' + this.tmpN, temp: true, morph: o.morph, scale: o.scale });
    const p = toV(o.position) || this.ctx.camera.position.slice();
    const yaw = o.yaw ?? Math.atan2(this.ctx.camera.position[0] - p[0], this.ctx.camera.position[2] - p[2]);
    let room = this.P.roomAt(p[0], p[1] + 0.3, p[2]); if (room?.outdoor) room = null;
    const script = o.script || 'idle';
    owl.script = { type: script, p, yaw, until: o.duration ? this.time + o.duration : script === 'flyby' || script === 'cross' ? this.time + 40 : Infinity, room: room?.id || null, pose: o.pose };
    if (o.carry) owl.carry = typeof o.carry === 'string' ? o.carry : 'letter';
    if (script === 'flyby' || script === 'cross') {
      const d = toV(o.dir) || [Math.sin(o.yaw ?? yaw + PI / 2), 0, Math.cos(o.yaw ?? yaw + PI / 2)];
      this.doFlyby(owl, p, { dir: d, target: o.target, lead: o.lead, speed: o.speed });
    } else if (o.pose) {
      this.launchAt(owl, p, yaw, 0, owl.script.room); owl.mode = 'posed'; Object.assign(owl.st, o.pose); owl.state = 'posed';
      if (o.pose.perch) owl.f.y = p[1] + this.standY(owl) * o.pose.perch;
      owl.f.roll = o.roll || 0; owl.f.pitch = o.pitch || 0;
    } else {
      const perch = { id: -1, pos: p.slice(), yaw, fx: Math.sin(yaw), fz: Math.cos(yaw), room: owl.script.room, kind: 'script', temp: true };
      this.sit(owl, perch); owl.task = 'script';
      this.setState(owl, script === 'sleep' ? 'sleeping' : 'perched');
      if (script === 'sleep') { owl.idle = 'sleep'; owl.st.blink = 1; }
    }
    return owl.id;
  }
  decideScript(o) {
    if (o.mode === 'perched') { o.think = 5; return; }
    if (o.script.type === 'flyby' || o.script.type === 'cross') { o.script.until = Math.min(o.script.until, this.time + 6); }
    const f = o.f;
    if (o.room) { const r = this.P.room(o.room); this.run(o, 'script', [{ t: 'orbit', c: [r.center[0], f.y, r.center[1]], r: Math.max(1.5, Math.min(8, Math.min(...r.size) / 2 - 2)), dur: 10, dir: 1, inside: true, state: 'circling' }]); return; }
    this.run(o, 'script', [{ t: 'goto', p: [f.x + Math.sin(f.yaw) * 200, f.y + 20, f.z + Math.cos(f.yaw) * 200], r: 20, state: 'cruising' }]);
  }

  // ------------------------------------------------------------------ possession
  possess(id) {
    const o = this.byId.get(id); if (!o || o.mode === 'posed') return false;
    for (const q of this.owls) if (q.ctrl && q !== o) this.release(q.id);
    o.ctrl = { dir: [Math.sin(o.f.yaw), 0.2, Math.cos(o.f.yaw)], speed: Math.max(o.f.speed, 10), flap: null };
    const wasRoom = o.room;
    o.legs = []; o.leg = null; o.task = 'possessed';
    if (o.claim) { this.perches.release(o.claim, o); o.claim = null; }
    if (o.mode === 'perched') this.takeoff(o); else if (o.mode !== 'takeoff') o.mode = 'fly';
    if (wasRoom) { const g = this.pickGate(wasRoom, o); if (g) o.leg = { t: 'exit', g, auto: true }; }
    this.setState(o, 'possessed');
    return true;
  }
  release(id) {
    const o = this.byId.get(id); if (!o || !o.ctrl) return false;
    o.ctrl = null; o.legs = []; o.leg = null; o.task = 'released';
    const r = this.P.roomAt(o.f.x, o.f.y, o.f.z); o.room = r && !r.outdoor ? r.id : null;
    if (o.room && !this.perches.gates[o.room]) { o.room = null; }
    if (o.mode === 'fly') this.decide(o);
    return true;
  }
  steerOwl(id, c = {}) {
    const o = this.byId.get(id); if (!o || !o.ctrl) return false;
    const d = toV(c.dir); if (d) o.ctrl.dir = d;
    if (typeof c.speed === 'number' && isFinite(c.speed)) o.ctrl.speed = clamp(c.speed, 0, 80);
    o.ctrl.flap = c.flap === undefined || c.flap === null ? null : typeof c.flap === 'number' ? sat(c.flap) : c.flap ? 1 : 0;
    return true;
  }

  // ------------------------------------------------------------------ settling after time jumps
  settle() {
    this.queue.length = 0; this.prewarm = 0; this.mail.clear(); this.gain = 1; this.regT = 0; this.muster = null; this.musterDay = undefined;
    const W = this.ctx.world;
    for (const o of this.owls) {
      if (o.pendingPost) { o.pendingPost = false; if (o.task === 'deliver') o.task = 'rest'; }
      if (o.ctrl || o.temp) continue;
      if (this.started && (o.id === this.followed || o.id === this.tracked)) continue;
      o.carry = null; o.stay = 0;
      const w = this.wakefulness(o);
      this.sit(o, o.home); o.task = 'rest'; o.think = 2 + Math.random() * 10;
      this.setState(o, W.night < 0.5 && Math.random() < 0.5 * o.night + 0.2 ? 'sleeping' : o.home.room ? 'roosting' : 'perched');
      o.idle = o.state === 'sleeping' ? 'sleep' : 'sit'; o.idleT = 3 + Math.random() * 10; o.st.blink = o.idle === 'sleep' ? 1 : 0;
      if (Math.random() < w) {
        // start somewhere along a plausible outing
        const r = Math.random();
        if (r < 0.3) { const p = this.perches.freeNear(this.perches.outdoor, this.castleC[0], 120, this.castleC[2], 300, (q) => !q.owner); if (p) { this.sit(o, p); o.task = 'visit'; o.idle = 'sit'; o.st.blink = 0; this.setState(o, 'perched'); o.think = 10 + Math.random() * 40; continue; } }
        let p = null;
        for (let k = 0; k < 10 && !p; k++) {
          let c;
          if (W.night > 0.5 && r < 0.75) { const F = this.fields[(Math.random() * this.fields.length) | 0]; c = [F.c[0] + (Math.random() - 0.5) * F.r * 1.5, 0, F.c[2] + (Math.random() - 0.5) * F.r * 1.5]; c[1] = this.air.ground(c[0], c[2]) + 10 + Math.random() * 10; }
          else { const T = this.towers[(Math.random() * this.towers.length) | 0], a = Math.random() * TAU; c = [T.x + Math.cos(a) * (T.r + 20), T.top + Math.random() * 30 - 10, T.z + Math.sin(a) * (T.r + 20)]; }
          if (this.air.dist(...c) > 8) p = c;
        }
        if (!p) continue;
        this.launchAt(o, p, Math.random() * TAU);
        o.idle = 'sit';
        if (W.night > 0.5 && r < 0.75) this.run(o, 'hunt', [{ t: 'quarter', c: p, r: 70, dur: 20 + Math.random() * 60, state: 'hunting' }]);
        else this.choose(o);
      }
    }
    // arriving mid-breakfast: the post is already in the air
    const ph = this.postHour();
    this.postDay = W.hour >= ph ? W.day : W.day - 1;
    if (W.hour >= ph - 0.02 && W.hour < ph + 0.4 && this.autoPost !== false) { this.postDay = W.day; this.lastPost = -1e9; this.prewarm = 15; }
    this.started = true;
  }
  postHour() { return this.ctx.world.weekday >= 5 ? 9.25 : 8; }

  // ------------------------------------------------------------------ simulation
  update(dt) {
    if (dt <= 0) return;
    if (this.prewarm) { const n = this.prewarm; this.prewarm = 0; this.deliver({ room: 'great_hall', count: 90, source: 'creatures', pre: true }); for (let i = 0; i < n * 10; i++) this.step(0.1, true); }
    // large steps (time-lapse) are split coarsely
    const n = Math.min(4, Math.ceil(dt / 0.1));
    for (let i = 0; i < n; i++) this.step(Math.min(dt, 1) / n, false);
  }
  step(dt, warm) {
    this.time += dt; this.soundT -= dt;
    const W = this.ctx.world, cam = this.ctx.camera.position;
    if (!warm && this.autoPost !== false && this.postDay !== W.day && W.hour >= this.postHour() + 0.03 && W.hour < this.postHour() + 0.5) {
      this.postDay = W.day;
      if (!(W.dayLength > 0 && W.dayLength < 120)) this.deliver({ room: 'great_hall', count: 90, source: 'creatures' });
    }
    this.regT = (this.regT || 0) - dt; if (this.regT <= 0) { this.regT = 2; this.regulate(); this.adoptLatePerches(); this.scanPolls();
      if (!warm && this.autoPost !== false && this.postDay !== W.day && !this.muster && this.musterDay !== W.day && W.dayLength >= 240) {
        const secs = (this.postHour() - W.hour) * W.dayLength / 24;
        if (secs > 8 && secs < 45) { this.musterDay = W.day; this.startMuster(90, secs); }
      }
      if (this.muster && this.time > this.muster.until) this.muster = null; }
    if (this.queue.length) { const due = this.queue.filter((q) => q.at <= this.time); if (due.length) { this.queue = this.queue.filter((q) => q.at > this.time); for (const q of due) q.fn(); } }
    const wd = W.wind, ws = Math.max(0, wd.strength - 0.3) * 2.5;
    this.wind = [wd.dir[0] * ws, wd.dir[1] * ws];
    for (let i = this.owls.length - 1; i >= 0; i--) {
      const o = this.owls[i];
      if (o.script && this.time > o.script.until && !o.ctrl && o.id !== this.followed) { this.remove(o); continue; }
      if (warm && o.task !== 'deliver') continue;
      const f = o.f, d = Math.abs(f.x - cam[0]) + Math.abs(f.z - cam[2]) + Math.abs(f.y - cam[1]);
      o.dist = d;
      // simulation tiers
      let every = 0;
      if (!warm && !this.isTracked(o)) every = o.mode === 'perched' ? (d < 12 || o.perch.follow ? 0 : d < 60 ? 0.1 : 0.5) : d < 150 ? 0 : d < 450 ? 0.05 : 0.2;
      o.acc += dt;
      if (o.acc < every) continue;
      const h = Math.min(o.acc, 1); o.acc = 0;
      this.tick(o, h);
    }
    this.mail.update(dt);
  }

  tick(o, dt) {
    o.t += dt; o.taskT = (o.taskT || 0) + dt;
    const W = this.ctx.world;
    o.wet = o.room ? Math.max(0, o.wet - dt * 0.01) : clamp(o.wet + (W.weather.rain > 0.1 ? dt * 0.05 * W.weather.rain : -dt * 0.01), 0, 1);
    switch (o.mode) {
      case 'perched': return this.tickPerched(o, dt);
      case 'takeoff': return this.tickTakeoff(o, dt);
      case 'land': return this.tickLand(o, dt);
      case 'posed': return;
      default: return this.tickFly(o, dt);
    }
  }

  tickPerched(o, dt) {
    const p = o.perch;
    if (p.follow) { const q = toV(typeof p.follow === 'function' ? p.follow() : p.follow); if (q) { p.pos = q; o.f.x = q[0]; o.f.y = q[1] + this.standY(o); o.f.z = q[2]; } }
    if (o.stay > 0) {
      o.stay -= dt;
      if (o.stay <= 0) { const legs = o.legs; o.legs = []; if (legs.length) { if (o.task === 'summon') o.carry = null; this.run(o, o.task, legs); } else { o.carry = null; if (o.room && !this.perches.gates[o.room]) this.run(o, 'home', [{ t: 'vanish', inside: true }]); else this.goHome(o); } }
      return;
    }
    o.think -= dt;
    if (o.think <= 0) { o.think = 5; this.decide(o); if (o.mode !== 'perched') return; }
    // idle repertoire (state only; animation in animate())
    o.idleT -= dt;
    if (o.idleT <= 0) {
      const sleepy = this.ctx.world.night < 0.4 ? 0.25 + o.night * 0.45 - o.energy * 0.3 : 0.05;
      const r = Math.random();
      let s = 'sit';
      if (o.script?.type === 'sleep') s = 'sleep';
      else if (o.idle === 'sleep' && r < 0.6 && sleepy > 0.3) s = 'sleep';
      else if (r < sleepy * 0.5 && !o.script) s = 'sleep';
      else if (r < sleepy * 0.5 + 0.22) s = 'preen';
      else if (r < sleepy * 0.5 + 0.28) s = 'ruffle';
      else if (r < sleepy * 0.5 + 0.32) s = 'stretch';
      else if (r < sleepy * 0.5 + 0.36) s = 'shuffle';
      o.idle = s; o.idleSide = Math.random() < 0.5 ? 1 : -1; o.idleClock = 0;
      o.idleT = s === 'sleep' ? 15 + Math.random() * 30 : s === 'preen' ? 4 + Math.random() * 6 : s === 'ruffle' ? 1.2 : s === 'stretch' ? 3 : s === 'shuffle' ? 1 : 3 + Math.random() * 8;
      if (s === 'shuffle') o.yawT = o.perch.yaw + (Math.random() - 0.5) * 1.6;
      if (s === 'sit' && Math.random() < 0.08) this.sound('owl', o, 0.5, 70);
      this.setState(o, s === 'sleep' ? 'sleeping' : s === 'preen' ? 'preening' : o.room === 'owlery' ? 'roosting' : 'perched');
    }
    o.idleClock = (o.idleClock || 0) + dt;
    if (o.yawT !== undefined) { o.yaw = dampAngle(o.yaw, o.yawT, 5, dt); o.f.yaw = o.yaw; if (Math.abs(wrapAngle(o.yaw - o.yawT)) < 0.02) o.yawT = undefined; }
  }

  tickTakeoff(o, dt) {
    const f = o.f, st = o.st, T0 = 0.28;
    if (o.t < T0) { st.crouch = o.t / T0; st.fold = 1 - smooth(0.1, T0, o.t) * 0.6; st.lean = 0.3 * st.crouch; return; }
    const u = (o.t - T0) / 0.7;
    st.crouch = 0; st.lean = 0; st.fold = Math.max(0, 0.4 - u * 2); st.perch = 1 - smooth(0, 0.6, u); st.legs = 1 - smooth(0.2, 1, u); st.tail = 0.9;
    let dx = Math.sin(f.yaw), dz = Math.cos(f.yaw), dy = o.room ? 0.25 : 0.35;
    const goal = o.ctrl && !o.leg ? null : this.legGoal(o);
    if (o.ctrl && !goal) { dx = o.ctrl.dir[0]; dz = o.ctrl.dir[2]; }
    else if (goal && u > 0.3) { dx = goal[0] - f.x; dz = goal[2] - f.z; dy = clamp((goal[1] - f.y) / 5, -0.3, 0.6); }
    f.speed = Math.max(f.speed, 1.5);
    steer(f, dt, dx, dy, dz, o.room ? 5 : 7, { air: this.air, avoid: false, indoor: true, flap: 1, accel: 3, turnK: 1.5 });
    if (u >= 1) { o.mode = 'fly'; st.perch = 0; st.fold = 0; st.legs = 0; if (o.ctrl) this.setState(o, 'possessed'); else if (o.leg?.state) this.setState(o, o.leg.state); else if (!o.leg) this.decide(o); }
  }
  legGoal(o) {
    const L = o.leg; if (!L) return null;
    if (L.t === 'exit') return L.g.in; if (L.t === 'enter') return L.g.far; if (L.t === 'land') return L.perch.pos;
    return L.p || (L.c && L.c[1] ? L.c : null);
  }

  tickFly(o, dt) {
    const f = o.f;
    o.legT = (o.legT || 0) + dt;
    if (o.dropT > 0) o.dropT -= dt;
    if (o.ctrl && !o.leg) return this.tickCtrl(o, dt);
    const L = o.leg;
    if (!L) { this.decide(o); if (!o.leg && o.mode === 'fly') steer(f, dt, f.vx, 0, f.vz, f.cruise, { air: this.air }); return; }
    const indoor = !!o.room;
    const opt = this._opt || (this._opt = {});
    opt.air = this.air; opt.indoor = indoor; opt.avoid = !indoor && !L.noAvoid; opt.avoidK = 1; opt.flap = undefined; opt.turnK = indoor ? 1.7 : 1; opt.maxClimb = indoor ? 0.9 : 0.6; opt.maxDive = L.dive ? 1.25 : indoor ? 1.0 : 0.8;
    opt.minClear = L.minClear ?? 5; opt.accel = undefined; opt.wind = indoor ? null : this.wind; opt.senseEvery = o.dist > 300 ? 0.4 : 0.12;
    let sp = f.cruise * (L.speed || 1) * (indoor ? 0.8 : 1);
    switch (L.t) {
      case 'call': L.fn(o); this.next(o); return;
      case 'vanish': {
        if (this.isTracked(o)) { // stay in the air while watched
          const r = this.P.room(o.room);
          o.legs.unshift(r ? { t: 'orbit', c: [r.center[0], f.y, r.center[1]], r: Math.max(1.2, Math.min(6, Math.min(...r.size) / 2 - 1.5)), dur: 8, dir: 1, inside: true, state: 'circling' } : { t: 'orbit', c: [f.x, f.y, f.z], r: 20, dur: 8, dir: 1, state: 'circling' }, { t: 'vanish', inside: true });
          this.next(o); return;
        }
        if (o.temp) { this.remove(o); return; } o.carry = null; this.sit(o, o.home.taken && o.home.taken !== o ? this.perches.outdoor.find((q) => !q.taken) || o.home : o.home); o.task = 'rest'; this.setState(o, 'roosting'); return; }
      case 'goto': {
        const dx = L.p[0] - f.x, dy = L.p[1] - f.y, dz = L.p[2] - f.z, d = hyp(dx, dy, dz);
        if (L.d0 === undefined) { L.d0 = d; L.best = d; }
        L.best = Math.min(L.best, d);
        const passed = d < L.r * 3 && d > L.best + 1.5;
        if (d < L.r || passed || o.legT > (L.timeout || 20 + L.d0 / 4)) { this.next(o); return; }
        if (L.precise) { opt.turnK = 2.4; opt.maxDive = 1.3; opt.maxClimb = 1.2; if (d < 12) sp *= lerp(0.6, 1, d / 12); }
        if (L.soft && d < 30) opt.avoidK = 0.5;
        if (L.dive) sp *= 1.2;
        if (indoor && o.task === 'deliver' && !L.dive && f.y < this.hall.y + 6) { opt.flap = (this.time * 0.4 + o.seed) % 1 < 0.6 ? 0.85 : undefined; }
        // gentle meander on long legs
        let mx = 0, mz = 0, my = 0;
        if (!L.precise && !indoor && d > 40) { const w = Math.sin(this.time * 0.35 + o.seed) * 0.25; mx = (-dz / d) * w; mz = (dx / d) * w; my = Math.sin(this.time * 0.5 + o.seed * 2) * 0.06; }
        if (indoor && o.task === 'deliver' && !L.precise) { // give the onlooker a little berth
          const c = this.ctx.camera.position, cx = f.x - c[0], cy = f.y - c[1], cz = f.z - c[2], cd = hyp(cx, cy, cz);
          if (cd < 5 && cd > 0.01) { const k = (1 - cd / 5) * 2; mx += (cx / cd) * k; mz += (cz / cd) * k; my += 0.6 * k; }
        }
        steer(f, dt, dx / d + mx, dy / d + my, dz / d + mz, sp, opt);
        if (!L.precise && L.state && (L.state === 'cruising' || L.state === 'roaming') && !indoor) this.flightState(o, L.state);
        break;
      }
      case 'orbit': {
        if (o.legT > L.dur) { this.next(o); return; }
        const rx = f.x - L.c[0], rz = f.z - L.c[2], r = hyp(rx, rz) || 1;
        const tx = (-rz / r) * L.dir, tz = (rx / r) * L.dir, k = clamp((L.r - r) / L.r, -1, 1) * 1.5;
        const ty = L.c[1] + Math.sin(this.time * 0.3 + o.seed) * (indoor ? 0.3 : 4);
        if (!indoor) opt.flap = Math.sin(this.time * 0.4 + o.seed) > 0.6 ? undefined : 0;
        steer(f, dt, tx + (rx / r) * k, clamp((ty - f.y) * 0.08, -0.5, 0.5), tz + (rz / r) * k, sp * 0.85, opt);
        break;
      }
      case 'spiral': {
        const u = o.legT / L.dur; if (u >= 1) { this.next(o); return; }
        const rx = f.x - L.c[0], rz = f.z - L.c[2], r = hyp(rx, rz) || 1, k = clamp((L.r - r) / L.r, -1, 1.5) * 1.5;
        const ty = lerp(L.y0, L.y1, Math.min(1, u * 1.15));
        opt.maxDive = 1.2; opt.maxClimb = 1.0;
        steer(f, dt, -rz / r + (rx / r) * k, clamp((ty - f.y) * 0.15, -2, 1.5), rx / r + (rz / r) * k, 8, opt);
        break;
      }
      case 'quarter': {
        if (o.legT > L.dur) { this.next(o); return; }
        if (!L.q || hyp(L.q[0] - f.x, L.q[2] - f.z) < 8 || (L.qt -= dt) < 0) {
          if (L.stoop) { L.stoop = false; this.setState(o, 'hunting'); }
          const a = f.yaw + (Math.random() - 0.5) * 3.5; let x = f.x + Math.sin(a) * 45, z = f.z + Math.cos(a) * 45;
          if (hyp(x - L.c[0], z - L.c[2]) > L.r) { x = L.c[0] + (Math.random() - 0.5) * L.r; z = L.c[2] + (Math.random() - 0.5) * L.r; }
          L.q = [x, this.air.ground(x, z) + 7 + Math.random() * 9, z]; L.qt = 12;
          if (Math.random() < 0.15) { const sx = f.x + Math.sin(f.yaw) * 14, sz = f.z + Math.cos(f.yaw) * 14; L.q = [sx, this.air.ground(sx, sz) + 1.2, sz]; L.stoop = true; L.qt = 3.5; this.setState(o, 'diving'); }
        }
        if (L.stoop) { opt.minClear = 0.9; opt.maxDive = 1.1; opt.turnK = 1.5; if (f.y - L.q[1] < 1) L.qt = 0; }
        steer(f, dt, L.q[0] - f.x, L.q[1] - f.y, L.q[2] - f.z, sp * 0.75, opt);
        break;
      }
      case 'enter': case 'exit': return this.tickGate(o, L, dt, opt);
      case 'land': return this.tickApproach(o, L, dt, opt, sp);
    }
    if (indoor) this.contain(o, dt);
  }
  flightState(o, base) {
    const f = o.f;
    o.fsT = (o.fsT || 0) - 1;
    const s = f.dive > 0.6 ? 'diving' : f.flap < 0.1 && f.gliding && f.cycleT > 0.5 && base === 'roaming' ? 'gliding' : base;
    if (s !== o.state) { o.fsHold = (o.fsHold || 0) + 1; if (o.fsHold > 20) { this.setState(o, s); o.fsHold = 0; } } else o.fsHold = 0;
  }
  contain(o, dt) {
    const r = this.P.room(o.room); if (!r) return;
    const f = o.f, b = r.bounds, m = 0.8;
    let top = r.y + r.height - 1;
    if (r.ceiling) { const u = Math.abs(f.x - r.center[0]) / (r.size[0] / 2); top = Math.min(top, lerp(r.ceiling.apexY, r.ceiling.springY + 6, u * u)); }
    if (r.shape === 'round') {
      const dx = f.x - r.center[0], dz = f.z - r.center[1], d = hyp(dx, dz), lim = r.radius - m;
      if (d > lim) { f.x = r.center[0] + (dx / d) * lim; f.z = r.center[1] + (dz / d) * lim; }
    } else if (!r.yaw) { f.x = clamp(f.x, b.min[0] + m, b.max[0] - m); f.z = clamp(f.z, b.min[2] + m, b.max[2] - m); }
    f.y = clamp(f.y, r.y + 0.6, Math.max(r.y + 1, top));
  }

  tickGate(o, L, dt, opt) {
    const f = o.f, g = L.g, entering = L.t === 'enter';
    const A = entering ? g.out : g.in, B = entering ? g.in : g.out;
    const sgn = entering ? -1 : 1, ax = g.n[0] * sgn, az = g.n[2] * sgn;
    if (L.ph === undefined) { L.ph = 0; L.j = (Math.random() - 0.5) * Math.min(0.8, g.width * 0.3); L.jy = (Math.random() - 0.3) * 0.8; }
    // position along the gate axis (negative before A)
    const along = (f.x - A[0]) * ax + (f.z - A[2]) * az;
    const lat = (f.x - A[0]) * -az + (f.z - A[2]) * ax;
    if (L.ph === 0) {
      const pre = entering ? g.far : [A[0] - ax * 3, A[1], A[2] - az * 3];
      const d = hyp(pre[0] - f.x, pre[1] - f.y, pre[2] - f.z), dA = hyp(A[0] - f.x, A[1] - f.y, A[2] - f.z);
      if (L.d0 === undefined) { L.d0 = d; L.best = d; L.bestT = 0; }
      if (d < L.best - 2) { L.best = d; L.bestT = o.legT; }
      const stalled = o.legT - L.bestT > (entering ? 8 : 4);
      if (d < (entering ? 7 : 2.5) || (along < 0 && dA < (entering ? 16 : 5) && Math.abs(lat) < -along + 1.5 && Math.abs(f.y - A[1]) < 10) || (stalled && d < 30) || o.legT > (entering ? 40 + L.d0 / 5 : 12)) { L.ph = 1; L.t1 = o.legT; }
      else {
        let tx = pre[0], ty = pre[1], tz = pre[2];
        if (entering) {
          if (L.direct) opt.avoid = false;
          else if (d < 45) opt.avoidK = sat((d - 15) / 30) * 0.8;
          if (d < 60) { opt.turnK = 1.8; opt.maxDive = 1.2; opt.maxClimb = 1.0; }
          // approach from behind the wall or while stuck: go over the top first
          if (!L.direct && ((along > -4 && d < 120) || stalled)) {
            if (L.over === undefined) L.over = this.air.maxAlong([f.x, f.y, f.z], pre) + 8;
            if (d > 22) { ty = Math.max(ty, L.over); tx = pre[0] - ax * 6; tz = pre[2] - az * 6; if (f.y < L.over - 6) { tx = lerp(f.x, tx, 0.4); tz = lerp(f.z, tz, 0.4); } }
          } else if (along < -4) L.over = undefined;
        } else { opt.turnK = 2.5; opt.maxClimb = 1.2; opt.maxDive = 1.2; }
        steer(f, dt, tx - f.x, ty - f.y, tz - f.z, f.cruise * (entering ? (d < 25 ? 0.8 : L.hurry || 1) : 0.7), opt);
        if (!entering) this.contain(o, dt);
        return;
      }
    }
    // guided transit: home onto the axis, then slide through
    const total = hyp(B[0] - A[0], B[2] - A[2]);
    const look = Math.max(along + 3, 0);
    const tx = A[0] + ax * Math.min(look, total + 4) - az * L.j, tz = A[2] + az * Math.min(look, total + 4) + ax * L.j, ty = A[1] + L.jy;
    const sp = (entering ? 8 : 6.5) + Math.min(14, Math.max(0, -along - 15) * 0.3);
    let dx = tx - f.x, dy = ty - f.y, dz = tz - f.z; const d = hyp(dx, dy, dz) || 1;
    const k = 1 - Math.exp(-dt * (along > -3 ? 10 : 4));
    f.vx += ((dx / d) * sp - f.vx) * k; f.vy += ((dy / d) * sp - f.vy) * k; f.vz += ((dz / d) * sp - f.vz) * k;
    f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    f.speed = hyp(f.vx, f.vy, f.vz);
    const ny = Math.atan2(f.vx, f.vz); f.turn = damp(f.turn, clamp(wrapAngle(ny - f.yaw) / Math.max(dt, 1e-3), -3, 3), 8, dt); f.yaw = ny;
    f.pitch = damp(f.pitch, Math.asin(clamp(f.vy / (f.speed || 1), -1, 1)), 8, dt); f.roll = damp(f.roll, clamp(-f.turn * 0.3, -0.6, 0.6), 5, dt);
    o.tuck = along > -2.5 && along < total && g.width < 3 ? 0.55 : 0;
    flapCycle(f, dt, 0, o.tuck ? 0 : 0.6);
    if (along > total * 0.5 && !L.crossed) {
      L.crossed = true; o.room = entering ? g.room : null;
      if (entering && o.wet > 0.3 && o.dist < 80) this.ctx.particles.emit({ position: [f.x, f.y, f.z], count: 14, radius: 0.3, velocity: [f.vx * 0.4, 0, f.vz * 0.4], speed: 1.2, life: 0.9, size: 0.02, color: [0.7, 0.75, 0.8], alpha: 0.6, additive: false, gravity: 9, shape: 'streak' });
      if (entering) this.sound('wings', o, 0.5, 40);
    }
    const late = o.legT - L.t1 > 10 && !this.isTracked(o);
    if (along > total + 0.5 || late) {
      o.tuck = 0; o.room = entering ? g.room : null;
      if (late && along <= total + 0.5) { f.x = B[0]; f.y = B[1]; f.z = B[2]; }
      f.avoidW = 0; f.avoidT = 0.8;
      if (L.auto) { o.leg = null; return; }
      this.next(o);
    }
  }

  tickApproach(o, L, dt, opt, sp) {
    const f = o.f, p = L.perch;
    if (p.follow) { const q = toV(typeof p.follow === 'function' ? p.follow() : p.follow); if (q) p.pos = q; }
    const ty = p.pos[1] + this.standY(o);
    const indoor = !!o.room;
    // aim for a point in front of and slightly below the perch, then swoop up into it
    const off = indoor ? 1.6 : 7;
    const gx = p.pos[0] + (p.kind === 'roost' || indoor ? p.fx * off : 0), gz = p.pos[2] + (p.kind === 'roost' || indoor ? p.fz * off : 0), gy = ty + (indoor ? 0.1 : 1.5);
    const dx = gx - f.x, dy = gy - f.y, dz = gz - f.z, d = hyp(dx, dy, dz), dp = hyp(p.pos[0] - f.x, ty - f.y, p.pos[2] - f.z);
    if (L.best === undefined || d < L.best - 1.5) { L.best = d; L.bestT = o.legT; }
    const stalled = o.legT - L.bestT > (indoor ? 2.5 : 6);
    if (stalled && !indoor && d > 25 && !L.retried) { L.retried = true; L.bestT = o.legT; o.legs.unshift(L); o.leg = { t: 'goto', p: [gx, this.air.maxAlong([f.x, f.y, f.z], [gx, gy, gz]) + 10, gz], r: 10, state: 'approaching', timeout: 30 }; o.legT = 0; return; }
    if (d < (indoor ? 1.8 : 9) || dp < (indoor ? 2.2 : 9) || (stalled && d < 25) || o.legT > (indoor ? 8 : 60)) {
      o.mode = 'land'; o.t = 0; o.landFrom = [f.x, f.y, f.z]; o.landV = [f.vx, f.vy, f.vz]; o.landDur = clamp(dp / (indoor ? 3.5 : 7), 0.6, this.isTracked(o) ? Math.max(indoor ? 2.5 : 2.2, dp / 12) : indoor ? 2.5 : 2.2);
      o.landLeg = L; this.setState(o, 'landing');
      return;
    }
    if (d < 40) { opt.avoidK = indoor ? 0 : sat((d - 16) / 24) * 0.7; opt.minClear = Math.min(5, d * 0.12); opt.turnK = 2; opt.maxDive = 1.2; opt.maxClimb = 1.1; }
    if (indoor) { opt.turnK = 3; opt.maxDive = 1.3; opt.maxClimb = 1.3; }
    steer(f, dt, dx, dy, dz, Math.min(sp, Math.max(indoor ? 3.5 : 6, d * 0.6)), opt);
  }

  tickLand(o, dt) {
    const f = o.f, L = o.landLeg, p = L.perch, st = o.st;
    if (p.follow) { const q = toV(typeof p.follow === 'function' ? p.follow() : p.follow); if (q) p.pos = q; }
    const u = Math.min(1, o.t / o.landDur), T = o.landDur;
    const E = [p.pos[0], p.pos[1] + this.standY(o), p.pos[2]], S = o.landFrom;
    // hermite swoop: arrive moving gently upward/forward with little speed
    let hx = E[0] - S[0], hz = E[2] - S[2]; const hl = hyp(hx, hz) || 1; hx /= hl; hz /= hl;
    const m0 = o.landV.map((v) => v * T * 0.8), m1 = [hx * 1.0, 0.8, hz * 1.0];
    const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const np = [0, 1, 2].map((i) => h00 * S[i] + h10 * m0[i] + h01 * E[i] + h11 * m1[i]);
    if (dt > 0) { f.vx = (np[0] - f.x) / dt; f.vy = (np[1] - f.y) / dt; f.vz = (np[2] - f.z) / dt; }
    f.x = np[0]; f.y = np[1]; f.z = np[2]; f.speed = hyp(f.vx, f.vy, f.vz);
    const face = hl > 0.5 ? Math.atan2(hx, hz) : f.yaw;
    const final = p.kind === 'roost' || p.kind === 'sill' || p.temp || p.kind === 'anchor' ? p.yaw : face;
    f.yaw = dampAngle(f.yaw, u < 0.7 ? face : final, 6, dt);
    f.pitch = damp(f.pitch, 0, 6, dt); f.roll = damp(f.roll, 0, 6, dt); f.turn = 0; f.dive = 0;
    st.flare = smooth(0.1, 0.6, u) * (1 - smooth(0.85, 1, u) * 0.5); st.legs = smooth(0.3, 0.7, u); st.perch = smooth(0.75, 1, u); st.tail = 1.1;
    flapCycle(f, dt, 0, u > 0.25 ? 1 : 0.2);
    if (u >= 1) {
      const legs = o.legs, task = o.task, yaw = f.yaw;
      o.claim = null; this.sit(o, p); o.yaw = o.f.yaw = yaw; o.yawT = final; o.task = task;
      st.fold = 0.3; st.flare = 0.3; st.crouch = 0.6; o.settleT = 1;
      this.sound('wings', o, 0.35, 20);
      if (L.stay) { o.stay = L.stay; o.legs = legs; }
      else { o.think = task === 'home' ? 8 + Math.random() * 20 : 15 + Math.random() * 40; if (task === 'home') { o.carry = null; o.task = 'rest'; } }
      o.idle = 'sit'; o.idleT = 2 + Math.random() * 3;
      this.setState(o, o.room === 'owlery' ? 'roosting' : 'perched');
    }
  }

  tickCtrl(o, dt) {
    const f = o.f, c = o.ctrl;
    o.roomT = (o.roomT || 0) - dt;
    if (o.roomT <= 0) { o.roomT = 0.3; const r = this.P.roomAt(f.x, f.y, f.z); o.room = r && !r.outdoor ? r.id : null; }
    const indoor = !!o.room;
    steer(f, dt, c.dir[0], c.dir[1], c.dir[2], Math.max(2, c.speed), { air: this.air, indoor, avoid: !indoor, avoidK: 0.8, turnK: 1.8, maxClimb: 1.3, maxDive: 1.35, minClear: 1.2, accel: 2, flap: c.flap ? c.flap : undefined, look: 1.0 });
    if (o.state !== 'possessed') this.setState(o, 'possessed');
  }

  // ------------------------------------------------------------------ animation & drawing
  animate(o, dt, near) {
    const st = o.st, f = o.f, t = this.time + o.seed;
    if (o.mode === 'posed') return;
    if (o.mode === 'perched') {
      st.fold = approach(st.fold, 1, dt * 2.5); st.flare = approach(st.flare, 0, dt * 3); st.perch = 1; st.legs = 0; st.flap = 0; st.sweep = 0; st.bank = 0;
      st.tail = damp(st.tail, 0.1, 4, dt); st.carry = 0;
      if (!near) { st.crouch = 0; st.stretchL = st.stretchR = 0; st.headYaw = st.headPitch = st.headRoll = 0; return; }
      st.crouch = damp(st.crouch, o.idle === 'sleep' ? 0.5 : 0, 3, dt);
      st.breathe = Math.sin(t * 2.2);
      const ic = o.idleClock || 0;
      let ty = o.lookYaw, tp = o.lookPitch, tr = o.lookRoll, lid = 0, sl = 0, sr = 0, rate = 14;
      // blinking
      o.blinkT -= dt; if (o.blinkT < 0) { o.blink = 1; if (o.blinkT < -0.16) { o.blink = 0; o.blinkT = 2 + Math.random() * 5; } }
      lid = o.blink;
      if (o.idle === 'sleep') { ty = 0; tp = 0.18; tr = 0; lid = 1; rate = 3; }
      else if (o.idle === 'preen') {
        const ph = Math.floor(ic / 1.8) % 3, nib = Math.sin(ic * 16) * 0.08;
        if (ph === 1) { ty = o.idleSide * 0.3; tp = 0.95 + nib; tr = 0; } else { ty = o.idleSide * (1.9 + ph * 0.15); tp = 0.55 + nib; tr = o.idleSide * 0.3; }
        lid = 0.6; rate = 6;
      } else if (o.idle === 'stretch') {
        const k = Math.sin(sat(ic / 3) * PI); if (o.idleSide > 0) sl = k * 0.55; else sr = k * 0.55; ty = -o.idleSide * 0.4; tp = 0; tr = -o.idleSide * 0.2 * k;
      } else {
        // saccadic head tracking
        o.lookT -= dt;
        const cam = this.ctx.camera.position, dx = cam[0] - f.x, dy = cam[1] - f.y, dz = cam[2] - f.z, d = hyp(dx, dy, dz);
        const watch = d < 4 + o.bold * 6 + (o.temper === 'curious' ? 6 : 0) && o.temper !== 'aloof' || d < 2.5;
        if (watch && (o.lookT < 1.5 || d < 3)) {
          if (o.lookT <= 0 || Math.abs(wrapAngle(Math.atan2(dx, dz) - o.yaw - o.lookYaw)) > 0.25) {
            let rel = wrapAngle(Math.atan2(dx, dz) - o.yaw);
            o.lookYaw = clamp(rel, -2.4, 2.4); o.lookPitch = clamp(-Math.atan2(dy, hyp(dx, dz)), -0.6, 0.7);
            if (o.lookT <= 0) { o.lookRoll = Math.random() < 0.3 + (o.temper === 'curious' ? 0.4 : 0) ? (Math.random() - 0.5) * 0.9 : 0; o.lookT = 0.8 + Math.random() * 2; }
          }
        } else if (o.lookT <= 0) {
          o.lookT = (0.6 + Math.random() * 3.5) * (1.4 - o.energy * 0.8);
          o.lookYaw = Math.random() < 0.25 ? 0 : (Math.random() - 0.5) * (Math.random() < 0.15 ? 4.6 : 2.6);
          o.lookPitch = (Math.random() - 0.4) * 0.5; o.lookRoll = Math.random() < 0.15 ? (Math.random() - 0.5) * 0.7 : 0;
        }
        ty = o.lookYaw; tp = o.lookPitch; tr = o.lookRoll;
        if (o.idle === 'ruffle') { tr = Math.sin(ic * 40) * 0.25 * (1 - ic / 1.2); rate = 30; }
      }
      st.headYaw = damp(st.headYaw, ty, rate, dt); st.headPitch = damp(st.headPitch, tp, rate, dt); st.headRoll = damp(st.headRoll, tr, rate, dt);
      st.blink = damp(st.blink, lid, lid > st.blink ? 30 : 14, dt);
      st.stretchL = damp(st.stretchL, sl, 5, dt); st.stretchR = damp(st.stretchR, sr, 5, dt);
      o.puff = o.idle === 'ruffle' ? Math.sin(sat(ic / 1.2) * PI) : damp(o.puff || 0, o.idle === 'sleep' ? 0.5 : 0, 2, dt);
      return;
    }
    st.phase = f.phase; st.flap = f.flap;
    st.sweep = damp(st.sweep, Math.max(f.dive * 0.85, o.tuck || 0), 6, dt);
    st.bank = damp(st.bank, clamp(f.turn / 1.5, -1, 1), 5, dt);
    st.carry = damp(st.carry, o.carry || o.dropT > 0 ? 1 : 0, 5, dt);
    st.glide = 0.05 * Math.sin(t * 0.7);
    if (o.mode === 'fly') {
      st.flare = damp(st.flare, o.dropT > 0 ? 0.5 : 0, 6, dt); st.legs = damp(st.legs, o.dropT > 0 ? 0.6 : 0, 6, dt);
      st.tail = damp(st.tail, 0.45 + Math.abs(st.bank) * 0.5 + st.flare * 0.5 - st.sweep * 0.4 + (f.speed < 6 ? 0.3 : 0), 4, dt);
      st.fold = 0; st.perch = approach(st.perch, 0, dt * 3);
    }
    st.headYaw = damp(st.headYaw, clamp(f.turn * 0.35, -0.7, 0.7), 5, dt);
    st.headPitch = damp(st.headPitch, o.task === 'hunt' ? 0.35 : 0.05, 3, dt);
    st.headRoll = damp(st.headRoll, -f.roll * 0.8, 8, dt); // head stays level through the bank
    st.blink = 0; st.stretchL = st.stretchR = 0; o.puff = 0;
  }

  render(dt) {
    if (dt === 0 && (this.sys.frame & 31) === 0 && this.perches.seen) this.adoptLatePerches();
    const cam = this.ctx.camera.position, camRoom = this.ctx.world.interiorRoom, fr = this.sys.frustum;
    for (const k in this.models) this.models[k].herd.begin();
    this.mail.begin();
    let vis = 0, budget = 30; const thr = this.thr || 1;
    const crowd = this.fliers > 30 ? 1 : 0; let fliers = 0;
    const dHome = hyp(cam[0] - this.home[0], cam[1] - this.home[1], cam[2] - this.home[2]);
    for (const o of this.owls) {
      const f = o.f, dx = f.x - cam[0], dy = f.y - cam[1], dz = f.z - cam[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const lim = o.mode === 'perched' ? (o.room ? (o.room === camRoom ? 200 : 90) : 220) : this.maxDist;
      if (d > lim && !o.ctrl && o.id !== this.followed) { o.seen = false; continue; }
      if (o.room === 'owlery' && camRoom !== 'owlery' && dHome > 90) continue;
      if (d > 12 && !fr(f.x, f.y, f.z, 2 + d * 0.05)) { o.seen = false; continue; }
      const M = o.M;
      // animation LOD: distant perched birds refresh rarely, mid-distance fliers every few frames
      // roosting birds hold still between saccades, so they are re-solved only while something moves
      let every;
      if (o.mode === 'posed') every = o.cache ? 1e9 : 0;
      else if (o.mode === 'perched') every = o.still ? (d < 60 ? 0.12 : 1.0) : d < 5 ? 0 : d < 14 ? 1 / 30 : d < 30 ? 1 / 15 : d < 60 ? 0.12 : 1.0;
      else every = d < (crowd ? 14 : 40) || o.id === this.followed ? 0 : d < 80 ? 1 / 30 : d < 200 ? 0.05 : 0.1;
      if (o.mode === 'fly') {
        fliers++;
        if (d > (crowd ? 24 : 90) && !this.isTracked(o) && o.st.sweep < 0.3 && o.st.flare < 0.3 && o.st.perch === 0 && !(o.dropT > 0)) {
          const c = o.carry ? 1 : 0, arr = f.flap < 0.15 ? M.glide[c] : M.cyc[c][((((f.phase / TAU) % 1) + 1) % 1 * 16) & 15];
          o.st.carry = c; o.st.sweep = damp(o.st.sweep, Math.max(f.dive * 0.85, o.tuck || 0), 6, dt); o.st.flare = 0; o.st.legs = 0; o.seen = false; o.still = false;
          const q = qEuler(f.yaw, -f.pitch * 0.85, f.roll), p = this._p || (this._p = [0, 0, 0]); p[0] = f.x; p[1] = f.y; p[2] = f.z;
          this.emit(o, M, p, q, d, 1, arr, 0, 0); vis++; continue;
        }
      }
      if (o.mode !== 'perched') { if (o.still) { o.still = false; o.cacheT = 0; } }
      o.cacheT -= dt; o.animAcc = (o.animAcc || 0) + dt;
      if (!o.cache || o.cacheT <= 0 || (!o.seen && o.mode !== 'posed') || (o.mode === 'posed' && o.dirty)) {
        const st = o.st, b0 = st.headYaw + st.headPitch * 3 + st.headRoll * 7 + st.blink * 11 + st.fold * 13 + st.flare + st.crouch * 5 + st.stretchL + st.stretchR + st.tail;
        this.animate(o, o.seen ? Math.min(o.animAcc, 0.5) : (dt > 0 || !o.cache ? 0.5 : 0), d < 60);
        if (!o.seen && o.mode === 'perched') { o.st.fold = 1; o.st.flare = 0; }
        const b1 = st.headYaw + st.headPitch * 3 + st.headRoll * 7 + st.blink * 11 + st.fold * 13 + st.flare + st.crouch * 5 + st.stretchL + st.stretchR + st.tail;
        const wasStill = o.still;
        o.still = o.mode === 'perched' && o.seen && dt > 0 && Math.abs(b1 - b0) < 0.004 && o.idle !== 'preen' && o.idle !== 'stretch' && o.idle !== 'ruffle';
        o.animAcc = 0; o.dirty = false;
        if (!(o.still && wasStill && o.cache) || d < 5) {
          budget--; const nb = M.skel.count * 12; o.cache ||= new Float32Array(nb);
          M.poser.solve(o.st).write(o.cache, 0);
          o.m0 = M.poser.morph[0]; o.m1 = M.poser.morph[1];
        }
        if (o.still && !wasStill) every = d < 60 ? 0.12 : 1.0; else if (!o.still && wasStill) every = 0;
        if (thr > 1.05 && d > 8 && !o.ctrl && o.mode !== 'posed') every = Math.max(every, 1 / 60) * thr;
        o.cacheT = every * (0.8 + Math.random() * 0.4);
        const key = Math.round(o.st.blink * 20) + Math.round(o.wet * 10) * 100 + Math.round((o.puff || 0) * 10) * 2000;
        if (key !== o.dkey) { o.dkey = key; this.R.setSlot(o.look, LS.D2, o.wet, 0, o.st.blink, (o.puff || 0) * 0.8); }
      }
      o.seen = true;
      const air = 1 - o.st.perch;
      const bob = Math.sin(f.phase + 1.2) * 0.025 * f.flap * o.scale * air;
      const q = qEuler(f.yaw, -f.pitch * 0.85 * air, f.roll * air);
      const p = this._p || (this._p = [0, 0, 0]); p[0] = f.x; p[1] = f.y + bob; p[2] = f.z;
      if (this.emit(o, M, p, q, d, air, o.cache, o.m0, o.m1)) vis++;
    }
    this.stats.visible = vis; this.fliers = fliers;
    // adaptive throttle keeps the number of pose solves per frame near budget
    if (dt > 0) this.thr = clamp(thr * (budget < 0 ? 1.1 : 0.97), 1, 4);
    this.mail.render(cam);
    for (const k in this.models) this.models[k].herd.end();
    this.mail.end();
  }
  emit(o, M, p, q, d, air, arr, m0, m1) {
    {
      const inside = o.room ? (o.room === 'owlery' ? 0.6 : 0.85) : 0;
      const i = M.herd.push(p, q, o.scale, o.look, inside, m0, m1);
      if (i < 0) return false;
      M.herd.raw(i, arr);
      if (o.carry && d < 120) {
        const off = qRot(q, o.st.perch > 0.5 ? [0, -0.02, 0.13 * o.scale] : [0, -0.15 * o.scale - (o.carry === 'parcel' ? 0.06 : 0), -0.07 * o.scale]);
        const sw = Math.sin(this.time * 3 + o.seed) * 0.15;
        this.mail.draw(o.carry, [p[0] + off[0], p[1] + off[1], p[2] + off[2]], qMul(q, qEuler(0.3, o.carry === 'parcel' ? sw * 0.5 : 0.9 + sw, 0)), inside, (o.carry === 'parcel' ? Math.min(1.3, 0.8 + o.scale * 0.3) : 1.35) * (this.isTracked(o) ? 1 : 1 + 0.6 * sat((d - 8) / 30)));
      }
    }
    return true;
  }

  info(o) {
    if (!o) return null;
    const f = o.f, air = o.mode !== 'perched';
    const cp = Math.cos(f.pitch);
    return { id: o.id, kind: 'owl', name: o.name, nameZh: o.nameZh, species: o.species, speciesName: o.D.label, speciesZh: SPECIES_ZH[o.species], temperament: o.temper, size: +o.scale.toFixed(2),
      position: [f.x, f.y, f.z], forward: air ? [Math.sin(f.yaw) * cp, Math.sin(f.pitch), Math.cos(f.yaw) * cp] : [Math.sin(o.yaw), 0, Math.cos(o.yaw)],
      velocity: [f.vx, f.vy, f.vz], speed: f.speed, yaw: f.yaw, roll: f.roll, state: o.state, task: o.task, carrying: o.carry || null, room: o.room, flying: air, possessed: !!o.ctrl,
      goal: this.legGoal(o)?.slice() || null, followed: this.isTracked(o) };
  }
}

export function toV(v) {
  if (!v) return null;
  if (typeof v === 'number') return null;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) { if (v.length === 2) return [v[0], 0, v[1]]; return isFinite(v[0]) && isFinite(v[1]) && isFinite(v[2]) ? [+v[0], +v[1], +v[2]] : null; }
  if (typeof v === 'object') { if (typeof v.x === 'number') return [v.x, v.y || 0, v.z || 0]; return toV(v.position || v.pos); }
  return null;
}
