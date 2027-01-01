// Giant squid behaviour: lurks in the deep, rarely rises, answers `squid:appear`.
import { buildSquid, armRadius, SQ, bodyR, SQUID_SURFACE, SQUID_SHADE } from './squidModel.js';
import { createShadowPass } from './squidShadow.js';
import { glassView } from './glass.js';
import { Chain, poseChain } from '../core/chain.js';
import { Pose, qEuler, qMul, qAxis, qRot } from '../core/rig.js';
import { LS } from '../core/shader.js';
import { toV } from '../birds/owls.js';
import { clamp, sat, lerp, smooth, damp, wrapAngle, add, sub, mul, mad, norm, mix3, rng, TAU, PI } from '../core/util.js';

const DEPTH = { shadow: -5.2, surface: -2.4, tentacle: -6, window: -13, deep: -46, glimpse: -9, swell: -12 };
const ALIAS = { arm: 'tentacle', tentacles: 'tentacle', slytherin: 'window', pass: 'window',
  passing: 'glimpse', passing_arm: 'glimpse', 'passing-arm': 'glimpse', passarm: 'glimpse', skim: 'glimpse', arm_hint: 'glimpse',
  hint: 'swell', ripple: 'swell', wake: 'swell', swell_only: 'swell', 'swell-only': 'swell' };
const SUBMERGED = { shadow: 1, glimpse: 1, swell: 1 };
// in shadow the mantle dips forward, so only its shoulder rides near the surface
const TILT = { shadow: -0.16, glimpse: -0.06 };
// Requested appearances show more of the outline than spontaneous ones: a level mantle and a few separate trailing arms.
const STAGED = { tilt: -0.03, arms: 4, fan: 0.6, lift: 3.0, wave: 0.26, clear: 1.2, fall: 7, soft: 0.8, blur: 0.8, mesh: 1.2, vol: 0.55, pad: 0.4,
  veil: 0.35, deep: 0.65, wob: 0.45, murk: 0.6, reach: 23, fade: 0.75, slab: 8, dark: 0.78, frame: 0.7, shift: 2, slant: 0.25, form: 0.2 };

export async function create(sys, turn) {
  const { ctx, R, air } = sys, P = ctx.plan, W = ctx.world;
  const level = P.waterLevel || 0;
  const [shader, shadow, pre] = await Promise.all([R.makeShader('creatures_squid', { surface: SQUID_SURFACE, shade: SQUID_SHADE, alpha: null }), createShadowPass(ctx), sys.prewarm.take('squid')]);
  await turn?.();
  let M;
  if (pre) { M = { rig: pre.rig, skel: pre.skel, geo: pre.geos[0] }; for (const A of M.rig.arms) A.rad = armRadius(A.tent); } else M = buildSquid();
  const rig = M.rig;
  const mat = ctx.materials.register('creatures_squid', { color: [1, 1, 1], roughness: 0.3, snow: 0, wet: 0, shader, doubleSided: true });
  const herd = R.herd('squid', [{ geo: M.geo, distance: 1500 }], { capacity: 1, bones: M.skel.count, mats: [mat, mat, mat], bounds: [0, 0, -4, 40], shadowDistance: 0, castShadow: false });
  const look = R.allocLook({ d1: [0.35, 1, 1, 0] });
  const pose = new Pose(M.skel);
  const rnd = rng('squid-life');

  const zone = (id, d) => P.lake.zones.find((z) => z.id === id)?.center || d;
  const lair = zone('squid_lair', [60, 520]), shallows = zone('shallows_west', [-430, 150]);
  const win = P.window('w_slytherin_3')?.pos || [39, -13, 78];
  const bed = (x, z) => air.rawGround(x, z);
  const depthAt = (x, z) => level - bed(x, z);

  const arms = rig.arms.map((A) => ({ A, ch: new Chain(A.n + 1, A.L / A.n), pts: Array.from({ length: A.n + 1 }, () => [0, 0, 0]), raise: 0, raiseT: 0, ph: rnd() * TAU, rate: rnd.range(0.7, 1.3), curl: rnd.range(0.5, 1.5), wet: false, splashT: 0 }));
  // slot of each arm in the flat fan shown from above: -1..1 across the body
  { const sorted = arms.filter((a) => !a.A.tent).sort((p, q) => (p.A.out[0] + p.A.out[1] * 0.3 * Math.sign(p.A.out[0])) - (q.A.out[0] + q.A.out[1] * 0.3 * Math.sign(q.A.out[0])));
    sorted.forEach((a, i) => { a.fan = (i / (sorted.length - 1)) * 2 - 1; });
    for (const a of arms) if (a.A.tent) a.fan = Math.sign(a.A.out[0]) * 0.42; }

  const S = {
    x: lair[0], y: -46, z: lair[1], yaw: 0.6, pitch: 0, roll: 0, speed: 1.2, vx: 0, vy: 0, vz: 0, turn: 0,
    mode: 'hidden', t: 0, dur: 0, goal: null, ty: -46, tspeed: 1.2, spread: 0.3, pulse: 0, time: 0,
    next: 240 + rnd() * 300, nextWin: 60 + rnd() * 90, vis: 0, wake: null, distT: 0, auto: true, staged: false, q: [0, 0, 0, 1], freq: 1, hold: null, glow: 0,
  };
  const state = { mode: 'hidden', position: [S.x, S.y, S.z], velocity: [0, 0, 0], forward: [0, 0, 1], visible: false, length: SQ.length, phase: 'lurking' };

  const toW = (p) => { const r = qRot(S.q, p); return [S.x + r[0], S.y + r[1], S.z + r[2]]; };
  const updQ = () => { S.q = qEuler(S.yaw, -S.pitch, S.roll); };

  const K = (k) => S.tune?.[k] ?? STAGED[k];
  const tiltOf = (mode) => (TILT[mode] ? (S.tune?.tilt ?? (S.legible && mode === 'shadow' ? STAGED.tilt : TILT[mode])) : 0);

  // ------------------------------------------------------------------ arms
  /** Staged trailing arm: its own lane in the fan, with the lane nearest the viewer riding lowest. */
  function laneDir(a, u, y, t) {
    const L = a.lane, bx = -Math.sin(S.yaw), bz = -Math.cos(S.yaw), lx = -bz, lz = bx;
    const ang = L.side * K('fan') * L.wide * (0.8 + 0.35 * S.spread) * (1.5 - 1.2 * u)
      + Math.sin(t * 0.55 - u * 4.5 + L.ph) * K('wave') * (0.4 + 1.1 * u) + Math.sign(L.side) * smooth(0.6, 1, u) * 0.45 * L.curl;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // less room above the body than below it
    const up = L.up > 0 ? L.up * Math.min(K('lift') * 0.8, Math.max(0, level - 2.6 - S.y)) : L.up * K('lift') * 1.2;
    let wantY = S.y + up * smooth(0.0, 0.4, u) + Math.sin(t * 0.5 - u * 4 + L.ph) * 0.5 * u - smooth(0.7, 1, u) * L.sink;
    if (L.hint) wantY = lerp(wantY, level - 1.5, smooth(0.1, 0.4, u) * (1 - smooth(0.7, 1, u)));
    wantY = Math.min(wantY, level - 1.4);
    return [bx * ca + lx * sa, clamp((wantY - y) * 0.4, -0.8, 0.8), bz * ca + lz * sa];
  }
  function armTargets(a) {
    const A = a.A, T = a.ch.tgt, n = A.n, seg = a.ch.seg, t = S.time * a.rate + a.ph;
    const root = toW(A.root);
    const back = qRot(S.q, [0, 0, -1]), out = qRot(S.q, A.out), up = qRot(S.q, [0, 1, 0]), side = qRot(S.q, [-A.out[1], A.out[0], 0]);
    const flat = SUBMERGED[S.mode] ? 1 : 0, lat = qRot(S.q, [1, 0, 0]);
    let sp = S.spread * (A.tent ? 0.7 : 1) * (0.8 + 0.3 * Math.sin(t * 0.21));
    let d = norm(mad(back, out, 0.25 + sp * 0.9));
    let x = root[0], y = root[1], z = root[2];
    T[0] = x; T[1] = y; T[2] = z;
    const rz = a.raise;
    // raised arm: climb to the surface, then arch over and curl
    let lift = null;
    if (rz > 0.001) {
      const hx = out[0] - back[0] * -0.6, hz = out[2] + back[2] * 0.6, hl = Math.hypot(hx, hz) || 1;
      lift = [hx / hl + Math.sin(t * 0.3) * 0.3, hz / hl + Math.cos(t * 0.23) * 0.3];
    }
    const need = Math.max(2, level - root[1]);
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const w1 = Math.sin(t * 0.9 - u * 5.0) * (0.05 + 0.16 * u) * (0.6 + S.spread);
      const w2 = Math.sin(t * 0.63 + 1.7 - u * 3.7) * (0.04 + 0.13 * u);
      const curl = (0.02 + 0.16 * u * u) * a.curl * (0.5 + 0.5 * Math.sin(t * 0.17 + a.ph)) * (0.4 + S.spread);
      let nd = [d[0] + out[0] * (w1 + curl) + side[0] * w2, d[1] + out[1] * (w1 + curl) * (flat ? 0.3 : 1) + side[1] * w2 * (flat ? 0.3 : 1), d[2] + out[2] * (w1 + curl) + side[2] * w2];
      nd = mad(nd, back, 0.12 * (1 - S.spread * 0.7));
      if (flat && a.lane) nd = laneDir(a, u, y, t);
      else if (flat && S.legible) nd = [-Math.sin(S.yaw) * 0.5 + Math.cos(S.yaw) * a.fan * 0.15, -1.2, -Math.cos(S.yaw) * 0.5 - Math.sin(S.yaw) * a.fan * 0.15];
      else if (flat) {
        // a loose fan; most arms trail down into the dark and a few ride up near the surface
        const fanA = a.fan * (0.4 + 0.7 * S.spread) * (1.15 - 0.5 * u) + Math.sin(t * 0.7 - u * 4.5) * (0.06 + 0.45 * u) + Math.sign(a.fan) * u * u * 0.6 * a.curl * Math.sin(t * 0.2 + a.ph);
        const ca = Math.cos(fanA), sa = Math.sin(fanA);
        const wantY = a.skim
          ? lerp(root[1], level - a.skim - 0.6 - 0.6 * Math.sin(t * 0.5 + u * 4), smooth(0.02, S.mode === 'glimpse' ? 0.25 : 0.3, u)) - smooth(S.mode === 'glimpse' ? 0.85 : 0.7, 1, u) * 5
          : root[1] - u * (8 + 6 * a.curl);
        nd = [back[0] * ca + lat[0] * sa, clamp((wantY - y) * 0.4, -1.2, 1.4), back[2] * ca + lat[2] * sa];
      }
      nd = norm(nd);
      if (lift) {
        const s = i * seg, rise = need * 1.05;
        let ang; // elevation of this segment
        if (s < rise) ang = 1.4 - 0.15 * (s / rise);
        else { const v = (s - rise) / Math.max(4, A.L - rise); ang = 1.25 + 0.75 * Math.sin(v * 3.6 + 0.4 * Math.sin(t * 0.3)) * (1 - v * 0.3) - 0.5 * v - smooth(0.45, 1, v) * (3.6 + 1.0 * Math.sin(t * 0.27 + 1)); }
        const sw = Math.sin(t * 0.5 - u * 3) * 0.5 * u;
        const hx = lift[0] * Math.cos(sw) - lift[1] * Math.sin(sw), hz = lift[0] * Math.sin(sw) + lift[1] * Math.cos(sw);
        const ld = [hx * Math.cos(ang), Math.sin(ang), hz * Math.cos(ang)];
        nd = norm(mix3(nd, ld, smooth(0, 1, rz)));
      }
      d = nd;
      x += d[0] * seg; y += d[1] * seg; z += d[2] * seg;
      T[i * 3] = x; T[i * 3 + 1] = y; T[i * 3 + 2] = z;
    }
  }
  function simArms(dt) {
    const floor = bed(S.x, S.z) + 0.8;
    for (const a of arms) {
      a.raise = damp(a.raise, a.raiseT, a.raiseT > a.raise ? 0.45 : 0.35, dt);
      armTargets(a);
      const r = a.raise;
      if (a.lane && SUBMERGED[S.mode] && r < 0.05) a.ch.step(dt, { drag: 2.2, k0: 6, k1: 2.6, follow: 0.9, bend: 0.35, g: 0.3 });
      else a.ch.step(dt, { drag: 2.2, k0: 5, k1: lerp(SUBMERGED[S.mode] ? 1.4 : 0.7, 2.2, r), follow: 0.75, bend: 0.35, g: 0.3 });
      const Pp = a.ch.p, ceil = level - 0.6;
      for (let i = 1; i <= a.A.n; i++) {
        const k = i * 3 + 1;
        if (r < 0.05 && Pp[k] > ceil) Pp[k] += (ceil - Pp[k]) * 0.2;
        if (Pp[k] < floor) Pp[k] = floor;
      }
    }
  }
  function snapArms() { updQ(); for (const a of arms) { a.raise = a.raiseT; armTargets(a); a.ch.snap(); } }

  // ------------------------------------------------------------------ water
  const water = () => ctx.services.get('water');
  const disturb = (x, z, radius, strength, splash, foam) => {
    const w = water(); if (!w) return;
    const o = { position: [x, level, z], radius, strength }; if (foam !== undefined) o.foam = foam;
    try { if (splash && w.splash) w.splash(o); else { w.disturb?.(o); if (splash) spray(x, z, radius, strength); } } catch {}
  };
  function spray(x, z, r, s) {
    if (sys.camDist(x, level, z) > 250) return;
    ctx.particles.emit({ position: [x, level + 0.1, z], count: Math.floor(30 + 40 * s), radius: r * 0.4, velocity: [0, 3 + 2 * s, 0], speed: 1.5, life: 1.1, size: 0.05, sizeEnd: 0.02, color: [0.8, 0.85, 0.9], alpha: 0.7, additive: false, shape: 'streak', gravity: 9.8 });
  }
  function setWake(on) {
    if (on && !S.wake) {
      const sub = SUBMERGED[S.mode], k = S.swellK ?? 1;
      try {
        S.wake = water()?.addWake?.({ id: 'creatures.squid', follow: () => state.position, size: 12, strength: (S.mode === 'surface' ? 1 : sub ? (S.mode === 'glimpse' ? 0.2 : 0.45) : 0.45) * k, foam: sub ? 0 : 0.8 }) || {};
        // the silhouette is ours; keep the water from drawing a second one
        if (S.wake.swell) { S.wake.swell.shadow = false; if (sub) S.wake.swell.target = (S.mode === 'glimpse' ? 0.15 : 0.4) * k; }
      } catch { S.wake = {}; }
    } else if (!on && S.wake) { try { S.wake.remove?.(); } catch {} S.wake = null; }
  }

  // ------------------------------------------------------------------ control
  function findWater(x, z, need = 14) {
    if (depthAt(x, z) >= need) return [x, z];
    for (let r = 10; r < 600; r += 15) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (depthAt(px, pz) >= need) return [px, pz];
    }
    return lair.slice();
  }
  function emit(type, e) { S.emitting = true; try { ctx.events.emit(type, { ...e, source: 'creatures' }); } finally { S.emitting = false; } }

  function headingOf(o) {
    for (const h of [o.dir, o.direction, o.forward, o.heading, o.yaw]) {
      if (h === undefined || h === null) continue;
      if (typeof h === 'number') { if (isFinite(h)) return h; continue; }
      const d = toV(h); if (d && Math.hypot(d[0], d[2]) > 1e-4) return Math.atan2(d[0], d[2]);
    }
    return null;
  }
  /** Where to put the squid when the caller gave no position. Evaluated once, inside appear(). */
  function autoPlace(mode, staged) {
    const cam = ctx.camera, cp = cam.position, cf = cam.forward, camH = Math.max(0.2, cp[1] - level);
    const fl = Math.hypot(cf[0], cf[2]) || 1, fx = cf[0] / fl, fz = cf[2] / fl;
    if (!SUBMERGED[mode]) { const d = clamp(camH * 3, 45, 160); return findWater(cp[0] + fx * d, cp[2] + fz * d, 12); }
    // aim for the lower part of the frame, measured along the view ray to the depth of the body
    const half = ((cam.fov || 55) * PI) / 360, pitch = Math.asin(clamp(cf[1], -1, 1));
    const bottom = Math.max(0.08, half - pitch);
    const T = S.tune || {};
    const dep = clamp(Math.max(-pitch, bottom * (T.dep ?? 0.4)), 0.05, 1.45);
    const below = mode === 'shadow' ? 3 : mode === 'glimpse' ? 1.8 : 0;
    let d = clamp((camH + below) / Math.tan(dep), mode === 'glimpse' ? 20 : 10, 260);
    if (mode === 'swell') d = clamp(d * 1.8, 12, 200);
    else if (staged && mode === 'shadow' && T.dep === undefined) {
      // back off until most of the outline fits the frame, without losing it toward the horizon
      const fit = 22 / (Math.tan(half) * (cam.aspect || 1.78) * K('frame'));
      const far = (camH + 5) / Math.tan(Math.max(0.04, -pitch + half * 0.05, bottom * 0.45));
      d = clamp(Math.max(d, Math.min(fit, far)), 10, 260);
    }
    for (let k = 0; k < 300; k += 8) { const x = cp[0] + fx * (d + k), z = cp[2] + fz * (d + k); if (depthAt(x, z) > 12) return [x, z]; }
    return findWater(cp[0] + fx * d, cp[2] + fz * d, 12);
  }

  function appear(o = {}, fromEvent = false) {
    if (typeof o === 'string') o = { mode: o };
    let mode = String(o.mode || 'shadow').toLowerCase();
    mode = ALIAS[mode] || ALIAS[mode.replace(/[\s-]+/g, '_')] || mode;
    if (!(mode in DEPTH) || mode === 'deep') mode = 'shadow';
    if (mode === 'window') return startWindow(o);
    const cam = ctx.camera; cam.update?.(cam.aspect); const cp = cam.position;
    const p = toV(o.position ?? o.pos);
    const given = !!p && !o.natural;
    S.legible = mode === 'shadow' && !o.natural;
    const [x, z] = given ? [p[0], p[2]] : p ? findWater(p[0], p[2], 12) : autoPlace(mode, S.legible);
    let yaw = headingOf(o);
    const fixed = yaw !== null;
    if (!fixed) {
      const vx = x - cp[0], vz = z - cp[2], vl = Math.hypot(vx, vz) || 1; let s = o.side ?? (rnd() < 0.5 ? 1 : -1);
      const room = (q) => Math.min(depthAt(x - (vz / vl) * q * 40, z + (vx / vl) * q * 40), depthAt(x - (vz / vl) * q * 80, z + (vx / vl) * q * 80));
      if (o.side === undefined && room(s) < 13 && room(-s) > room(s)) s = -s;
      // cross the line of sight on a slant
      yaw = Math.atan2(-vz * s, vx * s) - (SUBMERGED[mode] ? (S.tune?.slant ?? (S.legible ? STAGED.slant : 0.4)) : 0.2) * s;
    }
    S.yaw = wrapAngle(yaw);
    const hasDepth = typeof o.depth === 'number' && isFinite(o.depth);
    S.pinY = hasDepth || (!!o.exact && given && p[1] < level);
    let ty = level + DEPTH[mode];
    if (hasDepth) ty = level - Math.abs(o.depth);
    else if (S.pinY) ty = p[1];
    else ty = Math.min(level - 2, Math.max(ty, bed(x, z) + 5));
    S.mode = mode; S.t = 0; S.dur = o.duration ?? ({ shadow: 40, surface: 50, glimpse: 24, swell: 30 }[mode] || 28); S.staged = !o.natural;
    S.ty = S.heldY = ty; S.tspeed = o.speed ?? ({ shadow: 2.4, surface: 1.4, glimpse: 3, swell: 3.5 }[mode] ?? 0.3); S.speed = S.tspeed;
    S.hold = [x, z]; S.leaving = false; S.pitch = tiltOf(mode); S.roll = 0; S.turn = 0; S.vy = 0;
    S.fixed = fixed || !!o.exact;
    const num = (v) => (v === undefined || v === null ? 1 : isFinite(+v) ? Math.max(0, +v) : 1);
    S.gain = num(o.strength ?? o.intensity); S.swellK = num(o.swell);
    const instant = o.instant || (ctx.isCapture && o.instant !== false);
    // state.position sits 4 m ahead of the body origin; an explicit position is where it starts
    const auto = mode === 'tentacle' ? -8 : (mode === 'glimpse' ? -12 : S.legible ? 4 + K('shift') : 4) + (instant ? 0 : S.tspeed * Math.min(S.dur, 30) * (S.legible ? 0.25 : 0.35));
    // callers that pre-compensate for the earlier run-up forward `arrive`; keep that run-up for them
    const legacy = mode === 'tentacle' ? -8 : instant ? 3 : S.tspeed * Math.min(S.dur, 30) * (mode === 'shadow' ? 0.4 : 0.3);
    const lead = o.lead !== undefined ? 4 + o.lead : o.arrive !== undefined && !instant ? legacy : given ? 4 : auto;
    S.x = x - Math.sin(S.yaw) * lead; S.z = z - Math.cos(S.yaw) * lead;
    S.y = instant ? ty : Math.max(Math.min(ty, bed(S.x, S.z) + 4), ty - (SUBMERGED[mode] ? 5 : 10));
    S.vis = instant ? 1 : 0;
    S.spread = mode === 'shadow' ? 0.6 : mode === 'surface' ? 0.6 : 0.45;
    S.course = S.yaw; S.serial = (S.serial || 0) + 1;
    S.vx = Math.sin(S.yaw) * S.speed; S.vz = Math.cos(S.yaw) * S.speed;
    // which arms ride near the surface
    for (const a of arms) { a.raiseT = 0; a.skim = 0; a.lane = null; }
    const pool = arms.filter((a) => !a.A.tent && a.A.out[1] > -0.5);
    let nSkim = mode === 'shadow' ? (o.arms ?? 3) : mode === 'glimpse' ? (o.arms ?? 1) : 0;
    if (mode === 'shadow' && o.arm) nSkim = Math.max(1, nSkim);
    S.skimArm = null;
    if (S.legible) { layLanes(o.arms ?? K('arms'), !!o.arm, cp); nSkim = 0; }
    for (let i = 0; i < nSkim && pool.length; i++) {
      const a = pool.splice((rnd() * pool.length) | 0, 1)[0];
      a.skim = mode === 'glimpse' || (o.arm && i === 0) ? 0.9 : 1.6 + rnd() * 1.8;
      S.skimArm ||= a;
    }
    S.hint = mode === 'glimpse' || (mode === 'shadow' && !!o.arm);
    if (S.hint && o.arm === 'surface' && S.skimArm) S.skimArm.raiseT = 0.7;
    if (!SUBMERGED[mode]) pickRaised(mode, instant);
    snapArms();
    if (instant) for (let i = 0; i < 20; i++) { S.time += 0.1; simArms(0.1); }
    sync();
    setWake(false); if (mode !== 'tentacle') setWake(true);
    if (!fromEvent) emit('squid:appear', { position: [x, ty, z], mode: SUBMERGED[mode] ? 'shadow' : mode, variant: mode, duration: S.dur });
    if (!SUBMERGED[mode]) disturb(x, z, 8, 1.2, mode === 'surface');
    if (mode !== 'swell') sys.sound('squid', [x, level, z], mode === 'glimpse' ? 0.4 : 0.8, 500);
    return state;
  }
  function layLanes(count, hint, cp) {
    const list = arms.filter((a) => !a.A.tent).sort((p, q) => p.fan - q.fan);
    const n = clamp(Math.round(+count || 0), hint ? 1 : 0, list.length);
    if (!n) return;
    // which flank faces the viewer
    const lx = Math.cos(S.yaw), lz = -Math.sin(S.yaw);
    const near = (cp[0] - S.x) * lx + (cp[2] - S.z) * lz >= 0 ? 1 : -1;
    const used = new Set();
    // from near the surface a wide fan only foreshortens the arms
    const graze = 1 - smooth(0.12, 0.4, (cp[1] - S.ty) / Math.max(5, Math.hypot(cp[0] - S.x, cp[2] - S.z)));
    for (let i = 0; i < n; i++) {
      const side = n === 1 ? -0.4 * near : (i / (n - 1)) * 2 - 1;
      let idx = Math.round(((side + 1) / 2) * (list.length - 1));
      while (used.has(idx)) idx = (idx + 1) % list.length;
      used.add(idx);
      const a = list[idx], minor = n > 4 && i % 2 === 1;
      a.lane = { wide: lerp(1.1, 0.7, graze), side: side + rnd.sym(0.08), up: -side * near * (minor ? 0.6 : 1), ph: i * 1.9 + rnd(), curl: rnd.range(0.1, 1), sink: (minor ? 6 : 1.2) + rnd() * 1.5, hint: false };
      a.skim = 2;
    }
    const chosen = list.filter((a) => a.lane).sort((p, q) => q.lane.up - p.lane.up);
    S.skimArm = chosen[0]; if (hint) chosen[0].lane.hint = true;
  }
  function pickRaised(mode, instant) {
    for (const a of arms) a.raiseT = 0;
    const cand = arms.filter((a) => !a.A.tent && a.A.out[1] > 0);
    const n = mode === 'tentacle' ? 1 : mode === 'surface' ? 2 : 0;
    for (let i = 0; i < n; i++) { const a = cand.splice((rnd() * cand.length) | 0, 1)[0]; if (a) a.raiseT = 1; }
    if (mode === 'tentacle' && rnd() < 0.3 && !instant) { const a = cand[(rnd() * cand.length) | 0]; a.raiseT = 0.8; }
    S.raiseClock = 10 + rnd() * 6;
  }
  function startWindow(o = {}) {
    const s = o.side ?? (rnd() < 0.5 ? 1 : -1);
    S.fixed = false; S.pinY = false; S.hint = false; S.gain = 1; S.legible = false; for (const a of arms) { a.skim = 0; a.lane = null; }
    S.mode = 'window'; S.t = 0; S.dur = o.duration ?? 55; S.leaving = false; S.staged = !o.natural;
    S.yaw = s * PI / 2; S.pitch = 0; S.roll = 0; S.turn = 0;
    const instant = o.instant || (ctx.isCapture && o.instant !== false);
    const cx = ctx.camera.position[0], at = W.interiorRoom && Math.abs(cx - win[0]) < 60 ? cx : win[0];
    // `at` replaces the reference x and `lead` the run-up behind it
    const atX = typeof o.at === 'number' ? o.at : toV(o.at)?.[0], hasAt = isFinite(atX ?? NaN), hasLead = typeof o.lead === 'number' && isFinite(o.lead);
    S.winX = hasAt || hasLead ? (hasAt ? atX : at) : null; S.winSide = s;
    S.x = hasAt || hasLead ? S.winX - s * (hasLead ? o.lead : 0) : at - s * (instant ? -2 : 45); S.z = win[2] + (o.distance ?? 8.5); S.y = S.ty = win[1] - 0.6;
    S.speed = S.tspeed = o.speed ?? 2.4; S.spread = 0.22; S.vis = 1; S.hold = null;
    for (const a of arms) a.raiseT = 0;
    setWake(false); snapArms();
    for (let i = 0; i < 15; i++) { S.time += 0.1; simArms(0.1); }
    sync();
    ctx.events.emit('squid:pass', { position: state.position.slice() });
    return state;
  }
  function hide(o = {}, fromEvent = false) {
    if (S.mode === 'hidden') return false;
    if (!fromEvent) emit('squid:hide', { position: state.position.slice() });
    setWake(false);
    for (const a of arms) a.raiseT = 0;
    if (o === true || o.instant) { toDeep(); return true; }
    S.leaving = true; S.prev = S.mode; S.mode = 'diving'; S.t = 0; S.ty = -40; S.tspeed = 3.5;
    sync();
    return true;
  }
  function toDeep() {
    setWake(false);
    S.fixed = false; S.pinY = false; S.hint = false; S.gain = 1; S.legible = false; for (const a of arms) { a.skim = 0; a.lane = null; }
    S.mode = 'hidden'; S.leaving = false; S.vis = 0; S.staged = false; S.hold = null;
    S.x = lair[0] + rnd.sym(80); S.z = lair[1] + rnd.sym(80); S.y = S.ty = Math.max(bed(S.x, S.z) + 8, -46);
    S.speed = S.tspeed = 1; S.pitch = S.roll = 0; S.goal = null; S.spread = 0.35;
    for (const a of arms) a.raiseT = 0;
    snapArms(); sync();
  }
  function sync() {
    const c = [S.x + Math.sin(S.yaw) * 4, S.y, S.z + Math.cos(S.yaw) * 4];
    state.position[0] = c[0]; state.position[1] = c[1]; state.position[2] = c[2];
    state.velocity[0] = S.vx; state.velocity[1] = S.vy; state.velocity[2] = S.vz;
    state.forward[0] = Math.sin(S.yaw); state.forward[1] = Math.sin(S.pitch); state.forward[2] = Math.cos(S.yaw);
    state.mode = S.mode === 'diving' ? 'hidden' : S.mode;
    state.phase = S.mode === 'hidden' ? 'lurking' : S.mode === 'diving' ? 'diving' : S.y < S.ty - 2 ? 'rising' : 'showing';
    state.visible = S.mode !== 'hidden' && S.mode !== 'diving' && S.mode !== 'window';
  }

  // ------------------------------------------------------------------ simulation
  function schedule(dt) {
    if (!S.auto || S.mode !== 'hidden') return;
    const cp = ctx.camera.position, room = W.interiorRoom;
    if (room && String(room).startsWith('slytherin')) {
      S.nextWin -= dt;
      if (S.nextWin <= 0) { S.nextWin = 150 + rnd() * 200; startWindow({ natural: true }); }
      return;
    }
    S.next -= dt * S.freq;
    if (S.next > 0) return;
    S.next = 300 + rnd() * 420;
    if (room || W.weather.storm > 0.5) return;
    const warm = (W.temperature ?? 10) > 12 && W.daylight > 0.6 && W.weather.rain < 0.1;
    const cf = ctx.camera.forward, fl = Math.hypot(cf[0], cf[2]) || 1;
    let x = cp[0] + (cf[0] / fl) * 90, z = cp[2] + (cf[2] / fl) * 90;
    if (warm && rnd() < 0.5 && Math.hypot(cp[0] - shallows[0], cp[2] - shallows[1]) < 400) { x = shallows[0] + rnd.sym(40); z = shallows[1] + 60 + rnd.sym(30); }
    [x, z] = findWater(x, z, 16);
    if (Math.hypot(x - cp[0], z - cp[2]) > 500) return;
    const r = rnd(), mode = warm ? (r < 0.5 ? 'tentacle' : r < 0.8 ? 'surface' : 'glimpse') : r < 0.5 ? 'shadow' : r < 0.8 ? 'glimpse' : 'swell';
    appear({ position: [x, 0, z], mode, natural: true, instant: false });
  }

  function update(dt) {
    dt = Math.min(dt, 0.25);
    S.time += dt; S.t += dt;
    schedule(dt);
    const cp = ctx.camera.position;
    const camD = Math.hypot(cp[0] - S.x, cp[1] - S.y, cp[2] - S.z);
    let wantYaw = S.yaw;
    if (S.mode === 'hidden') {
      if (!S.goal || Math.hypot(S.goal[0] - S.x, S.goal[1] - S.z) < 30) {
        for (let i = 0; i < 10; i++) { const g = [lair[0] + rnd.sym(300), lair[1] + rnd.sym(220)]; if (depthAt(...g) > 45) { S.goal = g; break; } }
        S.goal ||= lair;
      }
      wantYaw = Math.atan2(S.goal[0] - S.x, S.goal[1] - S.z);
      S.ty = Math.min(-30, bed(S.x, S.z) + 10 + 4 * Math.sin(S.time * 0.05));
    } else if (S.mode === 'diving') {
      if (S.t > 14 || S.y < S.ty + 6) { if (camD > 120 || cp[1] > level + 1 || S.t > 30) toDeep(); }
      if (S.prev === 'window') wantYaw = 0;
    } else {
      if (S.t > S.dur) hide();
      if (S.mode === 'window') { wantYaw = S.yaw; S.ty = win[1] - 0.6 + Math.sin(S.t * 0.3) * 0.5; if ((S.winX == null ? Math.abs(S.x - win[0]) > 80 : (S.x - S.winX) * S.winSide > 80) && S.t > 20) { S.leaving = true; S.prev = 'window'; S.mode = 'diving'; S.t = 0; S.ty = -28; S.tspeed = 3; } }
      else if (S.mode !== 'diving') {
        wantYaw = S.fixed ? S.course : (S.course ?? S.yaw) + Math.sin(S.time * 0.08) * (SUBMERGED[S.mode] ? 0.12 : 0.3);
        const ax = S.x + Math.sin(S.yaw) * 35, az = S.z + Math.cos(S.yaw) * 35;
        if (!S.fixed && depthAt(ax, az) < 12) { if (S.staged && SUBMERGED[S.mode]) { if (S.t > 12 && depthAt(ax, az) < 6) hide(); } else wantYaw = S.course = Math.atan2(lair[0] - S.x, lair[1] - S.z); }
        S.raiseClock -= dt;
        if (S.raiseClock <= 0 && !SUBMERGED[S.mode]) { if (S.mode === 'tentacle' && arms.some((a) => a.raiseT > 0) && S.dur - S.t > 14) { for (const a of arms) a.raiseT = 0; S.raiseClock = 5; } else pickRaised(S.mode); }
        if (S.dur - S.t < 5) for (const a of arms) a.raiseT = 0;
      }
    }
    const err = wrapAngle(wantYaw - S.yaw);
    const held = S.mode !== 'diving' && S.mode !== 'hidden' && S.mode !== 'window';
    S.turn = held && S.fixed ? 0 : damp(S.turn, clamp(err, -0.12, 0.12), 1, dt);
    S.yaw = wrapAngle(S.yaw + S.turn * dt);
    // jet pulses
    S.pulse += dt * (0.5 + S.speed * 0.25);
    const jet = Math.pow(Math.max(0, Math.sin(S.pulse)), 3);
    S.speed = damp(S.speed, S.tspeed * (0.8 + 0.5 * jet), 1.2, dt);
    const ty = held && S.pinY ? S.ty : held && S.staged ? Math.min(Math.max(S.ty, bed(S.x, S.z) + 4.5), Math.max(S.ty, level - 2)) : Math.max(S.ty, bed(S.x, S.z) + 4.5);
    const quick = held && SUBMERGED[S.mode];
    S.vy = damp(S.vy, clamp((ty - S.y) * (quick ? 0.7 : 0.35), -3, 3), quick ? 2.5 : 1.5, dt);
    S.vx = Math.sin(S.yaw) * S.speed; S.vz = Math.cos(S.yaw) * S.speed;
    S.x += S.vx * dt; S.y += S.vy * dt; S.z += S.vz * dt;
    S.pitch = damp(S.pitch, clamp(S.vy * 0.08, -0.3, 0.3) + tiltOf(S.mode), 1, dt);
    S.roll = damp(S.roll, -S.turn * 2 + Math.sin(S.time * 0.2) * 0.06, 1, dt);
    updQ();
    const showing = !!SUBMERGED[S.mode] || S.mode === 'surface' || S.mode === 'tentacle';
    S.vis = damp(S.vis, showing ? 1 : 0, showing ? (SUBMERGED[S.mode] ? 1 : 0.6) : 0.4, dt);
    S.spread = damp(S.spread, S.mode === 'shadow' ? 0.6 + 0.12 * Math.sin(S.time * 0.2) : S.mode === 'diving' ? 0.15 : S.mode === 'surface' ? 0.6 : S.mode === 'window' ? 0.22 : 0.4, 0.5, dt);

    // water interaction
    if (showing && S.y > level - 14) {
      S.distT -= dt;
      if (S.distT <= 0) {
        S.distT = S.mode === 'surface' ? 1.2 : 2.5;
        if (S.mode === 'surface') { const c = toW([rnd.sym(3), 0, rnd.range(0, 16)]); disturb(c[0], c[2], 4, 0.6 + jet * 0.6); }
        else if (S.mode === 'shadow' || S.mode === 'swell') { const c = toW([rnd.sym(3), 0, rnd.range(-4, 14)]); disturb(c[0], c[2], 6, 0.25 * (S.swellK ?? 1), false, 0); }
        else if (S.hint && S.skimArm) { const c = S.skimArm.ch.get(Math.round(S.skimArm.A.n * 0.55)); disturb(c[0], c[2], 2.5, 0.4 * (S.swellK ?? 1), false, 0); }
      }
      for (const a of arms) {
        if (a.raise < 0.1) continue;
        a.splashT -= dt;
        let hit = null; const Pp = a.ch.p;
        for (let i = 1; i <= a.A.n; i++) if (Pp[i * 3 + 1] > level && Pp[i * 3 - 2] <= level) { hit = [Pp[i * 3], Pp[i * 3 + 2]]; break; }
        if (hit && !a.wet) { disturb(hit[0], hit[1], 3, 1.3, true); sys.sound('splash', [hit[0], level, hit[1]], 0.8, 250); a.splashT = 1.5; }
        else if (!hit && a.wet && a.lastHit) disturb(a.lastHit[0], a.lastHit[1], 3.5, 1.2, true);
        else if (hit && a.splashT <= 0) { disturb(hit[0], hit[1], 2, 0.5); a.splashT = 1.6; }
        a.wet = !!hit; if (hit) a.lastHit = hit;
        // drips
        if (hit && camD < 200 && Math.random() < dt * 12) {
          const i = a.A.n - ((Math.random() * 5) | 0), k = i * 3;
          if (Pp[k + 1] > level + 1) ctx.particles.emit({ position: [Pp[k], Pp[k + 1] - 0.3, Pp[k + 2]], count: 3, radius: 0.4, velocity: [0, -1, 0], speed: 0.3, life: 1.2, size: 0.035, sizeEnd: 0.02, color: [0.8, 0.85, 0.9], alpha: 0.6, additive: false, shape: 'streak', gravity: 9.8 });
        }
      }
    }
    sync();
    if (S.mode !== 'hidden' || camD < 220) simArms(Math.min(dt, 0.1)); else S.stale = true;
  }

  // ------------------------------------------------------------------ drawing
  function draw() {
    if (S.stale) { S.stale = false; snapArms(); }
    pose.reset();
    const jet = Math.pow(Math.max(0, Math.sin(S.pulse)), 3);
    rig.spine.forEach((b, i) => pose.rot(b, qEuler(-S.turn * 0.5 + Math.sin(S.time * 0.4 - i) * 0.015, Math.sin(S.time * 0.3 - i * 0.7) * 0.02)));
    const fl = Math.sin(S.time * 1.3) * 0.28;
    pose.rot(rig.fin, qAxis(0, 0, 1, fl)); pose.rot(rig.fin + 1, qAxis(0, 0, 1, -fl));
    pose.evaluate(0, rig.arms[0].bones[0]);
    for (const a of arms) {
      const n = a.A.n;
      for (let i = 0; i <= n; i++) { const p = a.ch.get(i, a.pts[i]); p[0] -= S.x; p[1] -= S.y; p[2] -= S.z; }
      poseChain(pose, a.A.bones, (i) => a.pts[Math.min(n, i)], [0, 0, -1], a.A.inward, qRot(S.q, a.A.inward));
    }
    // body bones live in body space; arms were solved in world-aligned space, so draw with identity rotation
    for (let b = 0; b < rig.arms[0].bones[0]; b++) pose.place(b, qRot(S.q, pose.getP(b)), qMul(S.q, pose.getQ(b)));
    R.setSlot(look, LS.D2, 0, 0, 0, 0.5 - jet);
    const under = ctx.camera.position[1] < level;
    const fill = !under ? 0.3 : R.modern && ctx.services.get('water')?.addSwell ? (W.interiorRoom ? 0.35 : 0.8) : 1.8;
    const glass = under ? glassView(sys) * (S.glassK ?? 1) : 0;
    const i = herd.push([S.x, S.y, S.z], [0, 0, 0, 1], 1, look, S.fillK ?? fill, glass ? 0.8 : (under ? 0.5 : 0.15) + W.night * 0.5, glass ? glass : SUBMERGED[S.mode] && !under ? 1 : 0);
    herd.pose(i, pose);
  }

  function feedShadow() {
    const cam = ctx.camera, cp = cam.position, camH = cp[1] - level;
    const mode = S.mode === 'diving' ? S.prev : S.mode;
    const k = S.vis * (S.gain ?? 1) * (mode === 'tentacle' ? 0.5 : 1);
    shadow.active = k > 0.02 && camH > 0.02 && !W.interiorRoom && Math.hypot(cp[0] - S.x, cp[2] - S.z) < 850;
    if (!shadow.active) return;
    const c = toW([0, 0, -4]), T = S.tune || {}, sub = !!SUBMERGED[mode];
    shadow.begin();
    if (S.legible && mode === 'shadow') { feedStaged(c, k); return; }
    shadow.U.set([0, 1, 1, 1, 20, 0, 9, 1], 32);
    const glimpse = mode === 'glimpse';
    shadow.fall = T.fall ?? (glimpse ? 3 : 5); shadow.soft = T.soft ?? 1;
    // fade relative to the chosen depth when the caller pinned it deeper than usual
    shadow.clear = T.clear ?? ((glimpse ? 2.8 : 3.2) + (S.pinY ? Math.max(0, level - S.ty + DEPTH[mode]) : 0));
    const cap = (p, r0, q, r1) => { const a = toW(p), b = toW(q); shadow.cap(a[0] - c[0], a[2] - c[2], r0, level - a[1], b[0] - c[0], b[2] - c[2], r1, level - b[1]); };
    if (mode !== 'swell') {
      const zs = [-5, -3, -1, 1, 3.5, 8, 13, 17.5, 22];
      for (let i = 0; i < zs.length - 1; i++) cap([0, 0, zs[i]], bodyR(zs[i]), [0, 0, zs[i + 1]], Math.max(0.4, bodyR(zs[i + 1])));
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const u = i / 3; cap([s * 1.2, 0.4, 13.5 + u * 7], 1.3, [s * (7.5 - u * 5), 0.5, 15.5 + u * 5.5], 0.8); }
      for (const a of arms) {
        const Pp = a.ch.p, n = a.A.n, st = 2;
        for (let i = 0; i < n; i += st) {
          const j = Math.min(n, i + st), pad = a.skim ? (glimpse ? 1.0 : 0.7) : 0.3, r0 = a.A.rad(i / n) + pad, r1 = a.A.rad(j / n) + pad;
          shadow.cap(Pp[i * 3] - c[0], Pp[i * 3 + 2] - c[2], r0, level - Pp[i * 3 + 1], Pp[j * 3] - c[0], Pp[j * 3 + 2] - c[2], r1, level - Pp[j * 3 + 1]);
        }
      }
    }
    const depth = Math.max(0.5, level - S.y), night = W.night;
    let hint = [0, 0, 1, 0];
    if (S.hint && S.skimArm) { const h = S.skimArm.ch.get(Math.round(S.skimArm.A.n * 0.55)); hint = [h[0], h[2], 3.5, 1]; }
    const fade = 1 - smooth(14, 28, depth - shadow.clear);
    const amt = mode === 'swell' ? 0 : glimpse ? 0.75 : sub ? 1 : 0.6;
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    shadow.U.set([c[0], c[2], Math.min(1.5, k) * fade, level, S.x + fx * 5, S.z + fz * 5, fx, fz,
      glimpse ? 3 : Math.min(depth, 12), 18, 8, S.time % 1000,
      T.dark ?? lerp(0.78, 0.88, night), T.glow ?? lerp(0.0, 0.11, night), night, T.dist ?? 1,
      S.speed, amt, (S.swellK ?? 1) * (glimpse ? 0.3 : mode === 'swell' ? 1.8 : 1), T.vol ?? (glimpse ? 1.1 : 0.8),
      ...hint,
      shadow.fall, shadow.clear, T.blur ?? (glimpse ? 0.8 : 1.6), T.mesh ?? 1.4,
      lerp(0.35, 0.42, night), lerp(0.5, 0.6, night), lerp(0.45, 0.75, night), T.form ?? 0.3]);
    shadow.commit();
  }

  function feedStaged(c, k) {
    const T = S.tune || {}, night = W.night, depth = Math.max(0.5, level - S.y);
    // visibility follows the chosen depth, so a shallower or deeper call keeps the same reading
    const ref = Math.max(1.5, level - S.heldY);
    shadow.fall = K('fall'); shadow.soft = K('soft'); shadow.clear = T.clear ?? Math.max(0.5, ref + STAGED.clear);
    const cap = (p, r0, q, r1) => { const a = toW(p), b = toW(q); shadow.cap(a[0] - c[0], a[2] - c[2], r0, level - a[1], b[0] - c[0], b[2] - c[2], r1, level - b[1]); };
    const zs = [-5, -3, -1, 1, 3.5, 8, 13, 17.5, 22];
    for (let i = 0; i < zs.length - 1; i++) cap([0, 0, zs[i]], bodyR(zs[i]), [0, 0, zs[i + 1]], Math.max(0.6, bodyR(zs[i + 1])));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const u = i / 3; cap([s * 1.2, 0.4, 13.5 + u * 7], 1.2, [s * (7.5 - u * 5), 0.5, 15.5 + u * 5.5], 0.7); }
    for (const a of arms) {
      if (!a.lane) continue;
      const Pp = a.ch.p, n = a.A.n, pad = K('pad');
      for (let i = 0; i < n; i++) {
        const j = i + 1, r0 = a.A.rad(i / n) + pad * (1 - 0.5 * i / n), r1 = a.A.rad(j / n) + pad * (1 - 0.5 * j / n);
        shadow.cap(Pp[i * 3] - c[0], Pp[i * 3 + 2] - c[2], r0, level - Pp[i * 3 + 1], Pp[j * 3] - c[0], Pp[j * 3 + 2] - c[2], r1, level - Pp[j * 3 + 1]);
      }
    }
    let hint = [0, 0, 1, 0];
    if (S.hint && S.skimArm) { const h = S.skimArm.ch.get(Math.round(S.skimArm.A.n * 0.55)); hint = [h[0], h[2], 3.5, 1]; }
    const fade = 1 - smooth(14, 28, depth - shadow.clear);
    // extra strength asked for by a caller is eased in, so boosted shots stay submerged
    const g = S.gain ?? 1, kk = g > 1 ? (k / g) * (1 + 0.3 * Math.min(1, (g - 1) / 2)) : k;
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    shadow.U.set([c[0], c[2], Math.min(1.5, kk) * fade, level, S.x + fx * 5, S.z + fz * 5, fx, fz,
      Math.min(depth, 30), 18, 8, S.time % 1000,
      K('dark') + 0.12 * night, T.glow ?? lerp(0.0, 0.11, night), night, T.dist ?? 1,
      S.speed, 1, S.swellK ?? 1, K('vol'),
      ...hint,
      shadow.fall, shadow.clear, K('blur'), K('mesh'),
      lerp(0.35, 0.42, night), lerp(0.5, 0.6, night), lerp(0.45, 0.75, night), K('form'),
      1, K('veil'), K('deep'), K('wob'), K('reach'), K('fade'), K('slab'), K('murk')]);
    shadow.commit();
  }

  function render() {
    herd.begin();
    const cp = ctx.camera.position, d = Math.hypot(cp[0] - S.x, cp[1] - S.y, cp[2] - S.z);
    const under = cp[1] < level + 0.5 && (cp[1] < level || W.interiorRoom);
    const show = S.mode === 'hidden' ? under && d < 160 : under ? d < 220 : d < 1200 && S.y > level - 30 && S.mode !== 'swell';
    if (show && sys.frustum(S.x, S.y, S.z, 45)) draw();
    herd.end();
    feedShadow();
  }

  const api = {
    appear: (o) => appear(o || {}), hide: (o) => hide(o || {}),
    get state() { return state; }, get mode() { return state.mode; }, get visible() { return state.visible; },
    getPosition: () => state.position.slice(),
    pass: (o) => startWindow(o || {}),
    setFrequency(f) { S.freq = Math.max(0, f); S.auto = f > 0; },
  };
  ctx.services.provide('squid', api);
  ctx.events.on('squid:appear', (e) => { if (!S.emitting) appear(e || {}, true); });
  ctx.events.on('squid:hide', () => { if (!S.emitting) hide({}, true); });
  sys.register('squid', { uncounted: false, list: () => ['squid'], count: () => 1,
    get: (id) => (id === 'squid' ? { id, kind: 'squid', name: 'The Giant Squid', position: state.position.slice(), forward: state.forward.slice(), velocity: state.velocity.slice(), state: state.phase === 'showing' ? state.mode : state.phase } : null),
    spawn: (o) => { appear({ ...o, mode: o.mode || (o.script === 'idle' ? 'surface' : 'shadow') }); return 'squid'; },
    remove: () => hide() }, ['giant_squid', 'kraken']);
  for (const [m, l] of [['shadow', 'Squid: shadow'], ['surface', 'Squid: surface'], ['tentacle', 'Squid: tentacle'], ['window', 'Squid: pass Slytherin windows'], ['glimpse', 'Squid: passing arm'], ['swell', 'Squid: swell only']]) ctx.control('squid_' + m, { type: 'button', label: l, action: () => appear({ mode: m }) });
  ctx.control('squid_hide', { type: 'button', label: 'Squid: hide', action: () => hide() });
  ctx.control('squid_freq', { type: 'range', label: 'Squid appearances', min: 0, max: 10, step: 0.5, get: () => S.freq, set: (v) => api.setFrequency(v) });

  toDeep();
  return { S, api, arms, shadow, update, render, settle() { if (!S.staged || S.mode === 'hidden') { if (S.mode !== 'hidden') toDeep(); } S.nextWin = Math.min(S.nextWin, 25); }, stats: () => ({ mode: S.mode, tris: herd.tris[0] }) };
}
