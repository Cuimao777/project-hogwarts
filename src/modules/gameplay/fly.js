import { SLOW_KEY } from './keymap.js';
// FLY: broom flight, plus the unconstrained free camera.
import { clamp, saturate, lerp, damp, dampAngle, smoothstep, v3, m4, wrapAngle, basisMatrix, noise2, camYawTo } from './util.js';

export function createFreeCam(G) {
  const { ctx, input } = G, cam = ctx.camera, E = ctx.engine;
  const base = () => E.controllers.get('fly');
  // Adapter so the stock controller sees the same filtered input as everything else.
  const proxy = { mouse: { x: 0, y: 0, dx: 0, dy: 0, wheel: 0, buttons: 0, locked: true }, down: (...c) => input.down(...c) };
  return {
    get speed() { return base()?.speed ?? 30; },
    set speed(v) { const b = base(); if (b) b.speed = v; },
    enter() { const b = base(); b?.enter?.(cam); cam.roll = 0; },
    exit() {},
    update(dt) {
      const b = base(); if (!b) return;
      const k = 0.0025 * (cam.fov / 55);
      proxy.mouse.dx = input.lookX / k; proxy.mouse.dy = input.lookY / k; proxy.mouse.wheel = input.wheel;
      // arrows are folded into lookX/lookY already
      proxy.down = (...c) => !c[0].startsWith('Arrow') && input.down(...c);
      if (!Array.isArray(cam.position)) cam.position = [...cam.position];
      b.update(dt, cam, proxy);
    },
  };
}

export function createBroomFlight(G) {
  const { ctx, input, svc } = G, cam = ctx.camera, T = ctx.terrain, P = ctx.plan, W = ctx.world;
  const S = {
    pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, yawRate: 0, pitchRate: 0,
    boost: 0, cruise: 1, speed: 0, shake: 0, t: 0, lift: 0, view: 'rider', orbit: 0.5, orbitPitch: 0.15, orbitDist: 3.2,
    sway: [0, 0], bump: 0, sprayT: 0, trailT: 0, wasBoost: false, mount: 1,
    settings: { collision: true, maxSpeed: 42, boostSpeed: 115, fov: 64, fovKick: 16, trail: true },
  };
  const M = new Float32Array(16);

  function place(p, yaw = cam.yaw, pitch = 0) {
    S.pos = p.slice(); S.vel = [0, 0, 0]; S.yaw = yaw; S.pitch = clamp(pitch, -0.6, 0.6);
    S.roll = S.yawRate = S.pitchRate = S.boost = S.speed = 0;
    const g = floorAt(p[0], p[2], p[1]);
    if (S.pos[1] < g + 1.2) S.pos[1] = g + 1.2;
    apply(0, true); cam.cut = true;
  }
  // Pocket rooms (Room of Requirement) lie far outside the world's bounds.
  const pockets = P.rooms.filter((r) => r.magical && r.bounds);
  function pocketAt(p) {
    if (p[2] > -5000) return null;
    let best = null, bd = 400;
    for (const r of pockets) { const d = Math.hypot(r.center[0] - p[0], r.center[1] - p[2]); if (d < bd) { bd = d; best = r; } }
    return best;
  }
  function floorAt(x, z, y) {
    if (z < -5000) { const pk = pocketAt([x, y, z]); if (pk) { const g = ctx.collision.groundAt(x, z, y + 0.5, { terrain: false }).y; return isFinite(g) && g > pk.y - 20 ? g : pk.y; } }
    const room = P.roomAt(x, y, z);
    if (room) { const g = ctx.collision.groundHeight(x, z, y + 0.5); return isFinite(g) ? g : room.y; }
    const t = T.heightAt(x, z);
    if (y < t - 3) { const g = ctx.collision.groundHeight(x, z, y + 0.5); return isFinite(g) ? g : (svc.water.inHarbour(x, y, z) ? svc.water.level : -Infinity); }
    return Math.max(t, svc.water.level);
  }

  function enter(opts = {}) {
    cam.aperture = 0; cam.exposure = 0; cam.near = 0.05;
    if (opts.resume) { apply(0, true); cam.cut = true; }
    else if (!opts.keep) {
      const p = cam.position.slice();
      const fromFoot = opts.from === 'explore';
      place(p, cam.yaw, fromFoot ? 0.05 : cam.pitch * 0.6);
      S.lift = fromFoot ? 1.2 : 0; S.mount = 0;
      if (!fromFoot) { const f = cam.forward; S.vel = [f[0] * 6, 0, f[2] * 6]; }
      svc.audio.play('whoosh', { volume: 0.5 });
    }
    show(true);
  }
  function show(on) { const b = G.broom?.batch; if (b && b.visible !== on) b.visible = on; }
  function exit(opts = {}) {
    if (!opts.suspend) show(false);
    cam.roll = 0;
    svc.audio.set('rush', 0);
  }

  function collide(from, to) {
    const d = v3.sub(to, from), L = v3.len(d);
    if (L < 1e-5) return to;
    let pos = from.slice(), rem = d;
    for (let i = 0; i < 3; i++) {
      const l = v3.len(rem); if (l < 1e-5) break;
      const n = v3.scale(rem, 1 / l), R = 0.7;
      const hit = ctx.collision.raycast(pos, n, l + R, { terrain: false });
      if (!hit) { pos = v3.add(pos, rem); break; }
      const go = Math.max(0, hit.distance - R);
      pos = v3.mad(pos, n, go);
      const into = v3.dot(S.vel, hit.normal);
      if (into < 0) {
        S.vel = v3.mad(S.vel, hit.normal, -into * 1.15);
        S.vel = v3.scale(S.vel, 1 - saturate(-into / 60) * 0.5);
        if (-into > 8) { S.bump = Math.min(1, -into / 40); svc.audio.play('land', { volume: 0.4 + S.bump * 0.5 }); }
      }
      const left = v3.scale(n, l - go);
      rem = v3.mad(left, hit.normal, -v3.dot(left, hit.normal));
    }
    // whisker rays keep a little clearance from walls we slide along
    return pos;
  }

  function update(dt) {
    const st = S.settings;
    S.t += dt; S.mount = Math.min(1, S.mount + dt * 1.6);
    const chase = S.view === 'chase';
    // steering
    const keyTurn = input.axis('KeyD', 'KeyA');
    let dYaw = 0, dPitch = 0;
    if (chase && input.down('KeyC')) { S.orbit -= input.lookX; S.orbitPitch = clamp(S.orbitPitch + input.lookY, -1.2, 1.3); }
    else { dYaw = -input.lookX * 0.9; dPitch = -input.lookY * 0.9; }
    S.steer = damp(S.steer || 0, keyTurn * 1.5, 5, dt);
    dYaw += S.steer * dt;
    S.yaw = wrapAngle(S.yaw + dYaw);
    S.pitch = clamp(S.pitch + dPitch, -1.35, 1.35);
    if (dt > 0) {
      S.yawRate = damp(S.yawRate, clamp(dYaw / dt, -4, 4), 6, dt);
      S.pitchRate = damp(S.pitchRate, clamp(dPitch / dt, -3, 3), 6, dt);
    }
    if (input.wheel) {
      if (chase) S.orbitDist = clamp(S.orbitDist * Math.pow(1.1, input.wheel), 1.5, 12);
      else S.cruise = clamp(S.cruise * Math.pow(0.88, input.wheel), 0.3, 2.5);
    }

    const thr = input.axis('KeyS', 'KeyW');
    const vert = chase ? input.axis('KeyQ', 'KeyE') + (input.down('KeyR') ? 1 : 0) : (input.down('KeyE', 'KeyR') ? 1 : 0) - (input.down('KeyQ', 'KeyC') ? 1 : 0);
    const boosting = input.down('ShiftLeft', 'ShiftRight') && thr > 0;
    const slow = input.down(SLOW_KEY);
    if (boosting && !S.wasBoost) svc.audio.play('whoosh', { volume: 0.7 });
    S.wasBoost = boosting;
    S.boost = damp(S.boost, boosting ? 1 : 0, boosting ? 1.8 : 1.2, dt);

    const pocket = pocketAt(S.pos);
    const indoors = W.interior > 0.5 || !!pocket;
    const top = lerp(st.maxSpeed, st.boostSpeed, S.boost) * S.cruise * (slow ? 0.3 : 1) * (indoors ? 0.35 : 1);
    const cp = Math.cos(S.pitch), fwd = [-Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp];

    let target;
    if (thr > 0) target = v3.scale(fwd, top);
    else if (thr < 0) target = v3.scale(fwd, -Math.min(8, top * 0.25));
    else target = [0, 0, 0];
    target[1] += clamp(vert, -1, 1) * Math.max(6, top * 0.4);
    if (S.lift > 0) { S.lift -= dt; target[1] += 4 * saturate(S.lift); }

    // momentum: thrust builds gradually, coasting bleeds off slowly, braking bites
    const cur = v3.len(S.vel);
    let rate = thr > 0 ? lerp(1.5, 0.9, S.boost) : thr < 0 ? 2.6 : 0.55;
    if (indoors) rate = 3;
    if (thr === 0 && vert !== 0) rate = 1.5;
    // velocity direction follows the nose faster than speed changes (carving)
    if (cur > 2 && thr >= 0) {
      const dirNow = v3.scale(S.vel, 1 / cur);
      const carved = v3.norm(v3.lerp(dirNow, fwd, 1 - Math.exp(-(thr > 0 ? 3.2 : 1.2) * dt)));
      S.vel = v3.scale(carved, cur);
    }
    S.vel = v3.lerp(S.vel, target, 1 - Math.exp(-rate * dt));
    // gravity lends a little in a dive and takes a little in a climb
    if (cur > 5) S.vel = v3.mad(S.vel, fwd, -fwd[1] * 5 * dt);

    let next = v3.mad(S.pos, S.vel, dt);
    if (!indoors) { const w = W.windAt(S.pos); const k = 0.25 * (1 - saturate(cur / 60)); next[0] += w[0] * k * dt; next[2] += w[2] * k * dt; }

    if (st.collision) {
      next = collide(S.pos, next);
      // look ahead over terrain and water, and skim
      const g = floorAt(next[0], next[2], S.pos[1]);
      const clear = indoors ? 0.9 : 1.1;
      if (next[1] < g + clear) {
        next[1] = damp(next[1], g + clear, 18, dt); if (next[1] < g + 0.5) next[1] = g + 0.5;
        if (S.vel[1] < 0) { const keep = -S.vel[1] * 0.5, hl = Math.hypot(S.vel[0], S.vel[2]) || 1; S.vel[0] += (S.vel[0] / hl) * keep; S.vel[2] += (S.vel[2] / hl) * keep; S.vel[1] = 0; }
      }
      if (!indoors && cur > 10) {
        const ahead = v3.mad(next, S.vel, 0.6), ga = Math.max(T.heightFast(ahead[0], ahead[2]), svc.water.level);
        if (ahead[1] < ga + 3 && S.pos[1] > T.heightFast(S.pos[0], S.pos[2])) S.vel[1] += (ga + 3 - ahead[1]) * 2.5 * dt;
      }
    }
    // soft world bounds
    const B = pocket ? pocket.bounds : P.bounds.playable, lim = pocket ? -0.6 : 1500;
    const door = pocket?.portal?.position, inDoor = door && Math.abs(next[0] - door[0]) < 0.9 && next[1] < door[1] + 3.4;
    for (const k of [0, 2]) {
      const hi = k === 2 && inDoor ? 2 : lim; // leave the way out through the portal open
      if (next[k] < B.min[k] - lim) { next[k] = B.min[k] - lim; S.vel[k] = Math.max(0, S.vel[k]); }
      if (next[k] > B.max[k] + hi) { next[k] = B.max[k] + hi; S.vel[k] = Math.min(0, S.vel[k]); }
    }
    const ceil = pocket ? pocket.y + pocket.height - 0.8 : 2600;
    if (next[1] > ceil) { next[1] = ceil; S.vel[1] = Math.min(0, S.vel[1]); }
    S.pos = next;
    S.speed = v3.len(S.vel);

    const sp = saturate(S.speed / st.boostSpeed);
    const bank = clamp(-S.yawRate * 0.28 * (0.35 + saturate(S.speed / 30)), -0.75, 0.75);
    S.roll = damp(S.roll, bank, 4.5, dt);
    S.bump = damp(S.bump, 0, 5, dt);
    S.sway[0] = damp(S.sway[0], clamp(S.yawRate * 0.05, -0.08, 0.08), 5, dt);
    S.sway[1] = damp(S.sway[1], clamp(S.pitchRate * 0.04, -0.06, 0.06), 5, dt);

    effects(dt, fwd, sp);
    svc.audio.set('rush', saturate(S.speed / 100));
    apply(dt);
  }

  function effects(dt, fwd, sp) {
    if (dt <= 0 || ctx.clock.frozen) return;
    // spray when skimming the lake
    const overWater = S.pos[1] < svc.water.level + 5 && T.heightFast(S.pos[0], S.pos[2]) < svc.water.level - 0.5;
    S.sprayT -= dt;
    if (overWater && S.speed > 12 && S.sprayT <= 0) {
      S.sprayT = 0.05;
      const k = 1 - saturate((S.pos[1] - svc.water.level) / 5), at = [S.pos[0] - fwd[0] * 1.5, svc.water.height(S.pos[0], S.pos[2]), S.pos[2] - fwd[2] * 1.5];
      ctx.particles.emit({ position: at, count: Math.round(6 + 14 * k), radius: 0.6, velocity: [S.vel[0] * 0.35, 2.5 + 3 * k, S.vel[2] * 0.35], speed: 2.5, life: 1.1, size: 0.12, sizeEnd: 0.7, color: [0.8, 0.85, 0.9], alpha: 0.22 * k, alphaEnd: 0, additive: false, shape: 'smoke', gravity: 5, drag: 1.5 });
      if (Math.random() < 0.3) svc.water.disturb(at, 2.5, 0.3 + k * 0.5);
    }
    // a faint wake of warm motes under boost
    S.trailT -= dt;
    if (S.settings.trail && S.boost > 0.4 && S.trailT <= 0) {
      S.trailT = 0.03;
      const tail = m4.transformPoint(M, [0, -0.04, 1.05]);
      ctx.particles.emit({ position: tail, count: 2, radius: 0.08, velocity: v3.scale(S.vel, 0.15), speed: 0.4, life: 0.7, size: 0.025, sizeEnd: 0, color: [1, 0.75, 0.4], colorEnd: [0.8, 0.4, 0.15], intensity: lerp(1.5, 0.5, W.night), alpha: 0.7, alphaEnd: 0, shape: 'spark', drag: 2 });
    }
  }

  function apply(dt, snap) {
    const st = S.settings, sp = saturate(S.speed / st.boostSpeed);
    const cp = Math.cos(S.pitch), fwd = [-Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp];
    const right = [Math.cos(S.yaw), 0, -Math.sin(S.yaw)], up = v3.cross(right, fwd);
    const hover = Math.sin(S.t * 1.7) * 0.025 * (1 - sp) + Math.sin(S.t * 2.9) * 0.008;
    const buffet = (noise2(S.t * 9, 1.3) * 0.006 + noise2(S.t * 23, 7.1) * 0.003) * sp * sp + noise2(S.t * 30, 3) * 0.03 * S.bump;
    const fov = st.fov + st.fovKick * smoothstep(0.1, 1, sp) + S.boost * 4;

    // broom pose relative to the rider's eye
    const mount = 1 - Math.pow(1 - S.mount, 3);
    // Held a little off-axis and below the eye so the shaft leads into the frame instead of bisecting it.
    const lean = 0.06 * sp; // crouch into the wind
    const chase = S.view === 'chase';
    let bp = v3.mad(S.pos, up, -0.5 + lean + hover - (1 - mount) * 0.5);
    bp = v3.mad(bp, fwd, 0.30 + 0.08 * sp);
    // keep clear of the wand hand
    const side = svc.magic.available ? -1 : 1;
    bp = v3.mad(bp, right, (chase ? 0 : 0.17 * side) - S.sway[0] * 0.6);
    const bYaw = S.yaw + S.sway[0] * 1.6 + (chase ? 0 : 0.13 * side), bPitch = S.pitch * 0.94 + (chase ? 0 : 0.12 - 0.04 * sp) + S.sway[1] + buffet;
    const bc = Math.cos(bPitch), bf = [-Math.sin(bYaw) * bc, Math.sin(bPitch), -Math.cos(bYaw) * bc];
    basisMatrix(bp, bf, [0, 1, 0], S.roll * 1.25 + Math.sin(S.t * 1.3) * 0.015, M);
    const b = G.broom?.batch;
    if (b) { b.setMatrix(0, M); b.setParams(0, saturate(S.speed / 60), W.interior, clamp(S.yawRate, -2, 2) * 0.5, clamp(-S.pitchRate, -2, 2) * 0.5); }

    if (S.view === 'chase') {
      const a = S.yaw + S.orbit, c = Math.cos(S.orbitPitch), c0 = v3.mad(bp, bf, 0.1);
      const off = [Math.sin(a) * c * S.orbitDist, Math.sin(S.orbitPitch) * S.orbitDist + 0.3, Math.cos(a) * c * S.orbitDist];
      cam.position = v3.add(c0, off); cam.lookAt(c0); cam.roll = 0;
      cam.fov = 50;
      return;
    }
    cam.position = [S.pos[0], S.pos[1] + hover * 0.6 + buffet, S.pos[2]];
    cam.yaw = S.yaw; cam.pitch = S.pitch + buffet * 0.3; cam.roll = S.roll * 0.55;
    cam.fov = snap ? fov : damp(cam.fov, fov, 3, dt);
  }

  return Object.assign(S, {
    enter, exit, update, place, show,
    toggleView() { S.view = S.view === 'rider' ? 'chase' : 'rider'; if (S.view === 'chase') { S.orbit = 0.6; S.orbitPitch = 0.12; } apply(0, true); cam.cut = true; return S.view; },
    face(target) { const d = v3.sub(target, S.pos); S.yaw = camYawTo(d[0], d[2]); S.pitch = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -1.3, 1.3); apply(0, true); },
  });
}
