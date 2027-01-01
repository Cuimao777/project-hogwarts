// Wild fliers: crow flocks and raven pairs by day, bats at dusk, fireflies on summer evenings.
import { buildCorvid, corvidLook, buildBat, batLook } from './corvid.js';
import { defaultBirdState, BirdPoser } from './birdPose.js';
import { Perches } from './perches.js';
import { toV } from './owls.js';
import { getSprites } from '../core/sprites.js';
import { makeFlyer, placeFlyer, steer, flapCycle } from '../core/flight.js';
import { qEuler } from '../core/rig.js';
import { clamp, sat, lerp, smooth, damp, wrapAngle, approach, rng, TAU, PI, fract } from '../core/util.js';

const hyp = Math.hypot, rnd = Math.random, rr = (a, b) => a + (b - a) * rnd(), pick = (a) => a[(rnd() * a.length) | 0];

export async function create(sys, turn) {
  const { ctx, R, air } = sys, P = ctx.plan, T = ctx.terrain, W = ctx.world;
  const [sprites, crow, raven] = await Promise.all([getSprites(sys), sys.prewarm.take('crow'), sys.prewarm.take('raven'), sys.R.ready]);
  await turn?.();
  const prebuilt = { crow, raven };
  const corvid = (k) => { const M = prebuilt[k]; if (!M) return buildCorvid(k); M.state = defaultBirdState; M.poser = () => new BirdPoser(M.rig); return M; };
  const seed = rng('wild-fliers');
  const birds = [], byId = new Map(), flocks = [], colonies = [], swarms = [];
  let time = 0, uid = 0, perches = null, vis = 0, glowN = 0;

  // ------------------------------------------------------------------ models with baked flap cycles
  const models = {};
  function addModel(key, M, cap, lods, o) {
    M.herd = R.herd(key, M.geos.map((geo, i) => ({ geo, distance: lods[i] })), { capacity: cap, bones: M.skel.count, texPerM: 5000, pad: 0.4, ...o });
    M.P = M.poser();
    M.bake = (st) => { const a = new Float32Array(M.skel.count * 12); M.P.solve({ ...M.state(), ...st }).write(a, 0); return { a, m: M.P.morph[0] }; };
    models[key] = M; return M;
  }
  const NF = 16;
  for (const k of ['crow', 'raven']) {
    const M = addModel(k, corvid(k), k === 'crow' ? 80 : 20, [10, 35, 450], { shadowDistance: 40 });
    M.cyc = [0.5, 1].map((A) => Array.from({ length: NF }, (_, i) => M.bake({ flap: A, phase: (i / NF) * TAU, tail: 0.5 })));
    M.glide = M.bake({ flap: 0, tail: 0.5, glide: 0.04 });
    M.sit = [0, 0.9, -0.9].map((y) => M.bake({ perch: 1, fold: 1, tail: 0.1, headYaw: y }));
    M.looks = [0, 1, 2, 3].map(() => R.allocLook(corvidLook(seed, k)));
  }
  {
    const M = addModel('bat', buildBat(), 120, [6, 18, 140], { castShadow: false });
    M.cyc = Array.from({ length: NF }, (_, i) => M.bake({ flap: 1, wphase: (i / NF) * TAU }));
    M.looks = [0, 1, 2].map(() => R.allocLook(batLook(seed)));
  }

  // ------------------------------------------------------------------ schedule
  let sun = W.sunTimes(), sunSeason = W.season;
  const sunT = () => { if (sunSeason !== W.season) { sun = W.sunTimes(); sunSeason = W.season; } return sun; };
  const sinceSet = () => ((W.hour - sunT().set + 36) % 24) - 12;
  const toRise = () => ((sunT().rise - W.hour + 36) % 24) - 12;
  const foul = () => W.weather.rain * 0.8 + W.weather.storm + W.weather.snowfall * 0.6;
  const crowsAwake = () => toRise() < 0.4 && sinceSet() < 0.5;
  const batLevel = () => {
    const { rise, set } = sunT(), len = (rise - set + 24) % 24;
    let s = (W.hour - set + 24) % 24; if (s > 23) s -= 24; // hours since sunset
    if (s > len + 0.2) return 0;
    const k = smooth(-0.4, 0.3, s) * Math.max(1 - 0.65 * smooth(2, 4, s), 0.6 * smooth(len - 1.5, len - 0.6, s)) * (1 - smooth(len - 0.4, len + 0.2, s));
    return k * (1 - W.seasonW[3]) * sat(1 - foul() * 1.5);
  };
  const flyLevel = () => {
    const warm = sat(W.seasonW[1] * 1.3 + W.seasonW[0] * 0.15);
    const s = sinceSet();
    return warm * smooth(0.0, 0.8, s) * (1 - smooth(4, 6, s)) * sat(1 - foul() * 2) * sat(1.4 - W.wind.strength);
  };

  // ------------------------------------------------------------------ corvids
  function mkBird(kind, F, o = {}) {
    const raven = kind === 'raven', M = models[kind];
    const b = { id: `${kind}_${++uid}`, kind, M, F, scale: (raven ? 1.3 : 1.0) * rr(0.92, 1.08) * (o.scale || 1), look: pick(M.looks),
      f: makeFlyer({ cruise: raven ? 11 : 10.5, turn: raven ? 1.3 : 1.8, flapHz: raven ? 2.8 : 3.6, agility: 1.1, clear: 4, margin: 6, glideBias: raven ? 0.85 : 0.25 }),
      st: defaultBirdState(), mode: 'sit', state: 'perched', t: 0, delay: 0, perch: null, spot: null, off: [rr(-1, 1), rr(-0.5, 0.5), rr(-1, 1)], seed: rnd() * 50,
      acc: 0, cache: null, cacheT: 0, act: 'sit', actT: rr(0, 4), ly: 0, lp: 0, ...o };
    birds.push(b); byId.set(b.id, b); F?.members.push(b);
    return b;
  }
  const stand = (b) => b.M.rig.stand * b.scale;
  function sitAt(b, p, yaw, perch) {
    drop(b); b.mode = 'sit'; b.perch = perch || null; if (perch) perches.claim(perch, b);
    b.ground = !perch; b.gy = p[1];
    const f = b.f; f.x = p[0]; f.y = p[1] + stand(b); f.z = p[2]; f.yaw = yaw; f.vx = f.vy = f.vz = f.speed = f.pitch = f.roll = f.turn = f.flap = f.dive = 0;
    Object.assign(b.st, { perch: 1, fold: 1, flap: 0, flare: 0, legs: 0, sweep: 0, tail: 0.1, bank: 0, lean: 0 });
    b.state = b.ground ? 'foraging' : 'perched'; b.cacheT = 0; b.seen = false;
  }
  function drop(b) { if (b.perch) perches.release(b.perch, b); if (b.claim) perches.release(b.claim, b); b.perch = b.claim = null; }
  function launch(b, p, yaw, sp) {
    drop(b); placeFlyer(b.f, p, yaw, sp ?? b.f.cruise); b.mode = 'fly'; b.t = 0; b.state = 'flying'; b.spot = null;
    Object.assign(b.st, { perch: 0, fold: 0, flare: 0, legs: 0, lean: 0, crouch: 0, headYaw: 0, headPitch: 0, tail: 0.5 });
  }
  function takeoff(b) {
    if (b.mode !== 'sit') return;
    const f = b.f; drop(b); placeFlyer(f, [f.x, f.y, f.z], f.yaw, 3); f.flap = 1; b.mode = 'up'; b.t = 0; b.state = 'takeoff'; b.spot = null; b.st.lean = 0; b.st.crouch = 0;
  }

  /** Give up a touchdown whose spot was cleared or replaced and carry on flying. */
  function abortLanding(b) {
    if (b.mode !== 'land') return;
    b.mode = 'fly'; b.t = 0; b.final = false; b.clrT = 0; b.l0 = null; b.state = 'flying';
    Object.assign(b.st, { perch: 0, fold: 0, flare: 0, legs: 0 });
    if (b.temp && !b.path && !b.orbit) b.orbit = [b.f.x, b.f.y, b.f.z];
  }

  const openGround = (x, z) => { const h = T.heightFast(x, z); return h > 1.5 && air.dist(x, h + 1, z) > 8 && T.forestAt(x, z) < 0.3 && Math.abs(T.heightFast(x + 2, z) - h) < 0.8; };
  function groundSpot(c, r) { for (let i = 0; i < 12; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d; if (openGround(x, z)) return [x, T.heightAt(x, z), z]; } return null; }
  function perchNear(c, r) {
    const L = perches.outdoor; let best = null, bs = 1e9;
    for (let i = 0; i < 40; i++) { const p = L[(rnd() * L.length) | 0]; if (!p || p.taken || p.owner) continue; const d = hyp(p.pos[0] - c[0], p.pos[2] - c[1]); if (d < r && d < bs) { bs = d; best = p; } }
    return best;
  }

  function flock(kind, n, home, o) {
    const F = { kind, home, c: home.slice(), members: [], mode: 'sit', t: 0, dur: 0, goal: null, dir: rnd() < 0.5 ? 1 : -1, r: 30, ...o };
    for (let i = 0; i < n; i++) mkBird(kind, F);
    flocks.push(F); return F;
  }
  function populate() {
    const tw = (id, h = 10) => { const b = P.building(id); return [b.center[0], (b.apexY || b.topY) + h, b.center[1]]; };
    flock('crow', 18, tw('north_tower', -10), { fields: [[-60, -290], [60, -300], [-245, -175]], roost: tw('northeast_tower', 0) });
    flock('crow', 16, tw('sentinel_tower', -15), { fields: [[330, -230], [380, -150], [300, -120]], roost: tw('far_gate_tower', 0) });
    flock('crow', 16, [-470, air.ground(-470, -200) + 40, -200], { fields: [[-440, -200], [-420, -300], [-330, -120], [-500, -140]], roost: [-560, air.ground(-560, -260) + 20, -260], wild: true });
    flock('raven', 2, tw('ravenclaw_tower', 5), { fields: [], roost: tw('ravenclaw_tower', 0), soar: true });
    flock('raven', 2, tw('astronomy_tower', 15), { fields: [], roost: tw('astronomy_tower', 0), soar: true });
    flock('raven', 3, [-700, air.ground(-700, -400) + 50, -400], { fields: [[-450, -420]], roost: [-700, air.ground(-700, -400) + 25, -400], soar: true, wild: true });
  }

  /** Assign each member a resting place around `c`. */
  function assign(F, c, onGround) {
    for (const b of F.members) {
      drop(b); b.spot = null; abortLanding(b);
      if (onGround) { const p = groundSpot(c, 7); if (p) { b.spot = { pos: p, yaw: rnd() * TAU }; continue; } }
      const p = perchNear(c, F.wild ? 60 : 90);
      if (p) { perches.claim(p, b); b.claim = p; b.spot = { pos: p.pos, yaw: p.yaw, perch: p }; }
    }
  }
  function setFlock(F, mode, instant) {
    F.mode = mode; F.t = 0; F.a0 = rnd() * TAU;
    if (mode === 'circle') {
      F.dur = F.soar ? rr(60, 140) : rr(25, 60); F.r = F.soar ? rr(25, 45) : rr(16, 28); F.dir = rnd() < 0.5 ? 1 : -1;
      F.goal = [F.home[0] + rr(-30, 30), F.home[1] + rr(0, 25), F.home[2] + rr(-30, 30)];
      F.goal[1] = Math.max(F.goal[1], air.ceiling(F.goal[0], F.goal[2]) + 15);
    } else if (mode === 'forage') {
      const c = pick(F.fields); F.dur = rr(80, 150); F.goal = [c[0], air.ground(c[0], c[1]), c[1]]; assign(F, c, true);
    } else if (mode === 'perch' || mode === 'roost') {
      const c = mode === 'roost' ? F.roost : F.home; F.dur = mode === 'roost' ? 1e9 : rr(60, 110); F.goal = c.slice(); assign(F, [c[0], c[2]], false);
    }
    for (const b of F.members) {
      b.delay = rr(0, mode === 'circle' ? 2.5 : 5); b.final = false; b.clrT = 0; if (b.mode === 'fly') b.t = 0;
      if (mode === 'circle') { b.spot = null; abortLanding(b); if (b.claim) { perches.release(b.claim, b); b.claim = null; } }
      if (instant) {
        b.delay = 0; b.hidden = false;
        if (mode === 'circle') { const a = F.a0 + rr(-0.6, 0.6), r = F.r * rr(0.7, 1.2); launch(b, [F.goal[0] + Math.cos(a) * r, F.goal[1] + b.off[1] * 10, F.goal[2] + Math.sin(a) * r], Math.atan2(-Math.sin(a) * F.dir, Math.cos(a) * F.dir)); }
        else if (b.spot) { const s = b.spot; sitAt(b, s.pos, s.yaw, s.perch); b.spot = null; }
        else b.hidden = true;
      } else if (b.hidden && mode !== 'roost') {
        b.hidden = false; launch(b, [F.roost[0] + rr(-10, 10), F.roost[1] + 10, F.roost[2] + rr(-10, 10)], rnd() * TAU);
      }
    }
  }
  function nextFlock(F) {
    if (!crowsAwake()) return F.mode !== 'roost' && setFlock(F, 'roost');
    const r = rnd();
    if (foul() > 0.7) { if (F.mode === 'perch') { F.t = 0; return; } return setFlock(F, 'perch'); }
    if (F.mode === 'circle') return setFlock(F, F.fields.length && r < (F.wild ? 0.8 : 0.55) ? 'forage' : F.wild ? 'circle' : 'perch');
    return setFlock(F, 'circle');
  }

  function flyTo(b, dt, g, sp, o) {
    const f = b.f, dx = g[0] - f.x, dy = g[1] - f.y, dz = g[2] - f.z, d = hyp(dx, dz) || 1;
    steer(f, dt, dx / d, clamp(dy / Math.max(d, 8), -0.7, 0.6) * 1.3, dz / d, sp, o);
    return d;
  }
  const OPT = { air, minClear: 6 }, OPT2 = { air, minClear: 0.3, avoid: false, turnK: 1.8, maxDive: 0.9, flap: 0.7 };

  function tickBird(b, dt, d) {
    const f = b.f, F = b.F; b.t += dt;
    if (b.posed) return;
    if (b.mode === 'land' && (!b.spot?.pos || !b.l0)) abortLanding(b);
    if (b.delay > 0) { b.delay -= dt; if (b.mode === 'sit') { sitTick(b, dt, d); return; } }
    if (b.mode === 'sit') {
      if (!b.temp && F && (F.mode === 'circle' || b.spot)) { const s = b.spot, c = b.claim; b.claim = null; takeoff(b); b.spot = s; b.claim = c; return; }
      if (!b.temp && !sys.calm && d < 9 && b.ground) { // flush the flock
        sys.sound('wings', [f.x, f.y, f.z], 0.6, 40); sys.sound('bird_caw', [f.x, f.y, f.z], 1, 80);
        setFlock(F, 'circle'); for (const m of F.members) m.delay = rr(0, 0.8); return;
      }
      return sitTick(b, dt, d);
    }
    const st = b.st;
    if (b.mode === 'up') {
      steer(f, dt, Math.sin(f.yaw), 0.5, Math.cos(f.yaw), f.cruise, { air, avoid: false, minClear: 0.1, flap: 1, accel: 2.5 });
      st.perch = approach(st.perch, 0, dt * 3); st.fold = approach(st.fold, 0, dt * 4);
      if (b.t > 1.2) { b.mode = 'fly'; b.t = 0; st.perch = st.fold = 0; b.state = 'flying'; }
    } else if (b.mode === 'fly') {
      st.perch = st.fold = 0;
      if (b.temp) {
        if (b.path) { const g = b.path[0]; if (flyTo(b, dt, g, f.cruise * 1.2, { air, minClear: 1.5, avoid: false }) < 5) { b.path.shift(); if (!b.path.length) { b.path = null; b.until = Math.min(b.until, time + 3); b.orbit = [f.x, f.y, f.z]; } } }
        else orbit(b, dt, b.orbit, 12, 1);
      } else if (b.spot) {
        const s = b.spot.pos, hd = hyp(s[0] - f.x, s[2] - f.z), up = f.y - s[1];
        if (hd > 40 && !b.final) {
          // cruise high, clearing whatever lies between
          b.clrT = (b.clrT || 0) - dt;
          if (b.clrT <= 0) { b.clrT = 2; const k = Math.min(1, 80 / hd); b.clr = air.maxAlong([f.x, 0, f.z], [f.x + (s[0] - f.x) * k, 0, f.z + (s[2] - f.z) * k]) + 10; }
          flyTo(b, dt, [s[0], Math.max(b.clr, s[1] + Math.min(30, (hd - 20) * 0.4)), s[2]], f.cruise * 1.2, OPT);
        } else {
          b.final = true;
          if (up > hd * 0.8 + 8) orbit(b, dt, [s[0], s[1], s[2]], 14, 1); // spiral down
          else flyTo(b, dt, [s[0], s[1] + stand(b) + Math.max(0, hd - 6) * 0.3, s[2]], clamp(hd * 0.4, 4, f.cruise), OPT2);
          st.flare = damp(st.flare, hd < 12 && up < 8 ? 1 : 0, 4, dt); st.legs = st.flare;
        }
        b.state = b.final ? 'landing' : 'flying';
        if ((hd < 6 && Math.abs(up) < 6) || (b.t > 100 && d > 150) || b.t > 160) { b.mode = 'land'; b.t = 0; b.l0 = [f.x, f.y, f.z]; b.final = false; }
      } else if (F.mode === 'circle') {
        if (st.flare > 0) { st.flare = approach(st.flare, 0, dt * 2); st.legs = st.flare; }
        orbit(b, dt, F.goal, F.r, F.dir);
        b.state = f.flap < 0.2 ? 'soaring' : 'flying';
      } else {
        // no free perch: melt away into the trees
        if (st.flare > 0) { st.flare = approach(st.flare, 0, dt * 2); st.legs = st.flare; }
        const hd = flyTo(b, dt, [F.goal[0], F.goal[1] + 15, F.goal[2]], f.cruise, OPT);
        if ((hd < 20 || b.t > 60) && (d > 120 || b.t > 120)) b.hidden = true;
      }
    } else if (b.mode === 'land') {
      const s = b.spot, u = Math.min(1, b.t / 0.9), e = 1 - (1 - u) ** 2;
      f.x = lerp(b.l0[0], s.pos[0], e); f.y = lerp(b.l0[1], s.pos[1] + stand(b), e); f.z = lerp(b.l0[2], s.pos[2], e);
      f.pitch = damp(f.pitch, 0, 6, dt); f.roll = damp(f.roll, 0, 6, dt); flapCycle(f, dt, 0, 1);
      st.flare = 1; st.legs = 1; st.perch = smooth(0.6, 1, u);
      if (u >= 1) { sitAt(b, s.pos, s.perch ? s.yaw : f.yaw, s.perch); b.spot = null; st.fold = 0.3; return; }
    }
    st.phase = f.phase; st.flap = f.flap; st.bank = clamp(f.turn / 1.5, -1, 1); st.sweep = f.dive * 0.7;
    st.tail = 0.5 + st.flare * 0.5; st.headRoll = -f.roll * 0.7;
  }
  function orbit(b, dt, c, r, dir) {
    const f = b.f, w = time * 0.05;
    const cx = c[0] + Math.sin(w + 1) * r * 0.4, cz = c[2] + Math.cos(w * 0.8) * r * 0.4;
    const rx = f.x - cx, rz = f.z - cz, d = hyp(rx, rz) || 1, want = r * (0.85 + 0.25 * b.off[0]);
    const k = clamp((want - d) / want, -1.5, 1) * 1.4;
    const ty = c[1] + b.off[1] * 8 + Math.sin(time * 0.3 + b.seed) * 3;
    // keep the flock loosely bunched
    let coh = 1; if (b.F && b.F.members[0] !== b && b.F.members[0].mode === 'fly') { const L = b.F.members[0].f, ahead = ((L.x - f.x) * f.vx + (L.z - f.z) * f.vz) / (f.speed || 1); coh = 1 + clamp(ahead * 0.02, -0.2, 0.25); }
    steer(f, dt, (-rz / d) * dir + (rx / d) * k, clamp((ty - f.y) * 0.05, -0.5, 0.5), (rx / d) * dir + (rz / d) * k, f.cruise * (d > want * 2 ? 1.2 : coh), OPT);
  }
  function sitTick(b, dt, d) {
    const st = b.st, f = b.f;
    st.fold = approach(st.fold, 1, dt * 2.5); st.flare = approach(st.flare, 0, dt * 4); st.legs = 0; st.flap = 0; st.bank = 0; st.sweep = 0; st.headRoll = 0;
    if (d > 60) return;
    b.actT -= dt;
    const asleep = b.script === 'sleep' || (!b.temp && !crowsAwake());
    if (asleep) { b.state = 'roosting'; st.crouch = 0.5; st.headYaw = damp(st.headYaw, 2.2, 3, dt); st.headPitch = damp(st.headPitch, 0.5, 3, dt); st.lean = 0; return; }
    st.crouch = 0;
    if (b.actT <= 0) {
      const r = rnd();
      if (b.ground && !b.temp) { b.act = r < 0.45 ? 'peck' : r < 0.8 ? 'walk' : 'look'; b.actT = b.act === 'walk' ? rr(1, 3) : rr(1, 3.5); if (b.act === 'walk') b.tyaw = f.yaw + rr(-1.5, 1.5); }
      else { b.act = r < 0.15 ? 'preen' : 'look'; b.actT = rr(0.8, 3.5); }
      b.ly = b.act === 'preen' ? 2.2 * (rnd() < 0.5 ? 1 : -1) : rnd() < 0.3 ? 0 : rr(-1.6, 1.6); b.lp = b.act === 'preen' ? 0.6 : rr(-0.2, 0.3);
      if (rnd() < 0.04) sys.sound('bird_caw', [f.x, f.y, f.z], 0.8, 70);
    }
    let lean = 0, ly = b.ly, lp = b.lp, bob = 0;
    if (b.act === 'peck') { const k = Math.max(0, Math.sin(time * 7 + b.seed)); lean = 0.55 + k * 0.25; lp = 0.9; ly = 0; b.state = 'foraging'; }
    else if (b.act === 'walk') {
      f.yaw += clamp(wrapAngle(b.tyaw - f.yaw), -4 * dt, 4 * dt);
      const nx = f.x + Math.sin(f.yaw) * 0.6 * dt, nz = f.z + Math.cos(f.yaw) * 0.6 * dt;
      if (b.F && hyp(nx - b.F.goal[0], nz - b.F.goal[2]) > 14) b.tyaw = Math.atan2(b.F.goal[0] - f.x, b.F.goal[2] - f.z);
      f.x = nx; f.z = nz; if ((b.gT = (b.gT || 0) - dt) < 0) { b.gT = 0.25; b.gy = T.heightFast(nx, nz); }
      const ph = time * 14 + b.seed; bob = Math.abs(Math.sin(ph)) * 0.012; lp = Math.sin(ph * 2) * 0.15 + 0.1; ly = 0; lean = 0.2; b.state = 'walking';
    } else {
      if (d < 15) { const c = ctx.camera.position; ly = clamp(wrapAngle(Math.atan2(c[0] - f.x, c[2] - f.z) - f.yaw), -2, 2); }
      if (b.ground) b.state = 'foraging';
    }
    f.y = b.gy + stand(b) + bob - lean * 0.04;
    st.lean = damp(st.lean, lean, 8, dt); st.headYaw = damp(st.headYaw, ly, 12, dt); st.headPitch = damp(st.headPitch, lp, 12, dt);
  }

  // ------------------------------------------------------------------ bats
  function mkBat(C, o = {}) {
    const M = models.bat;
    const b = { id: `bat_${++uid}`, kind: 'bat', M, C, scale: rr(1.3, 1.7) * (o.scale || 1), look: pick(M.looks), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, ph: rnd() * TAU, hz: rr(8, 11),
      g: [0, 0, 0], gt: 0, rank: rnd(), on: false, state: 'roosting', seed: rnd() * 50, ...o };
    birds.push(b); byId.set(b.id, b); C.members.push(b); return b;
  }
  function colony(c, r, n, o = {}) { const C = { c, r, h: o.h || 6, members: [], ...o }; for (let i = 0; i < n; i++) mkBat(C); colonies.push(C); return C; }
  function batGoal(b) {
    const C = b.C;
    for (let i = 0; i < 6; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * C.r, x = C.c[0] + Math.cos(a) * d, z = C.c[2] + Math.sin(a) * d;
      let y = C.c[1] + rr(-1, 1) * C.h;
      if (C.skim) y = Math.max(air.ground(x, z), 0) + rr(0.8, C.h);
      if (C.free || air.dist(x, y, z) > 3) { b.g[0] = x; b.g[1] = y; b.g[2] = z; break; }
    }
    b.gt = rr(0.4, 1.6);
  }
  function wakeBat(b, from) { batGoal(b); const p = from || b.g; b.x = p[0]; b.y = p[1]; b.z = p[2]; b.yaw = rnd() * TAU; b.vx = Math.sin(b.yaw) * 5; b.vz = Math.cos(b.yaw) * 5; b.vy = 0; b.on = true; b.state = 'hawking'; batGoal(b); }
  function tickBat(b, dt) {
    b.gt -= dt;
    let dx = b.g[0] - b.x, dy = b.g[1] - b.y, dz = b.g[2] - b.z; const d = hyp(dx, dy, dz) || 1;
    if (b.gt <= 0 || d < 1.5) batGoal(b);
    dx /= d; dy /= d; dz /= d;
    const sp = 6 + Math.sin(time * 1.3 + b.seed) * 1.5;
    // erratic jinks
    const j = Math.sin(time * 5 + b.seed) * 0.5 + Math.sin(time * 8.3 + b.seed * 2) * 0.3;
    const tx = (dx - dz * j) * sp, tz = (dz + dx * j) * sp, ty = dy * sp * 0.7 + Math.sin(time * 4 + b.seed) * 1.2;
    const k = 1 - Math.exp(-3.5 * dt);
    b.vx += (tx - b.vx) * k; b.vy += (ty - b.vy) * k; b.vz += (tz - b.vz) * k;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const ny = Math.atan2(b.vx, b.vz), turn = wrapAngle(ny - b.yaw) / Math.max(dt, 1e-3);
    b.yaw = ny; b.roll = damp(b.roll, clamp(-turn * 0.25, -1, 1), 6, dt);
    b.ph += dt * b.hz * TAU;
  }
  function populateBats() {
    const H = P.harbour, m = H.mouth.pos;
    const hb = P.findAnchors('bats')[0]?.pos || [H.basin.center[0], 9, H.basin.center[1]];
    colony([hb[0], Math.min(hb[1], 10), hb[2]], 12, 12, { h: 3, free: true, cave: true, from: hb });
    colony([m[0] - 12, 6, m[2] + 26], 30, 16, { h: 8, skim: true, from: [m[0], 5, m[2]] });
    const bt = P.building('bell_tower'); colony([bt.center[0] + 25, bt.topY - 20, bt.center[1] + 20], 30, 14, { h: 10 });
    const ct = P.courtyards[0]; colony([ct.center[0], ct.y + 12, ct.center[1]], ct.radius * 0.7, 8, { h: 5 });
    colony([-360, 4, 110], 40, 16, { h: 6, skim: true });
    colony([-440, 0, -180], 30, 10, { h: 9, skim: true });
    colony([-20, 0, -150], 35, 10, { h: 10, skim: true });
    const br = P.bridges[0]; colony([(br.from[0] + br.to[0]) / 2, 50, (br.from[2] + br.to[2]) / 2], 20, 10, { h: 8 });
  }
  const batWant = (b, lvl) => b.rank < (b.C.cave ? Math.max(lvl, 0.3 * (1 - W.seasonW[3])) : lvl);

  // ------------------------------------------------------------------ fireflies
  function swarm(c, r, n, o = {}) {
    if (!o.temp) n = Math.round(n * 1.4);
    const S = { id: `fireflies_${++uid}`, c, r, n, flies: [], ...o };
    for (let i = 0; i < n; i++) {
      let x, z, y;
      for (let k = 0; k < 6; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r; x = c[0] + Math.cos(a) * d; z = c[1] + Math.sin(a) * d; y = T.heightFast(x, z); if (y > -0.5 || o.y !== undefined) break; }
      S.flies.push({ x, z, y: (o.y ?? Math.max(y, 0)) + rr(0.6, 3), a: rr(0.5, 2.5), s: rr(0.1, 0.35), p: rnd() * 100, per: rr(2.2, 4.5), rank: rnd() });
    }
    swarms.push(S); return S;
  }
  function populateFlies() {
    for (const [x, z, r, n] of [[-380, 75, 40, 70], [-300, 60, 30, 40], [-520, 90, 40, 60], [-600, 140, 50, 70], [640, 200, 50, 60], [420, 130, 40, 50], [-480, -260, 35, 50], [-500, -120, 30, 40], [-420, -470, 30, 40], [-330, -560, 35, 40], [-930, -470, 30, 50], [-1180, -260, 28, 40], [-660, -230, 14, 20], [-140, -330, 30, 30]]) swarm([x, z], r, n);
  }

  // ------------------------------------------------------------------ spawns
  function spawn(kind, o) {
    const cam = ctx.camera, p = toV(o.position) || [cam.position[0] + cam.forward[0] * 10, cam.position[1], cam.position[2] + cam.forward[2] * 10];
    const script = o.script || (kind === 'bat' ? 'fly' : 'idle'), n = clamp(o.count || 1, 1, 30);
    const yaw = o.yaw ?? Math.atan2(cam.position[0] - p[0], cam.position[2] - p[2]);
    if (kind === 'firefly') { const S = swarm([p[0], p[2]], o.radius || 6, clamp(o.count || 40, 1, 200), { y: p[1] - 0.5, temp: true, until: o.duration ? time + o.duration : Infinity }); return S.id; }
    if (kind === 'bat') {
      const C = colony(p.slice(), o.radius || 6, 0, { h: 2, free: true, temp: true });
      let first;
      for (let i = 0; i < n; i++) { const b = mkBat(C, { temp: true, until: o.duration ? time + o.duration : script === 'flyby' || script === 'cross' ? time + 20 : Infinity }); wakeBat(b, [p[0] + rr(-1, 1), p[1], p[2] + rr(-1, 1)]); if (o.pose) { b.posed = o.pose; b.x = p[0]; b.y = p[1]; b.z = p[2]; b.yaw = yaw; b.roll = 0; } first ||= b; }
      return first.id;
    }
    let first;
    for (let i = 0; i < n; i++) {
      const b = mkBird(kind, null, { temp: true, script, scale: o.scale, until: o.duration ? time + o.duration : script === 'flyby' || script === 'cross' ? time + 20 : Infinity });
      first ||= b;
      const q = i ? [p[0] + rr(-3, 3), p[1] + rr(-1, 1), p[2] + rr(-3, 3)] : p;
      if (o.pose) { launch(b, q, yaw, 0); Object.assign(b.st, o.pose); b.posed = true; b.f.y += stand(b) * b.st.perch; b.state = 'posed'; continue; }
      if (script === 'flyby' || script === 'cross') {
        const d = toV(o.dir) || [Math.sin(o.yaw ?? yaw + PI / 2), 0, Math.cos(o.yaw ?? yaw + PI / 2)], l = hyp(d[0], d[2]) || 1, L = (o.lead ?? 25) + i * 1.5;
        launch(b, [q[0] - (d[0] / l) * L, q[1] + 1, q[2] - (d[2] / l) * L], Math.atan2(d[0], d[2]));
        b.path = [q, [q[0] + (d[0] / l) * 120, q[1] + 10, q[2] + (d[2] / l) * 120]]; b.state = 'flyby';
      } else if (script === 'fly' || script === 'circle') { launch(b, q, yaw); b.orbit = p.slice(); }
      else {
        let y = ctx.collision.groundHeight(q[0], q[2], p[1] + 1); if (!isFinite(y) || (script === 'perch' && Math.abs(y - p[1]) > 2)) y = p[1];
        sitAt(b, [q[0], y, q[2]], yaw); b.ground = script !== 'perch'; b.state = b.ground ? 'idle' : 'perched';
      }
    }
    return first.id;
  }
  function remove(id) {
    const si = swarms.findIndex((s) => s.id === id && s.temp); if (si >= 0) { swarms.splice(si, 1); return true; }
    const b = byId.get(id); if (!b?.temp) return false;
    birds.splice(birds.indexOf(b), 1); byId.delete(id);
    if (b.C) { b.C.members.splice(b.C.members.indexOf(b), 1); if (!b.C.members.length) colonies.splice(colonies.indexOf(b.C), 1); }
    return true;
  }
  const alive = (b) => (b.kind === 'bat' ? b.on : !b.hidden);
  const info = (b) => b.kind === 'bat'
    ? { id: b.id, kind: 'bat', name: 'Bat', position: [b.x, b.y, b.z], forward: [Math.sin(b.yaw), 0, Math.cos(b.yaw)], velocity: [b.vx, b.vy, b.vz], state: b.on ? b.state : 'roosting', flying: b.on }
    : { id: b.id, kind: b.kind, name: b.kind === 'raven' ? 'Raven' : 'Carrion crow', position: [b.f.x, b.f.y, b.f.z], forward: [Math.sin(b.f.yaw), 0, Math.cos(b.f.yaw)], velocity: [b.f.vx, b.f.vy, b.f.vz], state: b.hidden ? 'roosting' : b.state, flying: b.mode !== 'sit' && !b.hidden };
  for (const [k, al] of [['crow', ['rook', 'corvid', 'jackdaw', 'bird']], ['raven', []], ['bat', []]]) sys.register(k, {
    list: () => birds.filter((b) => b.kind === k && alive(b)).map((b) => b.id),
    count: () => { let n = 0; for (const b of birds) if (b.kind === k && alive(b)) n++; return n; },
    get: (id) => { const b = byId.get(id); return b && b.kind === k ? info(b) : null; }, spawn: (o) => spawn(k, o), remove }, al);
  let flyK = 0;
  sys.register('firefly', { uncounted: true, bulk: true, list: () => swarms.filter((s) => s.temp || flyK > 0.05).map((s) => s.id),
    count: () => swarms.reduce((a, s) => a + (s.temp ? s.n : Math.round(s.n * flyK)), 0),
    get: (id) => { const s = swarms.find((q) => q.id === id); return s ? { id, kind: 'firefly', name: 'Fireflies', position: [s.c[0], s.flies[0].y, s.c[1]], state: 'glowing', count: s.n } : null; },
    spawn: (o) => spawn('firefly', o), remove }, ['fireflies', 'glowworm', 'glow_worm']);
  ctx.stats('extraParticles_creatures', () => glowN);

  // ------------------------------------------------------------------ frame
  function settle() {
    const awake = crowsAwake();
    for (const F of flocks) {
      for (const b of F.members) { drop(b); b.mode = 'sit'; }
      setFlock(F, !awake ? 'roost' : foul() > 0.7 ? 'perch' : F.soar || rnd() < 0.55 ? 'circle' : 'forage', true);
    }
    const lvl = batLevel();
    for (const C of colonies) if (!C.temp) for (const b of C.members) { b.on = false; if (batWant(b, lvl)) wakeBat(b); }
    flyK = flyLevel();
  }
  let schedT = 0;
  function update(dt) {
    time += dt; schedT -= dt;
    const cam = ctx.camera.position;
    if (schedT <= 0) {
      schedT = 1; const lvl = batLevel(); flyK = damp(flyK, flyLevel(), 1, 1);
      let budget = 2;
      for (const C of colonies) if (!C.temp) for (const b of C.members) {
        const w = batWant(b, lvl);
        if (w && !b.on && budget > 0) { budget--; wakeBat(b, C.from); }
        else if (!w && b.on && !sys.frustum(b.x, b.y, b.z, 1)) b.on = false;
      }
      const awake = crowsAwake();
      for (const F of flocks) if ((F.mode === 'roost') === awake) nextFlock(F);
    }
    for (const F of flocks) { F.t += dt; if (F.t > F.dur) nextFlock(F); }
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i];
      if (b.until !== undefined && time > b.until) { remove(b.id); continue; }
      if (b.kind === 'bat') { if (b.on && !b.posed && hyp(b.x - cam[0], b.z - cam[2]) < 200) tickBat(b, Math.min(dt, 0.1)); continue; }
      if (b.hidden) continue;
      const d = hyp(b.f.x - cam[0], b.f.y - cam[1], b.f.z - cam[2]);
      const every = d < 150 || b.temp ? 0 : b.mode === 'sit' ? 1 : d < 450 ? 0.1 : 0.5;
      b.acc += dt; if (b.acc < every) continue;
      tickBird(b, Math.min(b.acc, 1), d); b.acc = 0;
    }
    for (let i = swarms.length - 1; i >= 0; i--) if (swarms[i].temp && time > swarms[i].until) swarms.splice(i, 1);
  }

  const pos = [0, 0, 0], FLY = [0.75, 1.0, 0.3];
  function render(dt) {
    const cam = ctx.camera.position;
    for (const k in models) models[k].herd.begin();
    vis = 0; glowN = 0;
    for (const b of birds) {
      const M = b.M;
      if (b.kind === 'bat') {
        if (!b.on) continue;
        const d = hyp(b.x - cam[0], b.y - cam[1], b.z - cam[2]);
        if (d > 135 || !sys.frustum(b.x, b.y, b.z, 1)) continue;
        pos[0] = b.x; pos[1] = b.y; pos[2] = b.z;
        const i = M.herd.push(pos, qEuler(b.yaw, -clamp(b.vy * 0.1, -0.5, 0.5), b.roll), b.scale, b.look, 0);
        if (i < 0) continue;
        if (b.posed) M.herd.pose(i, M.P.solve({ ...M.state(), ...b.posed })); else M.herd.raw(i, M.cyc[(fract(b.ph / TAU) * NF) | 0].a);
        vis++; continue;
      }
      if (b.hidden) continue;
      const f = b.f, d = hyp(f.x - cam[0], f.y - cam[1], f.z - cam[2]);
      if (d > (b.mode === 'sit' ? 160 : 440) || !sys.frustum(f.x, f.y, f.z, 2)) { b.seen = false; continue; }
      let arr, m;
      if (b.posed || (d < 40 && !(b.mode === 'fly'))) {
        b.cacheT -= dt;
        if (!b.cache || (!b.posed && (b.cacheT <= 0 || !b.seen))) { b.cache ||= new Float32Array(M.skel.count * 12); M.P.solve(b.st).write(b.cache, 0); b.m = M.P.morph[0]; b.cacheT = d < 15 ? 0 : 0.05; }
        arr = b.cache; m = b.m;
      } else {
        const c = b.mode === 'sit' ? M.sit[((b.seed + Math.floor(time / 4 + b.seed)) | 0) % 3] : f.flap < 0.15 ? M.glide : M.cyc[f.flap > 0.7 ? 1 : 0][(fract(f.phase / TAU) * NF) | 0];
        arr = c.a; m = c.m;
      }
      b.seen = true;
      const a = 1 - b.st.perch;
      pos[0] = f.x; pos[1] = f.y + Math.sin(f.phase + 1.2) * 0.02 * f.flap * a; pos[2] = f.z;
      const q = qEuler(f.yaw, -f.pitch * 0.85 * a, f.roll * a);
      const i = M.herd.push(pos, q, b.scale, b.look, 0, m, m);
      if (i < 0) continue;
      M.herd.raw(i, arr); vis++;
      if (b.mode === 'sit' && b.ground && d < 30) sprites.shadow.push([f.x, b.gy + 0.03, f.z], q, 0.12 * b.scale, 0.2 * b.scale, 0.4);
    }
    for (const k in models) models[k].herd.end();
    for (const S of swarms) {
      const k = S.temp ? 1 : flyK; if (k < 0.03) continue;
      if (hyp(S.c[0] - cam[0], S.c[1] - cam[2]) > 160 + S.r) continue;
      for (const F of S.flies) {
        if (F.rank > k) continue;
        const u = fract((time + F.p) / F.per), I = smooth(0, 0.12, u) * (1 - smooth(0.25, 0.55, u));
        if (I < 0.02) continue;
        const t = time * F.s + F.p;
        sprites.glow.push(F.x + Math.sin(t) * F.a + Math.sin(t * 2.3) * 0.3, F.y + Math.sin(t * 1.7) * 0.3 + u * 0.3, F.z + Math.cos(t * 0.8) * F.a, 0.12, I * 5, FLY);
        glowN++;
      }
    }
  }

  return {
    birds, flocks, colonies, swarms, models, byId, setFlock, batLevel, flyLevel,
    start() {
      perches = sys.owlSim?.perches;
      if (!perches) { perches = new Perches(ctx, air); for (const a of P.findAnchors('perch')) if (!a.room) perches.addAnchor(a, null); if (perches.outdoor.length < 80) perches.deriveRoofs(120); }
      populate(); populateBats(); populateFlies(); settle();
    },
    update, render, settle, season: settle,
    stats: () => ({ visible: vis, fireflies: glowN, bats: +batLevel().toFixed(2) }),
  };
}
