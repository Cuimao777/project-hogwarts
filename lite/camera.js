// Free camera: drag to look, WASD to move, E/Q up and down, Shift faster, ` slower, wheel sets speed.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function createCamera(engine) {
  const ground = (x, z) => engine.terrain.heightFast(x, z);
  return {
    speed: 30, vel: [0, 0, 0], look: [0, 0], onSpeed: null, moved: 0,
    /** Pick a comfortable speed for the current altitude. */
    adapt() {
      const p = engine.camera.position, alt = Math.max(0, p[1] - Math.max(ground(p[0], p[2]), p[1] > 0 ? 0 : -1e9));
      this.speed = clamp(4 + alt * 0.45, 5, 90);
      this.vel = [0, 0, 0]; this.look = [0, 0];
    },
    enter() { this.vel = [0, 0, 0]; this.look = [0, 0]; },
    update(dt, cam, input) {
      const m = input.mouse;
      if (m.locked || m.buttons & 3) {
        const k = 0.0028 * (cam.fov / 55);
        this.look[0] -= m.dx * k; this.look[1] -= m.dy * k;
      }
      const s = 1 - Math.exp(-22 * dt), ly = this.look[0] * s, lp = this.look[1] * s;
      this.look[0] -= ly; this.look[1] -= lp;
      cam.yaw += ly; cam.pitch = clamp(cam.pitch + lp, -1.55, 1.55);
      const turn = 1.4 * dt;
      if (input.down('ArrowLeft')) cam.yaw += turn; if (input.down('ArrowRight')) cam.yaw -= turn;
      if (input.down('ArrowUp')) cam.pitch = clamp(cam.pitch + turn, -1.55, 1.55); if (input.down('ArrowDown')) cam.pitch = clamp(cam.pitch - turn, -1.55, 1.55);
      if (m.wheel) { this.speed = clamp(this.speed * Math.pow(0.8, m.wheel), 1, 800); this.onSpeed?.(this.speed); }
      if (input.down('ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight')) return;
      const f = cam.forward, r = cam.right;
      const S = this.stick; // analogue touch input, see lite/touch.js
      const ax = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0) || (S ? S.x : 0);
      const az = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0) || (S ? S.y : 0);
      const ay = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0) || (S ? S.v : 0);
      const sp = this.speed * (input.down('ShiftLeft', 'ShiftRight') || S?.run ? 4 : 1) * (input.down('Backquote') ? 0.2 : 1);
      const t = [f[0] * az + r[0] * ax, f[1] * az + ay, f[2] * az + r[2] * ax];
      const l = (S ? Math.max(1, Math.hypot(t[0], t[1], t[2])) : Math.hypot(t[0], t[1], t[2])) || 1, k = 1 - Math.exp(-6 * dt);
      const p = cam.position;
      let moving = false;
      for (let i = 0; i < 3; i++) {
        this.vel[i] += ((t[i] / l) * sp - this.vel[i]) * k;
        if (Math.abs(this.vel[i]) < 1e-3) this.vel[i] = 0; else moving = true;
        p[i] += this.vel[i] * dt;
      }
      if (moving) {
        this.moved += Math.hypot(...this.vel) * dt;
        // stay above the ground, except inside caves and passages that run beneath it
        const g = ground(p[0], p[2]);
        if (p[1] < g + 0.8 && p[1] > g - 6 && !engine.terrain.isHole(p[0], p[1], p[2]) && !engine.plan.roomAt(p[0], p[1], p[2])) { p[1] = g + 0.8; if (this.vel[1] < 0) this.vel[1] = 0; }
        p[0] = clamp(p[0], -9000, 9000); p[2] = clamp(p[2], -9000, 9000); p[1] = Math.min(p[1], 4000);
      }
    },
  };
}
