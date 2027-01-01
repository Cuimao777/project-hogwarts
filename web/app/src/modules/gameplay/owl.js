import { SLOW_KEY } from './keymap.js';
// OWL: ride along with, or take the wings of, any owl from the `owls` service.
import { clamp, saturate, damp, dampAngle, v3, camYawTo, wrapAngle } from './util.js';

export function createOwlMode(G) {
  const { ctx, input, svc } = G, cam = ctx.camera, T = ctx.terrain;
  const S = { id: null, owl: null, control: 'follow', view: 'chase', ids: [], eye: null, heading: 0, elev: 0, orbit: 0, tilt: 0.15, dist: 2.6,
    yaw: 0, pitch: 0, roll: 0, speed: 12, idle: 0, lost: 0, flapT: 0, lastPos: null, vel: [0, 0, 0], dir: [0, 0, -1] };

  const isFlying = (o) => o.flying !== undefined ? o.flying : v3.len(o.velocity) > 2 || /fly|flight|glid|soar|cruis|deliver|transit|circl|hunt|return|outbound|inbound/i.test(String(o.state));

  function candidates() {
    S.ids = svc.owls.list();
    return S.ids;
  }
  /** Prefer an owl already in the air near the camera. */
  function pick() {
    const ids = candidates(); if (!ids.length) return null;
    let best = null, bs = Infinity;
    const step = Math.max(1, Math.floor(ids.length / 400));
    for (let i = 0; i < ids.length; i += step) {
      const o = svc.owls.get(ids[i]); if (!o) continue;
      const s = v3.dist(o.position, cam.position) + (isFlying(o) ? 0 : 1500) + (o.room && o.room !== ctx.world.interiorRoom ? 600 : 0) + (o.state === 'posed' ? 3000 : 0) + Math.random() * 60;
      if (s < bs) { bs = s; best = ids[i]; }
    }
    return best;
  }

  function release() { if (S.id !== null && S.control === 'possess') svc.owls.release(S.id); }

  function attach(id, control = S.control) {
    const o = svc.owls.get(id); if (!o) return false;
    release();
    S.id = id; S.owl = o; S.lost = 0; S.orbit = 0; S.tilt = 0.15; S.lastPos = o.position.slice(); S.vel = o.velocity.slice();
    S.heading = camYawTo(o.forward[0], o.forward[2]); S.elev = 0; S.roll = 0;
    S.yaw = S.heading; S.pitch = clamp(Math.asin(clamp(o.forward[1], -1, 1)), -0.4, 0.4);
    // a perched bird is better seen from the front
    if (!isFlying(o)) { S.orbit = 2.5; S.idle = -1e9; } else S.idle = 0;
    S.control = 'follow';
    if (control === 'possess') setControl('possess', true);
    S.eye = null;
    update(0, true); cam.cut = true;
    ctx.events.emit('gameplay:owl', { id, control: S.control });
    G.onOwl?.(S);
    return true;
  }

  function setControl(c, quiet) {
    if (c === S.control) return true;
    if (c === 'possess') {
      if (!svc.owls.canPossess || !svc.owls.possess(S.id)) { if (!quiet) G.toast(['这只猫头鹰不肯听你使唤', 'This owl will not be steered']); return false; }
      S.control = 'possess'; S.yaw = S.heading; S.pitch = clamp(S.elev, -0.3, 0.3); S.speed = clamp(v3.len(S.vel), 10, 18); S.orbit = 0;
      if (!isFlying(S.owl)) S.pitch = 0.35;
    } else { svc.owls.release(S.id); S.control = 'follow'; }
    if (!quiet) { ctx.events.emit('gameplay:owl', { id: S.id, control: S.control }); G.onOwl?.(S, true); }
    return true;
  }

  function cycle(d = 1) {
    const ids = candidates(); if (!ids.length) return false;
    // Step through flying owls first so cycling is rarely a tour of sleeping birds.
    const i0 = Math.max(0, ids.indexOf(S.id));
    let fallback = null;
    for (let k = 1; k <= Math.min(ids.length, 200); k++) {
      const id = ids[(((i0 + k * d) % ids.length) + ids.length) % ids.length];
      if (id === S.id) break;
      const o = svc.owls.get(id); if (!o) continue;
      if (fallback === null) fallback = id;
      if (isFlying(o) || S.control === 'possess') return attach(id);
    }
    return fallback !== null && attach(fallback);
  }

  function update(dt, snap) {
    if (S.id === null) return;
    const o = svc.owls.get(S.id);
    if (!o) {
      S.lost += dt;
      if (S.lost > 1) { const id = pick(); S.control = 'follow'; if (id === null || !attach(id)) G.setMode('free'); }
      return;
    }
    S.owl = o;
    const p = o.position;
    if (dt > 0) {
      const jump = v3.dist(p, S.lastPos);
      if (jump > 30) { snap = true; cam.cut = true; }
      else {
        const measured = v3.scale(v3.sub(p, S.lastPos), 1 / dt);
        const v = v3.len(o.velocity) > 0.01 ? o.velocity : measured;
        S.vel = v3.lerp(S.vel, v, 1 - Math.exp(-6 * dt));
      }
    }
    S.lastPos = p.slice();
    const sp = v3.len(S.vel);

    if (input.wheel) { if (S.control === 'possess') S.speed = clamp(S.speed * Math.pow(0.9, input.wheel), 4, 40); else S.dist = clamp(S.dist * Math.pow(1.12, input.wheel), 1.2, 30); }

    let turn = 0;
    if (S.control === 'possess') {
      const kt = input.axis('KeyD', 'KeyA'), kv = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ', 'KeyC') ? 1 : 0);
      const dyaw = -input.lookX + kt * 1.8 * dt;
      S.yaw = wrapAngle(S.yaw + dyaw);
      S.pitch = clamp(S.pitch - input.lookY + kv * 1.2 * dt, -1.3, 1.2);
      const thr = input.axis('KeyS', 'KeyW');
      if (thr) S.speed = clamp(S.speed + thr * 10 * dt, 4, 40);
      const boost = input.down('ShiftLeft', 'ShiftRight');
      const speed = S.speed * (boost ? 1.7 : 1) * (input.down(SLOW_KEY) ? 0.5 : 1);
      // keep clear of the ground
      const g = Math.max(T.heightFast(p[0], p[2]), svc.water.level);
      if (!ctx.world.interiorRoom && !o.room && p[1] < g + 4 && p[1] > g - 5) S.pitch = Math.max(S.pitch, damp(S.pitch, 0.4, 4, dt));
      const c = Math.cos(S.pitch);
      S.dir = [-Math.sin(S.yaw) * c, Math.sin(S.pitch), -Math.cos(S.yaw) * c];
      const flap = thr > 0 || boost || kv > 0 || S.pitch > 0.15 || sp < 6;
      if (dt > 0) svc.owls.steer(S.id, { dir: S.dir.slice(), speed, flap });
      turn = dt > 0 ? dyaw / dt : 0;
      S.flapT -= dt;
      if (flap && S.flapT <= 0 && dt > 0) { S.flapT = 0.9 + Math.random() * 0.5; svc.audio.play('wings', { volume: 0.35, self: true }); }
    } else {
      S.orbit -= input.lookX; S.tilt = clamp(S.tilt + input.lookY, -1.2, 1.3);
      if (Math.abs(input.lookX) + Math.abs(input.lookY) > 1e-5) S.idle = 0; else if (S.idle > -1e8) S.idle += dt;
      if (S.idle < -1e8 && isFlying(o) && sp > 2) S.idle = 5;
      if (S.idle > 5 && isFlying(o)) { S.orbit = damp(wrapAngle(S.orbit), 0, 0.8, dt); S.tilt = damp(S.tilt, 0.15, 0.5, dt); }
      if (dt > 0 && !snap && (input.down('KeyW') || input.down('KeyA') || input.down('KeyD')) && svc.owls.canPossess) setControl('possess');
    }

    const f = sp > 1.5 ? v3.norm(S.vel) : o.forward;
    const wantH = S.control === 'possess' ? S.yaw : camYawTo(f[0], f[2]);
    const prevH = S.heading;
    if (Math.hypot(f[0], f[2]) > 0.1 || S.control === 'possess') S.heading = snap ? wantH : dampAngle(S.heading, wantH, S.control === 'possess' ? 8 : 2.5, dt);
    if (S.control !== 'possess' && dt > 0) turn = wrapAngle(S.heading - prevH) / dt;
    S.elev = snap ? 0 : damp(S.elev, S.control === 'possess' ? S.pitch : clamp(Math.asin(clamp(f[1], -1, 1)), -0.8, 0.8) * (sp > 1.5 ? 1 : 0), 3, dt);
    S.roll = damp(S.roll, clamp(-turn * 0.3, -0.6, 0.6) * saturate(sp / 6), 3, dt);

    if (S.view === 'eyes') {
      const c = Math.cos(S.elev), d = [-Math.sin(S.heading) * c, Math.sin(S.elev), -Math.cos(S.heading) * c];
      const k = 0.5 * clamp(o.size, 0.6, 1.6), eye = [p[0] + d[0] * k, p[1] + 0.15 + d[1] * k, p[2] + d[2] * k];
      S.eye = eye;
      cam.position = eye.slice(); cam.yaw = S.heading + S.orbit; cam.pitch = clamp(S.elev - (S.control === 'possess' ? 0 : S.tilt - 0.15), -1.5, 1.5); cam.roll = S.roll * 0.6;
      cam.fov = damp(cam.fov, 72 + saturate(sp / 40) * 8, 3, dt || 1);
    } else {
      const a = S.heading + S.orbit, el = clamp(S.tilt - S.elev * 0.5, -1.3, 1.4), c = Math.cos(el);
      S.near = snap ? (isFlying(o) ? 1 : 0.6) : damp(S.near ?? 1, isFlying(o) ? 1 : 0.6, 1.5, dt);
      const dist = S.dist * S.near * clamp(o.size, 0.7, 1.4);
      let want = [p[0] + Math.sin(a) * c * dist, p[1] + Math.sin(el) * dist + 0.25 * S.near, p[2] + Math.cos(a) * c * dist];
      const d = v3.sub(want, p), L = v3.len(d), nd = v3.scale(d, 1 / (L || 1));
      const hit = ctx.collision.raycast(v3.mad(p, nd, 0.3), nd, L, { terrain: false, filter: (q) => !G.phys.isShell(q) });
      if (hit) want = v3.mad(p, nd, Math.max(0.7, hit.distance));
      if (!ctx.world.interiorRoom && !o.room) { const g = Math.max(T.heightFast(want[0], want[2]), svc.water.level) + 0.4; if (want[1] < g && p[1] > g - 1) want[1] = g; }
      // carry the rig with the owl, smooth only the offset
      const off = v3.sub(want, p);
      S.off = snap || !S.off || !S.eye ? off : v3.lerp(S.off, off, 1 - Math.exp(-7 * dt));
      S.eye = v3.add(p, S.off);
      cam.position = S.eye.slice();
      const lead = v3.mad([p[0], p[1] + 0.1, p[2]], S.vel, 0.08);
      cam.lookAt(lead); cam.roll = S.roll * 0.25;
      cam.fov = damp(cam.fov, 58 + saturate(sp / 40) * 10, 3, dt || 1);
    }
    svc.audio.set('rush', saturate(sp / 60) * 0.6);
  }

  return Object.assign(S, {
    available: () => svc.owls.available && candidates().length > 0,
    attach, cycle, setControl, update, pick,
    toggleView() { S.view = S.view === 'chase' ? 'eyes' : 'chase'; S.orbit = 0; S.tilt = 0.15; S.eye = null; update(0, true); cam.cut = true; G.onOwl?.(S, true); },
    enter(opts = {}) {
      cam.aperture = 0; cam.exposure = 0; cam.near = 0.05;
      if (opts.resume && S.id !== null) { update(0, true); cam.cut = true; return true; }
      const id = opts.owl ?? pick();
      if (id === null) return false;
      S.control = 'follow';
      return attach(id, opts.control || 'follow');
    },
    exit(opts = {}) {
      svc.audio.set('rush', 0); cam.roll = 0;
      if (opts.suspend) return;
      release(); S.id = null; S.owl = null; S.control = 'follow';
    },
  });
}
