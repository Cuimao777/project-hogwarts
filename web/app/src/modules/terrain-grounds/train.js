// The scheduled express: timetable, motion, running gear, lights and steam.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, m4 } from './geo.js';
import { LOCO, LOCO_BONES, TENDER, COACH, ROD, crossZ, locomotive, tender, coach } from './rollingstock.js';

const NCOACH = 4, GAP = 0.5;

/** Precomputed speed profile for one leg. */
function makeLeg(s0, s1, dir, v0, vEnd, vmax, acc = 0.45, dec = 0.55) {
  const D = Math.abs(s1 - s0), n = Math.max(2, Math.ceil(D / 4)), ds = D / n;
  const v = new Float32Array(n + 1).fill(vmax);
  v[0] = Math.min(vmax, v0); for (let i = 1; i <= n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * ds));
  if (vEnd !== null) { v[n] = Math.min(v[n], vEnd); for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * dec * ds)); }
  const t = new Float32Array(n + 1); for (let i = 1; i <= n; i++) t[i] = t[i - 1] + ds / Math.max(0.4, (v[i] + v[i - 1]) / 2);
  return {
    s0, s1, dir, dur: t[n], kind: 'run',
    at(time) { let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= time) lo = m; else hi = m; } const u = clamp((time - t[lo]) / (t[hi] - t[lo] || 1), 0, 1); return { s: s0 + dir * (lo + u) * ds, v: lerp(v[lo], v[hi], u), a: (v[hi] - v[lo]) / (t[hi] - t[lo] || 1) }; },
    timeAt(s) { const f = clamp(((s - s0) * dir) / ds, 0, n - 1e-3), i = f | 0; return lerp(t[i], t[i + 1], f - i); },
  };
}
const dwell = (s, dir, dur, kind = 'dwell') => ({ s0: s, s1: s, dir, dur, kind, at: () => ({ s, v: 0, a: 0 }) });

export default function buildTrain(S, ctx) {
  const rail = S.rail; if (!rail) return;
  const L = rail.L, grp = S.group('train', 'train');
  const lods = (name, fn, D = [120, 500, 5000]) => D.map((distance, l) => { const g = new Geo(l, 16384, name); fn(g); return { mesh: S.mesh(g, name + l), distance }; });
  const bones = ctx.scene.allocBones(LOCO_BONES);
  const opt = { dynamic: true, shadowDistance: 700, boundsPadding: 1 };
  const bLoco = ctx.scene.add(lods('loco', (g) => locomotive(g, grp)), { ...opt, name: 'grounds.loco', bones });
  const bTender = ctx.scene.add(lods('tender', tender), { ...opt, name: 'grounds.tender' });
  const bCoach = ctx.scene.addInstances(lods('coach', (g) => coach(g, grp)), { ...opt, name: 'grounds.coaches', count: NCOACH - 1 });
  const bLast = ctx.scene.add(lods('coach_last', (g) => coach(g, grp, true)), { ...opt, name: 'grounds.coach_last' });
  S.batches.push(bLoco, bTender, bCoach, bLast);
  if (bCoach.setParams) for (let i = 0; i < NCOACH - 1; i++) bCoach.setParams(i, i + 1, 0, 0, 0);

  // consist: offset of each vehicle centre behind the front buffer
  const cars = []; let off = 0;
  const addCar = (b, i, len, wb, kind) => { cars.push({ b, i, len, wb, kind, off: off + len / 2, M: m4.create(), p: [0, 0, 0], f: [0, 0, 1] }); off += len + GAP; };
  addCar(bLoco, 0, LOCO.len, 3.5, 'loco'); addCar(bTender, 0, TENDER.len, 2.2, 'tender');
  for (let i = 0; i < NCOACH; i++) addCar(i === NCOACH - 1 ? bLast : bCoach, i === NCOACH - 1 ? 0 : i, COACH.len, COACH.bogie, 'coach');
  const total = off;
  for (const c of cars) c.col = ctx.collision.addBox([0, -500, 0], [1.4, 1.8, c.len / 2 - 0.3], { dynamic: true, tag: 'grounds:train', walkable: false });

  // ---- timetable ----
  const stop = rail.stopS ?? rail.stationS, V = 17;
  const inA = rail.start - 10, outB = rail.end + total + 15, inB = rail.end + 10, outA = rail.start - total - 15;
  const stopF = stop + total / 2 - 4, stopR = stop - total / 2 + 4;
  const sched = [];
  const push = (leg, name) => { leg.name = name; leg.t0 = sched.length ? sched[sched.length - 1].t0 + sched[sched.length - 1].dur : 0; sched.push(leg); return leg; };
  const arrive = push(makeLeg(inA, stopF, 1, V, 0, V), 'arriving');
  push(dwell(stopF, 1, 70), 'boarding');
  const depart = push(makeLeg(stopF, outB, 1, 0, null, V), 'departing');
  push(dwell(outB, 1, 25, 'away'), 'away');
  const arrive2 = push(makeLeg(inB, stopR, -1, V, 0, V), 'arriving');
  push(dwell(stopR, -1, 60), 'boarding');
  const depart2 = push(makeLeg(stopR, outA, -1, 0, null, V), 'departing');
  push(dwell(outA, -1, 25, 'away'), 'away');
  const cycle = sched[sched.length - 1].t0 + sched[sched.length - 1].dur;
  const viaS = rail.viaducts[0]?.mid ?? (inA + stop) / 2;

  const st = { t: 0, custom: null, s: 0, v: 0, a: 0, dir: 1, state: 'away', visible: true, odo: 0, puffAcc: 0, idleAcc: 0, whistleT: 40, steamT: 0, hold: false, speedK: 1 };
  const out = { position: [0, 0, 0], velocity: [0, 0, 0], direction: [0, 0, 1], speed: 0, state: 'away', visible: false, length: total, cars: cars.map((c) => ({ kind: c.kind, position: c.p, direction: c.f })) };

  // ---- lights ----
  const head = ctx.lights.add({ position: [0, -500, 0], direction: [0, 0, 1], angle: 24, penumbra: 0.6, color: [1, 0.8, 0.55], intensity: 500, radius: 80, group: grp, volumetric: 1.2 });
  const spill = ctx.lights.add({ position: [0, -500, 0], color: [1, 0.75, 0.5], intensity: 4, radius: 8, group: grp });
  const fire = ctx.lights.add({ position: [0, -500, 0], color: [1, 0.4, 0.1], intensity: 10, radius: 7, flicker: 0.3, nightOnly: true });
  const glow = cars.filter((c) => c.kind === 'coach').flatMap((c) => [-1, 1].map((sd) => ({ c, sd, l: ctx.lights.add({ position: [0, -500, 0], color: [1, 0.6, 0.3], intensity: 6, radius: 9, group: grp, maxDistance: 500 }) })));

  const A = [0, 0, 0], B = [0, 0, 0], tmpM = m4.create();
  const toW = (c, p, o = [0, 0, 0]) => { const m = c.M; o[0] = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]; o[1] = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]; o[2] = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]; return o; };

  function place(s, dir, list = cars) {
    for (const c of list) {
      const sc = s - dir * c.off;
      L.at(sc + dir * c.wb, 0, 0, A); L.at(sc - dir * c.wb, 0, 0, B);
      let fx = A[0] - B[0], fy = A[1] - B[1], fz = A[2] - B[2]; const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
      let xx = fz, xz = -fx; const lx = Math.hypot(xx, xz); xx /= lx; xz /= lx; // X = up x F
      const yx = fy * xz, yy = fz * xx - fx * xz, yz = -fy * xx; // Y = F x X
      const m = c.M; m[0] = xx; m[1] = 0; m[2] = xz; m[4] = yx; m[5] = yy; m[6] = yz; m[8] = fx; m[9] = fy; m[10] = fz;
      m[12] = c.p[0] = (A[0] + B[0]) / 2; m[13] = c.p[1] = (A[1] + B[1]) / 2; m[14] = c.p[2] = (A[2] + B[2]) / 2;
      c.f[0] = fx; c.f[1] = fy; c.f[2] = fz;
    }
  }

  const rotX = (a, py, pz, ty = 0, tz = 0) => { const c = Math.cos(a), s = Math.sin(a); m4.identity(tmpM); tmpM[5] = c; tmpM[6] = s; tmpM[9] = -s; tmpM[10] = c; tmpM[13] = py - (c * py - s * pz) + ty; tmpM[14] = pz - (s * py + c * pz) + tz; return tmpM; };
  function gear() {
    const a = (st.odo / LOCO.R) % TAU, cr = LOCO.R * 0.36;
    LOCO.drivers.forEach((z, i) => bones.set(1 + i, rotX(a, LOCO.R, z)));
    for (const k of [0, 1]) {
      const a0 = k ? Math.PI / 2 : 0, a1 = a + a0;
      const y0 = Math.cos(a0) * cr, z0 = Math.sin(a0) * cr, y1 = Math.cos(a1) * cr, z1 = Math.sin(a1) * cr;
      bones.set(6 + k, rotX(0, 0, 0, y1 - y0, z1 - z0));
      const c0 = crossZ(a0), c1 = crossZ(a1), pz = LOCO.drivers[1];
      const th0 = Math.atan2(-y0, c0 - (pz + z0)), th1 = Math.atan2(-y1, c1 - (pz + z1));
      bones.set(8 + k, rotX(-(th1 - th0), LOCO.R + y0, pz + z0, y1 - y0, z1 - z0));
      bones.set(10 + k, rotX(0, 0, 0, 0, c1 - c0));
    }
  }

  // ---- steam ----
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ghost = { ...cars[0], M: m4.create(), p: [0, 0, 0], f: [0, 0, 1] }, P = [0, 0, 0];
  function emit(fx, c, v, a, dt, dir) {
    const work = clamp(0.5 + a * 2.0 + c.f[1] * 8, 0.3, 1.3), moving = v > 0.3;
    const vx = c.f[0] * v, vy = c.f[1] * v, vz = c.f[2] * v;
    if (moving) {
      // four beats per revolution, capped; spacing-based at speed so the plume stays continuous
      st.puffAcc += dt * Math.min(26, Math.max(5, (v / (TAU * LOCO.R)) * 4 + v * 1.0));
      st.beat = (st.beat || 0) + dt * (v / (TAU * LOCO.R)) * 4;
      while (st.puffAcc >= 1) {
        st.puffAcc -= 1; toW(c, LOCO.chimney, P);
        // coherent billowing rather than per-puff noise
        const ph = st.beat * 0.9 + st.t * 0.3, bill = 0.85 + 0.3 * Math.sin(ph * 1.3) + 0.2 * Math.sin(ph * 0.37 + 1) + rnd(-0.15, 0.15), back = Math.random() * dt;
        const up = (5.5 + work * 5) * bill * (1 - Math.min(0.3, v / 70));
        const keep = 0.35, sp = 0.5 + v * 0.04;
        fx.puff(P[0] - vx * back + rnd(-0.15, 0.15), P[1] + 0.2 - vy * back, P[2] - vz * back + rnd(-0.15, 0.15), vx * keep + rnd(-sp, sp), vy * 0.5 + up, vz * keep + rnd(-sp, sp),
          { life: rnd(5, 9), s0: 0.5, s1: rnd(4.5, 7.5) * (0.8 + work * 0.3) * (0.7 + bill * 0.35), a: 0.36 * (0.7 + work * 0.4) * (0.6 + 0.5 * bill), shade: lerp(0.9, 0.42, clamp(work - 0.35 + 0.3 * Math.sin(ph * 0.21), 0, 1)), drag: 1.8, buoy: 1.0, wind: 0.8 });
      }
    } else {
      st.idleAcc += dt * 5;
      while (st.idleAcc >= 1) {
        st.idleAcc -= 1; toW(c, LOCO.chimney, P);
        fx.puff(P[0], P[1], P[2], rnd(-0.3, 0.3), rnd(2, 3.2), rnd(-0.3, 0.3), { life: rnd(5, 8), s0: 0.4, s1: rnd(3, 5), a: 0.3, shade: rnd(0.5, 0.75), drag: 1.0, buoy: 1.0, wind: 0.9 });
      }
    }
    // cylinder cocks when starting away, drifting leakage when standing
    const leak = v < 5 ? (moving ? 9 : 2.5) : 0;
    st.steamT += dt * leak;
    while (st.steamT >= 1) {
      st.steamT -= 1; const sd = Math.random() < 0.5 ? -1 : 1; toW(c, [sd * LOCO.cyl[0], LOCO.cyl[1], LOCO.cyl[2] + rnd(-0.5, 0.5)], P);
      const k = moving ? rnd(3, 6) : rnd(1, 2.5);
      fx.puff(P[0], P[1], P[2], c.M[0] * sd * k + vx * 0.6, rnd(0, 0.6), c.M[2] * sd * k + vz * 0.6, { life: rnd(2, 3.5), s0: 0.3, s1: rnd(1.8, 3), a: 0.4, shade: 1.0, drag: 1.8, buoy: 0.6, wind: 0.7 });
    }
  }
  const inTunnel = (s) => s < rail.start - 2 || s > rail.end + 2;

  function sample() {
    if (st.custom) {
      const C = st.custom; let t = C.t;
      for (const leg of C.legs) { if (t < leg.dur) return { ...leg.at(t), dir: leg.dir, state: leg.name, kind: leg.kind, leg, lt: t }; t -= leg.dur; }
      st.custom = null; st.t = C.resume;
    }
    const t = ((st.t % cycle) + cycle) % cycle;
    let leg = sched[sched.length - 1]; for (const l of sched) if (t < l.t0 + l.dur) { leg = l; break; }
    return { ...leg.at(t - leg.t0), dir: leg.dir, state: leg.name, kind: leg.kind, leg, lt: t - leg.t0 };
  }

  function whistle(vol = 1) {
    const p = toW(cars[0], LOCO.whistle);
    ctx.events.emit('audio:play', { name: 'train_whistle', position: p, volume: vol });
    if (S.fx) for (let i = 0; i < 10; i++) S.fx.puff(p[0], p[1] + i * 0.15, p[2], out.velocity[0] * 0.7 + rnd(-0.4, 0.4), rnd(5, 9), out.velocity[2] * 0.7 + rnd(-0.4, 0.4), { life: rnd(1, 1.8), s0: 0.15, s1: rnd(0.8, 1.4), a: 0.5, shade: 1, drag: 2.5, buoy: 1 });
  }

  let lastLeg = null, lastS = 0;
  function apply(q, dt) {
    st.s = q.s; st.v = q.v; st.a = q.a; st.dir = q.dir; st.state = q.state;
    const vis = q.kind !== 'away';
    if (vis !== st.visible) { st.visible = vis; for (const b of [bLoco, bTender, bCoach, bLast]) b.visible = vis; for (const c of cars) c.col.enabled = vis; for (const l of [head, spill, fire, ...glow.map((g) => g.l)]) l.enabled = vis; }
    place(q.s, q.dir);
    const c0 = cars[0];
    out.position[0] = c0.p[0]; out.position[1] = c0.p[1]; out.position[2] = c0.p[2];
    for (let i = 0; i < 3; i++) { out.direction[i] = c0.f[i]; out.velocity[i] = c0.f[i] * q.v * st.speedK; }
    out.speed = q.v * st.speedK; out.state = q.state; out.visible = vis; out.s = q.s; out.heading = q.dir;
    if (!vis) return;
    const cam = ctx.camera.position, d = Math.hypot(cam[0] - c0.p[0], cam[1] - c0.p[1], cam[2] - c0.p[2]);
    if (dt > 0 && q.v === 0 && lastLeg === q.leg) return d;
    for (const c of cars) { c.b.setMatrix(c.i, c.M); c.col.enabled = d < 400; if (d < 400) ctx.collision.move(c.col, [c.p[0], c.p[1] + 2.1, c.p[2]], Math.atan2(c.f[0], c.f[2])); }
    if (d < 300 || dt === 0) gear();
    toW(c0, LOCO.lamp, head.position); head.direction = norm([c0.f[0], c0.f[1] - 0.06, c0.f[2]]);
    toW(c0, [0, 2.5, 11], spill.position); toW(c0, LOCO.cab, fire.position);
    for (const g of glow) toW(g.c, [g.sd * 3.2, 2.4, 0], g.l.position);
    return d;
  }

  function prewarm() {
    const fx = S.fx; if (!fx) return;
    fx.clear(); st.puffAcc = st.idleAcc = st.steamT = 0;
    const q = sample(); if (q.kind === 'away') { fx.uploadSteam(); return; }
    const T = 8, h = 0.1;
    for (let t = T; t > 0; t -= h) {
      const lt = q.lt - t; let r = q.leg.at(Math.max(0, lt));
      if (lt < 0 && r.v > 1) r = { s: r.s + q.dir * r.v * lt, v: r.v, a: 0 };
      if (!inTunnel(r.s)) { place(r.s, q.dir, [ghost]); emit(fx, ghost, r.v, r.a, h, q.dir); }
      fx.stepSteam(h);
    }
    fx.uploadSteam();
  }

  // Where in the cycle to be for a given hour: services are timed so the express is usually in view.
  function phaseFor(hour) {
    const hh = hour - 1.5, slot = Math.floor(hh / 2), f = hh / 2 - slot; // one service every two hours
    const east = ((slot % 2) + 2) % 2 === 1;
    const arr = east ? arrive : arrive2, dw = sched[sched.indexOf(arr) + 1];
    const lead = east ? arr.dur - arr.timeAt(viaS - 30) : Math.min(arr.dur, 75);
    const span = lead + dw.dur + 90, t = f * span;
    return arr.t0 + arr.dur - lead + t;
  }

  function settle() {
    if (st.custom && st.hold) { /* keep a called train */ } else { st.custom = null; st.t = phaseFor(ctx.world.hour); }
    const q = sample(); st.odo = q.s * q.dir; lastLeg = null; apply(q, 0); lastLeg = q.leg; lastS = q.s; prewarm(); warm();
  }
  function warm() { if (!S.fx) return; const n = ctx.world.night || 0; if (st.visible && n > 0.05) S.fx.warm(toW(cars[0], [0, 4.5, -3]), 10, [1.0 * n, 0.5 * n, 0.2 * n]); else S.fx.warm([0, 0, 0], 0, [0, 0, 0]); }

  let warmT = 0;
  S.updaters.push((dt) => {
    const h = dt * st.speedK;
    if (st.custom) { if (!st.custom.frozen) st.custom.t += h; } else st.t += h;
    const q = sample();
    st.odo += q.v * h;
    const d = apply(q, dt) ?? 1e9;
    if (q.leg !== lastLeg) { if (lastLeg && lastLeg.kind === 'dwell' && q.kind === 'run') whistle(); lastLeg = q.leg; lastS = q.s; }
    if (q.kind === 'run') {
      const crossed = (s) => (lastS - s) * (q.s - s) <= 0 && lastS !== q.s;
      for (const v of rail.viaducts) if (crossed(q.dir > 0 ? v.a - 60 : v.b + 60)) whistle();
      if (crossed(q.dir > 0 ? rail.start + 20 : rail.end - 20) || crossed(stop - q.dir * 350)) whistle();
      for (const c of rail.crossings) if (crossed(c.s - q.dir * 200)) whistle(0.8);
      st.whistleT -= dt; if (st.whistleT < 0) { st.whistleT = rnd(70, 140); if (!inTunnel(q.s)) whistle(0.8); }
    }
    lastS = q.s;
    if (S.fx) {
      if (q.kind !== 'away' && d < 3500 && !inTunnel(q.s - q.dir * 3)) emit(S.fx, cars[0], q.v * st.speedK, q.a, dt, q.dir);
      S.fx.stepSteam(dt); S.fx.uploadSteam();
      warmT -= dt; if (warmT < 0) { warmT = 0.1; warm(); }
    }
  });
  S.settlers.push(settle);

  /**
   * Bring the express through. opts: { at:'viaduct'|'station'|[x,y,z]|number(s), near:[x,y,z], lead (m before target), eta (s before target),
   * direction: 1|-1, speed, stop:boolean, hold:boolean (survive time jumps), freeze:boolean }
   */
  function callTrain(o = {}) {
    if (o == null) o = {};
    if (typeof o === 'string' || Array.isArray(o) || typeof o === 'number') o = { at: o };
    let target;
    let at = o.at ?? o.near ?? o.position;
    if (typeof at === 'number') target = at;
    else if (Array.isArray(at)) target = L.nearest(at[0], at[2]).s;
    else if (at === 'station' || at === 'hogsmeade_station' || at === 'station_platform') { at = 'station'; target = stop; }
    else if (at === 'viaduct' || at === 'glen_viaduct') target = viaS;
    else { const c = ctx.camera.position, n = L.nearest(c[0], c[2]); target = n.d < 600 ? n.s : viaS; if (n.d < 600 && Math.abs(n.s - stop) < 200) { at = 'station'; target = stop; } }
    target = clamp(target, rail.start + 50, rail.end - 50);
    const dir = o.direction ? Math.sign(o.direction) || 1 : o.reverse ? -1 : 1;
    const v = clamp(o.speed || V, 3, 40);
    const lead = o.lead ?? (o.eta !== undefined ? o.eta * v : at === 'station' && o.stop !== false ? 220 : 160);
    const s0 = clamp(target - dir * lead, dir > 0 ? inA : outA + total, dir > 0 ? outB - total : inB);
    const end = dir > 0 ? outB : outA, legs = [];
    const sp = dir > 0 ? stopF : stopR;
    const wantStop = o.stop ?? (at === 'station');
    if (wantStop && (sp - s0) * dir > -1) {
      if (Math.abs(sp - s0) > 5 && lead > 5) { const l = makeLeg(s0, sp, dir, v, 0, v); l.name = 'arriving'; legs.push(l); }
      const w = dwell(sp, dir, o.dwell ?? 40); w.name = 'boarding'; legs.push(w);
      const l2 = makeLeg(sp, end, dir, 0, null, v); l2.name = 'departing'; legs.push(l2);
    } else { const l = makeLeg(s0, end, dir, v, null, v, 1, 1); l.name = 'passing'; legs.push(l); }
    st.custom = { legs, t: 0, resume: (dir > 0 ? depart : depart2).t0 + (dir > 0 ? depart : depart2).dur + 1, frozen: !!o.freeze };
    st.hold = o.hold ?? !!ctx.isCapture;
    const q = sample(); st.odo = q.s * dir; lastLeg = null; apply(q, 0); lastLeg = q.leg; lastS = q.s; prewarm(); warm();
    if (o.whistle !== false) whistle();
    const eta = legs[0].timeAt ? legs[0].timeAt(target) : 0;
    return { ...getTrain(), eta, target: L.at(target), release: () => { st.custom = null; st.hold = false; settle(); } };
  }
  const getTrain = () => out;
  S.api.getTrain = getTrain; S.api.callTrain = callTrain;
  S.api.releaseTrain = () => { st.custom = null; st.hold = false; settle(); };
  S.api.trainSchedule = () => ({ cycle, legs: sched.map((l) => ({ name: l.name, start: l.t0, duration: l.dur, direction: l.dir })) });
  S.api.railPoint = (s, o = 0, h = 0) => L.at(s, o, h);
  S.api.railInfo = { length: L.length, station: stop, viaduct: viaS, start: rail.start, end: rail.end };
  ctx.events.on('train:call', (e) => callTrain(e || {}));
  ctx.control('trainSpeed', { type: 'range', label: 'Train time scale', min: 0, max: 4, step: 0.1, get: () => st.speedK, set: (v) => { st.speedK = v; } });
  ctx.control('trainWhistle', { type: 'button', label: 'Sound the whistle', action: () => whistle() });
}
