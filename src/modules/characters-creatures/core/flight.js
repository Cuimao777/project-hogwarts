// Steering flight model: heading/pitch/speed integration with banking, flap-glide cycling and obstacle avoidance.
import { clamp, sat, lerp, damp, wrapAngle, smooth, TAU } from './util.js';

export function makeFlyer(o = {}) {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, turn: 0,
    cruise: o.cruise || 10, maxTurn: o.turn || 1.8, agility: o.agility || 1, flapHz: o.flapHz || 3.5, clear: o.clear ?? 4, margin: o.margin ?? 5,
    phase: Math.random() * TAU, flap: 0, effort: 0, burst: 0, gliding: false, cycleT: Math.random() * 2, dive: 0,
    seed: Math.random() * 100, avoidX: 0, avoidY: 0, avoidZ: 0, avoidW: 0, avoidT: 0, side: 1, groundY: 0, gT: 0,
    glideBias: o.glideBias ?? 0.5,
  };
}

export function placeFlyer(f, p, yaw, speed) {
  f.x = p[0]; f.y = p[1]; f.z = p[2]; f.yaw = yaw; f.pitch = 0; f.roll = 0; f.turn = 0; f.speed = speed;
  f.vx = Math.sin(yaw) * speed; f.vy = 0; f.vz = Math.cos(yaw) * speed; f.avoidW = 0; f.avoidT = 0; f.gT = 0;
}

const Q = {};
/** Compute an avoidance vector for the flyer. */
export function senseObstacles(f, air, look = 1.6) {
  f.avoidX = f.avoidY = f.avoidZ = 0; f.avoidW = 0;
  if (!air.cell(f.x, f.z) && !air.cell(f.x + f.vx * look, f.z + f.vz * look)) return;
  const m = f.margin;
  let q = air.query(f.x, f.y, f.z, Q);
  if (q.d < m) {
    const w = 1 - sat(q.d / m);
    f.avoidX += q.nx * w * 2; f.avoidY += q.ny * w * 2; f.avoidZ += q.nz * w * 2; f.avoidW = Math.max(f.avoidW, w);
  }
  const sp = Math.max(f.speed, 4), fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
  for (let k = 1; k <= 3; k++) {
    const t = (look * k) / 3, d = sp * t + 2;
    const px = f.x + fx * d, py = f.y + f.vy * t, pz = f.z + fz * d;
    q = air.query(px, py, pz, Q);
    if (q.d < m) {
      const w = (1 - (k - 1) / 3) * (1 - sat(q.d / m) * 0.6);
      if (q.ny > 0.6 || (q.v && q.v.top + q.v.rh - py < 6 && q.ny > -0.1)) { f.avoidY += w * 1.6; }
      else {
        // choose the side with more room, sticky
        const lx = fz, lz = -fx; // left of heading
        const dl = air.dist(px + lx * 8 - fx * 3, py, pz + lz * 8 - fz * 3), dr = air.dist(px - lx * 8 - fx * 3, py, pz - lz * 8 - fz * 3);
        if (Math.abs(dl - dr) > 3) f.side = dl > dr ? 1 : -1;
        else if (f.avoidHold <= 0 || f.avoidHold === undefined) f.side = q.nx * lx + q.nz * lz >= 0 ? 1 : -1;
        f.avoidHold = 1.5;
        f.avoidX += (lx * f.side * 1.4 + q.nx * 0.8) * w; f.avoidZ += (lz * f.side * 1.4 + q.nz * 0.8) * w;
        if (Math.max(dl, dr) < 1) f.avoidY += w * 1.5;
      }
      f.avoidW = Math.max(f.avoidW, w);
      break;
    }
  }
}

/**
 * Advance a flyer toward desired direction (dx,dy,dz) at target speed.
 * o: { air, avoid=true, minClear, maxClimb, maxDive, urgent, indoor, flap (forced 0..1) }
 */
export function steer(f, dt, dx, dy, dz, speed, o = {}) {
  let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  const air = o.air;
  if (air && o.avoid !== false) {
    f.avoidT -= dt; f.avoidHold = (f.avoidHold || 0) - dt;
    if (f.avoidT <= 0) { senseObstacles(f, air, o.look || 1.8); f.avoidT = o.senseEvery || 0.12; }
    if (f.avoidW > 0) {
      const k = (o.avoidK ?? 1) * 1.6;
      dx = dx * (1 - f.avoidW * 0.6 * (o.avoidK ?? 1)) + f.avoidX * k; dy += f.avoidY * k; dz = dz * (1 - f.avoidW * 0.6 * (o.avoidK ?? 1)) + f.avoidZ * k;
    }
  }
  if (air && !o.indoor) {
    f.gT -= dt;
    if (f.gT <= 0) { f.groundY = Math.max(air.ground(f.x, f.z), air.ground(f.x + f.vx * 1.5, f.z + f.vz * 1.5)); f.gT = 0.25; }
    const c = o.minClear ?? f.clear, h = f.y - f.groundY;
    if (h < c) dy = Math.max(dy, 0) + (c - h) / c * 1.5 + 0.1;
  }
  const hl = Math.hypot(dx, dz);
  const wantYaw = hl > 1e-3 ? Math.atan2(dx, dz) : f.yaw;
  const maxClimb = o.maxClimb ?? 0.6, maxDive = o.maxDive ?? 1.0;
  const wantPitch = clamp(Math.atan2(dy, Math.max(hl, 1e-3)), -maxDive, maxClimb);
  const err = wrapAngle(wantYaw - f.yaw);
  const maxT = f.maxTurn * (o.turnK || 1) * clamp(10 / Math.max(f.speed, 5), 0.6, 1.8);
  const wantTurn = clamp(err * 2.2 * f.agility, -maxT, maxT);
  f.turn = damp(f.turn, wantTurn, 4 * f.agility * (o.turnK || 1), dt);
  f.yaw = wrapAngle(f.yaw + f.turn * dt);
  f.pitch = damp(f.pitch, wantPitch, 2.5 * f.agility * (o.turnK || 1), dt);
  // coordinated bank: turning left (positive yaw rate) drops the left wing => negative roll about +Z
  const lim = o.indoor ? 0.7 : 1.1, bank = clamp(-Math.atan((f.turn * f.speed) / 9.81) * (o.indoor ? 0.5 : 0.9), -lim, lim);
  f.roll = damp(f.roll, bank, 5, dt);

  // energy: diving gains speed, climbing costs
  f.dive = damp(f.dive, smooth(-0.35, -0.8, f.pitch), 3, dt);
  const tgt = speed * (1 + f.dive * 0.7) * (1 - Math.max(0, f.pitch) * 0.3);
  f.speed = damp(f.speed, tgt, o.accel || (tgt > f.speed ? 1.2 : 0.9), dt);
  const cp = Math.cos(f.pitch);
  f.vx = Math.sin(f.yaw) * cp * f.speed; f.vy = Math.sin(f.pitch) * f.speed; f.vz = Math.cos(f.yaw) * cp * f.speed;
  f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
  if (o.wind) { f.x += o.wind[0] * dt; f.z += o.wind[1] * dt; }

  if (air && !o.indoor) {
    if (f.y < f.groundY + 0.8 && (o.minClear ?? f.clear) > 0.8) { const g = air.ground(f.x, f.z); if (f.y < g + 0.8) f.y = g + 0.8; }
    if (o.avoid !== false && f.avoidW > 0.5) {
      const q = air.query(f.x, f.y, f.z, Q);
      if (q.d < 0.8) { const p = 0.8 - q.d; f.x += q.nx * p; f.y += q.ny * p; f.z += q.nz * p; }
    }
  }
  flapCycle(f, dt, tgt - f.speed, o.flap);
}

export function flapCycle(f, dt, deficit, forced) {
  f.cycleT -= dt;
  const need = sat(0.35 + f.pitch * 2.2 + deficit * 0.25 - f.dive);
  if (f.cycleT <= 0) {
    f.gliding = !f.gliding;
    const r = Math.random();
    f.cycleT = f.gliding ? lerp(0.6, 3.5, f.glideBias) * (0.5 + r) : (2 + Math.floor(r * 5)) / f.flapHz;
  }
  let want = f.gliding ? 0 : 0.75;
  if (need > 0.65) want = 0.7 + (need - 0.65) * 0.9;
  else if (need < 0.12) want = 0;
  if (forced !== undefined && forced !== null) want = forced;
  f.effort = want;
  // finish the stroke near the glide position before settling
  if (want <= 0.01 && f.flap > 0.05) {
    const ph = ((f.phase % TAU) + TAU) % TAU;
    if (ph > 1.2 && ph < 2.4) f.flap = damp(f.flap, 0, 8, dt); else f.flap = damp(f.flap, 0.3, 3, dt);
  } else f.flap = damp(f.flap, want, want > f.flap ? 7 : 5, dt);
  if (f.flap > 0.03) f.phase += dt * f.flapHz * TAU * (0.85 + 0.3 * f.flap);
}
