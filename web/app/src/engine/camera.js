import { m4, v3, DEG, clamp } from './math.js';

const SENSOR_H = 24; // mm, full-frame

export class Camera {
  constructor() {
    this.position = [0, 10, 50];
    this.yaw = 0;    // radians; 0 looks toward -Z, positive turns left (toward -X)
    this.pitch = 0;  // radians; positive looks up
    this.roll = 0;
    this.fov = 55;   // vertical, degrees
    this.near = 0.05;
    this.aspect = 16 / 9;
    this.exposure = 0;       // EV compensation
    this.focusDistance = 20; // meters
    this.aperture = 0;       // f-stop; 0 disables DOF
    this.shutter = 0;        // motion blur shutter fraction 0..1 (0 = off)
    this.view = m4.create(); this.proj = m4.create(); this.viewProj = m4.create();
  }
  get focalLength() { return SENSOR_H / 2 / Math.tan((this.fov * DEG) / 2); }
  set focalLength(mm) { this.fov = (2 * Math.atan(SENSOR_H / 2 / mm)) / DEG; }
  get forward() { const c = Math.cos(this.pitch); return [-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c]; }
  get right() { return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]; }
  get up() { return v3.cross(this.right, this.forward); }
  lookAt(target) {
    const d = v3.sub(target, this.position), l = v3.len(d);
    if (l < 1e-9) return this;
    this.yaw = Math.atan2(-d[0], -d[2]);
    this.pitch = Math.asin(clamp(d[1] / l, -1, 1));
    return this;
  }
  /** set({position, target, yaw, pitch, roll, fov, focalLength, exposure, focusDistance, aperture, near}) — angles in degrees here. */
  set(o = {}) {
    if (o.position) this.position = [...o.position];
    if (o.target) this.lookAt(o.target);
    if (o.yaw !== undefined) this.yaw = o.yaw * DEG;
    if (o.pitch !== undefined) this.pitch = o.pitch * DEG;
    if (o.roll !== undefined) this.roll = o.roll * DEG;
    if (o.fov !== undefined) this.fov = o.fov;
    if (o.focalLength !== undefined) this.focalLength = o.focalLength;
    for (const k of ['exposure', 'focusDistance', 'aperture', 'near', 'shutter']) if (o[k] !== undefined) this[k] = o[k];
    this.cut = true;
    return this;
  }
  getState() {
    return { position: [...this.position], forward: this.forward, yaw: this.yaw / DEG, pitch: this.pitch / DEG, roll: this.roll / DEG, fov: this.fov, focalLength: this.focalLength, exposure: this.exposure, focusDistance: this.focusDistance, aperture: this.aperture, near: this.near };
  }
  update(aspect = this.aspect) {
    this.aspect = aspect;
    this.pitch = clamp(this.pitch, -1.5699, 1.5699);
    const f = this.forward;
    let up = [0, 1, 0];
    if (this.roll) { const r = this.right, u = this.up, c = Math.cos(this.roll), s = Math.sin(this.roll); up = v3.add(v3.scale(u, c), v3.scale(r, s)); }
    m4.lookAt(this.position, v3.add(this.position, f), up, this.view);
    m4.perspectiveReversedInf(this.fov * DEG, aspect, this.near, this.proj);
    m4.multiply(this.proj, this.view, this.viewProj);
    return this;
  }
  /** World-space ray through normalized screen coords (0..1, origin top-left). */
  ray(u, v) {
    const t = Math.tan((this.fov * DEG) / 2), x = (u * 2 - 1) * t * this.aspect, y = (1 - v * 2) * t;
    return { origin: [...this.position], dir: v3.norm(v3.add(this.forward, v3.add(v3.scale(this.right, x), v3.scale(this.up, y)))) };
  }
}
