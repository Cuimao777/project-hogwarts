// The `boats` service: buoyancy, handling, autopilot routes, fleets, moorings and boarding.
import { clamp, saturate, lerp, smoothstep, damp, v3, m4, rng } from '../../engine/math.js';
import { toVec, NHULLS } from './util.js';
import { HULL, hullPoint } from './hull.js';
import { buildBoat, buildStake, buildRope, LAYOUT } from './boatModel.js';
import { createBoatShaders, LAMP_SIZE } from './boatShader.js';
import { createNav, findMoorings } from './moorings.js';

const CAP = 48, NB = LAYOUT.bones;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const WARM = [1.0, 0.56, 0.22];

// buoyancy samples [x, z, weight]
const SAMPLES = [[0, 1.7, 0.7], [0.5, 0.7, 1], [-0.5, 0.7, 1], [0.58, -0.4, 1.2], [-0.58, -0.4, 1.2], [0.4, -1.5, 0.9], [-0.4, -1.5, 0.9], [0, -1.9, 0.5]];
const SW = SAMPLES.reduce((a, s) => a + s[2], 0);
const SZ = SAMPLES.reduce((a, s) => a + s[1] * s[2], 0) / SW;
for (const s of SAMPLES) s[1] -= SZ;
const G = 9.81, DRAFT = 0.32;                      // effective draft sets heave stiffness (g/DRAFT ~ 30 /s^2)
const KB = G / (DRAFT * SW);
const IZZ = SAMPLES.reduce((a, s) => a + s[2] * s[1] * s[1], 0) * KB;   // pitch stiffness
const IXX = SAMPLES.reduce((a, s) => a + s[2] * s[0] * s[0], 0) * KB;   // roll stiffness
const IP = IZZ / 22, IR = IXX / 11;                // inertias -> pitch ~4.7 rad/s, roll ~3.3 rad/s

const dragF = (v) => 0.10 * v + 0.045 * v * Math.abs(v);
const MAXI = 9.5;

// ---------------- routes ----------------
class Route {
  constructor(pts, { name = 'custom', nominal = null, closed = false } = {}) {
    this.name = name; this.closed = closed;
    const P = [];
    for (const p of pts) { const q = toVec(p); if (q && isFinite(q[0]) && isFinite(q[2]) && (!P.length || Math.hypot(q[0] - P[P.length - 1][0], q[2] - P[P.length - 1][1]) > 0.5)) P.push([q[0], q[2]]); }
    if (closed && P.length > 2) P.push(P[0].slice());
    this.ctrl = P;
    // centripetal-ish Catmull-Rom resampled every ~4 m
    const n = P.length, out = [], mark = [];
    const at = (i) => (closed ? P[((i % (n - 1)) + (n - 1)) % (n - 1)] : i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i]);
    let acc = 0;
    for (let i = 0; i < n - 1; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const d = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
      const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
      const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(2, Math.ceil(seg / 4));
      mark.push(out.length);
      for (let j = 0; j < m; j++) {
        const t = t1 + ((t2 - t1) * j) / m;
        out.push([0, 1].map((k) => {
          const a1 = ((t1 - t) * p0[k] + t * p1[k]) / t1, a2 = ((t2 - t) * p1[k] + (t - t1) * p2[k]) / (t2 - t1), a3 = ((t3 - t) * p2[k] + (t - t2) * p3[k]) / (t3 - t2);
          const b1 = ((t2 - t) * a1 + t * a2) / t2, b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
          return ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
        }));
      }
    }
    mark.push(out.length); out.push(P[n - 1].slice());
    this.pts = out; this.s = [0];
    for (let i = 1; i < out.length; i++) { acc += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); this.s.push(acc); }
    this.length = acc; this.marks = mark.map((i) => this.s[i]);
    this.nominal = nominal !== null ? this.marks[nominal] : acc;
  }
  at(s, o = [0, 0, 0, 1]) {
    if (this.closed) s = ((s % this.length) + this.length) % this.length; else s = clamp(s, 0, this.length);
    let lo = 0, hi = this.s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.s[m] <= s) lo = m; else hi = m; }
    const a = this.pts[lo], b = this.pts[hi], l = this.s[hi] - this.s[lo] || 1, u = (s - this.s[lo]) / l;
    o[0] = a[0] + (b[0] - a[0]) * u; o[1] = a[1] + (b[1] - a[1]) * u; o[2] = (b[0] - a[0]) / l; o[3] = (b[1] - a[1]) / l;
    return o;
  }
  /** Free lateral room either side of the line. */
  survey(ok) {
    const n = this.pts.length, L = new Float32Array(n), Rr = new Float32Array(n), q = [0, 0, 0, 0];
    for (let i = 0; i < n; i += 3) {
      this.at(this.s[i], q);
      for (const sd of [1, -1]) { let d = 0; while (d < 48 && ok(q[0] + q[3] * sd * (d + 6), q[1] - q[2] * sd * (d + 6))) d += 6; for (let k = i; k < Math.min(n, i + 3); k++) (sd > 0 ? L : Rr)[k] = d; }
    }
    const erode = (A) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 1e9; for (let k = -10; k <= 10; k++) m = Math.min(m, A[clamp(i + k, 0, n - 1)] + Math.max(0, Math.abs(k) - 4) * 3); o[i] = m; } return o; };
    this.roomL = erode(L); this.roomR = erode(Rr);
  }
  limit(s, lat) {
    if (!this.roomL || !lat) return lat;
    const i = clamp(Math.round((s / this.length) * (this.pts.length - 1)), 0, this.pts.length - 1);
    return clamp(lat, -this.roomR[i], this.roomL[i]);
  }
  nearest(x, z, hint = null, win = 60) {
    let best = 1e18, bs = 0;
    for (let i = 0; i < this.pts.length - 1; i++) {
      if (hint !== null && (this.s[i + 1] < hint - win || this.s[i] > hint + win)) continue;
      const a = this.pts[i], b = this.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), ex = x - a[0] - dx * u, ez = z - a[1] - dz * u, d = ex * ex + ez * ez;
      if (d < best) { best = d; bs = this.s[i] + u * Math.sqrt(l2); }
    }
    return { s: bs, d: Math.sqrt(best) };
  }
}

export async function createBoats(ctx, W) {
  const { scene, world, camera, clock, plan, events } = ctx;
  const lvl = W.level;
  const haloP = createHalo(ctx, CAP); haloP.catch(() => {});
  await createBoatShaders(ctx, W.mipper);
  const lods = [{ mesh: buildBoat(ctx, 0), distance: 28 }, { mesh: buildBoat(ctx, 1), distance: 110 }, { mesh: buildBoat(ctx, 2), distance: 2500 }];
  const tris = lods.map((l) => l.mesh.triangleCount);
  const bones = scene.allocBones(CAP * NB);
  const batch = scene.addInstances(lods, { name: 'water.boats', capacity: CAP, count: CAP, dynamic: true, bones, bonesPerInstance: NB, boundsPadding: 1.5, shadowDistance: 160 });
  for (let i = 0; i < CAP; i++) batch.setVisible(i, false);
  const stakes = scene.addInstances(buildStake(ctx), { name: 'water.stakes', capacity: 16, count: 0, dynamic: true, maxDistance: 300, shadowDistance: 80 });
  const ropes = scene.addInstances(buildRope(ctx), { name: 'water.ropes', capacity: 16, count: 0, dynamic: true, maxDistance: 120, castShadow: false, boundsPadding: 2 });
  const halo = await haloP;

  const nav = createNav(ctx, W);
  const R = rng('boats');
  const boats = [], byId = new Map(), freeSlots = Array.from({ length: CAP }, (_, i) => CAP - 1 - i);
  const cfg = { speed: 4.5, maxSpeed: MAXI, lantern: 7, ambient: !ctx.isCapture && ctx.params.get('fleet') !== '0', oars: true, sound: true, assist: true };
  let seq = 1, rider = null, moor = { spots: [], spare: [], outer: [] }, crossing = null, reboard = null;

  // ---------------- helpers ----------------
  const get = (id) => {
    if (id === undefined || id === null) return rider;
    if (typeof id === 'object') id = id.id ?? id.boatId;
    return byId.get(id) || byId.get(String(id)) || null;
  };
  const waterY = (x, z) => lvl + W.waves.height(x, z);

  function crossingRoute() {
    if (crossing) return crossing;
    const pts = plan.boatRoute.path.map((p) => p.slice()), last = pts.length - 1;
    const md = W.harbour.mouthDir, m = plan.harbour.mouth.pos;
    if (moor.dock) {
      for (const p of moor.dock.route) pts.push([p[0], 0, p[1]]);
      crossing = new Route(pts, { name: 'boat_crossing', nominal: last }); crossing.harbour = true;
    } else {
      pts[last] = [m[0] - md[0] * 14, 0, m[2] - md[1] * 14];
      crossing = new Route(pts, { name: 'boat_crossing', nominal: last });
    }
    crossing.survey((x, z) => W.field.bedAt(x, z) < -3 || W.harbour.sdf(x, z) < -3);
    return crossing;
  }
  function resolveRoute(route, o = {}) {
    if (route instanceof Route) return route;
    if (route === undefined || route === null || route === 'boat_crossing' || route === 'crossing' || route === 'black_lake' || route === 'boatRoute') return crossingRoute();
    if (typeof route === 'string') {
      const rail = plan.rails?.[route];
      if (rail) route = rail.map((k) => k.pos || k);
      else { const e = ctx.nav?.getEdge?.(route); if (e?.points) route = e.points; else return crossingRoute(); }
    }
    if (route && !Array.isArray(route)) route = route.points || route.path || route.route;
    if (!Array.isArray(route) || route.length < 2) return null;
    let pts = route.map((p) => (typeof p === 'string' ? plan.anchor(p)?.pos || ctx.nav?.getNode?.(p)?.pos : toVec(p))).filter(Boolean);
    if (o.reverse) pts = pts.reverse();
    if (pts.length < 2 || !pts.some((p) => Math.hypot(p[0] - pts[0][0], p[2] - pts[0][2]) > 1)) return null;
    const r = new Route(pts, { closed: !!o.loop });
    if (r.ctrl.length < 2 || r.length <= 1) return null;
    r.survey((x, z) => W.field.bedAt(x, z) < -1.5);
    return r;
  }

  // ---------------- lifecycle ----------------
  function spawn(x, z, yaw, o = {}) {
    if (!freeSlots.length) { const old = boats.find((b) => b.temp && b !== rider && b.state === 'arrived') || boats.find((b) => b.temp && b !== rider); if (!old) return null; remove(old); }
    let id = o.id !== undefined ? String(o.id) : 'boat_' + seq++;
    if (byId.has(id)) remove(byId.get(id));
    const slot = freeSlots.pop();
    const b = {
      id, slot, x, y: lvl, z, yaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, wy: 0, wp: 0, wr: 0,
      M: m4.create(), pos: [x, lvl, z], hs: new Float32Array(SAMPLES.length), hv: new Float32Array(SAMPLES.length),
      state: 'idle', home: null, anchor: null, auto: null, thr: 0, turn: 0, cmdT: 0, cmdR: 0, steerT: -1,
      lamp: o.lantern === undefined ? null : !!o.lantern, glow: 0, flick: 1, livery: o.livery ?? R.int(0, 5), seed: R(),
      cargo: o.cargo ?? R() < 0.45, temp: !!o.temp, fleet: o.fleet || null, place: o.place || null,
      sw: [0, 0, 0, 0], oar: 0, stroke: R(), rowing: o.oars, dist: 1e9, acc: 0, tick: R.int(0, 7), idle: 0, lapT: R() * 3,
      lampW: [x, lvl + 1.4, z], hull: { x, y: lvl, z, yaw, pitch: 0, roll: 0 }, glint: { x, y: 0, z, r: 0, g: 0, b: 0, size: 0.12, d: 0, own: true },
      load: 0, trimP: 0, trimR: 0, heel: 0, shelter: W.harbour.shelter(x, z), ground: 0, speed: 0, ax: 0, az: 0,
    };
    b.light = ctx.lights.add({ position: b.lampW, color: WARM, intensity: 0, radius: 16, size: LAMP_SIZE, tag: 'water', volumetric: 1.0, specular: 0.6, maxDistance: 500, enabled: false });
    b.wake = W.inter.addWake({ follow: b.pos, size: 1.5, internal: true, strength: 0.9, foam: 0.7 }); b.wake.bow = 1.9;
    boats.push(b); byId.set(id, b);
    settle(b);
    b.glow = lampTarget(b);
    batch.setVisible(slot, true);
    bones.set(slot * NB + 4, b.cargo ? m4.create() : m4.compose([0, -0.2, 0], 0, 0.001));
    pose(b, 0);
    if (o.interact !== false) register(b);
    return b;
  }
  function remove(b) {
    if (!b || b.dead) return;
    if (rider === b) leave(b.id);
    b.dead = true; b.wake.remove(); b.light.remove();
    if (b.item) ctx.interact.unregister(b.item);
    if (b.berth) b.berth.taken = null;
    batch.setVisible(b.slot, false); freeSlots.push(b.slot);
    byId.delete(b.id); boats.splice(boats.indexOf(b), 1);
  }
  function register(b) {
    if (!ctx.interact) return;
    b.item = ctx.interact.register({
      id: 'water.' + b.id, kind: 'boat', boatId: b.id, position: () => [b.x, b.y + 0.5, b.z], radius: 2.0, reach: 4.5, tags: ['boat', 'vehicle'],
      prompt: '上船 Board boat', state: { id: b.id, boatId: b.id, lit: b.glow > 0.5, boarded: false },
      actions: {
        use: (c) => use(b, c),
        ignite: () => { b.lamp = true; b.item.state.lit = true; },
        extinguish: () => { b.lamp = false; b.item.state.lit = false; },
      },
    });
  }

  // ---------------- buoyancy ----------------
  function sample(b, dt) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (let i = 0; i < SAMPLES.length; i++) {
      const lx = SAMPLES[i][0], lz = SAMPLES[i][1];
      const h = waterY(b.x + lx * c + lz * s, b.z - lx * s + lz * c);
      b.hv[i] = dt > 0 ? clamp((h - b.hs[i]) / dt, -3, 3) : 0; b.hs[i] = h;
    }
  }
  function settle(b) {
    sample(b, 0);
    let h = 0, tz = 0, tx = 0, nz = 0, nx = 0;
    for (let i = 0; i < SAMPLES.length; i++) { const [x, z, w] = SAMPLES[i]; h += b.hs[i] * w; }
    h /= SW;
    for (let i = 0; i < SAMPLES.length; i++) { const [x, z, w] = SAMPLES[i], d = b.hs[i] - h; tz += d * z * w; nz += z * z * w; tx += d * x * w; nx += x * x * w; }
    b.y = h - b.load; b.pitch = -Math.atan(tz / nz); b.roll = Math.atan(tx / nx); b.vy = b.wp = b.wr = 0;
  }
  function buoy(b, dt, t) {
    // gentle idle rocking even on glass-calm water
    const ph = b.seed * 40, calm = 1 - smoothstep(0.1, 0.5, W.waves.hs);
    const rockR = (Math.sin(t * 1.3 + ph) * 0.6 + Math.sin(t * 2.1 + ph * 1.7) * 0.4) * (0.10 + 0.10 * calm) * (1 - b.shelter * 0.6);
    const rockP = Math.sin(t * 0.9 + ph * 2.3) * 0.08;
    const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (let k = 0; k < n; k++) {
      let F = 0, tp = 0, tr = 0;
      const cp = b.pitch, cr = b.roll;
      for (let i = 0; i < SAMPLES.length; i++) {
        const lx = SAMPLES[i][0], lz = SAMPLES[i][1], w = SAMPLES[i][2];
        const py = b.y - lz * cp + lx * cr + b.load;
        const sub = b.hs[i] - py + DRAFT;
        if (sub <= 0) continue;
        const rel = b.vy - lz * b.wp + lx * b.wr - b.hv[i];
        let f = KB * w * Math.min(sub, 0.9) - rel * w * KB * 0.16;
        if (f < 0) f = 0;
        F += f; tp -= lz * f; tr += lx * f;
      }
      b.vy += (F - G) * h;
      b.wp += ((tp / IP) + rockP + b.trimP - b.wp * 2.2) * h;
      b.wr += ((tr / IR) + rockR + b.trimR - b.wr * 0.9) * h;
      b.y += b.vy * h; b.pitch += b.wp * h; b.roll += b.wr * h;
    }
    if (Math.abs(b.roll) > 0.5) { b.roll = clamp(b.roll, -0.5, 0.5); b.wr *= 0.5; }
    if (Math.abs(b.pitch) > 0.4) { b.pitch = clamp(b.pitch, -0.4, 0.4); b.wp *= 0.5; }
    if (!isFinite(b.y + b.pitch + b.roll) || Math.abs(b.y - lvl) > 6) settle(b);
  }

  // ---------------- handling ----------------
  const tmpA = [0, 0, 0, 0], tmpB = [0, 0, 0, 0];
  // Free run ahead of the hull along a heading.
  function runway(x, z, yaw, max = 14) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let d = 2; d <= max; d += 1) { const px = x + fx * d, pz = z + fz * d; if (nav.depth(px, pz) < 0.28 || nav.blocked(px, pz, 0.5)) return d; }
    return max + 1;
  }
  function planCastOff(b) {
    b.castOff = null;
    if (moor.dock && W.harbour.sdf(b.x, b.z) < 0 && Math.hypot(b.x - moor.dock.hub[0], b.z - moor.dock.hub[1]) < 40) {
      const way = moor.dock.planner.path(b.x, b.z, moor.dock.hub[0], moor.dock.hub[1]);
      if (!way) return;
      const q = way.find((p) => Math.hypot(p[0] - b.x, p[1] - b.z) > 4) || way[way.length - 1];
      const yaw = Math.atan2(q[0] - b.x, q[1] - b.z);
      if (Math.abs(wrap(yaw - b.yaw)) > 0.8) b.castOff = { way, wi: 0, yaw, t: 0, on: false };
      return;
    }
    const need = 8;
    if (runway(b.x, b.z, b.yaw, need) > need) return;
    let best = null, bs = 0;
    for (let i = 1; i < 16; i++) {
      const off = wrap((i / 16) * Math.PI * 2), yaw = b.yaw + off, r = runway(b.x, b.z, yaw, 20);
      const sc = r - Math.abs(off) * 1.5 + Math.min(nav.depth(b.x + Math.sin(yaw) * 12, b.z + Math.cos(yaw) * 12), 5) * 0.3;
      if (r > 10 && sc > bs) { bs = sc; best = yaw; }
    }
    if (best !== null) b.castOff = { yaw: best, t: 0, on: false };
  }
  // The first pull on the oars swings a bow-in hull round toward open water.
  function castOff(b, dt) {
    const C = b.castOff;
    if (!C.on) { if (b.cmdT > 0.3) C.on = true; else { if (b.cmdT < -0.3 || Math.abs(b.cmdR) > 0.3) b.castOff = null; return false; } }
    C.t += dt;
    if (C.way) {
      while (C.wi < C.way.length - 1 && Math.hypot(C.way[C.wi][0] - b.x, C.way[C.wi][1] - b.z) < 2.5) C.wi++;
      C.yaw = Math.atan2(C.way[C.wi][0] - b.x, C.way[C.wi][1] - b.z);
      const done = Math.abs(wrap(C.yaw - b.yaw)) < 0.35 && runway(b.x, b.z, b.yaw, 8) > 8;
      if (done || C.t > 9 || Math.abs(b.cmdR) > 0.5 || b.cmdT < -0.3) { b.castOff = null; return false; }
      return true;
    }
    if (Math.abs(wrap(C.yaw - b.yaw)) < 0.3 || C.t > 6 || Math.abs(b.cmdR) > 0.5 || b.cmdT < -0.3) { b.castOff = null; return false; }
    return true;
  }
  function pilot(b, dt) {
    const A = b.auto, rt = A.route;
    const q = rt.nearest(b.x, b.z, A.s, 40);
    A.s = rt.closed ? q.s : Math.max(A.s - 2, q.s);
    if (rt.closed && A.prevS - A.s > rt.length / 2) A.laps++;
    A.prevS = A.s;
    const end = A.end ?? rt.length, rem = rt.closed ? 1e9 : end - A.s;
    let want = A.speed;
    // formation offset narrows near the ends and in the tunnel
    let lat = A.lat * (rt.closed ? 1 : smoothstep(0, 60, A.s) * 0.7 + 0.3) * smoothstep(20, 160, (rt.nominal - A.s)) ;
    if (!rt.harbour && rt.name !== 'boat_crossing') lat = A.lat * (rt.closed ? 1 : 0.4 + 0.6 * smoothstep(0, 40, rem));
    const inside = rt.harbour && A.s > rt.nominal - 30;
    if (inside) { want = Math.min(want, 3.2); lat = A.lat * 0.15; }
    else if (rt.harbour && A.s > rt.nominal - 120) want = Math.min(want, 3.2 + (rt.nominal - 30 - A.s) * 0.15);
    if (!inside) lat += Math.sin(A.s * 0.02 + b.seed * 9) * A.wander;
    const look = inside ? 6 : 7 + b.speed * 2.2;
    if (!inside) lat = rt.limit(A.s + look, lat);
    let tx, tz;
    if (A.berth?.way && (A.docking || rem < 10)) {
      // thread through the basin to the berth
      const way = A.berth.way;
      if (!A.docking) { A.docking = true; A.wi = 0; A.dockT = 0; }
      A.dockT += dt;
      while (A.wi < way.length - 1 && Math.hypot(way[A.wi][0] - b.x, way[A.wi][1] - b.z) < 2.2) A.wi++;
      const last = A.wi === way.length - 1;
      tx = way[A.wi][0]; tz = way[A.wi][1];
      const d = Math.hypot(A.berth.x - b.x, A.berth.z - b.z);
      want = Math.min(want, last ? 0.7 + d * 0.2 : 2.4);
      if ((last && d < 1.2) || A.dockT > 70) return arrive(b);
    } else if (A.berth && !A.berth.way && rem < 45) {
      // final approach to the berth
      const d = Math.hypot(A.berth.x - b.x, A.berth.z - b.z);
      tx = A.berth.x; tz = A.berth.z;
      want = Math.min(want, 0.6 + d * 0.22);
      if (d < 2.2 || (A.dockT = (A.dockT || 0) + dt) > 60) return arrive(b);
    } else {
      rt.at(A.s + look, tmpA);
      tx = tmpA[0] + tmpA[3] * lat; tz = tmpA[1] - tmpA[2] * lat;
      if (!rt.closed) {
        want = Math.min(want, Math.max(0.8, rem * 0.25));
        if (rem < 3) return arrive(b);
        if (rem < look) { rt.at(end, tmpB); tx = tmpB[0] + tmpB[3] * lat + tmpB[2] * 4; tz = tmpB[1] - tmpB[2] * lat + tmpB[3] * 4; }
      }
    }
    // keep station in the fleet and give way to boats ahead
    if (b.fleet && !A.docking) {
      const F = b.fleet; const err = (F.s - A.back) - A.s;
      want *= clamp(1 + err * 0.04, 0.7, 1.3);
    }
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    let avoid = 0;
    for (const o of boats) {
      if (o === b) continue;
      const dx = o.x - b.x, dz = o.z - b.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const ahead = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (ahead > 0 && ahead < 12 && Math.abs(side) < 2.6) {
        if (o.auto && o.speed > 0.5) want = Math.min(want, Math.max(0.5, o.speed * (ahead < 7 ? 0.8 : 1)));
        else if (inside) { if (!o.auto && ahead < 7 && !A.docking) want = Math.min(want, 0.8); if (!A.docking && !o.auto) avoid -= (side >= 0 ? 1 : -1) * 0.3; }
        else if (!(A.berth && rem < 20)) avoid -= (side >= 0 ? 1 : -1) * (1 - ahead / 12) * 0.6;
      }
    }
    const err = wrap(Math.atan2(tx - b.x, tz - b.z) + avoid - b.yaw);
    A.yawRate = inside ? clamp(err * 1.8, -0.9, 0.9) : clamp(err * 1.4, -0.6, 0.6);
    A.want = want * (1 - 0.6 * smoothstep(0.5, 1.6, Math.abs(err)));
  }
  function arrive(b) {
    const A = b.auto; b.auto = null; b.state = 'arrived'; b.idle = 0;
    b.anchor = A.berth ? { x: A.berth.x, z: A.berth.z, yaw: A.berth.yaw, k: A.berth.way ? 0.8 : 0.5 } : { x: b.x + b.vx * 1.5, z: b.z + b.vz * 1.5, yaw: b.yaw, k: 0.3 };
    b.linger = A.linger;
    events.emit('boat:arrived', { id: b.id, route: A.route.name, position: [b.x, b.y, b.z] });
    try { A.onArrive?.(b.id); } catch (e) { ctx.error(e); }
  }

  function drive(b, dt) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), sx = fz, sz = -fx;
    let vf = b.vx * fx + b.vz * fz, vs = b.vx * sx + b.vz * sz;
    let af = 0, as = 0, ay = 0;
    const manual = b === rider || b.steerT >= 0;
    b.thr = damp(b.thr, b.cmdT, 2.5, dt); b.turn = damp(b.turn, b.cmdR, 3.5, dt);
    let windK = 1;
    if (b.auto) {
      pilot(b, dt);
      if (b.auto) {
        const vt = b.auto.want;
        af += dragF(vt) + clamp((vt - vf) * 0.8, -1.5, 1.2);
        ay += (b.auto.yawRate - b.wy) * 3 + b.auto.yawRate * 1.6;
        windK = 0.25;
      }
    } else if (manual && b.castOff && castOff(b, dt)) {
      const C = b.castOff, err = wrap(C.yaw - b.yaw);
      let rate = clamp(err * 1.6, -1.1, 1.1), vt = Math.abs(err) > 1.2 ? -1.3 : 0.5;
      if (C.way) {
        // back out of a tight slip stern first, then swing round in open water
        const room = moor.dock.planner.clearAt(b.x, b.z);
        if (Math.abs(err) > 1.6 && room < 3.2 && C.t < 5) { vt = -1.8; rate = clamp(wrap(C.yaw + Math.PI - b.yaw) * 1.6, -0.6, 0.6); }
        else vt = Math.abs(err) > 1.0 ? 0.2 : 1.6;
      }
      ay += (rate - b.wy) * 3.5 + rate * 1.6;
      af += dragF(vt) + clamp((vt - vf) * 1.5, -2, 2);
    } else if (manual) {
      const t = b.thr;
      if (Math.abs(t) > 0.01) {
        const vt = t > 0 ? cfg.maxSpeed * (t * 0.55 + t * t * t * 0.45) : t * 2.5;
        // rowing cadence modulates thrust
        const pulse = b.oar > 0.5 ? 0.8 + 0.63 * Math.max(0, Math.sin(b.stroke * Math.PI * 2)) : 1;
        af += (dragF(vt) + clamp((vt - vf) * 0.6, -2.5, 1.6)) * (t > 0 ? pulse : 1);
      }
      // turn +1 = starboard = decreasing yaw
      const rate = -b.turn * lerp(0.75, 0.5, saturate(Math.abs(vf) / 9)) * (vf < -0.5 ? -1 : 1);
      ay += (rate - b.wy) * 2.6 * (Math.abs(b.turn) > 0.02 ? 1 : 0.3) + rate * 1.6;
    }
    // wind
    const w = world.windAt(b.pos), wk = (1 - b.shelter * 0.9) * windK * (b.anchor ? 0.5 : 1);
    const wx = w[0] * 1.6 - b.vx * 0.5, wz = w[2] * 1.6 - b.vz * 0.5, wl = Math.hypot(wx, wz);
    const wf = (wx * fx + wz * fz) * wl * 0.0012 * wk, ws = (wx * sx + wz * sz) * wl * 0.005 * wk;
    af += clamp(wf, -1, 1); as += clamp(ws, -1.5, 1.5);
    ay += -clamp(ws, -1, 1) * 0.25;                       // the high prow blows off downwind
    b.heel = clamp(-ws * 1.6, -0.8, 0.8);
    // mooring lines
    if (b.anchor && !manual) {
      const A = b.anchor, dx = A.x - b.x, dz = A.z - b.z, k = A.k ?? 0.6;
      const ax = clamp(dx * k - b.vx * 0.8, -1.5, 1.5), az = clamp(dz * k - b.vz * 0.8, -1.5, 1.5);
      af += ax * fx + az * fz; as += (ax * sx + az * sz) * 3;
      ay += wrap(A.yaw - b.yaw) * 0.8 * (k / 0.6) - b.wy * 0.5;
    }
    // hull resistance
    const ice = W.state.ice > 0.2 && b.nearShore ? W.state.ice : 0;
    af -= dragF(vf) * (1 + ice * 3 + b.ground * 6);
    if (!b.auto && Math.abs(b.thr) < 0.05 && manual) af -= vf * 0.15;
    const lat = 2.2 + Math.abs(vs) * 1.5 + b.ground * 5;
    vs = (vs + as * dt) / (1 + lat * dt);
    vf += af * dt;
    b.wy = (b.wy + ay * dt) / (1 + (1.6 + b.ground * 3) * dt);
    // dynamic trim: bow lifts under way, hull heels out of a turn
    b.trimP = -clamp(af, -2, 3) * 0.25 - saturate(vf / 9) * 0.5 + (b === rider ? 0.25 : 0);
    b.trimR = b.heel + clamp(b.wy * vf * 0.12, -0.6, 0.6);
    b.ax = af; b.az = as;
    b.yaw = wrap(b.yaw + b.wy * dt);
    const nfx = Math.sin(b.yaw), nfz = Math.cos(b.yaw);
    // partial carry of momentum through the turn
    const ovx = fx * vf + sx * vs, ovz = fz * vf + sz * vs;
    b.vx = lerp(ovx, nfx * vf + nfz * vs, 0.7); b.vz = lerp(ovz, nfz * vf - nfx * vs, 0.7);
    b.x += b.vx * dt; b.z += b.vz * dt;
    b.speed = Math.hypot(b.vx, b.vz);
  }

  const PROBES = [[2.1, 0.35], [0.9, 0.7], [-0.4, 0.75], [-1.9, 0.5]];
  function collide(b) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const shallow = W.field.bedAt(b.x, b.z) > -6 || W.harbour.sdf(b.x, b.z) < 10;
    b.nearShore = shallow; b.ground = 0;
    if (!shallow && !b.nearSolid) return;
    for (const [a, r] of PROBES) {
      const px = b.x + fx * a, pz = b.z + fz * a;
      let nx = 0, nz = 0, push = 0;
      if (shallow) {
        const d = nav.depth(px, pz), need = a > 1.5 ? 0.12 : 0.22;
        if (d < need + 0.15) {
          b.ground = Math.max(b.ground, saturate((need + 0.15 - d) * 3));
          if (d < need) {
            const e = 1.0; let gx = nav.depth(px + e, pz) - nav.depth(px - e, pz), gz = nav.depth(px, pz + e) - nav.depth(px, pz - e);
            const gl = Math.hypot(gx, gz);
            if (gl > 1e-4) { nx = gx / gl; nz = gz / gl; push = Math.min(0.3, ((need - d) / Math.max(gl / (2 * e), 0.05)) * 0.5 + 0.01); }
            else { nx = -fx * Math.sign(a); nz = -fz * Math.sign(a); push = 0.05; }
          }
        }
      }
      if (b.nearSolid) {
        const p = [px, lvl - 0.2, pz];
        if (ctx.collision.resolve(p, r, 1.3, 0, 1)) { const dx = p[0] - px, dz = p[2] - pz, l = Math.hypot(dx, dz); if (l > 1e-5 && l < 3) { nx = dx / l; nz = dz / l; push = l; } }
      }
      if (push > 0) {
        b.x += nx * push; b.z += nz * push;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          b.vx -= nx * vn * 1.2; b.vz -= nz * vn * 1.2;
          b.wy += clamp((fz * nx - fx * nz) * -a * -vn * 0.08, -0.3, 0.3);
          if (vn < -1.5) { b.wp += a > 0 ? 0.3 : -0.3; knock(b, -vn); }
        }
      }
    }
  }
  function knock(b, s) {
    if (clock.time - (b.knockT ?? -9) < 1) return; b.knockT = clock.time;
    if (cfg.sound && b.dist < 60) events.emit('audio:play', { name: 'knock', position: b.pos.slice(), volume: clamp(s * 0.15, 0.1, 0.6) });
  }
  function separate() {
    for (let i = 0; i < boats.length; i++) {
      const A = boats[i];
      for (let j = i + 1; j < boats.length; j++) {
        const B = boats[j], dx = B.x - A.x, dz = B.z - A.z;
        if (dx * dx + dz * dz > 25) continue;
        const afx = Math.sin(A.yaw), afz = Math.cos(A.yaw), bfx = Math.sin(B.yaw), bfz = Math.cos(B.yaw);
        for (const oa of [-1.4, 0, 1.4]) for (const ob of [-1.4, 0, 1.4]) {
          const ex = dx + bfx * ob - afx * oa, ez = dz + bfz * ob - afz * oa, d = Math.hypot(ex, ez), r = (oa ? 0.6 : 0.8) + (ob ? 0.6 : 0.8);
          if (d >= r || d < 1e-4) continue;
          const nx = ex / d, nz = ez / d, p = (r - d) * 0.5;
          A.x -= nx * p; A.z -= nz * p; B.x += nx * p; B.z += nz * p;
          const vn = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
          if (vn < 0) { const imp = -vn * 0.6; A.vx -= nx * imp; A.vz -= nz * imp; B.vx += nx * imp; B.vz += nz * imp; A.wr += imp * 0.1; B.wr -= imp * 0.1; if (imp > 0.8) knock(A, imp * 2); }
        }
      }
    }
  }

  // ---------------- lanterns ----------------
  function lampTarget(b) {
    if (b.lamp !== null) return b.lamp ? 1 : 0;
    const w = world.weather;
    const gloom = Math.max(world.night, w.storm * 0.7, w.fog * 0.6, b.shelter);
    return smoothstep(0.25 + b.seed * 0.15, 0.5 + b.seed * 0.15, gloom);
  }

  // ---------------- presentation ----------------
  const _a = m4.create(), _b = m4.create(), _c = m4.create(), _p = [0, 0, 0], _r = [0, 0, 0];
  function basis(o, X, Y, T) { // columns from axes
    const Z = v3.cross(X, Y);
    o[0] = X[0]; o[1] = X[1]; o[2] = X[2]; o[3] = 0; o[4] = Y[0]; o[5] = Y[1]; o[6] = Y[2]; o[7] = 0; o[8] = Z[0]; o[9] = Z[1]; o[10] = Z[2]; o[11] = 0;
    o[12] = T[0]; o[13] = T[1]; o[14] = T[2]; o[15] = 1; return o;
  }
  function oarPose(b, sd, out) {
    const L = LAYOUT.lock;
    // stowed along the thwarts, blades forward
    const sT = [sd * 0.40, 0.235 + (sd > 0 ? 0.0 : 0.01), -0.72], sX = v3.norm([-sd * 0.1, 0.0, 1]);
    let T = sT, X = sX, feather = 0;
    if (b.oar > 0.001) {
      const ph = b.stroke * Math.PI * 2, dirn = b.thr < -0.05 ? -1 : 1;
      const amp = 0.25 + 0.4 * saturate(Math.max(Math.abs(b.thr), Math.abs(b.turn)));
      const act = saturate(Math.max(Math.abs(b.thr), Math.abs(b.turn)) * 3);
      const sweepA = Math.cos(ph) * amp * act * dirn - 0.1;
      const inW = Math.sin(ph);                                   // >0 during the drive
      const dip = lerp(0.2, lerp(0.17, 0.36, smoothstep(-0.3, 0.3, inW)), act);
      const dX = [sd * Math.cos(dip) * Math.cos(sweepA), -Math.sin(dip), Math.cos(dip) * Math.sin(sweepA)];
      const dT = [sd * L[0], L[1], L[2]];
      const k = smoothstep(0, 1, b.oar);
      T = v3.lerp(sT, dT, k); T[1] += Math.sin(k * Math.PI) * 0.35;
      X = v3.norm(v3.lerp(sX, dX, k));
      feather = k * smoothstep(-0.2, 0.4, inW) * act * 1.35;
    }
    let Y = v3.norm(v3.mad([0, 1, 0], X, -X[1]));
    if (feather) { const Z = v3.cross(X, Y); Y = v3.add(v3.scale(Y, Math.cos(feather)), v3.scale(Z, Math.sin(feather))); }
    basis(out, X, Y, T);
    return [T, X];
  }
  function pose(b, dt) {
    _p[0] = b.x; _p[1] = b.y; _p[2] = b.z; _r[0] = b.pitch; _r[1] = b.yaw; _r[2] = b.roll;
    m4.compose(_p, _r, 1, b.M);
    b.pos[0] = b.x; b.pos[1] = b.y; b.pos[2] = b.z;
    const h = b.hull; h.x = b.x; h.y = b.y; h.z = b.z; h.yaw = b.yaw; h.pitch = b.pitch; h.roll = b.roll;
    batch.setMatrix(b.slot, b.M);
    const t = clock.time;
    b.flick = 1 + 0.07 * Math.sin(t * 9.1 + b.seed * 50) + 0.05 * Math.sin(t * 15.7 + b.seed * 20) + 0.04 * Math.sin(t * 3.3 + b.seed * 70);
    const g = b.glow * b.flick;
    batch.setParams(b.slot, g, b.livery, b.seed, b.shelter);

    // pendulum
    const H = LAYOUT.hook;
    if (b.dist < 150 || dt === 0) {
      if (dt > 0) {
        const w0 = 5.2, tx = -b.pitch + clamp(b.ax * 0.08, -0.3, 0.3) + Math.sin(t * 1.7 + b.seed * 9) * 0.03, tz = -b.roll - clamp(b.az * 0.1, -0.3, 0.3) + Math.sin(t * 1.3 + b.seed * 5) * 0.04;
        b.sw[2] += ((tx - b.sw[0]) * w0 * w0 - b.sw[2] * 1.2) * dt; b.sw[3] += ((tz - b.sw[1]) * w0 * w0 - b.sw[3] * 1.2) * dt;
        b.sw[0] = clamp(b.sw[0] + b.sw[2] * dt, -0.6, 0.6); b.sw[1] = clamp(b.sw[1] + b.sw[3] * dt, -0.6, 0.6);
      } else if (!b.posed) { b.sw[0] = -b.pitch; b.sw[1] = -b.roll; }
      m4.compose(H, [b.sw[0], 0, b.sw[1]], 1, _a); m4.compose([-H[0], -H[1], -H[2]], 0, 1, _b);
      m4.multiply(_a, _b, _c); bones.set(b.slot * NB + 1, _c);
      b.lampW = m4.transformPoint(b.M, m4.transformPoint(_c, LAYOUT.lamp));
      if (b.oar > 0 || !b.oarSet) {
        const [T, X] = oarPose(b, 1, _a); bones.set(b.slot * NB + 2, _a);
        b.blade = [T[0] + X[0] * 1.5, T[1] + X[1] * 1.5, T[2] + X[2] * 1.5];
        oarPose(b, -1, _a); bones.set(b.slot * NB + 3, _a);
        b.oarSet = b.oar === 0;
      }
    } else b.lampW = m4.transformPoint(b.M, LAYOUT.lamp);
    b.posed = true;

    const L = b.light, on = g > 0.01;
    L.enabled = on;
    if (on) {
      L.position[0] = b.lampW[0]; L.position[1] = b.lampW[1] - 0.05; L.position[2] = b.lampW[2];
      L.intensity = cfg.lantern * g;
      const q = b.glint, k = cfg.lantern * g;
      q.x = b.lampW[0]; q.y = b.lampW[1]; q.z = b.lampW[2]; q.r = WARM[0] * k; q.g = WARM[1] * k; q.b = WARM[2] * k;
    }
  }

  // ---------------- per-frame ----------------
  const fleets = new Set();
  const near = [];
  let frame = 0;
  function update(dt, snap) {
    frame++;
    const cp = camera.position, t = clock.time;
    ambient(dt, snap);
    for (const F of fleets) {
      let s = 0, n = 0; for (const b of F.boats) if (b.auto && !b.dead) { s += b.auto.s + b.auto.back; n++; }
      if (!n) { fleets.delete(F); continue; } F.s = s / n;
    }
    for (let i = boats.length - 1; i >= 0; i--) {
      const b = boats[i];
      b.dist = Math.hypot(b.x - cp[0], b.y - cp[1], b.z - cp[2]);
      const lt = lampTarget(b);
      b.glow = snap ? lt : damp(b.glow, lt, 2.5, dt); if (Math.abs(b.glow - lt) < 0.003) b.glow = lt;
      if (b.item) b.item.state.lit = lt > 0.5;
      if (snap) { settle(b); pose(b, 0); }
      if (dt <= 0) continue;
      // level of simulation detail
      const every = b === rider || b.dist < 120 ? 1 : b.dist < 400 ? 3 : b.auto || b.speed > 0.2 ? 6 : 20;
      b.acc += dt;
      if ((frame + b.tick) % every !== 0) continue;
      const h = Math.min(b.acc, 0.5); b.acc = 0;
      b.shelter = W.harbour.shelter(b.x, b.z);
      if (b.steerT >= 0 && b !== rider && t - b.steerT > 5) { b.steerT = -1; b.cmdT = b.cmdR = 0; }
      if ((frame + b.tick) % (b.moored ? 90 : 10) === 0 || b.nearSolid === undefined || b === rider) b.nearSolid = !!ctx.collision && ctx.collision.query([b.x - 4, lvl - 0.3, b.z - 4], [b.x + 4, lvl + 1.2, b.z + 4], 1, scratch).length > 0;
      const steps = Math.ceil(h / 0.05);
      for (let k = 0; k < steps; k++) { drive(b, h / steps); if (!(b.auto && !b.nearShore && b.dist > 200)) collide(b); }
      if (b.dist < 400 || b === rider) { sample(b, h); buoy(b, h, t); }
      else { b.y = waterY(b.x, b.z); b.pitch = b.roll = 0; }

      // oars
      const row = cfg.oars && (b.rowing ?? (b === rider && !b.auto));
      b.oar = clamp(b.oar + (row ? h : -h) * 0.8, 0, 1);
      if (b.oar > 0.5) {
        const act = Math.max(Math.abs(b.thr), Math.abs(b.turn), b.auto ? 0.6 : 0);
        if (act > 0.05) {
          const prev = b.stroke; b.stroke = (b.stroke + h / 1.7) % 1;
          if (b.stroke < prev && b.blade && b.dist < 60) {
            for (const sd of [1, -1]) { const p = m4.transformPoint(b.M, [b.blade[0] * sd, 0, b.blade[2]]); W.sim.impulse(p[0], p[2], 0.4, 0.02, 0.25); }
            if (cfg.sound && !gp()) events.emit('audio:play', { name: 'oars', position: b.pos.slice(), volume: 0.4 });
          }
        }
      }
      // lapping against an idle hull
      if (b.dist < 35 && b.speed < 0.4 && (b.lapT -= h) < 0) {
        b.lapT = 1.5 + Math.random() * 2.5;
        const a = (Math.random() - 0.5) * 3.5, sd = Math.random() < 0.5 ? 1 : -1, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        W.sim.impulse(b.x + fx * a + fz * sd * 0.8, b.z + fz * a - fx * sd * 0.8, 0.5, 0.004 + Math.min(0.01, Math.abs(b.wr) * 0.1), 0);
      }
      // housekeeping for strays
      if (b !== rider && !b.auto) {
        b.idle += h;
        if (b.temp && b.idle > (b.linger ?? 90) && b.dist > 250) { remove(b); continue; }
        if (b.home && !b.moored && b.idle > 120 && b.dist > 200 && Math.hypot(b.home.x - cp[0], b.home.z - cp[2]) > 200) moorAt(b, b.home);
      }
      pose(b, h);
    }
    if (dt > 0) separate();

    // feed the water renderer
    near.length = 0;
    for (const b of boats) if (b.dist < 130) near.push(b);
    near.sort((a, b) => a.dist - b.dist);
    W.hulls.length = 0;
    for (let i = 0; i < Math.min(NHULLS, near.length); i++) W.hulls.push(near[i].hull);
    W.glints.length = 0;
    let nh = 0;
    for (const b of boats) {
      if (b.glow <= 0.01) continue;
      if (b.dist < 700) { b.glint.d = b.dist * 0.5; W.glints.push(b.glint); }
      halo.set(nh++, b.lampW, b.glow * b.flick);
    }
    halo.commit(nh);
    updateRopes();
  }
  const scratch = [];

  // ---------------- moorings ----------------
  const lines = [];
  function moorAt(b, s) {
    b.x = s.x; b.z = s.z; b.yaw = s.yaw; b.vx = b.vz = b.wy = 0; b.auto = null;
    b.home = s; b.anchor = { x: s.x, z: s.z, yaw: s.yaw, k: s.tie && !s.stake ? 1.5 : 0.8 }; b.moored = true; b.state = 'moored'; b.place = s.place;
    settle(b); pose(b, 0);
  }
  function setupMoorings() {
    for (const b of boats.slice()) if (b.home && b !== rider) remove(b);
    nav.reset(); crossing = null;
    moor = findMoorings(ctx, W, nav);
    lines.length = 0; let ns = 0;
    const count = {};
    for (const s of moor.spots) {
      count[s.place] = (count[s.place] || 0) + 1;
      const b = spawn(s.x, s.z, s.yaw, { id: `boat_${s.place}_${count[s.place]}`, place: s.place });
      if (!b) break;
      moorAt(b, s);
      if (s.tie && lines.length < 16) {
        let tie = s.tie;
        if (s.stake) { stakes.setTransform(ns, [tie[0], lvl + Math.max(0, (s.ground - lvl) - 0.3), tie[2]], b.seed * 6); stakes.setParams(ns++, 0, 0, b.seed, 0); tie = [tie[0] + 0.03, lvl + Math.max(0, (s.ground - lvl) - 0.3) + 0.76, tie[2]]; }
        // make fast at the bow, or on the gunwale when lying alongside
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = tie[0] - s.x, rz = tie[2] - s.z, al = rx * fx + rz * fz, sd = rx * fz - rz * fx;
        let at = LAYOUT.painter;
        if (Math.abs(sd) > Math.abs(al) * 0.8) { const t = clamp(0.5 + (al + 1.2) / 4.6, 0.1, 0.85), q = hullPoint(t, 1); at = [Math.sign(sd) * q[0], q[1] + 0.03, q[2]]; }
        lines.push({ b, tie, at });
      }
    }
    stakes.setCount(ns);
    for (const b of boats) if (b.auto?.route.name === 'boat_crossing') b.auto.route = crossingRoute();
  }
  function updateRopes() {
    let n = 0;
    for (const { b, tie, at } of lines) {
      if (b.dead || !b.moored || b.dist > 130) continue;
      const a = m4.transformPoint(b.M, at);
      const d = v3.sub(tie, a), L = v3.len(d); if (L < 0.1 || L > 14) continue;
      const Z = v3.scale(d, 1 / L), X = v3.norm(v3.cross([0, 1, 0], Z)), Y = v3.cross(Z, X), sag = clamp(L * 0.8, 0.5, 3.5);
      _a.set([X[0], X[1], X[2], 0, Y[0] * sag, Y[1] * sag, Y[2] * sag, 0, d[0], d[1], d[2], 0, a[0], a[1], a[2], 1]);
      ropes.setMatrix(n, _a); ropes.setParams(n++, 0, 0, 0.3, b.shelter);
    }
    ropes.setCount(n);
  }

  // ---------------- boarding ----------------
  let gpDrives = false, handing = false;
  const gp = () => { const g = ctx.services.get('gameplay'); return g && !g.placeholder && !g.fallback ? g : null; };
  function board(id) {
    const b = get(id); if (!b || b.dead) return false;
    if (rider === b) {
      // a controller re-boarding the same hull may release it in the same tick
      if (handing || aboard === b.id) { reboard = b; queueMicrotask(() => { reboard = null; }); }
      return true;
    }
    if (rider) leave(rider.id);
    rider = b; b.moored = false; b.anchor = null; b.load = 0.04; b.idle = 0;
    if (!b.auto) { b.state = 'ridden'; if (cfg.assist) planCastOff(b); }
    b.cmdT = b.cmdR = 0; b.steerT = -1;
    b.vy -= 0.25; b.wr += (Math.random() < 0.5 ? -1 : 1) * 0.35;
    if (b.item) { b.item.state.boarded = true; b.item.enabled = false; }
    gpDrives = handing;
    events.emit('boat:boarded', { id: b.id });
    return true;
  }
  function leave(id) {
    const b = id === undefined || id === null ? rider : get(id);
    if (!b || b !== rider) return false;
    if (reboard === b) { reboard = null; return true; }
    rider = null; b.castOff = null; b.load = 0; b.cmdT = b.cmdR = 0; b.steerT = -1; b.idle = 0; b.wr += 0.3; b.vy += 0.1;
    if (!b.auto) { b.state = 'idle'; b.anchor = null; b.drift = true; }
    if (b.item) { b.item.state.boarded = false; b.item.enabled = true; }
    if (fallback.on) stopFallback();
    events.emit('boat:left', { id: b.id });
    return true;
  }
  function use(b, c = {}) {
    if (c.source && c.source !== 'player') return false;
    if (rider === b) return leave(b.id);
    const g = gp();
    handing = true;
    const ok = board(b.id);
    if (ok && g && typeof g.board === 'function') {
      try { if (g.player?.boat !== b.id && !gpAboard(b)) g.board(b.id); } catch (e) { console.warn('[water] gameplay.board failed', e); }
    } else if (ok && !g && !ctx.isCapture) { gpDrives = false; startFallback(); }
    handing = false;
    return ok;
  }
  let aboard = null;
  const gpAboard = (b) => aboard === b.id;
  events.on('gameplay:boat', (e) => {
    if (!e) return;
    if (e.aboard) { aboard = e.id; gpDrives = true; const b = get(e.id); if (b && rider !== b) { handing = true; board(b.id); handing = false; } }
    else if (aboard === e.id) aboard = null;
  });

  function steer(id, o, turnArg) {
    if (id && typeof id === 'object' && id.id === undefined && o === undefined) { o = id; id = null; }
    const b = get(id); if (!b) return false;
    if (typeof o === 'number') o = { throttle: o, turn: turnArg };
    o = o || {};
    const th = clamp(+(o.throttle ?? o.forward ?? o.thrust ?? o.speed ?? 0) || 0, -1, 1), tu = clamp(+(o.turn ?? o.steer ?? o.yaw ?? 0) || 0, -1, 1);
    if (b.auto) {
      // a passenger taking the oars assumes command
      if (Math.abs(th) < 0.3 && Math.abs(tu) < 0.3) return true;
      if (b.auto.locked) return false;
      b.auto = null; b.fleet = null; b.state = b === rider ? 'ridden' : 'idle';
      if (b.berth) { b.berth.taken = null; b.berth = null; }
    }
    b.cmdT = th; b.cmdR = tu;
    if (b !== rider) { b.steerT = clock.time; if (th || tu) { b.anchor = null; b.moored = false; b.idle = 0; } }
    return true;
  }

  // minimal helm for when no gameplay module is present
  const fallback = { on: false, prev: null, look: 0, pitch: -0.05 };
  ctx.registerController('water_boat', {
    update(dt, cam, input) {
      const b = rider; if (!b) return stopFallback();
      const m = input.mouse;
      if (m.locked || m.buttons & 3) { fallback.look = clamp(fallback.look - m.dx * 0.003, -2.6, 2.6); fallback.pitch = clamp(fallback.pitch - m.dy * 0.003, -1.2, 1.2); }
      const th = ((input.down('KeyW', 'ArrowUp') ? 1 : 0) - (input.down('KeyS', 'ArrowDown') ? 1 : 0)) * (input.down('ShiftLeft') ? 1 : 0.75);
      const tu = (input.down('KeyD', 'ArrowRight') ? 1 : 0) - (input.down('KeyA', 'ArrowLeft') ? 1 : 0);
      steer(b.id, { throttle: th, turn: tu });
      const p = getPose(b.id); cam.position = p.view; cam.yaw = b.yaw + Math.PI + fallback.look; cam.pitch = fallback.pitch; cam.roll = clamp(b.roll, -0.15, 0.15) * 0.5;
    },
    exit() { fallback.on = false; },
  });
  function startFallback() { fallback.prev = ctx.engine.activeController?.name || null; fallback.look = 0; ctx.setController('water_boat'); fallback.on = true; }
  function stopFallback() { if (!fallback.on) return; fallback.on = false; camera.roll = 0; ctx.setController(fallback.prev); }
  ctx.input.on('keydown', (e) => {
    if (e.code !== 'KeyE' || gp() || ctx.isCapture) return;
    if (fallback.on) { leave(); return true; }
    const c = camera.position; let best = null, bd = 8;
    for (const b of boats) { const d = Math.hypot(b.x - c[0], b.y - c[1], b.z - c[2]); if (d < bd) { bd = d; best = b; } }
    if (best) { use(best); return true; }
  });

  // ---------------- launching ----------------
  function takeBerth(rt) {
    const list = rt.harbour ? moor.spare : rt.name === 'boat_crossing' ? moor.outer : null;
    if (!list) return null;
    const s = list.find((q) => !q.taken); return s || null;
  }
  function launchOn(rt, o = {}, extra = {}) {
    const s0 = clamp(+(o.startAt ?? o.t ?? o.progress ?? 0) || 0, 0, 1) * rt.nominal;
    let s = s0 - (extra.back || 0);
    if (!rt.closed) s = clamp(s, 0, rt.length);
    const speed = clamp(+(o.speed ?? cfg.speed) || cfg.speed, 0.2, 40);
    let b = o.boat !== undefined ? get(o.boat) : null;
    const lat = extra.lat ?? o.offset ?? 0;
    if (b) { const q = rt.nearest(b.x, b.z); s = o.startAt !== undefined ? s : q.s; b.moored = false; b.anchor = null; }
    else {
      rt.at(s, tmpA);
      const k = rt.name === 'boat_crossing' ? (smoothstep(0, 60, s) * 0.7 + 0.3) * smoothstep(20, 160, rt.nominal - s) : 1;
      const l0 = rt.limit(s, lat * k), x = tmpA[0] + tmpA[3] * l0, z = tmpA[1] - tmpA[2] * l0;
      b = spawn(x, z, Math.atan2(tmpA[2], tmpA[3]), { id: o.id, lantern: o.lantern, temp: o.persist !== true, livery: o.livery, oars: o.oars, cargo: o.cargo, interact: o.interact });
      if (!b) return null;
      if (s0 > 0 || o.moving) { b.vx = tmpA[2] * speed; b.vz = tmpA[3] * speed; b.speed = speed; b.wake.vel = [b.vx, b.vz]; b.wake.speed = speed; b.wake.dir = [tmpA[2], tmpA[3]]; b.wake.trail = Math.min(s, 25 + speed * 14); b.wake.k = smoothstep(0.15, 2.5, speed); }
    }
    let berth = o.dock === false ? null : takeBerth(rt);
    if (!berth && rt.harbour && o.dock !== false && o.endAt === undefined) { berth = moor.outer.find((q) => !q.taken) || null; if (berth) o = { ...o, overflow: true }; }
    if (berth) { berth.taken = b; b.berth = berth; }
    b.auto = { route: rt, s, prevS: s, laps: 0, speed, lat, back: extra.back || 0, wander: extra.wander ?? 0, want: speed, yawRate: 0, berth, end: berth ? rt.length : (o.endAt !== undefined ? clamp(o.endAt, 0, 1) * rt.nominal : undefined), linger: o.linger, locked: !!o.locked, onArrive: o.onArrive };
    if (o.overflow) b.auto.end = rt.nominal;
    if (o.endAt !== undefined && berth) { berth.taken = null; b.berth = b.auto.berth = null; b.auto.end = clamp(o.endAt, 0, 1) * rt.nominal; }
    b.state = 'sailing'; b.fleet = extra.fleet || null;
    pose(b, 0);
    return b;
  }
  function launch(route, o = {}) {
    if (route && typeof route === 'object' && !Array.isArray(route) && !(route instanceof Route) && !route.points && !route.path) { o = route; route = o.route; }
    o = o || {};
    const rt = resolveRoute(route, o); if (!rt) return null;
    const b = launchOn(rt, o);
    if (b) events.emit('boat:launched', { id: b.id, route: rt.name });
    return b ? b.id : null;
  }
  function fleet(n = 8, route = 'boat_crossing', o = {}) {
    if (typeof n === 'object' && n) { o = n; n = o.n ?? o.count ?? 8; route = o.route; }
    else if (typeof n === 'string' && isNaN(+n)) { o = route && typeof route === 'object' && !Array.isArray(route) ? route : o; route = n; n = o.n ?? o.count ?? 8; }
    if (route && typeof route === 'object' && !Array.isArray(route) && !route.points && !route.path) { o = route; route = o.route; }
    o = { lantern: true, ...(o || {}) };
    n = clamp(Math.round(+n || 8), 1, 32);
    const rt = resolveRoute(route, o);
    const ids = [];
    if (!rt) return ids;
    // repeated calls replace earlier fleets that nobody is riding, unless asked to keep them
    if (!o.keep) for (const b of boats.slice()) if (b.fleetId && b !== rider && (o.replace !== false)) remove(b);
    const F = { id: 'fleet_' + seq++, boats: [], s: 0 };
    const gap = o.spacing ?? 9, spread = o.spread ?? 7;
    let s0 = clamp(+(o.startAt ?? 0) || 0, 0, 1);
    const rows = Math.ceil((n - 1) / 2), len = rows * gap;
    // keep the whole flotilla on the water at the start of the route
    if (!rt.closed && s0 * rt.nominal < len) s0 = Math.min(1, len / rt.nominal);
    F.s = s0 * rt.nominal;
    const fr = rng(F.id);
    for (let i = 0; i < n; i++) {
      const row = Math.ceil(i / 2), side = i === 0 ? 0 : i % 2 ? 1 : -1;
      const back = i === 0 ? 0 : row * gap + (side > 0 ? 0 : gap * 0.45) + fr.range(-1.5, 1.5);
      const lat = side * (spread * (0.55 + 0.45 * ((row % 3) / 2)) + fr.range(-1, 1.5));
      const b = launchOn(rt, { ...o, id: undefined, startAt: s0, moving: (o.startAt ?? 0) > 0, livery: o.livery ?? (i * 5 + 1) % 6 }, { back, lat: lat + (o.offset || 0), fleet: F, wander: 0.8 });
      if (!b) break;
      b.fleetId = F.id; b.ambient = !!o.ambient; F.boats.push(b); ids.push(b.id);
    }
    if (F.boats.length) fleets.add(F);
    Object.defineProperties(ids, {
      id: { value: F.id }, ids: { value: ids.slice() },
      release: { value: () => { for (const b of F.boats) if (b !== rider) remove(b); } },
      remove: { value: () => ids.release() },
    });
    events.emit('boat:fleet', { id: F.id, ids: ids.slice(), route: rt.name });
    return ids;
  }
  function clear(all = false) { for (const b of boats.slice()) if (b !== rider && (all || b.temp || b.fleetId)) remove(b); }

  // an unhurried evening procession, off to one side of the surveyed line
  let ambT = 0, ambDone = false;
  function ambient(dt, snap) {
    if (!cfg.ambient) return;
    ambT -= dt; if (ambT > 0 && !snap) return; ambT = 5;
    const h = world.hour, on = h > 19.5 || h < 0.5;
    const live = boats.some((b) => b.ambient);
    if (snap && live) for (const b of boats.slice()) if (b.ambient && b !== rider) remove(b);
    if (!on) { ambDone = false; return; }
    if ((live && !snap) || (ambDone && !snap) || world.weather.storm > 0.6) return;
    if (boats.some((b) => b.fleetId && !b.ambient)) return;
    const u = ((h < 12 ? h + 24 : h) - 19.5) / 5;
    ambDone = true;
    fleet(7, 'boat_crossing', { startAt: snap || u > 0.05 ? 0.15 + ((u * 3) % 1) * 0.6 : 0.05, ambient: true, offset: 28, speed: 3.5, lantern: true });
  }

  // ---------------- queries ----------------
  function getPose(id) {
    const b = get(id); if (!b) return null;
    const M = b.M, seat = m4.transformPoint(M, LAYOUT.seat);
    return {
      id: b.id, position: [b.x, b.y, b.z], yaw: b.yaw, pitch: b.pitch, roll: b.roll,
      forward: [M[8], M[9], M[10]], up: [M[4], M[5], M[6]], right: [-M[0], -M[1], -M[2]],
      velocity: [b.vx, b.vy, b.vz], speed: b.speed,
      seat, bow: m4.transformPoint(M, LAYOUT.bow), lantern: b.lampW.slice(),
      view: m4.transformPoint(M, [LAYOUT.seat[0], LAYOUT.seat[1] + 1.0, LAYOUT.seat[2]]),
      matrix: M, state: b.state, lit: b.glow > 0.5, boarded: rider === b,
      progress: b.auto ? b.auto.s / b.auto.route.nominal : b.state === 'arrived' ? 1 : 0,
    };
  }
  const info = (b) => ({ id: b.id, position: [b.x, b.y, b.z], yaw: b.yaw, state: b.state, place: b.place, moored: !!b.moored, boarded: rider === b, lit: b.glow > 0.5, speed: b.speed, fleet: b.fleetId || null, route: b.auto?.route.name || null });

  const api = {
    list: (f) => boats.filter((b) => !f || Object.entries(f).every(([k, v]) => info(b)[k] === v)).map(info),
    get: (id) => { const b = get(id); return b ? info(b) : null; },
    getPose, board, leave, steer, launch, fleet,
    get current() { return rider ? rider.id : null; },
    get boarded() { return rider ? rider.id : null; },
    count: () => boats.length,
    nearest(p, r = Infinity) { p = toVec(p) || camera.position; let best = null, bd = r; for (const b of boats) { const d = Math.hypot(b.x - p[0], b.z - p[2]); if (d < bd) { bd = d; best = b; } } return best ? best.id : null; },
    /** Place a free boat. spawn({position, yaw, lantern, id, persist}) */
    spawn(o = {}, yaw) {
      const p = toVec(o.position ?? o.pos ?? o); if (!p) return null;
      const opt = Array.isArray(o) ? { yaw } : o;
      const b = spawn(p[0], p[2], opt.yaw ?? 0, { ...opt, temp: opt.persist !== true }); if (!b) return null;
      if (opt.anchor !== false) b.anchor = { x: b.x, z: b.z, yaw: b.yaw, k: 0.4 };
      return b.id;
    },
    remove: (id) => { const b = get(id); if (b) remove(b); return !!b; },
    clear,
    stop(id) { const b = get(id); if (!b) return false; b.auto = null; b.fleet = null; b.cmdT = b.cmdR = 0; b.state = b === rider ? 'ridden' : 'idle'; return true; },
    setSpeed(id, v) { const b = get(id); if (b?.auto) b.auto.speed = clamp(+v || 0, 0, 40); },
    setLantern(id, on) { const b = get(id); if (b) { b.lamp = on === null || on === undefined || on === 'auto' ? null : !!on; if (clock.dt === 0) { b.glow = lampTarget(b); pose(b, 0); } } },
    setPose(id, o = {}) {
      const b = get(id); if (!b) return false; const p = toVec(o.position ?? o);
      if (p) { b.x = p[0]; b.z = p[2]; } if (o.yaw !== undefined) b.yaw = o.yaw;
      b.vx = b.vz = b.wy = 0; if (b.anchor) b.anchor = { x: b.x, z: b.z, yaw: b.yaw, k: 0.5 };
      if (b.auto) b.auto.s = b.auto.route.nearest(b.x, b.z).s;
      settle(b); pose(b, 0); return true;
    },
    /** Seats in world space, in the shared seat format (pos on the floor below the sitter). */
    getSeats(id) { const b = get(id); if (!b) return []; return LAYOUT.seats.map((s) => ({ pos: m4.transformPoint(b.M, [s[0], LAYOUT.floor, s[2]]), yaw: b.yaw, kind: 'bench', height: s[1] - LAYOUT.floor })); },
    impulse(id, v) { const b = get(id); v = toVec(v); if (!b || !v) return; b.vx += v[0]; b.vz += v[2]; b.vy += v[1] * 0.5; b.wr += 0.3; },
    route(name = 'boat_crossing') { const r = resolveRoute(name); return r && { length: r.nominal, total: r.length, at: (u) => { const q = r.at(u * r.nominal); return { position: [q[0], lvl, q[1]], forward: [q[2], 0, q[3]], yaw: Math.atan2(q[2], q[3]) }; } }; },
    moorings: () => moor.spots.map((s) => ({ place: s.place, position: [s.x, lvl, s.z], yaw: s.yaw })),
    settings: cfg,
    size: { length: HULL.half * 2, beam: HULL.beam * 2 },
  };

  events.on('boat:launch', (e = {}) => { const id = launch(e.route, e); try { e.boatId = id; } catch {} });
  events.on('boats:fleet', (e = {}) => fleet(e.n ?? e.count ?? 8, e.route, e));
  events.on('boats:clear', () => clear());

  setupMoorings();
  W.hooks.push(update);
  ctx.stats('boats', () => boats.length);
  return { api, boats, start: setupMoorings, tris, nav, get moor() { return moor; }, cfg };
}

// Soft halo around each lantern; keeps distant flotillas legible and feeds the reflection glitter.
async function createHalo(ctx, cap) {
  const sh = await ctx.renderer.createShader({
    name: 'water_halo',
    vertex: `fn customVertex(v: ptr<function, VertexData>) {
      let c = (*v).origin; let toC = view.camPos.xyz - c; let d = length(toC); let V = toC / max(d, 1e-3);
      let px = d * 2.0 * view.camFwd.w * view.viewport.w;
      let r = max(0.7, px * 6.0);
      let q = (*v).localPos.xy;
      (*v).worldPos = c + V * min(0.25, d * 0.5) + (view.camRight.xyz * q.x + view.camUp.xyz * q.y) * r;
      (*v).user = vec2f(0.7 / r, d);
    }`,
    surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}`,
    shade: `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
      let r = length(si.uv); if (r > 1.0) { discard; }
      let k = si.user.x; let d = si.user.y;
      let core = exp(-r * r * 40.0); let wide = exp(-r * 5.0) * (1.0 - r);
      let far = smoothstep(8.0, 90.0, d);
      let mist = 1.0 + world.weather.w * 1.5 + world.weather3.w;
      var e = (core * mix(0.12, 3.2, far) + wide * 0.09 * mist * mix(1.0, 3.0, far)) * si.instParams.x;
      e *= mix(1.0, 0.6, 1.0 - k) * smoothstep(0.5, 2.5, d);
      var c = vec3f(1.0, 0.52, 0.18) * e;
      if (world.render.y > 0.5) { c *= mix(fogEval(view.camPos.xyz, si.instOrigin).a, 1.0, 0.25); }
      return vec4f(c, 0.0);
    }`,
  });
  ctx.materials.register('water_halo', { shader: sh, renderClass: 'additive', unlit: true, doubleSided: true, castShadow: false });
  const b = ctx.mesh(4); b.material('water_halo');
  b.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
  const batch = ctx.scene.addInstances(b, { name: 'water.halos', capacity: cap, count: 0, dynamic: true, castShadow: false, boundsPadding: 6 });
  return { set(i, p, k) { batch.setPosition(i, p[0], p[1], p[2]); batch.setParams(i, k, 0, 0, 0); }, commit(n) { batch.setCount(n); } };
}
