// Default free-fly controller. Drag to look, WASD/QE to move, Shift fast, ` (Backquote) slow, wheel adjusts speed.
import { clamp } from './math.js';

/** Hold-to-slow key shared by every movement mode. Ctrl and Alt are avoided: combined with WASD they trigger browser shortcuts. */
export const SLOW_KEY = 'Backquote';

export function createFlyController(engine) {
  return {
    speed: 30, vel: [0, 0, 0],
    update(dt, cam, input) {
      const m = input.mouse;
      if (m.locked || m.buttons & 3) {
        const k = 0.0025 * (cam.fov / 55);
        cam.yaw -= m.dx * k; cam.pitch = clamp(cam.pitch - m.dy * k, -1.55, 1.55);
      }
      const turn = 1.6 * dt;
      if (input.down('ArrowLeft')) cam.yaw += turn; if (input.down('ArrowRight')) cam.yaw -= turn;
      if (input.down('ArrowUp')) cam.pitch += turn; if (input.down('ArrowDown')) cam.pitch -= turn;
      if (m.wheel) this.speed = clamp(this.speed * Math.pow(0.85, m.wheel), 0.5, 2000);
      const f = cam.forward, r = cam.right;
      const ax = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
      const az = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
      const ay = (input.down('KeyE', 'KeyR') ? 1 : 0) - (input.down('KeyQ', 'KeyC') ? 1 : 0);
      let sp = this.speed * (input.down('ShiftLeft', 'ShiftRight') ? 5 : 1) * (input.down(SLOW_KEY) ? 0.15 : 1);
      // ease off near the ground and indoors
      if (engine.world.interior > 0.5) sp = Math.min(sp, input.down('ShiftLeft') ? 20 : 5);
      const t = [0, 1, 2].map((i) => (f[i] * az + r[i] * ax + (i === 1 ? ay : 0)) * sp);
      const k = 1 - Math.exp(-8 * dt);
      for (let i = 0; i < 3; i++) { this.vel[i] += (t[i] - this.vel[i]) * k; cam.position[i] += this.vel[i] * dt; }
    },
    enter() { this.vel = [0, 0, 0]; },
  };
}
