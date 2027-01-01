// Life in the Black Lake: fish shoals, grindylows in the weed, merfolk about their village.
import { buildFish, fishLook, buildGrindylow, grindylowLook, buildMerfolk, merfolkLook } from './models.js';
import { toV } from '../birds/owls.js';
import { glassView } from './glass.js';
import { qEuler } from '../core/rig.js';
import { clamp, sat, lerp, smooth, damp, dampAngle, wrapAngle, approach, rng, TAU, PI, fract } from '../core/util.js';

const hyp = Math.hypot, rnd = Math.random, rr = (a, b) => a + (b - a) * rnd();
const FISHK = {
  roach: { size: [0.18, 0.3], speed: 0.9, spread: 2.2, name: 'Roach' },
  perch: { size: [0.25, 0.38], speed: 0.7, spread: 1.8, name: 'Perch' },
  trout: { size: [0.35, 0.55], speed: 1.1, spread: 3, name: 'Brown trout' },
  pike: { size: [0.8, 1.2], speed: 0.5, spread: 1, name: 'Pike' },
};
const SWIM = {
  grindylow: { cruise: 1.2, fast: 3.6, turn: 3, view: 45, lod: 10, name: 'Grindylow' },
  merfolk: { cruise: 2.2, fast: 5, turn: 1.4, view: 70, lod: 16, name: 'Merperson' },
};

export async function create(sys, turn) {
  const { ctx, R, air } = sys, P = ctx.plan, T = ctx.terrain, W = ctx.world;
  await R.ready; await turn?.();
  const level = P.waterLevel || 0, seed = rng('lake-life');
  const shoals = [], swimmers = [], byId = new Map(), models = {};
  let time = 0, uid = 0, vis = 0, homes = [], escort = null, escort2 = null, escortT = 0;
  const bed = (x, z) => T.heightFast(x, z);
  const zone = (id) => P.lake.zones.find((z) => z.id === id);
  const VIEW = 55;

  // ------------------------------------------------------------------ models
  const NF = 12;
  for (const k in FISHK) {
    const M = buildFish(k); M.P = M.poser();
    M.herd = R.herd('fish_' + k, M.geos.map((geo, i) => ({ geo, distance: [9, VIEW + 10][i] })), { capacity: k === 'roach' ? 520 : 160, bones: M.skel.count, castShadow: false, layers: 'noReflect', pad: 0.3 });
    M.cyc = [0.5, 1.3].map((amp) => Array.from({ length: NF }, (_, i) => { const a = new Float32Array(M.skel.count * 12); M.P.solve({ ph: (i / NF) * TAU, amp }).write(a, 0); return a; }));
    M.looks = [0, 1, 2, 3].map(() => R.allocLook(fishLook(seed, k)));
    // seen through the Slytherin glass: g1 = body gain, flash, rim, 64 = enabled (owls keep disc height there)
    const wl = fishLook(seed, k), big = k === 'perch' || k === 'pike';
    M.wlook = R.allocLook({ ...wl, dorsal: big ? '#6a6c48' : '#56646a', ventral: big ? '#c8c4a0' : '#c4cccc', accent: big ? '#c07040' : '#b07050', x3: big ? '#8a8a68' : '#8a9496', darkAmt: Math.min(0.6, wl.darkAmt), g1: [big ? 5.5 : 6, 1.5, 1.3, 64] });
    M.wlook2 = R.allocLook({ ...wl, dorsal: '#6a7476', ventral: '#d8dcdc', accent: '#c08050', x3: '#9aa4a6', darkAmt: Math.min(0.5, wl.darkAmt), g1: [8, 2.4, 1.5, 64] });
    models[k] = M;
  }
  const PW = sys.prewarm;
  const buildSwimmer = (key, lods) => (key === 'grindylow' ? buildGrindylow(lods) : buildMerfolk(lods, key === 'merfem' ? 'fem' : 'guard'));
  function* installSteps(key, M) {
    const g = key === 'grindylow', K = SWIM[g ? 'grindylow' : 'merfolk'];
    M.P = M.poser();
    const lods = M.geos.map((geo, i) => ({ geo, distance: [K.lod, K.view + 10][i] }));
    M.geos = null;
    M.herd = yield* R.herdSteps(key, lods, { capacity: 40, bones: M.skel.count, castShadow: false, layers: 'noReflect', pad: M.radius, texPerM: 1500 });
    M.looks = [0, 1, 2, 3, 4].map(() => R.allocLook(g ? grindylowLook(seed) : merfolkLook(seed)));
    return (models[key] = M);
  }
  function install(key, M) { const it = installSteps(key, M); while (!it.next().done); return M; }
  function model(key) {
    let M = models[key]; if (M) return M;
    if (!ctx.isCapture && PW.pending(key)) { PW.want(key); return null; }
    PW.drainOne(key); if (models[key]) return models[key];
    M = buildSwimmer(key); PW.cancel(key);
    return install(key, M);
  }
  function prewarm() {
    for (const key of ['grindylow', 'merfolk', 'merfem']) PW.add(key, { src: 'lake', kind: key === 'grindylow' ? 'grindylow' : 'merfolk', v: key === 'merfem' ? 'fem' : 'guard' }, () => buildSwimmer(key, []), (M) => installSteps(key, M), () => {
      const c = ctx.camera.position; let d = 5000;
      for (const a of swimmers) if (a.key === key) d = Math.min(d, hyp(a.x - c[0], a.z - c[2]));
      return d + (c[1] < level ? 0 : 400);
    });
  }

  // ------------------------------------------------------------------ placement
  const blocked = (x, z, m = 2) => { for (const h of homes) if (hyp(x - h[0], z - h[1]) < h[2] + m) return true; return false; };
  function findSpot(x, z, minD, maxD = 200, R0 = 80) {
    for (let i = 0; i < 60; i++) {
      const r = (i / 60) * R0 * 2 + (i ? 5 : 0), a = i * 2.4, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, d = level - bed(px, pz);
      if (d >= minD && d <= maxD) return [px, pz];
    }
    return null;
  }
  function goalIn(H) {
    for (let i = 0; i < 10; i++) {
      let x, z;
      if (H.box) { x = rr(H.box[0], H.box[1]); z = rr(H.box[2], H.box[3]); }
      else { const a = rnd() * TAU, r = lerp(H.r0 || 0, H.r, Math.sqrt(rnd())); x = H.c[0] + Math.cos(a) * r; z = H.c[1] + Math.sin(a) * r; }
      const b = bed(x, z); if (level - b < 1.5 || (H.avoid && blocked(x, z))) continue;
      const y = H.y ? rr(H.y[0], H.y[1]) : b + rr(H.up[0], H.up[1]);
      return [x, clamp(y, b + 0.6, level - 0.8), z];
    }
    const b = bed(H.c[0], H.c[1]); return [H.c[0], clamp(H.y ? H.y[0] : b + H.up[0], b + 0.5, level - 0.6), H.c[1]];
  }

  // ------------------------------------------------------------------ fish
  function shoal(kind, n, H, o = {}) {
    const K = FISHK[kind], p = o.at || goalIn(H);
    const S = { id: `shoal_${++uid}`, kind, K, H, x: p[0], y: p[1], z: p[2], yaw: rnd() * TAU, vy: 0, speed: K.speed, goal: goalIn(H), fish: [], alarm: 0, live: false, wait: 0, ...o };
    for (let i = 0; i < n; i++) {
      const sp = K.spread * (0.5 + Math.sqrt(n) * 0.12) * (o.tight || 1);
      S.fish.push({ ox: rr(-1, 1) * sp, oy: rr(-0.4, 0.4) * sp, oz: rr(-1.4, 1.4) * sp, x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, yaw: S.yaw, pitch: 0, ph: rnd() * TAU, s: rr(...K.size) * (o.scale || 1), look: models[kind].looks[i & 3], wl: i % 3 ? models[kind].wlook : models[kind].wlook2, seed: rnd() * 20, amp: 0 });
    }
    shoals.push(S); scatter(S); return S;
  }
  function scatter(S) { for (const f of S.fish) { f.x = S.x + f.ox; f.y = S.y + f.oy; f.z = S.z + f.oz; f.yaw = S.yaw; f.vx = Math.sin(S.yaw) * 0.5; f.vz = Math.cos(S.yaw) * 0.5; f.vy = 0; } }

  function moveShoal(S, dt) {
    const K = S.K, night = W.night;
    if (S.wait > 0) { S.wait -= dt; S.speed = damp(S.speed, 0.05, 2, dt); }
    else {
      const dx = S.goal[0] - S.x, dy = S.goal[1] - S.y, dz = S.goal[2] - S.z, d = hyp(dx, dz);
      if (d < 1.5) { S.goal = goalIn(S.H);
        if (S.pace) { const B = S.H.box; S.goal[0] = S.x < S.H.c[0] ? B[1] : B[0]; S.goal[2] = S.H.c[1]; }
        else if (S.kind === 'pike' || S.hold) S.wait = S.hold ? 1e9 : rr(10, 40); else if (rnd() < 0.2) S.wait = rr(3, 10); }
      const err = wrapAngle(Math.atan2(dx, dz) - S.yaw + Math.sin(time * 0.4 + S.x) * 0.3);
      const tk = 0.8 * (S.turnK || 1) * dt; S.yaw += clamp(err, -tk, tk);
      S.speed = damp(S.speed, K.speed * (1 - night * (S.window ? 0.3 : 0.6)) * (1 + S.alarm * 2), 1.5, dt);
      S.vy = damp(S.vy, clamp(dy * 0.3, -0.4, 0.4), 1, dt);
    }
    S.x += Math.sin(S.yaw) * S.speed * dt; S.z += Math.cos(S.yaw) * S.speed * dt; S.y += S.vy * dt;
    S.bT = (S.bT || 0) - dt;
    if (S.bT <= 0 && !S.temp) {
      S.bT = 0.5; S.floor = bed(S.x, S.z);
      // steer back from the shallows
      if (level - bed(S.x + Math.sin(S.yaw) * 4, S.z + Math.cos(S.yaw) * 4) < 1.8 || hyp(S.x - S.H.c[0], S.z - S.H.c[1]) > (S.H.r || 40) * 1.6) { S.goal = goalIn(S.H); S.turnK = 3; if (level - S.floor < 1) { S.x = S.goal[0]; S.y = S.goal[1]; S.z = S.goal[2]; scatter(S); } }
      else S.turnK = S.pace ? 3 : S.window ? 2 : 1;
    }
    if (!S.temp && S.floor !== undefined) S.y = clamp(S.y, S.floor + 0.5, level - 0.7);
    if (S.window && S.H.box) { const B = S.H.box; if (S.z < B[2] - 1 || S.z > B[3] + 2) { S.goal = goalIn(S.H); S.turnK = 3; } S.z = Math.max(S.z, B[2] - 0.6); }
    S.alarm = Math.max(0, S.alarm - dt * 0.5);
  }
  function swimFish(S, dt, threat, tr) {
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), spread = 1 + W.night * (S.window ? 0.1 : 0.6) + (S.wait > 0 ? 0.4 : 0), maxV = S.K.speed * 2.2 + S.alarm * 3;
    const floor = S.temp ? -1e9 : (S.floor ?? S.y - 3) + 0.25, ceil = S.temp ? 1e9 : level - 0.3;
    for (const f of S.fish) {
      const w = time * 0.3 + f.seed;
      const ox = (f.ox + Math.sin(w) * 0.5) * spread, oz = (f.oz + Math.cos(w * 0.7) * 0.5) * spread;
      const tx = S.x + ox * c + oz * s, tz = S.z - ox * s + oz * c, ty = S.y + f.oy * spread + Math.sin(w * 1.3) * 0.15;
      let ax = (tx - f.x) * 1.2 + s * S.speed - f.vx, ay = (ty - f.y) * 1.2 - f.vy, az = (tz - f.z) * 1.2 + c * S.speed - f.vz;
      if (threat) {
        const dx = f.x - threat[0], dy = f.y - threat[1], dz = f.z - threat[2], d = hyp(dx, dy, dz);
        if (d < tr && d > 0.01) { const k = ((tr - d) / tr) * 14; ax += (dx / d) * k; ay += (dy / d) * k * 0.5; az += (dz / d) * k; S.alarm = Math.max(S.alarm, 0.8); }
      }
      const k = Math.min(1, dt * 2.5);
      f.vx += ax * k; f.vy += ay * k; f.vz += az * k;
      const v = hyp(f.vx, f.vy, f.vz), lim = maxV + 1.5;
      if (v > lim) { const q = lim / v; f.vx *= q; f.vy *= q; f.vz *= q; }
      f.x += f.vx * dt; f.y = clamp(f.y + f.vy * dt, floor, ceil); f.z += f.vz * dt;
      if (S.window && f.z < S.H.box[2] - 1.0) f.z = S.H.box[2] - 1.0;
      const hv = hyp(f.vx, f.vz);
      if (hv > 0.08) f.yaw = dampAngle(f.yaw, Math.atan2(f.vx, f.vz), 5, dt);
      f.pitch = damp(f.pitch, clamp(Math.atan2(f.vy, hv + 0.2), -0.5, 0.5), 3, dt);
      f.ph += dt * (5 + (v / f.s) * 1.6); f.amp = v > S.K.speed * 1.4 ? 1 : 0;
    }
  }

  // ------------------------------------------------------------------ swimmers
  function swimmer(kind, H, o = {}) {
    const key = kind === 'merfolk' && (o.fem ?? rnd() < 0.45) ? 'merfem' : kind;
    const p = o.at || goalIn(H);
    const a = { id: `${kind}_${++uid}`, kind, key, K: SWIM[kind], H, x: p[0], y: p[1], z: p[2], yaw: rnd() * TAU, pitch: 0, speed: 0, want: 0, goal: null, wait: rr(0, 8), state: 'idle',
      st: { t: rnd() * 50, ph: rnd() * 6, swim: 0, grab: 0, jaw: 0.3, lookYaw: 0, guard: 0, bend: 0 }, scale: rr(0.9, 1.1) * (o.scale || 1), li: (rnd() * 5) | 0, cache: null, cacheT: 0, ...o };
    swimmers.push(a); byId.set(a.id, a); return a;
  }
  function tickSwimmer(a, dt, d, cam, diving) {
    const st = a.st, K = a.K, g = a.kind === 'grindylow';
    st.t += dt;
    if (a.posed) return;
    let want = 0, face = null, grab = 0, guard = 0;
    const aware = diving && !sys.calm && !a.temp;
    if (a.path) {
      a.goal = a.path[0]; want = K.cruise * 1.5; a.state = 'swimming';
      if (hyp(a.goal[0] - a.x, a.goal[1] - a.y, a.goal[2] - a.z) < 1.5) { a.path.shift(); if (!a.path.length) { a.path = null; a.until = Math.min(a.until, time + 2); a.goal = null; a.hold = true; } }
    } else if (g && aware && d < (a.tether ? 6 : 16) && hyp(cam[0] - a.H.c[0], cam[2] - a.H.c[1]) < a.H.r + 15) {
      // mob the intruder
      const an = a.st.t * 0.5 + a.li * 2, r = 1.3;
      a.goal = [cam[0] + Math.cos(an) * r, cam[1] - 0.4 + Math.sin(an * 1.3) * 0.4, cam[2] + Math.sin(an) * r];
      want = d > 2.5 ? K.fast : 0.6; grab = d < 5 ? 1 : 0.3; a.state = 'attacking'; a.wait = 0;
      if (d < 4) face = Math.atan2(cam[0] - a.x, cam[2] - a.z);
      if (d < 2.5 && !a.bit) { a.bit = true; ctx.events.emit('creature:attack', { id: a.id, kind: a.kind, position: [a.x, a.y, a.z] }); sys.sound('bubbles', [a.x, a.y, a.z], 0.6, 10); }
      if (d > 6) a.bit = false;
    } else if (!g && aware && a.key === 'merfolk' && a.sentry && d < 22) {
      // sentries bar the way
      const dx = a.H.c[0] - cam[0], dz = a.H.c[1] - cam[2], l = hyp(dx, dz) || 1, side = (a.li - 2) * 1.2;
      a.goal = [cam[0] + (dx / l) * 5 + (dz / l) * side, cam[1] - 0.3, cam[2] + (dz / l) * 5 - (dx / l) * side];
      const gd = hyp(a.goal[0] - a.x, a.goal[2] - a.z);
      want = gd > 1.5 ? K.fast * 0.8 : 0; guard = gd < 4 ? 1 : 0; a.state = 'guarding'; a.wait = 0;
      if (gd < 3) face = Math.atan2(cam[0] - a.x, cam[2] - a.z);
    } else if (a.hold) { a.state = 'idle'; }
    else if (a.goal) {
      const gd = hyp(a.goal[0] - a.x, a.goal[1] - a.y, a.goal[2] - a.z);
      want = K.cruise * clamp(gd / 3, 0.3, 1); a.state = 'swimming';
      if (gd < 1 || (a.gt = (a.gt || 0) + dt) > 40) { a.goal = null; a.gt = 0; a.wait = g ? rr(4, 15) : rr(5, 20) * (1 + W.night); }
    } else {
      a.state = g ? 'lurking' : 'idle'; a.wait -= dt;
      if (a.wait <= 0) { a.goal = goalIn(a.H); a.gt = 0; }
      if (!g && aware && d < 12) face = Math.atan2(cam[0] - a.x, cam[2] - a.z);
    }
    let ty = a.yaw, tp = 0;
    if (a.goal && want > 0) { const dx = a.goal[0] - a.x, dy = a.goal[1] - a.y, dz = a.goal[2] - a.z; ty = Math.atan2(dx, dz); tp = clamp(Math.atan2(dy, hyp(dx, dz)), -0.7, 0.7); }
    if (face !== null) ty = face;
    const err = wrapAngle(ty - a.yaw), step = clamp(err, -K.turn * dt, K.turn * dt);
    a.yaw = wrapAngle(a.yaw + step);
    a.speed = damp(a.speed, want * (face !== null ? 1 : clamp(1.2 - Math.abs(err) * 0.6, 0.3, 1)), 1.8, dt);
    a.pitch = damp(a.pitch, tp * sat(a.speed / K.cruise), 2, dt);
    if (face !== null && a.goal) { // strafe while facing
      const dx = a.goal[0] - a.x, dy = a.goal[1] - a.y, dz = a.goal[2] - a.z, l = hyp(dx, dy, dz) || 1, v = Math.min(l, 1.5 * dt);
      a.x += (dx / l) * v; a.y += (dy / l) * v; a.z += (dz / l) * v;
    } else { const cp = Math.cos(a.pitch); a.x += Math.sin(a.yaw) * cp * a.speed * dt; a.z += Math.cos(a.yaw) * cp * a.speed * dt; a.y += Math.sin(a.pitch) * a.speed * dt; }
    if (!a.temp) a.y = clamp(a.y, bed(a.x, a.z) + (g ? 0.6 : 1.8), level - 1);
    st.swim = damp(st.swim, face !== null ? 0 : smooth(0.3, K.cruise * 0.8, a.speed), 2.5, dt);
    st.ph += dt * (g ? 1 : lerp(1.6, 4.5, sat(a.speed / K.fast)));
    st.grab = damp(st.grab, grab, 4, dt); st.guard = damp(st.guard, guard, 3, dt); st.jaw = 0.3 + st.grab * 0.7;
    st.bend = damp(st.bend, clamp(err, -1, 1) * st.swim, 3, dt);
    const look = diving && d < 15 ? clamp(wrapAngle(Math.atan2(cam[0] - a.x, cam[2] - a.z) - a.yaw), -1.2, 1.2) : Math.sin(st.t * 0.3) * 0.5;
    st.lookYaw = damp(st.lookYaw, look, 3, dt);
  }

  // ------------------------------------------------------------------ population
  function populate() {
    const win = P.window('w_slytherin_3')?.pos || [39, -13, 78];
    // outside the Slytherin windows
    const lane = (x0, x1, z0, z1, y0, y1) => ({ c: [(x0 + x1) / 2, win[2] + (z0 + z1) / 2], box: [x0, x1, win[2] + z0, win[2] + z1], y: [win[1] + y0, win[1] + y1] });
    const W0 = { window: true, tight: 0.6 };
    shoal('roach', 45, lane(win[0] - 15, win[0] + 15, 2.5, 6, -1, 1), { ...W0, scale: 1.5 });
    shoal('perch', 14, lane(win[0] - 14, win[0] + 14, 3, 7, -1.5, 0.8), { ...W0, scale: 1.5 });
    shoal('roach', 30, lane(-6, 20, 2.5, 6, -1.5, 0.6), { ...W0, scale: 1.4 });
    shoal('trout', 8, lane(58, 82, 2.5, 7, -1.8, 0.5), { ...W0, scale: 1.2 });
    shoal('pike', 1, lane(win[0] - 14, win[0] + 14, 5, 10, -1.5, 0.5), { window: true });
    // one shoal lingers by whichever window is being watched
    escort = shoal('roach', 30, lane(win[0] - 15, win[0] - 9, 2.2, 3.6, -0.6, 1.0), { window: true, pace: true, tight: 0.5, scale: 2.0 });
    escort.win = win;
    escort2 = shoal('perch', 6, lane(win[0] - 15, win[0] - 9, 3.5, 5, -1.4, 0.2), { window: true, pace: true, tight: 0.6, scale: 2.1 });
    // shallows along the grounds
    const kinds = ['roach', 'perch', 'roach', 'trout', 'roach', 'pike', 'perch', 'roach', 'trout', 'roach', 'pike', 'perch'];
    const N = { roach: 20, perch: 10, trout: 6, pike: 1 };
    kinds.forEach((k, i) => {
      const x = lerp(-620, -240, i / (kinds.length - 1)) + seed.sym(15), c = findSpot(x, 110 + seed() * 40, 2.5, 12);
      if (c) shoal(k, N[k], { c, r: 18, up: [0.8, 3] });
    });
    for (const [x, z] of [[-200, 90], [330, 110], [450, 230], [560, 290], [-800, 200]]) { const c = findSpot(x, z, 3, 20, 100); if (c) shoal('roach', 18, { c, r: 20, up: [1, 4] }); }
    // roaming shoals that keep the water around a diver populated
    for (let i = 0; i < 3; i++) shoal(i === 2 ? 'perch' : 'roach', i === 2 ? 10 : 26, { c: [-100 + i * 60, 200], r: 15, up: [1, 5] }, { roam: true });

    // weed forests
    for (const z of P.lake.zones.filter((q) => q.kind === 'weed')) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.4, r = i ? z.radius * 0.5 : 0, c = [z.center[0] + Math.cos(a) * r, z.center[1] + Math.sin(a) * r];
        shoal(i === 1 ? 'perch' : 'roach', i === 1 ? 10 : 22, { c, r: 20, up: [3, 10] }, { scale: 1.3 });
        for (let j = 0; j < 4; j++) swimmer('grindylow', { c, r: 14, up: [1.5, 7] });
      }
    }
    // a few grindylows nearer the shore, in the deeper weed
    for (const [x, z] of [[-330, 170], [-480, 190], [-250, 130]]) { const c = findSpot(x, z, 10, 30); if (c) for (let j = 0; j < 3; j++) swimmer('grindylow', { c, r: 12, up: [1.2, 5] }); }
    swimmer('grindylow', lane(win[0] - 14, win[0] + 14, 4, 9, -2, 1), { window: true });

    // the village
    const V = zone('merpeople_village');
    if (V) {
      const c = V.center;
      try { for (const k of ctx.collision.colliders.values()) if (k.tag === 'water:dwelling') homes.push([k.center[0], k.center[2], k.radius || 4]); } catch {}
      const sq = { c, r0: 11, r: 19, up: [2.5, 7], avoid: true }, out = { c, r0: 28, r: V.radius * 0.8, up: [3, 10], avoid: true };
      for (let i = 0; i < 6; i++) swimmer('merfolk', sq, { sentry: i < 2, fem: i < 2 ? false : undefined });
      for (let i = 0; i < 8; i++) swimmer('merfolk', out, { sentry: i < 2, fem: i < 2 ? false : undefined });
      for (let i = 0; i < 4; i++) {
        const h = homes[i * 5]; const a = i * 1.7, p = h ? [h[0] + Math.cos(a) * (h[2] + 3), h[1] + Math.sin(a) * (h[2] + 3)] : [c[0] + Math.cos(a) * 35, c[1] + Math.sin(a) * 35];
        swimmer('grindylow', { c: p, r: 2, up: [1, 2.5] }, { tether: true });
      }
      shoal('roach', 40, { c, r0: 10, r: 25, up: [6, 14] }, { scale: 1.4 });
      ctx.addViewpoint('creatures_merfolk', { position: [c[0] + 4, bed(c[0] + 4, c[1] - 22) + 5, c[1] - 22], target: [c[0] + 8, bed(c[0] + 8, c[1] - 10) + 4, c[1] - 10], fov: 65 });
    }
  }

  // ------------------------------------------------------------------ spawns
  function spawn(kind, o) {
    const cam = ctx.camera, p = toV(o.position) || [cam.position[0] + cam.forward[0] * 6, cam.position[1] + cam.forward[1] * 6, cam.position[2] + cam.forward[2] * 6];
    const script = o.script || 'idle', moving = script === 'cross' || script === 'flyby';
    const yaw = o.yaw ?? Math.atan2(cam.position[0] - p[0], cam.position[2] - p[2]);
    const until = o.duration ? time + o.duration : moving ? time + 25 : Infinity;
    const H = { c: [p[0], p[2]], r: 5, y: [p[1] - 0.5, p[1] + 0.5] };
    if (kind === 'fish') {
      const fk = FISHK[o.kind] ? o.kind : FISHK[o.species] ? o.species : 'roach';
      const S = shoal(fk, clamp(o.count || (fk === 'pike' ? 1 : o.pose ? 1 : 20), 1, 80), H, { at: p, temp: true, until, scale: o.scale });
      S.yaw = yaw; S.goal = p.slice();
      if (o.pose) { S.posed = o.pose; for (const f of S.fish) { f.x = p[0]; f.y = p[1]; f.z = p[2]; f.yaw = yaw; } }
      else if (moving) { const yw = o.yaw ?? yaw + PI / 2; S.yaw = yw; S.x -= Math.sin(yw) * 6; S.z -= Math.cos(yw) * 6; S.goal = [p[0] + Math.sin(yw) * 30, p[1], p[2] + Math.cos(yw) * 30]; S.speed = 1.5; S.K = { ...S.K, speed: 1.6 }; scatter(S); }
      else { scatter(S); if (script === 'sleep' || script === 'perch' || S.fish.length === 1) { S.hold = true; S.wait = 1e9; } }
      return S.id;
    }
    const a = swimmer(kind, H, { at: p, temp: true, until, scale: o.scale, fem: o.kind === 'mermaid' || o.variant === 'fem' ? true : o.variant === 'guard' ? false : undefined });
    a.yaw = yaw; PW.want(a.key);
    if (o.pose) { a.posed = true; Object.assign(a.st, o.pose); a.state = 'posed'; }
    else if (moving) { const yw = o.yaw ?? yaw + PI / 2; a.yaw = yw; a.x -= Math.sin(yw) * 8; a.z -= Math.cos(yw) * 8; a.path = [[p[0] + Math.sin(yw) * 20, p[1], p[2] + Math.cos(yw) * 20]]; a.speed = a.K.cruise; a.st.swim = 1; }
    else if (script !== 'swim') a.hold = true;
    return a.id;
  }
  function remove(id) {
    const i = shoals.findIndex((s) => s.id === id && s.temp); if (i >= 0) { shoals.splice(i, 1); return true; }
    const a = byId.get(id); if (!a?.temp) return false;
    swimmers.splice(swimmers.indexOf(a), 1); byId.delete(id); return true;
  }
  sys.register('fish', { bulk: true, list: () => shoals.map((s) => s.id), count: () => { let n = 0; for (const s of shoals) n += s.fish.length; return n; },
    get: (id) => { if (typeof id !== 'string' || !id.startsWith('shoal_')) return null; const s = shoals.find((q) => q.id === id); return s ? { id, kind: 'fish', species: s.kind, name: s.fish.length > 1 ? `Shoal of ${s.K.name.toLowerCase()}` : s.K.name, count: s.fish.length, position: [s.x, s.y, s.z], forward: [Math.sin(s.yaw), 0, Math.cos(s.yaw)], velocity: [Math.sin(s.yaw) * s.speed, s.vy, Math.cos(s.yaw) * s.speed], state: s.alarm > 0.2 ? 'scattering' : s.wait > 0 ? 'hovering' : 'shoaling' } : null; },
    spawn: (o) => spawn('fish', o), remove }, ['shoal', 'fishes', ...Object.keys(FISHK)]);
  for (const [k, al] of [['grindylow', []], ['merfolk', ['merperson', 'merpeople', 'merman', 'mermaid', 'selkie']]]) sys.register(k, {
    list: () => swimmers.filter((a) => a.kind === k).map((a) => a.id), count: () => { let n = 0; for (const a of swimmers) if (a.kind === k) n++; return n; },
    get: (id) => { const a = byId.get(id); return a && a.kind === k ? { id, kind: k, name: a.K.name, position: [a.x, a.y, a.z], forward: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], velocity: [Math.sin(a.yaw) * a.speed, 0, Math.cos(a.yaw) * a.speed], state: a.state } : null; },
    spawn: (o) => spawn(k, o), remove }, al);

  // ------------------------------------------------------------------ frame
  const underwater = (c) => c[1] < level + 0.3;
  let roamT = 0, jumpT = 5, slow = 0;
  function update(dt) {
    time += dt; dt = Math.min(dt, 0.2);
    const cam = ctx.camera.position, under = underwater(cam), diving = under && !W.interiorRoom;
    const sq = sys.squid?.S, sqT = sq && sq.mode !== 'hidden' ? [sq.x, sq.y, sq.z] : null;
    roamT -= dt;
    if (diving && roamT <= 0 && level - bed(cam[0], cam[2]) > 2.5) {
      roamT = 3;
      for (const S of shoals) if (S.roam && hyp(S.x - cam[0], S.y - cam[1], S.z - cam[2]) > 80) {
        const f = ctx.camera.forward, a = Math.atan2(f[0], f[2]) + rr(-1, 1), r = rr(14, 24), x = cam[0] + Math.sin(a) * r, z = cam[2] + Math.cos(a) * r;
        if (level - bed(x, z) < 2.5) continue;
        S.H = { c: [x, z], r: 12, y: [cam[1] - 2, cam[1] + 1.5] };
        const p = goalIn(S.H); S.x = p[0]; S.y = p[1]; S.z = p[2]; S.goal = goalIn(S.H); S.wait = 0; scatter(S); break;
      }
    }
    escortT -= dt;
    if (escort && escortT <= 0 && under && W.interiorRoom && String(W.interiorRoom).startsWith('slytherin')) {
      escortT = 1;
      const w = escort.win, x = clamp(cam[0], -4, 80), y = clamp(cam[1], w[1] - 1.2, w[1] + 0.3);
      if (Math.abs(x - escort.H.c[0]) > 2 || escort.fresh !== false) { const fresh = escort.fresh !== false; escort.fresh = false; for (const [E, z0, y0, dir] of [[escort, 2.0, 0.1, 1], [escort2, 2.8, -0.9, -1]]) {
        E.H = { c: [x, w[2] + z0], box: [x - 3, x + 3, w[2] + z0 - 0.4, w[2] + z0 + 0.6], y: [y + y0 - 0.25, y + y0 + 0.25] };
        if (Math.abs(E.x - x) > 6 || (fresh && Math.abs(E.y - y - y0) > 0.8)) { E.x = x - dir * 1.2; E.y = y + y0; E.z = w[2] + z0; E.yaw = dir * PI / 2; E.vy = 0; scatter(E); }
        E.goal = [x + (E.x < x ? 3 : -3), y + y0, w[2] + z0]; E.wait = 0;
      } }
    }
    slow += dt; const tickSlow = slow > 1;
    for (let i = shoals.length - 1; i >= 0; i--) {
      const S = shoals[i];
      if (S.temp && time > S.until) { shoals.splice(i, 1); continue; }
      if (S.posed) continue;
      const d = hyp(S.x - cam[0], S.y - cam[1], S.z - cam[2]);
      const near = d < VIEW + 15 && (under || S.temp || cam[1] < level + 15);
      if (near) {
        if (!S.live) { S.live = true; scatter(S); }
        moveShoal(S, dt);
        let th = null, tr = 0;
        if (sqT && hyp(sqT[0] - S.x, sqT[2] - S.z) < 30) { th = sqT; tr = S.window ? 8 : 14; }
        else if (diving && !sys.calm && d < 12) { th = cam; tr = 3.5; }
        swimFish(S, dt, th, tr);
      } else { S.live = false; if (tickSlow) moveShoal(S, Math.min(slow, 2)); }
    }
    if (tickSlow) slow = 0;
    for (let i = swimmers.length - 1; i >= 0; i--) {
      const a = swimmers[i];
      if (a.temp && time > a.until) { remove(a.id); continue; }
      const d = hyp(a.x - cam[0], a.y - cam[1], a.z - cam[2]);
      if ((d < a.K.view + 20 && under) || a.temp) tickSwimmer(a, dt, d, cam, diving);
    }
    // the odd fish rising at the surface, mostly around dawn and dusk
    jumpT -= dt;
    if (jumpT <= 0) {
      const tw = 1 - Math.abs(W.daylight - 0.5) * 2;
      jumpT = rr(4, 14) * (1.3 - tw * 0.8);
      if (!under && cam[1] < level + 60 && W.seasonW[3] < 0.5) {
        const f = ctx.camera.forward, a = Math.atan2(f[0], f[2]) + rr(-0.7, 0.7), r = rr(12, 50), x = cam[0] + Math.sin(a) * r, z = cam[2] + Math.cos(a) * r;
        if (level - air.rawGround(x, z) > 2) { try { const w = ctx.services.get('water'); if (w && !w.inHarbour?.(x, z)) w.disturb?.({ position: [x, level, z], radius: 0.6, strength: 0.5 }); } catch {} }
      }
    }
  }

  const pos = [0, 0, 0];
  function render(dt) {
    const cam = ctx.camera.position, under = underwater(cam);
    for (const k in models) models[k].herd.begin();
    vis = 0;
    const glass = under ? glassView(sys) : 0;
    for (const S of shoals) {
      if (!under && !S.temp && (cam[1] > level + 15 || S.y < level - 6)) continue;
      const d = hyp(S.x - cam[0], S.y - cam[1], S.z - cam[2]);
      if (d > VIEW + 8 || !sys.frustum(S.x, S.y, S.z, 10)) continue;
      const M = models[S.kind];
      for (const f of S.fish) {
        pos[0] = f.x; pos[1] = f.y; pos[2] = f.z;
        const i = glass ? M.herd.push(pos, qEuler(f.yaw, -f.pitch, Math.sin(f.ph * 0.2 + f.seed) * 0.25), f.s, f.wl, 0, glass) : M.herd.push(pos, qEuler(f.yaw, -f.pitch, 0), f.s, f.look, 0);
        if (i < 0) break;
        if (S.posed) M.herd.pose(i, M.P.solve(S.posed)); else M.herd.raw(i, M.cyc[f.amp][(fract(f.ph / TAU) * NF) | 0]);
        vis++;
      }
    }
    for (const a of swimmers) {
      if (!under && !a.temp) continue;
      const d = hyp(a.x - cam[0], a.y - cam[1], a.z - cam[2]);
      if (d > a.K.view || !sys.frustum(a.x, a.y, a.z, 2.5)) { a.seen = false; continue; }
      const M = model(a.key);
      if (!M) continue;
      a.cacheT -= dt;
      if (!a.cache || (!a.posed && (a.cacheT <= 0 || !a.seen))) { a.cache ||= new Float32Array(M.skel.count * 12); M.P.solve(a.st).write(a.cache, 0); a.cacheT = d < a.K.lod * 1.5 ? 0 : 1 / 15; }
      a.seen = true;
      pos[0] = a.x; pos[1] = a.y + Math.sin(a.st.t * 0.8) * 0.05 * (1 - a.st.swim); pos[2] = a.z;
      const i = M.herd.push(pos, qEuler(a.yaw, -a.pitch * a.st.swim, 0), a.scale, M.looks[a.li], 0);
      if (i >= 0) { M.herd.raw(i, a.cache); vis++; }
    }
    for (const k in models) models[k].herd.end();
  }

  return {
    shoals, swimmers, models, byId, modelKeys: (k) => (k === 'merfolk' ? ['merfolk', 'merfem'] : k === 'grindylow' ? ['grindylow'] : []),
    start() { populate(); prewarm(); },
    update, render,
    settle() { if (escort) { escort.fresh = true; escortT = 0; } for (const a of swimmers) if (!a.temp) { const p = goalIn(a.H); a.x = p[0]; a.y = p[1]; a.z = p[2]; a.goal = null; a.speed = 0; a.st.swim = 0; a.wait = rr(0, 6); a.seen = false; } },
    stats: () => ({ shoals: shoals.length, swimmers: swimmers.length, visible: vis }),
  };
}
