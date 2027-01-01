import { SLOW_KEY } from './keymap.js';
// EXPLORE: first-person walking, swimming, boating, stair assist and NPC following.
import { clamp, saturate, damp, dampAngle, lerp, v3, m4, camYawTo, camToPlanYaw, planToCamYaw, wrapAngle, smoothstep, call, has } from './util.js';

const EYE = 1.62, HEIGHT = 1.78, RADIUS = 0.3, STEP = 0.48;
const WOOD_KINDS = new Set(['dorm', 'study', 'library', 'office', 'quarters', 'staff', 'attic', 'common', 'belfry']);

export function createWalker(G) {
  const { ctx, svc, phys, input } = G, cam = ctx.camera, P = ctx.plan, W = ctx.world, T = ctx.terrain;
  const body = { position: [0, 0, 0], velocity: [0, 0, 0], radius: RADIUS, height: HEIGHT, onGround: false, ground: null, platformYaw: 0 };
  const S = {
    body, yaw: 0, pitch: 0, state: 'walk', // walk | swim | boat | ride | follow
    eye: EYE, crouch: 0, stepOffset: 0, bobPhase: 0, bobAmp: 0, dip: 0, dipV: 0, roll: 0, fovKick: 0,
    airTime: 0, fallFrom: 0, lastSafe: null, safeT: 0, surface: 'stone', foot: 0, jumpQueued: false,
    diving: false, swimT: 0, strokeT: 0, boat: null, ride: null, follow: null, wake: null, placed: false,
    settings: { bob: 1, walkSpeed: 3.0, runSpeed: 6.4, fov: 62 },
    lastCam: null,
  };

  // ------------------------------------------------------------ surfaces
  const woodStairs = P.stairs.filter((s) => s.kind === 'wooden');
  function surfaceAt(p, col) {
    let tag = String(col?.surface || col?.userData?.surface || col?.userData?.material || col?.material || col?.tag || '').toLowerCase();
    // tags that merely name the owning room say nothing about the material
    if (/^(int|halls|shell|interiors):/.test(tag) && !col.surface && !col.userData?.surface) tag = '';
    const room = P.roomAt(p[0], p[1] + 0.8, p[2]);
    const indoors = room && !room.outdoor;
    if (!indoors) {
      const wc = svc.water.column(p[0], p[1], p[2]);
      if (wc && wc.surface > p[1] + 0.04) return 'water';
      if (W.effectiveSnow > 0.35 && !phys.raycast([p[0], p[1] + 2, p[2]], [0, 1, 0], 30, { terrain: false })) return 'snow';
    }
    if (/carpet|rug|cloth/.test(tag)) return 'carpet';
    if (/wood|plank|timber|oak|deck|pier|jetty|dock|board|table|bench/.test(tag)) return 'wood';
    if (/grass|lawn|turf|moss/.test(tag)) return 'grass';
    if (/gravel|dirt|earth|soil|path/.test(tag)) return 'gravel';
    if (/snow/.test(tag)) return 'snow';
    if (/stone|marble|flag|cobble|rock|brick/.test(tag)) return 'stone';
    if (room) {
      if (room.outdoor) return 'stone';
      if (col && (col.type === 'ramp' || p[1] > room.y + 0.3)) {
        for (const s of woodStairs) {
          const lo = Math.min(s.from[1], s.to[1]), hi = Math.max(s.from[1], s.to[1]);
          if (p[1] > lo - 0.5 && p[1] < hi + 0.5 && P.geom.segDist(p[0], p[2], s.from[0], s.from[2], s.to[0], s.to[2]) < 6) return 'wood';
        }
      }
      if (room.house === 'gryffindor' && room.kind === 'common') return 'carpet';
      if (room.house === 'slytherin' || room.house === 'ravenclaw' || room.tags.includes('dungeon')) return 'stone';
      if (room.house === 'hufflepuff' || room.id.startsWith('hufflepuff')) return 'wood';
      if (room.id === 'ror_fireside_lounge') return 'carpet';
      if (room.id === 'ror_secret_library' || room.id === 'divination_classroom') return 'wood';
      if (room.id === 'classroom_eleven') return 'grass';
      return WOOD_KINDS.has(room.kind) && !room.underground ? 'wood' : 'stone';
    }
    if (col || S.onProvided) return 'stone';
    if (p[1] < T.heightAt(p[0], p[2]) - 2) return 'stone';
    for (const c of P.courtyards) if (Math.hypot(p[0] - c.center[0], p[2] - c.center[1]) < c.radius) return c.tags.includes('garden') ? 'grass' : 'stone';
    const m = T.masksAt(p[0], p[2]);
    if (m.building > 0.5 || m.rock > 0.5) return 'stone';
    if (m.path > 0.4 || m.shore > 0.5) return 'gravel';
    return 'grass';
  }

  function footstep(strength = 1) {
    const p = body.position;
    S.surface = surfaceAt(p, body.ground);
    S.foot ^= 1;
    const r = [Math.cos(S.yaw), 0, -Math.sin(S.yaw)], side = S.foot ? 0.13 : -0.13;
    const at = [p[0] + r[0] * side, p[1], p[2] + r[2] * side];
    const vol = (0.55 + 0.45 * strength) * (S.crouch > 0.5 ? 0.45 : 1);
    svc.audio.play('footstep_' + S.surface, { volume: vol, pan: S.foot ? 0.12 : -0.12, self: true, wet: W.effectiveWetness });
    if (S.surface === 'snow') {
      const yaw = camToPlanYaw(S.yaw), atm = svc.get('atmosphere');
      if (svc.listened('surface:footprint')) ctx.events.emit('surface:footprint', { position: at, yaw, size: 1, foot: S.foot ? 'right' : 'left', source: 'player' });
      else if (has(atm, 'addFootprint')) call(atm, 'addFootprint', at, yaw, 1);
      else ctx.events.emit('surface:footprint', { position: at, yaw, size: 1 });
    } else if (S.surface === 'water') svc.water.disturb([at[0], svc.water.height(at[0], at[2]), at[2]], 0.6, 0.25);
  }

  // ------------------------------------------------------------ placement
  function reset() {
    body.velocity = [0, 0, 0]; body.onGround = false; body.ground = null; body.platformYaw = 0;
    S.onProvided = S.onFallback = false; S.pushT = 0;
    S.stepOffset = 0; S.dip = S.dipV = 0; S.bobAmp = 0; S.airTime = 0; S.diving = false; S.ride = null; S.jumpQueued = false;
    endWake();
  }
  function endWake() { if (S.wake) { call(S.wake, 'remove'); S.wake = null; } }

  /** Put the player's feet at p. */
  function place(p, yaw = S.yaw, pitch = 0) {
    leaveSpecial();
    reset();
    phys.updateBypass(p, true);
    let q = p.slice();
    const wc = svc.water.column(q[0], q[1], q[2]);
    const g = phys.groundAt(q[0], q[2], q[1] + 1.0, q[1]);
    if (wc && wc.surface - Math.max(g.y, wc.bed) > 1.4 && q[1] < wc.surface + 0.5) {
      S.state = 'swim';
      q[1] = Math.min(q[1], wc.surface - 1.35);
      q[1] = Math.max(q[1], wc.bed + 0.2);
      S.diving = q[1] < wc.surface - 2.2;
    } else {
      S.state = 'walk';
      const s = phys.findSpot(q, { radius: 5, up: 1.0, down: 4 });
      if (s) { q = s; body.onGround = true; body.ground = phys.groundAt(q[0], q[2], q[1] + 0.1, q[1]).collider; }
      else if (isFinite(g.y) && q[1] - g.y < 60) { q[1] = g.y; body.onGround = true; body.ground = g.collider; }
    }
    body.position = q;
    S.yaw = yaw; S.pitch = clamp(pitch, -1.2, 1.2);
    S.fallFrom = q[1]; S.lastSafe = q.slice(); S.placed = true;
    applyCamera(0, true);
    cam.cut = true;
  }

  /** Choose where to stand when entering explore from an arbitrary camera. */
  function placeFromCamera() {
    const c = cam.position.slice();
    const room = P.roomAt(c[0], c[1], c[2]);
    if (room) {
      phys.updateBypass([c[0], c[1] - EYE, c[2]], true);
      const g = phys.groundAt(c[0], c[2], c[1], c[1] - EYE);
      const feetY = isFinite(g.y) && g.y > room.y - 1 ? g.y : room.y;
      const s = phys.findSpot([c[0], feetY, c[2]], { radius: 6, room });
      if (s) return place(s, cam.yaw, cam.pitch * 0.5);
      const a = G.places.roomArrival(room);
      return place(a.feet, a.yaw);
    }
    phys.updateBypass(c, false); phys.state.bypass.clear();
    const t = T.heightAt(c[0], c[2]);
    if (c[1] < t - 1.5) {
      if (svc.water.inHarbour(c[0], c[1], c[2])) return place(c, cam.yaw, 0);
      const g = phys.groundAt(c[0], c[2], c[1], c[1] - EYE);
      if (isFinite(g.y) && c[1] - g.y < 8) return place([c[0], g.y, c[2]], cam.yaw, 0);
      return toSpawn();
    }
    const g = phys.groundAt(c[0], c[2], c[1] + 0.5, c[1] - EYE);
    const alt = c[1] - Math.max(g.y, svc.water.level);
    const far = Math.hypot(c[0], c[2]) > 2600;
    // High above the lake or very far away: start at the castle doors.
    if (far || (alt > 45 && (g.y < svc.water.level - 1 || alt > 220))) return toSpawn();
    if (g.y < svc.water.level - 1.4) return place([c[0], svc.water.level - 1.35, c[2]], cam.yaw, 0);
    let feet = [c[0], g.y, c[2]];
    if (!g.collider && T.normalAt(c[0], c[2])[1] < 0.7) {
      const n = ctx.nav.nearest(feet, (n) => n.kind === 'outdoor');
      if (n && v3.dist(n.pos, feet) < 400) feet = n.pos.slice();
    }
    // Landed on a roof from high up? Prefer the nearest courtyard or path.
    if (alt > 30 && g.collider && !g.collider.dynamic) {
      const n = ctx.nav.nearest(feet, (n) => n.kind === 'outdoor');
      if (n && Math.hypot(n.pos[0] - c[0], n.pos[2] - c[2]) < 250) feet = n.pos.slice();
    }
    place(feet, cam.yaw, clamp(cam.pitch, -0.3, 0.3));
  }
  function toSpawn() {
    const a = G.places.resolve('front_steps');
    place(a.feet, a.yaw, 0.12);
  }

  function leaveSpecial(keepBoat) {
    if (S.boat) {
      const id = S.boat.id; S.boat = null;
      if (id !== keepBoat) { svc.boats.steer(id, 0, 0); svc.boats.leave(id); ctx.events.emit('gameplay:boat', { id, aboard: false }); }
    }
    if (S.follow) { setPace(1); S.follow = null; G.onFollow?.(null); ctx.events.emit('gameplay:follow', { id: null }); }
    S.seat = null;
    S.ride = null;
    if (S.state !== 'swim') S.state = 'walk';
  }

  // ------------------------------------------------------------ boats
  function board(id) {
    const b = svc.boats.get(id);
    if (!b) return false;
    if (S.boat && S.boat.id === id) return true;
    if (S.boat) leaveSpecial();
    if (!svc.boats.board(id)) { G.toast(['这艘船现在上不去', 'This boat cannot be boarded now']); return false; }
    leaveSpecial(id); reset();
    S.state = 'boat';
    S.boat = { id, heading: camYawTo(b.forward[0], b.forward[2]), lookYaw: 0, lookPitch: -0.05, throttle: 0, turn: 0, oarT: 0, sign: G.boatTurnSign || 1, probe: 0, probeT: 0, calibrated: !!G.boatTurnSign || !!b.view, seatY: b.seat[1], prev: b.position };
    S.yaw = S.boat.heading; S.pitch = -0.05;
    svc.audio.play('oars', { volume: 0.6 });
    svc.water.disturb(b.position, 2, 0.5);
    updateBoat(0, true);
    cam.cut = true;
    ctx.events.emit('gameplay:boat', { id, aboard: true });
    return true;
  }
  function disembark() {
    const B = S.boat; if (!B) return;
    const b = svc.boats.get(B.id);
    svc.boats.steer(B.id, 0, 0); svc.boats.leave(B.id); S.boat = null;
    ctx.events.emit('gameplay:boat', { id: B.id, aboard: false });
    const c = b ? b.position : body.position, yaw = S.yaw;
    // look for dry land or a jetty close by
    let best = null;
    for (let r = 2; r <= 9 && !best; r += 1.4) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, x = c[0] + Math.cos(a) * r, z = c[2] + Math.sin(a) * r;
      const g = phys.groundAt(x, z, c[1] + 2.5, c[1]);
      if (g.y > c[1] - 0.7 && g.y < c[1] + 2.5 && phys.clear([x, g.y, z])) { best = [x, g.y, z]; break; }
    }
    S.state = 'walk';
    if (best) place(best, yaw, 0);
    else {
      const f = b ? b.forward : [0, 0, 1];
      place([c[0] - f[2] * 1.8, svc.water.height(c[0], c[2]) - 1.35, c[2] + f[0] * 1.8], yaw, 0);
      svc.audio.play('splash', { volume: 0.7 });
      svc.water.splash(body.position, 1.2, 0.7);
    }
  }
  function updateBoat(dt, snap) {
    const B = S.boat, b = svc.boats.get(B.id);
    if (!b) { S.boat = null; S.state = 'walk'; place(body.position, S.yaw); return; }
    const thr = input.axis('KeyS', 'KeyW') * (input.down('ShiftLeft', 'ShiftRight') ? 1 : 0.75);
    const turn = input.axis('KeyA', 'KeyD');
    B.throttle = damp(B.throttle, thr, 3, dt); B.turn = damp(B.turn, turn, 4, dt);
    if (dt > 0 && svc.boats.canSteer) svc.boats.steer(B.id, Math.abs(B.throttle) < 0.01 ? 0 : B.throttle, (Math.abs(B.turn) < 0.01 ? 0 : B.turn) * B.sign);
    const heading = camYawTo(b.forward[0], b.forward[2]);
    // The contract leaves the sign of `turn` open: learn it from how the hull answers.
    if (!B.calibrated && Math.abs(B.turn) > 0.6 && B.throttle > -0.05 && dt > 0) {
      B.probe += wrapAngle(heading - B.heading) * Math.sign(B.turn); B.probeT += dt;
      if (B.probeT > 1.2 && Math.abs(B.probe) > 0.06) {
        if (B.probe > 0) B.sign = -B.sign; // camera yaw grows when turning left
        B.calibrated = true; G.boatTurnSign = B.sign;
      }
    }
    B.heading = heading;
    B.lookYaw = clamp(B.lookYaw - input.lookX, -2.6, 2.6);
    B.lookPitch = clamp(B.lookPitch - input.lookY, -1.2, 1.3);
    S.yaw = heading + B.lookYaw; S.pitch = B.lookPitch;
    const speed = Math.hypot(b.velocity[0], b.velocity[2]);
    B.oarT -= dt;
    if (Math.abs(B.throttle) > 0.3 && B.oarT <= 0) {
      B.oarT = 1.7;
      svc.audio.play('oars', { volume: 0.45, self: true });
    }
    body.position = b.seat.slice(); body.velocity = b.velocity.slice(); body.onGround = true;
    // `seat` is read as a bench point unless it is already given at eye height.
    const wl = svc.water.level, rel = b.seat[1] - wl, at = b.view || b.seat;
    if (B.eyeOff === undefined) B.eyeOff = b.view || rel > 1.0 ? 0 : clamp(1.25 - rel, 0.7, 1.2);
    const eyeY = Math.max(at[1] + B.eyeOff, wl + 0.8);
    B.seatY = snap ? eyeY : damp(B.seatY, eyeY, 10, dt);
    setCam([at[0], B.seatY, at[2]], S.yaw, S.pitch, clamp(b.roll, -0.15, 0.15) * 0.5);
    cam.fov = damp(cam.fov, S.settings.fov + saturate(speed / 20) * 6, 3, dt || 1);
  }

  // ------------------------------------------------------------ assisted stairs
  function ride(points, surface = 'stone') {
    if (!points || points.length < 2) return;
    leaveSpecial(); reset();
    const pts = [body.position.slice(), ...points.map((p) => p.slice())];
    let len = 0; const acc = [0];
    for (let i = 1; i < pts.length; i++) { len += v3.dist(pts[i - 1], pts[i]); acc.push(len); }
    S.state = 'ride';
    S.ride = { pts, acc, len, s: 0, surface, stepAcc: 0 };
  }
  function updateRide(dt) {
    const R = S.ride;
    S.yaw -= input.lookX; S.pitch = clamp(S.pitch - input.lookY, -1.5, 1.5);
    const sp = clamp(R.len / 6, 3.5, 9) * (input.down('ShiftLeft') ? 1.8 : 1);
    R.s += sp * dt; R.stepAcc += sp * dt;
    if (R.stepAcc > 1.3) { R.stepAcc = 0; svc.audio.play('footstep_' + (R.surface || 'stone'), { volume: 0.5, self: true }); }
    if (R.s >= R.len || (input.axis('KeyS', 'KeyW') < 0 && R.s > 1)) {
      const end = R.s >= R.len ? R.pts[R.pts.length - 1] : R.pts[0];
      S.ride = null; S.state = 'walk';
      place(end, S.yaw, S.pitch * 0.5);
      return;
    }
    let i = 1; while (i < R.acc.length - 1 && R.acc[i] < R.s) i++;
    const u = (R.s - R.acc[i - 1]) / Math.max(1e-6, R.acc[i] - R.acc[i - 1]);
    const q = v3.lerp(R.pts[i - 1], R.pts[i], u);
    body.position = v3.lerp(body.position, q, 1 - Math.exp(-12 * dt));
    const d = v3.sub(R.pts[i], R.pts[i - 1]);
    if (Math.hypot(d[0], d[2]) > 0.5 && Math.abs(input.lookX) < 1e-4) S.yaw = dampAngle(S.yaw, camYawTo(d[0], d[2]), 2.5, dt);
    applyCamera(dt);
  }

  // ------------------------------------------------------------ sitting
  /** Sit on a seat record {pos, yaw, height}. */
  function sit(seat) {
    const p = seat && (seat.pos || seat.position || (typeof seat.x === 'number' ? [seat.x, seat.y, seat.z] : null));
    if (!p || !isFinite(p[1])) return false;
    const from = S.seat ? S.seat.from : body.position.slice();
    leaveSpecial(); reset();
    const heading = typeof seat.yaw === 'number' ? planToCamYaw(seat.yaw) : S.yaw;
    S.state = 'sit';
    S.seat = { pos: [p[0], p[1], p[2]], heading, lookYaw: 0, from, eye: (seat.height ?? 0.45) + 0.72, t: 0, start: cam.position.slice() };
    S.yaw = heading; S.pitch = -0.05;
    body.position = S.seat.pos.slice(); body.onGround = true;
    svc.audio.play('creak', { volume: 0.8, self: true });
    return true;
  }
  function stand() {
    if (!S.seat) return;
    const from = S.seat.from, eye = cam.position[1];
    place(from, S.yaw, S.pitch * 0.5);
    S.stepOffset = clamp(eye - (body.position[1] + EYE), -0.8, 0.3);
    applyCamera(0);
  }
  function updateSit(dt) {
    const Q = S.seat; Q.t += dt;
    if ((Q.t > 0.4 && input.moving()) || S.jumpQueued) { S.jumpQueued = false; stand(); return; }
    Q.lookYaw = clamp(Q.lookYaw - input.lookX, -2.0, 2.0);
    S.yaw = Q.heading + Q.lookYaw; S.pitch = clamp(S.pitch - input.lookY, -1.3, 1.3);
    S.eye = Q.eye;
    const want = [Q.pos[0], Q.pos[1] + Q.eye, Q.pos[2]], u = smoothstep(0, 0.6, Q.t);
    setCam(v3.lerp(Q.start, want, u), S.yaw, S.pitch, 0);
    cam.fov = damp(cam.fov, S.settings.fov, 4, dt);
  }

  // ------------------------------------------------------------ following
  function follow(id) {
    const n = svc.npcs.get(id);
    if (!n) return false;
    leaveSpecial(); reset();
    S.state = 'follow';
    // Start from where the player stood when that is close, otherwise from behind.
    const here = body.position, near = v3.dist(here, n.position);
    const back = near > 1 && near < 10 ? here.slice() : [n.position[0] - n.forward[0] * 3, n.position[1], n.position[2] - n.forward[2] * 3];
    S.follow = { id, trail: [back, n.position.slice()], dist: 3.2, orbit: 0, tilt: 0.12, eye: null, last: n.position.slice(), lost: 0, heading: camYawTo(n.forward[0], n.forward[2]), idle: 0 };
    updateFollow(0, true);
    cam.cut = true;
    G.onFollow?.(n);
    ctx.events.emit('gameplay:follow', { id });
    return true;
  }
  /** Hurry the whole simulation along while shadowing someone through their day. */
  function setPace(k) {
    const F = S.follow; if (!F) return;
    if (F.pace0 === undefined) { if (k === 1) return; F.pace0 = ctx.clock.timeScale; }
    F.pace = k; ctx.clock.timeScale = k === 1 ? F.pace0 : k;
  }
  function cyclePace() {
    const F = S.follow; if (!F) return 1;
    const L = [1, 4, 12], k = L[(L.indexOf(F.pace || 1) + 1) % L.length];
    setPace(k); return k;
  }
  function unfollow() {
    if (!S.follow) return;
    setPace(1);
    const p = [cam.position[0], cam.position[1] - EYE, cam.position[2]];
    S.follow = null; S.state = 'walk';
    G.onFollow?.(null);
    ctx.events.emit('gameplay:follow', { id: null });
    place(p, S.yaw, S.pitch);
  }
  function updateFollow(dt, snap) {
    const F = S.follow, n = svc.npcs.get(F.id);
    if (!n) { F.lost += dt; if (F.lost > 1.5) { G.toast(['跟丢了', 'Lost track']); unfollow(); } return; }
    F.lost = 0; F.npc = n;
    if (n.hidden && !F.hidden) G.toast(['对方隐入了暗处', 'Out of sight for now']);
    F.hidden = n.hidden;
    if (!snap && (input.axis('KeyA', 'KeyD') || input.axis('KeyS', 'KeyW'))) { unfollow(); return; }
    if (input.wheel) F.dist = clamp(F.dist * Math.pow(1.12, input.wheel), 1.4, 14);
    F.orbit -= input.lookX; F.tilt = clamp(F.tilt + input.lookY, -0.5, 1.2);
    if (Math.abs(input.lookX) + Math.abs(input.lookY) > 1e-5) F.idle = 0; else F.idle += dt;
    if (F.idle > 4) F.orbit = damp(wrapAngle(F.orbit), 0, 0.6, dt);

    const p = n.position, moved = v3.dist(p, F.last);
    if (moved > 12) { // the NPC was relocated
      F.trail = [[p[0] - n.forward[0] * 3, p[1], p[2] - n.forward[2] * 3], p.slice()];
      F.heading = camYawTo(n.forward[0], n.forward[2]); snap = true; cam.cut = true;
    } else if (v3.dist(p, F.trail[F.trail.length - 1]) > 0.4) {
      F.trail.push(p.slice()); if (F.trail.length > 80) F.trail.shift();
    }
    F.last = p.slice();
    // point `dist` back along the breadcrumbs
    let rem = F.dist, a = p, anchor = F.trail[0];
    for (let i = F.trail.length - 1; i >= 0; i--) {
      const b = F.trail[i], d = v3.dist(a, b);
      if (d >= rem) { anchor = v3.lerp(a, b, rem / d); rem = 0; break; }
      rem -= d; a = b;
    }
    if (rem > 0) { const hx = Math.sin(F.heading), hz = Math.cos(F.heading); anchor = [a[0] + hx * rem, a[1], a[2] + hz * rem]; }
    const dx = p[0] - anchor[0], dz = p[2] - anchor[2];
    if (Math.hypot(dx, dz) > 0.5) F.heading = snap ? camYawTo(dx, dz) : dampAngle(F.heading, camYawTo(dx, dz), 3, dt);
    const h = n.seated ? 1.15 : n.height * 0.85;
    const target = [p[0], p[1] + h, p[2]];
    const ang = F.heading + F.orbit, hd = F.dist * Math.cos(F.tilt * 0.8);
    let want = [p[0] + Math.sin(ang) * hd, lerp(anchor[1], p[1], 0.4) + h + 0.35 + Math.sin(F.tilt) * F.dist, p[2] + Math.cos(ang) * hd];
    // keep line of sight
    const dir = v3.sub(want, target), L = v3.len(dir);
    if (L > 0.1) {
      const nd = v3.scale(dir, 1 / L);
      const hit = ctx.collision.raycast(target, nd, L + 0.3, { filter: (c) => !phys.isShell(c) });
      if (hit) want = v3.mad(target, nd, Math.max(0.6, hit.distance - 0.3));
    }
    F.eye = snap || !F.eye ? want : v3.lerp(F.eye, want, 1 - Math.exp(-(v3.dist(want, target) < v3.dist(F.eye, target) - 0.3 ? 10 : 4) * dt));
    const look = v3.sub(target, F.eye), ll = v3.len(look) || 1;
    const ty = camYawTo(look[0], look[2]), tp = Math.asin(clamp(look[1] / ll, -1, 1));
    S.yaw = snap ? ty : dampAngle(S.yaw, ty, 8, dt); S.pitch = snap ? tp : damp(S.pitch, tp, 8, dt);
    body.position = [F.eye[0], F.eye[1] - EYE, F.eye[2]];
    setCam(F.eye, S.yaw, S.pitch, 0);
    cam.fov = damp(cam.fov, S.settings.fov, 4, dt || 1);
  }

  // ------------------------------------------------------------ walking
  function carry() {
    const g = body.ground;
    body.platformYaw = 0;
    if (!g || !g.dynamic || !body.onGround) return false;
    if (!phys.C.colliders.has(g.id) || !g.enabled) { body.ground = null; body.onGround = false; return false; }
    // Platforms may move before or after our update within a frame; consume each delta once.
    const f = ctx.clock.frame, K = S.carried;
    if (K.f !== f || K.g !== g) { K.f = f; K.g = g; K.d[0] = K.d[1] = K.d[2] = K.d[3] = 0; }
    const d = [g.delta[0] - K.d[0], g.delta[1] - K.d[1], g.delta[2] - K.d[2], g.deltaYaw - K.d[3]];
    if (!d[0] && !d[1] && !d[2] && !d[3]) return false;
    for (let i = 0; i < 4; i++) K.d[i] += d[i];
    const p = body.position;
    p[0] += d[0]; p[1] += d[1]; p[2] += d[2];
    if (d[3]) {
      const dx = p[0] - g.center[0], dz = p[2] - g.center[2], c = Math.cos(d[3]), s = Math.sin(d[3]);
      p[0] = g.center[0] + dx * c + dz * s; p[2] = g.center[2] - dx * s + dz * c;
      body.platformYaw = d[3]; S.yaw += d[3];
    }
    return true;
  }
  S.carried = { f: -1, g: null, d: [0, 0, 0, 0] };
  S.lateCarry = () => { if (S.state === 'walk' && carry()) applyCamera(0); };

  function wishDir() {
    let f = input.axis('KeyS', 'KeyW'), r = input.axis('KeyA', 'KeyD');
    const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
    const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
    return { x: -sy * f + cy * r, z: -cy * f - sy * r, f, r, mag: Math.min(1, l) };
  }

  function updateWalk(dt) {
    const p = body.position, v = body.velocity;
    const w = wishDir();
    const run = input.down('ShiftLeft', 'ShiftRight'), slow = input.down(SLOW_KEY);
    const crouch = input.down('KeyC');
    S.crouch = damp(S.crouch, crouch ? 1 : 0, 10, dt);
    const wc = svc.water.column(p[0], p[1], p[2]);
    const wade = wc ? saturate((wc.surface - p[1]) / 1.3) : 0;
    let speed = run && !crouch ? S.settings.runSpeed : S.settings.walkSpeed;
    if (slow) speed = 1.4;
    if (crouch) speed = 1.5;
    if (w.f < 0) speed *= 0.8;
    speed *= 1 - wade * 0.5;

    // acceleration with a slightly softer start than stop
    const tx = w.x * speed, tz = w.z * speed;
    const acc = body.onGround ? (w.mag > 0 ? 9 : 11) : 1.8;
    const k = 1 - Math.exp(-acc * dt);
    v[0] += (tx - v[0]) * k; v[2] += (tz - v[2]) * k;
    if (w.mag === 0 && Math.hypot(v[0], v[2]) < 0.02) v[0] = v[2] = 0;

    const wantJump = S.jumpQueued; S.jumpQueued = false;
    // Ledges: hop up onto a stair ramp whose foot sits proud of the ground, or mantle when jumping at one.
    if (w.mag > 0 && (body.onGround || wantJump || v[1] > -3) && !crouch) {
      const ax = p[0] + (w.x / w.mag) * (RADIUS + 0.25), az = p[2] + (w.z / w.mag) * (RADIUS + 0.25);
      if (wantJump || S.pushT > 0.12) {
        const L = phys.groundAt(ax, az, p[1] + 1.5, p[1]);
        const rise = L.y - p[1];
        // auto-climb only when walking up the slope of a ramp, never sideways onto it
        const upRamp = L.collider && L.collider.type === 'ramp' && !L.collider.dynamic && (w.x * L.collider.cos - w.z * L.collider.sin) / w.mag > 0.5;
        if (L.collider && rise > STEP * 0.9 && (wantJump || upRamp)) {
          const q = [ax + (w.x / w.mag) * 0.2, L.y, az + (w.z / w.mag) * 0.2];
          const top = phys.groundAt(q[0], q[2], L.y + 0.4, L.y);
          q[1] = Math.max(L.y, top.y);
          if (phys.clear(q, RADIUS * 0.9) && !phys.raycast([p[0], p[1] + 1, p[2]], [0, 1, 0], rise + 0.8, { terrain: false })) {
            S.stepOffset = clamp(S.stepOffset - (q[1] - p[1]), -1.5, 0);
            p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; v[1] = 0; body.onGround = true; body.ground = top.collider || L.collider; S.pushT = 0;
            footstep(1);
            return;
          }
        }
      }
    }
    if (wantJump && body.onGround && !crouch) { v[1] = 4.6; body.onGround = false; body.ground = null; S.fallFrom = p[1]; }

    const x0 = p[0], y0 = p[1], z0 = p[2];
    const wasGround = body.onGround;
    const h = HEIGHT - S.crouch * 0.6;
    body.height = h;

    // horizontal, sub-stepped
    const dist = Math.hypot(v[0], v[2]) * dt, n = Math.max(1, Math.ceil(dist / (RADIUS * 0.6)));
    for (let i = 0; i < n; i++) {
      const px = p[0], pz = p[2];
      p[0] += (v[0] * dt) / n; p[2] += (v[2] * dt) / n;
      phys.resolve(p, RADIUS, h, STEP);
      // refuse cliff faces on open terrain
      if (wasGround && !body.ground && !S.onProvided && !S.onFallback) {
        const t1 = phys.terrainAt(p[0], p[2]), t0 = phys.terrainAt(px, pz), run2 = Math.hypot(p[0] - px, p[2] - pz);
        if (run2 > 1e-5 && t1 > p[1] + 0.02 && t1 < p[1] + 3 && (t1 - t0) / run2 > 1.25) {
          const nrm = T.normalAt(p[0], p[2], 0.6), nl = Math.hypot(nrm[0], nrm[2]) || 1, nx = nrm[0] / nl, nz = nrm[2] / nl;
          let mx = p[0] - px, mz = p[2] - pz; const into = mx * nx + mz * nz;
          if (into < 0) { mx -= nx * into; mz -= nz * into; const vi = v[0] * nx + v[2] * nz; if (vi < 0) { v[0] -= nx * vi; v[2] -= nz * vi; } }
          p[0] = px + mx; p[2] = pz + mz;
          if (T.heightAt(p[0], p[2]) - t0 > run2 * 1.25) { p[0] = px; p[2] = pz; }
        }
      }
      if (wasGround && n > 1) { const g = phys.groundAt(p[0], p[2], p[1] + STEP, p[1]); if (g.y > p[1] - STEP) p[1] = g.y; }
    }
    S.pushT = w.mag > 0 && body.onGround && Math.hypot(p[0] - x0, p[2] - z0) < speed * dt * 0.3 ? (S.pushT || 0) + dt : 0;
    // bleed velocity lost to walls
    if (dt > 0 && dist > 1e-4) {
      const ax = (p[0] - x0) / dt, az = (p[2] - z0) / dt;
      if (Math.hypot(ax, az) < Math.hypot(v[0], v[2]) * 0.9) { v[0] = lerp(v[0], ax, 0.5); v[2] = lerp(v[2], az, 0.5); }
    }

    // vertical
    v[1] = Math.max(-45, v[1] - 13.5 * dt);
    if (v[1] > 0) {
      const up = phys.raycast([p[0], p[1] + h * 0.5, p[2]], [0, 1, 0], h * 0.5 + v[1] * dt + 0.05, { terrain: false });
      if (up) v[1] = 0;
    }
    const ny = p[1] + v[1] * dt;
    const g = phys.support(p[0], p[2], Math.max(p[1], y0) + STEP, p[1], RADIUS * 0.6);
    if (v[1] <= 0 && (ny <= g.y || (wasGround && ny - g.y < STEP))) {
      if (!wasGround) {
        const impact = -v[1];
        if (impact > 3) { S.dipV -= Math.min(2.2, impact * 0.16); footstep(1.2); }
        if (impact > 16) svc.audio.play('land', { volume: 1 });
      } else {
        const dy = g.y - y0;
        if (Math.abs(dy) > (g.collider || g.fallback ? 0.06 : Math.max(0.06, dist * 1.3)) && (!g.collider || g.collider.type !== 'ramp')) S.stepOffset = clamp(S.stepOffset - dy, -0.6, 0.6);
      }
      p[1] = g.y; v[1] = 0; body.onGround = true; body.ground = g.collider; S.onProvided = !!g.provided; S.onFallback = !!g.fallback; S.airTime = 0; S.fallFrom = p[1];
    } else {
      p[1] = ny; body.onGround = false; body.ground = null; S.airTime += dt;
      if (wasGround) S.fallFrom = y0;
    }

    // into deep water
    const wc2 = svc.water.column(p[0], p[1], p[2]);
    if (wc2 && p[1] < wc2.surface - 1.25 && wc2.surface - Math.max(g.y, wc2.bed) > 1.45) {
      S.state = 'swim'; S.diving = v[1] < -9; S.swimT = 0; body.onGround = false; body.ground = null;
      const hard = saturate(-v[1] / 12);
      if (v[1] < -2) { svc.audio.play('splash', { volume: 0.4 + hard * 0.6 }); svc.water.splash([p[0], wc2.surface, p[2]], 1 + hard, 0.4 + hard); }
      v[1] *= 0.35;
      return;
    }

    // safety net
    if (body.onGround) {
      S.safeT += dt;
      if (S.safeT > 1 && !(body.ground && body.ground.dynamic)) { S.safeT = 0; S.lastSafe = p.slice(); }
    } else if (S.fallFrom - p[1] > 120 || p[1] < -200 || !isFinite(p[1])) {
      G.toast(['一阵风把你托了回来', 'A gust carried you back']);
      place(S.lastSafe && isFinite(S.lastSafe[1]) ? S.lastSafe : G.places.resolve('front_steps').feet, S.yaw);
      return;
    }

    // gait
    const moved = Math.hypot(p[0] - x0, p[2] - z0), sp = dt > 0 ? moved / dt : 0;
    const gait = body.onGround ? saturate(sp / 3) : 0;
    S.bobAmp = damp(S.bobAmp, gait * (0.7 + 0.6 * saturate((sp - 3) / 3.5)), 8, dt);
    if (body.onGround && moved > 1e-4) {
      const stride = lerp(1.15, 1.9, saturate((sp - 2.5) / 4)) * (crouch ? 0.7 : 1);
      const before = Math.floor(S.bobPhase / Math.PI);
      S.bobPhase += (moved / stride) * Math.PI;
      if (Math.floor(S.bobPhase / Math.PI) !== before) footstep(saturate(sp / 6));
    }
    S.fovKick = damp(S.fovKick, smoothstep(3.5, 6.5, sp) * 5, 4, dt);
    S.roll = damp(S.roll, w.r * 0.006 * S.settings.bob, 6, dt);
  }

  // ------------------------------------------------------------ swimming
  function updateSwim(dt) {
    const p = body.position, v = body.velocity;
    S.swimT += dt; S.crouch = damp(S.crouch, 0, 8, dt);
    const wc = svc.water.column(p[0], p[1], p[2]);
    const g = phys.groundAt(p[0], p[2], p[1] + 0.8, p[1]);
    if (!wc) { S.state = 'walk'; S.diving = false; endWake(); S.fallFrom = p[1]; return; }
    const bed = Math.max(g.y, wc.harbour && !isFinite(g.y) ? wc.bed : g.y);
    const floatY = wc.surface - 1.35;
    if (wc.surface - bed < 1.2) { S.state = 'walk'; S.diving = false; endWake(); p[1] = Math.max(p[1], bed); S.fallFrom = p[1]; return; }

    const w = wishDir();
    const up = input.down('KeyR', 'KeyQ'), down = input.down('KeyC');
    const fast = input.down('ShiftLeft', 'ShiftRight');
    const speed = fast ? 5.2 : 2.8;
    if (down || (w.f > 0 && S.pitch < -0.55)) S.diving = true;

    let tx = w.x * speed, tz = w.z * speed, ty = 0;
    if (S.diving) {
      const cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
      const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
      tx = (-sy * cp * w.f + cy * w.r) * speed; tz = (-cy * cp * w.f - sy * w.r) * speed; ty = sp * w.f * speed;
      if (up) ty += speed * 0.8; if (down) ty -= speed * 0.8;
      if (!w.mag && !up && !down) ty += 0.12; // faint buoyancy
      if (p[1] >= floatY - 0.05 && ty >= 0 && !down && S.swimT > 0.6) { S.diving = false; svc.audio.play('splash', { volume: 0.25 }); }
    } else {
      ty = clamp((floatY - p[1]) * 3, -2, 2.5);
    }
    const k = 1 - Math.exp(-3 * dt);
    v[0] += (tx - v[0]) * k; v[1] += (ty - v[1]) * k; v[2] += (tz - v[2]) * k;
    p[0] += v[0] * dt; p[2] += v[2] * dt; p[1] += v[1] * dt;
    phys.resolve(p, RADIUS, 1.7, 0.5);
    if (p[1] < bed + 0.1) { p[1] = bed + 0.1; if (v[1] < 0) v[1] = 0; }
    if (p[1] > floatY + 0.3) { p[1] = floatY + 0.3; }
    // climbing out onto a ledge or jetty
    if ((up || S.jumpQueued) && !S.diving && w.f > 0) {
      const ax = p[0] - Math.sin(S.yaw) * 0.9, az = p[2] - Math.cos(S.yaw) * 0.9;
      const ledge = phys.groundAt(ax, az, wc.surface + 1.6, wc.surface);
      if (ledge.y > wc.surface - 0.8 && phys.clear([ax, ledge.y, az])) { S.jumpQueued = false; place([ax, ledge.y, az], S.yaw, S.pitch); S.stepOffset = -0.6; return; }
    }
    S.jumpQueued = false;

    const sp = Math.hypot(v[0], v[1], v[2]);
    if (S.diving) endWake(); else if (!S.wake && !S.noWake) { S.wake = svc.water.wake(() => body.position, 0.45, 0.5); if (!S.wake) S.noWake = true; }
    S.strokeT -= dt * (0.4 + sp * 0.5);
    if (S.strokeT <= 0 && sp > 0.6) {
      S.strokeT = 1.6;
      svc.audio.play(S.diving ? 'swim_under' : 'swim', { volume: 0.35 + saturate(sp / 5) * 0.3, self: true });
      if (!S.diving) svc.water.disturb([p[0], wc.surface, p[2]], 0.9, 0.3);
    }
    S.bobPhase += dt * (1.5 + sp); S.bobAmp = damp(S.bobAmp, 0.5 + saturate(sp / 4) * 0.6, 3, dt);
    S.fovKick = damp(S.fovKick, S.diving ? -4 : 0, 3, dt);
    S.roll = damp(S.roll, Math.sin(S.bobPhase * 0.5) * 0.012 * S.settings.bob, 3, dt);
  }

  // ------------------------------------------------------------ camera
  function setCam(pos, yaw, pitch, roll) {
    cam.position = [pos[0], pos[1], pos[2]]; cam.yaw = yaw; cam.pitch = pitch; cam.roll = roll;
    S.lastCam = [pos[0], pos[1], pos[2], yaw];
  }
  function applyCamera(dt, snap) {
    const p = body.position;
    S.stepOffset = snap ? 0 : damp(S.stepOffset, 0, S.stepOffset < -0.6 ? 9 : 14, dt);
    // critically-damped-ish landing spring
    S.dipV += (-S.dip * 160 - S.dipV * 20) * dt; S.dip = clamp(S.dip + S.dipV * dt, -0.35, 0.2);
    const b = S.bobAmp * S.settings.bob;
    const bobY = (Math.abs(Math.cos(S.bobPhase)) - 0.6) * 0.055 * b, bobX = Math.sin(S.bobPhase) * 0.022 * b;
    S.eye = EYE - S.crouch * 0.62;
    const rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
    setCam([p[0] + rx * bobX, p[1] + S.eye + S.stepOffset + S.dip + bobY, p[2] + rz * bobX], S.yaw, S.pitch, S.roll);
    cam.fov = snap ? S.settings.fov : damp(cam.fov, S.settings.fov + S.fovKick, 6, dt);
  }

  /** Another module moved the camera (portal traversal, scripted move): adopt it. */
  function adoptExternal() {
    const L = S.lastCam; if (!L) return;
    const c = cam.position;
    if (Math.abs(c[0] - L[0]) + Math.abs(c[1] - L[1]) + Math.abs(c[2] - L[2]) < 1e-3) return;
    const dyaw = wrapAngle(cam.yaw - L[3]);
    if (S.state === 'walk' || S.state === 'swim') {
      const cs = Math.cos(dyaw), sn = Math.sin(dyaw), v = body.velocity;
      body.velocity = [v[0] * cs + v[2] * sn, v[1], -v[0] * sn + v[2] * cs];
      body.position = [c[0], c[1] - S.eye, c[2]];
      body.ground = null; S.stepOffset = 0; S.dip = S.dipV = 0;
      phys.updateBypass(body.position, true);
      const g = phys.groundAt(c[0], c[2], body.position[1] + STEP, body.position[1]);
      if (Math.abs(g.y - body.position[1]) < STEP) { body.position[1] = g.y; body.onGround = true; body.ground = g.collider; }
      S.fallFrom = body.position[1]; S.lastSafe = body.position.slice();
      S.yaw = cam.yaw; S.pitch = cam.pitch;
    }
    S.lastCam = [c[0], c[1], c[2], cam.yaw];
  }

  /** Rigid transform of body, view and momentum (portals). */
  function warp(M) {
    const T3 = (p) => m4.transformPoint(M, p), D3 = (d) => m4.transformDir(M, d);
    const f = D3([-Math.sin(S.yaw), 0, -Math.cos(S.yaw)]);
    body.position = T3(body.position); body.velocity = D3(body.velocity);
    S.yaw = camYawTo(f[0], f[2]); S.fallFrom = body.position[1]; S.lastSafe = body.position.slice();
    phys.updateBypass(body.position, true);
    const p = body.position, g = phys.groundAt(p[0], p[2], p[1] + STEP, p[1]);
    body.ground = g.collider || null;
    if (S.state === 'walk' && Math.abs(g.y - p[1]) < STEP) { p[1] = g.y; body.onGround = true; }
    S.lastCam = [cam.position[0], cam.position[1], cam.position[2], cam.yaw];
  }

  let bypassT = 0;
  function update(dt) {
    adoptExternal();
    if (S.state === 'boat') return updateBoat(dt);
    if (S.state === 'follow') return updateFollow(dt);
    if (S.state === 'ride') return updateRide(dt);
    if (S.state === 'sit') return updateSit(dt);
    S.yaw = wrapAngle(S.yaw - input.lookX);
    S.pitch = clamp(S.pitch - input.lookY, -1.52, 1.52);
    if (dt > 0) {
      if (S.state === 'walk') carry();
      const n = Math.ceil(dt / 0.034), h = dt / n;
      for (let i = 0; i < n; i++) {
        if (S.state === 'swim') updateSwim(h);
        else if (S.state === 'walk') updateWalk(h);
      }
      if ((bypassT += dt) > 0.5) { bypassT = 0; phys.updateBypass(body.position, false); }
    }
    applyCamera(dt);
  }

  return Object.assign(S, {
    EYE, place, placeFromCamera, update, board, disembark, startFollow: follow, unfollow, cyclePace, startRide: ride, sit, stand, surfaceAt, adoptExternal, warp,
    jump() { S.jumpQueued = true; },
    enter(opts = {}) {
      cam.aperture = 0; cam.exposure = 0; cam.near = 0.05; cam.roll = 0;
      if (opts.resume && S.placed) { S.lastCam = null; if (S.state === 'boat') updateBoat(0, true); else if (S.state === 'follow') updateFollow(0, true); else if (S.state === 'sit') { S.seat.t = 1; updateSit(0); } else applyCamera(0, true); cam.cut = true; return; }
      if (opts.keep) { if (!S.placed) { body.position = [cam.position[0], cam.position[1] - EYE, cam.position[2]]; S.yaw = cam.yaw; S.state = 'walk'; S.lastCam = null; } return; }
      placeFromCamera();
    },
    exit(opts = {}) {
      if (!opts.suspend) { leaveSpecial(); endWake(); phys.state.bypass.clear(); S.placed = false; }
      cam.roll = 0;
    },
    speed: () => Math.hypot(...body.velocity),
  });
}
